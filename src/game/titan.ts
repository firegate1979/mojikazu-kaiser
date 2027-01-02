import { giantEnergyOf, type GiantEnergy } from './giantTicket';
import type { FightStyle } from '../anim/fightStyles';

export const titans = {
  1: { name:'ヨルカベドン', icon:'🧱', form:'くさびツイン', color:'#ffe877', technique:'そらびらき', attack:'ひかりの かべ' },
  2: { name:'スイコマール', icon:'🌀', form:'わっかハンマー', color:'#ff78c3', technique:'ほしおとし', attack:'ひかりの うず' },
  3: { name:'ヒダマオウ', icon:'☀️', form:'かぜぐるま盾', color:'#ff9a47', technique:'くるりん返し', attack:'ちょうかきゅう' },
} as const;
export const titanIds = [1,2,3] as const;
export type TitanId = typeof titanIds[number];
export type BarrierCount = 0 | 1 | 2 | 3;
export type TitanV1 = {
  v:1;
  met: Partial<Record<TitanId,number>>;
  lost: Partial<Record<TitanId,number>>;
  won: Partial<Record<TitanId,number>>;
  from: Partial<Record<TitanId,number>>;
};
type Progress = { titanV1?:TitanV1; giantEnergy?:GiantEnergy };
export const robotBarrier = [1,.60,.35,.12] as const;
export const giantBarrier = [1,.85,.70,.55] as const;
export const barrierAttack = [.55,.75,1,1.35] as const;

export function readTitan(value:unknown): TitanV1 | undefined {
  if (!value || typeof value !== 'object' || (value as TitanV1).v !== 1) return;
  const raw = value as Partial<TitanV1>;
  const fields = (key:'met'|'lost'|'won'|'from') => {
    const entries: Partial<Record<TitanId,number>> = {};
    for (const id of titanIds) {
      const n = raw[key]?.[id];
      if (typeof n === 'number' && Number.isSafeInteger(n) && n >= 0) entries[id] = n;
    }
    return entries;
  };
  return {v:1, met:fields('met'), lost:fields('lost'), won:fields('won'), from:fields('from')};
}

const learning = (save:Progress) => {
  const {charge,bonus} = giantEnergyOf(save);
  return Math.min(Number.MAX_SAFE_INTEGER,charge+bonus);
};

export function titanBarriers(save:Progress, id:TitanId): BarrierCount {
  if (save.titanV1?.won[id]) return 0;
  const from = save.titanV1?.from[id];
  if (from === undefined) return 3;
  return Math.max(0,Math.min(3,3-Math.floor((learning(save)-from)/10))) as BarrierCount;
}

export function markTitan<T extends Progress>(save:T, id:TitanId, event:'met'|'lost'|'won'): T {
  const previous = save.titanV1 ?? {v:1 as const, met:{}, lost:{}, won:{}, from:{}};
  const counts = previous[event];
  const from = event === 'lost' && previous.from[id] === undefined
    ? {...previous.from,[id]:learning(save)} : previous.from;
  return {...save,titanV1:{...previous,from,[event]:{...counts,[id]:Math.min(Number.MAX_SAFE_INTEGER,(counts[id] ?? 0)+1)}}};
}

export const titanUnlocked = (save:Progress, id:TitanId) =>
  id === 1 || !!save.titanV1?.won[id === 2 ? 1 : 2];

export const counterForm = (id:TitanId, stats:{mechLv:number; weaponLv:number}) =>
  stats.mechLv >= 3 || stats.weaponLv >= 2 ? titans[id].form : undefined;

export const counterStyle = {1:'drill',2:'hammer',3:'thunder'} as const satisfies Record<TitanId,FightStyle>;

export const styleAdvantage = (style:FightStyle, foe:{titan?:TitanId; flyer:boolean; major:boolean; armored:boolean}) => {
  if (foe.titan === 2) return style === 'saber' || style === 'cross' || style === 'hammer';
  if (foe.titan === 1 || foe.armored) return style === 'drill' || style === 'hammer' || style === 'thunder';
  if (foe.flyer) return style === 'lance' || style === 'cannon';
  return foe.major && style === 'beam';
};
