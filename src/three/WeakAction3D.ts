import * as THREE from 'three';
import { actionFrame, weaponAction } from '../game/weaponActionV92';
import { ext, grp, mesh, PI, seg, TAU, V } from './geometry';

// One fixed set of meshes for the equipped tool. This is a read-only view
// of the accepted input; neither elapsed time nor any mesh can award hits.
export function weakAction3D(scene: THREE.Scene, index: number, reduced: boolean) {
  const {kind,duration} = weaponAction(index);
  const root = grp(scene, [0,0,0], [0,0,0], 'weak-' + kind);
  root.visible = false;
  const hue = {sword:'#ffca57',lance:'#46eceb',drill:'#ff9240',cannon:'#ac8bff',heavy:'#ffd072'}[kind];
  const color = new THREE.MeshBasicMaterial({color:hue, transparent:true, side:THREE.DoubleSide});
  const white = new THREE.MeshBasicMaterial({color:'#ffeecf', transparent:true, side:THREE.DoubleSide});
  const ring = (radius: number, mat = color) =>
    mesh(new THREE.TorusGeometry(radius,.055,5,24),mat,root,undefined,undefined,null,false);

  type Pose = (f: ReturnType<typeof actionFrame>, distance: number) => void;
  let draw: Pose;
  if (kind === 'sword') {
    const arc = [[-2.45,-.95],[-1.27,-.11],[0,.22],[1.15,.2],[2.51,-.19],[1.23,.63],[-.16,.7],[-1.46,.09]];
    mesh(ext(arc,.11,0),color,root);
    mesh(ext(arc,.07,0),white,root,[0,.21,.09],undefined,.87);
    draw = f => {
      root.rotateZ(-1.14+.66*f.windup);
      root.translateY(.75*(1-f.windup));
      root.scale.setScalar(.38+.62*f.windup);
    };
  } else if (kind === 'lance') {
    const shaft = mesh(new THREE.CylinderGeometry(.085,.16,1,6),white,root,[0,0,0],[-PI/2,0,0]);
    const flare = mesh(new THREE.OctahedronGeometry(.43),color,root,undefined,undefined,[.9,.9,2]);
    const hoop = ring(.54);
    draw = (f,len) => {
      const extent = len*f.windup*(reduced ? 1 : 1-seg(f.time,390,duration));
      shaft.scale.y = extent;
      shaft.position.z = len-extent/2;
      flare.position.z = len-extent;
      hoop.position.z = len-extent*.83;
    };
  } else if (kind === 'drill') {
    const spiral = Array.from({length:4},(_,i)=>{
      const r = .42+.16*i;
      const hoop = ring(r);
      hoop.position.z = .42*i;
      mesh(new THREE.OctahedronGeometry(.16),white,hoop,[0,r,0]);
      return hoop;
    });
    draw = f => {
      root.rotateZ(TAU*f.time/460);
      spiral.forEach((hoop,i)=>{
        hoop.rotation.z = i*PI/2;
        hoop.scale.setScalar(i < f.count ? 1 : .46);
      });
    };
  } else {
    const ball = mesh(new THREE.IcosahedronGeometry(1,1),color,root);
    const orbit = ring(1.12,white);
    draw = (f,len) => {
      const travel = seg(f.time,410,f.hits[0]);
      root.translateZ(len*(1-travel));
      ball.scale.setScalar(.25+.7*f.windup);
      orbit.scale.setScalar(1.19-.38*f.windup+seg(f.time,f.hits[0],duration));
      orbit.rotation.x = .5*(1-travel);
    };
  }
  return (elapsed: number | undefined, tip: THREE.Vector3, target: THREE.Vector3) => {
    root.visible = elapsed !== undefined && elapsed >= 0 && elapsed < duration;
    if (!root.visible) return false;
    const f = actionFrame(index,elapsed!,reduced);
    color.opacity = white.opacity = f.opacity;
    // +Z runs from the front of the rival back toward the pilot.
    const distance = Math.max(.1,tip.distanceTo(target)-1.45);
    root.position.copy(target).lerp(tip,Math.min(.8,1.45/(distance+1.45)));
    root.quaternion.setFromUnitVectors(V(0,0,1),tip.clone().sub(target).normalize());
    draw(f,distance);
    return true;
  };
}
