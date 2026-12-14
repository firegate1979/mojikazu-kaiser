import * as THREE from 'three';
import { V, hdr, mesh, lerp, TAU, PI } from './geometry';
export function hexShader(color: string, scale = [26, 13]) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 1 },
      uHit: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uScale: { value: new THREE.Vector2(...scale) },
    },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uTime,uAlpha,uHit; uniform vec3 uColor; uniform vec2 uScale; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      float hx(vec2 p){p=abs(p);return max(dot(p,normalize(vec2(1.,1.732))),p.x);}
      void main(){ vec2 uv=vUv*uScale; vec2 r=vec2(1.,1.732), h=r*.5; vec2 a=mod(uv,r)-h, b=mod(uv-h,r)-h; vec2 gv=dot(a,a)<dot(b,b)?a:b; vec2 id=uv-gv;
        float d=hx(gv); float edge=smoothstep(.40,.49,d); float fres=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2);
        float wave=.5+.5*sin(uTime*5.-id.y*.8+id.x*.3); float al=(edge*(.3+.5*wave)+fres*.55+.015+uHit*.5)*uAlpha;
        gl_FragColor=vec4(uColor*(.7+edge*2.2+uHit*3.),al); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}
export function city(scene: THREE.Scene) {
  // 空ドーム＋星
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(400, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 vP; void main(){ float h=vP.y; vec3 top=vec3(.01,.02,.08), hor=vec3(.10,.16,.42), glow=vec3(.55,.12,.5);
    vec3 c=mix(hor,top,smoothstep(0.,.55,h)); c+=glow*pow(max(0.,1.-abs(h-.03)*7.),3.)*.55; gl_FragColor=vec4(c,1.); }`,
    }),
  );
  scene.add(sky);
  {
    const n = 1800,
      p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * TAU,
        v = Math.acos(lerp(0.05, 1, Math.random()));
      p.set([Math.sin(v) * Math.cos(u) * 380, Math.cos(v) * 380, Math.sin(v) * Math.sin(u) * 380], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    scene.add(
      new THREE.Points(
        sg,
        new THREE.PointsMaterial({
          color: hdr('#cfe8ff', 1.4),
          size: 1.6,
          sizeAttenuation: false,
          fog: false,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        }),
      ),
    );
  }
  // 地面グリッド＋光のハイウェイ
  function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D, w: number, h: number) => void, rep?: [number, number]) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const output = c.getContext('2d');
    if (!output) return new THREE.Texture();
    draw(output, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    if (rep) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(...rep);
    }
    t.anisotropy = 8;
    return t;
  }
  const gridTex = canvasTex(
    128,
    128,
    (x, w) => {
      x.fillStyle = '#000';
      x.fillRect(0, 0, w, w);
      x.strokeStyle = '#2bbcff';
      x.lineWidth = 3;
      x.strokeRect(0, 0, w, w);
      x.fillStyle = '#7ff3ff';
      x.fillRect(0, 0, 6, 6);
    },
    [70, 70],
  );
  const ground = mesh(
    new THREE.PlaneGeometry(280, 280),
    new THREE.MeshStandardMaterial({
      color: '#070d22',
      metalness: 0.5,
      roughness: 0.5,
      emissive: '#ffffff',
      emissiveMap: gridTex,
      emissiveIntensity: 0.9,
      envMapIntensity: 0.1,
    }),
    scene,
    [0, 0, 0],
    [-PI / 2, 0, 0],
    null,
    false,
  );
  ground.receiveShadow = true;
  const laneTex = canvasTex(
    64,
    256,
    (x, w, h) => {
      x.fillStyle = '#000';
      x.fillRect(0, 0, w, h);
      x.fillStyle = '#ffd34d';
      x.fillRect(29, 20, 6, 110);
      x.fillStyle = '#39e2ff';
      x.fillRect(0, 0, 5, h);
      x.fillRect(w - 5, 0, 5, h);
    },
    [1, 40],
  );
  const lane = mesh(
    new THREE.PlaneGeometry(7, 280),
    new THREE.MeshStandardMaterial({
      color: '#050a18',
      emissive: '#fff',
      emissiveMap: laneTex,
      emissiveIntensity: 1.8,
      metalness: 0.5,
      roughness: 0.45,
      envMapIntensity: 0.1,
      transparent: true,
      opacity: 0.95,
    }),
    scene,
    [0, 0.012, -40],
    [-PI / 2, 0, 0],
    null,
    false,
  );
  lane.receiveShadow = true;
  // 未来都市（InstancedMesh）
  {
    const winTex = canvasTex(64, 128, (x, w, h) => {
      x.fillStyle = '#05070f';
      x.fillRect(0, 0, w, h);
      for (let yy = 4; yy < h; yy += 9)
        for (let xx = 4; xx < w; xx += 10) {
          if (Math.random() < 0.45) {
            x.fillStyle = Math.random() < 0.7 ? '#58dcff' : '#ffd36b';
            x.fillRect(xx, yy, 5, 4);
          }
        }
    });
    const mat = new THREE.MeshStandardMaterial({
      color: '#0b1228',
      metalness: 0.6,
      roughness: 0.45,
      emissive: '#fff',
      emissiveMap: winTex,
      emissiveIntensity: 1.2,
      envMapIntensity: 0.2,
    });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const N = 120,
      city = new THREE.InstancedMesh(geo, mat, N),
      m4 = new THREE.Matrix4(),
      q = new THREE.Quaternion();
    for (let i = 0; i < N; i++) {
      let x, z;
      do {
        x = (Math.random() * 2 - 1) * 110;
        z = -Math.random() * 150 + 30;
      } while (Math.abs(x) < 20 && z > -45);
      const w = 3 + Math.random() * 6,
        h = 6 + Math.pow(Math.random(), 1.6) * 46;
      m4.compose(V(x, 0, z), q, V(w, h, w * (0.8 + Math.random() * 0.5)));
      city.setMatrixAt(i, m4);
    }
    scene.add(city);
  }
  return laneTex;
}
