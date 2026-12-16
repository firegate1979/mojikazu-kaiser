import { describe, expect, it } from 'vitest';
import {
  BOARD_EVENTS, boardEventAt, boardReducer, currentBoardChallenge, diceFaceLimit, diceLeg,
  diceOrigin, movementLength, newBoard, newEventBoard, readBoard,
  type BoardAction, type ExpeditionBoard as Board, type LuckyValue,
} from './sugoroku';

const mandatory=['departure','power','switch','maze','middle-scan','middle-link','rescue','outfit','final-scan','final-charge'];
const positions=[0,2,8,14,20,20,26,32,38,38];
function next(s:Board, a:BoardAction) {
  const n=boardReducer(s,a);
  if (n===s || n.v!==3 || !n.events) throw Error(JSON.stringify({blocked:a,state:s}));
  return n;
}
function action(s:Board):BoardAction {
  const {turn,pos}=s;
  switch (s.phase) {
    case 'moving':return {type:'step',turn,pos,segment:s.events!.segment};
    case 'event':return {type:'event',turn,pos};
    case 'question':return {type:'solve',index:s.solved,slotId:currentBoardChallenge(s)!.slotId};
    default:throw Error('Input required: '+s.phase);
  }
}
function path(faces:number[],lucky:LuckyValue=0) {
  let s=newEventBoard();
  const states=[s];
  for(let i=0;i<120;i++) {
    if (s.phase==='complete' || (s.phase==='idle' && s.turn===faces.length)) return states;
    s=next(s,s.phase==='idle' ? {type:'roll',value:faces[s.turn]} :
      s.phase==='lucky' ? {type:'lucky',turn:s.turn,pos:s.pos,value:lucky} :
      s.phase==='branch' ? {type:'choose',branch:'reward'} : action(s));
    states.push(s);
  }
  throw Error('Turn did not terminate');
}

describe('Journey event tickets (v9.4.2)',()=>{
  it('leaves old tickets alone; saves each regular, forced and bonus pip, pending gate, choice and reveal',()=>{
    expect(newBoard(3).events).toBeUndefined();
    expect(readBoard({...newBoard(2),events:newEventBoard().events})).toBeUndefined();
    expect(readBoard({...newBoard(3),events:null})).toBeUndefined();
    expect(readBoard({...newEventBoard(),events:{v:2}})).toBeUndefined();
    expect(BOARD_EVENTS.map(x=>[x.pos,x.delta])).toEqual([[3,2],[10,0],[12,-1],[16,0],[23,-2],[29,3],[34,0]]);
    const ones=path(Array(36).fill(1)), sixes=path(Array(7).fill(6));
    expect(ones.at(-1)).toMatchObject({phase:'complete',turn:36,solved:13,events:{used:127,star:true}});
    expect(sixes.at(-1)).toMatchObject({phase:'complete',turn:7,solved:10,completedSlots:mandatory});
    expect(sixes.filter(s=>s.turn && ['idle','complete'].includes(s.phase)).map(s=>s.pos)).toEqual([6,11,17,21,27,33,39]);
    const slow:number[]=Array.from({length:39},(_,i)=>i===2||i===30 ? 2 : 1);
    slow[38]=6;
    const long=path(slow), short=path([6,4,6,6,4,6],3);
    expect(long.at(-1)).toMatchObject({turn:39,pos:43,phase:'complete'});
    expect(short.at(-1)).toMatchObject({turn:6,pos:38,phase:'complete'});
    for(const s of [...ones,...sixes,...long,...short]) {
      expect(readBoard(JSON.parse(JSON.stringify(s)))).toEqual(s);
      if (s.phase==='moving' || s.phase==='event' || s.phase==='question') {
        const a=action(s), n=next(s,a);
        expect(boardReducer(n,a)).toBe(n);
      }
    }
  });

  it('keeps 26 and 32 in order in one turn, and inserts a 29 detour only when the base roll crossed no gate',()=>{
    const stages=(states:Board[])=>states.filter(s=>s.turn===6 && (s.phase==='question'||s.phase==='event'))
      .map(s=>s.batch??s.phase);
    expect(stages(path([6,6,6,6,2,6]))).toEqual(['rescue','event','outfit']);
    expect(stages(path([6,5,6,5,6,1]))).toEqual(['detour-third','event','outfit']);
    expect(path([3]).at(-1)).toMatchObject({pos:5,phase:'idle',completedSlots:['departure','power']});
  });

  it('commits a lucky choice once, never chains the bonus into a banana, and consumes a bubble with the next face',()=>{
    const bonus=path([6,4],2);
    const choice=bonus.find(s=>s.phase==='lucky')!;
    const a={type:'lucky',turn:choice.turn,pos:10,value:2} as const;
    const mini=next(choice,a);
    expect(boardReducer(mini,{...a,value:0})).toBe(mini);
    expect(boardReducer(choice,{...a,turn:1})).toBe(choice);
    expect(boardReducer(choice,{...a,value:4} as unknown as BoardAction)).toBe(choice);
    expect(mini).toMatchObject({roll:4,rolls:[6,4],turn:2,remaining:2,events:{mini:2,segment:'bonus',smallDie:true}});
    expect(movementLength(mini)).toBe(2);
    expect(diceOrigin(undefined,mini)).toBe(10);
    expect(diceLeg(mini,10).map(m=>[m.kind,m.pos,m.count])).toEqual([['die',11,1],['die',12,2]]);
    expect(bonus.at(-1)).toMatchObject({pos:12,phase:'idle',events:{used:2,star:false}});
    const bubble=path([6,4,6]).at(-1)!;
    expect(diceFaceLimit(bubble)).toBe(3);
    expect(boardReducer(bubble,{type:'roll',value:4})).toBe(bubble);
    const committed=next(bubble,{type:'roll',value:3});
    expect(committed).toMatchObject({rolls:[6,4,6,3],events:{bubble:false,smallDie:true}});
    expect(readBoard(committed)).toEqual(committed);
    const after=path([6,4,6,3]).at(-1)!;
    expect(after.completedSlots).toContain('detour-second');
    expect(diceFaceLimit(after)).toBe(6);
  });

  it('rejects a stale forward callback on the exact same turn and square during a reversal, and rejects forged snapshots',()=>{
    const all=path([6,6,6,6]);
    const backward=all.find(s=>s.pos===22 && s.events!.direction===-1)!;
    const forward=all.find(s=>s.pos===22 && s.events!.direction===1)!;
    expect(backward.turn).toBe(forward.turn);
    expect(boardReducer(backward,action(forward))).toBe(backward);
    expect(boardReducer(backward,{type:'step',turn:backward.turn,pos:22})).toBe(backward);
    expect(diceOrigin(undefined,backward)).toBe(23);
    expect(diceLeg(backward,23)).toEqual([
      {pos:22,count:1,kind:'bonus',reached:true},{pos:21,count:2,kind:'bonus',reached:false},
    ]);
    for (const change of [{used:0},{high:22},{star:true},{mini:2},{direction:1},{segment:'base'},
      {distance:1},{bubble:true},{queued:['rescue']},{extra:1}]) {
      expect(readBoard({...backward,events:{...backward.events,...change}})).toBeUndefined();
    }
    const end=all.at(-1)!;
    expect(readBoard({...end,turn:40,rolls:Array(40).fill(6)})).toBeUndefined();
    expect(readBoard({...end,completedSlots:end.completedSlots.filter(x=>x!=='maze')})).toBeUndefined();
  });

  // Enumerate only decision states at turn boundaries. Histories, old segment
  // metadata and the exact old mini face do not affect future transitions.
  // Every labelled path to the next boundary still uses the production reducer.
  it('exhausts both branches, star and all dice; every turn decreases rank, terminates and preserves every gate',()=>{
    const rank=(s:Board)=>38-s.pos+Number(!(s.events!.used&4))+2*Number(!(s.events!.used&16));
    const check=(ok:unknown,s:Board)=>{if (!ok) throw Error(JSON.stringify(s));};
    type Stats={min:number;max:number;rolls:number;questions:number;bonus:number;mass:number};
    const memo=new Map<string,Stats>(), totals=new Set<number>(), ends=new Set<number>();
    let edges=0, terminal=0;
    function visit(start:Board):Stats {
      const e=start.events!;
      const detours=start.completedSlots.filter(id=>id.startsWith('detour'));
      const key=[start.pos,e.high,e.used,e.bubble,e.star,start.branch,...detours].join('/');
      const prior=memo.get(key);
      if (prior) return prior;
      const result={min:Infinity,max:0,rolls:0,questions:0,bonus:0,mass:0};
      function follow(s:Board, weight:number, steps:number) {
        const m=s.events!;
        check(steps<24 && s.turn===start.turn+1 && s.pos<=43 && (s.pos<=13 || s.branch),s);
        if (s.phase==='idle'||s.phase==='complete') {
          edges++;
          const done=s.phase==='complete';
          const earned=s.completedSlots.filter(id=>!id.startsWith('detour'));
          check(rank(s)<rank(start) && m.queued.length===0 && done===(s.pos>=38),s);
          check(new Set(s.completedSlots).size===s.solved && s.completedSlots.length===s.solved,s);
          check(earned.length===positions.filter(p=>p<=m.high).length && earned.every((id,i)=>id===mandatory[i]),s);
          check(s.energy===Number(m.high>=6)+Number(s.branch==='reward') && s.shards===Number(m.high>=24),s);
          const landing=start.pos+s.roll, event=boardEventAt(landing);
          const added=(event?.bit??0)&~e.used;
          const delta=!added ? 0 : landing===10 ? m.mini : event!.delta;
          check(m.used===(e.used|added) && s.pos===landing+delta && m.bubble===!!(added && landing===16),s);
          const crossed=positions.some(p=>e.high<p && p<=landing);
          const window=[5,17,29].findIndex(p=>p<=landing && landing<=p+2);
          const detour=['detour-first','detour-second','detour-third'][window];
          const optional=s.completedSlots.filter(id=>id.startsWith('detour'));
          const addDetour=!crossed && detour && !detours.some(id=>id===detour);
          check(optional.length===detours.length+Number(!!addDetour) && (!addDetour || optional.at(-1)===detour),s);
          if (done) {
            terminal++; totals.add(s.solved); ends.add(s.pos);
            check(earned.length===10 && s.completedSlots.filter(id=>id==='maze').length===1,s);
          }
          const child=done ? {min:0,max:0,rolls:0,questions:s.solved,bonus:0,mass:1} : visit(s);
          result.min=Math.min(result.min,1+child.min);
          result.max=Math.max(result.max,1+child.max);
          result.rolls+=weight*(1+child.rolls);
          result.questions+=weight*child.questions;
          result.bonus+=weight*(Number(!e.mini && !!m.mini)+child.bonus);
          result.mass+=weight*child.mass;
          return;
        }
        const send=(a:BoardAction,p=1)=>{
          const n=next(s,a), t=n.events!;
          check(n.pos===s.pos+(a.type==='step'?m.direction:0) && t.high===Math.max(m.high,n.pos),n);
          check((m.used & t.used)===m.used && n.solved===s.solved+Number(a.type==='solve'),n);
          follow(n,weight*p,steps+1);
        };
        if (s.phase==='branch') for (const branch of ['reward','thrill'] as const) send({type:'choose',branch},.5);
        else if (s.phase==='lucky') for (const value of [0,1,2,3] as const) {
          send({type:'lucky',turn:s.turn,pos:s.pos,value},value===0 ? .5 : 1/6);
        } else send(action(s));
      }
      const faces=e.bubble?3:6;
      check(diceFaceLimit(start)===faces,start);
      for(let value=1;value<=faces;value++) follow(next(start,{type:'roll',value}),1/faces,1);
      memo.set(key,result);
      return result;
    }
    const result=visit(next(newEventBoard(),{type:'solve',index:0,slotId:'departure'}));
    expect([memo.size,edges,terminal]).toEqual([14565,87403,41472]);
    expect([result.min,result.max]).toEqual([6,39]);
    expect(ends).toEqual(new Set([38,39,40,41,42,43]));
    expect(totals).toEqual(new Set([10,11,12,13]));
    expect(result.mass).toBeCloseTo(1,11);
    expect(result.rolls).toBeCloseTo(11.259892,5);
    expect(result.questions).toBeCloseTo(11.479271,5);
    expect(result.bonus).toBeCloseTo(.150902,5);
  },30000);
});
