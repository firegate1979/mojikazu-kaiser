// 🔷 かたち合体: SVG shape library (viewBox 0 0 100 100) and shape questions.
// Option keys are plain strings so the answer check stays `choice === value`:
//   'star'        the shape upright
//   'L~m'         mirrored (flipped left-right)
//   'L@90'        turned clockwise by 90 / 180 degrees
//   'heart|L'     left / right half of a symmetric shape
import { brainLines } from '../audio/lines';
import type { Badge, Base, Lv } from './brainTypes';

type Point = [number, number];
const poly = (points: Point[]) => 'M' + points.map(([x, y]) => `${x} ${y}`).join(' L') + ' Z';

function gearPath() {
  const points: Point[] = [];
  for (let i = 0; i < 32; i++) {
    const tooth = Math.floor(i / 2) % 2 === 0;
    const angle = ((i - 0.5) / 32) * Math.PI * 2;
    const r = tooth ? 46 : 35;
    points.push([Math.round(50 + r * Math.sin(angle)), Math.round(50 - r * Math.cos(angle))]);
  }
  // Even-odd hole in the middle.
  return poly(points) + ' M50 36 A14 14 0 1 0 50 64 A14 14 0 1 0 50 36 Z';
}

type ShapeDef = { d: string; corners: Point[] };
// Even-odd holes make the eyes and windows.
const ROBO_HEAD = 'M47 2 H53 V12 H66 V40 H34 V12 H47 Z M40 20 V29 H47 V20 Z M53 20 V29 H60 V20 Z';
const ROBO_BODY = 'M22 44 H78 V68 H70 V92 H54 V74 H46 V92 H30 V68 H22 Z M40 52 V62 H60 V52 Z';
const TRAIN_NOSE = 'M4 76 C6 52 24 34 50 32 V84 H8 Q4 84 4 76 Z M22 46 Q30 40 42 39 V50 H18 Z';
const TRAIN_CAR = 'M50 32 H94 Q96 32 96 36 V84 H50 Z M58 42 V54 H70 V42 Z M76 42 V54 H88 V42 Z';
const shape = (points: Point[]): ShapeDef => ({ d: poly(points), corners: points });
export const shapeDefs = {
  star: shape([[50, 6], [61, 38], [95, 38], [67, 58], [78, 92], [50, 72], [22, 92], [33, 58], [5, 38], [39, 38]]),
  tri: shape([[50, 10], [92, 88], [8, 88]]),
  sq: shape([[14, 14], [86, 14], [86, 86], [14, 86]]),
  circ: { d: 'M50 10 A40 40 0 1 1 50 90 A40 40 0 1 1 50 10 Z', corners: [] },
  diamond: shape([[50, 6], [92, 50], [50, 94], [8, 50]]),
  hex: shape([[27, 12], [73, 12], [96, 50], [73, 88], [27, 88], [4, 50]]),
  gear: { d: gearPath(), corners: [] },
  L: shape([[22, 8], [46, 8], [46, 66], [82, 66], [82, 92], [22, 92]]),
  flag: shape([[20, 6], [34, 6], [34, 12], [88, 28], [34, 44], [34, 94], [20, 94]]),
  zig: shape([[38, 22], [88, 22], [88, 50], [62, 50], [62, 78], [12, 78], [12, 50], [38, 50]]),
  shield: { d: 'M50 6 L88 20 V50 C88 72 70 88 50 96 C30 88 12 72 12 50 V20 Z', corners: [[50, 6], [88, 20], [50, 96], [12, 20]] },
  wing: shape([[6, 74], [40, 30], [94, 8], [80, 36], [92, 40], [70, 58], [84, 62], [48, 86]]),
  heart: { d: 'M50 90 C20 70 6 52 6 34 C6 18 18 8 31 8 C40 8 47 13 50 20 C53 13 60 8 69 8 C82 8 94 18 94 34 C94 52 80 70 50 90 Z', corners: [[50, 90], [50, 20]] },
  rect: shape([[6, 30], [94, 30], [94, 70], [6, 70]]),
  // Pieces that combine into a whole.
  rtA: shape([[12, 12], [88, 12], [12, 88]]),
  rtB: shape([[88, 12], [88, 88], [12, 88]]),
  triUp: shape([[50, 6], [92, 50], [8, 50]]),
  triDown: shape([[8, 50], [92, 50], [50, 94]]),
  semiT: { d: 'M10 50 A40 40 0 0 1 90 50 Z', corners: [] },
  semiB: { d: 'M10 50 A40 40 0 0 0 90 50 Z', corners: [] },
  sqL: shape([[6, 30], [50, 30], [50, 70], [6, 70]]),
  sqR: shape([[50, 30], [94, 30], [94, 70], [50, 70]]),
  // Concrete combinations for the Lv2 entrance (v6.6): robot head + body, locomotive + car.
  roboT: { d: ROBO_HEAD, corners: [] },
  roboB: { d: ROBO_BODY, corners: [] },
  robo: { d: ROBO_HEAD + ' ' + ROBO_BODY, corners: [] },
  trainL: { d: TRAIN_NOSE, corners: [] },
  trainR: { d: TRAIN_CAR, corners: [] },
  train: { d: TRAIN_NOSE + ' ' + TRAIN_CAR, corners: [] },
} satisfies Record<string, ShapeDef>;
export type ShapeId = keyof typeof shapeDefs;

export type ShapeTask = 'silhouette' | 'compose' | 'rotate' | 'mirror';
export type ShapeQuestion = Base & {
  kind: 'shape'; level: Lv; task: ShapeTask;
  /** What the socket shows (a silhouette, a rotated silhouette or a left half). */
  target: string;
  /** compose: the two coloured pieces shown before the socket, and the way they slide together. */
  pieces?: [string, string];
  axis?: 'x' | 'y' | 'xy';
  badge: Badge;
  options: string[]; value: string;
  hint: string; win: string;
};

export type Part = { shape: ShapeId; mirror: boolean; turn: number; half?: 'L' | 'R' };
export function parsePart(key: string): Part {
  const [, id, mirror, turn, half] = key.match(/^(\w+?)(~m)?(?:@(\d+))?(?:\|([LR]))?$/) ?? [];
  if (!id || !(id in shapeDefs)) throw new Error('Unknown shape: ' + key);
  return { shape: id as ShapeId, mirror: !!mirror, turn: Number(turn ?? 0), half: half as Part['half'] };
}
/** SVG transform for a part inside the 100×100 box. */
export function partTransform(part: Part, centreHalf = false) {
  const steps = [];
  if (centreHalf && part.half) steps.push(`translate(${part.half === 'L' ? 25 : -25} 0)`);
  if (part.turn) steps.push(`rotate(${part.turn} 50 50)`);
  if (part.mirror) steps.push('translate(100 0) scale(-1 1)');
  return steps.join(' ') || undefined;
}

// Silhouettes that are clearly different from each other at Lv1.
export const silhouettePool: ShapeId[] = ['star', 'tri', 'sq', 'circ', 'diamond', 'hex', 'gear', 'L', 'shield', 'wing', 'heart', 'flag'];
// A rotated square is a diamond: never offer one against the other.
const lookalike: Partial<Record<ShapeId, ShapeId[]>> = { sq: ['diamond', 'rect'], diamond: ['sq'], rect: ['sq'] };
// Shapes without any mirror symmetry, so the flipped part can never be turned to fit.
export const chiral: ShapeId[] = ['L', 'flag', 'zig'];
export const symmetric: ShapeId[] = ['heart', 'shield', 'star', 'tri'];
export const recipes = [
  // Concrete first: a robot from its head and body, a shinkansen from its nose and car.
  { pieces: ['roboT', 'roboB'], value: 'robo', voice: brainLines.composeRobo, wrong: ['train', 'star', 'heart', 'circ'], axis: 'y', concrete: true },
  { pieces: ['trainL', 'trainR'], value: 'train', voice: brainLines.composeTrain, wrong: ['robo', 'star', 'heart', 'circ'], axis: 'x', concrete: true },
  { pieces: ['rtA', 'rtB'], value: 'sq', voice: brainLines.composeTriangle, wrong: ['circ', 'star', 'hex', 'heart'], axis: 'xy', concrete: false },
  { pieces: ['triUp', 'triDown'], value: 'diamond', voice: brainLines.composeTriangle, wrong: ['circ', 'heart', 'hex', 'star'], axis: 'y', concrete: false },
  { pieces: ['semiT', 'semiB'], value: 'circ', voice: brainLines.composeHalf, wrong: ['sq', 'tri', 'star', 'heart'], axis: 'y', concrete: false },
  { pieces: ['sqL', 'sqR'], value: 'rect', voice: brainLines.composeSquare, wrong: ['circ', 'tri', 'star', 'hex'], axis: 'x', concrete: false },
] as const satisfies readonly { pieces: readonly [ShapeId, ShapeId]; value: ShapeId; voice: string; wrong: readonly ShapeId[]; axis: 'x' | 'y' | 'xy'; concrete: boolean }[];

/** v6.6 question badges (pictogram + a few kana). */
export const shapeBadge: Record<ShapeTask, Badge> = {
  silhouette: { icon: '🧩', text: 'ぴったり' },
  compose: { icon: '🧩', text: 'がったい' },
  rotate: { icon: '🔄', text: 'まわすと？' },
  mirror: { icon: '🦋', text: 'のこり はんぶん' },
};

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
const pickOne = <T>(items: readonly T[], rng: () => number) => items[Math.floor(rng() * items.length) % items.length];

/** Builds one shape question. `avoid` holds targets already used in this mission. */
export function createShape(level: Lv, rng: () => number, avoid: ReadonlySet<string> = new Set()): ShapeQuestion {
  const fresh = <T extends string>(pool: readonly T[]) => {
    const unused = pool.filter(item => !avoid.has(item));
    return pickOne(unused.length ? unused : pool, rng);
  };
  const win = brainLines.shapeWin;
  if (level === 3) {
    const task: ShapeTask = rng() < 0.5 ? 'rotate' : 'mirror';
    if (task === 'rotate') {
      const id = fresh(chiral);
      // The S-shaped block looks the same after half a turn, so it only turns 90 degrees.
      const turn = id === 'zig' || rng() < 0.5 ? 90 : 180;
      const other = pickOne(chiral.filter(c => c !== id), rng);
      const options = shuffle([id, `${id}~m`, other], rng);
      return { kind: 'shape', level, task, badge: shapeBadge[task], target: `${id}@${turn}`, options, value: id,
        prompt: '🔷', voice: brainLines.rotate, hint: brainLines.spin, win };
    }
    const id = fresh(symmetric);
    const other = pickOne(symmetric.filter(c => c !== id), rng);
    const options = shuffle([`${id}|R`, `${id}|L`, `${other}|R`], rng);
    return { kind: 'shape', level, task, badge: shapeBadge[task], target: `${id}|L`, options, value: `${id}|R`,
      prompt: '🔷', voice: brainLines.mirror, hint: brainLines.flip, win };
  }
  if (level === 2) {
    const fit = recipes.filter(r => !avoid.has(r.value));
    const pool = fit.length ? fit : recipes;
    // The Lv2 entrance is mostly concrete (robot, shinkansen); abstract halves come later in the mission.
    const concrete = pool.filter(r => r.concrete);
    const recipe = concrete.length && rng() < 0.6 ? pickOne(concrete, rng) : pickOne(pool, rng);
    const options = shuffle([recipe.value, ...shuffle(recipe.wrong, rng).slice(0, 2)], rng);
    return { kind: 'shape', level, task: 'compose', badge: shapeBadge.compose, target: recipe.value, pieces: [...recipe.pieces], axis: recipe.axis, options, value: recipe.value,
      prompt: '🔷', voice: recipe.voice, hint: brainLines.join, win };
  }
  const id = fresh(silhouettePool);
  const others = shuffle(silhouettePool.filter(other => other !== id && !lookalike[id]?.includes(other)), rng);
  const second = others.find(other => !lookalike[others[0]]?.includes(other) && other !== others[0])!;
  const options = shuffle([id, others[0], second], rng);
  return { kind: 'shape', level, task: 'silhouette', badge: shapeBadge.silhouette, target: id, options, value: id,
    prompt: '🔷', voice: brainLines.silhouette, hint: id === 'circ' ? brainLines.round : brainLines.corners, win };
}
