import type { Base, Lv4 } from './brainTypes';

export type ComposePair = readonly [number, number];
type NumericChoices = readonly [number, number, number];
type PairChoices = readonly [ComposePair, ComposePair, ComposePair];
type Common = Base & {
  kind: 'compose';
  /** Stable math signature. Display colors, left/right and answer order do not affect it. */
  id: string;
  signature: string;
  total: number;
  parts: ComposePair;
  /** Cosmetic palette only, chosen independently of the exercise. */
  visual: 0 | 1 | 2;
};
export type ComposeQuestion =
  | Common & { level: 1 | 2; choices: NumericChoices }
  | Common & { level: 3; hidden: 0 | 1; choices: NumericChoices }
  | Common & { level: 4; choices: PairChoices };

const instruction = {
  1: 'しゃりょうは ぜんぶで いくつ？',
  2: 'ひかる コアは ぜんぶで いくつ？',
  3: 'しゃこに かくれた コアは いくつ？',
  4: 'おなじ かずを、べつの わけかたに しよう！',
} as const;
const hint = {
  1: 'いろごとに かぞえよう！',
  2: 'ふたつの まとまりを たして みよう！',
  3: 'あいている ところを かぞえよう！',
  4: 'ぜんぶの かずは おなじ。わけかただけ かえよう！',
} as const;
export const composeCopy = {
  hint,
  retry: 'もう いちど かぞえて みよう！',
  success: 'ぴったり！',
  garage: 'しゃこが ひらいた！',
} as const;

export function composeVoices(): readonly string[] {
  return [...Object.values(instruction), ...Object.values(hint),
    composeCopy.retry, composeCopy.success, composeCopy.garage];
}

function take(n: number, rng: () => number) {
  const r = rng();
  return Number.isFinite(r) ? Math.min(n - 1, Math.max(0, Math.floor(r * n))) : 0;
}
function shuffle3<T>(input: readonly [T, T, T], rng: () => number): [T, T, T] {
  const copy: [T, T, T] = [...input];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = take(i + 1, rng);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export function sameComposePair(a: ComposePair, b: ComposePair): boolean {
  return a[0] === b[0] && a[1] === b[1] || a[0] === b[1] && a[1] === b[0];
}
function partitions(total: number): ComposePair[] {
  return Array.from({ length: Math.floor(total / 2) }, (_, i) => [i + 1, total - i - 1]);
}
function invert(pair: ComposePair): ComposePair {
  return [pair[1], pair[0]];
}
function sign(level: Lv4, total: number, pair: ComposePair) {
  return 'compose:' + [level, total, pair[0], pair[1]].join(':');
}

export function createCompose(level: Lv4, rng: () => number, avoid?: ReadonlySet<string>, legacy = false): ComposeQuestion {
  const totals = level === 1 ? [3, 4] : level === 4 && !legacy ? [6, 7, 8, 9, 10] : [5, 6];
  const candidates = totals.flatMap(total => partitions(total)
    .flatMap(pair => level === 3 && pair[0] !== pair[1] ? [pair, invert(pair)] : [pair])
    .map(pair => ({ pair, total, id: sign(level, total, pair) })));
  // No extra fake signatures when there are only 3 facts at Lv1. Once the
  // practice pool is exhausted a fact may repeat with different cosmetics.
  const fresh = candidates.filter(candidate => !avoid?.has(candidate.id));
  const pool = fresh.length ? fresh : candidates;
  const { pair, total, id } = pool[take(pool.length, rng)];
  const flip = take(2, rng) === 1;
  const parts = flip ? invert(pair) : pair;
  const visual = take(3, rng) as Common['visual'];
  const prompt = instruction[level];
  const common: Common = { kind: 'compose', id, signature: id, total, parts, visual, prompt, voice: prompt };

  if (level === 3) {
    // In the signed pair the first count is known and the second one is
    // hidden. Which side is drawn inside the garage is cosmetic.
    const hidden = flip ? 0 : 1;
    const answer = pair[1];
    return { ...common, level, hidden, choices: shuffle3([answer, answer === 1 ? 3 : answer - 1, answer + 1], rng) };
  }
  if (level === 4) {
    const other = partitions(total).filter(option => !sameComposePair(option, pair));
    const alternate = other[take(other.length, rng)];
    // Every distractor has a different total. The shown pair (either way
    // round) also adds up, so it must never be offered as a "wrong" answer.
    // The answer's rank among the three totals varies: no middle giveaway.
    const wrong = (shift: number): ComposePair => {
      const pairs = partitions(total + shift).filter(option => option[1] <= (legacy ? 5 : 9));
      const option = pairs[take(pairs.length, rng)];
      return take(2, rng) ? invert(option) : option;
    };
    const [a, b] = ([[-2, -1], [-1, 1], [1, 2]] as const)[take(3, rng)];
    return { ...common, level, choices: shuffle3([take(2, rng) ? invert(alternate) : alternate, wrong(a), wrong(b)], rng) };
  }
  return { ...common, level, choices: shuffle3([total, total - 1, total + 1], rng) };
}

export function isComposeAnswer(question: ComposeQuestion, option: ComposePair | number): boolean {
  return question.level === 4
    ? typeof option !== 'number' && option[0] + option[1] === question.total
    : typeof option === 'number' && option === (question.level === 3 ? question.parts[question.hidden] : question.total);
}
