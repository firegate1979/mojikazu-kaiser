// @vitest-environment jsdom
import { act, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sound } from '../audio/sound';
import { newSave } from '../game/save';
import { boardReducer, newBoard, type BoardState, type DiceFace } from '../game/sugoroku';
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
vi.mock('../three/railScenes',()=>({railScenes:[{title:'まち'}]}));
vi.mock('./RailDiorama',()=>({RailDiorama:({diceMarks=[]}:{diceMarks?:{pos:number;reached:boolean}[]})=>
  <div>{diceMarks.map(m=><i key={m.pos} data-mark={m.pos} data-there={m.reached || undefined}/>)}</div>}));

const body=document.createElement('main');
let root:ReturnType<typeof createRoot>;
const save=newSave();
const idle=()=>{};
function Play({start,voice=false,reduced=false,effectsOnly=false}:{start:BoardState;voice?:boolean;reduced?:boolean;effectsOnly?:boolean}) {
  const [board,setBoard]=useState(start);
  return <SugorokuBoard state={board} theme={0} save={{...save,sound:voice||effectsOnly,voice}} reduced={reduced}
    dispatch={action=>setBoard(previous=>boardReducer(previous,action))} onTheme={idle} onFinish={idle}/>;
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
