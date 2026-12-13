import { describe, expect, it } from 'vitest';
import { drawCapsule } from './gacha';
import { partCatalog } from './parts';
import { awakenedSet, missingParts, setIndex, setParts, sets } from './sets';
import { newSave } from './save';

function rolls(rarity: number, part = 0) {
  const values = [rarity, part];
  return () => values.shift() ?? 0;
}

describe('メカカプセル', () => {
  it.each([[0, 'silver'], [.6499, 'silver'], [.65, 'gold'], [.9299, 'gold'], [.93, 'rainbow']])(
    '抽選値 %s で %s が出る', (value, rarity) => {
      expect(drawCapsule(newSave(), rolls(Number(value))).drop.rarity).toBe(rarity);
    },
  );

  it('4連続ダブりの次は未所持を引いて天井をリセットする', () => {
    let inventory = newSave();
    for (let i = 1; i <= 4; i++) {
      const result = drawCapsule(inventory, rolls(0));
      expect(result.drop.isNew).toBe(false);
      expect(result.inventory.duplicateStreak).toBe(i);
      inventory = { ...inventory, ...result.inventory };
    }
    const pity = drawCapsule(inventory, rolls(0));
    expect(pity.drop.isNew).toBe(true);
    expect(inventory.owned).not.toContain(pity.drop.key);
    expect(pity.inventory.duplicateStreak).toBe(0);
  });

  it('ダブりを★2、★3、★4にして上限で止める', () => {
    const initial = newSave();
    let inventory = { ...initial, owned: partCatalog.map(part => part.key), duplicateStreak: 4 };
    for (const stars of [2, 3, 4, 4]) {
      const result = drawCapsule(inventory, rolls(0));
      expect(result.drop.stars).toBe(stars);
      expect(result.drop.isNew).toBe(false);
      inventory = { ...inventory, ...result.inventory };
    }
    expect(initial.stars).toEqual({});
  });
});

it.each(sets)('$name は同じシリーズの4部位でのみ覚醒する', series => {
  const robot = { ...newSave().robot, head: setIndex(series, 'head'), wing: setIndex(series, 'wing'),
    weapon: setIndex(series, 'weapon'), shield: setIndex(series, 'shield') };
  expect(awakenedSet(robot)).toBe(series);
  expect(awakenedSet({ ...robot, shield: 0 })).toBeUndefined();
});

it('3/4になった直後から5個数え、6個目で最後の部位が出る', () => {
  const series = sets[0];
  const parts = setParts(series);
  let inventory = newSave();
  inventory.owned.push(...parts.slice(0, 3).map(part => part.key));
  for (let i = 1; i <= 5; i++) {
    const result = drawCapsule(inventory, rolls(0));
    expect(result.drop.key).not.toBe(parts[3].key);
    expect(result.inventory.setPity[series.id]).toBe(i);
    inventory = { ...inventory, ...result.inventory };
  }
  const forced = drawCapsule(inventory, rolls(.8), 'express');
  expect(forced.drop.key).toBe(parts[3].key);
  expect(forced.drop.rarity).toBe('rainbow');
  expect(forced.inventory.setPity[series.id]).toBeUndefined();
  expect(missingParts(series, forced.inventory.owned)).toHaveLength(0);
});

it.each([[.6999, 'gold'], [.7, 'rainbow']] as const)('特急便の抽選値 %s は %s', (value, rarity) => {
  expect(drawCapsule(newSave(), rolls(value), 'express').drop.rarity).toBe(rarity);
});

it('レジェンドは未所持ヘッドを優先し、入手済みなら★4と専用色を付与する', () => {
  const fresh = drawCapsule(newSave(), rolls(0), 'legend', sets[1]);
  expect(fresh.drop.key).toBe(setParts(sets[1])[0].key);
  expect(fresh.drop.isNew).toBe(true);
  const veteran = newSave();
  veteran.owned.push(...sets.map(series => setParts(series)[0].key));
  const fallback = drawCapsule(veteran, rolls(0), 'legend');
  expect(fallback.drop.stars).toBe(4);
  expect(fallback.drop.bonusColor?.key).toBe('color:6');
  expect(fallback.inventory.owned).toContain('color:6');
});