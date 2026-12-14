import type { Move } from '../anim/moves';
import { attacks, ground, kaijuFor, type Attack } from './kaiju';

export type Outcome = 'block' | 'dodge' | 'push';
type Defence = { guard: boolean; airborne: boolean };
export function resolve(d: Defence, kind: Attack | 'special', late = 0): Outcome {
  if (d.guard && late <= 0.8 + 1e-9) return 'block';
  return d.airborne && late <= 0 && (kind === 'special' || ground(kind)) ? 'dodge' : 'push';
}
export const warningTime = (card: number, misses: number) => (misses >= 2 ? 3 : kaijuFor(card).special.charge);
export const flightTime = (card: number) => (card === 13 || kaijuFor(card).special.form === 'orb' ? 0.85 : 0.22);
export const stunDuration = 3.0;
// One battle is one kaiju: 30 s (35 s for a boss), ending with the finishing beam.
export const isBossCard = (card: number) => !!kaijuFor(card).form;
export const battleLength = (boss: boolean) => (boss ? 35 : 30);
export const tempo = (boss: boolean) => ({
  hp: boss ? 52 : 40,
  spawn: 0.4,
  roar: boss ? 1.4 : 1.0,
  firstNormal: 3,
  normalEvery: boss ? 4 : 4.5,
  firstSpecial: boss ? 6.5 : 7,
  specialEvery: boss ? 10 : 11,
  specials: boss ? 3 : 2,
  reflect: boss ? 0.25 : 0.3,
  unlock: boss ? 24 : 20,
  lastChance: boss ? 32 : 27,
  exit: boss ? 4.8 : 4.2,
});
type Act =
  | 'spawn'
  | 'roar'
  | 'idle'
  | 'attack'
  | 'practice'
  | 'charge'
  | 'fire'
  | 'block'
  | 'dodge'
  | 'push'
  | 'knock'
  | 'stun'
  | 'getup'
  | 'down'
  | 'victory';
export type Hit = Move | 'ram' | 'reflect' | 'counter' | 'beam';
export type Enemy = {
  awakened?: boolean;
  card: number;
  hp: number;
  max: number;
  act: Act;
  start: number;
  now: number;
  nextNormal: number;
  normalCount: number;
  attack: Attack;
  nextSpecial: number;
  specials: number;
  misses: number;
  guard: boolean;
  airborne: boolean;
  hit: Hit;
  hitAt: number;
  index: number;
  impact: number;
  special: boolean;
  prone: boolean;
  boss: boolean;
  /** Battle clock (seconds) at which the battle ends with an automatic finisher. */
  limit: number;
  /** Battle clock at which the finishing beam unlocks regardless of HP. */
  unlockAt: number;
};
export function spawn(card: number, now = 0, previous?: Enemy): Enemy {
  const boss = isBossCard(card);
  const t = tempo(boss);
  const max = t.hp;
  return {
    card,
    hp: max,
    max,
    act: 'spawn',
    start: now,
    now,
    nextNormal: now + t.firstNormal,
    normalCount: 0,
    attack: kaijuFor(card).attacks[0],
    nextSpecial: previous?.nextSpecial ?? now + t.firstSpecial,
    specials: previous?.specials ?? 0,
    misses: previous?.misses ?? 0,
    guard: false,
    airborne: false,
    hit: 'high',
    hitAt: -10,
    index: 0,
    impact: previous?.impact ?? 0,
    special: false,
    prone: false,
    boss,
    limit: previous?.limit ?? now + battleLength(boss),
    unlockAt: previous?.unlockAt ?? now + t.unlock,
  };
}
export const age = (e: Enemy) => e.now - e.start;
export const awake = (e: Enemy) => !!kaijuFor(e.card).form && (!!e.awakened || e.hp <= e.max / 2);
export const warning = (e: Enemy) =>
  e.special && (e.act === 'charge' || e.act === 'fire' || (e.act === 'push' && age(e) <= 0.8));
export const gauge = (e: Enemy) => {
  const t = tempo(e.boss);
  return warning(e) ? 1 : e.specials >= t.specials ? 0
    : Math.min(1, Math.max(0, 1 - (e.nextSpecial - e.now) / (e.specials ? t.specialEvery : t.firstSpecial)));
};
/** The rainbow beam can finish the kaiju: HP at 25% or less, or late in the battle. */
export const beamReady = (e: Enemy) => e.hp <= e.max * 0.25 || e.now >= e.unlockAt;
export const lastChance = (e: Enemy) => e.now >= e.limit - (battleLength(e.boss) - tempo(e.boss).lastChance);
/** Seconds of the knockout scene before the battle concludes (bosses linger a little). */
export const exitTime = (e: Enemy) => tempo(e.boss).exit;
export const downTime = (e: Enemy, reduced: boolean) => {
  const t = age(e);
  if (e.prone) return 1.4 + t;
  if (reduced) return t;
  // Hit stop and a slow start, catching up before the knees buckle.
  return t < 0.12 ? 0 : t < 0.72 ? (t - 0.12) * 0.32 : t < 1.3 ? 0.192 + ((t - 0.72) * 1.108) / 0.58 : t;
};
// The 3D knockout choreography was authored on the original 6.6 s timeline
// (thud 1.9, sparks 2.2, explode 3.5, purify 4.15). Map the short scene onto it.
const knots: [number, number][] = [[0, 0], [1.0, 1.3], [1.4, 1.9], [1.6, 2.2], [2.5, 3.5], [3.0, 4.15], [4.2, 6.6]];
export const sceneTime = (e: Enemy, reduced: boolean) => {
  const t = downTime(e, reduced);
  for (let i = 1; i < knots.length; i++) {
    const [x0, y0] = knots[i - 1], [x1, y1] = knots[i];
    if (t <= x1) return y0 + ((t - x0) * (y1 - y0)) / (x1 - x0);
  }
  return 6.6 + (t - 4.2);
};
export const sceneCue = (e: Enemy, reduced: boolean) => {
  if (e.act !== 'down') return e.act;
  const t = downTime(e, reduced);
  return t >= 3.0 ? 'purify' : t >= 2.5 ? 'explode' : t >= 1.6 ? 'sparks' : t >= 1.4 ? 'thud' : 'down';
};
function enter(e: Enemy, act: Act): Enemy {
  return { ...e, act, start: e.now };
}
export function strike(e: Enemy, hit: Hit, index = 0, power = 1): Enemy {
  if (e.act === 'victory' || e.act === 'down') return e;
  const prone = e.act === 'stun' || (e.act === 'knock' && age(e) > 0.6);
  // Finishing lock: melee, train and counters stop at 1 HP. Only the rainbow beam
  // (once ready) or a reflected special may land the final blow.
  const finisher = (hit === 'beam' && beamReady(e)) || hit === 'reflect';
  const damage = hit === 'beam' ? (finisher ? e.hp : Math.round(e.max * 0.15))
    : hit === 'reflect' ? Math.round(e.max * tempo(e.boss).reflect)
    : power * (e.act === 'stun' ? 2 : 1);
  const hp = Math.max(finisher ? 0 : Math.min(1, e.hp), e.hp - damage);
  const next = { ...e, hit, hitAt: e.now, index, impact: e.impact + 1, hp };
  if (!next.hp) return enter({ ...next, prone }, 'down');
  if (hit === 'ram' || hit === 'reflect') return enter(next, 'knock');
  return next;
}
export function interrupt(e: Enemy) {
  // Super armour: a special that has started always plays out so the guard can reflect it.
  if (e.special && (e.act === 'charge' || e.act === 'fire')) return e;
  if (['attack', 'practice', 'charge', 'fire', 'push', 'dodge'].includes(e.act))
    return enter({ ...e, special: false, guard: false, airborne: false }, 'idle');
  return e;
}
function outcome(e: Enemy, at: number): Enemy {
  const result = resolve(e, e.special ? 'special' : e.attack);
  return { ...enter(e, result), start: at, misses: e.special && result !== 'push' ? 0 : e.misses };
}
/** Time is up (or the player asked): Kaiser's automatic rainbow beam always wins. */
export function autoFinish(e: Enemy): Enemy {
  if (e.act === 'down' || e.act === 'victory') return e;
  return strike({ ...e, special: false, guard: false, airborne: false, unlockAt: Math.min(e.unlockAt, e.now) }, 'beam');
}
export const conclude = (e: Enemy): Enemy => (e.act === 'victory' ? e : enter({ ...e, special: false }, 'victory'));
// All times in seconds since entering Pilot.
export function advance(prev: Enemy, now: number, d: Defence, busy = false, practice = false): Enemy {
  const e = { ...prev, now };
  // Defeat stops the battle clock: the knockout scene never races the time limit.
  if (now >= e.limit && e.act !== 'down' && e.act !== 'victory') return autoFinish(e);
  const t = age(e);
  const idle = () => enter({ ...e, special: false, guard: false, airborne: false }, 'idle');
  if (e.act === 'push' && e.special && resolve(d, 'special', t) === 'block')
    return enter({ ...e, guard: true, misses: 0 }, 'block');
  if (['charge', 'fire', 'attack', 'practice'].includes(e.act)) {
    const late = e.act === 'fire' ? t - flightTime(e.card) : 0;
    e.guard ||= d.guard && late <= 0.8 + 1e-9;
    e.airborne ||= d.airborne && late <= 0;
  }
  switch (e.act) {
    case 'charge':
      return t >= warningTime(e.card, e.misses) ? enter(e, 'fire') : e;
    case 'fire': {
      const flight = flightTime(e.card);
      return t >= flight ? outcome(e, e.start + flight) : e;
    }
    case 'practice':
      return t >= 0.85 ? outcome(e, e.start + 0.85) : e;
    case 'attack': {
      const first = attacks[e.attack].impacts[0];
      if (t >= first && (e.guard || (ground(e.attack) && e.airborne))) return outcome(e, now);
      return t >= attacks[e.attack].impacts.at(-1)! ? outcome(e, now) : e;
    }
    case 'push':
      return t >= (e.special ? 1.55 : 0.48) ? { ...idle(), misses: e.misses + Number(e.special) } : e;
    case 'dodge':
      return t >= 1.25 ? idle() : e;
    case 'block':
      return t >= (e.special ? 0.72 : 0.48) ? strike(idle(), e.special ? 'reflect' : 'counter') : e;
    case 'knock':
      return t >= 0.72 ? enter(e, 'stun') : e;
    case 'stun':
      return t >= stunDuration ? enter(e, 'getup') : e;
    case 'getup':
      return t >= 0.9 ? enter(e, 'roar') : e;
    case 'down':
    case 'victory':
      return e;
  }
  if (practice) return enter({ ...e, guard: true, attack: 'fire', special: false }, 'practice');
  const pace = tempo(e.boss);
  if (e.act === 'spawn') return t >= pace.spawn ? enter(e, 'roar') : e;
  if (e.act === 'roar') return t >= pace.roar ? idle() : e;
  // Super armour: the special starts even while the player is mid-combo.
  if (now >= e.nextSpecial && e.specials < pace.specials)
    return enter(
      {
        ...e,
        ...d,
        special: true,
        specials: e.specials + 1,
        nextSpecial: now + pace.specialEvery,
        nextNormal: Math.max(e.nextNormal, now + pace.normalEvery * 0.8),
      },
      'charge',
    );
  if (busy) return e;
  if (now >= e.nextNormal && (e.specials >= pace.specials || e.nextSpecial - now > 2.25))
    return enter(
      {
        ...e,
        ...d,
        special: false,
        attack: kaijuFor(e.card).attacks[e.normalCount % 2],
        normalCount: e.normalCount + 1,
        nextNormal: now + pace.normalEvery,
      },
      'attack',
    );
  return e;
}
