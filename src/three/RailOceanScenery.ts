import * as THREE from 'three';
import { railPoint, railTangent } from './RailOceanTrack';

type Point = [x: number, y: number, z: number];
type Coast = [x: number, z: number];
const { sin, cos, PI } = Math;
const land = .84;
const ivory = 0xfff6d9, milk = 0xf7ffff, slate = 0x344a62, glass = 0x327994;
const tomato = 0xe64736, rust = 0xc65a3d, gold = 0xffb630, turf = 0x96c963;
const foam = 0xe4fffa;
const yUp = (a: Point, h: number): Point => [a[0], a[1]+h, a[2]];

// Hand-painted lighting: warm upper planes, cool rock cuts and contact shadows.
// One non-indexed vertex-colour mesh per moving part, no runtime shadow map,
// textures, per-object scene graph, or second context.
class Paint {
  private xyz: number[] = [];
  private rgb: number[] = [];
  private inks = new Map<number, THREE.Color>();

  private vertex(p: Point, c: number, gain: number) {
    let ink = this.inks.get(c);
    if (!ink) this.inks.set(c, ink = new THREE.Color(c));
    this.xyz.push(...p);
    this.rgb.push(ink.r*gain, ink.g*gain, ink.b*gain);
  }
  tri(a: Point, b: Point, c: Point, ink: number, gain = 1) {
    this.vertex(a, ink, gain); this.vertex(b, ink, gain); this.vertex(c, ink, gain);
  }
  face(a: Point, b: Point, c: Point, d: Point, ink: number, gain = 1) {
    this.tri(a,b,c,ink,gain); this.tri(a,c,d,ink,gain);
  }
  band(a: Point, b: Point, c: Point, d: Point, near: number, far: number) {
    this.vertex(a, near, 1); this.vertex(b, near, 1); this.vertex(c, far, 1);
    this.vertex(c, far, 1); this.vertex(d, far, 1); this.vertex(a, near, 1);
  }
  box(x: number, bottom: number, z: number, w: number, h: number, d: number, ink: number, angle = 0) {
    const a = w*.5*cos(angle), b = w*.5*sin(angle), e = -d*.5*sin(angle), f = d*.5*cos(angle);
    const foot: Point[] = [[x-a-e,bottom,z-b-f],[x+a-e,bottom,z+b-f],[x+a+e,bottom,z+b+f],[x-a+e,bottom,z-b+f]];
    const top = foot.map(p => yUp(p,h));
    for (let i=0; i<4; i++) {
      const j = (i+1)%4;
      this.face(foot[i],foot[j],top[j],top[i],ink,[.8,.54,.77,.95][i]);
    }
    this.face(top[0],top[1],top[2],top[3],ink);
    this.face(foot[0],foot[1],foot[2],foot[3],ink,.44);
  }
  // Tapered posts, stones, foliage, and the lighthouse lens.
  drum(x: number, base: number, z: number, r: number, top: number, h: number, ink: number, n = 8, depth = 1) {
    const at = (i:number, radius:number, y:number): Point =>
      [x+cos(i*2*PI/n)*radius,y,z+sin(i*2*PI/n)*radius*depth];
    for (let i=0; i<n; i++) {
      const a = at(i,r,base), b = at(i+1,r,base), c = at(i+1,top,base+h), d = at(i,top,base+h);
      const light = .77-.24*cos((i+.5)*2*PI/n-.35);
      if (top) {
        this.face(a,b,c,d,ink,light);
        this.tri([x,base+h,z],c,d,ink);
      } else this.tri(a,b,c,ink,light);
    }
  }
  // Square-section struts between arbitrary 3D endpoints.
  beam(a: Point, b: Point, w: number, h: number, ink: number) {
    const v = new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    const u = new THREE.Vector3(-v.z,0,v.x);
    if (u.lengthSq() < .0001) u.set(1,0,0);
    u.normalize();
    const up = new THREE.Vector3().crossVectors(u,v).normalize().multiplyScalar(.5*h);
    u.multiplyScalar(.5*w);
    const corners = (origin: Point) => [[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j]):Point => [
      origin[0]+u.x*i+up.x*j,origin[1]+u.y*i+up.y*j,origin[2]+u.z*i+up.z*j
    ]);
    const p = corners(a), q = corners(b);
    for (let i=0; i<4; i++) {
      const j = (i+1)%4;
      this.face(p[i],q[i],q[j],p[j],ink,[1,.69,.45,.85][i]);
    }
    this.face(p[0],p[1],p[2],p[3],ink,.86);
    this.face(q[0],q[1],q[2],q[3],ink,.75);
  }
  attach(root: THREE.Group, name: string) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz,3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb,3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors:true, side:THREE.DoubleSide, toneMapped:false, fog:false
    }));
    mesh.name = name;
    root.add(mesh);
    return mesh;
  }
}

// A real, fixed coastline. The vertices describe bays and terraces in world
// metres; the branch and viewport never enter the shoreline or town layout.
function headland(p: Paint, vertices: Coast[], level = land, green = turf) {
  const n = vertices.length;
  const shape = vertices.map(([x,z]) => new THREE.Vector2(x,z));
  if (THREE.ShapeUtils.isClockWise(shape)) shape.reverse();
  const rings = shape.map((v,i) => {
    const noise = .5+.5*sin(123.4*i);
    const left = v.clone().sub(shape[(i+n-1)%n]).normalize();
    const right = shape[(i+1)%n].clone().sub(v).normalize();
    const tangent = left.add(right).normalize();
    const at = (d:number,y:number):Point => [v.x+d*tangent.y,y,v.y-d*tangent.x];
    return [
      at(0,level), at(.12,level-.1), at(.15+noise*.18,level*.56),
      at(.36+noise*.18,-.08), at(.48+noise*.23,.045),
      at(.64+noise*.31,.043), at(1.15+noise*.62,.024), at(2.3+noise*.9,.009)
    ];
  });
  for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(shape,[])) {
    p.tri(rings[a][0],rings[b][0],rings[c][0],green);
  }
  rings.forEach((v,i) => {
    const w = rings[(i+1)%n];
    const shadow = .8+.13*cos(i*3.8);
    p.face(v[0],w[0],w[1],v[1],0xb0ce60);
    p.face(v[1],w[1],w[2],v[2],0xc49a69,shadow);
    p.tri(v[2],w[2],w[3],0x8e8080,shadow);
    p.tri(w[3],v[2],v[3],0x715f60,shadow);
    p.face(v[3],w[3],w[4],v[4],0x3baca9);
    p.face(v[4],w[4],w[5],v[5],i%3 === 1 ? 0x94f1dc : foam);
    p.band(v[5],w[5],w[6],v[6],0x62e2c8,0x37c9be);
    p.band(v[6],w[6],w[7],v[7],0x37c9be,0x18adc0);
  });
}

function bay(p: Paint, glints: Paint) {
  // Deeper indigo offshore, shallower jade in the port.
  const stripes = [[-110,0x075586],[-30,0x0c83b7],[-14,0x13a7bc],
    [7,0x1cb5c3],[17,0x16abc0],[34,0x097bb0],[110,0x085a8a]];
  for (let i=1; i<stripes.length; i++) {
    const [z,c] = stripes[i-1], [z2,c2] = stripes[i];
    p.band([-110,0,z],[110,0,z],[110,0,z2],[-110,0,z2],c,c2);
  }
  // Short, broken brush strokes, not a full-screen animated shader.
  for (let i=0; i<222; i++) {
    const x = (i*29.5+2*sin(i*4.23))%58-29, z = (i*23.13+3*sin(i))%56-28;
    const len = .32+.2*(i%5), y = .056;
    const col = i%5 ? 0x66d9dc : 0xd5fef5;
    glints.face([x,y,z],[x+len*.28,y,z-.075],[x+len,y,z-.04],[x+len*.6,y,z+.065],col);
  }
  // Fishing port, west cape, east cape, and the lighthouse peninsula.
  headland(p, [[-20,17],[-21,14],[-19.6,10.6],[-17,9.2],[-12.7,9.2],[-11.8,10.1],
    [-5.9,10.1],[-4.2,9.7],[-2.5,10.5],[-1.9,12],[-.8,12.8],[-.65,15.1],
    [-2.1,16.2],[-5.8,16.3],[-8,17.7],[-12.3,17.2],[-14,18.4],[-17.1,18.6]]);
  headland(p, [[-20,1.5],[-19,-4],[-20.6,-7],[-18.8,-12.6],[-15.2,-16],[-10,-18],
    [-6.2,-17.5],[-3,-18.4],[1,-17.4],[4,-19],[8.6,-18.8],[10.3,-17.4],
    [10.9,-14.5],[9,-12.2],[6.3,-11],[1.4,-11.15],[-1.4,-10.2],[-4,-10.7],
    [-6.5,-9.7],[-7.2,-8.78],[-9.5,-8.05],[-11.8,-6.4],[-11,-3.7],[-8.6,-2.6],
    [-6.3,-1.6],[-3.1,-3.4],[-1.7,-3.6],[-1.7,4.9],[-4.6,4.65],
    [-7.3,3],[-10.2,3.2],[-13.6,2.1],[-15.7,3.2],[-18,3.4]]);
  headland(p, [[1.7,-3.6],[3.7,-3.4],[5.3,-1.3],[9.5,-1.5],[13.4,-.75],
    [16.8,2.3],[16.1,5.6],[17.6,7.8],[17.3,11.7],[15.1,14.8],[12,16.4],
    [9.3,16.2],[8.6,14.4],[7.8,12.8],[6.65,10],[6.28,6.3],[5.75,4.25],[3.4,5.4],[1.7,4.9]],land,0xa6ce69);
  // Tiny breakwaters beyond the main silhouette.
  headland(p, [[14,-11],[15.4,-13.3],[17.4,-13.5],[19,-12],[18.4,-10.4],[15.5,-10]],.62);
  headland(p, [[-23,8.4],[-24,5.8],[-22.5,5.2],[-20.9,6.9]],.55);
}

// A cross-section follows the exact laying curve, including its grade. Positive
// lateral is south (towards the viewer) on the eastbound straight.
function section(t: number) {
  const o = railPoint(t), dir = railTangent(t).setY(0).normalize();
  return (lateral: number, up: number, along = 0): Point => [
    o.x-dir.z*lateral+dir.x*along, o.y+up, o.z+dir.x*lateral+dir.z*along
  ];
}

function bridges(p: Paint) {
  function deck(a: number, b: number, suspension: boolean) {
    const n = suspension ? 30 : 16;
    const half = suspension ? 1.49 : 1.34;
    for (let i=0; i<n; i++) {
      const v = section(a+(b-a)*i/n), w = section(a+(b-a)*(i+1)/n);
      p.face(v(-half,-.4),v(half,-.4),w(half,-.4),w(-half,-.4),0xc4d3c9);
      p.face(v(-half,-.63),v(half,-.63),w(half,-.63),w(-half,-.63),slate);
      for (const s of [-1,1]) {
        const e = s*half;
        p.face(v(e,-.41),w(e,-.41),w(e,-.63),v(e,-.63),0x677e8a);
        p.face(v(e,-.39),w(e,-.39),w(e,-.5),v(e,-.5),milk);
        p.beam(v(e,-.29),w(e,-.29),.13,.22,0xd4e5e1);
        p.beam(v(e,.096),w(e,.096),.062,.068,ivory);
        if (i%2 === 0) p.beam(v(e,-.27),v(e,.115),.08,.08,slate);
      }
      if (suspension) {
        const shadow = ([x,,z]: Point):Point => [x+.34,.068,z+.53];
        p.face(shadow(v(-half,0)),shadow(v(half,0)),shadow(w(half,0)),shadow(w(-half,0)),0x13849e);
      }
    }
  }
  deck(2.76,4.97,true);
  deck(9.22,10.78,false);
  // Each white pylon lands on an individual waterline caisson. The centre
  // of the channel stays open for the launch that passes under the deck.
  const west = 3.14, east = 4.636;
  for (const t of [west,east]) {
    const at = section(t);
    for (const s of [-1,1]) {
      const [x,,z] = at(s*1.47,0);
      p.drum(x,.071,z,.76,.68,.052,0xa1f2e8,10,.8);
      p.drum(x,.12,z,.57,.53,.36,slate);
      p.drum(x,.46,z,.53,.5,.15,ivory);
      p.beam([x,.48,z],at(s*1.47,4.47),.31,.32,milk);
      p.beam(at(s*1.47,4.46),at(s*1.47,4.57),.34,.34,tomato);
      p.beam(at(s*1.47,4.56),at(s*1.47,4.7),.21,.21,ivory);
      p.beam(at(s*1.47,2.99),at(s*.84,3.88),.16,.16,0xd3e7e8);
    }
    p.beam(at(-1.65,3.87),at(1.65,3.87),.43,.32,milk);
    p.beam(at(-1.6,4.23),at(1.6,4.23),.3,.14,milk);
    p.beam(at(-1.65,-.67),at(1.65,-.67),.69,.26,0xb5cdd4);
  }
  for (const s of [-1,1]) {
    const at = (t:number,h:number) => section(t)(s*1.47,h);
    const sag = (f:number) => at(west+(east-west)*f,1.08+3.3*(2*f-1)**2);
    p.beam(at(2.7,0),sag(0),.116,.116,milk);
    p.beam(sag(1),at(4.95,0),.116,.116,milk);
    for (let i=0; i<14; i++) {
      p.beam(sag(i/14),sag((i+1)/14),.1,.1,milk);
      if (i%2) p.beam(sag(i/14),at(west+(east-west)*i/14,.06),.046,.046,ivory);
    }
  }
  // The sunken road is a cut in the terrain, not an asphalt stripe on the rail.
  p.box(0,.08,.65,3.49,.06,8.6,0x536275);
  for (const sign of [-1,1]) {
    p.box(1.65*sign,.08,.65,.25,.8,8.62,0xa1b2b0);
    p.box(1.31*sign,.143,.65,.08,.012,8.55,ivory);
    p.box(sign*2.05,.24,1,.78,.89,2.75,0x98adb3);
    p.box(sign*2.05,1.04,1,.94,.17,2.85,ivory);
    for (const z of [-3.42,4.62]) {
      p.box(sign*1.55,.82,z,.09,.72,.1,slate);
      p.box(sign*1.55,1.43,z,.32,.21,.1,gold);
    }
  }
  for (let i=0;i<8;i++) p.box(0,.147,i*1.09-3.2,.082,.008,.55,0xffedb2);
  p.box(0,.16,1.35,3.07,.015,2.78,0x3b4a60);
  // Two small delivery vans on opposite approaches.
  for (const [x,z,c] of [[-.72,3.68,gold],[.72,-1.8,tomato]]) {
    p.box(x+.07,.168,z+.1,.85,.018,1.57,0x364458);
    p.box(x,.24,z,.78,.32,1.4,c);
    p.box(x,.55,z,.72,.29,.92,slate);
    p.box(x,.81,z,.74,.06,.88,ivory);
    for (const s of [-1,1]) p.box(x+s*.24,.36,z+.7,.14,.095,.05,ivory);
  }
  // Stone walls/embankments at elevated approaches stop the ballast floating.
  for (const [a,b] of [[1.75,2.82],[4.91,5],[8.28,9.28],[10.72,11.7]]) {
    const n = 10;
    for (let i=0;i<n;i++) {
      const v = section(a+(b-a)*i/n), w = section(a+(b-a)*(i+1)/n);
      for (const s of [-1,1]) p.face(v(1.12*s,-.39),w(1.12*s,-.39),w(1.35*s,-.83),v(1.35*s,-.83),0x8b8379);
    }
  }
}

// A continuous open-ended vaulted tunnel swept over the curved section.
// The cut stone, arch lining and hillside are actual depth-writing geometry;
// the train is never faded or replaced with a billboard.
function tunnel(p: Paint) {
  const start = 14.35, end = 15.53, segments = 10, parts = 12;
  const crown = 1.9, r = 1.8;
  const arch = (i: number, radius: number):Coast => {
    const a = PI*i/parts;
    return [-radius*cos(a),crown+radius*sin(a)];
  };
  const inside: Coast[] = [[-r,-.5], ...Array.from({length:parts+1},(_,i)=>arch(i,r)), [r,-.5]];
  const stations = Array.from({length:segments+1},(_,i) => {
    const f = i/segments, rise = sin(PI*f);
    const at = section(start+(end-start)*f);
    const points: Coast[] = [
      [-3.25-rise*1.2,-.52],[-3.15-.44*rise,1.31],[-2.56-.7*rise,2.85],
      [-2.24-.19*rise,3.68],[-1.44-.4*rise,4.1+.62*rise],
      [-.29,4.35+.82*rise],[1.32+.12*rise,4.18+.38*rise],
      [2.2,3.64+.37*rise],[2.56+.21*rise,2.74],[2.8+.3*rise,1.37],[3.1+.23*rise,-.52]
    ];
    if (i && i<segments) points.forEach((v,j) => { v[1] += sin(13*i+7*j)*.19; });
    return { at, points };
  });

  for (let i=0; i<segments; i++) {
    const a = stations[i], b = stations[i+1];
    for (let j=1; j<inside.length; j++) {
      const u = inside[j-1], v = inside[j];
      p.face(a.at(...u),a.at(...v),b.at(...v),b.at(...u),i===0||i===segments-1 ? 0x384356:0x152439);
    }
    for (let j=1; j<a.points.length; j++) {
      const u=a.at(...a.points[j-1]), v=a.at(...a.points[j]), w=b.at(...b.points[j]), t=b.at(...b.points[j-1]);
      const ink = j>=4 && j<=7 ? (j>6 ? 0x76aa50 : 0x92bf56) :
        j===1 || j===10 ? 0x69656b : j%2 ? 0xa68c78 : 0x877672;
      p.tri(u,v,w,ink,.96+.085*cos(8*i+j));
      p.tri(u,w,t,ink,.87+.14*sin(i+9*j));
    }
  }
  for (const index of [0,segments]) {
    const { at, points } = stations[index];
    const dir = index ? 1 : -1;
    const cut = [...points, ...inside.slice().reverse()];
    const tris = THREE.ShapeUtils.triangulateShape(cut.map(([side,h]) => new THREE.Vector2(side,h)),[]);
    for (const [i,j,k] of tris) p.tri(at(...cut[i]),at(...cut[j]),at(...cut[k]),0x897765);
    const front = (i:number,radius:number) => at(...arch(i,radius),dir*.135);
    for (let i=0;i<parts;i++) {
      const a=front(i,r), b=front(i+1,r);
      const c=front(i+1,r+.38), d=front(i,r+.38);
      p.face(a,b,c,d,i%2 ? 0xf4daa8 : 0xe6c48a);
      p.face(a,b,at(...arch(i+1,r)),at(...arch(i,r)),0x72625c);
      p.face(c,d,at(...arch(i,r+.38)),at(...arch(i+1,r+.38)),0xa58d74);
    }
    for (const s of [-1,1]) {
      for (let i=0;i<5;i++) {
        const h = -.4+i*.46;
        p.face(at(s*r,h,dir*.14),at(s*r,h+.46,dir*.14),at(s*(r+.38),h+.46,dir*.14),at(s*(r+.38),h,dir*.14),
          i%2 ? 0xe2c48f : 0xf8dfb3);
      }
      p.beam(at(s*1.72,1.8,dir*.18),at(s*2.27,1.8,dir*.18),.3,.19,ivory);
      p.beam(at(s*1.63,1.49,dir*.04),at(s*1.84,1.49,dir*.04),.3,.33,gold);
    }
    p.beam(at(-.22,3.9,dir*.13),at(.22,3.9,dir*.13),.2,.55,ivory);
  }
}

function pine(p: Paint, x:number, z:number, size:number, y = land) {
  flat(p,x+.31*size,y+.016,z+.22*size,size*.79,size*.58,0x6b9e54);
  p.drum(x,y,z,.1*size,.086*size,.65*size,0x77503b,5);
  p.drum(x,y+.39*size,z,.63*size,0,1.23*size,0x267960,7);
  p.drum(x,y+.85*size,z,.52*size,0,1.14*size,0x3d9864,7);
  p.drum(x,y+1.26*size,z,.36*size,0,1.01*size,0x68b45b,7);
}

function rocksAndTrees(p: Paint) {
  for (const [x,z,s] of [
    [-19.7,14.4,1.2],[-18.4,12.7,.96],[-18.8,11.45,.8],[-15.4,17.5,.62],[-9.1,16.8,.7],
    [-5.4,11.16,.79],[-3.34,11.1,1.1],[-2.52,11.7,.67],[10.37,15.89,.39],[12.3,15.63,.49],
    [16.77,10.6,.87],[16.5,8.64,1.04],[11.52,6.66,.63],[11.72,7.85,.83],[11.59,9.24,.5],
    [15.35,3.12,1.11],[14.32,2.09,.84],[4.93,3.64,.46],[3.04,4.02,.65],[3.3,-2.17,.74],
    [-3.4,-2.02,.83],[-4.63,-1.77,.75],[-8.23,2.48,.53],[-9.55,2.24,.7],
    [-13,1.12,.77],[-18.51,1.84,.66],[-17.74,-2.1,1.36],[-18.8,-6.72,1.22],
    [-17.13,-7.88,1.16],[-18.19,-9.07,.87],[-17.55,-10.9,1.04],[-16.64,-11.88,1.22],
    [-14.46,-14.4,1.48],[-13.42,-15.02,1.16],[-7.18,-16.61,1.23],[-5.94,-15.88,.94],
    [-3.88,-16.89,.97],[-2.72,-16.74,1.16],[-2.96,-15.64,.67],[1.13,-16.55,.74],
    [9.64,-15.26,.52],[9.18,-14.15,.75],[15.83,-11.93,.94],[16.9,-12.72,1.16]
  ]) pine(p,x,z,s,x>14 && z<0 ? .62:land);
  // Broken rock shelves, each with the same wet dark waterline.
  for (const [x,z,r] of [
    [-20.2,10,.66],[-15.16,8.03,.42],[-3.52,9.1,.44],[-2.2,9.52,.32],[-.17,16.5,.61],
    [7.06,16.26,.53],[8.53,17.68,.38],[17.7,13.52,.84],[18.52,12.62,.46],
    [16.73,5.26,.56],[18.11,5.78,.4],[6.03,7.02,.4],[6.17,8.92,.34],
    [-7.5,3.85,.52],[-8.35,3.74,.31],[-11.41,3.75,.7],[-11.89,4.27,.3],
    [-9.51,-4.08,.71],[-9.47,-6.4,.51],[-8.51,-6.8,.44],[-5.72,-9.1,.63],
    [-.76,-9.67,.39],[9.45,-11.4,.84],[10.68,-12.37,.42],[13.77,-12.66,.39]
  ]) {
    p.drum(x,.071,z,r*1.24,r*1.21,.014,0xa9f6dd,7,.8);
    p.drum(x,.085,z,r,r*.8,r*.4,0x526477,7,.78);
    p.drum(x,.085+r*.39,z,r*.8,r*.51,r*.68,0x8b847c,7,.78);
  }
}

function house(p: Paint, x: number, z: number, w: number, d: number, h: number, roof: number, shed = false) {
  const base = land+.025, eave = base+h, ridge = eave + d*.36;
  p.box(x+.41,land+.006,z+.27,w+.18,.013,d+.19,0x779d54);
  p.box(x,base,z,w,h,d,ivory);
  p.box(x,base,z,w+.05,.2,d+.05,0x948272);
  p.box(x,eave-.15,z,w+.12,.16,d+.1,slate);
  for (const s of [-1,1]) {
    const xend=x+s*w*.5, zend=z+s*d*.5;
    p.tri([xend,eave,z-d*.5],[xend,ridge,z],[xend,eave,z+d*.5],ivory,s>0?.72:.91);
    const ex = w*.5+.15;
    p.face([x-ex,ridge,z],[x+ex,ridge,z],[x+ex,eave-.03,z+s*(d*.5+.14)],[x-ex,eave-.03,z+s*(d*.5+.14)],
      roof,s>0?.78:1);
    if (shed) {
      const bays = Math.max(2,Math.floor(w/1.22));
      for (let i=0;i<bays;i++) {
        const bay = x+w*((i+.5)/bays-.5);
        p.box(bay,base+.04,zend,w/bays-.24,h*.73,.065,slate);
        p.box(bay,base+h*.49,zend,w/bays-.31,.14,.093,0x7fb8c5);
      }
    } else {
      p.box(x-w*.17,base,zend,w*.21,h*.66,.068,slate);
      p.box(x+w*.21,base+h*.29,zend,w*.28,h*.34,.092,glass);
      p.box(x+w*.21,base+h*.28,zend,w*.33,.071,.12,milk);
    }
    p.box(xend,base+h*.34,z,.09,h*.32,d*.55,glass);
    p.box(xend,base+h*.33,z,.12,.061,d*.62,milk);
    p.box(xend,base+h*.34,z,.117,h*.32,.065,ivory);
  }
  p.box(x,ridge-.048,z,w+.36,.095,.14,roof);
  if (!shed) p.box(x+w*.29,eave+.09,z-d*.21,.28,d*.33,.28,0xa96952);
}

function harbour(p: Paint) {
  // A sheltered fishing port rather than scatter: seawall, wharf, bollards,
  // fish market, storehouses, the red passenger station and a marked platform.
  p.box(-10.08,.03,9.39,10.57,.837,2.6,0xcfb894);
  p.box(-10.08,.6,8.13,10.64,.31,.24,ivory);
  for (let i=0;i<8;i++) {
    const x = -14.94+i*1.38;
    p.box(x,.04,7.96,.23,.75,.23,0x5f5148);
    p.drum(x,.869,8.34,.083,.092,.2,slate,6);
  }
  for (const x of [-12.37,-7.22]) {
    p.box(x,.07,6.81,.87,.56,2.96,0x895b47);
    for (let i=0;i<9;i++) p.box(x,.63,5.5+i*.317,.95,.06,.29,0xe5be7a);
  }
  p.box(-15.02,.84,12.36,5.2,.28,1.06,0xa4a296);
  p.box(-15.02,1.121,12.78,5.11,.023,.115,0xffd553);
  house(p,-15.32,10.81,3.33,1.84,1.37,tomato);
  house(p,-11.42,11.05,2.76,1.52,1.25,0x4f8597,true);
  house(p,-8.21,11.12,2.7,1.42,1.17,rust,true);
  // Small platform roof, clock and signal are distinct even without text.
  for (const x of [-16.43,-14.16]) p.box(x,1.11,12.48,.105,1.28,.105,slate);
  p.box(-15.3,2.36,12.22,3.14,.13,1.02,0xe65b39);
  p.box(-15.3,2.39,12.73,3.14,.095,.072,ivory);
  p.box(-15.3,2.47,12.27,.64,.62,.22,slate);
  p.box(-15.3,2.54,12.395,.51,.48,.055,ivory);
  p.box(-15.3,2.76,12.439,.048,.19,.04,slate);
  p.box(-15.21,2.73,12.439,.19,.05,.04,slate);
  for (const [x,z,c] of [[-13.71,9.07,0xcb714b],[-13,9.07,0x589eab],[-8,9.05,gold],[-7.26,9.05,0x599a86],[-6.97,9.65,0xc57c53]]) {
    p.box(x,.87,z,.62,.49,.54,c);
    p.box(x,1.36,z,.096,.014,.54,ivory);
  }
  // Cape stop and a small service village near the western bend.
  p.box(10.22,.83,.09,3.47,.24,1.03,0xc7b99f);
  p.box(10.22,1.072,.53,3.43,.02,.091,gold);
  house(p,10.98,-.37,2.3,1.26,1.08,0x258b96);
  house(p,-16.8,.54,2.43,1.75,1.17,0xcf684a);
  house(p,-16.79,-4.75,1.96,1.77,1.31,0x297c8a);
}

function lighthouse(p: Paint) {
  const x = 7.52, z = -16.26;
  p.box(4.2,land,-14.69,4.75,.27,1,0xcac1a8);
  p.box(4.2,1.11,-14.27,4.77,.03,.11,gold);
  p.box(5.29,land+.007,-15.4,3.6,.022,1.21,0xdabf8a);
  house(p,3.48,-16.27,2.51,1.9,1.14,tomato);
  p.drum(x+.4,land+.02,z+.42,1.58,1.58,.01,0x789857,12,.82);
  p.drum(x,land,z,1.38,1.24,.34,0x869694,12);
  p.drum(x,1.18,z,1.25,1.18,.17,ivory,12);
  p.drum(x,1.35,z,.95,.92,.22,slate,12);
  for (let i=0;i<5;i++) {
    p.drum(x,1.57+i*.701,z,.89-i*.058,.89-(i+1)*.058,.701,i%2===0 ? milk:tomato,12);
  }
  p.box(x,1.45,z+.845,.45,.77,.09,slate);
  p.box(x,1.53,z+.901,.34,.61,.066,0x23879c);
  for (const [h,r] of [[3.1,.74],[4.52,.64]]) {
    p.box(x,h,z+r,.22,.31,.07,slate);
    p.box(x+r,h,z,.07,.31,.22,slate);
  }
  p.drum(x,5.05,z,.68,.94,.18,slate,12);
  p.drum(x,5.23,z,1.01,1.01,.13,ivory,12);
  p.drum(x,5.36,z,.54,.54,.79,0xffda74,12);
  for (let i=0;i<8;i++) {
    const a=i*PI/4;
    p.drum(x+cos(a)*.54,5.36,z+sin(a)*.54,.049,.049,.78,slate,5);
    const post: Point = [x+cos(a)*.94,5.69,z+sin(a)*.94];
    p.beam(yUp(post,-.34),post,.046,.046,slate);
    p.beam(post,[x+cos(a+PI/4)*.94,5.69,z+sin(a+PI/4)*.94],.05,.05,slate);
  }
  p.drum(x,6.11,z,.71,.71,.13,slate,12);
  p.drum(x,6.24,z,.74,.095,.43,tomato,12);
  p.drum(x,6.67,z,.1,.085,.25,slate,8);
}

function boat(p: Paint, x:number, z:number, size:number, hull:number, sail:boolean) {
  // Keel on the X axis; the bow points to +X.
  function at(u:number,y:number,v:number):Point { return [x+size*u,size*y,z+size*v]; }
  const outline: Coast[] = [[-1.18,-.32],[-.92,-.45],[.54,-.45],[1.34,0],[.54,.45],[-.92,.45],[-1.18,.32]];
  const rings = [[.8,.04],[.94,.18],[1,.39]] as const;
  for (let i=0;i<outline.length;i++) {
    const [u,v] = outline[i], [s,t] = outline[(i+1)%outline.length];
    for (const j of [0,1]) {
      const [a,y] = rings[j], [b,h] = rings[j+1];
      p.face(at(u*a,y,v*a),at(s*a,y,t*a),at(s*b,h,t*b),at(u*b,h,v*b),j ? hull : slate,i%2?.89:1);
    }
    p.tri(at(u,.39,v),at(s,.39,t),at(0,.39,0),ivory);
  }
  if (sail) {
    p.beam(at(-.12,.38,0),at(-.12,2.88,0),.067,.067,slate);
    p.tri(at(-.19,2.8,0),at(-.19,.75,.08),at(-1.11,.75,.43),ivory);
    p.tri(at(-.035,2.54,.01),at(-.035,.75,.01),at(1.02,.75,.32),milk);
    p.tri(at(-.12,2.89,0),at(-.12,2.51,0),at(-.78,2.74,0),tomato);
  } else {
    p.box(x-.27*size,.39*size,z,.82*size,.35*size,.66*size,glass);
    p.box(x-.27*size,.74*size,z,.95*size,.1*size,.76*size,hull);
    for (const s of [-1,1]) p.box(x-.52*size,.39*size,z+.33*s*size,.08*size,.4*size,.07*size,ivory);
  }
}

export function buildRailOceanScenery(root: THREE.Group): (time: number) => void {
  const island = new Paint(), waves = new Paint(), ferry = new Paint();
  bay(island,waves);
  bridges(island);
  tunnel(island);
  rocksAndTrees(island);
  coves(island);
  slipway(island);
  villageDetails(island);
  harbour(island);
  lighthouse(island);
  boat(island,-13.78,6.15,.83,tomato,false);
  boat(island,-9.53,6.8,.8,0x3175a1,false);
  boat(island,-4.37,6.75,.95,0x1f7798,true);
  boat(island,3.05,-7.68,.88,tomato,true);
  boat(island,18.97,1.19,.86,tomato,true);
  boat(ferry,0,0,.9,0xff7238,false);
  for (const s of [-1,1]) {
    ferry.tri([.72,.082,0],[-1.69,.082,s*.81],[-1.28,.082,s*.53],0xa2f3e5);
    ferry.tri([-.83,.085,s*.24],[-1.6,.084,s*.42],[-1.79,.084,s*.34],foam);
  }
  island.attach(root,'ocean-harbour');
  const glints = waves.attach(root,'ocean-wavelets');
  const launch = ferry.attach(root,'ocean-ferry');
  const update = (time: number) => {
    const a = time*.29;
    glints.position.set(.22*sin(.84*time),0,.08*cos(.71*time));
    launch.position.set(4.02+2.16*sin(a),.016+.022*sin(1.7*time),14-4.8*cos(a));
    launch.rotation.y = -Math.atan2(4.8*sin(a),2.16*cos(a));
  };
  update(0);
  return update;
}

function flat(p: Paint, x:number, y:number, z:number, w:number, d:number, color:number) {
  const at = (i:number):Point => [x+cos(i*PI/4)*w,y,z+sin(i*PI/4)*d];
  for (let i=0;i<8;i++) p.tri([x,y,z],at(i),at(i+1),color);
}

// Broken basalt shoulders tether the vault to its headland. The roof remains
// a closed continuous shell even between the irregular contour stations.
function coves(p: Paint) {
  for (const [x,z,r,h] of [
    [-9.18,-9.61,.92,1.71],[-8.79,-9.81,1.05,2.47],[-7.77,-9.84,.78,1.55],
    [-8.16,-9.1,.61,.9],[-9.85,-9.25,.74,.99],[-16.2,-11.98,1.73,2],
    [-15.54,-13.51,1.44,2.56],[-13.88,-14.27,1.45,1.7],[-12.61,-15.94,1.16,1.42]
  ]) {
    p.drum(x,land-.06,z,r,r*.83,h*.45,0x776e6c,6,.84);
    p.drum(x,land+h*.45-.08,z,r*.84,r*.52,h*.55,0xa68c79,6,.84);
    p.drum(x,land+h-.1,z,r*.56,r*.49,.13,0x92b456,6,.84);
  }
  for (const [x,y,z,k] of [[-12.11,5.86,-12.12,.52],[-10.95,6.09,-12.43,.73],[-10.33,6.08,-13.24,.58]]) {
    p.drum(x,y-.18,z,k*.64,k*.61,.36,0x80aa55,7);
    p.drum(x,y+.09,z,k*.57,0,k*1.56,0x2c8264,7);
    p.drum(x,y+.55*k,z,k*.41,0,k*1.58,0x54a358,7);
  }
}

function slipway(p: Paint) {
  // A ferry slip on the harbour side; on the far side the road descends
  // through a small stone cutting. Neither lane ends in open water.
  headland(p,[[-2.45,-3.4],[-2.58,-5.47],[-1.13,-6.32],[1.37,-6.12],[2.41,-5.41],[2.28,-3.33]],1.46,0x83bc61);
  p.box(0,.09,-3.32,3.25,1.07,.19,0x263944);
  for (const s of [-1,1]) p.box(1.59*s,.12,-3.32,.32,1.34,.36,0xb29f88);
  p.box(0,1.16,-3.28,3.56,.32,.42,0xd1bd96);
  p.box(0,1.48,-3.29,3.73,.085,.5,ivory);
  pine(p,-1.48,-4.43,.71,1.46);
  pine(p,.72,-5.06,.62,1.46);
  for (const s of [-1,1]) {
    p.box(s*1.19,.09,5.49,.21,.28,1.2,slate);
    p.box(s*1.25,.085,6.9,.23,.62,2.76,0xe97947);
    p.box(s*1.25,.705,6.9,.25,.078,2.8,ivory);
    p.box(s*1.52,.076,5.33,.15,.94,.15,ivory);
    p.box(s*1.52,.91,5.33,.18,.19,.18,tomato);
  }
  p.box(0,.09,6.95,2.57,.32,2.77,slate);
  p.box(0,.41,6.92,2.4,.064,2.71,0xbc9e71);
  p.face([-1,.15,4.89],[1,.15,4.89],[1,.49,5.73],[-1,.49,5.73],0xd6ba8b);
  p.box(-.71,.47,7.59,.82,.69,1.04,ivory);
  p.box(-.71,.9,7.59,.85,.24,1.05,glass);
  p.box(-.71,1.15,7.59,1.01,.12,1.24,tomato);
  p.box(-.71,1.27,7.59,.062,.82,.062,slate);
  p.tri([-.71,2.09,7.59],[-.71,1.84,7.59],[-.18,1.97,7.56],tomato);
  for (const i of [0,1,2]) p.box(.15,.48,6.31+.57*i,.93,.5,.52,[rust,0x588998,gold][i]);
}

function villageDetails(p: Paint) {
  // Tufts, warm grass patches and a few flowers gathered beside the station.
  for (const [x,z,w,d] of [
    [-18.5,15.93,1.5,.58],[-14.07,16.82,1.43,.74],[-11.16,16.1,1.86,.51],
    [-6.22,15.69,1.31,.37],[-3.97,11.46,1.6,.62],[-18.14,-5.1,.8,1.98],
    [-17.5,-7.91,.96,.89],[-2.73,-15.99,2.6,.75],[-.09,-11.24,1.28,.38],
    [4.01,3.44,1.17,.61],[11.68,8.34,1.27,2.17],[16.77,8.73,.37,1.34],
    [14.36,2.43,1.17,.63],[-12.66,.88,.89,.55],[-9.04,2.44,1.03,.36],
  ]) {
    flat(p,x,land+.004,z,w,d,0xacd264);
    for (let i=0;i<6;i++) {
      const a=x+w*.77*cos(i*2.3), b=z+d*.71*sin(i*1.39), h=.17+.1*cos(i);
      p.tri([a-.1,land+.005,b],[a+.03,land+h,b-.1],[a+.08,land+.005,b],0x7ab34d);
      if (i%2===0) p.drum(a,land+h*.48,b,.076,.09,.086,i%4?ivory:0xffd94e,5);
    }
  }
  // Stripe a small harbour awning and delimit the end of each platform.
  for(let i=0;i<7;i++) p.box(-8.96+i*.255,1.82,11.99,.253,.07,.38,i%2?ivory:0xdb6248);
  for (const [x,z] of [[-16.9,14],[6.9,-13]]) {
    for(const s of [-1,1]) p.box(x,1.05,z+s*.58,.2,.59,.14,slate);
    p.box(x,1.48,z,.25,.25,1.64,tomato);
    for(const s of [-1,1]) p.box(x,1.49,z+s*.48,.27,.25,.26,milk);
  }
}

