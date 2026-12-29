import type { BlockColor, BlockHouse, SpatialLevel } from './spatial';

const spatialColors:readonly BlockColor[]=['red','blue','yellow','green'];

export type TurntableQuarter = 1|2|3;
export type TurntableQuestion = Readonly<{
  kind:'turntable'; level:SpatialLevel; id:string; house:BlockHouse; quarters:TurntableQuarter;
  choices:readonly BlockHouse[]; answer:number; smallStepV133?:true;
}>;
export const turntableColorMarks:Readonly<Record<BlockColor,string>> = {
  red:'●', blue:'◆', yellow:'▲', green:'■',
};
export const turntableCopy = {
  title:'3D くるりん てんしゃだい！', prompt:'まわしたら どれに なる？',
  hint:'せんとうと むきを よく みよう！', win:'むきが ぴったり！',
} as const;

/** Coordinates are (column, row) on the pad. Positive turn is clockwise
 * when looking down with row 0 at the top: (x,z) → (N−1−z,x). Heights and
 * the order of blocks in each supported stack never change. */
export function rotateTurntable(house:BlockHouse,quarters:number):BlockHouse {
  const n=house.cols;
  if(n<1 || house.rows!==n || house.stacks.length!==n*n || !Number.isInteger(quarters))
    throw new RangeError('A turntable needs a square grid and a whole quarter turn');
  const q=((quarters%4)+4)%4;
  if(q===0) return house;
  const stacks:(readonly BlockColor[])[]=Array(n*n);
  for(let z=0;z<n;z++) for(let x=0;x<n;x++) {
    const [a,b]=q===1?[n-1-z,x]:q===2?[n-1-x,n-1-z]:[z,n-1-x];
    stacks[b*n+a]=house.stacks[z*n+x];
  }
  return {cols:n,rows:n,stacks};
}
export function mirrorTurntable(house:BlockHouse):BlockHouse {
  return {...house,stacks:house.stacks.map((_,i)=>
    house.stacks[(Math.floor(i/house.cols)+1)*house.cols-1-i%house.cols])};
}
const physicalKey=(house:BlockHouse)=>
  house.cols+'×'+house.rows+':'+house.stacks.map(s=>s.map(c=>c[0]).join('')).join('/');
const heightKey=(house:BlockHouse)=>house.stacks.map(s=>s.length).join('');
/** Pad marks plus its visible top faces and two near orthographic façades
 * are stable, renderer-independent signatures; hidden inner paint alone
 * must not create an "extra" answer. */
export function turntableVisibleKey(house:BlockHouse):string {
  const {cols,rows,stacks}=house;
  const top=stacks.map(s=>s.at(-1)?.[0]??'.').join('');
  const height=Math.max(1,...stacks.map(s=>s.length));
  let front='', right='';
  for(let layer=height-1;layer>=0;layer--) {
    for(let col=0;col<cols;col++) {
      let color:BlockColor|undefined;
      // The turntable's near edge is the last row; unlike the legacy bridge
      // pads, its row zero appears on top of the authored top-down grid.
      for(let row=rows-1;row>=0 && !color;row--) color=stacks[row*cols+col][layer];
      front+=color?.[0]??'.';
    }
    for(let row=0;row<rows;row++) {
      let color:BlockColor|undefined;
      for(let col=cols-1;col>=0 && !color;col--) color=stacks[row*cols+col][layer];
      right+=color?.[0]??'.';
    }
  }
  return cols+'×'+rows+':'+top+'|'+front+'|'+right;
}
export function turntableCorrect(q:TurntableQuestion,choice:number):boolean {
  return Number.isInteger(choice) && choice>=0 && choice<q.choices.length &&
    physicalKey(q.choices[choice])===physicalKey(rotateTurntable(q.house,q.quarters));
}

type Template = readonly [size:3|4, cells:readonly (readonly [number,number,1|2])[]];
const templates:Record<SpatialLevel,readonly Template[]> = {
  1:[
    [3,[[0,0,1],[0,1,1]]], [3,[[2,0,1],[1,0,1]]], [3,[[2,2,1],[2,1,1]]],
    [3,[[0,2,1],[1,2,1]]], [3,[[1,2,1],[1,1,1],[1,0,1]]], [3,[[0,1,1],[1,1,1],[2,1,1]]],
  ],
  2:[
    [3,[[1,0,1],[1,1,1],[1,2,1]]], [3,[[2,1,1],[1,1,1],[0,1,1]]],
    [3,[[0,2,1],[0,1,1],[0,0,1]]], [3,[[2,0,1],[2,1,1],[2,2,1]]],
    [3,[[0,0,1],[1,0,1],[2,0,1]]], [3,[[2,2,1],[1,2,1],[0,2,1]]],
  ],
  // Unequal arms make each horizontal L/J pair genuinely chiral. Screen-
  // aligned offsets are deliberate, as rotation is about the marked pad.
  3:[
    [3,[[0,0,1],[0,1,1],[0,2,1],[1,2,1]]],
    [3,[[0,0,1],[1,0,1],[2,0,1],[2,1,1]]],
    [4,[[1,0,1],[1,1,1],[1,2,1],[1,3,1],[2,3,1]]],
    [4,[[0,0,1],[1,0,1],[2,0,1],[3,0,1],[3,1,1],[3,2,1]]],
    [4,[[3,0,1],[3,1,1],[3,2,1],[2,2,1]]],
    [4,[[0,3,1],[1,3,1],[2,3,1],[3,3,1],[0,2,1]]],
  ],
  4:[
    [3,[[0,0,2],[0,1,1],[0,2,1],[1,2,2]]],
    [3,[[0,0,2],[1,0,1],[2,0,1],[2,1,2],[1,1,1]]],
    [3,[[0,0,1],[0,1,2],[0,2,1],[1,2,2],[2,2,1],[2,1,1]]],
    [4,[[1,0,2],[1,1,1],[1,2,2],[1,3,1],[2,3,1]]],
    [4,[[0,0,1],[1,0,2],[2,0,1],[3,0,1],[3,1,2],[3,2,1]]],
    [3,[[0,0,2],[0,1,1],[0,2,1],[1,2,2],[2,2,1]]],
  ],
};
const introTemplates:readonly Template[]=[
  ...templates[3].slice(0,2),
  [3,[[2,2,1],[2,1,1],[2,0,1],[1,0,1]]],
  [3,[[2,2,1],[1,2,1],[0,2,1],[0,1,1]]],
];
function random(seed:number) {
  let state=seed>>>0;
  return ()=>{
    state=(state+0x6d2b79f5)|0;
    let t=Math.imul(state^(state>>>15),1|state);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;
    return ((t^(t>>>14))>>>0)/0x100000000;
  };
}
function shuffle<T>(values:readonly T[],rng:()=>number):T[] {
  const a=[...values];
  for(let i=a.length-1;i>0;i--) {
    const j=Math.floor(rng()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}

/** All choices are legal transforms of the displayed blocks, so counting
 * cubes or colours cannot distinguish them. Mirrors at Lv3–4 must be outside
 * the full rotation orbit of the *unpainted* shape, not just differently
 * coloured versions of one of the turns. */
export function makeTurntableQuestion(level:SpatialLevel,seed:number,smallStepV133=false):TurntableQuestion {
  const intro=smallStepV133&&level===3;
  const rng=random(seed), pool=intro?introTemplates:templates[level], i=Math.floor(rng()*pool.length);
  const [n,spec]=pool[i], palette=shuffle(spatialColors,rng), stacks:BlockColor[][]=Array.from({length:n*n},()=>[]);
  spec.forEach(([x,z,h],index)=>{
    // Lv1/2: the marked lead car and passenger cars stay distinguishable.
    // Lv3/4: height/geometry alone still differentiates a mirror.
    stacks[z*n+x]=intro?[index===0?'red':index===2?'yellow':'blue']:
      Array.from({length:h},(_,j)=>palette[level<=2?Number(index!==0):(index+2*j)%palette.length]);
  });
  const house:BlockHouse={cols:n,rows:n,stacks};
  const quarters:TurntableQuarter=level===1?1:level===2?2:level===3?(intro?2:rng()<.5?1:2):
    (1+Math.floor(3*rng())) as TurntableQuarter;
  const right=rotateTurntable(house,quarters);
  const count=level<=2?2:3;
  const turns=shuffle([0,1,2,3].filter(q=>q!==quarters),rng).map(q=>rotateTurntable(house,q));
  const candidates:BlockHouse[]=[right];
  if(level>=3) {
    // Rotate a mirror by the prescribed arrow, to make the conceptual trap
    // consistent across questions without teaching "choose by color."
    const reflected=rotateTurntable(mirrorTurntable(house),quarters);
    const orbit=[0,1,2,3].map(q=>heightKey(rotateTurntable(house,q)));
    if(orbit.includes(heightKey(reflected))) throw new RangeError('Turntable mirror must be outside the rotation orbit');
    if(turntableVisibleKey(reflected)===turntableVisibleKey(right)) throw new RangeError('Turntable mirror must look different');
    candidates.push(reflected);
  }
  const keys=new Set(candidates.map(turntableVisibleKey));
  for(const alternative of turns) {
    if(candidates.length>=count) break;
    const key=turntableVisibleKey(alternative);
    if(!keys.has(key)) {keys.add(key);candidates.push(alternative);}
  }
  if(candidates.length!==count) throw new RangeError('Turntable needs distinct visible choices');
  const choices=shuffle(candidates,rng);
  return {kind:'turntable',level,id:'turntable:'+level+':'+(intro?i+templates[3].length:i)+':'+(seed>>>0).toString(36),
    house,quarters,choices,answer:choices.indexOf(right),...(intro?{smallStepV133:true as const}:{})};
}

// A/B are bay numbers, NOT right/wrong labels. Only the logical pose is
// saved. Alternatives are built again from the question seed, never from
// untrusted saved stacks or a positional answer copied from v8.
export type RotorPose = { angle:0|90|180|270; bay:0|1; moved:boolean };
export function readRotorPose(q:TurntableQuestion, value:unknown):RotorPose|undefined {
  if(!value || typeof value!=='object') return;
  const {angle,bay,moved}=value as Partial<RotorPose>;
  if((angle!==0 && angle!==90 && angle!==180 && angle!==270) ||
     (bay!==0 && (bay!==1 || q.level<3)) || typeof moved!=='boolean') return;
  return {angle,bay,moved};
}
export function rotorHouse(q:TurntableQuestion,bay:0|1) {
  const seed=Number.parseInt(q.id.split(':').at(-1)!,36);
  return q.level>=3 && ((seed & 1)^bay) ? mirrorTurntable(q.house) : q.house;
}
export function rotorFits(q:TurntableQuestion,pose:RotorPose) {
  const p=readRotorPose(q,pose);
  if(!p?.moved) return false;
  const placed=rotateTurntable(rotorHouse(q,p.bay),p.angle/90);
  return physicalKey(placed)===physicalKey(rotateTurntable(q.house,q.quarters));
}
