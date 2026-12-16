import { BufferGeometry, Color, Euler, Float32BufferAttribute, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three';
import { cargoLayerGap, spatialAim, spatialRotorMarkFaces, spatialTint, type SpatialBox } from './SpatialScene';
import type { BlockHouse } from '../learning/spatial';

type Point=readonly [number,number];
const square=(r:number):Point[]=>[[-r,-r],[r,-r],[r,r],[-r,r]];
const check:Point[]=[[-.335,-.008],[-.24,.094],[-.082,-.061],[.231,.256],[.333,.154],[-.082,-.263]];
const strap:Point[]=[[-.09,.19],[0,.232],[.09,.19],[.09,.326],[.367,.326],
  [.367,.379],[-.367,.379],[-.367,.326],[-.09,.326]];
const faces=[...spatialRotorMarkFaces,{axis:1,sign:-1,right:[1,0,0],up:[0,0,1]} as const];

// A bevel and a parcel seal read as one crate, even when neighbouring
// crates have the same paint. The check replaces the seal, not a box.
function skin(box:SpatialBox,face:typeof faces[number]):[Point[],string][] {
  const gain=face.axis===1 ? face.sign>0?1:.53 : face.axis===0?.83:.95;
  const paint=spatialTint(box.color,gain);
  if(box.checked) {
    const layers:[Point[],string][]=[
      [square(.5),'#9b6127'],[square(.482),'#fffde4'],[square(.412),spatialTint('#ffec5b',gain)],
    ];
    if(face.axis===2 && face.sign===1) layers.push([check,'#142f4c']);
    return layers;
  }
  return [
    [square(.5),spatialTint(paint,.5)],[square(.475),paint],[square(.427),spatialTint(paint,.76)],
    [square(.394),paint],[strap,spatialTint('#fff0bf',gain)],
  ];
}
function point(face:typeof faces[number],[x,y]:Point) {
  return new Vector3(...face.right).multiplyScalar(x).addScaledVector(new Vector3(...face.up),y)
    .setComponent(face.axis,face.sign*.5);
}

/** One lit package = one check, not three badges when peeking at a corner.
 * Cube symmetry lets us turn the paint by whole quarters without moving
 * a single boundary. Even looking down from behind leaves the tick upright. */
export function cargoCheckPose(pose:Quaternion) {
  const right=new Vector3(1,0,0).applyQuaternion(pose);
  const above=new Vector3(0,0,1).applyQuaternion(pose).y>=Math.SQRT1_2;
  const quarter=Math.PI/2;
  return new Quaternion().setFromEuler(new Euler(above?-quarter:0,
    Math.round(Math.atan2(-right.z,right.x)/quarter)*quarter,0,'YXZ'));
}

/** One opaque draw per crate. The stage caches these by paint/check state;
 * no new geometry, material or texture is allocated during a drag. */
export function cargoGeometry(box:SpatialBox) {
  const positions:number[]=[], colors:number[]=[];
  // Tessellate inlays, not stacked decals: no z-fighting at grazing
  // angles, even on a tablet with a low-precision depth buffer.
  const xy=([x,y]:Point)=>new Vector2(x,y);
  for(const face of faces) {
    const layers=skin(box,face);
    for(const [i,[shape,fill]] of layers.entries()) {
      const color=new Color(fill);
      const hole=layers[i+1]?.[0]??[];
      const verts=shape.concat(hole).map(p=>point(face,p));
      const tris=ShapeUtils.triangulateShape(shape.map(xy),hole.length?[hole.map(xy)]:[]);
      for(const tri of tris) for(const idx of tri) {
        positions.push(...verts[idx].toArray());
        colors.push(color.r,color.g,color.b);
      }
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  return geo;
}

// Subtract a convex projected face. Any outside fragments are disjoint;
// only the inside fragment needs to be split by the next edge.
function subtract(poly:Vector3[],mask:Vector3[]) {
  const outside:Vector3[][]=[];
  let inside=poly;
  for(let i=0;i<mask.length&&inside.length>=3;i++) {
    const a=mask[i],b=mask[(i+1)%mask.length];
    const cross=(p:Vector3)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
    const keep:Vector3[]=[],cut:Vector3[]=[];
    for(let j=0;j<inside.length;j++) {
      const p=inside[j],q=inside[(j+1)%inside.length];
      const u=cross(p),v=cross(q);
      if((u<0)!==(v<0)) {
        const r=p.clone().lerp(q,u/(u-v));
        keep.push(r);cut.push(r);
      }
      (v<0?cut:keep).push(q);
    }
    if(cut.length>=3 && Math.abs(ShapeUtils.area(cut.map(p=>new Vector2(p.x,p.y))))>1e-6) outside.push(cut);
    inside=keep;
  }
  return outside;
}

/** All cubes sit on the same non-overlapping lattice. Whenever a ray
 * crosses two of them, centre depth orders them correctly. Never put a
 * fully occluded face (or a checked box behind it) in the fallback DOM. */
export function cargoPolygons(boxes:readonly SpatialBox[],pose:Quaternion,house?:BlockHouse,progress=0) {
  const inv=pose.clone().invert(), aim=spatialAim('cargo',house,progress);
  const normal=new Vector3(0,0,1).applyQuaternion(pose);
  const checked=cargoCheckPose(pose);
  const painted=normal.clone().applyQuaternion(checked.clone().invert());
  const occupied:Vector3[][]=[];
  const load=boxes.flatMap((box,i)=>box.cargoLayer===undefined ? [] : [{
    box,i,center:new Vector3(...box.at).addScaledVector(new Vector3(0,1,0),box.cargoLayer*cargoLayerGap*progress)
      .sub(aim).applyQuaternion(inv),
  }]).sort((a,b)=>b.center.z-a.center.z);
  return load.flatMap(({box,i,center})=>{
    const visible:Vector3[][]=[];
    const direction=box.checked?painted:normal;
    const projectPose=box.checked?inv.clone().multiply(checked):inv;
    const result=faces.flatMap(face=>{
      if(face.sign*direction.getComponent(face.axis)<=1e-5) return [];
      const project=(xy:Point)=>point(face,xy).multiplyScalar(box.size[0]).applyQuaternion(projectPose).add(center);
      const layers=skin(box,face);
      const base=layers[0][0].map(project);
      let remaining=[base];
      for(const mask of occupied) {
        remaining=remaining.flatMap(piece=>subtract(piece,mask));
        if(!remaining.length) return [];
      }
      visible.push(base);
      return layers.map(([shape,fill],rank)=>({
        id:[i,face.axis,rank].join(':'),part:rank?'mark' as const:'block' as const,layer:box.cargoLayer,
        depth:center.z,fill,points:shape.map(xy=>{
          const p=project(xy);
          return p.x.toFixed(4)+','+(-p.y).toFixed(4);
        }).join(' '),
      }));
    });
    occupied.push(...visible);
    return result;
  });
}
