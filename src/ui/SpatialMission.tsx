import {brainLines} from '../audio/lines';
import {LessonListen} from './LessonListen';
import { PlayCue } from './PlayCue';
import {
  useCallback, useEffect, useId, useRef, useState, type ReactNode,
} from 'react';
import { blockLabels as labels, useBridgePlacement } from './BridgePlacement';
import { useAnswerScaffold } from './AnswerScaffold';
import {useCogPlanning,useFirstCogAnswer} from '../cog/observation';
import { sound } from '../audio/sound';
import { quantityLines } from '../audio/lines';
import type { Robot } from '../game/parts';
import {
  bridgeHint, bridgeIntroVoice, bridgeMatches, cameraMatches, editBridge, projectHouse, readBridgeProgress, sameProjection,
  type BlockHouse, type BridgeAction, type Projection,
  type SpatialPlane, type SpatialQuestion,
} from '../learning/spatial';
import { readRotorPose, rotorFits, rotorHouse, type RotorPose } from '../learning/spatialTurntable';
import { CargoButton, useCargoInspection } from './CargoInspection';
import { SampleAndWorkspace } from './SampleAndWorkspace';
import { TurntableWorkshop } from './TurntableWorkshop';
import { SpatialPresentation, SpatialSvg } from '../three/SpatialStage3D';
import '../spatial.css';

export type SpatialMissionProgress = {
  id: string;
  house?: BlockHouse;
  plane?: SpatialPlane;
  rotor?: RotorPose;
  assisted?: boolean;
  wrong?: number;
};

type Outcome = (first: boolean, energy: 1 | 2 | 4, slips?: number) => void;
type SolvedOutcome = { first:boolean; energy:1|2|4; slips:number };
const resolvedHold = 160;
const revealWatchdog = 4600;
const rescueHold = 320;
type Props = {
  question: SpatialQuestion;
  robot: Robot;
  stars: number;
  reduced: boolean;
  voiceAllowed?: boolean;
  foundationNumbers?: boolean;
  progress?: SpatialMissionProgress;
  onProgress?: (value: SpatialMissionProgress) => void;
  onAssist?: () => void;
  /** Persist and latch the result immediately, without unmounting the scene. */
  onCommit?: Outcome;
  /** Hand off after showing the matching image or train crossing. */
  onSolve: Outcome;
};

const themes = {
  bridge:{icon:'🔧',scene:'はしの つみき'},
  camera:{icon:'📷',scene:'えきの たてもの'},
  cargo:{icon:'📦',figure:'☝ はこを おすと ✓',scene:'かしゃの はこ'},
} as const;
const directions = {
  front: { name:'まえ', icon:'↑' },
  right: { name:'みぎ', icon:'←' },
  top: { name:'うえ', icon:'↓' },
} as const;

function houseDescription(house: BlockHouse) {
  return house.stacks.map((stack, i) => {
    const row = Math.floor(i / house.cols), col = i % house.cols;
    return `${row + 1} れつ ${col + 1} ばん、${stack.length ? stack.map(c => labels[c].name).join('、') : 'からっぽ'}`;
  }).join('。');
}
function projectionDescription(picture: Projection) {
  return Array.from({ length:picture.height }, (_, i) => picture.cells
    .slice(i * picture.width, (i + 1) * picture.width)
    .map(color => color ? labels[color].name : 'すきま').join('、')).join('。');
}

/** These answer images are flat photographs, not individual 3D renderers. */
function Photo({ picture }: { picture: Projection }) {
  const s = 27, w = picture.width * s, h = picture.height * s;
  return <svg className="spatial-photo" viewBox={`-3 -3 ${w + 6} ${h + 6}`} aria-hidden="true" focusable="false">
    {picture.cells.map((color, i) => {
      const x = (i % picture.width) * s, y = Math.floor(i / picture.width) * s;
      const swatch = color && labels[color];
      return <g key={i}>
        <rect x={x + .6} y={y + .6} width={s - 1.2} height={s - 1.2} rx="2"
          fill={swatch ? swatch.tint : '#12243d'} stroke={swatch ? swatch.edge : '#466684'} strokeWidth="1.35"
          strokeDasharray={swatch ? undefined : '2 3'}/>
        {swatch && <>
          <path d={`M${x + 3} ${y + 20}V${y + 3}H${x + 23}`} stroke="white" strokeOpacity=".65" fill="none"/>
          <text x={x + s / 2} y={y + s / 2 + 4.2} textAnchor="middle" fontSize="12" fill="#0b2337">{swatch.symbol}</text>
        </>}
      </g>;
    })}
  </svg>;
}

function restored(q: SpatialQuestion, progress?: SpatialMissionProgress): SpatialMissionProgress {
  const prior = progress?.id === q.id ? progress : undefined;
  const assisted = prior?.assisted === true;
  const wrong = typeof prior?.wrong === 'number' && Number.isFinite(prior.wrong)
    ? Math.min(2, Math.max(0, Math.floor(prior.wrong))) : 0;
  if (q.kind === 'bridge') return {
    id:q.id, house:readBridgeProgress(q, prior?.house) ?? q.initial, assisted,
    ...(wrong ? {wrong} : {}),
  };
  return {
    id:q.id,
    ...(q.kind==='turntable'?{rotor:readRotorPose(q,prior?.rotor)}:{}),
    ...(q.kind==='camera'?{plane:prior?.plane && q.planes.includes(prior.plane) ? prior.plane : q.plane}:{}),
    assisted,
    wrong,
  };
}

export function SpatialMission(props: Props) {
  const {revision}=useAnswerScaffold();
  const q=props.question;
  // A template ID can recur with a mirrored or recoloured load. Inspection
  // belongs to the current attempt/variant, not the template or the twin.
  const key=q.kind==='cargo' ? [q.id, revision, ...q.house.stacks.map(s=>s.join())].join('/') : q.id;
  return <SpatialRound key={key} {...props}/>;
}

function SpatialRound({
  question: q, robot, stars, reduced, voiceAllowed = true, foundationNumbers, progress, onProgress, onAssist, onCommit, onSolve,
}: Props) {
  const title = useId();
  const gate = useAnswerScaffold();
  const plan=useCogPlanning(q.kind==='bridge'?'construction':'spatial',gate.locked);
  const recordCamera=useFirstCogAnswer('egocentricViewErr');
  const recordMirror=useFirstCogAnswer('mirrorConfusion');
  const submittedHouse = useRef<BlockHouse | undefined>(undefined);
  const [current, setCurrent] = useState(() => restored(q, progress));
  const latest = useRef(current);
  const [past, setPast] = useState<readonly BlockHouse[]>([]);
  const undo = useRef<readonly BlockHouse[]>([]);
  const [feedback, setFeedback] = useState('');
  const [hintStep,setHintStep]=useState(0);
  const [hintedCell, setHintedCell] = useState<number>();
  const [activeCell, setActiveCell] = useState<number>();
  const [lastChoice, setLastChoice] = useState<number>();
  const [solved, setSolved] = useState(false);
  const [staticReveal, setStaticReveal] = useState(false);
  const accepted = useRef(false);
  const outcome = useRef<SolvedOutcome | undefined>(undefined);
  const settled = useRef(false);
  const handedOff = useRef(false);
  const mounted = useRef(true);
  const attemptedChoice = useRef<number | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onSolveRef = useRef(onSolve);
  onSolveRef.current = onSolve;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; clearTimeout(timer.current); };
  }, []);

  const finishReveal = useCallback(() => {
    if (!mounted.current || !outcome.current || handedOff.current) return;
    handedOff.current = true;
    clearTimeout(timer.current);
    const { first, energy, slips } = outcome.current;
    onSolveRef.current(first, energy, slips);
  }, []);
  const revealComplete = useCallback(() => {
    if (!mounted.current || !outcome.current || settled.current || handedOff.current) return;
    settled.current = true;
    clearTimeout(timer.current);
    // The active renderer has presented the destination picture/bridge.
    // Keep that state visible before replacing the whole exercise.
    timer.current = setTimeout(finishReveal, q.kind==='cargo' || q.kind==='turntable' ? 680 : resolvedHold);
  }, [finishReveal,q.kind]);
  const rescueReveal = useCallback(() => {
    if (!mounted.current || !outcome.current || settled.current || handedOff.current) return;
    settled.current = true;
    setStaticReveal(true);
  }, []);
  useEffect(() => {
    if (!staticReveal) return;
    // The static solved SVG has been mounted. This is still a reveal, not
    // a second outcome, and does not depend on a lost shared GL surface.
    timer.current = setTimeout(finishReveal, q.kind==='cargo' || q.kind==='turntable' ? 750 : rescueHold);
    return () => clearTimeout(timer.current);
  }, [finishReveal, staticReveal,q.kind]);

  const house = q.kind === 'bridge' ? current.house ?? q.initial : q.house;
  // The submit affordance reflects work done, never the hidden verdict.
  // Changing tools, inspecting, and undoing are not answer attempts.
  function hasConstruction(h: BlockHouse) {
    return q.kind === 'bridge' && submittedHouse.current !== h &&
      h.stacks.some((s,i) => s.length > q.initial.stacks[i].length);
  }
  const compareCell = solved ? undefined : hintedCell ?? (gate.guide === 2 ? activeCell ?? 0 : undefined);
  const look = q.kind === 'camera' ? current.plane ?? q.plane : undefined;
  const sceneView = q.kind==='cargo' && !solved ? 'front' : q.kind==='camera' && solved ? q.plane : 'iso';
  const cargo = useCargoInspection(q.kind==='cargo'?house:undefined, solved||!!gate.hinting, reduced);
  function editProgress(next: SpatialMissionProgress) {
    latest.current = next;
    setCurrent(next);
    onProgress?.(next);
  }
  function applyEdit(index:number, tool:BridgeAction) {
    plan();
    if (accepted.current || q.kind !== 'bridge') return;
    setActiveCell(index);
    const h = latest.current.house ?? q.initial;
    const result = editBridge(q, h, index, tool);
    if (result === h) {
      setFeedback(tool.type === 'remove' ? 'ここは とれないよ' : 'ここには おけないよ');
      sound.effect('hint');
      if(voiceAllowed) sound.say(q.hint);
      return;
    }
    const history = [...undo.current, h].slice(-16);
    undo.current = history;
    setPast(history);
    editProgress({ ...latest.current, house:result });
    setHintedCell(undefined);
    setHintStep(0);
    setFeedback('');
    sound.effect('small');
  }
  function undoEdit() {
    if (accepted.current || q.kind !== 'bridge') return;
    const h = undo.current.at(-1);
    if (!h) return;
    const history = undo.current.slice(0, -1);
    undo.current = history;
    setPast(history);
    editProgress({ ...latest.current, house:h });
    setHintedCell(undefined);
    setHintStep(0);
    setFeedback('');
    sound.effect('small');
  }
  function setLook(plane: SpatialPlane) {
    if (accepted.current || q.kind !== 'camera' || !q.planes.includes(plane) || latest.current.plane === plane) return;
    plan();
    editProgress({ ...latest.current, plane });
    sound.effect('small');
  }
  function hint() {
    if (accepted.current) return;
    gate.support();
    if (!latest.current.assisted) {
      editProgress({ ...latest.current, assisted:true });
      onAssist?.();
    }
    if (q.kind === 'bridge') {
      const next=bridgeHint(q,house);
      setHintedCell(next?.cell);
      setHintStep(step=>step+1);
      const cue=next?.edit.type==='place'?'＋ ひかる ばしょに つみきを おこう！':'− ひかる ばしょの つみきを とろう！';
      setFeedback(next?hintStep>0?cue:q.hint:'✨ できた！ を おそう');
      sound.effect('hint');
      if(voiceAllowed) sound.say(q.hint);
      return;
    } else if (q.kind === 'camera' && latest.current.plane !== q.plane) {
      editProgress({ ...latest.current, plane:q.plane });
    }
    setFeedback(q.hint);
    sound.effect('hint');
    if (voiceAllowed) sound.say(q.hint);
  }
  function complete() {
    if (accepted.current) return;
    accepted.current = true;
    gate.finish();
    // Local first is evidence for *this* variant. The parent distinguishes
    // an independent result from transfer after support on an earlier one.
    const slips = latest.current.wrong ?? 0;
    const first = !latest.current.assisted && slips === 0;
    const energy = gate.assisted || latest.current.assisted ? 1 : first ? 4 : 2;
    outcome.current = {first, energy, slips};
    setSolved(true);
    setFeedback(q.kind==='cargo' ? q.choices[q.answer]+' こ！ '+q.win : q.win);
    // Set the latch before calling out: touch double taps cannot score twice.
    onCommit?.(first, energy, slips);
    sound.effect(q.kind === 'bridge' ? 'rail' : 'connect');
    if(voiceAllowed && q.kind==='cargo' && foundationNumbers) {
      sound.say(quantityLines.name(q.choices[q.answer]));
      sound.say(q.win,true);
    } else if(voiceAllowed && (q.kind==='turntable'||q.kind==='cargo')) sound.say(q.win);
    // A lost context/suspended page must not strand its saved answer.
    // Reduced motion also waits for its actual settled still frame.
    if (!settled.current) timer.current = setTimeout(rescueReveal, revealWatchdog);
  }
  function check() {
    if (accepted.current || q.kind !== 'bridge' || !gate.canAnswer()) return;
    const h = latest.current.house ?? q.initial;
    if (!hasConstruction(h)) return;
    submittedHouse.current = h;
    if (bridgeMatches(q, h)) { complete(); return; }
    gate.wrong();
    editProgress({ ...latest.current, wrong:Math.min(2, (latest.current.wrong ?? 0) + 1) });
    setHintedCell(bridgeHint(q,h)?.cell);
    setFeedback(q.hint);
    sound.effect('hint');
    if(voiceAllowed) sound.say(q.hint);
  }
  function pick(index: number) {
    if (accepted.current || q.kind === 'bridge' || q.kind==='turntable' || !gate.canAnswer() || (!gate.active && attemptedChoice.current === index)) return;
    if (index < 0 || index >= q.choices.length) return;
    plan();
    if(q.kind==='camera'&&q.plane!=='front'&&!latest.current.wrong&&!latest.current.assisted&&!gate.assisted)
      recordCamera(sameProjection(q.choices[index],projectHouse(q.house,'front'))&&!cameraMatches(q,index));
    setLastChoice(index);
    if (q.kind==='camera' ? cameraMatches(q,index) : q.answer===index) {
      complete();
      return;
    }
    gate.wrong();
    attemptedChoice.current = index;
    editProgress({ ...latest.current, wrong:Math.min(2, (latest.current.wrong ?? 0) + 1) });
    setFeedback('もう いちど みてみよう');
    sound.effect('hint');
  }

  const bridge=useBridgePlacement(q.kind==='bridge' ? q : undefined,house,
    solved||!!gate.hinting,compareCell,setActiveCell,applyEdit);

  if(q.kind==='turntable') return <TurntableWorkshop question={q} robot={robot} stars={stars}
    reduced={reduced} solved={solved} staticReveal={staticReveal} voiceAllowed={voiceAllowed}
    describe={houseDescription} hint={hint} feedback={feedback} swapGuide={feedback===brainLines.mirrored} pose={current.rotor} onSettled={revealComplete}
    onEdit={rotor=>{
      if(accepted.current) return;
      plan();
      editProgress({...latest.current,rotor});
      if(feedback!==brainLines.mirrored||rotorHouse(q,rotor.bay)===q.house)setFeedback('');
    }}
    onFit={rotor=>{
      if(accepted.current||!gate.canAnswer()) return;
      plan();
      if(q.level>=3&&!latest.current.wrong&&!latest.current.assisted&&!gate.assisted)
        recordMirror(rotorHouse(q,rotor.bay)!==q.house);
      if(rotorFits(q,rotor)) {complete();return;}
      const mirrored=rotorHouse(q,rotor.bay)!==q.house;
      if(mirrored&&q.smallStepV133)gate.slip();
      else gate.wrong();
      editProgress({...latest.current,rotor,wrong:Math.min(2,(latest.current.wrong??0)+1)});
      setFeedback(mirrored?brainLines.mirrored:q.hint);
      sound.effect('hint');
      if(mirrored&&voiceAllowed)sound.say(brainLines.mirrored);
    }}/>;

  let controls: ReactNode;
  if (q.kind === 'bridge') {
    controls = <>
      {bridge.tools}
      <div className="spatial-actions">
        <button type="button" className="spatial-tool" aria-label="ひとつ もどす"
          data-bridge-tool="undo" disabled={solved || !!gate.hinting || bridge.dragging || !past.length} onClick={undoEdit}><PlayCue name="undo"/><span>もどす</span></button>
        <button type="button" className="spatial-check" aria-label="できた"
          data-bridge-tool="check" data-bridge-filled={q.target.stacks.every((stack,i)=>house.stacks[i].length>=stack.length)||undefined} disabled={solved || gate.locked || bridge.dragging || !hasConstruction(house)}
          onPointerUp={e=>{
            // A quick tap after dragging can lose its compatibility click.
            // check() latches the submitted house if a click follows as well.
            if(e.pointerType!=='touch' || !e.isPrimary || e.currentTarget.disabled) return;
            const r=e.currentTarget.getBoundingClientRect();
            if(e.clientX>=r.left && e.clientX<r.right && e.clientY>=r.top && e.clientY<r.bottom) check();
          }} onClick={check}><PlayCue name="check"/> できた！</button>
      </div>
    </>;
  } else if (q.kind==='camera') {
    controls = <>
      {q.planes.length > 1 && <div className="spatial-plane-tools" role="group" aria-label="みる ほう">
        {q.planes.map(plane => <button key={plane} type="button" className="spatial-tool" aria-label={directions[plane].name}
          aria-pressed={look === plane} disabled={solved} data-spatial-plane={plane} onClick={() => setLook(plane)}>
          <i aria-hidden="true">{directions[plane].icon}</i>{directions[plane].name}
        </button>)}
      </div>}
      <span className="spatial-camera-question" data-spatial-asked={q.plane}>
        <i aria-hidden="true">▣</i> {directions[q.plane].name} からの しゃしん
      </span>
      <div className="spatial-photos" role="group" aria-label="しゃしんを えらぶ">
        {gate.order(q.choices.map((picture,i) => ({picture,i}))).map(({picture,i},position) => <button key={i} type="button"
          className="spatial-option" data-spatial-choice={i}
          aria-label={`${position+1} ばん、${projectionDescription(picture)}`}
          data-choice-state={lastChoice===i && (solved || !gate.active) ? solved ? 'correct' : 'retry' : undefined}
          disabled={solved || gate.locked} onClick={() => pick(i)}>
          <Photo picture={picture}/><small aria-hidden="true">{position+1}</small>
        </button>)}
      </div>
    </>;
  } else {
    controls=<>
      {cargo.rotate}
      <div className="spatial-photos spatial-cargo-options" role="group" aria-label="はこの かず">
        {gate.order(q.choices.map((count,i)=>({count,i}))).map(({count,i})=><CargoButton key={i} data-spatial-choice={i} data-cargo-count={count}
          aria-label={count+' こ'} data-choice-state={lastChoice===i && (solved || !gate.active) ? solved ? 'correct' : 'retry' : undefined}
          disabled={solved || gate.locked || cargo.held} onTap={()=>pick(i)}><b>{count}</b><span>こ</span></CargoButton>)}
      </div>
    </>;
  }

  const sceneLabel = themes[q.kind].scene+'。'+(q.kind==='cargo' && !solved
    ? 'ゆびで まわして はこを おそう' : houseDescription(house));
  const part2 = q.kind==='cargo' && !solved ? {cargoPose:cargo.pose} : {};

  const scene = (
    staticReveal
      ? <div className="spatial-presentation" role="img" aria-label={sceneLabel} data-spatial-presentation=""
          data-spatial-renderer="fallback" data-spatial-view={sceneView} data-spatial-watchdog="">
        <SpatialSvg kind={q.kind} house={house} reduced={true} solved={true}
          view={sceneView} observerPlane={q.kind==='camera' ? q.plane : undefined} {...part2} className="spatial-presentation-fallback"/>
      </div>
      : <SpatialPresentation kind={q.kind} house={house} robot={robot} stars={stars} reduced={reduced} solved={solved}
          focusCell={solved ? undefined : (q.kind === 'bridge' ? compareCell ?? (hintStep ? undefined : activeCell) : activeCell)}
          inspectPlane={look} observerPlane={q.kind==='camera' ? q.plane : undefined} view={sceneView} {...part2}
          onRevealComplete={revealComplete} label={sceneLabel}/>
  );
  const shelf = (
    <div className="spatial-controls">
      {controls}
      <p className="spatial-feedback" role="status" aria-atomic="true">
        {feedback}
      </p>
    </div>
  );
  return <section className={q.kind==='cargo' ? 'spatial-mission' : 'spatial-mission spatial-paired'} data-screen={q.kind} data-spatial-kind={q.kind} data-spatial-level={q.level}
    data-spatial-phase={solved ? 'reveal' : 'play'} aria-labelledby={title}>
    <div className="spatial-workbench">
      <div className="spatial-heading">
        <h1 id={title}><i aria-hidden="true">{themes[q.kind].icon}</i> {q.prompt}</h1>
        <div className="spatial-help">
          <LessonListen className="spatial-icon" data-spatial-listen="" voiceAllowed={voiceAllowed}
            disabled={solved} caption={q.prompt} onReplay={() => sound.say(q.kind==='bridge'?bridgeIntroVoice:q.voice)}/>
          <button type="button" className="spatial-icon" aria-label={q.kind==='cargo'?'ひんと':'ヒント'} data-spatial-hint=""
            disabled={solved || (q.kind==='cargo' && !!gate.hinting)} onClick={hint}><PlayCue name="hint"/><span>ヒント</span></button>
        </div>
      </div>
      {q.kind==='bridge' ? <SampleAndWorkspace className="spatial-visuals"
        sample={<figure className="spatial-reference" data-bridge-reference="">
          <SpatialSvg sample kind="bridge" house={q.target} focusCell={compareCell} reduced label={'みほん。' + houseDescription(q.target)}/>
        </figure>}
        workspace={<figure className="spatial-working" data-bridge-rows={house.rows}>
          {scene}
          {!solved && bridge.targets}
        </figure>}/>
      : q.kind==='camera' ? <SampleAndWorkspace choosing className="spatial-visuals"
        sample={<figure className="spatial-reference">{scene}</figure>}
        workspace={shelf}/>
      : <div className="spatial-visuals">
        <figure className="spatial-working">
          <figcaption>{solved ? 'だん ごとに みよう！' : themes.cargo.figure}</figcaption>
          {scene}
          {!solved && cargo.overlay}
        </figure>
      </div>}
    </div>
    {q.kind!=='camera' && shelf}
  </section>;
}
