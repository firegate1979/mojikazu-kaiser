// 🔷 ひらめき: registry of the non-number, non-letter thinking games.
// Adding a game (v6.5: 📡 scan, ⚡ memory) means one entry here, one generator,
// one view in BrainMission.tsx and its lines in lines.ts; patrol mixing, mastery
// keys (`${kind}:${level}`), the home sub-menu and the voice pack follow from it.
import type { LevelMap, Lv } from './brainTypes';
import { createShape, type ShapeQuestion } from './shapes';
import { createPattern, type PatternQuestion } from './patterns';

export type BrainQuestion = ShapeQuestion | PatternQuestion;
export type BrainKind = BrainQuestion['kind'];

type Game = {
  icon: string;
  /** Hiragana/katakana label on the ひらめき menu, also read aloud. */
  label: string;
  className: 'blue' | 'purple' | 'gold' | '';
  create: (level: Lv, rng: () => number, avoid: ReadonlySet<string>) => BrainQuestion;
  /** What makes two questions of this game "the same" within one mission. */
  signature: (q: BrainQuestion) => string;
};
export const brainGames: Record<BrainKind, Game> = {
  shape: { icon: '🔷', label: 'かたち', className: 'blue', create: createShape,
    signature: q => q.kind === 'shape' ? q.target.replace(/[@~|].*$/, '') : '' },
  pattern: { icon: '🚄', label: 'パターン', className: 'purple', create: createPattern,
    signature: q => q.kind === 'pattern' ? q.rule : '' },
};
export const brainKinds = Object.keys(brainGames) as BrainKind[];
export const brainLabel = 'ひらめき';

export const isBrainKind = (kind: string): kind is BrainKind => kind in brainGames;
export const isBrain = (q: { kind: string }): q is BrainQuestion => isBrainKind(q.kind);
export const brainKey = (q: BrainQuestion) => `${q.kind}:${q.level}`;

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
/** The ひらめき game for a patrol slot: rotate through games, favouring the least practised. */
export function pickBrain(brain: LevelMap, plays: number, rng: () => number, exclude: readonly BrainKind[] = []): BrainKind {
  const pool = brainKinds.filter(kind => !exclude.includes(kind));
  const candidates = pool.length ? pool : brainKinds;
  const practice = (kind: BrainKind) => [1, 2, 3].reduce((sum, level) => sum + (brain[`${kind}:${level}`] ?? 0), 0);
  if (rng() < 0.3) return [...candidates].sort((a, b) => practice(a) - practice(b))[0];
  return candidates[plays % candidates.length];
}
