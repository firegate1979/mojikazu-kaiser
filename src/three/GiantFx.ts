import * as THREE from 'three';
import { PI, TAU, V, ease, ext, grp, hdr, lathe, lerp, mesh, seg } from './geometry';
import { starShape } from './Giant3D';

const OUT = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;

/** Light that keeps its colour in front of a bright daytime sky. */
const paint = (color: string, k = 1.1, opacity = 1) => new THREE.MeshBasicMaterial({ color: hdr(color, k), transparent: true, opacity,
  depthWrite: false, side: THREE.DoubleSide, fog: false });

/** Crimson red starburst tunnel for the classic "gungun" transformation rise. */
export function starTunnel(scene: THREE.Object3D) {
  const root = grp(scene);
  root.name = 'star-tunnel';
  const uniforms = { uTime: { value: 0 }, uGlow: { value: 0 } };
  const geometry = new THREE.CylinderGeometry(9, 9, 150, 48, 1, true);
  geometry.rotateX(PI / 2);
  const wall = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, fog: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime,uGlow;
      float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      void main(){
        float depth=vUv.y, turn=vUv.x+depth*.35-uTime*.08;
        float swirl=.5+.5*sin(turn*6.28318*6.);
        vec3 c=mix(vec3(.52,.03,.05),vec3(.96,.12,.11),swirl);
        c=mix(c,vec3(1.,.28,.14),pow(.5+.5*sin(turn*6.28318*3.+1.6),2.)*.55);
        for(int i=0;i<3;i++){
          float n=68.+float(i)*36.; float lane=floor(vUv.x*n); float r=hash(vec2(lane,float(i)*7.));
          float y=fract(depth*(1.1+r)+uTime*(1.4+r*1.6)*(i==0?1.:1.4)+r*9.);
          float across=abs(fract(vUv.x*n)-.5);
          float streak=smoothstep(.0,.05,y)*(1.-smoothstep(.05,.38,y))*(1.-smoothstep(.09,.5,across))*step(.55,r);
          c+=streak*(r>.78?vec3(2.1,1.9,1.2):vec3(1.6,1.15,.55));
        }
        float far=smoothstep(.52,1.,1.-depth);
        c=mix(c,vec3(2.0,1.45,.85),far*far*(.46+uGlow*.17));
        gl_FragColor=vec4(c,1.);${OUT}}`,
  }));
  wall.frustumCulled = false;
  wall.renderOrder = -5;
  root.add(wall);
  // Soft sunburst behind the rising giant (no hard disc edge).
  const gate = mesh(new THREE.RingGeometry(2.8, 7.6, 48),
    paint('#ffdf8a', 1.1, .18), root, [0, 0, -70], [0, 0, 0], null, false);
  const inner = mesh(new THREE.CircleGeometry(3.4, 48), paint('#fff9e6', 1.9, .35), gate, [0, 0, .2], [0, 0, 0], null, false);
  inner.scale.setScalar(.85);
  // Radiant white-gold speed-line burst melting into the crimson swirl.
  const halo = new THREE.Mesh(new THREE.CircleGeometry(18, 48), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, fog: false,
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xy/18.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vP; uniform float uTime;
      void main(){ float r=length(vP), a=atan(vP.y,vP.x);
        float rays=.66+.34*sin(a*18.+uTime*2.5)*sin(a*7.-uTime*3.5);
        float glow=pow(max(0.,1.-r),1.4)*mix(1.,rays,smoothstep(.08,.45,r));
        gl_FragColor=vec4(mix(vec3(1.5,.28,.16),vec3(2.8,2.55,1.95),smoothstep(.2,.72,1.-r)),min(1.,glow*1.9));${OUT}}`,
  }));
  halo.position.z = -72;
  root.add(halo);
  return {
    root,
    update(time: number, u: number) {
      uniforms.uTime.value = time;
      uniforms.uGlow.value = u;
      gate.rotation.z = time * .7;
      gate.scale.setScalar(.65 + u * 1.45);
      halo.scale.setScalar(.85 + u * 1.1);
    },
  };
}

/** The star drawn in the air, then the comet that is punched through it. */
export function cometBeam(scene: THREE.Object3D, reduced: boolean) {
  const sigil = grp(scene);
  const line = mesh(ext(starShape(1.02, .5), .05, .02), paint('#ffbf1f', 1.25), sigil, [0, 0, 0], [0, 0, 0], null, false);
  const heart = mesh(ext(starShape(.6, .5), .06, .02), paint('#fff6cf', 1.5), sigil, [0, 0, .06], [0, 0, 0], null, false);
  const rings = [1.28, 1.46].map((r, i) => mesh(new THREE.TorusGeometry(r, .026, 8, 64), paint(i ? '#12a8ff' : '#ffbf1f', 1.3), sigil, [0, 0, 0], [0, 0, 0], null, false));
  const motes = Array.from({ length: 5 }, () => mesh(ext(starShape(.17, .48), .04, .01), paint('#ffe14a', 1.3), sigil, [0, 0, 0], [0, 0, 0], null, false));

  const beam = grp(scene);
  const uniforms = { uTime: { value: 0 }, uLen: { value: 1 } };
  // Narrow at the crossed forearm, then swelling cleanly into a blazing beam.
  const cone = (radius: number) => lathe([[.12, 0], [.24, .04], [.52, .1], [.76, .18], [.94, .26], [1, 1]].map(([r, y]) => [r * radius, y]), 36);
  const skin = (radius: number, inner: string, outer: string, k: number, alpha: number) => {
    const g = cone(radius);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uIn: { value: hdr(inner, k) }, uOut: { value: hdr(outer, k) }, uAlpha: { value: alpha } },
      transparent: true, depthWrite: false, fog: false,
      vertexShader: 'varying vec2 vUv; varying vec3 vN,vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vN,vV; uniform float uTime,uLen,uAlpha; uniform vec3 uIn,uOut;
        void main(){ float f=abs(dot(normalize(vN),normalize(vV)));
          float flow=.5+.5*sin((vUv.x*4.+vUv.y*uLen*.55-uTime*5.)*6.28318);
          float grain=.5+.5*sin((vUv.x*9.-vUv.y*uLen*.9-uTime*8.)*6.28318);
          float body=smoothstep(.05,.75,f); vec3 c=mix(uOut,uIn,body*(.5+.5*max(flow,grain*.7)));
          float a=uAlpha*smoothstep(.0,.42,f);
          gl_FragColor=vec4(c,a);${OUT}}`,
    }));
    m.frustumCulled = false;
    m.renderOrder = 11 + beam.children.length;
    beam.add(m);
    return m;
  };
  const layers = [skin(.86, '#5cd6ff', '#0077ff', 1.35, .86), skin(.54, '#e6fbff', '#38b6ff', 1.5, .96)];
  const coreMat = paint('#ffffff', 2.1);
  const coreGeo = cone(.28);
  layers.push(mesh(coreGeo, coreMat, beam, [0, 0, 0], [0, 0, 0], null, false) as unknown as typeof layers[0]);
  layers[2].renderOrder = 13;
  const comets = Array.from({ length: reduced ? 4 : 12 }, (_, i) =>
    mesh(ext(starShape(.24, .5), .05, .02), paint(i % 2 ? '#e6fbff' : '#fff7cf', 1.35), beam, [0, 0, 0], [0, 0, 0], null, false));
  comets.forEach(m => { m.renderOrder = 14; });
  const streakCount = reduced ? 28 : 104;
  const streaks = new THREE.BufferGeometry();
  const endpoints = new THREE.BufferAttribute(new Float32Array(streakCount * 6), 3);
  endpoints.setUsage(THREE.DynamicDrawUsage);
  streaks.setAttribute('position', endpoints);
  const tints = new Float32Array(streakCount * 6);
  for (let i = 0; i < streakCount; i++) {
    const tint = hdr(i % 3 ? '#83dcff' : '#fff2bc', 2.2);
    tint.toArray(tints, i * 6);
    tint.toArray(tints, i * 6 + 3);
  }
  streaks.setAttribute('color', new THREE.BufferAttribute(tints, 3));
  const streams = new THREE.LineSegments(streaks, new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: .85, depthWrite: false, fog: false,
  }));
  streams.frustumCulled = false;
  streams.renderOrder = 14;
  scene.add(streams);
  const burst = grp(scene), facing = new THREE.Quaternion();
  const flares = [1.65, 1.0].map((r, i) => mesh(ext(starShape(r, .38), .02, 0), paint(i ? '#ffffff' : '#66d9ff', 1.3, .95), burst, [0, 0, i * .05], [0, 0, 0], null, false));
  const glow = mesh(new THREE.SphereGeometry(1, 24, 16), paint('#c8f4ff', 1.15, .36), burst, [0, 0, 0], [0, 0, 0], null, false);

  flares.forEach((m, i) => { m.renderOrder = 15 + i; });
  return {
    sigil, beam, burst,
    /** @param draw 0..1 while the star is drawn, @param fire 0..1 over the beam's life */
    update(time: number, at: THREE.Vector3, target: THREE.Vector3, camera: THREE.Camera, draw: number, fire: number, front: number, muzzle: THREE.Vector3, edge: THREE.Vector3) {
      sigil.visible = draw > 0 && fire < .15;
      if (sigil.visible) {
        const s = ease(draw) * (1 + fire * 4.5);
        sigil.position.copy(at);
        // A halo facing the audience first, then it turns to face the foe.
        sigil.lookAt(target);
        facing.copy(sigil.quaternion);
        sigil.quaternion.copy(camera.quaternion).slerp(facing, front);
        sigil.scale.setScalar(Math.max(.001, s * lerp(1.5, 1.05, front)));
        const fade = 1 - seg(fire, .015, .15);
        for (const m of [line, heart, ...rings, ...motes]) m.material.opacity = .92 * fade;
        line.rotation.z = time * .8;
        heart.rotation.z = -time * 1.7;
        rings.forEach((r, i) => r.scale.setScalar(1 + .05 * Math.sin(time * 9 + i)));
        motes.forEach((m, i) => {
          const a = i * TAU / 5 - time * 2.6, r = 1.46 + (1 - ease(draw)) * 1.6;
          m.position.set(Math.cos(a) * r, Math.sin(a) * r, .04);
          m.rotation.z = time * 5;
        });
      }
      const alive = fire > 0 && fire < 1;
      beam.visible = burst.visible = streams.visible = alive;
      if (!alive) return;
      const dir = target.clone().sub(muzzle), full = dir.length();
      const len = full * seg(fire, 0, .13);
      const width = (1 + .07 * Math.sin(time * 47)) * seg(fire, 0, .1) * (1 - seg(fire, .82, 1));
      uniforms.uTime.value = time;
      uniforms.uLen.value = len;
      beam.position.copy(muzzle);
      beam.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
      layers.forEach(m => m.scale.set(Math.max(.001, width), Math.max(.01, len), Math.max(.001, width)));
      comets.forEach((m, i) => {
        const p = (time * 1.9 + i / comets.length) % 1, a = i * 2.4 + time * 9 + p * 5;
        m.position.set(Math.cos(a) * 1.1 * width, p * len, Math.sin(a) * 1.1 * width);
        m.rotation.set(time * 6 + i, i, time * 5);
        m.scale.setScalar(Math.max(.001, width * (.65 + .5 * Math.sin(p * PI))));
      });
      // Streamlines start along the outer edge of the vertical forearm.
      const origin = V(), point = V();
      for (let i = 0; i < streakCount; i++) {
        const seed = i * .61803398875 % 1, lane = (i / streakCount - .5) * 1.05;
        const age = (time * (2.2 + seed * 2.7) + seed) % 1;
        const distance = age ** 2 * len, tail = Math.min(.21 + seed * .60, len - distance);
        origin.copy(muzzle).addScaledVector(edge, lane * (1 - age * .78));
        origin.z += .065 * Math.sin(i * 5.72);
        point.copy(origin).addScaledVector(dir, distance);
        endpoints.setXYZ(i * 2, point.x, point.y, point.z);
        point.addScaledVector(dir, tail);
        endpoints.setXYZ(i * 2 + 1, point.x, point.y, point.z);
      }
      endpoints.needsUpdate = true;
      const boom = seg(fire, .12, .2) * (1 - seg(fire, .8, 1));
      burst.position.copy(target).addScaledVector(dir, -.9);
      burst.quaternion.copy(camera.quaternion);
      burst.scale.setScalar(Math.max(.001, boom * (1 + .14 * Math.sin(time * 39))));
      flares.forEach((m, i) => { m.rotation.z = time * (i ? -3.2 : 2.1); });
      glow.scale.setScalar(1.05 + .1 * Math.sin(time * 31));
    },
  };
}

/** Flat comic-book impact stars. They keep their colour without bloom. */
export function hitStars(scene: THREE.Object3D) {
  const pool = Array.from({ length: 6 }, (_, i) => {
    const g = grp(scene);
    const layer = (r: number, inner: number, points: number, color: string, z: number) => {
      const material = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false });
      const m = mesh(new THREE.ShapeGeometry(new THREE.Shape(starShape(r, inner, points).map(([x, y]) => new THREE.Vector2(x, y)))), material, g, [0, 0, z], [0, 0, i], null, false);
      m.renderOrder = 8 + z;
      return m;
    };
    const layers = [layer(1, .5, 9, '#ff8a1c', 0), layer(.76, .5, 9, '#ffd93b', 1), layer(.46, .52, 9, '#ffffff', 2)];
    layers.forEach(m => { m.position.z *= .02; });
    g.visible = false;
    return { g, layers, born: -9, size: 1, spin: i };
  });
  let next = 0;
  return {
    hit(at: THREE.Vector3, time: number, size: number) {
      const s = pool[next++ % pool.length];
      s.g.position.copy(at);
      s.born = time;
      s.size = size;
      s.spin = Math.random() * TAU;
    },
    update(time: number, camera: THREE.Camera) {
      for (const s of pool) {
        const u = seg(time - s.born, 0, .24);
        s.g.visible = u < 1;
        if (!s.g.visible) continue;
        s.g.quaternion.copy(camera.quaternion);
        s.g.rotateZ(s.spin + u * .3);
        s.g.scale.setScalar(s.size * (.45 + .75 * Math.sqrt(Math.min(1, u * 2.6))));
        for (const m of s.layers) m.material.opacity = 1 - seg(u, .45, 1);
      }
    },
  };
}

/** Spinning star thrown after a dodge, and the small stars of a held finger. */
export function starShots(scene: THREE.Object3D) {
  const disc = grp(scene);
  mesh(ext(starShape(.72, .42, 6), .06, .03), paint('#ffc21f', 1.3), disc, [0, 0, 0], [PI / 2, 0, 0], null, false);
  mesh(new THREE.TorusGeometry(.62, .05, 8, 40), paint('#18b4ff', 1.3), disc, [0, 0, 0], [PI / 2, 0, 0], null, false);
  mesh(new THREE.CylinderGeometry(.24, .24, .07, 20), new THREE.MeshBasicMaterial({ color: hdr('#fff8dc', 2) }), disc, [0, 0, 0], [0, 0, 0], null, false);
  const small = Array.from({ length: 5 }, () => {
    const g = grp(scene);
    mesh(ext(starShape(.3, .48), .09, .02), new THREE.MeshBasicMaterial({ color: hdr('#fff0b0', 1.8) }), g, [0, 0, 0], [0, 0, 0], null, false);
    mesh(ext(starShape(.44, .5), .05, .02), paint('#1b9dff', 1.2, .9), g, [0, 0, 0], [0, 0, 0], null, false);
    g.visible = false;
    return { g, born: -9, from: V() };
  });
  let next = 0;
  return {
    disc,
    shoot(from: THREE.Vector3, time: number) {
      const s = small[next++ % small.length];
      s.from.copy(from);
      s.born = time;
    },
    update(time: number, target: THREE.Vector3, camera: THREE.Camera) {
      disc.rotation.set(.95, 0, 0);
      disc.rotateY(time * 26);
      for (const s of small) {
        const u = seg(time - s.born, 0, .16);
        s.g.visible = u > 0 && u < 1;
        if (!s.g.visible) continue;
        s.g.position.lerpVectors(s.from, target, u);
        s.g.quaternion.copy(camera.quaternion);
        s.g.rotateZ(time * 15);
      }
    },
  };
}
