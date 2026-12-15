import {
  useCallback, useEffect, useId, useRef, useState, type ReactNode,
} from 'react';
import { blockLabels as labels, useBridgePlacement } from './BridgePlacement';
import { useAnswerScaffold } from './AnswerScaffold';
import { sound } from '../audio/sound';
import type { Robot } from '../game/parts';
import {
  bridgeIntroVoice, bridgeMatches, cameraMatches, editBridge, readBridgeProgress,
  type CargoSpatialQuestion, type BlockHouse, type BridgeAction, type Projection,
  type SpatialPlane, type SpatialQuestion,
} from '../learning/spatial';
import { readRotorPose, rotorFits, type RotorPose } from '../learning/spatialTurntable';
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
  progress?: SpatialMissionProgress;
  onProgress?: (value: SpatialMissionProgress) => void;
  onAssist?: () => void;
  /** Persist and latch the result immediately, without unmounting the scene. */
  onCommit?: Outcome;
  /** Hand off after showing the matching image or train crossing. */
  onSolve: Outcome;
};

const themes = {
  bridge:{icon:'🔧',figure:'☝ はこんで みよう',scene:'はしの つみき'},
  camera:{icon:'📷',figure:'えきの たてもの',scene:'えきの たてもの'},
  turntable:{icon:'🔄',figure:'てんしゃだい',scene:'てんしゃだい'},
  cargo:{icon:'🧱',figure:'まえから みた はこ',scene:'かしゃの はこ'},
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

/** Draw exactly the clues used by the uniqueness proof. The footprint
 * marks occupied cargo slots, not layer counts. The optional side shot gives
 * only the tallest silhouette per row, never the solved stack heights. */
function CargoClues({question:q}:{question:CargoSpatialQuestion}) {
  const {cols,rows,occupied}=q.footprint;
  const cell=18;
  const occupiedText=occupied.map((has,index)=>has?index+1:0).filter(Boolean).join('、');
  return <div className="spatial-cargo-clues" aria-label="はこの てがかり" role="group">
    <figure data-cargo-footprint="">
      <figcaption>うえから</figcaption>
      <svg viewBox={`0 0 ${cell*cols+4} ${cell*rows+8}`} role="img"
        aria-label={`てまえから じゅんに、はこの ある ばしょは ${occupiedText} ばん`}>
        {occupied.map((filled,i)=><rect key={i} rx="3" x={(i%cols)*cell+3}
          y={(rows-1-Math.floor(i/cols))*cell+2} width={cell-3} height={cell-3}
          fill={filled?'#8ae3db':'#173453'} stroke={filled?'#d5fff8':'#6284a1'}
          strokeDasharray={filled?undefined:'2 2'}/>)}
        <path d={`M3 ${cell*rows+3}h${cell*cols-3}`} stroke="#ffc369" strokeWidth="2"/>
      </svg>
    </figure>
    {q.sideHeights && <figure data-cargo-side="">
      <figcaption>よこから</figcaption>
      <svg viewBox={`0 0 ${cell*q.sideHeights.length+4} ${cell*3+7}`} role="img"
        aria-label={`てまえから おくへ、よこから みえる たかさは ${q.sideHeights.map(h=>h+' だん').join('、')}`}>
        {q.sideHeights.flatMap((height,i)=>Array.from({length:height},(_,h)=>
          <rect key={i+':'+h} rx="3" x={cell*i+3} y={cell*(2-h)+3} width={cell-3}
            height={cell-3} fill="#ffd27b" stroke="#fff0b3"/>))}
        <path d={`M3 ${cell*3+3}h${cell*q.sideHeights.length-3}`} stroke="#739ebd" strokeWidth="2"/>
        <path d={`M3 ${cell*3+3}h${cell-3}`} stroke="#ffc369" strokeWidth="3"/>
      </svg>
    </figure>}
  </div>;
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
  return <SpatialRound key={props.question.id} {...props}/>;
}

function SpatialRound({
  question: q, robot, stars, reduced, voiceAllowed = true, progress, onProgress, onAssist, onCommit, onSolve,
}: Props) {
  const title = useId();
  const gate = useAnswerScaffold();
  const submittedHouse = useRef<BlockHouse | undefined>(undefined);
  const [current, setCurrent] = useState(() => restored(q, progress));
  const latest = useRef(current);
  const [past, setPast] = useState<readonly BlockHouse[]>([]);
  const undo = useRef<readonly BlockHouse[]>([]);
  const [feedback, setFeedback] = useState('');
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
  // Before solving cargo, the accessible description is the very same
  // visible grid as the fixed front view. It never enumerates hidden boxes.
  const sceneLabel = themes[q.kind].scene+'。'+(q.kind==='cargo' && !solved
    ? 'まえから みえる たかさ。'+q.frontHeights.map(h=>h+' だん').join('、')
    : houseDescription(house));
  const part2 = q.kind==='cargo' ? {cargoVisible:q.visible} : {};

  function editProgress(next: SpatialMissionProgress) {
    latest.current = next;
    setCurrent(next);
    onProgress?.(next);
  }
  function applyEdit(index:number, tool:BridgeAction) {
    if (accepted.current || q.kind !== 'bridge') return;
    setActiveCell(index);
    const h = latest.current.house ?? q.initial;
    const result = editBridge(q, h, index, tool);
    if (result === h) {
      setFeedback(tool.type === 'remove' ? 'ここは とれないよ' : 'ここには おけないよ');
      return;
    }
    const history = [...undo.current, h].slice(-16);
    undo.current = history;
    setPast(history);
    editProgress({ ...latest.current, house:result });
    setHintedCell(undefined);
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
    setFeedback('');
    sound.effect('small');
  }
  function setLook(plane: SpatialPlane) {
    if (accepted.current || q.kind !== 'camera' || !q.planes.includes(plane) || latest.current.plane === plane) return;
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
      // Sweep the artwork in a fixed order, including already-correct
      // and empty stacks. Neither the chosen cell nor the tool is an oracle.
      setHintedCell(i => i === undefined ? activeCell ?? 0 : (i + 1) % house.stacks.length);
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
    if(voiceAllowed && (q.kind==='turntable'||q.kind==='cargo')) sound.say(q.win);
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
    setFeedback(q.hint);
    sound.effect('hint');
  }
  function pick(index: number) {
    if (accepted.current || q.kind === 'bridge' || q.kind==='turntable' || !gate.canAnswer() || (!gate.active && attemptedChoice.current === index)) return;
    if (index < 0 || index >= q.choices.length) return;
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
    describe={houseDescription} hint={hint} feedback={feedback} pose={current.rotor} onSettled={revealComplete}
    onEdit={rotor=>{
      if(accepted.current) return;
      editProgress({...latest.current,rotor});
      setFeedback('');
    }}
    onFit={rotor=>{
      if(accepted.current||!gate.canAnswer()) return;
      if(rotorFits(q,rotor)) {complete();return;}
      gate.wrong();
      editProgress({...latest.current,rotor,wrong:Math.min(2,(latest.current.wrong??0)+1)});
      setFeedback(q.hint);
      sound.effect('hint');
    }}/>;

  let controls: ReactNode;
  if (q.kind === 'bridge') {
    controls = <>
      {bridge.tools}
      <div className="spatial-actions">
        <button type="button" className="spatial-tool" aria-label="ひとつ もどす"
          data-bridge-tool="undo" disabled={solved || !!gate.hinting || bridge.dragging || !past.length} onClick={undoEdit}>↶ もどす</button>
        <button type="button" className="spatial-check" aria-label="できた"
          data-bridge-tool="check" disabled={solved || gate.locked || bridge.dragging || !hasConstruction(house)}
          onPointerUp={e=>{
            // A quick tap after dragging can lose its compatibility click.
            // check() latches the submitted house if a click follows as well.
            if(e.pointerType!=='touch' || !e.isPrimary || e.currentTarget.disabled) return;
            const r=e.currentTarget.getBoundingClientRect();
            if(e.clientX>=r.left && e.clientX<r.right && e.clientY>=r.top && e.clientY<r.bottom) check();
          }} onClick={check}>✓ できた！</button>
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
      <CargoClues question={q}/>
      <div className="spatial-photos spatial-cargo-options" role="group" aria-label="はこの かず">
        {gate.order(q.choices.map((count,i)=>({count,i}))).map(({count,i})=><button type="button" key={i} data-spatial-choice={i} data-cargo-count={count}
          aria-label={count+' こ'} data-choice-state={lastChoice===i && (solved || !gate.active) ? solved ? 'correct' : 'retry' : undefined}
          disabled={solved || gate.locked} onClick={()=>pick(i)}><b>{count}</b><span>こ</span></button>)}
      </div>
    </>;
  }

  return <section className="spatial-mission" data-screen={q.kind} data-spatial-kind={q.kind} data-spatial-level={q.level}
    data-spatial-phase={solved ? 'reveal' : 'play'} aria-labelledby={title}>
    <div className="spatial-workbench">
      <div className="spatial-heading">
        <h1 id={title}><i aria-hidden="true">{themes[q.kind].icon}</i> {q.prompt}</h1>
        <div className="spatial-help">
          <button type="button" className="spatial-icon" aria-label="きく" data-spatial-listen=""
            disabled={!voiceAllowed || solved} onClick={() => sound.say(q.kind==='bridge'?bridgeIntroVoice:q.voice)}>🔊</button>
          <button type="button" className="spatial-icon" aria-label={q.kind==='cargo'?'ひんと':'ヒント'} data-spatial-hint=""
            disabled={solved} onClick={hint}>💡</button>
        </div>
      </div>
      <div className="spatial-visuals" data-bridge-rows={q.kind==='bridge' ? house.rows : undefined}>
        <figure className="spatial-working">
          <figcaption>{q.kind==='bridge' && solved?'ぴったり！':q.kind==='camera' && solved?'しゃしん':q.kind==='cargo' && solved?'だん ごとに みよう！':themes[q.kind].figure}</figcaption>
          {staticReveal
            ? <div className="spatial-presentation" role="img" aria-label={sceneLabel} data-spatial-presentation=""
                data-spatial-renderer="fallback" data-spatial-view={sceneView} data-spatial-watchdog="">
              <SpatialSvg kind={q.kind} house={house} reduced={true} solved={true}
                view={sceneView} {...part2} className="spatial-presentation-fallback"/>
            </div>
            : <SpatialPresentation kind={q.kind} house={house} robot={robot} stars={stars} reduced={reduced} solved={solved}
                focusCell={solved ? undefined : (q.kind === 'bridge' ? compareCell ?? activeCell : activeCell)} inspectPlane={look} view={sceneView} {...part2}
                onRevealComplete={revealComplete} label={sceneLabel}/>}
          {!solved && bridge.targets}
        </figure>
        {q.kind === 'bridge' && <figure className="spatial-reference" data-bridge-reference="">
          <figcaption>みほん</figcaption>
          <SpatialSvg kind="bridge" house={q.target} focusCell={compareCell} reduced={true} label={'みほん。' + houseDescription(q.target)}/>
        </figure>}
      </div>
    </div>
    <div className="spatial-controls">
      {controls}
      <p className="spatial-feedback" role="status" aria-atomic="true">
        {feedback}
      </p>
    </div>
  </section>;
}
