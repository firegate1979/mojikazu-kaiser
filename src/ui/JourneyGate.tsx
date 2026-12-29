import { robotLook } from '../game/parts';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { sound } from '../audio/sound';
import type { PendingGate } from '../game/journeyV1';
import { equippedStars, type Save } from '../game/save';
import { worlds, type WorldId } from '../game/worlds';
import { JourneyGate3D, gateDuration } from '../three/JourneyGate3D';
import { LunarReturn } from './FinalePostcards';
import { GatePostcard } from './GatePostcard';
import './JourneyGate.css';

type Props={
  gate:PendingGate; save:Save; saveError?:boolean; muted?:boolean; reduced?:boolean; replay?:boolean; homeOnly?:boolean; nextLabel?:string;
  onHome:()=>void; onNext:()=>void; onSound?:()=>void; afterOpen?:ReactNode;
};

function PanelBadge({world}:{world:WorldId}){
  if(world==='abyss') return <g transform="translate(0 302)">
    <circle r="35" fill="#0e4f76" stroke="#ffc965" strokeWidth="10"/>
    <circle r="23" fill="#76f1e6"/><path d="M-14 7Q-9-10 10-14" stroke="#e9ffea" strokeWidth="6" fill="none" strokeLinecap="round"/>
    <path d="M-37 43H37M-30 58H30" stroke="#a4edf3" strokeWidth="6"/>
  </g>;
  if(world==='toy') return <g transform="translate(0 301)">
    <rect x="-36" y="-31" width="72" height="72" rx="9" fill="#f1bd62" stroke="#ffe5a3" strokeWidth="5"/>
    <path d="M0-30V41M-36-2H36" stroke="#fb638e" strokeWidth="12"/>
    <path d="M0-31Q-38-50-22-62Q-7-68 0-32Q8-68 23-62Q39-49 0-31" fill="none" stroke="#fb638e" strokeWidth="7"/>
  </g>;
  if(world==='desert') return <g transform="translate(0 303)">
    <path d="M-37 28 0-41 37 28Z" fill="#ffe29b" stroke="#a86b3e" strokeWidth="7"/>
    <path d="M0-41 37 28H4Z" fill="#c58761"/><path d="M-13 28V8H5V28" fill="#50335c"/>
    <path d="M-30 47H30M-22 60H22" stroke="#eec47b" strokeWidth="6"/>
  </g>;
  if(world==='skyrail')return <path d="M-29 410V260L0 179 29 260V410L0 378Z M-29 354L29 282M-29 280L29 354" fill="none" stroke="#ffc879" strokeWidth="12"/>;
  if(world==='moon')return <path d="M-30 293Q0 348 29 276L-30 293ZM0 328V385M-27 389H26" fill="none" stroke="#abf4ff" strokeWidth="11"/>;
  return <>{[181,277,373,469].map(y=><circle key={y} cy={y} r="23" fill="#87f7d7"/>)}</>;
}
function Frame({gate,closed}:{gate:PendingGate;closed:boolean}){
  return <svg viewBox="0 0 800 680" className="gate94-static" aria-hidden="true">
    {closed && <g>
      <rect x="95" y="58" width="610" height="530" fill="#1d5686"/>
      <path stroke="#ffe189" strokeWidth="12" d="M400 76 V568"/>
      <circle cx="400" cy="336" r="96" fill="#142544" stroke="#ffd266" strokeWidth="26"/>
      <path d="M376 387 390 332 A27 27 0 1 1 410 332 L424 387Z" fill="#fff4a1"/>
    </g>}
    <rect x="94" y="83" width="612" height="481" rx="28" fill="none" stroke="#0e2b4d" strokeWidth="64"/>
    <rect x="96" y="83" width="608" height="481" rx="28" fill="none" stroke="#ffa93e" strokeWidth="42"/>
    <rect x="96" y="83" width="608" height="481" rx="28" fill="none" stroke="#ffe488" strokeWidth="22"/>
    {[-1,1].map(sign=><g key={sign} transform={`translate(${400+sign*321} 0)`}>
      <rect x="-45" y="89" width="90" height="474" fill="#15406d" rx="15"/>
      <path d="M-36 122 H36 M-36 518 H36" stroke="#ffd065" strokeWidth="18"/>
      {gate.from==='ocean'?<g>
        <path d="M-34 441 -21 266 H21 L34 441Z" fill="#fff7dc"/>
        <path d="M-30 382 -26 328 H26 L30 382Z M-40 213 0 167 40 213Z M-37 257 H37 V276 H-37Z" fill="#f14d3e"/>
        <path d="M-24 216 H24 V254 H-24Z" fill="#fff3a2"/>
      </g>:gate.from==='dino'?<g>
        <path d="M-33 373 Q0 342 33 373 L0 419Z M-30 434 Q0 401 30 434 L0 470Z" fill="#82dc66"/>
        <ellipse rx="37" ry="52" cy="290" fill="#fff7dc"/>
        <circle cy="261" cx="7" r="9" fill="#459668"/><circle cy="283" cx="-17" r="8" fill="#459668"/>
        <circle cy="312" cx="11" r="12" fill="#459668"/>
      </g>:<PanelBadge world={gate.from}/>}
    </g>)}
    <path d="M122 603 H678 M239 623 H561 M209 651 H591" stroke="#15365f" strokeWidth="20"/>
    <path d="M282 670 337 564 M518 670 463 564" stroke="#fff1b8" strokeWidth="18"/>
    <path d="M303 50 H497 M324 73 H476" stroke="#fff6a5" strokeWidth="13"/>
    <circle cx="400" cy="69" r="51" stroke="#ffc23c" strokeWidth="10" fill="#142946"/>
    <rect x="377" y="40" width="46" height="50" rx="7" fill="#ffebad"/>
    <path d="M382 57 H417 M391 84 382 97 M409 84 418 97" stroke="#3079a2" strokeWidth="9"/>
  </svg>;
}

function Icon({name}:{name:'home'|'next'|'sound'|'mute'|'skip'}){
  return <svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3"
    strokeLinecap="round" strokeLinejoin="round">
    {name==='home'?<path d="M2 15 16 3 30 15 M6 13 V28 H13 V20 H19 V28 H26 V13"/>:
      name==='next'?<path d="M3 16 H28 M16 4 28 16 16 28"/>:
      name==='skip'?<path d="M5 6 18 16 5 26Z M24 6 V26" fill="currentColor"/>:
      <><path d="M3 12 H9 L16 6 V26 L9 20 H3Z" fill="currentColor"/>
        <path d={name==='sound'?'M21 11 Q26 16 21 21 M25 6 Q34 16 25 26':'M21 12 29 20 M29 12 21 20'}/></>}
  </svg>;
}

const clues:Record<WorldId,string>={
  dino:'おおきな あしあとと ながい くびの かげ',volcano:'あかい ようがんと ゆげ',
  abyss:'まるい まどに おおきな ひれ',toy:'いろとりどりの まるい ボール',
  desert:'すなの おかに おおきな ピラミッド',city:'さくらと とけいだい',snow:'ゆきの やまに みどりの ひかり',
  skyrail:'くもの うえの はしと ひこうせん',moon:'つきの まるい くぼみと あおい ちきゅう',
  space:'わっかの ついた ほし',ocean:'うみに ひかる とうだい',
};
const phaseAt=(age:number)=>age>=gateDuration?'opened':age>=1.57?'reveal':age>=.53?'opening':'closed';

/** The App owns the persisted receipt and rechecks its pilot/serial on
 * either exit. Neither a completed scene nor a skip can start a patrol. */
export function JourneyGate({gate,save,muted=!save.sound,reduced=save.reducedFx,saveError,
  onHome,onNext,onSound,replay=false,homeOnly=false,nextLabel,afterOpen}:Props){
  const [mode,setMode]=useState<'loading'|'gl'|'fallback'>('loading');
  const still=reduced || mode==='fallback' || typeof WebGL2RenderingContext==='undefined' ||
    typeof ResizeObserver==='undefined' || typeof requestAnimationFrame==='undefined';
  const clock=useRef(still?gateDuration:0);
  const previous=useRef(0),spoken=useRef(false);
  const [phase,setPhase]=useState(phaseAt(clock.current));
  const shown=still?'opened':phase;
  const revealed=shown==='opened'||shown==='reveal';
  const viewing=Boolean(gate.to && (homeOnly || replay));
  const prefix=gate.to?(viewing?'とびらの さきは、':'つぎは、'):'ぜんぶの せかいを ';
  const name=gate.to?worlds[gate.to].name+'だ！':'たびしたよ！';
  const lunar=gate.from==='moon' && gate.kind==='finale';
  const night=gate.tour==='night';
  const prefixShown=lunar?(night?'ほしぞらを ':'ほしぞらごうの '):prefix;
  const nameShown=lunar?(night?'たびしたよ！':'きっぷだよ！'):name;
  const line=prefixShown+nameShown;
  useEffect(()=>{
    if(!still)return;
    clock.current=gateDuration;
    setPhase('opened');
  },[still]);
  useEffect(()=>{
    if(!revealed || spoken.current)return;
    spoken.current=true;
    if(!muted && save.voice && !document.hidden)sound.say(viewing?'とびらが ひらいたよ！':line);
  },[revealed,muted,line,save.voice,viewing]);
  function advance(t:number){
    const prior=previous.current;
    if(!muted && t<gateDuration){
      if(prior<.21 && t>=.21)sound.effect('capTap');
      if(prior<.63 && t>=.63)sound.effect('connect');
      if(prior<1.4 && t>=1.4)sound.effect('spark');
    }
    if(phaseAt(prior)!==phaseAt(t))setPhase(phaseAt(t));
    previous.current=t;
  }
  function skip(){
    spoken.current=true; // never queue a belated voice behind a skipped film
    if(!muted)sound.stopVoice();
    clock.current=gateDuration;
    setPhase('opened');
  }
  return <main className="gate94" data-screen="journey-gate" data-gate-from={gate.from}
    data-gate-tour={night?'night':undefined} data-lunar-finale={lunar||undefined} data-gate-to={gate.to} data-gate-kind={gate.kind} data-gate-phase={shown} data-gate-replay={replay||undefined}
    data-gate-renderer={still?'still':mode} data-gate-owner={gate.owner}>
    <div className="gate94-bar">
      {shown!=='opened' && <button type="button" data-gate-skip="" onClick={skip}>
        スキップ<Icon name="skip"/>
      </button>}
      {onSound && <button type="button" data-gate-sound="" aria-label="おと" aria-pressed={!muted}
        onClick={onSound}><Icon name={muted?'mute':'sound'}/></button>}
    </div>
    <div className="gate94-stage">
      <div className="gate94-scene" role="img" aria-label={revealed?(lunar?'つきから とうだいへ ひかりが とどいて、ほしが つながる':clues[gate.to??'ocean']):'ひかる とびら'}>
        {lunar ? <LunarReturn night={night}/> : <GatePostcard key={String(still)} from={gate.from} world={gate.to??'ocean'}/>}
        {(still||mode==='loading') && <Frame gate={gate} closed={!revealed}/>}
        {!still && <JourneyGate3D from={gate.from} clock={clock} robot={robotLook(save)}
          stars={equippedStars(save)} onFrame={advance}
          onReady={()=>setMode('gl')} onFallback={()=>setMode('fallback')}/>}
      </div>
    </div>
    <h1 aria-live="polite" aria-atomic="true" aria-label={revealed?line:undefined}>
      {revealed?<><span>{prefixShown}</span>{nameShown}</>:<>とびらが ひらくよ！</>}
    </h1>
    <div className="gate94-actions" data-home-only={homeOnly||undefined}>
      {saveError && <p role="alert" data-gate-error="">ほぞん できなかったよ。もういちど おしてね。</p>}
      <button type="button" data-gate-home="" disabled={lunar && shown!=='opened'} onClick={onHome}><Icon name="home"/>きちにかえる</button>
      {!homeOnly && <button type="button" data-gate-next="" disabled={lunar && shown!=='opened'} onClick={onNext}>{nextLabel??(replay?'ちずに もどる':gate.to?'つぎへ':lunar&&!night?'ほしぞらごうへ':'もういちど')}<Icon name="next"/></button>}
    </div>
    {shown==='opened'&&afterOpen}
  </main>;
}
