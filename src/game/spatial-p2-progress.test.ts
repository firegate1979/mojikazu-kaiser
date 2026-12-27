import {describe,expect,it} from 'vitest';
import {readPilotSave,persistPilotSave,newPilotSave,pilotSaveKey} from './pilotProfiles';
import {progressLevel,setProgressPreset,setProgressTheme} from './progressSettings';
import {
  advanceSpatialPractice, commitSugorokuAnswer, currentSugorokuQuestion, finishSpatialPractice,
  latchSpatialPractice, makeSugorokuRun, newSave, questionsForSugoroku, readSave, saveSpatialPracticeInput,
  startSpatialPractice, storeSugorokuSpatial, syncSugorokuProgress, type Save,
} from './save';
import {boardReducer,currentBoardChallenge} from './sugoroku';
import {spatialAttemptId,spatialQuestionFor} from './spatialPractice';

const restore=(s:Save)=>readSave({getItem:()=>JSON.stringify(s)});
const kinds=['turntable','cargo'] as const;
const solveCurrent=(s:Save)=>{
  const run=s.sugoroku!;
  const slotId=currentBoardChallenge(run.board)?.slotId;
  if(!slotId) throw Error('question needed');
  return commitSugorokuAnswer(restore({...s,sugoroku:{...run,pending:{index:run.board.solved,slotId,first:true,charge:4}}}));
};
const move=(s:Save):Save=>{
  const run=s.sugoroku!, b=run.board;
  if(b.phase==='question') return solveCurrent(s);
  const board=b.phase==='idle'?boardReducer(b,{type:'roll',value:6}):
    b.phase==='moving'?boardReducer(b,{type:'step',turn:b.v===3?b.turn:undefined,pos:b.pos}):
      b.phase==='branch'?boardReducer(b,{type:'choose',branch:'reward'}):b;
  return {...s,sugoroku:{...run,board}};
};

describe('3D v8.0 saved learning integration',()=>{
  it.each(kinds)('round-trips a %s retry, latches/commits once and obeys forced level and actual auto promotion',kind=>{
    let s=startSpatialPractice({...newSave(),progressSettings:setProgressTheme(undefined,kind,4)},kind,()=>.26);
    const trial=s.spatialExercises![kind]!, id=spatialAttemptId(kind,trial), q=spatialQuestionFor(kind,trial);
    expect(q).toMatchObject({kind,level:4});
    s=restore(saveSpatialPracticeInput(s,kind,id,{id:q.id,wrong:1}));
    expect(s.spatialExercises?.[kind]?.progress?.wrong).toBe(1);
    s=latchSpatialPractice(s,kind,id,true);
    expect(latchSpatialPractice(s,kind,id,true)).toBe(s);
    s=startSpatialPractice(restore(s),kind,()=>.26);
    expect(s.spatialScores?.[kind]).toMatchObject({seen:1,first:0,level:1});
    expect(finishSpatialPractice(s,kind,id)).toBe(s);
    expect(advanceSpatialPractice(s,kind,id,()=>.26).spatialExercises?.[kind]?.level).toBe(4);
    s=startSpatialPractice({...s,progressSettings:setProgressTheme(undefined,kind,'auto')},kind,()=>.26);
    expect(s.spatialExercises?.[kind]?.level).toBe(1);
    const layouts=new Set<string>();
    for(let i=0;i<5;i++){
      const e=s.spatialExercises![kind]!, n=spatialAttemptId(kind,e);
      layouts.add(spatialQuestionFor(kind,e).id.split(':').slice(0,3).join(':'));
      s=finishSpatialPractice(latchSpatialPractice(s,kind,n,true),kind,n);
      s=advanceSpatialPractice(s,kind,n,()=>.26);
    }
    expect(layouts.size).toBe(5);
    expect(restore(s).spatialScores?.[kind]).toMatchObject({seen:6,first:5,level:2});
    expect(s.spatialScores?.[kind==='cargo'?'turntable':'cargo']).toBeUndefined();
  });
  it('keeps the second pilot bytes unchanged and starts fresh boards at each assigned level',()=>{
    const data=new Map<string,string>();
    const store={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};
    let a={...newPilotSave('ao'),progressSettings:setProgressTheme(setProgressTheme(undefined,'turntable',4),'cargo',2)};
    const b={...newPilotSave('riku'),progressSettings:setProgressTheme(setProgressPreset(undefined,'challenge'),'turntable','auto')};
    persistPilotSave('ao',a,store);persistPilotSave('riku',b,store);
    const bBytes=data.get(pilotSaveKey('riku'));
    a={...a,...startSpatialPractice(readPilotSave('ao',store),'turntable',()=>.23)};
    const e=a.spatialExercises!.turntable!, id=spatialAttemptId('turntable',e);
    persistPilotSave('ao',finishSpatialPractice(latchSpatialPractice(a,'turntable',id,true),'turntable',id),store);
    expect(data.get(pilotSaveKey('riku'))).toBe(bBytes);
    expect(readPilotSave('riku',store).spatialScores).toBeUndefined();
    const board=(s:Save)=>questionsForSugoroku(makeSugorokuRun(s,()=>.23,undefined,3,6)).flatMap(q=>q.kind==='cargo'||q.kind==='turntable'?[[q.kind,q.level]]:[]).sort();
    expect(board(readPilotSave('ao',store))).toEqual([['cargo',2],['turntable',4]]);
    expect(board(readPilotSave('riku',store))).toEqual([['cargo',2],['turntable',1]]);
  });
  it('freezes the current turn/cargo while switching future levels, preserving either old policy',()=>{
    let s=newSave();
    s.progressSettings=setProgressTheme(setProgressTheme(undefined,'turntable',2),'cargo',2);
    s.sugoroku=makeSugorokuRun(s,()=>.475,undefined,3,2);
    let sawOne=false,sawBoth=false;
    for(let i=0;i<125 && !sawBoth;i++){
      const run=s.sugoroku!, q=currentSugorokuQuestion(run);
      if(q?.kind==='turntable'||q?.kind==='cargo'){
        if(!sawOne){
          sawOne=true;
          const settings=setProgressTheme(setProgressTheme(s.progressSettings,'turntable',4),'cargo',4);
          s=syncSugorokuProgress({...s,progressSettings:settings,sugoroku:storeSugorokuSpatial(run,{id:q.id,wrong:1})});
          expect(restore(s).sugoroku?.spatialVersion).toBe(2);
          expect(currentSugorokuQuestion(restore(s).sugoroku!)).toEqual(q);
          expect(restore(s).sugoroku?.spatialInput).toMatchObject({wrong:1});
          expect(progressLevel(s.sugoroku?.nextProgressSettings??undefined,q.kind)).toBe(4);
          s=solveCurrent(s);
          expect(s.spatialScores?.[q.kind]).toMatchObject({seen:1,first:0});
          continue;
        }
        expect(q.level).toBe(4);
        s=solveCurrent(s);
        expect(s.spatialScores?.[q.kind]).toMatchObject({seen:1,first:1});
        sawBoth=true;
      } else s=move(s);
    }
    expect(sawBoth).toBe(true);
    for(const marker of [true,false] as const){
      const legacy=makeSugorokuRun(s,()=>.475,true,3,marker);
      const read=restore({...s,sugoroku:legacy}).sugoroku!;
      expect(read.spatialVersion).toBe(marker?1:undefined);
      expect(questionsForSugoroku(read)).toEqual(questionsForSugoroku(legacy));
      expect(questionsForSugoroku(read).some(q=>kinds.some(k=>q.kind===k))).toBe(false);
    }
  });
});
