import {noteFoundationDay} from '../learning/foundationReport';
import {parentAnalyticsDayLabel, parentAnalyticsDayNumber} from './parentAnalyticsV1';
import {readKanaAttempt, type KanaAttempt} from '../learning/kanaFoundation';
import {validQuantityChoice, type QuantitySupport} from '../learning/quantity';
import type { Save, SugorokuRun } from './save';
import type { PilotId } from './pilotProfiles';
import { studySeed } from './studyV90';
import type { Question } from '../learning/curriculum';
import {advancedKotoba, isKotobaResult, recordKotoba} from '../learning/kotoba';
import { commitFoundation, foundationMode, newFoundation, planLesson, type FoundationResult, type FrozenLesson } from '../learning/foundation';

type Lane = 'board' | 'practice';
export const boardStudySession = (run: Pick<SugorokuRun, 'seed' | 'atPlay'>) => 'board:' + run.seed.toString(36) + ':' + run.atPlay;
export const boardFoundationId = (run:SugorokuRun) => 'board:' + run.atPlay + ':' + run.seed + ':' + run.board.solved;

export function frozenFoundation(save:Save,lane:Lane,id:string|undefined) {
  const lesson=save.foundationV1?.lessons[lane];
  return lesson && lesson.id===id ? lesson : undefined;
}

export function freezeFoundation(save:Save,lane:Lane,id:string,q:Question,source:string,offer?:{initialLevel:number;level:number;fixed:boolean},session?:string):Save {
  const owner=save.journeyV1?.owner ?? save.foundationV1?.owner;
  if(!owner)return save;
  const prior=save.foundationV1, frozen=frozenFoundation(save,lane,id);
  const reconsiderReading=frozen?.plan.kind==='kotoba' && frozen.plan.domain==='reading' &&
    frozen.plan.stage>0 && foundationMode(prior,owner,'kana')!=='off';
  if(frozen && !reconsiderReading)return save;
  // The rotating deck brings its own number and kana themes round (never more
  // than two of them in one ride), so nothing else is replaced on that Board.
  const rotating = lane === 'board' && (save.sugoroku?.spatialVersion ?? 0) >= 7;
  if (rotating && q.kind === 'load') return save;
  const question = rotating ? q : source === 'outfit' && q.kind === 'dots' ? {kind: 'count' as const}
    : source === 'switch' && q.kind === 'mora' ? {kind:'read' as const} : q;
  const plan=planLesson(owner,prior,question,studySeed(id),{
    session, board: rotating, voice:save.sound&&save.voice, autoLevel:offer?.fixed ? undefined : offer?.level,
    kotoba:save.kotobaV1,kotobaBoard:lane==='board',
    wordMastered:save.learningEngineV1?.skills.word?.recommended===4,
  });
  if(!plan || frozen && !(plan.kind==='kotoba' && plan.domain==='reading' && plan.stage===0))return save;
  const state=prior??newFoundation(owner);
  const lesson:FrozenLesson={id,plan,source,initial:offer?.initialLevel,presented:offer?.level,fixed:offer?.fixed};
  return {...save,foundationV1:{...state,lessons:{...state.lessons,[lane]:lesson}}};
}

export function rememberFoundationChoice(save:Save,lane:Lane,id:string,choice:number):Save {
  const state=save.foundationV1;
  const lesson=frozenFoundation(save,lane,id);
  if(!state||!lesson||lesson.firstChoice!==undefined)return save;
  const plan=lesson.plan;
  if(plan.kind==='kana')return save;
  if(plan.kind==='kotoba' && choice!==0)return save;
  if(plan.kind!=='kotoba' && !(plan.kind==='quantity'?validQuantityChoice(plan,choice):plan.choices.includes(choice)))return save;
  return {...save,foundationV1:{...state,lessons:{...state.lessons,[lane]:{...lesson,firstChoice:choice}}}};
}

export function rememberFoundationSupport(save:Save,lane:Lane,id:string,support:QuantitySupport):Save {
  const state=save.foundationV1;
  const lesson=frozenFoundation(save,lane,id);
  if(!state||!lesson||lesson.support)return save;
  return {...save,foundationV1:{...state,lessons:{...state.lessons,[lane]:{...lesson,support}}}};
}

export function rememberKanaAttempt(save:Save,id:string,attempt:KanaAttempt):Save {
  const state=save.foundationV1;
  const lesson=frozenFoundation(save,'board',id);
  if (!state || lesson?.plan.kind!=='kana') return save;
  const kanaAttempt=readKanaAttempt({...lesson.kanaAttempt,...attempt},lesson.plan);
  if (!kanaAttempt) return save;
  return {...save,foundationV1:{...state,lessons:{...state.lessons,board:{...lesson,kanaAttempt}}}};
}

export function settleFoundation(save:Save,owner:PilotId,lesson:FrozenLesson,session:string,result:FoundationResult):Save {
  const state=save.foundationV1??newFoundation(owner);
  if(state.owner!==owner)return save;
  const next=commitFoundation(state,lesson,session,result);
  if(state===next)return save;
  const plan=lesson.plan;
  const kotobaV1=plan.kind==='kotoba' && isKotobaResult(result) ?
    recordKotoba(save.kotobaV1,plan,session,result,advancedKotoba(save.learningEngineV1,foundationMode(state,owner,'kana')!=='off')) : save.kotobaV1;
  const day = parentAnalyticsDayNumber(new Date());
  return {...save,...(kotobaV1?{kotobaV1}:{}),foundationV1:day === undefined ? next :
    noteFoundationDay(next,parentAnalyticsDayLabel(day),lesson,result)};
}
