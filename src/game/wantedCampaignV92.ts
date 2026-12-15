import { WANTED_HP } from './enemyAI';

export const WANTED_CARD = 15;
export const wantedBosses = [
  { id:1, name:'こうてつアーム', card:WANTED_CARD, hp:WANTED_HP },
  { id:2, name:'つばさガード', card:20, hp:88 },
  { id:3, name:'ほしぞらキング', card:26, hp:104 },
] as const;
export type BossId = typeof wantedBosses[number]['id'];
export type Assist = 'normal' | 'slow' | 'together';
type Count = { reflect:number; weak:number };
type Observations = Record<Assist, Count>;
type Encounter = {
  hp:number; scans:number; reflected:boolean; breached:boolean; defeated:boolean;
  bossId?:BossId; partBreakBits?:number;
};
type Clear = Encounter & { bossId:BossId; hp:0; defeated:true };

// Active (or most recently defeated) rival stays flat for v9.1. Never copy a
// whole save into the log. Only the preceding, consecutive victories are stored.
export type WantedProgress = Encounter & {
  mode:Assist;
  completed?:Clear[];
  observations?:Observations;
};
function count(value:unknown, max=9999) {
  return typeof value==='number' && Number.isSafeInteger(value) && value>0 && value<=max ? value : 0;
}
function counts(input?:Partial<Count>):Count {
  return { reflect:count(input?.reflect), weak:count(input?.weak) };
}
function observations(input?:Partial<Observations>):Observations {
  return { normal:counts(input?.normal), slow:counts(input?.slow), together:counts(input?.together) };
}
function encounter(raw:Partial<Encounter>, id:BossId):Encounter {
  const defeated = raw.defeated === true && raw.hp === 0;
  const breached = defeated || raw.breached === true;
  const max = wantedBosses[id-1].hp;
  const bits = breached ? count(raw.partBreakBits,7) : 0;
  return {
    ...(id===1 ? {} : {bossId:id}),
    hp: defeated ? 0 : count(raw.hp,max) || max,
    scans:count(raw.scans,99),
    reflected:breached || raw.reflected===true, breached, defeated,
    ...(bits ? {partBreakBits:bits} : {}),
  };
}

export function readWanted(input:unknown):WantedProgress {
  const raw = input && typeof input==='object' ? input as Partial<WantedProgress> : {};
  const mode = raw.mode==='slow' || raw.mode==='together' ? raw.mode : 'normal';
  const completed:Clear[] = [];
  if (Array.isArray(raw.completed)) {
    for (const id of [1,2] as const) {
      const row = raw.completed[id-1];
      if (row?.bossId!==id || row.hp!==0 || row.defeated!==true) break;
      completed.push({...encounter(row,id),bossId:id,hp:0,defeated:true});
    }
  }
  const id = wantedBosses[completed.length].id;
  // A malformed or locked target cannot inherit HP, broken parts or a victory.
  const same = (raw.bossId===undefined ? 1 : raw.bossId)===id;
  return {
    ...encounter(same ? raw : {},id), mode,
    ...(completed.length ? {completed} : {}),
    ...(raw.observations ? {observations:observations(raw.observations)} : {}),
  };
}
export function wantedBoss(progress:unknown) {
  return wantedBosses[(readWanted(progress).bossId ?? 1)-1];
}
export function wantedTarget(progress:unknown) {
  const notes=readWanted(progress);
  const index=(notes.bossId ?? 1)-1+Number(notes.defeated);
  return index<wantedBosses.length ? wantedBosses[index] : null;
}
export function wantedEntries(progress:unknown) {
  const notes=readWanted(progress);
  const current=notes.bossId ?? 1;
  return wantedBosses.map(({id,name,card,hp:max})=>{
    const record=id===current ? notes : notes.completed?.[id-1];
    return {
      id, name, card, max, hp:record?.hp ?? max, partBreakBits:record?.partBreakBits ?? 0,
      unlocked:id<=current+Number(notes.defeated), defeated:record?.defeated ?? false,
    };
  });
}
export function wantedObservations(progress:unknown):Observations {
  return readWanted(progress).observations ?? observations();
}
export function wantedMedals(progress:unknown) {
  const notes=readWanted(progress);
  const log=[...(notes.completed ?? []),notes];
  return {
    reflect:log.some(row=>row.reflected) || Object.values(notes.observations ?? {}).some(row=>row.reflect>0),
    break:log.some(row=>!!row.partBreakBits),
    defeat:log.some(row=>row.defeated),
  };
}

/** A knockout stays on its own screen. Advance only on launching the next rival. */
export function launchWanted(notes:WantedProgress, requested?:BossId):WantedProgress | null {
  const target=wantedTarget(notes);
  if (!target || (requested!==undefined && target.id!==requested)) return null;
  if (!notes.defeated) return notes;
  const {mode,observations,completed=[],...record}=notes;
  const clear:Clear={...record,bossId:notes.bossId ?? 1,hp:0,defeated:true};
  return { ...encounter({},target.id),mode,completed:[...completed,clear],...(observations ? {observations} : {}) };
}

// Called only after accepting a tap. Never infer a normal-mode success from
// an old badge or from switching assistance off just before that tap.
export function observe(notes:WantedProgress, wanted:boolean, observedMode:Assist, event:keyof Count, bit=0):WantedProgress {
  const seen=observations(notes.observations);
  const row=seen[observedMode];
  row[event]=Math.min(9999,row[event]+1);
  return {
    ...notes, observations:seen,
    ...(wanted ? {reflected:true} : {}),
    ...(wanted && event==='weak' ? {breached:true,partBreakBits:(notes.partBreakBits ?? 0)|bit} : {}),
  };
}
export function nextPlate(notes:WantedProgress) {
  return ([1,2,4] as const).find(bit=>!(bit & (notes.partBreakBits ?? 0))) ?? 0;
}
