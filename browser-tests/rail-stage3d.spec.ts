import { expect, test, type Locator, type Page } from '@playwright/test';
import { makeSugorokuRun, newSave } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { newBoard, boardReducer } from '../src/game/sugoroku';

const shared = 'canvas[data-shared-webgl]';

// Keep the original 18-stop save playable, including moves begun before upgrading.
async function enter(page: Page, start: 'legacy' | 'fork' | 'rock' | 8 | 12 | 18 = 'legacy', denyGL = false) {
  const save = { ...newSave(), sound: false, reducedFx: true };
  const run = { ...makeSugorokuRun(save,()=>.3,undefined,2), board: newBoard(1) };
  if (start !== 'legacy') {
    for (let i = 0; i < 90; i++) {
      const b = run.board;
      if (typeof start === 'number' ? b.pos === start && b.phase === 'question'
        : start === 'fork' ? b.phase === 'branch' : b.pos === 6 && b.phase === 'idle') break;
      run.board = boardReducer(b, b.phase === 'idle' ? { type:'roll', value:1 } :
        b.phase === 'moving' ? { type:'step' } : b.phase === 'branch' ? { type:'choose', branch:'thrill' } :
        b.phase === 'question' ? { type:'solve', index:b.solved } : { type:'resume' });
    }
  }
  save.sugoroku = run;
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', m => { if (m.text().includes('3D renderer restart')) errors.push(m.text()); });
  await page.addInitScript(({ key, data, deny }) => {
    localStorage.setItem(key, JSON.stringify(data));
    if (!deny) return;
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      return type === 'webgl2' ? null : Reflect.apply(get, this, [type, ...args]);
    } as typeof get;
  }, { key: saveKey, data: save, deny: denyGL });
  await page.goto('/');
  await page.getByRole('button', { name: /はっしん！/ }).press('Enter');
  const home = page.locator('.home-screen canvas.home-3d');
  await expect(home).toHaveAttribute('data-renderer', /^(webgl|bloom|cpu)$/, { timeout: 20000 });
  const gl = await home.getAttribute('data-renderer') !== 'cpu';
  if (denyGL) expect(gl).toBe(false);
  const surface = gl ? await home.evaluateHandle(el => {
    const canvas = el as HTMLCanvasElement;
    return { canvas, context:canvas.getContext('webgl2') };
  }) : undefined;
  await page.getByRole('button', { name: /しゅつどう！/ }).press('Enter');
  const board = page.locator('[data-screen="sugoroku"]');
  await expect(board).toHaveAttribute('data-theme', '1');
  // During a question the software renderer owns the pair, not a map drawing.
  const fallback = board.locator('[data-rail-stage="fallback"],canvas.battle-3d[data-mission-pair]');
  await expect(gl ? board.locator('[data-rail-stage="3d"]') : fallback)
    .toBeVisible({ timeout: 20000 });
  async function sameCanvas() {
    if (!surface) {
      await expect(fallback).toBeVisible();
      return;
    }
    await expect(page.locator(shared)).toHaveCount(1);
    expect(await surface.evaluate(({ canvas, context }) =>
      canvas === document.querySelector('canvas[data-shared-webgl]') &&
      !!context && !context.isContextLost() && context === canvas.getContext('webgl2'))).toBe(true);
  }
  await sameCanvas();
  return { board, gl, sameCanvas, errors };
}

async function roll(board: Locator, draw: number) {
  // Fix only the die, never random draws during shader setup or question creation.
  await board.getByLabel('さいころを ふる').evaluate((button, value) => {
    const random = Math.random;
    try {
      Math.random = () => value;
      (button.querySelector('input') ?? button as HTMLElement).click();
    } finally { Math.random = random; }
  }, draw);
}

// All seven viewports (and both engines) come from playwright.config.ts.
test('旧版の海を再開。出目3でも手前の2で止まり、同じ描画面で出題する', async ({ page }) => {
  const { board, gl, sameCanvas, errors } = await enter(page);
  await expect(board.getByLabel('さいころを ふる')).toBeInViewport({ ratio: .98 });
  if (gl) {
    await expect(board.locator(shared)).toHaveAttribute('data-rail-vehicle', 'train');
    await expect(board.locator('[data-rail-mark="2"]')).toBeVisible();
    // Stops 0–3 have equal east/west spacing in the fixed world. The leaders
    // remain on the orthographic rail even on a narrow phone.
    await expect.poll(() => board.evaluate(el => {
      const map = el.querySelector('.sg-map')!.getBoundingClientRect();
      const xs = [0,1,2,3].map(i => {
        const node = el.querySelector(`[data-rail-mark="${i}"] [data-origin]`);
        if (!node || getComputedStyle(node).visibility !== 'visible') return NaN;
        const r = node.getBoundingClientRect();
        if (r.left < map.left || r.top < map.top || r.right > map.right || r.bottom > map.bottom) return NaN;
        return r.x + r.width/2;
      });
      const gaps = xs.slice(1).map((x,i) => x-xs[i]);
      return Math.min(...gaps) > 2 && Math.max(...gaps)-Math.min(...gaps) < 1;
    })).toBe(true);
  }
  // The landing frames can be shorter than Playwright's polling interval.
  const seen = await board.evaluateHandle(el => {
    const marks = new Set<string>();
    const observer = new MutationObserver(() => {
      for (const ring of el.querySelectorAll('[data-step-pos]')) {
        const r = ring.getBoundingClientRect(), m = el.querySelector('.sg-map')!.getBoundingClientRect();
        if (getComputedStyle(ring).visibility === 'visible' && r.width && r.height && r.left >= m.left && r.right <= m.right && r.top >= m.top && r.bottom <= m.bottom)
          marks.add((ring.hasAttribute('data-rail-ring') ? '3d:' : 'svg:') + ring.getAttribute('data-step-pos'));
      }
    });
    observer.observe(el, { childList:true, attributes:true, subtree:true });
    return () => { observer.disconnect(); return [...marks]; };
  });
  await roll(board, .99);
  await expect(board).toHaveAttribute('data-phase', 'question', { timeout: 15000 });
  await expect(board).toHaveAttribute('data-pos', '2');
  if (gl) {
    await expect(board.locator('[data-rail-stage="3d"]')).toBeVisible();
    await expect(board.locator(shared)).toHaveAttribute('data-rail-vehicle','robot');
    await expect(board.locator(shared)).toHaveAttribute('data-rail-at', /^2(\.0+)?$/);
  }
  await sameCanvas();
  const prefix = gl ? '3d:' : 'svg:';
  expect((await seen.evaluate(read => read())).sort()).toEqual([prefix+'1', prefix+'2']);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).sugoroku.board, saveKey))
    .toMatchObject({ roll:3, pos:2, remaining:1, solved:0 });
  expect(errors).toEqual([]);
});

test('回転の前後で画面内に分岐を保ち、旗の並びと選択ボタンが一致する', async ({ page }) => {
  const { board, gl, sameCanvas, errors } = await enter(page, 'fork');
  await expect(board).toHaveAttribute('data-phase', 'branch');
  const original = page.viewportSize()!;
  const turn = original.width > original.height ? { width:375, height:560 } : { width:844, height:320 };
  for (const viewport of [original, turn, original]) {
    await page.setViewportSize(viewport);
    for (const label of ['ごほうびせん', 'どきどきせん'])
      await expect(board.getByLabel(label)).toBeInViewport({ ratio: .98 });
    await expect.poll(() => board.evaluate((el, wide) => {
      const bounds = el.querySelector('.sg-map')!.getBoundingClientRect();
      const axis = (attr: string) => ['reward','thrill'].map(branch => {
        const selector = attr === 'rail-flag' ? (el.querySelector('[data-rail-stage="3d"]') ?
          ' [data-badge-dot]' : ' > circle') : ' .tap';
        const node = el.querySelector(`[data-${attr}="${branch}"]`+selector);
        if (!node || getComputedStyle(node).visibility !== 'visible') return NaN;
        const rect = node.getBoundingClientRect();
        if (!rect.width || !rect.height) return NaN;
        if (attr === 'rail-flag' && (rect.left < bounds.left || rect.right > bounds.right ||
          rect.top < bounds.top || rect.bottom > bounds.bottom)) return NaN;
        return wide ? rect.y + rect.height/2 : rect.x + rect.width/2;
      });
      const [a,b] = axis('rail-flag'), [c,d] = axis('route-choice');
      return (a-b)*(c-d) > 0 && Math.abs(a-b) > 2 && document.documentElement.scrollWidth <= innerWidth+1;
    }, viewport.width > viewport.height)).toBe(true);
    await sameCanvas();
  }
  const thrill = original.width > original.height;
  await board.getByLabel(thrill ? 'どきどきせん' : 'ごほうびせん').click();
  await expect(board).toHaveAttribute('data-phase', 'idle');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).sugoroku.board, saveKey))
    .toMatchObject({ pos:5, branch:thrill ? 'thrill' : 'reward' });
  // A lost context must not clear the child's choice or consume a die roll.
  if (gl && original.width === 390) {
    await board.locator(shared).dispatchEvent('webglcontextlost');
    await expect(board.locator('[data-rail-stage="fallback"]')).toBeVisible();
    await roll(board, .01);
    await expect(board).toHaveAttribute('data-phase','question');
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).sugoroku.board, saveKey))
      .toMatchObject({ pos:6, roll:1, remaining:0, branch:'reward' });
  }
  expect(errors).toEqual([]);
});

test('WebGL2を拒否しても旧盤面で落石から復帰し、二重発火しない', async ({ page }) => {
  const { board, errors } = await enter(page, 'rock', true);
  await expect(board.locator('.sg-map svg').first()).toBeVisible();
  const phases = await board.evaluateHandle(el => {
    const result: string[] = [];
    new MutationObserver(() => result.push(el.getAttribute('data-phase')!))
      .observe(el, { attributes:true, attributeFilter:['data-phase'] });
    return result;
  });
  await roll(board, .01);
  await expect(board).toHaveAttribute('data-pos', '7', { timeout:15000 });
  await expect(board).toHaveAttribute('data-phase', 'idle', { timeout:15000 });
  expect(await phases.jsonValue()).toEqual(['moving','rock','repair','idle']);
  await expect(board.getByLabel('さいころを ふる')).toBeEnabled();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).sugoroku.board, saveKey))
    .toMatchObject({ pos:7, branch:'thrill', solved:3, rockCleared:true });
  expect(errors).toEqual([]);
});

test('海の8・12・18で再開しても戦闘用の描画面を増やさない', async ({ page }) => {
  const { width, height } = page.viewportSize()!;
  const stop = width > 900 ? 18 : width > height ? 12 : 8;
  const { board, gl, sameCanvas, errors } = await enter(page, stop);
  await expect(board).toHaveAttribute('data-pos', String(stop));
  await expect(board).toHaveAttribute('data-phase', 'question');
  await expect(board.locator('.battle-barriers')).toHaveAttribute('aria-label',
    stop === 18 ? 'バリア のこり 1まい' : 'バリア のこり 2まい');
  await expect(board.getByRole('meter', { name:'できた もんだい' }))
    .toHaveAttribute('aria-valuenow', stop === 8 ? '3' : stop === 12 ? '5' : '9');
  if (gl) {
    await expect(board.locator(shared)).toHaveAttribute('data-rail-vehicle','robot');
    await expect(board.locator(shared)).toBeInViewport({ ratio:.98 });
  }
  await sameCanvas();
  expect(errors).toEqual([]);
});
