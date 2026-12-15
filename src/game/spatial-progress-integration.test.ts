import {expect,it} from 'vitest';
import {bridgeHint,editBridge,isSpatial} from '../learning/spatial';
import {voiceIds} from '../audio/voice';
import {createMission,type Mode} from '../learning/curriculum';
import {brainVoices,isBrain} from '../learning/brain';
import {questionsForSugoroku} from './save';
import {newPilotSave,pilotSaveKey,persistPilotSave,readPilotSave} from './pilotProfiles';
import {setProgressPreset,setProgressRoute,setProgressTheme} from './progressSettings';
import {advanceSpatialPractice,commitSugorokuAnswer,completeSugoroku,currentSugorokuQuestion,finishSpatialPractice,
  latchSpatialPractice,makeSugorokuRun,newSave,questionForCognitive,readSave,
  saveSpatialPracticeInput,startCognitive,startSpatialPractice,storeSugorokuSpatial,syncSugorokuProgress,type Save} from './save';
import {spatialAttemptId,spatialQuestionFor} from './spatialPractice';
import {boardReducer,currentBoardChallenge,type BoardSlotId} from './sugoroku';

const load=(s:Save)=>readSave({getItem:()=>JSON.stringify(s)});
function step(save:Save,face=6):Save {
  const run=save.sugoroku!, board=run.board;
  if(board.phase==='question'){
    const slotId=currentBoardChallenge(board)?.slotId;
    expect(slotId).toBeDefined();
    const pending={index:board.solved,slotId,first:true,charge:2 as const,eligible:true};
    return commitSugorokuAnswer(load({...save,sugoroku:{...run,pending}}));
  }
  if(board.phase==='complete') return save;
  const next=board.phase==='idle'?boardReducer(board,{type:'roll',value:face}):
    board.phase==='moving'?boardReducer(board,{type:'step',turn:board.v!==1?board.turn:undefined,pos:board.pos}):
      board.phase==='branch'?boardReducer(board,{type:'choose',branch:'reward'}):board;
  expect(next).not.toBe(board);
  return {...save,sugoroku:{...run,board:next}};
}
function reach(s:Save,slot:BoardSlotId) {
  for(let tick=0;tick<160;tick++){
    if(currentBoardChallenge(s.sugoroku!.board)?.slotId===slot) return s;
    s=step(s);
  }
  throw Error('unreachable '+slot);
}
function disk() {
  const records=new Map<string,string>();
  return {getItem:(key:string)=>records.get(key)??null,setItem:(key:string,value:string)=>{records.set(key,value);}};
}

it('keeps individual preset/route and practice state across swaps without overwriting earned distance',()=>{
  const storage=disk();
  const parent=setProgressRoute(setProgressTheme(setProgressPreset(undefined,'first'),'bridge',4),29);
  const ao={...newPilotSave('ao'),progressSettings:parent,distance:5};
  const riku={...newPilotSave('riku'),progressSettings:setProgressTheme(undefined,'camera',3)};
  persistPilotSave('ao',ao,storage);persistPilotSave('riku',riku,storage);
  const rikuBytes=storage.getItem(pilotSaveKey('riku'));
  let a=readPilotSave('ao',storage);
  const run=makeSugorokuRun(a,()=>.2);
  expect(run.atDistance).toBe(29);
  expect(makeSugorokuRun(readPilotSave('riku',storage),()=>.2).atDistance).toBe(0);
  a=startSpatialPractice(a,'bridge',()=>.25);
  const trial=a.spatialExercises?.bridge;
  if(!trial) throw Error('missing bridge');
  const q=spatialQuestionFor('bridge',trial);
  if(q.kind!=='bridge') throw Error('not bridge');
  expect(q.level).toBe(4);
  const hint=bridgeHint(q,q.initial)!;
  const partial=editBridge(q,q.initial,hint.cell,hint.edit);
  const id=spatialAttemptId('bridge',trial);
  a=saveSpatialPracticeInput(a,'bridge',id,{id:q.id,house:partial});
  persistPilotSave('ao',a,storage);
  expect(readPilotSave('ao',storage).spatialExercises?.bridge?.progress?.house).toEqual(partial);
  expect(readPilotSave('ao',storage).distance).toBe(5);
  expect(readPilotSave('riku',storage).spatialExercises?.bridge).toBeUndefined();
  expect(storage.getItem(pilotSaveKey('riku'))).toBe(rikuBytes);
});

it('uses manual levels directly in new v3 slots but only after the active question completes',()=>{
  let save={...newSave(),progressSettings:setProgressTheme(undefined,'bridge',2)};
  let s:Save={...save,sugoroku:makeSugorokuRun(save,()=>.112,undefined,3,1)};
  s=reach(s,'middle-link');
  const active=currentSugorokuQuestion(s.sugoroku!);
  expect(active).toMatchObject({kind:'bridge',level:2});
  s=syncSugorokuProgress({...s,progressSettings:setProgressTheme(setProgressTheme(s.progressSettings,'bridge',4),'camera',4)});
  expect(currentSugorokuQuestion(load(s).sugoroku!)).toEqual(active);
  expect(s.sugoroku?.nextProgressSettings).toBeTruthy();
  s=reach(s,'final-scan');
  expect(currentSugorokuQuestion(s.sugoroku!)).toMatchObject({kind:'camera',level:4});
  expect(s.sugoroku?.board.solved).toBe(8);
  expect(s.sugoroku?.nextProgressSettings).toBeUndefined();
  for(let i=0;i<4 && s.sugoroku?.board.phase!=='complete';i++) s=step(s);
  expect(s.sugoroku?.board).toMatchObject({v:3,pos:42,solved:10,phase:'complete'});
  expect(s.spatialScores?.bridge?.seen).toBe(1);
  expect(s.spatialScores?.camera?.seen).toBe(1);
  expect(completeSugoroku(s,()=>.2).distance).toBe(1);
});

it('keeps pre-spatial v3 identities and v2 untouched even after parent changes',()=>{
  const s={...newSave(),progressSettings:setProgressTheme(undefined,'bridge',4)};
  for(const v of [2,3] as const){
    const run=makeSugorokuRun(s,()=>.19,true,v,false);
    const saved=load({...s,sugoroku:run});
    expect(saved.sugoroku?.spatialVersion).toBeUndefined();
    expect(syncSugorokuProgress(saved)).toBe(saved);
    if(v===3) expect(isSpatial(currentSugorokuQuestion(reach(saved,'middle-link').sugoroku!))).toBe(false);
  }
});

it('latches one standalone result before reveal and resumes without counting the old result twice',()=>{
  let s=startSpatialPractice({...newSave(),progressSettings:setProgressTheme(undefined,'camera',4)},'camera',()=>.3);
  const trial=s.spatialExercises!.camera!, id=spatialAttemptId('camera',trial), q=spatialQuestionFor('camera',trial);
  if(q.kind!=='camera') throw Error('not camera');
  s=saveSpatialPracticeInput(s,'camera',id,{id:q.id,plane:'right',wrong:1});
  expect(load(s).spatialExercises?.camera?.progress).toMatchObject({plane:'right',wrong:1});
  s=latchSpatialPractice(s,'camera',id,true);
  expect(s.spatialScores?.camera?.seen??0).toBe(0);
  const resumed=startSpatialPractice(load(s),'camera',()=>.7);
  expect(resumed.spatialExercises?.camera?.answered).toBe(true);
  expect(resumed.spatialScores?.camera).toMatchObject({level:1,seen:1,first:0});
  expect(finishSpatialPractice(resumed,'camera',id)).toBe(resumed);
  expect(advanceSpatialPractice(resumed,'camera',id,()=>.7).spatialExercises?.camera).toMatchObject({serial:2,level:4});
});

it('applies forced shiri/compose practice immediately without awarding artificial mastery',()=>{
  let s=startCognitive(newSave(),'mora',()=>.18);
  const id=s.cognitiveRun?.id;
  s=startCognitive({...s,progressSettings:setProgressTheme(undefined,'mora',4)},'mora',()=>.77);
  expect(s.cognitiveRun?.id).not.toBe(id);
  expect(questionForCognitive(s.cognitiveRun)).toMatchObject({kind:'mora',level:4});
  expect(s.cognitiveProgress?.mora).toBeUndefined();
  s=startCognitive({...s,progressSettings:setProgressTheme(s.progressSettings,'compose',3)},'compose',()=>.7);
  expect(questionForCognitive(s.cognitiveRun)).toMatchObject({kind:'compose',level:3});
  expect(s.cognitiveProgress?.compose).toBeUndefined();
});


it('manual variants and spatial questions use recorded prompts, hints and success cues',()=>{
  const kinds:Mode[]=['numbers','letters','scan','maze','memory','shape','pattern','dots','tangram'];
  const perTheme={numbers:4,letters:4,scan:4,maze:4,memory:4,shape:4,pattern:4,dots:4,tangram:4,bridge:4,camera:4} as const;
  const save={...newSave(),progressSettings:{preset:'auto' as const,perTheme}};
  for(let n=1;n<=10;n++){
    let state=n;
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/0x100000000);
    const all=[...kinds.flatMap(kind=>createMission(kind,save,n,random,n%4)),...questionsForSugoroku(makeSugorokuRun(save,random))];
    for(const q of all) {
      const lines=isSpatial(q)||q.kind==='share'?[q.voice,q.hint,q.win]:isBrain(q)?brainVoices(q):[q.voice];
      for(const voice of lines) expect(voiceIds(voice),q.kind+': '+voice).toBeDefined();
    }
  }
});
