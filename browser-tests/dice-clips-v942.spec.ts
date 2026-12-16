import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { diceClip, diceClipMs, diceClipTexts } from '../src/audio/diceClips';
import { diceLines } from '../src/audio/lines';
import { startJourney } from '../src/game/save';
import { boardReducer } from '../src/game/sugoroku';
import { empty, launchBoard, prepare } from './tier1';
import { voiceIds } from '../src/audio/voice';

test('v9.4.2 短い数唱：六つの独立した録音を実復号し、早送りでも語尾を残せる', async ({ page, browserName }, info) => {
  test.skip(!info.project.name.endsWith('375x667'), '復号は画面サイズに依存しない');
  const words = ['いち', 'に', 'さん', 'よん', 'ご', 'ろく'];
  const ids = words.map((word, i) => {
    const key = diceClip(i + 1);
    expect(key).toBe(word + '。');
    expect(key).toBe(diceClipTexts[i]);
    const current = voiceIds(key);
    expect(current).toHaveLength(1);
    expect(current).not.toEqual(voiceIds(diceLines.count(i + 1)));
    return current![0];
  });
  expect(new Set(ids).size).toBe(6);
  expect([0, 1.5, 7, NaN].every(n => !diceClip(n) && !diceClipMs(n))).toBe(true);
  const files = ids.map(id => readFileSync('public/voices/' + id + '.mp3').toString('base64'));
  if (process.platform === 'win32' && browserName === 'webkit' &&
      !await page.evaluate(() => typeof OfflineAudioContext !== 'undefined')) return;

  for (const rate of [44100, 48000]) {
    const measured = await page.evaluate(async ({ files, rate }) => {
      const ctx = new OfflineAudioContext(1, rate, rate);
      return Promise.all(files.map(async data => {
        const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
        const clip = await ctx.decodeAudioData(bytes.buffer);
        const samples = clip.getChannelData(0);
        const peak = samples.reduce((p, x) => Math.max(p, Math.abs(x)), 0);
        // The shipping voice player removes only silence outside these margins.
        // WebKit can retain MP3 padding even with a gapless frame tag.
        const first = samples.findIndex(x => Math.abs(x) >= .008);
        let last = samples.length - 1;
        while (last > first && Math.abs(samples[last]) < .008) last--;
        const from = Math.max(0, first / clip.sampleRate - .02);
        const until = Math.min(clip.duration, last / clip.sampleRate + .08);
        return { peak, active: (last - first) / clip.sampleRate, ms: Math.ceil((until - from) * 1000) };
      }));
    }, { files, rate });
    console.log(browserName, rate, 'count ms', measured.map(m => m.ms).join('/'));
    for (const [i, m] of measured.entries()) {
      expect(m.peak, words[i]).toBeGreaterThan(.1);
      expect(m.peak, words[i]).toBeLessThan(.99);
      expect(m.active, words[i]).toBeGreaterThan(.16);
      expect(m.ms + 20, words[i]).toBeLessThanOrEqual(310);
      expect(diceClipMs(i + 1)).toBeLessThanOrEqual(275);
      if (browserName === 'chromium') expect(Math.abs(m.ms - diceClipMs(i + 1))).toBeLessThanOrEqual(1);
    }
  }
});

type Beat = { value: number; at: number; duration: number; plate: number; earlyStop: boolean };

test('v9.4.2 実盤面：早送りでも出目の一語→着地と同じ六語、切断も重なりもなし', async ({ page, browserName }, info) => {
  test.skip(!info.project.name.endsWith('375x667'), '各エンジンで一度');
  test.skip(process.platform === 'win32' && browserName === 'webkit' &&
    !await page.evaluate(() => typeof AudioContext !== 'undefined'), 'Web Audio がない環境');
  // Match decoded buffers by the exact MP3 bytes, not file durations or
  // request order. Observe the real player without replacing its clock.
  const payloads = diceClipTexts.map(text =>
    readFileSync('public/voices/' + voiceIds(text)![0] + '.mp3').toString('base64'));
  await page.addInitScript(files => {
    const decoded = new WeakMap<AudioBuffer, number>();
    const playing = new WeakMap<AudioBufferSourceNode, Beat>();
    const ready = new Set<number>(), beats: Beat[] = [];
    Object.assign(window, { diceAudio: { ready, beats } });
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function(this: BaseAudioContext, bytes: ArrayBuffer, ...args: unknown[]) {
      const id = bytes.byteLength < 5000 ? files.indexOf(btoa(String.fromCharCode(...new Uint8Array(bytes)))) : -1;
      const result = Reflect.apply(decode, this, [bytes, ...args]) as Promise<AudioBuffer>;
      if (id >= 0) void result.then(b => { decoded.set(b, id + 1); ready.add(id + 1); });
      return result;
    } as typeof decode;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(this: AudioBufferSourceNode, ...args: number[]) {
      const result = Reflect.apply(start, this, args);
      const value = this.buffer && decoded.get(this.buffer);
      if (value) {
        const plate = Number(document.querySelector('[data-step-reached]')?.getAttribute('data-step-pos'));
        const beat = { value, at: args[0], duration: args[2], plate, earlyStop: false };
        beats.push(beat);
        playing.set(this, beat);
      }
      return result;
    } as typeof start;
    const stop = AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.stop = function(this: AudioBufferSourceNode, at = 0) {
      const beat = playing.get(this);
      if (beat && at < beat.at + beat.duration) beat.earlyStop = true;
      return Reflect.apply(stop, this, [at]);
    };
  }, payloads);
  const save = startJourney({ ...empty('ao'), sound: true, voice: true, reducedFx: false }, 'ao', () => .583);
  const ride = save.sugoroku!;
  ride.board = boardReducer(ride.board, { type: 'solve', index: 0, slotId: 'departure' });
  const errors = await prepare(page, save, browserName === 'webkit');
  const field = await launchBoard(page);
  await expect(field).toHaveAttribute('data-phase', 'idle');
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'diceAudio').ready.size)).toBe(6);
  await field.locator('.sg-die').evaluate(node => {
    const rng = Math.random;
    try {
      Math.random = () => .99;
      (node.querySelector('input') ?? node as HTMLElement).click();
    } finally { Math.random = rng; }
  });
  await field.locator('.sg-hasten').tap();
  await expect(field).toHaveAttribute('data-speed', 'fast');
  await expect(field).toHaveAttribute('data-phase', 'question', { timeout: 30000 });
  const beats: Beat[] = await page.evaluate(() => Reflect.get(window, 'diceAudio').beats);
  expect(beats.map(b => b.value)).toEqual([6, 1, 2, 3, 4, 5, 6]);
  expect(beats.slice(1).map(b => b.plate)).toEqual([1, 2, 3, 4, 5, 6]);
  for (const [i, b] of beats.entries()) {
    expect(b.earlyStop).toBe(false);
    expect(b.duration).toBeGreaterThan(.16);
    if (i) expect(b.at).toBeGreaterThanOrEqual(beats[i - 1].at + beats[i - 1].duration);
  }
  expect(errors).toEqual([]);
});
