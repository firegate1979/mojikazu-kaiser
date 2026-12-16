/**
 * One profile-local ledger. Neither the daily counters nor the old capsule
 * gauge are money here. In particular a day change never empties a ticket.
 */
import type { CapsuleDrop, PartStars } from './gacha';
import { partCatalog, partKey, type Category, type Robot } from './parts';
import type { Save } from './save';
import { awakenedSet } from './sets';
import { wantedMedals } from './wanted';

export type QualityTier = 0 | 1 | 2;
export type ProgressionV91 = {
  v: 1;
  xp: number;
  cores: number;
  weaponLevels: Record<string, PartStars>;
  weaponCores: Record<string, number>;
  patrols: number;
  /** Actual patrols in this cycle. A bonus never stands in for the second one. */
  stamps: 0 | 1 | 2;
  quality: number;
  acceleration: boolean;
  bossDefeated: boolean;
  bossStamp: boolean;
  vouchers: number;
  redeemed: number;
  foils: number;
  boost: QualityTier;
};
export const XP_STEPS = [0, 4, 8, 12, 20] as const;
const weapons = partCatalog.filter(p => p.category === 'weapon');
// The v9.6.1 voucher contract is archived. Appending gear to the live
// catalogue must not mutate a saved offer or the old completion goal.
const voucherLimits = {head:9, wing:9, weapon:8, shield:9, color:7} as const;
const voucherCategories = Object.keys(voucherLimits) as (keyof typeof voucherLimits)[];
const voucherParts = partCatalog.filter(part =>
  voucherCategories.some(slot => slot===part.category && part.index<voucherLimits[slot]));
const voucherWeapons = voucherParts.filter(part => part.category==='weapon');
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const count = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0;
const add = (value: number, increment: number) => Math.min(Number.MAX_SAFE_INTEGER, value + increment);
const tierOf = (value: unknown): QualityTier => value === 2 || value === 1 ? value : 0;
const levelOf = (value: unknown): PartStars => value === 4 || value === 3 || value === 2 ? value : 1;

/** For old profiles, copy owned weapon stars and trade any gauge remainder
 * for ONE universal core. A written v:1 snapshot is its own migration marker.
 * Never infer a victory from the card book, or a patrol from old play counts. */
export function progression(save: Save): ProgressionV91 {
  const raw: unknown = save.progressionV91;
  const data = record(raw) && raw.v === 1 ? raw : undefined;
  const levels = data && record(data.weaponLevels) ? data.weaponLevels : undefined;
  const cores = data && record(data.weaponCores) ? data.weaponCores : undefined;
  const weaponLevels: Record<string, PartStars> = {};
  const weaponCores: Record<string, number> = {};
  for (const {key} of weapons) {
    if (!save.owned.includes(key)) continue;
    weaponLevels[key] = levelOf(data ? levels?.[key] : save.stars[key]);
    weaponCores[key] = weaponLevels[key] < 4 ? count(cores?.[key]) : 0;
  }
  const acceleration = data?.acceleration !== false;
  const patrols = count(data?.patrols);
  const stamps = tierOf(Math.min(patrols, tierOf(data?.stamps)));
  // Even imperfect saves cannot spend a ticket with fewer than two backing
  // patrols. Validation only discards impossible credits, never issues one.
  const backed = Math.floor((patrols - stamps) / 2);
  const redeemed = Math.min(backed, count(data?.redeemed));
  const bossDefeated = data?.bossDefeated === true ||
    wantedMedals(save.wanted).defeat;
  return {
    v: 1, xp: count(data?.xp), cores: data ? count(data.cores) : Number(count(save.capsuleGauge) > 0),
    weaponLevels, weaponCores, patrols, stamps,
    quality: acceleration && stamps ? Math.min(2, count(data?.quality)) : 0,
    acceleration, bossDefeated,
    bossStamp: acceleration && bossDefeated && data?.bossStamp === true && (stamps === 1 || patrols === 0),
    vouchers: Math.min(backed - redeemed, count(data?.vouchers)),
    redeemed, foils: Math.min(redeemed, count(data?.foils)), boost: tierOf(data?.boost),
  };
}

export function mechLevel(xp: number) {
  return XP_STEPS.filter(step => count(xp) >= step).length;
}
export function tuningCost(level: number) {
  return level === 1 || level === 2 || level === 3 ? level + 1 : 0;
}

/** Same measured units in the hangar and in Pilot. Shield is the normal
 * reaction window in ms, charge is energy gained for a successful reflect. */
export function battleStats(save: Save, robot: Robot = save.robot) {
  const p = progression(save);
  const mechLv = mechLevel(p.xp);
  const weaponLv = p.weaponLevels[partKey('weapon',robot.weapon)] ?? 1;
  const rarity = (slot: Category) => {
    const value = partCatalog.find(part => part.category === slot && part.index === robot[slot])?.rarity;
    return value === 'rainbow' ? 2 : value === 'gold' ? 1 : 0;
  };
  const set = Number(!!awakenedSet(robot));
  const rare = Number(rarity('weapon') > 0);
  return {
    mechLv, weaponLv,
    ap: Math.min(11, 4 + (mechLv - 1) + (weaponLv - 1) + rare + set),
    shield: 2400 + 200 * (rarity('shield') + set),
    charge: 1 + rarity('wing') + set,
  };
}

/** A repeat of the same tap carries the now stale quoted level. Spend
 * dedicated cores first, returning any surplus at the cap to the common pool. */
export function tuneWeapon(save: Save, index: number, expectedLevel: number): Save {
  if (!Number.isInteger(index)) return save;
  const p = progression(save);
  const key = partKey('weapon',index);
  const level = p.weaponLevels[key];
  const cost = tuningCost(level);
  if (!cost || level !== expectedLevel) return save;
  const dedicated = p.weaponCores[key];
  const needed = Math.max(0, cost - dedicated);
  if (needed > p.cores) return save;
  const next = (level + 1) as PartStars;
  const remaining = Math.max(0, dedicated - cost);
  return { ...save,
    progressionV91: {
      ...p, cores: add(p.cores - needed, next === 4 ? remaining : 0),
      weaponLevels: { ...p.weaponLevels, [key]:next },
      weaponCores: { ...p.weaponCores, [key]:next === 4 ? 0 : remaining },
    },
  };
}

export function setAcceleration(save: Save, enabled: boolean): Save {
  const p = progression(save);
  if (typeof enabled !== 'boolean' || enabled === p.acceleration) return save;
  return { ...save, progressionV91: { ...p, acceleration: enabled, quality:0, bossStamp:false } };
}

/** Issue and clear the cycle together. Never bank a late or second bonus. */
function issue(p: ProgressionV91): ProgressionV91 {
  return { ...p, vouchers:add(p.vouchers,1), stamps:0, quality:0, bossStamp:false };
}

/** Called only from the one-way, verified Board completion transition. */
export function grantPatrol(save: Save, tier: QualityTier): Save {
  const p = progression(save);
  const bonus = tierOf(tier);
  const quality = p.acceleration ? p.quality + bonus : 0;
  const stamps = p.stamps + 1;
  const next: ProgressionV91 = {
    ...p, xp:add(p.xp,4), cores:add(p.cores,1+bonus), patrols:add(p.patrols,1),
    boost:tierOf(Math.max(p.boost,bonus)), quality, stamps:tierOf(stamps),
  };
  const due = stamps === 3 || (stamps === 2 && p.acceleration && (quality >= 3 || p.bossStamp));
  return { ...save, progressionV91:due ? issue(next) : next };
}

/** Only on the first actual HP-zero event, BEFORE saving its new WantedProgress.
 * If this patrol has already closed the cycle, this victory is seen but does
 * not give the next cycle a head start. A real victory before the very first
 * patrol may arm the first cycle. A practice/simulation never calls it. */
export function recordWantedVictory(save: Save): Save {
  const p = progression(save);
  if (p.bossDefeated) return save;
  const next = { ...p, bossDefeated:true, bossStamp:p.acceleration && (p.stamps === 1 || p.patrols === 0) };
  return { ...save, progressionV91:p.acceleration && p.stamps === 2 ? issue(next) : next };
}

export function consumeBoost(save: Save): Save {
  const p = progression(save);
  return !p.boost ? save : { ...save, progressionV91:{ ...p, boost:0 } };
}

export type VoucherChoice = { kind:'part'|'cores'; key:string; serial:number };
export function voucherCoreMode(save: Save): 'weapon'|'universal'|'crest' {
  const p = progression(save);
  const equipped = partKey('weapon',save.robot.weapon);
  if (voucherWeapons.some(w => w.key===equipped) && (p.weaponLevels[equipped] ?? 1)<4) return 'weapon';
  // New weapons don't build a dedicated balance in a retired economy.
  const complete = voucherParts.every(part => save.owned.includes(part.key));
  return complete && voucherWeapons.every(w => p.weaponLevels[w.key]===4) ? 'crest' : 'universal';
}

/** First exchange: inspect all missing weapons. Thereafter rotate categories
 * deterministically so revisiting a picker cannot reroll the offer. */
export function voucherChoices(save: Save): VoucherChoice[] {
  const p = progression(save);
  if (!p.vouchers || save.voucherRevealV91) return [];
  const serial = p.redeemed + 1;
  const missing = voucherParts.filter(part => !save.owned.includes(part.key));
  const partChoice = ({key}:{key:string}): VoucherChoice => ({kind:'part',key,serial});
  if (serial === 1) {
    const candidates = missing.filter(part => part.category === 'weapon');
    if (candidates.length) return candidates.map(partChoice);
  }
  const choices: VoucherChoice[] = [];
  for (let i = 0; i < voucherCategories.length; i++) {
    const category = voucherCategories[(Math.max(0,serial - 2) + i) % voucherCategories.length];
    const fresh = missing.find(part => part.category === category);
    if (fresh) { choices.push(partChoice(fresh)); break; }
  }
  const key = partKey('weapon',save.robot.weapon);
  choices.push({kind:'cores',key,serial});
  return choices;
}

function offered(save: Save, choice: VoucherChoice) {
  return choice && voucherChoices(save).some(c =>
    c.kind === choice.kind && c.key === choice.key && c.serial === choice.serial);
}

/** Return the immutable display prize before debiting a new-part choice.
 * A core exchange is a receipt, never a fabricated duplicate capsule. */
export function voucherDrop(save: Save, choice: VoucherChoice): CapsuleDrop | undefined {
  if (choice?.kind !== 'part' || !offered(save,choice)) return;
  const part = voucherParts.find(candidate => candidate.key === choice.key);
  return part && { ...part, kind:'standard', stars:1, isNew:true, upgraded:false };
}

/** Inventory and debit change in the same save. Old reward queues are left
 * untouched. The next voucher has a different serial even with the same key. */
export function redeemVoucher(save: Save, choice: VoucherChoice): Save {
  if (!offered(save,choice)) return save;
  const p = progression(save);
  const next = { ...p, vouchers:p.vouchers - 1, redeemed:p.redeemed + 1 };
  const key = choice.key;
  if (choice.kind === 'part') {
    if (weapons.some(w => w.key === key)) {
      next.weaponLevels[key] = 1;
      next.weaponCores[key] = 0;
    }
    return { ...save, owned:[...save.owned,key], stars:{...save.stars,[key]:1}, progressionV91:next };
  }
  switch (voucherCoreMode(save)) {
    case 'weapon': next.weaponCores[key] = add(p.weaponCores[key],2); break;
    case 'universal': next.cores = add(p.cores,2); break;
    case 'crest': next.foils = add(p.foils,1); break;
  }
  return { ...save, progressionV91:next };
}
