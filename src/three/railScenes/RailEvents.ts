import { Group, Matrix4 } from 'three';
import { BOARD_EVENTS, boardEventAt, type BoardEvent } from '../../game/sugoroku-events';
import { BOARD_V3_GOAL } from '../../game/sugoroku-v3';
import { Paint, type Point } from '../RailArt';
import { railPlane } from '../RailOceanCamera';
import type { TrackPlates } from './RailPlates';

const {sin,cos,PI}=Math;
const ink=0x102346, ice=0xe5fffa, mango=0xffcc37, blue=0x31ccff, mint=0x63efc2, red=0xff6470;
const enamel={turbo:blue, lucky:mango, banana:mango, bubble:mint, whirlwind:0xd7aeff, gate:red};

// Reserve a second shoulder for the toys. Like the number boards they never
// move relative to a station, even while a die, train or shorter leg appears.
// All collisions are solved in track units, not runtime pixels.
export function toyAnchors(plates:TrackPlates,wide:boolean) {
  const {right,down}=railPlane(wide);
  const front=down.clone().cross(right);
  const occupied=plates.slice(1,BOARD_V3_GOAL+1).map(p=>[p.x+p.dx,p.y+p.dy]);
  // Keep clear of both bogies, not just each integer stop, at the junction.
  const road=plates.flatMap(p=>p.quarters);
  return BOARD_EVENTS.map(({pos})=>{
    const p=plates[pos];
    const opposite=Math.atan2(-p.dy,-p.dx);
    let dx=0,dy=0,best=Infinity;
    for(let i=0;i<=19;i++) for(let k=-12;k<=12;k++) {
      const length=2.22+i*.21, angle=opposite+k*PI/12;
      const a=cos(angle)*length,b=sin(angle)*length;
      const x=p.x+a,y=p.y+b;
      let cost=length+.15*Math.abs(k)+.15*b;
      if(cost>=best) continue;
      for(const [u,v] of occupied) cost+=100*Math.max(0,2.79**2-(u-x)**2-(v-y)**2);
      for(const stop of road) {
        const gap=Math.max(0,y-stop.y,stop.y-.92-y);
        cost+=7*Math.max(0,2.12**2-(x-stop.x)**2-gap*gap);
      }
      if(cost<best) { best=cost; dx=a;dy=b; }
    }
    occupied.push([p.x+dx,p.y+dy]);
    const aim=plates[pos+1];
    const tangent=Math.atan2(p.y-aim.y,aim.x-p.x);
    // The actual base sits in the sleepers. Its raised, camera-facing enamel
    // charm sits on the same projection ray, clear of the temple and falls.
    const center=p.anchor.clone().addScaledVector(right,dx).addScaledVector(down,dy).addScaledVector(front,11);
    return {dx,dy,center,tangent};
  });
}

function disc(p:Paint,x:number,y:number,z:number,r:number,color:number,depth=.08,segments=24) {
  const point=(i:number,d:number):Point=>[x+cos(i*2*PI/segments)*r,y+sin(i*2*PI/segments)*r,d];
  for(let i=0;i<segments;i++) {
    const a=point(i,z),b=point(i+1,z);
    p.tri([x,y,z],a,b,color);
    p.face(a,b,point(i+1,z-depth),point(i,z-depth),color,.58);
  }
}
function star(p:Paint,x:number,y:number,z:number,r:number) {
  const corner=(i:number):Point=>{
    const a=i*PI/5, d=i%2 ? .49*r : r;
    return [x+sin(a)*d,y+cos(a)*d,z];
  };
  for(let i=0;i<10;i++) p.tri([x,y,z+.24*r],corner(i),corner(i+1),mango,i%2 ? .74 : 1.12);
}
function die(p:Paint,x:number,y:number,s:number) {
  p.box(x,y-s*.5,.28,s,s,.18,ice);
  for(const i of [-1,0,1]) disc(p,x+i*s*.28,y+i*s*.28,.39,s*.101,ink,.03,9);
}

function charm(parent:Group,spec:BoardEvent) {
  const holder=new Group(), pivot=new Group(), art=new Paint(), base=new Paint();
  parent.add(holder); holder.add(pivot);
  holder.name='rail-event-'+spec.pos;
  const rim=enamel[spec.kind];
  disc(base,0,0,-.10,1.17,ink,.24);
  disc(base,0,0,-.06,1.105,rim);
  disc(base,0,0,-.02,.98,ink);
  const socket=base.attach(holder,'enamel-rim');
  const pieces:ReturnType<Paint['attach']>[]=[];
  switch(spec.kind) {
    case 'turbo':
      for(let i=0;i<spec.delta;i++){
        const chevron=new Paint();
        const x=(i-(spec.delta-1)*.5)*.51;
        const col=i===spec.delta-1 ? ice : i ? mint : blue;
        for(const side of [-1,1]) chevron.beam([x-.18,.46*side,.12],[x+.15,0,.12],.19,.22,col);
        pieces.push(chevron.attach(pivot,'turbo-chevron'));
      }
      break;
    case 'lucky':
      for(const [k,col] of [red,mango,mint].entries()){
        const radius=.85-k*.18;
        const point=(i:number):Point=>[radius*cos(i*PI/16),radius*sin(i*PI/16),.17];
        for(let i=0;i<16;i++) art.beam(point(i),point(i+1),.16,.19,col);
      }
      star(art,-.39,-.26,.26,.45);
      die(art,.38,-.25,.62);
      break;
    case 'banana':
      art.drum(0,.09,0,.22,.12,.64,mango);
      art.drum(0,.73,0,.12,.105,.12,0xb8763d);
      for(const side of [-1,0,1]){
        let prev:Point=[0,.21,.03];
        for(let i=1;i<=8;i++){
          const u=i/8;
          const next:Point=side ? [side*u*.83,-.19-.16*sin(PI*u)+.4*(1-u)**4,.09] :
            [-.31*u,.21-.97*u,.11+.33*u];
          art.beam(prev,next,.26,.39-u*.17,mango);
          prev=next;
        }
      }
      art.beam([-.04,.09,.29],[-.25,-.58,.56],.09,.07,ice);
      break;
    case 'bubble':
      disc(art,0,0,.05,.81,ice);
      disc(art,0,0,.10,.74,blue);
      die(art,0,-.04,.81);
      disc(art,.61,.56,.27,.21,mint,.09,12);
      disc(art,-.37,.43,.29,.12,ice,.06,10);
      break;
    case 'whirlwind': {
      const point=(i:number):Point=>{
        const u=i/45,a=6*PI*u;
        return [cos(a)*(.11+.68*u),1.38*u-.7,sin(a)*.21+.31];
      };
      for(let i=0;i<45;i++) art.beam(point(i),point(i+1),.17,.19,i<16?blue:i<31?mint:ice);
      break;
    }
    case 'gate': {
      const cap=new Paint(), arm=new Paint();
      art.box(-.29,-.76,0,.40,.74,.24,mango);
      disc(art,-.29,.08,.27,.43,ice,.26);
      for(const eye of [-.46,-.14]) for(const side of [-1,1])
        art.beam([eye+side*.085,.04,.33],[eye,.14,.33],.07,.085,ink);
      cap.drum(0,.03,.15,.38,.43,.26,blue);
      cap.box(0,-.01,.32,.91,.10,.19,mango);
      arm.box(.51,-.11,.1,1.06,.22,.21,ice);
      for(const x of [.38,.76]) arm.box(x,-.115,.11,.18,.23,.22,red);
      pieces.push(cap.attach(pivot,'conductor-cap'),arm.attach(pivot,'crossing-arm'));
    }
  }
  const model=spec.kind==='turbo' ? undefined : art.attach(pivot,spec.kind);
  if(model) pieces.push(model);
  // Illuminated tie ends and a mast with its foot bolted to this very knot.
  const tie=new Paint();
  for(const side of [-1,1]) {
    tie.box(.86*side,-.094,0,.43,.13,.50,ink);
    tie.box(.86*side,.036,0,.35,.028,.37,rim);
  }
  const pad=tie.attach(parent,'event-tie-'+spec.pos);
  const pin=new Paint();pin.box(0,-.04,.5,.093,.08,1,rim);
  const mast=pin.attach(parent,'event-mast-'+spec.pos);
  function place(p:TrackPlates,wide:boolean,anchor:ReturnType<typeof toyAnchors>[number]){
    const foot=p[spec.pos].anchor;
    const {right,down}=railPlane(wide);
    const front=down.clone().cross(right);
    holder.position.copy(anchor.center);
    holder.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right,down.negate(),front));
    pad.position.copy(foot);
    pad.lookAt(p[spec.pos+1].anchor);
    mast.position.copy(foot);
    mast.lookAt(anchor.center);
    mast.scale.z=foot.distanceTo(anchor.center)-.36;
    if(spec.kind==='turbo') pivot.rotation.z=anchor.tangent;
  }
  function show(used:number,active:number|undefined,f:number,reduced:boolean) {
    const lit=active===spec.pos;
    const dim=!lit && !!(used&spec.bit);
    const pop=lit && !reduced ? sin(PI*f) : 0;
    socket.material.color.setScalar(dim ? .16 : lit ? 1.72 : 1);
    pad.material.color.setScalar(dim ? .12 : 1);
    mast.material.color.setScalar(dim ? .16 : 1);
    pivot.scale.setScalar(dim ? .79 : 1+.095*pop);
    for(const [i,part] of pieces.entries())
      part.material.color.setScalar(dim ? .25 : lit && !reduced && spec.kind==='turbo' && i===Math.floor(f*pieces.length) ? 2.75 : 1);
    if(spec.kind==='gate') {
      const [cap,arm]=pieces;
      const opened=dim || (lit && reduced) ? 1 : lit ? f : 0;
      pivot.rotation.z=-.29*pop;
      cap.position.set(-.29-.18*opened,.46+.34*pop-.95*opened,.42);
      cap.rotation.z=.62*opened;
      arm.position.set(.03,-.37,.22);
      arm.rotation.z=.12+1.02*opened;
    }
    if(spec.kind==='banana') pivot.rotation.z=.44*pop;
    if(spec.kind==='whirlwind') pivot.rotation.y=lit&&!reduced ? PI*2*f : 0;
    if(spec.kind==='bubble') pivot.position.y=.09*pop;
  }
  return {place,show};
}

export function buildRailEvents(world:Group,carrier:Group) {
  const root=new Group();
  root.name='event-squares';
  world.add(root);
  const toys=BOARD_EVENTS.map(spec=>charm(root,spec));
  const roof=new Paint();
  star(roof,0,0,0,.69);
  const lamp=roof.attach(carrier,'ride-star');
  lamp.position.set(0,1.96,-.64);
  lamp.rotation.x=-PI/2;
  const exhaust=Array.from({length:3},(_,i)=>{
    const ring=new Paint();
    const point=(j:number):Point=>[cos(j*PI/9),sin(j*PI/9),0];
    for(let j=0;j<18;j++) ring.beam(point(j),point(j+1),.115,.115,i%2 ? blue : ice);
    return ring.attach(carrier,'turbo-steam');
  });
  let layout:TrackPlates|undefined;
  return (plates:TrackPlates,wide:boolean,bits:number|undefined,active:number|undefined,star:boolean,train:boolean,f:number,reduced:boolean,anchors:ReturnType<typeof toyAnchors>)=>{
    root.visible=bits!==undefined && train;
    lamp.visible=root.visible && star;
    const cue=active===undefined ? undefined : boardEventAt(active);
    const count=cue?.kind==='turbo' ? cue.delta : 0;
    exhaust.forEach((ring,i)=>{
      ring.visible=root.visible && !reduced && i<count;
      if(!ring.visible) return;
      ring.position.set(0,.88,1.70+i*.78+f*.72);
      ring.scale.set(.57+.21*i+.15*f,.84+.34*i+.24*f,1);
    });
    if(!root.visible || bits===undefined) return;
    if(layout!==plates) {
      layout=plates;
      toys.forEach((toy,i)=>toy.place(plates,wide,anchors[i]));
    }
    toys.forEach(toy=>toy.show(bits,active,f,reduced));
  };
}
