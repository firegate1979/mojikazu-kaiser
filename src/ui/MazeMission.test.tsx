// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { MazeMission,mazeIdleMs } from './MazeMission';
import { createMaze,mazeAt,mazePath, type MazeProgress } from '../learning/maze';

vi.mock('../audio/sound',()=>({sound:{
  say:vi.fn(),effect:vi.fn(),startLaser:vi.fn(),stopLaser:vi.fn(),laserPitch:vi.fn(),
}}));
const q=createMaze(1,()=>.1261);
const onward=(from:number,to:number)=>to===from-1 ? 'ArrowLeft' : to===from+1 ? 'ArrowRight'
  : to===from-q.cols ? 'ArrowUp' : 'ArrowDown';
const host=document.createElement('main');
const view=()=>host.querySelector<HTMLElement>('[data-screen=maze]')!;
const svg=()=>host.querySelector<SVGSVGElement>('svg[aria-label="めいろ"]')!;
let root:ReturnType<typeof createRoot>;
let solve=vi.fn<(first:boolean,energy:1|2|4)=>void>();
let miss=vi.fn<()=>void>();
let save=vi.fn<(progress:MazeProgress)=>void>();

function start(progress?:MazeProgress,expedition=true) {
  act(()=>root.render(<MazeMission question={q} reduced onSolve={solve} onMiss={miss}
    mazeProgress={progress} onMazeProgress={expedition ? save : undefined}/>));
}
function clearView() { act(()=>root.render(null)); }
function hop(from:number,to:number) {
  act(()=>svg().dispatchEvent(new KeyboardEvent('keydown',{key:onward(from,to),bubbles:true,cancelable:true})));
}
function travel(path:readonly number[]) {
  path.slice(1).forEach((next,i)=>hop(path[i],next));
}
const lastSave=()=>save.mock.lastCall?.[0];

beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  document.body.append(host);
  root=createRoot(host);
  solve=vi.fn(); miss=vi.fn(); save=vi.fn();
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Board v3 の迷路チェックポイント',()=>{
  it('キーボードで星を拾う→その位置から再開→ゴールを一度だけ、勝ったsnapshotは書かない',()=>{
    start();
    expect(svg().getAttribute('tabindex')).toBe('0');
    const at=q.path.findIndex(cell=>q.items[cell]?.t==='star');
    travel(q.path.slice(0,at+1));
    const before=JSON.parse(JSON.stringify(lastSave()));
    expect(before.state.stars).toEqual([q.path[at]]);
    expect(before.assisted).toBe(false);
    clearView();
    start(before);
    expect(view().dataset.cell).toBe(String(q.path[at]));
    expect(view().querySelector('.maze-meter')?.textContent).toContain('1/2');
    travel(q.path.slice(at));
    expect(view().dataset.won).toBe('true');
    expect(solve).toHaveBeenCalledExactlyOnceWith(true,4);
    expect(lastSave()?.state.won).toBe(false);
    hop(q.goal,q.path.at(-2)!);
    expect(solve).toHaveBeenCalledTimes(1);
    expect(miss).not.toHaveBeenCalled();
  });

  it('ヒントはリロードで消えず、道を間違えない場合でもイッパツ扱いにしない',()=>{
    start();
    act(()=>vi.advanceTimersByTime(mazeIdleMs));
    const before=lastSave()!;
    expect(before.assisted).toBe(true);
    clearView();
    start(before);
    travel(q.path);
    expect(solve).toHaveBeenCalledExactlyOnceWith(false,1);
    expect(miss).not.toHaveBeenCalled();
  });

  it('行き止まりの回数と位置を復元。未完の間だけ親へ送る',()=>{
    start();
    const dead=mazePath(q,q.start,q.dead[0])!;
    travel(dead);
    expect(miss).toHaveBeenCalledTimes(1);
    expect(lastSave()?.state.bumps).toBe(1);
    const before=lastSave()!;
    expect(mazeAt(before.state)).toBe(q.dead[0]);
    clearView();
    start(before);
    expect(view().dataset.bumps).toBe('1');
    const through=mazePath(q,q.dead[0],q.goal)!;
    travel(through);
    expect(solve).toHaveBeenCalledExactlyOnceWith(false,1);
  });

  it('チェックポイントを使わない旧画面は従来のまま',()=>{
    start(undefined,false);
    expect(svg().getAttribute('tabindex')).toBeNull();
    hop(q.start,q.path[1]);
    expect(view().dataset.cell).toBe(String(q.start));
    expect(save).not.toHaveBeenCalled();
  });
});
