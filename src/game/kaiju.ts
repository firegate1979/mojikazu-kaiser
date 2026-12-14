export type Rig = 'biped' | 'wyvern' | 'quad' | 'mecha' | 'cosmic';
export type Element = 'magma' | 'ice' | 'thunder' | 'metal' | 'cosmic' | 'mist' | 'aqua' | 'leaf' | 'rock' | 'dark';

// Impact times are seconds from the start of the animation, including wind-up.
const moves = {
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
export const attacks = moves;
export const ground = (id: Attack) => ['tail', 'ring', 'spike', 'gravity'].includes(id);

export type KaijuSpec = {
  card: number;
  rig: Rig;
  element: Element;
  scale: number;
  form?: 'mid' | 'final';
  attacks: readonly [Attack, Attack];
  special: { label: string; form: 'beam' | 'orb'; charge: number };
};
function monster(card: number, rig: Rig, element: Element, label: string, scale = 1, form?: KaijuSpec['form']): KaijuSpec {
  return {
    card,
    rig,
    element,
    scale,
    form,
    attacks: pairs[rig],
    special: { label, form: rig === 'cosmic' || card === 8 ? 'orb' : 'beam', charge: 2 },
  };
}

// IDs are persisted in Save.collected, independent of the route order.
export const kaiju: Record<number, KaijuSpec> = Object.fromEntries(
  [
    monster(2, 'biped', 'mist', 'モヤモヤ・ブレス', 0.8),
    monster(8, 'quad', 'aqua', 'バブル・スプラッシュ', 0.84),
    monster(9, 'biped', 'leaf', 'フラワー・ビーム', 0.8),
    monster(10, 'cosmic', 'mist', 'グルグル・トルネード', 0.9, 'mid'),
    monster(11, 'biped', 'mist', '大王モヤモヤ・ギガブレス', 0.88, 'final'),
    monster(4, 'biped', 'ice', 'キラキラ・クリスタルビーム', 0.9),
    monster(13, 'quad', 'metal', 'ゴロゴロ・ローリング'),
    monster(14, 'wyvern', 'thunder', 'サンダー・ストームブレス'),
    monster(15, 'mecha', 'metal', 'マグネ・キャノン', 1, 'mid'),
    monster(16, 'mecha', 'dark', 'ダーク・カイザーキャノン', 1, 'final'),
    monster(6, 'wyvern', 'mist', 'クラウド・ブレス'),
    monster(18, 'quad', 'rock', 'ロック・ドラムバスター'),
    monster(19, 'biped', 'magma', 'マグマ・ギガブラスター', 0.88),
    monster(20, 'wyvern', 'dark', 'ソニック・ブレス', 1, 'mid'),
    monster(21, 'quad', 'rock', 'クリスタル・フリーズレーザー', 0.95, 'final'),
    monster(23, 'cosmic', 'cosmic', 'リング・スターショット', 0.8),
    monster(24, 'cosmic', 'cosmic', 'シューティングスター・ノヴァ', 0.85),
    monster(25, 'wyvern', 'ice', 'コメット・ブレス', 1, 'mid'),
    monster(26, 'cosmic', 'cosmic', 'ギャラクシー・ノヴァ', 1, 'final'),
  ].map((spec) => [spec.card, spec]),
);
export const kaijuFor = (card: number): KaijuSpec => kaiju[card] ?? kaiju[2];
