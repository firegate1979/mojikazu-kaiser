import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { circuits } from '../src/learning/kotoba';
import { strokes } from '../src/learning/strokes';
import { empty, home, prepare, screen } from './tier1';

const shots = process.env.MK_GIANT_SCREENSHOTS;
const canvas = (page: Page) => page.locator('.trace-pad canvas');
const letters = async (page: Page) => { await home(page).locator('.menu-grid .tap').filter({ hasText: /もじ$/u }).tap(); return screen(page, 'letters'); };

/** Real fingers: each call is one touch along part of the stroke. */
async function finger(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  return async (path: string, from: number, to: number) => {
    const box = (await canvas(page).boundingBox())!;
    const points = await page.evaluate(([path, from, to]) => {
      const element = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      element.setAttribute('d', path);
      const length = element.getTotalLength(), n = Math.max(1, Math.ceil((to - from) * 30));
      return Array.from({ length: from === to ? 1 : n + 1 }, (_, i) => { const { x, y } = element.getPointAtLength(length * (from + (to - from) * i / n)); return [x, y]; });
    }, [path, from, to] as const);
    const at = ([x, y]: number[]) => [{ x: box.x + x * box.width / 100, y: box.y + y * box.height / 100 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(points[0]) });
    for (const point of points.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(point) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
}

test('W0: every line goes on after stopping at 60, 85, 90 or 95 percent, from the star, and by the flag', async ({ page }) => {
  test.setTimeout(150000);
  const errors = await prepare(page, empty('ao'), false);
  await (await letters(page)).getByText(/なぞる/).tap();
  for (let i = 0; i < 4; i++) {
    const pad = canvas(page);
    await expect(pad).toHaveAttribute('aria-disabled', 'false');
    const glyph = await pad.getAttribute('data-glyph');
    const path = circuits.find(([name]) => name === glyph)![1];
    const draw = await finger(page);
    const stop = [.6, .85, .9, .95][i];
    if (i === 0) {
      // Halfway, the flag alone is no shortcut.
      await draw(path, 0, .5);
      await draw(path, 1, 1);
      await expect(pad).toHaveAttribute('data-stroke', '0');
      await draw(path, 0, 0);
      await expect(pad).toHaveAttribute('data-stroke', '0');
    }
    await draw(path, 0, stop);
    if (i === 0 && shots) { await page.waitForTimeout(300); await page.screenshot({ path: join(shots, 'mojikazu-v124-4-trace-resume.png') }); }
    if (await pad.getAttribute('data-stroke') === '0') await draw(path, i % 2 ? 1 : stop, 1);
    await expect(pad).toHaveAttribute('data-stroke', '1');
    if (i < 3) await expect(pad).toHaveAttribute('data-stroke', '0', { timeout: 15000 });
  }
  expect(errors).toEqual([]);
});

for (const glyph of ['し', 'あ', 'の']) test(`${glyph}: each stroke stops at 85 percent, lifts and is finished`, async ({ page }) => {
  const errors = await prepare(page, empty('ao'), false);
  await (await letters(page)).getByText(/えらぶ/).tap();
  await screen(page, 'practice').getByText(glyph, { exact: true }).first().tap();
  const pad = canvas(page);
  await expect(pad).toHaveAttribute('data-glyph', glyph);
  await expect(pad).toHaveAttribute('aria-disabled', 'false');
  const draw = await finger(page);
  for (const [index, path] of strokes[glyph].entries()) {
    await draw(path, 0, .85);
    if (await pad.getAttribute('data-stroke') === String(index)) await draw(path, .85, 1);
    await expect(pad).toHaveAttribute('data-stroke', String(index + 1));
  }
  expect(errors).toEqual([]);
});
