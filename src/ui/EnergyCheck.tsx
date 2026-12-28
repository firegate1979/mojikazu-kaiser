import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {sound} from '../audio/sound';
import {SpatialSvg} from '../three/SpatialStage3D';
import {energyCheckDate} from '../cog/energyCheck';
import {fallbackVisual,firstTask,harderOrEasier,reportItem,sections,type Answer,type CheckSettings,type CheckTask} from '../cog/heldOut';
import type {CogForm,CogItem,CogProbe} from '../cog/protocol';
import './EnergyCheck.css';

const ms=(n:number)=>Number.isFinite(n)&&n>=0&&n<=120000?Math.max(1,Math.round(n)):undefined;
const pulseMs=320;
const chargeMs=450;
const motorCount=5;
const sessionId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
const voices=(line:string)=>{try{sound.say(line)}catch{/* Audio is optional. */}};
const absorb=()=>sound.effect('connect');

export function EnergyInvitation({robot,start,later}:{robot:ReactNode;start:()=>void;later:()=>void}) {
  return <section className="energy-invite" role="dialog" aria-label="ひみつエネルギー てんけん！">
    <div className="energy-invite-robot">{robot}</div>
    <h2>🌟 ひみつエネルギー<br/>てんけん！</h2>
    <button className="energy-primary" onClick={start}>やる！ <small>やく2ふん</small></button>
    <button className="energy-later" onClick={later}>あとで</button>
  </section>;
}

function Art({art}:{art:Answer}) {
  if(typeof art==='string')return <span>{art}</span>;
  if('stacks' in art) return <SpatialSvg house={art} reduced className="energy-house"/>;
  return <span className="energy-photo" style={{gridTemplateColumns:'repeat('+art.width+',1fr)'}}>
    {art.cells.map((color,i)=><i key={i} data-color={color??'empty'}/>)}
  </span>;
}

function Round({task,onEnd,onFallback}:{task:CheckTask;onEnd:(hit:boolean,first?:number,solve?:number)=>void;onFallback:()=>void}) {
  const memory=task.kind==='memory';
  const audio=task.kind==='choice'?task.audio:undefined;
  const flash=task.kind==='choice'?task.flash:undefined;
  const [phase,setPhase]=useState<'look'|'answer'|'pulse'>('look');
  const [lit,setLit]=useState(-1);
  const [picked,setPicked]=useState<number[]>([]);
  const selected=useRef<number[]>([]);
  const ready=useRef<number|undefined>(undefined), first=useRef<number|undefined>(undefined);
  const hidden=useRef(false), stopped=useRef(false);
  const done=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const fallback=useRef(onFallback);fallback.current=onFallback;
  useEffect(()=>{
    let active=true;
    const timers:ReturnType<typeof setTimeout>[]=[];
    const later=(fn:()=>void,at:number)=>timers.push(setTimeout(fn,at));
    if (task.kind==='memory') {
      task.sequence.forEach((cell,i)=>{
        later(()=>setLit(cell),300+i*610);
        later(()=>setLit(-1),730+i*610);
      });
      later(()=>setPhase('answer'),360+task.sequence.length*610);
    } else if(audio) {
      void Promise.resolve().then(async()=>{
        if(!active)return;
        let heard=false;
        try{heard=await sound.playStory([audio])}catch{/* Switch to pictures below. */}
        if(active){if(heard)setPhase('answer');else fallback.current()}
      });
    } else later(()=>setPhase('answer'),flash??600);
    const visibility=()=>{if(document.hidden)hidden.current=true};
    document.addEventListener('visibilitychange',visibility);
    return ()=>{active=false;timers.forEach(clearTimeout);clearTimeout(done.current);
      if(audio)sound.cancelStory();document.removeEventListener('visibilitychange',visibility)};
  },[task,audio,flash]);
  useLayoutEffect(()=>{
    if(phase==='answer')ready.current=performance.now();
  },[phase]);
  function touch(){
    if(phase==='answer'&&ready.current!==undefined)first.current??=performance.now()-ready.current;
  }
  function choose(index:number){
    if(phase!=='answer'||stopped.current||ready.current===undefined)return;
    touch();
    const picks=[...selected.current,index];
    selected.current=picks;
    if(task.kind==='memory'&&picks.length<task.sequence.length){setPicked(picks);sound.effect('small');return}
    const hit=task.kind==='memory'?task.sequence.every((n,i)=>n===picks[i]):task.answer===index;
    stopped.current=true;
    const elapsed=performance.now()-ready.current;
    const firstMs=hidden.current?undefined:ms(first.current??elapsed);
    const solveMs=hidden.current?undefined:ms(elapsed);
    setPhase('pulse');absorb();
    done.current=setTimeout(()=>onEnd(hit,firstMs,solveMs),chargeMs);
  }
  if(phase==='pulse')return <div className="energy-pulse" aria-label="エネルギー チャージ">✦</div>;
  return <div className="energy-round">
    <h2>{task.prompt}</h2>
    {task.kind==='memory'?<>
      <div className="energy-memory" aria-label="ひかりの パネル">
        {Array.from({length:12},(_,i)=><button type="button" key={i} aria-label={(i+1)+'ばん'}
          disabled={phase!=='answer'} data-energy-pad={i} data-lit={i===lit||undefined}
          onPointerDown={touch} onClick={()=>choose(i)}>{i===lit?'✦':'●'}</button>)}
      </div>
      <div aria-hidden="true" className="energy-dots">{task.sequence.map((_,i)=><i key={i} data-hit={i<picked.length||undefined}/>)}</div>
    </>:<>
      {task.house&&<div className="energy-model"><SpatialSvg house={task.house} reduced className="energy-house"/></div>}
      {flash?<div className="energy-stars" aria-hidden="true">
        {[...task.display].map((star,i)=><span key={i}>{phase==='look'?star:''}</span>)}
      </div>:task.balance?<div className="energy-balance" aria-label="ふたつの てんびん">
        {[0,1].map(i=><span key={i}><i>{task.balance![i]}</i><i>{task.balance![i+1]}</i></span>)}
      </div>:<div className="energy-prompt">{task.display}</div>}
      <div className="energy-choices">
        {task.choices.map((art,i)=><button type="button" key={i} disabled={phase!=='answer'} data-energy-choice={i}
          aria-label={typeof art==='string'?art:(i+1)+'ばん'} onPointerDown={touch} onClick={()=>choose(i)}><Art art={art}/></button>)}
      </div>
    </>}
  </div>;
}

function Motor({onFinish}:{onFinish:(motor:number|null)=>void}) {
  const [index,setIndex]=useState(0),[lit,setLit]=useState(false);
  const order=useRef(Array.from({length:motorCount},(_,i)=>i));
  const started=useRef<number|undefined>(undefined);
  const hits=useRef<(number|undefined)[]>([]);
  const hidden=useRef(false);
  const paused=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>{
    for(let i=order.current.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [order.current[i],order.current[j]]=[order.current[j],order.current[i]];
    }
    const visibility=()=>{if(document.hidden)hidden.current=true};
    document.addEventListener('visibilitychange',visibility);
    return ()=>{document.removeEventListener('visibilitychange',visibility);clearTimeout(paused.current)};
  },[]);
  useEffect(()=>{
    const timer=setTimeout(()=>setLit(true),index===0?500:240);
    return ()=>clearTimeout(timer);
  },[index]);
  useLayoutEffect(()=>{
    if(lit)started.current=performance.now();
  },[lit]);
  function tap(keyboard=false){
    if(started.current===undefined)return;
    hits.current.push(keyboard?undefined:ms(performance.now()-started.current));
    started.current=undefined;setLit(false);sound.effect('small');
    if(index+1<motorCount){setIndex(index+1);return}
    const samples=hits.current.filter((n):n is number=>n!==undefined).sort((a,b)=>a-b);
    const middle=samples[2];
    paused.current=setTimeout(()=>onFinish(!hidden.current&&samples.length===motorCount&&middle>=150&&middle<=5000?middle:null),pulseMs);
  }
  const angle=(order.current[index]*Math.PI*2)/motorCount-Math.PI/2;
  const position={'--core-x':(50+32*Math.cos(angle))+'%','--core-y':(50+32*Math.sin(angle))+'%'} as CSSProperties;
  return <div className="energy-round">
    <h2>ひかる コアを タッチ！</h2>
    <div className="energy-motor">
      {lit&&<button type="button" className="energy-core" aria-label="ひかる コア" style={position}
        onPointerDown={event=>{if(event.isPrimary)tap()}} onClick={event=>{if(event.detail===0)tap(true)}}>✦</button>}
    </div>
    <div aria-hidden="true" className="energy-dots">{Array.from({length:motorCount},(_,i)=><i key={i} data-hit={i<hits.current.length||undefined}/>)}</div>
  </div>;
}

type Props={form:CogForm;settings:CheckSettings;voice:boolean;onComplete:(p:CogProbe)=>boolean;onExit:(done:boolean)=>void};
export function EnergyCheck({form,settings,voice,onComplete,onExit}:Props){
  const [phase,setPhase]=useState<'motor'|'round'|'finish'>('motor');
  const [station,setStation]=useState(0);
  const [task,setTask]=useState<CheckTask>();
  const [received,setReceived]=useState(false);
  const [retry,setRetry]=useState(false);
  const session=useRef('');
  const results=useRef<CogItem[]>([]),motor=useRef<number|null>(null),attempt=useRef(0);
  const mountedDay=useRef(energyCheckDate().day);
  const paid=useRef(false);
  useEffect(()=>{if(voice)voices('ひかっている ものを タッチ！')},[voice]);
  function begin(next:number){
    attempt.current=0;setStation(next);setTask(firstTask(form,sections[next],settings,voice));setPhase('round');
  }
  function finale(){
    if(paid.current)return;
    session.current ||= sessionId();
    if(!onComplete({sessionId:session.current,day:mountedDay.current,form,motorMs:motor.current,items:results.current})){
      setRetry(true);return;
    }
    paid.current=true;setReceived(true);setRetry(false);sound.effect('fanfare');
    if(voice)voices('やったね！');
  }
  function next(hit:boolean,first?:number,solve?:number){
    if(!task)return;
    results.current.push(reportItem(form,task,hit,first,solve));
    const follow=harderOrEasier(form,task,hit,attempt.current);
    if(follow){attempt.current++;setTask(follow);return}
    if(station+1<sections.length){begin(station+1);return}
    setTask(undefined);setPhase('finish');finale();
  }
  return <section className="energy-check" data-energy-check={phase}>
    <header className="energy-head">
      <h1>🌟 ひみつエネルギー</h1>
      {phase!=='finish'&&<button className="energy-later" onClick={()=>onExit(false)}>きちに もどる</button>}
    </header>
    {phase==='motor'&&<Motor onFinish={value=>{motor.current=value;begin(0)}}/>}
    {phase==='round'&&task&&<Round key={task.key} task={task} onEnd={next} onFallback={()=>setTask(fallbackVisual(form,task))}/>}
    {phase==='finish'&&<div className="energy-finish">
      <div className="energy-spark" aria-hidden="true">✦ 🌟 ✦</div>
      <h2>チャージ かんりょう！</h2>
      {received?<p>🎟️ へんしんチケット ＋1まい！</p>:retry?<p>きろくを もういちど ほぞんしよう。</p>:null}
      <button className="energy-primary" onClick={received?()=>onExit(true):finale}>{received?'きちに もどる':'ほぞん'}</button>
    </div>}
  </section>;
}
