import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BlockHouse, SpatialPlane } from '../learning/spatial';
import { spatialAim, spatialPose } from './SpatialScene';
import { disposeTree, type XYZ } from './geometry';

/** The viewer and the photographer are different cameras. Only the latter
 * defines the photograph. No choice, correct index or projected color layout
 * is available to the photographer model. Its lens lies on the scoring axis. */
export function stationLens(house:BlockHouse, plane:SpatialPlane) {
  const roof=Math.max(1,...house.stacks.map(s=>s.length));
  const target=new T.Vector3(0,roof/2,0);
  const axis=new T.Vector3(0,0,1).applyQuaternion(spatialPose(plane));
  const above=plane==='top';
  const face=above ? roof/2 : (plane==='front'?house.rows:house.cols)/2;
  // Enough parallax even for the steep roof inspection. Switching the
  // viewer never slides the photographer to a different side or a new spot.
  const distance=above ? 5.5+(house.cols+house.rows)*.71 : face+3.10;
  const lens=target.clone().addScaledVector(axis,distance);
  const stop=target.clone().addScaledVector(axis,face+.12);
  // The far ellipse circumscribes the photographed rectangle. It depends
  // on the station's size, never on the correct pattern of occupied cells.
  const rx=(plane==='right'?house.rows:house.cols)*.72;
  const ry=(above?house.rows:roof)*.72;
  return {lens,stop,axis,above,roof,rx,ry};
}

/** All coordinates below are relative to the lens. The worker stands at
 * +Z looking down the barrel toward -Z. The two side setups are mirrors.
 * For a roof photo a second harness supports the pilot over a down-facing
 * lens. Prelight each vertex and batch the entire opaque toy in one draw. */
function photographer(plane:SpatialPlane) {
  const above=plane==='top';
  const pieces:T.BufferGeometry[]=[];
  const light=new T.Vector3(.42,.82,.39).normalize();
  const paint=(geometry:T.BufferGeometry,color:string,at:XYZ,rotation:XYZ=[0,0,0])=>{
    geometry.rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2]).translate(...at);
    const normals=geometry.getAttribute('normal'), normal=new T.Vector3();
    const rgb=new T.Color(color), colors=new Float32Array(normals.count*3);
    for(let i=0;i<normals.count;i++) {
      const sun=light.dot(normal.fromBufferAttribute(normals,i));
      const k=.52+.53*Math.max(0,sun)+.13*normal.y;
      colors[3*i]=rgb.r*k; colors[3*i+1]=rgb.g*k; colors[3*i+2]=rgb.b*k;
    }
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
    pieces.push(geometry);
  };
  const box=(at:XYZ,size:XYZ,ink:string,r?:XYZ)=>paint(new T.BoxGeometry(...size),ink,at,r);
  const ball=(at:XYZ,size:XYZ,ink:string,r?:XYZ)=>
    paint(new T.SphereGeometry(1,16,10).scale(...size),ink,at,r);
  const disc=(at:XYZ,radius:number,h:number,ink:string,r?:XYZ)=>
    paint(new T.CylinderGeometry(radius,radius,h,20),ink,at,r);
  const link=(a:XYZ,b:XYZ,r:number,ink:string)=>{
    const start=new T.Vector3(...a), end=new T.Vector3(...b),delta=end.clone().sub(start);
    const rod=new T.CylinderGeometry(r,r,delta.length(),10);
    rod.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()));
    paint(rod,ink,start.lerp(end,.5).toArray());
  };
  const navy='#142746', white='#fffcdf', blue='#2186e5', gold='#ffb627', aqua='#87fbff';
  const x=above?0:-.66, z=above?-.81:1, y=above?1.09:.19;
  if(above) {
    // Wing-mounted fans, rescue stripes, bumper and under-slung camera.
    box([0,.46,-.74],[1.55,.28,.97],white);
    box([0,.47,-.74],[1.59,.11,1],blue);
    box([0,.62,-.74],[1.29,.08,.80],navy);
    for(const s of [-1,1]) {
      disc([1.02*s,.51,-.72],.446,.18,navy);
      disc([1.02*s,.61,-.72],.405,.05,aqua);
      disc([1.02*s,.64,-.72],.344,.05,navy);
      box([1.02*s,.69,-.72],[.65,.048,.12],white,[0,s*.69,0]);
      disc([1.02*s,.73,-.72],.133,.11,gold);
      link([s*.47,.43,-.66],[s*.38,.59,0],.072,blue);
    }
  } else {
    // Yellow standing mats with a notch in front and two bars at the side.
    const stripe=plane==='front'?navy:'#146c90';
    box([x,-1.18,z],[1.55,.19,1.33],navy);
    box([x,-1.062,z],[1.54,.085,1.31],gold);
    box([x,-1.013,z],[1.39,.027,1.11],'#ffdf4a');
    for(const dz of plane==='front'?[.42]:[.29,.43]) box([x,-.99,z+dz],[.53,.018,.082],stripe);
    for(const s of [-1,1]) {
      box([x+s*.18,-.72,z],[.24,.51,.26],blue);
      box([x+s*.18,-.88,z-.04],[.30,.23,.46],navy);
    }
  }
  // Bright cap, earmuffs, bib, sleeves and two mitts gripping the camera.
  const face=above?1:-1;
  ball([x,y-.51,z],[.398,.43,.32],blue);
  box([x,y-.53,z-face*.28],[.42,.31,.10],navy);
  box([x,y-.49,z-face*.34],[.31,.075,.035],white);
  ball([x,y,z],[.423,.423,.41],'#ffbe83');
  ball([x,y+.092,z-face*.079],[.439,.39,.39],'#71352a');
  for(const s of [-1,1]) {
    ball([x+s*.40,y,z],[.111,.173,.159],navy);
    ball([x+s*.45,y,z],[.086,.115,.12],aqua);
    ball([x+s*.16,y+.01,z+face*.376],[.047,.093,.036],navy);
    const hand:XYZ=[s*.41,above?.58:0,above?.015:.50];
    link([x+s*.27,y-.46,z],hand,.133,blue);
    ball(hand,[.144,.153,.153],white);
  }
  disc([x,y+.204,z+face*.036],.513,.081,navy);
  disc([x,y+.255,z+face*.036],.52,.056,gold);
  ball([x,y+.239,z],[.475,.335,.472],gold);
  box([x,y+.352,z+face*.421],[.203,.151,.069],white);
  // A reflective band wraps over the safety helmet. Seen from the roof
  // it still reads as a worker's hat rather than an extra cargo symbol.
  ball([x,y+.254,z],[.076,.343,.469],white);
  box([x,y+.349,z-face*.419],[.27,.10,.063],navy);
  // Black-and-white camera body and telescoping rings. The first glass
  // surface is at the origin; the cone never starts from the actor's feet.
  box(above?[0,.54,0]:[0,0,.54],above?[.84,.37,.52]:[.84,.58,.37],navy);
  box(above?[0,.736,0]:[0,0,.736],above?[.48,.058,.34]:[.48,.34,.058],aqua);
  box(above?[0,.55,.237]:[0,.31,.54],[.30,.13,.19],white);
  ball(above?[.29,.737,.16]:[.29,.315,.56],[.09,.09,.09],'#ff543c');
  for(const [d,r,h,ink] of [
    [.348,.237,.18,white],[.226,.198,.16,navy],[.145,.242,.056,gold],
    [.077,.238,.099,navy],[.019,.205,.038,aqua],
  ] as const) disc(above?[0,d,0]:[0,0,d],r,h,ink,above?undefined:[Math.PI/2,0,0]);
  const combined=mergeGeometries(pieces);
  for(const piece of pieces) piece.dispose();
  if(above) combined.rotateY(Math.PI/4);
  if(plane==='right') {
    // Swap X and Z, restoring winding after the reflection.
    combined.scale(-1,1,1).rotateY(Math.PI/2);
    const idx=combined.index!;
    for(let i=0;i<idx.count;i+=3) {
      const a=idx.getX(i);
      idx.setX(i,idx.getX(i+1)); idx.setX(i+1,a);
    }
  }
  return new T.Mesh(combined,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
}

export function stationObserver(house:BlockHouse,plane:SpatialPlane) {
  const {lens,stop,rx,ry}=stationLens(house,plane);
  const rig=new T.Group(), shaft=new T.Group(), actor=photographer(plane);
  rig.position.copy(lens);
  rig.add(actor,shaft);
  // Local +Y travels from the glass towards the subject. No point of the
  // translucent beam enters the block volume or changes a block material.
  shaft.quaternion.copy(spatialPose(plane)).multiply(
    new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2));
  const length=stop.distanceTo(lens);
  const lit=(shape:T.BufferGeometry,opacity:number,ink:string,owner=shaft)=>{
    // The cue is real 3D geometry, but its light must not tint a decal.
    // Keep its projected contour; depth-test at the back of this isolated
    // workbench so the opaque blocks and gloves win even in a steep view.
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
      uniforms:{tint:{value:new T.Color(ink)},strength:{value:opacity}},
      vertexShader:`void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position.z=.98*gl_Position.w;
      }`,
      fragmentShader:`uniform vec3 tint; uniform float strength;
      void main(){
        gl_FragColor=vec4(tint,strength);
        #include <colorspace_fragment>
      }`,
    });
    material.forceSinglePass=true;
    owner.add(new T.Mesh(shape,material));
  };
  lit(new T.CylinderGeometry(1,.064,length,32,1,true)
    .scale(rx,1,ry).translate(0,length/2,0),.17,'#ffef98');
  lit(new T.CylinderGeometry(.19,.045,length,12,1,true).translate(0,length/2,0),.17,'#fffcda');
  lit(new T.TorusGeometry(1,.015,6,32).rotateX(Math.PI/2)
    .scale(rx,1,ry).translate(0,length,0),.55,'#fff6a3');
  // Keep the bright arrow legible even if the lens is nearly end-on.
  // Its anchor is on the physical axis; only the sign swivels to the viewer.
  const guide=new T.Group(), along=stop.clone().sub(lens);
  const arrow=new T.Shape([[-.20,.34],[.22,0],[-.20,-.34],[-.09,0]].map(([x,y])=>new T.Vector2(x,y)));
  lit(new T.ExtrudeGeometry(arrow,{depth:.04,bevelEnabled:false}),.90,'#fff9bc',guide);
  rig.add(guide);
  const local=new T.Vector3(), inverse=new T.Quaternion();
  const extend=(t:number,pose:T.Quaternion)=>{
    shaft.scale.y=.12+.88*t;
    local.copy(along).applyQuaternion(inverse.copy(pose).invert());
    guide.position.copy(along).multiplyScalar(guideFraction(Math.hypot(local.x,local.y)));
    guide.quaternion.copy(pose); guide.rotateZ(Math.atan2(local.y,local.x));
    guide.scale.setScalar(Math.min(1,t*2));
    guide.visible=t>.35;
  };
  return {rig,actor,shaft,guide,extend,dispose:()=>disposeTree(rig)};
}

const guideFraction=(len:number)=>Math.min(.33,.62/Math.max(.01,len));
const project=(point:T.Vector3,inverse:T.Quaternion)=>point.clone().sub(spatialAim('camera')).applyQuaternion(inverse);
export function stationFrame(house:BlockHouse,plane:SpatialPlane,pose:T.Quaternion,solved:boolean) {
  const {lens,stop,roof,above,rx,ry}=stationLens(house,plane);
  const inverse=pose.clone().invert();
  const frame=new T.Box3();
  const onScreen=(v:T.Vector3)=>project(v,inverse);
  const add=(at:T.Vector3,a:number,b:number,c:number)=>{
    for(const x of [-a,a]) for(const y of [-b,b]) for(const z of [-c,c]) {
      frame.expandByPoint(onScreen(new T.Vector3(x,y,z).add(at)));
    }
  };
  add(new T.Vector3(0,roof/2,0),house.cols/2,roof/2,house.rows/2);
  // Pull in continuously as the invisible photographer hands over their
  // viewpoint; an interrupted level-four inspection may start at any angle.
  const f=solved ? Math.min(1,pose.angleTo(spatialPose(plane))/.59) : 1;
  if(f>0) {
    const subject=frame.clone();
    add(new T.Vector3(0,-.14,0),house.cols/2+.18,.14,house.rows/2+.18);
    const end=onScreen(lens);
    // Exact screen bounds of the beam ellipse. Avoid iterative screen
    // fitting or chasing the animated leading edge as the light grows.
    const basis=inverse.clone().multiply(spatialPose(plane));
    const u=new T.Vector3(rx,0,0).applyQuaternion(basis);
    const v=new T.Vector3(0,ry,0).applyQuaternion(basis);
    const side=new T.Vector3(Math.hypot(u.x,v.x),Math.hypot(u.y,v.y),0);
    frame.expandByPoint(onScreen(stop).add(side)); frame.expandByPoint(onScreen(stop).sub(side));
    if(above) {
      frame.expandByPoint(end.clone().add(new T.Vector3(1.59,2.17,0)));
      frame.expandByPoint(end.clone().add(new T.Vector3(-1.59,-.59,0)));
    } else {
      const right=plane==='right';
      frame.expandByPoint(end.clone().add(new T.Vector3(right?1.81:-1.81,-1.54,0)));
      add(lens.clone().add(right?new T.Vector3(.87,-.25,-.535):new T.Vector3(-.535,-.25,.87)),
        right?.86:.96,1.04,right?.96:.86);
    }
    subject.min.lerp(frame.min,f); subject.max.lerp(frame.max,f);
    frame.copy(subject);
  }
  const center=frame.getCenter(new T.Vector3()), size=frame.getSize(new T.Vector3());
  return {x:center.x,y:-center.y,w:size.x+.35,h:size.y+.35};
}

/** The painter fallback has no canvas. Anchor the glove camera to the same
 * projected lens, and paint the spotlight behind the blocks, never over a
 * symbol. The silhouette turns with the direction of its projected beam. */
export function StationObserverSvg({house,plane,pose}:{
  house:BlockHouse; plane:SpatialPlane; pose:T.Quaternion;
}) {
  const {lens,stop,above,rx,ry}=stationLens(house,plane);
  const inverse=pose.clone().invert(), p=project(lens,inverse), q=project(stop,inverse);
  const dir=plane==='right'?-1:1;
  const pitch=Math.atan2(p.y-q.y,dir*(q.x-p.x))*180/Math.PI;
  const len=Math.hypot(q.x-p.x,q.y-p.y);
  const basis=inverse.clone().multiply(spatialPose(plane));
  const u=new T.Vector3(rx,0,0).applyQuaternion(basis), v=new T.Vector3(0,ry,0).applyQuaternion(basis);
  // Project the cone as the hull of the lens and its elliptical rim.
  // Find both tangents in circle coordinates, then map them back to the
  // skewed ellipse. A screen-aligned triangle misses wide, one-row roofs.
  const center=new T.Vector2(dir*(q.x-p.x),p.y-q.y);
  const a=new T.Vector2(dir*u.x,-u.y), b=new T.Vector2(dir*v.x,-v.y);
  const eye=new T.Vector2(b.cross(center),center.cross(a)).divideScalar(a.cross(b));
  const angle=eye.angle(), arc=Math.acos(Math.min(1,1/eye.length()));
  const edge=(t:number)=>center.clone().addScaledVector(a,Math.cos(t)).addScaledVector(b,Math.sin(t)).toArray().join(',');
  const rim=`matrix(${a.x} ${a.y} ${b.x} ${b.y} ${center.x} ${center.y})`;
  const trim='#ffca42';
  return <g transform={`translate(${p.x} ${-p.y}) scale(${dir} 1)`} fill="#163358" stroke="#142746" strokeWidth=".05" strokeLinejoin="round">
    <g stroke="none" opacity=".32" fill="#ffef98">
      <polygon points={`0,0 ${edge(angle-arc)} ${edge(angle+arc)}`}/>
      <circle transform={rim} r="1"/>
    </g>
    <g transform={`rotate(${pitch})`} stroke="#fff49a" fill="#fff4a3">
      <path d={`M0 0 H${len}`} strokeWidth=".15" strokeOpacity=".44"/>
      <path transform={`translate(${guideFraction(len)*len} 0)`} d="M-.2 -.34L.22 0L-.2 .34L-.09 0Z" fill="#fff9bc" stroke="none"/>
    </g>
    <circle transform={rim} r="1" fill="none" stroke="#fff6a3" strokeWidth=".04" strokeOpacity=".55"/>
    <g transform={above?'translate(0 -1)':'translate(-1 .25)'}>
      {above ? <>
        <rect x="-.99" y="-.08" width="1.98" height=".51" rx=".21" fill="#fffcdf"/>
        <path d="M-.89 .26H.89" stroke="#2381dd" strokeWidth=".12"/>
        {[-1,1].map(i=><g key={i} transform={`translate(${i*1.04} 0)`}>
          <ellipse rx=".45" ry=".26" stroke="#87fbff" strokeWidth=".09"/>
          <path d="M-.33 .01L.33 -.07" stroke="#fff" strokeWidth=".09"/>
          <circle r=".108" fill="#ffb627"/>
        </g>)}
      </> : <>
        <path d="M-.77 1.08L-.48 .62H.55L.78 1.08L.62 1.24H-.63Z" fill={trim}/>
        <path d="M-.51 1L-.35 .71H.38L.58 1Z" fill="#ffeb71"/>
        {[-1,1].map(i=><rect key={i} x={i*.19-.15} y=".33" width=".30" height=".58" rx=".08"/>)}
      </>}
      <rect x="-.37" y="-.21" width=".75" height=".75" rx=".18" fill="#2397ef"/>
      <circle cy="-.37" r=".45" fill={above?'#ffcc90':'#743b31'}/>
      <path d="M-.49 -.49A.49 .46 0 0 1 .49 -.49Z" fill="#ffb627"/>
      <rect x="-.55" y="-.57" width="1.1" height=".11" rx=".05" fill="#ffdb4a"/>
      <path d="M0 -.82V-.61" stroke="#fffcd8" strokeWidth=".13"/>
      {above ? <>
        <ellipse cx="-.12" cy="-.30" rx=".046" ry=".085"/>
        <ellipse cx=".22" cy="-.30" rx=".046" ry=".085"/>
      </> : <>
        <rect x="-.28" y=".15" width=".46" height=".22" rx=".04" fill="#163358"/>
        <path d="M-.19 .24H.10" stroke="#fffcdf" strokeWidth=".065"/>
        <circle cx=".39" cy="-.24" r=".136" fill="#87fbff"/>
      </>}
    </g>
    {!above && <path d={`M-.74 .47L${-.54*Math.cos(pitch*Math.PI/180)} ${-.54*Math.sin(pitch*Math.PI/180)}`}
      stroke="#2397ef" strokeWidth=".24" strokeLinecap="round"/>}
    <g transform={`rotate(${pitch})`}>
      <rect x="-.8" y="-.29" width=".52" height=".59" rx=".08" fill="#142746" stroke="#fff"/>
      <circle cx="-.51" cy="-.13" r=".065" fill="#ff6147" stroke="none"/>
      <rect x="-.30" y="-.19" width=".29" height=".38" fill="#ffce4c"/>
      <rect x="-.11" y="-.22" width=".11" height=".44" rx=".035" fill="#87fbff"/>
      <circle cx="-.54" cy=".24" r=".145" fill="#fff"/>
    </g>
  </g>;
}
