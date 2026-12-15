// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sound } from '../audio/sound';
import type { GridMapInput } from '../game/gridMapPractice';
import { createGridMapQuestion, gridMapPath, type GridMapQuestion } from '../learning/gridMap';
import { GridMapMission } from './GridMapMission';

vi.mock('../audio/sound',()=>({sound:{effect:vi.fn(),say:vi.fn()}}));
const host=document.createElement('main');
const onProgress=vi.fn<(value:GridMapInput)=>void>(),onCommit=vi.fn(),onSolve=vi.fn();
let root:ReturnType<typeof createRoot>;
function mount(q:GridMapQuestion,progress?:GridMapInput,reduced=false,voiceAllowed=false) {
  act(()=>root.render(<StrictMode><GridMapMission question={q} {...{progress,reduced,voiceAllowed,onCommit,onProgress,onSolve}}/></StrictMode>));
}
const cell=(i:number)=>'[data-gridmap-cell="'+i+'"]';
const card=(i:number)=>'[data-gridmap-choice="'+i+'"]';
const btn=(selector:string)=>host.querySelector<HTMLButtonElement>(selector)!;
const wait=(ms:number)=>act(()=>vi.advanceTimersByTime(ms));
const tap=(...selectors:string[])=>act(()=>{for(const selector of selectors)btn(selector).click();});
const station=()=>Number(host.querySelector<HTMLElement>('[data-gridmap-train]')!.dataset.gridmapTrain);
const label=(selector:string)=>btn(selector).getAttribute('aria-label');
beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('requestAnimationFrame',(cb:FrameRequestCallback)=>setTimeout(()=>cb(performance.now()),16));
  vi.stubGlobal('cancelAnimationFrame',(id:number)=>clearTimeout(id));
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

it('keeps the same axes on resize, shows ordinal and neighbour clues, and accepts a single tap',()=>{
  for(const n of [.1,.7,.98]){
    const q=createGridMapQuestion(1,()=>n);
    mount(q);
    const expected=q.cols===1?'うえから':'ひだりから';
    expect(label(cell(0))).toContain(expected+' 1ばんめ、ほし');
    expect(host.querySelectorAll('[data-gridmap-cell]')).toHaveLength(q.rows*q.cols);
    act(()=>window.dispatchEvent(new Event('resize')));
    expect(label(cell(0))).toContain(expected+' 1ばんめ、ほし');
    expect(host.querySelector('[data-gridmap-train]')).toBeNull();
  }
  const q=createGridMapQuestion(1,()=>.98);
  expect(q.mode).toBe('neighbor');
  tap(cell(1),cell(1));
  expect(onProgress).toHaveBeenCalledExactlyOnceWith({id:q.id,choice:1});
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(true,2,0);
  expect(onSolve).not.toHaveBeenCalled();
  wait(600);
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(true,2,0);
});

it('never shows a chosen intersection at launch; hint gives a row and a miss remains supported after exit',()=>{
  const q=createGridMapQuestion(2,()=>.93);
  mount(q,undefined,false,true);
  expect(host.querySelectorAll('[data-gridmap-row]')).toHaveLength(q.rows);
  expect(host.querySelectorAll('[data-gridmap-col]')).toHaveLength(q.cols);
  expect(host.querySelector('[data-picked],[data-tell]')).toBeNull();
  tap('[data-gridmap-listen]');
  expect(sound.say).toHaveBeenCalledWith(q.voice);
  expect(onProgress).not.toHaveBeenCalled();
  tap('[data-gridmap-hint]');
  expect(host.querySelectorAll('[data-gridmap-cell][data-tell]')).toHaveLength(q.cols);
  const wrong=(q.target+q.cols)%(q.cols*q.rows);
  tap(cell(wrong),cell(wrong));
  expect(onCommit).not.toHaveBeenCalled();
  const supported=onProgress.mock.calls.at(-1)![0];
  expect(supported).toEqual({id:q.id,assisted:true,wrong:true});
  act(()=>root.render(null));
  mount(q,supported);
  tap(cell(q.target));
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(false,2,1);
  expect(host.textContent).not.toMatch(/\p{Script=Han}/u);
  wait(600);
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(false,2,1);
});

it('keeps the train at the star until correct, then visits each actual stop before handoff',()=>{
  const q=createGridMapQuestion(3,()=>.27);
  mount(q);
  expect(station()).toBe(q.start);
  expect(host.querySelector('[data-gridmap-goal],[data-gridmap-trail],[data-picked]')).toBeNull();
  tap(cell(q.start));
  wait(1200);
  expect(station()).toBe(q.start);
  expect(onSolve).not.toHaveBeenCalled();
  tap(cell(q.target),cell(q.target));
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(false,2,1);
  expect(onProgress.mock.invocationCallOrder.at(-1)).toBeLessThan(onCommit.mock.invocationCallOrder[0]);
  const train=host.querySelector<HTMLElement>('[data-gridmap-train]')!;
  const initial=train.style.transform;
  wait(260);
  expect(train.style.transform).not.toBe(initial);
  expect(station()).toBe(q.start);
  wait(300);
  expect(station()).toBe(gridMapPath(q)[1]);
  expect(host.querySelector('[data-gridmap-trail]')).toBeTruthy();
  expect(onSolve).not.toHaveBeenCalled();
  mount(q,{id:q.id,choice:q.target,wrong:true});
  wait(510);
  expect(station()).toBe(q.target);
  expect(onSolve).not.toHaveBeenCalled();
  wait(605);
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(false,2,1);
  expect(sound.say).not.toHaveBeenCalled();
});

it('gives reverse questions only a visible flag and the same unmarked command cards; still mode arrives without flying',()=>{
  const q=createGridMapQuestion(4,()=>.91);
  expect(q.mode).toBe('reverse');
  mount(q,undefined,true);
  expect(host.querySelector('[data-gridmap-commands],[data-picked],[data-follow]')).toBeNull();
  expect(label(cell(q.target))).toContain('はた');
  expect(btn(cell(q.target)).disabled).toBe(true);
  q.choices.forEach((steps,i)=>{
    expect(Array.from(btn(card(i)).querySelectorAll('[data-gridmap-arrow]'),el=>el.getAttribute('data-gridmap-arrow'))).toEqual(steps);
  });
  tap(card(q.answer));
  expect(onProgress).toHaveBeenCalledExactlyOnceWith({id:q.id,choice:q.answer});
  expect(station()).toBe(q.target);
  expect(onSolve).not.toHaveBeenCalled();
  wait(320);
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(true,2,0);
});

it('cancels a moving reveal on exit; a restored correct input latches just once even in StrictMode',()=>{
  const q=createGridMapQuestion(4,()=>.21);
  expect(q.mode).toBe('predict');
  mount(q);
  tap(cell(q.answer));
  wait(220);
  act(()=>root.render(null));
  const saved=onProgress.mock.calls.at(-1)![0];
  wait(5000);
  expect(onSolve).not.toHaveBeenCalled();
  onCommit.mockClear();
  mount(q,saved);
  expect(station()).toBe(q.target);
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(true,2,0);
  wait(600);
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(true,2,0);
});
