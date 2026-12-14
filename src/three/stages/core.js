// Shared helpers, GLSL chunks and effect pools for the battle stages.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { PI, TAU, V, hdr, clamp, lerp, seg, easeOut, disposeTree } from '../geometry';
export { PI, TAU, V, hdr, clamp, lerp, seg };
export const col = (h) => new THREE.Color(h);

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- geometry helpers (merge static parts into one draw call) ---------- */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function prep(g, color) {
  let n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
  if (!n.attributes.normal) n.computeVertexNormals();
  if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
  const pos = n.attributes.position, a = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    if (typeof color === 'function') c.set(color(pos.getX(i), pos.getY(i), pos.getZ(i)));
    else c.set(color);
    a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b;
  }
  n.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return n;
}
export function xf(g, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  _e.set(r[0], r[1], r[2]);
  _q.setFromEuler(_e);
  _m.compose(_p.set(p[0], p[1], p[2]), _q, typeof s === 'number' ? _s.setScalar(s) : _s.set(s[0], s[1], s[2]));
  g.applyMatrix4(_m);
  return g;
}
export const part = (g, color, p, r, s) => prep(xf(g, p, r, s), color);
export function merged(parts) {
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return g;
}
export function inst(geo, mat, list, parent) {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  const c = new THREE.Color();
  list.forEach((o, i) => {
    const r = o.r || [0,0,0];
    _e.set(r[0], r[1], r[2]);
    _q.setFromEuler(_e);
    const s = o.s ?? 1;
    _m.compose(_p.fromArray(o.p), _q, typeof s === 'number' ? _s.setScalar(s) : _s.fromArray(s));
    m.setMatrixAt(i, _m);
    if (o.c) m.setColorAt(i, c.set(o.c));
  });
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.computeBoundingSphere();
  parent.add(m);
  return m;
}
export function setInst(m, i, p, r, s) {
  _e.set(r[0], r[1], r[2]);
  _q.setFromEuler(_e);
  _m.compose(p, _q, typeof s === 'number' ? _s.setScalar(s) : _s.set(s[0], s[1], s[2]));
  m.setMatrixAt(i, _m);
}
export function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  draw(x, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (rep) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep[0], rep[1]);
  }
  t.anisotropy = 4;
  return t;
}
export const NOISE = `
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.02+vec2(3.1,1.7);a*=.5;}return v;}
float hash3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(hash3(i),hash3(i+vec3(1.,0.,0.)),f.x),mix(hash3(i+vec3(0.,1.,0.)),hash3(i+vec3(1.,1.,0.)),f.x),f.y),
mix(mix(hash3(i+vec3(0.,0.,1.)),hash3(i+vec3(1.,0.,1.)),f.x),mix(hash3(i+vec3(0.,1.,1.)),hash3(i+vec3(1.,1.,1.)),f.x),f.y),f.z);}
`;
// One sky function shared by the dome, the sea, the cloud sea and the ice mirror,
// so reflections always match the sky (no reflection render pass needed).
export const SKY = `
uniform float uTime;
uniform vec3 uTop,uHor,uBot,uSunDir,uSunCol,uGlowCol;
uniform float uSunSize,uGlow,uStars,uAurora,uNebula;
vec3 skyCol(vec3 d){
  float h=d.y;
  vec3 c=h>0.?mix(uHor,uTop,pow(clamp(h,0.,1.),.55)):mix(uHor,uBot,smoothstep(0.,.3,-h));
  c+=uGlowCol*uGlow*pow(1.-min(abs(h),1.),6.);
  float sd=max(dot(d,uSunDir),0.);
  c+=uSunCol*(smoothstep(1.-uSunSize,1.-uSunSize*.55,sd)*6.+pow(sd,90.)*.9+pow(sd,7.)*.25);
  if(uStars>0.){vec3 q=d*170.;vec3 id=floor(q);float r=hash3(id);vec3 f=fract(q)-.5;
    float s=step(.983,r)*smoothstep(.34,0.,length(f));s*=.55+.45*sin(uTime*2.+r*60.);
    c+=vec3(.9,.93,1.)*s*uStars*smoothstep(-.02,.2,h)*2.6;}
  if(uNebula>0.){float n=noise3(d*3.)*.6+noise3(d*7.)*.3+noise3(d*15.)*.1;
    float band=exp(-pow(dot(d,normalize(vec3(.35,.75,.55)))*2.4,2.));
    c+=mix(vec3(.30,.05,.50),(uNebula>1.?vec3(.48,.01,.16):vec3(.04,.35,.65)),n)*smoothstep(.42,.8,n)*band*uNebula;}
  if(uAurora>0.){float az=atan(d.z,d.x);float a=0.;
    for(int i=0;i<3;i++){float fi=float(i);float y=.16+.07*fi+.04*sin(az*2.+uTime*.25+fi*2.);float k=h-y;
      float band=smoothstep(-.012,0.,k)*exp(-max(k,0.)*14.);
      float cur=.5+.5*sin(az*34.+uTime*(.5+fi*.3)+3.*sin(az*5.+uTime*.2));a+=band*(.35+.65*cur);}
    c+=mix(vec3(.1,1.,.5),vec3(.6,.25,1.),clamp((h-.18)*4.,0.,1.))*a*uAurora;}
  return c;
}
`;
export const HEAD = NOISE + SKY;
export const OUT = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
export const VW = `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

export function skyUniforms(t) {
  const d = V(...t.sun).normalize();
  return {
    uTime: { value: 0 },
    uTop: { value: col(t.top) },
    uHor: { value: col(t.hor) },
    uBot: { value: col(t.bot) },
    uSunDir: { value: d },
    uSunCol: { value: col(t.sunCol) },
    uSunSize: { value: t.sunSize },
    uGlow: { value: t.glow ?? 0 },
    uGlowCol: { value: col(t.glowCol ?? '#000000') },
    uStars: { value: t.stars ?? 0 },
    uAurora: { value: t.aurora ?? 0 },
    uNebula: { value: t.nebula ?? 0 },
  };
}
export function skyDome(U) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(900, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: { ...U },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `varying vec3 vP; void main(){ vP=mat3(modelMatrix)*position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: HEAD + `varying vec3 vP; void main(){ gl_FragColor=vec4(skyCol(normalize(vP)),1.);` + OUT + `}`,
    }),
  );
  m.renderOrder = -10;
  m.frustumCulled = false;
  return m;
}

/* ---------- soft (normal-blended) puffs: clouds, smoke, dust, sea foam, snow powder ---------- */
export function puffs(scene) {
  const N = 640;
  const pos = new Float32Array(N * 3), pc = new Float32Array(N * 3), ps = new Float32Array(N), pa = new Float32Array(N);
  const vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), s0 = new Float32Array(N), grow = new Float32Array(N), grav = new Float32Array(N), a0 = new Float32Array(N);
  let head = 0;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('pcolor', new THREE.BufferAttribute(pc, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('psize', new THREE.BufferAttribute(ps, 1).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('palpha', new THREE.BufferAttribute(pa, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 400 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec3 pcolor; attribute float psize; attribute float palpha; uniform float uScale; varying vec3 vC; varying float vA;
      void main(){ vC=pcolor; vA=palpha; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=min(psize*uScale/max(.3,-mv.z),360.); vA*=smoothstep(.8,2.5,-mv.z); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 q=gl_PointCoord-.5; float d=length(q); if(d>.5) discard;
      float a=smoothstep(.5,.12,d); gl_FragColor=vec4(vC*(.84-.36*q.y),a*vA);` + OUT + `}`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  scene.add(pts);
  const c = new THREE.Color();
  function emit(p, n, colors, o = {}) {
    const sp = o.speed ?? 3, lf = o.life ?? 1.2, sz = o.size ?? 1.2;
    for (let i = 0; i < n; i++) {
      const k = head;
      head = (head + 1) % N;
      c.set(Array.isArray(colors) ? colors[(Math.random() * colors.length) | 0] : colors);
      pc[k * 3] = c.r; pc[k * 3 + 1] = c.g; pc[k * 3 + 2] = c.b;
      const j = o.jitter ?? 0.4;
      pos[k * 3] = p.x + (Math.random() - 0.5) * j;
      pos[k * 3 + 1] = p.y + (Math.random() - 0.5) * j * (o.ring ? 0.2 : 1);
      pos[k * 3 + 2] = p.z + (Math.random() - 0.5) * j;
      let vx = Math.random() * 2 - 1, vy = Math.random() * 2 - 1, vz = Math.random() * 2 - 1;
      const l = Math.hypot(vx, vy, vz) || 1;
      vx /= l; vy /= l; vz /= l;
      if (o.ring) vy *= 0.1;
      if (o.dir) { vx = vx * (o.spread ?? 0.4) + o.dir.x; vy = vy * (o.spread ?? 0.4) + o.dir.y; vz = vz * (o.spread ?? 0.4) + o.dir.z; }
      const s = sp * (0.45 + Math.random() * 0.55);
      vel[k * 3] = vx * s; vel[k * 3 + 1] = vy * s + (o.up ?? 0); vel[k * 3 + 2] = vz * s;
      life[k] = max[k] = lf * (0.6 + Math.random() * 0.4);
      s0[k] = sz * (0.6 + Math.random() * 0.8);
      grow[k] = o.grow ?? 1.6;
      grav[k] = o.grav ?? 0;
      a0[k] = o.alpha ?? 0.9;
    }
  }
  let live = false;
  function update(dt, height, fov) {
    mat.uniforms.uScale.value = height / (2 * Math.tan((fov * PI) / 360));
    live = false;
    for (let k = 0; k < N; k++) {
      if (life[k] <= 0) { pa[k] = 0; continue; }
      live = true;
      life[k] -= dt;
      const t = clamp(life[k] / max[k], 0, 1), dr = 1 - 1.8 * dt;
      vel[k * 3 + 1] -= grav[k] * dt;
      vel[k * 3] *= dr; vel[k * 3 + 1] *= dr; vel[k * 3 + 2] *= dr;
      pos[k * 3] += vel[k * 3] * dt; pos[k * 3 + 1] += vel[k * 3 + 1] * dt; pos[k * 3 + 2] += vel[k * 3 + 2] * dt;
      pa[k] = a0[k] * Math.min(1, (1 - t) * 8) * t;
      ps[k] = s0[k] * (1 + (1 - t) * grow[k]);
    }
    for (const n of ['position', 'pcolor', 'psize', 'palpha']) g.attributes[n].needsUpdate = true;
  }
  function clear() { life.fill(0); pa.fill(0); }
  return { emit, update, clear, get live() { return live; } };
}

/* ---------- shards: ice crystals / rocks / station debris (1 instanced draw) ---------- */
export function shards(scene) {
  const N = 64;
  const geos = { ice: new THREE.OctahedronGeometry(0.42, 0), rock: new THREE.DodecahedronGeometry(0.42, 0), plate: new THREE.BoxGeometry(0.7, 0.12, 0.5) };
  geos.ice.scale(0.7, 1.6, 0.7);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, metalness: 0.1, flatShading: true });
  const m = new THREE.InstancedMesh(geos.ice, mat, N);
  m.frustumCulled = false;
  scene.add(m);
  const P = Array.from({ length: N }, () => ({ p: V(), v: V(), r: V(), w: V(), life: 0, max: 1, s: 1, g: 0, floor: -99 }));
  let head = 0;
  const zero = V(0, -999, 0);
  for (let i = 0; i < N; i++) setInst(m, i, zero, [0, 0, 0], 0);
  function look(shape, color, emissive = '#000000', k = 0) {
    m.geometry = geos[shape];
    mat.color.set(color);
    mat.emissive.set(emissive);
    mat.emissiveIntensity = k;
  }
  function emit(p, n, o = {}) {
    for (let i = 0; i < n; i++) {
      const s = P[head];
      head = (head + 1) % N;
      s.p.copy(p).add(V((Math.random() - 0.5) * 0.8, Math.random() * 0.4, (Math.random() - 0.5) * 0.8));
      const a = Math.random() * TAU, sp = (o.speed ?? 6) * (0.5 + Math.random() * 0.5);
      s.v.set(Math.cos(a) * sp, (o.up ?? 7) * (0.6 + Math.random() * 0.6), Math.sin(a) * sp);
      s.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      s.w.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
      s.life = s.max = (o.life ?? 1.4) * (0.7 + Math.random() * 0.5);
      s.s = (o.size ?? 1) * (0.5 + Math.random() * 0.9);
      s.g = o.grav ?? 16;
      s.floor = o.floor ?? -99;
    }
  }
  let any = false;
  function update(dt) {
    any = false;
    for (let i = 0; i < N; i++) {
      const s = P[i];
      if (s.life <= 0) continue;
      any = true;
      s.life -= dt;
      s.v.y -= s.g * dt;
      s.p.addScaledVector(s.v, dt);
      if (s.p.y < s.floor) { s.p.y = s.floor; s.v.y *= -0.3; s.v.x *= 0.6; s.v.z *= 0.6; }
      s.r.addScaledVector(s.w, dt);
      const k = s.life > 0 ? s.s * Math.min(1, s.life / (s.max * 0.3)) : 0;
      setInst(m, i, s.life > 0 ? s.p : zero, [s.r.x, s.r.y, s.r.z], k);
    }
    m.instanceMatrix.needsUpdate = true;
  }
  function clear() {
    for (let i = 0; i < N; i++) { P[i].life = 0; setInst(m, i, zero, [0, 0, 0], 0); }
    m.instanceMatrix.needsUpdate = true;
  }
  return { look, emit, update, clear, get live() { return any; } };
}

/* ---------- water / lava columns (pooled, 0 draws when idle) ---------- */
export function columns(scene) {
  const geo = new THREE.CylinderGeometry(1, 1.35, 1, 28, 6, true);
  geo.translate(0, 0.5, 0);
  const list = Array.from({ length: 4 }, (_, i) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: col('#ffffff') }, uAlpha: { value: 0 }, uTime: { value: 0 }, uSeed: { value: i * 7.3 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `uniform float uTime,uSeed; varying vec2 vUv; void main(){ vUv=uv; vec3 p=position;
        float wob=sin(uv.x*25.13+uSeed)*.1+sin(uv.x*9.42-uTime*7.)*.07; p.xz*=1.+wob*uv.y+uv.y*uv.y*.9;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uAlpha,uTime,uSeed; varying vec2 vUv; void main(){
        float st=.55+.45*sin(vUv.x*62.8+uSeed*3.+sin(vUv.x*12.6+uSeed)*4.+vUv.y*3.);
        float a=uAlpha*st*smoothstep(1.,.5,vUv.y)*smoothstep(0.,.06,vUv.y);
        gl_FragColor=vec4(uColor*(.75+.5*vUv.y),a);` + OUT + `}`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.visible = false;
    m.renderOrder = 4;
    scene.add(m);
    return { m, t: 0, dur: 1, h: 4, r: 1 };
  });
  let head = 0;
  function fire(p, o = {}) {
    const c = list[head];
    head = (head + 1) % list.length;
    c.m.position.copy(p);
    c.m.visible = true;
    c.t = 0;
    c.dur = o.dur ?? 1.1;
    c.h = o.h ?? 5;
    c.r = o.r ?? 1.2;
    c.m.material.uniforms.uColor.value.set(o.color ?? '#ffffff').multiplyScalar(o.k ?? 1);
    c.m.material.blending = o.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
  }
  function update(dt, time) {
    for (const c of list) {
      if (!c.m.visible) continue;
      c.t += dt;
      const k = c.t / c.dur;
      if (k >= 1) { c.m.visible = false; continue; }
      c.m.scale.set(c.r * (1 + k * 0.7), c.h * easeOut(Math.min(1, k * 3.2)) * (1 - 0.35 * seg(k, 0.55, 1)), c.r * (1 + k * 0.7));
      c.m.material.uniforms.uAlpha.value = 0.95 * Math.pow(1 - k, 1.3);
      c.m.material.uniforms.uTime.value = time;
    }
  }
  function clear() { list.forEach((c) => (c.m.visible = false)); }
  return { fire, update, clear };
}

/* ---------- themed rail ribbon (rainbow sky rail, hydro rail, magma rail...) ---------- */
export function ribbonRail(scene, curve, colors, width = 1.7) {
  const N = 140, pos = [], uv = [], idx = [];
  const up = V(0, 1, 0);
  for (let i = 0; i <= N; i++) {
    const u = i / N, p = curve.getPointAt(u), t = curve.getTangentAt(u);
    const side = V().crossVectors(t, up).normalize().multiplyScalar(width / 2);
    pos.push(p.x - side.x, p.y + 0.06, p.z - side.z, p.x + side.x, p.y + 0.06, p.z + side.z);
    uv.push(0, u, 1, u);
    if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const C = colors.map((h) => col(h));
  while (C.length < 6) C.push(C[C.length - 1].clone());
  const mat = new THREE.ShaderMaterial({
    uniforms: { uC: { value: C }, uN: { value: colors.length }, uTime: { value: 0 }, uReveal: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: colors.length === 6 ? THREE.NormalBlending : THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 uC[6]; uniform float uN,uTime,uReveal; varying vec2 vUv; void main(){
      if(vUv.y>uReveal) discard;
      int i=int(clamp(floor(vUv.x*uN),0.,uN-1.)); vec3 c=uC[0];
      for(int k=1;k<6;k++) if(k==i) c=uC[k];
      float edge=smoothstep(.12,0.,vUv.x)+smoothstep(.88,1.,vUv.x);
      float pulse=pow(fract(vUv.y*14.-uTime*3.),6.);
      float head=smoothstep(uReveal-.06,uReveal,vUv.y)*2.;
      float a=(.55+edge*.9+pulse*.8+head)*smoothstep(0.,.04,vUv.y);
      gl_FragColor=vec4(c*a*1.6,1.);` + OUT + `}`,
  });
  const m = new THREE.Mesh(g, mat);
  m.renderOrder = 3;
  m.frustumCulled = false;
  scene.add(m);
  return { curve, mesh: m, set(t, reveal) { mat.uniforms.uTime.value = t; mat.uniforms.uReveal.value = reveal; }, dispose: () => disposeTree(m) };
}
