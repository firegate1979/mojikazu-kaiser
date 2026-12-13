import { afterEach, expect, it, vi } from 'vitest';
import { Sound } from './sound';
import { Voice } from './voice';

afterEach(() => vi.useRealTimers());

it('ミュートで予約済みのBGM、効果音、なぞり音、発話を停止する', () => {
  vi.useFakeTimers();
  const speech = {
    cancel: vi.fn(), speak: vi.fn(), addEventListener: vi.fn(), getVoices: () => [],
  };
  const voice = new Voice(speech as unknown as SpeechSynthesis, text => ({ text }) as SpeechSynthesisUtterance);
  const param = () => ({
    value: 1, setValueAtTime: vi.fn(), setTargetAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(),
  });
  const gains: ReturnType<typeof param>[] = [];
  const oscillators: { stop: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }[] = [];
  const context = {
    currentTime: 0, resume: vi.fn(async () => {}), destination: {},
    createDynamicsCompressor: () => ({ connect: vi.fn() }),
    createGain: () => {
      const gain = param();
      gains.push(gain);
      return { gain, connect: vi.fn(), disconnect: vi.fn() };
    },
    createOscillator: () => {
      const node = { frequency: param(), connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() };
      oscillators.push(node);
      return node;
    },
  };
  const sound = new Sound(voice, () => context as unknown as AudioContext);
  sound.unlock();
  sound.effect('beam');
  sound.startLaser();
  sound.say('テスト');
  expect(speech.speak).toHaveBeenCalledTimes(2);
  sound.configure({ sound: false, voice: true, bgm: .5, se: .5 });
  expect(gains.slice(0, 2).map(gain => gain.value)).toEqual([0, 0]);
  for (const node of oscillators) {
    expect(node.stop).toHaveBeenCalledWith();
    expect(node.disconnect).toHaveBeenCalled();
  }
  const count = oscillators.length;
  const cancels = speech.cancel.mock.calls.length;
  sound.effect('pack');
  sound.music('sortie');
  sound.startLaser();
  sound.say('無音');
  vi.advanceTimersByTime(1000);
  expect(oscillators.length).toBe(count);
  expect(speech.speak).toHaveBeenCalledTimes(2);
  expect(cancels).toBeGreaterThan(2);
});
