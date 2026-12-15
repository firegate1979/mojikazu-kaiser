import { describe, expect, it } from 'vitest';
import {
  BOARD_SLOT_IDS, BOARD_V3_END, BOARD_V3_GATES, BOARD_V3_GOAL, boardEnd, boardGoal,
  boardReducer, currentBoardChallenge, diceFaceLimit, diceLeg, diceOrigin, goalQuestionCount,
  inDiceMist, isGoal, newBoard, questionBatch, questionKind, readBoard, rollDie,
  type BoardSlotId, type BoardState, type Branch, type ExpeditionBoard,
} from './sugoroku';
import { expeditionReducer } from './sugoroku-v3';

const input=(s:ExpeditionBoard) => ({type:'step',turn:s.turn,pos:s.pos} as const);
const solve=(s:ExpeditionBoard) => expeditionReducer(s,{
  type:'solve', index:s.solved, slotId:currentBoardChallenge(s)!.slotId,
});
const roll=(s:ExpeditionBoard,value:number)=>expeditionReducer(s,{type:'roll',value});
const finishBatch=(s:ExpeditionBoard) => {
  while(s.phase==='question') s=solve(s);
  return s;
};
const play=(faces:readonly number[],branch:Branch='reward')=>{
  let s=newBoard(3);
  const states=[s];
  const advance=(next:ExpeditionBoard)=>{s=next;states.push(s);};
  const answer=()=>{while(s.phase==='question') advance(solve(s));};
  answer();
  const landings:number[]=[];
  for(const value of faces) {
    if (s.phase==='complete') break;
    advance(roll(s,value));
    for(let i=0;i<value;i++) advance(expeditionReducer(s,input(s)));
    landings.push(s.pos);
    if ((s.phase as ExpeditionBoard['phase'])==='branch') advance(expeditionReducer(s,{type:'choose',branch}));
    answer();
  }
  return {s,states,landings};
};
const run=(faces:readonly number[],branch?:Branch)=>play(faces,branch).s;
const detourSlots=new Set<BoardSlotId>(['detour-first','detour-second','detour-third']);
const required=BOARD_SLOT_IDS.filter(id=>!detourSlots.has(id));

describe('Board v3: rescue expedition',()=>{
  it('all sixes always play the same 10 real slots, two per boss, before clear',()=>{
    for(const branch of ['reward','thrill'] as const) {
      const {s,states,landings}=play(Array(7).fill(6),branch);
      expect(boardGoal(s)).toBe(38);
      expect(boardEnd(s)).toBe(43);
      expect(landings).toEqual([6,12,18,24,30,36,42]);
      expect(s).toMatchObject({phase:'complete',pos:42,turn:7,solved:10,
        energy:branch==='reward'?2:1,shards:1,completedSlots:required});
      const questions=states.filter(x=>x.phase==='question').map(x=>currentBoardChallenge(x)!);
      expect(questions.filter(q=>q.kind==='middle').map(q=>q.slotId)).toEqual(['middle-scan','middle-link']);
      expect(questions.filter(q=>q.kind==='final').map(q=>q.slotId)).toEqual(['final-scan','final-charge']);
      expect(states.filter(x=>questionKind(x)==='final').map(x=>questionBatch(x))).toEqual([
        {index:0,length:2}, {index:1,length:2},
      ]);
      expect(states.find(x=>x.phase==='branch')).toMatchObject({pos:12,remaining:0,branch:null});
      expect(states.every(x=>diceFaceLimit(x)===6 && !inDiceMist(x))).toBe(true);
    }
  });

  it('all ones play up to 13 including a single detour per window; alternation of fives and sixes may skip each',()=>{
    const allOne=play(Array(38).fill(1));
    expect(allOne.s).toMatchObject({phase:'complete',pos:38,solved:13,turn:38});
    expect(allOne.states.filter(s=>questionKind(s)==='detour').map(s=>s.pos)).toEqual([5,17,29]);
    const mixed=play([5,6,5,6,5,6,5]);
    expect(mixed.landings).toEqual([5,11,16,22,27,33,38]);
    expect(mixed.s).toMatchObject({phase:'complete',pos:38,solved:10,completedSlots:required});
    const last=play([2,3,3,6,3,3,6,3,3,6]);
    expect(last.s).toMatchObject({phase:'complete',pos:38,solved:13});
    expect(last.states.filter(s=>questionKind(s)==='detour').map(s=>s.pos)).toEqual([5,17,29]);
    expect(new Set(last.s.completedSlots).size).toBe(13);
  });

  it('37 → 43 presents all six pips; reaching 38 during a roll is not a landing or boss',()=>{
    let s=run(Array(37).fill(1));
    expect(s).toMatchObject({pos:37,phase:'idle',turn:37,solved:11});
    s=roll(s,6);
    for (let i=0; i<6; i++) {
      expect(s).toMatchObject({phase:'moving',pos:37+i,remaining:6-i});
      expect(isGoal(s)).toBe(false);
      expect(goalQuestionCount(s)).toBe(0);
      expect(currentBoardChallenge(s)).toBeUndefined();
      expect(diceOrigin(undefined,s)).toBe(37);
      const marks=diceLeg(s,37);
      expect(marks.map(m=>m.pos)).toEqual([38,39,40,41,42,43]);
      expect(marks.map(m=>m.count)).toEqual([1,2,3,4,5,6]);
      expect(marks.filter(m=>m.reached)).toHaveLength(i);
      expect(diceLeg(s,37,false)).toHaveLength(6-i);
      s=expeditionReducer(s,input(s));
    }
    expect(s).toMatchObject({pos:43, remaining:0, phase:'question'});
    expect(isGoal(s)).toBe(true);
    expect(goalQuestionCount(s)).toBe(2);
    expect(currentBoardChallenge(s)?.slotId).toBe('final-scan');
    const first=solve(s);
    expect(first.phase).toBe('question');
    expect(currentBoardChallenge(first)?.slotId).toBe('final-charge');
    expect(solve(first).phase).toBe('complete');
  });

  it('leaves a six-face die in every region; rejects out-of-range rolls',()=>{
    const idle=finishBatch(newBoard(3));
    for (const invalid of [0,-1,7,4.25,NaN,Infinity]) expect(roll(idle,invalid)).toBe(idle);
    const histogram=Array(6).fill(0);
    for(let i=0;i<60;i++) histogram[rollDie(()=> (i+.5)/60,diceFaceLimit(idle))-1]++;
    expect(histogram).toEqual([10,10,10,10,10,10]);
  });

  it('uses the phase, position, turn, index and slot to make stale step/solve delivery harmless',()=>{
    const start=newBoard(3);
    const first={type:'solve',index:0,slotId:'departure'} as const;
    expect(boardReducer(start,{type:'roll',value:6})).toBe(start);
    expect(boardReducer(start,{type:'solve',index:0})).toBe(start);
    expect(boardReducer(start,{...first,slotId:'power'})).toBe(start);
    const idle=expeditionReducer(start,first);
    expect(expeditionReducer(idle,first)).toBe(idle);
    const moving=roll(idle,6);
    const step=input(moving);
    expect(expeditionReducer(moving,{type:'step'})).toBe(moving);
    const loaded=readBoard(JSON.parse(JSON.stringify(moving))) as ExpeditionBoard;
    const next=expeditionReducer(loaded,step);
    expect(next).toMatchObject({pos:1,remaining:5,roll:6,turn:1});
    expect(expeditionReducer(next,step)).toBe(next);
    expect(expeditionReducer(next,{...input(next),turn:0})).toBe(next);
    expect(roll(next,2)).toBe(next);
    expect(expeditionReducer(next,{type:'choose',branch:'reward'})).toBe(next);
    const last=run([6,6,6,6,6,6,6]);
    expect(expeditionReducer(last,{type:'solve',index:last.solved,slotId:'final-charge'})).toBe(last);
  });

  it('round-trips each intermediate state, and rejects fabricated rolls, stages, rewards and solved slots',()=>{
    for (const history of [play([6,6,5,4,3,2,1,6,4,6],'thrill'),play(Array(38).fill(1),'reward')]) {
      for(const state of history.states) {
        expect(readBoard(JSON.parse(JSON.stringify(state)))).toEqual(state);
      }
    }
    const {states}=play([6,6,6,6,6,6,6]);
    const preChoice=states.find(s=>s.phase==='branch')!;
    const firstBoss=states.find(s=>questionKind(s)==='middle')!;
    const finalDone=states.at(-1)!;
    expect(readBoard({...preChoice,branch:'reward'})).toBeUndefined();
    expect(readBoard({...firstBoss,batchIndex:1})).toBeUndefined();
    expect(readBoard({...firstBoss,batch:'final'})).toBeUndefined();
    for (const bad of [
      { remaining:1 }, { phase:'idle' }, { pos:44 }, { roll:5 }, { turn:0 }, { rolls:[6] },
      { rolls:Array(39).fill(1) }, { rolls:[1,1,1,1,1,1,6] }, { rolls:[6,6,6,6,6,6,7] },
      { branch:null }, { energy:99 }, { shards:2 }, { rockCleared:true },
      { completedSlots:required.slice(0,-1) }, { completedSlots:required.map(()=> 'departure') },
      { solved:13 },
    ]) expect(readBoard({...finalDone,...bad})).toBeUndefined();
    const v2:BoardState=newBoard();
    expect(v2.v).toBe(2);
    expect(readBoard(JSON.parse(JSON.stringify(v2)))).toEqual(v2);
    expect(readBoard({...v2,v:3})).toBeUndefined();
    expect(readBoard({...finalDone,v:2})).toBeUndefined();
  });

  it('covers all reachable landings and both branches by dynamic programming over all six outcomes',()=>{
    type Mass={ board:ExpeditionBoard; probability:number; turns:number };
    for(const branch of ['reward','thrill'] as const) {
      // At idle the history and turn count never affect future actions.
      // The pair (position, played slot sequence) is therefore sufficient.
      const bins=Array.from({length:BOARD_V3_GOAL},()=>new Map<string,Mass>());
      const start=finishBatch(newBoard(3));
      bins[0].set(start.completedSlots.join('/'),{board:start,probability:1,turns:0});
      const ends=new Set<number>(), sums=new Set<number>();
      let total=0,questions=0,turns=0;
      for(let p=0;p<bins.length;p++) for(const mass of bins[p].values()) {
        for(let face=1;face<=6;face++) {
          const gates=BOARD_V3_GATES.filter(g=>p<g.pos && g.pos<=p+face);
          expect(gates.length).toBeLessThanOrEqual(1);
          let s=roll(mass.board,face);
          for(let n=0;n<face;n++) {
            expect(s.phase).toBe('moving');
            expect(s.pos).toBe(p+n);
            expect(s.remaining).toBe(face-n);
            s=expeditionReducer(s,input(s));
          }
          expect(s.pos).toBe(p+face);
          expect(s.remaining).toBe(0);
          if(s.phase==='branch') s=expeditionReducer(s,{type:'choose',branch});
          const first=currentBoardChallenge(s);
          if (gates[0]) expect(first?.gate).toBe(gates[0].id);
          else if (first) expect(first.kind).toBe('detour');
          s=finishBatch(s);
          const probability=mass.probability/6, weightedTurns=(mass.turns+mass.probability)/6;
          if(s.phase==='complete') {
            expect(first?.slotId).toBe('final-scan');
            expect(s.completedSlots.filter(id=>!detourSlots.has(id))).toEqual(required);
            expect(new Set(s.completedSlots).size).toBe(s.solved);
            expect(s.solved).toBeGreaterThanOrEqual(10);
            expect(s.solved).toBeLessThanOrEqual(13);
            expect(s.energy).toBe(branch==='reward'?2:1);
            expect(s.shards).toBe(1);
            ends.add(s.pos);
            sums.add(s.solved);
            total+=probability; turns+=weightedTurns; questions+=s.solved*probability;
          } else {
            expect(s.pos).toBeLessThan(BOARD_V3_GOAL);
            expect(s.phase).toBe('idle');
            const key=s.completedSlots.join('/');
            const existing=bins[s.pos].get(key);
            if(existing) {existing.probability+=probability;existing.turns+=weightedTurns;}
            else bins[s.pos].set(key,{board:s,probability,turns:weightedTurns});
          }
        }
      }
      expect(ends).toEqual(new Set([38,39,40,41,42,43]));
      expect(sums).toEqual(new Set([10,11,12,13]));
      expect(total).toBeCloseTo(1,11);
      expect(turns).toBeCloseTo(11.33333,4);
      expect(questions).toBeCloseTo(11.42447,4);
      expect(BOARD_V3_END).toBe(43);
    }
  });
});
