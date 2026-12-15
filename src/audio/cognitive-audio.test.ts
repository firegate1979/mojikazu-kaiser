import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { composeVoices } from '../learning/compose';
import { moraVoices, moraWordVoice } from '../learning/mora';
import { voiceIds } from './voice';
import { spokenTexts } from './voiceLines';
import { splitSpeech } from './voiceText';

it('両方の練習の指示・ヒント・拍・絵カードが収録されている', () => {
  const voiced = new Set(spokenTexts());
  for (const line of [...composeVoices(),...moraVoices()]) {
    expect(voiced.has(line),line).toBe(true);
    const ids = voiceIds(line);
    expect(ids,line).toHaveLength(splitSpeech(line).length);
    for (const id of ids!) expect(readFileSync('public/voices/'+id+'.mp3').length).toBeGreaterThan(1000);
  }
});
it('すしは丁寧語を足さず2拍の単語として鳴る',()=>{
  expect(moraWordVoice('すし')).toBe('すし。');
  expect(readFileSync('scripts/voice-script.tsv','utf8')).toMatch(/\tすし。\t寿司。\r?\n/);
});
