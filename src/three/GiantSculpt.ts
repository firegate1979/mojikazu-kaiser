import * as THREE from 'three';
import { PI, TAU, V, clamp, ext, grp, lerp, mesh, seg, type XYZ } from './geometry';

// Height, half-width, half-depth, forward offset. The spline is evaluated by
// height so the paint and the bones can use the same coordinates as the sculpt.
type Ring = [number, number, number, number?];
type Surface = (y: number, angle: number) => XYZ;
type Paint = (y: number, angle: number) => number;
type Weight = (y: number, angle: number) => [THREE.Bone, THREE.Bone, number];
const silver = '#c1cad3';
const scarlet = '#c41b2b';
const soft = (x: number, a: number, b: number) => THREE.MathUtils.smoothstep(x, a, b);
const oval = (x: number, center: number, width: number) => Math.exp(-((x - center) ** 2) / width ** 2);

function profile(rings: Ring[]) {
  return (y: number) => {
    const i = rings.findIndex((row, index) => index > 0 && y <= row[0]);
    const high = i < 0 ? rings.length - 1 : i;
    const a = rings[high - 1], b = rings[high];
    const p = rings[high - 2] ?? a, q = rings[high + 1] ?? b;
    const d = b[0] - a[0], t = seg(y, a[0], b[0]);
    return ([1, 2, 3] as const).map(k => {
      const ak = a[k] ?? 0, bk = b[k] ?? 0;
      const m = (bk - (p[k] ?? 0)) * d / (b[0] - p[0]);
      const n = ((q[k] ?? 0) - ak) * d / (q[0] - a[0]);
      return (2 * t ** 3 - 3 * t ** 2 + 1) * ak + (t ** 3 - 2 * t ** 2 + t) * m
        + (-2 * t ** 3 + 3 * t ** 2) * bk + (t ** 3 - t ** 2) * n;
    });
  };
}

function surface(rings: Ring[], shape?: (x: number, y: number, z: number, a: number) => XYZ): Surface {
  const section = profile(rings);
  return (y, angle) => {
    const [w, d, z0] = section(y);
    const x = Math.sin(angle) * Math.max(.0002, w), z = Math.cos(angle) * Math.max(.0002, d) + z0;
    return shape ? shape(x, y, z, angle) : [x, y, z];
  };
}

function shell(sample: Surface, low: number, high: number, rows: number, columns = 56) {
  const positions: number[] = [], uv: number[] = [], faces: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
    positions.push(...sample(lerp(low, high, j / rows), lerp(-PI, PI, i / columns)));
    uv.push(i / columns, j / rows);
    const k = j * (columns + 1) + i;
    if (j < rows && i < columns) faces.push(k, k + 1, k + columns + 2, k, k + columns + 2, k + columns + 1);
  }
  for (const end of [0, 1]) {
    const ring = end * rows * (columns + 1), center = positions.length / 3;
    const y = end ? high : low;
    const left = sample(y, -PI), right = sample(y, 0);
    positions.push(lerp(left[0], right[0], .5), lerp(left[1], right[1], .5), lerp(left[2], right[2], .5));
    uv.push(.5, end);
    for (let i = 0; i < columns; i++) {
      const a = ring + i, b = a + 1;
      faces.push(center, end ? a : b, end ? b : a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(faces);
  g.computeVertexNormals();
  const normals = g.getAttribute('normal'), n = V();
  for (let j = 0; j <= rows; j++) {
    const a = j * (columns + 1), b = a + columns;
    n.fromBufferAttribute(normals, a).add(V().fromBufferAttribute(normals, b)).normalize();
    normals.setXYZ(a, n.x, n.y, n.z);
    normals.setXYZ(b, n.x, n.y, n.z);
  }
  return g;
}

export const satin = () => new THREE.MeshPhysicalMaterial({
  color: silver, metalness: .52, roughness: .37, clearcoat: .14, clearcoatRoughness: .38,
});
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

function suitPaint(base: THREE.MeshPhysicalMaterial, low: number, high: number, paint: Paint) {
  // RGBA in sRGB space, with a filtered boundary and matching back-seam texels.
  const width = 1024, height = 1024;
  const texels = new Uint8Array(width * height * 4);
  const silverRGB = rgb(silver), redRGB = rgb(scarlet);
  for (let row = 0; row < height; row++) {
    const y = lerp(low, high, (row + .5) / height);
    for (let col = 0; col < width; col++) {
      const a = ((col + .5) / width - .5) * TAU;
      const red = soft(paint(y, a), -.004, .004), k = (row * width + col) * 4;
      for (let c = 0; c < 3; c++) texels[k + c] = Math.round(lerp(silverRGB[c], redRGB[c], red));
      texels[k + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(texels, width, height);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  const material = base.clone();
  material.color.set(0xffffff);
  material.map = map;
  return material;
}

type Limb = [THREE.Bone, THREE.Bone, THREE.Bone];

export function sculptSuit(body: THREE.Group, bones: THREE.Bone[], base: THREE.MeshPhysicalMaterial,
  hips: THREE.Bone, waist: THREE.Bone, chest: THREE.Bone, head: THREE.Bone,
  arms: Limb[], legs: Limb[]) {
  body.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const boneNumber = new Map(bones.map((bone, i) => [bone, i]));
  function skin(name: string, origin: THREE.Bone, rings: Ring[], weight: Weight,
    rows: number, paint?: Paint, shape?: Parameters<typeof surface>[1]) {
    const low = rings[0][0], high = rings[rings.length - 1][0];
    const g = shell(surface(rings, shape), low, high, rows);
    const offset = body.worldToLocal(origin.getWorldPosition(V()));
    g.translate(offset.x, offset.y, offset.z);
    const indices: number[] = [], weights: number[] = [];
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      const [a, b, t] = weight(lerp(low, high, uv.getY(i)), lerp(-PI, PI, uv.getX(i)));
      indices.push(boneNumber.get(a)!, boneNumber.get(b)!, 0, 0);
      weights.push(1 - t, t, 0, 0);
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    const m = new THREE.SkinnedMesh(g, paint ? suitPaint(base, low, high, paint) : base);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    body.add(m);
    m.updateMatrixWorld(true);
    m.bind(skeleton, m.matrixWorld);
  }

  skin('suit-torso', hips, [
    [-.235, .015, .04, .014], [-.18, .19, .145], [-.085, .30, .207, -.012],
    [.07, .315, .218, -.015], [.23, .279, .200], [.38, .3, .216],
    [.56, .363, .244], [.73, .432, .255], [.88, .471, .255, -.013],
    [1.01, .463, .224, -.018], [1.095, .345, .18, -.019],
    [1.16, .195, .137, -.011], [1.22, .127, .110, -.013], [1.28, .116, .102, -.009], [1.33, .085, .08, .008],
  ], (y, a) => y < .34 ? [hips, waist, soft(y, .05, .31)] : y < 1.17
    ? [waist, chest, soft(y, .35, .68)] : [chest, head, soft(y, 1.17, 1.335) * (.8 + .2 * Math.cos(a))],
  104, (y, a) => {
    const angle = Math.abs(a);
    const front = Math.max(0, Math.cos(a)), back = Math.max(0, -Math.cos(a));
    const neckline = 1.16 - .118 * front ** 3 - .038 * back ** 2;
    const point = .105 * clamp((Math.hypot(angle, .05) - .05) / .8, 0, 1);
    const wing = .779 + point + .080 * soft(angle, .4, 1.15) - .222 * oval(angle, 1.63, .43) + .058 * back ** 2;
    const collar = Math.min(neckline - y, y - wing);
    const briefs = .19 - .155 * front ** 3 - .063 * back ** 2 - y;
    return Math.max(collar, briefs);
  }, (x, y, z, a) => {
    const front = Math.max(0, Math.cos(a)), back = Math.max(0, -Math.cos(a));
    const pec = .060 * oval(Math.abs(x), .201, .152) * oval(y, .866, .160);
    const abdomen = .018 * oval(x, 0, .20) * oval(y, .46, .24);
    const shoulder = .022 * oval(y, .97, .13) * Math.sin(a) ** 4;
    const blades = .033 * oval(Math.abs(x), .23, .13) * oval(y, .85, .21);
    const zipper = .061 * back ** 95 * soft(y, .32, .61) * (1 - .50 * soft(y, 1.17, 1.31));
    return [x + Math.sin(a) * shoulder, y, z + front * (pec + abdomen) - back * blades - zipper];
  });

  const armRings: Ring[] = [
    [-1.094, .043, .026], [-1.02, .066, .056], [-.91, .083, .068],
    [-.77, .108, .091, .006], [-.67, .118, .103, .004], [-.56, .105, .093, -.005],
    [-.45, .114, .103], [-.33, .132, .127, .014], [-.19, .149, .146, .004],
    [-.08, .153, .153, -.008], [.015, .148, .139, -.014], [.085, .107, .106], [.128, .047, .055], [.146, .001, .001],
  ];
  for (const [shoulder, elbow, hand] of arms) {
    const side = Math.sign(shoulder.position.x);
    skin('suit-arm', shoulder, armRings, (y, a) => {
      if (y > -.07) return [shoulder, chest, soft(y, -.07, .14) * (.63 - .32 * side * Math.sin(a))];
      return y > -.9 ? [elbow, shoulder, soft(y, -.69, -.43)] : [hand, elbow, soft(y, -1.09, -.98)];
    }, 72, undefined, (x, y, z) => [x - side * .105 * soft(y, .015, .146), y, z]);
  }

  const legRings: Ring[] = [
    [-1.99, .015, .025, .065], [-1.983, .093, .179, .087], [-1.955, .113, .204, .089],
    [-1.912, .107, .198, .087], [-1.865, .097, .146, .047], [-1.81, .088, .105, .004],
    [-1.73, .082, .091, -.012], [-1.61, .088, .096, -.026], [-1.43, .121, .123, -.029],
    [-1.26, .139, .138, -.025], [-1.10, .124, .115, -.005], [-.94, .103, .105, .018],
    [-.80, .119, .122, .013], [-.63, .145, .148, .013], [-.43, .171, .172, .003],
    [-.22, .183, .188, -.015], [-.04, .178, .173, -.028], [.08, .129, .125, -.018], [.13, .014, .018],
  ];
  for (const [thigh, knee, ankle] of legs) {
    // Each leg has a mirrored outer stripe. The boot V is painted across
    // the knee and the toe, instep and heel are sections of the same surface.
    const s = Math.sign(thigh.position.x);
    skin('suit-leg', thigh, legRings, y => y < -1.54
      ? [ankle, knee, soft(y, -1.94, -1.695)] : [knee, thigh, soft(y, -1.10, -.75)], 120, (y, a) => {
      const outer = Math.cos(a - s * 1.32);
      const top = -1.14 - .065 * Math.max(0, Math.cos(a)) ** 9 + .04 * Math.sin(s * a);
      const blade = Math.min(y + .77, outer - lerp(.31, .998, soft(-y, .12, .77)));
      const hip = y + .18 + .09 * outer;
      return Math.max(top - y, blade, hip);
    }, (x, y, z, a) => {
      const heel = Math.max(0, -Math.cos(a));
      return [x, y, z - heel ** 12 * .009 * oval(y, -1.63, .19)];
    });
  }
}

type MaskMaterials = {
  silver: THREE.MeshPhysicalMaterial; visor: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
};

export function sculptMask(head: THREE.Object3D, m: MaskMaterials) {
  const rings: Ring[] = [
    [-.026, .045, .102, .033], [-.012, .087, .136, .028], [.026, .111, .152, .026],
    [.073, .137, .159, .019], [.127, .162, .170, .008], [.185, .181, .176, -.002],
    [.244, .184, .184, -.007], [.31, .175, .185, -.013], [.373, .147, .166, -.017],
    [.426, .110, .133, -.017], [.464, .063, .091, -.016], [.484, .003, .005, -.014],
  ];
  const section = profile(rings);
  const faceZ = (x: number, y: number, c: number) => {
    const noseWidth = lerp(.020, .028, soft(y, .14, .30));
    const crest = (.054 * oval(y, .179, .069) + .020 * oval(y, .304, .093)) * oval(x, 0, noseWidth);
    const cheeks = .021 * oval(Math.abs(x), .114, .05) * oval(y, .151, .060);
    const chin = .020 * oval(y, .032, .045) * Math.exp(-((x / .080) ** 4));
    const mouthBed = .013 * oval(x, 0, .084) * oval(y, .092, .033);
    return c * (crest + cheeks + chin + mouthBed);
  };
  const at = (x: number, y: number) => {
    const [w, d, z] = section(y);
    const c = Math.sqrt(Math.max(0, 1 - (x / w) ** 2));
    return z + d * c + faceZ(x, y, c);
  };
  const mask = shell(surface(rings, (x, y, z, a) => [x, y, z + faceZ(x, y, Math.max(0, Math.cos(a)))]),
    rings[0][0], rings[rings.length - 1][0], 108, 100);
  mesh(mask, m.silver, head).name = 'sculpted-mask';

  // A tapered web with a convex cross-section, recessed into the mask along its base.
  const ridge = new THREE.CatmullRomCurve3([
    V(0, .274, .194), V(0, .346, .178), V(0, .426, .130), V(0, .482, .060),
    V(0, .486, -.042), V(0, .444, -.125), V(0, .361, -.186), V(0, .246, -.194), V(0, .103, -.158), V(0, -.005, -.107),
  ]);
  const crest = shell((t, a) => {
    const p = ridge.getPoint(t), d = ridge.getTangent(t);
    const bump = Math.sin(PI * t) ** .65;
    const width = .002 + .019 * bump;
    const radius = .003 + (.037 - .018 * soft(t, .55, 1)) * bump;
    return [Math.sin(a) * width, p.y + d.z * Math.cos(a) * radius, p.z - d.y * Math.cos(a) * radius];
  }, 0, 1, 58, 24);
  // This surface follows a descending spine, so reverse the shell winding.
  const faces = crest.index!.array;
  for (let i = 0; i < faces.length; i += 3) [faces[i + 1], faces[i + 2]] = [faces[i + 2], faces[i + 1]];
  crest.computeVertexNormals();
  mesh(crest, m.silver, head).name = 'swept-crest';

  const ledge = new THREE.MeshPhysicalMaterial({
    color: '#9da6af', metalness: .53, roughness: .36, clearcoat: .18,
  });
  for (const s of [-1, 1]) {
    const eye = new THREE.Shape();
    eye.moveTo(-.077, -.009);
    eye.bezierCurveTo(-.055, -.061, .019, -.058, .056, -.025);
    eye.bezierCurveTo(.076, -.009, .082, .015, .076, .026);
    eye.bezierCurveTo(.059, .061, .014, .058, -.026, .035);
    eye.bezierCurveTo(-.054, .021, -.076, .006, -.077, -.009);
    const angle = .343;
    const eyePoint = (x: number, y: number, lift: number): XYZ => {
      const dx = x * Math.cos(angle) - y * Math.sin(angle);
      const dy = x * Math.sin(angle) + y * Math.cos(angle);
      const fx = s * (.097 + dx), fy = .230 + dy;
      return [fx, fy, at(fx, fy) + lift];
    };
    const lens = relief(eye, (x, y, r) => eyePoint(x, y, .004 + .024 * (1 - r ** 2)), s);
    mesh(lens, m.visor, head, undefined, undefined, undefined, false).name = 'compound-eye';
    const rim = relief(eye, (x, y, r) => eyePoint(x * 1.048, y * 1.068, .002 + .005 * (1 - r)), s);
    mesh(rim, ledge, head, undefined, undefined, undefined, false).name = 'lens-seat';
    mesh(new THREE.SphereGeometry(.0042, 12, 8), m.dark, head, eyePoint(-.038, -.026, .019), [0, 0, 0], [1, .81, .45], false);
    const ear = grp(head, [s * .169, .203, -.042], [0, s * PI / 2, -s * .12]);
    mesh(ext([[-.042, -.093], [.03, -.098], [.047, .066], [.02, .113], [-.03, .09]], .023, .008, 3), m.silver, ear);
    mesh(ext([[-.022, -.067], [.016, -.073], [.023, .057], [.008, .078], [-.019, .062]], .01, .005, 3), ledge, ear, [0, 0, .018]);
    for (const y of [-.027, -.005, .017, .039]) {
      mesh(ext([[-.013, -.004], [.012, -.004], [.012, .004], [-.013, .004]], .002, .002), m.silver, ear, [0, y, .026]);
    }
  }
  const smile = (x: number) => .087 + 2.5 * x ** 2;
  for (const upper of [true, false]) {
    const lip = new THREE.Shape();
    const span = .070;
    lip.moveTo(-span, 0);
    lip.bezierCurveTo(-.033, upper ? .001 : -.014, .033, upper ? .001 : -.014, span, 0);
    lip.bezierCurveTo(.031, upper ? .014 : -.001, -.031, upper ? .014 : -.001, -span, 0);
    const geo = relief(lip, (x, y, r) => {
      const h = smile(x) + y;
      return [x, h, at(x, h) + .0005 + .008 * (1 - r ** 2)];
    }, 1, upper ? .005 : -.006);
    mesh(geo, m.silver, head).name = upper ? 'upper-lip' : 'lower-lip';
  }
}

// Convex radial patch following the host surface, with no flat backs or rims
// above the sculpt. Its outline can be an asymmetric Bézier curve.
function relief(outline: THREE.Shape, point: (x: number, y: number, r: number) => XYZ,
  mirror: number, centerY = 0) {
  const edge = outline.getSpacedPoints(64).slice(0, -1);
  const positions = [...point(0, centerY, 0)], indices: number[] = [], rings = 14;
  const uv = [.5, .5 + centerY * 8];
  const forward = THREE.ShapeUtils.isClockWise(edge) !== (mirror > 0);
  const tri = (a: number, b: number, c: number) => indices.push(a, forward ? b : c, forward ? c : b);
  for (let j = 1; j <= rings; j++) for (let i = 0; i < edge.length; i++) {
    const r = j / rings, { x, y } = edge[i];
    const px = r * x, py = lerp(centerY, y, r);
    positions.push(...point(px, py, r));
    uv.push(.5 + px * 6, .5 + py * 8);
    const a = 1 + (j - 1) * edge.length + i, b = 1 + (j - 1) * edge.length + (i + 1) % edge.length;
    if (j === 1) tri(0, a, b);
    else { tri(a - edge.length, a, b); tri(a - edge.length, b, b - edge.length); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function sculptHands(parent: THREE.Object3D, silver: THREE.MeshPhysicalMaterial, s: number) {
  const make = (rings: Ring[]) => shell(surface(rings), rings[0][0], rings[rings.length - 1][0], 24, 22);
  const fist = grp(parent, undefined, undefined, 'fist');
  const palm = grp(parent, undefined, undefined, 'palm');
  mesh(make([[-.221, .004, .005, .010], [-.218, .027, .026, .014], [-.213, .050, .044, .016],
    [-.202, .075, .062, .016], [-.16, .094, .077, .011],
    [-.08, .085, .076], [-.017, .066, .057], [.035, .049, .043]]), silver, fist).name = 'closed-palm';
  mesh(make([[-.184, .055, .015], [-.156, .076, .031], [-.105, .084, .042],
    [-.046, .076, .047], [.038, .057, .046]]), silver, palm).name = 'open-palm';
  for (let i = 0; i < 4; i++) {
    const length = [.137, .169, .161, .126][i], x = s * ((i - 1.5) * .039);
    mesh(make([[-length, .002, .002], [-length + .010, .013, .014],
      [-length + .030, .017, .016], [-length * .54, .018, .018], [-.013, .021, .019], [.025, .017, .018]]),
    silver, palm, [x, -.164, .003], [.025 + i * .012, 0, s * (.007 * i - .012)]).name = 'extended-finger';
    mesh(make([[-.071, .005, .007], [-.053, .021, .028, .005], [-.026, .024, .031],
      [.007, .021, .024, -.009], [.029, .009, .014]]),
    silver, fist, [x, -.190 + .012 * Math.abs(i - 1.3), .058], [-1.03, 0, s * (i - 1.6) * .054]).name = 'folded-finger';
  }
  const thumb = make([[-.10, .004, .006], [-.084, .016, .017], [-.044, .022, .021], [.008, .025, .025], [.04, .016, .019]]);
  mesh(thumb, silver, palm, [-s * .062, -.076, .024], [-.16, s * .25, -s * .50]).name = 'extended-thumb';
  mesh(thumb.clone(), silver, fist, [-s * .057, -.101, .083], [-.46, 0, s * .95]).name = 'folded-thumb';
  palm.visible = false;
  return { fist, palm };
}
