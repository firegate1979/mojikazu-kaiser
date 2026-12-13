import { partCatalog, type Part, type Rarity } from './parts';

export type PartStars = 1 | 2 | 3 | 4;
type Inventory = { owned: string[]; stars: Record<string, PartStars>; duplicateStreak: number };
export type CapsuleDrop = Part & { stars: PartStars; isNew: boolean; upgraded: boolean };
const tiers = [
  { rarity: 'silver', weight: 65 },
  { rarity: 'gold', weight: 28 },
  { rarity: 'rainbow', weight: 7 },
] as const;

export function drawCapsule(previous: Inventory, random: () => number = Math.random) {
  const unowned = partCatalog.filter(part => !previous.owned.includes(part.key));
  const pool = previous.duplicateStreak >= 4 && unowned.length ? unowned : partCatalog;
  const eligible = tiers.filter(tier => pool.some(part => part.rarity === tier.rarity));
  let roll = random() * eligible.reduce((sum, tier) => sum + tier.weight, 0);
  let rarity: Rarity = eligible[eligible.length - 1].rarity;
  for (const tier of eligible) {
    roll -= tier.weight;
    if (roll < 0) {
      rarity = tier.rarity;
      break;
    }
  }
  const candidates = pool.filter(part => part.rarity === rarity);
  const part = candidates[Math.floor(random() * candidates.length)];
  const isNew = !previous.owned.includes(part.key);
  const before = previous.stars[part.key] ?? 1;
  const stars = isNew ? 1 : Math.min(4, before + 1) as PartStars;
  return {
    drop: { ...part, isNew, stars, upgraded: !isNew && stars > before } satisfies CapsuleDrop,
    inventory: {
      owned: isNew ? [...previous.owned, part.key] : previous.owned,
      stars: { ...previous.stars, [part.key]: stars },
      duplicateStreak: isNew ? 0 : Math.min(4, previous.duplicateStreak + 1),
    },
  };
}
