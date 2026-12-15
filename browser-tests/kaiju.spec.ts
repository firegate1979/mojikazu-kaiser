import { expect, test, type Page, type Locator } from '@playwright/test';
import { newSave } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { station } from '../src/game/routes';
import { kaijuFor } from '../src/game/kaiju';

// Use real WebGL/CPU frames, stepping past waits with Playwright's clock.
async function press(control: Locator) {
  await control.evaluate((el) => ((el.querySelector('input') ?? el) as HTMLElement).click());
}
async function start(page: Page, distance: number) {
  const save = { ...newSave(), name: 'あお', sound: false, distance };
  await page.addInitScript(
    ({ save, key }) => {
      localStorage.setItem(key, JSON.stringify(save));
      const stats = { released: [] as string[], contexts: 0, lost: 0 };
      Object.assign(window, { stats });
      const seen = new WeakSet<HTMLCanvasElement>();
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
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
  await press(page.locator('.tap').filter({ hasText: 'ロボ' }));
  await step(page, 100);
}
async function step(page: Page, ms: number) {
  await page.clock.fastForward(ms);
  await page.clock.fastForward(40);
}
async function checkFrame(page: Page, cue: string) {
  const gl = page.locator('.pilot-3d[data-memory]');
  await expect(gl).toHaveAttribute('data-cue', cue, { timeout: 2000 });
  await expect(page.locator('.pilot-scene,.startup,.render-retry')).toHaveCount(0);
}
// Steps the clock in small slices until the pilot reaches a state (a cue, or any attribute check).
async function until(page: Page, done: () => Promise<boolean>, maxMs: number, slice = 60) {
  for (let t = 0; t <= maxMs; t += slice + 40) {
    if (await done()) return;
    await step(page, slice);
  }
  expect(await done(), 'state not reached in ' + maxMs + ' ms').toBe(true);
}
const cueIs = (page: Page, cue: string) => async () => (await page.locator('.pilot-3d').getAttribute('data-cue')) === cue;
for (const distance of [22, 12, 29, 19, 39]) {
  const spec = kaijuFor(station(distance).enemy);
  test('怪獣 ' + spec.rig + ' 反射・気絶・とどめ・浄化（1戦1体）', async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.text().includes('3D renderer restart')) errors.push(m.text());
    });
    await start(page, distance);
    await press(page.locator('.test-trigger'));
    await step(page, 200);
    const gl = page.locator('.pilot-3d');
    const pilot = page.locator('.pilot');
    await checkFrame(page, 'spawn');
    await expect(gl).toHaveAttribute('data-rig', spec.rig);
    await expect(pilot).toHaveAttribute('data-limit', spec.form ? '35' : '30');
    await step(page, 600);
    await checkFrame(page, 'roar');
    // First normal attack at 3 s.
    await until(page, cueIs(page, 'attack'), 3000);
    await expect(pilot).toHaveAttribute('data-normal', spec.attacks[0]);
    // The special warning at 7 s (bosses 6.5 s).
    await until(page, cueIs(page, 'charge'), 6000, 30);
    const alert = page.locator('.enemy-alert');
    await expect(alert).toHaveAttribute('data-special', spec.special.label);
    await expect(page.locator('.pilot-pad[data-warn] .defend.pulse')).toBeVisible();
    for (const el of await page.locator('.enemy-alert,.enemy-status,.pilot-pad .tap,.pilot-3d').all()) {
      await expect(el).toBeInViewport({ ratio: 0.99 });
      expect(await el.evaluate((n) => n.scrollWidth <= n.clientWidth + 1 && n.scrollHeight <= n.clientHeight + 1)).toBeTruthy();
    }
    const box = (await gl.boundingBox())!;
    const band = (await alert.boundingBox())!;
    expect(band.y + band.height).toBeLessThanOrEqual(box.y + 1);
    if (distance === 39) await page.screenshot({ path: info.outputPath('warning.png'), scale: 'css' });
    await press(page.locator('.defend .blue'));
    await step(page, 1990);
    await checkFrame(page, 'fire');
    await step(page, spec.special.form === 'orb' ? 870 : 240);
    await checkFrame(page, 'block');
    await step(page, 350);
    await step(page, 400);
    await checkFrame(page, 'knock');
    await step(page, 760);
    await checkFrame(page, 'stun');
    const max = spec.form ? 52 : 40;
    await expect(pilot).toHaveAttribute('data-hp', String(max - Math.round(max * (spec.form ? 0.25 : 0.3))));
    if (distance === 22 || distance === 29) {
      // Dizzy combo: double damage, but melee alone can never finish (finishing lock).
      const before = Number(await pilot.getAttribute('data-hp'));
      for (let i = 0; i < 3; i++) {
        await press(page.locator('.pilot-pad .red'));
        await step(page, 570);
        await step(page, 230);
      }
      await expect(pilot).toHaveAttribute('data-move', 'dive');
      expect(Number(await pilot.getAttribute('data-hp'))).toBeLessThan(before);
      expect(Number(await pilot.getAttribute('data-hp'))).toBeGreaterThan(0);
    }
    // The rainbow beam lights up by 20 s (boss 24 s); fire it once no warning is running.
    await until(page, async () => (await pilot.getAttribute('data-ready')) === 'true', 24000, 200);
    await until(page, async () => !(await page.locator('.pilot-pad[data-warn]').count()), 6000, 100);
    await expect(page.locator('.pilot-pad .gold.charged')).toBeVisible();
    await press(page.locator('.pilot-pad .gold'));
    await step(page, 1550);
    await step(page, 360);
    await expect(pilot).toHaveAttribute('data-hp', '0');
    await checkFrame(page, 'down');
    await step(page, 1400);
    await checkFrame(page, 'thud');
    await step(page, 300);
    await checkFrame(page, 'sparks');
    await step(page, 850);
    await checkFrame(page, 'explode');
    await step(page, 450);
    await checkFrame(page, 'purify');
    await expect(page.locator('.kaiju-card')).toBeVisible();
    // One kaiju per battle: no second one, the battle ends and returns to the hangar.
    await step(page, spec.form ? 1800 : 1200);
    await expect(pilot).toHaveAttribute('data-action', 'victory');
    await expect(pilot).toHaveAttribute('data-card', String(station(distance).enemy));
    console.log(spec.rig, await gl.getAttribute('data-renderer'));
    await step(page, 1000);
    await expect(page.locator('.hangar-3d canvas[data-memory]')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('怪獣と格納庫への30往復', async ({ page }, info) => {
  test.skip(!info.project.name.endsWith('390x844'));
  test.setTimeout(300000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page, 39);
  for (let i = 0; i < 30; i++) {
    await press(page.locator('.test-trigger'));
    await step(page, 300);
    await checkFrame(page, 'spawn');
    await expect(page.locator('.pilot-3d')).toHaveAttribute('data-rig', 'cosmic');
    // Jump to the unlock time of the boss beam, then finish it.
    await step(page, 24000);
    await expect(page.locator('.pilot')).toHaveAttribute('data-ready', 'true');
    await press(page.locator('.pilot-pad .gold'));
    await step(page, 1550);
    await step(page, 360);
    await checkFrame(page, 'down');
    await step(page, 1400);
    await checkFrame(page, 'thud');
    await step(page, 1200);
    await checkFrame(page, 'explode');
    await expect(page.locator('.pilot')).toHaveAttribute('data-card', '26');
    await press(page.locator('.pilot-top .tap'));
    await step(page, 160);
    await expect(page.locator('.hangar-3d canvas[data-memory]')).toBeVisible();
  }
  const stats = await page.evaluate(() => Reflect.get(window, 'stats'));
  console.log(stats.contexts, stats.released.length, [...new Set(stats.released)]);
  expect(stats.contexts).toBe(1);
  expect(stats.lost).toBe(0);
  expect(stats.released.length).toBeGreaterThanOrEqual(60);
  expect([...new Set(stats.released)]).toEqual(['0,0']);
  expect(errors).toEqual([]);
});

test('ジャンプ・押し戻し・遅れシールドと35秒の自動フィニッシュ', async ({ page }, info) => {
  test.skip(!info.project.name.endsWith('375x560'));
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page, 14);
  await press(page.locator('.test-trigger'));
  const pilot = page.locator('.pilot');
  await step(page, 650);
  await expect(pilot).toHaveAttribute('data-limit', '35');
  // 6.5 s: jump over the first special.
  await until(page, cueIs(page, 'charge'), 8000, 30);
  await page.locator('.flight-zone').tap();
  await step(page, 2070);
  await step(page, 260);
  await checkFrame(page, 'dodge');
  // 16.5 s: the second one hits.
  await until(page, cueIs(page, 'charge'), 12000, 30);
  await step(page, 2050);
  await step(page, 270);
  await checkFrame(page, 'push');
  // 26.5 s: the third one hits too, but a late shield still reflects it.
  await until(page, cueIs(page, 'charge'), 12000, 30);
  await step(page, 2050);
  await step(page, 270);
  await checkFrame(page, 'push');
  await step(page, 540);
  await press(page.locator('.defend .blue'));
  await step(page, 100);
  await checkFrame(page, 'block');
  await step(page, 750);
  await step(page, 750);
  await checkFrame(page, 'stun');
  // 32 s: the last-chance call.
  await until(page, async () => (await pilot.getAttribute('data-last')) === 'true', 4000, 100);
  await expect(page.locator('.pilot-pad .gold.last')).toBeVisible();
  // 35 s: Kaiser fires the rainbow beam by itself and always wins.
  await until(page, async () => (await pilot.getAttribute('data-action')) === 'beam', 6000, 100);
  await until(page, cueIs(page, 'down'), 2000, 60);
  await expect(pilot).toHaveAttribute('data-hp', '0');
  await until(page, async () => (await pilot.getAttribute('data-action')) === 'victory', 6000, 100);
  await step(page, 1000);
  await expect(page.locator('.hangar-3d canvas[data-memory]')).toBeVisible();
  expect(errors).toEqual([]);
});
