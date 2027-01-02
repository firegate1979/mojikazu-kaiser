import * as THREE from 'three';
import { loadoutKey, visualKey, luster, paint as PAINT } from '../game/parts';
import { garment, glints, guard, helmet, shoulders, toyTool, wings } from './V100Parts';
import { noseDetails, noseProfile, roofLights, tones, trainLivery } from './V100Train';
import type { Robot } from '../game/parts';
import { awakenedSet } from '../game/sets';
import {
  ext,
  mir,
  lathe,
  cyl,
  mesh,
  grp,
  mergeStatic,
  glowMat,
  disposeTree,
  TAU,
  PI,
  V,
  lerp,
  damp,
  ease,
  easeOut,
  seg,
  type XYZ,
} from './geometry';

import { styleFor } from '../anim/fightStyles';
type Loadout = Robot & { stars: number; light: string; awake: boolean };
type Materials = ReturnType<typeof makeMats>;
type Joints = Record<string, THREE.Group>;
type Flames = { g: THREE.Group; k: number }[];
class Effects {
  flames: Flames = [];
  funnels: THREE.Group[] = [];
  spin?: THREE.Group;
  core!: THREE.Group;
  garment!: ReturnType<typeof garment>;
  coreMat!: THREE.MeshStandardMaterial;
  tip!: THREE.Group;
  bladeBase!: THREE.Group;
  muzzles: THREE.Group[] = [];
}
function makeMats(L: Loadout) {
  const [main, shell, accent] = PAINT[L.color];

  const star3 = L.stars >= 3 || L.awake;
  const mats = {
    main: new THREE.MeshPhysicalMaterial({ color: main, metalness: 0.35, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.06 }),
    shell: new THREE.MeshPhysicalMaterial({ color: shell, metalness: 0.18, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.1 }),
    accent: new THREE.MeshPhysicalMaterial({
      color: accent,
      metalness: 0.55,
      roughness: 0.28,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    }),
    frame: new THREE.MeshStandardMaterial({ color: '#2b3346', metalness: 0.88, roughness: 0.4 }),
    steel: new THREE.MeshStandardMaterial({ color: '#b8c3d4', metalness: 1, roughness: 0.24, side: THREE.DoubleSide }),
    gold: new THREE.MeshStandardMaterial({ color: star3 ? '#ffdf69' : '#ffcb42', metalness: .44, roughness: .29, emissive:'#f5a62a', emissiveIntensity:.24 }),
    dark: new THREE.MeshPhysicalMaterial({ color: '#07101f', metalness: 0.3, roughness: 0.1, clearcoat: 1 }),
    eye: new THREE.MeshStandardMaterial({ color: '#000', emissive: L.awake ? L.light : '#5ff6ff', emissiveIntensity: 7 }),
    gem: new THREE.MeshStandardMaterial({ color: '#000', emissive: accent, emissiveIntensity: 4 }),
    flame: new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.9, 2.4, 5.5),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    flameCore: new THREE.MeshBasicMaterial({
      color: new THREE.Color(5, 5, 5.5),
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    nozzleGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 2.6, 4), side: THREE.DoubleSide }),
  };
  const depth = luster(L,'color') - 1;
  // Body paint evolves independently of the global star particles.
  if (depth || L.color >= 7) {
    for (const mat of [mats.main,mats.shell,mats.accent]) {
      mat.roughness -= depth*.054;
      mat.clearcoatRoughness = .08-.017*depth;
      mat.emissive.copy(mat.color).multiplyScalar(.038+.054*depth);
      if (L.color >= 7) {
        mat.iridescence = [.38,.21,.16,.57][L.color-7];
        mat.iridescenceIOR = 1.3;
      }
    }
  }
  return mats;
}
function nozzle(M: Materials, fx: { flames: Flames }, parent: THREE.Group, p: XYZ, r: XYZ, rad = 0.12, len = 0.24, flameLen = 1) {
  const g = grp(parent, p, r);
  mesh(
    lathe([
      [rad * 0.5, 0.02],
      [rad * 0.55, 0],
      [rad * 0.7, -len * 0.45],
      [rad, -len],
      [rad * 0.9, -len],
      [rad * 0.62, -len * 0.45],
      [rad * 0.42, -0.01],
    ]),
    M.steel,
    g,
  );
  mesh(new THREE.TorusGeometry(rad * 0.97, rad * 0.09, 8, 24), M.frame, g, [0, -len, 0], [PI / 2, 0, 0]);
  mesh(new THREE.CircleGeometry(rad * 0.6, 20), M.nozzleGlow, g, [0, -len * 0.5, 0], [PI / 2, 0, 0], null, false);
  const f = grp(g, [0, -len + 0.02, 0]);
  mesh(
    lathe(
      [
        [rad * 0.85, 0],
        [rad * 0.7, -0.18],
        [rad * 0.35, -0.6],
        [0, -1],
      ],
      16,
    ),
    M.flame,
    f,
    [0, 0, 0],
    [0, 0, 0],
    null,
    false,
  );
  mesh(
    lathe(
      [
        [rad * 0.45, 0],
        [rad * 0.3, -0.2],
        [0, -0.55],
      ],
      12,
    ),
    M.flameCore,
    f,
    [0, 0, 0],
    [0, 0, 0],
    null,
    false,
  );
  fx.flames.push({ g: f, k: (flameLen * rad) / 0.12 });
  return g;
}
function emblemTexture(ch: string, glow: string) {
  if (typeof document === 'undefined') return new THREE.Texture();
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  if (!x) return new THREE.Texture();
  const gr = x.createRadialGradient(128, 128, 10, 128, 128, 128);
  gr.addColorStop(0, '#1d3767');
  gr.addColorStop(1, '#060d1e');
  x.fillStyle = gr;
  x.fillRect(0, 0, 256, 256);
  x.strokeStyle = glow;
  x.lineWidth = 14;
  x.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    x.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112);
  }
  x.closePath();
  x.stroke();
  x.font = '900 150px "Hiragino Maru Gothic ProN","Yu Gothic UI","Meiryo",sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.shadowColor = '#ffb300';
  x.shadowBlur = 9;
  x.fillStyle = '#ffe48a';
  if(ch==='あ'||ch==='り') {
    x.fillStyle=ch==='あ'?'#78dbff':'#ff9991';
    if(ch==='あ') {
      x.beginPath();
      x.moveTo(61,155);
      x.lineTo(61,98);
      x.lineTo(126,98);
      x.quadraticCurveTo(171,98,194,143);
      x.lineTo(194,155);
      x.closePath();
      x.fill();
      x.fillStyle='#1c4160';
      x.fillRect(74,109,50,20);
      x.beginPath();
      x.arc(82,163,10,0,TAU);
      x.arc(168,163,10,0,TAU);
      x.fill();
    } else {
      x.beginPath();
      x.moveTo(58,153);
      x.lineTo(89,123);
      x.lineTo(109,121);
      x.lineTo(124,84);
      x.lineTo(166,77);
      x.lineTo(194,104);
      x.lineTo(159,116);
      x.lineTo(157,177);
      x.lineTo(137,185);
      x.lineTo(125,156);
      x.lineTo(108,184);
      x.lineTo(90,184);
      x.lineTo(95,148);
      x.closePath();
      x.fill();
    }
  } else x.fillText(ch,128,138,164);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* ================= 3D ロボ（25関節ハードサーフェス・プロシージャル） ================= */
function buildRobot(L: Loadout) {
  const M = makeMats(L),
    J: Joints = {},
    fx = new Effects();

  const root = new THREE.Group();
  root.name = 'robot';
  root.userData.loadout = loadoutKey(L);
  root.userData.visualKey = visualKey(L);
  const hover = grp(root, [0, 1.7, 0]);
  const pelvis = (J.pelvis = grp(hover, [0, 0.02, 0]));
  // --- 骨盤・フロント/サイドスカート
  mesh(
    ext(
      [
        [-0.32, 0.12],
        [0.32, 0.12],
        [0.27, -0.12],
        [0.1, -0.24],
        [-0.1, -0.24],
        [-0.27, -0.12],
      ],
      0.44,
      0.03,
    ),
    M.frame,
    pelvis,
  );
  mesh(
    ext(
      [
        [-0.11, 0.07],
        [0.11, 0.07],
        [0.08, -0.17],
        [0, -0.25],
        [-0.08, -0.17],
      ],
      0.1,
      0.02,
    ),
    M.accent,
    pelvis,
    [0, -0.02, -0.25],
  );
  for (const s of [-1, 1]) {
    mesh(
      ext(
        mir(
          [
            [0.02, 0],
            [0.27, 0],
            [0.25, -0.33],
            [0.06, -0.37],
          ],
          s,
        ),
        0.05,
        0.018,
      ),
      M.shell,
      pelvis,
      [s * 0.05, 0.07, -0.26],
      [-0.2, 0, 0],
    );
    mesh(
      ext(
        mir(
          [
            [0.06, -0.06],
            [0.2, -0.06],
            [0.19, -0.24],
            [0.08, -0.26],
          ],
          s,
        ),
        0.02,
        0.006,
      ),
      M.main,
      pelvis,
      [s * 0.05, 0.07, -0.3],
      [-0.2, 0, 0],
    );
    mesh(
      ext(
        [
          [-0.16, 0.05],
          [0.16, 0.05],
          [0.14, -0.36],
          [-0.12, -0.4],
        ],
        0.05,
        0.016,
      ),
      M.shell,
      pelvis,
      [s * 0.37, 0.02, 0],
      [0, (s * PI) / 2, s * 0.14],
    );
    mesh(
      ext(
        [
          [-0.2, 0.06],
          [0.2, 0.06],
          [0.18, -0.3],
          [-0.18, -0.3],
        ],
        0.05,
        0.016,
      ),
      M.main,
      pelvis,
      [s * 0.16, 0.05, 0.25],
      [0.22, 0, 0],
    );
  }
  // --- 腰・胸
  const waist = (J.waist = grp(pelvis, [0, 0.16, 0]));
  mesh(cyl(0.2, 0.25, 0.2), M.frame, waist, [0, 0.03, 0]);
  mesh(
    ext(
      [
        [-0.25, 0.14],
        [0.25, 0.14],
        [0.21, -0.08],
        [-0.21, -0.08],
      ],
      0.4,
      0.025,
    ),
    M.shell,
    waist,
    [0, 0.12, -0.02],
  );
  for (let i = 0; i < 2; i++)
    mesh(
      ext(
        [
          [-0.1, 0.04],
          [0.1, 0.04],
          [0.09, -0.04],
          [-0.09, -0.04],
        ],
        0.04,
        0.01,
      ),
      M.frame,
      waist,
      [0, 0.17 - i * 0.1, -0.23],
    );
  const chest = (J.chest = grp(waist, [0, 0.24, 0]));
  mesh(
    ext(
      [
        [-0.5, 0.64],
        [0.5, 0.64],
        [0.58, 0.44],
        [0.44, 0.06],
        [0.2, -0.04],
        [-0.2, -0.04],
        [-0.44, 0.06],
        [-0.58, 0.44],
      ],
      0.6,
      0.035,
      3,
    ),
    M.main,
    chest,
  );
  for (const s of [-1, 1]) {
    mesh(
      ext(
        mir(
          [
            [0.03, 0.3],
            [0.46, 0.3],
            [0.5, 0.12],
            [0.36, -0.04],
            [0.04, -0.02],
          ],
          s,
        ),
        0.1,
        0.022,
      ),
      M.shell,
      chest,
      [0, 0.3, -0.29],
      [-0.18, s * 0.2, 0],
    );
    const vent = grp(chest, [s * 0.25, 0.42, -0.38], [-0.2, s * 0.22, 0]);
    mesh(
      ext(
        mir(
          [
            [0, 0.08],
            [0.2, 0.08],
            [0.2, -0.08],
            [0, -0.08],
          ],
          s,
        ),
        0.05,
        0.012,
      ),
      M.gold,
      vent,
    );
    for (let i = 0; i < 3; i++) mesh(new THREE.BoxGeometry(0.16, 0.022, 0.03), M.dark, vent, [s * 0.1, 0.045 - i * 0.045, -0.03]);
    mesh(
      ext(
        mir(
          [
            [0, 0.14],
            [0.18, 0.14],
            [0.22, -0.1],
            [0, -0.12],
          ],
          s,
        ),
        0.08,
        0.02,
      ),
      M.main,
      chest,
      [s * 0.46, 0.5, 0.22],
    );
  }
  mesh(
    ext(
      [
        [-0.36, 0.2],
        [0.36, 0.2],
        [0.4, 0.02],
        [-0.4, 0.02],
      ],
      0.3,
      0.02,
    ),
    M.main,
    chest,
    [0, 0.46, 0.28],
  );
  mesh(
    ext(
      [
        [-0.18, 0.1],
        [0.18, 0.1],
        [0.14, -0.06],
        [-0.14, -0.06],
      ],
      0.12,
      0.02,
    ),
    M.accent,
    chest,
    [0, 0.08, -0.25],
  );
  // 胸コア＋エンブレム（Canvas テクスチャ発光）
  const core = grp(chest, [0, 0.27, -0.37], [-0.12, 0, 0]);
  mesh(new THREE.TorusGeometry(0.19, 0.035, 10, 6), M.gold, core);
  const emTex = emblemTexture(L.emblem, L.awake ? L.light : '#ffd373');
  const emMat = new THREE.MeshStandardMaterial({
    map: emTex,
    color: 0x242424,
    emissiveMap: emTex,
    emissive: '#ffffff',
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0,
  });
  mesh(new THREE.CircleGeometry(0.185, 6), emMat, core, [0, 0, -0.012], [0, PI, 0], null, false);
  fx.core = core;
  fx.coreMat = emMat;
  fx.garment = garment(chest,M,L);
  // --- 首・頭
  const neck = (J.neck = grp(chest, [0, 0.64, -0.02]));
  mesh(cyl(0.1, 0.13, 0.16), M.frame, neck, [0, 0.05, 0]);
  const head = (J.head = grp(neck, [0, 0.1, 0]));
  head.scale.setScalar(1.15);
  buildHead(L, decorated(M, L.head, luster(L,'head')), head, J);
  glints(J.antenna,L,'head',[0,.065,-.101],.026);
  // --- 肩・腕（左右独立）
  for (const s of [1, -1]) {
    const k = s > 0 ? 'R' : 'L';
    const sh = (J['sh' + k] = grp(chest, [s * 0.66, 0.44, 0.02]));
    mesh(new THREE.SphereGeometry(0.16, 20, 14), M.frame, sh);
    const arm = (J['ar' + k] = grp(chest, [s * 0.76, 0.48, 0.02]));
    mesh(
      ext(
        mir(
          [
            [-0.16, 0.2],
            [0.22, 0.22],
            [0.32, 0.02],
            [0.26, -0.26],
            [-0.08, -0.3],
            [-0.18, -0.02],
          ],
          s,
        ),
        0.52,
        0.03,
        3,
      ),
      M.main,
      arm,
    );
    mesh(
      ext(
        mir(
          [
            [-0.14, 0.24],
            [0.22, 0.26],
            [0.26, 0.2],
            [-0.14, 0.18],
          ],
          s,
        ),
        0.54,
        0.012,
      ),
      M.gold,
      arm,
      [0, 0.01, 0],
    );
    mesh(
      ext(
        mir(
          [
            [0.02, 0.12],
            [0.24, 0.12],
            [0.24, -0.16],
            [0.04, -0.18],
          ],
          s,
        ),
        0.04,
        0.012,
      ),
      M.shell,
      arm,
      [0, 0, -0.28],
    );
    shoulders(arm,decorated(M,L.shoulder??0,luster(L,'shoulder')),L.shoulder??0,s);
    glints(arm,L,'shoulder',[s*.117,-.157,-.432]);
    nozzle(M, fx, arm, [s * 0.1, -0.1, 0.27], [-PI / 2 + 0.4, 0, 0], 0.07, 0.12, 0.7);
    mesh(cyl(0.13, 0.12, 0.4), M.frame, sh, [0, -0.24, 0]);
    mesh(
      ext(
        [
          [-0.15, 0.16],
          [0.15, 0.16],
          [0.14, -0.16],
          [-0.14, -0.16],
        ],
        0.3,
        0.025,
      ),
      M.main,
      sh,
      [0, -0.27, 0],
    );
    const el = (J['el' + k] = grp(sh, [0, -0.5, 0]));
    mesh(cyl(0.11, 0.11, 0.26, 18), M.frame, el, [0, 0, 0], [0, 0, PI / 2]);
    mesh(
      ext(
        [
          [-0.15, 0.05],
          [0.15, 0.05],
          [0.18, -0.3],
          [0.14, -0.48],
          [-0.14, -0.48],
          [-0.18, -0.3],
        ],
        0.34,
        0.03,
        3,
      ),
      M.shell,
      el,
      [0, -0.02, 0],
    );
    mesh(
      ext(
        [
          [-0.1, -0.04],
          [0.1, -0.04],
          [0.12, -0.34],
          [-0.12, -0.34],
        ],
        0.05,
        0.015,
      ),
      M.main,
      el,
      [0, -0.06, -0.18],
    );
    mesh(new THREE.BoxGeometry(0.04, 0.3, 0.3), M.accent, el, [s * 0.19, -0.26, 0]);
    const wr = (J['wr' + k] = grp(el, [0, -0.52, 0]));
    mesh(new THREE.SphereGeometry(0.07, 12, 10), M.frame, wr);
    mesh(
      ext(
        [
          [-0.1, 0.02],
          [0.1, 0.02],
          [0.11, -0.16],
          [0.06, -0.2],
          [-0.08, -0.2],
          [-0.11, -0.14],
        ],
        0.16,
        0.025,
      ),
      M.frame,
      wr,
      [0, -0.06, 0],
    );
    mesh(new THREE.BoxGeometry(0.2, 0.05, 0.06), M.steel, wr, [0, -0.18, -0.08]);
    if (s > 0) {
      J.weapon = grp(wr, [0, -0.14, -0.02]);
      buildWeapon(L, decorated(M, L.weapon, luster(L,'weapon')), J.weapon, fx);
      glints(fx.tip,L,'weapon',[0,-.074,0],.042);
    } else {
      J.shieldMt = grp(el, [-0.2, -0.28, 0], [0, -PI / 2, 0]);
      buildShield(L, decorated(M, L.shield, luster(L,'shield')), J.shieldMt);
      glints(J.shieldMt,L,'shield',[0,.134,.13]);
    }
  }
  // --- バックパック・ウイング・メインスラスター
  const back = (J.back = grp(chest, [0, 0.36, 0.34]));
  mesh(
    ext(
      [
        [-0.34, 0.26],
        [0.34, 0.26],
        [0.4, -0.1],
        [0.26, -0.3],
        [-0.26, -0.3],
        [-0.4, -0.1],
      ],
      0.26,
      0.03,
    ),
    M.frame,
    back,
    [0, 0, 0.08],
  );
  mesh(
    ext(
      [
        [-0.26, 0.2],
        [0.26, 0.2],
        [0.3, -0.04],
        [-0.3, -0.04],
      ],
      0.06,
      0.015,
    ),
    M.main,
    back,
    [0, 0.02, 0.24],
  );
  for (const s of [-1, 1]) {
    nozzle(M, fx, back, [s * 0.19, -0.22, 0.2], [-0.75, 0, s * 0.05], 0.14, 0.3, 1.5);
    mesh(cyl(0.05, 0.05, 0.7, 12), M.steel, back, [s * 0.32, 0.5, 0.12], [0.12, 0, s * -0.12]);
    mesh(
      lathe(
        [
          [0, 0.12],
          [0.055, 0.06],
          [0.06, -0.08],
          [0.04, -0.12],
        ],
        14,
      ),
      M.accent,
      back,
      [s * 0.35, 0.9, 0.16],
      [0.12, 0, s * -0.12],
    );
  }
  for (const s of [1, -1]) {
    const w = (J['wing' + (s > 0 ? 'R' : 'L')] = grp(back, [s * 0.26, 0.14, 0.16]));
    buildWing(L, decorated(M, L.wing, luster(L,'wing')), w, s, fx);
    glints(w,L,'wing',[s*.82,.254,-.154],.051);
  }
  // --- 脚（股関節→ふともも→ひざ→すね→足首→足）
  for (const s of [1, -1]) {
    const k = s > 0 ? 'R' : 'L';
    const hip = (J['hip' + k] = grp(pelvis, [s * 0.27, -0.12, 0]));
    mesh(new THREE.SphereGeometry(0.15, 18, 12), M.frame, hip);
    mesh(cyl(0.15, 0.13, 0.5), M.frame, hip, [0, -0.3, 0]);
    mesh(
      ext(
        [
          [-0.17, 0.02],
          [0.17, 0.02],
          [0.18, -0.42],
          [-0.16, -0.46],
        ],
        0.36,
        0.03,
      ),
      M.main,
      hip,
      [0, -0.2, -0.02],
    );
    mesh(
      ext(
        [
          [-0.12, 0],
          [0.12, 0],
          [0.1, -0.22],
          [-0.1, -0.22],
        ],
        0.04,
        0.012,
      ),
      M.shell,
      hip,
      [0, -0.24, -0.22],
    );
    const kn = (J['kn' + k] = grp(hip, [0, -0.72, 0]));
    mesh(cyl(0.13, 0.13, 0.3, 18), M.frame, kn, [0, 0, 0], [0, 0, PI / 2]);
    mesh(
      ext(
        [
          [-0.15, 0.16],
          [0.15, 0.16],
          [0.17, -0.06],
          [0, -0.16],
          [-0.17, -0.06],
        ],
        0.14,
        0.03,
      ),
      M.main,
      kn,
      [0, 0.02, -0.2],
      [-0.15, 0, 0],
    );
    mesh(
      ext(
        [
          [-0.19, -0.04],
          [0.19, -0.04],
          [0.23, -0.4],
          [0.21, -0.62],
          [-0.21, -0.62],
          [-0.23, -0.4],
        ],
        0.44,
        0.035,
        3,
      ),
      M.shell,
      kn,
      [0, -0.04, 0.02],
    );
    mesh(
      ext(
        [
          [-0.14, -0.1],
          [0.14, -0.1],
          [0.17, -0.44],
          [0, -0.52],
          [-0.17, -0.44],
        ],
        0.05,
        0.02,
      ),
      M.main,
      kn,
      [0, -0.04, -0.22],
      [0.08, 0, 0],
    );
    mesh(
      ext(
        [
          [-0.2, 0],
          [0.2, 0],
          [0.2, -0.06],
          [-0.2, -0.06],
        ],
        0.46,
        0.01,
      ),
      M.gold,
      kn,
      [0, -0.3, 0.02],
    );
    nozzle(M, fx, kn, [0, -0.36, 0.24], [-PI / 2 + 0.25, 0, 0], 0.08, 0.12, 0.8);
    const an = (J['an' + k] = grp(kn, [0, -0.72, 0]));
    mesh(new THREE.SphereGeometry(0.11, 14, 10), M.frame, an);
    mesh(
      ext(
        [
          [-0.17, 0.14],
          [0.17, 0.14],
          [0.2, -0.04],
          [-0.2, -0.04],
        ],
        0.38,
        0.02,
      ),
      M.accent,
      an,
      [0, 0.02, 0],
    );
    const foot = mesh(
      ext(
        [
          [0.22, -0.16],
          [-0.34, -0.16],
          [-0.4, -0.08],
          [-0.28, 0.04],
          [0.06, 0.06],
          [0.2, -0.02],
        ],
        0.34,
        0.03,
      ),
      M.main,
      an,
      [0, 0, 0],
      [0, PI / 2, 0],
    );
    foot.rotation.y = -PI / 2;
    mesh(new THREE.BoxGeometry(0.36, 0.05, 0.62), M.frame, an, [0, -0.15, -0.06]);
  }
  // 関節名を JOINTS 用に集約（25関節）
  const joints = Object.keys(J);
  J.antenna.scale.set(1.22, 1.2, 1.12);
  J.shieldMt.scale.setScalar(1.16);
  J.weapon.scale.setScalar(1.06);
  for (const wing of [J.wingR, J.wingL]) wing.scale.set(1.18, 1.15, 1);

  mergeStatic(root);
  return { root, hover, J, joints, fx, M, kind: styleFor(L.weapon) };
}
// A slot-specific lacquer keeps similar silhouettes legible in the small battle HUD.
function decorated(M: Materials, index: number, stars=1): Materials {
  if (!index && stars===1) return M;
  const color = tones[index];
  const main = M.main.clone();
  if (index) main.color.lerp(new THREE.Color(color), .62);
  main.roughness -= .061*(stars-1);
  main.emissive.set(color).multiplyScalar(.13+.075*(stars-1));
  const gold = M.gold.clone();
  gold.color.set(color);
  gold.emissive.set(color).multiplyScalar(.28+.1*(stars-1));
  const gem = M.gem.clone();
  gem.emissive.set(color);
  return { ...M, main, gold, gem };
}

function buildHead(L: Loadout, M: Materials, head: THREE.Group, J: Joints) {
  mesh(new THREE.SphereGeometry(0.22, 24, 18, 0, TAU, 0, PI * 0.62), M.shell, head, [0, 0.17, 0.03], [0, 0, 0], [1, 1.05, 1.08]);
  mesh(
    ext(
      [
        [-0.15, 0.12],
        [0.15, 0.12],
        [0.14, -0.03],
        [0.07, -0.15],
        [-0.07, -0.15],
        [-0.14, -0.03],
      ],
      0.2,
      0.025,
    ),
    M.shell,
    head,
    [0, 0.15, -0.1],
  );
  mesh(
    ext(
      [
        [-0.16, 0.045],
        [0.16, 0.045],
        [0.15, -0.03],
        [-0.15, -0.03],
      ],
      0.06,
      0.012,
    ),
    M.dark,
    head,
    [0, 0.2, -0.2],
  );
  for (const s of [-1, 1]) {
    mesh(
      ext(
        mir(
          [
            [0.02, 0.01],
            [0.12, 0.03],
            [0.13, -0.012],
            [0.03, -0.025],
          ],
          s,
        ),
        0.03,
        0.006,
      ),
      M.eye,
      head,
      [0, 0.2, -0.232],
    );
    mesh(cyl(0.08, 0.08, 0.07, 16), M.frame, head, [s * 0.2, 0.14, 0], [0, 0, PI / 2]);
    mesh(cyl(0.05, 0.05, 0.08, 12), M.accent, head, [s * 0.23, 0.14, 0], [0, 0, PI / 2]);
    mesh(
      ext(
        mir(
          [
            [0.04, 0.08],
            [0.16, 0.06],
            [0.15, -0.08],
            [0.05, -0.12],
          ],
          s,
        ),
        0.05,
        0.012,
      ),
      M.main,
      head,
      [0, 0.1, -0.2],
      [0, s * 0.35, 0],
    );
  }
  mesh(
    ext(
      [
        [-0.05, 0.02],
        [0.05, 0.02],
        [0.03, -0.07],
        [-0.03, -0.07],
      ],
      0.07,
      0.012,
    ),
    M.accent,
    head,
    [0, 0.03, -0.2],
  );
  mesh(
    ext(
      [
        [-0.04, 0.0],
        [0.04, 0],
        [0.05, 0.12],
        [0, 0.15],
        [-0.05, 0.12],
      ],
      0.06,
      0.012,
    ),
    M.accent,
    head,
    [0, 0.27, -0.19],
    [-0.2, 0, 0],
  );
  const ant = (J.antenna = grp(head, [0, 0.3, -0.2]));
  mesh(new THREE.OctahedronGeometry(0.035), M.gem, ant, [0, 0.03, -0.03]);
  if (L.head>=9) return helmet(ant,M,L.head);
  if (L.head === 0) {
    // V字ブレードアンテナ
    for (const s of [-1, 1])
      mesh(
        ext(
          mir(
            [
              [0, 0],
              [0.05, 0.015],
              [0.46, 0.34],
              [0.44, 0.37],
              [0.01, 0.07],
            ],
            s,
          ),
          0.022,
          0.008,
        ),
        M.gold,
        ant,
        [0, 0, 0],
        [-0.3, 0, 0],
      );
  } else if (L.head === 2) {
    // ウルトラホーン（センタートサカ）
    const fin = grp(ant, [0, 0, 0.16], [0, PI / 2, 0]);
    mesh(
      ext(
        [
          [0.2, -0.05],
          [-0.18, -0.02],
          [-0.24, 0.14],
          [-0.02, 0.1],
          [0.26, 0.32],
          [0.32, 0.06],
        ],
        0.06,
        0.015,
      ),
      M.steel,
      fin,
    );
    mesh(
      ext(
        [
          [0.14, 0.02],
          [-0.1, 0.02],
          [-0.12, 0.07],
          [0.16, 0.18],
        ],
        0.07,
        0.005,
      ),
      M.eye,
      fin,
    );
    for (const s of [-1, 1])
      mesh(
        lathe(
          [
            [0.04, 0],
            [0.025, 0.12],
            [0, 0.2],
          ],
          12,
        ),
        M.steel,
        ant,
        [s * 0.14, -0.02, 0.06],
        [-0.6, 0, s * -0.5],
      );
  } else if (L.head === 4) {
    // ゼニスクラウン
    mesh(
      ext(
        [
          [-0.26, 0],
          [0.26, 0],
          [0.3, 0.24],
          [0.18, 0.08],
          [0.11, 0.3],
          [0, 0.12],
          [-0.11, 0.3],
          [-0.18, 0.08],
          [-0.3, 0.24],
        ],
        0.035,
        0.01,
      ),
      M.gold,
      ant,
      [0, -0.02, 0.02],
      [-0.25, 0, 0],
    );
    mesh(new THREE.OctahedronGeometry(0.05), M.gem, ant, [0, 0.1, -0.02], [0, 0, 0], [1, 1.4, 1]);
  } else if (L.head === 1) {
    mesh(
      ext(
        [
          [-0.27, 0],
          [-0.18, 0.15],
          [0, 0.22],
          [0.18, 0.15],
          [0.27, 0],
          [0, 0.07],
        ],
        0.26,
      ),
      M.main,
      ant,
      [0, 0, 0.12],
    );
    mesh(
      ext(
        [
          [-0.16, 0.08],
          [0, 0.18],
          [0.16, 0.08],
          [0, 0.12],
        ],
        0.03,
        0.008,
      ),
      M.dark,
      ant,
      [0, 0, -0.04],
    );
    for (const side of [-1, 1])
      mesh(new THREE.BoxGeometry(.13, .043, .05), M.gem, ant, [side * .155, .044, -.042], [0, 0, -side * .38]);
  } else if (L.head === 3 || L.head === 6) {
    const rising = L.head === 6;
    for (const s of [-1, 1]) {
      const crest = rising
        ? [
            [0, 0],
            [0.14, 0.02],
            [0.31, 0.38],
            [0.34, 0.31],
            [0.24, -0.03],
            [0, -0.06],
          ]
        : [
            [0, 0.05],
            [0.18, 0.14],
            [0.28, -0.02],
            [0.19, -0.13],
            [0, -0.05],
          ];
      mesh(ext(mir(crest, s), 0.07, 0.012), rising ? M.main : M.accent, ant, [0, 0, -0.045]);
      mesh(
        ext(
          mir(
            [
              [0.025, -0.06],
              [0.2, -0.03],
              [0.16, -0.12],
              [0.06, -0.14],
            ],
            s,
          ),
          0.04,
          0.008,
        ),
        rising ? glowMat('#92ff55', 2) : M.eye,
        ant,
        [0, 0, -0.1],
      );
    }
  } else if (L.head === 7) {
    for (const s of [-1, 1]) {
      mesh(
        ext(
          mir(
            [
              [0, 0],
              [0.52, 0.47],
              [0.27, 0.38],
              [0, 0.11],
            ],
            s,
          ),
          0.04,
        ),
        M.shell,
        ant,
      );
      mesh(
        ext(
          mir(
            [
              [0, 0.05],
              [0.35, 0.36],
              [0.14, 0.2],
            ],
            s,
          ),
          0.05,
          0.006,
        ),
        M.gold,
        ant,
        [0, 0, -0.02],
      );
    }
    mesh(new THREE.OctahedronGeometry(0.09), glowMat('#ae91ff'), ant, [0, 0.1, -0.05]);
  } else if (L.head === 8) {
    mesh(
      ext(
        [
          [-0.19, 0],
          [-0.14, 0.21],
          [0, 0.43],
          [0.19, 0],
          [0, 0.06],
        ],
        0.14,
      ),
      M.steel,
      ant,
      [0, 0, 0.05],
    );
    mesh(new THREE.OctahedronGeometry(0.09), M.accent, ant, [0, 0.18, -0.04], [0, 0, 0], [0.7, 1.6, 1]);
    mesh(new THREE.TorusGeometry(0.09, 0.012, 6, 12), M.eye, ant, [0, 0.18, -0.04], [0, 0, 0], [0.8, 1.5, 1]);
  } else {
    // 超特急ノーズヘッド
    const nose = grp(head, [0, 0.36, -0.08], [-PI / 2, 0, 0]);
    // Keep the visor below the train crest visible in the cinema close-up.
    nose.scale.set(1, .85, .62);
    mesh(
      lathe(
        [
          [0.2, 0],
          [0.19, 0.1],
          [0.15, 0.22],
          [0.08, 0.32],
          [0, 0.36],
        ],
        28,
      ),
      M.shell,
      nose,
      [0, 0, 0],
      [0, 0, 0],
      [1, 1, 0.75],
    );
    mesh(new THREE.TorusGeometry(0.19, 0.018, 8, 28, PI), M.accent, nose, [0, 0.04, 0], [PI / 2, 0, 0], [1, 0.75, 1]);
    for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.03, 10, 8), M.eye, nose, [s * 0.11, 0.16, -0.07]);
    for (const s of [-1, 1])
      mesh(
        ext(
          mir(
            [
              [0, 0],
              [0.04, 0.01],
              [0.22, 0.18],
              [0.2, 0.2],
              [0, 0.05],
            ],
            s,
          ),
          0.02,
          0.006,
        ),
        M.gold,
        ant,
        [0, 0, 0.04],
        [-0.5, 0, 0],
      );
  }
}
function buildHeavyWeapon(holder: THREE.Group, m: Materials, axe: boolean, fx: Effects) {
  const alloy = new THREE.MeshPhysicalMaterial({
    color:axe ? '#244787' : '#6f2740', metalness:.64, roughness:.3, clearcoat:.85,
  });
  const light = glowMat(axe ? '#37e7ff' : '#ffb341',3);
  const head = grp(holder,[0,1.51,0],undefined,axe ? 'thunder-axe-head' : 'kaiser-hammer-head');
  mesh(cyl(.072,.09,1.92,12),m.frame,holder,[0,.68,0]);
  for (const y of [-.26,.18,.38,1.05,1.23]) {
    mesh(cyl(.104,.104,.085,12),y < .4 ? m.gold : m.steel,holder,[0,y,0]);
  }
  mesh(new THREE.BoxGeometry(.41,.46,.37),alloy,head);
  if (axe) {
    const edge = [[.06,.23],[.65,.51],[1.09,.64],[1.18,.29],[1.16,-.24],[1.01,-.53],[.74,-.34],[.21,-.17]];
    const panel = [[.08,.15],[.62,.39],[.98,.51],[1.02,.2],[.99,-.18],[.88,-.37],[.65,-.23],[.1,-.11]];
    for (const side of [-1,1]) {
      const blade = grp(head,[0,0,0]);
      blade.scale.x = side;
      mesh(ext(edge,.15,.02),m.steel,blade);
      mesh(ext(panel,.19,.01),alloy,blade);
      mesh(ext([[.32,.05],[.77,.27],[.68,.015],[.91,-.025],[.51,-.28],[.57,-.07]],.215,0),light,blade);
    }
  } else {
    for (const sign of [-1,1]) {
      mesh(cyl(.38,.34,.79,8),alloy,head,[sign*.55,0,0],[0,0,PI/2]);
      mesh(cyl(.42,.42,.14,8),m.steel,head,[sign*.92,0,0],[0,0,PI/2]);
      mesh(cyl(.395,.395,.05,8),light,head,[sign*.85,0,0],[0,0,PI/2]);
      mesh(cyl(.19,.21,.06,6),m.gold,head,[sign*1.02,0,0],[0,0,PI/2]);
    }
  }
  for (const z of [-.23,.23]) {
    mesh(new THREE.OctahedronGeometry(.24),m.gold,head,[0,0,z],undefined,[1,1,.6]);
    mesh(new THREE.OctahedronGeometry(.147),light,head,[0,0,z*1.42],undefined,[1,1,.64]);
  }
  fx.tip = grp(holder,[0,axe?2.06:1.9,0]);
  fx.bladeBase = grp(holder,[0,.99,0]);
}

function buildWeapon(L: Loadout, M: Materials, g: THREE.Group, fx: Effects) {
  const kind = styleFor(L.weapon);
  const holder = grp(g, [0, 0, 0], kind === 'saber' ? [-PI / 2, 0, 0] : [PI, 0, 0]);
  if (kind === 'hammer' || kind === 'thunder') {
    buildHeavyWeapon(holder,M,L.weapon === 13,fx);
    return;
  }
  if (L.weapon>=8) {
    Object.assign(fx,toyTool(holder,M,L.weapon));
    return;
  }

  if (kind === 'saber') {
    mesh(cyl(0.045, 0.05, 0.34), M.steel, holder, [0, 0, 0]);
    for (const y of [-0.1, 0, 0.1]) mesh(new THREE.TorusGeometry(0.052, 0.012, 6, 16), M.accent, holder, [0, y, 0], [PI / 2, 0, 0]);
    mesh(
      lathe(
        [
          [0.05, 0],
          [0.075, 0.05],
          [0.06, 0.1],
          [0.04, 0.1],
        ],
        16,
      ),
      M.gold,
      holder,
      [0, 0.17, 0],
    );
    const blade = grp(holder, [0, 0.27, 0]);
    if (L.weapon === 5) {
      mesh(
        ext(
          [
            [-0.06, 0],
            [-0.19, 0.92],
            [0.01, 1.85],
            [0.24, 1.15],
            [0.05, 0],
          ],
          0.065,
          0.01,
        ),
        glowMat('#94ff62', 1.6, 0.72),
        blade,
      );
      mesh(
        ext(
          [
            [-0.03, 0],
            [-0.08, 0.92],
            [0, 1.6],
            [0.1, 1.1],
            [0.03, 0],
          ],
          0.08,
          0.01,
        ),
        M.eye,
        blade,
      );
      mesh(new THREE.BoxGeometry(0.49, 0.08, 0.14), M.gold, holder, [0, 0.22, 0]);
    } else {
      mesh(
        new THREE.CapsuleGeometry(0.042, 1.75, 6, 12),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.4, 4) }),
        blade,
        [0, 0.9, 0],
        [0, 0, 0],
        null,
        false,
      );
      mesh(new THREE.CapsuleGeometry(0.075, 1.78, 6, 16), glowMat('#ff4fb8', 2.6, 0.5), blade, [0, 0.9, 0], [0, 0, 0], null, false);
      mesh(new THREE.CapsuleGeometry(0.13, 1.85, 6, 16), glowMat('#ff4fb8', 0.9, 0.16), blade, [0, 0.9, 0], [0, 0, 0], null, false);
    }
    fx.bladeBase = grp(holder, [0, 0.3, 0]);
    fx.tip = grp(holder, [0, 2.05, 0]);
  } else if (kind === 'lance') {
    mesh(cyl(0.035, 0.045, 2.0, 12), M.steel, holder, [0, 0.55, 0]);
    mesh(cyl(0.16, 0.05, 0.12, 16), M.gold, holder, [0, 0.25, 0]);
    mesh(
      lathe(
        [
          [0.15, 0],
          [0.13, 0.2],
          [0.07, 0.55],
          [0, 0.85],
        ],
        20,
      ),
      M.main,
      holder,
      [0, 1.5, 0],
    );
    for (let i = 0; i < 4; i++) {
      const b = grp(holder, [0, 1.55, 0], [0, (i * PI) / 2, 0]);
      mesh(
        ext(
          [
            [0, 0],
            [0.22, 0.05],
            [0.1, 0.6],
            [0, 0.7],
          ],
          0.02,
          0.008,
        ),
        M.gold,
        b,
        [0.06, 0, 0],
      );
    }
    mesh(
      new THREE.CapsuleGeometry(0.03, 0.7, 4, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 3.5, 4) }),
      holder,
      [0, 1.95, 0],
      [0, 0, 0],
      null,
      false,
    );
    fx.bladeBase = grp(holder, [0, 1.4, 0]);
    fx.tip = grp(holder, [0, 2.4, 0]);
  } else if (kind === 'drill') {
    mesh(cyl(0.2, 0.22, 0.26, 20), M.frame, holder, [0, 0.05, 0]);
    mesh(new THREE.TorusGeometry(0.21, 0.03, 8, 24), M.gold, holder, [0, 0.2, 0], [PI / 2, 0, 0]);
    const spin = (fx.spin = grp(holder, [0, 0.22, 0]));
    mesh(
      lathe(
        [
          [0.24, 0],
          [0.22, 0.12],
          [0.12, 0.7],
          [0, 1.15],
        ],
        28,
      ),
      M.steel,
      spin,
    );
    for (let h = 0; h < 3; h++) {
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const t = i / 40,
          a = (h * TAU) / 3 + t * TAU * 2.2,
          r = lerp(0.25, 0.02, Math.pow(t, 0.9));
        pts.push(V(Math.cos(a) * r, t * 1.1, Math.sin(a) * r));
      }
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.03, 6), M.main, spin);
    }
    mesh(new THREE.OctahedronGeometry(0.05), M.gem, spin, [0, 1.15, 0]);
    fx.bladeBase = grp(holder, [0, 0.3, 0]);
    fx.tip = grp(holder, [0, 1.35, 0]);
  } else {
    mesh(
      ext(
        [
          [-0.18, 0.0],
          [0.18, 0],
          [0.2, 0.5],
          [0.12, 0.62],
          [-0.12, 0.62],
          [-0.2, 0.5],
        ],
        0.28,
        0.03,
      ),
      M.main,
      holder,
      [0, -0.08, 0],
    );
    mesh(new THREE.BoxGeometry(0.3, 0.1, 0.3), M.gold, holder, [0, 0.3, 0]);
    if (kind === 'cross') {
      for (const s of [-1, 1]) {
        mesh(new THREE.BoxGeometry(0.09, 0.48, 0.07), glowMat('#ff548a', 3), holder, [0, 0.26, 0.18], [0, 0, s * 0.84]);
        mesh(new THREE.CapsuleGeometry(0.075, 0.24), M.shell, holder, [s * 0.17, 0.58, 0], [0, 0, -s * 0.36]);
      }
      mesh(new THREE.CapsuleGeometry(0.085, 0.33), M.steel, holder, [0, 0.69, 0]);
      fx.muzzles.push(grp(holder, [0, 0.94, 0]));
    } else if (L.weapon === 3) {
      mesh(
        lathe([
          [0.19, 0],
          [0.21, 0.44],
          [0.24, 0.53],
          [0.24, 0.76],
          [0.14, 0.76],
          [0.14, 0.6],
        ]),
        M.steel,
        holder,
        [0, 0.43, 0],
      );
      mesh(cyl(0.13, 0.13, 0.02), M.eye, holder, [0, 1.12, 0]);
      for (let i = 0; i < 3; i++)
        mesh(new THREE.TorusGeometry(0.215, 0.026, 8, 20), M.main, holder, [0, 0.6 + i * 0.17, 0], [PI / 2, 0, 0]);
      fx.muzzles.push(grp(holder, [0, 1.2, 0]));
    } else if (L.weapon === 4) {
      for (const s of [-1, 1]) {
        mesh(new THREE.BoxGeometry(0.12, 1, 0.28), M.shell, holder, [s * 0.16, 0.9, 0]);
        mesh(new THREE.BoxGeometry(0.04, 0.97, 0.32), M.gold, holder, [s * 0.09, 0.91, 0]);
      }
      mesh(cyl(0.06, 0.09, 0.91), M.eye, holder, [0, 0.93, 0]);
      fx.muzzles.push(grp(holder, [0, 1.42, 0]));
    } else
      for (const s of [-1, 1]) {
        mesh(
          lathe(
            [
              [0.07, 0],
              [0.07, 0.7],
              [0.09, 0.72],
              [0.09, 0.9],
              [0.065, 0.92],
              [0.06, 0.95],
            ],
            18,
          ),
          M.steel,
          holder,
          [s * 0.09, 0.5, 0],
        );
        mesh(
          new THREE.TorusGeometry(0.065, 0.02, 8, 18),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 3, 4) }),
          holder,
          [s * 0.09, 1.44, 0],
          [PI / 2, 0, 0],
          null,
          false,
        );
        fx.muzzles.push(grp(holder, [s * 0.09, 1.5, 0]));
      }
    mesh(new THREE.BoxGeometry(0.06, 0.5, 0.06), M.accent, holder, [0, 0.7, -0.1]);
    fx.bladeBase = grp(holder, [0, 1.1, 0]);
    fx.tip = fx.muzzles[0];
  }
}
function buildShield(L: Loadout, M: Materials, g: THREE.Group) {
  const sg = grp(g);
  if (L.shield>=9) return guard(sg,M,L.shield);
  if (L.shield === 0) {
    mesh(
      ext(
        [
          [0, 0.42],
          [0.26, 0.32],
          [0.28, -0.1],
          [0, -0.56],
          [-0.28, -0.1],
          [-0.26, 0.32],
        ],
        0.07,
        0.03,
        3,
      ),
      M.main,
      sg,
    );
    mesh(
      ext(
        [
          [0, 0.3],
          [0.17, 0.23],
          [0.18, -0.08],
          [0, -0.4],
          [-0.18, -0.08],
          [-0.17, 0.23],
        ],
        0.05,
        0.015,
      ),
      M.shell,
      sg,
      [0, 0, 0.045],
    );
    mesh(
      ext(
        [
          [-0.035, 0.22],
          [0.035, 0.22],
          [0.035, -0.3],
          [-0.035, -0.3],
        ],
        0.04,
        0.01,
      ),
      M.accent,
      sg,
      [0, 0, 0.08],
    );
    mesh(
      ext(
        [
          [-0.14, 0.02],
          [0.14, 0.02],
          [0.14, -0.04],
          [-0.14, -0.04],
        ],
        0.04,
        0.01,
      ),
      M.accent,
      sg,
      [0, 0.06, 0.08],
    );
    mesh(new THREE.OctahedronGeometry(0.045), M.gem, sg, [0, 0.04, 0.1]);
  } else if (L.shield === 2) {
    mesh(cyl(0.08, 0.1, 0.22, 16), M.frame, sg, [0, 0, 0.02], [PI / 2, 0, 0]);
    mesh(new THREE.CircleGeometry(0.55, 6), glowMat('#4fe6ff', 1.6, 0.38), sg, [0, 0, 0.14], [0, 0, PI / 2], null, false);
    mesh(
      new THREE.TorusGeometry(0.55, 0.018, 6, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 3.6, 4.4) }),
      sg,
      [0, 0, 0.14],
      [0, 0, PI / 2],
      null,
      false,
    );
  } else if (L.shield === 1) {
    mesh(
      ext(
        [
          [-0.38, -0.08],
          [-0.26, 0.24],
          [0, 0.4],
          [0.26, 0.24],
          [0.38, -0.08],
          [0.28, -0.34],
          [-0.28, -0.34],
        ],
        0.15,
      ),
      M.shell,
      sg,
    );
    mesh(
      ext(
        [
          [-0.25, 0.08],
          [0, 0.28],
          [0.25, 0.08],
          [0.17, -0.03],
          [-0.17, -0.03],
        ],
        0.05,
      ),
      M.main,
      sg,
      [0, 0, 0.1],
    );
    mesh(new THREE.BoxGeometry(0.67, 0.075, 0.1), M.accent, sg, [0, -0.16, 0.11]);
  } else if (L.shield === 4 || L.shield === 7) {
    mesh(
      ext(
        [
          [0, 0.51],
          [0.28, 0.31],
          [0.36, -0.08],
          [0, -0.54],
          [-0.36, -0.08],
          [-0.28, 0.31],
        ],
        0.1,
      ),
      M.shell,
      sg,
    );
    if (L.shield === 7) {
      mesh(
        ext(
          [
            [-0.28, 0.23],
            [0, 0],
            [0.28, 0.23],
            [0.16, -0.17],
            [0, -0.33],
            [-0.16, -0.17],
          ],
          0.07,
        ),
        M.main,
        sg,
        [0, 0, 0.09],
      );
      mesh(new THREE.OctahedronGeometry(0.13), M.gem, sg, [0, 0.04, 0.15]);
    } else mesh(new THREE.OctahedronGeometry(0.22), M.accent, sg, [0, 0, 0.07], [0, 0, 0], [0.85, 1.8, 0.6]);
  } else if (L.shield === 5) {
    mesh(
      ext(
        [
          [-0.32, 0.41],
          [0.32, 0.41],
          [0.35, -0.26],
          [0, -0.47],
          [-0.35, -0.26],
        ],
        0.12,
      ),
      M.main,
      sg,
    );
    for (const s of [-1, 1]) {
      mesh(new THREE.BoxGeometry(0.23, 0.54, 0.07), M.shell, sg, [s * 0.14, 0.04, 0.1]);
      mesh(new THREE.BoxGeometry(0.18, 0.19, 0.02), M.dark, sg, [s * 0.14, 0.17, 0.15]);
    }
    mesh(new THREE.BoxGeometry(0.045, 0.57, 0.06), M.gold, sg, [0, 0.04, 0.14]);
    mesh(new THREE.BoxGeometry(0.56, 0.05, 0.06), M.gold, sg, [0, -0.08, 0.14]);
  } else if (L.shield === 6) {
    mesh(cyl(0.42, 0.4, 0.14, 8), M.main, sg, [0, 0, 0], [PI / 2, 0, 0]);
    mesh(new THREE.TorusGeometry(0.27, 0.036, 10, 32), glowMat('#aaff66'), sg, [0, 0, 0.09]);
    mesh(
      ext(
        [
          [0.07, 0.2],
          [-0.13, -0.02],
          [0, -0.02],
          [-0.07, -0.2],
          [0.14, 0.04],
          [0.02, 0.04],
        ],
        0.06,
        0.008,
      ),
      M.eye,
      sg,
      [0, 0, 0.12],
    );
  } else if (L.shield === 8) {
    mesh(cyl(0.49, 0.49, 0.09, 6), glowMat('#ff6296', 1.7, 0.4), sg, [0, 0, 0.12], [PI / 2, 0, 0]);
    mesh(new THREE.TorusGeometry(0.49, 0.022, 8, 6), M.accent, sg, [0, 0, 0.17], [0, 0, PI / 2]);
    mesh(new THREE.OctahedronGeometry(0.21), M.eye, sg, [0, 0, 0.19], [0, 0, 0], [0.85, 1.6, 0.4]);
  } else {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = PI / 2 + (i * PI) / 5,
        r = i % 2 ? 0.19 : 0.45;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    mesh(ext(pts, 0.08, 0.03, 3), M.gold, sg);
    mesh(new THREE.SphereGeometry(0.09, 16, 12), M.gem, sg, [0, 0, 0.07]);
  }
}
function buildWing(L: Loadout, M: Materials, w: THREE.Group, s: number, fx: Effects) {
  w.rotation.y = -s * 0.55;
  if (L.wing>=9) return wings(w,M,L.wing,s);
  if (L.wing === 0) {
    mesh(
      ext(
        mir(
          [
            [0, 0.05],
            [0.25, 0.14],
            [1.2, 0.7],
            [1.3, 0.64],
            [1.0, 0.22],
            [1.1, -0.02],
            [0.36, -0.18],
            [0, -0.12],
          ],
          s,
        ),
        0.07,
        0.022,
        3,
      ),
      M.main,
      w,
    );
    mesh(
      ext(
        mir(
          [
            [0.3, 0.1],
            [1.1, 0.58],
            [1.16, 0.52],
            [0.4, 0.02],
          ],
          s,
        ),
        0.09,
        0.01,
      ),
      M.accent,
      w,
    );
    mesh(
      ext(
        mir(
          [
            [0.4, -0.06],
            [0.95, 0.1],
            [0.98, 0.02],
            [0.42, -0.13],
          ],
          s,
        ),
        0.09,
        0.008,
      ),
      M.shell,
      w,
    );
    nozzle(M, fx, w, [s * 1.02, 0.0, 0.04], [-0.4, 0, 0], 0.06, 0.14, 0.7);
  } else if (L.wing === 1) {
    const pm = new THREE.MeshStandardMaterial({
      color: '#03202e',
      emissive: '#3fe9ff',
      emissiveIntensity: 2.6,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let i = 0; i < 3; i++) {
      const f = grp(w, [0, 0, 0], [0, 0, s * (0.5 - i * 0.32)]);
      mesh(cyl(0.025, 0.03, 0.9, 8), M.steel, f, [s * 0.45, 0, 0], [0, 0, PI / 2]);
      mesh(
        ext(
          mir(
            [
              [0.1, 0],
              [0.5, 0.08],
              [1.15 - i * 0.12, 0.04],
              [0.5, -0.12],
            ],
            s,
          ),
          0.01,
          0,
        ),
        pm,
        f,
        [0, 0.02, 0],
        [0, 0, 0],
        null,
        false,
      );
    }
    mesh(new THREE.SphereGeometry(0.1, 14, 10), M.gem, w, [s * 0.05, 0, 0]);
  } else if (L.wing === 2) {
    const n = s > 0 ? 5 : 2;
    mesh(
      ext(
        mir(
          [
            [0, 0.1],
            [0.5, 0.2],
            [0.55, -0.1],
            [0, -0.1],
          ],
          s,
        ),
        0.1,
        0.02,
      ),
      M.main,
      w,
    );
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1)) * 1.3 - 0.3;
      const pod = grp(w, [s * (0.38 + Math.cos(a) * 0.42), 0.05 + Math.sin(a) * 0.42, 0.04], [0, 0, s * (-PI / 2 + a)]);
      mesh(
        lathe(
          [
            [0, -0.18],
            [0.06, -0.12],
            [0.075, 0.08],
            [0.05, 0.26],
            [0, 0.34],
          ],
          14,
        ),
        M.shell,
        pod,
      );
      mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 14), M.accent, pod, [0, 0.04, 0], [PI / 2, 0, 0]);
      mesh(new THREE.SphereGeometry(0.035, 8, 6), M.eye, pod, [0, 0.3, 0]);
      fx.funnels.push(pod);
    }
  } else if (L.wing === 3 || L.wing === 6) {
    const jumper = L.wing === 6;
    const pack = grp(w, [s * 0.75, 0.19, 0], [0, 0, -s * (jumper ? 1 : 0.23)]);
    mesh(new THREE.BoxGeometry(1, 0.16, 0.17), M.frame, w, [s * 0.45, 0, 0]);
    mesh(
      ext(
        [
          [-0.21, -0.4],
          [-0.24, 0.31],
          [-0.12, 0.56],
          [0.14, 0.56],
          [0.23, 0.3],
          [0.21, -0.4],
        ],
        0.37,
      ),
      jumper ? M.main : M.shell,
      pack,
    );
    mesh(
      ext(
        [
          [-0.18, -0.24],
          [-0.15, 0.3],
          [0.12, 0.38],
          [0.19, -0.3],
        ],
        0.42,
      ),
      jumper ? glowMat('#84ff51', 1.5) : M.main,
      pack,
    );
    nozzle(M, fx, pack, [0, -0.36, 0], [0, 0, 0], 0.19, 0.23, 1.1);
  } else if (L.wing === 4) {
    mesh(
      ext(
        mir(
          [
            [0, 0.02],
            [1.29, 0.94],
            [1.08, 0.28],
            [1.42, 0.49],
            [1.11, -0.12],
            [0.56, -0.42],
          ],
          s,
        ),
        0.12,
      ),
      M.shell,
      w,
    );
    mesh(
      ext(
        mir(
          [
            [0.12, 0.04],
            [1.17, 0.8],
            [0.92, 0.22],
          ],
          s,
        ),
        0.16,
      ),
      M.accent,
      w,
    );
    mesh(
      ext(
        mir(
          [
            [0.21, 0],
            [1.18, 0.13],
            [0.64, -0.31],
          ],
          s,
        ),
        0.16,
      ),
      M.main,
      w,
    );
  } else if (L.wing === 5) {
    mesh(
      ext(
        mir(
          [
            [0, 0.08],
            [1.19, 0.26],
            [0.92, -0.18],
            [0, -0.21],
          ],
          s,
        ),
        0.16,
      ),
      M.main,
      w,
    );
    for (const sign of [-1, 1])
      for (const row of [0, 1]) {
        mesh(
          new THREE.BoxGeometry(0.64, 0.06, 0.1),
          M.gold,
          w,
          [s * (0.73 + sign * 0.25), 0.31 + row * 0.35, 0],
          [0, 0, sign * s * (row ? -0.61 : 0.61)],
        );
      }
    mesh(new THREE.BoxGeometry(1.21, 0.1, 0.22), M.shell, w, [s * 0.74, 0.86, 0]);
  } else if (L.wing === 8) {
    mesh(
      ext(
        mir(
          [
            [0, 0],
            [0.81, 0.72],
            [1.19, 0.65],
            [1.42, 0.22],
            [0.93, -0.31],
            [0.54, -0.28],
          ],
          s,
        ),
        0.13,
      ),
      M.shell,
      w,
    );
    mesh(
      ext(
        mir(
          [
            [0.22, 0],
            [1.04, 0.55],
            [1.34, 0.22],
            [0.91, -0.22],
          ],
          s,
        ),
        0.19,
      ),
      M.accent,
      w,
    );
    mesh(new THREE.TorusGeometry(0.23, 0.044, 8, 24), M.gold, w, [s * 0.97, 0.18, 0.13]);
    mesh(new THREE.SphereGeometry(0.19, 16, 12), M.eye, w, [s * 0.97, 0.18, 0.14]);
  } else {
    for (let i = 0; i < 5; i++) {
      const f = grp(w, [0, 0, 0.02 * i], [0, 0, s * (0.75 - i * 0.3)]);
      mesh(
        ext(
          mir(
            [
              [0, 0.04],
              [0.35, 0.1],
              [1.05 - i * 0.08, 0.02],
              [0.4, -0.1],
              [0, -0.05],
            ],
            s,
          ),
          0.035,
          0.014,
        ),
        i % 2 ? M.gold : M.shell,
        f,
      );
    }
    mesh(new THREE.SphereGeometry(0.09, 14, 10), M.gem, w, [s * 0.03, 0, 0]);
  }
}

/* ================= 3D 超特急新幹線（変形先） ================= */
export function buildTrain(L: Loadout) {
  const M = makeMats(L);
  const g = new THREE.Group();
  g.name = 'train';
  g.userData.loadout = loadoutKey(L);
  g.userData.visualKey = visualKey(L);
  const pieces: { g: THREE.Group; scatter: THREE.Vector3; delay: number }[] = [];
  const piece = (scatter: XYZ, delay: number) => {
    const p = grp(g);
    pieces.push({ g: p, scatter: V(...scatter), delay });
    return p;
  };
  const rr = (w: number, h: number, r: number) => {
    const s = [];
    for (let i = 0; i < 4; i++) {
      const cx = i === 0 || i === 3 ? w / 2 - r : -w / 2 + r,
        cy = i < 2 ? h / 2 - r : -h / 2 + r;
      for (let j = 0; j <= 5; j++) {
        const a = (i * PI) / 2 + ((j / 5) * PI) / 2;
        s.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
    }
    return s;
  };
  // 客室ボディ（角丸断面の押し出し）
  const body = piece([0, 3, 3], 0);
  const {band:paint,ink} = trainLivery(body,M,L);
  roofLights(body,L);
  const bodyGeo = ext(rr(1.5, 1.45, 0.42), 4.2, 0.04);
  bodyGeo.translate(0, 0, 2.1);
  mesh(bodyGeo, M.shell, body, [0, 0.95, 0]);
  const band = ext(rr(1.6, 0.36, 0.12), 4.31, 0.01);
  band.translate(0, 0, 2.1);
  mesh(band, paint, body, [0, 0.55, 0]);
  mesh(new THREE.BoxGeometry(1.61, 0.05, 4.31), ink, body, [0, 0.8, 2.1]);
  for (let i = 0; i < 7; i++)
    for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.02, 0.22, 0.34), M.dark, body, [s * 0.797, 1.18, 0.55 + i * 0.52]);
  mesh(new THREE.BoxGeometry(1.2, 0.08, 4.0), M.frame, body, [0, 0.2, 2.1]);
  // パンタグラフ
  const pan = grp(body, [0, 1.7, 2.6]);
  mesh(new THREE.BoxGeometry(0.5, 0.05, 0.5), M.frame, pan);
  mesh(cyl(0.02, 0.02, 0.55, 6), M.steel, pan, [0, 0.22, 0], [0.7, 0, 0]);
  mesh(new THREE.BoxGeometry(0.7, 0.03, 0.06), M.steel, pan, [0, 0.43, -0.15]);
  // 先頭ノーズカウル（ロングノーズ Lathe）＋左右カウルが閉じる
  const noseL = piece([-2.5, 1.5, -1], 0.1),
    noseR = piece([2.5, 1.5, -1], 0.1);
  for (const [p, s] of [
    [noseL, -1],
    [noseR, 1],
  ] as const) {
    const profile=noseProfile(L.nose);
    const geo = new THREE.LatheGeometry(
      profile.map(([r,y])=>new THREE.Vector2(r,y)),32,s>0?0:PI,PI,
    );
    mesh(geo, M.shell, p, [0,.95,0], [-PI/2,0,0], [1,1,.98]);
    const st = new THREE.LatheGeometry(
      profile.slice(0,-1).map(([r,y])=>new THREE.Vector2(r+.016,y)),16,
      s > 0 ? PI/2+.1 : (3*PI)/2-.6, .5,
    );
    mesh(st, paint, p, [0,.95,0], [-PI/2,0,0], [1,1,.98]);
    noseDetails(p,M,L,s);
  }
  const cab = piece([0, 3, -2], 0.2);
  mesh(new THREE.SphereGeometry(0.5, 24, 14, 0, TAU, 0, PI / 2), M.dark, cab, [0, 1.38, -0.95], [-0.3, 0, 0], [0.95, 0.6, 1.5]);
  const skirt = piece([0, -2, 0], 0.05);
  const sk = ext(
    [
      [-0.74, 0],
      [0.74, 0],
      [0.66, -0.3],
      [-0.66, -0.3],
    ],
    5.2,
    0.02,
  );
  sk.translate(0, 0, 1.5);
  mesh(sk, M.frame, skirt, [0, 0.35, 0]);
  for (const z of [-0.9, 3.3])
    for (const s of [-1, 1]) mesh(cyl(0.17, 0.17, 0.1, 16), M.steel, skirt, [s * 0.62, 0.2, z], [0, 0, PI / 2]);
  // 側面と後部のエンブレム
  const em = piece([0, 2, 2], 0.3);
  const t = emblemTexture(L.emblem, L.light);
  const badge = new THREE.MeshStandardMaterial({ map: t, color: 0x242424, emissiveMap: t, emissive: '#fff', emissiveIntensity: 1.35 });
  mesh(ext(rr(0.9, 0.24, 0.09), 4.28, 0.025), M.main, body, [0, 1.58, 2.1]);
  mesh(new THREE.CircleGeometry(0.25, 6), badge, em, [0, 1.31, 4.26], undefined, null, false);
  for (const s of [-1, 1]) {
    mesh(new THREE.CircleGeometry(0.24, 6), badge, em, [s * 0.82, 1.0, 1.4], [0, (s * PI) / 2, 0], null, false);
  }
  // ブースター
  const bo = piece([0, 1, 4], 0.15);
  const fx = { flames: [] as Flames };
  for (const s of [-1, 1]) nozzle(M, fx, bo, [s * 0.45, 0.95, 4.25], [-PI / 2, 0, 0], 0.2, 0.3, 2.2);
  mergeStatic(g);
  return { group: g, pieces, fx };
}
/* ================= ポーズ（関節ターゲット＋ダンピング） ================= */
type Pose = Record<string, number[]>;
export const P = {
  idle: {
    shR: [0.3, 0, 0.16],
    elR: [0.75, 0, 0],
    shL: [0.18, 0, -0.2],
    elL: [0.9, 0, 0],
    hipR: [0.06, 0, 0.05],
    hipL: [-0.05, 0, -0.05],
    knR: [-0.14, 0, 0],
    knL: [-0.1, 0, 0],
    anR: [0.08, 0, 0],
    anL: [0.05, 0, 0],
    chest: [0.04, 0, 0],
    head: [-0.04, 0, 0],
  },
  aimIdle: { shR: [0.55, 0, 0.14], elR: [1.0, 0, 0] },
  saberIdle: { shR: [0.12, 0, 0.4], elR: [0.5, 0, 0], wrR: [0.44, -0.52, 0] },
  dash: {
    chest: [0.45, 0, 0],
    head: [-0.35, 0, 0],
    shR: [-0.55, 0, 0.3],
    elR: [0.5, 0, 0],
    shL: [-0.5, 0, -0.3],
    elL: [0.5, 0, 0],
    hipR: [-0.4, 0, 0.08],
    hipL: [-0.65, 0, -0.08],
    knR: [-0.6, 0, 0],
    knL: [-1.0, 0, 0],
    anR: [0.5, 0, 0],
    anL: [0.6, 0, 0],
    wingR: [0, 0.35, 0],
    wingL: [0, -0.35, 0],
  },
  tuck: {
    chest: [0.6, 0, 0],
    head: [-0.4, 0, 0],
    shR: [0.9, 0, 0.3],
    elR: [1.4, 0, 0],
    shL: [0.9, 0, -0.3],
    elL: [1.4, 0, 0],
    hipR: [1.5, 0, 0.1],
    hipL: [1.5, 0, -0.1],
    knR: [-2.2, 0, 0],
    knL: [-2.2, 0, 0],
  },
  land: {
    chest: [0.25, 0, 0],
    hipR: [0.7, 0, 0.12],
    hipL: [0.6, 0, -0.12],
    knR: [-1.2, 0, 0],
    knL: [-1.1, 0, 0],
    anR: [0.5, 0, 0],
    anL: [0.5, 0, 0],
    shR: [0.2, 0, 0.6],
    shL: [0.2, 0, -0.6],
  },
  guard: {
    chest: [0.15, -0.25, 0],
    shL: [1.25, 0, 0.35],
    elL: [0.5, 0, 0],
    shieldMt: [PI / 2, 0, 0],
    shR: [-0.2, 0, 0.5],
    elR: [0.9, 0, 0],
    hipR: [0.25, 0, 0.15],
    hipL: [-0.35, 0, -0.1],
    knR: [-0.5, 0, 0],
    knL: [-0.2, 0, 0],
    wingR: [0, 0.5, 0.2],
    wingL: [0, -0.5, -0.2],
  },
  saberUp: {
    waist: [0, 0.55, 0],
    chest: [-0.15, 0.2, 0],
    shR: [2.7, 0, 0.35],
    elR: [0.4, 0, 0],
    shL: [0.5, 0, -0.5],
    elL: [1.2, 0, 0],
    hipR: [-0.3, 0, 0.1],
    hipL: [0.6, 0, -0.1],
    knL: [-0.7, 0, 0],
    knR: [-0.2, 0, 0],
  },
  saberDown: {
    waist: [0, -0.6, 0],
    chest: [0.45, -0.2, 0],
    shR: [0.35, 0, -0.35],
    elR: [0.2, 0, 0],
    shL: [-0.3, 0, -0.6],
    elL: [0.6, 0, 0],
    hipR: [-0.5, 0, 0.1],
    hipL: [0.8, 0, -0.1],
    knL: [-0.9, 0, 0],
    knR: [-0.3, 0, 0],
    head: [-0.3, 0, 0],
  },
  saberSide: {
    waist: [0, -0.9, 0],
    chest: [0.2, -0.4, 0],
    shR: [1.5, 0, 1.2],
    elR: [0.1, 0, 0],
    shL: [0.4, 0, -0.9],
    elL: [0.8, 0, 0],
    hipR: [-0.2, 0, 0.3],
    hipL: [0.5, 0, -0.2],
    knL: [-0.6, 0, 0],
  },
  thrust: {
    waist: [0, 0.3, 0],
    chest: [0.35, 0.2, 0],
    shR: [1.55, 0, 0],
    elR: [0, 0, 0],
    shL: [-0.4, 0, -0.5],
    elL: [0.6, 0, 0],
    hipR: [-0.6, 0, 0.1],
    hipL: [0.7, 0, -0.1],
    knL: [-0.6, 0, 0],
    knR: [-0.2, 0, 0],
    head: [-0.3, 0, 0],
  },
  aim: {
    waist: [0, 0.15, 0],
    chest: [0.05, 0.1, 0],
    shR: [1.55, -0.1, 0],
    elR: [0, 0, 0],
    shL: [1.2, 0, 0.5],
    elL: [1.1, 0, 0],
    hipR: [0.3, 0, 0.15],
    hipL: [-0.3, 0, -0.15],
    knR: [-0.4, 0, 0],
    knL: [-0.15, 0, 0],
  },
  charge: {
    chest: [-0.25, 0, 0],
    head: [0.15, 0, 0],
    shR: [0.3, 0, 1.25],
    elR: [0.8, 0, 0],
    shL: [0.3, 0, -1.25],
    elL: [0.8, 0, 0],
    hipR: [0.15, 0, 0.3],
    hipL: [0.15, 0, -0.3],
    knR: [-0.3, 0, 0],
    knL: [-0.3, 0, 0],
    wingR: [0, 0.7, 0.2],
    wingL: [0, -0.7, -0.2],
  },
  beam: {
    chest: [-0.35, 0, 0],
    head: [0.05, 0, 0],
    shR: [-0.3, 0, 1.0],
    elR: [0.3, 0, 0],
    shL: [-0.3, 0, -1.0],
    elL: [0.3, 0, 0],
    hipR: [0.35, 0, 0.3],
    hipL: [-0.4, 0, -0.25],
    knR: [-0.6, 0, 0],
    knL: [-0.2, 0, 0],
    wingR: [0, 0.9, 0.3],
    wingL: [0, -0.9, -0.3],
  },
  victory: { shR: [3.0, 0, 0.2], elR: [0.2, 0, 0], shL: [0.2, 0, -0.4], elL: [1.2, 0, 0], head: [-0.25, 0, 0], chest: [-0.1, 0, 0] },
  hit: { chest: [-0.5, 0.3, 0], head: [0.4, 0, 0], shR: [-0.4, 0, 0.8], shL: [-0.4, 0, -0.8], hipR: [0.4, 0, 0.1], knR: [-0.6, 0, 0] },
  fold: {
    chest: [0.2, 0, 0],
    head: [-0.6, 0, 0],
    shR: [0, 0, 0.05],
    elR: [0, 0, 0],
    shL: [0, 0, -0.05],
    elL: [0, 0, 0],
    hipR: [0, 0, 0],
    hipL: [0, 0, 0],
    knR: [0, 0, 0],
    knL: [0, 0, 0],
    anR: [1.2, 0, 0],
    anL: [1.2, 0, 0],
    wingR: [0, -1.2, 0],
    wingL: [0, 1.2, 0],
  },
};

export function applyPose(R: ReturnType<typeof buildRobot>, pose: Pose, k: number, dt: number) {
  const base: Pose = R.kind === 'saber' ? (pose === P.idle ? { ...P.idle, ...P.saberIdle } : P.idle) : { ...P.idle, ...P.aimIdle };
  const a = damp(k, dt);
  for (const name of R.joints) {
    const j = R.J[name];
    if (name === 'weapon' || name === 'antenna' || name === 'pelvis' || name === 'arR' || name === 'arL') continue;
    const tgt = (pose === P.idle ? base : pose)[name] || (pose === P.fold ? [0, 0, 0] : base[name]) || [0, 0, 0];
    let [x, y, z] = tgt;
    if (name === 'wingR' && !pose.wingR) y = 0;
    if (name === 'wingL' && !pose.wingL) y = 0;
    if (name === 'shieldMt' && !pose.shieldMt) {
      x = 0;
      y = -PI / 2;
      z = 0;
    }
    if (name === 'wingR' || name === 'wingL') {
      const s = name === 'wingR' ? 1 : -1;
      y += -s * 0.55;
    }
    j.rotation.x += (x - j.rotation.x) * a;
    j.rotation.y += (y - j.rotation.y) * a;
    j.rotation.z += (z - j.rotation.z) * a;
  }
  for (const k of ['R', 'L']) {
    const sh = R.J['sh' + k],
      ar = R.J['ar' + k];
    ar.rotation.set(sh.rotation.x * 0.35, 0, sh.rotation.z * 0.55);
  }
}

export function morph(R: ReturnType<typeof buildRobot>, T: ReturnType<typeof buildTrain>, k: number) {
  const rk = ease(seg(k, 0, 0.55)),
    tk = seg(k, 0.25, 1);
  R.root.rotation.x = (-PI / 2) * rk;
  R.root.position.set(0, rk * 0.75, rk * 1.9);
  R.root.scale.setScalar(1 - 0.55 * rk);
  R.root.visible = k < 0.92;
  T.group.visible = k > 0.25;
  for (const p of T.pieces) {
    const e = easeOut(seg(tk, p.delay, p.delay + 0.7));
    p.g.position.set(0, 0, 0).addScaledVector(p.scatter, 1 - e);
    p.g.scale.setScalar(lerp(0.2, 1, e));
    p.g.rotation.z = (1 - e) * 1.6 * Math.sign(p.scatter.x || 1);
  }
}

export function animateFlames(flames: Flames, time: number, thrust: number) {
  flames.forEach(({ g, k }, i) => {
    g.scale.y = k * thrust * (0.85 + Math.sin(time * 40 + i * 1.7) * 0.15);
    g.visible = g.scale.y > 0.07;
  });
}

/** Light rails and a wake, local to the hand attachment. Even if the
 * costume has four stars, only the selected tool's tuning drives these.
 * Opaque rails remain visible on the no-WebGL software renderer. */
function lightRails(fx: Effects, weapon: number, level: number) {
  if (level < 2) return;
  // All tips have a local +Y axis inside their own oriented holder.
  const light = grp(fx.tip.parent!, [0,0,0], [0,0,0], 'tuning-rails');
  const length = fx.tip.position.y;
  const radius = [.18,.22,.25,.26,.25,.24,.21,.31,.2,.24,.32,.29,.45,.46][weapon];
  const tint = level === 2 ? '#47dfff' : level === 3 ? '#ffb337' : '#c881ff';
  const spine = new THREE.MeshBasicMaterial({color:new THREE.Color(tint).multiplyScalar(2.4)});
  const halo = glowMat(tint,1.7,.29);
  const rails = level === 4 ? 3 : 2;
  for (let i=0; i<rails; i++) {
    const path = new THREE.CatmullRomCurve3(Array.from({length:9},(_,j)=>{
      const f = j/8;
      const turn = i*TAU/rails + .35 + f*(level === 2 ? .55 : level === 3 ? PI : TAU);
      const r = radius * (.72 + .55*Math.sin(f*PI));
      return V(r*Math.cos(turn),.22 + (length-.23)*f,r*Math.sin(turn));
    }));
    mesh(new THREE.TubeGeometry(path,24,.014+.003*level,5),spine,light,undefined,undefined,null,false);
    mesh(new THREE.TubeGeometry(path,24,.041+.009*level,5),halo,light,undefined,undefined,null,false);
  }
  if (level >= 3) {
    const orbit = glowMat(level===4 ? '#7dfcff' : '#ffdc64',2.4,.85);
    for (let i=0; i<level-2; i++) {
      mesh(new THREE.TorusGeometry(radius*1.45,.021,5,24),orbit,light,
        [0,length*(i === 0 ? .37 : .7),0],[PI/2+.24*(i ? 1 : -1),0,0],null,false);
    }
  }
  return (time:number) => {
    light.rotation.y = time * (level-1)*.32;
    halo.opacity = .22 + (level-2)*.06 + .055*Math.sin(time*2.3);
  };
}

export function Robot3D(robot: Robot, stars = 1, weaponLevel = 1) {
  const series = awakenedSet(robot);
  weaponLevel = Number.isInteger(weaponLevel) ? Math.max(1,Math.min(4,weaponLevel)) : 1;
  const loadout = { ...robot, stars, weaponLevel, light: series?.color ?? '#70ecff', awake: !!series };
  const rig = buildRobot(loadout);
  const updateRails = lightRails(rig.fx,robot.weapon,weaponLevel);
  const aura = grp(rig.root);
  if (series || stars > 1) {
    const light = series?.color ?? ['', '', '#93ffff', '#ffd269', '#ff80cc'][stars];
    const count = series ? 24 : stars * 4;
    for (let i = 0; i < count; i++) {
      const a = (TAU * i) / count;
      mesh(
        new THREE.OctahedronGeometry(0.04),
        glowMat(light, 2, 0.75),
        aura,
        [1.55 * Math.cos(a), 0, 1.55 * Math.sin(a)],
        [0, 0, 0],
        [1, series ? 3 : 1.5, 1],
        false,
      );
    }
  }
  // Carry the large starlight globe below the face during the home camera's orbit.
  const carry = robot.weapon===11 ? {...P.idle, shR:[.31,0,.39], elR:[.73,0,0]} : P.idle;
  function update(time: number, dt: number, pose: Pose, thrust = 0.23, k = 12) {
    applyPose(rig, pose===P.idle ? carry : pose, k, dt);
    rig.hover.position.y = 1.77 + Math.sin(time * 2.2) * 0.04;
    rig.J.chest.scale.setScalar(1 + Math.sin(time * 2.2) * 0.008);
    rig.J.antenna.rotation.x = Math.sin(time * 3) * 0.04;
    rig.fx.garment.aura.rotation.z = time*(robot.aura===4?-.34:.23);
    if (rig.fx.spin) rig.fx.spin.rotation.y += dt * (pose === P.thrust ? 42 : 3);
    animateFlames(rig.fx.flames, time, thrust);
    updateRails?.(time);
    aura.rotation.y = time * 0.55;
    aura.children.forEach((o, i) => {
      o.position.y = 0.2 + ((time * 1.7 + i * 1.81) % 3.35);
    });
  }
  return { ...rig, loadout, update, dispose: () => disposeTree(rig.root) };
}
