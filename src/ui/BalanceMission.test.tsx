// @vitest-environment jsdom
import {act,StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {sound} from '../audio/sound';
import type {Tier2Input} from '../game/tier2Practice';
import {createBalanceQuestion,lowerPan,type BalanceQuestion} from '../learning/balance';
import {BalanceMission} from './BalanceMission';

vi.mock('../audio/sound',()=>({sound:{effect:vi.fn(),say:vi.fn()}}));
const host=document.createElement('main');
const onProgress=vi.fn<(s:Tier2Input)=>void>(),onCommit=vi.fn(),onSolve=vi.fn();
let root:ReturnType<typeof createRoot>;
beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('requestAnimationFrame',(cb:FrameRequestCallback)=>setTimeout(()=>cb(performance.now()),16));
  vi.stubGlobal('cancelAnimationFrame',(i:number)=>clearTimeout(i));
  document.body.append(host);
  root=createRoot(host);
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
function mount(question:BalanceQuestion,progress?:Tier2Input,reduced=false,voiceAllowed=false){
  act(()=>root.render(<StrictMode><BalanceMission {...{question,progress,reduced,voiceAllowed,
    onCommit,onSolve,onProgress}}/></StrictMode>));
}
const wait=(ms:number)=>act(()=>vi.advanceTimersByTime(ms));
const query=(sel:string)=>host.querySelectorAll(sel);
const tap=(...selectors:string[])=>act(()=>selectors.forEach(s=>host.querySelector<HTMLButtonElement>(s)!.click()));
const slot=(i:number)=>'[data-balance-choice="'+i+'"]';
const scales=()=>host.querySelectorAll<SVGSVGElement>('[data-balance-scale]');
function panPositions(svg:SVGSVGElement){
  return Array.from(svg.querySelectorAll('[data-balance-pan]'),tray=>{
    const [x,y]=tray.parentElement!.getAttribute('transform')!.slice(10,-1).split(' ').map(Number);
    return {x,y};
  });
}
function verifyArms(svg:SVGSVGElement){
  const [a,b]=panPositions(svg);
  expect((a.x+b.x)/2).toBeCloseTo(150);
  expect((a.y+b.y)/2).toBeCloseTo(103);
  for(const c of [a,b])expect(Math.hypot(c.x-150,c.y-103)).toBeCloseTo(94);
  expect(Math.sign(b.y-a.y)).toBe(Math.sign(Number(svg.dataset.balanceAngle)));
}

it('keeps a fixed fulcrum and equal lever arms on every sampled frame, with one result after the proof',()=>{
  const q=createBalanceQuestion(1,()=>.67);
  mount(q);
  const angle=scales()[0].dataset.balanceAngle;
  expect(query('[data-picked],[data-balance-verified]')).toHaveLength(0);
  tap(slot(q.answer),slot(q.answer));
  expect(onProgress).toHaveBeenCalledExactlyOnceWith({id:q.id,choice:q.answer});
  expect(onProgress.mock.invocationCallOrder[0]).toBeLessThan(onCommit.mock.invocationCallOrder[0]);
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(true,2,0);
  expect(scales()[0].dataset.balanceAngle).toBe('0');
  for(let i=0;i<15;i++){wait(50);verifyArms(scales()[0]);}
  expect(scales()[0].dataset.balanceAngle).toBe(angle);
  expect(scales()[0].dataset.balanceVerified).toBe('true');
  wait(1200);
  expect(onSolve).not.toHaveBeenCalled();
  wait(400);
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(true,2,0);
  expect(sound.say).not.toHaveBeenCalled();
});

it('drops only the chosen extra units onto the light pan, then actually levels both load platforms',()=>{
  const q=createBalanceQuestion(2,()=>.29);
  mount(q);
  const scene=scales()[0];
  const initial=panPositions(scene);
  expect(initial[0].y).not.toBe(initial[1].y);
  tap(slot(q.answer));
  const added=()=>scales()[0].querySelectorAll('[data-added]');
  expect(added()).toHaveLength(Number(q.options[q.answer]));
  expect(added()[0].getAttribute('opacity')).toBe('0');
  wait(145);
  expect(Number(added()[0].getAttribute('opacity'))).toBeGreaterThan(0);
  expect(panPositions(scales()[0])).toEqual(initial);
  wait(630);
  const [a,b]=panPositions(scales()[0]);
  expect(a.y).toBe(b.y);
  for(const side of ['left','right'])expect(scales()[0].querySelector('[data-balance-pan="'+side+'"]')!
    .parentElement!.querySelectorAll('[data-balance-block]')).toHaveLength(q.proof.left.weight);
});

it('shows two simultaneous comparisons, substitutes their endpoints, and preserves helped status after exit',()=>{
  const q=createBalanceQuestion(3,()=>.34);
  mount(q,undefined,false,true);
  expect(scales()).toHaveLength(2);
  tap('[data-balance-listen]');
  expect(sound.say).toHaveBeenCalledWith(q.voice);
  expect(onProgress).not.toHaveBeenCalled();
  tap('[data-balance-hint]',slot((q.answer+1)%3));
  expect(sound.say).toHaveBeenCalledWith(q.hint);
  expect(onCommit).not.toHaveBeenCalled();
  const state=onProgress.mock.calls.at(-1)![0];
  expect(state).toEqual({id:q.id,assisted:true,wrong:true});
  act(()=>root.render(null));
  mount(q,state);
  tap(slot(q.answer));
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(false,2,1);
  expect(scales()).toHaveLength(1);
  const svg=scales()[0];
  const cargos=Array.from(svg.querySelectorAll('[data-balance-cargo]'),e=>e.getAttribute('data-balance-cargo'));
  expect(cargos).toEqual([q.proof.left.cargo,q.proof.right.cargo]);
  wait(760);
  expect(svg.dataset.balanceVerified).toBe('true');
  const [a,b]=panPositions(svg);
  expect(a.y>b.y?'left':'right').toBe(lowerPan(q.proof));
  expect(host.textContent).not.toMatch(/\p{Script=Han}/u);
});

it('uses only before/after stills in reduced mode, explicitly displays equality and never double-latches a restored proof',()=>{
  const q=createBalanceQuestion(4,()=>.02);
  mount(q,undefined,true);
  expect(scales()).toHaveLength(2);
  expect(query('[data-balance-equal]')).toHaveLength(0);
  tap(slot(q.answer));
  expect(scales()).toHaveLength(1);
  expect(scales()[0].dataset.balanceVerified).toBe('true');
  const svg=scales()[0];
  const equality=Array.from(svg.querySelectorAll('[data-balance-equal] [data-balance-cargo]'),e=>e.getAttribute('data-balance-cargo'));
  const known=q.clues.find(clue=>clue.left.weight===clue.right.weight)!;
  expect(equality.sort()).toEqual([known.left.cargo,known.right.cargo].sort());
  const final=panPositions(svg);
  wait(500);
  expect(panPositions(svg)).toEqual(final);
  const saved=onProgress.mock.calls.at(-1)![0];
  act(()=>root.render(null));
  wait(6000);
  expect(onSolve).not.toHaveBeenCalled();
  onCommit.mockClear();
  mount(q,saved);
  expect(scales()[0].dataset.balanceVerified).toBe('true');
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(true,2,0);
  wait(1650);
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(true,2,0);
});
