import {LessonListen} from './LessonListen';
import { Collected } from './PlayCue';
// ⭐ シンカ・メカ点つなぎ inside the battle (v6.8). Put a finger on the first dot and slide: a
// laser follows the finger and clicks onto the next dot as soon as the finger comes near it (a
// tap on the next dot works too). A wrong dot never fails — the voice says which one is next
// and that dot sparkles. When the outline closes, the armour, windows and emblem light up.
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import { answerEnergy } from '../learning/fullCharge';
import { sound } from '../audio/sound';
import { brainLines, lines, quantityLines } from '../audio/lines';
import {
  dotAt, dotEdges, dotLabel, dotLevels, dotsStart, dotsTouch, figureById, labelAt, recordDots,
  type DotsQuestion, type DotsState,
} from '../learning/dots';
import { HapticButton } from './HapticButton';
import { QBadge, missionMark } from './QBadge';

type Props = {
  question: DotsQuestion;
  onSolve: (first: boolean, energy: 1 | 2 | 4, slips?: number) => void;
  onMiss: () => void;
  reduced: boolean;
  foundationNumbers?: boolean;
};
type P = { x: number; y: number };
/** Assist 2: the next dot pulses only after this long without a new dot. */
export const dotsIdleMs = 3000;
/** Any assist: after this long the voice says which dot is next (never counted as a slip). */
const dotsSayMs = 7000;

export function DotsMission({ question: q, onSolve, reduced, foundationNumbers }: Props) {
  const gate=useAnswerScaffold();
  const revealed=useRef(gate.assisted && q.assist===2);
  const f = figureById(q.figure)!;
  const L = dotLevels[f.lv];
  const board = useRef<SVGSVGElement>(null);
  const stateRef = useRef<DotsState>(dotsStart());
  const [state, setState] = useState(stateRef.current);
  const [rubber, setRubber] = useState<P>();
  const [drag, setDrag] = useState(false);
  const [spark, setSpark] = useState(-1);
  const [sparkKey, setSparkKey] = useState(0);
  const [idle, setIdle] = useState(false);
  const [bonus, setBonus] = useState(0);
  const [rank, setRank] = useState(q.rank);
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sayTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function reveal() {
    revealed.current = gate.active;
    gate.support();
  }
  function wake() {
    clearTimeout(idleTimer.current);
    clearTimeout(sayTimer.current);
    setIdle(false);
    if (stateRef.current.done) return;
    idleTimer.current = setTimeout(() => {
      if (document.hidden || stateRef.current.done) return;
      if (q.assist===2) reveal();
      setIdle(true);
    }, dotsIdleMs);
    sayTimer.current = setTimeout(() => {
      if (!document.hidden && !stateRef.current.done) {
        reveal();
        sound.say(lines.dotNext(dotLabel(f, stateRef.current.idx)));
      }
    }, dotsSayMs);
  }
  useEffect(() => {
    // Built-in pulse and arrow are a teaching stage, not an unassisted test.
    if (q.assist<2) gate.support();
    if (foundationNumbers && !f.labels) sound.prefetch(f.pts.map((_,i)=>quantityLines.name(Number(dotLabel(f,i)))));
    wake();
    return () => { clearTimeout(idleTimer.current); clearTimeout(sayTimer.current); sound.stopLaser(); };
  }, []);

  function finish(s: DotsState) {
    clearTimeout(idleTimer.current);
    clearTimeout(sayTimer.current);
    setDrag(false);
    setRubber(undefined);
    sound.stopLaser();
    gate.finish();
    // Fade the standard starter guide after a clean completion, but don't
    // grant a no-guide rank if the idle cue supplied the next dot.
    const slips = s.misses || Number(revealed.current);
    const flawless = slips === 0 && (!gate.active || q.assist===2);
    const energy = answerEnergy(q, true, 0, slips);
    setBonus(energy);
    setRank(Math.max(q.rank, recordDots({}, q.figure, q.assist, slips)[q.figure].rank) as DotsQuestion['rank']);
    sound.effect('bigclank');
    sound.effect(energy === 4 ? 'fullCharge' : 'fanfare');
    const lead = energy === 4 ? brainLines.dotsPerfect + ' ' : '';
    sound.say(`${lead}${q.win}${flawless && q.assist < 2 ? ' ' + brainLines.dotsLess : ''}`, foundationNumbers && !f.labels);
    onSolve(flawless, energy, slips);
  }
  /** The finger reached dot `i` (or tapped it). */
  function touch(i: number) {
    const { state: s, event } = dotsTouch(f, stateRef.current, i);
    if (event === 'none') return;
    stateRef.current = s;
    setState(s);
    if (event === 'wrong') {
      gate.slip();
      // Errorless: no buzzer — the right dot sparkles and the voice says which one.
      setSpark(s.idx);
      setSparkKey(n => n + 1);
      sound.effect('hint');
      sound.say(lines.dotNext(dotLabel(f, s.idx)));
      return;
    }
    setSpark(-1);
    sound.effect(event === 'done' ? 'spark' : 'rail');
    if (foundationNumbers && !f.labels) sound.say(quantityLines.name(Number(dotLabel(f,i))));
    if (event === 'done') finish(s);
    else wake();
  }

  function toBoard(e: PointerEvent<SVGSVGElement>): P {
    const m = board.current!.getScreenCTM()!.inverse();
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return { x: point.x, y: point.y };
  }
  function onDown(e: PointerEvent<SVGSVGElement>) {
    if (stateRef.current.done || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    const p = toBoard(e);
    const i = dotAt(f, p);
    if (i < 0) return;
    const s = stateRef.current;
    if (i === s.idx || (s.idx > 0 && i === s.idx - 1)) {
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the drag still works without capture */ }
      if (i === s.idx) touch(i);
      if (!stateRef.current.done) {
        setDrag(true);
        setRubber(p);
        sound.startLaser();
      }
    } else if (i > s.idx) touch(i);
    wake();
  }
  function onMove(e: PointerEvent<SVGSVGElement>) {
    if (!drag || stateRef.current.done) return;
    e.preventDefault();
    const p = toBoard(e);
    setRubber(p);
    const i = dotAt(f, p, stateRef.current.idx);
    if (i >= 0) touch(i);
    sound.laserPitch(stateRef.current.idx / f.pts.length, 0.5);
  }
  function onUp() {
    if (!drag) return;
    setDrag(false);
    setRubber(undefined);
    sound.stopLaser();
  }

  const a = q.assist;
  const { idx, done } = state;
  const pts = f.pts.map(([x, y]) => ({ x, y }));
  const close = f.closeTo ?? 0;
  const chain = [...pts.slice(0, idx), ...(done && close >= 0 ? [pts[close]] : []), ...(rubber && idx > 0 && !done ? [rubber] : [])]
    .map(p => `${p.x},${p.y}`).join(' ');
  const fill = close >= 0 ? pts.slice(close).map(p => `${p.x},${p.y}`).join(' ') : '';
  const pulse = (i: number) => i === idx && !done && (a <= 1 || idle);
  const markNext = (i:number) => i===idx && !done && (!gate.active || pulse(i) || spark===i);
  const arrow = a === 0 && !done && idx > 0 && !drag ? [pts[idx - 1], pts[idx]] : undefined;
  return <section className={`mission brain-mission scan-mission mission-board mission-dots ${done ? 'is-solved' : ''}`} data-screen="dots"
    data-figure={q.figure} data-level={q.level} data-assist={a} data-idx={idx} data-misses={state.misses} data-won={done || undefined}
    data-drag={drag || undefined} data-idle={idle || undefined}>
    <div className="mission-body">
      <div className="mission-controls">
        <div className="question-bar"><QBadge badge={q.badge}>
          <span className="board-meter" aria-label="てんつなぎの きろく">
            <span className="dots-rank" aria-label={`ランク ${rank}`}>{[1, 2, 3].map(r => <i key={r} data-on={rank >= r || undefined}/>)}</span>
            <span className="dots-gold" aria-label={`きんバッジ ${q.gold + Number(rank === 3 && q.rank < 3)}`}>🏅<small>{q.gold + Number(rank === 3 && q.rank < 3)}</small></span>
          </span>
        </QBadge></div>
        <div className="board-wrap">
          <svg ref={board} className="board-svg dots-board" viewBox="-8 -8 116 116" role="img" aria-label={`てんつなぎ ${f.name}`}
            data-pts={JSON.stringify(f.pts)} data-hit={L.hit}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onLostPointerCapture={onUp}>
            <defs><filter id="dots-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6"/></filter></defs>
            {fill && <polygon points={fill} className="dots-fill" fill={f.color} data-on={done || undefined}/>}
            <g className="dots-deco" data-on={done || undefined} dangerouslySetInnerHTML={{ __html: f.deco }}/>
            {a === 0 && !done && dotEdges(f).map(([u, v]) =>
              <line key={`g${u}-${v}`} x1={pts[u].x} y1={pts[u].y} x2={pts[v].x} y2={pts[v].y} className="dots-guide"/>)}
            <polyline points={chain} className="dots-laser-glow" filter={reduced ? undefined : 'url(#dots-glow)'}/>
            <polyline points={chain} className="dots-laser"/>
            {arrow && <line x1={arrow[0].x} y1={arrow[0].y} x2={arrow[0].x + (arrow[1].x - arrow[0].x) * 0.55}
              y2={arrow[0].y + (arrow[1].y - arrow[0].y) * 0.55} className="dots-arrow"/>}
            {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={L.radius}
              className={'dot' + (i < idx ? ' joined' : markNext(i) ? ' next' : '') + (pulse(i) ? ' pulse' : '')}
              data-i={i}/>)}
            {spark >= 0 && !done && <circle key={'s' + sparkKey} cx={pts[spark].x} cy={pts[spark].y} r={L.radius * 1.9} className="dot-spark"/>}
            {pts.map((_, i) => { const [x, y] = labelAt(f, i);
              return <text key={'t' + i} x={x} y={y} fontSize={L.font} className={'dot-label' + (i < idx ? ' joined' : markNext(i) ? ' next' : '')}>
                {dotLabel(f, i)}</text>; })}
          </svg>
          {done && <span className="board-win" aria-hidden="true">{missionMark(f.icon)}</span>}
        </div>
        <div className="mission-feedback" role="status">{done ? <Collected amount={bonus}/> : ''}</div>
      </div>
      <div className="mission-tools">
        <LessonListen className="replay full" disabled={done} caption={q.prompt} onReplay={() => { wake(); if (idx) reveal(); sound.say(idx ? lines.dotNext(dotLabel(f, idx)) : q.voice); }}/>
      </div>
    </div>
  </section>;
}
