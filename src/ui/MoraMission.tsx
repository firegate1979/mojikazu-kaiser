import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sound } from '../audio/sound';
import { moraFirst, moraLast, moraParts, moraPictures, moraSoundVoice, moraWordVoice,
  type MoraQuestion, type MoraWord } from '../learning/mora';
import { HapticButton as Tap } from './HapticButton';
import '../mora.css';

export type MoraMissionProps = {
  question: MoraQuestion;
  voiceAllowed: boolean;
  reduced?: boolean;
  assisted?: boolean;
  practiceOnly?: boolean;
  onSolve: (first:boolean, charge:1|2|4) => void;
  onMiss: () => void;
  onPracticeComplete: () => void;
  onPracticeStart?: () => void;
  onFirstAssist?: () => void;
};

export function MoraMission(props:MoraMissionProps) {
  return <Round key={props.question.id} {...props}/>;
}

function Parts({word,mark}:{word:MoraWord;mark:'all'|'head'|'tail'}) {
  const parts=moraParts(word);
  return <span className="mora-parts">{parts.map((part,i)=>
    <b key={i} data-key={mark==='all' || i===(mark==='head' ? 0 : parts.length-1) || undefined}>{part}</b>)}</span>;
}

function Round({question:q,voiceAllowed,reduced,assisted: previouslyAssisted=false,practiceOnly=false,onSolve,onMiss,onPracticeComplete,onPracticeStart,onFirstAssist}:MoraMissionProps) {
  const [levelStep,setStep]=useState(0);
  const [lamps,setLamps]=useState(0);
  const [feedback,setFeedback]=useState('');
  const [checked,setChecked]=useState<MoraWord>();
  const [listening,setListening]=useState('');
  const [known,setKnown]=useState<ReadonlySet<string>>(()=>new Set());
  const [done,setDone]=useState(false);
  const [hinted,setHinted]=useState(false);
  const [unavailable,setUnavailable]=useState(!voiceAllowed || practiceOnly);
  const assisted=useRef(previouslyAssisted);
  const practiced=useRef(practiceOnly);
  const finished=useRef(false);
  const pending=useRef(false);
  const audioToken=useRef(0);
  const guard=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const celebration=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const playable = voiceAllowed && !practiceOnly && !unavailable;
  const supported = hinted || !playable;
  const step = Math.min(levelStep, q.task==='chain' ? q.route.length-2 : 0);
  const head = q.task==='count' ? q.word : q.task==='chain' ? q.route[step] : undefined;
  const wanted = q.task==='first' ? q.sound : q.task==='chain' ? moraLast(q.route[step]) : '';
  const choices = q.task==='first' ? q.choices : q.task==='chain' ? q.choices[step]! : [];
  const expected = q.task==='first' ? q.answer : q.task==='chain' ? q.route[step+1] : undefined;
  const readKey = 'cue:'+step;
  const optionKey = (word:MoraWord) => step+':'+word;
  const heardCue=known.has(readKey);
  const readyToChoose=playable && heardCue;
  const hintLabel=q.task==='count' ? 'おとを わけて きく' : 'つなぐ おとの ヒント';

  useEffect(()=>{
    if (!voiceAllowed || practiceOnly) setUnavailable(true); // never score after seeing a practice clue
  },[voiceAllowed,practiceOnly]);
  useLayoutEffect(()=>{
    if (previouslyAssisted) assisted.current=true;
  },[previouslyAssisted]);
  useLayoutEffect(()=>{
    if (!playable) {
      audioToken.current++;
      clearTimeout(guard.current);
      pending.current=false;
      setListening('');
      if (!practiced.current) {
        practiced.current=true;
        if (!practiceOnly) onPracticeStart?.();
      }
    }
  },[playable,practiceOnly,onPracticeStart]);
  useEffect(()=>()=>{
    audioToken.current++;
    clearTimeout(guard.current);
    clearTimeout(celebration.current);
  },[]);

  function assist() {
    if (!assisted.current && playable) {
      assisted.current=true;
      onFirstAssist?.();
    }
  }

  function clear() {
    if (finished.current) return;
    finished.current=true;
    setDone(true);
    const scored=playable, first=!assisted.current;
    if (scored) sound.effect('connect');
    // The last station and (Lv4) its kana bridge must be seen before the
    // parent advances out of the question. Motion reduction leaves a still.
    celebration.current=setTimeout(()=>{
      if (scored) onSolve(first,first ? 2 : 1);
      else onPracticeComplete();
    },500);
  }

  function revealPractice() {
    sound.stopVoice();
    setFeedback('');
    setUnavailable(true);
  }

  async function play(key:string,text:string) {
    if (!playable || finished.current || pending.current) return;
    pending.current=true;
    const token=++audioToken.current;
    setListening(key);
    sound.unlock();
    try {
      const ok=await Promise.race([
        sound.sayChecked(text),
        new Promise<false>(resolve=>{guard.current=setTimeout(()=>resolve(false),6500);}),
      ]);
      if (token!==audioToken.current) return;
      if (!ok) revealPractice();
      else setKnown(prev=>new Set([...prev,key]));
    } catch {
      if(token===audioToken.current) revealPractice();
    } finally {
      if(token===audioToken.current) {
        clearTimeout(guard.current);
        pending.current=false;
        setListening('');
      }
    }
  }

  function listen() {
    void play(readKey,head ? moraWordVoice(head) : moraSoundVoice(wanted));
  }

  function hint() {
    // Segmentation and visible kana are separate from a free word replay.
    if (!playable || pending.current || finished.current) return;
    assist();
    setHinted(true);
    void play(readKey,head ? moraParts(head).map(moraSoundVoice).join(' ') : moraSoundVoice(wanted));
  }

  function count(value:number) {
    if (done || !(readyToChoose || !playable)) return;
    setFeedback('');
    setLamps(value);
    if (value>lamps && playable) sound.effect('railTick');
  }

  function submitCount() {
    if (q.task!=='count' || finished.current || lamps===0 || pending.current ||
        (playable && !heardCue)) return;
    if (lamps===q.answer) clear();
    else {
      assist();
      if (playable) onMiss();
      setFeedback('ランプを かぞえなおそう');
    }
  }

  function choose(word:MoraWord) {
    if (finished.current || pending.current || (playable && !(heardCue && known.has(optionKey(word))))) return;
    if (word!==expected) {
      if (checked===word) return;
      assist();
      if(playable) onMiss();
      setChecked(word);
      setFeedback('もういちど きいてみよう');
      return;
    }
    setFeedback('');
    setChecked(undefined);
    setHinted(false);
    if(q.task==='chain' && step<q.route.length-2) {
      setStep(step+1);
      if (playable) sound.effect('connect');
    } else clear();
  }

  const stage = q.task==='chain' ? <div className="mora-rail" role="group" aria-label="おとの えき">
    {q.route.map((word,i)=>{
      const placed = i<=step || done;
      return <div key={word} className="mora-stop" data-current={(i===step && !done) || undefined}>
        {i>0 && <span className="mora-bridge" data-linked={placed || undefined} aria-hidden="true">
          {placed && (q.level===4 || !playable) ? moraFirst(word) : '→'}
        </span>}
        <span className="mora-station" data-placed={placed || undefined} aria-hidden="true">
          <span>{placed ? moraPictures[word] : '？'}</span>
          <small>{i+1}</small>
        </span>
      </div>;
    })}
  </div> : playable
    ? <Tap className="mora-replay mora-cue-icon" label="おだいを きく" onClick={listen} disabled={done || !!listening}>
      <span className="mora-picture" aria-hidden="true">{head ? moraPictures[head] : '👂'}</span>
      <span className="mora-speaker" aria-hidden="true">🔊</span>
    </Tap>
    : <div className="mora-cue-icon" aria-hidden="true">{head ? moraPictures[head] : '👂'}</div>;

  return <section className={'mission mission-mora'+(done ? ' is-solved' : '')}
    data-screen="mora" data-level={q.level} data-task={q.task} data-step={step+1}
    data-practice={!playable || undefined} data-reduced={reduced || undefined}
    data-audible={heardCue && playable || undefined}
    data-hinted={hinted || undefined}>
    <div className="mora-head">
      <h1><span aria-hidden="true">👂</span> {q.prompt}</h1>
      {!playable && <p className="mora-practice">おと なし・れんしゅう</p>}
    </div>
    <div className="mora-source">
      {stage}
      {supported && <div className="mora-model" data-support="">
        {head ? <Parts word={head} mark={q.task==='count' ? 'all' : 'tail'}/>
          : <strong>{wanted}</strong>}
      </div>}
      <div className="mora-tools">
        {playable ? <>
          {q.task==='chain' && <Tap className="mora-replay" label="おだいを きく" onClick={listen} disabled={done || !!listening}>🔊 きく</Tap>}
          <Tap className="mora-hint" label={hintLabel} onClick={hint} disabled={done || !!listening}>💡 ヒント</Tap>
        </> : <span className="mora-practice-tip">{q.task==='count' ? 'おと ひとつに ランプ ひとつ' : 'ひかる おとを つなごう'}</span>}
      </div>
    </div>
    {q.task==='count' ? <div className="mora-count">
      <Tap className="mora-lamps" label="ランプを ひとつ つける"
        disabled={done || (!readyToChoose && playable) || lamps===4} onClick={()=>count(lamps+1)}>
        <span aria-hidden="true" className="mora-light-row">{[1,2,3,4].map(i=>
          <i key={i} data-lit={i<=lamps || undefined}>{i<=lamps ? '✦' : '·'}</i>
        )}</span><span className="mora-add" aria-hidden="true">＋</span>
      </Tap>
      <div className="mora-submit">
        <Tap className="mora-undo" label="ランプを ひとつ けす" disabled={done || lamps===0} onClick={()=>count(lamps-1)}>↶ けす</Tap>
        <Tap className="gold mora-confirm" label="この かずで こたえる"
          disabled={done || lamps===0 || (!readyToChoose && playable) || !!listening} onClick={submitCount}>🚆 これ！</Tap>
      </div>
    </div> : <div className="mora-options" role="group" aria-label="えらぶ え">
      {choices.map((word,index)=>{
        const lead=optionKey(word);
        const heard=known.has(lead);
        return <div className="mora-card" key={word} data-guide={!playable && word===expected || undefined}
          data-tried={checked===word || undefined} data-heard={heard && playable || undefined}>
          {playable && <Tap className="mora-sample" disabled={done || !!listening} label={`え ${index+1} の おとを きく`}
            onClick={()=>void play(lead,moraWordVoice(word))}>
            <span className="mora-picture" aria-hidden="true">{moraPictures[word]}</span>
            <span className="mora-speaker" aria-hidden="true">{heard ? '🔊✓' : '🔊'}</span>
          </Tap>}
          <Tap className="mora-pick" label={`え ${index+1} を えらぶ`}
            disabled={done || !!listening || (playable && (!readyToChoose || !heard))} onClick={()=>choose(word)}>
            {playable ? <span aria-hidden="true">○ これ</span> : <span className="mora-picture" aria-hidden="true">{moraPictures[word]}</span>}
            {!playable && word===expected && <span className="mora-match" aria-hidden="true">✦</span>}
            {supported && <Parts word={word} mark="head"/>}
          </Tap>
        </div>;
      })}
    </div>}
    <p className="mora-feedback" role="status">{done ? '🚉 できた！' : feedback ||
      (listening ? '♪ おとを よんでいるよ' : playable && !heardCue ? '🔊 まず おだいを きこう' : '')}</p>
  </section>;
}
