import { describe,expect,it } from 'vitest';
import { createMora,moraFirst,moraLast,moraParts,moraPictures,moraSoundVoice,moraVoices,moraWordVoice,
  type MoraWord } from './mora';
import { splitSpeech } from '../audio/voiceText';

const rng=(seed:number)=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
const levels=[1,2,3,4] as const;

describe('語頭・語尾・しりとりの出題',()=>{
  it('読みと絵を固定し、表記で迷う語や連結できない語は使わない',()=>{
    const words=Object.keys(moraPictures) as MoraWord[];
    for(const word of words) {
      expect(moraParts(word).length).toBeGreaterThanOrEqual(2);
      expect(moraParts(word).length).toBeLessThanOrEqual(3);
      expect(word).toMatch(/^[ぁ-ゖ]+$/u);
      expect(word).not.toMatch(/[ぁぃぅぇぉっゃゅょゎゕゖんー]|(?:ああ|いい|うう|えい|ええ|おう|おお)/u);
    }
    for (const word of ['はな','うみ','すし','ふく','りんご','らっこ','ケーキ','ちょう']) expect(words).not.toContain(word);
    expect(new Set(Object.values(moraPictures)).size).toBe(words.length);
    expect(moraLast('たまご')).toBe('ご');
    expect(moraFirst('ごりら')).toBe('ご');
    expect(moraFirst('こあら')).not.toBe('ご');
  });

  it.each(levels)('Lv%i: 各12問以上、正解は一つ、同じseedは同じ出題',level=>{
    const bank=new Set<string>(), x=rng(804551);
    for(let i=0;i<100;i++) {
      const q=createMora(level,x,bank);
      bank.add(q.id);
      expect(q).toMatchObject({kind:'mora',level,task:['first','last','chain','chain'][level-1]});
      expect(q.id).toMatch(/^mora:v2:/);
      if(q.task==='first') {
        expect(q.choices).toHaveLength(2);
        expect(q.choices.filter(word=>moraFirst(word)===q.sound)).toEqual([q.answer]);
      } else if(q.task==='last') {
        expect(q.choices).toHaveLength(2);
        expect(new Set(q.choices)).toEqual(new Set([moraFirst(q.word),moraLast(q.word)]));
        expect(q.choices.filter(option=>option===moraLast(q.word))).toEqual([q.answer]);
      } else {
        expect(q.route.length).toBe(level===4 ? 3 : 2);
        expect(new Set(q.route).size).toBe(q.route.length);
        expect(q.choices.length).toBe(q.route.length-1);
        q.choices.forEach((choices,index)=>{
          expect(choices.length).toBe(level===4 ? 3 : 2);
          expect(new Set(choices.map(moraFirst)).size).toBe(choices.length);
          expect(choices.filter(word=>moraFirst(word)===moraLast(q.route[index]!))).toEqual([q.route[index+1]]);
          expect(choices).not.toContain(q.route[index]);
          q.route.slice(index+2).forEach(word=>expect(choices).not.toContain(word));
        });
      }
    }
    expect(bank.size).toBeGreaterThanOrEqual(12);
    const a=createMora(level,rng(3)), b=createMora(level,rng(3));
    expect(b).toEqual(a);
    expect(createMora(level,rng(3),new Set([a.id])).id).not.toBe(a.id);
  });

  it('指示・絵の名前・語頭語尾の読みを収録し、拍数の指示は収録しない',()=>{
    const inventory=moraVoices(), words=Object.keys(moraPictures) as MoraWord[];
    expect(new Set(inventory).size).toBe(inventory.length);
    expect(inventory.filter(v=>v.endsWith('。'))).toHaveLength(words.length);
    expect(inventory.join(' ')).not.toMatch(/ランプ|おとは いくつ/u);
    for(const level of levels) expect(inventory).toContain(createMora(level,rng(6)).voice);
    for(const word of words) {
      for(const clip of [moraWordVoice(word),moraSoundVoice(moraFirst(word)),moraSoundVoice(moraLast(word))]) {
        expect(inventory).toContain(clip);
        expect(splitSpeech(clip)).toEqual([clip]);
      }
    }
  });
});
