// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { circuits } from '../learning/kotoba';
import { strokes, type Point } from '../learning/strokes';
import { pathPoints } from '../learning/testPath';

vi.mock('../audio/sound', () => ({ sound: { say: vi.fn(), effect: vi.fn(), core: vi.fn(), startLaser: vi.fn(), stopLaser: vi.fn(), laserPitch: vi.fn() } }));
import { sound } from '../audio/sound';
import { TracePad } from './TracePad';

let root: Root, host: HTMLDivElement, done: ReturnType<typeof vi.fn<() => void>>;
const fine = new Map<string, Point[]>();
const line = (path: string) => fine.get(path) ?? fine.set(path, pathPoints(path, 200)).get(path)!;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('Path2D', class {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, width: 300, height: 300 } as DOMRect);
  HTMLCanvasElement.prototype.setPointerCapture = () => {};
  Object.assign(SVGElement.prototype, {
    getTotalLength(this: SVGElement) { const p = line(this.getAttribute('d')!); return p.slice(1).reduce((n, [x, y], i) => n + Math.hypot(x - p[i][0], y - p[i][1]), 0); },
    getPointAtLength(this: SVGElement & { getTotalLength(): number }, at: number) { const [x, y] = line(this.getAttribute('d')!)[Math.round(200 * at / this.getTotalLength())]; return { x, y }; },
  });
  done = vi.fn<() => void>();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const canvas = () => host.querySelector('canvas')!;
const send = (type: string, [x, y]: Point, id = 1, isPrimary = true) => act(() => {
  const e = new MouseEvent(type, { bubbles: true, clientX: x * 3, clientY: y * 3, button: 0 });
  Object.defineProperties(e, { pointerId: { value: id }, isPrimary: { value: isPrimary } });
  canvas().dispatchEvent(e);
});
const draw = (points: Point[], id = 1, lift = true) => {
  send('pointerdown', points[0], id);
  for (const point of points.slice(1)) send('pointermove', point, id);
  if (lift) send('pointerup', points.at(-1)!, id);
};
const show = (glyph: string, guide?: string) => act(() => root.render(
  <TracePad glyph={glyph} guide={guide ? [guide] : undefined} width={guide ? 13 : undefined} disabled={false} reducedFx onComplete={done}/>));
const every = (points: Point[], n: number) => points.filter((_, i) => i % n === 0 || i === points.length - 1);

it('reproduces the report: the last checkpoint taken by a still touch completes instead of killing the pad', () => {
  const [, path] = circuits[0];
  show('よこ', path);
  const p = line(path);
  draw(every(p.slice(0, 146), 5)); // 73%, clearly short of the flag
  expect(Number(canvas().dataset.progress)).toBeGreaterThan(.6);
  expect(done).not.toHaveBeenCalled();
  // A tap on the flag, without any movement, used to leave the index past the end.
  send('pointerdown', p[200]);
  send('pointerup', p[200]);
  expect(done).toHaveBeenCalledOnce();
  expect(canvas().dataset.stroke).toBe('1');
});

const all = [...circuits.map(([name, path]) => [name, path] as const), ...['く', 'の', 'あ', 'ね', 'い', '0', '1', '5', '8', '10'].map(glyph => [glyph, undefined] as const)];
describe.each(all)('%s', (glyph, guide) => {
  const paths = guide ? [guide] : strokes[glyph];
  it.each([.5, .85, .9, .95])('every stroke can stop at %f, lift, and go on from there', stop => {
    show(glyph, guide);
    paths.forEach((path, index) => {
      const p = line(path), at = Math.round(200 * stop);
      draw(every(p.slice(0, at + 1), 4), 1);
      if (Number(canvas().dataset.stroke) === index) draw(every(p.slice(at), 4), 2);
      expect(canvas().dataset.stroke).toBe(String(index + 1));
    });
    expect(done).toHaveBeenCalledOnce();
  });
  it('can be drawn again from the star', () => {
    show(glyph, guide);
    paths.forEach((path, index) => {
      const p = line(path);
      draw(every(p.slice(0, 121), 4));
      draw(every(p, 4));
      expect(canvas().dataset.stroke).toBe(String(index + 1));
    });
    expect(done).toHaveBeenCalledOnce();
  });
});

it('keeps the line when the star is only touched, and never stays locked by a lost finger', () => {
  const [, path] = circuits[3], p = line(path);
  show('カーブ', path);
  draw(every(p.slice(0, 121), 4));
  const before = canvas().dataset.progress;
  expect(Number(before)).toBeGreaterThan(.5);
  send('pointerdown', p[0]);
  expect(canvas().dataset.progress).toBe('0.00');
  send('pointerup', p[0]);
  expect(canvas().dataset.progress).toBe(before);
  // The browser never reported this finger's end.
  draw(every(p.slice(110, 131), 4), 5, false);
  // A palm waits, but the next first finger takes over.
  send('pointerdown', p[120], 6, false);
  expect(sound.effect).not.toHaveBeenCalledWith('hint');
  draw(every(p.slice(125), 4), 7);
  expect(done).toHaveBeenCalledOnce();
});
