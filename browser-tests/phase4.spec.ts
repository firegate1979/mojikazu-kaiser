import { openParentSettings } from './tier1';
import { expect, test, type Page, type Locator } from '@playwright/test';
import { newSave } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { solveMaze, solveDots, solveTangram } from './layout';

import { kaiju } from '../src/game/kaiju';

// Use real WebGL/CPU frames, stepping past waits with Playwright's clock.
async function press(control: Locator) {
  await control.evaluate((el) => ((el.querySelector('input') ?? el) as HTMLElement).click());
}
async function start(page: Page, distance: number) {
  const save = {
    ...newSave(),
    name: 'あお',
    sound: false,
    distance,
    focus: 'read',
    collected: Array.from({ length: 32 }, (_, i) => i),
  };
  await page.addInitScript(
    ({ save, key }) => {
      localStorage.setItem(key, JSON.stringify(save));
      const stats = { released: [] as string[], contexts: 0, lost: 0 };
      Object.assign(window, { stats });
      const seen = new WeakSet<HTMLCanvasElement>();
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        if (type === 'webgl2') args[0] = { ...(args[0] as object), preserveDrawingBuffer: true };
        const result = Reflect.apply(get, this, [type, ...args]);
        if (result && type === 'webgl2' && !seen.has(this)) {
          seen.add(this);
          stats.contexts++;
          this.addEventListener('webglcontextlost', () => stats.lost++);
          new MutationObserver((records) => {
            for (const record of records) if (record.oldValue) stats.released.push(record.oldValue);
          }).observe(this, { attributes: true, attributeOldValue: true, attributeFilter: ['data-released'] });
        }
        return result;
      } as typeof get;
    },
    { save, key: saveKey },
  );
  const time = new Date();
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(+time + 1000));
  await page.goto(process.env.KAISER_URL ?? '/');
  await press(page.locator('.launch'));

  await step(page, 100);
}
const brainKinds = ['shape', 'pattern', 'compare', 'order', 'odd', 'memory', 'maze', 'dots', 'tangram'];
// The right answer of a ひらめき question; ⚡ メモリー first plays its flash on the paused clock.
async function solveBrain(page: Page, q: Locator) {
  if (await q.getAttribute('data-screen') === 'maze') return solveMaze(q, ms => step(page, ms));
  if (await q.getAttribute('data-screen') === 'dots') return solveDots(q);
  if (await q.getAttribute('data-screen') === 'tangram') return solveTangram(q);
  if (await q.getAttribute('data-screen') === 'memory') {
    for (let t = 0; t < 15000 && await q.getAttribute('data-phase') !== 'input'; t += 500) await step(page, 500);
    for (const n of [1, 2, 3]) {
      const panel = q.locator(`.memory-panel:has([data-order="${n}"])`);
      if (await panel.count()) await press(panel);
    }
  } else await press(q.locator('.choice:has([data-correct])'));
}
async function step(page: Page, ms: number) {
  await page.clock.fastForward(ms);
  await page.clock.fastForward(40);
}

async function layout(page: Page, selector: string) {
  const bad = await page.locator(selector).evaluateAll((nodes) => {
    const boxes = nodes.map((n) => n.getBoundingClientRect());
    return nodes
      .filter((n, i) => {
        const b = boxes[i];
        return (
          b.width < 1 ||
          b.height < 1 ||
          b.left < -0.5 ||
          b.top < -0.5 ||
          b.right > innerWidth + 1 ||
          b.bottom > innerHeight + 1 ||
          n.scrollWidth > n.clientWidth + 1 ||
          n.scrollHeight > n.clientHeight + 1 ||
          boxes.some(
            (r, j) =>
              j < i &&
              Math.min(r.right, b.right) > Math.max(r.left, b.left) + 1 &&
              Math.min(r.bottom, b.bottom) > Math.max(r.top, b.top) + 1,
          )
        );
      })
      .map((n) => n.className + ' ' + n.textContent);
  });
  expect(bad).toEqual([]);
}

test('3D v6.4 全カード・対峙・ライバル決戦', async ({ page }, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.text().includes('3D renderer restart') || m.type() === 'error') errors.push(m.text());
  });
  await start(page, 49);
  await expect(page.locator('.version')).toHaveText('3D v10.1');
  const click = (selector: string) => press(page.locator(selector));
  await click('.map-link');
  await click('.route-map > .gold');
  await step(page, 400);
  await expect(page.locator('.battle-3d')).toHaveAttribute('data-awake', 'true');
  await click('.back');
  await press(page.locator('.tap').filter({ hasText: 'ずかん' }));
  const open = async (i: number) => {
    await press(page.locator('.book-card').nth(i));
    await step(page, 150);
    await expect(page.locator('.zukan-3d[data-memory]')).toBeVisible();
  };
  await open(32);
  await expect(page.locator('.zukan h2')).toHaveText('🔒');
  await click('.zukan-close');
  await click('.back');
  await click('.map-link');
  await click('.rival');
  const gl = page.locator('.battle-3d');
  const kinds: string[] = [];
  for (let i = 0; i < 5; i++) {
    await step(page, 300);
    await expect(gl).toHaveAttribute('data-enemy', '32');
    await layout(page, '.choice,.replay');
    const kind = (await page.locator('.battle-mission .mission[data-screen]').getAttribute('data-screen'))!;
    kinds.push(kind);
    const q = page.locator('.mission-' + kind);
    if (brainKinds.includes(kind)) {
      await solveBrain(page, q);
      await step(page, 70);
      await step(page, 460);
      await expect(gl).toHaveAttribute('data-cue', 'flinch');
      await expect(gl).toHaveAttribute('data-barriers', String(4 - i));
      await step(page, 280);
      continue;
    }
    const n = await q
      .locator('.core-row')
      .evaluateAll((rows) => rows.reduce((s, r) => s + Number(r.getAttribute('data-lit')), 0));
    const value =
      kind === 'word'
        ? await q.locator('.word-display').getAttribute('aria-label')
        : kind === 'read'
          ? await q.locator('.letter-display strong').textContent()
          : String(kind === 'complement' ? 10 - n : n);
    if (!i) {
      await press(
        q
          .locator('.choice')
          .filter({ hasNotText: new RegExp('^' + value + '$') })
          .first(),
      );
      await step(page, 100);
      await step(page, 370);
      await expect(gl).toHaveAttribute('data-cue', 'guard');
      await expect(gl).toHaveAttribute('data-barriers', '5');
      await page.screenshot({ path: info.outputPath('guard.png'), scale: 'css' });
      await step(page, 550);
    }
    for (const answer of kind === 'word' ? [...value!] : [value!])
      await press(q.locator('.choice[aria-label="' + answer + '"], .choice:has(input[aria-label="' + answer + '"])'));
    await step(page, 70);
    await step(page, 460);
    await expect(gl).toHaveAttribute('data-cue', 'flinch');
    await expect(gl).toHaveAttribute('data-barriers', String(4 - i));
    await step(page, 280);
  }
  // Line 3 numbers and letters, one ひらめき and the boss scan as the fifth.
  expect(kinds.slice(0, 2)).toEqual(['complement', 'teens']);
  expect(kinds.filter((k) => brainKinds.includes(k))).toHaveLength(2);
  expect(brainKinds).toContain(kinds[4]);
  await layout(page, '.beam-trigger');
  for (let i = 0; i < 5; i++) await click('.beam-trigger');
  await step(page, 1450);
  // The short knockout scene: down → thud → sparks → explode → purify.
  const cues: string[] = [];
  for (let t = 0; t < 2600 && cues.at(-1) !== 'purify'; t += 100) {
    await step(page, 60);
    const cue = (await gl.getAttribute('data-cue'))!;
    if (cues.at(-1) !== cue) cues.push(cue);
  }
  expect(cues.filter((c) => ['down', 'thud', 'sparks', 'explode', 'purify'].includes(c))).toEqual(
    ['down', 'thud', 'sparks', 'explode', 'purify']);
  for (let t = 0; t < 3000 && !(await page.locator('.movie-skip .tap').count()); t += 100) await step(page, 60);
  await click('.movie-skip .tap');
  await step(page, 850);
  // The route collection is still the rival card. The separate wanted
  // battle uses its armored mecha, never an automatic finishing beam.
  const pilot = page.locator('.pilot');
  await expect(pilot).toHaveAttribute('data-card','15');
  await expect(pilot).toHaveAttribute('data-limit','35');
  await expect(pilot).toHaveAttribute('data-hp','74');
  await layout(page,'.pilot-pad .tap,.pilot-top .tap');
  await click('[data-assist=together]');
  for (let round=0;round<5;round++) {
    await step(page,5400);
    await expect(pilot).toHaveAttribute('data-v90-phase','reflect');
    await click('[data-action-v9=guard]');
    if (await pilot.getAttribute('data-v90-phase')==='won') break;
    await step(page,750);
    await click('[data-action-v9=weak]');
    if (await pilot.getAttribute('data-v90-phase')==='won') break;
  }
  await expect(pilot).toHaveAttribute('data-hp','0');
  await step(page,2600);
  await expect(page.locator('.pilot-3d')).toHaveAttribute('data-cue','explode');
  await step(page,2300);
  await expect(pilot).toHaveAttribute('data-action','victory');
  await click('.pilot-top .tap');
  await step(page,1000);
  await expect(page.locator('[data-screen=finish]')).toBeVisible();
  await expect(page.locator('[data-screen=capsule]')).toHaveCount(0);
  await click('.finish-actions .purple');
  const save = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), saveKey);
  expect(save.distance).toBe(49);
  expect(save.collected).toContain(32);
  await press(page.locator('.tap').filter({ hasText: 'ずかん' }));
  const signatures = new Set();
  for (let i = 0; i < 33; i++) {
    await open(i);
    await layout(page, '.zukan-3d,.zukan button');
    const canvas = page.locator('.zukan-3d');
    await canvas.evaluate((el) => {
      requestAnimationFrame(() => {
        const target = document.createElement('canvas');
        target.width = target.height = 80;
        const ctx = target.getContext('2d')!;
        ctx.drawImage(el as HTMLCanvasElement, 0, 0, 80, 80);
        const pixels = ctx.getImageData(0, 0, 80, 80).data;
        el.setAttribute('data-pixels', String(pixels.reduce((a, x) => (a * 31 + x) >>> 0, 0)));
      });
    });
    await step(page, 100);
    const hash = await canvas.getAttribute('data-pixels');
    expect(Number(hash), String(i)).toBeGreaterThan(0);
    if (kaiju[i]) signatures.add(hash);
    if (info.project.name === 'chromium-375x560' && kaiju[i] && ![24, 32].includes(i))
      await page.screenshot({ path: info.outputPath('card-' + i + '.png'), scale: 'css' });
    if ([0, 3, 5, 24, 31, 32].includes(i)) {
      await page.screenshot({ path: info.outputPath('card-' + i + '.png'), scale: 'css' });
      const box = (await canvas.boundingBox())!;
      const zoom = await canvas.getAttribute('data-zoom');
      await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5, { steps: 5 });
      await page.mouse.up();
      await canvas.evaluate((el) => el.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, cancelable: true })));
      await step(page, 100);
      expect(await canvas.getAttribute('data-zoom')).not.toBe(zoom);
      expect(Number(await canvas.getAttribute('data-orbit'))).not.toBe(0);
      for (const j of [1, 2, 3, 0]) {
        await press(page.locator('.zukan-actions button').nth(j));
        await step(page, 100);
        await step(page, 720);
        await expect(canvas).toHaveAttribute('data-action', String(j));
        if (j === 3) await step(page, 980);
      }
    }
    await click('.zukan-close');
  }
  expect(signatures.size).toBe(20);
  const stats = await page.evaluate(() => Reflect.get(window, 'stats'));
  console.log(info.project.name, stats.contexts, stats.released.length, [...new Set(stats.released)], errors);
  expect(stats.contexts).toBe(1);
  expect(stats.lost).toBe(0);
  if (stats.contexts) {
    expect(stats.released.length).toBeGreaterThanOrEqual(33);
    expect([...new Set(stats.released)]).toEqual(['0,0']);
  }
  expect(errors).toEqual([]);
});

test('保護者による先行解放と再ロック', async ({ page }, info) => {
  test.skip(!info.project.name.endsWith('375x560'));
  await start(page, 0);
  for (const unlocked of [false, true, false]) {
    await press(page.locator('.map-link'));
    await expect(page.locator('.rival')).toHaveCount(Number(unlocked));
    await press(page.locator('.back'));
    if (
      unlocked === false &&
      (await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).rival === false, saveKey))
    )
      break;
    await press(page.locator('.gear'));
    const [a, b] = (await page.locator('.gate label').innerText()).match(/\d+/g)!.map(Number);
    await page.locator('#gate-answer').fill(String(a * b));
    await press(page.locator('.gate button'));
    await openParentSettings(page);
    await press(page.locator('[data-screen=settings] button.utility[aria-pressed]:not([data-parent-sound])'));
    await press(page.locator('.back'));
    expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).distance, saveKey)).toBe(0);
  }
});
