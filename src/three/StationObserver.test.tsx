import { renderToStaticMarkup } from 'react-dom/server';
import { Box3, Mesh, Ray, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createCameraQuestion, projectHouse, spatialPlanes } from '../learning/spatial';
import { spatialAim, spatialBoxes, spatialPose } from './SpatialScene';
import { SpatialSvg } from './SpatialStage3D';
import { stationFrame, stationLens, stationObserver } from './StationObserver';

describe('station photographer',()=>{
  it('keeps every photographed symbol readable from the initial oblique view',()=>{
    let combinations=0;
    for(const level of [1,2,3,4] as const) for(let i=0;i<6;i++) {
      for(const n of level===4?[0,1,2]:[level-1]) {
        const rolls=[(i+.3)/6,(n+.2)/3];
        const q=createCameraQuestion(level,()=>rolls.shift()??.2);
        const {house,plane}=q;
        expect(plane).toBe(spatialPlanes[n]);
        expect(q.id).toBe('camera:'+level+':'+i);
        expect(projectHouse(house,plane)).toEqual(q.choices[q.answer]);
        const {axis,rx,ry}=stationLens(house,plane);
        const shot=spatialPose(plane);
        const u=new Vector3(1,0,0).applyQuaternion(shot);
        const v=new Vector3(0,1,0).applyQuaternion(shot);
        const look=new Vector3(0,0,1).applyQuaternion(spatialPose('iso',plane,'camera',plane));
        const {width,height}=q.choices[q.answer];
        expect(Math.hypot(width/(2*rx),height/(2*ry))).toBeLessThan(1);
        const blocks=spatialBoxes(house,'camera','iso',false).filter(b=>b.mark).map(b=>({
          c:new Vector3(...b.at),box:new Box3().setFromCenterAndSize(new Vector3(...b.at),new Vector3(...b.size)),
        }));
        for(const item of blocks) {
          const blocked=(ray:Ray)=>blocks.some(b=>b!==item && ray.intersectsBox(b.box));
          if(blocked(new Ray(item.c,axis))) continue;
          for(const x of [-.255,0,.255]) for(const y of [-.255,0,.255]) {
            const mark=item.c.clone().addScaledVector(axis,.4744).addScaledVector(u,x).addScaledVector(v,y);
            expect(blocked(new Ray(mark,look))).toBe(false);
          }
        }
        combinations++;
      }
    }
    expect(combinations).toBe(36);
  });

  it.each(spatialPlanes)('fixes the %s lens in space and keeps the whole rig in frame during inspection',plane=>{
    const {house}=createCameraQuestion(4,()=>.2);
    const {lens,stop,roof,axis}=stationLens(house,plane);
    const model=stationObserver(house,plane);
    const pos=new Vector3(), aim=spatialAim('camera');
    let margin=Infinity, gap=Infinity;
    try {
      for(const [i,side] of spatialPlanes.entries()) {
        const first=spatialPose('iso',side,'camera',plane);
        const last=spatialPose('iso',spatialPlanes[(i+1)%3],'camera',plane);
        for(const t of [0,.25,.5,.75]) {
          const pose=first.clone().slerp(last,t);
          expect(pose.angleTo(spatialPose(plane))).toBeGreaterThan(.5);
          model.extend(1,pose);
          model.rig.updateMatrixWorld();
          expect(model.shaft.getWorldPosition(pos).distanceTo(lens)).toBeLessThan(1e-6);
          expect(model.shaft.localToWorld(pos.set(0,lens.distanceTo(stop),0)).distanceTo(stop)).toBeLessThan(1e-6);
          const frame=stationFrame(house,plane,pose,false);
          // Project both silhouettes onto the lens-to-block direction.
          const eye=new Vector3(0,0,1).applyQuaternion(pose), inv=pose.clone().invert();
          const along=axis.clone().addScaledVector(eye,-eye.dot(axis)).normalize();
          const edge=Math.abs(along.x)*(house.cols/2+.18)+Math.abs(along.z)*(house.rows/2+.18)
            +Math.max(along.y*roof,-.28*along.y);
          model.rig.traverse(m=>{
            if(!(m instanceof Mesh)) return;
            const vertices=m.geometry.getAttribute('position');
            for(let j=0;j<vertices.count;j++) {
              pos.fromBufferAttribute(vertices,j).applyMatrix4(m.matrixWorld);
              if(m===model.actor) gap=Math.min(gap,pos.dot(along)-edge);
              pos.sub(aim).applyQuaternion(inv);
              margin=Math.min(margin,frame.w/2-Math.abs(pos.x-frame.x),frame.h/2-Math.abs(-pos.y-frame.y),12-pos.z);
            }
          });
        }
      }
      expect(gap).toBeGreaterThan(.1);
      expect(margin).toBeGreaterThan(0);
    } finally { model.dispose(); }
  });

  it.each(spatialPlanes)('never reveals %s in SVG on inspection, then clears the actor for the exact photograph',plane=>{
    const {house}=createCameraQuestion(4,()=>.2);
    const other=spatialPlanes.find(p=>p!==plane)!;
    const render=(solved:boolean)=>renderToStaticMarkup(<SpatialSvg house={house} kind="camera"
      view={solved?other:plane} observerPlane={plane} inspectPlane={other} solved={solved} reduced/>);
    const before=render(false), after=render(true);
    expect(before).toContain('data-spatial-camera="iso"');
    expect(before).toContain('data-camera-observer="'+plane+'"');
    expect(before).toContain('data-camera-base="'+(plane==='top'?'drone':'mat')+'"');
    expect(before).toContain('data-camera-beam="on"');
    expect(before).not.toMatch(/<canvas|NaN|Infinity|data-answer/);
    expect(after).toContain('data-spatial-camera="'+plane+'"');
    expect(after).not.toMatch(/data-camera-observer|data-camera-base|data-camera-beam/);
  });
});
