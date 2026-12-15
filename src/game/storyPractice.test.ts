import { describe,expect,it } from 'vitest';
import { voiceIds } from '../audio/voice';
import { isStory, storyVoices } from '../learning/story';
import { newPilotSave,persistPilotSave,pilotSaveKey,readPilotSave } from './pilotProfiles';
import { progressLevel,setProgressTheme } from './progressSettings';
import { advanceStoryPractice,commitSugorokuAnswer,currentSugorokuQuestion,finishStoryPractice,latchStoryPractice,
  makeSugorokuRun,newSave,readSave,saveStoryPracticeInput,startStoryPractice,storeSugorokuStory,
  syncSugorokuProgress,type Save,type SugorokuRun } from './save';
import { cleanStoryInput,readStoryObservations,recordStoryObservation,storyAttemptId,storyAutoLevel,
  storyQuestionFor,type StoryEvidence } from './storyPractice';
import { boardReducer,currentBoardChallenge } from './sugoroku';

const load=(s:Save)=>readSave({getItem:()=>JSON.stringify(s)});
function reachStory(initial:SugorokuRun) {
  let board=initial.board;
  for(let i=0;i<140;i++){
    const run={...initial,board},q=currentSugorokuQuestion(run);
    if(isStory(q))return {run,q};
    const slot=currentBoardChallenge(board);
    const next=board.phase==='idle'?boardReducer(board,{type:'roll',value:6}):
      board.phase==='moving'?boardReducer(board,{type:'step',pos:board.pos,turn:board.v!==1?board.turn:undefined}):
      board.phase==='branch'?boardReducer(board,{type:'choose',branch:'reward'}):
      slot?boardReducer(board,{type:'solve',index:board.solved,slotId:slot.slotId}):board;
    if(next===board)break;
    board=next;
  }
  throw Error('Fixture must reach Story on the all-six route');
}
describe('Story evidence stays audibly qualified or visual, per pilot',()=>{
  it.each([1,2,3,4] as const)('latches manual Lv%i only after exposure and a valid complete answer',level=>{
    let s=startStoryPractice({...newSave(),progressSettings:setProgressTheme(undefined,'story',level),sound:true,voice:true},()=>.19);
    const e=s.storyExercise!,id=storyAttemptId(e),q=storyQuestionFor(e);
    expect(q.level).toBe(level);
    expect(saveStoryPracticeInput(s,id,{id:q.id,answers:[...q.answer]})).toBe(s);
    expect(saveStoryPracticeInput(s,id,{id:'different',exposure:'heard',answers:[...q.answer]})).toBe(s);
    expect(latchStoryPractice(s,id,true,true)).toBe(s);
    if(q.answer.length>1){
      s=saveStoryPracticeInput(s,id,{id:q.id,exposure:'heard',answers:q.answer.slice(0,1)});
      expect(latchStoryPractice(s,id,true,true)).toBe(s);
    }
    const mode:StoryEvidence=level===1?'independent':level===2||level===3?'supported':'visual';
    s=saveStoryPracticeInput(s,id,{id:q.id,exposure:mode==='visual'?'visual':'heard',answers:[...q.answer],
      ...(level===2?{replayed:true}:{}),...(level===3?{wrong:true}:{})});
    // A second input cannot wash away replay/miss/visual evidence.
    s=saveStoryPracticeInput(s,id,{id:q.id,exposure:'heard'});
    const pending=latchStoryPractice(s,id,true,true);
    expect(pending.storyExercise?.pending?.evidence).toBe(mode);
    expect(pending.storyProgress).toBeUndefined();
    expect(latchStoryPractice(pending,id,true,true)).toBe(pending);
    s=startStoryPractice(load(pending));
    expect(s.storyProgress?.[level]).toMatchObject({completed:1,[mode]:1});
    expect(s.gridMapProgress).toBeUndefined();
    expect(finishStoryPractice(s,id)).toBe(s);
    expect(advanceStoryPractice(s,'stale')).toBe(s);
    const next=advanceStoryPractice(s,id,()=>.19).storyExercise!;
    expect(next.serial).toBe(2);
    expect(storyQuestionFor(next).id).not.toBe(q.id);
  });

  it('mute and failed audio cannot grant listening mastery even with a correct answer',()=>{
    let s=startStoryPractice({...newSave(),sound:false},()=>.44);
    const e=s.storyExercise!, q=storyQuestionFor(e), id=storyAttemptId(e);
    s=saveStoryPracticeInput(s,id,{id:q.id,exposure:'heard',answers:[...q.answer]});
    expect(s.storyExercise?.progress?.exposure).toBe('visual');
    s=finishStoryPractice(latchStoryPractice(s,id,true,true),id);
    expect(s.storyProgress?.[1]).toEqual({independent:0,supported:0,visual:1,completed:1,recent:[]});
    let other=startStoryPractice({...newSave(),sound:true,voice:true},()=>.44);
    const t=other.storyExercise!, tid=storyAttemptId(t), question=storyQuestionFor(t);
    other=saveStoryPracticeInput(other,tid,{id:question.id,exposure:'heard',answers:[...question.answer]});
    expect(latchStoryPractice(other,tid,true,false).storyExercise?.pending?.evidence).toBe('visual');
    expect(readStoryObservations({1:{independent:0,supported:0,visual:3,completed:3,recent:[true],ready:true}}))
      .toEqual({1:{independent:0,supported:0,visual:3,completed:3,recent:[]}});
  });

  it('restores an interrupted listening start without fabricating a completed exposure',()=>{
    let s=startStoryPractice({...newSave(),sound:true,voice:true},()=>.68);
    const e=s.storyExercise!,q=storyQuestionFor(e),id=storyAttemptId(e);
    s=saveStoryPracticeInput(s,id,{id:q.id,started:true});
    s=load(s);
    expect(s.storyExercise?.progress).toEqual({id:q.id,started:true});
    expect(latchStoryPractice(s,id,true,true)).toBe(s);
    expect(saveStoryPracticeInput(s,id,{id:q.id,answers:[...q.answer]})).toBe(s);
  });

  it('visual practice does not enter the audible Auto window and the two pilots remain independent',()=>{
    const files=new Map<string,string>();
    const storage={getItem:(k:string)=>files.get(k)??null,setItem:(k:string,v:string)=>{files.set(k,v);}};
    let p:Save['storyProgress'];
    for(let i=0;i<30;i++)p=recordStoryObservation(p,1,'visual');
    expect(storyAutoLevel(p)).toBe(1);
    for(const kind of ['supported','independent','independent','independent','independent'] as const)p=recordStoryObservation(p,1,kind);
    expect(storyAutoLevel(readStoryObservations(p))).toBe(2);
    p=recordStoryObservation(p,1,'visual');
    expect(p[1]?.recent).toEqual([false,true,true,true,true]);
    const ao=startStoryPractice({...newPilotSave('ao'),storyProgress:p},()=>.22);
    const riku=startStoryPractice({...newPilotSave('riku'),progressSettings:setProgressTheme(undefined,'story',4)},()=>.22);
    persistPilotSave('riku',riku,storage);
    const savedRiku=files.get(pilotSaveKey('riku'));
    persistPilotSave('ao',ao,storage);
    expect(readPilotSave('ao',storage).storyExercise?.level).toBe(2);
    expect(readPilotSave('riku',storage).storyExercise?.level).toBe(4);
    expect(readPilotSave('riku',storage).storyProgress).toBeUndefined();
    expect(files.get(pilotSaveKey('riku'))).toBe(savedRiku);
  });

  it('integrates pending visual answers once in Board, isolates old runs, defers active difficulty edits',()=>{
    const s={...newSave(),sound:false,progressSettings:setProgressTheme(undefined,'story',4)};
    const {run,q}=reachStory(makeSugorokuRun(s,()=>.05,false,3,5));
    expect(run.spatialVersion).toBe(5);
    expect(q.level).toBe(4);
    const slot=currentBoardChallenge(run.board)!;
    const pending={index:run.board.solved,slotId:slot.slotId,first:true,eligible:true,charge:4 as const};
    const forged=load({...s,sugoroku:{...run,pending,storyInput:{id:q.id,answers:[...q.answer]}}});
    expect(forged.sugoroku?.pending).toBeUndefined();
    expect(cleanStoryInput(q,{id:q.id,answers:[...q.answer]})).toBeUndefined();
    const valid=storeSugorokuStory(run,{id:q.id,exposure:'visual',answers:[...q.answer]});
    const changed={...s,progressSettings:setProgressTheme(s.progressSettings,'story',3),sugoroku:{...valid,pending}};
    const frozen=load(syncSugorokuProgress(changed));
    expect(currentSugorokuQuestion(frozen.sugoroku!)).toEqual(q);
    expect(progressLevel(frozen.sugoroku?.nextProgressSettings??undefined,'story')).toBe(3);
    const advanced=commitSugorokuAnswer(frozen);
    expect(advanced.storyProgress?.[4]).toMatchObject({completed:1,independent:0,supported:0,visual:1});
    expect(advanced.sugoroku?.earned).toBe(run.earned+2);
    expect(advanced.sugoroku?.board.solved).toBe(run.board.solved+1);
    expect(advanced.sugoroku?.storyInput).toBeUndefined();
    expect(commitSugorokuAnswer(advanced)).toBe(advanced);
    for(const version of [false,true,2,3,4] as const){
      const older=makeSugorokuRun(s,()=>.05,false,3,version);
      const prior={...changed,sugoroku:older};
      expect(older.profile.progressSettings?.perTheme?.story).toBeUndefined();
      expect(syncSugorokuProgress(prior)).toBe(prior);
    }
  });

  it('maps every authored line to a neural clip',()=>{
    for(const line of storyVoices())expect(voiceIds(line),line).toBeDefined();
  });
});
