import { expect, it } from 'vitest';
import { boardReducer, diceLeg, diceOrigin, inDiceMist, newBoard, rollDie, type BoardState } from './sugoroku';
import { makeSugorokuRun, newSave, readSugorokuRun } from './save';

const step = (s: BoardState) => boardReducer(s, {type:'step'});
const landmarks = (s: BoardState) => {
  switch (s.phase) {
    case 'idle': return boardReducer(s,{ type:'roll', value:1 });
    case 'moving': return step(s);
    case 'branch': return boardReducer(s,{type:'choose',branch:'reward'});
    case 'question': return boardReducer(s,{type:'solve',index:s.solved});
    default: return boardReducer(s,{type:'resume'});
  }
};
function goTo(pos: number, phase: BoardState['phase']) {
  let s = newBoard(1);
  for (let i=0;i<100;i++){
    if (s.pos === pos && s.phase === phase) return s;
    s=landmarks(s);
  }
  throw new Error('unreachable fixture');
}

it('通常の出目とモヤの1/2を境界で確認', () => {
  expect([0,.499,.5,.999].map(v=>rollDie(()=>v,2))).toEqual([1,1,2,2]);
  expect([0,1/3,2/3].map(v=>rollDie(()=>v,3))).toEqual([1,2,3]);
  expect(inDiceMist(goTo(9,'idle'))).toBe(true);
  expect(inDiceMist(goTo(8,'idle'))).toBe(false);
  expect(boardReducer(goTo(9,'idle'),{type:'roll',value:3}).roll).toBe(3); // legacy save graph
});
it('先に停車する駅で光を止め、解答後は元の3番を表示', () => {
  const start=boardReducer(newBoard(1),{type:'roll',value:3});
  expect(diceLeg(start,0,false).map(m=>[m.pos,m.count,m.kind])).toEqual([[1,1,'die'],[2,2,'die']]);
  const stopped=step(step(start));
  expect(stopped).toMatchObject({phase:'question',remaining:1});
  expect(diceLeg(stopped,0)).toEqual([]);
  const resumed=boardReducer(stopped,{type:'solve',index:0});
  expect(diceLeg(resumed,0).map(m=>[m.pos,m.count,m.reached])).toEqual([[2,2,true],[3,3,false]]);
});
it('急行分は元の目の後に別表示、ゴールの手前は実マスで切る', () => {
  const a=boardReducer(goTo(10,'idle'),{type:'roll',value:2});
  const express=step(a);
  expect(express.phase).toBe('express');
  const onward=boardReducer(express,{type:'resume'});
  expect(diceOrigin(10,onward)).toBe(10);
  expect(diceLeg(onward,10).map(m=>[m.pos,m.count,m.kind])).toEqual([[11,1,'die'],[12,2,'die']]);
  const station=step(onward);
  expect(station.phase).toBe('question');
  const afterStation=boardReducer(station,{type:'solve',index:station.solved});
  expect(diceLeg(afterStation,10,false)[0]).toEqual({pos:13,count:1,kind:'bonus',reached:false});
  const end=boardReducer(goTo(17,'idle'),{type:'roll',value:3});
  expect(diceLeg(end,17,false)).toEqual([{pos:18,count:1,kind:'die',reached:false}]);
});
it('移動途中の追加情報を往復し、旧版と不正値は進行を保持したまま読み込む', () => {
  const board=step(boardReducer(newBoard(1), {type:'roll',value:3}));
  const run={...makeSugorokuRun(newSave(),()=>.3,true,2),board};
  expect(readSugorokuRun(JSON.parse(JSON.stringify({...run,diceOrigin:0})))).toMatchObject({board,diceOrigin:0});
  for (const v of [undefined,NaN,-1,1,20,'0']) {
    const read=readSugorokuRun({...run,diceOrigin:v});
    expect(read?.board).toEqual(board);
    expect(read?.diceOrigin).toBeUndefined();
  }
});
