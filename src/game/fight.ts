import { barrierAttack, counterStyle, robotBarrier, styleAdvantage, type BarrierCount, type TitanId } from './titan';
import { chargeShot, clashWin, comboMove, drillRush, finishers, setFinishers, SUPER_CONTACT, SUPER_DURATION, flightRush, styleFor, styles, type FightStyle, type Technique } from '../anim/fightStyles';
import { exitTime, spawn, type Enemy } from './enemyAI';
import { FULL_CHARGE, WANTED_HP, startPatrol, type BattleLoadout, type Patrol, type PatrolBoost } from './wanted';
import { nextPlate, observe, type Assist, type BossId } from './wantedCampaignV92';

export const FIGHT_SECONDS = 60;
export const READY_PROMPT_MS = 6000;
/** Everyday rivals in a direct fight. The classic buttons keep their own shorter HP. */
export const DIRECT_HP = 62;
/** A stronger robot still hits harder, but a level-11 one must not skip the
 * whole fight: every rival lasts long enough for combos, counters and a super. */
export const fightPower = (ap: number) => 4 + .15 * (ap - 4);

export function studyEnergy(reward?: PatrolBoost, star = false) {
  const tier = reward?.charge ?? 0;
  return {
    tier, star: !!reward && star, linked: !!reward,
    initial: reward ? 2 + tier + Number(star) : 0,
    gain: 1 + .15*tier,
    tempo: 1 + .04*(tier + Number(!!reward && star)),
  };
}
export const BUFFER_MS = 350;
export const HOLD_SLOP = 22;
export const holdDelay = (mode: Assist) => mode === 'normal' ? 400 : 480;
const AUTO_SHOT_MS = 650;
export type Height = 'high' | 'mid' | 'low';
export type Bands = { top: number; bottom: number; x: number; y?: number };
export const DEFAULT_BANDS: Bands = { top: .29, bottom: .71, x: .5 };

export function heightBands(neck: number, knee: number, x: number, y?: number): Bands {
  if (![neck, knee, x].every(Number.isFinite)) return DEFAULT_BANDS;
  const span = Math.min(1, Math.max(.34, knee - neck));
  const top = Math.min(1 - span, Math.max(0, (neck + knee - span) / 2));
  return { top, bottom: top + span, x, y };
}

export function hitHeight(y: number, bands = DEFAULT_BANDS): Height {
  return y < bands.top ? 'high' : y > bands.bottom ? 'low' : 'mid';
}

export function flick(dx: number, dy: number, targetX: number, targetY: number, shortSide: number) {
  const distance = Math.hypot(dx,dy);
  if (distance < Math.max(34,Math.min(56,shortSide*.09))) return null;
  if (Math.hypot(targetX,targetY) < 1) { targetX = 0; targetY = -1; }
  const directionLength = Math.hypot(targetX,targetY);
  return dx*targetX + dy*targetY >= distance*directionLength*Math.cos(56*Math.PI/180) ? 'rush' : 'dodge';
}

export type StrikeKind = 'tap'|'rush'|'shot'|'counter'|'clashWin'|'special';
type Strike = { height: Height; stage: number; move: Technique; start: number; landed: number; kind: StrikeKind; scale: number; air: boolean };
type Plate = 1 | 2 | 4;
type Foe = 'idle' | 'tele' | 'strike' | 'down' | 'getup';

export type Fight = Omit<Patrol, 'phase'|'armor'|'nextHit'|'observedMode'> & {
  phase: 'fight' | 'won' | 'escaped' | 'lost';
  robotHp: number;
  robotMax: number;
  shieldRaised: boolean;
  shieldRank: number;
  bossStation: boolean;
  laterTour: boolean;
  major: boolean;
  losses: number;
  tapCount: number;
  titan?: TitanId;
  barriers: BarrierCount;
  counterForm: boolean;
  absorption: number;
  exposedUntil: number;
  head: number;
  wing: number;
  set?: keyof typeof setFinishers;
  style: FightStyle;
  flyer: boolean;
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
  lastTap: number;
  holdAt: number | null;
  chargingAt: number | null;
  dodgeAt: number | null;
  counterUntil: number;
  clash: { start: number; taps: number } | null;
  downAt: number;
  stagger: number;
  airborneUntil: number;
  clashWinAt: number;
  energy: ReturnType<typeof studyEnergy>;
  gauge: number;
  readyAt: number;
  superCount: number;
  pausedMs: number;
  practice: boolean;
};

export type FightOptions = {
  bossStation?: boolean; laterTour?: boolean; losses?: number; shieldRank?: number;
  titan?: TitanId; barriers?: BarrierCount; counterForm?: boolean;
  head?: number; wing?: number; set?: keyof typeof setFinishers;
};

export function startFight(wanted: boolean, progress: unknown, stats?: BattleLoadout | number,
  seconds = FIGHT_SECONDS, reward?: PatrolBoost, requested?: BossId, rideStar = false, weapon = 0, flyer = false, practice = false, options: FightOptions = {}): Fight {
  const { armor, nextHit, observedMode, ...base } = startPatrol(wanted, progress, stats, seconds, reward, requested, rideStar);
  const energy = studyEnergy(reward,rideStar);
  const { titan, bossStation = false, laterTour = false, losses = 0, shieldRank = 0,
    barriers = titan ? 3 : 0, counterForm = false, head = 0, wing = 0, set } = options;
  const major = !!titan || bossStation || base.wanted;
  if (!base.wanted) base.hp = base.max = titan ? 165 : bossStation ? 74 : DIRECT_HP;
  const robotMax = 100 + Math.min(3,losses)*8;
  return {
    ...base, limit:(titan ? 90 : major ? Math.max(75,seconds) : seconds)*1000,
    titan, barriers, counterForm, bossStation, laterTour, major, losses, head, wing, set,
    absorption:0, exposedUntil:-Infinity, tapCount:0, robotHp:robotMax, robotMax, shieldRaised:false, shieldRank,
    energy, gauge:energy.initial, charge:energy.initial, readyAt:energy.initial === FULL_CHARGE ? 0 : -Infinity,
    superCount:0, pausedMs:0, practice, phase:'fight', style:titan && counterForm ? counterStyle[titan] : styleFor(weapon), flyer, foe:'idle', foeAt:0, foeNext:major ? 2800 : 4500, hero:null,
    buffer:null, follow:null, plates:{1:0,2:0,4:0}, exactHp:base.hp,
    stopUntil:0, flashAt:-Infinity, guardAt:-Infinity, lastTap:-Infinity, holdAt:null, chargingAt:null,
    dodgeAt:null, counterUntil:-Infinity, clash:null, downAt:-Infinity, stagger:0, airborneUntil:-Infinity, clashWinAt:-Infinity,
  };
}

function begin(s: Fight, height: Height, move: Technique, kind: StrikeKind, scale = 1, automatic = false): Fight {
  const stage = kind === 'tap' ? s.combo % 4 : -1;
  const action = kind === 'shot' || kind === 'special' ? 'beam' : kind === 'rush' && s.style !== 'drill' ? 'ram' : 'attack';
  if (kind !== 'special') {
    const speed = s.energy.tempo;
    // Bosses use longer recovery to keep button mashing close to deliberate taps.
    const recovery = s.wanted && kind === 'tap' ? s.notes.mode === 'normal' ? 450 : 360 : 0;
    const cancel = Math.max(recovery,move.cancel);
    move = {...move,duration:Math.max(move.duration,cancel)/speed,cancel:cancel/speed,hits:move.hits.map(t=>t/speed)};
  }
  return {
    ...s, action, acted:s.now, dodgeAt:null, combo:s.combo + Number(kind === 'tap'), special:kind === 'special', bonusHit:false,
    hero:{ height, stage, move, start:s.now, landed:0, kind, scale, air:height === 'high' && s.now < s.airborneUntil },
    follow:kind !== 'tap' || automatic || s.notes.mode === 'normal' ? null : height, buffer:null,
  };
}

function normalAttack(s: Fight, height: Height, automatic = false) {
  const stage = s.combo % 4;
  let move = comboMove(s.style,height,stage);
  if (height === 'high' && stage === 3 && s.head) {
    move = {...move,label:s.head % 2 ? 'つの アタック！' : 'ヘッド ビーム！', keys:['tuck',s.head % 2 ? 'thrust' : 'aim','land']};
  }
  return begin(s,height,move,'tap',1,automatic);
}

function clashProgress(s: Fight) {
  const clash = s.clash!;
  const elapsed = (s.now-clash.start)/1000;
  // Both speeds have a rising floor. Taps can finish well before the floor.
  return Math.min(1, Math.max(.5 + elapsed*.12, .5 + .09*clash.taps -
    (s.notes.mode === 'normal' ? .11*elapsed : -.14*elapsed)));
}

export function fightClashProgress(s: Fight) { return s.clash ? clashProgress(s) : 0; }

function winClash(s: Fight) {
  return land(begin({...s,clash:null,clashWinAt:s.now},'mid',clashWin,'clashWin'));
}

export function fightTap(s: Fight, input: Height | 'special'): Fight {
  if (s.phase !== 'fight') return s;
  if (input === 'special') {
    if (s.charge < FULL_CHARGE || s.hero?.kind === 'special') return s;
    return begin({
      ...s, charge:0, gauge:0, readyAt:-Infinity, superCount:s.superCount+1,
      rideStar:undefined, boost:{ ...s.boost, charge:0 }, holdAt:null, chargingAt:null,
      clash:null, counterUntil:-Infinity,
    },'mid',s.set ? setFinishers[s.set] : finishers[s.style],'special');
  }
  if (s.clash) {
    const next = {...s,clash:{...s.clash,taps:s.clash.taps+1}};
    return clashProgress(next) >= 1 ? winClash(next) : next;
  }
  if (s.chargingAt !== null || (s.special && s.hero)) return s;
  s = {...s,lastTap:s.now,tapCount:s.tapCount+1};
  if (s.now < s.counterUntil) return begin({...s,counterUntil:-Infinity},input,styles[s.style].counter,'counter');
  if (!s.hero || s.now >= s.hero.start + s.hero.move.cancel) return normalAttack(s,input);
  return { ...s, buffer:{ height:input, expires:s.now + BUFFER_MS } };
}

export function fightHold(s: Fight): Fight {
  return s.phase !== 'fight' || s.clash || s.special && s.hero || s.holdAt !== null || s.chargingAt !== null
    ? s : {...s,holdAt:s.now};
}

export function fightChargePower(s: Fight) {
  return s.chargingAt === null ? 0 : Math.max(0,Math.min(1,(s.now-s.chargingAt)/AUTO_SHOT_MS));
}

export function fightRelease(s: Fight, fire = true): Fight {
  if (s.holdAt === null && s.chargingAt === null) return s;
  const clear = {...s,holdAt:null,chargingAt:null};
  if (s.chargingAt === null) return clear;
  if (!fire || s.phase !== 'fight') return {...clear,action:'idle'};
  const scale = .55 + .45*fightChargePower(s) + (s.wing ? .12 : 0);
  return begin(clear,'mid',{...chargeShot,label:s.wing ? ['はね れんしゃ','こがたき はっしゃ','ブースター だん'][s.wing % 3] : styles[s.style].shot},'shot',scale);
}

function flashTime(s: Fight) { return s.now - s.flashAt >= 500 ? s.now : s.flashAt; }

export function fightFlick(s: Fight, motion: 'dodge'|'rush'): Fight {
  if (s.phase !== 'fight' || s.clash || s.special && s.hero) return s;
  s = fightRelease(s,false);
  if (motion === 'rush') return begin({...s,dodgeAt:null,lastTap:s.now},'mid',s.style === 'drill' ? drillRush : flightRush,'rush');
  const evaded = s.foe === 'tele' && !heavyAttack(s);
  return {
    ...s, action:'dash', acted:s.now, hero:null, buffer:null, follow:null, dodgeAt:s.now,
    ...(evaded ? {foe:'idle',foeAt:s.now,foeNext:s.now+5400,counterUntil:s.now+(s.notes.mode === 'normal' ? 1700 : 2600)} : {}),
  };
}

export function fightAssist(s: Fight, mode: Assist): Fight {
  return s.phase !== 'fight' || mode === s.notes.mode ? s : { ...s, notes:{ ...s.notes, mode } };
}

const attackInterval = (s:Fight) => s.titan ? 5600 : s.major ? s.laterTour ? 4800 : 5000 : 6200;
const heavyAttack = (s:Fight) => s.major && s.cycle > 0 && s.cycle % (s.titan ? 3 : 2) === 0;
const gentle = (s:Fight) => s.notes.mode !== 'normal' || s.major && s.now > 7000 &&
  s.tapCount > 0 && s.tapCount * 1000 < (s.now-s.pausedMs) * 1.5;

export function fightShield(s:Fight): Fight {
  if (s.phase !== 'fight' || s.shieldRaised) return s;
  return {...s,shieldRaised:true,guardAt:s.now};
}

function foeContact(s:Fight): Fight {
  const heavy = heavyAttack(s);
  const guarded = s.shieldRaised || heavy && s.losses >= 2 && s.cycle % (s.titan ? 6 : 4) === 0;
  const baseDamage = heavy ? s.titan ? 38 * barrierAttack[s.barriers] : s.laterTour ? 46 : 42
    : s.major && !s.titan ? s.laterTour ? 10 : 9 : 15;
  const damage = s.practice ? 0 : baseDamage * (guarded ? heavy ? .35 : 0 : 1)
    * (1 - .1*s.shieldRank) * (gentle(s) ? .4 : 1);
  const robotHp = Math.max(s.notes.mode === 'together' || !s.major && s.tapCount === 0 ? 1 : 0,s.robotHp-damage);
  const next:Fight = {...s,robotHp,shieldRaised:false,foe:'strike',foeAt:s.now,
    foeNext:s.now+attackInterval(s),guardAt:guarded ? s.now : s.guardAt};
  if (!robotHp) return {...next,phase:'lost',since:s.now,hero:null,buffer:null,follow:null,
    holdAt:null,chargingAt:null,clash:null,action:'guard',acted:s.now,rideStar:undefined};
  if (!guarded || s.hero?.kind === 'special') return next;
  const move = styles[s.style].counter;
  const label = s.titan === 3 && s.counterForm ? 'かぜぐるま がえし！' : move.label;
  return begin({...next,holdAt:null,chargingAt:null},'mid',{...move,label},'counter',s.titan === 3 ? 2.3 : 1.7);
}

function land(s: Fight): Fight {
  const hero = s.hero!;
  const { height, stage, move, kind, landed } = hero;
  const final = landed+1 === move.hits.length;
  const bits = s.notes.partBreakBits ?? 0;
  const guaranteed = kind === 'special' || kind === 'counter' || kind === 'clashWin';
  const preferred = guaranteed || s.foe === 'down' || stage === 3 || height === 'low' ? 4 : height === 'high' ? 2 : 1;
  const plate = (s.wanted ? !(bits & preferred) ? preferred : nextPlate(s.notes) : 0) as Plate | 0;
  const wear = kind === 'rush' || stage === 3 || s.style === 'hammer' ? 2 : 1;
  const plates = plate && final ? { ...s.plates, [plate]:s.plates[plate] + (guaranteed ? 4 : wear) } : s.plates;
  const broke = plate && final && plates[plate] >= 4 ? plate : 0;
  const bonusHit = !!broke && s.boost.weakBonus;
  const reflected = final && (kind === 'counter' || kind === 'clashWin');
  let notes = reflected && s.wanted ? observe(s.notes,true,s.notes.mode,'reflect') : s.notes;
  if (broke) notes = observe(notes,true,notes.mode,'weak',broke);
  const vulnerability = hero.air ? 1.3 : s.foe === 'down' ? 1.5 : 1;
  const isSuper = kind === 'special';
  // Saved boss HP stays in the original units; the length of a fight comes from
  // contact damage. Later bosses have more HP but only slightly longer fights.
  const pacing = s.wanted ? .5 * (1 + .6 * (s.max / WANTED_HP - 1)) : .58;
  const ap = fightPower(s.power);
  const damage = isSuper ? (s.wanted ? 2 : 1.8) * ap :
    move.weight * hero.scale * (ap - 1) * (plate && !guaranteed ? .8 : bits === 7 ? 1.25 : 1) * vulnerability * pacing;
  const advantage = styleAdvantage(s.style,{titan:s.titan,flyer:s.flyer,major:heavyAttack(s),armored:!!plate});
  const absorbs = s.titan === 2 && isSuper && s.now >= s.exposedUntil;
  const absorption = absorbs ? (s.absorption+1)%3 : s.absorption;
  const exposedUntil = absorbs && absorption === 0 ? s.now+6000 : s.exposedUntil;
  const titanScale = s.titan ? robotBarrier[s.barriers] * (1+.07*(s.power-4)) *
    (s.counterForm ? 1.42 : 1) * (s.now < s.exposedUntil ? 1.65 : 1) : 1;
  const rawHp = s.exactHp - (absorbs ? 0 : (damage / move.hits.length + Number(bonusHit)) * titanScale * (advantage ? 1.3 : 1));
  const reserve = s.energy.linked && !s.superCount &&
    (s.charge < FULL_CHARGE || s.now - s.readyAt < READY_PROMPT_MS);
  const exactHp = s.practice ? s.max : Math.max(s.titan && s.barriers === 3 ? s.max*.45 : rawHp <= 0 && reserve ? 1 : 0,rawHp);
  const gain = (broke || reflected ? .63 + .17*s.chargeStep : final ? s.titan === 2 ? .5 : s.wanted ? .24 : .26 : 0)*s.energy.gain;
  const gauge = isSuper ? 0 : Math.min(FULL_CHARGE,rawHp <= 0 && reserve ? FULL_CHARGE : s.gauge + gain);
  const charge = Math.floor(gauge + 1e-9);
  const hp = Math.ceil(exactHp);
  if (s.wanted && hp !== notes.hp) notes = { ...notes, hp, defeated:hp === 0 };
  const phase = hp || isSuper ? 'fight' : 'won';
  const addStagger = !final || s.foe === 'down' ? 0 : (height === 'low' || s.flyer && height === 'high'
    ? (s.style === 'hammer' || s.style === 'drill' ? 4 : 3.5) : kind === 'rush' || s.style === 'hammer' && stage === 3
      ? 3 : s.style === 'drill' && move.hits.length > 2 ? 2 : 1) + (broke ? 3 : 0);
  const stagger = s.stagger + addStagger;
  const protectedWindup = s.foe === 'tele' && heavyAttack(s);
  const knocked = !protectedWindup && (stagger >= 10 || kind === 'clashWin' || isSuper && !absorbs);
  const launched = !protectedWindup && final && !hero.air && (move.lift || s.foe === 'down' && height === 'high');
  const interrupted = !protectedWindup && (knocked || launched || !!broke);
  const foe = knocked ? 'down' : interrupted && s.foe === 'tele' ? 'idle' : s.foe;
  const stop = isSuper ? 120 : broke || guaranteed ? 115 : knocked || final && stage === 3 ? 80 :
    move.hits.length > 1 ? 22 : 45;
  return {
    ...s, notes, hp, exactHp, phase, absorption, exposedUntil, since:hp ? s.since : s.now, hero:{...hero,landed:landed+1},
    buffer:hp ? s.buffer : null, follow:hp ? s.follow : null, holdAt:hp ? s.holdAt : null, plates, bonusHit,
    reflections:s.reflections + Number(reflected),
    gauge, charge, readyAt:charge === FULL_CHARGE && s.charge < FULL_CHARGE ? s.now : s.readyAt,
    rideStar:hp ? s.rideStar : undefined,
    boost:bonusHit ? { ...s.boost, weakBonus:false } : s.boost,
    breakBit:broke || s.breakBit, breakAt:broke ? s.now : s.breakAt,
    foe, foeAt:foe !== s.foe || knocked ? s.now : s.foeAt, stagger:knocked ? 0 : Math.min(10,stagger),
    downAt:knocked ? s.now : s.downAt,
    airborneUntil:launched ? s.now+1300 : hero.air || knocked ? -Infinity : s.airborneUntil,
    foeNext:interrupted && (s.foe === 'tele' || knocked) ? s.major ? Math.min(s.foeNext,s.now+attackInterval(s)) : s.now+5400 : s.foeNext,
    impact:s.impact+1, hit:s.action === 'beam' ? 'beam' : s.action === 'ram' ? 'ram' : move.move, hitAt:s.now,
    stopUntil:Math.max(s.stopUntil,s.now + (guaranteed || broke ? stop : Math.min(120,stop*styles[s.style].stop))),
    flashAt:broke || guaranteed || !hp ? flashTime(s) : s.flashAt,
  };
}

/** Advance each due event in order, independently of frame rate. */
export function stepFight(state: Fight, elapsed: number): Fight {
  if (state.phase !== 'fight' || !Number.isFinite(elapsed) || elapsed <= 0) return state;
  const until = state.now + elapsed;
  let s = state;
  while (s.now < until) {
    const { hero, foe, buffer, follow, clash, foeAt:previousFoeAt } = s;
    if (hero?.kind === 'special') {
      const contact = hero.start + SUPER_CONTACT;
      const end = hero.start + SUPER_DURATION;
      const at = Math.min(until, hero.landed ? end : contact);
      s = {...s,now:at,pausedMs:s.pausedMs+at-s.now,foeAt:s.foeAt+at-s.now,foeNext:s.foeNext+at-s.now};
      if (!hero.landed && at === contact) s = land(s);
      if (at === end) {
        s = {...s,hero:null,special:false,action:'idle'};
        if (!s.hp) return {...s,phase:'won',since:at};
      }
      continue;
    }
    const normal = s.notes.mode === 'normal';
    const hit = hero ? hero.start + (hero.move.hits[hero.landed] ?? Infinity) : Infinity;
    const chainAt = hero && (buffer || follow) ? Math.max(s.now,hero.start+hero.move.cancel) : Infinity;
    const rest = hero ? hero.start+hero.move.duration : s.dodgeAt !== null ? s.dodgeAt+360 : Infinity;
    const foeAt = clash ? clash.start + (normal ? 4200 : 3600)
      : foe === 'idle' ? Math.max(s.now,s.foeNext) : s.foeAt +
        (foe === 'tele' ? heavyAttack(s) ? s.titan ? 3600 : 3300 : 1900 : foe === 'strike' ? 440 : foe === 'down' ? normal ? 2700 : 3600 : 230);
    const hold = s.holdAt === null ? Infinity : s.holdAt+holdDelay(s.notes.mode);
    const shot = s.chargingAt === null ? Infinity : s.chargingAt+AUTO_SHOT_MS;
    const deadline = s.practice ? Infinity : s.limit + s.pausedMs;
    const at = Math.max(s.now, Math.min(deadline,until,hit,chainAt,rest,foeAt,hold,shot));
    s = {...s,now:at};
    if (at >= deadline) return {...s,phase:'escaped',since:at,hero:null,buffer:null,follow:null,holdAt:null,
      chargingAt:null,clash:null,action:'idle',rideStar:undefined};
    if (at >= hit) {
      s = land(s);
      if (s.phase === 'won') return s;
      if (s.notes.mode === 'together' && hero?.stage === 3 && s.hero?.landed === hero.move.hits.length && s.charge === FULL_CHARGE) {
        s = fightTap(s,'special');
        continue;
      }
    }
    if (at >= foeAt && s.foe === foe && s.foeAt === previousFoeAt) {
      if (clash) s = winClash(s);
      else if (foe === 'idle') s = {...s,foe:'tele',foeAt:at,cycle:s.cycle+1};
      else if (foe === 'tele' && !s.major && !s.shieldRaised && at-s.lastTap <= 650 && s.hero?.kind !== 'rush' && s.hero?.kind !== 'special' && s.chargingAt === null) {
        s = {...s,clash:{start:at,taps:0},hero:null,buffer:null,follow:null,holdAt:null,dodgeAt:null,
          action:'guard',acted:at,flashAt:flashTime(s)};
      } else if (foe === 'tele') s = foeContact(s);
      else s = {...s,foe:foe === 'down' ? 'getup' : 'idle',foeAt:at};
      if (s.phase !== 'fight') return s;
    }
    if (at >= chainAt && !s.clash && s.hero?.start === hero?.start) {
      if (buffer && buffer.expires >= at) s = normalAttack(s,buffer.height);
      else if (follow) s = normalAttack(s,follow,true);
      else s = {...s,buffer:null};
    }
    if (at >= rest && !s.clash && s.hero?.start === hero?.start) s = {...s,hero:null,dodgeAt:null,action:'idle'};
    if (at >= hold && s.holdAt !== null && !s.clash) {
      s = {...s,holdAt:null,chargingAt:at,action:'charge',acted:at,hero:null,buffer:null,follow:null,dodgeAt:null};
    }
    if (at >= shot) s = fightRelease(s);
  }
  return s;
}

/** Playing this well awakens the giant for free: every plate off a boss (or, for
 * a rival without plates, a finisher and a counter), with a finisher or a counter. */
export function perfectFight(s: Pick<Patrol, 'wanted'|'reflections'> & { phase: string; notes: { partBreakBits?: number }; superCount?: number }) {
  if (s.phase !== 'won') return false;
  const supers = s.superCount ?? 0; // A won clash and a dodge counter both count as reflections.
  return s.wanted ? s.notes.partBreakBits === 7 && (supers >= 1 || s.reflections >= 1) : supers >= 1 && s.reflections >= 1;
}
export type Awakening = 'perfect' | 'ticket';
/** Skill first: a perfect fight never costs the ticket. */
export const awakeningFor = (s: Parameters<typeof perfectFight>[0], tickets: number): Awakening | undefined =>
  s.phase !== 'won' ? undefined : perfectFight(s) ? 'perfect' : tickets >= 1 ? 'ticket' : undefined;

export const rescueAwakening = (s:Fight, tickets:number): Awakening | undefined =>
  tickets > 0 && !s.practice && s.major && (s.phase === 'lost' || s.phase === 'fight' && s.robotHp <= 35)
    ? 'ticket' : undefined;

export function fightEnemy(s: Fight, card: number, after = 0): Enemy {
  const base = spawn(card);
  const acts = { idle:'idle', tele:'charge', strike:'push', down:s.now-s.downAt < 510 ? 'knock' : 'stun', getup:'getup' } as const;
  const opening = s.foe === 'idle' && s.impact === 0 && s.now < 1150;
  const act = s.phase === 'won'
    ? after < exitTime({ ...base, boss:s.wanted }) * 1000 ? 'down' : 'victory'
    : s.phase === 'fight' ? opening ? s.now < 400 ? 'spawn' : 'roar' : s.clash ? 'attack' : acts[s.foe] : 'idle';
  return {
    ...base, act, now:(s.now+after)/1000, start:(s.phase === 'fight' ? opening && s.now >= 400 ? 400 : s.foeAt : s.since)/1000,
    hp:s.hp, max:s.max, boss:s.wanted, limit:s.limit/1000, hit:s.hit, hitAt:s.hitAt/1000,
    impact:s.impact, specials:s.cycle, special:s.foe === 'tele' && !s.clash, guard:false,
  };
}
