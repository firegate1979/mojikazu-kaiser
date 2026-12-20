import type { Height } from '../game/fight';
import type { Technique } from '../anim/fightStyles';
import type { Move } from '../anim/moves';
import { P, type Robot3D } from './Robot3D';
import { ease, lerp, seg, TAU } from './geometry';

const wind = { ...P.guard, waist: [0,-.8,0], hipR: [1.36,0,.24], knR: [-1.94,0,0], anR: [.55,0,0] };
const kick = { ...P.dash, waist: [0,-.56,.18], chest: [-.42,.2,.32], neck: [.26,.4,0],
  hipR: [2.06,0,.33], knR: [-.06,0,0], anR: [-.34,0,0], hipL: [.08,-.68,-.21],
  knL: [-.21,0,0], anL: [.13,0,.21], shL: [.52,0,-1.45], elL: [.36,0,0] };
const knee = { ...P.tuck, waist: [0,-.42,0], hipL: [2.13,0,-.16], hipR: [-.46,0,.1], knR: [-.9,0,0] };
const dive = { ...kick, chest: [-.5,0,0], hipR: [1.04,0,.08], hipL: [.74,0,-.2], knL: [-2,0,0],
  shL: [-.82,0,-.86], shR: [-.75,0,.88], anR: [-.1,0,0] };
const jab = { ...P.guard, waist: [0,-.52,0], shL: [1.56,0,.08], elL: [.04,0,0], shR: [.42,0,.31], elR: [1.82,0,0] };
const upper = { ...knee, chest: [-.33,.4,0], waist: [0,.48,0], shR: [2.45,0,.06], elR: [.55,0,0], shL: [-.7,0,-.4] };
const tornado = { ...kick, hipR: [1.62,0,.91], hipL: [1.19,0,-.93], knL: [-.36,0,0], shR: [.6,0,1.25] };

// Normalised time is shared with the hit and sound cues in moves.ts.
export function combat(move: Move, kind: ReturnType<typeof Robot3D>['kind'], u: number, reduced: boolean) {
  const phase = (a: number, b: number) => ease(seg(u,a,b));
  const arc = (a: number, b: number) => Math.sin(Math.PI * seg(u,a,b));
  let pose: Record<string, number[]> = P.land;
  let yaw = 0, pitch = 0, roll = 0, height = 0, reach = 3.1;
  let advance = phase(0,.33) * (1 - phase(.74,1));
  let joint = 'anR';
  switch (move) {
    case 'high':
      yaw = -.94 * phase(0,.26) + 1.63 * phase(.26,.66) - .69 * phase(.66,1);
      pose = u < .31 ? wind : u < .72 ? kick : P.land;
      break;
    case 'axe':
      joint = u < .38 ? 'knL' : 'anR';
      height = 2.25 * arc(.04,.71);
      pitch = -TAU * phase(.26,.61);
      pose = u < .32 ? knee : u < .5 ? P.tuck : u < .62 ? kick : u < .73 ? dive : P.land;
      break;
    case 'dive':
      pitch = -TAU * phase(.08,.49);
      height = 4.1 * arc(0,.71);
      advance = phase(.26,.67) * (1 - phase(.78,1));
      reach = 2.45;
      pose = u < .4 ? P.tuck : u < .72 ? dive : u < .88 ? P.land : P.victory;
      break;
    case 'rush':
      advance = phase(0,.18) * (1 - phase(.76,1));
      height = 1.55 * arc(.49,.87);
      joint = u < .25 ? 'wrL' : 'wrR';
      pose = u < .09 ? P.guard : u < .25 ? jab : u < .4 ? P.thrust : u < .52 ? P.land : u < .82 ? upper : P.land;
      reach = 2.75 + .25 * Math.cos(u * TAU * 5);
      break;
    case 'spin':
      height = 1.56 * arc(.08,.84);
      roll = -.92 * arc(.12,.79);
      yaw = TAU * 2 * seg(u,.14,.76);
      pose = u < .17 ? wind : u < .78 ? tornado : P.land;
      break;
    case 'weapon':
      joint = 'weapon';
      if (kind === 'saber') {
        height = 1.9 * arc(.03,.68);
        yaw = TAU * phase(.08,.54);
        pose = u < .36 ? P.saberUp : u < .58 ? P.saberDown : P.saberSide;
      } else if (kind === 'hammer') {
        pose = u < .48 ? heavyUp : heavyDown;
        height = 1.35*arc(.08,.69);
      } else if (kind === 'lance' || kind === 'drill') {
        const stab = Math.cos((u - .5) * TAU * 5.2);
        reach = kind === 'lance' ? 4.2 - stab : 3.06;
        pose = kind === 'drill' || stab > -.32 ? P.thrust : P.guard;
        roll = kind === 'drill' ? TAU * phase(.13,.73) : 0;
      } else {
        advance = 0;
        pose = kind === 'cross' ? { ...P.aim, shL: [1.64,0,.46], elL: [.03,0,0] } : P.aim;
        pitch = -.24 * Math.abs(Math.sin(u * TAU * 3));
      }
      break;
  }
  const scale = reduced ? .28 : 1;
  return { pose, joint, reach, advance, height: height * scale,
    yaw: reduced ? 0 : yaw, pitch: reduced ? 0 : pitch, roll: roll * scale };
}

const heavyUp = {...P.saberUp,shR:[2.5,0,.38],elR:[1.12,0,0],shL:[2.4,0,-.38],elL:[1.16,0,0]};
const heavyDown = {...P.saberDown,shR:[1.2,0,.38],elR:[.14,0,0],shL:[1.17,0,-.38],elL:[.17,0,0],chest:[.38,0,0]};
const heavySweep = {...P.saberSide,shL:[1.8,.12,-.75],elL:[.4,0,0],waist:[.15,.92,0]};
const low = {...P.saberSide,hipL:[.5,0,-.2],knL:[-.85,0,0],waist:[.23,-.4,0]};
const poses = {...P,jab,upper,tornado,dive,heavyUp,heavyDown,heavySweep,low};

export function directCombat(height: Height, move: Technique, u: number, reach: number, elevation: number, reduced: boolean) {
  const contact = move.hits[0]/move.duration;
  const recovery = move.hits[move.hits.length-1]/move.duration;
  const [wind,hit,rest] = move.keys.map(key => poses[key] as Record<string,number[]>);
  const blend = u <= contact ? ease(seg(u,contact*.24,contact)) : ease(seg(u,recovery+.06,1));
  const start = u <= contact ? wind : hit;
  const end = u <= contact ? hit : rest;
  const pose = Object.fromEntries(Object.keys(P.idle).map(joint => {
    const base = (P.idle as Record<string,number[]>)[joint] ?? [0,0,0];
    const a = start[joint] ?? base, b = end[joint] ?? base;
    return [joint,a.map((value,axis) => lerp(value,b[axis],blend))];
  }));
  pose.chest[0] -= elevation*.22;
  pose.shR[0] += elevation*.31;
  const jumping = move.root === 'hop' || move.root === 'flip';
  const arc = Math.sin(Math.PI*u);
  return {
    pose, joint:move.move === 'spin' ? 'anR' : 'weapon', reach:reach-(height === 'low' ? .32 : 0),
    advance:0, height:jumping ? arc*(reduced ? .65 : height === 'high' ? 2.7 : 1.8) : 0,
    yaw:reduced ? 0 : move.root === 'spin' ? TAU*ease(seg(u,.12,.87)) : .38*arc,
    pitch:!reduced && move.root === 'flip' ? -TAU*ease(seg(u,.08,.86)) : 0, roll:0,
  };
}
