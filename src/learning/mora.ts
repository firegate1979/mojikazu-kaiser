import type { Base, Lv4 } from './brainTypes';

/**
 * Readings are ordinary Japanese mora, not the UTF-16 length of an arbitrary
 * label. This first curriculum deliberately omits っ・ん・長音・拗音, so each
 * explicitly reviewed kana below is also one audible beat.
 */
export const moraPictures = Object.freeze({
  いぬ:'🐶', いす:'🪑', うし:'🐮', うみ:'🌊', うさぎ:'🐰', ほし:'⭐', つき:'🌙', きつね:'🦊',
  きのこ:'🍄', ねこ:'🐱', こあら:'🐨', らくだ:'🐪', かさ:'☂️', かめ:'🐢', かに:'🦀',
  めがね:'👓', はな:'🌷', なす:'🍆', すし:'🍣', すいか:'🍉', しか:'🦌', さかな:'🐟',
  たこ:'🐙', たまご:'🥚', ごりら:'🦍', ふね:'🚢', りす:'🐿️', やま:'⛰️', くま:'🐻', ふく:'👕',
} as const);
export type MoraWord = keyof typeof moraPictures;
export const moraParts = (word: MoraWord) => [...word];
export const moraFirst = (word: MoraWord) => word[0];
export const moraLast = (word: MoraWord) => word[word.length-1];
export const moraWordVoice = (word: MoraWord) => word + '。';
// Existing quoted kana clip: important for the sound /ha/, not the particle /wa/.
export const moraSoundVoice = (sound: string) => '「'+sound+'」！';

const prompts = {
  1: ['おとは いくつ？', 'ことばを きいて、おと ひとつに ひとつ、ランプを つけよう！'],
  2: ['さいしょの おと', 'さいしょの おとが おなじ えを えらぼう！'],
  3: ['おとを つなごう', 'さいごの おとから はじまる えを えらぼう！'],
  4: ['みっつの えき', 'しりとりで みっつの えきを つなごう！'],
} as const;

type Level<T extends Lv4> = Base & { kind:'mora'; level:T; id:string };
type Choice = readonly [MoraWord,MoraWord,MoraWord];
export type MoraCount = Level<1> & { task:'count'; word:MoraWord; answer:2|3 };
export type MoraFirst = Level<2> & { task:'first'; sound:string; answer:MoraWord; choices:Choice };
export type MoraShortRoute = Level<3> & {
  task:'chain'; route:readonly [MoraWord,MoraWord]; choices:readonly [Choice];
};
export type MoraLongRoute = Level<4> & {
  task:'chain'; route:readonly [MoraWord,MoraWord,MoraWord]; choices:readonly [Choice,Choice];
};
export type MoraQuestion = MoraCount | MoraFirst | MoraShortRoute | MoraLongRoute;

// Three-station learning paths are authored, not unrestricted random walks.
// Alternate anchors give repeated practice without memorizing a single route.
const routes = [
  ['いす','すし','しか'], ['うし','しか','かさ'], ['ほし','しか','かに'],
  ['つき','きつね','ねこ'], ['かめ','めがね','ねこ'], ['ふね','ねこ','こあら'],
  ['はな','なす','すいか'], ['かさ','さかな','なす'], ['りす','すいか','かめ'],
  ['たこ','こあら','らくだ'], ['きのこ','こあら','らくだ'], ['たまご','ごりら','らくだ'],
  ['すいか','かめ','めがね'], ['なす','すし','しか'], ['すし','しか','かめ'],
] as const;

const words = Object.keys(moraPictures) as MoraWord[];
const roll = (rng:()=>number, size:number) => Math.max(0,Math.min(size-1,Math.floor((rng() || 0)*size)));
const pick = <T,>(list:readonly T[],rng:()=>number):T => list[roll(rng,list.length)];
function varied<T>(pool:readonly T[], rng:()=>number, avoid:ReadonlySet<string>, sign:(item:T)=>string) {
  const fresh=pool.filter(item=>!avoid.has(sign(item)));
  return pick(fresh.length ? fresh : pool,rng);
}
function makeChoices(answer:MoraWord,sound:string,exclude:readonly MoraWord[],rng:()=>number):Choice {
  // A distinct beginning for each card; prefer a similar length so children
  // cannot reliably guess by the duration of the recording alone.
  const same=words.filter(word=>word.length===answer.length && !exclude.includes(word));
  const other=words.filter(word=>word.length!==answer.length && !exclude.includes(word));
  const used=new Set([sound]);
  const distractors:MoraWord[]=[];
  for (let n=0;n<2;n++) {
    const pool=same.filter(word=>!used.has(moraFirst(word)));
    const card=pick(pool.length ? pool : other.filter(word=>!used.has(moraFirst(word))),rng);
    used.add(moraFirst(card));
    distractors.push(card);
  }
  const index=roll(rng,3);
  distractors.splice(index,0,answer);
  return [distractors[0],distractors[1],distractors[2]];
}
const signature = (level:Lv4,value:string) => 'mora:'+level+':'+value;
const base = <T extends Lv4>(level:T,value:string):Level<T> => ({
  kind:'mora', level, id:signature(level,value), prompt:prompts[level][0], voice:prompts[level][1],
});

export function createMora(level:Lv4,rng:()=>number,avoid:ReadonlySet<string>=new Set()):MoraQuestion {
  switch(level) {
    case 1: {
      const available=words.filter(word=>!avoid.has(signature(level,word)));
      const fresh=available.length ? available : words;
      const short=fresh.filter(word=>word.length===2), long=fresh.filter(word=>word.length===3);
      const word=pick(short.length && long.length ? roll(rng,2) ? long : short : fresh,rng);
      return {...base(level,word),task:'count',word,answer:word.length===2 ? 2 : 3};
    }
    case 2: {
      const answer=varied(words,rng,avoid,word=>signature(level,word));
      const sound=moraFirst(answer);
      return {...base(level,answer),task:'first',sound,answer,choices:makeChoices(answer,sound,[],rng)};
    }
    case 3: {
      const [start,end]=varied(routes,rng,avoid,r=>signature(level,r[0]+'-'+r[1]));
      return {...base(level,start+'-'+end),task:'chain',route:[start,end],
        choices:[makeChoices(end,moraLast(start),[start],rng)]};
    }
    case 4: {
      const route=varied(routes,rng,avoid,r=>signature(level,r.join('-')));
      const [start,mid,end]=route;
      return {...base(level,route.join('-')),task:'chain',route,
        choices:[makeChoices(mid,moraLast(start),route,rng), makeChoices(end,moraLast(mid),route,rng)]};
    }
  }
}

/** Finite, deterministic recording inventory; never sign all RNG permutations. */
export function moraVoices(): readonly string[] {
  return [...new Set([
    ...Object.values(prompts).map(p=>p[1]),
    ...words.map(moraWordVoice),
    ...words.flatMap(word=>moraParts(word).map(moraSoundVoice)),
  ])];
}
