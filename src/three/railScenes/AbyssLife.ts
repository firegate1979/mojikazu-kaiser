import * as THREE from 'three';
import { Paint, type Point } from '../RailArt';
import type { RailMotion } from '../RailScene';
import { oval } from './DinoFamily';

const {sin,cos,PI}=Math;
const ink=0x142750, mint=0xa3fff7, pearl=0xfffce7, sun=0xffbe38;

// A single, swept diamond-shaped ray. Bend only the wing tips: the curled
// cephalic fins, eyes, mouth and whip tail stay anchored to the central disc.
function manta(root:THREE.Group) {
  const p=new Paint();
  const at=(i:number,j:number,side:number,layer:number):Point=>{
    const u=i/12,v=j/8;
    const edge=1.76-3.1*u+.28*sin(PI*u);
    const width=3.65*(1-u)**1.52+.18*(1-u);
    const rise=.59*(1-u)*sin(PI*v)**.65+.092*(1-u);
    return [side*5.44*u,layer*rise+.762*u*u,edge-width*v];
  };
  for(const side of [-1,1]){
    for(let i=0;i<12;i++) for(let j=0;j<8;j++) {
      const color=j===0?0x6ff4fc:j===7?0x4cafe2:0x2364a9;
      p.band(at(i,j,side,1),at(i+1,j,side,1),at(i+1,j+1,side,1),at(i,j+1,side,1),
        color,j===0?0x2072ac:j===7?mint:0x374a93);
      p.face(at(i,j,side,-1),at(i+1,j,side,-1),at(i+1,j+1,side,-1),at(i,j+1,side,-1),mint);
    }
    for(const j of [0,8]) for(let i=0;i<12;i++)
      p.face(at(i,j,side,1),at(i+1,j,side,1),at(i+1,j,side,-1),at(i,j,side,-1),pearl);
    // Ribbons of luminous spots, sitting on the actual curved surface.
    for(let i=2;i<10;i++) {
      const [x,y,z]=at(i,2+i%3,side,1);
      oval(p,x,y+.018,z,.112,.055,.084,i%2?mint:0x8aeafa,6,3);
    }
    const horn:Point[]=[[.79*side,0,1.17],[1.09*side,.06,1.74],[1.04*side,.29,2.17],[.91*side,.38,2.28]];
    for(let i=0;i<3;i++) p.beam(horn[i],horn[i+1],.37-i*.069,.31-.065*i,i?mint:0x419bd9);
    oval(p,side*.73,.331,1.315,.349,.379,.34,pearl,10,6);
    oval(p,side*.78,.445,1.526,.243,.285,.221,ink,10,6);
    oval(p,side*.75,.587,1.672,.092,.094,.091,pearl);
  }
  oval(p,0,.003,.71,1.24,.616,1.127,0x219ed5,14,8);
  oval(p,0,-.163,1.173,1.06,.335,.691,mint,14,7);
  for(let i=-5;i<5;i++){
    const lip=(j:number):Point=>[j*.098,-.113+j*j*.006,1.878-j*j*.0042];
    p.beam(lip(i),lip(i+1),.086,.065,ink);
  }
  const tail=(i:number):Point=>[.57*sin(i*.32),-.15+.27*sin(i*.41),-1.48-i*.32];
  for(let i=0;i<12;i++) p.beam(tail(i),tail(i+1),.254-i*.017,.193-i*.011,i>9?mint:0x234b8b);
  const mesh=p.attach(root,'abyss-manta');
  const pos=mesh.geometry.attributes.position, rest=pos.array.slice();
  if(pos instanceof THREE.BufferAttribute) pos.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled=false;
  return (time:number,frame?:Readonly<RailMotion>)=>{
    const t=frame?.reduced?0:time;
    // The outgoing express accompanies the ray, never drags it back across
    // the return curve. The near fin sweeps over the glass, clear of the train.
    const x=frame && frame.along>11 ? -3.1 : Math.min(-3.1,(frame?.position.x??-22)+8.65);
    const z=14.99+1.73*THREE.MathUtils.smoothstep(x,-13.35,-3.1);
    mesh.position.set(x+.99*sin(t*.69),10.13+.36*sin(t*.9),z+.79*cos(t*.67));
    mesh.rotation.set(-.07,.64+.075*sin(t*.59),.09*cos(t));
    for(let i=0;i<pos.count;i++) {
      const a=Math.abs(rest[i*3])/5.44;
      const w=Math.max(0,a-.17);
      if(w) pos.setY(i,rest[i*3+1]+1.72*w*w*sin(t*1.77-2.38*a));
    }
    pos.needsUpdate=true;
  };
}

function jellyGarden(root:THREE.Group) {
  const bells=[[25.87,6,7.84,1.26],[24.73,4.89,4.66,.82],[24.58,6.31,1.76,.92],[16,4.61,4.26,.81],[15.29,4.9,7.58,.54]]
    .map(([x,y,z,size],i)=>{
      const p=new Paint(), color=i%2?0x62fbef:0xff8ada;
      const hood=(j:number,k:number):Point=>{
        const a=j*PI/8,b=k*PI/10,r=1.19*sin(b);
        return [r*cos(a),1.07*cos(b)+.124*cos(a*8)*sin(b)**4,r*sin(a)];
      };
      for(let j=0;j<16;j++) for(let k=0;k<5;k++)
        p.band(hood(j,k),hood(j+1,k),hood(j+1,k+1),hood(j,k+1),k===0?pearl:color,k===4?pearl:color);
      for(let j=0;j<7;j++) {
        const a=2*PI*j/7;
        const tentacle=(k:number):Point=>[.8*cos(a)+.182*sin(k*1.35+a),.08-k*.278,.81*sin(a)+.16*cos(k+a)];
        for(let k=0;k<6;k++) p.beam(tentacle(k),tentacle(k+1),.094,.111,k>3?color:pearl);
      }
      for(const j of [-1,1]) oval(p,.315*j,.456,1.055,.086,.137,.089,ink);
      const bell=p.attach(root,'abyss-jelly');
      bell.position.set(x,y,z);
      bell.rotation.y=-.34;
      return {bell,y,size};
    });
  return (time:number,near:number)=>{
    bells.forEach(({bell,y,size},i)=>{
      const pulse=sin(time*2.09+i*1.37),r=size*(1-.095*pulse);
      bell.scale.set(r,size*(1+.103*pulse),r);
      bell.position.y=y+.25*pulse+near*.59;
      bell.rotation.z=.11*sin(i+.97*time);
    });
  };
}

function wreck(root:THREE.Group) {
  const p=new Paint();
  // Broken hull, tilted deck and a torn, striped sail on the inner bank.
  for(const side of [-1,1]) for(let i=0;i<8;i++){
    const sideAt=(j:number,v:number):Point=>[(j-4)*(1+.13*v),.7+1.94*v+.044*(j-4)**2,
      side*(.61+v*.913)*sin(j*PI/8)**.64];
    for(let j=0;j<5;j++) {
      const h=j/5,l=(j+1)/5;
      if(i===3 && j>2) continue;
      p.face(sideAt(i,h),sideAt(i+1,h),sideAt(i+1,l),sideAt(i,l),j===4?sun:j%2?0x923b38:0xba583d);
    }
    const a=sideAt(i,1),b=sideAt(i+1,1);
    p.tri(a,b,[0,2.61,0],i%2?0xf8bc71:0xe59149);
    if(i>0 && i<7 && i!==3) {
      const [x,y,z]=sideAt(i+.5,.59);
      oval(p,x,y,z,.292,.292,.181,sun);
      oval(p,x,y,z+side*.081,.206,.213,.157,ink);
    }
  }
  p.beam([.59,2.38,0],[-.46,6.81,.16],.27,.26,0x713644);
  p.beam([-2.94,5.72,.1],[2.03,5.72,.1],.2,.16,0xc27a43);
  p.tri([-.46,6.81,.16],[-.23,6,.14],[1.25,6.41,.27],0xff5747);
  for(let i=0;i<8;i++){
    const sail=(j:number,k:number):Point=>[j*.526-2.58+.11*k,5.6-k*.59+(k===3 && j%3===0?.47:0),.19+.47*sin(PI*k/3)];
    for(let k=0;k<3;k++) if(!(k===2 && i===2))
      p.face(sail(i,k),sail(i+1,k),sail(i+1,k+1),sail(i,k+1),i%2?0xff8a54:pearl);
  }
  const hull=p.attach(root,'abyss-shipwreck');
  hull.position.set(4.23,1,5.4);
  hull.rotation.set(.08,1.14,-.17);
  const treasure=new Paint();
  treasure.box(0,0,0,1.84,.68,1.11,0xaa3825);
  treasure.box(0,.68,0,1.97,.17,1.23,sun);
  for(const i of [-1,1]) treasure.box(i*.63,0,0,.21,.86,1.15,sun);
  const chest=treasure.attach(root,'abyss-treasure');
  chest.position.set(5.83,2.1,9.48);
  const gems=new Paint();
  for(let i=0;i<9;i++) oval(gems,.52*(i%3-1),.8+.36*sin(i)**2,Math.floor(i/3)*.31-.31,.296,.243,.27,i%3?0xffed82:mint,6,3);
  const sparkle=gems.attach(root,'abyss-pearls');
  sparkle.position.copy(chest.position);
  return (time:number,near:number)=>{
    sparkle.position.y=chest.position.y+near*(.65+.19*sin(time*3));
    sparkle.material.color.setScalar(1+near*.9);
  };
}

export function abyssLife(root:THREE.Group) {
  const glide=manta(root),jellies=jellyGarden(root),wreckage=wreck(root);
  const ambient=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.152),
    new THREE.MeshBasicMaterial({color:mint,toneMapped:false,transparent:true,opacity:.69,depthWrite:false}),58);
  ambient.name='abyss-bubbles';
  ambient.frustumCulled=false;
  ambient.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(ambient);
  const transform=new THREE.Matrix4();
  const tick=(t:number,m?:Readonly<RailMotion>)=>{
    glide(t,m);
    const near=Math.max(0,1-Math.abs((m?.along??0)-14.5)/1.61);
    jellies(t,m?.branch==='reward'?near:0);
    wreckage(t,m?.branch==='thrill'?near:0);
    for(let i=0;i<ambient.count;i++) {
      const u=(t*(.124+.011*(i%4))+i*.423)%1;
      const x=i%3===0?24.45:i%3===1?4.96:-13.68;
      const z=i%3===0?5.32:i%3===1?5.44:10.18;
      const size=sin(u*PI)*(.53+.32*(i%3));
      transform.makeScale(size,size,size).setPosition(x+1.5*cos(i*4.55+u),2+u*8,z+2.01*sin(i*8.46));
      ambient.setMatrixAt(i,transform);
    }
    ambient.instanceMatrix.needsUpdate=true;
  };
  tick(0);
  return tick;
}
