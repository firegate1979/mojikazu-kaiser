import {createBalanceQuestion,balanceCorrect,type BalanceQuestion} from '../learning/balance';
import {createFoldQuestion,foldCorrect,type FoldQuestion} from '../learning/fold';
import type {ProgressLevel} from './progressSettings';
import {readShareObservations,recordShareObservation,shareAutoLevel,type ShareObservation} from './sharePractice';

export type Tier2Kind='balance'|'fold';
export type Tier2Question=BalanceQuestion|FoldQuestion;
export type Tier2Mode='tilt'|'unit'|'transitive'|'equal'|'overlap'|'mirror'|'unfold';
export type Tier2Input={id:string;choice?:number;assisted?:true;wrong?:true};
export type Tier2Exercise={v:1;seed:number;serial:number;level:ProgressLevel;forced?:ProgressLevel;avoid:string[];
  smallStepV133?:true;progress?:Tier2Input;pending?:{first:boolean};answered?:true};
type Counts={independent:number;supported:number};
export type Tier2Observations=Partial<Record<ProgressLevel,ShareObservation & {byMode?:Partial<Record<Tier2Mode,Counts>>}>>;
const modes={balance:['tilt','unit','transitive','equal'],fold:['overlap','mirror','unfold']} as const;
const levels=[1,2,3,4] as const;
const isLevel=(n:unknown):n is ProgressLevel=>n===1||n===2||n===3||n===4;
const object=(n:unknown):n is Record<string,unknown>=>!!n&&typeof n==='object'&&!Array.isArray(n);
const safeCount=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
export const isTier2=(q:{kind:string}|undefined):q is Tier2Question=>q?.kind==='balance'||q?.kind==='fold';
export const tier2AttemptId=(kind:Tier2Kind,e:Tier2Exercise)=>kind+':'+e.serial.toString(36);
export const tier2AutoLevel=shareAutoLevel;

export function tier2QuestionFor(kind:Tier2Kind,e:Tier2Exercise):Tier2Question {
  let state=e.seed;
  const rng=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/0x100000000;};
  return kind==='balance'?createBalanceQuestion(e.level,rng,new Set(e.avoid)):createFoldQuestion(e.level,rng,new Set(e.avoid),e.smallStepV133);
}
const correct=(q:Tier2Question,value:unknown)=>q.kind==='balance'?balanceCorrect(q,value):foldCorrect(q,value);
export function cleanTier2Input(q:Tier2Question,value:unknown,prior?:Tier2Input):Tier2Input|undefined {
  if(!object(value)||value.id!==q.id||(value.choice!==undefined&&!correct(q,value.choice)))return;
  const matched=prior?.id===q.id?prior:undefined;
  const choice=(value.choice??matched?.choice) as number|undefined;
  return {id:q.id,...(choice!==undefined?{choice}:{}),
    ...(value.assisted===true||matched?.assisted?{assisted:true}:{}),
    ...(value.wrong===true||matched?.wrong?{wrong:true}:{})};
}
export const tier2Solved=(q:Tier2Question,v?:Tier2Input)=>v?.id===q.id&&correct(q,v.choice);
export function newTier2Exercise(kind:Tier2Kind,old:Tier2Exercise|undefined,level:ProgressLevel,
  forced:ProgressLevel|undefined,random:()=>number):Tier2Exercise {
  return {v:1,...(kind==='fold'?{smallStepV133:true as const}:{}),seed:Math.floor(random()*0x100000000)>>>0,level,forced,
    serial:Math.min(Number.MAX_SAFE_INTEGER,(old?.serial??0)+1),
    avoid:old?[...old.avoid,tier2QuestionFor(kind,old).id].slice(-4):[]};
}
export function readTier2Exercise(kind:Tier2Kind,value:unknown):Tier2Exercise|undefined {
  if(!object(value)||value.v!==1||!isLevel(value.level)||!safeCount(value.seed)||value.seed>0xffffffff||
    !safeCount(value.serial)||value.serial<1)return;
  const e:Tier2Exercise={v:1,level:value.level,seed:value.seed,serial:value.serial,
    ...(kind==='fold'&&value.smallStepV133===true?{smallStepV133:true as const}:{}),
    forced:value.forced===value.level?value.level:undefined,
    avoid:Array.isArray(value.avoid)?value.avoid.filter((id):id is string=>typeof id==='string'&&id.startsWith(kind+':')&&id.length<160).slice(-4):[]};
  const q=tier2QuestionFor(kind,e),progress=cleanTier2Input(q,value.progress);
  if(progress)e.progress=progress;
  if(tier2Solved(q,progress)){
    if(value.answered===true)e.answered=true;
    else if(object(value.pending)&&typeof value.pending.first==='boolean')
      e.pending={first:value.pending.first&&!progress?.wrong&&!progress?.assisted};
  }
  return e;
}
export function readTier2Observations(kind:Tier2Kind,value:unknown):Tier2Observations|undefined {
  const out=readShareObservations(value) as Tier2Observations|undefined;
  if(!out||!object(value))return;
  for(const l of levels){
    const item=out[l],raw=value[l];
    if(!item||!object(raw)||!object(raw.byMode))continue;
    const byMode:NonNullable<NonNullable<Tier2Observations[ProgressLevel]>['byMode']>={};
    let independent=0,supported=0;
    for(const mode of modes[kind]){
      const count=raw.byMode[mode];
      if(!object(count)||!safeCount(count.independent)||!safeCount(count.supported))continue;
      independent+=count.independent;supported+=count.supported;
      if(count.independent||count.supported)byMode[mode]={independent:count.independent,supported:count.supported};
    }
    if(independent<=item.independent&&supported<=item.supported&&Object.keys(byMode).length)item.byMode=byMode;
  }
  return out;
}
export function recordTier2Observation(progress:Tier2Observations|undefined,q:Tier2Question,first:boolean):Tier2Observations {
  const out=recordShareObservation(progress,q.level,first) as Tier2Observations;
  const old=progress?.[q.level],item=out[q.level];
  if(!item||item===old)return out;
  const mode:Tier2Mode=q.mode;
  const counts=old?.byMode?.[mode]??{independent:0,supported:0};
  item.byMode={...old?.byMode,[mode]:{independent:counts.independent+Number(first),supported:counts.supported+Number(!first)}};
  return out;
}
