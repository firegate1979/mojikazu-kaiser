import * as THREE from 'three';
import { V, hdr, grp, mesh, cyl, ext, lathe, mergeStatic, lerp, TAU, PI } from './geometry';
const BOSSES = [
  { name: 'いたずらかいじゅう ゴロゴン', main: '#7a4fd8', belly: '#ffd8f4', horn: '#fff1c9', eye: '#ffe14d', shot: '#ff4fd8' },
  { name: 'ぬるぬるかいじゅう ベチョラ', main: '#29a86c', belly: '#e8ffcf', horn: '#ffe08a', eye: '#ff7b3a', shot: '#9dff3a' },
  { name: 'トゲトゲかいじゅう ボムラー', main: '#e0632a', belly: '#fff0c4', horn: '#f4f7ff', eye: '#7af6ff', shot: '#ffb12e' },
];
/* ================= 3D 怪獣ボス ================= */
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
export function buildBoss(v: number) {
  const C = BOSSES[v % BOSSES.length];
  const g = new THREE.Group();
  g.name = 'boss';
  const body = grp(g, [0, 0.7, 0]);
  const skin = new THREE.MeshPhysicalMaterial({
    color: C.main,
    roughness: 0.42,
    metalness: 0.1,
    clearcoat: 0.7,
    clearcoatRoughness: 0.25,
    emissive: '#000',
  });
  const belly = new THREE.MeshPhysicalMaterial({ color: C.belly, roughness: 0.5, clearcoat: 0.3, emissive: '#000' });
  const horn = new THREE.MeshPhysicalMaterial({ color: C.horn, roughness: 0.25, metalness: 0.3, clearcoat: 1 });
  const eye = new THREE.MeshStandardMaterial({ color: '#000', emissive: C.eye, emissiveIntensity: 5 });
  const dark = new THREE.MeshStandardMaterial({ color: '#16051e', roughness: 0.3 });
  mesh(
    lathe(
      [
        [0, 0],
        [0.95, 0.1],
        [1.55, 0.6],
        [1.8, 1.4],
        [1.65, 2.3],
        [1.25, 3.0],
        [0.65, 3.45],
        [0, 3.55],
      ],
      36,
    ),
    skin,
    body,
  );
  mesh(new THREE.SphereGeometry(1, 28, 18), belly, body, [0, 1.35, -1.12], [0, 0, 0], [1.15, 1.25, 0.55]);
  for (let i = 0; i < 4; i++)
    mesh(
      new THREE.TorusGeometry(0.75 - Math.abs(i - 1.5) * 0.12, 0.025, 6, 24, PI),
      dark,
      body,
      [0, 0.85 + i * 0.3, -1.6 + Math.abs(i - 1.5) * 0.02],
      [0, 0, PI],
      [1, 0.35, 1],
    );
  for (const s of [-1, 1]) {
    mesh(
      new THREE.SphereGeometry(0.42, 22, 16),
      new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: 0.1, clearcoat: 1 }),
      body,
      [s * 0.58, 2.75, -1.08],
    );
    mesh(new THREE.SphereGeometry(0.26, 18, 12), eye, body, [s * 0.6, 2.75, -1.36]);
    mesh(new THREE.SphereGeometry(0.12, 12, 10), dark, body, [s * 0.6, 2.74, -1.6]);
    mesh(
      ext(
        [
          [-0.32, 0.05],
          [0.32, 0.12],
          [0.3, -0.04],
          [-0.3, -0.08],
        ],
        0.14,
        0.03,
      ),
      dark,
      body,
      [s * 0.6, 3.22, -1.15],
      [-0.3, 0, s * -0.35],
    );
    const hornG = grp(body, [s * 0.78, 3.2, -0.1], [0, 0, s * -0.55]);
    mesh(
      lathe(
        [
          [0.3, 0],
          [0.26, 0.4],
          [0.16, 0.9],
          [0.05, 1.3],
          [0, 1.45],
        ],
        18,
      ),
      horn,
      hornG,
    );
    for (let i = 0; i < 3; i++)
      mesh(new THREE.TorusGeometry(0.27 - i * 0.06, 0.03, 6, 18), dark, hornG, [0, 0.18 + i * 0.32, 0], [PI / 2, 0, 0]);
    const arm = grp(body, [s * 1.62, 1.75, -0.3], [0, 0, s * 0.9]);
    mesh(new THREE.CapsuleGeometry(0.3, 0.7, 6, 14), skin, arm, [0, -0.45, 0]);
    for (let i = -1; i <= 1; i++)
      mesh(
        lathe(
          [
            [0.08, 0],
            [0, 0.3],
          ],
          8,
        ),
        horn,
        arm,
        [i * 0.14, -1.05, -0.1],
        [PI + 0.3, 0, i * 0.3],
      );
    mesh(new THREE.SphereGeometry(0.55, 18, 12), skin, body, [s * 0.8, 0.05, -0.3], [0, 0, 0], [1, 0.55, 1.3]);
  }
  mesh(new THREE.TorusGeometry(0.42, 0.08, 10, 24, PI), dark, body, [0, 2.12, -1.48], [0, 0, PI], [1, 0.7, 1]);
  for (const s of [-1, 1])
    mesh(
      lathe(
        [
          [0.08, 0],
          [0, 0.16],
        ],
        8,
      ),
      horn,
      body,
      [s * 0.26, 2.1, -1.52],
      [PI, 0, 0],
    );
  mesh(
    lathe(
      [
        [0.4, 0],
        [0.25, 0.6],
        [0, 1.0],
      ],
      14,
    ),
    horn,
    body,
    [0, 3.45, -0.1],
    [-0.25, 0, 0],
  );
  for (let i = 0; i < 5; i++)
    mesh(
      ext(
        [
          [-0.32, 0],
          [0.32, 0],
          [0, 0.65],
        ],
        0.1,
        0.03,
      ),
      horn,
      body,
      [0, 3.0 - i * 0.55, 1.15 + Math.sin((i / 4) * PI) * 0.45],
      [-0.5 - i * 0.15, PI / 2, 0],
      [1 - i * 0.1, 1 - i * 0.1, 1],
    );
  for (let i = 0; i < 6; i++) mesh(new THREE.SphereGeometry(0.5 - i * 0.07, 14, 10), skin, body, [0, 0.45 - i * 0.02, 1.5 + i * 0.45]);
  const core = mesh(new THREE.OctahedronGeometry(0.22), eye, body, [0, 1.6, -1.72]);
  const barrier = mesh(new THREE.SphereGeometry(3.4, 48, 32), hexShader(C.shot, [30, 15]), g, [0, 2.6, 0], [0, 0, 0], null, false);
  const cage = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(3.45, 1)),
    new THREE.LineBasicMaterial({
      color: hdr(C.shot, 1.6),
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  cage.position.y = 2.6;
  g.add(cage);
  mergeStatic(body);
  g.rotation.y = PI;
  return { g, body, skin, belly, barrier, cage, core, mouth: grp(body, [0, 2.05, -1.6]), C };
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
