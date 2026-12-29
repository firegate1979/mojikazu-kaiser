import {useEffect,useRef,useState} from 'react';
import {sound} from '../audio/sound';
import {kanaMoraVoice} from '../learning/kanaDictionary';
import {kotobaLines, readingScene, readingWordIndex, wordPictureAnswer, wordPictures, wordSound, type KotobaPlan, type KotobaResult} from '../learning/kotoba';
import {kotobaWords} from '../learning/kotobaTopics';
import {LessonListen} from './LessonListen';
import {HapticButton} from './HapticButton';

export function WordReadMission({plan,assisted,onAssist,onSolve,reduced,voiceAllowed=true}:{voiceAllowed?:boolean;plan:KotobaPlan;assisted?:boolean;reduced?:boolean;
  onAssist?:()=>void;onSolve:(result:KotobaResult)=>void}) {
  return plan.stage===3 ? <StoryRead voiceAllowed={voiceAllowed} plan={plan} assisted={assisted} onAssist={onAssist} onSolve={onSolve}/>
    : <ReadWord reduced={reduced} voiceAllowed={voiceAllowed} plan={plan} assisted={assisted} onAssist={onAssist} onSolve={onSolve}/>;
}
type ReadProps = Parameters<typeof WordReadMission>[0];
function StoryRead({plan,assisted,onAssist,onSolve,voiceAllowed}:ReadProps) {
  const {cards,correct}=readingScene(plan.item);
  const supported=useRef(!!assisted);
  const finished=useRef(false);
  const [retry,setRetry]=useState(false);
  const [done,setDone]=useState(false);
  useEffect(()=>{sound.say(kotobaLines.picture);},[]);
  return <section className="kotoba-panel" data-kotoba-stage="R4">
    <header className="kotoba-step"><h2>ほんよみステップ</h2></header>
    <p className="kotoba-prompt">{cards[correct].text}</p>
    <LessonListen voiceAllowed={voiceAllowed} caption={cards[correct].text} onReplay={()=>sound.say(cards[correct].text)}/>
    <div className="kotoba-choices">{plan.order.map(i=>
      <HapticButton key={i} className="kotoba-choice" label={cards[i].text+' え'} data-picture={i} disabled={done} onClick={()=>{
        if(finished.current)return;
        if(i!==correct) {
          supported.current=true;
          onAssist?.();
          setRetry(true);
          sound.say(kotobaLines.again);
          return;
        }
        finished.current=true;
        setDone(true);
        sound.say(kotobaLines.nice);
        onSolve(supported.current?'kotoba-supported':'kotoba-independent');
      }}><span style={{filter:cards[i].filter,scale:cards[i].scale}}>{cards[i].art}</span></HapticButton>)}</div>
    {retry&&!done&&<p role="status">{kotobaLines.again}</p>}
    {done&&<p role="status">{kotobaLines.nice}</p>}
  </section>;
}
function ReadWord({plan,assisted,onAssist,onSolve,reduced,voiceAllowed}:ReadProps) {
  const [word,art]=kotobaWords[readingWordIndex(plan)];
  const building=plan.stage===2;
  const joining=plan.stage===0;
  const [touched,setTouched]=useState(0);
  const [placed,setPlaced]=useState<number[]>([]);
  const [tryAgain,setTryAgain]=useState(false);
  const [nudge,setNudge]=useState<{key:string; count:number}>();
  const [wrongPicture,setWrongPicture]=useState<number>();
  const [pictureMisses,setPictureMisses]=useState(0);
  function guideLetter(key:string) {
    setNudge(previous=>({key,count:(previous?.count??0)+1}));
    sound.effect('hint');
    sound.say(prompt);
  }
  const [done,setDone]=useState(false);
  const cursor=useRef(0);
  const assembly=useRef<number[]>([]);
  const supported=useRef(!!assisted);
  const finished=useRef(false);
  const prompt=building?kotobaLines.build:joining?kotobaLines.sounds:kotobaLines.picture;
  useEffect(()=>{sound.say(prompt);},[prompt]);
  function assist() {
    supported.current=true;
    onAssist?.();
  }
  function finish() {
    if(finished.current)return;
    finished.current=true;
    setDone(true);
    sound.say(wordSound(word));
    onSolve(supported.current?'kotoba-supported':'kotoba-independent');
  }
  function incorrect() {
    assist();
    setTryAgain(true);
    sound.say(kotobaLines.again);
  }
  function tile(i:number) {
    if(finished.current)return;
    if(building) {
      if(assembly.current.includes(i))return;
      if(word[i]!==word[assembly.current.length]) {incorrect();return;}
      assembly.current=[...assembly.current,i];
      setPlaced(assembly.current);
      setTryAgain(false);
      if(assembly.current.length===word.length)finish();
    } else if(!joining) {
      assist();
      sound.say(kanaMoraVoice(word[i]));
    } else if(cursor.current===i) {
      cursor.current++;
      setTouched(cursor.current);
      setNudge(undefined);
      sound.say(kanaMoraVoice(word[i]),i>0);
      if(cursor.current===word.length) sound.say(wordSound(word),true);
    } else if(i<cursor.current) sound.say(kanaMoraVoice(word[i]),true);
    else guideLetter("letter"+i);
  }
  const pictures=building?[]:wordPictures(plan);
  const pictureReady=joining&&touched===word.length;
  return <section className="kotoba-panel" data-kotoba-stage={'R'+(plan.stage+1)} data-reduced={reduced||undefined}>
    <header className="kotoba-step"><h2>{['おとつなぎ','じぶんで よむ','くみたてる'][plan.stage]}</h2></header>
    <p className="kotoba-prompt" aria-live="polite">{pictureReady?'つながった！ えを えらぼう':prompt}</p>
    <LessonListen voiceAllowed={voiceAllowed} caption={prompt} onReplay={()=>sound.say(prompt)}/>
    {building&&<><div className="kotoba-scene">{art}</div>
      <div className="kotoba-tiles" aria-label="もじの ならび">{[...word].map((_,i)=><span key={i}>{word[placed[i]]??'　'}</span>)}</div>
    </>}
    <div className="kotoba-tiles">{(building?plan.order:[...word].map((_,i)=>i)).map(i=>
      <HapticButton key={i} className="kotoba-mora" data-next={joining&&!done&&i===touched||undefined} data-letter-index={i} data-touched={joining&&i<touched||undefined}
        disabled={done||building&&placed.includes(i)} onClick={()=>tile(i)}>
        <span key={nudge?.key==='letter'+i?nudge.count:0} className={nudge?.key==='letter'+i?'kotoba-shake':undefined}>{word[i]}</span>
        {joining&&!done&&i===touched&&<small aria-hidden="true">👆</small>}
      </HapticButton>)}</div>
    {!building&&<div className="kotoba-choices" data-pictures-ready={pictureReady||undefined}>{plan.order.map(i=>{
      const pictureId=kotobaWords.findIndex(w=>w[1]===pictures[i]);
      const name=kotobaWords[pictureId]?.[0];
      return <HapticButton key={i} className="kotoba-choice" label={(name??'くつ')+'の え'} data-picture={pictureId}
        disabled={done} data-awaiting={joining&&touched<word.length||undefined}
        data-feedback={wrongPicture===i?'wrong':pictureMisses>1&&i===wordPictureAnswer(plan)?'correct':undefined}
        onClick={()=>{
          if(joining&&cursor.current<word.length) guideLetter('picture'+i);
          else if(i===wordPictureAnswer(plan)) finish();
          else {
            setWrongPicture(i);
            setPictureMisses(n=>n+1);
            assist();
            setTryAgain(true);
            if(name) sound.say(wordSound(name));
            sound.say(kotobaLines.again,!!name);
          }
        }}>
        <span key={nudge?.key==='picture'+i?nudge.count:0} className={nudge?.key==='picture'+i?'kotoba-shake':undefined}>{pictures[i]}</span>
      </HapticButton>;
    })}</div>}
    {nudge&&!done&&<p className="kotoba-nudge" role="status">↑ うえの もじから さわろう！</p>}
    {tryAgain&&!done&&<p role="status">{kotobaLines.again}</p>}
    {done&&<p role="status">{kotobaLines.nice}</p>}
  </section>;
}
