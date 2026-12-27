// 🧩 カイザー・メカ・タングラム (v6.9): drag real pieces onto a shadow until it is full.
// A piece clicks into place (magnet) near a free slot of the same shape; a tap on a piece
// selects it (Lv3 and Lv4: and turns it 90° / 45°), a tap on the shadow sends the selected
// piece there. The first time a silhouette is played it shows dotted dividing lines; once it
// is cleared it comes back as a plain black shadow — the child learns to draw the lines in
// their head. 💡 hints: the slot glows → the piece's ghost in the right turn → it is placed.
import { brainLines, lines } from '../audio/lines';
import type { Badge, Base, BrainContext, Lv4, TangramRecord } from './brainTypes';

export type Pt = [number, number];
export type TangramPuzzle = { id: string; lv: Lv4; icon: string; name: string; slots: [type: string, poly: Pt[]][] };

const a = Math.SQRT2;
export const tangramPuzzles: TangramPuzzle[] = [
  // ---------- Lv1: two pieces, turned the right way already, dotted dividing lines ----------
  { id: 'shield', lv: 1, icon: '🛡️', name: 'シールド', slots: [
    ['T', [[0, 0], [2, 0], [0, 2]]], ['T', [[2, 0], [2, 2], [0, 2]]]] },
  { id: 'big-tri', lv: 1, icon: '🔺', name: 'おおきな さんかく', slots: [
    ['T', [[0, 2], [2, 2], [2, 0]]], ['T', [[2, 0], [2, 2], [4, 2]]]] },
  { id: 'mini-rocket', lv: 1, icon: '🚀', name: 'ミニロケット', slots: [
    ['N', [[0, 2], [2, 2], [1, 0]]], ['Z', [[0, 2], [2, 2], [2.5, 4], [-0.5, 4]]]] },
  { id: 'house', lv: 1, icon: '🏠', name: 'おうち', slots: [
    ['R', [[0, 2], [4, 2], [2, 0]]], ['W', [[0.5, 2], [3.5, 2], [3.5, 4.5], [0.5, 4.5]]]] },
  // ---------- Lv2: three or four pieces; the dividing lines vanish once it is cleared ----------
  { id: 'rocket', lv: 2, icon: '🚀', name: 'ロケット', slots: [
    ['N', [[1, 2], [3, 2], [2, 0.4]]], ['Q', [[1, 2], [3, 2], [3, 4], [1, 4]]], ['F', [[1, 3], [1, 4], [0, 4]]], ['F', [[3, 3], [4, 4], [3, 4]]]] },
  { id: 'sword', lv: 2, icon: '⚔️', name: 'カイザーソード', slots: [
    ['A', [[1, 1.2], [2.4, 1.2], [1.7, -0.4]]], ['B', [[1, 1.2], [2.4, 1.2], [2.4, 4], [1, 4]]],
    ['G', [[-0.2, 4], [3.6, 4], [3.6, 4.9], [-0.2, 4.9]]], ['H', [[1.1, 4.9], [2.3, 4.9], [2.3, 6.2], [1.1, 6.2]]]] },
  { id: 'yacht', lv: 2, icon: '⛵', name: 'ヨット', slots: [
    ['L', [[2, 0], [2, 3], [0.2, 3]]], ['R', [[2, 0.8], [3.8, 3], [2, 3]]], ['H', [[0, 3], [4, 3], [3.3, 4], [0.7, 4]]]] },
  { id: 'tree', lv: 2, icon: '🌲', name: 'カイザーツリー', slots: [
    ['A', [[2, 0], [3, 1.5], [1, 1.5]]], ['B', [[1, 1.5], [3, 1.5], [3.8, 3], [0.2, 3]]], ['C', [[1.5, 3], [2.5, 3], [2.5, 4.2], [1.5, 4.2]]]] },
  // ---------- Lv3: four or five pieces that come turned — a tap turns them 90° ----------
  { id: 'shinkansen', lv: 3, icon: '🚄', name: 'しんかんせん', slots: [
    ['BD', [[0, 1], [4, 1], [4, 2.2], [0, 2.2]]], ['NZ', [[4, 1], [4, 2.2], [6.2, 2.2]]],
    ['TR', [[1, 1], [3, 1], [2.6, 0.3], [1.4, 0.3]]], ['TL', [[0, 1], [0, 2.2], [-0.9, 2.2]]]] },
  { id: 'rocket-turn', lv: 3, icon: '🚀', name: 'ロケット', slots: [
    ['N', [[1, 2], [3, 2], [2, 0.4]]], ['Q', [[1, 2], [3, 2], [3, 4], [1, 4]]], ['F', [[1, 3], [1, 4], [0, 4]]], ['F', [[3, 3], [4, 4], [3, 4]]]] },
  { id: 'kaiju', lv: 3, icon: '🦖', name: 'かいじゅう', slots: [
    ['BO', [[1, 2], [4, 2], [4, 4], [1, 4]]], ['HD', [[3, 0.5], [5, 0.5], [5, 2], [3, 2]]], ['TL', [[1, 2], [1, 4], [-1.5, 4]]],
    ['LG', [[1.3, 4], [2.5, 4], [2.5, 5.2], [1.3, 5.2]]], ['LG', [[2.8, 4], [4, 4], [4, 5.2], [2.8, 5.2]]]] },
  { id: 'robo', lv: 3, icon: '🤖', name: 'ロボヘッド', slots: [
    ['FC', [[1, 1], [4, 1], [4, 4], [1, 4]]], ['AN', [[2, 1], [3, 1], [2.5, -0.2]]],
    ['ER', [[-0.2, 1.6], [1, 1.6], [1, 3.4], [-0.2, 3.4]]], ['ER', [[4, 1.6], [5.2, 1.6], [5.2, 3.4], [4, 3.4]]],
    ['CH', [[1.6, 4], [3.4, 4], [3, 5], [2, 5]]]] },
  // ---------- Lv4: the classic seven pieces of a 4×4 square, turned in 45° steps ----------
  { id: 'emblem', lv: 4, icon: '🔰', name: 'カイザーエンブレム', slots: [
    ['L', [[0, 0], [4, 0], [2, 2]]], ['L', [[0, 0], [2, 2], [0, 4]]], ['M', [[4, 2], [4, 4], [2, 4]]], ['S', [[4, 0], [4, 2], [3, 1]]],
    ['Q', [[3, 1], [4, 2], [3, 3], [2, 2]]], ['S', [[2, 2], [3, 3], [1, 3]]], ['P', [[0, 4], [1, 3], [3, 3], [2, 4]]]] },
  { id: 'chimney', lv: 4, icon: '🏠', name: 'えんとつの いえ', slots: [
    ['L', [[0, 2], [4, 2], [2, 0]]], ['L', [[0, 2], [4, 2], [2, 4]]], ['M', [[0, 2], [2, 4], [0, 4]]], ['S', [[4, 2], [4, 4], [3, 3]]],
    ['S', [[4, 4], [2, 4], [3, 3]]], ['Q', [[2, 0], [3, -1], [4, 0], [3, 1]]], ['P', [[1, 5], [2, 4], [4, 4], [3, 5]]]] },
  { id: 'big-rocket', lv: 4, icon: '🚀', name: 'おおがた ロケット', slots: [
    ['L', [[0, a], [2 * a, a], [0, 3 * a]]], ['L', [[2 * a, a], [2 * a, 3 * a], [0, 3 * a]]], ['M', [[0, a], [2 * a, a], [a, 0]]],
    ['S', [[0, 2 * a], [0, 3 * a], [-a, 3 * a]]], ['S', [[2 * a, 2 * a], [2 * a, 3 * a], [3 * a, 3 * a]]],
    ['Q', [[a / 2, 3 * a], [1.5 * a, 3 * a], [1.5 * a, 4 * a], [a / 2, 4 * a]]], ['P', [[a / 2, 4 * a], [1.5 * a, 4 * a], [2.5 * a, 5 * a], [1.5 * a, 5 * a]]]] },
  { id: 'cat', lv: 4, icon: '🐱', name: 'カイザーねこ', slots: [
    ['L', [[0, 6], [4, 6], [2, 4]]], ['L', [[4, 2], [4, 6], [2, 4]]], ['M', [[4, 4], [4, 6], [6, 6]]], ['Q', [[4, 0], [5, 1], [4, 2], [3, 1]]],
    ['S', [[3, 1], [4, 0], [3, -1]]], ['S', [[4, 0], [5, 1], [5, -1]]], ['P', [[-2, 6], [0, 6], [1, 5], [-1, 5]]]] },
];
/** Turn step per level (0: pieces come the right way round and turn themselves when they snap). */
export const tangramStep: Record<Lv4, 0 | 90 | 45> = { 1: 0, 2: 0, 3: 90, 4: 45 };
/** The largest side of the shadow, in board units, and the magnet radius (≈ 45 px / 30 px on a phone). */
const fitSize: Record<Lv4, number> = { 1: 5, 2: 5.6, 3: 6, 4: 6.4 };
export const snapRadius: Record<Lv4, number> = { 1: 1.6, 2: 1.6, 3: 1.1, 4: 1.1 };
export const tangramColors = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff924c', '#4cc9f0'];
export const puzzleById = (id: string) => tangramPuzzles.find(p => p.id === id);

export const norm = (deg: number) => ((Math.round(deg) % 360) + 360) % 360;
export const rotPt = ([x, y]: Pt, deg: number): Pt => {
  const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return [x * c - y * s, x * s + y * c];
};
export const centroid = (poly: readonly Pt[]) => ({ x: poly.reduce((s, p) => s + p[0], 0) / poly.length, y: poly.reduce((s, p) => s + p[1], 0) / poly.length });
const sameSet = (u: readonly Pt[], v: readonly Pt[]) =>
  u.length === v.length && u.every(p => v.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.02));
export const polyArea = (poly: readonly Pt[]) =>
  Math.abs(poly.reduce((s, [x, y], i) => { const [x2, y2] = poly[(i + 1) % poly.length]; return s + x * y2 - x2 * y; }, 0)) / 2;

export type Slot = { i: number; type: string; poly: Pt[]; c: { x: number; y: number }; rot: number };
export type Prepared = {
  puzzle: TangramPuzzle; k: number; w: number; h: number;
  /** Slots scaled by k, with the shadow's top-left corner at (0, 0). */
  slots: Slot[];
  /** One shape per piece type, centred on its centroid (the first slot of that type). */
  canon: Record<string, Pt[]>;
  /** The smallest turn (45° steps) that maps a type onto itself; 360 when none. */
  sym: Record<string, number>;
  /** Every slot's turn was found from its type's shape. */
  ok: boolean;
};
/** Scales a silhouette to its level's size and works out each slot's turn (45° steps) from its type's shape. */
export function prepare(puzzle: TangramPuzzle): Prepared {
  const all = puzzle.slots.flatMap(([, poly]) => poly);
  const minx = Math.min(...all.map(p => p[0])), miny = Math.min(...all.map(p => p[1]));
  const bw = Math.max(...all.map(p => p[0])) - minx, bh = Math.max(...all.map(p => p[1])) - miny;
  const k = fitSize[puzzle.lv] / Math.max(bw, bh);
  const canon: Record<string, Pt[]> = {};
  let ok = true;
  const slots = puzzle.slots.map(([type, raw], i): Slot => {
    const poly = raw.map(([x, y]): Pt => [(x - minx) * k, (y - miny) * k]);
    const c = centroid(poly);
    const local = poly.map(([x, y]): Pt => [x - c.x, y - c.y]);
    canon[type] ??= local;
    let rot = -1;
    for (let r = 0; r < 360 && rot < 0; r += 45) if (sameSet(canon[type].map(p => rotPt(p, r)), local)) rot = r;
    if (rot < 0) { ok = false; rot = 0; }
    return { i, type, poly, c, rot };
  });
  const sym: Record<string, number> = {};
  for (const type in canon) {
    sym[type] = 360;
    for (let r = 45; r < 360; r += 45) if (sameSet(canon[type].map(p => rotPt(p, r)), canon[type])) { sym[type] = r; break; }
  }
  return { puzzle, k, w: bw * k, h: bh * k, slots, canon, sym, ok };
}

/**
 * Does a piece of `type` turned `rot` fit slot `s`? 'turn' means the right shape the wrong way round
 * (only from Lv3: below that a piece turns itself as it snaps).
 */
export function tangramFit(p: Prepared, type: string, rot: number, s: Slot): 'ok' | 'turn' | 'no' {
  if (type !== s.type) return 'no';
  if (!tangramStep[p.puzzle.lv]) return 'ok';
  return norm(rot - s.rot) % p.sym[type] === 0 ? 'ok' : 'turn';
}

export type TangramQuestion = Base & {
  kind: 'tangram'; level: Lv4; puzzle: string;
  /** Dotted dividing lines inside the shadow (until the silhouette has been cleared once). */
  guide: boolean;
  /** The best stage so far (0 new, 1 with lines, 2 as a black shadow, 3 and no 💡). */
  stage: 0 | 1 | 2 | 3;
  /** Each piece's turn as it waits in the tray, and the tray order. */
  spawn: number[]; order: number[];
  options: string[]; value: 'done'; hint: string; win: string; badge: Badge;
};
export const tangramBadge: Badge = { icon: '🧩', text: 'かげに はめよう' };

/** Guide lines until the silhouette has been cleared once; after that a plain black shadow. */
export const tangramGuide = (record?: TangramRecord) => !record || record.stage < 1;

/** After a clear: 1 with lines, 2 as a black shadow, 3 as a black shadow without 💡. Never goes down. */
export function recordTangram(progress: Readonly<Record<string, TangramRecord>>, puzzle: string, guide: boolean, hints: number): Record<string, TangramRecord> {
  if (!puzzleById(puzzle)) return { ...progress };
  const old = progress[puzzle] ?? { stage: 0, plays: 0 };
  const earned = guide ? 1 : hints ? 2 : 3;
  return { ...progress, [puzzle]: { stage: Math.max(old.stage, earned) as TangramRecord['stage'], plays: old.plays + 1 } };
}

/** New and not-yet-mastered silhouettes first, fewest plays first; a cleared one comes back as a black shadow. */
export function pickPuzzle(level: Lv4, rng: () => number, avoid: ReadonlySet<string>, ctx: BrainContext = {}) {
  const progress = ctx.tangramProgress ?? {};
  const score = (p: TangramPuzzle) => (avoid.has(`tangram:${p.id}`) ? 1000 : 0) + (progress[p.id]?.stage === 3 ? 20 : 0)
    + (progress[p.id]?.plays ?? 0) * 2 + rng();
  // One draw per puzzle: the same seed must pick the same silhouette on every engine.
  return tangramPuzzles.filter(p => p.lv === level).map(p => ({ p, s: score(p) })).sort((x, y) => x.s - y.s)[0].p;
}

export function createTangram(level: Lv4, rng: () => number, avoid: ReadonlySet<string> = new Set(), ctx: BrainContext = {}): TangramQuestion {
  const puzzle = pickPuzzle(level, rng, avoid, ctx);
  const p = prepare(puzzle);
  const step = tangramStep[level];
  const spawn = p.slots.map(s => {
    if (!step) return s.rot;
    // Turned away from the answer by a step that really looks different.
    const turns: number[] = [];
    for (let r = step; r < 360; r += step) if (r % p.sym[s.type] !== 0) turns.push(r);
    return turns.length ? norm(s.rot + turns[Math.floor(rng() * turns.length) % turns.length]) : s.rot;
  });
  const order = p.slots.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const record = ctx.tangramProgress?.[puzzle.id];
  const guide = tangramGuide(record);
  return {
    kind: 'tangram', level, puzzle: puzzle.id, guide, stage: record?.stage ?? 0, spawn, order,
    prompt: '🧩', badge: tangramBadge, options: [], value: 'done',
    voice: step ? `${brainLines.tangram} ${brainLines.tangramTap}` : guide ? brainLines.tangram : `${brainLines.tangramShadow} ${brainLines.tangram}`,
    hint: brainLines.tangramHint1, win: lines.tangramWin(puzzle.name),
  };
}

// ---------- the board: the shadow and the tray side by side (wide) or stacked (tall) ----------
export type Board = { w: number; h: number; ox: number; oy: number; tray: { x: number; y: number; w: number; h: number }; homes: { x: number; y: number }[] };
/** Pieces' bounding boxes when turned `rot`. */
export function pieceBox(p: Prepared, type: string, rot: number) {
  const pts = p.canon[type].map(q => rotPt(q, rot));
  const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
  return { minx: Math.min(...xs), miny: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}
export function tangramBoard(p: Prepared, q: Pick<TangramQuestion, 'spawn' | 'order'>, wide: boolean, minTrayWidth = 0): Board {
  const pad = 0.45, gap = 0.45;
  const fit = fitSize[p.puzzle.lv];
  const trayW = wide ? Math.max(minTrayWidth, 7.2, fit + 1) : Math.max(11.4, fit + 1.4);
  // Shelf packing of the waiting pieces.
  const homes: { x: number; y: number }[] = new Array(p.slots.length);
  let cx = 0, cy = 0, rowH = 0;
  for (const i of q.order) {
    const b = pieceBox(p, p.slots[i].type, q.spawn[i]);
    if (cx > 0 && cx + b.w > trayW - 2 * pad) { cx = 0; cy += rowH + gap; rowH = 0; }
    homes[i] = { x: cx - b.minx, y: cy - b.miny };
    cx += b.w + gap;
    rowH = Math.max(rowH, b.h);
  }
  const trayH = cy + rowH + 2 * pad;
  let w: number, h: number, ox: number, oy: number, tray: Board['tray'];
  if (wide) {
    const left = fit + 2 * pad;
    h = Math.max(fit + 2 * pad, trayH);
    w = left + 0.3 + trayW;
    ox = pad + (fit - p.w) / 2; oy = (h - p.h) / 2;
    tray = { x: left + 0.3, y: (h - trayH) / 2, w: trayW, h: trayH };
  } else {
    w = trayW;
    ox = (w - p.w) / 2; oy = pad;
    tray = { x: 0, y: p.h + 2 * pad + 0.2, w: trayW, h: trayH };
    h = tray.y + trayH;
  }
  return { w, h, ox, oy, tray, homes: homes.map(m => ({ x: m.x + tray.x + pad, y: m.y + tray.y + pad })) };
}

/** Every line 🧩 can say (for the voice pack). */
export const tangramVoices = () => [brainLines.tangram, brainLines.tangramTap, brainLines.tangramShadow, brainLines.tangramSnap,
  brainLines.tangramTurn, brainLines.tangramHint1, brainLines.tangramHint2, brainLines.tangramHint3, brainLines.tangramPick,
  brainLines.tangramNoGuide, brainLines.tangramPerfect, `${brainLines.tangram} ${brainLines.tangramTap}`, `${brainLines.tangramShadow} ${brainLines.tangram}`,
  ...[1, 2, 3, 4, 5, 6].map(lines.tangramLeft), ...tangramPuzzles.map(p => lines.tangramWin(p.name))];
