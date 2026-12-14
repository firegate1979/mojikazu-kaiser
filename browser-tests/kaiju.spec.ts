import { expect, test, type Page, type Locator } from '@playwright/test';
import { newSave, saveKey } from '../src/game/save';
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
for (const distance of [22, 12, 29, 19, 39]) {
  const spec = kaijuFor(station(distance).enemy);
  test('怪獣 ' + spec.rig + ' 反射・気絶・浄化', async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.text().includes('3D renderer restart')) errors.push(m.text());
    });
    await start(page, distance);
    await press(page.locator('.test-trigger'));
    await step(page, 200);
    const gl = page.locator('.pilot-3d');
    await checkFrame(page, 'spawn');
    await expect(gl).toHaveAttribute('data-rig', spec.rig);
    await step(page, 600);
    await checkFrame(page, 'roar');
    await step(page, 1800);
    for (const [i, id] of spec.attacks.entries()) {
      await step(page, i ? 2810 : 1330);
      await checkFrame(page, 'attack');
      await expect(page.locator('.pilot')).toHaveAttribute('data-normal', id);
      await step(page, 740);
      await step(page, 1300);
      await step(page, 520);
    }
    await step(page, 320);
    await checkFrame(page, 'charge');
    const alert = page.locator('.enemy-alert');
    await expect(alert).toHaveAttribute('data-special', spec.special.label);
    for (const el of await page.locator('.enemy-alert,.enemy-status,.pilot-pad .tap,.pilot-3d').all()) {
      await expect(el).toBeInViewport({ ratio: 0.99 });
      expect(await el.evaluate((n) => n.scrollWidth <= n.clientWidth + 1 && n.scrollHeight <= n.clientHeight + 1)).toBeTruthy();
    }
    const box = (await gl.boundingBox())!;
    const band = (await alert.boundingBox())!;
    expect(band.y + band.height).toBeLessThanOrEqual(box.y + 1);
    if (distance === 39) await page.screenshot({ path: info.outputPath('warning.png'), scale: 'css' });
    await page.locator('.defend .blue').tap();
    await step(page, 1990);
    await checkFrame(page, 'fire');
    await step(page, spec.special.form === 'orb' ? 870 : 240);
    await checkFrame(page, 'block');
    await step(page, 350);
    await step(page, 400);
    await checkFrame(page, 'knock');
    await step(page, 760);
    await checkFrame(page, 'stun');
    if (spec.form) await expect(page.locator('.pilot')).toHaveAttribute('data-awake', 'true');
    if (distance === 22 || distance === 29) {
      for (let i = 0; i < 3; i++) {
        if (i === 2) {
          await step(page, 2200);
          await step(page, 950);
        }
        await press(page.locator('.pilot-pad .red'));
        await step(page, 570);
        if (i !== 2) await step(page, 230);
      }
      await expect(page.locator('.pilot')).toHaveAttribute('data-move', 'dive');
    } else {
      await step(page, 3900);
      await step(page, 950);
      await press(page.locator('.pilot-pad .gold'));
      await step(page, 1550);
      await step(page, 360);
    }
    await expect(page.locator('.pilot')).toHaveAttribute('data-hp', '0');
    await checkFrame(page, 'down');
    await step(page, 1900);
    await checkFrame(page, 'thud');
    await step(page, 460);
    await checkFrame(page, 'sparks');
    await step(page, 1170);
    await checkFrame(page, 'explode');
    await step(page, 680);
    await checkFrame(page, 'purify');
    await expect(page.locator('.kaiju-card')).toBeVisible();
    await step(page, 2600);
    await checkFrame(page, 'spawn');
    console.log(spec.rig, await gl.getAttribute('data-renderer'));
    expect(errors).toEqual([]);
  });
}

test('怪獣交代と格納庫への30往復', async ({ page }, info) => {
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
    for (let j = 0; j < 3; j++) await press(page.locator('.pilot-pad .gold'));
    await step(page, 1550);
    await step(page, 360);
    await checkFrame(page, 'down');
    await step(page, 1940);
    await checkFrame(page, 'thud');
    await step(page, 1600);
    await checkFrame(page, 'explode');
    await step(page, 3200);
    await checkFrame(page, 'spawn');
    await expect(page.locator('.pilot')).toHaveAttribute('data-card', '23');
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

test('ジャンプ・押し戻し・遅れシールドと自動勝利', async ({ page }, info) => {
  test.skip(!info.project.name.endsWith('375x560'));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page, 14);
  await press(page.locator('.test-trigger'));
  await step(page, 650);
  await step(page, 1650);
  await step(page, 9800);
  await checkFrame(page, 'charge');
  await page.locator('.flight-zone').tap();
  await step(page, 2070);
  await step(page, 260);
  await checkFrame(page, 'dodge');
  await step(page, 1400);
  await step(page, 11600);
  await checkFrame(page, 'charge');
  await step(page, 2050);
  await step(page, 270);
  await checkFrame(page, 'push');
  await step(page, 1650);
  await step(page, 11100);
  await checkFrame(page, 'charge');
  await step(page, 2050);
  await step(page, 270);
  await checkFrame(page, 'push');
  await step(page, 540);
  await page.locator('.defend .blue').tap();
  await step(page, 100);
  await checkFrame(page, 'block');
  await step(page, 750);
  await step(page, 750);
  await checkFrame(page, 'stun');
  await step(page, 13500);
  await checkFrame(page, 'victory');
  await step(page, 1400);
  await expect(page.locator('.hangar-3d canvas[data-memory]')).toBeVisible();
  expect(errors).toEqual([]);
});
