// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Sound } from './sound';
import { NeuralVoice, voiceIds } from './voice';
import { build, songs } from './engine';
import { parseScore, songPos, scheduleStep } from './score';
import { scheduleGattai } from './scores/gattai';
import { curveSoft, type Instruments } from './instruments';
import { readSave, newSave } from '../game/save';
import { stageIds } from '../game/stages';

function context() {
  const ramps: [number, number, number][] = [];
  const values: number[] = [];
  let nextParam = 0;
  const param = (frequency = ++nextParam) => ({
    value: 0,
    setValueAtTime(v: number) {
      this.value = v;
      values.push(v);
    },
    setTargetAtTime() {},
    cancelScheduledValues() {},
    linearRampToValueAtTime(v: number, t: number) {
      ramps.push([frequency, v, t]);
      this.value = v;
    },
    exponentialRampToValueAtTime() {},
  });
  function node() {
    const n = {
      connect: (dest: unknown) => dest,
      disconnect() {
        n.disconnected = true;
      },
      disconnected: false,
      start() {},
      stop() {
        n.stopped = true;
      },
      stopped: false,
      setPeriodicWave() {},
      frequency: param(),
      gain: param(),
      detune: param(),
      Q: param(),
      delayTime: param(),
      pan: param(),
      threshold: param(),
      ratio: param(),
      knee: param(),
      attack: param(),
      release: param(),
    };
    return n;
  }
  const sources: ReturnType<typeof node>[] = [];
  const source = () => {
    const s = node();
    sources.push(s);
    return s;
  };
  return {
    sampleRate: 2000,
    state: 'running',
    currentTime: 0,
    onstatechange: () => {},
    ramps,
    values,
    sources,
    destination: node(),
    resume: vi.fn(async function (this: { state: string }) {
      this.state = 'running';
    }),
    suspend: vi.fn(async function (this: { state: string }) {
      this.state = 'suspended';
    }),
    createGain: node,
    createOscillator: source,
    createBufferSource: source,
    createBiquadFilter: node,
    createStereoPanner: node,
    createConvolver: node,
    createWaveShaper: node,
    createDelay: node,
    createDynamicsCompressor: node,
    createAnalyser: () => ({ ...node(), fftSize: 2048, getFloatTimeDomainData() {} }),
    createPeriodicWave: () => ({}),
    createBuffer: (_: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
  };
}
const settings = newSave();
function fixture() {
  const contexts: ReturnType<typeof context>[] = [];
  const voice = new NeuralVoice();
  vi.spyOn(voice, 'prefetch').mockImplementation(() => {});
  vi.spyOn(voice, 'play').mockResolvedValue(true);
  vi.spyOn(voice, 'stop');
  const sound = new Sound( () => {
    const ctx = context();
    contexts.push(ctx);
    return ctx as unknown as AudioContext;
  }, voice);
  return { sound, contexts, voice };
}
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('validates every loop, skips repeated intros and plays the full and short movie once', () => {
  const calls: string[] = [];
  const I = new Proxy({} as Instruments, { get: (_, key: string) => () => calls.push(key) });
  expect(Object.values(songs).map((s) => [s.bpm, s.bars])).toEqual([
    [124, 16],
    [132, 16],
    [146, 26],
    [154, 18],
    [136, 16],
  ]);
  for (const song of Object.values(songs)) {
    expect(song.melody.len).toBe(song.bars * 16);
    expect(song.chords).toHaveLength(song.bars);
    expect(songPos(song, song.bars * 16)).toBe(song.loopStart * 16);
    expect(() => parseScore({ ...song, mel: '.:1' })).toThrow();
    expect(() => parseScore({ ...song, chords: song.chords.slice(1) })).toThrow();
    for (let i = 0; i < song.bars * 16; i++)
      scheduleStep({ song, I, dt: 15 / song.bpm }, i, 0, { cap: 3, stage: 'ocean' });
  }
  for (const [i, stage] of stageIds.entries()) {
    calls.length = 0;
    scheduleStep({ song: songs.pilot, I, dt: 0.1 }, 32 + [2, 2, 1, 0, 0, 0, 0][i], 0, { stage, cap: 0 });
    expect(calls).toContain(['bell', 'bubble', 'hat', 'heavy', 'bell', 'tom', 'shimmer'][i]);
  }
  expect(scheduleGattai(I, 0, true)).toBe(8);
  expect(scheduleGattai(I, 0, false)).toBeCloseTo(4.32);
  expect(Math.max(...curveSoft())).toBeLessThan(1);
  expect(curveSoft()[1536]).toBe(0.5);
});
it('migrates only the legacy default pair while keeping custom levels and limits', () => {
  const read = (bgm: number, se: number, playSettingsVersion = 1) =>
    readSave({ getItem: () => JSON.stringify({ bgm, se, playSettingsVersion, limit: 5 }) });
  expect(read(0.35, 0.7)).toMatchObject({
    bgm: 0.6,
    se: 0.8,
    limit: 5,
    bgmOn: true,
    seOn: true,
    playSettingsVersion: 2,
  });
  expect(read(0.35, 0.1)).toMatchObject({ bgm: 0.35, se: 0.1 });
  expect(read(0.2, 0.7)).toMatchObject({ bgm: 0.2, se: 0.7 });
  expect(read(0.35, 0.7, 2)).toMatchObject({ bgm: 0.35, se: 0.7 });
});
it('gates all sources before unlock, independently mutes music and SE, and suspends on master mute', () => {
  const { sound, contexts, voice } = fixture();
  sound.effect('rainbow');
  sound.music('belt');
  sound.startLaser();
  sound.say('おと オン！');
  expect(contexts).toHaveLength(0);
  sound.configure({ ...settings, bgmOn: false });
  sound.unlock();
  const [c] = contexts;
  expect(c.sources).toHaveLength(0);
  sound.effect('rainbow');
  sound.startLaser();
  sound.laserPitch(0.5, 10);
  expect(c.sources.length).toBeGreaterThan(10);
  const old = c.sources.slice();
  sound.configure({ ...settings, seOn: false });
  expect(old.every((n) => n.disconnected)).toBe(true);
  const count = c.sources.length;
  expect(count).toBeGreaterThan(old.length);
  sound.effect('beam');
  sound.startLaser();
  expect(c.sources).toHaveLength(count);
  sound.configure(settings);
  sound.effect('beam');
  sound.startLaser();
  sound.say('おと オン！');
  expect(voice.play).toHaveBeenCalledTimes(1);
  sound.configure({ ...settings, sound: false });
  const muted = c.sources.length;
  sound.effect('pack');
  sound.music('pilot');
  sound.startLaser();
  sound.say('えきを タップ！');
  vi.advanceTimersByTime(1000);
  expect(c.sources).toHaveLength(muted);
  expect(c.sources.every((s) => s.stopped && s.disconnected)).toBe(true);
  expect(c.suspend).toHaveBeenCalledOnce();
  expect(voice.play).toHaveBeenCalledTimes(1);
  expect(voice.stop).toHaveBeenCalled();
});
it('recreates closed contexts and resumes interrupted contexts only on unlock', () => {
  const session = { type: 'ambient' };
  vi.stubGlobal('navigator', { audioSession: session });
  const { sound, contexts } = fixture();
  sound.unlock();
  contexts[0].state = 'closed';
  contexts[0].onstatechange();
  sound.unlock();
  expect(contexts).toHaveLength(2);
  expect(session.type).toBe('playback');
  const c = contexts[1];
  c.state = 'interrupted';
  c.onstatechange();
  expect(c.resume).not.toHaveBeenCalled();
  sound.unlock();
  expect(c.resume).toHaveBeenCalledOnce();
  // Recorded voice keeps the playback session (silent switch on iPhone) even with BGM off.
  sound.configure({ ...settings, bgmOn: false });
  expect(session.type).toBe('playback');
  sound.configure({ ...settings, bgmOn: false, voice: false });
  expect(session.type).toBe('ambient');
});
it('visibility pauses and resumes the audible bar, not the lookahead position', async () => {
  const { sound, contexts } = fixture();
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const dispose = sound.listen();
  sound.unlock();
  const c = contexts[0];
  c.currentTime = 2.4;
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(100);
  expect(c.state).toBe('suspended');
  c.values.length = 0;
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  await Promise.resolve();
  expect(c.state).toBe('running');
  expect(c.values).toContain(440); // A4, opening note of bar 2
  dispose();
});
it('keeps hint gain constant, shapes only speech, and frees old sources after a crossfade', () => {
  const { sound, contexts } = fixture();
  sound.music('belt');
  sound.unlock();
  const c = contexts[0],
    old = c.sources.slice();
  const before = new Set(c.ramps.map(([id]) => id));
  const index = c.ramps.length;
  sound.effect('hint');
  expect(c.ramps.slice(index).some(([id]) => before.has(id))).toBe(false);
  sound.voicePocket(true);
  expect(c.ramps.slice(-2).map((r) => r.slice(1))).toEqual([
    [-6, 0.08],
    [0.794, 0.08],
  ]);
  sound.voicePocket(false);
  expect(c.ramps.slice(-2).map((r) => r.slice(1))).toEqual([
    [0, 0.3],
    [1, 0.3],
  ]);
  sound.music('boss');
  expect(c.ramps.filter(([, v, t]) => v === 0 && t === 0.16)).toHaveLength(5);
  vi.advanceTimersByTime(200);
  expect(old.every((n) => n.disconnected)).toBe(true);
});

it('schedules distinct weapons, rig voices, stage impacts and guards the SE source budget', () => {
  const { sound, contexts } = fixture();
  sound.configure({ ...settings, bgmOn: false });
  sound.unlock();
  const [ctx] = contexts;
  const signatures = new Set<string>();
  for (let weapon = 0; weapon < 8; weapon++) {
    ctx.values.length = 0;
    sound.effect('weapon', { weapon });
    signatures.add(ctx.values.join(','));
  }
  expect(signatures.size).toBe(8);
  for (const skeleton of ['biped', 'wyvern', 'quad', 'mecha', 'cosmic'] as const) {
    const count = ctx.sources.length;
    sound.effect('roar', { skeleton });
    expect(ctx.sources.length).toBeGreaterThan(count);
  }
  for (const effect of [
    'city',
    'ocean',
    'ice',
    'sky',
    'volcano',
    'canyon',
    'space',
    'spin',
    'rider',
    'reflect',
    'fallBoom',
    'dock',
    'siren',
    'shinkansen',
    'capOpen',
  ] as const) {
    const count = ctx.sources.length;
    sound.effect(effect);
    expect(ctx.sources.length).toBeGreaterThan(count);
  }
  for (let i = 0; i < 100; i++) sound.effect('rainbow');
  expect(ctx.sources.length).toBeGreaterThan(1100);
  expect(ctx.sources.length).toBeLessThanOrEqual(1200);
});
it('adds each capsule layer without changing the tempo', () => {
  const calls: string[] = [];
  const I = new Proxy({} as Instruments, { get: (_, key: string) => () => calls.push(key) });
  const bar = (cap: number) => {
    calls.length = 0;
    for (let i = 0; i < 16; i++) scheduleStep({ song: songs.capsule, I, dt: 15 / 136 }, i, 0, { cap });
    return {
      bells: calls.filter((s) => s === 'bell').length,
      roll: calls.filter((s) => s === 'snare').length,
      pads: calls.filter((s) => s === 'pad').length,
    };
  };
  expect(bar(0).bells).toBe(0);
  expect(bar(1).bells).toBe(16);
  expect(bar(2).roll).toBe(18);
  expect(bar(3).bells).toBeGreaterThan(16);
  expect(bar(3).pads).toBe(2);
});

it('独立ミュートを守り、出目を先に、各マスを実際に進んだ順で再生する', () => {
  const { sound, contexts, voice } = fixture();
  const quiet = { ...settings, bgmOn: false };
  sound.configure(quiet);
  sound.diceLanding(3, 2, true);
  expect(voice.play).not.toHaveBeenCalled();
  sound.unlock();
  const c = contexts[0];
  sound.diceLanding(3, 2, true);
  expect(c.sources.length).toBeGreaterThan(0);
  const n = c.sources.length;
  sound.diceCount(1);
  sound.diceCount(2);
  sound.diceCount(0);
  sound.diceCount(7);
  expect(c.sources.length).toBe(n);
  expect(vi.mocked(voice.play).mock.calls[0][1]).toEqual(voiceIds('さん！ まず に ます すすむよ！'));
  expect(vi.mocked(voice.play).mock.calls.map(([, ids, enqueue]) => [ids[0], enqueue])).toEqual([
    [voiceIds('さん！')![0], false], [voiceIds('いち！')![0], true], [voiceIds('に！')![0], true],
  ]);

  sound.configure({ ...quiet, seOn: false });
  sound.diceLanding(1, 1);
  expect(c.sources.length).toBe(n);
  expect(voice.play).toHaveBeenCalledTimes(4);
  sound.configure({ ...quiet, voice: false });
  sound.diceLanding(2, 1);
  sound.diceCount(1);
  expect(c.sources.length).toBeGreaterThan(n);
  expect(voice.play).toHaveBeenCalledTimes(4);
  sound.configure({ ...quiet, sound: false });
  const muted = c.sources.length;
  sound.diceLanding(3, 3);
  sound.diceCount(2);
  expect(c.sources.length).toBe(muted);
  expect(voice.play).toHaveBeenCalledTimes(4);
});


it('新しい六面の出目と「ろく！」を別々の声で鳴らす', () => {
  const { sound, voice } = fixture();
  sound.configure({ ...settings, bgmOn:false, seOn:false });
  sound.unlock();
  sound.diceResult(6);
  sound.diceCount(6);
  sound.diceResult(7);
  expect(vi.mocked(voice.play).mock.calls.map(([, ids, enqueue]) => [ids, enqueue])).toEqual([
    [voiceIds('ろく が でた！ ろく ます！'),false],
    [voiceIds('ろく！'),true],
  ]);
});

it('routes effects around the music and voice limiter, so tapping can never duck either', () => {
  type Node = { kind: string; to: Node[]; [key: string]: unknown };
  const made: Node[] = [];
  const base = context();
  const make = (kind: string) => () => {
    const node = base.createGain() as unknown as Node;
    node.kind = kind;
    node.to = [];
    node.connect = (target: Node) => { node.to.push(target); return target; };
    made.push(node);
    return node;
  };
  const destination = make('destination')();
  const ctx = { ...base, destination, createGain: make('gain'), createDynamicsCompressor: make('compressor'), createWaveShaper: make('shaper'),
    createBiquadFilter: make('filter'), createConvolver: make('convolver'), createDelay: make('delay'), createAnalyser: make('analyser') };
  const g = build(ctx as unknown as AudioContext);
  const reach = (from: unknown) => {
    const seen = new Set<Node>();
    const walk = (node: Node) => { if (!seen.has(node)) { seen.add(node); node.to.forEach(walk); } };
    walk(from as Node);
    return seen;
  };
  const sfx = reach(g.sfxBus), music = reach(g.musicBus), voice = reach(g.voiceBus);
  for (const path of [sfx, music, voice]) {
    expect(path.has(destination)).toBe(true);
    expect([...path].filter(node => node.kind === 'compressor')).toHaveLength(1);
    expect([...path].filter(node => node.kind === 'shaper')).toHaveLength(1);
  }
  // After the effects' own limiter the paths only share a plain gain: nothing
  // that could turn music or voice down in response to a loud hit.
  for (const other of [music, voice]) {
    const shared = [...sfx].filter(node => other.has(node));
    expect(new Set(shared)).toEqual(new Set([g.master, destination]));
    expect(shared.every(node => ['gain', 'destination'].includes(node.kind))).toBe(true);
  }
  expect(made.filter(node => node.kind === 'compressor')).toHaveLength(2);
});
