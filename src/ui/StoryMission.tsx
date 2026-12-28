import {useFirstCogAnswer} from '../cog/observation';
import { PlayCue } from './PlayCue';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import { SampleAndWorkspace } from './SampleAndWorkspace';
import { sound } from '../audio/sound';
import { cleanStoryInput, storyInputSolved, type StoryInput } from '../game/storyPractice';
import { storyJudgement, storyValidSelection, type StoryCard, type StoryQuestion } from '../learning/story';
import '../story.css';

type Outcome=(first:boolean,energy:1|2|4,slips?:number,eligible?:boolean)=>void;
type Props={
  question:StoryQuestion; progress?:StoryInput; onProgress?:(input:StoryInput)=>void;
  onCommit?:Outcome; onSolve:Outcome; voiceAllowed?:boolean; reduced?:boolean;
};
type Phase='ready'|'listening'|'answer'|'reveal'|'done';

// The locomotive is scenery, not a choice. No cargo, destination, passenger,
// question text or storyboard is mounted until the listening gate is open.
function Engine(){
  return <svg className="story-engine" aria-hidden="true" viewBox="0 0 96 70">
    <g stroke="#182f4a" strokeWidth="3" strokeLinejoin="round">
      <path d="M8 24h21V9h30c10 0 19 9 24 19l8 20-5 8H7Z" fill="#fff5da"/>
      <path d="M40 18h22c8 0 13 10 16 15H40Z" fill="#245274"/>
      <path d="M61 19v13m-16-3 6-7m14 7 4-5" stroke="#8ee6ff"/>
      <path d="M5 36h81l5 12H5Z" fill="#ec5841"/>
      <path d="M5 51h85v6H5Z" fill="#49708a"/>
      <rect x="5" y="19" width="22" height="21" rx="4" fill="#4382b2"/>
      <path d="M8 25h15m-15 6h15" stroke="#89dff0"/>
      <path d="M27 11V6h36l8 6Z" fill="#ec5841"/>
      <circle cx="80" cy="42" r="5" fill="#fff28b"/>
      {[19,40,71].map(x=><circle key={x} cx={x} cy="59" r="8" fill="#88aac4"/>)}
    </g>
    <path d="M39 41h19" stroke="#fff2bb" strokeWidth="3" strokeLinecap="round"/>
  </svg>;
}

function Icon({card}:{card:StoryCard}){
  return <span className="story-icon" aria-hidden="true" data-station={!!card.color||undefined}
    style={card.color?{backgroundColor:card.color}:undefined}>{card.icon}</span>;
}

function Pictures({q}:{q:StoryQuestion}){
  return <div className="story-panels" data-story-panels="" role="img"
    aria-label={q.panels.map(panel=>panel.map(card=>card.label).join('と ')).join('、つぎは ')}>
    {q.panels.map((panel,i)=><span key={i} aria-hidden="true">
      {i>0&&<b>➜</b>}
      <span className="story-frame">{panel.map(card=><Icon key={card.id} card={card}/>)}</span>
    </span>)}
  </div>;
}

function prompt(q:StoryQuestion,count:number) {
  if(q.mode==='delivery')return count?'どの えきに とどける？':'にもつは どれ？';
  if(q.mode==='order')return count?'つぎは なにを つむ？':'さいしょに なにを つむ？';
  if(q.mode==='events')return count?'つぎに とまった えきは？':'さいしょに とまった えきは？';
  return q.prompt;
}

export function StoryMission(props:Props) {
  return <Round key={props.question.id} {...props}/>;
}

function Round({question:q,progress,onProgress,onCommit,onSolve,voiceAllowed=true,reduced}:Props){
  const recordReversal=useFirstCogAnswer('storyReversed');
  const title=useId();
  const gate=useAnswerScaffold();
  const [saved]=useState(()=>cleanStoryInput(q,progress));
  const restored=storyInputSolved(q,saved);
  const [input,setInput]=useState<StoryInput>(saved??{id:q.id});
  const [phase,setPhase]=useState<Phase>(restored?'reveal':saved?.exposure==='visual'?'answer':saved?.started?'ready':'listening');
  const [error,setError]=useState<'wrong'|'reversed'>();
  const live=useRef({input,phase});
  const callbacks=useRef({onProgress,onCommit,onSolve});
  callbacks.current={onProgress,onCommit,onSolve};
  const outcome=useRef<Parameters<Outcome>|undefined>(undefined);
  const delivered=useRef(false);
  const still=restored||!!reduced||(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
  const gated=phase==='listening'||phase==='ready';
  const frozen=phase==='reveal'||phase==='done';
  const visual=input.exposure==='visual';
  const answers=input.answers??[];
  const choices=q.mode==='delivery'&&answers.length?q.stations:q.cards;

  // Playback is a separate prerequisite, not an observation timer. A
  // hint must never pre-empt a recording, including during a free replay.
  useLayoutEffect(()=>{
    gate.busy(gated);
    return ()=>gate.busy(false);
  },[gated,gate.busy]);
  useLayoutEffect(()=>{
    if(visual)gate.practice();
  },[visual,gate.practice]);

  function transition(next:Phase) {
    live.current.phase=next;
    setPhase(next);
  }
  function update(next:StoryInput) {
    live.current.input=next;
    setInput(next);
    callbacks.current.onProgress?.(next);
  }
  function commit(){
    if(outcome.current)return;
    gate.finish();
    const {exposure,replayed,wrong}=live.current.input;
    const eligible=exposure==='heard'&&voiceAllowed;
    outcome.current=[eligible&&!replayed&&!wrong,2,wrong?1:0,eligible];
    callbacks.current.onCommit?.(...outcome.current);
  }
  function practice(){
    if(outcome.current)return;
    transition('answer');
    if(live.current.input.exposure!=='visual')update({...live.current.input,exposure:'visual'});
    setError(undefined);
  }

  useLayoutEffect(()=>{
    if(restored)commit();
    else if(!voiceAllowed)practice();
  },[restored,voiceAllowed]);

  // Defer the initial request through the StrictMode probe. A navigation,
  // manual switch to pictures or mute invalidates this request synchronously.
  useLayoutEffect(()=>{
    if(phase!=='listening'||!voiceAllowed)return;
    let active=true, playing=false;
    void Promise.resolve().then(async()=>{
      if(!active||live.current.phase!=='listening')return;
      // A saved start marker also distinguishes a reload mid-sentence from
      // an untouched question. It never grants permission to answer.
      if(!live.current.input.started)update({...live.current.input,started:true});
      playing=true;
      let heard=false;
      try { heard=await sound.playStory(q.lines); }
      catch { /* Missing or interrupted audio is picture practice. */ }
      playing=false;
      if(!active||live.current.phase!=='listening')return;
      if(!heard){practice();return;}
      const previous=live.current.input;
      if(!previous.exposure)update({...previous,exposure:'heard'});
      transition('answer');
    });
    return ()=>{active=false;if(playing)sound.cancelStory();};
  },[phase,voiceAllowed]);

  function replay(){
    if(!voiceAllowed||outcome.current||live.current.phase==='listening')return;
    transition('listening');
    update({...live.current.input,started:true,replayed:true});
    setError(undefined);
  }
  function pick(id:string){
    // Ignore taps queued against the previous step, including the second
    // half of a double tap when a cargo card turns into a station card.
    if(live.current.phase!=='answer'||input!==live.current.input||!input.exposure||!gate.canAnswer())return;
    const next=[...answers,id];
    if(!storyValidSelection(q,next))return;
    const result=storyJudgement(q,next);
    if(result!=='pending'&&(q.mode==='order'||q.mode==='events')&&input.exposure==='heard'&&!input.replayed&&!input.wrong&&!gate.assisted)
      recordReversal(result==='reversed');
    if(result==='wrong'||result==='reversed'){
      gate.wrong();
      update({...input,wrong:true,answers:[]});
      setError(result);
      sound.effect('hint');
      return;
    }
    update({...input,answers:next});
    setError(undefined);
    if(result==='pending'){sound.effect('small');return;}
    transition('reveal');
    commit();
    sound.effect('rail');
    if(voiceAllowed&&!visual)sound.say(q.win);
  }

  useEffect(()=>{
    if(phase!=='reveal'||delivered.current)return;
    let frame:number|undefined, timer:ReturnType<typeof setTimeout>|undefined;
    function finish(){
      if(delivered.current||!outcome.current)return;
      delivered.current=true;
      transition('done');
      callbacks.current.onSolve(...outcome.current);
    }
    const hold=()=>{timer=setTimeout(finish,still?260:680);};
    if(typeof requestAnimationFrame==='function')frame=requestAnimationFrame(hold);
    else hold();
    return ()=>{if(frame!==undefined)cancelAnimationFrame(frame);clearTimeout(timer);};
  },[phase,still]);

  const heading=frozen?q.win:gated?phase==='ready'?'おはなしを きこう！':'よく きいてね':prompt(q,answers.length);
  const feedback=error==='reversed'?'🔁 じゅんばんを かえてみよう！':
    error?'💡 もういちど えらんでみよう！':'';
  const response=<>
    <div className="story-scene">
      <div className="story-rail">
        <div className="story-train">
          {gated?<span className="story-wave" aria-hidden="true">
            <span>🔊</span><i/><i/><i/><i/><i/><i/><i/>
          </span>:q.answer.map((_,i)=>{
            const card=[...q.cards,...q.stations].find(c=>c.id===answers[i]);
            const name=q.mode==='delivery'&&i===1?'えき':(i+1)+'ばんめ';
            return <span key={i} className="story-slot" data-story-slot={i+1} data-active={answers.length===i||undefined}
              role="img" aria-label={name+'、'+(card?.label??'？')}>
              {card?<Icon card={card}/>:<b aria-hidden="true">{q.answer.length>1?i+1:'？'}</b>}
            </span>;
          })}
          <Engine/>
        </div>
        {!gated&&!frozen&&answers.length>0&&<button type="button" data-story-undo="" aria-label="ひとつ もどす"
          onClick={()=>{if(live.current.phase==='answer'&&input===live.current.input)update({...input,answers:[]});}}>↶</button>}
      </div>
    </div>
    {!gated&&<div className="story-choices" role="group" aria-labelledby={title}>
      {gate.order(choices).map(card=><button key={card.id} type="button" data-story-choice={card.id} aria-label={card.label}
        data-loaded={answers.includes(card.id)||undefined} disabled={frozen||gate.locked||answers.includes(card.id)}
        onClick={()=>pick(card.id)}>
        <Icon card={card}/><span>{card.label}</span>
      </button>)}
    </div>}
  </>;
  return <section className="story-mission" data-screen="story" data-story-mission="" aria-labelledby={title}
    data-story-phase={phase} data-story-level={q.level} data-story-mode={q.mode}
    data-story-exposure={input.exposure} data-story-still={still||undefined}>
    <h1 id={title}>{heading}</h1>
    {/* Only picture practice has a model. Never expose a panel during playback
        or a scored listening attempt, even when replaying from visual mode. */}
    {!gated&&visual
      ? <SampleAndWorkspace className="story-match sample-label-top" sample={<Pictures q={q}/>} workspace={response}/>
      : response}
    <div className="story-feedback" role="status" data-story-error={error}>{feedback}</div>
    <div className="story-tools">
      <button type="button" data-story-replay="" aria-label="もういちど きく" onClick={replay} disabled={!voiceAllowed||phase==='listening'||frozen}>
        <PlayCue name="listen"/>
      </button>
      {visual&&!gated?<span data-story-visual=""><b aria-hidden="true">🖼️</b>えで れんしゅう</span>:
        <button type="button" data-story-practice="" disabled={frozen} onClick={practice}>
          <b aria-hidden="true">🖼️</b>えで れんしゅう
        </button>}
    </div>
  </section>;
}
