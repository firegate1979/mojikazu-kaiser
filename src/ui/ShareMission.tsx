import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useAnswerScaffold } from './AnswerScaffold';
import { sound } from '../audio/sound';
import type { ShareInput } from '../game/sharePractice';
import {
  editShareProgress, newShareProgress, readShareProgress, SHARE_DEPOT, shareAllAssigned,
  shareComplete, shareCopy, sharePairsReady, type ShareAction, type ShareClassification, type ShareDestination,
  type SharePair, type ShareProgress, type ShareQuestion,
} from '../learning/share';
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
  {value:'shortage',comparison:'passengers',label:'ざせきが たりない',compared:'おきゃくさんが おおい'},
  {value:'exact',comparison:'same',label:'ぴったり',compared:'おなじ'},
  {value:'surplus',comparison:'seats',label:'ざせきが あまる',compared:'ざせきが おおい'},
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

function Person() {
  return <svg viewBox="0 0 40 40" aria-hidden="true" className="share-person">
    <path d="M8 34v-4a6 6 0 0 1 6-6h12a6 6 0 0 1 6 6v4z" fill="#77bde5" stroke="#b7ecff" strokeWidth="1.5"/>
    <circle cx="20" cy="16.4" r="8.5" fill="#ffdcb5" stroke="#f4e8d0" strokeWidth="1"/>
    <path d="M12 14v-2c1-5 4-7 8-7 4 0 7 2 8 7v1c-4 0-6-2-8-4-2 3-5 4-8 5z" fill="#514254"/>
    <path d="M16.4 16v1.3m7.2-1.3v1.3m-5.8 3.3c1.4 1.1 3 1.1 4.4 0" stroke="#37364b" strokeWidth="1.4" strokeLinecap="round" fill="none"/>
  </svg>;
}
function Seat() {
  return <svg viewBox="0 0 40 40" aria-hidden="true" className="share-seat">
    <rect x="13" y="5" width="14" height="19" rx="4" fill="#b8bfdf" stroke="#e1e5fc" strokeWidth="1.4"/>
    <path d="M11 21h18l3 7a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z" fill="#8498ce" stroke="#dae7ff" strokeWidth="1.4" strokeLinejoin="round"/>
    <path d="M14 31v4m12-4v4m-14-8h16" fill="none" stroke="#e1edff" strokeWidth="1.8" strokeLinecap="round"/>
    <path d="M16 9h8v6h-8z" fill="#d9e9ff" opacity=".67"/>
  </svg>;
}
function RelationIcon({value}:{value:ShareClassification}) {
  return <span className="share-relation-icon" aria-hidden="true">
    {value==='shortage'?<Person/>:value==='surplus'?<Seat/>:
      <svg viewBox="0 0 44 29" aria-hidden="true">
        <path d="M13 16h18" stroke="#ffdb7b" strokeWidth="3.1" strokeLinecap="round"/>
        <circle cx="10" cy="9" r="4.5" fill="#ffdbad"/>
        <path d="M3 24v-4a7 7 0 0 1 14 0v4z" fill="#7bc7ea" stroke="#c2eeff" strokeWidth="1.1"/>
        <rect x="29" y="5" width="11" height="14" rx="3" fill="#c8cdeb" stroke="#e2eeff" strokeWidth="1.1"/>
        <path d="M27 17h15v5H27zm3 5v4m9-4v4" stroke="#e2eeff" strokeWidth="1.3" fill="#8e9bce"/>
      </svg>}
  </span>;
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
  return <div className="share-field">
    <div className="share-row-names" aria-hidden="true"><span>おきゃくさん</span><span>ざせき</span></div>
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
          <span className="share-car-icon" aria-hidden="true">{waiting?'⌂':'▰'}</span>
          <span className="share-car-name">{waiting?'しゃこ':idxs(place+1).map(()=> '・').join('')+'しゃりょう'}</span>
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
      <h1 id={title}><span aria-hidden="true">{q.level===4?'🚃':'🎫'}</span> {q.prompt}</h1>
      <div className="share-help">
        <button type="button" data-share-listen="" aria-label="きく" disabled={frozen||!voiceAllowed}
          onClick={()=>sound.say(q.voice)}><span aria-hidden="true">🔊</span></button>
        <button type="button" data-share-hint="" aria-label="ヒント" disabled={frozen}
          onClick={showHint}><span aria-hidden="true">💡</span></button>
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
            aria-pressed={pressed} disabled={frozen||!paired} onClick={()=>edited({type:'classify',value:entry.value})}>
            <RelationIcon value={entry.value}/><span>{label}</span>
          </button>;
        })}
      </div>}
      <div className="share-actions">
        <button type="button" data-share-undo="" aria-label="もどす" disabled={frozen||!undoCount} onClick={undo}>
          <span aria-hidden="true">↶</span> もどす
        </button>
        <button type="button" data-share-detach="" aria-label={q.level===4?'にもつを おろす':'つなぎを はずす'}
          disabled={frozen||canDetach()===undefined} onClick={detach}>
          <span aria-hidden="true">−</span> {q.level===4?'おろす':'はずす'}
        </button>
        <button type="button" data-share-confirm="" aria-label="できた" disabled={frozen||gate.locked||!allowed} onClick={confirm}>
          <span aria-hidden="true">✓</span> できた！
        </button>
      </div>
      <div className="share-feedback" role="status" aria-atomic="true">{feedback}</div>
    </div>
  </section>;
}
