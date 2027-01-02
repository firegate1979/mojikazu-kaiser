import {expect,it} from 'vitest';
import {boardReducer,currentBoardChallenge,diceFaceLimit,newEventBoard,rollDie,type BoardAction,type BoardState} from './sugoroku';

it('never reaches the closing battle before ten solved questions, whatever the dice or events',()=>{
  let seed=1401;
  const chance=()=>(seed=(1664525*seed+1013904223)>>>0)/2**32;
  const counts=new Set<number>();
  for(let ride=0;ride<1500;ride++) {
    let s:BoardState=newEventBoard();
    for(let guard=0;s.phase!=='complete';guard++) {
      expect(guard).toBeLessThan(500);
      if(s.v!==3) throw Error('unexpected board');
      const at={turn:s.turn,pos:s.pos};
      const action:BoardAction=s.phase==='idle' ? {type:'roll',value:ride%5 ? rollDie(chance,diceFaceLimit(s)) : diceFaceLimit(s)}
        : s.phase==='moving' ? {type:'step',...at,segment:s.events?.segment}
        : s.phase==='event' ? {type:'event',...at}
        : s.phase==='lucky' ? {type:'lucky',...at,value:chance()<.5 ? 0 : 3}
        : s.phase==='branch' ? {type:'choose',branch:chance()<.5 ? 'reward' : 'thrill'}
        : {type:'solve',index:s.solved,slotId:currentBoardChallenge(s)!.slotId};
      const next=boardReducer(s,action);
      expect(next).not.toBe(s);
      s=next;
    }
    counts.add(s.solved);
  }
  expect(Math.min(...counts)).toBe(10);
  expect(Math.max(...counts)).toBe(13);
});
