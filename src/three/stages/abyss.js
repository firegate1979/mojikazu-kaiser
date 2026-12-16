import * as THREE from 'three';
import { PI, TAU, inst, merged, part } from './core.js';
import { add, basic, std, ambient } from './shared.js';

const {sin,cos}=Math;
const tide='#48eef1',brass='#ffb458',deep='#133b67';

// Flat landing disc at the Pilot dash plane. The luminous concentric seals
// are separate opaque materials so software3D retains the floor markings.
function deck(root) {
  // Subdivide the radius too: the CPU rasterizer rejects triangles
  // crossing its near plane, so a single fan leaves holes near the lens.
  const floor=add(root,new THREE.RingGeometry(0,29,64,19).rotateX(-PI/2),
    std({color:'#276183',roughness:.67,metalness:.24}),[0,0,-4]);
  floor.name='abyss-floor';
  floor.receiveShadow=true;
  const hoops=[];
  for(const [index,[radius,width]] of [[4.83,.1],[5.24,.07],[13.4,.22],[21.46,.45],[26.89,1.19]].entries()) {
    const colour=index===1||index===4?brass:tide;
    const ring=new THREE.RingGeometry(radius,radius+width,80).rotateX(-PI/2);
    hoops.push(part(ring,colour,[0,.013,-4]));
  }
  for(let j=0;j<32;j++){
    const a=j*TAU/32;
    hoops.push(part(new THREE.BoxGeometry(j%4?.154:.42,.019,j%4?.72:1.14),
      j%4?tide:brass,[12.56*sin(a),.015,12.56*cos(a)-4],[0,a,0]));
  }
  add(root,merged(hoops),basic({color:'#9affff',vertexColors:true})).name='abyss-deck-inlays';
  const base=add(root,new THREE.CylinderGeometry(28.53,29,2.15,64,1,true),
    std({color:deep,side:THREE.DoubleSide}),[0,1,-4]);
  base.name='abyss-dome-sill';
}

// The pressure hull is a single continuous hemisphere. A fine glass skin
// sits just OUTSIDE the load-bearing spokes. The moving camera stays on
// the near side of the windows; no screen overlay or refraction camera.
function observatory(root) {
  // The far ocean remains opaque on the CPU path, where the sky shader
  // and refractive effects disappear. On WebGL a vertical wash evokes
  // sunlight filtering down through the top of the hull.
  const dark=new THREE.Color('#245a8a'),bright=new THREE.Color('#92fffc'),tone=new THREE.Color();
  const sea=part(new THREE.SphereGeometry(84,36,22),(x,y)=>
    tone.copy(dark).lerp(bright,Math.min(1,Math.max(0,.11+y*.025))));
  const water=add(root,sea,basic({color:'#77d9f7',vertexColors:true,side:THREE.BackSide,fog:false}));
  water.name='abyss-water';
  const skin=new THREE.SphereGeometry(29.37,48,18,0,TAU,0,PI/2);
  const glass=add(root,skin,basic({color:'#35f3ea',side:THREE.BackSide,
    transparent:true,opacity:.093,depthWrite:false}),[0,1.83,-4]);
  glass.name='abyss-dome-glass';
  const cage=[];
  for(const h of [.24,2.03,10.7,20.66]){
    const r=h<2.04?28.68:Math.sqrt(29**2-(h-1.83)**2);
    cage.push(part(new THREE.TorusGeometry(r,h<2.04?.26:.109,6,64),h<2.04?brass:tide,[0,h,-4],[PI/2,0,0]));
  }
  for(let i=0;i<16;i++){
    const a=(i+.5)*TAU/16;
    const path=new THREE.CatmullRomCurve3(Array.from({length:13},(_,k)=>{
      const b=k*PI/24,r=29*cos(b);
      return new THREE.Vector3(r*sin(a),1.83+29*sin(b),r*cos(a)-4);
    }));
    cage.push(part(new THREE.TubeGeometry(path,13,.24,5,false),'#70c8db'));
    const p=[28.38*sin(a),2,28.38*cos(a)-4];
    cage.push(part(new THREE.CylinderGeometry(.54,1.3,4.8,8),'#406188',p));
    cage.push(part(new THREE.SphereGeometry(.59,8,6),'#ffee8d',[p[0],4.41,p[2]]));
  }
  add(root,merged(cage),std({vertexColors:true,color:'#c4fbff',roughness:.53,metalness:.29})).name='abyss-dome-ribs';
}

// Distant reef shelf is behind the glass. The three-pronged corals share
// one geometry and a seeded layout at all quality settings.
function coralGarden(root,rnd,compact) {
  const stones=[], coral=[];
  for(let i=0;i<36;i++){
    const a=TAU*i/36,r=38+rnd()*6;
    const x=r*sin(a),z=r*cos(a)-4,h=3.57+5.8*rnd();
    const tint=i%2?'#21557c':'#117493';
    stones.push({p:[x,-1,z],r:[0,a,0],s:[5.43,h,5.3],c:tint});
    coral.push({p:[x,h*.62-1,z],s:1.14+rnd()*1.07,r:[0,a,rnd()*.53-.265]});
  }
  inst(new THREE.IcosahedronGeometry(1,compact?0:1),std({color:'#8bd7e4',flatShading:true}),stones,root);
  const arms=[];
  const grow=(x,y,h,rz)=>arms.push(part(new THREE.CylinderGeometry(.15,.24,h,6), '#ffa9ca',[x,y,0],[0,0,rz]));
  grow(0,1.54,3.39,0);
  for(const sign of [-1,1]){
    grow(.46*sign,1.39,1.52,-sign*.84);
    grow(1.02*sign,2.44,1,0);
    grow(1.27*sign,2.41,.87,-sign*.95);
    grow(.43*sign,2.81,1.29,-sign*.72);
    grow(1.58*sign,2.89,.43,-sign*.14);
    arms.push(part(new THREE.IcosahedronGeometry(.257), '#ffdba9',[1.01*sign,3,0]));
  }
  arms.push(part(new THREE.IcosahedronGeometry(.3),'#ffea8d',[0,3.27,0]));
  const branch=merged(arms);
  for(const [j,color] of ['#ff7d97','#ffc550','#55ffcc'].entries()) {
    inst(branch,basic({color,vertexColors:true}),coral.filter((_,i)=>i%3===j),root).name='abyss-fan';
  }
}

function silhouettes(root){
  // As seen from below: manta's rolled cephalic fins, tapering wings and tail.
  const curve=new THREE.Shape();
  curve.moveTo(-.6,2.55);
  curve.lineTo(.6,2.55);
  curve.bezierCurveTo(1.4,4.76,1.87,3.94,1.79,2.12);
  curve.quadraticCurveTo(3.04,1.69,8.49,-1.48);
  curve.bezierCurveTo(5.11,-1,2.72,-1.17,.22,-3.15);
  curve.lineTo(.46,-9.72);
  curve.lineTo(-.23,-3.17);
  curve.bezierCurveTo(-2.72,-1.17,-4.98,-1,-8.49,-1.48);
  curve.quadraticCurveTo(-3.04,1.69,-1.79,2.12);
  curve.bezierCurveTo(-1.87,3.94,-1.4,4.76,-.6,2.55);
  const geo=new THREE.ExtrudeGeometry(curve,{depth:.34,bevelEnabled:false,curveSegments:6});
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++) pos.setZ(i,pos.getZ(i)+.047*pos.getX(i)**2);
  geo.computeVertexNormals();
  const first=add(root,geo,basic({color:'#113454'}));
  first.name='abyss-silhouette';
  const second=first.clone();
  second.name='abyss-calf';
  second.scale.setScalar(.55);
  root.add(second);
  return t=>{
    const slide=6*sin(t*.213);
    first.position.set(-13+slide,13+.75*sin(t*.67),-39);
    second.position.set(2+slide,10.5+sin(t*.54),-42);
    first.rotation.set(.97,.89,.26+.12*sin(t*.7));
    second.rotation.set(.82,1,.39+.18*sin(t*1.1));
  };
}

// Contact shadows are in scene space because lite/movie turn the set round.
function contact(scene) {
  const g=new THREE.CircleGeometry(1,22).rotateX(-PI/2);
  const ink=Array.from({length:g.attributes.position.count},(_,i)=>[1,1,1,i===0?.71:0]);
  g.setAttribute('color',new THREE.Float32BufferAttribute(ink.flat(),4));
  const mat=basic({color:'#071848',vertexColors:true,transparent:true,depthWrite:false});
  const hero=add(scene,g,mat),visitor=add(scene,g,mat);
  return ({kaiser,kaiju})=>{
    hero.position.copy(kaiser).setY(.036);
    hero.scale.setScalar(2.05/(1+Math.max(0,kaiser.y)*.14));
    visitor.visible=Math.abs(kaiju.x)<28;
    visitor.position.copy(kaiju).setY(.034);
    visitor.scale.setScalar(3.17);
  };
}

export function abyss(c){
  const {root,rnd,U,reduced,compact,puffs,fx}=c;
  deck(root);
  observatory(root);
  coralGarden(root,rnd,compact);
  const glide=silhouettes(root),shadow=contact(c.scene);
  glide(0);
  if(!compact && !reduced) ambient(root,U,{n:154,box:[53,20,54],color:'#c9ffff',k:1.9,size:.178,vel:[.132,1.17,.19],additive:true},rnd);
  return {
    update(t,dt,actors) { glide(reduced?0:t); shadow(actors); },
    impact(p,power,kind) {
      if(!reduced) {
        if(puffs) puffs.emit(p,Math.ceil(7*power),['#7fffff','#7dcfff'],{ring:true,speed:3.9,up:1.63,size:1.28,life:.73});
        fx?.emit(p,14,[tide,'#fded92'],{speed:3.27,up:1.89,life:.89});
      }
      return kind==='fall'?'ぶくぶく！':'ぽんっ！';
    },
    wake(p) {
      if(puffs && !reduced) puffs.emit(p,2,['#76daff','#aafffb'],{speed:1.12,up:1.69,size:.78,life:.44});
    },
  };
}
