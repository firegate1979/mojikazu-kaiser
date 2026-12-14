import * as THREE from 'three';
import { PI, V, hdr, clamp, lerp, prep, part, merged, inst, setInst, HEAD, OUT, VW } from './core.js';
import { std, basic, add, inArena, ring } from './shared.js';

export function sky(c) {
  const { root, U, rnd, fx, puffs } = c;
  // cloud sea far below (one quad, fbm in the shader)
  const sea = add(root, new THREE.PlaneGeometry(2400, 2400), new THREE.ShaderMaterial({
    uniforms: { ...U },
    fog: false,
    vertexShader: VW,
    fragmentShader: HEAD + `varying vec3 vW; void main(){
      vec2 p=vW.xz*.011+vec2(uTime*.012,0.);
      float n=fbm(p)*.62+fbm(p*3.1+7.)*.38; float cl=smoothstep(.32,.78,n);
      float lit=fbm(p+uSunDir.xz*.03)*.62+fbm((p+uSunDir.xz*.03)*3.1+7.)*.38;
      vec3 c=mix(vec3(.30,.45,.78),vec3(.98,.99,1.02),cl); c+=uSunCol*.06*clamp((n-lit)*8.,0.,1.);
      float d=length(vW.xz-cameraPosition.xz); c=mix(c,skyCol(normalize(vec3(vW.x-cameraPosition.x,-.02,vW.z-cameraPosition.z))),smoothstep(180.,900.,d));
      gl_FragColor=vec4(c,1.);` + OUT + `}`,
  }), [0, -16, 0], [-PI / 2, 0, 0]);
  sea.renderOrder = -5;
  // puffy cumulus clusters (instanced spheres) drifting past the fighters
  const puffMat = std({ color: '#ffffff', roughness: 0.95, emissive: '#b6d3ff', emissiveIntensity: 0.32 });
  const clusters = [], items = [];
  for (let i = 0; i < 34; i++) {
    let x, y, z;
    do {
      [x, z] = ring(rnd, 26, 200, 6);
      y = lerp(-12, 24, rnd());
    } while (inArena(x, z, 10) && y > -6);
    // Reserve the entire train and camera corridor as clouds drift sideways.
    if (Math.abs(z) < 45 && y > -6 && y < 19) y = -13;
    const w = 6 + rnd() * 10, n = 6 + ((rnd() * 4) | 0), base = items.length;
    for (let j = 0; j < n; j++) {
      const s = (j === 0 ? 1.4 : 0.7 + rnd() * 0.7) * w * 0.42;
      items.push({ o: V((rnd() - 0.5) * w * 1.6, (rnd() - 0.2) * w * 0.35, (rnd() - 0.5) * w * 0.8), s: [s, s * 0.72, s] });
    }
    clusters.push({ x, y, z, base, n, speed: 2 + rnd() * 2.5 });
  }
  const cloud = inst(new THREE.IcosahedronGeometry(1, c.compact ? 0 : 2), puffMat, items.map((it) => ({ p: [0, -999, 0], s: it.s })), root);
  cloud.frustumCulled = false;
  // stratosphere rings + floating sky islands with bridges
  add(root, merged([prep(new THREE.TorusGeometry(330, 2.2, 6, 220), '#fff'), prep(new THREE.TorusGeometry(346, 0.8, 6, 220), '#fff')]),
    basic({ color: hdr('#e6fbff', 1.5), transparent: true, opacity: 0.55, fog: false }), [0, -60, -120], [PI / 2 - 0.16, 0.12, 0]);
  const isl = [];
  const spots = [[-70, 6, -95], [85, 14, -130], [-120, -4, -170], [40, 26, -210], [150, 0, -40]];
  spots.forEach(([x, y, z], i) => {
    const r = 9 + (i % 3) * 3;
    isl.push(part(new THREE.ConeGeometry(r, r * 1.6, 7), (X, Y) => (Y < -r * 0.3 ? '#6b5a4c' : '#8a7562'), [x, y - r * 0.8, z], [PI, 0, 0]));
    isl.push(part(new THREE.CylinderGeometry(r, r * 0.95, 1.4, 14), '#5fc96b', [x, y + 0.7, z]));
    isl.push(part(new THREE.BoxGeometry(3, 9, 3), '#f2f6ff', [x + 2, y + 5.5, z - 1]));
    isl.push(part(new THREE.ConeGeometry(2.6, 3, 4), '#ff6a5a', [x + 2, y + 11.5, z - 1], [0, PI / 4, 0]));
    if (i > 0) {
      const [px, py, pz] = spots[i - 1];
      const cv = new THREE.CatmullRomCurve3([V(px, py + 1, pz), V((px + x) / 2, (py + y) / 2 + 9, (pz + z) / 2), V(x, y + 1, z)]);
      isl.push(prep(new THREE.TubeGeometry(cv, 40, 0.5, 5), '#e8eef8'));
    }
  });
  add(root, merged(isl), std({ vertexColors: true, roughness: 0.8, flatShading: true }));
  // wind-pressure rings under both hovering fighters (additive: instance colour fades them)
  const wind = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.05, 6, 40), basic({ color: '#ffffff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), 6);
  wind.frustumCulled = false;
  c.scene.add(wind);
  const wc = new THREE.Color();
  let mote = 0;
  return {
    update(t, dt, info) {
      clusters.forEach((cl) => {
        let x = cl.x + t * cl.speed;
        x = ((x + 240) % 480 + 480) % 480 - 240;
        for (let j = 0; j < cl.n; j++) {
          const it = items[cl.base + j];
          setInst(cloud, cl.base + j, V(x + it.o.x, cl.y + it.o.y, cl.z + it.o.z), [0, 0, 0], it.s);
        }
      });
      cloud.instanceMatrix.needsUpdate = true;
      [info.kaiser, info.kaiju].forEach((p, a) => {
        for (let k = 0; k < 3; k++) {
          const ph = (t * 1.3 + k / 3) % 1;
          setInst(wind, a * 3 + k, V(p.x, p.y - 0.2 - ph * 2.6, p.z), [PI / 2, 0, 0], 0.8 + ph * (a ? 3 : 2.2));
          wind.setColorAt(a * 3 + k, wc.set('#bff4ff').multiplyScalar(1.4 * (1 - ph) * Math.min(1, ph * 5)));
        }
      });
      wind.instanceMatrix.needsUpdate = true;
      if (wind.instanceColor) wind.instanceColor.needsUpdate = true;
      // streaming cloud motes rushing past = sense of flight
      if (c.lite || c.reduced) return;
      mote += dt;
      while (mote > 0.06) {
        mote -= 0.06;
        puffs.emit(V(-34, info.kaiser.y + (rnd() - 0.7) * 12, lerp(-26, 14, rnd())), 1, ['#ffffff', '#eef6ff'], { dir: V(1, 0, 0), spread: 0.05, speed: 28, life: 2.6, size: 1.1, grow: 0.3, alpha: 0.32, jitter: 2 });
      }
    },
    impact(p, power, kind) {
      fx.ring(p, '#ffffff', { r1: 4 + 3 * power, dur: 0.55, thick: 0.1 });
      fx.ring(p, '#bfe8ff', { rot: [0, 0, 0], r1: 3 + 2 * power, dur: 0.5 });
      puffs.emit(p, (22 * power) | 0, ['#ffffff', '#f2f8ff', '#dce9ff'], { ring: true, speed: 7 * power, size: 2 + power, life: 1.4, grow: 1.4 });
      fx.emit(p, 30, ['#ffffff', '#bff4ff'], { speed: 9, life: 0.45 });
      return kind === 'fall' ? 'ボフーーン！ くもの しょうげきリング！' : 'ボフッ！';
    },
    wake(p) {
      puffs.emit(p, 2, ['#ffffff', '#e6f2ff'], { speed: 1.5, size: 1.2, life: 0.9, alpha: 0.7 });
    },
  };
}
