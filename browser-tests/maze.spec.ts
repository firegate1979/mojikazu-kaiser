import { expect, test, type Locator, type Page } from '@playwright/test';
import { newSave } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { voiceManifest } from '../src/audio/voiceManifest';
import { splitSpeech } from '../src/audio/voiceText';
import { brainLines, lines } from '../src/audio/lines';
import { dragMaze, mazePoint, mazeRoute, solveMaze, solveBrain, verifyLayout } from './layout';

// 3D v6.7 🌀 シンカレール・めいろ Lv1–3 (finger trace, dead-end bounce and rewind, tap rings,
// イッパツ・ルート) and the v6.6 question cues of 🔷 かたち and 🚄 パターン.
const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);
const press = (el: Locator) => el.evaluate((e) => ((e.querySelector('input') ?? e) as HTMLElement).click());
const lv = (kinds: string[], upTo: number) => Object.fromEntries(kinds.flatMap((kind) => Array.from({ length: upTo }, (_, i) => [`${kind}:${i + 1}`, 2])));

async function boot(page: Page, info: { outputPath: (name: string) => string }) {
  const errors: string[] = [];
  const clips = new Map<string, number>();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { const id = r.url().match(/\/voices\/([0-9a-f]{12})\.mp3$/)?.[1]; if (id) clips.set(id, r.status()); });
  await page.addInitScript(({ key, data }) => {
    if (!sessionStorage.getItem('booted')) localStorage.setItem(key, JSON.stringify(data));
    sessionStorage.setItem('booted', '1');
  }, { key: saveKey, data: { ...newSave(), reducedFx: true } });
  await page.goto('/');
  await press(page.locator('.launch'));
  await expect(screen(page, 'home')).toBeVisible();
  const recorded = async (text: string) => {
    for (const sentence of splitSpeech(text)) {
      const id = voiceManifest[sentence];
      expect(id, sentence).toBeTruthy();
      expect(await page.evaluate((url) => fetch(url).then((r) => r.status), `voices/${id}.mp3`), sentence).toBe(200);
    }
  };
  const shot = (name: string) => page.screenshot({ path: info.outputPath(name + '.png'), scale: 'css' });
  return { errors, clips, recorded, shot };
}
async function open(page: Page, brain: Record<string, number>, label: string) {
  await page.evaluate(({ key, brain }) => {
    const save = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...save, brain, todayRuns: 0, stamps: 0 }));
  }, { key: saveKey, brain });
  await page.goto('/');
  await press(page.locator('.launch'));
  await press(page.locator('.brain-link'));
  await press(screen(page, 'brain').locator('.tap', { hasText: label }));
}
/** Nothing on the page scrolled while dragging. */
const scrolled = (page: Page) => page.evaluate(() => [scrollX, scrollY, document.querySelector('main')!.scrollTop, document.querySelector('main')!.scrollLeft]);

test('v6.7 🌀 めいろ Lv1–3: trace, bounce and rewind, tap rings, idle hint and イッパツ・ルート fit every screen', async ({ page }, info) => {
  test.setTimeout(240000);
  const { errors, clips, recorded, shot } = await boot(page, info);
  const levels = new Set<number>();
  for (const level of [1, 2, 3]) {
    await open(page, lv(['maze'], level - 1), 'めいろ');
    for (let left = 3; left >= 0; left--) {
      const q = page.locator('.mission-maze:not(.is-solved)');
      await expect(q).toBeVisible({ timeout: 8000 });
      // A mission may open with an easier warm-up maze; every maze is checked at its own level.
      const qLevel = Number(await q.getAttribute('data-level'));
      expect(qLevel).toBeLessThanOrEqual(level);
      levels.add(qLevel);
      await verifyLayout(page, 'maze');
      await expect(q.locator('.q-badge')).toContainText('🌀');
      await expect(q.locator('.q-badge')).toContainText('ゴールまで');
      const board = q.locator('svg.maze-board');
      const [cols, rows] = [Number(await board.getAttribute('data-cols')), Number(await board.getAttribute('data-rows'))];
      expect([cols, rows]).toEqual(qLevel === 1 ? [4, 3] : qLevel === 2 ? [5, 4] : [5, 5]);
      // Roads at least 48 px wide on a phone held upright.
      const road = await board.evaluate((svg: SVGSVGElement) => Number(svg.dataset.road) * svg.getScreenCTM()!.a);
      const viewport = page.viewportSize()!;
      if (viewport.width <= 390 && viewport.height >= 667) expect(road).toBeGreaterThanOrEqual(48);
      expect(road).toBeGreaterThanOrEqual(30);
      // Tap rings at the start; at Lv3 the gate is locked until the mission is done.
      await expect(q.locator('.maze-ring').first()).toBeVisible();
      const mission = await board.getAttribute('data-mission');
      if (qLevel === 3) {
        expect(['core', 'order']).toContain(mission);
        await expect(q.locator('.maze-gate.locked')).toBeVisible();
        await expect(q).toHaveAttribute('data-task', mission!);
      }
      if (left === 3) await shot(`maze-${level}-${qLevel}`);
      const route = await mazeRoute(q);
      if (left === 3) {
        // The finger trace, straight through: イッパツ・ルート (full charge).
        await dragMaze(q, route);
        await expect(page.locator('.mission-maze').getByRole('status')).toHaveText('⭐ +4');
        expect(await scrolled(page)).toEqual([0, 0, 0, 0]);
      } else if (left === 2) {
        // Into a dead end: a gentle bounce; a tap on the rail rewinds, then the rings drive to the goal.
        const s = await board.evaluate((svg: SVGSVGElement) => {
          const adj = JSON.parse(svg.dataset.adj!) as number[][];
          const items = JSON.parse(svg.dataset.items!) as Record<string, { t: string }>;
          const start = +svg.dataset.start!, goal = +svg.dataset.goal!;
          const prev = new Map([[start, -1]]), queue = [start];
          while (queue.length) { const c = queue.shift()!; for (const v of adj[c]) if (!prev.has(v)) { prev.set(v, c); queue.push(v); } }
          const dead = adj.map((l, c) => c).filter((c) => adj[c].length === 1 && c !== start && c !== goal && !['core', 'num'].includes(items[c]?.t));
          const pathTo = (to: number) => { const out = [to]; while (out[0] !== start) out.unshift(prev.get(out[0])!); return out; };
          return pathTo(dead.sort((a, b) => pathTo(a).length - pathTo(b).length)[0]);
        });
        await dragMaze(q, s);
        await expect(q).toHaveAttribute('data-bumps', '1');
        await expect(q.locator('.maze-train[data-bump]')).toHaveCount(1);
        await expect(q).toHaveAttribute('data-cell', String(s[s.length - 1]));
        await verifyLayout(page, 'maze');
        if (qLevel === 1) await shot('maze-1-dead-end');
        // Rewind: a tap on the rail goes back there.
        const back = s[Math.max(0, s.length - 3)];
        const p = await mazePoint(q, back);
        await page.mouse.click(p.x, p.y);
        await expect(q).toHaveAttribute('data-cell', String(back));
        await expect(q).not.toHaveAttribute('data-busy', /.*/);
        // From here, drive with taps along what is left of the route.
        await solveMaze(q);
        await expect(page.locator('.mission-maze').getByRole('status')).toHaveText('⭐ +1');
      } else if (left === 1) {
        // Standing still: the ring on the right road glows (still a clear, not イッパツ).
        await expect(q.locator('.maze-ring.hint')).toBeVisible({ timeout: 12000 });
        await verifyLayout(page, 'maze');
        if (qLevel === 3) await shot('maze-3-hint');
        await press(q.locator('.replay'));
        await solveMaze(q);
        await expect(page.locator('.mission-maze').getByRole('status')).toHaveText('⭐ +2');
      } else {
        // Taps only: every tap rides to the next fork, item or end.
        await solveMaze(q);
        await expect(page.locator('.mission-maze').getByRole('status')).toHaveText('⭐ +2');
        await verifyLayout(page, 'maze');
        if (qLevel === 3) await shot('maze-3-solved');
      }
      await expect(page.getByLabel(`バリア のこり ${left}まい`)).toBeVisible();
    }
    await expect(screen(page, 'special')).toBeVisible({ timeout: 8000 });
  }
  expect([...levels].sort()).toEqual([1, 2, 3]);
  for (const line of [brainLines.maze, brainLines.mazeTraps, brainLines.mazeCore, brainLines.mazeOrder, brainLines.mazeDead,
    brainLines.mazeResume, brainLines.mazeRing, brainLines.mazeIdle, brainLines.mazeStar, brainLines.mazeCoreGot, brainLines.mazeLocked,
    brainLines.mazeAllStops, brainLines.mazeWin, brainLines.mazePerfect, lines.mazeFirst(1), lines.mazeCleared(3)]) await recorded(line);
  expect([...clips.values()].filter((status) => status !== 200)).toEqual([]);
  expect(errors).toEqual([]);
});

test('v6.6 🔷 かたち and 🚄 パターン: badges and moving cues for がったい, まわす and かがみ', async ({ page }, info) => {
  test.setTimeout(240000);
  const { errors, shot } = await boot(page, info);
  const seen = new Set<string>();
  const cues: Record<string, string[]> = {
    silhouette: ['.brain-socket'],
    compose: ['.compose-preview .merge-0', '.compose-preview .merge-1', '.compose-arrow', '.socket-mark'],
    rotate: ['[data-turntable-dial]', '[data-turntable-socket]'],
    mirror: ['.mirror-axis', '.brain-option .half-frame'],
  };
  const icons: Record<string, string> = { silhouette: '🧩', compose: '🧩', rotate: '🔄', mirror: '🦋' };
  for (const level of [1, 2, 3, 3, 3]) {
    if (level === 3 && seen.has('rotate') && seen.has('mirror')) break;
    await open(page, lv(['shape'], level - 1), 'かたち');
    for (let left = 3; left >= 0; left--) {
      const q = page.locator('.brain-mission[data-screen="shape"]:not(.is-solved)');
      await expect(q).toBeVisible({timeout:8000});
      const task = (await q.getAttribute('data-task'))!;
      if(task!=='rotate') await expect(q.locator('.choice:has([data-correct])')).toBeEnabled({ timeout: 8000 });
      await expect(q.locator('.q-badge .q-icon')).toHaveText(icons[task]);
      for (const cue of cues[task]) await expect(q.locator(cue).first()).toBeVisible();
      if (!seen.has(task)) {
        seen.add(task);
        await verifyLayout(page, 'shape');
        await shot(`shape-${task}`);
      }
      await solveBrain(q);
      await expect(page.getByLabel(`バリア のこり ${left}まい`)).toBeVisible();
    }
    await expect(screen(page, 'special')).toBeVisible({ timeout: 8000 });
  }
  expect([...seen].sort()).toEqual(['compose', 'mirror', 'rotate', 'silhouette']);

  await open(page, {}, 'パターン');
  const p = page.locator('.brain-mission[data-screen="pattern"]:not(.is-solved)');
  await expect(p.locator('.choice:has([data-correct])')).toBeEnabled({ timeout: 8000 });
  await expect(p.locator('.q-badge')).toContainText('🚄');
  await verifyLayout(page, 'pattern');
  await shot('pattern');
  expect(errors).toEqual([]);
});
