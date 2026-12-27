import { describe, expect, test } from 'vitest';
import { combos, drain, ENTRANCE_MS, finisher, FOE_CONTACT_MS, FOE_HP, FULL, HOLD_MS, newGiant, pinch, press, release, stepGiant, strikes, SUPER, superReady, swipe, TELE_MS, type Giant, type GiantEvent } from './giantFight';

const ready = () => { const g = newGiant(19); stepGiant(g, ENTRANCE_MS + 20); return g; };
const run = (g: Giant, ms: number) => stepGiant(g, g.now + ms);
const tap = (g: Giant, y = .5) => { press(g, y); release(g); };
const watch = (g: Giant) => { const from = g.seq; return () => { const out: GiantEvent[] = []; drain(g, from, e => out.push(e)); return out; }; };

test('the entrance plays by itself and any tap skips it', () => {
  const g = newGiant();
  run(g, 500);
  expect(g.phase).toBe('entrance');
  tap(g);
  expect(g.phase).toBe('fight');
  expect(ready().phase).toBe('fight');
});

describe('direct strikes', () => {
  test.each([['high', .05], ['mid', .5], ['low', .97]] as const)('%s taps run their own four-hit combo', (height, y) => {
    const g = ready(), seen: string[] = [];
    g.foeNext = Infinity;
    for (let i = 0; i < 4; i++) {
      tap(g, y);
      seen.push(g.hero!.strike);
      run(g, strikes[g.hero!.strike].ms + 40);
    }
    expect(seen).toEqual(combos[height]);
    expect(g.hits).toBe(4);
    tap(g, y);
    expect(g.hero!.strike).toBe(combos[height][0]);
  });
  test('a tap 350 ms early is kept, an older one is dropped, and a pause restarts the combo', () => {
    const g = ready();
    g.foeNext = Infinity;
    tap(g);
    run(g, 100);
    tap(g);
    run(g, 260);
    expect(g.hero!.strike).toBe('straight');
    run(g, 3000);
    tap(g);
    expect(g.hero!.strike).toBe('handChop');
    g.hero!.strike = 'toss';
    tap(g);
    run(g, 800);
    expect(g.hero).toBeNull();
  });
  test('a swipe at the foe flies in; a swipe away dodges and arms two alternating counters', () => {
    const g = ready();
    g.foeNext = Infinity;
    for (const [dx, dy] of [[80, 0], [0, -80], [50, -50]]) { swipe(g, dx, dy); expect(g.hero!.strike).toBe('flight'); }
    run(g, 800);
    const counters: string[] = [];
    for (const [dx, dy] of [[-80, 0], [0, 80]]) {
      swipe(g, dx, dy);
      expect(g.dodge?.dir).toBe(dx ? 'back' : 'side');
      run(g, 440);
      tap(g);
      counters.push(g.hero!.strike);
      run(g, 900);
    }
    expect(counters).toEqual(['starDisc', 'boltChop']);
  });
  test('holding sends a stream of stars until the finger lifts', () => {
    const g = ready();
    g.foeNext = Infinity;
    press(g, .5);
    run(g, HOLD_MS + 900);
    const count = g.hits;
    expect(count).toBeGreaterThan(3);
    release(g);
    run(g, 1000);
    expect(g.hits - count).toBeLessThanOrEqual(1);
  });
});

test('the foe warns first; dodging pays, standing still hurts, and the hero never falls', () => {
  const g = ready();
  g.foeNext = g.now;
  run(g, 40);
  expect(g.foe).toBe('tele');
  run(g, TELE_MS + FOE_CONTACT_MS - 200);
  swipe(g, -80, 0);
  const events = watch(g);
  run(g, 400);
  expect(events().map(e => e.type)).toContain('evade');
  expect(g.hp).toBe(100);
  expect(g.gauge).toBe(20);
  const idle = ready(), log = watch(idle);
  run(idle, 90000);
  expect(idle.hp).toBe(8);
  expect(idle.phase).toBe('fight');
  expect(pinch(idle)).toBe(true);
  expect(log().filter(e => e.type === 'pulse').length).toBeGreaterThan(3);
});

test('mashing fills the gauge, only the finisher wins, and it lands on time', () => {
  const g = ready();
  expect(finisher(g)).toBe(false);
  let supers = 0;
  for (let i = 0; i < 900 && g.phase !== 'won'; i++) {
    if (finisher(g)) {
      supers++;
      const before = g.foeHp;
      run(g, SUPER.contact - 40);
      expect(g.foeHp).toBe(before);
      run(g, 60);
      expect(g.foeHp).toBe(Math.max(0, before - 130));
    } else if (g.phase === 'fight') { expect(g.foeHp).toBeGreaterThan(0); tap(g); }
    run(g, 150);
  }
  expect(g.phase).toBe('won');
  expect(g.foeHp).toBe(0);
  expect(supers).toBeGreaterThanOrEqual(1);
  expect(g.now).toBeLessThan(60000);
});

test('one very long frame cannot skip a contact, and events are read once', () => {
  const g = ready();
  g.foeNext = Infinity;
  tap(g);
  run(g, 100000);
  expect(g.foeHp).toBe(FOE_HP - strikes.handChop.damage);
  let n = 0;
  const cursor = drain(g, 0, () => n++);
  expect(n).toBeGreaterThan(2);
  expect(drain(g, cursor, () => n = -1)).toBe(cursor);
  expect(n).toBeGreaterThan(2);
  g.gauge = FULL;
  expect(superReady(g)).toBe(true);
});
