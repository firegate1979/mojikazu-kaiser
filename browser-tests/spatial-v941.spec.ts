import { expect, test, type Locator, type Page } from '@playwright/test';
import { newSpatialExercise, spatialQuestionFor } from '../src/game/spatialPractice';
import { projectHouse, type SpatialPlane } from '../src/learning/spatial';
import { empty, home, prepare, screen, stored } from './tier1';

// Seed legitimate exercises, never answers or UI callbacks. Lv4 permits a
// different inspect axis; the car has two occluded cubes behind the left stack.
function fixture(view: SpatialPlane | 'cargo') {
  const kind = view === 'cargo' ? 'cargo' : 'camera';
  for (let i = 0; i < 512; i++) {
    const exercise = newSpatialExercise(kind, undefined, 4, 4, () => i / 512);
    const q = spatialQuestionFor(kind, exercise);
    if (q.kind === 'camera' ? q.plane === view :
      q.kind === 'cargo' && q.house.stacks.map(s => s.length).join(',') === '2,1,3,0') return exercise;
  }
  throw Error('Missing fixture: ' + view);
}

async function shot(page: Page, name: string) {
  if (process.env.MK_SHOTS) await page.screenshot({
    scale: 'css', path: process.env.MK_SHOTS + '/' + test.info().project.name + '-v941-' + name + '.png',
  });
}

async function open(page: Page, cpu: boolean, view: SpatialPlane | 'cargo') {
  const kind = view === 'cargo' ? 'cargo' : 'camera';
  const ao = empty('ao');
  ao.reducedFx = false;
  ao.progressSettings = { preset: 'auto', perTheme: { [kind]: 4 } };
  ao.spatialExercises = { [kind]: fixture(view) };
  // Count successful allocations, including previously detached surfaces.
  await page.addInitScript(() => {
    const seen = new Set<WebGL2RenderingContext>();
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, id: string, ...args: unknown[]) {
      const ctx = Reflect.apply(get, this, [id, ...args]);
      if (id === 'webgl2' && ctx) seen.add(ctx);
      return ctx;
    } as typeof get;
    Object.defineProperty(window, '__spatialContexts', { get: () => seen.size });
  });
  const errors = await prepare(page, ao, cpu, empty('riku'));
  await home(page).locator('.brain-link').tap();
  const target = screen(page, 'brain').locator('[data-spatial-launch="' + kind + '"]');
  await target.scrollIntoViewIfNeeded();
  // Collect the real observe lock and transient settled pose even if a
  // low-frame-rate software renderer cannot be sampled by the test runner.
  const history = await page.evaluateHandle(() => {
    const state = { locked: false, early: false, leaked: false, arrived: '', watchdog: false };
    const watcher = new MutationObserver(() => {
      const panel = document.querySelector('.spatial-mission');
      if (!panel) return;
      const art = panel.querySelector('[data-spatial-presentation]');
      const live = art?.querySelector<HTMLElement>('[data-spatial-camera]')?.dataset;
      if (document.querySelector('[data-answer-scaffold][data-phase=observing]')) {
        const choices = panel.querySelectorAll<HTMLButtonElement>('[data-spatial-choice]');
        if (choices.length) state.locked = true;
        if ([...choices].some(button => !button.disabled)) state.early = true;
      }
      if (art?.hasAttribute('data-spatial-watchdog')) state.watchdog = true;
      if (!live) return;
      if (panel.getAttribute('data-spatial-phase') === 'play') {
        if (panel.getAttribute('data-spatial-kind') === 'camera'
          ? !['iso', 'moving'].includes(live.spatialCamera!)
          : live.spatialLayers != null || live.spatialCubes != null) state.leaked = true;
      } else if (live.spatialCargo === 'separated' && live.spatialCamera === 'iso') {
        state.arrived = live.spatialCubes + ':' + live.spatialLayers;
      } else if (!live.spatialCargo && !live.cameraObserver && live.spatialCamera !== 'moving') {
        state.arrived = live.spatialCamera!;
      }
    });
    watcher.observe(document.body, { childList: true, subtree: true, attributes: true });
    return () => { watcher.disconnect(); return state; };
  });
  await target.tap();
  const panel = page.locator('.spatial-mission[data-spatial-kind="' + kind + '"]');
  const art = panel.locator('[data-spatial-presentation]');
  const live = art.locator(cpu ? 'svg[data-spatial-svg]' : 'canvas[data-shared-webgl]');
  const gate = page.locator('[data-answer-scaffold]');
  await expect(gate).toHaveAttribute('data-phase', 'ready', { timeout: 20000 });
  await expect(art).toHaveAttribute('data-spatial-renderer', cpu ? 'fallback' : '3d', { timeout: 24000 });
  await expect(live).toBeVisible();
  await expect(art).toBeInViewport({ ratio: .95 });
  await expect(page.locator('canvas[data-shared-webgl]')).toHaveCount(cpu ? 0 : 1);
  if (!cpu) expect(await live.evaluate((canvas: HTMLCanvasElement) => {
    const gl = canvas.getContext('webgl2');
    return !!gl && !gl.isContextLost() && gl.drawingBufferWidth > 0 && gl.drawingBufferHeight > 0;
  })).toBe(true);
  if (!cpu && process.env.MK_GPU_PATTERN) {
    const renderer = await live.evaluate((canvas: HTMLCanvasElement) => {
      const gl = canvas.getContext('webgl2')!;
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    });
    console.log('Active WebGL2 renderer', renderer);
    expect(renderer).toMatch(new RegExp(process.env.MK_GPU_PATTERN, 'i'));
  }
  const q = spatialQuestionFor(kind, (await stored(page))!.spatialExercises![kind]!);
  if (q.kind !== 'camera' && q.kind !== 'cargo') throw Error('Not a camera or cargo task');
  async function finish(answer: number, pose: string, transfer = false) {
    await expect(gate).toHaveAttribute('data-misses', transfer ? '1' : '0');
    await expect(gate).toHaveAttribute('data-assisted', String(transfer));
    expect((await stored(page))?.spatialScores?.[kind]).toBeUndefined();
    await expect(panel.locator('[data-choice-state]')).toHaveCount(0);
    const button = panel.locator('[data-spatial-choice="' + answer + '"]');
    await expect(button).toBeInViewport({ ratio: .95 });
    await button.tap();
    await expect.poll(async () => (await stored(page))?.spatialScores?.[kind], { timeout: 25000 })
      .toMatchObject({ seen: 1, first: transfer ? 0 : 1 });
    expect(await history.evaluate(end => end())).toEqual({
      locked: true, early: false, leaked: false, arrived: pose, watchdog: false,
    });
    await history.dispose();
    expect(await page.evaluate(() => Reflect.get(window, '__spatialContexts'))).toBe(cpu ? 0 : 1);
    expect((await stored(page, 'riku'))?.spatialScores?.[kind]).toBeUndefined();
    expect(errors).toEqual([]);
  }
  return { q, art, panel, live, finish };
}

for (const view of ['front', 'right', 'top'] as const) {
  test('v9.4.1 駅カメラ ' + view + '：観察方向を変えても撮影者・光・正解の視点は固定', async ({ page, browserName }) => {
    const { q, art, panel, live, finish } = await open(page, browserName === 'webkit', view);
    if (q.kind !== 'camera' || q.plane !== view) throw Error('Camera fixture changed');
    const target = projectHouse(q.house, view);
    expect(q.choices[q.answer]).toEqual(target);
    for (const plane of [view, ...q.planes.filter(p => p !== view)]) {
      const control = panel.locator('[data-spatial-plane="' + plane + '"]');
      if (plane !== view) await control.tap();
      await expect(control).toHaveAttribute('aria-pressed', 'true');
      await expect(panel.locator('[data-spatial-asked]')).toHaveAttribute('data-spatial-asked', view);
      await expect(art).toHaveAttribute('data-spatial-inspect', plane);
      await expect(art).toHaveAttribute('data-spatial-view', 'iso');
      await expect(live).toHaveAttribute('data-spatial-camera', 'iso');
      await expect(live).toHaveAttribute('data-camera-observer', view);
      await expect(live).toHaveAttribute('data-camera-base', view === 'top' ? 'drone' : 'mat');
      await expect(live).toHaveAttribute('data-camera-beam', 'on');
      if (plane === view) await shot(page, 'camera-' + view);
    }
    expect(spatialQuestionFor('camera', (await stored(page))!.spatialExercises!.camera!)).toEqual(q);
    await finish(q.answer, view);
  });
}

// A pressed accessibility target is not proof the child can see a check.
// Sample the tapped face only, before the WebGL back buffer is discarded.
// This fixed load starts blue/green; selected faces are gold with a dark tick.
async function paintedMark(live: Locator, target: Locator, selected: boolean) {
  const box = (await target.boundingBox())!;
  const painted = await live.evaluate((surface, { box, selected }) => {
    if (surface instanceof SVGElement) {
      return [...surface.querySelectorAll('polygon[fill="#142f4c"]')].some(tick => {
        const r = tick.getBoundingClientRect();
        return Math.abs(r.left + r.width / 2 - box.x - box.width / 2) < box.width / 3 &&
          Math.abs(r.top + r.height / 2 - box.y - box.height / 2) < box.height / 3;
      });
    }
    const gl = (surface as HTMLCanvasElement).getContext('webgl2')!;
    const frame = surface.getBoundingClientRect();
    const sx = gl.drawingBufferWidth / frame.width, sy = gl.drawingBufferHeight / frame.height;
    const w = Math.floor(sx * box.width * .7), h = Math.floor(sy * box.height * .7);
    const x = Math.round((box.x + box.width / 2 - frame.left) * sx - w / 2);
    const y = Math.round((frame.bottom - box.y - box.height / 2) * sy - h / 2);
    const pixels = new Uint8Array(w * h * 4);
    return new Promise<boolean | null>(resolve => {
      let tries = 0;
      function sample() {
        gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        let opaque = 0, gold = 0, navy = 0;
        for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 3] > 160) {
          opaque++;
          if (pixels[i] > 175 && pixels[i + 1] > 155 && pixels[i + 2] < 145) gold++;
          if (pixels[i] < 70 && pixels[i + 1] < 95 && pixels[i + 2] < 125) navy++;
        }
        const visible = gold > opaque * .3 && navy > opaque * .05;
        if (opaque > w * h * .8 && visible === selected) resolve(visible);
        else if (++tries < 18) requestAnimationFrame(sample);
        else resolve(null);
      }
      requestAnimationFrame(sample);
    });
  }, { box, selected });
  expect(painted, 'the rendered face must agree with the mark').toBe(selected);
}

// Native multi-sample Chromium touch. WebKit uses a real mouse drag and
// touchscreen taps because Playwright does not expose WebKit touchmove.
async function drag(surface: Locator, dx: number, dy: number, returnToStart = false) {
  const r = (await surface.boundingBox())!;
  const page = surface.page();
  const point = (i: number) => ({ x: r.x + r.width / 2 + dx * (i / 4 - (returnToStart ? 0 : .5)),
    y: r.y + r.height / 2 + dy * (i / 4 - .5) });
  if (page.context().browser()?.browserType().name() === 'chromium') {
    const session = await page.context().newCDPSession(page);
    try {
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(0)] });
      for (const i of (returnToStart ? [1, 2, 3, 4, 2, 1, 0] : [1, 2, 3, 4]))
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(i)] });
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally { await session.detach(); }
  } else {
    await page.mouse.move(point(0).x, point(0).y);
    await page.mouse.down();
    await page.mouse.move(point(4).x, point(4).y, { steps: 4 });
    if (returnToStart) await page.mouse.move(point(0).x, point(0).y, { steps: 4 });
    await page.mouse.up();
  }
}

test('v9.4.1 貨車：手前の箱だけに印、裏・横・真上から観察、段ごとの答え合わせ', async ({ page, browserName }) => {
  test.setTimeout(120000);
  const { q, panel, live, finish } = await open(page, browserName === 'webkit', 'cargo');
  if (q.kind !== 'cargo') throw Error('Cargo fixture changed');
  expect(q.house.stacks.map(stack => stack.length)).toEqual([2, 1, 3, 0]);
  expect(q.choices[q.answer]).toBe(6);
  const orbit = panel.locator('[data-cargo-orbit]');
  const rotate = panel.locator('[data-cargo-rotate]');
  const marks = orbit.locator('[data-cargo-mark]');
  const pressed = orbit.locator('[data-cargo-mark][aria-pressed=true]');
  await expect(panel.locator('[data-cargo-footprint],[data-cargo-side],.spatial-cargo-clues')).toHaveCount(0);
  await expect(panel).not.toContainText(/うえから|まえから|よこから/);
  await expect(orbit).toBeInViewport({ ratio: .95 });
  await expect(rotate).toBeInViewport({ ratio: .95 });
  expect((await rotate.boundingBox())!.height).toBeGreaterThanOrEqual(47.8);
  for (let i = 0; i < q.choices.length; i++)
    await expect(panel.locator('[data-cargo-count]').nth(i)).toBeInViewport({ ratio: .95 });

  async function pose(yaw: number, pitch: number, count: number, selected: number) {
    await expect(orbit).toHaveAttribute('data-cargo-yaw', String(yaw));
    await expect(orbit).toHaveAttribute('data-cargo-pitch', String(pitch));
    await expect(live).toHaveAttribute('data-spatial-orbit-yaw', String(yaw));
    await expect(live).toHaveAttribute('data-spatial-orbit-pitch', String(pitch));
    await expect(live).toHaveAttribute('data-spatial-cargo', 'waiting');
    await expect(marks).toHaveCount(count);
    await expect(pressed).toHaveCount(selected);
  }
  async function toggle(index: number, on: boolean) {
    // DOM is in reading order. Tap the projected centre on the physical
    // surface so a wrong ray, click echo, or covered layer fails the test.
    const target = marks.nth(index);
    const r = (await target.boundingBox())!;
    await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    await expect(target).toHaveAttribute('aria-pressed', String(on));
    await expect(pressed).toHaveCount(Number(on));
    await paintedMark(live, target, on);
  }

  await pose(0, 0, 4, 0);
  await toggle(2, true); // near bottom left
  await toggle(2, false);
  await toggle(2, true);
  await shot(page, 'cargo-front');
  await rotate.tap();
  await pose(90, 0, 5, 0); // adjacent short stack hides the mark
  await rotate.tap();
  await pose(180, 0, 4, 0);
  await toggle(3, true); // far bottom, behind the first mark
  await shot(page, 'cargo-back');
  await rotate.tap();
  await pose(270, 0, 5, 2);
  await shot(page, 'cargo-left');
  // A diagonal peek must render intermediate angles before the finger lifts.
  // Stay below the snap threshold on both axes and keep both marks.
  const bounds = (await orbit.boundingBox())!;
  const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2;
  const span = Math.max(60, Math.min(108, bounds.width * .29, bounds.height * .6));
  await page.mouse.move(x, y);
  await page.mouse.down();
  try {
    await page.mouse.move(x - span * .38, y + span * .28, { steps: 4 });
    await expect.poll(async () => Number(await live.getAttribute('data-spatial-orbit-yaw'))).toBeGreaterThan(300);
    await expect.poll(async () => Number(await live.getAttribute('data-spatial-orbit-pitch'))).toBeGreaterThan(20);
    await shot(page, 'cargo-drag');
  } finally {
    await page.mouse.up();
  }
  await pose(270, 0, 5, 2);
  await rotate.tap();
  await pose(0, 90, 3, 0); // neither base is visible from above
  await shot(page, 'cargo-top');
  await rotate.tap();
  await pose(0, 0, 4, 1);
  await toggle(2, false);
  await drag(orbit, -72, 0);
  await pose(90, 0, 5, 1);
  await drag(orbit, 0, 66);
  await pose(90, 90, 3, 0);
  await drag(orbit, 0, -66);
  await pose(90, 0, 5, 1);
  await finish(q.answer, '6:3');
});

test('v9.4.1 貨車：往復ドラッグはタップにせず、誤答後の別問では印も向きもリセット', async ({ page, browserName }) => {
  const { q, panel, finish } = await open(page, browserName === 'webkit', 'cargo');
  if (q.kind !== 'cargo') throw Error('Cargo fixture changed');
  const gate = page.locator('[data-answer-scaffold]');
  const orbit = panel.locator('[data-cargo-orbit]');
  const boxes = orbit.locator('[data-cargo-mark]');
  const pressed = orbit.locator('[aria-pressed=true]');
  await drag(boxes.nth(2), 56, 0, true);
  await expect(boxes).toHaveCount(4);
  await expect(pressed).toHaveCount(0);
  await panel.locator('[data-cargo-rotate]').tap();
  await expect(orbit).toHaveAttribute('data-cargo-yaw', '90');
  await boxes.first().tap();
  await expect(pressed).toHaveCount(1);
  await panel.locator('[data-spatial-choice="' + ((q.answer + 1) % 3) + '"]').tap();
  await expect(gate).toHaveAttribute('data-phase', 'hint');
  await expect(panel.locator('[data-cargo-rotate]')).toBeDisabled();
  await expect(boxes).toHaveCount(0);
  await expect(gate).toHaveAttribute('data-revision', '1');
  await expect(gate).toHaveAttribute('data-phase', 'ready');
  await expect(orbit).toHaveAttribute('data-cargo-yaw', '0');
  await expect(orbit).toHaveAttribute('data-cargo-pitch', '0');
  await expect(pressed).toHaveCount(0);
  const next = spatialQuestionFor('cargo', (await stored(page))!.spatialExercises!.cargo!);
  if (next.kind !== 'cargo') throw Error('Expected another cargo task');
  expect(next.id).not.toBe(q.id);
  expect(next.level).toBe(q.level);
  await expect(boxes).toHaveCount(next.visible.length);
  const layers = Math.max(...next.house.stacks.map(s => s.length));
  await finish(next.answer, next.choices[next.answer] + ':' + layers, true);
  expect((await stored(page))?.learningEngineV1?.skills.cargo).toMatchObject({ independent: 0, recoveredTransfer: 1 });
});
