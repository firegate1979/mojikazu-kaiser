import * as THREE from 'three';
import { PI, TAU, V, col, hdr, clamp, prep, part, merged, inst, setInst, canvasTex, HEAD, OUT } from './core.js';
import { std, basic, glow, add, inArena, ring } from './shared.js';

export function galaxy(c) {
  const { root, U, rnd, fx, puffs, shards } = c;
  // the earth far below + atmosphere glow
  const ER = 520, EC = V(0, -545, -300);
  add(root, new THREE.SphereGeometry(ER, 96, 64), new THREE.ShaderMaterial({
    uniforms: { ...U }, fog: false,
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vW; void main(){ vP=normalize(position); vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: HEAD + `varying vec3 vP; varying vec3 vN; varying vec3 vW; void main(){ vec3 p=vP;
      float n=noise3(p*2.2)*.55+noise3(p*5.)*.3+noise3(p*11.)*.15; float land=smoothstep(.5,.54,n);
      vec3 sea=mix(vec3(.01,.06,.28),vec3(.02,.22,.55),noise3(p*8.)); vec3 gr=mix(vec3(.08,.32,.07),vec3(.5,.42,.22),smoothstep(.58,.72,n));
      vec3 alb=mix(sea,gr,land); alb=mix(alb,vec3(.92),smoothstep(.78,.88,abs(p.y)));
      float cl=smoothstep(.52,.78,noise3(p*4.+vec3(uTime*.01,0.,0.))*.6+noise3(p*9.)*.4); alb=mix(alb,vec3(1.),cl*.8);
      float l=dot(vN,uSunDir); float day=smoothstep(-.1,.25,l); vec3 c=alb*max(l,0.)*1.7;
      c+=(1.-day)*land*(1.-cl)*vec3(1.,.72,.3)*step(.64,noise3(p*60.))*1.6;
      vec3 Vd=normalize(cameraPosition-vW); float rim=pow(1.-max(dot(vN,Vd),0.),3.); c+=vec3(.25,.55,1.)*rim*(.25+day*1.3);
      c+=(1.-land)*pow(max(dot(reflect(-uSunDir,vN),Vd),0.),60.)*day*1.2; gl_FragColor=vec4(c,1.);` + OUT + `}`,
  }), [EC.x, EC.y, EC.z]);
  add(root, new THREE.SphereGeometry(ER * 1.045, 64, 40), new THREE.ShaderMaterial({
    uniforms: { ...U }, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: HEAD + `varying vec3 vN; varying vec3 vW; void main(){ vec3 Vd=normalize(cameraPosition-vW); float f=pow(clamp(1.-abs(dot(vN,Vd))*1.1,0.,1.),2.5);
      float day=.35+.65*smoothstep(-.3,.4,dot(-vN,uSunDir)); gl_FragColor=vec4(vec3(.3,.6,1.4)*f*day*1.4,1.);` + OUT + `}`,
  }), [EC.x, EC.y, EC.z]);
  // ringed planet
  const pg = prep(new THREE.SphereGeometry(40, 40, 24), (x, y) => (Math.sin(y * 0.35) > 0.2 ? '#e6c08a' : Math.sin(y * 0.9) > 0 ? '#c99a62' : '#f0dcb0'));
  add(root, pg, std({ vertexColors: true, roughness: 0.8 }), [-300, 150, -700], [0.3, 0, 0.25]);
  add(root, new THREE.RingGeometry(56, 92, 96), basic({ color: '#d9c39a', transparent: true, opacity: 0.55, side: THREE.DoubleSide }), [-300, 150, -700], [PI / 2 - 0.35, 0, 0.25]);
  // asteroid belt (rotated as a whole — no per-frame matrices)
  const ast = [];
  for (let i = 0; i < 100; i++) { const a = rnd() * TAU, r = 80 + rnd() * 120; const x = Math.cos(a) * r, z = Math.sin(a) * r; if (inArena(x, z, 20)) continue; const s = 0.8 + rnd() * 4; ast.push({ p: [x, -20 + rnd() * 50, z], r: [rnd() * 3, rnd() * 3, rnd() * 3], s: [s, s * 0.7, s * 0.9] }); }
  const belt = inst(new THREE.DodecahedronGeometry(1, 0), std({ color: '#6d6470', roughness: 0.9, flatShading: true }), ast, root);
  // orbital station runway (hex panels + laser lanes)
  const blue = c.dark ? '#bd50ff' : '#7af7ff', pink = c.dark ? '#ff123f' : '#ff4fd8';
  const deckTex = canvasTex(256, 512, (x, w, h) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    x.strokeStyle = c.dark ? '#911348' : '#2b5cff'; x.lineWidth = 2;
    for (let yy = 0; yy < h; yy += 32) for (let xx = 0; xx < w; xx += 32) x.strokeRect(xx + 2, yy + 2, 28, 28);
    x.fillStyle = pink; x.fillRect(w / 2 - 34, 0, 4, h); x.fillRect(w / 2 + 30, 0, 4, h);
    x.fillStyle = blue; for (let yy = 8; yy < h; yy += 40) x.fillRect(w / 2 - 3, yy, 6, 20);
  }, [1, 2]);
  const deck = add(root, new THREE.BoxGeometry(22, 0.8, 46), std({ color: c.dark ? '#08030e' : '#2a3350', metalness: 0.75, roughness: 0.35, emissive: '#ffffff', emissiveMap: deckTex, emissiveIntensity: 1.5 }), [0, -0.4, -2.5]);
  deck.receiveShadow = true;
  if (c.lite) return { update(t) { belt.rotation.y = t * 0.01; } };
  const tr = [];
  for (const sx of [-1, 1]) {
    tr.push(part(new THREE.BoxGeometry(1, 1, 46), '#fff', [sx * 11.5, -0.6, -2.5]), part(new THREE.BoxGeometry(30, 0.6, 0.6), '#fff', [sx * 26, -0.8, -12]), part(new THREE.BoxGeometry(30, 0.6, 0.6), '#fff', [sx * 26, -0.8, 6]));
    for (let z = -24; z <= 20; z += 6) tr.push(part(new THREE.BoxGeometry(0.4, 3, 0.4), '#fff', [sx * 11.5, -2.4, z]));
  }
  tr.push(part(new THREE.BoxGeometry(1.2, 1.2, 46), '#fff', [0, -3.6, -2.5]), part(new THREE.CylinderGeometry(2.2, 2.2, 12, 12), '#fff', [0, -9, -2.5]));
  add(root, merged(tr), std({ color: '#8b96b0', metalness: 0.8, roughness: 0.35 }));
  const pnl = canvasTex(64, 64, (x, w) => { x.fillStyle = '#0a1f5a'; x.fillRect(0, 0, w, w); x.strokeStyle = '#6aa8ff'; x.lineWidth = 2; for (let i = 0; i <= w; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, w); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); } }, [4, 2]);
  const panels = [];
  for (const sx of [-1, 1]) for (const z of [-12, 6]) for (let k = 0; k < 2; k++) panels.push({ p: [sx * (20 + k * 15), -0.8, z], s: [14, 0.2, 7] });
  inst(new THREE.BoxGeometry(1, 1, 1), std({ color: '#1a3a8a', map: pnl, metalness: 0.7, roughness: 0.3, emissive: '#0a2a7a', emissiveIntensity: 0.5 }), panels, root);
  const lights = [];
  for (const sx of [-1, 1]) for (let z = -24; z <= 18; z += 2.4) lights.push({ p: [sx * 10.6, 0.08, z], s: [0.45, 0.16, 0.45], c: '#ffffff' });
  const guide = inst(new THREE.BoxGeometry(1, 1, 1), basic({ color: hdr('#ffffff', 2.4) }), lights, root);
  add(root, new THREE.TorusGeometry(15, 0.9, 10, 64), std({ color: '#9aa6c0', metalness: 0.8, roughness: 0.3 }), [0, 9, -30]);
  add(root, new THREE.TorusGeometry(14, 0.18, 6, 64), basic({ color: hdr('#b98bff', 3) }), [0, 9, -29.4]);
  const zg = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.06, 6, 48), basic({ color: '#ffffff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), 4);
  zg.frustumCulled = false;
  c.scene.add(zg);
  const lc = new THREE.Color(), cc = [col(blue), col(pink)];
  return {
    update(t, dt, info) {
      belt.rotation.y = t * 0.01;
      lights.forEach((l, i) => guide.setColorAt(i, lc.copy(cc[i < lights.length / 2 ? 0 : 1]).multiplyScalar(0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(t * 6 - (i % (lights.length / 2)) * 0.5), 4))));
      if (guide.instanceColor) guide.instanceColor.needsUpdate = true;
      [info.kaiser, info.kaiju].forEach((p, a) => {
        for (let k = 0; k < 2; k++) {
          setInst(zg, a * 2 + k, V(p.x, 0.12 + k * 0.25 + Math.sin(t * 2 + k) * 0.05, p.z), [PI / 2, 0, t * (k ? -1 : 1.4)], (a ? 2.8 : 1.7) + k * 0.4 + Math.sin(t * 3 + k) * 0.1);
          zg.setColorAt(a * 2 + k, lc.set(k ? pink : blue).multiplyScalar(1.6));
        }
      });
      zg.instanceMatrix.needsUpdate = true;
      if (zg.instanceColor) zg.instanceColor.needsUpdate = true;
    },
    impact(p, power, kind) {
      fx.emit(p, (70 * power) | 0, ['#ffffff', '#b98bff', blue, '#ffd36b'], { speed: 4 * power, life: 1.6, size: 0.3 });
      fx.ring(p, '#b98bff', { rot: [PI / 2 - 0.4, 0, 0], r1: 3 + 3 * power, dur: 0.8 });
      fx.ring(p, blue, { rot: [PI / 2 + 0.4, 0.5, 0], r1: 2.5 + 2.5 * power, dur: 0.9 });
      shards.emit(p.clone().setY(0.5), (8 * power) | 0, { speed: 2.5, up: 1.5, grav: 0, life: 2.2, size: 1 });
      puffs.emit(p, (8 * power) | 0, ['#6a4ab0', '#3a3a80'], { speed: 2, size: 1.6, life: 1.6, alpha: 0.5 });
      return kind === 'fall' ? 'ギュイーーン！ むじゅうりょくで ふわ〜っ！' : 'フワーン！';
    },
    wake(p) { fx.emit(p, 3, [blue, pink, '#ffffff'], { speed: 1, life: 0.6 }); },
  };
}
