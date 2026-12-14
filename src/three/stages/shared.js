import * as THREE from 'three';
import { TAU, V, hdr, lerp, OUT } from './core.js';

export const std = (o) => new THREE.MeshStandardMaterial(o);
export const basic = (o) => new THREE.MeshBasicMaterial(o);
export const glow = (c, k = 3, opacity = 1) => basic({ color: hdr(c, k), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
/** @param {number | number[]} s */
export const add = (parent, geo, mat, p = [0, 0, 0], r = [0, 0, 0], s = 1) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.fromArray(p);
  m.rotation.set(r[0],r[1],r[2]);
  typeof s === 'number' ? m.scale.setScalar(s) : m.scale.fromArray(s);
  m.castShadow = false;
  m.receiveShadow = false;
  parent.add(m);
  return m;
};
// arena keep-out (kaiser at z=4, kaiju at z=-9)
export const inArena = (x, z, m = 0) => Math.abs(x) < 16 + m && z > -24 - m && z < 14 + m;
export function ring(rnd, rMin, rMax, keep = 0) {
  for (;;) {
    const a = rnd() * TAU, r = lerp(rMin, rMax, Math.sqrt(rnd()));
    const x = Math.cos(a) * r, z = Math.sin(a) * r - 4;
    if (!inArena(x, z, keep)) return [x, z];
  }
}
// time-animated ambient points (snow, embers, dust, cloud motes) — 1 draw, no CPU per frame
export function ambient(root, U, o, rnd) {
  const n = o.n, p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    p[i * 3] = (rnd() - 0.5) * o.box[0];
    p[i * 3 + 1] = rnd() * o.box[1];
    p[i * 3 + 2] = (rnd() - 0.5) * o.box[2];
    s[i] = rnd();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uScale: { value: 500 }, uColor: { value: hdr(o.color, o.k ?? 1) }, uVel: { value: V(...o.vel) }, uBox: { value: V(...o.box) }, uCenter: { value: V(0, o.y0 ?? 0, -3) }, uSize: { value: o.size } },
    transparent: true,
    depthWrite: false,
    blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `attribute float seed; uniform float uTime,uScale,uSize; uniform vec3 uVel,uBox,uCenter; varying float vA;
      void main(){ vec3 q=position+uVel*uTime*(.6+seed*.8); q.x+=sin(uTime*(.7+seed)+seed*30.)*1.2; q.z+=cos(uTime*(.5+seed)+seed*20.)*1.2;
        q=mod(q+uBox*.5,uBox)-uBox*.5; q.y+=uBox.y*.5; vec3 w=q+uCenter;
        vec4 mv=viewMatrix*vec4(w,1.); gl_PointSize=min(uSize*(.5+seed)*uScale/max(.5,-mv.z),48.);
        vA=(.45+.55*sin(uTime*4.+seed*50.))*smoothstep(0.,6.,q.y)*smoothstep(uBox.y,uBox.y*.7,q.y); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uColor; varying float vA; void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; float a=smoothstep(.5,0.,d); gl_FragColor=vec4(uColor,a*vA);` + OUT + `}`,
  }));
  m.frustumCulled = false;
  root.add(m);
  return m;
}
