import type { MovementSegment, LuckyValue } from './sugoroku-events';
export {
  BOARD_EVENTS, boardEventAt, type BoardEvent, type BoardEventKind, type MovementSegment, type LuckyValue,
} from './sugoroku-events';
import {
  BOARD_V3_END, BOARD_V3_GOAL, expeditionChallenge, expeditionReducer, newExpeditionBoard,
  readExpeditionBoard, type BoardSlotId, type ExpeditionBoard, type ExpeditionQuestionKind,
} from './sugoroku-v3';
export {
  BOARD_SLOT_IDS, BOARD_V3_DETOURS, BOARD_V3_END, BOARD_V3_GATES, BOARD_V3_GOAL,
  newEventBoard, type BoardGateId, type BoardSlotId, type ExpeditionBoard, type ExpeditionChallenge, type BoardEvents,
} from './sugoroku-v3';

// 盤面は確定した出目と操作を入力にする。時刻、乱数、問題デッキ、永続化は画面側で扱う。
export type Branch = 'reward' | 'thrill';
export type BoardPhase = 'idle' | 'moving' | 'branch' | 'rock' | 'repair' | 'mist'
  | 'express' | 'charge' | 'gift' | 'question' | 'complete' | 'event' | 'lucky';

type CommonBoard = {
  pos: number;
  remaining: number;
  roll: number;
  branch: Branch | null;
  phase: BoardPhase;
  solved: number; // 全行程での解答済み数。出題中は次に受理する0始まりの番号。
  energy: number;
  shards: number;
  rockCleared: boolean;
};
type LegacyBoard = CommonBoard & { v: 1 };
type DistanceBoard = CommonBoard & {
  v: 2;
  turn: number;
  middleDone: boolean;
  /** Set on the landing that crosses 18. Cleared on the next landing. */
  mistNext: boolean;
};
export type BoardState = LegacyBoard | DistanceBoard | ExpeditionBoard;
export type BoardAction =
  | { type: 'roll'; value: number }
  | { type: 'step'; turn?: number; pos?: number; segment?: MovementSegment }
  | { type: 'event'; turn: number; pos: number }
  | { type: 'lucky'; turn: number; pos: number; value: LuckyValue }
  | { type: 'choose'; branch: Branch }
  | { type: 'resume' }
  | { type: 'solve'; index: number; slotId?: BoardSlotId };

const GOAL = 18; // v1 only
const FORK = 8, MIDDLE = 16, MIST = 18, PLATFORM = 32;
export const boardGoal = (s:BoardState) => s.v===1 ? GOAL : s.v===3 ? BOARD_V3_GOAL : PLATFORM;
export const boardEnd = (s:BoardState) => s.v===1 ? GOAL : s.v===3 ? BOARD_V3_END : PLATFORM + 5;
export const isGoal = (s:BoardState) => s.pos>=boardGoal(s) && s.remaining===0;

const stops = {
  reward: [2, 4, 6, 8, 8, 10, 12, 14, 16, GOAL],
  thrill: [2, 4, 6, 8, 8, 12, 12, 14, 16, GOAL],
};

export function questionCount(pos: number, branch: Branch | null): number {
  return stops[branch ?? 'reward'].filter(p => p === pos).length;
}

export function newBoard(version:3):ExpeditionBoard;
export function newBoard(version?:BoardState['v']):BoardState;
export function newBoard(version:BoardState['v']=2):BoardState {
  if (version===3) return newExpeditionBoard();
  const base:CommonBoard = {
    pos:0, remaining:0, roll:0, branch:null, phase:'idle',
    solved:0, energy:0, shards:0, rockCleared:false,
  };
  return version===1 ? {v:1,...base} : {v:2,...base,turn:0,middleDone:false,mistNext:false};
}

export type DiceFace = 1 | 2 | 3 | 4 | 5 | 6;
export function isDiceFace(value:number):value is DiceFace {
  return Number.isInteger(value) && value>=1 && value<=6;
}
export function rollDie(rng:()=>number=Math.random, faces:2|3|6=6):DiceFace {
  const sample=rng();
  if (!(sample>=0)) return 1;
  return Math.min(faces,1+Math.floor(sample*faces)) as DiceFace;
}
export const inDiceMist = (s:BoardState) => s.v===1 ? s.pos===9
  : s.v===2 && s.mistNext && (s.phase==='idle' || s.phase==='moving');
export function diceFaceLimit(s:BoardState):2|3|6 {
  if (s.v===1) return inDiceMist(s) ? 2 : 3;
  if (s.v===2) return inDiceMist(s) ? 3 : 6;
  // The saved face consumes the bubble; the animation still shows three sides.
  if (s.phase==='idle') return s.events?.bubble ? 3 : 6;
  return s.phase==='lucky' || s.events?.smallDie ? 3 : 6;
}

/** Regular die history stays intact during a turbo, slip or separate mini roll. */
export const movementLength = (s:BoardState) => s.v===3 && s.events ? s.events.distance : s.roll;

export type QuestionKind = ExpeditionQuestionKind | 'supplement';
export const currentBoardChallenge=(s:BoardState) => s.v===3 ? expeditionChallenge(s) : undefined;

/** Legacy v2 uses warmups; the v3 final boss always has its own two rounds. */
export function goalQuestionCount(s:BoardState) {
  if (!isGoal(s)) return 0;
  return s.v===1 ? 1 : s.v===3 ? 2 : 1+Math.max(0,8-s.turn);
}
export function questionKind(s:BoardState):QuestionKind|undefined {
  if (s.phase!=='question') return;
  if (s.v===3) return currentBoardChallenge(s)?.kind;
  if (isGoal(s)) return s.v===2 && s.solved<7 ? 'supplement' : 'final';
  if (s.v===1 ? s.pos===8 : s.pos>=MIDDLE && !s.middleDone) return 'middle';
  return 'ordinary';
}

/** Index is local to this battle. The legacy v2 warmup and final are separate batches. */
export function questionBatch(s:BoardState):{index:number;length:1|2} {
  if (s.v===3) {
    const q=currentBoardChallenge(s);
    return q ? {index:q.index,length:q.length} : {index:0,length:1};
  }
  if (s.v===1 && s.phase==='question' && questionCount(s.pos,s.branch)===2) {
    return { index:s.solved-stops[s.branch??'reward'].indexOf(s.pos), length:2 };
  }
  if (s.v===2 && questionKind(s)==='supplement') {
    return {index:s.solved-(s.turn-1),length:s.turn===6?2:1};
  }
  return {index:0,length:1};
}
export type DiceMark = { pos: number; count: number; kind: 'die' | 'bonus'; reached: boolean };

export function diceOrigin(value: unknown, s: BoardState): number | undefined {
  // Every modern step belongs to one immutable segment, even on the extended
  // platform. Missing presentation metadata can be reconstructed exactly.
  if (s.v!==1) {
    if (s.phase==='idle' || s.phase==='complete' || !isDiceFace(s.roll)) return;
    const sign=s.v===3 && s.events ? s.events.direction : 1;
    return s.pos + sign*(s.remaining-movementLength(s));
  }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 ||
      value >= GOAL || !isDiceFace(s.roll) || s.phase === 'idle' || s.phase === 'complete') return;
  const arrived = s.phase === 'repair' ? 7 : s.pos;
  if (value > arrived) return;
  const original = Math.min(s.roll, GOAL - value);
  const bonus = value < 11 && arrived >= 11 ? s.energy : 0;
  if (original + bonus - (arrived - value) !== s.remaining) return;
  return value;
}

// v2 and v3 show all pips throughout the leg. Only v1 can interrupt a roll and
// resume it later; its express steps are not numbered as extra dice pips.
export function diceLeg(s: BoardState, origin: number, includeReached = true): DiceMark[] {
  if (!isDiceFace(s.roll) || s.phase !== 'moving') return [];
  if (s.v!==1) {
    if (origin!==diceOrigin(origin,s)) return [];
    const marks:DiceMark[]=[];
    const events=s.v===3 ? s.events : undefined;
    const length=movementLength(s), sign=events?.direction ?? 1;
    for (let count=1;count<=length;count++) {
      const pos=origin+sign*count, reached=count<=length-s.remaining;
      if (!reached || includeReached) marks.push({pos,count,kind:events?.segment==='forced'?'bonus':'die',reached});
    }
    return marks;
  }
  if (origin > s.pos) return [];
  const finish = Math.min(GOAL, origin + s.roll);
  const mark = (pos: number, reached: boolean): DiceMark => pos <= finish
    ? { pos, count:pos-origin, kind:'die', reached }
    : { pos, count:pos-finish, kind:'bonus', reached };
  const marks: DiceMark[] = [];
  if (includeReached && s.pos > origin) marks.push(mark(s.pos, true));
  let next:BoardState = s;
  while (next.phase === 'moving' && next.pos < GOAL) {
    next = boardReducer(next, { type:'step' });
    marks.push(mark(next.pos, false));
  }
  return marks;
}

function depart(s: LegacyBoard): LegacyBoard {
  return { ...s, phase: s.remaining > 0 ? 'moving' : 'idle' };
}

// 駅やイベントは「到着時」に処理。再開時に報酬や急行を二重加算しない。
function arrive(s: LegacyBoard): LegacyBoard {
  const a = { ...s, pos: s.pos + 1, remaining: s.remaining - 1 };
  if (stops[a.branch ?? 'reward'][a.solved] === a.pos) return { ...a, phase: 'question' };
  switch (a.pos) {
    case 5: return { ...a, phase: 'branch' };
    case 7:
      if (a.branch === 'thrill') return a.rockCleared ? depart(a) : { ...a, phase: 'rock' };
      return { ...a, phase: 'charge', energy: a.energy + 1 };
    case 3: return { ...a, phase: 'charge', energy: a.energy + 1 };
    case 9: return { ...a, phase: 'mist' };
    case 11: return { ...a, phase: 'express', remaining: a.remaining + a.energy };
    case 13: return { ...a, phase: 'gift', shards: a.shards + 1 };
    default: return depart(a);
  }
}

// All v2 effects happen after the last counted step. A branch choice may be
// followed by a question on the same square; neither changes the distance.
function landing(s:DistanceBoard):DistanceBoard {
  // Nine ordinary questions, plus exactly one middle and one final boss.
  // Reserving both slots before 16 handles even sixteen consecutive ones.
  const due = isGoal(s) || (!s.middleDone && s.pos>=MIDDLE) || s.solved<(s.middleDone?10:9);
  return {...s,phase:due?'question':'idle'};
}

function distanceReducer(s:DistanceBoard,a:BoardAction):DistanceBoard {
  switch (a.type) {
    case 'roll': {
      if (s.phase!=='idle' || !isDiceFace(a.value) || a.value>diceFaceLimit(s)) return s;
      return {...s,turn:s.turn+1,phase:'moving',roll:a.value,remaining:a.value};
    }
    case 'step': {
      if (s.phase!=='moving') return s;
      const pos=s.pos+1, remaining=s.remaining-1;
      if (remaining) return {...s,pos,remaining};
      const crosses=(n:number)=>pos-s.roll<n && n<=pos;
      const arrived={...s,pos,remaining,mistNext:crosses(MIST),
        energy:s.energy+Number(crosses(6)), shards:s.shards+Number(crosses(24))};
      // First crossing of 8 necessarily ends at 8…13, before the tracks split.
      return crosses(FORK) ? {...arrived,phase:'branch'} : landing(arrived);
    }
    case 'choose':
      if (s.phase!=='branch' || (a.branch!=='reward' && a.branch!=='thrill')) return s;
      return landing({...s,branch:a.branch,energy:s.energy+Number(a.branch==='reward')});
    case 'solve': {
      if (s.phase!=='question' || a.index!==s.solved) return s;
      const kind=questionKind(s);
      return {...s,solved:s.solved+1,middleDone:s.middleDone || kind==='middle',
        phase:kind==='supplement'?'question':kind==='final'?'complete':'idle'};
    }
    default: return s;
  }
}

export function boardReducer(s: BoardState, a: BoardAction): BoardState {
  if (s.v===3) return expeditionReducer(s,a);
  if (s.v===2) return distanceReducer(s,a);
  // v1 UI uses a two-sided roll at 9, but pre-v7.1 saves can contain a three
  // there. Retain the historical graph and all interrupted question stops.
  switch (a.type) {
    case 'roll':
      if (s.phase !== 'idle' || !Number.isInteger(a.value) || a.value < 1 || a.value > 3) return s;
      return { ...s, phase: 'moving', roll: a.value, remaining: Math.min(a.value, GOAL - s.pos) };
    case 'step':
      return s.phase === 'moving' ? arrive(s) : s;
    case 'choose':
      if (s.phase !== 'branch' || (a.branch !== 'reward' && a.branch !== 'thrill')) return s;
      return depart({ ...s, branch: a.branch });
    case 'resume':
      switch (s.phase) {
        // 6で再出題せず、7までの復旧には出目を使わない。
        case 'rock': return { ...s, phase: 'repair', pos: 6, rockCleared: true };
        case 'repair': return depart({ ...s, pos: 7 });
        case 'charge': case 'mist': case 'express': case 'gift': return depart(s);
        default: return s;
      }
    case 'solve': {
      if (s.phase !== 'question' || a.index !== s.solved) return s;
      const next = { ...s, solved: s.solved + 1 };
      if (s.pos === GOAL) return { ...next, phase: 'complete' };
      return stops[s.branch ?? 'reward'][next.solved] === s.pos ? next : depart(next);
    }
    default: return s;
  }
}

// 出目・分岐以外は決定的。小さな有限グラフを初回だけ生成し、
// 位置と問題番号の不整合や、未到達の報酬/残り歩数を含む保存を弾く。
function reachableBoards(): BoardState[] {
  const queue = [newBoard(1)];
  const seen = new Set<string>();
  for (const s of queue) {
    const actions: BoardAction[] = s.phase === 'idle'
      ? [1, 2, 3].map(value => ({ type: 'roll', value }))
      : s.phase === 'branch' ? [{ type: 'choose', branch: 'reward' }, { type: 'choose', branch: 'thrill' }]
      : s.phase === 'moving' ? [{ type: 'step' }]
      : s.phase === 'question' ? [{ type: 'solve', index: s.solved }]
      : [{ type: 'resume' }];
    for (const action of actions) {
      const next = boardReducer(s, action);
      if (next === s) continue;
      const key = JSON.stringify(next);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return queue;
}

let reachable:BoardState[]|undefined;

// The v2 graph is larger than v1. Store only distinct ready-to-roll states
// (the last face is overwritten by the next roll). To validate a save, replay
// exactly its last roll, not a permissive list of field bounds and not every
// possible route through 32 squares.
const starts:DistanceBoard[][]=[];
function round(s:DistanceBoard,value:number,choice:Branch, match?:(s:DistanceBoard)=>boolean) {
  let a=distanceReducer(s,{type:'roll',value});
  if (a===s) return;
  while (true) {
    if (match?.(a)) return a;
    if (a.phase==='moving') a=distanceReducer(a,{type:'step'});
    else if (a.phase==='branch') a=distanceReducer(a,{type:'choose',branch:choice});
    else if (a.phase==='question') a=distanceReducer(a,{type:'solve',index:a.solved});
    else return match ? undefined : a;
  }
}
function startsFor(turn:number) {
  starts[0] ??= [newBoard(2) as DistanceBoard];
  while (starts.length<=turn) {
    const row:DistanceBoard[]=[];
    const seen=new Set<string>();
    for (const s of starts[starts.length-1]) {
      for (let value=1;value<=diceFaceLimit(s);value++) {
        const fork=!s.branch && s.pos+value>=FORK;
        for (const choice of fork?['reward','thrill'] as const:['reward'] as const) {
          const a=round(s,value,choice)!;
          if (a.phase!=='idle') continue;
          const key=JSON.stringify({...a,roll:0});
          if (!seen.has(key)) { seen.add(key);row.push(a); }
        }
      }
    }
    starts.push(row);
  }
  return starts[turn];
}
export function readBoard(value:unknown):BoardState|undefined {
  if (!value || typeof value!=='object' || Array.isArray(value)) return;
  const raw=value as Record<string,unknown>;
  if (raw.v!==3 && 'events' in raw) return;
  const matches=(s:BoardState)=>Object.entries(s).every(([k,v])=>raw[k]===v);
  if (raw.v===1) {
    reachable ??= reachableBoards();
    const match=reachable.find(matches);
    return match && {...match};
  }
  if (raw.v===3) return readExpeditionBoard(raw);
  if (raw.v!==2) return;
  const {turn,pos,remaining,roll}=raw;
  if (turn===0) {
    const start=newBoard(2);
    return matches(start)?start:undefined;
  }
  if (typeof turn!=='number' || !Number.isInteger(turn) || turn<1 || turn>PLATFORM ||
      typeof pos!=='number' || typeof remaining!=='number' || typeof roll!=='number' || !isDiceFace(roll)) return;
  const from=pos+remaining-roll;
  if (!Number.isInteger(from) || from<0 || from>=PLATFORM || from<turn-1) return;
  for (const s of startsFor(turn-1)) {
    if (s.pos!==from) continue;
    const match=round(s,roll,raw.branch==='thrill'?'thrill':'reward',matches);
    if (match) return match;
  }
}
