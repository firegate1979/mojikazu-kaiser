import { useLayoutEffect, useRef, useState } from 'react';
import {partPictogram} from './partPictogram';
import { parts } from '../game/parts';
import { station } from '../game/routes';
import type { Save } from '../game/save';
import { wantedMedals } from '../game/wanted';
import { HapticButton as Tap } from './HapticButton';
import { Pilot } from './Pilot';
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

const trainingTrip = station(0);
const ignore = () => {};

export function TargetDummyV92({save,close}:{save:Save;close:()=>void}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [weapon,selectWeapon] = useState(save.robot.weapon);
  const reduced = save.reducedFx || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  useLayoutEffect(()=>{
    const node = ref.current!;
    if (node.showModal) node.showModal();
    else node.setAttribute('open','');
    return ()=>{ if (node.open) node.close?.(); };
  },[]);
  return <dialog ref={ref} className="v92-dummy" data-screen="target-dummy" aria-label="ためしぎり" onCancel={close}>
    <div className="v92-bay">
      <header>
        <strong>🎯 ためしぎり</strong>
        <small>ごほうびは ないよ</small>
        <Tap label="ためしぎりを おわる" data-dummy-close="" onClick={close}>✕</Tap>
      </header>
      <div className="v92-gear" role="group" aria-label="ぶき">
        {parts.weapon.map((name,index)=><Tap key={name} label={name} data-dummy-weapon={index} selected={weapon===index}
          scrollable onClick={()=>selectWeapon(index)}>{partPictogram.weapon[index]}</Tap>)}
      </div>
      <Pilot key={weapon} practice test arena="city" save={{...save,robot:{...save.robot,weapon}}}
        trip={trainingTrip} reduced={reduced} register={ignore} exit={close}/>
      <MedalsV92 save={save}/>
    </div>
  </dialog>;
}
