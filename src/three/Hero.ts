import * as THREE from 'three';
import { P } from './Robot3D';
import { V, PI } from './geometry';

// Each hand attachment has its own grip and reach.
const salute = [
  [1.05, .43, .44], [1.4, .66, .42], [1.33, .93, .55], [1.2, .62, .32],
  [1.6, .56, .32], [1.25, .38, .66], [1.38, .98, .41], [1.73, .84, .65],
  [1.12, .46, .47], [1.37, .74, .52], [1.29, .91, .57], [1.36, .88, .46],
  [1.53,.71,.56], [1.45,.75,.62],
];
export function hero(weapon: number) {
  const [lift, bend, spread] = salute[weapon];
  return {
    ...P.charge, chest: [-.08, -.13, 0], head: [.04, .19, 0],
    shR: [lift, 0, spread], elR: [bend, 0, 0],
    wrR: weapon === 0 || weapon === 5 || weapon === 8 ? [-.32, -.16, 0] : [0, 0, 0],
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

type Slot = import('../game/parts').Category | 'emblem';
const angle = { head: .12, wing: 2.48, weapon: .84, shield: -.72, color: -.42, shoulder: .43, aura: -.28, nose: .18, livery: -.18, emblem: 0 };
export function showcase(slot: Slot, age: number, reduced: boolean) {
  const hold = Math.max(0, Math.min(1, (1.65 - age) / .4));
  const blend = hold * (reduced ? 1 : Math.min(1, .12 + age * 4));
  return {
    yaw: angle[slot] * blend,
    zoom: slot === 'head' ? blend : 0,
    flash: reduced ? 0 : Math.max(0, 1 - age * 2.8),
    pose: hold ? { ...P.charge, shR: [.58, 0, .66], elR: [.83, 0, 0],
      shL: [.46, 0, -.61], elL: [1, 0, 0], shieldMt: [0, -2.62, 0],
      wingR: [0, .52, .08], wingL: [0, -.52, -.08] } : P.idle,
  };
}
