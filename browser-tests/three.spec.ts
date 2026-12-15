import { test, expect } from '@playwright/test';
import { newSave } from '../src/game/save';
import { saveKey } from './pilot-fixture';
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
  await page.locator('.tap').filter({ hasText: 'ロボ' }).tap();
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
  await expect(page.locator('.hangar canvas[data-renderer=webgl]')).toBeVisible();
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
  await page.locator('.tap').filter({ hasText: 'ロボ' }).tap();
  await expect(page.locator('.hangar canvas[data-renderer=cpu]')).toBeVisible();
  await page.locator('.test-trigger').tap();
  const pilot = page.locator('.pilot canvas[data-renderer=cpu]');
  await expect(pilot).toBeVisible();
  const painted = await pilot.evaluate(el => {
    const canvas = el as HTMLCanvasElement;
    const {data} = canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height);
    let count = 0;
    for (let i=0;i<data.length;i+=4) if (data[i+3] && data[i+2] > 125) count++;
    return count;
  });
  expect(painted).toBeGreaterThan(200);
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
  await page.locator('.tap').filter({ hasText: 'ロボ' }).tap();
  await page.locator('.category-grid .tap').nth(2).tap();
  for (const id of parts.weapon.keys()) {
    await expect(page.locator('.hangar-3d canvas[data-memory]')).toBeVisible({ timeout: 15000 });
    const item = page.locator('.part-grid .tap').nth(id);
    await item.scrollIntoViewIfNeeded();
    await item.tap();
    await page.locator('.test-trigger').tap();
    const gl = page.locator('canvas.pilot-3d[data-memory]');
    await expect(gl).toBeVisible({ timeout: 15000 });
    const moves = await gl.evaluateHandle(canvas => {
      const moves: string[] = [];
      const observer = new MutationObserver(() => {
        moves.push(canvas.getAttribute('data-move')!);
        if (moves.length === 6) observer.disconnect();
      });
      observer.observe(canvas, {attributes:true,attributeFilter:['data-move']});
      return moves;
    });
    const red = page.locator('.pilot-pad .red');
    await red.tap();
    await expect(gl).toHaveAttribute('data-action', 'attack');
    await red.evaluate(async button => {
      for (let n=0; n<5; n++) {
        (button.querySelector('input') ?? button as HTMLElement).click();
        await new Promise(resolve => setTimeout(resolve,45));
      }
    });
    await expect.poll(() => moves.jsonValue(),{timeout:12000}).toEqual(['high','axe','dive','rush','spin','weapon']);
    await moves.dispose();
    await expect(gl).toHaveAttribute('data-action', 'idle');
    await page.locator('.pilot-top .tap').tap();
  }
  expect(errors).toEqual([]);
});

test('全35パーツと7色を同じ照明・ポーズで描き分ける', async ({page},info) => {
  test.skip(info.project.name !== 'chromium-390x844');
  const save = {...newSave(), sound:false, reducedFx:true, owned:partCatalog.map(p=>p.key)};
  await page.addInitScript(({key,save}) => {
    localStorage.setItem(key,JSON.stringify(save));
    const raf = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = fn => raf(() => fn(300000));
  }, {key:saveKey,save});
  await page.goto('/');
  await page.locator('.launch').tap();
  await page.locator('.menu-grid .tap').nth(4).tap();
  const canvas = page.locator('.hangar-3d canvas[data-memory]');
  await expect(canvas).toBeVisible();
  const differences = await canvas.evaluate(async (element, counts) => {
    const screen = element as HTMLCanvasElement;
    const gl = screen.getContext('webgl2')!;
    const result: number[] = [];
    const frame = () => new Promise(requestAnimationFrame);
    const click = (selector:string,i:number) => document.querySelectorAll<HTMLElement>(selector)[i].click();
    for (const [tab,count] of counts.entries()) {
      click('.category-grid .tap',tab);
      await frame();
      const images: Uint8Array[] = [];
      let minimum = Infinity;
      for (let i=1; i<=count; i++) {
        const pose = screen.dataset.pose;
        click('.part-grid .tap',i%count);
        while (screen.dataset.pose === pose) await frame();
        // Let the same presentation pose settle for each part.
        for (let j=0;j<4;j++) await frame();
        const pixels = new Uint8Array(screen.width * screen.height * 4);
        gl.readPixels(0,0,screen.width,screen.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        for (const prev of images) {
          let diff = 0;
          for (let k=0;k<pixels.length;k+=4) {
            if (Math.abs(pixels[k]-prev[k]) + Math.abs(pixels[k+1]-prev[k+1]) +
                Math.abs(pixels[k+2]-prev[k+2]) > 65) diff++;
          }
          minimum = Math.min(diff,minimum);
        }
        images.push(pixels);
      }
      result.push(minimum);
    }
    return result;
  },categories.map(c=>parts[c].length));
  console.log('minimum pairwise pixel differences', differences);
  for (const difference of differences) expect(difference).toBeGreaterThan(40);
});


test('Bloomの描画例外は同じWebGLキャンバスで復旧する', async ({page}) => {
  await page.addInitScript(() => {
    const original = WebGL2RenderingContext.prototype.bindFramebuffer;
    WebGL2RenderingContext.prototype.bindFramebuffer = function(target,buffer) {
      const canvas = this.canvas as HTMLCanvasElement;
      if (buffer && canvas.dataset.renderer === 'bloom' && !canvas.dataset.injected) {
        canvas.dataset.injected = 'true';
        throw Error('simulated offscreen pass failure');
      }
      return original.call(this,target,buffer);
    };
  });
  await page.goto('/');
  await page.locator('.launch').tap();
  await page.locator('.menu-grid .tap').nth(4).tap();
  const canvas = page.locator('.hangar-3d canvas[data-injected]');
  await expect(canvas).toHaveAttribute('data-renderer','webgl',{timeout:15000});
  expect(await canvas.evaluate(async (el) => {
    await new Promise(requestAnimationFrame);
    const gl = (el as HTMLCanvasElement).getContext('webgl2')!;
    const data = new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
    gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,data);
    return data.some((v,i) => i%4 === 0 && v > 130);
  })).toBe(true);
});

test('0×0の格納庫は表示サイズ確定後に初期化し、操縦中のWebGL喪失から復帰', async ({page}) => {
  await page.goto('/');
  const hidden = await page.addStyleTag({content: '.hangar-3d canvas { display: none !important }'});
  await page.locator('.launch').tap();
  await page.locator('.menu-grid .tap').nth(4).tap();
  const canvas = page.locator('.hangar-3d canvas');
  await expect(canvas).toBeAttached();
  await canvas.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  await expect(canvas).not.toHaveAttribute('data-renderer', /.+/);
  await hidden.evaluate(style => style.remove());
  await expect(canvas).toHaveAttribute('data-renderer', /^(webgl|bloom)$/, {timeout:15000});
  await page.locator('.test-trigger').tap();
  const pilot = page.locator('.pilot-3d[data-memory]');
  await pilot.evaluate(element => {
    element.setAttribute('data-lost','true');
    (element as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext();
  });
  await expect(page.locator('.pilot-3d:not([data-lost])')).toHaveAttribute('data-renderer','webgl');
  await expect(page.locator('.pilot-scene,.startup,.render-retry')).toHaveCount(0);
  await page.locator('.pilot-pad .red').tap();
  await expect(pilot).toHaveAttribute('data-action','attack');
});
