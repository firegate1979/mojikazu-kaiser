import {PlayCue} from './PlayCue';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { BlockColor, BlockHouse, BridgeAction, BridgeEdit, BridgeQuestion } from '../learning/spatial';
import { bridgeFrame } from '../three/BridgeLayout';
import './BridgePlacement.css';

export const blockLabels = {
  red:    { name:'あか',  symbol:'●', tint:'#ff766e', edge:'#9c3036' },
  blue:   { name:'あお',  symbol:'◆', tint:'#65c7ff', edge:'#295c92' },
  yellow: { name:'きいろ', symbol:'▲', tint:'#ffdc6f', edge:'#946224' },
  green:  { name:'みどり', symbol:'■', tint:'#78edb2', edge:'#318060' },
} as const;

type Drag = {color?:BlockColor; from?:number; id:number; x:number; y:number; moved:boolean};
type Preview = {color:BlockColor; from?:number; target?:number};
type Touch = PointerEvent<HTMLButtonElement>;
const swatch=(color:BlockColor)=>({'--block':blockLabels[color].tint} as CSSProperties);

function Block({color}:{color:BlockColor}) {
  return <i className="bridge-brick" aria-hidden="true" style={swatch(color)}>{blockLabels[color].symbol}</i>;
}

/**
 * Preserve the one board as the input surface. Each button is co-located
 * with a whole 3D column. Its hit rect includes both layers, not just the
 * marked face. One gesture can publish at most one legal construction edit.
 */
export function useBridgePlacement(
  q:BridgeQuestion|undefined, house:BlockHouse, frozen:boolean, compareCell:number|undefined,
  focus:(index:number)=>void, apply:(index:number,action:BridgeAction)=>void,
) {
  const [tool,select]=useState<BridgeEdit>();
  const [preview,show]=useState<Preview>();
  const drag=useRef<Drag|undefined>(undefined);
  const pointerClick=useRef(false);
  const grid=useRef<HTMLDivElement>(null);
  const ghost=useRef<HTMLDivElement>(null);
  const last=useRef<BlockColor|undefined>(undefined);

  function cancel() {
    if(!drag.current) return;
    pointerClick.current=true;
    drag.current=undefined;
    show(undefined);
  }
  useEffect(()=>{
    if(!q) return;
    if(frozen) cancel();
    window.addEventListener('blur',cancel);
    document.addEventListener('visibilitychange',cancel);
    return ()=>{
      window.removeEventListener('blur',cancel);
      document.removeEventListener('visibilitychange',cancel);
    };
  },[!!q,frozen]);

  if(!q) return {tools:null,targets:null,dragging:false};
  const base=q.initial.stacks;
  const limit=q.maxHeight;

  function targetAt(x:number,y:number,from?:number) {
    const r=grid.current?.getBoundingClientRect();
    if(!r || !r.width || !r.height) return;
    // A little allowance around the outside, not around internal borders.
    if(x<r.left-8||x>r.right+8||y<r.top-8||y>r.bottom+8) return;
    const col=Math.min(house.cols-1,Math.max(0,Math.floor((x-r.left)*house.cols/r.width)));
    const row=Math.min(house.rows-1,Math.max(0,Math.floor((y-r.top)*house.rows/r.height)));
    const i=(house.rows-row-1)*house.cols+col;
    return i!==from && house.stacks[i].length<limit ? i : undefined;
  }
  function start(e:Touch,color?:BlockColor,from?:number) {
    if(frozen||e.button!==0||e.isPrimary===false||drag.current) return;
    pointerClick.current=false;
    drag.current={color,from,id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function position(x:number,y:number) {
    if(ghost.current) ghost.current.style.transform='translate3d('+x+'px,'+Math.max(28,y-42)+'px,0)';
  }
  function move(e:Touch) {
    const d=drag.current;
    if(!d || d.id!==e.pointerId || frozen) return;
    if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<7) return;
    d.moved=true;
    if(!d.color) return;
    d.x=e.clientX;
    d.y=e.clientY;
    position(d.x,d.y);
    const target=targetAt(d.x,d.y,d.from);
    // The floating block follows the finger without re-rendering the
    // entire puzzle at pointermove frequency.
    if(!preview||preview.target!==target) show({color:d.color,from:d.from,target});
  }
  function release(e:Touch) {
    const d=drag.current;
    if(!d||d.id!==e.pointerId) return;
    if(frozen) return cancel();
    const moved=d.moved||Math.hypot(e.clientX-d.x,e.clientY-d.y)>=7;
    drag.current=undefined;
    pointerClick.current=true;
    // Chromium may omit the compatibility click on a quick tap after a
    // drag. Activate once here (detail 0), ignoring any later native click.
    if(!moved) { e.currentTarget.click(); return; }
    if(!d.color) return;
    show(undefined);
    const i=targetAt(e.clientX,e.clientY,d.from);
    if(i===undefined) return;
    select(undefined);
    last.current=d.color;
    apply(i,d.from===undefined ? {type:'place',color:d.color} : {type:'move',from:d.from});
  }
  function interrupted(e:Touch) {
    if(drag.current?.id===e.pointerId) cancel();
  }
  function clicks(detail:number) {
    // Native click follows pointerup even when a dragged source captured
    // the pointer. Never execute its tap action after a move or cancel.
    return !frozen && !drag.current && (!pointerClick.current || detail===0);
  }
  const handles={
    onPointerMove:move, onPointerUp:release,
    onPointerCancel:interrupted, onLostPointerCapture:interrupted,
  };

  const tools=<div className="spatial-tools bridge-palette" role="group" aria-label="つみきを えらぶ">
    {q.palette.map(color=>{
      const p=blockLabels[color];
      return <button key={color} type="button" className="spatial-tool" aria-label={p.name+'を おく'}
        data-block-color={color} disabled={frozen} aria-pressed={tool?.type==='place'&&tool.color===color}
        {...handles} onPointerDown={e=>start(e,color)}
        onClick={e=>{if(clicks(e.detail)) select({type:'place',color});}}>
        <Block color={color}/><span>{p.name}</span>
      </button>;
    })}
    <button type="button" className="spatial-tool" data-bridge-tool="remove" aria-label="つみきを とる"
      disabled={frozen||!!preview} aria-pressed={tool?.type==='remove'} onClick={()=>select({type:'remove'})}>
      <PlayCue name="unload"/>とる
    </button>
  </div>;

  const frame=bridgeFrame(house);
  const slots=Array.from({ length:house.stacks.length },(_,i)=>
    (house.rows-1-Math.floor(i/house.cols))*house.cols+i%house.cols);
  const targets=<div className="bridge-hitbox" data-bridge-dragging={!!preview||undefined}>
    <div className="bridge-frustum" style={{width:'min(100%, '+(100*frame.width/frame.height)+'cqh)',aspectRatio:frame.width/frame.height}}>
      <div className="bridge-slots" ref={grid} role="group" aria-label="おく ばしょ"
        style={{width:frame.slotWidth*100+'%', height:frame.slotHeight*100+'%',top:frame.slotCenter*100+'%',
          minWidth:44*house.cols,minHeight:44*house.rows,gridTemplateColumns:'repeat('+house.cols+',1fr)'}}>
        {slots.map(i=>{
          const stack=house.stacks[i], height=stack.length, top=stack.at(-1);
          const loose=height>base[i].length;
          const row=Math.floor(i/house.cols), col=i%house.cols;
          const where=(house.rows===1?'':row===0?'まえ ':'おく ')+(col+1)+' ばん';
          const pickUp=tool?.type==='remove'||(loose&&(!tool||height===limit));
          const target=preview?.target===i;
          const source=preview?.from===i;
          const fixed=height>0&&!loose;
          const summary=stack.map(c=>blockLabels[c].name).join('、')||'からっぽ';
          return <button key={i} type="button" className="bridge-slot" data-spatial-cell={i}
            data-height={height} data-top-color={top} data-fixed={fixed||undefined}
            data-bridge-loose={loose||undefined} data-bridge-hover={target||undefined}
            data-bridge-source={source||undefined} data-spatial-highlight={compareCell===i||undefined}
            aria-label={where+'、'+height+'だん、'+summary+(fixed?'、もとの つみき':'')+'、'+(pickUp?'とる':'おく')}
            disabled={frozen} onFocus={()=>focus(i)}
            {...handles} onPointerDown={e=>start(e,loose?top:undefined,i)}
            onClick={e=>{
              if(!clicks(e.detail)) return;
              const color=tool?.type==='place'?tool.color:last.current??q.palette[0];
              if(!pickUp) last.current=color;
              select(undefined);
              apply(i,pickUp?{type:'remove'}:{type:'place',color});
            }}>
            {(fixed||loose)&&<span aria-hidden="true" className="bridge-grip">
              {loose?<PlayCue name="grip"/>:<PlayCue name="lock"/>}
            </span>}
            {target && preview ? <Block color={preview.color}/> :
              !height ? <span className="bridge-empty" aria-hidden="true">＋</span> :
              height<limit&&(!loose||tool?.type==='place'||!!preview)
                ? <span className="bridge-above" aria-hidden="true">＋</span> : null}
          </button>;
        })}
      </div>
    </div>
    {preview&&createPortal(<div className="bridge-ghost" data-bridge-ghost="" aria-hidden="true"
      ref={node=>{ghost.current=node;const d=drag.current;if(node&&d) position(d.x,d.y);}}>
      <Block color={preview.color}/>
    </div>,document.body)}
  </div>;

  return {tools,targets,dragging:!!preview};
}
