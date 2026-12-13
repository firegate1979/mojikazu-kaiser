import { partCatalog, type Part, type Rarity } from './parts';
import { missingParts, setParts, sets, type Series } from './sets';

export type PartStars = 1 | 2 | 3 | 4;
export type SetPity = Partial<Record<Series['id'], number>>;
type Inventory = { owned: string[]; stars: Record<string, PartStars>; duplicateStreak: number; setPity?: SetPity };
export type CapsuleKind = 'standard' | 'boss' | 'express' | 'legend';
export type CapsuleDrop = Part & { stars: PartStars; isNew: boolean; upgraded: boolean; kind: CapsuleKind; bonusColor?: Part };
const tiers = [
  { rarity: 'silver', weight: 65 },
  { rarity: 'gold', weight: 28 },
  { rarity: 'rainbow', weight: 7 },
] as const;

export function drawCapsule(previous: Inventory, random: () => number = Math.random,
  kind: CapsuleKind = 'standard', featured?: Series) {
  const unowned = partCatalog.filter(part => !previous.owned.includes(part.key));
  const near = sets.map(series => ({ series, missing: missingParts(series, previous.owned) }))
    .filter(({ missing }) => missing.length === 1);
  const due = near.find(({ series }) => (previous.setPity?.[series.id] ?? 0) >= 5);
  const featuredParts = featured ? setParts(featured) : [];
  const expressRarity = kind === 'express' ? (random() < .7 ? 'gold' : 'rainbow') : undefined;
  let part = due?.missing[0];
  let bonusColor: Part | undefined;
  if (kind === 'boss' && !part) {
    const fresh = featuredParts.filter(candidate => unowned.includes(candidate));
    const pool = fresh.length ? fresh : sets.flatMap(setParts).filter(candidate => unowned.includes(candidate));
    const candidates = pool.length ? pool : featuredParts.length ? featuredParts : sets.flatMap(setParts);
    part = candidates[Math.floor(random() * candidates.length)];
  }
  if (kind === 'legend') {
    const heads = sets.flatMap(series => setParts(series).slice(0, 1));
    part ??= featuredParts.find(candidate => candidate.category === 'head' && unowned.includes(candidate))
      ?? heads.find(candidate => unowned.includes(candidate));
    if (!part) {
      const color = partCatalog.find(candidate => candidate.key === 'color:6')!;
      bonusColor = unowned.includes(color) ? color : undefined;
      const candidates = partCatalog.filter(candidate => previous.owned.includes(candidate.key)
        && candidate.category !== 'color' && (previous.stars[candidate.key] ?? 1) < 4);
      part = candidates.at(-1) ?? heads[0];
    }
  }
  if (!part) {
    const ordinary = partCatalog.filter(candidate => candidate.key !== 'color:6');
    const pool = expressRarity ? ordinary.filter(candidate => candidate.rarity === expressRarity) : ordinary;
    const fresh = pool.filter(candidate => unowned.includes(candidate));
    const eligible = previous.duplicateStreak >= 4 && fresh.length ? fresh : pool;
    let rarity: Rarity = expressRarity ?? 'rainbow';
    if (!expressRarity) {
      const available = tiers.filter(tier => eligible.some(candidate => candidate.rarity === tier.rarity));
      let roll = random() * available.reduce((sum, tier) => sum + tier.weight, 0);
      rarity = available[available.length - 1].rarity;
      for (const tier of available) {
        roll -= tier.weight;
        if (roll < 0) { rarity = tier.rarity; break; }
      }
    }
    const candidates = eligible.filter(candidate => candidate.rarity === rarity);
    const weighted = [...candidates, ...candidates.filter(candidate =>
      featuredParts.includes(candidate) && unowned.includes(candidate))];
    part = weighted[Math.floor(random() * weighted.length)];
  }
  const isNew = unowned.includes(part);
  const before = previous.stars[part.key] ?? 1;
  const stars = isNew ? 1 : kind === 'legend' ? 4 : Math.min(4, before + 1) as PartStars;
  const owned = [
    ...previous.owned, ...(isNew ? [part.key] : []), ...(bonusColor ? [bonusColor.key] : []),
  ];
  const setPity: SetPity = {};
  for (const { series } of near) {
    if (missingParts(series, owned).length === 1) {
      setPity[series.id] = Math.min(5, (previous.setPity?.[series.id] ?? 0) + 1);
    }
  }
  return {
    drop: { ...part, rarity: kind === 'legend' ? 'rainbow' : expressRarity ?? part.rarity,
      kind, isNew, stars, upgraded: !isNew && stars > before, bonusColor } satisfies CapsuleDrop,
    inventory: {
      owned, stars: { ...previous.stars, [part.key]: stars, ...(bonusColor ? { [bonusColor.key]: 1 as const } : {}) }, setPity,
      duplicateStreak: isNew || bonusColor ? 0 : Math.min(4, previous.duplicateStreak + 1),
    },
  };
}
