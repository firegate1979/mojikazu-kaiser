import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sound } from '../audio/sound';
import { paint, type Robot } from '../game/parts';
import { battleStats } from '../game/progressionV91';
import type { Save } from '../game/save';
import { FULL_CHARGE, pilotTap, starReady, startPatrol, stepPatrol, wantedMedals, windowMs, type Patrol } from '../game/wanted';
import { weaponAction } from '../game/weaponActionV92';
import { HapticButton as Tap } from './HapticButton';
import { shortParts } from './labels';
import { WeaponActionV92 } from './WeaponActionV92';
import './TargetDummyV92.css';

const medals=[
  ['reflect','🛡️','はねかえし'],
  ['break','💥','よろいはずし'],
  ['defeat','🏅','ボスたいじ'],
] as const;

// Only read the active pilot's real milestones. The training model below
// is deliberately not a source of commemorative medals.
export function MedalsV92({save,compact=false}:{save:Save;compact?:boolean}) {
  const earned=wantedMedals(save.wanted);
  return <span className={compact?'v92-pins':'v92-medals'} aria-hidden={compact||undefined}>
    {!compact&&<strong>はじめての<br/>バッジ</strong>}
    {medals.map(([id,icon,text])=><span key={id}
      data-medal={compact?undefined:id} data-earned={earned[id]}>
      <i aria-hidden="true">{icon}</i>
      {!compact&&<span>{text}{earned[id]?' ✓':''}</span>}
    </span>)}
  </span>;
}

type Move='attack'|'guard'|'weak'|'beam';
type Practice={ model:Patrol; move?:Move; damage:number; seq:number };

// Offer a fresh blue ring on demand. Carry only the dummy's own charge;
// keep the same target for a reflect + star pair. No Save, reward, patrol
// clock, result callback or persistence is given to this simulator.
function practiceTap(previous:Practice, move:Move, fresh:Patrol):Practice {
  let before={...fresh,charge:previous.model.charge};
  if (move==='weak') {
    if (!starReady(previous.model)) return previous;
    before=previous.model;
  } else if (move==='guard') {
    before=stepPatrol(before,windowMs(before));
    before=stepPatrol(before,windowMs(before));
  }
  const model=pilotTap(before,move);
  return {model,move,damage:before.hp-model.hp,seq:previous.seq+1};
}

function Strike({robot,reduced,weak}:{robot:Robot;reduced:boolean;weak:boolean}) {
  const {duration}=weaponAction(robot.weapon);
  const [elapsed,set]=useState(0);
  useEffect(()=>{
    if (reduced||typeof requestAnimationFrame!=='function') return;
    const start=performance.now();
    let frame=requestAnimationFrame(tick);
    function tick(now:number) {
      set(now-start);
      if (now-start<duration) frame=requestAnimationFrame(tick);
    }
    return ()=>cancelAnimationFrame(frame);
  },[duration,reduced]);
  return <WeaponActionV92 weapon={robot.weapon} elapsed={elapsed} reduced={reduced} weak={weak}/>;
}

// A light toy version of the robot keeps the live Hangar WebGL context
// untouched. A single class overlay conveys reach, timing and drill ticks;
// damage is always the ONE authoritative HP delta above.
function Range({robot,p,reduced}:{robot:Robot;p:Practice;reduced:boolean}) {
  const [body,trim,accent]=paint[robot.color]??paint[0];
  const {model,move,damage}=p;
  const star=starReady(model);
  const swing=move==='attack'||move==='weak';
  const delay=swing?weaponAction(robot.weapon).hits[0]:0;
  return <div className="v92-range" aria-hidden="true">
    <svg viewBox="0 0 360 160" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M0 117 H360 M0 131 H360 M0 150 H360 M0 157 L95 117 M92 160 L137 117 M180 160 V117 M268 160 L223 117 M360 157 L265 117" stroke="#276099" />
      <ellipse cx="60" cy="135" rx="49" ry="9" fill="#05152f" />
      <ellipse cx="274" cy="135" rx="53" ry="9" fill="#05152f" />
      <g stroke="#0d2546" strokeWidth="3">
        <path fill={body} d="M30 64 9 50 17 91 39 86 M46 103 35 121 26 124 26 134 56 134 61 107 M67 105 73 133 102 133 99 122 89 120 81 99" />
        <path fill={trim} d="M32 69 86 69 90 91 78 112 45 112 33 93Z M82 71 104 70 107 87 85 92Z" />
        <path fill={body} d="M18 73 39 70 48 92 39 110 18 106 12 88Z M40 72 61 84 84 72 78 95 60 106 46 93Z" />
        <circle cx="61" cy="89" r="8" fill={accent} />
        <path fill={body} d="M30 53 35 33 57 22 80 26 93 43 94 58 82 72 43 70Z" />
        <path fill="#132846" stroke={trim} d="M44 45 91 42 90 58 81 63 55 64Z" />
        <path stroke="#68ffff" strokeWidth="5" d="M58 53 67 55 M83 53 86 51" />
        <path fill="#ffcf49" d="M26 14 66 34 98 14 76 42 61 43Z" />
      </g>
      {move==='beam'&&<path className="v92-ray" d="M105 79 H254" stroke={model.special?'#ffde4f':'#61edff'} strokeWidth={model.special?20:9}/>}
      {move==='guard'&&<path d="M80 36 Q116 54 139 44 Q146 101 98 120 Q69 93 80 36Z" fill="#2aa9ff" fillOpacity=".6" stroke="#81faff" strokeWidth="4"/>}
      <path d="M267 103 H281 V125 H308 L317 135 H231 L240 125 H267Z" fill="#5c89be" stroke="#bddcf7" strokeWidth="3" />
      <g className={damage?'v92-bump':''} style={{animationDelay:delay+'ms'}}>
        <circle cx="274" cy="80" r="49" fill="#153356" stroke={star?'#ffe26b':'#6feafa'} strokeWidth="4"/>
        <circle cx="274" cy="80" r="37" fill="#fb6267" stroke="#fef6db" strokeWidth="6"/>
        <circle cx="274" cy="80" r="22" stroke="#fff8e8" strokeWidth="7"/>
        {star&&<path fill="#ffdb26" stroke="#fff3a1" strokeWidth="3" d="M274 42 285 67 312 70 292 89 298 115 274 101 250 115 256 89 236 70 263 67Z"/>}
        {!star&&<g className={model.breakBit?'v92-shed':''} style={{animationDelay:delay+'ms'}}>
          <path d="M248 63 274 54 300 63 296 91 274 109 252 91Z" fill="#506f9a" stroke="#c9f4ff" strokeWidth="4"/>
          <path d="M262 76 274 84 286 76" stroke="#a7f6ff" strokeWidth="5"/>
        </g>}
      </g>
    </svg>
    {swing&&<Strike robot={robot} reduced={reduced} weak={move==='weak'}/>}
  </div>;
}

export function TargetDummyV92({save,close}:{save:Save;close:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  const {robot}=save;
  const stats=battleStats(save);
  const action=weaponAction(robot.weapon);
  const reduced=save.reducedFx||!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const fresh=startPatrol(true,undefined,stats);
  const [p,set]=useState<Practice>({model:fresh,damage:0,seq:0});
  const {model,seq,move,damage}=p;
  const full=model.charge===FULL_CHARGE;
  const ready=starReady(model);
  useLayoutEffect(()=>{
    const node=ref.current!;
    if (node.showModal) node.showModal();
    else node.setAttribute('open','');
    return ()=>{ if (node.open) node.close?.(); };
  },[]);
  useEffect(()=>{
    if (move!=='guard') return;
    // Resolve the flash, then hold the star indefinitely. No deadline.
    const timer=setTimeout(()=>set(current=>current.seq===seq
      ? {...current,model:stepPatrol(current.model,350)}:current),350);
    return ()=>clearTimeout(timer);
  },[move,seq]);
  const tryMove=(next:Move)=>{
    if (next==='weak'&&!ready) return;
    set(current=>practiceTap(current,next,fresh));
    sound.effect(next==='attack'?'weapon':next==='guard'?'reflect':next==='weak'?'crack':'beam',{weapon:robot.weapon});
    if (seq===0) sound.say('まとに あたったよ！');
  };
  const cue=move==='weak'?'よろいが はずれた！':move==='guard'?ready?'⭐ ほしを タッチ！':'はねかえした！'
    :model.special?'フルビーム！':full?'⚡ まんたん！':move==='attack'?action.label:move==='beam'?'ビーム！':'🛡️ はねかえして → ⭐';
  return <dialog ref={ref} className="v92-dummy" data-screen="target-dummy" aria-label="ためしぎり" onCancel={close}
    data-weapon-class={action.kind} data-ap={model.power} data-shield-ms={model.shieldMs}
    data-charge={model.charge} data-charge-step={model.chargeStep} data-armor={model.armor}
    data-damage={damage} data-special={model.special} data-reduced={reduced||undefined}>
    <div className="v92-bay">
      <header><strong>🎯 ためしぎり</strong><small>ごほうびは ないよ</small>
        <Tap label="ためしぎりを おわる" data-dummy-close="" onClick={close}>✕</Tap>
      </header>
      <div className="v92-field">
        <div className="v92-gear">
          <b>{shortParts.weapon[robot.weapon]} Lv{stats.weaponLv}</b>
          <span>⚔️ {model.power}</span><span>🛡️ {(model.shieldMs/1000).toFixed(1)}びょう</span><span>⚡＋{model.chargeStep}</span>
        </div>
        <div className="v92-lane">
          <Range key={seq} p={p} robot={robot} reduced={reduced}/>
          {ready&&<button type="button" className="v92-star" data-dummy-star=""
            aria-label="まとの ほしを タッチ" onClick={()=>tryMove('weak')}/>}
        </div>
        <div className="v92-readout" role="status"><span>{cue}</span><b>ダメージ {damage||'–'}</b></div>
      </div>
      <div className="v92-controls">
        <div className="v92-cells" aria-label={'チャージ '+model.charge+' / '+FULL_CHARGE} role="img">
          ⚡{Array.from({length:FULL_CHARGE},(_,i)=><i key={i} data-lit={i<model.charge}/>)}{model.charge}/{FULL_CHARGE}
        </div>
        <Tap className="blue" data-dummy-action="attack" onClick={()=>tryMove('attack')}>⚔️ こうげき</Tap>
        <Tap className={full?'gold':'purple'} data-dummy-action="beam" onClick={()=>tryMove('beam')}>⚡ {full?'フルビーム':'ビーム'}</Tap>
        <Tap className="blue" data-dummy-action="guard" onClick={()=>tryMove('guard')}>🛡️ はねかえす</Tap>
        <Tap className={ready?'gold':''} data-dummy-action="weak" disabled={!ready} onClick={()=>tryMove('weak')}>⭐ じゃくてん</Tap>
      </div>
      <MedalsV92 save={save}/>
    </div>
  </dialog>;
}
