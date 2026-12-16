// @vitest-environment jsdom
import { act, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sound } from '../audio/sound';
import { newSave } from '../game/save';
import { boardReducer, newBoard, newEventBoard, currentBoardChallenge, type BoardState, type DiceFace } from '../game/sugoroku';
import { SugorokuBoard } from './SugorokuBoard';

vi.mock('../audio/sound',()=>({sound:{
  stopVoice:vi.fn(), effect:vi.fn(), diceLanding:vi.fn(), diceResult:vi.fn(), diceCount:vi.fn(),
}}));
const gl = vi.hoisted(() => ({ live:false }));
vi.mock('../three/RailStage3D',async()=>({
  RailBattle:(await import('react')).createContext(null),
  RailStage3D:({state,landed,onMode}:{state:BoardState;landed:boolean;onMode:(x:'3d')=>void})=>{
    useEffect(()=>{ if (gl.live) onMode('3d'); },[]);
    return gl.live ? <><canvas data-rail-at={state.pos}/><svg>
      {landed && <g data-step-pos={state.pos+1} data-step-reached="" visibility="hidden"/>}
    </svg></> : null;
  },
  railFlags:{reward:{text:'◆',caption:'ごほうび'},thrill:{text:'⬟',caption:'どきどき'}},
}));
vi.mock('../three/railScenes',()=>({railSceneFor:()=>({title:'まち'})}));
vi.mock('./RailDiorama',()=>({RailDiorama:({diceMarks=[]}:{diceMarks?:{pos:number;reached:boolean}[]})=>
  <div>{diceMarks.map(m=><i key={m.pos} data-mark={m.pos} data-there={m.reached || undefined}/>)}</div>}));

const body=document.createElement('main');
let root:ReturnType<typeof createRoot>;
const save=newSave();
const idle=()=>{};
function Play({start,voice=false,reduced=false,effectsOnly=false}:{start:BoardState;voice?:boolean;reduced?:boolean;effectsOnly?:boolean}) {
  const [board,setBoard]=useState(start);
  return <SugorokuBoard state={board} worldId="city" save={{...save,sound:voice||effectsOnly,voice}} reduced={reduced}
    dispatch={action=>setBoard(previous=>boardReducer(previous,action))} onFinish={idle}/>;
}
const show=(start=newBoard(),voice=false,reduced=false,effectsOnly=false)=>act(()=>root.render(<Play {...{start,voice,reduced,effectsOnly}}/>));
const tick=(duration:number)=>act(()=>{vi.advanceTimersByTime(duration)});
const find=(selector:string)=>body.querySelector<HTMLElement>(selector)!;
const many=(selector:string)=>Array.from(body.querySelectorAll<HTMLElement>(selector));
const data=()=>find('.sg-board').dataset;
const roll=(face:DiceFace,limit=6)=>{
  const random=vi.spyOn(Math,'random').mockReturnValue((face-.5)/limit);
  act(()=>{
    const button=find('.sg-die');
    button.click();
    button.click();
  });
  expect(random).toHaveBeenCalledTimes(1);
  random.mockRestore();
};

beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  document.body.append(body);
  root=createRoot(body);
});
afterEach(()=>{
  act(()=>root.unmount());
  body.remove();
  gl.live=false;
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([1,2,3,4,5,6] as const)('%iの面全体 → まとまり → 数字の順。振るまでは待ち続ける',face=>{
  show();
  tick(120000);
  expect(data().phase).toBe('idle');
  roll(face);
  expect(many('.sg-dice-face').map(el=>el.dataset.value)).toEqual(['1','2','3','4','5','6']);
  expect(find('.sg-dice').dataset.read).toBe('rolling');
  tick(760);
  expect(find('.sg-dice').dataset.read).toBe('spots');
  expect(find('.sg-dice-face[data-top]').dataset.value).toBe(String(face));
  const top='.sg-dice-face[data-top] .sg-dice-pip';
  expect(many(top)).toHaveLength(face);
  expect(many(top+'[data-lit]')).toHaveLength(0);
  expect(many('[data-mark],.sg-dice-roll')).toHaveLength(0);
  tick(210);
  const first=[0,1,2,3,2,4,3][face];
  expect(many(top+'[data-lit]')).toHaveLength(first);
  expect(many('.sg-dice-roll')).toHaveLength(0);
  if(face>3) {
    tick(225);
    expect(many(top+'[data-past]')).toHaveLength(first);
    expect(many(top+'[data-lit]')).toHaveLength(face-first);
    expect(many('.sg-dice-roll')).toHaveLength(0);
  }
  expect(sound.diceResult).not.toHaveBeenCalled();
  tick(225);
  expect(find('.sg-dice-roll').textContent).toBe(face+' が でた');
  expect(many('[data-mark]')).toHaveLength(face);
  expect(many('.sg-dice-dock [data-active]')).toHaveLength(face);
  expect(many('.sg-dice-dock i')).toHaveLength(6);
  expect(sound.diceResult).toHaveBeenCalledExactlyOnceWith(face);
  expect(sound.diceLanding).not.toHaveBeenCalled();
});

it('出目6の全部を数える。各着地で現在の点、位置、ゲージと声が一致し、ライブの結果文は変えない',()=>{
  show();
  roll(6);
  [760,210,225,225].forEach(tick);
  expect(many('[role=status]')).toHaveLength(1);
  const live=find('[role=status]');
  tick(660);
  for(let n=1;n<=6;n++) {
    expect(many('.sg-dice-ticks [data-lit]')).toHaveLength(n-1);
    tick(420);
    expect(find('[role=status]')).toBe(live);
    expect(live.textContent).toBe('6 が でた');
    expect(many('[data-there]').map(el=>el.dataset.mark)).toEqual([String(n)]);
    expect(find('.sg-dice-dock').dataset.counted).toBe(String(n));
    expect(many('.sg-dice-ticks [data-lit]')).toHaveLength(n);
    expect(many('.sg-dice-face[data-top] [data-lit]')).toHaveLength(n);
    expect(sound.diceCount).toHaveBeenLastCalledWith(n);
    tick(250);
  }
  expect(data()).toMatchObject({pos:'6',phase:'question',questionKind:'ordinary'});
  expect(sound.diceCount).toHaveBeenCalledTimes(6);
  expect(sound.diceResult).toHaveBeenCalledTimes(1);
});

it('声あり・低モーションでも結果文と最初の着地を重ねず、もやの物理面に4〜6を使わない',()=>{
  show({...newBoard(2),v:2,pos:18,turn:3,middleDone:true,mistNext:true,branch:'reward',solved:3},true,true);
  expect(find('.sg-controls strong').textContent).toBe('もや（1〜3）');
  roll(3,3);
  expect(many('.sg-dice-face').map(el=>el.dataset.value)).toEqual(['1','2','3','3','2','1']);
  expect(find('.sg-dice').dataset).toMatchObject({mist:'true',reduced:'true'});
  [55,110,120].forEach(tick);
  expect(sound.diceResult).toHaveBeenCalledExactlyOnceWith(3);
  tick(1539);
  expect(find('.sg-dice').dataset.read).toBe('number');
  tick(1);
  tick(71);
  expect(sound.diceCount).not.toHaveBeenCalled();
  tick(1);
  expect(sound.diceCount).toHaveBeenCalledExactlyOnceWith(1);
  tick(439);
  expect(data().pos).toBe('18');
  tick(1);
  expect(data().pos).toBe('19');
  tick(72);
  expect(sound.diceCount).toHaveBeenLastCalledWith(2);
});

it('終点の途中から再開。記録メタデータなしでも済んだ2個は再生せず37まで進む',()=>{
  show({...newBoard(2),v:2,turn:10,mistNext:false,middleDone:true,
    pos:33,branch:'reward',remaining:4,roll:6,phase:'moving',solved:9});
  expect(find('.sg-dice-dock').dataset.counted).toBe('2');
  expect(find('.sg-meter').textContent).not.toContain('ゴール');
  for(let n=3;n<=6;n++) {
    tick(420);
    expect(find('[data-there]').dataset.mark).toBe(String(31+n));
    tick(250);
  }
  expect(sound.diceResult).not.toHaveBeenCalled();
  expect(vi.mocked(sound.diceCount).mock.calls).toEqual([[3],[4],[5],[6]]);
  expect(data()).toMatchObject({pos:'37',phase:'question',questionKind:'final'});
  expect(find('.sg-meter').textContent).toContain('ゴール');
});

it('声はオフ・効果音はオンなら、着地ごとに一度だけ効果音を鳴らす',()=>{
  show(newBoard(2),false,true,true);
  roll(2);
  [55,110,120,330,72,185,72,185].forEach(tick);
  expect(data().pos).toBe('2');
  expect(sound.diceCount).not.toHaveBeenCalled();
  expect(vi.mocked(sound.effect).mock.calls.filter(([id])=>id==='railTick')).toHaveLength(2);
});


it('低フレームでも3D車両と到着リングが同じ地点を示してから、1回だけ数える',()=>{
  gl.live=true;
  vi.spyOn(document,'hidden','get').mockReturnValue(false);
  show();
  roll(2);
  [760,210,225,660,420].forEach(tick);
  expect(data().diceLanded).toBe('true');
  tick(320);
  expect(data().pos).toBe('0');
  expect(sound.diceCount).not.toHaveBeenCalled();
  find('canvas').dataset.railAt='1.000';
  tick(48);
  expect(sound.diceCount).not.toHaveBeenCalled();
  find('[data-step-pos="1"]').setAttribute('visibility','visible');
  tick(50);
  expect(sound.diceCount).toHaveBeenCalledExactlyOnceWith(1);
  tick(250);
  expect(data().pos).toBe('1');
  expect(sound.diceCount).toHaveBeenCalledTimes(1);
});


it('可視の3Dが着地を描けない時は、同じ歩数のSVGへ退避してから進む',()=>{
  gl.live=true;
  vi.spyOn(document,'hidden','get').mockReturnValue(false);
  show();
  roll(2);
  [760,210,225,660,420].forEach(tick);
  tick(2190);
  expect(data().pos).toBe('0');
  expect(sound.diceCount).not.toHaveBeenCalled();
  tick(64);
  expect(find('[data-rail-stage]').dataset.railStage).toBe('fallback');
  expect(find('[data-there]').dataset.mark).toBe('1');
  expect(sound.diceCount).toHaveBeenCalledExactlyOnceWith(1);
  tick(250);
  expect(data().pos).toBe('1');
  expect(sound.diceCount).toHaveBeenCalledTimes(1);
});

function departure() {
  return boardReducer(newEventBoard(),{type:'solve',index:0,slotId:'departure'});
}

// Reach the fixture through the actual game rules. Never fabricate a gate,
// watermark, roll history or an already-consumed tile.
function atTile(...values:DiceFace[]) {
  let board=departure();
  for(const value of values) {
    board=boardReducer(board,{type:'roll',value});
    for(let n=0;n<12 && board.v===3;n++) {
      const {phase,turn,pos,events}=board;
      if(phase==='moving') board=boardReducer(board,{type:'step',turn,pos,segment:events?.segment});
      else if(phase==='branch') board=boardReducer(board,{type:'choose',branch:'thrill'});
      else if(phase==='question') board=boardReducer(board,{type:'solve',slotId:currentBoardChallenge(board)!.slotId,index:board.solved});
      else break;
    }
  }
  return board;
}

it.each([false,true])('v3: 6の点と声をすべて残し、再抽選なしの最短予算を守る（早送り %s）',fast=>{
  show(departure(),true);
  const start=performance.now();
  roll(6);
  const speed=find('.sg-hasten') as HTMLButtonElement;
  expect(speed.disabled).toBe(true);
  tick(120);
  if(fast) {
    act(()=>{speed.click();speed.click();});
    expect(data().speed).toBe('fast');
    expect(speed.disabled).toBe(true);
  }
  tick((fast?200:320)-120);
  expect(find('.sg-dice').dataset.read).toBe('spots');
  for(const [ms,phase] of [[fast?145:160,'first'],[fast?150:170,'second'],[fast?150:170,'number']] as const) {
    tick(ms-1);
    expect(find('.sg-dice').dataset.read).not.toBe(phase);
    tick(1);
    expect(find('.sg-dice').dataset.read).toBe(phase);
  }
  expect(sound.diceResult).toHaveBeenCalledExactlyOnceWith(6,true);
  tick(fast?200:250);
  for(let n=1;n<=6;n++) {
    tick(fast ? n===1?210:230 : 250);
    expect(find('.sg-dice-dock').dataset.counted).toBe(String(n));
    expect(sound.diceCount).toHaveBeenCalledTimes(n);
    expect(sound.diceCount).toHaveBeenLastCalledWith(n,true);
    tick(n===6 ? fast?310:330 : 80);
  }
  expect(performance.now()-start).toBe(fast?2915:3300);
  expect(data()).toMatchObject({pos:'6',phase:'question',challengeGate:'power',high:'6'});
  expect(find('.sg-hasten')).toBeNull();
});

it('v3: 非表示の時間は足さない。途中で早めても同じ点・同じ移動を続ける',()=>{
  const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(false);
  const hide=(value:boolean)=>act(()=>{
    hidden.mockReturnValue(value);
    document.dispatchEvent(new Event('visibilitychange'));
  });
  show(departure(),true);
  roll(2);
  tick(320);
  tick(80); hide(true); tick(60000);
  expect(data().railSleep).toBe('');
  expect(find('.sg-dice').dataset.read).toBe('spots');
  hide(false); tick(79);
  expect(data().railSleep).toBeUndefined();
  expect(find('.sg-dice').dataset.read).toBe('spots');
  tick(1); tick(170); tick(250); tick(105);
  hide(true); tick(60000); hide(false);
  act(()=>find('.sg-hasten').click());
  tick(104);
  expect(sound.diceCount).not.toHaveBeenCalled();
  tick(1); tick(80); tick(230); tick(310);
  expect(sound.diceCount).toHaveBeenCalledTimes(2);
  expect(data()).toMatchObject({pos:'2',phase:'question',challengeGate:'power'});
});

it('v3: 端末のデコードが長くても次の数唱と発問は末尾を待つ',()=>{
  vi.mocked(sound.diceResult).mockReturnValueOnce(550);
  vi.mocked(sound.diceCount).mockReturnValueOnce(425).mockReturnValueOnce(480);
  show(departure(),true);
  roll(2);
  [320,160,170,320,250].forEach(tick);
  expect(sound.diceCount).toHaveBeenCalledTimes(1);
  tick(195); tick(249);
  expect(sound.diceCount).toHaveBeenCalledTimes(1);
  tick(1); tick(499);
  expect(data().phase).toBe('moving');
  tick(1);
  expect(data().phase).toBe('question');
});

it('v3: バナナは見た目も後退。12の最高到達地点を保ち、余分な数唱なし',()=>{
  show(atTile(6,6),true);
  expect(data()).toMatchObject({pos:'12',phase:'event',eventAt:'12'});
  tick(240);
  expect(data()).toMatchObject({segment:'forced',direction:'-1'});
  expect(find('.sg-hasten,.sg-die')).toBeNull();
  tick(150);
  expect(find('[data-there]').dataset.mark).toBe('11');
  expect(find('.sg-meter').textContent).toContain('11 / 38');
  tick(1);
  expect(data()).toMatchObject({phase:'idle',pos:'11',high:'12',eventBits:'4'});
  expect(sound.diceCount).not.toHaveBeenCalled();
});

it('v3: 虹を連打しても追加の一投だけ。ミニさいころの12着でバナナを起動しない',()=>{
  show(atTile(6,4),true);
  expect(data().phase).toBe('lucky');
  tick(60000);
  const random=vi.spyOn(Math,'random').mockReturnValue(.5);
  const mini=find('[data-lucky=roll]'),star=find('[data-lucky=star]');
  act(()=>{mini.click();star.click();mini.click();});
  expect(random).toHaveBeenCalledTimes(1);
  expect(data()).toMatchObject({segment:'bonus',smallDie:'bonus',diceLimit:'3'});
  expect(find('.sg-dice').dataset.face).toBe('2');
  expect(many('.sg-dice-face').map(el=>el.dataset.value)).toEqual(['1','2','3','3','2','1']);
  [320,160,170,250,250,80,250,330].forEach(tick);
  expect(data()).toMatchObject({phase:'idle',pos:'12',eventBits:'2',diceLimit:'6'});
  expect(sound.diceCount).toHaveBeenCalledTimes(2);
});

it('v3: 早送りの指は新しい単独タップのみ。移動・中止・複数の指・合成クリックは棄却',()=>{
  show(departure(),true);
  roll(5);
  const speed=find('.sg-hasten');
  const pointer=(type:string,x=10,id=1)=>act(()=>{
    const e=new MouseEvent(type,{bubbles:true,clientX:x,detail:1});
    Object.defineProperties(e,{isPrimary:{value:id===1},pointerId:{value:id}});
    speed.dispatchEvent(e);
  });
  act(()=>speed.click());
  tick(121);
  pointer('pointerdown'); pointer('pointermove',40); pointer('pointerup');
  pointer('pointerdown'); pointer('pointercancel'); pointer('pointerup');
  pointer('pointerdown'); pointer('pointerdown',10,2); pointer('pointerup');
  pointer('click');
  expect(data().speed).toBe('normal');
  pointer('pointerdown'); pointer('pointerup'); pointer('click');
  expect(data().speed).toBe('fast');
  expect(find('.sg-dice').dataset.face).toBe('5');
  expect(data()).toMatchObject({phase:'moving',pos:'0'});
});

it('v3: 長い数唱の途中で短縮しても次の発声までの余白を削らない',()=>{
  vi.mocked(sound.diceResult).mockReturnValueOnce(540);
  vi.mocked(sound.diceCount).mockReturnValueOnce(424);
  show(departure(),true);
  roll(2);
  [320,160,170,150].forEach(tick);
  act(()=>find('.sg-hasten').click());
  tick(160); tick(249);
  expect(sound.diceCount).not.toHaveBeenCalled();
  tick(1);
  expect(sound.diceCount).toHaveBeenCalledTimes(1);
  tick(214); tick(229);
  expect(sound.diceCount).toHaveBeenCalledTimes(1);
  tick(1);
  expect(sound.diceCount).toHaveBeenCalledTimes(2);
});
