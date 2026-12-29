import {LessonListen} from './LessonListen';
import {kanaClusterSlip,useFirstCogAnswer} from '../cog/observation';
import {useEffect, useRef, useState} from 'react';
import {sound} from '../audio/sound';
import {lines} from '../audio/lines';
import {kanaDictionary, kanaLines, type KanaLetter} from '../learning/kanaDictionary';
import {kanaComparison, type KanaAttempt, type KanaPlan, type KanaResult} from '../learning/kanaFoundation';
import {strokes} from '../learning/strokes';
import {HapticButton as Tap} from './HapticButton';
import './KanaMission.css';

type Props = {plan:KanaPlan; voiceAllowed:boolean; reduced:boolean; attempt?:KanaAttempt;
  onAttempt?:(attempt:KanaAttempt)=>void; onSolve:(result:KanaResult)=>void};

function KanaTile({letter,picture,selected,guide,disabled,onClick}:{
  letter:KanaLetter; picture:boolean; selected?:boolean; guide?:boolean; disabled?:boolean; onClick:()=>void;
}) {
  const item = kanaDictionary[letter];
  return <Tap className="kana-tile" label={letter} selected={selected} disabled={disabled}
    data-kana-choice={letter} data-kana-guide={guide||undefined} onClick={onClick}>
    {picture && <span aria-hidden="true">{item.picture}</span>}
    <b>{letter}</b>
  </Tap>;
}

function CompareGlyph({letter,highlight}:{letter:string;highlight:string}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    context.setTransform(2,0,0,2,0,0);
    context.clearRect(0,0,100,100);
    context.lineCap='round';
    context.lineJoin='round';
    context.lineWidth=7;
    context.strokeStyle='#d7e7f8';
    for (const stroke of strokes[letter]) context.stroke(new Path2D(stroke));
    context.strokeStyle='#ffce68';
    context.stroke(new Path2D(highlight));
  },[letter,highlight]);
  return <canvas ref={canvas} width={200} height={200} data-kana-highlight="" aria-label={letter} role="img"/>;
}

function Comparison({plan,onSolve}:Props) {
  const exercise = kanaComparison(plan.letter);
  const done = useRef(false);
  useEffect(()=>{sound.say(kanaLines.compare);},[]);
  return <>
    <h2>{kanaLines.compare}</h2>
    <div className="kana-compare">
      {exercise.letters.map((letter,index)=><div key={letter}>
        <Tap label={letter} onClick={()=>sound.say(kanaDictionary[letter].voice.tile)}>
          <CompareGlyph letter={letter} highlight={exercise.paths[index]}/>
        </Tap>
        <small>{exercise.labels[index]}</small>
      </div>)}
    </div>
    <Tap className="gold kana-next" onClick={()=>{
      if (done.current) return;
      done.current=true;
      onSolve('kana-compared');
    }}>つぎへ</Tap>
  </>;
}

function Explore({plan,voiceAllowed,onSolve}:Props) {
  const item = kanaDictionary[plan.letter];
  const [lamp,setLamp] = useState(-1);
  const [revealed,reveal] = useState(false);
  const [running,setRunning] = useState(false);
  const active = useRef(false);
  const finished = useRef(false);
  useEffect(()=>{
    sound.prefetch([item.voice.word,...item.voice.morae,item.voice.tile]);
    return ()=>{active.current=false;sound.cancelStory();};
  },[item]);
  async function explore() {
    if (active.current || finished.current) return;
    active.current=true;
    setRunning(true);
    reveal(false);
    setLamp(-1);
    async function beat(line:string,minimum:number) {
      await Promise.all([voiceAllowed && sound.playStory([line]),new Promise(resolve=>setTimeout(resolve,minimum))]);
    }
    await beat(item.voice.word,350);
    for (const [i,voice] of item.voice.morae.entries()) {
      if (!active.current) return;
      setLamp(i);
      await beat(voice,350);
    }
    if (!active.current) return;
    setLamp(item.target);
    reveal(true);
    sound.say(item.voice.tile);
    active.current=false;
    setRunning(false);
  }
  return <>
    <h2>{kanaLines.explore}</h2>
    <div className="kana-explore">
      <Tap className="kana-picture" label={item.word+'の おとを きく'} disabled={running} onClick={()=>void explore()}>
        <span aria-hidden="true">{item.picture}</span>
        {revealed&&<b className="kana-reveal" data-kana-reveal="">{item.letter}</b>}
      </Tap>
      <div className="kana-lamps" role="group" aria-label={item.word+'の おと'}>
        {item.morae.map((mora,i)=><span key={i} data-mora-lamp={i}
          data-lit={i===lamp||undefined} data-target={revealed&&i===item.target||undefined}>{mora}</span>)}
      </div>
    </div>
    <Tap className="gold kana-next" disabled={!revealed||running} onClick={()=>{
      if (finished.current) return;
      finished.current=true;
      onSolve('kana-explored');
    }}>つぎへ</Tap>
  </>;
}

function Choose({plan,voiceAllowed,attempt,onAttempt,onSolve}:Props) {
  const {letter,stage,level,choices}=plan;
  const item=kanaDictionary[letter];
  const touch=stage==='K1';
  const [selected,setSelected]=useState<KanaLetter>();
  const [wrong,setWrong]=useState(attempt?.wrong);
  const [busy,setBusy]=useState(false);
  const [heard,setHeard]=useState(false);
  const [audioFailed,setAudioFailed]=useState(false);
  const [playing,setPlaying]=useState(false);
  const [done,setDone]=useState(false);
  const current=useRef<KanaLetter|undefined>(undefined);
  const helped=useRef(!!attempt?.helped);
  const paused=useRef(false);
  const live=useRef(false);
  const preview=useRef<Promise<boolean>|undefined>(undefined);
  const generation=useRef(0);
  const questionAudio=touch?item.voice.word:lines.findLetter(letter);
  const recordSlip=useFirstCogAnswer('kanaClusterSlip');
  const visualFallback=!voiceAllowed||audioFailed;
  const prompt=touch?kanaLines.choose:kanaLines.match;

  useEffect(()=>{
    live.current=true;
    sound.prefetch([prompt,questionAudio,...choices.flatMap(choice=>[kanaDictionary[choice].voice.tile,kanaDictionary[choice].voice.correction]),item.voice.here]);
    const token=++generation.current;
    if (voiceAllowed) void sound.playStory([prompt, questionAudio]).then(ok=>{
      if (live.current && generation.current===token) {setHeard(ok);setAudioFailed(!ok);}
    });
    return ()=>{live.current=false;++generation.current;sound.cancelStory();};
  },[choices,item,prompt,questionAudio,voiceAllowed]);

  function assist(wrongChoice?:KanaLetter) {
    if (helped.current && !wrongChoice) return;
    helped.current=true;
    onAttempt?.({helped:true,...(wrongChoice?{wrong:wrongChoice}:{})});
  }

  function replay() {
    if (paused.current || done || !voiceAllowed) return;
    const token=++generation.current;
    current.current=undefined;
    setSelected(undefined);
    setPlaying(true);
    void sound.playStory([questionAudio]).then(ok=>{
      if (!live.current || token!==generation.current) return;
      setPlaying(false);
      setHeard(ok);
      setAudioFailed(!ok);
    });
  }

  async function choose(choice:KanaLetter) {
    if (paused.current || done || (!touch && !heard && !visualFallback)) return;
    const tile=kanaDictionary[choice];
    if (touch && current.current!==choice) {
      ++generation.current;
      if (choice!==letter) assist();
      current.current=choice;
      setSelected(choice);
      setPlaying(false);
      preview.current=voiceAllowed?sound.playStory([tile.voice.tile]):Promise.resolve(false);
      return;
    }
    paused.current=true;
    setBusy(true);
    const audible=voiceAllowed && (touch?await preview.current:heard);
    if (!live.current) return;
    if(audible&&!touch&&!helped.current)recordSlip(kanaClusterSlip(letter,choice));
    if (choice!==letter) {
      setWrong(choice);
      assist(choice);
      current.current=undefined;
      setSelected(undefined);
      if (voiceAllowed) await sound.playStory([tile.voice.correction,item.voice.here]);
      if (!live.current) return;
      paused.current=false;
      setBusy(false);
      return;
    }
    setDone(true);
    sound.effect('connect');
    onSolve(!audible?'kana-unavailable':helped.current?'kana-supported':'kana-independent');
  }

  return <>
    <header className="kana-question">
      <h2>{prompt}</h2>
      <LessonListen className="kana-listen" label="おだいを きく" voiceAllowed={voiceAllowed} disabled={busy||playing} onReplay={replay}/>
    </header>
    <div className="kana-model" aria-live="polite">
      {(level<=4 || visualFallback) && <span role="img" aria-label={item.word}>{item.picture}</span>}
      {(level<=3 || visualFallback) && <b>{letter}</b>}
    </div>
    <div className="kana-choices" data-options={choices.length}>
      {choices.map(choice=><KanaTile key={choice} letter={choice} picture={touch}
        selected={selected===choice} guide={!!wrong && choice===letter}
        disabled={busy||(!touch&&!heard&&!visualFallback)} onClick={()=>void choose(choice)}/>)}
    </div>
    <div role="status" className="kana-feedback">
      {wrong ? <><span aria-hidden="true">{kanaDictionary[wrong].picture}</span> それは「{wrong}」。{kanaDictionary[wrong].voice.correction.split('。 ')[1]}<br/>「{letter}」は こっち！</>
        : touch && selected ? 'もういちど おすと きまるよ' : visualFallback ? 'えと もじで れんしゅう' : ''}
    </div>
  </>;
}

export function KanaMission(props:Props) {
  const {plan,reduced}=props;
  return <section className="kana-foundation" data-kana-stage={plan.stage} data-kana-level={plan.level}
    data-kana-letter={plan.letter} data-kana-reduced={reduced||undefined}>
    {plan.comparison ? <Comparison {...props}/> : plan.stage==='K0' ? <Explore {...props}/> : <Choose {...props}/>}
  </section>;
}
