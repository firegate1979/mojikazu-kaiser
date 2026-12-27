import { describe, expect, it } from 'vitest';
import { availableRank, connectCar, createMission, digits, frame, kana, ranks, voiced, isBrain } from './curriculum';
import { newSave } from '../game/save';
import { followCheckpoint, samplePointerSegment, strokes, type Point } from './strokes';

describe('数のチャージ', () => {
  it('7を黄金5＋青2に分ける', () => {
    expect(frame(7)).toEqual([5, 2]);
    expect(frame(0)).toEqual([0, 0]);
    expect(frame(10)).toEqual([5, 5]);
  });
  it('初回は1〜4から始めて量から数字、数字から量、装填を4問に混ぜる', () => {
    const questions = createMission('numbers', newSave(), 0, () => .42);
    expect(questions.map(q => q.kind)).toEqual(['count', 'pods', 'load', 'count']);
    expect(questions[0].value).toBeLessThanOrEqual(4);
    for (const q of questions) {
      if (q.kind !== 'count' && q.kind !== 'pods') continue;
      expect(q.options).toContain(q.value);
      expect(new Set(q.options).size).toBe(3);
      expect(frame(q.value).reduce((sum, count) => sum + count)).toBe(q.value);
    }
  });
});

describe('もじカリキュラム', () => {
  it('清音と数字はすべて運筆レールを持ち、最初はランク1を出題する', () => {
    expect(new Set(ranks.flat())).toEqual(new Set([...kana, ...digits]));
    expect(Object.keys(strokes)).toHaveLength(57);
    for (const char of [...kana, ...digits]) expect(strokes[char].length).toBeGreaterThan(0);
    const profile = newSave();
    expect(createMission('trace', profile, 0).every(q => ranks[0].includes(String(q.value)))).toBe(true);
    profile.trace = Object.fromEntries(ranks[0].slice(0, 4).map(char => [char, 1]));
    expect(availableRank(profile.trace)).toBe(1);
  });
  it('名前を優先し、習熟済みの文字を4択に切り替える', () => {
    const profile = { ...newSave(), name: 'よし', read: { よ: 2, し: 2 } };
    const questions = createMission('read', profile, 0, () => .3);
    expect(['よ', 'し']).toContain(questions[0].value);
    expect(questions[0]).toMatchObject({ kind: 'read', support: false, options: expect.arrayContaining([questions[0].value]) });
    expect(questions[0]).toMatchObject({ options: { length: 4 } });
    expect(createMission('trace', profile, 0, () => .3)[0].value).toBe('よ');
    expect(voiced).toEqual(expect.arrayContaining(['が','ば','だ','び','ず']));
  });
  it('得意モードを変えてもパトロールは かず・もじ を残し、ひらめきを毎回1問まぜる', () => {
    for (const focus of ['patrol', 'numbers', 'read', 'trace'] as const) for (const plays of [0, 1, 2, 3]) {
      // Back in planning order: each patrol opens at a different one of the four.
      const asked = createMission('patrol', { ...newSave(), focus }, plays);
      const questions = [...asked.slice(4 - plays), ...asked.slice(0, 4 - plays)];
      expect(questions).toHaveLength(4);
      expect(questions.filter(q => ['count', 'pods', 'load'].includes(q.kind)).length).toBeGreaterThanOrEqual(1);
      expect(questions.filter(q => ['read', 'word', 'trace'].includes(q.kind)).length).toBeGreaterThanOrEqual(1);
      // One ひらめき in the last slot; the pen slot is now and then a ⭐ てんつなぎ (運筆, v6.8).
      expect(questions.filter((q, i) => isBrain(q) && !(i === 2 && q.kind === 'dots'))).toHaveLength(1);
      expect(isBrain(questions[3])).toBe(true);
    }
  });
  it('順番どおりに車両をつなぐ', () => {
    expect(connectCar('しんか', 0, 'か')).toBe(0);
    expect([... 'しんか'].reduce((index, char) => connectCar('しんか', index, char), 0)).toBe(3);
    expect(connectCar('がったい', 1, 'っ')).toBe(2);
  });
});

describe('なぞりレール', () => {
  const points: Point[] = [[20, 25], [39, 26], [55, 28], [66, 36]];
  it('許容幅の中だけ順番に進め、終点への飛び越しを防ぐ', () => {
    expect(followCheckpoint(points, 0, [20, 34])).toBe(1);
    expect(followCheckpoint(points, 0, [20, 37])).toBe(0);
    expect(followCheckpoint(points, 1, points[3])).toBe(1);
    let next = 1;
    for (let i = 1; i < points.length; i++) {
      for (const sample of samplePointerSegment(points[i - 1], points[i])) next = followCheckpoint(points, next, sample);
    }
    expect(next).toBe(points.length);
  });
});
