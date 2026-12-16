// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach,beforeEach,expect,it,vi } from 'vitest';
import type { ShareInput } from '../game/sharePractice';
import {
  createShareQuestion, SHARE_DEPOT, shareCarCapacity, shareClassification, type ShareQuestion,
} from '../learning/share';
import { ShareMission } from './ShareMission';

vi.mock('../audio/sound',()=>({sound:{effect:vi.fn(),say:vi.fn()}}));
const host=document.createElement('main');
const onProgress=vi.fn<(v:ShareInput)=>void>(), onCommit=vi.fn(), onSolve=vi.fn();
let root:ReturnType<typeof createRoot>;
function display(q:ShareQuestion, progress?:ShareInput) {
  act(()=>root.render(<ShareMission question={q} progress={progress} voiceAllowed={false} reduced
    {...{onProgress,onCommit,onSolve}}/>));
}
const view=()=>host.querySelector('[data-share-mission]')!;
const button=(selector:string)=>host.querySelector<HTMLButtonElement>(selector)!;
function click(...selectors:string[]) {
  act(()=>{for(const s of selectors) button(s).click();});
}
function frame() { act(()=>vi.advanceTimersByTime(900)); }
const p=(i:number)=>`[data-share-passenger="${i}"]`;
const s=(i:number)=>`[data-share-seat="${i}"]`;
const confirm='[data-share-confirm]';
function link(passenger:number,seat:number) { click(p(passenger),s(seat)); }
function current() { return onProgress.mock.calls.at(-1)?.[0]; }
function box(x:number,y:number,w:number,h:number) { return new DOMRect(x,y,w,h); }
beforeEach(()=>{
  document.body.append(host);
  root=createRoot(host);
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('requestAnimationFrame',(cb:FrameRequestCallback)=>setTimeout(()=>cb(300),16));
  vi.stubGlobal('cancelAnimationFrame',(id:number)=>clearTimeout(id));
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){
    if(this.classList.contains('share-pair-field'))return box(0,0,345,135);
    const p=this.dataset.sharePassenger,s=this.dataset.shareSeat;
    if(p!==undefined)return box(Number(p)*53+8,8,48,48);
    if(s!==undefined)return box(Number(s)*53+21,80,48,48);
    return box(0,0,345,135);
  });
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('builds real endpoint lines, supports unpair/re-order, and accepts any one-to-one pairing',()=>{
  const q=createShareQuestion(1,()=>.88);
  display(q);
  expect(button(confirm).disabled).toBe(true);
  click(s(3),p(0)); // Selection is symmetric.
  const linkFirst=view().querySelector('[data-share-link][data-share-from="0"][data-share-to="3"]');
  expect(linkFirst?.getAttribute('d')).toMatch(/^M 32 51 C .* 204 85$/);
  expect(button(p(0)).getAttribute('data-share-paired')).toBe('3');
  click(p(0));
  click('[data-share-detach]');
  expect(view().querySelector('[data-share-link]')).toBeNull();
  expect(current()?.wrong).toBeUndefined();
  click('[data-share-undo]');
  for(let i=1;i<q.passengers;i++) link(i,q.seats-1-i);
  expect(view().querySelectorAll('[data-share-link]')).toHaveLength(q.passengers);
  click(confirm,confirm);
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(true,2,0);
  expect(view().getAttribute('data-share-phase')).toBe('reveal');
  expect(onSolve).not.toHaveBeenCalled();
  frame();
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(true,2,0);
});

it('uses the seats perspective, exposes the real leftover, and counts only a confirmed incorrect comparison',()=>{
  const q=createShareQuestion(2,()=>.44);
  display(q);
  expect(shareClassification(q)).toBe('shortage');
  expect(button('[data-share-relationship=shortage]').disabled).toBe(true);
  for(let i=0;i<q.seats;i++) link(i,q.seats-1-i);
  expect(view().querySelectorAll('[data-share-unmatched=passenger]')).toHaveLength(q.passengers-q.seats);
  expect(view().querySelectorAll('[data-share-unmatched=seat]')).toHaveLength(0);
  expect(button('[data-share-relationship=shortage]').getAttribute('aria-label')).toBe('ざせきが たりない');
  click('[data-share-relationship=surplus]');
  expect(current()?.wrong).toBeUndefined();
  click(confirm,confirm);
  expect(current()?.wrong).toBe(1);
  expect(view().getAttribute('data-share-phase')).toBe('play');
  click('[data-share-relationship=shortage]',confirm);
  frame();
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(false,2,1);
});

it('shows unequal physical spacing at Lv3, maintains pairing as the evidence, and speaks only kana in visible labels',()=>{
  const q=createShareQuestion(3,()=>.24);
  display(q);
  expect(view().querySelectorAll('[data-share-spread=wide]')).toHaveLength(1);
  expect(view().querySelectorAll('[data-share-spread=compact]')).toHaveLength(1);
  expect(view().textContent).not.toMatch(/[\p{Script=Han}\d]/u);
  expect(button('[data-share-compare=same]').getAttribute('aria-label')).toBe('おなじ');
  for(let i=0;i<Math.min(q.passengers,q.seats);i++) link(i,i);
  click(`[data-share-relationship=${shareClassification(q)}]`);
  click(confirm);
  frame();
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(true,2,0);
});

it('lets cargo regroup and requires the maximum equal share plus the actual remainder at the depot',()=>{
  const q=createShareQuestion(4,()=>.84), depot='[data-share-destination=depot]';
  display(q);
  expect(button(depot).getAttribute('aria-label')).toContain('しゃこ');
  expect(button(confirm).disabled).toBe(true);
  const payload=(i:number)=>`[data-share-cargo="${i}"]`;
  for(let i=0;i<q.passengers;i++) click(payload(i),'[data-share-destination="0"]');
  expect(view().querySelector('[data-share-load="0"]')?.querySelectorAll('[data-share-load-item]')).toHaveLength(q.passengers);
  expect(current()?.wrong).toBeUndefined();
  expect(view().querySelectorAll('[data-share-recess]')).toHaveLength(q.passengers);
  expect(view().querySelector('[data-share-tray] [data-share-crate]')).toBeNull();
  expect(view().querySelectorAll('[data-share-load] [data-share-crate]')).toHaveLength(q.passengers);
  click(confirm);
  expect(current()?.wrong).toBe(1);
  const cap=shareCarCapacity(q);
  for(let i=0;i<q.passengers;i++){
    const dest=i<cap*q.carriages?`[data-share-destination="${Math.floor(i/cap)}"]`:depot;
    click(payload(i),dest);
  }
  expect(view().querySelectorAll('[data-share-remainder]')).toHaveLength(q.passengers%q.carriages);
  const saved=current();
  expect(saved?.state.kind==='cars'&&saved.state.destinations.at(-1)).toBe(SHARE_DEPOT);
  act(()=>root.render(null));
  display(q,saved);
  click(confirm,confirm);
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(false,2,1);
  frame();
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(false,2,1);
});

it('stores support on hint without adding a miss, and cancels the reveal handoff on exit',()=>{
  const q=createShareQuestion(1,()=>0);
  display(q);
  click('[data-share-hint]');
  expect(current()?.assisted).toBe(true);
  expect(current()?.wrong).toBeUndefined();
  link(0,0);
  click(confirm);
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(false,2,0);
  act(()=>root.render(null));
  frame();
  expect(onSolve).not.toHaveBeenCalled();
});

it.each([2,3] as const)('shows all three wordless seat scenes at Lv%i without hinting which is correct',level=>{
  for(const n of [.02,.43,.86]){
    const q=createShareQuestion(level,()=>n);
    display(q);
    const cards=view().querySelectorAll('[data-share-relationship]');
    expect(cards).toHaveLength(3);
    for(const [value,seated,standing,chairs] of [['shortage',1,1,1],['exact',2,0,2],['surplus',1,0,2]] as const) {
      const card=button('[data-share-relationship='+value+']');
      const painted=card.querySelector('[data-share-scene='+value+']')!;
      expect(card.textContent).toBe('');
      expect(card.getAttribute('aria-description')).toBeTruthy();
      expect(card.getAttribute('aria-label')).toBeTruthy();
      expect(card.getAttribute('aria-pressed')).toBe('false');
      expect(card.disabled).toBe(true);
      expect(painted.querySelectorAll('[data-rider=seated]')).toHaveLength(seated);
      expect(painted.querySelectorAll('[data-rider=standing]')).toHaveLength(standing);
      expect(painted.querySelectorAll('[data-chair]')).toHaveLength(chairs);
    }
    for(let i=0;i<Math.min(q.passengers,q.seats);i++) link(i,i);
    for(const card of cards) expect(card.getAttribute('aria-pressed')).toBe('false');
    click('[data-share-relationship=exact]','[data-share-relationship=shortage]');
    expect(onCommit).not.toHaveBeenCalled();
    expect(view().querySelectorAll('.share-ticked')).toHaveLength(1);
    expect(current()?.wrong).toBeUndefined();
  }
});
