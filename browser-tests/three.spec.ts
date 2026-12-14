import { test, expect } from '@playwright/test';
import { newSave, saveKey } from '../src/game/save';
import { partCatalog, parts, categories } from '../src/game/parts';

test('3D格納庫 全パーツと30往復・コンテキスト喪失', async ({ page }, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  const save = newSave();
  save.sound = false;
  save.owned = partCatalog.map((p) => p.key);
  save.name = 'あお';
  save.robot.emblem = 'あ';
  await page.addInitScript(({ save, key }) => localStorage.setItem(key, JSON.stringify(save)), { save, key: saveKey });
  await page.goto('/');
  await page.addStyleTag({
    content: `
    @media (width:844px) {.app{--safe-left:59px;--safe-right:59px;--safe-bottom:21px}}
    @media (height:844px) {.app{--safe-top:47px;--safe-bottom:34px}}
  `,
  });
  await page.locator('.launch').tap();
  await page.locator('.tap').filter({ hasText: 'ロボ かいぞう' }).tap();
  const gl = page.locator('.hangar-3d canvas');
  await expect(gl).toHaveAttribute('data-memory', /\d+,\d+/, { timeout: 20000 });
  await expect(gl).toBeInViewport({ ratio: 0.99 });
  await expect(page.locator('.part-grid')).toBeInViewport({ ratio: 0.99 });
  const box = (await gl.boundingBox())!;
  expect(box.height).toBeGreaterThan(90);
  await page.screenshot({ path: info.outputPath('hangar.png'), scale: 'css' });
  await page.mouse.move(box.x + 30, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 25, box.y + box.height - 20, { steps: 8 });
  await page.mouse.up();
  await page.locator('.front').tap();
  const base = await gl.getAttribute('data-memory');
  const order = categories.map((c) => parts[c].length);
  const end = await page.evaluate(async (counts) => {
    const canvas = document.querySelector<HTMLCanvasElement>('.hangar-3d canvas')!;
    const click = (selector: string, i: number) => {
      const node = document.querySelectorAll<HTMLElement>(selector)[i];
      (node.querySelector('input') ?? node).click();
    };
    const frame = () => new Promise(requestAnimationFrame);
    let pose = Number(canvas.dataset.pose);
    for (const [index, count] of counts.entries()) {
      click('.category-grid .tap', index);
      await frame();
      const ids = Array.from({ length: count }, (_, i) => (i + 1) % count);
      if (index === 0) for (let i = 0; i < 30; i++) ids.push(1 + (i % 8), 0);
      for (const id of ids) {
        click('.part-grid .tap', id);
        pose++;
        const deadline = performance.now() + 12000;
        while (canvas.dataset.pose !== String(pose)) {
          if (performance.now() > deadline) throw Error('Swap timeout ' + pose + ' actual ' + canvas.dataset.pose);
          if (!canvas.isConnected) throw Error('lost context');
          await frame();
        }
      }
    }
    return canvas.dataset.memory;
  }, order);
  console.log(info.project.name, base, '→', end);
  // Automatic downscaling may release bloom targets during the run.
  expect(end!.split(',')[0]).toEqual(base!.split(',')[0]);
  expect(Number(end!.split(',')[1])).toBeLessThanOrEqual(Number(base!.split(',')[1]));
  for (const [i, id] of [5, 5, 4, 5].entries()) {
    await page.locator('.category-grid .tap').nth(i).tap();
    const part = page.locator('.part-grid .tap').nth(id);
    await part.scrollIntoViewIfNeeded();
    await part.tap();
  }
  await expect(gl).toHaveAttribute('data-awakened', 'liner');
  await expect(gl).toBeInViewport({ ratio: 0.99 });
  await page.screenshot({ path: info.outputPath('liner.png'), scale: 'css' });
  await gl.evaluate((canvas) => canvas.dispatchEvent(new Event('webglcontextlost')));
  await expect(page.locator('.hangar svg.robot')).toBeVisible();
  expect(errors).toEqual([]);
});

test('WebGL2 無効でも格納庫とテスト操縦は遊べる', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
      if (type === 'webgl2') return null;
      return Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  await page.goto('/');
  await page.locator('.launch').tap();
  await page.locator('.tap').filter({ hasText: 'ロボ かいぞう' }).tap();
  await expect(page.locator('.hangar svg.robot')).toBeVisible();
  await page.locator('.test-trigger').tap();
  await expect(page.locator('.pilot svg.robot')).toBeVisible();
  await page.locator('.pilot-pad .red').tap();
  await expect(page.locator('.pilot')).toHaveAttribute('data-action', 'attack');
  expect(errors).toEqual([]);
});

test('3D操縦 8種のアタックとファンネル', async ({ page }, info) => {
  test.skip(!info.project.name.endsWith('390x844'), '代表サイズで全武器の攻撃を確認');
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  const save = newSave();
  save.sound = false;
  save.limit = 0;
  save.owned = partCatalog.map((p) => p.key);
  save.robot.wing = 2;
  await page.addInitScript(({ save, key }) => localStorage.setItem(key, JSON.stringify(save)), { save, key: saveKey });
  await page.goto('/');
  await page.locator('.launch').tap();
  await page.locator('.tap').filter({ hasText: 'ロボ かいぞう' }).tap();
  await page.locator('.category-grid .tap').nth(2).tap();
  for (const id of parts.weapon.keys()) {
    await expect(page.locator('.hangar-3d canvas[data-memory]')).toBeVisible({ timeout: 15000 });
    const item = page.locator('.part-grid .tap').nth(id);
    await item.scrollIntoViewIfNeeded();
    await item.tap();
    await page.locator('.test-trigger').tap();
    const gl = page.locator('canvas.pilot-3d[data-memory]');
    await expect(gl).toBeVisible({ timeout: 15000 });
    await page.locator('.pilot-pad .red').tap();
    await expect(gl).toHaveAttribute('data-action', 'attack');
    await expect(gl).toHaveAttribute('data-action', 'idle');
    await page.locator('.pilot-top .tap').tap();
  }
  expect(errors).toEqual([]);
});
