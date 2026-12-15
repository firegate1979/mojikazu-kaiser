import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as T from 'three';
import type { Robot } from '../game/parts';
import type { BlockColor, BlockHouse, SpatialPlane } from '../learning/spatial';
import { mount, useSurface } from './Stage3D';
import { View } from './View';
import {
  spatialAim, spatialBoxes, spatialExtent, spatialFaceFactors, spatialMarkFaces, spatialMarkInk, spatialMarkShape,
  spatialPose, spatialTint, spatialTrain, spatialTrainX,
  type SpatialBox, type SpatialKind, type SpatialView, type Vec,
} from './SpatialScene';
import '../spatial-stage.css';

export type { SpatialKind, SpatialView } from './SpatialScene';
export type SpatialArtProps = {
  kind?: SpatialKind;
  house: BlockHouse;
  view?: SpatialView;
  inspectPlane?: SpatialPlane;
  solved?: boolean;
  reduced?: boolean;
  focusCell?: number;
  label?: string;
  className?: string;
};
export type SpatialPresentationProps = SpatialArtProps & {
  robot:Robot; stars:number;
  /** Runs after the committed reveal from the renderer actually on screen. */
  onRevealComplete?:()=>void;
};
type Mode = 'loading' | '3d' | 'fallback';
type ArtFrame = Required<Pick<SpatialArtProps, 'kind'|'view'|'solved'|'reduced'>> & SpatialArtProps;
type TimedFrame = ArtFrame & { solvedAt:number | null };

const cameraFlight=440, trainCrossing=1150;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const ease=(x:number)=>{const y=clamp(x); return y*y*(3-2*y);};
const square=(x:number)=>Math.round(x*10000)/10000;
function trainProgress(frame:TimedFrame, now:number) {
  return frame.solved ? frame.reduced ? 1 : ease((now-(frame.solvedAt ?? now))/trainCrossing) : 0;
}
function artDefaults(props:SpatialArtProps):ArtFrame {
  return {...props,kind:props.kind??'camera',view:props.view??'iso',solved:!!props.solved,reduced:!!props.reduced};
}
function useMotionPreference(reduced:boolean) {
  const [system,setSystem]=useState(() => typeof window!=='undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{
    const m=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if(!m) return;
    const signal=()=>setSystem(m.matches);
    m.addEventListener?.('change',signal);
    return ()=>m.removeEventListener?.('change',signal);
  },[]);
  return reduced||system;
}

function useTimedFrame(frame:ArtFrame):TimedFrame {
  const [start,setStart]=useState(()=>frame.solved ? performance.now() : null);
  useLayoutEffect(()=>{
    if(frame.solved && start===null) setStart(performance.now());
    if(!frame.solved && start!==null) setStart(null);
  },[frame.solved,start]);
  return {...frame,solvedAt:start};
}

export function SpatialPresentation(props:SpatialPresentationProps) {
  const reduced=useMotionPreference(!!props.reduced);
  const frame=useTimedFrame(artDefaults({...props,reduced}));
  const [mode,setMode]=useState<Mode>('loading');
  const activeMode=useRef<Mode>('loading');
  const reported=useRef(false);
  const latest=useRef({solved:frame.solved,callback:props.onRevealComplete});
  useLayoutEffect(()=>{
    latest.current={solved:frame.solved,callback:props.onRevealComplete};
    if(!frame.solved) reported.current=false;
  },[frame.solved,props.onRevealComplete]);
  const updateMode=useCallback((value:Mode)=>{
    activeMode.current=value;
    setMode(value);
  },[]);
  const reveal=useCallback((source:'3d'|'fallback')=>{
    const {solved,callback}=latest.current;
    if(!solved || reported.current || activeMode.current!==source || !callback) return;
    reported.current=true;
    callback();
  },[]);
  const svgReady=useCallback(()=>reveal('fallback'),[reveal]);
  const gpuReady=useCallback(()=>reveal('3d'),[reveal]);
  return <div className={['spatial-presentation',props.className].filter(Boolean).join(' ')} role="img"
    aria-label={props.label??'つみきの こうさくじょう'} data-spatial-presentation="" data-spatial-renderer={mode}
    data-spatial-view={frame.view} data-spatial-inspect={frame.inspectPlane} data-spatial-solved={frame.solved||undefined}>
    {mode!=='3d' && <SpatialSvgFrame frame={frame} className="spatial-presentation-fallback"
      onSettled={mode==='fallback' ? svgReady : undefined}/>}
    {mode!=='fallback' && <View><SpatialWebGL frame={frame} robot={props.robot} stars={props.stars}
      onMode={updateMode} onSettled={gpuReady}/></View>}
  </div>;
}

/** Reusable noninteractive sample; never acquires the app's WebGL surface. */
export function SpatialSvg(props:SpatialArtProps) {
  const reduced=useMotionPreference(!!props.reduced);
  const frame=useTimedFrame(artDefaults({...props,reduced}));
  return <SpatialSvgFrame frame={frame} className={props.className} label={props.label}/>;
}

function SpatialWebGL({frame,robot,stars,onMode,onSettled}:{
  frame:TimedFrame; robot:Robot; stars:number; onMode:(mode:Mode)=>void; onSettled:()=>void;
}) {
  const {host,canvas,recovery}=useSurface('spatial-stage-canvas',robot,stars);
  const live=useRef({frame,onMode,onSettled});
  useLayoutEffect(()=>{live.current={frame,onMode,onSettled};});
  useLayoutEffect(()=>{
    const surface=canvas.current!;
    const shot=new T.OrthographicCamera(-3,3,2,-2,.01,70);
    surface.dataset.spatialScene='';
    let pose=spatialPose(live.current.frame.view,live.current.frame.inspectPlane);
    const begin=pose.clone(), goal=pose.clone(), pointing=new T.Vector3(0,0,1);
    let movedAt=0, viewStamp='', sizeStamp='', modelStamp='', trainHouse='';
    let revealFrame:number|undefined, notified=false;
    live.current.onMode('loading');
    return mount(surface,recovery,({scene,cleanup})=>{
      const root=new T.Group();
      const terrain=new T.Group(), train=new T.Group();
      root.add(terrain,train);
      scene.add(root);
      const unit=new T.BoxGeometry(1,1,1);
      const materials=new Map<string,T.MeshBasicMaterial[]>();
      function palette(color:string) {
        const existing=materials.get(color);
        if(existing) return existing;
        const batch=spatialFaceFactors.map(gain=>new T.MeshBasicMaterial({
          color:spatialTint(color,gain),toneMapped:false,
        }));
        materials.set(color,batch);
        return batch;
      }
      const decals=new T.Group();
      root.add(decals);
      const decalInk=new T.MeshBasicMaterial({color:spatialMarkInk,toneMapped:false});
      const decalGeometry=new Map<BlockColor,T.ShapeGeometry>();
      const decalPool:T.Mesh[]=[];
      function synchronizeDecals(boxes:readonly SpatialBox[]) {
        let i=0;
        for(const item of boxes) {
          if(!item.mark) continue;
          let shape=decalGeometry.get(item.mark);
          if(!shape) {
            const points=spatialMarkShape[item.mark].map(([x,y])=>new T.Vector2(x,y));
            shape=new T.ShapeGeometry(new T.Shape(points));
            decalGeometry.set(item.mark,shape);
          }
          for(const face of spatialMarkFaces) {
            let mesh=decalPool[i];
            if(!mesh) {
              mesh=new T.Mesh(shape,decalInk);
              decalPool.push(mesh);
              decals.add(mesh);
            }
            mesh.visible=true;
            mesh.geometry=shape;
            mesh.rotation.set(face.angle[0],face.angle[1],face.angle[2]);
            mesh.position.set(...item.at);
            mesh.position.setComponent(face.axis,item.at[face.axis]+item.size[face.axis]/2+.0019);
            i++;
          }
        }
        for(;i<decalPool.length;i++) decalPool[i].visible=false;
      }
      const terrainPool:T.Mesh[]=[];
      const trainPool:T.Mesh[]=[];
      function synchronize(group:T.Group,pool:T.Mesh[],boxes:readonly SpatialBox[]) {
        boxes.forEach((item,i)=>{
          let mesh=pool[i];
          if(!mesh) {
            mesh=new T.Mesh(unit,palette(item.color));
            pool.push(mesh);
            group.add(mesh);
          }
          mesh.visible=true;
          mesh.position.set(...item.at);
          mesh.scale.set(...item.size);
          mesh.material=palette(item.color);
        });
        for(let i=boxes.length;i<pool.length;i++) pool[i].visible=false;
      }
      cleanup(()=>{
        // Scene disposal is performed by Stage3D. Unused palette materials
        // may no longer be attached to pooled meshes, so dispose them here.
        if(revealFrame!==undefined) cancelAnimationFrame(revealFrame);
        root.removeFromParent();
        unit.dispose();
        for(const batch of materials.values()) for(const material of batch) material.dispose();
        decalInk.dispose();
        for(const shape of decalGeometry.values()) shape.dispose();
      });
      return time=>{
        const f=live.current.frame;
        const now=time*1000, sizeKey=f.kind+':'+f.house.rows+':'+f.house.cols;
        const viewKey=f.view+':'+(f.inspectPlane??'');
        const revealed=f.view!=='iso';
        const key=sizeKey+':'+revealed+':'+f.solved+':'+f.focusCell+':'+f.house.stacks.map(s=>s.join(',')).join('/');
        if(modelStamp!==key) {
          modelStamp=key;
          const boxes=spatialBoxes(f.house,f.kind,f.view,f.solved,f.focusCell);
          synchronize(terrain,terrainPool,boxes);
          synchronizeDecals(boxes);
        }
        if(trainHouse!==sizeKey) {
          trainHouse=sizeKey;
          synchronize(train,trainPool,f.kind==='bridge' ? spatialTrain(f.house) : []);
        }
        if(viewKey!==viewStamp) {
          begin.copy(pose);
          goal.copy(spatialPose(f.view,f.inspectPlane));
          movedAt=now;
          viewStamp=viewKey;
        }
        const travel=f.reduced ? 1 : ease((now-movedAt)/cameraFlight);
        const aspect=surface.clientWidth/Math.max(1,surface.clientHeight);
        const shotSize=sizeKey+':'+viewKey+':'+aspect;
        if(travel<1 || sizeStamp!==shotSize || !pose.equals(goal)) {
          sizeStamp=shotSize;
          pose.slerpQuaternions(begin,goal,travel);
          if(travel===1) pose.copy(goal);
          shot.position.copy(pointing.set(0,0,12).applyQuaternion(pose)).add(spatialAim(f.kind));
          shot.quaternion.copy(pose);
          const [w,h]=spatialExtent(f.house,f.kind,pose);
          const fitH=Math.max(h,w/Math.max(.1,aspect));
          shot.right=fitH*aspect/2;
          shot.left=-shot.right;
          shot.top=fitH/2;
          shot.bottom=-shot.top;
          shot.updateProjectionMatrix();
        }
        const progress=trainProgress(f,now);
        train.position.x=spatialTrainX(f.house,progress);
        const cameraState=travel<1 && !begin.equals(goal) ? 'moving' : f.view;
        if(surface.dataset.spatialCamera!==cameraState) surface.dataset.spatialCamera=cameraState;
        if(f.kind==='bridge') {
          const trainState=progress>=1?'arrived':f.solved?'crossing':'waiting';
          if(surface.dataset.spatialTrain!==trainState) surface.dataset.spatialTrain=trainState;
        } else if(surface.dataset.spatialTrain) delete surface.dataset.spatialTrain;
        if(!f.solved) {
          notified=false;
          if(revealFrame!==undefined) cancelAnimationFrame(revealFrame);
          revealFrame=undefined;
        } else if(!notified && revealFrame===undefined && (f.kind==='bridge' ? progress>=1 : f.view!=='iso' && cameraState===f.view)) {
          // Stage3D renders this draw after our callback returns. Wait for
          // the next frame so both the DOM marker and painted pose exist.
          revealFrame=requestAnimationFrame(()=>{
            revealFrame=undefined;
            const state=live.current.frame;
            if(!state.solved || (state.kind==='bridge'
              ? surface.dataset.spatialTrain!=='arrived'
              : state.view==='iso' || surface.dataset.spatialCamera!==state.view)) return;
            notified=true;
            live.current.onSettled();
          });
        }
      };
    },'rail',frame.reduced,undefined,{camera:shot,onReady:()=>live.current.onMode('3d'),onFallback:()=>{
      if(surface.parentNode===host.current) surface.remove();
      live.current.onMode('fallback');
    }});
  },[recovery,frame.reduced]);
  return <div className="spatial-presentation-canvas" ref={host} aria-hidden="true"/>;
}

const faces = [
  [[1,5,6,2],[1,0,0]], [[0,3,7,4],[-1,0,0]],
  [[3,2,6,7],[0,1,0]], [[0,4,5,1],[0,-1,0]],
  [[4,7,6,5],[0,0,1]], [[0,1,2,3],[0,0,-1]],
] as const;
const corners:readonly Vec[]=[
  [-.5,-.5,-.5],[.5,-.5,-.5],[.5,.5,-.5],[-.5,.5,-.5],
  [-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5],
];

type SpatialPolygon = {id:string;part:SpatialBox['part']|'mark';points:string;depth:number;fill:string};
export function spatialPolygons(boxes:readonly SpatialBox[],pose:T.Quaternion,kind:SpatialKind):SpatialPolygon[] {
  const cameraForward=new T.Vector3(0,0,1).applyQuaternion(pose), cameraInverse=pose.clone().invert();
  const origin=spatialAim(kind);
  const visible=faces.map(([,normal])=>cameraForward.dot(new T.Vector3(...normal))>1e-5);
  return boxes.flatMap((item,i)=>{
    const projected=corners.map(([x,y,z])=>new T.Vector3(
      item.at[0]+x*item.size[0],item.at[1]+y*item.size[1],item.at[2]+z*item.size[2],
    ).sub(origin).applyQuaternion(cameraInverse));
    const polys:SpatialPolygon[]=faces.flatMap(([indices],face)=>{
      if(!visible[face]) return [];
      const points=indices.map(idx=>projected[idx]);
      return [{id:i+':'+face,part:item.part,points:points.map(p=>square(p.x)+','+square(-p.y)).join(' '),
        depth:points.reduce((sum,p)=>sum+p.z,0)/points.length, fill:spatialTint(item.color,spatialFaceFactors[face])}];
    });
    if(item.mark) for(const m of spatialMarkFaces) {
      if(!visible[m.axis*2]) continue;
      const face=polys.find(p=>p.id===i+':'+m.axis*2);
      if(!face) continue;
      const center=new T.Vector3(...item.at).setComponent(m.axis,item.at[m.axis]+item.size[m.axis]/2+.0019);
      const right=new T.Vector3(...m.right),up=new T.Vector3(...m.up);
      const points=spatialMarkShape[item.mark].map(([x,y])=>
        center.clone().addScaledVector(right,x).addScaledVector(up,y).sub(origin).applyQuaternion(cameraInverse));
      polys.push({id:i+':mark:'+m.axis,part:'mark',points:points.map(p=>square(p.x)+','+square(-p.y)).join(' '),
        depth:face.depth+.0019,fill:spatialMarkInk});
    }
    return polys;
  }).sort((a,b)=>a.depth-b.depth);
}

function SpatialSvgFrame({frame,className,label,onSettled}:{
  frame:TimedFrame; className?:string; label?:string; onSettled?:()=>void;
}) {
  const {kind,view,inspectPlane,reduced,house,focusCell,solved,solvedAt}=frame;
  const poseGoal=useMemo(()=>spatialPose(view,inspectPlane),[view,inspectPlane]);
  const [pose,setPose]=useState(poseGoal);
  const [progress,setProgress]=useState(()=>trainProgress(frame,performance.now()));
  const current=useRef(poseGoal);

  useLayoutEffect(()=>{
    if(current.current.equals(poseGoal)) return;
    if(reduced) {
      current.current=poseGoal;
      setPose(poseGoal);
      return;
    }
    const begin=current.current.clone(), origin=performance.now();
    let raf:number, stamp=origin;
    const paint=(time:number)=>{
      const t=clamp((time-origin)/cameraFlight);
      if(time-stamp>=30 || t===1) {
        current.current=t===1 ? poseGoal : begin.clone().slerp(poseGoal,ease(t));
        setPose(current.current);
        stamp=time;
      }
      if(t<1) raf=requestAnimationFrame(paint);
    };
    raf=requestAnimationFrame(paint);
    return ()=>cancelAnimationFrame(raf);
  },[poseGoal,reduced]);

  useLayoutEffect(()=>{
    if(kind!=='bridge') return;
    setProgress(trainProgress(frame,performance.now()));
    if(!solved || reduced || solvedAt===null) return;
    let raf:number, stamp=0;
    const paint=(time:number)=>{
      const p=trainProgress(frame,time);
      if(time-stamp>=30 || p===1) { setProgress(p); stamp=time; }
      if(p<1) raf=requestAnimationFrame(paint);
    };
    raf=requestAnimationFrame(paint);
    return ()=>cancelAnimationFrame(raf);
  },[kind,solved,reduced,solvedAt]);

  const terrain=useMemo(()=>spatialBoxes(house,kind,view,solved,focusCell),[house,kind,view,solved,focusCell]);
  const polygons=useMemo(()=>{
    if(kind!=='bridge') return spatialPolygons(terrain,pose,kind);
    const x=spatialTrainX(house,progress);
    const train=spatialTrain(house).map(({at,...item})=>({...item,at:[at[0]+x,at[1],at[2]] as Vec}));
    return spatialPolygons([...terrain,...train],pose,kind);
  },[terrain,house,pose,kind,progress]);
  const [w,h]=spatialExtent(house,kind,pose);
  const complete=solved && (kind==='bridge' ? progress>=1 : view!=='iso' && pose.equals(poseGoal));
  useEffect(()=>{
    if(!complete || !onSettled) return;
    // This effect runs after React stored the precise pose/arrival marker.
    const raf=requestAnimationFrame(onSettled);
    return ()=>cancelAnimationFrame(raf);
  },[complete,onSettled]);
  return <svg className={['spatial-stage-svg',className].filter(Boolean).join(' ')} data-spatial-svg=""
    data-spatial-svg-view={view} data-spatial-camera={pose.equals(poseGoal)?view:'moving'} data-spatial-train={kind==='bridge' ? progress>=1 ? 'arrived' : progress>0?'crossing':'waiting' : undefined}
    role={label?'img':undefined} aria-label={label} aria-hidden={label?undefined:true}
    viewBox={`${-w/2} ${-h/2} ${w} ${h}`} preserveAspectRatio="xMidYMid meet">
    {polygons.map(p=><polygon key={p.id} data-spatial-part={p.part} points={p.points} fill={p.fill} stroke={p.fill} strokeWidth=".007"/>)}
  </svg>;
}
