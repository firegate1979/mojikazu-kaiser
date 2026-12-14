export type Rig = 'biped' | 'wyvern' | 'quad' | 'mecha' | 'cosmic';
export type Element = 'magma' | 'ice' | 'thunder' | 'metal' | 'cosmic' | 'mist' | 'aqua' | 'leaf' | 'rock' | 'dark';

// Impact times are seconds from the start of the animation, including wind-up.
const moves = {
  smoke: { label: 'けむりだま！', impacts: [1.1, 1.38, 1.66] },
  king: { label: 'けむりだま ５れんしゃ！', impacts: [1, 1.2, 1.4, 1.6, 1.8] },
  bubble: { label: 'あわ ばくだん！', impacts: [1.4] },
  leaf: { label: 'はっぱ カッター！', impacts: [1, 1.28, 1.56] },
  flower: { label: 'あしあと はなばたけ！', impacts: [1.9] },
  tornado: { label: 'たつまき リング！', impacts: [1.55] },
  crystal: { label: 'けっしょうだま！', impacts: [1.1, 1.38, 1.66] },
  dango: { label: 'おだんご なげ！', impacts: [1.2, 1.5, 1.8] },
  rock: { label: 'いわ ころがし！', impacts: [1.6] },
  drum: { label: 'ドラム ショック！', impacts: [1.9] },
  sound: { label: 'おんぱ リング！', impacts: [1.55] },
  hoop: { label: 'わっか なげ！', impacts: [1.3, 1.65] },
  rain: { label: 'くしゃみ ながれぼし！', impacts: [1.1, 1.25, 1.4, 1.55, 1.7] },
  comet: { label: 'おそうじ リング！', impacts: [1.55] },
  fire: { label: 'かえんだま ３れんしゃ！', impacts: [1.1, 1.38, 1.66] },
  tail: { label: 'しっぽ ショックウェーブ！', impacts: [1.9] },
  ring: { label: 'でんげきリング！', impacts: [1.55] },
  claw: { label: 'きゅうこうか クロー！', impacts: [0.97] },
  tackle: { label: 'とっしん タックル！', impacts: [1.15] },
  spike: { label: 'つらら ドドドッ！', impacts: [1.7] },
  missile: { label: 'ホーミング ミサイル！', impacts: [1.45, 1.55, 1.65, 1.75, 1.85, 1.95] },
  arm: { label: 'ロケット アームパンチ！', impacts: [1.1] },
  star: { label: 'しゅんかんいどう ほしだま！', impacts: [1.2, 1.48, 1.76] },
  gravity: { label: 'グラビティ ハンド！', impacts: [1.65] },
};
export type Attack = keyof typeof moves;
const pairs: Record<Rig, readonly [Attack, Attack]> = {
  biped: ['fire', 'tail'],
  wyvern: ['ring', 'claw'],
  quad: ['tackle', 'spike'],
  mecha: ['missile', 'arm'],
  cosmic: ['star', 'gravity'],
};
const unique: Partial<Record<number, KaijuSpec['attacks']>> = {
  2: ['smoke', 'tail'],
  4: ['crystal', 'tail'],
  6: ['smoke', 'claw'],
  8: ['bubble', 'tackle'],
  9: ['leaf', 'flower'],
  10: ['tornado', 'star'],
  11: ['king', 'tail'],
  13: ['tackle', 'dango'],
  15: ['arm', 'missile'],
  18: ['rock', 'drum'],
  20: ['sound', 'claw'],
  23: ['hoop', 'star'],
  24: ['rain', 'star'],
  25: ['comet', 'claw'],
  32: ['arm', 'missile'],
};
export const attacks = moves;
export const ground = (id: Attack) =>
  ['flower', 'drum', 'sound', 'comet', 'tornado', 'tail', 'ring', 'spike', 'gravity'].includes(id);

export type KaijuSpec = {
  card: number;
  rig: Rig;
  element: Element;
  scale: number;
  form?: 'mid' | 'final';
  attacks: readonly [Attack, Attack];
  special: { label: string; form: 'beam' | 'orb'; charge: number };
};
function monster(
  card: number,
  rig: Rig,
  element: Element,
  label: string,
  scale = 1,
  form?: KaijuSpec['form'],
): KaijuSpec {
  return {
    card,
    rig,
    element,
    scale,
    form,
    attacks: unique[card] ?? pairs[rig],
    special: { label, form: rig === 'cosmic' || card === 8 ? 'orb' : 'beam', charge: 2 },
  };
}

// IDs are persisted in Save.collected, independent of the route order.
export const kaiju: Record<number, KaijuSpec> = Object.fromEntries(
  [
    monster(2, 'biped', 'mist', 'モヤモヤ・ブレス', 0.8),
    monster(8, 'quad', 'aqua', 'バブル・スプラッシュ', 0.84),
    monster(9, 'biped', 'leaf', 'フラワー・ビーム', 0.8),
    monster(10, 'cosmic', 'mist', 'グルグル・トルネード', 1, 'mid'),
    monster(11, 'biped', 'mist', '大王モヤモヤ・ギガブレス', 1, 'final'),
    monster(4, 'biped', 'ice', 'キラキラ・クリスタルビーム', 0.9),
    monster(13, 'quad', 'metal', 'ゴロゴロ・ローリング'),
    monster(14, 'wyvern', 'thunder', 'サンダー・ストームブレス'),
    monster(15, 'mecha', 'metal', 'マグネ・キャノン', 1, 'mid'),
    monster(16, 'mecha', 'dark', 'ダーク・カイザーキャノン', 1, 'final'),
    monster(6, 'wyvern', 'mist', 'クラウド・ブレス'),
    monster(18, 'quad', 'rock', 'ロック・ドラムバスター'),
    monster(19, 'biped', 'magma', 'マグマ・ギガブラスター', 0.88),
    monster(20, 'wyvern', 'dark', 'ソニック・ブレス', 1, 'mid'),
    monster(21, 'quad', 'rock', 'クリスタル・フリーズレーザー', 1, 'final'),
    monster(23, 'cosmic', 'cosmic', 'リング・スターショット', 0.8),
    monster(24, 'cosmic', 'cosmic', 'シューティングスター・ノヴァ', 0.85),
    monster(25, 'wyvern', 'ice', 'コメット・ブレス', 1, 'mid'),
    monster(26, 'cosmic', 'cosmic', 'ギャラクシー・ノヴァ', 1, 'final'),
    monster(32, 'mecha', 'dark', 'ダーク・ウイングブレイク', 1, 'final'),
  ].map((spec) => [spec.card, spec]),
);
export const kaijuFor = (card: number): KaijuSpec => kaiju[card] ?? kaiju[2];

type Palette = Record<'skin' | 'plate' | 'belly' | 'horn' | 'glow' | 'glow2' | 'eye' | 'beam' | 'beam2', string> & {
  rough: number;
  metal?: number;
};
export const EL: Record<Element, Palette> = {
  magma: {
    skin: '#6a2c1c',
    plate: '#2c1510',
    belly: '#f0b878',
    horn: '#fff0d0',
    glow: '#ff5a1f',
    glow2: '#ffc23a',
    eye: '#ffe14d',
    beam: '#ff6a1f',
    beam2: '#ffd27a',
    rough: 0.55,
  },
  thunder: {
    skin: '#2a5ad0',
    plate: '#ffd34d',
    belly: '#d6efff',
    horn: '#fff4b0',
    glow: '#55e8ff',
    glow2: '#fff35a',
    eye: '#fff35a',
    beam: '#4fe3ff',
    beam2: '#ffffff',
    rough: 0.4,
  },
  ice: {
    skin: '#d9ecfb',
    plate: '#5a88cc',
    belly: '#ffffff',
    horn: '#bff4ff',
    glow: '#6fe6ff',
    glow2: '#e6fbff',
    eye: '#18c8ff',
    beam: '#7fe8ff',
    beam2: '#ffffff',
    rough: 0.35,
  },
  dark: {
    skin: '#3d3866',
    plate: '#1a1828',
    belly: '#d8b25a',
    horn: '#ffd36b',
    glow: '#d14bff',
    glow2: '#ff4fa0',
    eye: '#ff3b7a',
    beam: '#c04bff',
    beam2: '#ffb0f0',
    rough: 0.3,
    metal: 0.6,
  },
  cosmic: {
    skin: '#2d1b66',
    plate: '#5d3bb8',
    belly: '#ffd36b',
    horn: '#ffd36b',
    glow: '#b98bff',
    glow2: '#7af7ff',
    eye: '#fff1a0',
    beam: '#ffd36b',
    beam2: '#c9a2ff',
    rough: 0.4,
  },

  metal: {
    skin: '#657889',
    plate: '#293b50',
    belly: '#ffc62e',
    horn: '#cedeee',
    glow: '#ff9629',
    glow2: '#ffe55a',
    eye: '#8affef',
    beam: '#ff9515',
    beam2: '#fff695',
    rough: 0.34,
    metal: 0.6,
  },
  mist: {
    skin: '#ac86e3',
    plate: '#634596',
    belly: '#f5def9',
    horn: '#fbe7ff',
    glow: '#d482ff',
    glow2: '#ffc1f4',
    eye: '#ffe048',
    beam: '#b662ff',
    beam2: '#ffdafa',
    rough: 0.68,
  },
  aqua: {
    skin: '#29bde5',
    plate: '#0876bb',
    belly: '#defffb',
    horn: '#adffff',
    glow: '#68fff2',
    glow2: '#6bdeff',
    eye: '#ffdf55',
    beam: '#00d5ff',
    beam2: '#d5ffff',
    rough: 0.26,
  },
  leaf: {
    skin: '#7abf48',
    plate: '#1e854e',
    belly: '#f8ffa5',
    horn: '#ff99ab',
    glow: '#ff678a',
    glow2: '#e2ff47',
    eye: '#ffe700',
    beam: '#a0fa35',
    beam2: '#ffacc9',
    rough: 0.56,
  },
  rock: {
    skin: '#965643',
    plate: '#543e41',
    belly: '#ecc88d',
    horn: '#ffe7b5',
    glow: '#6fe6ff',
    glow2: '#cdfaff',
    eye: '#ffc65f',
    beam: '#7fe8ff',
    beam2: '#ffffff',
    rough: 0.78,
  },
};
