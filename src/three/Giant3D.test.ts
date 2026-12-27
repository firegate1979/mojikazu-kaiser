import { expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { combos, ENTRANCE_MS, strikes, SUPER, type GiantStrike } from '../game/giantFight';
import { Giant3D } from './Giant3D';
import { entranceMotion, guardPose, reachOf, strikeMotion, superMotion } from './GiantMoves';

const settle = (rig: ReturnType<typeof Giant3D>, pose: Parameters<typeof rig.update>[2]) => {
  for (let i = 0; i < 40; i++) rig.update(1, 1 / 30, pose, 40, .2, 0, false);
  rig.body.position.y = rig.plant();
  rig.root.updateMatrixWorld(true);
};

test('the giant is an athletic figure that stands on the ground and faces forward', () => {
  const rig = Giant3D();
  settle(rig, {});
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const height = new THREE.Box3().setFromObject(rig.root).max.y;
  expect(height).toBeGreaterThan(3.7);
  // Seven heads or more, shoulders far wider than the hips, legs about half the body.
  expect(height / .55).toBeGreaterThan(7);
  expect(at(rig.J.shL).x - at(rig.J.shR).x).toBeGreaterThan(2.5 * (at(rig.J.leL).x - at(rig.J.leR).x));
  expect(at(rig.J.leL).y / height).toBeGreaterThan(.44);
  expect(at(rig.core).z).toBeGreaterThan(.25);
  settle(rig, guardPose);
  expect(Math.min(at(rig.J.anR).y, at(rig.J.anL).y)).toBeCloseTo(.17, 2);
  let meshes = 0;
  rig.root.traverse(o => { if (o instanceof THREE.Mesh) meshes++; });
  expect(meshes).toBeLessThan(100);
  rig.dispose();
});

test('hands open and close, and the star core turns from blue to gold in a pinch', () => {
  const rig = Giant3D();
  settle(rig, { openR: true });
  expect([rig.hands.R.palm.visible, rig.hands.R.fist.visible, rig.hands.L.fist.visible]).toEqual([true, false, true]);
  const calm = rig.M.core.emissive.clone();
  rig.update(1, 1 / 30, {}, 10, 0, 0, true);
  expect(calm.b).toBeGreaterThan(calm.r);
  expect(rig.M.core.emissive.r).toBeGreaterThan(rig.M.core.emissive.b);
  rig.dispose();
});

test('every strike ends back in the guard and has its own contact pose', () => {
  const poses = new Set<string>();
  for (const name of Object.keys(strikes) as GiantStrike[]) {
    const hit = strikeMotion(name, strikes[name].hit, false), end = strikeMotion(name, strikes[name].ms, false);
    poses.add(JSON.stringify(hit.pose));
    expect(end.pose, name).toBe(guardPose);
    expect(end.lift, name).toBeCloseTo(0, 1);
    for (const v of [hit.pitch, hit.yaw, hit.roll, hit.lift]) expect(Number.isFinite(v)).toBe(true);
  }
  expect(poses.size).toBe(Object.keys(strikes).length);
  expect(new Set(Object.values(combos).flat()).size).toBe(12);
  expect(reachOf('starDisc')).toBe(Infinity);
  expect(strikeMotion('roundKick', 190, true).yaw).toBeCloseTo(0);
});

test('entrance and finisher poses cover their whole timeline', () => {
  expect(entranceMotion(0, false).depth).toBe(1);
  expect(entranceMotion(ENTRANCE_MS, false)).toMatchObject({ depth: 0, drop: 0 });
  expect(superMotion(SUPER.draw).pose.openR).toBe(true);
  expect(superMotion(SUPER.contact).pose.openR).toBe(true);
  expect(superMotion(SUPER.contact).pose.openL).toBe(true);
  expect(superMotion(SUPER.end).pose).toBe(guardPose);
});

test('disposing the giant releases every geometry and material once', () => {
  const rig = Giant3D(), all = new Set<THREE.BufferGeometry | THREE.Material>(), released = vi.fn();
  rig.root.traverse(o => { if (o instanceof THREE.Mesh) { all.add(o.geometry); all.add(o.material); } });
  all.forEach(r => (r as THREE.Material).addEventListener('dispose', released));
  rig.dispose();
  expect(released).toHaveBeenCalledTimes(all.size);
});
