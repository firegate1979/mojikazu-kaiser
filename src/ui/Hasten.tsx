import { useLayoutEffect, useRef, useState } from 'react';
import { railTimer } from './railTempo';

// A different hit target from the die. Never listen to taps on the board,
// on an answer, or on the originally disabled roll button.
export function Hasten({fast,onPress}:{fast:boolean;onPress:()=>void}) {
  const [armed,arm]=useState(false);
  const finger=useRef<{id:number;x:number;y:number}|null>(null);
  useLayoutEffect(()=>railTimer(120,120,()=>arm(true)).stop,[]);
  return <button className="sg-hasten" type="button" aria-label="はやく"
    aria-pressed={fast} disabled={!armed || fast}
    onPointerDown={e=>{
      finger.current=null;
      if(!e.isPrimary || e.button!==0 || !armed || fast) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      finger.current={id:e.pointerId,x:e.clientX,y:e.clientY};
    }}
    onPointerMove={e=>{
      const p=finger.current;
      if(p && (e.pointerId!==p.id || Math.hypot(e.clientX-p.x,e.clientY-p.y)>12)) finger.current=null;
    }}
    onPointerCancel={()=>{finger.current=null;}}
    onLostPointerCapture={()=>{finger.current=null;}}
    onPointerUp={e=>{
      const p=finger.current;
      finger.current=null;
      if(p && e.pointerId===p.id && Math.hypot(e.clientX-p.x,e.clientY-p.y)<=12) onPress();
    }}
    onKeyDown={e=>{if(e.repeat) e.preventDefault();}}
    onClick={e=>{
      e.stopPropagation();
      if(e.detail===0 && !finger.current && armed && !fast) onPress(); // keyboard & switch control
    }}>
    <svg aria-hidden="true" viewBox="0 0 48 48" fill="currentColor">
      <title>⏩</title>
      <path d="M6 10 Q6 7 9 9 L26 22 Q28 24 26 26 L9 39 Q6 41 6 38Z M25 10 Q25 7 28 9 L45 22 Q47 24 45 26 L28 39 Q25 41 25 38Z"/>
    </svg>
  </button>;
}
