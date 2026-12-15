import type { Base, Lv4 } from './brainTypes';

/**
 * Author-reviewed names for these particular pictures. No ん, small kana,
 * long-vowel spellings or category-ambiguous pictures in this activity.
 * Voiced and unvoiced kana stay distinct (ごりら starts with ご, not こ).
 */
export const moraPictures = Object.freeze({
  いぬ:'🐶', いす:'🪑', うし:'🐮', うさぎ:'🐰', ほし:'⭐', つき:'🌙', きつね:'🦊',
  きのこ:'🍄', ねこ:'🐱', こあら:'🐨', らくだ:'🐪', かさ:'☂️', かめ:'🐢', かに:'🦀',
  めがね:'👓', なす:'🍆', すいか:'🍉', しか:'🦌', さかな:'🐟',
  たこ:'🐙', たまご:'🥚', ごりら:'🦍', ふね:'🚢', りす:'🐿️', やま:'⛰️', くま:'🐻',
} as const);
export type MoraWord = keyof typeof moraPictures;
export type MoraSound = string;
// The dictionary above is deliberately restricted to one kana per audible
// unit. Do not use these helpers to split an arbitrary Japanese label.
export const moraParts = (word: MoraWord) => [...word];
export const moraFirst = (word: MoraWord):MoraSound => moraParts(word)[0]!;
export const moraLast = (word: MoraWord):MoraSound => moraParts(word).at(-1)!;
export const moraWordVoice = (word: MoraWord) => word + '。';
export const moraSoundVoice = (sound: MoraSound) => '「'+sound+'」！';

const prompts = {
  1: ['さいしょの おと', 'さいしょの おとが おなじ えを えらぼう！'],
  2: ['さいごの おと', 'さいごの おとは どっち？'],
  3: ['ふたつの えき', 'さいごの おとから はじまる えを えらぼう！'],
  4: ['みっつの えき', 'しりとりで みっつの えきを つなごう！'],
} as const;

type Level<T extends Lv4> = Base & { kind:'mora'; level:T; id:string };
type Pair<T> = readonly [T,T];
type Triple<T> = readonly [T,T,T];
export type MoraFirst = Level<1> & { task:'first'; sound:MoraSound; answer:MoraWord; choices:Pair<MoraWord> };
export type MoraLast = Level<2> & { task:'last'; word:MoraWord; answer:MoraSound; choices:Pair<MoraSound> };
export type MoraShortRoute = Level<3> & {
  task:'chain'; route:Pair<MoraWord>; choices:readonly [Pair<MoraWord>];
};
export type MoraLongRoute = Level<4> & {
  task:'chain'; route:Triple<MoraWord>; choices:Pair<Triple<MoraWord>>;
};
export type MoraQuestion = MoraFirst | MoraLast | MoraShortRoute | MoraLongRoute;

// Authored routes, not arbitrary walks. Alternate anchors give repeated
// practice without revealing the next correct word in the preceding choices.
const routes = [
  ['うし','しか','かさ'], ['ほし','しか','かに'], ['つき','きつね','ねこ'],
  ['かめ','めがね','ねこ'], ['ふね','ねこ','こあら'], ['かさ','さかな','なす'],
  ['りす','すいか','かめ'], ['たこ','こあら','らくだ'], ['きのこ','こあら','らくだ'],
  ['たまご','ごりら','らくだ'], ['すいか','かめ','めがね'], ['なす','すいか','かめ'],
  ['しか','かめ','めがね'], ['きつね','ねこ','こあら'], ['めがね','ねこ','こあら'],
  ['ねこ','こあら','らくだ'], ['さかな','なす','すいか'],
] as const satisfies readonly Triple<MoraWord>[];

const words = Object.keys(moraPictures) as MoraWord[];
const isShort = (word:MoraWord)=>moraParts(word).length===2;
const plain = (word:MoraWord)=>!/[がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ]/u.test(word);
const simpleWords=words.filter(word=>isShort(word) && plain(word) && moraFirst(word)!==moraLast(word));
// One starting sound per question in the introductory deck, with a separate
// 16-word bank for the end-sound selector.
const firstWords=[...new Map(simpleWords.map(word=>[moraFirst(word),word])).values()];
// Extend the opening-sound deck with straightforward three-kana animals or objects.
for (const word of ['きつね','こあら','さかな','めがね','らくだ'] as const) {
  if (!firstWords.some(item=>moraFirst(item)===moraFirst(word))) firstWords.push(word);
}

const roll = (rng:()=>number, size:number) => Math.max(0,Math.min(size-1,Math.floor((rng() || 0)*size)));
const pick = <T,>(list:readonly T[],rng:()=>number):T => list[roll(rng,list.length)]!;
function varied<T>(pool:readonly T[], rng:()=>number, avoid:ReadonlySet<string>, sign:(item:T)=>string) {
  const fresh=pool.filter(item=>!avoid.has(sign(item)));
  return pick(fresh.length ? fresh : pool,rng);
}

const twins = ['かが','きぎ','くぐ','けげ','こご','さざ','しじ','すず','せぜ','そぞ',
  'ただ','ちぢ','つづ','てで','とど','はばぱ','ひびぴ','ふぶぷ','へべぺ','ほぼぽ'];
const sameFamily = (a:MoraSound,b:MoraSound)=>a===b || twins.some(group=>group.includes(a) && group.includes(b));
function makeChoices(answer:MoraWord,sound:MoraSound,exclude:readonly MoraWord[],rng:()=>number,count:2):Pair<MoraWord>;
function makeChoices(answer:MoraWord,sound:MoraSound,exclude:readonly MoraWord[],rng:()=>number,count:3):Triple<MoraWord>;
function makeChoices(answer:MoraWord,sound:MoraSound,exclude:readonly MoraWord[],rng:()=>number,count:2|3):readonly MoraWord[] {
  const distractors:MoraWord[]=[];
  const bank=words.filter(word=>!exclude.includes(word) && !sameFamily(moraFirst(word),sound));
  for (let i=0;i<count-1;i++) {
    const pool=bank.filter(word=>!distractors.some(w=>sameFamily(moraFirst(w),moraFirst(word))));
    const same=pool.filter(word=>word.length===answer.length);
    distractors.push(pick(same.length ? same : pool,rng));
  }
  distractors.splice(roll(rng,count),0,answer);
  return distractors;
}

const signature = (level:Lv4,value:string) => `mora:v2:${level}:${value}`;
const base = <T extends Lv4>(level:T,value:string):Level<T> => ({
  kind:'mora', level, id:signature(level,value), prompt:prompts[level][0], voice:prompts[level][1],
});

export function createMora(level:Lv4,rng:()=>number,avoid:ReadonlySet<string>=new Set()):MoraQuestion {
  switch(level) {
    case 1: {
      const answer=varied(firstWords,rng,avoid,word=>signature(level,word));
      const sound=moraFirst(answer);
      return {...base(level,answer),task:'first',sound,answer,choices:makeChoices(answer,sound,[],rng,2)};
    }
    case 2: {
      const word=varied(simpleWords,rng,avoid,item=>signature(level,item));
      const answer=moraLast(word), wrong=moraFirst(word);
      const choices:Pair<MoraSound>=roll(rng,2)===0 ? [answer,wrong] : [wrong,answer];
      return {...base(level,word),task:'last',word,answer,choices};
    }
    case 3: {
      const [start,end]=varied(routes,rng,avoid,r=>signature(level,r[0]+'-'+r[1]));
      return {...base(level,start+'-'+end),task:'chain',route:[start,end],
        choices:[makeChoices(end,moraLast(start),[start,end],rng,2)]};
    }
    case 4: {
      const route=varied(routes,rng,avoid,r=>signature(level,r.join('-')));
      const [start,mid,end]=route;
      return {...base(level,route.join('-')),task:'chain',route,
        choices:[makeChoices(mid,moraLast(start),route,rng,3), makeChoices(end,moraLast(mid),route,rng,3)]};
    }
  }
}

export function moraVoices(): readonly string[] {
  return [...new Set([
    ...Object.values(prompts).map(p=>p[1]),
    ...words.map(moraWordVoice),
    ...words.flatMap(word=>moraParts(word).map(moraSoundVoice)),
  ])];
}
