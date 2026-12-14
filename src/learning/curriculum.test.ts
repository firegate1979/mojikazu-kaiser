// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createMission, isBrain, type Question } from './curriculum';
import { brainKinds, brainMaxLevel, pickBrain } from './brain';
import { chiral, createShape, parsePart, recipes, shapeDefs, symmetric } from './shapes';
import { colorIds, createPattern, parseCar } from './patterns';
import { newSave, readSave } from '../game/save';
import { voiceIds } from '../audio/voice';
import { answerEnergy } from './fullCharge';

// Small deterministic generator so every branch is reached reproducibly.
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

describe('🔷 かたち合体', () => {
  it('has a single correct part among three distinct options at every level', () => {
    for (const level of levels) for (let seed = 0; seed < 300; seed++) {
      const q = createShape(level, seeded(seed));
      expect(q.options).toHaveLength(3);
      expect(new Set(q.options).size).toBe(3);
      expect(q.options.filter(option => option === q.value)).toHaveLength(1);
      for (const key of [...q.options, q.target, ...(q.pieces ?? [])]) expect(() => parsePart(key)).not.toThrow();
      expect(voiceIds(q.voice), q.voice).toBeTruthy();
      expect(voiceIds(q.hint), q.hint).toBeTruthy();
      expect(voiceIds(q.win)).toBeTruthy();
      const target = parsePart(q.target), value = parsePart(q.value);
      if (q.task === 'silhouette') {
        expect(level).toBe(1);
        expect(q.value).toBe(q.target);
        // Never a square against a diamond (it is just a turned square).
        const shapes = q.options.map(o => parsePart(o).shape);
        expect(shapes.includes('sq') && shapes.includes('diamond')).toBe(false);
      }
      if (q.task === 'compose') {
        expect(level).toBe(2);
        const recipe = recipes.find(r => r.pieces.join() === q.pieces!.join())!;
        expect(recipe.value).toBe(q.value);
        for (const option of q.options) if (option !== q.value) expect(recipe.wrong as readonly string[]).toContain(option);
      }
      if (q.task === 'rotate') {
        expect(level).toBe(3);
        expect(chiral).toContain(target.shape);
        expect([90, 180]).toContain(target.turn);
        expect(value).toMatchObject({ shape: target.shape, mirror: false, turn: 0 });
        // The flipped copy of the same part is offered and is wrong: it cannot be turned to fit.
        expect(q.options).toContain(`${target.shape}~m`);
      }
      if (q.task === 'mirror') {
        expect(level).toBe(3);
        expect(symmetric).toContain(target.shape);
        expect(target.half).toBe('L');
        expect(value).toMatchObject({ shape: target.shape, half: 'R' });
      }
    }
  });
  it('every shape has a drawable path', () => {
    for (const def of Object.values(shapeDefs)) expect(def.d).toMatch(/^M[\d .A-Z-]+Z/);
  });
});

describe('🚄 れんけつパターン', () => {
  it('has exactly one answer implied by the repeating unit, three distinct options and never red-vs-green', () => {
    for (const level of levels) for (let seed = 0; seed < 300; seed++) {
      const q = createPattern(level, seeded(seed));
      expect(q.options).toHaveLength(3);
      expect(new Set(q.options).size).toBe(3);
      expect(q.options).toContain(q.value);
      const slot = q.sequence.indexOf(null);
      expect(q.sequence.filter(car => car === null)).toHaveLength(1);
      // Every visible car repeats with the unit, and the unit fills the slot with the answer.
      const unit = Array.from({ length: q.unit }, (_, i) => q.sequence.find((car, k) => k % q.unit === i && car !== null));
      q.sequence.forEach((car, k) => { if (car !== null) expect(car).toBe(unit[k % q.unit]); });
      expect(unit[slot % q.unit]).toBe(q.value);
      // The full unit is visible at least once before the slot, so the rule can be seen.
      expect(slot).toBeGreaterThanOrEqual(q.unit);
      for (const option of q.options) if (option !== q.value) expect(unit[slot % q.unit]).not.toBe(option);
      for (const car of [...q.options, ...q.sequence.filter((c): c is string => c !== null)]) {
        const parsed = parseCar(car);
        // Colour is backed by a mark (or an arrow), never colour alone.
        expect(parsed.mark || parsed.turn !== undefined).toBeTruthy();
        expect(parsed.color).not.toBe('green');
      }
      expect({ 1: ['AB'], 2: ['AAB', 'ABB', 'ABC', 'hole'], 3: ['size', 'turn'] }[level]).toContain(q.rule);
      expect(q.voice).toBe(slot === q.sequence.length - 1 ? 'つぎに つながる しゃりょうは どれ？' : 'あいている ところに はいるのは どれ？');
      for (const line of [q.voice, q.hint, q.win]) expect(voiceIds(line), line).toBeTruthy();
    }
    expect(colorIds).not.toContain('green');
  });
});

describe('ひらめき in missions', () => {
  const brainOf = (qs: Question[]) => qs.filter(isBrain);
  it('mixes one ひらめき into every patrol and a boss scan as the fifth question', () => {
    const save = newSave();
    for (let plays = 0; plays < 12; plays++) for (let line = 0; line < 4; line++) {
      const rng = seeded(plays * 7 + line);
      const patrol = createMission('patrol', save, plays, rng, line);
      expect(brainOf(patrol)).toHaveLength(1);
      expect(patrol.filter(q => ['count', 'pods', 'load', 'complement', 'teens'].includes(q.kind)).length).toBeGreaterThanOrEqual(1);
      expect(patrol.filter(q => ['read', 'word', 'trace'].includes(q.kind)).length).toBeGreaterThanOrEqual(1);
      const boss = createMission('patrol', save, plays, rng, line, true);
      expect(boss).toHaveLength(5);
      const [spark, scan] = brainOf(boss);
      expect(scan).toBe(boss[4]);
      expect(scan.kind).not.toBe(spark.kind);
      expect(scan.voice).toMatch(/^ボス かいせき！ /);
      expect(voiceIds(scan.voice)).toBeTruthy();
    }
    // Over a run of patrols both games come up.
    const kinds = new Set(Array.from({ length: 6 }, (_, plays) => brainOf(createMission('patrol', save, plays, seeded(plays)))[0].kind));
    expect(kinds).toEqual(new Set(brainKinds));
  });
  it('ひらめき modes give four distinct questions of the chosen games', () => {
    const save = newSave();
    for (let plays = 0; plays < 6; plays++) {
      const mix = createMission('brain', save, plays, seeded(plays));
      expect(mix.every(isBrain)).toBe(true);
      expect(new Set(mix.map(q => q.kind))).toEqual(new Set(brainKinds));
      for (const kind of brainKinds) {
        const only = createMission(kind, save, plays, seeded(plays + 50), 1);
        expect(only).toHaveLength(4);
        expect(only.every(q => q.kind === kind)).toBe(true);
        expect(new Set(only.filter(isBrain).map(q => JSON.stringify([q.kind === 'shape' ? q.target : q.sequence, q.options]))).size).toBe(4);
      }
    }
  });
  it('unlocks levels by route and by mastery of the level below', () => {
    expect(brainMaxLevel('shape', {}, 0)).toBe(1);
    expect(brainMaxLevel('shape', { 'shape:1': 2 }, 0)).toBe(2);
    expect(brainMaxLevel('shape', {}, 1)).toBe(2);
    expect(brainMaxLevel('shape', { 'shape:2': 2 }, 1)).toBe(3);
    expect(brainMaxLevel('pattern', { 'shape:2': 2 }, 1)).toBe(2);
    expect(brainMaxLevel('pattern', {}, 3)).toBe(3);
    const first = createMission('shape', newSave(), 0, seeded(1), 0);
    expect(first.every(q => isBrain(q) && q.level === 1)).toBe(true);
    const later = createMission('shape', { ...newSave(), brain: { 'shape:1': 2, 'shape:2': 2 } }, 5, seeded(3), 0);
    expect(later.some(q => isBrain(q) && q.level === 3)).toBe(true);
  });
  it('rotates games and favours the less practised one', () => {
    expect(pickBrain({}, 0, () => 0.9)).toBe(brainKinds[0]);
    expect(pickBrain({}, 1, () => 0.9)).toBe(brainKinds[1]);
    expect(pickBrain({ 'shape:1': 2, 'shape:2': 2 }, 0, () => 0.1)).toBe('pattern');
    expect(pickBrain({}, 0, () => 0.9, ['shape'])).toBe('pattern');
  });
  it('a first-try ひらめき answer is a full charge', () => {
    const q = createShape(1, seeded(4));
    expect(answerEnergy(q, true, 9000)).toBe(4);
    expect(answerEnergy(q, false, 100)).toBe(1);
  });
  it('old saves load with an empty ひらめき map', () => {
    const { brain, ...legacy } = newSave();
    expect(brain).toEqual({});
    const loaded = readSave({ getItem: key => key === 'mojikazu-kaiser:4' ? JSON.stringify(legacy) : null });
    expect(loaded.brain).toEqual({});
    const kept = readSave({ getItem: key => key === 'mojikazu-kaiser:4' ? JSON.stringify({ ...legacy, brain: { 'shape:1': 2 } }) : null });
    expect(kept.brain).toEqual({ 'shape:1': 2 });
  });
});
