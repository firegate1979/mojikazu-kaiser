// @vitest-environment jsdom
import { it, expect, vi } from 'vitest';
import { NeuralVoice, SpeechVoice, voiceIds } from './voice';
import { Sound } from './sound';

it('falls back to a natural browser voice and ignores stale callbacks after cancellation', () => {
  const speech = {
    cancel: vi.fn(), speak: vi.fn(), addEventListener: vi.fn(),
    getVoices: () => [
      { lang: 'ja-JP', name: 'Microsoft Ayumi', localService: true },
      { lang: 'ja-JP', name: 'Google 日本語', localService: false },
    ],
  };
  const voice = new SpeechVoice(speech as unknown as SpeechSynthesis, (text: string) => ({ text }) as SpeechSynthesisUtterance);
  const speaking = (voice.onSpeaking = vi.fn());
  voice.unlock();
  speech.speak.mock.calls[0][0].onstart();
  expect(speaking).not.toHaveBeenCalled();
  voice.say('あ');
  const first = speech.speak.mock.calls[1][0];
  expect(first).toMatchObject({ rate: 0.98, pitch: 1, lang: 'ja-JP', voice: { name: 'Google 日本語' } });
  first.onstart();
  voice.say('い');
  const second = speech.speak.mock.calls[2][0];
  second.onstart();
  first.onend();
  expect(speaking).toHaveBeenLastCalledWith(true);
  second.onerror();
  expect(speaking.mock.calls.flat()).toEqual([true, false, true, false]);
});

function fakeContext() {
  const started: { at: number; offset: number; duration: number; source: { stopAt?: number } }[] = [];
  const listeners = new Set<() => void>();
  const param = () => ({ value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime: vi.fn() });
  const node = () => ({ connect: (d: unknown) => d, disconnect: vi.fn(), gain: param() });
  const ctx = {
    state: 'running',
    currentTime: 1,
    addEventListener: (_: string, f: () => void) => listeners.add(f),
    removeEventListener: (_: string, f: () => void) => listeners.delete(f),
    createGain() {
      return { ...node(), context: ctx };
    },
    createBufferSource() {
      const source = {
        ...node(),
        buffer: null as AudioBuffer | null,
        onended: null as null | (() => void),
        stopAt: undefined as number | undefined,
        start(at: number, offset: number, duration: number) {
          started.push({ at, offset, duration, source });
        },
        stop(at: number) {
          source.stopAt = at;
        },
      };
      return source;
    },
    decodeAudioData: vi.fn(async (data: ArrayBuffer) => {
      // 1 s at 1 kHz: 100 ms of silence, 700 ms of voice, 200 ms of silence.
      const samples = new Float32Array(1000).map((_, i) => (i >= 100 && i < 800 ? 0.3 : 0));
      return { duration: 1, sampleRate: 1000, length: 1000, getChannelData: () => samples, byteLength: data.byteLength } as unknown as AudioBuffer;
    }),
  };
  return { ctx, started };
}

it('plays recorded sentences back to back on the voice bus, trimmed, and fades them out on interruption', async () => {
  const fetches: string[] = [];
  const neural = new NeuralVoice(async (url) => {
    fetches.push(url);
    return new ArrayBuffer(8);
  });
  const speaking = (neural.onSpeaking = vi.fn());
  const { ctx, started } = fakeContext();
  const out = { ctx: ctx as unknown as BaseAudioContext, bus: {} as AudioNode };
  const ids = voiceIds('ロケットで しゅつどう！ えきを タップ！')!;
  expect(ids).toHaveLength(2);
  expect(voiceIds('まだ ろくおん してない ことば')).toBeUndefined();
  expect(await neural.play(out, ids)).toBe(true);
  expect(fetches.every(url => /voices\/[0-9a-f]{12}\.mp3$/.test(url))).toBe(true);
  expect(started).toHaveLength(2);
  expect(started[0].offset).toBeCloseTo(0.08);
  expect(started[0].duration).toBeCloseTo(0.8);
  expect(started[1].at).toBeGreaterThan(started[0].at + started[0].duration);
  expect(speaking).toHaveBeenLastCalledWith(true);
  // A new line interrupts the old one with a short fade rather than a click.
  await neural.play(out, voiceIds('おと オン！')!);
  expect(started[0].source.stopAt).toBeCloseTo(1.03);
  expect(started).toHaveLength(3);
  // Clips are cached: the same line plays again without another download.
  const count = fetches.length;
  await neural.play(out, voiceIds('おと オン！')!, true);
  expect(fetches).toHaveLength(count);
  expect(started[3].at).toBeGreaterThan(started[2].at);
  neural.stop();
  expect(speaking).toHaveBeenLastCalledWith(false);
});

it('routes app lines through the neural voice and only uses browser speech when a clip cannot load', async () => {
  const speech = { cancel: vi.fn(), speak: vi.fn(), addEventListener: vi.fn(), getVoices: () => [] };
  const { ctx, started } = fakeContext();
  let fail = false;
  const neural = new NeuralVoice(async () => {
    if (fail) throw new Error('offline');
    return new ArrayBuffer(8);
  });
  const sound = new Sound(new SpeechVoice(speech as unknown as SpeechSynthesis, (text: string) => ({ text }) as SpeechSynthesisUtterance),
    undefined, neural);
  vi.spyOn(sound as unknown as { voiceOutput(): unknown }, 'voiceOutput').mockReturnValue({ ctx, bus: {} });
  Object.defineProperty(sound, 'active', { get: () => true });
  sound.say('ロケットで しゅつどう！');
  await vi.waitFor(() => expect(started).toHaveLength(1));
  expect(sound.lastVoice).toBe('neural');
  expect(speech.speak).not.toHaveBeenCalled();
  fail = true;
  sound.say('ひみつだよ！');
  await vi.waitFor(() => expect(speech.speak).toHaveBeenCalledOnce());
  expect(sound.lastVoice).toBe('speech');
});
