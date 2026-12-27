import { createHash } from 'node:crypto';
import { describe,expect,it } from 'vitest';
import { currentSugorokuQuestion,makeSugorokuRun,newSave,questionsForSugoroku,readSugorokuRun } from '../game/save';
import { BOARD_SLOT_IDS,BOARD_V3_DETOURS,currentBoardChallenge,newBoard,type BoardSlotId,type Branch } from '../game/sugoroku';
import { expeditionReducer } from '../game/sugoroku-v3';
import { createBoardV3Deck,starterKana,type BoardSpatialLevels,type Profile,type Question } from './curriculum';
import type { CognitiveDeck } from './cognitive';

const rng=(seed:number)=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
const profile:Profile={name:'',known:starterKana,focus:'patrol',numbers:{2:2,5:2},read:{あ:2},trace:{},brain:{'maze:1':2}};
const voice:CognitiveDeck={v:1,compose:1,mora:2,voice:true};
const auto:BoardSpatialLevels={bridge:2,camera:2,turntable:1,cargo:2,share:3};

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

// Treat even an arrow-card selection as a short choice, not a special
// exemption from alternation. Keep the existing distinct 3D operations.
const action=(q:Question)=>{
  switch(q.kind) {
    case 'gridMap': case 'compose': case 'mora': case 'read': case 'pattern':
    case 'complement': case 'compare': case 'order': case 'odd': return 'choice';
    case 'word': case 'load': return 'sequence';
    case 'trace': case 'dots': return 'draw';
    case 'bridge': case 'tangram': return 'build';
    default:return q.kind;
  }
};

describe('しれい マップえき・Board v3',()=>{
  it('v8.1の継続中デッキは新テーマ導入前と同じ（公開版の120組）',()=>{
    const digest=createHash('sha256');
    for(let line=0;line<5;line++) for(let seed=0;seed<24;seed++) {
      const input:Profile=seed%3!==1 ? profile : {...profile,
        progressSettings:{preset:'auto',perTheme:{numbers:3,letters:2,bridge:4,camera:3,shape:2,turntable:3,cargo:4,share:2}}};
      digest.update(JSON.stringify(createBoardV3Deck(input,seed%7,rng(seed^0x13579),line,{...voice,voice:seed%2===0},3,auto)));
    }
    // Captured from public main 44b6b14 before adding Grid Map. Re-pinned after v11.2:
    // only cargo choices and the engine-independent dots/tangram pick differ.
    expect(digest.digest('hex')).toBe('50a66baa9664aff6652cd24d54d34ae00c32b1cb41477f0d7925fac6000c40ff');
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
      const make=(v:3|4,sound=true)=>createBoardV3Deck(profile,seed%7,rng(seed+line*20),line,{...voice,voice:sound},v,auto);
      const before=make(3),after=make(4),quiet=make(4,false);
      const changed=BOARD_SLOT_IDS.filter(slot=>after[slot].kind==='gridMap');
      expect(changed.length).toBeLessThanOrEqual(1);
      for(const id of BOARD_SLOT_IDS) {
        if(changed.includes(id)) {
          locations.add(id);
          expect(short).toContain(id);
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
    for(const kind of ['dots','share','trace']) expect(retained.has(kind)).toBe(true);
  },30000);

  it.each([1,2,3,4] as const)('Lv%s の上書きはマップだけ。自動値も全5景の再開時に維持',level=>{
    for(const [seed,slot] of [[.01,'rescue'],[.09,'outfit']] as const) {
      const fresh=makeSugorokuRun(newSave(),()=>seed,false,3,4);
      expect(fresh.spatialVersion).toBe(4);
      const index=BOARD_SLOT_IDS.indexOf(slot);
      expect(questionsForSugoroku(fresh)[index]).toMatchObject({kind:'gridMap',level:1});
      const run={...fresh,board:trip(6,'thrill',slot),spatialAuto:{...fresh.spatialAuto,gridMap:3 as const}};
      const manual={...run,profile:{...run.profile,progressSettings:{preset:'auto' as const,perTheme:{gridMap:level}}}};
      const automatic=questionsForSugoroku(run),custom=questionsForSugoroku(manual);
      expect(automatic[index]).toMatchObject({kind:'gridMap',level:3});
      expect(custom[index]).toMatchObject({kind:'gridMap',level});
      expect(custom.filter((_,i)=>i!==index)).toEqual(automatic.filter((_,i)=>i!==index));
      for(let theme=0;theme<5;theme++) {
        for(const original of [run,manual]) {
          const restored=readSugorokuRun(JSON.parse(JSON.stringify({...original,theme})))!;
          expect(restored).toMatchObject({theme,spatialVersion:4,spatialAuto:{gridMap:3}});
          expect(currentSugorokuQuestion(restored)).toEqual(questionsForSugoroku(original)[index]);
        }
      }
    }
  });
});
