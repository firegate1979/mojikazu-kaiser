import { it, expect } from 'vitest';
import {
  advance,
  battleLength,
  beamReady,
  conclude,
  downTime,
  exitTime,
  lastChance,
  sceneTime,
  gauge,
  interrupt,
  resolve,
  sceneCue,
  spawn,
  strike,
  stunDuration,
  tempo,
  warningTime,
  type Enemy,
} from './enemyAI';
import { attacks, ground, kaiju, type Attack } from './kaiju';

const none = { guard: false, airborne: false },
  shield = { ...none, guard: true },
  jump = { ...none, airborne: true };
const idle = (card = 19): Enemy => ({ ...spawn(card), act: 'idle' });
it('all 24 attacks can be blocked and ground effects jumped', () => {
  const moves = Object.keys(attacks) as Attack[];
  expect(moves).toHaveLength(24);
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
const first = (card: number) => (spawn(card).boss ? 6.5 : 7);
it.each([19, 14, 21, 16, 26])('warns at 7 s (boss 6.5 s), latches early input, reflects and stuns card %i', (card) => {
  const t0 = first(card);
  expect(advance(idle(card), t0 - 0.01, none).act).toBe('idle');
  const warn = advance(idle(card), t0, none);
  expect(warn.act).toBe('charge');
  expect(gauge(warn)).toBe(1);
  expect(advance(warn, t0 + 1.79, none).act).toBe('charge');
  for (const input of [shield, jump, none]) {
    const fire = advance(advance(warn, t0 + 0.01, input), t0 + 2, none);
    expect(fire.act).toBe('fire');
    const result = advance(fire, t0 + 2.9, none);
    expect(result.act).toBe(resolve(input, 'special'));
    if (input !== shield) continue;
    const knock = advance(result, t0 + 3.7, none);
    expect(knock.act).toBe('knock');
    // A reflection takes 30% of a normal kaiju's HP, 25% of a boss's.
    expect(knock.max - knock.hp).toBe(Math.round(knock.max * (knock.boss ? 0.25 : 0.3)));
    const stun = advance(knock, t0 + 4.5, none);
    expect(stun.act).toBe('stun');
    expect(stunDuration).toBe(3);
    expect(advance(stun, t0 + 4.5 + stunDuration - 0.001, none).act).toBe('stun');
    expect(advance(stun, t0 + 4.5 + stunDuration + 0.001, none).act).toBe('getup');
    // Dizzy: double damage.
    expect(strike(stun, 'dive').hp).toBe(stun.hp - 2);
  }
});
it('one kaiju per battle: 36 HP / 30 s, bosses 74 HP / 35 s, quick entrance and normal attacks', () => {
  expect(battleLength(false)).toBe(30);
  expect(battleLength(true)).toBe(35);
  for (const [card, boss] of [[19, false], [2, false], [16, true], [21, true], [32, true]] as const) {
    const e = spawn(card);
    expect(e).toMatchObject({ boss, hp: boss ? 74 : 36, max: boss ? 74 : 36, limit: boss ? 35 : 30 });
    expect(advance(e, 0.39, none).act).toBe('spawn');
    const roar = advance(e, 0.4, none);
    expect(roar.act).toBe('roar');
    const roarTime = boss ? 1.4 : 1.0;
    expect(advance(roar, 0.4 + roarTime - 0.01, none).act).toBe('roar');
    expect(advance(roar, 0.4 + roarTime + 1e-9, none).act).toBe('idle');
    // First normal attack at 3 s, then every 4.5 s (boss 4 s).
    expect(advance(idle(card), 2.99, none).act).toBe('idle');
    const attack = advance(idle(card), 3, none);
    expect(attack.act).toBe('attack');
    expect(attack.nextNormal).toBe(3 + (boss ? 4 : 4.5));
  }
});
it('super armour: the special starts mid-combo and attacks cannot cancel it, while normal attacks still yield', () => {
  expect(interrupt(advance(idle(), 3, none)).act).toBe('idle');
  const busy = advance(idle(), 7, none, true);
  expect(busy.act).toBe('charge');
  expect(interrupt(busy).act).toBe('charge');
  const firing = { ...busy, act: 'fire' as const };
  expect(interrupt(firing).act).toBe('fire');
  // Hits still land on the charging kaiju without breaking the warning.
  const hit = strike(busy, 'axe');
  expect(hit).toMatchObject({ act: 'charge', hp: busy.hp - 1 });
  // A busy player still gets no normal attacks.
  expect(advance(idle(), 3, none, true).act).toBe('idle');
  expect(strike(idle(), 'ram').act).toBe('knock');
});
it('finishing lock: melee, train and counters stop at 1 HP; only the ready beam or a reflection finishes', () => {
  let e: Enemy = { ...idle(), now: 10 };
  for (let i = 0; i < 80; i++) e = strike(e, i % 3 ? 'spin' : i % 2 ? 'ram' : 'counter');
  expect(e.hp).toBe(1);
  expect(e.act).not.toBe('down');
  expect(beamReady(e)).toBe(true);
  // An early beam only scratches (15%) and cannot finish.
  const fresh = { ...idle(), now: 5 };
  expect(beamReady(fresh)).toBe(false);
  expect(strike(fresh, 'beam').hp).toBe(fresh.max - 5);
  expect(strike({ ...fresh, hp: 3 }, 'beam').act).toBe('down');
  expect(strike({ ...fresh, hp: 2, max: 36 }, 'spin').hp).toBe(1);
  // HP at or under 25% lights the beam; the clock alone never does.
  expect(beamReady({ ...fresh, hp: 9 })).toBe(true);
  expect(beamReady({ ...fresh, hp: 10 })).toBe(false);
  expect(beamReady({ ...fresh, now: 20 })).toBe(false);
  expect(beamReady({ ...spawn(16), now: 23.9 })).toBe(false);
  expect(beamReady({ ...spawn(16), now: 24 })).toBe(false);
  expect(strike({ ...fresh, now: 20 }, 'beam').act).not.toBe('down');
  // A reflected special may land the final blow.
  expect(strike({ ...fresh, hp: 10 }, 'reflect').act).toBe('down');
  // Last chance at 27 s (boss 32 s).
  expect(lastChance({ ...fresh, now: 26.9 })).toBe(false);
  expect(lastChance({ ...fresh, now: 27 })).toBe(true);
  expect(lastChance({ ...spawn(26), now: 32 })).toBe(true);
});
it('short knockout scene: thud 1.4, sparks 1.6, explode 2.5, purify 3.0, exit 4.2 (boss 4.8)', () => {
  const down = strike({ ...idle(), hp: 1, now: 0 }, 'reflect');
  expect(down.act).toBe('down');
  expect(downTime({ ...down, now: 0.3 }, false)).toBeLessThan(0.1);
  expect(downTime({ ...down, now: 0.3 }, true)).toBe(0.3);
  expect([0, 1.41, 1.7, 2.6, 3.1].map((now) => sceneCue({ ...down, now }, false))).toEqual([
    'down',
    'thud',
    'sparks',
    'explode',
    'purify',
  ]);
  expect([1.4, 1.6, 2.5, 3.0].map((now) => sceneTime({ ...down, now }, true))).toEqual([1.9, 2.2, 3.5, 4.15]);
  expect(exitTime(down)).toBe(4.2);
  expect(exitTime(spawn(26))).toBe(4.8);
  expect(conclude(down).act).toBe('victory');
});
it('specials: two for a normal kaiju (7, 18 s), three for a boss (6.5, 16.5, 26.5 s) with a longer warning after two misses', () => {
  for (const card of [19, 26]) {
    const pace = tempo(spawn(card).boss);
    let e = spawn(card);
    const starts: number[] = [],
      durations: number[] = [];
    for (let i = 0; i <= 25 * 40; i++) {
      const next = advance(e, i / 25, none);
      if (e.act !== 'charge' && next.act === 'charge') {
        starts.push(next.start);
        durations.push(warningTime(e.card, e.misses));
      }
      e = next;
    }
    expect(starts).toHaveLength(pace.specials);
    expect(starts[0]).toBeCloseTo(pace.firstSpecial, 1);
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(pace.specialEvery - 0.05);
    expect(durations).toEqual(pace.specials === 3 ? [2, 2, 3] : [2, 2]);
    expect(e.act).toBe('idle');
    expect(e.hp).toBe(e.max);
  }
});
it('every card at timeout preserves remaining HP, even mid-special or mid-combo', () => {
  for (const spec of Object.values(kaiju)) {
    for (const input of [shield, jump, none, { guard: true, airborne: true }]) {
      for (const busy of [false, true]) {
        let e = spawn(spec.card);
        for (let i = 1; i < e.limit * 10; i++) e = advance(e, i / 10, input, busy);
        const atLimit = advance(e, e.limit, input, busy);
        expect(atLimit.hp).toBe(e.hp);
        expect(atLimit.impact).toBe(e.impact);
        if (e.hp > 0) expect(conclude(atLimit).act).toBe('idle');
      }
      const limit = battleLength(spawn(spec.card).boss);
      const charging = advance(idle(spec.card), limit - 0.1, input);
      expect(charging.act).toBe('charge');
      const escaped = advance(charging, limit, input, true);
      expect(escaped.act).toBe('idle');
      expect(strike(escaped, 'beam').hp).toBe(charging.hp);
    }
  }
});
