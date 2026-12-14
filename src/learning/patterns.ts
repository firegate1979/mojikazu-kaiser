// 🚄 れんけつパターン: repeating trains of coloured cars.
// Token keys: 'red' (colour + its shape mark), 'blue/l' (sized car), 'arrow@90' (turned arrow car).
// Colour is never the only cue: every colour carries its own mark, and red is never paired with green.
import { brainLines, lines } from '../audio/lines';
import type { Badge, Base, Lv } from './brainTypes';

export const carColors = {
  red: { mark: '●', name: 'あか' },
  blue: { mark: '■', name: 'あお' },
  yellow: { mark: '▲', name: 'きいろ' },
  purple: { mark: '★', name: 'むらさき' },
} as const;
export type CarColor = keyof typeof carColors;
export const colorIds = Object.keys(carColors) as CarColor[];
export const sizeNames = { s: 'ちいさい', m: 'ちゅうくらい', l: 'おおきい' } as const;

export type PatternRule = 'AB' | 'AAB' | 'ABB' | 'ABC' | 'hole' | 'size' | 'turn';
export type PatternQuestion = Base & {
  kind: 'pattern'; level: Lv; rule: PatternRule;
  /** Cars behind the locomotive; null is the glowing empty slot. */
  sequence: (string | null)[];
  /** Length of the repeating unit (highlighted by the hint). */
  unit: number;
  options: string[]; value: string;
  hint: string; win: string; badge: Badge;
};
export const patternBadge = { next: { icon: '🚄', text: 'つぎは？' }, hole: { icon: '🚄', text: 'あいてる ところ' } } satisfies Record<string, Badge>;

export type Car = { color: CarColor | 'white'; mark: string; size: 's' | 'm' | 'l'; turn?: number };
export function parseCar(key: string): Car {
  const turn = key.match(/^arrow@(\d+)$/);
  if (turn) return { color: 'white', mark: '', size: 'm', turn: Number(turn[1]) };
  const [color, size = 'm'] = key.split('/') as [CarColor, Car['size']?];
  if (!(color in carColors)) throw new Error('Unknown car: ' + key);
  return { color, mark: carColors[color].mark, size };
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Every rhythm the hint can read aloud (for the voice pack). */
export function rhythmUnits(): string[][] {
  const out: string[][] = [];
  for (const a of colorIds) for (const b of colorIds) {
    if (a === b) continue;
    out.push([a, b], [a, a, b], [a, b, b]);
    for (const c of colorIds) if (c !== a && c !== b) out.push([a, b, c]);
  }
  return out.map(unit => unit.map(color => carColors[color as CarColor].name));
}

const rules: Record<Lv, PatternRule[]> = { 1: ['AB'], 2: ['AAB', 'ABB', 'ABC', 'hole'], 3: ['size', 'turn'] };

export function createPattern(level: Lv, rng: () => number, avoid: ReadonlySet<string> = new Set()): PatternQuestion {
  const fit = rules[level].filter(rule => !avoid.has(rule));
  const rule = (fit.length ? fit : rules[level])[Math.floor(rng() * (fit.length || rules[level].length))];
  const [a, b, c, d] = shuffle(colorIds, rng);
  const win = brainLines.patternWin;
  const make = (unit: string[], length: number, slot: number, hint: string, others: string[]): PatternQuestion => {
    const full = Array.from({ length }, (_, i) => unit[i % unit.length]);
    const value = full[slot];
    const sequence = full.map((car, i) => (i === slot ? null : car));
    const options = shuffle([value, ...others.filter(o => o !== value).slice(0, 2)], rng);
    return { kind: 'pattern', level, rule, sequence, unit: unit.length, options, value, hint, win, prompt: '🚄',
      badge: slot === length - 1 ? patternBadge.next : patternBadge.hole,
      voice: slot === length - 1 ? brainLines.next : brainLines.hole };
  };
  const rhythm = (unit: string[]) => `${brainLines.trace} ${lines.rhythm(unit.map(color => carColors[color as CarColor].name))}`;
  switch (rule) {
    case 'AB': {
      const length = rng() < 0.5 ? 5 : 6;
      return make([a, b], length, length - 1, rhythm([a, b]), shuffle([a, b, c], rng));
    }
    case 'hole':
      return make([a, b], 6, 2, rhythm([a, b]), shuffle([a, b, c], rng));
    case 'AAB':
      return make([a, a, b], 6, 5, rhythm([a, a, b]), shuffle([a, b, c], rng));
    case 'ABB':
      return make([a, b, b], 6, 5, rhythm([a, b, b]), shuffle([a, b, c], rng));
    case 'ABC':
      // The answer, one other car from the unit and one car that is not in the train.
      return make([a, b, c], 6, 5, rhythm([a, b, c]), [c, ...shuffle([a, b], rng).slice(0, 1), d]);
    case 'size': {
      const unit = (['s', 'm', 'l'] as const).map(size => `${a}/${size}`);
      return make(unit, 6, 5, `${brainLines.grow} ${lines.rhythm(Object.values(sizeNames))}`, shuffle(unit, rng));
    }
    case 'turn': {
      const start = Math.floor(rng() * 4);
      const unit = [0, 1, 2, 3].map(step => `arrow@${((start + step) % 4) * 90}`);
      return make(unit, 6, 5, brainLines.turn, shuffle(unit, rng));
    }
  }
}
