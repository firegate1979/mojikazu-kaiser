// 🔷 ひらめき: registry of the non-number, non-letter thinking games.
// A game is one entry here, one generator, one view in BrainMission.tsx and its lines
// in lines.ts; patrol mixing, mastery keys (`${kind}:${level}`), the home sub-menu,
// the parent radar and the voice pack follow from it.
import type { LevelMap, Lv } from './brainTypes';
import { createShape, type ShapeQuestion } from './shapes';
import { createPattern, type PatternQuestion } from './patterns';
import { createCompare, createOdd, createOrder, familyOf, type ScanQuestion } from './scan';
import { createMemory, type MemoryQuestion } from './memory';
import { createMaze, mazeVoices, type MazeQuestion } from './maze';
import { brainLines } from '../audio/lines';

export type BrainQuestion = ShapeQuestion | PatternQuestion | ScanQuestion | MemoryQuestion | MazeQuestion;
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
  maze: { create: createMaze, signature: q => q.kind === 'maze' ? `maze:${q.level}:${q.seed}` : '' },
};
export const brainKinds = Object.keys(brainGames) as BrainKind[];
export const brainLabel = 'ひらめき';

/**
 * The ひらめき sub-menu (📡 スキャン holds くらべる / なんばんめ / なかまはずれ). New games are one
 * more entry here: the menu grid, おまかせ and the parents' page grow with it.
 */
export type BrainMenuId = 'shape' | 'pattern' | 'scan' | 'memory' | 'maze';
export const brainMenu: Record<BrainMenuId, { icon: string; label: string; className: string; kinds: BrainKind[] }> = {
  shape: { icon: '🔷', label: 'かたち', className: 'blue', kinds: ['shape'] },
  pattern: { icon: '🚄', label: 'パターン', className: 'purple', kinds: ['pattern'] },
  scan: { icon: '📡', label: 'スキャン', className: 'green', kinds: ['compare', 'order', 'odd'] },
  memory: { icon: '⚡', label: 'メモリー', className: 'gold-lite', kinds: ['memory'] },
  maze: { icon: '🌀', label: 'めいろ', className: 'teal', kinds: ['maze'] },
};
export const brainMenuIds = Object.keys(brainMenu) as BrainMenuId[];
export const menuOf = (kind: BrainKind) => brainMenuIds.find(id => brainMenu[id].kinds.includes(kind))!;

export const isBrainKind = (kind: string): kind is BrainKind => kind in brainGames;
export const isBrain = (q: { kind: string }): q is BrainQuestion => isBrainKind(q.kind);
export const brainKey = (q: BrainQuestion) => `${q.kind}:${q.level}`;

/** Every line a question may say, for prefetching. */
export const brainVoices = (q: BrainQuestion) =>
  [q.voice, q.hint, q.win, brainLines.glow, ...(q.kind === 'memory' ? [q.go] : q.kind === 'maze' ? mazeVoices() : [])];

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
 * Patrol rotation (ten patrols): かたち and パターン twice, スキャン three times (one of each kind),
 * and the slow games — メモリー twice and めいろ once — so a patrol stays short.
 */
export const patrolCycle: BrainKind[] = ['shape', 'compare', 'memory', 'pattern', 'maze', 'order', 'shape', 'memory', 'odd', 'pattern'];
/** Games that take 20–40 s: they keep their own share of the rotation and are never favoured. */
export const slowKinds: readonly BrainKind[] = ['memory', 'maze'];
/** The ひらめき game for a patrol slot: rotate through games, sometimes favouring the least practised. */
export function pickBrain(brain: LevelMap, plays: number, rng: () => number, exclude: readonly BrainKind[] = []): BrainKind {
  const practice = (kind: BrainKind) => [1, 2, 3].reduce((sum, level) => sum + (brain[`${kind}:${level}`] ?? 0), 0);
  const roll = rng();
  if (roll < 0.3) {
    // Never favour the slow games: they keep their own share of the rotation.
    const quick = brainKinds.filter(kind => !slowKinds.includes(kind) && !exclude.includes(kind));
    if (quick.length) return [...quick].sort((a, b) => practice(a) - practice(b))[0];
  }
  for (let step = 0; step < patrolCycle.length; step++) {
    const kind = patrolCycle[(plays + step) % patrolCycle.length];
    if (!exclude.includes(kind)) return kind;
  }
  return brainKinds[0];
}
/**
 * おまかせ in the ひらめき lab: four different menu games (a random スキャン kind for 📡),
 * rotating through all of them so every game comes round.
 */
export function labMix(plays: number, rng: () => number): BrainKind[] {
  const games = brainMenuIds.map(id => brainMenu[id].kinds[Math.floor(rng() * brainMenu[id].kinds.length) % brainMenu[id].kinds.length]);
  return Array.from({ length: 4 }, (_, i) => games[(plays + i) % games.length]);
}
/** 📡 スキャン mode: all three scan kinds, plus one more. */
export function scanMix(plays: number, rng: () => number): BrainKind[] {
  const kinds = brainMenu.scan.kinds;
  const start = plays % 3;
  return [0, 1, 2, 3].map(i => i < 3 ? kinds[(start + i) % 3] : kinds[Math.floor(rng() * 3) % 3]);
}
