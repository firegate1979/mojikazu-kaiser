import * as THREE from 'three';
import { Paint, type Point } from '../RailArt';
import type { RailRoute } from '../RailRoute';
import { oval } from './DinoFamily';

const {sin,cos,PI}=Math;
type XZ = [number,number];
export const lawn=4.2;
const shade=0x376b4f, reed=0x4f9c47, moss=0x85bd3e, straw=0xffd36b;
const paintStone=0xceaf7b, grout=0x735d51, blue=0x119daa;

function river(p:Paint) {
  // The gorge is a real opening through the plateau, with a graduated
  // waterline. No terrain remains under the bridge or inside the falls.
  const lagoon:XZ[]=[[12.56,2.32],[13.52,1.16],[16.98,1.48],[18.46,2.48],[18.9,5.81],
    [18.36,8.45],[16.31,9.56],[13.34,9.34],[12.46,8.12],[12.03,4.73]];
  const gorge:XZ[]=[[-7.28,-3.45],[-6.68,-5.46],[-6.46,-7.28],[-8.46,-9.74],[-7.54,-13.23],
    [-8.32,-16.46],[-6.6,-18.87],[-2.34,-18.62],[-.84,-16.11],[-1.18,-13.56],[1.94,-11.4],
    [1.41,-9.1],[2.05,-7.18],[1.17,-4.33],[1.45,-2.31],[-.42,.14],[-3.81,.82],[-6.57,-.74]];
  const pond:XZ[]=[[-26.71,26.08],[-22.68,22.45],[-18.85,23.06],[-16.54,21.87],[-12.4,22.28],
    [-11.6,24.65],[-8.59,25.76],[-6.56,28.1],[-10.39,32.12],[-20.76,31.57]];
  const rim:XZ[]=[[-61,-63],[57,-63],[57,61],[-61,61]];
  const points=(v:XZ[])=>v.map(([x,z])=>new THREE.Vector2(x,z));
  const pools=[lagoon,gorge,pond], field=[...rim,...pools.flat()].map(([x,z]):Point=>[x,lawn,z]);
  const triangles=THREE.ShapeUtils.triangulateShape(points(rim),pools.map(points));
  for(const [i,j,k] of triangles) p.tri(field[i],field[j],field[k],0x99c958);
  p.band([-62,.12,-64],[62,.12,-64],[62,.12,62],[-62,.12,62],0x0d798b,0x7ef6d8);
  for(const rim of pools) {
    const ring=rim.map(([x,z],i)=>{
      const a=rim[(i+rim.length-1)%rim.length],b=rim[(i+1)%rim.length];
      const angle=Math.atan2(b[1]-a[1],b[0]-a[0]), v=.14*sin(i*7.6);
      const at=(w:number,y:number):Point=>[x-w*sin(angle),y,z+w*cos(angle)];
      return [at(-.47,lawn+.004),at(0,lawn),at(.08,4.03),at(.2,3.68+v),at(.12,3.27+v),
        at(.36,2.32+v),at(.42,2.05+v),at(.39,1.21),at(.78,.1),at(1.2,.16)];
    });
    const inks=[0x79af46,0xbedd60,0x569844,0x806455,0xa68a64,0x6e5e56,0x847569,0x476e64,0x55d7c9];
    for(let i=0;i<ring.length;i++) {
      const a=ring[i], b=ring[(i+1)%ring.length];
      inks.forEach((ink,j)=>{
        const k=j<2?1:.83+.12*sin(i*9+j*3);
        p.tri(a[j],b[j],b[j+1],ink,k);
        p.tri(a[j],b[j+1],a[j+1],ink,k+.07);
      });
    }
  }
  for(let i=0;i<108;i++) {
    const x=i%2?-4.54+3.9*sin(i*7):15.2+2.82*cos(i*8),z=i%2?-9.8+8.8*sin(i*3):5.1+3.83*sin(i);
    const w=.18+.28*cos(i*2)**2;
    p.face([x-w,.2,z],[x,.2,z-.05],[x+w,.2,z-.1],[x-.12,.2,z+.06],i%3?0x7de7d5:0xe3fffe);
  }
}

/** A small 3-span viaduct across the turquoise gorge on the return stroke. */
function bridge(p:Paint,route:RailRoute) {
  const start=9.87,span=.589;
  const at=(k:number,side:number,height:number):Point=>{
    const a=route.point(k),t=route.tangent(k);
    return [a.x-t.z*side,height,a.z+t.x*side];
  };
  for(let i=0;i<=3;i++) {
    const knot=start+i*span, [x,,z]=at(knot,0,0);
    const t=route.tangent(knot),theta=Math.atan2(t.z,t.x);
    p.box(x,0,z,.72,2.69,2.75,grout,theta);
    p.box(x,.24,z,1.09,.51,3.19,paintStone,theta);
    p.box(x,2.18,z,.93,.37,2.99,paintStone,theta);
    if(i===3) break;
    const arch=(j:number,s:number,r:number):Point=>{
      const a=PI*j/8;
      return at(knot+span*(1-cos(a))*.5,s,2.38+r*sin(a));
    };
    for(let j=0;j<8;j++) {
      p.face(arch(j,-1.3,1.29),arch(j,1.3,1.29),arch(j+1,1.3,1.29),arch(j+1,-1.3,1.29),grout);
      const ka=knot+span*(1-cos(j*PI/8))*.5,kb=knot+span*(1-cos((j+1)*PI/8))*.5;
      p.face(at(ka,-1.44,lawn),at(kb,-1.44,lawn),at(kb,1.44,lawn),at(ka,1.44,lawn),0x948678);
      for(const sign of [-1,1]) {
        const a=1.31*sign,b=1.347*sign;
        p.face(arch(j,a,1.29),arch(j+1,a,1.29),at(kb,a,lawn),at(ka,a,lawn),0xb58961);
        p.face(arch(j,b,1.29),arch(j+1,b,1.29),arch(j+1,b,1.57),arch(j,b,1.57),j%2?0xfad58d:0xffe6ad);
        p.beam(at(ka,b,4.13),at(kb,b,4.13),.219,.219,0xf1cf93);
        p.beam(at(ka,b,4.62),at(kb,b,4.62),.113,.113,0xb04922);
        if(j%2===0) p.beam(at(ka,b,4.14),at(ka,b,4.74),.128,.128,0x773d25);
      }
    }
  }
}

// A full cycad and a shorter fan. Each species is authored just once, then
// the whole valley is rendered as two instanced, vertex-coloured meshes.
function fern(root:THREE.Group,sites:number[][],tall:boolean) {
  const p=new Paint(), h=tall?2.61:.32;
  p.drum(0,.007,0,tall?1.98:1.21,tall?1.9:1.12,.015,tall?0x539746:0x6da83b,9,.75);
  if(tall) {
    for(let j=0;j<4;j++) p.drum(0,h*j/4,0,.342-.039*j,.429-.043*j,h/4,j%2?0x6f4535:0x946340,6);
    for(let i=0;i<4;i++) {
      const a=i*PI*.5;
      p.tri([0,.61,0],[.76*cos(a),.031,.76*sin(a)],[.41*cos(a+.54),.029,.41*sin(a+.54)],0x725039);
    }
  }
  for(let i=0;i<9;i++) {
    const a=2*PI*i/9, reach=tall?1.87+.25*cos(i*7):.88+.24*sin(i*4);
    const len=tall?.75+.19*sin(i*9):.46+.16*cos(2*i);
    const at=(f:number,w=0,dy=0):Point=>[reach*f*cos(a)-w*sin(a),
      h+len*sin(f*2.74)-(tall?.76:-.12)*f+dy,reach*f*sin(a)+w*cos(a)];
    const ink=tall?[0x39a465,0x249566,0x1c9264][i%3]:[0xa9d832,0x62b12a,0x62c145][i%3];
    const ribs=tall?4:3;
    for(let j=0;j<ribs;j++) {
      const v=j/ribs,t=(j+1)/ribs,w=(tall?.371:.186)*sin((v+.07)*PI);
      const b=(tall?.39:.196)*sin((t-.04)*PI);
      for(const d of [-1,1]) p.face(at(v),at(t),at(t+.037,b*d,-b*.36),at(v+.078,w*d,-.5*w),ink,d===1?1.13:.73);
    }
    if(!tall) continue;
    p.tri(at(.23,-.024,.036),at(.56,0,.042),at(.23,.024,.036),0xb2e05d);
  }
  if(tall) for(const s of [-1,1]) {
    p.drum(.21*s,h-.39,.17,.16,.17,.226,0xf27021,4);
    p.drum(.18*s,h-.18,.16,.183,0,.199,straw,4);
  }
  const unit=p.attach(root,'sprout');
  unit.removeFromParent();
  const plants=new THREE.InstancedMesh(unit.geometry,unit.material,sites.length);
  const m=new THREE.Matrix4(), scale=new THREE.Vector3();
  sites.forEach(([x,z,s,y=lawn],i)=>{
    m.makeRotationY(i*1.73).scale(scale.setScalar(s)).setPosition(x,y,z);
    plants.setMatrixAt(i,m);
  });
  plants.instanceMatrix.needsUpdate=true;
  plants.name=tall?'dino-tree-ferns':'dino-fern-understorey';
  root.add(plants);
}

// A three-toed track led into this world during the gate teaser. The same
// central pad and three toe impressions lead through the valley here.
function tracks(p:Paint) {
  for(let i=0;i<9;i++) {
    const x=-21.6+2.97*i,z=12.85+.61*cos(i*PI)+.61*sin(.39*i);
    const s=i%2?.46:.64;
    p.drum(x,lawn+.011,z,s,s*.88,.012,0x73933e,9,.84);
    p.drum(x,lawn+.023,z,s*.776,s*.776,.004,0x4e7542,9,.78);
    for(let j=-1;j<=1;j++) p.drum(x+s*(1.14-.26*j*j),lawn+.016,z+j*.683*s,.3*s,.28*s,.012,0x577942,7,.81);
  }
}

function groundCover(p:Paint,root:THREE.Group) {
  const high=[
    [-24.2,13,1.31],[-23,8,1.51],[-20.7,5,1.28],[-14.2,4.6,1.06],[-11.6,3.36,1.63],
    [-7.3,4.4,1.14],[-3.51,3.72,.73],[1.38,3.14,1.41],[-25.6,20.2,.71],
    [-21.9,21.77,.75],[-11.34,20.7,.59],[-5.64,22.49,.83],[2.64,23.74,.63],
    [11.46,21.93,1.16],[16.2,19.76,.81],[19.84,14.61,1.13],[25.39,12.65,1.19],[28.3,4.5,1.58],
    [24.21,-.75,1.13],[21.02,-5.47,.93],[16.5,-11.05,1.61],[12.41,-12.36,1.11],
    [5.51,-11.78,1.07],[3.96,-16.85,1.25],[-14.05,-.34,.64],[-23.42,-6.73,1.23],
    [-24.39,-12.91,1.4],[-25.28,-17.96,.87],[-19.72,-23.65,1.37],[-14.59,-26.47,.99],
    [-7.31,-28.79,1.29],[2.43,-29.19,1.3],[5.21,-26.83,.81],[9.22,-23.32,1.18],
    [11.56,-20.61,1.03],[-13.83,-15.75,.88],[-12.9,-10.24,.81],[2,13.5,.85],[6.29,15.53,.72],
  ];
  const low=[
    [-23.5,15.54,.8],[-21.1,19.72,1.05],[-19.2,19.08,.91],[-16.3,20.99,.85],[-14.3,18.84,1.2],
    [-10.35,19.4,.96],[-7.9,20.42,1.1],[-5.1,14.91,.92],[-1.64,14.88,.67],[1.1,15.68,1.08],
    [3.3,16.58,.84],[7.8,13.65,1.24],[9.6,10.83,.86],[10.34,15.38,1.12],[16.2,12,.69],
    [21.87,11.39,1.05],[23.02,8.31,.79],[24.3,2.82,.86],[18.37,-3.01,.82],[14.6,-7.9,1.15],
    [7.6,-3.14,.99],[4.22,-4.87,1.19],[2.79,-12.48,.74],[-7.72,-8.38,.72],[-10.69,-.92,.85],
    [-16.12,-2.92,1.29],[-20,-6.85,1.19],[-22.14,-10.78,.99],[-15.79,-12.04,1.24],
    [-22.17,-16.85,1.38],[-9.84,-18.39,.94],[-4.03,-20.23,.85],[2.8,-19.43,.87],
    [6.57,-21.42,1.08],[8.29,-.14,.83],[-21.53,9.55,.79],[-13.8,5.95,.76],[4.09,8.33,.96],
  ];
  // Distant silhouettes. Irregular spacing leaves negative space behind
  // the heads instead of a dense hedge plastered across the entire frame.
  for(let i=0;i<12;i++) {
    const theta=i*PI/6, r=31+2.7*sin(2.81*i);
    const x=r*cos(theta),z=1.12*r*sin(theta);
    if(z>21 && x<-9) continue;
    high.push([x,z,1.41+.52*sin(i*1.18)]);
  }
  fern(root,high,true);
  fern(root,low,false);
  for(const [i,[x,z,s]] of [...high,...low].entries()) {
    const q=i*2.43;
    for(let j=0;j<7;j++) {
      const a=j*2*PI/7,b=(j+1)*2*PI/7;
      p.tri([x,lawn+.005,z],[x+s*1.68*cos(a),lawn+.005,z+s*1.23*sin(a)],
        [x+s*1.68*cos(b),lawn+.005,z+s*1.23*sin(b)],i%3?0x81b545:0xa5d353);
    }
    for(let j=0;j<5;j++) {
      const a=q+j*1.54, u=x+cos(a)*s*1.24,v=z+sin(a)*s*1.06;
      const ink=i%5===0?0xf16046:i%3===0?straw:0xd8ec80;
      p.tri([u-.12,lawn+.031,v],[u,lawn+.038,v+.11],[u+.1,lawn+.34,v+.08],reed);
      p.tri([u+.11,lawn+.042,v+.1],[u,lawn+.22,v-.08],[u-.18,lawn+.034,v],moss);
      if(j===2 || j===4) p.drum(u,lawn+.22,v,.12,0,.176,ink,4);
    }
  }
  // A yellow-green verge, littered with seed leaves rather than unbroken
  // flat colour. Keep it below the rail ties and clear of the water.
  for(let i=0;i<270;i++) {
    const x=26*sin(4.75*i),z=25*sin(i*9.24);
    if((x>-9&&x<2.3&&z<1.2&&z>-19)||(x>11.9&&x<19&&z>0&&z<10)||z>21&&x<-9) continue;
    const r=.14+.18*sin(2.31*i)**2;
    p.face([x-r,lawn+.009,z],[x,lawn+.01,z-r*.36],[x+r,lawn+.01,z-.05],
      [x+r*.18,lawn+.01,z+r*.38],i%3?0x83b449:0xb2d853);
  }
}

function station(p:Paint) {
  const cream=0xffebbb, roof=0xe44e3a;
  p.box(-23.32,lawn,17.62,2.49,.051,3.29,0xdbbd87,-.204);
  p.box(-20.87,lawn,14.49,5.73,.38,1.08,paintStone,-.18);
  p.box(-21.04,4.58,15.02,5.53,.056,.083,straw,-.18);
  p.box(-22.48,lawn,13.43,2.37,1.84,2.34,cream);
  p.box(-22.48,5.09,13.43,2.42,.71,2.38,0x22687b);
  for(const d of [-1,1]) p.box(-22.48+d*.53,4.66,14.64,.095,1.33,.11,cream);
  p.box(-22.48,6.03,13.43,2.9,.21,2.89,roof);
  for(let j=0;j<4;j++) p.box(-22.48,6.24+j*.14,13.43,2.68-.37*j,.14,2.68-.37*j,j%2?0xd03e32:roof);
  p.drum(-22.48,6.79,13.43,.245,.21,.31,straw,8);
  p.drum(-22.48,7.1,13.43,.22,0,.44,straw,8);
  for(const x of [-21,-18.71]) p.box(x,4.56,14.49,.17,1.67,.17,grout);
  p.box(-19.89,6.14,14.49,2.92,.17,.98,blue);
  p.box(-19.89,6.23,14.49,2.85,.132,.78,0x34b59a);
  p.box(-19.89,6.04,14.94,2.94,.117,.085,straw);
}

function karst(p:Paint,x:number,z:number,s:number) {
  const r=(i:number,h:number,f:number):Point=>{
    const a=PI*(i%8)/4, d=s*f*(1+.15*cos((i%8)*5.33+x));
    return [x+d*cos(a)+s*h*.14,lawn+s*(h+.079*sin(a*3)),z+d*sin(a)*.82];
  };
  const cuts=[[0,1.21],[.54,1.05],[.69,1.04],[1.04,.73],[1.22,.77],[1.33,.49]];
  const inks=[shade,0x566156,0x778360,0x977859,0x347444,0x72af3a];
  for(let i=0;i<8;i++) {
    for(let j=1;j<cuts.length;j++) {
      const [h,w]=cuts[j-1],[y,d]=cuts[j];
      p.face(r(i,h,w),r(i+1,h,w),r(i+1,y,d),r(i,y,d),inks[j],.85+.15*sin(i+j));
    }
    p.tri(r(i,1.33,.49),r(i+1,1.33,.49),[x+.18*s,lawn+1.47*s,z],0xb0d954);
  }
}

export function forest(root:THREE.Group,route:RailRoute) {
  const p=new Paint();
  river(p);
  bridge(p,route);
  tracks(p);
  groundCover(p,root);
  station(p);
  for(const [x,z,s] of [
    [-26,10,4.9],[-21,-.36,4.25],[-16.5,1.4,2.96],[-10,1.8,1.55],[-30,19,4.2],
    [28,16,3.93],[29,-3,4.91],[24,-11,5.5],[7,-29,5.12],[-7.55,-31,6.2],[-18,-32,6.5],
    [-28,-23,4.22],[-26,-9.07,3.66],[15.71,-13.62,3.52],[17.11,-23.4,8.81],[7.29,11.51,1.14],
  ]) karst(p,x,z,s);
  // Tucked among rocks, away from the rolling stock envelope.
  for(const [x,z] of [[-17.68,20.5],[-8.65,19.61],[12.92,20.54],[23.22,10.13],[-22,-7.51],[7.22,-12.3],[-13.9,-16.78]]) {
    oval(p,x,4.59,z,1.06,.8,.87,0x847863,8,4);
    oval(p,x-.29,4.96,z+.12,.87,.48,.69,reed,7,4);
    oval(p,x+.83,4.38,z+.44,.54,.45,.49,0xc2a676,7,4);
  }
  p.attach(root,'dino-fern-valley');
}
