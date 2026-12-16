// @vitest-environment jsdom
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { NeuralVoice, voiceIds } from './voice';
import { Sound } from './sound';

it('does not start playback when a line has no recording', () => {
  const sound = new Sound();
  Object.defineProperty(sound, 'active', { get: () => true });
  const play = vi.spyOn(sound.neural, 'play');
  sound.say('まだ ろくおん してない ことば');
  expect(play).not.toHaveBeenCalled();
});

function fakeContext() {
  const started: { at: number; offset: number; duration: number; source: { stopAt?: number; onended: null | (() => void) } }[] = [];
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
  return { ctx, started, listeners };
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

it('routes app lines through the neural voice and stays silent when a clip cannot load', async () => {
  const { ctx, started } = fakeContext();
  let fail = false;
  const neural = new NeuralVoice(async () => {
    if (fail) throw new Error('offline');
    return new ArrayBuffer(8);
  });
  const sound = new Sound(undefined, neural);
  vi.spyOn(sound as unknown as { voiceOutput(): unknown }, 'voiceOutput').mockReturnValue({ ctx, bus: {} });
  Object.defineProperty(sound, 'active', { get: () => true });
  sound.say('ロケットで しゅつどう！');
  await vi.waitFor(() => expect(started).toHaveLength(1));
  fail = true;
  const play = vi.spyOn(neural, 'play');
  sound.say('ひみつだよ！');
  expect(await play.mock.results[0].value).toBe(false);
  expect(started).toHaveLength(1);
});

describe('おはなし配達駅：全録音の自然終了だけを聴取として扱う', () => {
  // Use existing clips so this tests the player independently of new assets.
  const lines = ['ロケットで しゅつどう！', 'えきを タップ！', 'おと オン！'];
  const tick = () => vi.advanceTimersByTimeAsync(0);
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  function setup(fetchClip = async () => new ArrayBuffer(8)) {
    const fake = fakeContext();
    const sound = new Sound(() => undefined, new NeuralVoice(fetchClip));
    vi.spyOn(sound, 'prefetch').mockImplementation(() => {});
    vi.spyOn(sound as unknown as { voiceOutput(): unknown }, 'voiceOutput').mockReturnValue({ ctx: fake.ctx, bus: {} });
    sound.unlock();
    return { sound, ...fake };
  }

  it('予約・途中終了・同一イベントの重複では完了しない', async () => {
    const { sound, started, listeners } = setup();
    const done = vi.fn();
    const result = sound.playStory(lines).then(done);
    await tick();
    expect(started).toHaveLength(3);
    for (const [i, clip] of started.slice(1).entries())
      expect(clip.at).toBeGreaterThan(started[i].at + started[i].duration);
    expect(done).not.toHaveBeenCalled();
    started[0].source.onended!();
    started[1].source.onended!();
    started[1].source.onended!();
    await tick();
    expect(done).not.toHaveBeenCalled();
    started[2].source.onended!();
    await result;
    expect(done).toHaveBeenCalledExactlyOnceWith(true);
    expect(listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['cancel', 'hide', 'mute', 'voiceOff', 'suspend', 'replace', 'stalled'])('%s → 聴取扱いにしない', async action => {
    const { sound, started, ctx, listeners } = setup();
    const result = sound.playStory(lines);
    await tick();
    started[0].source.onended!();
    const stale = started.slice(1).map(c => c.source.onended!);
    if (action === 'cancel') sound.cancelStory();
    if (action === 'hide') sound.setHidden(true);
    if (action === 'replace') sound.say(lines[1]);
    if (action === 'mute' || action === 'voiceOff')
      sound.configure({ sound: action !== 'mute', voice: action !== 'voiceOff', bgm: 0, se: 0 });
    if (action === 'suspend') { ctx.state = 'suspended'; listeners.forEach(f => f()); }
    if (action === 'stalled') await vi.advanceTimersByTimeAsync(12000);
    stale.forEach(f => f());
    expect(await result).toBe(false);
    expect(listeners.size).toBe(0);
    expect(started[1].source.stopAt).toBeDefined();
  });

  it('再生し直すと前の完了イベントは無効。新しい録音だけが完了する', async () => {
    const { sound, started } = setup();
    const first = sound.playStory([lines[0]]);
    await tick();
    const stale = started[0].source.onended!;
    const second = sound.playStory([lines[0]]);
    expect(await first).toBe(false);
    await tick();
    stale();
    expect(sound.neural.speaking).toBe(true);
    started[1].source.onended!();
    expect(await second).toBe(true);
  });

  it('未解錠・未収録・デコード失敗・無音のときは一部分も再生しない', async () => {
    expect(await new Sound(() => undefined).playStory(lines)).toBe(false);
    const { sound, started, ctx } = setup();
    expect(await sound.playStory([])).toBe(false);
    expect(await sound.playStory([lines[0], '未収録'])).toBe(false);
    ctx.decodeAudioData.mockRejectedValueOnce(new Error('corrupt'));
    expect(await sound.playStory(lines)).toBe(false);
    ctx.decodeAudioData.mockResolvedValueOnce({
      duration: 1, sampleRate: 1000, getChannelData: () => new Float32Array(1000),
    } as unknown as AudioBuffer);
    expect(await sound.playStory(lines)).toBe(false);
    expect(started).toHaveLength(0);
  });

  it('再生許可が下りない場合はタイムアウトで練習に戻せる', async () => {
    const { sound, started, ctx, listeners } = setup();
    ctx.state = 'suspended';
    const result = sound.playStory(lines);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await result).toBe(false);
    expect(listeners.size).toBe(0);
    expect(started).toHaveLength(0);
  });

  it('読み込み期限を過ぎてから届いた音声は流れない', async () => {
    let release!: (bytes: ArrayBuffer) => void;
    const delayed = new Promise<ArrayBuffer>(resolve => { release = resolve; });
    const { sound, started } = setup(() => delayed);
    const result = sound.playStory(lines);
    await vi.advanceTimersByTimeAsync(7000);
    expect(await result).toBe(false);
    release(new ArrayBuffer(8));
    await tick();
    expect(started).toHaveLength(0);
  });
});

it('数唱はデコード済みの一語だけをその場で予約する。通信遅延や休止分は追唱しない', async()=>{
  const {ctx,started}=fakeContext();
  const neural=new NeuralVoice(async()=>new ArrayBuffer(8));
  const out={ctx:ctx as unknown as BaseAudioContext,bus:{} as AudioNode};
  const id=voiceIds('いち。')![0];
  neural.prefetch(['いち。'],out.ctx);
  expect(neural.playBeat(out,id)).toBe(0);
  await vi.waitFor(()=>expect(ctx.decodeAudioData).toHaveBeenCalledTimes(1));
  expect(started).toHaveLength(0);
  expect(neural.playBeat(out,id)).toBeGreaterThanOrEqual(799);
  expect(neural.playBeat(out,id)).toBe(0);
  expect(started).toHaveLength(1);
  ctx.currentTime=2;
  ctx.state='suspended';
  expect(neural.playBeat(out,id)).toBe(0);
  ctx.state='running';
  expect(started).toHaveLength(1);
  expect(neural.playBeat(out,id)).toBeGreaterThanOrEqual(799);
  expect(started).toHaveLength(2);
  expect(started[1].at).toBeGreaterThan(started[0].at+started[0].duration);
});
