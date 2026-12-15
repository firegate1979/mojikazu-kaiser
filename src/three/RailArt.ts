import * as THREE from 'three';
export type Point = [x:number,y:number,z:number];
const {sin,cos,PI} = Math;
const yUp = (a:Point,h:number):Point => [a[0],a[1]+h,a[2]];

// Hand-painted lighting: warm upper planes, cool rock cuts and contact shadows.
// One non-indexed vertex-colour mesh per moving part, no runtime shadow map,
// textures, per-object scene graph, or second context.
export class Paint {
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

