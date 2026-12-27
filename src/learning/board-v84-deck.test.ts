import { createHash } from 'node:crypto';
import { describe,expect,it } from 'vitest';
import { commitSugorokuAnswer,currentSugorokuQuestion,makeSugorokuRun,newSave,questionsForSugoroku,
  readSugorokuRun,storeSugorokuTier2,syncSugorokuProgress } from '../game/save';
import { BOARD_SLOT_IDS,BOARD_V3_DETOURS,currentBoardChallenge,newBoard,type BoardSlotId,type Branch } from '../game/sugoroku';
import { expeditionReducer } from '../game/sugoroku-v3';
import { createBoardV3Deck,starterKana,type BoardSpatialLevels,type Profile,type Question } from './curriculum';
import type { CognitiveDeck } from './cognitive';

const rng=(seed:number)=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
const profile:Profile={name:'',known:starterKana,focus:'patrol',numbers:{2:2,5:2},read:{あ:2},trace:{},brain:{'maze:1':2}};
const voice:CognitiveDeck={v:1,compose:1,mora:2,voice:true};
const auto:BoardSpatialLevels={bridge:2,camera:2,turntable:1,cargo:2,share:3,gridMap:2,story:4};
const at=(slot:BoardSlotId)=>BOARD_SLOT_IDS.indexOf(slot);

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

// The animations come after the child's choice, so they do not break a
// sequence of single taps. Group the new stations with all other choices.
const action=(q:Question)=>{
  switch(q.kind) {
    case 'balance': case 'fold': case 'story': case 'gridMap': case 'compose': case 'mora': case 'read':
    case 'pattern': case 'complement': case 'compare': case 'order': case 'odd': return 'choice';
    case 'word': case 'load': return 'sequence';
    case 'trace': case 'dots': return 'draw';
    case 'bridge': case 'tangram': return 'build';
    default:return q.kind;
  }
};

describe('シーソー・かさね／かがみ／おりがみと Board v3',()=>{
  it('公開v8.3の120組をそのまま再現する',()=>{
    const digest=createHash('sha256');
    for(let line=0;line<5;line++) for(let seed=0;seed<24;seed++) {
      const input:Profile=seed%3!==1 ? profile : {...profile,
        progressSettings:{preset:'auto',perTheme:{numbers:3,letters:2,bridge:4,camera:3,shape:2,turntable:3,cargo:4,share:2,gridMap:3,story:2}}};
      digest.update(JSON.stringify(createBoardV3Deck(input,seed%7,rng(seed^0x13579),line,{...voice,voice:seed%2===0},5,auto)));
    }
    // Captured from an unmodified archive of public main 64f979c. Re-pinned after v11.2:
    // only cargo choices and the engine-independent dots/tangram pick differ.
    expect(digest.digest('hex')).toBe('3521354d5024c42e208baef070e44b997dc4b3a48c159ed0c6995d4278fa0fb4');
  });

  it('過去の旅では新テーマの指定を無視し、再開時の出題も保つ',()=>{
    const base=newSave();
    const changed={...base,progressSettings:{preset:'auto' as const,perTheme:{balance:4 as const,fold:3 as const}}};
    for(const marker of [false,1,2,3,4,5] as const) {
      const start=makeSugorokuRun(base,()=>.47,true,3,marker);
      const original={...changed,sugoroku:start};
      expect(syncSugorokuProgress(original)).toBe(original);
      const saved=makeSugorokuRun(changed,()=>.47,true,3,marker);
      expect(saved.profile.progressSettings).toBeUndefined();
      const restored=readSugorokuRun(JSON.parse(JSON.stringify(saved)))!;
      expect(questionsForSugoroku(restored)).toEqual(questionsForSugoroku(start));
      expect(questionsForSugoroku(restored).every(q=>q.kind!=='balance' && q.kind!=='fold')).toBe(true);
    }
  });

  it('必須10問と追加3問の全経路で操作を交互にし、既存テーマの優先枠と一度ずつの出題を守る',()=>{
    const short=trip(6,'reward').completedSlots,long=trip(1,'reward').completedSlots;
    expect(short).toHaveLength(10);
    expect(long).toHaveLength(13);
    expect(trip(6,'thrill').completedSlots).toEqual(short);
    expect(trip(1,'thrill').completedSlots).toEqual(long);
    const routes=Array.from({length:8},(_,mask)=>long.filter(id=>{
      const i=BOARD_V3_DETOURS.findIndex(d=>d.id===id);
      return i<0 || (mask & (1<<i))!==0;
    }));
    expect(routes[0]).toEqual(short);
    const seen=new Set<string>();
    for(let line=0;line<5;line++) for(const draw of [.01,.03,.05,.47,.18,.492,.067,.39,.99,.71,.26,.81]) {
      const make=(v:5|6,sound=true)=>createBoardV3Deck(profile,2,rng(Math.floor(draw*2**32)),line,
        {...voice,voice:sound},v,{...auto,balance:4,fold:3});
      const before=make(5),after=make(6),quiet=make(6,false);
      for(const slot of BOARD_SLOT_IDS) {
        const q=after[slot];
        if(q.kind==='balance'||q.kind==='fold') {
          seen.add(q.kind+':'+slot);
          expect(q.level).toBe(q.kind==='balance'?4:3);
          expect(['rescue','outfit','detour-second']).toContain(slot);
          expect(['dots','compose','shape','compare','order','odd','pattern']).toContain(before[slot].kind);
        } else {
          seen.add(q.kind);
          expect(q).toEqual(before[slot]);
        }
        if(slot!=='switch') expect(quiet[slot]).toEqual(q);
      }
      for(const kind of ['balance','fold']) expect(long.filter(id=>after[id].kind===kind).length).toBeLessThanOrEqual(1);
      for(const kind of ['maze','bridge','camera','turntable','cargo'])
        expect(short.filter(id=>after[id].kind===kind)).toHaveLength(1);
      for(const path of routes) for(const deck of [after,quiet]) {
        const actions=path.map(slot=>action(deck[slot]));
        expect(actions.every((a,i)=>i===0||a!==actions[i-1])).toBe(true);
      }
    }
    for(const kind of ['balance','fold']) for(const slot of ['rescue','outfit','detour-second'])
      expect(seen.has(kind+':'+slot)).toBe(true);
    for(const kind of ['pattern','share','gridMap','story']) expect(seen.has(kind)).toBe(true);
  },30000);

  it.each([1,2,3,4] as const)('Lv%sを片側だけ指定。もう一方の自動値とその他の問題は全5景の復帰後も維持',level=>{
    for(const [draw,kind] of [[.47,'balance'],[.682,'fold']] as const) {
      const fresh=makeSugorokuRun(newSave(),()=>draw,false,3,6);
      expect(fresh.spatialVersion).toBe(6);
      expect(questionsForSugoroku(fresh)[at('rescue')]).toMatchObject({kind,level:1});
      const run={...fresh,board:trip(6,'reward','rescue'),spatialAuto:{...fresh.spatialAuto,balance:2 as const,fold:3 as const}};
      const manual={...run,profile:{...run.profile,progressSettings:{preset:'auto' as const,perTheme:{[kind]:level}}}};
      const standard=questionsForSugoroku(run),custom=questionsForSugoroku(manual);
      expect(standard[at('rescue')]).toMatchObject({kind,level:kind==='balance'?2:3});
      expect(custom[at('rescue')]).toMatchObject({kind,level});
      expect(custom[at('detour-second')]).toMatchObject(kind==='balance'?{kind:'fold',level:3}:{kind:'balance',level:2});
      expect(custom.filter((_,i)=>i!==at('rescue'))).toEqual(standard.filter((_,i)=>i!==at('rescue')));
      for(let theme=0;theme<5;theme++) {
        const restored=readSugorokuRun(JSON.parse(JSON.stringify({...manual,theme})))!;
        expect(restored).toMatchObject({theme,spatialVersion:6,spatialAuto:{balance:2,fold:3}});
        expect(currentSugorokuQuestion(restored)).toEqual(custom[at('rescue')]);
      }
    }
  });

  it('寄り道での保留中にレベルを変えても、元の問題を一度だけ記録してから次に反映',()=>{
    const base=newSave(),board=trip(1,'thrill','detour-second');
    const run={...makeSugorokuRun(base,()=>.47,false,3,6),board};
    const q=currentSugorokuQuestion(run);
    if(q?.kind!=='fold') throw new Error('Expected a Fold detour');
    const solved=storeSugorokuTier2(run,{id:q.id,choice:q.answer});
    const pending={index:board.solved,slotId:'detour-second' as const,first:true,charge:4 as const};
    const save=syncSugorokuProgress({...base,sugoroku:{...solved,pending},
      progressSettings:{preset:'auto',perTheme:{balance:4,fold:3}}});
    const restored=readSugorokuRun(JSON.parse(JSON.stringify(save.sugoroku)))!;
    expect(currentSugorokuQuestion(restored)).toEqual(q);
    expect(restored.pending).toMatchObject({slotId:'detour-second'});
    const next=commitSugorokuAnswer({...save,sugoroku:restored});
    expect(next.foldProgress?.[1]).toMatchObject({independent:1,completed:1,byMode:{overlap:{independent:1,supported:0}}});
    expect(next.balanceProgress).toBeUndefined();
    expect(next.sugoroku?.earned).toBe(2);
    expect(questionsForSugoroku(next.sugoroku!)[at('rescue')]).toMatchObject({kind:'balance',level:4});
    expect(commitSugorokuAnswer(next)).toBe(next);
  });
});
