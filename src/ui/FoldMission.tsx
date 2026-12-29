import {LessonListen} from './LessonListen';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import { SampleAndWorkspace } from './SampleAndWorkspace';
import './ReferenceRounds.css';
import { sound } from '../audio/sound';
import { cleanTier2Input, tier2Solved, type Tier2Input } from '../game/tier2Practice';
import { foldCorrect, foldReflection, foldSolution, type FoldPattern, type FoldQuestion } from '../learning/fold';
import '../fold.css';

type Outcome=(first:boolean,energy:1|2|4,slips?:number)=>void;
type Props={
  question:FoldQuestion; progress?:Tier2Input; onProgress?:(input:Tier2Input)=>void;
  onCommit?:Outcome; onSolve:Outcome; reduced?:boolean; voiceAllowed?:boolean;
};
type Phase='play'|'reveal'|'done';
const x=(i:number,n:number)=>(i%n)*40+20;
const y=(i:number,n:number)=>Math.floor(i/n)*40+20;
const range=(n:number)=>Array.from({length:n},(_,i)=>i);
const ease=(t:number)=>t*t*(3-2*t);

function Marks({dots=[],diamonds=[],holes=false}:{dots?:readonly number[];diamonds?:readonly number[];holes?:boolean}){
  const n=holes?4:3;
  return <>{dots.map(i=><g key={i} transform={'translate('+x(i,n)+' '+y(i,n)+')'} data-fold-dot={i}>
    {holes?<><circle cy="1.6" r="12" fill="#fff8dc"/><circle r="11.5" fill="#132840" stroke="#876039" strokeWidth="2.5"/></>:
      <><circle cy="1" r="13" fill="#126bd1" stroke="#0c386e" strokeWidth="2.5"/>
        <path d="M-8 -2Q-6 -9 2 -8" fill="none" stroke="#85edff" strokeLinecap="round" strokeWidth="3.4"/></>}
  </g>)}
  {diamonds.map(i=><g key={i} transform={'translate('+x(i,3)+' '+y(i,3)+')'} data-fold-diamond={i}>
    <path d="M0 -15 15 0 0 15 -15 0Z" fill="#ee4c46" stroke="#92352d" strokeWidth="2.6" strokeLinejoin="round"/>
    <path d="M0 -11 0 0 -11 0Z" fill="#ffd5a6"/>
  </g>)}</>;
}
function Grid({cols=3,rows=3,ticket=false,clear=false}:{cols?:number;rows?:number;ticket?:boolean;clear?:boolean}){
  const w=40*cols,h=40*rows;
  return <>
    <rect width={w} height={h} rx="7" fill={ticket?'#ffe8a6':'#e4fbff'} fillOpacity={clear?.14:1}
      stroke={ticket?'#d18b36':'#63b3cc'} strokeWidth="3"/>
    <g stroke={ticket?'#bf8d47':'#67a4b6'} strokeWidth="1.6" opacity={clear?.52:.72}>
      {range(cols-1).map(i=><path key={i} d={'M'+(i+1)*40+' 0v'+h}/>)}
      {range(rows-1).map(i=><path key={i} d={'M0 '+(i+1)*40+'h'+w}/>)}
    </g>
    <path d={'M7 4H'+(w-7)} stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".75"/>
  </>;
}
function Seam({horizontal}:{horizontal:boolean}){
  return <g transform={horizontal?'rotate(90 80 80)':undefined}>
    <path d="M80 0V160" stroke="#bc6426" strokeWidth="4" strokeDasharray="7 4"/>
    <path d="M74 -4 80 4 86 -4M74 164 80 156 86 164Z" fill="#873e25"/>
  </g>;
}
function Unknown({cx,cy}:{cx:number;cy:number}){
  return <g transform={'translate('+cx+' '+cy+')'}>
    <circle r="21" fill="#184562" stroke="#79ddec" strokeWidth="2"/>
    <path d="M-7 -6C-7 -16 8 -16 8 -6C8 1 0 0 0 5M0 12v.2" stroke="#f1ffff" strokeWidth="5" strokeLinecap="round" fill="none"/>
  </g>;
}
function Overlay({q,t}:{q:FoldQuestion;t:number}){
  const offset=84*(1-ease(t));
  return <g data-fold-proof={t===1?'':undefined}>
    <g data-fold-panel="1" transform={'translate('+(-60-offset)+' -60)'}>
      <Grid/><Marks dots={q.first}/>
    </g>
    {t<1&&<path d="M-12 0h24M0 -12v24" fill="none" stroke="#ffed99" strokeWidth="6" strokeLinecap="round" opacity={Math.max(0,1-t*4)}/>}
    <g data-fold-panel="2" transform={'translate('+(-60+offset)+' -60)'}>
      {/* Clear film: tint only the portion beyond the bottom panel, so
          the lower marks remain visible while the sheets slide together. */}
      {offset>0&&<rect width={Math.min(120,2*offset)} x={Math.max(0,120-2*offset)} height="120" rx="7" fill="#d8f8ff" opacity=".87"/>}
      {t<1&&<Grid clear/>}<Marks diamonds={q.second}/>
    </g>
  </g>;
}
function Mirror({q,t}:{q:FoldQuestion;t:number}){
  const count=t===0?0:Math.min(q.first.length,Math.ceil(t*q.first.length));
  const lit=q.first.slice(0,count);
  return <g transform="translate(0 -60)">
    <g transform="translate(-124 0)"><Grid/></g>
    <g transform="translate(4 0)"><Grid/></g>
    <path d="M0 -5V125" stroke="#f7cc48" strokeWidth="7" strokeLinecap="round"/>
    <path d="M0 -3V123" stroke="#ffffde" strokeWidth="2.5" strokeDasharray="8 5"/>
    {!count&&<Unknown cx={64} cy={60}/>}
    {lit.map((i,k)=>{
      const dx=124-x(i,3),cy=y(i,3);
      return <g key={i} data-fold-pair={i}>
        <path d={'M'+(-dx)+' '+cy+'h'+2*dx} stroke="#077782" strokeWidth="2.6" strokeDasharray="4 4"/>
        {(t===1||k===count-1)&&[-dx,dx].map(cx=><circle key={cx} cx={cx} cy={cy} r="16.5"
          stroke="#ee9819" fill="#ffe45e" strokeWidth="2.7"/>)}
      </g>;
    })}
    <g transform="translate(-124 0)"><Marks dots={q.first}/></g>
    <g transform="translate(4 0)" data-fold-proof={t===1?'':undefined}>
      <Marks dots={lit.map(i=>foldReflection(q,i))}/>
    </g>
  </g>;
}
function Ticket({q,t}:{q:FoldQuestion;t:number}){
  const horizontal=q.axis==='horizontal',dx=horizontal?0:80,dy=horizontal?80:0;
  const w=160-dx,h=160-dy;
  const flap= -Math.cos(Math.PI*t);
  // The moving leaf starts face-down on the fixed half and ends face-up.
  // Project around the actual crease; holes ride the leaf, never the frame.
  const transform=horizontal?'translate(0 80) scale(1 '+flap+')':'translate(80 0) scale('+flap+' 1)';
  return <g transform="translate(-80 -80)" data-fold-proof={t===1?'':undefined}>
    <rect x={dx} y={dy} width={w} height={h} rx="7" fill="#f4c875" fillOpacity=".09"
      stroke="#efcd90" strokeWidth="2.7" strokeDasharray="8 5"/>
    {t===0&&<>
      <Unknown cx={dx+w/2} cy={dy+h/2}/>
      <path transform={horizontal?'rotate(90 80 80)':undefined} d="M57 8Q80 -17 103 8M103 -4V8H91"
        stroke="#f9c862" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
    </>}
    <Grid cols={w/40} rows={h/40} ticket/><Marks dots={q.first} holes/>
    {t>0&&<g data-fold-flap="" transform={transform}>
      <Grid cols={w/40} rows={h/40} ticket/>
      <rect width={w} height={h} rx="6" fill="#af592f" opacity={.38*(1-Math.abs(flap))}/>
      <g transform={'translate('+(-dx)+' '+(-dy)+')'}>
        <Marks dots={q.first.map(i=>foldReflection(q,i))} holes/>
      </g>
    </g>}
    <Seam horizontal={horizontal}/>
  </g>;
}

const location=(q:FoldQuestion,i:number)=>'うえから '+(Math.floor(i/q.size)+1)+'、ひだりから '+(i%q.size+1);
function describe(q:FoldQuestion,p:FoldPattern){
  return [...p.dots.map(i=>(q.mode==='unfold'?'あな':'まる')+'、'+location(q,i)),...p.diamonds.map(i=>'ひしがた、'+location(q,i))].join('。');
}
function Scene({q,t}:{q:FoldQuestion;t:number}){
  const frame=t===0?'before':t===1?'after':'moving';
  const title=t===1?describe(q,foldSolution(q)):
    (q.mode==='unfold'?(q.axis==='vertical'?'みぎが おりめ。':'したが おりめ。'):'')+
    describe(q,{dots:q.first,diamonds:q.second});
  const view=q.mode==='overlap'?'-153 -72 306 144':q.mode==='mirror'?'-136 -72 272 144':'-94 -94 188 188';
  return <svg role="img" aria-label={title} data-fold-frame={frame} viewBox={view}>
    {q.mode==='overlap'?<Overlay q={q} t={t}/>:q.mode==='mirror'?<Mirror q={q} t={t}/>:<Ticket q={q} t={t}/>}
  </svg>;
}

function Choice({q,p}:{q:FoldQuestion;p:FoldPattern}){
  const ticket=q.mode==='unfold';
  return <svg aria-hidden="true" viewBox={ticket?'-8 -8 176 176':'-8 -8 136 136'}>
    <Grid ticket={ticket} cols={q.size} rows={q.size}/>{ticket&&<Seam horizontal={q.axis==='horizontal'}/>}
    <Marks {...p} holes={ticket}/>
    {q.mode==='mirror'&&<path d="M-3 0V120" stroke="#f7cc48" strokeWidth="7" strokeLinecap="round"/>}
  </svg>;
}

export function FoldMission(props:Props){
  return <Round key={props.question.id} {...props}/>;
}

function Round({question:q,progress,onProgress,onCommit,onSolve,voiceAllowed=true,reduced}:Props){
  const title=useId();
  const gate=useAnswerScaffold();
  const input=useRef<Tier2Input>(cleanTier2Input(q,progress)??{id:q.id});
  const restored=useRef(tier2Solved(q,input.current)).current;
  const [phase,setPhase]=useState<Phase>(restored?'reveal':'play');
  const [t,setT]=useState(restored?1:0);
  const [wrong,setWrong]=useState<number>();
  const [hint,setHint]=useState(false);
  const committed=useRef(false),delivered=useRef(false),praised=useRef(restored);
  const solve=useRef(onSolve);
  solve.current=onSolve;
  const frozen=phase!=='play';
  const still=restored||!!reduced||(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
  const verified=t===1;
  function sync(next:Tier2Input){
    input.current=next;
    onProgress?.(next);
  }
  function outcome():Parameters<Outcome>{
    return [!input.current.wrong&&!input.current.assisted,2,input.current.wrong?1:0];
  }
  function commit(){
    if(committed.current)return;
    committed.current=true;
    gate.finish();
    onCommit?.(...outcome());
  }
  // An exit between saving the tap and latching it resumes the same proof.
  useLayoutEffect(()=>{if(restored)commit();},[restored]);

  function pick(choice:number){
    if(committed.current||!gate.canAnswer()||input.current.choice!==undefined)return;
    if(!foldCorrect(q,choice)){
      gate.wrong();
      if(!input.current.wrong)sync({...input.current,wrong:true});
      setWrong(choice);
      sound.effect('hint');
      return;
    }
    sync({...input.current,choice});
    commit();
    setWrong(undefined);
    setHint(false);
    if(still)setT(1);
    setPhase('reveal');
    sound.effect('connect');
  }
  function help(){
    if(committed.current)return;
    gate.support();
    if(!input.current.assisted)sync({...input.current,assisted:true});
    setHint(true);
    setWrong(undefined);
    sound.effect('hint');
    if(voiceAllowed)sound.say(q.hint);
  }

  useEffect(()=>{
    if(phase!=='reveal'||delivered.current)return;
    let frame:number|undefined,timer:ReturnType<typeof setTimeout>|undefined;
    function paint(cb:()=>void){
      if(typeof requestAnimationFrame==='function')frame=requestAnimationFrame(cb);
      else timer=setTimeout(cb,16);
    }
    if(verified){
      if(!praised.current){
        praised.current=true;
        if(voiceAllowed)sound.say(q.win);
      }
      // Show the actual completed geometry before navigating, including
      // time to compare both still frames. Longest praise MP3: 2.4 s.
      paint(()=>{timer=setTimeout(()=>{
        if(delivered.current)return;
        delivered.current=true;
        setPhase('done');
        solve.current(...outcome());
      },voiceAllowed&&!restored?2900:1300);});
    }else if(still)setT(1);
    else{
      let start:number|undefined;
      const draw=()=>{
        const now=performance.now();
        start??=now;
        const elapsed=Math.min(1,(now-start)/1100);
        setT(elapsed);
        if(elapsed<1)paint(draw);
      };
      paint(draw);
    }
    return ()=>{
      if(frame!==undefined)cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  },[phase,still,verified]);

  return <section className="fold-mission reference-round" data-screen="fold" data-fold-mission="" data-fold-mode={q.mode}
    data-fold-level={q.level} data-fold-axis={q.axis} data-fold-phase={phase} data-fold-verified={verified||undefined}
    data-fold-still={still||undefined} aria-labelledby={title}>
    <header className="fold-title">
      <h1 id={title}>{q.prompt}</h1>
      <LessonListen data-fold-listen="" voiceAllowed={voiceAllowed} caption={q.prompt} disabled={frozen} onReplay={()=>sound.say(q.voice)}/>
      <button type="button" data-fold-hint="" aria-label="ひんと" disabled={frozen} onClick={help}>💡</button>
    </header>
    <SampleAndWorkspace choosing className="fold-match"
      sample={
        <div className="fold-stage" data-compare={still&&verified||undefined}>
          {still&&verified&&<><Scene q={q} t={0}/><span aria-hidden="true">➜</span></>}
          <Scene q={q} t={t}/>
        </div>
      }
      workspace={
        <div className="fold-choices" role="group" aria-label="えらぼう">
          {gate.order(q.choices.map((p,i)=>({p,i}))).map(({p,i},position)=><button type="button" key={i} disabled={frozen||gate.locked} data-fold-choice={i}
            data-retry={!gate.active&&wrong===i||undefined} data-picked={frozen&&i===input.current.choice||undefined}
            aria-label={(position+1)+'ばん。'+describe(q,p)} onClick={()=>pick(i)}>
            <Choice q={q} p={p}/>
          </button>)}
        </div>
      }
    />
    <div className="fold-feedback" role="status" aria-atomic="true">
      {verified?q.win:wrong!==undefined?'もういちど みてみよう':hint?q.hint:''}
    </div>
  </section>;
}
