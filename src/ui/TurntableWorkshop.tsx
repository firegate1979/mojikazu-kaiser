import {LessonListen} from './LessonListen';
import { PlayCue } from './PlayCue';
import { memo, useId, useMemo, useRef, useState } from 'react';
import { missionVoice, rotateInstruction } from '../learning/missionVoice';
import { sound } from '../audio/sound';
import type { Robot } from '../game/parts';
import type { BlockHouse, TurntableSpatialQuestion } from '../learning/spatial';
import { rotateTurntable, rotorHouse, type RotorPose } from '../learning/spatialTurntable';
import { SpatialPresentation, SpatialSvg } from '../three/SpatialStage3D';
import { SampleAndWorkspace } from './SampleAndWorkspace';
import { CargoButton } from './CargoInspection';
import { useAnswerScaffold } from './AnswerScaffold';
import { normalizedTurn, useRotorDegrees, useTurnGesture } from './useTurnGesture';
import './TurntableWorkshop.css';

type Props={
  question:TurntableSpatialQuestion; robot:Robot; stars:number; reduced:boolean;
  voiceAllowed:boolean; pose?:RotorPose; solved:boolean; staticReveal:boolean;
  describe:(h:BlockHouse)=>string; feedback:string; swapGuide?:boolean; hint:()=>void;
  onEdit:(pose:RotorPose)=>void; onFit:(pose:RotorPose)=>void; onSettled:()=>void;
};

const Sample=memo(function Sample({house,label}:{house:BlockHouse;label:string}){
  // This is an inert drawing of the required loading, not a second viewport
  // or a list of clickable rotated candidates.
  return <figure className="spatial-reference" data-rotor-reference="">
    <SpatialSvg sample kind="turntable" house={house} station={house} reduced label={label}/>
  </figure>;
});

const carPaint={red:'#ff8292',blue:'#60cdff',yellow:'#ffce54',green:'#83ea9a'};
function BayIcon({house}:{house:BlockHouse}){
  return <svg viewBox={`0 0 ${house.cols*8} ${house.rows*8}`}>
    {house.stacks.map((stack,i)=>stack.length>0&&
      <rect key={i} x={i%house.cols*8+1} y={Math.floor(i/house.cols)*8+1}
        width="6" height="6" rx="1.2" fill={carPaint[stack.at(-1)!]}/>)}
  </svg>;
}
export function TurntableWorkshop({question:q,robot,stars,reduced,voiceAllowed,pose,solved,staticReveal,
  describe,feedback,swapGuide,hint,onEdit,onFit,onSettled}:Props) {
  const title=useId(),gate=useAnswerScaffold();
  const frozen=solved||!!gate.hinting;
  const dual=q.level>=3;
  const [placed,setPlaced]=useState<RotorPose>(()=>pose??{bay:0,angle:0,moved:false});
  const latest=useRef(placed);
  const degrees=useRef<number>(placed.angle);
  const attempted=useRef<string|undefined>(undefined);
  function edit(value:RotorPose) {
    latest.current=value;
    setPlaced(value);
    onEdit(value);
    sound.effect('small');
  }
  function turn(clicks:number) {
    if(frozen) return;
    degrees.current+=clicks*90;
    edit({...latest.current,angle:normalizedTurn(degrees.current) as RotorPose['angle'],moved:true});
  }
  const {handlers,preview,dragging}=useTurnGesture(90,frozen,turn);
  const display=useRotorDegrees(degrees.current,preview,reduced);
  const current=useMemo(()=>rotorHouse(q,placed.bay),[q,placed.bay]);
  const required=useMemo(()=>rotateTurntable(q.house,q.quarters),[q.house,q.quarters]);
  const visible=useMemo(()=>rotateTurntable(current,placed.angle/90),[current,placed.angle]);
  const sceneLabel='てんしゃだい。'+describe(visible);
  function swap() {
    if(frozen||dragging||!dual) return;
    edit({...latest.current,bay:latest.current.bay===0?1:0});
  }
  function submit() {
    if(frozen||dragging||!gate.canAnswer()||!latest.current.moved) return;
    const key=latest.current.bay+':'+latest.current.angle;
    if(attempted.current===key) return;
    attempted.current=key;
    onFit(latest.current);
  }

  return <section className="spatial-mission spatial-paired rotor-workshop" data-screen="turntable" data-spatial-kind="turntable"
    data-spatial-level={q.level} data-spatial-phase={solved?'reveal':'play'} aria-labelledby={title}>
    <div className="spatial-workbench">
      <div className="spatial-heading">
        <h1 id={title}><i aria-hidden="true">🔄</i> {rotateInstruction}</h1>
        <div className="spatial-help">
          <LessonListen className="spatial-icon" voiceAllowed={voiceAllowed} caption={q.prompt} data-spatial-listen=""
            disabled={solved} onReplay={()=>sound.say(missionVoice(q))}/>
          <button type="button" className="spatial-icon" aria-label="ひんと" data-spatial-hint=""
            disabled={frozen} onClick={hint}><PlayCue name="hint"/><span>ヒント</span></button>
        </div>
      </div>
      <SampleAndWorkspace className="spatial-visuals"
        sample={<Sample house={required} label={'みほん。'+describe(required)}/>}
        workspace={<figure className="spatial-working">
          <div className="rotor-surface">
            {staticReveal ? <div className="spatial-presentation" role="img" aria-label={sceneLabel}
              data-spatial-presentation="" data-spatial-renderer="fallback" data-spatial-view="iso" data-spatial-watchdog="">
              <SpatialSvg kind="turntable" house={current} station={required} reduced solved quarters={q.quarters}
                rotorDegrees={placed.angle} className="spatial-presentation-fallback"/>
            </div> : <SpatialPresentation kind="turntable" house={current} station={required} robot={robot} stars={stars}
              reduced={reduced} solved={solved} quarters={q.quarters} rotorDegrees={solved?placed.angle:display}
              onRevealComplete={onSettled} label={sceneLabel}/>}
            <button type="button" className="rotor-dial" aria-label="でんしゃを まわす"
              data-rotor-dial="" data-rotor-angle={placed.angle} data-rotor-bay={placed.bay}
              data-dragging={dragging||undefined} disabled={frozen} {...handlers}/>
          </div>
        </figure>}/>
    </div>
    <div className="spatial-controls">
      {/* After a touch drag on the dial a browser may drop the next
          compatibility click, so a child's first tap here would be lost. */}
      {dual && <CargoButton className="rotor-swap" data-rotor-swap="" data-swap-guide={swapGuide||undefined} aria-label="でんしゃを のせかえる"
        disabled={frozen||dragging} onTap={swap}>
        <span className="rotor-bay-icons" aria-hidden="true">
          <BayIcon house={current}/> <b>⇄</b> <BayIcon house={rotorHouse(q,placed.bay===0?1:0)}/>
        </span> のせかえ
      </CargoButton>}
      <div className="spatial-actions" role="group" aria-label="むきを かえる">
        <CargoButton className="spatial-tool" data-rotor-left="" aria-label="ひだりに まわす"
          disabled={frozen||dragging} onTap={()=>turn(-1)}><b aria-hidden="true">↶</b></CargoButton>
        <CargoButton className="spatial-tool" data-rotor-right="" aria-label="みぎに まわす"
          disabled={frozen||dragging} onTap={()=>turn(1)}><b aria-hidden="true">↷</b></CargoButton>
        <CargoButton className="spatial-check" data-rotor-fit="" aria-label="はっしゃ"
          disabled={frozen||gate.locked||dragging||!placed.moved} onTap={submit}><PlayCue name="boost"/><span>はっしゃ！</span></CargoButton>
      </div>
      <p className="spatial-feedback" role="status" aria-atomic="true">{feedback}</p>
    </div>
  </section>;
}
