import {createShareQuestion, readShareProgress, shareComplete,
  type ShareProgress, type ShareQuestion} from '../learning/share';
import type {ProgressLevel} from './progressSettings';

export type ShareInput={id:string;state:ShareProgress;assisted?:boolean;wrong?:number};
export type ShareExercise={
  v:1; seed:number; serial:number; level:ProgressLevel; forced?:ProgressLevel; avoid:string[];
  progress?:ShareInput; pending?:{first:boolean}; answered?:true;
};
export type ShareObservation={
  independent:number; supported:number; completed:number; recent:boolean[]; ready?:true;
};
export type ShareObservations=Partial<Record<ProgressLevel,ShareObservation>>;
const levels=[1,2,3,4] as const;
const isLevel=(value:unknown):value is ProgressLevel=>value===1||value===2||value===3||value===4;
const obj=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const count=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?Math.min(n,Number.MAX_SAFE_INTEGER-1):0;
const plus=(x:number)=>Math.min(Number.MAX_SAFE_INTEGER-1,x+1);
export const shareAttemptId=(trial:ShareExercise)=>'share:'+trial.serial.toString(36);

export function shareQuestionFor(trial:ShareExercise):ShareQuestion {
  const rng=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/0x100000000;};
  let state=trial.seed>>>0;
  return createShareQuestion(trial.level,rng,new Set(trial.avoid));
}
export function cleanShareInput(q:ShareQuestion,value:unknown, prior?:ShareInput):ShareInput|undefined {
  if(!obj(value)||value.id!==q.id) return;
  const state=readShareProgress(q,value.state);
  if(!state) return;
  const wrong=Math.min(16,Math.max(count(value.wrong),prior?.wrong??0));
  return {id:q.id,state,...(value.assisted===true||prior?.assisted===true?{assisted:true}:{}),...(wrong?{wrong}:{})};
}
export const shareInputSolved=(q:ShareQuestion,input?:ShareInput)=>
  !!input && input.id===q.id && shareComplete(q,input.state);

export function newShareExercise(previous:ShareExercise|undefined,level:ProgressLevel,
  forced:ProgressLevel|undefined,random:()=>number):ShareExercise {
  const avoid=previous?[...previous.avoid,shareQuestionFor(previous).id].slice(-4):[];
  return {v:1,seed:Math.floor(random()*0x100000000)>>>0,serial:plus(previous?.serial??0),level,forced,avoid};
}
export function readShareExercise(value:unknown):ShareExercise|undefined {
  if(!obj(value)||value.v!==1||!isLevel(value.level)||typeof value.seed!=='number'||
    !Number.isInteger(value.seed)||value.seed<0||value.seed>0xffffffff||!count(value.serial)) return;
  const trial:ShareExercise={v:1,seed:value.seed,serial:count(value.serial),level:value.level,
    forced:value.forced===value.level ? value.level : undefined,
    avoid:Array.isArray(value.avoid)?value.avoid.filter((id):id is string=>typeof id==='string' && /^share:/.test(id) && id.length<80).slice(-4):[]};
  const q=shareQuestionFor(trial);
  const progress=cleanShareInput(q,value.progress);
  if(progress)trial.progress=progress;
  if(value.answered===true&&shareInputSolved(q,progress)) trial.answered=true;
  else if(obj(value.pending)&&typeof value.pending.first==='boolean'&&shareInputSolved(q,progress)) {
    trial.pending={first:value.pending.first&&!progress?.assisted&&!progress?.wrong};
  }
  return trial;
}

export function readShareObservations(value:unknown):ShareObservations|undefined {
  if(!obj(value)) return;
  const out:ShareObservations={};
  for(const l of levels){
    const r=value[l];
    if(!obj(r)) continue;
    const completed=count(r.completed);
    if(!completed)continue;
    const independent=count(r.independent), supported=count(r.supported);
    if(r.independent!==independent||r.supported!==supported||r.completed!==completed||
      independent>completed||supported!==completed-independent)continue;
    const raw=Array.isArray(r.recent)?r.recent.filter((x):x is boolean=>typeof x==='boolean').slice(-Math.min(5,completed)):[];
    const recent=raw.filter(Boolean).length<=independent&&raw.filter(x=>!x).length<=supported?raw:[];
    const ready=r.ready===true&&independent>=4&&completed>=5;
    out[l]={independent,supported,completed,recent,...(ready?{ready:true}:{})};
  }
  return Object.keys(out).length?out:undefined;
}
export function shareAutoLevel(progress:ShareObservations|undefined):ProgressLevel {
  for(const level of levels)if(level===4||!progress?.[level]?.ready)return level;
  return 1;
}
export function recordShareObservation(progress:ShareObservations|undefined,level:ProgressLevel,first:boolean):ShareObservations {
  const old:ShareObservation=progress?.[level]??{independent:0,supported:0,completed:0,recent:[]};
  if(plus(old.completed)===old.completed)return progress??{};
  const recent=[...old.recent,first].slice(-5);
  const ready=old.ready || recent.length===5&&recent.filter(Boolean).length>=4;
  return {...progress,[level]:{independent:first?plus(old.independent):old.independent,
    supported:first?old.supported:plus(old.supported),completed:plus(old.completed),recent,...(ready?{ready:true}:{})}};
}
