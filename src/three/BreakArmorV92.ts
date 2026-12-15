import * as THREE from 'three';
import { disposeTree, ext, grp, mesh, mergeStatic, PI, seg, V, type XYZ } from './geometry';
import type { Kaiju3D } from './Kaiju3D';
import type { particles } from './particles';

type Rig = ReturnType<typeof Kaiju3D>;
type Sparks = Pick<ReturnType<typeof particles>, 'emit'>;
type Mount = [joint: string, offset: XYZ, tilt: number, size: number];

// All attachment coordinates are LOCAL to the moving joints, facing +Z.
// The wyvern wears a shield on its leading wing joint instead of an elbow.
function mounts({ type }: Rig): Mount[] {
  if (type === 'wyvern') return [
    ['wingL',[1.05, .05, .29],-.5,.95],
    ['wingR',[-.83, .1, .29],.36,.92],
    ['chest',[0, .05, -.42],0,.89],
  ];
  if (type === 'cosmic') return [
    ['elL',[.13,-.3,.32],-.12,1.16],
    ['shR',[-.12,.13,.47],.12,1.08],
    ['chest',[0,.46,-.59],0,1.32],
  ];
  return [
    ['elL',[.12,-.26,.42],-.1,1],
    ['shR',[-.22,.27,.48],.22,1],
    ['chest',[0,.14,-.64],0,1],
  ];
}

function moduleAt(boss: Rig, [key, offset, angle, size]: Mount, index: number) {
  const bit = 1 << index;
  const dock = grp(boss.J[key] ?? boss.J.chest, offset, [0,0,angle], 'dock-' + bit);
  dock.scale.setScalar(size);
  const plate = grp(dock, [0,0,0], [0,0,0], 'armor-' + bit);
  const enamel = new THREE.MeshStandardMaterial({
    color: ['#1261a8','#5b39c8','#974bbc'][index], metalness:.36, roughness:.32,
  });
  const gold = new THREE.MeshStandardMaterial({color:'#ffc452', metalness:.46, roughness:.33});
  const light = new THREE.MeshStandardMaterial({color:'#a6fff2', emissive:'#48dccf', emissiveIntensity:.45});
  const hub = new THREE.MeshStandardMaterial({color:'#182841', metalness:.38});
  // Leave a small recessed hinge attached, never hide the limb or its hit area.
  const loc: XYZ = index === 2 ? [.86, .84, 0] : [0,0,0];
  mesh(new THREE.CylinderGeometry(.25,.25,.14,8), hub, dock, loc, [PI/2,0,0]);
  mesh(new THREE.TorusGeometry(.16,.036,5,10), light, dock, [loc[0],loc[1],.08]);
  const face = (path: number[][], scale: number, z: number, material: THREE.Material) =>
    mesh(ext(path,.1,.018,1), material, plate, [0,0,z], [0,0,0], scale);
  if (index === 0) {
    const shield = [[-.61,.55],[0,.76],[.61,.55],[.55,-.32],[0,-.83],[-.55,-.32]];
    face(shield,1,.15,gold);
    face(shield,.83,.25,enamel);
    for (const y of [.12,-.21]) for (const side of [-1,1])
      mesh(new THREE.BoxGeometry(.46,.105,.09),light,plate,[side*.18,y,.33],[0,0,side*.52]);
  } else if (index === 1) {
    face([[-.7,.3],[-.26,.56],[.51,.34],[.49,-.28],[-.56,-.4]],1,.14,enamel);
    for (const side of [-1,0,1]) {
      const x = side*.38;
      mesh(new THREE.OctahedronGeometry(.44),side === 0 ? light : gold,plate,[x,side ? .23 : .53,.27],
        [0,0,-side*.47],[.7,side ? 1.35 : 1.96,.72]);
    }
  } else {
    // A raised dorsal pack: paired swept vanes form the silhouette even from the front.
    for (const side of [-1,1]) {
      const fin = [[.12,0],[.75,.19],[1.86,1.97],[1,1.58],[.31,.88]].map(([x,y])=>[x*side,y]);
      face(fin,1,0,enamel);
      mesh(new THREE.BoxGeometry(.15,1.52,.15),gold,plate,[1.15*side,1.21,.1],[0,0,-side*.61]);
      mesh(new THREE.OctahedronGeometry(.38),light,plate,[1.29*side,1.45,.18],[0,0,-side*.58],[.74,1.48,.76]);
    }
  }
  mergeStatic(dock);
  return {bit, dock, plate, flight: undefined as undefined | {
    start: number; origin: THREE.Vector3; rotation: THREE.Quaternion; scale: THREE.Vector3;
  }};
}

// The save owns the mask. A re-created surface starts in its saved pose, even
// if a context loss interrupted a flight. Only newly-set bits emit sparks.
export function breakArmor(scene: THREE.Scene, boss: Rig, initial: number, reduced: boolean, fx: Sparks) {
  const parts = mounts(boss).map((mount,i)=>moduleAt(boss,mount,i));
  let mask = initial & 7;
  for (const {plate,bit} of parts) if (mask & bit) plate.removeFromParent();
  function update(next: number, time: number) {
    next &= 7;
    for (const part of parts) {
      const {bit, plate, dock} = part;
      if ((mask ^ next) & bit) {
        part.flight = undefined;
        if (!(next & bit)) {
          dock.add(plate);
          plate.position.set(0,0,0);
          plate.quaternion.identity();
          plate.scale.setScalar(1);
        } else if (reduced) plate.removeFromParent();
        else {
          scene.attach(plate);
          part.flight = {start: time, origin: plate.position.clone(), rotation: plate.quaternion.clone(), scale: plate.scale.clone()};
          fx.emit(plate.localToWorld(bit === 4 ? V(1.16,1.4,.2) : V(0,0,.3)), 12,
            ['#ffdc76','#84f4eb'], {life:.52, speed:3.5, up:1.2, size:.16, bright:1.1});
        }
      }
      if (!part.flight) continue;
      const {start,origin,rotation,scale} = part.flight;
      const t = seg(time-start,0,.8);
      if (t === 1) {
        plate.removeFromParent();
        part.flight = undefined;
        continue;
      }
      const side = bit === 1 ? 1 : bit === 2 ? -1 : .22;
      plate.position.copy(origin);
      plate.position.x += side*3.9*t;
      plate.position.y += (bit === 4 ? 4 : 1.65)*t + 1.38*Math.sin(PI*t);
      plate.position.z += 1.55*t;
      plate.quaternion.copy(rotation);
      plate.rotateY(PI*t*side).rotateZ(PI*t*1.4);
      plate.scale.copy(scale).multiplyScalar(1-seg(t,.56,1));
    }
    mask = next;
  }
  return {
    update,
    get bits() { return mask; },
    get attached() { return parts.reduce((m,p)=>p.plate.parent === p.dock ? m | p.bit : m,0); },
    get flying() { return parts.reduce((m,p)=>p.plate.parent === scene ? m | p.bit : m,0); },
    dispose() {
      // Regroup even the already removed parts to dispose each GPU resource
      // exactly once, including materials shared by a plate and its socket.
      for (const {dock,plate} of parts) {
        dock.add(plate);
        disposeTree(dock);
      }
      parts.length = 0;
    },
  };
}
