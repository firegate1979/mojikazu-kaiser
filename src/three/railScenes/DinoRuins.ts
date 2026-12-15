import * as THREE from 'three';
import { Paint, type Point } from '../RailArt';
import type { RailRoute } from '../RailRoute';
import { oval } from './DinoFamily';
import { lawn } from './DinoForest';

const {cos,sin,PI}=Math;
const gold=0xfabc39, amber=0xffdc7a, jade=0x00a887, cream=0xffefb6;
const dark=0x59524d, earth=0xad8659, clay=0xe1b878, moss=0x79b433, vine=0x407a34;

function creeper(p:Paint,x:number,y:number,z:number,h:number,phase:number) {
  const tip=(j:number):Point=>[x+.091*cos(j*1.4),y-h*j/7,z+.18*sin(phase+j*1.17)];
  for(let i=0;i<7;i++) {
    const from=tip(i),to=tip(i+1);
    p.beam(from,to,.058,.052,vine);
    const [a,b,c]=from, v=i%2?1:-1;
    p.tri(from,[a+.175*v,b-.095,c+.14*v],[a+.09*v,b-.31,c+.293*v],i%3?moss:vine);
  }
}

// Faceted gold seal with a three-toe glyph. Mirrored on both portals of
// the sandstone gate so the child sees the same emblem after turning.
function seal(p:Paint,x:number,y:number,z:number,sign:number) {
  const at=(i:number,r:number,depth:number):Point=>
    [x+depth*sign,y+r*cos(i*PI/8),z+r*sin(i*PI/8)];
  for(let i=0;i<16;i++) {
    p.face(at(i,1.05,0),at(i+1,1.05,0),at(i+1,.938,.16),at(i,.938,.16),i%2?amber:gold);
    p.tri(at(i,.94,.16),at(i+1,.94,.16),[x+sign*.16,y,z],0x12595b);
    if(i%2===0) p.tri(at(i,1.05,0),at(i+1,1.05,0),at(i,1.31,0),gold);
  }
  oval(p,x+sign*.183,y-.198,z,.058,.39,.397,amber);
  for(let i=-1;i<=1;i++) oval(p,x+sign*.183,y+.424-.17*i*i,z+.439*i,.061,.217,.158,cream);
}

function gate(p:Paint) {
  for(const side of [-1,1]) {
    const z=side*2.84;
    p.box(0,0,z,2.17,.397,2.05,dark);
    p.box(0,.39,z,2.05,.23,1.89,clay);
    for(let j=0;j<5;j++) {
      p.box(0,.617+j*.59,z,1.596,.594,1.551,dark);
      p.box(0,.643+j*.59,z,1.698,.54,1.668,j%2?earth:0xbd986d,.031*cos(j*2));
    }
    p.box(0,3.53,z,2.15,.29,2.05,clay);
    p.box(0,3.809,z,2.36,.23,2.28,earth);
    p.box(0,4.032,z,2.38,.079,2.31,gold);
    for(const face of [-1,1]) {
      const x=face*.913;
      p.box(x,1.33,z,.17,1.548,.911,dark);
      p.box(x+face*.09,1.46,z,.08,1.257,.76,jade);
      for(const s of [-1,1]) {
        p.beam([x+face*.137,1.51,z],[x+face*.138,2.093,z+s*.305],.073,.067,gold);
        p.beam([x+face*.139,2.093,z+s*.305],[x+face*.138,2.676,z],.073,.067,gold);
        p.box(x+face*.032,1.14,z+s*.541,.113,1.913,.089,clay);
      }
      creeper(p,x+face*.239,4.07,z+.61*side,1.78,side);
    }
    for(const s of [-1,1]) {
      const x=s*1.28;
      p.drum(x,.012,z,.481,.426,.28,earth,8);
      p.drum(x,.288,z,.349,.227,.82,grout,8);
      p.drum(x,1.09,z,.301,.371,.166,gold,8);
      oval(p,x,1.517,z,.296,.38,.29,0x84ffdf);
    }
  }
  // Corbelled, open passage. All cross-members are above the train.
  p.box(0,4.1,0,2.19,.89,8.85,earth);
  p.box(0,4.124,0,2.28,.144,8.81,clay);
  p.box(0,4.974,0,2.23,.15,8.96,dark);
  p.box(0,5.124,0,2.32,.161,9.09,gold);
  for(let j=0;j<7;j++) {
    const z=(j-3)*1.206;
    const h=.17+.26*(1-Math.abs(j-3)/3);
    p.box(0,5.28,z,2.25,h,1.18,j%2?clay:earth);
    p.box(0,5.268+h,z,2.28,.128,1.218,moss);
    for(const face of [-1,1]) {
      p.box(face*1.12,4.33,z,.12,.544,1.1,clay);
      p.box(face*1.185,4.434,z,.045,.331,.77,dark);
      p.box(face*1.224,4.487,z,.06,.227,.422,jade);
      if(j!==3 && j!==4) creeper(p,face*1.21,5.3+h,z+.32*sin(j),.75+.85*sin(j*4.7)**2,j);
    }
  }
  for(const face of [-1,1]) seal(p,face*1.32,5.151,0,face);
  oval(p,0,6.121,0,.842,1.151,.855,cream,12,7);
  for(let j=0;j<9;j++) {
    const a=j*PI*2/9,y=.6*sin(j*1.85),r=.84*Math.sqrt(1-(y/1.149)**2);
    oval(p,r*cos(a),6.121+y,r*sin(a),.131,.162,.135,j%2?jade:gold,6,4);
  }
}

const grout=0x79634e;
export function ruins(root:THREE.Group,roof:THREE.Group,route:RailRoute) {
  const lintel=new Paint();
  gate(lintel);
  const gateway=lintel.attach(roof,'dino-vine-gate');
  const anchor=route.point(14.2),axis=route.tangent(14.2);
  gateway.position.set(anchor.x,lawn,anchor.z);
  gateway.rotation.y=-Math.atan2(axis.z,axis.x);

  const p=new Paint();
  // Fallen columns continue around the bend when the roof is lifted at
  // a question. Stone stairways lead to a tiny egg shrine at the terminal.
  for(const [i,[x,z,h]] of [
    [-21.98,-12.68,1.96],[-21.97,-19.77,3.26],[-20.61,-21.45,1.61],[-15.18,-16.87,1.31],
    [-13.34,-18.01,.83],[-13.14,-12.05,2.91],[-11.91,-12.89,2.03],[-11.26,-14.76,1.11],
    [-10.45,-26.27,2.17],[-8.91,-26.67,3.13],[-6.12,-26.41,1.87],[4.43,-25.98,2.81],
    [-9.8,.12,1.36],[6.57,-14.25,2.68],[8.19,-14.46,1.39],
  ].entries()) {
    p.drum(x,lawn+.01,z,1.19,1.21,.022,0x78ac37,8);
    p.box(x,lawn,z,1.45,.313,1.48,earth,i*.14);
    p.drum(x,lawn+.291,z,.63,.56,h,clay,8);
    for(let j=.28;j<h;j+=.63) p.drum(x,lawn+.262+j,z,.644,.644,.067,grout,8);
    p.box(x,lawn+.267+h,z,1.391,.237,1.4,earth,i*.12);
    p.box(x,lawn+.5+h,z,1.429,.156,1.432,moss,i*.12);
    if(h>1.8) creeper(p,x+.065,lawn+.641+h,z+.66,h*.76,i);
  }
  for(let j=0;j<4;j++) {
    const y=lawn+j*.449;
    p.box(-.94,y,-28.39,8.01-j*1.09,.431,5.16-j*.755,earth);
    p.box(-.94,y+.382,-28.39,8.06-j*1.09,.096,5.19-j*.755,clay);
  }
  p.drum(-.94,5.96,-28.39,1.34,1.61,.41,grout);
  p.drum(-.94,6.352,-28.39,1.62,1.37,.252,gold);
  oval(p,-.94,7.647,-28.39,1.062,1.597,1.08,0x5df0d3,12,8);
  for(let i=0;i<8;i++) {
    const a=i*PI*.25;
    oval(p,-.94+1.074*cos(a),7.647+.29*cos(3*a),-28.39+1.074*sin(a),.17,.228,.17,cream);
  }
  // Small arrival platform with glazed golden roof; the six buffer markers
  // and the station nameboard are still provided by boardRail.
  p.box(-3.15,lawn,-24.96,11.66,.367,1.61,0xc5925c);
  p.box(-3.15,4.566,-24.16,11.66,.057,.111,amber);
  for(let i=0;i<5;i++) p.box(-6.88+1.83*i,4.56,-25.19,.167,1.876,.175,grout);
  p.box(-3.19,6.384,-25.19,8.27,.218,1.464,jade);
  p.box(-3.19,6.581,-25.19,8.16,.144,1.185,gold);
  p.attach(root,'dino-ruined-temple');
}
