import { barrierAttack, giantBarrier, type BarrierCount, type TitanId } from './titan';
// カイザーマン: a tap-and-swipe giant battle for a four-year-old.
// Pure rules in milliseconds; the 3D view and the sounds only read this state.
// Nothing here is saved, and the hero can be hurt but never loses.
import { hitHeight, type Bands, type Height } from './fight';

export const ENTRANCE_MS = 2150;
export const BUFFER_MS = 350;
export const HOLD_MS = 420;
export const COMBO_MS = 900;
export const COUNTER_MS = 1300;
export const DODGE_MS = 420;
export const FULL = 100;
export const FOE_HP = 320;
export const HERO_HP = 100;
export const PINCH_HP = 35;
export const TELE_MS = 800;
export const FOE_CONTACT_MS = 1050;
export const FOE_ATTACK_MS = 1600;
/** Finisher timeline: camera swing, star drawing, beam, contact, return. */
export const SUPER = { swing: 650, draw: 900, beam: 1750, contact: 1980, end: 3300, total: 3700 } as const;
export const SUPER_DAMAGE = 130;
export const FOE_KNOCK_MS = 2300;

export type GiantStrike =
  | 'handChop' | 'straight' | 'roundKick' | 'flyKick'
  | 'highChop' | 'upper' | 'highKick' | 'axeKick'
  | 'lowKick' | 'bodyBlow' | 'sweep' | 'toss'
  | 'flight' | 'boltChop' | 'starDisc' | 'shot';
type Spec = { ms: number; hit: number; damage: number; gain: number; word: string; heavy?: boolean; ranged?: boolean };
export const strikes: Record<GiantStrike, Spec> = {
  handChop:  { ms: 330, hit: 120, damage: 6, gain: 7, word: 'チョップ！' },
  straight:  { ms: 330, hit: 115, damage: 6, gain: 7, word: 'パンチ！' },
  roundKick: { ms: 430, hit: 190, damage: 8, gain: 9, word: 'まわしげり！' },
  flyKick:   { ms: 620, hit: 270, damage: 13, gain: 13, word: 'とびげり！', heavy: true },
  highChop:  { ms: 330, hit: 120, damage: 6, gain: 7, word: 'チョップ！' },
  upper:     { ms: 340, hit: 125, damage: 6, gain: 7, word: 'アッパー！' },
  highKick:  { ms: 430, hit: 180, damage: 8, gain: 9, word: 'ハイキック！' },
  axeKick:   { ms: 660, hit: 330, damage: 13, gain: 13, word: 'かかとおとし！', heavy: true },
  lowKick:   { ms: 330, hit: 125, damage: 6, gain: 7, word: 'キック！' },
  bodyBlow:  { ms: 330, hit: 115, damage: 6, gain: 7, word: 'パンチ！' },
  sweep:     { ms: 430, hit: 190, damage: 8, gain: 9, word: 'あしばらい！' },
  toss:      { ms: 760, hit: 380, damage: 14, gain: 13, word: 'なげわざ！', heavy: true },
  flight:    { ms: 760, hit: 330, damage: 15, gain: 15, word: 'ロケット アタック！', heavy: true },
  boltChop:  { ms: 440, hit: 160, damage: 17, gain: 18, word: 'いなずま チョップ！', heavy: true },
  starDisc:  { ms: 620, hit: 390, damage: 17, gain: 18, word: 'スター カッター！', heavy: true, ranged: true },
  shot:      { ms: 180, hit: 150, damage: 4, gain: 5, word: 'ほしの れんしゃ！', ranged: true },
};
export const combos: Record<Height, readonly [GiantStrike, GiantStrike, GiantStrike, GiantStrike]> = {
  high: ['highChop', 'upper', 'highKick', 'axeKick'],
  mid: ['handChop', 'straight', 'roundKick', 'flyKick'],
  low: ['lowKick', 'bodyBlow', 'sweep', 'toss'],
};

export type GiantEvent =
  | { type: 'land' | 'pinch' | 'pulse' | 'full' | 'super' | 'beam' | 'superHit' | 'won' | 'tele' | 'foeSwing' | 'hurt' | 'evade' | 'knock' | 'lost' }
  | { type: 'swing' | 'hit'; strike: GiantStrike; stage: number }
  | { type: 'dodge'; dir: Dodge };
export type Dodge = 'back' | 'side';
type Hero = { strike: GiantStrike; stage: number; height: Height; at: number; landed: boolean };
type FoeAct = 'idle' | 'tele' | 'attack' | 'knock' | 'down';

export type Giant = {
  phase: 'entrance' | 'fight' | 'super' | 'won' | 'lost';
  maxFoeHp: number;
  ap: number;
  titan?: TitanId;
  barriers: BarrierCount;
  gentle: boolean;
  losses: number;
  attacks: number;
  absorption: number;
  exposedUntil: number;
  card: number;
  now: number;
  phaseAt: number;
  hp: number;
  foeHp: number;
  gauge: number;
  hero: Hero | null;
  buffer: { height: Height; expires: number } | null;
  stage: number;
  comboUntil: number;
  hits: number;
  dodge: { dir: Dodge; at: number } | null;
  counterUntil: number;
  counters: number;
  holdAt: number | null;
  shooting: boolean;
  stopUntil: number;
  foe: FoeAct;
  foeAt: number;
  foeNext: number;
  foeStruck: boolean;
  heavies: number;
  foeHitAt: number;
  hurtAt: number;
  superHit: boolean;
  pulseAt: number;
  /** Events since the battle began. Consumers keep their own cursor on `seq`. */
  events: { seq: number; event: GiantEvent }[];
  seq: number;
};

export type GiantSetup = {
  fraction?: number; ap?: number; titan?: TitanId; barriers?: BarrierCount; gentle?: boolean; losses?: number;
};
export function newGiant(card = 2, setup: GiantSetup = {}): Giant {
  const { fraction = 1, ap = 4, titan, barriers = 0, gentle = false, losses = 0 } = setup;
  const maxFoeHp = titan ? 600 : FOE_HP;
  return {
    phase: 'entrance', card, now: 0, phaseAt: 0, hp:HERO_HP, foeHp:Math.max(1,Math.min(1,fraction)*maxFoeHp), gauge:0,
    maxFoeHp, ap, titan, barriers, gentle, losses, attacks:0, absorption:0, exposedUntil:-Infinity,
    hero: null, buffer: null, stage: 0, comboUntil: 0, hits: 0, dodge: null, counterUntil: 0, counters: 0,
    holdAt: null, shooting: false, stopUntil: 0,
    foe: 'idle', foeAt: 0, foeNext: Infinity, foeStruck: false, heavies: 0, foeHitAt: -9999, hurtAt: -9999,
    superHit: false, pulseAt: 0, events: [], seq: 0,
  };
}

function emit(g: Giant, event: GiantEvent) {
  g.events.push({ seq: ++g.seq, event });
  if (g.events.length > 48) g.events.shift();
}
/** Read everything newer than the cursor and return the new cursor. */
export function drain(g: Giant, cursor: number, use: (event: GiantEvent) => void): number {
  for (const { seq, event } of g.events) if (seq > cursor) use(event);
  return g.seq;
}

export const pinch = (g: Giant) => g.hp <= PINCH_HP && g.phase !== 'won';
export const superReady = (g: Giant) => g.phase === 'fight' && g.gauge >= FULL;
const busy = (g: Giant) => !!g.hero && g.now < g.hero.at + strikes[g.hero.strike].ms;

function begin(g: Giant, strike: GiantStrike, height: Height, stage: number) {
  g.hero = { strike, stage, height, at: g.now, landed: false };
  g.dodge = null;
  emit(g, { type: 'swing', strike, stage });
}
function enter(g: Giant) {
  g.phase = 'fight';
  g.phaseAt = g.now;
  g.foeNext = g.now + 3200;
  emit(g, { type: 'land' });
}
function combo(g: Giant, height: Height) {
  if (g.now < g.counterUntil) {
    g.counterUntil = 0;
    g.stage = 0;
    const counter = g.titan === 1 ? 'boltChop' : g.titan === 2 || g.titan === 3 ? 'toss'
      : g.counters % 2 ? 'boltChop' : 'starDisc';
    g.counters++;
    return begin(g,counter,height,3);
  }
  const stage = g.now <= g.comboUntil ? g.stage : 0;
  const signature = g.titan === 1 ? 'boltChop' : g.titan === 2 ? 'axeKick' : 'toss';
  begin(g,g.titan && stage === 3 && height === 'mid' ? signature : combos[height][stage],height,stage);
  g.stage = (stage + 1) % 4;
  g.comboUntil = g.now + strikes[g.hero!.strike].ms + COMBO_MS;
}

/** A finger touched the arena. Attacks start on contact, not on release. */
export function press(g: Giant, y = .5, bands?: Bands): void {
  if (g.phase === 'entrance') return enter(g);
  if (g.phase !== 'fight') return;
  const height = hitHeight(y, bands);
  g.holdAt = g.now;
  if (busy(g) || (g.dodge && g.now < g.dodge.at + 140)) {
    g.buffer = { height, expires: g.now + BUFFER_MS };
    return;
  }
  combo(g, height);
}
export function release(g: Giant): void {
  g.holdAt = null;
  g.shooting = false;
}
/** The first contact of a swipe has already started a jab; the swipe replaces it. */
export function swipe(g: Giant, dx: number, dy: number): void {
  release(g);
  if (g.phase !== 'fight') return;
  g.buffer = null;
  // The foe is always on the right (or up the screen in portrait).
  if (dx > 0 && dx >= Math.abs(dy) * .6 || dy < 0 && dx > -Math.abs(dy) * .5) {
    begin(g, 'flight', 'mid', 3);
    g.stage = 0;
    return;
  }
  const dir: Dodge = dy > 0 && dy > Math.abs(dx) ? 'side' : 'back';
  g.hero = null;
  g.dodge = { dir, at: g.now };
  g.counterUntil = g.now + COUNTER_MS;
  emit(g, { type: 'dodge', dir });
}
export function finisher(g: Giant): boolean {
  if (!superReady(g)) return false;
  g.phase = 'super';
  g.phaseAt = g.now;
  g.gauge = 0;
  g.superHit = false;
  g.hero = g.buffer = g.dodge = null;
  release(g);
  g.foe = 'idle';
  g.foeAt = g.now;
  emit(g, { type: 'super' });
  return true;
}

function damage(g: Giant, amount: number, gain: number, floor: number) {
  const scale = (1+.05*(g.ap-4)) * (g.titan ? giantBarrier[g.barriers] : 1);
  g.foeHp = Math.max(floor, g.foeHp - amount*scale);
  g.foeHitAt = g.now;
  g.hits++;
  const before = g.gauge;
  // The last bit of health is reserved for the finisher, so charge at once.
  g.gauge = g.foeHp <= floor ? FULL : Math.min(FULL, g.gauge + gain * (pinch(g) ? 1.7 : 1));
  if (before < FULL && g.gauge >= FULL) emit(g, { type: 'full' });
}
function knock(g: Giant) {
  g.foe = 'knock';
  g.foeAt = g.now;
  g.heavies = 0;
  g.foeNext = g.now + FOE_KNOCK_MS + 1600;
  emit(g, { type: 'knock' });
}
function land(g: Giant, hero: Hero) {
  const spec = strikes[hero.strike];
  hero.landed = true;
  const counter = g.titan === 1 && (hero.strike === 'boltChop' || hero.strike === 'highChop')
    || g.titan === 2 && (hero.strike === 'axeKick' || hero.strike === 'toss')
    || g.titan === 3 && hero.strike === 'toss';
  const vulnerable = g.titan === 2 && g.now < g.exposedUntil;
  damage(g,spec.damage*(counter ? 2.5 : 1)*(vulnerable ? 1.5 : 1),spec.gain,1);
  g.stopUntil = g.now + (spec.heavy ? 95 : hero.strike === 'shot' ? 0 : 45);
  emit(g, { type: 'hit', strike: hero.strike, stage: hero.stage });
  if (!spec.heavy) return;
  // A big hit answers the foe's warning; every third one floors it.
  if (g.foe === 'tele') { g.foe = 'idle'; g.foeAt = g.now; g.foeNext = g.now + 2600; }
  if (++g.heavies >= 3 && g.foe !== 'knock') knock(g);
}

export function stepGiant(g: Giant, now: number): Giant {
  // One long frame may not skip a contact or a phase change.
  while (g.now < now) {
    g.now = Math.min(now, g.now + 20);
    tick(g);
  }
  return g;
}
function tick(g: Giant) {
  const { now } = g;
  if (g.phase === 'entrance') {
    if (now - g.phaseAt >= ENTRANCE_MS) enter(g);
    return;
  }
  if (g.phase === 'won' || g.phase === 'lost') return;
  if (pinch(g) && now >= g.pulseAt) {
    g.pulseAt = now + 860;
    emit(g, { type: 'pulse' });
  }
  if (g.phase === 'super') {
    const age = now - g.phaseAt;
    if (age >= SUPER.beam && age - 20 < SUPER.beam) emit(g, { type: 'beam' });
    if (!g.superHit && age >= SUPER.contact) {
      g.superHit = true;
      const absorbs = g.titan === 2 && g.barriers > 0 && g.now >= g.exposedUntil;
      if (absorbs) {
        if (++g.absorption === 3) {g.exposedUntil = now+8100; g.absorption = 0;}
        damage(g,SUPER_DAMAGE*.3,0,0);
      } else damage(g,SUPER_DAMAGE,0,0);
      g.gauge = 0;
      g.stopUntil = now + 140;
      emit(g, { type: 'superHit' });
      if (g.foeHp <= 0) { g.foe = 'down'; g.foeAt = now + 420; }
    }
    if (age >= (g.foeHp <= 0 ? SUPER.end : SUPER.total)) {
      g.phaseAt = now;
      if (g.foeHp <= 0) {
        g.phase = 'won';
        emit(g, { type: 'won' });
      } else {
        g.phase = 'fight';
        knock(g);
      }
    }
    return;
  }

  const { hero } = g;
  if (hero) {
    const spec = strikes[hero.strike];
    if (!hero.landed && now >= hero.at + spec.hit) land(g, hero);
    if (now >= hero.at + spec.ms) g.hero = null;
  }
  if (g.dodge && now >= g.dodge.at + DODGE_MS) g.dodge = null;
  if (g.buffer && now > g.buffer.expires) g.buffer = null;
  if (!g.hero && !g.dodge) {
    if (g.buffer) {
      const { height } = g.buffer;
      g.buffer = null;
      combo(g, height);
    } else if (g.holdAt !== null && now - g.holdAt >= HOLD_MS) {
      g.shooting = true;
      begin(g, 'shot', 'mid', 0);
      g.hero!.at = now;
    }
  }

  if (g.foe === 'idle' && now >= g.foeNext) {
    g.foe = 'tele';
    g.attacks++;
    g.foeAt = now;
    g.foeStruck = false;
    emit(g, { type: 'tele' });
  } else if (g.foe === 'tele' && now - g.foeAt >= TELE_MS) {
    g.foe = 'attack';
    g.foeAt = now;
    emit(g, { type: 'foeSwing' });
  } else if (g.foe === 'attack') {
    if (!g.foeStruck && now - g.foeAt >= FOE_CONTACT_MS) {
      g.foeStruck = true;
      // Sidestepping any time in the last half second counts.
      if (g.dodge || now < g.counterUntil && now - (g.counterUntil - COUNTER_MS) < 900) {
        g.counterUntil = now + COUNTER_MS;
        g.gauge = Math.min(FULL, g.gauge + 20);
        emit(g, { type: 'evade' });
        if (g.gauge >= FULL) emit(g, { type: 'full' });
      } else {
        const was = pinch(g);
        const heavy = g.attacks % 3 === 0;
        const damage = g.titan ? (heavy ? 28*barrierAttack[g.barriers] : 13) *
          (g.gentle || g.losses >= 2 ? .4 : 1) * (g.hero?.strike === 'toss' && g.titan === 3 ? .25 : 1)
          : g.hero ? 9 : 17;
        g.hp = Math.max(g.titan ? 0 : 8,g.hp-damage);
        if (!g.hp) {
          g.phase = 'lost';
          g.phaseAt = now;
          g.hero = g.buffer = null;
          release(g);
          emit(g,{type:'lost'});
          return;
        }
        g.hurtAt = now;
        emit(g, { type: 'hurt' });
        if (!was && pinch(g)) emit(g, { type: 'pinch' });
      }
    }
    if (now - g.foeAt >= FOE_ATTACK_MS) {
      g.foe = 'idle';
      g.foeAt = now;
      g.foeNext = now + (pinch(g) ? 4200 : 3400);
    }
  } else if (g.foe === 'knock' && now - g.foeAt >= FOE_KNOCK_MS) {
    g.foe = 'idle';
    g.foeAt = now;
  }
}
