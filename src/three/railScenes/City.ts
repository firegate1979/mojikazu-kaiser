import { Vector3, type Group } from 'three';
import { Paint, type Point } from '../RailArt';
import { makeRailRoute } from '../RailRoute';
import type { RailScene } from '../RailScene';

// The tramway crosses the river, circles a cherry garden, climbs over the ring
// road, then follows a rising terrace to the observatory. Keep both tracks built.
const route = makeRailRoute({
  main:[
    [-18,1.2,17],[-13,1.2,17],[-8,1.2,17],[-3,1.46,17],[2,1.58,17],[8,1.42,17],
    [16,1.54,11],[16,2.08,6],[12,2.63,1],[13,3.16,-3.5],[12,3.72,-8.5],
    [9,4.05,-13],[3,4.42,-15.5],[-3,5.11,-15.5],[-9,5.8,-15.5],
    [-15,6.49,-15.5],[-21,7.18,-15.5],[-27,7.87,-15.5],[-33,7.87,-15.5],
  ],
  reward:[[16,1.54,11],[16,2.08,6]],
  thrill:[[8,1.54,11],[8,2.08,6]],
  ballast:0x596377,steel:0xdce9ed,sleeper:0x82553e,
});

const { PI, sin, cos } = Math;
const floor = .83, slate = 0x33465e, ink = 0x25364d, milk = 0xfff8e9, sun = 0xffc43b;
const cream = 0xf8d9a7, brick = 0xbf5343, red = 0xf33d2a, glass = 0x457fa4;
const ivoryStone=0xe6d2ae, tomatoCab=0xde4936;
const lawn = 0xa2cc64, meadow = 0x91c668, pine = 0x307967;
const asphalt = 0x526077, kerb = 0xdad7c8, blue = 0x257daa;
type XY = [number, number];
const grade = (x:number) => 4.04 + Math.min(30,3-x)*.115;

function disc(p:Paint, x:number,y:number,z:number,w:number,d:number,c:number,n=10) {
  const rim = (i:number):Point => [x+w*cos(i*2*PI/n),y,z+d*sin(i*2*PI/n)];
  for(let i=0;i<n;i++) p.tri([x,y,z],rim(i),rim(i+1),c);
}

function tree(p:Paint, x:number,z:number,s:number, pink=false, base=floor) {
  disc(p,x+.25*s,base+.024,z+.18*s,.82*s,.57*s,0x73a454,7);
  p.drum(x,base,z,.12*s,.095*s,.96*s,0x70553d,5);
  const colors = pink ? [0xdf6b94,0xff96b4,0xffbfd4] : [0x317b59,0x56ac63,0x87c74e];
  p.drum(x,base+.59*s,z,.35*s,.85*s,.48*s,colors[0],7,.9);
  p.drum(x,base+1.07*s,z,.85*s,.67*s,.59*s,colors[1],7,.9);
  p.drum(x,base+1.66*s,z,.67*s,.31*s,.38*s,colors[2],7,.9);
  if (pink) {
    p.drum(x-.45*s,base+1.08*s,z+.35*s,.52*s,.31*s,.46*s,0xffc0cd,6);
    p.drum(x+.51*s,base+.89*s,z-.31*s,.41*s,.27*s,.48*s,0xf990b1,6);
  }
}

function cedar(p:Paint, x:number,z:number,s:number, y=grade(x)) {
  p.drum(x,y-.18,z,.13*s,.09*s,.88*s,0x745542,5);
  for(let i=0;i<3;i++) p.drum(x,y+s*(.41+i*.51),z,(.78-.14*i)*s,0,1.52*s,[0x296c5b,0x388555,0x5ba34e][i],7);
}

function car(p:Paint,x:number,y:number,z:number,c:number,long=false) {
  const w=long ? 2.67:1.69;
  p.box(x+.12,y+.015,z+.09,w+.12,.027,1.05,0x37465a);
  p.box(x,y+.17,z,w,.45,.9,c);
  p.box(x-.06,y+.6,z,w-.4,long?.48:.36,.84,slate);
  p.box(x-.06,y+(long?1.07:.93),z,w-.37,.09,.9,long?milk:c);
  if(long) for(const d of [-.67,0,.67]) p.box(x+d,y+.59,z,.078,.47,.88,cream);
  for(const d of [-1,1]) {
    p.box(x+d*w*.31,y+.08,z,.32,.27,.97,ink);
    p.box(x+w*.5,y+.35,z+d*.28,.04,.13,.21,milk);
  }
}

function cityGround(p:Paint,water:Paint) {
  // Sculpted river cuts, sloping embankments and a shaded channel under the truss.
  p.face([-72,-.02,-48],[72,-.02,-48],[72,-.02,90],[-72,-.02,90],0x3ca3c6);
  for(const side of [-1,1]) {
    p.box(side*41.4,-.42,12,74,.79,130,0xab986e);
    p.box(side*41.65,.36,12,73.7,.47,130,lawn);
    const at=(d:number,y:number,z:number):Point=>[side*d,y,z];
    p.band(at(2.43,.01,-20),at(2.43,.01,82),at(3.76,.02,82),at(3.76,.02,-20),0x3ca3c6,0x68d6d0);
    p.face(at(3.76,.02,-20),at(3.76,.02,82),at(3.98,.04,82),at(3.98,.04,-20),0xb0eada);
    p.face(at(3.96,.04,-20),at(3.96,.04,82),at(4.82,.83,82),at(4.82,.83,-20),0x78b159);
    p.box(side*5.35,floor,19,.89,.013,55,0xe3c180);
    for(const z of [-3.6,1.1,6.3,10.2,13,21.3,24.9,28.8]) tree(p,side*6.36,z,.77+.16*sin(z),true);
  }
  for(let i=0;i<78;i++) {
    const x=2.91*sin(i*4.75), z=-12+((i*7.59)%48);
    water.face([x,.057,z],[x+.064,.057,z+.44],[x+.025,.057,z+1.18],[x-.05,.057,z+.62],i%4?0x68c4d8:0xd5f8e9);
  }
  p.box(.43,.09,17.55,8.83,.011,3.28,0x2c82a4);
  // Green shelf under the mountain route. A lower cut and a highlighted edge
  // separate the university district from the railway several metres above it.
  const xs=[-76,-39,-32,-27,-24,-19,-16,-13,-10,-6,-3,0,3,5.2];
  const top = (x:number,z:number):Point => [x,grade(x),z];
  const edge = (x:number) => -12.31+.31*sin(1.14*x);
  for(let i=1;i<xs.length;i++) {
    const a=xs[i-1], b=xs[i];
    p.face(top(a,-58),top(b,-58),top(b,edge(b)),top(a,edge(a)),meadow);
    const section=(x:number):Point[]=>[top(x,edge(x)),
      [x,grade(x)-.51,edge(x)+.44],[x,grade(x)*.64,edge(x)+.69],[x,.72,-10.85]];
    const u=section(a), v=section(b);
    for(let j=0;j<3;j++) {
      const c=[0x73ab4f,0x9b8b71,0x736e66][j];
      p.tri(u[j],v[j],v[j+1],c,.94+.08*sin(i*5));
      p.tri(u[j],u[j+1],v[j+1],c,.87+.07*cos(i*2));
    }
  }
  p.face(top(5.2,-58),top(5.2,edge(5.2)),[5.2,.66,-10.85],[5.2,.66,-58],0x907e68);
  // A short culvert closes the river upstream. The road itself spans the water.
  p.box(0,-.1,-11.44,9.7,1.15,1.24,0x888d88);
  for(const x of [-2.6,0,2.6]) p.box(x,.012,-10.799,1.94,.78,.08,ink);
}

function highway(p:Paint) {
  p.box(0,.57,-8.1,136,.32,4.97,kerb);
  p.box(0,.887,-8.1,136,.03,4.26,asphalt);
  for(let i=-28;i<=28;i++) p.box(i*2.17,.919,-8.1,1.1,.008,.09,milk);
  for(const side of [-1,1]) {
    p.box(0,.919,-8.1+side*1.96,136,.012,.071,milk);
    for(let i=-4;i<=4;i++) p.box(i*1.14,.883,-8.1+side*2.36,.1,.41,.1,ink);
    p.box(0,1.26,-8.1+side*2.36,9.5,.083,.076,milk);
  }
  for(const [x,c] of [[-29,blue],[-16,sun],[-4,red],[6,milk],[19,0x46a68a],[25,sun]]) {
    car(p,x,.925,-9.05,c,x===-4||x===19);
  }
  p.box(12,.937,-8.1,3.12,.014,4.04,0x3b4a5f,-.25);
}


// Show details where children can see them: clock hands, window reveals and a
// tiny fountain. Glazing is drawn directly into the same opaque triangle batch.
function clockStation(p:Paint) {
  const x=-18.7, z=13.1;
  p.box(-18.5,.83,14.98,6.85,.3,1.64,0xc6bb9e);
  p.box(-18.5,1.13,15.61,6.78,.025,.14,sun);
  p.box(x+.26,.84,z+.19,6.72,.08,2.69,0x968568);
  p.box(x,.88,z,6.37,1.68,2.35,brick);
  for(const h of [.91,1.11,2.42]) p.box(x,h,z,6.47,.12,2.41,cream);
  p.box(x,2.57,z,6.62,.24,2.65,slate);
  for(const s of [-1,1]) {
    for(let i=0;i<3;i++) {
      const a=x+s*(1.4+i*.65);
      p.box(a,1.31,z,.46,.79,2.43,cream);
      p.box(a,1.38,z,.33,.64,2.46,glass);
    }
    p.box(x+s*2.7,2.79,z,.32,.59,.49,brick);
    p.box(x+s*2.7,3.31,z,.42,.12,.59,cream);
    p.box(x+s*3.07,1.28,z,.31,.96,1.4,cream);
    p.box(x+s*3.07,1.37,z,.34,.78,1.22,glass);
    p.box(x+s*2.43,1.13,15.24,.09,1.02,.09,slate);
  }
  p.box(x,1.02,z,2.06,3.51,2.59,brick);
  p.box(x,2.78,z,2.23,.16,2.8,cream);
  p.box(x,1.1,z,1.19,1.28,2.64,cream);
  p.box(x,1.1,z,.94,1.16,2.69,slate);
  p.box(x,1.1,z,.073,1.16,2.72,cream);
  p.box(x,2.23,14.82,5.43,.13,1.16,0x286f77);
  p.box(x,2.23,15.39,5.43,.083,.095,cream);
  p.box(x,4.47,z,2.25,.19,2.73,cream);
  p.drum(x,4.65,z,1.46,.97,.81,0x266c74,8);
  p.drum(x,5.46,z,.98,.37,.38,0x348794,8);
  p.drum(x,5.84,z,.12,.055,.53,sun,7);
  const clock=(dx:number,dz:number)=>{
    const face=(u:number,v:number,offset:number):Point=>[x+u*dz+offset*dx,3.73+v,z-u*dx+offset*dz];
    const base=dz?1.31:1.04;
    for(const [r,c,h] of [[.73,slate,base],[.614,milk,base+.014]]) {
      const at=(i:number)=>face(r*cos(i*PI/8),r*sin(i*PI/8),h);
      for(let i=0;i<16;i++) p.tri(face(0,0,h),at(i),at(i+1),c);
    }
    for(const [u,v] of [[.35,.24],[-.23,.27]]) p.beam(face(0,0,base+.067),face(u,v,base+.067),.079,.09,slate);
  };
  clock(0,1);clock(1,0);clock(-1,0);

  // Road connections, taxi rank and rotary centred on the fountain.
  const a=-18.66, b=7.01;
  p.box(-31.3,.836,b,38.4,.04,4.48,kerb);
  p.box(-31.3,.876,b,38.42,.022,3.48,asphalt);
  p.drum(a,.829,b,5.12,5.12,.074,kerb,24);
  p.drum(a,.901,b,4.73,4.73,.036,asphalt,24);
  p.drum(a,.936,b,2.41,2.41,.13,cream,20);
  p.drum(a,1.066,b,2.23,2.23,.056,0x61ccde,20);
  p.drum(a,1.122,b,.53,.31,.76,ivoryStone,8);
  p.drum(a,1.881,b,.39,1.11,.23,milk,12);
  p.drum(a,2.11,b,1.09,.27,.17,0x64c8e7,12);
  p.drum(a,2.28,b,.12,0,.54,0xc5f4f2,7);
  for(let i=0;i<16;i++) {
    const t=PI*i/8;
    p.box(a+3.52*cos(t),.937,b+3.52*sin(t),.62,.01,.083,milk,t+PI/2);
  }
  car(p,-20.45,.94,10.07,0x32a796,true);
  car(p,-19.3,.94,3.42,sun);
  car(p,-26.7,.9,7.87,tomatoCab);
}

function crossing(p:Paint) {
  const x=-12.03;
  p.box(x,.833,20.8,3.88,.051,55,kerb);
  p.box(x,.884,20.8,3.27,.038,55,asphalt);
  for(let z=-3;z<31;z+=2) if(Math.abs(z-17)>2.5) p.box(x,.925,z,.081,.018,.97,milk);
  // Fill only to a fraction below rail height so the flangeway stays open.
  for(const s of [-1,1]) {
    p.box(x,.918,17+s*1.11,3.31,.252,.84,0x798495);
    p.box(x,.918,17+s*1.78,3.31,.12,.55,0x737e87);
    const u=x+s*1.76, v=17+s*2.16;
    for(let i=0;i<7;i++) p.box(u,.92+i*.27,v,.14,.27,.14,i%2?ink:sun);
    p.box(u,2.46,v,.8,.34,.18,ink);
    for(const dx of [-.205,.205]) p.box(u+dx,2.515,v,.205,.218,.232,dx*s>0?0xff4939:0x7d2f32);
    for(const sign of [-1,1]) p.beam([u-.39,3.03+sign*.34,v],[u+.39,3.03-sign*.34,v],.114,.15,sun);
    for(let i=0;i<8;i++) p.box(u-s*(.15+i*.32),1.5,v,.33,.104,.106,i%2?ink:sun);
    for(let i=-3;i<=3;i++) p.box(x+i*.43,.934,17+s*2.86,.24,.012,.67,milk);
  }
  for(const z of [11.48,22.23]) {
    p.box(x+.72,.99,z,.84,.53,1.69,0xe79537);
    p.box(x+.72,1.51,z,.77,.37,1.03,slate);
    p.box(x+.72,1.85,z,.81,.09,1.07,milk);
  }
}

function blocks(p:Paint) {
  function office(x:number,z:number,w:number,d:number,floors:number,body:number,window:number) {
    const y=floor+.086, h=1.2+floors*.85;
    p.box(x+.41,floor+.007,z+.34,w+.58,.066,d+.52,0x739659);
    p.box(x,floor,z,w,.12,d,kerb);
    p.box(x,y,z,w,h,d,body);
    p.box(x,y+h-.04,z,w+.1,.15,d+.1,kerb);
    p.box(x-w*.18,y+h+.11,z,d*.44,.48,d*.44,0x9aaebe);
    p.box(x+.33,y+h+.12,z+.44,d*.26,.24,.68,0xb9caca);
    for (const side of [-1,1]) {
      const at=(u:number,v:number):Point=>[x+u,v,z+side*(d/2+.01)];
      const edge=(u:number,v:number):Point=>[x+side*(w/2+.01),v,z+u];
      for(let i=0;i<floors;i++) {
        const h0=y+1.22+i*.85, h1=h0+.55;
        const a=w*.443,b=d*.43;
        p.face(at(-a,h0),at(a,h0),at(a,h1),at(-a,h1),window);
        p.face(edge(-b,h0),edge(b,h0),edge(b,h1),edge(-b,h1),window,.76);
      }
    }
    for(const j of [-.24,0,.24]) p.box(x+j*w,y+1.11,z,.073,h-1.21,d+.068,body);
    p.box(x,y,z,w*.76,.83,d+.06,glass);
    p.box(x,y+.96,z,w+.13,.11,d+.4,cream);
  }
  office(-25.8,11.52,3.16,3.46,5,0x9fb5c6,0x355773);
  office(-29.66,11.32,3.8,3.16,8,0xb4dad7,0x387997);
  office(-23.89,1.49,3.45,4.23,7,0xb5d1d8,0x337a9f);
  office(-19.5,-1.73,4.05,3.12,5,0xefd2a9,0x56788a);
  office(-15.75,1.25,2.93,3.47,4,0xe4b3a2,0x487a96);
  office(-8.48,-1.22,3.03,4.15,5,0x94bac3,0x386181);
  office(22.68,-2.86,4.6,3.62,5,0xa4cbca,0x49779e);
  office(27.1,-1.27,3.36,4.25,8,0xc4d6d7,0x325b83);
  office(31.3,.34,3.48,3.24,5,0xd2c0ae,0x637488);
  for(const [x,z,r] of [[-8.67,5.8,0xb34d34],[-8.56,9.55,0x37827b],[-8.37,13.13,0x4e7395],
    [8.58,-3.62,0x35858a],[16.37,-2.92,0xcf5d4d],[20.33,2.55,0x58759b],[24.17,3,brick],
    [21.04,7.23,blue],[24.18,7.93,0xe38048],[20.96,12.04,0xac4d48],[24.65,11.8,0x497775],
    [-26.1,16,0x447192],[-25.9,20.31,brick],[-22.35,21.78,0x377f7a],[-17.82,22.68,0xd17543]]) {
    p.box(x+.26,floor+.009,z+.17,2.92,.04,2.49,0x729850);
    p.box(x,floor,z,2.51,1.49,2.02,milk);
    for(const s of [-1,1]) {
      p.face([x-1.45,3.13,z],[x+1.45,3.13,z],[x+1.45,2.29,z+s*1.22],[x-1.45,2.29,z+s*1.22],r,s>0?.81:1);
      p.tri([x+s*1.25,2.31,z-1.05],[x+s*1.25,3.13,z],[x+s*1.25,2.31,z+1.05],cream);
    }
    p.box(x+.47,1.29,z,1,.64,2.08,glass);
    p.box(x-.61,floor,z,.54,1.05,2.09,slate);
    p.box(x,1.28,z,2.56,.57,1.12,0x48829a);
    p.box(x,1.24,z,2.61,.068,1.28,cream);
    p.box(x+.78,2.79,z+.34,.28,.51,.35,brick);
  }
}


// Every deck section is evaluated on the actual route. Concrete below the
// viaduct is open between piers, including across both live motorway lanes.
function section(t:number,b:'reward'|'thrill'='reward') {
  const o=route.point(t,b), v=route.tangent(t,b).setY(0).normalize();
  return (offset:number,h:number):Point=>[o.x-v.z*offset,o.y+h,o.z+v.x*offset];
}
function viaduct(p:Paint) {
  function span(t0:number,t1:number,b:'reward'|'thrill',truss=false) {
    const n=Math.ceil((t1-t0)*7), edge=truss?1.55:1.31;
    for(let i=0;i<n;i++) {
      const a=section(t0+(t1-t0)*i/n,b),c=section(t0+(t1-t0)*(i+1)/n,b);
      p.face(a(-edge,-.395),a(edge,-.395),c(edge,-.395),c(-edge,-.395),0xb4c0c1);
      p.face(a(-edge,-.69),a(edge,-.69),c(edge,-.69),c(-edge,-.69),slate);
      for(const sign of [-1,1]) {
        const e=sign*edge;
        p.face(a(e,-.39),c(e,-.39),c(e,-.69),a(e,-.69),truss?0x94362f:0x8c999d);
        p.face(a(e,-.39),c(e,-.39),c(e,-.49),a(e,-.49),truss?0xf56339:milk);
        if(!truss&&t0>=8) {
          p.beam(a(e,-.23),c(e,-.23),.125,.31,0xcbd3d2);
          p.beam(a(e,.17),c(e,.17),.067,.073,ivoryStone);
          if(i%2===0) p.beam(a(e,-.11),a(e,.2),.08,.08,slate);
        }
      }
    }
  }
  span(2.41,4.73,'reward',true);
  span(4.73,5,'reward'); span(5,8,'reward'); span(5,8,'thrill'); span(8,11.98,'reward');
  for(const [b,stops] of [['thrill',[6,6.67,7.23]],['reward',[5.16,5.79,6.4,7.18,8,8.61,9.27,10.73,11.27,11.68]]] as const) {
    for(const t of stops) {
      const o=route.point(t,b), d=route.tangent(t,b), rot=Math.atan2(d.z,d.x);
      const h=o.y-.64;
      p.box(o.x,floor,o.z,.97,Math.max(.07,h-floor),1.23,0xa4aeac,rot);
      p.box(o.x,h-.25,o.z,1.06,.26,2.55,0xced4cf,rot);
      p.box(o.x,floor,o.z,1.21,.19,1.64,0x6b7680,rot);
    }
  }
  for(const t of [2.69,4.38]) {
    const at=section(t);
    for(const s of [-1,1]) {
      const [x,y,z]=at(s*1.09,-.49);
      p.drum(x,.13,z,.67,.53,y-.19,0x788087,9);
      p.drum(x,y-.14,z,.61,.61,.2,ivoryStone,9);
    }
  }
  // A bowed, open-top Warren truss. Open panels let the train show through.
  for(const side of [-1,1]) {
    const low=(i:number)=>section(2.51+i*.256)(1.49*side,-.21);
    const high=(i:number)=>section(2.51+i*.256)(1.49*side,.29+1.66*sin(PI*i/8)**.69);
    for(let i=0;i<8;i++) {
      p.beam(low(i),low(i+1),.21,.2,red);
      p.beam(high(i),high(i+1),.22,.2,red);
      p.beam(i%2?high(i):low(i),i%2?low(i+1):high(i+1),.132,.145,red);
      if(i%2===0) p.beam(low(i),high(i),.11,.13,0xb53529);
      const [x,y,z]=low(i);
      p.box(x,y-.14,z,.27,.28,.25,0xf15330);
    }
    p.beam(low(8),high(8),.19,.16,red);
  }
}

function gardens(p:Paint) {
  // Both branches embrace a pond. A red pedestrian bridge reveals the scale.
  disc(p,12,.85,8.67,2.68,3.65,0xe7cc8c,17);
  disc(p,12,.867,8.67,2.48,3.45,0x68c988,17);
  disc(p,12,.88,8.55,2.07,2.91,0x51c3ba,17);
  disc(p,12,.891,8.55,1.77,2.55,0x3398b2,17);
  for(let i=0;i<6;i++) {
    const at=(j:number,s:number):Point=>[9.56+j*.81,1.03+.48*sin(j*PI/6),8.71+s];
    p.face(at(i,-.53),at(i,.53),at(i+1,.53),at(i+1,-.53),i%2?0xda6945:0xce5241);
    for(const s of [-.55,.55]) {
      p.beam(at(i,s),at(i+1,s),.083,.16,brick);
      const [x,y,z]=at(i,s);
      p.box(x,y,z,.078,.37,.078,0xb02e27);
      p.beam([x,y+.37,z],[x+.81,at(i+1,s)[1]+.37,z],.06,.075,red);
    }
  }
  for(const [x,z,s] of [[-23.9,14.81,1.35],[-23.95,3.61,1.14],[-14.4,4.57,.83],
    [-23.25,9.96,.82],[-22.36,18.04,1.14],[-20.26,19.9,.9],[-15.44,19.48,.91],
    [-8.65,20.09,1.04],[-9.23,2.79,.82],[10.36,10.99,.67],[13.72,11.02,.72],
    [9.19,2.61,.55],[14.42,14.98,.98],[21.22,9.82,.88],[20.27,5.62,.88],[20.62,15.81,1.31],
    [10.16,20.04,.91],[14.14,18.96,1.26],[24.51,14.41,1.62],[20.53,.06,1.04],
    [7.91,.36,1.33],[15.94,-3.81,.83],[13.15,-12.12,1.13],[17.12,-12.61,1.35]]) {
    tree(p,x,z,s,z>14||x<-20||Math.abs(x-12)<2);
  }
  for(const [x,z] of [[-17.98,19.63],[-14.55,21.13],[-9.61,22.29],[7.32,19.9],[16.28,17.88],
    [21.66,10.24],[23.03,12.12],[8.55,-1.3],[11.74,4.87],[-8.15,1.29]]) {
    disc(p,x,.839,z,.86,.57,0x8cba54);
    for(let i=0;i<7;i++) {
      const u=x+.57*cos(i*2.9), v=z+.44*sin(i*2.43);
      p.tri([u-.11,.84,v],[u,.97,v-.08],[u+.12,.84,v],pine);
      p.drum(u,.956,v,.066,.076,.044,i%2?milk:sun,5);
    }
  }
}

// The arch is open at BOTH ends. The lining and terrain use the same inclined
// rail datum; no opacity changes, disappearance timers or camera-facing masks.
function mountain(p:Paint, terrain:Paint) {
  const arch=(i:number,r:number):XY=>[-r*cos(i*PI/12),1.91+r*sin(i*PI/12)];
  const inner:XY[]=[[-1.79,-.47],...Array.from({length:13},(_,i)=>arch(i,1.79)),[1.79,-.47]];
  const rings=Array.from({length:9},(_,i)=>{
    const t=14.45+i*1.1/8, center=route.point(t);
    const bump=sin(i*PI/8);
    const at=(d:number,h:number,dx=0):Point=>[center.x+dx,center.y+h,center.z+d];
    const shell:XY[]=[[-6.4,-.53],[-5.24,1.93],[-4.61,3.86+.94*bump],[-3.6,4.54+1.16*bump],
      [-2.52,4.87+1.52*bump],[-1,4.74+1.52*bump],[.25,4.44+1.15*bump],
      [1.54,4.21+.61*bump],[2.13,3.55+.58*bump],[2.61,2.45],[2.93,.92],[3.23,-.47]];
    return {at,shell};
  });
  for(let i=1;i<rings.length;i++) {
    const a=rings[i-1], b=rings[i];
    for(let j=1;j<inner.length;j++) {
      const u=inner[j-1], v=inner[j];
      p.face(a.at(...u),a.at(...v),b.at(...v),b.at(...u),i===1||i===8?0x33465a:0x182639);
    }
    for(let j=1;j<a.shell.length;j++) {
      const c=j<9 ? (j<6?0x5a9d4f:j<8?0x7fb74c:0x569b49):j===9?0x758a5c:0x8d8265;
      const u=a.at(...a.shell[j-1]), v=a.at(...a.shell[j]), w=b.at(...b.shell[j]), q=b.at(...b.shell[j-1]);
      p.tri(u,v,w,c,.98+.06*sin(i*5+j*1.27));
      p.tri(u,w,q,c,.95+.08*sin(i*8+j*6.2));
    }
  }
  for(const i of [0,8]) {
    const {at,shell}=rings[i];
    const sign=i?-1:1;
    // Facade spans the semicircular opening to the stepped grass contours.
    const cap:XY[]=[];
    for(let j=0;j<shell.length;j++) {
      cap.push(shell[j]);
      if (j===4||j===6||j===8) cap.push([(shell[j][0]+shell[j+1][0])*.5,(shell[j][1]+shell[j+1][1])*.5]);
    }
    for(let j=1;j<inner.length;j++) {
      const a=inner[j-1], b=inner[j];
      p.face(at(...a),at(...b),at(...cap[j]),at(...cap[j-1]),j<5?0x71934c:0x817b69);
    }
    const face=(j:number,r:number)=>at(...arch(j,r),sign*.16);
    for(let j=0;j<12;j++) {
      p.face(face(j,1.79),face(j+1,1.79),face(j+1,2.22),face(j,2.22),j%2?0xcf683f:0xb94f34);
      p.face(face(j,1.79),face(j+1,1.79),at(...arch(j+1,1.79)),at(...arch(j,1.79)),0x5e524a);
      p.face(face(j,2.22),face(j+1,2.22),face(j+1,2.33),face(j,2.33),cream);
    }
    for(const s of [-1,1]) {
      for(let j=0;j<5;j++) {
        const y=-.39+j*.46;
        p.face(at(s*1.79,y,sign*.16),at(s*2.28,y,sign*.16),at(s*2.28,y+.46,sign*.16),
          at(s*1.79,y+.46,sign*.16),j%2?0xba4e32:0xd36945);
      }
      p.beam(at(s*1.71,1.86,sign*.13),at(s*2.47,1.86,sign*.13),.31,.19,cream);
      p.beam(at(s*1.73,1.44,sign*.09),at(s*1.9,1.44,sign*.09),.26,.38,sun);
    }
    p.beam(at(-.22,3.98,sign*.17),at(.22,3.98,sign*.17),.22,.65,milk);
  }
  for(const [x,y,z,s] of [[-16.4,12.48,-17.51,.76],[-15.65,12.43,-16.69,.81],[-14.67,12.65,-17.4,.66]]) cedar(p,x,z,s,y);
  p=terrain;
  for(const [x,z,s] of [[-22.55,-19.68,1.06],[-20.37,-18.86,1.44],[-26.22,-18.61,.92],
    [-37.4,-21.01,1.43],[-35.7,-22.03,.87],[-38.14,-18.32,1.64],[-24.1,-13.27,.57],
    [-11.09,-18.76,1.24],[-10.11,-20.34,1.59],[-8.68,-18.63,1.07],[-7.61,-19.51,.96],
    [-6.34,-18.58,1.31],[-4.91,-20.2,1.15],[-1.69,-18.92,1.23],[1.13,-19.68,1.62],
    [3.51,-18.41,1.32],[-9.63,-13.4,.55],[-6.76,-13.58,.61],[-1.35,-13.54,.6]]) cedar(p,x,z,s);
  // Successive ridgelines are outside the train and portal sight lines.
  for(const [x,z,r,h] of [[-45,-25,8,8],[-26,-30,7.9,6],[-17,-31,10,9],[-7,-27,6,6],[2,-30,8,8]]) {
    p.drum(x,grade(x)-.8,z,r,r*.47,h*.67,0x488966,9);
    p.drum(x,grade(x)-.8+h*.67,z,r*.47,r*.12,h*.33,0x72ad71,9);
  }
}

function summit(p:Paint) {
  const x=-33.5,z=-20.5,y=grade(x);
  p.box(-32,y,-17.59,6.11,.32,1.67,0xc7c7b9);
  p.box(-32,y+.321,-16.99,6.04,.021,.14,sun);
  p.box(x+.5,y+.012,z+.51,5.23,.079,4.13,0x649553);
  p.drum(x,y,z,2.51,2.21,.78,slate,12);
  p.drum(x,y+.78,z,2.23,2.23,1.47,milk,12);
  p.drum(x,y+1.23,z,2.28,2.28,.67,0x276997,12);
  p.drum(x,y+2.25,z,2.41,2.41,.21,red,12);
  p.drum(x,y+2.46,z,2.11,1.89,.95,0xcfe4e5,12);
  p.drum(x,y+3.41,z,1.89,1.25,.86,milk,12);
  p.drum(x,y+4.27,z,1.25,.24,.37,milk,12);
  for(let j=0;j<5;j++) {
    const a=j*PI/10,b=a+PI/10;
    p.beam([x,y+2.42+2.26*sin(a),z+2.19*cos(a)],[x,y+2.42+2.26*sin(b),z+2.19*cos(b)],.53,.12,slate);
  }
  p.box(x-.72,y+.67,z+2.13,.72,1.17,.32,slate);
  p.box(x-.72,y+.72,z+2.29,.56,.94,.16,0x52b5c7);
  // Communication mast, folded yellow awning and the last pair of buffers.
  const u=-29.32;
  p.box(u,y,-19.17,2.26,1.76,1.81,ivoryStone);
  p.box(u,y+1.15,-19.17,2.35,.43,1.92,blue);
  p.box(u,y+1.76,-19.17,2.52,.17,2.1,slate);
  for(let i=0;i<7;i++) p.drum(u,y+1.93+i*.58,-19.17,.31-i*.036,.274-i*.036,.58,i%2?milk:red,7);
  p.drum(u,y+5.99,-19.17,.14,.13,.25,sun,7);
  p.box(-31.4,y+1.53,-17.8,4.81,.13,1.08,sun);
  for(const s of [-1,1]) p.box(-31.4+s*2.11,y+.32,-17.61,.11,1.21,.11,slate);
  for(const [end,h,v] of [[-19.91,1.12,17],[-34.94,7.8,-15.5]]) {
    for(const a of [-1,1]) p.box(end,h-.24,v+a*.61,.18,.7,.16,ink);
    p.box(end,h+.32,v,.27,.26,1.61,red);
    for(const a of [-1,1]) p.box(end,h+.32,v+.45*a,.29,.26,.27,milk);
  }
}

function scenery(root:Group, roof?:Group) {
  const p=new Paint(), water=new Paint(), bus=new Paint();
  cityGround(p,water); highway(p); lanes(p); blocks(p); clockStation(p); crossing(p);
  const shell=roof ? new Paint() : p;
  gardens(p); viaduct(p); mountain(shell,p); summit(p);
  if(roof) shell.attach(roof,'city-tunnel');
  finishLandscape(p);
  p.attach(root,'city-clock-garden-summit');
  const ripple=water.attach(root,'city-river');
  car(bus,0,.957,-7.13,0x21a18d,true);
  const coach=bus.attach(root,'city-ring-road-bus');
  const update=(time:number)=>{
    ripple.position.z=.43*sin(.9*time);
    coach.position.x=((time*2.19+61)%110)-55;
  };
  update(0);
  return update;
}

export const city:RailScene = {
  route,scenery,background:'#c3e6f2',
  title:'さくらまちと あかいはし',startLabel:'とけいだいえき',endLabel:'さんちょうきちえき',
  landmarks(pos) {
    if(pos===0) return [new Vector3(-18.7,6.36,13.1),new Vector3(-18.6,2.8,7.01)];
    if(pos>=2&&pos<=4) return [new Vector3(-3.6,3.9,17),new Vector3(4,3.9,17)];
    if(pos>=9&&pos<=11) return [new Vector3(9,1,-7),new Vector3(15,1,-7)];
    if(pos>=14&&pos<=15) return [new Vector3(-15,14.28,-17)];
    if(pos>=16) return [new Vector3(-33.5,12.1,-20.5), new Vector3(-29.3,13.71,-19.2)];
    return [];
  },
  enemy(pos,branch) {
    const shift=pos===14?-3.55:pos===4?3.18:3.65;
    return route.point(pos,branch).addScaledVector(route.tangent(pos,branch).setY(0).normalize(),shift);
  }
};


function lanes(p:Paint) {
  // Narrow lanes feed the main roads. Short driveway aprons and zebra stripes
  // provide scale without high-frequency detail under the playable route.
  for(const x of [18.88,26.99,-32.44]) {
    const z=x===26.99?15.61:6.33;
    p.box(x,.832,z,1.98,.025,27.2,0xdcd1af);
    p.box(x,.857,z,1.54,.019,27.2,0x88939b);
    if(x!==26.99) for(let i=-2;i<=2;i++) p.box(x+.29*i,.879,-4.77,.15,.008,.51,milk);
  }
  for(const z of [4.75,9.62,13.89,18.14]) p.box(22.9,.844,z,8.13,.04,.79,0xe0c599);
  for(const x of [-14.15,-23.38]) p.box(x,.835,-2.04,.87,.026,8.17,0xdcc79a);
  for(let i=0;i<7;i++) p.box(-13.36+i*.45,.925,-5.01,.25,.01,.68,milk);
  for(const z of [4.22,7.68,11.79,14.4]) p.box(-8.63,.835,z,4.33,.019,.61,0xe9cd96);
  for(const z of [-1.3,2.28,10.35]) {
    p.box(-30.2,.84,z,1.18,.011,4.2,0xc8ba9e);
    p.box(-28.1,.84,z,2.96,.024,1.07,0xc8ba9e);
  }
}

function finishLandscape(p:Paint) {
  for(const [x,z,r] of [[-27.1,-22.1,1.28],[-37,-19.68,.9],[-23.3,-19.2,1],
    [-36.8,-14.06,.69],[-19.14,-20.66,.92],[-10.96,-21.37,1.27],
    [-2.69,-22.73,1.42],[1.52,-23.29,1.18]]) cedar(p,x,z,r);
  for(const [x,z,s] of [[-16.34,-13.07,1.36],[-15.4,-12.83,1.22],[-13.4,-13.08,1.32],
    [-18.15,-12.94,.72],[-11.77,-12.94,.94],[-19.38,-20.63,1.6],[-20.4,-22.27,1.9]]) {
    const y=grade(x);
    p.drum(x,y-.44,z,s*.61,s*.43,s*1.29,0x8b8966,6);
    p.drum(x,y-.44+s*1.29,z,s*.45,s*.27,.28,0x89ad50,6);
  }
  for(const [x,z] of [[-28,-14],[-29.42,-13.6],[-33.96,-13.78],[-35.73,-13.58]]) {
    const y=grade(x);
    disc(p,x,y+.013,z,.63,.36,0x7db654);
    for(let i=0;i<4;i++) p.drum(x+.52*cos(i*4),y+.021,z+.24*sin(i*4),.067,.093,.16,i%2?sun:milk,6);
  }
  // Safety railing on the approach to the exposed hilltop station.
  for(let i=0;i<11;i++) {
    const x=-35.7+i*.81;
    p.box(x,grade(x),-13.17,.085,.32,.085,slate);
  }
  p.box(-31.65,grade(-32)+.28,-13.17,8.25,.068,.078,cream);
  for(const [x,z,s] of [[-29.1,18.37,1.25],[-34.66,13.4,1.49],[-35.8,10.6,1.14],
    [-34.04,3.16,1.33],[-33.91,-3.36,1.26],[19.9,16.71,.83],[24.1,16.24,1.37],
    [22.73,15.8,.8],[25.66,-16.24,1.48],[22.33,-14.54,1.23],[30.9,-14.16,1.39],
    [16.87,-18.26,1.09],[15.83,-17.11,.88],[13.62,-17.21,1.32],[12.5,-20.27,1.56],
    [8.73,-21.34,1.14],[8.35,-19.65,1.31],[7.89,-17.42,.94],[8.32,-18.99,1.24]]) {
    tree(p,x,z,s,x<0||z>13);
  }
}

