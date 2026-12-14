import { cards } from '../game/routes';
import type { Category } from '../game/parts';

export const categoryNames = { head: 'あたま', wing: 'つばさ', weapon: 'ぶき', shield: 'たて', color: 'いろ', emblem: 'むね' };

// Save IDs and full spoken names stay unchanged.
export const shortParts: Record<Category, string[]> = {
  head: ['ブレード','とっきゅう','ホーン','バイザー','クラウン','ノーズ','アイ','アンテナ','トサカ'],
  wing: ['ジェット','プラズマ','ファンネル','ブースター','ゼニス','パンタ','ジャンプ','てんし','タイマー'],
  weapon: ['サーベル','ランス','ドリル','れんけつ','キャノン','ブレイド','バスター','クロス'],
  shield: ['イージス','バンパー','ビーム','スター','クリスタル','ドア','コア','ゼニス','バリア'],
  color: ['あお','みどり','あか','きん','ぎん','くろ','にじ'],
};
const nicknames: Record<number, string> = {
  0:'カイザー', 1:'トレイン', 5:'ライナー', 7:'ウルトラ', 11:'だいおう', 12:'ひかり',
  16:'ツインメカ', 17:'サンダー', 21:'ガタゴト', 22:'マグマ', 26:'ギャラクシ', 27:'ぎんが',
  28:'ゴールド', 29:'ライジング', 30:'ゼニス', 31:'プラズマ', 32:'ダーク',
};
export const cardName = (id: number) => nicknames[id] ?? cards[id][1];
