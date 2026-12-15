import type { Badge, Base, Lv4 } from './brainTypes';

export type ShareLevel=Lv4;
/** Relations always describe seats, never the number of passengers. */
export type ShareClassification='shortage'|'exact'|'surplus';
export type ShareRow='passengers'|'seats';
type ShareBase=Base & {
  kind:'share'; id:string; passengers:number; seats:number; carriages:2|3;
  hint:string; win:string; badge:Badge;
};
export type ShareMatchQuestion=Readonly<ShareBase & {level:1|2|3; wider?:ShareRow}>;
export type ShareCarsQuestion=Readonly<ShareBase & {level:4; wider?:never}>;
export type ShareQuestion=ShareMatchQuestion|ShareCarsQuestion;
export const isShare=(q:{kind:string}|null|undefined):q is ShareQuestion => q?.kind==='share';

export const SHARE_DEPOT=-1;
export type SharePair=readonly [passenger:number,seat:number];
export type ShareDestination=number|null;
export type SharePairProgress=Readonly<{
  kind:'pairs'; pairs:readonly SharePair[]; classification?:ShareClassification;
}>;
export type ShareCarsProgress=Readonly<{kind:'cars'; destinations:readonly ShareDestination[]}>;
export type ShareProgress=SharePairProgress|ShareCarsProgress;
export type ShareAction=
  | {type:'pair'; passenger:number; seat:number}
  | {type:'unpair'; passenger:number}
  | {type:'classify'; value:ShareClassification}
  | {type:'assign'; passenger:number; destination:ShareDestination};

export const shareCopy={
  first:'ひとりに ひとつ ざせきを みつけよう！',
  match:'おきゃくさんと ざせきを ひとつずつ つなごう！',
  compareSeats:'ざせきは たりるかな？',
  compareRows:'おなじ かずかな？ どっちが おおいかな？',
  fair:'おなじ かずずつ、くばれるだけ のせよう！',
  depotRule:'あまった にもつは しゃこに いれよう！',
  linkHint:'まだ つないでいない ところを みてね！',
  compareHint:'のこった ざせきや おきゃくさんを みてね！',
  fairHint:'ひとつずつ じゅんばんに わけてみよう！',
  win:'みんなで しゅっぱつ！',
} as const;
export const shareVoices=()=>Object.values(shareCopy);

type Counts=readonly [passengers:number,seats:number];
type Pattern=Readonly<{passengers:number; seats:number; carriages:2|3; wider?:ShareRow}>;

const equal=(n:number):Counts=>[n,n];
const matchPattern=([passengers,seats]:Counts,wider?:ShareRow):Pattern =>
  ({passengers,seats,carriages:2,...(wider ? {wider} : {})});

const level2:readonly Counts[]=[
  equal(3),equal(4),equal(5),
  [4,3],[5,4],[5,3],
  [3,4],[4,5],[3,5],
];
const level3:readonly Counts[]=[
  equal(4),equal(5),equal(6),
  [5,4],[6,5],
  [4,5],[5,6],
];
const templates:Readonly<Record<Lv4,readonly Pattern[]>>={
  1:[1,2,3,4].map(n=>matchPattern(equal(n))),
  2:level2.map(p=>matchPattern(p)),
  3:level3.flatMap(([p,s])=>p===s
    ? [matchPattern([p,s],'passengers'),matchPattern([p,s],'seats')]
    : [matchPattern([p,s],p>s?'seats':'passengers')]),
  4:[4,5,6,7].flatMap(passengers=>([2,3] as const).map(carriages=>
    ({passengers,carriages,seats:Math.floor(passengers/carriages)*carriages}))),
};

const templateId=(level:Lv4,p:Pattern)=>
  ['share',level,p.passengers,p.seats,p.carriages,p.wider??'plain'].join(':');
const at=(n:number,value:number):boolean=>Number.isInteger(value) && value>=0 && value<n;
const isClassification=(value:unknown):value is ShareClassification=>
  value==='shortage' || value==='exact' || value==='surplus';
function draw<T>(items:readonly T[],rng:()=>number):T {
  const sample=rng();
  return items[Number.isFinite(sample)?Math.min(items.length-1,Math.max(0,Math.floor(sample*items.length))):0];
}

export const shareClassification=(q:Pick<ShareQuestion,'passengers'|'seats'>):ShareClassification =>
  q.seats<q.passengers?'shortage':q.seats>q.passengers?'surplus':'exact';

export function createShareQuestion(level:Lv4,rng:()=>number=Math.random,
  avoid:ReadonlySet<string>=new Set()):ShareQuestion {
  const all=templates[level];
  let pool=all.filter(p=>!avoid.has(templateId(level,p)));
  if(!pool.length) {
    // Lv1 has only four pedagogically distinct counts. If all are recent,
    // release the oldest rather than generating cosmetic duplicates or loops.
    for(const previous of avoid) {
      const old=all.find(p=>templateId(level,p)===previous);
      if(old) {pool=[old];break;}
    }
    if(!pool.length) pool=[...all];
  }
  // Comparison tasks give each of the three relations equal opportunity;
  // adding more illustrations to one family does not bias the answer.
  if(level===2 || level===3) {
    const families=[...new Set(pool.map(shareClassification))];
    const family=draw(families,rng);
    pool=pool.filter(p=>shareClassification(p)===family);
  }
  const p=draw(pool,rng), id=templateId(level,p);
  const prompt=level===1?shareCopy.first:level===4?shareCopy.fair:shareCopy.match;
  const step=level===2?shareCopy.compareSeats:level===3?shareCopy.compareRows:level===4?shareCopy.depotRule:'';
  const voice=step?prompt+' '+step:prompt;
  const hint=level===1?shareCopy.linkHint:level===4?shareCopy.fairHint:shareCopy.compareHint;
  const base={kind:'share' as const,id,passengers:p.passengers,seats:p.seats,carriages:p.carriages,
    prompt,voice,hint,win:shareCopy.win,badge:{icon:'🎫',text:level===4?'おなじ かず':'ひとつずつ'}};
  return level===4?{...base,level}:{...base,level,...(p.wider ? {wider:p.wider} : {})};
}

export const shareCarCapacity=(q:Pick<ShareQuestion,'passengers'|'carriages'>):number =>
  Math.floor(q.passengers/q.carriages);
export const shareDepotTarget=(q:Pick<ShareQuestion,'passengers'|'carriages'>):number =>
  q.passengers%q.carriages;
const validDestination=(q:ShareQuestion,value:unknown):value is ShareDestination =>
  value===null || (typeof value==='number' && (value===SHARE_DEPOT || at(q.carriages,value)));
const pairTarget=(q:ShareQuestion)=>Math.min(q.passengers,q.seats);

export function newShareProgress(q:ShareCarsQuestion):ShareCarsProgress;
export function newShareProgress(q:ShareMatchQuestion):SharePairProgress;
export function newShareProgress(q:ShareQuestion):ShareProgress;
export function newShareProgress(q:ShareQuestion):ShareProgress {
  return q.level===4 ? {kind:'cars',destinations:Array<null>(q.passengers).fill(null)} : {kind:'pairs',pairs:[]};
}

/** Strict, bounded normalization for local save data. Never repair an invalid
 * matching graph into an apparently correct answer. Incomplete, valid
 * attempts are allowed, including a provisional unbalanced split. */
export function readShareProgress(q:ShareQuestion,value:unknown):ShareProgress|undefined {
  if(!value || typeof value!=='object' || Array.isArray(value)) return;
  const raw=value as Record<string,unknown>;
  if(q.level===4) {
    const {destinations}=raw;
    if(raw.kind!=='cars' || !Array.isArray(destinations) || destinations.length!==q.passengers) return;
    const valid:ShareDestination[]=[];
    for(let i=0;i<destinations.length;i++) {
      if(!validDestination(q,destinations[i])) return;
      valid.push(destinations[i]);
    }
    return {kind:'cars',destinations:valid};
  }
  const {pairs,classification}=raw;
  if(raw.kind!=='pairs' || !Array.isArray(pairs) || pairs.length>pairTarget(q)) return;
  const passengers=new Set<number>(), seats=new Set<number>(), valid:SharePair[]=[];
  for(const pair of pairs) {
    if(!Array.isArray(pair) || pair.length!==2) return;
    const [p,s]=pair;
    if(typeof p!=='number' || typeof s!=='number' || !at(q.passengers,p) || !at(q.seats,s) ||
      passengers.has(p) || seats.has(s)) return;
    passengers.add(p); seats.add(s); valid.push([p,s]);
  }
  if(classification!==undefined &&
    (q.level===1 || !isClassification(classification) || valid.length!==pairTarget(q))) return;
  valid.sort(([a],[b])=>a-b);
  return {kind:'pairs',pairs:valid,...(isClassification(classification) ? {classification} : {})};
}

export function sharePairsReady(q:ShareQuestion,state:ShareProgress):boolean {
  const valid=readShareProgress(q,state);
  return valid?.kind==='pairs' && valid.pairs.length===pairTarget(q);
}

export function shareDestinationCounts(q:ShareQuestion,state:ShareProgress) {
  const cars=Array<number>(q.carriages).fill(0);
  let depot=0,unassigned=q.passengers;
  const valid=q.level===4?readShareProgress(q,state):undefined;
  if(valid?.kind==='cars') {
    unassigned=0;
    for(const dest of valid.destinations) {
      if(dest===null) unassigned++;
      else if(dest===SHARE_DEPOT) depot++;
      else cars[dest]++;
    }
  }
  return {cars,depot,unassigned};
}

export const shareAllAssigned=(q:ShareQuestion,state:ShareProgress):boolean =>
  q.level===4 && shareDestinationCounts(q,state).unassigned===0;

export function shareComplete(q:ShareQuestion,state:ShareProgress):boolean {
  if(q.level===4) {
    const {cars,depot,unassigned}=shareDestinationCounts(q,state);
    const capacity=shareCarCapacity(q), remainder=shareDepotTarget(q);
    return unassigned===0 && depot===remainder && cars.every(n=>n===capacity);
  }
  const valid=readShareProgress(q,state);
  return valid?.kind==='pairs' && valid.pairs.length===pairTarget(q) &&
    (q.level===1 || valid.classification===shareClassification(q));
}

/** Pair only unused endpoints; undo frees both. A Lv4 choice can be moved
 * or undone until explicit submission, even if an intermediate pile is
 * unequal. Set membership, not the order of taps, determines success. */
export function editShareProgress(q:ShareQuestion,state:ShareProgress,action:ShareAction):ShareProgress {
  if(q.level===4) {
    if(state.kind!=='cars' || action.type!=='assign' || !at(q.passengers,action.passenger) ||
      !validDestination(q,action.destination) || !readShareProgress(q,state) ||
      state.destinations[action.passenger]===action.destination) return state;
    return {kind:'cars',destinations:state.destinations.map((d,i)=>i===action.passenger?action.destination:d)};
  }
  const valid=readShareProgress(q,state);
  if(valid?.kind!=='pairs') return state;
  switch(action.type) {
    case 'pair': {
      const {passenger,seat}=action;
      if(!at(q.passengers,passenger) || !at(q.seats,seat) ||
        valid.pairs.some(([p,s])=>p===passenger || s===seat)) return state;
      const pairs:SharePair[]=[...valid.pairs,[passenger,seat]];
      return {kind:'pairs',pairs:pairs.sort(([a],[b])=>a-b)};
    }
    case 'unpair': {
      const pairs=valid.pairs.filter(([p])=>p!==action.passenger);
      return pairs.length===valid.pairs.length ? state : {kind:'pairs',pairs};
    }
    case 'classify':
      if(q.level===1 || valid.pairs.length!==pairTarget(q) ||
        !isClassification(action.value) || valid.classification===action.value) return state;
      return {...valid,classification:action.value};
    default:return state;
  }
}
