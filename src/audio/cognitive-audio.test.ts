import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { composeVoices } from '../learning/compose';
import { moraVoices, moraWordVoice } from '../learning/mora';
import { NeuralVoice, voiceIds } from './voice';
import { spokenTexts } from './voiceLines';
import { splitSpeech } from './voiceText';

it('両方の練習の指示・絵カード・語頭語尾の音が収録されている', () => {
  const voiced = new Set(spokenTexts());
  for (const line of [...composeVoices(),...moraVoices()]) {
    expect(voiced.has(line),line).toBe(true);
    const ids = voiceIds(line);
    expect(ids,line).toHaveLength(splitSpeech(line).length);
    for (const id of ids!) expect(readFileSync('public/voices/'+id+'.mp3').length).toBeGreaterThan(1000);
  }
});
it('既存の拍数専用案内を外し、単語の名前をそのまま収録する',()=>{
  expect(moraWordVoice('かめ')).toBe('かめ。');
  const script=readFileSync('scripts/voice-script.tsv','utf8');
  expect(script).toMatch(/\tかめ。\tかめ。\r?\n/);
  expect(script).toMatch(/\tさいごの おとは どっち？\t最後の音はどっち？\r?\n/);
  expect(script).not.toContain('おと ひとつに ひとつ、ランプを つけよう');
});

it('採点用の声は予約時ではなく自然終了で成功し、途中キャンセルは成功にしない',async()=>{
  const sources:Array<{onended:null|(()=>void)}>=[];
  const node=()=>({connect:()=>node(),disconnect:()=>{}});
  const ctx={
    ...node(), state:'running', currentTime:0,
    decodeAudioData:async()=>({duration:.2,sampleRate:100,getChannelData:()=>new Float32Array(20)}),
    createGain:()=>({...node(),gain:{value:1,cancelScheduledValues:()=>{},setValueAtTime:()=>{},linearRampToValueAtTime:()=>{}},context:{currentTime:0}}),
    createBufferSource:()=>{
      const src={...node(),start:()=>{},stop:()=>{},onended:null};
      sources.push(src);
      return src;
    },
  } as unknown as BaseAudioContext;
  const voice=new NeuralVoice(async()=>new ArrayBuffer(16));
  const out={ctx,bus:node() as unknown as AudioNode};
  const resolved=vi.fn();
  const natural=voice.play(out,['one','two'],false,true).then(resolved);
  await vi.waitFor(()=>expect(sources).toHaveLength(2));
  expect(resolved).not.toHaveBeenCalled();
  sources[0]!.onended?.();
  expect(resolved).not.toHaveBeenCalled();
  sources[1]!.onended?.();
  await natural;
  expect(resolved).toHaveBeenCalledExactlyOnceWith(true);
  const interrupted=voice.play(out,['one'],false,true);
  await vi.waitFor(()=>expect(sources).toHaveLength(3));
  voice.stop();
  await expect(interrupted).resolves.toBe(false);
});
