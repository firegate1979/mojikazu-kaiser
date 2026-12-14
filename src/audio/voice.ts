export class Voice {
  private japaneseVoice?: SpeechSynthesisVoice;
  private ready = false;
  private generation = 0;
  private current?: SpeechSynthesisUtterance;
  onSpeaking?: (active: boolean) => void;
  private readonly updateVoice = () => {
    const available = this.synth?.getVoices() ?? [];
    this.japaneseVoice =
      available.find((voice) => voice.lang === 'ja-JP' && voice.localService) ??
      available.find((voice) => voice.lang.startsWith('ja'));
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
    this.say(' ', 0);
  }

  say(text: string, volume = 1, enqueue = false) {
    if (!this.synth) return;
    if (!enqueue) this.stop();
    const message = this.utter(text);
    message.lang = 'ja-JP';
    message.rate = 0.88;
    message.pitch = 1.14;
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
