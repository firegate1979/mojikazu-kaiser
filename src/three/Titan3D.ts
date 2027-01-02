import * as THREE from 'three';
import { titans, type TitanId } from '../game/titan';
import { grp, mesh, PI, TAU } from './geometry';

export function titanBody(parent:THREE.Group,id:TitanId) {
  const frame = grp(parent,undefined,undefined,'titan-'+id);
  const stone = new THREE.MeshStandardMaterial({color:'#192330',roughness:.66,metalness:.31,flatShading:true});
  const white = new THREE.MeshStandardMaterial({color:'#eef3e8',roughness:.56,metalness:.17,flatShading:true});
  const color = titans[id].color;
  const light = new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:1.7});
  const box = (host:THREE.Group,w:number,h:number,d:number,x:number,y:number,z:number,mat=stone) =>
    mesh(new THREE.BoxGeometry(w,h,d),mat,host,[x,y,z]);
  const stoneBall = (host:THREE.Group,r:number,x:number,y:number,z:number,mat=stone) =>
    mesh(new THREE.IcosahedronGeometry(r,1),mat,host,[x,y,z]);
  const ring = (host:THREE.Group,r:number,width:number,mat:THREE.Material,z=0) =>
    mesh(new THREE.TorusGeometry(r,width,8,40),mat,host,[0,0,z]);
  const wings:THREE.Group[] = [];
  let orb:THREE.Group | undefined;
  if (id === 1) {
    for (const side of [-1,1]) {
      for (let row=0;row<3;row++) {
        const block = box(frame,1.04,.89,1.1,side*.68,.46+row*.79,.07);
        block.rotation.y = side*(row%2 ? -.18 : .22);
      }
      const panel = grp(frame,[side*1.17,2.8,.43]);
      wings.push(panel);
      for (let row=0;row<4;row++) {
        const slab = box(panel,1.08,.52,.26,side*.22,row*.44,0,white);
        slab.rotation.set(-.17,side*.37,side*(row%2 ? -.22 : .25));
        box(panel,.62,.073,.13,side*.25,row*.44-.31,.18,light);
      }
    }
    box(frame,1.66,1.30,1.25,0,2.95,0);
    const crown = stoneBall(frame,.69,0,4.10,.12);
    crown.scale.set(1.22,.62,.86);
    for (const x of [-.45,.45]) box(frame,.43,.09,.12,x,4.13,.61,light);
    box(frame,1.30,.12,.18,0,3.42,.68,light);
  } else if (id === 2) {
    for (const side of [-1,1]) {
      stoneBall(frame,.73,side*.73,.72,0).scale.set(.78,1.24,1);
      const fin = grp(frame,[side*1.03,2.49,-.22]);
      wings.push(fin);
      for (let i=0;i<5;i++) {
        const blade = grp(fin,[0,0,0],[0,0,side*(-.6+i*.29)]);
        box(blade,.24,.73,.34,side*.66,.94,-.03,i%2 ? stone : white);
      }
    }
    const body = grp(frame,[0,2.52,.06]);
    ring(body,1.26,.31,stone);
    ring(body,1.27,.115,white,.27);
    ring(body,.90,.08,light,.20);
    orb = grp(body,[0,0,.21]);
    for (let arm=0;arm<3;arm++) {
      const points = Array.from({length:24},(_,i)=>{
        const t=i/23, a=arm*TAU/3+t*3.4;
        return new THREE.Vector3(Math.cos(a)*t*.84,Math.sin(a)*t*.84,0);
      });
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),24,.041,5,false),arm === 1 ? light : white,orb);
    }
    stoneBall(frame,.56,0,4.11,0,white).scale.set(.94,.57,.69);
    for (const x of [-.18,.18]) box(frame,.12,.10,.15,x,4.09,.39,light);
  } else {
    const torso = stoneBall(frame,1.36,0,1.63,-.15);
    torso.scale.set(.97,.67,1.55);
    for (const x of [-.77,.77]) for (const z of [-.96,.88]) {
      const leg = stoneBall(frame,.65,x,.64,z);
      leg.scale.set(.66,1.03,.72);
      box(frame,.49,.28,.64,x,.17,z+.12,white);
    }
    for (let i=0;i<10;i++) {
      const a=i*TAU/10;
      const ash=stoneBall(frame,.49,Math.cos(a)*.64,2.32+Math.sin(a)*.68,.76,white);
      ash.scale.set(.65,1.08,.65);
      ash.rotation.z=a-PI/2;
    }
    stoneBall(frame,.81,0,2.30,1.14).scale.set(.9,.72,.85);
    for (const x of [-.34,.34]) box(frame,.26,.13,.13,x,2.42,1.72,light);
    for (let i=0;i<5;i++) stoneBall(frame,.39-i*.045,0,1.45+i*.34,-1.43-i*.21);
    orb = grp(frame,[0,3.26,-2.18]);
    stoneBall(orb,.46,0,0,0,light);
    for (let i=0;i<3;i++) ring(orb,.59,.045,i%2 ? white : light).rotation.set(i*.59,i*.97,0);
  }
  const field = grp(frame,[0,id === 3 ? 1.77 : 2.25,1.55]);
  const layers = Array.from({length:3},(_,i)=>{
    const pane = grp(field,[0,0,.37*i]);
    const rim = mesh(new THREE.TorusGeometry(1.18+i*.13,.03,5,6),
      new THREE.MeshBasicMaterial({color,transparent:true,opacity:.58-i*.10}),pane);
    rim.scale.set(1.14,1.51,1);
    const film = mesh(new THREE.CircleGeometry(1.18+i*.13,6),
      new THREE.MeshBasicMaterial({color,transparent:true,opacity:.046,depthWrite:false,side:THREE.DoubleSide}),pane);
    film.scale.copy(rim.scale);
    return pane;
  });
  return (time:number, charge:number, barriers:number, reduced:boolean, exposed:boolean, strike:number) => {
    light.emissiveIntensity = 1.3+charge*3.4;
    frame.scale.setScalar(1+.075*charge);
    for (const [index,wing] of wings.entries()) wing.rotation.y = (index ? 1 : -1)*(.08+charge*.21);
    if (orb) {
      orb.rotation.z = reduced ? 0 : time*(id === 3 ? 1.6 : -2.8);
      orb.scale.setScalar(id === 3 ? .88+charge*2.18+Math.sin(strike*PI)*2.20 : exposed ? .38 : 1+charge*.17+strike*.3);
      if (id === 3) orb.position.z = -2.18 + Math.sin(strike*PI)*5.4;
    }
    for (const [index,layer] of layers.entries()) {
      layer.visible = index < barriers && !exposed;
      layer.position.z = .24*index+charge*(.4+index*.13)+(id === 1 ? Math.sin(strike*PI)*1.7 : 0);
    }
  };
}

export function titanWeapon(parent:THREE.Group,id:TitanId) {
  const root = grp(parent,undefined,undefined,'titan-counter-tool');
  const color = titans[id].color;
  const mat = new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:1.2,metalness:.3});
  if (id === 1) {
    for (const x of [-.22,.22]) mesh(new THREE.ConeGeometry(.18,.96,4),mat,root,[x,.18,0]);
  } else if (id === 2) {
    mesh(new THREE.CylinderGeometry(.095,.095,.79,8),mat,root);
    mesh(new THREE.TorusGeometry(.47,.116,8,24),mat,root,[0,.50,0]);
  } else {
    mesh(new THREE.TorusGeometry(.44,.09,8,24),mat,root);
    for (let i=0;i<4;i++) {
      const hub = grp(root,[0,0,0],[0,0,i*PI/2]);
      mesh(new THREE.BoxGeometry(.12,.41,.09),mat,hub,[.1,.19,0],[0,0,.38]);
    }
  }
  return root;
}
