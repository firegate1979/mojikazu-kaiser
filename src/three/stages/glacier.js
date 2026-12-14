import * as THREE from 'three';
import { PI, V, lerp, prep, merged, inst, HEAD, OUT, VW } from './core.js';
import { std, add, ring, ambient } from './shared.js';

export function glacier(c) {
  const { root, U, rnd, fx, puffs, shards } = c;
  const feet = [V(0, 0, 4), V(0, 0, -9)];
  // mirror-ice field: reflects the same sky function (aurora, stars) + soft contact shadows
  const ice = add(root, new THREE.PlaneGeometry(1600, 1600), new THREE.ShaderMaterial({
    uniforms: { ...U, uFeet: { value: feet } }, fog: false, vertexShader: VW,
    fragmentShader: HEAD + `uniform vec3 uFeet[2]; varying vec3 vW; void main(){ vec2 p=vW.xz;
      vec2 g=floor(p*.16),f=fract(p*.16); float m1=8.,m2=8.;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y)); vec2 r=o+vec2(hash(g+o),hash(g+o+17.))-f; float d=dot(r,r); if(d<m1){m2=m1;m1=d;}else if(d<m2)m2=d; }
      float crack=1.-smoothstep(0.,.06,sqrt(m2)-sqrt(m1));
      vec3 n=normalize(vec3(.02*sin(p.x*.7+p.y*.3)+.012*(hash(g)-.5),1.,.02*cos(p.y*.6)));
      vec3 Vd=normalize(cameraPosition-vW); vec3 R=reflect(-Vd,n); float fres=.12+.88*pow(1.-max(dot(n,Vd),0.),4.);
      vec3 base=vec3(.10,.22,.40)*(.8+.4*hash(g)); vec3 c=mix(base,skyCol(R),.5+.45*fres)+crack*vec3(.35,.75,1.)*.55;
      for(int i=0;i<2;i++){ float d=distance(p,uFeet[i].xz); c*=1.-.6*exp(-d*d*.25)*smoothstep(6.,0.,uFeet[i].y); }
      float dist=length(vW.xz-cameraPosition.xz); c=mix(c,skyCol(normalize(vec3(vW.x-cameraPosition.x,.002,vW.z-cameraPosition.z))),smoothstep(160.,620.,dist));
      gl_FragColor=vec4(c,1.);` + OUT + `}`,
  }), [0, 0, 0], [-PI / 2, 0, 0]);
  ice.frustumCulled = false;
  // 3D aurora curtains (merged ribbons, additive, waving in the vertex shader)
  const ap = [], au = [], ai = [];
  for (let r = 0; r < 4; r++) {
    const R = 240 + r * 50, a0 = -PI / 2 - 1.3 + r * 0.25, a1 = a0 + 1.9 + r * 0.2, base = ap.length / 3, y0 = 22 + r * 10, H = 80 + r * 12;
    for (let i = 0; i <= 90; i++) {
      const a = lerp(a0, a1, i / 90);
      for (const v of [0, 1]) { ap.push(Math.cos(a) * R, y0 + v * H, Math.sin(a) * R); au.push(i / 90 + r * 0.37, v); }
      if (i < 90) { const k = base + i * 2; ai.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
  }
  const ag = new THREE.BufferGeometry();
  ag.setAttribute('position', new THREE.Float32BufferAttribute(ap, 3));
  ag.setAttribute('uv', new THREE.Float32BufferAttribute(au, 2));
  ag.setIndex(ai);
  const aur = add(root, ag, new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: `uniform float uTime; varying vec2 vUv; void main(){ vUv=uv; vec3 p=position; vec2 dir=normalize(p.xz); p.xz+=dir*(sin(uv.x*18.+uTime*.6)*14.+sin(uv.x*41.-uTime)*5.)*(.4+uv.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv; void main(){ float fold=.45+.55*pow(.5+.5*sin(vUv.x*160.+uTime*1.3+sin(vUv.x*23.)*4.),2.);
      float a=smoothstep(0.,.12,vUv.y)*pow(1.-vUv.y,1.6)*fold*(.6+.4*sin(vUv.x*9.+uTime*.4));
      vec3 c=mix(vec3(.15,1.6,.75),vec3(1.1,.35,1.5),smoothstep(.35,.95,vUv.y)); gl_FragColor=vec4(c*a*1.5,1.);` + OUT + `}`,
  }));
  aur.frustumCulled = false;
  // icebergs, crystal pillars, distant snow peaks, frosted trees (juhyo)
  const berg = [];
  for (let i = 0; i < 40; i++) { const [x, z] = ring(rnd, 45, 190, 10); const s = 8 + rnd() * 22; berg.push({ p: [x, s * 0.3, z], r: [rnd() * 0.4, rnd() * 3, rnd() * 0.3], s: [s, s * (0.8 + rnd() * 1.4), s * (0.7 + rnd() * 0.6)] }); }
  inst(new THREE.IcosahedronGeometry(1, 0), std({ color: '#cfefff', roughness: 0.12, metalness: 0.05, emissive: '#16407a', emissiveIntensity: 0.2, flatShading: true }), berg, root);
  const cry = [];
  for (let i = 0; i < 40; i++) {
    const side = i % 2 ? 1 : -1, x = side * (19 + rnd() * 16), z = -24 + rnd() * 36, h = 3 + rnd() * 10;
    cry.push({ p: [x, h * 0.45, z], r: [(rnd() - 0.5) * 0.6, rnd() * 3, (rnd() - 0.5) * 0.6], s: [0.6 + rnd() * 1.1, h, 0.6 + rnd() * 1.1] });
  }
  inst(new THREE.CylinderGeometry(0.5, 0.8, 1, 6), std({ color: '#5fd8f0', roughness: 0.08, emissive: '#2ab8ff', emissiveIntensity: 0.75, flatShading: true }), cry, root);
  const peaks = [];
  for (let i = 0; i < 26; i++) { const a = -PI / 2 + (i / 25 - 0.5) * 3.6, r = 420 + rnd() * 120, h = 90 + rnd() * 110; peaks.push({ p: [Math.cos(a) * r, h / 2 - 5, Math.sin(a) * r], s: [70 + rnd() * 50, h, 70 + rnd() * 50], r: [0, rnd() * 3, 0] }); }
  inst(new THREE.ConeGeometry(1, 1, 6), std({ color: '#e8f4ff', roughness: 0.7, flatShading: true }), peaks, root);
  const tree = merged([prep(new THREE.ConeGeometry(1, 2.2, 7).translate(0, 1.6, 0), '#fff'), prep(new THREE.ConeGeometry(0.75, 1.8, 7).translate(0, 2.9, 0), '#fff'), prep(new THREE.ConeGeometry(0.45, 1.3, 7).translate(0, 3.9, 0), '#fff')]);
  const trees = [];
  for (let i = 0; i < 70; i++) { const [x, z] = ring(rnd, 30, 110, 8); trees.push({ p: [x, 0, z], s: 1.4 + rnd() * 2.2, r: [0, rnd() * 3, 0] }); }
  inst(tree, std({ color: '#f4fbff', roughness: 0.6, emissive: '#6aa8ff', emissiveIntensity: 0.12, flatShading: true }), trees, root);
  if (!c.lite && !c.reduced) ambient(root, U, { n: 1400, box: [90, 40, 90], vel: [0.8, -2.2, 0.3], color: '#ffffff', k: 1.2, size: 0.22 }, rnd);
  return {
    update(t, dt, info) { feet[0].copy(info.kaiser); feet[1].copy(info.kaiju); },
    impact(p, power, kind) {
      shards.emit(p.clone().setY(0.3), (14 * power) | 0, { speed: 5 * power, up: 7, life: 1.4, size: 1.1, floor: 0.2 });
      puffs.emit(p, (16 * power) | 0, ['#ffffff', '#eaf6ff', '#d6ecff'], { ring: true, speed: 5 * power, size: 1.5 + power * 0.5, life: 1.5 });
      fx.emit(p, (50 * power) | 0, ['#ffffff', '#bff4ff', '#7fe8ff'], { speed: 7, up: 2, life: 0.8 });
      fx.ring(p.clone().setY(0.08), '#7fe8ff', { r1: 3 + 3 * power, dur: 0.55 });
      return kind === 'fall' ? 'パキーーン！ こおりの けっしょうが とびちる！' : 'パキン！';
    },
    wake(p) { puffs.emit(p.clone().setY(0.3), 2, ['#ffffff', '#e6f4ff'], { speed: 2, size: 0.9, life: 0.8 }); },
  };
}
