import { titanBody } from './Titan3D';
import type { TitanId } from '../game/titan';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  grp,
  mesh,
  lathe,
  ext,
  glowMat,
  disposeTree,
  mergeStatic,
  lerp,
  ease,
  easeOut,
  seg,
  damp,
  PI,
  TAU,
  type XYZ,
} from './geometry';
import type { Element, KaijuSpec, Rig } from '../game/kaiju';
import { age, awake, sceneTime, warningTime, type Enemy } from '../game/enemyAI';

import { EL } from '../game/kaiju';
function starTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  if (!x) return null;
  x.fillStyle = '#000';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 220; i++) {
    const r = Math.random() < 0.1 ? 2.2 : Math.random() * 1.2 + 0.4;
    x.fillStyle = ['#ffffff', '#ffe9a8', '#bfe6ff', '#e0b8ff'][i % 4];
    x.beginPath();
    x.arc(Math.random() * 256, Math.random() * 256, r, 0, TAU);
    x.fill();
  }
  const g = x.createRadialGradient(80, 90, 0, 80, 90, 90);
  g.addColorStop(0, 'rgba(160,90,255,.35)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  const starTex = new THREE.CanvasTexture(c);
  starTex.colorSpace = THREE.SRGBColorSpace;
  starTex.wrapS = starTex.wrapT = THREE.RepeatWrapping;
  starTex.repeat.set(2, 2);
  return starTex;
}
function makeMats(el: Element) {
  const E = EL[el];
  const std = (color: string, o: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: E.rough, metalness: E.metal ?? 0.12, emissive: '#000', ...o });
  const m = {
    skin: std(E.skin),
    plate: std(E.plate, { metalness: Math.max(0.35, E.metal ?? 0), roughness: 0.32 }),
    belly: std(E.belly, { roughness: 0.6, metalness: 0.05 }),
    horn: new THREE.MeshPhysicalMaterial({
      color: E.horn,
      roughness: 0.22,
      metalness: el === 'dark' || el === 'cosmic' ? 0.48 : 0.25,
      clearcoat: 1,
      emissive: '#000',
    }),
    dark: new THREE.MeshStandardMaterial({ color: '#120a1c', roughness: 0.35, metalness: 0.2 }),
    white: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.12, clearcoat: 1 }),
    eye: new THREE.MeshStandardMaterial({ color: '#000', emissive: E.eye, emissiveIntensity: 5 }),
    glow: new THREE.MeshStandardMaterial({ color: '#000', emissive: E.glow, emissiveIntensity: 2.4 }),
    glow2: new THREE.MeshStandardMaterial({ color: '#000', emissive: E.glow2, emissiveIntensity: 2.4 }),
  };
  const crystal = new THREE.MeshPhysicalMaterial({
    color: '#c8f6ff',
    emissive: '#3fcfff',
    emissiveIntensity: 0.9,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1,
  });
  const membrane = new THREE.MeshStandardMaterial({
    color: E.skin,
    emissive: E.glow,
    emissiveIntensity: 0.28,
    roughness: 0.7,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  if (el === 'cosmic') {
    m.skin.emissiveMap = starTexture();
    if (m.skin.emissiveMap) m.skin.emissive.set('#ffffff');
    m.skin.emissiveIntensity = 1.3;
  }
  const flashable = [m.skin, m.plate, m.belly, m.horn].map((mat) => ({
    mat,
    e: mat.emissive.clone(),
    k: mat.emissiveIntensity,
  }));
  return { ...m, flashable, crystal, membrane };
}

/* ================= 多関節リグ（アーキタイプ × 属性 × ボスフォーム） ================= */
const sph = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 4, 10);
const cone = (r: number, h: number, n = 12) => new THREE.ConeGeometry(r, h, n);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const cyl = (a: number, b: number, h: number, n = 18) => new THREE.CylinderGeometry(a, b, h, n);
const oct = (r: number) => new THREE.OctahedronGeometry(r);
const tor = (R: number, r: number, arc = TAU) => new THREE.TorusGeometry(R, r, 6, 32, arc);
const M = mesh;
type Group = THREE.Group;
type Std = THREE.MeshStandardMaterial;
type Model = {
  card: number;
  type: Rig;
  el: Element;
  J: Record<string, Group>;
  anchors: Record<string, Group>;
  g: Group;
  pivot: Group;
  hover: Group;
  hoverBase: number;
  lieAxis: 'x' | 'z';
  lift: number;
  base: number;
  m: ReturnType<typeof makeMats>;
  fins: Std[];
  x: {
    core?: THREE.Mesh;
    doors?: Group[];
    flames?: THREE.Object3D[];
    eye?: THREE.Mesh;
    pods?: { lid: Group; muzzles: Group[] }[];
    foreR?: Group;
    foreL?: Group;
    crown?: Group;
    rings?: THREE.Mesh[];
    shards?: THREE.InstancedMesh;
    halo?: Group;
    cores?: Std[];
  };
};
function jt(k: Model, parent: Group, name: string, p: XYZ, r: XYZ = [0, 0, 0]) {
  const g = grp(parent, p, r, name);
  g.userData.rest = g.rotation.clone();
  k.J[name] = g;
  return g;
}
const SIDES = [
  [1, 'L'],
  [-1, 'R'],
] as const;

function buildBiped(k: Model) {
  const { m } = k;
  const hips = jt(k, k.hover, 'hips', [0, 1.95, 0]);
  M(sph(0.95), m.skin, hips, [0, 0.05, -0.05], [0, 0, 0], [1.15, 0.85, 1.05]);
  const spine = jt(k, hips, 'spine', [0, 0.35, 0]);
  const chest = jt(k, spine, 'chest', [0, 0.85, 0.05]);
  M(sph(1.12), m.skin, chest, [0, 0, 0], [0, 0, 0], [1.02, 1.22, 0.95]);
  M(sph(1), m.belly, chest, [0, -0.2, 0.52], [0, 0, 0], [0.8, 1.02, 0.52]);
  for (let i = 0; i < 5; i++) {
    const dy = -0.75 + i * 0.3,
      f = Math.sqrt(Math.max(0.05, 1 - (dy / 1.02) ** 2)) * 1.02;
    M(tor(1, 0.035, PI), m.plate, chest, [0, -0.2 + dy, 0.52], [PI / 2, 0, 0], [0.8 * f, 0.52 * f, 1]);
  }
  // マグマの ひび（光る帯）
  for (const [s] of SIDES)
    for (let i = 0; i < 2; i++)
      M(
        tor(0.5, 0.045),
        m.glow,
        chest,
        [s * 0.55, 0.45 - i * 0.55, 0.5 - i * 0.05],
        [0.2, s * 0.6, 0.4 * s],
        [0.5, 0.25, 1],
      );
  const neck = jt(k, chest, 'neck', [0, 1.0, 0.25], [0.15, 0, 0]);
  M(cap(0.42, 0.35), m.skin, neck, [0, 0.15, 0.02]);
  const head = jt(k, neck, 'head', [0, 0.52, 0.2], [-0.15, 0, 0]);
  M(sph(0.72), m.skin, head, [0, 0.1, 0], [0, 0, 0], [1, 0.86, 1.08]);
  M(sph(0.55), m.skin, head, [0, -0.04, 0.55], [0, 0, 0], [0.85, 0.6, 0.95]);
  for (const [s] of SIDES) {
    M(sph(0.2), m.white, head, [s * 0.36, 0.3, 0.52]);
    const pupil = M(sph(0.12), m.eye, head, [s * 0.38, 0.31, 0.66]);
    pupil.castShadow = false;
    M(box(0.36, 0.08, 0.16), m.plate, head, [s * 0.36, 0.52, 0.52], [-0.2, 0, s * -0.32]);
    const hornG = grp(head, [s * 0.42, 0.55, -0.05], [-0.35, 0, s * -0.5]);
    if (k.el === 'mist' || k.el === 'leaf') hornG.scale.y = 0.42;
    M(
      lathe(
        [
          [0.17, 0],
          [0.14, 0.3],
          [0.08, 0.62],
          [0, 0.85],
        ],
        14,
      ),
      m.horn,
      hornG,
    );
    M(cone(0.05, 0.16, 8), m.white, head, [s * 0.22, -0.3, 0.98], [PI, 0, 0]);
  }
  M(
    lathe(
      [
        [0.12, 0],
        [0.06, 0.2],
        [0, 0.32],
      ],
      10,
    ),
    m.horn,
    head,
    [0, 0.22, 1.0],
    [1.2, 0, 0],
  );
  const jaw = jt(k, head, 'jaw', [0, -0.26, 0.25]);
  M(sph(0.5), m.skin, jaw, [0, -0.08, 0.34], [0, 0, 0], [0.78, 0.34, 0.95]);
  M(sph(0.42), m.dark, jaw, [0, 0.0, 0.36], [0, 0, 0], [0.7, 0.2, 0.85]);
  k.anchors.mouth = grp(head, [0, -0.26, 1.1]);
  // 背びれ（必殺技チャージで しっぽ → 頭 の順に光る）
  const fins: Std[] = [];
  const fin = (parent: Group, p: XYZ, tilt: number, size: number) => {
    if (k.card === 4) {
      M(oct(size), m.crystal, parent, p, [tilt, 0, 0], [0.45, 1.55, 0.52]);
      return;
    }
    if (k.card !== 19) return;
    const mat = new THREE.MeshStandardMaterial({
      color: EL[k.el].plate,
      emissive: EL[k.el].glow,
      emissiveIntensity: 0.6,
      roughness: 0.4,
    });
    M(
      ext(
        [
          [-0.36, 0],
          [0.36, 0],
          [0.05, 0.85],
          [-0.05, 0.85],
        ],
        0.09,
        0.02,
      ),
      mat,
      parent,
      p,
      [tilt, PI / 2, 0],
      size,
    );
    fins.push(mat);
  };
  // tail
  let parent = hips,
    pos: XYZ = [0, -0.05, -0.85];
  const tailFins: Parameters<typeof fin>[] = [];
  for (let i = 0; i < 6; i++) {
    const r = 0.56 - i * 0.075;
    const segG = jt(k, parent, 'tail' + i, pos, [i ? -0.1 : -0.32, 0, 0]);
    M(sph(r), m.skin, segG, [0, 0, -r * 0.7], [0, 0, 0], [1, 0.9, 1.35]);
    if (i < 5) tailFins.push([segG, [0, r * 0.75, -r * 0.6], -0.5, 0.45 - i * 0.06]);
    parent = segG;
    pos = [0, 0, -r * 1.3];
  }
  M(cone(0.16, 0.6), m.glow2, parent, [0, 0, -0.45], [-PI / 2, 0, 0]);
  for (const f of tailFins.reverse()) fin(...f);
  fin(hips, [0, 0.62, -0.7], -0.9, 0.6);
  fin(chest, [0, 0.45, -0.82], -0.75, 0.75);
  fin(chest, [0, 1.0, -0.6], -0.5, 0.7);
  fin(neck, [0, 0.35, -0.32], -0.25, 0.5);
  k.fins = fins; // 0 = しっぽの先
  for (const [s, L] of SIDES) {
    const sh = jt(k, chest, 'sh' + L, [s * 1.02, 0.35, 0.12], [-0.25, 0, s * 0.35]);
    M(sph(0.36), m.skin, sh);
    M(cap(0.27, 0.55), m.skin, sh, [0, -0.45, 0]);
    const el = jt(k, sh, 'el' + L, [0, -0.85, 0], [-0.7, 0, 0]);
    M(cap(0.24, 0.45), m.skin, el, [0, -0.35, 0]);
    M(tor(0.26, 0.04), m.glow, el, [0, -0.3, 0], [PI / 2, 0, 0]);
    M(sph(0.26), m.skin, el, [0, -0.72, 0.03], [0, 0, 0], [1, 0.8, 1]);
    for (let c = -1; c <= 1; c++) M(cone(0.06, 0.26, 8), m.horn, el, [c * 0.12, -0.92, 0.12], [PI - 0.5, 0, 0]);
    const hip = jt(k, hips, 'hip' + L, [s * 0.62, -0.15, 0], [-0.15, 0, 0]);
    M(sph(0.5), m.skin, hip, [0, -0.3, 0], [0, 0, 0], [1, 1.2, 1.05]);
    const kn = jt(k, hip, 'kn' + L, [0, -0.75, 0.08], [0.3, 0, 0]);
    M(cap(0.32, 0.4), m.skin, kn, [0, -0.3, 0]);
    M(tor(0.34, 0.045), m.glow, kn, [0, -0.15, 0], [PI / 2, 0, 0]);
    const an = jt(k, kn, 'an' + L, [0, -0.68, 0], [-0.15, 0, 0]);
    M(sph(0.4), m.skin, an, [0, -0.1, 0.22], [0, 0, 0], [1.05, 0.5, 1.4]);
    for (let c = -1; c <= 1; c++) M(cone(0.07, 0.24, 8), m.white, an, [c * 0.17, -0.14, 0.72], [PI / 2, 0, 0]);
  }
  k.anchors.src = k.anchors.mouth;
  Object.assign(k, { hoverBase: 0, lieAxis: 'z', lift: 1.15 });
}

function buildWyvern(k: Model) {
  const { m } = k;
  const hips = jt(k, k.hover, 'hips', [0, 0, -0.3]);
  M(sph(0.75), m.skin, hips, [0, 0, -0.1], [0, 0, 0], [0.95, 0.85, 1.3]);
  const chest = jt(k, hips, 'chest', [0, 0.15, 0.75]);
  M(sph(0.8), m.skin, chest, [0, 0.05, 0.1], [0, 0, 0], [1, 0.95, 1.1]);
  M(sph(0.7), m.plate, chest, [0, -0.22, 0.38], [0, 0, 0], [0.72, 0.68, 0.6]);
  const neck = jt(k, chest, 'neck', [0, 0.45, 0.6], [0.5, 0, 0]);
  M(cap(0.3, 0.45), m.skin, neck, [0, 0.3, 0]);
  const neck2 = jt(k, neck, 'neck2', [0, 0.65, 0], [-0.2, 0, 0]);
  M(cap(0.26, 0.35), m.skin, neck2, [0, 0.25, 0]);
  const head = jt(k, neck2, 'head', [0, 0.55, 0], [-0.3, 0, 0]);
  M(sph(0.42), m.skin, head, [0, 0.05, 0], [0, 0, 0], [0.92, 0.8, 1.1]);
  M(sph(0.36), m.skin, head, [0, -0.02, 0.42], [0, 0, 0], [0.8, 0.6, 1.25]);
  for (const [s] of SIDES) {
    M(sph(0.13), m.white, head, [s * 0.24, 0.16, 0.3]);
    const pupil = M(sph(0.08), m.eye, head, [s * 0.26, 0.17, 0.39]);
    pupil.castShadow = false;
    const bolt = ext(
      [
        [0, 0],
        [0.13, 0],
        [0.06, 0.26],
        [0.2, 0.26],
        [-0.04, 0.7],
        [0.03, 0.38],
        [-0.1, 0.38],
      ],
      0.05,
      0.015,
    );
    if (k.card === 14) M(bolt, m.glow2, head, [s * 0.22, 0.28, -0.12], [-1.15, s * 0.25, s * -0.2]);
  }
  const jaw = jt(k, head, 'jaw', [0, -0.15, 0.1]);
  M(sph(0.32), m.skin, jaw, [0, -0.05, 0.34], [0, 0, 0], [0.72, 0.3, 1.15]);
  k.anchors.mouth = grp(head, [0, -0.1, 0.92]);
  for (let i = 0; i < 4; i++)
    M(
      cone(0.09, 0.32, 8),
      m.glow2,
      i < 2 ? chest : hips,
      [0, i < 2 ? 0.75 - i * 0.1 : 0.62, i < 2 ? -0.1 - i * 0.45 : 0.1 - (i - 2) * 0.5],
      [-0.4, 0, 0],
    );
  for (const [s, L] of SIDES) {
    const wing = jt(k, chest, 'wing' + L, [s * 0.55, 0.45, -0.05], [-0.25, 0, s * 0.6]);
    M(cap(0.09, 1.3), m.plate, wing, [s * 0.75, 0.1, 0], [0, 0, (-s * PI) / 2]);
    const tip = jt(k, wing, 'wingT' + L, [s * 1.5, 0.15, 0]);
    M(sph(0.13), m.plate, tip);
    for (let f = 0; f < 3; f++) {
      const ang = -0.25 - f * 0.45;
      const len = 1.6 - f * 0.25;
      M(
        cap(0.05, len),
        m.glow,
        tip,
        [s * Math.cos(ang) * len * 0.5, 0, Math.sin(ang) * len * 0.5],
        [0, -s * ang, (-s * PI) / 2],
      );
    }
    const inner = ext(
      [
        [0, 0.22],
        [s * 1.55, 0.26],
        [s * 1.45, -0.55],
        [s * 0.95, -0.95],
        [s * 0.4, -1.05],
        [0, -0.7],
      ],
      0.03,
      0.01,
      1,
    );
    const im = M(inner, m.membrane, wing, [0, 0, 0], [PI / 2, 0, 0]);
    im.castShadow = true;
    const outer = ext(
      [
        [0, 0.22],
        [s * 1.55, -0.38],
        [s * 1.25, -0.95],
        [s * 0.6, -1.25],
        [0, -0.6],
      ],
      0.03,
      0.01,
      1,
    );
    M(outer, m.membrane, tip, [0, 0, 0], [PI / 2, 0, 0]);
    const hip = jt(k, hips, 'hip' + L, [s * 0.42, -0.45, -0.05], [0.35, 0, 0]);
    M(cap(0.2, 0.35), m.skin, hip, [0, -0.25, 0]);
    const kn = jt(k, hip, 'kn' + L, [0, -0.55, 0], [-0.6, 0, 0]);
    M(cap(0.14, 0.3), m.skin, kn, [0, -0.2, 0]);
    for (let c = -1; c <= 1; c++) M(cone(0.05, 0.22, 8), m.horn, kn, [c * 0.09, -0.48, 0.1], [PI - 0.7, 0, 0]);
  }
  let parent = hips,
    pos: XYZ = [0, -0.05, -0.9];
  for (let i = 0; i < 7; i++) {
    const r = 0.32 - i * 0.032;
    const segG = jt(k, parent, 'tail' + i, pos, [i ? 0.05 : -0.15, 0, 0]);
    M(sph(r), m.skin, segG, [0, 0, -r * 0.8], [0, 0, 0], [1, 0.9, 1.5]);
    parent = segG;
    pos = [0, 0, -r * 1.6];
  }
  if (k.card === 14)
    M(
      ext(
        [
          [0, 0],
          [0.18, 0.05],
          [0.05, 0.3],
          [0.28, 0.35],
          [-0.05, 0.85],
          [0.02, 0.45],
          [-0.18, 0.4],
        ],
        0.06,
        0.015,
      ),
      m.glow2,
      parent,
      [0, 0, -0.15],
      [-PI / 2, 0, PI / 2],
    );
  k.anchors.src = k.anchors.mouth;
  k.fins = [];
  Object.assign(k, { hoverBase: 2.9, lieAxis: 'z', lift: 0.75 });
}

function buildQuad(k: Model) {
  const { m } = k;
  const hips = jt(k, k.hover, 'hips', [0, 1.55, -0.9]);
  M(sph(1.15), m.skin, hips, [0, 0, -0.1], [0, 0, 0], [1.08, 0.92, 1.15]);
  M(
    new THREE.SphereGeometry(1.2, 24, 12, 0, TAU, 0, PI / 2.4),
    m.plate,
    hips,
    [0, 0.08, -0.1],
    [0, 0, 0],
    [1.1, 0.92, 1.15],
  );
  const chest = jt(k, hips, 'chest', [0, 0.12, 1.55]);
  M(sph(1.15), m.skin, chest, [0, 0.05, 0.1], [0, 0, 0], [1.1, 0.98, 1.05]);
  M(
    new THREE.SphereGeometry(1.2, 24, 12, 0, TAU, 0, PI / 2.4),
    m.plate,
    chest,
    [0, 0.12, 0.05],
    [0, 0, 0],
    [1.12, 0.95, 1.05],
  );
  M(sph(1), m.belly, chest, [0, -0.48, 0.18], [0, 0, 0], [0.85, 0.48, 0.95]);
  const crystalMats = Array.from({ length: 7 }, () => m.crystal.clone());
  const spots: [Group, number, number, number, number, number][] = [
    [hips, -0.45, 0.95, -0.35, 0.25, -0.15],
    [hips, 0.45, 0.95, -0.3, -0.25, -0.15],
    [hips, 0, 1.05, 0.2, 0, 0],
    [chest, -0.42, 1.05, -0.1, 0.25, 0.1],
    [chest, 0.42, 1.05, -0.05, -0.25, 0.1],
    [chest, 0, 1.15, 0.3, 0, 0.2],
    [hips, 0, 0.85, -0.85, 0, -0.5],
  ];
  if (k.card === 21)
    spots.forEach(([p, x, y, z, rz, rx], i) => {
      M(oct(0.34), crystalMats[i], p, [x, y, z], [rx, i * 0.7, rz], [0.55, 1.9 - (i % 3) * 0.25, 0.55]);
    });
  k.fins = crystalMats;
  const neck = jt(k, chest, 'neck', [0, 0.3, 1.05], [0.1, 0, 0]);
  M(cap(0.5, 0.35), m.skin, neck, [0, 0, 0.2], [PI / 2, 0, 0]);
  const head = jt(k, neck, 'head', [0, 0.05, 0.7]);
  M(sph(0.62), m.skin, head, [0, 0.05, 0.15], [0, 0, 0], [1, 0.85, 1.2]);
  M(
    new THREE.SphereGeometry(0.75, 20, 10, 0, TAU, 0, PI / 2.6),
    m.plate,
    head,
    [0, 0.12, -0.05],
    [-0.6, 0, 0],
    [1.25, 1, 1],
  );
  const hornG = grp(head, [0, 0.25, 0.8], [1.05, 0, 0]);
  if (k.card === 21) M(cone(0.2, 0.95, 10), m.crystal, hornG, [0, 0.45, 0]);
  k.anchors.src = grp(hornG, [0, k.card === 21 ? 0.95 : 0, 0]);
  for (const [s] of SIDES) {
    if (k.card === 8) continue;
    M(cone(0.12, 0.55, 8), m.crystal, head, [s * 0.52, 0.32, 0.0], [-0.6, 0, s * -0.9]);
    M(sph(0.15), m.white, head, [s * 0.38, 0.22, 0.6]);
    const pupil = M(sph(0.09), m.eye, head, [s * 0.4, 0.23, 0.71]);
    pupil.castShadow = false;
  }
  const jaw = jt(k, head, 'jaw', [0, -0.25, 0.35]);
  M(sph(0.45), m.skin, jaw, [0, -0.05, 0.35], [0, 0, 0], [0.85, 0.35, 1]);
  k.anchors.mouth = grp(head, [0, -0.22, 1.0]);
  for (const [s, L] of SIDES) {
    const sh = jt(k, chest, 'sh' + L, [s * 0.85, -0.35, 0.35]);
    M(cap(0.38, 0.5), m.skin, sh, [0, -0.4, 0]);
    const el = jt(k, sh, 'el' + L, [0, -0.7, 0]);
    M(cap(0.32, 0.25), m.skin, el, [0, -0.2, 0]);
    M(cyl(0.38, 0.46, 0.3), m.plate, el, [0, -0.47, 0.05]);
    for (let c = -1; c <= 1; c++) M(cone(0.08, 0.22, 8), m.white, el, [c * 0.2, -0.55, 0.45], [PI / 2, 0, 0]);
    const hip = jt(k, hips, 'hip' + L, [s * 0.85, -0.3, -0.15]);
    M(sph(0.58), m.skin, hip, [0, -0.25, 0], [0, 0, 0], [1, 1.2, 1.1]);
    const kn = jt(k, hip, 'kn' + L, [0, -0.62, 0]);
    M(cap(0.33, 0.2), m.skin, kn, [0, -0.2, 0]);
    M(cyl(0.4, 0.48, 0.3), m.plate, kn, [0, -0.43, 0.05]);
    for (let c = -1; c <= 1; c++) M(cone(0.08, 0.22, 8), m.white, kn, [c * 0.2, -0.5, 0.45], [PI / 2, 0, 0]);
  }
  let parent = hips,
    pos: XYZ = [0, 0.05, -1.2];
  for (let i = 0; i < 4; i++) {
    const r = 0.45 - i * 0.06;
    const segG = jt(k, parent, 'tail' + i, pos, [i ? 0.06 : -0.15, 0, 0]);
    M(sph(r), m.skin, segG, [0, 0, -r * 0.8], [0, 0, 0], [1, 0.9, 1.4]);
    parent = segG;
    pos = [0, 0, -r * 1.5];
  }
  for (let i = 0; i < 4; i++)
    M(
      oct(0.25),
      m.crystal,
      parent,
      [Math.cos(i * 1.57) * 0.18, Math.sin(i * 1.57) * 0.18, -0.4],
      [i, i * 0.5, 0],
      [0.6, 1.5, 0.6],
    );
  Object.assign(k, { hoverBase: 0, lieAxis: 'z', lift: 1.3 });
}

function buildMecha(k: Model) {
  const { m } = k;
  const box = (x:number,y:number,z:number)=>new RoundedBoxGeometry(x,y,z,2,Math.min(x,y,z)*.14);
  m.skin.metalness=.48;
  m.skin.roughness=.35;
  m.plate.metalness=.58;
  m.plate.roughness=.28;
  const hips = jt(k, k.hover, 'hips', [0, 2.05, 0]);
  M(box(1.1, 0.5, 0.7), m.plate, hips);
  M(box(1.14, 0.1, 0.74), m.glow, hips, [0, 0.18, 0]);
  M(
    ext(
      [
        [-0.32, 0],
        [0.32, 0],
        [0.22, -0.55],
        [-0.22, -0.55],
      ],
      0.12,
      0.03,
    ),
    m.skin,
    hips,
    [0, -0.15, 0.38],
  );
  for (const [s] of SIDES) M(box(0.18, 0.6, 0.6), m.skin, hips, [s * 0.62, -0.25, 0], [0, 0, s * 0.15]);
  const spine = jt(k, hips, 'spine', [0, 0.3, 0]);
  M(cyl(0.38, 0.42, 0.4), m.dark, spine, [0, 0.15, 0]);
  const chest = jt(k, spine, 'chest', [0, 0.95, 0]);
  M(box(1.7, 1.1, 1.0), m.skin, chest);
  M(box(1.2, 0.35, 0.9), m.skin, chest, [0, -0.62, 0]);
  for (const [s] of SIDES) M(box(0.72, 0.58, 0.2), m.plate, chest, [s * 0.44, 0.15, 0.5], [0, s * 0.22, 0]);
  M(box(0.9, 0.12, 0.2), m.horn, chest, [0, 0.55, 0.45]);
  const core = M(sph(0.22), m.glow, chest, [0, -0.08, 0.5]);
  core.userData.keep = true;
  core.castShadow = false;
  k.x.core = core;
  k.x.doors = SIDES.map(([s]) => {
    const d = grp(chest, [0, -0.08, 0.56]);
    M(box(0.27, 0.48, 0.08), m.plate, d, [s * 0.14, 0, 0]).userData.keep = true;
    d.userData.s = s;
    return d;
  });
  M(box(1.0, 0.9, 0.45), m.plate, chest, [0, 0.05, -0.7]);
  k.x.flames = SIDES.map(([s]) => {
    M(cyl(0.16, 0.22, 0.4), m.dark, chest, [s * 0.3, -0.4, -0.85]);
    const f = M(
      cone(0.15, 0.9, 10),
      glowMat(EL[k.el].glow, 2.2, 0.85),
      chest,
      [s * 0.3, -1.05, -0.85],
      [PI, 0, 0],
      null,
    );
    f.castShadow = false;
    return f;
  });
  const neck = jt(k, chest, 'neck', [0, 0.6, 0]);
  M(cyl(0.2, 0.22, 0.25), m.dark, neck, [0, 0.1, 0]);
  const head = jt(k, neck, 'head', [0, 0.25, 0]);
  M(box(0.62, 0.55, 0.62), m.skin, head, [0, 0.22, 0]);
  M(box(0.52, 0.12, 0.08), m.dark, head, [0, 0.28, 0.32]);
  const eye = M(sph(0.075), m.eye, head, [0, 0.28, 0.37]);
  eye.userData.keep = true;
  eye.castShadow = false;
  k.x.eye = eye;
  M(
    ext(
      [
        [0, 0],
        [0.38, 0.32],
        [0.32, 0.38],
        [0, 0.12],
        [-0.32, 0.38],
        [-0.38, 0.32],
      ],
      0.06,
      0.015,
    ),
    m.horn,
    head,
    [0, 0.42, 0.3],
  );
  M(box(0.1, 0.25, 0.5), m.plate, head, [0, 0.55, -0.05]);
  const jaw = jt(k, head, 'jaw', [0, 0.06, 0.3]);
  M(box(0.42, 0.13, 0.06), m.plate, jaw, [0, -0.04, 0.02]);
  k.anchors.mouth = grp(head, [0, 0.1, 0.4]);
  k.anchors.src = grp(chest, [0, -0.08, 0.75]);
  k.x.pods = [];
  for (const [s, L] of SIDES) {
    const sh = jt(k, chest, 'sh' + L, [s * 1.1, 0.32, 0], [0, 0, s * 0.12]);
    M(box(0.7, 0.5, 0.78), m.plate, sh, [s * 0.15, 0.12, 0]);
    M(box(0.72, 0.08, 0.8), m.glow, sh, [s * 0.15, -0.1, 0]);
    const pod = grp(sh, [s * 0.15, 0.5, 0]);
    M(box(0.56, 0.28, 0.62), m.skin, pod);
    const muzzles = [];
    for (let i = 0; i < 3; i++) {
      const mz = grp(pod, [(i - 1) * 0.16, 0.14, 0.1]);
      M(cone(0.06, 0.2, 8), m.glow2, mz, [0, 0.05, 0]);
      muzzles.push(mz);
    }
    const lid = grp(pod, [0, 0.16, -0.31]);
    M(box(0.58, 0.06, 0.64), m.plate, lid, [0, 0, 0.32]).userData.keep = true;
    k.x.pods.push({ lid, muzzles });
    M(box(0.38, 0.7, 0.38), m.dark, sh, [0, -0.45, 0]);
    const el = jt(k, sh, 'el' + L, [0, -0.85, 0], [-0.3, 0, 0]);
    const fore = grp(el, [0, 0, 0], [0, 0, 0], 'fore' + L);
    k.x[L === 'L' ? 'foreL' : 'foreR'] = fore;
    M(box(0.46, 0.7, 0.46), m.skin, fore, [0, -0.35, 0]);
    M(box(0.48, 0.12, 0.48), m.glow, fore, [0, -0.62, 0]);
    M(box(0.42, 0.38, 0.42), m.plate, fore, [0, -0.88, 0]);
    k.anchors['fist' + L] = grp(fore, [0, -0.88, 0]);
    const hip = jt(k, hips, 'hip' + L, [s * 0.38, -0.25, 0]);
    M(box(0.42, 0.75, 0.45), m.plate, hip, [0, -0.38, 0]);
    const kn = jt(k, hip, 'kn' + L, [0, -0.8, 0]);
    M(box(0.4, 0.32, 0.26), m.horn, kn, [0, 0, 0.25]);
    M(box(0.5, 0.8, 0.55), m.skin, kn, [0, -0.42, 0]);
    const an = jt(k, kn, 'an' + L, [0, -0.82, 0]);
    M(box(0.5, 0.22, 0.9), m.plate, an, [0, -0.08, 0.15]);
  }
  k.fins = [];
  Object.assign(k, { hoverBase: 0, lieAxis: 'x', lift: 0.95 });
}

function buildCosmic(k: Model) {
  const { m } = k;
  const hips = jt(k, k.hover, 'hips', [0, 0, 0]);
  M(
    lathe(
      [
        [0.001, -1.35],
        [0.35, -1.1],
        [0.75, -0.55],
        [0.95, 0],
        [0.9, 0.35],
        [0.5, 0.55],
      ],
      28,
    ),
    m.skin,
    hips,
  );
  M(tor(0.92, 0.07), m.horn, hips, [0, 0.12, 0], [PI / 2, 0, 0]);
  for (let a = 0; a < 4; a++) {
    const ang = (a * PI) / 2 + PI / 4;
    let parent = hips,
      pos: XYZ = [Math.cos(ang) * 0.55, -0.85, Math.sin(ang) * 0.55];
    for (let i = 0; i < 4; i++) {
      const r = 0.24 - i * 0.04;
      const segG = jt(k, parent, `t${a}_${i}`, pos, i ? [0, 0, 0] : [Math.sin(ang) * 0.35, 0, -Math.cos(ang) * 0.35]);
      M(sph(r), i === 3 ? m.glow : m.skin, segG, [0, -r * 0.8, 0], [0, 0, 0], [1, 1.4, 1]);
      parent = segG;
      pos = [0, -r * 1.6, 0];
    }
  }
  const chest = jt(k, hips, 'chest', [0, 0.55, 0]);
  M(sph(1.15), m.skin, chest, [0, 0.35, 0], [0, 0, 0], [1.15, 1.0, 0.95]);
  M(
    new THREE.SphereGeometry(1.0, 24, 12, 0, PI, 0, PI / 2),
    m.horn,
    chest,
    [0, 0.62, 0.12],
    [-PI / 2 + 0.25, -PI / 2, 0],
    [1.2, 0.5, 1],
  );
  k.x.cores = [
    [0, 0.62, 1.02, 0.2],
    [-0.45, 0.2, 0.92, 0.15],
    [0.45, 0.2, 0.92, 0.15],
  ]
    .slice(0, k.card === 26 ? 3 : 1)
    .map(([x, y, z, r], i) => {
      const mat = new THREE.MeshStandardMaterial({
        color: '#000',
        emissive: ['#ffd36b', '#7af7ff', '#ff7bd5'][i],
        emissiveIntensity: 3,
      });
      const c = M(oct(r), mat, chest, [x, y, z], [0, 0, 0], [1, 1.3, 0.6]);
      c.castShadow = false;
      return mat;
    });
  k.fins = k.x.cores;
  const neck = jt(k, chest, 'neck', [0, 1.3, 0.05]);
  const head = jt(k, neck, 'head', [0, 0.3, 0]);
  M(sph(0.66), m.skin, head, [0, 0.25, 0], [0, 0, 0], [1, 0.92, 1]);
  M(
    new THREE.SphereGeometry(0.62, 22, 12, 0, PI, 0, PI),
    m.horn,
    head,
    [0, 0.12, 0.22],
    [0, -PI / 2, 0],
    [1, 0.62, 0.7],
  );
  for (const [s] of SIDES) {
    M(sph(0.15), m.white, head, [s * 0.25, 0.32, 0.5]);
    const pupil = M(sph(0.095), m.eye, head, [s * 0.26, 0.33, 0.6]);
    pupil.castShadow = false;
  }
  M(oct(0.1), m.glow2, head, [0, 0.6, 0.55], [0, 0, 0], [1, 1.4, 0.6]);
  const jaw = jt(k, head, 'jaw', [0, -0.05, 0.45]);
  M(box(0.36, 0.08, 0.1), m.horn, jaw, [0, -0.04, 0.05]);
  k.anchors.mouth = grp(head, [0, 0.0, 0.7]);
  const crown = grp(head, [0, 0.78, 0]);
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.42;
    const sp = grp(crown, [Math.sin(a) * 0.45, 0, Math.cos(a) * 0.2 - 0.05], [0, 0, -a * 0.9]);
    M(
      lathe(
        [
          [0.11, 0],
          [0.08, 0.3],
          [0, 0.65 - Math.abs(i - 2) * 0.12],
        ],
        10,
      ),
      m.horn,
      sp,
    );
    M(oct(0.06), m.glow2, sp, [0, 0.12, 0.08]);
  }
  crown.visible = k.card === 26;
  k.x.crown = crown;
  for (const [s, L] of SIDES) {
    const sh = jt(k, chest, 'sh' + L, [s * 1.35, 0.7, 0], [0, 0, s * 0.45]);
    M(sph(0.46), m.horn, sh);
    M(cap(0.26, 0.6), m.skin, sh, [0, -0.55, 0]);
    const el = jt(k, sh, 'el' + L, [0, -1.0, 0], [-0.55, 0, 0]);
    M(cap(0.25, 0.5), m.skin, el, [0, -0.38, 0]);
    M(tor(0.27, 0.06), m.horn, el, [0, -0.62, 0], [PI / 2, 0, 0]);
    const hand = jt(k, el, 'hand' + L, [0, -0.85, 0]);
    hand.scale.setScalar(k.card === 26 ? 1.55 : 0.86);
    M(sph(0.44), m.skin, hand, [0, -0.15, 0], [0, 0, 0], [1, 0.8, 0.62]);
    for (let f = 0; f < 4; f++) {
      const fx0 = (f - 1.5) * 0.2;
      const fg = jt(k, hand, `f${L}${f}`, [fx0, -0.45, 0.02], [0.25, 0, -fx0 * 0.6]);
      M(cap(0.08, 0.32), m.skin, fg, [0, -0.22, 0]);
      M(sph(0.07), m.skin, fg, [0, -0.44, 0]);
    }
    k.anchors['hand' + L] = grp(hand, [0, -0.35, 0.3]);
  }
  k.anchors.src = grp(chest, [0, 0.35, 2.1]);
  k.x.rings = [
    M(tor(2.35, 0.05), glowMat(EL[k.el].horn, 1.8, 0.85), k.hover, [0, 0.55, 0], [PI / 2 + 0.25, 0, 0]),
    M(tor(2.85, 0.035), glowMat(EL[k.el].glow, 2, 0.75), k.hover, [0, 0.55, 0], [PI / 2 - 0.35, 0.3, 0]),
  ];
  k.x.rings[0].visible = k.card !== 24;
  k.x.rings[1].visible = k.card === 26;
  const shards = new THREE.InstancedMesh(oct(0.14), new THREE.MeshBasicMaterial(), 8);
  for (let i = 0; i < 8; i++)
    shards.setColorAt(i, new THREE.Color(i % 2 ? EL[k.el].glow2 : EL[k.el].horn).multiplyScalar(2));
  shards.frustumCulled = false;
  k.hover.add(shards);
  k.x.shards = shards;
  const halo = grp(chest, [0, 1.6, -0.9]);
  M(tor(1.3, 0.06), glowMat('#ff8bd0', 2.4, 0.9), halo);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    M(cone(0.08, 0.45, 6), m.glow2, halo, [Math.cos(a) * 1.55, Math.sin(a) * 1.55, 0], [0, 0, a - PI / 2]);
  }
  halo.visible = false;
  k.x.halo = halo;
  [...k.x.rings, ...halo.children].forEach((o) => (o.castShadow = false));
  Object.assign(k, { hoverBase: 2.0, lieAxis: 'x', lift: 0.2 });
}

// ボスフォーム：どの骨格にも「王冠角＋オーラリング＋追加コア」を足し、1.35倍にする
function addBossForm(k: Model) {
  const aura = M(tor(2.4, 0.05), glowMat(EL[k.el].glow2, 2, 0.8), k.g, [0, 0.12, 0], [PI / 2, 0, 0]);
  aura.castShadow = false;
  (k.x.rings ??= []).push(aura);
  if (k.type === 'cosmic') return;
  k.x.halo = grp(k.J.chest, [0, 1, -1]);
  M(tor(1.7, 0.08), k.m.glow2, k.x.halo);
  k.x.halo.visible = false;
  const gold = new THREE.MeshPhysicalMaterial({ color: '#ffd36b', metalness: 0.48, roughness: 0.18, clearcoat: 1 });
  const crown = grp(k.J.head, [0, 0.62, 0]);
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.4;
    const sp = grp(crown, [Math.sin(a) * 0.4, 0, -0.05], [0, 0, -a * 0.9]);
    M(
      lathe(
        [
          [0.09, 0],
          [0.06, 0.25],
          [0, 0.55 - Math.abs(i - 2) * 0.1],
        ],
        8,
      ),
      gold,
      sp,
    );
  }
  k.x.crown = crown;

  if (k.J.chest) {
    const gem = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffd36b', emissiveIntensity: 3 });
    for (const [s] of SIDES)
      M(
        oct(0.13),
        gem,
        k.J.chest,
        [s * 0.38, 0.35, k.type === 'mecha' ? 0.55 : 0.98],
        [0, 0, 0],
        [1, 1.3, 0.6],
      ).castShadow = false;
  }
}

const rise = (t: number, a: number, b: number) => ease(seg(t, a, b));
const bump = (t: number, a: number, b: number) => Math.sin(PI * seg(t, a, b));
type Pose = Record<string, XYZ>;
type Motion = { h: number; lean: number };
const ZERO: XYZ = [0, 0, 0];
function add(O: Pose, n: string, x = 0, y = 0, z = 0) {
  const v = O[n] || (O[n] = [0, 0, 0]);
  v[0] += x;
  v[1] += y;
  v[2] += z;
}
function life(k: Model, O: Pose, C: Motion, t: number, w: number) {
  const ty = k.type;
  const a = (n: string, x: number, y: number, z: number) => add(O, n, x * w, y * w, z * w);
  if (ty === 'biped') {
    a('chest', 0.03 * Math.sin(t * 1.8), 0.05 * Math.sin(t * 0.7), 0);
    a('neck', -0.04 * Math.sin(t * 1.8 + 0.5), 0.12 * Math.sin(t * 0.6), 0);
    a('head', 0, 0.15 * Math.sin(t * 0.6 + 0.4), 0.05 * Math.sin(t * 0.9));
    a('jaw', 0.05 + 0.05 * Math.sin(t * 2.6), 0, 0);
    a('hips', 0, 0.06 * Math.sin(t * 0.7), 0.03 * Math.sin(t * 0.9));
    for (const [s, L] of SIDES) {
      a('sh' + L, 0.08 * Math.sin(t * 1.8 + s), 0, s * 0.05 * Math.sin(t * 1.3));
      a('el' + L, -0.1 * Math.sin(t * 1.8 + s), 0, 0);
    }
    for (let i = 0; i < 6; i++)
      a('tail' + i, 0.04 * Math.sin(t * 1.6 - i * 0.6), 0.2 * Math.sin(t * 1.25 - i * 0.55), 0);
  } else if (ty === 'wyvern') {
    const f = t * 5.2;
    for (const [s, L] of SIDES) {
      a('wing' + L, 0, s * 0.12 * Math.sin(f + 0.6), s * (0.55 * Math.sin(f)));
      a('wingT' + L, 0, 0, s * (0.1 + 0.45 * Math.sin(f - 0.9)));
      a('hip' + L, 0.12 * Math.sin(t * 2 + s), 0, 0);
    }
    C.h += (0.2 * Math.sin(f - 1.2) + 0.15 * Math.sin(t * 1.1)) * w;
    a('neck', 0.08 * Math.sin(t * 1.3), 0.15 * Math.sin(t * 0.7), 0);
    a('head', -0.06 * Math.sin(t * 1.3), 0.12 * Math.sin(t * 0.9), 0);
    a('jaw', 0.06 + 0.06 * Math.sin(t * 3), 0, 0);
    for (let i = 0; i < 7; i++) a('tail' + i, 0.1 * Math.sin(t * 2 - i * 0.7), 0.18 * Math.sin(t * 1.4 - i * 0.6), 0);
  } else if (ty === 'quad') {
    a('chest', 0.02 * Math.sin(t * 1.6), 0.03 * Math.sin(t * 0.6), 0);
    a('neck', 0.05 * Math.sin(t * 1.6 + 0.6), 0.2 * Math.sin(t * 0.55), 0);
    a('head', 0, 0.1 * Math.sin(t * 0.8), 0.06 * Math.sin(t * 0.6));
    a('jaw', 0.05 + 0.04 * Math.sin(t * 2.2), 0, 0);
    for (let i = 0; i < 4; i++)
      a('tail' + i, 0.05 * Math.sin(t * 1.4 - i * 0.5), 0.25 * Math.sin(t * 1.1 - i * 0.6), 0);
  } else if (ty === 'mecha') {
    a('chest', 0, 0.07 * Math.sin(t * 0.8), 0);
    a('head', 0, 0.28 * Math.sin(t * 0.6), 0);
    for (const [s, L] of SIDES) {
      a('sh' + L, -0.2 + 0.04 * Math.sin(t * 1.5 + s), 0, 0);
      a('el' + L, -0.5, 0, 0);
      a('hip' + L, 0, 0, s * 0.06);
      a('an' + L, 0, 0, -s * 0.06);
    }
    if (k.x.eye) k.x.eye.position.x = 0.19 * Math.sin(t * 1.7) * Math.max(w, 0.3);
  } else if (ty === 'cosmic') {
    C.h += 0.25 * Math.sin(t * 1.3) * w;
    a('head', 0, 0.15 * Math.sin(t * 0.5), 0);
    a('jaw', 0.15 + 0.1 * Math.sin(t * 2), 0, 0);
    for (const [s, L] of SIDES) {
      a('sh' + L, -0.2 + 0.1 * Math.sin(t * 1.1 + s), 0, s * 0.1 * Math.sin(t * 0.9));
      a('el' + L, -0.3, 0, 0);
      for (let f = 0; f < 4; f++) a(`f${L}${f}`, 0.25 + 0.3 * Math.sin(t * 1.5 + f * 0.3), 0, 0);
    }
    for (let q = 0; q < 4; q++)
      for (let i = 0; i < 4; i++)
        a(`t${q}_${i}`, 0.2 * Math.sin(t * 1.8 - i * 0.8 + q * 1.6), 0, 0.14 * Math.sin(t * 1.3 - i * 0.7 + q));
  }
}
function roarPose(k: Model, O: Pose, C: Motion, u: number, t: number) {
  const ty = k.type;
  const a = rise(u, 0, 0.2) * (1 - rise(u, 0.8, 1));
  const shake = Math.sin(t * 42) * 0.05 * a;
  if (ty === 'biped') {
    add(O, 'neck', -0.55 * a);
    add(O, 'head', -0.22 * a + shake, shake);
    add(O, 'jaw', 0.85 * a);
    add(O, 'chest', -0.22 * a);
    for (const [s, L] of SIDES) {
      add(O, 'sh' + L, -0.75 * a, 0, s * 0.6 * a);
      add(O, 'el' + L, -0.6 * a);
    }
    for (let i = 0; i < 6; i++) add(O, 'tail' + i, -0.08 * a, 0.25 * a * Math.sin(t * 9 - i));
  } else if (ty === 'wyvern') {
    C.h += 0.9 * a;
    for (const [s, L] of SIDES) {
      add(O, 'wing' + L, 0, 0, s * 0.9 * a);
      add(O, 'wingT' + L, 0, 0, s * 0.4 * a);
    }
    add(O, 'neck', -0.6 * a);
    add(O, 'head', -0.3 * a + shake);
    add(O, 'jaw', 0.85 * a);
    for (let i = 0; i < 7; i++) add(O, 'tail' + i, -0.12 * a);
  } else if (ty === 'quad') {
    C.lean = -0.42 * a;
    C.h += 0.35 * a;
    for (const [s, L] of SIDES) {
      add(O, 'sh' + L, -0.9 * a + 0.3 * a * Math.sin(t * 10 + s), 0, 0);
      add(O, 'el' + L, 0.9 * a);
      add(O, 'hip' + L, 0.35 * a);
      add(O, 'kn' + L, -0.2 * a);
    }
    add(O, 'neck', -0.5 * a);
    add(O, 'jaw', 0.8 * a);
    add(O, 'head', shake);
  } else if (ty === 'mecha') {
    add(O, 'chest', -0.25 * a);
    add(O, 'head', -0.2 * a);
    add(O, 'jaw', 0.5 * a);
    for (const [s, L] of SIDES) {
      add(O, 'sh' + L, -0.2 * a, 0, s * 0.95 * a);
      add(O, 'el' + L, -1.3 * a);
    }
  } else if (ty === 'cosmic') {
    C.h += 0.5 * a;
    add(O, 'head', -0.3 * a);
    add(O, 'jaw', 0.6 * a);
    for (const [s, L] of SIDES) {
      add(O, 'sh' + L, -0.3 * a, 0, s * 1.1 * a);
      add(O, 'el' + L, 0.2 * a);
    }
  }
}
function chargePose(k: Model, O: Pose, C: Motion, u: number, t: number) {
  const ty = k.type;
  const r = rise(u, 0, 0.25);
  const end = rise(u, 0.82, 1);
  if (ty === 'biped') {
    C.h -= 0.15 * r;
    add(O, 'neck', -0.3 * r + 0.25 * end);
    add(O, 'head', -0.15 * r);
    add(O, 'jaw', 0.15 * r + 0.5 * end);
    add(O, 'chest', -0.12 * r);
    for (const [s, L] of SIDES) {
      add(O, 'sh' + L, 0.2 * r, 0, s * 0.45 * r);
      add(O, 'el' + L, -0.3 * r);
      add(O, 'hip' + L, -0.2 * r);
      add(O, 'kn' + L, 0.4 * r);
    }
    for (let i = 0; i < 6; i++) add(O, 'tail' + i, -0.06 * r, 0.05 * Math.sin(t * 20 + i) * r);
  } else if (ty === 'wyvern') {
    C.h += 1.2 * r;
    for (const [s, L] of SIDES) {
      add(O, 'wing' + L, 0, 0, s * 0.75 * r);
      add(O, 'wingT' + L, 0, 0, s * 0.2 * r);
    }
    add(O, 'neck', -0.45 * r + 0.4 * end);
    add(O, 'head', 0.1 * r);
    add(O, 'jaw', 0.3 * u + 0.4 * end);
  } else if (ty === 'quad') {
    C.h -= 0.2 * r;
    for (const [s, L] of SIDES) {
      add(O, 'hip' + L, -0.25 * r);
      add(O, 'kn' + L, 0.5 * r);
      add(O, 'sh' + L, -0.2 * r, 0, s * 0.1 * r);
      add(O, 'el' + L, 0.35 * r);
    }
    add(O, 'neck', 0.22 * r);
    add(O, 'head', -0.12 * r);
    add(O, 'jaw', 0.2 * r);
  } else if (ty === 'mecha') {
    for (const [s, L] of SIDES) {
      add(O, 'sh' + L, 0.55 * r, 0, s * 0.55 * r);
      add(O, 'el' + L, -0.4 * r);
      add(O, 'hip' + L, 0, 0, s * 0.15 * r);
      add(O, 'kn' + L, 0.2 * r);
    }
    add(O, 'chest', -0.12 * r);
    add(O, 'head', -0.1 * r);
    C.h -= 0.12 * r;
  } else if (ty === 'cosmic') {
    for (const [s, L] of SIDES) {
      add(O, 'sh' + L, -1.25 * r, 0, -s * 0.2 * r);
      add(O, 'el' + L, -0.55 * r);
      for (let f = 0; f < 4; f++) add(O, `f${L}${f}`, -0.2 * r, 0, 0);
    }
    add(O, 'head', 0.1 * r);
    C.h += 0.3 * r;
  }
}
function firePose(k: Model, O: Pose, C: Motion, t: number) {
  const ty = k.type;
  const sh = Math.sin(t * 50) * 0.03;
  if (ty === 'biped') {
    add(O, 'jaw', 0.95);
    add(O, 'neck', 0.15 + sh);
    add(O, 'head', 0.12);
    add(O, 'chest', 0.08);
    for (const [s, L] of SIDES) {
      add(O, 'sh' + L, 0.4, 0, s * 0.5);
      add(O, 'hip' + L, -0.2);
      add(O, 'kn' + L, 0.4);
    }
    C.h -= 0.15;
  } else if (ty === 'wyvern') {
    C.h += 1.2;
    add(O, 'jaw', 0.9);
    add(O, 'neck', 0.3 + sh);
    add(O, 'head', 0.15);
    for (const [s, L] of SIDES) add(O, 'wing' + L, 0, 0, s * 0.75);
  } else if (ty === 'quad') {
    C.h -= 0.2;
    add(O, 'jaw', 0.6);
    add(O, 'neck', 0.25 + sh);
    add(O, 'head', -0.1);
    for (const [, L] of SIDES) {
      add(O, 'hip' + L, -0.25);
      add(O, 'kn' + L, 0.5);
      add(O, 'el' + L, 0.35);
    }
  } else if (ty === 'mecha') {
    C.h -= 0.12;
    add(O, 'chest', 0.05 + sh);
    for (const [s, L] of SIDES) {
      add(O, 'sh' + L, 0.6, 0, s * 0.6);
      add(O, 'el' + L, -0.4);
      add(O, 'hip' + L, 0, 0, s * 0.15);
    }
  } else if (ty === 'cosmic') {
    const th = rise(t, 0, 0.25);
    for (const [s, L] of SIDES) {
      add(O, 'sh' + L, -1.25 - 0.3 * th, 0, -s * 0.2 * (1 - th));
      add(O, 'el' + L, -0.55 * (1 - th));
    }
  }
}
function hurtPose(k: Model, O: Pose, C: Motion, r: number) {
  const ty = k.type;
  add(O, 'chest', -0.45 * r, 0.25 * r * 1);
  add(O, 'neck', -0.45 * r, 0.3 * r * 1);
  add(O, 'head', -0.2 * r, 0.3 * r * 1);
  add(O, 'jaw', 0.6 * r);
  for (const [s, L] of SIDES) {
    add(O, 'sh' + L, -0.6 * r, 0, s * 0.7 * r);
    add(O, 'el' + L, -0.4 * r);
    add(O, 'wing' + L, 0, 0, s * 0.6 * r);
  }
  if (ty === 'quad') C.lean -= 0.18 * r;
  if (ty === 'mecha' || ty === 'cosmic') C.lean -= 0.2 * r;
}
// 倒れているあいだの手足（しっぽ・つばさが地面にささらないように）
function liePose(k: Model, O: Pose, C: Motion, l: number, t: number) {
  const ty = k.type;
  if (ty === 'wyvern')
    for (const [s, L] of SIDES) {
      add(O, 'wing' + L, 0, s * 1.35 * l, -s * 0.2 * l);
      add(O, 'wingT' + L, 0, s * 0.9 * l, 0);
    }
  if (ty === 'biped' || ty === 'quad')
    for (const [s, L] of SIDES) {
      add(O, 'hip' + L, 0.2 * l * Math.sin(t * 9 + s), 0, 0);
      add(O, 'sh' + L, 0.3 * l * Math.sin(t * 8 + s), 0, 0);
    }
  if (ty === 'mecha') for (const [s, L] of SIDES) add(O, 'sh' + L, 0, 0, s * 0.6 * l);
}
function applyKaijuPose(k: Model, O: Pose, kk: number, dt: number) {
  const a = damp(kk, dt);
  for (const name in k.J) {
    const j = k.J[name],
      r = j.userData.rest,
      o = O[name] || ZERO;
    j.rotation.x += (r.x + o[0] - j.rotation.x) * a;
    j.rotation.y += (r.y + o[1] - j.rotation.y) * a;
    j.rotation.z += (r.z + o[2] - j.rotation.z) * a;
  }
}

const build = { biped: buildBiped, quad: buildQuad, mecha: buildMecha, cosmic: buildCosmic, wyvern: buildWyvern };
const WHITE = new THREE.Color('#ffffff');

// Bake the resting silhouette once. The twin costs one draw even during a charge.
function shadowTwin(root: Group) {
  const twin = new THREE.Group();
  const tint = new THREE.MeshBasicMaterial({ color: '#9a53ff', opacity: 0.32, depthWrite: false });
  root.updateMatrixWorld(true);
  root.traverseVisible((part) => {
    if (!(part instanceof THREE.Mesh) || part.material.transparent) return;
    M(part.geometry.clone().applyMatrix4(part.matrixWorld), tint, twin, undefined, undefined, null, false);
  });
  mergeStatic(twin);
  tint.transparent = true;
  root.add(twin);
  return twin;
}
export function Kaiju3D(spec: KaijuSpec, titan?:TitanId) {
  const g = new THREE.Group(),
    pivot = grp(g),
    hover = grp(pivot);
  g.name = 'kaiju';
  const base = titan ? 1.55 : spec.scale * (spec.form === 'final' ? 1.35 : spec.form === 'mid' ? 1.15 : 1);
  const k: Model = {
    card: spec.card,
    type: spec.rig,
    el: spec.element,
    J: {},
    anchors: {},
    x: {},
    fins: [],
    g,
    pivot,
    hover,
    base,
    m: makeMats(spec.element),
    hoverBase: 0,
    lieAxis: 'z',
    lift: 0,
  };
  build[k.type](k);
  if (spec.form) addBossForm(k);
  const animateParts = signature(k);
  k.anchors.head = k.J.head;
  k.anchors.chest = k.J.chest;
  if (spec.card === 21)
    for (let i = 0; i < 4; i++)
      M(tor(0.18 - 0.035 * i, 0.028), k.m.horn, k.anchors.src.parent!, [0, 0.15 + 0.18 * i, 0], [PI / 2, 0.25, 0]);
  const crown = k.x.crown;
  if (crown)
    for (const spike of [...crown.children]) {
      for (const part of [...spike.children]) crown.attach(part);
      spike.removeFromParent();
    }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material.transparent) o.material.forceSinglePass = true;
  });
  mergeStatic(g);
  let updateTitan:ReturnType<typeof titanBody> | undefined;
  if (titan) {
    g.traverse(o=>{ if (o instanceof THREE.Mesh) o.layers.disableAll(); });
    updateTitan = titanBody(hover,titan);
  }
  const twin = !titan && spec.card === 16 ? shadowTwin(g) : null;
  g.scale.setScalar(base);
  const palette = EL[k.el];

  const plate = k.m.plate.color.clone();
  const shard = new THREE.Object3D();
  shard.scale.set(1, 1.6, 1);
  function update(time: number, dt: number, e: Enemy, home: THREE.Vector3, reduced: boolean, sky = false, direct = false, barriers = 0, exposed = false) {
    const O: Pose = {},
      C = { h: 0, lean: 0 },
      t = age(e),
      active = awake(e);
    const attack = e.act === 'attack' ? e.attack : null;
    const charge = e.act === 'charge' ? seg(t, 0, warningTime(e.card, e.misses)) : e.act === 'fire' ? 1 : 0;
    updateTitan?.(time,e.act === 'charge' || e.act === 'roar' ? seg(t,0,2.5) : 0,barriers,reduced,exposed,e.act === 'push' || e.act === 'attack' ? seg(t,0,e.act === 'push' ? .44 : 1.6) : 0);
    const dir = home.clone().sub(g.position).setY(0),
      dist = dir.length();
    dir.normalize();
    let scale = 1,
      lie = 0,
      turn = 0,
      squash = 0,
      lift = 0,
      white = 0;
    if (e.act === 'spawn') scale = easeOut(seg(t, 0, 0.52)) * (1 + 0.12 * bump(t, 0.25, 0.6));
    if (e.act === 'roar') roarPose(k, O, C, t / 1.6, time);
    if (e.act === 'charge') chargePose(k, O, C, charge, t);
    if (e.act === 'fire' || (e.act === 'push' && e.special && t < 0.65)) firePose(k, O, C, t);
    if (twin) {
      twin.visible = e.act !== 'down';
      twin.position.set(1.25 + 0.5 * Math.sin(time * 2), 0.1, -0.85);
      twin.rotation.y = -0.24;
    }
    if (k.x.core) k.x.core.scale.setScalar(1 + charge * 1.8);
    k.x.pods?.forEach(
      (p) => (p.lid.rotation.x = attack === 'missile' ? -1.6 * rise(t, 0, 0.35) * (1 - rise(t, 1, 1.8)) : 0),
    );
    if (k.x.foreR)
      k.x.foreR.visible = !(
        (attack === 'arm' && t >= 0.45) ||
        (!e.special && e.attack === 'arm' && ['block', 'push'].includes(e.act) && t < 0.45)
      );
    if (k.J.handR)
      k.J.handR.scale.setScalar((k.card === 26 ? 1.55 : 0.86) + (attack === 'gravity' ? bump(t, 0, 1.65) : 0));
    switch (attack) {
      case 'rain':
      case 'smoke':
      case 'king':
      case 'leaf':
      case 'dango':
      case 'rock':
      case 'crystal':
      case 'hoop':
      case 'bubble':
      case 'fire':
        add(O, 'neck', -0.3 * rise(t, 0, 0.3));
        add(O, 'jaw', 0.55 + 0.3 * Math.cos(((t - 0.35) * TAU) / 0.28));
        break;
      case 'flower':
      case 'drum':
      case 'tail':
        g.position.addScaledVector(dir, 2 * rise(t, 0, 0.7) * (1 - rise(t, 1.1, 1.9)));
        for (const [s, L] of SIDES) add(O, 'hip' + L, 0.45 * s * Math.sin(t * 9) * bump(t, 0, 0.8));
        turn = 2.6 * bump(t, 0.35, 1.75);
        for (let i = 0; i < 6; i++) add(O, 'tail' + i, 0.2 * bump(t, 0.5, 1.1), -0.28 * bump(t, 0.4, 1.3));
        break;
      case 'tornado':
      case 'sound':
      case 'comet':
      case 'ring':
        C.h += 1.2 * bump(t, 0, 1.5);
        add(O, 'jaw', 0.8 * bump(t, 0.4, 0.9));
        for (let i = 0; i < 7; i++) add(O, 'tail' + i, 0.32 * bump(t, 0.45, 0.9));
        break;
      case 'claw':
      case 'tackle': {
        const fly = attack === 'claw';
        const go = rise(t, 0.52, fly ? 0.97 : 1.15);
        g.position.addScaledVector(dir, (dist - (fly ? 2.8 : 4.6)) * go);
        C.h += fly ? 2 * bump(t, 0, 0.95) - 1.2 * go : 0;
        C.lean = fly ? 0.5 * bump(t, 0.38, 1) : -0.12 * go;
        for (const [s, L] of SIDES) {
          const step = 0.66 * s * Math.sin(t * 16);
          add(O, 'hip' + L, fly ? -1.3 * go : step);
          add(O, 'sh' + L, -step);
          add(O, 'wing' + L, 0, 0, s * 0.8 * go);
        }
        break;
      }
      case 'spike':
        C.lean = -0.62 * bump(t, 0, 0.62);
        for (const [, L] of SIDES) add(O, 'sh' + L, -0.8 * bump(t, 0, 0.62));
        break;
      case 'arm':
        add(O, 'shR', -1.45 * rise(t, 0, 0.4));
        add(O, 'elR', 0.3 * rise(t, 0, 0.4));
        break;
      case 'star':
        squash = bump(t, 0, 0.3) + bump(t, 1.46, 1.76);
        if (t > 0.15 && t < 1.61) g.position.x += 4;
        for (const [s, L] of SIDES) add(O, 'sh' + L, -1.4 * bump(t, 0.15 + s * 0.1, 1.2 + s * 0.1));
        break;
      case 'gravity':
        add(O, 'shR', -2.6 * rise(t, 0, 0.6) + 2 * rise(t, 0.6, 0.8));
        C.lean = 0.32 * bump(t, 0.45, 1.2);
        break;
    }
    if (!e.special && ['push', 'block', 'dodge'].includes(e.act) && (e.attack === 'claw' || e.attack === 'tackle'))
      g.position.addScaledVector(dir, (dist - (e.attack === 'claw' ? 2.8 : 4.6)) * (1 - rise(t, 0, 0.48)));
    const since = e.now - e.hitAt;
    const recoil = 1 - seg(since, reduced ? 0 : 0.05, 0.46);
    if (recoil > 0 && e.act !== 'down') {
      hurtPose(k, O, C, recoil);
      if (e.hit === 'high') {
        add(O, 'neck', 0, 0.6 * recoil);
        add(O, 'head', 0, 0, -0.7 * recoil);
      }
      if (e.hit === 'axe') add(O, e.index ? 'chest' : 'head', (e.index ? -0.38 : 1.05) * recoil);
      if (e.hit === 'rush' && e.index === 2) C.h += 1.1 * bump(since, 0, 0.46);
      if (e.hit === 'spin') turn = PI * bump(since, 0, 0.46);
      if (e.hit === 'weapon') {
        add(O, 'chest', 0.15 * recoil * Math.sin(since * 75), -0.2 * recoil);
        g.position.addScaledVector(dir, -1.2 * bump(since, 0, 0.46));
      }
      if (e.hit === 'dive') g.position.addScaledVector(dir, -3.8 * bump(since, 0, 0.46));
    }
    if (e.act === 'knock') lie = seg(t, 0.12, 0.6) ** 2;
    if (e.act === 'stun') lie = 1;
    if (e.act === 'getup') lie = 1 - rise(t, 0, 0.9);
    if (e.act === 'down') {
      const tl = sceneTime(e, reduced);
      lie = seg(tl, 1.3, 1.9) ** 2;
      lift = 0.3 * bump(tl, 1.9, 2.2);
      g.position.addScaledVector(dir, -1.6 * easeOut(seg(tl, 0, 0.5)));
      if (tl < 1.3) {
        const a = rise(tl, 0, 0.2);
        add(O, 'neck', -0.7 * a);
        add(O, 'head', -0.25 * a + Math.sin(tl * 40) * 0.06, Math.sin(tl * 23) * 0.1);
        add(O, 'jaw', 0.95 * a);
        add(O, 'chest', -0.35 * a);
        for (const [s, L] of SIDES) add(O, 'sh' + L, -0.9 * a + 0.5 * Math.sin(tl * 14 + s), 0, s * 0.8 * a);
      }
      const r = rise(tl, 0.8, 1.3) * (1 - lie);
      C.h -= (k.type === 'wyvern' ? k.hoverBase : 0.48) * r;
      for (const [, L] of SIDES) {
        add(O, 'hip' + L, -0.9 * r);
        add(O, 'kn' + L, 1.5 * r);
        add(O, 'an' + L, -0.6 * r);
      }
      white = rise(tl, 3.25, 3.55) * (1 - rise(tl, 3.55, 3.8));
      scale = 1 - rise(tl, 3.55, 4.1);
    }
    if (!sky) liePose(k, O, C, lie, time);
    life(k, O, C, time, e.act === 'idle' ? 1 : lie || charge ? 0.12 : 0.4);
    applyKaijuPose(k, O, 16, dt);
    g.rotation.y = Math.atan2(dir.x, dir.z) + turn;
    pivot.rotation.set(
      C.lean - (k.lieAxis === 'x' ? (lie * PI) / 2 : 0),
      k.type === 'cosmic' ? time * 2.4 * lie : 0,
      k.lieAxis === 'z' ? (lie * PI) / 2 + (k.type === 'quad' ? 0.32 * bump(lie, 0.25, 1) : 0) : 0,
    );
    pivot.position.set(0, lie * k.lift + lift, 0);
    if (sky && lie) {
      const drift = reduced ? 0 : Math.sin(time * 2);
      pivot.rotation.set(.35 * lie, lie * (reduced ? .4 : TAU + .5 * drift), lie * (.55 + .14 * drift));
      pivot.position.y = 0;
      g.position.y -= lie * (e.act === 'down' ? 3.2 : 1.8);
    }
    hover.position.y = k.hoverBase * (1 - (k.type === 'cosmic' ? 0.65 : 1) * lie) + C.h;
    g.scale.set(
      base * scale * (1 - 0.85 * squash),
      base * scale * (1 + 1.2 * squash),
      base * scale * (1 - 0.85 * squash),
    );
    g.visible = scale > 0.01;
    const rolling = spec.card === 13 && e.special;
    const roll =
      rolling && e.act === 'fire'
        ? rise(t, 0, 0.85)
        : rolling && ['push', 'block', 'dodge'].includes(e.act)
          ? 1 - rise(t, 0, 0.48)
          : 0;
    if (roll) g.position.addScaledVector(dir, Math.max(0, dist - 4.6) * roll);
    animateParts(time, attack === 'tackle' ? rise(t, 0.52, 1.15) : roll * 2);
    if (active) k.m.plate.color.set('#fc6548');
    else k.m.plate.color.copy(plate);
    const flash = reduced ? 0 : Math.max(white, (direct ? .24 : .6) * (1 - seg(since, 0, direct ? .07 : .2)));
    for (const { mat, e: color } of k.m.flashable) mat.emissive.copy(color).lerp(WHITE, flash);
    const intensity = (active ? 1.65 : 1) * (reduced ? 0.65 : 1);
    k.m.eye.emissive.set(active ? '#ff602e' : palette.eye);
    k.m.glow.emissiveIntensity = k.m.glow2.emissiveIntensity =
      (2.4 + charge * 3 + 0.4 * Math.sin(time * 5)) * intensity;
    k.fins.forEach(
      (m, i) =>
        (m.emissiveIntensity =
          intensity *
          ((k.type === 'cosmic' ? 2.5 : 0.6) +
            0.25 * Math.sin(time * 3 + i) +
            5 * seg(charge, i / k.fins.length, (i + 1) / k.fins.length))),
    );
    if (k.x.crown) k.x.crown.scale.setScalar(lerp(k.x.crown.scale.x, active ? 1.45 : 1, damp(4, dt)));
    if (k.x.halo) {
      k.x.halo.visible = active;
      k.x.halo.rotation.z = time * 0.8;
    }
    if (k.x.flames)
      k.x.flames.forEach((f) =>
        f.scale.set(1, (e.act === 'attack' || e.act === 'fire' ? 1.3 : 0.6) * (0.85 + 0.15 * Math.sin(time * 40)), 1),
      );
    if (k.x.doors) {
      const open = e.act === 'charge' ? rise(t, 0, 0.3) : e.act === 'fire' ? 1 : 0;
      k.x.doors.forEach((d) => (d.position.x = lerp(d.position.x, d.userData.s * 0.3 * open, damp(10, dt))));
    }
    if (k.x.rings)
      k.x.rings.forEach((r, i) => {
        r.rotation.z += dt * (i ? -0.8 : 0.6) * (active ? 2 : 1);
        r.scale.setScalar(1 + (active ? 0.12 : 0) + 0.04 * Math.sin(time * 3 + i));
      });
    if (k.x.shards) {
      for (let i = 0; i < 8; i++) {
        const a = time * (active ? 1.6 : 0.8) + (i / 8) * TAU;
        shard.position.set(Math.cos(a) * 2.6, 0.6 + 0.5 * Math.sin(a * 2 + i), Math.sin(a) * 2.6);
        shard.rotation.y = time * 3;
        shard.updateMatrix();
        k.x.shards.setMatrixAt(i, shard.matrix);
      }
      k.x.shards.instanceMatrix.needsUpdate = true;
    }
  }
  return { ...k, palette, update, dispose: () => disposeTree(g) };
}

function signature(k: Model) {
  const { card, m, J, anchors } = k;
  const { head, chest, hips } = J;
  const puff = (parent: Group, x: number, y: number, z: number, radius: number) =>
    M(sph(radius, 10, 8), m.belly, parent, [x, y, z]);
  const orbit = (n: number, draw: (x: number, y: number, a: number, i: number) => void) => {
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n;
      draw(Math.sin(a), Math.cos(a), a, i);
    }
  };
  switch (card) {
    case 2:
      hips.scale.set(1.12, 0.78, 1);
      head.scale.setScalar(1.32);
      orbit(6, (x, y) => puff(J.tail5, x * 0.29, y * 0.29, -0.26, 0.32));
      break;
    case 4:
      for (const [s] of SIDES)
        M(oct(0.34), m.crystal, head, [s * 0.67, 0.28, -0.25], [0, 0, -s * 0.8], [0.52, 1.55, 0.65]);
      break;
    case 6:
      m.membrane.color.set('#ffc5ef');
      for (const [s, l] of SIDES)
        for (let i = 0; i < 7; i++)
          puff(J['wing' + l], s * (0.32 + i * 0.43), -0.18 + 0.15 * Math.cos(i * 2), 0, 0.46 + 0.12 * Math.sin(i));
      for (let i = 0; i < 4; i++) puff(hips, 0, 0.59, -0.65 + i * 0.38, 0.44);
      break;
    case 8: {
      hips.scale.set(1.1, 0.94, 0.74);
      head.scale.set(1.55, 1.2, 1.12);
      const soap = new THREE.MeshPhysicalMaterial({
        color: '#7cffff',
        iridescence: 1,
        transparent: true,
        opacity: 0.63,
        roughness: 0.08,
        clearcoat: 1,
      });
      for (const [s, l] of SIDES) {
        J['hip' + l].scale.set(1.7, 1, 1.7);
        M(sph(0.29), m.skin, head, [s * 0.42, 0.65, 0.28]);
        M(sph(0.19), m.white, head, [s * 0.42, 0.7, 0.47]);
        M(sph(0.12), m.dark, head, [s * 0.42, 0.7, 0.61]);
        M(sph(0.04), m.white, head, [s * 0.42, 0.75, 0.71]);
      }
      orbit(8, (x, y, a, i) =>
        M(sph(0.35 + (i % 3) * 0.11), soap, hips, [x * 0.79, 1.04 + 0.18 * Math.sin(3 * a), 0.6 + y * 1.1]),
      );
      M(sph(0.7), soap, hips, [0, 1.52, 0.5]);
      break;
    }
    case 9:
      J.tail0.userData.rest.y = 0.54;
      orbit(7, (x, y, a) =>
        M(sph(0.4), m.plate, head, [x * 0.52, 0.86, y * 0.48], [0.65 * y, 0, -0.65 * x], [0.55, 1.52, 0.38]),
      );
      orbit(6, (x, y, a) => M(sph(0.3), m.glow2, J.tail5, [0.45 * x, 0.45 * y, -0.49], [0, 0, -a], [0.7, 1.25, 0.5]));
      M(sph(0.3), m.horn, J.tail5, [0, 0, -0.54]);
      break;
    case 10: {
      const top = grp(hips);
      M(cone(1.65, 1.85, 24), m.plate, top, [0, -0.42, 0], [PI, 0, 0]);
      orbit(10, (x, y, a, i) => puff(top, x * 1.52, 0.34, y * 1.52, 0.32 + 0.09 * (i % 2)));
      return (t: number) => {
        top.rotation.y = t * 4;
      };
    }
    case 11:
      for (let i = 0; i < 5; i++)
        for (let j = -2; j <= 2; j++)
          puff(chest, j * (0.54 + i * 0.08), 0.73 - i * 0.57, -0.78 - i * 0.22 + 0.12 * j * j, 0.58);
      break;
    case 13:
      for (let i = 0; i < 5; i++)
        M(sph(1), i % 2 ? m.plate : m.horn, hips, [0, 0.57, -1 + i * 0.8], undefined, [1.45, 1.16, 0.51]);
      return (_t: number, roll: number) => {
        const a = TAU * roll;
        k.pivot.rotation.x += a;
        k.pivot.position.y += 1.55 * (1 - Math.cos(a));
        k.pivot.position.z = -1.55 * Math.sin(a);
      };
    case 14:
      for (const [s, l] of SIDES)
        M(
          ext(
            [
              [0, 0],
              [1.8, 0.5],
              [1.35, 0],
              [3, 0.18],
              [0.94, -0.65],
              [1.22, -0.23],
            ],
            0.1,
          ),
          m.plate,
          J['wing' + l],
          [0, 0.1, 0.16],
          undefined,
          [s, 1, 1],
        );
      break;
    case 15:
      m.plate.color.set('#d9324d');
      for (const [s, l] of SIDES) {
        const hand = anchors['fist' + l];
        hand.rotation.x = 0.9;
        M(tor(0.44, 0.18, PI), m.horn, hand);
        for (const [side] of SIDES) {
          M(box(0.34, 0.62, 0.36), m.horn, hand, [side * 0.44, -0.31, 0]);
          M(box(0.35, 0.22, 0.37), side === s ? m.glow : m.white, hand, [side * 0.44, -0.71, 0]);
        }
      }
      break;
    case 16:
      M(tor(0.18, 0.036), m.glow, head, [0, 0.28, 0.38]);
      break;
    case 18:
      for (const [s] of SIDES) {
        M(new THREE.DodecahedronGeometry(0.86), m.plate, hips, [s * 0.71, 0.58, -0.43]);
        M(cyl(0.67, 0.54, 0.8), m.skin, chest, [s * 0.68, 1.1, 0], [0, 0, -s * 0.34]);
        M(cyl(0.71, 0.71, 0.15), m.belly, chest, [s * 0.82, 1.53, 0], [0, 0, -s * 0.34]);
      }
      break;
    case 19:
      for (let i = 0; i < 3; i++)
        M(tor(1.16 - i * 0.04, 0.065), m.glow, chest, [0, 0.12 - i * 0.28, 0], [PI / 2, 0.12, 0]);
      break;
    case 20:
      for (const [s, l] of SIDES) {
        M(cone(0.43, 1.35, 5), m.plate, head, [s * 0.55, 0.67, -0.16], [0, 0, -s * 0.42]);
        M(cone(0.25, 0.94, 4), m.glow2, head, [s * 0.55, 0.67, 0.04], [0, 0, -s * 0.42]);
        M(
          ext(
            [
              [-1.45, 0],
              [0, 0.22],
              [1.65, 0.24],
              [1.24, -1],
              [0.65, -0.48],
              [0.37, -1.28],
              [-0.42, -0.82],
              [-1.28, -1.44],
            ],
            0.06,
          ),
          m.membrane,
          J['wingT' + l],
          undefined,
          undefined,
          [s, 1, 1],
        );
      }
      break;
    case 21: {
      const drill = anchors.src.parent!;
      for (let i = 0; i < 13; i++)
        M(oct(0.062), m.glow, drill, [(0.22 - i * 0.014) * Math.cos(i), i * 0.066, (0.22 - i * 0.014) * Math.sin(i)]);
      return (t: number) => {
        drill.rotation.y = t * 9;
      };
    }
    case 23:
      M(tor(2.02, 0.16), m.horn, chest, [0, 0.22, 0], [1.08, 0, -0.24]);
      M(sph(0.44), m.glow2, chest, [1.95, 0.22, 0]);
      break;
    case 24:
      M(
        ext(
          Array.from({ length: 10 }, (_, i) => [
            Math.sin((i * PI) / 5) * (i % 2 ? 0.4 : 0.9),
            Math.cos((i * PI) / 5) * (i % 2 ? 0.4 : 0.9),
          ]),
          0.23,
        ),
        m.horn,
        head,
        [0, 1.23, 0],
      );
      M(oct(0.23), m.glow2, head, [0, 1.23, 0.16]);
      break;
    case 25:
      J.tail0.userData.rest.y = 0.77;
      M(sph(0.52), m.crystal, J.tail6);
      for (let i = -2; i <= 2; i++)
        M(
          cone(0.19, 2.4 - Math.abs(i) * 0.38),
          i % 2 ? m.glow2 : m.crystal,
          J.tail6,
          [0.22 * i, 0.32, -1],
          [-1.23, 0, i * 0.25],
        );
      break;
    case 26:
      for (const [, l] of SIDES) M(oct(0.25), m.glow2, J['hand' + l], [0, -0.18, 0.24]);
      break;
    case 32: {
      m.skin.color.set('#202141');
      m.skin.metalness = 0.24;
      m.plate.metalness = 0.25;
      m.glow2.emissive.set('#ac52ff');
      m.horn.color.set('#ec164e');
      m.glow.emissive.set('#ff104e');
      k.x.crown!.visible = false;
      head.scale.setScalar(1.38);
      const wing = [
        [0.52, 0],
        [2.97, 1.93],
        [2.22, 0.21],
        [2.86, 0.51],
        [2, -0.8],
        [2.52, -0.69],
        [1.3, -1.84],
      ];
      for (const [s] of SIDES) {
        M(ext(wing, 0.21), m.plate, chest, [0, 0, -0.68], undefined, [s, 1, 1]);
        M(
          ext(
            [
              [0.8, 0],
              [2.78, 1.74],
              [1.93, 0.36],
            ],
            0.08,
          ),
          m.glow,
          chest,
          [0, 0, -0.5],
          undefined,
          [s, 1, 1],
        );
        M(box(0.34, 0.076, 0.12), m.glow2, head, [s * 0.15, 0.28, 0.39], [0, 0, s * 0.23]);
        M(cone(0.105, 0.78, 4), m.horn, head, [s * 0.36, 0.64, 0.1], [0, 0, -s * 0.63]);
      }
      const blade = anchors.fistR;
      blade.rotation.z = 0.74;
      blade.rotation.x = -0.52;
      M(
        ext(
          [
            [-0.17, 0],
            [0.17, 0],
            [0.14, 2.17],
            [0, 2.76],
            [-0.17, 2.1],
          ],
          0.15,
        ),
        m.plate,
        blade,
        [0, 0, 0.36],
        [1.16, 0, 0],
      );
      M(box(0.085, 0.14, 2.48), m.glow, blade, [-0.15, 0.5, 1.5], [-0.41, 0, 0]);
      M(box(0.89, 0.14, 0.18), m.horn, blade, [0, 0, 0.34]);
      const aura = grp(hips);
      const shadow = new THREE.MeshBasicMaterial({
        color: '#130225',
        transparent: false,
        opacity: 0.6,
        depthWrite: false,
      });
      orbit(9, (x, y, a) => M(cone(0.29, 1.6 + 0.65 * y, 5), shadow, aura, [1.82 * x, -1.32, 1.82 * y], [0, a, 0.28]));
      mergeStatic(aura);
      shadow.transparent = true;
      return (t: number) => {
        aura.rotation.y = t;
      };
    }
  }
  return () => {};
}
