import * as THREE from 'three';
import { PI, TAU, part, merged, inst } from './core.js';
import { add, std } from './shared.js';

const red='#ed4738', teal='#13afad', blue='#2874db', gold='#ffaf24', cream='#ffefc7', navy='#2e4469';
const rainbow=[red,gold,teal,blue];
const coat=color=>std({color,roughness:.56,metalness:.12});

// A single rigid rotor: daylight through the spokes, a brass axle and
// alternating enamel teeth. Flat-color CPU rendering keeps the silhouette.
function wheel(root,x,y,z,r,n,color) {
  const pieces=[
    part(new THREE.TorusGeometry(r*.81,r*.094,6,n*2),color),
    part(new THREE.CylinderGeometry(r*.23,r*.23,1.57,16),gold,[0,0,0],[PI/2,0,0]),
    part(new THREE.CylinderGeometry(r*.119,r*.119,1.96,8),cream,[0,0,0],[PI/2,0,0]),
  ];
  for(let j=0;j<n;j++) {
    const a=j*TAU/n, place=k=>[k*r*Math.cos(a),k*r*Math.sin(a),0];
    pieces.push(part(new THREE.BoxGeometry(.16*r,2.8*r/n,1),color,place(.92),[0,0,a]));
    if(j%2===0) pieces.push(part(new THREE.BoxGeometry(.63*r,.09*r,.64),cream,place(.5),[0,0,a]));
  }
  const mesh=add(root,merged(pieces),std({vertexColors:true,roughness:.5,color:'#fff8eb'}),[x,y,z]);
  mesh.name='toy-clockwork-'+n;
  return mesh;
}

export function toy(c) {
  const {root,scene,reduced,fx,puffs}=c;
  // A flush work surface with the cog motif outside the actor lane.
  const floor=add(root,new THREE.PlaneGeometry(290,290),coat('#ebac6c'),[0,-.045,0],[-PI/2,0,0]);
  floor.receiveShadow=true;
  const circle=(r1,r2,color,y)=>add(root,new THREE.RingGeometry(r1,r2,64),coat(color),[0,y,-3],[-PI/2,0,0]);
  const play=circle(0,11.8,'#ffda96',0);
  play.name='toy-play-floor';
  play.receiveShadow=true;
  circle(11.8,12.8,teal,0);
  circle(11.48,11.71,cream,.009);
  const teeth=[],blocks=[],studs=[];
  for(let j=0;j<32;j++) {
    const a=TAU*j/32;
    teeth.push({p:[13.23*Math.sin(a),-.05,13.23*Math.cos(a)-3],r:[0,a,0]});
  }
  inst(new THREE.BoxGeometry(1.44,.095,.91),coat(teal),teeth,root);
  // Leave the whole action area and the reverse camera's approach open.
  for(let j=0;j<30;j++) {
    const a=j*TAU/30,x=39*Math.sin(a),z=39*Math.cos(a)-3;
    if(z>0 && Math.abs(x)<21) continue;
    const count=1+(j*7)%4;
    for(let k=0;k<count;k++) {
      const c=rainbow[(j*3+k)%4];
      blocks.push({p:[x,2.9+5.8*k,z],r:[0,a,0],c});
      if(k===count-1) for(const u of [-1.5,1.5]) for(const v of [-1.5,1.5]) {
        studs.push({p:[x+Math.cos(a)*u+Math.sin(a)*v,5.8*count+.22,z-Math.sin(a)*u+Math.cos(a)*v],c});
      }
    }
  }
  inst(new THREE.BoxGeometry(6,5.78,6),coat('#fff6df'),blocks,root).name='toy-building-blocks';
  inst(new THREE.CylinderGeometry(.84,.84,.54,10),coat('#fff6df'),studs,root);
  const box=(x,y,z,w,h,d,color)=>add(root,new THREE.BoxGeometry(w,h,d),coat(color),[x,y,z]);
  const big=wheel(root,-8,10,-29,8,16,red),little=wheel(root,3.4,10,-29,4,8,blue);
  // The two gears share pitch velocity (2:1). Industrial rollers carry
  // ribboned packages past them; the packages never enter the arena.
  for(const x of [-8,3.4]) box(x,5,-30.1,1.62,10,.7,navy);
  box(0,.86,-25.9,32,1.72,2.74,navy);
  box(0,1.78,-25.9,32,.22,2.84,gold);
  const rollers=Array.from({length:21},(_,i)=>({p:[1.5*(i-10),.86,-24.51],r:[PI/2,0,0]}));
  inst(new THREE.CylinderGeometry(.53,.53,.28,10),coat('#82b3d3'),rollers,root);
  const parcel=merged([
    part(new THREE.BoxGeometry(2.5,2.26,2.47),teal),
    part(new THREE.BoxGeometry(2.72,.53,2.62),blue,[0,1.02,0]),
    part(new THREE.BoxGeometry(.42,2.45,2.65),gold,[0,.09,0]),
    ...[-1,1].map(s=>part(new THREE.TorusGeometry(.39,.118,6,10),red,[s*.39,1.53,0])),
  ]);
  const mat=std({vertexColors:true,roughness:.72,color:'#fff2ce'});
  const parcels=Array.from({length:5},(_,i)=>add(root,parcel,mat,[(i-2)*6,3.02,-25.9]));
  const shadow=new THREE.CircleGeometry(1,24);
  const shade=new THREE.MeshBasicMaterial({color:'#713c3a',transparent:true,opacity:.23,depthWrite:false});
  const feet=[0,1].map(()=>add(scene,shadow,shade,[0,0,0],[-PI/2,0,0]));
  return {
    update(time,dt,{kaiser,kaiju}) {
      const t=reduced?0:time;
      big.rotation.z=.27*t;
      little.rotation.z=PI/8-.54*t;
      parcels.forEach((p,i)=>{ p.position.x=(3+i*6+1.38*t)%30-15; });
      feet[0].position.copy(kaiser).setY(.015);
      feet[0].scale.setScalar(1.72/(1+.05*Math.max(0,kaiser.y)));
      feet[1].position.copy(kaiju).setY(.018);
      feet[1].visible=Math.abs(kaiju.x)<30;
      feet[1].scale.setScalar(2.42);
    },
    impact(p,power,kind) {
      if(!reduced) {
        fx?.emit(p,Math.ceil(13*power),rainbow,{speed:3.6,up:3.4,life:.7});
        if(puffs) puffs.emit(p,7,[cream,gold],{ring:true,speed:3,up:1.1,size:1.03,life:.54});
      }
      return kind==='fall'?'ぽーん！':'ぽんっ！';
    },
    wake(p) {
      if(!reduced&&puffs) puffs.emit(p,2,[cream,gold],{speed:1.2,size:.68,life:.34});
    },
  };
}
