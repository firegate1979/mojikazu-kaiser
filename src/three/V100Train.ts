import * as THREE from 'three';
import { liveryPaint as lines, luster, type Robot } from '../game/parts';
import { cyl, ext, grp, mesh, PI, TAU, type XYZ } from './geometry';

type Paint = Record<'main'|'accent'|'shell'|'dark'|'gold'|'gem'|'steel',THREE.Material>;




export const tones = ['#fbb635', '#00e9bb', '#57cfff', '#ff5d79', '#ffe068', '#67ff9f', '#ff873d', '#c187ff',
  '#f44ea7','#69e466','#35ceff','#ff7c37','#d1a3ff'];
const lacquer=(color:string, grade:number) => new THREE.MeshStandardMaterial({
  color, metalness:.29+.08*grade, roughness:.44-.071*grade,
  emissive:color, emissiveIntensity:.13+(grade-1)*.125,
});

// Geometry and stripes share the very same radius profile, including the
// blunt engine and the swept rocket. Both halves keep their original hinges.
const lengths=[0,.5,1.2,1.9,2.48,2.92,3.2];
const radii=[
  [.74,.72,.64,.50,.34,.18,0],       // liner
  [.74,.75,.75,.73,.62,.42,0],       // whale
  [.74,.69,.53,.35,.19,.096,0],      // needle
  [.74,.69,.61,.61,.61,.58,0],       // boiler
  [.74,.74,.67,.48,.24,.22,0],       // falcon
  [.74,.73,.70,.68,.53,.33,0],       // rocket
];
export function noseProfile(id=0) {
  return radii[id].map((r,i)=>[r,lengths[i]*(id===3?.83:1)]);
}

// The miniature train brooch in the capsule is also worn on the chest.
// Alternating a pair keeps the central emblem readable even at phone size.
export function trainPin(chest:THREE.Group, m:Paint, robot:Robot, slot:'nose'|'livery') {
  const s=slot==='nose'?1:-1;
  const id=robot[slot]??0;
  const pin=grp(chest,[s*.353,.42,-.432],[-.18,s*.17,0],'brooch-'+slot+'-'+id);
  pin.scale.setScalar(.24);
  const grade=luster(robot,slot);
  const base=slot==='nose'?lacquer(tones[id+3],grade):lacquer(lines[id][0],grade);
  const trim=slot==='nose'?m.shell:lacquer(lines[id][1],grade);
  const profile=noseProfile(slot==='nose'?id:0).map(([r,length])=>[-.19-length*.129,r*.505-.173]);
  const outline=[[.58,-.19],[.58,.19],...profile];
  mesh(ext(outline,.17,.017,1),base,pin);
  for(const z of [-.105,.105]) {
    mesh(new THREE.BoxGeometry(.92,.061,.02),trim,pin,[.11,-.113,z]);
    for(const x of [-.148,.135,.4])
      mesh(ext([[-.064,-.037],[-.041,.063],[.077,.063],[.077,-.037]],.012,.005,1),m.dark,pin,[x,.047,z]);
  }
  if(slot==='nose' && id===3) mesh(cyl(.084,.057,.17,8),m.gold,pin,[-.39,.243,0]);
  if(slot==='nose' && (id===4||id===5))
    mesh(ext([[.27,.16],[.59,.37],[.53,.16]],.082),m.shell,pin);
  if(slot==='livery' && id) pattern(pin,id,trim,[.1,-.11,-.126],[0,0,0],.27);
  for(const x of [-.237,.326]) mesh(cyl(.09,.09,.205,12),m.steel,pin,[x,-.186,0],[PI/2,0,0]);
  mesh(new THREE.SphereGeometry(.054,8,6),m.gem,pin,[profile[5][0],profile[5][1],0]);
  return pin;
}

function pattern(g:THREE.Group, id:number, ink:THREE.Material, at:XYZ, rotation:XYZ, amplitude:number) {
  // One stamped medal per motif, baked into the same local plane as the band.
  const stamp=(pts:number[][])=>{
    const geo=ext(pts,.019,0);
    geo.scale(amplitude,amplitude,1);
    mesh(geo,ink,g,at,rotation);
  };
  if(id===1) {
    for(const [x,y] of [[-.13,.073],[.02,-.071],[.17,.073]])
      stamp([[x-.07,y-.07],[x+.07,y-.07],[x+.07,y+.07],[x-.07,y+.07]]);
  } else if(id===2) {
    stamp([[-.28,-.076],[-.11,.14],[.07,.024],[.28,.14],[.104,-.12],[-.102,-.024]]);
  } else if(id===3) {
    stamp([[-.08,-.176],[-.092,-.014],[-.2,.12],[-.048,.059],[0,.215],[.063,.056],[.216,.12],[.099,-.025],[.08,-.172]]);
  } else if(id===4) {
    stamp([[-.328,-.15],[-.11,.126],[.04,.19],[-.04,.037],[.294,.154],[.103,-.079],[.02,-.138]]);
  } else {
    stamp(Array.from({length:10},(_,i)=>{
      const angle=i*TAU/10,r=i%2?.093:.212;
      return [r*Math.sin(angle),r*Math.cos(angle)];
    }));
  }
}

export function trainLivery(body:THREE.Group, m:Paint, robot:Robot) {
  const id=robot.livery??0;
  const grade=luster(robot,'livery');
  const band=id ? lacquer(lines[id][0],grade) : m.main;
  const ink=id ? lacquer(lines[id][1],grade) : m.accent;
  for(const sign of [-1,1]) {
    mesh(new THREE.BoxGeometry(.193,.048,4.09),band,body,[sign*.294,1.723,2.1]);
    for(let i=0;i<3;i++) {
      if(id) pattern(body,id,ink,[sign*.828,.556,.48+1.52*i],[0,sign*PI/2,0],.86);
    }
  }
  if(id) for (const z of [.42,1.08,1.74,3.25,3.88]) pattern(body,id,ink,[0,1.754,z],[-PI/2,0,0],1.12);
  for(let i=1;i<grade;i++) pattern(body,5,m.gem,[0,1.76,2.01+i*.21],[-PI/2,0,0],.46);
  return {band,ink};
}

export function noseDetails(p:THREE.Group, m:Paint, robot:Robot, s:number) {
  const id=robot.nose??0;
  const grade=luster(robot,'nose');
  const tint=lacquer(tones[id+3],grade);
  const [r,z]=noseProfile(id)[4];
  mesh(new THREE.SphereGeometry(.084,10,7),m.gem,p,[s*r*.864,.95-r*.49,-z],undefined,[1,.84,1.24]);
  if(id===1) {
    mesh(new THREE.SphereGeometry(.186,10,7),m.dark,p,[s*.58,1.12,-2.36]);
    mesh(new THREE.SphereGeometry(.071,10,7),m.shell,p,[s*.698,1.182,-2.469]);
    mesh(ext([[-.3,0],[.27,.09],[.46,.35],[.13,.25]],.095),tint,p,[s*.69,.89,-1.69],[0,s*PI/2,0]);
  } else if(id===2) {
    mesh(ext([[-.54,-.09],[.58,.03],[.42,.18],[-.46,.05]],.12),tint,p,[s*.37,1.08,-1.94],[0,-PI/2,s*.056]);
  } else if(id===3) {
    mesh(cyl(.18,.132,.425,10),tint,p,[s*.198,1.642,-1.91]);
    mesh(cyl(.21,.205,.13,10),m.gold,p,[s*.198,1.846,-1.91]);
    mesh(new THREE.BoxGeometry(.52,.157,.13),tint,p,[s*.257,.462,-2.49]);
  } else if(id===4) {
    mesh(ext([[-.8,-.206],[.63,.324],[.4,.045],[.81,.087],[.23,-.157]],.112),
      tint,p,[s*.572,1.02,-1.39],[0,-PI/2,0]);
  } else if(id===5) {
    mesh(cyl(.148,.049,1.12,10),tint,p,[s*.65,.977,-1.827],[PI/2,0,0]);
    mesh(new THREE.SphereGeometry(.138,8,5),m.gem,p,[s*.65,.977,-1.25]);
    mesh(ext([[-.32,-.055],[.37,-.055],[.12,.542]],.09),m.gold,p,[s*.488,1.244,-1.55],[0,-PI/2,0]);
  }
  for(let i=1;i<grade;i++) {
    const [radius,along]=noseProfile(id)[i+1];
    mesh(new THREE.OctahedronGeometry(.084),m.gold,p,[s*radius*.36,.95+radius*.92,-along]);
  }
}

// While folded, the hero's five hardpoints become roof running lights and
// the backlight becomes the tail pair. No full-size gear obscures a tile.
export function roofLights(body:THREE.Group, robot:Robot) {
  const sockets=['head','shoulder','wing','weapon','shield','aura'] as const;
  sockets.forEach((slot,i)=>{
    const id=robot[slot]??0;
    const star=luster(robot,slot);
    const glass=lacquer(tones[id],star);
    const r=.068+.016*star;
    const z=[.265,.84,1.4,2.03,3.24,3.9][i];
    for(const s of [-1,1])
      mesh(cyl(r,r*1.22,.066+id*.006,4+(id%5)),glass,body,[s*.303,1.754,z],[0,id*.3,0]);
  });
}
