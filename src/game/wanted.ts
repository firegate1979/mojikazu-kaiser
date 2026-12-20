/**
 * Pilot v9. One active-time state machine owns the HUD, input, and scene.
 * Only WantedProgress carries fighting experience across patrols. Discovery flags are
 * notes for the child, never permission to hit a weak point in a new fight.
 */
import { attackDuration, beamDuration, combos } from '../anim/moves';
import { battleLength, exitTime, spawn, ORDINARY_HP, WANTED_HP, type Enemy, type Hit } from './enemyAI';

import {
  launchWanted, nextPlate, observe, readWanted, wantedBosses,
  type Assist, type BossId, type WantedProgress,
} from './wantedCampaignV92';
export {
  readWanted, wantedBoss, wantedBosses, wantedEntries, wantedMedals, wantedObservations, wantedTarget,
  WANTED_CARD, type Assist, type BossId, type WantedProgress,
} from './wantedCampaignV92';

export const ARMORED_HP = 12;
export { ORDINARY_HP, WANTED_HP };
export const reflectDamage = (ap:number) => ap;
export const weakDamage = (ap:number,bonus=false) => ap + 8 + Number(bonus);

export type PilotInput = 'attack' | 'guard' | 'weak' | 'beam' | 'ram' | 'unfold' | 'dash' | 'jump';
export const durations = {
  idle: 0, charge: 650, attack: attackDuration, guard: 900, beam: beamDuration,
  ram: 950, unfold: 700, dash: 480, jump: 850, victory: 900,
};
export type PilotAction = keyof typeof durations;
export type Phase = 'approach' | 'warning' | 'reflect' | 'weak' | 'escaped' | 'won';
/** v9.1. 'charge' on the loadout is the gain for a successful reflection;
 * on a reward it is a one-time head start. Neither replaces a guard or a star. */
export type BattleLoadout = { ap:number; shield:number; charge:number };
export type PatrolBoost = { charge:0|1|2; weakBonus:boolean };
export const FULL_CHARGE = 5;
export type Patrol = {
  wanted: boolean;
  notes: WantedProgress;
  observedMode: Assist; // strongest support used since this warning began
  now: number;      // milliseconds of *active* play, not a Date or wall-clock deadline
  limit: number;
  phase: Phase;
  since: number;
  cycle: number;
  hp: number;
  max: number;
  power: number; // actual AP, snapshotted when the child launches
  shieldMs: number;
  chargeStep: number;
  charge: number;
  boost: PatrolBoost;
  rideStar?: true;
  special: boolean;
  bonusHit: boolean;
  armor: boolean; // timing gate per sortie, independent of persistent plate visuals
  breakBit: 0|1|2|4;
  breakAt: number; // active ms, not persisted
  combo: number;
  reflections: number;
  action: PilotAction;
  acted: number;
  nextHit: number;
  train: boolean;
  impact: number;
  hit: Hit;
  hitAt: number;
};

function bounded(n:number, min:number, max:number) {
  return Number.isFinite(n) ? Math.max(min,Math.min(max,Math.floor(n))) : min;
}

export function startPatrol(wanted: boolean, progress: unknown, stats: BattleLoadout | number = 4,
  seconds?: number, reward?: PatrolBoost, requested?: BossId, rideStar=false): Patrol {
  const gear = typeof stats === 'number' ? {ap:stats, shield:2400, charge:1} : stats;
  const boost:PatrolBoost = {
    charge: reward?.charge === 1 || reward?.charge === 2 ? reward.charge : 0,
    // The starting charge may already have been spent before a page reload.
    weakBonus: reward?.weakBonus === true,
  };
  const saved = readWanted(progress);
  const target = wanted ? launchWanted(saved,requested) : null;
  const notes = target ?? saved;
  wanted = !!target;
  return {
    wanted, notes, observedMode:notes.mode, now: 0, limit: (seconds ?? battleLength(wanted)) * 1000,
    phase: 'approach', since: 0, cycle: 0, armor: wanted, breakBit:0, breakAt:-10000,
    hp: wanted ? notes.hp : ORDINARY_HP, max: wanted ? wantedBosses[(notes.bossId ?? 1)-1].hp : ORDINARY_HP,
    power: bounded(gear.ap,4,11), shieldMs: bounded(gear.shield,2400,3000),
    // A ticket may carry one extra unspent lamp, independent of quality.
    chargeStep: bounded(gear.charge,1,4), charge:boost.charge + Number(!!reward && rideStar),
    ...(reward && rideStar ? {rideStar:true} : {}), boost, special:false, bonusHit:false,
    combo: 0, reflections: 0, action: 'idle', acted: -1000, nextHit: 0, train: false,
    impact: 0, hit: 'high', hitAt: -10000,
  };
}

export function windowMs(s: Patrol): number {
  const slow = s.notes.mode !== 'normal';
  switch (s.phase) {
    case 'approach': return s.cycle === 0 ? 1200 : 3600;
    case 'warning': return slow ? 1300 : 800;
    case 'reflect': return s.shieldMs * (slow ? 2 : 1);
    case 'weak': return slow ? 6000 : 3200;
    default: return Infinity;
  }
}

export function stopped(s: Patrol) { return s.phase === 'won' || s.phase === 'escaped'; }
export function assist(s: Patrol, mode: Assist): Patrol {
  if (stopped(s) || mode === s.notes.mode) return s;
  // Grant the remaining fraction of the new window. Mode toggles cannot
  // repeatedly reset it, or reduce a valid window to zero.
  const support = {normal:0, slow:1, together:2};
  const observedMode = s.phase==='approach' || support[mode]>support[s.observedMode] ? mode : s.observedMode;
  const next = { ...s, observedMode, notes: { ...s.notes, mode } };
  return { ...next, since: s.now - (s.now - s.since) * windowMs(next) / windowMs(s) };
}

function enter(s: Patrol, phase: Phase): Patrol {
  const cycle = s.cycle + Number(phase === 'approach');
  const notes = phase === 'reflect' && s.wanted && s.notes.scans < 99
    ? { ...s.notes, scans: s.notes.scans + 1 } : s.notes;
  const observedMode = phase==='approach' || phase==='warning' ? notes.mode : s.observedMode;
  return { ...s, phase, since: s.now, cycle, notes, observedMode,
    ...(s.rideStar && (phase==='escaped' || phase==='won') ? {rideStar:undefined} : {}) };
}
function animate(s: Patrol, delta: number): Patrol {
  const now = s.now + delta;
  const action = now - s.acted >= durations[s.action] ? 'idle' as const : s.action;
  return { ...s, now, action };
}

export function stepPatrol(current: Patrol, elapsedMs: number): Patrol {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0 || stopped(current)) return current;
  let s = current;
  let left = elapsedMs;
  // Use the same transitions after a dropped frame as after many small frames.
  while (left > 0) {
    const age = s.now - s.since;
    const budget = s.limit - s.now;
    const waiting = s.notes.mode === 'together' && (s.phase === 'reflect' || s.phase === 'weak');
    // In guided play leave time to see the 3D reflection, then hold both
    // clocks. No shield, attack, victory or new reward is generated for them.
    const hold = s.phase === 'weak' ? 800 : 420;
    const span = waiting ? Math.max(0, Math.min(hold - age, budget - 1)) : windowMs(s) - age;
    const delta = Math.min(left, budget, Math.max(0, span));
    if (waiting && delta === 0) break;
    s = animate(s, delta);
    left -= delta;
    if (delta >= budget) return enter({ ...s, action:'idle', train:false }, 'escaped');
    if (waiting || delta < span) break;
    s = enter(s, s.phase === 'approach' ? 'warning' : s.phase === 'warning' ? 'reflect' : 'approach');
  }
  return s;
}

function impact(s: Patrol, kind: Hit, damage: number): Patrol {
  // A rematch at HP 1..11 must neither heal to 12 nor be won by mashing.
  const floor = s.armor ? Math.min(ARMORED_HP, s.hp) : 0;
  const hp = Math.max(floor, s.hp - damage);
  const notes = s.wanted && hp !== s.hp ? { ...s.notes, hp, defeated: hp === 0 } : s.notes;
  const next = { ...s, notes, hit: kind, hp, hitAt: s.now, impact: s.impact + 1 };
  return hp === 0 ? enter({ ...next, train:false }, 'won') : next;
}

// Resolve the blue flash first. Two fingers pressing at the same instant
// are not the requested sequence. A last-moment guided reflect stays playable.
export const starReady = (s: Patrol) => s.phase === 'weak' &&
  (s.now - s.hitAt >= 300 || (s.notes.mode === 'together' && s.limit - s.now <= 1));

export function pilotTap(s: Patrol, input: PilotInput): Patrol {
  if (stopped(s)) return s;
  if (input === 'guard') {
    if (s.phase === 'weak') return s;
    const guarding: Patrol = { ...s, action:'guard', acted:s.now, train:false };
    // Never latch an early shield press across a warning. One reflection
    // consumes the current ring; only the separate star can pierce armor.
    if (s.phase !== 'reflect') return guarding;
    const notes = observe(s.notes,s.wanted,s.observedMode,'reflect');
    return impact(enter({
      ...guarding, notes, reflections:s.reflections + 1, charge:Math.min(FULL_CHARGE,s.charge+s.chargeStep),
      special:false, bonusHit:false,
    }, 'weak'), 'reflect', reflectDamage(s.power));
  }
  if (input === 'weak') {
    if (!starReady(s)) return s;
    const breakBit = s.wanted ? nextPlate(s.notes) : 0;
    const notes = observe(s.notes,s.wanted,s.observedMode,'weak',breakBit);
    // The independent star tap is the only way to spend the extra point.
    // At AP7 a clean reflect + weak pair deals 7 + 15; the 4th pair closes HP74.
    const bonusHit = s.boost.weakBonus;
    return impact(enter({
      ...s, notes, breakBit, breakAt:breakBit ? s.now : s.breakAt, armor:false, action:'beam', acted:s.now, train:false, nextHit:s.now + beamDuration,
      boost:bonusHit ? { ...s.boost, weakBonus:false } : s.boost, bonusHit, special:false,
    }, 'approach'), 'beam', weakDamage(s.power,bonusHit));
  }
  // Guided pauses are not opportunities for unlimited attacks.
  if (s.phase === 'weak' || (s.notes.mode === 'together' && s.phase === 'reflect')) return s;
  if (input === 'unfold' || input === 'jump' || input === 'dash') {
    return { ...s, action:input, acted:s.now, train:false };
  }
  if (s.now < s.nextHit) return s;
  const action = input === 'attack' && s.train ? 'ram' : input;
  const combo = s.combo + Number(action === 'attack');
  const kind = action === 'attack' ? combos[(combo - 1) % combos.length] : action;
  // A regular beam is always available. A full five lights turns the *next*
  // beam press into the special. No ticking, autoplay, or stacking on reload.
  const special = action === 'beam' && s.charge === FULL_CHARGE;
  const charge = special ? 0 : Math.min(FULL_CHARGE,s.charge + Number(action !== 'beam'));
  const next = { ...s, combo, action, acted:s.now, train:action === 'ram', nextHit:s.now + durations[action],
    charge, special, ...(special && s.rideStar ? {rideStar:undefined} : {}),
    bonusHit:false, boost:special && s.boost.charge ? { ...s.boost, charge:0 as const } : s.boost };
  return impact(next, kind, special ? s.power * 2 : s.power - (action === 'attack' ? 2 : 1));
}

/** Rendering adapter only. Do not use the older AI's damage or clock for Pilot. */
export function patrolEnemy(s: Patrol, card: number, afterWin = 0): Enemy {
  const base = spawn(card);
  const age = s.now - s.since;
  let act: Enemy['act'] = 'idle';
  let start = s.since;
  let now = s.now;
  switch (s.phase) {
    case 'approach':
      if (!s.cycle) {
        act = age < 400 ? 'spawn' : 'roar';
        start = age < 400 ? 0 : 400;
      } else if (age < 720 && s.hit === 'beam' && s.hitAt === s.since) {
        act = 'knock';
      } else if (age >= 900 && age < 3000) {
        act = 'attack'; start += 900;
      }
      break;
    case 'warning': act = 'charge'; break;
    case 'reflect':
      act = 'fire';
      break;
    case 'weak':
      act = age < 720 ? 'block' : 'stun';
      if (act === 'stun') start += 720;
      break;
    case 'won':
      act = afterWin < exitTime({ ...base, boss:s.wanted }) * 1000 ? 'down' : 'victory';
      now += afterWin;
      break;
  }
  return {
    ...base, act, now:now/1000, start:start/1000, limit:s.limit/1000, hp:s.hp, max:s.max, boss:s.wanted,
    special:act === 'charge' || act === 'fire' || act === 'block', guard:act === 'block',
    hit:s.hit, hitAt:s.hitAt/1000, impact:s.impact, specials:s.cycle,
  };
}
