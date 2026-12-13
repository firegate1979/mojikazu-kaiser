import { awakenedName, awakenedSet } from '../game/sets';
import { useEffect, useRef, useState } from 'react';
import { sound } from '../audio/sound';
import { attackDuration, attackMotion, attackFor, isCannon, autoFireDelay, beamDuration, chargeDuration,
  specialMotion, specialName } from '../anim/moves';
import type { Motion } from '../anim/tween';
import { FxCanvas, type Effect } from '../fx/FxCanvas';
import type { Robot } from '../game/parts';
import type { Question } from '../learning/curriculum';
import { isBoss } from '../game/routes';
import { Enemy } from './Enemy';
import { HapticButton as Tap } from './HapticButton';
import { Mission } from './Mission';
import { RobotRig } from './RobotRig';

type Props = {
  question: Question; index: number; variant: number;
  robot: Robot; stars: number; reduced: boolean; voiceAllowed: boolean;
  onSolve: (first: boolean, energy: 1 | 2 | 4) => void;
  next: (afterCharge: boolean) => void; finish: () => void;
};
type Phase = 'question' | 'attack' | 'ready' | 'charge' | 'beam';

export function BattleMission({ question, index, variant, robot, stars, reduced, voiceAllowed, onSolve, next, finish }: Props) {
  const awakened = awakenedSet(robot);
  const total = isBoss(variant) ? 5 : 4;
  const [barriers, setBarriers] = useState(total);
  const [miss, setMiss] = useState(0);
  const [motion, setMotion] = useState<Motion>();
  const [effect, setEffect] = useState<Effect>();
  const [phase, setPhase] = useState<Phase>('question');
  const [power, setPower] = useState(0);
  const [caption, setCaption] = useState('');
  const [purified, setPurified] = useState(false);
  const phaseRef = useRef<Phase>('question');
  const powerRef = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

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
    setCaption(name);
    setMotion(specialMotion(robot.weapon, true, awakened));
    setEffect({ style: 'beam', duration: beamDuration, power: level, fromWeapon: isCannon(robot.weapon), series: awakened });
    sound.effect(awakened?.id === 'liner' ? 'slash' : 'beam');
    sound.say(awakened ? `${awakenedName(awakened)}、かくせい！ ${name}` : name);
    after(290, () => {
      setPurified(total !== 5);
      sound.effect('purify');
    });
    after(beamDuration, finish);
  }

  const idleFire = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function charge() {
    if (phaseRef.current === 'ready') {
      if (idleFire.current !== undefined) {
        clearTimeout(idleFire.current);
        timers.current.delete(idleFire.current);
      }
      transition('charge');
      setMotion(specialMotion(robot.weapon, false, awakened));
      setEffect({ style: 'charge', duration: chargeDuration });
      after(chargeDuration, fire);
    }
    if (phaseRef.current !== 'charge') return;
    powerRef.current = Math.min(5, powerRef.current + 1);
    setPower(powerRef.current);
    sound.chargePower(powerRef.current);
  }

  function attack(first: boolean, energy: 1 | 2 | 4) {
    if (phaseRef.current !== 'question') return;
    transition('attack');
    onSolve(first, energy);
    const weapon = attackFor(robot.weapon);
    const funnels = robot.wing === 2;
    const critical = energy === 4;
    setMiss(0);
    setMotion(attackMotion(robot.weapon));
    setEffect({ style: weapon.sound, duration: attackDuration, hit: weapon.hit, critical, funnels });
    after(145, () => {
      sound.effect(weapon.sound);
      if (funnels) sound.effect('funnel');
    });
    after(weapon.hit, () => {
      setBarriers(total - 1 - index);
      setCaption(critical ? '⚡ フルチャージ！' : weapon.label);
      sound.effect('crack');
    });
    after(attackDuration, () => {
      setMotion(undefined);
      setEffect(undefined);
      setCaption('');
      if (index + 1 < total) {
        transition('question');
        next(critical);
      } else {
        transition('ready');
        idleFire.current = after(autoFireDelay, fire);
      }
    });
  }

  const special = phase === 'ready' || phase === 'charge' || phase === 'beam';
  return <div className="battle-mission">
    <div className="battle-hud" data-boss={total === 5 || undefined} data-phase={phase} data-weapon={robot.weapon}>
      <div className="battle-robot" data-action={phase === 'attack' || undefined}>
        <RobotRig loadout={robot} facing="right" motion={motion} stars={stars} reduced={reduced}/>
      </div>
      <div className="battle-center">
        <div className="battle-barriers" role="img" aria-label={`バリア のこり ${barriers}まい`}>
          {Array.from({ length: total }, (_, i) => <i key={i} data-broken={i >= barriers || undefined}/>)}
        </div>
        {total === 5 && phase === 'question' && <b className="boss-badge">👑 ボス {index+1}/5</b>}
        {special && <b className="battle-full">⚡ 100%</b>}
        {caption && !special && <span className="battle-call">{caption}</span>}
      </div>
      <div className="battle-enemy">
        <Enemy variant={variant} miss={miss} purified={purified}/>
        {miss > 0 && !special && <span className="enemy-call" key={miss}>べー！</span>}
        {barriers > 0 && <span className="enemy-barrier" aria-hidden="true"/>}
        {purified && <span className="enemy-cleared" aria-hidden="true">✦</span>}
      </div>
      <FxCanvas effect={effect} reduced={reduced}/>
    </div>
    {special ? <section className="special" data-screen="special">
      <div className="special-copy">
        <h1>{phase === 'beam' ? caption : 'ひっさつ こうせん！'}</h1>
        <div className="power" role="meter" aria-label="ビームの パワー" aria-valuemin={0} aria-valuemax={5} aria-valuenow={power}>
          {[1, 2, 3, 4, 5].map(level => <i key={level} data-lit={level <= power || undefined}/>)}
        </div>
      </div>
      <Tap className="gold full beam-trigger" disabled={phase === 'beam'} onClick={charge}>
        ⚡ ひっさつ ビーム！！<small>タップれんだ！</small>
      </Tap>
    </section> : <Mission key={index} question={question} onSolve={attack} onMiss={() => setMiss(n => n + 1)}
      voiceAllowed={voiceAllowed} reduced={reduced}/>}
  </div>;
}
