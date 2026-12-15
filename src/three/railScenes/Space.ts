import * as THREE from 'three';
import { Paint, type Point } from '../RailArt';
import { makeRailRoute, type XYZ } from '../RailRoute';
import type { RailScene } from '../RailScene';

const obsidian=0x343c66, slate=0x465684, edge=0x82a5c2, silver=0xdaeef0;
const teal=0x60eadd, cyan=0x8af5ff, solar=0xe6a951, iris=0xa884fb, ink=0x171d3f;
const up=new THREE.Vector3(0,1,0);
const P=(p:THREE.Vector3): Point=>[p.x,p.y,p.z];
const V=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
const TAU=Math.PI*2;

// Geography before track: two basalt shelves separated by an open orbital gap.
// The central ring transfers between shelves; the upper spur crosses a lower service deck.
const shelfA: [number,number][] = [[-21,9],[-19,6],[-15,5],[-11,6],[-9,5],[-6,7],[-5,10],[-4,12],[-7,15],[-11,18],[-16,18],[-21,15]];
const shelfB: [number,number][] = [[7,5],[10,8.7],[15,8],[18,6],[19,2],[16,-3],[15,-6],[10,-7],[8,-7],[5,-6],[5,-4],[7,-1]];
const rim: [number,number][] = [[-17,-4],[-12,-4],[-8,-5],[-7,-7],[-8,-10],[-2,-12.5],[4,-13],[9,-12.4],[12,-14.5],[10,-20],[-1,-21],[-9,-19],[-16,-17],[-19,-12]];
const main:XYZ[]=[
  [-17,1.25,12],[-12,1.25,12],[-7,1.54,11.6],[-2,1.92,10.5],[3,2.47,8],[8,2.85,6],
  [13,3.05,6.15],[16,3.27,1.5],[12,3.12,-3],[8,3.04,-4.3],[3,3.2,-4.95],[-2,3.17,-5.5],
  [-7,3.12,-6.4],[-12,3.26,-7.1],[-14,3.22,-11.5],[-11,3.42,-15.15],[-5,3.61,-16.0],[1,3.66,-16],[7,3.68,-16],
];
const route=makeRailRoute({
  main,reward:[[13,3.05,6.15],[16,3.27,1.5]],thrill:[[9.1,2.76,2.45],[9.0,2.81,-.56]],
  ballast:0x485789,steel:0xb9d7f2,sleeper:0x50698c,
});

function shelf(p:Paint,vertices:[number,number][],h:number,base:number) {
  const polygon=vertices.map(([x,z])=>new THREE.Vector2(x,z));
  const center=polygon.reduce((out,v)=>out.add(v),new THREE.Vector2()).multiplyScalar(1/polygon.length);
  const borders=polygon.map((v,i)=>{
    const radial=v.clone().sub(center).normalize(), f=.55+.13*Math.sin(i*7.8);
    return [v.clone(),v.clone().addScaledVector(radial,.46),v.clone().addScaledVector(radial,f),v.clone().lerp(center,.12)];
  });
  const rows=[h,h-.31,h-1.45,base];
  const tones=[edge,slate,obsidian];
  for(let i=0;i<vertices.length;i++) {
    const next=(i+1)%vertices.length;
    const pt=(k:number,j:number):Point=>[borders[k][j].x,rows[j]+(j>1?.17*Math.sin(k*3.59):0),borders[k][j].y];
    for(let j=0;j<3;j++)
      p.face(pt(i,j),pt(next,j),pt(next,j+1),pt(i,j+1),tones[j],.74+.23*(i%5)/4);
  }
  for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(polygon,[]))
    p.tri([polygon[a].x,h,polygon[a].y],[polygon[b].x,h,polygon[b].y],[polygon[c].x,h,polygon[c].y],base===-2.6?0x626c92:0x515b85);
}
function crater(p:Paint,x:number,y:number,z:number,r:number) {
  const n=17;
  for(let j=0;j<n;j++) {
    const at=(i:number,s:number,h:number):Point=>{
      const a=i*TAU/n, uneven=1+.085*Math.cos(i*2.6);
      return [x+r*s*uneven*Math.cos(a),y+h,z+r*s*uneven*Math.sin(a)];
    };
    p.face(at(j,1.17,.009),at(j+1,1.17,.009),at(j+1,.87,.23),at(j,.87,.23),0x7886aa,.6+.35*j/n);
    p.face(at(j,.87,.23),at(j+1,.87,.23),at(j+1,.68,.017),at(j,.68,.017),0x343958,.64+.27*Math.sin(j*.33)**2);
    p.tri(at(j,.68,.017), at(j+1,.68,.017), [x,y+.013,z],0x414971);
  }
}
function panel(p:Paint,x:number,y:number,z:number,th:number) {
  p.box(x,y,z,1.48,.145,.96,silver,th);
  for(let i=-2;i<=2;i++) {
    const along=i*.265;
    p.box(x+Math.cos(th)*along,y+.15,z+Math.sin(th)*along,.212,.025,.84,i%2?0x5159bd:0x698cd4,th);
  }
}
function module(p:Paint,x:number,y:number,z:number,large=false) {
  const w=large?3.2:1.8, d=large?2.65:1.6;
  p.box(x+.18,y+.012,z+.18,w+.36,.05,d+.35,ink);
  p.box(x,y+.06,z,w,1.13,d,silver);
  p.box(x,y+1.18,z,w*.93,.23,d*.93,slate);
  p.box(x,y+1.41,z,w*.74,.24,d*.7,edge);
  for(let i=-1;i<=1;i++)p.box(x+i*w*.27,y+.62,z+d*.502,w*.205,.29,.035,teal);
  p.box(x,y+.064,z+d*.51,.66,.45,.07,slate);
  p.box(x-.37,y+.10,z+d*.532,.05,.51,.10,solar);
  panel(p,x,y+1.66,z,-.14);
}
function gantry(p:Paint) {
  const x=-14.95,z=7.25,b=.98;
  p.drum(x,b,z,2.20,2.05,.22,ink,16);
  p.drum(x,b+.22,z,2.05,2.05,.30,edge,16);
  p.drum(x,b+.53,z,1.75,1.75,.035,0x7a6688,16);
  // Rocket with stepped skirts, windows, fins, and a separately legible red nose.
  p.drum(x,b+.59,z,.55,.69,.55,0xa05165,18);
  p.drum(x,b+1.14,z,.69,.66,2.8,silver,24);
  p.drum(x,b+3.86,z,.677,.674,.17,solar,24);
  p.drum(x,b+4.02,z,.66,.54,1.28,silver,24);
  p.drum(x,b+5.20,z,.55,.0,1.04,0xea5f86,24);
  p.box(x,b+4.43,z+.61,.25,.27,.08,ink);
  for (let i=0;i<4;i++) {
    const a=i*TAU/4, dx=Math.cos(a),dz=Math.sin(a);
    p.beam([x+.38*dx,b+1.93,z+.38*dz],[x+1.06*dx,b+.69,z+1.06*dz],.22,.13,0xd25474);
  }
  const lx=x+2.3,lz=z-1.22;
  for(const f of [-1,1]) for(const g of [-1,1])
    p.box(lx+f*.5,b,lz+g*.51,.14,6.40,.14,edge);
  for(let i=0;i<6;i++) {
    const y=b+i*1.02;
    for(const f of [-1,1]) {
      p.beam([lx-.53,y,lz+f*.51],[lx+.53,y+.98,lz+f*.51],.09,.09,iris);
      p.beam([lx+f*.50,y,lz-.51],[lx+f*.50,y+.98,lz+.51],.09,.09,edge);
      p.beam([lx-.53,y,lz+f*.51],[lx+.53,y,lz+f*.51],.11,.11,silver);
    }
  }
  p.box(lx,b+4.15,lz,1.22,.18,1.18,solar);
  p.beam([lx,b+4.37,lz],[x+.35,b+4.37,z-.12],.32,.26,solar);
  p.drum(lx,b+6.4,lz,.23,.23,.11,0xff688b,10);
}

function pointOn(t:number,w:number,h:number,branch:'reward'|'thrill'='reward'):Point{
  const p=route.point(t,branch);
  const tangent=route.tangent(t,branch);
  const side=V(tangent.z,0,-tangent.x).normalize();
  return P(p.addScaledVector(side,w).addScaledVector(up,h));
}

function transfers(p:Paint) {
  const deck=(a:number,b:number,side:number,width:number,branch:'reward'|'thrill',paint:number)=>{
    const steps=Math.ceil((b-a)*12);
    for (let i=0;i<steps;i++) {
      const l=a+(b-a)*i/steps,r=a+(b-a)*(i+1)/steps;
      const l0=pointOn(l,side-width,-.38,branch),r0=pointOn(r,side-width,-.38,branch);
      const l1=pointOn(l,side+width,-.38,branch),r1=pointOn(r,side+width,-.38,branch);
      p.face(l0,r0,r1,l1,paint);
      p.face(l0,r0,pointOn(r,side-width,-.67,branch),pointOn(l,side-width,-.67,branch),edge,.7);
      p.face(l1,r1,pointOn(r,side+width,-.67,branch),pointOn(l,side+width,-.67,branch),edge,.82);
    }
  };
  // Ring bridge: intersect the sweeping rail deck with the ribs of a curved orbital ring.
  deck(2.15,5.25,0,1.40,'reward',0x516789);
  for(let i=0;i<12;i++) {
    const t=2.18+i*.28, large=i%4===0, r=large?2.5:2.28;
    for(let j=0;j<14;j++) {
      const a=j*TAU/14,b=(j+1)*TAU/14;
      p.beam(pointOn(t,r*Math.cos(a),1.26+r*Math.sin(a)),pointOn(t,r*Math.cos(b),1.26+r*Math.sin(b)),large?.19:.075,large?.20:.10,large?silver:(j%3===0?teal:edge));
    }
    if(i<11) for(const side of [-1,1]) {
      p.beam(pointOn(t,side*1.52,-.29),pointOn(t+.28,side*1.52,-.25),.17,.17,teal);
      p.beam(pointOn(t,side*2.05,2.25),pointOn(t+.28,side*2.05,2.25),.095,.12,edge);
    }
  }
  // Permanent twin tracks: the inner route skims an open window in the platform.
  deck(5.35,8.10,0,1.23,'reward',0x536e90);
  deck(5.34,8.04,0,1.23,'thrill',0x435f88);
  for(const b of ['reward','thrill'] as const) for(let i=0;i<6;i++){
    const t=5.55+i*.41;
    const u=route.point(t,b);
    p.drum(u.x,u.y-1.55,u.z,.50,.66,1.0,slate,8);
    for(const s of [-1,1]) {
      p.beam(pointOn(t,s*1.37,-.24,b),pointOn(t+.36,s*1.37,-.23,b),.095,.13,b==='reward'?solar:iris);
    }
  }
  // Upper passenger deck and orthogonal lower operations causeway on real levels.
  deck(9.0,11.86,0,1.39,'reward',0x67738e);
  p.box(3.0,.32,-5.02,2.52,.43,8.7,slate);
  p.box(3.0,.761,-5.02,1.83,.04,8.55,0x47567a);
  for(let i=0;i<7;i++)p.box(3.0,.81,-9.12+i*1.26,.06,.03,.59,solar);
  for(const t of [9.15,9.63,10.38,10.89,11.36]) for(const s of [-1,1]) {
    const q=pointOn(t,s*.98,-.67); p.drum(q[0],-.55,q[2],.39,.31,q[1]+.60,edge,8);
  }
  for(const [x,z] of [[1.6,-9.0],[4.45,-1.2],[4.50,-8.9]]) {
    p.box(x,.76,z,.48,.58,.95,0xfaca65);
    p.box(x,.76+.60,z,.31,.16,.64,0x598fa7);
  }
}
function warp(p:Paint,root:THREE.Group) {
  const wheels:THREE.Group[]=[];
  for(let i=0;i<5;i++) {
    const t=14.29+i*.322;
    const base=route.point(t),dir=route.tangent(t);
    const radius=2.29+(i===2?.21:0);
    const gate=new THREE.Group();root.add(gate);
    gate.position.copy(base).addScaledVector(up,1.19);
    gate.quaternion.setFromUnitVectors(V(0,0,1),dir);
    const spin=new THREE.Group();gate.add(spin);wheels.push(spin);
    function torus(r:number,tube:number,color:number,z:number) {
      const m=new THREE.Mesh(new THREE.TorusGeometry(r,tube,7,32),new THREE.MeshBasicMaterial({color,toneMapped:false}));
      m.name='warp luminous ring';m.position.z=z;spin.add(m);
    }
    torus(radius,.167,0x8588d0,.0);
    torus(radius-.09,.062,i%2?0xb583ff:0x9ffff3,.13);
    torus(radius+.31,.061,i%2?0x617aee:0xc9e0f7,-.12);
    const teeth=new Paint();
    for(let j=0;j<10;j++){
      const a=j*TAU/10+.24*i, x=Math.cos(a),y=Math.sin(a);
      teeth.beam([x*(radius-.29),y*(radius-.29),.15],[x*(radius+.23),y*(radius+.23),.15],.123,.146,j%3===0?solar:cyan);
    }
    teeth.attach(spin,'warp rotating light teeth');
    for(const s of [-1,1]) {
      const q=pointOn(t,s*1.78,-.50);
      p.box(q[0],q[1]-.29,q[2],.68,.69,.62,slate);
    }
  }
  // Stationary curved optical housing, open portals and alternating depth-writing ribs.
  const shell=(t:number,a:number,r:number):Point=>pointOn(t,r*Math.cos(a),1.13+r*Math.sin(a));
  for(let i=0;i<18;i++) {
    const t=14.36+1.13*i/18,next=t+1.13/18;
    for(let j=0;j<10;j++){
      const a=j*Math.PI/10,b=(j+1)*Math.PI/10;
      const color=i%4===0?edge:j%3===0?0x4b599e:0x323862;
      const end=i%4===2?t+(next-t)*.53:next;
      p.face(shell(t,a,2.49),shell(end,a,2.49),shell(end,b,2.49),shell(t,b,2.49),color,.82+.13*Math.sin(a));
      if(j===2 || j===7) p.beam(shell(t,a,2.50),shell(end,a,2.50),.04,.04,iris);
    }
  }
  return (time:number)=>{wheels.forEach((w,i)=>{w.rotation.z=time*(i%2?.28:-.34) + i*.36;});};
}

function sky(root:THREE.Group) {
  const stars=new Paint();
  let random=8413;
  const rnd=()=>((random=(Math.imul(random,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<520;i++) {
    const x=(rnd()-.5)*174,z=(rnd()-.5)*155,y=-20-rnd()*8;
    const r=i%26===0?.24:.035+rnd()*.079;
    stars.face([x-r,y,z],[x,y,z-r],[x+r,y,z],[x,y,z+r],i%6===0?0xb1f0ec:i%7===0?0xe3abed:0x839fe3,.6+.4*rnd());
    if(i%26===0)stars.face([x-r*.42,y+.015,z],[x,y+.015,z-r*1.6],[x+r*.42,y+.015,z],[x,y+.015,z+r*1.6],0xc8deff);
  }
  stars.attach(root,'deterministic star field');
  const body=new THREE.SphereGeometry(8.35,36,20);
  const pos=body.getAttribute('position'), colors:number[]=[];
  const a=new THREE.Color('#414a96'), b=new THREE.Color('#94d4f6'), dusk=new THREE.Color('#201942');
  const bright=V(-.64,.76,.79).normalize();
  for(let i=0;i<pos.count;i++) {
    const n=V(pos.getX(i),pos.getY(i),pos.getZ(i)).normalize();
    const band=.28+.32*(.5+.5*Math.sin(n.y*22+n.x*1.2+Math.cos(n.z*4)*.61))+.21*Math.sin(n.y*9+.4);
    const light=.64*Math.max(0,n.dot(bright))+.26;
    const c=dusk.clone().lerp(a.clone().lerp(b,THREE.MathUtils.clamp(band,0,1)),light);
    colors.push(c.r,c.g,c.b);
  }
  body.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const world=new THREE.Group();world.position.set(-24,-9.8,0.3);
  const planet=new THREE.Mesh(body,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
  world.add(planet);
  const rings=[ [9.0,10.2,0x9fb3dc,.63],[10.4,12.38,0x737abc,.48],[12.57,12.85,0xb9d8fe,.7]] as const;
  const orbit=new THREE.Group();orbit.rotation.set(-.97,.25,.33);world.add(orbit);
  for(const [lo,hi,color,opacity] of rings) {
    orbit.add(new THREE.Mesh(new THREE.RingGeometry(lo,hi,52),
      new THREE.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false})));
  }
  root.add(world);
}

export const space:RailScene={
  route,title:'ほしの わっかと わーぷ',startLabel:'ろけっとえき',endLabel:'ほしぞらすてーしょん',background:'#161940',
  scenery(root,roof) {
    sky(root);
    const p=new Paint();
    shelf(p,shelfA,.9,-2.6);shelf(p,shelfB,2.36,-2.2);shelf(p,rim,2.74,-3.0);
    crater(p,-18,.90,15.75,1.25);crater(p,-8.15,.90,14.1,.94);
    crater(p,13.6,2.36,3.36,1.21);crater(p,14.22,2.36,-3.35,1.05);
    crater(p,-14.9,2.74,-5.82,1.10);crater(p,-2.66,2.74,-18.67,1.46);
    transfers(p);gantry(p);
    module(p,-10.5,.91,8.16);module(p,-19.2,.91,12.2);
    // Leave the moving car and a battle partner clear on either approach.
    module(p,12.23,2.38,1.49);module(p,16.52,2.38,6.46);
    module(p,-10.15,2.75,-9.38);module(p,5.96,2.91,-18.22,true);
    p.box(6.63,2.77,-15.01,5.6,.51,.94,edge);
    p.box(7.64,3.32,-15.0,3.65,.19,.79,silver);
    for(let i=0;i<4;i++)p.box(5.72+i*1.0,3.54,-15.01,.055,.027,.54,teal);
    p.drum(9.23,2.75,-17.18,.93,.93,.21,edge,12);
    p.beam([9.23,2.97,-17.18],[9.23,5.16,-17.18],.085,.085,silver);
    p.beam([9.70,4.28,-17.14],[9.24,4.95,-17.18],.48,.11,iris);
    p.drum(9.23,5.16,-17.18,.13,.105,.15,solar,12);
    for(let i=0;i<9;i++) {
      const a=i*TAU/9,x=8.7+Math.cos(a)*1.26,z=-18.3+Math.sin(a)*1.26;
      p.box(x,2.76,z,.12,.15,.12,i%3===0?solar:cyan);
    }
    const shell = roof ? new Paint() : p;
    const update=warp(shell,roof ?? root);
    if(roof) shell.attach(roof,'orbital warp housing');
    p.attach(root,'orbital geology, bridges and station');
    return update;
  },
  landmarks(pos) {
    if(!pos) return [V(-14.95,6.7,7.25),V(-11.91,6.60,6.03),V(-7,2.1,11.6)];
    if(pos>=2&&pos<=4)return [V(-2,5.0,10.5),V(6.5,5.3,7)];
    if(pos>=13&&pos<=16)return [V(-12.1,6.25,-14.15),V(-8.1,6.28,-15.65)];
    if(pos>=17)return [V(9.2,5.4,-17.18),V(5.96,5.0,-18.22)];
    return [];
  },
  enemy(pos,branch) {
    const q=route.point(pos,branch), d=route.tangent(pos,branch).setY(0).normalize();
    return q.addScaledVector(d,pos===14 || pos===18 ? -3.25 : 3.1);
  },
};
