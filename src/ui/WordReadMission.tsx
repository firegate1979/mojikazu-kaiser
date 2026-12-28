import {useEffect,useRef,useState} from 'react';
import {sound} from '../audio/sound';
import {kanaMoraVoice} from '../learning/kanaDictionary';
import {kotobaLines, wordSound, type KotobaPlan, type KotobaResult} from '../learning/kotoba';
import {kotobaWords} from '../learning/kotobaTopics';
import {HapticButton} from './HapticButton';

export function WordReadMission({plan,assisted,onAssist,onSolve}:{plan:KotobaPlan;assisted?:boolean;
  onAssist?:()=>void;onSolve:(result:KotobaResult)=>void}) {
  const [word,art]=kotobaWords[plan.item];
  const building=plan.stage===2;
  const joining=plan.stage===0;
  const [touched,setTouched]=useState(0);
  const [placed,setPlaced]=useState<number[]>([]);
  const [tryAgain,setTryAgain]=useState(false);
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
      sound.say(kanaMoraVoice(word[i]),i>0);
      if(cursor.current===word.length) sound.say(wordSound(word),true);
    } else if(i<cursor.current) sound.say(kanaMoraVoice(word[i]),true);
  }
  const first=plan.item<3?0:3;
  const pictures=joining?[plan.item,(plan.item+5)%12,(plan.item+8)%12]:[first,first+1,first+2];
  return <section className="kotoba-panel" data-kotoba-stage={'R'+(plan.stage+1)}>
    <header><h2>📖 {['おとつなぎ','じぶんで よむ','くみたてる'][plan.stage]}</h2></header>
    <p>{prompt}</p>
    {building&&<><div className="kotoba-scene">{art}</div>
      <div className="kotoba-tiles" aria-label="もじの ならび">{[...word].map((_,i)=><span key={i}>{word[placed[i]]??'　'}</span>)}</div>
    </>}
    <div className="kotoba-tiles">{(building?plan.order:[...word].map((_,i)=>i)).map(i=>
      <HapticButton key={i} data-letter-index={i} data-touched={joining&&i<touched||undefined}
        disabled={done||building&&placed.includes(i)||joining&&i>touched} onClick={()=>tile(i)}>{word[i]}</HapticButton>)}</div>
    {!building&&<div className="kotoba-choices">{plan.order.map(n=>{
      const i=pictures[n];
      return <HapticButton key={i} className="kotoba-choice" label={'え '+(n+1)} data-picture={i}
        disabled={done||joining&&touched<word.length} onClick={()=>i===plan.item?finish():incorrect()}>
        <span>{kotobaWords[i][1]}</span>
      </HapticButton>;
    })}</div>}
    {tryAgain&&!done&&<p role="status">{kotobaLines.again}</p>}
    {done&&<p role="status">{kotobaLines.nice}</p>}
  </section>;
}
