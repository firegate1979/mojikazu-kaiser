import * as THREE from 'three';
import { PI, TAU, inst, merged, part } from './core.js';
import { add, basic, std } from './shared.js';
import { blueEarth, moonTint, parabolicDish } from '../railScenes/MoonEarth';

const pearl='#dee6ff', slate='#6478a3', navy='#293e66', teal='#1cb1cb', gold='#ffbc3e';
const enamel=(parent,parts,base)=>{
  const geometry=merged(parts);
  const paint=std({color:moonTint(geometry,base),vertexColors:true,roughness:.78,metalness:.06});
  return add(parent,geometry,paint);
};

// An inlaid landing deck with a quiet central lane. All prop geometry is
// behind the full movement corridor; the same floor works in the reverse shot.
function landingDeck(root) {
  const ground=add(root,new THREE.PlaneGeometry(410,410,18,18),std({color:'#9ca9cc',roughness:1}),[0,-.16,0],[-PI/2,0,0]);
  ground.receiveShadow=true;
  const deck=[],rings=[];
  /** @type {[number,number,string][]} */
  const bands=[[0,2.66,'#acbadb'],[2.66,2.9,pearl],[2.9,8.4,'#b8c5df'],[8.4,8.48,slate],
    [8.48,11.2,'#aebeda'],[11.2,11.45,pearl],[11.45,12,teal],[12,13.9,slate],[13.9,14.3,navy],[14.3,16,pearl]];
  for(const [r,R,c] of bands){
    const band=part(new THREE.RingGeometry(r,R,72,Math.ceil((R-r)/1.4)),c,[0,0,-4],[-PI/2,0,0]);
    if(c===pearl||c===teal||c===navy) rings.push(band);
    else deck.push(band);
  }
  enamel(root,rings,teal).receiveShadow=true;
  const floor=enamel(root,deck,'#acbadb');
  floor.receiveShadow=true;
  floor.name='moon-landing-deck';
  const markers=[];
  for(let i=0;i<48;i++){
    const a=i*TAU/48;
    markers.push({p:[12.96*Math.sin(a),-.032,12.96*Math.cos(a)-4],r:[0,a,0],c:i%4?pearl:gold});
  }
  inst(new THREE.BoxGeometry(1.3,.085,.62),std({color:'#fcffff'}),markers,root);
}

function signalBase(root,earth) {
  const base=[],panels=[],cx=-1.4;
  const pole=(y,r,R,h,c)=>base.push(part(new THREE.CylinderGeometry(R,r,h,20),c,[cx,y+h*.5,-35]));
  pole(-.14,6,5.4,.83,slate);
  pole(.69,5.4,5.4,.4,teal);
  pole(1.09,4.9,4.9,1.71,pearl);
  pole(2.8,5.1,5.1,1.4,navy);
  pole(4.2,5.2,4.71,.8,gold);
  pole(5,2.5,1.57,2.6,pearl);
  for(let i=0;i<20;i++){
    const a=i*TAU/20;
    base.push(part(new THREE.BoxGeometry(1,.68,.23),i%3?'#80ebff':teal,[cx+5.1*Math.sin(a),3.47,-35+5.1*Math.cos(a)],[0,a,0]));
  }
  for(const x of [-25,-14,11,22]){
    const z=-32;
    base.push(part(new THREE.CylinderGeometry(.3,.58,4.5,6),slate,[x,2,z]));
    panels.push(part(new THREE.BoxGeometry(9.54,.4,5),navy,[x,4,z],[.57,0,0]));
    for(let j=0;j<6;j++)for(const sign of [-1,1]){
      panels.push(part(new THREE.BoxGeometry(1.44,.08,2.27),'#476eda',[x+(j-2.5)*1.54,4.22-sign*.65,z+.14+sign*1.02],[.57,0,0]));
    }
  }
  enamel(root,base,pearl).name='moon-tracking-base';
  enamel(root,panels,'#3451a9').name='moon-arrays';
  const dish=parabolicDish(new THREE.Vector3(cx,7.6,-35),earth.position,2.28);
  root.add(dish);
  // Expanding radio waves leave the actual feed and travel along its
  // gimbal axis. Hiding them never changes the landing or impact timing.
  const waves=[0,1,2].map(i=>{
    const m=add(dish,new THREE.TorusGeometry(1,.037,5,32),basic({color:'#89fafc',transparent:true,
      depthWrite:false,toneMapped:false}),[0,0,0],[-PI/2,0,0]);
    m.name='moon-radio-'+i;
    return m;
  });
  return (time,reduced)=>{
    waves.forEach((w,i)=>{
      const u=(time*.37+i/3)%1;
      w.visible=!reduced;
      w.position.y=3+u*3.55;
      w.scale.setScalar(.41+u*1.2);
      w.material.opacity=.89*Math.sin(PI*u);
    });
  };
}

export function moon(context) {
  const {root,scene,rnd,reduced,puffs,shards,fx}=context;
  landingDeck(root);
  const rocks=[];
  for(let i=0;i<42;i++) {
    const a=i*TAU/42,r=60+14*rnd();
    rocks.push({p:[r*Math.sin(a),-4,r*Math.cos(a)-4],s:[10+8*rnd(),6+6*rnd(),17],c:i%3?slate:'#a2b2d3'});
  }
  inst(new THREE.DodecahedronGeometry(1),std({color:'#afbfdf',flatShading:true}),rocks,root).name='moon-far-ridge';
  const earth=blueEarth();
  earth.position.set(-24.8,14,-54);
  earth.scale.setScalar(7.4);
  root.add(earth);
  const transmit=signalBase(root,earth);
  const shadow=new THREE.CircleGeometry(1,24);
  const shade=basic({color:navy,transparent:true,opacity:.27,depthWrite:false});
  const feet=[0,1].map(()=>add(scene,shadow,shade,[0,0,0],[-PI/2,0,0]));
  return {
    update(time,dt,{kaiser,kaiju}){
      const t=reduced?0:time;
      transmit(t,reduced);
      earth.rotation.y=.18+.062*Math.sin(t*.23);
      feet[0].position.copy(kaiser).setY(.023);
      feet[0].scale.setScalar(1.7/(1+.07*Math.max(0,kaiser.y)));
      feet[1].visible=Math.abs(kaiju.x)<30;
      feet[1].position.copy(kaiju).setY(.022);
      feet[1].scale.setScalar(2.47);
    },
    impact(p,power,kind) {
      if(!reduced) {
        if(puffs) puffs.emit(p,Math.ceil(9*power),[pearl,'#b3c1eb'],{ring:true,speed:3,up:2.11,size:1.27,life:1.03});
        if(shards&&kind==='fall') shards.emit(p.clone().setY(.2),6,{speed:3.8,up:3,life:.83,size:.54,floor:.1});
        fx?.emit(p,11,[pearl,'#75efff',gold],{speed:3.29,up:2.6,life:.64});
      }
      return kind==='fall'?'ぽふっ！':'とんっ！';
    },
    wake(p) { if(puffs&&!reduced) puffs.emit(p,2,[pearl,'#abbded'],{speed:1.13,size:.73,life:.52}); },
  };
}
