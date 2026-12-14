// ⚡ ひかりメモリー inside the battle. Panels cannot be tapped while they flash
// (data-phase="show"); after "ひかった ところを おしてね！" they can (data-phase="input").
// A wrong panel costs nothing that was found: the same flash comes again, slower,
// and from the second miss the panels still to find glow. 🔊 shows it again too,
// but then the clear is no longer a one-look full charge.
import { useEffect, useRef, useState } from 'react';
import { answerEnergy } from '../learning/fullCharge';
import { sound } from '../audio/sound';
import { carColors } from '../learning/patterns';
import { memoryTap, slowFactor, type MemoryQuestion } from '../learning/memory';
import { HapticButton } from './HapticButton';

type Props = {
  question: MemoryQuestion;
  onSolve: (first: boolean, energy: 1 | 2 | 4) => void;
  onMiss: () => void;
  reduced: boolean;
};
/** Time for "よく みててね！" before the first flash. */
export const watchDelay = 1400;

export function MemoryMission({ question: q, onSolve, onMiss, reduced }: Props) {
  const [phase, setPhase] = useState<'show' | 'input'>('show');
  const [lit, setLit] = useState<number[]>([]);
  const [found, setFound] = useState<number[]>([]);
  const [bad, setBad] = useState<number>();
  const [misses, setMisses] = useState(0);
  const [bonus, setBonus] = useState(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const foundRef = useRef<number[]>([]);
  const done = useRef(false);
  const replays = useRef(0);
  const readyAt = useRef(0);
  const solved = bonus > 0;

  const after = (ms: number, fn: () => void) => {
    const timer = setTimeout(() => { timers.current.delete(timer); fn(); }, ms);
    timers.current.add(timer);
  };
  const clear = () => { for (const timer of timers.current) clearTimeout(timer); timers.current.clear(); };
  useEffect(() => clear, []);

  function open(sayGo: boolean) {
    setLit([]);
    setBad(undefined);
    setPhase('input');
    readyAt.current = performance.now();
    if (sayGo) sound.say(q.go);
  }
  /** Shows the panels (again). Heard questions have nothing to show: the voice is the question. */
  function flash(slow: boolean, wait: number) {
    clear();
    setPhase('show');
    setLit([]);
    if (!q.flashMs) {
      after(wait, () => open(false));
      return;
    }
    const duration = q.flashMs * (slow ? slowFactor : 1);
    if (q.ordered) {
      q.lit.forEach((panel, k) => {
        const at = wait + k * (duration + 250);
        after(at, () => { setLit([panel]); sound.effect('spark'); });
        after(at + duration, () => setLit([]));
      });
      after(wait + q.lit.length * (duration + 250), () => open(true));
    } else {
      after(wait, () => { setLit(q.lit); sound.effect('spark'); });
      after(wait + duration, () => open(true));
    }
  }
  useEffect(() => {
    flash(false, q.flashMs ? watchDelay : 1200);
  }, []);

  function tap(panel: number) {
    if (phase !== 'input' || done.current) return;
    if (memoryTap(q, foundRef.current, panel)) {
      const next = [...foundRef.current, panel];
      foundRef.current = next;
      setFound(next);
      sound.effect('connect');
      if (next.length < q.lit.length) return;
      done.current = true;
      const first = misses === 0;
      const energy = answerEnergy(q, first, performance.now() - readyAt.current, replays.current);
      setBonus(energy);
      sound.effect('bigclank');
      if (first) sound.effect(energy === 4 ? 'fullCharge' : 'fanfare');
      sound.say(q.win);
      onSolve(first, energy);
      return;
    }
    if (foundRef.current.includes(panel)) return;
    setMisses(n => n + 1);
    setBad(panel);
    onMiss();
    sound.effect('hint');
    sound.say(q.hint);
    // The same panels again, a little slower, once "もういちど ひかるよ！" has been said.
    flash(true, q.flashMs ? 1500 : 2600);
  }

  function replay() {
    if (phase !== 'input' || solved) return;
    replays.current++;
    sound.say(q.voice);
    flash(false, q.flashMs ? watchDelay : 1800);
  }

  // From the second miss, what is still to find glows (only the next one when the order matters).
  const glowing = misses >= 2 && phase === 'input' && !solved
    ? q.ordered ? [q.lit[found.length]] : q.lit.filter(panel => !found.includes(panel)) : [];
  return <section className={`mission brain-mission mission-memory scan-mission ${solved ? 'is-solved' : ''}`} data-screen="memory"
    data-task={q.task} data-level={q.level} data-phase={phase} data-hint={Math.min(misses, 2) || undefined} data-reduced={reduced || undefined}>
    <div className="mission-body">
      <div className="mission-main">
        <div className="question-bar"><h1>⚡ ？</h1></div>
        <div className="brain-stage memory-stage" data-phase={phase}>
          <span className="memory-barrier" aria-hidden="true">{solved ? '✨' : '🛡️'}</span>
          <b className="memory-signal" aria-hidden="true">{phase === 'show' ? '👀' : solved ? '⭐' : '👆'}</b>
          <span className="memory-dots" aria-hidden="true">{q.lit.map((_, i) => <i key={i} data-on={i < found.length || undefined}/>)}</span>
        </div>
      </div>
      <div className="mission-controls">
        <div className={`memory-grid g${q.grid}`} data-ready={phase === 'input' || undefined}>
          {Array.from({ length: q.grid }, (_, panel) => {
            const order = q.lit.indexOf(panel);
            const got = found.includes(panel);
            const color = q.colors?.[panel];
            return <HapticButton key={panel} label={`パネル ${panel + 1}`}
              className={`memory-panel ${lit.includes(panel) ? 'lit' : ''} ${got ? 'got' : ''} ${glowing.includes(panel) ? 'glow' : ''} ${bad === panel ? 'bad' : ''} ${color ? 'c-' + color : ''}`}
              disabled={phase !== 'input' || solved || got} onClick={() => tap(panel)}>
              <span className="memory-face" data-correct={order >= 0 || undefined} data-order={order >= 0 ? order + 1 : undefined}>
                {color ? <b>{carColors[color].mark}</b> : got && q.ordered ? <b>{found.indexOf(panel) + 1}</b> : null}
              </span>
            </HapticButton>;
          })}
        </div>
        <div className="mission-feedback" role="status">{solved ? `⭐ +${bonus}` : misses ? '👀' : ''}</div>
      </div>
      <div className="mission-tools">
        <HapticButton className="replay full" label="きく" disabled={phase !== 'input' || solved} onClick={replay}>🔊</HapticButton>
      </div>
    </div>
  </section>;
}
