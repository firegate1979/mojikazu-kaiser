import { partCatalog, partKey, type Robot } from './parts';

export const setSlots = ['head', 'wing', 'weapon', 'shield'] as const;
export const sets = [
  { id: 'liner', icon: '🚄', name: 'ゴールドライナー', color: '#ffd269', move: 'シンカ超特急ぎり！' },
  { id: 'rising', icon: '🦗', name: 'ジェット・ライジング', color: '#93ff84', move: 'ライジング・カイザーキック！' },
  { id: 'zenith', icon: '🕊️', name: 'ウイング・ゼニス', color: '#b9bcff', move: 'ゼニス・バスターレイ！' },
  { id: 'plasma', icon: '✨', name: 'ウルトラ・プラズマ', color: '#ff8bac', move: 'ウルトラきょだいか こうせん！' },
] as const;

export type Series = (typeof sets)[number];
const offsets = { head: 5, wing: 5, weapon: 4, shield: 5 };
export const setIndex = (series: Series, slot: (typeof setSlots)[number]) => offsets[slot] + sets.indexOf(series);
export const setParts = (series: Series) =>
  setSlots.map(slot => partCatalog.find(part => part.key === partKey(slot, setIndex(series, slot)))!);
export const missingParts = (series: Series, owned: readonly string[]) =>
  setParts(series).filter(part => !owned.includes(part.key));
export const awakenedSet = (robot: Robot) =>
  sets.find(series => setSlots.every(slot => robot[slot] === setIndex(series, slot)));
export const awakenedName = (series: Series) => `${series.name}カイザー`;

export function recommendedSet(owned: readonly string[], date: string) {
  const [year, month, day] = date.split('-').map(Number);
  const rotation = Math.floor(Date.UTC(year, month - 1, day) / 86400000) % sets.length;
  const sorted = sets.map((_, index) => sets[(index + rotation + sets.length) % sets.length]);
  const unfinished = sorted.filter(series => missingParts(series, owned).length > 0);
  return unfinished.reduce((best, series) =>
    missingParts(series, owned).length < missingParts(best, owned).length ? series : best, unfinished[0] ?? sorted[0]);
}
