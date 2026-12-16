import { Box3, Group, Mesh, Raycaster, Scene, Vector3 } from 'three';
import { expect, test, vi } from 'vitest';
import { BOARD_EVENTS } from '../../game/sugoroku-events';
import { disposeTree } from '../geometry';
import { railPlane } from '../RailOceanCamera';
import { buildStage } from '../stages';
import { toyAnchors } from './RailEvents';
import { boardRail, inRailBore } from './RailMap';
import { placePlates } from './RailPlates';
import { skyrail } from './Skyrail';

const rail=boardRail(skyrail,3);
const frame=(along:number,reduced=false)=>({
  along,reduced,position:rail.point(along),branch:null,moving:!reduced,question:false,
});
const up=new Vector3(0,1,0);

test('飛行船は行きも帰りもトラスの下を通る。発射は時計でなく終盤の列車に同期し、動き軽減なら静止',()=>{
  const world=new Group(),roof=new Group();
  world.add(roof);
  const get=(id:string)=>world.getObjectByName('skyrail-'+id)!;
  const tick=skyrail.scenery(world,roof);
  const ship=get('airship'),lift=get('rocket'),spinner=get('turbine'),mist=get('spray') as Mesh;
  const disposed=vi.spyOn(mist.geometry,'dispose');
  try {
    const cast=new Raycaster(),aabb=new Box3(),start=ship.position.clone();
    const base=lift.position.y,angle=spinner.rotation.z;
    let z=start.z,crossings=0;
    for(let i=1;i<=96;i++) {
      tick(i*.25,frame(0));
      if((z-18)*(ship.position.z-18)<0){
        world.updateMatrixWorld(true);
        aabb.setFromObject(ship,true);
        cast.set(ship.position,up);
        const deck=cast.intersectObject(get('truss'))[0];
        expect(deck.point.y-aabb.max.y).toBeGreaterThan(1);
        crossings++;
      }
      z=ship.position.z;
    }
    expect(crossings).toBe(2);
    expect(spinner.rotation.z).not.toBe(angle);
    expect(lift.position.y).toBe(base);
    tick(24,frame(35));
    const halfway=lift.position.y;
    expect(halfway).toBeGreaterThan(base);
    expect(get('liftoff').visible).toBe(true);
    tick(24,frame(38));
    expect(lift.position.y).toBeGreaterThan(halfway);
    tick(31,frame(38,true));
    expect(get('liftoff').visible).toBe(false);
    expect(lift.position.y).toBe(base);
    expect(ship.position).toEqual(start);
    expect(spinner.rotation.z).toBe(angle);
    const at=mist.position.clone();
    tick(99,frame(14,true));
    expect(mist.position).toEqual(at);
  } finally {disposeTree(world);expect(disposed).toHaveBeenCalledTimes(1);}
});

test('両分岐・縦横：固定番号と７つのイベントに十分な間隔。停車中は列車も相手も隠れない',()=>{
  const world=new Group(),roof=new Group(),ray=new Raycaster();
  try {
    const tick=skyrail.scenery(world,roof);
    roof.updateMatrixWorld(true);
    let gate=false;
    for(let n=32;n<38;n+=.125){
      ray.set(rail.point(n),up);
      if(ray.intersectObject(roof,true).length)gate=true;
    }
    expect(gate).toBe(true);
    for(const wide of [false,true])for(const branch of ['reward','thrill'] as const){
      const {right,down}=railPlane(wide),eye=down.cross(right);
      const plates=placePlates(rail,3,branch,wide);
      const pins=toyAnchors(plates,wide);
      const pts=plates.slice(1,39).map(p=>[p.x+p.dx,p.y+p.dy]);
      pins.forEach(({dx,dy},i)=>{
        const p=plates[BOARD_EVENTS[i].pos];
        pts.push([p.x+dx,p.y+dy]);
      });
      expect(pts).toHaveLength(38+7);
      for(let i=1;i<pts.length;i++){
        const [u,v]=pts[i];
        const gap=Math.min(...pts.slice(0,i).map(([x,y])=>Math.hypot(u-x,v-y)));
        expect(gap).toBeGreaterThan(i<38?2.92:2.7);
      }
      for(let n=0;n<=43;n++){
        if(branch==='thrill' && (n<12||n>16))continue;
        const position=rail.point(n,branch);
        tick(n*.63,{...frame(n),branch,position,moving:false,question:true});
        world.updateMatrixWorld(true);
        for(const at of [position,rail.enemy(n,branch)]){
          ray.set(at.clone().addScaledVector(up,.68),eye);
          const hits=ray.intersectObject(world,true);
          if(!inRailBore(3,n))hits.push(...ray.intersectObject(roof,true));
          if(hits.length)throw Error(branch+' '+n+' '+hits[0].object.name);
        }
      }
    }
  } finally {disposeTree(world);disposeTree(roof);}
},30000);

test('空の浮島ステージ：足元が接地し、背景の列車と風車は動き軽減で止まる',()=>{
  for(const mode of ['lite','movie','full'] as const)for(const reduced of [true,false]){
    const scene=new Scene(),at=new Vector3(0,0,4);
    try {
      const stage=buildStage('skyrail',scene,mode,reduced);
      scene.updateMatrixWorld(true);
      const floor=scene.getObjectByName('skyrail-flight-deck')!;
      const probe=new Raycaster(new Vector3(0,8,4),new Vector3(0,-1,0));
      expect(probe.intersectObject(floor)[0].point.y).toBeCloseTo(stage.floorY);
      const train=scene.getObjectByName('skyrail-arena-shuttle')!;
      const wheel=scene.getObjectByName('skyrail-arena-sails')!;
      stage.update(0,.016,360,50,at);
      const x=train.position.x,angle=wheel.rotation.z;
      stage.update(1,.016,360,50,at);
      expect(train.position.x===x).toBe(reduced);
      expect(wheel.rotation.z===angle).toBe(reduced);
      stage.wake(at);
      expect(stage.impact(at,1,'fall')).toBe('ふわっ！');
      expect(at.toArray()).toEqual([0,0,4]);
    } finally {disposeTree(scene);}
  }
});
