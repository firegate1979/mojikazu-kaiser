import * as THREE from 'three';
import { PI, V, col, clamp, lerp, seg, prep, part, merged, inst, NOISE, OUT } from './core.js';
import { std, add, ring, ambient } from './shared.js';

export function canyon(c) {
  const { root, U, rnd, fx, puffs, shards } = c;
  // quarry ground with gentle dunes far away (flat arena)
  const gg = new THREE.PlaneGeometry(1400, 1400, c.compact ? 48 : 140, c.compact ? 48 : 140).rotateX(-PI / 2);
  const gp = gg.attributes.position;
  const sand = col('#c98a55'), red = col('#9e4f2c'), tmp = new THREE.Color();
  const gc = new Float32Array(gp.count * 3);
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i), d = Math.hypot(x, z + 4);
    const n = Math.sin(x * 0.03) * Math.cos(z * 0.025) + Math.sin(x * 0.011 + z * 0.017) * 1.6;
    gp.setY(i, n * 1.8 * seg(d, 30, 160));
    tmp.copy(sand).lerp(red, clamp(0.5 + 0.35 * Math.sin(x * 0.05 + Math.cos(z * 0.04) * 2), 0, 1));
    gc.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  gg.setAttribute('color', new THREE.BufferAttribute(gc, 3));
  gg.computeVertexNormals();
  const ground = add(root, gg, std({ vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true;
  // stratified mesas and cliff walls (one instanced draw, colour bands baked per vertex)
  const mg = new THREE.CylinderGeometry(1, 1.15, 1, 9, 8).translate(0, 0.5, 0);
  const mp = mg.attributes.position;
  for (let i = 0; i < mp.count; i++) { const k = 1 + Math.sin(i * 7.31) * 0.07; mp.setX(i, mp.getX(i) * k); mp.setZ(i, mp.getZ(i) * k); }
  const bands = ['#b5562f', '#d27a45', '#8f3f25', '#e0a067', '#a84a2a'];
  const mesa = prep(mg, (x, y) => bands[Math.min(4, Math.floor(y * 5 + (y > 0.98 ? 0 : 0)))]);
  const ms = [];
  for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) ms.push({ p: [sx * (84 + rnd() * 22), 0, -6 - i * 28], s: [18 + rnd() * 10, 40 + rnd() * 30, 18 + rnd() * 10], r: [0, rnd() * 3, 0] });
  for (let i = 0; i < 22; i++) { const [x, z] = ring(rnd, 150, 420, 40); ms.push({ p: [x, 0, z - 120], s: [20 + rnd() * 30, 30 + rnd() * 60, 20 + rnd() * 30], r: [0, rnd() * 3, 0] }); }
  inst(mesa, std({ vertexColors: true, roughness: 0.95, flatShading: true }), ms, root);
  // arch dam between two great cliffs + spillway water
  inst(mesa.clone(), std({ vertexColors: true, roughness: 0.95, flatShading: true }), [{ p: [-80, 0, -228], s: [42, 50, 42] }, { p: [80, 0, -228], s: [42, 50, 42] }], root);
  add(root, new THREE.CylinderGeometry(110, 110, 34, 48, 1, true, PI - 0.36, 0.72), std({ color: '#cfc6b8', roughness: 0.85, side: THREE.DoubleSide }), [0, 17, -112]);
  add(root, new THREE.CylinderGeometry(109.4, 109.4, 34, 12, 1, true, PI - 0.06, 0.12), new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: NOISE + `uniform float uTime; varying vec2 vUv; void main(){ float n=noise(vec2(vUv.x*40.,vUv.y*6.+uTime*3.)); vec3 c=mix(vec3(.75,.85,.95),vec3(1.25),n); gl_FragColor=vec4(c,.75+.25*n);` + OUT + `}`,
  }), [0, 17, -112]);
  // steel pylons + power lines
  if (c.lite) return { update() {} };
  const legs = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) legs.push(part(new THREE.BoxGeometry(0.5, 34, 0.5), '#fff', [sx * 2.2, 17, sz * 2.2], [sz * -0.07, 0, sx * 0.07]));
  for (let y = 4; y < 32; y += 4) { const w = 4.8 - y * 0.08; legs.push(part(new THREE.BoxGeometry(w * 2, 0.3, 0.3), '#fff', [0, y, w]), part(new THREE.BoxGeometry(w * 2, 0.3, 0.3), '#fff', [0, y, -w]), part(new THREE.BoxGeometry(0.3, 0.3, w * 2), '#fff', [w, y, 0]), part(new THREE.BoxGeometry(0.3, 0.3, w * 2), '#fff', [-w, y, 0])); }
  for (const y of [24, 30]) legs.push(part(new THREE.BoxGeometry(0.6, 0.6, 16), '#fff', [0, y, 0]));
  const tpos = [[-150, -95], [-75, -105], [0, -112], [75, -105], [150, -95]];
  inst(merged(legs), std({ color: '#4d5158', metalness: 0.6, roughness: 0.5 }), tpos.map(([x, z]) => ({ p: [x, 0, z], r: [0, PI / 2, 0] })), root);
  const wires = [];
  for (let i = 0; i < tpos.length - 1; i++) for (const [y, oz] of [[24, -7.5], [24, 7.5], [30, -7.5], [30, 7.5]]) {
    const [x0, z0] = tpos[i], [x1, z1] = tpos[i + 1];
    for (let k = 0; k < 12; k++) {
      const u0 = k / 12, u1 = (k + 1) / 12, s = (u) => -6 * 4 * u * (1 - u);
      wires.push(lerp(x0, x1, u0) + oz * 0, y + s(u0), lerp(z0, z1, u0) + oz, lerp(x0, x1, u1), y + s(u1), lerp(z0, z1, u1) + oz);
    }
  }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  root.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#2a1d1a' })));
  const rocks = [];
  for (let i = 0; i < 44; i++) { const [x, z] = ring(rnd, 20, 90, 2); const s = 0.6 + rnd() * 2.6; rocks.push({ p: [x, s * 0.3, z], r: [rnd() * 3, rnd() * 3, rnd() * 3], s: [s, s * 0.7, s] }); }
  inst(new THREE.DodecahedronGeometry(1, 0), std({ color: '#8a4a2e', roughness: 1, flatShading: true }), rocks, root);
  if (!c.lite && !c.reduced) ambient(root, U, { n: 600, box: [90, 14, 90], vel: [5, 0.2, 1], color: '#e8b27a', k: 0.9, size: 0.3 }, rnd);
  let mist = 0;
  return {
    update(t, dt) {
      mist -= dt;
      if (mist < 0) { mist = 0.12; puffs.emit(V((rnd() - 0.5) * 12, 1, -222), 1, ['#ffffff', '#f2e6da'], { speed: 3, up: 2, size: 9, life: 3, grow: 1, alpha: 0.5, jitter: 6 }); }
    },
    impact(p, power, kind) {
      puffs.emit(p, (26 * power) | 0, ['#c98a55', '#e0b080', '#a86a40', '#d9a070'], { ring: true, speed: 6 * power, up: 1.2, size: 2 + power * 0.8, life: 1.8 });
      shards.emit(p.clone().setY(0.3), (10 * power) | 0, { speed: 4 * power, up: 6, life: 1.3, size: 1.2, floor: 0.2 });
      fx.emit(p, 24, ['#ffe08a', '#ffffff'], { speed: 6, life: 0.4 });
      fx.ring(p.clone().setY(0.1), '#ffd27a', { r1: 3 + 3 * power, dur: 0.5 });
      return kind === 'fall' ? 'ズドーーン！ すなけむりが もうもう！' : 'ザザッ！';
    },
    wake(p) { puffs.emit(p.clone().setY(0.3), 2, ['#c98a55', '#e0b080'], { speed: 2, size: 1.2, life: 0.9 }); },
  };
}
