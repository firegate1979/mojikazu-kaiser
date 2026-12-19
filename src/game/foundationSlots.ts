import type { Save, SugorokuRun } from './save';
import type { PilotId } from './pilotProfiles';
import { studySeed } from './studyV90';
import type { Question } from '../learning/curriculum';
import { commitFoundation, newFoundation, planLesson, type FoundationResult, type FrozenLesson } from '../learning/foundation';

type Lane = 'board' | 'practice';
export const boardFoundationId = (run:SugorokuRun) => 'board:' + run.atPlay + ':' + run.seed + ':' + run.board.solved;

export function frozenFoundation(save:Save,lane:Lane,id:string|undefined) {
  const lesson=save.foundationV1?.lessons[lane];
  return lesson && lesson.id===id ? lesson : undefined;
}

export function freezeFoundation(save:Save,lane:Lane,id:string,q:Question,source:string,offer?:{initialLevel:number;level:number;fixed:boolean}):Save {
  const owner=save.journeyV1?.owner ?? save.foundationV1?.owner;
  if(!owner || frozenFoundation(save,lane,id))return save;
  const prior=save.foundationV1;
  const plan=planLesson(owner,prior,q,studySeed(id));
  if(!plan)return save;
  const state=prior??newFoundation(owner);
  const lesson:FrozenLesson={id,plan,source,initial:offer?.initialLevel,presented:offer?.level,fixed:offer?.fixed};
  return {...save,foundationV1:{...state,lessons:{...state.lessons,[lane]:lesson}}};
}

export function rememberFoundationChoice(save:Save,lane:Lane,id:string,choice:number):Save {
  const state=save.foundationV1;
  const lesson=frozenFoundation(save,lane,id);
  if(!state||!lesson||lesson.firstChoice!==undefined||!lesson.plan.choices.includes(choice))return save;
  return {...save,foundationV1:{...state,lessons:{...state.lessons,[lane]:{...lesson,firstChoice:choice}}}};
}

export function settleFoundation(save:Save,owner:PilotId,lesson:FrozenLesson,session:string,result:FoundationResult):Save {
  const state=save.foundationV1??newFoundation(owner);
  if(state.owner!==owner)return save;
  const next=commitFoundation(state,lesson,session,result);
  return state===next?save:{...save,foundationV1:next};
}
