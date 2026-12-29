import type { Question } from './curriculum';
import type { Lv4 } from './brainTypes';
import type { PilotId } from '../game/pilotProfiles';

/** v9: a decision is made once per complete task, never per tap or substep.
 * The slot id survives retries. The fact describes the stimulus, not the
 * option order. No timers, rewards, or references to global pilot state. */
export type LearningOutcome = 'independent' | 'recoveredTransfer' | 'supported' | 'unresolved' | 'practiceOnly';
export type Guide = 0 | 1 | 2;
export type LearningAttempt = {
  id:string; skill:string; misses:number; assisted:boolean; variant:number; stage:Guide;
  practiceOnly?:boolean; hinting?:boolean; level?:Lv4; guide?:Guide; fact?:string;
};
export type LearningEvent = {
  owner:PilotId; skill:string; id:string; session:string; fact:string; mode?:string;
  level:number; fixed?:boolean; outcome:LearningOutcome; variant?:number;
};
type Counts = Record<LearningOutcome, number>;
type Evidence = {session:string; fact:string; outcome:Exclude<LearningOutcome,'practiceOnly'>};
type Ladder = {guide:Guide; struggleFact?:string; successFact?:string};
export type LearningTrack = Ladder & Counts & {
  recommended:Lv4; autoInitialized:boolean; lastOutcome?:LearningOutcome;
  byMode:Record<string,Counts>; window:Evidence[];
  fixed?:Ladder & {level:Lv4}; changedSession?:string;
  /** The last few stimuli asked, oldest first, so a Board can bring another. */
  seen?:string[];
};
export type LearningEngineV1 = {
  v:1; owner:PilotId; skills:Record<string,LearningTrack>; recent:string[];
  active?:LearningAttempt; paused?:LearningAttempt[];
};

// Exhaustive: a new generator needs to declare its skill before it can write a save.
const kinds: Record<Question['kind'],true> = {
  count:true,pods:true,load:true,complement:true,teens:true,read:true,word:true,trace:true,
  shape:true,pattern:true,compare:true,order:true,odd:true,memory:true,maze:true,dots:true,tangram:true,
  compose:true,mora:true,bridge:true,camera:true,turntable:true,cargo:true,share:true,
  gridMap:true,story:true,balance:true,fold:true,
};
export function learningSkill(q:Question):Question['kind'] {return q.kind;}
export function learningMode(q:Question):string {
  if ('mode' in q) return q.mode;
  if ('task' in q) return q.task;
  if (q.kind==='read') return q.support?'visual':'auditory';
  if (q.kind==='pattern') return q.rule;
  if (q.kind==='compare') return q.axis;
  if (q.kind==='order') return q.from;
  if (q.kind==='camera') return q.plane;
  if (q.kind==='share') return ['','pairs','difference','spacing','sharing'][q.level];
  return q.kind;
}
function stimulus(q:Question):unknown {
  switch (q.kind) {
    case 'turntable': case 'cargo': return q.id.split(':').slice(0,3);
    case 'maze': return [q.cols,q.rows,q.path];
    case 'dots': return q.figure;
    case 'tangram': return q.puzzle;
    case 'memory': return q.colors ? q.lit.map(i=>q.colors![i]).sort() : [q.grid,q.lit];
    case 'shape': return [q.target,q.pieces];
    case 'pattern': return q.sequence;
    case 'order': return [q.facing,q.nth,q.items.length,q.items.indexOf('kaiser')];
    case 'compare': return q.sizes.map((n,i)=>[n,q.offsets[i]]).sort(([a],[b])=>a-b);
    case 'odd': return [...q.items].sort();
    default: return 'id' in q ? q.id : q.value;
  }
}
/** Local, bounded equality key. Cosmetic shuffles never count as transfer. */
export function learningFact(q:Question):string {
  const key=JSON.stringify([learningMode(q),stimulus(q)]);
  let hash=0x811c9dc5;
  for (let i=0;i<key.length;i++) hash=Math.imul(hash ^ key.charCodeAt(i),0x01000193);
  return q.kind+':'+(hash>>>0).toString(36);
}

const RECENT=96, PAUSED=12, SEEN=6, MAX_COUNT=99999;
const obj=(v:unknown):v is Record<string,unknown>=>typeof v==='object' && v!==null && !Array.isArray(v);
const pilot=(v:unknown):v is PilotId=>v==='ao'||v==='riku';
const skillKey=(v:unknown):v is string=>typeof v==='string' && Object.hasOwn(kinds,v);
const token=(v:unknown):v is string=>typeof v==='string' && v.length>0 && v.length<=256 && !/[\x00-\x1f\x7f]/.test(v);
const modeKey=(v:unknown):v is string=>typeof v==='string' && /^[a-zA-Z][a-zA-Z0-9:_-]{0,31}$/.test(v) && !(v in Object.prototype);
const outcomeKey=(v:unknown):v is LearningOutcome=>v==='independent'||v==='recoveredTransfer'||v==='supported'||v==='unresolved'||v==='practiceOnly';
const bounded=(v:unknown,high=MAX_COUNT)=>typeof v==='number' && Number.isFinite(v) ? Math.max(0,Math.min(high,Math.floor(v))) : 0;
const level=(v:unknown)=>Math.max(1,bounded(v,4)) as Lv4;
const guide=(v:unknown)=>bounded(v,2) as Guide;
function counts(v:Record<string,unknown>={}):Counts {
  return {independent:bounded(v.independent),recoveredTransfer:bounded(v.recoveredTransfer),
    supported:bounded(v.supported),unresolved:bounded(v.unresolved),practiceOnly:bounded(v.practiceOnly)};
}
function ladder(v:Record<string,unknown>):Ladder {
  return {guide:guide(v.guide),...(token(v.struggleFact)?{struggleFact:v.struggleFact}:
    guide(v.guide) && token(v.successFact)?{successFact:v.successFact}:{})};
}
function track(v:Record<string,unknown>):LearningTrack {
  const byMode:Record<string,Counts>={};
  if (obj(v.byMode)) for (const [k,c] of Object.entries(v.byMode).slice(0,32)) {
    if (modeKey(k) && obj(c)) byMode[k]=counts(c);
  }
  const window:Evidence[]=[];
  if (Array.isArray(v.window)) for (const e of v.window.slice(-5)) {
    if (obj(e) && token(e.session) && token(e.fact) && outcomeKey(e.outcome) && e.outcome!=='practiceOnly')
      window.push({session:e.session,fact:e.fact,outcome:e.outcome});
  }
  return {...counts(v),...ladder(v),recommended:level(v.recommended),autoInitialized:v.autoInitialized===true,
    byMode,window,...(outcomeKey(v.lastOutcome)?{lastOutcome:v.lastOutcome}:{}),
    ...(obj(v.fixed)?{fixed:{level:level(v.fixed.level),...ladder(v.fixed)}}:{}),
    ...(token(v.changedSession)?{changedSession:v.changedSession}:{}),
    ...(Array.isArray(v.seen)?{seen:v.seen.filter(token).slice(-SEEN)}:{})};
}
function snapshot(v:unknown):LearningAttempt|undefined {
  if (!obj(v) || !token(v.id) || !skillKey(v.skill)) return;
  return {id:v.id,skill:v.skill,misses:bounded(v.misses,128),variant:bounded(v.variant,128),
    stage:guide(v.stage),assisted:v.assisted===true,
    ...(typeof v.practiceOnly==='boolean'?{practiceOnly:v.practiceOnly}:{}),
    ...(typeof v.hinting==='boolean'?{hinting:v.hinting}:{}),
    ...(typeof v.level==='number'?{level:level(v.level)}:{}),
    ...(typeof v.guide==='number'?{guide:guide(v.guide)}:{}),
    ...(token(v.fact)?{fact:v.fact}:{})};
}
/** Optional additive save branch. Old, unknown-version or cross-pilot data
 * never gets silently re-attributed. Whitelist every nested value on read. */
export function readLearningEngine(value:unknown,owner?:PilotId):LearningEngineV1|undefined {
  if (!obj(value) || value.v!==1 || !pilot(value.owner) || (owner!==undefined && owner!==value.owner)) return;
  const skills:Record<string,LearningTrack>={};
  if (obj(value.skills)) for (const kind of Object.keys(kinds)) {
    const s=value.skills[kind];
    if (Object.hasOwn(value.skills,kind) && obj(s)) skills[kind]=track(s);
  }
  const recent:string[]=Array.isArray(value.recent)?[...new Set(value.recent.slice(-RECENT).filter(token))]:[];
  const result:LearningEngineV1={v:1,owner:value.owner,skills,recent};
  const seen=new Set(recent);
  const active=snapshot(value.active);
  if (active && !seen.has(active.id)) {result.active=active; seen.add(active.id);}
  if (Array.isArray(value.paused)) for (const raw of value.paused.slice(-PAUSED)) {
    const a=snapshot(raw);
    if (a && !seen.has(a.id)) {(result.paused??=[]).push(a); seen.add(a.id);}
  }
  return result;
}
function empty(owner:PilotId):LearningEngineV1 {return {v:1,owner,skills:{},recent:[]};}
export function learningAttempt(engine:LearningEngineV1|undefined,id:string):LearningAttempt|undefined {
  return engine?.active?.id===id?engine.active:engine?.paused?.find(a=>a.id===id);
}
/** Facts to steer away from. Before `seen` existed, the scoring window. */
export function recentFacts(engine:LearningEngineV1|undefined,skill:string):readonly string[] {
  const s=engine?.skills[skill];
  return s?.seen ?? s?.window.map(e=>e.fact) ?? [];
}
/** Forget an unanswered attempt whose question is being replaced. */
export function dropAttempt(engine:LearningEngineV1|undefined,id:string):LearningEngineV1|undefined {
  if (!engine || !learningAttempt(engine,id)) return engine;
  const {active,paused,...rest}=engine, others=paused?.filter(a=>a.id!==id);
  return {...rest,...(active&&active.id!==id?{active}:{}),...(others?.length?{paused:others}:{})};
}
/** Keep a suspended Board slot while a practice task occupies the foreground.
 * Never let a stale render, retry or pilot switch erase the first response. */
export function storeLearningAttempt(engine:LearningEngineV1|undefined,owner:PilotId,attempt:LearningAttempt):LearningEngineV1|undefined {
  const a=snapshot(attempt);
  if (!pilot(owner) || !a || (engine && engine.owner!==owner) || engine?.recent.includes(a.id)) return engine;
  const old=learningAttempt(engine,a.id);
  if (old) {
    if (old.skill!==a.skill || a.variant<old.variant || a.misses<old.misses || a.stage<old.stage) return engine;
    a.assisted ||= old.assisted;
    if (old.practiceOnly) a.practiceOnly=true;
    if (old.hinting && a.hinting===undefined) a.hinting=true;
    if (old.fact!==undefined) a.fact=old.fact;
    if (old.level!==undefined) a.level=old.level;
    if (old.guide!==undefined) a.guide=old.guide;
  }
  const paused=(engine?.paused??[]).filter(p=>p.id!==a.id);
  if (engine?.active && engine.active.id!==a.id) paused.push(engine.active);
  const result:LearningEngineV1={...(engine??empty(owner)),active:a};
  if (paused.length) result.paused=paused.slice(-PAUSED); else delete result.paused;
  return result;
}
export function learningOffer(engine:LearningEngineV1|undefined,skill:string,fallback:number,fixed?:number):{
  level:Lv4; guide:Guide; recommended:Lv4;
} {
  const s=skillKey(skill)?engine?.skills[skill]:undefined;
  const recommended=s?.autoInitialized?s.recommended:level(fallback);
  if (fixed!==undefined && fixed>0) {
    const target=level(fixed);
    return {recommended,level:target,guide:s?.fixed?.level===target?s.fixed.guide:0};
  }
  const help=s?.guide??0;
  // The recommendation itself moves down promptly; it is the level to ask.
  return {recommended,level:recommended,guide:help};
}

function success(outcome:LearningOutcome) {
  return outcome==='independent' || outcome==='recoveredTransfer';
}
/** The cue changes only after two distinct tasks. Retrying a single fact
 * can neither raise it nor fade it by repetition. */
function updateLadder(l:Ladder,fact:string,outcome:LearningOutcome) {
  if (!success(outcome)) {
    delete l.successFact;
    if (l.struggleFact && l.struggleFact!==fact) {
      l.guide=2;
      delete l.struggleFact;
    } else l.struggleFact=fact;
  } else {
    delete l.struggleFact;
    if (!l.guide) return;
    if (l.successFact && l.successFact!==fact) {
      l.guide=guide(l.guide-1);
      delete l.successFact;
    } else l.successFact=fact;
  }
}
function adjust(s:LearningTrack,delta:1|-1,session:string) {
  s.recommended=level(s.recommended+delta);
  s.changedSession=session;
  s.window=[];
  s.guide=0;
  delete s.successFact;
  delete s.struggleFact;
}
function updateRecommendation(s:LearningTrack,e:LearningEvent,outcome:Evidence['outcome']) {
  const {session,fact}=e;
  const actual=level(e.level);
  if (e.fixed) {
    // A parent's difficulty is authoritative. Fade concrete cues in a
    // separate lane without contaminating Auto's level or evidence.
    const lane=s.fixed?.level===actual?{...s.fixed}:{level:actual,guide:0 as Guide};
    updateLadder(lane,fact,outcome);
    s.fixed=lane;
    return;
  }
  if (!s.autoInitialized) {s.autoInitialized=true; s.recommended=actual;}
  // A pre-generated Board card may be out of step with newer practice.
  // Keep observations, but only the expected rung can move the ladder.
  if (actual!==s.recommended) return;
  const prior=s.guide;
  updateLadder(s,fact,outcome);
  // Success with a visible cue fades that cue first; it is not a rung.
  if (!prior || outcome!=='independent') s.window=[...s.window,{session,fact,outcome}].slice(-5);
  // Two of the latest three tasks not solved unaided at the first try (hence
  // any two in a row): step down now, in any session. The cleared window
  // leaves at least two fresh tasks before another step.
  if (s.recommended>1 && s.window.slice(-3).filter(e=>e.outcome!=='independent').length>=2) {
    adjust(s,-1,session);
    return;
  }
  if (prior || s.changedSession===session || s.recommended===4 || s.window.length<5) return;
  // Only first-try solves count, so chance alone rarely climbs.
  const wins=s.window.filter(e=>e.outcome==='independent');
  if (outcome==='independent' && wins.length>=4 &&
    new Set(wins.map(e=>e.fact)).size>=3 && new Set(wins.map(e=>e.session)).size>=2) adjust(s,1,session);
}

/** One-time marker, kept in the already whitelisted byMode map with zero
 * counts. It survives every released client and the Worker unchanged, and it
 * travels with its own track when the cloud merge picks one device's engine. */
const CALIBRATED='zpd:1';
const TEENS_INTRO='zpd:teens1';
const struggling=(independent:number,total:number,least:number)=>total>=least && independent<=total*.6;
/** Tracks from before the prompt step-down could stay on a hard rung for
 * weeks. Move each struggling one down a single level, exactly once. */
export function calibrateLearning(engine:LearningEngineV1|undefined,
  atLevel?:(skill:string,level:Lv4)=>{independent:number;total:number}|undefined):LearningEngineV1|undefined {
  if (!engine || Object.values(engine.skills).every(s=>Object.hasOwn(s.byMode,CALIBRATED))) return engine;
  return {...engine,skills:Object.fromEntries(Object.entries(engine.skills).map(([skill,old])=>{
    if (Object.hasOwn(old.byMode,CALIBRATED)) return [skill,old];
    const s:LearningTrack={...old,byMode:{...old.byMode,[CALIBRATED]:counts()}};
    const seen=atLevel?.(skill,s.recommended);
    if (s.autoInitialized && s.recommended>1 && (s.guide>0 ||
      struggling(s.window.filter(e=>e.outcome==='independent').length,s.window.length,3) ||
      struggling(s.independent,s.independent+s.recoveredTransfer+s.supported+s.unresolved,5) ||
      (!!seen && struggling(seen.independent,seen.total,5)))) {
      adjust(s,-1,'');
      delete s.changedSession;
    }
    return [skill,s];
  }))};
}

/** Reintroduce the first two stages once for tracks that skipped them. */
export function restartTeens(engine:LearningEngineV1|undefined,completed:(level:Lv4)=>boolean):LearningEngineV1|undefined {
  const old=engine?.skills.teens;
  if (!engine || !old?.autoInitialized || old.recommended<=1 || Object.hasOwn(old.byMode,TEENS_INTRO) ||
    completed(1) || completed(2)) return engine;
  const next={...old,byMode:{...old.byMode,[TEENS_INTRO]:counts()}};
  adjust(next,-1,'');
  next.recommended=1;
  delete next.changedSession;
  return {...engine,skills:{...engine.skills,teens:next}};
}

/** Settle a single slot. The UI certifies recoveredTransfer only on a fresh
 * independent solve; a retry on a revealed original is never independent. */
export function recordLearning(engine:LearningEngineV1|undefined,e:LearningEvent):LearningEngineV1|undefined {
  if (!pilot(e.owner) || !skillKey(e.skill) || !token(e.id) || !token(e.session) || !token(e.fact) ||
      !outcomeKey(e.outcome) || (engine && engine.owner!==e.owner) || engine?.recent.includes(e.id)) return engine;
  const state=engine??empty(e.owner);
  const a=learningAttempt(state,e.id);
  if (a && (a.skill!==e.skill || (a.level!==undefined && a.level!==level(e.level)) ||
      (e.variant!==undefined && e.variant!==a.variant))) return engine;
  let outcome=a?.practiceOnly?'practiceOnly':e.outcome;
  if (outcome==='independent' && a && (a.misses>0 || a.assisted || a.variant>0)) outcome='supported';
  if (outcome==='recoveredTransfer' && a?.fact===e.fact) outcome='supported';
  const prior=state.skills[e.skill]??track({recommended:e.level,byMode:{[CALIBRATED]:{}}});
  const mode=modeKey(e.mode) && (Object.hasOwn(prior.byMode,e.mode) || Object.keys(prior.byMode).length<31)
    ? e.mode:e.skill;
  const bucket={...(prior.byMode[mode]??counts())};
  bucket[outcome]=bounded(bucket[outcome]+1);
  const s:LearningTrack={...prior,byMode:{...prior.byMode,[mode]:bucket},lastOutcome:outcome};
  s[outcome]=bounded(s[outcome]+1);
  if(e.skill==='teens'&&e.level<=2&&outcome!=='practiceOnly')s.byMode[TEENS_INTRO]??=counts();
  const shown=[...(a?.fact && a.fact!==e.fact?[a.fact]:[]),e.fact];
  s.seen=[...recentFacts(state,e.skill).filter(f=>!shown.includes(f)),...shown].slice(-SEEN);
  if (outcome!=='practiceOnly') {
    // A late recovery deserves recognition, not a rung of independent
    // evidence. Count that task once, against the original stimulus.
    const evidence=outcome==='recoveredTransfer' && (a?.misses??0)>=2?'supported':outcome;
    updateRecommendation(s,!success(evidence) && a?.fact?{...e,fact:a.fact}:e,evidence);
  }
  const result:LearningEngineV1={...state,skills:{...state.skills,[e.skill]:s},
    recent:[...state.recent,e.id].slice(-RECENT)};
  if (result.active?.id===e.id) delete result.active;
  if (result.paused) {
    result.paused=result.paused.filter(p=>p.id!==e.id);
    if (!result.paused.length) delete result.paused;
  }
  return result;
}
