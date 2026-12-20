// Catalog indices are save IDs. Never reorder or reuse an existing index.
export const parts = {
  head: ['Vブレード','超特急ヘッド','ウルトラホーン','ツインバイザー','ゼニスクラウン','超特急ノーズヘッド','ライジングアイヘッド','ゼニスVアンテナ','プラズマトサカヘッド','こもれびヘルム','マンタゴーグル','ひのとりヘルム','つきのうさぎヘルム'],
  wing: ['ジェット翼','プラズマウイング','5＋2 ファンネル','超特急ブースター','ゼニスウイング','パンタグラフウイング','ジャンプブースター翼','エンジェルウイング','カラータイマー翼','リーフウイング','マンタセイル','ほのおのはね','つきのはごろも'],
  weapon: ['ビームサーベル','カイザーランス','ドリルブレイカー','連結キャノン','レールキャノン','ライジングブレイド','ツインバスター砲','プラズマクロスハンド','わかばのつるぎ','しおさいランス','たいようドリル','ほしぞらキャノン','カイザーハンマー','サンダーアックス'],
  shield: ['イージス盾','トレインバンパー盾','ビームシールド','スターガード','クリスタルシールド','ホームドアシールド','ベルトコアシールド','ゼニスシールド','ウルトラバリア盾','どんぐりガード','しんかいシェル','おひさまガード','みかづきシールド'],
  color: ['トリコロールブルー','シンカエメラルド','クリムゾンレッド','ドクターゴールド','ウルトラシルバー','シャドウブラック','レジェンドオーロラ','ももいろパール','ラグーンミント','ゆうやけカッパー','ほしぞらブルー'],
  shoulder: ['ラインショルダー','つばめショルダー','きかんしゃホイール','アンモナイトパッド','ほのおショルダー','すいせいショルダー'],
  aura: ['ひかりのコア','そよかぜリング','こもれびのわ','うみのあわ','ひのこのわ','ほしのきどう'],
  nose: ['ひかりノーズ','くじらノーズ','とんがりノーズ','きかんしゃノーズ','はやぶさノーズ','ロケットノーズ'],
  livery: ['いろあわせライン','なのはなチェック','うみのウェーブ','きょうりゅうのあしあと','ほのおのつばさ','よぞらのながれぼし'],
} as const;
export type Category = keyof typeof parts;
export const categories = Object.keys(parts) as Category[];
const coreSlots = ['head','wing','weapon','shield','color'] as const;
export const styleSlots = ['shoulder','aura','nose','livery'] as const;
export type Robot = Record<typeof coreSlots[number], number> & Partial<Record<typeof styleSlots[number], number>> & {
  emblem: string;
  /** Renderer-only projection. The inventory remains the sole source of star levels. */
  shine?: Partial<Record<Category, number>>;
};

export type Rarity = 'silver' | 'gold' | 'rainbow';
export const partKey = (category: Category, index = 0) => `${category}:${index}`;
function rarity(category: Category, index: number): Rarity {
  if (category === 'weapon' && index >= 12) return index === 12 ? 'gold' : 'rainbow';
  const start = { head:9, wing:9, weapon:8, shield:9, color:7, shoulder:2, aura:2, nose:2, livery:2 }[category];
  if (index >= start) return (['silver','gold','gold','rainbow'] as const)[index-start];
  if (index >= 5 && (category === 'wing' || category === 'shield') || index === 5 && category === 'weapon') return 'gold';
  return index >= 4 ? 'rainbow' : index === 3 ? 'gold' : 'silver';
}
export const partCatalog = categories.flatMap(category => parts[category].map((name, index) => ({
  key: partKey(category, index), category, index, name,
  rarity: rarity(category, index),
})));
export type Part = typeof partCatalog[number];

export const liveryPaint=[
  ['#c9e8ff','#fffad9'], ['#107568','#ffed5d'], ['#1255b4','#8bf7ff'],
  ['#247535','#d4ff72'], ['#cd293e','#ffce3b'], ['#352478','#fde77e'],
];

export const paint = [
  ['#2e74ee','#effaff','#fb4d62'],
  ['#0fc497','#e1fff0','#ffc550'],
  ['#e84754','#ffd5d9','#ff9763'],
  ['#e7a72c','#fff1b9','#6a7cff'],
  ['#839fc4','#f4faff','#35dff9'],
  ['#4b4a69','#bcb8db','#ed87fc'],
  ['#8a6efc','#e3ffef','#ffad70'],
  ['#ff71aa','#fff0ee','#48d3ef'],
  ['#16a7b4','#dbfff6','#b7ee52'],
  ['#ed763d','#ffe4a3','#7450d3'],
  ['#383080','#c3ccff','#49f5ea'],
];

export function loadoutKey(robot: Robot) {
  const key = [...coreSlots.map(slot => robot[slot]), robot.emblem];
  if (styleSlots.some(slot => robot[slot])) key.push(...styleSlots.map(slot => robot[slot] ?? 0));
  return key.join('/');
}

export const luster = (robot: Robot, slot: Category) => Math.min(4, Math.max(1, robot.shine?.[slot] ?? 1));
export const visualKey = (robot: Robot) => loadoutKey(robot) + ':' + categories.map(slot => luster(robot, slot)).join('.');

// Derive only equipped items. No stale global look can bleed across pilots on switch/reset.
export function robotLook({robot, stars}: { robot: Robot; stars: Record<string, number> }): Robot {
  const shine: Robot['shine'] = {};
  for (const slot of categories) {
    const level = stars[partKey(slot, robot[slot])] ?? 1;
    if (level > 1) shine[slot] = Math.min(4,level);
  }
  return Object.keys(shine).length ? { ...robot, shine } : robot;
}
