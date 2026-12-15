// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sound } from '../audio/sound';
import { composeCopy, createCompose, isComposeAnswer, sameComposePair } from '../learning/compose';
import type { Lv4 } from '../learning/brainTypes';
import { ComposeMission } from './ComposeMission';

vi.mock('../audio/sound', () => ({ sound: { effect: vi.fn(), say: vi.fn() } }));
const rootNode = document.createElement('main');
const solve = vi.fn(), miss = vi.fn(), assist = vi.fn();
let root: ReturnType<typeof createRoot>;
const show = (level: Lv4, options: { voiceAllowed?: boolean; assisted?: boolean; reduced?: boolean } = {}) => {
  const q = createCompose(level, () => .22);
  act(() => root.render(<ComposeMission question={q} onSolve={solve} onMiss={miss} onFirstAssist={assist}
    voiceAllowed={true} {...options}/>));
  return q;
};
function press(selector: string, twice = false) {
  const button = rootNode.querySelector<HTMLButtonElement>(selector)!;
  act(() => { button.click(); if (twice) button.click(); });
}
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const choice = (i: number) => '[data-compose-option="' + i + '"] button';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  document.body.append(rootNode);
  root = createRoot(rootNode);
});
afterEach(() => {
  act(() => root.unmount());
  rootNode.remove();
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('renders two groups of visible train cars and a single calm, non-speed-based success', () => {
  const q = show(1);
  expect(rootNode.querySelectorAll('.compose-car')).toHaveLength(q.total);
  expect([...rootNode.querySelectorAll('[data-compose-count]')].map(el => +el.getAttribute('data-compose-count')!)).toEqual(q.parts);
  press(choice(q.choices.findIndex(x => isComposeAnswer(q, x))), true);
  expect(solve).not.toHaveBeenCalled();
  advance(331);
  expect(solve).toHaveBeenCalledExactlyOnceWith(true, 2);
  expect(miss).not.toHaveBeenCalled();
  expect(assist).not.toHaveBeenCalled();
});

it('leaves the garage count out of sight until a correct answer, reveals the full split and waits for continue', () => {
  const q = show(3, { reduced: true });
  const garage = () => rootNode.querySelector('[data-compose-garage]')!;
  expect(garage().getAttribute('data-compose-garage')).toBe('closed');
  expect(garage().querySelector('[data-compose-count]')).toBeNull();
  press(choice(q.choices.findIndex(x => isComposeAnswer(q, x))));
  expect(garage().getAttribute('data-compose-garage')).toBe('open');
  expect(rootNode.querySelectorAll('.compose-scene [data-compose-count]')).toHaveLength(2);
  expect(rootNode.querySelector('.compose-result')?.textContent).toBe(q.parts[0] + ' + ' + q.parts[1] + ' = ' + q.total);
  press('[data-compose-continue] button');
  expect(solve).not.toHaveBeenCalled();
  advance(900);
  expect(solve).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(rootNode.querySelector('[data-compose-continue] button'));
  press('[data-compose-continue] button', true);
  expect(solve).toHaveBeenCalledExactlyOnceWith(true, 2);
});

it('rejects just swapping sides, gives visual feedback with voice off, and reports assistance once', () => {
  const q = show(4, { voiceAllowed: false });
  if (q.level !== 4) throw new Error('level');
  press(choice(q.choices.findIndex(x => sameComposePair(x, q.parts))), true);
  expect(miss).toHaveBeenCalledTimes(1);
  expect(rootNode.textContent).toContain(composeCopy.mirror);
  press('.compose-hint');
  expect(assist).toHaveBeenCalledTimes(1);
  expect(sound.say).not.toHaveBeenCalled();
  press(choice(q.choices.findIndex(x => isComposeAnswer(q, x))));
  advance(331);
  expect(solve).toHaveBeenCalledExactlyOnceWith(false, 1);
  expect(rootNode.textContent).not.toMatch(/\p{Script=Han}/u);
});

it('a replay does not cost first success', () => {
  const q = show(2, { reduced: true });
  press('.compose-resay');
  expect(sound.say).toHaveBeenLastCalledWith(q.voice);
  expect(assist).not.toHaveBeenCalled();
  press(choice(q.choices.findIndex(x => isComposeAnswer(q, x))));
  advance(100);
  expect(solve).toHaveBeenCalledExactlyOnceWith(true, 2);
});

it('restoring an already assisted round keeps its reinforcement status', () => {
  const q = show(2, { reduced: true, assisted: true });
  press('.compose-resay');
  expect(sound.say).toHaveBeenLastCalledWith(q.voice);
  expect(assist).not.toHaveBeenCalled();
  press(choice(q.choices.findIndex(x => isComposeAnswer(q, x))));
  advance(100);
  expect(solve).toHaveBeenCalledExactlyOnceWith(false, 1);
});

it('cancels deferred success when the child exits mid-feedback', () => {
  const q = show(2);
  press(choice(q.choices.findIndex(x => isComposeAnswer(q, x))));
  act(() => root.render(null));
  advance(600);
  expect(solve).not.toHaveBeenCalled();
});
