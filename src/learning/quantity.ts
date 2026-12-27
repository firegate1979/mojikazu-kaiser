import type { Question } from './curriculum';
import type { FoundationMode } from './foundation';

export type QuantitySupport = 'counted' | 'hint';
export type CueLevel = 0 | 1 | 2;
const directions = ['objectToNumber', 'numberToObject', 'wordToObject', 'wordToNumber'] as const;
export type QuantityDirection = typeof directions[number];
export type QuantityPlan = {
  kind: 'quantity';
  task: 'count' | 'pods' | 'load';
  value: number;
  choices: number[];
  dots: CueLevel;
  probe?: QuantityDirection;
  flash?: true;
};
const results = ['quantity-match', 'quantity-counted', 'quantity-independent', 'quantity-repaired', 'quantity-loaded', 'quantity-practice'] as const;
export type QuantityResult = typeof results[number];
export const isQuantityResult = (value: unknown): value is QuantityResult => results.some(result => result === value);

type Observation = { session: string; value: number; result: QuantityResult };
type QuantityState = {
  max: 5 | 10;
  dots: CueLevel;
  window: Observation[];
  coverage: Record<QuantityDirection, number[]>;
  lastProbeSession?: string;
};

export const quantityStart: QuantityState = {
  max: 5, dots: 2, window: [],
  coverage: {objectToNumber: [], numberToObject: [], wordToObject: [], wordToNumber: []},
};

const between = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
const level = (n: unknown): n is CueLevel => between(n, 0, 2);
const sessionId = (s: unknown): s is string => typeof s === 'string' && s.length <= 128;
const direction = (d: unknown): d is QuantityDirection => directions.some(key => key === d);

export function readQuantity(raw?: QuantityState): QuantityState | undefined {
  if (!raw) return;
  return {
    max: raw.max === 10 ? 10 : 5,
    dots: level(raw.dots) ? raw.dots : 2,
    window: Array.isArray(raw.window) ? raw.window.filter(o =>
      o && sessionId(o.session) && between(o.value, 1, 20) && isQuantityResult(o.result)).slice(-5) : [],
    coverage: Object.fromEntries(directions.map(d => [d, Array.isArray(raw.coverage?.[d])
      ? [...new Set(raw.coverage[d].filter(n => between(n, 1, 20)))] : []])) as QuantityState['coverage'],
    lastProbeSession: sessionId(raw.lastProbeSession) ? raw.lastProbeSession : undefined,
  };
}

export function validQuantityPlan(plan: QuantityPlan) {
  const {task, value, choices, dots, probe} = plan;
  return between(value, 1, 20) && level(dots) &&
    (task === 'load' ? value <= 10 && choices.length === 0 && probe === undefined
      : (task === 'count' || task === 'pods') && choices.length >= 2 && choices.includes(value) &&
        (probe === undefined || direction(probe) && dots === 0));
}

export function validQuantityChoice(plan: QuantityPlan, choice: unknown) {
  return plan.task === 'load' ? between(choice, 0, 10) && choice !== plan.value
    : typeof choice === 'number' && plan.choices.includes(choice);
}

export type QuantityContext = { session?: string; voice?: boolean; board?: boolean; autoLevel?: number };

export function planQuantity(
  state: QuantityState, policy: FoundationMode, base: Pick<Question, 'kind'>,
  next: () => number, context: QuantityContext = {},
): QuantityPlan | undefined {
  const task = base.kind === 'teens' ? 'count' : base.kind;
  if (task !== 'count' && task !== 'pods' && task !== 'load') return;
  const question = base as {value?: number; constellation?: boolean};
  const min = base.kind === 'teens' ? 11 : state.max === 10 && task !== 'load' ? 6 : 1;
  const max = base.kind === 'teens' ? 20 : state.max;
  const pool = Array.from({length: max - min + 1}, (_, i) => min + i);
  const pick = (items: number[]) => items[Math.floor(next() * items.length)];
  const fresh = pool.filter(n => n !== state.window.at(-1)?.value);
  let value = between(question.value, min, max) && fresh.includes(question.value) ? question.value : pick(fresh);
  let probe: QuantityDirection | undefined;
  if (task !== 'load' && policy === 'auto' && context.session && state.lastProbeSession !== context.session &&
      state.window.some(o => o.result === 'quantity-counted' || o.result === 'quantity-match' || o.result === 'quantity-independent')) {
    const available = context.voice ? directions : directions.slice(0, 2);
    for (const d of available) {
      const missing = pool.filter(n => !state.coverage[d].includes(n));
      if (missing.length && (!probe || missing.length > pool.filter(n => !state.coverage[probe!].includes(n)).length)) probe = d;
    }
    if (probe) value = pick(pool.filter(n => !state.coverage[probe!].includes(n)));
  }
  const choices = task === 'load' ? [] : [value];
  if (choices.length) {
    const nearby = pool.filter(n => n !== value && Math.abs(n - value) < 3);
    const distractor = pick(nearby);
    choices.push(distractor, pick(nearby.filter(n => n !== distractor)));
    for (let i = choices.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [choices[i], choices[j]] = [choices[j], choices[i]];
    }
  }
  const dots = probe ? 0 : policy === 'on' ? 2 : state.dots;
  const flash = task === 'count' && !probe && policy === 'auto' && dots === 0 && !!question.constellation &&
    (context.autoLevel ?? 0) >= 3 && value <= 10;
  return {kind: 'quantity', task, value, choices, dots, ...(probe ? {probe} : {}), ...(flash ? {flash: true} : {})};
}

export function recordQuantity(state: QuantityState, policy: FoundationMode, plan: QuantityPlan, session: string, result: QuantityResult): QuantityState {
  const {value, probe} = plan;
  if (probe) {
    const coverage = result === 'quantity-independent' ? {...state.coverage,
      [probe]: [...new Set([...state.coverage[probe], value])]} : state.coverage;
    const expanded = policy === 'auto' && state.dots === 0 && state.max === 5 &&
      [1, 2, 3, 4, 5].every(n => coverage.objectToNumber.includes(n) && coverage.numberToObject.includes(n));
    return {...state, lastProbeSession: session, coverage, ...(expanded ? {max: 10, window: []} : {})};
  }
  if (result === 'quantity-practice' || plan.task === 'load') return state;
  const wins = (o: Observation) => ['quantity-match', 'quantity-counted', 'quantity-independent'].includes(o.result);
  const window = [...state.window, {session, value, result}].slice(-5);
  if (policy !== 'auto') return {...state, window};
  const pair = window.slice(-2);
  if (pair.length === 2 && new Set(pair.map(o => o.value)).size === 2) {
    if (state.dots < 2 && pair.every(o => o.result === 'quantity-repaired'))
      return {...state, dots: state.dots === 0 ? 1 : 2, window: []};
    if (state.dots > 0 && pair.every(wins))
      return {...state, dots: state.dots === 2 ? 1 : 0, window: []};
  }
  return {...state, window};
}

export function quantityStage(state: QuantityState, policy: FoundationMode) {
  if (policy === 'off') return '通常の出題';
  const range = state.max === 5 ? '1〜5 指差し' : '6〜10 5のまとまり';
  const dots = policy === 'on' ? 2 : state.dots;
  return range + '・' + ['点なし数字', 'うすい点つき数字', '点つき数字'][dots];
}
