import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { sound } from '../audio/sound';
import { equippedStars, type Save } from '../game/save';
import {
  boardReducer, boardGoal, currentBoardChallenge, diceFaceLimit, diceLeg, diceOrigin, inDiceMist, isDiceFace, isGoal,
  questionBatch, questionKind, rollDie, type BoardAction, type BoardState, type Branch, type DiceFace,
} from '../game/sugoroku';
import { RailBattle, RailStage3D, railFlags, type RailStageMode } from '../three/RailStage3D';
import type { Battle } from '../three/Encounter';
import { railScenes } from '../three/railScenes';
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
  theme: number;
  opponent?: number;
  onTheme: (n: number) => void;
  dispatch: (action: BoardAction) => void;
  save: Save;
  reduced: boolean;
  children?: ReactNode;
  onFinish: () => void;
};

const themes = [['🏙️','まち'],['🌊','うみ'],['🌋','かざん'],['❄️','ゆきやま'],['🪐','うちゅう']];
type RollShow = { face:DiceFace; steps:number; mist:boolean; willResume:boolean; read:DiceRead; pips:number };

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
// inserted a projected ring. The watchdog keeps a suspended tab resumable.
function afterRailPaint(work: (timedOut:boolean) => void, ready: () => boolean = () => true) {
  if (document.hidden || typeof requestAnimationFrame !== 'function') {
    work(false);
    return () => {};
  }
  let fired = false, frameA = 0, frameB = 0;
  const finish = (timedOut:boolean) => {
    if (fired) return;
    fired = true;
    window.clearTimeout(watchdog);
    cancelAnimationFrame(frameA);
    cancelAnimationFrame(frameB);
    work(timedOut);
  };
  const watchdog = window.setTimeout(() => finish(true), 2200);
  const look = () => {
    if (ready()) frameB = requestAnimationFrame(() => finish(false));
    else frameA = requestAnimationFrame(look);
  };
  frameA = requestAnimationFrame(look);
  return () => {
    fired = true;
    window.clearTimeout(watchdog);
    cancelAnimationFrame(frameA);
    cancelAnimationFrame(frameB);
  };
}

const call = {
  idle: 'さいころを ふろう！', moving: 'しゅっぱつ！', branch: 'どっちに いく？',
  rock: 'いわだ！ もどろう', repair: 'なおったよ！', mist: 'もやもや そろり',
  express: 'きゅうこう！', charge: 'じゅうでん！', gift: 'きんの かけら！',
  question: '', complete: 'だいせいこう！',
};

export function SugorokuBoard({ state, theme, opponent, onTheme, dispatch, save, reduced, children, onFinish, spatialActive=false, shareActive=false, gridMapActive=false, storyActive=false, tier2Active }: Props) {
  const { phase, pos, solved, energy, shards, roll, remaining } = state;
  const [prelude, setPrelude] = useState<RollShow | null>(null);
  const modern = state.v!==1;
  const extended = state.v===3;
  const turn = state.v===1 ? 0 : state.turn;
  const narrated = modern && save.sound && save.voice;
  const tickInstead = modern && save.sound && save.seOn && !save.voice;
  const kind = questionKind(state);
  const challenge = extended ? currentBoardChallenge(state) : undefined;
  const batch = questionBatch(state);
  const limit = diceFaceLimit(state);
  const pips = prelude?.pips ?? 0;
  const [landedKey, setLandedKey] = useState('');
  const line = themes[theme] ? theme : 0;
  const spec = railScenes[line];
  const [renderer, setRenderer] = useState<{line:number;mode:RailStageMode} | undefined>(undefined);
  const railMode = spatialActive ? 'fallback' : renderer?.line===line ? renderer.mode : 'loading';
  // The spatial puzzle temporarily owns the shared WebGL surface. Its rail
  // background is the same logical board in SVG until the puzzle is closed.
  useLayoutEffect(()=>{
    if(spatialActive) setRenderer(undefined);
  },[spatialActive]);
  const paintMode = useRef(railMode);
  useLayoutEffect(() => { paintMode.current = railMode; }, [railMode]);
  const [railOrder, setRailOrder] = useState<Branch>('thrill');
  const [wide, setWide] = useState(() => window.matchMedia?.('(orientation: landscape)').matches ?? false);
  const railBattle = useRef<Battle | undefined>(undefined);
  const map = useRef<HTMLDivElement>(null);
  const railQuestion = phase === 'question';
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
  const scene = phase === 'rock' || phase === 'repair' || phase === 'mist' ||
    phase === 'express' || phase === 'charge' || phase === 'gift';
  const travelTime = modern ? (mist ? 560 : 420) : (mist ? 690 : 470);
  const duration = reduced ? moving ? 72 : 440 : moving ? travelTime : 1480;
  const spoken = useRef('');
  const send = useRef(dispatch);
  useLayoutEffect(() => { send.current = dispatch; }, [dispatch]);
  useLayoutEffect(() => {
    if (phase === 'idle' && !prelude) rollLock.current = false;
  }, [phase, prelude]);

  const stepKey = `${modern ? turn : 'legacy'}/${pos}/${remaining}/${phase}`;
  const landed = moving && landedKey === stepKey;
  const marks = moving && hasDice ? diceLeg(state, origin) : [];
  const arriving = marks.find(m => !m.reached);
  const diceDone = hasDice ? Math.min(roll, Math.max(0, pos-origin + Number(landed && arriving?.kind === 'die'))) : 0;
  const cueCount = arriving?.kind === 'die' ? arriving.count : 0;
  const total = hasDice ? modern ? roll : Math.min(roll, boardGoal(state)-origin) : 0;
  const legSteps = Math.max(0, ...marks.filter(m => m.kind === 'die').map(m => m.count));
  const read = prelude?.read ?? 'moving';
  const stage = prelude ? (read==='rolling' ? 'rolling' : 'counting') : 'moving';
  // At most one reached ring; keep upcoming rings in the same order as the
  // fixed strip. Neither the marks nor a numeral pre-empt reading the face.
  const visibleMarks = prelude
    ? modern ? (read==='number' ? marks : []) : marks.filter(m => m.count<=pips)
    : marks.filter(m=>!modern || !m.reached || (!landed && m.pos===pos))
      .map(m => landed && m === arriving ? { ...m, reached:true } : m);

  function startRoll() {
    if (phase !== 'idle' || prelude || rollLock.current) return;
    rollLock.current = true;
    const face = rollDie(Math.random, limit);
    const rolled = boardReducer(state, { type:'roll', value:face });
    const steps = diceLeg(rolled, pos, false).length;
    spoken.current='';
    setLandedKey('');
    setPrelude({ face, steps, mist, willResume: steps < rolled.remaining, read:'rolling',pips:0 });
    // Commit the only random choice immediately, before the non-persistent animation.
    // Closing mid-roll resumes the same committed face, never draws again.
    sound.stopVoice();
    sound.effect('connect');
    dispatch({ type:'roll', value:face });
  }

  useEffect(() => {
    if (!prelude) return;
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
  },[prelude,modern,pips,reduced,narrated]);

  // Transition only after the landing actually renders. Timers scheduled together
  // can run in the same turn after a stall and skip the child's visible count.
  useEffect(() => {
    if (prelude || (!moving && !scene)) return;
    if (!moving) {
      const id = window.setTimeout(() => send.current({type:'resume'}), duration);
      return () => window.clearTimeout(id);
    }
    if (landed) {
      let id = 0;
      const advance = () => {
        if (spoken.current!==stepKey) {
          spoken.current=stepKey;
          if (cueCount && !tickInstead) sound.diceCount(cueCount);
          else if (hasDice) sound.effect('railTick');
        }
        const hold = reduced ? narrated ? 440 : 185 : modern ? 250 : 340;
        const step:BoardAction = extended ? { type:'step', turn, pos } : { type:'step' };
        id = window.setTimeout(() => send.current(step), hasDice ? hold : 0);
      };
      // The WebGL path waits for presentation; SVG keeps its immediate cue.
      const landedCanvas = () => Number(map.current?.querySelector<HTMLCanvasElement>(
        'canvas[data-rail-at]')?.dataset.railAt) === pos+1;
      const painted = () => {
        if (!modern || paintMode.current!=='3d') return true;
        const ring = map.current?.querySelector<SVGGElement>(
          `[data-step-pos="${pos+1}"][data-step-reached]`);
        return landedCanvas() && ring?.getAttribute('visibility')==='visible';
      };
      let cancelFallback: (() => void) | undefined;
      const presented=(timedOut:boolean)=>{
        if (timedOut && modern && !document.hidden && paintMode.current==='3d' && !landedCanvas()) {
          // A frozen GPU cannot represent the counted step. Swap in the
          // same board's SVG at this very landing, then sound and commit.
          // A hidden tab only persists its logical state as before.
          paintMode.current='fallback';
          setRenderer({line,mode:'fallback'});
          cancelFallback=afterRailPaint(advance);
        } else advance();
      };
      const stop = paintMode.current==='3d' && hasDice ? afterRailPaint(presented, painted) : advance();
      return () => { stop?.(); cancelFallback?.(); window.clearTimeout(id); };
    }
    const id = window.setTimeout(() => setLandedKey(stepKey), duration);
    return () => window.clearTimeout(id);
  // Renderer negotiation is read via paintMode; it must not restart a move
  // or replay its sound if the context is lost during the landing hold.
  }, [moving, scene, prelude, landed, stepKey, duration, reduced, cueCount, hasDice, modern, narrated, tickInstead, pos, line, extended, turn]);
  const arrived = pos+Number(landed);
  const goal = boardGoal(state);
  const atGoal = isGoal(state) || (landed && remaining===1 && arrived>=goal);
  // The current roll can finish beyond the first platform. Do not show
  // "43/38", or claim a fixed quota that differs from the actual itinerary.
  const gate = challenge && railGateById(challenge.gate);
  const checkpoint = challenge ? tier2Active==='balance' ? 'シーソー けいりょうじょ' : tier2Active==='fold' ? 'かさね・かがみ・おりがみ' : storyActive ? 'おはなし はいたつえき' : gridMapActive ? 'しれい マップえき' : shareActive ? 'わけっこ しゃこ' : gate?.label ?? (challenge.kind==='departure' ? 'しゅっぱつまえ' : 'よりみち') : undefined;
  const clock = atGoal ? '🏁 ゴール！' : arrived<goal ? `🚉 ${arrived} / ${goal}` : `🚉 ${arrived}`;
  const meter = modern ? <div className="sg-meter sg-distance" data-solved={solved}>
      {checkpoint && challenge
        ? <span className="sg-checkpoint-name" aria-label={`${checkpoint}、${arrived} ますめ、${batch.length}もんの ${batch.index+1}`}>
          <i aria-hidden="true">{tier2Active==='balance' ? '⚖️' : tier2Active==='fold' ? '🪞' : storyActive ? '📢' : gridMapActive ? '🗺️' : shareActive ? '🚃' : gate?.icon ?? (challenge.kind==='detour' ? '↗' : '🚉')}</i> {checkpoint}{batch.length>1 && <> {batch.index+1}/{batch.length}</>}
        </span>
        : <span>{clock}</span>}
      <span>⭐ {solved}もん</span>
      <span>⚡{energy}　🎁{shards}</span>
    </div> : <div className="sg-meter">
      <span>🚉 {pos} / 18</span>
      <div className="sg-lamps" role="meter" aria-label="できた もんだい" aria-valuemin={0} aria-valuemax={10} aria-valuenow={solved}>
        {Array.from({length: 10}, (_, i) => <i key={i} data-lit={i < solved || undefined}/>)}
      </div>
      <span>⚡{energy}　🎁{shards}</span>
    </div>;

  const firstChoice = railMode==='3d' ? railOrder : 'thrill';
  const choiceOrder: Branch[] = [firstChoice,firstChoice==='reward' ? 'thrill' : 'reward'];
  const showDie = !!prelude || (moving && hasDice && arriving?.kind !== 'bonus');
  const numbered = showDie && (read==='number' || read==='moving');
  const die = showDie && <SugorokuDice version={modern ? 2 : 1} face={prelude?.face ?? roll as DiceFace}
    phase={stage} read={read} steps={prelude?.steps ?? legSteps}
    counted={diceDone} revealed={pips} mist={prelude?.mist ?? mist}
    reduced={reduced} willResume={prelude?.willResume ?? legSteps < total}/>;
  const tunnel = inRailBore(state.v,pos);
  const captionText = modern && phase==='idle' && mist ? 'もや（1〜3）'
    : modern && prelude ? read==='rolling' ? 'ころころ…'
    : read==='number' ? `${roll} ます すすむよ！` : 'てんを みよう！'
    : prelude ? stage === 'rolling' ? 'ころころ…'
    : prelude.willResume ? `まず ${prelude.steps} ます！`
    : prelude.steps !== prelude.face ? `ここは ${prelude.steps} ます！` : `${prelude.face} ます！`
    : landed && cueCount ? `${cueCount}！`
    : moving && arriving?.kind === 'bonus' ? `きゅうこうで ＋${arriving.count}！`
    : tunnel && moving
    ? line === 4 ? 'わーぷ！' : 'とんねるだ！'
    : modern && moving ? `あと ${remaining} ます`
    : phase === 'express' ? `きゅうこう！ ＋${energy}` : call[phase];
  return <section className="sg-board" data-screen="sugoroku" data-theme={line}
    data-version={state.v} data-tier2-active={tier2Active} data-spatial-active={spatialActive||undefined} data-dice-limit={limit} data-question-kind={kind}
    data-question-index={kind && batch.index} data-question-length={kind && batch.length}
    data-challenge-slot={challenge?.slotId} data-challenge-kind={challenge?.kind} data-challenge-gate={challenge?.gate} data-challenge-pos={gate?.pos}
    data-phase={phase} data-pos={pos} data-reduced={reduced || undefined}
    data-rail-question={railQuestion || undefined} data-rail-wide={wide || undefined}
    data-dice-landed={landed || undefined} data-dice-dock={pos >= 12 ? 'lower' : 'upper'}>
    {!railQuestion && <nav className="sg-tabs" aria-label="けしき">
      {themes.map(([icon, name], i) => <Tap key={name} selected={i === line} label={name}
        disabled={phase !== 'idle' || !!prelude} onClick={() => { if (i!==line) { sound.effect('small'); setRenderer({line:i,mode:'loading'}); setRailOrder('thrill'); onTheme(i); } }}>
        <span aria-hidden="true">{icon}</span>{name}
      </Tap>)}
    </nav>}
    {!railQuestion && meter}
    <div className="sg-map" ref={map}>
      {!spatialActive && railMode!=='fallback' && <RailStage3D key={line} spec={spec} state={state} robot={save.robot} stars={equippedStars(save)}
        duration={duration} reduced={reduced} paused={!!prelude} landed={landed} marks={visibleMarks}
        battle={railBattle} onMode={mode=>setRenderer({line,mode})} onOrder={setRailOrder} rollDisplay={showDie ? prelude ? 'prelude' : modern ? null : 'moving' : null}/>}
      {railMode!=='3d' && <div className="sg-diorama-fallback" data-rail-stage={railMode}>
        <RailDiorama state={state} opponent={opponent} theme={line} color={save.robot.color} duration={duration} reduced={reduced}
          pauseTrain={!!prelude} landed={landed} diceMarks={visibleMarks} forkAxis={wide ? 'y' : 'x'}/>
      </div>}
      {railMode==='3d' && phase==='idle' && pos===0 && <div className="sg-rail-plate">
        <span>{spec.title}</span><small>{spec.startLabel} → {spec.endLabel}</small>
      </div>}
      {(!modern || prelude) && die}
    </div>
    {railQuestion ? <section className="sg-question sg-rail-question">
      {meter}
      <RailBattle.Provider value={railBattle}>{children}</RailBattle.Provider>
    </section> : <div className="sg-controls">
      {modern && <span className="sg-dice-status" role="status" aria-atomic="true">
        {numbered ? `${roll} が でた` : ''}
      </span>}
      <strong role={modern ? undefined : 'status'}>{captionText}</strong>
      {phase === 'branch' ? <div className="sg-choice">
        {choiceOrder.map(b => <div key={b} data-route-choice={b}>
          <Tap className={b==='reward' ? 'gold' : 'purple'} label={b==='reward' ? 'ごほうびせん' : 'どきどきせん'}
            onClick={() => { sound.effect('connect'); dispatch({type:'choose',branch:b}); }}>
            <span className="sg-lane-flag" aria-hidden="true">{railFlags[b].text}</span>{railFlags[b].caption}
          </Tap>
        </div>)}
      </div> : phase === 'complete' ?
        <Tap className="gold sg-goal" label="ごほうびを もらう" onClick={onFinish}>🌟 ごほうび！</Tap>
        : modern ? <div className="sg-roll-place" data-cloud={mist || undefined}>
          <Tap className="gold sg-die" label="さいころを ふる" disabled={phase!=='idle'||!!prelude} onClick={startRoll}>
            {!showDie && <><span aria-hidden="true">{mist?'☁':'🎲'}</span>ふる！</>}
          </Tap>
          {showDie && <div className="sg-dice-dock" data-counted={diceDone}>
            {prelude ? <span className="sg-dock-hint" aria-hidden="true">
              {numbered ? 'しゅっぱつ！' : mist ? '☁ もや' : '🚃'}
            </span> : die}
            <DiceSlots face={numbered?roll:0} counted={diceDone}/>
          </div>}
        </div> : <Tap className="gold sg-die" label="さいころを ふる" disabled={phase !== 'idle' || !!prelude}
          onClick={startRoll}>
          {phase === 'idle' ? <><span aria-hidden="true">🎲</span>ふる！</> :
            <>{prelude ? 'ころころ…' : <>あと {remaining} ます</>}</>}
        </Tap>}
    </div>}
  </section>;
}
