import * as T from 'three';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { WorldId } from '../game/worlds';
import type { Robot } from '../game/parts';
import { cyl, ease, easeOut, ext, grp, mergeStatic, mesh, PI, seg, TAU } from './geometry';
import { mount, useSurface } from './Stage3D';

export const gateDuration=2.8;
type Prop={
  from:WorldId; robot:Robot; stars:number; clock:RefObject<number>;
  onFrame:(age:number)=>void; onFallback:()=>void; onReady:()=>void;
};

// Pixel-aligned to the postcard behind the hinged doors. No texture loader,
// offscreen framebuffer, second context, or postprocessing passes.
const colors:Record<WorldId,[string,string,string]>={
  ocean:['#13427a','#308ccc','#7cfff4'], dino:['#334848','#a09169','#acfa73'],
  volcano:['#622942','#a04633','#ffbc51'],city:['#71335d','#cb657a','#ffe2ba'],
  abyss:['#123b65','#236d88','#a3fff5'],toy:['#773c74','#e0a05c','#ffe892'],desert:['#68544d','#b78b5c','#fff0b0'],
  skyrail:['#1d5480','#71a7bf','#ffedb3'],moon:['#223568','#5b72a4','#abedff'],
  snow:['#155080','#419abf','#bcffff'],space:['#432e83','#7250cc','#deb7ff'],
};

function buildGate(scene:T.Scene,from:WorldId){
  const frame=grp(scene,undefined,undefined,'station-arch');
  const [dark,bright,lit]=colors[from];
  const enamel=(color:string)=>new T.MeshStandardMaterial({color,roughness:.6,metalness:.12,flatShading:true});
  const lamp=(color:string)=>new T.MeshBasicMaterial({color,toneMapped:false});
  const base=enamel(dark),face=enamel(bright),brass=enamel('#ffb437'),rim=enamel('#fff2a0');
  const ink=enamel('#142b4e'),white=enamel('#fffcdb'),red=enamel('#e64136');
  const light=lamp(lit),hot=lamp('#fff5ae'),jade=enamel('#43ad5b');
  const box=new T.BoxGeometry(),ball=new T.SphereGeometry(1,12,9);
  const band=(p:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,d=8)=>
    mesh(box,m,p,[x,y,z],undefined,[w,h,d]);
  function relief(p:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,cut=12){
    const a=w/2,b=h/2;
    return mesh(ext([[-a+cut,b],[a-cut,b],[a,b-cut],[a,cut-b],[a-cut,-b],
      [cut-a,-b],[-a,cut-b],[-a,b-cut]],10,2,1),m,p,[x,y,z]);
  }
  const jewel=(p:T.Object3D,m:T.Material,x:number,y:number,z:number,r:number)=>
    mesh(ball,m,p,[x,y,z],undefined,[r,r,r*.58]);
  const disk=(p:T.Object3D,m:T.Material,z:number,r:number)=>
    mesh(cyl(r,r,9,32),m,p,[0,0,z],[PI/2,0,0]);
  function egg(p:T.Object3D,r:number){
    mesh(ball,white,p,[0,0,0],undefined,[r*.82,r,r*.65]);
    for(const [x,y] of [[-.34,.21],[.23,.49],[.32,-.19],[-.22,-.51]])
      jewel(p,jade,x*r,y*r,.56*r,.16*r);
  }
  function tower(x:number){
    const p=grp(frame,[x,0,35],undefined,'lighthouse');
    for(const [top,bottom,y,h,m] of [
      [28,34,380,80,white],[34,40,302,76,red],[40,46,232,64,white],[48,45,190,32,brass],
      [49,41,426,21,ink],[31,31,469,68,hot],[41,42,503,13,red],[4,49,526,38,red],
    ] as const)mesh(cyl(top,bottom,h,16),m,p,[0,y,0]);
    for(const dx of [-28,28])band(p,base,dx,466,19,8,70);
    band(p,ink,0,366,34,17,35);
    jewel(p,brass,0,552,0,10);
    jewel(p,white,0,468,30,12);
  }
  function column(x:number,sign:number){
    relief(frame,ink,x,340,3,102,492);
    if(from==='ocean'){tower(x);return;}
    if(from==='dino'){
      for(let i=0;i<6;i++)relief(frame,i%2?face:base,x,141+76*i,20,97,70,9);
      const relic=grp(frame,[x,416,45],undefined,'speckled-egg');
      egg(relic,53);
      for(let i=0;i<8;i++){
        const y=533-53*i, dx=sign*(29+Math.cos(.9*i)*8);
        band(frame,jade,x+dx,y,80,8,63).rotation.z=-sign*Math.sin(.9*i)*.14;
        const side=(i%2||i===2)?sign:-sign;
        mesh(ball,i%2?jade:light,frame,[x+dx+side*13,y,87],
          [0,0,side*.77],[22,10,8]);
      }
      return;
    }
    relief(frame,face,x,336,19,77,427);
    if(from==='abyss'){
      for(let y=171;y<517;y+=88){
        const port=grp(frame,[x,y,36]);
        mesh(new T.TorusGeometry(30,6,8,24),brass,port);
        disk(port,ink,4,25);disk(port,light,13,19);
        jewel(port,white,-6,6,23,6);
      }
      return;
    }
    if(from==='toy'){
      for(let y=174;y<530;y+=118){
        const parcel=grp(frame,[x,y,39]);
        band(parcel,brass,0,0,0,77,68,19);
        band(parcel,white,0,0,13,12,68,8);
        band(parcel,red,0,0,15,77,12,8);
        for(const s of [-1,1]) mesh(new T.TorusGeometry(13,3,8,16),red,parcel,[s*11,33,15],[0,0,s*.49]);
      }
      return;
    }
    if(from==='desert'){
      for(let y=167;y<539;y+=93){
        relief(frame,base,x,y,34,83,81,6);
        mesh(ext([[-31,-24],[0,34],[31,-24]],7,1,1),brass,frame,[x,y,42]);
        band(frame,ink,x,y-20,53,12,22,4);
      }
      return;
    }
    for(const dy of [0,101,202,303]){
      const emblem=grp(frame,[x,182+dy,36]);
      if(from==='skyrail'){
        relief(emblem,base,0,0,0,76,78,13);
        for(const direction of [-1,1])band(emblem,rim,0,0,12,9,74).rotation.z=direction*.69;
        for(const y of [-33,33])band(emblem,brass,0,y,9,66,8);
      } else if(from==='moon'){
        band(emblem,brass,0,-19,9,11,46);
        const dish=grp(emblem,[0,14,14]); dish.rotation.z=.37;
        mesh(ext([[-31,9],[-19,-12],[0,-19],[19,-12],[31,9]],7,3,1),white,dish);
        band(dish,light,0,-1,9,6,32);
      } else if(from==='city'){
        for(let i=0;i<5;i++)jewel(emblem,white,22*Math.cos(i*TAU/5),22*Math.sin(i*TAU/5),0,15);
        jewel(emblem,brass,0,0,11,11);
      } else if(from==='space'){
        jewel(emblem,brass,0,0,0,23);
        mesh(new T.TorusGeometry(34,4,7,28),light,emblem,[0,0,0],[1.22,.39,-.4]);
      } else if(from==='snow'){
        mesh(new T.OctahedronGeometry(32),white,emblem,[0,0,0],[0,.4,0],[1,1.36,1]);
      } else {
        mesh(cyl(8,38,52,7),ink,emblem,[0,0,0]);
        mesh(cyl(8,18,15,7),light,emblem,[0,21,0]);
      }
    }
  }
  const doors=[-1,1].map(sign=>{
    const leaf=grp(scene,[sign*302,349,-20],undefined,'sliding-rail-door');
    const center=-sign*151;
    band(leaf,base,center,0,0,304,468,15);
    relief(leaf,face,center,0,10,278,430,34);
    relief(leaf,base,center,0,20,242,385,35);
    for(let row=0;row<5;row++){
      const y=(row-2)*73;
      relief(leaf,face,center,y,33,213,62,11);
      if(from!=='dino')band(leaf,base,center,y,41,198,8,3);
    }
    for(const row of [-1,1]){
      relief(leaf,brass,center,row*155,52,244,35,7);
      for(const dx of [-93,93])jewel(leaf,rim,center+dx,row*155,62,9);
    }
    band(leaf,brass,-sign*290,0,52,18,472);
    band(leaf,light,-sign*299,0,60,5,470);
    column(sign*324,sign);
    for(const y of [128,551]){
      relief(frame,base,sign*324,y,87,129,60,12);
      relief(frame,brass,sign*324,y,100,117,32,9);
      for(const dx of [-37,37])jewel(frame,rim,sign*324+dx,y,110,8);
    }
    return leaf;
  });
  // An arched lintel and a winged station badge; twin rails come out
  // toward the child, not over the footprint or other clues.
  relief(frame,ink,0,595,53,722,77,26);
  relief(frame,face,0,603,66,694,57,22);
  band(frame,brass,0,575,81,645,10);
  for(const sign of [-1,1]){
    for(let i=0;i<3;i++)relief(frame,i===0?rim:brass,sign*(89-i*9),625-i*19,90,103-i*13,11,4);
    for(let i=0;i<3;i++)jewel(frame,light,sign*(178+i*39),607,86,10);
  }
  const seal=grp(frame,[0,611,100]);
  disk(seal,brass,0,58); disk(seal,ink,9,47);
  relief(seal,rim,0,5,20,51,56,8);band(seal,base,0,12,30,39,21);
  for(const sign of [-1,1]){
    jewel(seal,red,sign*13,-11,33,5);
    band(seal,brass,sign*16,-27,22,7,17).rotation.z=sign*.56;
  }
  relief(frame,ink,0,82,93,744,65,22);
  relief(frame,brass,0,99,106,709,19,7);
  for(let i=0;i<3;i++)relief(frame,base,0,70-i*25,114,244+i*49,16,5);
  for(const sign of [-1,1]){
    const rail=band(frame,white,sign*90,58,129,21,117,12);
    rail.rotation.z=sign*.56;
    band(frame,light,sign*90,58,138,6,117).rotation.z=rail.rotation.z;
    for(let i=0;i<4;i++)jewel(frame,light,sign*(184+i*42),75,116,9);
  }
  const lock=grp(scene,[0,349,70],undefined,'signal-key');
  for(let i=0;i<12;i++){
    const a=i*PI/6;
    band(lock,brass,105*Math.sin(a),105*Math.cos(a),0,31,30,15).rotation.z=-a;
  }
  disk(lock,brass,10,111);disk(lock,rim,18,98);disk(lock,base,27,91);
  for(let i=0;i<12;i++)jewel(lock,hot,80*Math.sin(i*PI/6),80*Math.cos(i*PI/6),34,6);
  if(from==='dino')egg(grp(lock,[0,0,39]),65);
  else if(from==='abyss'){
    disk(lock,ink,35,65);disk(lock,light,43,56);
    mesh(new T.TorusGeometry(65,8,10,32),brass,lock,[0,0,48]);
    jewel(lock,white,-23,21,58,14);
  } else if(from==='toy'){
    band(lock,brass,0,-3,45,100,98,13);
    band(lock,red,0,-3,56,19,98,9);band(lock,red,0,-3,58,100,19,9);
    for(const s of [-1,1])mesh(new T.TorusGeometry(19,5,8,22),red,lock,[s*13,49,55],[0,0,s*.7]);
  } else if(from==='desert'){
    mesh(ext([[-55,-38],[0,64],[55,-38]],10,3,1),rim,lock,[0,0,41]);
    band(lock,ink,0,-25,56,18,29,7);
  } else {
    const keyhole=grp(lock,[0,16,36]);
    disk(keyhole,hot,4,32);
    mesh(ext([[-23,-68],[23,-68],[12,-18],[-12,-18]],8),hot,keyhole,[0,0,7]);
  }
  mergeStatic(scene);
  const sparks=Array.from({length:13},(_,i)=>mesh(new T.OctahedronGeometry(),i%2?hot:light,scene));
  const flare=new T.PointLight('#ffed91',0,600);
  flare.position.set(0,355,252);scene.add(flare);
  return (t:number)=>{
    const opening=ease(seg(t,.53,1.63)),turn=easeOut(seg(t,.23,.78));
    lock.rotation.z=-turn*PI*.8;
    lock.scale.setScalar(1+.16*Math.sin(turn*PI)-ease(seg(t,.42,.82)));
    lock.visible=t<.82;
    doors.forEach((leaf,index)=>{leaf.rotation.y=(index?-1:1)*opening*1.5;});
    flare.intensity=68000*Math.sin(seg(t,.22,1.55)*PI);
    sparks.forEach((spark,i)=>{
      const a=TAU*(i+.21)/sparks.length,r=seg(t,.52+i%4*.16,2.12+i%4*.2);
      spark.visible=r>0 && r<1;
      spark.rotation.z=t*.7+i;
      const size=Math.sin(r*PI)*10;
      spark.scale.set(size,size*1.7,size);
      spark.position.set(292*Math.cos(a)*easeOut(r),337+201*Math.sin(a)*easeOut(r)+42*r,160);
    });
  };
}

/** There is one foreground clock: skipping and restoring the gate can only
 * affect art and cues. No flow or reward callback is reachable here. */
export function JourneyGate3D(props:Prop){
  const {from,clock,robot,stars}=props;
  const {canvas,host,recovery}=useSurface('gate94-canvas',robot,stars);
  const live=useRef(props);
  useLayoutEffect(()=>{live.current=props;});
  useLayoutEffect(()=>{
    const panel=host.current!.parentElement!;
    const cameo=panel.querySelector('[data-gate-cameo]');
    const print=panel.querySelector('[data-gate-print]');
    const leaves=panel.querySelector('[data-gate-leaves]');
    const surface=canvas.current!;
    surface.setAttribute('aria-label','たびの とびら');
    const camera=new T.OrthographicCamera(-400,400,680,0,1,1400);
    camera.position.z=700;
    let last=-1, painted=-1;
    // Keep real time on slower devices. A suspended tab, unlike a dropped
    // frame, must not consume the child's remaining reveal.
    const resume=()=>{last=-1;};
    document.addEventListener('visibilitychange',resume);
    const dispose=mount(surface,recovery,({scene})=>{
      const draw=buildGate(scene,from);
      return ()=>{
        if(document.hidden || painted===gateDuration)return;
        // The first RAF timestamp can predate this screen by a shader
        // compilation or two. Anchor to the actual paint and never skip
        // either the door swing or the silhouette on a congested GPU.
        const now=performance.now()/1000;
        const delta=last<0?0:Math.min(.8,Math.max(0,now-last));
        last=now;
        const t=painted=clock.current=Math.min(gateDuration,clock.current+delta);
        draw(t);
        const rise=1-easeOut(seg(t,1.47,2.68));
        const sway=Math.sin(seg(t,1.14,2.7)*TAU);
        const stamp=easeOut(seg(t,1.02,1.37));
        cameo?.setAttribute('transform',`translate(0 ${rise*(from==='ocean'?233:81)})`);
        print?.setAttribute('transform',`translate(399 472) scale(${stamp}) translate(-399 -472)`);
        leaves?.setAttribute('transform',`rotate(${sway*2.2} 400 423)`);
        live.current.onFrame(t);
      };
    },'home',false,undefined,{camera,onReady:()=>live.current.onReady(),onFallback:()=>live.current.onFallback()});
    return ()=>{dispose();document.removeEventListener('visibilitychange',resume);};
  },[from,clock,recovery]);
  return <div ref={host} style={{display:'contents'}}/>;
}
