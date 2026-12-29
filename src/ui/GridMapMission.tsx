import {LessonListen} from './LessonListen';
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import { sound } from '../audio/sound';
import { cleanGridMapInput, gridMapInputSolved, type GridMapInput } from '../game/gridMapPractice';
import { gridMapCorrect, gridMapPath, type GridDir, type GridMapQuestion } from '../learning/gridMap';
import '../gridMap.css';

type Outcome=(first:boolean, energy:1|2|4, slips?:number)=>void;
type Props={
  question:GridMapQuestion;
  progress?:GridMapInput;
  onProgress?:(input:GridMapInput)=>void;
  onCommit?:Outcome;
  onSolve:Outcome;
  voiceAllowed?:boolean;
  reduced?:boolean;
};
type Phase='play'|'reveal'|'done';
const directions={
  U:{degrees:0,name:'うえ'},R:{degrees:90,name:'みぎ'},D:{degrees:180,name:'した'},L:{degrees:270,name:'ひだり'},
};
const indices=(n:number)=>Array.from({length:n},(_,i)=>i);
const row=(i:number,cols:number)=>Math.floor(i/cols);
const cellCenter=(i:number,cols:number)=>((i%cols)*100+50)+','+(row(i,cols)*100+50);
const pos=(i:number,cols:number)=>'translate('+(i%cols)*100+'%,'+row(i,cols)*100+'%)';

function Star(){
  return <svg viewBox="0 0 32 32" aria-hidden="true" className="gm-star">
    <path d="M16 2 20.4 11 30 12.5 23 19.4 24.8 29 16 24.6 7.2 29 9 19.4 2 12.5 11.6 11Z"
      fill="#ffca39" stroke="#6f4314" strokeWidth="2.4" strokeLinejoin="round"/>
    <path d="M16 5.5 19 12 26 13.5 17 16 12.2 21 13.1 14.8 7.5 13.5 13 12Z" fill="#fff69f"/>
  </svg>;
}
function Flag(){
  return <svg viewBox="0 0 44 44" aria-hidden="true" className="gm-flag">
    <ellipse cx="14" cy="37" rx="11" ry="4" fill="#172945"/>
    <path d="M13 36V5" stroke="#152c45" strokeWidth="5" strokeLinecap="round"/>
    <path d="M14 6Q21 2 28 6T42 5L37 14 42 24Q35 26 28 23T14 24Z"
      fill="#fa574f" stroke="#fff9df" strokeWidth="2" strokeLinejoin="round"/>
    <circle cx="25" cy="14.5" r="4" fill="#fff5e4"/>
  </svg>;
}
function Station(){
  return <svg viewBox="0 0 56 50" className="gm-station" aria-hidden="true">
    <ellipse cx="28" cy="43" rx="25" ry="5" fill="#213f54" opacity=".35"/>
    <rect x="7" y="15" width="42" height="26" rx="2.5" fill="#fff2ca" stroke="#344669" strokeWidth="2"/>
    <path d="m3 19 6-11h38l6 11v2H3Z" fill="#368fc0" stroke="#274a70" strokeWidth="2" strokeLinejoin="round"/>
    <path d="M8 16h40" stroke="#7cd4ed" strokeWidth="2"/>
    <path d="M19 18 28 5l9 13" fill="#faf1dc" stroke="#264b6f" strokeWidth="2.4" strokeLinejoin="round"/>
    <circle cx="28" cy="15.6" r="3" fill="#224769"/>
    <path d="M12 26h6v8h-6zm26 0h6v8h-6zM22 26h12v15H22z" fill="#244c71"/>
    <path d="M28 26v15" stroke="#8ecadc" strokeWidth="1.4"/>
    <path d="M5 42h46" stroke="#344669" strokeWidth="3.6" strokeLinecap="round"/>
  </svg>;
}
function Train(){
  return <svg viewBox="0 0 56 56" aria-hidden="true" className="gm-engine">
    <ellipse cx="28" cy="50" rx="22" ry="5" fill="#18354e" opacity=".45"/>
    <path d="M18 40 11 51h34l-7-11Z" fill="#566680" stroke="#22344f" strokeWidth="3"/>
    <rect x="8" y="4" width="40" height="42" rx="11" fill="#fff6d8" stroke="#152e54" strokeWidth="3"/>
    <path d="M9.5 27h37v10h-37Z" fill="#e9584d"/>
    <rect x="13" y="11" width="30" height="15" rx="5" fill="#133358"/>
    <path d="M28 12v13M16 20l6-6m9 8 8-8" stroke="#78bed6" strokeWidth="2"/>
    <rect x="23" y="6" width="10" height="3" rx="1.5" fill="#ffbc26"/>
    <circle cx="16" cy="32" r="3.3" fill="#fff59a"/><circle cx="40" cy="32" r="3.3" fill="#fff59a"/>
    <path d="M23 39h10" stroke="#1b3552" strokeWidth="3" strokeLinecap="round"/>
  </svg>;
}

function Arrow({dir}:{dir:GridDir}){
  return <svg viewBox="0 0 32 32" aria-hidden="true" className="gm-arrow">
    <path d="M16 2 30 16h-9v13H11V16H2Z" transform={'rotate('+directions[dir].degrees+' 16 16)'}
      fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
  </svg>;
}
function Count({n}:{n:number}){
  return <span className="gm-count" aria-hidden="true">
    <b>{n}</b><span>{indices(n).map(i=><i key={i}/>)}</span>
  </span>;
}
const commandText=(steps:readonly GridDir[])=>steps.map(d=>directions[d].name).join('、');
function Commands({steps,completed,active}:{steps:readonly GridDir[];completed:number;active:boolean}){
  return <>{steps.map((d,i)=><span className="gm-command" key={i} data-gridmap-arrow={d}
    data-follow={active ? i<completed?'past':i===completed?'now':undefined:undefined}><Arrow dir={d}/></span>)}</>;
}

function Cue({q,completed,accepted,wrong,pick}:{
  q:GridMapQuestion; completed:number; accepted:boolean; wrong?:number; pick:(i:number)=>void;
}){
  const gate=useAnswerScaffold();
  if(q.mode==='reverse')return <div className="gm-options" role="group" aria-label="やじるしを えらぼう">
    {gate.order(q.choices.map((steps,i)=>({steps,i}))).map(({steps,i})=>{
      const selected=accepted&&i===q.answer;
      return <button type="button" key={i} data-gridmap-choice={i} aria-label={commandText(steps)}
        disabled={accepted||gate.locked} data-retry={!gate.active&&wrong===i||undefined} data-picked={selected||undefined} onClick={()=>pick(i)}>
        <Commands steps={steps} completed={completed} active={selected}/>
      </button>;
    })}
  </div>;
  if(q.mode==='predict')return <div className="gm-cue" role="img" data-gridmap-commands="" aria-label={commandText(q.steps)}>
    <Star/><Commands steps={q.steps} completed={completed} active={accepted}/><b aria-hidden="true">?</b>
  </div>;
  if(q.mode==='neighbor')return <div className="gm-cue gm-near" aria-hidden="true" data-axis={q.cols===1?'y':'x'}>
    <Star/><Arrow dir={q.cols===1?'D':'R'}/><b>?</b>
  </div>;
  return <div className="gm-cue" aria-hidden="true">
    {q.rows>1&&<span className="gm-ticket" data-axis="y"><Arrow dir="D"/><Count n={row(q.target,q.cols)+1}/></span>}
    {q.cols>1&&<span className="gm-ticket" data-axis="x"><Arrow dir="R"/><Count n={q.target%q.cols+1}/></span>}
  </div>;
}

/** Rail geometry is in fixed logical cells, never measured from a rotated camera.
 * Both the rail drawing and the train use the centres of these same touch cells. */
function Track({q,visited}:{q:GridMapQuestion;visited:readonly number[]}) {
  const horizontal=indices(q.rows).map(i=>'M50 '+(50+i*100)+'h'+(q.cols-1)*100);
  const vertical=indices(q.cols).map(i=>'M'+(50+i*100)+' 50v'+(q.rows-1)*100);
  const rails=[...(q.cols>1?horizontal:[]),...(q.rows>1?vertical:[])].join(' ');
  return <svg aria-hidden="true" className="gm-rails" viewBox={'0 0 '+(q.cols*100)+' '+(q.rows*100)}
    preserveAspectRatio="none" fill="none">
    <path d={rails} stroke="#416c75" strokeWidth="24" strokeDasharray="5 6"/>
    <path d={rails} stroke="#355567" strokeWidth="16"/>
    <path d={rails} stroke="#d5e0d5" strokeWidth="12"/>
    <path d={rails} stroke="#506675" strokeWidth="6"/>
    {visited.length>1&&<polyline data-gridmap-trail="" points={visited.map(i=>cellCenter(i,q.cols)).join(' ')}
      stroke="#ffee79" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"/>}
  </svg>;
}
function cellName(q:GridMapQuestion,i:number){
  const place=q.rows===1?'ひだりから '+(i+1)+'ばんめ':q.cols===1?'うえから '+(i+1)+'ばんめ':
    'うえから '+(row(i,q.cols)+1)+'だんめ、ひだりから '+(i%q.cols+1)+'れつめ';
  return place+(q.start===i?'、ほし':q.mode==='reverse'&&q.target===i?'、はた':'');
}

export function GridMapMission(props:Props){
  return <Round key={props.question.id} {...props}/>;
}

function Round({question:q,progress,onProgress,onCommit,onSolve,voiceAllowed=true,reduced}:Props){
  const title=useId();
  const gate=useAnswerScaffold();
  const input=useRef<GridMapInput>(cleanGridMapInput(q,progress)??{id:q.id});
  const restored=useRef(gridMapInputSolved(q,input.current)).current;
  const [phase,setPhase]=useState<Phase>(restored?'reveal':'play');
  const [step,setStep]=useState(restored?q.steps.length:0);
  const [mistake,setMistake]=useState<number>();
  const [hint,setHint]=useState(false);
  const train=useRef<HTMLDivElement>(null);
  const committed=useRef(false);
  const delivered=useRef(false);
  const praised=useRef(restored);
  const solve=useRef(onSolve);
  solve.current=onSolve;
  const frozen=phase!=='play';
  const movement=q.mode==='predict'||q.mode==='reverse';
  const route=movement?gridMapPath(q):[q.start];
  const at=route[step];
  const arrived=frozen&&step===q.steps.length;
  const still=restored || !!reduced || (typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);

  function outcome():Parameters<Outcome>{
    return [!input.current.wrong&&!input.current.assisted,2,input.current.wrong?1:0];
  }
  function commit(){
    if(committed.current)return;
    committed.current=true;
    gate.finish();
    onCommit?.(...outcome());
  }
  // Recovery at the narrow write-before-latch boundary uses the same
  // idempotent parent transaction. There is never a new question or reward.
  useLayoutEffect(()=>{ if(restored)commit(); },[restored]);
  function sync(next:GridMapInput){input.current=next;onProgress?.(next);}
  function showHint(){
    if(committed.current)return;
    gate.support();
    if(!input.current.assisted)sync({...input.current,assisted:true});
    setMistake(undefined);
    setHint(true);
    sound.effect('hint');
    if(voiceAllowed)sound.say(q.hint);
  }
  function pick(i:number){
    if(committed.current||!gate.canAnswer()||input.current.choice!==undefined)return;
    if(!gridMapCorrect(q,i)){
      gate.wrong();
      if(!input.current.wrong)sync({...input.current,wrong:true});
      setMistake(i);
      sound.effect('hint');
      return;
    }
    sync({...input.current,choice:i});
    commit();
    setMistake(undefined);
    setHint(false);
    if(still)setStep(q.steps.length);
    setPhase('reveal');
    sound.effect(movement?'rail':'connect');
  }

  useEffect(()=>{
    if(phase!=='reveal'||delivered.current)return;
    let frame:number|undefined,timer:ReturnType<typeof setTimeout>|undefined;
    const paint=(cb:()=>void)=>{
      if(typeof requestAnimationFrame==='function')frame=requestAnimationFrame(cb);
      else timer=setTimeout(cb,16);
    };
    if(arrived){
      if(!praised.current){
        praised.current=true;
        if(voiceAllowed)sound.say(q.win);
      }
      // Hold the painted destination before handing off, even on a short
      // or reduced-motion round. Unmounting cancels both callbacks.
      paint(()=>{timer=setTimeout(()=>{
        if(delivered.current)return;
        delivered.current=true;
        setPhase('done');
        solve.current(...outcome());
      },still?220:520);});
    } else if(still){
      setStep(q.steps.length);
    } else {
      const from=route[step],to=route[step+1];
      const x=from%q.cols,y=row(from,q.cols),dx=to%q.cols-x,dy=row(to,q.cols)-y;
      // A slow frame can complete at most one edge. Each stop gets its own
      // painted frame before the next turn. Percentages survive live resize.
      let start:number|undefined;
      const ride=()=>{
        const now=performance.now();
        start??=now;
        const f=Math.min(1,(now-start)/330),t=f*f*(3-2*f);
        if(train.current)train.current.style.transform='translate('+((x+t*dx)*100)+'%,'+((y+t*dy)*100)+'%)';
        if(f<1)paint(ride);
        else setStep(step+1);
      };
      timer=setTimeout(()=>paint(ride),step===0?135:95);
    }
    return ()=>{
      if(frame!==undefined)cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  },[phase,step,still,arrived]);

  const guideRow=hint||(!frozen&&gate.guide===2);
  const message=arrived?q.win:mistake!==undefined?'もういちど みてみよう':hint?q.hint:'';
  const reverse=q.mode==='reverse';
  return <section className="gm-mission" data-screen="gridMap" data-gridmap-mission="" data-gridmap-level={q.level}
    data-gridmap-mode={q.mode} data-gridmap-phase={phase} data-gridmap-step={step} data-gridmap-still={still||undefined}
    data-line={q.rows===1?'horizontal':q.cols===1?'vertical':undefined} aria-labelledby={title}>
    <header className="gm-heading">
      <h1 id={title}>{q.mode==='intersection'
        ? q.prompt.split('、').map((part,i)=><span key={i}>{part}{i===0?'、':''}</span>)
        : q.prompt}</h1>
      <div className="gm-help">
        <LessonListen data-gridmap-listen="" voiceAllowed={voiceAllowed} caption={q.prompt} disabled={frozen} onReplay={()=>sound.say(q.voice)}/>
        <button type="button" data-gridmap-hint="" aria-label="ヒント" disabled={frozen} onClick={showHint}>
          <span aria-hidden="true">💡</span>
        </button>
      </div>
    </header>
    <Cue q={q} completed={step} accepted={frozen} wrong={mistake} pick={pick}/>
    <div className="gm-map" role="group" aria-label="えきの ちず" data-gridmap-board=""
      style={{'--gm-cols':q.cols,'--gm-rows':q.rows} as CSSProperties}>
      {q.rows>1&&<div className="gm-axis gm-axis-y" data-axis="y" aria-hidden="true">
        <Arrow dir="D"/>{indices(q.rows).map(i=>
          <span key={i} data-gridmap-row={i} data-tell={guideRow&&q.mode==='intersection'&&i===row(q.target,q.cols)||undefined}>
            <Count n={i+1}/>
          </span>)}
      </div>}
      {q.cols>1&&<div className="gm-axis gm-axis-x" data-axis="x" aria-hidden="true">
        <Arrow dir="R"/>{indices(q.cols).map(i=>
          <span key={i} data-gridmap-col={i}><Count n={i+1}/></span>)}
      </div>}
      <div className="gm-cells">
        <Track q={q} visited={route.slice(0,step+1)}/>
        {indices(q.cols*q.rows).map(i=>{
          const start=q.start===i,goal=reverse&&q.target===i;
          const arrivedHere=arrived&&q.target===i;
          const reached=step>0&&route.slice(0,step+1).includes(i);
          return <button type="button" key={i} className="gm-cell" disabled={reverse||frozen||gate.locked} aria-label={cellName(q,i)}
            data-gridmap-cell={i} data-gridmap-start={start||undefined} data-gridmap-goal={goal||undefined}
            data-retry={!gate.active&&!reverse&&mistake===i||undefined} data-picked={arrivedHere||undefined} data-visited={reached||undefined}
            data-tell={guideRow&&(q.mode==='intersection'?row(i,q.cols)===row(q.target,q.cols):start)||undefined}
            onClick={()=>pick(i)}>
            <span className="gm-platform">
              {goal?<Flag/>:<Station/>}
              {start&&<Star/>}
            </span>
          </button>;
        })}
        {movement&&<div className="gm-train" ref={train} style={{transform:pos(at,q.cols)}} aria-hidden="true"
          data-gridmap-train={at} data-gridmap-step={step}><Train/></div>}
      </div>
    </div>
    <div className="gm-feedback" role="status" aria-atomic="true">{message}</div>
  </section>;
}
