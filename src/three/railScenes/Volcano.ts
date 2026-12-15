import * as THREE from 'three';
import type { Branch } from '../../game/sugoroku';
import { Paint, type Point } from '../RailArt';
import { makeRailRoute } from '../RailRoute';
import type { RailScene } from '../RailScene';

const { sin, cos, PI } = Math;
const basalt = 0x43364b, iron = 0x28364c, zinc = 0xa8bcbd, tile = 0xffedce;
const yellow = 0xffbc34, aqua = 0x4bded2, roof = 0xca4230, mint = 0xf2ffff;
type XZ = [number, number];

// Two watersheds share a basalt divide. The railway runs along the crest of
// the reservoir dam, crosses a river of lava twice and climbs to the caldera.
const route = makeRailRoute({
  main: [
    [-18.4,6.2,14.55], [-13.4,6.2,13.74], [-8.4,6.2,12.22], [-3.2,6.2,13.43],
    [2.6,6.53,14.42], [10.2,6.5,13.2], [11.7,6.4,8.7], [11.9,6,3.5],
    [11,5.8,-2.1], [6.2,5.65,-4.3], [1.4,5.58,-5.1], [-3.55,5.55,-4.4],
    [-8.3,5.55,-2.7], [-13.3,5.7,-3.8], [-15.6,5.95,-8.8],
    [-13.5,6.18,-13.6], [-8.3,6.65,-16.4], [-2.7,7.1,-16.8], [3.2,7.1,-16.8],
  ],
  reward: [[15.46,6.65,9.34],[16.3,6.25,3.72]],
  thrill: [[8.63,6.24,8.27],[8.06,5.86,3.44]],
  ballast:0x524557, steel:0xdfebec, sleeper:0xa5673c,
});

// Cross sections use metres relative to the top of the rail. No camera offsets.
function section(t: number, branch: Branch | null = null) {
  const p = route.point(t,branch), d = route.tangent(t,branch).setY(0).normalize();
  return (side:number, up:number, along=0):Point =>
    [p.x - side*d.z + along*d.x, p.y+up, p.z + side*d.x + along*d.z];
}

// All the moving embers, cold spray and fumaroles share one small dynamic
// buffer. Phase is absolute: paused frames and reducedFx (t=0) don't drift.
class Plumes {
  private art = new Paint();
  private particles: { first:number; n:number; a:Point; b:Point; drift:number; speed:number; phase:number }[] = [];
  private cursor = 0;

  add(a:Point, b:Point, r:number, ink:number, phase:number, speed:number, smoke=false) {
    const first = this.cursor;
    if (smoke) {
      const edge = (i:number):Point => [cos(i*PI/3)*r,0,sin(i*PI/3)*r];
      for (let i=0;i<6;i++) {
        this.art.tri(edge(i),edge(i+1),[0,r*.84,0],ink,.96+.1*cos(i));
        this.art.tri(edge(i),edge(i+1),[0,-r*.71,0],ink,.71+.08*sin(i));
      }
      this.cursor += 36;
    } else {
      const dx=(b[0]-a[0])*.061, dy=(b[1]-a[1])*.061, dz=(b[2]-a[2])*.061;
      const len=Math.hypot(dx,dz);
      const x = len ? r*dz/len : r, z = len ? -r*dx/len : 0;
      this.art.face([x,0,z],[dx,dy,dz],[-x,0,-z],[-dx,-dy,-dz],ink);
      this.cursor += 6;
    }
    this.particles.push({ first,n:this.cursor,a,b,drift:smoke?r*.52:0,speed,phase });
  }

  build(root:THREE.Group) {
    const mesh = this.art.attach(root,'volcano-live-flow');
    const positions = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    positions.setUsage(THREE.DynamicDrawUsage);
    const basis=positions.array.slice();
    mesh.frustumCulled=false;
    let last=-1;
    const update = (time:number) => {
      if (last===time) return;
      last=time;
      for (const {first,n,a,b,phase,speed,drift} of this.particles) {
        const t=(time*speed+phase)%1;
        const scale=sin(PI*t)*(drift ? .74+.46*t : 1);
        const x=a[0]+(b[0]-a[0])*t+drift*sin(t*PI*2), y=a[1]+(b[1]-a[1])*t, z=a[2]+(b[2]-a[2])*t;
        for (let j=first;j<n;j++) positions.setXYZ(j,x+basis[j*3]*scale,y+basis[j*3+1]*scale,z+basis[j*3+2]*scale);
      }
      positions.needsUpdate=true;
    };
    update(0);
    return update;
  }
}

// The cliffs are closed shelves, not cones dropped on a flat map. All strata
// follow the same broken contour, with a burnt reflective band at the toe.
function shelf(p:Paint, contour:XZ[], y:number, color:number) {
  const vs=contour.map(([x,z])=>new THREE.Vector2(x,z));
  if(THREE.ShapeUtils.isClockWise(vs)) vs.reverse();
  const rings=vs.map((v,i)=>{
    const dir=vs[(i+1)%vs.length].clone().sub(vs[(i+vs.length-1)%vs.length]).normalize();
    const at=(h:number,r:number):Point=>[v.x+dir.y*r,h,v.y-dir.x*r];
    const a=sin(i*9.62);
    return [at(y,0),at(y-.20,.23),at(y-.59+.12*a,.28),at(y-1.02+.18*a,.33),
      at(y*.48+.24*a,.54),at(y*.41+.23*a,.68),at(.47,.74),at(-1.2,1.06)];
  });
  for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(vs,[])) p.tri(rings[a][0],rings[b][0],rings[c][0],color);
  const bands=[0xf2b479,0x8e5451,0xbd7051,0x75475a,0x8f595c,0x48354c,0x492d43];
  rings.forEach((v,i)=>{
    const w=rings[(i+1)%rings.length];
    const light=.79+.15*cos(6.84*i)+.085*sin(3*i);
    bands.forEach((ink,j)=>{
      p.tri(v[j],w[j],w[j+1],ink,light);
      p.tri(v[j],v[j+1],w[j+1],ink,light+.11);
    });
  });
}

function terrain(p:Paint) {
  p.band([-110,-.9,-110],[110,-.9,-110],[110,-.9,110],[-110,-.9,110],0x934d58,0x482f47);
  // Lower canyon, upstream lake and the lip behind the dam.
  p.band([-25,.08,10],[-1.8,.08,10],[-1.8,.08,51],[-25,.08,51],0x48cfe4,0x07679e);
  p.band([-16,5.17,4],[-2.8,5.17,4],[-2.8,5.17,10],[-16,5.17,10],0x215179,0x259fae);
  p.box(-9.11,4.86,4.02,12.39,.58,1.12,0x926054);
  for(let i=0;i<62;i++) {
    const x=-14+(i*5.43)%9.3, z=i%2 ? 5.6+(i*.13)%5 : 18.6+(i*.41)%10;
    const y=i%2 ? 5.19 : .095;
    p.face([x,y,z],[x+.3,y,z-.07],[x+.7,y,z],[x+.26,y,z+.044],i%3 ? 0x75d8d9:mint);
  }
  shelf(p,[[-36,1],[-15,1],[-14.3,5.9],[-15.2,8.4],[-14.4,10.1],[-14.5,13],
    [-14.3,14.7],[-14.9,16.2],[-15.7,18.4],[-15,20],[-16.7,25],[-13.7,33],[-18,40],[-35,42]],5.69,0xa16b57);
  shelf(p,[[-4.3,2.7],[-1.2,2.6],[-.65,5.4],[-1.34,9],[-.43,11.7],[-.8,13.6],[-.38,15.3],
    [-2.03,18],[-1,23],[-2.7,32],[-.4,43],[-5,41],[-5.4,27],[-4.05,21.2],[-5,18.5],
    [-4.1,15],[-3.12,13.52],[-4.13,10.47],[-3.69,7.22]],5.68,0xbe8058);
  // The eastern terrace holds both fork rails. The upper cut under the
  // viaduct and the refractory bridge below never share a hidden floor.
  shelf(p,[[6.2,16.8],[6.1,13.6],[5.73,11.2],[6.29,6.73],[5.33,4.25],[6.03,1.34],[5.06,-1.18],
    [5.7,-4.85],[7.94,-5.63],[10.1,-6.78],[14,-5.94],[20,-7.97],[28,-5.13],[35,8],
    [36,36],[8.7,38],[7.7,28],[8.44,25],[7.7,20],[6.8,19]],5.04,0xae6b56);
  shelf(p,[[-30,3.7],[-32,-15],[-19.48,-14.5],[-15.22,-15.8],[-10.6,-14.4],[-8,-11.21],
    [-5,-9.9],[-3.47,-8.34],[-3.88,-6.07],[-3.08,-4.68],[-3.31,-2.21],[-2.09,-.72],
    [-3.02,1.9],[-2.85,4.35],[-6.26,3.51],[-8.22,4.83],[-11,3.8],[-14.95,4.57]],5.05,0xac735d);
  shelf(p,[[-48,-13.76],[-48,-56],[53,-56],[41,-19.73],[15,-15.22],[11,-14.63],
    [7.62,-15.64],[5.21,-14.39],[2.32,-14.62],[-.43,-13.86],[-4.71,-14.11],
    [-8.45,-13.1],[-12,-13.73],[-17.8,-13.24],[-20.41,-15.12]],5.57,0x956058);
}

// Irregular molten ribbons, pale hot cores and dark solidifying rafts. Each
// moving streak follows its own channel; the raft edges pick up the glow.
function magma(p:Paint, fx:Plumes) {
  function stream(axis: [x:number,y:number,z:number,r:number][]) {
    const strips=[-1,-.75,-.47,-.18,.03,.31,.6,.84,1];
    const cells=axis.map(([x,y,z,r],i)=>strips.map((v,k):Point=>[
      x+r*(v+(k===0||k===8?0:.075*sin(7.1*i+12.5*k))),y,z,
    ]));
    for(let i=1;i<cells.length;i++) {
      const a=cells[i-1],b=cells[i];
      for(let j=0;j<8;j++) {
        p.face(a[j],a[j+1],b[j+1],b[j],[0x9f2741,0xee3b24,0xff711e,0xffac21,0xffd350,0xff8222,0xff4520,0xb32131][j],.96+.09*cos(i+j));
        if(j===0||j===7) continue;
        const mid=(c:Point[]):Point=>[(c[j][0]+c[j+1][0])/2,c[j][1]+.036,c[j][2]];
        fx.add(mid(a),mid(b),.102+.029*(j%3),j%2?0xffea73:0xfff8ba,(i*.47+j*.3)%1,.31+.07*(j%4));
        // Narrow tongues of cooling crust break up the bright bands.
        const streak=(v:number,u:number):Point=>[
          (a[j][0]*(1-v)+b[j][0]*v)*(1-u)+(a[j+1][0]*(1-v)+b[j+1][0]*v)*u,
          a[j][1]*(1-v)+b[j][1]*v+.017, a[j][2]*(1-v)+b[j][2]*v,
        ];
        const q=.22+.1*cos(7*j+4*i), c=j===1||j===6 ? 0xc23629 : j===3 ? 0xffdf47 : 0xff681a;
        p.face(streak(q,.23),streak(q+.17,.61),streak(.93,.32),streak(.58,.08),c);
        if((j+i)%3===0) p.tri(streak(.51,.82),streak(.72,.54),streak(.8,.96),0xffef95);
      }
      const x=a[i%2?2:6][0],y=a[0][1],z=a[0][2];
      p.drum(x,y+.043,z,.51,.48,.05,0xffca41,5,.64);
      p.drum(x,y+.08,z,.46,.32,.19,basalt,5,.63);
    }
  }
  stream([[3.9,1.99,-18,5.5],[2.48,1.85,-13.66,6.3],[.6,1.72,-10.5,5.7],
    [1.36,1.56,-7.15,5.4],[1.24,1.37,-4.6,4.8],[1.28,1.26,-2.1,5.1],[2.7,1.14,1.4,5],
    [1.64,.98,5,4.68],[2.4,.85,8.71,4.84],[2.71,.71,11.82,4.65],[2.24,.56,14.42,4.54],
    [1.92,.44,17.7,4.76],[3.14,.32,21.3,5.4],[2.75,.25,26,5.8],[3.8,.14,42,6.1]]);
  stream([[19,2,-21,3],[16,1.96,-17,3.4],[12.8,1.88,-12,4.78],[7.8,1.72,-9.5,4.43],[3.9,1.42,-6.11,2.85]]);
  for(const [x,y,z,s] of [[-.84,1.26,-3.6,.52],[3.2,1.74,-9.12,.77],[1.63,.28,24,.86],
    [4.6,.69,12.1,.85],[.8,.52,15.8,.58],[4.02,.86,9.32,.47],[2.03,1.15,1.64,.9]]) {
    p.drum(x,y+.11,z,s*1.18,s,.08,0xffcf52,6,.83);
    p.drum(x,y+.17,z,s,s*.72,s*.6,basalt,6,.80);
    p.drum(x,y+.16+s*.59,z,s*.72,s*.59,.12,0x885055,6,.8);
  }
}

function dam(p:Paint, fx:Plumes) {
  const at=(i:number)=>section(.56+2.6*i/24);
  for(let i=0;i<24;i++) {
    const a=at(i), b=at(i+1);
    const u=a(-.27,-1.03), v=b(-.27,-1.03);
    p.band([u[0],5.17,10],[v[0],5.17,10],v,u,0x259fae,0x76dfd2);
    const face=(top:number,bottom:number,u:number,v:number,c:number) =>
      p.face(a(u,top),b(u,top),b(v,bottom),a(v,bottom),c,.96+.039*cos(i*1.6));
    // The wall widens towards its base. Vertical seams and two stepped
    // galleries make the curvature legible even in the distant establishing view.
    face(-.53,-2.44,1.44,1.66,i%2 ? 0xc4b9a6 : 0xd6c9b1);
    face(-2.44,-2.6,1.66,1.78,0x8c827e);
    face(-2.6,-6.2,1.78,2.55,i%2 ? 0xb2ac9e : 0xbab29d);
    p.face(a(-1.45,-.71),b(-1.45,-.71),b(-1.56,-1.28),a(-1.56,-1.28),iron);
    p.face(a(-1.63,-.409),a(1.56,-.409),b(1.56,-.409),b(-1.63,-.409),0xabae9d);
    for(const sign of [-1,1]) {
      p.beam(a(sign*1.53,-.52),b(sign*1.53,-.52),.18,.36,tile);
      p.beam(a(sign*1.54,-.275),b(sign*1.54,-.275),.12,.17,iron);
      p.beam(a(sign*1.54,-.027),b(sign*1.54,-.027),.05,.06,yellow);
      p.beam(a(sign*1.54,-.21),a(sign*1.54,.01),.047,.054,iron);
    }
    if(i%4===0) p.beam(a(1.43,-.74),a(2.56,-6.19),.21,.25,0xece2ca);
  }
  for(let j=0;j<4;j++) {
    const s=section(1.12+j*.54);
    const side=(f:number,d:number,dy=0):Point=>s(1.75+f*3.53,-1.43-4.63*f*f+dy,d*(.54+f*.39));
    const gate=(h:number,d:number)=>s(1.59,h,d);
    p.face(gate(-1,-.61),gate(-1,.61),gate(-1.94,.61),gate(-1.94,-.61),iron);
    for(const sign of [-1,1]) {
      p.beam(s(1.47,-.62,sign*.68),s(1.84,-2.98,sign*.68),.29,.26,0xede1bd);
      p.beam(s(1.53,-1.38,sign*.51),side(.085,sign),.12,.23,iron);
    }
    p.beam(s(1.59,-.91,-.77),s(1.59,-.91,.77),.37,.24,roof);
    p.beam(gate(-1.11,-.61),gate(-1.11,.61),.32,.085,yellow);
    for(let i=0;i<10;i++) {
      const a=i*.1,b=(i+1)*.1;
      for(const sign of [-1,1]) {
        p.band(side(a,sign),side(a,0),side(b,0),side(b,sign),i<3?0x91edf0:0xc8f9fa,mint);
        p.face(side(a,sign),side(b,sign),side(b,sign,-.28),side(a,sign,-.28),0x57c6de);
      }
      const d=.61*sin(17*j+4.6*i);
      p.face(side(a,d,.012),side(a,d+.14,.012),side(b,d+.12,.012),side(b,d,.012),0x84e3ee);
      const off=.48*cos(2*i+j);
      fx.add(side(a,off,.04),side(b,off,.04),.13,mint,i*.137+j*.35,1.9);
    }
    const [x,,z]=side(1,0);
    p.drum(x,.1,z,1.44,1.37,.04,0x71e3ea,11,.91);
    p.drum(x,.14,z,1.15,.92,.14,mint,10,.75);
    for(let i=0;i<7;i++){
      const u=x+.74*cos(i*2.7), v=z+.51*sin(i*2.7);
      p.drum(u,.2,v,.39,.13,.24+sin(i*2)*.13,0xb4f9ff,6);
      fx.add([u,.25,v],[u+.22,.86,v+.5],.21,mint,i*.23,.73,true);
    }
  }
}

// Raised track leaves the retaining wall for two physically open crossings.
function engineering(p:Paint) {
  const link=(a:number,b:number,branch:Branch|null=null)=>{
    const n=Math.ceil((b-a)*4);
    for(let i=0;i<n;i++){
      const u=section(a+(b-a)*i/n,branch),v=section(a+(b-a)*(i+1)/n,branch);
      p.face(u(-1.15,-.418),v(-1.15,-.418),v(1.15,-.418),u(1.15,-.418),0x695866);
      for(const sign of [-1,1]){
        p.face(u(sign*1.12,-.39),v(sign*1.12,-.39),v(sign*1.28,-.61),u(sign*1.28,-.61),0x8a6b65);
        p.face(u(sign*1.28,-.61),v(sign*1.28,-.61),v(sign*1.54,-1.86),u(sign*1.54,-1.86),0x735461);
      }
    }
  };
  link(0,.62); link(3.12,3.33); link(4.62,5); link(5,8); link(5,8,'thrill'); link(8,8.96); link(11.12,18);
  p.box(4.2,5.35,-16.8,5.78,1.324,3.1,0x785964);
  p.beam(section(0)(0,-.55,-1.95),section(0)(0,-.55,.02),2.46,.27,0x79585d);
  const deck=(a:number,b:number,n:number,steel:boolean)=>{
    for(let i=0;i<n;i++) {
      const u=section(a+(b-a)*i/n),v=section(a+(b-a)*(i+1)/n);
      p.face(u(-1.5,-.415),v(-1.5,-.415),v(1.5,-.415),u(1.5,-.415),steel?zinc:0xb6977b);
      p.face(u(-1.5,-.7),v(-1.5,-.7),v(1.5,-.7),u(1.5,-.7),iron);
      for(const sign of [-1,1]){
        const side=sign*1.46;
        p.beam(u(side,-.53),v(side,-.53),.18,.34,steel?iron:tile);
        p.beam(u(side,-.35),v(side,-.35),.18,.1,steel?(i%2?yellow:0x41384f):0x905343);
        p.beam(u(side,-.32),u(side,.09),.07,.07,iron);
        p.beam(u(side,.08),v(side,.08),.068,.068,steel?mint:yellow);
      }
    }
  };
  // Dark girder and turquoise refractory X-bracing below, not over the train.
  deck(3.29,4.66,16,true);
  for(const sign of [-1,1]) {
    const rib=(u:number,h:number)=>section(3.3+1.35*u)(1.43*sign,h);
    const lower=(u:number)=>rib(u,-1.68-2.68*(u*2-1)**2);
    for(let i=0;i<8;i++) {
      const a=i/8,b=(i+1)/8;
      p.beam(rib(a,-.65),lower(b),.15,.14,zinc);
      p.beam(lower(a),rib(b,-.65),.13,.13,aqua);
      p.beam(lower(a),lower(b),.28,.26,iron);
      p.beam(rib(a,-.68),lower(a),.145,.15,0x497883);
      const [x,y,z]=rib(a,-.77);
      p.drum(x,y-.12,z,.162,.16,.23,0xffb448,6);
    }
    for(const u of [0,1]) {
      const foot=lower(u);
      p.beam(rib(u,-.27),foot,.47,.51,0xb1b5ac);
      p.beam(rib(u,-.16),rib(u,.69),.26,.26,iron);
      p.beam(rib(u,.42),rib(u,.63),.27,.27,yellow);
      p.beam(rib(u,.67),rib(u,.8),.19,.19,aqua);
    }
  }
  // Three separate voussoir arches. Both the arch soffit and the pier caps
  // are solid; the openings show the upstream channel through the stone.
  deck(8.93,11.15,18,false);
  for(let i=0;i<=3;i++) {
    const t=8.93+.74*i, at=section(t);
    const [x,y,z]=at(0,0), dir=route.tangent(t);
    const angle=Math.atan2(dir.z,dir.x);
    p.box(x,.4,z,.73,y-1.07,2.34,0xa7877c,angle);
    p.box(x,1.52,z,.95,.53,2.61,basalt,angle);
    p.box(x,2.04,z,.88,.16,2.5,tile,angle);
    p.box(x,y-2.46,z,.91,.23,2.56,0xecbd8d,angle);
    if(i===3) break;
    const arch=(j:number,s:number,r:number)=>{
      const theta=PI*j/10;
      return section(t+.37-.37*cos(theta))(s,-2.36+r*sin(theta));
    };
    for(let j=0;j<10;j++) {
      p.face(arch(j,-1.26,1.18),arch(j,1.26,1.18),arch(j+1,1.26,1.18),arch(j+1,-1.26,1.18),basalt);
      for(const sign of [-1,1]) {
        const u=arch(j,1.23*sign,1.17),v=arch(j+1,1.23*sign,1.17);
        p.face(u,v,[v[0],y-.65,v[2]],[u[0],y-.65,u[2]],0xa28072);
        const side=sign*1.268;
        p.face(arch(j,side,1.18),arch(j+1,side,1.18),arch(j+1,side,1.46),arch(j,side,1.46),j%2?0xe5ac73:tile);
      }
    }
  }
}

// Sweep a hollow, chamfered lava tube around the bend. The train enters the
// front opening, runs under the actual rock shell and leaves the far portal.
function lavaTube(p:Paint, fx:Plumes) {
  const inner:XZ[]=[[-1.76,-1.2],[-1.76,1.92],[-1.51,2.64],[-.8,3.18],
    [0,3.39],[.83,3.22],[1.51,2.67],[1.76,1.87],[1.76,-1.2]];
  const shell:XZ[]=[[-3.38,-1.2],[-3.1,1.83],[-2.46,3.29],[-1.5,4.12],
    [.12,4.61],[1.44,4.27],[2.28,3.59],[2.93,1.73],[3.36,-1.2]];
  const cut = (i:number) => {
    const s=section(14.29+i*.098);
    const q=sin(i*PI/10);
    const inside=inner.map(([x,y])=>s(x,y));
    const outside=shell.map(([x,y],j)=>s(x*(1+q*.14),y+q*((j>1&&j<7?.97:0)+.17*cos(i*3+j*12))));
    return { s,inside,outside };
  };
  const stations=Array.from({length:11},(_,i)=>cut(i));
  for(let i=0;i<10;i++) {
    const a=stations[i], b=stations[i+1];
    for(let k=0;k<8;k++) {
      p.face(a.inside[k],b.inside[k],b.inside[k+1],a.inside[k+1],i===0||i===9 ? 0x463345 : 0x201e31);
      const color=[0x493240,0x604253,0x8e5254,0x86555c,0x90545b,0x714558,0x623848,0x423446][k];
      p.tri(a.outside[k],b.outside[k],b.outside[k+1],color,.83+.29*sin(i*8+k));
      p.tri(a.outside[k],a.outside[k+1],b.outside[k+1],color,.9+.22*cos(i*5+k*7));
    }
    if(i===2||i===7) for(let k=1;k<7;k++) p.beam(a.inside[k],a.inside[k+1],.08,.09,0xff8e39);
  }
  for(const end of [0,10]) {
    const {s,inside,outside}=stations[end], sign=end?1:-1;
    const port=(i:number,thickness:number)=>s(inner[i][0]*(1+thickness*.26),inner[i][1]*(i===0||i===8?1:1+thickness*.12),sign*.18);
    for(let i=0;i<8;i++){
      p.face(inside[i],inside[i+1],outside[i+1],outside[i],i%2?0x61424d:0x79515c);
      p.face(port(i,0),port(i+1,0),inside[i+1],inside[i],0x935338);
      p.face(port(i,0),port(i+1,0),port(i+1,1),port(i,1),i%2?0xd29568:0xffdc98);
      p.beam(port(i,.12),port(i+1,.12),.075,.078,0xff681d);
    }
    for(const d of [-1,1]){
      p.beam(s(d*1.96,-.49,sign*.16),s(d*1.96,1.9,sign*.16),.47,.47,iron);
      for(let i=0;i<3;i++) p.beam(s(d*1.96,.16+i*.46,sign*.16),s(d*1.96,.4+i*.46,sign*.16),.48,.48,yellow);
      p.beam(s(d*1.96,1.51,sign*.16),s(d*1.96,1.83,sign*.16),.52,.52,aqua);
    }
  }
  const [x,y,z]=stations[5].outside[4];
  p.drum(x,y-.46,z,.91,.69,.58,basalt,7);
  p.drum(x,y+.13,z,.58,.57,.04,0xff7932,7);
  p.drum(x,y+.17,z,.34,.37,.014,yellow,7);
  for(let j=0;j<4;j++) fx.add([x,y+.1,z],[x+1.12,y+3.15,z-.44],.53+j*.048,j%2?0xaaa3aa:0xe5c4b0,j/4,.14,true);
  for(const side of [-1,1]) {
    const ridge=[stations[5].outside[4],stations[5+side].outside[4+side],
      stations[5].outside[4+2*side],stations[6].outside[4+3*side]];
    for(let i=0;i<3;i++) p.beam(ridge[i],ridge[i+1],.072,.087,i===0?yellow:0xfc5b29);
  }
}

function caldera(p:Paint, fx:Plumes, x:number, y:number, z:number, s:number) {
  const n=17;
  const level=(i:number,r:number,h:number):Point=>{
    const a=2*PI*i/n;
    const v=i%n, wave=sin(7.73*v);
    return [x+cos(a)*s*r*(1+.084*wave), y+s*(h+.26*cos(v*5.19)-.47*sin(a)), z+sin(a)*s*r*.87];
  };
  const cols=[0x6a3846,0x694657,0x583745,0x84535d,0x6a4255];
  for(let i=0;i<n;i++) {
    const a=level(i,7.4,-.7),b=level(i+1,7.4,-.7),c=level(i+1,3.65,3.91),d=level(i,3.65,3.91);
    const e=level(i,2.36,6.46),f=level(i+1,2.36,6.46);
    const g=level(i,1.85,6.29),h=level(i+1,1.85,6.29);
    const j:Point=[g[0],y+5.34*s,g[2]],k:Point=[h[0],y+5.34*s,h[2]];
    p.tri(a,b,d,cols[i%5]); p.tri(b,c,d,cols[(i+2)%5],1.23);
    p.tri(d,c,e,cols[(i+1)%5]); p.tri(c,e,f,cols[(i+4)%5],1.35);
    p.face(e,f,h,g,i%3?0xd55832:0xf68b46);
    p.band(g,h,k,j,0xb82a27,0xffb735);
    p.tri(j,k,[x,y+s*5.38,z],i%3?0xffc52c:0xffe58d);
    if(i%3===1) {
      const crest=level(i,2.44,6.48), seam=level(i,3.78,3.95), end=level(i,7.4,-.39);
      p.beam(g,crest,.39*s,.14*s,0xffd45a);
      p.beam(crest,seam,.31*s,.19*s,0xff591d);
      p.beam(seam,end,.22*s,.19*s,0xff6829);
      p.beam(crest,seam,.096*s,.21*s,0xffdc5b);
    }
    if(i%2) fx.add([x,y+s*5.5,z],[g[0],y+s*(7.54+i*.15),g[2]],.096*s,0xffcc51,.276*i,.34+.029*i);
  }
  for(let i=0;i<6;i++) {
    const dx=cos(i*4)*s, dz=sin(i*4)*s;
    fx.add([x+dx*.47,y+5.53*s,z+dz*.47],[x+s*1.8+dx*1.3,y+s*10.7,z-1.2*s+dz*.84],
      s*(.71+i*.095),[0xaba0a0,0xe4c1a1,0x938895][i%3],i/6,.092,true);
  }
}

// Columnar basalt, small sulphur-yellow crystals and contact shadows. Hand
// placed clusters leave the switch and the robot's space at each stop clear.
function outcrops(p:Paint) {
  // Layered ridges at the borders of the cut, behind the service buildings.
  for(const [x,y,z,s] of [
    [-26,5.69,11,4.8],[-24,5.69,18,2.9],[-28,5.69,22,4.6],[-18.1,5.69,26,1.8],
    [-22,5.05,1.1,3.23],[-26,5.05,-6,4.95],[-22.9,5.57,-16.5,4.68],[-16.9,5.57,-22,4.45],
    [-9.52,5.57,-25.86,5.25],[-4,5.57,-29,3.63],[.5,5.57,-34.4,4.55],[13.86,5.57,-26.67,5.8],
    [19.72,5.57,-21.1,4.35],[21.58,5.04,14.91,4.68],[15.5,5.04,19.04,3.11],[17,5.04,24.8,4.98],
    [25.7,5.04,7.32,3.57],[25.42,5.04,19.76,3.47],[13.72,5.04,-4.76,1.41],
  ]) {
    const ring=(i:number,r:number,h:number):Point=>{
      const a=PI*i/5, w=1+.16*sin(i*7.73+x);
      return [x+s*(w*r*cos(a)-h*.21),y+s*(h+.073*cos(i*3.7+x)),z+s*r*w*sin(a)*.84];
    };
    for(let i=0;i<10;i++) {
      const j=(i+1)%10;
      const contour=[[1.3,-.16],[1.09,.26],[.79,.43],[.76,.55],[.42,.99],[.28,1.07]];
      for(let k=1;k<contour.length;k++){
        const [r,h]=contour[k-1],[u,v]=contour[k];
        p.face(ring(i,r,h),ring(j,r,h),ring(j,u,v),ring(i,u,v),
          [0,0x5a3849,0x784555,0xd28161,0x714152,0x995f60][k],.82+.26*sin(i*7+x));
      }
      p.tri(ring(i,.28,1.07),ring(j,.28,1.07),[x-.23*s,y+s*1.09,z],0xbd7e66);
    }
  }
  const clusters=[
    [-21.4,5.69,9.2,1.86],[-16.22,5.69,8.71,1.11],[-19.3,5.69,17.89,1.05],[-17.6,5.69,21.81,1.65],
    [-2.52,5.68,10.12,.87],[-2.81,5.68,17.4,.79],[-2.9,5.68,23.61,.78],
    [9.1,5.04,17.61,1.49],[12.38,5.04,16.3,1.07],[17.93,5.04,12.3,2.41],
    [20.58,5.04,8.2,1.66],[19.97,5.04,4.4,1.28],[17.96,5.04,-2.27,1.26],
    [6.49,5.04,6.27,.66],[6.7,5.04,1.16,.73],[12.14,5.04,.95,.58],[12.75,5.04,10.44,.47],
    [-6.65,5.05,.54,.87],[-4.32,5.05,1.37,.83],[-6.37,5.05,-7.61,1.48],
    [-10.33,5.05,-8.25,1.13],[-14.63,5.05,.58,.93],[-17.45,5.05,-1.06,1.58],
    [-20.72,5.05,-6.45,2.22],[-19.15,5.05,-11.47,1.29],
    [-14.72,5.57,-18.87,1.74],[-11.91,5.57,-19.48,1.45],[-7.28,5.57,-20.26,1.37],
    [-2.97,5.57,-21.79,1.59],[8.68,5.57,-17.36,1.24],[11.24,5.57,-20.51,2.29],
  ];
  for(const [x,y,z,s] of clusters) {
    p.drum(x+.15*s,y+.006,z+.17*s,s*1.57,s*1.51,.017,0x774656,8,.71);
    for(let i=0;i<7;i++){
      const theta=i*2.4+x, u=x+cos(theta)*s*1.58,v=z+sin(theta)*s*.95;
      const r=.08+.08*(i%3);
      p.tri([u-r,y+.03,v],[u,y+.03,v-r*.72],[u+r,y+.03,v+r*.51],i%2?0xec9d63:0x89515b);
    }
    for(let i=0;i<5;i++) {
      const a=2.4*i+x,u=x+cos(a)*s*.45*Math.sqrt(i),v=z+sin(a)*s*.31*Math.sqrt(i);
      const r=(.48-.024*i)*s, h=s*(1.45-i*.18+.2*sin(x*i));
      p.drum(u,y+.016,v,r*1.21,r,h,basalt,6);
      p.drum(u,y+h,v,r,r*.76,.18*s,i%2?0x8c5f63:0x755364,6);
    }
    if(s<1) for(let i=0;i<3;i++) {
      const u=x+s*(.29+i*.27),v=z+s*.68;
      p.drum(u,y+.03,v,.139,.111,.17+i*.102,yellow,5);
      p.drum(u,y+.2+i*.102,v,.112,0,.146,0xffec8e,5);
    }
  }
}

// Each stop belongs to the site it serves. The dam control room sits on the
// intake, the summit laboratory has a domed observatory and a weather vane.
function bases(p:Paint) {
  function room(x:number,y:number,z:number,w:number,d:number,h:number,c:number) {
    p.box(x,y,z,w,.23,d,iron);
    p.box(x,y+.23,z,w-.1,h-.23,d-.1,tile);
    p.box(x,y+h-.66,z,w+.03,.43,d+.03,0x286172);
    p.box(x,y+h-.56,z,w+.05,.11,d+.05,aqua);
    for(const side of [-1,1]) {
      for(let i=-1;i<=1;i++) p.box(x+w*.29*i,y+h-.67,z+side*d*.5,.09,.47,.11,tile);
      p.box(x+side*w*.5,y+h-.67,z,.11,.47,.11,tile);
    }
    p.box(x,y+h-.14,z,w+.26,.17,d+.24,iron);
    p.box(x,y+h+.03,z,w+.32,.18,d+.3,c);
    p.box(x,y+h+.21,z,w-.06,.056,d-.08,c);
  }
  const s=section(0);
  p.beam(s(-1.96,-.29,-2.22),s(-1.96,-.29,2.44),1.49,.38,tile);
  p.beam(s(-1.31,-.089,-2.17),s(-1.31,-.089,2.35),.105,.03,yellow);
  room(-18.71,5.69,10.99,3.21,1.82,1.83,roof);
  for(const sign of [-1,1]) p.beam(s(-2.1,-.32,sign*1.25),s(-2.1,1.46,sign*1.25),.12,.12,iron);
  p.beam(s(-1.98,1.49,-1.84),s(-1.98,1.49,1.84),1.38,.17,roof);
  p.beam(s(-1.36,1.48,-1.84),s(-1.36,1.48,1.84),.11,.12,tile);
  for(const x of [-13.06,-11.39]){
    p.drum(x,2.1,8.6,.71,.64,3.73,0xb6b4a9,10);
    p.drum(x,5.82,8.6,.79,.79,.23,tile,10);
  }
  room(-12.22,6.05,8.6,3.26,1.46,.92,0x408d95);
  p.box(-14.85,5.7,8.58,2.79,.26,.87,zinc);
  // Switch house on the outer line and a thermal plant on the western shelf.
  room(18.98,5.04,6.8,2.08,2.24,1.85,0x299798);
  room(-12.1,5.05,.44,2.56,2.03,2.08,roof);
  for(const x of [-10.35,-9.49]) {
    p.drum(x,5.06,1.53,.39,.38,1.82,iron,9);
    p.drum(x,6.67,1.53,.45,.45,.29,0xeb9a3e,9);
    p.drum(x,6.96,1.53,.35,.31,.47,zinc,9);
    p.drum(x,7.43,1.53,.31,.3,.035,iron,9);
  }
  for(let i=0;i<3;i++){
    p.box(-10.9+i*.59,5.1,.1,.21,.29,2.13,0x95bfc1);
    p.box(-10.9+i*.59,5.16,-.94,.25,.32,.24,yellow);
  }
  // Crater platform, glazing, hangar and a split survey dome.
  p.box(2.17,5.58,-18.84,8.4,1.18,3.12,0x887775);
  p.box(2.17,6.76,-18.98,8.45,.19,2.14,tile);
  p.box(2.17,6.955,-18.09,8.25,.03,.078,yellow);
  room(1.47,6.94,-19.12,3.66,1.65,1.54,roof);
  p.box(4.82,6.94,-19.24,2.48,.46,2.3,zinc);
  p.drum(4.82,7.4,-19.24,1.2,1.11,.52,tile,12);
  p.drum(4.82,7.91,-19.24,1.15,1.15,.32,iron,12);
  for(let j=0;j<4;j++) {
    const a=j*PI/8,b=(j+1)*PI/8;
    p.drum(4.82,8.23+sin(a)*1.11,-19.24,1.11*cos(a),1.11*cos(b),(sin(b)-sin(a))*1.11,j%2?0x61d7d5:0x40b9c6,12);
    p.beam([4.82,8.23+sin(a)*1.14,-19.24+cos(a)*1.14],[4.82,8.23+sin(b)*1.14,-19.24+cos(b)*1.14],.15,.11,tile);
  }
  p.drum(4.82,9.31,-19.24,.085,.065,1.09,tile,6);
  p.drum(4.82,10.36,-19.24,.12,.12,.15,yellow,6);
  p.face([4.82,10.35,-19.24],[5.74,10.25,-19.37],[5.51,10.07,-19.32],[4.82,9.95,-19.24],roof);
  // Hot-zone wayfinders are low enough to leave the vehicle silhouette clear.
  for(const i of [3.22,4.81,5.78,6.36,7.21,8.64,11.43,13.74,16.61,17.51]) {
    const at=section(i),side=i<8?-1.54:1.52;
    p.beam(at(side,-1.53),at(side,.58),.105,.105,iron);
    p.beam(at(side,.53),at(side,.86),.25,.26,iron);
    p.beam(at(side,.71),at(side,.84),.28,.28,i>5&&i<8?aqua:yellow);
  }
}

function scenery(root:THREE.Group, roof?:THREE.Group) {
  const p=new Paint(), fx=new Plumes();
  terrain(p);
  magma(p,fx);
  dam(p,fx);
  engineering(p);
  const shell=roof ? new Paint() : p;
  const vent=roof ? new Plumes() : fx;
  lavaTube(shell,vent);
  if(roof) shell.attach(roof,'volcano-tunnel');
  caldera(p,fx,4.71,5.58,-24.8,1.14);
  caldera(p,fx,12.11,5.05,6.25,.397);
  caldera(p,fx,23.9,5.07,-.62,.92);
  outcrops(p);
  bases(p);
  p.attach(root,'volcano-canyon-and-dam');
  const update=fx.build(root);
  if (!roof) return update;
  const steam=vent.build(roof);
  return (time:number) => { update(time); steam(time); };
}

export const volcano: RailScene = {
  route, scenery,
  background:'#e6a17c',title:'かざんと ほうすいダム',startLabel:'ダムの えき',endLabel:'かこうきちえき',
  landmarks(pos) {
    if(pos<2) return [new THREE.Vector3(-10,.27,17.7),new THREE.Vector3(-13,7.3,8.5)];
    if(pos<=4) return [new THREE.Vector3(2.5,.61,15.35)];
    if(pos>=8&&pos<=11) return [new THREE.Vector3(1.4,1.47,-4.36)];
    if(pos>=13&&pos<=15) return [new THREE.Vector3(-13.5,11.7,-13.6)];
    if(pos>=16) return [new THREE.Vector3(4.71,13.2,-24.8)];
    return [];
  },
  enemy(pos,branch) {
    if(pos===18) return new THREE.Vector3(6.45,7.1,-16.8);
    return route.point(pos+(pos===14||pos===4?-.64:.64),branch);
  },
};
