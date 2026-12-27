import {useEffect, useRef, useState} from 'react';
import {foundationLines, lines, numeralLines, quantityLines} from '../audio/lines';
import {sound} from '../audio/sound';
import type {CueLevel, QuantityPlan, QuantityResult, QuantitySupport} from '../learning/quantity';
import {HapticButton} from './HapticButton';

const indices = (n: number) => Array.from({length: n}, (_, i) => i);

export function NumeralCue({value, dots, rows = Math.ceil(value / 5)}: {value: number; dots: CueLevel; rows?: number}) {
  return <span className="numeral-cue" data-cue-level={dots}>
    <b>{value}</b>
    {dots > 0 && <MiniFrame value={value} rows={rows}/>}
  </span>;
}

function MiniFrame({value, rows = Math.ceil(value / 5)}: {value: number; rows?: number}) {
  return <span className="mini-five-frame" aria-hidden="true">
    {indices(rows * 5).map(i => <i key={i} data-dot={i < value || undefined}/>)}
  </span>;
}

type FrameProps = {
  value: number;
  order?: number[];
  onCount?: (index: number) => void;
  complete?: boolean;
  flash?: boolean;
  load?: {lit: number[]; rings: boolean; toggle: (index: number) => void};
};
export function FiveFrame({value, order = [], onCount, complete, flash, load}: FrameProps) {
  const groups = value > 10 ? [10, value - 10] : [load ? 10 : value];
  return <div className="five-frame" data-frame-total={complete || undefined} data-flash={flash || undefined}>
    {groups.map((size, group) => <div className="five-group" key={group} data-ten={value > 10 && size === 10 || undefined}
      data-five-band={!load && size > 5 || undefined}>
      {indices(Math.ceil(size / 5) * 5).map(i => {
        const index = group * 10 + i;
        const place = order.indexOf(index) + 1;
        const active = load ? load.lit.includes(index) : i < size;
        const core = <span className="frame-core" aria-hidden="true">{place || ''}</span>;
        if (load) return <HapticButton key={i} className="frame-cell" data-ring={load.rings && index < value || undefined}
          data-lit={active || undefined} selected={active} label={'コアの スイッチ ' + (index + 1)} onClick={() => load.toggle(index)}>{core}</HapticButton>;
        if (active && onCount) return <HapticButton key={i} className="frame-cell" data-core={index + 1} data-order={place || undefined}
          data-last-count={place > 0 && place === order.length || undefined} disabled={place > 0}
          label={place ? place + 'ばんめに かぞえた コア' : 'コアを かぞえる'} onClick={() => onCount(index)}>{core}</HapticButton>;
        return <span className="frame-cell" key={i} data-core={active ? index + 1 : undefined} aria-hidden="true">{active && core}</span>;
      })}
    </div>)}
  </div>;
}

type Props = {
  plan: QuantityPlan;
  reduced: boolean;
  voiceAllowed: boolean;
  firstChoice?: number;
  support?: QuantitySupport;
  onChoice?: (choice: number) => void;
  onSupport?: (support: QuantitySupport) => void;
  onSolve: (result: QuantityResult) => void;
};

export function QuantityMission(props: Props) {
  if (props.plan.task === 'load') return <LoadQuantity {...props}/>;
  return <ChooseQuantity {...props}/>;
}

function LoadQuantity({plan, reduced, onSolve, firstChoice, onChoice}: Props) {
  const {value, dots} = plan;
  const [lit, setLit] = useState<number[]>([]);
  const current = useRef<number[]>([]);
  const done = useRef(false);
  const repaired = useRef(firstChoice !== undefined);
  const [repair, setRepair] = useState(firstChoice !== undefined);
  const prompt = lines.load(value);
  const delta = value - lit.length;
  const message = repair && delta ? (delta > 0 ? lines.more(delta) : lines.fewer(-delta)) : prompt;
  useEffect(() => {sound.say(lines.counted(value, prompt));}, [value, prompt]);
  function launch() {
    if (done.current) return;
    const n = current.current.length;
    if (n !== value) {
      repaired.current = true;
      onChoice?.(n);
      setRepair(true);
      sound.say(n < value ? lines.more(value - n) : lines.fewer(n - value));
      return;
    }
    done.current = true;
    sound.say(foundationLines.exact);
    onSolve(repaired.current ? 'quantity-repaired' : 'quantity-loaded');
  }
  return <section className="quantity-panel energy-panel" data-quantity-task="load" data-energy-reduced={reduced || undefined}>
    <header className="energy-question">
      <h2 aria-live="polite">{message}</h2><Listen onClick={() => sound.say(message)}/>
    </header>
    <div className="quantity-board">
      <FiveFrame value={value} load={{lit, rings: dots > 0 || repair, toggle: i => {
        if (done.current) return;
        const slots = current.current;
        current.current = slots.includes(i) ? slots.filter(n => n !== i) : [...slots, i];
        setLit(current.current);
        sound.core(Math.max(1, current.current.length));
      }}}/>
    </div>
    <div className="energy-actions load-controls">
      <span role="status" className="load-readout">{lit.length} / {value}</span>
      <HapticButton className="energy-card quantity-launch" label="はっしゃ！" onClick={launch}>はっしゃ！</HapticButton>
    </div>
  </section>;
}

function Listen({onClick, disabled}: {onClick: () => void; disabled?: boolean}) {
  return <HapticButton className="energy-listen" label="きく" disabled={disabled} onClick={onClick}>🔊 きく</HapticButton>;
}


function ChooseQuantity({plan, reduced, voiceAllowed, firstChoice, support, onChoice, onSupport, onSolve}: Props) {
  const {value, choices, probe} = plan;
  const ear = probe === 'wordToObject' || probe === 'wordToNumber';
  const inverse = probe ? probe === 'numberToObject' || probe === 'wordToObject' : plan.task === 'pods';
  const [order, setOrder] = useState<number[]>([]);
  const counted = useRef<number[]>([]);
  const [wrong, setWrong] = useState(firstChoice !== value ? firstChoice : undefined);
  const [hint, setHint] = useState(support === 'hint');
  const [heard, setHeard] = useState(false);
  const [countFinishing, setCountFinishing] = useState(false);
  const [flash, setFlash] = useState(false);
  const [answering, setAnswering] = useState(false);
  const active = useRef(false);
  const done = useRef(false);
  const audioAttempt = useRef(0);
  const usedCount = useRef(support === 'counted');
  const assisted = useRef(support !== undefined);
  const mistaken = useRef(wrong !== undefined);
  const prompt = ear ? quantityLines.listenForNumber : inverse ? foundationLines.findQuantity : foundationLines.findNumeral;
  const spokenPrompt = inverse && !ear ? quantityLines.name(value) + ' ' + prompt : prompt;
  const fallback = hint || ear && !voiceAllowed;
  const repaired = wrong !== undefined;
  const help = fallback || repaired;
  const dots = help ? 2 : plan.dots;
  const rows = Math.ceil(Math.max(...choices, value) / 5);
  const complete = order.length === value;
  const message = repaired ? quantityLines.compare : complete ? quantityLines.total(value)
    : ear && fallback ? foundationLines.findQuantity : prompt;

  function showHelp() {
    assisted.current = true;
    setHint(true);
    onSupport?.('hint');
  }

  async function hear() {
    if (done.current) return;
    const attempt = ++audioAttempt.current;
    setHeard(false);
    const ok = await sound.playStory([prompt, quantityLines.name(value)]);
    if (!active.current || attempt !== audioAttempt.current) return;
    if (ok) setHeard(true);
    else showHelp();
  }

  useEffect(() => {
    active.current = true;
    sound.prefetch([...indices(value).map(i => quantityLines.count(i + 1)), quantityLines.total(value), quantityLines.group(value),
      ...(!inverse ? choices.map(n => n <= 10 ? numeralLines.wrong(n) : quantityLines.name(n)) : [])]);
    if (ear && voiceAllowed && !support && firstChoice === undefined) void hear();
    else if (!ear) sound.say(spokenPrompt);
    return () => {
      active.current = false;
      audioAttempt.current++;
      sound.cancelStory();
    };
  // The frozen lesson owns playback. Turning sound off exposes the visual fallback.
  }, []);
  useEffect(() => {
    if (!plan.flash || reduced) return;
    const timer = setTimeout(() => {if (!counted.current.length && !done.current) setFlash(true);}, 850);
    return () => clearTimeout(timer);
  }, [plan.flash, reduced]);

  async function count(index: number) {
    if (done.current || counted.current.includes(index)) return;
    if (!usedCount.current) onSupport?.('counted');
    usedCount.current = true;
    counted.current = [...counted.current, index];
    setOrder(counted.current);
    const n = counted.current.length;
    sound.say(quantityLines.count(n), n > 1);
    if (n === value) {
      setCountFinishing(true);
      await sound.sayChecked(quantityLines.total(value), true, true);
      if (active.current) setCountFinishing(false);
    }
  }

  async function choose(n: number) {
    if (done.current || countFinishing || (ear && !heard && !help) || n === wrong) return;
    onChoice?.(n);
    if (n !== value) {
      mistaken.current = true;
      if (!inverse) {
        setCountFinishing(true);
        await sound.playStory([n <= 10 ? numeralLines.wrong(n) : quantityLines.name(n)]);
        if (!active.current) return;
        setCountFinishing(false);
      }
      setWrong(n);
      sound.say(quantityLines.compare, true);
      return;
    }
    done.current = true;
    setAnswering(true);
    const result = mistaken.current ? 'quantity-repaired' : usedCount.current ? 'quantity-counted'
      : assisted.current || (ear && (!heard || !voiceAllowed)) ? 'quantity-practice'
      : dots > 0 ? 'quantity-match' : 'quantity-independent';
    const feedback = value > 5 ? quantityLines.group(value) : complete ? foundationLines.exact : quantityLines.total(value);
    await sound.sayChecked(feedback, true, true);
    if (active.current) onSolve(result);
  }

  return <section className="quantity-panel energy-panel" data-quantity-task={plan.task} data-probe={probe}
    data-energy-reduced={reduced || undefined}>
    <header className="energy-question">
      <h2 aria-live="polite">{message}</h2>
      <Listen disabled={countFinishing || (ear && !voiceAllowed)} onClick={() => {
        if (ear && !help) void hear();
        else sound.say(message === prompt ? spokenPrompt : message);
      }}/>
    </header>
    <div className="quantity-board" data-compare={repaired || undefined}>
      {ear && !help ? <span className="quantity-ear" aria-hidden="true">🔊</span>
        : inverse && !repaired || ear && !repaired ? <NumeralCue value={value} dots={dots} rows={rows}/>
        : <FiveFrame value={value} order={order} complete={complete} flash={flash}
          onCount={!countFinishing && (!probe || help) ? i => void count(i) : undefined}/>}
      {repaired && <span className="compare-choice"><NumeralCue value={wrong} dots={2} rows={rows}/></span>}
    </div>
    <div className="energy-actions quantity-choices">
      {choices.map(n => <HapticButton className="energy-card" key={n} data-quantity-choice={n}
        label={inverse ? 'ポッド ' + (choices.indexOf(n) + 1) : String(n)}
        disabled={answering || countFinishing || n === wrong || (ear && !heard && !help)}
        onClick={() => void choose(n)}>
        {inverse ? <MiniFrame value={n} rows={rows}/> : <NumeralCue value={n} dots={dots} rows={rows}/>}
      </HapticButton>)}
      {probe && !help && <HapticButton className="energy-listen quantity-help" onClick={showHelp}>ヒント</HapticButton>}
    </div>
  </section>;
}
