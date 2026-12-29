import {LessonListen} from './LessonListen';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { missionVoice } from '../learning/missionVoice';
import { sound } from '../audio/sound';
import { parsePart, type Part, type ShapeQuestion } from '../learning/shapes';
import { useAnswerScaffold } from './AnswerScaffold';
import {useCogPlanning,useFirstCogAnswer} from '../cog/observation';
import { SampleAndWorkspace } from './SampleAndWorkspace';
import { CargoButton } from './CargoInspection';
import './ReferenceRounds.css';
import { ShapeArt } from './ShapeArt';
import { normalizedTurn, useTurnGesture } from './useTurnGesture';
import '../board-turntable.css';

export type BoardTurnAngle = 0 | 90 | 180 | 270;
type Props = {
  question: ShapeQuestion;
  reduced?: boolean;
  voiceAllowed?: boolean;
  angle?: BoardTurnAngle;
  onAngle?: (value: BoardTurnAngle) => void;
  /** Regular shape puzzles distinguish a mirrored piece and use 45° detents.
   * Old final stations keep their saved four-position dial and single part. */
  practice?: boolean;
  assisted?: boolean;
  onSolve: (first: boolean, energy: 1 | 2 | 4) => void;
  onMiss: () => void;
};

const directions = ['うえ','みぎうえ','みぎ','みぎした','した','ひだりした','ひだり','ひだりうえ'] as const;
function describe(shape: Part['shape'], angle:number, reflected=false) {
  const turn=angle/45;
  const end=directions[(turn+(reflected?6:2))%8];
  if(shape==='L') return 'ながい てが '+directions[turn]+'、みじかい てが '+end;
  if(shape==='flag') return 'はたの さきが '+end+'、ぼうが '+directions[turn];
  if(shape==='zig') return ['よこなが','みぎさがり','たてなが','みぎあがり'][turn%4]+'の ジグザグ'+(reflected?'、うら':'');
  return directions[turn]+' むき';
}

function sameOrientation(target: Part, angle:number, reflected:boolean): boolean {
  // A Z has half-turn symmetry; L and flag have none. A reflection is not
  // a further turn on this dial. Swapping parts never submits an answer.
  const symmetry = target.shape === 'zig' ? 180 : 360;
  return target.mirror===reflected && !target.half && (angle - target.turn) % symmetry === 0;
}

export function BoardTurntable(props: Props) {
  return <TurnRound key={props.question.target} {...props}/>;
}

function TurnRound({ question, reduced, voiceAllowed = true, angle, onAngle, practice=false, assisted, onSolve, onMiss }: Props) {
  const gate=useAnswerScaffold();
  const plan=useCogPlanning('spatial',gate.locked);
  const recordMirror=useFirstCogAnswer('mirrorConfusion');
  const title=useId();
  const model=useRef<HTMLDivElement>(null);
  const spinner=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const sampleBox=model.current, dialBox=spinner.current;
    if(!sampleBox || !dialBox || typeof ResizeObserver!=='function')return;
    const observer=new ResizeObserver(entries=>{
      for(const {target,contentRect:{width,height}} of entries){
        if(!width || !height)continue;
        const dial=target===dialBox;
        const side=Math.min(Math.min(width,height)*(dial ? .96 : .84),dial?278:138);
        (dial?dialBox:sampleBox).style.setProperty('--turntable-side',side+'px');
      }
    });
    observer.observe(sampleBox);
    observer.observe(dialBox);
    return ()=>observer.disconnect();
  },[]);
  const target=parsePart(question.target);
  const step=practice?45:90;
  const mirrorIndex=question.options.indexOf(target.shape+'~m');
  const dual=practice && mirrorIndex>=0;
  const [reflected,setReflected]=useState(dual && mirrorIndex<question.options.indexOf(target.shape));
  const [visualAngle,setVisualAngle]=useState<number>(angle??0);
  const current=useRef<number>(angle??0);
  const missed=useRef(false);
  const lastTry=useRef<string|undefined>(undefined);
  const done=useRef(false);
  const [fit,setFit]=useState<'idle'|'retry'|'seated'>('idle');
  const [moved,setMoved]=useState(false);

  useLayoutEffect(()=>{
    if(angle!==undefined && angle!==normalizedTurn(current.current)) {
      current.current=angle;
      setVisualAngle(angle);
    }
  },[angle]);

  const logical=normalizedTurn(visualAngle);
  const seated=fit==='seated';
  const frozen=seated || !!gate.hinting;
  function turn(clicks:number) {
    if(done.current||frozen) return;
    plan();
    current.current+=clicks*step;
    setVisualAngle(current.current);
    setMoved(true);
    setFit('idle');
    if(!practice) onAngle?.(normalizedTurn(current.current) as BoardTurnAngle);
    sound.effect('small');
  }
  const {preview,dragging,handlers}=useTurnGesture(step,frozen,turn);

  function submit() {
    if(done.current || dragging || (practice&&!moved) || !gate.canAnswer()) return;
    const chosen=normalizedTurn(current.current);
    plan();
    if(dual&&!missed.current&&!assisted&&!gate.assisted)recordMirror(reflected!==target.mirror);
    if(!sameOrientation(target,chosen,reflected)) {
      const tried=chosen+':'+reflected;
      if(lastTry.current===tried) return;
      gate.wrong();
      setFit('retry');
      lastTry.current=tried;
      missed.current=true;
      onMiss();
      sound.effect('hint');
      return;
    }
    done.current=true;
    gate.finish();
    setFit('seated');
    const first=!assisted && !missed.current;
    sound.effect('bigclank');
    if(voiceAllowed) sound.say(question.win);
    onSolve(first,first && !gate.assisted?4:1);
  }

  return <section className={'mission mission-shape board-turntable reference-round'+(practice?' brain-mission':'')+(seated?' is-solved':'')}
    data-screen="shape" data-task="rotate" data-level={question.level} data-turntable="" data-turntable-step={step}
    data-turntable-angle={logical} data-turntable-fit-state={fit}
    data-turntable-motion={reduced ? 'still' : undefined} aria-labelledby={title}>
    <header className="question-bar board-turntable-title">
      <h1 id={title} className="q-badge"><span className="q-icon" aria-hidden="true">🔄</span>
        <span className="q-text">おなじ むきに まわしてね</span></h1>
    </header>
    <SampleAndWorkspace className="board-turntable-stage"
      sample={
        <div ref={model} className="board-turntable-model">
          <div className="board-turntable-socket" data-turntable-socket="" role="img"
            aria-label={'わく：'+describe(target.shape,normalizedTurn(target.turn))}>
            <ShapeArt part={question.target} shadow/>
            {seated && <ShapeArt part={question.target} fill="#ffca49" className="board-turntable-inserted"/>}
          </div>
        </div>
      }
      workspace={<div className="board-turntable-work">
        <div ref={spinner} className="board-turntable-spinner">
          <button type="button" className="board-turntable-dial" data-turntable-dial=""
            title="まわす" aria-label={'パーツ：'+describe(target.shape,logical,reflected)}
            disabled={frozen} data-dragging={dragging||undefined} {...handlers}>
            <span className="board-turntable-piece" style={{transform:'rotate('+(visualAngle+(preview??0))+'deg)'}}>
              <ShapeArt part={target.shape+(reflected?'~m':'')} fill="#ffca49"/>
            </span>
          </button>
        </div>
        <div className="board-turntable-controls" role="group" aria-label="むきを かえる">
          {/* A browser may drop the first compatibility click after a dial
              drag; commit touch taps on release so none is lost. */}
          <CargoButton className="tap board-turntable-turn" aria-label="ひだりに まわす" data-turntable-left=""
            disabled={frozen||dragging} onTap={()=>turn(-1)}><b aria-hidden="true">↶</b> ひだり</CargoButton>
          <CargoButton className="tap board-turntable-turn" aria-label="みぎに まわす" data-turntable-right=""
            disabled={frozen||dragging} onTap={()=>turn(1)}><b aria-hidden="true">↷</b> みぎ</CargoButton>
          {dual && <CargoButton className="tap board-turntable-swap" aria-label="パーツを いれかえる" data-turntable-swap=""
            disabled={frozen||dragging} onTap={()=>{setReflected(v=>!v);setFit('idle');sound.effect('small');}}>
            <b aria-hidden="true">⇄</b>いれかえ</CargoButton>}
          <CargoButton className="tap gold board-turntable-confirm" aria-label="はめる" data-turntable-fit=""
            disabled={seated || gate.locked || dragging || (practice&&!moved)} onTap={submit}><b aria-hidden="true">◇</b> はめる</CargoButton>
          <LessonListen className="board-turntable-listen" voiceAllowed={voiceAllowed} disabled={seated}
            caption={missionVoice(question)} onReplay={()=>sound.say(missionVoice(question))}/>
        </div>
      </div>}
    />
    <div className="board-turntable-feedback" role="status" aria-atomic="true">
      {seated?'ぴったり！':fit==='retry'?(dual?'まわす？ いれかえる？':'もう すこし まわしてみよう'):<>
        <span aria-hidden="true">わくと おなじなら「はめる」</span>
        <span className="board-turntable-sr">パーツ：{describe(target.shape,logical,reflected)}</span>
      </>}
    </div>
  </section>;
}
