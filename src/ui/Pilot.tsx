import { type Arena } from '../game/stages';
import { View, Pilot3D } from '../three/View';
import type { PickTarget } from '../three/Pilot3D';
import { useCallback, useEffect, useRef, useState } from 'react';
import { attackDuration, attackFor, combos, beamDuration } from '../anim/moves';
import { sound } from '../audio/sound';
import { awakenedBoss, cards, isBoss, roster, type Station } from '../game/routes';
import { equippedStars, type Save } from '../game/save';
import { awakenedSet } from '../game/sets';
import { HapticButton as Tap } from './HapticButton';

import { attacks, ground, kaijuFor } from '../game/kaiju';
import {
  advance,
  age,
  awake as isAwake,
  downTime,
  gauge,
  interrupt,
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
  victory: 1250,
};
const captions = {
  idle: 'そらを タップで ジャンプ！',
  dash: 'シュゴォッ！',
  jump: 'ジャンプ！',
  attack: '',
  guard: 'バリア！',
  ram: 'ドッカーン！',
  unfold: 'シャキーン！',
  charge: 'れんだ だ！',
  beam: 'キラキラ じょうか！',
  victory: 'だいしょうり！',
};

export function Pilot({
  arena,
  save,
  trip,
  test,
  reduced,
  register,
  exit,
}: {
  arena: Arena;
  save: Save;
  trip: Station;
  test: boolean;
  reduced: boolean;
  register: (id: number) => void;
  exit: () => void;
}) {
  const robot = save.robot;
  const [impactWord,setImpactWord] = useState('');
  const expiry = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(expiry.current), []);
  const onImpact = useCallback((word: string) => {
    sound.effect(({sky:'sky',ocean:'ocean',city:'city',volcano:'volcano',glacier:'ice',
      canyon:'canyon',galaxy:'space','dark-orbit':'space'} as const)[arena]);
    setImpactWord(word);
    clearTimeout(expiry.current);
    expiry.current = setTimeout(() => setImpactWord(''),650);
  }, [arena]);
  const [combo, setCombo] = useState(0);
  const queued = useRef(0);
  const move = combos[(combo + combos.length - 1) % combos.length];
  const weapon = attackFor(robot.weapon, move);
  const [action, setAction] = useState<Action>('idle');
  const [train, setTrain] = useState(false);
  const [foe, setFoe] = useState<Enemy>(() => ({ ...spawn(trip.enemy), awakened: awakenedBoss(trip) }));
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
  const round = useRef(0);
  const [counters, setCounters] = useState(0);
  const enemy = foe.card;
  const spec = kaijuFor(enemy);
  const boss = isBoss(enemy);
  const finished = useRef(false);
  const callbacks = useRef({ register, exit });
  callbacks.current = { register, exit };
  const pick = useRef<PickTarget>(null);
  const tap = useRef([0, 0]);
  const highTap = useRef(false);
  const busy = falling || action === 'beam' || action === 'victory' || action === 'charge';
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
      setShield((n) => (next.hit === 'beam' ? 0 : Math.max(0, n - (awake ? 2 : 1))));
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
        if (next.misses >= 2) sound.say('シールドボタンを おしてね！');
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
        sound.effect('fallBoom', {delay: 1.6});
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
    if (busy) return;
    setTrain(false);
    setAction(which);
    controls.current = which;
    const now = (performance.now() - clock.current) / 1000;
    publish(advance(current.current, now, { guard: which === 'guard', airborne: which === 'jump' }, false, which === 'guard'));
  }
  useEffect(() => {
    const bonus = setTimeout(() => setShield(0), 7500);
    return () => clearTimeout(bonus);
  }, [enemy]);
  useEffect(() => {
    clock.current = performance.now();
    const timer = setInterval(() => {
      const now = (performance.now() - clock.current) / 1000;
      const e = current.current,
        a = controls.current;
      if (now < 60 && e.act === 'down' && downTime({ ...e, now }, reduced) >= 6.6) {
        const team = roster[trip.line];
        publish(spawn(team[(trip.stop + round.current++) % team.length], now, e));
        setTrain(false);
        setPower(0);
        setShield(3);
        return;
      }
      publish(
        advance(e, now, { guard: a === 'guard', airborne: a === 'jump' }, ['ram', 'charge', 'beam', 'attack'].includes(a)),
      );
    }, 40);
    const end = setTimeout(() => {
      clearInterval(timer);
      publish(advance(current.current, 60, { guard: false, airborne: false }));
      setTrain(false);
      setPower(5);
      setAction('victory');
    }, 60000);
    return () => {
      clearInterval(timer);
      clearTimeout(end);
    };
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
      sound.say(captions[action]);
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
    if (shield > 0) {
      setShield((n) => Math.max(0, n - 1));
      if (shield > 1) return;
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
      case 'purify': return test ? '✨ じょうか！' : '✨ じょうか！ カード ゲット！';
      case 'block': return 'ガキィィーン！！';
      case 'knock': return 'すごい！ ドッシーン！';
      case 'stun': return '⭐ ピヨピヨ！ ダメージ ２ばい！';
      case 'dodge': return 'ジャンプで かわした！ すごい！';
      case 'push':
        if (!foe.special) return 'へっちゃら！';
        return age(foe) <= 0.8 ? 'グググ…！' : 'だいじょうぶ！ つぎは 🛡️ で はねかえそう！';
      case 'attack': return attacks[foe.attack].label + (ground(foe.attack) ? ' 🦘' : '');
    }
    if (action === 'attack') return combo + ' コンボ　' + weapon.label;
    return train && action === 'idle' ? 'タップで はしろう！' : captions[action];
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
    >
      <div className="pilot-top">
        <div>
          <b>{test ? 'テストそうじゅう' : boss ? '👑 ボスけっせん' : 'ごほうび そうじゅう'}</b>
          <div className="fuel">
            <i />
          </div>
        </div>
        <Tap onClick={leave}>{test ? 'おわる ›' : 'カプセルへ すすむ ›'}</Tap>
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
            <small>
              {isAwake(foe) ? '🔥かくせい ' : boss ? '👑 ' : ''}
              {cards[enemy][1]} {'⬢'.repeat(shield)}
            </small>
            <div className="enemy-bars">
              <span>
                HP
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
            <div className="enemy-alert">
              ⚠️ かいじゅうの ひっさつわざ！「{spec.special.label}」<br />
              {cue === 'push' ? 'グググ…！ ' : ''}🛡️ シールドで はねかえせ！　🦘 ジャンプ！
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
            {cards[enemy][1]}
          </div>
        )}
      </div>
      <div className="pilot-pad">
        <Tap className="red" onClick={attack}>
          ⚔ アタック！
        </Tap>
        <div className={'defend' + (warn ? ' pulse' : '')}>
          <Tap className="blue" onClick={() => defend('guard')}>
            {warn && foe.misses >= 2 ? '👉' : '🛡'} バリア
          </Tap>
          <Tap className="jump" label="ジャンプ" onClick={() => defend('jump')}>
            🦘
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
          {train ? '🤖 ロボに もどる' : '🚅 へんけい！'}
        </Tap>
        <Tap className={'gold' + (shield === 0 ? ' charged' : '')} onClick={special}>
          <span>
            ⚡ ひっさつ <wbr />
            {shield ? 'チャージ！' : 'こうせん！'}
          </span>
        </Tap>
      </div>
    </section>
  );
}
