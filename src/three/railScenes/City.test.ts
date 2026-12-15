import { expect, test } from 'vitest';
import { Group, Raycaster, Vector3 } from 'three';
import { disposeTree } from '../geometry';
import { oceanCamera } from '../RailOceanCamera';
import { city } from './City';

test('街：赤橋・高架・終点の見通しと、実際に開いた山の坑口を両視点で検証', () => {
  const world = new Group();
  city.scenery(world)(0);
  world.updateMatrixWorld(true);
  const {point,pose}=city.route;
  const ray=new Raycaster();
  const above=(p:Vector3,h=.85)=>p.clone().add(new Vector3(0,h,0));
  try {
    // Prove the train passes through a real cavity, not a solid masking hill.
    const entrance=above(point(14)), exit=above(point(16));
    ray.set(entrance,exit.clone().sub(entrance).normalize());
    ray.far=entrance.distanceTo(exit);
    expect(ray.intersectObject(world,true)).toHaveLength(0);
    ray.set(point(15),new Vector3(0,1,0));
    expect(ray.intersectObject(world,true)[0]?.distance).toBeGreaterThan(3.5);
    ray.far=Infinity;
    for(const wide of [false,true]) {
      const {camera,frame}=oceanCamera();
      frame([point(14),point(15),point(16)],wide?640:368,wide?220:520,wide,true,0);
      const eye=camera.getWorldDirection(new Vector3()).negate();
      function hidden(p:Vector3) {
        ray.set(above(p),eye);
        return ray.intersectObject(world,true).length>0;
      }
      for(const n of [0,1,3,4,5,8,10,12,14,16,18]) expect(hidden(point(n))).toBe(false);
      for(const b of ['reward','thrill'] as const) {
        for(const n of [6,7]) expect(hidden(point(n,b))).toBe(false);
      }
      const phases:string[]=[];
      for(let i=138;i<=164;i++) {
        const {front,back}=pose(i/10,null,4.2*.54);
        const state=[front,back].map(p=>hidden(p)?'in':'out').join('/');
        if(state!==phases.at(-1)) phases.push(state);
      }
      expect(phases).toEqual(['out/out','in/out','in/in','out/in','out/out']);
    }
  } finally {
    disposeTree(world);
  }
});
