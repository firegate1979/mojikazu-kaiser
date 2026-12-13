import { describe, expect, it } from 'vitest';
import { completeMission, dailyLimitReached, emblems, legacySaveKey, newSave, owns, partStars, persist,
  readSave, saveKey, updateName, withToday } from './save';

function storage() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value) };
}

describe('ロボとセーブ', () => {
  it('v1の所持品、装備、名前、学習履歴、設定、進捗を引き継ぐ', () => {
    const disk = storage();
    const current = updateName(newSave(), 'ゆうAた');
    const { capsuleGauge, duplicateStreak, reducedFx, stars, ...v1 } = current;
    const old = { ...v1, known: ['ゆ', 'た'], numbers: { 7: 2 }, read: { ゆ: 2 }, trace: { た: 1 },
      energy: 91, stamps: 2, plays: 12, cardCount: 6, limit: 5, sound: false, voice: false, bgm: .2, se: .6,
      owned: [...v1.owned, 'head:2', 'wing:3', 'weapon:3', 'shield:3', 'color:5'],
      robot: { head: 2, wing: 3, weapon: 3, shield: 3, color: 5, emblem: 'ゆ' },
    };
    disk.setItem(legacySaveKey, JSON.stringify(old));
    const migrated = readSave(disk);
    expect(migrated).toMatchObject(old);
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
    expect(first.drops).toHaveLength(1);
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
    expect(dailyLimitReached(save)).toBe(true);
    expect(dailyLimitReached({ ...save, limit: 0 })).toBe(false);
    expect(dailyLimitReached({ ...save, limit: 5 })).toBe(false);
    expect(dailyLimitReached({ ...save, limit: 5, stamps: 5 })).toBe(true);
    expect(dailyLimitReached(save, '2020-1-1')).toBe(false);
    expect(withToday(save, '2020-1-1')).toMatchObject({ stamps: 0, energy: 12, capsuleGauge: 4 });
  });

  it('不正な保存データから初期状態で起動できる', () => {
    expect(readSave({ getItem: () => '{' }).robot).toEqual(newSave().robot);
  });
});
