import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { sound } from '../audio/sound';
import { equippedStars, type Save } from '../game/save';
import type { Arena } from '../game/stages';
import { boardReducer, diceLeg, inDiceMist, isDiceFace, rollDie, type BoardAction, type BoardState, type Branch, type DiceFace } from '../game/sugoroku';
import { HomeRobo3D, View } from '../three/View';
import { RailBattle, RailStage3D, railFlags, type RailStageMode } from '../three/RailStage3D';
import type { Battle } from '../three/Encounter';
import { HapticButton as Tap } from './HapticButton';
import { RailDiorama } from './RailDiorama';
import { SugorokuDice } from './SugorokuDice';
import '../sugoroku.css';

type Props = {
  state: BoardState;
  theme: number;
  onTheme: (n: number) => void;
  dispatch: (action: BoardAction) => void;
  arena: Arena;
  save: Save;
  reduced: boolean;
  children?: ReactNode;
  onFinish: () => void;
};

const themes = [['🏙️','まち'],['🌊','うみ'],['🌋','かざん'],['❄️','ゆきやま'],['🪐','うちゅう']];
type RollShow = { face:DiceFace; steps:number; mist:boolean; willResume:boolean };

// Wait for a real presentation opportunity, not just for React to have
// inserted a projected ring. The watchdog keeps a suspended tab resumable.
function afterRailPaint(work: () => void) {
  if (document.hidden || typeof requestAnimationFrame !== 'function') {
    work();
    return () => {};
  }
  let fired = false, frameA = 0, frameB = 0;
  const finish = () => {
    if (fired) return;
    fired = true;
    window.clearTimeout(watchdog);
    cancelAnimationFrame(frameA);
    cancelAnimationFrame(frameB);
    work();
  };
  const watchdog = window.setTimeout(finish, 2200);
  frameA = requestAnimationFrame(() => { frameB = requestAnimationFrame(finish); });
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

export function SugorokuBoard({ state, theme, onTheme, dispatch, arena, save, reduced, children, onFinish }: Props) {
  const { phase, pos, solved, energy, shards, roll, remaining } = state;
  const [prelude, setPrelude] = useState<RollShow | null>(null);
  const [pips, setPips] = useState(0);
  const [landedKey, setLandedKey] = useState('');
  const [oceanMode, setOceanMode] = useState<RailStageMode>('loading');
  const paintMode = useRef(oceanMode);
  useLayoutEffect(() => { paintMode.current = oceanMode; }, [oceanMode]);
  const [railOrder, setRailOrder] = useState<Branch>('thrill');
  const [wide, setWide] = useState(() => window.matchMedia?.('(orientation: landscape)').matches ?? false);
  const railBattle = useRef<Battle | undefined>(undefined);
  const line = themes[theme] ? theme : 0;
  const ocean = line === 1;
  const oceanQuestion = ocean && phase === 'question';
  useLayoutEffect(() => { if (!ocean) { setOceanMode('loading'); setRailOrder('thrill'); } }, [ocean]);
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
  const origin = save.sugoroku?.diceOrigin;
  const hasDice = origin !== undefined && isDiceFace(roll);
  const mist = inDiceMist(state);
  const moving = phase === 'moving';
  const scene = phase === 'rock' || phase === 'repair' || phase === 'mist' ||
    phase === 'express' || phase === 'charge' || phase === 'gift';
  const duration = reduced ? moving ? 72 : 440 : moving ? (mist ? 690 : 470) : 1480;
  const send = useRef(dispatch);
  useLayoutEffect(() => { send.current = dispatch; }, [dispatch]);
  useLayoutEffect(() => {
    if (phase === 'idle' && !prelude) rollLock.current = false;
  }, [phase, prelude]);

  const stepKey = `${pos}/${remaining}/${phase}`;
  const landed = moving && landedKey === stepKey;
  const marks = moving && hasDice ? diceLeg(state, origin) : [];
  const arriving = marks.find(m => !m.reached);
  const diceDone = hasDice ? Math.min(roll, Math.max(0, pos-origin + Number(landed && arriving?.kind === 'die'))) : 0;
  const cueCount = arriving?.kind === 'die' ? arriving.count : 0;
  const total = hasDice ? Math.min(roll, 18-origin) : 0;
  const legSteps = Math.max(0, ...marks.filter(m => m.kind === 'die').map(m => m.count));
  const stage = prelude ? (pips ? 'counting' : 'rolling') : 'moving';
  const visibleMarks = prelude ? (pips ? marks.filter(m => m.count <= pips) : [])
    : marks.map(m => landed && m === arriving ? { ...m, reached:true } : m);

  function startRoll() {
    if (phase !== 'idle' || prelude || rollLock.current) return;
    rollLock.current = true;
    const face = rollDie(Math.random, mist ? 2 : 3);
    const rolled = boardReducer(state, { type:'roll', value:face });
    const steps = diceLeg(rolled, pos, false).length;
    setPips(0);
    setLandedKey('');
    setPrelude({ face, steps, mist, willResume: steps < rolled.remaining });
    // Commit the only random choice immediately, before the non-persistent animation.
    // Closing mid-roll resumes the same committed face, never draws again.
    sound.stopVoice();
    sound.effect('connect');
    dispatch({ type:'roll', value:face });
  }

  const rolling = !!prelude && pips === 0;
  useEffect(() => {
    if (!prelude || !rolling) return;
    const timers: number[] = [];
    const at = (ms: number, work: () => void) => timers.push(window.setTimeout(work, ms));
    if (!reduced) [440, 690, 900].forEach((ms, i) =>
      at(ms, () => sound.effect(i === 0 ? 'rail' : 'railTick')));
    at(reduced ? 55 : 960, () => {
      sound.diceLanding(prelude.face, prelude.steps, prelude.willResume);
      setPips(1);
    });
    return () => timers.forEach(id => window.clearTimeout(id));
  }, [prelude, rolling, reduced]);
  useEffect(() => {
    if (!prelude || pips < 1) return;
    const last = pips >= prelude.face;
    const id = window.setTimeout(() => {
      if (last) setPrelude(null);
      else setPips(pips+1);
    }, reduced ? last ? 210 : 38 : last ? 630 : 200);
    return () => window.clearTimeout(id);
  }, [prelude, pips, reduced]);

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
        if (cueCount) sound.diceCount(cueCount);
        else if (hasDice) sound.effect('railTick');
        id = window.setTimeout(() => send.current({type:'step'}), hasDice ? reduced ? 185 : 340 : 0);
      };
      // Only the ocean WebGL path needs a presentation handshake. The SVG
      // and all previous themes retain their immediate landing cue.
      const stop = ocean && paintMode.current==='3d' && hasDice ? afterRailPaint(advance) : advance();
      return () => { stop?.(); window.clearTimeout(id); };
    }
    const id = window.setTimeout(() => setLandedKey(stepKey), duration);
    return () => window.clearTimeout(id);
  // Renderer negotiation is read via paintMode; it must not restart a move
  // or replay its sound if the context is lost during the landing hold.
  }, [moving, scene, prelude, landed, stepKey, duration, reduced, cueCount, hasDice, ocean]);
  const meter = <div className="sg-meter">
      <span>🚉 {pos} / 18</span>
      <div className="sg-lamps" role="meter" aria-label="できた もんだい" aria-valuemin={0} aria-valuemax={10} aria-valuenow={solved}>
        {Array.from({length: 10}, (_, i) => <i key={i} data-lit={i < solved || undefined}/>)}
      </div>
      <span>⚡{energy}　🎁{shards}</span>
    </div>;

  // Stage3D owns one canvas: unmount the event View before mounting BattleMission.
  if (!ocean && phase === 'question') return <section className="sg-question" data-screen="sugoroku" data-phase={phase} data-pos={pos}>
    {meter}
    {children}
  </section>;

  const firstChoice = ocean && oceanMode==='3d' ? railOrder : 'thrill';
  const choiceOrder: Branch[] = [firstChoice,firstChoice==='reward' ? 'thrill' : 'reward'];
  const showDie = !!prelude || (moving && hasDice && arriving?.kind !== 'bonus');
  const captionText = prelude ? stage === 'rolling' ? 'ころころ…'
    : prelude.willResume ? `まず ${prelude.steps} ます！`
    : prelude.steps !== prelude.face ? `ここは ${prelude.steps} ます！` : `${prelude.face} ます！`
    : landed && cueCount ? `${cueCount}！`
    : moving && arriving?.kind === 'bonus' ? `きゅうこうで ＋${arriving.count}！`
    : (pos === 14 || pos === 15) && moving
    ? line === 4 ? 'わーぷ！' : 'とんねるだ！'
    : phase === 'express' ? `きゅうこう！ ＋${energy}` : call[phase];
  return <section className="sg-board" data-screen="sugoroku" data-theme={line}
    data-phase={phase} data-pos={pos} data-reduced={reduced || undefined}
    data-ocean-question={oceanQuestion || undefined} data-rail-wide={wide || undefined}
    data-dice-landed={landed || undefined} data-dice-dock={pos >= 12 ? 'lower' : 'upper'}>
    {!oceanQuestion && <nav className="sg-tabs" aria-label="けしき">
      {themes.map(([icon, name], i) => <Tap key={name} selected={i === line} label={name}
        disabled={phase !== 'idle' || !!prelude} onClick={() => { sound.effect('small'); onTheme(i); }}>
        <span aria-hidden="true">{icon}</span>{name}
      </Tap>)}
    </nav>}
    {!oceanQuestion && meter}
    <div className="sg-map">
      {ocean && oceanMode!=='fallback' && <RailStage3D state={state} robot={save.robot} stars={equippedStars(save)}
        duration={duration} reduced={reduced} paused={!!prelude} landed={landed} marks={visibleMarks}
        battle={railBattle} onMode={setOceanMode} onOrder={setRailOrder} rollDisplay={showDie ? prelude ? 'prelude' : 'moving' : null}/>}
      {(!ocean || oceanMode!=='3d') && <div className="sg-diorama-fallback" data-rail-stage={ocean ? oceanMode : undefined}>
        <RailDiorama state={state} theme={line} color={save.robot.color} duration={duration} reduced={reduced}
          pauseTrain={!!prelude} landed={landed} diceMarks={visibleMarks} forkAxis={wide ? 'y' : 'x'}/>
      </div>}
      {ocean && oceanMode==='3d' && phase==='idle' && pos===0 && <div className="sg-ocean-plate">
        <span>うみべと おおはし</span><small>みなとえき → とうだいきちえき</small>
      </div>}
      {showDie &&
        <SugorokuDice face={prelude?.face ?? roll as DiceFace} phase={stage}
          steps={prelude?.steps ?? legSteps}
          counted={diceDone} revealed={pips} mist={prelude?.mist ?? mist}
          reduced={reduced} willResume={prelude?.willResume ?? legSteps < total}/>}
      {!ocean && (scene || phase === 'complete') && <div className="sg-hero">
        <View><HomeRobo3D arena={arena} robot={save.robot} stars={equippedStars(save)}
          pose={reduced ? 0 : pos + 1} reduced={reduced}/></View>
      </div>}
    </div>
    {oceanQuestion ? <section className="sg-question sg-rail-question">
      {meter}
      <RailBattle.Provider value={railBattle}>{children}</RailBattle.Provider>
    </section> : <div className="sg-controls">
      <strong role="status">{captionText}</strong>
      {phase === 'branch' ? <div className="sg-choice">
        {choiceOrder.map(b => <div key={b} data-route-choice={b}>
          <Tap className={b==='reward' ? 'gold' : 'purple'} label={b==='reward' ? 'ごほうびせん' : 'どきどきせん'}
            onClick={() => { sound.effect('connect'); dispatch({type:'choose',branch:b}); }}>
            <span className="sg-lane-flag" aria-hidden="true">{railFlags[b].text}</span>{railFlags[b].caption}
          </Tap>
        </div>)}
      </div> : phase === 'complete' ?
        <Tap className="gold sg-goal" label="ごほうびを もらう" onClick={onFinish}>🌟 ごほうび！</Tap>
        : <Tap className="gold sg-die" label="さいころを ふる" disabled={phase !== 'idle' || !!prelude}
          onClick={startRoll}>
          {phase === 'idle' ? <><span aria-hidden="true">🎲</span>ふる！</> :
            <>{prelude ? 'ころころ…' : <>あと {remaining} ます</>}</>}
        </Tap>}
    </div>}
  </section>;
}
