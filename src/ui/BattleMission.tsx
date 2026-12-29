import { PlayCue } from './PlayCue';
import { kaijuFor } from '../game/kaiju';
import { places, type Arena } from '../game/stages';
import { awakenedName, awakenedSet } from '../game/sets';
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { sound } from '../audio/sound';
import { lines, sugorokuLines } from '../audio/lines';
import { attackDuration, missionMoves, attackFor, isCannon, autoFireDelay, beamDuration, chargeDuration,
  specialName } from '../anim/moves';
import { MissionActors } from '../three/MissionOperand3D';
import { MissionPair, SplitMission } from '../three/MissionPair';
import { RailBattle } from '../three/RailStage3D';
import { FxCanvas, type Effect } from '../fx/FxCanvas';
import type { Robot } from '../game/parts';
import { isBrain, type Question } from '../learning/curriculum';
import { isCognitive } from '../learning/cognitive';
import { isSpatial } from '../learning/spatial';
import type { SpatialInput } from '../game/spatialPractice';
import { SpatialMission } from './SpatialMission';
import { Tier2Mission } from './Tier2Mission';
import {isTier2,type Tier2Input} from '../game/tier2Practice';
import { StoryMission } from './StoryMission';
import type {StoryInput} from '../game/storyPractice';
import { GridMapMission } from './GridMapMission';
import type {GridMapInput} from '../game/gridMapPractice';
import { ShareMission } from './ShareMission';
import type { ShareInput } from '../game/sharePractice';
import { CognitivePuzzle } from './CognitivePuzzle';
import { BrainMission } from './BrainMission';
import { cardName } from './labels';
import { isBoss } from '../game/routes';
import { HapticButton as Tap } from './HapticButton';
import { Mission } from './Mission';

import type { MazeProgress } from '../learning/maze';
import type { BoardSlotId } from '../game/sugoroku';
import type { BoardAngle } from '../game/save';
import { BoardTurntable } from './BoardTurntable';

type Props = {
  legacyGuidance?:boolean;
  lessonKey?:string; wrapLesson?:(child:ReactNode)=>ReactNode;
  foundationNumbers?: boolean;
  foundationKana?: boolean;
  foundationLesson?:(attack: (first:boolean, energy:1|2|4)=>void)=>ReactNode;
  arena: Arena;
  spatialInput?:SpatialInput; onSpatialProgress?:(p:SpatialInput)=>void;
  tier2Input?:Tier2Input; onTier2Progress?:(p:Tier2Input)=>void;
  storyInput?:StoryInput; onStoryProgress?:(p:StoryInput)=>void;
  gridMapInput?:GridMapInput; onGridMapProgress?:(p:GridMapInput)=>void;
  shareInput?:ShareInput; onShareProgress?:(p:ShareInput)=>void;
  slotId?:BoardSlotId; ordinal?:number; mazeProgress?:MazeProgress; onMazeProgress?:(p:MazeProgress)=>void;
  turntableAngle?:BoardAngle; onTurntableAngle?:(v:BoardAngle)=>void;
  segmentLength?: 1 | 2; awakenedBoss?: boolean; question: Question; index: number; variant: number;
  robot: Robot; stars: number; weaponLevel?:number; reduced: boolean; voiceAllowed: boolean;
  onSolve: (first: boolean, energy: 1 | 2 | 4, slips?: number, eligible?: boolean) => void;
  cognitiveAssisted?: boolean; onCognitiveAssist?: () => void;
  cognitiveUnassessed?: boolean; onCognitivePractice?: () => void; onCognitiveMiss?:()=>void;
  next: (afterCharge: boolean) => void; finish: () => void;
};
type Phase = 'question' | 'attack' | 'ready' | 'charge' | 'beam';

export function BattleMission({ arena, segmentLength, awakenedBoss, question, index, variant, robot, stars, weaponLevel=1, reduced, voiceAllowed, onSolve, next, finish, cognitiveAssisted, onCognitiveAssist, cognitiveUnassessed, onCognitivePractice, onCognitiveMiss, slotId, ordinal, mazeProgress, onMazeProgress, turntableAngle, onTurntableAngle, spatialInput, onSpatialProgress, shareInput, onShareProgress, gridMapInput, onGridMapProgress, storyInput, onStoryProgress, tier2Input, onTier2Progress, lessonKey, wrapLesson, foundationLesson, legacyGuidance, foundationNumbers, foundationKana }: Props) {
  const move = missionMoves[index];
  const awakened = awakenedSet(robot);
  const total = segmentLength ?? (isBoss(variant) ? 5 : 4);
  const [barriers, setBarriers] = useState(() => Math.max(0, total - index));
  const [miss, setMiss] = useState(0);
  const [effect, setEffect] = useState<Effect>();
  const [phase, setPhase] = useState<Phase>('question');
  const [power, setPower] = useState(0);
  const [caption, setCaption] = useState('');
  const [purified, setPurified] = useState(false);
  const phaseRef = useRef<Phase>('question');
  const powerRef = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const rail = useContext(RailBattle);
  const header = useRef<HTMLDivElement>(null);
  const duel = {arena,robot,stars,weaponLevel,reduced,
    battle:{phase,move,variant,miss,barriers,total,power,awakenedBoss}};
  useLayoutEffect(() => {
    if (!rail) return;
    rail.current = {phase, move, variant, miss, barriers, total, power, awakenedBoss};
    return () => { rail.current = undefined; };
  }, [rail, phase, move, variant, miss, barriers, total, power, awakenedBoss]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending) clearTimeout(timer);
      pending.clear();
    };
  }, []);

  function transition(nextPhase: Phase) {
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
  }

  function after(ms: number, callback: () => void) {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      callback();
    }, ms);
    timers.current.add(timer);
    return timer;
  }

  function fire() {
    if (phaseRef.current !== 'ready' && phaseRef.current !== 'charge') return;
    transition('beam');
    const level = Math.max(1, powerRef.current);
    const name = specialName(robot);
    setPower(level);
    setEffect({ style: 'beam', duration: beamDuration, power: level, fromWeapon: isCannon(robot.weapon), series: awakened });
    sound.effect('rainbow');
    sound.say(lines.special(awakened && awakenedName(awakened), name));
    after(630, () => sound.effect('fallBoom', {delay: .5}));
    after(1390, () => {
      setPurified(true);
      sound.effect('purify');
    });
    after(2000, finish);
  }

  const idleFire = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function charge() {
    if(wrapLesson){ fire();return; }
    if (phaseRef.current === 'ready') {
      if (idleFire.current !== undefined) {
        clearTimeout(idleFire.current);
        timers.current.delete(idleFire.current);
      }
      transition('charge');
      setEffect({ style: 'charge', duration: chargeDuration });
      after(chargeDuration, fire);
    }
    if (phaseRef.current !== 'charge') return;
    if (powerRef.current >= 5) return;
    powerRef.current++;
    setPower(powerRef.current);
    sound.chargePower(powerRef.current);
  }

  function attack(first: boolean, energy: 1 | 2 | 4, slips?: number, eligible?: boolean) {
    if (phaseRef.current !== 'question') return;
    transition('attack');
    onSolve(first, energy, slips, eligible);
    const weapon = attackFor(robot.weapon, move);
    const funnels = robot.wing === 2;
    const critical = energy === 4;
    setMiss(0);
    setEffect({ style: weapon.sound, duration: attackDuration, hit: weapon.hit, critical, funnels });
    sound.effect(weapon.effect, {weapon: robot.weapon});
    if (funnels) after(145, () => sound.effect('funnel'));
    after(weapon.hit, () => {
      setBarriers(total - 1 - index);
      setCaption(critical ? '⚡ バッチリ！' : 'ドカーン！');
      if (!first) sound.effect('connect');
    });
    const hold=question.kind==='teens' ? (voiceAllowed?2600:1000)
      : question.kind==='shape'&&question.task==='mirror'&&voiceAllowed ? 2300 : attackDuration;
    after(attackDuration, () => setEffect(undefined));
    after(hold, () => {
      setCaption('');
      if (index + 1 < total) {
        transition('question');
        next(critical);
      } else if (segmentLength) {
        // The board owns the next station; reserve the full finisher for its final route sequence.
        finish();
      } else {
        transition('ready');
        if(!wrapLesson)sound.say('れんだ！');
        idleFire.current = after(autoFireDelay, fire);
      }
    });
  }

  function guard() {
    if(wrapLesson)return;
    setMiss(n => n + 1);
    sound.effect('roar', {skeleton: kaijuFor(variant).rig});
    after(360, () => { if (phaseRef.current === 'question') sound.effect('reflect'); });
  }

  const lesson=foundationLesson ? foundationLesson(attack) : isTier2(question)
      ? <Tier2Mission key={lessonKey??question.id} question={question} progress={tier2Input} onProgress={onTier2Progress}
          voiceAllowed={voiceAllowed} reduced={reduced} onCommit={onSolve} onSolve={attack}/>
      : question.kind==='story'
      ? <StoryMission key={lessonKey??question.id} question={question} progress={storyInput} onProgress={onStoryProgress}
          voiceAllowed={voiceAllowed} reduced={reduced} onCommit={onSolve} onSolve={attack}/>
      : question.kind==='gridMap'
      ? <GridMapMission key={lessonKey??question.id} question={question} progress={gridMapInput} onProgress={onGridMapProgress}
          voiceAllowed={voiceAllowed} reduced={reduced} onCommit={onSolve} onSolve={attack}/>
      : question.kind==='share'
      ? <ShareMission key={lessonKey??question.id} question={question} progress={shareInput} onProgress={onShareProgress}
          voiceAllowed={voiceAllowed} reduced={reduced} onCommit={onSolve} onSolve={attack}/>
      : isSpatial(question)
      ? <SpatialMission key={lessonKey??question.id} question={question} robot={robot} stars={stars} reduced={reduced}
          voiceAllowed={voiceAllowed} foundationNumbers={foundationNumbers} progress={spatialInput} onProgress={onSpatialProgress}
          onCommit={onSolve} onSolve={attack}/>
      // Only the old fixed final station: its four-position dial cannot turn by 45°.
      : slotId==='final-scan' && question.kind==='shape' && question.task==='rotate' && question.voice===sugorokuLines.turntable
      ? <BoardTurntable key={lessonKey??slotId} question={question} onSolve={attack}
          onMiss={() => {onCognitiveMiss?.(); guard();}} assisted={cognitiveAssisted} reduced={reduced}
          angle={turntableAngle} onAngle={onTurntableAngle} voiceAllowed={voiceAllowed}/>
      : isCognitive(question)
      ? <CognitivePuzzle foundationKana={foundationKana} key={lessonKey??`${index}:${question.id}`} question={question} reduced={reduced}
          assisted={cognitiveAssisted} practiceOnly={cognitiveUnassessed} onPracticeStart={onCognitivePractice}
          voiceAllowed={voiceAllowed} onMiss={() => { if(question.kind==='mora') onCognitiveMiss?.(); guard(); }}
          onFirstAssist={onCognitiveAssist ?? (() => {})} onSolve={first=>attack(first, first ? 2 : 1, undefined,true)}
          onPracticeComplete={()=>attack(false,1,undefined,false)}/>
      : isBrain(question)
      ? <BrainMission key={lessonKey??index} question={question} voiceAllowed={voiceAllowed} foundationNumbers={foundationNumbers} onSolve={attack} onMiss={guard} reduced={reduced}
          mazeProgress={mazeProgress} onMazeProgress={onMazeProgress}/>
      : <Mission key={lessonKey??index} question={question} onSolve={attack} onMiss={guard} onLoadMiss={guard}
        voiceAllowed={voiceAllowed} reduced={reduced} legacyGuidance={legacyGuidance} foundationNumbers={foundationNumbers} foundationKana={foundationKana}/>;
  const special = phase === 'ready' || phase === 'charge' || phase === 'beam';
  return <MissionActors.Provider value={{robot,stars,weaponLevel,variant}}>
  <SplitMission.Provider value={!special&&isSpatial(question)?{...duel,header}:null}>
  <div className="battle-mission" data-mission-kind={question.kind} data-question-slot={slotId} data-question-ordinal={ordinal}
    data-requested-level={isBrain(question)?question.requestedLevel:undefined}>
    <div className="battle-hud" data-boss={total === 5 || undefined} data-phase={phase} data-weapon={robot.weapon}>
      {!rail && <MissionPair duel={duel}/>}
      <div className="battle-center">
        <div className="battle-barriers" role="img" aria-label={`バリア のこり ${barriers}まい`}>
          {Array.from({ length: total }, (_, i) => <i key={i} data-broken={i >= barriers || undefined}/>)}
        </div>
        {total === 5 && phase === 'question' && <b className="boss-badge">👑 {places[arena][0]}</b>}
        {special && <b className="battle-full" role="img" aria-label="まんたん">⚡⚡⚡</b>}
        {caption && !special && <span className="battle-call">{caption}</span>}
      </div>
      <div className="battle-enemy" role="img" aria-label={cardName(variant)}>
        {miss > 0 && !special && <span className="enemy-call" key={miss}>カキーン！</span>}
        {purified && <span className="enemy-cleared" aria-hidden="true">✦</span>}
      </div>
      <FxCanvas effect={effect} reduced={reduced}/>
    </div>
    {special ? <section className="special" data-screen="special">
      <div className="special-copy">
        <div className="power" role="meter" aria-label="ビームの パワー" aria-valuemin={0} aria-valuemax={5} aria-valuenow={power}>
          {[1, 2, 3, 4, 5].map(level => <i key={level} data-lit={level <= power || undefined}/>)}
        </div>
      </div>
      <Tap className="gold full beam-trigger" disabled={phase === 'beam'} onClick={charge}
        label={phase==='beam'?'ビーム！':wrapLesson?'ビームを うつ':'れんだ！！'}>
        <PlayCue name="beam"/>{phase === 'beam' ? '🌈' : wrapLesson ? 'ビーム' : '👆 れんだ'}
      </Tap>
    </section> : (wrapLesson?wrapLesson(lesson):lesson)}
  </div></SplitMission.Provider></MissionActors.Provider>;
}
