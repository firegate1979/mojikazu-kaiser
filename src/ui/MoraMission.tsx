import {LessonListen} from './LessonListen';
import { PlayCue } from './PlayCue';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import { sound } from '../audio/sound';
import { moraFirst, moraLast, moraParts, moraPictures, moraSoundVoice, moraWordVoice,
  type MoraQuestion, type MoraWord } from '../learning/mora';
import { HapticButton as Tap } from './HapticButton';
import '../mora.css';

export type MoraMissionProps = {
  question: MoraQuestion;
  voiceAllowed: boolean;
  reduced?: boolean;
  foundationKana?: boolean;
  assisted?: boolean;
  practiceOnly?: boolean;
  initialStep?: 0|1;
  onStep?: (step:1) => void;
  onSolve: (first:boolean, charge:1|2|4) => void;
  onMiss: () => void;
  onPracticeComplete: () => void;
  onPracticeStart?: () => void;
  onFirstAssist?: () => void;
};

export function MoraMission(props:MoraMissionProps) {
  return <Round key={props.question.id} {...props}/>;
}

function Parts({word,mark}:{word:MoraWord;mark:'head'|'tail'}) {
  const parts=moraParts(word);
  return <span className="mora-parts">{parts.map((part,i)=>
    <b key={i} data-key={i===(mark==='head' ? 0 : parts.length-1) || undefined}>{part}</b>)}</span>;
}

function StationRail({route,lastPlaced,current,reading=false}:{route:readonly MoraWord[]; lastPlaced:number; current?:number; reading?:boolean}) {
  const visited=route.slice(0,lastPlaced+1);
  return <div className="mora-rail" role="group" aria-label={visited.length===route.length
    ? visited.map((word,i)=>i===0 ? word : `${moraFirst(word)}で、${word}`).join('、') : 'おとの えき'}>
    {route.map((word,i)=>{
      const placed=i<=lastPlaced;
      return <div key={word} className="mora-stop" data-current={i===current || undefined}>
        {i>0 && <span className="mora-bridge" data-linked={placed || undefined} aria-hidden="true">
          {placed ? moraFirst(word) : '→'}
        </span>}
        <span className="mora-station" data-placed={placed || undefined}
          data-reading={(i===current && reading) || undefined} aria-hidden="true">
          <span>{placed ? moraPictures[word] : '？'}</span>
          <small>{i+1}</small>
        </span>
      </div>;
    })}
  </div>;
}

export function MoraResult({question}:{question:MoraQuestion}) {
  return question.task==='chain' ? <div className="mora-result">
    <StationRail route={question.route} lastPlaced={question.route.length-1}/>
  </div> : null;
}

const isPictureWord = (value:string):value is MoraWord => Object.hasOwn(moraPictures,value);
function Round({question,voiceAllowed,reduced,assisted: previouslyAssisted=false,practiceOnly=false,
  initialStep=0,foundationKana=false,onStep,onSolve,onMiss,onPracticeComplete,onPracticeStart,onFirstAssist}:MoraMissionProps) {
  // The run ID and the outer key own the question; live save updates must not
  // restart narration or reroll the options for a partially completed chain.
  const q=useRef(question).current;
  const gate=useAnswerScaffold();
  const [step,setStep]=useState<0|1>(q.level===4 ? initialStep : 0);
  const [feedback,setFeedback]=useState('');
  const [checked,setChecked]=useState<string>();
  const [reading,setReading]=useState('');
  const [retryOffered,setRetryOffered]=useState(false);
  const [heard,setHeard]=useState<0|1>();
  const [done,setDone]=useState(false);
  const [hinted,setHinted]=useState(false);
  const [unavailable,setUnavailable]=useState(!voiceAllowed || practiceOnly);
  const assisted=useRef(previouslyAssisted);
  const practiced=useRef(practiceOnly);
  const finished=useRef(false);
  const audioToken=useRef(0);
  const ownsVoice=useRef(false);
  const guard=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const playable=voiceAllowed && !practiceOnly && !unavailable;
  const supported=hinted || !playable;
  const head=q.task==='first' ? undefined : q.task==='last' ? q.word : q.route[step];
  const wanted=q.task==='first' ? q.sound : moraLast(head!);
  const choicesRaw:readonly string[]=q.task==='chain' ? q.choices[step]! : q.choices;
  // Narration and pictures must keep the same order. A progress save
  // shouldn't restart the audio; a genuinely new variant should.
  const choices=useMemo(()=>gate.order(choicesRaw),[gate.order,choicesRaw]);
  const expected=q.task==='chain' ? q.route[step+1] : q.answer;
  const canAnswer=!playable || (heard===step && !reading);
  const activeStep=useRef(step);
  const early=useRef(false);
  const canTap=foundationKana || canAnswer;
  useLayoutEffect(()=>{
    gate.busy(!canTap);
    return ()=>gate.busy(false);
  },[canTap,gate.busy]);

  const stopReading=useCallback(()=>{
    ++audioToken.current;
    clearTimeout(guard.current);
    if (ownsVoice.current) sound.stopVoice();
    ownsVoice.current=false;
  },[]);

  const listen=useCallback(async (gesture=false)=>{
    if (!playable || finished.current) return;
    stopReading();
    setRetryOffered(false);
    const token=audioToken.current;
    ownsVoice.current=true;
    if (gesture) sound.unlock();
    const cue=head ? moraWordVoice(head) : moraSoundVoice(wanted);
    const clips:Array<readonly [string,string]>=[
      ...(step===0 ? [['instruction',q.voice] as const] : []),
      ['cue',cue], ...choices.map(choice=>[choice,isPictureWord(choice) ? moraWordVoice(choice) : moraSoundVoice(choice)] as const),
    ];
    try {
      for(const [key,clip] of clips) {
        setReading(key);
        const ok=await Promise.race([
          sound.sayChecked(clip,false,true),
          new Promise<false>(resolve=>{ guard.current=setTimeout(()=>resolve(false),6500); }),
        ]);
        if (token!==audioToken.current) return;
        clearTimeout(guard.current);
        if (!ok) {
          stopReading();
          setReading('');
          // A browser may require a gesture before it can start voice. Let
          // that user retry once without yet exposing the visual answer.
          if (!gesture && sound.active===false) setRetryOffered(true);
          else setUnavailable(true);
          return;
        }
        if (foundationKana && key==='cue') setHeard(step);
      }
      setHeard(step);
    } catch {
      if (token!==audioToken.current) return;
      stopReading();
      setReading('');
      setUnavailable(true);
    } finally {
      if (token===audioToken.current) {
        ownsVoice.current=false;
        clearTimeout(guard.current);
        setReading('');
      }
    }
  },[playable,head,wanted,q,choices,step,stopReading,foundationKana]);

  useLayoutEffect(()=>{
    if (previouslyAssisted) assisted.current=true;
  },[previouslyAssisted]);
  useLayoutEffect(()=>{
    if (!playable) {
      gate.practice();
      setUnavailable(true); // revealing visual support is irreversible for this attempt
      setReading('');
      if (!practiced.current) {
        practiced.current=true;
        if (!practiceOnly) onPracticeStart?.();
      }
    }
  },[playable,practiceOnly,onPracticeStart,gate.practice]);
  useEffect(()=>{
    if (playable) void listen();
    return stopReading;
  },[playable,listen,stopReading]);

  function assist() {
    if (!assisted.current && playable) {
      assisted.current=true;
      onFirstAssist?.();
    }
  }

  function clear() {
    if (finished.current) return;
    finished.current=true;
    gate.finish();
    setDone(true);
    const scored=playable && (foundationKana ? !early.current : canAnswer), first=!assisted.current;
    if (scored) sound.effect('connect');
    // Save the decision before another screen, tab closure or reload can
    // end this view. The parent owns result and board animations.
    if (scored) onSolve(first,first && !gate.assisted ? 2 : 1);
    else onPracticeComplete();
  }

  function choose(choice:string) {
    if (finished.current || activeStep.current!==step || !canTap || (!foundationKana && ownsVoice.current) || !gate.canAnswer()) return;
    const interrupted=foundationKana && (!playable || heard!==step);
    if (interrupted && !early.current) {
      early.current=true;
      if (!practiced.current) {
        practiced.current=true;
        onPracticeStart?.();
      }
      gate.practice();
      setUnavailable(true);
    }
    stopReading();
    setReading('');
    if (choice!==expected) {
      if (!gate.active && checked===choice) return;
      if (!interrupted) gate.wrong();
      assist();
      if (playable && !interrupted) onMiss();
      setChecked(choice);
      setFeedback('もういちど きいてみよう');
      return;
    }
    setFeedback('');
    setChecked(undefined);
    setHinted(false);
    if(q.level===4 && step===0) {
      activeStep.current=1;
      onStep?.(1);
      setStep(1);
      if (playable) sound.effect('connect');
    } else clear();
  }

  const stage=q.task==='chain'
    ? <StationRail route={q.route} lastPlaced={done ? q.route.length-1 : step} current={done ? undefined : step}
        reading={reading==='cue'}/>
    : <div className="mora-cue-icon" data-reading={reading==='cue' || undefined} aria-hidden="true">
      {q.task==='first' ? <b>{q.sound}</b> : moraPictures[q.word]}
    </div>;

  return <section className={'mission mission-mora'+(done ? ' is-solved' : '')}
    data-screen="mora" data-level={q.level} data-task={q.task} data-step={step+1}
    data-practice={!playable || undefined} data-reduced={reduced || undefined}
    data-audible={heard===step && playable || undefined} data-hinted={hinted || undefined}>
    <div className="mora-head">
      <h1><span aria-hidden="true">🚉</span> {q.prompt}</h1>
      {!playable && <p className="mora-practice">👀 えで れんしゅう</p>}
    </div>
    <div className="mora-source">
      {stage}
      <p className="mora-instruction">{q.task==='first' ? `「${q.sound}」で はじまる えは？`
        : q.task==='last' ? 'さいごの おとは どっち？' : 'つぎの えきを えらぼう'}</p>
      {supported && head && <div className="mora-model" data-support=""><Parts word={head} mark="tail"/></div>}
      {playable && <div className="mora-tools">
        <LessonListen className="mora-replay" label="おだいを きく" onReplay={()=>void listen(true)} disabled={done || !!reading}/>
        {retryOffered
          ? <Tap className="mora-hint" onClick={()=>setUnavailable(true)}>👀 えで れんしゅう</Tap>
          : <Tap className="mora-hint" label="つなぐ おとの ヒント" onClick={()=>{gate.support(); assist(); setHinted(true);}} disabled={done}><PlayCue name="hint"/></Tap>}
      </div>}
    </div>
    <div className={'mora-options'+(q.task==='last' ? ' mora-sounds' : '')} data-options={choices.length} role="group"
      aria-label={q.task==='last' ? 'えらぶ おと' : 'えらぶ え'}>
      {choices.map((choice,index)=>{
        const isWord=isPictureWord(choice), guiding=!gate.active && !playable && choice===expected;
        const action=<Tap className="mora-pick" key={choice} label={isWord
          ? supported ? `${choice}を えらぶ` : `え ${index+1} を えらぶ`
          : `「${choice}」を えらぶ`}
          data-option={choice} data-reading={reading===choice || undefined}
          data-tried={!gate.active && checked===choice || undefined} data-guide={guiding || undefined}
          disabled={done || !canTap || gate.locked} onClick={()=>choose(choice)}>
          <span className={isWord ? 'mora-picture' : 'mora-sound'} aria-hidden="true">{isWord ? moraPictures[choice] : choice}</span>
          {supported && isWord && <Parts word={choice} mark="head"/>}
          {guiding && <span className="mora-match" aria-hidden="true">✦</span>}
        </Tap>;
        return foundationKana && q.task==='last' ? <div key={choice} className="mora-sound-option">
          {action}
          <Tap label={`「${choice}」の おとを きく`} disabled={!playable||done} onClick={()=>{
            stopReading();
            setReading('');
            gate.support();
            assist();
            sound.say(moraSoundVoice(choice));
          }}><PlayCue name="listen"/></Tap>
        </div> : action;
      })}
    </div>
    <p className="mora-feedback" role="status">{done ? '🚉 できた！' : feedback ||
      (reading ? '♪ おとを よんでいるよ' : !playable ? 'ひかる おとを つなごう' : retryOffered ? '🔊 おとを きいてみよう' : '')}</p>
  </section>;
}
