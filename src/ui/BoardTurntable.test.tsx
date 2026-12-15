// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sound } from '../audio/sound';
import { createShape, type ShapeQuestion } from '../learning/shapes';
import { BoardTurntable } from './BoardTurntable';

vi.mock('../audio/sound', () => ({ sound: { effect: vi.fn(), say: vi.fn() } }));

const rootNode = document.createElement('main');
const onMiss = vi.fn(), onSolve = vi.fn(), onAngle = vi.fn();
let root: ReturnType<typeof createRoot>;
const base = createShape(3, () => .42);
const show = (target = 'L@90', props: { angle?: 0 | 90 | 180 | 270; assisted?: boolean; reduced?: boolean; voiceAllowed?: boolean } = {}) => {
  const question: ShapeQuestion = { ...base, target, value: target.split('@')[0] };
  act(() => root.render(<BoardTurntable question={question} onMiss={onMiss} onSolve={onSolve} onAngle={onAngle} {...props}/>));
};
const panel = () => rootNode.querySelector('[data-turntable]')!;
const socket = () => panel().querySelector('[data-turntable-socket] svg g')!;
const readAngle = () => Number(panel().getAttribute('data-turntable-angle'));

function tap(action: 'left' | 'right' | 'fit', count = 1) {
  const button = panel().querySelector<HTMLButtonElement>(`button[data-turntable-${action}]`)!;
  act(() => { for (let i = 0; i < count; i++) button.click(); });
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  document.body.append(rootNode);
  root = createRoot(rootNode);
});
afterEach(() => {
  act(() => root.unmount());
  rootNode.remove();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it('turns freely in both directions; only an explicit matching placement finishes', () => {
  show();
  expect(readAngle()).toBe(0);
  expect(panel().querySelectorAll('[data-turntable-dial] svg')).toHaveLength(1);
  expect(panel().querySelector('.choices')).toBeNull();
  const fixed = socket().getAttribute('transform');
  expect(fixed).toBe('rotate(90 50 50)');
  tap('left');
  expect(readAngle()).toBe(270);
  expect(panel().querySelector('.board-turntable-piece')!.getAttribute('style')).toContain('rotate(-90deg)');
  tap('right', 2);
  expect(readAngle()).toBe(90);
  expect(onAngle.mock.calls).toEqual([[270],[0],[90]]);
  expect(socket().getAttribute('transform')).toBe(fixed);
  expect(onMiss).not.toHaveBeenCalled();
  expect(onSolve).not.toHaveBeenCalled();
  tap('fit', 2);
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(true, 4);
  expect(panel().getAttribute('data-turntable-fit-state')).toBe('seated');
  expect(panel().textContent).toContain('ぴったり');
  expect(panel().querySelector('.board-turntable-inserted')).not.toBeNull();
});

it('rejects a wrong fit without moving the piece, then allows retries; a double tap is one miss', () => {
  show('flag@180');
  tap('fit', 2);
  expect(onMiss).toHaveBeenCalledTimes(1);
  expect(readAngle()).toBe(0);
  expect(panel().getAttribute('data-turntable-fit-state')).toBe('retry');
  expect(panel().querySelector('[role=status]')!.textContent).toContain('もう すこし');
  tap('left', 2);
  expect(readAngle()).toBe(180);
  expect(panel().getAttribute('data-turntable-fit-state')).toBe('idle');
  tap('fit');
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(false, 1);
});

it('recognizes the 180-degree symmetry of the zig part without introducing mirror options', () => {
  show('zig@90');
  tap('left');
  const target = panel().querySelector('[data-turntable-socket]')!.getAttribute('aria-label');
  const part = panel().querySelector('[data-turntable-dial]')!.getAttribute('aria-label');
  expect(target!.split('：')[1]).toBe(part!.split('：')[1]);
  tap('fit');
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(true, 4);
  expect(onMiss).not.toHaveBeenCalled();
});

it('restores a saved orientation and prior wrong fit with sound and movement disabled', () => {
  show('L@90', {angle: 90, assisted: true, voiceAllowed: false, reduced: true});
  expect(readAngle()).toBe(90);
  expect(panel().getAttribute('data-turntable-motion')).toBe('still');
  expect(panel().querySelector('[aria-label="きく"]')).toBeNull();
  tap('fit');
  expect(sound.say).not.toHaveBeenCalled();
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(false, 1);
});

it('does not replace a saved orientation when another setting changes', () => {
  show('L@90', {angle: 0});
  tap('right');
  show('L@90', {angle: 90, reduced: true});
  expect(readAngle()).toBe(90);
  expect(onMiss).not.toHaveBeenCalled();
  tap('fit');
  expect(onSolve).toHaveBeenCalledExactlyOnceWith(true, 4);
});
