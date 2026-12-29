import * as THREE from 'three';
import { PI, V, col, hdr, clamp, prep, part, merged, inst, HEAD, OUT } from './core.js';
import { std, basic, glow, add, ring } from './shared.js';

export function ocean(c) {
  const { root, U, rnd, fx, puffs, columns } = c;
  const rip = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0));
  const feet = [V(0, 0, 4), V(0, 0, -9)];
  const WU = { ...U, uLevel: { value: 0.45 }, uAmp: { value: c.reduced ? .3 : 1 }, uDeep: { value: col('#0a3a8c') }, uShallow: { value: col('#0fb8a6') }, uRip: { value: rip }, uFeet: { value: feet }, uFeetOn: { value: 1 } };
  const water = add(root, new THREE.PlaneGeometry(900, 900, c.compact ? 96 : 220, c.compact ? 96 : 220).rotateX(-PI / 2), new THREE.ShaderMaterial({
    uniforms: WU,
    fog: false,
    vertexShader: `uniform float uTime,uLevel,uAmp; varying vec3 vW; varying vec3 vN;
      const vec2 D0=vec2(.958,.287); const vec2 D1=vec2(-.371,.928); const vec2 D2=vec2(.659,-.753); const vec2 D3=vec2(-.981,-.196);
      void main(){ vec4 w=modelMatrix*vec4(position,1.); vec2 p=w.xz; float h=0.; vec2 g=vec2(0.);
        vec2 D[4]=vec2[4](D0,D1,D2,D3); float L[4]=float[4](23.,13.,8.,5.3); float A[4]=float[4](.30,.17,.09,.05);
        for(int i=0;i<4;i++){ float k=6.2832/L[i]; float ph=k*dot(D[i],p)+uTime*sqrt(9.8*k); h+=A[i]*uAmp*sin(ph); g+=A[i]*uAmp*k*cos(ph)*D[i]; }
        w.y=uLevel+h; vW=w.xyz; vN=normalize(vec3(-g.x,1.,-g.y)); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: HEAD + `uniform float uLevel,uFeetOn; uniform vec3 uDeep,uShallow; uniform vec4 uRip[6]; uniform vec3 uFeet[2]; varying vec3 vW; varying vec3 vN;
      void main(){ vec2 p=vW.xz; vec3 n=vN; float foam=0.;
        n.xz+=.07*vec2(sin(p.x*1.7+uTime*2.1+sin(p.y*.9)),cos(p.y*2.3-uTime*1.7+sin(p.x*1.1)))+.04*vec2(sin(dot(p,vec2(3.1,1.3))+uTime*3.),cos(dot(p,vec2(-1.7,2.9))+uTime*2.6));
        for(int i=0;i<6;i++){ vec4 r=uRip[i]; float age=uTime-r.z; if(age<0.||age>4.) continue; float d=distance(p,r.xy); float R=age*7.;
          float ring=exp(-pow((d-R)*.9,2.))*r.w*exp(-age*1.1); n.xz+=normalize(p-r.xy+.001)*ring*cos((d-R)*5.)*.9; foam+=ring*.9*smoothstep(R+2.,R-1.,d)*(1.-smoothstep(0.,1.,age-1.)); }
        for(int i=0;i<2;i++){ float d=distance(p,uFeet[i].xz); float on=uFeetOn*step(uFeet[i].y,uLevel+.3);
          foam+=on*smoothstep(2.2,1.,d)*(.55+.45*noise(p*3.+uTime*2.)); float rr=(1.-smoothstep(0.,9.,d))*pow(.5+.5*sin(d*4.-uTime*5.),10.);
          n.xz+=on*rr*.25*normalize(p-uFeet[i].xz+.001); foam+=on*rr*.25*(1.-smoothstep(2.,8.,d)); }
        n=normalize(n); vec3 Vd=normalize(cameraPosition-vW); float fres=.02+.98*pow(1.-max(dot(n,Vd),0.),5.);
        vec3 R=reflect(-Vd,n); R.y=abs(R.y); vec3 refl=skyCol(R);
        float dist=length(vW.xz-cameraPosition.xz);
        vec3 body=mix(uShallow,uDeep,smoothstep(8.,110.,dist))*(.55+.45*max(dot(n,uSunDir),0.)); body+=uShallow*.35*pow(clamp(vW.y-uLevel+.25,0.,.6),2.);
        vec3 c=mix(body,refl,clamp(fres*.9,0.,1.));
        c+=uSunCol*pow(max(dot(R,uSunDir),0.),300.)*3.5;
        c+=vec3(2.6)*step(.995,hash(floor(p*3.)+floor(uTime*7.)))*pow(max(dot(R,uSunDir),0.),14.)*smoothstep(13.,25.,dist);
        foam+=smoothstep(.32,.5,vW.y-uLevel)*.35*noise(p*1.5+uTime);
        c=mix(c,vec3(1.,1.,1.02),clamp(foam,0.,1.));
        c=mix(c,skyCol(normalize(vec3(vW.x-cameraPosition.x,.003,vW.z-cameraPosition.z))),smoothstep(140.,420.,dist));
        gl_FragColor=vec4(c,1.);` + OUT + `}`,
  }));
  water.frustumCulled = false;
  // bay bridge (towers + deck + main cables = 1 draw) and hangers (1 draw)
  const br = [], hang = [];
  for (const tx of [-70, 70]) {
    for (const lz of [-5, 5]) br.push(part(new THREE.BoxGeometry(3, 50, 3), '#f4f6fa', [tx, 25, -170 + lz]));
    for (const y of [20, 34, 47]) br.push(part(new THREE.BoxGeometry(3, 2.4, 12), '#f4f6fa', [tx, y, -170]));
  }
  br.push(part(new THREE.BoxGeometry(340, 2.2, 11), '#c9ced8', [0, 15, -170]));
  for (const cz of [-4.5, 4.5]) {
    const pts = [];
    for (let i = 0; i <= 60; i++) {
      const x = -170 + (340 * i) / 60;
      const y = Math.abs(x) <= 70 ? 18 + (47 - 18) * (x / 70) ** 2 : 47 - (47 - 16) * ((Math.abs(x) - 70) / 100);
      pts.push(V(x, y, -170 + cz));
      if (i % 2 === 0) hang.push(x, y, -170 + cz, x, 16, -170 + cz);
    }
    br.push(prep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.45, 5), '#ffffff'));
  }
  add(root, merged(br), std({ vertexColors: true, roughness: 0.55, metalness: 0.2 }));
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.Float32BufferAttribute(hang, 3));
  root.add(new THREE.LineSegments(hg, new THREE.LineBasicMaterial({ color: '#e8eef6' })));
  // lighthouse on a rocky islet (+ rotating lamp beam) and a drifting tanker
  if (c.lite) return {
    update(t, dt, info) { feet[0].copy(info.kaiser); feet[1].copy(info.kaiju); }
  };
  const lh = [part(new THREE.DodecahedronGeometry(7, 0), '#5b5148', [-40, -1.5, -48], [0.3, 0.5, 0], [1.4, 0.6, 1.1]), part(new THREE.DodecahedronGeometry(4, 0), '#6a5e53', [-33, -0.5, -44], [0.2, 0, 0.4])];
  for (let i = 0; i < 6; i++) lh.push(part(new THREE.CylinderGeometry(1.45 - i * 0.07, 1.5 - i * 0.07, 2.4, 14), i % 2 ? '#ffffff' : '#e8323c', [-40, 2.6 + i * 2.4, -48]));
  lh.push(part(new THREE.CylinderGeometry(1.5, 1.5, 0.4, 14), '#22262e', [-40, 17.2, -48]), part(new THREE.ConeGeometry(1.4, 1.6, 14), '#e8323c', [-40, 19.6, -48]));
  add(root, merged(lh), std({ vertexColors: true, roughness: 0.7, flatShading: true }));
  add(root, new THREE.SphereGeometry(0.9, 12, 8), basic({ color: hdr('#fff3b0', 5) }), [-40, 18.3, -48]);
  const beam = add(root, new THREE.ConeGeometry(3.2, 40, 16, 1, true).translate(0, -20, 0).rotateZ(PI / 2), glow('#fff6c8', 0.35, 0.5), [-40, 18.3, -48]);
  const ship = [part(new THREE.BoxGeometry(40, 3, 8), '#b0262c', [0, 0, 0]), part(new THREE.BoxGeometry(40, 2.4, 8.2), '#1d2733', [0, 2.6, 0]),
    part(new THREE.CylinderGeometry(4, 4, 5.4, 3), '#1d2733', [21.8, 1.3, 0], [0, 0, 0], [0.6, 1, 1]), part(new THREE.BoxGeometry(7, 6, 7), '#f2f2f2', [-14, 6.8, 0]),
    part(new THREE.BoxGeometry(2, 4, 2), '#ff7a2f', [-17, 11.5, 0])];
  for (let i = 0; i < 4; i++) ship.push(part(new THREE.CylinderGeometry(2.2, 2.2, 1.4, 12), '#e9edf2', [-4 + i * 6, 4.3, 0]));
  const tanker = add(root, merged(ship), std({ vertexColors: true, roughness: 0.6, flatShading: true }), [80, 0.3, -100], [0, 0.35, 0]);
  // horizon skyline of the bay city
  const sky = [];
  for (let i = 0; i < 46; i++) { const x = -330 + i * 15 + rnd() * 6, h = 8 + rnd() * 34; sky.push({ p: [x, h / 2 - 1, -330 - rnd() * 30], s: [7 + rnd() * 6, h, 8] }); }
  inst(new THREE.BoxGeometry(1, 1, 1), std({ color: '#8fa7c4', roughness: 0.8 }), sky, root);
  let ri = 0;
  const ripple = (p, amp) => { rip[ri].set(p.x, p.z, U.uTime.value, amp); ri = (ri + 1) % rip.length; };
  return {
    update(t, dt, info) {
      feet[0].copy(info.kaiser);
      feet[1].copy(info.kaiju);
      beam.rotation.y = t * 1.2;
      tanker.position.x = 80 - ((t * 1.5) % 260);
      tanker.position.y = 0.3 + Math.sin(t * 0.9) * 0.25;
      tanker.rotation.z = Math.sin(t * 0.7) * 0.02;
    },
    impact(p, power, kind) {
      const lv = WU.uLevel.value;
      const q = V(p.x, lv, p.z);
      columns.fire(q, { h: 3 + power * 3.4, r: 0.7 + power * 0.7, color: '#eefeff' });
      if (power > 1.2) columns.fire(q.clone().add(V(1.5, 0, -1)), { h: 2 + power * 2.5, r: 1.6 + power * 0.6, color: '#d8fbff', dur: 1.4 });
      fx.emit(q, (80 * power) | 0, ['#ffffff', '#d5ffff', '#7fe8ff'], { speed: 4.5 * power, up: 7 + power * 2.5, grav: 15, life: 1.25, size: 0.42, ring: true });
      puffs.emit(q, (20 * power) | 0, ['#ffffff', '#e8fdff'], { ring: true, speed: 5 * power, up: 1.5, size: 1.4 + power * 0.6, life: 1.5 });
      fx.ring(q.clone().setY(lv + 0.05), '#ffffff', { r1: 4 + 3 * power, dur: 0.8, k: 1.3 });
      ripple(q, 0.8 + power * 0.6);
      return kind === 'fall' ? 'ザッパーーン！！ 大きな 水しぶき！' : 'ザッパーン！';
    },
    wake(p) {
      const lv = WU.uLevel.value;

      const q = V(p.x, lv + 0.1, p.z);
      fx.emit(q, 6, ['#ffffff', '#bff8ff'], { speed: 3, up: 4, grav: 12, life: 0.7, size: 0.3 });
      puffs.emit(q, 2, ['#ffffff', '#eafcff'], { speed: 1.2, size: 1, life: 0.9, alpha: 0.8 });
      if (rnd() < 0.15) ripple(q, 0.5);
    },
  };
}
