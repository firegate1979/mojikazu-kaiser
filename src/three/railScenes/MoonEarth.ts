import { type BufferGeometry, Color, BackSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  SphereGeometry, Vector3 } from 'three';
import { Paint, type Point } from '../RailArt';

// The CPU fallback sees a flat material colour; WebGL multiplies that
// base by the compensated vertex colours, keeping the original paint.
export function moonTint(geometry:BufferGeometry,hex:number|string) {
  const base=new Color(hex), rgb=geometry.attributes.color;
  for(let i=0;i<rgb.count;i++) {
    rgb.setXYZ(i,rgb.getX(i)/base.r,rgb.getY(i)/base.g,rgb.getZ(i)/base.b);
  }
  return base;
}

// Our home, drawn over a lit sphere. The continents are hand-authored in
// orthographic globe coordinates. Bands of real triangles follow the ocean
// surface, so cloud and land silhouettes roll away at the limb on both views.
export function blueEarth() {
  const globe=new Group();
  globe.name='moon-earth';
  const sphere=new SphereGeometry(1,48,28);
  const ice=new Color(0x83e7ff),blue=new Color(0x2084e0),deep=new Color(0x103793);
  const sun=new Vector3(-.53,.46,.69).normalize(), p=sphere.attributes.position;
  const rgb:number[]=[],v=new Vector3();
  for(let i=0;i<p.count;i++) {
    v.fromBufferAttribute(p,i);
    const lum=v.dot(sun);
    const ocean=deep.clone().lerp(blue,.32+.28*lum+.17*Math.sin(v.y*14+v.x*4));
    rgb.push(...ocean.lerp(ice,Math.max(0,lum*.59)**2).toArray());
  }
  sphere.setAttribute('color',new Float32BufferAttribute(rgb,3));
  const ocean=new Mesh(sphere,new MeshBasicMaterial({color:moonTint(sphere,0x217cde),toneMapped:false,fog:false,vertexColors:true}));
  globe.add(ocean);
  const land=new Paint();
  const project=(x:number,y:number,base:number):Point=>{
    const z=Math.sqrt(Math.max(0,1-x*x-y*y));
    return [x*base,y*base,z*base];
  };
  // Strips [height, left edge, right edge], split into short curved bays.
  const patch=(rows:number[][],color:number,base=1.009)=>{
    for(let i=0;i<rows.length-1;i++) {
      const [a,b,c]=rows[i], [d,e,f]=rows[i+1];
      const m=Math.max(1,Math.ceil(Math.abs(a-d)*18));
      const n=Math.ceil(Math.max(c-b,f-e)*16);
      const at=(u:number,v:number)=>{
        const x=(1-u)*(b+(e-b)*v)+u*(c+(f-c)*v);
        return project(x,a+(d-a)*v,base);
      };
      for(let j=0;j<n;j++) for(let k=0;k<m;k++) {
        const q=at(j/n,k/m);
        land.face(q,at((j+1)/n,k/m),at((j+1)/n,(k+1)/m),at(j/n,(k+1)/m),color,
          .77-.31*q[0]+.25*q[1]);
      }
    }
  };
  patch([[.82,-.52,-.4],[.73,-.58,.17],[.68,-.46,.42],[.59,-.71,.48],[.49,-.73,.27],
    [.39,-.69,.09],[.33,-.82,.14],[.25,-.72,.04],[.18,-.58,-.07],[.12,-.45,-.16],[.05,-.37,-.28]],0x65d3a8);
  patch([[.35,-.55,-.31],[.06,-.46,-.15],[-.01,-.38,-.21],[-.21,-.21,-.2]],0x8dd881,1.016);
  patch([[.51,.29,.32],[.32,.22,.32],[.22,.09,.29],[.14,.03,.23],[.08,.04,.06]],0xcbefd3);
  patch([[.02,-.38,-.34],[-.1,-.28,-.03],[-.17,-.24,-.03],[-.22,-.09,-.05]],0x6be8b2);
  patch([[-.19,.08,.14],[-.24,.07,.27],[-.31,.19,.34],[-.33,.29,.31]],0x7bca85);
  patch([[-.28,-.15,-.07],[-.37,-.22,.09],[-.35,.08,.19],[-.52,-.42,.22],[-.65,-.39,.19],
    [-.59,-.14,.16],[-.71,.03,.12]],0xe5c575);
  patch([[.56,.63,.69],[.45,.55,.79],[.34,.73,.84],[.22,.65,.9],[.11,.71,.91],[.06,.82,.87]],0x69e7ae);
  patch([[-.06,.75,.85],[-.12,.59,.87],[-.25,.56,.88],[-.29,.44,.78],[-.41,.65,.8],
    [-.53,.56,.74],[-.69,.52,.56]],0x8dd480);
  patch([[-.78,-.1,.06],[-.83,-.35,.25],[-.87,-.42,.39],[-.91,-.29,.34],[-.96,-.15,.13]],0xf9fcff);
  const islands=land.attach(globe,'moon-earth-continents');
  islands.material.color.copy(moonTint(islands.geometry,0x76d8aa));
  const clouds=new Paint();
  for(const [x,y,w,h] of [[-.41,.54,.45,.06],[.39,.4,.39,.056],[.61,.58,.15,.04],
    [-.26,-.18,.48,.03],[.7,-.22,.2,.041],[-.59,-.45,.15,.036],[.19,-.59,.29,.041]]) {
    for(let i=0;i<22;i++){
      const point=(j:number,k:number)=>{
        const u=j/22;
        return project(x+(2*u-1)*w,y+.031*Math.sin(7*u)+k*h*Math.sin(Math.PI*u),1.032);
      };
      clouds.face(point(i,-1),point(i,1),point(i+1,1),point(i+1,-1),0xf2fcff);
    }
  }
  clouds.attach(globe,'moon-earth-clouds');
  const rim=new Mesh(new SphereGeometry(1.046,48,24),new MeshBasicMaterial({
    color:0x96f6ff,side:BackSide,toneMapped:false,fog:false,transparent:true,opacity:.65,depthWrite:false,
  }));
  globe.add(rim);
  return globe;
}

// Shared physical receiver on the station and the battle deck. Local +Y
// runs from the gimbal through the golden feed toward the blue Earth.
export function parabolicDish(origin:Vector3, earth:Vector3, scale=1) {
  const dish=new Group(), p=new Paint();
  dish.name='moon-dish';
  dish.position.copy(origin);
  dish.quaternion.setFromUnitVectors(new Vector3(0,1,0),earth.clone().sub(origin).normalize());
  dish.scale.setScalar(scale);
  const at=(i:number,u:number,h=0):Point=>{
    const a=Math.PI*i/16;
    return [2.4*u*Math.cos(a),.24+.82*u*u+h,2.4*u*Math.sin(a)];
  };
  for(let i=0;i<32;i++) {
    for(let j=0;j<6;j++) {
      const u=j/6,v=(j+1)/6;
      p.face(at(i,u),at(i,v),at(i+1,v),at(i+1,u),i%4===0?0xabc5ea:0xf0fcff,.9+.1*Math.cos(i*.2));
      p.face(at(i,u,-.14),at(i,v,-.14),at(i+1,v,-.14),at(i+1,u,-.14),i%4===0?0x708db5:0xb1bfe4);
    }
    p.face(at(i,1,-.14),at(i,1),at(i+1,1),at(i+1,1,-.14),0x4bebfa);
    if(i%8===0) {
      p.beam(at(i,.91),[0,2.6,0],.082,.082,0x45557e);
      p.beam(at(i,.97,-.14),[0,0,0],.1,.1,0x6883ac);
    }
  }
  p.drum(0,-.33,0,.48,.48,.7,0x284472,12);
  p.drum(0,.36,0,.58,.46,.2,0x02bedb,12);
  p.drum(0,2.24,0,.18,.28,.47,0xff9f30,12);
  p.drum(0,2.71,0,.28,.18,.17,0xfff19e,12);
  const surface=p.attach(dish,'moon-reflector');
  surface.material.color.copy(moonTint(surface.geometry,0x9baee2));
  return dish;
}
