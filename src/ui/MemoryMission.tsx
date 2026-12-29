import {LessonListen} from './LessonListen';
import { Collected } from './PlayCue';
// ⚡ ひかりメモリー inside the battle. Panels cannot be tapped while they flash
// (data-phase="show"); after "ひかった ところを おしてね！" they can (data-phase="input").
// v9: the exposure belongs to the current variant. A replay remains available;
// an incomplete audio presentation goes to visible, unscored practice.
// v6.6: a badge per task (👀 / 👂 / 1→2→3), a 3・2・1 count before the flash, and for the
// listening task the two colour chips flash for two seconds after the voice, then hide.
import { useEffect, useRef, useState } from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import { answerEnergy } from '../learning/fullCharge';
import { sound } from '../audio/sound';
import { carColors } from '../learning/patterns';
import { memoryTap, slowFactor, type MemoryQuestion } from '../learning/memory';
import { HapticButton } from './HapticButton';
import { QBadge } from './QBadge';

type Props = {
  question: MemoryQuestion;
  onSolve: (first: boolean, energy: 1 | 2 | 4) => void;
  onMiss: () => void;
  reduced: boolean;
};
/** Time for "よく みててね！" before the first flash (shown as 3・2・1). */
export const watchDelay = 1400;
/** きいて おぼえる: the colour chips show this long after the voice, then hide. */
export const chipMs = 2000;

export function MemoryMission({ question: q, onSolve, onMiss, reduced }: Props) {
  const gate = useAnswerScaffold();
  const showing = useRef(true);
  const playback = useRef(0);
  const [fallback,setFallback] = useState(false);
  const [phase, setPhase] = useState<'show' | 'input'>('show');
  const [lit, setLit] = useState<number[]>([]);
  const [found, setFound] = useState<number[]>([]);
  const [bad, setBad] = useState<number>();
  const [misses, setMisses] = useState(0);
  const [bonus, setBonus] = useState(0);
  const [count, setCount] = useState(0);
  const [chips, setChips] = useState(false);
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

  function open(sayGo: boolean) {
    showing.current = false;
    gate.busy(false);
    setLit([]);
    setCount(0);
    setChips(false);
    setBad(undefined);
    setPhase('input');
    readyAt.current = performance.now();
    if (sayGo) sound.say(q.go);
  }
  /** Shows the panels (again). Heard questions have nothing to show: the voice is the question. */
  function flash(slow: boolean, wait: number) {
    clear();
    showing.current = true;
    gate.busy(true);
    setPhase('show');
    setLit([]);
    setChips(false);
    if (!q.flashMs) {
      if (gate.active) {
        const seq = ++playback.current;
        const complete = (heard:boolean)=>{
          if (seq!==playback.current) return;
          if (heard) return open(false);
          // Muted or interrupted: teach the visual sequence without creating
          // evidence of a listening success, even after a retry or reload.
          gate.practice();
          setFallback(true);
          setChips(true);
          after(chipMs,()=>open(false));
        };
        void sound.playStory([q.voice]).then(complete,()=>complete(false));
        return;
      }
      // Legacy sessions: the voice first, then both chips for a moment.
      after(wait, () => setChips(true));
      after(wait + chipMs, () => open(false));
      return;
    }
    // 3・2・1 while "よく みててね！" is said.
    setCount(3);
    after(wait / 3, () => setCount(2));
    after(wait * 2 / 3, () => setCount(1));
    after(wait, () => setCount(0));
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
    if (gate.hinting) return;
    flash(!!gate.misses, q.flashMs ? watchDelay : 1500);
    return ()=>{
      clear();
      playback.current++;
      if (gate.active && !q.flashMs && showing.current) sound.cancelStory();
      gate.busy(false);
    };
  }, [gate.revision,gate.hinting]);

  function tap(panel: number) {
    if (phase !== 'input' || showing.current || done.current || !gate.canAnswer()) return;
    if (memoryTap(q, foundRef.current, panel)) {
      const next = [...foundRef.current, panel];
      foundRef.current = next;
      setFound(next);
      sound.effect('connect');
      if (next.length < q.lit.length) return;
      done.current = true;
      gate.finish();
      const first = misses === 0 && (!gate.active || (!replays.current && !fallback && !gate.practiceOnly));
      const energy = answerEnergy(q, first && !gate.assisted, performance.now() - readyAt.current, replays.current);
      setBonus(energy);
      sound.effect('bigclank');
      if (first && !gate.assisted) sound.effect(energy === 4 ? 'fullCharge' : 'fanfare');
      sound.say(q.win);
      onSolve(first, energy);
      return;
    }
    if (foundRef.current.includes(panel)) return;
    gate.wrong();
    setMisses(n => n + 1);
    if (!gate.active) setBad(panel);
    onMiss();
    sound.effect('hint');
    if (gate.active) return;
    sound.say(q.hint);
    // The same panels again, a little slower, once "もういちど ひかるよ！" has been said.
    flash(true, q.flashMs ? 1500 : 2600);
  }

  function replay() {
    if (phase !== 'input' || showing.current || solved || gate.hinting) return;
    gate.support();
    replays.current++;
    if (!gate.active || q.flashMs) sound.say(q.voice);
    flash(false, q.flashMs ? watchDelay : 1800);
  }

  // From the second miss, what is still to find glows (only the next one when the order matters).
  const glowing = !gate.active && misses >= 2 && phase === 'input' && !solved
    ? q.ordered ? [q.lit[found.length]] : q.lit.filter(panel => !found.includes(panel)) : [];
  return <section className={`mission brain-mission mission-memory scan-mission ${solved ? 'is-solved' : ''}`} data-screen="memory"
    data-task={q.task} data-level={q.level} data-phase={phase} data-hint={Math.min(misses, 2) || undefined} data-reduced={reduced || undefined}>
    <div className="mission-body">
      <div className="mission-controls">
        <div className="question-bar"><QBadge badge={q.badge}/></div>
        <div className="brain-stage memory-stage" data-phase={phase}>
          <span className="memory-barrier" aria-hidden="true">{solved ? '✨' : '🛡️'}</span>
          <b className="memory-signal" aria-hidden="true">{phase === 'show' ? (q.task === 'heard' ? '👂' : '👀') : solved ? '⭐' : '👆'}</b>
          {count > 0 && <b className="memory-count" key={count} aria-hidden="true">{count}</b>}
          {chips && q.colors && <span className="memory-chips" aria-label="きこえた いろ">
            {q.lit.map(panel => <i key={panel} className={'memory-chip c-' + q.colors![panel]}>{carColors[q.colors![panel]].mark}</i>)}
          </span>}
          {!count && !chips && <span className="memory-dots" aria-hidden="true">{q.lit.map((_, i) => <i key={i} data-on={i < found.length || undefined}/>)}</span>}
        </div>
        <div className={`memory-grid g${q.grid}`} data-ready={phase === 'input' || undefined}>
          {Array.from({ length: q.grid }, (_, panel) => {
            const order = q.lit.indexOf(panel);
            const got = found.includes(panel);
            const color = q.colors?.[panel];
            return <HapticButton key={panel} label={`パネル ${panel + 1}`}
              className={`memory-panel ${lit.includes(panel) ? 'lit' : ''} ${got ? 'got' : ''} ${glowing.includes(panel) ? 'glow' : ''} ${bad === panel ? 'bad' : ''} ${color ? 'c-' + color : ''}`}
              disabled={phase !== 'input' || gate.locked || solved || got} onClick={() => tap(panel)}>
              <span className="memory-face" data-correct={order >= 0 || undefined} data-order={order >= 0 ? order + 1 : undefined}>
                {color ? <b>{carColors[color].mark}</b> : got && q.ordered ? <b>{found.indexOf(panel) + 1}</b> : null}
              </span>
            </HapticButton>;
          })}
        </div>
        <div className="mission-feedback" role="status">{solved ? <Collected amount={bonus}/> : fallback ? '👀 みて れんしゅう' : misses ? '👀' : ''}</div>
      </div>
      <div className="mission-tools">
        <LessonListen className="replay full" visualReplay={fallback} label={fallback?"もういちど みる":"きく"} disabled={phase!=='input'||gate.hinting||solved} onReplay={replay}/>
      </div>
    </div>
  </section>;
}
