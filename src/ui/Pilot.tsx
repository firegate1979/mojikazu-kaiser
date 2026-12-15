import { type Arena } from '../game/stages';
import { View, Pilot3D } from '../three/View';
import type { PickTarget } from '../three/Pilot3D';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { attackDuration, attackFor, combos, beamDuration } from '../anim/moves';
import { sound } from '../audio/sound';
import { awakenedBoss, cards, type Station } from '../game/routes';
import { equippedStars, type Save } from '../game/save';
import { awakenedSet } from '../game/sets';
import { HapticButton as Tap } from './HapticButton';

import { ground, kaijuFor } from '../game/kaiju';
import {
  advance,
  autoFinish,
  awake as isAwake,
  battleLength,
  beamReady,
  conclude,
  downTime,
  exitTime,
  gauge,
  interrupt,
  lastChance,
  sceneCue,
  spawn,
  strike,
  warning,
  type Enemy,
  type Hit,
} from '../game/enemyAI';

export type Action = 'idle' | 'dash' | 'jump' | 'attack' | 'guard' | 'ram' | 'unfold' | 'charge' | 'beam' | 'victory';
const duration = {
  idle: 0,
  dash: 480,
  jump: 850,
  attack: attackDuration,
  guard: 1600,
  ram: 950,
  unfold: 700,
  charge: 1500,
  beam: beamDuration,
  victory: 900,
};
const captions = {
  idle: '',
  dash: 'シュゴォッ！',
  jump: 'ジャンプ！',
  attack: '',
  guard: 'バリア！',
  ram: 'ドッカーン！',
  unfold: 'シャキーン！',
  charge: '👆 れんだ！',
  beam: 'キラーン！',
  victory: 'だいしょうり！',
};

export function Pilot({
  arena,
  save,
  trip,
  test,
  reduced,
  patrolSeconds,
  register,
  exit,
}: {
  arena: Arena;
  save: Save;
  trip: Station;
  test: boolean;
  reduced: boolean;
  patrolSeconds?: 30;
  register: (id: number) => void;
  exit: () => void;
}) {
  const robot = save.robot;
  const [impactWord,setImpactWord] = useState('');
  const expiry = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(expiry.current), []);
  const onImpact = useCallback(() => {
    sound.effect(({sky:'sky',ocean:'ocean',city:'city',volcano:'volcano',glacier:'ice',
      canyon:'canyon',galaxy:'space','dark-orbit':'space'} as const)[arena]);
    setImpactWord(({ocean:'ザッパーン！',city:'ドッシーン！',sky:'ビューン！',glacier:'パキーン！',volcano:'ゴゴゴッ！',canyon:'ズドーン！',galaxy:'キラーン！','dark-orbit':'ドカーン！'})[arena]);
    clearTimeout(expiry.current);
    expiry.current = setTimeout(() => setImpactWord(''),650);
  }, [arena]);
  const [combo, setCombo] = useState(0);
  const queued = useRef(0);
  const move = combos[(combo + combos.length - 1) % combos.length];
  const weapon = attackFor(robot.weapon, move);
  const [action, setAction] = useState<Action>('idle');
  const [train, setTrain] = useState(false);
  const [foe, setFoe] = useState<Enemy>(() => {
    const enemy = spawn(trip.enemy);
    return { ...enemy, limit: patrolSeconds ?? enemy.limit, awakened: awakenedBoss(trip) };
  });
  const current = useRef(foe);
  const clock = useRef(0);
  const controls = useRef(action);
  controls.current = action;
  const cue = sceneCue(foe, reduced);
  const warn = warning(foe);
  const falling = foe.act === 'down';
  const ball =
    foe.act === 'block'
      ? 'return'
      : foe.act === 'push'
        ? 'splat'
        : foe.act === 'attack' || foe.act === 'practice'
          ? 'incoming'
          : 'none';
  const [power, setPower] = useState(0);
  const [shield, setShield] = useState(3);
  const [counters, setCounters] = useState(0);
  const enemy = foe.card;
  const spec = kaijuFor(enemy);
  const finished = useRef(false);
  const callbacks = useRef({ register, exit });
  callbacks.current = { register, exit };
  const pick = useRef<PickTarget>(null);
  const tap = useRef([0, 0]);
  const highTap = useRef(false);
  const busy = falling || action === 'beam' || action === 'victory' || action === 'charge';
  const over = falling || foe.act === 'victory';
  const ready = !over && beamReady(foe);
  const final = ready && lastChance(foe);
  const limit = patrolSeconds ?? battleLength(foe.boss);
  const auto = useRef(false);
  const awake = awakenedSet(robot);
  function leave() {
    if (finished.current) return;
    finished.current = true;
    callbacks.current.exit();
  }
  function publish(next: Enemy) {
    const old = current.current;
    current.current = next;
    setFoe(next);
    if (old.impact !== next.impact) {
      if (next.hit === 'reflect' || next.hit === 'counter') setCounters((n) => n + 1);
      setShield((n) => (next.hit === 'beam' || beamReady(next) ? 0 : Math.max(1, n - (awake ? 2 : 1))));
      if (['reflect','counter','ram','beam'].includes(next.hit)) sound.effect('crack');
      if (next.act === 'down') {
        queued.current = 0;
        callbacks.current.register(next.card);
      }
    }
    const nowCue = sceneCue(next, reduced);
    if (next.act === 'push' && next.special) setTrain(false);
    if (nowCue === sceneCue(old, reduced)) {
      if (nowCue === 'sparks' && Math.floor(downTime(old, reduced) * 5) !== Math.floor(downTime(next, reduced) * 5))
        sound.effect('spark');
      return;
    }
    switch (nowCue) {
      case 'roar':
      case 'down':
        sound.effect('roar', {skeleton: kaijuFor(next.card).rig});
        break;
      case 'charge':
        sound.effect('siren');
        sound.say('シールドで はねかえせ！');
        break;
      case 'fire':
        sound.effect('blaster');
        break;
      case 'attack':
        sound.effect(ground(next.attack) ? 'thud' : 'launch');
        break;
      case 'block':
        sound.effect('reflect');
        break;
      case 'push':
        sound.effect('goo');
        break;
      case 'dodge':
        sound.effect('jet');
        break;
      case 'stun':
        sound.effect('piyo');
        break;
      case 'sparks':
        sound.effect('spark');
        break;
      case 'thud':
        sound.effect('fallBoom', {delay: 1.1});
        break;
      case 'purify':
        sound.effect('purify');
        break;
    }
  }
  function hit(kind: Hit, index = 0) {
    publish(strike(current.current, kind, index, awake ? 2 : 1));
  }
  function defend(which: 'guard' | 'jump') {
    // A warned special may still be reflected while the beam is only charging.
    if (busy && !(warn && action === 'charge')) return;
    setTrain(false);
    setAction(which);
    controls.current = which;
    const now = (performance.now() - clock.current) / 1000;
    publish(advance(current.current, now, { guard: which === 'guard', airborne: which === 'jump' }, false, which === 'guard'));
  }
  // The finishing beam lights up (gold, rainbow) once the kaiju is weak or time runs late.
  useEffect(() => {
    if (!ready) return;
    setShield(0);
    sound.say('いまだ！ ビームで とどめだ！');
  }, [ready]);
  useEffect(() => {
    if (final) sound.say('ラストチャンス！');
  }, [final]);
  function finisher() {
    // Time is up: Kaiser fires the rainbow beam by itself and always wins.
    if (auto.current) return;
    auto.current = true;
    queued.current = 0;
    setTrain(false);
    setShield(0);
    setPower(5);
    controls.current = 'beam';
    setAction('beam');
  }
  useEffect(() => {
    clock.current = performance.now();
    const timer = setInterval(() => {
      const now = (performance.now() - clock.current) / 1000;
      const e = current.current,
        a = controls.current;
      // One kaiju per battle: after the short knockout scene, go straight to the capsule.
      if (e.act === 'down') {
        if (downTime({ ...e, now }, reduced) >= exitTime(e)) {
          clearInterval(timer);
          publish(conclude({ ...e, now }));
          setTrain(false);
          setPower(5);
          controls.current = 'victory';
          setAction('victory');
        } else publish({ ...e, now });
        return;
      }
      if (e.act === 'victory') return;
      if (now >= e.limit - 0.45 && !auto.current) finisher();
      // Safety net: a finisher that never connected still ends the battle at the limit.
      if (now >= e.limit + 0.6) return publish(autoFinish({ ...e, now }));
      publish(
        advance(e, now, { guard: a === 'guard', airborne: a === 'jump' }, ['ram', 'charge', 'beam', 'attack'].includes(a)),
      );
    }, 40);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (action !== 'attack') queued.current = 0;
    if (action === 'idle') return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const after = (ms: number, f: () => void) => timers.push(setTimeout(f, ms));
    if (action === 'attack') {
      sound.effect(weapon.effect, {weapon: robot.weapon});
      weapon.hits.forEach((ms, i) => after(ms, () => hit(move, i)));
    }
    if (action === 'guard') {
      sound.effect('shield');
    }
    if (action === 'ram') {
      sound.effect('shinkansen');
      after(180, () => {
        setTrain(true);
      });
      after(510, () => hit('ram'));
    }
    if (action === 'unfold') sound.effect('kiran');
    if (action === 'dash' || action === 'jump') sound.effect('jet');
    if (action === 'beam' || action === 'victory') {
      sound.effect('beam');
      sound.say(action === 'beam' ? 'キラーン！' : 'だいしょうり！');
      after(320, () => (action === 'beam' ? hit('beam') : callbacks.current.register(enemy)));
    }
    after(duration[action], () => {
      if (action === 'attack' && queued.current > 0) {
        queued.current--;
        setCombo((n) => n + 1);
        return;
      }
      if (action === 'victory') return leave();
      if (action === 'charge') return setAction('beam');
      setAction('idle');
    });
    return () => timers.forEach(clearTimeout);
  }, [action, enemy, weapon, combo]);

  const chargeTone = useRef(0);
  function special() {
    if (busy && action !== 'charge') return;
    publish(interrupt(current.current));
    if (action !== 'charge') chargeTone.current = shield ? 3 - shield : 0;
    if (chargeTone.current < 5) sound.chargePower(++chargeTone.current);
    if (action !== 'charge') {
      // Before it is ready the beam needs a little charging and only scratches the kaiju.
      if (!ready && shield > 1) {
        setShield((n) => Math.max(1, n - 1));
        return;
      }
      if (ready) setShield(0);
    }
    setTrain(false);
    setAction('charge');
    setPower((n) => Math.min(5, n + 1));
  }
  function attack() {
    if (busy) return;
    publish(interrupt(current.current));
    if (train) return setAction('ram');
    if (action === 'attack') {
      queued.current = Math.min(combos.length - 1, queued.current + 1);
      return;
    }
    setCombo((n) => n + 1);
    setAction('attack');
  }
  function describeAction() {
    if (action === 'victory' || (busy && !falling)) return captions[action];
    switch (cue) {
      case 'down': return 'グオォォ……！';
      case 'thud': return 'ドッシーン！！';
      case 'sparks': return 'パチパチッ！';
      case 'explode': return 'ドカーン！！';
      case 'purify': return '✨ ゲット！';
      case 'block': return 'ガキィーン！';
      case 'knock': return 'ドッシーン！';
      case 'stun': return '⭐ ピヨピヨ！';
      case 'dodge': return 'ナイス！';
      case 'push': return 'グググ…！';
      case 'attack': return ground(foe.attack) ? '🦘 ジャンプ！' : 'ドカン！';
    }
    if (action === 'attack') return combo + ' コンボ！';
    if (!captions[action] && final) return '⏰ ラストチャンス！';
    if (!captions[action] && ready) return '🌈 いまだ！ ビームで とどめだ！';
    return captions[action];
  }
  const caption = describeAction();
  return (
    <section
      className="pilot"
      data-screen="pilot"
      data-card={enemy}
      data-rig={spec.rig}
      data-cue={cue}
      data-enemy={foe.act}
      data-hp={foe.hp}
      data-awake={isAwake(foe)}
      data-normal={foe.attack}
      data-weapon={attackFor(robot.weapon).sound}
      data-combo={combo}
      data-move={move}
      data-counters={counters}
      data-action={action}
      data-form={train ? 'train' : 'robot'}
      data-ball={ball}
      data-ready={ready || undefined}
      data-last={final || undefined}
      data-boss={foe.boss || undefined}
      data-limit={limit}
    >
      <div className="pilot-top">
        <div>
          <div className="fuel" style={{ '--battle': limit + 's' } as CSSProperties}>
            <i />
          </div>
        </div>
        <Tap label={test ? 'おわる' : 'カプセルへ'} onClick={leave}>⏭️</Tap>
      </div>
      <div
        className="pilot-stage"
        onPointerDownCapture={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          tap.current = [e.clientX, e.clientY];
          highTap.current = e.clientY < rect.top + rect.height / 2;
        }}
      >
        <Tap
          className="flight-zone"
          label="いどう ジャンプ アタック"
          onClick={() => {
            if (busy) return;
            if (warn || (foe.act === 'attack' && ground(foe.attack))) return defend('jump');
            const target = pick.current?.(tap.current[0], tap.current[1]);
            if (target === 'attack') return attack();
            if ((target === 'jump' || highTap.current) && !train) return defend('jump');
            setAction('dash');
          }}
        >
          <span aria-hidden="true" />
        </Tap>
        <View>
          <Pilot3D onImpact={onImpact} arena={arena}
            reduced={reduced}
            pick={pick}
            robot={robot}
            stars={equippedStars(save)}
            state={{ action, move, combo, train, foe, power, shield, epoch: clock.current, duration: duration[action] }}
          />
        </View>
        <div className="pilot-call">
          <div className="enemy-status">
            <small>{cards[enemy][0]}</small>
            <div className="enemy-bars">
              <span>
                ❤️
                <i>
                  <b style={{ width: (100 * foe.hp) / foe.max + '%' }} />
                </i>
              </span>
              <span>
                ☄
                <i>
                  <b style={{ width: 100 * gauge(foe) + '%' }} />
                </i>
              </span>
            </div>
          </div>
          {warn ? (
            <div className="enemy-alert" data-special={spec.special.label}>
              ⚠️ ガード！！ 🛡️
            </div>
          ) : (
            <strong key={combo}>
              {impactWord || caption} {action === 'charge' && '★'.repeat(power)}
            </strong>
          )}
        </div>
        {cue === 'purify' && (
          <div className="kaiju-card">
            <span>{cards[enemy][0]}</span>
            ⭐
          </div>
        )}
      </div>
      <div className="pilot-pad" data-warn={warn || undefined}>
        <Tap className="red" onClick={attack}>
          <span>⚔️</span>アタック
        </Tap>
        <div className={'defend' + (warn ? ' pulse' : '')}>
          <Tap className="blue" onClick={() => defend('guard')}>
            <span>🛡️</span>ガード
          </Tap>
        </div>
        <Tap
          className="purple"
          onClick={() => {
            if (busy) return;
            if (train) {
              setTrain(false);
              setAction('unfold');
            } else {
              publish(interrupt(current.current));
              setAction('ram');
            }
          }}
        >
          <span>{train ? '🤖' : '🚄'}</span>{train ? 'ロボ' : 'トレイン'}
        </Tap>
        <Tap className={'gold' + (ready ? ' charged' : '') + (final ? ' last' : '')} onClick={special}>
          <span>🌈</span>ビーム
        </Tap>
      </div>
    </section>
  );
}
