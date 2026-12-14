import * as THREE from 'three';
import { PI, V, hdr, prep, part, merged, inst, setInst, canvasTex, OUT } from './core.js';
import { std, basic, glow, add, inArena, ring } from './shared.js';

export function city(c) {
  const { root, rnd, fx, puffs } = c;
  const grid = canvasTex(128, 128, (x, w) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, w);
    x.strokeStyle = '#2bbcff'; x.lineWidth = 3; x.strokeRect(0, 0, w, w);
    x.fillStyle = '#7ff3ff'; x.fillRect(0, 0, 6, 6);
  }, [90, 90]);
  const ground = add(root, new THREE.PlaneGeometry(360, 360), std({ color: '#060b1c', metalness: 0.65, roughness: 0.3, emissive: '#ffffff', emissiveMap: grid, emissiveIntensity: 0.8, envMapIntensity: 0.6 }), [0, 0, -40], [-PI / 2, 0, 0]);
  ground.receiveShadow = true;
  const laneTex = canvasTex(64, 256, (x, w, h) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#ffd34d'; x.fillRect(29, 20, 6, 110);
    x.fillStyle = '#39e2ff'; x.fillRect(0, 0, 5, h); x.fillRect(w - 5, 0, 5, h);
  }, [1, 40]);
  const lane = add(root, new THREE.PlaneGeometry(7, 300), std({ color: '#050a18', emissive: '#fff', emissiveMap: laneTex, emissiveIntensity: 1.8, metalness: 0.5, roughness: 0.4 }), [12, 0.015, -40], [-PI / 2, 0, 0]);
  lane.receiveShadow = true;
  const winTex = canvasTex(64, 128, (x, w, h) => {
    x.fillStyle = '#05070f'; x.fillRect(0, 0, w, h);
    for (let yy = 4; yy < h; yy += 9) for (let xx = 4; xx < w; xx += 10) if (rnd() < 0.45) { x.fillStyle = rnd() < 0.7 ? '#58dcff' : '#ffd36b'; x.fillRect(xx, yy, 5, 4); }
  });
  const bl = [], signs = [];
  for (let i = 0; i < 150; i++) {
    let x, z;
    do { x = (rnd() * 2 - 1) * 130; z = -rnd() * 190 + 30; } while (inArena(x, z, 6));
    const w = 3 + rnd() * 7, h = 6 + Math.pow(rnd(), 1.5) * (z < -60 ? 70 : 40);
    bl.push({ p: [x, h / 2, z], s: [w, h, w * (0.8 + rnd() * 0.5)] });
    if (rnd() < 0.3) signs.push({ p: [x, h * (0.55 + rnd() * 0.35), z + w * 0.45 + 0.08], s: [w * 0.8, 1.6, 1], c: ['#ff4fd8', '#39e2ff', '#ffd34d', '#7dff6a'][(rnd() * 4) | 0] });
  }
  inst(new THREE.BoxGeometry(1, 1, 1), std({ color: '#0b1228', metalness: 0.6, roughness: 0.45, emissive: '#fff', emissiveMap: winTex, emissiveIntensity: 1.25 }), bl, root);
  inst(new THREE.PlaneGeometry(1, 1), basic({ color: hdr('#ffffff', 2.4) }), signs, root);
  // elevated shinkansen viaduct with a light-train streaking along it
  if (c.lite) return { update(t, dt) { laneTex.offset.y -= dt * 0.25; } };
  const vd = [part(new THREE.BoxGeometry(460, 1.4, 6), '#2a3248', [0, 8, -34])];
  for (let x = -220; x <= 220; x += 18) vd.push(part(new THREE.BoxGeometry(1.6, 8, 2.4), '#262d40', [x, 4, -34]));
  add(root, merged(vd), std({ vertexColors: true, roughness: 0.6, metalness: 0.4 }));
  add(root, merged([prep(new THREE.BoxGeometry(460, 0.12, 0.18), '#fff').translate(0, 8.75, -36.6), prep(new THREE.BoxGeometry(460, 0.12, 0.18), '#fff').translate(0, 8.75, -31.4)]), basic({ color: hdr('#39e2ff', 2.6) }));
  const train = add(root, merged([prep(new THREE.CapsuleGeometry(0.9, 16, 4, 12).rotateZ(PI / 2), '#fff'), prep(new THREE.BoxGeometry(60, 0.5, 0.9).translate(-38, 0, 0), '#fff')]), glow('#bff8ff', 2.2, 0.9), [0, 9.7, -34]);
  // tokyo-tower style landmark
  const tw = [];
  for (let i = 0; i < 10; i++) tw.push(part(new THREE.CylinderGeometry(6 - i * 0.55, 6.6 - i * 0.55, 7, 4, 1, true), i % 2 ? '#ffffff' : '#ff3b2f', [-80, 3.5 + i * 7, -130], [0, PI / 4, 0]));
  tw.push(part(new THREE.BoxGeometry(9, 1.2, 9), '#ff3b2f', [-80, 26, -130], [0, PI / 4, 0]));
  add(root, merged(tw), std({ vertexColors: true, roughness: 0.6, emissive: '#ff2a1a', emissiveIntensity: 0.35, side: THREE.DoubleSide }));
  add(root, new THREE.SphereGeometry(0.8, 10, 8), basic({ color: hdr('#ff4040', 6) }), [-80, 75, -130]);
  // sweeping searchlights (one instanced draw)
  const coneGeo = new THREE.ConeGeometry(5, 140, 20, 1, true).translate(0, -70, 0).rotateX(PI);
  const search = new THREE.InstancedMesh(coneGeo, new THREE.ShaderMaterial({
    uniforms: { uColor: { value: hdr('#bfe8ff', 1) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY=position.y/140.; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix*instanceMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uColor; varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),2.); gl_FragColor=vec4(uColor*f*(1.-vY)*.28,1.);` + OUT + `}`,
  }), 5);
  search.frustumCulled = false;
  root.add(search);
  const sl = [[-60, -90], [-20, -140], [30, -120], [70, -80], [110, -150]];
  return {
    update(t, dt) {
      laneTex.offset.y -= dt * 0.25;
      train.position.x = -260 + ((t * 70) % 520);
      sl.forEach(([x, z], i) => setInst(search, i, V(x, 0, z), [0.32 * Math.sin(t * 0.5 + i * 2), 0, 0.42 * Math.sin(t * 0.37 + i)], 1));
      search.instanceMatrix.needsUpdate = true;
    },
    impact(p, power, kind) {
      fx.emit(p, (70 * power) | 0, ['#ffd34d', '#ff8b20', '#ffffff'], { speed: 8 * power, up: 2, grav: 8, life: 0.6 });
      puffs.emit(p, (16 * power) | 0, ['#7c84a0', '#5d6378', '#9aa2bc'], { ring: true, speed: 5 * power, size: 1.6 + power * 0.5, life: 1.3 });
      fx.ring(p.clone().setY(0.1), '#ffbb38', { r1: 3 + 3 * power, dur: 0.45 });
      return kind === 'fall' ? 'ドッシーーン！ ビルがいが ゆれた！' : 'ズシン！';
    },
    wake(p) { fx.emit(p.clone().setY(0.1), 3, ['#39e2ff', '#ffffff'], { speed: 2, life: 0.3 }); },
  };
}
