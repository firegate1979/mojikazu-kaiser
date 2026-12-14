import { voiceManifest } from './voiceManifest';
import { splitSpeech } from './voiceText';

export type VoiceOutput = { ctx: BaseAudioContext; bus: AudioNode };
type Clip = { buffer: AudioBuffer; offset: number; duration: number };
type Playing = { source: AudioBufferSourceNode; gain: GainNode };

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
  if (first >= last) return { buffer, offset: 0, duration: buffer.duration };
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
    }
    let clip = this.clips.get(id);
    if (!clip) {
      clip = this.file(id).then((data) => decode(ctx, data)).then(trim);
      this.clips.set(id, clip);
      clip.catch(() => this.clips.delete(id));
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

  /** Resolves false when the clips could not be loaded, so the caller can fall back. */
  play(out: VoiceOutput, ids: readonly string[], enqueue = false): Promise<boolean> {
    if (!enqueue) this.stop();
    const generation = this.generation;
    const prior = enqueue ? this.pending : Promise.resolve();
    const task = (async () => {
      let clips: Clip[];
      try {
        clips = await Promise.all(ids.map((id) => this.clip(out.ctx, id)));
      } catch {
        return false;
      }
      await prior;
      if (generation !== this.generation) return true;
      if (!(await running(out.ctx)) || generation !== this.generation) return true;
      const { ctx } = out;
      let at = Math.max(ctx.currentTime + 0.005, enqueue ? this.queueEnd : 0);
      for (const clip of clips) {
        const gain = ctx.createGain();
        const source = ctx.createBufferSource();
        source.buffer = clip.buffer;
        source.connect(gain).connect(out.bus);
        const entry = { source, gain };
        this.playing.add(entry);
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
          if (this.playing.delete(entry) && !this.playing.size) this.onSpeaking?.(false);
        };
        source.start(at, clip.offset, clip.duration);
        this.started++;
        at += clip.duration + sentenceGap;
      }
      this.queueEnd = at - sentenceGap;
      if (clips.length) this.onSpeaking?.(true);
      return true;
    })();
    this.pending = task;
    return task;
  }

  get speaking() {
    return this.playing.size > 0;
  }

  stop() {
    this.generation++;
    this.queueEnd = 0;
    this.pending = Promise.resolve();
    if (!this.playing.size) return;
    for (const { source, gain } of this.playing) {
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

const preferredVoices = [/Google 日本語/, /Kyoko/, /O-?Ren/, /Nanami/, /Haruka/];

/** Fallback for text without a recording (or offline before a clip was cached). */
export class SpeechVoice {
  private japaneseVoice?: SpeechSynthesisVoice;
  private ready = false;
  private generation = 0;
  private current?: SpeechSynthesisUtterance;
  onSpeaking?: (active: boolean) => void;
  private readonly updateVoice = () => {
    const available = (this.synth?.getVoices() ?? []).filter((voice) => voice.lang.replace('_', '-').startsWith('ja'));
    this.japaneseVoice =
      preferredVoices.map((name) => available.find((voice) => name.test(voice.name))).find(Boolean) ??
      available.find((voice) => voice.localService) ??
      available[0];
  };

  constructor(
    private readonly synth = globalThis.speechSynthesis,
    private readonly utter = (text: string) => new SpeechSynthesisUtterance(text),
  ) {}

  unlock() {
    if (!this.synth || this.ready) return;
    this.ready = true;
    this.updateVoice();
    this.synth.addEventListener('voiceschanged', this.updateVoice);
    // iOS only speaks after a first utterance inside a user gesture.
    this.say(' ', 0);
  }

  say(text: string, volume = 1, enqueue = false) {
    if (!this.synth) return;
    if (!enqueue) this.stop();
    const message = this.utter(text);
    message.lang = 'ja-JP';
    message.rate = 0.98;
    message.pitch = 1;
    message.volume = volume;
    if (this.japaneseVoice) message.voice = this.japaneseVoice;
    const generation = this.generation;
    message.onstart = () => {
      if (!volume || generation !== this.generation) return;
      this.current = message;
      this.onSpeaking?.(true);
    };
    message.onend = message.onerror = () => {
      if (this.current !== message) return;
      this.current = undefined;
      this.onSpeaking?.(false);
    };
    this.synth.speak(message);
  }

  stop() {
    this.generation++;
    if (this.current) this.onSpeaking?.(false);
    this.current = undefined;
    this.synth?.cancel();
  }
}
