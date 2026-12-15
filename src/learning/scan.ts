// 📡 カイザー・スキャンレーダー: くらべる (compare), なんばんめ (order) and なかまはずれ (odd).
// The items on screen are the answer buttons themselves, so options are display
// indices as strings ('0', '1', …) and the answer check stays `choice === value`.
import { brainLines, lines } from '../audio/lines';
import type { Badge, Base, Lv } from './brainTypes';
import { carColors, colorIds, type CarColor } from './patterns';

type Common = Base & { level: Lv; options: string[]; value: string; hint: string; win: string; badge: Badge };

export type CompareAxis = 'long' | 'short' | 'tall' | 'big' | 'small' | 'heavy';
export type CompareQuestion = Common & {
  kind: 'compare'; axis: CompareAxis;
  subject: 'train' | 'tower' | 'kaiju' | 'seesaw';
  /** train: cars, tower: floors, kaiju: scale (×100), seesaw: weight. */
  sizes: number[];
  /** train only: empty cars before the first one (0 = left ends lined up). */
  offsets: number[];
  /** kaiju / seesaw pictures. */
  icons: string[];
};
export type OrderFrom = 'front' | 'top' | 'next' | 'right';
export type OrderQuestion = Common & {
  kind: 'order'; from: OrderFrom;
  /** Display order (left → right, or top → bottom for 'top'); 'kaiser' marks Kaiser himself. */
  items: string[];
  /** front: which way the locomotive faces. */
  facing: 'right' | 'left';
  nth: number;
  /** Display indices counted from the front / top (the pointing animation). */
  count: number[];
};
export type OddTask = 'color' | 'category' | 'turn';
export type OddQuestion = Common & {
  kind: 'odd'; task: OddTask;
  /** 'tile:red' (colour + its mark), 'emoji:🍎' or 'arrow:90'. */
  items: string[];
};
export type ScanQuestion = CompareQuestion | OrderQuestion | OddQuestion;

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
const pickOne = <T>(items: readonly T[], rng: () => number) => items[Math.floor(rng() * items.length) % items.length];
const indices = (n: number) => Array.from({ length: n }, (_, i) => String(i));
const fresh = <T extends string>(pool: readonly T[], avoid: ReadonlySet<string>, rng: () => number) => {
  const unused = pool.filter(item => !avoid.has(item));
  return pickOne(unused.length ? unused : pool, rng);
};

// ---------- くらべる ----------
export const compareAxes: Record<Lv, CompareAxis[]> = { 1: ['long', 'tall', 'big'], 2: ['short', 'small', 'heavy'], 3: ['long', 'short'] };
export const kaijuIcons = ['🦖', '🐲', '🐙', '🦍', '🐊', '🦕'];
/** v6.6: each axis has its own badge, so ながい / みじかい and おおきい / ちいさい never look alike. */
export const compareBadge: Record<CompareAxis, Badge> = {
  long: { icon: '📏', text: 'いちばん ながい', bar: 'long' },
  short: { icon: '🤏', text: 'いちばん みじかい', bar: 'short' },
  tall: { icon: '🏙️', text: 'いちばん たかい', bar: 'tall' },
  big: { icon: '🐘', text: 'いちばん おおきい', bar: 'big' },
  small: { icon: '🐣', text: 'いちばん ちいさい', bar: 'small' },
  heavy: { icon: '⬇️', text: 'おもい ほう', bar: 'heavy' },
};
export const compareVoice: Record<CompareAxis, string> = {
  long: brainLines.long, short: brainLines.short, tall: brainLines.tall, big: brainLines.big, small: brainLines.small, heavy: brainLines.heavy,
};
/** Three distinct sizes whose extreme is clearly apart from the rest by at least `gap`. */
function spread(pool: readonly number[], gap: number, rng: () => number, extreme: 'max' | 'min') {
  for (let tries = 0; tries < 60; tries++) {
    const sizes = shuffle(pool, rng).slice(0, 3);
    const sorted = [...sizes].sort((a, b) => a - b);
    const apart = extreme === 'max' ? sorted[2] - sorted[1] : sorted[1] - sorted[0];
    if (apart >= gap) return sizes;
  }
  // The two ends of the pool and its middle are always far enough apart.
  const sorted = [...pool].sort((a, b) => a - b);
  return shuffle([sorted[0], sorted[Math.floor(sorted.length / 2)], sorted.at(-1)!], rng);
}
export function createCompare(level: Lv, rng: () => number, avoid: ReadonlySet<string> = new Set()): CompareQuestion {
  const axis = fresh(compareAxes[level], avoid, rng);
  const voice = compareVoice[axis];
  const base = { kind: 'compare' as const, level, axis, prompt: '📡', badge: compareBadge[axis], voice, win: brainLines.scanWin, offsets: [0, 0, 0], icons: [] as string[] };
  const answer = (sizes: number[], extreme: 'max' | 'min') => String(sizes.indexOf((extreme === 'max' ? Math.max : Math.min)(...sizes)));
  if (axis === 'heavy') {
    const icons = shuffle(kaijuIcons, rng).slice(0, 2);
    const sizes = rng() < 0.5 ? [2, 1] : [1, 2];
    return { ...base, subject: 'seesaw', sizes, icons, options: indices(2), value: answer(sizes, 'max'), hint: brainLines.seesaw };
  }
  if (axis === 'big' || axis === 'small') {
    const extreme = axis === 'big' ? 'max' : 'min';
    const sizes = spread(level === 1 ? [40, 62, 100] : [42, 58, 76, 100], level === 1 ? 30 : 15, rng, extreme);
    const icon = pickOne(kaijuIcons, rng);
    return { ...base, subject: 'kaiju', sizes, icons: [icon, icon, icon], options: indices(3), value: answer(sizes, extreme), hint: brainLines.sizes };
  }
  if (axis === 'tall') {
    const sizes = spread([1, 2, 3, 4, 5], 2, rng, 'max');
    return { ...base, subject: 'tower', sizes, options: indices(3), value: answer(sizes, 'max'), hint: brainLines.tops };
  }
  const extreme = axis === 'long' ? 'max' : 'min';
  if (level < 3) {
    const sizes = spread(level === 1 ? [2, 3, 4, 5, 6] : [2, 3, 4, 5], level === 1 ? 2 : 1, rng, extreme);
    return { ...base, subject: 'train', sizes, options: indices(3), value: answer(sizes, extreme), hint: brainLines.align };
  }
  // Lv3: the left ends are not lined up, and the answer is not the one that reaches furthest
  // (long) or stops first (short): only comparing lengths, not ends, finds it.
  const lv3 = (sizes: number[], offsets: number[]) =>
    ({ ...base, subject: 'train' as const, sizes, offsets, options: indices(3), value: answer(sizes, extreme), hint: brainLines.align });
  for (let tries = 0; tries < 80; tries++) {
    const sizes = spread([2, 3, 4, 5], 1, rng, extreme);
    const offsets = sizes.map(() => Math.floor(rng() * 3));
    if (misleadingEnds(sizes, offsets, axis)) return lv3(sizes, offsets);
  }
  // Fallback: the longest starts first and ends together with a shorter one (or the shortest starts late).
  const sizes = shuffle([2, 3, 5], rng);
  const offsets = sizes.map(size => (axis === 'long' ? (size === 5 ? 0 : size === 3 ? 2 : 1) : size === 2 ? 2 : 0));
  return lv3(sizes, offsets);
}
/** Lv3 trick: a wrong train reaches as far as the longest (long) or stops as early as the shortest (short). */
export function misleadingEnds(sizes: number[], offsets: number[], axis: 'long' | 'short' | CompareAxis) {
  const value = sizes.indexOf((axis === 'long' ? Math.max : Math.min)(...sizes));
  const ends = sizes.map((size, i) => size + offsets[i]);
  const tricky = axis === 'long'
    ? ends.some((end, i) => i !== value && end >= ends[value])
    : ends.some((end, i) => i !== value && end <= ends[value]);
  return tricky && offsets.some(o => o > 0) && Math.max(...ends) <= 7;
}

// ---------- なんばんめ ----------
export const cargoIcons = ['🍎', '⭐', '🛸', '💎', '🍙', '🎁', '🐟', '🌷'];
export const orderFroms: Record<Lv, OrderFrom[]> = { 1: ['front', 'top', 'next'], 2: ['front', 'top', 'next'], 3: ['right', 'front', 'top'] };
export function createOrder(level: Lv, rng: () => number, avoid: ReadonlySet<string> = new Set(), legacy=false): OrderQuestion {
  // Lv3 is mostly the new みぎ (left/right is only expected around age 6), sometimes a long count.
  const from: OrderFrom = level === 3 ? (rng() < 0.6 ? 'right' : fresh(['front', 'top'], avoid, rng)) : fresh(orderFroms[level], avoid, rng);
  const base = { kind: 'order' as const, level, from, prompt: '📡', facing: 'right' as 'right' | 'left' };
  const badges: Record<'next' | 'right', Badge> = { next: { icon: '🤖', text: 'となり' }, right: { icon: legacy ? '✊' : '🤖', text: legacy ? 'カイザーの みぎ' : 'みぎどなり' } };
  if (from === 'next' || from === 'right') {
    const cargo = shuffle(cargoIcons, rng).slice(0, 3);
    // 「となり」 keeps one possible neighbor. 「みぎどなり」 may be
    // anywhere except the left edge. Join two recorded phrases so even a
    // non-reader can tell that only the adjacent car on the right counts.
    const kaiser = from === 'right' ? (legacy ? 2 : Math.floor(rng()*3)) : rng() < 0.5 ? 0 : 3;
    const items = [...cargo];
    items.splice(kaiser, 0, 'kaiser');
    const value = String(kaiser === 0 || from === 'right' ? kaiser + 1 : kaiser - 1);
    return { ...base, badge: badges[from], items, nth: 1, count: [kaiser, Number(value)], options: items.flatMap((item, i) => item === 'kaiser' ? [] : [String(i)]), value,
      voice: from === 'right' ? (legacy ? brainLines.rightOf : `${brainLines.nextTo} ${brainLines.rightOf}`) : brainLines.nextTo, hint: from === 'right' ? brainLines.redHand : brainLines.beside,
      win: brainLines.scanWin };
  }
  const size = level === 1 ? 3 : 4;
  const items = shuffle(cargoIcons, rng).slice(0, size);
  // Lv1 always faces right (the ▶ nose); later the train may face either way, so まえ means the nose, not a side.
  const facing = from === 'front' && level > 1 && rng() < 0.5 ? 'left' : 'right';
  const count = Array.from({ length: size }, (_, k) => (from === 'front' && facing === 'right' ? size - 1 - k : k));
  const nth = level === 1 ? 1 + Math.floor(rng() * 3) : 2 + Math.floor(rng() * 3);
  const word = from === 'front' ? 'まえ' : 'うえ';
  // The arrow points the way of counting: ⬇️ from the top down, 🚄 from the locomotive back.
  const badge: Badge = from === 'front' ? { icon: '🚄', text: 'まえから', n: nth } : { icon: '⬇️', text: 'うえから', n: nth };
  return { ...base, from, badge, items, facing, nth, count, options: indices(size), value: String(count[nth - 1]),
    voice: lines.nth(word, nth), hint: `${brainLines.miss} ${lines.countFrom(word)} ${lines.counting(nth)}`,
    win: `${lines.counting(nth)} ${lines.nthWin(nth)} ${brainLines.scanWin}` };
}

// ---------- なかまはずれ ----------
export const families = {
  vehicle: ['🚄', '🚌', '🚁', '🚗', '🚢', '🚀'],
  fruit: ['🍎', '🍌', '🍇', '🍓', '🍊', '🍑'],
  animal: ['🐶', '🐱', '🐰', '🐻', '🐘', '🐼'],
  dino: ['🦖', '🦕', '🐉', '🐲'],
} as const;
export type Family = keyof typeof families;
export const familyOf = (icon: string) => (Object.keys(families) as Family[]).find(f => (families[f] as readonly string[]).includes(icon));
export const oddBadge: Badge = { icon: '🔍', text: 'ちがうのは 1つ' };
const oddTasks: Record<Lv, OddTask> = { 1: 'color', 2: 'category', 3: 'turn' };
export function createOdd(level: Lv, rng: () => number, avoid: ReadonlySet<string> = new Set()): OddQuestion {
  const task = oddTasks[level];
  let same: string[], other: string;
  if (task === 'color') {
    // Colour never alone: every colour has its own mark (● ■ ▲ ★), and red is never set against green.
    const [a, b] = shuffle(colorIds, rng) as CarColor[];
    same = [`tile:${a}`, `tile:${a}`, `tile:${a}`];
    other = `tile:${b}`;
  } else if (task === 'category') {
    const groups = Object.keys(families) as Family[];
    const main = fresh(groups, avoid, rng);
    same = shuffle(families[main], rng).slice(0, 3).map(icon => `emoji:${icon}`);
    other = `emoji:${pickOne(families[pickOne(groups.filter(g => g !== main), rng)], rng)}`;
  } else {
    const turn = Math.floor(rng() * 4) * 90;
    same = [0, 1, 2].map(() => `arrow:${turn}`);
    other = `arrow:${(turn + (rng() < 0.7 ? 180 : 90)) % 360}`;
  }
  const at = Math.floor(rng() * 4);
  const items = [...same];
  items.splice(at, 0, other);
  return { kind: 'odd', level, task, items, options: indices(4), value: String(at), prompt: '📡', badge: oddBadge,
    voice: brainLines.odd, hint: brainLines.family, win: brainLines.scanWin };
}
export const tileColor = (item: string) => item.slice(5) as CarColor;
export const tileMark = (item: string) => carColors[tileColor(item)].mark;
