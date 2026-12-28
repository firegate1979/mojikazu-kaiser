import { createSynth, curveSoft, makeInst, type Part, type Registry } from './instruments';
import { scheduleStep, songPos, type Layers } from './score';
import { scheduleGattai } from './scores/gattai';
import { base } from './scores/base';
import { belt } from './scores/belt';
import { pilot } from './scores/pilot';
import { boss } from './scores/boss';
import { capsule } from './scores/capsule';
import { playEffect, recipes, type Effect, type Options } from './sfx';
import type { Arena } from '../game/stages';

export const songs = { base, belt, pilot, boss, capsule };
export type Music = keyof typeof songs | 'gattai';
export type Scene = { stage?: Arena; full?: boolean };
export type Settings = { sound: boolean; bgm: number; se: number; bgmOn: boolean; seOn: boolean };
const maxSources = 1200;
const recipeReserve = 100;
const parts = [
  { id: 'brass', label: '🎺 ブラス', rev: 0.22, dly: 0, lv: 1.9 },
  { id: 'lead', label: '🎸 ギター/リード', rev: 0.16, dly: 0.28, lv: 1.5 },
  { id: 'bass', label: '🎸 ベース', rev: 0, dly: 0, lv: 1 },
  { id: 'drums', label: '🥁 ドラム', rev: 0.07, dly: 0, lv: 1.1 },
  { id: 'deco', label: '✨ パッド/アルペジオ', rev: 0.38, dly: 0.2, lv: 1.4 },
] as const;
function ramp(param: AudioParam, value: number, now: number, duration: number) {
  const from = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(from, now);
  param.linearRampToValueAtTime(value, now + duration);
}
function clear({ reg }: Registry) {
  for (const source of reg) {
    source.onended = null;
    source.stop();
    source.disconnect();
  }
  reg.clear();
}

/** Exported for the offline check that effects never duck music or voice. */
export function build(ctx: BaseAudioContext) {
  const synth = createSynth(ctx as AudioContext);
  const { G, BQ, shaper } = synth;
  const master = G(1);
  master.connect(ctx.destination);
  // Each path has its own limiter and only meets the others in a plain sum:
  // however hard the effects hit, music and voice keep their level.
  function limiter(ceiling: number, trim: number) {
    const comp = ctx.createDynamicsCompressor(),
      clip = shaper(curveSoft(ceiling / trim));
    // Avoid oversampling overshoot after the final limiter.
    clip.oversample = 'none';
    comp.threshold.value = -12;
    comp.knee.value = 6;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    comp.connect(clip).connect(G(trim)).connect(master);
    return comp;
  }
  // The two ceilings add up to full scale, so the sum cannot clip either.
  const comp = limiter(0.6, 0.78),
    sfxComp = limiter(0.4, 0.8);
  const musicBus = G(0),
    pocket = BQ('peaking', 2300, 0.9),
    voiceGain = G(),
    sfxBus = G(0);
  musicBus.connect(pocket).connect(voiceGain).connect(comp);
  sfxBus.connect(sfxComp);
  // Neural voice clips: own bus into the same limiter, with a meter for diagnostics.
  const voiceBus = G(0.9),
    voiceMeter = ctx.createAnalyser();
  voiceMeter.fftSize = 2048;
  voiceBus.connect(comp);
  voiceBus.connect(voiceMeter);
  // Independent returns keep the reverb behind the corresponding volume and mute controls.
  const len = Math.floor(ctx.sampleRate * 1.6),
    ir = ctx.createBuffer(2, len, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.8 * (i < 300 ? i / 300 : 1);
  }
  function reverb(bus: GainNode) {
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    conv.connect(G(0.3)).connect(bus);
    return conv;
  }
  const rev = reverb(musicBus);
  const delay = ctx.createDelay(1.5),
    lp = BQ('lowpass', 3000, 0.5);
  delay.connect(lp).connect(G(0.28)).connect(delay);
  lp.connect(G(0.22)).connect(musicBus);
  const effects = { reg: new Set<AudioScheduledSourceNode>() };
  const fx = recipes(synth, { SX: effects, sfx: sfxBus, revIn: reverb(sfxBus) });
  return { ctx: ctx as AudioContext, synth, musicBus, pocket, voiceGain, sfxBus, voiceBus, voiceMeter, master, rev, delay, effects, fx };
}
type Graph = ReturnType<typeof build>;
function playback(g: Graph, track: Music, scene: Scene, layers: Layers, startStep: number) {
  const { ctx, synth, musicBus, rev, delay } = g;
  const now = ctx.currentTime;
  const out = {} as Record<Part, GainNode>;
  const sources = { reg: new Set<AudioScheduledSourceNode>(), out };
  for (const p of parts) {
    const gain = (out[p.id] = synth.G(0));
    ramp(gain.gain, p.lv, now, 0.04);
    gain.connect(musicBus);
    if (p.rev) gain.connect(synth.G(p.rev)).connect(rev);
    if (p.dly) gain.connect(synth.G(p.dly)).connect(delay);
  }
  const I = makeInst(synth, sources);
  let timer: ReturnType<typeof setInterval> | undefined;
  let position = () => 0;
  if (track === 'gattai') {
    delay.delayTime.setValueAtTime(0.3, now);
    scheduleGattai(I, now, scene.full ?? true);
  } else {
    const song = songs[track],
      dt = 15 / song.bpm;
    delay.delayTime.setValueAtTime(dt * 3, now);
    const origin = now + 0.04;
    let step = startStep,
      time = origin;
    position = () => songPos(song, startStep + Math.max(0, Math.floor((ctx.currentTime - origin) / dt))) & ~15;
    const tick = () => {
      if (ctx.state !== 'running') return;
      const at = ctx.currentTime;
      if (time < at - 0.2) {
        const missed = Math.ceil((at - time) / dt);
        step += missed;
        time += missed * dt;
      }
      while (time < at + 0.12) {
        if (sources.reg.size <= maxSources - recipeReserve) scheduleStep({ song, I, dt }, step, time, layers);
        step++;
        time += dt;
      }
    };
    tick();
    timer = setInterval(tick, 25);
  }
  return {
    position,
    retire(fade: number) {
      clearInterval(timer);
      const dispose = () => {
        clear(sources);
        for (const gain of Object.values(out)) gain.disconnect();
      };
      if (!fade) return dispose();
      for (const gain of Object.values(out)) ramp(gain.gain, 0, ctx.currentTime, fade);
      setTimeout(dispose, fade * 1000 + 30);
    },
  };
}

function defaultContext() {
  const Context =
    globalThis.AudioContext ??
    (globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Context ? new Context({ latencyHint: 'interactive' }) : undefined;
}
export class AudioEngine {
  private graph?: Graph;
  private current?: ReturnType<typeof playback>;
  private track: Music = 'base';
  private scene: Scene = {};
  private layers: Layers = { cap: 0 };
  private resumeStep = 0;
  private playedMovie = false;
  private laser?: ReturnType<Graph['fx']['laser']>;
  private pauseTimer?: ReturnType<typeof setTimeout>;
  private settings: Settings = { sound: true, bgmOn: true, seOn: true, bgm: 0.6, se: 0.8 };
  private unlocked = false;
  private hidden = false;
  private speaking = false;
  /** Recorded voice is wanted: keep the playback session so it ignores the iPhone silent switch. */
  protected voiceWanted = false;
  constructor(private makeContext = defaultContext) {}
  get active() {
    return this.unlocked && this.settings.sound && !this.hidden;
  }
  private session() {
    const nav = globalThis.navigator as Navigator & { audioSession?: { type: string } };
    try {
      if (nav?.audioSession)
        nav.audioSession.type =
          this.settings.sound && (this.settings.bgmOn || this.voiceWanted) ? 'playback' : 'ambient';
    } catch {
      /* Optional on Safari */
    }
  }
  configure({ sound, bgmOn, seOn, bgm, se }: Settings) {
    this.settings = { sound, bgmOn, seOn, bgm, se };
    this.session();
    if (!this.active) return this.pause();
    if (!bgmOn) this.retire(0.03, true);
    if (!seOn) this.clearEffects();
    this.resume();
    this.mix();
  }
  private mix() {
    const g = this.graph,
      s = this.settings;
    if (!g) return;
    ramp(g.musicBus.gain, s.bgmOn ? 0.5 * s.bgm ** 1.5 : 0, g.ctx.currentTime, 0.025);
    ramp(g.sfxBus.gain, s.seOn ? 0.6 * s.se : 0, g.ctx.currentTime, 0.025);
  }
  voicePocket(open: boolean) {
    this.speaking = open;
    const g = this.graph;
    if (!g) return;
    ramp(g.pocket.gain, open ? -6 : 0, g.ctx.currentTime, open ? 0.08 : 0.3);
    ramp(g.voiceGain.gain, open ? 0.794 : 1, g.ctx.currentTime, open ? 0.08 : 0.3);
  }
  /** The voice bus while sound is audible; the context may still be resuming. */
  protected voiceOutput() {
    const g = this.graph;
    return this.active && g && g.ctx.state !== 'closed' ? { ctx: g.ctx, bus: g.voiceBus } : undefined;
  }
  /** Current RMS on the voice bus (0 when silent). */
  voiceLevel() {
    const meter = this.graph?.voiceMeter;
    if (!meter) return 0;
    const samples = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(samples);
    return Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);
  }
  unlock() {
    this.unlocked = true;
    if (this.active && this.graph?.ctx.state !== 'running') this.resume();
  }
  private resume() {
    clearTimeout(this.pauseTimer);
    if (this.graph?.ctx.state === 'closed') {
      this.graph.ctx.onstatechange = null;
      this.retire(0, true);
      this.clearEffects();
      this.graph = undefined;
    }
    if (!this.graph) {
      this.session();
      const ctx = this.makeContext();
      if (!ctx) return;
      this.graph = build(ctx);
      this.mix();
      this.voicePocket(this.speaking);
      ctx.onstatechange = () => {
        if (ctx.state === 'running') {
          if (this.active) this.start();
          else this.pause();
        } else {
          this.retire(0, true);
          this.clearEffects();
        }
      };
    }
    const { ctx, master } = this.graph;
    ramp(master.gain, 1, ctx.currentTime, 0.03);
    if (ctx.state === 'running') this.start();
    else
      void ctx
        .resume()
        .then(() => this.start())
        .catch(() => {
          /* Retry on next trusted tap. */
        });
  }
  setHidden(hidden: boolean) {
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    if (hidden) this.pause();
    else if (this.active) this.resume();
  }
  private pause() {
    const g = this.graph;
    if (!g) return;
    clearTimeout(this.pauseTimer);
    this.retire(0.03, true);
    ramp(g.master.gain, 0, g.ctx.currentTime, 0.03);
    this.pauseTimer = setTimeout(() => {
      if (this.active || g !== this.graph) return;
      this.clearEffects();
      if (g.ctx.state !== 'closed') void g.ctx.suspend().catch(() => {});
    }, 60);
  }
  private clearEffects() {
    this.stopLaser();
    if (this.graph) clear(this.graph.effects);
  }
  private retire(fade: number, remember = false) {
    if (remember && this.current) this.resumeStep = this.current.position();
    this.current?.retire(fade);
    this.current = undefined;
  }
  private start() {
    const g = this.graph;
    if (!this.active || !this.settings.bgmOn || !g || g.ctx.state !== 'running' || this.current || this.playedMovie)
      return;
    this.current = playback(g, this.track, this.scene, this.layers, this.resumeStep);
    this.playedMovie = this.track === 'gattai';
  }
  music(track: Music, scene: Scene = {}) {
    if (typeof document !== 'undefined') document.documentElement.dataset.music = track;
    this.layers.stage = scene.stage;
    if (track === this.track && track !== 'gattai') return;
    this.retire(0.16);
    this.track = track;
    this.scene = scene;
    this.playedMovie = false;
    this.resumeStep = 0;
    this.layers.cap = 0;
    this.start();
  }
  layer({ capsuleStage }: { capsuleStage: number }) {
    this.layers.cap = Math.max(0, Math.min(3, capsuleStage));
  }
  private get output() {
    const g = this.graph;
    // Reserve space for the largest single recipe before scheduling its sources.
    return this.active &&
      this.settings.seOn &&
      g?.ctx.state === 'running' &&
      g.effects.reg.size <= maxSources - recipeReserve
      ? g
      : undefined;
  }
  effect(id: Effect, options?: Options) {
    const g = this.output;
    if (g) playEffect(g.fx, g.ctx.currentTime, id, options);
  }
  startLaser() {
    const g = this.output;
    if (g && !this.laser) this.laser = g.fx.laser(g.ctx.currentTime);
  }
  laserPitch(progress: number, speed: number) {
    this.laser?.pitch(progress, speed);
  }
  stopLaser() {
    this.laser?.stop();
    this.laser = undefined;
  }
  stop() {
    this.unlocked = false;
    this.pause();
  }
}
