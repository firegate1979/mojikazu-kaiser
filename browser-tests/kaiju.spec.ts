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
// Preserve real renderer/input paths: only skip wall-clock waits. Together
// pauses at the shield and star, but never chooses either input for the child.
async function finishByPlaying(page:Page) {
  const pilot = page.locator('.pilot');
  await press(pilot.locator('[data-assist=together]'));
  for (let round = 0; round < 5 && await pilot.getAttribute('data-v90-phase') !== 'won'; round++) {
    await step(page,5400);
    await expect(pilot).toHaveAttribute('data-v90-phase','reflect');
    await press(pilot.locator('[data-action-v9=guard]'));
    if (await pilot.getAttribute('data-v90-phase') === 'won') break;
    await step(page,750);
    await expect(pilot).toHaveAttribute('data-ready','true');
    await press(pilot.locator('[data-action-v9=weak]'));
  }
  await expect(pilot).toHaveAttribute('data-v90-phase','won');
  await expect(pilot).toHaveAttribute('data-hp','0');
}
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
    await expect(pilot).toHaveAttribute('data-hp',spec.form ? '74':'36');
    await step(page,480);
    await checkFrame(page,'charge');
    await expect(pilot).toHaveAttribute('data-v90-phase','warning');
    await step(page,790);
    await checkFrame(page,'fire');
    await expect(pilot).toHaveAttribute('data-v90-phase','reflect');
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
    await step(page,160);
    await checkFrame(page,'block');
    await expect(pilot).toHaveAttribute('data-hp',spec.form ? '70' : '32');
    await step(page,650);
    await checkFrame(page,'stun');
    await expect(pilot.locator('.pilot-pad .gold.charged')).toBeVisible();
    await press(page.locator('[data-action-v9=weak]'));
    await step(page,200);
    await checkFrame(page,'knock');
    await expect(pilot).toHaveAttribute('data-armor','false');
    await expect(pilot).toHaveAttribute('data-hp',spec.form ? '58' : '20');
    await step(page,800);
    await checkFrame(page,'attack');
    await expect(pilot).toHaveAttribute('data-normal',spec.attacks[0]);
    await finishByPlaying(page);
    await step(page,50);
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
    // No second kaiju, no auto-exit. The pilot can enjoy the result.
    await step(page, spec.form ? 1800 : 1200);
    await expect(pilot).toHaveAttribute('data-action', 'victory');
    await expect(pilot).toHaveAttribute('data-card', String(station(distance).enemy));
    console.log(spec.rig, await gl.getAttribute('data-renderer'));
    await press(pilot.locator('[data-v90-exit]'));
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
    // Alternate genuine victories with uneventful escapes: both paths release the rig.
    if (i % 2 === 0) {
      await finishByPlaying(page);
      await step(page,100);
      await checkFrame(page,'down');
      await step(page,1320);
      await checkFrame(page,'thud');
      await step(page,1100);
      await checkFrame(page,'explode');
    } else {
      await step(page,35000);
      await expect(page.locator('.pilot')).toHaveAttribute('data-v90-phase','escaped');
      await expect(page.locator('.pilot')).toHaveAttribute('data-hp','74');
    }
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

test('v9.0 みているあいだだけすすむ・まもるとほし・じかんぎれでにげる', async ({ page }, info) => {
  test.skip(!info.project.name.endsWith('375x560'));
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.emulateMedia({reducedMotion:'reduce'});
  await start(page,14);
  await press(page.locator('.test-trigger'));
  const pilot=page.locator('.pilot');
  await expect(pilot).toHaveAttribute('data-limit','35');
  await step(page,1400);
  await expect(pilot).toHaveAttribute('data-v90-phase','warning');
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await step(page,40000);
  await expect(pilot).toHaveAttribute('data-paused','true');
  await expect(pilot).toHaveAttribute('data-v90-phase','warning');
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await step(page,850);
  await press(pilot.locator('[data-action-v9=guard]'));
  await step(page,200);
  await checkFrame(page,'block');
  await step(page,610);
  await checkFrame(page,'stun');
  await expect(pilot).toHaveAttribute('data-hp','70');
  await step(page,34000);
  await expect(pilot).toHaveAttribute('data-v90-phase','escaped');
  await expect(pilot).toHaveAttribute('data-hp','70');
  await expect(pilot).toHaveAttribute('data-action','idle');
  await expect(pilot.locator('.kaiju-card')).toHaveCount(0);
  await press(page.locator('.pilot-top .tap'));
  await step(page,160);
  await expect(page.locator('.hangar-3d canvas[data-memory]')).toBeVisible();
  const stored = await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),saveKey);
  expect(stored.wanted).toBeUndefined();
  expect(errors).toEqual([]);
});
