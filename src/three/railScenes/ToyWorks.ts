import type { Group } from 'three';
import { Paint, type Point } from '../RailArt';
import { oval } from './DinoFamily';

const {cos,sin,PI}=Math;
export const red=0xf14342, honey=0xffb828, blue=0x2372dc, mint=0x18b5a2, pink=0xfb7ca2;
export const ivory=0xfff6d6, ink=0x25375a, floor=2.71;

// A continuous toothed annulus with light-catching bevels. Local +Z points
// towards the viewer on the big wheel and up on the little drive train.
export function cog(root:Group,r:number,n:number,color:number,edge:number) {
  const p=new Paint();
  const v=(a:number,f:number,z:number):Point=>[r*f*cos(a),r*f*sin(a),z];
  for(let j=0;j<4*n;j++) {
    const a=j*PI/(2*n),b=(j+1)*PI/(2*n);
    const x=(j+1)%4<2 ? 1 : .86, y=(j+2)%4<2 ? 1 : .86;
    p.face(v(a,x,-.22),v(b,y,-.22),v(b,y,.185),v(a,x,.185),color,.62+.19*sin(a));
    p.face(v(a,x,.185),v(b,y,.185),v(b,y-.02,.24),v(a,x-.02,.24),edge);
    p.face(v(a,x-.02,.24),v(b,y-.02,.24),v(b,.685,.24),v(a,.685,.24),color);
    p.face(v(a,.685,.24),v(b,.685,.24),v(b,.641,.24),v(a,.641,.24),edge);
    p.face(v(a,.641,.24),v(b,.641,.24),v(b,.641,-.22),v(a,.641,-.22),ink);
    p.face(v(a,x,-.22),v(b,y,-.22),v(b,.641,-.22),v(a,.641,-.22),color,.59);
  }
  for(let k=0;k<8;k++) {
    const a=k*PI/4;
    p.beam(v(a,.1,0),v(a,.69,0),.27,.32,edge);
    const [x,y]=v(a,.762,.27);
    oval(p,x,y,.247,.136,.136,.079,ivory,6,4);
  }
  oval(p,0,0,0,.26*r,.26*r,.34,color,14,6);
  oval(p,0,0,.22,.17*r,.17*r,.19,edge,12,6);
  oval(p,0,0,.36,.09*r,.09*r,.091,ivory);
  return p.attach(root,'toy-cog');
}

export function belt(p:Paint,x:number,z:number,w:number,d:number,y:number) {
  p.box(x,y,z,w,.37,d,ink);
  for(const sign of [-1,1]) p.box(x,y+.33,z+sign*(d/2-.099),w,.16,.2,red);
  for(let i=0;i<w;i++) {
    const u=x-w/2+i+.5;
    p.box(u,y+.37,z,.923,.07,d-.4,0x59789c);
    if(i%3===0) {
      for(const sign of [-1,1]) p.beam([u-.29,y+.46,z+.52*sign],[u+.152,y+.46,z],.12,.023,honey);
      p.box(u,floor,z,.31,y-floor+.057,d-.5,blue);
    }
  }
}

function brick(p:Paint,x:number,y:number,z:number,s:number,col:number,studs:boolean) {
  p.box(x,y,z,s*.965,s*.979,s*.965,col);
  p.box(x,y+.95*s,z,s*.945,s*.05,s*.945,col);
  if(studs) for(const dx of [-1,1]) for(const dz of [-1,1])
    p.drum(x+.24*dx*s,y+s,z+.24*dz*s,s*.147,s*.144,s*.094,col,9);
  const r=s*.296;
  for(let i=0;i<10;i++) {
    const tip=(j:number):Point=>[x+(j%2?.48:1)*r*sin(j*PI/5),y+s*.45+(j%2?.48:1)*r*cos(j*PI/5),z+s*.486];
    p.tri(tip(i),tip(i+1),[x,y+s*.462,z+s*.51],ivory,i%2?.88:1);
  }
}

function teddy(p:Paint,x:number,y:number,z:number,coat:number) {
  const caramel=0xd5823e;
  oval(p,x,y+.93,z,.68,.83,.65,coat);
  for(const sign of [-1,1]) {
    oval(p,x+.42*sign,y+.32,z+.24,.41,.32,.45,caramel);
    oval(p,x+.74*sign,y+1.04,z,.29,.29,.39,caramel);
    oval(p,x+.62*sign,y+2.47,z,.38,.39,.3,caramel);
    oval(p,x+.64*sign,y+2.5,z+.17,.22,.21,.15,0xffc68a);
  }
  oval(p,x,y+1.96,z,.934,.854,.791,caramel,12,8);
  for(const sign of [-1,1]) {
    oval(p,x+.341*sign,y+1.994,z+.73,.095,.126,.095,ink);
    oval(p,x+.316*sign,y+2.043,z+.792,.03,.044,.04,ivory,5,3);
  }
  oval(p,x,y+1.751,z+.717,.442,.348,.241,ivory);
  oval(p,x,y+1.86,z+.935,.153,.111,.095,ink);
}

export function blocks(root:Group) {
  const p=new Paint();
  const colors=[red,honey,blue,mint,pink];
  // Shoulder stacks are deliberately low. Tall stacks sit behind the start
  // or beyond the outside of each bend so the cameras can see both actors.
  const towers=[
    [-22.6,8.6,3.58,3],[-18.9,8.6,3.58,2],[-21.9,11.4,1.76,1],[-16.7,6.1,3,1],
    [-10,26.6,2.22,2],[-6.9,26.6,2.22,1],[3.7,25.7,2.31,1],[20.3,22.8,3.61,2],
    [26.5,12,3.06,2],[27.1,-4,3.12,3],[24,-4,3.12,2],[1.15,1.3,2.21,2],
    [1.3,7.8,2.21,2],[-10.5,1.6,2.07,1],[4.5,-16.3,3.72,2],[8.3,-16.3,3.72,2],
    [12.1,-16.3,3.72,2],[-1.6,-14,2.61,1],[-9.2,-13.1,2.44,2],
    [-26.7,-8.8,2.41,2],[-29.3,-16,3.71,3],[-28.5,-23.2,3.22,2],
    [-18.4,-29.1,2.8,2],[-15.5,-29.1,2.8,3],[13.4,-28.2,4.13,2],
  ];
  towers.forEach(([x,z,s,count],i)=>{
    p.box(x+.26,floor+.015,z+.27,s*1.05,.014,s*1.065,0xd89d71);
    for(let j=0;j<count;j++) brick(p,x,floor+j*s,z,s,colors[(3*i+j)%5],j===count-1);
  });
  for(const [x,z] of [[-25,26],[26,18],[18,-29],[-33,-3],[-9,-37]]) {
    for(let j=0;j<5;j++) p.drum(x,floor+1.13*j,z,2.23-.22*j,2.17-.22*j,1.13,colors[j],16);
    p.drum(x,floor+5.65,z,1.54,0,2.93,red,16);
  }
  // Station exit: bears in three stages of gift wrapping on a conveyor.
  for(let i=0;i<5;i++) {
    const x=-11+i*4.78,y=floor+1.13,z=-28.25;
    if(i<3) teddy(p,x,y,z,colors[i]);
    else {
      p.box(x,y,z,2.82,2.63,2.65,mint);
      p.box(x,y+2.64,z,3.05,.46,2.8,blue);
      p.box(x,y,z,.43,3.15,2.86,honey);
      if(i===4) for(const s of [-1,1]) oval(p,x+s*.42,y+3.29,z,.462,.293,.32,red);
    }
  }
  p.attach(root,'toy-block-towers');
}

// A gift with a real opening, not a painted tunnel. The ribbon unwinds in
// two loops, each built as a bent strip with a brighter satin outer face.
export function gift(roof:Group) {
  const p=new Paint();
  for(const side of [-1,1]) {
    const x=side*3.04;
    p.box(x,0,0,1.86,5.69,2.83,red);
    p.box(x,.09,0,.43,5.6,2.91,honey);
    p.box(x,2.15,0,1.91,.43,2.94,honey);
    p.box(x,0,0,2.03,.41,3.02,ink);
    for(const z of [-1.49,1.49]) oval(p,x,2.35,z,.39,.39,.18,ivory);
    // A diagonal bow and contrasting wrap remain legible from both
    // orthographic bearings, not only looking straight into the portal.
    const loop=(j:number):Point=>{
      const a=j*PI/12;
      return [side*(.2+1.13*(1-cos(a))),7.42+.37*(1-cos(a))+.95*sin(a),side*.67*(1-cos(a))];
    };
    for(let j=0;j<24;j++) p.beam(loop(j),loop(j+1),.71,.24,j<12?0xffcf3f:0xec7622);
  }
  p.box(0,5.68,0,8.37,1.02,3.2,red);
  p.box(0,5.61,0,8.39,.175,3.21,ivory);
  p.box(0,6.69,0,8.42,.2,3.23,0xcf283b);
  p.box(0,6.88,0,8.42,.065,.67,honey);
  p.box(0,5.59,0,1.18,1.39,3.29,honey);
  oval(p,0,7.34,0,.74,.72,.69,0xffcf41,12,6);
  return p.attach(roof,'toy-gift-gate');
}
