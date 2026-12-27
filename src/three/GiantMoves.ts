// Poses face +z; the hero's right hand is on -x. Negative x lifts a limb forward.
import { ENTRANCE_MS, strikes, SUPER, type GiantStrike } from '../game/giantFight';
import type { GiantPose } from './Giant3D';
import { PI, TAU, ease, lerp, seg } from './geometry';

export type Motion = {
  pose: GiantPose;
  speed: number;
  /** Height added on top of the planted foot. */
  lift: number;
  pitch: number;
  yaw: number;
  roll: number;
  air: number;
};
const still = (pose: GiantPose, speed = 12): Motion => ({ pose, speed, lift: 0, pitch: 0, yaw: 0, roll: 0, air: .12 });

/** Low, side-on guard with an open leading hand. */
export const guardPose: GiantPose = {
  hips: [.1, -.62, 0], waist: [.12, -.05, 0], chest: [.06, -.12, 0], head: [-.16, .66, 0],
  shL: [-1.12, 0, .72], elL: [-.72, 0, 0], haL: [-.3, 0, 0], openL: true,
  shR: [.2, 0, -.5], elR: [-1.95, 0, .2],
  leL: [-.82, 0, .42], knL: [.86, 0, 0], anL: [-.14, 0, -.36],
  leR: [.3, 0, -.46], knR: [.62, 0, 0], anR: [-1.0, 0, .4],
};
const from = (pose: GiantPose): GiantPose => ({ ...guardPose, openL: false, ...pose });
const kickLegs: GiantPose = { leL: [-.12, 0, .1], knL: [.22, 0, 0], anL: [-.16, 0, -.06] };
const tuck: GiantPose = {
  waist: [.5, 0, 0], chest: [.35, 0, 0], head: [.2, 0, 0], shR: [-1, 0, -.25], elR: [-1.7, 0, 0], shL: [-1, 0, .25], elL: [-1.7, 0, 0],
  leR: [-1.7, 0, -.12], knR: [2.1, 0, 0], leL: [-1.6, 0, .12], knL: [2, 0, 0],
};
export const flightPose: GiantPose = {
  waist: [-.12, 0, 0], chest: [-.14, 0, 0], head: [-.95, 0, 0],
  shR: [-2.95, 0, .1], elR: [-.06, 0, 0], shL: [.42, 0, .62], elL: [-.3, 0, 0], openL: true,
  leR: [.1, 0, -.05], knR: [.16, 0, 0], anR: [.85, 0, 0], leL: [-.42, 0, .06], knL: [1.05, 0, 0], anL: [.8, 0, 0],
};
/** Arms and legs flung wide: the body itself draws a five-pointed star. */
export const starPose: GiantPose = {
  waist: [-.1, 0, 0], chest: [-.18, 0, 0], head: [-.02, 0, 0],
  shR: [-.1, 0, -1.98], elR: [-.06, 0, 0], shL: [-.1, 0, 1.98], elL: [-.06, 0, 0], openR: true, openL: true,
  leR: [-.08, 0, -.56], knR: [.06, 0, 0], anR: [.5, 0, 0], leL: [-.08, 0, .56], knL: [.06, 0, 0], anL: [.5, 0, 0],
};
const sweptPose: GiantPose = {
  waist: [-.1, 0, 0], chest: [-.1, 0, 0], head: [-1.05, 0, 0], shR: [.5, 0, -.6], elR: [-.12, 0, 0], shL: [.5, 0, .6], elL: [-.12, 0, 0],
  openR: true, openL: true, leR: [.1, 0, -.04], knR: [.1, 0, 0], anR: [.9, 0, 0], leL: [.02, 0, .04], knL: [.2, 0, 0], anL: [.9, 0, 0],
};
const landingPose: GiantPose = {
  hips: [.35, -.5, 0], waist: [.5, 0, 0], chest: [.25, -.1, 0], head: [-.75, .5, 0],
  shR: [-.95, 0, .12], elR: [-.1, 0, 0], shL: [.75, 0, .9], elL: [-.2, 0, 0], openL: true,
  leL: [-1.75, 0, .3], knL: [2, 0, 0], anL: [-.6, 0, 0], leR: [-.55, 0, -.4], knR: [2.05, 0, 0], anR: [-.9, 0, 0],
};
export const winPose: GiantPose = {
  hips: [0, -.95, 0], waist: [-.06, -.1, 0], chest: [-.12, -.1, 0], head: [-.12, .12, 0],
  shR: [-2.75, 0, -.42], elR: [-.12, 0, 0], openR: true, shL: [.18, 0, .82], elL: [-1.5, 0, -1.05],
  leR: [.02, 0, -.24], knR: [.04, 0, 0], anR: [-.04, 0, .22], leL: [-.06, 0, .24], knL: [.1, 0, 0], anL: [-.04, 0, -.22],
};

type Strike = { wind: GiantPose; hit: GiantPose; lift?: number; spin?: number; flip?: number; lean?: number };
const moves: Record<GiantStrike, Strike> = {
  handChop: {
    wind: from({ chest: [-.12, -.5, 0], shR: [-2.75, 0, -.4], elR: [-.9, 0, 0], openR: true, shL: [-.7, 0, .4], elL: [-1.8, 0, 0] }),
    hit: from({ hips: [.16, -.1, 0], waist: [.26, .2, 0], chest: [.2, .38, 0], head: [-.3, -.25, 0], shR: [-1.32, 0, .22], elR: [-.1, 0, 0], openR: true, shL: [.3, 0, .5], elL: [-1.8, 0, 0], leL: [-1.05, 0, .2], knL: [1.05, 0, 0] }),
  },
  straight: {
    wind: from({ chest: [0, .3, 0], shL: [-.3, 0, .4], elL: [-2.1, 0, 0] }),
    hit: from({ hips: [.12, -.85, 0], chest: [.05, -.45, 0], head: [-.14, 1.05, 0], shL: [-1.56, 0, 1.24], elL: [-.02, 0, 0], shR: [.35, 0, -.5], elR: [-2, 0, 0], leL: [-1.1, 0, .5], knL: [1.05, 0, 0] }),
  },
  roundKick: {
    wind: from({ ...kickLegs, hips: [0, -.7, 0], leR: [-1, 0, -.6], knR: [1.8, 0, 0], shR: [-.6, 0, -.8], shL: [-.6, 0, .9] }),
    hit: from({ ...kickLegs, hips: [-.14, .3, .22], waist: [-.05, -.1, .1], head: [-.05, -.2, -.1], leR: [-1.5, 0, -.02], knR: [.04, 0, 0], anR: [.45, 0, 0], shR: [.5, 0, -.9], elR: [-.4, 0, 0], shL: [-.5, 0, 1], elL: [-1.2, 0, 0] }),
    spin: TAU,
  },
  flyKick: {
    wind: from({ ...tuck }),
    hit: from({ hips: [-.42, 0, 0], waist: [.12, 0, 0], head: [.1, .1, 0], leR: [-1.22, 0, -.04], knR: [.02, 0, 0], anR: [.1, 0, 0], leL: [-1.0, 0, .3], knL: [2.05, 0, 0], shR: [.8, 0, -.85], elR: [-.3, 0, 0], openR: true, shL: [-.6, 0, 1.1], elL: [-1, 0, 0] }),
    lift: 1.35,
  },
  highChop: {
    wind: from({ chest: [-.35, 0, 0], shR: [-2.95, 0, .2], elR: [-.6, 0, 0], shL: [-2.95, 0, -.2], elL: [-.6, 0, 0], openR: true, openL: true }),
    hit: from({ hips: [.2, -.1, 0], waist: [.3, 0, 0], chest: [.25, 0, 0], head: [-.5, .1, 0], shR: [-1.6, 0, .3], elR: [-.1, 0, 0], shL: [-1.6, 0, -.1], elL: [-.1, 0, 0], openR: true, openL: true }),
    lift: .35,
  },
  upper: {
    wind: from({ waist: [.4, -.3, 0], shR: [.2, 0, -.2], elR: [-1.3, 0, 0], leL: [-1.2, 0, .3], knL: [1.5, 0, 0], knR: [1.1, 0, 0] }),
    hit: from({ hips: [-.1, .25, 0], waist: [-.12, .15, 0], chest: [-.18, .35, 0], head: [-.3, -.4, 0], shR: [-2.55, 0, .16], elR: [-.32, 0, 0], shL: [.3, 0, .4], elL: [-1.8, 0, 0], leL: [-.2, 0, .1], knL: [.3, 0, 0], leR: [-.6, 0, 0], knR: [1.2, 0, 0] }),
    lift: .55,
  },
  highKick: {
    wind: from({ ...kickLegs, hips: [0, -.5, 0], leR: [-1.4, 0, -.2], knR: [2.1, 0, 0] }),
    hit: from({ ...kickLegs, hips: [-.35, .1, .1], waist: [-.28, 0, 0], head: [.35, 0, 0], leR: [-1.82, 0, -.05], knR: [.02, 0, 0], anR: [.3, 0, 0], shR: [.6, 0, -.8], elR: [-.4, 0, 0], shL: [-.3, 0, 1.1], elL: [-1.1, 0, 0] }),
  },
  axeKick: {
    wind: from({ ...tuck, leR: [-2.5, 0, 0], knR: [.1, 0, 0] }),
    hit: from({ hips: [.12, 0, 0], waist: [.35, 0, 0], head: [-.3, 0, 0], leR: [-1.35, 0, -.02], knR: [.03, 0, 0], anR: [-.2, 0, 0], leL: [-.1, 0, .2], knL: [1.3, 0, 0], shR: [.4, 0, -1.1], elR: [-.3, 0, 0], shL: [.4, 0, 1.1], elL: [-.3, 0, 0], openR: true, openL: true }),
    lift: 1.9, flip: TAU,
  },
  lowKick: {
    wind: from({ ...kickLegs, leR: [.7, 0, -.2], knR: [1.4, 0, 0] }),
    hit: from({ ...kickLegs, hips: [-.12, .1, .1], leR: [-.86, 0, -.05], knR: [.04, 0, 0], anR: [.1, 0, 0], shR: [.5, 0, -.6], shL: [-.7, 0, .8] }),
  },
  bodyBlow: {
    wind: from({ waist: [.4, -.4, 0], shR: [.5, 0, -.5], elR: [-1.7, 0, 0], leL: [-1.2, 0, .4], knL: [1.5, 0, 0], knR: [1.1, 0, 0] }),
    hit: from({ hips: [.2, .1, 0], waist: [.38, .2, 0], chest: [.15, .4, 0], head: [-.6, -.4, 0], shR: [-1.25, 0, .3], elR: [-.18, 0, 0], leL: [-1.35, 0, .2], knL: [1.45, 0, 0], leR: [.45, 0, -.3], knR: [.7, 0, 0] }),
  },
  sweep: {
    wind: from({ waist: [.5, 0, 0], leL: [-1.7, 0, .2], knL: [2.1, 0, 0], anL: [-.5, 0, 0], leR: [-.7, 0, -.6], knR: [1.7, 0, 0] }),
    hit: from({ hips: [.05, .1, 0], waist: [.45, 0, 0], head: [-.4, 0, 0], leL: [-1.65, 0, .3], knL: [2.1, 0, 0], anL: [-.5, 0, 0], leR: [-1.36, 0, -.25], knR: [.02, 0, 0], shR: [.3, 0, -.9], elR: [-.3, 0, 0], shL: [.4, 0, .8], openL: true, openR: true }),
    spin: TAU,
  },
  toss: {
    wind: from({ hips: [.15, 0, 0], waist: [.35, 0, 0], shR: [-1.35, 0, .15], elR: [-.45, 0, 0], shL: [-1.35, 0, -.15], elL: [-.45, 0, 0], openR: true, openL: true }),
    hit: from({ hips: [-.1, -.3, 0], waist: [-.3, 0, 0], chest: [-.35, 0, 0], head: [.1, 0, 0], shR: [-2.75, 0, -.2], elR: [-.3, 0, 0], shL: [-2.75, 0, .2], elL: [-.3, 0, 0], openR: true, openL: true }),
  },
  flight: { wind: flightPose, hit: flightPose, lean: 1.32, lift: 1.0 },
  boltChop: {
    wind: from({ chest: [0, .75, 0], shR: [-1.55, 0, 1.0], elR: [-1.5, 0, 0], openR: true }),
    hit: from({ hips: [.12, -.55, 0], chest: [0, -.55, 0], head: [-.1, 1.0, 0], shR: [-1.55, 0, .62], elR: [-.03, 0, 0], openR: true, shL: [.4, 0, .6], elL: [-1.6, 0, 0], leL: [-1.15, 0, .4], knL: [1.05, 0, 0] }),
  },
  starDisc: {
    wind: from({ hips: [0, -.9, 0], chest: [-.2, -.5, 0], head: [0, 1.1, 0], shR: [-2.5, 0, -.75], elR: [-.55, 0, 0], openR: true, shL: [-1.4, 0, .9], elL: [-.2, 0, 0], openL: true }),
    hit: from({ hips: [.16, .1, 0], waist: [.25, .2, 0], chest: [.15, .45, 0], head: [-.3, -.4, 0], shR: [-1.45, 0, .3], elR: [-.05, 0, 0], openR: true, shL: [.5, 0, .5], elL: [-1.2, 0, 0], leL: [-1.05, 0, .2], knL: [1.05, 0, 0] }),
  },
  shot: {
    wind: from({ hips: [.08, -.2, 0], shR: [-1.45, 0, .16], elR: [-.5, 0, 0], haR: [-1.1, 0, 0], shL: [-1.45, 0, .1], elL: [-.5, 0, 0], haL: [-1.1, 0, 0], openR: true, openL: true }),
    hit: from({ hips: [.08, -.2, 0], shR: [-1.55, 0, .16], elR: [-.08, 0, 0], haR: [-1.3, 0, 0], shL: [-1.55, 0, .1], elL: [-.08, 0, 0], haL: [-1.3, 0, 0], openR: true, openL: true }),
  },
};

/** Which limb draws the light trail. */
export const strikeLimb = (strike: GiantStrike): 'haR' | 'haL' | 'anR' =>
  ['roundKick', 'flyKick', 'highKick', 'axeKick', 'lowKick', 'sweep'].includes(strike) ? 'anR' : strike === 'straight' ? 'haL' : 'haR';
/** Distance to the foe's chest at contact. */
export const reachOf = (strike: GiantStrike) => strikes[strike].ranged ? Infinity
  : strikeLimb(strike) === 'anR' ? 2.6 : strike === 'toss' ? 2.1 : strike === 'flight' ? 2.7 : 2.3;

export function strikeMotion(strike: GiantStrike, age: number, reduced: boolean): Motion {
  const spec = strikes[strike], m = moves[strike];
  const u = seg(age, 0, spec.ms), hit = spec.hit / spec.ms;
  const contact = seg(u, 0, hit), after = seg(u, hit + .24, 1);
  const pose = u < hit * .46 ? m.wind : after > .34 ? guardPose : m.hit;
  const turn = reduced ? 0 : ease(contact);
  const flight = strike === 'flight';
  const leanOut = flight ? 1 - ease(seg(u, hit + .1, .82)) : 1;
  return {
    pose: flight && u > .72 ? guardPose : pose,
    speed: flight ? 20 : after > .34 ? 15 : 40,
    lift: (m.lift ?? 0) * (flight ? ease(seg(u, 0, .2)) * leanOut : Math.sin(PI * seg(u, 0, hit + .34)) ** .8),
    pitch: (m.lean ?? 0) * ease(seg(u, 0, .16)) * leanOut + (m.flip ?? 0) * turn,
    yaw: (m.spin ?? 0) * -turn,
    roll: flight && !reduced ? TAU * ease(seg(u, .05, hit)) : 0,
    air: flight ? 1.25 : .55,
  };
}
export function dodgeMotion(dir: 'back' | 'side', age: number, ms: number, reduced: boolean): Motion {
  const u = seg(age, 0, ms), turn = reduced ? 0 : ease(u);
  return { pose: u < .74 ? tuck : guardPose, speed: 24, lift: 1.25 * Math.sin(PI * u),
    pitch: dir === 'back' ? -TAU * turn : 0, yaw: 0, roll: dir === 'side' ? TAU * turn : 0, air: .8 };
}
export const hurtMotion = (age: number): Motion => ({
  ...still(from({ hips: [-.2, -.5, 0], waist: [-.28, 0, 0], chest: [-.3, .1, 0], head: [-.35, .3, 0], shR: [-.6, 0, -1], elR: [-.6, 0, 0], shL: [-.6, 0, 1], elL: [-.6, 0, 0], openL: true, openR: true }), 26),
  lift: .16 * Math.sin(PI * seg(age, 0, 330)), air: .5,
});
export function idleMotion(time: number, pinched: boolean, reduced: boolean): Motion {
  const b = reduced ? 0 : Math.sin(time * (pinched ? 4.4 : 2.7));
  const g = guardPose;
  return still({
    ...g,
    waist: [.12 + b * .035, -.05, 0],
    shL: [-1.12 + b * .06, 0, .72], shR: [.2 - b * .06, 0, -.5],
    leL: [-.82 - b * .035, 0, .42], knL: [.86 + b * .07, 0, 0], anL: [-.14 - b * .035, 0, -.36],
    leR: [.3 - b * .035, 0, -.46], knR: [.62 + b * .07, 0, 0], anR: [-1 - b * .035, 0, .4],
  }, 11);
}
/** Finisher: draw a wide circle, hold the star, then punch straight through it. */
export function superMotion(age: number): Motion {
  if (age >= SUPER.end - 250) return still(guardPose, 9);
  if (age >= SUPER.beam - 60) return { ...still({
    hips: [.1, -.18, 0], waist: [.14, .1, 0], chest: [.06, .3, 0], head: [-.2, -.2, 0],
    shR: [-1.55, 0, .3], elR: [-.02, 0, 0], shL: [.55, 0, .45], elL: [-2, 0, 0],
    leL: [-1.0, 0, .3], knL: [1.0, 0, 0], anL: [-.12, 0, -.2], leR: [.5, 0, -.38], knR: [.3, 0, 0], anR: [-.9, 0, .3],
  }, 34), air: 1.15 };
  if (age >= SUPER.beam - 330) return { ...still({
    hips: [.05, -.62, 0], waist: [.08, -.2, 0], chest: [-.05, -.35, 0], head: [-.08, 1.0, 0],
    shR: [.7, 0, -.35], elR: [-2, 0, 0], shL: [-1.5, 0, 1.05], elL: [-.1, 0, 0], haL: [-1.2, 0, 0], openL: true,
    leL: [-.7, 0, .4], knL: [.8, 0, 0], anL: [-.15, 0, -.3], leR: [.3, 0, -.5], knR: [.6, 0, 0], anR: [-.95, 0, .4],
  }, 22), air: .5 };
  const sweep = ease(seg(age, SUPER.draw - 420, SUPER.beam - 420));
  const a = lerp(.35, 2.95, sweep);
  return { ...still({
    waist: [-.05, 0, 0], chest: [-.1 - .1 * sweep, 0, 0], head: [-.05 - .12 * sweep, -.5, 0],
    shR: [-.35, 0, -a], elR: [-.12, 0, 0], shL: [-.35, 0, a], elL: [-.12, 0, 0], openR: true, openL: true,
    leR: [0, 0, -.27], knR: [.04, 0, 0], anR: [0, 0, .25], leL: [0, 0, .27], knL: [.04, 0, 0], anL: [0, 0, -.25],
  }, 16), air: .35 + sweep * .4 };
}

/** The tunnel ends here; the landing on the town follows. */
export const ARRIVE_MS = 1420;
export function entranceMotion(age: number, reduced: boolean): Motion & { depth: number; drop: number } {
  if (age < ARRIVE_MS) {
    const u = seg(age, 0, ARRIVE_MS), open = ease(seg(u, .5, .74));
    return {
      pose: u < .52 ? sweptPose : starPose, speed: 15, lift: 0,
      pitch: lerp(1.18, -.04, open), yaw: 0, roll: reduced ? 0 : TAU * 2 * (1 - ease(seg(u, 0, .7))),
      air: lerp(1.3, .75, open), depth: Math.pow(1 - u, 1.7), drop: 0,
    };
  }
  const u = seg(age, ARRIVE_MS, ENTRANCE_MS), fall = seg(u, 0, .42);
  return { pose: u < .82 ? landingPose : guardPose, speed: u < .42 ? 18 : 15, lift: 0, pitch: 0, yaw: 0, roll: 0,
    air: u < .42 ? 1 : .3, depth: 0, drop: 9 * (1 - fall * fall) };
}
