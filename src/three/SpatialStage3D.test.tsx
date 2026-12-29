import { renderToStaticMarkup } from 'react-dom/server';
import { Box3, Ray, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createCameraQuestion, projectHouse, spatialPlanes, type BlockHouse } from '../learning/spatial';
import { makeCargoQuestion } from '../learning/spatialCargo';
import { makeTurntableQuestion, mirrorTurntable, rotateTurntable } from '../learning/spatialTurntable';
import {
  bridgeEdge, spatialAim, spatialBoxes, spatialCell, spatialColors, spatialExtent, spatialFaceFactors,
  cargoLayerGap, spatialCargoVisible, spatialMarkShape, spatialPose, spatialTint, spatialTrain, spatialTrainX,
  spatialTurntableYaw, spatialViewFor,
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
    expect(spatialTrain(house)).toHaveLength(17);
    expect(spatialTrainX(house,0)).toBeLessThan(-2);
    expect(spatialTrainX(house,.5)).toBe(0);
    expect(spatialTrainX(house,1)).toBeGreaterThan(2);
    const svg=renderToStaticMarkup(<SpatialSvg house={house} kind="bridge" solved reduced/>);
    expect(svg).toContain('data-spatial-train="arrived"');
    expect(svg).toContain('data-spatial-part="deck"');
    expect(svg).toContain('data-spatial-part="train"');
  });

  it('keeps every bridge face and color stamp above the wide riverbed in the oblique sample',()=>{
    for(const cols of [3,4,6]) for(const rows of [1,2]) {
      const sample:BlockHouse={cols,rows,stacks:Array.from({length:cols*rows},()=>['red','blue'])};
      const pose=spatialPose('iso',undefined,'bridge',undefined,true);
      const painted=spatialPolygons(spatialBoxes(sample,'bridge','iso',false),pose,'bridge');
      const upper=painted.filter(p=>p.part==='mark'||p.part==='block');
      const floor=painted.filter(p=>p.part==='riverbed');
      expect(floor.length).toBeGreaterThan(0);
      expect(upper.filter(p=>p.part==='mark').length).toBeGreaterThanOrEqual(cols*rows);
      expect(Math.max(...floor.map(p=>p.depth))).toBeLessThan(Math.min(...upper.map(p=>p.depth)));
    }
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

describe('v8.0 turntable and cargo spatial presentation',()=>{
  it('physically rotates trained cubes and color witnesses into the exact authored clockwise answer',()=>{
    const model=makeTurntableQuestion(4,8);
    const start=spatialBoxes(model.house,'turntable','iso',false);
    const pose=spatialPose('iso',undefined,'turntable');
    const geometry=(boxes:ReturnType<typeof spatialBoxes>,yaw:number)=>{
      const polys=spatialPolygons(boxes,pose,'turntable',{yaw});
      return polys.filter(p=>p.part==='block'||p.part==='mark').map(p=>
        p.part+':'+p.fill+':'+p.points.split(' ').sort().join(' ')).sort();
    };
    for(const quarter of [1,2,3] as const) {
      const rotated=rotateTurntable(model.house,quarter);
      expect(geometry(start,spatialTurntableYaw(quarter))).toEqual(
        geometry(spatialBoxes(rotated,'turntable','iso',false),0));
    }
    const actual=geometry(start,spatialTurntableYaw(model.quarters));
    const reflected=rotateTurntable(mirrorTurntable(model.house),model.quarters);
    expect(actual).not.toEqual(geometry(spatialBoxes(reflected,'turntable','iso',false),0));
    expect(start.find(b=>b.part==='front')?.rotor).toBeUndefined();
    const fixed=(yaw:number)=>spatialPolygons(start,pose,'turntable',{yaw}).filter(p=>p.part==='front');
    expect(fixed(0)).toEqual(fixed(spatialTurntableYaw(3,.48)));
    expect(spatialTurntableYaw(1)).toBe(-Math.PI/2);
  });

  it('renders the full opaque cargo while including only exposed front faces in the fallback',()=>{
    for(const level of [1,2,3,4] as const) for(let seed=0;seed<24;seed++) {
      const q=makeCargoQuestion(level,seed);
      const key=({cell,layer}:{cell:number;layer:number})=>cell+':'+layer;
      expect(spatialCargoVisible(q.house).map(key).sort()).toEqual(q.visible.map(key).sort());
      const front=spatialBoxes(q.house,'cargo','front',false);
      const released=spatialBoxes(q.house,'cargo','iso',true);
      expect(front.filter(b=>b.part==='block')).toHaveLength(q.choices[q.answer]);
      const visible=spatialPolygons(front,spatialPose('front'),'cargo',{house:q.house});
      expect(visible.filter(p=>p.part==='block')).toHaveLength(q.visible.length);
      expect(released.filter(b=>b.part==='block')).toHaveLength(q.choices[q.answer]);
      expect(spatialViewFor('cargo','iso',false)).toBe('front');
      expect(spatialViewFor('cargo','front',true)).toBe('iso');
    }
  });

  it('exposes every cube top in the final authored cargo layouts instead of hiding them behind another layer',()=>{
    const layouts=new Map<string,ReturnType<typeof makeCargoQuestion>>();
    for(const level of [1,2,3,4] as const) for(let seed=0;seed<75;seed++) {
      const q=makeCargoQuestion(level,seed);
      layouts.set(q.house.cols+':'+q.house.stacks.map(s=>s.length).join(''),q);
    }
    const toCamera=new Vector3(0,0,1).applyQuaternion(spatialPose('iso',undefined,'cargo'));
    const ray=new Ray(new Vector3(),toCamera), hit=new Vector3();
    for(const q of layouts.values()) {
      const shapes=spatialBoxes(q.house,'cargo','iso',true).filter(b=>b.part==='block').map(b=>{
        const [x,y,z]=b.at, centerY=y+(b.cargoLayer??0)*cargoLayerGap;
        return new Box3(
          new Vector3(x-b.size[0]/2,centerY-b.size[1]/2,z-b.size[2]/2),
          new Vector3(x+b.size[0]/2,centerY+b.size[1]/2,z+b.size[2]/2),
        );
      });
      for(const [i,cube] of shapes.entries()) {
        const center=cube.getCenter(new Vector3());
        for(const x of [-.42,-.21,0,.21,.42]) for(const z of [-.42,-.21,0,.21,.42]) {
          ray.origin.set(center.x+x,cube.max.y+.0001,center.z+z);
          expect(shapes.every((other,j)=>i===j || ray.intersectBox(other,hit)===null),q.id).toBe(true);
        }
      }
    }
  });

  it('draws real rotating round discs and recognizable wagon wheels below the proof cubes',()=>{
    const turn=makeTurntableQuestion(2,6);
    const rig=spatialBoxes(turn.house,'turntable','iso',false);
    expect(rig.some(b=>b.profile==='roundY' && b.rotor && b.size[0]>turn.house.cols*Math.SQRT2)).toBe(true);
    expect(rig.some(b=>b.part==='train' && b.rotor)).toBe(true);
    const cargo=makeCargoQuestion(4,3);
    const wagon=spatialBoxes(cargo.house,'cargo','front',false).filter(b=>b.part==='wagon'||b.part==='wheel');
    expect(wagon.some(b=>b.profile==='wheelZ')).toBe(true);
    expect(wagon.every(b=>b.at[1]+b.size[1]/2<0)).toBe(true);
    expect(renderToStaticMarkup(<SpatialSvg kind="cargo" house={cargo.house}/>)).toContain('data-spatial-part="wheel"');
  });

  it('separates whole cargo layers without altering the floor arrangement and sends stable reduced-motion markers',()=>{
    const q=makeCargoQuestion(4,3);
    const boxes=spatialBoxes(q.house,'cargo','iso',true);
    const fromTop=spatialPose('top');
    const flat=(cargoProgress:number)=>spatialPolygons(boxes,fromTop,'cargo',{house:q.house,cargoProgress})
      .filter(p=>p.part==='block');
    const start=flat(0), end=flat(1);
    expect(end.map(({id,points})=>({id,points})).sort((a,b)=>a.id.localeCompare(b.id))).toEqual(
      start.map(({id,points})=>({id,points})).sort((a,b)=>a.id.localeCompare(b.id)));
    for(const final of end) {
      const before=start.find(p=>p.id===final.id)!;
      expect(final.depth-before.depth).toBeCloseTo((final.layer??0)*cargoLayerGap - (spatialAim('cargo',q.house,1).y-spatialAim('cargo',q.house,0).y));
    }
    const unsolved=renderToStaticMarkup(<SpatialSvg kind="cargo" house={q.house} reduced/>);
    expect(unsolved).toContain('data-spatial-camera="front"');
    expect(unsolved).not.toContain('data-spatial-cubes');
    expect(unsolved).not.toContain('data-spatial-layer');
    expect(unsolved).toContain('data-spatial-cargo="waiting"');
    const solved=renderToStaticMarkup(<SpatialSvg kind="cargo" house={q.house} reduced solved/>);
    expect(solved).toContain('data-spatial-camera="iso"');
    expect(solved).toContain('data-spatial-cargo="separated"');
    expect(solved).toContain(`data-spatial-cubes="${q.choices[q.answer]}"`);
    const turn=makeTurntableQuestion(4,13);
    const svg=renderToStaticMarkup(<SpatialSvg kind="turntable" house={turn.house} quarters={3} solved reduced/>);
    expect(svg).toContain('data-spatial-turntable="settled"');
    expect(svg).toContain('data-spatial-turntable-angle="270"');
    expect(svg).toContain('data-spatial-part="front"');
  });

  it('keeps turntable round discs strictly behind grid tiles and all blocks/marks at every rotation angle',()=>{
    const pose=spatialPose('iso',undefined,'turntable');
    for(const level of [1,2,3,4] as const) for(let seed=0;seed<12;seed++) {
      const q=makeTurntableQuestion(level,seed);
      const boxes=spatialBoxes(q.house,'turntable','iso',false);
      for(const quarters of [0,1,2,3] as const) {
        const rotated=rotateTurntable(q.house,quarters);
        const polys=spatialPolygons(spatialBoxes(rotated,'turntable','iso',false),pose,'turntable',{yaw:0});
        const discs=polys.filter(p=>p.part==='deck' && p.id.includes(':tube:'));
        const tiles=polys.filter(p=>p.part==='deck' && !p.id.includes(':tube:'));
        const blocks=polys.filter(p=>p.part==='block' || p.part==='mark');
        const maxDisc=Math.max(...discs.map(p=>p.depth));
        const maxTile=Math.max(...tiles.map(p=>p.depth));
        const minTile=Math.min(...tiles.map(p=>p.depth));
        const minBlock=Math.min(...blocks.map(p=>p.depth));
        expect(maxDisc,`${q.id}@${quarters*90} discs<tiles`).toBeLessThan(minTile);
        expect(maxTile,`${q.id}@${quarters*90} tiles<blocks`).toBeLessThan(minBlock);
        // Also verify when rotated via yaw directly
        const yawed=spatialPolygons(boxes,pose,'turntable',{yaw:spatialTurntableYaw((quarters||1) as 1|2|3,quarters?1:0)});
        const yMaxDisc=Math.max(...yawed.filter(p=>p.part==='deck' && p.id.includes(':tube:')).map(p=>p.depth));
        const yMinTile=Math.min(...yawed.filter(p=>p.part==='deck' && !p.id.includes(':tube:')).map(p=>p.depth));
        const yMaxTile=Math.max(...yawed.filter(p=>p.part==='deck' && !p.id.includes(':tube:')).map(p=>p.depth));
        const yMinBlock=Math.min(...yawed.filter(p=>p.part==='block' || p.part==='mark').map(p=>p.depth));
        expect(yMaxDisc).toBeLessThan(yMinTile);
        expect(yMaxTile).toBeLessThan(yMinBlock);
      }
    }
  });
});
