import type { BoardAction, Branch, DiceFace } from './sugoroku';

export const BOARD_V3_GOAL = 38;
export const BOARD_V3_END = BOARD_V3_GOAL + 5;
export const BOARD_V3_GATES = [
  { id:'power', pos:2 },
  { id:'switch', pos:8 },
  { id:'maze', pos:14 },
  { id:'middle', pos:20 },
  { id:'rescue', pos:26 },
  { id:'outfit', pos:32 },
  { id:'final', pos:BOARD_V3_GOAL },
] as const;
export const BOARD_V3_DETOURS = [
  { id:'detour-first', from:5, to:7 },
  { id:'detour-second', from:17, to:19 },
  { id:'detour-third', from:29, to:31 },
] as const;

export type BoardGateId = typeof BOARD_V3_GATES[number]['id'] | typeof BOARD_V3_DETOURS[number]['id'] | 'departure';
export const BOARD_SLOT_IDS = [
  'departure', 'power', 'switch', 'maze', 'middle-scan', 'middle-link',
  'rescue', 'outfit', 'final-scan', 'final-charge', 'detour-first', 'detour-second', 'detour-third',
] as const;
export type BoardSlotId = typeof BOARD_SLOT_IDS[number];
export type ExpeditionQuestionKind = 'departure' | 'ordinary' | 'detour' | 'middle' | 'final';
export type ExpeditionChallenge = {
  slotId: BoardSlotId; gate: BoardGateId; kind: ExpeditionQuestionKind; index: 0 | 1; length: 1 | 2;
};

const batches:Record<BoardGateId, {kind:ExpeditionQuestionKind; slots:readonly [BoardSlotId] | readonly [BoardSlotId,BoardSlotId]}> = {
  departure:{kind:'departure', slots:['departure']},
  power:{kind:'ordinary', slots:['power']},
  switch:{kind:'ordinary', slots:['switch']},
  maze:{kind:'ordinary', slots:['maze']},
  middle:{kind:'middle', slots:['middle-scan','middle-link']},
  rescue:{kind:'ordinary', slots:['rescue']},
  outfit:{kind:'ordinary', slots:['outfit']},
  final:{kind:'final', slots:['final-scan','final-charge']},
  'detour-first':{kind:'detour', slots:['detour-first']},
  'detour-second':{kind:'detour', slots:['detour-second']},
  'detour-third':{kind:'detour', slots:['detour-third']},
};

export type ExpeditionBoard = {
  v:3; pos:number; remaining:number; roll:number; branch:Branch|null;
  phase:'idle'|'moving'|'branch'|'question'|'complete';
  solved:number; energy:number; shards:number; rockCleared:false;
  turn:number; rolls:readonly DiceFace[];
  completedSlots:readonly BoardSlotId[];
  batch:BoardGateId|null; batchIndex:0|1;
};

export function newExpeditionBoard():ExpeditionBoard {
  return {v:3, pos:0, remaining:0, roll:0, branch:null, phase:'question',
    solved:0, energy:0, shards:0, rockCleared:false,
    turn:0, rolls:[], completedSlots:[], batch:'departure', batchIndex:0};
}

const isFace = (n:unknown): n is DiceFace =>
  typeof n==='number' && Number.isInteger(n) && n>=1 && n<=6;
const crosses = (from:number, to:number, pos:number) => from<pos && pos<=to;

export function expeditionChallenge(s:ExpeditionBoard):ExpeditionChallenge|undefined {
  if (s.phase!=='question' || !s.batch) return;
  const batch = batches[s.batch];
  const slotId = batch.slots[s.batchIndex];
  if (!slotId) return;
  return {slotId, gate:s.batch, kind:batch.kind, index:s.batchIndex, length:batch.slots.length};
}

export function expeditionReducer(s:ExpeditionBoard, a:BoardAction):ExpeditionBoard {
  switch(a.type) {
    case 'roll':
      if (s.phase!=='idle' || s.pos>=BOARD_V3_GOAL || !isFace(a.value)) return s;
      return {...s, phase:'moving', roll:a.value, remaining:a.value, turn:s.turn+1, rolls:[...s.rolls,a.value]};
    case 'step': {
      // A delayed timer may not spend a pip in the next move, or spend the
      // current pip twice if the renderer falls back midway through its hold.
      if (s.phase!=='moving' || a.turn!==s.turn || a.pos!==s.pos) return s;
      const pos=s.pos+1, remaining=s.remaining-1;
      if (remaining>0) return {...s,pos,remaining};
      const from=pos-s.roll;
      const gate=BOARD_V3_GATES.find(g=>crosses(from,pos,g.pos))?.id;
      // Six pips at most, and the next gate is always six further on. A
      // detour only occupies otherwise free landings and never carries over.
      const detour=gate ? undefined : BOARD_V3_DETOURS.find(d=>
        d.from<=pos && pos<=d.to && !s.completedSlots.includes(d.id))?.id;
      const batch=gate ?? detour ?? null;
      return {...s, pos, remaining, batch, batchIndex:0,
        energy:s.energy+Number(crosses(from,pos,6)), shards:s.shards+Number(crosses(from,pos,24)),
        phase:gate==='switch' ? 'branch' : batch ? 'question' : 'idle'};
    }
    case 'choose':
      if (s.phase!=='branch' || s.batch!=='switch' || (a.branch!=='reward' && a.branch!=='thrill')) return s;
      return {...s, branch:a.branch, phase:'question', energy:s.energy+Number(a.branch==='reward')};
    case 'solve': {
      const current=expeditionChallenge(s);
      if (!current || a.index!==s.solved || a.slotId!==current.slotId) return s;
      const completedSlots=[...s.completedSlots,current.slotId];
      const advanced={...s, completedSlots, solved:completedSlots.length};
      if (current.index===0 && current.length===2) return {...advanced,batchIndex:1};
      return {...advanced, batch:null, batchIndex:0, phase:current.kind==='final'?'complete':'idle'};
    }
    default:return s;
  }
}

/** Validate by replaying a bounded exact path, including intermediate states
 * before a result is drawn, after each pip, and after each step of a boss.
 * With a fixed face history and branch, all other choices are deterministic. */
export function readExpeditionBoard(raw:Record<string,unknown>): ExpeditionBoard|undefined {
  const { roll, rolls, turn, pos, remaining, completedSlots, branch }=raw;
  if (raw.v!==3 || !Array.isArray(rolls) || rolls.length>BOARD_V3_GOAL ||
      !rolls.every(isFace) || turn!==rolls.length || roll!==(rolls.at(-1) ?? 0) ||
      typeof pos!=='number' || !Number.isInteger(pos) || pos<0 || pos>BOARD_V3_END ||
      typeof remaining!=='number' || !Number.isInteger(remaining) || remaining<0 || remaining>6 ||
      !Array.isArray(completedSlots) || completedSlots.length>BOARD_SLOT_IDS.length ||
      !completedSlots.every(id=>BOARD_SLOT_IDS.includes(id)) ||
      (branch!==null && branch!=='reward' && branch!=='thrill')) return;

  const matches=(s:ExpeditionBoard) => s.turn===turn &&
    Object.entries(s).every(([k,v])=>{
      const x=raw[k];
      return Array.isArray(v)
        ? Array.isArray(x) && v.length===x.length && v.every((item,i)=>item===x[i])
        : x===v;
    });
  let s=newExpeditionBoard();
  // Including one proposal for each pip, each roll, each slot and the branch.
  for (let i=0; i<=BOARD_V3_END+BOARD_V3_GOAL+BOARD_SLOT_IDS.length+1; i++) {
    if (matches(s)) return s;
    let action:BoardAction;
    switch(s.phase) {
      case 'idle':
        if (s.turn===rolls.length) return;
        action={type:'roll',value:rolls[s.turn]};
        break;
      case 'moving': action={type:'step',turn:s.turn,pos:s.pos}; break;
      case 'branch':
        if (!branch) return;
        action={type:'choose',branch};
        break;
      case 'question': action={type:'solve',index:s.solved,slotId:expeditionChallenge(s)!.slotId}; break;
      case 'complete':return;
    }
    const next=expeditionReducer(s,action);
    if (next===s) return;
    s=next;
  }
}
