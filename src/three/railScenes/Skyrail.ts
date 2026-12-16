import { Group, Vector3 } from 'three';
import { Paint, type Point } from '../RailArt';
import { makeRailRoute } from '../RailRoute';
import type { RailScene } from '../RailScene';
import { oval } from './DinoFamily';

const {PI,cos,sin}=Math;
const scarlet=0xec4240, orange=0xff7a40, gold=0xffc44e, cream=0xfff4ce;
const ocean=0x327ab2, teal=0x159996, iron=0x304673, white=0xfffdf1;

const route=makeRailRoute({
  main:[
    [-23,10.6,18],[-15,10.6,18],[-7,10.9,18],[1,11.1,18],[9,11.3,17.2],
    [16,11.6,14],[16,11.7,8],[16,11.7,1],[16,11.6,-5.2],
    [9.2,11.3,-9.2],[1.8,11.1,-8.5],[-4.7,10.8,-4.6],[-12.3,10.8,-3.8],
    [-19.6,11.3,-7.9],[-21,11.7,-16.7],[-14,11.8,-22.3],
    [-6,11.8,-22.3],[2,11.8,-22.3],[10,11.8,-22.3],
  ],
  reward:[[21.4,11.85,8],[21.4,11.85,1]],
  thrill:[[10.6,11.4,8],[10.6,11.4,1]],
  ballast:0x324970,steel:0xf8f1d6,sleeper:0x976246,
});

// Riveted Warren truss, with each node sampled on the authored spline.
// The lattice hangs below the deck, never over the engine or its plates.
function viaduct(root:Group){
  const p=new Paint(), pitch=4;
  for(const branch of ['reward','thrill'] as const){
    const inner=branch==='thrill';
    for(let j=inner?5*pitch:0;j<(inner?8:18)*pitch;j++){
      const at=(u:number,side:number,level:number):Point=>{
        const a=route.point(u/pitch,branch),b=route.tangent(u/pitch,branch);
        return [a.x-b.z*side,a.y+level-(inner?.027:0),a.z+b.x*side];
      };
      const c=inner ? 0x3175bc : scarlet;
      for(let k=0;k<3;k++){
        const a=j+k/3,b=a+1/3;
        p.beam(at(a,0,-.56),at(b,0,-.56),2.87,.41,iron);
        for(const s of [-1,1])p.beam(at(a,s*1.32,-.33),at(b,s*1.32,-.33),.26,.29,c);
      }
      for(const s of [-1,1]){
        const low=at(j,s*1.24,-2.59),next=at(j+1,s*1.24,-2.59);
        const top=at(j+.5,s*1.24,-.68);
        p.beam(low,next,.25,.26,c);
        p.beam(low,top,.23,.24,inner ? 0x7de5ff : orange);
        p.beam(top,next,.23,.24,c);
        const pin=at(j,s*1.32,-.25);
        p.box(...pin,.24,.19,.24,gold);
      }
      p.beam(at(j,-1.4,-2.56),at(j,1.4,-2.56),.19,.19,iron);
    }
  }
  // The long first span is deliberately pier-free for the airship.
  for(const knot of [0,2.87,5,8,10,12,14,16,18]){
    const {x,y,z}=route.point(knot);
    p.drum(x,y-4,z,1.01,1.24,1.44,iron,8);
    p.drum(x,y-3.33,z,1.29,1.29,.23,gold,8);
    p.drum(x,y-11,z,1.72,.92,7.11,white,8);
    for(const h of [4,7,9.5]) p.drum(x,y-h,z,.75+h*.108,.7+h*.108,.55,scarlet,8);
  }
  for(const k of [0,18]){
    const {x,y,z}=route.point(k);
    p.box(x+Math.sign(k-1)*.88,y-.86,z,2.1,.41,2.8,iron);
    p.box(x+Math.sign(k-1)*1.84,y-.45,z,.34,.65,2.3,scarlet);
  }
  p.attach(root,'skyrail-truss');
}

function stratus(root:Group) {
  const p=new Paint();
  p.band([-108,-19,-100],[108,-19,-100],[108,-19,100],[-108,-19,100],0xb4efff,0x5dbaf4);
  // Nested decks of cumulus separated by rich open-blue gaps. The upper
  // drift always stays below the actor lane, even on a very wide device.
  const bank=(x:number,y:number,z:number,r:number,c:number)=>{
    oval(p,x,y,z,r*1.55,.54*r,.94*r,c,9,5);
    oval(p,x-.32*r,y+.21*r,z-.18*r,r*.92,.78*r,.84*r,c,8,5);
    oval(p,x+.79*r,y+.12*r,z+.36*r,r*.76,.56*r,.8*r,c,8,5);
  };
  for(let x=-5;x<=5;x++)for(let z=-4;z<=4;z++){
    const a=x*2.76+z*5.78;
    if(cos(3*a)>.6)continue;
    bank(12.9*x+4*sin(a),-12+2*cos(a*3),11*z+3*sin(2*a),4.4+1.9*cos(a*4),0xc1eeff);
  }
  for(const [x,z,r] of [[-30,18,6],[-21,7,4.3],[-13,3,4.1],[.4,20,4.8],[12,27,5],
    [25,19,6],[31,1,4.6],[22,-7,4.8],[12,-11,4.2],[1,-7,5],[-16,-6,5],
    [-30,-11,5.2],[-29,-24,5.5],[-18,-31,6],[9,-19,4.6],[17,-29,5.1],[1,6,3.4],[-2.24,30,4.52]]) {
    bank(x,-.3+1.24*sin(z),z,r,0xf2feff);
  }
  for(const [x,z] of [[-23,18],[1,18],[16,14],[16,-5.2],[-12,-4],[-21,-17],[-6,-22]]){
    bank(x,2.14,z,2.37,white);
  }
  for(let i=0;i<40;i++){
    const x=34*cos(i*3.1),z=29*sin(i*1.12),w=1.3+sin(i);
    p.face([x-w,-3,z],[x,-3,z-.11],[x+w,-3,z],[x,-3,z+.11],white);
  }
  p.attach(root,'skyrail-cloud-sea');
}

// Tapered, moss-capped basalt islands. The wheel island and the cascade
// straddle the real switch, not the decorative flags on the screen.
function island(p:Paint,x:number,y:number,z:number,r:number) {
  p.drum(x,y-r*1.54,z,r*.06,r*.9,r*1.33,0x736987,9,.94);
  for(let i=0;i<9;i++){
    const a=i*2*PI/9,w=r*(.69+.06*cos(3*a)),h=r*(.52+.43*sin(i*3.7)**2);
    p.drum(x+w*cos(a),y-h-r*.17,z+w*sin(a),.02,r*.31,h, i%2?0xa78074:0xd4a481,5);
  }
  p.drum(x,y-r*.31,z,r*.91,r,.23*r,0x279275,12);
  p.drum(x,y-r*.08,z,r,r*.96,.08*r,0x8ecd48,12);
  for(let i=0;i<10;i++){
    const a=i*2*PI/10;
    if(i===2 || i===3)continue;
    oval(p,x+r*.81*cos(a),y+.06*r,z+r*.81*sin(a),.14*r,.16*r,.133*r,i%2?0x1e9d79:0x4fb54f,6,4);
  }
}

function mill(root:Group,x:number,y:number,z:number,r:number) {
  const islandArt=new Paint();
  island(islandArt,x,y,z,r);
  islandArt.drum(x+.32,y+.025,z+.32,1.82,1.82,.03,0x5da036,12);
  islandArt.drum(x,y,z,1.37,.83,4.24,cream,12);
  islandArt.drum(x,y+.24,z,1.38,1.35,.17,orange,12);
  islandArt.drum(x,y+3.68,z,1.08,1.08,.26,teal,12);
  islandArt.drum(x,y+4.19,z,1.48,.14,1.55,scarlet,12);
  islandArt.drum(x,y+5.74,z,.17,0,.31,gold,8);
  for(const d of [-1,1]){
    islandArt.box(x+d*1.14,y+.26,z,.36,1.45,.62,iron);
    islandArt.box(x+d*1.18,y+2.43,z,.13,.61,.47,ocean);
  }
  for(let j=0;j<14;j++){
    const a=j*2.31;
    oval(islandArt,x+.63*r*cos(a),y+.11,z+.67*r*sin(a),.19,.18,.17,j%3?gold:white,5,3);
  }
  islandArt.beam([x,y+3.63,z],[x+.16,y+3.63,z+1.9],.25,.25,iron);
  islandArt.attach(root,'skyrail-windmill');
  const blades=new Paint();
  for(let i=0;i<4;i++){
    const a=i*PI/2, at=(u:number,v:number):Point=>[u*cos(a)-v*sin(a),u*sin(a)+v*cos(a),.061*v];
    blades.beam(at(0,0),at(3.3,0),.16,.18,iron);
    blades.beam(at(.74,-.44),at(3.27,-1.05),.105,.12,iron);
    for(const [a,b,c] of [[.74,2.46,white],[2.46,2.91,scarlet],[2.91,3.27,gold]]){
      blades.face(at(a,.054),at(b,.054),at(b,-b*.24-.265),at(a,-a*.24-.265),c);
    }
    for(let j=0;j<3;j++){
      const u=1.08+j*.51;
      blades.beam(at(u,.06),at(u,-u*.24-.265),.07,.088,teal);
    }
  }
  oval(blades,0,0,.08,.36,.36,.41,scarlet);
  const pivot=new Group();
  root.add(pivot);
  pivot.position.set(x+.16,y+3.63,z+1.9);
  pivot.rotation.set(-.225,.1,0);
  const rotor=blades.attach(pivot,'skyrail-turbine');
  return (t:number)=>{rotor.rotation.z=.54+t*.74;};
}

function cataract(root:Group) {
  const x=5.19,z=3.5,y=10.2;
  const p=new Paint();
  island(p,x,y,z,4.1);
  p.drum(x,y+.055,z,3.33,3.33,.026,cream,16);
  p.drum(x,y+.081,z,3.12,3.12,.02,0x41dddc,16);
  p.drum(x,y+.101,z-.2,2.17,2.17,.019,0x20aada,16);
  const at=(w:number,t:number):Point=>[x+w,y+.125-13.84*t*t,z+5.4+2.32*t+.14*cos(w*3)];
  // A flared channel carries the lake beyond the rock lip and then drops.
  for(let i=-5;i<5;i++){
    const a=i*.32,b=(i+1)*.32,c=[0xbffff2,0x33c9eb,0x2aade0,0x52ebf2,0x28bbdc][i+5===9?0:(i+5)%5];
    p.face([x+a,y+.115,z+1.39],[x+b,y+.115,z+1.39],at(b,0),at(a,0),c);
    for(let j=0;j<9;j++) p.band(at(a,j/9),at(b,j/9),at(b,(j+1)/9),at(a,(j+1)/9),c,0xb4fbfe);
  }
  for(let i=0;i<8;i++){
    oval(p,x+1.6*cos(i*2.4),y+.13,z+4.8+.44*cos(i),.63,.31,.53,white,6,4);
    oval(p,x+1.82*cos(i*2.4),-.56,z+6.4+.84*sin(i),1.7,1.06,1.39,0xdbffff,7,4);
  }
  p.attach(root,'skyrail-waterfall');
  const spray=new Paint();
  oval(spray,0,0,0,.115,.54,.093,white,6,4);
  const first=spray.attach(root,'skyrail-spray');
  const drops=Array.from({length:12},(_,i)=>{
    const piece=i?first.clone():first;
    if(i) root.add(piece);
    return piece;
  });
  return (t:number)=>{
    for(let i=0;i<drops.length;i++){
      const u=(t*.63+i*.37)%1;
      drops[i].position.set(x+1.48*cos(i*5.7),y-10.06*u*u-.39,z+5.91+2.27*u);
    }
  };
}

// The envelope is segmented in gores around a horizontal axis. Two brass
// straps connect to the cabin; the aft propeller rotates on its own axle.
function airship(root:Group) {
  const ship=new Group(),p=new Paint();
  ship.name='skyrail-airship';
  root.add(ship);
  const profile=(u:number,v:number):Point=>{
    const a=(u/20-.5)*PI,b=v*PI/8;
    return [4.86*sin(a),1.63*cos(a)*cos(b),1.63*cos(a)*sin(b)];
  };
  for(let i=0;i<20;i++)for(let j=0;j<16;j++){
    const c=i<4||i>16?scarlet : i===4||i===16||j===3||j===12?gold :
      j>=5&&j<=10 ? teal : (j===0||j===15?white:cream);
    p.face(profile(i,j),profile(i+1,j),profile(i+1,j+1),profile(i,j+1),c,.86+.17*cos((j+.5)*PI/8)+.088*cos(i*.68));
  }
  for(const d of [-1,1]){
    const fin=(u:number,v:number):Point=>[u,v*d,0];
    p.face(fin(-4.39,.41),fin(-4.93,2.18),fin(-3.77,1.91),fin(-2.66,.49),scarlet);
    p.face([-4.52,0,.81*d],[-5.09,0,2.24*d],[-3.75,0,2.31*d],[-2.6,0,.9*d],teal);
    p.beam(fin(-4.73,1.58),fin(-3.56,1.56),.14,.14,gold);
    for(const side of [-1,1]){
      p.beam([d*2.08,-1.1,.94*side],[1.04*d,-2.13,.54*side],.11,.11,iron);
    }
  }
  p.box(.23,-2.78,0,3.11,.47,1.34,scarlet);
  p.box(.23,-2.31,0,3.02,.72,1.21,cream);
  for(let k=0;k<5;k++) p.box(1.34-.56*k,-2.22,0,.45,.47,1.24,ocean);
  p.box(1.74,-2.31,0,.11,.5,1.14,iron);
  p.box(.23,-1.61,0,3.29,.17,1.37,gold);
  p.attach(ship,'skyrail-gondola');
  const spin=new Paint();
  oval(spin,0,0,0,.29,.31,.31,gold,7,5);
  for(let j=0;j<3;j++){
    const a=2*PI*j/3;
    spin.beam([0,0,0],[0,cos(a)*1.15,sin(a)*1.15],.21,.25,iron);
  }
  const prop=spin.attach(ship,'skyrail-propeller');
  prop.position.x=-4.98;
  return (t:number)=>{
    // A closed orbit low enough for the propeller and fins to clear the
    // bottom chord at both crossings. The train's own clock is untouched.
    const a=.27*t+1.42;
    ship.position.set(-11.78+3.42*cos(a),3.7+.29*cos(a*3),17.99+8.9*sin(a));
    ship.rotation.y=Math.atan2(-8.9*cos(a),-3.42*sin(a));
    ship.rotation.z=.044*sin(3*a);
    prop.rotation.x=t*4.39;
  };
}

function spaceport(root:Group,roof:Group) {
  const pad=new Paint(), gate=new Paint();
  const x=-11,z=-28.34,y=11.8;
  island(pad,x,y-.5,z,5.38);
  island(pad,-22,10.02,18,3.91);
  island(pad,-9.45,9.74,-3.48,3.67);
  for(const [a,b,c] of [[-22,10.6,18],[-4,y,-22.3]]){
    pad.box(a,b-.96,c-2.14,7.9,.76,2.77,teal);
    pad.box(a,b-.2,c-2.13,7.97,.14,2.68,cream);
    for(let j=0;j<5;j++) pad.box(a-3+j*1.5,b-.057,c-3.17,.79,.017,.24,orange);
  }
  // A striped windsock over the little island halfway to the launch site.
  pad.drum(-9.82,9.74,-6.41,.16,.09,3.98,iron,6);
  oval(pad,-9.82,13.78,-6.41,.19,.19,.19,gold,6,4);
  for(let i=0;i<5;i++){
    const ring=(j:number,v:number):Point=>{
      const a=v*PI/4,r=.52-.052*j;
      return [-9.94-.74*j,13.14-.033*j*j+r*cos(a),-6.41+r*sin(a)];
    };
    for(let k=0;k<8;k++)pad.face(ring(i,k),ring(i,k+1),ring(i+1,k+1),ring(i+1,k),i%2?cream:scarlet,.78+.22*cos((k+.5)*PI/4));
  }
  // The tower stands behind the terminal. A cut-away lintel over knot
  // fourteen is lifted by the existing board when it pauses in the arch.
  pad.drum(x,y-.52,z,3.91,3.91,.44,iron,20);
  pad.drum(x,y-.08,z,3.34,3.34,.2,gold,20);
  pad.drum(x,y+.12,z,2.83,2.83,.19,teal,20);
  pad.drum(x,y+.31,z,2.46,2.46,.11,iron,20);
  for(const d of [-1,1]){
    for(const k of [-1,1])pad.box(x-3.39+d*.51,y-.51,z+k*.78,.19,10.5,.19,scarlet);
    for(let i=0;i<7;i++){
      pad.beam([x-3.39+d*.51,y+1.46*i-.43,z-.78],[x-3.39+d*.51,y+1.46*i+.99,z+.78],.13,.13,cream);
    }
  }
  for(let i=0;i<7;i++) pad.box(x-3.39,y+i*1.46,z,1.4,.13,1.81,orange);
  for(const h of [3,7.86]) pad.box(x-2.35,y+h,z,2.77,.31,1.4,iron);
  for(const a of [-15.04,-12.62]){
    for(const side of [-1,1]){
      const z=-22.3+side*2.53;
      gate.box(a,y-.69,z,.63,4.81,.82,scarlet);
      gate.box(a,y+2.9,z,.68,.43,.91,gold);
      pad.box(a,y-1.02,z,.96,1.23,1.14,iron);
    }
    gate.box(a,y+3.76,-22.3,.74,.78,5.91,teal);
    for(let i=0;i<5;i++)gate.box(a,y+3.84,-24.36+i, .76,.56,.41,cream);
  }
  for(const side of [-1,1])gate.box(-13.83,y+4.4,-22.3+side*1.91,3.29,.21,.41,orange);
  gate.attach(roof,'skyrail-launch-gate');
  pad.attach(root,'skyrail-spaceport');
  const rocket=new Paint();
  rocket.drum(0,0,0,1.03,.84,.83,iron,12);
  rocket.drum(0,.82,0,1.34,1.34,5.69,white,16);
  rocket.drum(0,2.18,0,1.351,1.351,.81,scarlet,16);
  rocket.drum(0,6.51,0,1.34,.78,1.55,orange,16);
  rocket.drum(0,8.06,0,.78,0,1.25,scarlet,16);
  for(const d of [-1,1]){
    rocket.drum(1.59*d,.31,0,.51,.51,3.65,gold,10);
    rocket.drum(1.59*d,3.96,0,.51,0,.95,orange,10);
    rocket.tri([1.19*d,3.1,0],[2.65*d,.28,0],[1.1*d,.52,0],scarlet);
    oval(rocket,0,4.65,d*1.27,.72,.72,.17,teal,12,7);
    oval(rocket,0,4.65,d*1.38,.49,.49,.15,0x4ec9ed,12,7);
    oval(rocket,-.133,4.82,d*1.53,.13,.12,.045,white);
  }
  const shuttle=rocket.attach(root,'skyrail-rocket');
  const vapor=new Paint();
  for(let j=0;j<10;j++) {
    const a=j*.63,r=j%2?.8:1.31;
    oval(vapor,2.38*cos(a),.42+j%3*.39,2.38*sin(a),r,1.33*r,r,white,7,5);
  }
  vapor.drum(0,.11,0,1.6,.56,3.21,gold,9);
  const steam=vapor.attach(root,'skyrail-liftoff');
  steam.position.set(x,y+.42,z);
  return (along:number,reduced:boolean)=>{
    const u=Math.max(0,Math.min(1,(along-32)/6));
    const launch=reduced?0:u*u*(3-2*u);
    shuttle.position.set(x,y+.42+3.17*launch,z);
    steam.visible=launch>.001;
    steam.scale.setScalar(launch);
  };
}

export const skyrail:RailScene={
  route,title:'くものうえのてっきょう',background:'#7bd5f5',startLabel:'そらの みなと',endLabel:'ロケットえき',
  scenery(root,roof){
    stratus(root);
    viaduct(root);
    const sail=airship(root),spin=mill(root,31.2,10.63,6.97,4.67);
    const spill=cataract(root),lift=spaceport(root,roof??root);
    sail(0);spin(0);spill(0);lift(0,false);
    return (time,motion)=>{
      const t=motion?.reduced?0:time;
      sail(t);spin(t);spill(t);lift(motion?.along??0,!!motion?.reduced);
    };
  },
  landmarks(knot) {
    if(knot<2.44)return [new Vector3(-17.6,2.83,27.64),new Vector3(-11.4,.8,27.5)];
    if(knot>4.1&&knot<7.24)return [new Vector3(5.19,7,8),new Vector3(31.22,16.34,6.97)];
    if(knot>=12.4&&knot<16.55)return [new Vector3(-9.4,23.74,-29.41)];
    return [];
  },
};
