import { Voice } from './voice';
import { AudioEngine, type Settings } from './engine';
export type { Music } from './engine';

export class Sound extends AudioEngine {
  private voiceOn = true;
  constructor(
    private readonly voice = new Voice(),
    makeContext?: () => AudioContext | undefined,
  ) {
    super(makeContext);
    voice.onSpeaking = (active) => this.voicePocket(active);
  }
  override configure(settings: Pick<Settings, 'sound' | 'bgm' | 'se'> & Partial<Settings> & { voice?: boolean }) {
    this.voiceOn = settings.voice ?? true;
    if (!settings.sound || !this.voiceOn) this.stopVoice();
    super.configure({ bgmOn: true, seOn: true, ...settings });
  }
  override unlock() {
    super.unlock();
    if (this.active && this.voiceOn) this.voice.unlock();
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
    if (this.active && this.voiceOn) this.voice.say(text, 1, enqueue);
  }
  stopVoice() {
    this.voice.stop();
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
