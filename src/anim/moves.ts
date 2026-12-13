import { lance, poses, type Pose } from './poses';
import type { Motion } from './tween';
import type { Robot } from '../game/parts';

export const attacks = [
  { sound: 'slash', label: 'ズバッ！', hit: 370, windup: poses.saberUp, strike: poses.saberDown },
  { sound: 'thrust', label: 'ズキューン！', hit: 340, windup: { torso: { r: 9 }, root: { dx: 18 } }, strike: lance },
  { sound: 'drill', label: 'ギュイーン！', hit: 410, windup: poses.drill, strike: { ...poses.drill, root: { dx: -65 } } },
  { sound: 'cannon', label: 'ドドドン！', hit: 420, windup: poses.cannon, strike: { ...poses.cannon, root: { dx: 17 } } },
] as const;

export const attackDuration = 780;
export const beamDuration = 980;
export const chargeDuration = 1400;
export const autoFireDelay = 2300;

export function attackMotion(weapon: number): Motion {
  const attack = attacks[weapon] ?? attacks[0];
  return { duration: attackDuration, frames: [
    { at: 0, pose: {} },
    { at: 170, pose: attack.windup },
    { at: attack.hit - 120, pose: attack.strike },
    { at: attack.hit + 90, pose: attack.strike },
    { at: attackDuration, pose: {} },
  ] };
}

export function specialMotion(weapon: number, firing: boolean): Motion {
  const pose = weapon === 3 ? poses.burst : poses.cross;
  return firing
    ? { duration: beamDuration, frames: [{ at: 0, pose }, { at: 180, pose: { ...pose, root: { dx: 18 } } },
        { at: 360, pose }, { at: beamDuration, pose: {} }] }
    : { duration: 250, frames: [{ at: 0, pose: {} }, { at: 250, pose }] };
}

export function launchMotion(weapon: number): Motion {
  const pose: Pose = [poses.finsaber, lance, poses.findrill, poses.fincannon][weapon] ?? poses.finsaber;
  return { duration: 650, frames: [{ at: 0, pose: {} }, { at: 260, pose }, { at: 470, pose }, { at: 650, pose: {} }] };
}

export function specialName({ weapon, head, wing }: Robot) {
  if (weapon === 0 && head === 1) return 'シンカちょうとっきゅうぎり！';
  if (head === 2 && weapon === 1) return 'ウルトラきょだいかこうせん！';
  if (wing === 2) return 'レインボー・ファンネルこうせん！';
  return weapon === 3 ? 'カイザー・フルバースト！' : 'カイザー・クロスこうせん！';
}
