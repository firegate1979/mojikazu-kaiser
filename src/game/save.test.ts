import { describe, expect, it } from 'vitest';
import { completeMission, dailyLimitReached, emblems, legacySaveKey, newSave, owns, partStars, persist,
  phase2SaveKey, readSave, saveKey, updateName, withToday } from './save';

function storage() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value) };
}

describe('ロボとセーブ', () => {
  it('v1の所持品、装備、名前、学習履歴、設定、進捗を引き継ぐ', () => {
    const disk = storage();
    const current = updateName(newSave(), 'ゆうAた');
    const { collected, capsuleGauge, duplicateStreak, reducedFx, stars, eyeBreak, stampDays, setPity, playSettingsVersion, ...v1 } = current;
    const old = { ...v1, known: ['ゆ', 'た'], numbers: { 7: 2 }, read: { ゆ: 2 }, trace: { た: 1 },
      energy: 91, stamps: 2, plays: 12, cardCount: 6, limit: 5, sound: false, voice: false, bgm: .2, se: .6,
      owned: [...v1.owned, 'head:2', 'wing:3', 'weapon:3', 'shield:3', 'color:5'],
      robot: { head: 2, wing: 3, weapon: 3, shield: 3, color: 5, emblem: 'ゆ' },
    };
    disk.setItem(legacySaveKey, JSON.stringify(old));
    const migrated = readSave(disk);
    expect(migrated).toMatchObject({ ...old, limit: 0 });
    expect(migrated).toMatchObject({ capsuleGauge: 3, duplicateStreak: 0, reducedFx: false });
    expect(partStars(migrated, 'weapon', 3)).toBe(1);
    expect(emblems(migrated.name)).toContain('ゆ');
    persist({ ...migrated, owned: [...migrated.owned, 'head:4'], stars: { ...migrated.stars, 'head:4': 3 } }, disk);
    expect(disk.getItem(legacySaveKey)).toBe(JSON.stringify(old));
    expect(disk.getItem(saveKey)).not.toBeNull();
    expect(partStars(readSave(disk), 'head', 4)).toBe(3);
    expect(owns(readSave(disk), 'head', 4)).toBe(true);
  });

  it('ゲージの余りを持ち越し、最大2カプセルを出す', () => {
    const first = completeMission(newSave(), 4, () => 0);
    expect(first.drops.map(drop => drop.kind)).toEqual(['standard', 'express']);
    expect(first.save.capsuleGauge).toBe(4);
    const second = completeMission(first.save, 16, () => 0);
    expect(second.drops).toHaveLength(2);
    expect(second.save.capsuleGauge).toBe(12);
    expect(second.drops.map(drop => drop.stars)).toEqual([3, 4]);
    expect(second.save.energy).toBe(20);
  });

  it('全モードの完了を同じ上限に数え、日付が変わると再開できる', () => {
    let save = newSave();
    for (const _mode of ['patrol', 'numbers', 'trace']) {
      expect(dailyLimitReached(save)).toBe(false);
      save = completeMission(save, 4, () => 0).save;
    }
    expect(dailyLimitReached({ ...save, limit: 3 })).toBe(true);
    expect(dailyLimitReached({ ...save, stamps: 50, todayRuns: 50 })).toBe(false);
    expect(dailyLimitReached({ ...save, limit: 5 })).toBe(false);
    expect(dailyLimitReached({ ...save, limit: 5, stamps: 5 })).toBe(true);
    expect(dailyLimitReached({ ...save, limit: 10, stamps: 9, tests: 1 })).toBe(true);
    expect(dailyLimitReached({ ...save, limit: 3 }, '2020-1-1')).toBe(false);
    expect(withToday({ ...save, todayRuns: 2 }, '2020-1-1')).toMatchObject({ stamps: 0, todayRuns: 0, energy: 12, capsuleGauge: 4 });
  });

  it('旧v4の上限を解除し、改修後に選び直した上限は保持する', () => {
    const disk = storage();
    const { playSettingsVersion, todayRuns, ...legacy } = newSave();
    disk.setItem(saveKey, JSON.stringify({ ...legacy, limit: 5, stamps: 50 }));
    const migrated = readSave(disk);
    expect(migrated).toMatchObject({ limit: 0, stamps: 50, todayRuns: 0 });
    expect(dailyLimitReached(migrated)).toBe(false);
    persist({ ...migrated, limit: 10 }, disk);
    expect(readSave(disk).limit).toBe(10);
    expect(dailyLimitReached(readSave(disk))).toBe(true);
  });

  it('不正な保存データから初期状態で起動できる', () => {
    expect(readSave({ getItem: () => '{' }).robot).toEqual(newSave().robot);
  });
});

it('v2から所持パーツ・★・装備・学習データをv4へ移行する', () => {
  const disk = storage();
  const { eyeBreak, stampDays, setPity, ...v2 } = updateName(newSave(), 'はる');
  const old = {
    ...v2, owned: [...v2.owned, 'head:4', 'wing:4', 'weapon:3', 'shield:4', 'color:5'],
    robot: { head: 4, wing: 4, weapon: 3, shield: 4, color: 5, emblem: 'は' },
    stars: { 'head:4': 4, 'wing:4': 3, 'weapon:3': 2, 'shield:4': 3, 'color:5': 4 },
    known: ['は', 'る'], numbers: { 7: 2 }, read: { は: 2 }, trace: { る: 1 },
    capsuleGauge: 12, duplicateStreak: 3, stamps: 2, energy: 32, plays: 7,
  };
  disk.setItem(phase2SaveKey, JSON.stringify(old));
  const upgraded = readSave(disk);
  expect(upgraded).toMatchObject(old);
  expect(upgraded).toMatchObject({ stampDays: 0, eyeBreak: true });
  persist(upgraded, disk);
  expect(readSave(disk)).toEqual(upgraded);
  expect(disk.getItem(phase2SaveKey)).toBe(JSON.stringify(old));
});

it('特急便は1日1個で、休んだ日があっても7日目にレジェンドを受け取る', () => {
  let save = newSave();
  for (let day = 1; day <= 7; day++) {
    const date = `2027-1-${day * 2}`;
    const first = completeMission(save, 2, () => 0, date);
    expect(first.fullMovie).toBe(true);
    expect(first.drops.filter(drop => drop.kind === 'express')).toHaveLength(1);
    expect(first.save.stampDays).toBe(day);
    expect(first.drops.some(drop => drop.kind === 'legend')).toBe(day === 7);
    const second = completeMission(first.save, 2, () => 0, date);
    expect(second.fullMovie).toBe(false);
    expect(second.drops.every(drop => drop.kind === 'standard')).toBe(true);
    expect(second.save.stampDays).toBe(day);
    save = second.save;
  }
});

describe('v6.8–6.9 ⭐ てんつなぎ / 🧩 タングラム progress', () => {
  it('loads old saves with empty progress and keeps only known figures with sane numbers', () => {
    const { dotsProgress, tangramProgress, ...old } = newSave();
    expect(dotsProgress).toEqual({});
    expect(tangramProgress).toEqual({});
    const loaded = readSave({ getItem: key => key === saveKey ? JSON.stringify(old) : null });
    expect(loaded.dotsProgress).toEqual({});
    expect(loaded.tangramProgress).toEqual({});
    const kept = readSave({ getItem: key => key === saveKey ? JSON.stringify({ ...old,
      dotsProgress: { sword: { assist: 2, rank: 3, plays: 4 }, star: { assist: 9, rank: -2, plays: 'x' }, bogus: { assist: 1, rank: 1, plays: 1 } },
      tangramProgress: { emblem: { stage: 2, plays: 3 }, cat: { stage: 7, plays: 1.7 }, nope: { stage: 1, plays: 1 } } }) : null });
    expect(kept.dotsProgress).toEqual({ sword: { assist: 2, rank: 3, plays: 4 }, star: { assist: 2, rank: 0, plays: 0 } });
    expect(kept.tangramProgress).toEqual({ emblem: { stage: 2, plays: 3 }, cat: { stage: 3, plays: 1 } });
    expect(readSave({ getItem: () => JSON.stringify({ ...old, dotsProgress: 'broken', tangramProgress: null }) }))
      .toMatchObject({ dotsProgress: {}, tangramProgress: {} });
  });
});
