import { it, expect } from 'vitest';
import {
  advance,
  downTime,
  gauge,
  interrupt,
  resolve,
  sceneCue,
  spawn,
  strike,
  stunDuration,
  warningTime,
  type Enemy,
} from './enemyAI';
import { attacks, ground, kaiju, type Attack } from './kaiju';

const none = { guard: false, airborne: false },
  shield = { ...none, guard: true },
  jump = { ...none, airborne: true };
const idle = (card = 19): Enemy => ({ ...spawn(card), act: 'idle' });
it('all ten attacks can be blocked and ground effects jumped', () => {
  const moves = Object.keys(attacks) as Attack[];
  expect(moves).toHaveLength(10);
  for (const id of moves) {
    expect(resolve(none, id)).toBe('push');
    expect(resolve(jump, id)).toBe(ground(id) ? 'dodge' : 'push');
    expect(resolve(shield, id)).toBe('block');
  }
});
it('special shield takes precedence through the inclusive 800 ms grace period', () => {
  expect(resolve({ ...shield, ...{ airborne: true } }, 'special')).toBe('block');
  expect(resolve(jump, 'special')).toBe('dodge');
  expect(resolve(none, 'special')).toBe('push');
  expect(resolve(shield, 'special', 0.8)).toBe('block');
  expect(resolve(shield, 'special', 0.801)).toBe('push');
  const push: Enemy = { ...idle(), special: true, act: 'push', start: 0 };
  expect(advance(push, 0.8, shield).act).toBe('block');
  expect(advance(push, 0.801, shield).act).toBe('push');
  const firing: Enemy = { ...push, act: 'fire' };
  expect(advance(firing, 1.02, shield).act).toBe('block');
  expect(advance(firing, 1.03, shield).act).toBe('push');
  expect(advance(firing, 0.25, jump).act).toBe('push');
});
it.each([19, 14, 21, 16, 26])('latches early input, reflects and stuns card %i', (card) => {
  const warn = advance(idle(card), 12, none);
  expect(warn.act).toBe('charge');
  expect(gauge(warn)).toBe(1);
  expect(advance(warn, 13.79, none).act).toBe('charge');
  for (const input of [shield, jump, none]) {
    const fire = advance(advance(warn, 12.01, input), 14, none);
    expect(fire.act).toBe('fire');
    const result = advance(fire, 14.9, none);
    expect(result.act).toBe(resolve(input, 'special'));
    if (input !== shield) continue;
    const knock = advance(result, 15.7, none);
    expect(knock.act).toBe('knock');
    const stun = advance(knock, 16.5, none);
    expect(stun.act).toBe('stun');
    expect(advance(stun, 16.5 + stunDuration - 0.001, none).act).toBe('stun');
    expect(advance(stun, 16.5 + stunDuration + 0.001, none).act).toBe('getup');
    expect(strike(stun, 'dive').hp).toBe(stun.hp - 2);
  }
});
it('normal and special attacks yield to the player; ram knocks down', () => {
  for (const t of [4, 12]) expect(interrupt(advance(idle(), t, none)).act).toBe('idle');
  expect(strike(idle(), 'ram').act).toBe('knock');
  const down = strike(idle(), 'beam');
  expect(downTime({ ...down, now: 0.3 }, false)).toBeLessThan(0.1);
  expect(downTime({ ...down, now: 0.3 }, true)).toBe(0.3);
  expect([0, 1.91, 2.3, 3.6, 4.2].map((now) => sceneCue({ ...down, now }, false))).toEqual([
    'down',
    'thud',
    'sparks',
    'explode',
    'purify',
  ]);
});
it('only three specials across rounds, with a longer third warning after two misses', () => {
  let e = spawn(26);
  const starts: number[] = [],
    durations: number[] = [];
  for (let i = 0; i <= 1500; i++) {
    const next = advance(e, i / 25, none);
    if (e.act !== 'charge' && next.act === 'charge') {
      starts.push(next.start);
      durations.push(warningTime(e.card, e.misses));
    }
    e = i === 500 ? spawn(19, 20, next) : next;
  }
  expect(starts).toHaveLength(3);
  expect(starts[0]).toBeGreaterThanOrEqual(12);
  expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(15);
  expect(durations).toEqual([2, 2, 3]);
  expect(e.act).toBe('victory');
});
it('all cards and input patterns end in victory, even mid-special', () => {
  for (const spec of Object.values(kaiju)) {
    for (const input of [shield, jump, none, { guard: true, airborne: true }]) {
      let e = spawn(spec.card);
      for (let i = 1; i <= 600; i++) e = advance(e, i / 10, input);
      expect(e.act).toBe('victory');
      const charging = advance(idle(spec.card), 59.9, input);
      expect(charging.act).toBe('charge');
      expect(advance(charging, 60, input, true).act).toBe('victory');
    }
  }
});
