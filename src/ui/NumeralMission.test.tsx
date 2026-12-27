// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect, it, vi} from 'vitest';
import {sound} from '../audio/sound';
import {NumeralMission} from './NumeralMission';

vi.mock('../audio/sound', () => ({sound: {
  playStory: vi.fn(async () => true), prefetch: vi.fn(), cancelStory: vi.fn(), say: vi.fn(), effect: vi.fn(),
}}));

it.each([1,3] as const)('teaches N%s with the cards in place and reveals six cores only after success', async level => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.clearAllMocks();
  const div = document.createElement('div');
  const root = createRoot(div);
  const solve = vi.fn();
  const choice = (n: number) => div.querySelector<HTMLButtonElement>('[data-numeral-choice="'+n+'"]')!;
  const click = async (n: number) => { await act(async () => { choice(n).click(); }); };
  try {
    await act(async () => root.render(<NumeralMission plan={{kind:'numeral',digit:6,level,choices:[6,level===1?4:9,1]}}
      voiceAllowed reduced onSolve={solve}/>));
    expect(div.querySelectorAll('.numeral-rail span')).toHaveLength(level===1?10:0);
    expect(div.querySelectorAll('.mini-five-frame i')).toHaveLength(0);
    if (level === 1) {
      await click(6);
      expect(sound.say).toHaveBeenCalledWith('ろく！');
      expect(solve).not.toHaveBeenCalled();
    } else {
      await click(9);
      expect(sound.playStory).toHaveBeenCalledWith(['それは「9」。']);
      expect(sound.playStory).toHaveBeenCalledWith(['「6」は こっち！']);
      expect(choice(6).dataset.numeralGuide).toBe('true');
      expect(div.querySelectorAll('.numeral-rail span')).toHaveLength(10);
    }
    await click(6);
    expect(solve).toHaveBeenCalledExactlyOnceWith(level===1?'numeral-independent':'numeral-supported');
    expect(div.querySelectorAll('.mini-five-frame i[data-dot]')).toHaveLength(6);
  } finally {
    act(()=>root.unmount());
    vi.unstubAllGlobals();
  }
});
