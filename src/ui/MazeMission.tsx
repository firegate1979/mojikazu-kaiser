import {LessonListen} from './LessonListen';
import { Collected } from './PlayCue';
import { MissionOperand3D } from '../three/MissionOperand3D';
// 🌀 シンカレール・めいろ inside the battle (v6.7). Put a finger on the 🚄 and trace the road:
// the train stays on the centre line (magnet snap), lays a glowing シンカ・レーザーレール and
// never fails on a wall. A dead end bounces gently, going back rewinds the rail, a tap on the
// rail restarts from there, and a tap on a glowing ring drives to the next fork. Traced alone
// with no dead end is イッパツ・ルート! (full charge); v9 counts tap and keys as equivalent input.
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import {useCogPlanning} from '../cog/observation';
import { answerEnergy } from '../learning/fullCharge';
import { sound } from '../audio/sound';
import { brainLines, lines } from '../audio/lines';
import {
  MAZE_ROAD, MAZE_UNIT, mazeArrow, mazeAt, mazeHintRing, mazeLocked, mazePath, mazeRuns, mazeStart, mazeStep, readMazeProgress,
  type MazeEvent, type MazeProgress, type MazeQuestion, type MazeState,
} from '../learning/maze';
import { HapticButton } from './HapticButton';
import { QBadge } from './QBadge';

type Props = {
  question: MazeQuestion;
  onSolve: (first: boolean, energy: 1 | 2 | 4) => void;
  onMiss: () => void;
  reduced: boolean;
  mazeProgress?: MazeProgress;
  onMazeProgress?: (progress:MazeProgress) => void;
};
type P = { x: number; y: number };
/** No move for this long: the ring on the right road glows (and the clear is no longer イッパツ). */
export const mazeIdleMs = 8000;
const itemIcon = { star: '⭐', rock: '🪨', cone: '🚧', core: '⚡' } as const;
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

export function MazeMission(props:Props) {
  const q=props.question;
  return <MazeRound key={q.level+':'+q.seed} {...props}/>;
}

function MazeRound({ question: q, onSolve, onMiss, reduced, mazeProgress, onMazeProgress }: Props) {
  const gate=useAnswerScaffold();
  const recordPlan=useCogPlanning('maze',gate.locked);
  const resumable=!!onMazeProgress;
  const keyboard = resumable || gate.active;
  const keyboardNote=useId();
  const [initial]=useState(()=>onMazeProgress ? readMazeProgress(q,mazeProgress) : undefined);
  const C = (c: number): P => ({ x: (c % q.cols) * MAZE_UNIT + MAZE_UNIT / 2, y: Math.floor(c / q.cols) * MAZE_UNIT + MAZE_UNIT / 2 });
  const board = useRef<SVGSVGElement>(null);
  const stateRef = useRef<MazeState>(initial?.state ?? mazeStart(q));
  const [state, setState] = useState(stateRef.current);
  const [pos, setPos] = useState<P>(() => C(mazeAt(stateRef.current)));
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bump, setBump] = useState(0);
  const [idle, setIdle] = useState(false);
  const [bonus, setBonus] = useState(0);
  const assisted = useRef(!!initial?.assisted || gate.assisted);
  const riding = useRef(false);
  const down = useRef<{ x: number; y: number; p: P; id: number } | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastMove = useRef({ t: 0, p: C(mazeAt(stateRef.current)) });
  const persist = useRef(onMazeProgress);
  useLayoutEffect(()=>{persist.current=onMazeProgress;},[onMazeProgress]);
  function checkpoint(s=stateRef.current) {
    if (!s.won) persist.current?.({v:1,seed:q.seed,level:q.level,state:s,assisted:assisted.current});
  }

  const after = (ms: number, fn: () => void) => {
    const timer = setTimeout(() => { timers.current.delete(timer); fn(); }, ms);
    timers.current.add(timer);
  };
  function wake() {
    clearTimeout(idleTimer.current);
    setIdle(false);
    if (stateRef.current.won) return;
    idleTimer.current = setTimeout(() => {
      // A hint: the ring on the right road glows. It still counts as a clear, just not イッパツ.
      if ((resumable || gate.active) && document.hidden) return;
      if (!assisted.current) {
        assisted.current = true;
        gate.support();
        checkpoint();
      }
      setIdle(true);
      sound.say(brainLines.mazeIdle);
    }, mazeIdleMs);
  }
  useEffect(() => {
    wake();
    const pending = timers.current;
    function visibility() {
      if (document.hidden) clearTimeout(idleTimer.current);
      else wake();
    }
    if (resumable || gate.active) document.addEventListener('visibilitychange',visibility);
    return () => {
      clearTimeout(idleTimer.current);
      if (resumable || gate.active) document.removeEventListener('visibilitychange',visibility);
      for (const t of pending) clearTimeout(t);
      pending.clear();
      sound.stopLaser();
    };
  }, []);

  function win(s: MazeState) {
    clearTimeout(idleTimer.current);
    setDrag(false);
    sound.stopLaser();
    setPos(C(q.goal));
    gate.finish();
    const first = s.bumps === 0 && (!(resumable || gate.active) || !assisted.current);
    const energy = answerEnergy(q, first, 0, assisted.current ? 1 : 0);
    setBonus(energy);
    sound.effect('bigclank');
    if (first) sound.effect(energy === 4 ? 'fullCharge' : 'fanfare');
    sound.say(energy === 4 ? `${brainLines.mazePerfect} ${q.win}` : q.win);
    onSolve(first, energy);
  }
  /** Applies one step; returns false when the train could not move. */
  function step(next: number, quiet = false): boolean {
    if(gate.canAnswer())recordPlan();
    const before = stateRef.current;
    const { state: s, events } = mazeStep(q, before, next);
    const has = (e: MazeEvent) => events.includes(e);
    if (has('wall')) return false;
    stateRef.current = s;
    setState(s);
    if (has('locked') || has('dead')) gate.slip();
    if (has('locked')) {
      checkpoint(s);
      if (resumable) onMiss();
      setBump(n => n + 1);
      sound.effect('hint');
      sound.say(q.mission === 'core' ? brainLines.mazeLocked : lines.mazeFirst(s.nextNum));
      return false;
    }
    setPos(C(next));
    if (!quiet) sound.effect('rail');
    if (has('star')) { sound.effect('spark'); sound.say(brainLines.mazeStar); }
    if (has('core')) { sound.effect('spark'); sound.say(brainLines.mazeCoreGot); }
    if (has('num')) { sound.effect('spark'); sound.say(s.nextNum > 3 ? brainLines.mazeAllStops : lines.mazeCleared(s.nextNum - 1)); }
    if (has('early')) {
      if (gate.active) { assisted.current=true; gate.support(); }
      sound.say(lines.mazeFirst(s.nextNum));
    }
    if (has('dead')) {
      if (resumable) onMiss();
      setBump(n => n + 1);
      sound.effect('hint');
      sound.say(brainLines.mazeDead);
    }
    if (has('goal')) win(s);
    else checkpoint(s);
    return true;
  }
  /** Magnet snap: project the finger on the roads out of the current cell and follow the best one. */
  function follow(p: P) {
    for (let guard = 0; guard < 12 && !stateRef.current.won; guard++) {
      const cur = mazeAt(stateRef.current), A = C(cur);
      let best: { nb: number; t: number; q: P; d: number } | undefined;
      for (const nb of q.adj[cur]) {
        const B = C(nb), vx = B.x - A.x, vy = B.y - A.y;
        const t = Math.max(0, Math.min(1, ((p.x - A.x) * vx + (p.y - A.y) * vy) / (vx * vx + vy * vy)));
        const point = { x: A.x + vx * t, y: A.y + vy * t }, d = dist(p, point);
        if (!best || d < best.d - 6 || (Math.abs(d - best.d) <= 6 && t > best.t)) best = { nb, t, q: point, d };
      }
      if (!best) return;
      // Past the middle (with a little hysteresis, so a finger resting halfway never flickers between two cells).
      if (best.t >= 0.56) {
        if (!step(best.nb)) {
          const B = C(best.nb);
          setPos({ x: A.x + (B.x - A.x) * 0.3, y: A.y + (B.y - A.y) * 0.3 });
          return;
        }
        continue;
      }
      setPos(best.q);
      return;
    }
  }
  /** Drives along `cells` one by one (taps). */
  function ride(cells: number[]) {
    if (riding.current) return;
    if (!resumable && !gate.active) assisted.current = true;
    riding.current=true;
    setBusy(true);
    let i = 0;
    const stop=()=>{ riding.current=false; setBusy(false); };
    const tick = () => {
      if (i >= cells.length || stateRef.current.won) { stop(); return; }
      if (!step(cells[i++])) { stop(); return; }
      if (i % 2) sound.effect('rail');
      after(reduced ? 60 : 140, tick);
    };
    tick();
  }
  function tap(p: P) {
    let cell = -1, best = Infinity;
    for (let c = 0; c < q.cols * q.rows; c++) { const d = dist(p, C(c)); if (d < best) { best = d; cell = c; } }
    if (best > 55) return;
    const s = stateRef.current, cur = mazeAt(s);
    if (cell === cur) return;
    const at = s.trail.indexOf(cell);
    if (at >= 0) {
      // A tap on the rail: rewind to there and carry on.
      sound.say(brainLines.mazeResume);
      ride(s.trail.slice(at, -1).reverse());
      return;
    }
    if (mazeRuns(q, cur).cells.has(cell)) { ride(mazePath(q, cur, cell)!.slice(1)); return; }
    sound.effect('hint');
    sound.say(brainLines.mazeRing);
  }

  function toBoard(e: PointerEvent<SVGSVGElement>): P {
    const m = board.current!.getScreenCTM()!.inverse();
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return { x: point.x, y: point.y };
  }
  function onDown(e: PointerEvent<SVGSVGElement>) {
    if (stateRef.current.won || riding.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    wake();
    const p = toBoard(e);
    down.current = { x: e.clientX, y: e.clientY, p, id: e.pointerId };
    if (dist(p, pos) < 70) {
      if(gate.canAnswer())recordPlan();
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the drag still works without capture */ }
      setDrag(true);
      lastMove.current = { t: e.timeStamp, p };
      sound.startLaser();
    }
  }
  function onMove(e: PointerEvent<SVGSVGElement>) {
    if (!drag || stateRef.current.won) return;
    e.preventDefault();
    const p = toBoard(e);
    const speed = dist(lastMove.current.p, p) / MAZE_UNIT * 16 / Math.max(4, e.timeStamp - lastMove.current.t);
    lastMove.current = { t: e.timeStamp, p };
    follow(p);
    sound.laserPitch(Math.min(1, stateRef.current.trail.length / q.path.length), speed);
    wake();
  }
  function onUp(e: PointerEvent<SVGSVGElement>) {
    const start = down.current;
    down.current = null;
    if (drag) {
      setDrag(false);
      sound.stopLaser();
      if (!stateRef.current.won) setPos(C(mazeAt(stateRef.current)));
    } else if (start && start.id === e.pointerId && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 12 && !busy) tap(start.p);
  }
  function onCancel() {
    down.current = null;
    if (drag) { setDrag(false); sound.stopLaser(); setPos(C(mazeAt(stateRef.current))); }
  }

  function onKeys(event:KeyboardEvent<SVGSVGElement>) {
    if ((!resumable && !gate.active) || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key) ||
        event.metaKey || event.altKey || event.ctrlKey || stateRef.current.won || riding.current || down.current) return;
    event.preventDefault();
    const next=mazeArrow(q,mazeAt(stateRef.current),event.key);
    if (next!==undefined) { step(next); wake(); }
  }

  const W = q.cols * MAZE_UNIT, H = q.rows * MAZE_UNIT;
  const cur = mazeAt(state);
  const locked = mazeLocked(q, state);
  const solved = state.won;
  const roads: [number, number][] = [];
  q.adj.forEach((list, c) => list.forEach(v => { if (c < v) roads.push([c, v]); }));
  const { ends } = mazeRuns(q, cur);
  const hintRing = idle ? mazeHintRing(q, state) : undefined;
  // Rings get quieter once this level has been cleared well before (習熟).
  const soft = q.rings === 'soft';
  const trail = [...state.trail.map(C), ...(dist(pos, C(cur)) > 1 ? [pos] : [])].map(p => `${p.x},${p.y}`).join(' ');
  const stars = Object.values(q.items).filter(i => i.t === 'star').length;
  return <section className={`mission brain-mission mission-maze scan-mission ${solved ? 'is-solved' : ''}`} data-screen="maze"
    data-task={q.mission ?? 'route'} data-level={q.level} data-cell={cur} data-won={solved || undefined} data-bumps={state.bumps}
    data-resumable={resumable || undefined} data-drag={drag || undefined} data-busy={busy || undefined} data-reduced={reduced || undefined}>
    <div className="mission-body">
      <div className="mission-controls">
        <div className="question-bar"><QBadge badge={q.badge}>
          <span className="maze-meter" aria-label="あつめた もの">
            {stars > 0 && <span data-done={state.stars.length === stars || undefined}>⭐<small>{state.stars.length}/{stars}</small></span>}
            {q.mission === 'core' && <span data-done={state.core || undefined}>⚡</span>}
            {q.mission === 'order' && [1, 2, 3].map(n => <span key={n} data-done={state.nextNum > n || undefined}>{'①②③'[n - 1]}</span>)}
          </span>
        </QBadge></div>
        <div className="maze-wrap">
          <svg ref={board} className="maze-board" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="めいろ"
            tabIndex={keyboard ? 0 : undefined} aria-describedby={keyboard ? keyboardNote : undefined}
            aria-keyshortcuts={keyboard ? "ArrowLeft ArrowUp ArrowRight ArrowDown" : undefined} onKeyDown={keyboard ? onKeys : undefined}
            data-cols={q.cols} data-rows={q.rows} data-start={q.start} data-goal={q.goal} data-adj={JSON.stringify(q.adj)}
            data-items={JSON.stringify(q.items)} data-mission={q.mission} data-road={MAZE_ROAD}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel} onLostPointerCapture={onCancel}>
            <defs>
              <pattern id="maze-dots" width="25" height="25" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.6" fill="#1b2d5c"/></pattern>
              <filter id="maze-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter>
            </defs>
            <rect x="0" y="0" width={W} height={H} fill="url(#maze-dots)"/>
            {q.blocked.map(([a, b]) => { const A = C(a), B = C(b);
              return <line key={`b${a}-${b}`} x1={A.x} y1={A.y} x2={B.x} y2={B.y} className="maze-shortcut" strokeWidth={MAZE_ROAD * 0.8}/>; })}
            {roads.map(([a, b]) => { const A = C(a), B = C(b);
              return <line key={`r${a}-${b}`} x1={A.x} y1={A.y} x2={B.x} y2={B.y} className="maze-road" strokeWidth={MAZE_ROAD}/>; })}
            {roads.map(([a, b]) => { const A = C(a), B = C(b);
              return <line key={`c${a}-${b}`} x1={A.x} y1={A.y} x2={B.x} y2={B.y} className="maze-centre"/>; })}
            {q.blocked.map(([a, b]) => { const A = C(a), B = C(b);
              return <text key={`k${a}-${b}`} x={(A.x + B.x) / 2} y={(A.y + B.y) / 2 + 14} className="maze-emoji" fontSize="40">🚧</text>; })}
            {Object.entries(q.items).map(([key, item]) => {
              const c = Number(key), P = C(c);
              if (item.t === 'star' && state.stars.includes(c)) return null;
              if (item.t === 'core' && state.core) return null;
              if (item.t === 'num') {
                const done = item.n! < state.nextNum;
                return <g key={key} className="maze-num" data-done={done || undefined} data-n={item.n}>
                  <circle cx={P.x} cy={P.y} r="25"/>
                  <text x={P.x} y={P.y + 11} fontSize="32">{done ? '✓' : item.n}</text>
                </g>;
              }
              return <g key={key} className={'maze-item item-' + item.t}>
                {item.t === 'core' && <circle cx={P.x} cy={P.y} r="27" className="core-glow"/>}
                {item.t==='kaiju'?<MissionOperand3D model="enemy" at={P}/>
                  :<text x={P.x} y={P.y + 15} className="maze-emoji" fontSize={item.t === 'star' ? 40 : 44}>{itemIcon[item.t]}</text>}
                {item.t === 'kaiju' && <text x={P.x + 24} y={P.y - 14} className="maze-emoji" fontSize="22">💤</text>}
              </g>;
            })}
            <text x={C(q.start).x} y={C(q.start).y + 46} className="maze-label">スタート</text>
            <g className={'maze-gate' + (locked ? ' locked' : '')} data-locked={locked || undefined}>
              <circle cx={C(q.goal).x} cy={C(q.goal).y} r="34" className="gate-ring"/>
              <text x={C(q.goal).x} y={C(q.goal).y + 17} className="maze-emoji" fontSize="48">⛩️</text>
              {locked && <text x={C(q.goal).x + 26} y={C(q.goal).y - 12} className="maze-emoji" fontSize="24">🔒</text>}
              <text x={C(q.goal).x} y={C(q.goal).y - 34} className="maze-label goal">ゴール</text>
            </g>
            {!solved && !drag && !busy && <g className={'maze-rings' + (soft ? ' soft' : '')}>
              {ends.map(c => <circle key={c} cx={C(c).x} cy={C(c).y} r="34" className={'maze-ring' + (c === hintRing ? ' hint' : '')} data-cell={c}/>)}
            </g>}
            <polyline points={trail} className="maze-rail-glow" filter={reduced ? undefined : 'url(#maze-glow)'}/>
            <polyline points={trail} className="maze-rail"/>
            <g className="maze-train" key={bump} data-bump={bump || undefined} style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}>
              <circle r="40" className="train-halo"/>
              <text y="18" className="maze-emoji" fontSize="52">🚄</text>
            </g>
          </svg>
        </div>
        {keyboard && <span id={keyboardNote} hidden>やじるしキーで すすむ。ゆびで なぞるか、まるを おしても すすむよ。</span>}
        <div className="mission-feedback" role="status">{solved ? <Collected amount={bonus}/> : ''}</div>
      </div>
      <div className="mission-tools">
        <LessonListen className="replay full" disabled={solved} caption={q.prompt} onReplay={() => { wake(); sound.say(q.voice); }}/>
      </div>
    </div>
  </section>;
}
