import { giantTicketState } from '../game/giantTicket';
import { voiceIds } from '../audio/voice';
import { counterForm, titanBarriers, titans, type TitanId } from '../game/titan';
import type { GiantSetup } from '../game/giantFight';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { SUPER_CONTACT } from '../anim/fightStyles';
import { awakenedSet } from '../game/sets';
import { attackFor, combos, specialName } from '../anim/moves';
import { sound } from '../audio/sound';
import { awake, sceneCue } from '../game/enemyAI';
import { kaijuFor } from '../game/kaiju';
import { awakenedBoss, cards, type Station } from '../game/routes';
import { equippedStars, type Save } from '../game/save';
import { battleStats } from '../game/progressionV91';
import { robotLook } from '../game/parts';
import { actionFrame, weaponAction } from '../game/weaponActionV92';
import { isJourneyArena, type Arena } from '../game/stages';
import {
  ARMORED_HP, FULL_CHARGE, assist, durations, patrolEnemy, pilotTap, wantedBoss, wantedTarget,
  starReady, startPatrol, stepPatrol, windowMs,
  type Assist, type BossId, type Patrol, type PilotAction, type PilotInput, type WantedProgress, type PatrolBoost,
} from '../game/wanted';
import { awakeningFor, fightAssist, fightChargePower, fightClashProgress, fightEnemy, fightFlick, fightHold, fightRelease, fightShield, fightTap, flick, hitHeight, holdDelay, HOLD_SLOP, READY_PROMPT_MS, rescueAwakening, startFight, stepFight, type Awakening, type Bands, type Fight, type Height } from '../game/fight';
import type { PickTarget } from '../three/Pilot3D';
import {PlayCue} from './PlayCue';
import { View, Pilot3D } from '../three/View';
import { Enemy } from './Enemy';
import { HapticButton as Tap } from './HapticButton';
import { VitalHeartsV93 } from './VitalHeartsV93';
import './wanted.css';

export type Action = PilotAction | 'charge';
const modes = [
  ['normal', 'ふつう',''], ['slow', 'ゆっくり',''], ['together', 'いっしょに','🤝'],
] as const;

type Props = {
  arena: Arena;
  titan?: TitanId;
  losses?: number;
  laterTour?: boolean;
  /** The real five-station boss. A ride's trip.boss is only its visual cast. */
  bossStation?: boolean;
  onOutcome?: (outcome:'won'|'lost') => void;
  onStrengthen?: () => void;
  onRetry?: () => void;
  night?:boolean;
  save: Save;
  trip: Station;
  test: boolean;
  practice?: boolean;
  reduced: boolean;
  patrolSeconds?: number;
  classic?: boolean;
  forceWanted?: boolean;
  wantedBossId?: BossId | 0;
  register: (id: number) => void;
  patrolBoost?: PatrolBoost;
  rideStar?: true;
  onRideStarSpent?: (boost: PatrolBoost, wanted?: WantedProgress) => void;
  onWanted?: (progress: WantedProgress, nextBoost?: PatrolBoost) => void;
  onBoostChange?: (nextBoost: PatrolBoost) => void;
  onBattleComplete?: () => void;
  /** Full power tickets in hand for rescue and the post-win offer. */
  tickets?: number;
  /** Go on against the same, now giant, rival. Takes over from `exit`. */
  onTransform?: (card: number, awakening: Awakening, setup:GiantSetup, wanted?:WantedProgress, lost?:boolean) => void;
  onSound?: () => void;
  exit: () => void;
};

type Battle = Patrol | Fight;
const doneBattle = (s: Battle) => s.phase === 'won' || s.phase === 'escaped' || s.phase === 'lost';
const advance = (s: Battle, ms: number) => 'hero' in s ? stepFight(s,ms) : stepPatrol(s,ms);

function caption(s: Battle) {
  switch (s.phase) {
    case 'fight':
      if (s.titan === 2 && s.now < s.exposedUntil) return '🌀 おなかが ひらいた！';
      if (s.foe === 'tele') return s.shieldRaised ? '🛡️ かまえた！' : s.titan ? titans[s.titan].attack+'！' : '🛡️ かまえよう！';
      if (s.hero?.kind === 'special') return '⚡ ちょうひっさつ！';
      if (s.clash) return 'つばぜりあい！ トントン！';
      if (s.now-s.clashWinAt < 950) return 'おしかち！';
      if (s.counterUntil > s.now) return 'かわした！ タップで はんげき！';
      if (s.now-s.downAt < 950) return 'ころんだ！ チャンス！';
      if (s.action === 'charge') return 'ためてるよ！';
      if (s.hero?.move.label) return s.hero.air ? 'くうちゅう ついげき！' : s.hero.move.label;
      if (s.now - s.breakAt < 1100) return 'よろいが はずれた！';
      if (s.foe === 'strike') return s.now-s.guardAt < 450 ? 'ガード！' : 'おっと！';
      if (s.action === 'beam') return '⚡ フルビーム！';
      return s.combo ? s.combo + ' コンボ！' : 'タップで アタック！';
    case 'warning': return 'わっかを みてね！';
    case 'reflect': return '🛡️ いま！ まもる！';
    case 'weak': return starReady(s) ? '⭐ じゃくてん！ ほしを タッチ！' : 'はねかえした！';
    case 'won': return 'やったね！';
    case 'lost': return 'つぎは ここから！';
    case 'escaped': return s.wanted ? 'にげた！ つぎは ここから！' : 'パトロール おつかれさま！';
  }
  if (s.action === 'beam' && s.bonusHit) return '⭐ ひらめき パワー！';
  if (s.action === 'beam' && s.special) return '⚡ フルビーム！';
  if (s.breakBit && s.now - s.breakAt < 1400) return 'よろいが はずれた！';
  if (s.armor && s.hp <= ARMORED_HP) return '🔒 わっかで 🛡️ → ⭐';
  if (s.action === 'attack') return s.combo + ' コンボ！';
  if (s.action === 'guard') return 'わっかを まってね！';
  if (s.action === 'ram') return 'トレイン！';
  if (s.action === 'beam') return 'キラーン！';
  if (s.wanted) return s.notes.reflected ? '🛡️ はねかえして → ⭐' : 'わっか → 🛡️ → ⭐';
  return 'タップで アタック！';
}

function announceBoss(s:Battle) {
  const boss = wantedBoss(s.notes);
  sound.say(boss.id === 1 ? 'こうてつアームだ！' : boss.id === 2 ? 'つばさガードだ！' : 'ほしぞらキングだ！');
}

export function Pilot({ arena, titan, losses = 0, laterTour = false, bossStation, onOutcome, onStrengthen, onRetry, night=false, save, trip, test, practice=false, reduced, patrolSeconds, classic=false, forceWanted, wantedBossId, register, onWanted, patrolBoost, rideStar, onRideStarSpent, onBoostChange, onBattleComplete, tickets = 0, onTransform, onSound, exit }: Props) {
  const [robot] = useState(()=>robotLook(save));
  const [stars] = useState(()=>equippedStars(save));
  const learningReward = !test && !forceWanted && !titan;
  const [stats] = useState(() => battleStats(save));
  const [options] = useState(() => ({
    titan, losses:titan ? save.titanV1?.lost[titan] ?? 0 : losses, laterTour,
    bossStation:!test && (bossStation ?? trip.boss),
    shieldRank:(stats.shield-2400)/200, head:robot.head, wing:robot.wing, set:awakenedSet(robot)?.id,
    barriers:titan ? titanBarriers(save,titan) : undefined,
    counterForm:!!(titan && counterForm(titan,stats)),
  }));
  // Station practice, training, and Hangar rematches have no Board award.
  const automatic = learningReward && !!patrolSeconds && !!onBattleComplete;
  const [s, render] = useState<Battle>(() => {
    // A resumed board can only face the rival pinned at launch. A completed
    // pin never advances the same reward into another wanted battle.
    const wanted = !titan && wantedBossId !== 0 && (!!forceWanted || trip.boss || !!patrolSeconds);
    const boost = learningReward ? patrolBoost : undefined;
    const star = learningReward && !!patrolSeconds && !!rideStar;
    const requested = wantedBossId || undefined;
    if (classic) return startPatrol(wanted,save.wanted,stats,patrolSeconds,boost,requested,star);
    const card = wanted && !test ? (wantedTarget(save.wanted)?.card ?? trip.enemy) : trip.enemy;
    const rig = kaijuFor(card).rig;
    return startFight(wanted,save.wanted,stats,patrolSeconds,boost,requested,star,robot.weapon,rig === 'wyvern' || rig === 'cosmic',practice,options);
  });
  // The ref, not an interval closure or an animation callback, is authoritative.
  // Profile updates immediately rerender App; never restart the fight on them.
  const current = useRef(s);
  const callbacks = useRef({ register, onWanted, onBoostChange, onRideStarSpent, onBattleComplete, onOutcome, onTransform, tickets, exit });
  callbacks.current = { register, onWanted, onBoostChange, onRideStarSpent, onBattleComplete, onOutcome, onTransform, tickets, exit };
  const offer = () => {
    const battle = current.current;
    if (!callbacks.current.onTransform || practice) return;
    if ('hero' in battle && battle.phase === 'lost' && clock.current.after < (reduced ? 600 : 2800)) return;
    return awakeningFor(battle,callbacks.current.tickets) ??
      ('hero' in battle && battle.hero?.kind !== 'special' ? rescueAwakening(battle,callbacks.current.tickets) : undefined);
  };
  const left = useRef(false);
  const clock = useRef({ last:0, paused:false, after:0 });
  const [after, setAfter] = useState(0);
  const [weakAt, setWeakAt] = useState(-Infinity);
  const [paused, setPaused] = useState(false);
  const pick = useRef<PickTarget>(null);
  const projection = useRef<Bands>(null);
  const gesture = useRef<{id:number; x:number; y:number; at:number; moved:boolean; flicked:boolean}|null>(null);
  const touchIds = useRef(new Map<number,number>());
  const suppressClick = useRef(false);
  const tap = useRef({x:0, y:0, high:false});
  const onImpact = useCallback(() => {
    if (clock.current.paused || left.current) return;
    sound.effect(({sky:'sky',ocean:'ocean',city:'city',volcano:'volcano',glacier:'ice',
      canyon:'canyon',dino:'canyon',abyss:'ocean',toy:'rail',desert:'canyon',skyrail:'sky',moon:'space',galaxy:'space','dark-orbit':'space'} as const)[arena]);
  }, [arena]);

  function commit(next: Battle) {
    const prev = current.current;
    if (next === prev || left.current) return;
    current.current = next;
    render(next);
    // Save HP and consumption together. Reopening the same board checkpoint
    // cannot grant a second weak bonus or restore a spent starting charge.
    const spent = learningReward && (prev.boost.charge !== next.boost.charge ||
      prev.boost.weakBonus !== next.boost.weakBonus);
    if (prev.rideStar && !next.rideStar && callbacks.current.onRideStarSpent) {
      callbacks.current.onRideStarSpent(next.boost, next.notes!==prev.notes ? next.notes : undefined);
    } else if (!test && next.notes !== prev.notes && callbacks.current.onWanted) {
      callbacks.current.onWanted(next.notes, spent ? next.boost : undefined);
    } else if (spent) callbacks.current.onBoostChange?.(next.boost);
    // Don't interrupt a shield or star cue with the charge announcement.
    if (prev.charge < FULL_CHARGE && next.charge === FULL_CHARGE && (next.phase === 'approach' || next.phase === 'fight')) {
      sound.say('イッパツ・フルチャージ！');
    }
    if ('hero' in next && 'hero' in prev) {
      if (next.superCount !== prev.superCount) {
        const line = awakenedSet(robot)?.move;
        if (line && voiceIds(line)) sound.say(line);
        else sound.effect('transform');
      }
      else if (next.charge === FULL_CHARGE && prev.now - prev.readyAt < READY_PROMPT_MS &&
        next.now - next.readyAt >= READY_PROMPT_MS && !doneBattle(next)) sound.say('ほしを タッチ！');
    }
    const broke = next.breakBit && next.breakAt !== prev.breakAt;
    if (broke) sound.effect('crack');
    if ('foe' in next && 'foe' in prev) {
      if (broke && next.hero?.kind !== 'special') sound.say('よろいが はずれた！');
      if (next.foe !== prev.foe && next.foe === 'tele') {
        sound.effect('siren');
        if (next.major && voiceIds('シールドで はねかえせ！')) sound.say('シールドで はねかえせ！',true);
      }
      if (next.guardAt !== prev.guardAt) sound.effect('shield');
      if (next.clash && next.clash.taps !== prev.clash?.taps) sound.effect('clash');
      if (next.action === 'charge' && prev.action !== 'charge') sound.effect('charge');
      if (next.hero?.kind === 'rush' && next.hero.start !== prev.hero?.start) sound.effect(next.style === 'drill' ? 'boost' : 'shinkansen');
      if (next.dodgeAt !== null && next.dodgeAt !== prev.dodgeAt) sound.effect('jet');
      if (next.counterUntil > prev.counterUntil) sound.say('かわした！');
      if (next.clashWinAt !== prev.clashWinAt) sound.say('おしかち！');
      else if (next.downAt !== prev.downAt && next.hp && next.hero?.kind !== 'special') sound.say('ころんだ！ チャンス！');
      if (next.impact !== prev.impact) {
        if (next.action === 'beam') sound.effect('beam');
        else sound.effect('fightHit', {
          weapon:robot.weapon, power:1 + .035 * Math.min(12,next.combo),
          stage:next.wanted && (prev.notes.partBreakBits ?? 0) !== 7 ? 1 : 0,
        });
      }
    }
    // A super can reach zero HP before its recovery ends. Settle the Board
    // receipt on contact so a reload during the cut-in cannot replay a win.
    const lethalSuper = prev.hp > 0 && next.hp === 0 && 'hero' in next && next.hero?.kind === 'special';
    const terminal = next.phase !== prev.phase && doneBattle(next) && (next.phase !== 'won' || prev.hp > 0);
    if (automatic && (lethalSuper || terminal)) callbacks.current.onBattleComplete?.();
    if (next.phase === prev.phase) return;
    if (next.phase === 'won' || next.phase === 'lost') callbacks.current.onOutcome?.(next.phase);
    switch (next.phase) {
      case 'fight': break;
      case 'warning':
        sound.effect('siren');
        sound.say('わっかを みてね！');
        break;
      case 'reflect':
        sound.effect('blaster');
        sound.say('いま！ まもる！');
        break;
      case 'weak':
        sound.effect('reflect');
        sound.say('ほしを タッチ！');
        break;
      case 'approach':
        if (broke) sound.say('よろいが はずれた！');
        break;
      case 'escaped':
        sound.say(next.wanted ? 'つぎは ここから！' : 'パトロール おつかれさま！');
        break;
      case 'lost':
        sound.effect('shield');
        sound.say('つぎは ここから！');
        break;
      case 'won':
        if (learningReward) callbacks.current.register(trip.enemy);
        sound.effect('roar', {skeleton:kaijuFor(next.wanted && !test ? wantedBoss(next.notes).card : trip.enemy).rig});
        sound.say('やったね！');
        break;
    }
  }

  function tick() {
    const timer = clock.current;
    if (left.current || timer.paused || document.hidden) return;
    const t = performance.now();
    const elapsed = Math.max(0, t - timer.last);
    timer.last = t;
    if (!doneBattle(current.current)) return commit(advance(current.current, elapsed));
    const won=current.current.phase==='won';
    if (current.current.phase === 'lost') {
      if (timer.after < 700 && timer.after+elapsed >= 700) sound.effect('shinkansen');
      const shown = timer.after < 2900;
      timer.after += elapsed;
      // A lost ride still owns its capsule. Leave time to choose カイザーマン,
      // but never strand the prize behind a button.
      if (automatic && timer.after >= (offer() ? reduced ? 8600 : 10800 : reduced ? 1400 : 4200)) {
        left.current = true;
        callbacks.current.exit();
        return;
      }
      if (shown) setAfter(timer.after);
      return;
    }
    // The awakening is the child's own choice, so its button never times out.
    if (automatic && !offer() && timer.after+elapsed >= (won ? reduced?1400:3600 : 1200)) {
      left.current=true;
      callbacks.current.exit();
      return;
    }
    if (!won) {timer.after+=elapsed;return;}
    // Only run the knockout choreography after a real HP-zero hit.
    if (timer.after >= 4900) return;
    if (timer.after < 1400 && timer.after + elapsed >= 1400) sound.effect('fallBoom');
    if (timer.after < 3000 && timer.after + elapsed >= 3000) sound.effect('purify');
    timer.after += elapsed;
    setAfter(timer.after);
  }

  useEffect(() => {
    const timer = clock.current;
    let blurred = false;
    let pageHidden = false;
    const visibility = () => {
      timer.paused = document.hidden || blurred || pageHidden;
      timer.last = performance.now(); // hidden time is discarded, not replayed
      if (timer.paused && 'hero' in current.current) {
        gesture.current = null;
        touchIds.current.clear();
        commit(fightRelease(current.current,false));
      }
      setPaused(timer.paused);
    };
    const blur = () => { blurred = true; visibility(); };
    const focus = () => { blurred = false; visibility(); };
    const hide = () => { pageHidden = true; visibility(); };
    const show = () => { pageHidden = false; blurred = false; visibility(); };
    visibility();
    if (titan && options.barriers !== undefined && options.barriers < 3 && voiceIds('バリア かいじょ！')) sound.say('バリア かいじょ！');
    if (current.current.wanted && !test && !timer.paused) announceBoss(current.current);
    const id = window.setInterval(tick, 40);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', blur);
    window.addEventListener('focus', focus);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('blur', blur);
      window.removeEventListener('focus', focus);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
    };
  }, []);

  const [confirmSkip, setConfirmSkip] = useState(false);
  useEffect(() => {
    if (!confirmSkip) return;
    const timer = setTimeout(() => setConfirmSkip(false), 2600);
    return () => clearTimeout(timer);
  }, [confirmSkip]);

  function leave() {
    if (left.current) return;
    tick();
    if (left.current) return;
    left.current = true;
    // Learning drops belong to the completed mission, not the foe's HP.
    callbacks.current.exit();
  }
  function transform() {
    const awakening = offer();
    if (!awakening || left.current) return;
    left.current = true;
    sound.effect('transform');
    const battle = current.current;
    if (automatic) callbacks.current.onBattleComplete?.();
    callbacks.current.onTransform!(enemy,awakening,{
      ap:battle.power, titan, fraction:battle.phase === 'won' ? undefined : battle.hp/battle.max,
      barriers:'hero' in battle ? battle.barriers : undefined,
      losses:'hero' in battle ? battle.losses : undefined,
      gentle:battle.notes.mode !== 'normal' || 'hero' in battle && battle.tapCount*1000 < (battle.now-battle.pausedMs)*1.5,
    },battle.wanted && battle.phase !== 'won' ? battle.notes : undefined,battle.phase === 'lost');
    sound.say('へんしん！');
  }
  function select(mode: Assist) {
    if (clock.current.paused || document.hidden || left.current) return;
    tick();
    const battle = current.current;
    const next = 'hero' in battle ? fightAssist(battle,mode) : assist(battle,mode);
    if (next === current.current) return;
    commit(next);
    if (mode === 'slow') sound.say('ゆっくり いこう！');
    if (mode === 'together') sound.say('いっしょに やろう！');
  }
  function input(key: PilotInput) {
    if (clock.current.paused || document.hidden || left.current) return;
    tick(); // late taps cannot land after timeout, even between two timer ticks
    const battle = current.current;
    if ('hero' in battle) return;
    const next = pilotTap(battle, key);
    if (next === current.current) return;
    if (key === 'weak') setWeakAt(next.now);
    commit(next);
    switch (next.action) {
      case 'guard': sound.effect('shield'); break;
      case 'attack': sound.effect(attackFor(robot.weapon, combos[(next.combo-1)%combos.length]).effect, { weapon:robot.weapon }); break;
      case 'beam':
        if (key === 'weak') sound.effect('weapon', { weapon:robot.weapon });
        else sound.effect('beam');
        break;
      case 'ram': sound.effect('shinkansen'); break;
      case 'unfold': sound.effect('kiran'); break;
      case 'dash':
      case 'jump': sound.effect('jet'); break;
    }
  }

  function updateFight(update: (battle: Fight) => Fight) {
    if (clock.current.paused || document.hidden || left.current) return;
    tick();
    const battle = current.current;
    if ('hero' in battle) commit(update(battle));
  }

  function directInput(key: Height | 'special') {
    updateFight(battle => fightTap(battle,key));
  }

  function steer(e: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || active.id !== e.pointerId || active.flicked) return;
    const dx = e.clientX-active.x, dy = e.clientY-active.y;
    const rect = e.currentTarget.getBoundingClientRect();
    const bands = projection.current;
    const motion = flick(dx,dy,rect.left+rect.width*(bands?.x ?? .5)-active.x,
      rect.top+rect.height*(bands?.y ?? .5)-active.y,
      Math.min(window.innerWidth,window.innerHeight));
    if (motion) {
      active.flicked = true;
      suppressClick.current = true;
      updateFight(battle => fightFlick(battle,motion));
    } else if (!active.moved && Math.hypot(dx,dy) >= HOLD_SLOP) {
      active.moved = true;
      updateFight(battle => fightRelease(battle,false));
    }
  }

  function finishGesture(e: PointerEvent<HTMLDivElement>, cancelled = false) {
    touchIds.current.delete(e.pointerId);
    const active = gesture.current;
    if (!active || active.id !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
    if (!cancelled && inside) steer(e);
    gesture.current = null;
    updateFight(battle => {
      suppressClick.current = active.flicked || active.moved || cancelled || !inside ||
        battle.chargingAt !== null || battle.now-active.at >= holdDelay(battle.notes.mode);
      return fightRelease(battle,!cancelled && inside && !active.flicked && !active.moved);
    });
  }

  const direct = 'hero' in s ? s : null;
  const legacy = 'hero' in s ? null : s;
  const rival = s.wanted && !test ? wantedBoss(s.notes) : undefined;
  const challenge = !titan && !s.wanted && !test && wantedBossId === undefined ? wantedTarget(s.notes) : null;
  const enemy = rival?.card ?? trip.enemy;
  const bits = rival ? s.notes.partBreakBits ?? 0 : 0;
  const plates = [1,2,4] as const;
  const removed = plates.filter(bit => bits & bit).length;
  const weapon = weaponAction(robot.weapon);
  // Keep effects on the same pause-safe clock as the HP transaction. Neither
  // a regular beam nor a remount replays the flash, even at zero HP.
  const elapsed = s.now + after - weakAt;
  const weakAge = elapsed < durations.beam && s.phase !== 'escaped' ? elapsed : undefined;
  const fx = weakAge !== undefined && weakAge < weapon.duration
    ? actionFrame(robot.weapon,weakAge,reduced) : null;
  const breaking = rival && s.breakBit && s.now + after - s.breakAt < 1400 ? s.breakBit : 0;
  const foe = { ...(direct ? fightEnemy(direct,enemy,after) : patrolEnemy(legacy!, enemy, after)), awakened:awakenedBoss(trip) };
  const spec = kaijuFor(enemy);
  const clash = direct ? fightClashProgress(direct) : 0;
  const cue = sceneCue(foe, reduced);
  const done = doneBattle(s);
  const awakening = offer();
  const action = foe.act === 'victory' ? 'victory' : done && after >= durations[s.action] ? 'idle' : s.action;
  const move = direct?.hero?.move.move ?? combos[(s.combo + combos.length - 1) % combos.length];
  const warn = s.phase === 'reflect';
  const weak = s.phase === 'weak';
  const ready = legacy ? starReady(legacy) : false;
  const full = s.charge === FULL_CHARGE;
  const superAge = direct?.hero?.kind === 'special' ? s.now-direct.hero.start : undefined;
  const cinematic = superAge !== undefined;
  const superColor = awakenedSet(robot)?.color ?? '#ffcf59';
  const battleElapsed = s.now - (direct?.pausedMs ?? 0);
  const prompted = !!direct && full && s.now - direct.readyAt >= READY_PROMPT_MS;
  const guided = s.notes.mode === 'together';
  const remaining = legacy ? Math.max(0, 1 - (s.now - s.since) / windowMs(legacy)) : 0;
  const armor = legacy?.armor;
  const note = direct ? 'よろい ' + removed + 'まい はずれた！' : s.notes.breached ? '🛡️ → ⭐ できた！' : s.notes.reflected ? '🛡️ の あとに ⭐！' : 'わっかで 🛡️！';
  const title = practice ? 'れんしゅうの まと' : titan ? titans[titan].name : rival?.name ?? (isJourneyArena(arena) ? cards[enemy][1] : 'かいじゅう');
  const lost = s.phase === 'lost';
  const retreatReady = !lost || after >= (reduced ? 600 : 2800);
  const retreatAge = lost ? after : undefined;
  const cueIcon = s.phase==='warning' ? '◎' : warn ? '🛡️' : weak ? ready?'⭐':'✨' :
    done ? s.phase==='won'?'🏆':'🚄' : direct?.foe === 'tele' ? '❗' : direct?.foe === 'strike' ? '🛡️' : armor ? '◎ → 🛡️ → ⭐' : full ? '🌈' : '👆 ⚔️';

  return (
    <section className={direct ? "pilot pilot-v90 pilot-direct" : "pilot pilot-v90"} data-screen="pilot" data-pilot-night={night||undefined}
      data-practice={practice || undefined} data-titan={titan} data-titan-barriers={titan && direct?.barriers}
      data-counter-form={options.counterForm && titan ? titans[titan].form : undefined}
      data-robot-hp={direct?.robotHp} data-shield-raised={direct?.shieldRaised || undefined} data-reduced={reduced || undefined}
      data-super-phase={superAge === undefined ? undefined : superAge < 900 ? 'cutin' : superAge < SUPER_CONTACT ? 'attack' : 'impact'}
      data-super-count={direct?.superCount} data-battle-elapsed={Math.floor(battleElapsed)} data-energy-tier={direct?.energy.tier}
      data-energy-stars={direct?.energy.star} data-energy-tempo={direct?.energy.tempo}
      data-boss-id={rival?.id} data-part-break-bits={bits} data-break-bit={breaking}
      data-weapon-class={weapon.kind} data-weak-action={fx?.kind} data-hit-stage={fx?.count}
      data-ap={s.power} data-weapon-level={stats.weaponLv} data-shield-ms={s.shieldMs}
      data-charge={s.charge} data-ride-star={s.rideStar} data-charge-step={s.chargeStep} data-special-ready={full}
      data-weak-bonus={s.boost.weakBonus} data-bonus-hit={s.bonusHit} data-special-hit={s.special}
      data-v90-phase={s.phase} data-foe={direct?.foe} data-fight-style={direct?.style}
      data-move-name={direct?.hero?.move.label || undefined} data-technique={direct?.hero?.kind} data-clash={direct?.clash ? Math.round(clash*100) : undefined} data-stagger={direct?.stagger}
      data-counter-ready={direct && direct.counterUntil > s.now ? true : undefined} data-air-follow={direct?.hero?.air || undefined} data-zone={direct?.hero?.height} data-chain={direct?.hero ? direct.hero.stage+1 : undefined} data-impact={s.impact} data-mode={s.notes.mode} data-wanted={s.wanted} data-armor={armor}
      data-paused={paused} data-card={enemy} data-rig={spec.rig} data-cue={cue} data-enemy={foe.act}
      data-hp={s.hp} data-max-hp={s.max} data-awake={awake(foe)} data-normal={foe.attack}
      data-weapon={attackFor(robot.weapon).sound} data-combo={s.combo} data-move={move}
      data-counters={s.reflections} data-action={action} data-form={s.train ? 'train' : 'robot'}
      data-ball={warn ? 'incoming' : weak ? 'return' : 'none'} data-ready={ready || undefined}
      data-boss={s.wanted || undefined} data-limit={s.limit/1000} data-scans={s.notes.scans}>
      <div className="pilot-top">
        {!practice && <Tap disabled={cinematic} className="pilot-skip" data-confirm-skip={confirmSkip || undefined}
          onClick={() => {
            if (confirmSkip) leave();
            else { setConfirmSkip(true); sound.effect('small'); }
          }}><PlayCue name="undo"/>{confirmSkip?'おわる？':'もどる'}</Tap>}
        <div className="pilot-gauges">
          <div className="pilot-instruments">
            {!practice && <div className="pilot-clock" role="meter" aria-label="のこり じかん" aria-valuemin={0}
              aria-valuemax={s.limit} aria-valuenow={Math.max(0,s.limit-battleElapsed)}>
              <span aria-hidden="true">⏱</span>
              <div className="fuel" style={{ '--battle': s.limit / 1000 + 's' } as CSSProperties}>
                <i style={{transform:'scaleX(' + Math.max(0,1 - battleElapsed/s.limit) + ')'}} />
              </div>
            </div>}
            <div className="beam-cells" role="meter" aria-label="ビーム チャージ"
              aria-valuemin={0} aria-valuemax={FULL_CHARGE} aria-valuenow={s.charge}>
              ⚡{Array.from({length:FULL_CHARGE},(_,i)=><i key={i} data-lit={i<s.charge}/>)}
            </div>
            {direct && !practice && <VitalHeartsV93 label="ロボの たいりょく" hp={direct.robotHp} max={direct.robotMax} smoke={false}/>}
            {s.boost.weakBonus && <b className="star-bonus">⭐</b>}
          </div>
        </div>
        <div className="assist-switch" role="group" aria-label="おたすけ">
          <span className="assist-title" aria-hidden="true">おたすけ</span>
          {modes.map(([mode,label,icon]) => (
            <button type="button" data-assist={mode} key={mode} disabled={done || cinematic}
              aria-label={label} aria-pressed={s.notes.mode === mode} onClick={() => select(mode)}>
              {mode!=='together'?<PlayCue name={mode==='normal'?'robot':'turtle'}/>:<span aria-hidden="true">{icon}</span>}
              <small aria-hidden="true">{mode==='together'?'いっしょ':label}</small>
            </button>
          ))}
        </div>
        {onSound && <button type="button" className="battle-audio" aria-label="おと" aria-pressed={save.sound} onClick={onSound}>
          <PlayCue name={save.sound?'listen':'muted'}/>
        </button>}
      </div>
      <div className="pilot-stage" onPointerDownCapture={e => {
        if (e.button !== 0 || (e.target as HTMLElement).closest('.wanted-choose,.pilot-special,.render-retry,.pilot-evade,.pinch-awaken')) return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (direct) {
          if (done || cinematic || paused || left.current) return;
          if (e.pointerType === 'touch') {
            const simultaneous = [...touchIds.current.values()].some(time=>e.timeStamp-time <= 180);
            touchIds.current.set(e.pointerId,e.timeStamp);
            if (simultaneous && touchIds.current.size === 2 && 'hero' in current.current && current.current.charge === FULL_CHARGE) {
              gesture.current = null;
              directInput('special');
              return;
            }
          }
          const height = hitHeight((e.clientY - rect.top) / rect.height, projection.current ?? undefined);
          const primary = gesture.current === null;
          if (primary) {
            suppressClick.current = false;
            gesture.current = {id:e.pointerId,x:e.clientX,y:e.clientY,at:current.current.now,moved:false,flicked:false};
          }
          updateFight(battle => {
            const next = fightTap(battle,height);
            return primary ? fightHold(next) : next;
          });
          return;
        }
        tap.current = { x:e.clientX, y:e.clientY, high:e.clientY < rect.top + rect.height/2 };
      }} onPointerMove={direct ? steer : undefined} onPointerUp={direct ? e => finishGesture(e) : undefined}
        onPointerCancel={direct ? e => finishGesture(e,true) : undefined}
        onPointerLeave={direct ? e => finishGesture(e,true) : undefined}
        onClickCapture={direct ? e => {
          if (suppressClick.current && (e.target as HTMLElement).closest('.flight-zone')) e.preventDefault();
        } : undefined} onContextMenu={direct ? e => e.preventDefault() : undefined}
        onKeyDown={direct ? e => {
          if (!(e.target as HTMLElement).closest('.flight-zone') || !['Enter',' '].includes(e.key) || e.repeat) return;
          e.preventDefault();
          directInput('mid');
        } : undefined}>
        <Tap className="flight-zone" label={direct ? 'ステージを タップして アタック' : 'いどう ジャンプ アタック'} disabled={done}
          onClick={() => {
            if (direct) return;
            const {x,y,high} = tap.current;
            const target = pick.current?.(x,y);
            input(target === 'attack' ? 'attack' : target === 'jump' || high ? 'jump' : 'dash');
          }}>
          <span aria-hidden="true" />
        </Tap>
        <View fallback={rival ? <Enemy variant={enemy} bossId={rival.id} partBreakBits={bits}/> : undefined}>
          <Pilot3D night={night} onImpact={onImpact} arena={arena} reduced={reduced} pick={legacy ? pick : undefined} projection={direct ? projection : undefined}
            robot={robot} stars={stars} weaponLevel={stats.weaponLv} state={{
              bossId:rival?.id, titan, partBreakBits:bits, weaponClass:weapon.kind, weakAge,
              action, move, combo:s.combo, train:s.train, foe, power:direct && action === 'charge' ? 1 + 4*fightChargePower(direct) : ready || (action === 'beam' && (s.special || weakAge !== undefined)) ? 5 : 1,
              shield:armor ? 3 : titan ? direct?.barriers ?? 0 : 0, epoch:clock.current.last - foe.now * 1000, duration:direct?.hero?.move.duration ?? (direct?.dodgeAt != null ? 360 : durations[action]),
              direct:direct ? {
                superAge, superColor, paused, full, tier:direct.energy.tier, star:direct.energy.star,
                practice, retreatAge, style:direct.style, set:direct.set, shieldRaised:direct.shieldRaised,
                counterForm:options.counterForm, exposed:s.now < direct.exposedUntil, height:direct.hero?.height, finish:direct.hero?.stage === 3, technique:direct.hero?.move,
                kind:direct.hero?.kind, power:direct.hero?.scale, clash:!!direct.clash, dodge:direct.dodgeAt !== null,
                airborne:s.now < direct.airborneUntil, contact:direct.hero?.move.hits[0],
                age:s.now + after - s.acted, hitAge:s.now + after - s.hitAt, stopped:s.now + after < direct.stopUntil,
              } : undefined,
            }}/>
        </View>
        {direct && !done && !cinematic && !direct.hero && (direct.impact === 0 || direct.foe === 'down') &&
          projection.current?.y !== undefined && <i className="pilot-aim-ring" aria-hidden="true"
            style={{left:projection.current.x*100+'%',top:projection.current.y*100+'%'}}/>}
        <div className="pilot-call">
          <div className="enemy-status">
            <small>{titan ? titans[titan].icon : rival ? '⚙️' : cards[enemy][0]} {title}</small>
            {titan && <span className="pilot-plates titan-plates" role="img" aria-label={'バリア あと '+direct?.barriers+'まい'}>
              {plates.map((bit,index)=><i key={bit} data-open={index >= (direct?.barriers ?? 0)}>{index < (direct?.barriers ?? 0) ? '⬢' : '⬡'}</i>)}
            </span>}
            {titan && options.counterForm && <span className="titan-form">⚙ {titans[titan].form}</span>}
            {rival && <span className="pilot-plates" role="img" aria-label={'よろい あと ' + (3 - removed) + 'まい'}>
              {plates.map(bit=><i key={bit} data-plate={bit} data-wear={direct?.plates[bit]} data-open={!!(bits & bit)}>{bits & bit ? '◇' : '◆'}</i>)}
            </span>}
            {!practice && <div className="enemy-bars" role="meter" aria-label="てきの たいりょく" aria-valuemin={0} aria-valuemax={s.max} aria-valuenow={s.hp}>
              <span><em className="enemy-hp-icon" aria-hidden="true">♥</em><i>
                <b style={{ width: (100 * s.hp / s.max) + '%' }} />
                {armor && <em aria-hidden="true" style={{width:(100 * Math.min(ARMORED_HP,s.hp) / s.max) + '%'}} />}
              </i></span>
            </div>}
            {armor && <b aria-hidden="true">🔒</b>}
        {direct && !done && !direct.clash && <div className="pilot-stagger" role="meter" aria-label="よろけ" aria-valuemin={0} aria-valuemax={10} aria-valuenow={direct.stagger}>
          <span aria-hidden="true">💥</span><i><b style={{width:direct.stagger*10+'%'}}/></i>
        </div>}
          </div>
          {direct && s.combo > 1 && direct.hero && <b className="pilot-combo">{s.combo} コンボ</b>}
          {direct ? <strong className="direct-cue">{paused ? '⏸️' : prompted && !cinematic ? '⭐ ほしを タッチ！' : caption(s)}</strong> : warn ? <div role="img" aria-label={caption(s)} className="enemy-alert" data-special={spec.special.label}>◎ {cueIcon}</div>
            : <strong role="img" aria-label={paused?'ちょっと ひとやすみ':caption(s)}>{paused ? '⏸️' : cueIcon}</strong>}
        </div>
        {direct && !done && !practice && <Tap className="pilot-evade pilot-shield" label="シールド" selected={direct.shieldRaised}
          data-warning={direct.foe === 'tele' || undefined} onClick={() => updateFight(fightShield)}>🛡️</Tap>}
        {!done && awakening && <Tap className="gold pinch-awaken" label="カイザーマンに へんしん" onClick={transform}>🌟 へんしん！</Tap>}
        {direct?.clash && <meter className="pilot-clash" aria-label="つばぜりあい" min={0} max={1} value={clash}/>}
        {direct && !done && full && !awakening && <Tap className="pilot-special" data-prompted={prompted} label="ひっさつわざ" onClick={() => directInput('special')}>⭐</Tap>}
        {cinematic && <div className="pilot-super-title" role="status" style={{'--super-color':superColor} as CSSProperties}>
          {awakenedSet(robot)?.move ?? direct?.hero?.move.label ?? specialName(robot)}
        </div>}
        {direct && !reduced && s.now + after - direct.flashAt < 95 && <div className="pilot-flash" aria-hidden="true"/>}
        {!done && (warn || weak || s.phase === 'warning') && (
          <div className="pilot-ring" aria-hidden="true"
            style={{'--remaining':remaining*360 + 'deg'} as CSSProperties}>
            <b>{weak ? ready ? '⭐' : '✨' : warn ? '🛡️' : '！'}</b>
          </div>
        )}
        {!done && challenge && s.impact === 0 && s.cycle === 0 && !direct?.hero && (
          <Tap className="wanted-choose" data-wanted-select="true" onClick={() => {
            tick();
            const prev = current.current;
            if (prev.impact || prev.cycle || doneBattle(prev) || ('hero' in prev && prev.hero) || prev.wanted || clock.current.paused) return;
            // Change the target before the first hit, never reset a running timer.
            const rig = kaijuFor(challenge.card).rig;
            const boss = 'hero' in prev ? startFight(true,prev.notes,stats,patrolSeconds,prev.boost,challenge.id,prev.rideStar,robot.weapon,rig === 'wyvern' || rig === 'cosmic',false,options)
              : startPatrol(true,prev.notes,stats,patrolSeconds,prev.boost,challenge.id,prev.rideStar);
            if (!boss.wanted) return;
            commit(advance(boss, prev.now));
            announceBoss(boss);
          }} label={challenge.name+'に ちょうせん'}>⚙️ ⚡</Tap>
        )}
        {fx ? (
          <div className="wanted-memo" data-weak-caption={fx.kind}>
            ⭐ {fx.kind === 'cannon' && !fx.count ? 'ためて…' : fx.label + '！'}
            {fx.kind === 'drill' && <span aria-hidden="true">{'◆'.repeat(fx.count)}{'◇'.repeat(fx.hits.length-fx.count)}</span>}
          </div>
        ) : s.wanted && !done && s.phase === 'approach' && s.notes.scans > 0 && (
          <div className="wanted-memo" role="img" aria-label={note}>🛡️ → ⭐</div>
        )}
        {s.phase === 'escaped' && (
          <div className="pilot-departure" aria-hidden="true">
            <div><span>🚄</span><i/><b>{s.wanted ? '⚙️' : cards[enemy][0]} 💨</b></div>
            <small>{rival ? title + 'を おいかけた！' : 'ロボは げんき！'}</small>
          </div>
        )}
        {cue === 'purify' && <div className="kaiju-card"><span>{cards[enemy][0]}</span>⭐</div>}
      </div>
      {done && retreatReady ? (
        <div className="wanted-summary" data-awakening={awakening}>
          {awakening && <Tap className="gold giant-awaken" label="カイザーマンに へんしん" onClick={transform}>
            <b>🌟 {lost ? 'カイザーマンで リベンジ！' : 'カイザーマンに へんしん！！'}</b>
            <small>{awakening === 'perfect' ? '✨ パーフェクト かくせい！' : '🌟 ひかりの チケットで へんしん！'}</small>
          </Tap>}
          {!lost && <div role="status"><b>{s.phase === 'won' ? '🏆 やったね！' : s.wanted ? 'つぎは ここから！' : 'おつかれさま！'}</b>
            {s.wanted && <small aria-label={note}>{direct ? note : '🛡️ → ⭐'}</small>}
            {rival && s.phase === 'escaped' && <small><VitalHeartsV93 hp={s.hp} max={s.max}/></small>}
            {automatic && !awakening && <small aria-hidden="true">🎁</small>}
          </div>}
          {lost && !tickets && direct?.major && <small className="retreat-charge">🎫 あと {giantTicketState(save).remaining}もん</small>}
          {lost && onStrengthen && <Tap className="blue strengthen" onClick={onStrengthen}>🔧 つよくなろう</Tap>}
          {lost && !awakening && onRetry && <Tap className="blue" onClick={onRetry}>🔁 もういちど</Tap>}
          {(!lost || !onStrengthen) && <Tap className="gold" data-v90-exit="true" onClick={leave} label={learningReward?'ごほうびへ':'もどる'}>{awakening ? learningReward ? '🎁 つぎへ' : '↩️ つぎへ' : automatic?'🎁 ➜':'↩️'}</Tap>}
        </div>
      ) : !direct && (
        <div className="pilot-pad" data-warn={warn || undefined}>
          <Tap data-action-v9="attack" label="アタック" className="red" disabled={weak || (guided && warn)} onClick={() => input('attack')}>
            <span>⚔️</span>
          </Tap>
          <div className={'defend' + (warn ? ' pulse' : '')}>
            <Tap data-action-v9="guard" label="まもる" className="blue" disabled={weak} onClick={() => input('guard')}>
              <span>🛡️</span>
            </Tap>
          </div>
          <Tap data-action-v9="ram" label={s.train?'ロボ':'トレイン'} className="purple" disabled={weak || (guided && warn)}
            onClick={() => input(s.train ? 'unfold' : 'ram')}>
            <span>{s.train ? '🦾' : '🚄'}</span>
          </Tap>
          <Tap data-action-v9={weak ? 'weak' : 'beam'} label={weak?'じゃくてん':full?'フルビーム':'ビーム'} className={'gold' + (ready || (!warn && !weak && full) ? ' charged' : '')}
            disabled={weak ? !ready : guided && warn} onClick={() => input(weak ? 'weak' : 'beam')}>
            <span>{weak ? '⭐' : '🌈'}</span>
          </Tap>
        </div>
      )}
    </section>
  );
}
