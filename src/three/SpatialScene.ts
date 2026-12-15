import { Matrix4, Quaternion, Vector3 } from 'three';
import type { BlockColor, BlockHouse, SpatialKind as LearningSpatialKind, SpatialPlane } from '../learning/spatial';

export type SpatialKind = LearningSpatialKind;
export type SpatialView = 'iso' | SpatialPlane;
export type Vec = readonly [number, number, number];
export type SpatialBox = {
  at:Vec; size:Vec; color:string; part?:'block'|'focus'|'deck'|'train'|'front'|'wagon'|'wheel';
  profile?:'roundY'|'wheelZ';
  mark?:BlockColor; rotor?:true; cargoLayer?:number;
};
export type CargoVisibleCube = Readonly<{cell:number;layer:number}>;
export const cargoLayerGap=1.02;
export const spatialRadialSegments=24;
export const spatialTubeFaceFactors=[.76,1,.62] as const;
const maxStack=(house:BlockHouse)=>Math.max(1,...house.stacks.map(stack=>stack.length));
const cargoTop=(house:BlockHouse,phase:number)=>maxStack(house)+(maxStack(house)-1)*cargoLayerGap*phase;

export const spatialColors: Record<BlockColor,string> = {
  red:'#f97369', blue:'#48aaf3', yellow:'#ffd04c', green:'#68d599',
};
export const spatialCell = (house:BlockHouse, index:number) => [
  index % house.cols - (house.cols-1)/2,
  (house.rows-1)/2 - Math.floor(index/house.cols),
] as const;
const box = (at:Vec, size:Vec, color:string, part?:SpatialBox['part']):SpatialBox => ({at,size,color,part});
export const spatialAim = (kind:SpatialKind,house?:BlockHouse,cargoProgress=0) => new Vector3(
  0,kind==='bridge' ? .96 : kind==='turntable' ? .72
    : kind==='cargo' && house ? cargoTop(house,cargoProgress)*.5-.25 : .9,0,
);
export const spatialTurntableYaw=(quarters:1|2|3,progress=1)=>-quarters*Math.PI/2*progress;
export const spatialViewFor=(kind:SpatialKind,view:SpatialView,solved:boolean):SpatialView =>
  kind==='cargo' ? solved?'iso':'front' : view;

export function spatialPose(view:SpatialView, inspect?:SpatialPlane, kind?:SpatialKind) {
  const positions: Record<SpatialView,Vec> = {
    iso: kind==='turntable' ? [.83,1.52,1.28] : kind==='cargo' ? [.82,.85,1.55] : inspect==='top' ? [.65,1.61,.9] : inspect==='front' ? [.38,.82,1.49]
      : inspect==='right' ? [1.47,.82,.41] : [1.08,.88,1.46],
    front:[0,0,1], right:[1,0,0], top:[0,1,0],
  };
  return new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(
    new Vector3(...positions[view]), new Vector3(), view==='top' ? new Vector3(0,0,-1) : new Vector3(0,1,0),
  ));
}

/** Exact +Z orthographic mask: on each column and at each layer, take the
 * nearest occupied stack. The submitted evidence and rendered mask agree. */
export function spatialCargoVisible(house:BlockHouse):CargoVisibleCube[] {
  const visible:CargoVisibleCube[]=[];
  for(let layer=0;layer<maxStack(house);layer++) for(let col=0;col<house.cols;col++) {
    for(let row=0;row<house.rows;row++) {
      const cell=row*house.cols+col;
      if((house.stacks[cell]?.length??0)>layer) {visible.push({cell,layer});break;}
    }
  }
  return visible;
}

// Real 3D world boxes feed both the shared WebGL renderer and the SVG fallback.
export function spatialBoxes(house:BlockHouse,kind:SpatialKind,view:SpatialView,solved:boolean,focusCell?:number,
  cargoVisible?:readonly CargoVisibleCube[]) {
  const boxes:SpatialBox[]=[];
  const span=Math.max(house.cols,house.rows);
  if(kind==='turntable') {
    // Fixed frame and front index remain stationary. Only the square deck,
    // the inset grid and the loaded modules are part of the rotating rig.
    // The circular machine fits the diagonal of the square grid at ALL
    // angles. The fixed outer ring and its gold index don't turn with it.
    const d=(span+.12)*Math.SQRT2, edge=d/2+.08;
    const ring=(y:number,diameter:number,height:number,color:string,rotor?:true):SpatialBox=>({
      ...box([0,y,0],[diameter,height,diameter],color,'deck'),profile:'roundY',rotor,
    });
    boxes.push(ring(-.40,d+.23,.20,'#193550'));
    boxes.push(ring(-.275,d+.22,.11,'#81a7b6'));
    boxes.push(ring(-.172,d,.104,'#d79648',true));
    boxes.push(ring(-.096,d-.155,.056,'#2d5673',true));
    boxes.push(box([0,-.11,edge],[.50,.067,.28],'#f4c356','front'));
    boxes.push(box([0,-.065,edge+.035],[.22,.033,.105],'#23344b','front'));
  }
  if(kind==='cargo') {
    // Mask *geometry*, not just decals, before a guess: an extra block is
    // not encoded on a hidden DOM element or visible through a hairline gap.
    const permitted=solved ? null : new Set((cargoVisible??spatialCargoVisible(house)).map(v=>v.cell+':'+v.layer));
    const bodyW=house.cols+.24, bodyD=house.rows+.12;
    // These are chassis pieces, not cargo. Even the raised lip stays below
    // y=0, so neither the wagon nor its wheels hides a proof square.
    boxes.push(box([0,-.162,0],[bodyW,.27,bodyD],'#785f48','wagon'));
    boxes.push(box([0,-.080,0],[bodyW+.14,.11,bodyD+.13],'#a5774d','wagon'));
    boxes.push(box([0,-.37,0],[bodyW-.12,.16,bodyD-.16],'#304558','wagon'));
    for(const near of [-1,1] as const) {
      const edge=near*(bodyD+.04)/2;
      boxes.push(box([0,-.236,edge],[bodyW-.10,.065,.045],'#e4a866','wagon'));
      for(const end of [-1,1] as const) {
        const x=end*bodyW*.33, y=-.485;
        boxes.push({...box([x,y,edge],[.345,.345,.135],'#1b293a','wheel'),profile:'wheelZ'});
        boxes.push({...box([x,y,edge+near*.076],[.155,.155,.035],'#91aaba','wheel'),profile:'wheelZ'});
      }
    }
    for(const end of [-1,1] as const) {
      boxes.push(box([end*(bodyW/2+.105),-.288,0],[.16,.11,.34],'#71808a','wagon'));
    }
    for(let cell=0;cell<house.cols*house.rows;cell++) {
      const [x,z]=spatialCell(house,cell);
      for(const [layer,color] of (house.stacks[cell]??[]).entries()) {
        if(permitted&&!permitted.has(cell+':'+layer)) continue;
        boxes.push({...box([x,layer+.5,z],[.945,.945,.945],spatialColors[color],'block'),mark:color,cargoLayer:layer});
      }
    }
    return boxes;
  }
  if(kind==='bridge') {
    const edge=bridgeEdge(house), z=bridgeRailZ(house), width=edge+.57;
    boxes.push(box([0,-.23,.02],[width*2,.25,house.rows+1.04],'#247eaf'));
    for(let i=0;i<7;i++) {
      const x=(i-3)*width*.25;
      boxes.push(box([x,-.097,.38 + (i%2)*.28],[.46+(i%3)*.11,.013,.035],i%2 ? '#62bedd' : '#acdeed'));
    }
    for(const side of [-1,1] as const) {
      const lead=side*(edge+.08);
      boxes.push(box([lead,.01,z],[.77,.48,1.28],'#728ca5'));
      boxes.push(box([lead,.34,z],[.77,.24,1.26],'#9cbb90'));
      boxes.push(box([lead,.68,z],[.47,.58,.55],'#7895a5'));
      boxes.push(box([lead,1.14,z],[.40,.43,.45],'#748995'));
      boxes.push(box([lead,1.44,z],[.62,.19,.59],'#466880','deck'));
    }
    if(solved) {
      boxes.push(box([0,1.44,z],[edge*2,.17,.61],'#bf8142','deck'));
      for(const offset of [-.16,.16]) boxes.push(box([0,1.56,z+offset],[edge*2,.038,.04],'#d5e9f6','deck'));
      for(let i=1;i<9;i++) boxes.push(box([(i/9-.5)*edge*2,1.54,z],[.025,.045,.49],'#253f54','deck'));
    } else {
      // Broken rail ends, not a tinted outline of the correct answer.
      for(const side of [-1,1]) {
        for(const offset of [-.16,.16]) boxes.push(box([side*(edge-.03),1.56,z+offset],[.62,.038,.04],'#dae9ef','deck'));
        boxes.push(box([side*(edge-.41),1.63,z],[.065,.16,.49],'#f9bb69','deck'));
      }
    }
  } else if(view==='iso' && kind!=='turntable') {
    boxes.push(box([0,-.165,0],[house.cols+.30,.20,house.rows+.30],'#2e5375'));
    // Paired landmarks set front and right without copying a possible answer.
    boxes.push(box([0,-.025,(house.rows+.25)/2],[.34,.06,.09],'#f5c457'));
    boxes.push(box([(house.cols+.25)/2,-.025,0],[.09,.06,.34],'#77e2da'));
  }
  for(let i=0;i<house.cols*house.rows;i++) {
    const [x,cellZ]=spatialCell(house,i), stack=house.stacks[i] ?? [];
    // This new pad's authored row 0 is on the far/top edge. A negative
    // world-Y angle is a clockwise rotation from above on that pad.
    const z=kind==='turntable' ? -cellZ : cellZ;
    if(kind==='turntable') {
      boxes.push({...box([x,-.035,z],[.955,.029,.955],'#476f8c','deck'),rotor:true});
    } else if(view==='iso' || kind==='bridge') {
      const selected=i===focusCell;
      if(selected) boxes.push(box([x,-.085,z],[.995,.09,.995],'#ffdd70','focus'));
      boxes.push(box([x,-.04,z],[.925,.10,.925],selected ? '#a18440'
        : kind==='bridge' ? (i%2 ? '#7896a1':'#688695') : (i%2 ? '#547c9b':'#668ba5')));
    }
    for(let level=0;level<stack.length;level++) {
      const block=stack[level];
      boxes.push({...box([x,level+.5,z],[.945,.945,.945],spatialColors[block],'block'),mark:block,
        ...(kind==='turntable'?{rotor:true as const}:{})});
    }
    if(kind!=='turntable' && i===focusCell && stack.length && view==='iso') {
      // A collar just below the exposed top edge makes focus visible without
      // recoloring the cube or altering any answer's projected cell.
      const y=stack.length-.09;
      for(const side of [-1,1]) {
        boxes.push(box([x+side*.48,y,z],[.035,.055,.98],'#fff2a4','focus'));
        boxes.push(box([x,y,z+side*.48],[.98,.055,.035],'#fff2a4','focus'));
      }
    }
  }
  if(kind==='turntable') {
    const cars=house.stacks.map((stack,i)=>({stack,i})).filter(c=>c.stack.length>0);
    const straight= cars.length>=2 && cars.every(c=>c.stack.length===1);
    const alongX=straight && cars.every(c=>Math.floor(c.i/house.cols)===Math.floor(cars[0].i/house.cols));
    const alongZ=straight && cars.every(c=>c.i%house.cols===cars[0].i%house.cols);
    if(alongX || alongZ) {
      const axis=alongX?0:1;
      const run=cars.map(c=>{const [x,z]=spatialCell(house,c.i);return [x,-z] as const;})
        .sort((a,b)=>a[axis]-b[axis]);
      // Identical lower rails and couplers preserve the mathematical house:
      // the painted module color, not a bonus marker, identifies the lead.
      for(const [x,z] of run) {
        for(const side of [-1,1]) {
          boxes.push({...box([x+(alongX?0:side*.425),.012,z+(alongX?side*.425:0)],
            [alongX?.81:.13,.081,alongX?.13:.81],'#20364c','train'),rotor:true});
        }
      }
      for(let i=1;i<run.length;i++) {
        const [a,b]=[run[i-1],run[i]];
        if(b[axis]-a[axis]!==1) continue;
        boxes.push({...box([(a[0]+b[0])/2,.095,(a[1]+b[1])/2],
          [alongX?.18:.29,.10,alongX?.29:.18],'#8596a7','train'),rotor:true});
      }
    }
  }
  return boxes;
}
export const bridgeEdge = (house:BlockHouse) => house.cols/2 + .69;
const bridgeRailZ = (house:BlockHouse) => -house.rows/2-.20;

export function spatialTrain(house:BlockHouse):SpatialBox[] {
  const z=bridgeRailZ(house);
  const train=(at:Vec,size:Vec,color:string)=>box(at,size,color,'train');
  return [
    train([0,1.64,z],[.70,.12,.40],'#253a54'),
    train([.02,1.80,z],[.60,.26,.34],'#d6f0ff'),
    train([.20,1.86,z],[.19,.18,.35],'#3c9ce6'),
    train([-.11,1.98,z],[.30,.24,.31],'#409acb'),
    train([-.09,2.107,z],[.36,.055,.35],'#f1f9ff'),
    train([.068,2.00,z],[.024,.108,.23],'#274c6b'),
    train([-.11,2.00,z+.16],[.17,.104,.025],'#274c6b'),
    train([-.11,2.00,z-.16],[.17,.104,.025],'#274c6b'),
    train([.31,1.82,z-.086],[.026,.046,.055],'#ffe490'),
    train([.31,1.82,z+.086],[.026,.046,.055],'#ffe490'),
    ...[-.22,.22].flatMap(x=>[-.14,.14].map(dz=>train([x,1.595,z+dz],[.15,.116,.083],'#304a62'))),
  ];
}
export function spatialTrainX(house:BlockHouse,progress:number) {
  const edge=bridgeEdge(house)-.10;
  return (2*progress-1)*edge;
}

// Stable view bounds keep the board from re-zooming when blocks are placed.
export function spatialExtent(house:BlockHouse,kind:SpatialKind,pose:Quaternion,cargoProgress=0): readonly [number,number] {
  const aim=spatialAim(kind,house,cargoProgress), inv=pose.clone().invert();
  const radius=(Math.max(house.cols,house.rows)+.12)/Math.SQRT2;
  const x=kind==='bridge' ? bridgeEdge(house)+.54 : kind==='turntable' ? radius+.13 : house.cols/2+(kind==='cargo'?.32:.18);
  const z=kind==='turntable' ? radius+.25 : house.rows/2+(kind==='bridge' ? .88 : kind==='cargo' ? .20 : .18);
  const top=kind==='bridge' ? 2.14 : kind==='cargo' ? cargoTop(house,cargoProgress)+.08
    : kind==='turntable' ? maxStack(house)+.04 : 2.08;
  const point=new Vector3();
  let w=0,h=0;
  for(const xx of [-x,x]) for(const zz of [-z,z]) for(const yy of [kind==='turntable'?-.52:kind==='cargo'?-.67:-.36,top]) {
    point.set(xx,yy,zz).sub(aim).applyQuaternion(inv);
    w=Math.max(w,Math.abs(point.x)); h=Math.max(h,Math.abs(point.y));
  }
  return [w*2.13,h*(kind==='cargo'?2.20:2.13)];
}

// Material order matches BoxGeometry (+x,-x,+y,-y,+z,-z). Flat lit faces
// keep color identity under viewpoint changes and in both render paths.
export const spatialFaceFactors=[.77,.86,1,.63,.91,.70] as const;
export const spatialRotorFaceFactors=[.87,.87,1,.63,.87,.87] as const;
export function spatialTint(hex:string, factor:number) {
  const n=Number.parseInt(hex.slice(1),16);
  const c=(v:number)=>Math.round(v*factor);
  return '#'+((1<<24)+(c(n>>16)<<16)+(c(n>>8&255)<<8)+c(n&255)).toString(16).slice(1);
}

// Emboss the same symbols as the answer/palette tiles, so hue never carries
// a distinction by itself. These faces cover every allowed camera direction.
export const spatialMarkInk='#19324d';
export const spatialMarkShape: Record<BlockColor,readonly (readonly [number,number])[]> = {
  red:Array.from({length:16},(_,i)=>[.217*Math.cos(i*Math.PI/8),.217*Math.sin(i*Math.PI/8)] as const),
  blue:[[0,.255],[-.255,0],[0,-.255],[.255,0]],
  yellow:[[0,.247],[-.254,-.194],[.254,-.194]],
  green:[[-.202,-.202],[.202,-.202],[.202,.202],[-.202,.202]],
};
export const spatialMarkFaces = [
  {axis:0, sign:1, angle:[0,Math.PI/2,0], right:[0,0,-1], up:[0,1,0]},
  {axis:1, sign:1, angle:[-Math.PI/2,0,0], right:[1,0,0], up:[0,0,-1]},
  {axis:2, sign:1, angle:[0,0,0], right:[1,0,0], up:[0,1,0]},
] as const;
export const spatialRotorMarkFaces = [
  ...spatialMarkFaces,
  {axis:0,sign:-1,angle:[0,-Math.PI/2,0],right:[0,0,1],up:[0,1,0]},
  {axis:2,sign:-1,angle:[0,Math.PI,0],right:[-1,0,0],up:[0,1,0]},
] as const;
