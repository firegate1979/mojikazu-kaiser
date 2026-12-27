import { describe, expect, it } from 'vitest';
import {
  createDots, dotAt, dotEdges, dotFigures, dotLabel, dotLabels, dotLevels, dotsAssist, dotsGold, dotsStart, dotsTouch, dotsVoices,
  figureById, labelAt, pickFigure, recordDots, type DotsState,
} from './dots';
import { kana } from './curriculum';
import { answerEnergy } from './fullCharge';
import { voiceIds } from '../audio/voice';
import type { DotsRecord } from './brainTypes';

function seeded(seed: number) {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const segDist = ([px, py]: [number, number], [ax, ay]: [number, number], [bx, by]: [number, number]) => {
  const vx = bx - ax, vy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
};

describe('⭐ てんつなぎ figures', () => {
  it('has 26 figures: Lv1 6 (3–5 dots), Lv2 10 (6–10), Lv3 6 (7–15, from 11 or 1), Lv4 4 kana rows (5)', () => {
    const count = (lv: number) => dotFigures.filter(f => f.lv === lv);
    expect(dotFigures).toHaveLength(26);
    expect(count(1)).toHaveLength(6);
    expect(count(2)).toHaveLength(10);
    expect(count(2).filter(f=>f.start===5).map(dotLabels)).toEqual([
      ['5','6','7','8','9','10'],['5','6','7','8','9','10'],
    ]);
    expect(count(3)).toHaveLength(6);
    expect(count(4)).toHaveLength(4);
    for (const f of count(1)) expect(f.pts.length).toBeGreaterThanOrEqual(3), expect(f.pts.length).toBeLessThanOrEqual(5);
    for (const f of count(2)) expect(f.pts.length).toBeGreaterThanOrEqual(6), expect(f.pts.length).toBeLessThanOrEqual(10);
    for (const f of count(3)) expect(f.pts.length).toBeGreaterThanOrEqual(7), expect(f.pts.length).toBeLessThanOrEqual(15);
    for (const f of count(4)) expect(f.pts).toHaveLength(5);
    expect(count(3).filter(f => f.start === 11).map(f => f.id)).toEqual(expect.arrayContaining(['shuttle', 'dragon']));
    expect(new Set(dotFigures.map(f => f.id)).size).toBe(26);
    expect(new Set(dotFigures.map(f => f.name)).size).toBe(26);
  });
  it('keeps every dot inside 0..100 and at least two hit radii from every other dot', () => {
    for (const f of dotFigures) {
      const hit = dotLevels[f.lv].hit;
      for (const [x, y] of f.pts) {
        expect(x, f.id).toBeGreaterThanOrEqual(0); expect(x, f.id).toBeLessThanOrEqual(100);
        expect(y, f.id).toBeGreaterThanOrEqual(0); expect(y, f.id).toBeLessThanOrEqual(100);
      }
      for (let i = 0; i < f.pts.length; i++) for (let j = i + 1; j < f.pts.length; j++)
        expect(Math.hypot(f.pts[i][0] - f.pts[j][0], f.pts[i][1] - f.pts[j][1]), `${f.id} ${i}-${j}`).toBeGreaterThanOrEqual(hit * 2);
    }
  });
  it('a straight stroke to the next dot never brushes a later dot (no false slip while tracing)', () => {
    for (const f of dotFigures) {
      const hit = dotLevels[f.lv].hit;
      for (let i = 0; i + 1 < f.pts.length; i++) for (let j = i + 2; j < f.pts.length; j++)
        expect(segDist(f.pts[j], f.pts[i], f.pts[i + 1]), `${f.id} ${i}→${i + 1} passes ${j}`).toBeGreaterThan(hit);
    }
  });
  it('labels are unique, sit inside the board and run in order (numbers, 11→20, あいうえお…)', () => {
    for (const f of dotFigures) {
      const labels = dotLabels(f);
      expect(new Set(labels).size, f.id).toBe(labels.length);
      for (let i = 0; i < labels.length; i++) {
        const [x, y] = labelAt(f, i);
        expect(x).toBeGreaterThanOrEqual(-6); expect(x).toBeLessThanOrEqual(106);
        expect(y).toBeGreaterThanOrEqual(-6); expect(y).toBeLessThanOrEqual(108);
      }
      if (f.labels) {
        const at = kana.indexOf(f.labels[0]);
        expect(at % 5, f.id).toBe(0);
        expect(f.labels).toEqual(kana.slice(at, at + 5));
      } else expect(labels.map(Number)).toEqual(labels.map((_, i) => (f.start ?? 1) + i));
    }
    expect(dotFigures.filter(f => f.labels).map(f => f.labels![0])).toEqual(['あ', 'か', 'さ', 'た']);
    expect(Math.max(...dotFigures.filter(f => !f.labels).flatMap(f => dotLabels(f).map(Number)))).toBeLessThanOrEqual(20);
  });
  it('closes every outline back to the first dot (a star sign may close on its bowl)', () => {
    for (const f of dotFigures) {
      const edges = dotEdges(f);
      expect(edges.length, f.id).toBe(f.pts.length - ((f.closeTo ?? 0) < 0 ? 1 : 0));
    }
    expect(dotEdges(figureById('dipper')!).at(-1)).toEqual([6, 3]);
  });
  it('records every line it can say', () => {
    const missing = dotsVoices().filter(line => !voiceIds(line));
    expect(missing).toEqual([]);
  });
});

describe('⭐ てんつなぎ play', () => {
  const sword = figureById('sword')!;
  it('connects the next dot, lights the right one for a wrong dot (counted once) and ignores old dots', () => {
    let s: DotsState = dotsStart();
    let r = dotsTouch(sword, s, 0); expect(r.event).toBe('connect'); s = r.state;
    r = dotsTouch(sword, s, 3); expect(r.event).toBe('wrong'); s = r.state;
    expect(s.misses).toBe(1);
    r = dotsTouch(sword, s, 3); expect(r.event).toBe('none');
    r = dotsTouch(sword, s, 0); expect(r.event).toBe('none');
    for (const i of [1, 2]) { r = dotsTouch(sword, s, i); expect(r.event).toBe('connect'); s = r.state; }
    r = dotsTouch(sword, s, 3); expect(r.event).toBe('done'); s = r.state;
    expect(s).toMatchObject({ idx: 4, misses: 1, done: true });
    expect(dotsTouch(sword, s, 0).event).toBe('none');
  });
  it('finds the dot under a finger within the hit radius only', () => {
    expect(dotAt(sword, { x: 50 + 6, y: 4 + 6 })).toBe(0);
    expect(dotAt(sword, { x: 50, y: 30 })).toBe(-1);
    expect(dotAt(sword, { x: 50, y: 4 }, 1)).toBe(-1);
  });
  it('thins the assist after a clear without slips, steps back after two or more, and keeps the best rank', () => {
    let p: Record<string, DotsRecord> = {};
    p = recordDots(p, 'sword', 0, 0);
    expect(p.sword).toEqual({ assist: 1, rank: 1, plays: 1 });
    p = recordDots(p, 'sword', 1, 0);
    expect(p.sword).toEqual({ assist: 2, rank: 2, plays: 2 });
    p = recordDots(p, 'sword', 2, 0);
    expect(p.sword).toEqual({ assist: 2, rank: 3, plays: 3 });
    p = recordDots(p, 'sword', 2, 1);
    expect(p.sword).toEqual({ assist: 2, rank: 3, plays: 4 });
    p = recordDots(p, 'sword', 2, 3);
    expect(p.sword).toEqual({ assist: 1, rank: 3, plays: 5 });
    expect(dotsGold(p)).toBe(1);
    expect(recordDots(p, 'nope', 0, 0)).toEqual(p);
  });
  it('starts a new figure at the thinnest assist its level has reached, never below the level default', () => {
    expect(dotsAssist(figureById('star')!, {})).toBe(0);
    expect(dotsAssist(figureById('shinkansen')!, {})).toBe(1);
    expect(dotsAssist(figureById('star')!, { sword: { assist: 2, rank: 3, plays: 3 } })).toBe(2);
    expect(dotsAssist(figureById('star')!, { shinkansen: { assist: 2, rank: 3, plays: 3 } })).toBe(0);
    expect(dotsAssist(figureById('sword')!, { sword: { assist: 1, rank: 2, plays: 3 } })).toBe(1);
  });
  it('asks new and not-yet-gold figures first; Lv4 prefers the rows the child knows', () => {
    const lv1 = dotFigures.filter(f => f.lv === 1);
    const progress = Object.fromEntries(lv1.filter(f => f.id !== 'crown').map(f => [f.id, { assist: 2, rank: 3, plays: 3 } as DotsRecord]));
    for (let seed = 0; seed < 20; seed++) expect(pickFigure(1, seeded(seed), new Set(), { dotsProgress: progress }).id).toBe('crown');
    for (let seed = 0; seed < 20; seed++) expect(pickFigure(4, seeded(seed), new Set(), { known: [...'さしすせそ'] }).id).toBe('kana-sa');
    expect(pickFigure(1, seeded(1), new Set(['dots:crown']), { dotsProgress: progress }).id).not.toBe('crown');
  });
  it('builds a question with the figure, assist, rank, gold count and its badge', () => {
    const q = createDots(3, seeded(3), new Set(), { dotsProgress: { shuttle: { assist: 2, rank: 2, plays: 1 }, armor: { assist: 2, rank: 3, plays: 2 } } });
    expect(q.kind).toBe('dots');
    expect(q.level).toBe(3);
    expect(q.gold).toBe(1);
    expect(q.total).toBe(24);
    const f = figureById(q.figure)!;
    expect(f.lv).toBe(3);
    expect(q.badge.text).toBe(`${dotLabel(f, 0)}→${dotLabel(f, 1)}→${dotLabel(f, 2)}`);
    for (const line of [q.voice, q.hint, q.win]) expect(voiceIds(line), line).toBeTruthy();
  });
  it('is a full charge only for ⚡ イッパツ・レーザー (no guide, no slip)', () => {
    const q = createDots(1, seeded(1));
    expect(answerEnergy({ ...q, assist: 2 as const }, true, 0, 0)).toBe(4);
    expect(answerEnergy({ ...q, assist: 1 as const }, true, 0, 0)).toBe(2);
    expect(answerEnergy({ ...q, assist: 2 as const }, true, 0, 1)).toBe(2);
  });
});
