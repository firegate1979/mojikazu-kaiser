// ホシノオー: an original giant of starlight. Navy body suit, pearl armour,
// gold trim, a star crown, one V-shaped visor and a two-tailed comet scarf.
import * as THREE from 'three';
import { PI, clamp, cyl, damp, disposeTree, ext, grp, lathe, lerp, mergeStatic, mesh, seg, type XYZ } from './geometry';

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
  const physical = (color: string, metalness: number, roughness: number, clearcoat = .6) =>
    new THREE.MeshPhysicalMaterial({ color, metalness, roughness, clearcoat, clearcoatRoughness: .22 });
  return {
    navy: physical('#2450dc', .22, .4, .5),
    deep: physical('#14256e', .25, .5, .3),
    pearl: physical('#fbfcff', .12, .24, .9),
    gold: Object.assign(physical('#ffc040', .5, .26, .5), { emissive: new THREE.Color('#a85a00'), emissiveIntensity: .32 }),
    visor: new THREE.MeshStandardMaterial({ color: '#c96a00', emissive: '#ff9d14', emissiveIntensity: 1.7, roughness: .2 }),
    core: new THREE.MeshStandardMaterial({ color: '#0a6fc4', emissive: '#19c4ff', emissiveIntensity: 1.6, roughness: .15 }),
    scarf: new THREE.MeshStandardMaterial({ color: '#ff7a2a', emissive: '#ff4a12', emissiveIntensity: .5, roughness: .55, side: THREE.DoubleSide }),
  };
}

type Curve = (phi: number) => number;
/** Armour that hugs a lathed body: a patch of the same surface, lifted slightly.
 * phi 0 is the front, positive towards the hero's left. */
function panel(profile: number[][], scale: [number, number], phi: [number, number], lo: Curve, hi: Curve, lift = .014, nx = 26, ny = 12) {
  const radius = (y: number) => {
    for (let i = 1; i < profile.length; i++) {
      const [r0, y0] = profile[i - 1], [r1, y1] = profile[i];
      if (y <= y1) { const t = seg(y, y0, y1); return lerp(r0, r1, t); }
    }
    return profile[profile.length - 1][0];
  };
  const smooth = (y: number) => (radius(y - .02) + 2 * radius(y) + radius(y + .02)) / 4;
  const position: number[] = [], index: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const a = lerp(phi[0], phi[1], i / nx), y = lerp(lo(a), hi(a), j / ny);
    // Round the rim down to the body so the plate has thickness.
    const rim = Math.min(1, Math.min(i, nx - i) / 1.5, Math.min(j, ny - j) / 1.2);
    const r = smooth(y) + lift * (rim < .01 ? -.35 : Math.sqrt(rim));
    position.push(Math.sin(a) * r * scale[0], y, Math.cos(a) * r * scale[1]);
    if (i < nx && j < ny) { const k = j * (nx + 1) + i; index.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(position.length / 3 * 2), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const ball = (r: number, w = 22, h = 16) => new THREE.SphereGeometry(r, w, h);

function buildHand(parent: THREE.Object3D, M: ReturnType<typeof materials>, s: number) {
  const fist = grp(parent, [0, -.1, 0], [0, 0, 0], 'fist');
  mesh(ball(.115), M.pearl, fist, [0, 0, 0], [0, 0, 0], [.92, 1, 1.05]);
  for (let i = 0; i < 4; i++)
    mesh(new THREE.CapsuleGeometry(.036, .07, 4, 8), M.pearl, fist, [-.075 + i * .05, -.07, .062], [.35, 0, 0]);
  mesh(new THREE.CapsuleGeometry(.036, .09, 4, 8), M.pearl, fist, [-s * .02, -.01, .115], [0, 0, PI / 2 - s * .3]);
  const palm = grp(parent, [0, -.1, 0], [0, 0, 0], 'palm');
  mesh(ball(.105), M.pearl, palm, [0, -.02, 0], [0, 0, 0], [.95, 1.15, .5]);
  for (let i = 0; i < 4; i++) {
    const len = [.13, .17, .165, .12][i];
    mesh(new THREE.CapsuleGeometry(.031, len, 4, 8), M.pearl, palm, [-.075 + i * .05, -.13 - len / 2, .004], [0, 0, (i - 1.5) * .035]);
  }
  mesh(new THREE.CapsuleGeometry(.033, .1, 4, 8), M.pearl, palm, [-s * .115, -.05, .035], [0, 0, -s * .55]);
  palm.visible = false;
  return { fist, palm };
}

/** Two cloth tails, solved in chest space so a dash streams them backwards. */
function buildScarf(parent: THREE.Object3D, material: THREE.Material) {
  const N = 18;
  const tails = [-1, 1].map(side => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const index: number[] = [];
    for (let i = 0; i < N; i++) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(index);
    const m = mesh(geo, material, parent, [side * .13, .78, -.2], [0, 0, 0], null, false);
    m.frustumCulled = false;
    m.userData.keep = true;
    return { geo, side };
  });
  return (time: number, wind: number) => {
    for (const { geo, side } of tails) {
      const pos = geo.attributes.position;
      let y = 0, z = 0, x = 0;
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const wave = Math.sin(time * (5 + wind * 5) - u * 6.5 + side) * u;
        const droop = clamp(1.15 - wind * 1.15, -.25, 1.15) * (.35 + u * .8);
        const width = .2 * (1 - u * .72) * (i ? 1 : .75);
        pos.setXYZ(i * 2, x - width, y + wave * .05, z);
        pos.setXYZ(i * 2 + 1, x + width, y - wave * .05, z);
        const step = 2.05 / N * (side > 0 ? 1 : .84);
        x += (side * .16 + wave * .3) * step;
        y -= Math.sin(droop) * step - wave * .32 * step;
        z -= Math.cos(droop) * step;
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    }
  };
}

export function Giant3D() {
  const root = new THREE.Group();
  root.name = 'giant';
  const M = materials();
  const body = grp(root, [0, THIGH + SHIN + SOLE, 0], [0, 0, 0], 'body');
  const J = {} as Record<GiantJoint, THREE.Group>;

  // Hips: narrow, with a gold belt.
  const hips = J.hips = grp(body, [0, 0, 0], [0, 0, 0], 'hips');
  mesh(lathe([[.001, -.2], [.17, -.17], [.285, -.03], [.3, .1], [.262, .2], [.001, .22]], 32), M.navy, hips, [0, 0, 0], [0, 0, 0], [1.08, 1, .82]);
  mesh(new THREE.TorusGeometry(.277, .034, 10, 40), M.gold, hips, [0, .15, 0], [PI / 2, 0, 0], [1.06, .82, 1]);
  mesh(ext(starShape(.12), .05, .012), M.gold, hips, [0, .15, .24]);
  mesh(ext([[-.13, .08], [.13, .08], [.07, -.17], [0, -.25], [-.07, -.17]], .05, .016), M.pearl, hips, [0, 0, .205], [.16, 0, 0]);

  // Waist and chest: a V-shaped torso under a swept breastplate.
  const waist = J.waist = grp(hips, [0, .18, 0], [0, 0, 0], 'waist');
  mesh(lathe([[.001, -.06], [.262, -.04], [.246, .08], [.268, .22], [.33, .36], [.001, .38]], 32), M.navy, waist, [0, 0, 0], [0, 0, 0], [1.04, 1, .78]);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
    mesh(ball(.092, 20, 14), M.navy, waist, [s * .078, .03 + i * .105, .167 + i * .012], [0, s * .22, 0], [.86, .6, .34]);
  const chest = J.chest = grp(waist, [0, .32, 0], [0, 0, 0], 'chest');
  const trunk = [[.001, -.04], [.3, 0], [.352, .1], [.405, .22], [.452, .34], [.468, .43], [.45, .53], [.36, .63], [.2, .71], [.001, .74]];
  const build: [number, number] = [1.12, .7];
  mesh(lathe(trunk, 40), M.navy, chest, [0, 0, 0], [0, 0, 0], [build[0], 1, build[1]]);
  // Pectorals and shoulder blades under one clean, wing-shaped breastplate.
  const wingLow = (a: number) => .17 + .3 * Math.pow(Math.abs(a) / 1.3, .8), wingHigh = (a: number) => .6 - .05 * Math.abs(a);
  mesh(panel(trunk, build, [-1.3, 1.3], a => wingLow(a) - .042, wingHigh, .022, 44, 16), M.gold, chest);
  mesh(panel(trunk, build, [-1.27, 1.27], wingLow, wingHigh, .042, 44, 16), M.pearl, chest);
  mesh(panel(trunk, build, [PI - 1, PI + 1], a => .2 + .2 * Math.abs(a - PI), a => .6 - .04 * Math.abs(a - PI), .034, 30, 14), M.pearl, chest);
  for (const s of [-1, 1]) mesh(ball(.2), M.navy, chest, [s * .33, .25, -.08], [0, 0, s * .3], [.7, 1.4, .82]);
  mesh(new THREE.TorusGeometry(.2, .062, 12, 32), M.scarf, chest, [0, .73, 0], [PI / 2 - .16, 0, 0], [1.12, .98, 1.25]);
  // Star core in a gold setting.
  mesh(cyl(.175, .2, .07, 5), M.gold, chest, [0, .4, .315], [PI / 2 - .04, PI, 0]);
  const core = mesh(ext(starShape(.135, .5), .07, .022), M.core, chest, [0, .4, .365], [-.04, 0, 0], null, false);
  core.userData.keep = true;
  const waveScarf = buildScarf(chest, M.scarf);

  // Head: smooth helmet, V visor, three-pointed crown swept backwards.
  mesh(cyl(.115, .15, .2, 20), M.deep, chest, [0, .79, .005]);
  const head = J.head = grp(chest, [0, .87, .015], [0, 0, 0], 'head');
  const skull = [[.001, -.035], [.075, -.03], [.128, .01], [.168, .08], [.194, .17], [.208, .26], [.203, .34], [.176, .415], [.122, .47], [.055, .5], [.001, .508]];
  const shape: [number, number] = [.94, 1.12];
  mesh(lathe(skull, 40), M.pearl, head, [0, 0, 0], [0, 0, 0], [shape[0], 1, shape[1]]);
  // A dark brow band, and one V of light wrapping from temple to temple.
  mesh(panel(skull, shape, [-1.34, 1.34], a => .148 + .07 * Math.abs(a), a => .292 + .072 * Math.abs(a), .008, 44, 10), M.deep, head);
  for (const s of [-1, 1]) {
    const eye = panel(skull, shape, s > 0 ? [.045, 1.2] : [-1.2, -.045],
      a => .178 + .092 * Math.abs(a) + .02 * Math.max(0, Math.abs(a) - .8), a => .236 + .125 * Math.sin(Math.min(1.35, Math.abs(a) * 1.25)), .021, 26, 8);
    mesh(eye, M.visor, head, [0, 0, 0], [0, 0, 0], null, false);
    // Cheek guard and ear jet.
    mesh(panel(skull, shape, s > 0 ? [.34, 1.42] : [-1.42, -.34], a => .015 + .05 * Math.abs(a), a => .1 + .075 * Math.abs(a), .02, 22, 8), M.pearl, head);
    mesh(cyl(.05, .068, .06, 24), M.gold, head, [s * .2, .235, -.02], [0, 0, -s * PI / 2]);
    mesh(cyl(.027, .027, .075, 16), M.core, head, [s * .205, .235, -.02], [0, 0, PI / 2], null, false);
    // Comet tails of the crown, swept back along the helmet.
    mesh(ext([[.02, -.045], [.15, -.03], [.34, .05], [.56, .2], [.34, .15], [.13, .085], [0, .05]], .03, .012), M.gold, head, [s * .175, .33, .06], [0, PI / 2 + s * .2, 0]);
    mesh(ext([[.02, -.03], [.12, -.03], [.27, .0], [.4, .08], [.24, .055], [.08, .035]], .026, .01), M.gold, head, [s * .19, .2, -.02], [0, PI / 2 + s * .24, 0]);
    mesh(ext([[0, .0], [s * .05, .012], [s * .2, .14], [s * .07, .1], [0, .085]], .03, .01), M.gold, head, [s * .028, .372, .172], [-.42, s * .5, 0]);
  }
  mesh(ext([[0, -.02], [.1, .035], [.26, .1], [.5, .19], [.3, .02], [.2, -.1], [.02, -.1]], .034, .014), M.gold, head, [0, .47, .1], [0, PI / 2, 0]);
  mesh(ext([[-.042, .02], [.042, .02], [.026, -.05], [0, -.066], [-.026, -.05]], .03, .01), M.gold, head, [0, .042, .163], [.42, 0, 0]);
  mesh(ext(starShape(.082, .5), .04, .012), M.core, head, [0, .39, .212], [-.42, 0, 0], null, false);

  const hands = {} as Record<'R' | 'L', ReturnType<typeof buildHand>>;
  for (const [k, s] of [['R', -1], ['L', 1]] as const) {
    const sh = J[`sh${k}`] = grp(chest, [s * .545, .5, 0], [0, 0, 0], 'sh' + k);
    mesh(ball(.185), M.navy, sh, [0, -.02, 0], [0, 0, 0], [1, 1.05, 1]);
    // Layered shoulder guard that follows the arm.
    mesh(new THREE.SphereGeometry(.232, 26, 14, 0, PI * 2, 0, PI * .5), M.pearl, sh, [s * .012, .0, 0], [0, 0, -s * .32], [1.02, .92, 1.03]);
    mesh(new THREE.TorusGeometry(.232, .023, 8, 36), M.gold, sh, [s * .012, 0, 0], [PI / 2, s * .32, 0], [1.02, 1.03, 1]);
    mesh(lathe([[.001, -.56], [.1, -.54], [.118, -.44], [.142, -.27], [.134, -.12], [.11, .02], [.001, .05]], 24), M.navy, sh);
    const el = J[`el${k}`] = grp(sh, [0, -.56, 0], [0, 0, 0], 'el' + k);
    mesh(ball(.112), M.deep, el);
    mesh(lathe([[.001, -.53], [.075, -.52], [.088, -.4], [.13, -.2], [.126, -.08], [.1, .01], [.001, .03]], 24), M.navy, el);
    // Flared gauntlet.
    mesh(lathe([[.1, -.51], [.112, -.47], [.142, -.25], [.168, -.13], [.15, -.115], [.12, -.24], [.09, -.5]], 28), M.pearl, el);
    mesh(new THREE.TorusGeometry(.107, .019, 8, 28), M.gold, el, [0, -.49, 0], [PI / 2, 0, 0]);
    mesh(ext([[-.035, -.13], [.035, -.13], [.05, .12], [0, .27], [-.05, .12]], .035, .012), M.gold, el, [s * .135, -.27, 0], [0, PI / 2, -s * .1]);
    const ha = J[`ha${k}`] = grp(el, [0, -.5, 0], [0, 0, 0], 'ha' + k);
    hands[k] = buildHand(ha, M, s);

    const le = J[`le${k}`] = grp(hips, [s * .168, -.06, 0], [0, 0, 0], 'le' + k);
    mesh(lathe([[.001, -THIGH], [.105, -.9], [.125, -.76], [.17, -.42], [.188, -.18], [.168, .02], [.001, .1]], 28), M.navy, le);
    mesh(ext([[-.03, -.3], [.045, -.34], [.06, .06], [.0, .16], [-.05, .06]], .03, .012), M.pearl, le, [s * .172, -.33, .0], [0, PI / 2, s * .045]);
    const kn = J[`kn${k}`] = grp(le, [0, -THIGH, 0], [0, 0, 0], 'kn' + k);
    mesh(ball(.122), M.deep, kn);
    mesh(ext([[-.075, -.06], [.075, -.06], [.098, .06], [0, .17], [-.098, .06]], .05, .02), M.gold, kn, [0, .01, .108], [-.05, 0, 0]);
    mesh(lathe([[.001, -SHIN], [.082, -.88], [.09, -.74], [.136, -.4], [.138, -.24], [.108, -.02], [.001, .04]], 28), M.navy, kn, [0, 0, -.012]);
    // Boot with a pointed shin.
    mesh(lathe([[.1, -.88], [.112, -.78], [.158, -.42], [.172, -.29], [.15, -.275], [.13, -.42], [.09, -.86]], 28), M.pearl, kn, [0, 0, -.01]);
    mesh(ext([[-.045, -.34], [.045, -.34], [.08, .06], [0, .22], [-.08, .06]], .05, .018), M.pearl, kn, [0, -.33, .132], [.07, 0, 0]);
    mesh(new THREE.TorusGeometry(.168, .018, 8, 30), M.gold, kn, [0, -.285, -.01], [PI / 2, 0, 0]);
    const an = J[`an${k}`] = grp(kn, [0, -SHIN, 0], [0, 0, 0], 'an' + k);
    mesh(ball(.112), M.pearl, an, [0, -.015, 0]);
    mesh(new THREE.CapsuleGeometry(.098, .23, 8, 18), M.pearl, an, [0, -.075, .1], [PI / 2 + .1, 0, 0], [1.02, 1, .82]);
    mesh(new THREE.CapsuleGeometry(.1, .25, 6, 16), M.gold, an, [0, -.13, .095], [PI / 2, 0, 0], [1.05, 1, .34]);
  }
  mergeStatic(root);
  root.traverse(o => { if (o.userData.keep) o.castShadow = false; });
  const shine = grp(chest, [0, .4, .62]);
  const coreLight = new THREE.PointLight('#5fe6ff', 0, 5, 2);
  shine.add(coreLight);

  const awake = new THREE.Color('#ff8a12'), calm = new THREE.Color('#19c4ff');
  let wind = 0;
  /**
   * @param speed joint response; strikes snap, the stance breathes
   * @param power 0..1 extra light (charging, finisher)
   */
  function update(time: number, dt: number, pose: GiantPose, speed: number, air: number, power: number, pinched: boolean) {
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
    wind = lerp(wind, air, damp(7, dt));
    waveScarf(time, wind);
    const beat = pinched ? Math.pow(Math.max(0, Math.sin(time * PI / .86)), 6) : .5 + .5 * Math.sin(time * 2.4);
    M.core.emissive.copy(calm).lerp(awake, pinched ? 1 : 0);
    M.core.emissiveIntensity = 1.5 + beat * (pinched ? 2.2 : .35) + power * 2.6;
    core.scale.setScalar(1 + beat * (pinched ? .16 : .02) + power * .22);
    M.visor.emissiveIntensity = 1.6 + power * 1.6 + (pinched ? beat * .8 : 0);
    M.scarf.emissiveIntensity = .5 + power * .9 + (pinched ? .6 : 0);
    coreLight.color.copy(M.core.emissive);
    coreLight.intensity = .6 + power * 7 + (pinched ? beat * 2.5 : 0);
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
