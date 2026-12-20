import { awakenedSet } from '../game/sets';
import type { Robot } from '../game/parts';

export const combos = ['high', 'axe', 'dive', 'rush', 'spin', 'weapon'] as const;
export type Move = typeof combos[number];
export const missionMoves: Move[] = ['rush', 'high', 'weapon', 'dive', 'spin'];
const martial = {
  high: { label: '⚡ ハイキック！', effect: 'hikick', sound: 'kick', hit: 390, hits: [390] },
  axe: { label: '🦵 にだんキック！', effect: 'axe', sound: 'kick', hit: 490, hits: [190,490] },
  dive: { label: '🔥 フライングキック！', effect: 'rider', sound: 'boost', hit: 510, hits: [510] },
  rush: { label: '👊 ライジングアッパー！', effect: 'rush', sound: 'punch', hit: 470, hits: [150,275,470] },
  spin: { label: '🌪️ たつまきキック！', effect: 'spin', sound: 'spin', hit: 455, hits: [235,455] },
} as const;
const names = ['かいてんぎり', 'れんぞくランス', 'ドリルとっしん', 'れんけつほう', 'レールキャノン',
  'ライジングぎり', 'ツインバスター', 'クロスハンド', 'わかばぎり', 'しおさいランス', 'たいようスピン', 'ほしぞらビーム','カイザーハンマー', 'サンダーアックス'];
const sounds = ['slash','thrust','drill','cannon','cannon','slash','cannon','thrust','slash','thrust','drill','cannon','heavy','heavy'] as const;
export const attacks = sounds.map((sound, i) => ({
  sound, effect: 'weapon' as const, weapon: i, label: names[i] + '！', hit: 390,
  hits: sound === 'drill' ? [280,350,390,480,550] : sound === 'thrust' ? [240,390,540] : [390,510],
}));
export const attackFor = (weapon: number, move: Move = 'weapon') => move === 'weapon' ? attacks[weapon] : martial[move];
export const isCannon = (weapon: number) => sounds[weapon] === 'cannon';

export const attackDuration = 780;
export const beamDuration = 980;
export const chargeDuration = 1400;
export const autoFireDelay = 2300;

export function specialName(robot: Robot) {
  const awakened = awakenedSet(robot);
  if (awakened) return awakened.move;
  const { weapon, head, wing } = robot;
  if (weapon === 12 || weapon === 13) return attacks[weapon].label;
  if (weapon === 0 && head === 1) return 'シンカちょうとっきゅうぎり！';
  if (head === 2 && weapon === 1) return 'ウルトラきょだいかこうせん！';
  if (wing === 2) return 'レインボー・ファンネルこうせん！';
  return isCannon(weapon) ? 'カイザー・フルバースト！' : 'カイザー・クロスこうせん！';
}
