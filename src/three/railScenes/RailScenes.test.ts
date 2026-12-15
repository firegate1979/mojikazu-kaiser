import { describe, expect, it } from 'vitest';
import { Group, InstancedMesh, Mesh, Vector3 } from 'three';
import { railScenes } from './index';
import { oceanCamera } from '../RailOceanCamera';
import { disposeTree } from '../geometry';

const layouts = [[390,844],[375,667],[375,560],[844,390],[667,375],[844,320],[1024,768]];

describe('3D v7.3の5景',()=>{
  it('景色ごとの形、両側の分岐、前後台車、19停車位置を独立して持つ',()=>{
    const signatures = new Set<string>();
    for (const scene of railScenes) {
      const {route} = scene, shape = [];
      const entry=route.point(0);
      for(let i=0;i<=18;i++) {
        const a=route.point(i,'reward'),b=route.point(i,'thrill');
        expect(a.toArray().every(Number.isFinite)).toBe(true);
        expect(a.distanceTo(b) > .65).toBe(i===6 || i===7);
        if (i>0) expect(a.distanceTo(route.point(i-1,'reward'))).toBeGreaterThan(.6);
        shape.push(a.clone().sub(entry).toArray().map((x:number)=>x.toFixed(2)));
      }
      signatures.add(JSON.stringify(shape));
      for(const lane of ['reward','thrill'] as const) {
        for(let i=0;i<=72;i++) {
          const n=i/4,{front,back,forward,position,quaternion}=route.pose(n,lane,2.268);
          expect(Math.abs(front.distanceTo(back)-2.268)).toBeLessThan(.05);
          expect(position.distanceTo(route.point(n,lane))).toBeLessThan(.001);
          expect(new Vector3(0,0,1).applyQuaternion(quaternion).dot(forward)).toBeGreaterThan(.998);
        }
      }
    }
    expect(signatures.size).toBe(5);
  });

  it('実地形とInstance枕木を作り、回収時に地形・軌道・材質を破棄する',()=>{
    let prior=new Set<object>();
    for (const scene of railScenes) {
      const root = new Group();
      const tick=scene.scenery(root); tick(0);tick(.6);
      scene.route.build(root);
      const resources=new Set<{ dispose: ()=>void }>();
      let triangles=0, ties=0;
      root.traverse(obj=>{
        if(!(obj instanceof Mesh)) return;
        const g=obj.geometry;
        resources.add(g);
        for (const m of [obj.material].flat()) resources.add(m);
        if(obj instanceof InstancedMesh) {
          ties+=obj.count;
          resources.add(obj);
        }
        triangles+=(g.index?.count ?? g.attributes.position.count)/3;
        for(const sample of g.attributes.position.array) if (!Number.isFinite(sample)) throw Error('non-finite scene vertex');
      });
      expect(triangles).toBeGreaterThan(4500);
      expect(ties).toBeGreaterThan(100);
      for(const r of resources) expect(prior.has(r)).toBe(false);
      prior=new Set(resources);
      let disposed=0;
      for(const r of resources){const real=r.dispose.bind(r);r.dispose=()=>{disposed++;real();};}
      disposeTree(root);
      expect(disposed).toBe(resources.size);
    }
  });

  it('各景の両分岐と現在地から3マスを縦横7サイズの箱庭に収める',()=>{
    for(const [w,h] of layouts) for (const scene of railScenes) {
      const wide=w>h, width=wide ? w*.76 : w-22, height=wide ? h-154 : h-225;
      const {camera,frame}=oceanCamera();
      for(let n=0;n<=18;n++){
        const focus=Array.from({length:4},(_,i)=>scene.route.point(Math.min(18,n+i)));
        if(n===5) for(let k=5;k<=8;k+=.5)
          focus.push(scene.route.point(k,'reward'),scene.route.point(k,'thrill'));
        frame(focus,width,height,wide,false,1/60);
        for(const p of focus) {
          const q=p.clone().project(camera);
          if(Math.abs(q.x)>=.96 || Math.abs(q.y)>=.94) throw Error(`${scene.title} ${w}×${h} #${n}`);
        }
      }
      expect(Math.asin(-camera.getWorldDirection(new Vector3()).y)*180/Math.PI).toBeCloseTo(45,0);
    }
  });
});
