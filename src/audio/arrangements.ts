import type { Instruments } from './instruments';
import { bassOf, voicing, type Step } from './score';
function padAt(I: Instruments, k: Step, v: number) {
  if (k.pos === k.cs.start) I.pad(k.t, voicing(k.c, 55), k.cs.len * k.dt, v);
}
export function arrBase(I: Instruments, k: Step) {
  const { bar, pos, t, dt, c, sec } = k,
    R = bassOf(c);
  if (pos % 2 === 0) I.hat(t, pos === 14, pos % 4 === 0 ? 0.6 : 0.4);
  if (pos === 0 || pos === 8 || (pos === 6 && bar % 2)) I.kick(t, pos === 6 ? 0.6 : 0.95);
  if (pos === 4 || pos === 12) I.snare(t, 0.8);
  if (pos === 15 && bar % 2) I.snare(t, 0.3);
  if (bar % 8 === 7 && pos >= 8 && pos % 1 === 0) I.snare(t, 0.25 + 0.06 * (pos - 8));
  if (pos === 0 && bar % 8 === 0) I.crash(t, 0.7);
  if (bar === 15 && pos >= 8 && pos % 2 === 0) I.tom(t, [52, 48, 45, 41][(pos - 8) / 2], 0.7);
  const bp = (
    {
      0: [R, 0.9],
      3: [R, 0.55],
      4: [R + 7, 0.8],
      8: [R, 0.9],
      11: [R, 0.55],
      12: [R + 7, 0.8],
      14: [R + 12, 0.7],
    } as Record<number, number[]>
  )[pos];
  if (bp) I.bass(t, bp[0], dt * 2.2, bp[1]);
  padAt(I, k, 0.55);
  if (sec === 'B' && (pos === 6 || pos === 14)) for (const m of voicing(c, 55)) I.brass(t, m, dt * 1.2, 0.38);
  if (sec === 'B' && pos % 2 === 0) {
    const ar = voicing(c, 72);
    I.arp(t, ar[(pos / 2) % ar.length] + (pos >= 8 ? 12 : 0), dt * 1.5, 0.5);
  }
}
export function arrBelt(I: Instruments, k: Step) {
  const { bar, pos, t, dt, c } = k,
    R = bassOf(c);
  const tones = voicing(c, 71);
  tones.push(tones[0] + 12, tones[1] + 12);
  const pat = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 4, 3, 2, 1];
  I.arp(t, tones[pat[pos]], dt * 0.9, pos % 4 === 0 ? 0.75 : 0.5);
  if (pos === 0 || pos === 7 || pos === 8 || (pos === 14 && bar % 2))
    I.kick(t, pos === 7 || pos === 14 ? 0.65 : 0.9);
  if (pos === 4 || pos === 12) I.snare(t, 0.7);
  I.hat(t, false, pos % 2 ? 0.45 : 0.25);
  if (pos === 0 && bar % 8 === 0) I.crash(t, 0.6);
  if (pos % 2 === 0) I.bass(t, pos % 8 === 4 ? R + 12 : R, dt * 1.6, 0.75);
  padAt(I, k, 0.35);
  if (bar % 4 === 3 && (pos === 12 || pos === 14)) for (const m of voicing(c, 58)) I.brass(t, m, dt * 1.1, 0.6);
  if (bar % 8 === 0 && pos === 0) for (const m of voicing(c, 55)) I.brass(t, m, dt * 4, 0.5);
}
function stageLayer(I: Instruments, k: Step) {
  const { pos, t, dt, c, bar, opt } = k,
    tones = voicing(c, 72),
    R = bassOf(c);
  switch (opt.stage) {
    case 'sky':
      if (pos % 4 === 2) I.bell(t, tones[((pos / 4) | 0) % tones.length] + 12, 0.4, 0.35);
      break;
    case 'ocean':
      if (pos === 2 || pos === 7 || pos === 11) I.bubble(t, tones[pos % tones.length] + 12, 0.6);
      break;
    case 'abyss':
      if (pos===2 || pos===9 || pos===13) I.bubble(t,tones[pos%tones.length]+12,.41);
      if (pos===0 && bar%2===0) I.bell(t,tones[0]+19,.58,.23,5);
      break;
    case 'skyrail':
      if (pos===2 || pos===9 || pos===14) I.bell(t,tones[pos%tones.length]+19,.43,.3,4);
      break;
    case 'moon':
      if (pos===0 || pos===10) I.bell(t,tones[0]+24,.75,.28,5);
      break;
    case 'toy':
      if (pos===3 || pos===7 || pos===12) I.bell(t,tones[pos%tones.length]+24,.23,.38);
      if (pos===15) I.tom(t,57,.36);
      break;
    case 'desert':
      if (pos===0 || pos===7 || pos===11) I.tom(t,pos===0?43:55,.42);
      if (pos===4 && bar%2===1) I.bell(t,tones[0]+17,.48,.24);
      break;
    case 'city':
      if (pos % 2) I.hat(t, false, 0.25);
      if (pos === 12 && bar % 2) I.snare(t, 0.3);
      break;
    case 'volcano':
      if (bar % 2 === 0 && (pos === 0 || pos === 3 || pos === 6)) I.heavy(t, R, dt * 2.5, 0.8);
      break;
    case 'glacier':
      if (pos === 0 || pos === 6 || pos === 12) I.bell(t, tones[(pos / 6) % tones.length] + 24, 0.6, 0.3, 5.4);
      break;
    case 'dino':
      if (pos === 0 || pos === 6) I.tom(t, pos ? 49 : 42, 0.42);
      if (pos === 12 && bar % 2) I.bell(t, tones[0], 0.38, 0.24);
      break;
    case 'canyon':
      if (pos === 0 || pos === 3 || pos === 4 || pos === 10) I.tom(t, pos === 10 ? 50 : 45, 0.45);
      break;
    case 'dark-orbit':
    case 'galaxy':
      if (pos === 0) I.shimmer(t, voicing(c, 79), dt * 16, 0.8);
      break;
  }
}
export function arrPilot(I: Instruments, k: Step) {
  const { bar, pos, t, dt, c, sec } = k,
    R = bassOf(c);
  if (sec === 'Intro') {
    if (pos === 0) {
      I.crash(t, 0.8);
      I.kick(t, 1);
      I.timp(t, R + 12, 0.8);
    }
    if (bar === 0 && (pos === 3 || pos === 6 || pos === 8 || pos === 12)) {
      I.snare(t, 0.7);
      I.kick(t, 0.7);
    }
    if (bar === 0 && pos % 8 === 0) I.bass(t, R, dt * 7, 0.9);
    if (bar === 1 && pos === 0) I.bass(t, R, dt * 7, 0.9);
    if (bar === 1 && pos >= 8) {
      I.tom(t, [55, 53, 52, 50, 48, 45, 43, 41][pos - 8], 0.7);
      if (pos % 2 === 0) I.kick(t, 0.7);
    }
    return;
  }
  stageLayer(I, k);
  if (sec === 'A') {
    if (pos === 0 || pos === 6 || pos === 8 || (pos === 14 && bar % 2)) I.kick(t, 0.9);
    if (pos === 4 || pos === 12) I.snare(t, 0.8);
    if (pos % 2 === 0) {
      I.hat(t, false, 0.45);
      I.chug(t, R + 12, dt * 1.4, 0.55);
      I.bass(t, pos === 6 || pos === 14 ? R + 12 : R, dt * 1.6, 0.8);
    }
    if (pos === 0 && bar === 2) I.crash(t, 0.7);
    padAt(I, k, 0.25);
  } else if (sec === 'B') {
    if (pos % 4 === 0) I.kick(t, 0.85);
    if (pos === 4 || pos === 12) I.snare(t, 0.8);
    if (bar === 17) I.snare(t, 0.2 + 0.04 * pos);
    if (pos % 4 === 2) I.hat(t, true, 0.4);
    if (pos === 0 && bar === 10) I.crash(t, 0.7);
    if (pos === 0) for (const m of voicing(c, 55)) I.brass(t, m, dt * 15, 0.34);
    if (pos % 2 === 0) I.bass(t, pos % 4 === 2 ? R + 12 : R, dt * 1.6, 0.8);
    if (pos % 2 === 1) {
      const ar = voicing(c, 74);
      I.arp(t, ar[(pos >> 1) % ar.length], dt, 0.35);
    }
  } else {
    if (pos === 0 || pos === 3 || pos === 8 || pos === 11) I.kick(t, 0.95);
    if (pos === 4 || pos === 12) I.snare(t, 0.85);
    if (bar === 25 && pos >= 12) I.snare(t, 0.5);
    if (pos % 4 === 2) I.hat(t, true, 0.45);
    else if (pos % 2 === 0) I.hat(t, false, 0.3);
    if (pos === 0 && bar % 2 === 0) I.crash(t, 0.75);
    if (pos % 2 === 0) {
      I.bass(t, (pos / 2) % 2 ? R + 12 : R, dt * 1.6, 0.85);
      I.chug(t, R + 12, dt * 1.4, 0.35);
    }
    padAt(I, k, 0.5);
    if (pos === 0 || pos === 8) I.bell(t, voicing(k.c, 84)[pos ? 2 : 0], 0.6, 0.25);
  }
}
export function arrBoss(I: Instruments, k: Step) {
  const { bar, pos, t, dt, c, sec } = k,
    R = bassOf(c);
  if (sec === 'Intro') {
    if (pos === 0) {
      I.crash(t, 0.9);
      I.kick(t, 1);
    }
    if (bar === 0 && (pos === 0 || pos === 3 || pos === 6)) I.timp(t, R + 12, 0.9);
    if (bar === 0 && (pos === 12 || pos === 14 || pos === 15)) I.snare(t, 0.75);
    if (pos === 0) I.bass(t, R, dt * 7.5, 0.9);
    if (bar === 1 && pos >= 8) {
      I.kick(t, 0.6 + (pos % 2 ? 0 : 0.2));
      I.tom(t, [55, 53, 50, 48, 45, 43, 41, 40][pos - 8], 0.65);
    }
    return;
  }
  if (sec === 'A') {
    if (bar % 2 === 1) I.kick(t, pos % 2 ? 0.5 : 0.75);
    else if ([0, 3, 6, 8, 11, 14].includes(pos)) I.kick(t, 0.9);
    if (pos === 4 || pos === 12) I.snare(t, 0.85);
    if (pos % 2 === 0) I.hat(t, false, 0.35);
    if (pos === 0 && bar % 4 === 2) I.crash(t, 0.75);
    I.chug(t, R + 12, dt * 0.8, pos === 0 ? 0.6 : 0.32);
    if (pos % 2 === 0) I.bass(t, R, dt * 1.6, 0.85);
    if (pos === 0) I.timp(t, R + 12, 0.6);
    padAt(I, k, 0.3);
  } else {
    if (pos % 4 === 0 || pos === 10) I.kick(t, 0.9);
    if (pos === 4 || pos === 12) I.snare(t, 0.85);
    if (bar === 17 && pos >= 8) {
      I.snare(t, 0.3 + 0.05 * (pos - 8));
      if (pos % 4 === 0) I.timp(t, 43, 0.8);
    }
    if (pos % 4 === 2) I.hat(t, true, 0.45);
    else if (pos % 2 === 0) I.hat(t, false, 0.3);
    if (pos === 0 && bar % 2 === 0) I.crash(t, 0.8);
    if (pos % 2 === 0) {
      I.bass(t, (pos / 2) % 2 ? R + 12 : R, dt * 1.6, 0.85);
      I.chug(t, R + 12, dt * 1.4, 0.3);
    }
    padAt(I, k, 0.5);
    if (pos === 0) I.bell(t, voicing(c, 84)[0], 0.7, 0.25);
  }
}
export function arrCapsule(I: Instruments, k: Step) {
  const { bar, pos, t, dt, c, opt } = k,
    R = bassOf(c),
    st = opt.cap || 0;
  if (pos % 4 === 0) I.kick(t, 0.85);
  if (pos === 4 || pos === 12) I.snare(t, 0.55);
  if (pos % 4 === 2) I.hat(t, true, 0.32);
  else if (pos % 2) I.hat(t, false, 0.18);
  if (pos === 0 && bar % 8 === 0) I.crash(t, 0.6);
  if (pos === 0) I.bass(t, R, dt * 1.6, 0.85);
  else if (pos % 4 === 2) I.bass(t, R + 12, dt * 1.4, 0.65);
  else if (pos === 8) I.bass(t, R, dt * 1.4, 0.75);
  padAt(I, k, 0.4);
  if (bar % 4 === 3 && pos === 12) for (const m of voicing(c, 60)) I.brass(t, m, dt * 2, 0.45);
  if (st >= 1) {
    const ar = voicing(c, 84);
    ar.push(ar[0] + 12);
    I.bell(t, ar[pos % ar.length], 0.25, 0.16, 2);
  }
  if (st >= 2) I.snare(t, 0.1 + (0.25 * pos) / 16);
  if (st >= 3 && pos === 0) I.pad(t, voicing(c, 67), dt * 16, 0.45);
}
