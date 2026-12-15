import { expect, test } from 'vitest';
import { Group, Mesh, Raycaster, Vector3 } from 'three';
import { disposeTree } from '../geometry';
import { oceanCamera } from '../RailOceanCamera';
import { volcano } from './Volcano';

test('火山洞は両視点で前台車から順に遮蔽し、駅と分岐は見通せる', () => {
  const world = new Group(), {route} = volcano;
  volcano.scenery(world)(0);
  world.updateMatrixWorld(true);
  const ray = new Raycaster();
  for (const wide of [false,true]) {
    const { camera,frame } = oceanCamera();
    frame([route.point(14),route.point(15),route.point(16)],wide?640:368,wide?220:520,wide,true,0);
    const eye = camera.getWorldDirection(new Vector3()).negate();
    const covered = (p: Vector3) => {
      ray.set(p.clone().add(new Vector3(0,.83,0)),eye);
      return ray.intersectObject(world,true).length > 0;
    };
    const states: string[] = [];
    for (let i=140;i<=160;i++) {
      const {front,back} = route.pose(i/10,'reward',2.268);
      const phase = [front,back].map(p => covered(p) ? 'in' : 'out').join('/');
      if (phase!==states.at(-1)) states.push(phase);
    }
    expect(states).toEqual(['out/out','in/out','in/in','out/in','out/out']);
    for (const stop of [0,2,4,5,6,7,8,10,12,14,16,18]) {
      expect(covered(route.point(stop))).toBe(false);
      if (stop===6||stop===7) expect(covered(route.point(stop,'thrill'))).toBe(false);
    }
  }
  disposeTree(world);
});

test('放水・溶岩・噴煙は同じ時刻で同じ位置に戻り、軌道と地形は動かない', () => {
  const world = new Group();
  const tick = volcano.scenery(world);
  const terrain = world.getObjectByName('volcano-canyon-and-dam') as Mesh;
  const moving = world.getObjectByName('volcano-live-flow') as Mesh;
  const fixed = terrain.geometry.getAttribute('position').array;
  const copy = fixed.slice(), positions = moving.geometry.getAttribute('position').array;
  const start = positions.slice(), stop = volcano.route.point(4);
  tick(.53);
  expect(positions.some((x,i) => x!==start[i])).toBe(true);
  expect(positions.every(Number.isFinite)).toBe(true);
  tick(0);
  expect(positions.every((x,i) => x===start[i])).toBe(true);
  expect(fixed.every((x,i) => x===copy[i])).toBe(true);
  expect(volcano.route.point(4)).toEqual(stop);
  disposeTree(world);
});
