// ⚡ エネルギー・ひかりメモリー: panels flash, then the child taps them back.
//   place  Lv1 2×2, 2 lit at once (1.5 s) · Lv2 3×3, 3 lit (1.8 s), in any order
//   heard  Lv2 "あかと あおを おしてね！": two of four colour panels, from the voice alone
//   order  Lv3 3×3, 3 panels one after another (0.7 s each), tapped in the same order
import { brainLines, lines } from '../audio/lines';
import type { Badge, Base, Lv } from './brainTypes';
import { carColors, colorIds, type CarColor } from './patterns';

export type MemoryTask = 'place' | 'heard' | 'order';
export type MemoryQuestion = Base & {
  kind: 'memory'; level: Lv; task: MemoryTask;
  grid: 4 | 9;
  /** Panels to tap (in order when `ordered`). */
  lit: number[];
  ordered: boolean;
  /** How long a panel stays lit (each panel, for ordered). 0 = nothing flashes (heard). */
  flashMs: number;
  /** heard: the colour of each of the four panels. */
  colors?: CarColor[];
  /** Panel indices; value is lit.join(). */
  options: string[]; value: string;
  /** Said when the panels can be tapped. */
  go: string;
  hint: string; win: string; badge: Badge;
};
/** v6.6: 👀 look, 👂 listen and 1→2→3 order each have their own badge. */
export const memoryBadge: Record<MemoryTask, Badge> = {
  place: { icon: '👀', text: 'みて おぼえよう' },
  heard: { icon: '👂', text: 'きいて おぼえよう' },
  order: { icon: '👀', text: 'じゅんばん 1→2→3' },
};

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
const panels = (n: number) => Array.from({ length: n }, (_, i) => i);
/** A slower second look after a wrong tap. */
export const slowFactor = 1.3;

export function createMemory(level: Lv, rng: () => number, avoid: ReadonlySet<string> = new Set()): MemoryQuestion {
  const task: MemoryTask = level === 1 ? 'place' : level === 3 ? 'order'
    : avoid.has('heard') ? 'place' : avoid.has('place') ? 'heard' : rng() < 0.5 ? 'heard' : 'place';
  const base = { kind: 'memory' as const, level, task, prompt: '⚡', badge: memoryBadge[task], win: brainLines.memoryWin };
  if (task === 'heard') {
    const colors = shuffle(colorIds, rng) as CarColor[];
    const [a, b] = shuffle(panels(4), rng);
    const lit = [a, b];
    const voice = lines.heard(carColors[colors[a]].name, carColors[colors[b]].name);
    return { ...base, grid: 4, lit, ordered: false, flashMs: 0, colors, options: panels(4).map(String), value: lit.join(),
      voice, go: voice, hint: `${brainLines.sayAgain} ${voice}` };
  }
  const grid = level === 1 ? 4 : 9;
  const count = level === 1 ? 2 : 3;
  const lit = shuffle(panels(grid), rng).slice(0, count);
  const ordered = task === 'order';
  if (!ordered) lit.sort((x, y) => x - y);
  return { ...base, grid, lit, ordered, flashMs: level === 1 ? 1500 : ordered ? 700 : 1800, options: panels(grid).map(String),
    value: lit.join(), voice: brainLines.watch, go: ordered ? brainLines.tapOrder : brainLines.tapLit, hint: brainLines.again };
}

/** Is tapping `panel` right, given the panels already found? */
export function memoryTap(q: MemoryQuestion, found: readonly number[], panel: number) {
  if (found.includes(panel)) return false;
  return q.ordered ? q.lit[found.length] === panel : q.lit.includes(panel);
}
