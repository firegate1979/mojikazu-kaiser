import {domains, type Domain} from './cog-catalog';
import {readObservations} from './cog-observations';

export const cogSlots = ['ao','riku','kake','io'] as const;
export type CogSlot = typeof cogSlots[number];

export const minMonths = 12;
export const maxMonths = 144;
const anchorSigma = 0.08;
const responseScale = 0.12;
const ages = Array.from({length:maxMonths-minMonths+1}, (_,i) => Math.log(minMonths+i));

export type Evidence = {
  domain: Domain; label: string; level: string; months: number; guess: number;
  independent: number; trials: number; transfer?: number; supported?: number;
  weight: number; sampleCap?: number; days?: number; diversified?: boolean; ceiling?: boolean;
};
export type Milestone = {id:string; label:string; total:number; retained:number; practicing:number};
export type ObservationSet = {
  areas: readonly Domain[];
  evidence: Evidence[];
  context: Partial<Record<Domain, string[]>>;
  milestones: Milestone[];
  experience?: {label:string; rounds:number; level:number|null}[];
  grades?: Milestone[];
  foundationModes?: {numbers:string; kana:string};
};

export const validBirthYm = (value: unknown): value is string =>
  typeof value === 'string' && value.length === 7 && /^(?:201[5-9]|202[0-9]|2030)-(?:0[1-9]|1[0-2])$/.test(value);

export function jstPeriod(now: number) {
  return new Date(now + 9 * 3600000).toISOString().slice(0,7);
}
export function chronologicalMonths(birthYm: unknown, period: string) {
  if (!validBirthYm(birthYm)) return null;
  const months = (Number(period.slice(0,4)) - Number(birthYm.slice(0,4))) * 12
    + Number(period.slice(5,7)) - Number(birthYm.slice(5,7));
  return months < 0 ? null : months;
}

export function responseProbability(theta: number, anchorMonths: number, guess: number) {
  return guess + (1-guess) / (1 + Math.exp(-(theta - Math.log(anchorMonths)) / responseScale));
}

export function posterior(evidence: readonly Evidence[], chronMonths: number|null, assisted = false) {
  const prior = chronMonths === null ? null : Math.log(Math.max(1, chronMonths));
  const logWeights = ages.map(theta => {
    let value = prior === null ? 0 : -0.5 * ((theta-prior)/0.22)**2;
    for (const e of evidence) {
      const p = responseProbability(theta,e.months,e.guess);
      const successes = e.independent + (assisted ? 0.85*(e.transfer ?? 0) + 0.5*(e.supported ?? 0) : 0);
      value += e.weight * (successes*Math.log(p) + (e.trials-successes)*Math.log1p(-p));
    }
    return value;
  });
  const max = Math.max(...logWeights);
  const weights = logWeights.map(v => Math.exp(v-max));
  const total = weights.reduce((a,b) => a+b,0);
  // Use asymmetric equal-tailed 80% posteriors on the truncated grid. Stretch
  // each side in log space to allow for uncertainty in the provisional anchor.
  function percentile(q:number) {
    let sum = 0;
    for (let i=0;i<weights.length;i++) {
      sum += weights[i]/total;
      if (sum >= q) return ages[i];
    }
    return ages.at(-1)!;
  }
  const mid = percentile(0.5);
  const halfWidth = (q:number) => Math.hypot(percentile(q)-mid,1.282*anchorSigma);
  const month = (v:number) => Math.max(minMonths,Math.min(maxMonths,Math.round(Math.exp(v))));
  return {
    lowMonths:month(mid-halfWidth(0.1)),
    midMonths:month(mid),
    highMonths:month(mid+halfWidth(0.9)),
  };
}

const sum = (rows: readonly Evidence[], value: (e:Evidence)=>number) => rows.reduce((n,e) => n+value(e),0);

function estimateArea(domain: Domain, obs: ObservationSet, chronMonths: number|null, label: string) {
  const evidence = obs.evidence.filter(e => e.domain===domain);
  const fitted = evidence.filter(e => e.weight>0);
  const independent = sum(evidence,e=>e.independent), trials = sum(evidence,e=>e.trials);
  const sample = (e:Evidence) => Math.min(e.trials,e.sampleCap ?? e.trials);
  const weight = sum(fitted,e=>e.weight*sample(e));
  const squared = sum(fitted,e=>e.weight**2*sample(e));
  const effective = squared ? Math.floor(weight**2/squared+1e-9) : 0;
  const highest = evidence.reduce<Evidence|undefined>((best,e) => !best || e.months>best.months ? e : best,undefined);
  const ceiling = fitted.find(e=>e.ceiling && e.independent>=8 && e.independent/e.trials>=0.85);
  const facts = evidence.map(({label,level,months,guess,trials,independent,transfer,supported,weight}) =>
    ({label,level,trials,independent,transfer,supported,...(effective>=10 && weight>0 ? {months,guess}: {})}));
  const base = {domain,label,tip:domains[domain][1],independent,trials,effective,level:highest?.level ?? null,
    task:highest?.label ?? null,facts,context:obs.context[domain] ?? []};
  const days = fitted.reduce((n,e)=>Math.max(n,e.days ?? 0),0);
  if (effective<10 || (obs.experience && days<3)) return {...base,facts:facts.map(({months,guess,...fact})=>fact),tier:'C' as const,band:null};
  const bracketed = fitted.some(a => a.independent/a.trials>=0.7 &&
    fitted.some(b => b.months>a.months && b.independent/b.trials<=0.65));
  const stable = effective>=15 && bracketed && !ceiling && fitted.some(e=>e.diversified && (e.days ?? 0)>=3);
  const band = posterior(fitted,chronMonths);
  const hasHelp = fitted.some(e => e.transfer || e.supported);
  const zpdHighMonths = hasHelp ? Math.max(band.highMonths,posterior(fitted,chronMonths,true).highMonths) : null;
  return {...base,tier:stable ? 'B' as const : 'B-' as const,
    band:{...band,zpdHighMonths,ceilingMonths:ceiling ? Math.min(ceiling.months,band.lowMonths) : null}};
}

export function estimateProfile(slot: CogSlot, core: unknown, birthYm: string|null, now: number) {
  const obs = readObservations(slot,core,now);
  const chronMonths = chronologicalMonths(birthYm,jstPeriod(now));
  const labels:Partial<Record<Domain,string>> = slot==='kake' ? {Gq:'定量・演算到達'} :
    slot==='io' ? {Gq:'かずの芽生え',Gwm:'おぼえて探す'} : {};
  const areas = obs.areas.map(domain=>estimateArea(domain,obs,chronMonths,labels[domain] ?? domains[domain][0]));
  const {milestones,experience,grades,foundationModes} = obs;
  return {slot,chronMonths,areas,milestones,experience,grades,foundationModes,
    planned:slot==='kake' ? ['非言語図形推理（Gf/Gv）','記憶スパン（Gwm）'] : []};
}
export type CogProfile = ReturnType<typeof estimateProfile>;
