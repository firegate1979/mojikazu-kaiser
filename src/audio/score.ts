import type { Arena } from '../game/stages';
import type { Instruments, Part } from './instruments';
type Chord = ReturnType<typeof parseChord>;
export type Layers = { stage?: Arena; cap: number };
export type Step = {
  bar: number;
  pos: number;
  t: number;
  dt: number;
  c: Chord;
  cs: ReturnType<typeof chordAt>;
  sec: string;
  opt: Layers;
};
type Score = {
  id: string;
  name: string;
  bpm: number;
  loopStart: number;
  secs: [string, number][];
  chords: string[];
  mel: string;
  lines: {
    part: Part;
    inst: 'brass' | 'bell' | 'pluck' | 'lead';
    oct: number;
    v: number;
    bars?: [number, number];
    need?: number;
  }[];
  arr: (I: Instruments, k: Step) => void;
};
const PCN: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function nm(s: string) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(s);
  if (!m) throw new Error('bad note ' + s);
  return 12 * (+m[3] + 1) + PCN[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
export function parseLine(str: string) {
  const out: Record<number, [number, number]> = {};
  let pos = 0;
  for (const tok of str.trim().split(/\s+/)) {
    if (tok === '|') continue;
    const [n, l] = tok.split(':');
    const len = +l;
    if (!Number.isInteger(len) || len <= 0) throw new Error('bad token ' + tok);
    if (n !== '.') out[pos] = [nm(n), len];
    pos += len;
  }
  return { map: out, len: pos };
}
const IV: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  dim: [0, 3, 6, 9],
  sus4: [0, 5, 7],
  maj7: [0, 4, 7, 11],
};
export function parseChord(n: string) {
  const m = /^([A-G])(#|b)?(maj7|m7|m|7|dim|sus4)?$/.exec(n);
  if (!m) throw new Error('bad chord ' + n);
  return { pc: (PCN[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12, iv: IV[m[3] || ''] };
}
export function voicing(c: Chord, lo: number) {
  return c.iv.map((i) => lo + ((((c.pc + i - lo) % 12) + 12) % 12)).sort((a, b) => a - b);
}
export const bassOf = (c: Chord) => 36 + c.pc;

export function parseScore(score: Score) {
  const bars = score.chords.length;
  const sec = score.secs.flatMap(([name, count]) => Array<string>(count).fill(name));
  const melody = parseLine(score.mel);
  if (sec.length !== bars || score.loopStart >= bars) throw new Error(score.id + ': section/chord mismatch');
  if (melody.len !== bars * 16) throw new Error(score.id + ': melody length ' + melody.len + ' != ' + bars * 16);
  const cparsed = score.chords.map((c) => c.split(' ').map(parseChord));
  return { ...score, bars, sec, melody, cparsed };
}
export type Song = ReturnType<typeof parseScore>;
function chordAt(s: Song, bar: number, pos: number) {
  const cs = s.cparsed[bar];
  const i = cs.length > 1 && pos >= 8 ? 1 : 0;
  return { c: cs[i], start: i * 8, len: cs.length > 1 ? 8 : 16 };
}
export function songPos(s: Song, step: number) {
  const total = s.bars * 16;
  if (step < total) return step;
  const ls = s.loopStart * 16;
  return ls + ((step - total) % (total - ls));
}
export function scheduleStep(X: { song: Song; I: Instruments; dt: number }, step: number, t: number, opt: Layers) {
  const s = X.song,
    st = songPos(s, step),
    bar = st >> 4,
    pos = st & 15,
    cs = chordAt(s, bar, pos);
  const k = { s, bar, pos, t, dt: X.dt, c: cs.c, cs, sec: s.sec[bar], opt };
  s.arr(X.I, k);
  const n = s.melody.map[st];
  if (n)
    for (const L of s.lines) {
      if (L.bars && (bar < L.bars[0] || bar >= L.bars[1])) continue;
      if (L.need && (opt.cap || 0) < L.need) continue;
      const dur = n[1] * X.dt * (L.inst === 'brass' ? 0.95 : 0.9);
      if (L.inst === 'bell') X.I.bell(t, n[0] + L.oct, dur, L.v);
      else X.I[L.inst](t, n[0] + L.oct, dur, L.v);
    }
}
