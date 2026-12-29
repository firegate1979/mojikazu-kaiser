import { useState } from 'react';
import {PlayCue} from './PlayCue';
import { sound } from '../audio/sound';
import type { JourneyTour } from '../game/journeyV1';
import type { WorldId } from '../game/worlds';
import { HapticButton as Tap } from './HapticButton';
import './AdventureMap.css';

// No Save, route table or hidden destinations in this component. A cloud has
// neither a world id nor a destination-specific label or asset.
export type JournalStop = {kind:'cloud'} | {
  kind:'cleared'|'frontier'; worldId:WorldId; name:string; stamped:boolean;
  canReplay:boolean; canRide:boolean; selected?:boolean;
};

type Props = {
  stops:JournalStop[];
  tour:JourneyTour;
  initialChoice?:WorldId;
  onSwitch?:()=>void;
  resume?:'ride'|'gate'|'reward';
  onResume:()=>void;
  onTravel:(worldId:WorldId)=>void;
  onReplay:(worldId:WorldId)=>void;
  onPractice:()=>void;
};

const cloudShapes=[
  'M12 49 27 28 36 41 53 20 76 49Z',
  'M14 48 32 36 47 44 65 30 78 48M35 27q11-11 19 0',
  'M18 48v-13l11-8 10 8v13m7 0V28l9-7 10 7v20',
  'M19 48h54M26 47V38l9-7 8 6 10-13 14 23',
  'M18 48V35h9v-8h9v21m19 0V23h9v12h9v13',
  'M44 20v32m-14-24 28 18m0-18L30 46',
  'M18 48q12-22 29-20 14 1 26 20M44 28v21',
  'M60 24a15 15 0 1 0 10 22 19 19 0 0 1-10-22Z',
  'M24 33h12m-6-6v12m29 0h14m-7-7v14',
  'M20 42q25-21 53 0M36 40a14 14 0 1 0 28 0 14 14 0 1 0-28 0Z',
];
function Cloud({onInspect,index}:{onInspect:()=>void;index:number}){
  const [bounce,setBounce]=useState(0);
  return <button type="button" data-map-cloud="" className="atlas-cloud" aria-label="このさきは おたのしみ"
    onClick={()=>{setBounce(n=>n+1);onInspect();}}>
    <svg key={bounce} className={bounce?"atlas-cloud-bounce":undefined} aria-hidden="true" viewBox="0 0 92 64">
      <path d="M21 58a16 16 0 0 1-3-32A23 23 0 0 1 59 16a16 16 0 0 1 21 12A16 16 0 0 1 72 58Z"
        stroke="#84a5ba" strokeWidth="3" fill="#d5e7f2"/>
      <path d="M15 35q7-5 12-2a15 15 0 0 1 26-11" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round"/>
    <path d={cloudShapes[index%cloudShapes.length]} fill="none" stroke="#6086a4" strokeWidth="2.8" opacity=".4"
        strokeLinejoin="round" strokeLinecap="round"/>
    </svg><b aria-hidden="true">?</b>
  </button>;
}

// Cut-paper souvenirs. Only the stamp requested by an opened stop is drawn.
function Souvenir({id}:{id:WorldId}) {
  switch(id){
    case 'ocean': return <>
      <circle cx="19" cy="20" r="10" fill="#ffdd69"/>
      <path fill="#fff6cd" d="M12 42h56v23H12z"/>
      <path stroke="#146587" strokeWidth="4" d="M9 43h62M21 25v32m37-32v32M11 36Q19 34 21 25Q40 51 58 25Q64 33 69 35" fill="none"/>
      <path fill="#00a5c8" d="M10 56q8-8 15 0t15 0 15 0 15 0v11H10Z"/>
    </>;
    case 'dino': return <>
      <path fill="#ffe79a" d="M19 47Q13 29 23 22Q36 27 30 39L15 24Z"/>
      <path d="M9 47Q15 56 27 42Q35 35 44 41Q49 38 46 25C42 8 72 11 68 25Q66 31 55 28Q64 57 48 57V66H40V56H32V66H24V56Q13 55 9 47" fill="#299467" stroke="#175949" strokeWidth="2"/>
      <circle cx="57" cy="20" r="2.5" fill="#132e37"/><path d="M29 45l5 5 4-8 4 6" stroke="#bef58f" fill="none" strokeWidth="3"/>
    </>;
    case 'volcano':return <>
      <path d="M7 62l20-35h22l24 35Z" fill="#703f53"/>
      <path d="M27 26h22l10 16-13-6-7 13-5-14-16 6Z" fill="#ff6033"/>
      <path d="M37 20l-6-6m12 6 4-8M23 24l-6-2" stroke="#c54223" strokeWidth="5" strokeLinecap="round"/>
    </>;
    case 'abyss':return <>
      <path d="M12 23Q22 25 35 30L39 24 44 30Q60 24 68 24C52 37 57 48 42 49L35 66 37 49Q27 49 12 23" fill="#173b6c"/>
      <path d="M31 40q9 11 18 0" stroke="#80eff8" fill="none" strokeWidth="3"/>
      <g stroke="#fff" fill="none" strokeWidth="2"><circle cx="22" cy="48" r="4"/><circle cx="16" cy="40" r="2"/><circle cx="59" cy="19" r="3"/></g>
    </>;
    case 'toy':return <>
      <rect fill="#fc6e3c" x="15" y="39" width="24" height="24" rx="4"/>
      <path d="M40 41 27 26 40 13 54 26Z" fill="#2876c4"/>
      <circle cx="53" cy="50" r="12" fill="#ec3880"/><circle cx="50" cy="46" r="4" fill="#ffc2df"/>
      <path d="M25 46v10m-5-5h10" stroke="#fff4b6" strokeWidth="3"/>
    </>;
    case 'city':return <>
      <path d="M12 46h56v15H12zM30 25h20v34H30z" fill="#fdf4da"/>
      <path d="M21 27 40 9 59 27ZM8 48 18 34 30 48ZM51 48 63 34 72 48Z" fill="#b54752"/>
      <circle cx="40" cy="36" r="8" fill="#fff" stroke="#714266" strokeWidth="2"/>
      <path d="M40 30v6l5 2M40 52v10" fill="none" stroke="#714266" strokeWidth="3"/>
    </>;
    case 'desert':return <>
      <circle cx="53" cy="26" r="12" fill="#ed7738"/>
      <path d="M8 60 33 22 59 60Z" fill="#c1692e"/><path d="M8 60 33 22 40 60Z" fill="#ffce58"/>
      <path d="M38 60 57 36 71 60Z" fill="#b4552b"/><path d="M38 60 57 36 56 60Z" fill="#fab539"/>
    </>;
    case 'snow':return <>
      <path fill="#4b73c5" d="M8 58 34 18 50 42 59 32 72 58Z"/>
      <path fill="white" d="M20 40 34 18 45 36 36 33 32 39 28 35ZM48 45 59 32 67 48 59 42Z"/>
      <path d="M11 56Q32 63 68 57" fill="none" stroke="#eefefa" strokeWidth="7"/>
    </>;
    case 'skyrail':return <>
      <path d="M9 50H71L54 33 40 50 25 33Z" fill="none" stroke="#af4435" strokeWidth="4"/>
      <path d="M24 54V65M56 54V65" stroke="#904535" strokeWidth="5"/>
      <path d="M55 20 64 15V29L55 24Z" fill="#be5436"/>
      <rect x="34" y="22" width="12" height="9" rx="3" fill="#1d5579"/>
      <ellipse cx="38" cy="20" rx="19" ry="8" fill="#fff1a9"/>
      <path d="M20 20H56" stroke="#ea7249" strokeWidth="3"/>
      <path d="M10 60q8-9 15 0T40 60T55 60T70 60" stroke="white" strokeWidth="7" fill="none"/>
    </>;
    case 'moon':return <>
      <circle cx="24" cy="23" r="10" fill="#45c7ff"/>
      <path d="M15 20 21 17 25 21 23 26 17 25ZM28 25 33 23 29 30" fill="#9ef7bc"/>
      <path d="M48 19V29M43 24H53M61 34V40M58 37H64" stroke="white" strokeWidth="3"/>
      <path d="M10 52Q31 42 69 50A32 32 0 0 1 10 52Z" fill="#a4a5c9"/>
      <path d="M27 54V46A14 14 0 0 1 55 46V54Z" fill="#fff7da" stroke="#6174aa" strokeWidth="2"/>
      <path d="M32 46H50M37 51H45" stroke="#3771b0" strokeWidth="3"/>
      <ellipse cx="47" cy="62" rx="9" ry="3" fill="#686787"/>
    </>;
    case 'space':return <>
      <circle cx="39" cy="41" r="19" fill="#feb063"/>
      <path d="M18 41Q-2 57 27 52T67 29L57 30" fill="none" stroke="#fff2bf" strokeWidth="6"/>
      <path d="M20 14v11m-6-6h12M59 49v11m-6-6h12" stroke="#fff" strokeWidth="3"/>
    </>;
  }
}

function Medal({stop,night}:{night:boolean;stop:Exclude<JournalStop,{kind:'cloud'}>}) {
  return <span className="atlas-medal" aria-hidden="true">
    <svg viewBox="0 0 80 80">
      <circle cx="40" cy="40" r="38" fill="#fffaf0" stroke="currentColor" strokeWidth="3"/>
      <circle cx="40" cy="40" r="32" fill="var(--wash)"/>
      <Souvenir id={stop.worldId}/>
      <circle cx="40" cy="40" r="35" stroke="currentColor" fill="none" strokeDasharray="2 4" strokeWidth="2"/>
    </svg>
    {stop.stamped && <b data-journey-stamp="" data-crescent-stamp={night||undefined}>{night?'🌙':'★'}</b>}
    {stop.kind==='frontier' && <i>🚂</i>}
  </span>;
}

// Two curves through the same eleven stops; the last free square holds
// the special ticket, never a twelfth stop. Orientation preserves focus.
function Track({wide=false}:{wide?:boolean}) {
  return <svg viewBox={wide?'0 0 400 300':'0 0 300 400'} preserveAspectRatio="none" aria-hidden="true"
      className={wide?'atlas-track wide':'atlas-track tall'}>
    {[16,11,8,4].map((w,i)=><path key={w}
      d={wide?'M50 50H350C406 50 406 150 350 150H50C-6 150-6 250 50 250H250':
        'M50 50H250C306 50 306 150 250 150H50C-6 150-6 250 50 250H250C306 250 306 350 250 350H150'}
      fill="none" stroke={['#a78c6b','#ccaa7c','#fff2cc','#aa875c'][i]} strokeWidth={w}
      strokeDasharray={i===0?'3 6':i===3?'5 5':undefined} strokeLinecap={i===0?'butt':'round'}/>)}
  </svg>;
}

export function AdventureMap({stops,tour,initialChoice,onSwitch,resume,onTravel,onReplay,onResume,onPractice}:Props) {
  const night=tour==='night';
  // A replay restores the viewed stamp, not the parent's actual reservation.
  const [cloudNote,setCloudNote]=useState(false);
  const [choice,setChoice]=useState<WorldId|undefined>(initialChoice);
  const open=stops.filter(stop=>stop.kind!=='cloud');
  const ticket=open.find(stop=>stop.selected);
  const selected=open.find(stop=>stop.worldId===choice) ?? ticket
    ?? open.find(stop=>stop.kind==='frontier') ?? open[0];
  return <section data-screen="adventure-map" data-map-tour={tour} className="atlas">
    <div className="atlas-paper">
      <h1><span aria-hidden="true">{night?'🌙':'🗺️'}</span> {night?'ほしぞらごう':'ぼうけん ちず'}</h1>
      <div className="atlas-route">
        <Track/><Track wide/>
        {stops.map((stop,index)=>
          <div className="atlas-slot" key={index}>
            {stop.kind==='cloud'?<Cloud index={index} onInspect={()=>{setCloudNote(true);sound.effect('small');}}/>:
              <button type="button" className="atlas-button" data-map-world={stop.worldId} data-map-status={stop.kind}
                aria-label={stop.name+(stop.kind==='frontier'?'、つぎの えき':night?'、みかづき':'、スタンプ')}
                aria-pressed={stop.worldId===selected?.worldId}
                onClick={()=>{setCloudNote(false);setChoice(stop.worldId);sound.effect('connect');}}>
                <Medal stop={stop} night={night}/>
              </button>}
          </div>)}
        {onSwitch && !resume && <div className="atlas-pass">
          <button type="button" data-tour-switch={night?'day':'night'} onClick={onSwitch}
            aria-label={night?'ひるの ちずへ':'ほしぞらごうへ'}>
            <span aria-hidden="true">{night?'☀️':'🌙'}</span>
            {night?'ひるへ':'ほしぞらごう'}
          </button>
        </div>}
      </div>
    </div>
    <div className="atlas-menu">
      <h2 aria-live="polite">{selected?.name ?? 'おうちの ひとに きいてね'}</h2>
      {cloudNote&&<p className="atlas-cloud-note" role="status">☁️ つぎの ぼうけんで ひらくよ！</p>}
      <div className="atlas-actions">
        {resume?<Tap data-map-resume="" className="gold" onClick={onResume}>
          <b>{resume==='ride'?'🚂 つづきから':resume==='reward'?'🎁 ごほうびへ':'🔑 とびらへ'}
            {ticket && selected!==ticket && <><br/>{ticket.name}</>}
          </b>
        </Tap>:selected && <Tap data-map-depart="" className="gold" disabled={!selected.canRide}
          onClick={()=>onTravel(selected.worldId)}>
          <svg className="atlas-launch-icon" viewBox="0 0 80 72" aria-hidden="true"><Souvenir id={selected.worldId}/></svg>
          {selected.kind==='frontier'?'しゅつどう！':'ここへ もういちど'}
        </Tap>}
        {!resume && selected?.canReplay && <Tap data-map-replay="" className="blue" onClick={()=>onReplay(selected.worldId)}>
          <span aria-hidden="true">▶</span> とびらを みる
        </Tap>}
      </div>
      {!resume && selected && !selected.canRide && <p>{ticket ? 'きょうは '+ticket.name+' だよ' : 'いまは ほかの れっしゃだよ'}</p>}
      <Tap data-station-practice="" className="map-link" onClick={onPractice}><PlayCue name="train"/> えきで れんしゅう</Tap>
    </div>
  </section>;
}
