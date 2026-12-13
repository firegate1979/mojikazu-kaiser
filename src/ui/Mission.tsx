import { useEffect, useRef, useState } from 'react';
import { sound } from '../audio/sound';
import { connectCar, frame, loadCore, numberFeedback, picture, type Question } from '../learning/curriculum';
import { HapticButton } from './HapticButton';
import { TracePad } from './TracePad';

const taskNames = {
  count: 'コアを みつけよう', pods: 'ポッドを えらぼう', load: 'コアを いれよう',
  read: 'もじ キャッチ', word: 'ことば れんけつ', trace: 'レーザー なぞり',
};

function Frame({ value, hint = false, skin = 'belt' }: {
  value: number; hint?: boolean; skin?: 'belt' | 'bit' | 'train';
}) {
  return <div className={`frame frame-${skin} ${hint ? 'frame-hint' : ''}`} aria-hidden="true">
    {frame(value).map((count, row) => <div className={`core-row row-${row}`} key={row} data-lit={count}>
      {Array.from({ length: 5 }, (_, index) => <i key={index} className={index < count ? 'filled' : ''} />)}
    </div>)}
  </div>;
}

type Props = {
  question: Question; index: number; onSolve: (first: boolean) => void;
  next: () => void; voiceAllowed: boolean;
};

export function Mission({ question: q, index, onSolve, next, voiceAllowed }: Props) {
  const miss = useRef(false);
  const done = useRef(false);
  const value = useRef(0);
  const [locked, setLocked] = useState(true);
  const [answer, setAnswer] = useState(false);
  const [progress, setProgress] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string[]>([]);
  const [bonus, setBonus] = useState(false);
  const [traceAttempt, setTraceAttempt] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setLocked(false), 400);
    return () => clearTimeout(timer);
  }, []);

  const feedback = q.kind === 'count' || q.kind === 'pods' || q.kind === 'load'
    ? numberFeedback(q.value)
    : q.kind === 'word' ? `${[...q.value].join('・')}！ シンカトレイン、はっしん！`
      : q.kind === 'trace' ? `ピカーン！ 「${q.value}」の ビームパーツ かんせい！`
        : `「${q.value}」を キャッチ！`;

  function solve() {
    if (done.current) return;
    done.current = true;
    setBonus(!miss.current);
    setAnswer(true);
    setHint(null);
    sound.effect(q.kind === 'word' ? 'combine' : 'spark');
    sound.say(`${feedback} ${miss.current ? 'やったね！' : 'イッパツ ボーナス！'}`);
    onSolve(!miss.current);
  }

  function retry(message: string, choice?: string) {
    miss.current = true;
    setHint(message);
    if (choice !== undefined) setWrong(previous => [...previous, choice]);
    sound.effect('hint');
    sound.say(message);
  }

  function choose(choice: number | string) {
    if (locked || done.current) return;
    if (q.kind === 'word') {
      const position = connectCar(q.value, value.current, String(choice));
      if (position === value.current) {
        retry(`つぎは「${q.value[position]}」だよ！`, String(choice));
        return;
      }
      value.current = position;
      setProgress(position);
      setWrong([]);
      setHint(null);
      if (position === q.value.length) solve();
      else sound.effect('connect');
      return;
    }
    if (choice === q.value) solve();
    else {
      const message = q.kind === 'count' || q.kind === 'pods'
        ? q.value > 5 ? `おしい！ うえは 5こ、したは ${q.value - 5}こ だよ！` : 'おしい！ ひかる コアを もういちど みよう！'
        : `おしい！「${q.value}」を さがそう！`;
      retry(message, String(choice));
    }
  }

  function load(amount: 1 | 5) {
    if (q.kind !== 'load' || locked || done.current) return;
    const nextValue = loadCore(value.current, amount, q.value);
    if (nextValue === value.current) {
      retry('いっぱいに なりそう！ あと 1こ ずつ いれよう！');
      return;
    }
    value.current = nextValue;
    setProgress(nextValue);
    setHint(null);
    sound.effect(amount === 5 ? 'pack' : 'charge');
    if (nextValue === q.value) solve();
  }

  const inactive = locked || answer;
  return <section className={`mission mission-${q.kind} ${answer ? 'is-solved' : ''}`} data-screen={q.kind}>
    <div className="mission-heading">
      <div className="eyeline">{taskNames[q.kind]}</div>
      <div className="lamps" aria-label={`${index + 1} / 4`}>{Array.from({ length: 4 }, (_, i) =>
        <i key={i} className={i < index || (answer && i === index) ? 'lit' : i === index ? 'current' : ''} />)}</div>
    </div>
    <div className="mission-body">
      <div className="mission-main">
        <div className="question-bar"><span className="picot" aria-hidden="true">●</span><h1>{q.prompt}</h1></div>
        {(q.kind === 'count' || q.kind === 'load') && <div className="belt">
          <div className="belt-label">{q.skin === 'belt' || q.kind === 'load' ? 'カイザードライバー' : q.skin === 'bit' ? 'プラズマビット' : 'シンカトレイン'}</div>
          <div className="turbine"><b>{answer ? q.value : q.kind === 'load' ? progress : '✦'}</b></div>
          <Frame value={q.kind === 'load' ? progress : q.value} skin={q.kind === 'load' ? 'belt' : q.skin} hint={!!hint}/>
        </div>}
        {q.kind === 'pods' && <div className="number-display" aria-hidden="true">{q.value}</div>}
        {q.kind === 'read' && <div className="letter-display" aria-hidden="true">
          <span>{q.support ? picture(q.value)[0] : '♫'}</span>
          <strong>{q.support || !voiceAllowed || hint || answer ? q.value : '?'}</strong>
        </div>}
        {q.kind === 'word' && <div className="word-display" aria-label={q.value}>
          <div className="word-icon">{q.icon}</div>
          <div className={`rail ${answer ? 'depart' : ''}`}>
            {[...q.value].map((char, i) => <span className={i < progress ? 'car linked' : 'car'} key={i}>{i < progress ? char : '·'}</span>)}
          </div>
        </div>}
        {q.kind === 'trace' && <TracePad key={traceAttempt} glyph={q.value} disabled={inactive} onComplete={solve}/>}
      </div>
      <div className="mission-controls">
        {q.kind === 'load' && <div className="choices two">
          {q.value === 0
            ? <HapticButton className="choice span gold" disabled={inactive} onClick={solve}>0こで はっしん</HapticButton>
            : <>
              <HapticButton className="choice gold" disabled={inactive} onClick={() => load(5)}>⚡ 5こパック</HapticButton>
              <HapticButton className="choice blue" disabled={inactive} onClick={() => load(1)}>◆ 1こ</HapticButton>
            </>}
        </div>}
        {q.kind !== 'load' && q.kind !== 'trace' && <div className={`choices ${q.options.length < 4 ? 'three' : q.options.length === 5 ? 'five' : 'four'} ${q.kind === 'pods' ? 'pods' : ''}`}>
          {q.options.map((option, i) => {
            const selected = q.kind === 'word' ? q.value[progress] === option : option === q.value;
            return <HapticButton key={option} className={`choice ${wrong.includes(String(option)) ? 'tried' : ''} ${answer && selected ? 'gold' : ''}`}
              disabled={inactive || wrong.includes(String(option))} label={q.kind === 'pods' ? `ポッド ${i + 1}` : String(option)}
              onClick={() => choose(option)}>
              {q.kind === 'pods' ? <Frame value={Number(option)} hint={!!hint && selected}/> : <>
                <b>{option}</b>{q.kind === 'read' && q.support && <span className="choice-icon" aria-hidden="true">{picture(String(option))[0]}</span>}
              </>}
            </HapticButton>;
          })}
        </div>}
        <div className="mission-feedback" role="status">
          {answer ? <>{feedback}{bonus && <span className="bonus">⚡ イッパツ ボーナス ×2</span>}</>
            : hint ?? (q.kind === 'trace' ? 'ひかる まるから スタート！' : '')}
        </div>
        {answer && <HapticButton className="gold full" onClick={next}>{index === 3 ? '⚡ フィニッシュ！' : 'つぎへ ▶'}</HapticButton>}
      </div>
      {!answer && <div className="mission-tools">
        <HapticButton className="replay full" onClick={() => sound.say(hint ?? q.voice)}>🔊 もういっかい きく</HapticButton>
        {q.kind === 'trace' && <HapticButton disabled={locked} onClick={() => setTraceAttempt(attempt => attempt + 1)}>↶ かきなおす</HapticButton>}
      </div>}
    </div>
  </section>;
}
