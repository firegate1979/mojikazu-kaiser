import type { Lv4 } from './brainTypes';
import { createCompose, type ComposeQuestion } from './compose';
import { createMora, type MoraQuestion } from './mora';

export const cognitiveKinds = ['compose','mora'] as const;
export type CognitiveKind = typeof cognitiveKinds[number];
export type CognitiveQuestion = ComposeQuestion | MoraQuestion;
export const isCognitiveKind = (kind:unknown):kind is CognitiveKind => kind==='compose' || kind==='mora';
export const isCognitive = (q:{kind:string}|null|undefined):q is CognitiveQuestion => isCognitiveKind(q?.kind);
export const cognitiveGames = {
  compose: {create:createCompose, signature:(q:CognitiveQuestion)=>q.id, audio:false},
  mora: {create:createMora, signature:(q:CognitiveQuestion)=>q.id, audio:true},
};

export type CognitiveRecord = {
  level:Lv4; seen:number; first:number; window:boolean[];
  mastered:boolean; exposed:boolean;
};
export type CognitiveProgress = Partial<Record<CognitiveKind,CognitiveRecord>>;
/** `qualified:false` is a counted assisted/wrong-first attempt, not a pass.
 * `eligible:false` is experience only: it never enters the assessment window. */
export type CognitiveAnswer = {first:boolean; qualified?:boolean; eligible?:boolean};
export type CognitiveDeck = {v:1; compose:1|2; mora:1|2; voice:boolean};

const blank: Readonly<CognitiveRecord> = {
  level:1,seen:0,first:0,window:[],mastered:false,exposed:false,
};
const isLevel = (value:unknown):value is Lv4 => value===1 || value===2 || value===3 || value===4;
const safeCount = (value:unknown) => typeof value==='number' && Number.isSafeInteger(value) && value>=0 ? value : 0;
const countUp = (value:number) => Math.min(Number.MAX_SAFE_INTEGER,value+1);

export function progressFor(progress:CognitiveProgress|undefined,kind:CognitiveKind) {
  const {level,seen,first,window,mastered,exposed}=progress?.[kind] ?? blank;
  return {level,seen,first,sample:window.length,successes:window.filter(Boolean).length,
    percent:seen ? Math.round(100*first/seen) : null,mastered,exposed};
}

/** Both save entry points consume their pending answer before returning, so
 * this helper receives one finished attempt, never taps or a retry. An older
 * frozen-board level counts toward overall accuracy but not a newer window. */
export function recordCognitive(progress:CognitiveProgress|undefined,question:CognitiveQuestion,
  outcome:CognitiveAnswer,assisted=false):CognitiveProgress {
  const {kind,level}=question, previous=progress?.[kind] ?? blank;
  if(outcome.eligible===false || (cognitiveGames[kind].audio && outcome.eligible!==true)) {
    return previous.exposed ? progress! : {...progress,[kind]:{...previous,exposed:true}};
  }
  const clean=outcome.first===true && outcome.qualified!==false && !assisted;
  const next={...previous,exposed:true,seen:countUp(previous.seen),first:clean ? countUp(previous.first) : previous.first};
  if(level===next.level) {
    next.window=[...next.window,clean].slice(-5);
    if(next.window.length===5 && next.window.filter(Boolean).length>=4) {
      if(next.level<4) {
        next.level=(next.level+1) as Lv4;
        next.window=[];
      } else next.mastered=true;
    }
  }
  return {...progress,[kind]:next};
}

export function cleanCognitiveProgress(value:unknown):CognitiveProgress {
  if(!value || typeof value!=='object') return {};
  const input=value as Partial<Record<CognitiveKind,Partial<CognitiveRecord>>>, out:CognitiveProgress={};
  for(const kind of cognitiveKinds) {
    const item=input[kind];
    if(!item || typeof item!=='object') continue;
    const seen=safeCount(item.seen), first=Math.min(seen,safeCount(item.first));
    // A malformed or truncated level cannot mint a promotion.
    const earnedLevel=Math.min(4,1+Math.min(Math.floor(seen/5),Math.floor(first/4))) as Lv4;
    const level=isLevel(item.level) ? Math.min(item.level,earnedLevel) as Lv4 : 1;
    const promoted=level-1, maxSamples=Math.min(5,Math.max(0,seen-promoted*5));
    const window=maxSamples && Array.isArray(item.window) ? item.window.filter(v=>typeof v==='boolean').slice(-maxSamples) : [];
    const successes=window.filter(Boolean).length;
    out[kind]={level,seen,first,window:level===item.level && successes<=first-promoted*4 &&
      window.length-successes<=seen-first ? window : [],
      mastered:level===4 && seen>=20 && first>=16 && item.mastered===true,exposed:seen>0 || item.exposed===true};
  }
  return out;
}

export function readCognitiveDeck(value:unknown):CognitiveDeck|undefined {
  if(!value || typeof value!=='object') return;
  const d=value as Partial<CognitiveDeck>;
  if(d.v===1 && (d.compose===1 || d.compose===2) && (d.mora===1 || d.mora===2) && typeof d.voice==='boolean')
    return {v:1,compose:d.compose,mora:d.mora,voice:d.voice};
}
