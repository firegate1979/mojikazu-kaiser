// 盤面は出目だけを入力にする。時刻、乱数、問題デッキ、永続化は画面側で扱う。
export type Branch = 'reward' | 'thrill';
export type BoardPhase = 'idle' | 'moving' | 'branch' | 'rock' | 'repair' | 'mist'
  | 'express' | 'charge' | 'gift' | 'question' | 'complete';

export type BoardState = {
  v: 1;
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
export type BoardAction =
  | { type: 'roll'; value: number }
  | { type: 'step' }
  | { type: 'choose'; branch: Branch }
  | { type: 'resume' }
  | { type: 'solve'; index: number };

const GOAL = 18;
const stops = {
  reward: [2, 4, 6, 8, 8, 10, 12, 14, 16, GOAL],
  thrill: [2, 4, 6, 8, 8, 12, 12, 14, 16, GOAL],
};

export function questionCount(pos: number, branch: Branch | null): number {
  return stops[branch ?? 'reward'].filter(p => p === pos).length;
}

export function newBoard(): BoardState {
  return {
    v: 1, pos: 0, remaining: 0, roll: 0, branch: null, phase: 'idle',
    solved: 0, energy: 0, shards: 0, rockCleared: false,
  };
}

export type DiceFace = 1 | 2 | 3;
export function isDiceFace(value: number): value is DiceFace {
  return value === 1 || value === 2 || value === 3;
}
export function rollDie(rng: () => number = Math.random, faces: 2 | 3 = 3): DiceFace {
  const n = rng();
  return faces === 2 ? n < .5 ? 1 : 2 : n < 1 / 3 ? 1 : n < 2 / 3 ? 2 : 3;
}

// Only the save's optional presentation metadata changes. v7.0 states (including
// a possible three rolled at 9) must remain playable without changing the board graph.
export const inDiceMist = (s: BoardState) => s.pos === 9;
export type DiceMark = { pos: number; count: number; kind: 'die' | 'bonus'; reached: boolean };

export function diceOrigin(value: unknown, s: BoardState): number | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 ||
      value >= GOAL || !isDiceFace(s.roll) || s.phase === 'idle' || s.phase === 'complete') return;
  const arrived = s.phase === 'repair' ? 7 : s.pos;
  if (value > arrived) return;
  const original = Math.min(s.roll, GOAL - value);
  const bonus = value < 11 && arrived >= 11 ? s.energy : 0;
  if (original + bonus - (arrived - value) !== s.remaining) return;
  return value;
}

// Preview is read-only and stops at the first actual station/event. Never duplicate
// dispatch or guess the active branch. Express moves are visibly distinct from dice pips.
export function diceLeg(s: BoardState, origin: number, includeReached = true): DiceMark[] {
  if (!isDiceFace(s.roll) || s.phase !== 'moving' || origin > s.pos) return [];
  const finish = Math.min(GOAL, origin + s.roll);
  const mark = (pos: number, reached: boolean): DiceMark => pos <= finish
    ? { pos, count:pos-origin, kind:'die', reached }
    : { pos, count:pos-finish, kind:'bonus', reached };
  const marks: DiceMark[] = [];
  if (includeReached && s.pos > origin) marks.push(mark(s.pos, true));
  let next = s;
  while (next.phase === 'moving' && next.pos < GOAL) {
    next = boardReducer(next, { type:'step' });
    marks.push(mark(next.pos, false));
  }
  return marks;
}

function depart(s: BoardState): BoardState {
  return { ...s, phase: s.remaining > 0 ? 'moving' : 'idle' };
}

// 駅やイベントは「到着時」に処理。再開時に報酬や急行を二重加算しない。
function arrive(s: BoardState): BoardState {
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

export function boardReducer(s: BoardState, a: BoardAction): BoardState {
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
  const queue = [newBoard()];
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

let reachable: BoardState[] | undefined;
const fields = Object.keys(newBoard()) as (keyof BoardState)[];
export function readBoard(value: unknown): BoardState | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const raw = value as Partial<BoardState>;
  if (raw.v !== 1) return;
  reachable ??= reachableBoards();
  const match = reachable.find(s => fields.every(k => s[k] === raw[k]));
  return match && { ...match };
}
