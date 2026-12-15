// 🌀 シンカレール・めいろ (v6.7): a seeded maze the child drives the Kaiser Liner through
// with a finger (or by tapping the glowing rings). The maze is a spanning tree carved by a
// recursive backtracker, so there is exactly one route from start to goal, and the goal is
// always a leaf (nothing can ever lie behind a locked gate).
//   Lv1 4×3, one dead end (🪨), two ⭐ on the route
//   Lv2 5×4, two or three dead ends (💤🦖 / 🚧) and a tempting shortcut closed by 🚧
//   Lv3 5×5, a mission: fetch the ⚡ core first, or pass ① → ② → ③ before the gate
import { brainLines, lines } from '../audio/lines';
import type { Badge, Base, Lv } from './brainTypes';

export type MazeItem = { t: 'star' | 'rock' | 'kaiju' | 'cone' | 'core' | 'num'; n?: number };
export type MazeQuestion = Base & {
  kind: 'maze'; level: Lv; seed: number; cols: number; rows: number;
  start: number; goal: number;
  /** Adjacency lists of the spanning tree. */
  adj: number[][];
  /** The one route from start to goal (both included). */
  path: number[];
  /** Dead-end cells (leaves other than start and goal). */
  dead: number[];
  items: Record<number, MazeItem>;
  /** Shortcuts drawn as roads closed by a barricade (never edges of the tree). */
  blocked: [number, number][];
  mission?: 'core' | 'order';
  /** Tap rings: bright while learning, softer once this level was cleared well (set by the mission plan). */
  rings?: 'bright' | 'soft';
  options: string[]; value: 'goal';
  hint: string; win: string; badge: Badge;
};

export const mazeLevels: Record<Lv, { cols: number; rows: number; dead: [number, number]; stars: number; minPath: number }> = {
  1: { cols: 4, rows: 3, dead: [1, 1], stars: 2, minPath: 5 },
  2: { cols: 5, rows: 4, dead: [2, 3], stars: 3, minPath: 7 },
  3: { cols: 5, rows: 5, dead: [3, 5], stars: 2, minPath: 8 },
};
/** One cell is 100 units; the road is drawn this wide (so ≥ 48 px at 5 columns on a 390 px phone). */
export const MAZE_UNIT = 100;
export const MAZE_ROAD = 78;
export const mazeBadge: Badge = { icon: '🌀', text: 'ゴールまで' };

function mulberry(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Grid = { cols: number; rows: number; n: number; adj: number[][]; start: number; goal: number };
function carve(cols: number, rows: number, rng: () => number): Grid {
  const n = cols * rows;
  const adj: number[][] = Array.from({ length: n }, () => []);
  // Start bottom-left, goal top-right.
  const start = (rows - 1) * cols, goal = cols - 1;
  const seen = new Set([start]), stack = [start];
  while (stack.length) {
    const c = stack[stack.length - 1], x = c % cols, y = Math.floor(c / cols);
    const around: number[] = [];
    if (x > 0) around.push(c - 1);
    if (x < cols - 1) around.push(c + 1);
    if (y > 0) around.push(c - cols);
    if (y < rows - 1) around.push(c + cols);
    const free = around.filter(v => !seen.has(v));
    if (!free.length) { stack.pop(); continue; }
    const v = free[Math.floor(rng() * free.length)];
    adj[c].push(v); adj[v].push(c); seen.add(v); stack.push(v);
  }
  return { cols, rows, n, adj, start, goal };
}

/** Breadth-first distances (and parents) from `from`. */
export function mazeDistances(m: { n?: number; adj: number[][] }, from: number) {
  const n = m.adj.length;
  const prev = new Array<number>(n).fill(-1), dist = new Array<number>(n).fill(-1);
  const queue = [from];
  dist[from] = 0;
  while (queue.length) {
    const c = queue.shift()!;
    for (const v of m.adj[c]) if (dist[v] < 0) { dist[v] = dist[c] + 1; prev[v] = c; queue.push(v); }
  }
  return { prev, dist };
}
/** The cells from `from` to `to` (both included), or null when there is no road. */
export function mazePath(m: { adj: number[][] }, from: number, to: number): number[] | null {
  const { prev, dist } = mazeDistances(m, from);
  if (dist[to] < 0) return null;
  const out = [to];
  while (out[0] !== from) out.unshift(prev[out[0]]);
  return out;
}
const leaves = (g: Grid) => g.adj.flatMap((a, c) => a.length === 1 && c !== g.start && c !== g.goal ? [c] : []);

/** The maze of `seed` at `level`: always the same for the same pair. */
export function generateMaze(level: Lv, seed: number): Omit<MazeQuestion, keyof Base | 'kind' | 'options' | 'value' | 'hint' | 'win' | 'badge'> {
  const cfg = mazeLevels[level];
  let grid!: Grid;
  for (let tries = 0; tries < 4000; tries++) {
    grid = carve(cfg.cols, cfg.rows, mulberry(seed * 7919 + tries * 104729 + level));
    const path = mazePath(grid, grid.start, grid.goal);
    const dead = leaves(grid).length;
    // The gate is always the end of a road (a leaf), so nothing ever lies behind a locked gate.
    if (path && grid.adj[grid.goal].length === 1 && dead >= cfg.dead[0] && dead <= cfg.dead[1] && path.length >= cfg.minPath) break;
  }
  const path = mazePath(grid, grid.start, grid.goal)!;
  const dead = leaves(grid);
  const items: Record<number, MazeItem> = {};
  const blocked: [number, number][] = [];
  // Stars evenly along the route.
  const inner = path.slice(1, -1);
  for (let i = 0; i < cfg.stars && inner.length; i++) {
    const c = inner[Math.min(inner.length - 1, Math.floor((i + 1) * inner.length / (cfg.stars + 1)))];
    items[c] ??= { t: 'star' };
  }
  let mission: MazeQuestion['mission'];
  if (level === 1) for (const c of dead) items[c] = { t: 'rock' };
  if (level === 2) {
    dead.forEach((c, i) => { items[c] = { t: i === 0 ? 'kaiju' : 'cone' }; });
    // A tempting shortcut between two far-apart route cells, closed by a barricade.
    const at = new Map(path.map((c, i) => [c, i]));
    let best: { a: number; b: number; gap: number } | undefined;
    for (let c = 0; c < grid.n; c++) {
      const x = c % grid.cols;
      for (const v of [x < grid.cols - 1 ? c + 1 : -1, c + grid.cols < grid.n ? c + grid.cols : -1]) {
        if (v < 0 || grid.adj[c].includes(v)) continue;
        const gap = at.has(c) && at.has(v) ? Math.abs(at.get(c)! - at.get(v)!) : at.has(c) || at.has(v) ? 1 : 0;
        if (!best || gap > best.gap) best = { a: c, b: v, gap };
      }
    }
    if (best && best.gap >= 1) blocked.push([best.a, best.b]);
  }
  if (level === 3) {
    mission = seed % 2 ? 'core' : 'order';
    const onRoute = new Set(path);
    // How far a dead end lies off the route: the core goes to the deepest one.
    const branch = (c: number) => { let k = 0; for (const v of mazePath(grid, c, grid.start)!) { if (onRoute.has(v)) break; k++; } return k; };
    const tips = [...dead].sort((a, b) => branch(b) - branch(a) || a - b);
    if (mission === 'core') {
      items[tips[0]] = { t: 'core' };
      for (const t of tips.slice(1)) items[t] ??= { t: 'rock' };
    } else {
      const fromStart = mazeDistances(grid, grid.start).dist;
      // ① and ② at the ends of two side roads (nearer one first), ③ on the route near the gate.
      const [a, b] = [tips[0], tips[1]].sort((u, v) => fromStart[u] - fromStart[v]);
      [a, b, path[path.length - 3]].forEach((c, i) => { items[c] = { t: 'num', n: i + 1 }; });
      for (const t of tips.slice(2)) items[t] ??= { t: 'rock' };
    }
  }
  return { level, seed, cols: grid.cols, rows: grid.rows, start: grid.start, goal: grid.goal, adj: grid.adj, path, dead, items, blocked, mission };
}

export function createMaze(level: Lv, rng: () => number, avoid: ReadonlySet<string> = new Set()): MazeQuestion {
  let seed = 1 + Math.floor(rng() * 100000);
  for (let k = 0; k < 20 && avoid.has(`maze:${level}:${seed}`); k++) seed = 1 + Math.floor(rng() * 100000);
  const maze = generateMaze(level, seed);
  const voice = maze.mission === 'core' ? brainLines.mazeCore : maze.mission === 'order' ? brainLines.mazeOrder
    : level === 2 ? brainLines.mazeTraps : brainLines.maze;
  return { kind: 'maze', ...maze, prompt: '🌀', badge: mazeBadge, options: [], value: 'goal', voice,
    hint: brainLines.mazeIdle, win: brainLines.mazeWin };
}

// ---------- play ----------
export type MazeState = { trail: number[]; stars: number[]; core: boolean; nextNum: number; bumps: number; won: boolean };
export type MazeEvent = 'wall' | 'locked' | 'back' | 'forward' | 'star' | 'core' | 'num' | 'early' | 'dead' | 'goal';
export const mazeStart = (q: Pick<MazeQuestion, 'start'>): MazeState => ({ trail: [q.start], stars: [], core: false, nextNum: 1, bumps: 0, won: false });
export const mazeAt = (s: MazeState) => s.trail[s.trail.length - 1];
export function mazeLocked(q: Pick<MazeQuestion, 'mission'>, s: MazeState) {
  return q.mission === 'core' ? !s.core : q.mission === 'order' ? s.nextNum <= 3 : false;
}
/**
 * One step to the neighbouring cell `next`. Going back along the rail rewinds it.
 * Items count on the way back too (a ③ passed while returning from a dead end is taken).
 */
export function mazeStep(q: MazeQuestion, s: MazeState, next: number): { state: MazeState; events: MazeEvent[] } {
  const cur = mazeAt(s);
  if (s.won || !q.adj[cur].includes(next)) return { state: s, events: ['wall'] };
  if (next === q.goal && mazeLocked(q, s)) return { state: { ...s, bumps: s.bumps + 1 }, events: ['locked'] };
  const back = s.trail.length >= 2 && s.trail[s.trail.length - 2] === next;
  const state: MazeState = { ...s, trail: back ? s.trail.slice(0, -1) : [...s.trail, next] };
  const events: MazeEvent[] = [back ? 'back' : 'forward'];
  const item = q.items[next];
  if (item?.t === 'star' && !state.stars.includes(next)) { state.stars = [...state.stars, next]; events.push('star'); }
  if (item?.t === 'core' && !state.core) { state.core = true; events.push('core'); }
  if (item?.t === 'num') {
    if (item.n === state.nextNum) { state.nextNum++; events.push('num'); }
    else if (item.n! > state.nextNum) events.push('early');
  }
  if (next === q.goal) { state.won = true; events.push('goal'); }
  else if (!back && q.adj[next].length === 1 && next !== q.start && item?.t !== 'core' && item?.t !== 'num') {
    state.bumps++;
    events.push('dead');
  }
  return { state, events };
}
/**
 * Where a tap can send the train from `cur`: straight on along each road until a fork,
 * a dead end, an item or the goal. The children still choose every fork themselves.
 */
export function mazeRuns(q: MazeQuestion, cur: number) {
  const cells = new Set<number>(), ends: number[] = [];
  for (const first of q.adj[cur]) {
    let prev = cur, c = first;
    cells.add(c);
    while (q.adj[c].length === 2 && c !== q.goal && !q.items[c]) {
      const next = q.adj[c].find(v => v !== prev)!;
      prev = c; c = next; cells.add(c);
    }
    ends.push(c);
  }
  return { cells, ends };
}
/** The next fork, item or end along the one right route (for the idle hint). */
export function mazeHintRing(q: MazeQuestion, s: MazeState) {
  const cur = mazeAt(s);
  const target = q.mission === 'core' && !s.core ? Number(Object.keys(q.items).find(c => q.items[+c].t === 'core'))
    : q.mission === 'order' && s.nextNum <= 3 ? Number(Object.keys(q.items).find(c => q.items[+c].t === 'num' && q.items[+c].n === s.nextNum))
    : q.goal;
  const route = mazePath(q, cur, target);
  if (!route || route.length < 2) return undefined;
  const { ends } = mazeRuns(q, cur);
  return ends.find(end => route.includes(end));
}
/** Every line the maze can say (for the voice pack). */
export const mazeVoices = () => [brainLines.maze, brainLines.mazeTraps, brainLines.mazeCore, brainLines.mazeOrder,
  brainLines.mazeDead, brainLines.mazeResume, brainLines.mazeRing, brainLines.mazeIdle, brainLines.mazeStar,
  brainLines.mazeCoreGot, brainLines.mazeLocked, brainLines.mazeAllStops, brainLines.mazeWin, brainLines.mazePerfect,
  ...[1, 2, 3].flatMap(n => [lines.mazeFirst(n), lines.mazeCleared(n)])];
/** Road width in CSS pixels when the board is `width` pixels wide. */
export const mazeRoadPx = (q: Pick<MazeQuestion, 'cols'>, width: number) => MAZE_ROAD * width / (q.cols * MAZE_UNIT);

/** A detour can be taken and unwound, so collected items outlive the trail.
 * The station/board index is bound by the owner; this binds the record to the
 * exact authored maze, not to any mutable display or player information. */
export type MazeProgress = {v:1; seed:number; level:Lv; state:MazeState; assisted:boolean};

const plainRecord = (value:unknown):value is Record<string,unknown> =>
  value!==null && typeof value==='object' && !Array.isArray(value);

export function readMazeProgress(q:MazeQuestion,value:unknown):MazeProgress|undefined {
  if(!plainRecord(value) || value.v!==1 || value.seed!==q.seed || value.level!==q.level ||
    typeof value.assisted!=='boolean' || !plainRecord(value.state)) return;
  const {trail,stars,core,nextNum,bumps,won}=value.state;
  const n=q.adj.length;
  const validCell=(cell:unknown):cell is number=>typeof cell==='number' && Number.isInteger(cell) && cell>=0 && cell<n;
  if(!Array.isArray(trail) || !trail.length || trail.length>n || trail[0]!==q.start ||
    !trail.every(validCell) || new Set(trail).size!==trail.length || trail.includes(q.goal) ||
    trail.some((c,i)=>i>0 && !q.adj[trail[i-1]].includes(c)) || won!==false ||
    !Array.isArray(stars) || stars.length>n || !stars.every(validCell) ||
    typeof core!=='boolean' || (q.mission!=='core' && core) ||
    typeof nextNum!=='number' || !Number.isInteger(nextNum) || nextNum<1 || nextNum>(q.mission==='order' ? 4 : 1) ||
    typeof bumps!=='number' || !Number.isSafeInteger(bumps) || bumps<0) return;

  const onRoute=q.path.filter(c=>q.items[c]?.t==='star');
  // Stars can only first be reached in order along the unique trunk.
  if(stars.some((c,i)=>c!==onRoute[i]) || trail.some(c=>
    q.items[c]?.t==='star' && !stars.includes(c) || q.items[c]?.t==='core' && !core)) return;
  // A dead end, when it is the current cell, must have bumped on arrival.
  const at=trail[trail.length-1], item=q.items[at];
  if(at!==q.start && q.adj[at].length===1 && item?.t!=='core' && item?.t!=='num' && !bumps) return;
  return {v:1,seed:q.seed,level:q.level,assisted:value.assisted,
    state:{trail:[...trail],stars:[...stars],core,nextNum,bumps,won:false}};
}

/** Arrow keys and drag use the same adjacency and item rules. The x/y
 * calculation rules out a left/right move wrapping round to another row. */
export function mazeArrow(q:MazeQuestion,cell:number,key:string):number|undefined {
  const x=cell%q.cols, y=Math.floor(cell/q.cols);
  const next=key==='ArrowLeft' && x>0 ? cell-1 : key==='ArrowRight' && x<q.cols-1 ? cell+1
    : key==='ArrowUp' && y>0 ? cell-q.cols : key==='ArrowDown' && y<q.rows-1 ? cell+q.cols : undefined;
  return next!==undefined && q.adj[cell]?.includes(next) ? next : undefined;
}
