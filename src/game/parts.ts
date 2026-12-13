export const parts = {
  head: ['Vブレード','超特急ヘッド','ウルトラホーン','ツインバイザー','ゼニスクラウン'],
  wing: ['ジェット翼','プラズマウイング','5＋2 ファンネル','超特急ブースター','ゼニスウイング'],
  weapon: ['ビームサーベル','カイザーランス','ドリルブレイカー','連結キャノン'],
  shield: ['イージス盾','トレインバンパー盾','ビームシールド','スターガード','ゼニスシールド'],
  color: ['トリコロールブルー','シンカエメラルド','クリムゾンレッド','ドクターゴールド','ウルトラシルバー','シャドウブラック'],
} as const;
export type Category = keyof typeof parts;
export const categories = Object.keys(parts) as Category[];
export type Robot = Record<Category, number> & { emblem: string };

export type Rarity = 'silver' | 'gold' | 'rainbow';
export const partKey = (category: Category, index: number) => `${category}:${index}`;
export const partCatalog = categories.flatMap(category => parts[category].map((name, index) => ({
  key: partKey(category, index), category, index, name,
  rarity: (index >= 4 ? 'rainbow' : index === 3 ? 'gold' : 'silver') as Rarity,
})));
export type Part = typeof partCatalog[number];
