import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { robotLook } from '../game/parts';
import { PlayCue } from './PlayCue';
import { battleStats } from '../game/progressionV91';
import { sound } from '../audio/sound';
import { diceClipTexts } from '../audio/diceClips';
import { railTimer, railTempo, railHold } from './railTempo';
import { BubbleDie, EventDock } from './EventDock';
import { Hasten } from './Hasten';
import { equippedStars, type Save } from '../game/save';
import {
  boardReducer, boardGoal, currentBoardChallenge, diceFaceLimit, diceLeg, diceOrigin, inDiceMist, isDiceFace, isGoal,
  questionBatch, questionKind, rollDie, movementLength, type BoardAction, type BoardState, type Branch, type DiceFace,
} from '../game/sugoroku';
import { RailBattle, RailStage3D, railFlags, type RailStageMode } from '../three/RailStage3D';
import type { Battle } from '../three/Encounter';
import { railSceneFor } from '../three/railScenes';
import { worlds, type WorldId } from '../game/worlds';
import { JourneyTicket } from './JourneyTicket';
import { inRailBore, railGateById } from '../three/railScenes/RailMap';
import { HapticButton as Tap } from './HapticButton';
import { RailDiorama } from './RailDiorama';
import { DiceSlots, SugorokuDice, type DiceRead } from './SugorokuDice';
import '../sugoroku.css';

type Props = {
  spatialActive?:boolean;
  shareActive?:boolean;
  gridMapActive?:boolean;
  storyActive?:boolean;
  tier2Active?:'balance'|'fold';
  state: BoardState;
  worldId: WorldId;
  night?:boolean;
  opponent?: number;
  dispatch: (action: BoardAction) => boolean | void;
  save: Save;
  reduced: boolean;
  children?: ReactNode;
  onFinish: () => void;
};

const forkNames:Partial<Record<WorldId,Record<Branch,readonly [string,string]>>> = {
  dino:{reward:['🥚','たまごの す'],thrill:['💧','たきの うら']},
  abyss:{reward:['🪼','クラゲの にわ'],thrill:['🚢','しずんだ ふね']},
  toy:{reward:['🧱','つみきばし'],thrill:['⚙️','おおきな はぐるま']},
  skyrail:{reward:['🎐','ふうしゃじま'],thrill:['💧','くもの たき']},
  moon:{reward:['🔭','てんもんだい'],thrill:['🚙','たんさしゃこ']},
  desert:{reward:['🌴','オアシス'],thrill:['☀️','ひどけい']},
};
type RollShow = { face:DiceFace; steps:number; mist:boolean; willResume:boolean; read:DiceRead; pips:number; clipMs?:number };

// A single committed die drives these presentation-only stages. Nothing
// waits for a guess from the child, or times out a branch/answer choice.
function readNext({read,face}:RollShow, reduced:boolean, narrated:boolean) {
  switch(read) {
    case 'spots': return { next:'first', delay:reduced?110:210 } as const;
    case 'first': return { next:face>3?'second':'number',delay:reduced?120:225 } as const;
    case 'second': return { next:'number', delay:reduced?120:225 } as const;
    // The longest result clip is 1.58 s; leave room for its final word
    // before the first number is called at the end of the next step.
    default: return { next:null, delay:narrated ? (reduced?1540:1190) : (reduced?330:660) } as const;
  }
}

// Wait for a real presentation opportunity, not just for React to have
// updated the reached plate. The watchdog keeps a suspended tab resumable.
function afterRailPaint(work: (timedOut:boolean) => void, ready: () => boolean = () => true) {
  if (typeof requestAnimationFrame !== 'function') {
    return railTimer(0,0,()=>work(false)).stop;
  }
  let fired = false, frameA = 0, frameB = 0;
  const finish = (timedOut:boolean) => {
    if (fired) return;
    fired = true;
    watchdog.stop();
    cancelAnimationFrame(frameA);
    cancelAnimationFrame(frameB);
    work(timedOut);
  };
  const watchdog = railTimer(2200,2200,()=>finish(true));
  const look = () => {
    if (!document.hidden && ready()) frameB = requestAnimationFrame(() => {
      if(!document.hidden && ready()) finish(false);
      else frameA=requestAnimationFrame(look);
    });
    else frameA = requestAnimationFrame(look);
  };
  frameA = requestAnimationFrame(look);
  return () => {
    fired = true;
    watchdog.stop();
    cancelAnimationFrame(frameA);
    cancelAnimationFrame(frameB);
  };
}

const call = {
  idle: 'さいころを ふろう！', moving: 'しゅっぱつ！', branch: 'どっちに いく？',
  rock: 'いわだ！ もどろう', repair: 'なおったよ！', mist: 'もやもや そろり',
  express: 'きゅうこう！', charge: 'じゅうでん！', gift: 'きんの かけら！',
  question: '', event:'', lucky:'', complete: 'だいせいこう！',
};

export function SugorokuBoard({ state, worldId, night=false, opponent, dispatch, save, reduced, children, onFinish, spatialActive=false, shareActive=false, gridMapActive=false, storyActive=false, tier2Active }: Props) {
  const { phase, pos, solved, energy, shards, remaining } = state;
  const look=useMemo(()=>robotLook({robot:save.robot,stars:save.stars}),[save.robot,save.stars]);
  const [prelude, setPrelude] = useState<RollShow | null>(null);
  const modern = state.v!==1;
  const extended = state.v===3;
  const roll = movementLength(state);
  const events=extended ? state.events : undefined;
  const segment=events?.segment;
  const direction=events?.direction ?? 1;
  const turn = state.v===1 ? 0 : state.turn;
  const narrated = modern && save.sound && save.voice;
  const tickInstead = modern && save.sound && save.seOn && !save.voice;
  const [fast,setFast]=useState(false);
  const quick=useRef(false);
  const clockRef=useRef<ReturnType<typeof railTimer>|null>(null);
  const flightRef=useRef({key:'',floor:0});
  const pace=(rush:boolean)=>railTempo(reduced,narrated,rush);
  const now=pace(fast);
  const timeSlice=(normal:number, short:number, done:()=>void, bounce?:(index:number)=>void)=>{
    const clock=railTimer(quick.current?short:normal,short,done,bounce);
    clockRef.current=clock;
    return clock.stop;
  };
  useEffect(()=>{
    if(extended && narrated) sound.prefetch?.(diceClipTexts);
  },[extended,narrated]);
  const kind = questionKind(state);
  const challenge = extended ? currentBoardChallenge(state) : undefined;
  const batch = questionBatch(state);
  const limit = diceFaceLimit(state);
  const pips = prelude?.pips ?? 0;
  const [landedKey, setLandedKey] = useState('');
  // A ride never changes scenes. The published numeric slots remain frozen
  // for old saves, so dino must be selected by its ID, not by its fallback.
  const line = worlds[worldId].theme;
  const spec = railSceneFor(worldId);
  const specialFork=forkNames[worldId];
  const [renderer, setRenderer] = useState<RailStageMode>('loading');
  const railMode = spatialActive ? 'fallback' : renderer;
  // Spatial uses the rail header rectangle for its second viewport. The rail
  // renderer is released before the puzzle takes over the same canvas.
  useLayoutEffect(()=>{
    if(spatialActive) setRenderer('loading');
  },[spatialActive]);
  const paintMode = useRef(railMode);
  useLayoutEffect(() => { paintMode.current = railMode; }, [railMode]);
  const [railOrder, setRailOrder] = useState<Branch>('thrill');
  const [wide, setWide] = useState(() => window.matchMedia?.('(orientation: landscape)').matches ?? false);
  const railBattle = useRef<Battle | undefined>(undefined);
  const map = useRef<HTMLDivElement>(null);
  const railQuestion = phase === 'question';
  useLayoutEffect(()=>{
    if(!extended) return;
    const board=map.current?.parentElement;
    const hide=()=>board?.setAttribute('data-rail-sleep','');
    const sync=()=>document.hidden?hide():board?.removeAttribute('data-rail-sleep');
    sync();
    document.addEventListener('visibilitychange',sync);
    window.addEventListener('pagehide',hide);
    window.addEventListener('pageshow',sync);
    return ()=>{
      document.removeEventListener('visibilitychange',sync);
      window.removeEventListener('pagehide',hide);
      window.removeEventListener('pageshow',sync);
      board?.removeAttribute('data-rail-sleep');
    };
  },[extended]);
  useLayoutEffect(() => {
    const orientation = window.matchMedia?.('(orientation: landscape)');
    if (!orientation) return;
    const sync = () => setWide(orientation.matches);
    if (orientation.addEventListener) {
      orientation.addEventListener('change', sync);
      return () => orientation.removeEventListener('change', sync);
    }
    orientation.addListener(sync);
    return () => orientation.removeListener(sync);
  }, []);

  const rollLock = useRef(false);
  const origin = diceOrigin(save.sugoroku?.diceOrigin,state);
  const hasDice = origin !== undefined && isDiceFace(roll);
  const mist = inDiceMist(state);
  const moving = phase === 'moving';
  const forced = moving && segment==='forced';
  const eventAt = phase==='event'||phase==='lucky' ? pos : forced ? origin : undefined;
  const small = extended && (moving||phase==='idle') && limit===3 ? (moving && segment==='bonus'?'bonus':'bubble') : undefined;
  const scene = phase === 'rock' || phase === 'repair' || phase === 'mist' ||
    phase === 'express' || phase === 'charge' || phase === 'gift';
  const travelTime = modern ? (mist ? 560 : 420) : (mist ? 690 : 470);
  const duration = extended && moving ? forced ? reduced?72:150 : remaining===roll?now.first:now.move
    : reduced ? moving ? 72 : 440 : moving ? travelTime : 1480;
  const spoken = useRef('');
  const spokenMs = useRef(0);
  const quietUntil=useRef(0);
  const luckyLock = useRef(false);
  const send = useRef(dispatch);
  useLayoutEffect(() => { send.current = dispatch; }, [dispatch]);
  useLayoutEffect(() => {
    if (phase === 'idle' && !prelude) rollLock.current = false;
    if (phase!=='lucky') luckyLock.current=false;
    if (phase!=='moving') { quick.current=false; setFast(false); }
  }, [phase, prelude]);

  const ride=save.sugoroku?.journeyRide;
  const stepKey = `${ride?.owner}/${ride?.serial}/${modern ? turn : 'legacy'}/${segment}/${pos}/${remaining}/${phase}`;
  const elapsed=()=>{
    const {key,floor}=flightRef.current;
    if(key!==stepKey) return 0;
    const ms=clockRef.current?.elapsed()??0;
    return floor>duration ? ms*duration/floor : ms;
  };
  const landed = moving && landedKey === stepKey;
  const marks = moving && hasDice ? diceLeg(state, origin) : [];
  const arriving = marks.find(m => !m.reached);
  const diceDone = hasDice ? Math.min(roll, Math.max(0, (pos-origin)*direction + Number(landed && arriving?.kind === 'die'))) : 0;
  const cueCount = arriving?.kind === 'die' ? arriving.count : 0;
  const total = hasDice ? modern ? roll : Math.min(roll, boardGoal(state)-origin) : 0;
  const legSteps = Math.max(0, ...marks.filter(m => m.kind === 'die').map(m => m.count));
  const read = prelude?.read ?? 'moving';
  const stage = prelude ? (read==='rolling' ? 'rolling' : 'counting') : 'moving';
  // Only the accent on the existing plate changes. The dock counts the roll;
  // plate numbers are permanent distances, never the pip count.
  const visibleMarks = prelude
    ? modern ? (read==='number' ? marks : []) : marks.filter(m => m.count<=pips)
    : marks.filter(m=>!modern || !m.reached || (!landed && m.pos===pos))
      .map(m => landed && m === arriving ? { ...m, reached:true } : m);

  function startRoll() {
    if (phase!=='idle' || prelude || rollLock.current) return;
    rollLock.current=true;
    const value=rollDie(Math.random,limit);
    presentRoll({type:'roll',value},value);
  }

  function chooseLucky(choice:'star'|'roll') {
    if (phase!=='lucky' || prelude || luckyLock.current) return;
    luckyLock.current=true;
    if(choice==='star') {
      if (dispatch({type:'lucky',turn,pos,value:0})!==false) sound.effect('connect');
      return;
    }
    const value=rollDie(Math.random,3) as 1|2|3;
    presentRoll({type:'lucky',turn,pos,value},value);
  }

  function presentRoll(action:BoardAction,face:DiceFace) {
    const rolled=boardReducer(state,action);
    // Persist the sole draw first. Resuming in any segment never rerolls.
    if (rolled.phase!=='moving' || dispatch(action)===false) return;
    const steps=diceLeg(rolled,pos,false).length;
    spoken.current='';
    quietUntil.current=0;
    quick.current=false;
    setFast(false);
    setLandedKey('');
    setPrelude({face,steps,mist,willResume:steps<rolled.remaining,read:'rolling',pips:0});
    sound.stopVoice();
    if(extended && narrated) sound.prefetch?.(diceClipTexts);
    sound.effect('connect');
  }

  function hasten() {
    if(!extended || !moving || forced || quick.current) return;
    quick.current=true;
    clockRef.current?.hasten();
    setFast(true);
  }

  useLayoutEffect(() => {
    if (!prelude) return;
    if (extended) {
      const {read,face,clipMs}=prelude;
      const timing=(t:ReturnType<typeof railTempo>)=>read==='rolling'?t.roll
        :read==='spots'?t.spots:read==='number'?railHold(t,'number',clipMs):t.group;
      return timeSlice(timing(pace(false)),timing(pace(true)),()=>{
        const next=read==='rolling'?'spots':read==='spots'?'first':read==='first'&&face>3?'second'
          :read==='number'?null:'number';
        const clipMs=next==='number' ? sound.diceResult(face,true) : undefined;
        if(clipMs) quietUntil.current=performance.now()+clipMs+20;
        setPrelude(next ? {...prelude,read:next,clipMs} : null);
      },read==='rolling' && !reduced ? i=>sound.effect(i===0?'rail':'railTick') : undefined);
    }
    if (prelude.read==='rolling') {
      const timers:number[]=[];
      const at=(ms:number, run:()=>void)=>timers.push(window.setTimeout(run,ms));
      if (!reduced) (modern?[345,548,714]:[440,690,900]).forEach((ms,i)=>
        at(ms,()=>sound.effect(i===0?'rail':'railTick')));
      at(reduced?55:modern?760:960,()=>{
        if (!modern) sound.diceLanding(prelude.face,prelude.steps,prelude.willResume);
        setPrelude({...prelude,read:modern?'spots':'first',pips:modern?0:1});
      });
      return ()=>timers.forEach(id=>window.clearTimeout(id));
    }
    if (modern) {
      const {next,delay}=readNext(prelude,reduced,narrated);
      const id=window.setTimeout(()=>{
        if (next==='number') sound.diceResult(prelude.face);
        setPrelude(next ? {...prelude,read:next}:null);
      },delay);
      return ()=>window.clearTimeout(id);
    }
    const last=pips>=prelude.face;
    const id=window.setTimeout(()=>setPrelude(last?null:{...prelude,pips:pips+1}),
      reduced ? last ? 210 : 38 : last ? 630 : 200);
    return ()=>window.clearTimeout(id);
  },[prelude,modern,pips,reduced,extended]);

  // Transition only after the landing actually renders. Timers scheduled together
  // can run in the same turn after a stall and skip the child's visible count.
  useLayoutEffect(() => {
    if (phase==='event') {
      return railTimer(240,240,()=>send.current({type:'event',turn,pos})).stop;
    }
    if (prelude || (!moving && !scene)) return;
    if (!moving) {
      const id = window.setTimeout(() => send.current({type:'resume'}), duration);
      return () => window.clearTimeout(id);
    }
    if (landed) {
      let stopHold:(()=>void)|undefined;
      const advance = () => {
        if (spoken.current!==stepKey) {
          spoken.current=stepKey;
          spokenMs.current=0;
          if (cueCount && !tickInstead) {
            if (extended) spokenMs.current=sound.diceCount(cueCount,true)??0;
            else sound.diceCount(cueCount);
          } else if(hasDice) sound.effect('railTick');
          if(spokenMs.current) quietUntil.current=performance.now()+spokenMs.current+20;
        }
        const hold=(rush:boolean)=> {
          if(!hasDice || forced) return 0;
          if(extended) return railHold(pace(rush),remaining===1?'last':'step',spokenMs.current);
          return reduced ? narrated ? 440 : 185 : modern ? 250 : 340;
        };
        const step:BoardAction=extended ? {type:'step',turn,pos,segment} : {type:'step'};
        stopHold=timeSlice(hold(false),hold(true),()=>send.current(step));
      };
      // Both paths must present the signed landing; neither clip completion
      // nor a layout change can spend a second pip.
      const painted = () => {
        if (!modern) return true;
        const where=pos+direction;
        const selector=paintMode.current==='3d'?'canvas[data-rail-at]':'[data-train][data-rail-at]';
        const vehicle=map.current?.querySelector(selector);
        const ring=map.current?.querySelector(`[data-step-pos="${where}"][data-step-reached]`);
        return Number(vehicle?.getAttribute('data-rail-at'))===where && ring?.getAttribute('visibility')==='visible';
      };
      let cancelFallback: (() => void) | undefined;
      const presented=(timedOut:boolean)=>{
        if (timedOut && modern && paintMode.current==='3d' && !painted()) {
          // A frozen GPU cannot represent the counted step. Swap in the
          // same board's SVG at this very landing, then sound and commit.
          paintMode.current='fallback';
          setRenderer('fallback');
          cancelFallback=afterRailPaint(advance);
        } else advance();
      };
      const wait=hasDice && (paintMode.current==='3d' || extended && map.current?.querySelector('[data-train]'));
      const stop=wait ? afterRailPaint(presented,painted) : advance();
      return ()=>{ stop?.(); cancelFallback?.(); stopHold?.(); };
    }
    // If a speed tap landed during the previous hold, the new, shorter
    // travel must still cover any audible tail on slow decoders.
    const voiceTail=Math.ceil(quietUntil.current-performance.now());
    const flight=(rush:boolean)=>extended&&!forced
      ? Math.max(voiceTail,remaining===roll ? pace(rush).first : pace(rush).move)
      : reduced ? 72 : forced ? 150 : travelTime;
    flightRef.current={key:stepKey,floor:voiceTail};
    return timeSlice(flight(false),flight(true),()=>setLandedKey(stepKey));
  // Neither a renderer change, a mute toggle nor a fast tap may restart
  // this slice. The timer itself shortens only its remaining budget.
  }, [moving, scene, prelude, landed, stepKey, reduced, cueCount, hasDice, modern, pos, extended, turn]);
  const arrived = pos+direction*Number(landed);
  const goal = boardGoal(state);
  const atGoal = isGoal(state) || (landed && remaining===1 && arrived>=goal);
  // The current roll can finish beyond the first platform. Do not show
  // "43/38", or claim a fixed quota that differs from the actual itinerary.
  const gate = challenge && railGateById(challenge.gate);
  const checkpoint = challenge ? tier2Active==='balance' ? 'シーソー けいりょうじょ' : tier2Active==='fold' ? 'かさね・かがみ・おりがみ' : storyActive ? 'おはなし はいたつえき' : gridMapActive ? 'しれい マップえき' : shareActive ? 'わけっこ しゃこ' : gate?.label ?? (challenge.kind==='departure' ? 'しゅっぱつまえ' : 'よりみち') : undefined;
  const clock = atGoal ? '🏁 ゴール！' : arrived<goal ? `🚉 ${arrived} / ${goal}` : `🚉 ${arrived}`;
  const pockets=<span className="sg-pockets" role="img" aria-label={`エネルギー ${energy}こ、かけら ${shards}こ`}>
    <i aria-hidden="true" data-empty={!energy||undefined}>{'⚡'.repeat(Math.min(3,Math.max(1,energy)))}</i>
    <i aria-hidden="true" data-empty={!shards||undefined}>🎁</i>
  </span>;
  const meter = modern ? <div className="sg-meter sg-distance" data-solved={solved}>
      {checkpoint && challenge
        ? <span className="sg-checkpoint-name" aria-label={`${checkpoint}、${arrived} ますめ、${batch.length}もんの ${batch.index+1}`}>
          <i aria-hidden="true">{tier2Active==='balance' ? '⚖️' : tier2Active==='fold' ? '🪞' : storyActive ? '📢' : gridMapActive ? '🗺️' : shareActive ? '🚃' : gate?.icon ?? (challenge.kind==='detour' ? '↗' : '🚉')}</i> {checkpoint}{batch.length>1 && <> {batch.index+1}/{batch.length}</>}
        </span>
        : <span>{clock}</span>}
      <span>⭐ {solved}もん</span>
      {pockets}
    </div> : <div className="sg-meter">
      <span>🚉 {pos} / 18</span>
      <div className="sg-lamps" role="meter" aria-label="できた もんだい" aria-valuemin={0} aria-valuemax={10} aria-valuenow={solved}>
        {Array.from({length: 10}, (_, i) => <i key={i} data-lit={i < solved || undefined}/>)}
      </div>
      {pockets}
    </div>;

  const firstChoice = railMode==='3d' ? railOrder : 'thrill';
  const choiceOrder: Branch[] = [firstChoice,firstChoice==='reward' ? 'thrill' : 'reward'];
  const showDie = !!prelude || (moving && hasDice && arriving?.kind !== 'bonus');
  const numbered = showDie && (read==='number' || read==='moving');
  const die = showDie && <SugorokuDice version={modern ? 2 : 1} face={prelude?.face ?? roll as DiceFace}
    phase={stage} read={read} steps={prelude?.steps ?? legSteps}
    counted={diceDone} revealed={pips} mist={prelude?.mist ?? mist}
    reduced={reduced} compact={small} rollMs={extended?now.roll:undefined} willResume={prelude?.willResume ?? legSteps < total}/>;
  const tunnel = inRailBore(state.v,pos);
  const captionText = eventAt!==undefined || (small && phase==='idle') ? ''
    : modern && phase==='idle' && mist ? 'もや（1〜3）'
    : modern && prelude ? read==='rolling' ? 'ころころ…'
    : read==='number' ? `${roll} ます すすむよ！` : 'てんを みよう！'
    : prelude ? stage === 'rolling' ? 'ころころ…'
    : prelude.willResume ? `まず ${prelude.steps} ます！`
    : prelude.steps !== prelude.face ? `ここは ${prelude.steps} ます！` : `${prelude.face} ます！`
    : landed && cueCount ? `${cueCount}！`
    : moving && arriving?.kind === 'bonus' ? `きゅうこうで ＋${arriving.count}！`
    : tunnel && moving
    ? worldId === 'space' ? 'わーぷ！' : 'とんねるだ！'
    : modern && moving ? `あと ${remaining} ます`
    : phase === 'express' ? `きゅうこう！ ＋${energy}` : call[phase];
  return <section className="sg-board" data-screen="sugoroku" data-theme={line} data-world={worldId}
    data-version={state.v} data-tier2-active={tier2Active} data-spatial-active={spatialActive||undefined} data-dice-limit={limit} data-question-kind={kind}
    data-question-index={kind && batch.index} data-question-length={kind && batch.length}
    data-challenge-slot={challenge?.slotId} data-challenge-kind={challenge?.kind} data-challenge-gate={challenge?.gate} data-challenge-pos={gate?.pos}
    data-segment={segment} data-direction={direction} data-high={events?.high} data-event-bits={events?.used}
    data-small-die={small} data-event-at={eventAt} data-speed={fast?'fast':'normal'}
    data-tour={night?'night':undefined} data-phase={phase} data-pos={pos} data-reduced={reduced || undefined}
    data-rail-question={railQuestion || undefined} data-rail-wide={wide || undefined}
    data-dice-landed={landed || undefined} data-dice-dock={pos >= 12 ? 'lower' : 'upper'}>
    {!railQuestion && <JourneyTicket night={night} worldId={worldId} mode="rail"
      progress={Math.min(1,Math.max(events?.high??0,arrived)/goal)} complete={phase==='complete'}/>}
    {!railQuestion && meter}
    <div className="sg-map" ref={map}>
      {!spatialActive && railMode!=='fallback' && <RailStage3D key={worldId+(night?'/night':'')} night={night} worldId={worldId} spec={spec} wide={wide} state={state} robot={look} stars={equippedStars(save)} weaponLevel={battleStats(save).weaponLv}
        eventBits={events?.used} eventAt={eventAt} elapsed={extended?elapsed:undefined}
        duration={duration} reduced={reduced} paused={!!prelude} landed={landed} marks={visibleMarks}
        battle={railBattle} onMode={setRenderer} onOrder={setRailOrder}/>}
      {!railQuestion && railMode!=='3d' && <div className="sg-diorama-fallback" data-rail-stage={railMode}>
        <RailDiorama worldId={worldId} night={night} state={state} opponent={opponent} theme={line} color={look.color} robot={look} duration={duration} reduced={reduced}
          eventBits={events?.used} eventAt={eventAt} elapsed={extended?elapsed:undefined}
          pauseTrain={!!prelude} landed={landed} diceMarks={visibleMarks} forkAxis={wide ? 'y' : 'x'}/>
      </div>}
      {(!modern || prelude) && die}
    </div>
    {railQuestion ? <section className="sg-question sg-rail-question">
      {meter}
      <RailBattle.Provider value={railMode==='fallback'?null:railBattle}>{children}</RailBattle.Provider>
    </section> : <div className="sg-controls">
      {modern && <span className="sg-dice-status" role="status" aria-atomic="true">
        {numbered ? `${roll} が でた` : ''}
      </span>}
      <strong role={modern ? undefined : 'status'} aria-label={captionText||undefined}>
        {phase==='idle' && !showDie && !mist && !small ? '👇' :
          phase==='branch' ? '↙　↘' : phase==='complete' ? '🏁' : captionText}
      </strong>
      {eventAt!==undefined ? <EventDock at={eventAt} reduced={reduced} onChoose={chooseLucky}/>
      : phase === 'branch' ? <div className="sg-choice">
        {choiceOrder.map(b => <div key={b} data-route-choice={b}>
          <Tap className={b==='reward' ? 'gold' : 'purple'} label={specialFork?.[b][1] ?? (b==='reward' ? 'ごほうびせん' : 'どきどきせん')}
            onClick={() => { sound.effect('connect'); dispatch({type:'choose',branch:b}); }}>
            <span className="sg-lane-flag" aria-hidden="true">{railFlags[b].text}</span>
            <span className="sg-fork-picture" aria-hidden="true">{specialFork?.[b][0]??(b==='reward'?'🎁':'🎢')}</span>
          </Tap>
        </div>)}
      </div> : phase === 'complete' ?
        <Tap className="gold sg-goal" label="ごほうびを もらう" onClick={onFinish}><PlayCue name="boost"/><PlayCue name="next"/></Tap>
        : modern ? <div className="sg-roll-place" data-cloud={mist || undefined}>
          <Tap className="gold sg-die" label="さいころを ふる" disabled={phase!=='idle'||!!prelude} onClick={startRoll}>
            {!showDie && <><span aria-hidden="true">{small?<BubbleDie/>:mist?'☁':<PlayCue name="dice"/>}</span></>}
          </Tap>
          {showDie && <div className="sg-dice-dock" data-counted={diceDone}>
            {prelude ? <span className="sg-dock-hint" aria-hidden="true">
              {numbered ? '🚃💨' : small?<BubbleDie/>:mist ? '☁ もや' : '🚃'}
            </span> : die}
            <DiceSlots face={numbered?roll:0} counted={diceDone}/>
          </div>}
          {extended && showDie && <Hasten key={turn+'/'+segment} fast={fast} onPress={hasten}/>}
        </div> : <Tap className="gold sg-die" label="さいころを ふる" disabled={phase !== 'idle' || !!prelude}
          onClick={startRoll}>
          {phase === 'idle' ? <><span aria-hidden="true"><PlayCue name="dice"/></span></> :
            <>{prelude ? 'ころころ…' : <>あと {remaining} ます</>}</>}
        </Tap>}
    </div>}
  </section>;
}
