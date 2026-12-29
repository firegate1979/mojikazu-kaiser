import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { Arena } from '../game/stages';
import type { Robot } from '../game/parts';
import { attackDuration, attackFor } from '../anim/moves';
import type { Battle } from './Encounter';
import { View, HomeRobo3D } from './View';
import './mission-pair.css';

export type Duel = { robot:Robot; stars:number; weaponLevel:number; arena:Arena; reduced:boolean; battle:Battle };
type Split = Duel & { header:RefObject<HTMLDivElement|null> };
export const SplitMission = createContext<Split|null>(null);

function Pair({duel}: {duel:Duel}) {
  return <View><HomeRobo3D {...duel} pose={0}/></View>;
}

/** When the puzzle drops to its illustrated working surface (no WebGL2 or a
 * watchdog recovery), render the real character meshes in the empty header.
 * The 3D puzzle owner is unmounted before a new owner can acquire the surface. */
export function FallbackPair() {
  const split = useContext(SplitMission);
  return split?.header.current ? createPortal(<Pair duel={split}/>,split.header.current) : null;
}

/** The rail has its own live pair. Else the header either owns the full
 * surface or reserves its viewport for the spatial renderer to draw into. */
export function MissionPair({duel}: {duel:Duel}) {
  const split=useContext(SplitMission);
  return <div className="battle-robot" ref={split?.header} data-move={duel.battle.move}>
    {!split && <Pair duel={duel}/>}
  </div>;
}

type PracticeProps = Omit<Duel,'battle'> & {
  variant:number; kind:string; answered:boolean; hit?:number; spatial:boolean; children:ReactNode;
};

/** Standalone workshops use exactly the same opponent, equipped rig, timing,
 * and reactions as route missions. This visual clock never writes a save:
 * play is already committed, so "next" remains immediately available. */
export function PracticePair({children,kind,answered,hit,spatial,variant,...props}:PracticeProps) {
  const header=useRef<HTMLDivElement>(null);
  const [beat,setBeat]=useState<'question'|'attack'|'hit'|'won'>(answered?'won':'question');
  useEffect(()=>{
    if(!answered && !hit) { setBeat('question'); return; }
    setBeat('attack');
    const impact=setTimeout(()=>setBeat('hit'),attackFor(props.robot.weapon,'weapon').hit);
    const rest=setTimeout(()=>setBeat(answered?'won':'question'),attackDuration);
    return ()=>{clearTimeout(impact);clearTimeout(rest);};
  },[answered,hit]);
  const phase=beat==='hit'?'attack':beat;
  const duel:Duel={ ...props, battle:{variant,phase,move:'weapon',miss:0,
    barriers:beat==='hit'||beat==='won'?0:1,total:1,power:0,strikeNumber:hit} };
  return <SplitMission.Provider value={spatial&&!answered?{...duel,header}:null}>
    <div className="practice-duel" data-practice-duel={kind} data-phase={phase} aria-hidden="true">
      <MissionPair duel={duel}/>
    </div>
    {children}
  </SplitMission.Provider>;
}
