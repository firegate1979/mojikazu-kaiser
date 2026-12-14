import { assembly, rails, cues, movieSpeed } from '../../anim/theater';
import { parseLine } from '../score';
import type { Instruments } from '../instruments';

export function scheduleGattai(I: Instruments, t0: number, full: boolean) {
  const sp = movieSpeed(full);
  const T = (ms: number) => t0 + (ms / 1000) * sp,
    D = (s: number) => s * sp;
  // 0-cues.join train dash: snare roll + brass rise
  I.crash(T(0), 0.6);
  for (let ms = 0; ms < cues.join; ms += 50) I.snare(T(ms), 0.12 + (0.45 * ms) / cues.join);
  for (const ms of [0, 400, 800, 1200]) I.kick(T(ms), 0.85);
  for (const ms of rails) I.tom(T(ms), 45, 0.45);
  [67, 69, 71, 72, 74, 76, 78, 79].forEach((m, i) => {
    I.brass(T(i * 170), m, D(0.16), 0.55 + i * 0.05);
    I.brass(T(i * 170), m - 12, D(0.16), 0.4);
  });
  for (let i = 0; i < 7; i++) I.bass(T(i * 200), 43, D(0.18), 0.8);
  I.pad(T(0), [55, 60, 62], D(1.4), 0.4);
  // cues.join join
  I.crash(T(cues.join), 0.9);
  I.kick(T(cues.join), 1);
  I.timp(T(cues.join), 48, 1);
  for (const m of [48, 55, 60, 64, 67, 72]) I.brass(T(cues.join), m, D(0.45), 0.9);
  I.bass(T(cues.join), 36, D(0.5), 0.9);
  const theme = parseLine('C5:2 G4:1 C5:1 E5:2 D5:1 C5:1 G5:6');
  for (const [p, [m, l]] of Object.entries(theme.map)) {
    const ms = 1600 + Number(p) * 100;
    I.brass(T(ms), m, D(l * 0.095), 0.85);
    I.brass(T(ms), m - 12, D(l * 0.095), 0.6);
    I.lead(T(ms), m + 12, D(l * 0.09), 0.35);
  }
  for (let ms = 1600; ms < 3000; ms += 200) {
    I.bass(T(ms), ms % 400 ? 43 : 36, D(0.18), 0.85);
    I.hat(T(ms), false, 0.4);
  }
  for (const ms of [1600, 2000, 2400, 2800]) {
    I.kick(T(ms), 0.9);
    I.timp(T(ms), ms % 800 ? 43 : 48, 0.7);
  }
  for (const ms of [1800, 2200, 2600]) I.snare(T(ms), 0.8);
  I.pad(T(1600), [60, 64, 67], D(1.4), 0.45);
  // cues.assemble assemble big hit
  I.crash(T(cues.assemble), 0.8);
  I.kick(T(cues.assemble), 1);
  I.timp(T(cues.assemble), 44, 1);
  for (const m of [44, 56, 60, 63, 68]) I.brass(T(cues.assemble), m, D(0.28), 0.9);
  const stabs = [
    [56, 60, 63],
    [58, 62, 65],
    [56, 60, 63],
    [58, 62, 65],
    [59, 62, 65, 68],
    [55, 59, 62, 67],
  ];
  assembly.forEach((ms, i) => {
    for (const m of stabs[i]) {
      I.brass(T(ms), m, D(0.2), 0.75);
      I.brass(T(ms), m - 12, D(0.2), 0.45);
    }
    I.kick(T(ms), 0.9);
    I.snare(T(ms), 0.6);
    I.timp(T(ms), [44, 46, 44, 46, 47, 43][i], 0.8);
    I.bass(T(ms), [32, 34, 32, 34, 35, 31][i] + 12, D(0.25), 0.9);
  });
  for (let ms = 4760; ms < cues.eyes; ms += 40) I.snare(T(ms), 0.15 + (0.5 * (ms - 4760)) / 640);
  // cues.eyes eyes: kiran riser
  [84, 88, 91, 96, 100, 103].forEach((m, i) => I.bell(T(cues.eyes + i * 60), m, 0.9, 0.45));
  I.swell(T(cues.eyes), D(0.6), 0.9);
  for (let ms = cues.eyes; ms < cues.final; ms += 50) I.timp(T(ms), 43, 0.25 + (0.5 * (ms - cues.eyes)) / 600);
  I.pad(T(cues.eyes), [55, 59, 62, 65], D(0.6), 0.5);
  // cues.final final: ja - jaaan!!
  const tutti = [36, 48, 55, 60, 64, 67, 72, 76];
  for (const m of tutti) I.brass(T(cues.final), m, D(0.14), 0.8);
  I.kick(T(cues.final), 1);
  I.crash(T(cues.final), 0.7);
  I.snare(T(cues.final), 0.8);
  for (const m of tutti) I.brass(T(6220), m, D(1.5), 0.8);
  I.kick(T(6220), 1);
  I.crash(T(6220), 1);
  I.timp(T(6220), 48, 1);
  I.bass(T(6220), 36, D(1.6), 0.95);
  I.pad(T(6220), [60, 64, 67, 72], D(1.6), 0.7);
  I.lead(T(6220), 84, D(1.4), 0.55);
  [96, 100, 103, 108].forEach((m, i) => I.bell(T(6300 + i * 80), m, 1.2, 0.35));
  return T(cues.end);
}
