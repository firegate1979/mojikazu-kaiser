// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { MoraMission } from './MoraMission';
import { createMora,moraFirst,moraParts,moraSoundVoice,moraWordVoice,type MoraQuestion } from '../learning/mora';
import { sound } from '../audio/sound';

vi.mock('../audio/sound',()=>({sound:{effect:vi.fn(),unlock:vi.fn(),stopVoice:vi.fn(),sayChecked:vi.fn()}}));

const fixture=document.createElement('main');
let root:ReturnType<typeof createRoot>;
let solve=vi.fn(), miss=vi.fn(), practice=vi.fn(), startPractice=vi.fn(), assist=vi.fn();
const draw=()=>.2;
const show=(question:MoraQuestion,voiceAllowed=true,assisted=false,practiceOnly=false)=>
  act(()=>root.render(<MoraMission {...{question,voiceAllowed,assisted,practiceOnly}} reduced
    onSolve={solve} onMiss={miss} onPracticeComplete={practice} onPracticeStart={startPractice} onFirstAssist={assist}/>));
const button=(label:string)=>fixture.querySelector<HTMLButtonElement>('[aria-label="'+label+'"]')!;
const click=async (label:string)=>{await act(async()=>button(label).click());};
const finishFeedback=async()=>{await act(async()=>{vi.advanceTimersByTime(500);});};
const taps=async (n:number)=>{for(let i=0;i<n;i++) await click('ランプを ひとつ つける');};

beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.mocked(sound.sayChecked).mockReset().mockResolvedValue(true);
  solve=vi.fn(); miss=vi.fn(); practice=vi.fn(); startPractice=vi.fn(); assist=vi.fn();
  document.body.append(fixture);
  root=createRoot(fixture);
});
afterEach(()=>{
  act(()=>root.unmount());
  fixture.remove();
  vi.clearAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals();
});

describe('おとの授業のUI',()=>{
  it('音を聞き、ランプを数えてから明示的に答える。再生は何回でも減点しない',async()=>{
    const q=createMora(1,draw);
    if(q.task!=='count') throw new Error('bad test question');
    show(q);
    expect(fixture.querySelector('[data-support]')).toBeNull();
    expect(button('おだいを きく').querySelector('.mora-picture')).not.toBeNull();
    expect(button('ランプを ひとつ つける').disabled).toBe(true);
    await click('おだいを きく');
    await click('おだいを きく');
    await taps(q.answer+1);
    await click('ランプを ひとつ けす');
    expect(fixture.querySelectorAll('.mora-lamps i[data-lit]')).toHaveLength(q.answer);
    expect(solve).not.toHaveBeenCalled();
    await click('この かずで こたえる');
    await click('この かずで こたえる');
    expect(sound.sayChecked).toHaveBeenNthCalledWith(1,moraWordVoice(q.word));
    expect(assist).not.toHaveBeenCalled();
    expect(solve).not.toHaveBeenCalled();
    await finishFeedback();
    expect(solve).toHaveBeenCalledExactlyOnceWith(true,2);
    expect(startPractice).not.toHaveBeenCalled();
    expect(practice).not.toHaveBeenCalled();
  });

  it('追加ヒントと誤答は初回の採点だけ失い、通常の再生では消さない',async()=>{
    const q=createMora(1,draw);
    if(q.task!=='count') throw new Error('bad test question');
    show(q);
    await click('おとを わけて きく');
    expect(sound.sayChecked).toHaveBeenCalledWith(moraParts(q.word).map(moraSoundVoice).join(' '));
    expect(fixture.querySelectorAll('.mora-model b[data-key]')).toHaveLength(q.answer);
    await taps(1);
    await click('この かずで こたえる');
    expect(miss).toHaveBeenCalledTimes(1);
    await taps(q.answer-1);
    await click('この かずで こたえる');
    expect(assist).toHaveBeenCalledTimes(1);
    expect(solve).not.toHaveBeenCalled();
    await finishFeedback();
    expect(solve).toHaveBeenCalledExactlyOnceWith(false,1);
  });

  it('語の開始音と音声絵を別の操作で聴き、音声OFFの途中変更も採点しない',async()=>{
    const q=createMora(2,draw);
    if(q.task!=='first') throw new Error('bad test question');
    show(q);
    const at=q.choices.indexOf(q.answer)+1;
    await click('おだいを きく');
    expect(sound.sayChecked).toHaveBeenCalledWith(moraSoundVoice(q.sound));
    expect(button('え '+at+' を えらぶ').disabled).toBe(true);
    const replay=button('え '+at+' の おとを きく');
    const picture=replay.querySelector<HTMLElement>('.mora-picture')!;
    expect(picture).not.toBeNull();
    expect(button('え '+at+' を えらぶ').querySelector('.mora-picture')).toBeNull();
    await act(async()=>picture.click());
    expect(sound.sayChecked).toHaveBeenCalledWith(moraWordVoice(q.answer));
    expect(solve).not.toHaveBeenCalled();
    show(q,false);
    show(q,true); // a practiced answer cannot become a scored answer again
    expect(startPractice).toHaveBeenCalledTimes(1);
    expect(fixture.querySelector('[data-practice=true]')).not.toBeNull();
    expect(fixture.textContent).toContain('おと なし・れんしゅう');
    await click('え '+at+' を えらぶ');
    await finishFeedback();
    expect(practice).toHaveBeenCalledTimes(1);
    expect(solve).not.toHaveBeenCalled();
    expect(miss).not.toHaveBeenCalled();
  });

  it('音声ファイルがないとき確認済みを偽装せず、採点なしの練習を完了',async()=>{
    const q=createMora(2,draw);
    if(q.task!=='first') throw new Error('bad test question');
    vi.mocked(sound.sayChecked).mockResolvedValueOnce(false);
    show(q);
    await click('おだいを きく');
    expect(fixture.querySelector('[data-audible]')).toBeNull();
    expect(startPractice).toHaveBeenCalledTimes(1);
    expect(fixture.querySelector('[data-practice=true]')).not.toBeNull();
    const wrong=q.choices.findIndex(w=>w!==q.answer)+1;
    await click('え '+wrong+' を えらぶ');
    await click('え '+(q.choices.indexOf(q.answer)+1)+' を えらぶ');
    await finishFeedback();
    expect(practice).toHaveBeenCalledTimes(1);
    expect(solve).not.toHaveBeenCalled();
    expect(assist).not.toHaveBeenCalled();
    expect(miss).not.toHaveBeenCalled();
  });

  it('音声停止時に無期限で待たない。遅れて成功しても採点モードには戻らない',async()=>{
    const q=createMora(2,draw);
    let resolve:(ok:boolean)=>void=()=>{};
    vi.mocked(sound.sayChecked).mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));
    show(q);
    await click('おだいを きく');
    await act(async()=>{vi.advanceTimersByTime(6500);});
    expect(fixture.querySelector('[data-practice=true]')).not.toBeNull();
    await act(async()=>resolve(true));
    expect(fixture.querySelector('[data-audible]')).toBeNull();
  });

  it('練習を読み戻したとき、音をオンにしても同じ設問を採点しない',async()=>{
    const q=createMora(2,draw);
    if(q.task!=='first') throw new Error('bad test question');
    show(q,true,false,true);
    expect(fixture.querySelector('[data-practice=true]')).not.toBeNull();
    expect(startPractice).not.toHaveBeenCalled();
    expect(sound.sayChecked).not.toHaveBeenCalled();
    await click('え '+(q.choices.indexOf(q.answer)+1)+' を えらぶ');
    await finishFeedback();
    expect(practice).toHaveBeenCalledTimes(1);
    expect(solve).not.toHaveBeenCalled();
  });

  it.each([3,4] as const)('Lv%i: 最後の駅で一度だけ終了、Lv4のかな橋は正しくつないでから',async level=>{
    const q=createMora(level,draw);
    if(q.task!=='chain') throw new Error('bad test question');
    show(q,true,true); // first assist was persisted before the page reloaded
    expect(fixture.querySelector('.mora-bridge[data-linked]')).toBeNull();
    for(let step=0;step<q.choices.length;step++) {
      const index=q.choices[step]!.indexOf(q.route[step+1])+1;
      await click('おだいを きく');
      await click('え '+index+' の おとを きく');
      await click('え '+index+' を えらぶ');
      expect(fixture.querySelectorAll('.mora-bridge[data-linked]')).toHaveLength(step+1);
      const bridge=fixture.querySelectorAll('.mora-bridge')[step];
      expect(bridge.textContent).toBe(level===4 ? moraFirst(q.route[step+1]) : '→');
    }
    expect(assist).not.toHaveBeenCalled();
    expect(solve).not.toHaveBeenCalled();
    await finishFeedback();
    expect(solve).toHaveBeenCalledExactlyOnceWith(false,1);
    expect(practice).not.toHaveBeenCalled();
  });
});
