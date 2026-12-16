import { Group, Mesh, Raycaster, Scene, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { BOARD_EVENTS } from '../../game/sugoroku-events';
import { buildStage } from '../stages';
import { disposeTree } from '../geometry';
import { oceanCamera, railPlane } from '../RailOceanCamera';
import { moon } from './Moon';
import { boardRail, inRailBore } from './RailMap';
import { placePlates, plateScale, rollFrame } from './RailPlates';
import { frameRail } from './RailView';
import { toyAnchors } from './RailEvents';

const up=new Vector3(0,1,0);
function checkSignal(root:Group|Scene) {
  const earth=root.getObjectByName('moon-earth')!,dish=root.getObjectByName('moon-dish')!;
  const target=earth.getWorldPosition(new Vector3()).sub(dish.getWorldPosition(new Vector3())).normalize();
  expect(up.clone().transformDirection(dish.matrixWorld).dot(target)).toBeCloseTo(1,6);
}

it('月面の両線と両画角：駅板・イベント・列車・相手の見通しと気密ドックの高さ',()=>{
  const rail=boardRail(moon,3),root=new Group(),roof=new Group(),tick=moon.scenery(root,roof);
  const ray=new Raycaster(),blocked:string[]=[];
  try {
    for(const branch of ['reward','thrill'] as const) {
      for(const wide of [false,true]){
        const {right,down}=railPlane(wide),eye=down.clone().cross(right);
        const plates=placePlates(rail,3,branch,wide);
        const signs=plates.slice(1,39).map(p=>p.sign);
        expect(signs).toHaveLength(38);
        for(let n=0;n<signs.length;n++) for(let j=0;j<n;j++) {
          const d=signs[n].clone().sub(signs[j]);
          if(Math.hypot(d.dot(right),d.dot(down))<=2.92) blocked.push('plate '+n+' '+j);
        }
        const markers=toyAnchors(plates,wide);
        expect(markers).toHaveLength(7);
        const centers=signs.map(q=>[q.dot(right),q.dot(down)]);
        for(const [i,{pos}] of BOARD_EVENTS.entries()) {
          const x=plates[pos].x+markers[i].dx, y=plates[pos].y+markers[i].dy;
          expect(Math.min(...centers.map(([a,b])=>Math.hypot(a-x,b-y)))).toBeGreaterThan(2.62);
          const road=plates.flatMap(p=>p.quarters);
          expect(Math.min(...road.map(p=>Math.hypot(x-p.x,Math.max(0,y-p.y,p.y-.92-y))))).toBeGreaterThan(2.1);
          centers.push([x,y]);
        }
        // Test the locked shot, including a six from the airlock and
        // overshoot to any one of the five post-goal stopping marks.
        const view=oceanCamera(),globe=root.getObjectByName('moon-earth')!;
        const [w,h]=wide?[620,310]:[376,533];
        for(let n=0;n<38;n++){
          const points=rollFrame(rail,plates,n,n+6,branch);
          markers.forEach(({center},i)=>{
            const pos=BOARD_EVENTS[i].pos;
            if(pos>=n&&pos<=n+6) points.push(center);
          });
          frameRail(view,points,w,h,wide,true,0,0,false);
          const camera=view.camera,scale=w/(camera.right-camera.left);
          const margin=(v:Vector3)=>{
            const p=v.clone().project(camera);
            return Math.min((1-Math.abs(p.x))*w*.5,(1-Math.abs(p.y))*h*.5);
          };
          for(let j=n;j<=n+6;j++) {
            if(margin(plates[j].sign)<12.2*scale*plateScale(scale,h)) blocked.push('crop '+j);
          }
          if(n>=32) expect(margin(globe.position)).toBeGreaterThan(globe.scale.x*scale);
        }
        for(let along=0;along<=43;along++) {
          const position=rail.point(along,branch);
          tick(.31*along,{position,along,branch,question:true,reduced:false,moving:false});
          root.updateMatrixWorld(true);
          roof.updateMatrixWorld(true);
          for(const target of [position,rail.enemy(along,branch)]) {
            ray.set(target.clone().addScaledVector(up,.89),eye);
            const hits=ray.intersectObject(root,true);
            if(!inRailBore(3,along)) hits.push(...ray.intersectObject(roof,true));
            if(hits.length) blocked.push(branch+' '+along+' '+hits[0].object.name);
          }
        }
      }
    }
    expect(blocked).toEqual([]);
    ray.set(moon.route.point(14.835),up);
    expect(ray.intersectObject(roof,true)[0].distance).toBeGreaterThan(3.4);
    expect(ray.intersectObject(root,true)).toHaveLength(0);
    checkSignal(root);
    let triangles=0;
    root.traverse(o=>{
      if(o instanceof Mesh){
        const pos=o.geometry.attributes.position;
        expect(pos.array.every(Number.isFinite)).toBe(true);
        triangles+=(o.geometry.index?.count??pos.count)/3;
      }
    });
    expect(triangles).toBeLessThan(34000);
  } finally { disposeTree(root);disposeTree(roof); }
},20000);

it('天文台と探査車庫の分岐：低重力ジャンプ、追尾する望遠鏡、動きの軽減',()=>{
  const rail=boardRail(moon,3),root=new Group(),tick=moon.scenery(root);
  const rover=root.getObjectByName('moon-rover')!,dome=root.getObjectByName('moon-dome')!;
  const pose=(time:number,reduced:boolean)=>{
    tick(time,{along:14,branch:'thrill',position:rail.point(14,'thrill'),question:false,reduced,moving:false});
    return [rover.position.y,dome.rotation.y];
  };
  try {
    const still=pose(0,false),jump=pose(1,false);
    expect(jump[0]-still[0]).toBeGreaterThan(1);
    expect(jump[1]).not.toBe(still[1]);
    expect(pose(4,true)).toEqual(still);
    expect(rail.point(14,'thrill').distanceTo(rover.position)).toBeLessThan(7);
    expect(rail.point(14,'reward').distanceTo(dome.position)).toBeLessThan(9);
    expect(rail.point(14,'reward').distanceTo(rail.point(14,'thrill'))).toBeGreaterThan(10);
  } finally { disposeTree(root); }
});

it('月面デッキ：反転を含む全画質で地球とパラボラが向き合い、着地面を共有',()=>{
  for(const quality of ['lite','movie','full'] as const) for(const reduced of [false,true]){
    const scene=new Scene(),stage=buildStage('moon',scene,quality,reduced);
    const get=(key:string)=>scene.getObjectByName('moon-'+key) as Mesh;
    const floor=get('landing-deck'),dispose=vi.spyOn(floor.geometry,'dispose');
    try {
      const p=new Vector3(0,0,4);
      stage.update(.61,.016,400,55,p);
      stage.wake(p);
      expect(stage.impact(p,1,'fall')).toBe('ぽふっ！');
      expect(p.toArray()).toEqual([0,0,4]);
      scene.updateMatrixWorld(true);
      checkSignal(scene);
      expect(get('radio-0').visible).toBe(!reduced);
      const hit=new Raycaster(new Vector3(0,3,-2),up.clone().negate()).intersectObject(floor)[0];
      expect(hit.point.y).toBeCloseTo(stage.floorY);
      get('tracking-base').geometry.computeBoundingBox();
      expect(get('tracking-base').geometry.boundingBox!.max.z).toBeLessThan(-24);
    } finally { disposeTree(scene);expect(dispose).toHaveBeenCalledTimes(1); }
  }
});
