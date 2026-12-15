import * as THREE from 'three';
import { Paint, type Point } from '../RailArt';
import type { RailMotion } from '../RailScene';

const {sin,cos,PI}=Math;
const gold=0xffbe42, ivory=0xffffde, pupil=0x152944;

/** Low-poly ovals. Static lighting painted into the vertices, like RailArt.
 * The head, even with eyes, cheeks, mouth and crest, takes one draw. */
export function oval(p:Paint,x:number,y:number,z:number,rx:number,ry:number,rz:number,ink:number,n=8,rings=5) {
  const at=(i:number,j:number):Point=>{
    const a=i*2*PI/n,b=(j/rings-.5)*PI;
    return [x+rx*cos(a)*cos(b),y+ry*sin(b),z+rz*sin(a)*cos(b)];
  };
  for(let j=0;j<rings;j++) for(let i=0;i<n;i++) {
    const a=(i+.5)*2*PI/n,b=((j+.5)/rings-.5)*PI;
    const gain=.81+.19*sin(b)+(.15*sin(a)-.12*cos(a))*cos(b);
    if(j) p.tri(at(i,j),at(i+1,j),at(i+1,j+1),ink,gain);
    if(j+1<rings) p.tri(at(i,j),at(i+1,j+1),at(i,j+1),ink,gain);
  }
}

// A tapered profile in the XY plane for a continuous tail or arching neck.
// Warmer scales on the throat face the engine; the dorsal plates are amber.
function arch(p:Paint,sections:Point[],skin:number,throat:number) {
  const rings=sections.map(([x,y,r],i)=>{
    const a=sections[Math.max(i-1,0)],b=sections[Math.min(i+1,sections.length-1)];
    const theta=Math.atan2(b[1]-a[1],b[0]-a[0]);
    return Array.from({length:10},(_,k):Point=>[
      x+r*sin(theta)*cos(k*PI/5),y-r*cos(theta)*cos(k*PI/5),r*sin(k*PI/5),
    ]);
  });
  for(let j=1;j<rings.length;j++) for(let i=0;i<10;i++) {
    const a=rings[j-1],b=rings[j],k=(i+1)%10;
    p.face(a[i],a[k],b[k],b[i],i===0||i===9?throat:skin,.82+.17*sin((i+.5)*PI/5));
  }
}

export function makeSauropod(root:THREE.Group,child=false) {
  const skin=child?0xffa033:0x27babc, throat=child?0xffeb8e:0xb0f9d7;
  const trim=child?0xcf4130:0x14688b, name=child?'calf':'parent';
  const group=new THREE.Group();
  group.name='sauropod-'+name;
  root.add(group);
  const shade=new Paint();
  shade.drum(.06,.006,0,1.79,1.79,.008,0x568b49,12,.53);
  shade.drum(0,.014,0,1.34,1.34,.008,0x406b43,10,.54);
  shade.attach(group,'contact-'+name);

  // Four feet use one geometry. The stride has a planted and a lifted half.
  const leg=new Paint();
  leg.drum(0,-1.13,0,.306,.28,.18,trim,10);
  leg.drum(0,-.95,0,.28,.34,.94,skin,10);
  oval(leg,0,-.065,0,.34,.32,.34,skin);
  for(const z of [-.15,0,.15]) oval(leg,.245,-1.049,z,.102,.085,.082,ivory,6,3);
  const foot=leg.attach(group,'foot-'+name);
  const feet=Array.from({length:4},(_,i)=>{
    const m=i?foot.clone():foot;
    if(i) group.add(m);
    const x=i<2?-.69:.64, z=i%2===0?-.42:.42;
    m.position.set(x,1.14,z);
    return {m,x,offset:[0,PI,PI*1.46,PI*.46][i]};
  });
  const body=new THREE.Group();
  group.add(body);
  const trunk=new Paint();
  oval(trunk,0,1.45,0,1.44,.91,.91,skin,14,8);
  oval(trunk,.1,1.14,0,1.175,.593,.827,throat,12,6);
  for(const side of [-1,1]) {
    for(let i=0;i<4;i++) {
      const x=-.89+i*.445,y=1.76+.13*sin(i*2.54);
      const z=side*.905*Math.sqrt(1-(x/1.44)**2-((y-1.45)/.91)**2);
      oval(trunk,x,y,z,.162,.141,.065,trim,7,4);
      oval(trunk,x+.129,y+.123,z*.966,.046,.049,.04,ivory,5,3);
    }
  }
  for(let i=0;i<5;i++) {
    const x=-1.11+i*.36;
    oval(trunk,x,1.45+.91*Math.sqrt(1-(x/1.44)**2),0,.159,.19+.075*sin(.78*i),.112,child?trim:gold);
  }
  trunk.attach(body,'body-'+name);

  const brush=new Paint();
  arch(brush,[[0,0,.576],[-.61,-.13,.397],[-1.24,-.35,.243],[-1.94,-.48,.146],
    [-2.49,-.32,.087],[-2.8,-.07,0]],skin,skin);
  for(let i=0;i<4;i++) oval(brush,-.43-.355*i,.37-.193*i,0,.145,.198-.023*i,.093,child?trim:gold);
  const tail=brush.attach(body,'tail-'+name);
  tail.position.set(-.765,1.49,0);

  const neck=new THREE.Group(), chin=new THREE.Group();
  neck.name='neck-'+name;
  neck.position.set(.743,1.41,0);
  body.add(neck);
  const base=new Paint();
  arch(base,[[-.12,-.145,.593],[.36,.239,.508],[.59,.77,.414],[.63,1.331,.344]],skin,throat);
  for(let i=0;i<3;i++) oval(base,-.034+.144*i,.61+.311*i,0,.13,.163,.104,child?trim:gold);
  base.attach(neck,'throat-'+name);
  chin.position.set(.63,1.331,0);
  neck.add(chin);
  const reach=new Paint();
  oval(reach,0,0,0,.353,.337,.344,skin);
  arch(reach,[[0,0,.344],[.018,.39,.33],[.11,.76,.322],[.387,1.108,.312]],skin,throat);
  for(let i=0;i<3;i++) oval(reach,-.285+.092*i*i,.166+.342*i,0,.118,.14,.083,child?trim:gold);
  reach.attach(chin,'upper-neck-'+name);

  const face=new Paint();
  oval(face,0,.013,0,.686,.604,.559,skin,14,8);
  oval(face,.471,-.095,0,.602,.346,.514,throat,12,6);
  for(const sign of [-1,1]) {
    oval(face,.153,.181,sign*.485,.248,.275,.092,ivory,10,6);
    oval(face,.217,.177,sign*.566,.148,.193,.05,pupil);
    oval(face,.26,.259,sign*.61,.051,.06,.027,0xffffff,6,4);
    oval(face,-.112,-.13,sign*.54,.143,.087,.042,0xff886b);
    oval(face,.867,.111,sign*.182,.061,.036,.06,trim,6,4);
    const lip:Point[]=[[.389,-.116,sign*.513],[.51,-.208,sign*.498],
      [.769,-.205,sign*.418],[.995,-.18,sign*.236],[1.064,-.171,0]];
    for(let i=1;i<lip.length;i++) face.beam(lip[i-1],lip[i],.036,.035,pupil);
  }
  for(let i=0;i<3;i++) oval(face,-.112-.214*i,.61-.081*i*i,0,.155,.218-i*.027,.1,child?trim:gold);
  const head=face.attach(chin,'head-'+name);
  head.position.set(.491,1.146,0);
  head.scale.setScalar(child?1.27:1);

  const phase=child?1.73:0;
  function pose(time:number,stride:number,walk:boolean,look=.5) {
    const step=walk?stride+phase:0;
    body.position.y=walk?.043*sin(step*2):.019*sin(time*1.71+phase);
    for(const {m,x,offset} of feet) {
      const t=step+offset;
      m.position.x=x+(walk?-.217*sin(t):0);
      m.position.y=1.14+(walk?.18*Math.max(0,-cos(t)):0);
      m.rotation.z=walk?-.155*sin(t):0;
    }
    tail.rotation.y=.17*sin(time*1.31+phase)+(walk?.096*cos(step):0);
    neck.rotation.z=.203+.055*cos(time*1.18+phase)-(walk?.064+.033*cos(step):0);
    neck.rotation.y=.158-.613*look;
    chin.rotation.z=.115*sin(time*.96+phase)-.233*look;
    chin.rotation.y=-.23*look;
    head.rotation.x=.084*cos(time*1.44+phase);
    head.rotation.y=-.439-.352*look;
    head.rotation.z=.104*sin(time*1.35+phase)-.082*look;
  }
  pose(0,0,false);
  return { group,pose };
}

/** The two tracks through the fern meadow are further from the rail than
 * the reach of any limb. They end before the switch, not at the next loop
 * of the S. Position comes from actual rendered X, including a loaded save. */
export function buildFamily(root:THREE.Group) {
  const big=makeSauropod(root),small=makeSauropod(root,true);
  big.group.scale.setScalar(1.2);
  small.group.scale.setScalar(.718);
  const nod=(x:number,d:number)=>Math.max(0,1-Math.abs(x-d)/4.5);
  const update=(time:number,motion?:Readonly<RailMotion>)=>{
    const x=!motion?-21:motion.along>=13?14:motion.position.x;
    const run=THREE.MathUtils.clamp((x+21)*.463,0,12.63);
    const walk=!!motion?.moving && run>0 && run<12.63 && !motion.reduced;
    big.group.position.set(-12.37+run,4.2,9.46-.096*run-.325*sin(run*.476));
    big.group.rotation.y=.108+.157*cos(run*.476);
    small.group.position.set(-16.275+run*.941,4.2,11.55+.282*cos(run*.47));
    small.group.rotation.y=.091+.162*sin(run*.47);
    big.pose(time,run*2.04,walk,nod(x,big.group.position.x));
    small.pose(time,run*3.38,walk,nod(x,small.group.position.x));
  };
  update(0);
  return update;
}
