import { NeuralVoice, SpeechVoice, voiceIds } from './voice';
import { AudioEngine, type Settings } from './engine';
export type { Music } from './engine';

// Sentences most screens open with; fetched in the background after the first tap.
const common = ['ロケットで しゅつどう！', 'おと オン！', 'えきを タップ！', 'パーツを えらぼう！', 'なかまを タップ！',
  'もじレーザー！ すきな あそびを えらぼう！', 'ひかる コアは いくつ？', 'イッパツ・フルチャージ！', 'れんだ！',
  'ちょうとっきゅう カイザーライナー、しゅつげき！', 'シンカ・ガッタイ！', 'ナイス ガッタイ！', 'ミッション クリア！', 'きちへ おかえり！',
  'そうじゅう スタート！ そらを タップで ジャンプ！', 'キラーン！', 'だいしょうり！', 'シールドで はねかえせ！'];

export class Sound extends AudioEngine {
  private voiceOn = true;
  /** Which engine spoke last: 'neural' (recorded clip) or 'speech' (browser TTS fallback). */
  lastVoice: 'neural' | 'speech' | undefined;
  constructor(
    private readonly speech = new SpeechVoice(),
    makeContext?: () => AudioContext | undefined,
    readonly neural = new NeuralVoice(),
  ) {
    super(makeContext);
    let neuralOn = false, speechOn = false;
    neural.onSpeaking = (active) => this.voicePocket((neuralOn = active) || speechOn);
    speech.onSpeaking = (active) => this.voicePocket(neuralOn || (speechOn = active));
  }
  override configure(settings: Pick<Settings, 'sound' | 'bgm' | 'se'> & Partial<Settings> & { voice?: boolean }) {
    this.voiceOn = this.voiceWanted = settings.voice ?? true;
    if (!settings.sound || !this.voiceOn) this.stopVoice();
    super.configure({ bgmOn: true, seOn: true, ...settings });
  }
  override unlock() {
    const first = !this.active;
    super.unlock();
    if (!this.active || !this.voiceOn) return;
    this.speech.unlock();
    if (first) this.prefetch(common);
  }
  /** Start downloading (and decoding, once audio is running) the clips for these lines. */
  prefetch(texts: readonly string[]) {
    this.neural.prefetch(texts, this.voiceOutput()?.ctx);
  }
  override setHidden(hidden: boolean) {
    if (hidden) this.stopVoice();
    super.setHidden(hidden);
  }
  override stop() {
    super.stop();
    this.stopVoice();
  }
  say(text: string, enqueue = false) {
    if (!this.active || !this.voiceOn) return;
    const ids = voiceIds(text);
    const out = this.voiceOutput();
    if (!ids || !out) {
      if (import.meta.env?.DEV && !ids) console.warn('No neural voice clip for:', text);
      this.neural.stop();
      this.lastVoice = 'speech';
      this.speech.say(text, 1, enqueue);
      return;
    }
    if (!enqueue) this.speech.stop();
    this.lastVoice = 'neural';
    void this.neural.play(out, ids, enqueue).then((ok) => {
      // Offline and never heard before: let the browser voice read it instead.
      if (!ok && this.lastVoice === 'neural' && this.active && this.voiceOn) {
        this.lastVoice = 'speech';
        this.speech.say(text, 1, enqueue);
      }
    });
  }
  stopVoice() {
    this.neural.stop();
    this.speech.stop();
  }
  core(lit: number) {
    this.effect('coreOn', { stage: lit });
  }
  coreOff() {
    this.effect('coreOff');
  }
  chargePower(stage: number) {
    this.effect('chargeUp', { stage });
  }
  listen() {
    const tap = (e: Event) => {
      if (e.isTrusted) this.unlock();
    };
    const hide = () => this.setHidden(true);
    const sync = () => this.setHidden(document.hidden);
    sync();
    window.addEventListener('pointerup', tap, true);
    window.addEventListener('click', tap, true);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.removeEventListener('pointerup', tap, true);
      window.removeEventListener('click', tap, true);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', sync);
      document.removeEventListener('visibilitychange', sync);
      this.stop();
    };
  }
}
export const sound = new Sound();
