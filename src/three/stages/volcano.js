import * as THREE from 'three';
import { PI, V, hdr, lerp, prep, merged, inst, setInst, canvasTex, HEAD, OUT, VW } from './core.js';
import { std, basic, glow, add, ring, ambient } from './shared.js';

export function volcano(c) {
  const { root, U, rnd, fx, puffs, columns } = c;
  // lava lake everywhere below the rock bridge
  add(root, new THREE.PlaneGeometry(1400, 1400), new THREE.ShaderMaterial({
    uniforms: { ...U }, fog: false, vertexShader: VW,
    fragmentShader: HEAD + `varying vec3 vW; void main(){ vec2 p=vW.xz*.07; vec2 fl=vec2(uTime*.05,uTime*.02);
      float n=fbm(p+fl)+.5*fbm(p*2.3-fl*1.7); float crust=smoothstep(.62,.95,n);
      vec3 c=mix(mix(vec3(.9,.14,.02),vec3(2.6,.85,.12),smoothstep(.25,.75,1.-n*.8)),vec3(.05,.02,.015),crust);
      c*=.85+.15*sin(uTime*2.+n*12.); float d=length(vW.xz-cameraPosition.xz); c=mix(c,uHor*1.2,smoothstep(120.,520.,d));
      gl_FragColor=vec4(c,1.);` + OUT + `}`,
  }), [0, -0.9, 0], [-PI / 2, 0, 0]);
  // cracked rock bridge (glowing cracks pulse)
  const crack = canvasTex(512, 512, (x, w) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, w);
    x.strokeStyle = '#ff7a2a'; x.shadowColor = '#ff5a1f'; x.shadowBlur = 10; x.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      let px = rnd() * w, py = rnd() * w;
      x.lineWidth = 1 + rnd() * 3.5;
      x.beginPath(); x.moveTo(px, py);
      for (let j = 0; j < 9; j++) { px += (rnd() - 0.5) * 70; py += (rnd() - 0.5) * 70; x.lineTo(px, py); }
      x.stroke();
    }
  }, [2, 3]);
  const top = new THREE.CircleGeometry(1, 48).rotateX(-PI / 2);
  const skirt = new THREE.CylinderGeometry(1, 1.25, 1, 48, 3, true).translate(0, -0.5, 0);
  const sp = skirt.attributes.position;
  for (let i = 0; i < sp.count; i++) { const k = 1 + (Math.sin(i * 12.9898) * 0.5) * 0.08; sp.setX(i, sp.getX(i) * k); sp.setZ(i, sp.getZ(i) * k); }
  skirt.computeVertexNormals();
  const plateau = add(root, merged([prep(top, '#fff'), prep(skirt, '#fff')]), std({ color: '#2b2220', roughness: 0.92, emissive: '#ffffff', emissiveMap: crack, emissiveIntensity: 1.3, flatShading: true }), [0, 0, -2.5], [0, 0, 0], [13, 3, 21]);
  plateau.receiveShadow = true;
  const pillars = [];
  for (let i = 0; i < 34; i++) { const [x, z] = ring(rnd, 22, 150, 4); const s = 2 + rnd() * 7; pillars.push({ p: [x, s * 0.5 - 1, z], r: [rnd(), rnd() * 3, rnd()], s: [s, s * (1.2 + rnd() * 1.8), s] }); }
  inst(new THREE.DodecahedronGeometry(1, 0), std({ color: '#1e1614', roughness: 0.95, flatShading: true, emissive: '#ff3a10', emissiveIntensity: 0.12 }), pillars, root);
  // the volcano: crater cone, lava streams, crater glow, eruption plume
  const MX = -130, MZ = -310, face = Math.atan2(-MZ, -MX);
  const prof = [[210, -2], [170, 10], [118, 30], [76, 56], [50, 74], [44, 76], [38, 71], [30, 66]].map(([r, y]) => new THREE.Vector2(r, y));
  add(root, new THREE.LatheGeometry(prof, 44), std({ color: '#2a1d1a', roughness: 0.95, flatShading: true }), [MX, 0, MZ]);
  const surf = (r) => { for (let k = 1; k < prof.length; k++) { const a = prof[k - 1], b = prof[k]; if (r <= a.x && r >= b.x) return lerp(a.y, b.y, (a.x - r) / (a.x - b.x)); } return 0; };
  const streams = [];
  for (let i = 0; i < 6; i++) {
    const a = face + (i - 2.5) * 0.3, pts = [];
    for (let j = 0; j <= 12; j++) { const u = j / 12, r = lerp(46, 205, u), aa = a + Math.sin(u * 7 + i) * 0.06; pts.push(V(MX + Math.cos(aa) * r, surf(r) + 1.4, MZ + Math.sin(aa) * r)); }
    streams.push(prep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 2.6, 5), '#fff'));
  }
  add(root, merged(streams), basic({ color: hdr('#ff5a1f', 2.6) }));
  add(root, new THREE.CircleGeometry(36, 32), basic({ color: hdr('#ffb03a', 4) }), [MX, 69, MZ], [-PI / 2, 0, 0]);
  if (c.lite) return { update() {} };
  const plume = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), std({ color: '#2d2522', roughness: 1, emissive: '#ff3a10', emissiveIntensity: 0.18, flatShading: true }), 70);
  plume.frustumCulled = false;
  root.add(plume);
  const seeds = Array.from({ length: 70 }, () => [rnd(), rnd(), rnd()]);
  if (!c.lite && !c.reduced) ambient(root, U, { n: 420, box: [70, 30, 70], vel: [0.5, 2.5, 0.2], color: '#ff8a2a', k: 3, size: 0.35, additive: true }, rnd);
  let erupt = 0;
  return {
    update(t, dt) {
      seeds.forEach(([a, b, cc], i) => {
        const ph = (t * 0.035 + a) % 1;
        setInst(plume, i, V(MX + (b - 0.5) * 40 + ph * 120, 74 + ph * 170, MZ + (cc - 0.5) * 40 + ph * 30), [a * 6, b * 6, 0], 10 + ph * 46);
      });
      plume.instanceMatrix.needsUpdate = true;
      erupt -= dt;
      if (!c.reduced && erupt < 0) { erupt = 0.25; fx.emit(V(MX + (rnd() - 0.5) * 30, 78, MZ), 6, ['#ffd34d', '#ff6a1f'], { speed: 30, up: 30, grav: 18, life: 2.4, size: 2.2 }); }
    },
    impact(p, power, kind) {
      fx.emit(p, (80 * power) | 0, ['#ffd34d', '#ff6a1f', '#ff3300', '#ffffff'], { speed: 6 * power, up: 6, grav: 7, life: 1.1, size: 0.32 });
      puffs.emit(p, (14 * power) | 0, ['#3a302c', '#4d403a', '#2a2220'], { speed: 3 * power, up: 2.2, size: 2 + power * 0.6, life: 1.8, alpha: 0.85 });
      fx.ring(p.clone().setY(0.1), '#ff8a3d', { r1: 3 + 3 * power, dur: 0.5 });
      if (kind === 'fall') columns.fire(p.clone().setY(-0.6), { h: 6, r: 1.6, color: '#ff7a2a', k: 2.2, additive: true });
      return kind === 'fall' ? 'ドドーン！ ようがんが ジュワーッ！' : 'ジュワッ！';
    },
    wake(p) { fx.emit(p.clone().setY(0.2), 5, ['#ffd34d', '#ff6a1f'], { speed: 2.5, up: 2, life: 0.5 }); },
  };
}
