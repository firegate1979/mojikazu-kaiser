// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initialRobot } from '../game/save';
import {
  createBridgeQuestion, createCameraQuestion, editBridge, type BlockColor, type BridgeQuestion,
} from '../learning/spatial';
import { SpatialMission, type SpatialMissionProgress } from './SpatialMission';
import { createCargoQuestion } from '../learning/spatialCargo';
import { sound } from '../audio/sound';
import { voiceIds } from '../audio/voice';
import { quantityLines } from '../audio/lines';

vi.mock('../audio/sound', () => ({sound:{ say:vi.fn(), effect:vi.fn() }}));
vi.mock('../three/SpatialStage3D', () => ({
  SpatialPresentation: ({view,inspectPlane,observerPlane,focusCell,solved,onRevealComplete}:{
    view:string;inspectPlane?:string;observerPlane?:string;focusCell?:number;solved:boolean;onRevealComplete?:()=>void;
  }) => <div data-art={view} data-inspect={inspectPlane} data-observer-plane={observerPlane} data-focused-cell={focusCell} data-art-solved={solved}>
    <button type="button" data-test-reveal-ready="" onClick={onRevealComplete}/>
  </div>,
  SpatialSvg: () => <svg data-reference-art=""/>,
}));

let root: ReturnType<typeof createRoot>;
let host: HTMLDivElement;
const find = <T extends HTMLElement = HTMLElement>(s:string) => host.querySelector<T>(s)!;
const press = (s:string) => act(() => find<HTMLButtonElement>(s).click());
const tick = (time:number) => act(() => { vi.advanceTimersByTime(time); });
const getPhase = () => find('.spatial-mission').dataset.spatialPhase;
const cell = (i:number) => `[data-spatial-cell="${i}"]`;
const tool = (verb:string) => `[data-bridge-tool="${verb}"]`;
const useColor = (color:BlockColor) => press(`[data-block-color="${color}"]`);
const editToTarget = (q:BridgeQuestion) => {
  q.target.stacks.forEach((target,i) => {
    const initial = Number(find(cell(i)).dataset.height);
    for(const color of target.slice(initial)) {
      useColor(color);
      press(cell(i));
    }
  });
};
const mount = (q:Parameters<typeof SpatialMission>[0]['question'], options:{
  reduced?:boolean;progress?:SpatialMissionProgress;voice?:boolean;foundationNumbers?:boolean;
} = {}) => {
  const calls = { onSolve:vi.fn(), onCommit:vi.fn(), onAssist:vi.fn(), onProgress:vi.fn() };
  act(() => root.render(<SpatialMission question={q} robot={initialRobot} stars={1} reduced={options.reduced ?? false}
    voiceAllowed={options.voice??false} foundationNumbers={options.foundationNumbers} progress={options.progress} {...calls}/>));
  return calls;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

it.each([
  {voice:true,foundationNumbers:true},
  {voice:true,foundationNumbers:false},
  {voice:false,foundationNumbers:true},
])('queues the cargo number before praise with number foundation and voice enabled (%o)',options=>{
  const q=createCargoQuestion(4,()=>0);
  const name=quantityLines.name(q.choices[q.answer]);
  expect(voiceIds(name)).toBeDefined();
  const calls=mount(q,options);
  press(`[data-spatial-choice="${(q.answer+1)%q.choices.length}"]`);
  expect(sound.say).not.toHaveBeenCalled();
  press(`[data-spatial-choice="${q.answer}"]`);
  expect(calls.onCommit).toHaveBeenCalledTimes(1);
  expect(vi.mocked(sound.say).mock.calls).toEqual(!options.voice ? [] :
    options.foundationNumbers ? [[name],[q.win,true]] : [[q.win]]);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('はしを なおそう', () => {
  it('同じ高さの違う色を直せる。固定の土台はとれず、やり直しで減点しない', () => {
    const q = createBridgeQuestion(4, () => 0);
    const calls = mount(q);
    const fixed = q.initial.stacks.findIndex(s => s.length > 0);
    const needed = q.target.stacks.findIndex((s,i) => s.length > q.initial.stacks[i].length);
    expect(find('[data-bridge-reference]')).not.toBeNull();
    expect(find<HTMLButtonElement>(tool('check')).disabled).toBe(true);
    press(tool('remove'));
    press(cell(fixed));
    expect(calls.onProgress).not.toHaveBeenCalled();
    expect(find(cell(fixed)).dataset.height).toBe(String(q.initial.stacks[fixed].length));
    const actual = q.target.stacks[needed][q.initial.stacks[needed].length];
    const wrong = q.palette.find(c => c !== actual)!;
    useColor(wrong); press(cell(needed));
    expect(find(cell(needed)).dataset.topColor).toBe(wrong);
    expect(find<HTMLButtonElement>(tool('check')).disabled).toBe(false);
    expect(find('.spatial-mission').hasAttribute('data-matched')).toBe(false);
    press(tool('undo'));
    expect(find(cell(needed)).dataset.height).toBe(String(q.initial.stacks[needed].length));
    useColor(wrong); press(cell(needed));
    press(tool('remove')); press(cell(needed));
    editToTarget(q);
    expect(find('.spatial-mission').hasAttribute('data-matched')).toBe(false);
    expect(find('.spatial-feedback').textContent).toBe('');
    expect(find<HTMLButtonElement>(tool('check')).disabled).toBe(false);
    press(tool('check')); press(tool('check'));
    expect(getPhase()).toBe('reveal');
    expect(calls.onAssist).not.toHaveBeenCalled();
    expect(calls.onCommit).toHaveBeenCalledExactlyOnceWith(true,4,0);
    expect(calls.onSolve).not.toHaveBeenCalled();
    tick(1600);
    expect(calls.onSolve).not.toHaveBeenCalled();
    press('[data-test-reveal-ready]');
    tick(80);
    press('[data-test-reveal-ready]');
    tick(79);
    expect(calls.onSolve).not.toHaveBeenCalled();
    tick(1);
    expect(calls.onSolve).toHaveBeenCalledExactlyOnceWith(true,4,0);
  });

  it('不正解でも送信でき、同じ配置の連打は数えず、再開・修正後も初見扱いしない', () => {
    const q = createBridgeQuestion(4, () => 0);
    const calls = mount(q);
    const index = q.target.stacks.findIndex((s,i) => s.length > q.initial.stacks[i].length);
    const need = q.target.stacks[index][q.initial.stacks[index].length];
    useColor(q.palette.find(c => c !== need)!);
    press(cell(index));
    expect(calls.onProgress.mock.lastCall![0].wrong).toBeUndefined();
    press(tool('check')); press(tool('check'));
    const progress = calls.onProgress.mock.lastCall![0];
    expect(progress.wrong).toBe(1);
    expect(calls.onProgress).toHaveBeenCalledTimes(2);
    expect(calls.onCommit).not.toHaveBeenCalled();
    expect(getPhase()).toBe('play');
    act(() => root.render(null));
    const resumed = mount(q, {progress});
    press(tool('remove')); press(cell(index));
    editToTarget(q);
    press(tool('check'));
    expect(resumed.onCommit).toHaveBeenCalledExactlyOnceWith(false,2,1);
  });

  it('同じ問題だけ積み木とヒントを復元し、ヒントは何度押しても初回だけ記録', () => {
    const q = createBridgeQuestion(4, () => .29);
    const first = q.target.stacks.findIndex((s,i) => s.length > q.initial.stacks[i].length);
    const color = q.target.stacks[first][q.initial.stacks[first].length];
    const house = editBridge(q,q.initial,first,{type:'place',color});
    const calls = mount(q,{ progress:{id:q.id,house}, reduced:true });
    expect(find(cell(first)).dataset.height).toBe(String(house.stacks[first].length));
    press('[data-spatial-hint]'); press('[data-spatial-hint]');
    expect(calls.onAssist).toHaveBeenCalledTimes(1);
    expect(calls.onProgress).toHaveBeenLastCalledWith({id:q.id,house,assisted:true});
    const focused = find('[data-art]').dataset.focusedCell;
    expect(find(cell(Number(focused))).dataset.spatialHighlight).toBe('true');
    editToTarget(q); press(tool('check'));
    expect(calls.onCommit).toHaveBeenCalledExactlyOnceWith(false,1,0);
    press('[data-test-reveal-ready]');
    tick(160);
    expect(calls.onSolve).toHaveBeenCalledTimes(1);
  });
});

describe('えきの カメラ', () => {
  it('3方向はのぞける。正解してから実際の投影に切り替え、結果を一度だけ保存', () => {
    const q = createCameraQuestion(4, () => .19);
    const calls = mount(q,{ reduced:true });
    expect(host.querySelectorAll('[data-spatial-plane]')).toHaveLength(3);
    expect(host.querySelectorAll('[data-spatial-choice]')).toHaveLength(3);
    expect(find('[data-art]').dataset.observerPlane).toBe(q.plane);
    const other = q.planes.find(p => p !== q.plane)!;
    press(`[data-spatial-plane="${other}"]`);
    expect(find('[data-art]').dataset).toMatchObject({art:'iso',inspect:other,observerPlane:q.plane});
    expect(calls.onProgress).toHaveBeenLastCalledWith(expect.objectContaining({id:q.id,plane:other}));
    const wrong = (q.answer+1)%q.choices.length;
    press(`[data-spatial-choice="${wrong}"]`);
    press(`[data-spatial-choice="${wrong}"]`);
    expect(calls.onCommit).not.toHaveBeenCalled();
    expect(calls.onProgress).toHaveBeenLastCalledWith(expect.objectContaining({wrong:1}));
    press(`[data-spatial-choice="${q.answer}"]`);
    expect(getPhase()).toBe('reveal');
    expect(find('[data-art]').dataset.art).toBe(q.plane);
    expect(find('[data-art]').dataset.observerPlane).toBe(q.plane);
    expect(calls.onCommit).toHaveBeenCalledExactlyOnceWith(false,2,1);
    expect(calls.onSolve).not.toHaveBeenCalled();
    // The old 700ms timer would have discarded this slow renderer.
    tick(2150);
    expect(calls.onSolve).not.toHaveBeenCalled();
    expect(getPhase()).toBe('reveal');
    press('[data-test-reveal-ready]');
    tick(159);
    expect(calls.onSolve).not.toHaveBeenCalled();
    tick(1);
    expect(calls.onSolve).toHaveBeenCalledExactlyOnceWith(false,2,1);
  });

  it('リロードのために先に答えを保存。途中で閉じても旧タイマーから次へ進めない', () => {
    const q = createCameraQuestion(1, () => .29);
    const calls = mount(q,{ progress:{id:'someone-else',wrong:2,assisted:true,plane:'right'} });
    expect(find('[data-art]').dataset.inspect).toBe(q.plane);
    expect(host.querySelectorAll('[data-spatial-choice]')).toHaveLength(2);
    press(`[data-spatial-choice="${q.answer}"]`);
    expect(calls.onCommit).toHaveBeenCalledExactlyOnceWith(true,4,0);
    act(() => root.render(null));
    tick(4900);
    expect(calls.onSolve).not.toHaveBeenCalled();
  });

  it('描画が止まった場合も5秒以内に保存済みの答えを一度だけ渡す', () => {
    const q = createCameraQuestion(4, () => .19);
    const calls = mount(q);
    press('[data-test-reveal-ready]'); // A loading/unsolved view is not a reveal.
    press(`[data-spatial-choice="${q.answer}"]`);
    expect(calls.onCommit).toHaveBeenCalledExactlyOnceWith(true,4,0);
    tick(4599);
    expect(calls.onSolve).not.toHaveBeenCalled();
    tick(1);
    expect(find('[data-spatial-watchdog][data-spatial-view]')?.dataset.spatialView).toBe(q.plane);
    expect(calls.onSolve).not.toHaveBeenCalled();
    tick(319);
    expect(calls.onSolve).not.toHaveBeenCalled();
    tick(1);
    expect(calls.onSolve).toHaveBeenCalledExactlyOnceWith(true,4,0);
  });
});

describe('v9.3 bridge direct manipulation',()=>{
  it('accepts a touch release inside the check button once, even without a click after a drag',()=>{
    const q=createBridgeQuestion(1,()=>0);
    const calls=mount(q);
    editToTarget(q);
    const button=find(tool('check'));
    vi.spyOn(button,'getBoundingClientRect').mockReturnValue(new DOMRect(10,10,80,40));
    function release(x:number) {
      const event=new MouseEvent('pointerup',{bubbles:true,clientX:x,clientY:20});
      Object.defineProperties(event,{pointerType:{value:'touch'},isPrimary:{value:true}});
      act(()=>{button.dispatchEvent(event);});
    }
    release(100);
    expect(calls.onCommit).not.toHaveBeenCalled();
    release(20);
    expect(calls.onCommit).toHaveBeenCalledExactlyOnceWith(true,4,0);
    press(tool('check'));
    expect(calls.onCommit).toHaveBeenCalledTimes(1);
  });

  it('keeps drops transactional across touch cancellation, occupied bases and compatibility clicks',()=>{
    const q=createBridgeQuestion(4,()=>0);
    const callbacks=mount(q);
    const rack=find('[data-block-color="'+q.palette[0]+'"]');
    const grid=find('.bridge-slots');
    [...grid.querySelectorAll('.bridge-slot')].forEach((slot,i)=>{
      vi.spyOn(slot,'getBoundingClientRect').mockReturnValue(new DOMRect(i%3*100+4,Math.floor(i/3)*100+4,92,92));
    });
    const send=(target:HTMLElement,type:string,x:number,y:number)=>{
      const evt=new MouseEvent(type,{bubbles:true,clientX:x,clientY:y,button:0,detail:1});
      Object.defineProperty(evt,'pointerId',{value:1});
      act(()=>{ target.dispatchEvent(evt); });
    };
    // The upper-left position on screen belongs to the back row, index 3.
    expect(q.initial.stacks[3]).toEqual([]);
    send(rack,'pointerdown',30,250);
    send(rack,'pointermove',50,50);
    expect(find(cell(3)).dataset.bridgeHover).toBe('true');
    expect(document.querySelector('[data-bridge-ghost]')).toBeTruthy();
    send(rack,'pointercancel',50,50);
    expect(document.querySelector('[data-bridge-ghost]')).toBeNull();
    expect(callbacks.onProgress).not.toHaveBeenCalled();
    send(rack,'pointerdown',30,250);
    send(rack,'pointermove',100,50);
    send(rack,'pointerup',100,50);
    expect(callbacks.onProgress).not.toHaveBeenCalled();
    send(rack,'pointerdown',30,250);
    send(rack,'pointermove',50,50);
    send(rack,'pointerup',50,50);
    send(rack,'click',50,50);
    expect(rack.getAttribute('aria-pressed')).toBe('false');
    expect(find(cell(3)).dataset.height).toBe('1');
    const loose=find(cell(3));
    send(loose,'pointerdown',50,50);send(loose,'pointermove',-60,50);
    send(loose,'pointerup',-60,50);send(loose,'click',-60,50);
    expect(callbacks.onProgress).toHaveBeenCalledTimes(1);
    expect(find(cell(3)).dataset.height).toBe('1');
    send(loose,'pointerdown',50,50);
    send(loose,'pointermove',150,150);
    send(loose,'pointerup',150,150);
    send(loose,'click',150,150);
    expect(callbacks.onProgress).toHaveBeenCalledTimes(2);
    expect(find(cell(3)).dataset.height).toBe('0');
    expect(find(cell(1)).dataset.height).toBe('2');
    press(tool('undo'));
    expect(find(cell(3)).dataset.height).toBe('1');
    expect(find(cell(1)).dataset.height).toBe('1');
    // A rapid tap after dragging can arrive without a compatibility click.
    send(loose,'pointerdown',50,50);
    send(loose,'pointerup',50,50);
    expect(find(cell(3)).dataset.height).toBe('0');
    send(loose,'click',50,50); // if delivered, must not replace the brick
    expect(find(cell(3)).dataset.height).toBe('0');
    expect(callbacks.onProgress.mock.lastCall![0].house).toEqual(q.initial);
    expect(callbacks.onCommit).not.toHaveBeenCalled();
    expect(callbacks.onAssist).not.toHaveBeenCalled();
  });
});
