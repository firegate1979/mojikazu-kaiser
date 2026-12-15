import type { Badge, Base } from './brainTypes';
import { spatialColors, type BlockHouse, type SpatialLevel } from './spatial';

export type CargoCube = Readonly<{cell:number;layer:number}>;
export type CargoFootprint = Readonly<{cols:number;rows:number;occupied:readonly boolean[]}>;
export type CargoEvidence = Readonly<{
  footprint:CargoFootprint;
  /** One silhouette column per x, in the exact front (+Z, no elevation) view. */
  frontHeights:readonly number[];
  /** Optional right-side (+X) silhouette, ordered near (row 0) to far. */
  sideHeights?:readonly number[];
}>;
export type CargoQuestion = Base & CargoEvidence & {
  kind:'cargo';level:SpatialLevel;id:string;house:BlockHouse;
  /** Actual cube positions that the orthographic front rays do/don't reach. */
  visible:readonly CargoCube[];hidden:readonly CargoCube[];
  choices:readonly number[];answer:number;
  hint:string;win:string;badge:Badge;
};

const cargoCopy={
  prompt:'にもつは ぜんぶで いくつ？',
  hint:'うえと よこの かたちを みよう！',
  win:'にもつを かぞえられたね！',
} as const;
export const cargoVoices=()=>Object.values(cargoCopy);

type Template=readonly [cols:number,heights:readonly number[]];
const templates={
  1:[
    [3,[1,1,1]], [4,[1,1,1,1]], [2,[2,1]], [3,[2,1,1]],
    [3,[1,2,1]], [3,[1,1,0,0,0,1]],
  ],
  2:[
    [2,[1,1,2,0]], [2,[1,0,2,1]], [3,[1,1,1,2,0,0]],
    [3,[1,1,0,2,0,1]], [3,[1,0,1,2,1,0]], [3,[1,0,1,0,1,2]],
  ],
  3:[
    [3,[1,0,0,2,1,1]], [3,[2,1,1,2,0,0]], [3,[1,0,0,2,1,2]],
    [3,[1,0,0,2,2,2]], [3,[1,1,1,1,0,0,2,0,0]], [3,[1,0,0,1,0,0,2,2,1]],
  ],
  4:[
    [2,[2,1,3,0]], [2,[3,1,3,0]], [3,[1,1,1,1,2,0]],
    [3,[1,2,1,1,3,0]], [3,[1,1,0,2,2,2]], [3,[1,0,0,2,0,0,2,1,1]],
    [3,[1,0,0,2,0,0,3,1,1]],
  ],
} as const satisfies Record<SpatialLevel,readonly Template[]>;

const sum=(xs:readonly number[])=>xs.reduce((a,b)=>a+b,0);
const equal=(a:readonly number[],b:readonly number[])=>a.length===b.length && a.every((n,i)=>n===b[i]);
const attainableHeight=(height:unknown):height is number=>height===0 || height===1 || height===2 || height===3;

function front(heights:readonly number[],cols:number,rows:number) {
  return Array.from({length:cols},(_,x)=>Math.max(...Array.from({length:rows},(_,row)=>heights[row*cols+x])));
}
function side(heights:readonly number[],cols:number,rows:number) {
  return Array.from({length:rows},(_,row)=>Math.max(...heights.slice(row*cols,(row+1)*cols)));
}

/** Every gravity-compatible height layout consistent with the *displayed*
 * evidence. There is no answer list, authored layout, color, level, specified
 * number of hidden cubes, nor revealed depth in this calculation.
 *
 * An occupied floor square has at least one cube. Its column's displayed
 * front silhouette bounds that stack; optional side clues only reject layouts
 * whose right silhouette differs from the right silhouette drawn in the UI.
 */
export function enumerateCargoLayouts(evidence:CargoEvidence,limit=Infinity):number[][] {
  const {cols,rows,occupied}=evidence.footprint;
  const {frontHeights,sideHeights}=evidence;
  if(!Number.isInteger(cols)||cols<1||cols>4||!Number.isInteger(rows)||rows<1||rows>3||
    occupied.length!==cols*rows||!Array.from(occupied).every(v=>typeof v==='boolean')||
    frontHeights.length!==cols||!frontHeights.every(attainableHeight)||
    sideHeights && (sideHeights.length!==rows||!sideHeights.every(attainableHeight))) return [];
  const layout=new Array<number>(occupied.length).fill(0);
  const result:number[][]=[];
  function walk(cell:number) {
    if(result.length>=limit) return;
    if(cell===layout.length) {
      if(equal(front(layout,cols,rows),frontHeights)&&(!sideHeights||equal(side(layout,cols,rows),sideHeights))) {
        result.push([...layout]);
      }
      return;
    }
    const x=cell%cols,row=Math.floor(cell/cols);
    if(!occupied[cell]) {
      layout[cell]=0;
      walk(cell+1);
      return;
    }
    const ceiling=Math.min(frontHeights[x],sideHeights?.[row]??Infinity);
    for(let h=1;h<=ceiling;h++) {
      layout[cell]=h;
      walk(cell+1);
    }
  }
  walk(0);
  return result;
}

/** The practice refuses to guess, even if two layouts coincidentally total the same. */
export function solveCargoEvidence(evidence:CargoEvidence):{heights:readonly number[];total:number}|undefined {
  const layouts=enumerateCargoLayouts(evidence,2);
  if(layouts.length===1) return {heights:layouts[0],total:sum(layouts[0])};
}

const cubeId=({cell,layer}:CargoCube)=>`${cell}:${layer}`;

/** Orthographic +Z rays, one per front column and cube layer. Row 0 is near. */
export function splitCargoVisibility(house:BlockHouse):{visible:CargoCube[];hidden:CargoCube[]} {
  const {cols,rows,stacks}=house;
  const heights=stacks.map(stack=>stack.length);
  const visible=front(heights,cols,rows).flatMap((height,x)=>
    Array.from({length:height},(_,layer)=>{
      let row=0;
      while(heights[row*cols+x]<=layer) row++;
      return {cell:row*cols+x,layer};
    }));
  const inView=new Set(visible.map(cubeId));
  const hidden=stacks.flatMap((stack,cell)=>stack.map((_,layer)=>({cell,layer})).filter(cube=>!inView.has(cubeId(cube))));
  return {visible,hidden};
}

const pickIndex=(n:number,rng:()=>number)=>Math.max(0,Math.min(n-1,Math.floor((rng()||0)*n)));
function shuffle<T>(xs:readonly T[],rng:()=>number) {
  const result=[...xs];
  for(let i=result.length-1;i>0;i--) {
    const j=pickIndex(i+1,rng);
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}
function mirror(heights:readonly number[],cols:number) {
  return heights.map((_,i)=>heights[Math.floor(i/cols)*cols+cols-1-i%cols]);
}

export function createCargoQuestion(level:SpatialLevel,rng:()=>number=Math.random,avoid:ReadonlySet<string>=new Set(),legacy=false):CargoQuestion {
  const bank:readonly Template[]=templates[level];
  const prefix=`cargo:${level}:`;
  const fresh=bank.map((_,i)=>i).filter(i=>!avoid.has(prefix+i));
  const template=fresh.length ? fresh[pickIndex(fresh.length,rng)] : pickIndex(bank.length,rng);
  const [cols,original]=bank[template];
  const heights=rng()<.5 ? original : mirror(original,cols);
  const rows=heights.length/cols;
  const base:CargoEvidence={footprint:{cols,rows,occupied:heights.map(h=>h>0)},frontHeights:front(heights,cols,rows)};
  const evidence=solveCargoEvidence(base) ? base : {...base,sideHeights:side(heights,cols,rows)};
  const proof=solveCargoEvidence(evidence);
  if(!proof || !equal(proof.heights,heights)) throw new Error(`Incomplete cargo clues: ${prefix}${template}`);

  const palette=shuffle(spatialColors,rng).slice(0,level===1?2:3);
  const house={cols,rows,stacks:heights.map((height,cell)=>
    Array.from({length:height},(_,layer)=>palette[(cell+layer+template)%palette.length]))};
  const {visible,hidden}=splitCargoVisibility(house);
  // In v8.4 the median was *always* correct. Draw rank independently of
  // template, paint and button position. Keeping consecutive integers for
  // all three ranks avoids a new giveaway via the sizes of the gaps.
  // Templates have totals 3–8, so every distractor stays within 1–10.
  const rank=legacy ? 1 : pickIndex(3,rng);
  const choices=shuffle(legacy
    ? [hidden.length ? visible.length : proof.total-1,proof.total,proof.total+1]
    : [0,1,2].map(i=>proof.total-rank+i),rng);
  return {kind:'cargo',level,id:prefix+template,house,...evidence,visible,hidden,
    choices,answer:choices.indexOf(proof.total),...cargoCopy,voice:cargoCopy.prompt,
    badge:{icon:'📦',text:'ぜんぶで いくつ？'}};
}

export function makeCargoQuestion(level:SpatialLevel,seed:number,legacy=false):CargoQuestion {
  let state=seed>>>0;
  const rng=()=>{
    state=(state+0x6d2b79f5)|0;
    let t=Math.imul(state^(state>>>15),1|state);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;
    return ((t^(t>>>14))>>>0)/0x100000000;
  };
  return createCargoQuestion(level,rng,undefined,legacy);
}
