import { ShapeUtils, Vector2, Vector3, type Group } from 'three';
import type { Branch } from '../../game/sugoroku';
import { Paint, type Point } from '../RailArt';
import { makeRailRoute } from '../RailRoute';
import type { RailScene } from '../RailScene';

const { sin, cos, PI } = Math;
const white = 0xfaffff, frost = 0xdceeff, blue = 0x5775aa, deep = 0x284970;
const mint = 0x74f5ef, glass = 0x37badf, red = 0xd84043, lamp = 0xffd568;
const both = [-1,1];

// A 6.6-unit ascent: east over the frozen inlet, west around the ravine,
// then back east through the glacier to the summit. The fork is permanent.
const route = makeRailRoute({
  main: [
    [-15,1.2,18],[-10,1.2,18],[-5,1.5,17],[-1,2.1,14],[3,2.2,11],[8,2.3,9],
    [13.2,2.75,5],[13.4,3.3,1],[8,3.8,-3],[3,4.2,-3],[-2,4.8,-1],
    [-7,5.35,.5],[-12,5.95,-1],[-14.5,6.3,-6],[-13,6.65,-11],
    [-8,7,-13],[-3,7.4,-14],[2,7.8,-15],[7,7.8,-15],
  ],
  reward:[[13.2,2.75,5],[13.4,3.3,1]], thrill:[[9.1,2.55,5.4],[9.25,3.15,.85]],
  ballast:0x6279a5, sleeper:0x79514d, steel:0xf0fdff,
});

function section(t: number, branch: Branch | null = null) {
  const p = route.point(t,branch), v = route.tangent(t,branch).setY(0).normalize();
  return (x:number, y:number, z=0):Point => [p.x-v.z*x+v.x*z,p.y+y,p.z+v.x*x+v.z*z];
}

function shelf(p:Paint, h:number, rim:number[][]) {
  const ring = rim.map(([x,z])=> new Vector2(x,z));
  const top = ring.map(({x,y}):Point => [x,h,y]);
  for (const [a,b,c] of ShapeUtils.triangulateShape(ring,[])) p.tri(top[a],top[b],top[c],frost);
  const at = (i:number,y:number):Point => [top[i][0],y,top[i][2]];
  for (let i=0; i<top.length; i++) {
    const j=(i+1)%top.length, a=h-.17-.05*sin(i), b=h-.17-.05*sin(j);
    p.face(top[i],top[j],at(j,b),at(i,a),white);
    p.band(at(i,a),at(j,b),at(j,-.15),at(i,-.15),i%2 ? 0x8cb5dc : 0xa5ccef,deep);
  }
}

// Irregular snow line and blue shadow facets. Every range has its own outline.
function peak(p:Paint,x:number,z:number,y:number,r:number,h:number) {
  const apex:Point=[x+r*.15,y+h,z-.09*r];
  const base = (i:number):Point => [x+r*cos(i*PI/4),y-.15,z+.87*r*sin(i*PI/4)];
  const cap = (i:number):Point => {
    const f=.37+.13*cos(3*i*PI/4+x);
    return [x+.15*r+r*f*cos(i*PI/4),y+h*(1-f),z-.09*r+.8*r*f*sin(i*PI/4)];
  };
  for (let i=0;i<8;i++) {
    const shade=.66+.32*cos(i*PI/4-2.8);
    p.face(base(i),base(i+1),cap(i+1),cap(i),i%2 ? 0x98b3e3 : 0x8e9aca,shade);
    p.tri(apex,cap(i),cap(i+1),white,.65+shade*.36);
  }
}

function fir(p:Paint,x:number,y:number,z:number,s:number) {
  p.drum(x+.14*s,y+.012,z+.12*s,.85*s,.85*s,.015,0xacc9e9,7,.79);
  p.drum(x,y,z,.12*s,.09*s,.67*s,0x72545d,5);
  for (let i=0;i<3;i++) {
    const r=(.77-.145*i)*s, base=y+(.5+.59*i)*s;
    p.drum(x,base,z,r,0,1.28*s,i%2 ? 0x2c777f : 0x185370,7);
    p.drum(x,base+.22*s,z,r*.86,0,1.16*s,i===2 ? white : 0xbeeafa,7);
  }
}

function chalet(p:Paint,x:number,y:number,z:number) {
  p.box(x,y,z,3.04,1.56,2.08,0xab5145);
  p.box(x,y+.06,z,3.26,.32,2.22,deep);
  for (const s of both) {
    p.tri([x-1.52,y+1.55,z+s*1.04],[x+1.52,y+1.55,z+s*1.04],[x,y+2.78,z+s*1.04],red);
    p.box(x+s*.96,y+.64,z+1.05,.54,.65,.06,lamp);
    p.box(x+s*.96,y+.64,z+1.1,.05,.65,.065,deep);
    p.box(x+s*1.52,y+.72,z,.07,.53,1.23,lamp);
    const roof = (side:number,dy:number):Point => [x+s*1.84,y+1.48+dy,z+side*1.38];
    p.face([x,y+2.94,z-1.38],[x,y+2.94,z+1.38],roof(1,0),roof(-1,0),s>0?0xc5def8:white);
    p.beam(roof(-1,0),roof(1,0),.09,.16,red);
    for (const b of both) p.beam(roof(b,0),[x,y+2.94,z+b*1.38],.11,.14,white);
  }
  p.box(x,y+.07,z+1.07,.62,1.21,.08,deep);
  p.box(x,y+.7,z+1.13,.4,.4,.05,lamp);
  p.box(x+.8,y+1.9,z-.54,.35,1.1,.45,red);
  p.box(x+.8,y+2.95,z-.54,.5,.16,.6,white);
}

function crystal(p:Paint,x:number,y:number,z:number,h:number) {
  const r=.205*h;
  const tip:Point=[x+.1*r,y+h,z-.2*r];
  const edge=(i:number,f:number):Point=>[x+r*cos(i*PI/3),y+h*f,z+r*sin(i*PI/3)];
  for(let j=0;j<6;j++) {
    p.band(edge(j,0),edge(j+1,0),edge(j+1,.69),edge(j,.69),0x4d62ca,j%2 ? mint : glass);
    p.tri(tip,edge(j,.69),edge(j+1,.69),j%2 ? white : 0x9eeeff);
  }
}

function snowman(p:Paint,x:number,y:number,z:number) {
  p.drum(x+.12,y+.01,z+.04,.68,.68,.015,0xadcbed,8,.75);
  p.drum(x,y,z,.37,.55,.38,0xc8e6ff,8);
  p.drum(x,y+.38,z,.55,.31,.47,white,8);
  p.drum(x,y+.85,z,.27,.43,.35,white,8);
  p.drum(x,y+1.2,z,.43,.31,.23,white,8);
  p.drum(x,y+.8,z,.38,.38,.14,red,9);
  p.box(x-.23,y+.47,z+.42,.15,.43,.09,red);
  for (const s of both) {
    p.box(x+.15*s,y+1.19,z+.36,.083,.096,.07,deep);
    p.beam([x+.41*s,y+.6,z],[x+.81*s,y+.82+.17*s,z],.06,.06,0x7a4c49);
  }
  p.tri([x-.08,y+1.1,z+.38],[x+.08,y+1.1,z+.38],[x,y+1.05,z+.64],0xff9027);
  p.drum(x,y+1.39,z,.49,.49,.08,deep,8);
  p.drum(x,y+1.47,z,.32,.34,.12,lamp,8);
  p.drum(x,y+1.59,z,.32,.3,.22,deep,8);
}

function flake(p:Paint,x:number,z:number,r:number) {
  for (let j=0;j<6;j++) {
    const u=r*cos(j*PI/3), v=r*sin(j*PI/3);
    const at=(l:number,k:number):Point=>[x+l*u-k*v,.025,z+l*v+k*u];
    p.face(at(0,-.05),at(0,.05),at(1,.044),at(1,-.044),0xb7f5ff);
    for (const s of both) p.face(at(.4,0),at(.54,0),at(.8,.28*s),at(.72,.32*s),0xb7f5ff);
  }
}

function valley(p: Paint) {
  p.band([-110,-.08,75],[110,-.08,75],[110,-.08,-50],[-110,-.08,-50],0x94e8ff,0x243365);
  // Frozen lake: broken seams, small floes and a deep-blue central pool.
  p.drum(0,-.065,13,14,14,.067,0x69d8f3,16,.68);
  flake(p,-.6,18.1,1.52);
  flake(p,5.1,15.1,.89);
  flake(p,-3.7,10.85,1.09);
  for(let i=0;i<23;i++) {
    const x=sin(i*37)*9, z=14+cos(i*1.43)*5.55;
    p.tri([x,.014,z],[x+1.41,.014,z+.28],[x+1.23,.014,z+.37],0xbaf8ff);
    p.tri([x+1.41,.014,z+.28],[x+2.17,.014,z-.21],[x+1.23,.014,z+.37],white);
    if(i%4===1) p.drum(x,.018,z,.58,.47,.098,0xe1fbff,6,.62);
  }
  shelf(p,.88,[[-25,25],[-24,7],[-16,6],[-11,10],[-8,12],[-7,14],[-4,15],[-3,17],[-5,20],[-11,22]]);
  shelf(p,1.74,[[3,-6],[12,-9],[19,-4],[20,8],[12,13],[8,12],[5.5,10],[4,6],[4,1]]);
  shelf(p,5.74,[[-25,-6],[-22,-23],[-8,-27],[12,-25],[16,-19],[15,-12],[5,-10],
    [-1,-10.7],[-6,-9.5],[-11,-6.8],[-12,-4.4],[-16,-2],[-20,-3]]);
  shelf(p,7.37,[[-2,-17],[-3,-21],[5,-23],[11,-21],[14,-17],[12,-12],[5,-12.3],[1,-13.4]]);
  for (const [x,z,y,r,h] of [
    [-17,8.8,.88,4.3,5.6],[-11.4,10.4,.88,3.1,3.8],[-20.7,13,.88,3.3,3.7],
    [17.8,4.3,1.74,3.4,4.8],[11.5,-7.9,1.74,3,5.1],[-5.4,5,0,3.2,3.6],
    [-20.2,-8,5.74,3.8,5],[-14.7,-18,5.74,4.1,4.6],[-7.3,-20.7,5.74,4.4,4.9],
    [0,-25,5.74,4.9,5.1],[13,-22,5.74,5.8,6.8],
  ]) peak(p,x,z,y,r,h);
  for (const [x,y,z,s] of [
    [-17.9,.88,16,1.13],[-18.5,.88,14.6,.84],[-11.1,.88,14.6,.92],[-9.33,.88,13.8,1.2],
    [-8.49,.88,15.19,.75],[-5.6,.88,15,.72],[-12.1,.88,20.7,.74],[-16.1,.88,21.1,.55],
    [11.1,1.74,11.3,1.07],[13.2,1.74,10.6,.82],[15.7,1.74,7.5,.99],
    [15.9,1.74,1.1,.85],[16.7,1.74,-.05,1.14],[5,1.74,5.5,1.23],[5.1,1.74,3.5,.87],
    [5.4,1.74,-.18,.81],[7.9,1.74,-6.07,1.32],[6.7,1.74,-6.85,.96],
    [-17.6,5.74,-5.9,.89],[-16.8,5.74,-4.3,.7],[-11,5.74,-17,.97],
    [-4.4,5.74,-17.2,1.31],[1.4,7.37,-18.88,.79],[2.7,7.37,-19.48,1.02],
    [9.5,7.37,-18.96,.93],[10.8,7.37,-18,.69],
  ]) fir(p,x,y,z,s);
  chalet(p,-14.4,.88,15.04);
  chalet(p,6.41,7.37,-18.28);
  snowman(p,-9.5,.88,20.39);
  snowman(p,10.15,7.37,-15.1);
  p.box(-14.2,.87,16.52,5.4,.24,.56,white);
  p.box(6.2,7.34,-16.71,6.1,.31,.82,white);
  // Two summit beacons distinguish the terminal from the starting chalet.
  for (const x of [3.73,8.91]) {
    p.box(x,7.59,-16.8,.13,2.16,.13,red);
    p.box(x,9.73,-16.8,.41,.48,.41,lamp);
    p.drum(x,10.2,-16.8,.46,0,.4,white,6);
  }
}

// Swept retaining walls and two bridges share the rolling stock's actual grade.
function railway(p:Paint) {
  function bank(a:number,b:number,lane:Branch|null=null) {
    const n=Math.ceil((b-a)*9);
    for(let i=0;i<n;i++) {
      const l=section(a+(b-a)*i/n,lane), r=section(a+(b-a)*(i+1)/n,lane);
      for (const s of both) {
        p.face(l(1.1*s,-.39),r(1.1*s,-.39),r(1.39*s,-.48),l(1.39*s,-.48),white);
        p.band(l(1.39*s,-.48),r(1.39*s,-.48),r(1.44*s,-2.48),l(1.44*s,-2.48),0x95b6d2,blue);
      }
    }
  }
  bank(0,2.22); bank(4.85,8.27); bank(5,8,'thrill'); bank(12.9,18);
  // A pale crystal trestle with blue reflective piers. The viaduct above the
  // ravine uses masonry arches instead of a second copy of the ice bridge.
  function deck(a:number,b:number,ice:boolean) {
    const spans=ice ? 4 : 7, n=spans*6;
    const slice=(i:number)=>section(a+(b-a)*i/n);
    for(let i=0;i<n;i++) {
      const l=slice(i), r=slice(i+1);
      p.face(l(-1.48,-.39),l(1.48,-.39),r(1.48,-.39),r(-1.48,-.39),white);
      const soffit=(j:number)=>ice ? -.84 : -2.12+1.46*Math.sqrt(Math.max(0,1-((j%6)/3-1)**2));
      for(const s of both) {
        const v=s*1.48, A=soffit(i), B=soffit(i+1);
        p.band(l(v,-.39),r(v,-.39),r(v,B),l(v,A),ice?mint:0xb2cbdd,ice?0x4f84d3:deep);
        // Continuous parapet: there are no hidden end caps at each sample.
        const edge = v+s*.09, inner = v-s*.09;
        p.face(l(edge,-.4),r(edge,-.4),r(edge,-.24),l(edge,-.24),ice?glass:red);
        p.face(l(edge,-.24),r(edge,-.24),r(edge,-.11),l(edge,-.11),frost);
        p.face(l(edge,-.11),r(edge,-.11),r(inner,-.11),l(inner,-.11),white);
        p.face(l(inner,-.11),r(inner,-.11),r(inner,-.4),l(inner,-.4),0x97bedd);
        if (ice) {
          const rise = i%2 ? .44 : -.16;
          p.beam(l(v,rise),r(v,.28-rise),.11,.13,mint);
          p.beam(l(v,.44),r(v,.44),.095,.1,white);
        } else {
          p.beam(l(v,A),r(v,B),.13,.14,0xd6eaff);
          if(i%2===0) p.beam(l(v,-.13),l(v,.24),.09,.09,deep);
          p.beam(l(v,.24),r(v,.24),.07,.082,lamp);
        }
      }
      if (i%6===0 || i===n-1) {
        const cross = i===n-1 ? r:l;
        const [x,y,z]=cross(0,0);
        p.drum(x,.033,z,1.52,1.52,.023,ice ? 0x30aec7:0x385c8c,8,.71);
        for (const s of both) {
          const [u,,v]=cross(1.05*s,0);
          p.drum(u,.043,v,.67,.45,y-.49,ice?glass:blue,6);
          p.drum(u,.048,v,.72,.7,.26,white,6);
          if(ice) {
            const [cx,cy,cz]=cross(1.53*s,-.29);
            crystal(p,cx,cy,cz,i%12===0?1.86:1.23);
          } else p.beam(cross(s*1.05,-2.22),cross(s*1.42,-2.22),.89,.31,0x718bac);
        }
        p.beam(cross(-1.46,-.78),cross(1.46,-.78),.82,.35,ice?mint:0x526992);
      }
    }
  }
  deck(2.21,4.86,true);
  deck(8.26,12.91,false);
}

// An octagonal, genuinely open bore. The roof and lining depth-test against
// the train; no opacity switch, fake black disc or train visibility flag.
function grotto(p:Paint) {
  const n=10;
  const slice=(i:number)=>section(14.47+1.06*i/n);
  const inner = [[-1.76,-.53],[-1.76,1.26],[-1.21,2.18],[-.38,2.56],
    [.53,2.55],[1.28,2.09],[1.76,1.23],[1.76,-.53]];
  const outer = [[-3.3,-.57],[-3.14,1.77],[-2.1,3.1],[-.55,3.42],
    [.82,3.29],[1.96,2.78],[2.4,1.6],[2.84,-.57]];
  const edge=(i:number,j:number,inside=false)=>{
    const [x,h]=(inside?inner:outer)[j];
    const bump=!inside && j>0 && j<7 ? sin(PI*i/n)*(.56+.33*sin(3*i+j)) : 0;
    return slice(i)(x,h+bump);
  };
  for(let i=0;i<n;i++) {
    for(let j=0;j<7;j++) {
      p.face(edge(i,j,true),edge(i,j+1,true),edge(i+1,j+1,true),edge(i+1,j,true),
        i===0 || i===n-1 ? 0x346bad : 0x233966);
      const c = [0x3684c6,glass,0x98ecff,white,0xa8f4fc,0x60cbf2,0x3d8cc6][j];
      p.tri(edge(i,j),edge(i,j+1),edge(i+1,j+1),c,.9+.1*cos(i+j));
      p.tri(edge(i,j),edge(i+1,j),edge(i+1,j+1),c,.74+.21*sin(i-j));
    }
  }
  for (const i of [0,n]) {
    for (let j=0;j<7;j++) {
      p.face(edge(i,j),edge(i,j+1),edge(i,j+1,true),edge(i,j,true),j%2 ? glass : 0x95e9ff);
      p.beam(edge(i,j,true),edge(i,j+1,true),.14,.14,white);
    }
    for(const side of both) {
      const a=slice(i)(side*2,.65,i ? .09:-.09);
      p.drum(a[0],a[1],a[2],.12,.12,.38,lamp,6);
    }
  }
  for (const [i,height] of [[1,1.45],[3,2.25],[5,1.72],[6,2.1],[8,1.4]]) {
    const [x,y,z] = slice(i)(-1.72,2.94);
    crystal(p,x,y,z,height);
  }
}

// Two joined colour gradients make a scalloped aurora, not a billboard.
function curtains(p:Paint) {
  for(let i=0;i<48;i++) {
    const at=(j:number,k:number):Point=>[
      -4+j*.405, 8.31+k*(1.42+.36*sin(j*.37))+.49*cos(j*.3),-21.3+.85*sin(j*.26),
    ];
    p.band(at(i,0),at(i+1,0),at(i+1,1),at(i,1),0x56a4da,0x81ffe2);
    p.band(at(i,1),at(i+1,1),at(i+1,2),at(i,2),0x81ffe2,i%5 ? 0x9984e7:0xb4aefa);
  }
}

function scenery(root:Group, roof?:Group) {
  const terrain=new Paint(), ice=new Paint(), sky=new Paint();
  valley(terrain);
  railway(terrain);
  grotto(ice);
  curtains(sky);
  terrain.attach(root,'snow-valley');
  ice.attach(roof ?? root,'snow-ice-tunnel');
  const aurora=sky.attach(root,'snow-aurora');
  return (time:number) => {
    aurora.position.set(.31*sin(time*.4),.19*sin(time*.72),.11*cos(time*.33));
  };
}

export const snow: RailScene = {
  route, scenery, background:'#92c9f1', title:'ゆきやまと おーろら', startLabel:'もみのきえき', endLabel:'おーろらえき',
  landmarks(pos) {
    if (pos===0) return [new Vector3(-14.4,3.6,15)];
    if (pos>=2 && pos<=4) return [new Vector3(-3,3.4,15),new Vector3(6,3.9,10)];
    if (pos>=14 && pos<=15) return [new Vector3(-8,11.9,-14)];
    if (pos>=16) return [new Vector3(6.1,11.1,-18.6)];
    return [];
  },
  enemy(pos,branch) {
    const t=pos===14 || pos===4 || pos===18 ? pos-.76 : pos+.76;
    return route.point(t,branch);
  },
};
