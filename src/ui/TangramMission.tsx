import {LessonListen} from './LessonListen';
import { Collected, PlayCue } from './PlayCue';
// 🧩 カイザー・メカ・タングラム inside the battle (v6.9). Drag a piece near the shadow and it
// clicks into place (magnet); or tap a piece, then tap the shadow. From Lv3 a tap on a piece
// turns it (90°, Lv4 45°); the right shape the wrong way round does not snap and the voice says
// to turn it. 💡: the slot glows → the piece's ghost in the right turn → it is placed for you.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import { SampleAndWorkspace } from './SampleAndWorkspace';
import './ReferenceRounds.css';
import { answerEnergy } from '../learning/fullCharge';
import { sound } from '../audio/sound';
import { brainLines, lines } from '../audio/lines';
import {
  prepare, puzzleById, rotPt, snapRadius, tangramBoard, tangramColors, tangramFit, tangramStep, type Slot, type TangramQuestion,
} from '../learning/tangram';
import { HapticButton } from './HapticButton';
import { QBadge, missionMark } from './QBadge';

type Props = {
  question: TangramQuestion;
  onSolve: (first: boolean, energy: 1 | 2 | 4, slips?: number) => void;
  onMiss: () => void;
  reduced: boolean;
};
type Piece = { k: number; type: string; rot: number; x: number; y: number; slot: number };
type P = { x: number; y: number };
const pts = (poly: readonly (readonly [number, number])[]) => poly.map(p => p.join(',')).join(' ');
function inside(poly: readonly (readonly [number, number])[], p: P) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > p.y) !== (yj > p.y) && p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
/** The nearest angle to `from` that looks the same as `to`. */
const turnTo = (from: number, to: number) => from + ((((to - from) % 360) + 540) % 360) - 180;

export function TangramMission({ question: q, onSolve, reduced }: Props) {
  const gate=useAnswerScaffold();
  useEffect(()=>{ if (q.guide) gate.support(); },[q.guide,gate.support]);
  const puzzle = puzzleById(q.puzzle)!;
  const prep = useMemo(() => prepare(puzzle), [puzzle]);
  const step = tangramStep[q.level];
  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [layout, setLayout] = useState<'stacked' | 'wide' | 'expanded'>(() =>
    typeof matchMedia === 'function' && matchMedia('(orientation: landscape)').matches ? 'wide' : 'stacked');
  const boards = useMemo(() => ({
    stacked: tangramBoard(prep, q, false),
    wide: tangramBoard(prep, q, true),
    expanded: tangramBoard(prep, q, true, 14),
  }), [prep, q]);
  const B = boards[layout];
  const slotAt = (s: Slot) => ({ x: s.c.x + B.ox, y: s.c.y + B.oy });
  const [pieces, setPieces] = useState<Piece[]>(() => prep.slots.map((s, k) => ({ k, type: s.type, rot: q.spawn[k], x: B.homes[k].x, y: B.homes[k].y, slot: -1 })));
  const piecesRef = useRef(pieces);
  const [selected, setSelected] = useState(-1);
  const [dragging, setDragging] = useState(-1);
  const [hint, setHint] = useState<{ slot: number; piece: number; level: number }>();
  const [hints, setHints] = useState(0);
  const hintsRef = useRef(0);
  const [won, setWon] = useState(false);
  const [bonus, setBonus] = useState(0);
  const [snapKey, setSnapKey] = useState(-1);
  const drag = useRef<{ k: number; dx: number; dy: number; sx: number; sy: number; moved: boolean; id: number } | null>(null);
  const tapStart = useRef<{ x: number; y: number; p: P } | null>(null);
  const said = useRef(false);

  const commit = (next: Piece[]) => { piecesRef.current = next; setPieces(next); };
  // Fit the actual tray, not the screen aspect ratio: the seven-piece tray can
  // grow very tall. Keep the layout that gives a larger playable scale.
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver !== 'function') return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      const scale = (board: typeof B) => Math.min(width / board.w, height / board.h);
      if (!width || !height) return;
      const side = scale(boards.expanded) > scale(boards.wide) ? 'expanded' : 'wide';
      setLayout(scale(boards[side]) > scale(boards.stacked) ? side : 'stacked');
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [boards]);
  // Rebase both placed and waiting pieces before painting the new viewBox.
  useLayoutEffect(() => {
    commit(piecesRef.current.map(pc => pc.slot >= 0 ? { ...pc, ...slotAt(prep.slots[pc.slot]) } : { ...pc, x: B.homes[pc.k].x, y: B.homes[pc.k].y }));
  }, [B]);

  const free = (list: Piece[]) => prep.slots.filter(s => !list.some(pc => pc.slot === s.i));
  function place(k: number, s: Slot, viaHint = false) {
    const list = piecesRef.current;
    const next = list.map(pc => pc.k === k ? { ...pc, slot: s.i, ...slotAt(s), rot: step && !viaHint ? pc.rot : turnTo(pc.rot, s.rot) } : pc);
    commit(next);
    setSelected(-1);
    setSnapKey(k);
    if (hint && (hint.slot === s.i || hint.piece === k)) setHint(undefined);
    sound.effect('equip');
    const left = next.filter(pc => pc.slot < 0).length;
    if (!left) { win(); return; }
    sound.say(viaHint ? `${brainLines.tangramHint3} ${lines.tangramLeft(left)}` : `${brainLines.tangramSnap} ${lines.tangramLeft(left)}`);
  }
  function win() {
    gate.finish();
    setWon(true);
    setDragging(-1);
    const used = hintsRef.current || Number(gate.assisted && !q.guide);
    const guided = gate.active && q.guide;
    const energy = answerEnergy(q, true, 0, used || Number(guided));
    setBonus(energy);
    sound.effect('bigclank');
    sound.effect(energy === 4 ? 'fullCharge' : 'fanfare');
    sound.say(`${q.win}${!used && !q.guide ? ' ' + brainLines.tangramPerfect : ''}${q.guide ? ' ' + brainLines.tangramNoGuide : ''}`);
    onSolve(used === 0 && !guided, energy, used);
  }
  /** Magnet: the nearest free slot of the same shape within reach. */
  function snap(k: number, reach: number, quiet = false): boolean {
    const pc = piecesRef.current.find(p => p.k === k)!;
    let best: { s: Slot; d: number } | undefined, turn = false;
    for (const s of free(piecesRef.current)) {
      const c = slotAt(s), d = Math.hypot(pc.x - c.x, pc.y - c.y);
      if (d > reach) continue;
      const fit = tangramFit(prep, pc.type, pc.rot, s);
      if (fit === 'ok' && (!best || d < best.d)) best = { s, d };
      if (fit === 'turn') turn = true;
    }
    if (best) { place(k, best.s); return true; }
    if (turn && !quiet) { sound.effect('hint'); sound.say(brainLines.tangramTurn); }
    return false;
  }

  function toBoard(e: { clientX: number; clientY: number }): P {
    const m = svg.current!.getScreenCTM()!.inverse();
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return { x: point.x, y: point.y };
  }
  function onDown(e: PointerEvent<SVGSVGElement>) {
    if (won || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    const p = toBoard(e);
    const el = (e.target as Element).closest?.('[data-piece]');
    // After a drag WebKit can still hit the SVG or its shadow at the new
    // position. Check the visible pieces in paint order using board coordinates.
    const pc = el ? piecesRef.current.find(x => x.k === Number(el.getAttribute('data-piece')))
      : [...piecesRef.current].reverse().find(piece => {
          if (piece.slot >= 0) return false;
          const [x, y] = rotPt([p.x - piece.x, p.y - piece.y], -piece.rot);
          return inside(prep.canon[piece.type], { x, y });
        });
    if (pc && pc.slot < 0) {
      const k = pc.k;
      drag.current = { k, dx: p.x - pc.x, dy: p.y - pc.y, sx: e.clientX, sy: e.clientY, moved: false, id: e.pointerId };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* dragging still works without capture */ }
      setDragging(k);
    } else tapStart.current = { x: e.clientX, y: e.clientY, p };
  }
  function onMove(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current;
    if (!d || won) return;
    e.preventDefault();
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 7) return;
    d.moved = true;
    const p = toBoard(e);
    const x = Math.max(0, Math.min(B.w, p.x - d.dx)), y = Math.max(0, Math.min(B.h, p.y - d.dy));
    commit(piecesRef.current.map(pc => pc.k === d.k ? { ...pc, x, y } : pc));
  }
  function onUp(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current;
    drag.current = null;
    setDragging(-1);
    if (d) {
      if (d.moved) { if (!snap(d.k, snapRadius[q.level])) setSelected(d.k); return; }
      // A tap on a waiting piece: select it (and from Lv3 turn it).
      if (step) {
        commit(piecesRef.current.map(pc => pc.k === d.k ? { ...pc, rot: pc.rot + step } : pc));
        sound.effect('rail');
        // Turned the right way round while lying on its shadow: it clicks in.
        if (snap(d.k, snapRadius[q.level], true)) return;
      } else sound.effect('connect');
      setSelected(d.k);
      if (!said.current) { said.current = true; sound.say(brainLines.tangramPick); }
      return;
    }
    const t = tapStart.current;
    tapStart.current = null;
    if (!t || selected < 0 || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 12) return;
    // A tap on the shadow sends the selected piece to the slot under the finger (or the nearest one of its shape).
    const pc = piecesRef.current.find(x => x.k === selected);
    if (!pc || pc.slot >= 0) return;
    const same = free(piecesRef.current).filter(s => s.type === pc.type);
    const target = same.find(s => inside(s.poly.map(([x, y]) => [x + B.ox, y + B.oy] as const), t.p))
      ?? same.map(s => ({ s, d: Math.hypot(t.p.x - slotAt(s).x, t.p.y - slotAt(s).y) })).filter(c => c.d < 2.4).sort((u, v) => u.d - v.d)[0]?.s;
    if (!target) return;
    if (tangramFit(prep, pc.type, pc.rot, target) === 'ok') place(pc.k, target);
    else { sound.effect('hint'); sound.say(brainLines.tangramTurn); }
  }
  function onCancel() {
    drag.current = null;
    tapStart.current = null;
    setDragging(-1);
  }
  function askHint() {
    if (won) return;
    gate.support();
    hintsRef.current++;
    setHints(hintsRef.current);
    const list = piecesRef.current;
    const level = (hint?.level ?? 0) + 1;
    const slot = hint && level <= 3 ? prep.slots[hint.slot] : free(list)[0];
    if (!slot) return;
    const waiting = list.filter(pc => pc.slot < 0 && pc.type === slot.type);
    const piece = hint && level <= 3 ? list.find(pc => pc.k === hint.piece)!
      : waiting.find(pc => tangramFit(prep, pc.type, pc.rot, slot) === 'ok') ?? waiting[0];
    if (level >= 3) {
      setHint(undefined);
      place(piece.k, slot, true);
      return;
    }
    setHint({ slot: slot.i, piece: piece.k, level });
    setSelected(piece.k);
    sound.effect('hint');
    sound.say(level === 1 ? brainLines.tangramHint1 : brainLines.tangramHint2);
  }

  const placed = pieces.filter(pc => pc.slot >= 0).length;
  const total = pieces.length;
  const stage = won ? Math.max(q.stage, q.guide ? 1 : hints ? 2 : 3) : q.stage;
  const order = [...pieces].sort((u, v) => Number(u.slot < 0) - Number(v.slot < 0) || Number(u.k === dragging) - Number(v.k === dragging));
  const tray = B.tray;
  return <section className={`mission brain-mission reference-round mission-tangram ${won ? 'is-solved' : ''}`} data-screen="tangram"
    data-puzzle={q.puzzle} data-level={q.level} data-guide={q.guide || undefined} data-placed={placed} data-total={total}
    data-hints={hints} data-won={won || undefined} data-selected={selected} data-wide={layout !== 'stacked' || undefined}>
    <header className="reference-title">
      <div className="question-bar"><QBadge badge={q.badge}>
        <span className="board-meter" aria-label="タングラムの きろく">
          <span data-done={placed === total || undefined}>🧩<small>{placed}/{total}</small></span>
          <span className="dots-rank" aria-label={`ステージ ${stage}`}>{[1, 2, 3].map(r => <i key={r} data-on={stage >= r || undefined}/>)}</span>
        </span>
      </QBadge></div>
      <div className="mission-tools tangram-tools">
        <LessonListen className="replay" disabled={won} caption={q.prompt} onReplay={() => sound.say(q.voice)}/>
        <HapticButton className="hint-button" label="ヒント" disabled={won} onClick={askHint}><PlayCue name="hint"/><small>{hints || ''}</small></HapticButton>
      </div>
    </header>
    <SampleAndWorkspace className="tangram-match"
      sample={
        // Keep the target visible as it is covered by placed pieces. An opaque
        // silhouette (no seams or colours) never discloses the decomposition.
        <svg className="tangram-model" viewBox={`-.2 -.2 ${prep.w+.4} ${prep.h+.4}`} role="img" aria-label={puzzle.name}>
          {prep.slots.map(s => <polygon key={s.i} points={pts(s.poly)}/>)}
        </svg>
      }
      workspace={
        <div className="board-wrap" ref={wrap}>
          <svg ref={svg} className="board-svg tangram-board" viewBox={`0 0 ${B.w.toFixed(2)} ${B.h.toFixed(2)}`} role="img" aria-label={`タングラム ${puzzle.name}`}
            data-step={step} data-snap={snapRadius[q.level]}
            data-slots={JSON.stringify(prep.slots.map(s => ({ type: s.type, rot: s.rot, x: slotAt(s).x, y: slotAt(s).y, sym: prep.sym[s.type] })))}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}>
            <rect x={tray.x + 0.08} y={tray.y + 0.08} width={tray.w - 0.16} height={tray.h - 0.16} rx="0.35" className="tangram-tray"/>
            <g className="tangram-shadow" data-won={won || undefined}>
              {prep.slots.map(s => <polygon key={s.i} points={pts(s.poly.map(([x, y]) => [x + B.ox, y + B.oy]))}/>)}
            </g>
            {q.guide && !won && prep.slots.map(s => pieces.some(pc => pc.slot === s.i) ? null
              : <polygon key={'g' + s.i} points={pts(s.poly.map(([x, y]) => [x + B.ox, y + B.oy]))} className="tangram-guide" data-slot={s.i}/>)}
            {hint && <polygon points={pts(prep.slots[hint.slot].poly.map(([x, y]) => [x + B.ox, y + B.oy]))}
              className={'tangram-hint' + (hint.level >= 2 ? ' ghost' : '')} style={hint.level >= 2 ? { fill: tangramColors[hint.piece % tangramColors.length] } : undefined}
              data-level={hint.level}/>}
            {order.map(pc => <g key={pc.k} data-piece={pc.k} data-type={pc.type} data-rot={((pc.rot % 360) + 360) % 360} data-x={pc.x.toFixed(3)} data-y={pc.y.toFixed(3)}
              data-placed={pc.slot >= 0 || undefined}
              className={'tangram-piece' + (pc.slot >= 0 ? ' placed' : '') + (pc.k === selected ? ' selected' : '') + (pc.k === dragging ? ' dragging' : '')
                + (hint?.piece === pc.k ? ' hinted' : '') + (snapKey === pc.k ? ' snapped' : '')}
              style={{ transform: `translate(${pc.x}px, ${pc.y}px) rotate(${pc.rot}deg)` }}>
              <polygon points={pts(prep.canon[pc.type])} fill={tangramColors[pc.k % tangramColors.length]}/>
              {step > 0 && pc.slot < 0 && <text y="0.2" className="tangram-turn" style={{ transform: `rotate(${-pc.rot}deg)` }}>↻</text>}
            </g>)}
          </svg>
          {won && <span className="board-win" aria-hidden="true">{missionMark(puzzle.icon)}</span>}
        </div>
      }
    />
    <div className="mission-feedback" role="status">{won ? <Collected amount={bonus}/> : ''}</div>
  </section>;
}
