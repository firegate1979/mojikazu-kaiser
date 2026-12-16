import * as THREE from 'three';
import type { WorldId } from '../../game/worlds';
import { Paint, type Point } from '../RailArt';
import type { RailMotion, RailScene } from '../RailScene';
import { NightLamps } from './NightLamps';
import { nightPalette } from './NightPalette';

const {sin,cos,PI}=Math;
const turn=2*PI;
type Tick = (t:number)=>void;

// The diorama is hand-lit vertex art. Grade the mount's scenery materials
// once, before the rails, event toys, plates and characters are attached.
// Some moving parts are clones and share a material within this mount.
function dusk(world:THREE.Group) {
  const blue=new THREE.Color('#505f99'),rim=new THREE.Color('#95a7da');
  const indigo=new THREE.Color('#3b4390'),haze=new THREE.Color('#324680');
  const seen=new Set<THREE.Material>();
  world.traverse(o=>{
    if(!(o instanceof THREE.Mesh)) return;
    for(const mat of [o.material].flat()) {
      if(seen.has(mat) || !(mat.color instanceof THREE.Color)) continue;
      seen.add(mat);
      if(o.name==='dino-waking-egg'||o.name==='snow-aurora'||o.parent?.name==='moon-earth') continue;
      const lit=/^(head-|body-|upper-neck-|foot-|tail-|throat-|abyss-jelly|dino-egg-nest|skyrail-(gondola|turbine|waterfall|rocket)|volcano-live-flow)/.test(o.name);
      const sand=o.name==='desert-wind-ripples'||o.name==='toy-assembly-floor';
      mat.color.multiply(lit?rim:sand?indigo:o.name==='skyrail-cloud-sea'?haze:blue);
    }
  });
}

// Put the crescent and warm windows on the car body itself so they fold
// away with the car. The raised event star and the player's paint stay free.
export function starlightCar(body:THREE.Group) {
  const p=new Paint();
  for(let j=0;j<7;j++) for(const side of [-1,1]) {
    p.box(.81*side,1.09,.55+.52*j,.009,.18,.29,j%3?0xffdf82:0xfff7cd);
  }
  p.drum(0,1.727,1.33,.49,.49,.02,0x192649,24);
  p.drum(0,1.748,1.33,.406,.406,.008,0xffdc56,24);
  p.drum(.12,1.757,1.245,.32,.32,.008,0x192649,24);
  p.attach(body,'night-express-crescent');
}

function translucent(mesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>,opacity:number) {
  const m=mesh.material;
  m.transparent=true; m.depthWrite=false; m.blending=THREE.AdditiveBlending;
  m.opacity=opacity; m.forceSinglePass=true;
  mesh.raycast=()=>{};
}

// A paper shadow theatre fitted to the gear's centre. The gondolas and
// rim keep moving around it; the rabbit hops inside the lantern.
function theatre(root:THREE.Group,bulbs:NightLamps):Tick {
  const frame=new THREE.Group();
  frame.position.set(-8.15,10,10.25);
  frame.rotation.set(-.69,.17,0,'YXZ');
  root.add(frame);
  const stage=new Paint(), shadow=new Paint(), ink=0x2a1c46;
  function disc(p:Paint,x:number,y:number,z:number,w:number,h:number,color:number) {
    const pt=(a:number):Point=>[x+cos(a)*w,y+sin(a)*h,z];
    for(let j=0;j<24;j++) p.tri([x,y,z],pt(j*PI/12),pt((j+1)*PI/12),color);
  }
  disc(stage,0,0,0,2.33,2.33,0xa34150);
  disc(stage,0,0,.02,2.17,2.17,0xffe998);
  for(const side of [-1,1]) {
    const p=side===1?shadow:stage,x=side*.81,bunny=side===1;
    disc(p,x,-.77,.05,.6,.71,ink);
    disc(p,x,.08,.05,.65,.59,ink);
    for(const s of [-1,1]) {
      disc(p,x+s*(bunny?.25:.49),bunny?.95:.49,.05,bunny?.17:.25,bunny?.73:.24,ink);
      disc(p,x+s*.22,.11,.07,.069,.1,0xffcb82);
    }
    disc(p,x,-.12,.07,.092,.052,0xffcb82);
    disc(p,x-side*.53,-.56,.05,.28,.17,ink);
  }
  stage.attach(frame,'night-theatre');
  const rabbit=shadow.attach(frame,'night-paper-rabbit');
  for(let i=0;i<16;i++) bulbs.add(2.25*cos(i*PI/8),2.25*sin(i*PI/8),.08,'#ffbf5e',.55,.4*i,.56,frame);
  return t=>{rabbit.position.y=.31*sin(t*1.65)**2;};
}

function aurora(root:THREE.Group):Tick {
  const p=new Paint();
  // A rippling curtain above the glacier plus its reflection on the inlet.
  // Vary both height and depth, with an irregular fringe of vertical folds.
  for(const water of [false,true]) {
    const at=(j:number,u:number):Point=>water ?
      [-24+.46*j,.15,-2.9+sin(.31*j)+5.65*u+11.2] :
      [-22+.52*j,7.55+sin(.22*j)+u*(4.3+1.4*cos(j*.54)), -21.75+2.14*sin(.28*j)-.96*u];
    for(let j=0;j<80;j++) {
      p.band(at(j,0),at(j+1,0),at(j+1,.33),at(j,.33),0x256ebe,0x73ffcb);
      p.band(at(j,.33),at(j+1,.33),at(j+1,.72),at(j,.72),0x73ffcb,j%4?0x96a1ff:0xf38fff);
      p.band(at(j,.72),at(j+1,.72),at(j+1,1),at(j,1),0x8170e6,0x02051a);
    }
  }
  const wave=p.attach(root,'night-polar-curtains');
  translucent(wave,.48);
  return t=>{
    wave.position.x=.73*sin(t*.68);
    wave.position.z=.37*sin(t*.52);
    wave.material.opacity=.44+.08*sin(t*.79);
  };
}

function constellation(world:THREE.Group,root:THREE.Group,bulbs:NightLamps):Tick {
  const bells=world.getObjectsByProperty('name','abyss-jelly');
  const geo=new THREE.BufferGeometry(),attr=new THREE.BufferAttribute(new Float32Array(3*bells.length),3);
  geo.setAttribute('position',attr.setUsage(THREE.DynamicDrawUsage));
  const line=new THREE.Line(geo,new THREE.LineBasicMaterial({color:'#9eeaff',
    transparent:true,opacity:.62,depthWrite:false,toneMapped:false}));
  line.name='night-jelly-constellation'; line.frustumCulled=false; line.raycast=()=>{};
  root.add(line);
  bells.forEach((bell,i)=>{
    bulbs.add(0,1.39,0,i%2?'#63f6ff':'#ff98f4',1.98,i*1.16,.7,bell);
    for(const x of [-.36,.36]) bulbs.add(x,.98,.47,'#feffd4',.62,i*.55,0,bell);
  });
  const pos=new THREE.Vector3();
  return ()=>{
    bells.forEach((bell,i)=>{
      bell.localToWorld(pos.set(0,1.39,0));
      attr.setXYZ(i,pos.x,pos.y,pos.z);
    });
    attr.needsUpdate=true;
  };
}

// Native route samples, including the two *physical* fork tracks. No use
// of board cells or event flags: the night decorations cannot alter a roll.
export function installNight(world:THREE.Group,spec:RailScene,id:WorldId) {
  dusk(world);
  const bulbs=new NightLamps(),root=new THREE.Group();
  const {effect,light,accent}=nightPalette[id];
  root.name='night-'+effect;
  world.add(root);
  const {route}=spec;
  let animate:Tick|undefined;
  function offset(t:number,d:number,h:number,lane:'reward'|'thrill'|null=null):Point {
    const q=route.point(t,lane),v=route.tangent(t,lane).setY(0).normalize();
    return [q.x-d*v.z,q.y+h,q.z+d*v.x];
  }
  for(const lane of ['reward','thrill'] as const) {
    for(let j=0;j<=36;j++) {
      if(lane==='thrill'&&(j<=10||j>=16)) continue;
      for(const s of [-1,1]) {
        const spot=offset(j*.5,s*1.06,.085,lane);
        bulbs.add(...spot,j%4?light:'#ffe8a2',j%4?.56:.79,j*.59,.22);
      }
    }
  }

  // Small four-point star reflections just beyond each bank. A fixed
  // spatial pattern, not camera-relative noise or a reroll on remount.
  for(let j=0;j<42;j++) {
    const d=(j%2?1:-1)*(4.4+5.4*sin(j*2.2)**2);
    const point=offset(.38+.406*j,d,.51+1.7*cos(4.9*j));
    bulbs.add(...point,j%4?light:'#ffe28a',.49+.21*cos(j),j*.79,.79,undefined,true);
  }

  switch(id) {
    case 'ocean':
      // Shallow swirls follow the tidal channels; islands hide the rest.
      for(let k=0;k<47;k++) for(let j=0;j<11;j++) {
        const a=k*2.4+j*.49,r=.46+.155*j;
        bulbs.add(23*cos(1.7*k)+r*cos(a),.085,18*sin(3.79*k)+r*sin(a),
          j%3?light:accent,.39+.29*cos(j*1.7)**2,k+j*.49,.7);
      }
      for(let i=0;i<6;i++) bulbs.add(7.52+.6*cos(i*PI/3),5.72,-16.26+.6*sin(i*PI/3),'#ffda67',2.14,i,.88);
      break;

    case 'dino': {
      const shell=world.getObjectByName('dino-waking-egg');
      if(shell) bulbs.add(0,1.24,0,accent,1.67,0,.6,shell,true);
      for(const [x,y,z] of [[23.48,6.47,6.2],[24.86,6.67,6.06],[-.94,9.28,-28.39]]) {
        bulbs.add(x,y,z,light,1.52,x,.45);
        for(let j=0;j<7;j++) {
          bulbs.add(x+.81*cos(j*.9),y-.69+.21*sin(3*j),z+.81*sin(j*.9),accent,.51,j*.9,.71);
        }
      }
      break;
    }

    case 'volcano':
      // Progressively brighter steam beads lift out of the actual lamps.
      for(const t of [3.22,4.81,5.78,6.36,7.21,8.64,11.43,13.74,16.61,17.51]) {
        const [x,y,z]=offset(t,t<8?-1.54:1.52,.89);
        bulbs.add(x,y,z,t>5&&t<8?'#68fff8':light,1.52,t);
        for(let j=1;j<6;j++) bulbs.add(x+.18*sin(t+j),y+.34*j,z+.082*j,accent,.38+.08*j,t+.73*j,1);
      }
      break;

    case 'abyss': animate=constellation(world,root,bulbs); break;
    case 'toy': animate=theatre(root,bulbs); break;
    case 'city': {
      // The handoff starts in the clock tower, then crosses the facade
      // window by window and travels out into the office blocks.
      const panes=new Paint();
      for(const s of [-1,1]) {
        for(let i=0;i<3;i++) {
          const x=-18.7+s*(1.4+.65*i);
          panes.box(x,1.39,13.1,.317,.61,2.478,0xd48a43);
          bulbs.add(x,1.72,14.38,light,1.24,.78*s*(i+1),.94);
        }
        for(let i=0;i<6;i++) {
          const a=i*PI/6;
          bulbs.add(-18.7+s*.674*cos(a),3.73+s*.674*sin(a),14.46,light,.53,.52*i+(s<0?PI:0),.79);
        }
      }
      panes.attach(root,'night-clock-windows');
      bulbs.add(-18.7,6.42,13.1,accent,1.7,0,.26,undefined,true);
      for(const side of [-1,1]) {
        bulbs.add(-18.7+side*3.26,1.75,13.1,light,1.42,side*2.9,.86);
        for(let j=0;j<10;j++) {
          const a=j*PI/5;
          bulbs.add(-18.7+side*1.087,3.73+.66*cos(a),13.1+.66*sin(a),light,.48,.59*j,.36);
        }
      }
      for(const [x,z] of [[-8.67,5.8],[-8.56,9.55],[-8.37,13.13],[8.58,-3.62],[16.37,-2.92],
        [21.04,7.23],[24.18,7.93],[20.96,12.04],[-26.1,16],[-25.9,20.31],[-22.35,21.78],[-17.82,22.68]]) {
        for(const dx of [-.24,.24]) bulbs.add(x+.47+dx,1.61,z+1.08,light,1.16,.62*z,.62);
      }
      for(const [x,z,n] of [[-25.8,13.31,5],[-29.66,12.96,8],[-23.89,3.66,7],[-19.5,-.11,5],
        [-15.75,3.03,4],[-8.48,.92,5],[22.68,-1,5],[27.1,.91,8],[31.3,2.01,5]]) {
        for(let j=0;j<n;j++) for(const dx of [-1.05,-.36,.36,1.05]) {
          bulbs.add(x+dx,2.41+.85*j,z,j%3?light:accent,1.07,.34*x+.55*j+.66*dx,.92);
        }
      }
      break;
    }

    case 'desert': {
      const columns=new Paint();
      for(const side of [-1,1]) for(let i=0;i<3;i++) {
        const x=10.85+side*3.5,z=2.18+i*3.84,h=[2.24,2.7,1.91][i],y=h+.33+(.26+.092*h)*1.26;
        const color=side>0?accent:light;
        columns.drum(x,y,z,.22,.048,5.51,side>0?0x7dfff5:0xffbf53);
        bulbs.add(x,y,z,color,1.9,i);
        for(let j=1;j<=10;j++) bulbs.add(x,y+.55*j,z,color,1.11-.037*j,.69*j+i,1);
      }
      const rays=columns.attach(root,'night-obelisk-beams');
      translucent(rays,.28);
      animate=t=>{rays.material.opacity=.25+.085*cos(.96*t);};
      break;
    }

    case 'snow': animate=aurora(root); break;
    case 'skyrail': {
      const ship=world.getObjectByName('skyrail-airship');
      if(ship) {
        // Local anchors orbit with the airship including its yaw and bob.
        for(let j=-4;j<=4;j++) {
          const r=.14+1.63*Math.sqrt(1-(j/4.86)**2);
          bulbs.add(j,r,0,light,1.04,.61*j,.82,ship);
          for(const side of [-1,1]) bulbs.add(j,.21,r*side,side>0?accent:light,.79,.61*j,.33,ship);
        }
        bulbs.add(4.93,0,0,'#ffeda8',1.49,0,0,ship,true);
        bulbs.add(-4.93,2.18,0,accent,1.36,0,.48,ship);
      }
      break;
    }

    case 'space':
      // A shooting-star head and a tapering tail run along each curved
      // flight path, below the train and above the distant star field.
      for(let k=0;k<13;k++) for(let j=0;j<25;j++) {
        const u=j/24,x=-27+40*((k*17)%13)/13+10*u,z=-21+3.63*k-3.8*u+1.42*sin(PI*u);
        bulbs.add(x,-1.8-.91*cos(k),z,k%2?light:accent,.245+u*u*(j===24?1.15:.36),.24*j+k,.86,undefined,j===24);
      }
      break;

    case 'moon': {
      const rover=world.getObjectByName('moon-rover'), dome=world.getObjectByName('moon-dome');
      if(rover) for(const side of [-1,1]) bulbs.add(.63*side,1,1.60,accent,1.12,0,.3,rover);
      if(dome) bulbs.add(0,3.08,3.63,light,1.68,0,.51,dome,true);
      const earth=world.getObjectByName('moon-earth'), dish=world.getObjectByName('moon-dish');
      if(earth && dish) {
        const target=dish.localToWorld(new THREE.Vector3(0,2.88,0));
        const a=earth.getWorldPosition(new THREE.Vector3());
        const radius=earth.getWorldScale(new THREE.Vector3()).x;
        const delta=target.clone().sub(a),axis=delta.clone().normalize();
        const side=axis.clone().cross(new THREE.Vector3(0,1,0)).normalize();
        const up=side.clone().cross(axis),p=new THREE.Vector3();
        for(let j=0;j<3;j++) {
          // Returning wavefronts narrow from the limb of Earth to the dish.
          const u=j/3, distance=radius+(delta.length()-radius)*u;
          for(let i=-7;i<=7;i++) {
            const arc=i*.17,r=2.1*(1-.88*u);
            p.copy(a).addScaledVector(axis,distance).addScaledVector(side,r*sin(arc)).addScaledVector(up,r*cos(arc));
            bulbs.add(p.x,p.y,p.z,light,.83,j*1.52,.91);
          }
        }
        bulbs.add(target.x,target.y,target.z,accent,2.14,4.56,.8,undefined,true);
        for(let i=0;i<18;i++) {
          const a=i*turn/18;
          bulbs.add(2.4*cos(a),1.12,2.4*sin(a),accent,.71,4.56,.8,dish);
        }
        for(let i=0;i<48;i++) {
          const a=i*turn/48;
          bulbs.add(1.02*cos(a),1.02*sin(a),.09,light,1.06,a,.73,earth);
        }
      }
      break;
    }
  }

  const lightFrame=bulbs.attach(root);
  return (time:number,motion:Readonly<RailMotion>)=>{
    const t=motion.reduced||motion.question?0:time;
    animate?.(t);
    lightFrame(t,motion.position);
  };
}
