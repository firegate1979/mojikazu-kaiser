import { expect, type Page } from '@playwright/test';
import { strokes } from '../src/learning/strokes';

async function strokePoints(page: Page, path: string) {
  return page.evaluate(path => {
    const element = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    element.setAttribute('d', path);
    return Array.from({ length: 30 }, (_, i) => {
      const { x, y } = element.getPointAtLength(element.getTotalLength() * i / 29);
      return { x, y };
    });
  }, path);
}

export async function tracePaths(
  page: Page, browserName: string, paths: [path: string, first?: number, last?: number][],
  beforeRelease?: () => Promise<void>,
) {
  const canvas = page.locator('.trace-pad canvas');
  await expect(canvas).toHaveAttribute('aria-disabled', 'false');
  const bounds = (await canvas.boundingBox())!;
  const scrollBefore = await page.locator('main').evaluate(main => main.scrollTop);
  const touch = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
  for (const [path, first, last] of paths) {
    const points = (await strokePoints(page, path)).slice(first, last);
    const pixels = points.map(point => ({
      x: bounds.x + point.x * bounds.width / 100,
      y: bounds.y + point.y * bounds.height / 100,
    }));
    const [start, ...moves] = pixels;
    if (touch) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      for (const move of moves) {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [move] });
      }
      await beforeRelease?.();
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      for (const move of moves) await page.mouse.move(move.x, move.y);
      await beforeRelease?.();
      await page.mouse.up();
    }
  }
  await touch?.detach();
  await expect(page.locator('main').evaluate(main => main.scrollTop)).resolves.toBe(scrollBefore);
}

export async function trace(page: Page, browserName: string) {
  const canvas = page.locator('.trace-pad canvas');
  const glyph = (await canvas.getAttribute('data-glyph'))!;
  const paths = strokes[glyph];
  await tracePaths(page, browserName, paths.map(path => [path]));
  await expect(canvas).toHaveAttribute('data-stroke', String(paths.length));
}
