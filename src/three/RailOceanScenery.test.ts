import { expect, test } from 'vitest';
import { Group, Raycaster, Vector3 } from 'three';
import { disposeTree } from './geometry';
import { oceanCamera } from './RailOceanCamera';
import { buildRailOceanScenery } from './RailOceanScenery';
import { railPoint, railPose } from './RailOceanTrack';

test('海辺の立体地形：両視点で前台車から順に入坑・出坑し、合流駅と終点を遮らない', () => {
  const world = new Group();
  const tick = buildRailOceanScenery(world);
  tick(0);
  world.updateMatrixWorld(true);
  const ray = new Raycaster();
  for (const wide of [false,true]) {
    const {camera,frame} = oceanCamera();
    frame([railPoint(14),railPoint(15),railPoint(16)],wide?640:368,wide?220:520,wide,true,0);
    // Orthographic projection: parallel rays from the carriage above its two
    // bogies to the camera. No fades, hidden-state flags or mock tunnel ranges.
    const towardEye = camera.getWorldDirection(new Vector3()).negate();
    const hidden = (p: Vector3) => {
      ray.set(p.clone().add(new Vector3(0,.85,0)),towardEye);
      return ray.intersectObject(world,true).length > 0;
    };
    const phases: string[] = [];
    for (let i=139; i<=163; i++) {
      const {front,back} = railPose(i/10,'reward',4.2*.54);
      const visibility = [front,back].map(p=>hidden(p)?'in':'out').join('/');
      if (visibility !== phases.at(-1)) phases.push(visibility);
    }
    expect(phases).toEqual(['out/out','in/out','in/in','out/in','out/out']);
    for (const stop of [8,18]) {
      const {front,position,back} = railPose(stop,'reward',4.2*.54);
      for (const part of [front,position,back]) expect(hidden(part)).toBe(false);
    }
  }
  disposeTree(world);
});
