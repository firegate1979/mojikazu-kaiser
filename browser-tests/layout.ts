import { expect, type Locator, type Page } from '@playwright/test';

const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);

// Every control of a screen fits the viewport: no clipping, overlap, scrolling or short tap targets.
export async function verifyLayout(page: Page, name: string, allowScroll = false) {
  await expect(page.locator('svg.robot,svg.robot-svg,[data-joint]')).toHaveCount(0);
  const view = screen(page, name);
  await expect(view).toBeVisible();
  const defects = await view.evaluate((section, allowScroll) => {
    const main = section.closest('main')!;
    const mainBox = main.getBoundingClientRect();
    const landscape = matchMedia('(orientation: landscape)').matches;
    const shortLandscape = landscape && innerHeight <= 500;
    const problems: string[] = [];
    if (main.scrollWidth > main.clientWidth + 1) problems.push('horizontal scrolling');
    if (!allowScroll && main.scrollHeight > main.clientHeight + 1) {
      problems.push(`unexpected vertical scrolling: ${main.scrollHeight} > ${main.clientHeight}`);
    }
    const hud = section.closest('.battle-mission')?.querySelector<HTMLElement>('.battle-hud');
    const controls = Array.from(section.querySelectorAll<HTMLElement>('.tap, .trace-pad canvas, h1, .stamps, .mission-feedback, .rewards, .belt, .number-display, .letter-display, .word-display, .set-progress, .daily-card, .dock-preview, .brain-stage'))
      .filter(control => control.getClientRects().length);
    if (hud) controls.push(hud);
    for (const control of controls) {
      const rect = control.getBoundingClientRect();
      const scroller = control.closest('.part-grid');
      if (rect.left < mainBox.left - 1 || rect.right > mainBox.right + 1) {
        problems.push(`outside viewport: ${control.textContent}`);
      }
      if (!allowScroll && !scroller && (rect.top < mainBox.top - 1 || rect.bottom > mainBox.bottom + 1)) {
        problems.push(`vertically outside viewport: ${control.textContent}`);
      }
      if (control.scrollWidth > control.clientWidth + 2 || control.scrollHeight > control.clientHeight + 2) {
        problems.push(`clipped content: ${control.textContent}`);
      }
      if (control.classList.contains('tap') && rect.height < 47) problems.push('short tap target');
      if (control instanceof HTMLCanvasElement && (rect.width < (shortLandscape ? 225 : 240) ||
        Math.abs(rect.width - rect.height) > .1)) problems.push(`small or distorted trace pad: ${rect.width} × ${rect.height}`);
    }
    if (landscape) {
      const columns = [
        ['.title-head', '.launch'], ['.home-hero', '.home-actions'], ['.question-bar', '.choices'],
        ['.trace-pad', '.question-bar'], ['.finish-stage', '.finish-actions'], ['.hangar-preview', '.hangar-controls'],
      ];
      for (const [target, action] of columns) {
        const left = section.querySelector(target)?.getBoundingClientRect();
        const right = section.querySelector(action)?.getBoundingClientRect();
        // Side by side, or stacked in one column (v6.6: the badge sits right above its answers).
        const stacked = left && right && (left.bottom <= right.top + 1 || right.bottom <= left.top + 1);
        if (left && right && left.right > right.left && !stacked) problems.push(`columns overlap: ${target} / ${action}`);
      }
    }
    for (let i = 0; i < controls.length; i++) {
      const a = controls[i].getBoundingClientRect();
      for (const other of controls.slice(i + 1)) {
        if (controls[i].contains(other) || other.contains(controls[i])) continue;
        if (other.closest('.part-grid') !== controls[i].closest('.part-grid')) continue;
        const b = other.getBoundingClientRect();
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) problems.push(`overlapping controls: ${controls[i].className} / ${other.className}`);
      }
    }
    return problems;
  }, allowScroll);
  expect(defects, name).toEqual([]);
}

export const brainKinds = ['shape', 'pattern', 'compare', 'order', 'odd', 'memory', 'maze'];
export const isBrainKind = (kind: string | null) => !!kind && brainKinds.includes(kind);

// Answers the ひらめき question in `mission` correctly: the marked choice, or for ⚡ メモリー
// the lit panels in their flash order once the panels can be tapped.
export async function solveBrain(mission: Locator) {
  if (await mission.getAttribute('data-screen') === 'maze') return solveMaze(mission);
  if (await mission.getAttribute('data-screen') === 'memory') {
    await expect(mission).toHaveAttribute('data-phase', 'input', { timeout: 15000 });
    const panels = mission.locator('.memory-panel:has([data-correct])');
    const order = await panels.evaluateAll(els => els.map(el => Number(el.querySelector('[data-order]')!.getAttribute('data-order'))));
    for (const n of [...order].sort((a, b) => a - b)) {
      await mission.locator(`.memory-panel:has([data-order="${n}"])`).evaluate(el => (el.querySelector('input') ?? (el as HTMLElement)).click());
    }
    return;
  }
  const choice = mission.locator('.choice:has([data-correct])');
  await expect(choice).toBeEnabled({ timeout: 8000 });
  await choice.evaluate(el => (el.querySelector('input') ?? (el as HTMLElement)).click());
}

// 🌀 めいろ: the whole drive (from the train → ⚡ core or ① ② ③ → goal) as cells, from the board's data.
export async function mazeRoute(mission: Locator): Promise<number[]> {
  const from = Number(await mission.getAttribute('data-cell'));
  return mission.locator('svg.maze-board').evaluate((svg: SVGSVGElement, from) => {
    const adj = JSON.parse(svg.dataset.adj!) as number[][];
    const items = Object.entries(JSON.parse(svg.dataset.items!) as Record<string, { t: string; n?: number }>);
    const path = (from: number, to: number) => {
      const prev = new Map([[from, -1]]), queue = [from];
      while (queue.length) { const c = queue.shift()!; for (const v of adj[c]) if (!prev.has(v)) { prev.set(v, c); queue.push(v); } }
      const out = [to];
      while (out[0] !== from) out.unshift(prev.get(out[0])!);
      return out;
    };
    const stops = [
      ...items.filter(([, i]) => i.t === 'core').map(([c]) => +c),
      ...items.filter(([, i]) => i.t === 'num').sort((a, b) => a[1].n! - b[1].n!).map(([c]) => +c),
      +svg.dataset.goal!,
    ];
    let cur = from;
    const route = [cur];
    for (const stop of stops) { route.push(...path(cur, stop).slice(1)); cur = stop; }
    return route;
  }, from);
}
/** The screen point of a maze cell's centre. */
export async function mazePoint(mission: Locator, cell: number) {
  return mission.locator('svg.maze-board').evaluate((svg: SVGSVGElement, cell) => {
    const cols = Number(svg.dataset.cols);
    const p = new DOMPoint((cell % cols) * 100 + 50, Math.floor(cell / cols) * 100 + 50).matrixTransform(svg.getScreenCTM()!);
    return { x: p.x, y: p.y };
  }, cell);
}
/** Drives the maze by tapping the next cell of the route each time (one tap = one ride). */
export async function solveMaze(mission: Locator, advance?: (ms: number) => Promise<void>) {
  const page = mission.page();
  const route = await mazeRoute(mission);
  for (const [i, cell] of route.entries()) {
    if (i === 0) continue;
    const p = await mazePoint(mission, cell);
    await page.mouse.click(p.x, p.y);
    if (i === route.length - 1) break;
    if (advance) for (let t = 0; t < 3000 && await mission.getAttribute('data-busy'); t += 150) await advance(150);
    await expect(mission).toHaveAttribute('data-cell', String(cell));
    await expect(mission).not.toHaveAttribute('data-busy', /.*/);
  }
}
/** Drags the 🚄 along `cells` with small pointer moves (the finger trace). */
export async function dragMaze(mission: Locator, cells: number[], steps = 6) {
  const page = mission.page();
  const start = await mazePoint(mission, cells[0]);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (const cell of cells.slice(1)) {
    const p = await mazePoint(mission, cell);
    await page.mouse.move(p.x, p.y, { steps });
  }
  await page.mouse.up();
}
