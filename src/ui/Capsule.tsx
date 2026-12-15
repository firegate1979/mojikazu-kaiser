import { useCallback, useEffect, useLayoutEffect, useRef, useState,
  type PointerEvent, type ReactNode } from 'react';
import { sound } from '../audio/sound';
import { lines } from '../audio/lines';
import type { CapsuleDrop } from '../game/gacha';
import { paint, type Robot } from '../game/parts';
import { GachaStage3D } from '../three/GachaStage3D';
import type { GachaFrame, GachaHandle, GachaMode, GachaPhase } from '../three/GachaContracts';
import { shortParts, categoryNames } from './labels';
import { HapticButton as Tap } from './HapticButton';
import { dialAngle, ratchet, rollStart, teeth, TURN } from './GachaInteraction';
import '../gacha.css';

type Props = {
  preview:ReactNode; drop:CapsuleDrop; equip:()=>void; next:()=>void;
  robot:Robot; stars:number; fittedStars?:number; reduced:boolean; index:number; total:number;
};
type Drag = { id:number; x:number; y:number; r:number; startX:number; startY:number;
  prior:number|null; moved:boolean };
const kinds = { standard:'ガチャ', boss:'ボス', express:'とっきゅう', legend:'レジェンド' };
const hints = {
  coin:'メダル ぽん！', ready:'ぐるっと まわそう！', turning:'ぐるぐる…',
  dispense:'ころころ…', unopened:'パカッと あけよう！', opening:'パカッ！',
};

export function Capsule({ drop, equip, next, robot, stars, fittedStars, reduced, index, total }:Props) {
  const [phase,setPhase] = useState<GachaPhase>(() => rollStart(index).phase);
  const [rotation,setRotation] = useState(() => rollStart(index).rotation);
  const [mode,setMode] = useState<GachaMode>('loading');
  const [handle,setHandle] = useState<GachaHandle>();
  const [nudge,setNudge] = useState(false);
  const [dragging,setDragging] = useState(false);
  const previous = useRef(index), initial = useRef({robot,stars});
  const current = useRef(phase), angle = useRef(rotation);
  const advancing = useRef(false), drag = useRef<Drag>(undefined);
  const skipClick = useRef(false);
  const heldPointers = useRef(new Set<number>());
  const wasEquipped = initial.current.robot[drop.category]===drop.index;
  const open = phase==='reveal' || phase==='equipping' || phase==='equipped';
  const ready = phase==='ready', unopened = phase==='unopened';
  const message = drop.kind === 'legend' && drop.upgraded ? 'いっきに パワーアップ！' : drop.isNew ? 'あたらしい パーツ！' : drop.upgraded ? '★ パワーアップ！！' : '★ さいこう パワー！';
  const change = useCallback((value:GachaPhase) => {
    current.current=value;
    setPhase(value);
    setNudge(false);
  },[]);
  const hit = useCallback((value:GachaHandle) => {
    setHandle(h => h && Math.abs(h.x-value.x)+Math.abs(h.y-value.y)<.001 && Math.abs(h.r-value.r)<.25 ? h : value);
  },[]);

  // Keep one stage for the batch. A resumed queue enters at its saved pocket,
  // and neither coming back here nor sorting out a missed frame can roll a prize.
  useLayoutEffect(() => {
    if (previous.current===index) return;
    previous.current=index;
    initial.current={robot,stars};
    drag.current=undefined;
    skipClick.current=advancing.current=false;
    setDragging(false);
    const start=rollStart(index);
    angle.current=start.rotation;
    setRotation(start.rotation);
    change(start.phase);
  },[index,robot,stars,change]);

  const advanceDial = useCallback((value:number) => {
    if (value<=angle.current) return;
    const before=teeth(angle.current), after=teeth(value);
    angle.current=value;
    setRotation(value);
    if (after>before) {
      // Don't play a burst of missed clicks after a suspended frame.
      sound.effect(Math.floor(after/3)>Math.floor(before/3)?'gachaGear':'gachaRatchet');
      sound.layer({capsuleStage:Math.min(3,Math.ceil(after/4))});
    }
  },[]);
  const act = useCallback(() => {
    if (advancing.current || drag.current) return;
    if (current.current==='ready') change('turning');
    else if (current.current==='unopened') change('opening');
  },[change]);

  useEffect(() => {
    if (phase!==current.current) return;
    let raf=0;
    const timers:ReturnType<typeof setTimeout>[]=[];
    const after=(ms:number,fn:()=>void) => timers.push(setTimeout(() => {
      if (current.current===phase) fn();
    },ms));
    switch (phase) {
      case 'coin':
        sound.effect('gachaCoin');
        after(reduced?100:450,()=>change('ready'));
        break;
      case 'turning': {
        const from=angle.current, started=performance.now();
        const duration=reduced?110:Math.max(115,900*(1-from/TURN));
        const frame=(t:number) => {
          if (current.current!=='turning') return;
          const fraction=Math.max(0,Math.min(1,(t-started)/duration));
          advanceDial(from+(TURN-from)*fraction);
          if (fraction<1) raf=requestAnimationFrame(frame);
        };
        if (!reduced) raf=requestAnimationFrame(frame);
        after(duration,()=>{advanceDial(TURN);change('dispense');});
        break;
      }
      case 'dispense':
        after(reduced?35:310,()=>sound.effect('gachaDrop'));
        after(reduced?120:850,()=>change('unopened'));
        break;
      case 'opening':
        sound.effect('gachaOpen');
        after(reduced?100:550,()=>change('reveal'));
        break;
      case 'reveal':
        sound.say(lines.capsule(drop.name,message,drop.kind==='legend',!!drop.bonusColor));
        break;
      case 'equipping':
        after(reduced?50:610,()=>sound.effect('gachaDock'));
        after(reduced?130:850,()=>change('equipped'));
        break;
    }
    return () => { cancelAnimationFrame(raf);timers.forEach(clearTimeout); };
  },[phase,index,reduced,change,advanceDial,drop.name,drop.kind,drop.bonusColor,message]);

  useEffect(() => {
    if (!open) return;
    const clear=()=>sound.layer({capsuleStage:0});
    const timeout=setTimeout(clear,240000/136);
    return () => { clearTimeout(timeout); clear(); };
  },[open,index]);
  useEffect(()=>()=>sound.layer({capsuleStage:0}),[]);

  // Idle help is deliberately limited to the two physical actions. It can
  // never choose equipment, acknowledge an item, or advance the queue.
  useEffect(() => {
    // A finger can stay down even after completing a full manual revolution.
    // Retain that fact across dispense until the actual up/cancel, not just
    // until the handle disappears and releases its capture.
    const held=heldPointers.current;
    let hint:ReturnType<typeof setTimeout>, help:ReturnType<typeof setTimeout>;
    const clear=()=>{clearTimeout(hint);clearTimeout(help);};
    const restart=() => {
      clear();
      setNudge(false);
      if ((!ready && !unopened) || held.size || drag.current || document.hidden) return;
      hint=setTimeout(()=>setNudge(true),3000);
      help=setTimeout(act,6800);
    };
    const down=(e:globalThis.PointerEvent)=>{held.add(e.pointerId);restart();};
    const up=(e:globalThis.PointerEvent)=>{held.delete(e.pointerId);restart();};
    const lostCapture=(e:globalThis.PointerEvent)=>{ if (!e.buttons) up(e); };
    const leave=()=>{
      held.clear();drag.current=undefined;setDragging(false);restart();
    };
    restart();
    window.addEventListener('pointerdown',down,true);
    window.addEventListener('pointerup',up);
    window.addEventListener('pointercancel',up);
    window.addEventListener('lostpointercapture',lostCapture);
    window.addEventListener('keydown',restart,true);
    window.addEventListener('focusin',restart);
    window.addEventListener('blur',leave);
    document.addEventListener('visibilitychange',leave);
    return () => {
      clear();
      window.removeEventListener('pointerdown',down,true);
      window.removeEventListener('pointerup',up);
      window.removeEventListener('pointercancel',up);
      window.removeEventListener('lostpointercapture',lostCapture);
      window.removeEventListener('keydown',restart,true);
      window.removeEventListener('focusin',restart);
      window.removeEventListener('blur',leave);
      document.removeEventListener('visibilitychange',leave);
    };
  },[ready,unopened,act]);

  function begin(event:PointerEvent<HTMLButtonElement>) {
    if (current.current!=='ready' || drag.current || !event.isPrimary || event.button!==0) return;
    const box=event.currentTarget.getBoundingClientRect();
    const x=box.left+box.width*.5,y=box.top+box.height*.5,r=box.width*.5;
    if (event.currentTarget.setPointerCapture) {
      try { event.currentTarget.setPointerCapture(event.pointerId); }
      catch { return; } // Touch was cancelled; no in-progress drag to capture.
    }
    skipClick.current=false;
    drag.current={id:event.pointerId,x,y,r,startX:event.clientX,startY:event.clientY,
      prior:dialAngle(event.clientX-x,event.clientY-y,r),moved:false};
    setDragging(true);
  }
  function move(event:PointerEvent<HTMLButtonElement>) {
    const d=drag.current;
    if (!d || d.id!==event.pointerId || current.current!=='ready') return;
    if (!d.moved && Math.hypot(event.clientX-d.startX,event.clientY-d.startY)<6) return;
    d.moved=skipClick.current=true;
    const nextAngle=dialAngle(event.clientX-d.x,event.clientY-d.y,d.r);
    advanceDial(ratchet(angle.current,d.prior,nextAngle));
    d.prior=nextAngle;
    if (angle.current>=TURN) {
      drag.current=undefined;
      setDragging(false);
      change('dispense');
    }
  }
  function release(event:PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id!==event.pointerId) return;
    if (event.type==='pointerup') move(event);
    else skipClick.current=true;
    drag.current=undefined;
    setDragging(false);
  }
  function attach() {
    if (current.current!=='reveal' || advancing.current || wasEquipped) return;
    change('equipping');
    equip(); // Accepted taps persist even if the app closes mid-animation.
  }
  function onward() {
    if (advancing.current || !['reveal','equipped'].includes(current.current)) return;
    advancing.current=true;
    next();
  }
  const remaining=total-index;
  const frame:GachaFrame={phase,rotation,drop,remaining,index,total,reduced};
  const visibleHit = mode==='3d' && handle;
  const beforeFit=phase==='equipping';
  const fitted=phase==='equipped' || wasEquipped;
  return <section className="capsule-screen gacha" data-screen="capsule" data-open={open||undefined}
    data-kind={drop.kind} data-new={drop.isNew} data-phase={phase} data-mode={mode} data-index={index}
    data-rotation={rotation} data-total={total} data-remaining={remaining} data-nudge={nudge||undefined}
    data-dragging={dragging||undefined} data-reduced={reduced||undefined}>
    <div className="capsule-visual gacha-scene" data-rarity={open || unopened || phase==='opening' ? drop.rarity : 'silver'}>
      {mode!=='fallback' && <GachaStage3D frame={frame} robot={beforeFit?initial.current.robot:robot} stars={beforeFit?initial.current.stars:stars}
        fittedStars={fittedStars} onMode={setMode} onHandle={hit}/>}
      {mode!=='3d' && <FlatMachine frame={frame} open={open}/>}
      {ready && <div className="gacha-dial"
        style={visibleHit?{left:100*visibleHit.x+'%',top:100*visibleHit.y+'%',width:Math.max(62,2*visibleHit.r)}:undefined}>
        <button className="gacha-handle" type="button" aria-label="ハンドルを まわす"
          onPointerDown={begin} onPointerMove={move} onPointerUp={release} onLostPointerCapture={release}
          onPointerCancel={release} onContextMenu={e=>e.preventDefault()}
          onKeyDown={()=>{skipClick.current=false;}}
          onClick={()=>{if (!skipClick.current) act(); skipClick.current=false;}}/>
        <span aria-hidden="true">↻</span>{nudge && <i aria-hidden="true">👆</i>}
      </div>}
      {unopened && <button type="button" className="gacha-open" aria-label="カプセルを あける" onClick={act}>
        {nudge && <i aria-hidden="true">👆</i>}</button>}
    </div>
    <div className="capsule-actions gacha-panel">
      <div className="gacha-pocket" aria-label={total+'こ の '+(index+1)+'こめ'}>
        <span className={drop.kind==='express'?'express-crate':''}>{kinds[drop.kind]}</span>
        <div aria-hidden="true">{Array.from({length:total},(_,n)=>
          <i key={n} className={n===index?'now':n<index?'done':''}/>)}</div>
        <b>{index+1} / {total}</b>
      </div>
      {open ? <>
        <div className="capsule-result" role="status">
          <span>{phase==='equipping'?'ガッタイ！':message}</span>
          <h2>{shortParts[drop.category][drop.index]}</h2>
          <b>{'★'.repeat(drop.stars)}{drop.rarity==='rainbow' && !drop.bonusColor && ' 🌈 にじ'}
            {drop.bonusColor && <small>＋🎨 {shortParts[drop.bonusColor.category][drop.bonusColor.index]}いろ</small>}
          </b>
        </div>
        <div className="gacha-choices">
          <Tap className="blue full gacha-fit" disabled={fitted || beforeFit} onClick={attach}>
            {fitted?'✓ そうびずみ':beforeFit?'ガッタイ！':'そうび！'}
          </Tap>
          <Tap className="gold full gacha-next" disabled={beforeFit} onClick={onward}>つぎへ ›</Tap>
        </div>
      </> : <>
        <p className="gacha-hint" aria-live="polite">{hints[phase]}</p>
        <Tap className="gold full capsule-knock" disabled={!ready&&!unopened || dragging} onClick={act}>
          {phase==='coin'||ready||phase==='turning'?'↻ まわす':'あける！'}
        </Tap>
      </>}
    </div>
  </section>;
}

// No second WebGL mount: this vector cabinet is also the loading placeholder.
// The handle and opening use the same controls and the same awarded drop.
const shellColors=['#00bdcd','#ed6374','#ffc147','#956af3','#52a1fa','#63cf73'];
const flatPart = {
  head:'M-59 -34 -25 -18 -20 -33 0 -44 20 -33 25 -18 59 -34 31 3 25 32 0 48 -25 32 -31 3Z',
  wing:'M-9 -18 -56 -47 -55 -13 -42 -3 -50 -2 -38 22 -16 33 0 16 16 33 38 22 50 -2 42 -3 55 -13 56 -47 9 -18Z',
  weapon:'M-47 37 -20 9 -31 -3 -22 -11 -10 -1 26 -37 53 -43 44 -17 8 17 19 30 9 39 -4 26 -32 52Z',
  shield:'M0 -49 45 -31 42 13 26 34 0 52 -26 34 -42 13 -45 -31Z',
  color:'M0 -49C7 -30 41 2 41 18A41 41 0 1 1 -41 18C-41 2 -7 -30 0 -49Z',
};
function FlatMachine({frame,open}:{frame:GachaFrame;open:boolean}) {
  const {rotation,phase,drop}=frame;
  const color=drop.category==='color' ? paint[drop.index][0] : shellColors[drop.index%shellColors.length];
  const aim=rotation*180/Math.PI;
  const delivery=phase==='dispense' || phase==='unopened' || phase==='opening';
  return <svg className="gacha-flat" viewBox="0 0 360 480" aria-hidden="true" data-flat-part={open?drop.key:undefined}>
    <defs>
      <linearGradient id="gacha-glass" x2="0" y2="1">
        <stop stopColor="#63cfea"/><stop offset="1" stopColor="#112750"/>
      </linearGradient>
      <linearGradient id="gacha-edge">
        <stop stopColor="#597ead"/><stop offset=".28" stopColor="#fff"/><stop offset=".78" stopColor="#cbe6fd"/>
        <stop offset="1" stopColor="#789bc7"/>
      </linearGradient>
      <linearGradient id="gacha-rainbow">
        <stop stopColor="#ff8e9c"/><stop offset=".3" stopColor="#ffde64"/><stop offset=".65" stopColor="#5af4cc"/>
        <stop offset="1" stopColor="#bb95ff"/>
      </linearGradient>
    </defs>
    <ellipse cx="180" cy="451" rx="148" ry="18" fill="#08152c"/>
    <g opacity={open ? .09 : delivery ? .28 : 1}>
      <rect x="43" y="174" width="274" height="274" rx="40" fill="#173872" stroke="#8aedff" strokeWidth="4"/>
      <rect x="51" y="181" width="258" height="252" rx="33" fill="#2564b9" stroke="#528edf" strokeWidth="3"/>
      <path d="M56 194V133A124 104 0 0 1 304 133V194Z" fill="url(#gacha-glass)" stroke="#a4f7ff" strokeWidth="7"/>
      {Array.from({length:18},(_,i)=>{
        const row=Math.floor(i/6),x=180+(i%6-2.5)*(row===2?30:38);
        const lift=Math.sin(rotation*3+i)*5;
        return <g key={i} transform={'translate('+x+' '+(177-row*37+lift)+') rotate('+(i*123-aim*.68)+')'}>
          <circle r="20" fill={shellColors[(i+2*row)%6]} stroke="#183266" strokeWidth="2"/>
          <path d="M-20 0A20 20 0 0 1 20 0Z" fill="#d0f4ff" fillOpacity=".85"/>
          <path d="M-11 -8Q-8 -13 -3 -13" stroke="white" strokeWidth="5" strokeLinecap="round" fill="none"/>
        </g>;
      })}
      <path d="M76 142Q74 83 137 63" stroke="white" strokeOpacity=".6" strokeWidth="11" fill="none" strokeLinecap="round"/>
      <rect x="33" y="191" width="294" height="23" rx="10" fill="url(#gacha-edge)" stroke="#305f96" strokeWidth="3"/>
      <rect x="43" y="198" width="274" height="7" rx="3" fill="#f9a31c"/>
      <path d="M126 42Q180 14 234 42L226 54H134Z" fill="#ffb64c" stroke="#fff4a8" strokeWidth="5"/>
      <rect x="62" y="249" width="42" height="63" rx="13" fill="#173260" stroke="#77ccff" strokeWidth="4"/>
      <path d="M83 263V299" stroke="#101528" strokeWidth="9" strokeLinecap="round"/>
      {phase==='coin'&&<circle className="gacha-token" cx="83" cy="280" r="26" stroke="#fff1a0" strokeWidth="6" fill="#f7a727"/>}
      <circle cx="180" cy="291" r="68" fill="#11315b" stroke="#addcfa" strokeWidth="5"/>
      {Array.from({length:12},(_,i)=>
        <circle key={i} cx="180" cy="230" r="4" transform={'rotate('+((i+1)*30)+' 180 291)'} fill={i<teeth(rotation)?'#ffe972':'#7aa8d8'}/>)}
      <g transform={'rotate('+aim+' 180 291)'}>
        <circle cx="180" cy="291" r="52" fill="url(#gacha-edge)" stroke="#667dab" strokeWidth="4"/>
        <rect x="128" y="274" width="104" height="34" rx="16" fill="#eb5643" stroke="#ffd087" strokeWidth="6"/>
        <circle cx="215" cy="291" r="8" fill="#fff3a2"/>
      </g>
      <rect x="82" y="369" width="196" height="55" rx="23" fill="#081635" stroke="#94c1f0" strokeWidth="5"/>
      <path d="M103 380H257" stroke="#3d5887" strokeWidth="7" strokeLinecap="round"/>
    </g>
    {delivery && <g transform="translate(180 240)">
      <g className="gacha-shell">
        <g className="gacha-lid">
          <path d="M-92 0A92 92 0 0 1 92 0Z" fill="url(#gacha-glass)" stroke="#b3f3ff" strokeWidth="6"/>
          <path d="M-64 -33Q-54 -58 -25 -65" fill="none" stroke="#fff" strokeWidth="12" strokeLinecap="round"/>
        </g>
        <g className="gacha-cup">
          <path d="M-92 0A92 92 0 0 0 92 0Z" fill={color} stroke="#dfebff" strokeWidth="5"/>
          <rect x="-98" y="-9" width="196" height="18" rx="9" fill={drop.rarity==='gold'?'#ffdb76':'url(#gacha-edge)'}/>
        </g>
      </g>
    </g>}
    {open && <g transform="translate(180 232)">
      <g className="gacha-medal">
        <circle r="105" stroke={drop.rarity==='rainbow'?'url(#gacha-rainbow)':drop.rarity==='gold'?'#ffdb76':'#c3e7ff'}
          strokeWidth="10" fill="#152953"/>
        <path d={flatPart[drop.category]} transform="scale(1.35)" fill={drop.category==='color' && drop.index===6?'url(#gacha-rainbow)':color}
          stroke="#ebfaff" strokeLinejoin="round" strokeWidth="4"/>
        <path d="M0 -22 6 -8 22 -6 10 5 14 21 0 13 -14 21 -10 5 -22 -6 -6 -8Z" fill="#fff29b" stroke="#c78b39" strokeWidth="3"/>
      </g>
      <text x="0" y="151" fontSize="29" fontWeight="900" textAnchor="middle" fill="white">{categoryNames[drop.category]}</text>
    </g>}
  </svg>;
}
