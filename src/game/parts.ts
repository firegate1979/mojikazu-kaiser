export const parts = {
  head: ['Vブレード','超特急ヘッド','ウルトラホーン','ツインバイザー','ゼニスクラウン','超特急ノーズヘッド','ライジングアイヘッド','ゼニスVアンテナ','プラズマトサカヘッド'],
  wing: ['ジェット翼','プラズマウイング','5＋2 ファンネル','超特急ブースター','ゼニスウイング','パンタグラフウイング','ジャンプブースター翼','エンジェルウイング','カラータイマー翼'],
  weapon: ['ビームサーベル','カイザーランス','ドリルブレイカー','連結キャノン','レールキャノン','ライジングブレイド','ツインバスター砲','プラズマクロスハンド'],
  shield: ['イージス盾','トレインバンパー盾','ビームシールド','スターガード','クリスタルシールド','ホームドアシールド','ベルトコアシールド','ゼニスシールド','ウルトラバリア盾'],
  color: ['トリコロールブルー','シンカエメラルド','クリムゾンレッド','ドクターゴールド','ウルトラシルバー','シャドウブラック','レジェンドオーロラ'],
} as const;
export type Category = keyof typeof parts;
export const categories = Object.keys(parts) as Category[];
export type Robot = Record<Category, number> & { emblem: string };

export type Rarity = 'silver' | 'gold' | 'rainbow';
export const partKey = (category: Category, index: number) => `${category}:${index}`;
export const partCatalog = categories.flatMap(category => parts[category].map((name, index) => ({
  key: partKey(category, index), category, index, name,
  rarity: (index >= 5 && (category === 'wing' || category === 'shield') ? 'gold' : index === 5 && category === 'weapon' ? 'gold' : index >= 4 ? 'rainbow' : index === 3 ? 'gold' : 'silver') as Rarity,
})));
export type Part = typeof partCatalog[number];

export const paint = [
  ['#2e74ee','#effaff','#fb4d62'],
  ['#0fc497','#e1fff0','#ffc550'],
  ['#e84754','#ffd5d9','#ff9763'],
  ['#e7a72c','#fff1b9','#6a7cff'],
  ['#839fc4','#f4faff','#35dff9'],
  ['#4b4a69','#bcb8db','#ed87fc'],
  ['#8a6efc','#e3ffef','#ffad70'],
];

export const loadoutKey = (robot: Robot) => [...categories.map(slot => robot[slot]), robot.emblem].join('/');
