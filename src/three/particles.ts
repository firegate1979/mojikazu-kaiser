import * as THREE from 'three';
import { V, cyl, clamp, glowMat, PI, easeOut, lerp, type XYZ } from './geometry';
export function particles(scene: THREE.Scene) {
  /* ================= パーティクル（GPU ポイント・加算合成） ================= */
  const PMAX = 1600;
  const pPos = new Float32Array(PMAX * 3),
    pCol = new Float32Array(PMAX * 3),
    pSize = new Float32Array(PMAX),
    pA = new Float32Array(PMAX);
  const pVel = new Float32Array(PMAX * 3),
    pLife = new Float32Array(PMAX),
    pMaxL = new Float32Array(PMAX),
    pGrav = new Float32Array(PMAX),
    pS0 = new Float32Array(PMAX);
  let pHead = 0;
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('pcolor', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('psize', new THREE.BufferAttribute(pSize, 1).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('palpha', new THREE.BufferAttribute(pA, 1).setUsage(THREE.DynamicDrawUsage));
  const pMat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 400 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 pcolor; attribute float psize; attribute float palpha; uniform float uScale; varying vec3 vC; varying float vA;
    void main(){ vC=pcolor; vA=palpha; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=min(psize*uScale/max(.2,-mv.z),70.); vA*=smoothstep(1.2,3.,-mv.z); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; float a=1.-smoothstep(0.,.5,d); gl_FragColor=vec4(vC*(1.+a*a*2.5),a*a*vA); }`,
  });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  scene.add(points);
  const _c = new THREE.Color();
  function emit(
    pos: THREE.Vector3,
    n: number,
    color: string | string[],
    o: {
      speed?: number;
      life?: number;
      size?: number;
      dir?: THREE.Vector3;
      ring?: boolean;
      bright?: number;
      jitter?: number;
      spread?: number;
      up?: number;
      grav?: number;
    } = {},
  ) {
    const sp = o.speed ?? 4,
      life = o.life ?? 0.7,
      size = o.size ?? 0.25,
      dir = o.dir;
    for (let i = 0; i < n; i++) {
      const k = pHead;
      pHead = (pHead + 1) % PMAX;
      _c.set(Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color).multiplyScalar(o.bright ?? 2.2);
      pPos[k * 3] = pos.x + (Math.random() - 0.5) * (o.jitter ?? 0.1);
      pPos[k * 3 + 1] = pos.y + (Math.random() - 0.5) * (o.jitter ?? 0.1);
      pPos[k * 3 + 2] = pos.z + (Math.random() - 0.5) * (o.jitter ?? 0.1);
      let vx = Math.random() * 2 - 1,
        vy = Math.random() * 2 - 1,
        vz = Math.random() * 2 - 1;
      const l = Math.hypot(vx, vy, vz) || 1;
      vx /= l;
      vy /= l;
      vz /= l;
      if (o.ring) {
        vy *= 0.08;
      }
      if (dir) {
        vx = vx * (o.spread ?? 0.4) + dir.x;
        vy = vy * (o.spread ?? 0.4) + dir.y;
        vz = vz * (o.spread ?? 0.4) + dir.z;
      }
      const s = sp * (0.4 + Math.random() * 0.6);
      pVel[k * 3] = vx * s;
      pVel[k * 3 + 1] = vy * s + (o.up ?? 0);
      pVel[k * 3 + 2] = vz * s;
      pCol[k * 3] = _c.r;
      pCol[k * 3 + 1] = _c.g;
      pCol[k * 3 + 2] = _c.b;
      pLife[k] = pMaxL[k] = life * (0.6 + Math.random() * 0.4);
      pS0[k] = size * (0.6 + Math.random() * 0.8);
      pGrav[k] = o.grav ?? 0;
    }
  }
  function updateParticles(dt: number) {
    for (let k = 0; k < PMAX; k++) {
      if (pLife[k] <= 0) {
        pA[k] = 0;
        continue;
      }
      pLife[k] -= dt;
      const t = clamp(pLife[k] / pMaxL[k], 0, 1);
      pVel[k * 3 + 1] -= pGrav[k] * dt;
      const dr = 1 - 1.6 * dt;
      pVel[k * 3] *= dr;
      pVel[k * 3 + 1] *= dr;
      pVel[k * 3 + 2] *= dr;
      pPos[k * 3] += pVel[k * 3] * dt;
      pPos[k * 3 + 1] += pVel[k * 3 + 1] * dt;
      pPos[k * 3 + 2] += pVel[k * 3 + 2] * dt;
      pA[k] = t;
      pSize[k] = pS0[k] * (0.4 + t * 0.6);
    }
    for (const n of ['position', 'pcolor', 'psize', 'palpha']) pGeo.attributes[n].needsUpdate = true;
  }
  // 衝撃波リング・閃光
  const rings: {
    m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    t: number;
    dur: number;
    r0: number;
    r1: number;
    sphere: boolean;
    laser?: boolean;
    outline?: THREE.Mesh<THREE.RingGeometry,THREE.MeshBasicMaterial>;
  }[] = [];
  function ring(
    pos: THREE.Vector3,
    color: string,
    o: { thick?: number; k?: number; rot?: XYZ; dur?: number; r0?: number; r1?: number; outline?: string } = {},
  ) {
    const thickness=o.thick??0.06;
    const m = new THREE.Mesh(new THREE.TorusGeometry(1, thickness, 8, 48), glowMat(color, o.k ?? 3, 1));
    const outline=o.outline && new THREE.Mesh(new THREE.RingGeometry(1-thickness*1.55,1+thickness*1.55,64),
      new THREE.MeshBasicMaterial({color:o.outline,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
    if(outline) {
      m.add(outline);
      m.renderOrder=outline.renderOrder+1;
    }
    m.position.copy(pos);
    if (o.rot) m.rotation.set(...o.rot);
    else m.rotation.x = PI / 2;
    scene.add(m);
    rings.push({ m, t: 0, dur: o.dur ?? 0.6, r0: o.r0 ?? 0.3, r1: o.r1 ?? 4, sphere: false, outline:outline||undefined });
  }
  function flash(pos: THREE.Vector3, color: string, r = 2, dur = 0.4) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), glowMat(color, 3, 1));
    m.position.copy(pos);
    scene.add(m);
    rings.push({ m, t: 0, dur, r0: r * 0.3, r1: r, sphere: true });
  }
  function updateRings(dt: number) {
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1) {
        scene.remove(r.m);
        r.m.geometry.dispose();
        r.m.material.dispose();
        r.outline?.geometry.dispose();
        r.outline?.material.dispose();
        rings.splice(i, 1);
        continue;
      }
      if (!r.laser) r.m.scale.setScalar(lerp(r.r0, r.r1, easeOut(k)));
      r.m.material.opacity = (1 - k) * (r.sphere ? 0.8 : 1);
      if(r.outline) r.outline.material.opacity=1-k;
    }
  }
  function laser(from: THREE.Vector3, to: THREE.Vector3, light: string) {
    const dir = to.clone().sub(from),
      len = dir.length();
    const m = new THREE.Mesh(cyl(0.03, 0.03, 1, 6), glowMat(light, 4, 1));
    m.geometry.translate(0, 0.5, 0);
    m.position.copy(from);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
    m.scale.set(1, len, 1);
    scene.add(m);
    rings.push({ m, t: 0, dur: 0.18, r0: 1, r1: 1, sphere: false, laser: true });
    m.scale.set(1, len, 1);
    emit(to, 3, '#ffffff', { speed: 4, life: 0.3, size: 0.2 });
  }

  return {
    emit,
    ring,
    flash,
    laser,
    update(dt: number, height: number, fov: number) {
      pMat.uniforms.uScale.value = height / (2 * Math.tan((fov * PI) / 360));
      updateParticles(dt);
      updateRings(dt);
    },
  };
}
