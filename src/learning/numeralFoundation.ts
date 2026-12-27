export const numeralDigits = [6, 7, 8, 9, 5, 2, 10, 0] as const;
export type NumeralDigit = typeof numeralDigits[number];
type Level = 0 | 1 | 2 | 3;
export type DigitProgress = {level: Level; slip?: true; session?: string; mastered?: true};
export type NumeralProgress = {
  digits: Partial<Record<NumeralDigit, DigitProgress>>;
  recent?: NumeralDigit;
};
export type NumeralPlan = {kind: 'numeral'; digit: NumeralDigit; level: Level; choices: number[]};
const results = ['numeral-explored', 'numeral-independent', 'numeral-supported', 'numeral-unavailable'] as const;
export type NumeralResult = typeof results[number];
export const isNumeralResult = (value: unknown): value is NumeralResult => results.some(result => result === value);
export const numeralStart: NumeralProgress = {digits: {}};
const isDigit = (n: unknown): n is NumeralDigit => numeralDigits.some(digit => digit === n);
const isLevel = (n: unknown): n is Level => n === 0 || n === 1 || n === 2 || n === 3;
const ready = (state: NumeralProgress, digit: NumeralDigit) => (state.digits[digit]?.level ?? 0) >= 2;
export const numeralRangeReady = (state: NumeralProgress) => numeralDigits.slice(0, 4).every(digit => ready(state, digit));
export const numeralsMastered = (state: NumeralProgress) => numeralDigits.every(digit => state.digits[digit]?.mastered);

export function readNumerals(value: unknown): NumeralProgress {
  const raw = value as Partial<NumeralProgress> | undefined;
  const digits: NumeralProgress['digits'] = {};
  for (const digit of numeralDigits) {
    const record = raw?.digits?.[digit];
    if (!record || !isLevel(record.level)) continue;
    digits[digit] = {level: record.level, ...(record.level >= 2 && record.slip === true ? {slip: true} : {}),
      ...(record.level === 3 && typeof record.session === 'string' && record.session.length <= 128 ? {session: record.session} : {}),
      ...(record.level === 3 && record.mastered === true ? {mastered: true} : {})};
  }
  return {digits, ...(isDigit(raw?.recent) ? {recent: raw.recent} : {})};
}

export function validNumeralPlan(p: NumeralPlan) {
  return isDigit(p.digit) && isLevel(p.level) && Array.isArray(p.choices) &&
    (p.level === 0 ? p.choices.length === 0 : p.choices.length === 3 &&
      new Set(p.choices).size === 3 && p.choices.includes(p.digit) &&
      p.choices.every(n => Number.isInteger(n) && n >= 0 && n <= 10));
}

const gates: Partial<Record<NumeralDigit, NumeralDigit>> = {9: 6, 2: 5, 0: 10};
const distant = {6: [1, 4], 7: [3, 5], 8: [2, 4], 9: [1, 4], 5: [1, 8], 2: [1, 7], 10: [5, 8], 0: [2, 7]};
const similar = {6: [9, 7], 7: [1, 8], 8: [3, 7], 9: [6, 8], 5: [2, 4], 2: [5, 3], 10: [0, 1], 0: [10, 1]};

export function planNumeral(state: NumeralProgress, next: () => number, session?: string): NumeralPlan {
  const pending = numeralDigits.filter(digit => !state.digits[digit]?.mastered);
  // Keep the two unfinished digits already in play before introducing another.
  const started = pending.filter(digit => state.digits[digit]);
  const eligible = pending.slice(0, 2).filter(digit => {
    const gate = gates[digit];
    return !state.digits[digit] && (gate === undefined || ready(state, gate));
  });
  const active = [...started, ...eligible].slice(0, 2);
  const fresh = active.filter(digit => !session || state.digits[digit]?.session !== session);
  const pool = fresh.length ? fresh : active.length ? active : numeralDigits;
  const digit = active.length ? pool.find(digit => digit !== state.recent) ?? pool[0]
    : numeralDigits[(numeralDigits.indexOf(state.recent ?? 0) + 1) % numeralDigits.length];
  const level = state.digits[digit]?.level ?? 0;
  const low = Math.min(8, Math.max(0, digit - 1));
  const choices = level === 0 ? [] : level === 1 ? [digit, ...distant[digit]]
    : level === 2 ? [low, low + 1, low + 2] : [digit, ...similar[digit]];
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return {kind: 'numeral', digit, level, choices};
}

export function recordNumeral(state: NumeralProgress, plan: NumeralPlan, session: string, result: NumeralResult): NumeralProgress {
  const {digit, level} = plan;
  const prior = state.digits[digit] ?? {level: 0};
  if (result === 'numeral-unavailable' || prior.level !== level) return state;
  const next = (record: DigitProgress) => ({digits: {...state.digits, [digit]: record}, recent: digit});
  // Review keeps graduation intact.
  if (prior.mastered) return {...state, recent: digit};
  if (level === 0) return result === 'numeral-explored' ? next({level: 1}) : state;
  if (result === 'numeral-independent') {
    if (level < 3) return next({level: level === 1 ? 2 : 3});
    return next({level: 3, session, ...(prior.session && prior.session !== session ? {mastered: true} : {})});
  }
  if (result !== 'numeral-supported') return state;
  if (prior.slip && level >= 2) return next({level: level === 3 ? 2 : 1});
  return next({...prior, ...(level >= 2 ? {slip: true} : {})});
}
