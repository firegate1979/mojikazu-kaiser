import { Group, Vector3 } from 'three';
import { Paint, type Point } from '../RailArt';
import { makeRailRoute } from '../RailRoute';
import type { RailScene } from '../RailScene';
import { blueEarth, parabolicDish } from './MoonEarth';

const {PI,cos,sin}=Math;
const TAU=PI*2;
const steel=0x495c7e,ink=0x19294a,snow=0xf8fbff,gold=0xffb537,ice=0x8eeaf9,
  teal=0x118cb4,rust=0xed693c,titanium=0x9caed3;

// Two crater arcs, joined by the wide observatory siding. The silver
// platform levels out from the airlock through all five overrun stops.
const route=makeRailRoute({
  main:[[-27,.44,13],[-22,.44,19],[-14,.44,23],[-5,.44,21],[2,.44,15],[11,.44,13],
    [18,.44,8],[18,.44,0],[11,.44,-6],[6,.44,-12],[-1,.44,-14],[-9,.44,-11],
    [-14,.44,-5],[-23,.44,-4],[-29,.44,-9],[-28,.44,-17],[-21,.44,-22],[-13,.44,-24],[-5,.44,-24]],
  reward:[[18,.44,8],[18,.44,0]],thrill:[[6,.44,8],[6,.44,0]],
  ballast:ink,steel:0xe8fdff,sleeper:0x597cc6,
});

// Ridged calderas with a bright exterior, steep cut and a violet shadow on
// the floor. The surface is decorative: no position or fog state is stored.
function crater(p:Paint,x:number,z:number,r:number,depth=1) {
  const n=r>4?36:16;
  const at=(i:number,s:number,h:number):Point=>{
    const a=i*TAU/n, rho=s*r*(1+.029*sin(7*a)+.015*cos(3*a));
    return [x+cos(a)*rho,.024+h*r*(1+.15*cos(5*a)),z+sin(a)*rho*depth];
  };
  for(let i=0;i<n;i++) {
    const c=cos((i+.5)*TAU/n-.58), j=i+1;
    p.face(at(i,1,0),at(j,1,0),at(j,.81,.14),at(i,.81,.14),0xd4dcf2,.91-.25*c);
    p.face(at(i,.81,.14),at(j,.81,.14),at(j,.71,.14),at(i,.71,.14),snow,.88-.15*c);
    p.face(at(i,.71,.14),at(j,.71,.14),at(j,.56,.004),at(i,.56,.004),0xa5afd1,.69+.42*c);
    p.tri([x,.046,z],at(i,.56,.004),at(j,.56,.004),0x909cc0,.85+.04*c);
  }
  if(r>2.8){
    p.drum(x,.044,z,.18*r,.12*r,.073*r,0xb8c1da,7);
    p.drum(x-.18*r,.04,z+.11*r,.095*r,.05*r,.047*r,titanium,6);
  }
}
function plateau(root:Group){
  const p=new Paint(),dust=new Paint(),stars=new Paint();
  const rim=[[-35,21],[-38,8],[-37,-13],[-34,-24],[-28,-27],[-8,-29],[5,-27],
    [22,-18],[30,-7],[32,5],[29,18],[18,25],[5,29],[-16,29],[-26,26]];
  for(let i=0;i<rim.length;i++){
    const [x,z]=rim[i],[u,v]=rim[(i+1)%rim.length];
    const a:Point=[x,0,z],b:Point=[u,0,v],c:Point=[u*1.04,-.8,v*1.04],d:Point=[x*1.04,-.8,z*1.04];
    p.tri([0,0,0],a,b,0xd4daf0);
    p.face(a,b,c,d,0xbec8e0);
    p.band(d,c,[u,-3,v],[x,-3,z],0x65739d,0x38365a);
  }
  for(const [x,z,r,d] of [[-12,11,9.1,1],[-20,-13,6,.93],[12,4,3.92,1.32],
    [-31,5,3.6,1],[-31,-1,1.9,1],[5,22,4.7,.95],[-22,6,2,1],[14,-14,5.8,.74],
    [20,15,3.2,.87],[23,11,1.6,1],[25,-6,3.44,.94],[-3,-4,2.9,1.1],[1,-5,1.6,.92],
    [-12.4,-18.8,1.4,1],[-32,-21,1.64,.83],[3,-20,2.7,1],[-2,-21,1.6,1]]) {
    crater(dust,x,z,r,d);
    for(let j=0;j<11;j++){
      const a=j*2.4, k=.08+r*.023*(1+.79*sin(8*j+r)), b=r+1+.7*sin(j*r);
      const px=x+b*cos(a),pz=z+b*d*sin(a);
      dust.drum(px+k*.4,.012,pz+k*.18,1.5*k,1.5*k,.015,titanium,7,.64);
      dust.drum(px,.028,pz,k,k*.57,1.2*k,j%2?0xb8bedf:0xa1b1ce,6);
    }
  }
  for(let i=0;i<126;i++){
    const a=i*2.4, b=35+16*sin(i*4.7)**2;
    const x=-5+b*1.2*cos(a),z=b*sin(a);
    const k=i%8===0?.24:.085;
    stars.drum(x,-2,z,k,k,.05,i%8===0?0xffd15c:0xaccafa,4);
    if(i%8===0) stars.drum(x,-1.99,z,.08,.08,.06,snow,4,6);
  }
  p.attach(root,'moon-regolith');
  dust.attach(root,'moon-craters');
  stars.attach(root,'moon-horizon');
}

// Raised solar cells are single tilted quadrilaterals; drawn in the same
// vertex-colour batch as the supporting ribs and gold hinge.
function solar(p:Paint,x:number,z:number,y:number,span=4){
  p.drum(x,.015,z,.9,.7,.22,steel);
  p.drum(x,.2,z,.2,.2,y-.2,gold);
  const panel=(a:number,b:number):Point=>[x+a*span,y-.41*b,z+b];
  p.beam(panel(-.54,0),panel(.54,0),.13,.32,ink);
  for(let j=0;j<4;j++) for(let i=0;i<6;i++){
    const l=i/6-.5,u=(i+.95)/6-.5,f=.6*j-1.2,b=f+.57;
    p.band(panel(l,f),panel(u,f),panel(u,b),panel(l,b),0x515ddb,0x1c3d88);
  }
  for(const s of [-1,1]){
    p.beam(panel(-.5,s*1.2),panel(.5,s*1.2),.09,.09,ice);
    p.beam(panel(.5*s,-1.2),panel(.5*s,1.2),.08,.08,snow);
  }
}

function station(p:Paint,x:number,z:number,r:number){
  p.drum(x+.33,.01,z+.36,r*1.24,r*1.24,.025,0x939cbb,20);
  p.drum(x,.05,z,r*1.1,r,.39,steel,20);
  p.drum(x,.44,z,r,.97*r,.67,snow,20);
  p.drum(x,1.11,z,r,r,.27,gold,20);
  p.drum(x,1.38,z,r*.96,r*.96,.89,ink,20);
  for(let i=0;i<20;i++){
    const a=(i+.5)*TAU/20;
    p.box(x+.96*r*cos(a),1.55,z+.96*r*sin(a),.19*r,.55,.045,i%4?ice:teal,a+PI/2);
  }
  p.drum(x,2.27,z,r,r*.92,.46,snow,20);
  p.drum(x,2.73,z,r*.92,r*.92,.17,steel,20);
}

function observatory(root:Group){
  const base=new Paint(),cap=new Paint();
  station(base,24.4,4,3.27);
  solar(base,26.3,-.65,1.4,5);
  solar(base,23.6,-2.5,1.28,4);
  base.attach(root,'moon-observatory');
  // Two silver shutter petals parted to reveal a turquoise telescope.
  for(let i=0;i<32;i++){
    const point=(j:number,k:number):Point=>{
      const az=TAU*j/32,el=k*PI/20,r=2.95*cos(el);
      return [r*cos(az),2.95*sin(el),r*sin(az)];
    };
    for(let k=0;k<10;k++){
      const a=point(i,k),b=point(i+1,k);
      const color=i===5||i===10?gold:i>=6&&i<10?ink:k===1?teal:i%4?0xf2f9ff:0xc7d6ef;
      cap.face(a,b,point(i+1,k+1),point(i,k+1),color,.86-.24*cos((i+.5)*TAU/32));
    }
  }
  // Telescope barrel and recessed blue lens on a common optical axis.
  const point=(i:number,u:number,r:number):Point=>{
    const a=i*TAU/16;
    return [r*cos(a),u*.65+.76*r*sin(a),u*.76-.65*r*sin(a)];
  };
  for(let i=0;i<16;i++){
    for(const [u,v,r,c] of [[1.9,3.52,.65,titanium],[3.52,4.26,.68,teal],[4.26,4.72,.77,gold]]){
      cap.face(point(i,u,r),point(i+1,u,r),point(i+1,v,r),point(i,v,r),c,.78-.24*cos(i*TAU/16));
    }
    cap.tri(point(i,4.72,.77),point(i+1,4.72,.77),point(0,4.72,0),ink);
    cap.tri(point(i,4.74,.54),point(i+1,4.74,.54),point(0,4.74,0),i<8?ice:teal);
  }
  const dome=cap.attach(root,'moon-dome');
  dome.position.set(24.4,2.92,4);
  return dome;
}

function garage(root:Group){
  const hangar=new Paint(), buggy=new Paint(),shadow=new Paint();
  hangar.box(-.32,.04,1,5,.13,4.7,steel);
  hangar.box(-.32,.13,.42,4.7,2.79,3.41,snow);
  hangar.box(-.32,.13,2.15,3.48,2.38,.09,ink);
  hangar.box(-.32,2.92,.42,5,.24,3.74,gold);
  hangar.box(-.32,2.38,2.27,3.56,.18,.14,ice);
  hangar.box(-.32,3.16,.42,3.6,.23,2.86,steel);
  hangar.box(-.32,3.39,.42,3.28,.05,2.57,teal);
  for(const s of [-1,1]){
    for(let i=0;i<4;i++) hangar.box(-.32+2*s,.32+.56*i,2.16,.48,.34,.18,rust);
    for(let i=0;i<16;i++) {
      const u=i*.43;
      hangar.box(-.32+s*1.13+.48*sin(u*.64),.022,2.86+u,.41,.022,.16,0x8e9bbf);
    }
    // A six-wheel rover with slim suspension arms and inset bronze hubs.
    for(const z of [-1.16,0,1.16]){
      buggy.beam([s*.66,.9,0],[s*1.12,.46,z],.14,.17,gold);
      for(const [x,r,h,c] of [[1.11,.48,.45,ink],[1.35,.29,.14,steel],[1.45,.17,.085,gold]]){
        const ring=(i:number,f:number):Point=>[s*(x+f*h),.49+r*sin(TAU*i/12),z+r*cos(TAU*i/12)];
        for(let i=0;i<12;i++){
          buggy.face(ring(i,-.5),ring(i+1,-.5),ring(i+1,.5),ring(i,.5),c,i%2?.79:1.24);
          for(const k of [-.5,.5]) buggy.tri(ring(i,k),ring(i+1,k),[s*(x+k*h),.49,z],c);
        }
      }
    }
    buggy.box(s*.63,.84,1.5,.32,.25,.12,ice);
  }
  buggy.box(0,.62,0,1.83,.52,3.02,snow);
  buggy.box(0,1.14,0,1.97,.21,3.1,rust);
  buggy.box(0,1.35,-.62,1.84,.09,1.67,0x3954af);
  buggy.drum(0,1.35,.73,.15,.15,1,gold,8);
  buggy.box(0,2.15,.73,1.65,.78,.86,snow);
  buggy.box(0,2.21,1.17,1.47,.64,.13,ink);
  for(const s of [-1,1]) buggy.box(s*.39,2.31,1.24,.23,.35,.08,ice);
  buggy.beam([.6,2.77,.49],[.8,3.41,.48],.09,.09,ink);
  buggy.drum(.8,3.38,.48,.17,.13,.21,rust);
  shadow.drum(0,0,0,1.72,1.72,.02,0x9099ba,16,1.2);
  hangar.attach(root,'moon-garage');
  return {car:buggy.attach(root,'moon-rover'),shade:shadow.attach(root,'moon-rover-shadow')};
}

function airlock(root:Group,roof:Group){
  const deck=new Paint(),shell=new Paint();
  // The translucent-looking skylights are gaps between the ribs, not
  // overlapping transparent meshes. Only the removable shell spans the rails.
  const at=(i:number,d:number,h:number):Point=>{
    const t=14.34+1.08*i/12,a=route.point(t),dir=route.tangent(t);
    return [a.x-dir.z*d,a.y+h,a.z+dir.x*d];
  };
  for(let i=0;i<12;i++){
    for(const s of [-1,1]){
      deck.beam(at(i,s*2.55,-.23),at(i+1,s*2.55,-.23),.93,.4,steel);
      deck.beam(at(i,s*2.55,0),at(i+1,s*2.55,0),.36,.07,ice);
      shell.face(at(i,2.6*s,.02),at(i+1,2.6*s,.02),at(i+1,2.6*s,1.3),at(i,2.6*s,1.3),i%3?steel:teal);
      shell.beam(at(i,2.57*s,3.04),at(i+1,2.57*s,3.04),.31,.29,ice);
      shell.beam(at(i,1.57*s,4.05),at(i+1,1.57*s,4.05),.46,.25,snow);
      if(i%3) shell.face(at(i,1.54*s,4.03),at(i+1,1.54*s,4.03),at(i+1,0,4.03),at(i,0,4.03),0x6c8ebd);
    }
  }
  for(let i=0;i<=12;i+=3){
    const color=i===0||i===12?gold:snow;
    for(const s of [-1,1]){
      shell.beam(at(i,2.6*s,.03),at(i,2.6*s,3.1),.48,.48,color);
      shell.beam(at(i,2.6*s,3.1),at(i,1.6*s,4.08),.5,.5,color);
    }
    shell.beam(at(i,-1.6,4.08),at(i,1.6,4.08),.45,.43,color);
  }
  for(const x of [-11,-7]) solar(deck,x,-19.5,1.4,3.7);
  deck.drum(-13,.04,-27,1.46,1.04,.52,steel,16);
  deck.drum(-13,.56,-27,1.04,1.04,.2,gold,16);
  deck.drum(-13,.76,-27,.85,.49,1.67,snow,16);
  deck.attach(root,'moon-signal-platform');
  shell.attach(roof,'moon-airlock');
}

export const moon:RailScene={
  route, title:'つきのきち',background:'#0a123b',startLabel:'つきの えき',endLabel:'ちきゅうの みえる えき',
  scenery(root,roof){
    plateau(root);
    const annex=new Paint();
    station(annex,-31.4,16.8,2.53);
    solar(annex,-31.8,11.9,1.36,4.3);
    solar(annex,10,19,1.5,4);
    station(annex,5.9,-16.55,2.21);
    solar(annex,-18,1,1.46,5);
    solar(annex,-12,1,1.46,5);
    annex.attach(root,'moon-outposts');
    const dome=observatory(root),{car,shade}=garage(root);
    airlock(root,roof??root);
    const earth=blueEarth();
    earth.position.set(-21,3.9,-33.5);
    earth.scale.setScalar(5.3);
    earth.rotation.x=-.79;
    root.add(earth,parabolicDish(new Vector3(-13,2.4,-27),earth.position));
    return (time,motion)=>{
      const t=motion?.reduced?0:time;
      const cycle=t*.42%1, jump=4*cycle*(1-cycle);
      dome.rotation.y=-.18+.48*sin(t*.72);
      car.position.set(-.1+.69*sin(t*1.13),.06+1.32*jump,6+1.04*sin(t*.85));
      car.rotation.set(.15*jump*cos(PI*cycle),.37+.47*sin(t),-.09*jump);
      shade.position.set(car.position.x+.26,.048,car.position.z+.15);
      shade.scale.setScalar(1-.31*jump);
      earth.rotation.y=.04*sin(t*.36);
    };
  },
  landmarks(t) {
    if(t>=5&&t<=7) return [new Vector3(24.4,6,4),new Vector3(-.1,4,6)];
    // A six from the airlock can finish the trip without another idle
    // frame. Keep Earth in that shot from the outset, not only on arrival.
    if(t>=14) return [new Vector3(-21,3.9,-36),new Vector3(-13,4,-27)];
    return [];
  },
};
