// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sound } from '../audio/sound';
import type { Tier2Input } from '../game/tier2Practice';
import { createFoldQuestion,type FoldQuestion } from '../learning/fold';
import { AnswerScaffold, demonstrationMs, observeMs } from './AnswerScaffold';
import { FoldMission } from './FoldMission';

vi.mock('../audio/sound',()=>({sound:{effect:vi.fn(),say:vi.fn()}}));
const host=document.createElement('main');
const onProgress=vi.fn<(input:Tier2Input)=>void>(),onCommit=vi.fn(),onSolve=vi.fn();
let root:ReturnType<typeof createRoot>;
function mount(question:FoldQuestion,reduced=false,progress?:Tier2Input,voiceAllowed=false){
  act(()=>root.render(<StrictMode><FoldMission {...{question,reduced,progress,voiceAllowed,onProgress,onCommit,onSolve}}/></StrictMode>));
}
const get=(name:string)=>host.querySelector<HTMLElement>('[data-fold-'+name+']');
const tap=(...names:string[])=>act(()=>{for(const name of names)get(name)!.click();});
const card=(i:number)=>'choice="'+i+'"';
const wait=(ms:number)=>act(()=>vi.advanceTimersByTime(ms));
function checkProof(q:FoldQuestion){
  expect(get('verified')).toBeTruthy();
  const proof=get('proof')!;
  for(const name of ['dot','diamond'] as const){
    const attr='data-fold-'+name;
    const cells=Array.from(proof.querySelectorAll('['+attr+']'),el=>Number(el.getAttribute(attr))).sort((a,b)=>a-b);
    expect(cells).toEqual(q.choices[q.answer][name==='dot'?'dots':'diamonds']);
  }
}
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

it.each([1,2,3,4] as const)('Lv%s one-tap locks before the reveal and waits for the proof before advancing',level=>{
  const q=createFoldQuestion(level,()=>.23);
  mount(q);
  expect(host.querySelectorAll('[data-fold-choice]')).toHaveLength(q.choices.length);
  expect(get('proof')).toBeNull();
  const panel=get('panel="2"')?.getAttribute('transform');
  tap(card(q.answer),card(q.answer),'hint');
  expect(onProgress).toHaveBeenCalledExactlyOnceWith({id:q.id,choice:q.answer});
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(true,2,0);
  expect(onProgress.mock.invocationCallOrder[0]).toBeLessThan(onCommit.mock.invocationCallOrder[0]);
  wait(370);
  expect(get('frame=moving')).toBeTruthy();
  if(level===1)expect(get('panel="2"')?.getAttribute('transform')).not.toBe(panel);
  if(level===2){
    const lit=host.querySelectorAll('[data-fold-pair]').length;
    expect(lit).toBeGreaterThan(0);
    expect(lit).toBeLessThan(q.first.length);
  }
  if(level>=3)expect(get('flap')?.getAttribute('transform')).toMatch(/scale\(-|scale\(1 -/);
  wait(900);
  checkProof(q);
  expect(get('frame=before')).toBeNull();
  expect(onSolve).not.toHaveBeenCalled();
  wait(1400);
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(true,2,0);
  expect(sound.say).not.toHaveBeenCalled();
});

it('reduced motion shows two static frames for every mode, either crease and double punches',()=>{
  for(const level of [1,2,3,4] as const)for(const draw of [.1,.85]){
    const q=createFoldQuestion(level,()=>draw);
    mount(q,true);
    expect(get('frame=after')).toBeNull();
    tap(card(q.answer));
    expect(get('frame=before')).toBeTruthy();
    expect(get('frame=after')).toBeTruthy();
    checkProof(q);
    const markup=host.innerHTML;
    wait(850);
    expect(host.innerHTML).toBe(markup);
    expect(host.innerHTML).not.toMatch(/\p{Script=Han}/u);
    expect(onSolve).not.toHaveBeenCalled();
    wait(600);
    expect(onSolve).toHaveBeenCalledExactlyOnceWith(true,2,0);
    onSolve.mockClear();
  }
});

it('persists help and wrong taps without unlocking; listening again is free',()=>{
  const q=createFoldQuestion(4,()=>.94);
  mount(q,false,undefined,true);
  tap('listen');
  expect(sound.say).toHaveBeenCalledWith(q.voice);
  expect(onProgress).not.toHaveBeenCalled();
  tap('hint',card((q.answer+1)%3));
  expect(sound.say).toHaveBeenCalledWith(q.hint);
  expect(get('proof')).toBeNull();
  expect(onCommit).not.toHaveBeenCalled();
  const progress=onProgress.mock.calls.at(-1)![0];
  expect(progress).toEqual({id:q.id,assisted:true,wrong:true});
  act(()=>root.render(null));
  mount(q,true,progress,true);
  tap(card(q.answer));
  checkProof(q);
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(false,2,1);
  expect(sound.say).toHaveBeenCalledWith(q.win);
  wait(2500);
  expect(onSolve).not.toHaveBeenCalled();
  wait(500);
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(false,2,1);
});

it('unmount cancels motion, invalid input stays unverified and a saved correct tap resumes exactly once',()=>{
  const q=createFoldQuestion(3,()=>.16);
  mount(q,false,{id:q.id,choice:(q.answer+1)%3});
  expect(get('verified')).toBeNull();
  tap(card(q.answer));
  wait(100);
  act(()=>root.render(null));
  wait(5000);
  expect(onSolve).not.toHaveBeenCalled();
  onCommit.mockClear();
  mount(q,false,onProgress.mock.calls[0][0]);
  checkProof(q);
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(true,2,0);
  wait(1500);
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(true,2,0);
});

it('records help before moving, demonstrates mistakes, and never settles the shown answer',()=>{
  const q=createFoldQuestion(1,()=>.2,undefined,true),variant=vi.fn(),change=vi.fn();
  act(()=>root.render(<AnswerScaffold question={q} onChange={change} onVariant={variant}>
    <FoldMission question={q} onProgress={onProgress} onCommit={onCommit} onSolve={onSolve}/>
  </AnswerScaffold>));
  wait(observeMs);
  tap('hint');
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({assisted:true,misses:0}));
  wait(1100);
  expect(get('t="0.6"')).toBeTruthy();
  expect(get('verified')).toBeNull();
  tap('hint');
  wait(1100);
  expect(get('frame=after')).toBeTruthy();
  expect(get('verified')).toBeNull();
  wait(1150);
  expect(get('frame=before')).toBeTruthy();
  tap(card((q.answer+1)%q.choices.length));
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({assisted:true,misses:1,hinting:true}));
  expect(host.querySelector('[data-answer-hint]')).toBeNull();
  wait(1200);
  expect(get('frame=after')).toBeTruthy();
  expect(get('verified')).toBeNull();
  expect(sound.say).not.toHaveBeenCalledWith(q.win);
  expect(onCommit).not.toHaveBeenCalled();
  expect(onSolve).not.toHaveBeenCalled();
  expect(variant).not.toHaveBeenCalled();
  wait(demonstrationMs-1200);
  expect(variant).toHaveBeenCalledExactlyOnceWith(1);
});

it('uses still frames and no audio for a muted, reduced-motion demonstration',()=>{
  const q=createFoldQuestion(2,()=>.86,undefined,true);
  mount(q,true);
  tap('hint');
  expect(get('frame=before')).toBeTruthy();
  expect(get('frame=moving')).toBeTruthy(); // the static first-hint projection
  expect(get('verified')).toBeNull();
  tap('hint');
  expect(get('frame=after')).toBeTruthy();
  expect(get('verified')).toBeNull();
  expect(sound.say).not.toHaveBeenCalled();
});
