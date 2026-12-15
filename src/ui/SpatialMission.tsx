import {
  useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode,
} from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import { sound } from '../audio/sound';
import type { Robot } from '../game/parts';
import {
  bridgeMatches, cameraMatches, editBridge, readBridgeProgress,
  type CargoSpatialQuestion, type BlockColor, type BlockHouse, type BridgeEdit, type Projection,
  type SpatialPlane, type SpatialQuestion,
} from '../learning/spatial';
import { turntableCorrect } from '../learning/spatialTurntable';
import { SpatialPresentation, SpatialSvg } from '../three/SpatialStage3D';
import '../spatial.css';

export type SpatialMissionProgress = {
  id: string;
  house?: BlockHouse;
  plane?: SpatialPlane;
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

const labels = {
  red:    { name:'あか',  symbol:'●', tint:'#ff766e', edge:'#9c3036' },
  blue:   { name:'あお',  symbol:'◆', tint:'#65c7ff', edge:'#295c92' },
  yellow: { name:'きいろ', symbol:'▲', tint:'#ffdc6f', edge:'#946224' },
  green:  { name:'みどり', symbol:'■', tint:'#78edb2', edge:'#318060' },
} as const;
const themes = {
  bridge:{icon:'🔧',figure:'つくる ところ',scene:'はしの つみき'},
  camera:{icon:'📷',figure:'えきの たてもの',scene:'えきの たてもの'},
  turntable:{icon:'🔄',figure:'てんしゃだい',scene:'てんしゃだい'},
  cargo:{icon:'🧱',figure:'まえから みた はこ',scene:'かしゃの はこ'},
} as const;
const turns = {
  1:{degrees:90, name:'よんぶんの いち'},
  2:{degrees:180, name:'はんぶん'},
  3:{degrees:270, name:'よんぶんの さん'},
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
  const [tool, setTool] = useState<BridgeEdit>(() => ({
    type:'place', color:q.kind === 'bridge' ? q.palette[0] : 'red',
  }));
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
  const part2 = q.kind==='turntable' ? {quarters:q.quarters} : q.kind==='cargo' ? {cargoVisible:q.visible} : {};

  function editProgress(next: SpatialMissionProgress) {
    latest.current = next;
    setCurrent(next);
    onProgress?.(next);
  }
  function applyEdit(index: number) {
    if (accepted.current || q.kind !== 'bridge') return;
    setActiveCell(index);
    const h = latest.current.house ?? q.initial;
    // At the height limit another tap lifts the top loose block.
    const full = h.stacks[index].length === q.maxHeight && h.stacks[index].length > q.initial.stacks[index].length;
    const result = editBridge(q, h, index, full ? {type:'remove'} : tool);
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
    if (accepted.current || q.kind === 'bridge' || !gate.canAnswer() || (!gate.active && attemptedChoice.current === index)) return;
    if (index < 0 || index >= q.choices.length) return;
    setLastChoice(index);
    if (q.kind==='camera' ? cameraMatches(q,index) : q.kind==='turntable' ? turntableCorrect(q,index) : q.answer===index) {
      complete();
      return;
    }
    gate.wrong();
    attemptedChoice.current = index;
    editProgress({ ...latest.current, wrong:Math.min(2, (latest.current.wrong ?? 0) + 1) });
    setFeedback('もう いちど みてみよう');
    sound.effect('hint');
  }

  let controls: ReactNode;
  if (q.kind === 'bridge') {
    const cells = Array.from({ length:house.stacks.length }, (_, i) =>
      (house.rows - 1 - Math.floor(i / house.cols)) * house.cols + i % house.cols);
    controls = <>
      <div className="spatial-tools" role="group" aria-label="つみきを えらぶ">
        {q.palette.map(color => {
          const p = labels[color];
          return <button key={color} type="button" className="spatial-tool" aria-label={p.name + 'を おく'}
            aria-pressed={tool.type === 'place' && tool.color === color} disabled={solved}
            data-block-color={color} style={{ '--block':p.tint } as CSSProperties} onClick={() => setTool({ type:'place', color })}>
            <i aria-hidden="true">{p.symbol}</i><span>{q.palette.length === 1 ? 'おく' : p.name}</span>
          </button>;
        })}
        <button type="button" className="spatial-tool" aria-label="つみきを とる"
          aria-pressed={tool.type === 'remove'} disabled={solved} data-bridge-tool="remove" onClick={() => setTool({ type:'remove' })}>
          <span aria-hidden="true">－</span><span>とる</span>
        </button>
      </div>
      <div className="spatial-grid" role="group" aria-label="おく ばしょ"
        style={{ '--cols':house.cols } as CSSProperties}>
        {cells.map(i => {
          const column = house.stacks[i], height = column.length;
          const color = height > 0 ? column[height - 1] : undefined;
          const fixed = height > 0 && height === q.initial.stacks[i].length;
          const row = Math.floor(i / house.cols), col = i % house.cols;
          const action = tool.type === 'remove' || (!fixed && height === q.maxHeight) ? 'とる' : 'おく';
          const position = `${house.rows === 1 ? '' : row === 0 ? 'まえ ' : 'おく '}${col+1} ばん`;
          return <button type="button" key={i} className="spatial-cell" data-spatial-cell={i} data-height={height}
            data-top-color={color} data-fixed={fixed || undefined} data-spatial-highlight={compareCell === i || undefined}
            aria-label={`${position}、${height}だん${color ? '、' + labels[color].name : ''}${fixed ? '、もとの つみき' : ''}、${action}`}
            disabled={solved} onFocus={() => setActiveCell(i)} onClick={() => applyEdit(i)}>
            <span aria-hidden="true" className="spatial-cell-stack">
              {column.length ? column.map((c, n) =>
                <i key={n} style={{ '--block':labels[c].tint } as CSSProperties}>{labels[c].symbol}</i>) : <b>＋</b>}
            </span>
            <small aria-hidden="true">{col+1}{house.rows>1 && (row===0 ? ' まえ' : ' おく')}</small>
          </button>;
        })}
      </div>
      <div className="spatial-actions">
        <button type="button" className="spatial-tool" aria-label="ひとつ もどす"
          data-bridge-tool="undo" disabled={solved || !past.length} onClick={undoEdit}>↶ もどす</button>
        <button type="button" className="spatial-check" aria-label="できた"
          data-bridge-tool="check" disabled={solved || gate.locked || !hasConstruction(house)} onClick={check}>✓ できた！</button>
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
  } else if(q.kind==='turntable') {
    const turn=turns[q.quarters];
    controls=<>
      <div className="spatial-camera-question spatial-turn-legend" data-turn-degrees={turn.degrees}
        aria-label={`みぎまわりに ${turn.name}。 ${turn.degrees} ど`}>
        <svg viewBox="0 0 40 40" width="31" height="31" aria-hidden="true" focusable="false">
          <circle cx="20" cy="20" r="13" fill="none" stroke="#608aa8" strokeDasharray="2 3"/>
          <path d={q.quarters===1?'M20 7 A13 13 0 0 1 33 20':q.quarters===2?'M20 7 A13 13 0 0 1 20 33':'M20 7 A13 13 0 1 1 7 20'}
            fill="none" stroke="#ffde81" strokeWidth="3" strokeLinecap="round"/>
          <circle cx="20" cy="7" r="2.6" fill="#fff"/>
          <path d={q.quarters===1?'M29 18 L33 24 L37 18':q.quarters===2?'M22 29 L16 33 L22 37':'M3 22 L7 16 L11 22'}
            fill="#ffde81"/>
        </svg>
        <b>{turn.degrees}°</b><span>みぎまわり</span>
      </div>
      <div className="spatial-photos spatial-turn-options" role="group" aria-label="まわした あとの かたち">
        {gate.order(q.choices.map((candidate,i)=>({candidate,i}))).map(({candidate,i},position)=><button type="button" key={i} className="spatial-option" data-spatial-choice={i}
          aria-label={`${position+1} ばん、${houseDescription(candidate)}`}
          data-choice-state={lastChoice===i && (solved || !gate.active) ? solved ? 'correct' : 'retry' : undefined}
          disabled={solved || gate.locked} onClick={()=>pick(i)}>
          <SpatialSvg kind="turntable" house={candidate} reduced={true}/>
          <small aria-hidden="true">{position+1}</small>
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
            disabled={!voiceAllowed || solved} onClick={() => sound.say(q.voice)}>🔊</button>
          <button type="button" className="spatial-icon" aria-label={q.kind==='cargo'||q.kind==='turntable'?'ひんと':'ヒント'} data-spatial-hint=""
            disabled={solved} onClick={hint}>💡</button>
        </div>
      </div>
      <div className="spatial-visuals">
        <figure className="spatial-working">
          <figcaption>{q.kind==='camera' && solved?'しゃしん':q.kind==='cargo' && solved?'だん ごとに みよう！':themes[q.kind].figure}</figcaption>
          {staticReveal
            ? <div className="spatial-presentation" role="img" aria-label={sceneLabel} data-spatial-presentation=""
                data-spatial-renderer="fallback" data-spatial-view={sceneView} data-spatial-watchdog="">
              <SpatialSvg kind={q.kind} house={house} reduced={true} solved={true}
                view={sceneView} {...part2} className="spatial-presentation-fallback"/>
            </div>
            : <SpatialPresentation kind={q.kind} house={house} robot={robot} stars={stars} reduced={reduced} solved={solved}
                focusCell={solved ? undefined : (q.kind === 'bridge' ? compareCell ?? activeCell : activeCell)} inspectPlane={look} view={sceneView} {...part2}
                onRevealComplete={revealComplete} label={sceneLabel}/>}
        </figure>
        {q.kind === 'bridge' && <figure className="spatial-reference" data-bridge-reference="">
          <figcaption>みほん</figcaption>
          <SpatialSvg kind="camera" house={q.target} focusCell={compareCell} reduced={true} label={'みほん。' + houseDescription(q.target)}/>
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
