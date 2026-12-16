import * as THREE from 'three';
import type { Branch } from '../../game/sugoroku';
import { Paint, type Point } from '../RailArt';
import { makeRailRoute } from '../RailRoute';
import type { RailMotion, RailScene } from '../RailScene';
import { abyssLife } from './AbyssLife';
import { oval } from './DinoFamily';

const {sin,cos,PI}=Math;
const blue=0x174775, navy=0x132c4c, cyan=0x44dfed, ice=0xcdffff, mango=0xffba3d;
const route=makeRailRoute({
  main:[
    [-22,4.65,16.2],[-15.91,4.65,17.91],[-9.13,4.65,19.11],[-1.82,4.65,19.35],
    [5.93,4.65,18.18],[14.25,4.65,14.6],[15.25,4.65,9.1],[15.25,4.65,1.8],
    [14.4,4.65,-4.51],[9.74,4.65,-8.44],[2.75,4.65,-8.53],[-3.93,4.65,-6.26],
    [-10.69,4.65,-4.97],[-17.36,4.65,-7.45],[-19.8,4.65,-13.96],
    [-16.54,4.65,-20.97],[-9.31,4.65,-23.47],[-2.51,4.65,-23.47],[4.27,4.65,-23.47],
  ],
  reward:[[20.6,4.65,8.98],[20.36,4.65,1.65]],
  thrill:[[10.19,4.65,8.67],[10.05,4.65,1.81]],
  ballast:0x253d69,steel:0xffefba,sleeper:0x31a2b4,
});

// A deep trough separates the coral shelves. Painted caustics and coloured
// tips, rather than a costly post-process, keep their colour on the lite path.
function reef(root:THREE.Group) {
  const floor=new Paint(),sand=new Paint();
  const bed=(x:number,z:number):Point=>[x,.27*sin(x*.34+z*.17)+.21*cos(z*.4+x*.07),z];
  for(let x=-57;x<57;x+=3) for(let z=-57;z<57;z+=3){
    const v=.78+.15*sin(.39*x+.48*z)+.16*cos(.32*z);
    const tint=cos(.117*x+z*.23)>.17?0x136da2:0x135786;
    floor.face(bed(x,z),bed(x+3,z),bed(x+3,z+3),bed(x,z+3),tint,v);
  }
  for(let i=0;i<260;i++) {
    const x=36*sin(23.39*i),z=34*sin(35.75*i);
    const r=.23+.31*(i%4);
    const glint=(j:number,h:number):Point=>{
      const [a,b,c]=bed(x+r*j,z+.26*cos(j+i)+h);
      return [a,b+.12,c];
    };
    for(let j=0;j<3;j++) floor.face(glint(j,0),glint(j+1,0),glint(j+1,.08),glint(j,.08),0x218caf);
  }
  floor.attach(root,'abyss-seabed');
  const banks=[
    [-22,12,4.2],[-18,8.71,3.25],[-13,11.12,3.47],[-6,12.23,2.87],[1,13.54,2.11],
    [-18,25,4],[-10,25,3.21],[-1.47,26.81,3.93],[7.11,25.32,3.75],[16.68,21.77,2.81],
    [24.77,13.12,3.26],[25,5.51,4],[25.23,-1.71,3.59],[17.86,-9.75,3.18],
    [15.54,5,2.79],[4.63,5.47,5.67],[-1.8,1.23,3.6],[-8,2.65,3.44],
    [-17.44,.34,3.72],[-23.46,-3.13,3.74],[-27,-13.76,4.2],[-26.13,-21.24,3.92],
    [9,-14.55,3.82],[1.45,-15,3.16],[-5.6,-13.53,3.25],[-11.5,-14.29,4.24],
    [-6.17,-31.78,5.41],[4.33,-31.02,4.47],[12.25,-25.49,4.66],
  ];
  const spires:number[][]=[];
  banks.forEach(([x,z,r],i)=>{
    const h=i===15?1.97:1.16+.31*(i%5);
    sand.drum(x,-1,z,r*1.47,r*.97,h+.97,blue,10,.91);
    sand.drum(x,h-.03,z,r*.98,r*.81,.34,i%3?0x209daa:0x368ac1,10,.91);
    sand.drum(x,h+.298,z,r*.81,r*.74,.18,i%4===0?0x96e2bf:0x43c3be,10,.91);
    if(i===15) return;
    for(let j=0;j<6;j++){
      const a=i+j*2.41;
      const u=x+r*.56*cos(a),v=z+r*.49*sin(a);
      if(j%3===0) spires.push([u,h+.44,v,.65+.53*sin(2.2*i+j)**2]);
      else {
        const y=h+.47;
        sand.drum(u,y,v,.52,.41,.46,0x1e838e,7);
        for(let k=0;k<8;k++){
          const w=k*PI*.25;
          sand.tri([u+.37*cos(w),y+.38,v+.37*sin(w)],[u+.43*cos(w+.85),y+.38,v+.43*sin(w+.85)],
            [u+.73*cos(w),y+.69+sin(k)**2*.74,v+.66*sin(w)],k%2?0x85ec74:0x23c19d);
        }
      }
    }
  });
  sand.attach(root,'abyss-shelves');
  for(const [n,ink] of [0xff546f,0xffad3f,0xa465fa].entries()) {
    const p=new Paint();
    p.drum(0,0,0,.231,.139,1.69,ink,7);
    for(const j of [-2,-1,1,2]){
      const d=Math.sign(j),y=.97-.29*Math.abs(j);
      const stem:Point=[0,y,0],knee:Point=[d*.78,y+.32,j*.24],tip:Point=[d*.81,y+1.11,j*.24];
      p.beam(stem,knee,.24,.27,ink);
      p.beam(knee,tip,.24,.23,ink);
      p.beam([d*.79,y+.67,j*.24],[d*1.27,y+1.09,j*.23],.159,.16,ink);
      oval(p,...tip,.162,.183,.162,0xffefb2,5,2);
    }
    oval(p,0,1.7,0,.168,.216,.168,0xfffcbb,5,2);
    const base=p.attach(root,'coral-source');
    const instances=spires.filter((_,i)=>i%3===n);
    const coral=new THREE.InstancedMesh(base.geometry,base.material,instances.length);
    coral.name='abyss-coral';
    root.remove(base);
    const matrix=new THREE.Matrix4(),scale=new THREE.Vector3();
    instances.forEach(([x,y,z,s],i)=>coral.setMatrixAt(i,matrix.makeRotationY(i*1.7).scale(scale.setScalar(s)).setPosition(x,y,z)));
    root.add(coral);
  }
}

// Each cross section is oriented on the true spline, including both bends.
// The glass is a depth-read-only membrane. Opaque keel & support shoes are
// below rail height. Fade the local overhead ribs, not the whole landscape.
function galleries(root:THREE.Group) {
  const viaduct=new Paint(),film=new Paint();
  const frame=(u:number,lane:Branch|null)=>{
    const p=route.point(u,lane),d=route.tangent(u,lane);
    return (off:number,y:number):Point=>[p.x-d.z*off,p.y+y,p.z+d.x*off];
  };
  const ribs:{mesh:ReturnType<Paint['attach']>,world:THREE.Vector3}[]=[];
  for(const [a,b,lane] of [[0,18,null],[5.24,7.76,'thrill']] as const) {
    const n=Math.ceil((b-a)*7);
    for(let i=0;i<n;i++){
      const from=a+(b-a)*i/n,to=a+(b-a)*(i+1)/n;
      const f=frame(from,lane),g=frame(to,lane);
      const fork=from>5 && from<8;
      for(const s of [-1,1]) {
        viaduct.face(f(1.24*s,-.38),g(1.24*s,-.38),g(1.06*s,-.89),f(1.06*s,-.89),blue);
        viaduct.beam(f(1.16*s,-.41),g(1.16*s,-.41),.23,.14,fork&&lane?mango:cyan);
      }
      if(i%5===0){
        const [x,,z]=f(0,0);
        viaduct.drum(x,-.67,z,.72,.43,4.12,0x316f91,8);
        viaduct.drum(x,3.45,z,.51,1.17,.81,navy,8);
        viaduct.drum(x,3.49,z,.61,.72,.11,mango,8);
      }
    }
  }
  for(const [start,end,count] of [[.53,3.79,6],[8.87,12.56,6],[14.43,15.78,3]]) {
    const at=(s:number)=>{
      const f=frame(start+(end-start)*s/count,null);
      return (j:number):Point=>f(2.08*cos(j*PI/16),.49+2.37*sin(j*PI/16));
    };
    for(let i=0;i<=count*4;i++){
      const a=at(i/4);
      if(i>0){
        const b=at((i-1)/4);
        for(let j=0;j<16;j++) film.face(a(j),b(j),b(j+1),a(j+1),j===4||j===12?ice:cyan);
        for(const side of [0,16]){
          const h=side===0?1:-1;
          const bottom=(p:Point):Point=>[p[0],4.24,p[2]];
          const u=bottom(a(side)),v=bottom(b(side));
          film.face(a(side),b(side),v,u,cyan);
          viaduct.beam(u,v,.17,.174,h>0?cyan:ice);
          viaduct.beam(u,frame(start+(end-start)*i/(4*count),null)(h*1.11,-.76),.155,.18,0x367ca1);
        }
      }
      if(i%4) continue;
      const frameArt=new Paint();
      for(let j=0;j<16;j++) {
        frameArt.beam(a(j),a(j+1),.135,.177,j%4===0?ice:0x88e4f2);
      }
      for(const side of [0,16]) {
        const [x,y,z]=a(side);
        frameArt.drum(x,4.27,z,.119,.121,y-4.27,ice);
        frameArt.drum(x,4.27,z,.25,.21,.36,mango);
        frameArt.drum(x,y-.12,z,.183,.171,.21,cyan);
      }
      const mesh=frameArt.attach(root,'abyss-arch');
      mesh.material.transparent=true;
      mesh.material.forceSinglePass=true;
      ribs.push({mesh,world:route.point(start+(end-start)*i/(4*count))});
    }
  }
  viaduct.attach(root,'abyss-aqueduct');
  const glass=film.attach(root,'abyss-glass');
  glass.material.transparent=true;
  glass.material.depthWrite=false;
  glass.material.forceSinglePass=true;
  glass.material.opacity=.104;
  return (m?:Readonly<RailMotion>)=>{
    glass.visible=!m?.question;
    for(const {mesh,world} of ribs) {
      const d=m ? world.distanceTo(m.position) : Infinity;
      mesh.visible=!(m?.question && d<10);
      mesh.material.opacity=.08+.74*THREE.MathUtils.smoothstep(d,2.77,5.39);
      mesh.material.depthWrite=false;
    }
  };
}

function hatch(root:THREE.Group,roof:THREE.Group) {
  const p=new Paint(),station=new Paint();
  // Watertight navy-and-brass collar with a fully open circular passage.
  const polar=(i:number,r:number,d:number):Point=>[d,1.08+r*cos(i*PI/16),r*sin(i*PI/16)];
  for(let i=0;i<32;i++) {
    for(const s of [-1,1]) {
      const d=s*.48;
      p.face(polar(i,2.36,d),polar(i,3.33,d),polar(i+1,3.33,d),polar(i+1,2.36,d),i%4?blue:0x528bb5);
      p.beam(polar(i,2.43,d),polar(i+1,2.43,d),.14,.122,cyan);
      if(i%2===0) oval(p,...polar(i,2.91,d),.118,.134,.131,i%4?ice:mango,7,4);
    }
    for(const r of [2.35,3.32]) p.face(polar(i,r,-.49),polar(i+1,r,-.49),polar(i+1,r,.49),polar(i,r,.49),r>3?mango:navy);
  }
  for(const s of [-1,1]){
    p.box(0,-3.77,s*2.99,1.34,3.65,1.08,navy);
    p.box(0,-.18,s*2.99,1.45,.41,1.16,mango);
    p.box(0,.23,s*2.99,1.37,1.21,.71,0xd67734);
  }
  const portal=p.attach(roof,'abyss-hatch'),t=route.tangent(14.35);
  portal.position.copy(route.point(14.35));
  portal.rotation.y=-Math.atan2(t.z,t.x);
  // In the standard cutaway keep a faint rim to show the crossing even
  // at square 34. Never cover the train or the conductor's event token.
  const outline=portal.clone();
  outline.name='abyss-hatch-cutaway';
  outline.material=portal.material.clone();
  outline.material.transparent=true;
  outline.material.opacity=.095;
  outline.material.depthWrite=false;
  outline.material.forceSinglePass=true;
  outline.visible=false;
  root.add(outline);
  for(const s of [-1,1]){
    const u=portal.position.x-2.99*s*t.z,v=portal.position.z+2.99*s*t.x;
    station.drum(u,-.06,v,1.43,.97,2.38,navy,12);
    station.drum(u,2.32,v,.97,.94,.26,mango,12);
    station.drum(u,2.58,v,.93,.86,.18,cyan,12);
  }
  // The glass observatory at the buffer stop is a miniature of the arena.
  const x=-2.26,z=-29.73;
  station.drum(x,2.48,z,3.9,3.73,1.68,blue,24);
  for(const y of [3.03,3.78,4.12]) station.drum(x,y,z,3.84,3.84,.13,y===3.78?mango:cyan,24);
  const dome=(i:number,j:number):Point=>[x+3.6*cos(i*PI/6)*cos(j*PI/16),4.29+3.68*sin(j*PI/16),z+3.6*sin(i*PI/6)*cos(j*PI/16)];
  const panels=new Paint();
  for(let i=0;i<12;i++) for(let j=0;j<8;j++){
    station.beam(dome(i,j),dome(i,j+1),.133,.136,ice);
    panels.band(dome(i,j),dome(i+1,j),dome(i+1,j+1),dome(i,j+1),0x28dacf,0x84faff);
  }
  const glass=panels.attach(root,'abyss-observatory');
  glass.material.transparent=true;
  glass.material.opacity=.43;
  glass.material.depthWrite=false;
  glass.material.forceSinglePass=true;
  station.drum(x,7.92,z,.88,.62,.31,mango,12);
  oval(station,x,8.34,z,.42,.47,.42,ice);
  station.drum(x,4.22,z,1.52,1.61,.61,blue,16);
  oval(station,x,5.74,z,.874,.91,.86,mango,12,7);
  station.box(-2.01,3.84,-25.25,11.26,.52,1.31,blue);
  station.box(-2.01,4.36,-24.71,11.31,.091,.194,mango);
  station.attach(root,'abyss-observation-station');
  return ()=>{outline.visible=!roof.visible;};
}

export const abyss:RailScene={
  route,background:'#073868',title:'しんかいトンネル',startLabel:'さんごえき',endLabel:'しんかいドームえき',
  scenery(root,roof) {
    reef(root);
    const portal=hatch(root,roof??root);
    const glass=galleries(root),sea=abyssLife(root);
    return (time,motion)=>{
      portal();
      glass(motion);
      sea(motion?.reduced?0:time,motion);
    };
  },
  landmarks(knot) {
    const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
    if(knot<3.16) return [v(Math.min(-3.1,route.point(knot).x+8.65),10.13,15.2)];
    if(knot>=4.67 && knot<=6.5) return [v(4.23,6.1,5.4),v(25.87,7.26,7.84)];
    if(knot>=12.74 && knot<14) return [v(-19.8,9.18,-14.8)];
    if(knot>=15.14 && knot<=16.5) return [v(-2.26,8.34,-29.73)];
    return [];
  },
};
