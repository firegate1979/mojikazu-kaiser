import { describe,expect,it } from 'vitest';
import { createMora,moraFirst,moraLast,moraParts,moraPictures,moraSoundVoice,moraVoices,moraWordVoice,
  type MoraWord } from './mora';
import type { Lv4 } from './brainTypes';
import { splitSpeech } from '../audio/voiceText';

const rng=(seed:number)=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);

describe('おと・しりとりの出題',()=>{
  it('短い語は2〜3モーラ、促音・撥音・拗音・長音をまだ混ぜない',()=>{
    for(const word of Object.keys(moraPictures) as MoraWord[]) {
      expect(moraParts(word).length).toBeGreaterThanOrEqual(2);
      expect(moraParts(word).length).toBeLessThanOrEqual(3);
      expect(word).toMatch(/^[ぁ-ゖ]+$/u);
      expect(word).not.toMatch(/[ぁぃぅぇぉっゃゅょゎゕゖん]/u);
    }
    expect(new Set(Object.values(moraPictures)).size).toBe(Object.keys(moraPictures).length);
  });

  it.each([1,2,3,4] as const)('Lv%i: seeded, fair choices, and answerable without known kana',level=>{
    const bank=new Set<string>(), x=rng(804551);
    for(let i=0;i<110;i++) {
      const q=createMora(level,x,bank);
      bank.add(q.id);
      expect(q).toMatchObject({kind:'mora',level});
      if(q.task==='count') expect(q.answer).toBe(moraParts(q.word).length);
      else if(q.task==='first') {
        expect(new Set(q.choices.map(moraFirst)).size).toBe(3);
        expect(q.choices.filter(word=>moraFirst(word)===q.sound)).toEqual([q.answer]);
      } else {
        expect(q.route.length).toBe(level===4 ? 3 : 2);
        expect(new Set(q.route).size).toBe(q.route.length);
        expect(q.choices.length).toBe(q.route.length-1);
        q.choices.forEach((choices,index)=>{
          const future=q.route.slice(index+2);
          expect(new Set(choices.map(moraFirst)).size).toBe(3);
          expect(choices.filter(word=>moraFirst(word)===moraLast(q.route[index]))).toEqual([q.route[index+1]]);
          expect(choices).not.toContain(q.route[index]);
          future.forEach(word=>expect(choices).not.toContain(word));
        });
      }
    }
    expect(bank.size).toBeGreaterThanOrEqual(15);
    const a=createMora(level,rng(3)), b=createMora(level,rng(3));
    expect(b).toEqual(a);
    expect(createMora(level,rng(3),new Set([a.id])).id).not.toBe(a.id);
  });

  it('列挙音声は文・単語・単音に限定し、すべての再生を網羅する',()=>{
    const inventory=moraVoices(), words=Object.keys(moraPictures) as MoraWord[];
    expect(new Set(inventory).size).toBe(inventory.length);
    expect(inventory.filter(v=>v.endsWith('。'))).toHaveLength(words.length);
    for(const level of [1,2,3,4] as const satisfies readonly Lv4[]) {
      expect(inventory).toContain(createMora(level,rng(6)).voice);
    }
    words.forEach(word=>{
      expect(inventory).toContain(moraWordVoice(word));
      expect(splitSpeech(moraParts(word).map(moraSoundVoice).join(' ')))
        .toEqual(moraParts(word).map(sound=>expect.stringMatching(new RegExp('^「'+sound+'」！$'))));
      for(const part of moraParts(word)) expect(inventory).toContain(moraSoundVoice(part));
    });
  });
});
