import { expect, test, type Locator, type Page } from '@playwright/test';
import { currentSugorokuQuestion, makeSugorokuRun } from '../src/game/save';
import { pilotSaveKey } from '../src/game/pilotProfiles';
import { gridMapQuestionFor, newGridMapExercise, recordGridMapObservation } from '../src/game/gridMapPractice';
import type { GridMapLevel, GridMapQuestion } from '../src/learning/gridMap';
import {
  allSix, choosePilot, empty, enter, genuineTarget, home, launchBoard, parent, prepare,
  questionSlot, run, screen, seek, stored, tap, toHome,
} from './tier1';

const short = /^(chromium-375x667|webkit-667x375|chromium-375x560|chromium-667x375|webkit-844x320|webkit-375x667)$/;
const mission = (page: Page) => page.locator('[data-gridmap-mission]');
const session = (page: Page) => screen(page, 'gridmap-practice');
const cell = (m: Locator, i: number) => m.locator('[data-gridmap-cell="' + i + '"]');
const pick = (m: Locator, q: GridMapQuestion, i: number) => q.mode === 'reverse'
  ? m.locator('[data-gridmap-choice="' + i + '"]') : cell(m, i);
const card = (settings: Locator) => settings.locator('[data-grid-map-observations]');
const observation = (settings: Locator, lv: number) => card(settings).locator('[data-grid-map-observation-level="' + lv + '"]');

async function openMap(page: Page) {
  await home(page).locator('.brain-link').tap();
  const lab = screen(page, 'brain');
  const launch = lab.locator('[data-gridmap-launch]');
  await expect(launch.locator('input').or(launch.and(page.locator('button')))).toHaveAccessibleName(/しれい/);
  await genuineTarget(lab.locator('[data-share-launch]'));
  await tap(launch);
  await expect(session(page)).toBeVisible();
  return mission(page);
}

function fixture(lv: GridMapLevel, useful: (q: GridMapQuestion) => boolean) {
  // Generate the same legal initial cursor as real practice; no question or answer is injected.
  for (let i = 0; i < 512; i++) {
    const seed = Math.imul(i, 0x9e3779b1) >>> 0;
    const trial = newGridMapExercise(undefined, lv, lv, () => (seed + .5) / 0x100000000);
    if (useful(gridMapQuestionFor(trial))) return trial;
  }
  throw Error('Missing map fixture for ' + lv);
}

async function checkMap(m: Locator, q: GridMapQuestion) {
  await expect(m).toHaveAttribute('data-gridmap-level', String(q.level));
  await expect(m).toHaveAttribute('data-gridmap-mode', q.mode);
  await expect(m).toHaveAttribute('data-gridmap-phase', 'play');
  await expect(m.locator('canvas')).toHaveCount(0);
  const copy = await m.evaluate(el => [(el as HTMLElement).innerText,
    ...[...el.querySelectorAll('[aria-label]')].map(x => x.getAttribute('aria-label'))].join(' '));
  expect(copy).not.toMatch(/\p{Script=Han}/u);
  await expect(m.locator('[data-gridmap-cell]')).toHaveCount(q.rows * q.cols);
  await expect(m.locator('[data-gridmap-start]')).toHaveAttribute('data-gridmap-cell', String(q.start));
  await expect(m.locator('h1')).toHaveText(q.prompt);
  await expect(m.locator('h1')).toBeInViewport({ ratio: .98 });
  await genuineTarget(m.locator('[data-gridmap-hint]'));
  await expect(m.locator('[data-gridmap-listen]')).toBeInViewport({ ratio: .98 });
  await expect(m.locator('[data-gridmap-trail]')).toHaveCount(0);
  if (q.mode === 'reverse') await expect(m.locator('[data-gridmap-goal]')).toHaveAttribute('data-gridmap-cell', String(q.target));
  await expect(m.locator('[data-gridmap-goal]')).toHaveCount(q.mode === 'reverse' ? 1 : 0);
  const boxes = await m.locator('[data-gridmap-cell]').evaluateAll(els => els.map(el => {
    const r = el.getBoundingClientRect();
    return { i: Number(el.getAttribute('data-gridmap-cell')), x: r.left, y: r.top,
      inside: r.left >= -1 && r.top >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 };
  }).sort((a, b) => a.i - b.i));
  // Resizing must never reverse an axis or silently transpose the child’s rows/columns.
  for (const [i, box] of boxes.entries()) {
    expect(box.i).toBe(i);
    expect(box.inside).toBe(true);
    if (i % q.cols) {
      expect(box.x).toBeGreaterThan(boxes[i - 1].x);
      expect(Math.abs(box.y - boxes[i - 1].y)).toBeLessThan(1);
    }
    if (i >= q.cols) {
      expect(box.y).toBeGreaterThan(boxes[i - q.cols].y);
      expect(Math.abs(box.x - boxes[i - q.cols].x)).toBeLessThan(1);
    }
    if (q.mode !== 'reverse') await genuineTarget(cell(m, i));
  }
  if (q.level === 2) {
    await expect(m.locator('[data-gridmap-row]')).toHaveCount(q.rows);
    await expect(m.locator('[data-gridmap-col]')).toHaveCount(q.cols);
  }
  if (q.level >= 3) {
    await expect(m.locator('[data-gridmap-train]')).toHaveAttribute('data-gridmap-train', String(q.start));
    const arrows = (box: Locator) => box.locator('[data-gridmap-arrow]').evaluateAll(els =>
      els.map(el => el.getAttribute('data-gridmap-arrow')));
    if (q.mode === 'reverse') {
      await expect(m.locator('[data-gridmap-choice]')).toHaveCount(q.choices.length);
      for (const [i, commands] of q.choices.entries()) {
        const control = pick(m, q, i);
        await genuineTarget(control);
        expect(await arrows(control)).toEqual(commands);
      }
    } else {
      const commands = m.locator('[data-gridmap-commands]');
      await expect(commands).toBeInViewport({ ratio: .98 });
      expect(await arrows(commands)).toEqual(q.steps);
    }
  }
}

async function solveMap(m: Locator, q: GridMapQuestion, fullMotion: boolean) {
  // Observe the real SVG in the live render tree, including whether the board or
  // exercise had already advanced when each station was shown.
  const watch = await m.evaluateHandle((root, key) => {
    const frames: { cell: number | null; phase: string | null; advanced: boolean; near: boolean }[] = [];
    const board = root.closest('[data-screen="sugoroku"]') !== null;
    const load = () => JSON.parse(localStorage.getItem(key) ?? '{}');
    const before = load().sugoroku?.board.solved;
    const observe = () => {
      if (!root.isConnected) return;
      const marker = root.querySelector('[data-gridmap-train]');
      const cell = marker ? Number(marker.getAttribute('data-gridmap-train')) : null;
      const train = marker?.getBoundingClientRect();
      const box = root.querySelector('[data-gridmap-cell="' + cell + '"]')?.getBoundingClientRect();
      const near = !!(box && train && train.width > 0 && train.height > 0 &&
        Math.abs(train.left + train.width / 2 - box.left - box.width / 2) < box.width / 2 &&
        Math.abs(train.top + train.height / 2 - box.top - box.height / 2) < box.height / 2);
      const state = load();
      const frame = { cell, phase: root.getAttribute('data-gridmap-phase'), near,
        advanced: board ? before !== state.sugoroku?.board.solved : !!state.gridMapExercise?.answered };
      if (JSON.stringify(frames.at(-1)) !== JSON.stringify(frame)) frames.push(frame);
    };
    let raf = 0;
    const paint = () => { if (root.isConnected) { observe(); raf = requestAnimationFrame(paint); } };
    const observer = new MutationObserver(observe);
    observer.observe(root, { attributes: true, childList: true, subtree: true,
      attributeFilter: ['data-gridmap-train', 'data-gridmap-phase', 'data-gridmap-step'] });
    paint();
    return () => { observer.disconnect(); cancelAnimationFrame(raf); return frames; };
  }, pilotSaveKey('ao'));
  await tap(pick(m, q, q.answer));
  await expect(m).toHaveCount(0, { timeout: 25000 });
  const seen = await watch.evaluate(stop => stop());
  await watch.dispose();
  // Storage is committed synchronously; WebKit may still show the old section
  // until React unmounts it. Only geometry observed BEFORE that write counts.
  const handoff = seen.findIndex(f => f.advanced);
  const beforeHandoff = handoff < 0 ? seen : seen.slice(0, handoff);
  const reveal = beforeHandoff.filter(f => f.phase === 'reveal');
  expect(reveal.length, JSON.stringify(seen)).toBeGreaterThan(0);
  if (q.level >= 3) {
    const path = [q.start];
    for (const step of q.steps) path.push(path.at(-1)! + ({ U: -q.cols, D: q.cols, L: -1, R: 1 })[step]);
    expect(path.at(-1)).toBe(q.target);
    const stops = beforeHandoff.filter(f => f.near).map(f => f.cell);
    const arrived = stops.filter((value, i) => i === 0 || value !== stops[i - 1]);
    expect(reveal.some(f => f.near && f.cell === q.target), JSON.stringify(seen)).toBe(true);
    expect(arrived.at(-1)).toBe(q.target);
    if (fullMotion) expect(arrived).toEqual(path);
  }
}

const cases: [GridMapLevel, string, (q: GridMapQuestion) => boolean][] = [
  [1, 'たての順番', q => q.mode === 'ordinal' && q.rows === 4 && q.target === 1],
  [1, 'よこの順番', q => q.mode === 'ordinal' && q.cols === 4 && q.target === 2],
  [1, 'ほしのとなり', q => q.mode === 'neighbor' && q.cols === 4],
  [2, '交点', q => q.cols === 3 && q.rows === 3 && q.target === 5],
  [3, '2手', q => q.steps.join('') === 'UR'],
  [4, '3手', q => q.mode === 'predict'],
  [4, '逆算', q => q.mode === 'reverse' && q.choices.length === 3 && q.answer === 2],
];
for (const [lv, name, useful] of cases) {
  test('v8.2 しれい Lv' + lv + '：' + name + '・実タッチと到着の順序', async ({ page, browserName }, info) => {
    test.skip(!short.test(info.project.name), '小型端末の縦横・両エンジン');
    test.setTimeout(110000);
    const save = empty('ao');
    save.progressSettings = { preset: 'auto', perTheme: { gridMap: lv } };
    save.reducedFx = lv < 3;
    save.gridMapExercise = fixture(lv, useful);
    let q = gridMapQuestionFor(save.gridMapExercise);
    const errors = await prepare(page, save, browserName === 'webkit');
    const m = await openMap(page);
    await checkMap(m, q);
    if (lv === 2) {
      const size = page.viewportSize()!;
      await page.setViewportSize({ width: size.height, height: size.width });
      await checkMap(m, q);
      await page.setViewportSize(size);
      await checkMap(m, q);
      expect((await stored(page))?.gridMapExercise).toEqual(save.gridMapExercise);
      await tap(cell(m, q.target - 1)); // correct row, wrong column
      await expect.poll(async () => (await stored(page))?.gridMapExercise?.progress?.wrong).toBe(true);
      expect((await stored(page))?.gridMapProgress).toBeUndefined();
      await expect(m).toHaveAttribute('data-gridmap-phase', 'play');
      await expect(page.locator('[data-answer-scaffold]')).toHaveAttribute('data-revision', '1');
      const original = q;
      q = gridMapQuestionFor((await stored(page))!.gridMapExercise!);
      expect(q.id).not.toBe(original.id);
      expect(q.mode).toBe(original.mode);
      await checkMap(m, q);
    }
    if (q.mode === 'reverse') {
      await tap(m.locator('[data-gridmap-hint]'));
      await expect.poll(async () => (await stored(page))?.gridMapExercise?.progress?.assisted).toBe(true);
      await expect(m.locator('[data-gridmap-train]')).toHaveAttribute('data-gridmap-train', String(q.start));
    }
    await solveMap(m, q, !save.reducedFx);
    await expect(session(page)).toHaveAttribute('data-gridmap-mode', 'answered');
    const independent = lv !== 2 && q.mode !== 'reverse';
    const result = (await stored(page))?.gridMapProgress;
    expect(result?.[lv]).toMatchObject({ completed: 1, independent: Number(independent), supported: Number(!independent) });
    if (lv === 3 || q.mode === 'reverse') {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await enter(page);
      await openMap(page);
      await expect(session(page)).toHaveAttribute('data-gridmap-mode', 'answered');
      expect((await stored(page))?.gridMapProgress).toEqual(result);
      await toHome(page);
      const settings = await parent(page);
      await expect(observation(settings, lv)).toHaveAttribute('data-grid-map-observation-status', independent ? 'independent' : 'supported');
    }
    expect(errors).toEqual([]);
  });
}

test('v8.2 位置と移動：保護者の観察・自動と手動・パイロット分離', async ({ page }, info) => {
  test.skip(!short.test(info.project.name), '小型端末の縦横');
  test.setTimeout(150000);
  const ao = empty('ao'), ri = empty('riku');
  for (let i = 0; i < 5; i++) ao.gridMapProgress = recordGridMapObservation(ao.gridMapProgress, 1, i !== 0);
  ri.gridMapProgress = recordGridMapObservation(undefined, 3, false);
  const errors = await prepare(page, ao, true, ri);
  await expect(home(page).locator('.version')).toHaveText('3D v9.4.2');
  await expect(card(page.locator('main'))).toHaveCount(0);
  const settings = await parent(page);
  const map = card(settings);
  await expect(map).toContainText('位置と移動（しれいマップえき）');
  await expect(map).not.toContainText(/ランキング|順位|偏差値|きょうだい|あお|りく|%|％/);
  await expect(map.locator('[data-grid-map-home-tip]')).toContainText('2×3');
  await expect(map.locator('[data-grid-map-home-tip]')).toHaveAttribute('data-grid-map-home-tip', '2');
  await expect(observation(settings, 1)).toHaveAttribute('data-grid-map-observation-status', 'independent');
  await expect(settings.locator('[data-progress-theme]')).toHaveCount(20);
  const menu = settings.locator('[data-progress-themes]');
  const selector = menu.locator('[data-progress-theme=gridMap]');
  async function setLevel(value: string) {
    if (await menu.getAttribute('open') === null) await menu.locator('summary').tap();
    await selector.selectOption(value);
    await expect(selector).toHaveValue(value);
  }
  await setLevel('4');
  await setLevel('auto');
  await settings.locator('[data-pilot-choice=riku]').tap();
  await expect(settings).toHaveAttribute('data-parent-pilot', 'riku');
  await expect(page.locator('main')).toHaveAttribute('data-pilot', 'ao');
  await expect(observation(settings, 1)).toHaveAttribute('data-grid-map-observation-status', 'unobserved');
  await expect(observation(settings, 3)).toHaveAttribute('data-grid-map-observation-status', 'supported');
  await expect(map.locator('[data-grid-map-home-tip]')).toHaveAttribute('data-grid-map-home-tip', '3');
  await setLevel('4');
  expect((await stored(page, 'riku'))?.progressSettings?.perTheme?.gridMap).toBe(4);
  expect((await stored(page, 'ao'))?.progressSettings?.perTheme?.gridMap).toBe('auto');
  await toHome(page);
  await expect(await openMap(page)).toHaveAttribute('data-gridmap-level', '2');
  await toHome(page);
  const beforeSwitch = await stored(page);
  await choosePilot(page, 'riku');
  await expect(await openMap(page)).toHaveAttribute('data-gridmap-level', '4');
  expect(await stored(page)).toEqual(beforeSwitch);
  expect((await stored(page, 'riku'))?.gridMapProgress).toEqual(ri.gridMapProgress);
  expect(errors).toEqual([]);
});

test('v8.2 全6：しれい・めいろ・4立体を含む10問と報酬1回', async ({ page, browserName }, info) => {
  test.skip(!/^(chromium|webkit)-390x844$/.test(info.project.name), '両エンジンの標準縦');
  test.setTimeout(460000);
  const save = empty('ao');
  save.progressSettings = { preset: 'auto', perTheme: { gridMap: 4, turntable: 4, cargo: 4, bridge: 3, camera: 4 } };
  const scored = await allSix(page, browserName, save, .01, 'gridMap', 'rescue', async q => {
    if (q.kind !== 'gridMap' || q.mode !== 'reverse' || q.level !== 4) throw Error('Expected Lv4 command selection');
    const m = mission(page);
    await checkMap(m, q);
    await solveMap(m, q, false);
  });
  expect(scored?.gridMapProgress?.[4]).toMatchObject({ completed: 1, independent: 1, supported: 0 });
  expect(scored?.shareProgress).toBeUndefined();
});

test('v8.2 短横の盤：誤答のまま再開しても列車の到着と観察は1回', async ({ page }, info) => {
  test.skip(!/^(chromium|webkit)-844x320$/.test(info.project.name), '横長の最小高');
  test.setTimeout(150000);
  const ao = empty('ao'), ri = empty('riku');
  ao.progressSettings = { preset: 'auto', perTheme: { gridMap: 3 } };
  ao.sugoroku = seek(makeSugorokuRun(ao, () => .01), 'rescue');
  const q = currentSugorokuQuestion(ao.sugoroku);
  if (q?.kind !== 'gridMap' || q.level !== 3) throw Error('Expected Lv3 map gate');
  const errors = await prepare(page, ao, true, ri);
  const field = await launchBoard(page);
  await expect(questionSlot(field)).toHaveAttribute('data-question-slot', 'rescue');
  await expect(field.locator('.sg-checkpoint-name')).toContainText('しれい マップえき');
  const m = mission(page);
  await checkMap(m, q);
  await tap(cell(m, (q.target + 1) % (q.rows * q.cols)));
  await expect.poll(async () => (await run(page)).gridMapInput?.wrong).toBe(true);
  const mid = await run(page);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await enter(page);
  await launchBoard(page);
  expect(await run(page)).toEqual(mid);
  await checkMap(m, q);
  await solveMap(m, q, false);
  await expect.poll(async () => (await run(page)).board.solved).toBe(mid.board.solved + 1);
  expect((await stored(page))?.gridMapProgress?.[3]).toMatchObject({ completed: 1, independent: 0, supported: 1 });
  expect((await stored(page, 'riku'))?.gridMapProgress).toBeUndefined();
  expect(errors).toEqual([]);
});
