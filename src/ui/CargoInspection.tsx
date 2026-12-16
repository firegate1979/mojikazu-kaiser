import { useEffect, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef, type PointerEvent } from 'react';
import { sound } from '../audio/sound';
import type { BlockHouse } from '../learning/spatial';
import { cargoHit, cargoScale, cargoTargets, type CargoPose } from '../three/CargoOrbit';
import { normalizedTurn, useRotorDegrees } from './useTurnGesture';
import './CargoInspection.css';

type Angles = {yaw:number;pitch:number};
type Stroke = {
  id:number; x:number; y:number; dx:number; dy:number; span:number; moved:boolean;
  box?:string; surface:HTMLElement;
};

function trace(s:Stroke,e:PointerEvent,from:Angles) {
  const x=e.clientX-s.x,y=e.clientY-s.y;
  if(!s.moved && Math.hypot(x,y)<8) return;
  s.moved=true; // Even if the child drags all the way back, it isn't a tap.
  const ratio=(d:number)=>Math.max(-2,Math.min(2,d/s.span));
  // The near face follows the finger. A vertical swipe tips the wagon.
  s.dx=-90*ratio(x);
  s.dy=(from.pitch? -1:1)*90*Math.min(1,Math.abs(ratio(y)));
}

// A browser may suppress the first compatibility click after a drag.
// Commit a fresh touch on release inside the same button, never both events.
// A touch that started during observation cannot become an answer on release.
export function CargoButton({onTap,...props}:ComponentPropsWithoutRef<'button'> & {onTap:()=>void}) {
  const touch=useRef(false);
  const start=useRef<{id:number;x:number;y:number}|undefined>(undefined);
  return <button {...props} type="button" onPointerDown={e=>{
    touch.current=e.pointerType==='touch';
    start.current=touch.current && e.isPrimary && !props.disabled
      ? {id:e.pointerId,x:e.clientX,y:e.clientY} : undefined;
  }} onPointerMove={e=>{
    const s=start.current;
    if(s && s.id===e.pointerId && Math.hypot(e.clientX-s.x,e.clientY-s.y)>=8) start.current=undefined;
  }} onPointerCancel={()=>{start.current=undefined;}} onPointerUp={e=>{
    const s=start.current;
    start.current=undefined;
    if(!s||s.id!==e.pointerId||props.disabled||Math.hypot(e.clientX-s.x,e.clientY-s.y)>=8) return;
    const r=e.currentTarget.getBoundingClientRect();
    if(e.clientX>=r.left&&e.clientX<r.right&&e.clientY>=r.top&&e.clientY<r.bottom) onTap();
  }} onClick={e=>{if(!props.disabled && (!touch.current||e.detail===0)) onTap();}}/>;
}

// Keyboard/switch targets coincide with the nearest visible faces. Never
// expose internal cell/layer IDs, back rows, or a count via the DOM.
function FaceButtons({house,pose,toggle}:{house:BlockHouse;pose:CargoPose;toggle:(id:string)=>void}) {
  const anchor=useRef<HTMLDivElement>(null);
  const [size,resize]=useState([0,0]);
  useLayoutEffect(()=>{
    const el=anchor.current!;
    const measure=()=>resize([el.clientWidth,el.clientHeight]);
    measure();
    if(typeof ResizeObserver==='undefined') return;
    const observer=new ResizeObserver(measure);
    observer.observe(el);
    return ()=>observer.disconnect();
  },[]);
  const scale=size[0] && size[1] ? cargoScale(house,pose,size[0],size[1]) : 0;
  const width=scale*.94;
  const faces=cargoTargets(house,pose);
  return <div ref={anchor} className="cargo-faces">
    {faces.map(({id,x,y},i)=><button type="button" key={id} data-cargo-mark={i}
      style={{width,height:width,left:'calc(50% + '+x*scale+'px)',top:'calc(50% + '+y*scale+'px)'}}
      aria-label={'みえている はこ '+(i+1)+' ばん'} aria-pressed={pose.marked.includes(id)}
      onClick={e=>{if(e.detail===0) toggle(id);}}/>)}
  </div>;
}

/** Inspection is local to this mounted question. It knows neither the answer
 * nor the grading callbacks. Only explicit submissions reach the scaffold. */
export function useCargoInspection(house:BlockHouse|undefined,frozen:boolean,reduced:boolean) {
  const [angles,setAngles]=useState<Angles>({yaw:0,pitch:0});
  const [preview,setPreview]=useState<Angles|null>(null);
  const [marked,mark]=useState<readonly string[]>([]);
  const stroke=useRef<Stroke|undefined>(undefined);
  const yaw=useRotorDegrees(angles.yaw,preview?.yaw??null,reduced);
  const pitch=useRotorDegrees(angles.pitch,preview?.pitch??null,reduced);
  const pose:CargoPose={yaw:normalizedTurn(yaw),pitch,marked};
  const moving=angles.yaw!==yaw || angles.pitch!==pitch;
  function cancel(){
    const s=stroke.current;
    if(!s) return;
    stroke.current=undefined;
    if(s.surface.hasPointerCapture?.(s.id)) s.surface.releasePointerCapture(s.id);
    setPreview(null);
  }
  useLayoutEffect(()=>{if(frozen) cancel();},[frozen]);
  useEffect(()=>{
    if(!house||frozen) return;
    const second=(e:globalThis.PointerEvent)=>{
      if(stroke.current && stroke.current.id!==e.pointerId) cancel();
    };
    window.addEventListener('pointerdown',second,true);
    window.addEventListener('blur',cancel);
    window.addEventListener('resize',cancel);
    document.addEventListener('visibilitychange',cancel);
    return ()=>{
      window.removeEventListener('pointerdown',second,true);
      window.removeEventListener('blur',cancel);
      window.removeEventListener('resize',cancel);
      document.removeEventListener('visibilitychange',cancel);
    };
  },[!!house,frozen]);
  if(!house) return {};
  function toggle(id:string){
    if(frozen||moving||stroke.current) return;
    mark(ids=>ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]);
    sound.effect('small');
  }
  function hit(e:PointerEvent<HTMLDivElement>){
    const art=e.currentTarget.parentElement?.querySelector<HTMLElement>('[data-spatial-presentation]');
    return art && house ? cargoHit(house,pose,art,e.clientX,e.clientY) : undefined;
  }
  function begin(e:PointerEvent<HTMLDivElement>){
    if(frozen||moving||e.isPrimary===false||e.button!==0||stroke.current) return;
    const surface=e.currentTarget;
    const span=Math.max(60,Math.min(108,surface.clientWidth*.29,surface.clientHeight*.6));
    stroke.current={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,moved:false,span,box:hit(e),surface};
    surface.setPointerCapture?.(e.pointerId);
    setPreview({yaw:0,pitch:0});
  }
  function move(e:PointerEvent<HTMLDivElement>){
    const s=stroke.current;
    if(frozen||!s||s.id!==e.pointerId) return;
    trace(s,e,angles);
    if(s.moved) setPreview({yaw:s.dx,pitch:s.dy});
  }
  function release(e:PointerEvent<HTMLDivElement>){
    const s=stroke.current;
    if(frozen||!s||s.id!==e.pointerId) return;
    trace(s,e,angles);
    cancel();
    if(s.moved) {
      const snap=(d:number)=>Math.sign(d)*90*Math.round(Math.abs(d)/90);
      setAngles({yaw:angles.yaw+snap(s.dx),pitch:angles.pitch+snap(s.dy)});
    } else if(s.box && hit(e)===s.box) toggle(s.box);
  }
  function lost(e:PointerEvent<HTMLDivElement>){
    if(stroke.current?.id===e.pointerId && (e.type!=='lostpointercapture' || e.target===e.currentTarget)) cancel();
  }
  function step(direction=1){
    if(frozen||stroke.current) return;
    setAngles(({yaw,pitch})=>{
      if(pitch) return {yaw,pitch:0};
      const next=yaw+direction*90;
      return {yaw:next,pitch:direction===1 && normalizedTurn(next)===0 ? 90 : 0};
    });
    sound.effect('small');
  }
  return {
    pose,held:preview!==null,
    overlay:<div className="cargo-orbit" role="group" aria-label="はこに しるしを つける"
      data-cargo-orbit="" data-cargo-yaw={pose.yaw} data-cargo-pitch={pose.pitch}
      data-dragging={preview!==null||undefined} onPointerDown={begin} onPointerMove={move}
      onPointerUp={release} onPointerCancel={lost} onLostPointerCapture={lost}
      onContextMenu={e=>e.preventDefault()}>
      {!moving && !frozen && <FaceButtons house={house} pose={pose} toggle={toggle}/>}
    </div>,
    rotate:<CargoButton className="cargo-turn" data-cargo-rotate="" aria-label="ぐるっと みる"
      disabled={frozen || preview!==null} onTap={()=>step()} onKeyDown={e=>{
        if(e.key!=='ArrowRight' && e.key!=='ArrowLeft') return;
        e.preventDefault(); step(e.key==='ArrowRight'?1:-1);
      }}>
      <svg aria-hidden="true" viewBox="0 0 40 32" fill="none" stroke="currentColor"
        strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 12C-6 19 6 27 20 27S46 19 28 12M13 21l7 6-7 4"/>
        <path d="M13 6l7-4 7 4v9l-7 4-7-4zM13 6l7 4 7-4M20 10v9" strokeWidth="2"/>
      </svg>
      ぐるっと みる
    </CargoButton>,
  };
}
