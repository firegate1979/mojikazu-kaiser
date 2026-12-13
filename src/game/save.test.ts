import { describe, expect, it } from 'vitest';
import { completeMission, emblems, newSave, owns, persist, readSave, updateName, withToday } from './save';

describe('ロボとセーブ', () => {
  it('イッパツ分を含むエネルギーでパーツを解放し、装備と名前を復元する', () => {
    const save = updateName(newSave(), 'ゆうAた');
    const first = completeMission(save, 8, true);
    expect(first.newParts).toEqual([{ category: 'head', index: 2, name: 'ウルトラホーン' }]);
    expect(first.save.stamps).toBe(1);
    expect(owns(first.save, 'head', 2)).toBe(true);
    expect(emblems(first.save.name)).toContain('ゆ');
    let storageValue = '';
    const storage = { getItem: () => storageValue, setItem: (_: string, value: string) => { storageValue = value; } };
    persist({ ...first.save, robot: { ...first.save.robot, head: 2, emblem: 'ゆ' } }, storage);
    expect(readSave(storage)).toMatchObject({ name: 'ゆうた', robot: { head: 2, emblem: 'ゆ' }, energy: 8 });
    expect(withToday(first.save, '2020-1-1')).toMatchObject({ stamps: 0, energy: 8 });
  });
  it('不正な保存データから初期状態で起動できる', () => {
    expect(readSave({ getItem: () => '{' }).robot).toEqual(newSave().robot);
  });
});
