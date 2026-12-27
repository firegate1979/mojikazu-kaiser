import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { BOARD_SLOT_IDS, currentBoardChallenge, newBoard, type BoardSlotId, type Branch, type ExpeditionBoard } from '../game/sugoroku';
import { expeditionReducer } from '../game/sugoroku-v3';
import { currentSugorokuQuestion, makeSugorokuRun, newSave, questionsForSugoroku, readSugorokuRun } from '../game/save';
import { createBoardV3Deck, starterKana, type BoardSpatialLevels, type Profile, type Question } from './curriculum';
import type { CognitiveDeck } from './cognitive';
import type { Lv4 } from './brainTypes';

const rng=(seed:number)=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
const profile:Profile={name:'',known:starterKana,focus:'patrol',numbers:{2:2,5:2},
  read:{あ:2},trace:{},brain:{'maze:1':2}};
const boardAuto:BoardSpatialLevels={bridge:2,camera:2};
const speech:CognitiveDeck={v:1,compose:1,mora:2,voice:true};
const compareProfile=(seed:number):Profile=>seed%3!==1?profile:{...profile,
  progressSettings:{preset:'auto',perTheme:{numbers:3,letters:2,bridge:4,camera:3,shape:2}}};
const mode=(q:Question) => {
  switch(q.kind) {
    case 'bridge': case 'tangram': return 'construction';
    case 'trace': case 'dots': return 'path';
    case 'compose': case 'mora': case 'read': case 'compare': case 'order': case 'odd': case 'pattern': case 'complement': return 'recognition';
    case 'word': case 'load': return 'sequence';
    case 'camera': return 'projection';
    case 'turntable': return 'rotation-3d';
    case 'cargo': return 'layering';
    default:return q.kind;
  }
};
const flexible = ['power','rescue','outfit'] as const;
const isExpansion=(q:Question)=>q.kind==='turntable' || q.kind==='cargo';

function travel(roll:1|6, lane:Branch, until?:BoardSlotId) {
  let s=newBoard(3);
  const advance=(action:Parameters<typeof expeditionReducer>[1])=>{
    const next=expeditionReducer(s,action);
    if(next===s) throw new Error(`board cannot advance from ${s.phase}:${s.pos}`);
    s=next;
  };
  // Exact pips reach all mandatory gates; optional stops are validated by
  // the real reducer, not by assuming how many questions lie in a trip.
  for(let actions=0; actions<200 && (s as ExpeditionBoard).phase!=='complete'; actions++) {
    switch((s as ExpeditionBoard).phase) {
      case 'idle':advance({type:'roll',value:roll});break;
      case 'moving':advance({type:'step',turn:s.turn,pos:s.pos});break;
      case 'branch':advance({type:'choose',branch:lane});break;
      case 'question': {
        const slotId=currentBoardChallenge(s)?.slotId;
        if(until && until===slotId) return s;
        advance({type:'solve',index:s.solved,slotId});
        break;
      }
    }
  }
  expect(s.phase).toBe('complete');
  return s;
}
const routeSlots=(roll:1|6,lane:Branch)=>travel(roll,lane).completedSlots;

describe('v8.0の盤面分岐と旧版互換',()=>{
  it.each([false,true] as const)('公開v7.9時点の出題を完全再現（空間マーカー %s）',spatial=>{
    const previous=spatial?'22c3d1cbf7a30eeb3df086222a1a163c96f6c0b87eb3342db2d0b6e9f115938b':
      '8af3d1429842dc485548e48b13d6cffc0834e79fa70ac4160b2d9b3be301892b';
    const digest=createHash('sha256');
    for(let line=0;line<5;line++) for(let seed=0;seed<24;seed++) {
      // Fixtures were generated from public commit 1f032db, before this feature,
      // with varying seeds, progress settings, voiced/silent, and route lines.
      // Re-pinned after v11.2: only cargo choices and the engine-independent
      // dots/tangram pick differ.
      const input=compareProfile(seed), deck={...speech,voice:seed%2===0};
      const make=(policy:1|2|boolean|undefined)=>
        createBoardV3Deck(input,seed%7,rng(seed^0x13579),line,deck,policy,boardAuto);
      const original=make(spatial);
      expect(make(spatial?1:undefined)).toEqual(original);
      digest.update(JSON.stringify(original));
    }
    expect(digest.digest('hex')).toBe(previous);
  });

  it('どの景色・分岐でも必ず迷路と4テーマ。全6は10問、全1は13問、任意駅の有無で連続操作が重ならない',()=>{
    const short=[routeSlots(6,'reward'),routeSlots(6,'thrill')];
    const long=[routeSlots(1,'reward'),routeSlots(1,'thrill')];
    expect(short.every(path=>path.length===10)).toBe(true);
    expect(long.every(path=>path.length===13)).toBe(true);
    const placements=new Set<string>();
    const auto:BoardSpatialLevels={bridge:2,camera:4,turntable:3,cargo:2};
    for(let line=0;line<5;line++) for(let seed=0;seed<12;seed++) {
      const loud=createBoardV3Deck(profile,seed%7,rng(seed^0x25f13),line,speech,2,auto);
      const quiet=createBoardV3Deck(profile,seed%7,rng(seed^0x25f13),line,{...speech,voice:false},2,auto);
      const older=createBoardV3Deck(profile,seed%7,rng(seed^0x25f13),line,speech,1,auto);
      expect(Object.keys(loud).sort()).toEqual([...BOARD_SLOT_IDS].sort());
      expect(loud.maze.kind).toBe('maze');
      expect(loud['middle-link']).toMatchObject({kind:'bridge',level:2});
      expect(loud['final-scan']).toMatchObject({kind:'camera',level:4});
      expect(loud['final-charge'].kind).toBe('complement');
      expect(quiet.switch).toMatchObject({kind:'read',support:true});
      const found=flexible.filter(id=>isExpansion(loud[id]));
      const pair=found.map(id=>loud[id].kind).sort();
      expect(pair).toEqual(['cargo','turntable']);
      placements.add(found.join('/'));
      for(const id of BOARD_SLOT_IDS) {
        if(id!=='switch') expect(quiet[id]).toEqual(loud[id]);
        if(!isExpansion(loud[id])) expect(loud[id]).toEqual(older[id]);
      }
      for(const path of [...short,...long]) {
        for(const deck of [loud,quiet]) {
          const kinds=path.map(id=>deck[id].kind);
          for(const kind of ['maze','bridge','camera','turntable','cargo'] as const)
            expect(kinds.filter(k=>k===kind)).toHaveLength(1);
          // All 8 combinations of optional stops below also check varied
          // actions across paths where only some detours are encountered.
          for(let mask=0;mask<8;mask++) {
            const optional=['detour-first','detour-second','detour-third'];
            const actions=path.filter(id=>!id.startsWith('detour-') ||
              (mask&(1<<optional.indexOf(id)))!==0).map(id=>mode(deck[id]));
            expect(actions.every((action,i)=>i===0 || action!==actions[i-1])).toBe(true);
          }
        }
      }
    }
    expect(placements).toEqual(new Set(['power/rescue','power/outfit','rescue/outfit']));
  },45000);

  it('全5景で同じ進行中の空間問題と保留解答を正確に復元し、旧盤は新問題を混ぜない',()=>{
    const save={...newSave(),progressSettings:{preset:'auto' as const, perTheme:{bridge:3 as const,
      camera:2 as const, turntable:4 as const,cargo:3 as const}}};
    const fresh=makeSugorokuRun(save,()=>.215,false,3,2);
    expect(fresh.spatialVersion).toBe(2);
    const freshDeck=questionsForSugoroku(fresh);
    for(const kind of ['turntable','cargo'] as const) {
      const i=freshDeck.findIndex(q=>q.kind===kind);
      expect(i).toBeGreaterThan(-1);
      const slot=BOARD_SLOT_IDS[i], board=travel(6,'thrill',slot);
      for(let theme=0;theme<5;theme++) {
        const pending={index:board.solved,slotId:slot,first:true,charge:4 as const};
        const saved=JSON.parse(JSON.stringify({...fresh, theme, board, pending}));
        const reopened=readSugorokuRun(saved)!;
        expect(reopened).toMatchObject({theme,spatialVersion:2,pending});
        expect(currentSugorokuQuestion(reopened)).toEqual(freshDeck[i]);
        expect(questionsForSugoroku(reopened)).toEqual(freshDeck);
      }
    }
    for(const policy of [false,1] as const) {
      const older=makeSugorokuRun(save,()=>.215,false,3,policy);
      const loaded=readSugorokuRun(JSON.parse(JSON.stringify(older)))!;
      expect(loaded.spatialVersion).toBe(policy===false?undefined:1);
      const olderDeck=questionsForSugoroku(older);
      expect(questionsForSugoroku(loaded)).toEqual(olderDeck);
      expect(olderDeck.some(isExpansion)).toBe(false);
    }
  });

  it.each([1,2,3,4] as const)('新しい2テーマだけ明示Lv%sを反映、同じ盤上の他の問題は同一',level=>{
    const inverted=(5-level) as Lv4;
    const manual:Profile={...profile,progressSettings:{preset:'auto',perTheme:{turntable:level,cargo:inverted}}};
    const fallback={turntable:3,cargo:2} as const;
    const run=(p:Profile,auto?:BoardSpatialLevels)=>createBoardV3Deck(p,2,rng(302),1,speech,2,auto);
    const fresh=run(profile), automatic=run(profile,fallback), forced=run(manual,fallback);
    for(const id of BOARD_SLOT_IDS) {
      if(fresh[id].kind==='turntable') {
        expect(fresh[id]).toMatchObject({level:1});
        expect(automatic[id]).toMatchObject({kind:'turntable',level:3});
        expect(forced[id]).toMatchObject({kind:'turntable',level});
      } else if(fresh[id].kind==='cargo') {
        expect(fresh[id]).toMatchObject({level:1});
        expect(automatic[id]).toMatchObject({kind:'cargo',level:2});
        expect(forced[id]).toMatchObject({kind:'cargo',level:inverted});
      } else {
        expect(automatic[id]).toEqual(fresh[id]);
        expect(forced[id]).toEqual(fresh[id]);
      }
    }
  });
});
