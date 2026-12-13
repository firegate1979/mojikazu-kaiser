import { Voice } from './voice';

export type Music = 'base' | 'sortie';
type Effect = 'charge' | 'pack' | 'hint' | 'connect' | 'equip' | 'transform' | 'combine' | 'beam' | 'spark' | 'launch';
type Note = [number, number, number, OscillatorType?, number?];
const effects: Record<Effect, Note[]> = {
  charge: [[280,0,.09,'square',120],[560,.045,.16,'triangle',930]],
  launch: [[125,0,.32,'sawtooth',780],[523,.17,.14],[784,.25,.15],[1047,.33,.24]],
  pack: [[150,0,.12,'square',68],[390,.065,.16,'sawtooth',1260],[660,.17,.23],[880,.21,.28]],
  hint: [[392,0,.13],[523,.12,.22]],
  connect: [[160,0,.12,'square',76],[980,.09,.16],[1310,.18,.23]],
  equip: [[150,0,.13,'square',74],[205,.07,.13,'square',90],[620,.15,.17,'triangle',1040]],
  transform: [[110,0,.55,'sawtooth',1150],[260,.19,.44,'square',1200],[523,.55,.23],[659,.72,.23],[784,.88,.24],[1047,1.06,.52,'sawtooth'],[659,1.06,.46]],
  combine: [[523,0,.26,'sawtooth'],[659,0,.26,'triangle'],[180,.27,.12,'square',85],[250,.42,.14,'square',98],[660,.56,.26],[880,.69,.24],[1109,.84,.42]],
  beam: [[240,0,.42,'sawtooth',1750],[1420,.12,.44,'square',240],[1047,.42,.23],[1319,.55,.26],[1568,.7,.3],[2093,.88,.34]],
  spark: [[880,0,.13],[1180,.075,.2]],
};
const tracks = {
  base: { beat: .22, melody: [67,0,64,60,62,64,67,0,69,67,64,62,60,0,64,0], bass: [48,48,53,55] },
  sortie: { beat: .155, melody: [64,64,67,69,71,0,69,67,74,72,71,67,69,71,76,0], bass: [40,43,45,47] },
};
const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export class Sound {
  private context?: AudioContext;
  private musicBus?: GainNode;
  private effectsBus?: GainNode;
  private musicTimer?: ReturnType<typeof setInterval>;
  private readonly musicNodes = new Set<OscillatorNode>();
  private readonly effectNodes = new Set<OscillatorNode>();
  private laser?: { oscillator: OscillatorNode; gain: GainNode };
  private currentTrack: Music = 'base';
  private active = false;
  private settings = { sound: true, voice: true, bgm: .35, se: .7 };

  constructor(private readonly voice = new Voice(), private readonly makeContext = () => {
    const Context = globalThis.AudioContext ?? (globalThis as typeof globalThis & {
      webkitAudioContext?: typeof AudioContext;
    }).webkitAudioContext;
    return Context ? new Context() : undefined;
  }) {}

  configure(settings: typeof this.settings) {
    const wasMuted = !this.settings.sound;
    this.settings = { sound: settings.sound, voice: settings.voice, bgm: settings.bgm, se: settings.se };
    if (this.musicBus) this.musicBus.gain.value = settings.sound ? settings.bgm : 0;
    if (this.effectsBus) this.effectsBus.gain.value = settings.sound ? settings.se : 0;
    if (!settings.sound) this.stop();
    else if (wasMuted && this.active) this.unlock();
    if (!settings.voice) this.voice.stop();
  }

  unlock() {
    this.active = true;
    if (!this.settings.sound) return;
    if (this.settings.voice) this.voice.unlock();
    if (!this.context) {
      const nav = globalThis.navigator as (Navigator & { audioSession?: { type: string } }) | undefined;
      try { if (nav?.audioSession) nav.audioSession.type = 'playback'; } catch { /* Optional on Safari. */ }
      this.context = this.makeContext();
      if (!this.context) return;
      const compressor = this.context.createDynamicsCompressor();
      compressor.connect(this.context.destination);
      this.musicBus = this.context.createGain();
      this.musicBus.gain.value = this.settings.bgm;
      this.musicBus.connect(compressor);
      this.effectsBus = this.context.createGain();
      this.effectsBus.gain.value = this.settings.se;
      this.effectsBus.connect(compressor);
    }
    void this.context.resume().catch(() => {});
    if (!this.musicTimer) this.startTrack();
  }

  music(track: Music) {
    if (this.currentTrack === track) return;
    this.currentTrack = track;
    this.stopTrack();
    if (this.active && this.settings.sound) this.startTrack();
  }

  say(text: string) {
    if (this.active && this.settings.sound && this.settings.voice) this.voice.say(text);
  }

  stopVoice() { this.voice.stop(); }

  effect(effect: Effect) {
    if (!this.settings.sound || !this.context || !this.effectsBus) return;
    const bus = this.effectsBus;
    for (const [from, delay, duration, type, to] of effects[effect]) {
      this.tone(bus, this.effectNodes, from, this.context.currentTime + delay, duration, .115, type, to);
    }
  }

  startLaser() {
    if (!this.settings.sound || !this.context || !this.effectsBus || this.laser) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = 250;
    gain.gain.value = .12;
    oscillator.connect(gain);
    gain.connect(this.effectsBus);
    oscillator.start();
    this.laser = { oscillator, gain };
  }

  laserPitch(progress: number, speed: number) {
    if (this.laser && this.context) {
      this.laser.oscillator.frequency.setTargetAtTime(240 + progress * 470 + Math.min(210, speed * 4), this.context.currentTime, .045);
    }
  }

  stopLaser() {
    if (!this.laser) return;
    this.laser.oscillator.stop();
    this.laser.oscillator.disconnect();
    this.laser.gain.disconnect();
    this.laser = undefined;
  }

  stop() {
    this.stopTrack();
    this.stopLaser();
    this.voice.stop();
    this.stopNodes(this.effectNodes);
  }

  private stopNodes(nodes: Set<OscillatorNode>) {
    for (const oscillator of nodes) {
      oscillator.stop();
      oscillator.disconnect();
    }
    nodes.clear();
  }

  private stopTrack() {
    clearInterval(this.musicTimer);
    this.musicTimer = undefined;
    this.stopNodes(this.musicNodes);
  }

  private startTrack() {
    const context = this.context;
    const bus = this.musicBus;
    if (!context || !bus) return;
    const track = tracks[this.currentTrack];
    let step = 0;
    let nextBeat = context.currentTime + .03;
    const fill = () => {
      if (nextBeat < context.currentTime) nextBeat = context.currentTime;
      while (nextBeat < context.currentTime + .16) {
        const note = track.melody[step % track.melody.length];
        const bass = track.bass[Math.floor(step / 4) % 4];
        if (note) {
          this.tone(bus, this.musicNodes, frequency(note), nextBeat, track.beat * .94, .16,
            this.currentTrack === 'base' ? 'triangle' : 'sawtooth');
          if (step % 2 === 0) this.tone(bus, this.musicNodes, frequency(note - 7), nextBeat, track.beat * .7, .045);
        }
        if (step % 2 === 0) this.tone(bus, this.musicNodes, frequency(bass), nextBeat, track.beat * 1.6, .18, 'triangle');
        this.tone(bus, this.musicNodes, step % 2 ? 195 : 93, nextBeat, .075, .15, 'sine', 42);
        nextBeat += track.beat;
        step++;
      }
    };
    fill();
    this.musicTimer = setInterval(fill, 70);
  }

  private tone(bus: GainNode, nodes: Set<OscillatorNode>, hz: number, start: number,
    duration: number, volume: number, type: OscillatorType = 'triangle', to?: number) {
    const context = this.context!;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(hz, start);
    if (to) oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
    envelope.gain.setValueAtTime(.001, start);
    envelope.gain.linearRampToValueAtTime(volume, start + .012);
    envelope.gain.exponentialRampToValueAtTime(.001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(bus);
    nodes.add(oscillator);
    oscillator.onended = () => {
      nodes.delete(oscillator);
      oscillator.disconnect();
      envelope.disconnect();
    };
    oscillator.start(start);
    oscillator.stop(start + duration + .02);
  }
}

export const sound = new Sound();
