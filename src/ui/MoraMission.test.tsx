// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { MoraMission, MoraResult, type MoraMissionProps } from './MoraMission';
import { createMora,moraFirst,moraSoundVoice,moraWordVoice,type MoraQuestion } from '../learning/mora';
import { sound } from '../audio/sound';

const playback=vi.hoisted(()=>({active:true}));
vi.mock('../audio/sound',()=>({sound:{get active(){return playback.active;},effect:vi.fn(),unlock:vi.fn(),stopVoice:vi.fn(),say:vi.fn(),sayChecked:vi.fn()}}));

const fixture=document.createElement('main');
let root:ReturnType<typeof createRoot>;
const solve=vi.fn(), miss=vi.fn(), practice=vi.fn(), startPractice=vi.fn(), assist=vi.fn(), onStep=vi.fn();
const draw=()=>.2;
const show=(question:MoraQuestion,options:Partial<MoraMissionProps>={})=>
  act(async()=>root.render(<MoraMission question={question} voiceAllowed reduced onStep={onStep}
    onSolve={solve} onMiss={miss} onPracticeComplete={practice} onPracticeStart={startPractice} onFirstAssist={assist} {...options}/>));
const button=(selector:string)=>fixture.querySelector<HTMLButtonElement>(selector)!;
const option=(value:string)=>button(`.mora-pick[data-option="${value}"]`);
const screen=()=>fixture.querySelector('.mission-mora')!;
const click=async (target:HTMLElement)=>{await act(async()=>target.click());};

beforeEach(()=>{
  playback.active=true;
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.mocked(sound.sayChecked).mockReset().mockResolvedValue(true);
  document.body.append(fixture);
  root=createRoot(fixture);
});
afterEach(()=>{
  act(()=>root.unmount());
  fixture.remove();
  vi.clearAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals();
});

describe('しりとりの1タップ操作',()=>{
  it('Lv1は実際の読み上げ終了まで採点を始めず、絵を押すだけで答える',async()=>{
    const q=createMora(1,draw);
    if(q.task!=='first') throw new Error('bad test question');
    let heard:(ok:boolean)=>void=()=>{};
    vi.mocked(sound.sayChecked).mockResolvedValueOnce(true).mockImplementationOnce(()=>new Promise(resolve=>{heard=resolve;}));
    await show(q);
    expect(screen().getAttribute('data-audible')).toBeNull();
    expect(option(q.answer).disabled).toBe(true);
    await click(option(q.answer));
    expect(solve).not.toHaveBeenCalled();
    await act(async()=>{heard(true);});
    expect(screen().getAttribute('data-audible')).toBe('true');
    expect(fixture.querySelectorAll('.mora-pick')).toHaveLength(2);
    expect(fixture.querySelector('.mora-lamps,.mora-confirm,.mora-sample')).toBeNull();
    expect(sound.sayChecked).toHaveBeenCalledWith(moraSoundVoice(q.sound),false,true);
    expect(sound.sayChecked).toHaveBeenCalledWith(moraWordVoice(q.answer),false,true);
    expect(option(q.answer).querySelector('.mora-picture')).not.toBeNull();
    await click(button('.mora-replay'));
    await click(option(q.answer));
    await click(option(q.answer));
    expect(solve).toHaveBeenCalledExactlyOnceWith(true,2);
    expect(assist).not.toHaveBeenCalled();
    expect(practice).not.toHaveBeenCalled();
  });

  it('Lv2は語尾の音札を選ぶ。ヒントや誤答を保存し、やり直しても初回自力にはならない',async()=>{
    const q=createMora(2,draw);
    if(q.task!=='last') throw new Error('bad test question');
    await show(q);
    expect(fixture.querySelectorAll('.mora-pick .mora-sound')).toHaveLength(2);
    expect(sound.sayChecked).toHaveBeenCalledWith(moraWordVoice(q.word),false,true);
    await click(button('.mora-hint'));
    expect(fixture.querySelector('[data-support] [data-key]')?.textContent).toBe(q.answer);
    expect(assist).toHaveBeenCalledTimes(1);
    await click(option(moraFirst(q.word)));
    await click(option(moraFirst(q.word)));
    expect(miss).toHaveBeenCalledTimes(1);
    await click(option(q.answer));
    expect(solve).toHaveBeenCalledExactlyOnceWith(false,1);
  });

  it('きそでは読み上げ中の絵を受け付け、未聴取の回答を練習にする',async()=>{
    const q=createMora(1,draw);
    if(q.task!=='first') throw Error('Expected a picture question');
    vi.mocked(sound.sayChecked).mockImplementationOnce(()=>new Promise(()=>{}));
    await show(q,{foundationKana:true});
    expect(option(q.answer).disabled).toBe(false);
    await click(option(q.answer));
    expect(practice).toHaveBeenCalledTimes(1);
    expect(solve).not.toHaveBeenCalled();
  });

  it('きその語尾札では、それぞれの音だけを再生できる',async()=>{
    const q=createMora(2,draw);
    if(q.task!=='last') throw Error('Expected a final sound question');
    await show(q,{foundationKana:true});
    const tools=fixture.querySelectorAll('.mora-sound-option button[aria-label$="の おとを きく"]');
    expect(tools).toHaveLength(2);
    await click(tools[0] as HTMLElement);
    expect(sound.say).toHaveBeenCalledWith(moraSoundVoice(q.choices[0]));
    expect(solve).not.toHaveBeenCalled();
    await click(option(q.answer));
    expect(solve).toHaveBeenCalledExactlyOnceWith(false,1);
  });

  it('音声の未取得を無音練習に切り替え、後から音が戻っても同じ問題を採点しない',async()=>{
    const q=createMora(3,draw);
    if(q.task!=='chain') throw new Error('bad test question');
    vi.mocked(sound.sayChecked).mockResolvedValueOnce(false);
    await show(q);
    expect(screen().getAttribute('data-practice')).toBe('true');
    expect(startPractice).toHaveBeenCalledTimes(1);
    expect(option(q.route[1]).getAttribute('data-guide')).toBe('true');
    await show(q,{voiceAllowed:false});
    await show(q,{voiceAllowed:true});
    expect(screen().getAttribute('data-audible')).toBeNull();
    await click(option(q.route[1]));
    expect(fixture.querySelector('.mora-bridge[data-linked]')?.textContent).toBe(moraFirst(q.route[1]));
    expect(solve).not.toHaveBeenCalled();
    expect(practice).toHaveBeenCalledTimes(1);
  });

  it('ブラウザが自動音声をまだ有効にしていない場合だけ、絵を開く前に再試聴できる',async()=>{
    const q=createMora(1,draw);
    if(q.task!=='first') throw new Error('bad test question');
    playback.active=false;
    vi.mocked(sound.sayChecked).mockResolvedValueOnce(false);
    await show(q);
    expect(screen().getAttribute('data-practice')).toBeNull();
    expect(fixture.textContent).toContain('えで れんしゅう');
    expect(option(q.answer).disabled).toBe(true);
    playback.active=true;
    await click(button('.mora-replay'));
    expect(screen().getAttribute('data-audible')).toBe('true');
    await click(option(q.answer));
    expect(solve).toHaveBeenCalledExactlyOnceWith(true,2);
    expect(startPractice).not.toHaveBeenCalled();
  });

  it('再生が停止したままでも練習に進め、後で古い再生が完了しても採点しない',async()=>{
    const q=createMora(1,draw);
    let heard:(ok:boolean)=>void=()=>{};
    vi.mocked(sound.sayChecked).mockImplementationOnce(()=>new Promise(resolve=>{heard=resolve;}));
    await show(q);
    expect(screen().getAttribute('data-practice')).toBeNull();
    await act(async()=>{vi.advanceTimersByTime(6500);});
    await act(async()=>{heard(true);});
    expect(screen().getAttribute('data-practice')).toBe('true');
    expect(screen().getAttribute('data-audible')).toBeNull();
  });

  it('Lv4は3枚ずつ、1駅目を保存しても試行を加算せず、復元時は2駅目から続く',async()=>{
    const q=createMora(4,draw);
    if(q.level!==4) throw new Error('bad test question');
    await show(q);
    expect(fixture.querySelectorAll('.mora-pick')).toHaveLength(3);
    expect(option(q.route[2])).toBeNull();
    expect(fixture.querySelectorAll('.mora-station[data-placed]')).toHaveLength(1);
    await click(option(q.route[1]));
    expect(onStep).toHaveBeenCalledExactlyOnceWith(1);
    expect(solve).not.toHaveBeenCalled();
    expect(screen().getAttribute('data-step')).toBe('2');
    expect(fixture.querySelectorAll('.mora-station[data-placed]')).toHaveLength(2);
    expect(fixture.querySelectorAll('.mora-pick')).toHaveLength(3);
    act(()=>root.unmount());
    root=createRoot(fixture);
    await show(q,{initialStep:1,assisted:true});
    expect(screen().getAttribute('data-step')).toBe('2');
    await click(option(q.route[2]));
    expect(fixture.querySelectorAll('.mora-station[data-placed]')).toHaveLength(3);
    expect(Array.from(fixture.querySelectorAll('.mora-bridge[data-linked]'),node=>node.textContent))
      .toEqual(q.route.slice(1).map(moraFirst));
    expect(onStep).toHaveBeenCalledTimes(1);
    expect(solve).toHaveBeenCalledExactlyOnceWith(false,1);
  });
  it('回答済みの三駅を操作のない結果画面として描く',async()=>{
    const q=createMora(4,draw);
    if(q.level!==4) throw new Error('bad test question');
    await act(async()=>root.render(<MoraResult question={q}/>));
    expect(fixture.querySelectorAll('.mora-station[data-placed]')).toHaveLength(3);
    expect(fixture.querySelectorAll('.mora-bridge[data-linked]')).toHaveLength(2);
    expect(fixture.querySelectorAll('.tap')).toHaveLength(0);
    expect(sound.sayChecked).not.toHaveBeenCalled();
  });

});
