// Classic silver-and-crimson giant of light: streamlined suit, center head fin,
// glowing oval milky eyes, gold-ringed round chest dome timer (blue -> blinking red).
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
  const physical = (color: string, metalness: number, roughness: number, clearcoat = .8) =>
    new THREE.MeshPhysicalMaterial({ color, metalness, roughness, clearcoat, clearcoatRoughness: .18 });
  return {
    silver: Object.assign(physical('#e6ebf2', .36, .24, .9), { emissive: new THREE.Color('#8a9db8'), emissiveIntensity: .14 }),
    red: Object.assign(physical('#dc1e2a', .14, .28, .78), { emissive: new THREE.Color('#5c0710'), emissiveIntensity: .08 }),
    dark: new THREE.MeshStandardMaterial({ color: '#2b3340', metalness: .35, roughness: .42 }),
    gold: Object.assign(physical('#d49b1e', .55, .28, .6), { emissive: new THREE.Color('#4a2d00'), emissiveIntensity: .1 }),
    // Milky-white cream-yellow glowing oval eyes.
    visor: new THREE.MeshStandardMaterial({ color: '#fffdf2', emissive: '#fff0b3', emissiveIntensity: 1.45, roughness: .14 }),
    // Translucent-feel round dome colour timer (rich cyan-blue -> blinking crimson red).
    core: new THREE.MeshPhysicalMaterial({
      color: '#1999ff', emissive: '#009cff', emissiveIntensity: 1.15,
      roughness: .1, metalness: .08, clearcoat: 1, clearcoatRoughness: .06,
    }),
  };
}

type Curve = (phi: number) => number;
/** Suit pattern hugging a lathed body: a patch of the same surface, lifted slightly.
 * phi 0 is the front, positive towards the hero's left. */
function panel(profile: number[][], scale: [number, number], phi: [number, number], lo: Curve, hi: Curve, lift = .012, nx = 26, ny = 12) {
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
  const fist = grp(parent, [0, -.095, 0], [0, 0, 0], 'fist');
  mesh(ball(.108), M.red, fist, [0, 0, 0], [0, 0, 0], [.92, 1, 1.04]);
  for (let i = 0; i < 4; i++)
    mesh(new THREE.CapsuleGeometry(.034, .068, 4, 8), M.red, fist, [-.07 + i * .047, -.068, .058], [.35, 0, 0]);
  mesh(new THREE.CapsuleGeometry(.034, .085, 4, 8), M.red, fist, [-s * .02, -.01, .11], [0, 0, PI / 2 - s * .3]);

  // Open chop hand (手刀): flat, sleek blade-like palm and tightly aligned fingers.
  const palm = grp(parent, [0, -.095, 0], [0, 0, 0], 'palm');
  mesh(ball(.1), M.red, palm, [0, -.02, 0], [0, 0, 0], [.96, 1.18, .44]);
  for (let i = 0; i < 4; i++) {
    const len = [.135, .18, .175, .125][i];
    mesh(new THREE.CapsuleGeometry(.03, len, 4, 8), M.red, palm, [-.068 + i * .045, -.125 - len / 2, .003], [0, 0, (i - 1.5) * .018]);
  }
  mesh(new THREE.CapsuleGeometry(.031, .098, 4, 8), M.red, palm, [-s * .108, -.05, .025], [0, 0, -s * .42]);
  palm.visible = false;
  return { fist, palm };
}

export function Giant3D() {
  const root = new THREE.Group();
  root.name = 'giant';
  const M = materials();
  const body = grp(root, [0, THIGH + SHIN + SOLE, 0], [0, 0, 0], 'body');
  const J = {} as Record<GiantJoint, THREE.Group>;

  // Hips: streamlined silver pelvis wrapped in classic crimson red trunks.
  const hips = J.hips = grp(body, [0, 0, 0], [0, 0, 0], 'hips');
  const hipProf = [[.001, -.2], [.17, -.17], [.285, -.03], [.3, .1], [.262, .2], [.001, .22]];
  const hipScale: [number, number] = [1.08, .82];
  mesh(lathe(hipProf, 34), M.silver, hips, [0, 0, 0], [0, 0, 0], [hipScale[0], 1, hipScale[1]]);
  // Classic red briefs band around front, sides, and back.
  mesh(panel(hipProf, hipScale, [-PI, PI], a => {
    const f = Math.abs(Math.cos(a));
    return lerp(-.15, -.06, f * f);
  }, a => {
    const f = Math.abs(Math.sin(a));
    return lerp(.06, .19, f * f);
  }, .012, 42, 12), M.red, hips);
  // Subtle silver front-belt V crest at the waist center.
  mesh(panel(hipProf, hipScale, [-.38, .38], () => .01, a => .16 - Math.abs(a) * .22, .018, 12, 6), M.silver, hips);

  // Waist: athletic silver torso with sweeping crimson red flank lines.
  const waist = J.waist = grp(hips, [0, .18, 0], [0, 0, 0], 'waist');
  const waistProf = [[.001, -.06], [.262, -.04], [.248, .08], [.272, .22], [.336, .36], [.001, .38]];
  const waistScale: [number, number] = [1.04, .78];
  mesh(lathe(waistProf, 34), M.silver, waist, [0, 0, 0], [0, 0, 0], [waistScale[0], 1, waistScale[1]]);
  // Subtle muscular abs contour.
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
    mesh(ball(.088, 18, 12), M.silver, waist, [s * .072, .035 + i * .102, .162 + i * .012], [0, s * .2, 0], [.84, .58, .26]);
  // Classic red side stripes curving up from hips to chest flanks.
  for (const s of [-1, 1]) {
    mesh(panel(waistProf, waistScale, s > 0 ? [.62, 2.52] : [-2.52, -.62],
      () => -.04, a => {
        const d = Math.abs(Math.abs(a) - PI / 2);
        return clamp(.36 - d * .12, .18, .36);
      }, .011, 18, 8), M.red, waist);
  }

  // Chest: broad V-tapered silver upper body with classic red shoulder/pectoral pattern.
  const chest = J.chest = grp(waist, [0, .32, 0], [0, 0, 0], 'chest');
  const trunk = [[.001, -.04], [.3, 0], [.354, .1], [.408, .22], [.454, .34], [.47, .44], [.448, .54], [.355, .64], [.195, .715], [.001, .74]];
  const build: [number, number] = [1.13, .71];
  mesh(lathe(trunk, 42), M.silver, chest, [0, 0, 0], [0, 0, 0], [build[0], 1, build[1]]);
  // Subtle pectoral definition in bright silver.
  for (const s of [-1, 1])
    mesh(ball(.19, 20, 14), M.silver, chest, [s * .175, .41, .21], [0, s * .2, 0], [1.15, .72, .45]);

  // Iconic curved crimson red chest-to-shoulder pattern (front): wraps over pectorals & shoulders,
  // leaving a crisp bright silver lower torso and central neck-to-sternum area.
  const frontRedLo = (a: number) => {
    const abs = Math.abs(a);
    if (abs < .42) return .51 + abs * .08;
    return lerp(.54, .12, seg(abs, .42, 1.35)) + Math.max(0, abs - 1.35) * .06;
  };
  const frontRedHi = (a: number) => .69 - Math.pow(Math.min(1, Math.abs(a) / 1.5), 1.4) * .08;
  mesh(panel(trunk, build, [-1.52, 1.52], frontRedLo, frontRedHi, .015, 48, 14), M.red, chest);
  // Crisp lower red flank accents joining the waist stripes seamlessly.
  for (const s of [-1, 1]) {
    mesh(panel(trunk, build, s > 0 ? [.92, 2.22] : [-2.22, -.92],
      () => -.02, () => .42, .012, 18, 10), M.red, chest);
  }
  // Classic curved crimson red back pattern wrapping shoulders and upper lats.
  mesh(panel(trunk, build, [PI - 1.52, PI + 1.52],
    a => {
      const d = Math.abs(a - PI);
      return d < .32 ? .52 : lerp(.5, .14, seg(d, .32, 1.25));
    },
    a => .69 - Math.pow(Math.min(1, Math.abs(a - PI) / 1.5), 1.4) * .08,
    .015, 40, 12), M.red, chest);

  // Subtle dorsal/shoulder blades.
  for (const s of [-1, 1])
    mesh(ball(.185, 16, 12), M.silver, chest, [s * .32, .27, -.08], [0, 0, s * .28], [.68, 1.32, .76]);

  // Gold-ringed round dome Color Timer right in the center of the upper chest.
  const timerGroup = grp(chest, [0, .43, .312], [-.06, 0, 0], 'timer');
  mesh(new THREE.TorusGeometry(.112, .024, 14, 36), M.gold, timerGroup, [0, 0, .016]);
  mesh(cyl(.096, .096, .024, 28), M.dark, timerGroup, [0, 0, .006], [PI / 2, 0, 0]);
  const core = mesh(new THREE.SphereGeometry(.094, 28, 18, 0, PI * 2, 0, PI * .5), M.core,
    timerGroup, [0, 0, .014], [PI / 2, 0, 0], [1, .92, 1], false);
  core.userData.keep = true;

  // Clean silver neck (no scarf!).
  mesh(cyl(.118, .155, .21, 22), M.silver, chest, [0, .79, .005]);

  // Head: smooth egg-shaped silver mask, single vertical center fin (トサカ),
  // large milky-white glowing oval eyes, vertical silver ear pieces, crisp mouth line.
  const head = J.head = grp(chest, [0, .875, .015], [0, 0, 0], 'head');
  const skull = [[.001, -.035], [.078, -.03], [.13, .01], [.172, .085], [.196, .18], [.21, .27], [.204, .35], [.174, .425], [.118, .48], [.05, .51], [.001, .518]];
  const shape: [number, number] = [.91, 1.14];
  mesh(lathe(skull, 42), M.silver, head, [0, 0, 0], [0, 0, 0], [shape[0], 1, shape[1]]);

  // Single vertical center fin (トサカ) running smoothly from forehead over crown to back of head.
  const finPts = [
    [0, -.19], [.13, -.14], [.21, .02], [.225, .14], [.195, .25],
    [.11, .31], [-.04, .295], [-.18, .21], [-.24, .06], [-.23, -.1], [-.16, -.19],
  ];
  mesh(ext(finPts, .022, .008, 3), M.silver, head, [0, .285, .01], [0, PI / 2, 0]);
  // Subtle ridge flanking the front base of the fin for sharp mask definition.
  mesh(ext([[-.014, .08], [.014, .08], [.01, .22], [0, .25], [-.01, .22]], .018, .003), M.silver, head, [0, .24, .21], [-.25, 0, 0]);

  // Large oval/almond milky-white glowing eyes tilted slightly upward toward the temples.
  for (const s of [-1, 1]) {
    // Dark recessed rim so the milky-white oval pops crisply against bright silver.
    mesh(ball(.078, 22, 16), M.dark, head, [s * .078, .232, .178], [-.06, s * .42, s * .34], [1.24, .92, .42], false);
    mesh(ball(.073, 24, 18), M.visor, head, [s * .08, .232, .188], [-.06, s * .42, s * .34], [1.18, .84, .46], false);
    // Vertical elongated sleek silver ear piece on each side.
    mesh(ext([[-.036, -.11], [.036, -.11], [.046, .08], [0, .145], [-.046, .08]], .048, .012, 2), M.silver,
      head, [s * .186, .22, -.02], [0, s * PI / 2, 0]);
    mesh(ext([[-.016, -.075], [.016, -.075], [.022, .055], [0, .09], [-.022, .055]], .056, .005, 1), M.dark,
      head, [s * .19, .22, -.02], [0, s * PI / 2, 0]);
  }
  // Subtle sculpted nose ridge and crisp thin mouth seam.
  mesh(ext([[-.016, -.01], [.016, -.01], [.009, .09], [0, .12], [-.009, .09]], .032, .009), M.silver, head, [0, .125, .206], [-.2, 0, 0]);
  mesh(new THREE.BoxGeometry(.078, .006, .014), M.dark, head, [0, .082, .209], [.12, 0, 0]);
  mesh(new THREE.BoxGeometry(.084, .01, .018), M.silver, head, [0, .071, .205], [.14, 0, 0]);

  const hands = {} as Record<'R' | 'L', ReturnType<typeof buildHand>>;
  for (const [k, s] of [['R', -1], ['L', 1]] as const) {
    // Streamlined shoulder cap (red outer curve flowing into silver upper arm).
    const sh = J[`sh${k}`] = grp(chest, [s * .54, .5, 0], [0, 0, 0], 'sh' + k);
    mesh(ball(.188), M.red, sh, [0, -.01, 0], [0, 0, 0], [1.02, 1.04, 1.02]);
    mesh(lathe([[.001, -.56], [.1, -.54], [.118, -.44], [.142, -.27], [.136, -.12], [.11, .02], [.001, .05]], 26), M.silver, sh);
    // Clean red shoulder cuff blending down onto the upper bicep.
    mesh(lathe([[.136, -.15], [.142, -.11], [.126, .02], [.001, .05]], 24), M.red, sh);

    const el = J[`el${k}`] = grp(sh, [0, -.56, 0], [0, 0, 0], 'el' + k);
    mesh(ball(.108), M.silver, el);
    // Forearm: silver near elbow, crisp crimson red glove from mid-forearm to wrist!
    mesh(lathe([[.098, -.28], [.116, -.22], [.126, -.08], [.1, .01], [.001, .03]], 24), M.silver, el);
    mesh(lathe([[.001, -.53], [.078, -.52], [.092, -.4], [.118, -.25], [.114, -.21], [.095, -.28]], 26), M.red, el);
    mesh(new THREE.TorusGeometry(.113, .01, 8, 26), M.red, el, [0, -.25, 0], [PI / 2, 0, 0]);
    const ha = J[`ha${k}`] = grp(el, [0, -.5, 0], [0, 0, 0], 'ha' + k);
    hands[k] = buildHand(ha, M, s);

    // Thigh: sleek silver with a tapering crimson red stripe down the outer side.
    const le = J[`le${k}`] = grp(hips, [s * .168, -.06, 0], [0, 0, 0], 'le' + k);
    const thighProf = [[.001, -THIGH], [.106, -.9], [.126, -.76], [.172, -.42], [.19, -.18], [.168, .02], [.001, .1]];
    mesh(lathe(thighProf, 30), M.silver, le);
    mesh(panel(thighProf, [1, 1], s > 0 ? [PI / 2 - .42, PI / 2 + .42] : [-PI / 2 - .42, -PI / 2 + .42],
      a => {
        const d = Math.abs(Math.abs(a) - PI / 2);
        return lerp(-.74, -.26, clamp(d / .42, 0, 1));
      },
      () => .02, .009, 14, 10), M.red, le);

    // Knee: smooth athletic silver joint.
    const kn = J[`kn${k}`] = grp(le, [0, -THIGH, 0], [0, 0, 0], 'kn' + k);
    mesh(ball(.118), M.silver, kn);
    // Shin / Boot: silver upper knee curving sharply into classic crimson red boots!
    mesh(lathe([[.128, -.28], [.136, -.18], [.108, -.02], [.001, .04]], 26), M.silver, kn, [0, 0, -.01]);
    mesh(lathe([[.001, -SHIN], [.084, -.88], [.092, -.74], [.138, -.4], [.14, -.24], [.126, -.23]], 28), M.red, kn, [0, 0, -.01]);
    mesh(new THREE.TorusGeometry(.134, .012, 8, 28), M.red, kn, [0, -.245, -.01], [PI / 2, 0, 0]);

    // Foot: sleek crimson red boot.
    const an = J[`an${k}`] = grp(kn, [0, -SHIN, 0], [0, 0, 0], 'an' + k);
    mesh(ball(.108), M.red, an, [0, -.015, 0]);
    mesh(new THREE.CapsuleGeometry(.096, .23, 8, 18), M.red, an, [0, -.075, .1], [PI / 2 + .1, 0, 0], [1.02, 1, .8]);
    mesh(new THREE.CapsuleGeometry(.098, .24, 6, 16), M.dark, an, [0, -.13, .095], [PI / 2, 0, 0], [1.02, 1, .3]);
  }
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
    core.scale.setScalar(1 + (pinched ? blink * .08 : blink * .018) + power * .1);
    M.visor.emissiveIntensity = 1.4 + power * .75 + (pinched ? blink * .25 : 0);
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
