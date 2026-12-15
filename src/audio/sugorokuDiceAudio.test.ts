import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { diceLines, diceTexts } from './lines';
import { voiceIds } from './voice';
import { spokenTexts, voiceSentences } from './voiceLines';
import { splitSpeech } from './voiceText';

it('出目・途中停車・終点の切り詰め・移動ゼロを区別する', () => {
  expect([1, 2, 3, 4, 5, 6].map(diceLines.count)).toEqual(['いち！', 'に！', 'さん！', 'よん！', 'ご！', 'ろく！']);
  expect(diceLines.landing(3, 3)).toBe('さん！ さん ます すすむよ！');
  expect(diceLines.landing(3, 2, true)).toBe('さん！ まず に ます すすむよ！');
  expect(diceLines.landing(3, 2)).toBe('さん！ ここは に ます すすむよ！');
  expect(diceLines.landing(2, 1)).toBe('に！ ここは いち ます すすむよ！');
  expect(diceLines.landing(1, 0)).toBe('いち！ ここで とまるよ！');
  expect(diceLines.landing(0, 0)).toBe('ここで とまるよ！');
  expect(diceLines.count(0)).toBe('');
  for (const invalid of [-1, 1.5, NaN, 4]) expect(diceLines.landing(3, invalid)).toBe('');
});

it('全出目と停車の組合せを列挙し、出目と補足の両方を収録する', () => {
  const spoken = new Set(spokenTexts());
  for (const face of [1, 2, 3]) for (let steps = 0; steps <= face; steps++) {
    for (const resume of [true, false]) {
      const caption = diceLines.landing(face, steps, resume);
      expect(diceTexts).toContain(caption);
      expect(spoken.has(caption)).toBe(true);
      expect(voiceIds(caption)?.[0]).toBe(voiceIds(diceLines.count(face))![0]);
      expect(voiceIds(caption)).toHaveLength(2);
    }
  }
  for (const n of [1, 2, 3, 4, 5, 6]) {
    expect(voiceIds(diceLines.count(n))).toHaveLength(1);
    expect(spoken.has(diceLines.result(n))).toBe(true);
    expect(voiceIds(diceLines.result(n))).toHaveLength(2);
  }
  expect(diceLines.result(6)).toBe('ろく が でた！ ろく ます！');
  expect(diceLines.result(7)).toBe('');
});

it('補足8文すべてに音声があり、未収録の台詞がない', () => {
  const guides = ['ここで とまるよ！', 'いち ます すすむよ！', 'に ます すすむよ！', 'さん ます すすむよ！', 'まず いち ます すすむよ！', 'まず に ます すすむよ！',
    'ここは いち ます すすむよ！', 'ここは に ます すすむよ！'];
  expect(voiceSentences()).toEqual(expect.arrayContaining(guides));
  for (const line of diceTexts.flatMap(splitSpeech)) expect(voiceIds(line)).toHaveLength(1);
  const report = execFileSync(process.execPath, ['scripts/generate-voices.mjs', '--pending', '--list'], { encoding: 'utf8' });
  expect(report.trim()).toBe('0 pending clips');
});
