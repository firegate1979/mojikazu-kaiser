// 🔷 ひらめき questions inside the battle: big shapes, coloured cars with marks, motion,
// the recorded voice and (v6.6) a pictogram badge per task. Same contract as Mission:
// onSolve(first, energy) drives the 3D combo and barrier, onMiss() the auto shield.
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import { answerEnergy } from '../learning/fullCharge';
import { sound } from '../audio/sound';
import { brainLines } from '../audio/lines';
import type { BrainQuestion } from '../learning/brain';
import { parsePart, partTransform, shapeDefs, type ShapeQuestion } from '../learning/shapes';
import { parseCar, type PatternQuestion } from '../learning/patterns';
import { HapticButton } from './HapticButton';
import { MemoryMission } from './MemoryMission';
import { MazeMission } from './MazeMission';
import type { MazeProgress } from '../learning/maze';
import { DotsMission } from './DotsMission';
import { TangramMission } from './TangramMission';
import { QBadge } from './QBadge';
import { ScanChoices, ScanStage } from './ScanViews';

type Props = {
  question: BrainQuestion;
  /** `slips` (⭐ wrong dots, 🧩 💡 hints) feed the per-figure progress. */
  onSolve: (first: boolean, energy: 1 | 2 | 4, slips?: number) => void;
  onMiss: () => void;
  reduced: boolean;
  mazeProgress?: MazeProgress;
  onMazeProgress?: (progress:MazeProgress) => void;
};
// Option tints: the shape is the cue, colour only tells the buttons apart.
const tints = ['#ffd54a', '#4dc3ff', '#ff9d2e', '#b69cff', '#59e0a0', '#ff7fa8'];

/**
 * One part in a 100×100 box. `centre` slides a half to the middle; `frame` keeps a half where
 * it belongs and draws the missing half as a dashed outline (かがみ answers).
 */
export function ShapeArt({ part, fill, ghost, shadow, centre, frame, className, style }: {
  part: string; fill?: string; ghost?: boolean; shadow?: boolean; centre?: boolean; frame?: boolean; className?: string; style?: CSSProperties;
}) {
  const clip = useId().replace(/:/g, '');
  const p = parsePart(part);
  const transform = partTransform(p, centre);
  return <svg viewBox="0 0 100 100" aria-hidden="true" className={className} style={style}>
    {p.half && <defs><clipPath id={clip}><rect x={p.half === 'L' ? 0 : 50} y="0" width="50" height="100"/></clipPath></defs>}
    {frame && p.half && <rect className="half-frame" x={p.half === 'L' ? 52 : 4} y="5" width="44" height="90" rx="8"/>}
    <g transform={transform}>
      <path d={shapeDefs[p.shape].d} clipPath={p.half ? `url(#${clip})` : undefined} fillRule="evenodd"
        className={shadow ? 'shape-shadow' : ghost ? 'shape-ghost' : 'shape-solid'} fill={shadow || ghost ? undefined : fill}/>
    </g>
  </svg>;
}

export function CarArt({ car, slot, className, style }: { car?: string; slot?: boolean; className?: string; style?: CSSProperties }) {
  if (slot || !car) return <span className={'brain-car slot ' + (className ?? '')} style={style} aria-hidden="true"><b>？</b></span>;
  const c = parseCar(car);
  return <span className={`brain-car c-${c.color} size-${c.size} ${className ?? ''}`} style={style} aria-hidden="true">
    {c.turn !== undefined
      ? <svg viewBox="0 0 100 100" style={{ transform: `rotate(${c.turn}deg)` }}><path d="M50 8 L86 50 H63 V92 H37 V50 H14 Z"/></svg>
      : <b>{c.mark}</b>}
  </span>;
}

/** Keep the socket still. A rotating/folding copy of the correct piece is
 * a solution animation, not a question, particularly in reduced motion. */
function ShapeStage({ q, hint, picked, solved }: {
  q: ShapeQuestion; hint: number; picked: string | undefined; solved: boolean;
}) {
  const tint = picked ? tints[q.options.indexOf(picked) % tints.length] : tints[0];
  const corners = q.task === 'silhouette' ? shapeDefs[parsePart(q.target).shape].corners : [];
  const socket = <div className="brain-socket" data-filled={solved || undefined} data-task={q.task}>
    {q.task === 'compose'
      ? solved
        ? <>{q.pieces!.map((piece, i) => <ShapeArt key={piece} part={piece} fill={tints[i + 2]} className="snap"/>)}</>
        : hint > 0
          ? <>{q.pieces!.map((piece, i) => <ShapeArt key={piece + hint} part={piece} fill={tints[i + 2]} className={'join join-' + i}/>)}</>
          : <b className="socket-mark">❓</b>
      : <>
        {q.task === 'mirror'
          ? <><ShapeArt part={q.target} fill={tints[4]}/><span className="half-slot"/>
            <span className="mirror-axis" aria-hidden="true"/></>
          : <ShapeArt part={q.target} shadow/>}
        {q.task === 'rotate' && !solved && <b className="turn-mark" aria-hidden="true">↻</b>}
        {hint > 0 && q.task === 'silhouette' && <svg viewBox="0 0 100 100" className="corner-dots" aria-hidden="true" key={hint}>
          {corners.length ? corners.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="6" style={{ animationDelay: i * 0.28 + 's' }}/>)
            : <path d={shapeDefs[parsePart(q.target).shape].d} className="outline-glow"/>}
        </svg>}
        {solved && picked && <ShapeArt part={q.task === 'rotate' ? q.target : picked} fill={tint} className="snap"/>}
      </>}
  </div>;
  return <div className="brain-stage shape-stage" data-task={q.task}>
    {q.task === 'compose'
      ? <>
        <div className="compose-preview" data-axis={q.axis} aria-hidden="true">
          <ShapeArt part={q.pieces![0]} fill={tints[2]} className="merge merge-0"/>
          <ShapeArt part={q.pieces![1]} fill={tints[3]} className="merge merge-1"/>
        </div>
        <b className="compose-arrow" aria-hidden="true">➡</b>
      </>
      : <span className="socket-robo" aria-hidden="true">🤖</span>}
    {socket}
  </div>;
}

function PatternStage({ q, hint, picked, solved }: { q: PatternQuestion; hint: number; picked: string | undefined; solved: boolean }) {
  return <div className="brain-stage pattern-stage">
    <div className={'brain-track' + (solved ? ' depart' : '')} key={hint}>
      <span className="brain-car head" aria-hidden="true"><b>◀</b></span>
      {q.sequence.map((car, i) => {
        const unit = hint > 0 && i < q.unit;
        const style = hint > 0 ? { animationDelay: (i + 1) * 0.22 + 's' } : undefined;
        const cls = (hint > 0 ? 'hop ' : '') + (unit ? 'unit' : '');
        return car === null
          ? solved && picked ? <CarArt key={i} car={picked} className="snap"/> : <CarArt key={i} slot className={cls} style={style}/>
          : <CarArt key={i} car={car} className={cls} style={style}/>;
      })}
    </div>
    <div className="brain-rail" aria-hidden="true"/>
  </div>;
}

export function BrainMission(props: Props) {
  const q = props.question;
  return q.kind === 'memory' ? <MemoryMission {...props} question={q}/>
    : q.kind === 'maze' ? <MazeMission {...props} question={q}/>
    : q.kind === 'dots' ? <DotsMission {...props} question={q}/>
    : q.kind === 'tangram' ? <TangramMission {...props} question={q}/>
    : <ChoiceMission {...props} question={q}/>;
}

const winSound = { shape: 'bigclank', pattern: 'connect', compare: 'flash', order: 'flash', odd: 'flash' } as const;
type ChoiceQuestion = Exclude<BrainQuestion, { kind: 'memory' | 'maze' | 'dots' | 'tangram' }>;
const taskOf = (q: ChoiceQuestion) =>
  q.kind === 'shape' ? q.task : q.kind === 'pattern' ? q.rule : q.kind === 'compare' ? q.axis : q.kind === 'order' ? q.from : q.task;

// Positions, art and answer must be permuted as one unit. For a positional
// instruction ("third from the front"), the instruction and geometry are
// generated together upstream; never shuffle the locomotive behind its back.
function displayQuestion(q:ChoiceQuestion, order:ReturnType<typeof useAnswerScaffold>['order']):ChoiceQuestion {
  if (q.kind==='compare'||q.kind==='odd') {
    const positions=order(q.options.map((_,i)=>i));
    const value=String(positions.indexOf(Number(q.value)));
    if (q.kind==='odd') return {...q,items:positions.map(i=>q.items[i]),value};
    return {...q,sizes:positions.map(i=>q.sizes[i]),offsets:positions.map(i=>q.offsets[i]),
      icons:q.icons.length?positions.map(i=>q.icons[i]):[],value};
  }
  if (q.kind==='order') {
    const cargo=order(q.items.filter(name=>name!=='kaiser'));
    let i=0;
    return {...q,items:q.items.map(name=>name==='kaiser'?name:cargo[i++])};
  }
  return {...q,options:order(q.options)};
}

function ChoiceMission({ question, onSolve, onMiss, reduced }: Props & { question: ChoiceQuestion }) {
  const gate=useAnswerScaffold();
  const q=gate.revision ? displayQuestion(question,gate.order) : question;
  const miss = useRef(0);
  const done = useRef(false);
  const readyAt = useRef(Infinity);
  const said = useRef(q.voice);
  const [locked, setLocked] = useState(true);
  const [wrong, setWrong] = useState<string[]>([]);
  const [picked, setPicked] = useState<string>();
  const [bonus, setBonus] = useState(0);
  const solved = picked !== undefined;

  useEffect(() => {
    const timer = setTimeout(() => { readyAt.current = performance.now(); setLocked(false); }, 250);
    return () => clearTimeout(timer);
  }, []);

  function choose(option: string) {
    if (locked || done.current || wrong.includes(option) || !gate.canAnswer()) return;
    if (option === q.value) {
      done.current = true;
      gate.finish();
      const first = miss.current === 0;
      const energy = answerEnergy(q, first && !gate.assisted, performance.now() - readyAt.current);
      setPicked(option);
      setBonus(energy);
      sound.effect(winSound[q.kind]);
      if (first && !gate.assisted) sound.effect(energy === 4 ? 'fullCharge' : 'fanfare');
      if (q.kind === 'pattern') sound.effect('rail');
      sound.say(q.win);
      onSolve(first, energy);
      return;
    }
    miss.current++;
    gate.wrong();
    onMiss();
    sound.effect('hint');
    if (gate.active) return;
    setWrong(previous => [...previous, option]);
    // Pre-v9 saved slots retain their old hint sequence.
    const mirrored = q.kind === 'shape' && q.task === 'rotate' && option.endsWith('~m');
    said.current = miss.current >= 2 ? brainLines.glow : mirrored ? brainLines.mirrored : q.hint;
    sound.say(said.current);
  }

  const hint = gate.active ? 0 : Math.min(miss.current, 2);
  const glow = !gate.active && miss.current >= 2 && !solved;
  const scan = q.kind !== 'shape' && q.kind !== 'pattern';
  const badge = <div className="question-bar"><QBadge badge={q.badge}>
    {solved && scan && <span className="lock-on" aria-hidden="true">🎯</span>}
  </QBadge></div>;
  const feedback = <div className="mission-feedback" role="status">{solved ? `⭐ +${bonus}` : hint ? '👀' : ''}</div>;
  return <section className={`mission brain-mission mission-${q.kind} ${scan ? 'scan-mission' : ''} ${solved ? 'is-solved' : ''}`} data-screen={q.kind}
    data-task={taskOf(q)} data-level={q.level} data-hint={hint || undefined} data-reduced={reduced || undefined}>
    <div className="mission-body">
      {!scan && <div className="mission-main">
        {badge}
        {q.kind === 'shape'
          ? <ShapeStage q={q} hint={hint} picked={picked} solved={solved}/>
          : <PatternStage q={q} hint={hint} picked={picked} solved={solved}/>}
      </div>}
      <div className="mission-controls">
        {scan
          ? <>{badge}<ScanStage q={q} hint={hint} solved={solved}/>
            <ScanChoices q={q} hint={hint} solved={solved} glow={glow} wrong={wrong} locked={locked || gate.locked} choose={choose}/></>
          : <div className="choices three brain-choices" data-task={q.kind === 'shape' ? q.task : undefined}>
          {q.options.map((option, i) => {
            const correct = option === q.value;
            return <HapticButton key={option} label={`こたえ ${i + 1}`}
              className={`choice ${wrong.includes(option) ? 'tried' : ''} ${solved && correct ? 'gold' : ''} ${glow && correct ? 'glow' : ''}`}
              disabled={locked || gate.locked || solved || wrong.includes(option)} onClick={() => choose(option)}>
              <span data-option={option} data-correct={correct || undefined} className="brain-option">
                {q.kind === 'shape'
                  ? <ShapeArt part={option} fill={tints[i % tints.length]} centre={q.task !== 'mirror'} frame={q.task === 'mirror'}/>
                  : <CarArt car={option}/>}
              </span>
            </HapticButton>;
          })}
        </div>}
        {feedback}
      </div>
      <div className="mission-tools">
        <HapticButton className="replay full" label="きく" disabled={solved || gate.hinting}
          onClick={() => sound.say(miss.current ? said.current : q.voice)}>🔊</HapticButton>
      </div>
    </div>
  </section>;
}
