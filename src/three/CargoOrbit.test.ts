import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createCargoQuestion } from '../learning/spatialCargo';
import type { BlockHouse } from '../learning/spatial';
import { cargoHit, cargoRotation, cargoScale, cargoTargets, type CargoPose } from './CargoOrbit';
import { cargoGeometry, cargoPolygons } from './CargoPaint';
import { spatialBoxes } from './SpatialScene';

const directions=[[0,0],[90,0],[180,0],[270,0],[0,90]];
const screen={
  querySelector:()=>null,
  getBoundingClientRect:()=>({left:30,top:160,width:316,height:216}),
} as unknown as HTMLElement;

// Independent near-to-far scan on the author's lattice.
function expected(h:BlockHouse,{yaw,pitch}:CargoPose) {
  const byRay=new Map<string,string>();
  const {rows,cols,stacks}=h;
  for(let r=0;r<rows;r++) for(let c=0;c<cols;c++) {
    const cell=(yaw===180?rows-r-1:r)*cols+(yaw===90?cols-c-1:c);
    for(let k=0;k<stacks[cell].length;k++) {
      const key=(yaw%180?r:c)+':'+k;
      if(pitch) byRay.set(String(cell),cell+':'+k);
      else if(!byRay.has(key)) byRay.set(key,cell+':'+k);
    }
  }
  return new Set(byRay.values());
}

it('covers all authored cargo and both mirrors with real, frontmost tap targets in five views',()=>{
  let count=0, total=0;
  for(const level of [1,2,3,4] as const) {
    const n=level===4?7:6;
    for(let template=0;template<n;template++) for(const mirror of [.1,.9]) {
      const stream=[(template+.5)/n,mirror];
      const q=createCargoQuestion(level,()=>stream.shift()??.25);
      expect(q.id).toBe('cargo:'+level+':'+template);
      const seen=new Set<string>();
      const boxes=spatialBoxes(q.house,'cargo','front',false);
      for(const [yaw,pitch] of directions) {
        const pose={yaw,pitch,marked:[]};
        const targets=cargoTargets(q.house,pose);
        const svg=cargoPolygons(boxes,cargoRotation(pose),q.house);
        expect(new Set(targets.map(t=>t.id))).toEqual(expected(q.house,pose));
        expect(svg.filter(p=>p.part==='block')).toHaveLength(targets.length);
        const scale=cargoScale(q.house,pose,316,216);
        for(const {id,x,y} of targets) {
          expect(cargoHit(q.house,pose,screen,188+x*scale,268+y*scale)).toBe(id);
          seen.add(id);
        }
      }
      expect(seen.size).toBe(q.choices[q.answer]);
      total+=seen.size; count++;
    }
  }
  expect([count,total]).toEqual([50,272]);
});

it('keeps a marked support invisible until it is uncovered and never targets the header or the wagon',()=>{
  const h:BlockHouse={cols:1,rows:2,stacks:[['blue'],['yellow','red']]};
  const front={yaw:0,pitch:0,marked:[]};
  const svg=(yaw:number,marks:string[])=>cargoPolygons(spatialBoxes(h,'cargo','front',false,undefined,marks),
    cargoRotation({...front,yaw}),h);
  expect(svg(0,['1:0'])).toEqual(svg(0,[]));
  expect(svg(180,['1:0'])).not.toEqual(svg(180,[]));
  expect(cargoHit(h,front,screen,188,89)).toBeUndefined();
  expect(cargoHit(h,front,screen,188,268+cargoScale(h,front,316,216)*.9)).toBeUndefined();
  expect(cargoHit(h,front,screen,32,268)).toBeUndefined();
});

it('tessellates both crate skins as six opaque outward-facing panels with no overlapping decals',()=>{
  const h:BlockHouse={cols:1,rows:1,stacks:[['red']]};
  for(const marks of [[],['0:0']]) {
    const cube=spatialBoxes(h,'cargo','front',false,undefined,marks).find(b=>b.cargoId)!;
    const geometry=cargoGeometry(cube), v=geometry.getAttribute('position');
    const point=(i:number)=>new Vector3().fromBufferAttribute(v,i);
    let area=0;
    for(let i=0;i<v.count;i+=3) {
      const p=point(i),normal=point(i+1).sub(p).cross(point(i+2).sub(p));
      expect(normal.dot(p)).toBeGreaterThan(0);
      area+=normal.length()/2;
    }
    expect(area).toBeCloseTo(6,5);
    geometry.dispose();
  }
});

it('keeps one upright check on a marked package, even when looking down from behind',()=>{
  const h:BlockHouse={cols:1,rows:1,stacks:[['green']]};
  const boxes=spatialBoxes(h,'cargo','front',false,undefined,['0:0']);
  for(const [yaw,pitch] of [...directions,[90,90],[180,90],[270,90],[35,30]]) {
    const pose=cargoRotation({yaw,pitch,marked:['0:0']});
    const ink=cargoPolygons(boxes,pose,h).filter(p=>p.fill==='#142f4c');
    expect(ink).toHaveLength(1);
    const pts=ink[0].points.split(' ').map(pair=>pair.split(',').map(Number));
    expect(pts[3][1]).toBeLessThan(pts[0][1]);
    expect(pts[3][0]).toBeGreaterThan(pts[0][0]);
  }
});
