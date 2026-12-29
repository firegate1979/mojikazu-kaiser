import type { KanaProgress } from './kanaFoundation';
import { kotobaWords } from './kotobaTopics';
import { ranks } from './curriculum';
import { strokes } from './strokes';
import type { LearningEngineV1 } from './learningEngine';
import {isKanaLetter} from './kanaDictionary';

export const kotobaDomains = ['listen', 'dialogue', 'reading', 'writing'] as const;
export type KotobaDomain = typeof kotobaDomains[number];
export type KotobaResult = 'kotoba-independent' | 'kotoba-supported' | 'kotoba-practice';
export type KotobaPlan = {kind:'kotoba'; domain:KotobaDomain; stage:number; item:number; order:number[]};
type Attempt = {session:string; independent:boolean};
type Progress = {stage:number; count:number; window:Attempt[]};
export type KotobaV1 = {v:1; domains:Partial<Record<KotobaDomain,Progress>>; boardWord?:number; boardStory?:number};

export const kotobaLines = {
  other:'そっちは、', answer:'こっちが、', again:'もういちど ためそう！',
  echo:'いっしょに いってみよう！', nice:'いいね！', command:'こんどは きみが しれいを だそう！',
  sounds:'ひだりから おとを つなげよう！', picture:'どの えかな？', build:'えを みて、もじを ならべよう！',
  circuit:'ひかる せんを なぞって、はたまで つなごう！',
};

type Scene = {art:string; line:string; color?:string};
const scene = (art:string,line:string,color?:string):Scene => ({art,line,color});
type Comms = {prompt:string; cards:Scene[]; correct:number; scene?:string; topic:number};
const pair = (a:Scene,b:Scene,topic:number):Comms[] =>
  [{prompt:a.line,cards:[a,b],correct:0,topic},{prompt:b.line,cards:[a,b],correct:1,topic}];

export const positions = ['なか','うえ','した','まえ'];
const boxCards = positions.map(p => scene('🤖','はこの '+p+'。'));
const roles = [
  [scene('🐰 🫸 🐻','うさぎが くまを おしてる。'),scene('🐻 🫸 🐰','くまが うさぎを おしてる。')],
  [scene('🐰 🪥 🐻','うさぎが くまを みがいてる。'),scene('🐻 🪥 🐰','くまが うさぎを みがいてる。')],
  [scene('🐻 🫸 🐱','くまが ねこを おしてる。'),scene('🐱 🫸 🐻','ねこが くまを おしてる。')],
  [scene('🐱 🫸 🐰','ねこが うさぎを おしてる。'),scene('🐰 🫸 🐱','うさぎが ねこを おしてる。')],
  [scene('🐱 🪥 🐻','ねこが くまを みがいてる。'),scene('🐻 🪥 🐱','くまが ねこを みがいてる。')],
  [scene('🐱 🪥 🐰','ねこが うさぎを みがいてる。'),scene('🐰 🪥 🐱','うさぎが ねこを みがいてる。')],
] as const;
export const roleReview = roles.flatMap(group => group.map(({line}) => line.replace(/^(\S+)が (\S+)を/u,'$2を $1が')));
export const appleCards = [scene('🍎','おおきい りんご。'),scene('🍎','ちいさい りんご。')];
export const colorBoxes = [scene('📦','あかい はこ。','#e54a59'),scene('📦','あおい はこ。','#448ef5')];
const readingGroups = [[0,1,2],[3,4,5],[6,11]] as const;
const readingItems = readingGroups.flat();
function readyReadingItems(kana:KanaProgress|undefined) {
  const words=readingGroups.filter(group=>group.every(index=>
    [...kotobaWords[index][0]].every(letter=>isKanaLetter(letter) && (kana?.letters[letter]?.level??0)>=4))).flat();
  return readingItems.flatMap((word,item)=>words.includes(word) ? [item] : []);
}
export const readingWordIndex = (plan:KotobaPlan) => plan.stage===1 ? readingItems[plan.item] : plan.item;
export function wordPictures(plan:KotobaPlan): readonly string[] {
  if(plan.stage===0) return [plan.item,(plan.item+5)%12,(plan.item+8)%12].map(i=>kotobaWords[i][1]);
  return plan.item<6 ? readingGroups[Math.floor(plan.item/3)].map(i=>kotobaWords[i][1])
    : [...readingGroups[2].map(i=>kotobaWords[i][1]),'👞'];
}
export const wordPictureAnswer = (plan:KotobaPlan) => plan.stage===0 ? 0 : plan.item<6 ? plan.item%3 : plan.item-6;
const readingScenes: {text:string; art:string; filter?:string; scale?:number}[][] = [
  [
    {text:'あかい くるま',art:'🚗'}, {text:'あおい くるま',art:'🚗',filter:'hue-rotate(225deg)'},
    {text:'きいろい くるま',art:'🚗',filter:'hue-rotate(55deg)'},
  ],
  [
    {text:'おおきい りんご',art:'🍎',scale:1.15}, {text:'ちいさい りんご',art:'🍎',scale:.65},
    {text:'ちいさい ぶどう',art:'🍇',scale:.65},
  ],
  [
    {text:'うさぎが ねてる',art:'🐰 💤'}, {text:'うさぎが たべてる',art:'🐰 🥕'},
    {text:'くまが ねてる',art:'🐻 💤'},
  ],
];
export const readingScene = (item:number) => ({cards:readingScenes[Math.floor(item/3)],correct:item%3});
const listen:Comms[][] = [
  [
    ...pair(scene('🐻 🍎','たべてる。'),scene('🐻 💤','ねてる。'),1),
    ...pair(scene('🐰 💨','はしってる。'),scene('🐰 🪑','すわってる。'),1),
    ...pair(scene('🚗','あかい くるま。','#e54a59'),scene('🚗','あおい くるま。','#448ef5'),1),
  ],
  boxCards.map((c,i) => ({prompt:c.line,cards:boxCards,correct:i,topic:2})),
  roles.flatMap(([a,b]) => pair(a,b,3)),
  appleCards.flatMap((apple,i) => colorBoxes.map((box,j) => ({
    prompt:apple.line.replace('。','を、')+box.line.replace('。','に いれて。'),
    cards:appleCards, correct:i*2+j, topic:4,
  }))),
];
const questions = ['だれが？','なにを？','どこで？'];
const dialogue:Comms[][] = [
  [
    {scene:'🐰 🍎 🌳',cards:[scene('🐰','うさぎ。'),scene('🍎','りんご。'),scene('🌳','こうえん。')]},
    {scene:'🐻 🐟 🏠',cards:[scene('🐻','くま。'),scene('🐟','さかな。'),scene('🏠','おうち。')]},
  ].flatMap(background => questions.map((prompt,correct) => ({...background,prompt,correct,topic:5}))),
  [
    {scene:'🐰 🚗 🐻',prompt:'おもちゃを かりたいとき、なんて いう？',
      cards:[scene('🤲','かして！'),scene('👋','またね！'),scene('💤','おやすみ！')],correct:0,topic:6},
    {scene:'🐻 🤲 🚗',prompt:'おもちゃを かして もらったよ。なんて いう？',
      cards:[scene('😊','ありがとう！'),scene('💤','おやすみ！'),scene('🙋','おはよう！')],correct:0,topic:6},
    {scene:'🐰 🤲 🐻 🚗',prompt:'おもちゃを かしてって いわれたよ。かせるとき、なんて いう？',
      cards:[scene('👍','いいよ！'),scene('👋','またね！'),scene('🙋','おはよう！')],correct:0,topic:6},
  ],
  [
    {scene:'🐻 😢 🍦',prompt:'どうして ないてるのかな？',
      cards:[scene('🍦 ⬇️','アイスを おとしたから。'),scene('🎁 ✨','プレゼントを もらったから。')],correct:0,topic:7},
    {scene:'🐰 🎁 ✨',prompt:'どんな きもちかな？',
      cards:[scene('😊','うれしい。'),scene('😢','かなしい。'),scene('😠','おこってる。')],correct:0,topic:7},
  ],
];

export const circuits = [
  ['よこ','M 16 50 H 84'],['たて','M 50 16 V 84'],['おれせん','M 18 29 H 72 V 77'],
  ['カーブ','M 16 74 C 20 20 62 16 84 58'],['まる','M 48 16 A 33 33 0 1 1 36 19'],
  ['はたで ストップ','M 16 72 Q 38 72 48 49 T 84 27'],
] as const;
const easy = [...'くへしつての'];
const multi = ranks.flat().filter(g => /^[ぁ-ん]$/u.test(g) && strokes[g]?.length > 1 && g !== 'あ' && g !== 'お');
const advanced = [...multi,'ひ','そ','ろ','あ','お'];
const maxStage: Record<KotobaDomain,number> = {listen:3,dialogue:2,reading:3,writing:2};
const start:Progress = {stage:0,count:0,window:[]};
const advancedStart:Record<KotobaDomain,number> = {listen:2,dialogue:1,reading:1,writing:0};
export const advancedKotoba = (engine:LearningEngineV1|undefined, kanaEnabled:boolean) =>
  !kanaEnabled && ((engine?.skills.read?.recommended??1)>=2 || (engine?.skills.word?.recommended??1)>=3);
const sizes = {listen:listen.map(set=>set.length),dialogue:dialogue.map(set=>set.length),
  reading:[kotobaWords.length,readingItems.length,kotobaWords.length,readingScenes.length*3],
  writing:[circuits.length,easy.length,advanced.length]};
export const commsItem = (plan:KotobaPlan) => (plan.domain === 'listen' ? listen : dialogue)[plan.stage][plan.item];
export const writingGlyph = (plan:KotobaPlan) => (plan.stage === 1 ? easy : advanced)[plan.item];
export const kotobaTopic = (plan:KotobaPlan) =>
  plan.domain === 'writing' ? undefined : plan.domain === 'reading' ? plan.stage===3 ? undefined : 8+readingWordIndex(plan) : commsItem(plan).topic;
export const wordSound = (word:string) => word+'。';
export const kotobaVoiceLines = () => [
  ...Object.values(kotobaLines), ...kotobaWords.map(([word]) => wordSound(word)),
  ...[...listen.flat(),...dialogue.flat()].flatMap(q => [q.prompt,...q.cards.map(c=>c.line)]),
  ...colorBoxes.map(c=>c.line), ...roleReview, 'かして！','いいよ！','ありがとう！',
];

function orderLength(domain:KotobaDomain,stage:number,item:number) {
  if(domain==='writing') return 0;
  if(domain==='reading') return stage===2 ? kotobaWords[item][0].length : 3;
  if(domain==='listen' && stage===3) return 2;
  return commsItem({kind:'kotoba',domain,stage,item,order:[]}).cards.length;
}

export function validKotobaPlan(p:KotobaPlan) {
  const size = Object.hasOwn(sizes,p.domain) && sizes[p.domain][p.stage];
  if(!size || !Number.isInteger(p.item) || p.item<0 || p.item>=size || !Array.isArray(p.order)) return false;
  const length = orderLength(p.domain,p.stage,p.item);
  return p.order.length===length && new Set(p.order).size===length &&
    p.order.every(i=>Number.isInteger(i)&&i>=0&&i<length);
}

export function readKotoba(value:unknown):KotobaV1|undefined {
  const raw = value as KotobaV1|undefined;
  if(raw?.v!==1) return;
  const counter = (n:unknown):n is number => typeof n==='number' && Number.isSafeInteger(n) && n>=0;
  const domains:KotobaV1['domains'] = {};
  for(const domain of kotobaDomains) {
    const p=raw.domains?.[domain];
    if(!p || !counter(p.stage) || p.stage>maxStage[domain] || !counter(p.count) || !Array.isArray(p.window)) continue;
    domains[domain]={stage:p.stage,count:p.count,window:p.window.filter(a=>a && typeof a.session==='string' &&
      a.session.length<=128 && typeof a.independent==='boolean').slice(-5)};
  }
  return {v:1,domains,...(counter(raw.boardWord)?{boardWord:raw.boardWord}:{}),...(counter(raw.boardStory)?{boardStory:raw.boardStory}:{})};
}

export function planKotoba(state:KotobaV1|undefined, domain:KotobaDomain, seed:number, kana?:KanaProgress, circuit?:number,
  options?:{advanced?:boolean; storyVisit?:number; kanaEnabled?:boolean}):KotobaPlan {
  const progress=state?.domains[domain]??{...start,stage:options?.advanced ? advancedStart[domain] : 0};
  const requestedStage=circuit!==undefined ? 0 : options?.storyVisit!==undefined ? 3 : progress.stage;
  const ready=domain==='reading' && requestedStage>0 && options?.kanaEnabled ? readyReadingItems(kana) : undefined;
  const clamped=ready?.length===0;
  const stage=clamped ? 0 : requestedStage;
  // A clamped round does not consume the saved higher-stage count.
  const count=clamped ? seed : progress.count;
  const pool=stage===1 && ready ? ready : Array.from({length:sizes[domain][stage]},(_,i)=>i);
  const score=(word:string)=>[...word].reduce((sum,char)=>sum+(kana?.letters[char as keyof KanaProgress['letters']]?.level??0),0)/word.length;
  if(domain==='reading' && stage!==3 || domain==='writing' && stage===1) {
    const text=(i:number)=>domain==='reading'?kotobaWords[stage===1?readingItems[i]:i][0]:easy[i];
    pool.sort((a,b)=>(domain==='writing'?Number(a>=4)-Number(b>=4):0)||score(text(b))-score(text(a)));
  }
  const cycle=domain==='reading' && stage!==3 ? pool.slice(0,Math.ceil(pool.length/2)).concat(pool) : pool;
  const item=circuit ?? cycle[(options?.storyVisit??count)%cycle.length];
  const order=Array.from({length:orderLength(domain,stage,item)},(_,i)=>i);
  for(let i=order.length-1;i>0;i--) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const j=Math.floor(seed/2**32*(i+1));
    [order[i],order[j]]=[order[j],order[i]];
  }
  if(domain==='reading' && stage===2 && order.every((n,i)=>n===i)) order.reverse();
  return {kind:'kotoba',domain,stage,item,order};
}

export function recordKotoba(state:KotobaV1|undefined, plan:KotobaPlan, session:string, result:KotobaResult, advanced=false):KotobaV1 {
  const prior = state ?? {v:1,domains:{}};
  const p=prior.domains[plan.domain]??{...start,stage:advanced ? advancedStart[plan.domain] : 0};
  // Frozen questions at a different stage, including kana-clamped R1, do not
  // supply evidence for the saved stage.
  if(p.stage!==plan.stage) return prior;
  if(result==='kotoba-practice') return {...prior,domains:{...prior.domains,[plan.domain]:{...p,count:p.count+1}}};
  const window=[...p.window,{session,independent:result==='kotoba-independent'}].slice(-5);
  const wins=window.filter(a=>a.independent);
  // Complete the circuit sequence and both groups of one-stroke letters.
  const covered=plan.domain!=='writing' || p.stage===2 || p.count+1>=(p.stage===0?circuits.length:easy.length);
  const advance=covered && wins.length>=4 && new Set(wins.map(a=>a.session)).size>=2;
  const recover=window.length===5 && wins.length<=1;
  const stage=Math.max(0,Math.min(maxStage[plan.domain],p.stage+Number(advance)-Number(recover)));
  return {...prior,domains:{...prior.domains,[plan.domain]:{stage,count:stage===p.stage?p.count+1:0,window:stage===p.stage?window:[]}}};
}

export const isKotobaResult = (result:unknown):result is KotobaResult =>
  result==='kotoba-independent' || result==='kotoba-supported' || result==='kotoba-practice';
