// 🔷 ひらめき: registry of the non-number, non-letter thinking games.
// A game is one entry here, one generator, one view in BrainMission.tsx and its lines
// in lines.ts; patrol mixing, mastery keys (`${kind}:${level}`), the home sub-menu,
// the parent radar and the voice pack follow from it.
import type { LevelMap, Lv } from './brainTypes';
import { createShape, type ShapeQuestion } from './shapes';
import { createPattern, type PatternQuestion } from './patterns';
import { createCompare, createOdd, createOrder, familyOf, type ScanQuestion } from './scan';
import { createMemory, type MemoryQuestion } from './memory';
import { brainLines } from '../audio/lines';

export type BrainQuestion = ShapeQuestion | PatternQuestion | ScanQuestion | MemoryQuestion;
export type BrainKind = BrainQuestion['kind'];

type Game = {
  create: (level: Lv, rng: () => number, avoid: ReadonlySet<string>) => BrainQuestion;
  /** What makes two questions of this game "the same" within one mission. */
  signature: (q: BrainQuestion) => string;
};
export const brainGames: Record<BrainKind, Game> = {
  shape: { create: createShape, signature: q => q.kind === 'shape' ? q.target.replace(/[@~|].*$/, '') : '' },
  pattern: { create: createPattern, signature: q => q.kind === 'pattern' ? q.rule : '' },
  compare: { create: createCompare, signature: q => q.kind === 'compare' ? q.axis : '' },
  order: { create: createOrder, signature: q => q.kind === 'order' ? q.from : '' },
  odd: { create: createOdd, signature: q => q.kind === 'odd' ? (q.task === 'category' ? familyOf(q.items[q.value === '0' ? 1 : 0].slice(6)) ?? '' : q.task) : '' },
  memory: { create: createMemory, signature: q => q.kind === 'memory' ? q.task : '' },
};
export const brainKinds = Object.keys(brainGames) as BrainKind[];
export const brainLabel = 'ひらめき';

/** The ひらめき sub-menu: four games (📡 スキャン holds くらべる / なんばんめ / なかまはずれ). */
export type BrainMenuId = 'shape' | 'pattern' | 'scan' | 'memory';
export const brainMenu: Record<BrainMenuId, { icon: string; label: string; className: string; kinds: BrainKind[] }> = {
  shape: { icon: '🔷', label: 'かたち', className: 'blue', kinds: ['shape'] },
  pattern: { icon: '🚄', label: 'パターン', className: 'purple', kinds: ['pattern'] },
  scan: { icon: '📡', label: 'スキャン', className: 'green', kinds: ['compare', 'order', 'odd'] },
  memory: { icon: '⚡', label: 'メモリー', className: 'gold-lite', kinds: ['memory'] },
};
export const brainMenuIds = Object.keys(brainMenu) as BrainMenuId[];
export const menuOf = (kind: BrainKind) => brainMenuIds.find(id => brainMenu[id].kinds.includes(kind))!;

export const isBrainKind = (kind: string): kind is BrainKind => kind in brainGames;
export const isBrain = (q: { kind: string }): q is BrainQuestion => isBrainKind(q.kind);
export const brainKey = (q: BrainQuestion) => `${q.kind}:${q.level}`;

/** Every line a question may say, for prefetching. */
export const brainVoices = (q: BrainQuestion) =>
  [q.voice, q.hint, q.win, brainLines.glow, ...(q.kind === 'memory' ? [q.go] : [])];

/** Highest unlocked level: by route (ひかり=1, ごのせ=2, だくてん=2, うちゅう=3) or by mastery of the level below. */
export function brainMaxLevel(kind: BrainKind, brain: LevelMap, line: number): Lv {
  const mastered = (level: number) => (brain[`${kind}:${level}`] ?? 0) >= 2;
  if (!(line >= 1 || mastered(1))) return 1;
  return line >= 3 || mastered(2) ? 3 : 2;
}
export function brainLevel(kind: BrainKind, brain: LevelMap, line: number, rng: () => number): Lv {
  const max = brainMaxLevel(kind, brain, line);
  // Mostly the newest level, sometimes a quick review of an easier one.
  return max === 1 || rng() < 0.65 ? max : ((1 + Math.floor(rng() * (max - 1))) as Lv);
}

/**
 * Patrol rotation: かたち and パターン twice, スキャン three times (one of each kind) and
 * メモリー twice in nine patrols, so the longer memory game comes about once in four or five.
 */
export const patrolCycle: BrainKind[] = ['shape', 'compare', 'memory', 'pattern', 'order', 'shape', 'memory', 'odd', 'pattern'];
/** The ひらめき game for a patrol slot: rotate through games, sometimes favouring the least practised. */
export function pickBrain(brain: LevelMap, plays: number, rng: () => number, exclude: readonly BrainKind[] = []): BrainKind {
  const practice = (kind: BrainKind) => [1, 2, 3].reduce((sum, level) => sum + (brain[`${kind}:${level}`] ?? 0), 0);
  const roll = rng();
  if (roll < 0.3) {
    // Never favour memory: it is the slow one and keeps its own share of the rotation.
    const quick = brainKinds.filter(kind => kind !== 'memory' && !exclude.includes(kind));
    if (quick.length) return [...quick].sort((a, b) => practice(a) - practice(b))[0];
  }
  for (let step = 0; step < patrolCycle.length; step++) {
    const kind = patrolCycle[(plays + step) % patrolCycle.length];
    if (!exclude.includes(kind)) return kind;
  }
  return brainKinds[0];
}
/** おまかせ in the ひらめき lab: one of each of the four games, in a rotating order. */
export function labMix(plays: number, rng: () => number): BrainKind[] {
  const scan = brainMenu.scan.kinds[Math.floor(rng() * 3) % 3];
  const four: BrainKind[] = ['shape', scan, 'pattern', 'memory'];
  return Array.from({ length: 4 }, (_, i) => four[(plays + i) % 4]);
}
/** 📡 スキャン mode: all three scan kinds, plus one more. */
export function scanMix(plays: number, rng: () => number): BrainKind[] {
  const kinds = brainMenu.scan.kinds;
  const start = plays % 3;
  return [0, 1, 2, 3].map(i => i < 3 ? kinds[(start + i) % 3] : kinds[Math.floor(rng() * 3) % 3]);
}
