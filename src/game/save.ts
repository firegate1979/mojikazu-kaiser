import { kana, starterKana, type Profile } from '../learning/curriculum';

export const parts = {
  head: ['Vブレード','超特急ヘッド','ウルトラホーン','ツインバイザー'],
  wing: ['ジェット翼','プラズマウイング','5＋2 ファンネル','超特急ブースター'],
  weapon: ['ビームサーベル','カイザーランス','ドリルブレイカー','連結キャノン'],
  shield: ['イージス盾','トレインバンパー盾','ビームシールド','スターガード'],
  color: ['トリコロールブルー','シンカエメラルド','クリムゾンレッド','ドクターゴールド','ウルトラシルバー','シャドウブラック'],
} as const;
export type Category = keyof typeof parts;
export const categories = Object.keys(parts) as Category[];
export type Robot = Record<Category, number> & { emblem: string };
export const cards = [
  ['🤖','モジカズ・カイザー','コアの光で へんしんする、きみの ロボ！'],
  ['🚄','シンカトレイン','もじの 車両を つないで、しゅっぱつ！'],
  ['👾','モヤモン','もやもやの けむりを だす、さみしがりや。'],
  ['🛸','ピコット','ロボきちで ミッションを あんないするよ。'],
  ['🦕','キラゴン','きらきらの コアを あつめるのが だいすき。'],
  ['🚅','ゴールドライナー','金の コアを はこぶ 超特急。'],
  ['🐲','フワドラ','光を あびると、ふわふわの 雲に なるよ。'],
  ['🦸','ウルトラカイザー','にじの 光線で まちを まもるよ。'],
] as const;

export type Save = Profile & {
  sound: boolean; voice: boolean; bgm: number; se: number;
  limit: 3 | 5 | 0; day: string; stamps: number; plays: number;
  energy: number; owned: string[]; robot: Robot; cardCount: number;
};
export const saveKey = 'mojikazu-kaiser:1';
const partKey = (category: Category, index: number) => `${category}:${index}`;
export const initialRobot: Robot = { head: 0, wing: 0, weapon: 0, shield: 0, color: 0, emblem: '★' };
const initialOwned = categories.flatMap(category => [0, 1].map(index => partKey(category, index)));
const rewards = [2, 3, 4, 5].flatMap(index =>
  categories.filter(category => index < parts[category].length).map(category => partKey(category, index)));

export function dayKey(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].join('-');
}
export function newSave(): Save {
  return {
    name: '', known: [...starterKana], focus: 'patrol', numbers: {}, read: {}, trace: {},
    sound: true, voice: true, bgm: 0.35, se: 0.7, limit: 3, day: dayKey(), stamps: 0,
    plays: 0, energy: 0, owned: [...initialOwned], robot: { ...initialRobot }, cardCount: 1,
  };
}
export function sanitizeName(name: string) {
  return [...name.normalize('NFC')].filter(char => /^[ぁ-ゖ]$/.test(char)).slice(0, 12).join('');
}
export function withToday(save: Save, day = dayKey()): Save {
  return save.day === day ? save : { ...save, day, stamps: 0 };
}
export function readSave(storage: Pick<Storage, 'getItem'> = localStorage): Save {
  try {
    const value = JSON.parse(storage.getItem(saveKey) ?? 'null') as Partial<Save> | null;
    if (!value) return newSave();
    const defaults = newSave();
    const robot = { ...defaults.robot, ...value.robot };
    const name = sanitizeName(typeof value.name === 'string' ? value.name : '');
    const owned = [...new Set([...initialOwned, ...(Array.isArray(value.owned) ? value.owned.filter(key => rewards.includes(key)) : [])])];
    for (const category of categories) {
      if (!owned.includes(partKey(category, robot[category]))) robot[category] = 0;
    }
    if (!emblems(name).includes(robot.emblem)) robot.emblem = '★';
    return withToday({
      ...defaults, ...value, name, robot, owned,
      known: Array.isArray(value.known) ? value.known.filter(char => kana.includes(char)) : defaults.known,
      numbers: value.numbers ?? {}, read: value.read ?? {}, trace: value.trace ?? {},
    });
  } catch {
    return newSave();
  }
}
export function persist(save: Save, storage: Pick<Storage, 'setItem'> = localStorage) {
  try { storage.setItem(saveKey, JSON.stringify(save)); } catch { /* Play remains available in memory. */ }
}
export const owns = (save: Save, category: Category, index: number) =>
  save.owned.includes(partKey(category, index));
export function emblems(name: string) {
  return [...new Set(['★', ...Array.from({ length: 11 }, (_, index) => String(index)), ...name.slice(0, 1)])];
}
export function updateName(save: Save, raw: string): Save {
  const name = sanitizeName(raw);
  const emblem = emblems(name).includes(save.robot.emblem) ? save.robot.emblem : '★';
  return { ...save, name, robot: { ...save.robot, emblem } };
}

export function completeMission(previous: Save, energy: number, patrol: boolean) {
  const save = withToday(previous);
  const total = save.energy + energy;
  const owned = [...new Set([...save.owned, ...rewards.slice(0, Math.floor(total / 6))])];
  const newParts = owned.filter(key => !save.owned.includes(key)).map(key => {
    const [slot, position] = key.split(':');
    const category = slot as Category;
    const index = Number(position);
    return { category, index, name: parts[category][index] };
  });
  const cardCount = Math.min(cards.length, save.cardCount + 1);
  return {
    save: { ...save, energy: total, owned, cardCount, plays: save.plays + 1,
      stamps: save.stamps + Number(patrol) },
    newParts,
    card: cardCount > save.cardCount ? cards[cardCount - 1][1] : null,
  };
}
