import { Group, Vector3 } from 'three';
import { Paint, type Point } from '../RailArt';
import { makeRailRoute } from '../RailRoute';
import type { RailScene } from '../RailScene';
import { oval } from './DinoFamily';
import { belt, blocks, cog, gift, honey, ink, ivory, red, blue, mint, pink, floor } from './ToyWorks';

const {cos,sin,PI}=Math;
const rail=4.65;
const route=makeRailRoute({
  main:[
    [-22,rail,18],[-15,rail,18],[-8,rail,19.3],[-.5,rail,19.9],[8,rail,18.2],
    [15.5,rail,14.5],[15.5,rail,8.6],[15.5,rail,1.1],[15.5,rail,-5.1],
    [9.9,rail,-9],[2.7,rail,-8.6],[-3.6,rail,-5.6],[-10.4,rail,-5.1],
    [-17.4,rail,-8.5],[-20,rail,-15.6],[-16.8,rail,-22.1],
    [-10,rail,-23.7],[-2,rail,-23.7],[6,rail,-23.7],
  ],
  reward:[[21,rail,8.3],[21,rail,1.2]],
  thrill:[[10,rail,8.3],[10,rail,1.2]],
  ballast:0x314762,steel:0xfff3cd,sleeper:0xc56d4a,
});

function workshop(root:Group) {
  const p=new Paint();
  p.box(0,-.8,0,95,floor+.76,83,0xb46b4b);
  // A clean raised rim around the wooden table, including wide tablet views.
  for(const side of [-1,1]) {
    p.box(46.25*side,floor-.22,0,2.51,.54,83,blue);
    p.box(0,floor-.22,40.67*side,94,1,1.34,blue);
    p.box(0,floor+.78,40.67*side,94,.1,.51,ivory);
  }
  for(let j=-8;j<8;j++) for(let i=-5;i<5;i++) {
    const x=i*9+4.5,z=j*5+2.5;
    p.box(x,floor-.12,z,8.97,.12,4.97,[0xffda99,0xffe4b2,0xfad09b,0xffdeab][(i+j*7+64)%4]);
    if(i===-5||i===4) p.drum(x,floor,z,.12,.12,.013,0xc58656,6);
  }
  // Low piers and a distinct deck leave both working belts visible. In the
  // fork the outside lane sits on rainbow bricks; the inside on a giant cog.
  for(const lane of ['reward','thrill'] as const) {
    for(let i=lane==='reward' ? 0 : 50;i<(lane==='reward'?180:80);i++) {
      const a=route.point(i/10,lane),b=route.point((i+1)/10,lane);
      const bridge=i>=54&&i<76;
      const color=bridge ? lane==='reward' ? [red,honey,mint,blue,pink][Math.floor(i/3)%5] : honey : 0xdf935a;
      const theta=Math.atan2(b.z-a.z,b.x-a.x);
      const x=(a.x+b.x)/2,z=(a.z+b.z)/2;
      p.box(x,3.69,z,a.distanceTo(b)+.14,.535,bridge ? lane==='reward' ? 4.68 : 2.67 : 2.48,color,theta);
      if(!bridge && i%4===0) {
        p.box(x,floor,z,1.05,3.7-floor,1.83,0xc27c4a,theta);
        p.box(x,floor,z,1.45,.17,2.19,0x995d45,theta);
      } else if(bridge && lane==='reward' && i%2===1) {
        for(const sign of [-1,1]) {
          const bx=x-sign*1.85*sin(theta),bz=z+sign*1.85*cos(theta);
          p.box(bx,3.39,bz,1.35,1.05,.865,color,theta);
          p.drum(bx,4.43,bz,.294,.29,.23,color);
          if(i%8===1) p.box(bx,floor,bz,.48,3.7-floor,.48,blue,theta);
        }
      }
    }
  }
  for(const t of [0,18]) {
    const a=route.point(t),x=a.x+(t?1:-1)*.85;
    p.box(x,floor,a.z,2.15,4.21-floor,2.45,ink);
    p.box(x+(t?1:-1)*.96,4.21,a.z,.22,.84,2.15,red);
  }
  belt(p,19,4.75,14,2.62,floor);
  belt(p,-1.5,-28.25,24,3.25,floor+.69);
  p.attach(root,'toy-assembly-floor');
  blocks(root);
}

// The wheel turns as one toothed rim. Each little bucket hangs from an
// independent pivot, so the bears stay upright even at the very top.
function ferris(root:Group) {
  const base=new Group();
  base.position.set(-8.5,10,8.25);
  base.rotation.y=.18;
  root.add(base);
  const support=new Paint();
  for(const x of [-3.1,3.1]) {
    support.box(x,floor-10,0,1.68,.92,2.4,red);
    support.box(x,floor-9.08,0,1.21,.26,2.2,honey);
    support.beam([x,floor-9,0],[0,0,0],.71,.8,blue);
    support.beam([x,floor-9,.42],[0,0,.42],.31,.08,ivory);
  }
  support.attach(base,'toy-wheel-stand');
  const rotor=new Group();
  rotor.name='toy-ferris';
  base.add(rotor);
  rotor.position.z=.61;
  cog(rotor,4.68,16,red,honey);
  const cabins=Array.from({length:8},(_,i)=>{
    const p=new Paint(),a=i*PI/4;
    const color=[blue,mint,pink,honey][i%4];
    for(const sign of [-1,1]) p.beam([0,0,0],[.54*sign,-.72,0],.084,.085,ivory);
    oval(p,0,-.96,0,.78,.43,.58,color);
    p.box(0,-.89,0,1.44,.17,1,ivory);
    oval(p,0,-.53,.25,.415,.38,.33,0xc3733b);
    for(const sign of [-1,1]) {
      oval(p,sign*.31,-.27,.23,.163,.175,.156,0xb86b38,6,4);
      oval(p,sign*.16,-.51,.55,.063,.084,.048,ink,6,4);
    }
    oval(p,0,-.67,.54,.17,.132,.085,ivory,6,4);
    oval(p,0,-.622,.63,.06,.05,.033,ink,6,4);
    p.drum(0,-.147,0,.755,.5,.23,color);
    const car=p.attach(rotor,'toy-gondola');
    car.position.set(4.02*cos(a),4.02*sin(a),1.1);
    return car;
  });
  return (t:number)=>{
    rotor.rotation.z=-.24*t;
    for(const car of cabins) car.rotation.z=-rotor.rotation.z;
  };
}

// The glassy ball rolls down the exact chute the child sees. Its distance
// tracks the rendered locomotive, including a faster ride or a backward hop.
function race(root:Group) {
  const p=new Paint(), marble=new Paint();
  const chute=(u:number):Point=>[-22+29.3*u,4.56+3.48*(1-u)**2,13.39+1.04*sin(PI*1.81*u)];
  const distance=[0], count=64;
  for(let i=0;i<count;i++) {
    const a=chute(i/count), b=chute((i+1)/count);
    distance.push(distance[i]+Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]));
    p.beam(a,b,2.36,.26,i%8<4?0x7be6e0:0x6bdedc);
    for(const sign of [-1,1]) {
      const rim=([x,y,z]:Point):Point=>[x,y+.26,z+1.137*sign];
      p.beam(rim(a),rim(b),.2,.53,blue);
    }
    if(i%8===0) {
      const [x,y,z]=a;
      p.drum(x,floor,z,.632,.61,y-floor-.08,i%16?red:honey);
      p.drum(x,floor,z,.89,.77,.34,ink);
    }
  }
  const [x,y,z]=chute(1);
  p.box(x+.9,y-.15,z,.36,1.16,2.83,red);
  for(let j=0;j<6;j++) for(let k=0;k<2;k++) {
    p.box(x+.9,y+.56+k*.45,z+(j-2.5)*.45,.39,.45,.45,(k+j)%2?ink:ivory);
  }
  p.attach(root,'toy-slide');
  const r=.924;
  const surface=(i:number,j:number):Point=>{
    const a=PI*i/12,b=PI*(j/12-.5);
    return [r*cos(a)*cos(b),r*sin(a)*cos(b),r*sin(b)];
  };
  for(let i=0;i<24;i++) for(let j=0;j<12;j++) {
    const col=j<2||j>=10 ? honey : [red,ivory,red,ivory,red,blue][Math.floor(i/4)];
    marble.face(surface(i,j),surface(i+1,j),surface(i+1,j+1),surface(i,j+1),col,
      .84+.15*cos((j-6)*PI/6));
  }
  const ball=marble.attach(root,'toy-race-ball');
  return (trainX:number)=>{
    const u=Math.max(0,Math.min(1,(trainX+22)/29.3));
    const [x,y,z]=chute(u),a=Math.min(count-1,Math.floor(count*u));
    ball.position.set(x,y+r+.127,z);
    ball.rotation.z=-(distance[a]+(distance[a+1]-distance[a])*(count*u-a))/r;
  };
}

export const toy:RailScene={
  route, background:'#b9ebf6',title:'おもちゃこうじょう',startLabel:'つみきえき',endLabel:'リボンえき',
  scenery(root,roof){
    workshop(root);
    const turn=ferris(root),roll=race(root);
    const wheel=cog(root,4.12,18,blue,honey);
    wheel.name='toy-gear-bridge';
    wheel.position.set(9.96,3.22,4.7);
    wheel.rotation.x=-PI/2;
    const small=cog(root,2.21,10,mint,red);
    small.position.set(4.01,3.22,4.7);
    small.rotation.x=-PI/2;
    // The face of the driveshaft also stands beside the inside lane, so
    // even a close-up looking along the track can see the turning teeth.
    const drive=cog(root,2.56,12,red,honey);
    drive.position.set(4.94,6.39,1.97);
    drive.rotation.y=.28;
    const stand=new Paint();
    stand.box(4.78,floor,1.4,.84,3.75,.6,ink);
    stand.box(4.78,floor,1.4,1.55,.34,1.41,blue);
    stand.attach(root,'toy-drive-frame');
    const gate=gift(roof??root),at=route.point(14.58),axis=route.tangent(14.58);
    gate.position.set(at.x,floor,at.z);
    gate.rotation.y=Math.atan2(axis.x,axis.z);
    roll(-22);
    return (time,motion)=>{
      const t=motion?.reduced ? 0 : time;
      turn(t);
      wheel.rotation.z=t*.38;
      drive.rotation.z=-t*.57;
      small.rotation.z=-t*.684+PI/10;
      roll(motion?.reduced ? -13 : motion && motion.along>=12 ? 8 : motion?.position.x??-22);
    };
  },
  landmarks(knot) {
    if(knot<2.85) return [new Vector3(-8.5,14.62,8.25)];
    if(knot>=4.1&&knot<7.2) return [new Vector3(8.4,4.12,5),new Vector3(22.8,4.5,4.7)];
    if(knot>=12.65&&knot<14.5) return [new Vector3(-19.3,11.55,-19.6)];
    return [];
  },
};
