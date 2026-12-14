import { Voice } from './voice';

export type Music = 'base' | 'sortie' | 'boss';
type Effect = 'splash'|'shatter'|'whoosh'|'rumble'|'orbit'|'sand'| 'roar'|'siren'|'gather'|'blaster'|'reflect'|'piyo'|'thud'|'boom' | 'shield' | 'goo' | 'charge' | 'release' | 'pack' | 'hint' | 'connect' | 'equip' | 'transform' | 'combine' | 'beam' | 'spark' | 'launch'
  | 'horn' | 'rail' | 'clank' | 'bigclank' | 'boost' | 'kiran'
  | 'kick' | 'punch' | 'spin' | 'slash' | 'thrust' | 'drill' | 'cannon' | 'funnel' | 'crack' | 'purify' | 'capsuleTap' | 'capsuleOpen';
type Note = [number, number, number, OscillatorType?, number?];
const effects: Record<Effect, Note[]> = {
  splash: [[340,0,.17,'sine',85],[720,.1,.26,'sine',1450]],
  shatter: [[1910,0,.16,'sine',2500],[2650,.06,.22,'sine',1720],[3260,.12,.18]],
  whoosh: [[145,0,.32,'triangle',630]],
  rumble: [[108,0,.39,'sawtooth',34],[76,.12,.36,'triangle',40]],
  orbit: [[260,0,.38,'sine',1420],[770,.1,.3,'triangle',170]],
  sand: [[112,0,.25,'triangle',42]],
  roar: [[92,0,.52,'sawtooth',215],[160,.28,.73,'triangle',54],[86,.38,.55,'sawtooth',42]],
  siren: [[540,0,.28,'sine',840],[840,.32,.28,'sine',540],[540,.64,.28,'sine',840],[840,.96,.28,'sine',540]],
  gather: [[165,0,1.8,'triangle',1450],[360,.68,1.14,'sine',1750]],
  blaster: [[960,0,.65,'sawtooth',90],[460,.05,.76,'triangle',48]],
  reflect: [[210,0,.16,'square',75],[1661,.03,.52],[2093,.055,.66],[2489,.09,.66]],
  piyo: [[1100,0,.14,'sine',2140],[1397,.2,.17,'sine',2637],[1100,.42,.14,'sine',2140]],
  thud: [[132,0,.45,'sine',32],[84,.04,.63,'triangle',38]],
  boom: [[210,0,.5,'sawtooth',48],[105,.12,.82,'triangle',32],[77,.22,.9,'sine',23]],
  shield: [[1319,0,.21,'triangle',2100],[2093,.045,.27],[2637,.08,.32]],
  goo: [[420,0,.18,'triangle',65],[102,.09,.17,'square',54]],
  horn: [[220,0,.48,'triangle'],[330,0,.42,'triangle'],[440,.06,.35,'sine']],
  rail: [[115,0,.12,'square',65],[88,.12,.10,'triangle',51]],
  clank: [[168,0,.12,'square',87],[990,.02,.13,'triangle',480]],
  bigclank: [[104,0,.23,'sawtooth',49],[388,.03,.22,'triangle',108]],
  boost: [[160,0,.28,'sawtooth',790]],
  kiran: [[1410,0,.13],[1880,.05,.16],[2490,.11,.23]],
  charge: [[280,0,.09,'square',120],[560,.045,.16,'triangle',930]],
  release: [[650,0,.1,'sine',160]],
  launch: [[125,0,.32,'sawtooth',780],[523,.17,.14],[784,.25,.15],[1047,.33,.24]],
  pack: [[150,0,.12,'square',68],[390,.065,.16,'sawtooth',1260],[660,.17,.23],[880,.21,.28]],
  hint: [[392,0,.13],[523,.12,.22]],
  connect: [[160,0,.12,'square',76],[980,.09,.16],[1310,.18,.23]],
  equip: [[150,0,.13,'square',74],[205,.07,.13,'square',90],[620,.15,.17,'triangle',1040]],
  transform: [[110,0,.55,'sawtooth',1150],[260,.19,.44,'square',1200],[523,.55,.23],[659,.72,.23],[784,.88,.24],[1047,1.06,.52,'sawtooth'],[659,1.06,.46]],
  combine: [[523,0,.26,'sawtooth'],[659,0,.26,'triangle'],[180,.27,.12,'square',85],[250,.42,.14,'square',98],[660,.56,.26],[880,.69,.24],[1109,.84,.42]],
  beam: [[240,0,.42,'sawtooth',1750],[1420,.12,.44,'square',240],[1047,.42,.23],[1319,.55,.26],[1568,.7,.3],[2093,.88,.34]],
  spark: [[880,0,.13],[1180,.075,.2]],
  kick: [[640,0,.24,'triangle',80],[230,.18,.13,'sawtooth',66]],
  punch: [[185,0,.12,'square',54],[198,.13,.1,'triangle',62]],
  spin: [[220,0,.21,'triangle',920],[240,.21,.22,'triangle',1140]],
  slash: [[950,0,.21,'sawtooth',190]],
  thrust: [[175,0,.22,'triangle',1150],[1040,.12,.14]],
  drill: [[150,0,.12,'sawtooth',210],[185,.08,.13,'sawtooth',250],[245,.17,.17,'sawtooth',145]],
  cannon: [[310,0,.12,'square',75],[325,.095,.12,'square',80],[340,.19,.15,'square',65]],
  funnel: [[890,.09,.08],[1180,.17,.10],[1720,.25,.16]],
  crack: [[380,0,.11,'square',92],[1570,.04,.17]],
  purify: [[660,0,.18],[880,.09,.21],[1175,.18,.33]],
  capsuleTap: [[215,0,.12,'square',105],[1710,.022,.14,'triangle',780]],
  capsuleOpen: [[175,0,.17,'square',66],[660,.08,.16],[880,.17,.2],[1320,.26,.36]],
};
const noiseEffects: Partial<Record<Effect, readonly [number, number, number]>> = {
  splash:[.39,500,5200], shatter:[.15,6800,2400], whoosh:[.32,2400,280],
  rumble:[.39,370,80], sand:[.35,1300,150],
  roar:[.38,420,120], blaster:[.38,2400,510], reflect:[.18,4300,1700], thud:[.31,370,84], boom:[.4,2100,150],
  release: [.075, 2100, 470], rail: [.2, 420, 210], clank: [.12, 2100, 920], bigclank: [.27, 1100, 280], boost: [.29, 540, 1990],
  kick: [.29, 3200, 240], punch: [.12, 930, 150], spin: [.44, 320, 3300],
  slash: [.19, 3750, 720], thrust: [.22, 620, 2800], drill: [.32, 1320, 2450],
  cannon: [.27, 900, 135], crack: [.14, 2700, 850],
  capsuleTap: [.09, 3200, 1150], capsuleOpen: [.22, 2100, 380],
};
const tracks = {
  boss: { beat: .132, melody: [62,69,74,0,72,69,65,69,63,70,75,74,72,70,69,0,
    62,65,69,74,77,76,74,72,69,72,76,81,79,76,73,69], bass: [38,34,36,33] },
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
  private readonly effectNodes = new Set<AudioScheduledSourceNode>();
  private noiseBuffer?: AudioBuffer;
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

  private transpose = 0;
  music(track: Music, transpose = 0) {
    if (this.currentTrack === track && transpose === this.transpose) return;
    this.transpose = transpose;
    this.currentTrack = track;
    if (typeof document !== 'undefined') document.documentElement.dataset.music = track;
    this.stopTrack();
    if (this.active && this.settings.sound) this.startTrack();
  }

  say(text: string, enqueue = false) {
    if (this.active && this.settings.sound && this.settings.voice) this.voice.say(text, 1, enqueue);
  }

  stopVoice() { this.voice.stop(); }

  effect(effect: Effect) {
    if (!this.settings.sound || !this.context || !this.effectsBus) return;
    const bus = this.effectsBus;
    const noise = noiseEffects[effect];
    if (noise) this.noise(bus, ...noise);
    for (const [from, delay, duration, type, to] of effects[effect]) {
      this.tone(bus, this.effectNodes, from, this.context.currentTime + delay, duration, .115, type, to);
    }
  }

  chargePower(power: number) {
    if (!this.settings.sound || !this.context || !this.effectsBus) return;
    const pitch = 370 * 2 ** ((power - 1) / 4);
    this.tone(this.effectsBus, this.effectNodes, pitch, this.context.currentTime, .18, .13, 'triangle', pitch * 1.6);
  }

  private noise(bus: GainNode, duration: number, from: number, to: number) {
    const context = this.context!;
    if (!this.noiseBuffer) {
      this.noiseBuffer = context.createBuffer(1, Math.ceil(context.sampleRate * .4), context.sampleRate);
      const samples = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const now = context.currentTime;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = this.noiseBuffer;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(to, now + duration);
    gain.gain.setValueAtTime(.3, now);
    gain.gain.exponentialRampToValueAtTime(.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    this.effectNodes.add(source);
    source.onended = () => {
      this.effectNodes.delete(source);
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    source.start(now);
    source.stop(now + duration);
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

  private stopNodes(nodes: Set<AudioScheduledSourceNode>) {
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
          this.tone(bus, this.musicNodes, frequency(note + this.transpose), nextBeat, track.beat * .94, .16,
            this.currentTrack === 'base' ? 'triangle' : 'sawtooth');
          if (step % 2 === 0) this.tone(bus, this.musicNodes, frequency(note + this.transpose - 7), nextBeat, track.beat * .7, .045);
        }
        if (step % 2 === 0) this.tone(bus, this.musicNodes, frequency(bass + this.transpose), nextBeat, track.beat * 1.6, .18, 'triangle');
        this.tone(bus, this.musicNodes, step % 2 ? 195 : 93, nextBeat, .075, .15, 'sine', 42);
        nextBeat += track.beat;
        step++;
      }
    };
    fill();
    this.musicTimer = setInterval(fill, 70);
  }

  private tone(bus: GainNode, nodes: Set<AudioScheduledSourceNode>, hz: number, start: number,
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
