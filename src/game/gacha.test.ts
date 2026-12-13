import { describe, expect, it } from 'vitest';
import { drawCapsule } from './gacha';
import { partCatalog } from './parts';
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
