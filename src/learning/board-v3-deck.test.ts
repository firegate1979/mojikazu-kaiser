import { describe,expect,it } from 'vitest';
import { BOARD_SLOT_IDS, BOARD_V3_DETOURS, BOARD_V3_GATES, type BoardSlotId } from '../game/sugoroku';
import { createBoardV3Deck, starterKana, type Profile, type Question } from './curriculum';
import type { CognitiveDeck } from './cognitive';

const rng=(seed:number)=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
const profile:Profile={name:'あお',known:starterKana,focus:'patrol',numbers:{},
  read:{あ:2},trace:{},brain:{'maze:1':2,'maze:2':2}};
const hint:CognitiveDeck={v:1,compose:1,mora:1,voice:true};
const fullRoute=[
  'departure','power','detour-first','switch','maze','detour-second','middle-scan','middle-link',
  'rescue','detour-third','outfit','final-scan','final-charge',
] as const satisfies readonly BoardSlotId[];
const detours=BOARD_V3_DETOURS.map(d=>d.id);
const learningAction=(q:Question)=>{
  switch(q.kind) {
    case 'trace': case 'dots': return 'draw';
    case 'maze': return 'navigate';
    case 'compose': case 'mora': case 'read': case 'pods':
    case 'pattern': case 'compare': case 'complement': return 'single-choice';
    case 'word': case 'load': return 'sequence';
    case 'memory': return 'recall';
    case 'tangram': return 'assemble';
    case 'shape': return 'transform-shape';
    default:return q.kind;
  }
};

describe('駅ごとのv3出題',()=>{
  it('すべての駅を固定スロットにし、0〜38で指定の操作、図形回転、10の補数が実際に出る',()=>{
    for(let seed=0;seed<72;seed++) {
      const deck=createBoardV3Deck(profile,seed%7,rng(seed),seed%4,hint);
      expect(Object.keys(deck).sort()).toEqual([...BOARD_SLOT_IDS].sort());
      const required=[...fullRoute].filter(id=>!detours.includes(id as typeof detours[number]));
      expect(required.map(id=>deck[id].kind)).toEqual([
        'compose','trace','mora','maze','memory','tangram','compose','dots','shape','complement',
      ]);
      expect(BOARD_V3_GATES.map(g=>g.pos)).toEqual([2,8,14,20,26,32,38]);
      expect(deck.maze).toMatchObject({kind:'maze',level:expect.any(Number)});
      if(deck.maze.kind==='maze') expect(deck.maze.level).toBeLessThanOrEqual(2);
      expect(deck['middle-scan']).toMatchObject({kind:'memory',task:'place'});
      expect(deck.rescue).toMatchObject({kind:'compose',level:3});
      expect(deck['final-scan']).toMatchObject({kind:'shape',task:'rotate',level:3});
      expect(deck['final-charge']).toMatchObject({kind:'complement',prompt:expect.any(String)});
      expect(deck['detour-first']).toMatchObject({kind:'word',value:expect.stringMatching(/^.{2,}$/)});
      expect(deck['detour-second'].kind).toBe('pattern');
      expect(deck['detour-third'].kind).toBe('load');
      if(deck['detour-third'].kind==='load') expect(deck['detour-third'].value).toBeGreaterThan(0);
    }
  });

  it('未定着の迷路は終盤の景色を選んでもLv1。経路表示の輪は維持',()=>{
    const novice={...profile,brain:{}};
    const deck=createBoardV3Deck(novice,0,rng(91),3,hint);
    expect(deck.maze).toMatchObject({kind:'maze',level:1,rings:'bright'});
  });

  it('ミュート時の駅は音声なしで解ける絵・かなの選択。他全スロットの内容が一致',()=>{
    for(let seed=0;seed<48;seed++) {
      const loud=createBoardV3Deck(profile,0,rng(seed),seed%4,hint);
      const quiet=createBoardV3Deck(profile,0,rng(seed),seed%4,{...hint,voice:false});
      expect(quiet.switch).toMatchObject({kind:'read',support:true});
      if (quiet.switch.kind!=='read') throw new Error('picture fallback not selected');
      expect(quiet.switch.options).toContain(quiet.switch.value);
      expect(quiet.switch.prompt).toContain(quiet.switch.value);
      for(const key of BOARD_SLOT_IDS) if (key!=='switch') expect(quiet[key]).toEqual(loud[key]);
    }
  });

  it('任意の停車が有っても無くても、隣同士の認知操作を重ねない。6と24は出題を増やさない',()=>{
    for(const voice of [false,true]) {
      const deck=createBoardV3Deck(profile,8,rng(142),1,{...hint,voice});
      for(let mask=0;mask<8;mask++) {
        const planned=fullRoute.filter(id=>{
          const n=detours.indexOf(id as typeof detours[number]);
          return n<0 || (mask & (1<<n))!==0;
        }).map(id=>learningAction(deck[id]));
        expect(planned.every((action,i)=>i===0 || action!==planned[i-1])).toBe(true);
      }
    }
    expect(BOARD_V3_GATES.some(g=>Number(g.pos)===6 || Number(g.pos)===24)).toBe(false);
  });
});
