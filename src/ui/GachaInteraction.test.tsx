// @vitest-environment jsdom
import { act, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sound } from '../audio/sound';
import { voiceIds } from '../audio/voice';
import { partCatalog } from '../game/parts';
import { Capsule } from './Capsule';
import { dialAngle, ratchet, rollStart, teeth, TURN } from './GachaInteraction';
import type { GachaStageProps } from '../three/GachaContracts';

vi.mock('../audio/sound',()=>({sound:{effect:vi.fn(),say:vi.fn(),layer:vi.fn()}}));
vi.mock('../three/GachaStage3D',()=>({
  GachaStage3D:({onMode}:GachaStageProps)=>{
    useLayoutEffect(()=>onMode('fallback'),[onMode]);
    return <canvas/>;
  },
}));

const body=document.createElement('main');
let root:ReturnType<typeof createRoot>;
const equip=vi.fn(), next=vi.fn();
const props={
  preview:<canvas/>, equip, next, stars:1, total:3,
  robot:{head:0,wing:0,weapon:0,shield:0,color:0,emblem:'あ'},
};
const show=(index=0,reduced=false,part='head:2')=>act(()=>{
  root.render(<Capsule {...props} reduced={reduced} index={index}
    drop={{...partCatalog.find(p=>p.key===part)!,kind:'standard',stars:1,isNew:true,upgraded:false}}/>);
});
const tick=(ms:number)=>act(()=>{vi.advanceTimersByTime(ms);});
const data=()=>body.querySelector<HTMLElement>('.capsule-screen')!.dataset;
const button=(name:string)=>body.querySelector<HTMLButtonElement>('.'+name)!;
const twice=(name:string)=>act(()=>{const el=button(name);el.click();el.click();});

beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  document.body.append(body);
  root=createRoot(body);
});
afterEach(()=>{
  act(()=>root.unmount());
  body.remove();
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('境界をまたいで右へ一周、中心のゆれと逆回しでは進まない',()=>{
  expect(dialAngle(2,-1,55)).toBeNull();
  expect(ratchet(.84,null,2)).toBe(.84);
  expect(ratchet(.84,Math.PI/3,0)).toBe(.84);
  expect(ratchet(.84,Math.PI,0)).toBe(.84);
  let progress=0;
  const angle=(i:number)=>dialAngle(Math.cos(i*Math.PI/6)*42,Math.sin(i*Math.PI/6)*42,50);
  for(let i=1;i<=14;i++){
    progress=ratchet(progress,angle(i-1),angle(i));
    expect(teeth(progress)).toBe(Math.min(i,12));
  }
  expect(progress).toBe(TURN);
  expect(rollStart(0)).toEqual({phase:'coin',rotation:0});
  expect(rollStart(2)).toEqual({phase:'dispense',rotation:TURN});
});

it('描画不可でも二つの操作。連打で再装着・二つ先の報酬へ進まない',()=>{
  show();
  expect(data().mode).toBe('fallback');
  expect(body.querySelector('canvas')).toBeNull();
  expect(body.querySelector('.gacha-flat')).toBeTruthy();
  tick(450);
  twice('capsule-knock');
  expect(data().phase).toBe('turning');
  tick(900);
  expect(data().phase).toBe('dispense');
  tick(850);
  expect(data().phase).toBe('unopened');
  twice('gacha-open');
  tick(550);
  expect(data().phase).toBe('reveal');
  expect(body.textContent).toContain('ホーン');
  expect(sound.say).toHaveBeenCalledTimes(1);
  twice('gacha-fit');
  expect(equip).toHaveBeenCalledTimes(1);
  expect(button('gacha-next').disabled).toBe(true);
  tick(850);
  expect(data().phase).toBe('equipped');
  twice('gacha-next');
  expect(next).toHaveBeenCalledTimes(1);
  show(1);
  expect(data().phase).toBe('dispense');
  expect(data().remaining).toBe('2');
  tick(850);
  twice('capsule-knock');
  tick(550);
  expect(data().phase).toBe('reveal');
  expect(sound.say).toHaveBeenCalledTimes(2);
  expect(vi.mocked(sound.effect).mock.calls.filter(([id])=>id==='gachaCoin')).toHaveLength(1);
});

it('補助は押下中に進まず、再開後も自動装備や自動送りはしない',()=>{
  show(0,true);
  tick(140);
  tick(3000);
  expect(data().nudge).toBe('true');
  act(()=>{button('gacha-handle').dispatchEvent(new Event('pointerdown',{bubbles:true}));});
  tick(10000);
  expect(data().phase).toBe('ready');
  expect(data().nudge).toBeUndefined();
  act(()=>{window.dispatchEvent(new Event('pointerup'));});
  tick(6799);
  expect(data().phase).toBe('ready');
  tick(1);
  tick(140);
  tick(140);
  expect(data().phase).toBe('unopened');
  tick(6800);
  tick(140);
  expect(data().phase).toBe('reveal');
  tick(30000);
  expect(next).not.toHaveBeenCalled();
  expect(equip).not.toHaveBeenCalled();
});

it('再開した二つ目では回転不要。装備中の同じパーツは再装着しない',()=>{
  show(1,true,'head:0');
  expect(data().phase).toBe('dispense');
  tick(140);
  twice('capsule-knock');
  tick(140);
  expect(button('gacha-fit').disabled).toBe(true);
  expect(sound.effect).not.toHaveBeenCalledWith('gachaCoin');
  expect(equip).not.toHaveBeenCalled();
  twice('gacha-next');
  expect(next).toHaveBeenCalledTimes(1);
});

it('手で一周した直後も、指を離すまで開封の補助は始まらない',()=>{
  show(0,true);
  tick(140);
  const knob=button('gacha-handle');
  knob.setPointerCapture=vi.fn();
  knob.getBoundingClientRect=()=>new DOMRect(0,0,100,100);
  const press=(kind:string, degrees:number)=>{
    const event = new MouseEvent(kind,{button:0,buttons:1,bubbles:true,
      clientX:50+41*Math.cos(degrees*Math.PI/180),clientY:50+41*Math.sin(degrees*Math.PI/180)});
    Object.defineProperties(event,{pointerId:{value:4},isPrimary:{value:true}});
    act(()=>{(kind==='pointerup'?window:knob).dispatchEvent(event);});
  };
  press('pointerdown',0);
  for (let d=30;d<=360;d+=30) press('pointermove',d);
  expect(data().phase).toBe('dispense');
  tick(140);
  tick(9000);
  expect(data().phase).toBe('unopened');
  press('pointerup',360);
  tick(3000);
  expect(data().nudge).toBe('true');
  tick(3800);
  expect(data().phase).toBe('opening');
});

function patrol(reduced:boolean) {
  const part=partCatalog.find(p=>p.key==='nose:5')!;
  const drop=Object.freeze({...part,kind:'standard' as const,stars:3 as const,isNew:false,upgraded:true});
  act(()=>root.render(<Capsule {...props} automatic total={1} reduced={reduced} index={0} drop={drop}/>));
}
it.each([false,true])('自動ガチャは無操作でも開封まで、重複の星・音声を一度だけ表示 (軽量: %s)',reduced=>{
  patrol(reduced);
  expect(data().phase).toBe('coin');
  const phases=['ready','turning','dispense','unopened','opening','reveal'];
  const times=reduced?[100,180,110,120,180,100]:[450,800,900,850,600,550];
  times.forEach((duration,index)=>{
    tick(duration);
    expect(data().phase).toBe(phases[index]);
  });
  expect(data().item).toBe('nose:5');
  expect(data().tier).toBe('rainbow');
  expect(data().evolved).toBe('true');
  expect(body.querySelectorAll('[data-cue=star]')).toHaveLength(3);
  expect(body.querySelector('[data-cue=up]')).toBeTruthy();
  expect(body.querySelector('.gacha-pocket')).toBeNull();
  expect(button('gacha-fit').getAttribute('aria-label')).toBe('そうび！');
  expect(button('gacha-next').getAttribute('aria-label')).toBe('つぎへ');
  expect(voiceIds(vi.mocked(sound.say).mock.calls[0][0])).toBeDefined();
  patrol(reduced);
  tick(30000);
  expect(sound.say).toHaveBeenCalledTimes(1);
  expect(equip).not.toHaveBeenCalled();
  expect(next).not.toHaveBeenCalled();
});
it('時短は表示だけ。保存できないときは成功扱いせず同じ操作を再試行できる',()=>{
  patrol(false);
  tick(450);
  twice('gacha-skip');
  tick(10000);
  expect(data().phase).toBe('reveal');
  expect(sound.say).toHaveBeenCalledTimes(1);
  expect(equip).not.toHaveBeenCalled();
  expect(next).not.toHaveBeenCalled();
  equip.mockReturnValueOnce(false);
  act(()=>button('gacha-fit').click());
  expect(data().phase).toBe('reveal');
  twice('gacha-fit');
  expect(equip).toHaveBeenCalledTimes(2);
  tick(850);
  expect(data().phase).toBe('equipped');
  next.mockReturnValueOnce(false);
  twice('gacha-next');
  twice('gacha-next');
  expect(next).toHaveBeenCalledTimes(2);
});
it('自動開封で指やタイマーを残さない',()=>{
  patrol(false);
  tick(450);
  act(()=>button('gacha-handle').dispatchEvent(new Event('pointerdown',{bubbles:true})));
  tick(9000);
  expect(data().phase).toBe('ready');
  act(()=>window.dispatchEvent(new Event('pointerup')));
  tick(800);
  expect(data().phase).toBe('turning');
  act(()=>root.render(null));
  tick(20000);
  expect(sound.say).not.toHaveBeenCalled();
  expect(equip).not.toHaveBeenCalled();
  expect(next).not.toHaveBeenCalled();
});
