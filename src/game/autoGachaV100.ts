// v10: a completed ride owns the award. The machine is its presentation,
// never a second transaction. No currency, paid reroll, streak or timer.
import { partCatalog, type Category, type Part } from './parts';
import { progression, type QualityTier } from './progressionV91';
import type { CapsuleDrop, PartStars } from './gacha';
import type { PilotId } from './pilotProfiles';
import type { Save, SugorokuReward } from './save';
import { consistentJourney } from './journeyV1';

export type AutoGachaV100 = {v:1;owner:PilotId;count:number;lastId:string;lastKey:string};
const grades = ['silver','gold','rainbow'] as const;
const slots:Category[] = ['weapon','nose','head','aura','wing','livery','shield','shoulder','color'];
const increment = (n:number,delta=1) => Math.min(Number.MAX_SAFE_INTEGER,n+delta);

/** Keep old credits. Only XP, patrol count and battle charge advance.
 * The charge is still consumed at theater → pilot. */
export function grantJourneyV100(save:Save,tier:QualityTier):Save {
  const p=progression(save);
  return {...save,progressionV91:{...p, xp:increment(p.xp,4), patrols:increment(p.patrols),
    boost:Math.max(p.boost,tier) as QualityTier}};
}

function receiptId(save:Save,r:SugorokuReward) {
  // Serials increase for revisits and night too. A pre-Journey Board's
  // patrol number cannot change during a receipt, even in station practice.
  return r.journeyRide ? 'j'+r.journeyRide.serial.toString(36) : 'b'+progression(save).patrols.toString(36);
}

export function readAutoGacha(value:unknown,owned:string[],owner?:PilotId):AutoGachaV100|undefined {
  if (!value || typeof value!=='object') return;
  const p=value as Partial<AutoGachaV100>;
  if (p.v!==1 || (p.owner!=='ao' && p.owner!=='riku') || owner && p.owner!==owner ||
      typeof p.count!=='number' || !Number.isSafeInteger(p.count) || p.count<1 ||
      typeof p.lastId!=='string' || !/^[jb][a-z0-9]{1,11}$/.test(p.lastId) ||
      typeof p.lastKey!=='string' || !owned.includes(p.lastKey)) return;
  return {v:1,owner:p.owner,count:p.count,lastId:p.lastId,lastKey:p.lastKey};
}

export function consistentGacha(save:Save):boolean {
  const r=save.sugorokuReward, p=save.autoGachaV100;
  if (p && !readAutoGacha(p,save.owned,save.journeyV1?.owner)) return false;
  if (!r || r.qualityTier===undefined) return !r?.autoId;
  const id=receiptId(save,r);
  if (r.phase!=='capsule') return !r.autoId && id!==p?.lastId;
  const d=r.drops[0];
  return !!p && r.autoId===id && p.lastId===id && r.drops.length===1 &&
    d.key===p.lastKey && d.stars===save.stars[d.key] &&
    grades.indexOf(d.rarity)>=r.qualityTier;
}

function hash(s:string) {
  let h=0x811c9dc5;
  for (const c of s) h=Math.imul(h^c.charCodeAt(0),0x100_0193);
  return h>>>0;
}

/** A reproducible, balanced carousel. Different slots take turns; a
 * first weapon and train part are easy to discover. An evolution only
 * chooses pieces with room to grow. No result depends on HP, how fast
 * a child answered or how often a modal was reopened. */
function choose(save:Save,owner:PilotId,id:string,tier:QualityTier):Part {
  const count=save.autoGachaV100?.count??0;
  const candidates=partCatalog;
  const fresh=candidates.filter(p=>!save.owned.includes(p.key));
  const growing=candidates.filter(p=>save.owned.includes(p.key) && (save.stars[p.key]??1)<4);
  const evolution=count%5===4 && save.duplicateStreak===0 && growing.length>0;
  const pool=!evolution && fresh.length ? fresh : growing.length ? growing : candidates;
  // Prefer a native rare part. When all rare pieces are collected,
  // guarantee the remaining new shapes too, with a luminous upgrade.
  const matching=pool.filter(p=>grades.indexOf(p.rarity)>=tier);
  const preferred=matching.length ? matching : pool;
  const slot=slots[count%slots.length];
  const themed=preferred.filter(p=>p.category===slot);
  const range=themed.length ? themed : preferred;
  const exact=range.filter(p=>p.rarity===grades[tier]);
  const choices=exact.length ? exact : range;
  return choices[hash(owner+':'+id+':'+count.toString(36))%choices.length];
}

/** Only called for a completed Board's battle exit (or an outstanding
 * v9.1–9.6 tray). Stale/doubled exits and already redeemed legacy trays
 * cannot mint anything. Commit returned Save in ONE durable write. */
export function openPatrolCapsule(save:Save,owner:PilotId):Save {
  const r=save.sugorokuReward;
  if (!r || r.qualityTier===undefined || (r.phase!=='pilot' && r.phase!=='patrol-rewards') ||
      r.receipt==='used' || r.drops.length || save.journeyReadOnly || save.sugoroku ||
      (save.journeyV1 && save.journeyV1.owner!==owner) || (r.journeyRide && r.journeyRide.owner!==owner) ||
      (save.autoGachaV100 && save.autoGachaV100.owner!==owner) ||
      !consistentJourney(save) || !consistentGacha(save)) return save;
  const id=receiptId(save,r);
  const part=choose(save,owner,id,r.qualityTier);
  const isNew=!save.owned.includes(part.key);
  const grade=Math.max(grades.indexOf(part.rarity),r.qualityTier);
  const rarity=grades[grade];
  const before=isNew?0:save.stars[part.key]??1;
  const stars=Math.min(4,Math.max(before+1,1+grade-grades.indexOf(part.rarity))) as PartStars;
  const drop:CapsuleDrop={...part,kind:'standard',rarity,isNew,stars,upgraded:!isNew && stars>before};
  const owned=isNew?[...save.owned,part.key]:save.owned;
  const paid:Save={...save,owned,stars:{...save.stars,[part.key]:stars},
    duplicateStreak:isNew?0:Math.min(4,save.duplicateStreak+1),
    autoGachaV100:{v:1,owner,count:increment(save.autoGachaV100?.count??0),lastId:id,lastKey:part.key},
    sugorokuReward:{...r,phase:'capsule',autoId:id,capsuleIndex:0,drops:[drop],ownedBefore:save.owned,
      rideStar:undefined,boost:undefined,receipt:undefined}};
  if (part.category==='weapon') {
    const p=progression(paid);
    // Preserve prior workshop levels; a duplicate also grows real AP.
    const prior=p.weaponLevels[part.key]??1;
    const level=Math.min(4,Math.max(stars,prior+Number(!isNew))) as PartStars;
    // V9.1 normalizes dedicated credits to zero on maxed weapons. Move
    // the archived balance to its old common ledger rather than erase it.
    const surplus=level===4?p.weaponCores[part.key]??0:0;
    paid.progressionV91={...p,weaponLevels:{...p.weaponLevels,[part.key]:level},
      ...(surplus?{cores:increment(p.cores,surplus),weaponCores:{...p.weaponCores,[part.key]:0}}:{})};
  }
  return paid;
}
