import { expect, test } from 'vitest';
import { PerspectiveCamera } from 'three';
import { parts } from '../game/parts';
import { frameHero, hero } from './Hero';
import { Robot3D, P } from './Robot3D';
import { V } from './geometry';

test('全8装備の基地待機と決めポーズで、先端・頭・足が画面内に収まる', () => {
  for (const weapon of parts.weapon.keys()) {
    const rig = Robot3D({ head: 7, wing: 4, shield: 8, color: 0, emblem: 'あ', weapon });
    for (const pose of [P.idle, hero(weapon)]) {
      rig.update(0, 1, pose);
      for (const aspect of [.57, 1, 2.6, 4]) {
        const camera = new PerspectiveCamera(37, aspect, .1, 100);
        const target = V(0, 1.92, 0);
        camera.position.set(0, 1.55, -6.6);
        camera.lookAt(target);
        frameHero(camera, rig.fx.tip, target, 2.14);
        camera.updateMatrixWorld();
        for (const joint of [rig.fx.tip, rig.J.antenna, rig.J.anL, rig.J.anR, rig.J.shieldMt]) {
          const point = joint.getWorldPosition(V()).project(camera);
          expect(Math.max(Math.abs(point.x),Math.abs(point.y)), parts.weapon[weapon]).toBeLessThan(.98);
        }
      }
    }
    rig.dispose();
  }
});
