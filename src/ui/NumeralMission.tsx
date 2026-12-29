import {LessonListen} from './LessonListen';
import {useEffect, useRef, useState} from 'react';
import {numeralLines, quantityLines} from '../audio/lines';
import {sound} from '../audio/sound';
import type {NumeralPlan, NumeralResult} from '../learning/numeralFoundation';
import {HapticButton as Tap} from './HapticButton';
import {NumeralCue} from './QuantityMission';
import './NumeralMission.css';

type Props = {
  plan: NumeralPlan;
  voiceAllowed: boolean;
  reduced: boolean;
  firstChoice?: number;
  hinted?: boolean;
  onChoice?: (choice: number) => void;
  onHint?: () => void;
  onSolve: (result: NumeralResult) => void;
};
const rail = Array.from({length: 10}, (_, i) => i + 1);

export function NumeralMission({plan, voiceAllowed, reduced, firstChoice, hinted, onChoice, onHint, onSolve}: Props) {
  const {digit, level, choices} = plan;
  const restoredWrong = firstChoice === digit ? undefined : firstChoice;
  const [selected, select] = useState<number>();
  const [wrong, setWrong] = useState(restoredWrong);
  const [guide, setGuide] = useState(false);
  const [help, setHelp] = useState(!!hinted);
  const [busy, setBusy] = useState(level > 0);
  const [heard, setHeard] = useState(false);
  const [lamp, setLamp] = useState<number>();
  const [won, setWon] = useState(false);
  const active = useRef(false);
  const done = useRef(false);
  const helped = useRef(!!hinted || firstChoice !== undefined);
  const unavailable = !voiceAllowed || !heard;
  const message = won ? numeralLines.feedback(digit) : guide ? numeralLines.guide(digit) :
    wrong !== undefined ? numeralLines.wrong(wrong) : level === 0 ? numeralLines.explore
    : level === 1 ? numeralLines.touch : quantityLines.listenForNumber;

  async function hear() {
    setBusy(true);
    const intro = level === 1 ? numeralLines.touch : quantityLines.listenForNumber;
    const ok = voiceAllowed && await sound.playStory([intro, quantityLines.name(digit)]);
    if (!active.current) return;
    setHeard(ok);
    setGuide(!ok);
    if (!ok) setHelp(true);
    setBusy(false);
  }

  async function repair(n: number) {
    setBusy(true);
    setWrong(n);
    setGuide(false);
    await sound.playStory([numeralLines.wrong(n)]);
    if (!active.current) return;
    setGuide(true);
    await sound.playStory([numeralLines.guide(digit)]);
    if (active.current) setBusy(false);
  }

  useEffect(() => {
    active.current = true;
    sound.prefetch([quantityLines.name(digit), numeralLines.feedback(digit), numeralLines.guide(digit),
      ...choices.flatMap(n => [quantityLines.name(n), numeralLines.wrong(n)])]);
    if (restoredWrong !== undefined) void repair(restoredWrong);
    else if (level > 0) void hear();
    else if (voiceAllowed) sound.say(numeralLines.explore);
    return () => { active.current = false; sound.cancelStory(); };
  // Each mounted mission owns its frozen plan, including any restored answer.
  }, [voiceAllowed]);

  async function showHint() {
    helped.current = true;
    setHelp(true);
    setGuide(true);
    onHint?.();
    setBusy(true);
    const path = digit >= 5 ? rail.slice(4, digit) : digit === 0 ? [0] : rail.slice(0, digit);
    for (const n of path) {
      setLamp(n);
      await sound.playStory([quantityLines.name(n)]);
      if (!active.current) return;
    }
    setBusy(false);
  }

  async function choose(n: number) {
    if (busy || done.current || (guide && n !== digit)) return;
    if (level === 1 && selected !== n && !guide) {
      if (n !== digit) { helped.current = true; onHint?.(); }
      select(n);
      sound.say(quantityLines.name(n));
      return;
    }
    if (level > 0) onChoice?.(n);
    if (n !== digit) {
      helped.current = true;
      await repair(n);
      return;
    }
    done.current = true;
    setWon(true);
    setBusy(true);
    const name = quantityLines.name(digit);
    const ok = voiceAllowed && await sound.playStory(level === 0 && digit > 5
      ? [name, numeralLines.feedback(digit)] : [numeralLines.feedback(digit)]);
    // Leave the frame visible even when playback is unavailable.
    if (!ok) await new Promise(resolve => setTimeout(resolve, 650));
    if (!active.current) return;
    onSolve(level === 0 ? ok ? 'numeral-explored' : 'numeral-unavailable' :
      unavailable ? 'numeral-unavailable' : helped.current ? 'numeral-supported' : 'numeral-independent');
  }

  return <section className="energy-panel numeral-panel" data-numeral-level={level}
    data-energy-reduced={reduced || undefined} data-numeral-won={won || undefined}>
    <header className="energy-question">
      <h2 aria-live="polite">{message}</h2>
      <LessonListen className="energy-listen" voiceAllowed={voiceAllowed} caption={message}
        disabled={busy || won || wrong !== undefined}
        onReplay={()=>{if(level===0) sound.say(quantityLines.name(digit)); else void hear();}}/>
    </header>
    <div className="numeral-choices">
      {(level === 0 ? [digit] : choices).map(n => <Tap className="energy-card numeral-tile" key={n}
        label={String(n)} data-numeral-choice={n} data-numeral-wrong={!won && n === wrong && !guide || undefined}
        data-numeral-guide={n === digit && (guide || won) || undefined}
        selected={!won && selected === n} disabled={busy || won || (guide && n !== digit)}
        onClick={() => void choose(n)}>
        {n}
      </Tap>)}
    </div>
    <div className="numeral-followup">
      {won || level===0 ? <div className="numeral-frame" data-explore={level===0&&!won||undefined} role="img" aria-label={digit + 'この コア'}>
        <NumeralCue value={digit} dots={2} rows={digit === 0 || digit > 5 ? 2 : 1}/>
      </div> : (level === 1 || help || wrong !== undefined) && <div className="numeral-rail" aria-label="かぞえレール">
        {digit === 0 && <span className="numeral-zero" data-numeral-lamp={lamp === 0 || undefined}>0</span>}
        <div>{rail.map(n => <span key={n} data-numeral-lamp={lamp === n || undefined}>{n}</span>)}</div>
      </div>}
      {level > 0 && !won && wrong === undefined && <Tap className="energy-listen"
        disabled={busy} onClick={() => void showHint()}>ヒント</Tap>}
    </div>
  </section>;
}
