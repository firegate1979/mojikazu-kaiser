import { readRotorPose, type RotorPose } from '../learning/spatialTurntable';
import {createBridgeQuestion,createCameraQuestion,createTurntableQuestion,createCargoQuestion,readBridgeProgress,isSpatialKind,type SpatialKind,type BlockHouse,type SpatialPlane,type SpatialQuestion} from '../learning/spatial';
import type {ProgressLevel} from './progressSettings';

export const spatialKinds=['bridge','camera','turntable','cargo'] as const;
export type {SpatialKind};
export type SpatialInput={id:string;rotor?:RotorPose;house?:BlockHouse;plane?:SpatialPlane;assisted?:boolean;wrong?:number};
type Result={first:boolean};
export type SpatialExercise={seed:number;serial:number;level:ProgressLevel;forced?:ProgressLevel;avoid:string[];
  progress?:SpatialInput;pending?:Result;answered?:true;policy?:9;smallStepV133?:true};
type SpatialScore={level:ProgressLevel;seen:number;first:number;recent:boolean[]};
export type SpatialScores=Partial<Record<SpatialKind,SpatialScore>>;
export type SpatialExercises=Partial<Record<SpatialKind,SpatialExercise>>;
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const levelIs=(n:unknown):n is ProgressLevel=>n===1||n===2||n===3||n===4;
const count=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0 ? n : 0;
const plus=(n:number)=>Math.min(Number.MAX_SAFE_INTEGER,n+1);
export {isSpatialKind};
export const spatialAttemptId=(kind:SpatialKind,exercise:SpatialExercise)=>kind+':'+exercise.serial;
export const spatialAutoLevel=(scores:SpatialScores|undefined,kind:SpatialKind)=>scores?.[kind]?.level??1;
const layoutId=(q:SpatialQuestion)=>q.kind==='turntable'||q.kind==='cargo' ? q.id.split(':').slice(0,3).join(':') : q.id;

export function spatialQuestionFor(kind:SpatialKind,trial:SpatialExercise):SpatialQuestion {
  let s=trial.seed>>>0;
  const rng=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/0x100000000;};
  const avoid=new Set(trial.avoid);
  if(kind==='bridge') return createBridgeQuestion(trial.level,rng,avoid);
  if(kind==='camera') return createCameraQuestion(trial.level,rng,avoid);
  const create=kind==='turntable'?(l:ProgressLevel,seed:number)=>createTurntableQuestion(l,seed,trial.smallStepV133):(l:ProgressLevel,seed:number)=>createCargoQuestion(l,seed,trial.policy!==9);
  let chosen=create(trial.level,s);
  // The history protects repeated layouts; deterministic bounded retries
  // preserve the question ID across reloads, including forced difficulty.
  for(let i=0; i<48 && (avoid.has(chosen.id)||avoid.has(layoutId(chosen))); i++) {
    rng();
    chosen=create(trial.level,s);
  }
  return chosen;
}
export function newSpatialExercise(kind:SpatialKind,previous:SpatialExercise|undefined,level:ProgressLevel,
  forced:ProgressLevel|undefined,random:()=>number):SpatialExercise {
  const avoid=previous?[...previous.avoid,layoutId(spatialQuestionFor(kind,previous))].slice(-4):[];
  return {seed:Math.floor(random()*0x100000000)>>>0,serial:plus(previous?.serial??0),level,forced,avoid,policy:9,...(kind==='turntable'?{smallStepV133:true as const}:{})};
}

export function cleanSpatialInput(q:SpatialQuestion,value:unknown):SpatialInput|undefined {
  if(!obj(value)||q.id!==value.id) return;
  const written:SpatialInput={id:q.id};
  if(value.assisted===true) written.assisted=true;
  if(q.kind==='turntable') {
    const rotor=readRotorPose(q,value.rotor);
    if(rotor) written.rotor=rotor;
  }
  if(q.kind==='camera') {
    const plane=value.plane;
    if((plane==='top'||plane==='front'||plane==='right')&&q.planes.includes(plane)) written.plane=plane;
  }
  if(count(value.wrong)>0) written.wrong=Math.min(q.kind==='camera'?32:2,count(value.wrong));
  if(q.kind==='bridge' && value.house) {
    const house=readBridgeProgress(q,value.house);
    if(house) written.house=house;
  }
  return written;
}

function readOne(kind:SpatialKind,x:unknown):SpatialExercise|undefined {
  if(!obj(x)||!levelIs(x.level)||typeof x.seed!=='number'||!Number.isInteger(x.seed)||x.seed<0||x.seed>0xffffffff||!count(x.serial)) return;
  const avoid=Array.isArray(x.avoid)?x.avoid.filter((id):id is string=>typeof id==='string'&&id.length<=120).slice(-4):[];
  const forced=levelIs(x.forced)?x.forced:undefined;
  const trial:SpatialExercise={level:x.level,seed:x.seed,serial:count(x.serial),avoid,forced,...(kind==='turntable'&&x.smallStepV133===true?{smallStepV133:true as const}:{}),...(x.policy===9?{policy:9 as const}:{})};
  const q=spatialQuestionFor(kind,trial);
  const progress=cleanSpatialInput(q,x.progress);
  if(progress) trial.progress=progress;
  if(x.answered===true) trial.answered=true;
  else if(obj(x.pending)&&typeof x.pending.first==='boolean') trial.pending={first:x.pending.first && !progress?.assisted && !progress?.wrong};
  return trial;
}
export function readSpatialExercises(data:unknown):SpatialExercises {
  if(!obj(data)) return {};
  return Object.fromEntries(spatialKinds.flatMap(k=>{
    const trial=readOne(k,data[k]);return trial?[[k,trial]]:[];
  }));
}
export function readSpatialScores(data:unknown):SpatialScores {
  if(!obj(data)) return {};
  const result:SpatialScores={};
  for(const key of spatialKinds) {
    const x=data[key];
    if(!obj(x)) continue;
    const seen=count(x.seen), first=Math.min(seen,count(x.first));
    const earned=Math.min(4,1+Math.min(Math.floor(seen/5),Math.floor(first/4))) as ProgressLevel;
    const level=levelIs(x.level)?Math.min(x.level,earned) as ProgressLevel:1;
    const max=Math.min(5,Math.max(0,seen-5*(level-1)));
    const recent=max>0&&Array.isArray(x.recent)?x.recent.filter((r):r is boolean=>typeof r==='boolean').slice(-max):[];
    result[key]={seen,first,level,recent:recent.filter(Boolean).length<=first ? recent:[]};
  }
  return result;
}
export function recordSpatial(scores:SpatialScores|undefined,kind:SpatialKind,level:ProgressLevel,first:boolean):SpatialScores {
  const previous=scores?.[kind]??{level:1 as const,seen:0,first:0,recent:[]};
  const next={...previous,seen:plus(previous.seen),first:first?plus(previous.first):previous.first};
  if(level===next.level) {
    next.recent=[...next.recent,first].slice(-5);
    if(next.level<4 && next.recent.length===5 && next.recent.filter(Boolean).length>=4) {
      next.level=(next.level+1) as ProgressLevel; next.recent=[];
    }
  }
  return {...scores,[kind]:next};
}
