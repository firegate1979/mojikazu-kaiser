import type { Badge, Base, Lv4 } from './brainTypes';

export type BalanceLevel = Lv4;
export type BalanceMode = 'tilt' | 'unit' | 'transitive' | 'equal';
export type Cargo = 'star' | 'moon' | 'heart';
export type Pan = Readonly<{ weight:number; cargo?:Cargo }>;
export type Scale = Readonly<{ left:Pan; right:Pan }>;
export type BalanceQuestion = Readonly<Base & {
  kind:'balance'; id:string; level:BalanceLevel; mode:BalanceMode;
  /** Only these comparisons are visible at launch. The numeric ranks of
   * parcels are a witness, never printed or encoded by their size. */
  clues:readonly Scale[];
  proof:Scale;
  /** Cargo names, counts to add, or predicted positions of the lower pan. */
  options:readonly string[]; answer:number; correct:number;
  hint:string; win:string; badge:Badge;
}>;
export const isBalance=(q:{kind:string}|null|undefined):q is BalanceQuestion=>q?.kind==='balance';
const parcelNames=['star','moon','heart'] as const;
const prompts={
  tilt:'おもいのは どっち？',
  unit:'あと いくつで つりあう？',
  transitive:'いちばん おもいのは？',
  equal:'どの かたむきに なる？',
} as const;
const hints={
  tilt:'さがった ほうが おもいよ！',
  unit:'たりない ぶんを かぞえよう！',
  transitive:'おなじ にもつを みつけよう！',
  equal:'まっすぐなら おなじ おもさ！',
} as const;
const wins=['おもい ほうが さがったね！','ぴったり つりあったね！','おなじ おもさなら かえても いっしょ！'] as const;
export const balanceVoices=()=>[...Object.values(prompts),...Object.values(hints),...wins];

/** Equal lever arms: only the sign is observable, not a weight ratio. */
export function lowerPan(beam:Scale) {
  return beam.left.weight===beam.right.weight?'even':beam.left.weight>beam.right.weight?'left':'right';
}
export const balanceValidChoice=(q:BalanceQuestion,i:unknown):i is number=>
  typeof i==='number' && Number.isInteger(i) && i>=0 && i<q.options.length;

function target(mode:BalanceMode,clues:readonly Scale[],proof:Scale) {
  if(mode==='unit')return String(Math.abs(clues[0].left.weight-clues[0].right.weight));
  const side=lowerPan(proof);
  if(mode==='equal')return side;
  if(side==='even')throw new Error('Heaviest parcel must be unique');
  return proof[side].cargo!;
}
export function balanceCorrect(q:BalanceQuestion,i:unknown) {
  return balanceValidChoice(q,i) && q.options[i]===target(q.mode,q.clues,q.proof);
}

const beam=(a:Pan,b:Pan,swap:boolean):Scale=>swap?{left:b,right:a}:{left:a,right:b};
const flags=[false,true] as const;
const levels={tilt:1,unit:2,transitive:3,equal:4} as const;
const badgeText={tilt:'おもいのは？',unit:'あと いくつ？',transitive:'いちばん おもい',equal:'かたむき'} as const;
function build(level:BalanceLevel) {
  const pool:BalanceQuestion[]=[];
  function add(mode:BalanceMode,clues:Scale[],proof:Scale,options:readonly string[]) {
    const answer=options.indexOf(target(mode,clues,proof));
    if(answer<0)throw new Error('Missing choice');
    // Stable IDs include only visible clues and the compared endpoints.
    const key=(b:Scale)=>[b.left.cargo??b.left.weight,lowerPan(b),b.right.cargo??b.right.weight].join('-');
    const id=['balance',level,...clues.map(key),...(mode==='equal'?[proof.left.cargo,proof.right.cargo]:[])].join(':');
    pool.push({kind:'balance',id,level:levels[mode],mode,clues,proof,options,answer,correct:answer,
      prompt:prompts[mode],voice:prompts[mode],hint:hints[mode],win:wins[mode==='equal'?2:mode==='unit'?1:0],
      badge:{icon:'⚖️',text:badgeText[mode]}});
  }
  if(level===2) {
    // Both piles use identical unit blocks. In harder cases some blocks
    // are already on the light side; choose only what is missing.
    for(let missing=2;missing<=5;missing++)for(let have=0;have<=Math.min(2,5-missing);have++) {
      for(const swap of flags) {
        const full={weight:have+missing};
        const clue=beam(full,{weight:have},swap);
        const other=['2','3','4','5'].filter(n=>Number(n)!==missing);
        other.splice((pool.length+have)%3,1);
        other.splice(pool.length%3,0,String(missing));
        add('unit',[clue],{left:full,right:full},other);
      }
    }
    return pool;
  }
  for(const a of parcelNames)for(const b of parcelNames) {
    if(a===b)continue;
    const A={cargo:a,weight:3},B={cargo:b,weight:level===4?3:2};
    for(const swap of flags) {
      const ab=beam(A,B,swap);
      if(level===1) {
        add('tilt',[ab],ab,[ab.left.cargo!,ab.right.cargo!]);
        continue;
      }
      const c=parcelNames.find(n=>n!==a&&n!==b)!;
      // Lv3: A>B>C. Lv4: A=B and B>C, B<C or B=C. In all
      // cases the proof places the NEVER directly compared A and C
      // on the beam. The two clues may exchange places and face either way.
      for(const weight of level===3?[1]:[2,4,3])for(const reverse of flags)for(const second of flags) {
        const C={cargo:c,weight},bc=beam(B,C,reverse);
        const clues=second?[bc,ab]:[ab,bc];
        const proof=beam(A,C,swap);
        if(level===3)add('transitive',clues,proof,parcelNames);
        else add('equal',clues,proof,['left','even','right']);
      }
    }
  }
  // With three equal parcels the two endpoint assignments can show
  // precisely the same pair of clues and choice icons. Keep it once.
  return [...new Map(pool.map(q=>[q.id,q])).values()];
}

const pools:Partial<Record<BalanceLevel,BalanceQuestion[]>>={};
export function createBalanceQuestion(level:BalanceLevel,rng:()=>number=Math.random,
  avoid:ReadonlySet<string>=new Set()):BalanceQuestion {
  const all=pools[level]??=build(level);
  const allowed=all.filter(q=>!avoid.has(q.id));
  const pool=allowed.length?allowed:all;
  const x=rng();
  return pool[Number.isFinite(x)?Math.max(0,Math.min(pool.length-1,Math.floor(x*pool.length))):0];
}
