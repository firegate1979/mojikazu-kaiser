import { expect, test } from 'vitest';
import { Group, InstancedMesh, Matrix4, Mesh, Raycaster, Vector3 } from 'three';
import { disposeTree } from './geometry';
import { buildRailOceanTrack, railPoint, railPose, railTangent } from './RailOceanTrack';

test('両側の分岐だけが離れ、同じ19停車位置と接線で発車・合流する', () => {
  for (let n=0; n<=18; n++) {
    const outer = railPoint(n,'reward'), inner = railPoint(n,'thrill');
    expect(railPoint(n,null)).toEqual(outer);
    if (n === 6 || n === 7) expect(outer.x - inner.x).toBeGreaterThan(5);
    else expect(inner).toEqual(outer);
  }
  for (const n of [5,8]) {
    expect(railTangent(n,'reward')).toEqual(railTangent(n,'thrill'));
    for (const b of ['reward','thrill'] as const) {
      expect(railTangent(n-.0001,b).dot(railTangent(n+.0001,b))).toBeGreaterThan(.999);
    }
  }
  expect(railPoint(0).toArray()).toEqual([-15,1.2,14]);
  expect(railPoint(18).toArray()).toEqual([5,1.2,-13]);
});

test('両ルートで台車間隔・進行方向・レール上面の高さ・枕木を実ジオメトリで照合', () => {
  const world = new Group();
  buildRailOceanTrack(world);
  world.updateMatrixWorld(true);
  const steel = world.getObjectByName('ocean-rails') as Mesh;
  const ties = world.getObjectByName('ocean-sleepers') as InstancedMesh;
  expect(ties).toBeInstanceOf(InstancedMesh);
  expect(ties.count).toBeGreaterThan(150);
  const matrix = new Matrix4();
  for (let i=0; i<ties.count; i++) {
    ties.getMatrixAt(i,matrix);
    expect(matrix.determinant()).toBeCloseTo(1);
  }
  const up = new Vector3(0,1,0), down = new Vector3(0,-1,0);
  const beam = new Raycaster();
  const wheelbase = 4.2*.54;
  for (const branch of ['reward','thrill'] as const) {
    for (let i=0; i<=72; i++) {
      const t = i/4, pose = railPose(t,branch,wheelbase);
      expect(pose.position).toEqual(railPoint(t,branch));
      expect(pose.front.distanceTo(pose.back)).toBeCloseTo(wheelbase,3);
      expect(pose.forward.dot(railTangent(t,branch))).toBeGreaterThan(.93);
      expect(new Vector3(0,0,1).applyQuaternion(pose.quaternion).distanceTo(pose.forward)).toBeLessThan(1e-6);
      const right = up.clone().cross(railTangent(t,branch)).normalize();
      for (const x of [-.6,.6]) {
        beam.set(pose.position.clone().addScaledVector(right,x).add(up),down);
        const hit = beam.intersectObject(steel)[0];
        expect(hit?.face?.normal.y).toBeGreaterThan(.95);
        expect(Math.abs(hit.distance-1)).toBeLessThan(.01);
      }
    }
  }
  disposeTree(world);
});
