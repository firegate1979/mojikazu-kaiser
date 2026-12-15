import { expect, it } from 'vitest';
import {
  boardReducer, diceFaceLimit, diceLeg, diceOrigin, goalQuestionCount, inDiceMist,
  isGoal, newBoard, questionBatch, questionKind, readBoard, rollDie,
  type BoardState, type Branch,
} from './sugoroku';
import {
  commitSugorokuAnswer, completeSugoroku, makeSugorokuRun, newSave,
  questionsForSugoroku, readSave, type Save,
} from './save';

function load(s:Save) {
  return readSave({getItem:()=>JSON.stringify(s)});
}
const step=(s:BoardState)=>boardReducer(s,{type:'step'});
const solve=(s:BoardState)=>boardReducer(s,{type:'solve',index:s.solved});
const roll=(s:BoardState,value:number)=>boardReducer(s,{type:'roll',value});
const choose=(s:BoardState,branch:Branch)=>boardReducer(s,{type:'choose',branch});

function drive(values:number[],branch:Branch='reward') {
  let s=newBoard();
  const history=[s];
  for (const n of values) {
    if (s.phase!=='idle') throw Error('not ready for another die');
    s=roll(s,n);history.push(s);
    for (let i=0;i<n;i++) {s=step(s);history.push(s);}
    if (s.phase==='branch') {s=choose(s,branch);history.push(s);}
    while (s.phase==='question') {s=solve(s);history.push(s);}
  }
  return history;
}

it('v2は等間隔の6面。モヤ3面とv1の2面・3面を混同しない',()=>{
  for (const faces of [2,3,6] as const) {
    const bins=Array(faces).fill(0);
    for (let k=0;k<6000;k++) bins[rollDie(()=>(k+.5)/6000,faces)-1]++;
    expect(bins).toEqual(Array(faces).fill(6000/faces));
    for (let i=0;i<faces;i++) expect(rollDie(()=>i/faces,faces)).toBe(i+1);
  }
  expect(rollDie(()=>.999999)).toBe(6);
  expect(diceFaceLimit(newBoard(1))).toBe(3);
  expect(diceFaceLimit({...newBoard(1),pos:9})).toBe(2);
  const start=newBoard();
  expect(diceFaceLimit(start)).toBe(6);
  for(const v of [0,-1,1.5,7,NaN,Infinity]) expect(roll(start,v)).toBe(start);
});

it('17→23でも18で止まらず、次の一投だけモヤ。16と同時にまたいでも中ボスを欠かさない',()=>{
  const a=drive([6,6,5,6]).at(-1)!;
  expect(a).toMatchObject({phase:'idle',pos:23,mistNext:true,middleDone:true});
  expect(diceFaceLimit(a)).toBe(3);
  expect(roll(a,4)).toBe(a);
  const b=roll(a,3);
  expect(inDiceMist(step(b))).toBe(true);
  expect(diceFaceLimit(solve(step(step(step(b)))))).toBe(6);
  const both=drive([6,6,6]);
  expect(both.at(-2)).toMatchObject({pos:18,mistNext:true,middleDone:false});
  expect(questionKind(both.at(-2)!)).toBe('middle');
  expect(inDiceMist(both.at(-1)!)).toBe(true);
  for (const bad of [{remaining:1},{rockCleared:true},{turn:0},{solved:9},{energy:0},{mistNext:false}]) {
    expect(readBoard({...both.at(-1),...bad})).toBeUndefined();
  }
});

it('31から6歩すべてを走り、途中の32では完了しない。6投と7投の終点補充は独立バトル',()=>{
  const at31=drive([6,6,6,3,6,4]).at(-1)!;
  expect(at31.pos).toBe(31);
  let s=roll(at31,6);
  for(let i=0;i<6;i++) {
    expect(isGoal(s)).toBe(false);
    expect(s.phase).toBe('moving');
    const marks=diceLeg(s,31);
    expect(marks.map(m=>m.pos)).toEqual([32,33,34,35,36,37]);
    expect(marks.map(m=>m.count)).toEqual([1,2,3,4,5,6]);
    expect(marks.filter(m=>m.reached)).toHaveLength(i);
    expect(diceLeg(s,31,false)).toHaveLength(6-i);
    expect(diceOrigin(undefined,s)).toBe(31);
    expect(diceOrigin(-3,s)).toBe(31);
    s=step(s);
  }
  expect(s).toMatchObject({pos:37,phase:'question',remaining:0});
  expect(goalQuestionCount(s)).toBe(2);
  expect(questionKind(s)).toBe('supplement');
  expect(questionKind(solve(s))).toBe('final');
  const early=drive([6,6,6,3,6,5]).filter(s=>s.phase==='question' && isGoal(s));
  expect(early.map(questionKind)).toEqual(['supplement','supplement','final']);
  expect(early.map(questionBatch)).toEqual([{index:0,length:2},{index:1,length:2},{index:0,length:1}]);
  for (const q of early) {
    expect(questionBatch(readBoard(JSON.parse(JSON.stringify(q)))!)).toEqual(questionBatch(q));
    const done=solve(q);
    expect(boardReducer(done,{type:'solve',index:q.solved})).toBe(done);
  }
});

it('同一seedでv1は10問、v2は11問の固定デッキ。回答中に再起動しても消費・報酬は1回',()=>{
  for (const rolls of [[6,6,6,3,6,5],Array(32).fill(1)]) {
    const start=newSave(), run=makeSugorokuRun(start,()=>.3125,true,2);
    const deck=questionsForSugoroku(run);
    expect(deck).toHaveLength(11);
    expect(deck.slice(5,7).map(q=>q.kind)).toEqual(['pods','read']);
    const legacy=questionsForSugoroku({...run,board:newBoard(1)});
    expect(legacy).toHaveLength(10);
    expect(legacy[4].kind).toBe('word');
    let save:Save={...start,sugoroku:run};
    for (const s of drive(rolls,'thrill')) {
      if (s.phase!=='question') continue;
      const loaded=load({...save,sugoroku:{...save.sugoroku!,board:s,
        pending:{index:s.solved,first:true,charge:4}}});
      expect(questionsForSugoroku(loaded.sugoroku!)).toEqual(deck);
      expect(completeSugoroku(loaded)).toBe(loaded);
      save=commitSugorokuAnswer(loaded);
      expect(save.sugoroku?.board.solved).toBe(s.solved+1);
      expect(commitSugorokuAnswer(save)).toBe(save);
    }
    const count=rolls.length===6 ? 8 : 11;
    const done=load(save);
    expect(done.sugoroku).toMatchObject({board:{phase:'complete',solved:count},earned:4*count});
    const next=completeSugoroku(done,()=>.21);
    expect(next).toMatchObject({plays:1,stamps:1,todayRuns:1,distance:1,sugorokuReward:{phase:'theater'}});
    expect(next.sugoroku).toBeUndefined();
    expect(completeSugoroku(next)).toBe(next);
    const resume=load(next);
    expect(completeSugoroku(resume)).toBe(resume);
  }
});

// Dynamic programming over real inputs, not a random simulation. The roll
// field of an idle board is replaced by its next roll and has no future effect.
it('全到達状態を復元し、両分岐で常に完走。全出目の重みから平均投数・問数を照合',()=>{
  const seen=new Set<string>();
  function verify(s:BoardState) {
    const key=JSON.stringify(s);
    if (seen.has(key)) return;
    seen.add(key);
    if (JSON.stringify(readBoard(JSON.parse(key)))!==key) throw Error('not restorable: '+key);
  }
  verify(newBoard());
  for (const branch of ['reward','thrill'] as const) {
    type Mass={state:BoardState;p:number};
    let row:Mass[]=[{state:newBoard(),p:1}];
    let expectedTurns=0,expectedQuestions=0,probability=0,mist=0;
    const goals=new Set<number>();
    for (let t=1;t<=32 && row.length;t++) {
      const next=new Map<string,Mass>();
      for(const {state,p} of row) {
        const sides=diceFaceLimit(state);
        if(sides===3) mist+=p;
        for(let n=1;n<=sides;n++) {
          const mass=p/sides;
          let s=roll(state,n);
          for(let i=0;i<n;i++){
            if(s.phase!=='moving'||s.pos!==state.pos+i||s.remaining!==n-i)
              throw Error('interrupted movement');
            verify(s);
            s=step(s);
          }
          verify(s);
          if(s.phase==='branch') {s=choose(s,branch);verify(s);}
          if ((state.pos<16 && s.pos>=16)!==(questionKind(s)==='middle'))
            throw Error('missed or repeated middle');
          while(s.phase==='question') {s=solve(s);verify(s);}
          if(s.phase==='complete'){
            if(s.pos!==state.pos+n || s.pos<32 || s.solved!==Math.min(11,Math.max(8,t)))
              throw Error('wrong final stop: '+JSON.stringify(s));
            goals.add(s.pos);
            expectedTurns+=mass*t;
            expectedQuestions+=mass*s.solved;
            probability+=mass;
          } else {
            if(s.phase!=='idle' || s.pos>=32) throw Error('unreachable next die');
            const key=JSON.stringify({...s,roll:0});
            const existing=next.get(key);
            if(existing) existing.p+=mass;
            else next.set(key,{state:s,p:mass});
          }
        }
      }
      row=[...next.values()];
    }
    expect(row).toHaveLength(0);
    expect(goals).toEqual(new Set([32,33,34,35,36,37]));
    expect(probability).toBeCloseTo(1,10);
    expect(mist).toBeCloseTo(1,10);
    expect(expectedTurns).toBeCloseTo(10.04763155305,9);
    expect(expectedQuestions).toBeCloseTo(9.82943055635,9);
  }
},20000);
