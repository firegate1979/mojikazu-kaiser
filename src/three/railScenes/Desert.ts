import { Group, MathUtils, Vector3 } from 'three';
import { Paint, type Point } from '../RailArt';
import { makeRailRoute } from '../RailRoute';
import type { RailScene } from '../RailScene';

const {PI,sin,cos}=Math;
const sun=0xffcc42, cream=0xffedab, rock=0xcd7851, clay=0xe9a65c, gold=0xfbbb59;
const blue=0x14456b, jade=0x0fa49c, ember=0xc44538;
const route=makeRailRoute({
  main:[
    [-22,.45,19],[-14,.45,19],[-7,.45,16.4],[1,.45,17.6],[10,.45,20],
    [16,.45,16.5],[16,.45,10],[16,.45,3],[16,.45,-4.5],
    [9.8,.45,-7.6],[2.4,.45,-6.9],[-4.6,.45,-3.4],[-12.5,.45,-3.2],
    [-20.7,.45,-7.4],[-22,.45,-15.8],[-15,.45,-21.5],[-7,.45,-21.5],
    [1,.45,-21.5],[9,.45,-21.5],
  ],
  reward:[[21,.45,10],[21,.45,3]],thrill:[[10.9,.45,10],[10.9,.45,3]],
  ballast:0x72586a,steel:0xffe6bd,sleeper:0x693929,
});

// A crescent ridge, windward half with combed ribs and a much steeper
// lee face. All ripples are part of the surface, not coplanar decals.
function dune(p:Paint,x:number,z:number,w:number,d:number,h:number) {
  const crest=(i:number,t:number):Point=>{
    const u=i/8-1, f=1-u*u;
    const y=h*f*(1+u*sin(z)*.35)*(t<0?1+t:1-t*t);
    const skew=sin(x*7.1)*.3;
    return [x+w*u,y-.04,z+d*(.37*f+u*skew+t*(.23+.77*f)*(t<0?.52:1.12))];
  };
  for(let i=0;i<16;i++) {
    p.band(crest(i,-1),crest(i+1,-1),crest(i+1,0),crest(i,0),0xf8ad58,0xd47e42);
    for(let j=0;j<8;j++) {
      const a=j/8,b=a+.032,c=(j+1)/8;
      p.band(crest(i,a),crest(i+1,a),crest(i+1,b),crest(i,b),j?0xffc56c:cream,0xffdd83);
      p.band(crest(i,b),crest(i+1,b),crest(i+1,c),crest(i,c),0xffdd83,0xffc56c);
    }
  }
}

function pyramid(p:Paint,x:number,z:number,w:number,h:number) {
  // Four separately shaded faces and offset masonry joints give each
  // monument a legible silhouette even in the overhead portrait view.
  const at=(side:number,u:number,v:number):Point=>{
    const a=side*PI/2,r=w*(1-v);
    return [x+r*(cos(a)*u-sin(a)),v*h,z+r*(sin(a)*u+cos(a))];
  };
  for(let k=0;k<4;k++){
    for(let j=0;j<12;j++){
      const n=12-j, lo=j/12, hi=(j+1)/12;
      for(let i=0;i<n;i++) {
        const a=2*i/n-1,b=2*(i+1)/n-1;
        const color=j===11 ? cream:j===10 ? sun:j===9 ? blue:j===8 ? jade :
          [0xffd881,0xf9be67,0xffcf78,0xfbb858][(i+j*3)%4];
        p.face(at(k,a,lo),at(k,b,lo),at(k,b,hi-.006),at(k,a,hi-.006),color,[.95,1.1,.7,.53][k]);
      }
      p.face(at(k,-1,hi-.006),at(k,1,hi-.006),at(k,1,hi),at(k,-1,hi),j>7 ? sun:rock,.83);
    }
  }
  // Cerulean portal and stairs, on the face nearest both camera bearings.
  const s=w/7;
  for(const a of [-1,1]) {
    p.box(x+1.28*a*s,0,z+w-s, .68*s,3.1*s,1.45*s,rock);
    p.box(x+1.28*a*s,0,z+w-.65*s,.61*s,3.1*s,1.45*s,gold);
    for(const y of [.58,2.33]) p.box(x+1.28*a*s,s*y,z+w-.64*s,.64*s,.24*s,1.46*s,jade);
  }
  p.box(x,0,z+w-.4*s,1.97*s,2.8*s,.96*s,blue);
  p.box(x,2.77*s,z+w-1.14*s,3.79*s,.53*s,2.6*s,blue);
  p.box(x,3.3*s,z+w-1.14*s,3.91*s,.17*s,2.64*s,sun);
  for(let i=0;i<4;i++) p.box(x,0,z+w+s*(1.4-i*.4),2.34*s,s*(i+1)*.23,.42*s,clay);
}

function obelisk(p:Paint,x:number,z:number,h:number) {
  const r=.26+.092*h;
  p.face([x,.013,z-r],[x,.013,z+r],[x+h*.85,.013,z+r*.36],[x+h*.85,.013,z-r*.81],0xce764d);
  p.box(x,0,z,r*2.6,.33,r*2.6,rock);
  p.box(x,.33,z,2*r,h,2*r,0xffdc95);
  for(const [y,c] of [[.32,blue],[.52,jade],[h-.12,ember],[h+.06,blue]]) {
    p.box(x,y,z,2.09*r,.18,2.09*r,c);
  }
  p.drum(x,h+.33,z,r*1.42,0,r*1.26,sun,4);
  for(const sign of [-1,1]){
    p.box(x+sign*r,.93,z,.036,h-1.26,r*.58,blue);
    p.box(x,.93,z+sign*r,r*.58,h-1.26,.036,blue);
  }
}

function valley(root:Group) {
  const p=new Paint();
  p.band([-80,0,-80],[80,0,-80],[80,0,80],[-80,0,80],0xffcf81,0xf4aa58);
  for(let i=0;i<300;i++) {
    const x=30*cos(i*4.7), z=28*sin(i*7.9), w=.09+.17*(i%4);
    p.tri([x-w,.009,z],[x+w,.009,z-.11],[x,.009,z+.12],i%3?0xffdb93:0xe89650);
  }
  for(const [x,z,w,d,h] of [
    [-27,5,8,5,4],[-22,23,7,3,1.39],[-10,23,6,4,2.1],[-3,21,5,4,1.36],
    [8,24,8,3,2],[24,19,7,4,3],[35,11,5,7,4],[29,-6,7,5,5],
    [-8,10.7,7,2.5,2.1],[.1,8,6,4,1.84],[4,12,4,2,1.48],[-17.1,-13.9,2.6,3,1.76],
    [-29,-14,4,5,4],[-27,-26,7,6,2.75],[-5,-14,9,3,2.33],
    [9,-15,8,3,2.48],[20,-19,6,6,5],[10,-32,6,3,4],
  ]) dune(p,x,z,w,d,h);
  // Long drifts enclose the valley. Their windward slope is sunlit
  // while the steep side changes from ochre to terracotta at its lip.
  for(const z of [27,38,51,-53,-65]) {
    const ridge=(j:number,v:number):Point=>{
      const x=j*2-72;
      const y=4.2+1.67*cos(.31*x+z)+.72*sin(.27*x-z);
      const bend=1.92*sin(.29*x-.3*z)+.56*cos(.5*x);
      return [x,y*(v<0?1+v:1-v*v)-.042,z+bend+v*(v<0?3.9:9.6)];
    };
    for(let j=0;j<72;j++){
      p.band(ridge(j,-1),ridge(j+1,-1),ridge(j+1,0),ridge(j,0),0xf8a04b,0xd57643);
      for(let k=0;k<5;k++)
        p.band(ridge(j,k/5),ridge(j+1,k/5),ridge(j+1,(k+1)/5),ridge(j,(k+1)/5),
          k===0?0xffed9c:0xffcf73,k===4?0xf9ae58:0xffc36a);
    }
  }
  for(const i of [-1,1]) for(let j=0;j<6;j++)
    dune(p,i*(42+3*sin(j*7)),j*12-42,11,10,5+2*sin(j*3));
  // Broken sandstone clusters, with a long warm contact shadow to the east.
  for(const [a,b] of [[-19,22],[-16,13],[-12,12],[-8,-8],[-16,-8],[-1,-11],[5,-2],
    [9,15],[16,9],[16,4],[22,-3],[23.5,12.5],[19,-10],[5,-26],[-4,-26],[-26,-19]]) {
    for(let i=0;i<5;i++){
      const r=.19+.43*cos(i*2.71)**2,x=a+1.29*cos(i*4.4),z=b+.86*sin(i*3.7);
      p.drum(x+r*.41,.015,z,r*1.4,r*1.4,.006,0xd88b51,7,.67);
      p.drum(x,.019,z,r,r*.64,r*(i===0 ? 1.66:.84),i%2?0xe8904c:0xc7734e,5,.81);
    }
  }
  p.attach(root,'desert-wind-ripples');
  const buildings=new Paint();
  pyramid(buildings,-15.8,4.64,4.7,7.4);
  pyramid(buildings,-6,3.96,2.77,4.38);
  pyramid(buildings,0,-31,4.35,7.2);
  // Station with striped canvas awnings.
  for(const [x,z] of [[-21.8,16.6],[1,-24]]) {
    buildings.box(x,0,z,7,.39,2.11,rock);
    for(let j=-2;j<=2;j++) {
      buildings.box(x+j*1.25,.39,z-.22,.16,1.98,.16,blue);
      buildings.box(x+j*1.25,2.37,z,1.26,.23,1.97,j%2 ? cream:ember);
      buildings.box(x+j*1.25,2.14,z+.984,1.25,.24,.13,j%2 ? cream:ember);
    }
  }
  for (const [x,z,h] of [[-25,14,3.5],[-19.5,13,2.2],[17,-10,4.6],[7,-24.7,3.2],[10,-24.7,4.7]])
    obelisk(buildings,x,z,h);
  buildings.attach(root,'desert-pyramids');
}

// Water is close to the reward rail. The crowns lean out over the pool
// but leave the child's view down the track unobstructed from either side.
function oasis(root:Group) {
  const p=new Paint(), x=25.84,z=6.5;
  for (const [i,ink] of [0x8ac45b,0xffec9f,0x94f4dc,0x37d3c9,0x168fb4].entries()) {
    const r=[3.67,3.35,3.17,2.86,2.28][i];
    p.drum(x,.014*i,z,r,r,.014,ink,28,1.33);
  }
  for (const [a,b,h] of [[23.97,2.85,3.43],[26.5,1.9,4.33],[28.91,6,2.64],[24,10.73,2.5]]) {
    const top:Point=[a+.44,h,b];
    for (let i=0;i<7;i++) p.drum(a+.44*i*i/36,i*h/7,b,.29,.217,h/7+.052,i%2 ? rock:0x9c573a);
    for(let i=0;i<9;i++) {
      const t=i*2*PI/9, r=1.64+.33*cos(i*3), u=cos(t),v=sin(t);
      const pt=(f:number,d:number):Point=>[top[0]+u*r*f-d*v,h+sin(f*2.81)*(.61+.19*sin(i))-.65*f*f-.45*Math.abs(d),b+v*r*f+d*u];
      for(let j=0;j<4;j++) for(const e of [-1,1]) {
        const f=j/4,g=f+.25;
        p.face(pt(f,0),pt(g,0),pt(g,.357*e*sin(PI*g)),pt(f,.357*e*sin(PI*f)),i%2?0x4ab64f:0x218864,e===1?.72:1.12);
      }
    }
    for(const dx of [-.18,.21]) p.drum(a+.44+dx,h-.36,b+.21,.18,.21,.36,sun,6);
  }
  for(let i=0;i<36;i++) {
    const a=i*2.4, r=3.25+.31*cos(i*7), u=x+cos(a)*r,v=z+sin(a)*r*1.33;
    p.tri([u-.16,.03,v],[u+.13,.02,v-.22],[u+.24,.69,v+.18],i%2?0x67a638:0x459151);
  }
  p.attach(root,'desert-oasis');
  const light=new Paint();
  for(let i=0;i<14;i++) {
    const a=2*PI*i/14,r=1+.64*sin(4*i),u=cos(a)*r,v=1.47*sin(a)*r;
    light.face([u-.49,.08,v],[u,.08,v-.07],[u+.49,.08,v],[u,.08,v+.07],i%3?cream:0xffffff);
  }
  const glints=light.attach(root,'desert-water-glints');
  glints.position.set(x,0,z);
  return (t:number)=>{glints.position.x=x+.28*sin(t*1.8);};
}

function sundial(root:Group) {
  const p=new Paint(), x=5.1,z=5.6;
  p.drum(x,.01,z,3.59,3.38,.35,rock,24);
  p.drum(x,.36,z,3.38,3.38,.18,blue,24);
  p.drum(x,.54,z,2.85,2.85,.03,cream,24);
  for(let i=0;i<12;i++) {
    const a=i*PI/6;
    p.box(x+cos(a)*2.89,.57,z+sin(a)*2.89,.72,.04,.166,i%3?sun:ember,a);
  }
  p.tri([x,.6,z],[x,.6,z-1.61],[x,3.55,z],jade);
  p.beam([x,.6,z-1.61],[x,3.55,z],.18,.18,sun);
  p.drum(x,.59,z,.23,.12,3,blue);
  p.drum(x,3.59,z,.26,0,.37,sun);
  for(const side of [-1,1]) for(let i=0;i<3;i++)
    obelisk(p,10.85+side*3.5,2.18+i*3.84,i===0?2.24:i===1?2.7:1.91);
  p.attach(root,'desert-sundial-pillars');
  const shadow=new Paint();
  shadow.tri([0,.582,-.21],[0,.582,.21],[2.64,.582,0],0xae6853);
  const hand=shadow.attach(root,'desert-shadow');
  hand.position.set(x,0,z);
  return (t:number)=>{hand.rotation.y=1+.76*sin(t*.58);};
}

// The train passes between a permanent decorated rear wall and a
// removable roof. The stone disc rolls into a pocket BEFORE the engine
// reaches it. Deriving the pose from mileage also covers resume/fast play.
function corridor(root:Group,roof:Group) {
  const p=new Paint(), shell=new Paint();
  const z=-21.5,x=-13.8;
  pyramid(p,-13.45,-34.32,7.74,12.2);
  p.box(x,0,z-3.73,11.41,3.71,1.17,rock);
  for(let i=-2;i<=2;i++) {
    const a=x+2.27*i;
    p.box(a,0,z-3.06,2.11,3.64,.22,gold);
    p.box(a,.71,z-2.91,1.78,2.3,.14,blue);
    p.box(a,.85,z-2.83,1.48,2.02,.07,jade);
    p.tri([a-.54,1.35,z-2.77],[a+.54,1.35,z-2.77],[a,2.52,z-2.77],sun);
    // The first two bays are open so the rolling disc can be seen
    // before the shared board opens a cutaway above the train.
    if(i<0) continue;
    const post=a-(i===2?.72:0);
    shell.box(post,4.05,z,i===2?.86:2.26,.44,6.86,blue);
    shell.box(post,4.49,z,i===2?.81:2.2,.17,6.74,gold);
    for(let j=-2;j<=2;j++)
      shell.box(post,4.66,z+1.16*j,i===2?.68:1.97,.1,1.07,j%2 ? jade:clay);
    if(i%2===0) {
      obelisk(shell,post,z+2.85,3.65);
      obelisk(shell,post,z-2.85,3.65);
      p.box(post,0,z+2.85,1.59,.38,1.61,rock);
    }
  }
  p.box(x,3.71,z-3.25,11.68,.42,2.19,blue);
  p.box(x,4.13,z-3.25,11.76,.16,2.17,sun);
  p.attach(root,'desert-pyramid-corridor');
  shell.attach(roof,'desert-corridor-roof');
  const stone=new Paint(), r=2.24;
  const polar=(i:number,radius:number,depth:number):Point=>[depth,radius*cos(i*PI/16),radius*sin(i*PI/16)];
  for(let i=0;i<32;i++) {
    const at=(radius:number,s:number,d:number):Point=>polar(i+s,radius,d);
    stone.face(at(r,0,-.39),at(r,0,.39),at(r,1,.39),at(r,1,-.39),i%2?clay:gold);
    for(const s of [-1,1]){
      for(const [a,b,color] of [[r,1.97,gold],[1.97,1.81,rock],[1.81,.64,blue],[.64,0,sun]])
        stone.face(at(a,0,.39*s),at(a,1,.39*s),at(b,1,.39*s),at(b,0,.39*s),color);
      if(i%4===0) stone.tri(at(.64,-1.3,.4*s),at(.64,1.3,.4*s),at(i===0?1.76:1.48,0,.4*s),i===0 ? jade:sun);
    }
  }
  const door=stone.attach(root,'desert-rolling-sun-door');
  return (mileage:number,reduced:boolean)=>{
    const opened=reduced?1:MathUtils.smoothstep(mileage,27,32);
    door.position.set(x-3.91,r+.43,z+.86-5.54*opened);
    door.rotation.x=-opened*5.54/r;
  };
}

export const desert:RailScene={
  route, title:'さばくのピラミッド',background:'#ffd985',startLabel:'すなのおかえき',endLabel:'たいようのもんえき',
  scenery(root,roof) {
    valley(root);
    const shimmer=oasis(root),turn=sundial(root),open=corridor(root,roof??root);
    open(0,false);
    return (time,motion)=>{
      const reduced=!!motion?.reduced, t=reduced?0:time;
      turn(t); shimmer(t); open(motion?.along??0,reduced);
    };
  },
  landmarks(knot) {
    if(knot<2.5) return [new Vector3(-15.8,7.4,4.64)];
    if(knot>=4 && knot<=6.5) return [new Vector3(5.1,3.55,5.6),new Vector3(25.84,3,6.5)];
    if(knot>=12.4 && knot<16) return [new Vector3(-13.45,12.2,-34.32)];
    return [];
  },
};
