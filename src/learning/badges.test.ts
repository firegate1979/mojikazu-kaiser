// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { badgeOf, badgeText } from './badges';
import { createMission, kana, picture, vocabulary, voiced, type Question } from './curriculum';
import { compareAxes, compareBadge, createCompare, createOdd, createOrder } from './scan';
import { createShape, shapeBadge } from './shapes';
import { createPattern, patternBadge } from './patterns';
import { createMemory, memoryBadge } from './memory';
import { createMaze } from './maze';
import { newSave } from '../game/save';

function seeded(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
const levels = [1, 2, 3] as const;
/** Visible kana of a badge, numbers and spaces aside. */
const letters = (text: string) => [...text.replace(/[\s\d→？]/g, '')].length;

describe('v6.6 お題バッジ', () => {
  it('every sub-task of every game has a non-empty pictogram badge of a few kana', () => {
    const seen = new Map<string, string>();
    const check = (key: string, q: Question) => {
      const b = badgeOf(q);
      expect(b.icon, key).toMatch(/\S/);
      expect(b.text || b.n !== undefined, key).toBeTruthy();
      expect(letters(b.text), `${key}: ${b.text}`).toBeLessThanOrEqual(9);
      seen.set(key, badgeText(b));
    };
    for (const level of levels) for (let seed = 0; seed < 200; seed++) {
      const r = seeded(seed * 3 + level);
      const shape = createShape(level, r); check(`shape:${shape.task}`, shape);
      const pattern = createPattern(level, r); check(`pattern:${pattern.voice}`, pattern);
      const compare = createCompare(level, r); check(`compare:${compare.axis}`, compare);
      const order = createOrder(level, r); check(`order:${order.from}`, order);
      const odd = createOdd(level, r); check(`odd:${odd.task}`, odd);
      const memory = createMemory(level, r, new Set(seed % 2 ? ['heard'] : ['place'])); check(`memory:${memory.task}`, memory);
      check(`maze:${level}`, createMaze(level, r));
    }
    const save = newSave();
    for (let plays = 0; plays < 12; plays++) for (let line = 0; line < 4; line++)
      for (const mode of ['numbers', 'letters', 'patrol'] as const)
        for (const q of createMission(mode, save, plays, seeded(plays + line), line)) if (!('badge' in q)) check(q.kind, q);
    for (const key of ['shape:silhouette', 'shape:compose', 'shape:rotate', 'shape:mirror', 'compare:long', 'compare:short', 'compare:tall',
      'compare:big', 'compare:small', 'compare:heavy', 'order:front', 'order:top', 'order:next', 'order:right', 'odd:color', 'odd:category',
      'odd:turn', 'memory:place', 'memory:heard', 'memory:order', 'maze:1', 'maze:3', 'count', 'pods', 'load', 'complement', 'teens', 'read', 'word', 'trace'])
      expect(seen.has(key), key).toBe(true);
  });
  it('ながい / みじかい and おおきい / ちいさい never look alike: different text, icon and mini picture', () => {
    for (const [a, b] of [['long', 'short'], ['big', 'small']] as const) {
      expect(compareBadge[a].text).not.toBe(compareBadge[b].text);
      expect(compareBadge[a].icon).not.toBe(compareBadge[b].icon);
      expect(compareBadge[a].bar).toBe(a);
      expect(compareBadge[b].bar).toBe(b);
    }
    // All six comparisons and the four shape tasks are told apart on screen.
    expect(new Set(Object.values(compareBadge).map(badgeText)).size).toBe(6);
    expect(new Set(Object.values(shapeBadge).map(badgeText)).size).toBe(4);
    expect(new Set(Object.values(memoryBadge).map(badgeText)).size).toBe(3);
    expect(badgeText(patternBadge.next)).not.toBe(badgeText(patternBadge.hole));
    for (const level of levels) for (const axis of compareAxes[level]) expect(compareBadge[axis]).toBeTruthy();
  });
  it('なんばんめ shows the number and the counting direction: 🚄 まえから N, ⬇️ うえから N', () => {
    for (let seed = 0; seed < 200; seed++) {
      const q = createOrder(2, seeded(seed));
      if (q.from === 'front') expect(q.badge).toEqual({ icon: '🚄', text: 'まえから', n: q.nth });
      if (q.from === 'top') expect(q.badge).toEqual({ icon: '⬇️', text: 'うえから', n: q.nth });
    }
  });
  it('teens asks for the total and pods shows the number', () => {
    const save = newSave();
    const qs = Array.from({ length: 8 }, (_, plays) => createMission('numbers', save, plays, seeded(plays), 3)).flat();
    const teens = qs.find(q => q.kind === 'teens')!;
    expect(badgeText(badgeOf(teens))).toBe('🧮 ぜんぶで いくつ？');
    const complement = qs.find(q => q.kind === 'complement')!;
    expect(badgeText(badgeOf(complement))).toBe('🔟 あと いくつで 10？');
    const pods = Array.from({ length: 8 }, (_, plays) => createMission('numbers', save, plays, seeded(plays), 1)).flat().find(q => q.kind === 'pods')!;
    expect(badgeOf(pods)).toMatchObject({ icon: '🔢', n: pods.value, tail: 'は どれ？' });
  });
});

describe('v6.7 picture dictionary', () => {
  it('ことば words are concrete, each with its own picture, and every length has words', () => {
    const icons = vocabulary.map(([, icon]) => icon);
    expect(new Set(icons).size).toBe(icons.length);
    expect(new Set(vocabulary.map(([word]) => word)).size).toBe(vocabulary.length);
    for (const removed of ['がったい', 'ぷらずま', 'ひかり', 'びーむ', 'だっしゅ', 'かぜ', 'しんか'])
      expect(vocabulary.map(([word]) => word)).not.toContain(removed);
    for (const length of [2, 3, 4]) expect(vocabulary.filter(([word]) => word.length === length).length).toBeGreaterThanOrEqual(5);
  });
  it('よむ pictures are all different and start with their letter', () => {
    const chars = [...kana, ...voiced];
    const icons = chars.map(char => picture(char)[0]);
    expect(new Set(icons).size).toBe(icons.length);
    for (const char of chars) {
      const [, clue] = picture(char);
      // No word starts with ん or を: "ぱんの ん" and "ふうせんを もつ".
      if (char === 'ん') expect(clue).toBe('ぱん');
      else if (char === 'を') expect(clue).toContain('を');
      else expect(clue.startsWith(char), `${char}: ${clue}`).toBe(true);
    }
  });
});
