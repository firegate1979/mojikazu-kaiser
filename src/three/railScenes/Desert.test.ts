import { Group, Mesh, Raycaster, Scene, Vector3 } from 'three';
import { expect,it,vi } from 'vitest';
import { BOARD_EVENTS } from '../../game/sugoroku-events';
import { buildStage } from '../stages';
import { disposeTree } from '../geometry';
import { oceanCamera } from '../RailOceanCamera';
import { desert } from './Desert';
import { boardRail } from './RailMap';
import { placePlates } from './RailPlates';
import { toyAnchors } from './RailEvents';

it('砂丘・オアシス・日時計と石扉：両線・両カメラで駅を隠さず、通過前に扉が開く',()=>{
  const rail=boardRail(desert,3),root=new Group(),roof=new Group(),tick=desert.scenery(root,roof);
  const ray=new Raycaster(), up=new Vector3(0,1,0);
  const find=(id:string)=>root.getObjectByName('desert-'+id)!;
  const eyes=[true,false].map(wide=>{
    const {camera,frame}=oceanCamera();
    frame([rail.point(0)],380,280,wide,true,0);
    return camera.getWorldDirection(new Vector3()).negate();
  });
  try{
    for(const id of ['oasis','sundial-pillars','wind-ripples','pyramid-corridor']) expect(find(id)).toBeTruthy();
    const door=find('rolling-sun-door'), hand=find('shadow'), failures=[];
    for(const branch of ['reward','thrill'] as const) {
      for(const wide of [true,false]){
        const plates=placePlates(rail,3,branch,wide);
        const signs=plates.slice(1,39).map(p=>[p.x+p.dx,p.y+p.dy]);
        let gap=Infinity;
        for(const a of signs) for(const b of signs) if(a!==b)
          gap=Math.min(gap,Math.hypot(a[0]-b[0],a[1]-b[1]));
        expect(gap).toBeGreaterThan(2.92);
        const markers=toyAnchors(plates,wide);
        expect(markers).toHaveLength(7);
        for(const [i,{pos}] of BOARD_EVENTS.entries()) {
          const x=plates[pos].x+markers[i].dx,y=plates[pos].y+markers[i].dy;
          expect(Math.min(...signs.map(([a,b])=>Math.hypot(x-a,y-b)))).toBeGreaterThan(2.62);
          const road=plates.flatMap(p=>p.quarters);
          expect(Math.min(...road.map(p=>Math.hypot(x-p.x,Math.max(0,y-p.y,p.y-.92-y))))).toBeGreaterThan(2.1);
          signs.push([x,y]);
        }
      }
      for(let along=0;along<=43;along++){
        const position=rail.point(along,branch);
        tick(.38,{along,branch,position,question:true,reduced:false,moving:false});
        root.updateMatrixWorld(true);
        roof.updateMatrixWorld(true);
        if(along===26) expect(door.rotation.x).toBeCloseTo(0);
        if(along===32) expect(door.rotation.x).toBeLessThan(-2);
        for(const target of [position,rail.enemy(along,branch)]) for(const eye of eyes){
          ray.set(target.clone().addScaledVector(up,.89),eye);
          const hits=ray.intersectObject(root,true);
          if(along<32||along>=38) hits.push(...ray.intersectObject(roof,true));
          if(hits.length) failures.push(branch+' '+along+' '+hits[0].object.name);
        }
      }
    }
    expect(failures).toEqual([]);
    // The train travels below the real roof; only its shell is lifted
    // when the event-board cutaway opens. This ray stays below the lintel.
    ray.set(desert.route.point(15.24),up);
    expect(ray.intersectObject(roof,true)[0].distance).toBeGreaterThan(3.4);
    expect(ray.intersectObject(root,true)).toHaveLength(0);
    const pose=(time:number)=>{
      tick(time,{along:30,branch:'thrill',position:rail.point(30),question:false,reduced:true,moving:false});
      return [door.rotation.x,hand.rotation.y,find('water-glints').position.x];
    };
    expect(pose(0)).toEqual(pose(3));
    let count=0;
    root.traverse(o=>{
      if(!(o instanceof Mesh))return;
      const positions=o.geometry.attributes.position;
      expect(positions.array.every(Number.isFinite)).toBe(true);
      count+=positions.count/3;
    });
    expect(count).toBeLessThan(36000);
  }finally{disposeTree(root);disposeTree(roof);}
},20000);

it('ピラミッド階段：どの品質でも舞台と着地点は共通、軽減時は翼を止める',()=>{
  for(const mode of ['lite','movie','full'] as const) for(const reduced of [false,true]) {
    const scene=new Scene(),stage=buildStage('desert',scene,mode,reduced);
    const get=(id:string)=>scene.getObjectByName('desert-'+id) as Mesh;
    const stairs=get('sun-stairs'),crest=get('winged-sun');
    const dispose=vi.spyOn(stairs.geometry,'dispose');
    try {
      const position=new Vector3(0,0,4);
      stage.wake(position);
      expect(stage.impact(position,1,'fall')).toBe('ざざーん！');
      stage.update(.7,.016,480,55,position);
      expect(crest.rotation.z===0).toBe(reduced);
      expect(get('procession')).toBeInstanceOf(Mesh);
      expect(position.toArray()).toEqual([0,0,4]);
      scene.updateMatrixWorld(true);
      const floor=new Raycaster(new Vector3(0,3,-2),new Vector3(0,-1,0));
      expect(floor.intersectObject(get('solar-court'))[0].point.y).toBeCloseTo(stage.floorY);
      stairs.geometry.computeBoundingBox();
      expect(stairs.geometry.boundingBox!.max.z).toBeLessThan(-24);
    }finally{disposeTree(scene);expect(dispose).toHaveBeenCalledTimes(1);}
  }
});
