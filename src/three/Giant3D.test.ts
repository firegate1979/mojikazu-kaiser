import { expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { combos, ENTRANCE_MS, strikes, SUPER, type GiantStrike } from '../game/giantFight';
import { Giant3D } from './Giant3D';
import { crossBeamPose, entranceMotion, guardPose, reachOf, strikeMotion, superMotion } from './GiantMoves';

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

test('hands open and close, and the star core turns from blue to red in a pinch', () => {
  const rig = Giant3D();
  settle(rig, { openR: true });
  expect([rig.hands.R.palm.visible, rig.hands.R.fist.visible, rig.hands.L.fist.visible]).toEqual([true, false, true]);
  const calm = rig.M.core.emissive.clone();
  rig.update(1, 1 / 30, {}, 10, 0, 0, true);
  expect(calm.b).toBeGreaterThan(calm.r);
  expect(rig.M.core.emissive.r).toBeGreaterThan(rig.M.core.emissive.b);
  rig.dispose();
});

test('painted torso and leggings and both silver sleeves retain their skinning after batching', () => {
  const rig = Giant3D(), skins: THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>[] = [];
  rig.root.traverse(o => { if (o instanceof THREE.SkinnedMesh) skins.push(o); });
  expect(skins.map(o => o.name).sort()).toEqual(['suit-arm', 'suit-arm', 'suit-leg', 'suit-leg', 'suit-torso']);
  expect(new Set(skins.map(o => o.skeleton)).size).toBe(1);
  for (const skin of skins) {
    const weights = skin.geometry.getAttribute('skinWeight');
    expect(weights.count).toEqual(skin.geometry.getAttribute('position').count);
    expect(weights.getX(Math.floor(weights.count / 2)) + weights.getY(Math.floor(weights.count / 2))).toBeCloseTo(1);
    if (skin.name === 'suit-arm') expect(skin.material).toBe(rig.M.silver);
    else {
      expect(skin.material.map).toBeInstanceOf(THREE.DataTexture);
      expect(skin.material.map?.image).toMatchObject({ width: 1024, height: 1024 });
    }
  }
  const arm = skins.find(o => o.name === 'suit-arm')!;
  const cuff = () => arm.getVertexPosition(0, new THREE.Vector3());
  const rest = cuff();
  settle(rig, guardPose);
  expect(cuff().distanceTo(rest)).toBeGreaterThan(.45);
  rig.dispose();
});

test('the right forearm points up and the left forearm crosses it at the wrist', () => {
  const rig = Giant3D();
  settle(rig, crossBeamPose);
  const at = (o: THREE.Object3D) => rig.J.chest.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  const right = at(rig.J.haR).sub(at(rig.J.elR)).normalize();
  const left = at(rig.J.haL).sub(at(rig.J.elL)).normalize();
  expect(right.y).toBeGreaterThan(.995);
  expect(left.x).toBeLessThan(-.995);
  expect(right.dot(left)).toBeCloseTo(0, 2);
  const wrist = at(rig.J.haR);
  const elbowL = at(rig.J.elL);
  const across = new THREE.Line3(elbowL, at(rig.J.haL));
  expect(across.closestPointToPoint(wrist, true, new THREE.Vector3()).distanceTo(wrist)).toBeLessThan(.16);
  expect([rig.hands.R.palm.visible, rig.hands.L.palm.visible]).toEqual([true, true]);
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

test('disposing the giant releases geometry, materials and paint textures once', () => {
  const rig = Giant3D(), all = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>(), released = vi.fn();
  rig.root.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    all.add(o.geometry);
    all.add(o.material);
    if (o.material.map) all.add(o.material.map);
  });
  all.forEach(r => r.addEventListener('dispose', released));
  rig.dispose();
  expect(released).toHaveBeenCalledTimes(all.size);
});
