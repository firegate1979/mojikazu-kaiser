// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createMission, isBrain, type Question } from './curriculum';
import { brainKinds, brainMaxLevel, brainMenu, brainMenuIds, brainVoices, menuOf, patrolCycle, pickBrain, type BrainKind } from './brain';
import { compareAxes, createCompare, createOdd, createOrder, familyOf, misleadingEnds } from './scan';
import { createMemory, memoryTap } from './memory';
import { recordBrain } from '../game/save';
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

describe('📡 くらべる', () => {
  it('has one clear answer among distinct items, the right picture and recorded lines at every level', () => {
    const axes = new Set<string>();
    for (const level of levels) for (let seed = 0; seed < 400; seed++) {
      const q = createCompare(level, seeded(seed));
      axes.add(`${level}:${q.axis}`);
      expect(compareAxes[level]).toContain(q.axis);
      expect(q.options).toEqual(q.sizes.map((_, i) => String(i)));
      expect(q.options).toContain(q.value);
      expect(q.options).toHaveLength(q.subject === 'seesaw' ? 2 : 3);
      // The answer is the one and only extreme.
      const extreme = ['long', 'tall', 'big', 'heavy'].includes(q.axis) ? Math.max(...q.sizes) : Math.min(...q.sizes);
      expect(q.sizes.filter(size => size === extreme)).toHaveLength(1);
      expect(q.sizes[Number(q.value)]).toBe(extreme);
      expect(new Set(q.sizes).size).toBe(q.sizes.length);
      expect({ long: 'train', short: 'train', tall: 'tower', big: 'kaiju', small: 'kaiju', heavy: 'seesaw' }[q.axis]).toBe(q.subject);
      if (q.subject === 'seesaw') expect(new Set(q.icons).size).toBe(2);
      if (q.subject === 'kaiju') expect(new Set(q.icons).size).toBe(1);
      if (level === 1) {
        // Lv1: lined up, and the answer is clearly apart (two cars / floors, or a third bigger).
        expect(q.offsets.every(o => o === 0)).toBe(true);
        const rest = q.sizes.filter((_, i) => String(i) !== q.value);
        if (q.subject !== 'kaiju') expect(extreme - Math.max(...rest)).toBeGreaterThanOrEqual(2);
        else expect(extreme - Math.max(...rest)).toBeGreaterThanOrEqual(30);
      }
      if (level === 3) {
        expect(q.subject).toBe('train');
        expect(q.offsets.some(o => o > 0)).toBe(true);
        expect(misleadingEnds(q.sizes, q.offsets, q.axis)).toBe(true);
        expect(q.hint).toBe('おしい！ はしを そろえて くらべよう！');
      } else expect(q.offsets.every(o => o === 0)).toBe(true);
      if (q.axis === 'heavy') expect(q.hint).toBe('おしい！ したに さがった ほうが おもいよ！');
      expect(q.win).toBe('スキャン かんりょう！');
      for (const line of [q.voice, q.hint, q.win]) expect(voiceIds(line), line).toBeTruthy();
    }
    expect(axes).toEqual(new Set(['1:long', '1:tall', '1:big', '2:short', '2:small', '2:heavy', '3:long', '3:short']));
  });
});

describe('📡 なんばんめ', () => {
  it('counts from the ▶ nose or the top, finds the one next to Kaiser, and keeps みぎ for Lv3', () => {
    const froms = new Set<string>();
    for (const level of levels) for (let seed = 0; seed < 400; seed++) {
      const q = createOrder(level, seeded(seed));
      froms.add(`${level}:${q.from}`);
      expect(q.options).toContain(q.value);
      expect(new Set(q.items).size).toBe(q.items.length);
      expect(q.options.every(o => q.items[Number(o)] !== 'kaiser')).toBe(true);
      if (q.from === 'right') expect(level).toBe(3);
      if (level < 3) expect(q.from).not.toBe('right');
      if (q.from === 'front' || q.from === 'top') {
        expect(q.items).toHaveLength(level === 1 ? 3 : 4);
        expect(q.nth).toBeGreaterThanOrEqual(1);
        expect(q.nth).toBeLessThanOrEqual(q.items.length);
        expect(q.count.map(String).sort()).toEqual(q.options);
        expect(q.value).toBe(String(q.count[q.nth - 1]));
        // まえ is the nose: the first car counted is the locomotive.
        if (q.from === 'front') expect(q.count[0]).toBe(q.facing === 'right' ? q.items.length - 1 : 0);
        else expect(q.count).toEqual(q.options.map(Number));
        if (level === 1) expect(q.facing).toBe('right');
        const word = q.from === 'front' ? 'まえ' : 'うえ';
        expect(q.voice).toBe(`${word}から ${q.nth}ばんめは どれ？`);
        // The answer call counts up to it: いち、に！ 2ばんめ！
        expect(q.win).toMatch(new RegExp(`^いち.*！ ${q.nth}ばんめ！ スキャン かんりょう！$`));
        expect(q.hint).toContain(`${word}から かぞえよう！`);
      } else {
        const kaiser = q.items.indexOf('kaiser');
        expect(kaiser).toBeGreaterThanOrEqual(0);
        const touching = q.options.filter(o => Math.abs(Number(o) - kaiser) === 1);
        if (q.from === 'next') {
          expect([0, q.items.length - 1]).toContain(kaiser);
          expect(touching).toEqual([q.value]);
          expect(q.voice).toBe('カイザーの となりは どれ？');
        } else {
          // One immediately adjacent car to the right, even with several farther away.
          expect(touching.filter(o => Number(o) > kaiser)).toEqual([q.value]);
          expect(q.badge.text).toBe('みぎどなり');
          expect(q.voice).toBe('カイザーの となりは どれ？ カイザーの みぎに いるのは どれ？');
          expect(q.hint).toBe('おしい！ あかい てが ある ほうが みぎだよ！');
        }
      }
      for (const line of [q.voice, q.hint, q.win]) expect(voiceIds(line), line).toBeTruthy();
    }
    expect(froms).toEqual(new Set(['1:front', '1:top', '1:next', '2:front', '2:top', '2:next', '3:right', '3:front', '3:top']));
  });
});

describe('📡 なかまはずれ', () => {
  it('has exactly one odd card: colour with its own mark, another family, or another direction', () => {
    for (const level of levels) for (let seed = 0; seed < 400; seed++) {
      const q = createOdd(level, seeded(seed));
      expect(q.items).toHaveLength(4);
      expect(q.options).toEqual(['0', '1', '2', '3']);
      const odd = q.items[Number(q.value)];
      const rest = q.items.filter((_, i) => String(i) !== q.value);
      expect(q.task).toBe({ 1: 'color', 2: 'category', 3: 'turn' }[level]);
      if (q.task === 'category') {
        expect(new Set(rest).size).toBe(3);
        const family = familyOf(rest[0].slice(6));
        expect(rest.every(item => familyOf(item.slice(6)) === family)).toBe(true);
        expect(familyOf(odd.slice(6))).not.toBe(family);
      } else {
        expect(new Set(rest).size).toBe(1);
        expect(odd).not.toBe(rest[0]);
      }
      if (q.task === 'color') {
        // Never colour alone and never red against green: the colours come with their own marks.
        expect(odd).toMatch(/^tile:(red|blue|yellow|purple)$/);
        expect(rest[0]).toMatch(/^tile:(red|blue|yellow|purple)$/);
        expect(parseCar(odd.slice(5)).mark).not.toBe(parseCar(rest[0].slice(5)).mark);
      }
      if (q.task === 'turn') expect(odd).toMatch(/^arrow:(0|90|180|270)$/);
      for (const line of [q.voice, q.hint, q.win]) expect(voiceIds(line), line).toBeTruthy();
    }
  });
});

describe('⚡ ひかりメモリー', () => {
  it('flashes 2 of 4, then 3 of 9 or says two colours, then 3 in order', () => {
    const tasks = new Set<string>();
    for (const level of levels) for (let seed = 0; seed < 300; seed++) {
      const q = createMemory(level, seeded(seed));
      tasks.add(`${level}:${q.task}`);
      expect(new Set(q.lit).size).toBe(q.lit.length);
      expect(q.lit.every(panel => panel >= 0 && panel < q.grid)).toBe(true);
      expect(q.options).toHaveLength(q.grid);
      expect(q.value).toBe(q.lit.join());
      if (level === 1) expect(q).toMatchObject({ task: 'place', grid: 4, flashMs: 1500, ordered: false });
      if (level === 1) expect(q.lit).toHaveLength(2);
      if (q.task === 'place' && level === 2) expect(q).toMatchObject({ grid: 9, flashMs: 1800, ordered: false });
      if (q.task === 'place' && level === 2) expect(q.lit).toHaveLength(3);
      if (q.task === 'heard') {
        expect(q).toMatchObject({ level: 2, grid: 4, flashMs: 0, ordered: false });
        expect(new Set(q.colors)).toEqual(new Set(colorIds));
        const names = q.lit.map(panel => ({ red: 'あか', blue: 'あお', yellow: 'きいろ', purple: 'むらさき' })[q.colors![panel]]);
        expect(q.voice).toBe(`${names[0]}と ${names[1]}を おしてね！`);
        expect(q.hint).toBe(`おしい！ もういちど いうよ！ ${q.voice}`);
      }
      if (level === 3) expect(q).toMatchObject({ task: 'order', grid: 9, flashMs: 700, ordered: true });
      if (level === 3) expect(q.lit).toHaveLength(3);
      if (q.task !== 'heard') {
        expect(q.voice).toBe('よく みててね！');
        expect(q.go).toBe(q.ordered ? 'ひかった じゅんばんに おしてね！' : 'ひかった ところを おしてね！');
        expect(q.hint).toBe('おしい！ もういちど ひかるよ！');
      }
      expect(q.win).toBe('バリア かいじょ！');
      for (const line of brainVoices(q)) expect(voiceIds(line), line).toBeTruthy();
    }
    expect(tasks).toEqual(new Set(['1:place', '2:place', '2:heard', '3:order']));
  });
  it('accepts lit panels in any order, or only in the flashed order for じゅんばん', () => {
    const place = { ...createMemory(1, seeded(2)), lit: [1, 3] };
    expect(memoryTap(place, [], 3)).toBe(true);
    expect(memoryTap(place, [3], 1)).toBe(true);
    expect(memoryTap(place, [3], 3)).toBe(false);
    expect(memoryTap(place, [], 0)).toBe(false);
    const order = { ...createMemory(3, seeded(2)), lit: [6, 1, 5] };
    expect(memoryTap(order, [], 1)).toBe(false);
    expect(memoryTap(order, [], 6)).toBe(true);
    expect(memoryTap(order, [6], 1)).toBe(true);
    expect(memoryTap(order, [6, 1], 5)).toBe(true);
  });
  it('is a full charge only when solved first try without 🔊 showing it again', () => {
    const q = createMemory(1, seeded(5));
    expect(answerEnergy(q, true, 9000, 0)).toBe(4);
    expect(answerEnergy(q, true, 900, 1)).toBe(2);
    expect(answerEnergy(q, false, 900, 0)).toBe(1);
  });
});

// A patrol opens at a different one of its four stations each time (the boss
// scan stays fifth). Put them back in planning order.
const planned = <T,>(qs: T[], plays: number) => {
  const n = 4 - plays % 4;
  return [...qs.slice(n, 4), ...qs.slice(0, n), ...qs.slice(4)];
};
describe('ひらめき in missions', () => {
  const brainOf = (qs: Question[]) => qs.filter(isBrain);
  const scanKinds = brainMenu.scan.kinds as string[];
  it('mixes one ひらめき into every patrol and a boss scan as the fifth question', () => {
    const save = newSave();
    let pens = 0;
    for (let plays = 0; plays < 18; plays++) for (let line = 0; line < 4; line++) {
      const rng = seeded(plays * 7 + line);
      const patrol = planned(createMission('patrol', save, plays, rng, line), plays);
      // The pen slot is sometimes a ⭐ てんつなぎ (運筆) — never when the ひらめき is ⭐ already.
      const pen = patrol.findIndex((q, i) => i < 3 && q.kind === 'dots');
      if (pen >= 0) { pens++; expect(plays % 4).toBe(2); expect(patrol[3].kind).not.toBe('dots'); }
      expect(brainOf(patrol).filter(q => q !== patrol[pen])).toHaveLength(1);
      for (const q of patrol) if (q.kind === 'dots' || q.kind === 'tangram') expect(q.level).toBeLessThanOrEqual(2);
      expect(patrol.filter(q => ['count', 'pods', 'load', 'complement', 'teens'].includes(q.kind)).length).toBeGreaterThanOrEqual(1);
      expect(patrol.filter(q => ['read', 'word', 'trace'].includes(q.kind)).length).toBeGreaterThanOrEqual(1);
      const boss = planned(createMission('patrol', save, plays, rng, line, true), plays);
      expect(boss).toHaveLength(5);
      const [spark, scan] = brainOf(boss).filter((q, i) => !(q.kind === 'dots' && boss.indexOf(q) === 2) || i < 0);
      expect(scan).toBe(boss[4]);
      expect(scan.kind).not.toBe(spark.kind);
      expect(scan.voice).toMatch(/^ボス かいせき！ /);
      expect(voiceIds(scan.voice)).toBeTruthy();
    }
    expect(pens).toBeGreaterThan(3);
  });
  it('えきで れんしゅうの1問目も、かず・もじ・ひらめきが順番に出る', () => {
    const first = Array.from({ length: 8 }, (_, plays) => createMission('patrol', newSave(), plays, seeded(plays))[0].kind);
    expect(new Set(first).size).toBeGreaterThanOrEqual(4);
    first.forEach((kind, i) => expect(kind).not.toBe(first[i - 1]));
  });
  it('rotates all nine games through patrols, with the slow メモリー, めいろ, てんつなぎ and タングラム at a moderate share', () => {
    const save = newSave();
    const kinds = Array.from({ length: patrolCycle.length }, (_, plays) => planned(createMission('patrol', save, plays, () => 0.9), plays)[3].kind);
    expect(kinds).toEqual(patrolCycle);
    expect(new Set(kinds)).toEqual(new Set(brainKinds));
    const many = Array.from({ length: 240 }, (_, plays) => planned(createMission('patrol', save, plays, seeded(plays)), plays)[3].kind);
    const share = (pick: (kind: string) => boolean) => many.filter(pick).length / many.length;
    expect(share(kind => kind === 'memory')).toBeGreaterThan(0.08);
    expect(share(kind => kind === 'memory')).toBeLessThan(0.25);
    for (const slow of ['maze', 'dots', 'tangram']) {
      expect(share(kind => kind === slow), slow).toBeGreaterThan(0.03);
      expect(share(kind => kind === slow), slow).toBeLessThan(0.15);
    }
    expect(share(kind => ['memory', 'maze', 'dots', 'tangram'].includes(kind))).toBeLessThan(0.42);
    expect(share(kind => scanKinds.includes(kind))).toBeGreaterThan(0.2);
    expect(share(kind => kind === 'shape')).toBeGreaterThan(0.09);
    expect(share(kind => kind === 'pattern')).toBeGreaterThan(0.09);
  });
  it('ひらめき中心 patrols are かず, もじ and two different ひらめき games on every line', () => {
    const save = { ...newSave(), focus: 'brain' as const };
    for (let plays = 0; plays < 18; plays++) for (let line = 0; line < 4; line++) {
      const patrol = createMission('patrol', save, plays, seeded(plays * 3 + line), line);
      expect(patrol).toHaveLength(4);
      const sparks = brainOf(patrol);
      expect(sparks).toHaveLength(2);
      expect(sparks[0].kind).not.toBe(sparks[1].kind);
      expect(patrol.filter(q => ['count', 'pods', 'load', 'complement', 'teens'].includes(q.kind))).toHaveLength(1);
      expect(patrol.filter(q => ['read', 'word', 'trace'].includes(q.kind))).toHaveLength(1);
      const boss = createMission('patrol', save, plays, seeded(plays), line, true);
      expect(brainOf(boss)).toHaveLength(3);
      expect(new Set(brainOf(boss).map(q => q.kind)).size).toBe(3);
    }
  });
  it('ひらめき おまかせ plays four different menu games and every game comes round; 📡 スキャン mixes its three; single games stay single', () => {
    const save = newSave();
    const menus = new Set<string>();
    for (let plays = 0; plays < 10; plays++) {
      const mix = createMission('brain', save, plays, seeded(plays));
      expect(mix.every(isBrain)).toBe(true);
      expect(mix).toHaveLength(4);
      const games = mix.map(q => menuOf(q.kind as BrainKind));
      expect(new Set(games).size).toBe(4);
      games.forEach(game => menus.add(game));
      const scan = createMission('scan', save, plays, seeded(plays + 9));
      expect(scan).toHaveLength(4);
      expect(new Set(scan.map(q => q.kind))).toEqual(new Set(scanKinds));
      for (const kind of brainKinds) {
        const only = createMission(kind, save, plays, seeded(plays + 50), 1);
        expect(only).toHaveLength(4);
        expect(only.every(q => q.kind === kind)).toBe(true);
        if (kind === 'maze') expect(new Set(only.map(q => q.kind === 'maze' ? q.seed : 0)).size).toBe(4);
        if (kind === 'shape' || kind === 'pattern')
          expect(new Set(only.map(q => JSON.stringify([q.kind === 'shape' ? q.target : q.kind === 'pattern' ? q.sequence : '', (q as { options: string[] }).options]))).size).toBe(4);
      }
    }
    expect(menus).toEqual(new Set(brainMenuIds));
  });
  it('unlocks levels by route and by mastery of the level below', () => {
    expect(brainMaxLevel('shape', {}, 0)).toBe(1);
    expect(brainMaxLevel('shape', { 'shape:1': 2 }, 0)).toBe(2);
    expect(brainMaxLevel('shape', {}, 1)).toBe(2);
    expect(brainMaxLevel('shape', { 'shape:2': 2 }, 1)).toBe(3);
    expect(brainMaxLevel('pattern', { 'shape:2': 2 }, 1)).toBe(2);
    expect(brainMaxLevel('pattern', {}, 3)).toBe(3);
    expect(brainMaxLevel('memory', { 'memory:1': 2 }, 0)).toBe(2);
    expect(brainMaxLevel('order', { 'compare:1': 2 }, 0)).toBe(1);
    const first = createMission('shape', newSave(), 0, seeded(1), 0);
    expect(first.every(q => isBrain(q) && q.level === 1)).toBe(true);
    const later = createMission('shape', { ...newSave(), brain: { 'shape:1': 2, 'shape:2': 2 } }, 5, seeded(3), 0);
    expect(later.some(q => isBrain(q) && q.level === 3)).toBe(true);
    // みぎ only comes once なんばんめ Lv2 is mastered (or on the うちゅう line).
    const early = Array.from({ length: 40 }, (_, plays) => createMission('order', newSave(), plays, seeded(plays), 1)).flat();
    expect(early.some(q => q.kind === 'order' && q.from === 'right')).toBe(false);
  });
  it('rotates games and favours the less practised quick one', () => {
    expect(pickBrain({}, 0, () => 0.9)).toBe(patrolCycle[0]);
    expect(pickBrain({}, 1, () => 0.9)).toBe(patrolCycle[1]);
    expect(pickBrain({ 'shape:1': 2, 'shape:2': 2 }, 0, () => 0.1)).toBe('pattern');
    expect(pickBrain({ 'shape:1': 2, 'pattern:1': 2, 'compare:1': 2, 'order:1': 2, 'odd:1': 2 }, 0, () => 0.1)).not.toBe('memory');
    expect(pickBrain({}, 0, () => 0.9, ['shape'])).toBe('compare');
  });
  it('a first-try ひらめき answer is a full charge', () => {
    for (const q of [createShape(1, seeded(4)), createCompare(1, seeded(4)), createOrder(2, seeded(4)), createOdd(3, seeded(4))]) {
      expect(answerEnergy(q, true, 9000)).toBe(4);
      expect(answerEnergy(q, false, 100)).toBe(1);
    }
  });
  it('old saves load with an empty ひらめき map and stats; ひらめき中心 and stats are kept', () => {
    const { brain, brainStats, ...legacy } = newSave();
    expect(brain).toEqual({});
    expect(brainStats).toEqual({});
    const loaded = readSave({ getItem: key => key === 'mojikazu-kaiser:4' ? JSON.stringify(legacy) : null });
    expect(loaded.brain).toEqual({});
    expect(loaded.brainStats).toEqual({});
    expect(loaded.focus).toBe('patrol');
    const kept = readSave({ getItem: key => key === 'mojikazu-kaiser:4' ? JSON.stringify({ ...legacy, focus: 'brain',
      brain: { 'shape:1': 2 }, brainStats: { memory: { seen: 3, first: 9 }, odd: { seen: 2, first: 1 }, bogus: { seen: 1, first: 1 } } }) : null });
    expect(kept.brain).toEqual({ 'shape:1': 2 });
    expect(kept.focus).toBe('brain');
    expect(kept.brainStats).toEqual({ memory: { seen: 3, first: 3 }, odd: { seen: 2, first: 1 } });
    expect(readSave({ getItem: () => JSON.stringify({ ...legacy, focus: 'nope' }) }).focus).toBe('patrol');
  });
  it('counts every ひらめき answer and first tries per game', () => {
    let save = newSave();
    save = recordBrain(save, 'memory', true);
    save = recordBrain(save, 'memory', false);
    save = recordBrain(save, 'compare', true);
    expect(save.brainStats).toEqual({ memory: { seen: 2, first: 1 }, compare: { seen: 1, first: 1 } });
  });
});
