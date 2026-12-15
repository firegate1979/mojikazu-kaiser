import { renderToStaticMarkup } from 'react-dom/server';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createCameraQuestion, projectHouse, spatialPlanes, type BlockHouse } from '../learning/spatial';
import {
  bridgeEdge, spatialAim, spatialBoxes, spatialCell, spatialColors, spatialExtent, spatialFaceFactors,
  spatialMarkShape, spatialPose, spatialTint, spatialTrain, spatialTrainX,
} from './SpatialScene';
import { SpatialSvg, spatialPolygons } from './SpatialStage3D';

const house:BlockHouse={cols:3,rows:2,stacks:[['red'],['yellow','blue'],[],['green','blue'],['green'],['red']]};

describe('spatial presentation contract',()=>{
  it('keeps the floor, front and side axes aligned with the learning model',()=>{
    expect(spatialCell(house,0)).toEqual([-1,.5]);
    expect(spatialCell(house,5)).toEqual([1,-.5]);
    const up=new Vector3(0,1,0);
    const fromTop=spatialPose('top'), fromFront=spatialPose('front'), fromRight=spatialPose('right');
    const screenX=new Vector3(1,0,0);
    expect(screenX.clone().applyQuaternion(fromTop).distanceTo(screenX)).toBeLessThan(1e-8);
    expect(up.clone().applyQuaternion(fromFront).distanceTo(up)).toBeLessThan(1e-8);
    expect(screenX.clone().applyQuaternion(fromRight).distanceTo(new Vector3(0,0,-1))).toBeLessThan(1e-8);
    for(const plane of spatialPlanes) {
      const angle=spatialPose('iso',plane).angleTo(spatialPose(plane));
      expect(angle).toBeGreaterThan(Math.PI/8); // inspecting is not showing the answer card
      expect(angle).toBeLessThan(Math.PI/2);
    }
  });

  it('draws the same nearest occupied faces as the scoring projection in all three real orthographic views',()=>{
    const samples=[house];
    for(let i=0;i<8;i++) {
      let state=i+13;
      const rng=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/2**32);
      samples.push(createCameraQuestion(4,rng).house);
    }
    for(const h of samples) for(const plane of spatialPlanes) {
      const expected=projectHouse(h,plane);
      const pose=spatialPose(plane);
      const polys=spatialPolygons(spatialBoxes(h,'camera',plane,true),pose,'camera')
        .filter(p=>p.part==='block').map(p=>{
          const data=p.points.split(' ').map(x=>x.split(',').map(Number));
          return {...p,x0:Math.min(...data.map(x=>x[0])),x1:Math.max(...data.map(x=>x[0])),
            y0:Math.min(...data.map(x=>x[1])),y1:Math.max(...data.map(x=>x[1]))};
        });
      const shade=spatialFaceFactors[plane==='top' ? 2 : plane==='front' ? 4 : 0];
      for(const [i,value] of expected.cells.entries()) {
        const col=i%expected.width, row=Math.floor(i/expected.width);
        const x=col-(expected.width-1)/2;
        const y=plane==='top' ? row-(expected.height-1)/2 : spatialAim('camera').y-(expected.height-row-.5);
        const visible=polys.slice().reverse().find(p=>x>p.x0&&x<p.x1&&y>p.y0&&y<p.y1);
        expect(visible?.fill??null).toBe(value ? spatialTint(spatialColors[value],shade) : null);
      }
    }
  });

  it('uses an equally readable embossed shape on each painted or GPU cube face',()=>{
    const painted=spatialPolygons(spatialBoxes(house,'camera','top',false),spatialPose('top'),'camera');
    const marks=painted.filter(p=>p.part==='mark');
    expect(marks).toHaveLength(house.stacks.flat().length);
    expect(new Set(marks.map(m=>m.points.split(' ').length))).toEqual(new Set([3,4,16]));
    expect(spatialMarkShape.blue).not.toEqual(spatialMarkShape.green);
    const svg=renderToStaticMarkup(<SpatialSvg house={house} view="top" label="うえの しゃしん"/>);
    expect(svg).toContain('aria-label="うえの しゃしん"');
    expect(svg).toContain('data-spatial-part="mark"');
    expect(svg).not.toContain('<canvas');
  });

  it('builds the missing bridge span only at completion and moves a full model across it',()=>{
    const pre=spatialBoxes(house,'bridge','iso',false);
    const done=spatialBoxes(house,'bridge','iso',true);
    expect(pre.filter(b=>b.part==='deck' && b.size[0]>bridgeEdge(house))).toHaveLength(0);
    expect(done.filter(b=>b.part==='deck' && b.size[0]>bridgeEdge(house)).length).toBeGreaterThan(2);
    expect(spatialTrain(house)).toHaveLength(14);
    expect(spatialTrainX(house,0)).toBeLessThan(-2);
    expect(spatialTrainX(house,.5)).toBe(0);
    expect(spatialTrainX(house,1)).toBeGreaterThan(2);
    const svg=renderToStaticMarkup(<SpatialSvg house={house} kind="bridge" solved reduced/>);
    expect(svg).toContain('data-spatial-train="arrived"');
    expect(svg).toContain('data-spatial-part="deck"');
    expect(svg).toContain('data-spatial-part="train"');
  });

  it('does not zoom or crop differently just because the build now has more pieces',()=>{
    const empty:BlockHouse={...house,stacks:house.stacks.map(()=>[])};
    const pose=spatialPose('iso');
    expect(spatialExtent(house,'bridge',pose)).toEqual(spatialExtent(empty,'bridge',pose));
    const [w,h]=spatialExtent(house,'bridge',pose);
    expect(w).toBeGreaterThan(5);
    expect(h).toBeGreaterThan(3);
  });
});
