import * as THREE from 'three';
import { PI, TAU, inst, part, merged } from './core.js';
import { add, std } from './shared.js';

const red='#de3834', navy='#254776', sun='#ffb632', milk='#fff7d9', sea='#129f9a';
const coat=color=>std({color,roughness:.64});
const enamel=()=>std({vertexColors:true,roughness:.59,metalness:.08});
const box=(p,s,c,r)=>part(new THREE.BoxGeometry(...s),c,p,r);

// A tiny sky line between two outlying windmill islands, behind both actors.
// Keep the sails and the train separate from the single static backdrop.
function skyline(root) {
  const parts=[box([0,1.21,-30],[50,.58,3.7],navy)];
  const rotors=[];
  for(const z of [-31.64,-28.36]){
    for(const y of [1.33,-2.27])parts.push(box([0,y,z],[50,.47,.48],red));
    for(let i=0;i<20;i++){
      const d=i%2?1:-1;
      parts.push(box([(i-9.5)*2.5,-.47,z],[4.4,.38,.37],red,[0,0,d*.964]));
    }
  }
  for(const x of [-14,14]) {
    parts.push(part(new THREE.CylinderGeometry(1.68,2,11,10),milk,[x,-7.77,-30]));
    for(const y of [-3.05,-6.31,-9.57])parts.push(part(new THREE.CylinderGeometry(2,2,.66,10),red,[x,y,-30]));
  }
  for(const x of [-27,27]) {
    const z=-30;
    const pillar=(y,r1,r2,h,c)=>parts.push(part(new THREE.CylinderGeometry(r2,r1,h,12),c,[x,y+h/2,z]));
    pillar(-15.66,.21,8.12,15.72,'#755e6b');
    pillar(0,8,8.6,1.5,'#239d78');
    pillar(1.5,8.6,8.22,.62,'#95cf58');
    pillar(2.12,2.36,1.48,7.3,milk);
    pillar(8.45,1.88,1.88,.49,sea);
    pillar(9.42,2.4,.05,2.86,red);
    parts.push(box([x,3.36,z+2.2],[1.12,2.5,.38],navy));
    const sails=[part(new THREE.CylinderGeometry(.58,.58,1.09,12),sun,[0,0,0],[PI/2,0,0])];
    for(let j=0;j<4;j++){
      const a=j*PI/2,at=(d,e)=>[d*Math.cos(a)-e*Math.sin(a),e*Math.cos(a)+d*Math.sin(a),0];
      sails.push(box(at(2.68,0),[5.36,.2,.3],navy,[0,0,a]),
        box(at(3.04,.48),[3.6,.92,.16],milk,[0,0,a]),box(at(5.08,.48),[.48,.92,.16],red,[0,0,a]));
    }
    const rotor=add(root,merged(sails),enamel(),[x,8.36,z+2.43]);
    rotor.name='skyrail-arena-sails';
    rotors.push(rotor);
  }
  add(root,merged(parts),enamel()).name='skyrail-arena-truss';

  const cars=[];
  for(let i=-1;i<=1;i++) {
    const x=i*4.7;
    cars.push(box([x,2.73,-30],[4.38,1.85,2.46],milk),box([x,3.76,-30],[4.49,.29,2.53],sea),
      box([x,2.22,-30],[4.42,.47,2.5],sun),box([x,1.66,-30],[3,.29,2.04],navy));
    for(let j=-1;j<=1;j++)cars.push(box([x+j*1.32,3,-30],[1.08,.82,2.48],navy));
  }
  const train=add(root,merged(cars),enamel());
  train.name='skyrail-arena-shuttle';
  return t=>{
    train.position.x=13.14*Math.sin(.23*t-.91);
    rotors.forEach((r,i)=>{r.rotation.z=.61+i*.33+t*(i?.42:.59);});
  };
}

export function skyrail(c) {
  const {scene,root,fx,puffs,reduced,lite}=c;
  // A grassy floating island, a round enamel landing pad, and striped rim.
  // No upright scenery in the gameplay lane (including the reverse camera).
  add(root,new THREE.CylinderGeometry(18.5,1.03,19,24),coat('#687394'),[0,-10.38,-3]);
  add(root,new THREE.CylinderGeometry(19,18.5,1,48),coat('#73c666'),[0,-.56,-3]);
  const ring=(a,b,color,y=0)=>add(root,new THREE.RingGeometry(a,b,56,Math.ceil((b-a)*.5)),
    coat(color),[0,y,-3],[-PI/2,0,0]);
  const deck=ring(0,13.5,'#69c9ce');
  deck.name='skyrail-flight-deck';
  deck.receiveShadow=true;
  ring(13.5,14.15,milk);
  ring(14.15,15.7,'#11869b');
  ring(10.92,11.15,milk,.008);
  const rim=Array.from({length:36},(_,i)=>{
    const a=i*TAU/36;
    return {p:[14.91*Math.sin(a),-.024,14.91*Math.cos(a)-3],r:[0,a,0],c:i%2?sun:milk};
  });
  inst(new THREE.BoxGeometry(1.86,.073,.8),coat('#fffdfa'),rim,root);
  // The foreground is always below the floor. Each bank's silhouette
  // comes from overlapping lobes in a single instanced cloud layer.
  const clouds=[];
  for(let i=0;i<(lite?19:29);i++){
    const a=2.4*i,r=27+i%7*4.13,x=r*Math.cos(a),z=r*Math.sin(a)-3;
    const y=z<-32?2.8*Math.sin(i*3.66):-7.3;
    const w=3+1.8*Math.sin(i*1.7)**2;
    for(const j of [-1,0,1])clouds.push({p:[x+j*w,y+(j?0:1.6),z],s:[1.44*w,j?w*.68:w,w],c:j?'#dff6ff':'#fffdf7'});
  }
  inst(new THREE.SphereGeometry(1,9,6),coat('#ffffff'),clouds,root).name='skyrail-arena-clouds';
  const turn=skyline(root);
  const ground=new THREE.CircleGeometry(1,22);
  const shade=new THREE.MeshBasicMaterial({color:navy,transparent:true,opacity:.21,depthWrite:false});
  const feet=[0,1].map(()=>add(scene,ground,shade,[0,0,0],[-PI/2,0,0]));
  return {
    update(time,dt,{kaiser,kaiju}) {
      turn(reduced?0:time);
      feet[0].position.copy(kaiser).setY(.026);
      feet[0].scale.setScalar(1.74/(1+.05*Math.max(0,kaiser.y)));
      feet[1].visible=Math.abs(kaiju.x)<30;
      feet[1].position.copy(kaiju).setY(.026);
      feet[1].scale.setScalar(2.38);
    },
    impact(p,power,kind){
      if(!reduced){
        fx?.emit(p,Math.ceil(10*power),[milk,sea,sun],{speed:3.51,up:3.7,life:.6});
        if(puffs)puffs.emit(p,8,[milk,'#e0fbff'],{ring:true,speed:3.69,up:1.53,size:1.45,life:.69});
      }
      return kind==='fall'?'ふわっ！':'しゅっ！';
    },
    wake(p){
      if(!reduced&&puffs)puffs.emit(p,2,[milk,'#e0fbff'],{speed:1.46,size:.65,life:.41});
    },
  };
}
