import { Group, InstancedMesh, Mesh, Raycaster, Scene, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { BOARD_EVENTS } from '../../game/sugoroku-events';
import { disposeTree } from '../geometry';
import { railPlane } from '../RailOceanCamera';
import type { RailMotion } from '../RailScene';
import { buildStage } from '../stages';
import { abyss } from './Abyss';
import { toyAnchors } from './RailEvents';
import { boardRail } from './RailMap';
import { placePlates } from './RailPlates';

const rail=boardRail(abyss,3);
const frame=(along:number,branch:RailMotion['branch'],reduced=false,question=false):RailMotion=>
  ({along,branch,reduced,question,moving:!reduced&&!question,position:rail.point(along,branch)});

it('深海：列車の真上はガラス。マンタとクラゲが泳ぎ、内側だけ宝が浮く。動き軽減と共有資源の解放',()=>{
  const root=new Group(),roof=new Group();
  root.add(roof);
  const tick=abyss.scenery(root,roof);
  const get=(name:string)=>root.getObjectByName('abyss-'+name) as Mesh;
  const manta=get('manta'),jelly=get('jelly'),treasure=get('pearls');
  const release=vi.spyOn(get('coral').geometry,'dispose');
  try {
    const up=new Raycaster(rail.point(4),new Vector3(0,1,0));
    root.updateMatrixWorld(true);
    expect(up.intersectObject(get('glass'))[0].distance).toBeGreaterThan(2.64);
    // A wing really crosses the tube; it is not painted on the backdrop.
    const high=Array.from({length:41},(_,i)=>{
      up.set(rail.point(i/10),new Vector3(0,1,0));
      return up.intersectObject(manta)[0]?.distance??0;
    });
    expect(Math.max(...high)).toBeGreaterThan(4);
    up.set(abyss.route.point(14.35),new Vector3(0,1,0));
    expect(up.intersectObject(roof,true)[0].distance).toBeGreaterThan(3.32);
    roof.visible=false;
    tick(.12,frame(34,'reward'));
    expect(get('hatch-cutaway').visible).toBe(true);
    roof.visible=true;
    expect(get('shipwreck').position.x).toBeLessThan(rail.point(14,'thrill').x);
    expect(jelly.position.x).toBeGreaterThan(rail.point(14,'reward').x);
    tick(.37,frame(14,'thrill'));
    const height=treasure.position.y,wing=manta.geometry.attributes.position.array.slice(),bell=jelly.position.y;
    tick(.37,frame(14,'reward'));
    expect(treasure.position.y).toBeLessThan(height);
    expect(jelly.position.y).toBeGreaterThan(bell);
    tick(1.07,frame(3,null));
    expect(manta.geometry.attributes.position.array.some((v,i)=>v!==wing[i])).toBe(true);
    const sample=(t:number)=>{
      tick(t,frame(14,'reward',true));
      return [jelly.position.y,jelly.scale.x,manta.position.x,manta.rotation.y,treasure.position.y,
        ...manta.geometry.attributes.position.array,...(get('bubbles') as InstancedMesh).instanceMatrix.array];
    };
    expect(sample(.13)).toEqual(sample(5.78));
    let calls=0,triangles=0;
    root.traverse(o=>{
      if(!(o instanceof Mesh)) return;
      const g=o.geometry;
      expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
      calls++;
      triangles+=(g.index?.count??g.attributes.position.count)/3*(o instanceof InstancedMesh?o.count:1);
    });
    expect(calls).toBeLessThan(40);
    expect(triangles).toBeLessThan(58000);
  } finally {
    disposeTree(root);
    expect(release).toHaveBeenCalledTimes(1);
  }
});

it('深海：両分岐・縦横の番号札、７個の玩具、全停止点のふたりを遮らない',()=>{
  const root=new Group(),roof=new Group(),tick=abyss.scenery(root,roof);
  const ray=new Raycaster(),up=new Vector3(0,1,0);
  const failures:string[]=[];
  try {
    for(const branch of ['reward','thrill'] as const) for(const wide of [false,true]){
      const plates=placePlates(rail,3,branch,wide),markers=toyAnchors(plates,wide);
      const {right,down}=railPlane(wide),front=down.clone().cross(right);
      const fixed=plates.slice(1,39).map(p=>[p.x+p.dx,p.y+p.dy]);
      expect(markers).toHaveLength(7);
      for(let i=0;i<fixed.length;i++) for(let j=0;j<i;j++)
        if(Math.hypot(fixed[i][0]-fixed[j][0],fixed[i][1]-fixed[j][1])<=2.92) failures.push('plate '+i);
      for(const [i,{pos}] of BOARD_EVENTS.entries()){
        const x=plates[pos].x+markers[i].dx,y=plates[pos].y+markers[i].dy;
        expect(Math.min(...fixed.map(([u,v])=>Math.hypot(u-x,v-y)))).toBeGreaterThan(2.62);
        const clearance=Math.min(...plates.flatMap(p=>p.quarters).map(q=>Math.hypot(q.x-x,Math.max(0,y-q.y,q.y-.92-y))));
        expect(clearance).toBeGreaterThan(2.1);
        fixed.push([x,y]);
      }
      for(let n=0;n<=43;n++){
        const motion=frame(n,branch,false,true);
        tick(.36,motion);
        root.updateMatrixWorld(true);
        roof.updateMatrixWorld(true);
        for(const p of [motion.position,rail.enemy(n,branch)]) {
          ray.set(p.clone().addScaledVector(up,.89),front);
          const hits=ray.intersectObject(root,true);
          if(n<32||n>=38) hits.push(...ray.intersectObject(roof,true));
          const obstacle=hits.find(({object:o})=>o.visible && o instanceof Mesh && o.material.opacity>.12);
          if(obstacle) failures.push(branch+' '+n+' '+obstacle.object.name);
        }
      }
    }
    expect(failures).toEqual([]);
  } finally {disposeTree(root);disposeTree(roof);}
},30000);

it.each(['lite','movie','full'] as const)('海底の観測ドーム：%s の足場、マンタ、動き軽減、着地、解放',mode=>{
  for(const reduced of [false,true]){
    const scene=new Scene(),stage=buildStage('abyss',scene,mode,reduced);
    const get=(name:string)=>scene.getObjectByName('abyss-'+name) as Mesh;
    const ray=get('silhouette');
    const release=vi.spyOn(ray.geometry,'dispose');
    try {
      expect(get('dome-glass').material).toMatchObject({transparent:true,depthWrite:false,side:1});
      expect(get('dome-ribs')).toBeTruthy();
      expect(get('calf').geometry).toBe(ray.geometry);
      scene.updateMatrixWorld(true);
      const probe=new Raycaster(new Vector3(0,8,4),new Vector3(0,-1,0));
      expect(probe.intersectObject(get('floor'))[0].point.y).toBeCloseTo(stage.floorY);
      const at=new Vector3(0,0,4),x=ray.position.x;
      stage.wake(at);
      expect(stage.impact(at,1,'fall')).toBe('ぶくぶく！');
      stage.update(1,.016,600,55,at);
      expect(ray.position.x===x).toBe(reduced);
      expect(at.toArray()).toEqual([0,0,4]);
    } finally {disposeTree(scene);expect(release).toHaveBeenCalledTimes(1);}
  }
});
