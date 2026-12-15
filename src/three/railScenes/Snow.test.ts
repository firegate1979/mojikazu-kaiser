import { expect, test } from 'vitest';
import { Group, Raycaster, Vector3 } from 'three';
import { disposeTree } from '../geometry';
import { oceanCamera } from '../RailOceanCamera';
import { snow } from './Snow';

test('雪山：実際の氷洞が前後の車体を順に隠し、線路と出題位置には干渉しない', () => {
  const root = new Group(), ray = new Raycaster();
  const { point, pose } = snow.route;
  const tick = snow.scenery(root);
  tick(0);
  root.updateMatrixWorld(true);
  try {
    for (const wide of [false,true]) {
      const { camera, frame } = oceanCamera();
      frame([point(14),point(15),point(16)],wide?640:360,wide?220:520,wide,true,0);
      const eye = camera.getWorldDirection(new Vector3()).negate();
      const occluder = (p:Vector3) => {
        ray.set(p.clone().add(new Vector3(0,.85,0)),eye);
        return ray.intersectObject(root,true)[0]?.object.name;
      };
      const phases: string[] = [];
      for (let i=139;i<=163;i++) {
        const { front,back } = pose(i/10,'reward',2.268);
        const visibility = [front,back].map(v=>occluder(v)==='snow-ice-tunnel'?'in':'out').join('/');
        if (visibility!==phases.at(-1)) phases.push(visibility);
      }
      expect(phases).toEqual(['out/out','in/out','in/in','out/in','out/out']);
      for (let i=0;i<=18;i+=2) {
        for (const lane of i===6 ? ['reward','thrill'] as const : ['reward'] as const) {
          expect(occluder(point(i,lane))).toBeUndefined();
          if (i>0) expect(occluder(snow.enemy!(i,lane))).toBeUndefined();
        }
      }
    }
    const up = new Vector3(0,1,0);
    for (let i=145;i<=155;i++) {
      ray.set(point(i/10),up);
      const roof = ray.intersectObject(root,true)[0];
      expect(roof?.object.name).toBe('snow-ice-tunnel');
      expect(roof.distance).toBeGreaterThan(2);
    }
  } finally {
    disposeTree(root);
  }
});
