import * as THREE from 'three';
import { PI, TAU, inst, merged, part } from './core.js';
import { add, ambient, std } from './shared.js';

const sand='#ecac63', cream='#ffe69c', gold='#ffb92d', blue='#19499e', turquoise='#12c5cd', brick='#b46142';

// A stepped sandstone pyramid, with shallower stairs cut into its front
// and a matching avenue of gold-tipped obelisks. The nearest stair is
// behind z=-24, clear of the entire camera and dash corridor.
function monument(root) {
  const stone=[],wings=[];
  const block=(x,y,z,w,h,d,c)=>stone.push(part(new THREE.BoxGeometry(w,h,d),c,[x,y,z]));
  for(let i=0;i<12;i++){
    const w=42-3*i,y=1.6*i;
    block(0,y+.72,-51,w,1.44,w,i%2? sand:'#e4984c');
    block(0,y+1.52,-51,w+.16,.16,w+.16,i%3? cream:blue);
    for(let j=0;j<3;j++){
      const z=-27.35-i*1.5-j*.5;
      block(0,y+.27+.53*j,z,8,.55,4.69,j%2?cream:'#f6ca8a');
      for(const s of [-1,1]) block(4.49*s,y+.62+.53*j,z,.93,1.19,1.01,i%3?brick:turquoise);
    }
  }
  block(0,20,-48,9.8,1.61,10,brick);
  block(0,23,-47.5,7.72,5.48,6.4,blue);
  for(const s of [-1,1]){
    block(3.48*s,23,-44.25,1.45,6.4,1.36,cream);
    for(const y of [21,24.75]) block(3.48*s,y,-44.25,1.5,.54,1.4,turquoise);
    for(let i=0;i<7;i++) {
      const x=s*(2.55+i*1.21);
      wings.push(part(new THREE.BoxGeometry(1.12,2.84-i*.29,.51),
        i%2?turquoise:gold,[x,i*.38,0],[0,0,-.48*s]));
    }
  }
  block(0,26,-47.5,9.34,1.03,7.96,gold);
  for(const [i,c] of [blue,gold,brick].entries()) {
    const r=3.29-i*.79;
    wings.push(part(new THREE.CylinderGeometry(r,r,.48,24),c,[0,0,.53*i],[PI/2,0,0]));
  }
  const paint=()=>std({color:'#fff9ed',vertexColors:true,roughness:.86});
  const temple=add(root,merged(stone),paint(),[0,0,-3],[0,0,0],[1,.76,1]);
  temple.name='desert-sun-stairs';
  const crest=add(root,merged(wings),paint(),[0,19.8,-46]);
  crest.name='desert-winged-sun';
  const obelisk=merged([
    part(new THREE.BoxGeometry(4,1,4),brick,[0,.5,0]),
    part(new THREE.CylinderGeometry(1.36,2.29,12,4),cream,[0,7,0],[0,PI/4,0]),
    part(new THREE.BoxGeometry(2.08,.51,2.08),blue,[0,12.64,0]),
    part(new THREE.ConeGeometry(1.45,2.2,4),gold,[0,14.02,0],[0,PI/4,0]),
    part(new THREE.BoxGeometry(3.21,.94,3.21),turquoise,[0,2,0]),
    part(new THREE.BoxGeometry(3.12,.16,3.12),gold,[0,2.6,0]),
    ...[0,PI/2,PI,3*PI/2].map(a=>part(new THREE.BoxGeometry(.78,7.7,.11).rotateX(-.055),blue,
      [1.31*Math.sin(a),6.97,1.31*Math.cos(a)],[0,a,0])),
    ...[3.1,10.1].map(y=>part(new THREE.BoxGeometry(3.17,.32,3.17),turquoise,[0,y,0])),
  ]);
  const row=[];
  for(const sign of [-1,1]) for(let i=0;i<6;i++)
    row.push({p:[sign*(20+i),0,-31+9*i],s:1.12-.087*i});
  inst(obelisk,paint(),row,root).name='desert-procession';
  return crest;
}

export function desert(context) {
  const {root,scene,compact,rnd,reduced,U,puffs,shards,fx}=context;
  const ground=add(root,new THREE.PlaneGeometry(650,650),std({color:sand,roughness:1}),[0,-.09,0],[-PI/2,0,0]);
  ground.receiveShadow=true;
  // Physical concentric inlays rather than an alpha decal; actors keep
  // the same y=0 floor even as their camera turns for the movie.
  const court=[];
  const band=(a,b,c)=>court.push(part(new THREE.RingGeometry(a,b,64),c,[0,0,-4],[-PI/2,0,0]));
  band(0,2.35,'#efb669');
  band(2.35,2.58,cream);
  band(2.58,2.86,'#b47548');
  band(2.86,9.86,'#ffd698');
  band(9.86,10,cream);
  band(10,12,'#f3bd7a');
  band(12,12.62,turquoise);
  band(12.62,13,gold);
  band(13,15.28,brick);
  band(15.28,16,blue);
  // The same engraved sun as on the rolling door. Quiet ochre values
  // leave the brightest highlights for the pilot and the opponent.
  for(let i=0;i<16;i++){
    const a=i*TAU/16;
    const at=(b,r)=>[r*Math.cos(b),.003,r*Math.sin(b)-4];
    const g=new THREE.BufferGeometry().setFromPoints(
      [at(a-.147,3.07),at(a,i%2?6.38:9.51),at(a+.147,3.07)].map(p=>new THREE.Vector3().fromArray(p)));
    // Rebuild with a fixed winding for the overhead camera.
    g.setIndex([0,2,1]);
    court.push(part(g,i%2?'#f1bc73':'#f7c577'));
  }
  for(let i=0;i<32;i++){
    const a=i*TAU/32;
    court.push(part(new THREE.BoxGeometry(1.21,.04,1.21),i%4?cream:gold,
      [14.15*Math.cos(a),.01,14.15*Math.sin(a)-4],[0,PI/4-a,0]));
  }
  const platform=add(root,merged(court),std({color:'#fff7de',vertexColors:true,roughness:.95}));
  platform.name='desert-solar-court';
  platform.receiveShadow=true;
  const dunes=[],satellites=[];
  for(let i=0;i<28;i++) {
    const a=i*TAU/28,r=81+rnd()*26;
    dunes.push({p:[r*Math.cos(a),-1,r*Math.sin(a)],s:[16+12*rnd(),6+7*rnd(),19],c:i%2?sand:brick});
  }
  inst(new THREE.SphereGeometry(1,14,6),std({color:cream,flatShading:true}),dunes,root);
  for(const [x,z,h] of [[-39,-53,23],[47,-67,31],[-56,-12,21],[52,9,22]])
    satellites.push({p:[x,h*.5-.12,z],r:[0,PI/4,0],s:[h*.89,h,h*.89]});
  inst(new THREE.ConeGeometry(1,1,4),std({color:'#f2ae58',flatShading:true}),satellites,root);
  const crest=monument(root);
  if(!compact) ambient(root,U,{n:120,box:[55,14,47],vel:[2.21,.13,.26],color:'#ffe492',k:1.6,size:.17},rnd);
  const shadow=new THREE.CircleGeometry(1,24);
  const shade=new THREE.MeshBasicMaterial({color:'#6d3039',transparent:true,opacity:.25,depthWrite:false});
  const feet=[0,1].map(()=>add(scene,shadow,shade,[0,0,0],[-PI/2,0,0]));
  return {
    update(t,dt,{kaiser,kaiju}) {
      crest.rotation.z=reduced?0:.116*Math.sin(t*.9);
      feet[0].position.copy(kaiser).setY(.015);
      feet[0].scale.setScalar(1.72/(1+.05*Math.max(0,kaiser.y)));
      feet[1].position.copy(kaiju).setY(.017);
      feet[1].scale.setScalar(2.54);
      feet[1].visible=Math.abs(kaiju.x)<30;
    },
    impact(p,power,kind) {
      if(!reduced){
        if(puffs) puffs.emit(p,Math.ceil(10*power),[sand,cream],{ring:true,speed:4,up:1.3,size:1.53,life:.91});
        if(shards&&kind==='fall') shards.emit(p.clone().setY(.25),6,{speed:4,up:3,life:.7,size:.67,floor:.1});
        fx?.emit(p,14,[cream,gold,'#8bfff4'],{speed:3,up:2,life:.64});
      }
      return kind==='fall'?'ざざーん！':'さくっ！';
    },
    wake(p) { if(puffs&&!reduced) puffs.emit(p,2,[sand,cream],{speed:1.2,size:.77,life:.36}); },
  };
}
