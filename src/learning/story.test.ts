import { describe,expect,it } from 'vitest';
import { splitSpeech } from '../audio/voiceText';
import { createStoryQuestion, isStory, storyCorrect, storyJudgement, storyValidSelection,
  storyVoices, storyReadings, type StoryCard, type StoryLevel, type StoryQuestion } from './story';

const levels=[1,2,3,4] as const;
function catalogue(level:StoryLevel) {
  const recent=new Set<string>(),questions:StoryQuestion[]=[];
  for(let i=0;i<200;i++) {
    const q=createStoryQuestion(level,()=>.65,recent);
    if(recent.has(q.id)) {
      if(q.id!==questions[0].id) throw Error('Must fall back to the oldest when exhausted');
      return questions;
    }
    questions.push(q);
    recent.add(q.id);
  }
  throw Error('Unbounded template pool');
}
const bank=levels.map(catalogue);
const all=bank.flat();
const distinct=(a:readonly StoryCard[])=>{
  for(const field of ['id','icon','label'] as const) expect(new Set(a.map(c=>c[field])).size).toBe(3);
  for(const c of a)expect(c.label).toMatch(/^[ぁ-んー ]+$/u);
};
const twoInOrder=(q:StoryQuestion)=>q.mode==='order'||q.mode==='events';
const complete=(q:StoryQuestion)=>q.cards.flatMap(({id})=>{
  if(q.mode==='delivery') return q.stations.map(s=>[id,s.id]);
  if(twoInOrder(q)) return q.cards.filter(c=>c.id!==id).map(c=>[id,c.id]);
  return [[id]];
});

describe('おはなし はいたつえき',()=>{
  it('reserves semantic IDs, not card positions, and replays a saved seed',()=>{
    expect(bank.map(qs=>qs.length)).toEqual([4,12,12,120]);
    expect(new Set(all.map(q=>q.id)).size).toBe(all.length);
    expect(new Set(all.map(q=>q.voice)).size).toBe(all.length);
    expect(isStory(null)).toBe(false);
    expect(isStory({kind:'gridMap'})).toBe(false);
    for(const q of all) {
      expect(isStory(q)).toBe(true);
      expect(q.id.startsWith('story:'+q.level+':')).toBe(true);
      expect(q.id.length).toBeLessThan(80);
    }
    for(const level of levels)for(const x of [-1,0,.28,.61,.99,1,NaN,Infinity]) {
      const recent=new Set(bank[level-1].slice(0,3).map(q=>q.id));
      const q=createStoryQuestion(level,()=>x,recent);
      expect(recent.has(q.id)).toBe(false);
      expect(createStoryQuestion(level,()=>x,recent)).toEqual(JSON.parse(JSON.stringify(q)));
      expect(storyCorrect(q,q.answer)).toBe(true);
    }
  });

  it('has one solution even across all legal two-tap combinations; incomplete taps never leak correctness',()=>{
    for(const q of all) {
      distinct(q.cards);
      if(q.mode==='delivery')distinct(q.stations);
      else expect(q.stations).toEqual([]);
      expect(storyJudgement(q,[])).toBe('pending');
      expect(storyCorrect(q,[])).toBe(false);
      const paths=complete(q);
      expect(paths.length).toBe(q.mode==='delivery'?9:twoInOrder(q)?6:3);
      expect(paths.every(ids=>storyValidSelection(q,ids))).toBe(true);
      expect(paths.filter(ids=>storyCorrect(q,ids))).toEqual([q.answer]);
      for(const ids of paths) {
        if(ids.length===2)expect(storyJudgement(q,[ids[0]])).toBe('pending');
        const expected=ids.join()===q.answer.join()?'correct':
          twoInOrder(q)&&ids.join()===[...q.answer].reverse().join()?'reversed':'wrong';
        expect(storyJudgement(q,ids)).toBe(expected);
      }
      for(const bad of [null,undefined,{},false,'',q.answer.join(),[q.answer],['unknown'],new Array(1),
        [1],[-1],[q.answer[0],q.answer[0]],[...q.answer,'unknown']]) {
        if(storyValidSelection(q,bad)||storyCorrect(q,bad))throw Error('Bad selection accepted: '+q.id);
      }
      if(q.mode==='delivery') {
        expect(storyJudgement(q,[...q.answer].reverse())).toBe('wrong');
        expect(storyValidSelection(q,[q.cards[0].id,q.cards[1].id])).toBe(false);
      }
    }
  });

  it('keeps the neutral badge answer-free; every sentence has a bounded Japanese reading',()=>{
    const voices=new Set<string>();
    for(const q of all) {
      expect(splitSpeech(q.voice)).toEqual(q.lines);
      expect(q.badge.text).toBe(q.prompt);
      expect(q.prompt).toMatch(/^[ぁ-んー 、！？]{1,22}$/u);
      for(const c of q.panels.flat())expect(q.prompt).not.toContain(c.label);
      [...q.lines,q.hint,q.win].forEach(text=>voices.add(text));
    }
    expect(voices.size).toBe(47);
    expect(storyVoices()).toHaveLength(voices.size);
    expect(new Set(storyVoices())).toEqual(voices);
    const readings=storyReadings();
    expect(new Set(Object.keys(readings))).toEqual(voices);
    expect(new Set(Object.values(readings)).size).toBe(voices.size);
    for(const text of voices) {
      expect(text).toMatch(/^[ぁ-んー 、]{1,30}[。！？]$/u);
      expect(readings[text]).toMatch(/^[ぁ-んァ-ヶー、\p{Script=Han}]+[。！？]$/u);
      expect(readings[text].at(-1)).toBe(text.at(-1));
    }
    expect(readings['ぱんださんが、ぱんを もって でんしゃに のりました。'])
      .toBe('パンダさんが、パンを持って、電車に乗りました。');
  });

  it('Lv1–3 link every spoken condition to its picture and distinguish reversal from a different item',()=>{
    for(const q of bank[0]) {
      const [a]=q.panels.flat();
      expect(q.mode).toBe('item');
      expect(q.lines).toEqual([a.label+'を つもう！']);
      expect(q.answer).toEqual([a.id]);
    }
    for(const q of bank[1]) {
      const [a,s]=q.panels.flat();
      expect(q.mode).toBe('delivery');
      expect(q.lines).toEqual([a.label+'を、'+s.label+'へ とどけよう！']);
      expect(q.answer).toEqual([a.id,s.id]);
      expect(new Set(q.stations.map(c=>c.color)).size).toBe(3);
      expect(q.stations.every(c=>/^#[a-f0-9]{6}$/i.test(c.color??''))).toBe(true);
    }
    const items=bank[0].map(q=>q.answer[0]);
    const pairs=items.flatMap(a=>items.filter(b=>a!==b).map(b=>a+':'+b));
    expect(bank[2].map(q=>q.answer.join(':')).sort()).toEqual(pairs.sort());
    for(const q of bank[2]) {
      const [a,b]=q.panels.flat();
      expect(q.mode).toBe('order');
      expect(q.lines).toEqual(['さいしょに、'+a.label+'を つもう！','つぎに、'+b.label+'を つもう！']);
      expect(q.answer).toEqual([a.id,b.id]);
    }
  });

  it('Lv4 asks one unambiguous question after two or three sentences, matching the picture sequence',()=>{
    const stories=bank[3];
    expect(['who','what','where','events'].map(m=>stories.filter(q=>q.mode===m).length)).toEqual([24,24,24,48]);
    for(const q of stories) {
      const [[p,a],[s],arrival]=q.panels;
      expect(q.lines[0]).toBe(p.label+'が、'+a.label+'を もって でんしゃに のりました。');
      expect(q.lines.at(-1)).toBe(q.prompt);
      if(q.mode==='events') {
        const [t]=arrival;
        expect(s.id).not.toBe(t.id);
        expect(q.lines.slice(1)).toEqual(['さいしょに、'+s.label+'に とまりました。',
          'つぎに、'+t.label+'に とまりました。','とまった じゅんに えきを えらぼう！']);
        expect(q.answer).toEqual([s.id,t.id]);
      } else {
        expect(q.panels).toHaveLength(2);
        expect(q.lines.slice(1)).toEqual([s.label+'に いきました。',q.mode==='who'?'だれが のったかな？':
          q.mode==='what'?'なにを もっていたかな？':'どの えきに いったかな？']);
        expect(q.answer).toEqual([q.mode==='who'?p.id:q.mode==='what'?a.id:s.id]);
      }
      for(const i of [0,1]) {
        const same=stories.filter(t=>t.panels[0][i].id===q.panels[0][i].id);
        expect(new Set(same.map(t=>t.panels[0][1-i].id)).size).toBeGreaterThan(1);
      }
    }
  });

  it('shuffles the correct picture across all slots without changing the semantic ID',()=>{
    for(const q of all) {
      const avoid=new Set(bank[q.level-1].map(t=>t.id));
      avoid.delete(q.id);
      const positions=q.answer.map(()=>new Set<number>());
      let state=37;
      const rng=()=>((state=state*16807%2147483647)/2147483647);
      for(let i=0;i<40;i++) {
        const sample=createStoryQuestion(q.level,rng,avoid);
        if(sample.id!==q.id||!storyCorrect(sample,q.answer))throw Error('Unstable ID: '+q.id);
        q.answer.forEach((id,k)=>{
          const cards=k===1&&q.mode==='delivery'?sample.stations:sample.cards;
          positions[k].add(cards.findIndex(c=>c.id===id));
        });
      }
      for(const slots of positions)expect(slots).toEqual(new Set([0,1,2]));
    }
  });
});
