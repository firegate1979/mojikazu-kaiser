// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {initialRobot} from '../game/save';
import {createCargoQuestion} from '../learning/spatial';
import {cargoScale,cargoTargets} from '../three/CargoOrbit';
import {AnswerScaffold,observeMs,decomposeMs} from './AnswerScaffold';
import {SpatialMission} from './SpatialMission';

vi.mock('../audio/sound',()=>({sound:{effect:vi.fn(),say:vi.fn()}}));
vi.mock('../three/SpatialStage3D',()=>({
  SpatialPresentation:({label,onRevealComplete}:{label:string;onRevealComplete:()=>void})=>
    <div data-spatial-presentation="" aria-label={label}><button data-ready="" onClick={onRevealComplete}/></div>,
  SpatialSvg:()=>null,
}));

let root:ReturnType<typeof createRoot>;
const host=document.createElement('main');
const q=createCargoQuestion(4,73);
const props={question:q,robot:initialRobot,stars:0,reduced:true,voiceAllowed:false,
  onCommit:vi.fn(),onSolve:vi.fn(),onProgress:vi.fn(),onAssist:vi.fn()};
const find=(s:string)=>host.querySelector<HTMLButtonElement>(s)!;
const press=(s:string)=>act(()=>find(s).click());
const tick=(ms:number)=>act(()=>{vi.advanceTimersByTime(ms);});
const orbit=()=>find('[data-cargo-orbit]');
const turn='[data-cargo-rotate]';
const marks=()=>host.querySelectorAll('[data-cargo-mark][aria-pressed=true]');
const answer=(i=q.answer)=>'[data-spatial-choice="'+i+'"]';
const state=()=>find('[data-answer-scaffold]').dataset;
const pose=()=>({yaw:Number(orbit().dataset.cargoYaw),pitch:Number(orbit().dataset.cargoPitch),marked:[]});
const faces=()=>cargoTargets(q.house,pose());
const rect=new DOMRect(10,100,320,218);
function send(type:string,x:number,y:number,pointerId=1) {
  const e=new MouseEvent(type,{bubbles:true,clientX:x,clientY:y,button:0,detail:1});
  Object.defineProperties(e,{pointerId:{value:pointerId},isPrimary:{value:pointerId===1},pointerType:{value:'touch'}});
  act(()=>{orbit().dispatchEvent(e);});
}
function center(i:number) {
  const scale=cargoScale(q.house,pose(),rect.width,rect.height);
  const {x,y}=faces()[i];
  return [rect.x+rect.width/2+x*scale,rect.y+rect.height/2+y*scale] as const;
}
function tap(i:number) {
  const [x,y]=center(i);
  send('pointerdown',x,y); send('pointerup',x,y); send('click',x,y);
}
beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  document.body.append(host); root=createRoot(host);
  act(()=>root.render(<AnswerScaffold question={q}><SpatialMission {...props}/></AnswerScaffold>));
  vi.spyOn(find('[data-spatial-presentation]'),'getBoundingClientRect').mockReturnValue(rect);
});
afterEach(()=>{
  act(()=>root.unmount());host.remove();
  vi.useRealTimers();vi.clearAllMocks();vi.unstubAllGlobals();
});

it('uses only visible faces, tracks one physical box through different views, and never auto-submits',()=>{
  expect(find('[data-cargo-footprint],[data-cargo-side],[data-choice-state]')).toBeNull();
  expect(host.innerHTML).not.toMatch(/よこから|うえから|まえから みた|みえる たかさ|だんめ/);
  expect(state().phase).toBe('observing');
  const front=faces();
  expect(front).toHaveLength(q.visible.length);
  const all=new Set<string>();
  for(const [yaw,pitch] of [[0,0],[90,0],[180,0],[270,0],[0,90]]){
    expect(pose()).toMatchObject({yaw,pitch});
    const visible=faces();
    expect(host.querySelectorAll('[data-cargo-mark]')).toHaveLength(visible.length);
    expect(marks()).toHaveLength(visible.filter(v=>all.has(v.id)).length);
    visible.forEach(({id},i)=>{
      if(all.has(id)) return;
      all.add(id);
      tap(i);
      expect(find('[data-cargo-mark="'+i+'"]').getAttribute('aria-pressed')).toBe('true');
    });
    press(turn);
  }
  expect(all.size).toBe(q.choices[q.answer]);
  expect(pose()).toMatchObject({yaw:0,pitch:0});
  expect(marks()).toHaveLength(front.length);
  press('[data-cargo-mark="0"]');
  expect(marks()).toHaveLength(front.length-1);
  press(answer());
  expect(props.onCommit).not.toHaveBeenCalled();
  expect(props.onAssist).not.toHaveBeenCalled();
  expect(props.onProgress).not.toHaveBeenCalled();
  expect(state().assisted).toBe('false');
  tick(observeMs);
  press(answer()); press(answer());
  expect(props.onCommit).toHaveBeenCalledExactlyOnceWith(true,4,0);
  expect(orbit()).toBeNull();
  expect(find(turn).disabled).toBe(true);
  press('[data-ready]'); tick(680);
  expect(props.onSolve).toHaveBeenCalledExactlyOnceWith(true,4,0);
});

it('discards interrupted/second-finger gestures and never counts a drag as a tap',()=>{
  tick(observeMs);
  const [x,y]=center(0);
  send('pointerdown',x,y);send('pointermove',x-60,y);
  expect(find(answer()).disabled).toBe(true);
  send('pointermove',x,y);send('pointerup',x,y);
  for(const cancel of ['pointercancel','lostpointercapture','pointerdown','resize','visibilitychange']){
    send('pointerdown',x,y);send('pointermove',x+35,y);
    if(cancel==='resize') act(()=>{window.dispatchEvent(new Event(cancel));});
    else if(cancel==='visibilitychange') act(()=>{document.dispatchEvent(new Event(cancel));});
    else send(cancel,x,y,cancel==='pointerdown'?2:1);
    send('pointerup',x,y);
    expect(pose()).toMatchObject({yaw:0,pitch:0});
    expect(marks()).toHaveLength(0);
    expect(find(answer()).disabled).toBe(false);
  }
  send('pointerdown',x,y);send('pointermove',x-58,y);send('pointerup',x-58,y);
  expect(pose()).toMatchObject({yaw:90,pitch:0});
  send('pointerdown',x,y);send('pointerup',x,y+50);
  expect(pose().pitch).toBe(90);
  expect(marks()).toHaveLength(0);
  expect(props.onProgress).not.toHaveBeenCalled();
  press('[data-spatial-hint]');
  expect(props.onAssist).toHaveBeenCalledTimes(1);
  press(answer());
  expect(props.onCommit).toHaveBeenCalledExactlyOnceWith(false,1,0);
});

it('freezes during a hint and clears marks and view even when a revision repeats the template',()=>{
  press(turn);tap(0);
  expect(marks()).toHaveLength(1);
  tick(observeMs);
  press(answer((q.answer+1)%3));
  expect(find(turn).disabled).toBe(true);
  expect(find('[data-cargo-mark]')).toBeNull();
  expect(state().misses).toBe('1');
  tick(decomposeMs);
  expect(pose()).toMatchObject({yaw:0,pitch:0});
  expect(marks()).toHaveLength(0);
  expect(state().assisted).toBe('true');
  expect(find(answer()).disabled).toBe(true);
  expect(props.onCommit).not.toHaveBeenCalled();
});

it('accepts fresh rotate/answer touches without compatibility clicks but ignores a click echo and early hold',()=>{
  function touch(selector:string,type:string){
    const e=new MouseEvent(type,{bubbles:true,clientX:40,clientY:126,button:0,detail:1});
    Object.defineProperties(e,{pointerId:{value:7},isPrimary:{value:true},pointerType:{value:'touch'}});
    act(()=>{find(selector).dispatchEvent(e);});
  }
  vi.spyOn(find(turn),'getBoundingClientRect').mockReturnValue(rect);
  vi.spyOn(find(answer()),'getBoundingClientRect').mockReturnValue(rect);
  touch(answer(),'pointerdown'); tick(observeMs); touch(answer(),'pointerup'); touch(answer(),'click');
  expect(props.onCommit).not.toHaveBeenCalled();
  touch(turn,'pointerdown');touch(turn,'pointerup');
  expect(pose().yaw).toBe(90);
  touch(turn,'click');
  expect(pose().yaw).toBe(90);
  touch(answer(),'pointerdown');touch(answer(),'pointerup');
  expect(props.onCommit).toHaveBeenCalledExactlyOnceWith(true,4,0);
});
