// 🔷 ひらめき questions inside the battle: no words on screen, only big shapes,
// coloured cars with marks, motion and the recorded voice. Same contract as Mission:
// onSolve(first, energy) drives the 3D combo and barrier, onMiss() the auto shield.
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { answerEnergy } from '../learning/fullCharge';
import { sound } from '../audio/sound';
import { brainLines } from '../audio/lines';
import type { BrainQuestion } from '../learning/brain';
import { parsePart, partTransform, shapeDefs, type ShapeQuestion } from '../learning/shapes';
import { parseCar, type PatternQuestion } from '../learning/patterns';
import { HapticButton } from './HapticButton';
import { MemoryMission } from './MemoryMission';
import { ScanChoices, ScanStage } from './ScanViews';

type Props = {
  question: BrainQuestion;
  onSolve: (first: boolean, energy: 1 | 2 | 4) => void;
  onMiss: () => void;
  reduced: boolean;
};
// Option tints: the shape is the cue, colour only tells the buttons apart.
const tints = ['#ffd54a', '#4dc3ff', '#ff9d2e', '#b69cff', '#59e0a0', '#ff7fa8'];

export function ShapeArt({ part, fill, ghost, shadow, centre, className, style }: {
  part: string; fill?: string; ghost?: boolean; shadow?: boolean; centre?: boolean; className?: string; style?: CSSProperties;
}) {
  const clip = useId().replace(/:/g, '');
  const p = parsePart(part);
  const transform = partTransform(p, centre);
  return <svg viewBox="0 0 100 100" aria-hidden="true" className={className} style={style}>
    {p.half && <defs><clipPath id={clip}><rect x={p.half === 'L' ? 0 : 50} y="0" width="50" height="100"/></clipPath></defs>}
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

function ShapeStage({ q, hint, tried, picked, solved }: {
  q: ShapeQuestion; hint: number; tried: string | undefined; picked: string | undefined; solved: boolean;
}) {
  const tint = picked ? tints[q.options.indexOf(picked) % tints.length] : tints[0];
  const corners = q.task === 'silhouette' ? shapeDefs[parsePart(q.target).shape].corners : [];
  const socket = <div className="brain-socket" data-filled={solved || undefined} data-task={q.task}>
    {q.task === 'compose'
      ? solved
        ? <>{q.pieces!.map((piece, i) => <ShapeArt key={piece} part={piece} fill={tints[i + 2]} className="snap"/>)}</>
        : hint > 0
          ? <>{q.pieces!.map((piece, i) => <ShapeArt key={piece + hint} part={piece} fill={tints[i + 2]} className={'join join-' + i}/>)}</>
          : <b className="socket-mark">？</b>
      : <>
        {q.task === 'mirror'
          ? <><ShapeArt part={q.target} fill={tints[4]}/><span className="half-slot"/></>
          : <ShapeArt part={q.target} shadow/>}
        {hint > 0 && q.task === 'silhouette' && <svg viewBox="0 0 100 100" className="corner-dots" aria-hidden="true" key={hint}>
          {corners.length ? corners.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="6" style={{ animationDelay: i * 0.28 + 's' }}/>)
            : <path d={shapeDefs[parsePart(q.target).shape].d} className="outline-glow"/>}
        </svg>}
        {hint > 0 && q.task === 'rotate' && tried && <ShapeArt key={tried + hint} part={tried} ghost className="spin-ghost"
          style={{ '--turn': parsePart(q.target).turn + 'deg' } as CSSProperties}/>}
        {hint > 0 && q.task === 'mirror' && <ShapeArt key={hint} part={q.target} ghost className="flip-ghost"/>}
        {solved && picked && <ShapeArt part={q.task === 'rotate' ? q.target : picked} fill={tint} className="snap"/>}
      </>}
  </div>;
  return <div className="brain-stage shape-stage">
    {q.task === 'compose'
      ? <div className="brain-pieces">
        <ShapeArt part={q.pieces![0]} fill={tints[2]}/><b>＋</b><ShapeArt part={q.pieces![1]} fill={tints[3]}/><b>＝</b>
      </div>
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
  return props.question.kind === 'memory'
    ? <MemoryMission {...props} question={props.question}/>
    : <ChoiceMission {...props} question={props.question}/>;
}

const heading = { shape: '🔷', pattern: '🚄', compare: '📡', order: '📡', odd: '📡' } as const;
const winSound = { shape: 'bigclank', pattern: 'connect', compare: 'flash', order: 'flash', odd: 'flash' } as const;
const taskOf = (q: Exclude<BrainQuestion, { kind: 'memory' }>) =>
  q.kind === 'shape' ? q.task : q.kind === 'pattern' ? q.rule : q.kind === 'compare' ? q.axis : q.kind === 'order' ? q.from : q.task;

function ChoiceMission({ question: q, onSolve, onMiss, reduced }: Props & { question: Exclude<BrainQuestion, { kind: 'memory' }> }) {
  const miss = useRef(0);
  const done = useRef(false);
  const readyAt = useRef(Infinity);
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
    if (locked || done.current || wrong.includes(option)) return;
    if (option === q.value) {
      done.current = true;
      const first = miss.current === 0;
      const energy = answerEnergy(q, first, performance.now() - readyAt.current);
      setPicked(option);
      setBonus(energy);
      sound.effect(winSound[q.kind]);
      if (first) sound.effect(energy === 4 ? 'fullCharge' : 'fanfare');
      if (q.kind === 'pattern') sound.effect('rail');
      sound.say(q.win);
      onSolve(first, energy);
      return;
    }
    miss.current++;
    onMiss();
    setWrong(previous => [...previous, option]);
    sound.effect('hint');
    // First miss: a moving hint and its voice. Second miss: the answer glows.
    sound.say(miss.current >= 2 ? brainLines.glow : q.hint);
  }

  const hint = Math.min(miss.current, 2);
  const glow = miss.current >= 2 && !solved;
  const tried = wrong.at(-1);
  const scan = q.kind !== 'shape' && q.kind !== 'pattern';
  return <section className={`mission brain-mission mission-${q.kind} ${scan ? 'scan-mission' : ''} ${solved ? 'is-solved' : ''}`} data-screen={q.kind}
    data-task={taskOf(q)} data-level={q.level} data-hint={hint || undefined} data-reduced={reduced || undefined}>
    <div className="mission-body">
      <div className="mission-main">
        <div className="question-bar"><h1>{heading[q.kind]} ？</h1></div>
        {q.kind === 'shape'
          ? <ShapeStage q={q} hint={hint} tried={tried} picked={picked} solved={solved}/>
          : q.kind === 'pattern' ? <PatternStage q={q} hint={hint} picked={picked} solved={solved}/>
          : <ScanStage q={q} hint={hint} solved={solved}/>}
      </div>
      <div className="mission-controls">
        {q.kind !== 'shape' && q.kind !== 'pattern'
          ? <ScanChoices q={q} hint={hint} solved={solved} glow={glow} wrong={wrong} locked={locked} choose={choose}/>
          : <div className="choices three brain-choices">
          {q.options.map((option, i) => {
            const correct = option === q.value;
            return <HapticButton key={option} label={`こたえ ${i + 1}`}
              className={`choice ${wrong.includes(option) ? 'tried' : ''} ${solved && correct ? 'gold' : ''} ${glow && correct ? 'glow' : ''}`}
              disabled={locked || solved || wrong.includes(option)} onClick={() => choose(option)}>
              <span data-option={option} data-correct={correct || undefined} className="brain-option">
                {q.kind === 'shape'
                  ? <ShapeArt part={option} fill={tints[i % tints.length]} centre/>
                  : <CarArt car={option}/>}
              </span>
            </HapticButton>;
          })}
        </div>}
        <div className="mission-feedback" role="status">{solved ? `⭐ +${bonus}` : hint ? '👀' : ''}</div>
      </div>
      <div className="mission-tools">
        <HapticButton className="replay full" label="きく" disabled={solved}
          onClick={() => sound.say(miss.current ? (miss.current >= 2 ? brainLines.glow : q.hint) : q.voice)}>🔊</HapticButton>
      </div>
    </div>
  </section>;
}
