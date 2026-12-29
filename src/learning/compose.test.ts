import { expect, it } from 'vitest';
import { composeVoices, createCompose, isComposeAnswer, sameComposePair, type ComposePair } from './compose';
import type { Lv4 } from './brainTypes';

const rng = (seed: number) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 0x100000000);
const levels = [1, 2, 3, 4] as const;

it('keeps 1–4 deterministic, with one correct choice and correct totals even at RNG endpoints', () => {
  for (const level of levels) {
    for (let i = 0; i < 130; i++) {
      const rand = i < 128 ? rng(i * 62003) : () => i === 128 ? 0 : 1;
      const q = createCompose(level, rand);
      expect(q.level).toBe(level);
      expect(q.id).toBe(q.signature);
      expect(q.parts[0] + q.parts[1]).toBe(q.total);
      expect(q.total).toBeGreaterThanOrEqual(level === 1 ? 3 : level === 4 ? 6 : 5);
      expect(q.total).toBeLessThanOrEqual(level === 1 ? 4 : level === 4 ? 10 : 6);
      expect(new Set(q.choices.map(choice => typeof choice === 'number' ? choice : choice.join('+'))).size).toBe(3);
      expect(q.choices.filter(choice => isComposeAnswer(q, choice))).toHaveLength(1);
      if (q.level === 4) {
        expect(q.choices.flat().every(x => x > 0 && x <= 9)).toBe(true);
        expect(q.choices.some(pair => sameComposePair(pair, q.parts))).toBe(false);
        const alt = q.choices.find(pair => isComposeAnswer(q, pair))!;
        expect(alt[0] + alt[1]).toBe(q.total);
      } else if (q.level === 3) {
        expect(isComposeAnswer(q, q.parts[q.hidden])).toBe(true);
      }
    }
    expect(createCompose(level, rng(392407))).toEqual(createCompose(level, rng(392407)));
  }
});

it('never marks a choice with the right total as wrong, nor gives the answer away by its rank', () => {
  const ranks = [0, 0, 0];
  for (let i = 0; i < 4000; i++) {
    const q = createCompose(4, rng(i * 7919));
    if (q.level !== 4) throw new Error('level');
    const sum = ([a, b]: ComposePair) => a + b;
    for (const pair of q.choices) expect(isComposeAnswer(q, pair)).toBe(sum(pair) === q.total);
    expect(q.choices.filter(pair => sum(pair) === q.total)).toHaveLength(1);
    expect(q.choices.every(pair => !sameComposePair(pair, q.parts))).toBe(true);
    ranks[q.choices.map(sum).sort((a, b) => a - b).indexOf(q.total)]++;
  }
  for (const n of ranks) expect(n / 4000).toBeGreaterThan(.29);
});

it('does not manufacture new facts from the same set of cars, or from left/right alone', () => {
  const count = (level: Lv4, n: number) => {
    const seen = new Set<string>();
    for (let i = 0; i < n; i++) {
      const q = createCompose(level, () => 0, seen);
      expect(seen.has(q.id)).toBe(false);
      seen.add(q.id);
    }
    expect(seen.has(createCompose(level, rng(42), seen).id)).toBe(true);
    return seen;
  };
  expect(count(1, 3)).toEqual(new Set(['compose:1:3:1:2', 'compose:1:4:1:3', 'compose:1:4:2:2']));
  count(2, 5);
  count(3, 9);
  expect([...new Set([...count(4,19)].map(id=>Number(id.split(':')[2])))]).toEqual([6,7,8,9,10]);
  const draw = (second: number) => {
    const draws = [0, second];
    return createCompose(3, () => draws.shift() ?? 0);
  };
  const a = draw(0), b = draw(1);
  expect(a.id).toBe(b.id);
  expect(a.parts).toEqual([...b.parts].reverse());
  expect(a.level === 3 && b.level === 3 && a.hidden !== b.hidden).toBe(true);
});

it('ships a finite kana-only list for prompts and all assist feedback', () => {
  const voices = composeVoices();
  expect(new Set(voices).size).toBe(11);
  for (const voice of voices) expect(voice).not.toMatch(/\p{Script=Han}/u);
  for (const level of levels) expect(voices).toContain(createCompose(level, rng(83)).voice);
});
