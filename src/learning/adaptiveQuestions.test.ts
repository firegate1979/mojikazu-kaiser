import { describe, expect, it } from 'vitest';
import { adaptiveQuestion, adaptQuestionLevel, equivalentQuestion } from './adaptiveQuestions';
import { brainKinds, createForcedBrain } from './brain';
import type { Lv4 } from './brainTypes';
import { createBoardV3Deck, createMission, type Profile, type Question } from './curriculum';
import { learningFact, learningMode } from './learningEngine';
import { createCargoQuestion, createCameraQuestion, createTurntableQuestion, createBridgeQuestion } from './spatial';
import { createCompose } from './compose';
import { createMora } from './mora';
import { createShareQuestion } from './share';
import { createGridMapQuestion } from './gridMap';
import { createStoryQuestion } from './story';
import { createBalanceQuestion } from './balance';
import { createFoldQuestion } from './fold';
import { createOrder } from './scan';
import { createMemory } from './memory';

const levels=[1,2,3,4] as const;
const stream=(seed:number)=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const profile=(level:Lv4):Profile=>({name:'',known:[],numbers:{},trace:{},read:{},brain:{},focus:'patrol',
  progressSettings:{preset:'auto',perTheme:{numbers:level,letters:level}}});
const effective=(q:Question)=>'requestedLevel' in q && q.requestedLevel===4 ? 4 : 'level' in q ? q.level : q.adaptiveLevel;

function bank(level:Lv4,seed:number):Question[] {
  const rng=stream(seed);
  return [
    ...createMission('numbers',profile(level),1,rng,0,false,
      ['count','load','pods','read','trace','word','teens','complement']),
    ...brainKinds.map(kind=>createForcedBrain(kind,level,rng,new Set(),{})),
    createCompose(level,rng),createMora(level,rng),createShareQuestion(level,rng),
    createGridMapQuestion(level,rng),createStoryQuestion(level,rng),createBalanceQuestion(level,rng),
    createFoldQuestion(level,rng),createCargoQuestion(level,seed),createTurntableQuestion(level,seed),
    createBridgeQuestion(level,rng),createCameraQuestion(level,rng),
  ];
}

describe('v9 ひな形からの再出題',()=>{
  it.each(levels)('Lv%i: 全種で再開も同じ別問・同じ操作。元の問題とセーブを変更しない',level=>{
    const p=profile(level);
    const qs=bank(level,343+level);
    expect(new Set(qs.map(q=>q.kind)).size).toBe(28);
    const before=JSON.stringify([p,qs]);
    for(const q of qs) {
      const actual=equivalentQuestion(q,301,1,p);
      expect(actual,q.kind).toEqual(equivalentQuestion(structuredClone(q),301,1,structuredClone(p)));
      expect(equivalentQuestion(q,301,0,p)).toBe(q);
      expect(actual.kind).toBe(q.kind);
      expect(learningMode(actual),q.kind).toBe(learningMode(q));
      if(q.kind==='compare' && ['big','heavy'].includes(q.axis)) {
        // Only one mathematical fact: switching the paint isn't a transfer.
        expect(actual).toBe(q);
      } else {
        expect(effective(actual),q.kind).toBe(level);
        expect(learningFact(actual),q.kind).not.toEqual(learningFact(q));
      }
      for(const to of levels.filter(n=>Math.abs(n-level)===1)) {
        const moved=adaptQuestionLevel(q,715,to,p);
        expect(moved.kind).toBe(q.kind);
        expect(effective(moved),q.kind).toBe(to);
        const replay=equivalentQuestion(moved,715,1,p);
        expect(effective(replay),q.kind).toBe(to);
        expect(learningMode(replay)).toBe(learningMode(moved));
      }
    }
    expect(JSON.stringify([p,qs])).toBe(before);
  });

  it('周回の音なしスイッチ・見るメモリー・めいろ・正の積込を壊さない',()=>{
    for(let seed=0;seed<28;seed++) {
      const p=profile(4);
      const deck=createBoardV3Deck(p,1,stream(seed),3,{v:1,compose:1,mora:1,voice:false},6);
      const read=equivalentQuestion(deck.switch,seed,1,p);
      expect(read).toMatchObject({kind:'read',support:true});
      const memory=adaptQuestionLevel(deck['middle-scan'],seed,2,p);
      expect(memory).toMatchObject({kind:'memory',task:'place'});
      const same=adaptiveQuestion(createMemory(2,stream(seed),new Set(['place'])),seed);
      expect(same).toMatchObject({kind:'memory',task:'heard'});
      const maze=createForcedBrain('maze',3,stream(seed),new Set(),{});
      if(maze.kind!=='maze') throw Error('maze');
      expect(adaptiveQuestion(maze,seed)).toMatchObject({kind:'maze',mission:maze.mission});
      const load=adaptQuestionLevel(deck['detour-third'],seed,3,p);
      if(load.kind!=='load') throw Error('load');
      expect(load.value).toBeGreaterThan(0);
    }
  });

  it('絵だけの差を転移に数えず、少数の別問は繰り返しでも直前と変える',()=>{
    const q=createOrder(3,stream(1));
    expect(q.from).toBe('right');
    let last=q;
    for(let revision=1;revision<12;revision++) {
      const next=equivalentQuestion(q,712,revision);
      if(next.kind!=='order') throw Error('order');
      expect(next.from).toBe('right');
      expect(learningFact(next)).not.toEqual(learningFact(last));
      expect(learningFact(next)).not.toEqual(learningFact(q));
      last=next;
    }
    const onlyOne=createForcedBrain('compare',2,()=>.92,new Set(),{});
    expect(onlyOne).toMatchObject({kind:'compare',axis:'heavy'});
    expect(equivalentQuestion(onlyOne,23,1)).toBe(onlyOne);
  });
});

describe('v9 固定の答え位置をなくす（旧ポリシーは復元のみ）',()=>{
  it('みぎどなりは3位置。カイザーと離れた右の車は正解にしない',()=>{
    const positions=new Set<string>();
    const openings=new Set<string>();
    for(let seed=0;seed<140;seed++) {
      const q=createOrder(3,stream(seed));
      if(q.from!=='right')continue;
      const old=createOrder(3,stream(seed),new Set(),true);
      expect(old.value).toBe('3');
      const first=adaptQuestionLevel(old,seed,3);
      if(first.kind!=='order') throw Error('order');
      openings.add(first.value);
      expect(first.badge.text).toBe('みぎどなり');
      expect(q.value).toBe(String(q.items.indexOf('kaiser')+1));
      expect(q.options.filter(x=>x===q.value)).toHaveLength(1);
      positions.add(q.value);
    }
    expect(positions).toEqual(new Set(['1','2','3']));
    expect(openings).toEqual(positions);
  });

  it('Lv4 パターンは全位相から穴を選び、完成した1周期と後続の車を残す',()=>{
    const phases=new Map<number,Set<number>>();
    for(let seed=0;seed<300;seed++) {
      const rng=()=>stream(Math.imul(seed,2654435761));
      const q=createForcedBrain('pattern',4,rng(),new Set(),{});
      const old=createForcedBrain('pattern',4,rng(),new Set(),{},true);
      if(q.kind!=='pattern'||old.kind!=='pattern') throw Error('pattern');
      expect(old.sequence.indexOf(null)).toBe(old.unit);
      expect(old.value).toBe(old.sequence[0]);
      const i=q.sequence.indexOf(null);
      expect(i>=q.unit && i<q.sequence.length-1).toBe(true);
      expect(q.sequence.every((car,j)=>(j===i?q.value:car)===q.sequence[j%q.unit])).toBe(true);
      expect(new Set(q.options).size).toBe(3);
      expect(q.options).toContain(q.value);
      if(!phases.has(q.unit)) phases.set(q.unit,new Set());
      phases.get(q.unit)!.add(i%q.unit);
    }
    expect(phases.get(3)).toEqual(new Set([0,1,2]));
    expect(phases.get(4)).toEqual(new Set([0,1,2,3]));
  });
});
