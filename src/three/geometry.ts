import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type XYZ = [number, number, number];
export const { clamp, lerp } = THREE.MathUtils;
export const TAU = Math.PI * 2,
  PI = Math.PI;
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
export const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);
export const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const hdr = (hex: THREE.ColorRepresentation, k: number) => new THREE.Color(hex).multiplyScalar(k);
/* ================= 共通ヘルパー（ハードサーフェス造形） ================= */
export function ext(pts: number[][], depth: number, bevel = 0.02, segs = 2) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: segs,
    curveSegments: 8,
  });
  g.translate(0, 0, -depth / 2);
  return g;
}
export const mir = (pts: number[][], s: number) => pts.map(([x, y]) => [x * s, y]);
export const lathe = (prof: number[][], n = 28) =>
  new THREE.LatheGeometry(
    prof.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0005), y)),
    n,
  );
export const cyl = (r1: number, r2: number, h: number, n = 20) => new THREE.CylinderGeometry(r1, r2, h, n);
export function mesh<M extends THREE.Material>(
  geo: THREE.BufferGeometry,
  mat: M,
  parent: THREE.Object3D,
  p: XYZ = [0, 0, 0],
  r: XYZ = [0, 0, 0],
  s: XYZ | number | null = null,
  shadow = true,
) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p);
  m.rotation.set(...r);
  if (s) Array.isArray(s) ? m.scale.set(...s) : m.scale.setScalar(s);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  parent.add(m);
  return m;
}
export function grp(parent: THREE.Object3D, p: XYZ = [0, 0, 0], r: XYZ = [0, 0, 0], name?: string) {
  const g = new THREE.Group();
  g.position.set(...p);
  g.rotation.set(...r);
  if (name) g.name = name;
  parent.add(g);
  return g;
}
// 関節ごとに同じマテリアルの静的メッシュを1つに結合 → ドローコール削減（iPhone 60fps 対策）
export function mergeStatic(root: THREE.Object3D) {
  const nodes: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) nodes.push(o);
  });
  let saved = 0;
  for (const node of nodes) {
    const by = new Map<string, THREE.Mesh[]>();
    for (const c of node.children)
      if (c instanceof THREE.Mesh && !(c instanceof THREE.InstancedMesh) && !(c instanceof THREE.SkinnedMesh)
        && !c.material.transparent && !c.userData.keep) {
        const k = c.material.uuid + (c.castShadow ? 's' : '');
        (by.get(k) || by.set(k, []).get(k)!).push(c);
      }
    for (const list of by.values()) {
      if (list.length < 2) continue;
      const geos = list.map((c) => {
        c.updateMatrix();
        let g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
        for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
        g.applyMatrix4(c.matrix);
        return g;
      });
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const m = new THREE.Mesh(merged, list[0].material);
      m.castShadow = list[0].castShadow;
      m.receiveShadow = true;
      for (const c of list) {
        node.remove(c);
        c.geometry.dispose();
      }
      node.add(m);
      saved += list.length - 1;
    }
  }
  return saved;
}

export function disposeTree(root: THREE.Object3D) {
  const resources = new Set<{ dispose(): void }>();
  const visited = new WeakSet<object>();
  function uniformTextures(value: unknown) {
    if (!value || typeof value !== 'object' || visited.has(value)) return;
    visited.add(value);
    if (value instanceof THREE.Texture) resources.add(value);
    else if (!ArrayBuffer.isView(value)) Object.values(value).forEach(uniformTextures);
  }
  root.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) resources.add(o);
    if (o instanceof THREE.SkinnedMesh) resources.add(o.skeleton);
    if (o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Points) {
      resources.add(o.geometry);
      for (const m of [o.material].flat()) {
        for (const value of Object.values(m)) if (value instanceof THREE.Texture) resources.add(value);
        if (m instanceof THREE.ShaderMaterial) uniformTextures(m.uniforms);
        resources.add(m);
      }
    }
  });
  root.removeFromParent();
  resources.forEach((r) => r.dispose());
}
export function glowMat(color: THREE.ColorRepresentation, k = 3, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    color: hdr(color, k),
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
