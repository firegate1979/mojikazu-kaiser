import { describe, expect, it } from 'vitest';
import {
  createTangram, norm, pickPuzzle, pieceBox, polyArea, prepare, recordTangram, rotPt, tangramBoard, tangramFit, tangramGuide,
  tangramPuzzles, tangramStep, tangramVoices, type Pt,
} from './tangram';
import { answerEnergy } from './fullCharge';
import { voiceIds } from '../audio/voice';
import type { TangramRecord } from './brainTypes';

function seeded(seed: number) {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function inside(poly: readonly Pt[], x: number, y: number) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
/** Raster: summed area of the polygons and the area covered twice or more. */
function raster(polys: readonly Pt[][], step = 0.02) {
  const all = polys.flat();
  const [x0, x1] = [Math.min(...all.map(p => p[0])), Math.max(...all.map(p => p[0]))];
  const [y0, y1] = [Math.min(...all.map(p => p[1])), Math.max(...all.map(p => p[1]))];
  let union = 0, twice = 0;
  for (let x = x0 + step * 0.513; x < x1; x += step) for (let y = y0 + step * 0.487; y < y1; y += step) {
    const n = polys.filter(p => inside(p, x, y)).length;
    if (n) union++;
    if (n > 1) twice++;
  }
  return { union: union * step * step, twice: twice * step * step };
}

describe('🧩 タングラム puzzles', () => {
  it('has 16 silhouettes: Lv1 2 pieces, Lv2 3–4, Lv3 4–5, Lv4 the classic seven', () => {
    expect(tangramPuzzles).toHaveLength(16);
    for (const p of tangramPuzzles) {
      const n = p.slots.length;
      if (p.lv === 1) expect(n).toBe(2);
      if (p.lv === 2) expect([3, 4]).toContain(n);
      if (p.lv === 3) expect([4, 5]).toContain(n);
      if (p.lv === 4) expect(p.slots.map(([t]) => t).sort().join('')).toBe('LLMPQSS');
    }
    expect([1, 2, 3, 4].map(lv => tangramPuzzles.filter(p => p.lv === lv).length)).toEqual([4, 4, 4, 4]);
    expect(new Set(tangramPuzzles.map(p => p.id)).size).toBe(16);
  });
  it('works out every slot turn (45° steps) from its shape', () => {
    for (const p of tangramPuzzles) {
      const prep = prepare(p);
      expect(prep.ok, p.id).toBe(true);
      for (const s of prep.slots) {
        expect(s.rot % 45).toBe(0);
        const local = s.poly.map(([x, y]) => [x - s.c.x, y - s.c.y]);
        const turned = prep.canon[s.type].map(q => rotPt(q, s.rot));
        for (const q of turned) expect(local.some(v => Math.hypot(v[0] - q[0], v[1] - q[1]) < 0.02), `${p.id} ${s.i}`).toBe(true);
      }
      // Within one silhouette, pieces of one type are the same shape (same area).
      for (const s of prep.slots) expect(polyArea(s.poly)).toBeCloseTo(polyArea(prep.canon[s.type]), 6);
    }
  });
  it('never overlaps two slots, and the seven-piece shadows cover exactly a 4×4 square', () => {
    for (const p of tangramPuzzles) {
      const polys = p.slots.map(([, poly]) => poly);
      const sum = polys.reduce((s, poly) => s + polyArea(poly), 0);
      const { union, twice } = raster(polys);
      expect(twice, p.id).toBeLessThan(0.01 * sum);
      expect(union / sum, p.id).toBeGreaterThan(0.985);
      expect(union / sum, p.id).toBeLessThan(1.015);
      if (p.lv === 4) expect(sum, p.id).toBeCloseTo(16, 6);
    }
  });
  it('knows each shape’s symmetry: a square fits at any 90°, a rectangle or parallelogram also at 180°', () => {
    const emblem = prepare(tangramPuzzles.find(p => p.id === 'emblem')!);
    expect(emblem.sym).toMatchObject({ Q: 90, P: 180, L: 360, M: 360, S: 360 });
    const q = emblem.slots.find(s => s.type === 'Q')!;
    for (const r of [0, 90, 180, 270]) expect(tangramFit(emblem, 'Q', q.rot + r, q)).toBe('ok');
    expect(tangramFit(emblem, 'Q', q.rot + 45, q)).toBe('turn');
    const par = emblem.slots.find(s => s.type === 'P')!;
    expect(tangramFit(emblem, 'P', par.rot + 180, par)).toBe('ok');
    expect(tangramFit(emblem, 'P', par.rot + 90, par)).toBe('turn');
    const big = emblem.slots.filter(s => s.type === 'L');
    // Either large triangle fits either large slot when turned that slot's way.
    expect(tangramFit(emblem, 'L', big[1].rot, big[1])).toBe('ok');
    expect(tangramFit(emblem, 'L', big[0].rot, big[1])).toBe('turn');
    expect(tangramFit(emblem, 'S', big[0].rot, big[0])).toBe('no');
    const train = prepare(tangramPuzzles.find(p => p.id === 'shinkansen')!);
    const body = train.slots.find(s => s.type === 'BD')!;
    expect(train.sym.BD).toBe(180);
    expect(tangramFit(train, 'BD', body.rot + 180, body)).toBe('ok');
    expect(tangramFit(train, 'BD', body.rot + 90, body)).toBe('turn');
    // Lv1–2: pieces turn themselves as they snap.
    const shield = prepare(tangramPuzzles.find(p => p.id === 'shield')!);
    expect(tangramFit(shield, 'T', 0, shield.slots[1])).toBe('ok');
  });
  it('lays the tray out without overlaps beside or below the shadow, inside the board', () => {
    for (const p of tangramPuzzles) for (const [wide, minTrayWidth] of [[false, 0], [true, 0], [true, 14]] as const) for (let seed = 0; seed < 4; seed++) {
      const prep = prepare(p);
      const q = createTangram(p.lv, seeded(seed), new Set(tangramPuzzles.filter(o => o.lv === p.lv && o.id !== p.id).map(o => `tangram:${o.id}`)));
      expect(q.puzzle).toBe(p.id);
      const B = tangramBoard(prep, q, wide, minTrayWidth);
      const boxes = prep.slots.map((s, i) => {
        const b = pieceBox(prep, s.type, q.spawn[i]);
        return { x0: B.homes[i].x + b.minx, y0: B.homes[i].y + b.miny, x1: B.homes[i].x + b.minx + b.w, y1: B.homes[i].y + b.miny + b.h };
      });
      for (const b of boxes) {
        expect(b.x0).toBeGreaterThanOrEqual(-1e-6); expect(b.x1).toBeLessThanOrEqual(B.w + 1e-6);
        expect(b.y0).toBeGreaterThanOrEqual(-1e-6); expect(b.y1).toBeLessThanOrEqual(B.h + 1e-6);
        // Never on top of the shadow.
        const sil = { x0: B.ox, y0: B.oy, x1: B.ox + prep.w, y1: B.oy + prep.h };
        expect(b.x1 <= sil.x0 + 1e-6 || b.x0 >= sil.x1 - 1e-6 || b.y1 <= sil.y0 + 1e-6 || b.y0 >= sil.y1 - 1e-6, `${p.id} wide=${wide}`).toBe(true);
      }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const [u, v] = [boxes[i], boxes[j]];
        expect(Math.min(u.x1, v.x1) - Math.max(u.x0, v.x0) <= 1e-6 || Math.min(u.y1, v.y1) - Math.max(u.y0, v.y0) <= 1e-6, `${p.id} ${i}/${j}`).toBe(true);
      }
    }
  });
  it('spawns Lv3–4 pieces turned away from the answer (by a turn that really looks different)', () => {
    for (const p of tangramPuzzles) for (let seed = 0; seed < 6; seed++) {
      const others = new Set(tangramPuzzles.filter(o => o.lv === p.lv && o.id !== p.id).map(o => `tangram:${o.id}`));
      const q = createTangram(p.lv, seeded(seed), others);
      const prep = prepare(p);
      const step = tangramStep[p.lv];
      prep.slots.forEach((s, i) => {
        expect(norm(q.spawn[i]) % 45).toBe(0);
        if (!step) expect(q.spawn[i]).toBe(s.rot);
        else {
          expect(norm(q.spawn[i] - s.rot) % step).toBe(0);
          if (prep.sym[s.type] > step || prep.sym[s.type] === 360) expect(tangramFit(prep, s.type, q.spawn[i], s)).toBe('turn');
        }
      });
    }
  });
  it('records every line it can say', () => {
    expect(tangramVoices().filter(line => !voiceIds(line))).toEqual([]);
  });
});

describe('🧩 タングラム progress', () => {
  it('shows the dividing lines until the silhouette is cleared once, then a plain black shadow', () => {
    expect(tangramGuide(undefined)).toBe(true);
    let p: Record<string, TangramRecord> = {};
    const first = createTangram(2, seeded(1), new Set(), { tangramProgress: p });
    expect(first.guide).toBe(true);
    p = recordTangram(p, first.puzzle, first.guide, 0);
    expect(p[first.puzzle]).toEqual({ stage: 1, plays: 1 });
    // The same silhouette again (the others played more): now without the lines.
    const others = Object.fromEntries(tangramPuzzles.filter(o => o.lv === 2 && o.id !== first.puzzle).map(o => [o.id, { stage: 3, plays: 9 } as TangramRecord]));
    const again = createTangram(2, seeded(2), new Set(), { tangramProgress: { ...p, ...others } });
    expect(again.puzzle).toBe(first.puzzle);
    expect(again.guide).toBe(false);
    expect(again.stage).toBe(1);
    p = recordTangram(p, again.puzzle, again.guide, 2);
    expect(p[first.puzzle]).toEqual({ stage: 2, plays: 2 });
    p = recordTangram(p, again.puzzle, false, 0);
    expect(p[first.puzzle]).toEqual({ stage: 3, plays: 3 });
    p = recordTangram(p, again.puzzle, true, 3);
    expect(p[first.puzzle].stage).toBe(3);
    expect(recordTangram(p, 'nope', true, 0)).toEqual(p);
  });
  it('asks new silhouettes first and never the same one twice in a mission', () => {
    const progress = { shield: { stage: 3, plays: 4 } as TangramRecord, 'big-tri': { stage: 2, plays: 2 } as TangramRecord, house: { stage: 1, plays: 1 } as TangramRecord };
    for (let seed = 0; seed < 10; seed++) expect(pickPuzzle(1, seeded(seed), new Set(), { tangramProgress: progress }).id).toBe('mini-rocket');
    expect(pickPuzzle(1, seeded(1), new Set(['tangram:mini-rocket']), { tangramProgress: progress }).id).toBe('house');
  });
  it('is a full charge only without 💡 hints', () => {
    const q = createTangram(4, seeded(5));
    expect(answerEnergy(q, true, 0, 0)).toBe(4);
    expect(answerEnergy(q, true, 0, 1)).toBe(2);
    expect(q.voice.length).toBeGreaterThan(0);
    for (const line of [q.voice, q.hint, q.win]) expect(voiceIds(line), line).toBeTruthy();
  });
});
