import { expect,test } from 'vitest';
import { Group, Mesh, Raycaster, Scene, Vector3 } from 'three';
import { disposeTree } from '../geometry';
import { oceanCamera } from '../RailOceanCamera';
import { buildStage } from '../stages';
import { boardRail } from './RailMap';
import { toy } from './Toy';

const rail=boardRail(toy,3);
const frame=(along:number,reduced=false)=>({
  along,position:rail.point(along),branch:null,moving:!reduced,reduced,question:false,
});

test('観覧車のかごは水平。すべり台の玉は時間でなく実車と競走し、動き軽減ならどちらも静止',()=>{
  const root=new Group();
  try {
    const tick=toy.scenery(root),find=(id:string)=>root.getObjectByName('toy-'+id)!;
    const wheel=find('ferris'),ball=find('race-ball'),gear=find('gear-bridge');
    expect(wheel.children.filter(c=>c.name==='toy-gondola')).toHaveLength(8);
    tick(0,frame(1));
    const start=ball.position.clone();
    tick(.6,frame(1));
    expect(ball.position).toEqual(start);
    expect(wheel.rotation.z).not.toBe(0);
    expect(wheel.rotation.z+find('gondola').rotation.z).toBeCloseTo(0);
    tick(.6,frame(6));
    expect(ball.position.x).toBeCloseTo(rail.point(6).x);
    expect(ball.position.y).toBeLessThan(start.y);
    const frozen=(t:number)=>{
      tick(t,frame(t,true));
      return [wheel.rotation.z,gear.rotation.z,ball.rotation.z,...ball.position.toArray()];
    };
    expect(frozen(1)).toEqual(frozen(6));
  } finally { disposeTree(root); }
});

test('両分岐・両方の視点で止まった全車両と対戦相手に積み木や歯車がかぶらない',()=>{
  const world=new Group(),roof=new Group(),ray=new Raycaster();
  try {
    const draw=toy.scenery(world,roof);
    roof.updateMatrixWorld();
    ray.set(toy.route.point(14.58),new Vector3(0,1,0));
    expect(ray.intersectObject(roof,true)[0]?.object.name).toBe('toy-gift-gate');
    for(const wide of [false,true]) {
      const {camera,frame:aim}=oceanCamera();
      aim([rail.point(0)],360,240,wide,true,0);
      const eye=camera.getWorldDirection(new Vector3()).negate();
      for(const branch of ['reward','thrill'] as const) for(let n=0;n<=43;n++) {
        if(branch==='thrill' && (n<12||n>16)) continue;
        const position=rail.point(n,branch);
        draw(.43*n,{...frame(n),position,branch,question:true,moving:false});
        world.updateMatrixWorld(true);
        for(const at of [position,rail.enemy(n,branch)]) {
          ray.set(at.clone().setY(at.y+.68),eye);
          const hits=ray.intersectObject(world,true);
          if(n<32||n>=38) hits.push(...ray.intersectObject(roof,true));
          if(hits.length) throw Error(branch+' '+n+' '+hits[0].object.name);
        }
      }
    }
  } finally { disposeTree(world);disposeTree(roof); }
},30000);

test('工場のステージ：大小の歯車が逆方向に連動し、動き軽減では静止',()=>{
  for(const mode of ['lite','movie','full'] as const) for(const reduced of [false,true]) {
    const scene=new Scene();
    try {
      const stage=buildStage('toy',scene,mode,reduced);
      const a=scene.getObjectByName('toy-clockwork-16')!,b=scene.getObjectByName('toy-clockwork-8')!;
      expect(scene.getObjectByName('toy-play-floor')).toBeInstanceOf(Mesh);
      stage.update(1,.01,360,50,new Vector3());
      expect(a.rotation.z===0).toBe(reduced);
      expect(b.rotation.z-Math.PI/8).toBeCloseTo(-2*a.rotation.z);
    } finally { disposeTree(scene); }
  }
});
