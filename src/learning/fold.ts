import type { Badge, Base, Lv4 } from './brainTypes';

export type FoldLevel=Lv4;
export type FoldMode='overlap'|'mirror'|'unfold';
export type FoldAxis='vertical'|'horizontal';
type Cells=readonly number[];
export type FoldPattern=Readonly<{ dots:Cells; diamonds:Cells }>;
/** Row-major, from the top left. For a mirror each half has its own 3×3
 * coordinates. For a punched ticket all marks use the WHOLE 4×4 ticket:
 * the initial punches are in columns 0–1 or rows 0–1, never on the crease. */
type Scene=Readonly<{
  level:FoldLevel; mode:FoldMode; axis:FoldAxis; size:3|4; first:Cells; second:Cells;
}>;
export type FoldQuestion=Readonly<Base & Scene & {
  kind:'fold'; id:string; choices:readonly FoldPattern[]; answer:number;
  hint:string; win:string; badge:Badge;
}>;
export const isFold=(q:{kind:string}|null|undefined):q is FoldQuestion=>q?.kind==='fold';

const copy={
  overlap:{prompt:'ふたつを かさねると どれ？',hint:'ふたつの もようを あわせよう！',win:'ぴったり かさなったね！'},
  mirror:{prompt:'かがみに うつるのは どれ？',hint:'せんから おなじだけ はなれるよ！',win:'かがみと おなじだね！'},
  unfold:{prompt:'ひらくと あなは どこ？',hint:'おりめの むこうにも あなが できるよ！',win:'あなが でてきたね！'},
} as const;
export const foldVoices=()=>Object.values(copy).flatMap(group=>Object.values(group));
const badges:Record<FoldMode,Badge>={
  overlap:{icon:'🔷',text:'かさね'},mirror:{icon:'🪞',text:'かがみ'},unfold:{icon:'🎫',text:'ひらこう'},
};
const sorted=(cells:Cells)=>[...cells].sort((a,b)=>a-b);
const pattern=(dots:Cells,diamonds:Cells=[]):FoldPattern=>({dots:sorted(dots),diamonds:sorted(diamonds)});
const key=(p:FoldPattern)=>sorted(p.dots).join('.')+'|'+sorted(p.diamonds).join('.');

export function foldReflection(q:Pick<Scene,'size'|'axis'>,cell:number) {
  const n=q.size,row=Math.floor(cell/n),col=cell%n;
  return q.axis==='vertical'?row*n+(n-1-col):(n-1-row)*n+col;
}
/** The renderer and verifier derive the proof directly from the question;
 * neither trusts a selected index, the generated answer key or a saved tap. */
export function foldSolution(q:Scene):FoldPattern {
  if(q.mode==='overlap')return pattern(q.first,q.second);
  const reflected=q.first.map(i=>foldReflection(q,i));
  return pattern(q.mode==='mirror'?reflected:[...q.first,...reflected]);
}
export const foldValidChoice=(q:FoldQuestion,value:unknown):value is number=>
  typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<q.choices.length;
export const foldCorrect=(q:FoldQuestion,value:unknown):boolean=>
  foldValidChoice(q,value)&&key(q.choices[value])===key(foldSolution(q));

// All eight orientations of each authored panel pair. The whole frame is
// transformed, never an individual symbol or the order of the two panels.
function orient(cells:Cells,k:number) {
  return sorted(cells.map(cell=>{
    let x=cell%3,y=Math.floor(cell/3);
    if(k>=4)x=2-x;
    for(let i=0;i<k%4;i++) [x,y]=[2-y,x];
    return y*3+x;
  }));
}
function build(level:FoldLevel):FoldQuestion[] {
  const pool:FoldQuestion[]=[];
  function add(q:Scene,distractors:FoldPattern[]) {
    const id=['fold',level,q.axis,q.first.join('.'),q.second.join('.')].join(':');
    const choices=[...distractors];
    if(pool.length%2)choices.reverse();
    const answer=pool.length%(choices.length+1);
    choices.splice(answer,0,foldSolution(q));
    if(new Set(choices.map(key)).size!==choices.length)throw Error('Ambiguous fold: '+id);
    const text=copy[q.mode];
    pool.push({...q,kind:'fold',id,choices,answer,...text,voice:text.prompt,badge:badges[q.mode]});
  }

  if(level===1){
    // Different inks AND different shapes; a dot never occludes a diamond.
    // Each foil moves one mark but preserves both counts.
    const pairs=[
      [[0],[5],[0],[4]],
      [[0,3],[8],[0,4],[8]],
      [[1],[6,7],[1],[6,8]],
      [[0,4],[3,8],[0,4],[2,8]],
    ];
    for(const [a,b,c,d] of pairs)for(let k=0;k<8;k++){
      add({level,mode:'overlap',axis:'vertical',size:3,first:orient(a,k),second:orient(b,k)},
        [pattern(orient(c,k),orient(d,k))]);
    }
  } else if(level===2) {
    // Every motif spans all three rows and columns. Its eight orientations
    // are distinct, ruling out a copy, a turned copy and any accidental tie.
    for(const seed of [[0,1,4,8],[0,1,5,7],[0,1,2,3,7]])for(let k=0;k<8;k++){
      const first=orient(seed,k);
      add({level,mode:'mirror',axis:'vertical',size:3,first,second:[]},
        [pattern(first),pattern(first.map(i=>8-i))]);
    }
  } else {
    for(const axis of ['vertical','horizontal'] as const){
      const hole=(along:number,across:number)=>axis==='vertical'?4*along+across:4*across+along;
      for(let a=0;a<4;a++)for(let b=0;b<4;b++){
        // Two punches differ in distance from the crease and in position
        // along it. Exclude centrosymmetric pairs on the folded half:
        // otherwise translation and half-turn distractors would coincide.
        if(level===4&&(a===b||a+b===3))continue;
        if(level===3&&b>=2)continue;
        const first=level===3?[hole(a,b)]:sorted([hole(a,0),hole(b,1)]);
        const slide=first.map(i=>i+(axis==='vertical'?2:8));
        const turn=first.map(i=>15-i);
        add({level,mode:'unfold',axis,size:4,first,second:[]},
          [pattern([...first,...slide]),pattern([...first,...turn])]);
      }
    }
  }
  return pool;
}

const bank:Partial<Record<FoldLevel,FoldQuestion[]>>={};
export function createFoldQuestion(level:FoldLevel,rng:()=>number=Math.random,
  avoid:ReadonlySet<string>=new Set()):FoldQuestion {
  const all=bank[level]??=build(level);
  const pool=all.filter(q=>!avoid.has(q.id));
  if(!pool.length){
    for(const id of avoid) {
      const oldest=all.find(q=>q.id===id);
      if(oldest)return oldest;
    }
    return all[0];
  }
  const n=rng();
  return pool[Number.isFinite(n)?Math.max(0,Math.min(pool.length-1,Math.floor(n*pool.length))):0];
}
