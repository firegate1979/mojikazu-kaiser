// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sound } from '../audio/sound';
import type { StoryInput } from '../game/storyPractice';
import { createStoryQuestion, type StoryQuestion } from '../learning/story';
import { StoryMission } from './StoryMission';

vi.mock('../audio/sound',()=>({sound:{effect:vi.fn(),say:vi.fn(),playStory:vi.fn(),cancelStory:vi.fn()}}));
const host=document.createElement('main');
const onProgress=vi.fn<(value:StoryInput)=>void>(),onCommit=vi.fn(),onSolve=vi.fn();
let root:ReturnType<typeof createRoot>;
type End=(heard:boolean)=>void;
let recordings:End[];
const button=(attrs:string)=>host.querySelector<HTMLButtonElement>(attrs)!;
const card=(id:string)=>'[data-story-choice="'+id+'"]';
const replay='[data-story-replay]', visual='[data-story-practice]', panels='[data-story-panels]';
const tap=(selector:string)=>act(()=>button(selector).click());
const wait=(ms:number)=>act(()=>{vi.advanceTimersByTime(ms);});
const end=async(ok=true,i=recordings.length-1)=>act(async()=>{recordings[i](ok);});
const saved=()=>onProgress.mock.calls.at(-1)![0];
const phase=()=>button('[data-story-mission]').dataset.storyPhase;
async function mount(q:StoryQuestion,progress?:StoryInput,voiceAllowed=true){
  await act(async()=>root.render(<StrictMode><StoryMission question={q} reduced
    {...{progress,voiceAllowed,onProgress,onCommit,onSolve}}/></StrictMode>));
}
function gated(q:StoryQuestion) {
  expect(host.querySelector('[data-story-choice],[data-story-slot],[data-story-panels],[data-story-undo]')).toBeNull();
  for(const c of q.panels.flat()){
    expect(host.innerHTML).not.toContain(c.label);
    expect(host.innerHTML).not.toContain(c.icon);
  }
  expect(host.innerHTML).not.toContain(q.prompt);
  for(const line of q.lines)expect(host.innerHTML).not.toContain(line);
  expect(onCommit).not.toHaveBeenCalled();
}
beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('requestAnimationFrame',(cb:FrameRequestCallback)=>setTimeout(()=>cb(performance.now()),16));
  vi.stubGlobal('cancelAnimationFrame',(id:number)=>clearTimeout(id));
  recordings=[];
  vi.mocked(sound.playStory).mockImplementation(()=>new Promise(resolve=>recordings.push(resolve)));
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

it('waits for an actual end signal, then accepts one tap and latches before revealing the departure',async()=>{
  const q=createStoryQuestion(1,()=>.31);
  await mount(q);
  expect(sound.playStory).toHaveBeenCalledExactlyOnceWith(q.lines);
  expect(saved()).toEqual({id:q.id,started:true});
  wait(90000);
  gated(q);
  expect(phase()).toBe('listening');
  expect(button(replay).disabled).toBe(true);
  expect(sound.say).not.toHaveBeenCalled();
  await end();
  expect(saved()).toEqual({id:q.id,started:true,exposure:'heard'});
  expect(host.querySelectorAll('[data-story-choice]')).toHaveLength(3);
  expect(host.querySelector(panels)).toBeNull();
  const choice=button(card(q.answer[0]));
  act(()=>{choice.click();choice.click();});
  expect(saved().answers).toEqual(q.answer);
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(true,2,0,true);
  expect(onProgress.mock.invocationCallOrder.at(-1)).toBeLessThan(onCommit.mock.invocationCallOrder[0]);
  expect(onSolve).not.toHaveBeenCalled();
  expect(phase()).toBe('reveal');
  wait(500);
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(true,2,0,true);
});

it('waits for both item and station, without grading the first pick or accepting a stale card',async()=>{
  const q=createStoryQuestion(2,()=>.47);
  await mount(q);
  await end();
  const wrong=q.cards.find(c=>!q.answer.includes(c.id))!;
  const old=button(card(wrong.id));
  act(()=>{old.click();old.click();});
  expect(saved().answers).toEqual([wrong.id]);
  expect(saved().wrong).toBeUndefined();
  expect(host.querySelectorAll('[data-story-choice] [data-station]')).toHaveLength(3);
  for(const s of q.stations)expect(button(card(s.id)).textContent).toContain(s.icon);
  tap(card(q.answer[1]));
  expect(saved().wrong).toBe(true);
  expect(host.querySelector('[data-story-error=wrong]')).not.toBeNull();
  expect(onCommit).not.toHaveBeenCalled();
  tap(card(q.answer[0]));
  tap('[data-story-undo]');
  expect(saved().answers).toEqual([]);
  tap(card(q.answer[0]));
  expect(onCommit).not.toHaveBeenCalled();
  tap(card(q.answer[1]));
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(false,2,1,true);
});

it.each([3,4] as const)('recognises a reversed pair separately from the wrong item or station, level %i',async level=>{
  const q=createStoryQuestion(level,()=>.93);
  await mount(q);
  await end();
  tap(card(q.answer[1]));
  expect(saved().wrong).toBeUndefined();
  expect(button(card(q.answer[1])).disabled).toBe(true);
  tap(card(q.answer[0]));
  expect(host.querySelector('[data-story-error=reversed]')).not.toBeNull();
  expect(saved().answers).toEqual([]);
  tap(card(q.cards.find(c=>!q.answer.includes(c.id))!.id));
  tap(card(q.answer[1]));
  expect(host.querySelector('[data-story-error=wrong]')).not.toBeNull();
  expect(onCommit).not.toHaveBeenCalled();
  for(const id of q.answer)tap(card(id));
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(false,2,1,true);
});

it.each([.02,.33,.60,.94])('hides even Lv4 picture and question cues during every free replay, family %s',async n=>{
  const q=createStoryQuestion(4,()=>n);
  await mount(q);
  gated(q);
  await end();
  if(q.answer.length===2)tap(card(q.answer[0]));
  for(let i=0;i<3;i++){
    await act(async()=>button(replay).click());
    gated(q);
    expect(saved().replayed).toBe(true);
    expect(saved().wrong).toBeUndefined();
    await end();
  }
  expect(sound.playStory).toHaveBeenCalledTimes(4);
  expect(host.querySelector(panels)).toBeNull();
  if(q.answer.length===2)expect(saved().answers).toEqual([q.answer[0]]);
  tap(card(q.answer.at(-1)!));
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(false,2,0,true);
  expect(host.textContent).not.toMatch(/\p{Script=Han}/u);
});

it.each(['mute','missing','rejected','assist','muted while playing'])('keeps picture practice separate on %s even when audio returns',async kind=>{
  const q=createStoryQuestion(4,()=>.92);
  if(kind==='rejected')vi.mocked(sound.playStory).mockRejectedValueOnce(new Error('no clip'));
  await mount(q,undefined,kind!=='mute');
  if(kind==='mute')expect(sound.playStory).not.toHaveBeenCalled();
  if(kind==='missing')await end(false);
  if(kind==='assist'||kind==='muted while playing'){
    if(kind==='assist')tap(visual);
    else await mount(q,saved(),false);
    expect(sound.cancelStory).toHaveBeenCalledTimes(1);
    await end(true);
  }
  expect(saved().exposure).toBe('visual');
  expect(host.querySelector('[data-story-visual]')?.textContent).toContain('えで れんしゅう');
  for(const c of q.panels.flat())expect(button(panels).textContent).toContain(c.icon);
  await mount(q,saved(),true);
  await act(async()=>button(replay).click());
  gated(q);
  await end();
  expect(saved().exposure).toBe('visual');
  for(const id of q.answer)tap(card(id));
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(false,2,0,false);
  wait(500);
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(false,2,0,false);
});

it('cancels without stale support or completion, and bars an interrupted first listen from independent credit',async()=>{
  const q=createStoryQuestion(3,()=>.71);
  await mount(q);
  const begun=saved();
  act(()=>root.render(null));
  expect(sound.cancelStory).toHaveBeenCalledTimes(1);
  await mount(q,begun);
  expect(phase()).toBe('ready');
  await act(async()=>button(replay).click());
  await end(true,0);
  gated(q);
  await end();
  tap(card(q.answer[0]));
  const partial=saved();
  act(()=>root.render(null));
  await mount(q,partial);
  gated(q);
  await act(async()=>button(replay).click());
  await end();
  tap(card(q.answer[1]));
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(false,2,0,true);
  const complete=saved();
  act(()=>root.render(null));
  wait(500);
  expect(onSolve).not.toHaveBeenCalled();
  onCommit.mockClear();
  const n=recordings.length;
  await mount(q,complete);
  expect(recordings).toHaveLength(n);
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(false,2,0,true);
  wait(500);
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(false,2,0,true);
});
