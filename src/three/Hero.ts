import * as THREE from 'three';
import { P } from './Robot3D';
import { V, PI } from './geometry';

// Each hand attachment has its own grip and reach.
const salute = [
  [1.05, .43, .44], [1.4, .66, .42], [1.33, .93, .55], [1.2, .62, .32],
  [1.6, .56, .32], [1.25, .38, .66], [1.38, .98, .41], [1.73, .84, .65],
];
export function hero(weapon: number) {
  const [lift, bend, spread] = salute[weapon];
  return {
    ...P.charge, chest: [-.08, -.13, 0], head: [.04, .19, 0],
    shR: [lift, 0, spread], elR: [bend, 0, 0],
    wrR: weapon === 0 || weapon === 5 ? [-.32, -.16, 0] : [0, 0, 0],
    shL: [.27, 0, -.56], elL: [1.04, 0, 0], shieldMt: [0, -2.75, 0],
  };
}

// Fit the projected weapon tip as well as the silhouette, even on narrow phones.
export function frameHero(camera: THREE.PerspectiveCamera, tip: THREE.Object3D, target: THREE.Vector3, halfHeight: number) {
  const point = camera.worldToLocal(tip.getWorldPosition(V()));
  const slope = Math.tan(camera.fov * PI / 360);
  const reach = Math.max(Math.abs(point.y) + .32, (Math.abs(point.x) + .32) / camera.aspect);
  camera.translateZ(Math.max(0, point.z + reach / slope, (Math.max(halfHeight, 1.96 / camera.aspect) / slope) - camera.position.distanceTo(target) + .12));
}
