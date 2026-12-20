import type { Move } from '../anim/moves';
import { exitTime, spawn, type Enemy } from './enemyAI';
import { FULL_CHARGE, startPatrol, type BattleLoadout, type Patrol, type PatrolBoost } from './wanted';
import { nextPlate, observe, type Assist, type BossId } from './wantedCampaignV92';

export const FIGHT_SECONDS = 45;
export const BUFFER_MS = 350;
export type Height = 'high' | 'mid' | 'low';
export type Bands = { top: number; bottom: number; x: number };
export const DEFAULT_BANDS: Bands = { top: .29, bottom: .71, x: .5 };

export function heightBands(neck: number, knee: number, x: number): Bands {
  if (![neck, knee, x].every(Number.isFinite)) return DEFAULT_BANDS;
  const span = Math.min(1, Math.max(.34, knee - neck));
  const top = Math.min(1 - span, Math.max(0, (neck + knee - span) / 2));
  return { top, bottom: top + span, x };
}

export function hitHeight(y: number, bands = DEFAULT_BANDS): Height {
  return y < bands.top ? 'high' : y > bands.bottom ? 'low' : 'mid';
}

const chain = [
  { duration: 260, hit: 125, cancel: 185, weight: .45, move: 'weapon' },
  { duration: 330, hit: 205, cancel: 270, weight: .45, move: 'high' },
  { duration: 390, hit: 280, cancel: 345, weight: .6, move: 'spin' },
  { duration: 560, hit: 455, cancel: 520, weight: .5, move: 'weapon' },
] as const;
const special = { duration: 980, hit: 420, cancel: 980, weight: 2.8, move: 'weapon' } as const;
type Technique = { duration: number; hit: number; cancel: number; weight: number; move: Move };
type Strike = { height: Height; stage: number; move: Technique; start: number; landed: boolean };
type Plate = 1 | 2 | 4;
type Foe = 'idle' | 'tele' | 'strike' | 'down' | 'getup';

export type Fight = Omit<Patrol, 'phase'|'armor'|'nextHit'|'observedMode'> & {
  phase: 'fight' | 'won' | 'escaped';
  foe: Foe;
  foeAt: number;
  foeNext: number;
  hero: Strike | null;
  buffer: { height: Height; expires: number } | null;
  follow: Height | null;
  plates: Record<Plate, number>;
  exactHp: number;
  stopUntil: number;
  flashAt: number;
  guardAt: number;
};

export function startFight(wanted: boolean, progress: unknown, stats?: BattleLoadout | number,
  seconds = FIGHT_SECONDS, reward?: PatrolBoost, requested?: BossId, rideStar = false): Fight {
  const { armor, nextHit, observedMode, ...base } = startPatrol(wanted, progress, stats, seconds, reward, requested, rideStar);
  return {
    ...base, phase: 'fight', foe: 'idle', foeAt: 0, foeNext: 4500, hero: null,
    buffer: null, follow: null, plates: { 1:0, 2:0, 4:0 }, exactHp: base.hp,
    stopUntil: 0, flashAt: -Infinity, guardAt: -Infinity,
  };
}

function begin(s: Fight, height: Height, automatic = false): Fight {
  const stage = s.combo % chain.length;
  const base = chain[stage];
  const move = height === 'mid' ? base : {
    ...base, move: height === 'high' ? 'dive' as const : 'spin' as const,
    weight: base.weight * (height === 'high' ? 1.1 : 1.05),
  };
  return {
    ...s, action:'attack', acted:s.now, combo:s.combo + 1, special:false, bonusHit:false,
    hero:{ height, stage, move, start:s.now, landed:false },
    follow: automatic || s.notes.mode === 'normal' ? null : height,
  };
}

export function fightTap(s: Fight, input: Height | 'special'): Fight {
  if (s.phase !== 'fight') return s;
  if (input === 'special') {
    if (s.charge < FULL_CHARGE) return s;
    const pending = s.hero && !s.hero.landed ? land(s) : s;
    if (pending.phase !== 'fight') return pending;
    return {
      ...pending, action:'beam', acted:s.now, special:true, bonusHit:false, charge:0,
      hero:{ height:'mid', stage:3, move:special, start:s.now, landed:false }, follow:null, buffer:null,
      rideStar:undefined, boost:{ ...s.boost, charge:0 },
    };
  }
  if (!s.hero) return begin(s, input);
  if (s.now >= s.hero.start + s.hero.move.cancel) return begin({ ...s, buffer:null }, input);
  return { ...s, buffer:{ height:input, expires:s.now + BUFFER_MS } };
}

export function fightAssist(s: Fight, mode: Assist): Fight {
  return s.phase !== 'fight' || mode === s.notes.mode ? s : { ...s, notes:{ ...s.notes, mode } };
}

function land(s: Fight): Fight {
  const hero = s.hero!;
  const { height, stage, move } = hero;
  const bits = s.notes.partBreakBits ?? 0;
  // Finishers wear the rear plate first, then help with the other plates.
  // Repeated attacks at any height eventually reach every plate.
  const preferred = height === 'high' ? 2 : height === 'low' ? 4 : 1;
  const target = (stage === 3 && !(bits & 4) ? 4 : !(bits & preferred) ? preferred : nextPlate(s.notes)) as Plate | 0;
  const plate = s.wanted ? target : 0;
  const plates = plate ? { ...s.plates, [plate]:s.plates[plate] + (s.special ? 4 : stage === 3 ? 2 : 1) } : s.plates;
  const broke = plate && plates[plate] >= 4 ? plate : 0;
  const bonusHit = !!broke && s.boost.weakBonus;
  let notes = broke ? observe(s.notes, true, s.notes.mode, 'weak', broke) : s.notes;
  const damage = s.special ? move.weight * s.power :
    move.weight * (s.power - 1) * (plate ? .8 : s.wanted ? 1.25 : 1);
  const exactHp = Math.max(0, s.exactHp - damage - Number(bonusHit));
  const hp = Math.ceil(exactHp);
  if (s.wanted && hp !== notes.hp) notes = { ...notes, hp, defeated:hp === 0 };
  const phase = hp ? 'fight' : 'won';
  const knocks = !!broke || stage === 3;
  const foe = knocks ? 'down' : s.foe;
  return {
    ...s, notes, hp, exactHp, phase, since:hp ? s.since : s.now, hero:{ ...hero, landed:true },
    buffer:hp ? s.buffer : null, follow:hp ? s.follow : null, plates, bonusHit,
    charge:s.special ? 0 : Math.min(FULL_CHARGE, s.charge + (broke ? s.chargeStep : 1)),
    rideStar:hp ? s.rideStar : undefined,
    boost:bonusHit ? { ...s.boost, weakBonus:false } : s.boost,
    breakBit:broke || s.breakBit, breakAt:broke ? s.now : s.breakAt,
    foe, foeAt:knocks ? s.now : s.foeAt,
    // When a telegraph is interrupted, schedule a fresh attack instead of firing from down.
    foeNext:knocks && s.foe === 'tele' ? s.now + 5400 : s.foeNext,
    impact:s.impact+1, hit:s.special ? 'beam' : move.move, hitAt:s.now,
    stopUntil:Math.max(s.stopUntil, s.now + (broke || s.special ? 110 : stage === 3 ? 80 : 30)),
    flashAt:(broke || s.special || !hp) && s.now - s.flashAt >= 500 ? s.now : s.flashAt,
  };
}

/** Advance to each due event, so a dropped frame cannot skip a buffered hit. */
export function stepFight(state: Fight, elapsed: number): Fight {
  if (state.phase !== 'fight' || !Number.isFinite(elapsed) || elapsed <= 0) return state;
  const until = Math.min(state.limit, state.now + elapsed);
  let s = state;
  while (s.now < until) {
    const { hero, foe, buffer, follow, foeAt:previousFoeAt } = s;
    const cancel = hero ? hero.start + hero.move.cancel : Infinity;
    const hit = hero && !hero.landed ? hero.start + hero.move.hit : Infinity;
    const chainAt = hero && (buffer || follow) ? Math.max(s.now, cancel) : Infinity;
    const rest = hero ? hero.start + hero.move.duration : Infinity;
    const foeAt = foe === 'idle' ? Math.max(s.now, s.foeNext) : s.foeAt +
      (foe === 'tele' ? (s.notes.mode === 'normal' ? 1150 : 1900) : foe === 'strike' ? 440 : foe === 'down' ? 510 : 230);
    const at = Math.max(s.now, Math.min(until, hit, chainAt, rest, foeAt));
    s = { ...s, now:at };
    if (at >= s.limit) return { ...s, phase:'escaped', since:at, hero:null, buffer:null, follow:null, action:'idle', rideStar:undefined };
    if (at >= hit) {
      s = land(s);
      if (s.phase === 'won') return s;
    }
    if (at >= chainAt) {
      if (buffer && buffer.expires >= at) s = begin({ ...s, buffer:null }, buffer.height);
      else if (follow) s = begin({ ...s, buffer:null }, follow, true);
      else s = { ...s, buffer:null };
    }
    if (at >= rest && s.hero?.start === hero?.start) s = { ...s, hero:null, action:'idle' };
    if (at >= foeAt && s.foe === foe && s.foeAt === previousFoeAt) {
      if (foe === 'idle') s = { ...s, foe:'tele', foeAt:at, cycle:s.cycle+1 };
      else if (foe === 'tele') s = { ...s, foe:'strike', foeAt:at, guardAt:at, foeNext:at+5000 };
      else s = { ...s, foe:foe === 'down' ? 'getup' : 'idle', foeAt:at };
    }
  }
  return s;
}

export function fightEnemy(s: Fight, card: number, after = 0): Enemy {
  const base = spawn(card);
  const acts = { idle:'idle', tele:'charge', strike:'push', down:'knock', getup:'getup' } as const;
  const opening = s.foe === 'idle' && s.impact === 0 && s.now < 1150;
  const act = s.phase === 'won'
    ? after < exitTime({ ...base, boss:s.wanted }) * 1000 ? 'down' : 'victory'
    : s.phase === 'fight' ? opening ? s.now < 400 ? 'spawn' : 'roar' : acts[s.foe] : 'idle';
  return {
    ...base, act, now:(s.now+after)/1000, start:(s.phase === 'fight' ? opening && s.now >= 400 ? 400 : s.foeAt : s.since)/1000,
    hp:s.hp, max:s.max, boss:s.wanted, limit:s.limit/1000, hit:s.hit, hitAt:s.hitAt/1000,
    impact:s.impact, specials:s.cycle, special:s.foe === 'tele', guard:false,
  };
}
