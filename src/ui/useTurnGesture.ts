import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';

type Stroke = {
  id:number; x:number; y:number; cx:number; cy:number; size:number;
  moved:boolean; linear:boolean; last:number; degrees:number;
};

export const normalizedTurn = (degrees:number) => (degrees%360 + 360)%360;

/** Around the rim, accumulate signed arcs, even across the -π/π seam. A
 * straight swipe through the spindle (or starting there) is one click of
 * the ratchet. Don't try to infer a 180° jump from a finger over the axle. */
function trace(s:Stroke, x:number, y:number, step:number) {
  const dx=x-s.x, dy=y-s.y, distance=Math.hypot(dx,dy);
  if (!s.moved && distance<8) return;
  s.moved=true;
  const a=Math.atan2(y-s.cy,x-s.cx);
  const delta=Math.atan2(Math.sin(a-s.last), Math.cos(a-s.last));
  if(Math.hypot(x-s.cx,y-s.cy)<s.size*.14 || Math.abs(delta)>Math.PI*.78) s.linear=true;
  if (s.linear) {
    const advance=Math.abs(dx)>=Math.abs(dy)?dx:dy;
    s.degrees=Math.max(-1,Math.min(1,advance/Math.max(24,s.size*.26)))*step;
  } else {
    s.degrees+=delta*180/Math.PI;
  }
  s.last=a;
}

/** Both displays use the exact same pointer protocol. Only the preview is
 * continuous. Persist and grade a snapped turn, never a pointer sample. */
export function useTurnGesture(step:45|90, locked:boolean, onSteps:(count:number)=>void) {
  const stroke=useRef<Stroke|undefined>(undefined);
  const [preview,setPreview]=useState<number|null>(null);
  const handled=useRef(false);
  function cancel() {
    stroke.current=undefined;
    setPreview(null);
  }
  useEffect(()=>{
    window.addEventListener('blur',cancel);
    window.addEventListener('resize',cancel);
    return ()=>{window.removeEventListener('blur',cancel);window.removeEventListener('resize',cancel);};
  },[]);
  useLayoutEffect(()=>{if(locked) cancel();},[locked]);
  function begin(e:PointerEvent<HTMLButtonElement>) {
    if(locked || e.button!==0 || e.isPrimary===false || stroke.current) return;
    const {left,top,width,height}=e.currentTarget.getBoundingClientRect();
    const x=e.clientX,y=e.clientY,cx=left+width/2,cy=top+height/2;
    const size=Math.max(1,Math.min(width,height));
    stroke.current={id:e.pointerId,x,y,cx,cy,size,moved:false,
      linear:Math.hypot(x-cx,y-cy)<size*.18,last:Math.atan2(y-cy,x-cx),degrees:0};
    handled.current=true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setPreview(0);
  }
  function move(e:PointerEvent<HTMLButtonElement>) {
    const s=stroke.current;
    if(locked || !s || e.pointerId!==s.id) return;
    trace(s,e.clientX,e.clientY,step);
    if(s.moved) setPreview(s.degrees);
  }
  function release(e:PointerEvent<HTMLButtonElement>) {
    const s=stroke.current;
    if(!s || e.pointerId!==s.id) return;
    trace(s,e.clientX,e.clientY,step);
    cancel();
    if(locked) return;
    const clicks=s.moved?Math.sign(s.degrees)*Math.floor(Math.abs(s.degrees)/step+.55):1;
    if(clicks) onSteps(clicks);
  }
  function interrupt(e:PointerEvent<HTMLButtonElement>) {
    if(stroke.current?.id===e.pointerId) cancel();
  }
  return {
    preview, dragging:preview!==null,
    handlers:{
      onPointerDown:begin, onPointerMove:move, onPointerUp:release,
      onPointerCancel:interrupt, onLostPointerCapture:interrupt,
      // Native click follows pointerup. Keyboard, voice control and switch
      // activation have no pointer sample and still rotate once.
      onClick:(e:{detail:number})=>{
        if(!locked && !stroke.current && (!handled.current || e.detail===0)) onSteps(1);
        handled.current=false;
      },
      onKeyDown:(e:{key:string;preventDefault:()=>void})=>{
        if(locked || stroke.current || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        onSteps(e.key==='ArrowLeft'?-1:1);
      },
    },
  };
}

/** The live GPU rig and software projection consume one clockwise angle.
 * A finger tracks without lag. A free tap or release eases into the detent. */
export function useRotorDegrees(degrees:number, preview:number|null, reduced:boolean) {
  const [display,setDisplay]=useState(degrees);
  const last=useRef(degrees);
  useLayoutEffect(()=>{
    const show=(next:number)=>{last.current=next;setDisplay(next);};
    if(preview!==null || reduced || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      || typeof requestAnimationFrame!=='function') {
      show(degrees+(preview??0));
      return;
    }
    const from=last.current;
    if(from===degrees) return;
    const start=performance.now();
    let raf:number;
    const paint=(now:number)=>{
      const t=Math.min(1,Math.max(0,(now-start)/215));
      show(t===1?degrees:degrees+(from-degrees)*(1-t)**3);
      if(t<1) raf=requestAnimationFrame(paint);
    };
    raf=requestAnimationFrame(paint);
    return ()=>cancelAnimationFrame(raf);
  },[degrees,preview,reduced]);
  return display;
}
