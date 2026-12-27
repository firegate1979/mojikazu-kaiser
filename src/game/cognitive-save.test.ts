import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import type { Profile } from '../learning/curriculum';
import { isCognitive, progressFor } from '../learning/cognitive';
import {
  advanceCognitive, assistCognitive, commitCognitiveAnswer, commitSugorokuAnswer,
  dailyLimitReached, makeSugorokuRun, newSave, practiceCognitive, questionsForSugoroku, questionForCognitive,
  readSave, redoCognitive, startCognitive, withToday, type Save, type SugorokuRun,
} from './save';
import { boardReducer, diceFaceLimit, newBoard } from './sugoroku';

const load = (value:unknown) => readSave({getItem:()=>JSON.stringify(value)});

test('同じID・seed・Lv・選択肢を復元し、ヒントを使って再読込しても初回成功扱いにしない',()=>{
  const initial=newSave();
  const s=startCognitive(initial,'compose',()=>.372);
  const run=s.cognitiveRun!;
  const q=questionForCognitive(run)!;
  expect(q.kind).toBe('compose');
  expect(startCognitive(load(s),'compose',()=>.91).cognitiveRun).toEqual(run);
  expect(questionForCognitive(load(s).cognitiveRun)).toEqual(q);
  expect(assistCognitive(s,'stale')).toBe(s);
  const assisted=load(assistCognitive(s,run.id));
  expect(assisted.cognitiveRun?.assisted).toBe(true);
  const done=load(commitCognitiveAnswer(assisted,run.id,{first:true}));
  expect(done.cognitiveRun?.mode).toBe('answered');
  expect(progressFor(done.cognitiveProgress,'compose')).toMatchObject({level:1,seen:1,first:0,sample:1});
  expect(done.cognitiveDaily).toBe(1);
  expect(commitCognitiveAnswer(done,run.id,{first:true})).toBe(done);
  const redo=load(redoCognitive(done));
  expect(questionForCognitive(redo.cognitiveRun)).toEqual(q);
  expect(redo.cognitiveRun?.id).not.toBe(run.id);
  expect(commitCognitiveAnswer(redo,run.id,{first:true})).toBe(redo);
  const redone=commitCognitiveAnswer(redo,redo.cognitiveRun!.id,{first:true});
  expect(redone).toMatchObject({cognitiveProgress:done.cognitiveProgress,cognitiveDaily:done.cognitiveDaily,
    cognitiveRun:{mode:'answered',seed:run.seed,index:run.index}});
  const next=advanceCognitive(redone,()=>.372);
  expect(next.cognitiveRun?.id).not.toBe(run.id);
  expect(next.cognitiveRun?.assisted).toBeUndefined();
  expect(commitCognitiveAnswer(next,run.id,{first:true})).toBe(next);
  expect(questionForCognitive(next.cognitiveRun)!.id).not.toBe(q.id);
  expect(progressFor(next.cognitiveProgress,'compose').seen).toBe(1);
  expect(next).toMatchObject({energy:initial.energy,plays:initial.plays,stamps:initial.stamps,
    brainStats:initial.brainStats,quick:initial.quick,stars:initial.stars,owned:initial.owned});
});

test('3題しかないLv1の内訳でも隣接出題は変え、再読込で選択肢と署名を保つ',()=>{
  let s=startCognitive(newSave(),'compose',()=>.42);
  const history:string[]=[];
  for(let i=0;i<9;i++) {
    const q=questionForCognitive(s.cognitiveRun)!;
    expect(questionForCognitive(load(s).cognitiveRun)).toEqual(q);
    expect(history.slice(-2)).not.toContain(q.id);
    history.push(q.id);
    s=commitCognitiveAnswer(s,s.cognitiveRun!.id,{first:false});
    s=advanceCognitive(s,()=>.42);
  }
  expect(new Set(history).size).toBe(3);
});

test('音声なしの専用練習を進められ、4問で日次1枠。1問ずつ保存し、日付でだけリセットする',()=>{
  let s=startCognitive({...newSave(),limit:3,sound:false,stamps:2},'mora',()=>0);
  for(let i=0;i<4;i++) {
    const item=s.cognitiveRun!;
    expect(item.mode).toBe('practice');
    s=load(commitCognitiveAnswer(s,item.id,{first:true,eligible:i%2===0}));
    expect(s.cognitiveDaily).toBe(i+1);
    expect(progressFor(s.cognitiveProgress,'mora')).toMatchObject({exposed:true,seen:0,first:0});
    if(i<3) {
      expect(dailyLimitReached(s)).toBe(false);
      s=advanceCognitive(s,()=>i*.13);
    }
  }
  expect(dailyLimitReached(s)).toBe(true);
  expect(advanceCognitive(s,()=>.7)).toBe(s);
  expect(startCognitive(s,'compose',()=>0)).toBe(s);
  const tomorrow=withToday(s,'2099-01-01');
  expect(tomorrow.cognitiveDaily).toBe(0);
  expect(tomorrow.cognitiveRun).toEqual(s.cognitiveRun);
  expect(tomorrow.cognitiveProgress).toEqual(s.cognitiveProgress);
});

test('かずとことばを行き来して再起動しても、個別に元の問題と補助利用へ戻る',()=>{
  let s=startCognitive(newSave(),'compose',()=>.78);
  const original=s.cognitiveRun!;
  s=assistCognitive(s,original.id);
  s=startCognitive(s,'mora',()=>.14);
  const mora=s.cognitiveRun!;
  expect(commitCognitiveAnswer(s,original.id,{first:true})).toBe(s);
  s=load(s);
  s=startCognitive(s,'compose',()=>.9);
  expect(s.cognitiveRun?.id).toBe(original.id);
  expect(s.cognitiveRun?.assisted).toBe(true);
  expect(questionForCognitive(s.cognitiveRun)).toEqual(questionForCognitive(original));
  s=commitCognitiveAnswer(s,original.id,{first:true});
  expect(progressFor(s.cognitiveProgress,'compose')).toMatchObject({seen:1,first:0});
  s=startCognitive(load(s),'mora',()=>.1);
  expect(s.cognitiveRun).toEqual(mora);
  expect(s.cognitiveResume?.mode).toBe('answered');
  expect(s.cognitiveDaily).toBe(1);
});

test('練習用の手掛かりが出た問題を、音声ON・再起動後に採点へ戻さない',()=>{
  const s=startCognitive(newSave(),'mora',()=>.52);
  const {id}=s.cognitiveRun!;
  const opened=load(practiceCognitive(s,id));
  expect(opened.cognitiveRun?.unassessed).toBe(true);
  const result=commitCognitiveAnswer(opened,id,{first:true,eligible:true});
  expect(progressFor(result.cognitiveProgress,'mora')).toMatchObject({seen:0,percent:null,exposed:true});
  expect(advanceCognitive(result).cognitiveRun?.unassessed).toBeUndefined();
  expect(redoCognitive(result).cognitiveRun?.unassessed).toBeUndefined();
});

const profile:Profile={
  name:'',known:['し','て','か'],focus:'patrol',numbers:{4:1,8:2},read:{し:1},trace:{て:2},
  brain:{'maze:1':2},dotsProgress:{},tangramProgress:{},
};
const seeds=[0,1,5,57,88,127,255,2147483648];
const expected={
  1:'fd98ab505594b09919d2923033ccd915a2386916fcb65bbbd249570205029f5a',
  2:'24112995682caa2bc36850fe33982cf4f72bbd8206dd897adcc2f77e3794854a',
};
// SHA-256 of complete question objects from the published 66cbe29 v7.5
// curriculum (8 seeds/locations/plays, not just prompt names). Re-pinned after
// v11.2: only the engine-independent dots/tangram pick differs.
test('公開v7.5のv1/v2両デッキは、既存セーブの再開で内容・順番とも一致',()=>{
  for(const v of [1,2] as const) {
    const deck=seeds.map((seed,i)=>{
      const base=makeSugorokuRun({...newSave(),...profile,distance:i*6,plays:i*7},()=>seed/2**32,undefined,2);
      const {cognitiveDeck:_,...old}=base;
      const saved=load({...newSave(),sugoroku:{...old,board:newBoard(v)}});
      expect(saved.sugoroku!.cognitiveDeck).toBeUndefined();
      return questionsForSugoroku(saved.sugoroku!);
    });
    expect(createHash('sha256').update(JSON.stringify(deck)).digest('hex')).toBe(expected[v]);
  }
});

test('新v2だけ各1問、短い枠だけ差し替え。音声可否とレベルのスナップショットを後で変えない',()=>{
  for(let i=0;i<40;i++) {
    const s={...newSave(),distance:i,plays:i,cognitiveProgress:{
      compose:{level:4 as const,seen:20,first:19,window:[true,true,true,true,true],mastered:true,exposed:true},
    }};
    const start=makeSugorokuRun(s,()=>i/40,i%2===0,2);
    expect(start.cognitiveDeck).toEqual({v:1,compose:2,mora:1,voice:i%2===0});
    const deck=questionsForSugoroku(start), old=questionsForSugoroku({...start,cognitiveDeck:undefined});
    expect(deck).toHaveLength(11);
    expect(deck.filter(q=>q.kind==='compose')).toHaveLength(1);
    expect(deck.filter(q=>q.kind==='mora')).toHaveLength(i%2===0 ? 1 : 0);
    for(const [index,q] of deck.entries()) {
      if(isCognitive(q)) {
        expect([2,4,7,9]).toContain(index);
        expect(['memory','maze','dots','tangram']).not.toContain(old[index].kind);
        expect(q.level).toBe(q.kind==='compose' ? 2 : 1);
      } else expect(q).toEqual(old[index]);
    }
    const restored=load({...s,voice:i%2!==0,cognitiveProgress:{},sugoroku:{...start,theme:4}});
    expect(questionsForSugoroku(restored.sugoroku!)).toEqual(deck);
  }
});

function arrive(run:SugorokuRun,index:number) {
  let board=run.board;
  for(let k=0;k<125;k++) {
    if(board.phase==='question' && board.solved===index) return board;
    if(board.phase==='idle') board=boardReducer(board,{type:'roll',value:Math.min(2,diceFaceLimit(board))});
    else if(board.phase==='moving') board=boardReducer(board,{type:'step'});
    else if(board.phase==='branch') board=boardReducer(board,{type:'choose',branch:'reward'});
    else board=boardReducer(board,{type:'solve',index:board.solved});
  }
  throw Error('unreachable test setup');
}

test('すごろくの保留回答・補助フラグは再開後も一度だけ反映、他の進捗や日次専用枠を増やさない',()=>{
  const initial=newSave(), run=makeSugorokuRun(initial,()=>.71,true,2);
  const index=questionsForSugoroku(run).findIndex(isCognitive);
  const q=questionsForSugoroku(run)[index];
  if(!isCognitive(q)) throw Error('missing v7.6 question');
  const board=arrive(run,index);
  const pending={index,first:true,charge:2 as const,qualified:false,eligible:true};
  const s=load({...initial,sugoroku:{...run,board,pending,cognitiveAssisted:true}});
  expect(s.sugoroku?.pending).toMatchObject(pending);
  expect(s.sugoroku?.cognitiveAssisted).toBe(true);
  const result=load(commitSugorokuAnswer(s));
  expect(progressFor(result.cognitiveProgress,q.kind)).toMatchObject({seen:1,first:0});
  expect(result.sugoroku?.cognitiveAssisted).toBeUndefined();
  expect(result.sugoroku?.pending).toBeUndefined();
  expect(result.sugoroku?.board.solved).toBe(index+1);
  expect(result.cognitiveDaily).toBe(0);
  expect(result.brainStats).toEqual(initial.brainStats);
  expect(commitSugorokuAnswer(result)).toBe(result);
  // A pending audio failure is practice only but does not block advancing.
  const moraIndex=questionsForSugoroku(run).findIndex(x=>x.kind==='mora');
  const withUnavailable:Save={...initial,sugoroku:{...run,board:arrive(run,moraIndex),cognitiveUnassessed:true,
    pending:{index:moraIndex,first:true,charge:1,eligible:true}}};
  const next=commitSugorokuAnswer(load(withUnavailable));
  expect(progressFor(next.cognitiveProgress,'mora')).toMatchObject({seen:0,percent:null,exposed:true});
  expect(next.sugoroku?.board.solved).toBe(moraIndex+1);
  expect(next.sugoroku?.cognitiveUnassessed).toBeUndefined();
});
