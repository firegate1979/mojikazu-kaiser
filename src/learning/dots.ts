// ⭐ シンカ・メカ点つなぎ (v6.8): connect the dots in order (1→2→3…, 11→20, あ→い→う…) with a
// finger or by tapping, and the outline closes into a glowing mecha, vehicle, kaiju or star sign.
// Errorless: touching the wrong dot never fails, the right one just sparkles. Every clear
// without a slip makes the assist of that figure (and of new figures of the same level) one
// step thinner: 0 dotted guide + arrow + pulse → 1 pulse only → 2 nothing (pulse after 3 s).
import { brainLines, lines } from '../audio/lines';
import type { Badge, Base, BrainContext, DotsRecord, Lv4 } from './brainTypes';

export type DotFigure = {
  id: string; lv: Lv4; icon: string; name: string; color: string;
  /** Dots in a 0..100 box, in the order they are connected. */
  pts: [number, number][];
  /** Labels instead of numbers (Lv4: a row of the kana table). */
  labels?: string[];
  /** First number (Lv3: 11 → 20). */
  start?: number;
  /** The last dot joins this one (default 0); -1 leaves a star sign open. */
  closeTo?: number;
  /** Armour, windows and emblems that light up when the outline is complete (SVG in the same box). */
  deco: string;
};

const kanaRow = (row: string) => [...row];
export const dotFigures: DotFigure[] = [
  // ---------- Lv1: 3–5 big dots, a dotted guide, a pulsing next dot and an arrow ----------
  { id: 'sword', lv: 1, icon: '⚔️', name: 'カイザーソード', color: '#9fe3ff', pts: [[50, 4], [66, 62], [50, 80], [34, 62]],
    deco: '<rect x="24" y="70" width="52" height="8" rx="3" fill="#ffd34d"/><rect x="45" y="80" width="10" height="17" rx="3" fill="#a0662f"/><path d="M50 12 L50 66" stroke="#fff" stroke-width="2.5" opacity=".85"/><circle cx="50" cy="74" r="4" fill="#ff4d6d"/>' },
  { id: 'star', lv: 1, icon: '⭐', name: 'ひかる スター', color: '#ffd84d', pts: [[50, 4], [77, 90], [6, 36], [94, 36], [23, 90]],
    deco: '<circle cx="43" cy="52" r="3.6" fill="#3a2500"/><circle cx="57" cy="52" r="3.6" fill="#3a2500"/><path d="M42 61 Q50 68 58 61" stroke="#3a2500" stroke-width="3" fill="none"/>' },
  { id: 'shield', lv: 1, icon: '🛡️', name: 'カイザーシールド', color: '#5aa9ff', pts: [[20, 16], [80, 16], [80, 52], [50, 90], [20, 52]],
    deco: '<path d="M50 30 L55 44 L70 44 L58 53 L62 67 L50 58 L38 67 L42 53 L30 44 L45 44 Z" fill="#ffd34d"/><path d="M24 21 H76" stroke="#bfe0ff" stroke-width="3"/>' },
  { id: 'rocket', lv: 1, icon: '🚀', name: 'ロケット', color: '#ff6b6b', pts: [[50, 4], [70, 36], [70, 78], [30, 78], [30, 36]],
    deco: '<circle cx="50" cy="44" r="9" fill="#bfe6ff" stroke="#fff" stroke-width="2"/><path d="M30 58 L14 84 L30 78 Z M70 58 L86 84 L70 78 Z" fill="#ffd34d"/><path d="M40 80 Q50 100 60 80 Z" fill="#ff9f1c"/>' },
  { id: 'crown', lv: 1, icon: '👑', name: 'カイザークラウン', color: '#ffc531', pts: [[14, 84], [14, 26], [50, 54], [86, 26], [86, 84]],
    deco: '<rect x="14" y="68" width="72" height="9" fill="#d48a00"/><circle cx="50" cy="72" r="5" fill="#ff4d6d"/><circle cx="30" cy="72" r="3.5" fill="#39e7ff"/><circle cx="70" cy="72" r="3.5" fill="#39e7ff"/><circle cx="14" cy="24" r="4" fill="#fff"/><circle cx="86" cy="24" r="4" fill="#fff"/><circle cx="50" cy="51" r="4" fill="#fff"/>' },
  { id: 'core', lv: 1, icon: '💎', name: 'シンカ・コア', color: '#39e7ff', pts: [[30, 14], [70, 14], [90, 38], [50, 90], [10, 38]],
    deco: '<path d="M10 38 H90 M30 14 L40 38 L50 90 L60 38 L70 14" stroke="#e8fdff" stroke-width="2" fill="none"/><path d="M40 38 L50 14 L60 38 Z" fill="#b8f6ff"/>' },
  // ---------- Lv2: 6–10 dots, no dotted guide (only the next dot pulses) ----------
  { id: 'shinkansen', lv: 2, icon: '🚄', name: 'しんかんせん', color: '#f4f7ff',
    pts: [[6, 64], [22, 46], [46, 36], [70, 33], [94, 33], [94, 72], [68, 72], [44, 72], [24, 72]],
    deco: '<path d="M27 50 L46 41 L50 50 L32 54 Z" fill="#163a6b"/><rect x="56" y="40" width="10" height="9" rx="2" fill="#163a6b"/><rect x="72" y="40" width="10" height="9" rx="2" fill="#163a6b"/><path d="M12 62 L94 58" stroke="#2d6cdf" stroke-width="4"/><circle cx="34" cy="76" r="5" fill="#333"/><circle cx="58" cy="76" r="5" fill="#333"/><circle cx="84" cy="76" r="5" fill="#333"/>' },
  { id: 'head', lv: 2, icon: '🤖', name: 'カイザーヘッド', color: '#e63946',
    pts: [[50, 6], [60, 22], [80, 26], [84, 56], [70, 88], [30, 88], [16, 56], [20, 26], [40, 22]],
    deco: '<rect x="27" y="44" width="46" height="13" rx="5" fill="#39e7ff"/><path d="M38 24 L50 36 L62 24" stroke="#ffd34d" stroke-width="4" fill="none"/><path d="M40 70 H60 M40 76 H60" stroke="#fff" stroke-width="3"/>' },
  { id: 'dino', lv: 2, icon: '🦖', name: 'きょうりゅう かいじゅう', color: '#4caf50',
    pts: [[66, 10], [94, 20], [86, 40], [66, 38], [70, 68], [58, 90], [42, 72], [8, 86], [28, 50], [50, 24]],
    deco: '<circle cx="78" cy="22" r="3.4" fill="#111"/><path d="M50 24 L46 13 L57 18 Z M40 35 L32 27 L44 30 Z M30 47 L21 41 L33 43 Z" fill="#2e7d32"/><path d="M82 36 L84 32 L86 36 L88 32" stroke="#fff" stroke-width="2" fill="none"/>' },
  { id: 'jet', lv: 2, icon: '✈️', name: 'ジェットき', color: '#9aa7b8',
    pts: [[50, 4], [60, 36], [95, 62], [60, 62], [64, 92], [36, 92], [40, 62], [5, 62], [40, 36]],
    deco: '<ellipse cx="50" cy="24" rx="5" ry="10" fill="#9cf"/><path d="M50 40 V88" stroke="#fff" stroke-width="2" opacity=".7"/><circle cx="50" cy="56" r="5" fill="#ff4d6d"/>' },
  { id: 'heli', lv: 2, icon: '🚁', name: 'カイザーヘリ', color: '#ff9f1c',
    pts: [[16, 42], [54, 36], [72, 48], [96, 40], [94, 72], [70, 68], [54, 84], [18, 80]],
    deco: '<path d="M8 26 H74 M41 26 V38" stroke="#dfe8f7" stroke-width="4" stroke-linecap="round"/><path d="M22 92 H60 M30 84 V92 M50 84 V92" stroke="#dfe8f7" stroke-width="3"/><path d="M22 46 L44 42 L44 62 L22 62 Z" fill="#bfe6ff"/>' },
  { id: 'yacht', lv: 2, icon: '⛵', name: 'カイザーヨット', color: '#4dc3ff',
    pts: [[48, 4], [86, 56], [52, 60], [96, 74], [78, 94], [22, 94], [4, 74]],
    deco: '<path d="M48 6 V76" stroke="#fff" stroke-width="3"/><path d="M8 80 H92" stroke="#1d4e89" stroke-width="5"/><path d="M60 52 L70 44 L72 56 Z" fill="#ffd34d"/>' },
  { id: 'bolt', lv: 2, icon: '⚡', name: 'サンダーウイング', color: '#ffe14d',
    pts: [[56, 4], [22, 56], [50, 56], [32, 96], [84, 38], [56, 38], [78, 4]],
    deco: '<path d="M60 10 L36 50 L54 50" stroke="#fff" stroke-width="3" fill="none" opacity=".9"/><circle cx="50" cy="48" r="5" fill="#ff9f1c"/>' },
  { id: 'lion', lv: 2, icon: '🦁', name: 'ライオンメカ', color: '#f4a62a',
    pts: [[50, 4], [72, 19], [94, 36], [86, 62], [77, 87], [50, 88], [23, 87], [14, 62], [6, 36], [28, 19]],
    deco: '<circle cx="50" cy="52" r="22" fill="#ffd77a"/><circle cx="42" cy="47" r="3.5" fill="#222"/><circle cx="58" cy="47" r="3.5" fill="#222"/><path d="M45 57 L55 57 L50 63 Z" fill="#7a3b00"/><path d="M43 66 Q50 71 57 66" stroke="#7a3b00" stroke-width="2.5" fill="none"/>' },
  // ---------- Lv3: 11 → 20 (the teens) or 1 → 15; a dot pulses only after 3 s of thinking ----------
  { id: 'rocket-five', lv: 2, start: 5, icon: '🚀', name: 'カイザーロケット', color: '#ff9b57',
    pts: [[50, 12], [67, 39], [79, 77], [50, 65], [21, 77], [33, 39]], deco: '' },
  { id: 'gem-five', lv: 2, start: 5, icon: '💎', name: 'ほうせき', color: '#6be2ff',
    pts: [[33, 20], [67, 20], [86, 47], [69, 78], [31, 78], [14, 47]], deco: '' },
  { id: 'shuttle', lv: 3, start: 11, icon: '🛸', name: 'スペースシャトル', color: '#e8eef8',
    pts: [[50, 4], [62, 30], [62, 62], [90, 84], [60, 84], [50, 98], [40, 84], [10, 84], [38, 62], [38, 30]],
    deco: '<circle cx="50" cy="30" r="5" fill="#2b4a85"/><circle cx="50" cy="46" r="5" fill="#2b4a85"/><path d="M44 96 L50 104 L56 96 Z" fill="#ff9f1c"/><path d="M14 82 H36 M64 82 H86" stroke="#ff4d6d" stroke-width="3"/>' },
  { id: 'armor', lv: 3, icon: '🦾', name: 'フルアーマーカイザー', color: '#ffb703',
    pts: [[40, 6], [60, 6], [62, 22], [84, 28], [88, 60], [70, 60], [74, 96], [58, 96], [50, 72], [42, 96], [26, 96], [30, 60], [12, 60], [16, 28], [38, 22]],
    deco: '<rect x="42" y="10" width="16" height="6" rx="2" fill="#39e7ff"/><circle cx="50" cy="40" r="7" fill="#39e7ff" stroke="#fff" stroke-width="2"/><path d="M32 30 H68" stroke="#b5651d" stroke-width="3"/><path d="M36 54 H64" stroke="#fff" stroke-width="3"/>' },
  { id: 'dragon', lv: 3, start: 11, icon: '🐉', name: 'ウイングドラゴン', color: '#7bd389',
    pts: [[50, 6], [60, 26], [94, 16], [78, 48], [62, 60], [56, 94], [38, 60], [22, 48], [6, 16], [40, 26]],
    deco: '<circle cx="45" cy="18" r="2.6" fill="#111"/><circle cx="55" cy="18" r="2.6" fill="#111"/><path d="M60 26 L78 30 L70 40 M40 26 L22 30 L30 40" stroke="#2e7d32" stroke-width="2.5" fill="none"/><path d="M46 44 H54 M46 52 H54" stroke="#fff" stroke-width="2"/>' },
  { id: 'dipper', lv: 3, start: 11, closeTo: 3, icon: '🌟', name: 'ほくとしちせい', color: '#9fc6ff',
    pts: [[6, 24], [26, 30], [42, 38], [56, 48], [58, 76], [92, 82], [94, 50]],
    deco: '<g fill="#fff6b0"><circle cx="6" cy="24" r="3"/><circle cx="26" cy="30" r="3"/><circle cx="42" cy="38" r="3"/><circle cx="56" cy="48" r="3"/><circle cx="58" cy="76" r="3"/><circle cx="92" cy="82" r="3"/><circle cx="94" cy="50" r="3"/></g>' },
  { id: 'orion', lv: 3, start: 11, icon: '✨', name: 'オリオンざ', color: '#b39dff',
    pts: [[50, 4], [76, 16], [60, 48], [80, 92], [24, 90], [40, 54], [22, 14]],
    deco: '<g fill="#fff6b0"><circle cx="45" cy="52" r="2.6"/><circle cx="50" cy="51" r="2.6"/><circle cx="55" cy="50" r="2.6"/></g><circle cx="22" cy="14" r="4" fill="#ff8a5c"/><circle cx="80" cy="92" r="4" fill="#9fd8ff"/>' },
  { id: 'castle', lv: 3, icon: '🏰', name: 'カイザーきち', color: '#c3cfe2',
    pts: [[6, 94], [6, 20], [26, 20], [26, 40], [42, 40], [50, 8], [58, 40], [74, 40], [74, 20], [94, 20], [94, 94], [50, 94]],
    deco: '<path d="M40 94 V70 Q50 58 60 70 V94 Z" fill="#5a3b1a"/><rect x="12" y="50" width="8" height="12" fill="#163a6b"/><rect x="80" y="50" width="8" height="12" fill="#163a6b"/><path d="M50 8 V0 L58 3 L50 6" fill="#ff4d6d" stroke="#ff4d6d"/>' },
  // ---------- Lv4: a row of the kana table, in order ----------
  { id: 'kana-a', lv: 4, labels: kanaRow('あいうえお'), icon: '🚀', name: 'あいうえお ロケット', color: '#c77dff',
    pts: [[50, 4], [76, 40], [70, 90], [30, 90], [24, 40]],
    deco: '<circle cx="50" cy="42" r="8" fill="#e0c3ff" stroke="#fff" stroke-width="2"/><path d="M40 92 Q50 106 60 92 Z" fill="#ff9f1c"/>' },
  { id: 'kana-ka', lv: 4, labels: kanaRow('かきくけこ'), icon: '⛵', name: 'かきくけこ ヨット', color: '#4dc3ff',
    pts: [[52, 6], [84, 56], [70, 86], [30, 86], [14, 56]],
    deco: '<path d="M52 10 V56" stroke="#fff" stroke-width="3"/><path d="M8 94 Q20 88 32 94 T56 94 T80 94 T100 94" stroke="#9cf" stroke-width="3" fill="none"/>' },
  { id: 'kana-sa', lv: 4, labels: kanaRow('さしすせそ'), icon: '⭐', name: 'さしすせそ スター', color: '#ffd84d',
    pts: [[50, 4], [77, 90], [6, 36], [94, 36], [23, 90]],
    deco: '<circle cx="50" cy="54" r="9" fill="#fff3b0"/>' },
  { id: 'kana-ta', lv: 4, labels: kanaRow('たちつてと'), icon: '🏠', name: 'たちつてと ハウス', color: '#ff8fab',
    pts: [[50, 6], [90, 44], [80, 94], [20, 94], [10, 44]],
    deco: '<rect x="42" y="66" width="16" height="28" rx="3" fill="#7a3b00"/><rect x="24" y="52" width="13" height="13" fill="#bfe6ff"/><rect x="63" y="52" width="13" height="13" fill="#bfe6ff"/>' },
];
export const dotLevels: Record<Lv4, { radius: number; hit: number; font: number; assist: 0 | 1 | 2 }> = {
  1: { radius: 5.2, hit: 10, font: 7.5, assist: 0 },
  2: { radius: 4.2, hit: 9, font: 6.4, assist: 1 },
  3: { radius: 3.6, hit: 8, font: 6.2, assist: 1 },
  4: { radius: 4.6, hit: 9, font: 8.5, assist: 1 },
};
export const figureById = (id: string) => dotFigures.find(f => f.id === id);
export const dotLabel = (f: DotFigure, i: number) => f.labels ? f.labels[i] : String((f.start ?? 1) + i);
export const dotLabels = (f: DotFigure) => f.pts.map((_, i) => dotLabel(f, i));
/** The first kana of each Lv4 row (あ, か, さ, た). */
export const kanaRows = dotFigures.filter(f => f.labels).map(f => f.labels![0]);

export type DotsQuestion = Base & {
  kind: 'dots'; level: Lv4; figure: string;
  /** 0 dotted guide + arrow + pulse, 1 pulse only, 2 nothing (pulse after 3 s). */
  assist: 0 | 1 | 2;
  /** Best rank so far (0 new, 1 おてほん, 2 じりき, 3 ⚡イッパツ・レーザー) and the gold badges collected. */
  rank: 0 | 1 | 2 | 3; gold: number; total: number;
  options: string[]; value: 'done'; hint: string; win: string; badge: Badge;
};

/** Assist for `f`: its own record, else the thinnest assist reached on its level, else the level default. */
export function dotsAssist(f: DotFigure, progress: BrainContext['dotsProgress'] = {}): 0 | 1 | 2 {
  const own = progress[f.id];
  if (own) return own.assist;
  const sameLevel = dotFigures.filter(g => g.lv === f.lv && progress[g.id]).map(g => progress[g.id].assist);
  return Math.max(dotLevels[f.lv].assist, ...sameLevel) as 0 | 1 | 2;
}

/** After a clear: no slip → assist one step thinner; two or more slips → one step back. Rank only goes up. */
export function recordDots(progress: Readonly<Record<string, DotsRecord>>, figure: string, assist: 0 | 1 | 2, misses: number): Record<string, DotsRecord> {
  const f = figureById(figure);
  if (!f) return { ...progress };
  const old = progress[figure] ?? { assist, rank: 0, plays: 0 };
  const flawless = misses === 0;
  const next = (flawless ? Math.min(2, assist + 1) : misses >= 2 ? Math.max(0, assist - 1) : assist) as 0 | 1 | 2;
  const earned = flawless && assist === 2 ? 3 : flawless && assist >= 1 ? 2 : 1;
  return { ...progress, [figure]: { assist: next, rank: Math.max(old.rank, earned) as DotsRecord['rank'], plays: old.plays + 1 } };
}
export const availableDotFigures = (numeralDots = false) => dotFigures.filter(f => numeralDots || f.start !== 5);
export const dotsGold = (progress: BrainContext['dotsProgress'] = {}, numeralDots = false) =>
  availableDotFigures(numeralDots).filter(f => progress[f.id]?.rank === 3).length;

/**
 * The figure for a question: new or not-yet-gold figures first (spaced review), fewest plays first.
 * Lv4 prefers the kana rows the child already knows.
 */
export function pickFigure(level: Lv4, rng: () => number, avoid: ReadonlySet<string>, ctx: BrainContext = {}): DotFigure {
  const progress = ctx.dotsProgress ?? {};
  const known = new Set(ctx.known ?? []);
  const pool = availableDotFigures(ctx.numeralDots).filter(f => f.lv === level);
  const score = (f: DotFigure) => {
    const r = progress[f.id];
    const knownRow = f.labels ? f.labels.filter(ch => known.has(ch)).length / f.labels.length : 1;
    return (avoid.has(`dots:${f.id}`) ? 1000 : 0) + (r?.rank === 3 ? 20 : 0) + (r?.plays ?? 0) * 2 - knownRow * 6 + rng();
  };
  // Draw once per figure. A random comparator gives each JS engine (V8 / Safari)
  // its own figure for the same saved seed.
  return pool.map(f => ({ f, s: score(f) })).sort((a, b) => a.s - b.s)[0].f;
}

export const dotsBadge = (f: DotFigure): Badge => ({ icon: '⭐', text: `${dotLabel(f, 0)}→${dotLabel(f, 1)}→${dotLabel(f, 2)}` });

export function createDots(level: Lv4, rng: () => number, avoid: ReadonlySet<string> = new Set(), ctx: BrainContext = {}): DotsQuestion {
  const f = pickFigure(level, rng, avoid, ctx);
  const progress = ctx.dotsProgress ?? {};
  return {
    kind: 'dots', level, figure: f.id, assist: dotsAssist(f, progress), rank: progress[f.id]?.rank ?? 0,
    gold: dotsGold(progress, ctx.numeralDots), total: availableDotFigures(ctx.numeralDots).length,
    prompt: '⭐', badge: dotsBadge(f), options: [], value: 'done',
    voice: `${lines.dotStart(dotLabel(f, 0))} ${brainLines.dotsWhat}`, hint: lines.dotNext(dotLabel(f, 1)), win: lines.dotWin(f.name),
  };
}

// ---------- play ----------
export type DotsState = { idx: number; misses: number; lastWrong: number; done: boolean };
export type DotsEvent = 'connect' | 'wrong' | 'done' | 'none';
export const dotsStart = (): DotsState => ({ idx: 0, misses: 0, lastWrong: -1, done: false });
/**
 * The finger reached (or tapped) dot `i`. The next dot connects; a later dot is a slip that
 * only lights the right one (the same wrong dot again is not counted twice); an earlier dot does nothing.
 */
export function dotsTouch(f: DotFigure, s: DotsState, i: number): { state: DotsState; event: DotsEvent } {
  if (s.done || i < 0) return { state: s, event: 'none' };
  if (i === s.idx) {
    const idx = s.idx + 1;
    const done = idx === f.pts.length;
    return { state: { ...s, idx, lastWrong: -1, done }, event: done ? 'done' : 'connect' };
  }
  if (i > s.idx) {
    if (i === s.lastWrong) return { state: s, event: 'none' };
    return { state: { ...s, misses: s.misses + 1, lastWrong: i }, event: 'wrong' };
  }
  return { state: s, event: 'none' };
}
/** The dot under point `p` (within the hit radius), or -1. `from` skips the dots already joined. */
export function dotAt(f: DotFigure, p: { x: number; y: number }, from = 0): number {
  const hit = dotLevels[f.lv].hit;
  let best = -1, bd = Infinity;
  f.pts.forEach(([x, y], i) => {
    if (i < from) return;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) { bd = d; best = i; }
  });
  return bd <= hit ? best : -1;
}
/** Where a dot's label sits: pushed out from the middle of the figure, kept inside the board. */
export function labelAt(f: DotFigure, i: number): [number, number] {
  const n = f.pts.length;
  const cx = f.pts.reduce((s, p) => s + p[0], 0) / n, cy = f.pts.reduce((s, p) => s + p[1], 0) / n;
  const [x, y] = f.pts[i];
  const dx = x - cx, dy = y - cy, L = Math.hypot(dx, dy) || 1;
  const out = dotLevels[f.lv].radius + 5;
  return [Math.max(-4, Math.min(104, x + dx / L * out)), Math.max(-3, Math.min(107, y + dy / L * out + 2.4))];
}
/** The segments of the finished outline (the last dot joins `closeTo`, none for an open star sign). */
export function dotEdges(f: DotFigure): [number, number][] {
  const edges = f.pts.slice(1).map((_, i) => [i, i + 1] as [number, number]);
  const close = f.closeTo ?? 0;
  return close < 0 ? edges : [...edges, [f.pts.length - 1, close]];
}

/** Every line ⭐ can say (for the voice pack). */
export const dotsVoices = () => [brainLines.dotsPerfect, brainLines.dotsLess, brainLines.dotsWhat,
  ...dotFigures.flatMap(f => [`${lines.dotStart(dotLabel(f, 0))} ${brainLines.dotsWhat}`, lines.dotWin(f.name), ...dotLabels(f).map(lines.dotNext)])];
