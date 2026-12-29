import {LessonListen} from './LessonListen';
import { PlayCue } from './PlayCue';
import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import { sound } from '../audio/sound';
import { composeCopy, isComposeAnswer, type ComposePair, type ComposeQuestion } from '../learning/compose';
import { HapticButton } from './HapticButton';
import '../compose.css';

type Props = {
  question: ComposeQuestion;
  onSolve: (first: boolean, charge: 1 | 2 | 4) => void;
  onMiss: () => void;
  voiceAllowed: boolean;
  reduced?: boolean;
  /** An earlier hint or miss for this round has already been persisted. */
  assisted?: boolean;
  compareFrames?: boolean;
  onFirstAssist?: () => void;
};

// Orthodox pips, not a number string or random scattering. Adjacent groups sit
// on separate cards so a child can recognize familiar chunks at a glance.
const pips: readonly (readonly number[])[] = [
  [], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8],
  [0, 2, 3, 4, 5, 6, 8], [0, 1, 2, 3, 5, 6, 7, 8], [0, 1, 2, 3, 4, 5, 6, 7, 8],
];
function PipGroup({ count, side, train = false, numeral = false, compact = false }: {
  count: number; side: 0 | 1; train?: boolean; numeral?: boolean; compact?: boolean;
}) {
  return <span className={train ? 'compose-group compose-cars' : 'compose-group compose-cores'}
    data-compose-group={side} data-compose-count={count}
    aria-hidden={compact || undefined}
    role={compact ? undefined : 'img'}
    aria-label={compact ? undefined : (train ? count + ' だいの しゃりょう' : count + ' こ の コア')}>
    {train ? <span className="compose-car-row" aria-hidden="true">
      {Array.from({ length: count }, (_, n) => <i className="compose-car" key={n}
        data-cab={side === 0 && n === 0 || undefined}><i/></i>)}
    </span> : <span className="compose-pips" aria-hidden="true" data-pips={count}>
      {(pips[count] ?? []).map(cell => <i key={cell}
        style={{ gridArea: (1 + Math.floor(cell / 3)) + ' / ' + (1 + cell % 3) }}/>)}
    </span>}
    {numeral && <strong aria-hidden="true">{count}</strong>}
  </span>;
}

function Garage({ count, side, open }: { count: number; side: 0 | 1; open: boolean }) {
  return <span className="compose-garage" data-compose-garage={open ? 'open' : 'closed'}
    data-compose-side={side}>
    <span className="compose-garage-roof" aria-hidden="true"/>
    <span className="compose-garage-opening">
      {open ? <PipGroup count={count} side={side} numeral/> :
        <span className="compose-shutter" data-compose-group={side} role="img" aria-label="しまった しゃこ">?</span>}
    </span>
  </span>;
}

function PairOption({ pair, showTotal }: { pair: ComposePair; showTotal: boolean }) {
  return <span className="compose-choice-pair" aria-hidden="true">
    <span className="compose-choice-icons">
      <PipGroup count={pair[0]} side={0} compact/><PipGroup count={pair[1]} side={1} compact/>
    </span>
    <span className="compose-choice-equation">{pair[0]} + {pair[1]}{showTotal && ' = ' + (pair[0] + pair[1])}</span>
  </span>;
}

export function ComposeMission(props: Props) {
  return <ComposeRound key={props.question.id} {...props}/>;
}

function ComposeRound({ question: q, onSolve, onMiss, voiceAllowed, reduced, assisted, compareFrames, onFirstAssist }: Props) {
  const title = useId();
  const gate = useAnswerScaffold();
  const [hinted, setHinted] = useState(false);
  const [incorrect, setIncorrect] = useState<readonly number[]>([]);
  const [selected, setSelected] = useState(-1);
  const [phase, setPhase] = useState<'choose' | 'revealed' | 'done'>('choose');
  const [feedback, setFeedback] = useState('');
  const [revealReady, setRevealReady] = useState(false);
  const assistanceRecorded = useRef(!!assisted);
  const attempted = useRef(new Set<number>());
  const win = useRef<{ first: boolean; charge: 1 | 2 } | undefined>(undefined);
  const finished = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const nextButton = useRef<HTMLDivElement>(null);
  const latestOnSolve = useRef(onSolve);
  latestOnSolve.current = onSolve;

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (phase === 'revealed' && revealReady) nextButton.current?.querySelector<HTMLElement>('input,button')?.focus({ preventScroll: true });
  }, [phase, revealReady]);

  function speak(line: string) {
    if (voiceAllowed) sound.say(line);
  }
  function noteAssistance() {
    if (assistanceRecorded.current) return;
    assistanceRecorded.current = true;
    onFirstAssist?.();
  }
  function showHint() {
    if (win.current) return;
    gate.support();
    noteAssistance();
    setHinted(true);
    setFeedback(composeCopy.hint[q.level]);
    sound.effect('hint');
    speak(composeCopy.hint[q.level]);
  }
  function finish() {
    if (finished.current || !win.current) return;
    finished.current = true;
    setPhase('done');
    latestOnSolve.current(win.current.first, win.current.charge);
  }
  function choose(i: number) {
    if (win.current || !gate.canAnswer() || (!gate.active && attempted.current.has(i))) return;
    const choice = q.choices[i];
    if (!isComposeAnswer(q, choice)) {
      gate.wrong();
      attempted.current.add(i);
      setIncorrect([...attempted.current]);
      noteAssistance();
      onMiss();
      setFeedback(composeCopy.retry);
      sound.effect('hint');
      speak(composeCopy.retry);
      return;
    }
    const first = !assisted && !assistanceRecorded.current && !(q.level===4&&compareFrames);
    gate.finish();
    win.current = { first, charge: first && !gate.assisted ? 2 : 1 };
    setSelected(i);
    const preferStill = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (q.level === 3) {
      setPhase('revealed');
      setFeedback(composeCopy.garage);
      sound.effect('equip');
      speak(composeCopy.garage);
      timer.current = setTimeout(() => setRevealReady(true), reduced || preferStill ? 90 : 300);
    } else {
      setPhase('done');
      setFeedback(composeCopy.success);
      sound.effect('connect');
      speak(composeCopy.success);
      timer.current = setTimeout(finish, reduced || preferStill ? 90 : 330);
    }
  }

  const train = q.level === 1;
  const disclosed = phase !== 'choose';
  const original = q.level === 4;
  const movement = reduced ? 'still' : undefined;
  const totalShown = q.level >= 3;
  const showFrames=original&&(hinted||compareFrames)&&!disclosed;
  const filledFrame=(pair:readonly [number, number])=><span className="compose-ten" role="img"
    aria-label={pair[0]+' と '+pair[1]+'、'+(pair[0]+pair[1])+'こ'}>
    {Array.from({length:Math.max(q.total,pair[0]+pair[1])},(_,i)=>
      <i key={i} data-fill={i<pair[0]?'first':i<pair[0]+pair[1]?'second':undefined}/>)}
  </span>;

  return <section className="compose-mission" data-compose="" data-compose-level={q.level}
    data-compose-phase={phase} data-compose-observing={gate.locked&&!disclosed||undefined} data-compose-visual={q.visual} data-compose-motion={movement} aria-labelledby={title}>
    <header className="compose-question">
      <span aria-hidden="true">{train ? '🚃' : q.level === 3 ? '🏠' : '◈'}</span>
      <h1 id={title}>{original?'あわせて おなじ かずは？':q.prompt}</h1>
    </header>
    <div className="compose-scene" data-compose-total={totalShown ? q.total : undefined}
      data-compose-track={train || undefined}>
      {totalShown && <div className="compose-total">
        ぜんぶで <b>{q.total}</b> こ
      </div>}
      <div className="compose-scene-groups" data-compose-hint={hinted || (!disclosed && gate.guide === 2) || undefined}>
        {([0, 1] as const).map(side => <Fragment key={side}>
          {original&&side===1&&<b className="compose-plus" aria-hidden="true">＋</b>}
          {q.level === 3 && q.hidden === side
          ? <Garage side={side} count={q.parts[side]} open={disclosed}/>
          : <PipGroup side={side} count={q.parts[side]} train={train}
            numeral={hinted || disclosed || q.level >= 3}/>}</Fragment>)}
      </div>
      {showFrames&&filledFrame(q.parts)}
      {q.level === 3 && disclosed
        ? <p className="compose-result" role="status">{q.parts[0]} + {q.parts[1]} = {q.total}</p>
        : q.level === 3 && (hinted || gate.guide > 0)
          ? <div className="compose-spaces" role="img" aria-label={'ぜんぶで ' + q.total + ' こ。あいている ところを かぞえよう'}>
            {Array.from({ length: q.total }, (_, i) =>
              <i key={i} data-space={i < q.parts[q.hidden === 0 ? 1 : 0] ? 'filled' : 'empty'}/>)}
          </div> : null}
    </div>
    <div className="compose-controls">
      {q.level === 3 && disclosed
        ? <div ref={nextButton} data-compose-continue="">
          <HapticButton className="compose-next" label="つぎへ" disabled={phase === 'done' || !revealReady} onClick={() => {
            if (revealReady) finish();
          }}><PlayCue name="next"/></HapticButton>
        </div>
        : <div className="compose-options" role="group" aria-label={original ? 'わけかたを えらぶ' : 'こたえを えらぶ'}>
          {gate.order(q.choices.map((choice,i) => ({choice,i}))).map(({choice,i}) => {
            const numeric = typeof choice === 'number';
            const label = numeric ? String(choice) : choice[0] + ' と ' + choice[1] + (!gate.active && hinted ? 'で ' + (choice[0] + choice[1]) : '');
            return <div key={i} data-compose-option={i} data-compose-value={numeric ? choice : choice.join('+')}
              data-compose-wrong={!gate.active && incorrect.includes(i) || undefined} data-compose-selected={selected === i || undefined}>
              <HapticButton className="compose-option" label={label}
                disabled={gate.locked || disclosed || (!gate.active && incorrect.includes(i))} onClick={() => choose(i)}>
                {numeric ? <b>{choice}</b> : showFrames ? <>
                  {filledFrame(choice)}<b className="compose-choice-equation">{choice[0]} + {choice[1]}</b>
                </> : <PairOption pair={choice} showTotal={!gate.active && hinted}/>}
              </HapticButton>
            </div>;
          })}
        </div>}
      <p className="compose-feedback" role="status">{feedback}</p>
      {!disclosed && <div className="compose-tools">
        <LessonListen className="compose-resay" voiceAllowed={voiceAllowed} caption={q.prompt} onReplay={() => speak(q.voice)}/>
        <HapticButton className="compose-hint" label="ヒント" onClick={showHint}><PlayCue name="hint"/> ヒント</HapticButton>
      </div>}
    </div>
  </section>;
}
