import {domains, type Domain} from './cog-catalog';
import {readObservations} from './cog-observations';
import {calibrate} from './cog-calibration';
import type {Phase2Evidence} from './cog-report';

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
  weight: number; sampleCap?: number; days?: number; diversified?: boolean; ceiling?: boolean; exactLevel?: boolean;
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

function estimateArea(domain: Domain, obs: ObservationSet, chronMonths: number|null, label: string,
  probes: readonly Evidence[], precision: boolean, newKakeAxis: boolean) {
  const evidence = obs.evidence.filter(e => e.domain===domain);
  const fitted = evidence.filter(e => e.weight>0);
  const novel=probes.filter(e=>e.domain===domain);
  const play=fitted.filter(e=>!novel.includes(e));
  const bracketed = (rows:readonly Evidence[]) => rows.some(a => a.independent/a.trials>=0.7 &&
    rows.some(b => b.months>a.months && b.independent/b.trials<=0.65));
  const verified=novel.length>=6 || novel.length>=3&&bracketed(novel);
  const independent = sum(evidence,e=>e.independent), trials = sum(evidence,e=>e.trials);
  const sample = (e:Evidence) => Math.min(e.trials,e.sampleCap ?? e.trials);
  const weight = sum(fitted,e=>e.weight*sample(e));
  const squared = sum(fitted,e=>e.weight**2*sample(e));
  const effective = squared ? Math.floor(weight**2/squared+1e-9) : 0;
  const highest = evidence.reduce<Evidence|undefined>((best,e) => !best || e.months>best.months ? e : best,undefined);
  const ceiling = fitted.find(e=>e.ceiling && e.independent>=8 && e.independent/e.trials>=0.85 &&
    !novel.some(n=>n.months>e.months));
  const facts = evidence.map(({label,level,months,guess,trials,independent,transfer,supported,weight,exactLevel}) =>
    ({label,level,trials,independent,transfer,supported,exactLevel,...(effective>=10 && weight>0 ? {months,guess}: {})}));
  const base = {domain,label,tip:domains[domain][1],independent,trials,effective,level:highest?.level ?? null,
    task:highest?.label ?? null,facts,context:obs.context[domain] ?? [],novelN:novel.length};
  const days = fitted.reduce((n,e)=>Math.max(n,e.days ?? 0),0);
  const initialProbe=newKakeAxis&&novel.length>0;
  if (!verified && !initialProbe && novel.length<3 && (effective<10 || (obs.experience && days<3 && !precision))) {
    return {...base,facts:facts.map(({months,guess,...fact})=>fact),tier:'C' as const,band:null,transfer:null};
  }
  const stable = effective>=15 && bracketed(fitted) && !ceiling && fitted.some(e=>e.diversified && (e.days ?? 0)>=3);
  const band = posterior(fitted,chronMonths);
  const hasHelp = fitted.some(e => e.transfer || e.supported);
  const zpdHighMonths = hasHelp ? Math.max(band.highMonths,posterior(fitted,chronMonths,true).highMonths) : null;
  const comparable=novel.length>=3&&sum(play,e=>sample(e))>=10;
  const gap=comparable?Math.log(posterior(play,null).midMonths/posterior(novel,null).midMonths):null;
  const transfer=gap===null?null:gap>0.15?'practicing' as const:
    novel.some(e=>e.independent>0)?'confirmed' as const:null;
  return {...base,tier:verified ? 'A' as const : stable ? 'B' as const : 'B-' as const,transfer,
    band:{...band,zpdHighMonths,ceilingMonths:ceiling ? Math.min(ceiling.months,band.lowMonths) : null}};
}

export function estimateProfile(slot: CogSlot, core: unknown, birthYm: string|null, now: number, reports?:Phase2Evidence) {
  const calibrated=calibrate(slot,readObservations(slot,core,now),reports,now);
  const {combined:obs,probes,notes,style,playPlanningMs,phase2,precisionAreas,kakeTiming}=calibrated;
  const chronMonths = chronologicalMonths(birthYm,jstPeriod(now));
  const labels:Partial<Record<Domain,string>> = slot==='kake' ? {Gq:'定量・演算到達'} :
    slot==='io' ? {Gq:'かずの芽生え',Gwm:'おぼえて探す'} : {};
  const areas = obs.areas.map(domain=>estimateArea(domain,obs,chronMonths,labels[domain] ?? domains[domain][0],probes,
    precisionAreas.has(domain),slot==='kake'&&(['Gf','Gv','Gwm'] as Domain[]).includes(domain)));
  const {milestones,experience,grades,foundationModes} = obs;
  const planned:string[]=[];
  if (slot==='kake'&&!obs.areas.some(d=>d==='Gf'||d==='Gv')) planned.push('非言語図形推理（Gf/Gv）');
  if (slot==='kake'&&!obs.areas.includes('Gwm')) planned.push('記憶スパン（Gwm）');
  return {slot,chronMonths,areas,milestones,experience,grades,foundationModes,planned,notes,style,playPlanningMs,kakeTiming,
    source:phase2?'combined' as const:'passive' as const};
}
export type CogProfile = ReturnType<typeof estimateProfile>;
