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
export const stunDuration = 3.8;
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
};
export function spawn(card: number, now = 0, previous?: Enemy): Enemy {
  const max = kaijuFor(card).form ? 16 : 12;
  return {
    card,
    hp: max,
    max,
    act: 'spawn',
    start: now,
    now,
    nextNormal: now + 4,
    normalCount: 0,
    attack: kaijuFor(card).attacks[0],
    nextSpecial: previous?.nextSpecial ?? 12,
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
  };
}
export const age = (e: Enemy) => e.now - e.start;
export const awake = (e: Enemy) => !!kaijuFor(e.card).form && (!!e.awakened || e.hp <= e.max / 2);
export const warning = (e: Enemy) =>
  e.special && (e.act === 'charge' || e.act === 'fire' || (e.act === 'push' && age(e) <= 0.8));
export const gauge = (e: Enemy) =>
  warning(e) ? 1 : e.specials >= 3 ? 0 : Math.min(1, Math.max(0, 1 - (e.nextSpecial - e.now) / (e.specials ? 15 : 12)));
export const downTime = (e: Enemy, reduced: boolean) => {
  const t = age(e);
  if (e.prone) return 1.9 + t;
  if (reduced) return t;
  // Hit stop and a slow start, catching up before the knees buckle.
  return t < 0.12 ? 0 : t < 0.72 ? (t - 0.12) * 0.32 : t < 1.3 ? 0.192 + ((t - 0.72) * 1.108) / 0.58 : t;
};
export const sceneCue = (e: Enemy, reduced: boolean) => {
  if (e.act !== 'down') return e.act;
  const t = downTime(e, reduced);
  return t >= 4.15 ? 'purify' : t >= 3.5 ? 'explode' : t >= 2.2 ? 'sparks' : t >= 1.9 ? 'thud' : 'down';
};
function enter(e: Enemy, act: Act): Enemy {
  return { ...e, act, start: e.now };
}
export function strike(e: Enemy, hit: Hit, index = 0, power = 1): Enemy {
  if (e.act === 'victory' || e.act === 'down') return e;
  const prone = e.act === 'stun' || (e.act === 'knock' && age(e) > 0.6);
  // A full-health enemy survives a reflection with 7 HP: two doubled
  // kick moves (three contacts) still leave a finishing hit to land.
  const damage = hit === 'beam' ? e.max : hit === 'reflect' ? e.max - 7 : power * (e.act === 'stun' ? 2 : 1);
  const next = { ...e, hit, hitAt: e.now, index, impact: e.impact + 1, hp: Math.max(0, e.hp - damage) };
  if (!next.hp) return enter({ ...next, prone }, 'down');
  if (hit === 'ram' || hit === 'reflect') return enter(next, 'knock');
  return next;
}
export function interrupt(e: Enemy) {
  if (['attack', 'practice', 'charge', 'fire', 'push', 'dodge'].includes(e.act))
    return enter({ ...e, special: false, guard: false, airborne: false }, 'idle');
  return e;
}
function outcome(e: Enemy, at: number): Enemy {
  const result = resolve(e, e.special ? 'special' : e.attack);
  return { ...enter(e, result), start: at, misses: e.special && result !== 'push' ? 0 : e.misses };
}
// All times in seconds since entering Pilot. The stage clock survives enemy changes.
export function advance(prev: Enemy, now: number, d: Defence, busy = false, practice = false): Enemy {
  const e = { ...prev, now };
  if (now >= 60) return e.act === 'victory' ? e : enter({ ...e, special: false }, 'victory');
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
  if (e.act === 'spawn') return t >= 0.6 ? enter(e, 'roar') : e;
  if (e.act === 'roar') return t >= 1.6 ? idle() : e;
  if (busy) return e;
  if (now >= e.nextSpecial && e.specials < 3)
    return enter(
      { ...e, ...d, special: true, specials: e.specials + 1, nextSpecial: now + 15, nextNormal: now + 5.5 },
      'charge',
    );
  if (now >= e.nextNormal && (e.specials === 3 || e.nextSpecial - now > 2.25))
    return enter(
      {
        ...e,
        ...d,
        special: false,
        attack: kaijuFor(e.card).attacks[e.normalCount % 2],
        normalCount: e.normalCount + 1,
        nextNormal: now + 5.5,
      },
      'attack',
    );
  return e;
}
