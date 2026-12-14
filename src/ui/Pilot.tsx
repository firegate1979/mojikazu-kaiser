import {View,Pilot3D,Startup} from '../three/View';
import type {PickTarget} from '../three/Pilot3D';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { attackDuration, attackFor, combos, beamDuration, isCannon } from '../anim/moves';
import { sound } from '../audio/sound';
import { FxCanvas, type Effect } from '../fx/FxCanvas';
import { cards, isBoss, lines, roster, type Station } from '../game/routes';
import { equippedStars, type Save } from '../game/save';
import { awakenedSet } from '../game/sets';
import { Enemy } from './Enemy';
import { HapticButton as Tap } from './HapticButton';
import { Train } from './Train';

export type Action = 'idle' | 'dash' | 'jump' | 'attack' | 'guard' | 'ram' | 'unfold' | 'charge' | 'beam' | 'victory';
export type Ball = 'none' | 'incoming' | 'return' | 'splat';
const duration = { idle: 0, dash: 480, jump: 850, attack: attackDuration, guard: 1600, ram: 950,
  unfold: 700, charge: 1500, beam: beamDuration, victory: 1250 };
const captions = { idle:'そらを タップで ジャンプ！', dash:'シュゴォッ！', jump:'ジャンプ！', attack:'',
  guard:'バリア！', ram:'ドッカーン！', unfold:'シャキーン！', charge:'れんだ だ！', beam:'キラキラ じょうか！', victory:'だいしょうり！' };

export function Pilot({ save, trip, test, reduced, register, exit }: {
  save: Save; trip: Station; test: boolean; reduced: boolean; register: (id: number) => void; exit: () => void;
}) {
  const robot = save.robot;
  const [combo, setCombo] = useState(0);
  const queued = useRef(0);
  const move = combos[(combo + combos.length - 1) % combos.length];
  const weapon = attackFor(robot.weapon, move);
  const [action, setAction] = useState<Action>('idle');
  const [train, setTrain] = useState(false);
  const [x, setX] = useState(23);
  const [ball, setBall] = useState<Ball>('none');
  const [power, setPower] = useState(0);
  const [shield, setShield] = useState(test || !trip.boss ? 3 : 0);
  const [round, setRound] = useState(0);
  const [counters, setCounters] = useState(0);
  const [impact, setImpact] = useState(0);
  const team = roster[trip.line];
  const enemy = round === 0 && !test ? trip.enemy : team[(trip.stop + round - 1) % team.length];
  const boss = isBoss(enemy);
  const finished = useRef(false);
  const callbacks = useRef({ register, exit });
  callbacks.current = { register, exit };
  const pick=useRef<PickTarget>(null);
  const tap=useRef([0,0]);
  const point = useRef({ x: 23, high: false });
  const busy = action === 'beam' || action === 'victory' || action === 'charge';
  const awake = awakenedSet(robot);
  const effect = useMemo<Effect | undefined>(() => {
    if (action === 'attack') return { style: weapon.sound, duration: attackDuration, hit: weapon.hit, critical: !!awake, funnels: robot.wing === 2 };
    if (action === 'charge') return { style:'charge', duration:1500 };
    if (action === 'beam' || action === 'victory') return { style:'beam', power, fromWeapon:isCannon(robot.weapon), duration:duration[action] };
  }, [action, weapon, awake, robot, power]);

  function leave() {
    if (finished.current) return;
    finished.current = true;
    callbacks.current.exit();
  }
  function hit() {
    setImpact(i => i + 1);
    setShield(n => Math.max(0, n - (awake ? 2 : 1)));
    sound.effect('crack');
  }
  useEffect(() => {
    const end = setTimeout(() => {
      setBall('none');
      setTrain(false);
      setPower(5);
      setAction('victory');
    }, 60000);
    return () => clearTimeout(end);
  }, []);

  useEffect(() => {
    const bonus = setTimeout(() => setShield(0), 7500);
    const toss = setInterval(() => setBall(b => b === 'none' ? 'incoming' : b), 5500);
    return () => { clearTimeout(bonus); clearInterval(toss); };
  }, [round]);

  const defending = useRef(false);
  defending.current = action === 'guard';
  useEffect(() => {
    if (ball === 'none' || busy) return;
    const timer = setTimeout(() => {
      if (ball === 'incoming') {
        sound.effect(defending.current ? 'shield' : 'goo');
        setBall(defending.current ? 'return' : 'splat');
      } else {
        if (ball === 'return') { hit(); setCounters(n => n+1); }
        setBall('none');
      }
    }, ball === 'incoming' ? 900 : 480);
    return () => clearTimeout(timer);
  }, [ball, busy]);

  useEffect(() => {
    if (action !== 'attack') queued.current = 0;
    if (action === 'idle') return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const after = (ms: number, f: () => void) => timers.push(setTimeout(f, ms));
    if (action === 'attack') {
      sound.effect(weapon.sound);
      for (const ms of weapon.hits) after(ms, hit);
    }
    if (action === 'guard') {
      sound.effect('shield');
      setBall(b => b === 'incoming' ? b : 'incoming');
    }
    if (action === 'ram') {
      sound.effect('horn');
      after(180, () => { setTrain(true); sound.effect('boost'); });
      after(510, hit);
    }
    if (action === 'unfold') sound.effect('kiran');
    if (action === 'dash' || action === 'jump') sound.effect('boost');
    if (action === 'beam' || action === 'victory') {
      sound.effect('beam');
      sound.say(captions[action]);
      after(320, () => { sound.effect('purify'); callbacks.current.register(enemy); });
    }
    after(duration[action], () => {
      if (action === 'attack' && queued.current > 0) {
        queued.current--;
        setCombo(n => n + 1);
        return;
      }
      if (action === 'victory') return leave();
      if (action === 'charge') return setAction('beam');
      if (action === 'beam') {
        setRound(n => n + 1);
        setPower(0);
        setShield(3);
      }
      setAction('idle');
    });
    return () => timers.forEach(clearTimeout);
  }, [action, enemy, weapon, combo]);

  function special() {
    if (busy && action !== 'charge') return;
    if (shield > 0) {
      setShield(n => Math.max(0, n - 1));
      sound.chargePower(4-shield);
      if (shield > 1) return;
    }
    setTrain(false);
    setBall('none');
    setAction('charge');
    sound.chargePower(Math.min(power + 1, 5));
    setPower(n => Math.min(5, n + 1));
  }
  function attack() {
    if (busy) return;
    if (train) return setAction('ram');
    if (action === 'attack') {
      queued.current = Math.min(combos.length - 1, queued.current + 1);
      return;
    }
    setCombo(n => n + 1);
    setAction('attack');
  }
  const caption = busy ? captions[action] : ball === 'return' ? 'カキィーン！' : ball === 'splat' ? 'べちょっ！'
    : action === 'attack' ? combo + ' コンボ　' + weapon.label : train && action === 'idle' ? 'タップで はしろう！' : captions[action];
  return <section className="pilot" data-screen="pilot" data-weapon={attackFor(robot.weapon).sound} data-combo={combo} data-move={move} data-counters={counters} data-action={action} data-form={train ? 'train' : 'robot'}
    style={{ '--rail': lines[trip.line].color, '--x': x + '%' } as CSSProperties}>
    <div className="pilot-top"><div><b>{test ? 'テストそうじゅう' : boss ? '👑 ボスけっせん' : 'ごほうび そうじゅう'}</b>
      <div className="fuel"><i/></div></div>
      <Tap onClick={leave}>{test ? 'おわる ›' : 'カプセルへ すすむ ›'}</Tap>
    </div>
    <div className="pilot-stage" onPointerDownCapture={e => {
      const rect = e.currentTarget.getBoundingClientRect();
      tap.current=[e.clientX,e.clientY];
      point.current = { x: Math.min(48, Math.max(23, 100 * (e.clientX-rect.left)/rect.width)), high: e.clientY < rect.top + rect.height / 2 };
    }}>
      <Tap className="flight-zone" label="いどう ジャンプ アタック" onClick={() => {
        if (busy) return;
        const {x, high} = point.current;
        setX(x);
        const target=pick.current?.(tap.current[0],tap.current[1]);
        if(target==='attack')return attack();
        setAction((target?target==='jump':high) && !train ? 'jump' : 'dash');
      }}><span aria-hidden="true"/></Tap>
      <View fallback={<>
      <div className="pilot-scene">
        <div className="skyline"/>
        <div className="pilot-unit" data-splat={ball === 'splat' || undefined}>
          {train ? <Train loadout={robot}/> : <Startup robot={robot} stars={equippedStars(save)}/>}
          {action === 'guard' && <svg className="hex" viewBox="0 0 100 120">
            <defs><pattern id="honey" width="30" height="17.32" patternUnits="userSpaceOnUse">
              <path d="M5 0H-5L-10 8.66L-5 17.32H5L10 8.66ZM20 -8.66H10L5 0L10 8.66H20L25 0ZM20 8.66H10L5 17.32L10 26H20L25 17.32Z" fill="#44dbff66" stroke="#d3ffff"/>
            </pattern></defs><ellipse cx="50" cy="60" rx="48" ry="57" fill="url(#honey)" stroke="#83ffff" strokeWidth="3"/>
          </svg>}
        </div>
        <div className="pilot-target" data-boss={boss || undefined}>
          <div key={impact} className={impact ? 'impact' : ''}><Enemy variant={enemy} miss={Number(ball === 'incoming')} purified={action === 'beam' || action === 'victory'}/></div>
        </div>
        {(ball === 'incoming' || ball === 'return') && <i key={ball} className={'orb ' + ball}/>}
        <FxCanvas effect={effect} reduced={reduced}/>
      </div>
      <Tap className="target-tap" label="かいじゅう アタック" onClick={attack}><span/></Tap>
      </>}>
        {fail=><Pilot3D reduced={reduced} fail={fail} pick={pick} robot={robot} stars={equippedStars(save)}
          state={{action,move,combo,train,ball,impact,power,enemy,shield,duration:duration[action]}}/>}
      </View>
      <div className="pilot-call"><small>{cards[enemy][1]}　{'⬢'.repeat(shield)}</small>
        <strong key={combo}>{caption} {action === 'charge' && '★'.repeat(power)}</strong></div>
    </div>
    <div className="pilot-pad">
      <Tap className="red" onClick={attack}>⚔ アタック！</Tap>
      <Tap className="blue" onClick={() => { if (!busy) { setTrain(false); setAction('guard'); } }}>🛡 バリア</Tap>
      <Tap className="purple" onClick={() => {
        if (busy) return;
        if (train) { setTrain(false); setAction('unfold'); }
        else setAction('ram');
      }}>{train ? '🤖 ロボに もどる' : '🚅 へんけい！'}</Tap>
      <Tap className={'gold' + (shield === 0 ? ' charged' : '')} onClick={special}><span>⚡ ひっさつ <wbr/>{shield ? 'チャージ！' : 'こうせん！'}</span></Tap>
    </div>
  </section>;
}
