import {describe,expect,it} from 'vitest';
import {shareVoices,newShareProgress,editShareProgress,shareComplete,shareClassification,SHARE_DEPOT,
  shareCarCapacity,type ShareQuestion,type ShareProgress} from '../learning/share';
import {newPilotSave,persistPilotSave,pilotSaveKey,readPilotSave} from './pilotProfiles';
import {setProgressTheme,progressLevel} from './progressSettings';
import {
  advanceSharePractice,commitSugorokuAnswer,currentSugorokuQuestion,finishSharePractice,latchSharePractice,
  makeSugorokuRun,newSave,readSave,saveSharePracticeInput,startSharePractice,storeSugorokuShare,
  syncSugorokuProgress,type Save,type SugorokuRun,
} from './save';
import {shareAttemptId,shareAutoLevel,shareQuestionFor,recordShareObservation,readShareObservations} from './sharePractice';
import {boardReducer,currentBoardChallenge} from './sugoroku';
import {voiceIds} from '../audio/voice';

const load=(s:Save)=>readSave({getItem:()=>JSON.stringify(s)});
function solve(q:ShareQuestion):ShareProgress {
  let state=newShareProgress(q);
  if(q.level===4){
    const count=shareCarCapacity(q)*q.carriages;
    // Reversed insertion order tests a valid, non-default allocation.
    for(let i=q.passengers-1;i>=0;i--)state=editShareProgress(q,state,
      {type:'assign',passenger:i,destination:i>=count?SHARE_DEPOT:q.carriages-1-i%q.carriages});
  } else {
    const n=Math.min(q.passengers,q.seats);
    for(let i=n-1;i>=0;i--)state=editShareProgress(q,state,{type:'pair',passenger:i,seat:n-1-i});
    if(q.level>1)state=editShareProgress(q,state,{type:'classify',value:shareClassification(q)});
  }
  expect(shareComplete(q,state)).toBe(true);
  return state;
}
function seekShare(initial:SugorokuRun):SugorokuRun {
  let board=initial.board;
  for(let i=0;i<140;i++){
    const run={...initial,board}, q=currentSugorokuQuestion(run);
    if(q?.kind==='share')return run;
    const slot=currentBoardChallenge(board);
    const next=board.phase==='idle'?boardReducer(board,{type:'roll',value:6}):
      board.phase==='moving'?boardReducer(board,{type:'step',pos:board.pos,turn:board.v!==1?board.turn:undefined}):
      board.phase==='branch'?boardReducer(board,{type:'choose',branch:'reward'}):
      slot?boardReducer(board,{type:'solve',index:board.solved,slotId:slot.slotId}):board;
    if(next===board)break;
    board=next;
  }
  throw new Error('test seed should reach share');
}

describe('わけっこ しゃこ per-pilot evidence',()=>{
  it.each([1,2,3,4] as const)('validates Lv%i, retains provisional editing, and commits a real answer once',level=>{
    let s=startSharePractice({...newSave(),progressSettings:setProgressTheme(undefined,'share',level)},()=>.49);
    const attempt=s.shareExercise!, id=shareAttemptId(attempt), q=shareQuestionFor(attempt);
    expect(q).toMatchObject({kind:'share',level});
    expect(latchSharePractice(s,id,true)).toBe(s);
    const progress=solve(q);
    const foreign={id:q.id+'other',state:progress};
    expect(saveSharePracticeInput(s,id,foreign)).toBe(s);
    s=saveSharePracticeInput(s,id,{id:q.id,state:progress,...(level===2?{wrong:1}: {})});
    expect(load(s).shareExercise?.progress?.state).toEqual(progress);
    const pending=latchSharePractice(s,id,true);
    expect(pending.shareProgress).toBeUndefined();
    expect(latchSharePractice(pending,id,true)).toBe(pending);
    s=startSharePractice(load(pending),()=>.8);
    expect(s.shareExercise?.answered).toBe(true);
    expect(s.shareProgress?.[level]).toMatchObject({completed:1,independent:level===2?0:1,supported:level===2?1:0});
    expect(finishSharePractice(s,id)).toBe(s);
    expect(advanceSharePractice(s,'stale')).toBe(s);
    expect(advanceSharePractice(s,id,()=>.49).shareExercise?.serial).toBe(2);
  });

  it('preserves exactly the selected pilot’s observation and restores actual earned Auto',()=>{
    const data=new Map<string,string>(), storage={
      getItem:(k:string)=>data.get(k)??null, setItem:(k:string,v:string)=>{data.set(k,v);},
    };
    let s=newPilotSave('ao');
    let scores:Save['shareProgress'];
    for(let i=0;i<5;i++)scores=recordShareObservation(scores,1,i!==0);
    scores=recordShareObservation(scores,1,false);
    expect(shareAutoLevel(readShareObservations(scores))).toBe(2);
    const b={...newPilotSave('riku'),progressSettings:setProgressTheme(undefined,'share',4)};
    persistPilotSave('riku',b,storage);
    const bytes=data.get(pilotSaveKey('riku'));
    s=startSharePractice({...s,shareProgress:scores,progressSettings:setProgressTheme(undefined,'share','auto')},()=>.61);
    expect(s.shareExercise?.level).toBe(2);
    persistPilotSave('ao',s,storage);
    expect(readPilotSave('ao',storage).shareProgress?.[1]?.completed).toBe(6);
    expect(readPilotSave('riku',storage).shareProgress).toBeUndefined();
    expect(readPilotSave('riku',storage).shareExercise).toBeUndefined();
    expect(data.get(pilotSaveKey('riku'))).toBe(bytes);
    expect(readShareObservations({1:{independent:10,supported:7,completed:4,ready:true}})).toBeUndefined();
  });

  it('pins Board input and settings on the active slot and commits validated work after reload',()=>{
    const s=newSave();
    s.progressSettings=setProgressTheme(undefined,'share',3);
    const active=seekShare(makeSugorokuRun(s,()=>.03,true,3,6));
    const q=currentSugorokuQuestion(active)!;
    if(q.kind!=='share')throw Error('fixture');
    expect(q.level).toBe(3);
    const board=active.board, slotId=currentBoardChallenge(board)!.slotId;
    const a={index:board.solved,slotId,first:true,charge:4 as const};
    const valid=storeSugorokuShare(active,{id:q.id,state:solve(q),assisted:true});
    const edited={...s,progressSettings:setProgressTheme(s.progressSettings,'share',4),sugoroku:{...valid,pending:a}};
    const deferred=load(syncSugorokuProgress(edited));
    expect(currentSugorokuQuestion(deferred.sugoroku!)).toEqual(q);
    expect(progressLevel(deferred.sugoroku?.nextProgressSettings??undefined,'share')).toBe(4);
    const done=commitSugorokuAnswer(deferred);
    expect(done.shareProgress?.[3]).toMatchObject({completed:1,independent:0,supported:1});
    expect(done.sugoroku?.shareInput).toBeUndefined();
    expect(done.sugoroku?.board.solved).toBe(board.solved+1);
    expect(done.sugoroku?.earned).toBe(active.earned+2);
    expect(commitSugorokuAnswer(done)).toBe(done);
    const forged=load({...s,sugoroku:{...active,pending:a}});
    expect(forged.sugoroku?.pending).toBeUndefined();
    expect(commitSugorokuAnswer(forged).shareProgress).toBeUndefined();
    for(const old of [true,2,false] as const){
      const legacy=makeSugorokuRun(s,()=>.03,true,3,old);
      const changed={...s,progressSettings:setProgressTheme(s.progressSettings,'share',1),sugoroku:legacy};
      expect(syncSugorokuProgress(changed)).toBe(changed);
    }
  });

  it('records all eleven spoken share cues, with no missing runtime prompt',()=>{
    for(const line of shareVoices())expect(voiceIds(line),line).toBeDefined();
  });
});
