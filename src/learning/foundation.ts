import type { PilotId } from '../game/pilotProfiles';
import { isKanaLetter, type KanaLetter } from './kanaDictionary';
import { readFoundationDays, type FoundationDay } from './foundationReport';
import { readFoundationRevisions, type FoundationRevisions } from './foundationRemote';
import type { Question } from './curriculum';
import {isKotobaResult, planKotoba, validKotobaPlan, type KotobaPlan, type KotobaResult, type KotobaV1} from './kotoba';
import {isQuantityResult, planQuantity, quantityStart, readQuantity, recordQuantity, validQuantityChoice, validQuantityPlan,
  type QuantityContext, type QuantityPlan, type QuantityResult, type QuantitySupport} from './quantity';

import {isKanaResult, kanaStage, kanaStart, kanaTitles, planKana, readKana, readKanaAttempt, recordKana, validKanaPlan,
  type KanaAttempt, type KanaPlan, type KanaProgress, type KanaResult} from './kanaFoundation';

import {isNumeralResult, numeralRangeReady, numeralStart, numeralsMastered, planNumeral, readNumerals, recordNumeral, validNumeralPlan,
  type NumeralPlan, type NumeralProgress, type NumeralResult} from './numeralFoundation';

export const foundationModes = ['auto', 'on', 'off'] as const;
export type FoundationMode = typeof foundationModes[number];
export type FoundationDomain = 'numbers' | 'kana';
type Stage = 'A' | 'B' | 'B-fade' | 'B-number' | 'C1' | 'C2' | 'legacy';
type Probe = 'objectToNumber' | 'numberToObject' | 'ten';
type FillResult = 'filled' | 'independent' | 'short' | 'spill' | 'visible' | 'retry';
type Observation = {session: string; total: number; held: number; result: FillResult};
export type FoundationPlan =
  | {kind: 'fill'; stage: Exclude<Stage, 'legacy'>; total: number; held: number; choices: number[]; dots: 0 | 1 | 2}
  | QuantityPlan | KanaPlan | NumeralPlan | KotobaPlan
  | {kind: 'probe'; probe: Probe; value: number; choices: number[]; check?: true};
export type FrozenLesson = {id: string; plan: FoundationPlan; source: string; firstChoice?: number; support?: QuantitySupport; initial?: number; presented?: number; fixed?: boolean; kanaAttempt?: KanaAttempt};
export type FoundationResult = FillResult | 'probe-correct' | QuantityResult | KanaResult | NumeralResult | KotobaResult;
export type FoundationV1 = {
  v: 1; owner: PilotId; policy: Record<FoundationDomain, FoundationMode>;
  stage: Stage; total: number; window: Observation[]; recovery: number;
  coverage: Record<Probe, number[]>; kana: Record<string, number>;
  kanaProgress?: KanaProgress;
  lastKana?: {lesson: FrozenLesson; result: KanaResult};
  numerals?: NumeralProgress;
  lastNumeral?: {lesson: FrozenLesson; result: NumeralResult};
  quantity?: ReturnType<typeof readQuantity>;
  lessons: Partial<Record<'board' | 'practice', FrozenLesson>>;
  days?: Record<string, FoundationDay>;
  remote?: FoundationRevisions;
  review?: {numbers?:boolean; kana?:KanaLetter|null};
  last?: {lesson: FrozenLesson; result: FoundationResult};
  lastKotobaId?: string;
};

const stages = ['A','B','B-fade','B-number','C1','C2','legacy'] as const;
const results = ['filled','independent','short','spill','visible','retry'] as const;
const probes = ['objectToNumber','numberToObject','ten'] as const;
const integer = (x: unknown, min: number, max: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;
const mode = (x: unknown): x is FoundationMode => foundationModes.some(m => m === x);

export function newFoundation(owner: PilotId): FoundationV1 {
  const initial = owner === 'ao' ? 'auto' : 'off';
  return {v: 1, owner, policy: {numbers: initial, kana: initial}, stage: 'A', total: 3, window: [],
    recovery: 0, coverage: {objectToNumber: [], numberToObject: [], ten: []}, kana: {}, lessons: {}};
}

export function foundationMode(state: FoundationV1 | undefined, owner: PilotId | undefined, domain: FoundationDomain) {
  return state?.owner === owner && state ? state.policy[domain] : owner === 'ao' ? 'auto' : 'off';
}

export function readFoundation(value: unknown, owner: PilotId | undefined): FoundationV1 | undefined {
  const raw = value as Partial<FoundationV1> | undefined;
  if (!raw || raw.v !== 1 || raw.owner !== owner || !owner) return;
  const base = newFoundation(owner);
  const lesson = (x: FrozenLesson | undefined): FrozenLesson | undefined => {
    if (!x || typeof x.id !== 'string' || x.id.length > 128 || typeof x.source !== 'string' || x.source.length > 48) return;
    const p = x.plan;
    if (p?.kind === 'kotoba') return validKotobaPlan(p) ? {id:x.id,plan:p,source:x.source,
      ...(x.firstChoice===0?{firstChoice:0}:{}),...(x.support==='hint'?{support:'hint'}:{})} : undefined;
    if (p?.kind === 'kana') return validKanaPlan(p) ? {...x,firstChoice:undefined,support:undefined,kanaAttempt:readKanaAttempt(x.kanaAttempt,p)} : undefined;
    if (p?.kind === 'numeral') return validNumeralPlan(p) ? {...x,
      firstChoice: x.firstChoice !== undefined && p.choices.includes(x.firstChoice) ? x.firstChoice : undefined,
      support: x.support === 'hint' ? x.support : undefined} : undefined;
    if (!p || !Array.isArray(p.choices) || p.choices.length > 3 || new Set(p.choices).size !== p.choices.length ||
      !p.choices.every(n => integer(n, 1, p.kind === 'quantity' ? 20 : 10))) return;
    const hasChoice = p.kind === 'quantity' ? validQuantityChoice(p,x.firstChoice) : p.choices.includes(x.firstChoice??0);
    const normalized={...x,firstChoice:hasChoice?x.firstChoice:undefined,
      ...(x.support==='counted'||x.support==='hint'?{support:x.support}:{support:undefined})};
    if (p.kind === 'quantity' && validQuantityPlan(p)) return normalized;
    if (p.kind === 'probe' && probes.includes(p.probe) && p.choices.length >= 2 && p.choices.includes(p.value)) return normalized;
    if (p.kind === 'fill' && stages.includes(p.stage) && integer(p.total, 3, 10) && integer(p.held, 1, p.total - 1) &&
      integer(p.dots, 0, 2) && (p.stage === 'A' ? p.choices.length === 0 : p.choices.length >= 2 && p.choices.includes(p.total - p.held))) return normalized;
  };
  return {...base,
    policy: {numbers: mode(raw.policy?.numbers) ? raw.policy.numbers : base.policy.numbers,
      kana: mode(raw.policy?.kana) ? raw.policy.kana : base.policy.kana},
    stage: stages.includes(raw.stage as Stage) ? raw.stage! : 'A',
    total: integer(raw.total, 3, 10) ? raw.total : 3,
    recovery: integer(raw.recovery, 0, 2) ? raw.recovery : 0,
    window: Array.isArray(raw.window) ? raw.window.filter(o => o && typeof o.session === 'string' && o.session.length <= 128 &&
      integer(o.total, 3, 10) && integer(o.held, 1, o.total - 1) && results.includes(o.result)).slice(-5) : [],
    coverage: Object.fromEntries(probes.map(p => [p, Array.isArray(raw.coverage?.[p])
      ? [...new Set(raw.coverage![p].filter(n => integer(n, 1, 10)))].slice(0, 10) : []])) as FoundationV1['coverage'],
    kana: Object.fromEntries(Object.entries(raw.kana ?? {}).filter(([k,n]) => /^[ぁ-ゖ]$/u.test(k) && integer(n, 1, 2))),
    lessons: {board: lesson(raw.lessons?.board), practice: lesson(raw.lessons?.practice)},
    ...(raw.days ? {days:readFoundationDays(raw.days)} : {}),
    ...(typeof raw.lastKotobaId==='string'&&raw.lastKotobaId.length<=128?{lastKotobaId:raw.lastKotobaId}:{}),
    ...(raw.remote ? {remote:readFoundationRevisions(raw.remote)} : {}),
    ...(raw.review ? {review:{numbers:raw.review.numbers === true,
      kana:isKanaLetter(raw.review.kana) ? raw.review.kana : null}} : {}),
    ...(raw.kanaProgress ? {kanaProgress: readKana(raw.kanaProgress)} : {}),
    lastKana: raw.lastKana?.lesson?.plan?.kind==='kana' && isKanaResult(raw.lastKana.result) && lesson(raw.lastKana.lesson)
      ? {lesson:lesson(raw.lastKana.lesson)!,result:raw.lastKana.result} : undefined,
    ...(raw.numerals ? {numerals: readNumerals(raw.numerals)} : {}),
    lastNumeral: raw.lastNumeral?.lesson?.plan?.kind === 'numeral' && isNumeralResult(raw.lastNumeral.result) && lesson(raw.lastNumeral.lesson)
      ? {lesson: lesson(raw.lastNumeral.lesson)!, result: raw.lastNumeral.result} : undefined,
    ...(raw.quantity ? {quantity: readQuantity(raw.quantity)} : {}),
    last: lesson(raw.last?.lesson) && (raw.last!.result === 'probe-correct' || isQuantityResult(raw.last!.result) ||
      results.some(result => result === raw.last!.result)) ? {lesson:lesson(raw.last!.lesson)!,result:raw.last!.result} : undefined,
  };
}

export const foundationNumber = (q: Pick<Question, 'kind'>) =>
  q.kind === 'compose' || q.kind === 'complement' || q.kind === 'load' || q.kind === 'teens' || q.kind === 'count' || q.kind === 'pods';

export function supportedKana(q: Question | undefined, owner: PilotId, state?: FoundationV1): Question | undefined {
  const policy = foundationMode(state, owner, 'kana');
  if (q?.kind !== 'read' || policy === 'off' || q.support) return q;
  return {...q, support: true, prompt: `「${q.value}」を つかまえよう！`};
}

function qualified(window: Observation[], facts: number, totals = false) {
  const wins = window.filter(o => o.result === 'independent');
  return wins.length >= 4 && new Set(wins.map(o => o.session)).size >= 2 &&
    new Set(wins.map(o => totals ? o.total + ':' + o.held : o.total - o.held)).size >= facts;
}

function missingProbe(state: FoundationV1): {probe: Probe; value: number} | undefined {
  const {stage, total, coverage, window} = state;
  if (stage === 'B' && qualified(window, 2)) {
    const value = [1,2,3].find(n => !coverage.objectToNumber.includes(n));
    if (value) return {probe: 'objectToNumber', value};
  }
  if (stage === 'B-number' && total === 5 && qualified(window, 2)) {
    for (const probe of ['objectToNumber', 'numberToObject'] as const) {
      const value = [1,2,3,4,5].find(n => !coverage[probe].includes(n));
      if (value) return {probe, value};
    }
  }
  if (stage === 'C2' && total === 10 && qualified(window, 3, true) && !coverage.ten.includes(10)) return {probe: 'ten', value: 10};
}

function shuffle(items: number[], next: () => number) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function planLesson(owner: PilotId, state: FoundationV1 | undefined, base: Pick<Question, 'kind'>, seed: number,
  context?: QuantityContext & {kotoba?:KotobaV1; kotobaBoard?:boolean; wordMastered?:boolean}): FoundationPlan | undefined {
  const kanaEnabled=foundationMode(state,owner,'kana')!=='off';
  if (context?.kotobaBoard && owner==='riku' && !kanaEnabled && context.wordMastered && base.kind==='word') {
    const visit=context.kotoba?.boardWord??0;
    if (visit%2===0) return planKotoba(context.kotoba,'reading',seed,state?.kanaProgress,undefined,
      {advanced:true,...(visit%4===2?{storyVisit:Math.floor(visit/4)}:{})});
  }
  if (context?.kotobaBoard && owner==='ao' && kanaEnabled) {
    const progress = context.kotoba;
    const domain = base.kind==='story' ? (progress?.boardStory??0)%2 ? 'dialogue' : 'listen'
      : base.kind==='trace' ? 'writing' : base.kind==='word' && !((progress?.boardWord??0)%2) ? 'reading' : undefined;
    if(domain) return planKotoba(progress,domain,seed,state?.kanaProgress,undefined,{kanaEnabled});
  }
  if (base.kind === 'read') {
    const policy = foundationMode(state, owner, 'kana');
    if (policy === 'off') return;
    let kanaSeed = (seed ^ 0x4b616e61) >>> 0;
    const current = state?.owner===owner ? state : undefined;
    return planKana(current?.kanaProgress ?? kanaStart, policy,
      () => ((kanaSeed = (Math.imul(kanaSeed,1664525)+1013904223)>>>0) / 2 ** 32), context?.session, current?.review?.kana);
  }
  if (base.kind==='teens' && 'smallStepV133' in base && base.smallStepV133) return;
  const policy = foundationMode(state, owner, 'numbers');
  if (policy === 'off' || !foundationNumber(base)) return;
  const current = state ?? newFoundation(owner);
  let {stage} = current;
  const {total,recovery} = current;
  seed = (seed ^ 0x536c6f74) >>> 0;
  const next = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 2 ** 32);
  const numerals = current.numerals ?? numeralStart;
  if (context?.board && context.voice && (base.kind === 'count' || base.kind === 'pods' ||
    ((base.kind === 'complement' || base.kind === 'compose') && next() < 0.5))) {
    if (!numeralsMastered(numerals) || next() < 0.25) return planNumeral(numerals, next, context.session);
  }
  const quantity = unlockedQuantity(current.quantity ?? quantityStart, numerals);
  if (current.review?.numbers && policy === 'auto') {
    const value = Math.min(5,Math.max(1,quantity.window.at(-1)?.value ?? 3));
    return {kind:'probe',probe:'objectToNumber',value,choices:shuffle(value > 3 ? [value-2,value-1,value] : [1,2,3],next),check:true};
  }
  // Graduated: every number theme is the ordinary one again.
  if (stage === 'legacy' && policy === 'auto') return;
  if (base.kind === 'count' || base.kind === 'pods' || base.kind === 'load' || (base.kind === 'teens' && stage === 'legacy'))
    return planQuantity(quantity, policy, base, next, context);
  const probe = !recovery && policy === 'auto' && (!context?.session || context.session !== quantity.lastProbeSession)
    ? missingProbe(current) : undefined;
  if (probe) {
    const value = probe.value;
    return {kind: 'probe', ...probe, choices: shuffle(value === 10 ? [8,9,10] : value > 3 ? [value-2,value-1,value] : [1,2,3], next)};
  }
  if (policy === 'on' && stage !== 'A') stage = 'B';
  if (stage === 'legacy') return;
  if (stage !== 'A' && recovery >= 2) stage = 'A';
  else if (recovery && (stage === 'C1' || stage === 'C2')) stage = 'B-number';
  const sizes = stage !== 'A' && total <= 5 ? [3,4,5] : [total];
  const facts = sizes.flatMap(t => {
    const limit = stage === 'C1' || stage === 'C2' || t >= 6 ? 3 : t===3&&stage==='A'&&!current.window.length?1:2;
    return Array.from({length: Math.min(t-1,limit)}, (_, i) => [t,t-i-1] as const);
  });
  const last = current.last?.lesson.plan;
  const fresh = facts.filter(([t,h]) => last?.kind !== 'fill' || t !== last.total || h !== last.held);
  const pool = fresh.length ? fresh : facts;
  const [t,h] = pool[Math.floor(next() * pool.length)];
  const m = t-h;
  const options = stage === 'A' ? [] : stage === 'B' && !recovery && current.window.length < 2 && m < 3 ? [1,2] : [1,2,3];
  if(stage==='C2'&&h>3) options[options.findIndex(n=>n!==m)]=h;
  const dots = stage === 'A' || stage === 'B' || (t >= 6 && !current.window.length && stage === 'B-number') ? 2
    : stage === 'B-fade' || recovery ? 1 : 0;
  return {kind: 'fill', stage, total: t, held: h, choices: shuffle(options, next), dots};
}

export function energyPlacement(total: number, held: number, selected: number) {
  const missing = total - held;
  return {placed: Math.min(selected, missing), open: Math.max(missing - selected, 0), spill: Math.max(selected - missing, 0)};
}

export function commitFoundation(state: FoundationV1, lesson: FrozenLesson, session: string, result: FoundationResult): FoundationV1 {
  if (state.last?.lesson.id === lesson.id) return state;
  const plan = lesson.plan;
  if (plan.kind==='kotoba') {
    return !isKotobaResult(result) || state.lastKotobaId===lesson.id ? state : {...state,lastKotobaId:lesson.id};
  }
  if (isKotobaResult(result)) return state;
  if (plan.kind === 'kana') {
    if (!isKanaResult(result) || state.lastKana?.lesson.id===lesson.id) return state;
    const review = plan.letter === state.review?.kana ? {...state.review,kana:null} : state.review;
    return {...state, ...(review ? {review} : {}), lastKana:{lesson,result},
      kanaProgress:recordKana(state.kanaProgress ?? kanaStart,plan,session,result,state.policy.kana)};
  }
  if (plan.kind === 'numeral') {
    if (!isNumeralResult(result) || state.lastNumeral?.lesson.id === lesson.id) return state;
    const numerals = recordNumeral(state.numerals ?? numeralStart, plan, session, result);
    const quantity = unlockedQuantity(state.quantity ?? quantityStart, numerals);
    return {...state, numerals, quantity, lastNumeral: {lesson, result}};
  }
  if (isKanaResult(result) || isNumeralResult(result)) return state;
  const s = {...state, last: {lesson, result}};
  if (plan.kind === 'quantity') {
    if (!isQuantityResult(result)) return state;
    const quantity = recordQuantity(state.quantity ?? quantityStart, state.policy.numbers, plan, session, result);
    if (plan.probe === 'objectToNumber' || plan.probe === 'numberToObject')
      s.coverage = {...s.coverage, [plan.probe]: quantity.coverage[plan.probe].reduce(
        (covered, n) => covered.includes(n) ? covered : [...covered, n], s.coverage[plan.probe])};
    return {...s, quantity};
  }
  if (isQuantityResult(result)) return state;
  if (plan.kind === 'probe') {
    if (plan.check) return {...s,review:{...state.review,numbers:false}};
    const quantity = state.quantity ?? quantityStart;
    s.quantity = {...quantity, lastProbeSession: session};
    if (result === 'probe-correct') {
      s.coverage = {...s.coverage, [plan.probe]: [...new Set([...s.coverage[plan.probe],plan.value])]};
      if (plan.probe !== 'ten') {
        const direction = plan.probe;
        s.quantity.coverage = {...quantity.coverage, [direction]: [...new Set([...quantity.coverage[direction], plan.value])]};
      }
    }
  } else {
    const practice = plan.stage === 'A';
    const recover = state.recovery;
    const previous = state.last?.result;
    if (!practice && result !== 'independent' && previous && ['short','spill','visible','retry'].includes(previous))
      s.recovery = Math.min(2,recover+1);
    if (recover && ((result === 'independent' && previous === 'independent') || (practice && previous === 'filled')))
      s.recovery = Math.max(0,recover-1);
    const fadedEntry = plan.stage === 'B-number' && plan.dots > 0;
    if (!recover && result !== 'probe-correct') {
      s.window = [...s.window,{session,total:plan.total,held:plan.held,result:fadedEntry && result === 'independent' ? 'filled' : result}].slice(-5);
      if (s.stage === 'A' && s.window.length < 3) s.total = Math.min(5,s.total+1);
    }
  }
  if (s.recovery || state.recovery) return s;
  const advance = (stage: Stage, total = s.total): FoundationV1 => ({...s,stage,total,window:[]});
  switch(s.stage) {
    case 'A': return s.window.length >= 3 && new Set(s.window.map(o => o.total + ':' + o.held)).size >= 2 ? advance('B',5) : s;
    case 'B': return s.policy.numbers === 'auto' && qualified(s.window,2) && !missingProbe(s) ? advance('B-fade') : s;
    case 'B-fade': return qualified(s.window,2) ? advance('B-number') : s;
    case 'B-number':
      if (!qualified(s.window,2) || missingProbe(s)) return s;
      return s.total < 10 ? advance('B-number',s.total+1) : advance('C1');
    case 'C1': return qualified(s.window,3,true) ? advance('C2') : s;
    case 'C2': return qualified(s.window,3,true) && !missingProbe(s) ? advance('legacy') : s;
    default: return s;
  }
}

export function unlockedQuantity(quantity: typeof quantityStart, numerals: NumeralProgress) {
  return quantity.max === 5 && numeralRangeReady(numerals) ? {...quantity, max: 10 as const} : quantity;
}

export function foundationStage(state: FoundationV1, domain: FoundationDomain) {
  const policy = state.policy[domain];
  if (policy === 'off') return '通常の出題';
  if (domain === 'kana') {
    const levels = Object.values(state.kanaProgress?.letters ?? {}).map(record=>record.level);
    const stage = kanaStage(Math.min(policy==='on'?2:8,Math.max(0,...levels)));
    return stage + ' ' + kanaTitles[stage];
  }
  if (state.stage === 'legacy' && policy === 'auto') return 'あといくつ：10の補数';
  const hint = state.stage === 'A' || state.recovery >= 2 ? '空席装填'
    : policy === 'on' || state.stage === 'B' || state.stage === 'B-fade' ? '点つき予想カード'
    : state.stage === 'B-number' ? '数字カード' : 'かくれた空席';
  return 'あといくつ：' + (state.stage === 'A' ? state.total : state.total <= 5 ? '3〜5' : state.total) + '枠 ' + hint;
}
