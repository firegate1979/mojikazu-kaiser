export class Voice {
  private japaneseVoice?: SpeechSynthesisVoice;
  private ready = false;
  private readonly updateVoice = () => {
    const available = this.synth?.getVoices() ?? [];
    this.japaneseVoice = available.find(voice => voice.lang === 'ja-JP' && voice.localService)
      ?? available.find(voice => voice.lang.startsWith('ja'));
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
    this.synth.speak(message);
  }

  stop() { this.synth?.cancel(); }
}
