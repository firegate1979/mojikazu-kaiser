import { createHash } from 'node:crypto';
import { describe,expect,it } from 'vitest';
import { commitSugorokuAnswer,currentSugorokuQuestion,makeSugorokuRun,newSave,questionsForSugoroku,readSugorokuRun,storeSugorokuGridMap,syncSugorokuProgress } from '../game/save';
import { BOARD_SLOT_IDS,BOARD_V3_DETOURS,currentBoardChallenge,newBoard,type BoardSlotId,type Branch } from '../game/sugoroku';
import { expeditionReducer } from '../game/sugoroku-v3';
import { createBoardV3Deck,starterKana,type BoardSpatialLevels,type Profile,type Question } from './curriculum';
import type { CognitiveDeck } from './cognitive';

const rng=(seed:number)=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
const profile:Profile={name:'',known:starterKana,focus:'patrol',numbers:{2:2,5:2},read:{あ:2},trace:{},brain:{'maze:1':2}};
const voice:CognitiveDeck={v:1,compose:1,mora:2,voice:true};
const auto:BoardSpatialLevels={bridge:2,camera:2,turntable:1,cargo:2,share:3,gridMap:2};

function trip(roll:1|6,branch:Branch,stop?:BoardSlotId) {
  let board=newBoard(3);
  for(let i=0;i<200;i++) {
    if(board.phase==='complete') return board;
    const slot=currentBoardChallenge(board)?.slotId;
    if(slot && slot===stop) return board;
    switch(board.phase) {
      case 'idle': board=expeditionReducer(board,{type:'roll',value:roll});break;
      case 'moving': board=expeditionReducer(board,{type:'step',turn:board.turn,pos:board.pos});break;
      case 'branch': board=expeditionReducer(board,{type:'choose',branch});break;
      case 'question': board=expeditionReducer(board,{type:'solve',index:board.solved,slotId:slot});break;
    }
  }
  throw new Error('Unexpected incomplete Board v3 trip');
}

// A one-tap delivery and picture practice count as ordinary choices, too.
// Ordering different parcels is not repeated identical number loading.
const action=(q:Question)=>{
  switch(q.kind) {
    case 'story': case 'gridMap': case 'compose': case 'mora': case 'read': case 'pattern':
    case 'complement': case 'compare': case 'order': case 'odd': return 'choice';
    case 'word': case 'load': return 'sequence';
    case 'trace': case 'dots': return 'draw';
    case 'bridge': case 'tangram': return 'build';
    default:return q.kind;
  }
};

describe('おはなし はいたつえき・Board v3',()=>{
  it('v8.2の継続中デッキは新テーマ導入前と同じ（公開版の120組）',()=>{
    const digest=createHash('sha256');
    for(let line=0;line<5;line++) for(let seed=0;seed<24;seed++) {
      const input:Profile=seed%3!==1 ? profile : {...profile,
        progressSettings:{preset:'auto',perTheme:{numbers:3,letters:2,bridge:4,camera:3,shape:2,turntable:3,cargo:4,share:2,gridMap:3}}};
      digest.update(JSON.stringify(createBoardV3Deck(input,seed%7,rng(seed^0x13579),line,{...voice,voice:seed%2===0},4,auto)));
    }
    // Captured from public main 539da2a before adding Story. Re-pinned after v11.2:
    // only cargo choices and the engine-independent dots/tangram pick differ.
    expect(digest.digest('hex')).toBe('a761c116a690987b80e52da11aca47647cf6e2bd4762889b2e430c3337b019b0');
  });

  it.each([4,5] as const)('マーカー%s のマップ保留中におはなし設定を変えても、同じ問題を一度だけ確定',marker=>{
    const save=newSave(), board=trip(6,'reward','rescue');
    const run={...makeSugorokuRun(save,()=>.01,false,3,marker),board};
    const q=currentSugorokuQuestion(run);
    if(q?.kind!=='gridMap') throw new Error('Expected Grid Map');
    const solved=storeSugorokuGridMap(run,{id:q.id,choice:q.answer});
    const pending={index:board.solved,slotId:'rescue' as const,first:true,charge:2 as const};
    const updated=syncSugorokuProgress({...save,sugoroku:{...solved,pending},
      progressSettings:{preset:'auto',perTheme:{story:4}}});
    const restored=readSugorokuRun(JSON.parse(JSON.stringify(updated.sugoroku)))!;
    expect(restored).toMatchObject({spatialVersion:marker,pending});
    expect(currentSugorokuQuestion(restored)).toEqual(q);
    expect(restored.nextProgressSettings?.perTheme?.story).toBe(marker===4 ? undefined : 4);
    const advanced=commitSugorokuAnswer({...updated,sugoroku:restored});
    expect(advanced.gridMapProgress?.[q.level]).toMatchObject({completed:1,independent:1});
    expect(advanced.storyProgress).toBeUndefined();
    expect(commitSugorokuAnswer(advanced)).toBe(advanced);
  });

  it('追加は既存の可変枠に最大1問。両分岐・全寄り道の組合せで10〜13問と操作交互を守る',()=>{
    const short=trip(6,'reward').completedSlots, long=trip(1,'reward').completedSlots;
    expect(short).toHaveLength(10);
    expect(long).toHaveLength(13);
    expect(trip(6,'thrill').completedSlots).toEqual(short);
    expect(trip(1,'thrill').completedSlots).toEqual(long);
    const routes=Array.from({length:8},(_,mask)=>long.filter(id=>{
      const i=BOARD_V3_DETOURS.findIndex(d=>d.id===id);
      return i<0 || (mask & (1<<i))!==0;
    }));
    expect(routes[0]).toEqual(short);
    const locations=new Set<string>(),retained=new Set<string>();
    for(let line=0;line<5;line++) for(let seed=0;seed<20;seed++) {
      const levels={...auto,story:([1,2,3,4] as const)[seed%4]};
      const make=(v:4|5,sound=true)=>
        createBoardV3Deck(profile,seed%7,rng(seed+line*20),line,{...voice,voice:sound},v,levels);
      const before=make(4),after=make(5),quiet=make(5,false);
      const changed=BOARD_SLOT_IDS.filter(slot=>after[slot].kind==='story');
      expect(changed.length).toBeLessThanOrEqual(1);
      for(const id of BOARD_SLOT_IDS) {
        if(changed.includes(id)) {
          locations.add(id);
          expect(short).toContain(id);
          const q=after[id];
          if(q.kind!=='story') throw new Error('Expected story');
          expect(q.level).toBe(seed%4+1);
          expect(q.panels.length).toBeGreaterThan(0);
          expect(q.lines.length).toBeGreaterThan(0);
          expect(['dots','compose','shape','compare','order','odd']).toContain(before[id].kind);
        } else {
          retained.add(after[id].kind);
          expect(after[id]).toEqual(before[id]);
        }
        if(id!=='switch') expect(quiet[id]).toEqual(after[id]);
      }
      for(const kind of ['maze','bridge','camera','turntable','cargo'])
        expect(short.filter(slot=>after[slot].kind===kind)).toHaveLength(1);
      for(const path of routes) for(const deck of [after,quiet]) {
        const actions=path.map(slot=>action(deck[slot]));
        expect(actions.every((a,i)=>i===0||a!==actions[i-1])).toBe(true);
      }
    }
    expect(locations).toEqual(new Set(['rescue','outfit']));
    for(const kind of ['dots','share','gridMap','trace']) expect(retained.has(kind)).toBe(true);
  },30000);

  it.each([1,2,3,4] as const)('Lv%s の上書きはおはなしだけ。自動値も全5景の再開時に維持',level=>{
    for(const [seed,slot] of [[.05,'rescue'],[.71,'outfit']] as const) {
      const fresh=makeSugorokuRun(newSave(),()=>seed,false,3,5);
      expect(fresh.spatialVersion).toBe(5);
      const index=BOARD_SLOT_IDS.indexOf(slot);
      expect(questionsForSugoroku(fresh)[index]).toMatchObject({kind:'story',level:1});
      const run={...fresh,board:trip(6,'thrill',slot),spatialAuto:{...fresh.spatialAuto,story:3 as const}};
      const manual={...run,profile:{...run.profile,progressSettings:{preset:'auto' as const,perTheme:{story:level}}}};
      const automatic=questionsForSugoroku(run),custom=questionsForSugoroku(manual);
      expect(automatic[index]).toMatchObject({kind:'story',level:3});
      expect(custom[index]).toMatchObject({kind:'story',level});
      expect(custom.filter((_,i)=>i!==index)).toEqual(automatic.filter((_,i)=>i!==index));
      for(let theme=0;theme<5;theme++) {
        for(const original of [run,manual]) {
          const restored=readSugorokuRun(JSON.parse(JSON.stringify({...original,theme})))!;
          expect(restored).toMatchObject({theme,spatialVersion:5,spatialAuto:{story:3}});
          expect(currentSugorokuQuestion(restored)).toEqual(questionsForSugoroku(original)[index]);
        }
      }
    }
  });
});
