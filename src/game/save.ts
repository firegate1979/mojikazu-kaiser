import { kana, starterKana, type Profile } from '../learning/curriculum';

import { drawCapsule, type PartStars, type SetPity } from './gacha';
import { categories, partCatalog, partKey, type Category, type Robot } from './parts';
import { recommendedSet, sets, type Series } from './sets';
export { parts, type Category, type Robot } from './parts';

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
  eyeBreak: boolean; featured?: Series['id']; stampDays: number; setPity: SetPity;
  energy: number; capsuleGauge: number; duplicateStreak: number;
  stars: Record<string, PartStars>; reducedFx: boolean; owned: string[]; robot: Robot; cardCount: number;
};
export const saveKey = 'mojikazu-kaiser:3';
export const phase2SaveKey = 'mojikazu-kaiser:2';
export const legacySaveKey = 'mojikazu-kaiser:1';
export const initialRobot: Robot = { head: 0, wing: 0, weapon: 0, shield: 0, color: 0, emblem: '★' };
const initialOwned = categories.flatMap(category => [0, 1].map(index => partKey(category, index)));
const validParts = new Set(partCatalog.map(part => part.key));

const nonnegativeInt = (n?: number) => Number.isFinite(n) ? Math.max(0, Math.floor(n!)) : 0;

export function dayKey(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].join('-');
}
export function newSave(): Save {
  return {
    name: '', known: [...starterKana], focus: 'patrol', numbers: {}, read: {}, trace: {},
    sound: true, voice: true, bgm: 0.35, se: 0.7, limit: 3, day: dayKey(), stamps: 0,
    eyeBreak: true, stampDays: 0, setPity: {}, plays: 0, energy: 0, capsuleGauge: 0, duplicateStreak: 0, stars: {}, reducedFx: false, owned: [...initialOwned], robot: { ...initialRobot }, cardCount: 1,
  };
}
export function sanitizeName(name: string) {
  return [...name.normalize('NFC')].filter(char => /^[ぁ-ゖ]$/.test(char)).slice(0, 12).join('');
}
export function withToday(save: Save, day = dayKey()): Save {
  return save.day === day ? save : { ...save, day, stamps: 0, featured: undefined };
}
export function readSave(storage: Pick<Storage, 'getItem'> = localStorage): Save {
  try {
    const current = storage.getItem(saveKey) ?? storage.getItem(phase2SaveKey);
    const value = JSON.parse(current ?? storage.getItem(legacySaveKey) ?? 'null') as Partial<Save> | null;
    if (!value) return newSave();
    const defaults = newSave();
    const robot = { ...defaults.robot, ...value.robot };
    const name = sanitizeName(typeof value.name === 'string' ? value.name : '');
    const owned = [...new Set([...initialOwned, ...(Array.isArray(value.owned) ? value.owned.filter(key => validParts.has(key)) : [])])];
    for (const category of categories) {
      if (!owned.includes(partKey(category, robot[category]))) robot[category] = 0;
    }
    if (!emblems(name).includes(robot.emblem)) robot.emblem = '★';
    return withToday({
      ...defaults, ...value, name, robot, owned,
      capsuleGauge: current ? nonnegativeInt(value.capsuleGauge) : nonnegativeInt(value.energy) % 8,
      eyeBreak: value.eyeBreak !== false,
      stampDays: nonnegativeInt(value.stampDays),
      setPity: Object.fromEntries(sets.map(series => [series.id, Math.min(5, nonnegativeInt(value.setPity?.[series.id]))])),
      duplicateStreak: Math.min(4, nonnegativeInt(value.duplicateStreak)),
      stars: Object.fromEntries(owned.map(key => [key, Math.max(1, Math.min(4, nonnegativeInt(value.stars?.[key]))) as PartStars])),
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

export const dailyLimitReached = (save: Save, day = dayKey()) =>
  save.limit !== 0 && withToday(save, day).stamps >= save.limit;

export const partStars = (save: Save, category: Category, index: number) =>
  save.stars[partKey(category, index)] ?? 1;

export const equippedStars = (save: Save) =>
  Math.max(...categories.map(category => partStars(save, category, save.robot[category])));

export function tomorrowKey(now = new Date()) {
  return dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
}

export const todaySeries = (save: Save, day = dayKey()) =>
  (day === save.day ? sets.find(series => series.id === save.featured) : undefined) ?? recommendedSet(save.owned, day);

export function completeMission(previous: Save, energy: number, random = Math.random, day = dayKey()) {
  const save = withToday(previous, day);
  const featured = todaySeries(save, day);
  const fullMovie = save.stamps === 0;
  const stampDays = save.stampDays + Number(fullMovie);
  const gauge = save.capsuleGauge + energy;
  const bonus = gauge >= 8;
  const kinds = [
    'standard', ...(bonus ? ['standard'] as const : []),
    ...(fullMovie ? ['express'] as const : []),
    ...(fullMovie && stampDays % 7 === 0 ? ['legend'] as const : []),
  ] as const;
  const drops = [];
  let inventory = save;
  for (const kind of kinds) {
    const result = drawCapsule(inventory, random, kind, featured);
    inventory = { ...inventory, ...result.inventory };
    drops.push(result.drop);
  }
  const cardCount = Math.min(cards.length, save.cardCount + 1);
  return {
    save: { ...inventory, featured: featured.id, energy: save.energy + energy,
      capsuleGauge: gauge - (bonus ? 8 : 0), cardCount, plays: save.plays + 1, stamps: save.stamps + 1, stampDays },
    fullMovie, drops, ownedBefore: save.owned,
    card: cardCount > save.cardCount ? cards[cardCount - 1][1] : null,
  };
}
