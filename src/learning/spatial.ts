import type { Badge, Base, Lv4 } from './brainTypes';
import {makeTurntableQuestion, type TurntableQuestion} from './spatialTurntable';
import {makeCargoQuestion, type CargoQuestion} from './spatialCargo';

export type SpatialLevel = Lv4;
export type SpatialKind = 'bridge' | 'camera' | 'turntable' | 'cargo';
export const spatialStations = {bridge:'3D はしを なおそう！', camera:'3D えきの カメラ！',
  turntable:'3D くるりん てんしゃだい！', cargo:'3D かくれた にもつ ぶろっく！'} as const;
export const spatialLevels = {
  bridge:{1:'まっすぐの はし',2:'まえと おく',3:'たかい はし',4:'ふたつの たかさ'},
  camera:{1:'うえから',2:'まえから',3:'みぎから',4:'カメラ きりかえ'},
  turntable:{1:'いろと むき',2:'はんぶん まわす',3:'まわすと うらがえす',4:'たかさも みよう'},
  cargo:{1:'みえる はこ',2:'かくれた した',3:'ふたつの だん',4:'おくの かど'},
} as const;
export const spatialColors = ['red','blue','yellow','green'] as const;
export type BlockColor = typeof spatialColors[number];

/** The grid index is row * cols + col. Row 0 faces the viewer (+Z); each
 * stack begins at the floor and grows upward. Gaps and floating cubes are
 * not representable. Neither render mode gets its own logical board. */
export type BlockHouse = {
  cols:number; rows:number; stacks:readonly (readonly BlockColor[])[];
};

export const spatialPlanes = ['top','front','right'] as const;
export type SpatialPlane = typeof spatialPlanes[number];
/** Photographs are row-major, screen top to bottom and left to right. */
export type Projection = {
  plane:SpatialPlane; width:number; height:number; cells:readonly (BlockColor|null)[];
};
type Cube = {cell:number; layer:number};
type Lens = {width:number; height:number; cubes:(Cube|null)[]};

const newSpatialCopy = {
  turntable:{prompt:'くるっと まわすと どれ？', voice:'やじるしの ほうへ まわすと、どれに なるかな？',hint:'さきっぽを おってみよう。うらがえさないよ！',win:'まわしたら ぴったり！'},
  cargo:{prompt:'はこは ぜんぶで いくつ？',voice:'かくれた はこも あわせて、ぜんぶで いくつ？',hint:'うえの はこの したにも、はこが あるよ！',win:'かくれた はこが みえたね！'},
} as const;
export const bridgeIntroVoice='つみきを ゆびで はこんで、みほんと おなじ はしを つくろう！';
const spatialCopy = {
  bridge:{prompt:'みほんと おなじ はしを つくろう！', hint:'いろと たかさを くらべてみよう！', win:'はしが なおったよ！'},
  camera:{
    top:'うえの カメラには どう うつる？', front:'まえの カメラには どう うつる？',
    right:'みぎの カメラには どう うつる？', hint:'カメラの むきと いろを みてみよう！',
    win:'おなじ しゃしんを みつけたね！',
  },
};
const cargoIntro={hint:'はこを ひとつずつ かぞえよう！',win:'ぜんぶ かぞえられたね！'} as const;
export const spatialVoices=()=>[...Object.values(spatialCopy.bridge),...Object.values(spatialCopy.camera),...Object.values(newSpatialCopy.turntable),...Object.values(newSpatialCopy.cargo),...Object.values(cargoIntro)];
type SpatialBase = Base & {level:SpatialLevel; id:string; hint:string; win:string; badge:Badge};
export type BridgeQuestion = SpatialBase & {
  kind:'bridge'; initial:BlockHouse; target:BlockHouse; maxHeight:1|2; palette:readonly BlockColor[];
};
export type CameraQuestion = SpatialBase & {
  kind:'camera'; house:BlockHouse; planes:readonly SpatialPlane[]; plane:SpatialPlane;
  choices:readonly Projection[]; answer:number;
};
export type TurntableSpatialQuestion = SpatialBase & TurntableQuestion;
export type CargoSpatialQuestion = SpatialBase & CargoQuestion;
export type SpatialQuestion = BridgeQuestion | CameraQuestion | TurntableSpatialQuestion | CargoSpatialQuestion;
export const createTurntableQuestion=(level:SpatialLevel,seed:number,smallStepV133=false):TurntableSpatialQuestion=>({
  ...makeTurntableQuestion(level,seed,smallStepV133),...newSpatialCopy.turntable,badge:{icon:'🔄',text:'てんしゃだい'},
});
export const createCargoQuestion=(level:SpatialLevel,seed:number,legacy=false):CargoSpatialQuestion=>({
  ...makeCargoQuestion(level,seed,legacy),...newSpatialCopy.cargo,
  ...(level===1?{...cargoIntro,voice:newSpatialCopy.cargo.prompt}:{}),badge:{icon:'🧱',text:'かくれた はこ'},
});
export const isSpatialKind=(kind:unknown):kind is SpatialKind => kind==='bridge' || kind==='camera' || kind==='turntable' || kind==='cargo';
export const isSpatial=(q:{kind:string}|null|undefined):q is SpatialQuestion => isSpatialKind(q?.kind);
export const isSpatialPlane=(value:unknown):value is SpatialPlane =>
  value==='top' || value==='front' || value==='right';

function lens(house:BlockHouse, plane:SpatialPlane):Lens {
  const {cols,rows,stacks}=house;
  if(plane==='top') {
    const cubes:(Cube|null)[]=[];
    // The far row is at the top of the photo; the railroad/front mark is below.
    for(let row=rows-1;row>=0;row--) for(let col=0;col<cols;col++) {
      const cell=row*cols+col, layer=stacks[cell].length-1;
      cubes.push(layer<0 ? null : {cell,layer});
    }
    return {width:cols,height:rows,cubes};
  }
  const front=plane==='front';
  const width=front?cols:rows, depth=front?rows:cols;
  const height=Math.max(1,...stacks.map(s=>s.length));
  const cubes:(Cube|null)[]=[];
  for(let layer=height-1;layer>=0;layer--) for(let x=0;x<width;x++) {
    let seen:Cube|null=null;
    // Front looks from +Z: row 0 is nearest. Right looks from +X:
    // the rightmost column is nearest and the screen's x runs front→back.
    for(let d=0;d<depth;d++) {
      const cell=front? d*cols+x : x*cols+cols-1-d;
      if(stacks[cell].length>layer) {seen={cell,layer};break;}
    }
    cubes.push(seen);
  }
  return {width,height,cubes};
}

/** For every pixel, take the nearest *occupied* block. A thin foreground
 * pillar can hide the lower level but not the top of a taller rear stack. */
export function projectHouse(house:BlockHouse,plane:SpatialPlane):Projection {
  const {width,height,cubes}=lens(house,plane);
  return {plane,width,height,cells:cubes.map(c=>c ? house.stacks[c.cell][c.layer] : null)};
}
const colorKey=(color:BlockColor|null)=>color?.[0] ?? '.';
export const projectionKey=(p:Projection)=>
  p.plane+':'+p.width+'×'+p.height+':'+p.cells.map(colorKey).join('');
export const sameProjection=(a:Projection,b:Projection)=>projectionKey(a)===projectionKey(b);

export type BridgeEdit = {type:'place';color:BlockColor} | {type:'remove'};
export type BridgeAction = BridgeEdit | {type:'move';from:number};
export type BridgeHint = {cell:number;edit:BridgeEdit};

function validBridgeLayout(q:BridgeQuestion,current:unknown):current is BlockHouse {
  if (!current || typeof current!=='object') return false;
  const {cols,rows,stacks}=current as Partial<BlockHouse>;
  if(cols!==q.initial.cols || rows!==q.initial.rows || !Array.isArray(stacks) ||
    stacks.length!==q.initial.stacks.length) return false;
  for(let cell=0;cell<stacks.length;cell++) {
    const stack=stacks[cell],fixed=q.initial.stacks[cell];
    if(!Array.isArray(stack) || stack.length<fixed.length || stack.length>q.maxHeight) return false;
    for(let layer=0;layer<stack.length;layer++) {
      if(layer<fixed.length ? stack[layer]!==fixed[layer] : !q.palette.includes(stack[layer])) return false;
    }
  }
  return true;
}

export function readBridgeProgress(q:BridgeQuestion,current:unknown):BlockHouse|undefined {
  if (!validBridgeLayout(q,current)) return;
  return {cols:current.cols,rows:current.rows,stacks:current.stacks.map(stack=>[...stack])};
}

export function editBridge(q:BridgeQuestion,current:BlockHouse,cell:number,edit:BridgeAction):BlockHouse {
  if(!validBridgeLayout(q,current) || !Number.isInteger(cell) || cell<0 || cell>=current.stacks.length) return current;
  const stack=current.stacks[cell],fixed=q.initial.stacks[cell].length;
  if(edit.type==='move') {
    // Atomic transfer. A cancelled/outside/full drop cannot lift or lose
    // anything, and a valid drag creates only one undo/save boundary.
    const from=edit.from;
    if(!Number.isInteger(from) || from<0 || from>=current.stacks.length ||
      from===cell || stack.length>=q.maxHeight) return current;
    const source=current.stacks[from];
    if(source.length<=q.initial.stacks[from].length) return current;
    const color=source[source.length-1];
    return {...current,stacks:current.stacks.map((s,i)=>i===from ? s.slice(0,-1) : i===cell ? [...s,color] : s)};
  }
  const next=edit.type==='place'
    ? stack.length<q.maxHeight && q.palette.includes(edit.color) ? [...stack,edit.color] : undefined
    : edit.type==='remove' && stack.length>fixed ? stack.slice(0,-1) : undefined;
  if(!next) return current;
  return {...current,stacks:current.stacks.map((value,i)=>i===cell?next:value)};
}

export function bridgeMatches(q:BridgeQuestion,current:BlockHouse):boolean {
  return validBridgeLayout(q,current) && current.stacks.every((stack,cell)=>{
    const target=q.target.stacks[cell];
    return stack.length===target.length && stack.every((color,layer)=>color===target[layer]);
  });
}

export function bridgeHint(q:BridgeQuestion,current:BlockHouse):BridgeHint|undefined {
  if(!validBridgeLayout(q,current)) return;
  for(let cell=0;cell<current.stacks.length;cell++) {
    const actual=current.stacks[cell], wanted=q.target.stacks[cell];
    if(actual.length>wanted.length || actual.some((color,layer)=>color!==wanted[layer]))
      return {cell,edit:{type:'remove'}};
    if(actual.length<wanted.length)
      return {cell,edit:{type:'place',color:wanted[actual.length]}};
  }
}

const pickIndex=(length:number,rng:()=>number)=>{
  const value=rng();
  return Number.isFinite(value)?Math.max(0,Math.min(length-1,Math.floor(value*length))):0;
};
function shuffle<T>(items:readonly T[],rng:()=>number):T[] {
  const result=[...items];
  for(let i=result.length-1;i>0;i--) {
    const j=pickIndex(i+1,rng);
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}
function templateIndex(prefix:string,size:number,rng:()=>number,avoid:ReadonlySet<string>):number {
  const open=Array.from({length:size},(_,i)=>i).filter(i=>!avoid.has(prefix+i));
  return open.length ? open[pickIndex(open.length,rng)] : pickIndex(size,rng);
}

type Heights = readonly number[];
type BridgeTemplate = readonly [cols:number, heights:Heights, missing:readonly number[]];
/** Six distinct station builds per level. Recolouring a given build is not a
 * new template for recency. In a missing list, repeating a cell removes
 * another level of the stack, never inserts a floating block. */
const bridgeTemplates:Record<SpatialLevel,readonly BridgeTemplate[]> = {
  1:[
    [3,[1,1,1],[1]], [3,[1,1,1],[0,2]],
    [4,[1,1,1,1],[1,2]], [4,[1,1,1,1],[0,3]],
    [4,[1,1,1,1],[1]], [2,[1,1],[1]],
  ],
  2:[
    [2,[1,1,1,0],[2]], [2,[1,0,1,1],[0,3]],
    [3,[1,1,0,0,1,1],[1,5]], [3,[0,1,0,1,1,1],[1,3]],
    [3,[1,1,1,1,0,1],[0,5]], [3,[1,0,1,0,1,1],[2,4]],
  ],
  3:[
    [4,[2,1,1,2],[0,3]], [4,[1,2,1,2],[1,3]],
    [3,[2,1,2],[0,0,2]], [3,[1,2,2],[0,1]],
    [4,[2,2,1,1],[0,1,3]], [3,[2,2,1],[1,1,2]],
  ],
  4:[
    [3,[1,2,1,0,1,2],[1,4,5]], [3,[2,0,1,1,2,0],[0,2,4]],
    [3,[2,1,0,0,2,1],[0,4,5]], [3,[1,2,0,2,0,1],[1,3,3,5]],
    [3,[0,2,1,2,1,2],[1,2,3]], [3,[2,1,2,1,0,1],[0,0,1,5]],
  ],
};
export function createBridgeQuestion(level:SpatialLevel,rng:()=>number=Math.random,
  avoid:ReadonlySet<string>=new Set()):BridgeQuestion {
  const prefix='bridge:'+level+':', templates=bridgeTemplates[level];
  const i=templateIndex(prefix,templates.length,rng,avoid);
  const [cols,heights,missing]=templates[i];
  const rows=heights.length/cols;
  const maxHeight=level<=2 ? 1 : 2;
  const colors=shuffle(spatialColors,rng).slice(0,level===1?1:level===4?3:2);
  const target:BlockHouse={cols,rows,stacks:heights.map((h,cell)=>
    Array.from({length:h},(_,z)=>colors[(cell+i+z)%colors.length]))};
  const initial:BlockHouse={cols,rows,stacks:target.stacks.map((stack,cell)=>
    stack.slice(0,stack.length-missing.filter(value=>value===cell).length))};
  const needed=new Set(target.stacks.flatMap((stack,cell)=>stack.slice(initial.stacks[cell].length)));
  const palette=colors.filter(color=>needed.has(color));
  const copy=spatialCopy.bridge;
  return {kind:'bridge',level,id:prefix+i,initial,target,maxHeight,palette,
    ...copy,voice:copy.prompt,badge:{icon:'🛠️',text:'おなじ はし'}};
}

type CameraTemplate = readonly [cols:number, heights:Heights];
const cameraTemplates:Record<SpatialLevel,readonly CameraTemplate[]> = {
  1:[
    [2,[1,1]], [3,[1,1,1]], [2,[1,0,1,1]],
    [2,[1,1,1,1]], [3,[0,1,1,1,0,1]], [3,[1,1,0,1,1,1]],
  ],
  2:[
    [2,[2,1]], [2,[1,2]], [3,[2,1,1]],
    [3,[1,2,0]], [3,[1,0,2,1,0,1]], [3,[0,2,1,0,0,1]],
  ],
  3:[
    [2,[2,1,0,1]], [2,[0,1,2,1]], [2,[2,2,1,0]],
    [3,[2,1,0,2,1,2]], [3,[2,1,1,1,0,2]], [3,[1,1,2,1,2,0]],
  ],
  4:[
    [3,[1,2,0,2,0,1]], [3,[2,0,1,1,2,1]], [3,[1,1,0,0,2,2]],
    [3,[0,2,1,2,1,0]], [3,[1,0,2,2,2,0]], [3,[2,1,1,0,1,2]],
  ],
};
const viewLabel={top:'うえから',front:'まえから',right:'みぎから'} as const;

function distractors(house:BlockHouse,actual:Projection,rng:()=>number):Projection[] {
  const used=new Set([projectionKey(actual)]), result:Projection[]=[];
  const bag=(p:Projection)=>p.cells.map(colorKey).sort().join('');
  const sameBag = bag(actual);
  const retain=(next:Projection)=>{
    const key=projectionKey(next);
    if(next.width!==actual.width || next.height!==actual.height || bag(next)!==sameBag || used.has(key)) return;
    used.add(key);
    result.push(next);
  };

  const {cols,rows,stacks}=house;
  // Direction slips and wrong-row/column placements, shown as legitimate
  // photos. Neither total count nor the set of colours gives away the answer.
  for(const [x,y] of [[true,false],[false,true],[true,true]]) {
    const changed=stacks.map((_,i)=>stacks[(y? rows-1-Math.floor(i/cols) : Math.floor(i/cols))*cols +
      (x? cols-1-i%cols : i%cols)]);
    retain(projectHouse({...house,stacks:changed},actual.plane));
  }
  const filled=actual.cells.flatMap((color,i)=>color===null?[]:[i]);
  // The template paints at least two colours onto the *visible* blocks.
  // Swapping their order preserves the supporting grid and the colour bag.
  const colorSwaps:Projection[]=[];
  for (let a=0;a<filled.length;a++) for(let b=a+1;b<filled.length;b++) {
    const i=filled[a],j=filled[b];
    if(actual.cells[i]===actual.cells[j]) continue;
    const cells=[...actual.cells];
    [cells[i],cells[j]]=[cells[j],cells[i]];
    colorSwaps.push({...actual,cells});
  }
  shuffle(colorSwaps,rng).forEach(retain);
  return result;
}

export function createCameraQuestion(level:SpatialLevel,rng:()=>number=Math.random,
  avoid:ReadonlySet<string>=new Set()):CameraQuestion {
  const prefix='camera:'+level+':', templates=cameraTemplates[level];
  const i=templateIndex(prefix,templates.length,rng,avoid);
  const [cols,heights]=templates[i];
  const rows=heights.length/cols;
  const plane=level===4 ? spatialPlanes[pickIndex(spatialPlanes.length,rng)] : spatialPlanes[level-1];
  const palette=shuffle(spatialColors,rng).slice(0,level<=2?2:3);
  const stacks=heights.map((h,cell)=>Array.from({length:h},(_,layer)=>palette[(cell+layer+i)%palette.length]));
  const house={cols,rows,stacks};
  // What counts as a visible cube depends on the projection, not on a
  // single "frontmost pillar." At least 2 cubes (1st level) or 3 cubes
  // (later levels) are always seen, even in the occlusion-heavy templates.
  lens(house,plane).cubes.filter((c):c is Cube=>c!==null).forEach((cube,n)=>{
    stacks[cube.cell][cube.layer]=palette[(n+i)%palette.length];
  });
  const actual=projectHouse(house,plane);
  const count=level<=2?2:3;
  const wrong=distractors(house,actual,rng).slice(0,count-1);
  if(wrong.length!==count-1) throw new RangeError('Camera template needs distinct visible photographs');
  const choices=shuffle([actual,...wrong],rng);
  const prompt=spatialCopy.camera[plane];
  return {kind:'camera',level,id:prefix+i,house,plane,planes:level===4?spatialPlanes:[plane],
    choices,answer:choices.indexOf(actual),prompt,voice:prompt,hint:spatialCopy.camera.hint,
    win:spatialCopy.camera.win,badge:{icon:'📷',text:viewLabel[plane]}};
}

export function cameraMatches(q:CameraQuestion,choice:number):boolean {
  return Number.isInteger(choice) && choice>=0 && choice<q.choices.length &&
    sameProjection(q.choices[choice],projectHouse(q.house,q.plane));
}
