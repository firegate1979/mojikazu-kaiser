import { expect, test } from 'vitest';
import { activePilotKey, newPilotSave, persistPilotSave, pilotSaveKey, readPilotSave, selectPilot } from './pilotProfiles';
import { boardReducer, currentBoardChallenge, diceFaceLimit, type BoardSlotId } from './sugoroku';
import { advanceCognitive, commitCognitiveAnswer, commitSugorokuAnswer, completeSugoroku, currentSugorokuQuestion,
  makeSugorokuRun, markMoraAttempt, newSave, questionForCognitive, readSave, redoCognitive,
  startCognitive, storeSugorokuMaze, type Save } from './save';
import { mazeStart, mazeStep } from '../learning/maze';

function harness() {
  const map=new Map<string,string>();
  const storage={getItem:(key:string)=>map.get(key)??null,setItem:(key:string,value:string)=>{map.set(key,value);}};
  return {map,storage};
}
const reload=(save:Save)=>readSave({getItem:()=>JSON.stringify(save)});
function progress(save:Save, face=6, branch:'reward'|'thrill'='reward'):Save {
  const run=save.sugoroku!;
  const board=run.board;
  const slotId=currentBoardChallenge(board)?.slotId;
  if(board.phase==='question') {
    // Simulate the boundary after the UI has saved a correct answer but
    // before its attack/animation can dispatch the navigation callback.
    const frozen=reload({...save,sugoroku:{...run,pending:{index:board.solved,slotId,charge:2,first:true,eligible:true}}});
    const next=commitSugorokuAnswer(frozen);
    expect(commitSugorokuAnswer(next)).toBe(next);
    return next;
  }
  if(board.phase==='complete') return save;
  const next=board.phase==='idle' ? boardReducer(board,{type:'roll',value:Math.min(face,diceFaceLimit(board))})
    : board.phase==='moving' ? boardReducer(board,{type:'step',turn:board.v!==1?board.turn:undefined,pos:board.pos})
      : board.phase==='branch' ? boardReducer(board,{type:'choose',branch}) : boardReducer(board,{type:'resume'});
  expect(next).not.toBe(board);
  return {...save,sugoroku:{...run,board:next}};
}
function atSlot(s:Save,target:BoardSlotId) {
  for(let n=0;n<200;n++) {
    if(currentBoardChallenge(s.sugoroku!.board)?.slotId===target) return s;
    s=progress(s);
  }
  throw new Error('unreachable slot '+target);
}

test('v3の6連発＋寄り道復元は双子で独立。迷路・10問・報酬を一度だけ保存',()=>{
  const {map,storage}=harness();
  let ao=newPilotSave('ao'), riku=newPilotSave('riku');
  ao={...ao,sugoroku:makeSugorokuRun(ao,()=>.25,undefined,3,2)};
  riku={...riku,sugoroku:makeSugorokuRun(riku,()=>.25,false,3,2)};
  ao=atSlot(ao,'maze');
  const q=currentSugorokuQuestion(ao.sugoroku!);
  if(q?.kind!=='maze') throw new Error('maze architecture');
  const start=mazeStart(q), adjacent=q.adj[q.start][0];
  const attempt=mazeStep(q,start,adjacent).state;
  ao={...ao,sugoroku:storeSugorokuMaze(ao.sugoroku!,{v:1,seed:q.seed,level:q.level,state:attempt,assisted:true})};
  const beforeAo=ao.sugoroku!;
  expect(beforeAo.mazeProgress?.state.trail.at(-1)).toBe(adjacent);
  expect(persistPilotSave('ao',ao,storage)).toBe(true);
  expect(persistPilotSave('riku',riku,storage)).toBe(true);
  const beforeRiku=map.get(pilotSaveKey('riku'));
  expect(selectPilot('riku',storage)).toBe(true);
  expect(readPilotSave('riku',storage).sugoroku?.board.solved).toBe(0);
  expect(currentSugorokuQuestion(readPilotSave('riku',storage).sugoroku!)?.kind).toBe('compose');
  expect(selectPilot('ao',storage)).toBe(true);
  expect(map.get(activePilotKey)).toBe('ao');
  ao=readPilotSave('ao',storage);
  expect(ao.sugoroku?.mazeProgress).toEqual(beforeAo.mazeProgress);
  expect(currentSugorokuQuestion(ao.sugoroku!)).toEqual(q);
  for(let n=0;n<100 && ao.sugoroku?.board.phase!=='complete';n++) ao=progress(ao);
  expect(ao.sugoroku?.board).toMatchObject({v:3,pos:42,phase:'complete',solved:10});
  expect(ao.brainStats.maze?.seen).toBe(1);
  expect(ao.sugoroku?.mazeProgress).toBeUndefined();
  const next=completeSugoroku(ao,()=>.2);
  expect(next).toMatchObject({distance:1,plays:1,sugorokuReward:{phase:'theater'}});
  expect(completeSugoroku(next)).toBe(next);
  expect(persistPilotSave('ao',next,storage)).toBe(true);
  expect(map.get(pilotSaveKey('riku'))).toBe(beforeRiku);
});

test('過去の拍数回答は進行のみ、次の新問題だけを新コースへ記録',()=>{
  const initial=newSave();
  let old:Save={...initial,sugoroku:makeSugorokuRun(initial,()=>.71,true,2)};
  for(let n=0;n<180&&!['mora'].includes(currentSugorokuQuestion(old.sugoroku!)?.kind??'');n++) old=progress(old,2);
  const run=old.sugoroku!;
  expect(currentSugorokuQuestion(run)?.kind).toBe('mora');
  const pending={index:run.board.solved,charge:2 as const,first:true,eligible:true};
  const legacy=reload({...old,moraCourse:undefined,sugoroku:{...run,moraVersion:undefined,pending}});
  expect(legacy.sugoroku?.pending?.legacyMora).toBe(true);
  const migrated=commitSugorokuAnswer(legacy);
  expect(migrated.sugoroku?.board.solved).toBe(run.board.solved+1);
  expect(migrated.cognitiveProgress?.mora).toBeUndefined();
  expect(commitSugorokuAnswer(migrated)).toBe(migrated);
});

test('新版しりとりは旧累積と到達Lvを維持し、Lv4を途中復元・やり直しできる',()=>{
  const old={...newSave(),moraCourse:undefined,cognitiveProgress:{mora:{
    level:4 as const,seen:18,first:14,window:[true,true],mastered:false,exposed:true,
  }}};
  let s=reload(old);
  expect(s.cognitiveProgress?.mora).toMatchObject({level:4,seen:18,first:14,window:[]});
  s=startCognitive(s,'mora',()=>.16);
  const id=s.cognitiveRun!.id;
  const q=questionForCognitive(s.cognitiveRun);
  expect(q).toMatchObject({kind:'mora',level:4,task:'chain'});
  s=reload(markMoraAttempt(markMoraAttempt(s,id,'wrong'),id,'step'));
  expect(s.cognitiveRun).toMatchObject({moraStep:1,moraWrong:true});
  expect(questionForCognitive(s.cognitiveRun)).toEqual(q);
  s=commitCognitiveAnswer(s,id,{first:true,eligible:true});
  expect(s.cognitiveProgress?.mora).toMatchObject({seen:19,first:14,window:[false]});
  const repeat=redoCognitive(s);
  expect(repeat.cognitiveRun?.moraStep).toBeUndefined();
  expect(repeat.cognitiveRun?.moraWrong).toBeUndefined();
  expect(questionForCognitive(repeat.cognitiveRun)).toEqual(q);
});


test('旧しりとりの回答画面は新しい問題をクリア済みとして表示しない',()=>{
  const started=startCognitive(newSave(),'mora',()=>.42);
  const answered=commitCognitiveAnswer(started,started.cognitiveRun!.id,{first:true,eligible:true});
  const legacy=reload({...answered,moraCourse:undefined,cognitiveRun:{...answered.cognitiveRun!,moraVersion:undefined}});
  expect(legacy.cognitiveRun).toMatchObject({mode:'answered',moraRetired:true});
  expect(redoCognitive(legacy)).toBe(legacy);
  const next=advanceCognitive(reload(legacy),()=>.78);
  expect(next.cognitiveRun).toMatchObject({mode:'practice',moraVersion:2});
  expect(next.cognitiveRun?.moraRetired).toBeUndefined();
  expect(next.cognitiveProgress?.mora?.seen).toBe(1);
});

test('回転台の角度は同じ終点課題だけ反映し、回答すると次の課題へ持ち越さない',()=>{
  const base=newSave();
  const start={...base,sugoroku:makeSugorokuRun(base,()=>.46,undefined,3,false)};
  const final=atSlot(start,'final-scan');
  const armed={...final,sugoroku:{...final.sugoroku!,turntableAngle:90 as const}};
  const saved=reload(armed);
  expect(saved.sugoroku?.turntableAngle).toBe(90);
  expect(reload({...start,sugoroku:{...start.sugoroku,turntableAngle:90}}).sugoroku?.turntableAngle).toBeUndefined();
  expect(currentBoardChallenge(progress(saved).sugoroku!.board)?.slotId).toBe('final-charge');
  expect(progress(saved).sugoroku?.turntableAngle).toBeUndefined();
});
