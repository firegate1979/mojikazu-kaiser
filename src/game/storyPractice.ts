import { createStoryQuestion, storyCorrect, storyValidSelection, type StoryQuestion } from '../learning/story';
import type { ProgressLevel } from './progressSettings';

export type StoryExposure='heard'|'visual';
export type StoryInput={id:string;exposure?:StoryExposure;started?:true;replayed?:true;wrong?:true;answers?:string[]};
export type StoryEvidence='independent'|'supported'|'visual';
export type StoryExercise={
  v:1; seed:number; serial:number; level:ProgressLevel; forced?:ProgressLevel; avoid:string[];
  progress?:StoryInput; pending?:{evidence:StoryEvidence}; answered?:true;
};
export type StoryObservation={
  independent:number;supported:number;visual:number;completed:number;
  /** Recent audible attempts only. Silent practice cannot unlock a level. */
  recent:boolean[];ready?:true;
};
export type StoryObservations=Partial<Record<ProgressLevel,StoryObservation>>;
const levels=[1,2,3,4] as const;
const isLevel=(x:unknown):x is ProgressLevel=>x===1||x===2||x===3||x===4;
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const count=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const evidence=(x:unknown):x is StoryEvidence=>x==='visual'||x==='supported'||x==='independent';
export const storyAttemptId=(e:StoryExercise)=>'story:'+e.serial.toString(36);

export function storyQuestionFor(e:StoryExercise):StoryQuestion {
  let state=e.seed;
  const rng=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/0x100000000;};
  return createStoryQuestion(e.level,rng,new Set(e.avoid));
}

/** Only the tracked player grants heard exposure; visual is irreversible in this round. */
export function cleanStoryInput(q:StoryQuestion,x:unknown,prior?:StoryInput):StoryInput|undefined {
  if(!object(x)||x.id!==q.id)return;
  const exposure=prior?.exposure==='visual'||x.exposure==='visual'?'visual':
    prior?.exposure==='heard'||x.exposure==='heard'?'heard':undefined;
  const answers=x.answers===undefined?prior?.answers:x.answers;
  if(answers!==undefined&&(!storyValidSelection(q,answers)||(!exposure&&answers.length>0)))return;
  return {id:q.id,...(exposure?{exposure}:{}),...(answers!==undefined?{answers:[...answers]}:{}),
    ...(x.started===true||prior?.started||exposure==='heard'?{started:true}:{}),
    ...(x.replayed===true||prior?.replayed?{replayed:true}:{}),
    ...(x.wrong===true||prior?.wrong?{wrong:true}:{})};
}
export const storyInputSolved=(q:StoryQuestion,x?:StoryInput)=>x?.id===q.id&&
  (x.exposure==='heard'||x.exposure==='visual')&&storyCorrect(q,x.answers);

export function storyEvidence(x:StoryInput|undefined,first:boolean,audible:boolean):StoryEvidence {
  if(!audible||x?.exposure!=='heard')return 'visual';
  return first&&!x.replayed&&!x.wrong?'independent':'supported';
}

export function newStoryExercise(previous:StoryExercise|undefined,level:ProgressLevel,
  forced:ProgressLevel|undefined,random:()=>number):StoryExercise {
  const avoid=previous?[...previous.avoid,storyQuestionFor(previous).id].slice(-4):[];
  return {v:1,seed:Math.floor(random()*0x100000000)>>>0,serial:Math.min(Number.MAX_SAFE_INTEGER,(previous?.serial??0)+1),
    level,forced,avoid};
}
export function readStoryExercise(x:unknown):StoryExercise|undefined {
  if(!object(x)||x.v!==1||!isLevel(x.level)||typeof x.seed!=='number'||!Number.isInteger(x.seed)||
    x.seed<0||x.seed>0xffffffff||!count(x.serial)||x.serial===0)return;
  const e:StoryExercise={v:1,seed:x.seed,serial:x.serial,level:x.level,forced:x.forced===x.level?x.level:undefined,
    avoid:Array.isArray(x.avoid)?x.avoid.filter((id):id is string=>typeof id==='string'&&/^story:/.test(id)&&id.length<160).slice(-4):[]};
  const q=storyQuestionFor(e), progress=cleanStoryInput(q,x.progress);
  if(progress)e.progress=progress;
  if(storyInputSolved(q,progress)){
    if(x.answered===true)e.answered=true;
    else if(object(x.pending)&&evidence(x.pending.evidence)){
      const k=x.pending.evidence;
      e.pending={evidence:storyEvidence(progress,k==='independent',k!=='visual')};
    }
  }
  return e;
}
export function readStoryObservations(x:unknown):StoryObservations|undefined {
  if(!object(x))return;
  const out:StoryObservations={};
  for(const level of levels){
    const row=x[level];
    if(!object(row))continue;
    const {independent,supported,visual,completed}=row;
    if(!count(independent)||!count(supported)||!count(visual)||!count(completed)||!completed||
      independent>completed||supported>completed-independent||visual!==completed-independent-supported)continue;
    const raw=Array.isArray(row.recent)?row.recent.filter((x):x is boolean=>typeof x==='boolean').slice(-Math.min(5,independent+supported)):[];
    const recent=raw.filter(Boolean).length<=independent&&raw.filter(x=>!x).length<=supported?raw:[];
    const ready=row.ready===true&&independent>=4&&independent+supported>=5;
    out[level]={independent,supported,visual,completed,recent,...(ready?{ready:true}:{})};
  }
  return Object.keys(out).length?out:undefined;
}
export function storyAutoLevel(p:StoryObservations|undefined):ProgressLevel {
  for(const level of levels)if(level===4||!p?.[level]?.ready)return level;
  return 1;
}
export function recordStoryObservation(p:StoryObservations|undefined,level:ProgressLevel,kind:StoryEvidence):StoryObservations {
  const row=p?.[level]??{independent:0,supported:0,visual:0,completed:0,recent:[]};
  if(row.completed>=Number.MAX_SAFE_INTEGER)return p??{};
  const recent=kind==='visual'?row.recent:[...row.recent,kind==='independent'].slice(-5);
  const ready=row.ready||recent.length===5&&recent.filter(Boolean).length>=4;
  return {...p,[level]:{...row,[kind]:row[kind]+1,completed:row.completed+1,recent,...(ready?{ready:true}:{})}};
}
