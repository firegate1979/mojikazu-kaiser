// @vitest-environment jsdom
import { act, StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sound } from '../audio/sound';
import { createMemory } from '../learning/memory';
import { createMaze } from '../learning/maze';
import { createShape } from '../learning/shapes';
import { createDots } from '../learning/dots';
import { createTangram } from '../learning/tangram';
import { createOrder } from '../learning/scan';
import type { BrainQuestion } from '../learning/brain';
import { AnswerScaffold, type ScaffoldState } from './AnswerScaffold';
import { BoardTurntable } from './BoardTurntable';
import { BrainMission } from './BrainMission';
import { Mission } from './Mission';

vi.mock('../audio/sound',()=>({sound:{
  say:vi.fn(), playStory:vi.fn(), cancelStory:vi.fn(), effect:vi.fn(),
  core:vi.fn(), coreOff:vi.fn(), stopLaser:vi.fn(),
}}));

const host = document.createElement('main');
let root:ReturnType<typeof createRoot>;
const solve=vi.fn(),miss=vi.fn(),save=vi.fn<(s:ScaffoldState)=>void>();
const props={onSolve:solve,onMiss:miss,reduced:true};
const el=<T extends HTMLElement=HTMLButtonElement,>(selector:string)=>host.querySelector<T>(selector)!;
const gate=()=>el('[data-answer-scaffold]').dataset;
const click=(selector:string)=>act(()=>el(selector).click());
const tick=(ms:number)=>act(()=>vi.advanceTimersByTime(ms));
const q={kind:'count' as const,value:3,skin:'belt' as const,options:[2,3,4],prompt:'いくつ？',voice:'いくつ？'};
const read={kind:'read' as const,value:'あ',options:['あ','い','う'],support:false,prompt:'きこう',voice:'あ'};
const choices=()=>[...host.querySelectorAll<HTMLButtonElement>('.choice')];
function Slot({initial}: {initial?:Partial<ScaffoldState>}) {
  const [revision,setRevision]=useState(initial?.revision??0);
  const shown=revision ? {...q,value:4} : q;
  return <AnswerScaffold question={shown} initial={initial} onChange={state=>{save(state);setRevision(state.revision);}}>
    <Mission key={revision} question={shown} {...props} voiceAllowed/>
  </AnswerScaffold>;
}
function brain(question:BrainQuestion,revision=0) {
  act(()=>root.render(<AnswerScaffold question={question} initial={{revision}} onChange={save}>
    <BrainMission question={question} {...props}/>
  </AnswerScaffold>));
}
beforeEach(()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.useFakeTimers();
  document.body.append(host);
  root=createRoot(host);
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe('ひとつの駅の回答権',()=>{
  it('観察中の送信を拒否し、同じイベント列の別解も同期的に止める。新問は初回成功でも通常チャージ',()=>{
    act(()=>root.render(<StrictMode><Slot/></StrictMode>));
    tick(999);
    expect(gate().phase).toBe('observing');
    expect(choices().every(b=>b.disabled)).toBe(true);
    click('.choice');
    expect(miss).not.toHaveBeenCalled();
    tick(1);
    expect(gate().phase).toBe('ready');
    act(()=>choices().forEach(b=>b.click()));
    expect(miss).toHaveBeenCalledTimes(1);
    expect(solve).not.toHaveBeenCalled();
    expect(gate().phase).toBe('hint');
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({revision:0,misses:1,assisted:true,hinting:true}));
    expect(el('[data-answer-hint]')).toBeTruthy();
    expect(el('.glow,.gold,.tried,.frame-hint')).toBeNull();
    tick(1999);
    expect(choices().every(b=>b.disabled)).toBe(true);
    tick(1);
    expect(gate().phase).toBe('observing');
    expect(gate().revision).toBe('1');
    expect(choices().map(b=>b.textContent)).toEqual(['3','4','2']);
    expect(q.options).toEqual([2,3,4]);
    tick(1000);
    act(()=>{el('[aria-label="4"]').click();el('[aria-label="4"]').click();});
    expect(solve).toHaveBeenCalledExactlyOnceWith(true,1);
    expect(gate().phase).toBe('done');
  });
  it('明示ヒントは誤答にしない。途中で再読込しても分解と観察を飛ばせない',()=>{
    act(()=>root.render(<Slot/>));
    tick(1000);
    click('[data-answer-help]');
    const checkpoint=save.mock.lastCall![0];
    expect(checkpoint).toMatchObject({misses:0,assisted:true,hinting:true});
    tick(1500);
    act(()=>root.render(<Slot key="reload" initial={checkpoint}/>));
    tick(500);
    expect(save).toHaveBeenCalledTimes(1);
    expect(gate().phase).toBe('hint');
    tick(1500);
    expect(save.mock.lastCall![0]).toMatchObject({revision:1,misses:0,assisted:true,hinting:false});
    tick(1000);
    expect(gate().phase).toBe('ready');
    expect(miss).not.toHaveBeenCalled();
  });
  it('途中で画面を離れたヒントは次のパイロットの回答を更新しない',()=>{
    act(()=>root.render(<Slot key="ao"/>));
    tick(1000);
    click('.choice');
    act(()=>root.render(<Slot key="riku"/>));
    tick(3000);
    expect(gate().revision).toBe('0');
    expect(gate().assisted).toBe('false');
    expect(save).toHaveBeenCalledTimes(1);
    click('[aria-label="3"]');
    expect(solve).toHaveBeenCalledExactlyOnceWith(true,4);
  });
  it('装填はいつでも編集、発射だけ観察後。正しい数の待機合図を出さない',()=>{
    const load={...q,kind:'load' as const};
    act(()=>root.render(<AnswerScaffold question={load} onChange={save}>
      <Mission question={load} {...props} onLoadMiss={miss} voiceAllowed/>
    </AnswerScaffold>));
    tick(300);
    [1,2,3].forEach(i=>click('[aria-label="コア '+i+'"]'));
    expect(host.querySelectorAll('.charge-core.lit')).toHaveLength(3);
    expect(el('.charge-launch').disabled).toBe(true);
    expect(el('.charge-core.guide,.charge-launch.ready')).toBeNull();
    tick(700);
    click('.charge-launch');
    expect(solve).toHaveBeenCalledExactlyOnceWith(true,4);
  });
  it('回転操作は観察中でも可。はめるだけを保護',()=>{
    const shape={...createShape(3,()=>.28),target:'L@90'};
    act(()=>root.render(<AnswerScaffold question={shape}>
      <BoardTurntable question={shape} {...props}/>
    </AnswerScaffold>));
    click('[data-turntable-right]');
    expect(el('[data-turntable]').dataset.turntableAngle).toBe('90');
    expect(el('[data-turntable-fit]').disabled).toBe(true);
    tick(1000);
    click('[data-turntable-fit]');
    expect(solve).toHaveBeenCalledExactlyOnceWith(true,4);
  });
  it.each([.2,.8])('回転・鏡の正解ゴーストを見せない（種 %s）',seed=>{
    brain(createShape(3,()=>seed));
    expect(el('.shape-ghost')).toBeNull();
    tick(1000);
    if(el('[data-turntable-dial]')) {
      expect(el('.choice,[data-correct],.turn-ghost')).toBeNull();
      click('[data-turntable-dial]'); // 45° cannot match this upright socket
      click('[data-turntable-fit]');
    } else click('.choice:not(:has([data-correct]))');
    expect(gate().phase).toBe('hint');
    expect(el('.shape-ghost,.glow,.tried')).toBeNull();
  });
  it('右隣を手で教えず、位置に意味のある問題は選択肢だけをずらさない',()=>{
    const order=createOrder(3,()=>.12);
    brain(order,1);
    expect(order.from).toBe('right');
    expect(el('.kaiser-hand,.kaiser-point')).toBeNull();
    tick(1000);
    act(()=>el('.scan-kaiser').nextElementSibling!.dispatchEvent(new MouseEvent('click',{bubbles:true})));
    expect(solve).toHaveBeenCalledOnce();
  });
});

describe('音の実再生と、視覚練習の区別',()=>{
  it('聴取課題はクリップ終了まで待ち、再生失敗は見本を出して練習だけにする',async()=>{
    let complete!:(ok:boolean)=>void;
    vi.mocked(sound.playStory).mockImplementation(()=>new Promise(resolve=>{complete=resolve;}));
    act(()=>root.render(<AnswerScaffold question={read} onChange={save}>
      <Mission question={read} voiceAllowed {...props}/>
    </AnswerScaffold>));
    tick(5000);
    expect(el('.letter-display strong').textContent).toBe('?');
    expect(choices().every(b=>b.disabled)).toBe(true);
    expect(el('[data-answer-help]')).toBeNull();
    await act(async()=>complete(false));
    expect(save.mock.lastCall![0].practiceOnly).toBe(true);
    expect(el('.letter-display strong').textContent).toBe('あ');
    click('[aria-label="あ"]');
    expect(solve).toHaveBeenCalledExactlyOnceWith(false,1);
  });
  it('見本ありの「よむ」は消音でも通常の照合課題',()=>{
    const visual={...read,support:true};
    act(()=>root.render(<AnswerScaffold question={visual} onChange={save}>
      <Mission question={visual} voiceAllowed={false} {...props}/>
    </AnswerScaffold>));
    tick(1000);
    click('[aria-label="あ"]');
    expect(sound.playStory).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(solve).toHaveBeenCalledExactlyOnceWith(true,4);
  });
  it.each([false,true])('色の記憶は録音完了後のみ聴取成果。再生不可なら色の見本を出す（再生 %s）',async ok=>{
    let complete!:(played:boolean)=>void;
    vi.mocked(sound.playStory).mockImplementation(()=>new Promise(resolve=>{complete=resolve;}));
    const memory=createMemory(2,()=>.2);
    brain(memory);
    tick(8000);
    expect(el('.mission-memory').dataset.phase).toBe('show');
    expect(el('.memory-chips')).toBeNull();
    await act(async()=>complete(ok));
    if (!ok) {
      expect(el('.memory-chips')).toBeTruthy();
      expect(save.mock.lastCall![0].practiceOnly).toBe(true);
      tick(2000);
    } else expect(save).not.toHaveBeenCalled();
    expect(el('.mission-memory').dataset.phase).toBe('input');
    memory.lit.forEach(i=>click('[aria-label="パネル '+(i+1)+'"]'));
    expect(solve).toHaveBeenCalledExactlyOnceWith(ok,ok?4:1);
  });
});

describe('連続操作は止めず、本当に使った支援を記録',()=>{
  it('キーで迷路を解くだけなら支援にならない',()=>{
    const maze=createMaze(1,()=>.1261);
    brain(maze);
    const svg=el('svg[aria-label="めいろ"]');
    maze.path.slice(1).forEach((next,i)=>{
      const delta=next-maze.path[i];
      const key=delta===1?'ArrowRight':delta===-1?'ArrowLeft':delta<0?'ArrowUp':'ArrowDown';
      act(()=>svg.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true})));
    });
    expect(save).not.toHaveBeenCalled();
    expect(solve).toHaveBeenCalledExactlyOnceWith(true,4);
  });
  it('無支援の点つなぎで自動の次点表示が出た時だけ支援にする',()=>{
    brain({...createDots(2,()=>.31),assist:2});
    tick(2999);
    expect(el('.dot.next,.dot-label.next')).toBeNull();
    expect(save).not.toHaveBeenCalled();
    tick(1);
    expect(save.mock.lastCall![0]).toMatchObject({assisted:true,misses:0,revision:0});
    expect(el('.dot.pulse')).toBeTruthy();
  });
  it('タングラムの自動配置も置き先の角度に合わせ、同一の盤面で続行する',()=>{
    const puzzle={...createTangram(4,()=>.3),guide:false};
    brain(puzzle);
    for (let i=0;i<3;i++) click('.hint-button');
    const slot=JSON.parse(el('.tangram-board').dataset.slots!)[0];
    expect(Number(el('.tangram-piece.placed').dataset.rot)).toBe((slot.rot+360)%360);
    expect(gate()).toMatchObject({assisted:'true',misses:'0',revision:'0'});
    expect(solve).not.toHaveBeenCalled();
  });
});
