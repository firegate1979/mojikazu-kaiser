import {LessonListen} from './LessonListen';
import { Collected, PlayCue } from './PlayCue';
import { MissionOperand3D } from '../three/MissionOperand3D';
import { useEffect, useRef, useState } from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import {kanaClusterSlip,useFirstCogAnswer} from '../cog/observation';
import { answerEnergy } from '../learning/fullCharge';
import { sound } from '../audio/sound';
import { foundationLines, lines, quantityLines } from '../audio/lines';
import {isKanaLetter, kanaDictionary, kanaLines, kanaMoraVoice} from '../learning/kanaDictionary';
import { connectCar, frame, numberFeedback, picture, type Question } from '../learning/curriculum';
import type { CognitiveQuestion } from '../learning/cognitive';
import type { SpatialQuestion } from '../learning/spatial';
import type { ShareQuestion } from '../learning/share';
import type { Tier2Question } from '../game/tier2Practice';
import type { StoryQuestion } from '../learning/story';
import type { GridMapQuestion } from '../learning/gridMap';
import { badgeOf } from '../learning/badges';
import { HapticButton } from './HapticButton';
import { QBadge } from './QBadge';
import { TracePad } from './TracePad';
import { SampleAndWorkspace } from './SampleAndWorkspace';
import './kana-sample-workspace.css';

function Frame({ value, hint = false, skin = 'belt' }: {
  value: number; hint?: boolean; skin?: 'belt' | 'bit' | 'train';
}) {
  return <div className={`frame frame-${skin} ${hint ? 'frame-hint' : ''}`} aria-hidden="true">
    {frame(value).map((count, row) => <div className={`core-row row-${row}`} key={row} data-lit={count}>
      {Array.from({ length: 5 }, (_, index) => <i key={index} className={index < count ? 'filled' : ''} />)}
    </div>)}
  </div>;
}

// Two five-dot constellations, with the middle dot added last for four.
const dice = [[4], [0,8], [0,4,8], [0,2,6,8], [0,2,4,6,8]];
function Stars({ value }: { value: number }) {
  return <div className="star-pair">{frame(value).map((n,i) =>
    <div key={i}>{(dice[n-1] ?? []).map(cell =>
      <i key={cell} style={{gridArea: `${1 + Math.floor(cell / 3)} / ${1 + cell % 3}`}}>✦</i>)}</div>)}</div>;
}

type Props = {
  question: Exclude<Question,CognitiveQuestion|SpatialQuestion|ShareQuestion|GridMapQuestion|StoryQuestion|Tier2Question>;
  onSolve: (first: boolean, energy: 1 | 2 | 4) => void;
  onMiss: () => void;
  onLoadMiss?: () => void;
  voiceAllowed: boolean;
  reduced: boolean;
  legacyGuidance?:boolean;
  foundationNumbers?:boolean;
  foundationKana?:boolean;
};

export function Mission({ question: q, onSolve, onMiss, onLoadMiss, voiceAllowed, reduced, legacyGuidance, foundationNumbers, foundationKana }: Props) {
  const gate = useAnswerScaffold();
  const teens = q.kind==='teens'?q:undefined;
  const teensLevel=teens?.smallStepV133?teens.adaptiveLevel:undefined;
  const wanted=teens?.missingOnes?teens.value-10:q.value;
  const [teensHint,setTeensHint]=useState(false);
  const teensHintTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>()=>clearTimeout(teensHintTimer.current),[]);
  function showTeensHint(){
    gate.support();
    setTeensHint(true);
    clearTimeout(teensHintTimer.current);
    teensHintTimer.current=setTimeout(()=>setTeensHint(false),1400);
    if(voiceAllowed)sound.say(teens?.missingOnes?foundationLines.hidden:'きんの 10 に あおを たそう！');
  }
  const recordSlip=useFirstCogAnswer('kanaClusterSlip');
  const [letterCue,setLetterCue]=useState<number>();
  const listening = gate.active && q.kind==='read' && !q.support;
  const [play,setPlay] = useState(0);
  const [hearing,setHearing] = useState(listening);
  const hearingRef = useRef(listening);
  const [visual,setVisual] = useState(false);
  const miss = useRef(false);
  const done = useRef(false);
  const value = useRef(0);
  const [cores, setCores] = useState<boolean[]>(() => Array(10).fill(false));
  const lit = cores.filter(Boolean).length;
  const [locked, setLocked] = useState(true);
  const [answer, setAnswer] = useState(false);
  const [progress, setProgress] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string[]>([]);
  const readyAt = useRef(Infinity);
  const [showStars, setShowStars] = useState(false);
  const [bonus, setBonus] = useState(0);
  const [traceAttempt, setTraceAttempt] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => { readyAt.current = performance.now(); setLocked(false); }, 250);
    const flash = setTimeout(() => setShowStars(true), 850);
    return () => { clearTimeout(timer); clearTimeout(flash); };
  }, []);

  // Only an audio-only reading needs proof of a complete clip. A picture
  // matching lesson remains available even with the speaker switched off.
  useEffect(()=>{
    if (!listening || gate.hinting || answer) return;
    let live = true;
    hearingRef.current = true;
    setHearing(true);
    gate.busy(true);
    const heard = (ok:boolean)=>{
      if (!live) return;
      if (!ok || !voiceAllowed) {
        gate.practice();
        setVisual(true);
      }
      hearingRef.current = false;
      setHearing(false);
      gate.busy(false);
    };
    if (voiceAllowed) void sound.playStory([q.voice]).then(heard,()=>heard(false));
    else heard(false);
    return ()=>{
      live=false;
      gate.busy(false);
      if (hearingRef.current) sound.cancelStory();
    };
  },[listening,gate.hinting,answer,voiceAllowed,play,q.voice,gate.busy,gate.practice]);

  function replay() {
    if (!listening) return sound.say(hint ?? q.voice);
    if (hearingRef.current || done.current || gate.hinting) return;
    hearingRef.current=true;
    setHearing(true);
    setPlay(n=>n+1);
  }

  function solve() {
    if (done.current) return;
    done.current = true;
    gate.finish();
    const first = !miss.current && !visual && !gate.practiceOnly && !traceAttempt;
    const independent = first && !gate.assisted;
    const energy = answerEnergy(q, independent, performance.now() - readyAt.current, traceAttempt);
    setBonus(energy);
    setAnswer(true);
    setHint(null);
    const traceLetter = foundationKana && q.kind==='trace' && isKanaLetter(q.value) ? kanaDictionary[q.value] : undefined;
    if (independent) sound.effect(energy === 4 ? 'fullCharge' : 'fanfare');
    if (traceLetter) sound.say(traceLetter.voice.tile);
    else if (foundationNumbers && q.kind === 'trace' && /^([0-9]|10)$/.test(q.value)) {
      const n = Number(q.value);
      sound.say(quantityLines.name(n) + (n > 5 ? ' ' + quantityLines.group(n) : ''));
    }
    else if (teens) { if(voiceAllowed)sound.say(quantityLines.group(teens.value)); }
    else if (energy === 4) sound.say('イッパツ・フルチャージ！');
    else if (q.kind === 'count' || q.kind === 'pods') sound.say(numberFeedback(q.value));
    onSolve(first, energy);
  }

  function retry(message: string, choice?: string) {
    miss.current = true;
    gate.wrong();
    onMiss();
    if (gate.active) {
      sound.effect('hint');
      if(teens){ if(voiceAllowed)sound.say(quantityLines.group(teens.value)); }
      else if(!legacyGuidance)sound.say(message);
      return;
    }
    setHint(message);
    if (choice !== undefined) setWrong(previous => [...previous, choice]);
    sound.effect('hint');
    if(teens) { if(voiceAllowed)sound.say(quantityLines.group(teens.value)); }
    else sound.say(message);
  }

  function choose(choice: number | string) {
    if (locked || done.current || hearingRef.current || !gate.canAnswer()) return;
    if(q.kind==='read'&&typeof choice==='string'&&listening&&voiceAllowed&&!visual&&!play&&!miss.current&&!gate.assisted&&!gate.practiceOnly)
      recordSlip(kanaClusterSlip(q.value,choice));
    if (q.kind === 'word') {
      const position = connectCar(q.value, value.current, String(choice));
      if (position === value.current) {
        retry(lines.nextCar(q.value[position]), String(choice));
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
    if (choice === wanted) solve();
    else {
      const message = q.kind === 'complement' ? 'あいている ところを かぞえよう！'
        : q.kind === 'teens' ? 'きんの 10 に あおを たそう！'
        : q.kind === 'count' || q.kind === 'pods'
        ? q.value > 5 ? lines.lowerRow(q.value - 5) : 'おしい！ ひかる コアを もういちど みよう！'
        : lines.findLetter(String(q.value));
      retry(message, String(choice));
    }
  }

  function toggleCore(index: number) {
    if (locked || done.current) return;
    if (cores[index]) sound.coreOff();
    else sound.core(lit + 1);
    setCores(previous => previous.map((on, slot) => slot === index ? !on : on));
    setHint(null);
  }

  function launchCharge() {
    if (q.kind !== 'load' || locked || done.current || !gate.canAnswer()) return;
    if (lit === q.value) {
      solve();
      return;
    }
    gate.wrong();
    onLoadMiss?.();
    miss.current = true;
    const message = lit < q.value ? lines.more(q.value - lit) : lines.fewer(lit - q.value);
    if (gate.active) {
      sound.effect('hint');
      if(teens){ if(voiceAllowed)sound.say(quantityLines.group(teens.value)); }
      else if(!legacyGuidance)sound.say(message);
      return;
    }
    setHint(message);
    sound.effect('hint');
    sound.say(message);
  }

  const inactive = locked || answer;
  const submitting = inactive || hearing || gate.locked;
  const prompt = <div className="question-bar"><QBadge badge={badgeOf(q)}/></div>;
  const visualRead = q.kind === 'read' && (q.support || visual || !voiceAllowed);
  const letter = q.kind === 'read' && <div className="letter-display"
    aria-hidden={visualRead ? undefined : true} role={visualRead ? 'img' : undefined} aria-label={visualRead ? `みほん ${q.value}` : undefined}>
    <span>{q.support || visual ? picture(q.value)[0] : '♫'}</span>
    <strong>{q.support || visual || !voiceAllowed || hint || answer ? q.value : '?'}</strong>
  </div>;
  const word = q.kind === 'word' && <div className="word-display" aria-label={foundationKana ? 'ことばの え' : q.value}>
    <div className="word-icon" aria-hidden="true">{q.value==='かいざー'?<MissionOperand3D model="pilot"/>:q.icon}</div>
    {foundationKana ? <p>{kanaLines.word}</p> : prompt}
  </div>;
  const train = q.kind === 'word' && <div className={`rail word-assembly ${answer ? 'depart' : ''}`}>
    {[...q.value].map((char, i) => {
      const car = i < progress ? 'car linked' : i === progress && !answer ? 'car next' : 'car';
      const content = i < progress ? char : i === progress ? '？' : '·';
      const mora = char==='ー'?'あ':char;
      return foundationKana && i>=progress
        ? <HapticButton className={car+' kana-word-car'} key={i} label={(i+1)+'ばんめの おと'}
          onClick={()=>{gate.support();setLetterCue(i);sound.say(kanaMoraVoice(mora));}}>{!voiceAllowed&&letterCue===i?char:content}</HapticButton>
        : <span className={car} key={i}>{content}</span>;
    })}
  </div>;
  const controls = <div className="mission-controls">
    {q.kind === 'load' && <HapticButton className={'gold charge-launch' + (!gate.active && lit === q.value ? ' ready' : '')} label="はっしゃ！" disabled={submitting} onClick={launchCharge}>
      <PlayCue name="boost"/>
    </HapticButton>}
    {q.kind !== 'load' && q.kind !== 'trace' && <div className={`choices ${q.options.length < 4 ? 'three' : q.options.length === 5 ? 'five' : 'four'} ${q.kind === 'pods' ? 'pods' : ''}`}>
      {gate.order<string|number>(q.options).map((option, i) => {
        const selected = q.kind === 'word' ? q.value[progress] === option : option === wanted;
        return <HapticButton key={option} className={`choice ${wrong.includes(String(option)) ? 'tried' : ''} ${answer && selected ? 'gold' : ''}`}
          disabled={submitting || wrong.includes(String(option))} label={q.kind === 'pods' ? `ポッド ${i + 1}` : String(option)}
          onClick={() => choose(option)}>
          {q.kind === 'pods' ? <Frame value={Number(option)} hint={!!hint && selected}/> : <>
            <b>{option}</b>
          </>}
        </HapticButton>;
      })}
    </div>}
    <div className="mission-feedback" role="status">
      {answer ? <Collected amount={bonus}/> : visual ? '👀 みて れんしゅう' : hearing ? '👂 きいてね' : hint && q.kind !== 'load' ? '👀' : ''}
    </div>
  </div>;
  const tools = <div className="mission-tools">
    <LessonListen className="replay full" voiceAllowed={voiceAllowed} disabled={!!answer || hearing || gate.hinting} onReplay={replay}/>
    {teens && <HapticButton label="ひんと" data-teens-hint="" disabled={inactive||!!gate.hinting}
      onClick={showTeensHint}><PlayCue name="hint"/></HapticButton>}
    {q.kind === 'trace' && <HapticButton label="かきなおす" disabled={inactive} onClick={() => { gate.support(); setTraceAttempt(attempt => attempt + 1); }}><PlayCue name="undo"/></HapticButton>}
  </div>;
  // The existing displayed kana/word is a model; an audio-only question is not.
  // Never expose listening answers simply to make the exercise look like its visual cousin.
  const matching = q.kind === 'word' || visualRead;
  if (matching) return <section className={`mission mission-${q.kind} kana-sample-mission ${answer ? 'is-solved' : ''}`} data-screen={q.kind}>
    <SampleAndWorkspace className="kana-sample-grid" sample={q.kind === 'word' ? word :
      <div className="kana-read-model">{prompt}{letter}</div>}
      workspace={<>{train}{controls}{tools}</>}/>
  </section>;
  const teensReveal=!!teens&&(answer||!!gate.hinting||(!gate.active&&!!hint));
  const ones=teens?teens.value-10:0;
  const split=!!teens?.missingOnes;
  const cardPosition=split?(teensReveal?'apart':teensHint?'hint-away':'together')
    :(teensReveal?'together':teensHint?'hint':'apart');
  const closedBox=(open:boolean)=><div className="ten-box" data-open={open||undefined}>
    <Frame value={10}/>
    <span className="ten-lid">10の はこ</span>
  </div>;
  return <section className={`mission mission-${q.kind} ${answer ? 'is-solved' : ''}`} data-screen={q.kind}
    data-teens-level={teensLevel} data-teens-reduced={teens&&reduced||undefined}>
    <div className="mission-body">
      <div className="mission-main">
        {prompt}
        {teens && <div className="teens-scene">
          {split&&<p className="teens-equation">{teens.value} ＝ 10 ＋ {teensReveal?ones:'？'}</p>}
          <div className="ten-panel teens-panel">
            <div className="ten-part ten-base">
              {teensLevel?closedBox(teensHint||teensReveal&&teensLevel===1):<><b>10</b><Frame value={10}/></>}
            </div>
            <b className="ten-op">＋</b>
            <div className="ten-part ten-addend">
              {ones===10&&teensLevel?closedBox(teensHint):split&&!teensReveal
                ? <b className="ten-unknown">？</b>
                : <><b>{ones}</b><Frame value={ones} hint={!!hint}/></>}
            </div>
            {!split&&<div className="ten-sum"><b className="ten-op">＝</b>
              <strong className="sum-box" data-solved={teensReveal||undefined}>{teensReveal?teens.value:'❓'}</strong>
            </div>}
          </div>
          {teensLevel!==undefined&&teensLevel>=2&&ones<10&&
            <div className="place-cards" data-place-cards={cardPosition}
              aria-label={teensReveal?split?teens.value+' から 10 と '+ones:'10 と '+ones+' で '+teens.value:undefined}>
              <span className="place-ten" aria-hidden="true"><b>1</b><b>0</b></span>
              <span className="place-one" aria-hidden="true">{ones}</span>
            </div>}
        </div>}
        {q.kind === 'complement' && <div className="ten-panel complement-panel">
          <div className="ten-part"><Frame value={answer ? 10 : 10 - q.value} hint={!!hint}/></div>
          <b className="ten-goal" aria-label="もくひょう 10">🎯<span>10</span></b>
        </div>}
        {q.kind === 'load' && <div className="belt charge-belt">
          <div className="charge-frame">
            {[0, 1].map(row => {
              const slots = cores.slice(row * 5, row * 5 + 5);
              return <div className={`core-row row-${row}`} key={row} data-full={slots.every(Boolean) || undefined}>
                {slots.map((on, column) => {
                  const index = row * 5 + column;
                  return <HapticButton key={index} className={`charge-core ${on ? 'lit' : ''} ${!gate.active && lit !== q.value && cores.indexOf(lit > q.value) === index ? 'guide' : ''}`}
                    label={`コア ${index + 1}`} selected={on} disabled={inactive} onClick={() => toggleCore(index)}>
                    <span className="core-gem" aria-hidden="true">{on ? '✦' : ''}</span>
                  </HapticButton>;
                })}
              </div>;
            })}
          </div>
          <div className="charge-guide">{gate.active && !answer ? <>🎯 {q.value}こ</> : lit === q.value ? '🌈' : lit < q.value ? `あと ${q.value-lit}こ！` : `${lit-q.value}こ けそう！`}</div>
        </div>}
        {q.kind === 'count' && <div className="belt">
          <div className="turbine"><b>{answer ? q.value : '✦'}</b></div>
          {q.constellation && showStars && !hint ? <Stars value={q.value}/> : <Frame value={q.value} skin={q.skin} hint={!!hint}/>}
        </div>}
        {q.kind === 'pods' && <div className="number-display" aria-hidden="true">{q.value}</div>}
        {letter}
        {q.kind === 'trace' && <TracePad key={traceAttempt} glyph={q.value} disabled={inactive} onComplete={solve} reducedFx={reduced} quantityLink={foundationNumbers}/>}
      </div>
      {controls}
      {tools}
    </div>
  </section>;
}
