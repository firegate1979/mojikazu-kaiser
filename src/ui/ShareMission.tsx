import {useFirstCogAnswer} from '../cog/observation';
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import { sound } from '../audio/sound';
import type { ShareInput } from '../game/sharePractice';
import {
  editShareProgress, newShareProgress, readShareProgress, SHARE_DEPOT, shareAllAssigned,
  shareComplete, shareCopy, sharePairsReady, type ShareAction, type ShareClassification, type ShareDestination,
  type SharePair, type ShareProgress, type ShareQuestion,
} from '../learning/share';
import { PlayCue } from './PlayCue';
import '../share.css';

type Outcome=(first:boolean,energy:1|2|4,slips?:number)=>void;
type Props={
  question:ShareQuestion;
  progress?:ShareInput;
  onProgress?:(value:ShareInput)=>void;
  onCommit?:Outcome;
  onSolve:Outcome;
  voiceAllowed?:boolean;
  reduced?:boolean;
};
type Selection={row:'passenger'|'seat'|'cargo'; index:number};
type Phase='play'|'reveal'|'done';

const ordinals=['ひとつめ','ふたつめ','みっつめ','よっつめ','いつつめ','むっつめ','ななつめ','やっつめ'] as const;
const countWords=['なし','ひとつ','ふたつ','みっつ','よっつ','いつつ','むっつ','ななつ','やっつ'] as const;
const indexName=(n:number)=>ordinals[n]??'つぎ';
const howMany=(n:number)=>countWords[n]??'たくさん';
const oneToOne=[
  {value:'shortage',comparison:'passengers',scene:'たっている こが いる',label:'ざせきが たりない',compared:'おきゃくさんが おおい'},
  {value:'exact',comparison:'same',scene:'みんな すわれた。あいている いすは ないよ',label:'ぴったり',compared:'おなじ'},
  {value:'surplus',comparison:'seats',scene:'あいている いすが ある',label:'ざせきが あまる',compared:'ざせきが おおい'},
] as const;
const tints=['#ffd676','#77d5ff','#ff9c9c','#9ceac6','#cbb5ff','#ffad73','#eae188'];
const marks=['●','◆','▲','■','✦','⬢','♥'];
const itemColors=['#f5b959','#74c8eb','#a2dec0','#f5969e','#c2a6ec','#f2ca86','#9dcde9'];
const paint=(v:string)=>({'--share-ink':v}) as CSSProperties;
const idxs=(n:number)=>Array.from({length:n},(_,i)=>i);

function initial(q:ShareQuestion,progress?:ShareInput):ShareInput {
  const saved=progress?.id===q.id?progress:undefined;
  return {id:q.id,state:readShareProgress(q,saved?.state)??newShareProgress(q),
    ...(saved?.assisted?{assisted:true}:{}),...(saved?.wrong?{wrong:saved.wrong}:{})};
}

// Two places in a train compartment. The left-hand passenger is a stable
// reference; only the right-hand situation changes. No question value,
// true counts, result, colour code or current pairing enters the drawing.
function Chair() {
  return <g data-chair="" stroke="#233d64" strokeWidth="1.8" strokeLinejoin="round">
    <path d="M-13 44v12h5V44m16 0v12h5V44" fill="#bcd3ef"/>
    <rect x="-16" y="18" width="32" height="25" rx="7" fill="#389fdf"/>
    <path d="M-12 32v-8q0-3 4-3H8q4 0 4 3v8" stroke="#8fe9ff" fill="#61caf7"/>
    <path d="M-15 37h30l4 7q1 5-4 5h-30q-5 0-4-5z" fill="#2784cb"/>
    <path d="M-15 36h30l3 7h-36z" fill="#8fe9ff"/>
  </g>;
}
function Rider({standing=false}:{standing?:boolean}) {
  return <g data-rider={standing?'standing':'seated'} stroke="#48334b" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
    {standing
      ? <path d="M-7 34v18l-4 1v3h9l2-17 2 17h9v-3l-4-1V34z" fill="#354469"/>
      : <path d="M-9 39v9q5 3 8 0l1-6 1 6q3 3 8 0v-9z" fill="#354469"/>}
    <g transform={standing?'translate(0 -7)':undefined}>
      <path d="M-10 38v-5q0-6 10-6t10 6v9h-20z" fill="#ffb347"/>
      <path d="M-5 33h10m-10 4h10" stroke="#fff6c5" strokeWidth="2"/>
      {standing ? <g className="share-waving">
        <path d="M8 31q6 5 9-6" strokeWidth="6" fill="none"/>
        <path d="M8 31q6 5 9-6" stroke="#ffd1a1" strokeWidth="4" fill="none"/>
        <circle cx="17" cy="24" r="3.5" fill="#ffd1a1"/>
      </g>:<circle cx="10" cy="37" r="3.3" fill="#ffd1a1"/>}
      <circle cx="-10" cy="37" r="3.3" fill="#ffd1a1"/>
      <circle cy="20" r="11.5" fill="#ffdbb3"/>
      <path d="M-11 18Q-13 8 0 8q12 0 11 10-6-1-9-6-2 5-13 6Z" fill="#70483b"/>
      <path d="M-4 20v1m8-1v1m-7 3q3 4 6 0" strokeWidth="2" fill="none"/>
      <path d="M-8 23h1m14 0h1" stroke="#f29385" strokeWidth="2.4"/>
    </g>
  </g>;
}
function Person() {
  return <svg viewBox="-15 5 30 39" aria-hidden="true" className="share-person">
    <g transform="translate(0 5) scale(.85)"><Rider/></g>
  </svg>;
}
function Seat() {
  return <svg viewBox="-21 16 42 42" aria-hidden="true" className="share-seat"><Chair/></svg>;
}
function SeatScene({value}:{value:ShareClassification}) {
  return <svg aria-hidden="true" data-share-scene={value} viewBox="0 0 104 64">
    <rect x="1" y="1" width="102" height="62" rx="9" fill="#eaf8fe"/>
    <path d="M1 47h102v7q0 9-9 9H10q-9 0-9-9z" fill="#bcd5e5"/>
    {[26,76].map(x=><ellipse key={x} cx={x} cy="56" rx="19" ry="3" fill="#8da9bd"/>)}
    <g transform="translate(26 1)"><Chair/><Rider/></g>
    <g transform="translate(76 1)">
      {value!=='shortage'&&<Chair/>}
      {value!=='surplus'&&<Rider standing={value==='shortage'}/>}
    </g>
  </svg>;
}
function Vehicle({waiting}:{waiting:boolean}) {
  return <svg className="share-car-icon" aria-hidden="true" viewBox="0 0 64 32" stroke="#132a42" strokeWidth="2" strokeLinejoin="round">
    {waiting ? <>
      <path d="M11 28V12l21-9 21 9v16z" fill="#ffe4ad"/>
      <path d="M5 12 32 1l27 11-2 5-25-9L7 17z" fill="#ef8063"/>
      <path d="M19 28V15h26v13" fill="#574452"/>
    </> : <>
      <rect x="6" y="4" width="52" height="21" rx="4" fill="#63dbf5"/>
      <path d="M6 17h52v5H6z" fill="#ffdc65" stroke="none"/>
      <path d="M11 9h10v5H11zm16 0h10v5H27zm16 0h10v5H43z" fill="#2e5d82" stroke="none"/>
      <circle cx="17" cy="25" r="5" fill="#82a7c2"/><circle cx="47" cy="25" r="5" fill="#82a7c2"/>
    </>}
  </svg>;
}
function Crate({index,mini=false}:{index:number;mini?:boolean}) {
  return <svg viewBox="0 0 38 38" className={mini?'share-crate-mini':'share-crate'} aria-hidden="true" data-share-crate="">
    <path d="M4 10 17 4l17 5-13 6z" fill={itemColors[index%itemColors.length]} stroke="#d7e8fa" strokeWidth=".65"/>
    <path d="M4 10l17 5v18L4 28z" fill={itemColors[index%itemColors.length]} stroke="#e2edfb" strokeWidth="1"/>
    <path d="M21 15 34 9v19l-13 5z" fill="#b78453" stroke="#ddddda" strokeWidth=".8"/>
    <path d="M10 8l15 5 5-2-15-5z" fill="#ffedb5" opacity=".8"/>
    <text x="12.5" y="24.7" textAnchor="middle" dominantBaseline="central" fill="#1b2e44"
      fontSize="10.5" fontWeight="800">{marks[index%marks.length]}</text>
  </svg>;
}

type Segment={p:number;s:number;x1:number;y1:number;x2:number;y2:number};
function PairBoard({q,pairs,selected,pick,frozen,ready,hint}:{
  q:ShareQuestion; pairs:readonly SharePair[]; selected?:Selection; pick:(value:Selection)=>void;
  frozen:boolean; ready:boolean; hint:boolean;
}) {
  const host=useRef<HTMLDivElement>(null);
  const passengers=useRef<(HTMLButtonElement|null)[]>([]), seats=useRef<(HTMLButtonElement|null)[]>([]);
  const [segments,setSegments]=useState<{w:number;h:number;links:Segment[]}>({w:0,h:0,links:[]});
  const pairByPassenger=new Map(pairs);
  const pairBySeat=new Map(pairs.map(([p,s])=>[s,p]));
  useLayoutEffect(()=>{
    const field=host.current;
    if(!field) return;
    const measure=()=>{
      const frame=field.getBoundingClientRect();
      if(!frame.width || !frame.height) return;
      const links=pairs.flatMap(([p,s])=>{
        const a=passengers.current[p]?.getBoundingClientRect(), b=seats.current[s]?.getBoundingClientRect();
        if(!a || !b) return [];
        return [{p,s,x1:a.left+a.width/2-frame.left,y1:a.bottom-frame.top-5,
          x2:b.left+b.width/2-frame.left,y2:b.top-frame.top+5}];
      });
      setSegments(was=>was.w===frame.width && was.h===frame.height &&
        was.links.length===links.length && was.links.every((l,i)=>{
          const n=links[i];
          return l.p===n.p&&l.s===n.s&&l.x1===n.x1&&l.y1===n.y1&&l.x2===n.x2&&l.y2===n.y2;
        }) ? was : {w:frame.width,h:frame.height,links});
    };
    measure();
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(measure):undefined;
    observer?.observe(field);
    const strips=field.querySelectorAll('.share-strip');
    strips.forEach(el=>observer?.observe(el));
    window.addEventListener('resize',measure);
    return ()=>{observer?.disconnect();window.removeEventListener('resize',measure);};
  },[pairs,q.wider]);
  const row=(kind:'passenger'|'seat')=>{
    const isPerson=kind==='passenger';
    const word=isPerson?'おきゃくさん':'ざせき';
    const count=isPerson?q.passengers:q.seats;
    const map=isPerson?pairByPassenger:pairBySeat;
    const refs=isPerson?passengers:seats;
    const spread=q.wider===undefined?'regular':q.wider===(isPerson?'passengers':'seats')?'wide':'compact';
    return <div className={'share-strip share-strip-'+kind} data-share-row={kind} data-share-spread={spread}
      role="group" aria-label={word}>
      {idxs(count).map(index=>{
        const other=map.get(index), paired=other!==undefined;
        const pairId=isPerson?index:other??index;
        const unmatched=ready&&!paired;
        const pressed=selected?.row===kind&&selected.index===index;
        const glyph={ [isPerson?'data-share-passenger':'data-share-seat']:index };
        return <button {...glyph} type="button" key={index} ref={node=>{refs.current[index]=node;}}
          className="share-token" disabled={frozen} aria-pressed={pressed}
          data-share-paired={other} data-share-armed={pressed||undefined}
          data-share-free={hint&&!paired||undefined} style={paired?paint(tints[pairId%tints.length]):undefined}
          aria-label={indexName(index)+'の '+word+(paired?'、'+indexName(other)+'の '+(isPerson?'ざせき':'おきゃくさん')+'と つながった':unmatched?'、のこっている':'')}
          onClick={()=>pick({row:kind,index})}>
          {isPerson?<Person/>:<Seat/>}
          {paired&&<b className="share-paired-mark" aria-hidden="true">{marks[pairId%marks.length]}</b>}
          {unmatched&&<i className="share-unmatched" data-share-unmatched={kind} data-share-index={index}
            aria-hidden="true">◌</i>}
        </button>;
      })}
    </div>;
  };
  return <div className="share-field" data-share-picking={selected?.row} data-share-ready={ready||undefined}>
    <div className="share-pair-field" ref={host}>
      {row('passenger')}
      {row('seat')}
      {segments.w>0&&segments.h>0&&<svg className="share-lines" aria-hidden="true"
        viewBox={`0 0 ${segments.w} ${segments.h}`}>
        {segments.links.map(l=>{
          // Any matching is legal, so crossing links are inevitable.
          // Different middle bands avoid all reverse-order wires stacking at
          // one point; color plus the identical end witness traces each pair.
          const middle=(l.y1+l.y2)/2+(l.p-(q.passengers-1)/2)*2.2;
          const path=`M ${l.x1} ${l.y1} C ${l.x1} ${middle}, ${l.x2} ${middle}, ${l.x2} ${l.y2}`;
          return <g key={l.p+':'+l.s} style={paint(tints[l.p%tints.length])}>
            <path className="share-link-halo" d={path}/>
            <path className="share-link-wire" data-share-link="" data-share-from={l.p} data-share-to={l.s}
              pathLength={1} d={path}/>
          </g>;
        })}
      </svg>}
    </div>
  </div>;
}

function destinationName(place:ShareDestination){
  return place===null?'まだ うごかしていない':place===SHARE_DEPOT?'しゃこ':indexName(place)+'の しゃりょう';
}
function CargoBoard({q,destinations,selected,frozen,pick,assign}:{
  q:ShareQuestion; destinations:readonly ShareDestination[]; selected?:Selection; frozen:boolean;
  pick:(value:Selection)=>void; assign:(place:ShareDestination)=>void;
}) {
  const places=[...idxs(q.carriages),SHARE_DEPOT];
  return <>
    <div className="share-tray" data-share-tray="" role="group" aria-label="にもつを えらぶ">
      {idxs(q.passengers).map(index=>{
        const assigned=destinations[index];
        const pressed=selected?.row==='cargo'&&selected.index===index;
        return <button type="button" key={index} className="share-token share-cargo-token" disabled={frozen}
          aria-label={indexName(index)+'の にもつ、'+destinationName(assigned)} aria-pressed={pressed}
          data-share-cargo={index} data-share-assigned={assigned===null?undefined:assigned===SHARE_DEPOT?'depot':assigned}
          data-share-armed={pressed||undefined} onClick={()=>pick({row:'cargo',index})}>
          {assigned===null?<Crate index={index}/>:
            <span className="share-recess" data-share-recess="" aria-hidden="true">
              {marks[index%marks.length]}
            </span>}
        </button>;
      })}
    </div>
    <div className="share-yard" style={{'--share-destinations':places.length} as CSSProperties}
      role="group" aria-label="にもつを のせる ばしょ">
      {places.map(place=>{
        const waiting=place===SHARE_DEPOT;
        const value=waiting?'depot':place;
        const load=destinations.flatMap((dest,index)=>dest===place?[index]:[]);
        return <button type="button" key={place} className={'share-car'+(waiting?' share-waiting':'')}
          aria-label={destinationName(place)+'、にもつ '+howMany(load.length)}
          disabled={frozen} data-share-destination={value} onClick={()=>assign(place)}>
          <Vehicle waiting={waiting}/>
          <span className="share-load" data-share-load={value} aria-hidden="true">
            {load.map(index=><span key={index} data-share-load-item={index} data-share-remainder={waiting||undefined}>
              <Crate index={index} mini/>
            </span>)}
          </span>
          {!waiting&&<span className="share-wheels" aria-hidden="true"/>}
        </button>;
      })}
    </div>
  </>;
}

export function ShareMission(props:Props) {
  return <ShareRound key={props.question.id} {...props}/>;
}

function ShareRound({question:q,progress,onProgress,onCommit,onSolve,voiceAllowed=true,reduced}:Props) {
  const recordSpacing=useFirstCogAnswer('conservationLengthBias');
  const title=useId();
  const gate=useAnswerScaffold();
  const [input,setInput]=useState(()=>initial(q,progress));
  const latest=useRef(input);
  const [selected,setSelected]=useState<Selection>();
  const choice=useRef<Selection|undefined>(undefined);
  const [feedback,setFeedback]=useState('');
  const [hint,setHint]=useState(false);
  const [phase,setPhase]=useState<Phase>('play');
  const accepted=useRef(false);
  const lastWrong=useRef<string|undefined>(undefined);
  const history=useRef<ShareProgress[]>([]);
  const [undoCount,setUndoCount]=useState(0);
  const outcome=useRef<Parameters<Outcome>|undefined>(undefined);
  const solve=useRef(onSolve);
  solve.current=onSolve;

  function choose(next?:Selection){ choice.current=next;setSelected(next); }
  function sync(next:ShareInput) {
    latest.current=next;
    setInput(next);
    onProgress?.(next);
  }
  function edited(action:ShareAction) {
    if(accepted.current) return false;
    const prior=latest.current;
    const state=editShareProgress(q,prior.state,action);
    if(state===prior.state) return false;
    history.current=[...history.current.slice(-13),prior.state];
    setUndoCount(history.current.length);
    sync({...prior,state});
    setFeedback('');
    setHint(false);
    return true;
  }
  function undo() {
    if(accepted.current) return;
    const state=history.current.pop();
    if(!state) return;
    setUndoCount(history.current.length);
    sync({...latest.current,state});
    choose();
    setFeedback('');
    setHint(false);
  }
  function pick(next:Selection) {
    if(accepted.current) return;
    const prior=choice.current;
    if(prior?.row===next.row && prior.index===next.index) {choose();return;}
    if(next.row==='cargo' || !prior || prior.row===next.row || prior.row==='cargo') {
      choose(next);
      return;
    }
    const p=next.row==='passenger'?next.index:prior.index;
    const s=next.row==='seat'?next.index:prior.index;
    // Both directions use the same explicit, validated graph transaction.
    // Selecting a used endpoint teaches how to unlink; it never counts as a wrong answer.
    if(edited({type:'pair',passenger:p,seat:s})) {
      choose();
      sound.effect('connect');
      if(voiceAllowed && (q.level===2 || q.level===3) && sharePairsReady(q,latest.current.state)) {
        sound.say(q.level===3?shareCopy.compareRows:shareCopy.compareSeats);
      }
    } else {
      const graph=latest.current.state;
      const usedPassenger=graph.kind==='pairs' && graph.pairs.some(([used])=>used===p);
      choose(usedPassenger?{row:'passenger',index:p}:{row:'seat',index:s});
      setFeedback('つないだ ところは はずせるよ');
    }
  }
  function assign(place:ShareDestination) {
    const chosen=choice.current;
    if(chosen?.row!=='cargo' || accepted.current) {
      if(!accepted.current) setFeedback('にもつを さきに えらんでね');
      return;
    }
    if(edited({type:'assign',passenger:chosen.index,destination:place})) sound.effect('small');
    choose();
  }
  function canDetach() {
    if(!selected) return undefined;
    const state=input.state;
    if(state.kind==='cars') return selected.row==='cargo'&&state.destinations[selected.index]!==null?selected.index:undefined;
    return state.pairs.find(([p,s])=>selected.row==='passenger'?p===selected.index:s===selected.index)?.[0];
  }
  function detach(){
    const i=canDetach();
    if(i===undefined) return;
    if(input.state.kind==='cars') edited({type:'assign',passenger:i,destination:null});
    else edited({type:'unpair',passenger:i});
    choose();
  }
  function showHint(){
    if(accepted.current) return;
    gate.support();
    const next=latest.current;
    if(!next.assisted) sync({...next,assisted:true});
    setHint(true);
    setFeedback(q.hint);
    sound.effect('hint');
    if(voiceAllowed) sound.say(q.hint);
  }

  const paired=input.state.kind==='pairs'&&sharePairsReady(q,input.state);
  const allowed=input.state.kind==='cars'?shareAllAssigned(q,input.state):
    paired&&(q.level===1 || input.state.classification!==undefined);
  function confirm(){
    if(accepted.current || !gate.canAnswer()) return;
    const live=latest.current;
    const ready=live.state.kind==='cars' ? shareAllAssigned(q,live.state) :
      sharePairsReady(q,live.state)&&(q.level===1||live.state.classification!==undefined);
    if(!ready) return;
    if(q.level===3&&q.wider&&live.state.kind==='pairs'&&!live.wrong&&!live.assisted&&!gate.assisted)
      recordSpacing(live.state.classification===(q.wider==='passengers'?'shortage':'surplus'));
    if(!shareComplete(q,live.state)) {
      const stamp=JSON.stringify(live.state);
      if(lastWrong.current!==stamp) {
        lastWrong.current=stamp;
        gate.wrong();
        sync({...live,wrong:Math.min(16,(live.wrong??0)+1)});
        sound.effect('hint');
      }
      setFeedback(q.level===4?'しゃりょうの かずを くらべてね':'のこった ほうを みてみよう');
      return;
    }
    accepted.current=true;
    gate.finish();
    // The parent can validate and latch this exact local arrangement before
    // moving on. Only an explicit successful check enters reveal.
    sync(live);
    const first=!live.assisted && !live.wrong;
    const result:Parameters<Outcome>=[first,2,live.wrong??0];
    outcome.current=result;
    choose();
    setPhase('reveal');
    setFeedback(q.win);
    onCommit?.(...result);
    sound.effect(q.level===4?'rail':'connect');
    if(voiceAllowed) sound.say(q.win);
  }
  useEffect(()=>{
    if(phase!=='reveal') return;
    const still=reduced || (typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    let timer:ReturnType<typeof setTimeout>|undefined;
    const afterPaint=()=>{
      timer=setTimeout(()=>{
        const done=outcome.current;
        if(!done) return;
        outcome.current=undefined;
        setPhase('done');
        solve.current(...done);
      },still?180:460);
    };
    // React has committed the actual linked/loaded artwork before we start
    // the small reveal hold. An exit cancels both pending callbacks.
    const frame=typeof requestAnimationFrame==='function'?requestAnimationFrame(afterPaint):undefined;
    if(frame===undefined) afterPaint();
    return ()=>{
      if(frame!==undefined) cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  },[phase,reduced]);

  const frozen=phase!=='play';
  const pairedState=input.state.kind==='pairs'?input.state:undefined;
  const comparisons=(q.level===2||q.level===3)&&pairedState;
  return <section className="share-mission" data-screen="share" data-share-mission="" data-share-level={q.level}
    data-share-phase={phase} data-share-motion={reduced?'still':undefined} aria-labelledby={title}>
    <header className="share-heading">
      <h1 id={title} aria-label={q.prompt}>
        <span aria-hidden="true" className="share-demo">
          {q.level===4?<><Crate index={0}/> → <Vehicle waiting={false}/><Vehicle waiting/></>:
            <><Person/> ↔ <Seat/></>}
        </span>
        {q.level===4?'わけよう':paired && comparisons?'どの え？':'つなごう'}
      </h1>
      <div className="share-help">
        <button type="button" data-share-listen="" aria-label="きく" disabled={frozen||!voiceAllowed}
          onClick={()=>sound.say(paired&&comparisons ? q.level===3?shareCopy.compareRows:shareCopy.compareSeats : q.voice)}><PlayCue name="listen"/></button>
        <button type="button" data-share-hint="" aria-label="ヒント" disabled={frozen}
          onClick={showHint}><PlayCue name="hint"/></button>
      </div>
    </header>
    {pairedState?<PairBoard {...{q,pairs:pairedState.pairs,selected,pick,frozen,ready:paired,hint:hint||(!frozen&&gate.guide===2)}}/>:
      input.state.kind==='cars'&&<CargoBoard {...{q,destinations:input.state.destinations,selected,frozen,pick,assign}}/>}
    <div className="share-controls">
      {comparisons&&<div className="share-relationships" role="group"
        aria-label={q.level===3?'おおい ほうを えらぶ':'ざせきは どうかな'}>
        {gate.order(oneToOne).map(entry=>{
          const label=q.level===3?entry.compared:entry.label, pressed=comparisons.classification===entry.value;
          return <button type="button" key={entry.value} data-share-relationship={entry.value}
            data-share-compare={q.level===3?entry.comparison:undefined} aria-label={label}
            aria-description={entry.scene} aria-pressed={pressed} disabled={frozen||!paired} onClick={()=>{
              if(!edited({type:'classify',value:entry.value})) return;
              sound.effect('small');
              // Neutral, recorded cue for the now-lit check button. Selecting a
              // picture is reversible; only confirm performs an assessment.
              if(voiceAllowed && gate.canAnswer()) sound.say('ひかっている ものを タッチ！');
            }}>
            <SeatScene value={entry.value}/>
            {pressed&&<i aria-hidden="true" className="share-ticked"><PlayCue name="check"/></i>}
          </button>;
        })}
      </div>}
      <div className="share-actions">
        <button type="button" data-share-undo="" aria-label="もどす" disabled={frozen||!undoCount} onClick={undo}>
          <PlayCue name="undo"/>
        </button>
        <button type="button" data-share-detach="" aria-label={q.level===4?'にもつを おろす':'つなぎを はずす'}
          disabled={frozen||canDetach()===undefined} onClick={detach}>
          <PlayCue name={q.level===4?'unload':'unpair'}/>
        </button>
        <button type="button" data-share-confirm="" aria-label="できた" disabled={frozen||gate.locked||!allowed} onClick={confirm}>
          <PlayCue name="check"/>
        </button>
      </div>
      <div className="share-feedback" role="status" aria-atomic="true">{feedback}</div>
    </div>
  </section>;
}
