import { createHash } from 'node:crypto';
import { describe,expect,it } from 'vitest';
import { currentSugorokuQuestion,makeSugorokuRun,newSave,questionsForSugoroku,readSugorokuRun,storeSugorokuShare } from '../game/save';
import { BOARD_SLOT_IDS,currentBoardChallenge,newBoard,type BoardSlotId,type Branch,type ExpeditionBoard } from '../game/sugoroku';
import { expeditionReducer } from '../game/sugoroku-v3';
import { createBoardV3Deck,starterKana,type BoardSpatialLevels,type Profile } from './curriculum';
import type { CognitiveDeck } from './cognitive';
import { editShareProgress,newShareProgress } from './share';

const rng=(seed:number)=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
const profile:Profile={name:'',known:starterKana,focus:'patrol',numbers:{2:2,5:2},read:{あ:2},trace:{},brain:{'maze:1':2}};
const voice:CognitiveDeck={v:1,compose:1,mora:2,voice:true};
const auto:BoardSpatialLevels={bridge:2,camera:2,turntable:1,cargo:2};
const mandatory=['maze','bridge','camera','turntable','cargo'] as const;
const at=(slots:readonly BoardSlotId[],slot:BoardSlotId)=>slots.includes(slot);

function trip(roll:1|6,branch:Branch,stop?:BoardSlotId):ExpeditionBoard {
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
  throw new Error('Stopped before the end of the trip');
}

describe('v8.1盤の「おなじ・わける」',()=>{
  it('公開v8.0の空間マーカー2は変更しない（実コミットの120組を比較）',()=>{
    const digest=createHash('sha256');
    for(let line=0;line<5;line++) for(let seed=0;seed<24;seed++) {
      const input:Profile=seed%3!==1 ? profile : {...profile,
        progressSettings:{preset:'auto',perTheme:{numbers:3,letters:2,bridge:4,camera:3,shape:2,turntable:3,cargo:4}}};
      digest.update(JSON.stringify(createBoardV3Deck(input,seed%7,rng(seed^0x13579),line,{...voice,voice:seed%2===0},2,auto)));
    }
    // Captured from public main at 9778d0a before adding Share. Re-pinned after v11.2:
    // only cargo choices and the engine-independent dots/tangram pick differ.
    expect(digest.digest('hex')).toBe('f3234cc176ef3ba3f624710d5e01d259f4217ff93bd6252348960ae70e26f70b');
  });

  it('新しい盤だけに0〜1問。全5景と両ルートで迷路＋空間4問を守り、全6は10問・全1は13問',()=>{
    const routes=(['reward','thrill'] as const).flatMap(branch=>[trip(6,branch),trip(1,branch)]);
    expect(routes.map(route=>route.solved)).toEqual([10,13,10,13]);
    const shareSlots=new Set<BoardSlotId>(), preserved=new Set<string>();
    for(let line=0;line<5;line++) for(let seed=0;seed<24;seed++) {
      const make=(version:2|3,withVoice=true)=>
        createBoardV3Deck(profile,seed%7,rng(seed^0x257fe),line,{...voice,voice:withVoice},version,auto);
      const before=make(2),after=make(3),quiet=make(3,false);
      const change=BOARD_SLOT_IDS.filter(slot=>after[slot].kind==='share');
      expect(change.length).toBeLessThanOrEqual(1);
      expect(Object.keys(after)).toEqual(Object.keys(before));
      if(change.length) {
        shareSlots.add(change[0]);
        expect(after[change[0]]).toMatchObject({kind:'share',level:1});
        expect(after[change[0]].prompt).toBeTruthy();
      } else {
        for(const slot of ['power','rescue','outfit'] as const) preserved.add(after[slot].kind);
      }
      for(const slot of BOARD_SLOT_IDS) {
        if(!at(change,slot)) expect(after[slot]).toEqual(before[slot]);
        if(slot!=='switch') expect(quiet[slot]).toEqual(after[slot]);
      }
      expect(quiet.switch).toMatchObject({kind:'read',support:true});
      for(const route of routes) {
        if(change.length) expect(at(route.completedSlots,change[0])).toBe(true);
        for(const kind of mandatory) expect(route.completedSlots.filter(slot=>after[slot].kind===kind)).toHaveLength(1);
      }
    }
    expect(shareSlots).toEqual(new Set(['power','outfit']));
    expect(preserved.has('dots')).toBe(true);
    expect(preserved.has('trace') || preserved.has('tangram')).toBe(true);
    expect(['compose','shape','compare','order','odd'].some(kind=>preserved.has(kind))).toBe(true);
  });

  it.each([1,2,3,4] as const)('手動Lv%sはShareだけに影響し、保護者設定がなければ保存自動Lvが出る',level=>{
    const base=makeSugorokuRun(newSave(),()=>.03,false,3,3);
    const set={...base,spatialAuto:{...base.spatialAuto,share:2 as const}};
    const manual={...set,profile:{...set.profile,progressSettings:{preset:'auto' as const,perTheme:{share:level}}}};
    const automatic=questionsForSugoroku(set),custom=questionsForSugoroku(manual);
    const share=BOARD_SLOT_IDS.indexOf('power');
    expect(automatic[share]).toMatchObject({kind:'share',level:2});
    expect(custom[share]).toMatchObject({kind:'share',level});
    expect(custom.filter((_,i)=>i!==share)).toEqual(automatic.filter((_,i)=>i!==share));
  });

  it('実際のセーブを全5景で再読込しても現在のShare、選択肢と未消費の解答が同じ',()=>{
    const fresh=makeSugorokuRun(newSave(),()=>.03,false,3,3);
    expect(fresh.spatialVersion).toBe(3);
    const deck=questionsForSugoroku(fresh);
    const slot='power' as const, selected=deck[BOARD_SLOT_IDS.indexOf(slot)];
    if(selected.kind!=='share' || selected.level!==1) throw new Error('Fixture needs a first-level Share question');
    const solved=Array.from({length:selected.passengers}).reduce((state:ReturnType<typeof newShareProgress>,_,i)=>
      editShareProgress(selected,state,{type:'pair',passenger:i,seat:selected.seats-i-1}),newShareProgress(selected));
    for(let theme=0;theme<5;theme++) {
      const board=trip(6,'thrill',slot), pending={index:board.solved,slotId:slot,first:true,charge:4 as const};
      const run=storeSugorokuShare({...fresh,theme,board},{id:selected.id,state:solved});
      const load=(v:unknown)=>readSugorokuRun(JSON.parse(JSON.stringify(v)))!;
      const reopened=load({...run,pending});
      expect(reopened).toMatchObject({theme,spatialVersion:3,pending,shareInput:{id:selected.id,state:solved}});
      expect(load({...run,pending, shareInput:undefined}).pending).toBeUndefined();
      expect(currentSugorokuQuestion(reopened)).toEqual(selected);
      expect(questionsForSugoroku(reopened)).toEqual(deck);
    }
  });
});
