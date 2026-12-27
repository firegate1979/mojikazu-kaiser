import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { empty, home, prepare, screen, stored } from './tier1';

const evidence = process.env.MK_GIANT_SCREENSHOTS;
const canvasOf = (page: Page) => page.locator('canvas.giant-3d');

async function open(page: Page, reducedFx = false) {
  const errors = await prepare(page, { ...empty('ao'), reducedFx }, false);
  await home(page).locator('.menu-grid .tap', { hasText: 'ロボ' }).tap();
  const trigger = page.locator('.giant-trigger');
  await expect(trigger).toBeInViewport({ ratio: .98 });
  const before = await stored(page);
  await trigger.tap();
  await expect(screen(page, 'giant')).toBeVisible();
  return { errors, before };
}
const shoot = async (page: Page, name: string) => {
  if (!evidence) return;
  await mkdir(evidence, { recursive: true });
  await page.screenshot({ path: join(evidence, name) });
};
const until = (page: Page, test: string, timeout = 12000) => page.waitForFunction(source => {
  const d = document.querySelector<HTMLCanvasElement>('canvas.giant-3d')?.dataset;
  return !!d && !!new Function('d', 'return ' + source)(d);
}, test, { polling: 'raf', timeout });

test('the giant arrives, fights by touch alone, fires the finisher and returns to the hangar', async ({ page }) => {
  test.setTimeout(150000);
  const { errors, before } = await open(page);
  const field = page.locator('.giant-battle');
  await until(page, `d.phase === 'fight'`);
  const size = page.viewportSize()!;
  const box = (await canvasOf(page).boundingBox())!;
  expect([box.x, box.y, box.width, box.height]).toEqual([0, 0, size.width, size.height]);
  // Only the way back floats over the picture during a normal exchange.
  await expect(field.locator('.giant-ui')).toHaveCount(1);
  const tap = (y = .5) => page.touchscreen.tap(size.width * .55, size.height * y);
  await tap();
  await until(page, `+d.hits > 0`);
  for (let i = 0; i < 90 && !await page.locator('.giant-special').count(); i++) { await tap([.5, .5, .5, .5, .3, .3, .3, .3, .72, .72, .72, .72][i % 12]); await page.waitForTimeout(170); }
  const special = page.locator('.giant-special');
  await expect(special).toBeInViewport({ ratio: .98 });
  await special.tap();
  await until(page, `d.superCamera === 'orbit'`);
  await until(page, `d.superCamera === 'beam'`);
  for (let i = 0; i < 260 && await canvasOf(page).getAttribute('data-phase') !== 'won'; i++) {
    if (await special.count()) await special.tap({ timeout: 2000 }).catch(() => {});
    else await tap();
    await page.waitForTimeout(170);
  }
  await expect(canvasOf(page)).toHaveAttribute('data-foe-hp', '0');
  await expect(page.getByLabel('つぎの かいじゅう')).toBeInViewport({ ratio: .98, timeout: 15000 });
  await page.getByLabel('つぎの かいじゅう').tap();
  await until(page, `d.phase === 'entrance'`);
  await tap();
  await until(page, `d.phase === 'fight'`);
  await page.getByLabel('もどる').tap();
  await expect(screen(page, 'hangar')).toBeVisible();
  expect(await stored(page)).toEqual(before);
  expect(errors).toEqual([]);
});

test('pictures for review', async ({ page }) => {
  test.skip(!evidence, 'set MK_GIANT_SCREENSHOTS');
  const tag = test.info().project.name.replace('chromium-', '');
  await open(page);
  const size = page.viewportSize()!;
  await until(page, `d.entrance === 'tunnel' && +d.phaseAge >= 1130`);
  await shoot(page, `${tag}-entrance.png`);
  await until(page, `d.phase === 'fight' && +d.phaseAge > 900`);
  await shoot(page, `${tag}-stance.png`);
  for (let i = 0; i < 120 && !await page.locator('.giant-special').count(); i++) {
    await page.touchscreen.tap(size.width * .55, size.height * .5);
    await page.waitForTimeout(90);
  }
  await page.locator('.giant-special').tap();
  for (const [age, name] of [[740, 'closeup'], [1240, 'halo'], [2080, 'beam']] as const) {
    await until(page, `d.phase === 'super' && +d.phaseAge >= ${age}`);
    await shoot(page, `${tag}-${name}.png`);
  }
});
