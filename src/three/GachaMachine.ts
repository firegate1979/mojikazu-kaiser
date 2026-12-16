import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GachaFrame } from './GachaContracts';
import { sound } from '../audio/sound';

const pi = Math.PI, tau = pi * 2, { sin, cos } = Math;
const clamp = (v: number) => Math.max(0, Math.min(1,v));
const mix = (a: number,b: number,t: number) => a + (b - a) * t;
const ease = (x: number) => clamp(x)**2 * (3 - 2 * clamp(x));
const out = (x: number) => 1 - (1 - clamp(x))**3;
const red=0xeb1f3c, ruby=0x930e2b, ivory=0xfff9eb, white=0xffffff, teal=0x1edca4, ice=0x74edff,
  nvy=0x113264, black=0x09192f, blue=0x1563dc, cobalt=0x0840a1, gold=0xffb500, sun=0xffdd30,
  orange=0xe37213, steel=0x71869f, silver=0xe2ebff;
const colors=[red,blue,gold,teal,0xa36bf8,0xff6599];
const palette=[0,2,1,4,0,3,1,3,1,5,2,0,2,4,2,3,0,1];
type XYZ = [number,number,number];
type Finish = number | T.Material;
type Node = T.Object3D;
function at<U extends Node>(p: Node,o: U,x=0,y=0,z=0) {
  o.position.set(x,y,z);
  p.add(o);
  return o;
}
const group = (p: Node,...a: XYZ | []) => at(p,new T.Group(),...a);
const basic = (color: number, opt: T.MeshBasicMaterialParameters={}) =>
  new T.MeshBasicMaterial({ color,toneMapped:false,...opt });
const lacquer = (color: number, opt: T.MeshPhongMaterialParameters={}) =>
  new T.MeshPhongMaterial({ color,shininess:65,specular:0x565154,toneMapped:false,...opt });

// Axisymmetric soft shadows and the sunburst use data, not a second canvas.
function diskMap(rays=false) {
  const n=rays ? 256 : 64;
  const data = new Uint8Array(n*n*4);
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const u=(x+.5)*2/n-1, v=(y+.5)*2/n-1, r=Math.hypot(u,v);
    const a=rays ? (1-ease(r))*(.45+.53*ease((cos(Math.atan2(u,v)*22)+.32)*1.6)) : .9*(1-ease((r-.38)/.62));
    const i=(y*n+x)*4;
    data[i]=data[i+1]=data[i+2]=255;
    data[i+3]=Math.round(a*255);
  }
  const tex = new T.DataTexture(data,n,n);
  tex.magFilter=tex.minFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}

// Bake fixed groups into vertex-coloured meshes, leaving pivots and lenses live.
// All source geometries are local to this stage, never shared across screens.
function bake(parent: T.Group) {
  const pieces:T.BufferGeometry[]=[];
  for(const m of [...parent.children]) {
    if(!(m instanceof T.Mesh) || !(m.material instanceof T.MeshPhongMaterial) ||
      m.material.transparent || m.material.side!==T.FrontSide || m.scale.x<0) continue;
    m.updateMatrix();
    const g:T.BufferGeometry=m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrix);
    const n=g.getAttribute('position').count;
    const color=new Float32Array(3*n);
    for(let j=0;j<n;j++) m.material.color.toArray(color,3*j);
    g.setAttribute('color',new T.BufferAttribute(color,3));
    pieces.push(g);
    parent.remove(m);
  }
  if(!pieces.length) return;
  const baked=mergeGeometries(pieces,false);
  parent.add(new T.Mesh(baked,lacquer(white,{vertexColors:true})));
  pieces.forEach(p=>p.dispose());
}

// 18 bodies; fixed 90 Hz simulation capped at eight substeps. Contact and slide
// affect presentation only. Never sample, inspect or alter the reward lottery.
export function capsuleHeap() {
  const bodies=palette.map((color,i)=>{
    const bottom=i<8, middle=i>=9 && i<16;
    const a=bottom ? i*tau/8+.095 : middle ? (i-9)*tau/7+.496 : (i-16)*pi+.22;
    const r=i===8 ? 0 : bottom ? 1.36 : middle ? 1.27 : .56;
    const p=new T.Vector3(r*sin(a),i<=8 ? 3.995 : middle ? 4.898 : 5.66,r*cos(a));
    const q=new T.Quaternion().setFromEuler(new T.Euler(.34*sin(i+1)-.12,.11*a,.807*cos(2*i+1)));
    return {p,q,color,velocity:new T.Vector3(),omega:new T.Vector3(),gone:false};
  });
  const n=new T.Vector3(), rot=new T.Quaternion(), dv=new T.Vector3();
  const step=1/90, floor=3.986;
  let lag=0, debt=0, rotor=0, rest=0, asleep=false, strongest=0;
  function tick(advance:number) {
    rotor+=advance;
    for(const b of bodies) {
      if(b.gone) continue;
      const {p,velocity:v,omega}=b;
      // A passing paddle drives the bottom row. Momentum propagates upward
      // through the contacts rather than rotating the dome as one rigid group.
      if(advance>0 && p.y<4.57) {
        const theta=Math.atan2(p.x,p.z);
        const gain=.08+.92*ease((cos((theta-rotor)*3)-.18)*1.25);
        const impulse=advance*gain*(1-(p.y-floor)*1.63)*6;
        v.x+=impulse*p.z;
        v.z-=impulse*p.x;
        v.y+=impulse*1.87;
        omega.z-=impulse*2.8;
        omega.x+=impulse*sin(theta)*1.8;
      }
      v.y-=13.5*step;
      v.multiplyScalar(.991).clampLength(0,6.6);
      p.addScaledVector(v,step);
      omega.multiplyScalar(.979).clampLength(0,8);
      const speed=omega.length();
      if(speed>.018) b.q.premultiply(rot.setFromAxisAngle(n.copy(omega).normalize(),speed*step));
    }
    for(let pass=0;pass<3;pass++) {
      for(let i=0;i<bodies.length;i++) {
        const a=bodies[i];
        if(a.gone) continue;
        for(let j=i+1;j<bodies.length;j++) {
          const b=bodies[j];
          if(b.gone) continue;
          n.subVectors(b.p,a.p);
          if(n.lengthSq()>=1.01**2) continue;
          const d=n.length();
          if(d<1e-6) n.set(1,0,0); else n.multiplyScalar(1/d);
          const separate=(1.01-d)*.5;
          a.p.addScaledVector(n,-separate);
          b.p.addScaledVector(n,separate);
          const approach=dv.subVectors(a.velocity,b.velocity).dot(n);
          if(approach<=0) continue;
          const impulse=approach*(approach>.61?.667:.5);
          a.velocity.addScaledVector(n,-impulse);
          b.velocity.addScaledVector(n,impulse);
          strongest=Math.max(strongest,approach);
          if(approach>.42) {
            a.omega.addScaledVector(dv.cross(n),.26);
            b.omega.addScaledVector(dv,.26);
          }
        }
      }
      for(const b of bodies) {
        if(b.gone) continue;
        const {p,velocity:v,omega}=b;
        // The raised hub supports the centre of the pile.
        const bed=floor+.589*(1-ease(Math.hypot(p.x,p.z)/.987));
        if(p.y<bed) {
          p.y=bed;
          if(v.y<0) v.y=v.y<-.8?-v.y*.19:0;
          omega.x=mix(omega.x,v.z*1.9,.118);
          omega.z=mix(omega.z,-v.x*1.9,.118);
          v.x*=.97; v.z*=.97;
        }
        // Spherical wall with slightly flatter crown and a cylindrical skirt.
        n.set(p.x,Math.max(-.45,p.y-4.55)*1.065,p.z);
        const depth=n.length()-1.554;
        if(depth>0) {
          n.normalize();
          p.addScaledVector(n,-depth);
          const hit=v.dot(n);
          if(hit>0) v.addScaledVector(n,-hit*1.23);
        }
      }
    }
  }
  for(let i=0;i<75;i++) tick(0);
  asleep=true;
  function advance(dt:number,angle:number) {
    if(angle>.00001) {debt+=angle;asleep=false;rest=0;}
    if(asleep) return 0;
    strongest=0;
    lag=Math.min(lag+dt,step*8);
    const count=Math.floor(lag/step);
    const move=Math.min(.112,debt/Math.max(1,count));
    for(let i=0;i<count;i++) tick(move);
    lag-=count*step;
    debt=Math.max(0,debt-count*move);
    if(debt<.00001) {
      rest+=dt;
      if(rest>1.65 || (rest>.38 && bodies.every(b=>b.gone || b.velocity.lengthSq()<.026))) {
        asleep=true;
        bodies.forEach(b=>{b.velocity.set(0,0,0);b.omega.set(0,0,0)});
      }
    }
    return strongest;
  }
  function removeAt(gate:T.Vector3) {
    const closest=bodies.reduce((best,b)=>!b.gone && (best.gone || b.p.distanceToSquared(gate)<best.p.distanceToSquared(gate)) ? b : best);
    closest.gone=true;
    rest=0; asleep=false;
    return closest;
  }
  return { bodies,advance,removeAt,get rotor(){return rotor},get sleeping(){return asleep} };
}

export function makeGachaMachine(scene:T.Scene, finish:'normal'|'golden'|'golden-cpu'='normal') {
  const cache=new Map<number,T.MeshPhongMaterial>(), geo=new Map<string,T.BufferGeometry>();
  function geometry(k:string, create:()=>T.BufferGeometry) {
    if(!geo.has(k)) geo.set(k,create());
    return geo.get(k)!;
  }
  function mat(c:Finish) {
    if(typeof c!=='number') return c;
    // Change the lacquer before baking; the clear drum and colourful balls
    // are unchanged. The golden cabinet is never used for a real drop.
    if(finish!=='normal') c=c===red?0xffb71e:c===ruby?0xc46a09:c===blue?0xc77d06:c===cobalt?0x784119:c;
    if(!cache.has(c)) cache.set(c,lacquer(c));
    return cache.get(c)!;
  }
  function mesh(p:Node,g:T.BufferGeometry,c:Finish,...a:XYZ | []) {return at(p,new T.Mesh(g,mat(c)),...a)}
  function box(p:Node,c:Finish,w:number,h:number,d:number,x:number,y:number,z:number,r=.04) {
    r=Math.min(w/2,h/2,d/2,r);
    return mesh(p,geometry('B'+[w,h,d,r],()=>r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d)),c,x,y,z);
  }
  function tube(p:Node,c:Finish,r:number,h:number,x:number,y:number,z:number,b=r,n=40) {
    return mesh(p,geometry('C'+[r,h,b,n],()=>new T.CylinderGeometry(r,b,h,n)),c,x,y,z);
  }
  function disc(...args:Parameters<typeof tube>) {const o=tube(...args);o.rotation.x=pi/2;return o}
  function ring(p:Node,c:Finish,r:number,b:number,x:number,y:number,z:number,arc=tau) {
    return mesh(p,geometry('R'+[r,b,arc],()=>new T.TorusGeometry(r,b,8,48,arc)),c,x,y,z);
  }
  function band(...args:Parameters<typeof ring>) {const o=ring(...args);o.rotation.x=pi/2;return o}
  function lathe(p:Node,c:Finish,profile:number[][],...a:XYZ | []) {
    return mesh(p,new T.LatheGeometry(profile.map(q=>new T.Vector2(q[0],q[1])),64),c,...a);
  }
  function panel(p:Node,c:Finish,pts:number[][],d:number,x:number,y:number,z:number,b=.02) {
    const f=new T.Shape(pts.map(q=>new T.Vector2(q[0],q[1])));
    return mesh(p,geometry('P'+[pts,d,b],()=>new T.ExtrudeGeometry(f,{depth:d,bevelEnabled:b>0,bevelThickness:b,bevelSize:b,bevelSegments:2})),c,x,y,z);
  }
  function star(p:Node,c:Finish,r:number,x:number,y:number,z:number,d=.07) {
    return panel(p,c,Array.from({length:10},(_,i)=>[sin(.2*pi*i)*(i%2?.51:1)*r,cos(.2*pi*i)*(i%2?.51:1)*r]),d,x,y,z,r*.05);
  }
  const shadow=diskMap();
  function flat(p:Node,c:Finish,w:number,h:number,...a:XYZ) {return mesh(p,new T.PlaneGeometry(w,h),c,...a)}
  function shade(p:Node,w:number,h:number,x:number,y:number,z:number,opacity=.58) {
    const o=flat(p,basic(0x0b194d,{map:shadow,transparent:true,depthWrite:false,opacity}),w,h,x,y,z);
    o.rotation.x=-pi/2;
  }
  const m=group(scene);
  shade(m,7.9,5.5,0,-.22,.3,.39)
  tube(m,cobalt,3.05,.16,0,-.131,0,3.04,96)
  tube(m,white,2.93,.12,0,-.042,0,3.05,96)
  tube(m,0xb6ebff,2.72,.012,0,.021,0,2.72,96)
  band(m,blue,2.72,.025,0,.021,0)
  for(let i=0;i<48;i++){let a=i*tau/48;box(m,i%4?0x6ad6fe:blue,.04,.011,i%4?.07:.13,sin(a)*2.82,.02,cos(a)*2.82,.005).rotation.y=a}
  shade(m,5.55,4.42,0,.034,.35)
  box(m,nvy,3.65,.38,2.84,0,.24,0,.18)
  box(m,ruby,3.83,.4,2.97,0,.39,0,.17)
  box(m,red,3.84,.52,3.01,0,.54,0,.23)
  box(m,red,3.64,2.82,2.72,0,1.86,0,.36)
  box(m,ivory,3.28,2.45,.54,0,1.81,1.13,.24)
  box(m,ruby,3.66,.36,2.86,0,3.03,0,.16)
  box(m,red,3.83,.39,3.06,0,3.18,0,.18)
  tube(m,red,1.97,.21,0,3.32,0,1.8)
  band(m,red,1.9,.097,0,3.4,0)
  band(m,ivory,1.936,.045,0,3.474,0)
  tube(m,nvy,1.87,.045,0,3.44,0)
  tube(m,blue,1.75,.04,0,3.47,0)
  const rotor=group(m)
  for(let i=0;i<16;i++){let a=i*pi/8;box(rotor,0x4c9eff,.23,.03,.45,sin(a)*1.41,3.483,cos(a)*1.41).rotation.y=a}
  for(let dir of [-1,1]){
   for(let i=0;i<6;i++)box(m,ruby,.05,.105,1.21,dir*1.816,1.21+.21*i,0)
   for(let y of [1.29,2.75]){disc(m,steel,.074,.052,dir*1.36,y,1.401);box(m,silver,.081,.017,.015,dir*1.36,y,1.43).rotation.z=dir*.65}
   box(m,blue,.29,.46,.1,dir*1.249,.957,1.41)
   for(let y of [.856,.981,1.106])box(m,ice,.187,.047,.05,dir*1.249,y,1.457)
  }
  // The handle has its own pivot; the stationary ring indicates clockwise travel.
  const handle=group(m,-.356,2.08,1.42)
  disc(handle,nvy,.912,.13,0,0,0)
  disc(handle,blue,.871,.16,0,0,.047)
  ring(handle,cobalt,.779,.051,0,0,.11)
  ring(handle,ivory,.771,.035,0,0,.151,pi*1.64).rotation.z=-1.26
  panel(handle,ivory,[[0,-.12],[.09,.051],[-.09,.051]],.026,.763,-.125,.177,.007).rotation.z=-.23
  disc(handle,black,.655,.16,0,0,.151)
  disc(handle,steel,.61,.15,0,0,.2)
  ring(handle,silver,.576,.054,0,0,.274)
  disc(handle,ivory,.54,.145,0,0,.285)
  const knob=group(handle,0,0,.33)
  box(knob,orange,1.238,.412,.295,0,0,.086,.115)
  box(knob,gold,1.243,.398,.29,0,0,.159,.115)
  box(knob,sun,1.18,.334,.213,0,0,.245,.095)
  for(let d of [-1,1])for(let i=0;i<2;i++)box(knob,gold,.055,.19,.025,d*(.489-.112*i),0,.352,.012)
  disc(knob,orange,.301,.11,0,0,.325)
  disc(knob,red,.245,.106,0,0,.37)
  star(knob,ivory,.176,0,0,.423,.035)
  const slot=group(m,.963,2.126,1.437)
  box(slot,nvy,.736,1.069,.175,0,0,0,.081)
  box(slot,steel,.66,1,.144,0,0,.06,.067)
  box(slot,silver,.603,.942,.139,0,0,.098,.066)
  box(slot,nvy,.194,.712,.054,0,0,.166,.023)
  box(slot,black,.122,.658,.059,0,0,.178,.02)
  for(let d of [-1,1])disc(slot,steel,.038,.022,.201*d,.369*d,.171)
  const led=basic(0x27d19b)
  box(m,nvy,.604,.174,.105,.963,1.441,1.426)
  box(m,led,.48,.089,.105,.963,1.441,1.458)
  const chute=group(m,0,.858,1.431)
  box(chute,ruby,1.982,.974,.4,0,0,.09,.193)
  box(chute,nvy,1.87,.887,.44,0,0,.121,.17)
  box(chute,black,1.688,.763,.173,0,0,.283,.082)
  const flap=group(chute,0,.354,.37)
  box(flap,cobalt,1.612,.693,.094,0,-.35,.04)
  box(flap,blue,1.516,.63,.074,0,-.346,.084)
  for(let d of [-1,0,1])panel(flap,ivory,[[-.13,.045],[0,-.04],[.13,.045],[.13,-.016],[0,-.099],[-.13,-.016]],.02,d*.401,-.326,.128,.008)
  box(chute,nvy,1.986,.152,.836,0,-.39,.374,.065)
  box(chute,red,2.01,.244,.24,0,-.389,.741,.101)
  for(let d of [-1,1])box(chute,red,.182,.319,.655,d*.914,-.284,.469,.085)
  const coin=group(m)
  disc(coin,orange,.54,.099,0,0,0)
  disc(coin,gold,.535,.099,0,0,.021)
  ring(coin,sun,.45,.056,0,0,.075)
  disc(coin,0xff9f08,.394,.014,0,0,.079)
  star(coin,sun,.315,0,0,.079,.047)
  for(let i=0;i<28;i++)box(coin,sun,.035,.022,.08,sin(i*tau/28)*.535,cos(i*tau/28)*.535,0,.008).rotation.z=-i*tau/28
  // Hollow globe: rear blue tint, front Fresnel reflections, curved studio light strips.
  const domeShape=[[1.86,3.4],[1.92,3.56],[2.011,3.88],[2.07,4.17],[2.095,4.55],[2.07,4.9],[2.001,5.24],[1.875,5.58],[1.678,5.88],[1.449,6.12],[1.13,6.34],[.78,6.475],[.41,6.56],[.02,6.58]]
  const glass=(alpha=.12,edge=.5)=>new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{base:{value:alpha},edge:{value:edge}},vertexShader:`varying vec3 n; varying vec3 eye;
  void main(){vec4 p=modelViewMatrix*vec4(position,1.); eye=vec3(0.,0.,1.);n=normal;
  #ifdef USE_INSTANCING
    n=mat3(instanceMatrix)*n;
    p=modelViewMatrix*instanceMatrix*vec4(position,1.);
  #endif
    n=normalMatrix*n;gl_Position=projectionMatrix*p;}`,
  fragmentShader:`varying vec3 n;varying vec3 eye;uniform float base;uniform float edge;
  void main(){vec3 m=normalize(n);vec3 v=normalize(eye);float rim=pow(clamp(1.-dot(m,v),0.,1.),2.1);
  float s=pow(max(dot(m,normalize(vec3(-.57,.59,.63))),0.),110.)+.65*pow(max(dot(m,normalize(vec3(.63,.45,.68))),0.),125.);
  float rect=smoothstep(.915,.94,dot(normalize(m.xz),normalize(vec2(-.88,.54))))*smoothstep(.03,.15,m.y)*(1.-smoothstep(.55,.63,m.y));
  float strip=smoothstep(.996,.999,dot(normalize(m.xz),normalize(vec2(.89,.44))))*(1.-smoothstep(.13,.48,abs(m.y-.16)));
  gl_FragColor=vec4(mix(vec3(.52,.86,1.),vec3(1.),clamp(rim*1.7+s+rect+strip,0.,1.)),min(.95,base+edge*rim+.81*s+.18*rect+.47*strip));}`})
  const rear=lathe(m,basic(0x3695c6,{side:T.BackSide,opacity:.36,transparent:true,depthWrite:false}),domeShape)
  rear.renderOrder=-1
  const dome=lathe(m,glass(.042,.69),domeShape);dome.renderOrder=5
  const cap=group(m,0,6.272,0)
  tube(cap,ruby,1.315,.082,0,0,0,1.325)
  band(cap,ivory,1.296,.05,0,.04,0)
  lathe(cap,red,[[1.317,.04],[1.36,.094],[1.34,.19],[1.28,.258],[1.17,.318],[.816,.411],[.52,.454],[0,.454]])
  tube(cap,ruby,.323,.1,0,.47,0)
  tube(cap,ivory,.291,.081,0,.534,0)
  disc(cap,nvy,.388,.196,0,.117,1.302)
  disc(cap,gold,.332,.109,0,.117,1.406)
  disc(cap,red,.289,.094,0,.117,1.46)
  star(cap,ivory,.224,0,.117,1.517,.03)
  for(let d of [-1,1]){
  const wing=panel(cap,gold,[[0,.088],[.61,.173],[.54,.068],[.22,.008],[.467,.011],[.388,-.075],[.035,-.12]],.061,d*.324,.137,1.321,.011)
  wing.scale.x=d;wing.rotation.y=d*.416}

  // A clear elbow on the near side makes the selected shell traceable even
  // when a frame is skipped. The shutter is pivoted at its top hinge.
  const gate = new T.Vector3(-1.01,4.01,.96);
  const track = new T.CatmullRomCurve3([
    gate,new T.Vector3(-1.42,3.65,1.45),new T.Vector3(-1.72,3.21,1.55),
    new T.Vector3(-1.72,1.54,1.55),new T.Vector3(-1.45,1.12,1.55),
    new T.Vector3(-.7,.94,1.57),new T.Vector3(0,.941,1.877)
  ]);
  mesh(m,new T.TubeGeometry(track,32,.3,18),glass(.115,.54)).renderOrder=4;
  for(const y of [1.51,3.084]) {
    band(m,silver,.309,.052,-1.72,y,1.55);
    band(m,nvy,.312,.019,-1.72,y-.057,1.55);
  }
  tube(rotor,cobalt,.268,.607,0,3.723,0,.856);
  for(let i=0;i<3;i++) {
    const a=i*tau/3;
    box(rotor,ice,.164,.189,.853,sin(a)*1.18,3.55,cos(a)*1.18).rotation.y=a;
  }
  // Keep the source material colours when the fallback cannot shade
  // baked vertex colour attributes. WebGL and the real picker stay batched.
  if(finish!=='golden-cpu') for(const node of [m,rotor,cap,handle,knob,slot,chute,coin,flap]) bake(node);

  const heap=capsuleHeap();
  const bodies=heap.bodies;
  const radius=.501;
  // The pile costs six draws, not ~200. Keep its three inside silhouettes
  // independent of the real reward. Physics writes only to instance matrices.
  function instances(g:T.BufferGeometry,material:T.Material) {
    const batch=new T.InstancedMesh(g,material,bodies.length);
    batch.frustumCulled=false;
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.add(batch);
    return batch;
  }
  function combined(geometries:T.BufferGeometry[]) {
    const flat=geometries.map(g=>g.index?g.toNonIndexed():g);
    const merged=mergeGeometries(flat,false);
    flat.forEach(g=>g.dispose());
    return merged;
  }
  const pileBottom=instances(combined([
    new T.SphereGeometry(radius,20,9,0,tau,pi/2,pi/2),
    new T.TorusGeometry(radius,.022,5,24).rotateX(pi/2),
    new T.BoxGeometry(.151,.082,.052).translate(0,.022,.5),
  ]),lacquer(white,{side:T.DoubleSide}));
  const pileTop=instances(new T.SphereGeometry(radius,20,9,0,tau,0,pi/2),glass(.201,.86));
  pileTop.renderOrder=2;
  const pileRing=instances(new T.TorusGeometry(radius-.007,.012,5,24).rotateX(pi/2).translate(0,.036,0),lacquer(0xc6efff));
  function icon(k:number) {
    const p=new T.Group();
    if(k===0) {
      box(p,nvy,.452,.334,.343,0,.06,0,.085);
      box(p,ice,.326,.075,.043,0,.087,.167);
      for(const s of [-1,1]) box(p,nvy,.268,.078,.08,.166*s,.21,0).rotation.z=.71*s;
    } else if(k===1) {
      star(p,nvy,.293,0,.086,-.06,.118);
    } else {
      for(const s of [-1,1]) panel(p,nvy,[[0,0],[.321*s,.233],[.24*s,-.015],[0,-.09]],.105,0,.027,-.087,.017);
      disc(p,steel,.081,.071,0,.04,.043);
    }
    bake(p);
    const o=p.children[0] as T.Mesh;
    return instances(o.geometry,o.material as T.Material);
  }
  const pileIcons=[icon(0),icon(1),icon(2)];
  const matrix=new T.Matrix4(), scale=new T.Vector3(1,1,1);
  function syncPile() {
    const counts=[0,0,0];
    let i=0;
    for(const b of bodies) {
      if(b.gone) continue;
      matrix.compose(b.p,b.q,scale);
      pileBottom.setColorAt(i,shadeColor.setHex(colors[b.color]));
      pileBottom.setMatrixAt(i,matrix);
      pileTop.setMatrixAt(i,matrix);
      pileRing.setMatrixAt(i,matrix);
      const k=b.color%3;
      pileIcons[k].setMatrixAt(counts[k]++,matrix);
      i++;
    }
    pileBottom.instanceColor!.needsUpdate=true;
    for(const o of [pileBottom,pileTop,pileRing]) {
      o.count=i;
      o.instanceMatrix.needsUpdate=true;
    }
    pileIcons.forEach((o,j)=>{o.count=counts[j];o.instanceMatrix.needsUpdate=true});
  }
  const shadeColor=new T.Color();
  syncPile();
  const curtainMaterial=basic(0x062755,{transparent:true,opacity:0,depthWrite:false});
  const curtain=flat(scene,curtainMaterial,180,130,0,3,3.42);
  curtain.renderOrder=8;
  const haloMaterial=basic(0xffdf84,{map:diskMap(true),transparent:true,depthWrite:false});
  const halo=flat(scene,haloMaterial,11,11,0,3.17,4.34);
  halo.renderOrder=9;
  const sparkSource=star(new T.Group(),white,.106,0,0,0,.021);
  const spark=new T.InstancedMesh(sparkSource.geometry,basic(white),20);
  spark.frustumCulled=false;
  const transform=new T.Object3D();
  scene.add(spark);
  const lens=glass(.194,.82);
  const prize=group(scene), lower=group(prize), upper=group(prize);
  const plastic=lacquer(red,{side:T.DoubleSide});
  // Colour the actual curved shell, not just the thin seam or DOM. This
  // geometry is private to the delivered capsule, not the instanced heap.
  const cup=new T.SphereGeometry(.506,36,16,0,tau,pi/2,pi/2);
  const points=cup.getAttribute('position');
  const enamel=new T.Float32BufferAttribute(new Float32Array(points.count*3),3);
  cup.setAttribute('color',enamel);
  const finishMat=lacquer(white,{vertexColors:true,side:T.DoubleSide});
  const shell=mesh(lower,cup,finishMat);
  shell.name='gacha-prize-shell';
  const badge=star(lower,ivory,.112,0,-.204,.456,.018);
  badge.rotation.x=.416;
  badge.name='gacha-prize-seal';
  band(lower,plastic,.505,.03,0,0,0);
  box(lower,plastic,.165,.095,.046,0,.009,.506,.014);
  mesh(upper,new T.SphereGeometry(.506,36,16,0,tau,0,pi/2),lens).renderOrder=12;
  band(upper,silver,.501,.012,0,.047,0);
  const seamMat=lacquer(silver,{vertexColors:true});
  const seam=band(upper,seamMat,.507,.019,0,.024,0);
  const positions=seam.geometry.getAttribute('position');
  const trim=new T.Float32BufferAttribute(new Float32Array(positions.count*3),3);
  seam.geometry.setAttribute('color',trim);
  function setTrim(rarity:GachaFrame['drop']['rarity']) {
    shell.userData.tier=rarity;
    const rainbow=rarity==='rainbow';
    const base=rainbow?white:rarity==='gold'?gold:silver;
    plastic.color.setHex(rainbow?0xb2eeff:base);
    finishMat.color.setHex(base);
    finishMat.specular.setHex(rarity==='silver'?0x777d87:0xffefd0);
    badge.visible=rarity!=='silver';
    for(let i=0;i<enamel.count;i++) {
      if(rainbow) shadeColor.setHSL(.47+.86*points.getX(i)+.27*points.getY(i),.94,.54);
      else shadeColor.setHex(white);
      enamel.setXYZ(i,shadeColor.r,shadeColor.g,shadeColor.b);
    }
    enamel.needsUpdate=true;
    for(let i=0;i<trim.count;i++) {
      const angle=Math.atan2(positions.getY(i),positions.getX(i));
      if(rarity==='rainbow') shadeColor.setHSL(.51+angle/tau,.98,.58);
      else shadeColor.setHex(rarity==='gold'?sun:silver);
      trim.setXYZ(i,shadeColor.r,shadeColor.g,shadeColor.b);
    }
    trim.needsUpdate=true;
    haloMaterial.color.setHex(rarity==='silver'?0x8aefff:rarity==='gold'?0xffdf77:0xe6adff);
    for(let i=0;i<spark.count;i++) spark.setColorAt(i,rarity==='rainbow' ?
      shadeColor.setHSL(i/20,.87,.68) : shadeColor.setHex([sun,white,0x53cfff,0xff6978][i%4]));
    spark.instanceColor!.needsUpdate=true;
  }
  // Up to four unopened capsules in a physical side pocket. They deliberately
  // have a neutral seam; a future drop's identity has not been supplied yet.
  const pocket=group(scene);
  const pocketBalls=Array.from({length:4},(_,i)=>{
    const g=group(pocket);
    const c=colors[(i+1)%colors.length];
    mesh(g,new T.SphereGeometry(.5,16,8,0,tau,pi/2,pi/2),c);
    band(g,c,.49,.043,0,0,0);
    mesh(g,new T.SphereGeometry(.5,16,8,0,tau,0,pi/2),lens).renderOrder=14;
    star(g,nvy,.24,0,.075,0);
    bake(g);
    g.rotation.z=(i%2?.33:-.43);
    return g;
  });
  const rack=box(pocket,nvy,.81,1,.33,0,0,-.33,.132);
  const rail=box(pocket,blue,.138,1,.254,.382,0,.16,.059);
  let prevAngle=0, previous=-1, lastClack=-1, pendingBall=true;
  const selected=new T.Vector3(), end=new T.Vector3();
  const position=new T.Vector3(), orientation=new T.Quaternion();
  function draw(frame:GachaFrame,age:number,time:number,dt:number,width:number) {
    const {phase,rotation,index,drop,remaining,reduced}=frame;
    const clock=reduced?0:time;
    const current=Math.max(0,Math.min(tau,rotation));
    const advance=Math.max(0,current-prevAngle);
    if(previous!==index) {
      setTrim(drop.rarity);
      previous=index;
    }
    if(!reduced && (!heap.sleeping || advance>0) && !index) {
      const impulse=heap.advance(dt,advance);
      if(impulse>1.1 && time-lastClack>.127 && (phase==='turning'||phase==='ready'||phase==='dispense')) {
        lastClack=time;
        sound.effect('gachaCollision',{power:clamp((impulse-.6)/4)});
      }
      syncPile();
    }
    rotor.rotation.y=heap.rotor;
    knob.rotation.z=reduced?0:-current;
    prevAngle=current;
    const first=phase==='coin'||phase==='ready'||phase==='turning';
    const dropping=phase==='dispense';
    const roll=first ? 0 : dropping&&!reduced ? clamp(age/.835) : 1;
    const cracked=phase==='reveal'||phase==='equipping'||phase==='equipped';
    const reveal=cracked?1:phase==='opening'?(reduced?1:clamp(age/.53)):0;
    const polish=phase==='reveal' && frame.polish && !reduced ? clamp((age-1.1)/.85) : 0;
    const equip=phase==='equipped'?1:phase==='equipping'?(reduced?1:clamp(age/.85)):polish;
    const fade=index?1:ease((roll-.54)/.46);
    const ins=phase==='coin'&&!reduced?ease(age/.432):1;
    led.color.setHex(ins<1?gold:phase==='ready'&&!reduced&&sin(clock*5)<-.2?0x05968b:0x00efbd);
    coin.visible=ins<1;
    coin.position.set(mix(1.422,.963,ease(ins*1.31)),2.126+(1-ins)*.12+.189*sin(ins*pi),mix(2.548,1.31,ease(ins*1.15-.15)));
    coin.rotation.y=mix(-.33,pi/2,ease(ins*1.31));
    coin.scale.setScalar(1-.462*ins);

    if(!first && pendingBall) {
      // Route the nearest sphere, never the "winning" sphere: all loot was
      // fixed by completion. No stalled physics can wait on a real collision.
      const chosen=heap.removeAt(gate);
      selected.copy(chosen.p);
      for(let i=1;i<Math.min(frame.total,5);i++) heap.removeAt(gate);
      syncPile();
      pendingBall=false;
    }
    flap.rotation.x=index||reduced ? 0 : -1.799*ease((roll-.211)/.14)*(1-ease((roll-.469)/.18));
    const beside=ease((reveal-.676)/.324), landscape=ease((width-5.29)/4.26);
    const side=Math.min(3.52,width*.5-.478);
    const count=Math.min(4,Math.max(0,remaining-1));
    pocket.visible=count>0 && !first && beside<1;
    pocket.scale.setScalar(1-beside);
    pocket.position.set(side,3.12,7.24);
    rack.scale.y=rail.scale.y=count*.81+.18;
    pocketBalls.forEach((g,i)=>{
      g.visible=i<count;
      g.position.y=(i-(count-1)*.5)*.81;
      const arrive=index||reduced?1:out((roll-.419-i*.119)/.214);
      g.scale.setScalar(.758*arrive);
      g.position.x=-.311*(1-arrive);
    });
    const focus=index?ease(roll):ease((roll-.556)/.444);
    const bob=phase==='unopened'?.06*sin(clock*3.3):0;
    end.set(mix(count?-.24:0,mix(-.491,-2.139,landscape),beside),
      3.19+bob+beside*1.086*(1-landscape),7.34);
    let size=3.37;
    if(index) {
      size=mix(.758,3.37,focus);
      position.set(side,3.12-count*.405,7.24).lerp(end,focus);
    } else {
      // 0–310 ms down the tube, two diminishing bounces in the tray,
      // then the held capsule rolls forward and floats to centre.
      const release=clamp(roll/.368);
      if(release<1) {
        track.getPointAt(ease(release),position);
        position.lerp(selected,1-ease(release/.313));
        size=1-.533*ease(release/.31)+.164*ease((release-.79)/.21);
      } else {
        const bounce=clamp((roll-.368)/.26);
        const fall=clamp((roll-.368)/.253);
        position.set(.127*sin(fall*pi),.902+.161*Math.abs(sin(bounce*2*pi))*(1-bounce),
          mix(1.877,2.701,ease(fall))).lerp(end,focus);
        size=mix(.631,3.37,focus);
      }
    }
    if(reduced) {position.copy(end);size=3.37;}
    prize.visible=!first && reveal<1;
    prize.position.copy(position);
    prize.scale.setScalar(size);
    prize.rotation.set(reduced?0:tau*(roll-1),0,reduced?0:mix(-.168,-.038,ease(reveal/.4))-.228*sin(roll*pi));
    orientation.copy(prize.quaternion);
    const spread=out(reveal);
    lower.position.set(-spread*.705,-spread*.61,spread*.36);
    upper.position.set(spread*.799,spread*.544,0);
    upper.rotation.z=-1.18*spread;
    lower.rotation.z=1.11*spread;
    lower.scale.setScalar(1-ease((reveal-.514)/.48));
    upper.scale.copy(lower.scale);
    seamMat.emissive.setHex(0xffedac);
    seamMat.emissiveIntensity=reduced?0:1.12*sin(pi*ease(reveal/.451));
    curtain.visible=fade>0;
    curtainMaterial.opacity=.863*fade;
    halo.visible=reveal>0;
    halo.position.set(mix(end.x,0,equip),mix(end.y,3.19,equip),4.34);
    haloMaterial.opacity=spread*(1-.59*equip);
    halo.rotation.z=clock*.123;
    spark.visible=reveal>0&&!reduced;
    if(spark.visible) {
      for(let i=0;i<spark.count;i++) {
        const a=i*2.39996, r=(2.16+.127*(i%6))*spread;
        transform.position.set(halo.position.x+r*sin(a),halo.position.y+r*cos(a),7);
        transform.rotation.z=a+time*.94;
        transform.scale.setScalar(spread*(.691+.239*sin(time*2+i))*(1-.37*equip));
        transform.updateMatrix();
        spark.setMatrixAt(i,transform.matrix);
      }
      spark.instanceMatrix.needsUpdate=true;
    }
    return {first,roll,reveal,equip,position,orientation,size};
  }
  // Display the real machine without manufacturing a drop, turning its
  // handle, or calling the prize/physics path. The owner controls its pose.
  if(finish!=='normal') {
    for(const o of [coin,prize,pocket,spark,halo,curtain]) o.visible=false;
    m.name='golden-gacha';
    if(finish==='golden') {
      // Warm the cabinet trim as a whole, leaving the coloured capsules.
      for(const o of m.children)if(o instanceof T.Mesh && !(o instanceof T.InstancedMesh) && o.material.vertexColors)
        o.material.color.setHex(0xffcf6b);
    } else {
      // Same positions and colours, with physical highlights instead of
      // instanced tint and the transparent glass shader on the CPU rasterizer.
      for(const batch of [pileBottom,pileTop,pileRing,...pileIcons])batch.visible=false;
      const shell=new T.SphereGeometry(radius,12,8);
      const bandMesh=new T.TorusGeometry(radius,.025,4,16).rotateX(pi/2);
      const glint=new T.SphereGeometry(.083,6,4);
      const paints=colors.map(color=>lacquer(color));
      for(const body of bodies){
        const g=group(m);
        g.position.copy(body.p);
        g.name='display-capsule';
        mesh(g,shell,paints[body.color]);
        mesh(g,bandMesh,silver).quaternion.copy(body.q);
        mesh(g,glint,white,-.16,.27,.37);
      }
      for(const sign of [-1,1]){
        const path=domeShape.slice(0,11).map(([r,y])=>new T.Vector3(sign*r,y,0));
        mesh(m,new T.TubeGeometry(new T.CatmullRomCurve3(path),20,.038,5),0xbcf5ff);
      }
    }
  }
  return {draw,knob,heap,cabinet:m};
}
