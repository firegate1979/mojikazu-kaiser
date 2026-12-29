import type { Question, Profile } from '../learning/curriculum';
import type { Lv4 } from '../learning/brainTypes';
import { adaptQuestionLevel, anotherOpening, equivalentQuestion, OPENINGS, questionPoolLevel } from '../learning/adaptiveQuestions';
import { learningFact, learningMode, learningOffer, learningSkill, recordLearning, storeLearningAttempt, learningAttempt,
  type Guide, type LearningAttempt, type LearningOutcome } from '../learning/learningEngine';
import { progressLevel, type ProgressTheme } from './progressSettings';
import type { Save } from './save';
import type { PilotId } from './pilotProfiles';
import { analyticsReasonBits, recordParentAnalyticsObservation, type AnalyticsLane, type AnalyticsLevel } from './parentAnalyticsV1';

/** Snapshot display-time context; never infer it from a later parent setting. */
export type StudyAnalyticsContext={
  day?:string;
  source:'board'|'mission'|'practice';
  guide?:Guide;
  mode?:string;
  level?:AnalyticsLevel;
  lane?:AnalyticsLane;
  reasons?:number;
};

export type StudyGateState = { revision:number; misses:number; assisted:boolean; hinting?:boolean; practiceOnly?:boolean };
export type BoardStudy = { ordinal:number; revision:number; level:Lv4; guide:0|1|2; initialLevel:Lv4; fixed:boolean;
  /** Which redraw avoids a question from the last few rides (0/absent: none). */
  opening?:number };
export const clampRevision=(x:unknown):number=>typeof x==='number'&&Number.isInteger(x)?Math.max(0,Math.min(128,x)):0;
const validLevel=(x:unknown):x is Lv4=>x===1||x===2||x===3||x===4;

export function readBoardStudy(raw:unknown, ordinal:number):BoardStudy|undefined {
  if(!raw||typeof raw!=='object')return;
  const x=raw as Partial<BoardStudy>;
  if(x.ordinal!==ordinal||!validLevel(x.level)||!validLevel(x.initialLevel)||(x.guide!==0&&x.guide!==1&&x.guide!==2))return;
  return {ordinal,revision:clampRevision(x.revision),level:x.level,initialLevel:x.initialLevel,guide:x.guide,fixed:x.fixed===true,
    ...(typeof x.opening==='number'&&Number.isInteger(x.opening)&&x.opening>0&&x.opening<=OPENINGS?{opening:x.opening}:{})};
}

export function skillTheme(q:Pick<Question,'kind'>):ProgressTheme {
  switch(q.kind) {
    case 'count':case 'pods':case 'load':case 'complement':case 'teens':return 'numbers';
    case 'read':case 'trace':case 'word':return 'letters';
    case 'compare':case 'order':case 'odd':return 'scan';
    default:return q.kind;
  }
}
export function questionLevel(q:Question,settings?:Profile['progressSettings']):Lv4 {
  return questionPoolLevel(q,settings);
}

export function studyOffer(save:Save,q:Question,settings=save.progressSettings) {
  const fixed=progressLevel(settings,skillTheme(q));
  const base=questionLevel(q,settings);
  return {...learningOffer(save.learningEngineV1,learningSkill(q),q.kind==='teens'?1:base,fixed),
    initialLevel:base,fixed:fixed!==undefined};
}

export function studySeed(key:string) {
  let n=2166136261;
  for(const c of key)n=Math.imul(n ^ c.charCodeAt(0),16777619);
  return n>>>0;
}

export function boardStudyQuestion(base:Question,study:BoardStudy|undefined,seed:number,profile:Profile):Question {
  if(!study)return base;
  const offer=study.level!==study.initialLevel||base.kind==='cargo'||base.kind==='pattern'||base.kind==='order'
    ? adaptQuestionLevel(base,seed,study.level,profile) : base;
  const initial=study.opening ? anotherOpening(offer,seed,study.opening,profile) : offer;
  return study.revision ? equivalentQuestion(initial,seed,study.revision,profile) : initial;
}

export function stateForStudy(save:Save,id:string):StudyGateState {
  const a=learningAttempt(save.learningEngineV1,id);
  return a ? {revision:a.variant,misses:a.misses,assisted:a.assisted,hinting:a.hinting,practiceOnly:a.practiceOnly} : {revision:0,misses:0,assisted:false};
}

export function updateStudyAttempt(save:Save,pilot:PilotId,id:string,q:Question,gate:StudyGateState,extra:Partial<LearningAttempt>={}):Save {
  const old=learningAttempt(save.learningEngineV1,id);
  if(old&&gate.revision<old.variant)return save;
  const next:LearningAttempt={...old,...extra,id,skill:learningSkill(q),variant:clampRevision(gate.revision),misses:gate.misses,
    assisted:gate.assisted,stage:extra.stage??old?.stage??0,hinting:gate.hinting,practiceOnly:gate.practiceOnly||old?.practiceOnly,
    fact:old?.fact??extra.fact??learningFact(q)};
  const learningEngineV1=storeLearningAttempt(save.learningEngineV1,pilot,next);
  return learningEngineV1===save.learningEngineV1?save:{...save,learningEngineV1};
}

export function commitStudy(save:Save,pilot:PilotId,id:string,session:string,q:Question,first:boolean,eligible:boolean,
  level?:Lv4, fixed?:boolean, assisted=false,originalFact?:string,context?:StudyAnalyticsContext):Save {
  const a=learningAttempt(save.learningEngineV1,id);
  const fact=learningFact(q);
  const recovered=!!a?.variant&&first&&eligible&&fact!==(originalFact??a.fact);
  const outcome:LearningOutcome=!eligible?'practiceOnly':recovered?'recoveredTransfer':
    first&&!assisted&&!a?.assisted&&!a?.misses?'independent':'supported';
  const skill=learningSkill(q),mode=learningMode(q);
  const askedLevel=level??questionLevel(q,save.progressSettings);
  const fixedOffer=fixed??(progressLevel(save.progressSettings,skillTheme(q))!==undefined);
  const old=save.learningEngineV1;
  const learningEngineV1=recordLearning(old,{owner:pilot,skill,mode,
    id,session,fact,level:askedLevel,fixed:fixedOffer,outcome});
  if(!learningEngineV1||learningEngineV1===old)return save;
  const learned={...save,learningEngineV1};
  const prior=old?.skills[skill],track=learningEngineV1.skills[skill];
  if(learningEngineV1.owner!==pilot||learningEngineV1.recent.at(-1)!==id||!track?.lastOutcome||prior===track)return learned;
  let reasons=context?.reasons??0;
  if(a?.misses||a?.variant)reasons|=analyticsReasonBits.retry;
  if(track.lastOutcome==='practiceOnly' && !reasons)reasons|=analyticsReasonBits.unknown;
  if((track.lastOutcome==='supported'||track.lastOutcome==='recoveredTransfer')&&!reasons)
    reasons|=analyticsReasonBits.unknown;
  return recordParentAnalyticsObservation(learned,pilot,{
    day:context?.day,source:context?.source??(id.startsWith('board:')?'board':id.startsWith('practice:')?'practice':'mission'),
    kind:skill,level:context?.level??askedLevel,lane:context?.lane??(fixedOffer?'fixed':'auto'),
    mode:context?.mode??mode,outcome:track.lastOutcome,guide:context?.guide??a?.guide,reasons,fact,session,
    guideChange:prior&&prior.guide!==track.guide?[prior.guide,track.guide]:undefined,
    recommendedChange:prior?.autoInitialized&&track.autoInitialized&&prior.recommended!==track.recommended?
      [prior.recommended,track.recommended]:undefined,
  });
}

export function practiceVariant<Q extends Question,T extends {seed:number}>(trial:T,get:(t:T)=>Q,id:string,revision:number): T {
  const from=get(trial);
  const fact=learningFact(from),mode=learningMode(from);
  let seed=studySeed(id+':'+revision);
  for(let i=0;i<40;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const candidate=i<24?{...trial,seed}:{...trial,seed,...('avoid' in trial?{avoid:[]}: {})};
    const to=get(candidate);
    if(learningMode(to)===mode&&learningFact(to)!==fact)return candidate;
  }
  return trial;
}
