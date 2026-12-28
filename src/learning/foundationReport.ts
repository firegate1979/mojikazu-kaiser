import {isKanaLetter, type KanaLetter} from './kanaDictionary';
import type {FoundationResult, FoundationV1, FrozenLesson} from './foundation';
import {kotobaTopic} from './kotoba';
import {validKotobaTopic} from './kotobaTopics';

export type FoundationDay = {events:number; fills:number[]; independent:number[]; numerals:number[]; letters:KanaLetter[]; topics?:number[]};

export function readFoundationDay(value:unknown): FoundationDay|undefined {
  if (!value || typeof value !== 'object') return;
  const raw = value as Partial<FoundationDay>;
  const numbers = (v:unknown, max:number): v is number[] => Array.isArray(v) && v.length <= max &&
    new Set(v).size === v.length && v.every(n => Number.isInteger(n) && n >= 1 && n <= max);
  if (Object.keys(raw).length !== ('topics' in raw ? 6 : 5) || typeof raw.events !== 'number' || !Number.isSafeInteger(raw.events) || raw.events < 1 || raw.events > 999999 || !numbers(raw.fills,9) || !numbers(raw.independent,9) ||
      !numbers(raw.numerals,20) || !Array.isArray(raw.letters) || raw.letters.length > 46 ||
      new Set(raw.letters).size !== raw.letters.length || !raw.letters.every(isKanaLetter) ||
      ('topics' in raw && (!Array.isArray(raw.topics) || raw.topics.length>3 ||
      new Set(raw.topics).size!==raw.topics.length || !raw.topics.every(validKotobaTopic)))) return;
  return {events:raw.events, fills:raw.fills, independent:raw.independent, numerals:raw.numerals, letters:raw.letters,
    ...(raw.topics ? {topics:raw.topics} : {})};
}

export function readFoundationDays(raw:unknown): FoundationV1['days'] {
  if (!raw || typeof raw !== 'object') return;
  const days: NonNullable<FoundationV1['days']> = {};
  for (const [day,value] of Object.entries(raw).sort(([a],[b]) => a.localeCompare(b)).slice(-3)) {
    const summary = readFoundationDay(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && summary) days[day] = summary;
  }
  return days;
}

export function noteFoundationDay(state:FoundationV1, day:string, {plan}:FrozenLesson, result:FoundationResult): FoundationV1 {
  const prior = state.days?.[day] ?? {events:0,fills:[], independent:[], numerals:[], letters:[]};
  const next = {...prior,events:Math.min(999999,prior.events+1)};
  const add = <T>(list:T[], value:T) => [...new Set([...list,value])];
  if (plan.kind === 'fill') {
    const missing = plan.total-plan.held;
    next.fills = add(prior.fills,missing);
    if (result === 'independent' || result === 'filled') next.independent = add(prior.independent,missing);
  } else if (plan.kind === 'kana') next.letters = add(prior.letters,plan.letter);
  else if (plan.kind === 'numeral') {
    if (plan.digit > 0) next.numerals = add(prior.numerals, plan.digit);
  } else if (plan.kind==='kotoba') {
    const topic=kotobaTopic(plan);
    if (topic!==undefined) next.topics=[...(prior.topics??[]).filter(id=>id!==topic),topic].slice(-3);
  } else next.numerals = add(prior.numerals,plan.value);
  return {...state,days:readFoundationDays({...state.days,[day]:next})};
}
