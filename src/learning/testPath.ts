import type { Point } from './strokes';

/** Test helper: evenly spaced points on an SVG path (jsdom has no getPointAtLength). */
export function pathPoints(path: string, count: number): Point[] {
  const tokens = path.match(/[A-Za-z]|-?\d*\.?\d+/g)!;
  const line: Point[] = [];
  let i = 0, command = '', at: Point = [0, 0], control: Point | undefined;
  const n = () => Number(tokens[i++]);
  const curve = (f: (t: number) => Point) => { for (let k = 1; k <= 200; k++) line.push(f(k / 200)); at = line.at(-1)!; };
  const quad = (a: Point, c: Point, b: Point) => { curve(t => [0, 1].map(k => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * c[k] + t * t * b[k]) as unknown as Point); control = c; };
  const straight = (b: Point) => { const a = at; curve(t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); };
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) command = tokens[i++];
    if (command === 'M') { line.push(at = [n(), n()]); command = 'L'; }
    else if (command === 'L') straight([n(), n()]);
    else if (command === 'H') straight([n(), at[1]]);
    else if (command === 'V') straight([at[0], n()]);
    else if (command === 'Q') quad(at, [n(), n()], [n(), n()]);
    else if (command === 'T') quad(at, control ? [2 * at[0] - control[0], 2 * at[1] - control[1]] : at, [n(), n()]);
    else if (command === 'C') {
      const [a, b, c, d]: Point[] = [at, [n(), n()], [n(), n()], [n(), n()]];
      curve(t => [0, 1].map(k => (1 - t) ** 3 * a[k] + 3 * t * (1 - t) ** 2 * b[k] + 3 * t * t * (1 - t) * c[k] + t ** 3 * d[k]) as unknown as Point);
    } else if (command === 'A') {
      // Only the large clockwise circle of the W0 round trip.
      const r = n(); n(); n(); n(); n();
      const a = at, b: Point = [n(), n()], dx = b[0] - a[0], dy = b[1] - a[1], q = Math.hypot(dx, dy);
      const h = Math.sqrt(r * r - q * q / 4), c: Point = [(a[0] + b[0]) / 2 + h * dy / q, (a[1] + b[1]) / 2 - h * dx / q];
      const from = Math.atan2(a[1] - c[1], a[0] - c[0]);
      let to = Math.atan2(b[1] - c[1], b[0] - c[0]);
      while (to <= from) to += 2 * Math.PI;
      if (to - from < Math.PI) throw Error('Expected the large arc');
      curve(t => [c[0] + r * Math.cos(from + (to - from) * t), c[1] + r * Math.sin(from + (to - from) * t)]);
    } else throw Error('Unsupported path command ' + command);
  }
  const lengths = [0];
  for (let k = 1; k < line.length; k++) lengths.push(lengths[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]));
  let k = 1;
  return Array.from({ length: count + 1 }, (_, j) => {
    const want = lengths.at(-1)! * j / count;
    while (k < line.length - 1 && lengths[k] < want) k++;
    const span = lengths[k] - lengths[k - 1], t = span ? Math.min(1, (want - lengths[k - 1]) / span) : 0;
    return [line[k - 1][0] + (line[k][0] - line[k - 1][0]) * t, line[k - 1][1] + (line[k][1] - line[k - 1][1]) * t];
  });
}
