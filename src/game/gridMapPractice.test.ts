import { describe, expect, it } from 'vitest';
import { voiceIds } from '../audio/voice';
import { gridMapVoices, isGridMap } from '../learning/gridMap';
import { makeSugorokuRun, currentSugorokuQuestion, newSave, readSave, syncSugorokuProgress,
  advanceGridMapPractice, finishGridMapPractice, latchGridMapPractice, saveGridMapPracticeInput,
  startGridMapPractice, storeSugorokuGridMap, commitSugorokuAnswer, type Save, type SugorokuRun } from './save';
import { gridMapAttemptId, gridMapAutoLevel, gridMapQuestionFor, recordGridMapObservation,
  readGridMapObservations } from './gridMapPractice';
import { currentBoardChallenge, boardReducer } from './sugoroku';
import { progressLevel, setProgressTheme } from './progressSettings';
import { newPilotSave, persistPilotSave, pilotSaveKey, readPilotSave } from './pilotProfiles';

const reread=(s:Save)=>readSave({getItem:()=>JSON.stringify(s)});
function reachGridMap(initial:SugorokuRun) {
  let board=initial.board;
  for(let i=0;i<140;i++){
    const run={...initial,board}, q=currentSugorokuQuestion(run);
    if(isGridMap(q))return {run,q};
    const slot=currentBoardChallenge(board);
    const next=board.phase==='idle'?boardReducer(board,{type:'roll',value:6}):
      board.phase==='moving'?boardReducer(board,{type:'step',pos:board.pos,turn:board.v!==1?board.turn:undefined}):
      board.phase==='branch'?boardReducer(board,{type:'choose',branch:'reward'}):
      slot?boardReducer(board,{type:'solve',index:board.solved,slotId:slot.slotId}):board;
    if(next===board)break;
    board=next;
  }
  throw Error('Expected a reachable grid map under repeated maximum rolls');
}
describe('Grid Map pilot-specific evidence and transactions',()=>{
  it.each([1,2,3,4] as const)('uses manual Lv%i and latches a real answer once',level=>{
    let s=startGridMapPractice({...newSave(),progressSettings:setProgressTheme(undefined,'gridMap',level)},()=>.06);
    const e=s.gridMapExercise!,id=gridMapAttemptId(e),q=gridMapQuestionFor(e);
    expect(q.level).toBe(level);
    expect(e.forced).toBe(level);
    expect(latchGridMapPractice(s,id,true)).toBe(s);
    expect(saveGridMapPracticeInput(s,id,{id:q.id,choice:-1})).toBe(s);
    expect(saveGridMapPracticeInput(s,id,{id:'other',choice:q.answer})).toBe(s);
    if(level===2)s=saveGridMapPracticeInput(s,id,{id:q.id,assisted:true});
    if(level===3)s=saveGridMapPracticeInput(s,id,{id:q.id,wrong:true});
    s=saveGridMapPracticeInput(s,id,{id:q.id,choice:q.answer});
    s=reread(s);
    expect(s.gridMapExercise?.progress?.choice).toBe(q.answer);
    const pending=latchGridMapPractice(s,id,true);
    expect(pending.gridMapProgress).toBeUndefined();
    expect(latchGridMapPractice(pending,id,true)).toBe(pending);
    s=startGridMapPractice(reread(pending));
    const assisted=level===2||level===3;
    expect(s.gridMapProgress?.[level]).toMatchObject({completed:1,supported:+assisted,independent:+!assisted});
    expect(finishGridMapPractice(s,id)).toBe(s);
    expect(s.cognitiveDaily).toBe(1);
    expect(s.shareProgress).toBeUndefined();
    expect(advanceGridMapPractice(s,'stale')).toBe(s);
    const next=advanceGridMapPractice(s,id,()=>.06).gridMapExercise!;
    expect(next.serial).toBe(2);
    expect(gridMapQuestionFor(next).id).not.toBe(q.id);
  });

  it('validates saved evidence and isolates Auto, manual overrides and exercises between pilots',()=>{
    const files=new Map<string,string>();
    const store={getItem:(k:string)=>files.get(k)??null,setItem:(k:string,v:string)=>{files.set(k,v);}};
    let p:Save['gridMapProgress'];
    for(let i=0;i<5;i++)p=recordGridMapObservation(p,1,i!==2);
    expect(gridMapAutoLevel(readGridMapObservations(p))).toBe(2);
    expect(readGridMapObservations({2:{completed:4,independent:0,supported:9,ready:true}})).toBeUndefined();
    let ao:Save={...newPilotSave('ao'),gridMapProgress:p};
    const riku=startGridMapPractice({...newPilotSave('riku'),progressSettings:setProgressTheme(undefined,'gridMap',4)},()=>.07);
    persistPilotSave('riku',riku,store);
    const savedRiku=files.get(pilotSaveKey('riku'));
    ao=startGridMapPractice(ao,()=>.07);
    persistPilotSave('ao',ao,store);
    expect(readPilotSave('ao',store).gridMapExercise?.level).toBe(2);
    expect(readPilotSave('riku',store).gridMapExercise?.level).toBe(4);
    expect(readPilotSave('riku',store).gridMapProgress).toBeUndefined();
    expect(files.get(pilotSaveKey('riku'))).toBe(savedRiku);
  });

  it('uses Board manual levels, defers edits without invalidating the active question, and resumes exactly once',()=>{
    const s={...newSave(),progressSettings:setProgressTheme(undefined,'gridMap',3)};
    const {run,q}=reachGridMap(makeSugorokuRun(s,()=>.01,false,3,4));
    expect(run.spatialVersion).toBe(4);
    expect(q.level).toBe(3);
    const slot=currentBoardChallenge(run.board)!;
    const pending={index:run.board.solved,slotId:slot.slotId,first:true,charge:4 as const};
    const forged=reread({...s,sugoroku:{...run,pending,gridMapInput:{id:q.id,choice:-1}}});
    expect(forged.sugoroku?.pending).toBeUndefined();
    expect(commitSugorokuAnswer({...s,sugoroku:{...run,pending}}).gridMapProgress).toBeUndefined();
    const input=storeSugorokuGridMap(run,{id:q.id,choice:q.answer,wrong:true});
    const edited={...s,progressSettings:setProgressTheme(s.progressSettings,'gridMap',4),sugoroku:{...input,pending}};
    const frozen=reread(syncSugorokuProgress(edited));
    expect(frozen.sugoroku?.pending).toBeDefined();
    expect(currentSugorokuQuestion(frozen.sugoroku!)).toEqual(q);
    expect(progressLevel(frozen.sugoroku?.nextProgressSettings??undefined,'gridMap')).toBe(4);
    const advanced=commitSugorokuAnswer(frozen);
    expect(advanced.sugoroku?.gridMapInput).toBeUndefined();
    expect(advanced.sugoroku?.board.solved).toBe(run.board.solved+1);
    expect(advanced.sugoroku?.earned).toBe(run.earned+2);
    expect(progressLevel(advanced.sugoroku?.profile.progressSettings,'gridMap')).toBe(4);
    expect(advanced.gridMapProgress?.[3]).toMatchObject({completed:1,supported:1,independent:0});
    expect(commitSugorokuAnswer(advanced)).toBe(advanced);
    for(const marker of [false,true,2,3] as const){
      const legacy=makeSugorokuRun(s,()=>.01,false,3,marker);
      const changed={...edited,sugoroku:legacy};
      expect(legacy.profile.progressSettings?.perTheme?.gridMap).toBeUndefined();
      expect(syncSugorokuProgress(changed)).toBe(changed);
    }
  });

  it('ships the full offline voice set without relying on browser speech',()=>{
    for(const line of gridMapVoices())expect(voiceIds(line),line).toBeDefined();
  });
});
