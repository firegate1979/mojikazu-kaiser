import { awakenedSet, type Series } from '../game/sets';
import { lance, poses, type Pose } from './poses';
import type { Motion } from './tween';
import type { Robot } from '../game/parts';

export const attacks = [
  { sound: 'slash', label: 'ズバッ！', hit: 370, windup: poses.saberUp, strike: poses.saberDown },
  { sound: 'thrust', label: 'ズキューン！', hit: 340, windup: { torso: { r: 9 }, root: { dx: 18 } }, strike: lance },
  { sound: 'drill', label: 'ギュイーン！', hit: 410, windup: poses.drill, strike: { ...poses.drill, root: { dx: -65 } } },
  { sound: 'cannon', label: 'ドドドン！', hit: 420, windup: poses.cannon, strike: { ...poses.cannon, root: { dx: 17 } } },
] as const;

export const attackFor = (weapon: number) => attacks[[0, 1, 2, 3, 3, 0, 3, 1][weapon] ?? 0];
export const isCannon = (weapon: number) => attackFor(weapon).sound === 'cannon';

export const attackDuration = 780;
export const beamDuration = 980;
export const chargeDuration = 1400;
export const autoFireDelay = 2300;

export function attackMotion(weapon: number): Motion {
  const attack = attackFor(weapon);
  return { duration: attackDuration, frames: [
    { at: 0, pose: {} },
    { at: 170, pose: attack.windup },
    { at: attack.hit - 120, pose: attack.strike },
    { at: attack.hit + 90, pose: attack.strike },
    { at: attackDuration, pose: {} },
  ] };
}

const awakeningPoses: Record<Series['id'], { windup: Pose; strike: Pose }> = {
  liner: { windup: poses.saberUp, strike: poses.saberDown },
  rising: { windup: poses.air, strike: { ...poses.air, legR: { r: 44, dy: -18 }, shinR: { r: -22 }, torso: { r: 10 } } },
  zenith: { windup: poses.burst, strike: { ...poses.burst, wingR: { r: -30 }, wingL: { r: 30 } } },
  plasma: { windup: poses.cross, strike: { ...poses.cross, root: { s: 1.08, dy: -7 } } },
};
export function specialMotion(weapon: number, firing: boolean, series?: Series): Motion {
  const awake = series && awakeningPoses[series.id];
  const pose = awake?.windup ?? (isCannon(weapon) ? poses.burst : poses.cross);
  const strike: Pose = awake?.strike ?? pose;
  return firing
    ? { duration: beamDuration, frames: [{ at: 0, pose }, { at: 180, pose: { ...strike, root: { dx: 18, ...strike.root } } },
        { at: 360, pose: strike }, { at: beamDuration, pose: {} }] }
    : { duration: 250, frames: [{ at: 0, pose: {} }, { at: 250, pose }] };
}

export function heroPose(weapon: number): Pose {
  return [
    poses.finsaber, { ...lance, root: { dx: 9 } }, poses.findrill, poses.fincannon,
    { ...poses.fincannon, foreR: { r: -22 }, head: { r: -7 } },
    { ...poses.finsaber, armR: { r: 120 }, legR: { r: -7 } },
    { ...poses.burst, armR: { r: 92 }, weapon: { r: -145 } },
    { ...poses.cross, head: { r: 7 }, armL: { r: 23 } },
  ][weapon] ?? poses.finsaber;
}

export function launchMotion(weapon: number): Motion {
  const pose = heroPose(weapon);
  return { duration: 650, frames: [{ at: 0, pose: {} }, { at: 260, pose }, { at: 470, pose }, { at: 650, pose: {} }] };
}

export function specialName(robot: Robot) {
  const awakened = awakenedSet(robot);
  if (awakened) return awakened.move;
  const { weapon, head, wing } = robot;
  if (weapon === 0 && head === 1) return 'シンカちょうとっきゅうぎり！';
  if (head === 2 && weapon === 1) return 'ウルトラきょだいかこうせん！';
  if (wing === 2) return 'レインボー・ファンネルこうせん！';
  return isCannon(weapon) ? 'カイザー・フルバースト！' : 'カイザー・クロスこうせん！';
}
