import { useContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as T from 'three';
import type { Robot } from '../game/parts';
import type { BlockColor, BlockHouse, SpatialPlane } from '../learning/spatial';
import type { TurntableQuarter } from '../learning/spatialTurntable';
import { mount, useSurface } from './Stage3D';
import { View } from './View';
import { roboFrame } from './HomeRobo3D';
import { FallbackPair, SplitMission } from './MissionPair';
import {
  cargoLayerGap, spatialAim, spatialBoxes, spatialExtent, spatialFaceFactors, bridgeMarkFaces, spatialMarkFaces, spatialMarkInk, spatialMarkShape,
  spatialPose, spatialRotorFaceFactors, spatialRotorMarkFaces, spatialTint, spatialTrain, spatialTrainX,
  spatialRadialSegments, spatialTubeFaceFactors, spatialTurntableYaw, spatialViewFor,
  type SpatialBox, type SpatialKind, type SpatialView, type Vec,
} from './SpatialScene';
import { bridgeCell, bridgeLayout } from './BridgeLayout';
import { cargoRotation, type CargoPose } from './CargoOrbit';
import { cargoCheckPose, cargoGeometry, cargoPolygons } from './CargoPaint';
import { StationObserverSvg, stationFrame, stationObserver } from './StationObserver';
import '../spatial-stage.css';

export type { SpatialKind, SpatialView } from './SpatialScene';
export type SpatialArtProps = {
  kind?: SpatialKind;
  house: BlockHouse;
  view?: SpatialView;
  inspectPlane?: SpatialPlane;
  /** The photographer's fixed station. Inspecting from a different side never moves it. */
  observerPlane?: SpatialPlane;
  solved?: boolean;
  reduced?: boolean;
  focusCell?: number;
  sample?: boolean;
  quarters?: TurntableQuarter;
  /** Freehand clockwise yaw. Absent on legacy reveal-only samples. */
  rotorDegrees?: number;
  station?: BlockHouse;
  cargoPose?: CargoPose;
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

const cameraFlight=440, trainCrossing=1150, cargoExplosion=840;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const ease=(x:number)=>{const y=clamp(x); return y*y*(3-2*y);};
const square=(x:number)=>Math.round(x*10000)/10000;
function artProgress(frame:TimedFrame, now:number) {
  const duration=frame.kind==='cargo' ? cargoExplosion :
    frame.kind==='turntable' ? frame.rotorDegrees!==undefined ? 390 : 590+(frame.quarters??1)*165 : trainCrossing;
  return frame.solved ? frame.reduced ? 1 : ease((now-(frame.solvedAt ?? now))/duration) : 0;
}
function rotorYaw(frame:SpatialArtProps,progress:number) {
  if(frame.rotorDegrees===undefined) return spatialTurntableYaw(frame.quarters??1,progress);
  // The submitted pose is already aligned. A small mechanical settle
  // acknowledges it; never replay the solution from the starting pose.
  const settle=frame.solved && !frame.reduced ? Math.sin(2*Math.PI*progress)*(1-progress)*8 : 0;
  return -(frame.rotorDegrees+settle)*Math.PI/180;
}
function artDefaults(props:SpatialArtProps):ArtFrame {
  const kind=props.kind??'camera', solved=!!props.solved;
  const view=kind==='camera' && props.observerPlane
    ? solved ? props.observerPlane : 'iso'
    : spatialViewFor(kind,props.view??'iso',solved);
  return {...props,kind,view,solved,reduced:!!props.reduced};
}
function orbitFor(f:ArtFrame) {
  return f.kind==='cargo' && !f.solved ? f.cargoPose : undefined;
}
function framePose(f:ArtFrame) {
  const orbit=orbitFor(f);
  return orbit ? cargoRotation(orbit) : spatialPose(f.view,f.inspectPlane,f.kind,f.observerPlane);
}
function cargoFigures(boxes:readonly SpatialBox[]) {
  const layers=new Set<number>();
  let cubes=0;
  for(const item of boxes) if(item.cargoLayer!==undefined) {
    layers.add(item.cargoLayer);
    cubes++;
  }
  return {layers:layers.size,cubes};
}
function revealReady(frame:TimedFrame,progress:number,actualView:SpatialView|'moving') {
  if(!frame.solved) return false;
  if(frame.kind==='camera') return frame.view!=='iso' && actualView===frame.view;
  if(frame.kind==='cargo') return progress>=1 && actualView==='iso';
  return progress>=1;
}
function turntableState(solved:boolean,progress:number) {
  return !solved?'waiting':progress>=1?'settled':'turning';
}
function cargoState(solved:boolean,ready:boolean) {
  return !solved?'waiting':ready?'separated':'separating';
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
    data-spatial-view={frame.view} data-spatial-art-kind={frame.kind} data-spatial-inspect={frame.inspectPlane} data-spatial-solved={frame.solved||undefined}>
    {mode!=='3d' && <SpatialSvgFrame frame={frame} className="spatial-presentation-fallback"
      onSettled={mode==='fallback' ? svgReady : undefined}/>}
    {mode==='fallback' && <FallbackPair/>}
    {mode!=='fallback' && <View><SpatialWebGL frame={frame} robot={props.robot} stars={props.stars}
      onMode={updateMode} onSettled={gpuReady}/></View>}
  </div>;
}

/** Reusable noninteractive sample; never acquires the app's WebGL surface. */
export function SpatialSvg(props:SpatialArtProps) {
  const reduced=useMotionPreference(!!props.reduced);
  const frame=useTimedFrame(artDefaults({...props,reduced}));
  return <>{props.className==='spatial-presentation-fallback' && <FallbackPair/>}
    <SpatialSvgFrame frame={frame} className={props.className} label={props.label}/></>;
}

function SpatialWebGL({frame,robot,stars,onMode,onSettled}:{
  frame:TimedFrame; robot:Robot; stars:number; onMode:(mode:Mode)=>void; onSettled:()=>void;
}) {
  const {host,canvas,recovery,id}=useSurface('spatial-stage-canvas',robot,stars);
  const duel=useContext(SplitMission);
  const hud=useRef(duel?.battle);
  useLayoutEffect(()=>{hud.current=duel?.battle;},[duel?.battle]);
  const live=useRef({frame,onMode,onSettled});
  useLayoutEffect(()=>{live.current={frame,onMode,onSettled};});
  useLayoutEffect(()=>{
    const surface=canvas.current!;
    const art=host.current!;
    const split=duel ? {art,header:()=>duel.header.current,
      setup:roboFrame(surface,{...duel,pose:0},hud,undefined,true)} : undefined;
    const shot=new T.OrthographicCamera(-3,3,2,-2,.01,70);
    surface.dataset.spatialScene='';
    let pose=framePose(live.current.frame);
    const begin=pose.clone(), goal=pose.clone(), pointing=new T.Vector3(0,0,1);
    let movedAt=0, viewStamp='', sizeStamp='', modelStamp='', trainHouse='';
    let revealFrame:number|undefined, notified=false;
    live.current.onMode('loading');
    return mount(surface,recovery,({scene,cleanup})=>{
      const root=new T.Group();
      const terrain=new T.Group(), train=new T.Group(), rotor=new T.Group();
      const cargoLayers:T.Group[]=[];
      root.add(terrain,train,rotor);
      const rotorTops:T.Mesh[]=[];
      const up=new T.Vector3(0,1,0), invYaw=new T.Quaternion();
      const topFace=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
      function owner(item:SpatialBox,base:T.Group) {
        if(item.rotor) return rotor;
        if(item.cargoLayer!==undefined) {
          const layer=item.cargoLayer;
          const current=cargoLayers[layer];
          if(current) return current;
          const group=new T.Group();
          root.add(group);
          return cargoLayers[layer]=group;
        }
        return base;
      }
      scene.add(root);
      let photographer:ReturnType<typeof stationObserver>|undefined;
      let observerKey='', appeared=0;
      cleanup(()=>photographer?.dispose());
      const unit=new T.BoxGeometry(1,1,1);
      const disc=new T.CylinderGeometry(.5,.5,1,spatialRadialSegments);
      const wheel=disc.clone().rotateX(Math.PI/2);
      const materials=new Map<string,T.MeshBasicMaterial[]>();
      function palette(item:SpatialBox) {
        const id=item.color+(item.profile?':cylinder':item.rotor?':rotor':'');
        const existing=materials.get(id);
        if(existing) return existing;
        const factors=item.profile ? spatialTubeFaceFactors : item.rotor ? spatialRotorFaceFactors : spatialFaceFactors;
        const batch=factors.map(gain=>new T.MeshBasicMaterial({
          color:spatialTint(item.color,gain),toneMapped:false,
        }));
        materials.set(id,batch);
        return batch;
      }
      const decals=new T.Group();
      root.add(decals);
      const decalInk=new T.MeshBasicMaterial({color:spatialMarkInk,toneMapped:false});
      const decalGeometry=new Map<BlockColor,T.ShapeGeometry>();
      const decalPool:T.Mesh[]=[];
      function synchronizeDecals(boxes:readonly SpatialBox[]) {
        let i=0;
        rotorTops.length=0;
        for(const item of boxes) {
          if(!item.mark) continue;
          let shape=decalGeometry.get(item.mark);
          if(!shape) {
            const points=spatialMarkShape[item.mark].map(([x,y])=>new T.Vector2(x,y));
            shape=new T.ShapeGeometry(new T.Shape(points));
            decalGeometry.set(item.mark,shape);
          }
          for(const face of item.rotor?spatialRotorMarkFaces:item.frontMark?bridgeMarkFaces:spatialMarkFaces) {
            let mesh=decalPool[i];
            if(!mesh) {
              mesh=new T.Mesh(shape,decalInk);
              decalPool.push(mesh);
            }
            const group=owner(item,decals);
            if(mesh.parent!==group) group.add(mesh);
            mesh.visible=true;
            mesh.geometry=shape;
            mesh.rotation.set(face.angle[0],face.angle[1],face.angle[2]);
            mesh.position.set(...item.at);
            mesh.position.setComponent(face.axis,item.at[face.axis]+face.sign*(item.size[face.axis]/2+.0019));
            if(item.rotor && face.axis===1) rotorTops.push(mesh);
            i++;
          }
        }
        for(;i<decalPool.length;i++) decalPool[i].visible=false;
      }
      // The carriages can have dozens of small window panes, rails and
      // wheel hubs. Batch those by paint, not by face of each tiny box.
      // Matrices change only when the load changes; a drag is one group yaw.
      const trainTrim=new Map<string,T.InstancedMesh>();
      const transform=new T.Matrix4();
      function synchronizeTrim(boxes:readonly SpatialBox[]) {
        const trim=new Map<string,SpatialBox[]>();
        const rest=boxes.filter(item=>{
          if(item.part!=='train'||!item.rotor) return true;
          const group=trim.get(item.color)??[];
          group.push(item);
          trim.set(item.color,group);
          return false;
        });
        for(const mesh of trainTrim.values()) mesh.visible=false;
        for(const [color,items] of trim) {
          let mesh=trainTrim.get(color);
          if(!mesh || mesh.instanceMatrix.count<items.length) {
            mesh?.removeFromParent();
            mesh?.dispose();
            mesh=new T.InstancedMesh(unit,palette(items[0]),items.length);
            trainTrim.set(color,mesh);
            rotor.add(mesh);
          }
          mesh.count=items.length;
          for(const [i,part] of items.entries()) {
            transform.makeScale(...part.size).setPosition(...part.at);
            mesh.setMatrixAt(i,transform);
          }
          mesh.instanceMatrix.needsUpdate=true;
          mesh.computeBoundingSphere();
          mesh.visible=true;
        }
        return rest;
      }
      const cargoPaint=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
      const skins=new Map<string,T.BufferGeometry>();
      const checked:T.Mesh[]=[];
      const terrainPool:T.Mesh[]=[];
      const trainPool:T.Mesh[]=[];
      function synchronize(group:T.Group,pool:T.Mesh[],boxes:readonly SpatialBox[]) {
        boxes.forEach((item,i)=>{
          let mesh=pool[i];
          if(!mesh) {
            mesh=new T.Mesh(unit,palette(item));
            pool.push(mesh);
          }
          const container=owner(item,group);
          if(mesh.parent!==container) container.add(mesh);
          mesh.visible=true;
          mesh.quaternion.identity();
          if(item.cargoId) {
            if(item.checked) checked.push(mesh);
            const key=item.checked?'checked':item.color;
            if(!skins.has(key)) skins.set(key,cargoGeometry(item));
            mesh.geometry=skins.get(key)!;
            mesh.material=cargoPaint;
          } else {
            mesh.geometry=item.profile==='roundY'?disc:item.profile==='wheelZ'?wheel:unit;
            mesh.material=palette(item);
          }
          mesh.position.set(...item.at);
          mesh.scale.set(...item.size);
        });
        for(let i=boxes.length;i<pool.length;i++) pool[i].visible=false;
      }
      cleanup(()=>{
        // Scene disposal is performed by Stage3D. Unused palette materials
        // may no longer be attached to pooled meshes, so dispose them here.
        if(revealFrame!==undefined) cancelAnimationFrame(revealFrame);
        root.removeFromParent();
        for(const mesh of trainTrim.values()) mesh.dispose();
        unit.dispose();
        disc.dispose();
        wheel.dispose();
        for(const batch of materials.values()) for(const material of batch) material.dispose();
        cargoPaint.dispose();
        for(const skin of skins.values()) skin.dispose();
        decalInk.dispose();
        for(const shape of decalGeometry.values()) shape.dispose();
      });
      return time=>{
        const f=live.current.frame;
        const now=time*1000, sizeKey=f.kind+':'+f.house.rows+':'+f.house.cols;
        const orbit=orbitFor(f);
        const viewKey=[f.kind,f.view,f.inspectPlane,f.observerPlane,orbit?.yaw,orbit?.pitch].join(':');
        const revealed=f.view!=='iso';
        const progress=artProgress(f,now), cargoProgress=f.kind==='cargo'?progress:0;
        const marks=orbit?.marked.join(',')??'';
        const heights=f.house.stacks.map(s=>s.length).join(',');
        const key=sizeKey+':'+(f.station?.stacks.map(s=>s.length).join(',')??'')+':'+revealed+':'+f.solved+':'+f.focusCell+':'+marks+':'+f.house.stacks.map(s=>s.join(',')).join('/');
        const changed=modelStamp!==key;
        if(changed) {
          modelStamp=key;
          const boxes=spatialBoxes(f.house,f.kind,f.view,f.solved,f.focusCell,orbit?.marked,f.station);
          checked.length=0;
          synchronize(terrain,terrainPool,synchronizeTrim(boxes));
          synchronizeDecals(boxes);
          if(f.kind==='cargo' && f.solved) {
            const figures=cargoFigures(boxes);
            surface.dataset.spatialLayers=String(figures.layers);
            surface.dataset.spatialCubes=String(figures.cubes);
          } else {
            delete surface.dataset.spatialLayers;
            delete surface.dataset.spatialCubes;
          }
        }
        if(trainHouse!==sizeKey) {
          trainHouse=sizeKey;
          synchronize(train,trainPool,f.kind==='bridge' ? spatialTrain(f.house) : []);
        }
        const station=f.kind==='camera'?f.observerPlane:undefined;
        const observer=station && !f.solved ? station : undefined;
        const rigKey=observer ? observer+':'+sizeKey+':'+heights : '';
        if(observerKey!==rigKey) {
          observerKey=rigKey;
          photographer?.dispose();
          photographer=observer ? stationObserver(f.house,observer) : undefined;
          if(photographer) root.add(photographer.rig);
          appeared=now;
        }
        const orbitChanged=viewKey!==viewStamp;
        if(orbitChanged) {
          begin.copy(pose);
          goal.copy(framePose(f));
          movedAt=now;
          viewStamp=viewKey;
        }
        if(checked.length && (changed || orbitChanged)) {
          const stamp=cargoCheckPose(goal);
          for(const mesh of checked) mesh.quaternion.copy(stamp);
        }
        const travel=f.reduced || orbit ? 1 : ease((now-movedAt)/cameraFlight);
        const aspect=art.clientWidth/Math.max(1,art.clientHeight);
        const shotSize=sizeKey+':'+viewKey+':'+aspect+':'+
          (f.kind==='cargo'?heights+':'+cargoProgress:f.kind==='turntable'||station?heights:'');
        if(travel<1 || sizeStamp!==shotSize || !pose.equals(goal)) {
          sizeStamp=shotSize;
          pose.slerpQuaternions(begin,goal,travel);
          if(travel===1) pose.copy(goal);
          const crop=station && stationFrame(f.house,station,pose,f.solved);
          shot.position.copy(pointing.set(crop?.x??0,-(crop?.y??0),12).applyQuaternion(pose)).add(spatialAim(f.kind,f.house,cargoProgress));
          shot.quaternion.copy(pose);
          const [w,h]=crop ? [crop.w,crop.h] : spatialExtent(f.house,f.kind,pose,cargoProgress);
          const fitH=Math.max(h,w/Math.max(.1,aspect));
          shot.right=fitH*aspect/2;
          shot.left=-shot.right;
          shot.top=fitH/2;
          shot.bottom=-shot.top;
          shot.updateProjectionMatrix();
        }
        photographer?.extend(f.reduced?1:ease((now-appeared)/360),pose);
        const yaw=f.kind==='turntable' ? rotorYaw(f,progress) : 0;
        if(rotor.rotation.y!==yaw || (changed && f.kind==='turntable')) {
          rotor.rotation.y=yaw;
          // Top witnesses are UI color badges, not an extra rotation clue:
          // counter-rotate the badge itself so the canonical comparison
          // sketch and the live result carry an identical witness.
          invYaw.setFromAxisAngle(up,-yaw);
          for(const top of rotorTops) top.quaternion.multiplyQuaternions(invYaw,topFace);
        }
        if(f.kind==='cargo') for(const [index,layer] of cargoLayers.entries()) {
          if(layer) layer.position.y=index*cargoLayerGap*cargoProgress;
        }
        train.position.x=spatialTrainX(f.house,progress);
        const cameraState=travel<1 && !begin.equals(goal) ? 'moving' : f.view;
        const ready=revealReady(f,progress,cameraState);
        function mark(name:string,value:string|undefined) {
          if(surface.dataset[name]===value) return;
          if(value===undefined) delete surface.dataset[name];
          else surface.dataset[name]=value;
        }
        mark('cameraObserver',observer);
        mark('cameraBase',observer && (observer==='top'?'drone':'mat'));
        mark('cameraBeam',observer && 'on');
        mark('spatialCamera',orbit?.yaw || orbit?.pitch ? 'orbit' : cameraState);
        mark('spatialOrbitYaw',orbit?String(square(orbit.yaw)):undefined);
        mark('spatialOrbitPitch',orbit?String(square(orbit.pitch)):undefined);
        mark('spatialTrain',f.kind==='bridge' ? progress>=1?'arrived':f.solved?'crossing':'waiting' : undefined);
        mark('spatialTurntable',f.kind==='turntable'?turntableState(f.solved,progress):undefined);
        mark('spatialTurntableAngle',f.kind==='turntable'&&ready ? String(f.rotorDegrees??(f.quarters??1)*90):undefined);
        mark('rotorYaw',f.kind==='turntable'&&f.rotorDegrees!==undefined ? String(square(yaw)):undefined);
        mark('spatialCargo',f.kind==='cargo'?cargoState(f.solved,ready):undefined);
        if(!f.solved) {
          notified=false;
          if(revealFrame!==undefined) cancelAnimationFrame(revealFrame);
          revealFrame=undefined;
        } else if(ready && !notified && revealFrame===undefined) {
          // Stage3D paints after draw returns; confirm the actual settled
          // marker on the following frame before giving up the surface.
          revealFrame=requestAnimationFrame(()=>{
            revealFrame=undefined;
            const state=live.current.frame, d=surface.dataset;
            if(!state.solved ||
              (state.kind==='bridge' ? d.spatialTrain!=='arrived'
                : state.kind==='cargo' ? d.spatialCargo!=='separated'
                : state.kind==='turntable' ? d.spatialTurntable!=='settled' || d.spatialTurntableAngle!==String((state.quarters??1)*90)
                : state.view==='iso' || d.spatialCamera!==state.view)) return;
            notified=true;
            live.current.onSettled();
          });
        }
      };
    },split?'duel':'rail',frame.reduced,duel?.arena,{split,camera:shot,onReady:()=>live.current.onMode('3d'),onFallback:()=>{
      if(surface.parentNode===host.current) surface.remove();
      live.current.onMode('fallback');
    }});
  },[recovery,frame.reduced,id,stars,duel?.arena,duel?.weaponLevel,duel?.battle.variant]);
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

type SpatialPolygon = {id:string;part:SpatialBox['part']|'mark';points:string;depth:number;fill:string;layer?:number};
export function spatialPolygons(boxes:readonly SpatialBox[],pose:T.Quaternion,kind:SpatialKind,
  motion:{yaw?:number; cargoProgress?:number; house?:BlockHouse}={}):SpatialPolygon[] {
  const cameraForward=new T.Vector3(0,0,1).applyQuaternion(pose), cameraInverse=pose.clone().invert();
  const origin=spatialAim(kind,motion.house,motion.cargoProgress);
  const axis=new T.Vector3(0,1,0);
  const yaw=new T.Quaternion().setFromAxisAngle(axis,motion.yaw??0);
  const facing=(turn?:T.Quaternion)=>faces.map(([,normal])=>{
    const normalWorld=new T.Vector3(...normal);
    if(turn) normalWorld.applyQuaternion(turn);
    return cameraForward.dot(normalWorld)>1e-5;
  });
  const stillFaces=facing(), rotorFaces=facing(yaw);
  const polygons=boxes.flatMap((item,i)=>{
    if(item.cargoId) return []; // Opaque parcel geometry below.
    const visible=item.rotor?rotorFaces:stillFaces;
    const offset=(item.cargoLayer??0)*cargoLayerGap*(motion.cargoProgress??0);
    const originPoint=([x,y,z]:Vec)=>new T.Vector3(x,y+offset,z);
    const world=(p:T.Vector3)=>item.rotor ? p.applyQuaternion(yaw) : p;
    const project=(p:T.Vector3)=>p.sub(origin).applyQuaternion(cameraInverse);
    if(item.profile) {
      const upright=item.profile==='roundY';
      const segment=2*Math.PI/spatialRadialSegments;
      const cap=(t:number,top:number)=>{
        const dx=Math.sin(t)*item.size[0]/2, outside=Math.cos(t)*item.size[upright?2:1]/2;
        return project(world(originPoint(upright
          ? [item.at[0]+dx,item.at[1]+top*item.size[1]/2,item.at[2]+outside]
          : [item.at[0]+dx,item.at[1]-outside,item.at[2]+top*item.size[2]/2])));
      };
      const facing=(normal:T.Vector3)=>cameraForward.dot(world(normal))>1e-5;
      const polygon=(pts:T.Vector3[],suffix:string,factor:number):SpatialPolygon=>{
        const rawDepth=pts.reduce((sum,p)=>sum+p.z,0)/pts.length;
        // Turntable discs are giant stacked circles: raw centroid depth paints
        // the top disc over back-half tiles, rails and blocks in the SVG sample.
        const depth=kind==='turntable' && item.part==='deck'
          ? -20+item.at[1]*10+rawDepth*.01
          : rawDepth;
        return {
          id:i+':tube:'+suffix,part:item.part,
          points:pts.map(p=>square(p.x)+','+square(-p.y)).join(' '),
          depth,fill:spatialTint(item.color,spatialTubeFaceFactors[factor]),
        };
      };
      const tube:SpatialPolygon[]=[];
      const circle=Array.from({length:spatialRadialSegments},(_,n)=>n*segment);
      for(const top of [-1,1]) {
        if(facing(upright?new T.Vector3(0,top,0):new T.Vector3(0,0,top))) {
          tube.push(polygon(circle.map(t=>cap(t,top)),'cap'+top,top===1?1:2));
        }
      }
      for(const [n,t] of circle.entries()) {
        const a=t+segment/2;
        if(facing(upright?new T.Vector3(Math.sin(a),0,Math.cos(a)):new T.Vector3(Math.sin(a),-Math.cos(a),0))) {
          tube.push(polygon([cap(t,-1),cap(t+segment,-1),cap(t+segment,1),cap(t,1)],String(n),0));
        }
      }
      return tube;
    }
    const projected=corners.map(([x,y,z])=>project(world(originPoint([
      item.at[0]+x*item.size[0],item.at[1]+y*item.size[1],item.at[2]+z*item.size[2],
    ]))));
    const polys:SpatialPolygon[]=faces.flatMap(([indices],face)=>{
      if(!visible[face]) return [];
      const points=indices.map(idx=>projected[idx]);
      const rawDepth=points.reduce((sum,p)=>sum+p.z,0)/points.length;
      const depth=item.part==='river' ? rawDepth-12
        : item.part==='riverbed' ? rawDepth-10
        : kind==='turntable' && item.part==='deck' ? rawDepth-10
        : kind==='turntable' && (item.part==='train'||item.part==='front') && item.at[1]+item.size[1]/2<=.1 ? rawDepth-5
        : rawDepth;
      return [{id:i+':'+face,part:item.part,layer:item.cargoLayer,
        points:points.map(p=>square(p.x)+','+square(-p.y)).join(' '),
        // The water spans multiple rows. Average polygon depth alone
        // would paint this floor through the back row of the sample.
        // Turntable grid tiles and flat rails stay above the round deck discs
        // and below every cube/carriage face in the SVG sample.
        depth,
        fill:spatialTint(item.color,(item.rotor?spatialRotorFaceFactors:spatialFaceFactors)[face])}];
    });
    if(item.mark) for(const m of item.rotor?spatialRotorMarkFaces:item.frontMark?bridgeMarkFaces:spatialMarkFaces) {
      const index=m.axis*2+Number(m.sign<0);
      if(!visible[index]) continue;
      const face=polys.find(p=>p.id===i+':'+index);
      if(!face) continue;
      const center=originPoint(item.at);
      center.setComponent(m.axis,center.getComponent(m.axis)+m.sign*(item.size[m.axis]/2+.0019));
      world(center);
      const right=new T.Vector3(...m.right),up=new T.Vector3(...m.up);
      if(item.rotor && m.axis!==1) {right.applyQuaternion(yaw);up.applyQuaternion(yaw);}
      const points=spatialMarkShape[item.mark].map(([x,y])=>
        project(center.clone().addScaledVector(right,x).addScaledVector(up,y)));
      polys.push({id:i+':mark:'+index,part:'mark',layer:item.cargoLayer,
        points:points.map(p=>square(p.x)+','+square(-p.y)).join(' '),
        depth:face.depth+.0019,fill:spatialMarkInk});
    }
    return polys;
  });
  if(kind==='cargo') {
    // The whole chassis stays below the load for every allowed elevation.
    for(const p of polygons) p.depth-=12;
    polygons.push(...cargoPolygons(boxes,pose,motion.house,motion.cargoProgress));
  }
  return polygons.sort((a,b)=>a.depth-b.depth);
}

function SpatialSvgFrame({frame,className,label,onSettled}:{
  frame:TimedFrame; className?:string; label?:string; onSettled?:()=>void;
}) {
  const {kind,view,inspectPlane,reduced,house,focusCell,solved,solvedAt,quarters}=frame;
  const orbit=orbitFor(frame);
  const poseGoal=useMemo(()=>framePose(frame),
    [view,inspectPlane,kind,frame.sample,frame.observerPlane,orbit?.yaw,orbit?.pitch]);
  const [pose,setPose]=useState(poseGoal);
  const [progress,setProgress]=useState(()=>artProgress(frame,performance.now()));
  const current=useRef(poseGoal);

  useLayoutEffect(()=>{
    if(current.current.equals(poseGoal)) return;
    if(reduced || orbit) {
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
  },[poseGoal,reduced,!!orbit]);

  useLayoutEffect(()=>{
    if(kind==='camera') return;
    setProgress(artProgress(frame,performance.now()));
    if(!solved || reduced || solvedAt===null) return;
    let raf:number, stamp=0;
    const paint=(time:number)=>{
      const p=artProgress(frame,time);
      if(time-stamp>=30 || p===1) { setProgress(p); stamp=time; }
      if(p<1) raf=requestAnimationFrame(paint);
    };
    raf=requestAnimationFrame(paint);
    return ()=>cancelAnimationFrame(raf);
  },[kind,solved,reduced,solvedAt,quarters]);

  const terrain=useMemo(()=>spatialBoxes(house,kind,view,solved,focusCell,orbit?.marked,frame.station),[house,kind,view,solved,focusCell,orbit?.marked,frame.station]);
  const cargoProgress=kind==='cargo'?progress:0;
  const polygons=useMemo(()=>{
    if(kind!=='bridge') return spatialPolygons(terrain,pose,kind,{
      house,cargoProgress,yaw:kind==='turntable'?rotorYaw(frame,progress):0,
    });
    if(frame.sample) return spatialPolygons(terrain,pose,kind);
    const x=spatialTrainX(house,progress);
    const train=spatialTrain(house).map(({at,...item})=>({...item,at:[at[0]+x,at[1],at[2]] as Vec}));
    return spatialPolygons([...terrain,...train],pose,kind);
  },[terrain,house,pose,kind,progress,cargoProgress,quarters,frame.rotorDegrees,frame.sample,solved,reduced]);
  const station=kind==='camera'?frame.observerPlane:undefined;
  const observer=station && !solved ? station : undefined;
  const sampleCrop=useMemo(()=>{
    if(!frame.sample||kind==='bridge')return;
    const vertices=polygons.flatMap(p=>p.points.split(' ').map(point=>point.split(',').map(Number)));
    if(!vertices.length)return;
    const xs=vertices.map(([x])=>x),ys=vertices.map(([,y])=>y);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
    return {x:(minX+maxX)/2,y:(minY+maxY)/2,w:maxX-minX+.24,h:maxY-minY+.24};
  },[frame.sample,kind,polygons]);
  const crop=sampleCrop??(station && stationFrame(house,station,pose,solved));
  const [w,h]=crop ? [crop.w,crop.h] : spatialExtent(house,kind,pose,cargoProgress);
  const actualView=pose.equals(poseGoal)?view:'moving';
  const complete=revealReady(frame,progress,actualView);
  const figures=kind==='cargo' && solved?cargoFigures(terrain):undefined;
  useEffect(()=>{
    if(!complete || !onSettled) return;
    // This effect runs after React stored the precise pose/arrival marker.
    const raf=requestAnimationFrame(onSettled);
    return ()=>cancelAnimationFrame(raf);
  },[complete,onSettled]);
  return <svg className={['spatial-stage-svg',className].filter(Boolean).join(' ')} data-spatial-svg=""
    data-camera-observer={observer} data-camera-base={observer && (observer==='top'?'drone':'mat')}
    data-camera-beam={observer && 'on'}
    data-spatial-svg-view={view} data-spatial-camera={orbit?.yaw || orbit?.pitch ? 'orbit' : actualView}
    data-spatial-orbit-yaw={orbit && square(orbit.yaw)} data-spatial-orbit-pitch={orbit && square(orbit.pitch)}
    data-spatial-train={kind==='bridge' ? progress>=1 ? 'arrived' : progress>0?'crossing':'waiting' : undefined}
    data-spatial-turntable={kind==='turntable'?turntableState(solved,progress):undefined}
    data-spatial-turntable-angle={kind==='turntable'&&complete?frame.rotorDegrees??(quarters??1)*90:undefined}
    data-rotor-yaw={kind==='turntable'&&frame.rotorDegrees!==undefined?square(rotorYaw(frame,progress)):undefined}
    data-spatial-cargo={kind==='cargo'?cargoState(solved,complete):undefined}
    data-spatial-cubes={figures?.cubes} data-spatial-layers={figures?.layers}
    role={label?'img':undefined} aria-label={label} aria-hidden={label?undefined:true}
    viewBox={`${(crop?.x??0)-w/2} ${(crop?.y??0)-h/2} ${w} ${h}`} preserveAspectRatio="xMidYMid meet">
    {observer && <StationObserverSvg house={house} plane={observer} pose={pose}/>}
    {polygons.map(p=><polygon key={p.id} data-spatial-part={p.part} data-spatial-layer={solved?p.layer:undefined} points={p.points} fill={p.fill} stroke={p.fill} strokeWidth=".007"/>)}
    {kind==='bridge' && frame.sample && focusCell!==undefined &&
      <BridgeSampleFocus house={house} cell={focusCell} pose={pose}/>}
  </svg>;
}

function BridgeSampleFocus({house,cell,pose}:{
  house:BlockHouse; cell:number; pose:T.Quaternion;
}) {
  const [x,z]=bridgeCell(house,cell);
  const inverse=pose.clone().invert();
  const aim=spatialAim('bridge');
  const height=house.stacks[cell].length*bridgeLayout.dy;
  const {width,depth}=bridgeLayout;
  const upper=new T.Vector3(x,height+.095,z-depth/2).sub(aim).applyQuaternion(inverse);
  const lower=new T.Vector3(x,0,z+depth/2).sub(aim).applyQuaternion(inverse);
  const top=-upper.y-.09;
  const bottom=-lower.y+.08;
  return <g className="bridge-focus-marker" aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <rect x={x-width/2-.062} y={top} width={width+.124} height={bottom-top} rx=".09" strokeDasharray=".14 .08"/>
    <path d={`M${x-.12} ${top-.17} L${x} ${top-.045} L${x+.12} ${top-.17}`}/>
  </g>;
}
