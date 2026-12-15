import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, Float32BufferAttribute,
  InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3,
  type Group,
} from 'three';
import type { Branch } from '../game/sugoroku';

type XYZ = [number, number, number];
const up = new Vector3(0, 1, 0);
const platformAxis = new Vector3(1, 0, 0);
const at = (p: XYZ) => new Vector3(...p);
const samples = 40;

// Y is rail head height. The first and last knots in each spline are virtual:
// they fix both switch tangents without letting a branch bend either shared line.
function spline(knots: XYZ[], start: XYZ, end: XYZ) {
  const p = knots.map(at), n = p.length - 1;
  const curve = new CatmullRomCurve3([
    p[1].clone().addScaledVector(at(start), -2),
    ...p,
    p[n-1].clone().addScaledVector(at(end), 2),
  ], false, 'catmullrom', .5);
  // The distance table is sampled once. Integer stops stay pinned to the authored
  // knots; each in-between move runs at constant speed even on the tight fork.
  const divisions = (n+2)*samples;
  const lengths = curve.getLengths(divisions);
  const zero = lengths[samples];
  const stops = p.map((_,i) => lengths[(i+1)*samples] - zero);
  function point(distance: number) {
    const d = distance + zero;
    let lo = samples, hi = (n+1)*samples;
    while (hi-lo > 1) {
      const mid = (lo+hi) >> 1;
      if (lengths[mid] <= d) lo = mid;
      else hi = mid;
    }
    // Cancelling the offsets of different-length forks can leave a few ulps.
    // Return the exact authored point at a stop (including both switch ends).
    if (lo%samples === 0 && Math.abs(lengths[lo]-d)<1e-10) return p[lo/samples-1].clone();
    if (hi%samples === 0 && Math.abs(lengths[hi]-d)<1e-10) return p[hi/samples-1].clone();
    const f = (d-lengths[lo]) / (lengths[hi]-lengths[lo]);
    return curve.getPoint((lo+f)/divisions);
  }
  return { stops, length: stops[n], point };
}

const depart: XYZ = [10,1.5,14], join: XYZ = [10,1.2,2];
const out: XYZ = [3.9,-.12,-5], into: XYZ = [-1.4,.06,-5.8];
const east: XYZ = [5,0,0];
const coast = spline([
  [-15,1.2,14], [-10,1.2,14], [-5,1.3,14], [0,1.5,14], [5,1.6,14], depart,
], east, out);
const reward = spline([depart,[14.6,1.3,11],[14,1.25,6],join], out, into);
const thrill = spline([depart,[9,1.2,10],[8,1.2,6],join], out, into);
const inland = spline([
  join, [5,1.4,1], [0,1.75,1], [-5,1.4,1], [-10,1.2,0], [-14,1.2,-3],
  [-14,1.2,-8], [-10,1.2,-12], [-5,1.2,-13], [0,1.2,-13], [5,1.2,-13],
], into, east);

function route(fork: typeof reward) {
  const merge = coast.length + fork.length;
  const stops = [
    ...coast.stops, ...fork.stops.slice(1).map(d => d + coast.length),
    ...inland.stops.slice(1).map(d => d + merge),
  ];
  const length = stops[18];
  function distance(t: number) {
    const pos = Math.max(0, Math.min(t,18)), i = Math.min(Math.floor(pos),17);
    return stops[i] + (stops[i+1]-stops[i])*(pos-i);
  }
  // Straight overrun at each platform: even the leading/trailing bogie has
  // physical rail below it while stopped at exactly zero or eighteen.
  function point(d: number) {
    if (d < 0) return coast.point(0).addScaledVector(platformAxis,d);
    if (d > length) return inland.point(inland.length).addScaledVector(platformAxis,d-length);
    if (d <= coast.length) return coast.point(d);
    if (d < merge) return fork.point(d-coast.length);
    return inland.point(d-merge);
  }
  function tangent(d: number) {
    if (d === coast.length) return at(out).normalize();
    if (d === merge) return at(into).normalize();
    return point(d+.002).sub(point(d-.002)).normalize();
  }
  return { distance, point, tangent, length, merge };
}
const outer = route(reward), inner = route(thrill);
const line = (branch: Branch | null) => branch === 'thrill' ? inner : outer;

export function railDistance(t: number, branch: Branch | null = null): number {
  return line(branch).distance(t);
}
export function railPoint(t: number, branch: Branch | null = null): Vector3 {
  const path = line(branch);
  return path.point(path.distance(t));
}
export function railTangent(t: number, branch: Branch | null = null): Vector3 {
  const path = line(branch);
  return path.tangent(path.distance(t));
}
function orientation(forward: Vector3) {
  const right = new Vector3().crossVectors(up, forward).normalize();
  const normal = new Vector3().crossVectors(forward, right);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right,normal,forward));
}

/** The model points along local +Z. Reverse travel backs up without a 180° flip. */
export function railPose(t: number, branch: Branch | null = null, wheelbase = 1.8) {
  const path = line(branch), d = path.distance(t);
  // The chassis is rigid. Its wheelbase is the chord, not the arc distance.
  // Increase the arc span a little on bends so both axles still meet the rails.
  let half = wheelbase/2;
  let front = path.point(d+half), back = path.point(d-half);
  for (let i=0; i<6; i++) {
    const span = front.distanceTo(back);
    if (span < .00001 || Math.abs(span-wheelbase) < .00005) break;
    half *= wheelbase/span;
    front = path.point(d+half);
    back = path.point(d-half);
  }
  const forward = front.clone().sub(back).normalize();
  return { position:path.point(d), front, back, forward, quaternion:orientation(forward) };
}

type Strip = { positions: number[]; indices: number[] };
const strip = (): Strip => ({ positions:[], indices:[] });

/** Both diverging routes remain on the board, regardless of the current save.
 * One mesh for the ballast, one for the paired steel rails, one draw for ties. */
export function buildRailOceanTrack(root: Group): void {
  const bed = strip(), steel = strip(), sleepers: Matrix4[] = [];
  function lay(path: typeof outer, start: number, end: number, siding = false) {
    const length = end - start;
    const slices = Math.ceil(length/.29);
    // Four flat sides, with separate normals at the edges of the cross-section.
    function sweep(target: Strip, x: number, base: number, crown: number, y0: number, y1: number) {
      const profile = [[x-base,y0],[x-crown,y1],[x+crown,y1],[x+base,y0]];
      const caps: Vector3[][] = [];
      for (let i=0; i<=slices; i++) {
        const d = start + length * i/slices;
        const p = path.point(d), forward = path.tangent(d);
        const right = new Vector3().crossVectors(up,forward).normalize();
        const normal = new Vector3().crossVectors(forward,right);
        // Bias only the overlapping fork ends to suppress coplanar flicker.
        if (siding) p.y -= .003*Math.max(0, 1 - Math.min(d-start,end-d)/2);
        const section = profile.map(([a,b]) => p.clone().addScaledVector(right,a).addScaledVector(normal,b));
        if (!siding && (i===0 || i===slices)) caps.push(section);
        for (let k=0; k<4; k++) {
          const j = target.positions.length / 3;
          target.positions.push(...section[k].toArray(), ...section[(k+1)%4].toArray());
          if (i) target.indices.push(j-8,j,j-7, j-7,j,j+1);
        }
      }
      for (const [i, cap] of caps.entries()) {
        const j = target.positions.length/3;
        for (const v of cap) target.positions.push(v.x,v.y,v.z);
        if (!i) target.indices.push(j,j+1,j+2, j,j+2,j+3);
        else target.indices.push(j,j+2,j+1, j,j+3,j+2);
      }
    }
    sweep(bed,0,1.16,1.04,-.42,-.208);
    for (const x of [-.6,.6]) sweep(steel,x,.059,.082,-.11,0);
    const count = Math.round(length/.55);
    for (let i=0; i<count; i++) {
      const d = start + length * (i+.5)/count;
      if (siding && (d-start < 1.2 || end-d < 1.2)) continue;
      const p = path.point(d);
      const matrix = new Matrix4().makeRotationFromQuaternion(orientation(path.tangent(d)));
      sleepers.push(matrix.setPosition(p).multiply(new Matrix4().makeTranslation(0,-.165,0)));
    }
  }
  lay(outer,-1.85,outer.length+1.85);
  lay(inner,coast.length,inner.merge,true);

  function add({positions,indices}: Strip, name: string, color: number, metalness: number) {
    const geo = new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(positions,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new Mesh(geo,new MeshStandardMaterial({color,metalness,roughness:.79-metalness}));
    mesh.name = name;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  add(bed,'ocean-ballast',0x596275,0);
  add(steel,'ocean-rails',0xd8efff,.38);
  const ties = new InstancedMesh(new BoxGeometry(2.04,.11,.25),
    new MeshStandardMaterial({color:0x87452f,roughness:.88}), sleepers.length);
  sleepers.forEach((matrix,i) => ties.setMatrixAt(i,matrix));
  ties.name = 'ocean-sleepers';
  ties.instanceMatrix.needsUpdate = true;
  ties.receiveShadow = true;
  root.add(ties);
}
