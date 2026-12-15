import * as THREE from 'three';
import { Paint, type Point } from '../RailArt';
import type { RailMotion } from '../RailScene';
import { oval } from './DinoFamily';
import { lawn } from './DinoForest';

const {sin,cos,PI}=Math;
const mint=0xcdfff5, aqua=0x59e6df, jade=0x12afac, blue=0x0586b6;

function speckledEgg(p:Paint,x:number,y:number,z:number,s:number,base:number,spot:number) {
  oval(p,x,y,z,s*.673,s*.989,s*.679,base,12,8);
  for(let i=0;i<13;i++) {
    const a=i*2.4,h=.796*sin(i*4.13),r=s*.665*Math.sqrt(1-h*h),d=s*(i%2?.091:.119);
    oval(p,x+cos(a)*r,y+s*h,z+sin(a)*r,d,d*1.16,d,spot,6,4);
  }
}

function nest(root:THREE.Group) {
  const p=new Paint(),x=24.14,z=5.52;
  p.drum(x,lawn+.005,z,2.55,2.55,.025,0x578738,12);
  p.drum(x,lawn+.022,z,1.89,2.082,.565,0x824326,13);
  p.drum(x,lawn+.578,z,1.94,1.91,.113,0xe3a238,13);
  // Overlapping reed strands, hand placed on the rim, with twigs sticking
  // out a little further than the silhouette of a perfect cylinder.
  for(let i=0;i<42;i++) {
    const a=i*2.4,r=1.95+.14*sin(i*7.81);
    const high=.27+.56*(i%4)/3;
    const at=(angle:number,rr:number,h:number):Point=>[x+rr*cos(angle),lawn+h,z+rr*sin(angle)];
    p.beam(at(a-.34,r+.18,high),at(a+.43,r+.12,high+.274),.192,.132,
      [0xf8bb4b,0xab5429,0xffdb69,0xd49436][i%4]);
    if(i%2===0) p.tri(at(a,1.92,.216),at(a+.146,2.07,.258),at(a+.19,2.7,.598),i%3?0x78b83b:0xa9c739);
  }
  speckledEgg(p,x-.66,5.53,z+.682,.94,0xfff3bd,0xe6812e);
  speckledEgg(p,x+.716,5.61,z+.536,1.03,0xe1ffe9,0x288a81);
  p.attach(root,'dino-egg-nest');
  const egg=new Paint();
  speckledEgg(egg,0,0,0,1.164,0xfff9ce,0x1e9d93);
  const shell=egg.attach(root,'dino-waking-egg');
  shell.position.set(x-.06,5.713,z-.639);
  return (t:number,approach:number)=>{
    shell.rotation.z=.144+.165*approach*sin(t*6.8);
    shell.position.y=5.713+approach*.18*sin(t*3.4)**2;
  };
}

// A stream runs over a real ledge above the inner track. The screen of
// falling water hangs between that line and the central pool. Fade ONLY the
// overhead rock and veil near an occupied track; the gorge stays in place.
function waterfall(root:THREE.Group) {
  const cliff=new Paint();
  for(const [i,[x,z,r,h]] of [
    [4.67,5.6,2.57,6.47],[3.23,2.28,1.91,4.88],[5.85,2.89,1.54,5.33],
    [5.53,5.69,1.82,4.77],[5.69,8.29,1.89,3.68],[4.56,10.03,1.51,2.81],
    [7.14,7.85,1.23,2.22],[7.12,2.21,1.27,2.48],[6.19,.43,1.12,1.4],
  ].entries()) {
    const h0=h*.31;
    cliff.drum(x,lawn,z,r*1.14,r,h0,0x4f635a,7);
    cliff.drum(x,lawn+h0,z,r,r*.88,h-h0,0x847369,7);
    cliff.drum(x,lawn+h*.662,z,r*.971,r*.961,.21,0xa39075,7);
    cliff.drum(x,lawn+h,z,r*.932,r*.835,.276,i%2?0x67b136:0x46933a,7);
    cliff.drum(x,lawn+h+.263,z,r*.833,r*.715,.149,0xadd347,7);
  }
  // The smaller flume and white foam halo remain visible from either bank.
  for(let i=0;i<4;i++) {
    const z=4.42+i*.49;
    cliff.band([6.52,9.62,z],[6.52,9.62,z+.5],[7.11,4.38,z+.5],[7.11,4.38,z],i%2?aqua:jade,blue);
  }
  cliff.drum(7.13,4.215,5.39,1.249,1.162,.072,aqua,11,1.24);
  cliff.drum(14.53,.212,5.72,2.107,2.057,.115,0x38cad4,13,1.358);
  for(let i=0;i<19;i++) {
    const a=i*2.43;
    oval(cliff,14.21+.612*cos(a),.402+.17*sin(a*2),5.55+1.83*sin(a),.48,.39,.553,i%3?mint:aqua,7,4);
  }
  cliff.attach(root,'dino-waterfall-pool');

  const pass=new Paint();
  pass.box(9.78,8.91,5.46,6.61,.697,3.793,0x604f49);
  pass.box(9.78,9.594,5.46,6.61,.197,3.85,0x899e4c);
  for(const sign of [-1,1]) for(let j=0;j<7;j++) {
    const x=6.67+j*.99,z=5.46+sign*1.86;
    pass.drum(x,8.443+.31*cos(j*4),z,.373,.638,1.277,0x897462,6,.76);
    pass.drum(x,9.66,z,.626,.499,.28,j%2?0x70aa3c:0xadcf52,6,.815);
  }
  for(let j=0;j<11;j++) {
    const z=3.8+j*.306,c=[0x99fff4,aqua,0x3ed1de,0xbceee6,jade][j%5];
    const lane=(r:number,dz:number):Point=>[13.099+r*.994,9.843-9.637*r*r,z+dz+.14*sin(j)*r];
    pass.band([6.14,9.954,z],[6.14,9.954,z+.314],lane(0,.314),lane(0,0),blue,c);
    for(let j=0;j<8;j++) {
      const a=j/8,b=(j+1)/8;
      pass.band(lane(a,0),lane(a,.314),lane(b,.314),lane(b,0),j<2?mint:c,j<1?mint:c);
    }
  }
  const veil=pass.attach(root,'dino-waterfall-pass');
  veil.material.transparent=true;

  veil.material.forceSinglePass=true;

  // One draw for every moving streak and flying droplet. The matrix object
  // is reused; scene disposal includes both the geometry and instance data.
  const droplets=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({color:0xeaffff,toneMapped:false}),32);
  droplets.name='dino-spray';
  droplets.frustumCulled=false;
  droplets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const matrix=new THREE.Matrix4();
  root.add(droplets);
  return (time:number,cut:number,battle:boolean)=>{
    veil.visible=!(battle && cut===1);
    veil.material.opacity=1-.901*cut;
    veil.material.depthWrite=cut===0;
    for(let i=0;i<droplets.count;i++) {
      const v=(time*(.76+(i%4)*.136)+i*.382)%1;
      if(i<16) {
        const w=(.089-.051*cut)*sin(v*PI);
        matrix.makeScale(w,w*5,w).setPosition(13.21+v,9.81-v*v*9.46,3.87+.199*i+.1*sin(i));
      } else {
        const a=i*2.4,r=(.69+.842*v),w=.122*sin(v*PI);
        matrix.makeScale(w,w*1.6,w).setPosition(14.22+r*cos(a),.41+4.74*v*(1-v),5.58+1.51*r*sin(a));
      }
      droplets.setMatrixAt(i,matrix);
    }
    droplets.instanceMatrix.needsUpdate=true;
  };
}

function seedLeaves(root:THREE.Group) {
  const gust=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({color:0xffea65,toneMapped:false}),7);
  gust.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  gust.name='dino-wheel-leaves';
  gust.frustumCulled=false;
  const matrix=new THREE.Matrix4(),scale=new THREE.Vector3(.069,.021,.144);
  root.add(gust);
  return (time:number,motion?:Readonly<RailMotion>)=>{
    gust.visible=!!motion?.moving && !motion.reduced && motion.along<12;
    if(!motion || !gust.visible) return;
    gust.position.copy(motion.position);
    for(let i=0;i<gust.count;i++) {
      const a=i*2.4+time*4,t=(i*.452+2.25*time)%1;
      matrix.makeRotationY(a).scale(scale).setPosition(-t*2.3,.71*sin(t*PI),sin(a)*.42+(i%2?1:-1)*(1+t*.343));
      gust.setMatrixAt(i,matrix);
    }
    gust.instanceMatrix.needsUpdate=true;
  };
}

export function fork(root:THREE.Group) {
  const egg=nest(root),water=waterfall(root),leaves=seedLeaves(root);
  const tick=(time:number,motion?:Readonly<RailMotion>)=>{
    const at=motion?.along??0;
    const near=motion?.branch==='reward'?Math.max(0,1-Math.abs(at-14.5)/1.63):0;
    egg(time,near);
    // At 14 the opponent stands inside the falls even though the engine
    // is still on the approach. Preserve the full waterfall at idle there.
    const part=motion?.question && at===14?1:
      THREE.MathUtils.smoothstep(at,14.06,14.32)*(1-THREE.MathUtils.smoothstep(at,15.64,15.94));
    water(time,motion?.branch==='thrill'?part:0,!!motion?.question);
    leaves(time,motion);
  };
  tick(0);
  return tick;
}
