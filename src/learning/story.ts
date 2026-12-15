import type { Badge, Base, Lv4 } from './brainTypes';

export type StoryLevel=Lv4;
export type StoryMode='item'|'delivery'|'order'|'who'|'what'|'where'|'events';
export type StoryCard=Readonly<{id:string; icon:string; label:string; color?:string}>;
export type StoryJudgement='pending'|'correct'|'reversed'|'wrong';
export type StoryQuestion=Readonly<Base & {
  kind:'story'; id:string; level:StoryLevel; mode:StoryMode; badge:Badge;
  /** The whole stream, including the final question. Never auto-speak it a second time. */
  lines:readonly string[];
  cards:readonly StoryCard[]; stations:readonly StoryCard[];
  /** For visual practice and the post-answer reveal only. */
  panels:readonly (readonly StoryCard[])[];
  answer:readonly string[]; hint:string; win:string;
}>;
export const isStory=(q:{kind:string}|null|undefined):q is StoryQuestion=>q?.kind==='story';

const cargo:readonly StoryCard[]=[
  {id:'apple',label:'りんご',icon:'🍎'}, {id:'banana',label:'ばなな',icon:'🍌'},
  {id:'berry',label:'いちご',icon:'🍓'}, {id:'bread',label:'ぱん',icon:'🍞'},
];
const people:readonly StoryCard[]=[
  {id:'bear',label:'くまさん',icon:'🐻'}, {id:'rabbit',label:'うさぎさん',icon:'🐰'},
  {id:'cat',label:'ねこさん',icon:'🐱'}, {id:'panda',label:'ぱんださん',icon:'🐼'},
];
const stops:readonly StoryCard[]=[
  {id:'star',label:'ほしの えき',icon:'⭐',color:'#ffd35b'},
  {id:'sea',label:'うみの えき',icon:'🌊',color:'#75cbff'},
  {id:'flower',label:'はなの えき',icon:'🌸',color:'#ffa4cc'},
];
const requests={
  who:'だれが のったかな？', what:'なにを もっていたかな？',
  where:'どの えきに いったかな？', events:'とまった じゅんに えきを えらぼう！',
};
export const storyCopy={
  item:'にもつは どれ？', delivery:'にもつと えきは どれ？', order:'じゅんに つもう！',
  ...requests, hint:'えを みて かんがえよう！', win:'はいたつ せいこう！',
} as const;

type Template=Pick<StoryQuestion,'id'|'level'|'mode'|'lines'|'panels'|'answer'>;
function templates(level:StoryLevel) {
  const out:Template[]=[];
  const add=(mode:StoryMode,lines:string[],panels:StoryCard[][],...answer:StoryCard[])=>{
    const id=['story',level,mode,...panels.flat().map(c=>c.id)].join(':');
    out.push({id,level,mode,lines,panels,answer:answer.map(c=>c.id)});
  };
  if(level===1)for(const a of cargo) add('item',[a.label+'を つもう！'],[[a]],a);
  if(level===2)for(const a of cargo)for(const s of stops)
    add('delivery',[a.label+'を、'+s.label+'へ とどけよう！'],[[a],[s]],a,s);
  if(level===3)for(const a of cargo)for(const b of cargo)if(a!==b)
    add('order',['さいしょに、'+a.label+'を つもう！','つぎに、'+b.label+'を つもう！'],[[a],[b]],a,b);
  if(level===4)for(const [i,p] of people.entries())for(const a of [cargo[i],cargo[(i+1)%cargo.length]]) {
    // Neither a passenger nor an item determines the other. All three stations
    // and both orders of every pair of stops appear for every introduction.
    const first=p.label+'が、'+a.label+'を もって でんしゃに のりました。';
    for(const s of stops) {
      const trip=s.label+'に いきました。';
      for(const mode of ['who','what','where'] as const)
        add(mode,[first,trip,requests[mode]],[[p,a],[s]],mode==='who'?p:mode==='what'?a:s);
      for(const t of stops)if(s!==t) add('events',[
        first,'さいしょに、'+s.label+'に とまりました。','つぎに、'+t.label+'に とまりました。',requests.events,
      ],[[p,a],[s],[t]],s,t);
    }
  }
  return out;
}

const catalog:Partial<Record<StoryLevel,Template[]>>={};
const pool=(level:StoryLevel)=>catalog[level]??=templates(level);
const levels=[1,2,3,4] as const;
export const storyVoices=()=>[...new Set([
  ...levels.flatMap(level=>pool(level).flatMap(t=>t.lines)),storyCopy.hint,storyCopy.win,
])];

function drawIndex(n:number,rng:()=>number) {
  const x=rng();
  return Number.isFinite(x)?Math.min(n-1,Math.max(0,Math.floor(x*n))):0;
}
function shuffled(list:readonly StoryCard[],rng:()=>number) {
  const result=[...list];
  for(let i=result.length-1;i>0;i--){
    const j=drawIndex(i+1,rng);
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}
function cardsFor(t:Template,rng:()=>number) {
  const values=t.mode==='who'?people:t.mode==='where'||t.mode==='events'?stops:cargo;
  const targets=values.filter(c=>t.answer.includes(c.id));
  const others=shuffled(values.filter(c=>!t.answer.includes(c.id)),rng);
  return shuffled([...targets,...others.slice(0,3-targets.length)],rng);
}
export function createStoryQuestion(level:StoryLevel,rng:()=>number=Math.random,
  avoid:ReadonlySet<string>=new Set()):StoryQuestion {
  const all=pool(level);
  let candidates=all.filter(t=>!avoid.has(t.id));
  if(!candidates.length) {
    // Reserve semantic IDs, not merely the positions of shuffled cards.
    for(const id of avoid) {
      const oldest=all.find(t=>t.id===id);
      if(oldest){candidates=[oldest];break;}
    }
    if(!candidates.length)candidates=all;
  }
  if(level===4) {
    const families=[...new Set(candidates.map(t=>t.mode))];
    const chosen=families[drawIndex(families.length,rng)];
    candidates=candidates.filter(t=>t.mode===chosen);
  }
  const t=candidates[drawIndex(candidates.length,rng)];
  const prompt=storyCopy[t.mode];
  return {...t,kind:'story',voice:t.lines.join(' '),prompt,hint:storyCopy.hint,win:storyCopy.win,
    badge:{icon:'📢',text:prompt}, cards:cardsFor(t,rng),stations:level===2?shuffled(stops,rng):[]};
}

/** A valid prefix is not a verdict. In particular, tapping the second item
 * first mustn't disclose the right order or allow a wrong pair to pass. */
export function storyValidSelection(q:StoryQuestion,value:unknown):value is string[] {
  if(!Array.isArray(value)||value.length>q.answer.length)return false;
  for(let i=0;i<value.length;i++) {
    const valid=q.mode==='delivery'&&i===1?q.stations:q.cards;
    if(!valid.some(c=>c.id===value[i])||(i===1&&value[0]===value[1]))return false;
  }
  return true;
}
export function storyJudgement(q:StoryQuestion,ids:readonly string[]):StoryJudgement {
  if(!storyValidSelection(q,ids))return 'wrong';
  if(ids.length<q.answer.length)return 'pending';
  if(ids.every((v,i)=>v===q.answer[i]))return 'correct';
  if((q.mode==='order'||q.mode==='events')&&ids[0]===q.answer[1]&&ids[1]===q.answer[0])return 'reversed';
  return 'wrong';
}
export const storyCorrect=(q:StoryQuestion,value:unknown):boolean=>
  storyValidSelection(q,value)&&storyJudgement(q,value)==='correct';

/** Generation-time dictionary only. Child-facing data above always stays in kana. */
export function storyReadings():Record<string,string> {
  const words:Record<string,string>={
    'りんご':'リンゴ','ばなな':'バナナ','いちご':'イチゴ','ぱん':'パン',
    'くまさん':'クマさん','うさぎさん':'ウサギさん','ねこさん':'ネコさん','ぱんださん':'パンダさん',
    'ほしの えき':'星の駅','うみの えき':'海の駅','はなの えき':'花の駅',
    'さいしょに':'最初に','つぎに':'次に','つもう':'積もう','とどけよう':'届けよう',
    'もって でんしゃに のりました':'持って、電車に乗りました',
    'とまりました':'停まりました','いきました':'行きました',
  };
  const exact:Record<string,string>={
    [requests.who]:'誰が乗ったかな？', [requests.what]:'何を持っていたかな？',
    [requests.where]:'どの駅に行ったかな？', [requests.events]:'停まった順に、駅を選ぼう！',
    [storyCopy.hint]:'絵を見て、考えよう！',[storyCopy.win]:'配達、成功！',
  };
  const key=new RegExp(Object.keys(words).sort((a,b)=>b.length-a.length).join('|'),'gu');
  return Object.fromEntries(storyVoices().map(line=>[line,exact[line]??line.replace(key,w=>words[w]).replaceAll(' ','')]));
}
