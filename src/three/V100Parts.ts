import * as THREE from 'three';
import { luster, type Category, type Robot } from '../game/parts';
import { cyl, ext, grp, mesh, mir, PI, TAU, type XYZ } from './geometry';
import { trainPin } from './V100Train';

type Mount = THREE.Group;
type Coats = Record<'main'|'shell'|'steel'|'gold'|'gem'|'dark'|'accent'|'eye'|'frame', THREE.Material>;
const sides = [-1,1] as const;
const disc = (parent:Mount, mat:THREE.Material, radius:number, at:XYZ, edges=16) =>
  mesh(cyl(radius,radius,.036,edges),mat,parent,at,[PI/2,0,0]);
const plate = (parent:Mount, mat:THREE.Material, points:number[][], z=0, thickness=.06, bevel=.008) =>
  mesh(ext(points,thickness,bevel,1),mat,parent,[0,0,z]);

// Clear silhouettes are more legible than etched details in the mission strip.
// The same meshes go to the capsule via the live rig's attachment groups.
export function helmet(g:Mount, m:Coats, id:number) {
  if (id === 9) {
    for (const s of sides) {
      plate(g,m.main,mir([[0,.02],[.06,.17],[.32,.27],[.28,.12],[.16,.04]],s));
      plate(g,m.gold,mir([[.01,.03],[.25,.19],[.12,.06]],s),-.04,.015,.003);
    }
    plate(g,m.eye,[[0,.12],[.06,.23],[0,.31],[-.06,.23]]);
  } else if (id === 10) {
    for (const s of sides) {
      const hood = grp(g,[s*.1,.046,0],[0,-s*.16,0]);
      plate(hood,m.main,mir([[-.09,0],[0,.16],[.26,.18],[.12,.05],[.1,-.09],[.01,-.095]],s));
      disc(hood,m.gold,.1,[s*.007,0,-.045]);
      disc(hood,m.dark,.082,[s*.007,0,-.066]);
      disc(hood,m.eye,.052,[s*.007,0,-.086]);
    }
  } else if (id === 11) {
    for (const s of sides) {
      plate(g,m.gold,mir([[0,.03],[.16,.3],[.16,.16],[.34,.27],[.19,.035],[.1,0]],s));
      plate(g,m.accent,mir([[0,.04],[.08,.2],[.03,.38],[.13,.23],[.095,.08]],s),-.04,.05);
    }
    mesh(new THREE.OctahedronGeometry(.083),m.gem,g,[0,.085,-.074]);
  } else {
    for (const s of sides) {
      const ear=grp(g,[s*.076,.055,.1],[.18,0,-s*.27]);
      plate(ear,m.shell,[[-.049,0],[-.081,.23],[-.04,.38],[.03,.42],[.081,.34],[.064,0]],0,.089);
      plate(ear,m.main,[[-.018,.03],[-.047,.23],[0,.35],[.039,.29],[.03,.07]],-.055,.02);
    }
    mesh(new THREE.TorusGeometry(.079,.023,6,19,PI*1.55),m.gold,g,[0,.07,-.032],[0,0,.7]);
  }
}

export function shoulders(g:Mount, m:Coats, id:number, s:number) {
  if (id === 0) return;
  const guard = grp(g,[s*.12,.03,-.332],[0,0,0],'shoulder-'+id);
  const ridge=(pts:number[][]) => plate(guard,m.main,mir(pts,s),.18,.32,.014);
  if (id === 1) {
    ridge([[-.1,0],[.15,.27],[.42,.36],[.32,.15],[.44,.13],[.09,-.11]]);
    plate(guard,m.gold,mir([[-.09,0],[.31,.27],[.17,.09],[.26,.07],[.06,-.06]],s),-.01);
  } else if (id === 2) {
    disc(guard,m.frame,.24,[0,0,-.013]);
    mesh(new THREE.TorusGeometry(.19,.036,6,16),m.gold,guard,[0,0,-.041]);
    for (let i=0;i<4;i++)
      mesh(new THREE.BoxGeometry(.36,.048,.045),m.steel,guard,[0,0,-.052],[0,0,i*PI/4]);
    disc(guard,m.gem,.082,[0,0,-.078],8);
  } else if (id === 3) {
    ridge([[-.17,.13],[-.13,.25],[.085,.31],[.28,.22],[.3,-.12],[.18,-.22],[-.1,-.13]]);
    const coil = Array.from({length:27},(_,i) => {
      const a=i*.45, r=.03+.017*i*.46;
      return new THREE.Vector3(s*r*Math.cos(a),r*Math.sin(a),-.045);
    });
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil),38,.032,5),m.shell,guard);
    disc(guard,m.gem,.061,[0,0,-.079]);
  } else if (id === 4) {
    ridge([[-.17,.17],[0,.42],[.07,.23],[.32,.48],[.29,.2],[.45,.26],[.23,-.12],[0,-.18]]);
    plate(guard,m.accent,mir([[-.1,.07],[.04,.21],[.08,.08],[.28,.3],[.22,.01],[.08,-.12]],s),-.018);
    mesh(new THREE.OctahedronGeometry(.11),m.gem,guard,[s*.083,.04,-.07]);
  } else {
    ridge([[-.15,.07],[.36,.34],[.24,.115],[.48,.09],[.19,-.08],[.23,-.24],[-.11,-.11]]);
    disc(guard,m.dark,.165,[0,0,-.014],10);
    mesh(new THREE.TorusGeometry(.147,.02,6,16),m.gold,guard,[0,0,-.056]);
    mesh(new THREE.OctahedronGeometry(.12),m.eye,guard,[0,0,-.09]);
  }
}

export function wings(g:Mount, m:Coats, id:number, s:number) {
  const feather=(pts:number[][], mat:THREE.Material, z=0) => plate(g,mat,mir(pts,s),z,.064,.012);
  if(id===9) {
    for(let i=0;i<3;i++) {
      const d=i*.43, x=1.29-i*.11;
      feather([[0,0],[.52,.5-d*.7],[x,.82-d],[x-.21,.36-d],[.52,.04-d*.43]],i===1?m.shell:m.main,.078*i);
      feather([[.18,0],[x-.14,.68-d],[.62,.19-d*.57]],m.gold,.078*i-.058);
    }
  } else if(id===10) {
    feather([[0,.18],[.48,.34],[1.28,.81],[1.54,.54],[1.02,-.03],[.78,-.59],[.23,-.19],[0,-.5]],m.main);
    feather([[.18,.09],[1.32,.63],[1.03,.08],[.63,-.07],[.75,-.39],[.29,-.12]],m.dark,-.065);
    for(let i=0;i<3;i++) feather([[.56+.16*i,.12+.07*i],[.61+.16*i,.05+.07*i],[.77+.16*i,.22+.07*i]],m.eye,-.125);
  } else if(id===11) {
    feather([[0,0],[.5,.61],[.51,.42],[1.33,.92],[1.14,.38],[1.51,.53],[1.1,-.04],[1.36,-.04],[.76,-.47],[.7,-.21],[.31,-.62]],m.accent);
    feather([[0,0],[1.16,.7],[.91,.17],[1.19,.23],[.81,-.23],[.62,-.15],[.38,-.4]],m.gold,-.063);
    feather([[.34,0],[.98,.4],[.65,-.1]],m.gem,-.129);
  } else {
    mesh(new THREE.TorusGeometry(.54,.064,7,32,PI*1.79),m.gold,g,[s*.78,.17,0],[0,0,s>0?.34:PI+.34]);
    for(let i=0;i<3;i++) {
      const d=i*.36;
      feather([[.05,0],[1.04,.7-d],[1.42,.77-d],[1,.39-d],[.44,.06-d*.4]],i===1?m.shell:m.main,-.08*i-.03);
    }
    mesh(new THREE.OctahedronGeometry(.16),m.eye,g,[s*.82,.155,-.22],undefined,[1,1.6,.7]);
  }
}

// Fantasy props reusing the four existing animation classes and effect anchors.
export function toyTool(holder:Mount, m:Coats, id:number) {
  mesh(cyl(.053,.065,.42,10),m.frame,holder);
  mesh(cyl(.13,.091,.12,10),m.gold,holder,[0,.21,0]);
  const base = grp(holder,[0,.28,0]);
  if (id===8) {
    plate(holder,m.main,[[0,.25],[.19,.67],[.185,1.26],[0,2.03],[-.185,1.26],[-.19,.67]]);
    for(const s of sides) {
      plate(holder,m.shell,mir([[0,.31],[.28,.39],[.36,.61],[.13,.52]],s),0,.12);
      for(const z of [-.05,.05]) plate(holder,m.eye,mir([[0,.3],[.06,1],[0,1.87]],s),z,.02,.002);
    }
    return {bladeBase:base,tip:grp(holder,[0,2.03,0])};
  }
  if (id===9) {
    mesh(cyl(.074,.083,1.52,10),m.main,holder,[0,.93,0]);
    for(const y of [.51,1.32]) mesh(cyl(.09,.09,.049,10),m.gold,holder,[0,y,0]);
    for(const s of sides) plate(holder,m.shell,mir([[0,1.44],[.18,1.71],[.27,2.09],[.08,1.84]],s));
    mesh(new THREE.OctahedronGeometry(.156),m.eye,holder,[0,1.95,0],undefined,[1,2.52,1]);
    return {bladeBase:grp(holder,[0,1.52,0]),tip:grp(holder,[0,2.35,0])};
  }
  if (id===10) {
    mesh(cyl(.19,.24,.25,10),m.main,base,[0,.13,0]);
    for(let i=0;i<5;i++) {
      const y=.35+i*.167, r=.26-i*.043;
      mesh(cyl(r-.08,r,.21,10),i%2?m.gold:m.accent,base,[0,y,0],[0,i*.33,0]);
    }
    for (let i=0;i<6;i++) {
      const a=i*TAU/6;
      mesh(new THREE.OctahedronGeometry(.094),m.gem,base,[.26*Math.cos(a),.19,.26*Math.sin(a)]);
    }
    return {spin:base,bladeBase:grp(holder,[0,.3,0]),tip:grp(holder,[0,1.4,0])};
  }
  mesh(cyl(.226,.14,.87,8),m.main,holder,[0,.68,0]);
  for (const y of [.38,.78,1.14])
    mesh(new THREE.TorusGeometry(.225,.034,6,16),m.gold,holder,[0,y,0],[PI/2,0,0]);
  for(const s of sides)
    plate(holder,m.shell,mir([[.16,.44],[.29,.61],[.34,1.33],[.23,1.18]],s),0,.14);
  mesh(new THREE.SphereGeometry(.21,12,9),m.eye,holder,[0,1.18,0]);
  const tip=grp(holder,[0,1.39,0]);
  return {bladeBase:grp(holder,[0,1.1,0]),tip,muzzles:[tip]};
}

export function guard(sg:Mount, m:Coats, id:number) {
  if(id===9) {
    plate(sg,m.main,[[0,-.51],[-.26,-.32],[-.36,.05],[-.3,.23],[.3,.23],[.36,.05],[.26,-.32]]);
    plate(sg,m.gold,[[-.37,.11],[-.29,.31],[-.05,.36],[.04,.49],[.07,.35],[.28,.29],[.37,.11]],.04,.12);
    for(const x of [-.15,0,.15]) mesh(new THREE.BoxGeometry(.047,.26,.07),m.shell,sg,[x,-.085,.05]);
  } else if(id===10) {
    for(let i=-2;i<=2;i++) {
      const fan=grp(sg,[0,-.28,0],[0,0,i*.38]);
      plate(fan,i%2?m.shell:m.main,[[-.05,0],[-.144,.56],[0,.7],[.144,.56],[.05,0]],.045*Math.abs(i));
    }
    mesh(new THREE.SphereGeometry(.14,12,8),m.gem,sg,[0,-.22,.105]);
  } else if(id===11) {
    for(let i=0;i<8;i++){
      const sun=grp(sg,[0,0,0],[0,0,i*TAU/8]);
      plate(sun,m.gold,[[-.12,.23],[0,.49],[.1,.22]]);
    }
    disc(sg,m.accent,.316,[0,0,.029]);
    disc(sg,m.gem,.181,[0,0,.068]);
  } else {
    plate(sg,m.dark,[[0,.49],[.36,.16],[.33,-.19],[0,-.48],[-.33,-.19],[-.36,.16]]);
    mesh(new THREE.TorusGeometry(.314,.068,7,24,PI*1.51),m.gold,sg,[0,0,.068],[0,0,.77]);
    for(const s of sides) mesh(new THREE.OctahedronGeometry(.079),m.eye,sg,[s*.104,s*.092,.072],undefined,[1,1.48,.68]);
  }
}

const glintColors=['','','#94fcff','#ffca44','#ff8edb'];
export function glints(g:Mount, robot:Robot, slot:Category, at:XYZ, size=.036) {
  const stars=luster(robot,slot);
  if(stars<2) return;
  const row=grp(g,at,undefined,'polish-'+slot);
  row.userData.stars=stars;
  const lamp=new THREE.MeshBasicMaterial({color:new THREE.Color(glintColors[stars]).multiplyScalar(1.6)});
  for(let i=0;i<stars-1;i++)
    mesh(new THREE.OctahedronGeometry(size),lamp,row,[(i-(stars-2)/2)*size*2.6,0,0],undefined,[1,1.5,.95],false);
}

export function garment(chest:Mount, m:Coats, robot:Robot) {
  const nose=trainPin(chest,m,robot,'nose');
  const livery=trainPin(chest,m,robot,'livery');
  const id=robot.aura??0;
  const aura=grp(chest,[0,.245,id ? .65 : -.402],undefined,'aura-'+id);
  const stars=luster(robot,'aura');
  const colors=['#68eeff','#affeea','#bdff5e','#58dfff','#ffa330','#e1aaff'];
  const glow=new THREE.MeshBasicMaterial({color:new THREE.Color(colors[id]).multiplyScalar(1.04+.22*stars)});
  if (!id) {
    mesh(new THREE.TorusGeometry(.219,.012,5,12),glow,aura);
  } else {
    // A back-plane halo cannot block the face, emblem, or the target cue.
    const arcs=id===1 ? 3 : id===3 ? 0 : id===5 ? 2 : 1;
    for(let i=0;i<arcs;i++)
      mesh(new THREE.TorusGeometry(1.45,.012+stars*.004,5,40,id===1?1.28:PI*1.86),
        glow,aura,[0,0,.08*i],[id===5?.48*(i?1:-1):0,0,i*TAU/3]);
    for(let i=0;i<8+stars;i++) {
      const a=i*TAU/(8+stars), r=1.46+.082*Math.sin(i*5);
      const at:XYZ=[r*Math.cos(a),r*Math.sin(a),.08];
      if(id===3) mesh(new THREE.TorusGeometry(i%2?.087:.14,.019,5,14),glow,aura,at);
      else mesh(new THREE.OctahedronGeometry(id===5?.107:.072),glow,aura,at,[0,0,a+(id===4?-.48:0)],
        id===1?[.5,1.66,.65]:id===2?[1.12,1.96,.54]:id===4?[2.34,.87,.77]:[.98,1.47,1]);
    }
  }
  glints(aura,robot,'aura',[0,id?1.44:.209,-.04]);
  glints(chest,robot,'color',[0,.059,-.443]);
  glints(nose,robot,'nose',[0,.25,-.16],.072);
  glints(livery,robot,'livery',[0,.25,-.16],.072);
  return {aura,nose,livery};
}
