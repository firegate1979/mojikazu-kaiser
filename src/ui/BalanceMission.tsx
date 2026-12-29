import {LessonListen} from './LessonListen';
import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import {sound} from '../audio/sound';
import {cleanTier2Input,tier2Solved,type Tier2Input} from '../game/tier2Practice';
import {balanceCorrect,lowerPan,type BalanceQuestion,type Cargo,type Pan,type Scale} from '../learning/balance';
import '../balance.css';

type Outcome=(first:boolean,energy:1|2|4,slips?:number)=>void;
type Props={
  question:BalanceQuestion; progress?:Tier2Input; onProgress?:(state:Tier2Input)=>void;
  onCommit?:Outcome; onSolve:Outcome; voiceAllowed?:boolean; reduced?:boolean;
};
const parcel={
  star:{name:'ほし',ink:'#924215',paint:'#ffac35',size:1},
  heart:{name:'はあと',ink:'#8d2941',paint:'#ff6678',size:.77},
  moon:{name:'つき',ink:'#424484',paint:'#758ffc',size:.9},
};
const tilt={left:-15,right:15,even:0};
const slope={left:'ひだりが さがる',right:'みぎが さがる',even:'まっすぐ'};
const ease=(x:number)=>{const t=Math.max(0,Math.min(x,1));return t*t*(3-2*t);};

function Parcel({cargo,mark}:{cargo:Cargo;mark?:boolean}) {
  const {ink,paint,size}=parcel[cargo];
  return <g transform={'scale('+size+')'} data-balance-cargo={cargo}>
    {mark&&<rect x="-39" y="-68" width="78" height="73" fill="none" rx="13" stroke="#60fff7"
      strokeDasharray="7 5" strokeWidth="4"/>}
    <path d="M-33-52-23-62H29L34-57V-7L26 0H-29L-33-4Z" fill={ink} stroke="#15253e"
      strokeWidth="3" strokeLinejoin="round"/>
    <path d="M-32-52-23-60H29L22-52Z" fill="#fff7da"/>
    <rect x="-32" y="-53" width="57" height="52" rx="6" fill={paint} stroke={ink} strokeWidth="2"/>
    <path d="M-27-48H20V-6H-27Z" fill="none" stroke="#fffce5" strokeOpacity=".62" strokeWidth="2"/>
    <path d="M27-48 32-53V-9L27-4" fill={paint} opacity=".55"/>
    <g transform="translate(-3.5 -27)" fill="#fffbe0" stroke={ink} strokeWidth="2.6" strokeLinejoin="round">
      {cargo==='star'?<path d="M0-19 5-7 18-6 9 3 11 16 0 10-11 16-9 3-18-6-5-7Z"/>:
        cargo==='heart'?<path d="M0 16C-38-10-10-25 0-12C10-25 38-10 0 16Z"/>:
        <path d="M7-16A17 17 0 1 0 15 9C-1 12-7-7 7-16Z"/>}
    </g>
  </g>;
}

function blockPosition(i:number,n:number) {
  // A centred row of up to three and a centred second row of up to two.
  const count=i<3?Math.min(n,3):n-3;
  return [(i%3-(count-1)/2)*26,i<3?0:-26];
}
function Blocks({count,before=count,drop=1,mark=0}:{count:number;before?:number;drop?:number;mark?:number}){
  return <>{Array.from({length:count},(_,i)=>{
    const [x,y]=blockPosition(i,count);
    const [oldX]=i<before?blockPosition(i,before):[x];
    const added=i>=before;
    return <g key={i} data-balance-block="" data-added={added||undefined}
      opacity={added?drop:1} transform={'translate('+(oldX+(x-oldX)*drop)+' '+(y-(added?(1-drop)*22:0))+')'}>
      <rect x="-12" y="-24" width="24" height="24" rx="4" fill="#ec902d" stroke="#783d1f" strokeWidth="1.8"/>
      <rect x="-10.5" y="-23" width="19" height="19" rx="3" fill="#ffda63" stroke="#fff6bb" strokeWidth="1.6"/>
      <circle cx="-1" cy="-13" r="3.8" fill="#a55d26"/>
      {mark>0&&i>=count-mark&&<rect x="-12" y="-25" width="25" height="25" rx="5" stroke="#49f6fa"
        strokeWidth="3" fill="none"/>}
    </g>;
  })}</>;
}
function panName(p:Pan){return p.cargo?parcel[p.cargo].name:p.weight+'こ';}
function beamName(b:Scale,angle:number) {
  return 'ひだり '+panName(b.left)+'、みぎ '+panName(b.right)+'、'+slope[angle<0?'left':angle>0?'right':'even'];
}

/** The pivot is fixed. Both pan pivots are exactly one radius from the
 * fulcrum at every frame; the trays themselves remain horizontal. */
const arm=94,cx=150,cy=103;
function Beam({beam,angle,sample=false,verified=false,drop=1,previous,mark,help,equivalent}:{
  beam:Scale;angle:number;sample?:boolean;verified?:boolean;drop?:number;
  previous?:Scale;mark?:Cargo;help?:boolean;equivalent?:readonly [Cargo,Cargo];
}) {
  const radians=angle*Math.PI/180;
  const delta=Math.abs(beam.left.weight-beam.right.weight);
  return <svg viewBox="0 0 300 158" role={sample?undefined:'img'} aria-hidden={sample||undefined}
    aria-label={sample?undefined:beamName(beam,angle)}
    data-balance-scale={sample?undefined:''} data-balance-verified={verified||undefined}
    data-balance-angle={sample?undefined:angle}>
    {!sample&&<>
      <path d="M12 103H288" stroke={help?'#ffeb96':'#83bbd6'} strokeDasharray="6 6" strokeWidth="2"/>
      <ellipse cx="150" cy="148" rx="85" ry="6" fill="#11263c" opacity=".64"/>
    </>}
    <path d="M119 147 143 99Q150 90 157 99L181 147Z" fill="#78c7da" stroke="#152e45" strokeWidth="4"/>
    <path d="M134 142 150 111 166 142Z" fill="#275e77"/>
    <rect x="108" y="142" height="9" width="84" rx="4" fill="#7db4ce" stroke="#163952" strokeWidth="3"/>
    <g transform={'rotate('+angle+' '+cx+' '+cy+')'}>
      <rect x={cx-arm} y={cy-6} width={2*arm} height="12" rx="4" fill="#ffb438" stroke="#642e11" strokeWidth="3"/>
      <path d="M56 100H244" stroke="#fff8ae" strokeWidth="3"/>
      {[-1,1].map(sign=><g key={sign} stroke="#723e22" strokeWidth="3">
        {[1,2,3].map(i=><path key={i} d={'M'+(cx+sign*i*arm/4)+' 101v6'}/>)}
      </g>)}
    </g>
    {(['left','right'] as const).map((side,i)=>{
      const p=beam[side],distance=i?arm:-arm;
      const light=!p.cargo&&!previous&&delta>0&&lowerPan(beam)!==side;
      return <g key={side} transform={'translate('+(cx+distance*Math.cos(radians))+' '+(cy+distance*Math.sin(radians))+')'}>
        <rect x="-44" y="-9" width="88" height="12" rx="5" data-balance-pan={side}
          fill={verified?'#8bffc0':'#d7eff9'} stroke="#183a55" strokeWidth="3"/>
        <circle cy="-2" r="4.5" fill="#7299b7" stroke="#183a55" strokeWidth="2"/>
        <g transform={'translate(0 '+(-10-(p.cargo?(1-drop)*7:0))+')'}>
          {p.cargo?<Parcel cargo={p.cargo} mark={mark===p.cargo}/>:
            <Blocks count={p.weight} before={previous?.[side].weight} drop={drop}
              mark={help&&!light?delta:0}/>}
          {light&&<text y={p.weight?-31:-8} textAnchor="middle" fontSize="30" fontWeight="900" fill="#ffef95">+?</text>}
        </g>
      </g>;
    })}
    <circle cx={cx} cy={cy} r="13" fill="#f9dd92" stroke="#153651" strokeWidth="4"/>
    <circle cx={cx} cy={cy} r="6" fill="#48526a" stroke="#8c5928" strokeWidth="2"/>
    {equivalent&&<g data-balance-equal="" transform="translate(150 35)">
      <rect x="-48" y="-25" width="96" height="47" rx="12" fill="#173751" stroke="#60fff7" strokeWidth="2"/>
      <path d="M-8-5h16m-16 8h16" stroke="#60fff7" strokeWidth="5" strokeLinecap="round"/>
      <g transform="translate(-27 15) scale(.5)"><Parcel cargo={equivalent[0]}/></g>
      <g transform="translate(27 15) scale(.5)"><Parcel cargo={equivalent[1]}/></g>
    </g>}
    {verified&&<g transform={equivalent?'translate(150 103) scale(.75)':'translate(150 40)'}>
      <circle r="20" fill="#a3f8ce" stroke="#175954" strokeWidth="3"/>
      <path d="M-10 0-3 8 11-7" fill="none" stroke="#135641" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/>
    </g>}
  </svg>;
}

function option(q:BalanceQuestion,value:string) {
  if(q.mode==='unit')return {label:value+'こ',image:<svg viewBox="0 0 88 62" aria-hidden="true">
    <g transform="translate(44 57)"><Blocks count={Number(value)}/></g></svg>};
  if(q.mode==='equal'){
    const angle=tilt[value as keyof typeof tilt];
    return {label:beamName(q.proof,angle),image:<Beam beam={q.proof} angle={angle} sample/>};
  }
  const cargo=value as Cargo;
  return {label:parcel[cargo].name,image:<svg viewBox="0 0 76 68" aria-hidden="true">
    <g transform="translate(38 65)"><Parcel cargo={cargo}/></g></svg>};
}

export function BalanceMission(props:Props){return <Round key={props.question.id} {...props}/>;}
function Round({question:q,progress,onProgress,onCommit,onSolve,reduced=false,voiceAllowed=true}:Props){
  const heading=useId();
  const gate=useAnswerScaffold();
  const input=useRef<Tier2Input>(cleanTier2Input(q,progress)??{id:q.id});
  const restored=useRef(tier2Solved(q,input.current)).current;
  const committed=useRef(false),delivered=useRef(false),praised=useRef(restored);
  const solve=useRef(onSolve);
  solve.current=onSolve;
  const [phase,setPhase]=useState<'play'|'reveal'|'done'>(restored?'reveal':'play');
  const [wrong,setWrong]=useState<number>();
  const [hint,setHint]=useState(false);
  const [elapsed,setElapsed]=useState(restored?1:0);
  const still=restored||reduced||(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
  const frozen=phase!=='play',settled=frozen&&(still||elapsed===1);
  function outcome():Parameters<Outcome> {
    return [!input.current.wrong&&!input.current.assisted,2,input.current.wrong?1:0];
  }
  function sync(value:Tier2Input){input.current=value;onProgress?.(value);}
  function commit(){
    if(committed.current)return;
    committed.current=true;
    gate.finish();
    onCommit?.(...outcome());
  }
  useLayoutEffect(()=>{if(restored)commit();},[restored]);
  function help(){
    if(committed.current)return;
    gate.support();
    if(!input.current.assisted)sync({...input.current,assisted:true});
    setHint(true);setWrong(undefined);
    sound.effect('hint');
    if(voiceAllowed)sound.say(q.hint);
  }
  function pick(choice:number){
    if(committed.current||!gate.canAnswer()||input.current.choice!==undefined)return;
    if(!balanceCorrect(q,choice)){
      gate.wrong();
      if(!input.current.wrong)sync({...input.current,wrong:true});
      setWrong(choice);
      sound.effect('hint');
      return;
    }
    sync({...input.current,choice});
    commit();
    setHint(false);setWrong(undefined);setPhase('reveal');
    sound.effect('connect');
  }
  useEffect(()=>{
    if(phase!=='reveal'||delivered.current)return;
    let frame:number|undefined,timer:ReturnType<typeof setTimeout>|undefined;
    const paint=(fn:()=>void)=>{
      if(typeof requestAnimationFrame==='function')frame=requestAnimationFrame(fn);
      else timer=setTimeout(fn,16);
    };
    if(settled) {
      if(!praised.current){
        praised.current=true;
        if(voiceAllowed)sound.say(q.win);
      }
      // The actual settled pan positions are in the DOM before this hold.
      // Reduced mode switches from clue to settled proof without motion.
      paint(()=>{timer=setTimeout(()=>{
        if(delivered.current)return;
        delivered.current=true;
        setPhase('done');solve.current(...outcome());
      },voiceAllowed&&!restored?(q.mode==='equal'?3500:3000):1450);});
    } else {
      let origin:number|undefined;
      const step=()=>{
        const now=performance.now();
        origin??=now;
        const fraction=Math.min(1,(now-origin)/680);
        setElapsed(fraction);
        if(fraction<1)paint(step);
      };
      paint(step);
    }
    return ()=>{if(frame!==undefined)cancelAnimationFrame(frame);clearTimeout(timer);};
  },[phase,settled,still]);

  const t=settled?1:elapsed;
  const unit=q.mode==='unit',double=q.clues.length===2;
  const start=unit?tilt[lowerPan(q.clues[0])]:0,end=tilt[lowerPan(q.proof)];
  const angle=start+(end-start)*ease((t-.3)/.7);
  const shared=double?[q.clues[0].left.cargo,q.clues[0].right.cargo].find(c=>
    c===q.clues[1].left.cargo||c===q.clues[1].right.cargo):undefined;
  const equalBeam=q.clues.find(b=>lowerPan(b)==='even');
  const replacement=equalBeam&&shared&&(equalBeam.left.cargo===shared?equalBeam.right.cargo:equalBeam.left.cargo);
  return <section className="bl-mission" data-screen="balance" data-balance-mission="" data-balance-level={q.level}
    data-balance-mode={q.mode} data-balance-phase={phase} data-balance-still={still||undefined}
    data-pair={double||undefined} aria-labelledby={heading}>
    <header className="bl-head">
      <h1 id={heading}>{q.prompt}</h1>
      <LessonListen data-balance-listen="" voiceAllowed={voiceAllowed} caption={q.prompt} disabled={frozen} onReplay={()=>sound.say(q.voice)}/>
      <button type="button" data-balance-hint="" aria-label="ひんと" disabled={frozen}
        onClick={help}><span aria-hidden="true">💡</span></button>
    </header>
    <div className="bl-scene" data-two={double&&!frozen||undefined}>
      {!frozen?q.clues.map((beam,i)=><Beam key={i} beam={beam} angle={tilt[lowerPan(beam)]}
          mark={hint||gate.guide===2?shared:undefined} help={hint}/>):
        <Beam beam={q.proof} angle={angle} drop={ease(t/.3)} verified={settled}
          mark={replacement} equivalent={shared&&replacement?[shared,replacement]:undefined} previous={unit?q.clues[0]:undefined}/>}
    </div>
    <div className="bl-options" role="group" aria-label={q.prompt}>
      {gate.order(q.options.map((value,i)=>({value,i}))).map(({value,i})=>{
        const {label,image}=option(q,value);
        return <button type="button" key={value} data-balance-choice={i} aria-label={label}
          data-picked={frozen&&q.answer===i||undefined} data-retry={!gate.active&&wrong===i||undefined}
          onClick={()=>pick(i)} disabled={frozen||gate.locked}>{image}</button>;
      })}
    </div>
    <div className="bl-feedback" role="status">{settled?q.win:hint||wrong!==undefined?q.hint:''}</div>
  </section>;
}
