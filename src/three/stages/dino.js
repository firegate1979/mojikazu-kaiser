import * as THREE from 'three';
import { PI, TAU, col, clamp, inst, merged, part, seg } from './core.js';
import { add, std, ambient } from './shared.js';

// A three-toed impression in the actual terrain. The shallow relief stays
// below the dash plane; the horizon uses only the outermost grid cells.
function clearing(root, compact) {
  const n = compact ? 72 : 96;
  const geo = new THREE.PlaneGeometry(31, 31, n, n).rotateX(-PI / 2);
  const p = geo.attributes.position;
  const colors = new Float32Array(3 * p.count);
  const leaf = new Float32Array(p.count);
  const grass = col('#559148'), soil = col('#d5ae71'), rim = col('#ffe6a3'), mud = col('#905535');
  const tint = new THREE.Color();
  const extend = v => Math.abs(v) > 15 ? v * 12 : v * (0.65 + 0.025 * Math.abs(v));
  for (let i = 0; i < p.count; i++) {
    const x = extend(p.getX(i)), z = extend(p.getZ(i)) - 3;
    const u = x - 1.4, v = z + 1.3;
    const a = u * 0.94 - v * 0.34, b = u * 0.34 + v * 0.94;
    const toe = Math.abs(a);
    const d = Math.min(Math.hypot(a/3.47, b/2.65), Math.hypot(a/1.46, (b+3.23)/3.1),
      Math.hypot((toe + b*0.58 - 1.48)/1.51, (b+2.12)/2.35));
    const edge = seg(d, 0.76, 1.08);
    p.setXYZ(i, x, -0.29 * (1-edge), z);
    const patch = Math.cos(x*1.4 + z*0.68) + 0.65*Math.sin(z*1.7 - x);
    const fade = seg(Math.hypot(x, (z+3)*0.79) + patch, 6.5, 12.8);
    leaf[i] = fade;
    tint.copy(soil).lerp(grass, fade).lerp(rim, clamp(1-Math.abs(d-1.07)*6, 0, 1))
      .lerp(mud, 1-edge).multiplyScalar(0.96 + patch*0.057);
    tint.toArray(colors, 3*i);
  }
  // The CPU path reads flat material colors, not vertex colors. Split the
  // original indices instead of laying another decal on the play surface.
  // All three draws share positions/normals. GPU color = base * local tint.
  geo.computeVertexNormals();
  const sets = [[],[],[]], idx = geo.index;
  for (let i=0;i<idx.count;i+=3) {
    const a = idx.getX(i), b = idx.getX(i+1), d = idx.getX(i+2);
    const inset = p.getY(a)+p.getY(b)+p.getY(d)<-0.29;
    const verge = leaf[a]+leaf[b]+leaf[d]>1.86;
    sets[inset ? 0 : verge ? 2 : 1].push(a,b,d);
  }
  sets.forEach((indices,i) => {
    const base = [mud,soil,grass][i];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',p);
    g.setAttribute('normal',geo.attributes.normal);
    g.setIndex(indices);
    const paint = new Float32Array(colors.length);
    for(const j of indices) {
      paint[3*j] = colors[3*j]/base.r;
      paint[3*j+1] = colors[3*j+1]/base.g;
      paint[3*j+2] = colors[3*j+2]/base.b;
    }
    g.setAttribute('color',new THREE.BufferAttribute(paint,3));
    const floor = add(root,g,std({color:base,roughness:1,vertexColors:true}));
    floor.receiveShadow = true;
    floor.name = ['dino-footprint','dino-soil','dino-meadow'][i];
  });
}

// A complete rosette in one instance, with alternating cut leaflets and
// arched midribs. The same geometry is used in both rings of the valley.
function rosette() {
  const pos = [], colors = [];
  const face = (a,b,c,tint) => {
    pos.push(...a,...b,...c);
    for (let j=0;j<3;j++) colors.push(tint.r,tint.g,tint.b);
  };
  for (let j=0;j<7;j++) {
    const angle = j * TAU/7, x = Math.cos(angle), z = Math.sin(angle);
    const reach = j%2 ? 0.69 : 1.1, rise = j%2 ? 1.32 : 0.94;
    const at = (u,w=0) => [x*u*reach-z*w, rise*(2*u-1.22*u*u)-Math.abs(w)*0.4, z*u*reach+x*w];
    const shade = col(j%2 ? '#59ae48' : '#2a8c5d');
    for (let i=0;i<6;i++) {
      const u = i/6;
      const v = (i+1)/6;
      const tint = shade.clone().lerp(col('#d1e963'), u*u);
      for (const side of [-1,1]) {
        const width = side*(0.07+0.15*Math.sin(PI*v));
        face(at(u), at(u+0.19, width), at(v), tint);
        face(at(u+0.11,width*0.33), at(v+0.12,width*0.89), at(v), tint);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

function ruins(root) {
  const blocks = [];
  const box = (x,y,z,w,h,d,ink,tilt=0) =>
    blocks.push(part(new THREE.BoxGeometry(w,h,d),ink,[x,y,z],[0,0,tilt]));
  for (let i=0;i<6;i++) {
    const size = i===0 || i===5 ? 3.5 : 2.84;
    box(0,0.94+1.88*i,0,size,1.82,size,i%2 ? '#ac956c' : '#cbbd90');
    box(0,1.82+1.88*i,0,size+0.06,0.19,size+0.06,'#667158');
  }
  // The same honey-coloured inset and leafy lintel as the railway gate.
  box(0,8.36,1.5,1.58,1.58,0.3,'#504735',PI/4);
  box(0,8.36,1.71,1.18,1.18,0.23,'#ffbd47',PI/4);
  box(0,8.36,1.85,0.57,0.57,0.27,'#955236',PI/4);
  box(0,11.43,0,3.74,0.46,3.75,'#528846');
  for (const side of [-1,1]) {
    for (let i=0;i<7;i++) box(side*(1.32+0.22*Math.sin(i)),11-i*0.59,1.8,
      0.39,0.85,0.26,i%2 ? '#398447' : '#76b844',side*(i%2 ? 0.4 : -0.4));
  }
  const pillars = [[-24,-26,0.73],[-19,-27,0.43],[-8,-36,0.83],[7,-29,1.09],[14,-27,0.67],
    [-21,-7,1.1],[21,-5,0.89],[21,6,0.44],[-22,3,0.62],[1,35,0.9],[-10,35,0.64]];
  inst(merged(blocks),std({vertexColors:true,color:'#dccfa5',roughness:0.97}),
    pillars.map(([x,z,s],i)=>({p:[x,0,z],s,r:[0,Math.atan2(-x,-z),i%2 ? -0.06 : 0.035]})),root).name = 'dino-ruins';
}

// Distant keeper of the valley. A continuous tapered neck against the sky,
// not a second target. No timer, animation mixer or extra render pass.
function keeper(root) {
  const hue = '#5e9385';
  const parts = [];
  const bulb = (x,y,z,w,h,d,color=hue) =>
    parts.push(part(new THREE.SphereGeometry(1,10,7),color,[x,y,z],[0,0,0],[w,h,d]));
  bulb(-7,4,0,9,5.8,4.5);
  const knots = [[-4,4,4.8],[0,8,3.14],[1.3,13,2.23],[1.8,18,1.67],[3,21,1.51],[5,22,1.59]];
  for (let i=1;i<knots.length;i++) {
    const [x,y,r] = knots[i-1], [u,v,s] = knots[i];
    parts.push(part(new THREE.CylinderGeometry(s,r,Math.hypot(u-x,v-y),10), hue,
      [(x+u)/2,(y+v)/2,0],[0,0,-Math.atan2(u-x,v-y)]));
    bulb(u,v,0,s,s,s);
  }
  bulb(5.5,22.2,0,2.68,2.15,1.96);
  bulb(7.43,21.75,0,2.54,1.38,1.67);
  bulb(5.5,22.6,1.91,0.35,0.41,0.15,'#ffdb82');
  for(let i=0;i<3;i++) bulb(3.98-i*1.18,24.19-i*1.16,0,0.56,0.89,0.7,'#ce8c36');
  const mat = std({color:'#4c9286',vertexColors:true,roughness:1});
  const parent = add(root,merged(parts),mat,[-43,0,-58],[0,-0.35,0],0.85);
  parent.name = 'dino-silhouette';
  const child = add(root,parent.geometry,mat,[-29,0,-52],[0,-0.35,0],0.6);
  child.name = 'dino-calf';
  return {parent,child};
}

// The film camera faces the other way, so contact shadows live in scene
// coordinates, independent of that half-turn. No texture or offscreen canvas.
function feet(scene) {
  const geo = new THREE.CircleGeometry(1,24);
  const color = Array.from({length:geo.attributes.position.count},(_,i)=>[1,1,1,i ? 0 : 0.55]);
  geo.setAttribute('color',new THREE.Float32BufferAttribute(color.flat(),4));
  const mat = new THREE.MeshBasicMaterial({color:'#392712',vertexColors:true,transparent:true,depthWrite:false});
  const a = add(scene,geo,mat,[0,0,0],[-PI/2,0,0]);
  const b = add(scene,geo,mat,[0,0,0],[-PI/2,0,0]);
  return ({kaiser,kaiju}) => {
    a.position.copy(kaiser).setY(0.014);
    b.position.copy(kaiju).setY(0.014);
    a.scale.setScalar(1.91 / (1+kaiser.y*0.09));
    b.scale.setScalar(2.96);
    b.visible = Math.abs(kaiju.x)<30;
  };
}

function blossoms(root,rnd) {
  const buds = [], spots = [];
  const bud = (p,s,c,angle=0) => buds.push(part(new THREE.IcosahedronGeometry(1),c,p,[0,angle,0],s));
  for(let i=0;i<5;i++) {
    const u = TAU*i/5;
    bud([0.26*Math.cos(u),0.28,0.26*Math.sin(u)],[0.32,0.17,0.23],i%2?'#ff945b':'#ffc550',-u);
  }
  bud([0,0.43,0],[0.27,0.2,0.27],'#ffeb75');
  for(const side of [-1,1]) bud([side*0.52,0.14,0],[0.62,0.24,0.34],'#6bb44e');
  for(let i=0;i<40;i++) {
    const a = TAU*i/40;
    if(Math.sin(a)>0.61) continue;
    const r = 11+rnd()*4;
    spots.push({p:[r*Math.cos(a),0,r*1.16*Math.sin(a)-3],s:0.56+rnd()*0.79,r:[0,i,0]});
  }
  inst(merged(buds),std({vertexColors:true,color:'#ffefae',roughness:1}),spots,root).name='dino-blossoms';
}

export function dino(c) {
  const {root,U,rnd,compact,reduced,fx,puffs,shards} = c;
  clearing(root,compact);
  const ridges = [], fronds = [], mounds = [];
  for(let i=0;i<33;i++) {
    const a = TAU*i/33, width = 12+17*rnd();
    const h = 8+14*rnd();
    ridges.push({p:[Math.cos(a)*111,h*0.36,Math.sin(a)*111],r:[0,a,0],
      s:[width,h,width],c:i%2 ? '#357065' : '#428f73'});
  }
  inst(new THREE.DodecahedronGeometry(1),std({color:'#a8cfbe',flatShading:true}),ridges,root);
  for (const layer of [0,1]) {
    const count = layer ? 30 : 21;
    for(let i=0;i<count;i++) {
      const a = TAU*i/count, r = (layer ? 35 : 20)+rnd()*3;
      const x = Math.cos(a)*r, z = Math.sin(a)*r*1.14-3;
      const w = layer ? 5+rnd()*5 : 2+rnd()*2;
      // Keep the moving camera clear when looking back across the field.
      if (z>0 && Math.abs(x)<15) continue;
      if (layer || i%2) mounds.push({p:[x,-0.3,z],s:[w*1.25,w*0.68,w],
        r:[0,a,0],c:i%2 ? '#378354' : '#297761'});
      fronds.push({p:[x,(layer || i%2) ? w*0.42 : 0,z],r:[0,i,0],s:w*(layer ? 0.68 : 1)});
    }
  }
  inst(new THREE.IcosahedronGeometry(1,1),std({color:'#a4ddb1',flatShading:true}),mounds,root);
  inst(rosette(),std({color:'#a3f699',vertexColors:true,side:THREE.DoubleSide,roughness:1}),fronds,root).name = 'dino-fern-valley';
  ruins(root);
  blossoms(root,rnd);
  const shadows = feet(c.scene);
  const {parent,child} = keeper(root);
  if(!compact) ambient(root,U,{n:125,box:[48,16,48],vel:[0.54,0.24,-0.16],color:'#ffeda1',k:1.8,size:0.16,additive:true},rnd);
  return {
    update(t,dt,actors) {
      shadows(actors);
      parent.rotation.z = 0.032*Math.sin(t*0.72);
      child.rotation.z = 0.055*Math.sin(t*1.11);
    },
    impact(p,power,kind) {
      if (!reduced) {
        if (puffs) puffs.emit(p,Math.ceil(9*power),['#e5bd75','#b8d964'],{ring:true,speed:4,up:1.2,size:1.6,life:0.94});
        if (shards && kind==='fall') shards.emit(p.clone().setY(0.2),7,{speed:5,up:4,life:0.81,size:0.68,floor:0.1});
        fx?.emit(p,17,['#f9dc68','#8bdd6b','#ffae82'],{speed:3,up:2,life:0.73});
      }
      return kind==='fall' ? 'ずしーん！' : 'とんっ！';
    },
    wake(p) {
      if (puffs && !reduced) puffs.emit(p,2,['#e3d48c','#eff67b'],{speed:1.3,size:0.83,life:0.38});
    },
  };
}
