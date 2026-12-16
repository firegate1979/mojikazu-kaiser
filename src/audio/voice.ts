import { voiceManifest } from './voiceManifest';
import { splitSpeech } from './voiceText';

export type VoiceOutput = { ctx: BaseAudioContext; bus: AudioNode };
type Clip = { buffer: AudioBuffer; offset: number; duration: number; silent?: boolean };
type Playing = { source: AudioBufferSourceNode; gain: GainNode; interrupted?: () => void };

const base = (import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
export const voiceUrl = (id: string) => `${base}voices/${id}.mp3`;
/** Clip ids for every sentence of `text`, or undefined when any sentence has no recording. */
export function voiceIds(text: string) {
  const ids = splitSpeech(text).map((sentence) => voiceManifest[sentence]);
  return ids.length && ids.every(Boolean) ? ids : undefined;
}

const fadeOut = 0.025;
const sentenceGap = 0.09;

// Skip the encoder/TTS lead-in and tail so taps answer immediately and sentences join naturally.
function trim(buffer: AudioBuffer): Clip {
  const data = buffer.getChannelData(0);
  const threshold = 0.008;
  let first = 0;
  while (first < data.length && Math.abs(data[first]) < threshold) first++;
  let last = data.length - 1;
  while (last > first && Math.abs(data[last]) < threshold) last--;
  if (first >= last) return { buffer, offset: 0, duration: buffer.duration, silent:true };
  const rate = buffer.sampleRate;
  const offset = Math.max(0, first / rate - 0.02);
  const end = Math.min(buffer.duration, last / rate + 0.08);
  return { buffer, offset, duration: end - offset };
}

function decode(ctx: BaseAudioContext, data: ArrayBuffer) {
  return new Promise<AudioBuffer>((resolve, reject) => {
    // Older Safari only supports the callback form.
    const result = ctx.decodeAudioData(data.slice(0), resolve, reject) as Promise<AudioBuffer> | undefined;
    result?.then?.(resolve, reject);
  });
}

function running(ctx: BaseAudioContext, timeout = 1500) {
  if (ctx.state === 'running') return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      ctx.removeEventListener('statechange', check);
      resolve(ctx.state === 'running');
    };
    const check = () => {
      if (ctx.state === 'running') done();
    };
    const timer = setTimeout(done, timeout);
    ctx.addEventListener('statechange', check);
  });
}

/** Pre-recorded neural voice clips played through the Web Audio voice bus. */
export class NeuralVoice {
  private files = new Map<string, Promise<ArrayBuffer>>();
  private clips = new Map<string, Promise<Clip>>();
  private decoded = new Map<string, Clip>();
  private context?: BaseAudioContext;
  private playing = new Set<Playing>();
  private generation = 0;
  private queueEnd = 0;
  private pending: Promise<unknown> = Promise.resolve();
  onSpeaking?: (active: boolean) => void;
  /** Number of clips actually started, for diagnostics and tests. */
  started = 0;

  constructor(
    private readonly fetchClip = (url: string) =>
      fetch(url).then((response) => {
        if (!response.ok) throw new Error(`${response.status} ${url}`);
        return response.arrayBuffer();
      }),
  ) {}

  private file(id: string) {
    let file = this.files.get(id);
    if (!file) {
      file = this.fetchClip(voiceUrl(id));
      this.files.set(id, file);
      // Let a later request retry after a network failure.
      file.catch(() => this.files.delete(id));
    }
    return file;
  }

  private clip(ctx: BaseAudioContext, id: string) {
    if (this.context !== ctx) {
      this.context = ctx;
      this.clips.clear();
      this.decoded.clear();
    }
    let clip = this.clips.get(id);
    if (!clip) {
      clip = this.file(id).then((data) => decode(ctx, data)).then(trim);
      this.clips.set(id, clip);
      clip.then(value=>{
        if (this.clips.get(id)===clip) this.decoded.set(id,value);
      },()=>{
        if (this.clips.get(id)===clip) this.clips.delete(id);
      });
    }
    return clip;
  }

  prefetch(texts: readonly string[], ctx?: BaseAudioContext) {
    for (const text of texts)
      for (const id of voiceIds(text) ?? []) {
        const loading = ctx ? this.clip(ctx, id) : this.file(id);
        loading.catch(() => {});
      }
  }

  /** A visible pip is not an assessment. Start its predecoded cue now or
   * skip it: neither a slow fetch nor a suspended context can queue stale
   * numbers on top of a later count or a listening question. */
  playBeat(out: VoiceOutput, id: string): number {
    const clip=this.context===out.ctx ? this.decoded.get(id) : undefined;
    if(!clip || clip.silent || !(clip.duration>0) || out.ctx.state!=='running') return 0;
    if(this.queueEnd-out.ctx.currentTime>.02) return 0;
    this.schedule(out,[clip],true);
    this.onSpeaking?.(true);
    return Math.ceil(Math.max(clip.duration,this.queueEnd-out.ctx.currentTime-.005)*1000);
  }

  private schedule(out: VoiceOutput, clips: Clip[], enqueue:boolean, finish?:(ok:boolean)=>void) {
    let remaining=clips.length;
    const { ctx } = out;
    let at = Math.max(ctx.currentTime + 0.005, enqueue ? this.queueEnd : 0);
    for (const clip of clips) {
      const gain = ctx.createGain();
      const source = ctx.createBufferSource();
      source.buffer = clip.buffer;
      source.connect(gain).connect(out.bus);
      const entry:Playing = { source, gain, interrupted:finish ? ()=>finish(false) : undefined };
      this.playing.add(entry);
      source.onended = () => {
        // stop() also triggers ended in Web Audio. Ignore a stale event or
        // a duplicate callback, even if a platform already queued it.
        if (!this.playing.delete(entry)) return;
        source.disconnect();
        gain.disconnect();
        if (!this.playing.size) this.onSpeaking?.(false);
        if (--remaining===0) finish?.(true);
      };
      source.start(at, clip.offset, clip.duration);
      this.started++;
      at += clip.duration + sentenceGap;
    }
    this.queueEnd = at - sentenceGap;
  }

  /** Resolve on scheduling by default, or after natural playback when requested. */
  play(out: VoiceOutput, ids: readonly string[], enqueue = false, waitForEnd = false,
       assessment?: { onScheduled:(durationSeconds:number)=>void }): Promise<boolean> {
    if (!enqueue) this.stop();
    const generation = this.generation;
    const prior = enqueue ? this.pending : Promise.resolve();
    let finish:(ok:boolean)=>void = () => {};
    const finished=waitForEnd ? new Promise<boolean>(resolve=>{ finish=resolve; }) : undefined;
    const task = (async () => {
      let clips: Clip[];
      try {
        clips = await Promise.all(ids.map((id) => this.clip(out.ctx, id)));
      } catch {
        return false;
      }
      // A silent but decodable asset may be fine for effects, never for an
      // instruction. Validate the entire recording before playing any part.
      if (assessment && clips.some(c => c.silent || !(c.duration > 0) || !Number.isFinite(c.duration))) return false;
      await prior;
      if (generation !== this.generation) return false;
      if (!(await running(out.ctx)) || generation !== this.generation) return false;
      this.schedule(out,clips,enqueue,waitForEnd ? finish : undefined);
      assessment?.onScheduled(this.queueEnd - out.ctx.currentTime);
      if (clips.length) this.onSpeaking?.(true);
      return clips.length>0;
    })();
    this.pending = task;
    return finished ? task.then(ok=>ok ? finished : false) : task;
  }

  get speaking() {
    return this.playing.size > 0;
  }

  stop() {
    this.generation++;
    this.queueEnd = 0;
    this.pending = Promise.resolve();
    if (!this.playing.size) return;
    for (const { source, gain, interrupted } of this.playing) {
      interrupted?.();
      source.onended = null;
      try {
        const now = gain.context.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + fadeOut);
        source.stop(now + fadeOut + 0.005);
      } catch {
        /* Already stopped. */
      }
      setTimeout(() => {
        source.disconnect();
        gain.disconnect();
      }, (fadeOut + 0.05) * 1000);
    }
    this.playing.clear();
    this.onSpeaking?.(false);
  }
}
