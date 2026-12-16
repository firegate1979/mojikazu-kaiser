import { Box3, Euler, MathUtils, Quaternion, Ray, Vector3 } from 'three';
import type { BlockHouse } from '../learning/spatial';
import { spatialAim, spatialBoxes, spatialExtent } from './SpatialScene';

/** The child orbits the actual load, not the answer/reveal camera. Degrees:
 * yaw +90 visits the right side, pitch +90 looks straight down. */
export type CargoPose = Readonly<{yaw:number;pitch:number;marked:readonly string[]}>;
export function cargoRotation({yaw,pitch}:CargoPose) {
  return new Quaternion().setFromEuler(new Euler(-MathUtils.degToRad(pitch),MathUtils.degToRad(yaw),0,'YXZ'));
}

export function cargoScale(house:BlockHouse,pose:CargoPose,width:number,height:number) {
  const [w,h]=spatialExtent(house,'cargo',cargoRotation(pose));
  return Math.min(width/w,height/h);
}

function inspection(house:BlockHouse,pose:CargoPose) {
  const aim=spatialAim('cargo',house), rotation=cargoRotation(pose);
  const inverse=rotation.clone().invert();
  const ray=new Ray(new Vector3(),new Vector3(0,0,-1).applyQuaternion(rotation));
  const hit=new Vector3();
  // The chassis is below y=0 and the viewpoint never below the floor.
  // These opaque AABBs are the exact same cubes as WebGL and SVG.
  const load=spatialBoxes(house,'cargo','front',false).flatMap(box=>{
    if(!box.cargoId) return [];
    const center=new Vector3(...box.at);
    const bounds=new Box3().setFromCenterAndSize(center,new Vector3(...box.size));
    const point=center.sub(aim).applyQuaternion(inverse);
    return [{id:box.cargoId,bounds,x:point.x,y:-point.y}];
  });
  function first(x:number,y:number) {
    ray.origin.set(x,-y,12).applyQuaternion(rotation).add(aim);
    let nearest=Infinity, id:string|undefined;
    for(const cube of load) {
      if(!ray.intersectBox(cube.bounds,hit)) continue;
      const d=hit.distanceToSquared(ray.origin);
      if(d<nearest) {nearest=d; id=cube.id;}
    }
    return id;
  }
  return {load,first};
}

/** Only centres with an unobstructed tap, in reading order, for keyboard
 * and switch users. The same box can have a different position after orbit. */
export function cargoTargets(house:BlockHouse,pose:CargoPose) {
  const {load,first}=inspection(house,pose);
  return load.filter(({x,y,id})=>first(x,y)===id)
    .map(({id,x,y})=>({id,x,y})).sort((a,b)=>Math.abs(a.y-b.y)<1e-6?a.x-b.x:a.y-b.y);
}

export function cargoHit(house:BlockHouse,pose:CargoPose,element:HTMLElement,clientX:number,clientY:number) {
  // Never use the shared canvas rect: its other viewport includes the duel.
  const art=element.querySelector('.spatial-presentation-fallback,.spatial-presentation-canvas')??element;
  const rect=art.getBoundingClientRect();
  const scale=cargoScale(house,pose,rect.width,rect.height);
  const x=clientX-rect.left,y=clientY-rect.top;
  if(!(scale>0 && x>=0 && x<rect.width && y>=0 && y<rect.height)) return;
  return inspection(house,pose).first((x-rect.width/2)/scale,(y-rect.height/2)/scale);
}
