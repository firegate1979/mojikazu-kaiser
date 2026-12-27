import {describe,expect,it} from 'vitest';
import {newPilotSave,persistPilotSave,readPilotSave,pilotSaveKey} from './pilotProfiles';
import {setProgressTheme} from './progressSettings';
import {advanceTier2Practice,finishTier2Practice,latchTier2Practice,saveTier2PracticeInput,startTier2Practice,
  commitSugorokuAnswer,currentSugorokuQuestion,makeSugorokuRun,readSave,storeSugorokuTier2,type Save} from './save';
import {isTier2,readTier2Observations,recordTier2Observation,tier2AttemptId,tier2AutoLevel,tier2QuestionFor} from './tier2Practice';
import {boardReducer,currentBoardChallenge} from './sugoroku';

const reload=(s:Save)=>readSave({getItem:()=>JSON.stringify(s)});
describe.each(['balance','fold'] as const)('%s evidence and answer are independent of the other module',kind=>{
  it.each([1,2,3,4] as const)('restores manual Lv%i and completes a validated selection only once',level=>{
    let s=startTier2Practice({...newPilotSave('ao'),progressSettings:setProgressTheme(undefined,kind,level)},kind,()=>.31);
    const e=s[`${kind}Exercise`]!,id=tier2AttemptId(kind,e),q=tier2QuestionFor(kind,e);
    expect(q.level).toBe(level);
    expect(latchTier2Practice(s,kind,id,true)).toBe(s);
    expect(saveTier2PracticeInput(s,kind,id,{id:q.id,choice:99})).toBe(s);
    expect(saveTier2PracticeInput(s,kind,id,{id:'incorrect',choice:q.answer})).toBe(s);
    s=saveTier2PracticeInput(s,kind,id,{id:q.id,wrong:true});
    s=saveTier2PracticeInput(s,kind,id,{id:q.id,choice:q.answer});
    s=latchTier2Practice(s,kind,id,true);
    expect(s[`${kind}Exercise`]?.pending).toEqual({first:false});
    expect(s[`${kind}Progress`]).toBeUndefined();
    s=startTier2Practice(reload(s),kind);
    expect(s[`${kind}Progress`]?.[level]).toMatchObject({completed:1,supported:1,independent:0,byMode:{[q.mode]:{supported:1,independent:0}}});
    expect(s[kind==='balance'?'foldProgress':'balanceProgress']).toBeUndefined();
    expect(finishTier2Practice(s,kind,id)).toBe(s);
    expect(advanceTier2Practice(s,kind,'stale')).toBe(s);
    const next=advanceTier2Practice(s,kind,id,()=>.31)[`${kind}Exercise`]!;
    expect(next.serial).toBe(2);
    expect(tier2QuestionFor(kind,next).id).not.toBe(q.id);
  });
  it('uses the independent window for Auto, never adds another pilot’s counters',()=>{
    const files=new Map<string,string>();
    const storage={getItem:(k:string)=>files.get(k)??null,setItem:(k:string,v:string)=>{files.set(k,v);}};
    let ao=startTier2Practice(newPilotSave('ao'),kind,()=>.32);
    const riku=startTier2Practice({...newPilotSave('riku'),progressSettings:setProgressTheme(undefined,kind,4)},kind,()=>.32);
    const q=tier2QuestionFor(kind,ao[`${kind}Exercise`]!);
    let p=readTier2Observations(kind,{1:{completed:1,independent:1,supported:0,recent:[true],byMode:{[q.mode]:{independent:500,supported:0}}}});
    expect(p?.[1]?.byMode).toBeUndefined();
    p=undefined;
    for(const first of [true,true,false,true,true])p=recordTier2Observation(p,q,first);
    expect(tier2AutoLevel(readTier2Observations(kind,p))).toBe(2);
    ao=startTier2Practice({...newPilotSave('ao'),[`${kind}Progress`]:p},kind,()=>.32);
    persistPilotSave('riku',riku,storage);
    const other=files.get(pilotSaveKey('riku'));
    persistPilotSave('ao',ao,storage);
    expect(readPilotSave('ao',storage)[`${kind}Exercise`]?.level).toBe(2);
    expect(readPilotSave('riku',storage)[`${kind}Exercise`]?.level).toBe(4);
    expect(readPilotSave('riku',storage)[`${kind}Progress`]).toBeUndefined();
    expect(files.get(pilotSaveKey('riku'))).toBe(other);
  });
});

it.each([['balance',.47],['fold',.18]] as const)('Board %s revalidates its latched answer on reload; awards one fixed charge', (kind,seed)=>{
  const s={...newPilotSave('ao'),sound:false,progressSettings:setProgressTheme(undefined,kind,4)};
  let run=makeSugorokuRun(s,()=>seed,false,3,6);
  for(let i=0;i<160;i++){
    const q=currentSugorokuQuestion(run), b=run.board;
    if(isTier2(q)&&q.kind===kind)break;
    const slot=currentBoardChallenge(b);
    const board=b.phase==='idle'?boardReducer(b,{type:'roll',value:6}):
      b.phase==='moving'?boardReducer(b,{type:'step',pos:b.pos,turn:b.v!==1?b.turn:undefined}):
      b.phase==='branch'?boardReducer(b,{type:'choose',branch:'reward'}):
      slot?boardReducer(b,{type:'solve',index:b.solved,slotId:slot.slotId}):b;
    if(board===b)break;
    run={...run,board};
  }
  const q=currentSugorokuQuestion(run);
  if(!isTier2(q)||q.kind!==kind)throw new Error('fixture must reach the module');
  expect(q.level).toBe(4);
  const pending={index:run.board.solved,slotId:currentBoardChallenge(run.board)!.slotId,first:true,charge:4 as const};
  expect(reload({...s,sugoroku:{...run,pending,tier2Input:{id:q.id,choice:99}}}).sugoroku?.pending).toBeUndefined();
  run=storeSugorokuTier2(run,{id:q.id,choice:q.answer,assisted:true});
  const valid=reload({...s,sugoroku:{...run,pending}});
  const done=commitSugorokuAnswer(valid);
  expect(done.sugoroku?.earned).toBe(2);
  expect(done.sugoroku?.tier2Input).toBeUndefined();
  expect(done.sugoroku?.board.solved).toBe(run.board.solved+1);
  expect(done[`${kind}Progress`]?.[4]).toMatchObject({completed:1,supported:1,independent:0});
  expect(commitSugorokuAnswer(done)).toBe(done);
});
