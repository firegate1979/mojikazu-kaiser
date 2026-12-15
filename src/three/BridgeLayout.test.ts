import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { createBridgeQuestion, editBridge, readBridgeProgress } from '../learning/spatial';
import { bridgeFrame, bridgeLayout } from './BridgeLayout';
import { spatialAim, spatialBoxes, spatialExtent, spatialPose, spatialTrain, spatialTrainX } from './SpatialScene';
import { spatialPolygons } from './SpatialStage3D';

it('transfers a loose block in one reversible edit and rejects impossible moves without lifting it',()=>{
  const q=createBridgeQuestion(4,()=>0);
  const from=q.initial.stacks.findIndex(a=>!a.length);
  const to=q.initial.stacks.findIndex(a=>a.length===1);
  const added=editBridge(q,q.initial,from,{type:'place',color:q.palette[0]});
  const moved=editBridge(q,added,to,{type:'move',from});
  expect(moved.stacks[from]).toEqual([]);
  expect(moved.stacks[to]).toEqual([...q.initial.stacks[to],q.palette[0]]);
  expect(readBridgeProgress(q,moved)).toEqual(moved);
  expect(editBridge(q,moved,from,{type:'move',from:to})).toEqual(added);
  const two=editBridge(q,moved,from,{type:'place',color:q.palette[0]});
  expect(editBridge(q,two,to,{type:'move',from})).toBe(two);
  expect(editBridge(q,added,from,{type:'move',from})).toBe(added);
  expect(editBridge(q,q.initial,from,{type:'move',from:to})).toBe(q.initial);
  for(const bad of [-1,1.5,NaN,Infinity,99]) {
    expect(editBridge(q,added,bad,{type:'move',from})).toBe(added);
    expect(editBridge(q,added,to,{type:'move',from:bad})).toBe(added);
  }
});

it('projects each complete and incomplete bridge onto exactly its tap regions without changing zoom',()=>{
  const inverse=spatialPose('iso',undefined,'bridge').invert(), origin=spatialAim('bridge');
  for(const level of [1,2,3,4] as const) {
    const avoid=new Set<string>();
    for(let n=0;n<6;n++) {
      const q=createBridgeQuestion(level,()=>0,avoid);
      avoid.add(q.id);
      const frame=bridgeFrame(q.initial);
      expect(bridgeFrame(q.target)).toEqual(frame);
      const {width,height,slotWidth,slotHeight,slotCenter}=frame;
      const pose=inverse.clone().invert();
      expect(spatialExtent(q.target,'bridge',pose)).toEqual([width,height]);
      // Probe the tallest possible construction in *every* cell, including
      // decoy columns. No ray through a rear-row mark may hit a front brick.
      const h={...q.initial,stacks:q.initial.stacks.map(()=>Array(q.maxHeight).fill('blue'))};
      const boxes=spatialBoxes(h,'bridge','iso',false);
      const blocks=boxes.filter(box=>box.part==='block');
      const positions=spatialPolygons(boxes,pose,'bridge');
      const marks=positions.filter(p=>p.part==='mark');
      expect(marks).toHaveLength(h.stacks.flat().length);
      expect(Math.max(...positions.map((p,i)=>p.part==='river'?i:-1))).toBeLessThan(positions.findIndex(p=>p.part==='mark'));
      for(const [index,block] of blocks.entries()) {
        const i=Math.floor(index/q.maxHeight);
        const x=(i%h.cols-(h.cols-1)/2)*slotWidth*width/h.cols;
        const y=((h.rows-1)/2-Math.floor(i/h.cols))*slotHeight*height/h.rows+(slotCenter-.5)*height;
        for(const side of [-1,1]) for(const up of [-1,1]) for(const near of [-1,1]) {
          const point=new Vector3(...block.at).add(new Vector3(side*block.size[0]/2,up*block.size[1]/2,near*block.size[2]/2));
          point.sub(origin).applyQuaternion(inverse);
          expect(Math.abs(point.x-x)).toBeLessThan(bridgeLayout.dx/2);
          expect(Math.abs(-point.y-y)).toBeLessThan(slotHeight*height/h.rows/2);
        }
      }
      for(const t of [0,.5,1]) for(const car of spatialTrain(h)) {
        expect(Math.abs(car.at[0]+spatialTrainX(h,t))+car.size[0]/2).toBeLessThan(width/2);
      }
    }
    expect(avoid.size).toBe(6);
  }
});
