import { describe, expect, it } from 'vitest';
import {
  createMaze, generateMaze, mazeAt, mazeDistances, mazeHintRing, mazeLevels, mazeLocked, mazePath, mazeRoadPx, mazeRuns,
  mazeStart, mazeStep, mazeVoices, type MazeQuestion, type MazeState,
} from './maze';
import { voiceIds } from '../audio/voice';

const levels = [1, 2, 3] as const;
const asQuestion = (level: 1 | 2 | 3, seed: number) => ({ ...createMaze(level, () => 0), ...generateMaze(level, seed) }) as MazeQuestion;

/** Drives the train cell by cell along `cells`, failing on any refused step. */
function drive(q: MazeQuestion, s: MazeState, cells: number[]) {
  const seen: string[] = [];
  for (const c of cells) {
    const r = mazeStep(q, s, c);
    expect(r.events, `step ${mazeAt(s)}→${c}`).not.toContain('wall');
    seen.push(...r.events);
    s = r.state;
  }
  return { s, seen };
}

describe('🌀 めいろ generator (2000 seeds × Lv1-3)', () => {
  it('is a spanning tree with one route, a leaf gate, reachable items and dead ends in range', () => {
    for (const level of levels) {
      const cfg = mazeLevels[level];
      const missions = new Set<string>();
      for (let seed = 1; seed <= 2000; seed++) {
        const m = generateMaze(level, seed);
        const n = m.cols * m.rows;
        expect([m.cols, m.rows]).toEqual([cfg.cols, cfg.rows]);
        // Every cell is reachable (BFS) and edges = cells − 1: a tree, so exactly one route.
        const { dist } = mazeDistances(m, m.start);
        expect(dist.every(d => d >= 0), `Lv${level} seed ${seed} reach`).toBe(true);
        expect(m.adj.reduce((sum, a) => sum + a.length, 0) / 2).toBe(n - 1);
        for (let c = 0; c < n; c++) for (const v of m.adj[c]) {
          expect(m.adj[v]).toContain(c);
          const [x, y, vx, vy] = [c % m.cols, Math.floor(c / m.cols), v % m.cols, Math.floor(v / m.cols)];
          expect(Math.abs(x - vx) + Math.abs(y - vy)).toBe(1);
        }
        expect(m.path[0]).toBe(m.start);
        expect(m.path.at(-1)).toBe(m.goal);
        expect(m.path.length).toBeGreaterThanOrEqual(cfg.minPath);
        expect(dist[m.goal]).toBe(m.path.length - 1);
        // The gate is a leaf: nothing can lie behind it.
        expect(m.adj[m.goal]).toHaveLength(1);
        expect(m.dead.length).toBeGreaterThanOrEqual(cfg.dead[0]);
        expect(m.dead.length).toBeLessThanOrEqual(cfg.dead[1]);
        // Every item is reachable without passing the gate.
        const noGate = { adj: m.adj.map((a, c) => c === m.goal ? [] : a.filter(v => v !== m.goal)) };
        const free = mazeDistances(noGate, m.start).dist;
        for (const c of Object.keys(m.items).map(Number)) {
          expect(c).not.toBe(m.start);
          expect(c).not.toBe(m.goal);
          expect(free[c], `Lv${level} seed ${seed} item ${c}`).toBeGreaterThanOrEqual(0);
        }
        const kinds = Object.values(m.items).map(i => i.t);
        if (level === 1) {
          expect(kinds.filter(t => t === 'star')).toHaveLength(2);
          expect(kinds.filter(t => t === 'rock')).toHaveLength(m.dead.length);
        }
        if (level === 2) {
          expect(kinds).toContain('kaiju');
          expect(m.blocked.length).toBe(1);
          for (const [a, b] of m.blocked) expect(m.adj[a]).not.toContain(b);
        }
        if (level === 3) {
          missions.add(m.mission!);
          if (m.mission === 'core') {
            expect(kinds.filter(t => t === 'core')).toHaveLength(1);
            const core = Number(Object.keys(m.items).find(c => m.items[+c].t === 'core'));
            // The core sits at a dead end off the route: a detour is needed.
            expect(m.dead).toContain(core);
            expect(m.path).not.toContain(core);
          } else {
            const nums = Object.entries(m.items).filter(([, i]) => i.t === 'num').map(([, i]) => i.n).sort();
            expect(nums).toEqual([1, 2, 3]);
          }
        }
      }
      if (level === 3) expect(missions).toEqual(new Set(['core', 'order']));
    }
  }, 60000);
  it('keeps every road at least 48 px wide on a 390 px phone (5 columns)', () => {
    // 390 px minus the page padding (2 × 14) and the board frame: about 350 px for the board.
    for (const level of levels) expect(mazeRoadPx({ cols: mazeLevels[level].cols }, 350)).toBeGreaterThanOrEqual(48);
  });
  it('is the same maze for the same seed and a different one within a mission', () => {
    expect(generateMaze(2, 77)).toEqual(generateMaze(2, 77));
    const avoid = new Set<string>();
    let r = 0.123;
    const rng = () => (r = (r * 9301 + 0.49297) % 1);
    const seeds = Array.from({ length: 4 }, () => { const q = createMaze(1, rng, avoid); avoid.add(`maze:1:${q.seed}`); return q.seed; });
    expect(new Set(seeds).size).toBe(4);
  });
});

describe('🌀 めいろ play', () => {
  it('reaches the goal along the route, collecting every star, with no bumps', () => {
    for (const level of levels) for (let seed = 1; seed <= 300; seed++) {
      const q = asQuestion(level, seed);
      if (q.mission) continue;
      const { s, seen } = drive(q, mazeStart(q), q.path.slice(1));
      expect(s.won).toBe(true);
      expect(s.bumps).toBe(0);
      expect(seen.at(-1)).toBe('goal');
      expect(s.stars.length).toBe(Object.values(q.items).filter(i => i.t === 'star').length);
    }
  });
  it('bounces at dead ends, rewinds the rail on the way back and never loses the trail', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const q = asQuestion(2, seed);
      const tip = q.dead[0];
      const there = mazePath(q, q.start, tip)!;
      const { s, seen } = drive(q, mazeStart(q), there.slice(1));
      expect(seen.at(-1)).toBe('dead');
      expect(s.bumps).toBe(1);
      expect(s.trail).toEqual(there);
      // Back to the start: the rail rewinds cell by cell.
      const { s: home } = drive(q, s, there.slice(0, -1).reverse());
      expect(home.trail).toEqual([q.start]);
      // A wall is refused.
      const wall = Array.from({ length: q.cols * q.rows }, (_, c) => c).find(c => c !== q.start && !q.adj[q.start].includes(c))!;
      expect(mazeStep(q, home, wall).events).toEqual(['wall']);
    }
  });
  it('Lv3: the gate stays locked until the core or ① → ② → ③, items count on the way back too', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const q = asQuestion(3, seed);
      let s = mazeStart(q);
      // Straight to the gate: refused.
      const toGate = drive(q, s, q.path.slice(1, -1)).s;
      const locked = mazeStep(q, toGate, q.goal);
      expect(locked.events).toEqual(['locked']);
      expect(mazeLocked(q, locked.state)).toBe(true);
      // Visit the targets in order (each time from where the train is), then the gate.
      const targets = q.mission === 'core'
        ? [Number(Object.keys(q.items).find(c => q.items[+c].t === 'core'))]
        : [1, 2, 3].map(n => Number(Object.keys(q.items).find(c => q.items[+c].n === n)));
      for (const t of targets) {
        const route = mazePath(q, mazeAt(s), t)!;
        s = drive(q, s, route.slice(1)).s;
      }
      expect(mazeLocked(q, s)).toBe(false);
      s = drive(q, s, mazePath(q, mazeAt(s), q.goal)!.slice(1)).s;
      expect(s.won).toBe(true);
    }
  });
  it('a ③ passed while coming back from a dead end still counts', () => {
    let checked = 0;
    for (let seed = 2; seed <= 2000 && checked < 20; seed += 2) {
      const q = asQuestion(3, seed);
      const three = Number(Object.keys(q.items).find(c => q.items[+c].n === 3));
      const one = Number(Object.keys(q.items).find(c => q.items[+c].n === 1));
      const two = Number(Object.keys(q.items).find(c => q.items[+c].n === 2));
      // Find a case where the way back from ② passes ③.
      let s = drive(q, mazeStart(q), mazePath(q, q.start, one)!.slice(1)).s;
      s = drive(q, s, mazePath(q, one, two)!.slice(1)).s;
      const home = mazePath(q, two, q.goal)!;
      if (!home.includes(three)) continue;
      checked++;
      const { s: end } = drive(q, s, home.slice(1));
      expect(end.won).toBe(true);
    }
    expect(checked).toBeGreaterThan(0);
  });
  it('tap runs stop at forks, items and the goal, and the hint ring points along the right route', () => {
    for (const level of levels) for (let seed = 1; seed <= 200; seed++) {
      const q = asQuestion(level, seed);
      let s = mazeStart(q);
      // Ride ring to ring along the hint only: always reaches the goal.
      for (let guard = 0; guard < 60 && !s.won; guard++) {
        const ring = mazeHintRing(q, s)!;
        expect(ring, `Lv${level} seed ${seed}`).toBeDefined();
        const { cells, ends } = mazeRuns(q, mazeAt(s));
        expect(ends).toContain(ring);
        expect(cells.has(ring)).toBe(true);
        const route = mazePath(q, mazeAt(s), ring)!;
        for (const c of route.slice(1, -1)) expect(q.adj[c].length === 2 && !q.items[c] && c !== q.goal).toBe(true);
        s = drive(q, s, route.slice(1)).s;
      }
      expect(s.won).toBe(true);
    }
  });
  it('has a recorded voice for every maze line', () => {
    for (const line of mazeVoices()) expect(voiceIds(line), line).toBeTruthy();
  });
});
