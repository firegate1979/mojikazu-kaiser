import { showHangarActions } from './controls';
import { tapStage, winFight } from './direct-fight';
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
  await winFight(pilot,ms=>step(page,ms));
  await expect(pilot).toHaveAttribute('data-v90-phase','won');
  await expect(pilot).toHaveAttribute('data-hp','0');
}
for (const distance of [22, 12, 29, 19, 39]) {
  const spec = kaijuFor(station(distance).enemy);
  test('怪獣 ' + spec.rig + ' 自動ガード・連撃・とどめ・浄化（1戦1体）', async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.text().includes('3D renderer restart')) errors.push(m.text());
    });
    await start(page, distance);
    await showHangarActions(page);
    await press(page.locator('.test-trigger'));
    await step(page, 200);
    const gl = page.locator('.pilot-3d');
    const pilot = page.locator('.pilot');
    await checkFrame(page, 'spawn');
    await expect(gl).toHaveAttribute('data-rig', spec.rig);
    await expect(pilot).toHaveAttribute('data-limit', '60');
    await step(page, 600);
    await checkFrame(page, 'roar');
    await expect(pilot).toHaveAttribute('data-hp',spec.form ? '74':'62');
    await step(page,3850);
    await checkFrame(page,'charge');
    await expect(pilot).toHaveAttribute('data-foe','tele');
    await step(page,1120);
    await expect(pilot).toHaveAttribute('data-foe','strike');
    await expect(pilot).toHaveAttribute('data-hp',spec.form ? '74' : '62');
    await tapStage(pilot,'high');
    await step(page,220);
    await expect(pilot).toHaveAttribute('data-impact','1');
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
    await showHangarActions(page);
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

test('v9.0 みているあいだだけすすむ・自動ガード・時間切れでも残りHPを保持', async ({ page }, info) => {
  test.skip(!info.project.name.endsWith('375x560'));
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.emulateMedia({reducedMotion:'reduce'});
  await start(page,14);
  await showHangarActions(page);
  await press(page.locator('.test-trigger'));
  const pilot=page.locator('.pilot');
  await expect(pilot).toHaveAttribute('data-limit','60');
  await step(page,4550);
  await expect(pilot).toHaveAttribute('data-foe','tele');
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await step(page,50000);
  await expect(pilot).toHaveAttribute('data-paused','true');
  await expect(pilot).toHaveAttribute('data-foe','tele');
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await step(page,1180);
  await expect(pilot).toHaveAttribute('data-foe','strike');
  await tapStage(pilot);
  await step(page,220);
  const hp=await pilot.getAttribute('data-hp');
  expect(Number(hp)).toBeLessThan(74);
  await step(page,42000);
  await expect(pilot).toHaveAttribute('data-v90-phase','escaped');
  await expect(pilot).toHaveAttribute('data-hp',hp!);
  await expect(pilot).toHaveAttribute('data-action','idle');
  await expect(pilot.locator('.kaiju-card')).toHaveCount(0);
  await press(page.locator('.pilot-top .tap'));
  await press(page.locator('.pilot-top .tap'));
  await step(page,160);
  await expect(page.locator('.hangar-3d canvas[data-memory]')).toBeVisible();
  const stored = await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),saveKey);
  expect(stored.wanted).toBeUndefined();
  expect(errors).toEqual([]);
});
