import { BOARD_EVENTS, boardEventAt, type LuckyValue, type MovementSegment } from './sugoroku-events';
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

type MandatoryGate = typeof BOARD_V3_GATES[number]['id'];
export type BoardEvents = {
  v:1;
  high:number; used:number; bubble:boolean;
  star:boolean; mini:LuckyValue;
  segment:MovementSegment; direction:1|-1; distance:number; smallDie:boolean;
  queued:readonly MandatoryGate[];
};

export type ExpeditionBoard = {
  v:3; pos:number; remaining:number; roll:number; branch:Branch|null;
  phase:'idle'|'moving'|'branch'|'question'|'complete'|'event'|'lucky';
  // Deliberate opt-in: existing v3 tickets replay the old, forward-only graph.
  events?:BoardEvents;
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

export function newEventBoard():ExpeditionBoard {
  return {...newExpeditionBoard(),events:{
    v:1,high:0,used:0,bubble:false,star:false,mini:0,
    segment:'base',direction:1,distance:0,smallDie:false,queued:[],
  }};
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

// Pop mandatory reservations before considering any discretionary landing.
// 'fresh' is true exactly once, at the end of counting a segment. Finishing
// a gate can never offer a detour, even if we are still inside its window.
function settle(s:ExpeditionBoard, e:BoardEvents, fresh:boolean):ExpeditionBoard {
  const [gate,...queued]=e.queued;
  if (gate) return {...s,events:{...e,queued},batch:gate,batchIndex:0,
    phase:gate==='switch'?'branch':'question'};
  if (e.segment==='base') {
    if (fresh) {
      const detour=BOARD_V3_DETOURS.find(d=>d.from<=s.pos && s.pos<=d.to && !s.completedSlots.includes(d.id));
      if (detour) return {...s,events:e,batch:detour.id,batchIndex:0,phase:'question'};
    }
    const tile=boardEventAt(s.pos);
    if (tile && !(e.used & tile.bit)) {
      // This state is written before the animation. No action can re-arm it.
      return {...s,events:{...e,used:e.used|tile.bit},phase:tile.kind==='lucky'?'lucky':'event'};
    }
  }
  return {...s,events:e,phase:'idle'};
}

// (turn, segment, pos) is a pip identity: a slip may revisit a base pip
// during the very same turn. Neither the old die nor its timer is reused.
function eventStep(s:ExpeditionBoard, e:BoardEvents):ExpeditionBoard {
  const pos=s.pos+e.direction, remaining=s.remaining-1;
  if (pos<0 || pos>BOARD_V3_END || remaining<0) return s;
  const high=Math.max(e.high,pos);
  const gate=high>e.high && BOARD_V3_GATES.find(g=>g.pos===high);
  const events={...e,high,queued:gate?[...e.queued,gate.id]:e.queued};
  const moved={...s,pos,remaining,events,
    energy:s.energy+Number(crosses(e.high,high,6)),shards:s.shards+Number(crosses(e.high,high,24))};
  return remaining ? moved : settle(moved,events,true);
}

function extraSegment(s:ExpeditionBoard,e:BoardEvents,delta:number,segment:'forced'|'bonus'):ExpeditionBoard {
  const distance=Math.abs(delta);
  return {...s,phase:'moving',remaining:distance,events:{...e,segment,distance,
    direction:delta<0?-1:1,smallDie:segment==='bonus'}};
}

export function expeditionReducer(s:ExpeditionBoard, a:BoardAction):ExpeditionBoard {
  switch(a.type) {
    case 'roll': {
      if (s.phase!=='idle' || s.pos>=BOARD_V3_GOAL || !isFace(a.value)) return s;
      if (s.events?.bubble && a.value>3) return s;
      const moved:ExpeditionBoard={...s,phase:'moving',roll:a.value,remaining:a.value,
        turn:s.turn+1,rolls:[...s.rolls,a.value]};
      if (!s.events) return moved;
      return {...moved,events:{...s.events,bubble:false,smallDie:s.events.bubble,
        segment:'base',direction:1,distance:a.value}};
    }
    case 'event': {
      if (!s.events || s.phase!=='event' || a.turn!==s.turn || a.pos!==s.pos) return s;
      const tile=boardEventAt(s.pos);
      if (!tile || tile.kind==='lucky' || !(s.events.used & tile.bit)) return s;
      if (tile.delta) return extraSegment(s,s.events,tile.delta,'forced');
      return {...s,phase:'idle',events:{...s.events,bubble:tile.kind==='bubble'}};
    }
    case 'lucky': {
      if (!s.events || s.phase!=='lucky' || a.turn!==s.turn || a.pos!==s.pos) return s;
      if (a.value===0) return {...s,phase:'idle',events:{...s.events,star:true}};
      if (!isFace(a.value) || a.value>3) return s;
      return extraSegment(s,{...s.events,mini:a.value},a.value,'bonus');
    }
    case 'step': {
      // A delayed timer may not spend a pip in the next move, or spend the
      // current pip twice if the renderer falls back midway through its hold.
      if (s.phase!=='moving' || a.turn!==s.turn || a.pos!==s.pos || a.segment!==s.events?.segment) return s;
      if (s.events) return eventStep(s,s.events);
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
      const done:ExpeditionBoard={...advanced,batch:null,batchIndex:0,phase:current.kind==='final'?'complete':'idle'};
      return s.events && done.phase!=='complete' ? settle(done,s.events,false) : done;
    }
    default:return s;
  }
}

// Exhaustive transition test: 39 regular rolls is reachable; no 40th roll.
// The extra die is recorded separately. Even crossing the entire platform
// can take only END + twice the available backward distance in unit pips.
const MAX_EVENT_TURNS=39;
const BACK_STEPS=BOARD_EVENTS.reduce((n,t)=>n+Math.max(0,-t.delta),0);
const REPLAY_LIMIT=MAX_EVENT_TURNS+BOARD_V3_END+2*BACK_STEPS+BOARD_SLOT_IDS.length+1+BOARD_EVENTS.length;

function sameField(value:unknown, saved:unknown):boolean {
  if (Array.isArray(value)) return Array.isArray(saved) && value.length===saved.length && value.every((x,i)=>x===saved[i]);
  if (!value || typeof value!=='object') return saved===value;
  return !!saved && typeof saved==='object' && !Array.isArray(saved) &&
    Object.keys(value).length===Object.keys(saved).length &&
    Object.entries(value).every(([k,v])=>sameField(v,(saved as Record<string,unknown>)[k]));
}

/** Reconstruct, never trust counters, queue, rewards or even the current
 * movement direction. Inputs are limited to the regular faces, branch, and
 * the single lucky choice (including its optional separate face). */
export function readExpeditionBoard(raw:Record<string,unknown>): ExpeditionBoard|undefined {
  const { roll, rolls, turn, pos, remaining, completedSlots, branch }=raw;
  const tagged='events' in raw;
  const events=raw.events as Partial<BoardEvents>|undefined;
  if (tagged && (!events || typeof events!=='object' || Array.isArray(events) || events.v!==1)) return;
  if (raw.v!==3 || !Array.isArray(rolls) || rolls.length>(tagged ? MAX_EVENT_TURNS : BOARD_V3_GOAL) ||
      !rolls.every(isFace) || turn!==rolls.length || roll!==(rolls.at(-1) ?? 0) ||
      typeof pos!=='number' || !Number.isInteger(pos) || pos<0 || pos>BOARD_V3_END ||
      typeof remaining!=='number' || !Number.isInteger(remaining) || remaining<0 || remaining>6 ||
      !Array.isArray(completedSlots) || completedSlots.length>BOARD_SLOT_IDS.length ||
      !completedSlots.every(id=>BOARD_SLOT_IDS.includes(id)) ||
      (branch!==null && branch!=='reward' && branch!=='thrill')) return;

  const matches=(s:ExpeditionBoard) => s.turn===turn &&
    Object.entries(s).every(([key,value])=>sameField(value,raw[key]));
  let s=tagged ? newEventBoard() : newExpeditionBoard();
  for (let i=0; i<=REPLAY_LIMIT; i++) {
    if (matches(s)) return s;
    let action:BoardAction;
    switch(s.phase) {
      case 'idle':
        if (s.turn===rolls.length) return;
        action={type:'roll',value:rolls[s.turn]};
        break;
      case 'moving': action={type:'step',turn:s.turn,pos:s.pos,segment:s.events?.segment}; break;
      case 'event': action={type:'event',turn:s.turn,pos:s.pos}; break;
      case 'lucky':
        if (!events || (!events.star && !events.mini)) return;
        action={type:'lucky',turn:s.turn,pos:s.pos,value:events.star ? 0 : events.mini!};
        break;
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
