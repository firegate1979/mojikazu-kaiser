import { NeuralVoice, voiceIds } from './voice';
import { diceLines } from './lines';
import { diceClip } from './diceClips';
import { AudioEngine, type Settings } from './engine';
export type { Music } from './engine';

// Sentences most screens open with; fetched in the background after the first tap.
const common = ['ロケットで しゅつどう！', 'おと オン！', 'えきを タップ！', 'パーツを えらぼう！', 'なかまを タップ！',
  'もじレーザー！ すきな あそびを えらぼう！', 'ひかる コアは いくつ？', 'イッパツ・フルチャージ！', 'れんだ！',
  'ちょうとっきゅう カイザーライナー、しゅつげき！', 'シンカ・ガッタイ！', 'ナイス ガッタイ！', 'ミッション クリア！', 'きちへ おかえり！',
  'そうじゅう スタート！ そらを タップで ジャンプ！', 'キラーン！', 'だいしょうり！', 'シールドで はねかえせ！'];

export class Sound extends AudioEngine {
  private voiceOn = true;
  private cancelReading?: () => void;
  constructor(
    makeContext?: () => AudioContext | undefined,
    readonly neural = new NeuralVoice(),
  ) {
    super(makeContext);
    neural.onSpeaking = active => this.voicePocket(active);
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
    void this.sayChecked(text, enqueue);
  }
  // Listening assessments can wait for real playback, not just scheduling.
  async sayChecked(text: string, enqueue = false, waitForEnd = false): Promise<boolean> {
    if (enqueue && this.cancelReading) return false;
    if (!enqueue) this.cancelStory();
    if (!this.active || !this.voiceOn) return false;
    const ids = voiceIds(text);
    const out = this.voiceOutput();
    if (!ids || !out) {
      if (import.meta.env?.DEV && !ids) console.warn('No neural voice clip for:', text);
      this.neural.stop();
      return false;
    }
    return this.neural.play(out, ids, enqueue, waitForEnd);
  }
  /** Only actual completion of every recorded clip is listening evidence.
   * Deadlines reject stalled downloads and stalled playback, never pass them.
   * All sentences are scheduled in order on one clock, without interleaving
   * a screen announcement or relying on a guessed sentence duration. */
  async playStory(lines: readonly string[]): Promise<boolean> {
    this.cancelStory();
    const out = this.voiceOutput();
    if (!this.active || !this.voiceOn || !out || !lines.length || out.ctx.state === 'closed') return false;
    const ids: string[] = [];
    for (const line of lines) {
      const part = voiceIds(line);
      if (!part) return false;
      ids.push(...part);
    }
    const { ctx } = out;
    return new Promise<boolean>(resolve => {
      let timer: ReturnType<typeof setTimeout>;
      const finish = (ended: boolean) => {
        if (this.cancelReading !== cancel) return;
        this.cancelReading = undefined;
        clearTimeout(timer);
        ctx.removeEventListener('statechange', stateChanged);
        const heard = ended && this.active && this.voiceOn && ctx.state === 'running';
        if (!heard) this.neural.stop();
        resolve(heard);
      };
      const cancel = () => finish(false);
      const stateChanged = () => { if (ctx.state !== 'running') cancel(); };
      this.cancelReading = cancel;
      ctx.addEventListener('statechange', stateChanged);
      timer = setTimeout(cancel, 6000);
      void this.neural.play(out, ids, false, true, {
        onScheduled: duration => {
          if (this.cancelReading !== cancel) return;
          clearTimeout(timer);
          timer = setTimeout(cancel, Math.max(0, duration) * 1000 + 4000);
        },
      }).then(finish, cancel);
    });
  }
  /** A retired question may not stop another screen's unrelated narration. */
  cancelStory() {
    this.cancelReading?.();
  }
  diceLanding(face: number, steps: number, willResume = false) {
    const caption = diceLines.landing(face, steps, willResume);
    if (!caption) return;
    this.effect('capTap', { stage: face || 1 });
    this.say(caption);
  }
  private beat(n:number) {
    const out=this.voiceOutput();
    const id=voiceIds(diceClip(n))?.[0];
    if(!out || !this.voiceOn || !id || this.cancelReading) return 0;
    const length=this.neural.playBeat(out,id);
    if(!length) this.effect('railTick');
    return length;
  }
  diceResult(face: number, compact=false) {
    if(compact) {
      this.effect('capTap',{stage:face});
      return this.beat(face);
    }
    const caption = diceLines.result(face);
    if (!caption) return;
    this.effect('capTap', { stage: face });
    this.say(caption);
  }
  diceCount(step: number, compact=false) {
    if(compact) return this.beat(step);
    const call = diceLines.count(step);
    if (call) this.say(call, true); // queue behind the die; never truncate the previous step
  }
  stopVoice() {
    if (this.cancelReading) this.cancelStory();
    else this.neural.stop();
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
