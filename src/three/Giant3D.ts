import * as THREE from 'three';
import { PI, cyl, damp, disposeTree, grp, lerp, mergeStatic, mesh, type XYZ } from './geometry';
import { satin, sculptHands, sculptMask, sculptSuit } from './GiantSculpt';

export type GiantJoint = 'hips' | 'waist' | 'chest' | 'head'
  | 'shR' | 'elR' | 'haR' | 'shL' | 'elL' | 'haL'
  | 'leR' | 'knR' | 'anR' | 'leL' | 'knL' | 'anL';
export type GiantPose = Partial<Record<GiantJoint, XYZ>> & { openR?: boolean; openL?: boolean };

/** Leg lengths. The frame plants the lower foot on the ground from these. */
export const THIGH = .92, SHIN = .9, SOLE = .17;

export const starShape = (r: number, inner = .46, points = 5) => Array.from({ length: points * 2 }, (_, i) => {
  const a = i * PI / points, k = i % 2 ? r * inner : r;
  return [k * Math.sin(a), k * Math.cos(a)];
});

function materials() {
  return {
    silver: satin(),
    dark: new THREE.MeshStandardMaterial({ color: '#363132', metalness: .35, roughness: .42 }),
    gold: new THREE.MeshPhysicalMaterial({ color: '#bb8d36', metalness: .53, roughness: .31, clearcoat: .28 }),
    visor: new THREE.MeshPhysicalMaterial({
      color: '#fff1d4', emissive: '#ffe8b4', emissiveIntensity: .6,
      roughness: .26, metalness: .02, clearcoat: .33,
    }),
    core: new THREE.MeshPhysicalMaterial({
      color: '#188be5', emissive: '#009cff', emissiveIntensity: 1.15,
      roughness: .1, metalness: .08, clearcoat: 1, clearcoatRoughness: .06,
    }),
  };
}

export function Giant3D() {
  const root = new THREE.Group();
  root.name = 'giant';
  const M = materials();
  const body = grp(root, [0, THIGH + SHIN + SOLE, 0], [0, 0, 0], 'body');
  const J = {} as Record<GiantJoint, THREE.Bone>;
  function joint(name: GiantJoint, parent: THREE.Object3D, position: XYZ) {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(...position);
    parent.add(bone);
    J[name] = bone;
    return bone;
  }
  const hips = joint('hips', body, [0, 0, 0]);
  const waist = joint('waist', hips, [0, .20, 0]);
  const chest = joint('chest', waist, [0, .30, 0]);
  const head = joint('head', chest, [0, .8, .015]);
  sculptMask(head, M);

  // Gold-ringed round dome Color Timer right in the center of the upper chest.
  const timerGroup = grp(chest, [0, .412, .264], [-.06, 0, 0], 'timer');
  mesh(new THREE.TorusGeometry(.102, .018, 14, 48), M.gold, timerGroup, [0, 0, .016]);
  mesh(cyl(.092, .092, .026, 36), M.dark, timerGroup, [0, 0, .006], [PI / 2, 0, 0]);
  const core = mesh(new THREE.SphereGeometry(.091, 40, 24, 0, PI * 2, 0, PI * .5), M.core,
    timerGroup, [0, 0, .014], [PI / 2, 0, 0], [1, .92, 1], false);
  core.userData.keep = true;

  const hands = {} as Record<'R' | 'L', ReturnType<typeof sculptHands>>;
  const arms: [THREE.Bone, THREE.Bone, THREE.Bone][] = [];
  const legs: [THREE.Bone, THREE.Bone, THREE.Bone][] = [];
  for (const [k, s] of [['R', -1], ['L', 1]] as const) {
    const sh = joint(`sh${k}`, chest, [s * .448, .46, -.012]);
    const el = joint(`el${k}`, sh, [0, -.56, 0]);
    const ha = joint(`ha${k}`, el, [0, -.5, 0]);
    const le = joint(`le${k}`, hips, [s * .169, -.045, 0]);
    const kn = joint(`kn${k}`, le, [0, -THIGH, 0]);
    const an = joint(`an${k}`, kn, [0, -SHIN, 0]);
    arms.push([sh, el, ha]);
    legs.push([le, kn, an]);
    hands[k] = sculptHands(ha, M.silver, s);
  }
  sculptSuit(body, Object.values(J), M.silver, hips, waist, chest, head, arms, legs);
  mergeStatic(root);
  root.traverse(o => { if (o.userData.keep) o.castShadow = false; });
  const shine = grp(chest, [0, .43, .62]);
  const coreLight = new THREE.PointLight('#5fe6ff', 0, 5, 2);
  shine.add(coreLight);

  const awake = new THREE.Color('#ff1c1c'), calm = new THREE.Color('#009cff');
  /**
   * @param speed joint response; strikes snap, the stance breathes
   * @param power 0..1 extra light (charging, finisher)
   */
  function update(time: number, dt: number, pose: GiantPose, speed: number, _air: number, power: number, pinched: boolean) {
    const k = damp(speed, dt);
    for (const name of Object.keys(J) as GiantJoint[]) {
      const target = pose[name] ?? [0, 0, 0];
      const r = J[name].rotation;
      r.set(lerp(r.x, target[0], k), lerp(r.y, target[1], k), lerp(r.z, target[2], k));
    }
    for (const [side, open] of [['R', !!pose.openR], ['L', !!pose.openL]] as const) {
      hands[side].fist.visible = !open;
      hands[side].palm.visible = open;
    }
    // Classic "ピコン、ピコン" blinking red colour timer in pinch mode.
    const blink = pinched ? (Math.sin(time * PI / .43) > -.1 ? 1 : .12) : .5 + .5 * Math.sin(time * 2.4);
    M.core.emissive.copy(calm).lerp(awake, pinched ? 1 : 0);
    M.core.emissiveIntensity = pinched
      ? .28 + blink * 2.4 + power * 1.4
      : .95 + blink * .25 + power * .85;
    core.scale.y = .92 + (pinched ? blink * .08 : blink * .018) + power * .1;
    M.visor.emissiveIntensity = .52 + power * .40 + (pinched ? blink * .15 : 0);
    coreLight.color.copy(M.core.emissive);
    coreLight.intensity = .35 + power * 2.6 + (pinched ? blink * 2.2 : 0);
  }
  /** Height that puts the lower sole on y = 0 in the current pose. */
  function plant() {
    root.updateMatrixWorld(true);
    const p = new THREE.Vector3();
    let low = Infinity;
    for (const an of [J.anR, J.anL]) low = Math.min(low, body.worldToLocal(an.getWorldPosition(p)).y);
    return -low + SOLE;
  }
  return { root, body, J, M, core, hands, update, plant, dispose: () => disposeTree(root) };
}
export type GiantRig = ReturnType<typeof Giant3D>;
