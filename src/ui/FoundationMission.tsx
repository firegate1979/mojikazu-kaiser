import {useEffect, useRef, useState} from 'react';
import {foundationLines} from '../audio/lines';
import {sound} from '../audio/sound';
import {energyPlacement,type FoundationPlan,type FoundationResult} from '../learning/foundation';
import {HapticButton} from './HapticButton';
import './FoundationMission.css';

const indices=(count:number)=>Array.from({length:count},(_,i)=>i);
const Dots=({count}:{count:number})=><span className="energy-dots" aria-hidden="true">{indices(count).map(i=><i key={i}/>)}</span>;
type Props={plan:FoundationPlan; reduced:boolean; onSolve:(result:FoundationResult)=>void; firstChoice?:number; onChoice?:(choice:number)=>void};

export function FoundationMission({plan,reduced,onSolve,firstChoice,onChoice}:Props) {
  return plan.kind==='fill'
    ? <EnergySlot plan={plan} reduced={reduced} onSolve={onSolve} firstChoice={firstChoice} onChoice={onChoice}/>
    : <QuantityCheck plan={plan} onSolve={onSolve} firstChoice={firstChoice} onChoice={onChoice}/>;
}

function QuantityCheck({plan,onSolve,firstChoice,onChoice}:Omit<Props,'plan'|'reduced'>&{plan:Extract<FoundationPlan,{kind:'probe'}>}) {
  const [tried,setTried]=useState<number[]>(firstChoice===undefined?[]:[firstChoice]);
  const done=useRef(false);
  const wrong=useRef(firstChoice!==undefined && firstChoice!==plan.value);
  const inverse=plan.probe==='numberToObject';
  const prompt=inverse ? foundationLines.findQuantity : foundationLines.findNumeral;
  useEffect(()=>{sound.say(prompt);},[prompt]);
  return <section className="energy-panel" data-energy-step="probe">
    <div className="energy-question"><h2>{prompt}</h2><Listen line={prompt}/></div>
    <div className="energy-target">{inverse ? plan.value : <Dots count={plan.value}/>}</div>
    <div className="energy-actions">{plan.choices.map(n=><HapticButton className="energy-card" key={n} label={String(n)}
      disabled={n!==plan.value&&tried.includes(n)} onClick={()=>{
        if(done.current)return;
        onChoice?.(n);
        if(n!==plan.value){wrong.current=true;setTried(xs=>[...xs,n]);sound.say(foundationLines.again);return;}
        done.current=true;
        onSolve(wrong.current?'retry':'probe-correct');
      }}>{inverse?<Dots count={n}/>:n}</HapticButton>)}</div>
  </section>;
}

function Listen({line}:{line:string}) {
  return <HapticButton className="energy-listen" label="きく" onClick={()=>sound.say(line)}>🔊 きく</HapticButton>;
}

type Fill = Extract<FoundationPlan,{kind:'fill'}>;
type Phase = 'ready'|'placing'|'short'|'spill'|'dots'|'number'|'done';

function EnergySlot({plan,reduced,onSolve,firstChoice,onChoice}:Omit<Props,'plan'>&{plan:Fill}) {
  const {stage,total,held,choices,dots}=plan;
  const missing=total-held;
  const found=stage==='A';
  const prompt=found?foundationLines.insert:stage.startsWith('C')?foundationLines.hidden:foundationLines.predict;
  const [phase,setPhase]=useState<Phase>('ready');
  const busy=useRef<Phase>('ready');
  const [gold,setGold]=useState<number[]>([]);
  const filled=useRef<number[]>([]);
  const [spill,setSpill]=useState(0);
  const excess=useRef(0);
  const repairs=useRef(firstChoice!==undefined&&firstChoice!==missing?1:0);
  const [shutter,setShutter]=useState(false);
  const [shake,setShake]=useState<number>();
  const classify=(n:number):FoundationResult=>n===missing?'independent'
    : stage.startsWith('C')&&n===held?'visible':n>missing?'spill':'short';
  const first=useRef<FoundationResult>(found?'filled':firstChoice===undefined?'independent':classify(firstChoice));
  const answer=useRef<number | undefined>(firstChoice);
  const timers=useRef(new Set<ReturnType<typeof setTimeout>>());
  function later(ms:number,fn:()=>void) {
    const id=setTimeout(()=>{timers.current.delete(id);fn();},ms);
    timers.current.add(id);
  }
  useEffect(()=>{
    const pending=timers.current;
    sound.say(prompt);
    if(stage==='C2')later(1000,()=>setShutter(true));
    return ()=>{pending.forEach(clearTimeout);pending.clear();busy.current='ready';};
  },[prompt,stage]);
  function change(next:Phase){busy.current=next;setPhase(next);}
  function complete() {
    change('dots');
    const narration=sound.sayChecked(foundationLines.done(missing),true,true);
    later(reduced?300:560,()=>{
      change('number');
      sound.effect('charge');
      later(reduced?750:930,()=>{
        void narration.then(()=>{
          if(busy.current!=='number')return;
          change('done');
          onSolve(first.current);
        });
      });
    });
  }
  function insert(index:number,countVoice=true) {
    if(filled.current.includes(index))return;
    filled.current=[...filled.current,index];
    setGold(filled.current);
    sound.core(filled.current.length);
    if(countVoice)sound.say(foundationLines.count(filled.current.length));
  }
  function tapHole(index:number) {
    if((!found||busy.current!=='ready')&&busy.current!=='short')return;
    insert(index);
    if(filled.current.length===missing)complete();
  }
  function choose(n:number) {
    if(busy.current!=='ready')return;
    if(answer.current===undefined){answer.current=n;first.current=classify(n);onChoice?.(n);}
    change('placing');
    setShutter(false);
    const {placed,open,spill:extra}=energyPlacement(total,held,n);
    if(open||extra)repairs.current++;
    const interval=reduced?65:165;
    for(let i=0;i<placed;i++)later(i*interval,()=>insert(held+i,false));
    later(placed*interval,()=>{
      if(extra){
        excess.current=extra;
        setSpill(extra);
        change('spill');
        sound.say(foundationLines.spare(extra));
      }else if(open){
        change('short');
        sound.say(foundationLines.open);
        if(repairs.current>=2)sound.say(foundationLines.insert,true);
      }else{
        sound.say(foundationLines.exact);
        complete();
      }
    });
  }
  function putBack(){
    if(busy.current!=='spill'||!excess.current)return;
    excess.current--;
    setSpill(excess.current);
    if(!excess.current)complete();
  }
  function reset(){
    if(busy.current!=='short'&&busy.current!=='spill')return;
    filled.current=[];excess.current=0;setGold([]);setSpill(0);change('ready');
  }
  const reveal=phase==='dots'||phase==='number'||phase==='done';
  const repair=phase==='short'||phase==='spill';
  const visible=stage==='C1'&&phase==='ready'?'smoke':stage==='C2'&&phase==='ready'&&shutter?'shutter':undefined;
  const line=phase==='short'?foundationLines.open:phase==='spill'?foundationLines.spare(spill):reveal?foundationLines.done(missing):prompt;
  return <section className="energy-panel" data-energy-step={stage} data-energy-phase={phase} data-energy-reduced={reduced||undefined}>
    <header className="energy-question"><h2>{line}</h2><Listen line={line}/></header>
    <div className="energy-case" data-dim={reveal||undefined}
      data-band={total>5&&held+gold.length>=5||undefined}
      data-preview={stage==='C2'&&phase==='ready'&&!shutter||undefined}>
      {indices(total).map(i=>{
        const existing=i<held,added=gold.includes(i);
        const state=existing?'blue':added?'gold':'empty';
        return <HapticButton key={i} className="energy-slot" data-energy-slot={state} data-shake={shake===i||undefined}
          data-example={phase==='short'&&repairs.current>=2&&i===indices(total).find(j=>j>=held&&!filled.current.includes(j))||undefined}
          label={existing?'もとから あるコア':added?'いれた コア':'あき '+(i-held+1)}
          disabled={reveal||added||(!existing&&(visible!==undefined||(!found&&phase!=='short')))}
          onClick={()=>{if(existing){setShake(i);later(240,()=>setShake(undefined));}else tapHole(i);}}>
          <span className="energy-core" aria-hidden="true"/>
        </HapticButton>;
      })}
      {visible&&<div className="energy-cover" data-cover={visible} aria-hidden="true"/>}
    </div>
    {visible==='shutter'&&<div className="energy-total"><b>{total}</b><Dots count={total}/></div>}
    <div className="energy-actions">
      {found&&!reveal&&<HapticButton className="energy-feed" label="コアを いれる"
        onClick={()=>tapHole(indices(total).find(i=>i>=held&&!filled.current.includes(i))??held)}>＋ <i/> </HapticButton>}
      {!found&&phase==='ready'&&choices.map(n=><HapticButton className="energy-card" key={n} data-energy-choice={n} label={String(n)}
        disabled={stage==='C2'&&!shutter} onClick={()=>choose(n)}>{n}{dots>0&&<span className="energy-cue" data-dots={dots}><Dots count={n}/></span>}</HapticButton>)}
      {phase==='spill'&&<div className="energy-tray" aria-label="あまった コア">
        {indices(spill).map(i=><HapticButton key={i} className="energy-spill" data-example={repairs.current>=2&&i===0||undefined} label="あまりを もどす" onClick={putBack}><i/></HapticButton>)}
      </div>}
      {repair&&<HapticButton className="energy-reset" onClick={reset}>↻ もういちど</HapticButton>}
      {reveal&&<div className="energy-reveal" aria-live="polite">
        {(!found||phase==='dots')&&<Dots count={missing}/>} {phase!=='dots'&&<strong data-energy-number={missing}>{missing}</strong>}
      </div>}
    </div>
  </section>;
}
