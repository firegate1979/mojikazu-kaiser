import type { Badge, Base, Lv4 } from './brainTypes';

export type GridMapLevel=Lv4;
export type GridDir='U'|'R'|'D'|'L';
export type GridMapMode='ordinal'|'neighbor'|'intersection'|'predict'|'reverse';
type Commands=readonly GridDir[];

/** All cells, including the gold star, are zero-based, row-major, from the
 * top left of the map. Only the *spoken* row/column ordinals start at one.
 * In reverse mode target is the visible flag, answer indexes a command card,
 * and steps (the winning route) is for the reveal, never the question face. */
export type GridMapQuestion=Readonly<Base & {
  kind:'gridMap'; id:string; level:GridMapLevel; mode:GridMapMode;
  rows:number; cols:number; start:number; target:number;
  steps:Commands; choices:readonly Commands[]; answer:number;
  hint:string; win:string; badge:Badge;
}>;
export const isGridMap=(q:{kind:string}|null|undefined):q is GridMapQuestion=>q?.kind==='gridMap';

export const gridMapCopy={
  neighbor:'ほしの となりは どこ？',
  predict:'ほしから どこに つく？',
  reverse:'はたに つく やじるしは どれ？',
  ordinalHint:'ほしが いちばんめだよ！',
  neighborHint:'ほしの すぐ そばだよ！',
  intersectionHint:'たてと よこが あう ところだよ！',
  predictHint:'ほしから ひとますずつ すすもう！',
  reverseHint:'ひとつずつ はたまで たどろう！',
  found:'えきを みつけたね！',
  arrived:'とうちゃく！',
} as const;
const ordinal=(vertical:boolean,n:number)=>(vertical?'うえ':'ひだり')+'から '+n+'ばんめは どこ？';
const intersection=(row:number,col:number)=>'うえから '+row+'だんめ、ひだりから '+col+'れつめ！';
const spokenDirection={U:'うえ',R:'みぎ',D:'した',L:'ひだり'} as const;
const movementVoice=(steps:Commands)=>'ほしから '+steps.map(d=>spokenDirection[d]).join('、')+'、どこに つく？';
export const gridMapVoices=()=>[
  ...Object.values(gridMapCopy).filter(line=>line!==gridMapCopy.predict),
  ...new Set([...movementTasks(3),...movementTasks(4)].filter(q=>q.mode==='predict').map(q=>movementVoice(q.steps))),
  ...[1,2,3,4].flatMap(i=>[ordinal(true,i),ordinal(false,i)]),
  ...[1,2,3].flatMap(r=>[1,2,3].map(c=>intersection(r,c))),
];

const validIndex=(n:number,i:unknown):i is number=>typeof i==='number' && Number.isInteger(i) && i>=0 && i<n;
type Route=Pick<GridMapQuestion,'rows'|'cols'|'start'|'steps'>;
/** Check the two bounds independently at EVERY step. In particular, right
 * from the last column never wraps into the first cell of the next row. */
export function gridMapPath(q:Route,steps:Commands=q.steps):number[] {
  const {rows,cols,start}=q;
  if(!Number.isInteger(rows)||!Number.isInteger(cols)||rows<1||cols<1||!validIndex(rows*cols,start)) return [];
  let r=Math.floor(start/cols),c=start%cols;
  const path=[start];
  for(const step of steps) {
    switch(step) {
      case 'U': r--; break;
      case 'R': c++; break;
      case 'D': r++; break;
      case 'L': c--; break;
      default: return [];
    }
    if(r<0||r>=rows||c<0||c>=cols) return [];
    path.push(r*cols+c);
  }
  return path;
}

export const gridMapValidChoice=(q:GridMapQuestion,value:unknown):value is number=>
  validIndex(q.mode==='reverse'?q.choices.length:q.rows*q.cols,value);

export function gridMapCorrect(q:GridMapQuestion,value:unknown):boolean {
  if(!gridMapValidChoice(q,value)) return false;
  if(q.mode==='reverse') return gridMapPath(q,q.choices[value]).at(-1)===q.target;
  if(q.mode==='predict') return gridMapPath(q).at(-1)===value;
  return q.target===value;
}

type Spec=Pick<GridMapQuestion,'id'|'level'|'mode'|'rows'|'cols'|'start'|'target'|'steps'|'choices'|'answer'>;
function locationTasks(level:1|2):Spec[] {
  const tasks:Spec[]=[];
  function add(rows:number,cols:number,mode:GridMapMode,target:number) {
    tasks.push({id:['gridMap',level,mode,rows,cols,target].join(':'),level,mode,rows,cols,
      start:0,target,steps:[],choices:[],answer:target});
  }
  if(level===1) {
    for(const n of [3,4]) for(const [rows,cols] of [[1,n],[n,1]]) {
      for(let i=0;i<n;i++) add(rows,cols,'ordinal',i);
      // The endpoint has exactly one neighbour, even without a spoken direction.
      add(rows,cols,'neighbor',1);
    }
  } else {
    for(const rows of [2,3]) for(const cols of [2,3])
      for(let i=0;i<rows*cols;i++) add(rows,cols,'intersection',i);
  }
  return tasks;
}

function movementTasks(level:3|4):Spec[] {
  const tasks:Spec[]=[],rows=3,cols=3;
  let reverseCount=0;
  for(let start=0;start<rows*cols;start++) {
    const routes:Spec[]=[];
    function extend(steps:Commands) {
      const path=gridMapPath({rows,cols,start,steps});
      // No clipping, no hidden U-turn, no revisiting the departure station.
      if(!path.length || new Set(path).size!==path.length) return;
      if(steps.length<level-1) {
        for(const d of ['U','R','D','L'] as const) extend([...steps,d]);
        return;
      }
      const target=path[path.length-1];
      routes.push({id:['gridMap',level,'predict',start,steps.join('')].join(':'),
        level,mode:'predict',rows,cols,start,target,steps,choices:[],answer:target});
    }
    extend([]);
    tasks.push(...routes);
    if(level!==4) continue;
    for(const route of routes) {
      // Each five problems cover both slots of a two-card problem and all
      // three slots of a three-card problem. Distractors start at the very
      // same station; prefer a common prefix so the first arrow isn't enough.
      const slot=reverseCount++%5, count=slot<2?2:3, answer=slot<2?slot:slot-2;
      const ends=new Set([route.target]), choices:Commands[]=[];
      for(const sameFirst of [true,false]) for(const other of routes) {
        if(choices.length===count-1) break;
        if(ends.has(other.target)||(other.steps[0]===route.steps[0])!==sameFirst) continue;
        ends.add(other.target);
        choices.push(other.steps);
      }
      if(choices.length!==count-1) throw new Error('Not enough distinct on-board destinations');
      choices.splice(answer,0,route.steps);
      tasks.push({...route,id:route.id.replace(':predict:',':reverse:'),mode:'reverse',choices,answer});
    }
  }
  return tasks;
}

// Lazy and bounded. A deterministic catalogue means a paused run needs only
// its seed and recent IDs, not UI geometry, time or the device's orientation.
const catalog:Partial<Record<GridMapLevel,Spec[]>>={};
function pick(pool:Spec[],rng:()=>number,avoid:ReadonlySet<string>):Spec {
  let available=pool.filter(p=>!avoid.has(p.id));
  if(!available.length) {
    for(const id of avoid) {
      const oldest=pool.find(p=>p.id===id);
      if(oldest) return oldest;
    }
    available=pool;
  }
  if(available[0].level===1||available[0].level===4) {
    const first=available[0].level===1;
    const mode:GridMapMode=first?(rng()<.75?'ordinal':'neighbor'):(rng()<.5?'predict':'reverse');
    const preferred=available.filter(p=>p.mode===mode);
    if(preferred.length) available=preferred;
  }
  const x=rng();
  return available[Number.isFinite(x)?Math.max(0,Math.min(available.length-1,Math.floor(x*available.length))):0];
}

export function createGridMapQuestion(level:GridMapLevel,rng:()=>number=Math.random,
  avoid:ReadonlySet<string>=new Set()):GridMapQuestion {
  const pool=catalog[level]??=(level===1||level===2?locationTasks(level):movementTasks(level));
  const q=pick(pool,rng,avoid);
  const prompt=q.mode==='ordinal'?ordinal(q.cols===1,q.target+1):
    q.mode==='intersection'?intersection(Math.floor(q.target/q.cols)+1,q.target%q.cols+1):gridMapCopy[q.mode];
  const badge:Badge=q.mode==='reverse'?{icon:'🏁',text:'やじるし'}:
    q.mode==='predict'?{icon:'🚃',text:'どの えき？'}:
    q.mode==='neighbor'?{icon:'⭐',text:'となり'}:
    q.mode==='ordinal'?{icon:q.cols===1?'⬇️':'➡️',text:'',n:q.target+1,tail:'ばんめ'}:
    {icon:'🗺️',text:'どの えき？'};
  return {...q,kind:'gridMap',prompt,voice:q.mode==='predict'?movementVoice(q.steps):prompt,hint:gridMapCopy[`${q.mode}Hint`],
    win:level<=2?gridMapCopy.found:gridMapCopy.arrived,badge};
}
