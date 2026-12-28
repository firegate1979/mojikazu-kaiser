import { describe, expect, it } from 'vitest';
import { circuits } from './kotoba';
import { distance, followCheckpoint, pressStroke, reachesGoal, samplePointerSegment, strokeProgress, strokes, traceRadius, type Point } from './strokes';
import { pathPoints } from './testPath';

const cases = [
  ...circuits.map(([name, path]) => ({ name: 'W0 ' + name, path, width: 13 })),
  ...Object.entries(strokes).flatMap(([glyph, paths]) => paths.map((path, i) => ({ name: `${glyph}${i + 1}`, path, width: traceRadius }))),
];
/** The same checkpoints as TracePad, and a fine line for the finger. */
const setup = (path: string) => {
  const fine = pathPoints(path, 400);
  const length = fine.slice(1).reduce((sum, p, i) => sum + distance(fine[i], p), 0);
  const steps = Math.max(3, Math.ceil(length / 9));
  return { points: Array.from({ length: steps + 1 }, (_, i) => fine[Math.round(400 * i / steps)]), fine };
};
const drag = (points: Point[], next: number, line: Point[], width: number) => {
  for (let i = 1; i < line.length; i++) for (const p of samplePointerSegment(line[i - 1], line[i])) next = followCheckpoint(points, next, p, width);
  return next;
};

describe.each([.1, .3, .5, .7, .85, .9, .95])('stopping at %f of a stroke', stop => {
  it.each(cases)('$name goes on from the tip, from beside it, or is already finished', ({ path, width }) => {
    const { points, fine } = setup(path);
    const at = Math.round(400 * stop), finger = fine[at];
    const first = pressStroke(points, 0, fine[0], width)!;
    const next = drag(points, first.next, fine.slice(0, at + 1), width);
    const lifted = next === points.length || reachesGoal(points, next, finger);
    if (stop >= .9) expect(lifted).toBe(true);
    if (lifted) return;
    expect(strokeProgress(points, next, finger)).toBeLessThan(.88);
    // Exactly there, on the marker at the tip, and up to a fingertip beside it.
    const tip = points[next - 1];
    const beside = [0, 60, 120, 180, 240, 300].map(a => [finger[0] + 8 * Math.cos(a * Math.PI / 180), finger[1] + 8 * Math.sin(a * Math.PI / 180)] as Point);
    for (const touch of [finger, tip, ...beside]) {
      const press = pressStroke(points, next, touch, width);
      expect(press).toBeDefined();
      const from = press!.restart ? 0 : at;
      const line = [touch, ...fine.slice(from)];
      const end = press!.next === points.length ? press!.next : drag(points, press!.next, line, width * 1.35);
      expect(end === points.length || reachesGoal(points, end, fine[400])).toBe(true);
    }
  });
});

it.each(cases)('$name: near the end a tap on the flag alone closes the line', ({ path, width }) => {
  const { points } = setup(path);
  const goal = points.at(-1)!;
  // The old deadlock: the very last checkpoint could be used up by a touch without movement.
  expect(pressStroke(points, points.length - 1, goal, width)).toEqual({ next: points.length });
  expect(pressStroke(points, points.length, goal, width)).toEqual({ next: points.length });
  expect(pressStroke(points, points.length, [0, 0], width)).toEqual({ next: points.length });
});

it.each(cases)('$name can be redrawn from the star after stopping halfway', ({ path, width }) => {
  const { points, fine } = setup(path);
  const next = drag(points, 0, fine.slice(0, 241), width);
  const press = pressStroke(points, next, fine[0], width);
  expect(press).toBeDefined();
  // A short stroke's tip is still under the finger on the star: it simply goes on.
  if (next > 3 && distance(fine[0], points[next - 1]) > width * 1.35) expect(press).toMatchObject({ restart: true });
  expect(drag(points, press!.next, fine, width)).toBe(points.length);
});

it('does not accept a tap on the flag, or far away, before the line is nearly there', () => {
  const { points, fine } = setup('M 16 50 H 84');
  const next = drag(points, 0, fine.slice(0, 200), 13);
  expect(pressStroke(points, 0, points.at(-1)!, 13)).toBeUndefined();
  expect(pressStroke(points, next, points.at(-1)!, 13)).toBeUndefined();
  expect(pressStroke(points, next, [50, 95], 13)).toBeUndefined();
  expect(reachesGoal(points, next, fine[200])).toBe(false);
});

it('survives repeated points without dividing by zero', () => {
  const points: Point[] = [[10, 10], [10, 10], [10, 10], [10, 10]];
  expect(strokeProgress(points, 3, [10, 10])).toBe(0);
  expect(pressStroke(points, 3, [10, 10])).toEqual({ next: 4 });
});
