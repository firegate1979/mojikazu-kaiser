import { describe, expect, it } from 'vitest';
import {
  type BlockColor, type BlockHouse, bridgeHint, bridgeMatches, cameraMatches,
  createBridgeQuestion, createCameraQuestion, editBridge, isSpatial, projectHouse, projectionKey,
  readBridgeProgress, sameProjection, spatialPlanes,
} from './spatial';

const levels=[1,2,3,4] as const;
const random=(seed:number)=>{
  let value=seed>>>0;
  return ()=>((value=(Math.imul(value,1664525)+1013904223)>>>0)/0x100000000);
};
const B:BlockColor='blue', G:BlockColor='green', R:BlockColor='red', Y:BlockColor='yellow';

describe('spatial photographs',()=>{
  it('uses fixed top/front/right orientation and correctly occludes nearer blocks per layer',()=>{
    // Front rail: red, blue; rear: taller green/yellow, green.
    const house:BlockHouse={cols:2,rows:2,stacks:[[R],[B],[G,Y],[G]]};
    expect(projectHouse(house,'top')).toEqual({plane:'top',width:2,height:2,cells:[Y,G,R,B]});
    expect(projectHouse(house,'front')).toEqual({plane:'front',width:2,height:2,cells:[Y,null,R,B]});
    expect(projectHouse(house,'right')).toEqual({plane:'right',width:2,height:2,cells:[null,Y,B,G]});
    const sparse:BlockHouse={cols:2,rows:2,stacks:[[],[B],[G],[]]};
    expect(projectHouse(sparse,'front').cells).toEqual([G,B]);
    expect(projectHouse(sparse,'right').cells).toEqual([B,G]);
  });

  it('compares ordered colors, emptiness, dimensions and plane, not a count or silhouette',()=>{
    const p=projectHouse({cols:2,rows:1,stacks:[[B],[R]]},'top');
    expect(sameProjection(p,{...p,cells:[B,R]})).toBe(true);
    expect(sameProjection(p,{...p,cells:[R,B]})).toBe(false);
    expect(sameProjection(p,{...p,cells:[B,null]})).toBe(false);
    expect(sameProjection(p,{...p,width:1,height:2})).toBe(false);
    expect(sameProjection(p,{...p,plane:'front'})).toBe(false);
  });

  it('checks every structural template and plane with fixed RNG paths',()=>{
    for(const level of levels) {
      const ids=new Set<string>();
      for(let index=0;index<6;index++) {
        const planes=level===4 ? spatialPlanes : [spatialPlanes[level-1]];
        for(let p=0;p<planes.length;p++) {
          let calls=0;
          const rng=()=>calls++===0 ? (index+.5)/6 : (p+.5)/3;
          const question=createCameraQuestion(level,rng);
          ids.add(question.id);
          expect(question.plane).toBe(planes[p]);
          expect(question.planes).toEqual(level===4?spatialPlanes:[planes[p]]);
          expect(question.choices).toHaveLength(level<=2?2:3);
          expect(question.choices.map((_,i)=>cameraMatches(question,i)).filter(Boolean)).toHaveLength(1);
          expect(cameraMatches(question,question.answer)).toBe(true);
          if(level===2) {
            const truth=question.choices[question.answer];
            const decoy=question.choices[1-question.answer];
            expect(truth.height).toBe(2);
            expect(decoy.cells.map(c=>c!==null)).not.toEqual(truth.cells.map(c=>c!==null));
          }
          for(const bad of [-1,question.choices.length,1.5,NaN]) expect(cameraMatches(question,bad)).toBe(false);
          expect(new Set(question.choices.map(projectionKey)).size).toBe(question.choices.length);
          // One cannot solve these by counting colors or non-empty positions.
          const canonical=projectHouse(question.house,question.plane);
          const bag=(cells:typeof canonical.cells)=>[...cells].map(c=>c??'.').sort();
          expect(question.choices.every(projection=>projection.plane===question.plane &&
            projection.width===canonical.width && projection.height===canonical.height &&
            JSON.stringify(bag(projection.cells))===JSON.stringify(bag(canonical.cells)))).toBe(true);
        }
      }
      expect(ids.size).toBe(6);
    }
  });

  it('orders photos deterministically and revisits neither a recent template nor a mere recolor',()=>{
    for(const level of levels) {
      const recent=new Set<string>();
      for(let i=0;i<6;i++) {
        const q=createCameraQuestion(level,random(i),recent);
        expect(createCameraQuestion(level,random(i),recent)).toEqual(q);
        expect(isSpatial(q)).toBe(true);
        expect(recent.has(q.id)).toBe(false);
        recent.add(q.id);
      }
      const answers=new Set<number>();
      for(let seed=0;seed<128;seed++) {
        const q=createCameraQuestion(level,random(seed),recent);
        answers.add(q.answer);
        expect(cameraMatches(q,q.answer)).toBe(true);
      }
      expect(answers.size).toBe(level<=2?2:3);
    }
  });
});

describe('spatial bridges',()=>{
  it('starts every template incomplete, with legal fixed cubes and reachable correctly colored builds',()=>{
    for(const level of levels) {
      const used=new Set<string>();
      for(let i=0;i<6;i++) {
        const rng=()=>.37;
        const q=createBridgeQuestion(level,rng,used);
        expect(createBridgeQuestion(level,rng,used)).toEqual(q);
        expect(used.has(q.id)).toBe(false);
        used.add(q.id);
        expect(q.initial.cols).toBe(q.target.cols);
        expect(q.initial.rows).toBe(q.target.rows);
        expect(q.initial.stacks.length).toBe(q.target.cols*q.target.rows);
        expect(bridgeMatches(q,q.initial)).toBe(false);
        expect(q.maxHeight).toBe(level<=2?1:2);
        expect(q.initial.rows).toBe(level===2 || level===4 ? 2 : 1);
        if(level===1) {
          const missing=q.target.stacks.reduce((sum,s,c)=>sum+s.length-q.initial.stacks[c].length,0);
          expect(missing).toBeGreaterThanOrEqual(1);
          expect(missing).toBeLessThanOrEqual(2);
        }
        if(level>=3) expect(q.target.stacks.some(s=>s.length===2)).toBe(true);
        let stage=q.initial, moves=0;
        while (moves++<10) {
          const hint=bridgeHint(q,stage);
          if(!hint) break;
          const {cell,edit}=hint;
          expect(edit.type).toBe('place');
          const restored=readBridgeProgress(q,JSON.parse(JSON.stringify(stage)))!;
          expect(restored).toEqual(stage);
          const advanced=editBridge(q,restored,cell,edit);
          expect(advanced).not.toBe(restored);
          stage=advanced;
        }
        expect(stage).toEqual(q.target);
        expect(bridgeMatches(q,stage)).toBe(true);
        expect(bridgeHint(q,stage)).toBeUndefined();
      }
      expect(used.size).toBe(6);
    }
  });

  it('enforces floor support, caps, palette and fixed base while allowing reversal of mistakes',()=>{
    const q=createBridgeQuestion(3,()=>0);
    const first=bridgeHint(q,q.initial)!;
    expect(first.edit.type).toBe('place');
    const height=q.initial.stacks[first.cell].length;
    expect(height).toBe(1);
    const fixed=q.initial.stacks.findIndex(s=>s.length>0);
    expect(editBridge(q,q.initial,fixed,{type:'remove'})).toBe(q.initial);
    expect(editBridge(q,q.initial,-1,first.edit)).toBe(q.initial);
    expect(editBridge(q,q.initial,1.1,first.edit)).toBe(q.initial);
    const excluded=([R,B,G,Y] as const).find(c=>!q.palette.includes(c))!;
    expect(editBridge(q,q.initial,first.cell,{type:'place',color:excluded})).toBe(q.initial);
    const added=editBridge(q,q.initial,first.cell,first.edit);
    expect(added.stacks[first.cell].length).toBe(height+1);
    expect(editBridge(q,added,first.cell,first.edit)).toBe(added);
    expect(editBridge(q,added,first.cell,{type:'remove'})).toEqual(q.initial);
    expect(q.initial.stacks[first.cell].length).toBe(height);

    const extra=q.target.stacks.findIndex(s=>s.length<q.maxHeight);
    const wrong=editBridge(q,q.target,extra,{type:'place',color:q.palette[0]});
    expect(bridgeMatches(q,wrong)).toBe(false);
    const hint=bridgeHint(q,wrong);
    expect(hint).toEqual({cell:extra,edit:{type:'remove'}});
    expect(editBridge(q,wrong,extra,{type:'remove'})).toEqual(q.target);
  });

  it('rejects corrupted resumed shapes with wrong size, unknown colors, missing bases, over-height and gaps',()=>{
    const q=createBridgeQuestion(4,()=>0);
    const changed=(cell:number,stack:unknown)=>
      ({...q.initial,stacks:q.initial.stacks.map((s,i)=>i===cell?stack:s)});
    const fixed=q.initial.stacks.findIndex(s=>s.length>0);
    const c=q.initial.stacks[fixed][0];
    const other=c===R?B:R;
    const gap=Array<BlockColor>(2);
    gap[1]=c;
    for(const invalid of [null,43,{}, {...q.initial,cols:6}, {...q.initial,stacks:[]},
      changed(fixed,[]),changed(fixed,[other]),changed(fixed,[c,'pink']),
      changed(fixed,[c,c,c]),changed(fixed,gap)]) {
      expect(readBridgeProgress(q,invalid)).toBeUndefined();
    }
    expect(readBridgeProgress(q,q.initial)).toEqual(q.initial);
    expect(readBridgeProgress(q,q.target)).toEqual(q.target);
  });
});
