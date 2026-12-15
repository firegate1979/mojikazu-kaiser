import { createGridMapQuestion, gridMapCorrect, type GridMapQuestion } from '../learning/gridMap';
import type { ProgressLevel } from './progressSettings';
import { readShareObservations, recordShareObservation, shareAutoLevel, type ShareObservations } from './sharePractice';

export type GridMapInput = { id:string; choice?:number; assisted?:true; wrong?:true };
export type GridMapExercise = {
  v:1; seed:number; serial:number; level:ProgressLevel; forced?:ProgressLevel; avoid:string[];
  progress?:GridMapInput; pending?:{first:boolean}; answered?:true;
};
export type GridMapObservations = ShareObservations;
// The evidence window and its storage validation are identical, but the evidence itself is separate.
export const readGridMapObservations=readShareObservations;
export const recordGridMapObservation=recordShareObservation;
export const gridMapAutoLevel=shareAutoLevel;
const isLevel=(n:unknown):n is ProgressLevel=>n===1||n===2||n===3||n===4;
const object=(n:unknown):n is Record<string,unknown>=>!!n&&typeof n==='object'&&!Array.isArray(n);
export const gridMapAttemptId=(e:GridMapExercise)=>'gridMap:'+e.serial.toString(36);

export function gridMapQuestionFor(e:GridMapExercise):GridMapQuestion {
  let state=e.seed;
  const rng=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/0x100000000;};
  return createGridMapQuestion(e.level,rng,new Set(e.avoid));
}
/** Only a correct response may be latched. Help/misses are monotone for this question. */
export function cleanGridMapInput(q:GridMapQuestion,value:unknown,prior?:GridMapInput):GridMapInput|undefined {
  if(!object(value)||value.id!==q.id) return;
  if(value.choice!==undefined&&!gridMapCorrect(q,value.choice))return;
  const choice=(value.choice??prior?.choice) as number|undefined;
  return {id:q.id,...(choice!==undefined?{choice}:{}),
    ...(value.assisted===true||prior?.assisted?{assisted:true}:{}),
    ...(value.wrong===true||prior?.wrong?{wrong:true}:{})};
}
export const gridMapInputSolved=(q:GridMapQuestion,v?:GridMapInput)=>v?.id===q.id&&gridMapCorrect(q,v.choice);

export function newGridMapExercise(previous:GridMapExercise|undefined,level:ProgressLevel,
  forced:ProgressLevel|undefined,random:()=>number):GridMapExercise {
  const avoid=previous?[...previous.avoid,gridMapQuestionFor(previous).id].slice(-4):[];
  return {v:1,seed:Math.floor(random()*0x100000000)>>>0,
    serial:Math.min(Number.MAX_SAFE_INTEGER,(previous?.serial??0)+1),level,forced,avoid};
}
export function readGridMapExercise(value:unknown):GridMapExercise|undefined {
  if(!object(value)||value.v!==1||!isLevel(value.level)||typeof value.seed!=='number'||
    !Number.isInteger(value.seed)||value.seed<0||value.seed>0xffffffff||typeof value.serial!=='number'||
    !Number.isSafeInteger(value.serial)||value.serial<1)return;
  const e:GridMapExercise={v:1,seed:value.seed,serial:value.serial,level:value.level,
    forced:value.forced===value.level?value.level:undefined,
    avoid:Array.isArray(value.avoid)?value.avoid.filter((id):id is string=>typeof id==='string'&&/^gridMap:/.test(id)&&id.length<96).slice(-4):[]};
  const q=gridMapQuestionFor(e);
  const progress=cleanGridMapInput(q,value.progress);
  if(progress)e.progress=progress;
  if(gridMapInputSolved(q,progress)){
    if(value.answered===true)e.answered=true;
    else if(object(value.pending)&&typeof value.pending.first==='boolean')
      e.pending={first:value.pending.first&&!progress?.assisted&&!progress?.wrong};
  }
  return e;
}
