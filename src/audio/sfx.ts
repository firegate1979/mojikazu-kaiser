import { styleFor } from '../anim/fightStyles';
import type { Rig } from '../game/kaiju';
import { mtof, curveDrive, type Synth, type Registry } from './instruments';
import { primitives } from './sfxPrimitives';

export function recipes(synth: Synth, A: { SX: Registry; sfx: GainNode; revIn: AudioNode }) {
  const { ctx, G, BQ, shaper, O, NS, ahr, run } = synth;
  const { sx, outNode, nz, tn, fm, sub, crackle, brassHit, sxInst, explosion, roar } = primitives(synth, A);
  // Small plastic shell: a rounded attack and two short, inharmonic modes.
  // All voices are registered in SX and use the existing effects/return buses.
  function shell(t: number, hz: number, level: number, duration: number) {
    tn(t, duration, { f0: hz, f1: hz * .86, a: .002, g: level, rev: 0 });
    tn(t, duration * .55, { f0: hz * 2.22, a: .0017, g: level * .42, rev: 0 });
    nz(t, .032, { f0: hz * 3.1, f1: hz * 1.5, Q: 1.4, a: .0016, g: level * .81, rev: 0 });
  }
  // A capsule can touch several neighbours during one physics tick. Use the
  // graph's audio clock, not a timer that could fire after mute or navigation.
  let lastCollision = -Infinity;
  const fx = {
    coreOn(t: number, n: number) {
      const sc = [84, 86, 88, 89, 91, 93, 95, 96, 98, 100],
        m = sc[n - 1],
        f = mtof(m);
      fm(t, 0.9, { f, r: 3.5, idx: 1.2, g: 0.28, rev: 0.35, idec: 0.3 });
      tn(t, 0.6, { f0: f * 2, g: 0.06, rev: 0.3 });
      tn(t, 0.12, { type: 'triangle', f0: f / 2, f1: f, g: 0.12, rev: 0.1 });
      if (n === 5 || n === 10) {
        const chord = n === 5 ? [m, m + 4, m + 7] : [m - 12, m - 8, m - 5, m, m + 4, m + 7];
        chord.forEach((c, i) =>
          fm(t + 0.03 + i * 0.03, 1.4, { f: mtof(c), r: 3.5, idx: 0.8, g: 0.16, rev: 0.5, idec: 0.4 }),
        );
        sub(t, 120, 60, 0.35, n === 10 ? 0.7 : 0.4);
        if (n === 10) {
          tn(t, 0.5, { type: 'sawtooth', f0: 300, f1: 2400, g: 0.12, lp: 4000, rev: 0.3 });
          crackle(t, 0.4, 8, 0.18);
        }
      }
    },
    coreOff(t: number) {
      fm(t, 0.35, { f: 1046, f1: 520, r: 2, idx: 0.8, g: 0.22, rev: 0.2 });
      tn(t, 0.2, { type: 'triangle', f0: 400, f1: 220, g: 0.12 });
    },

    laser(t: number) {
      const X = sx(),
        out = outNode(0.25),
        lp = BQ('lowpass', 350, 9),
        sh = shaper(curveDrive(2)),
        e = G(0),
        hum = O(X, 'sine', 13, t),
        hg = G(0.25),
        am = G(0.75);
      hum.connect(hg);
      hg.connect(am.gain);
      const oscs = (
        [
          ['sawtooth', 110, 0],
          ['sawtooth', 110, 12],
          ['square', 220, -6],
        ] as const
      ).map(([ty, f, dt]) => {
        const o = O(X, ty, f, t);
        o.detune.value = dt;
        o.connect(lp);
        return o;
      });
      const noise = NS(X),
        bp = BQ('bandpass', 1200, 3);
      noise.connect(bp);
      bp.connect(G(0.08)).connect(am);
      lp.connect(sh);
      sh.connect(am);
      am.connect(e);
      e.connect(out);
      e.gain.setTargetAtTime(0.3, t, 0.015);
      const sources = [...oscs, hum, noise];
      for (const source of sources) source.start(t);
      return {
        pitch(progress: number, speed: number) {
          const now = ctx.currentTime;
          lp.frequency.setTargetAtTime(350 + 3800 * progress + Math.min(900, speed * 65), now, 0.035);
          bp.frequency.setTargetAtTime(1200 + 3800 * progress, now, 0.035);
          oscs.forEach((o, i) =>
            o.frequency.setTargetAtTime((i === 2 ? 220 : 110) * (1 + 0.5 * progress), now, 0.045),
          );
        },
        stop() {
          e.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
          for (const source of sources) source.stop(ctx.currentTime + 0.06);
        },
      };
    },
    spin(t: number) {
      for (const dt of [0, 0.22]) {
        const start = t + dt,
          p = ctx.createStereoPanner(),
          lfo = O(sx(), 'sine', 4.55, start);
        const n = NS(sx()),
          b = BQ('bandpass', 500, 1.6),
          env = G(0);
        b.frequency.setValueAtTime(500, start);
        b.frequency.exponentialRampToValueAtTime(3200, start + 0.215);
        n.connect(b).connect(env).connect(p).connect(outNode(0.16));
        lfo.connect(p.pan);
        ahr(env, start, 0.14, 0.45, 0.01, 0.08);
        run(n, start, start + 0.24);
        run(lfo, start, start + 0.24);
        fx.impact(start + 0.235, dt ? 1 : 0.75);
      }
    },
    fanfare(t: number) {
      const I = sxInst(0.25);
      [
        [0, 67, 0.1],
        [0.12, 67, 0.1],
        [0.24, 67, 0.1],
        [0.36, 72, 0.7],
      ].forEach(([dt, m, d]) => {
        I.brass(t + dt, m, d, 0.9);
        I.brass(t + dt, m - 12, d, 0.6);
      });
      for (const m of [64, 67, 76]) I.brass(t + 0.36, m, 0.7, 0.6);
      I.crash(t + 0.36, 0.6);
      I.timp(t + 0.36, 48, 0.8);
      [96, 100, 103, 108].forEach((m, i) =>
        fm(t + 0.4 + i * 0.06, 0.8, { f: mtof(m), r: 3.5, idx: 0.7, g: 0.12, rev: 0.5 }),
      );
    },
    fullCharge(t: number) {
      tn(t, 0.75, { type: 'sawtooth', f0: 180, f1: 1800, g: 0.22, lp: 5000, rev: 0.2 });
      tn(t, 0.75, { type: 'square', f0: 90, f1: 900, g: 0.1, lp: 2500, rev: 0.2 });
      nz(t, 0.75, { type: 'bandpass', f0: 400, f1: 6000, Q: 4, g: 0.25, a: 0.6, rev: 0.2 });
      crackle(t + 0.1, 0.7, 18, 0.25);
      const t2 = t + 0.78;
      sub(t2, 120, 38, 0.9, 1);
      brassHit(t2, [48, 60, 64, 67, 72], 0.6, 0.95).crash(t2, 0.9);
      fm(t2, 0.5, { f: 2000, f1: 300, r: 1.41, idx: 2, g: 0.25, rev: 0.3 });
      crackle(t2, 0.5, 14, 0.3);
      [84, 88, 91, 96].forEach((m, i) =>
        fm(t2 + 0.05 + i * 0.05, 1, { f: mtof(m), r: 3.5, idx: 0.7, g: 0.12, rev: 0.5 }),
      );
    },
    servo(t: number, d = 0.35, f0 = 220, f1 = 660, g = 0.14) {
      tn(t, d, { type: 'sawtooth', f0, f1, g, lp: 1800, a: 0.03, hold: d * 0.7, rev: 0.1 });
    },
    clank(t: number, s = 1) {
      fm(t, 0.45 * s, { f: 180 * s, r: 1.41, idx: 3.5, g: 0.3, rev: 0.3 });
      fm(t, 0.3, { f: 640, r: 2.76, idx: 2, g: 0.16, rev: 0.3 });
      nz(t, 0.12, { type: 'highpass', f0: 2500, g: 0.4, a: 0.001 });
      sub(t, 110, 50, 0.25, 0.6);
    },
    bigClank(t: number) {
      nz(t, 0.5, { type: 'highpass', f0: 1800, g: 0.5, a: 0.001, rev: 0.4 });
      fm(t, 0.6, { f: 150, r: 1.41, idx: 4, g: 0.38, rev: 0.4 });
      fm(t, 0.45, { f: 523, r: 2.76, idx: 2.2, g: 0.22, rev: 0.4 });
      fm(t, 0.4, { f: 1210, r: 1.73, idx: 1.5, g: 0.1, rev: 0.4 });
      sub(t, 110, 42, 0.5, 0.8);
    },
    dock(t: number) {
      fx.servo(t, 0.35);
      fx.servo(t + 0.05, 0.3, 330, 990, 0.06);
      fx.bigClank(t + 0.36);
      sub(t + 0.6, 85, 30, 0.8, 1.05);
      nz(t + 0.6, 0.5, { type: 'lowpass', f0: 420, f1: 80, g: 0.6, a: 0.004, rev: 0.3 });
      nz(t + 0.62, 0.25, { type: 'bandpass', f0: 3200, Q: 2, g: 0.12, a: 0.002 });
    },
    whoosh(t: number, d = 0.2, f0 = 500, f1 = 2800, g = 0.45, pan = 0) {
      nz(t, d, { type: 'bandpass', f0, f1, Q: 1.6, g, a: d * 0.7, rev: 0.1, pan });
    },
    /** A tap-rate swing: short, light and dry enough to repeat without mud. */
    swish(t: number) {
      fx.whoosh(t, 0.15, 700, 2800, 0.22);
    },
    impact(t: number, s = 1) {
      nz(t, 0.12, { type: 'highpass', f0: 2400, g: 0.6 * s, a: 0.001 });
      nz(t, 0.1, { type: 'bandpass', f0: 900, Q: 1, g: 0.4 * s, a: 0.001 });
      sub(t, 190, 55, 0.2, 0.95 * s);
      fm(t, 0.08, { f: 1200, r: 1.7, idx: 1.5, g: 0.15 * s, rev: 0.2 });
    },
    hikick(t: number) {
      fx.whoosh(t + 0.19, 0.2);
      fx.impact(t + 0.39, 1);
    },
    axe(t: number) {
      fx.impact(t + 0.19, 0.65);
      t += 0.21;
      fx.whoosh(t, 0.28, 2800, 500, 0.45);
      sub(t + 0.28, 95, 28, 0.7, 1.05);
      nz(t + 0.28, 0.55, { type: 'lowpass', f0: 1800, f1: 150, g: 0.7, a: 0.002, rev: 0.4 });
      fx.clank(t + 0.28, 0.8);
    },
    jet(t: number, d = 0.9) {
      tn(t, d, { type: 'sawtooth', f0: 300, f1: 1800, g: 0.16, lp: 3200, a: d * 0.8, hold: 0, rev: 0.2 });
      tn(t, d, { type: 'sawtooth', f0: 303, f1: 1830, g: 0.12, lp: 3200, a: d * 0.8, rev: 0.2 });
      tn(t, d, { f0: 1200, f1: 3200, g: 0.07, a: d * 0.7, rev: 0.2 });
      nz(t, d, { type: 'bandpass', f0: 800, f1: 5000, Q: 2, g: 0.35, a: d * 0.85, rev: 0.2 });
    },
    rider(t: number) {
      fx.jet(t, 0.5);
      explosion(t + 0.51, 1.15);
      fx.impact(t + 0.51, 1.2);
    },
    rush(t: number) {
      for (let i = 0; i < 6; i++) {
        fx.whoosh(t + i * 0.085, 0.06, 900, 2200, 0.25, i % 2 ? 0.3 : -0.3);
        fx.impact(t + i * 0.085 + 0.05, 0.55);
      }
      fx.whoosh(t + 0.27, 0.2, 400, 4000, 0.5);
      fx.impact(t + 0.47, 1.2);
      sub(t + 0.47, 120, 35, 0.8, 0.9);
      crackle(t + 0.47, 0.3, 8, 0.25);
    },
    reflect(t: number) {
      nz(t, 0.08, { type: 'highpass', f0: 3000, g: 0.6, a: 0.001 });
      fm(t, 1.4, { f: 1180, r: 2.76, idx: 2, g: 0.28, rev: 0.5, idec: 0.5 });
      fm(t, 1.1, { f: 1567, r: 1.41, idx: 1, g: 0.2, rev: 0.5 });
      tn(t, 1.3, { f0: 2350, g: 0.08, rev: 0.5, det: 0 });
      tn(t, 1.3, { f0: 2363, g: 0.06, rev: 0.5 });
      sub(t, 130, 60, 0.25, 0.7);
      const X = sx(),
        out = outNode(0.4),
        bp = BQ('bandpass', 600, 4),
        e = G(0);
      bp.frequency.setValueAtTime(600, t + 0.32);
      bp.frequency.exponentialRampToValueAtTime(3200, t + 1);
      for (const [ty, r] of [
        ['sawtooth', 1],
        ['square', 0.5],
        ['sawtooth', 1.01],
      ] as const) {
        const o = O(X, ty, 900 * r, t + 0.32);
        o.frequency.exponentialRampToValueAtTime(260 * r, t + 0.45);
        o.frequency.exponentialRampToValueAtTime(1700 * r, t + 1);
        o.connect(bp);
        run(o, t + 0.32, t + 1.05);
      }
      bp.connect(e);
      e.connect(out);
      ahr(e, t + 0.32, 0.03, 0.35, 0.5, 0.2);
    },
    horn(t: number) {
      const X = sx(),
        out = outNode(0.3),
        lp = BQ('lowpass', 2400, 0.8),
        e = G(0),
        vib = O(X, 'sine', 5, t),
        vg = G(6);
      vib.connect(vg);
      for (const f of [311, 392, 466])
        for (const d of [-6, 6]) {
          const o = O(X, 'sawtooth', f, t);
          o.detune.value = d;
          vg.connect(o.detune);
          o.connect(lp);
          run(o, t, t + 1);
        }
      lp.connect(e);
      e.connect(out);
      ahr(e, t, 0.03, 0.2, 0.7, 0.2);
      run(vib, t, t + 1);
    },
    railTick(t: number) {
      nz(t, 0.07, { type: 'lowpass', f0: 900, g: 0.45, a: 0.002, rev: 0.05 });
      fm(t, 0.06, { f: 1800, r: 1.41, idx: 1, g: 0.08, rev: 0.05 });
      sub(t, 90, 50, 0.1, 0.5);
    },
    shinkansen(t: number) {
      for (const dt of [0, 0.12, 0.24]) fm(t + dt, 0.08, { f: 300, r: 1.41, idx: 2.5, g: 0.25, rev: 0.2 });
      fx.servo(t, 0.4, 180, 520, 0.14);
      fx.clank(t + 0.36, 1);
      fx.horn(t + 0.45);
      [0, 0.09, 0.36, 0.45, 0.66, 0.73, 0.9, 0.96, 1.1, 1.15].forEach((dt) => fx.railTick(t + 1.15 + dt));
      nz(t + 2.1, 0.6, { type: 'bandpass', f0: 1800, f1: 500, Q: 1.2, g: 0.45, a: 0.25, rev: 0.3, pan: 0 });
      tn(t + 2.1, 0.6, { type: 'sawtooth', f0: 620, f1: 400, g: 0.08, lp: 2000, a: 0.25, rev: 0.2 });
    },
    rainbow(t: number) {
      const X = sx();
      for (const r of [1, 1.006, 0.994])
        tn(t, 0.75, { type: 'sawtooth', f0: 200 * r, f1: 1200 * r, g: 0.1, lp: 4000, a: 0.7, rev: 0.2 });
      for (let i = 0; i < 8; i++)
        fm(t + i * 0.08, 0.3, {
          f: mtof(84 + [0, 4, 7, 12][i % 4] + (i > 3 ? 12 : 0)),
          r: 3.5,
          idx: 0.6,
          g: 0.08,
          rev: 0.4,
        });
      const t2 = t + 0.75,
        out = outNode(0.35),
        bp = BQ('bandpass', 3000, 0.8),
        e = G(0),
        vib = O(X, 'sine', 9, t2),
        vg = G(25);
      vib.connect(vg);
      bp.frequency.setValueAtTime(3500, t2);
      bp.frequency.exponentialRampToValueAtTime(900, t2 + 1.2);
      for (const r of [1, 1.5, 2, 3, 4])
        for (const d of [-8, 8]) {
          const o = O(X, 'sawtooth', 220 * r, t2);
          o.detune.value = d;
          vg.connect(o.detune);
          o.connect(bp);
          run(o, t2, t2 + 1.25);
        }
      bp.connect(e);
      e.connect(out);
      ahr(e, t2, 0.02, 0.4, 0.9, 0.3);
      run(vib, t2, t2 + 1.25);
      tn(t2, 1.2, { type: 'square', f0: 55, g: 0.25, lp: 300, hold: 0.9, rev: 0 });
      nz(t2, 1.2, { type: 'highpass', f0: 5000, g: 0.12, a: 0.01, rev: 0.2 });
      sub(t2, 110, 45, 0.6, 0.8);
      for (let i = 0; i < 10; i++)
        fm(t2 + i * 0.1, 0.4, {
          f: mtof(96 + [0, 4, 7, 11, 14][i % 5]),
          r: 3.5,
          idx: 0.5,
          g: 0.07,
          rev: 0.5,
          pan: i % 2 ? 0.4 : -0.4,
        });
      explosion(t2 + 1.15, 0.8);
    },
    chargeUp(t: number, p: number) {
      {
        const tt = t,
          f = 370 * 2 ** ((p - 1) / 4);
        fm(tt, 0.25, { f, f1: f * 1.6, r: 2, idx: 1, g: 0.2, rev: 0.2 });
        crackle(tt, 0.1, 3, 0.15);
        sub(tt, 90 + p * 10, 60, 0.12, 0.4);
      }
      if (p < 5) return;
      tn(t + 0.22, 0.4, { type: 'sawtooth', f0: 600, f1: 2400, g: 0.12, lp: 5000, rev: 0.3 });
      fm(t + 0.32, 0.8, { f: 1568, r: 3.5, idx: 0.8, g: 0.2, rev: 0.5 });
    },
    clash(t: number) {
      fm(t,.14,{f:1340,r:2.4,idx:2.1,g:.12});
      crackle(t,.1,4,.15);
    },
    fightHit(t: number, pitch = 1, armored = false, weapon = 0) {
      const style = styleFor(weapon);
      const [bass, cutoff, length] = {
        saber:[220,3900,.075],lance:[215,2600,.06],drill:[165,1900,.05],
        hammer:[104,560,.16],cross:[270,950,.045],cannon:[137,820,.13],
        beam:[310,4800,.10],thunder:[92,3250,.17],
      }[style];
      sub(t,bass*pitch,style === 'hammer' ? 40 : 72,length,.32);
      nz(t,length,{type:'highpass',f0:cutoff*pitch,g:.18,a:.001});
      if (style === 'drill') tn(t,.085,{type:'sawtooth',f0:130*pitch,f1:205*pitch,g:.12,lp:1600});
      if (style === 'thunder') crackle(t,.11,4,.11);
      if (armored) fm(t, .15, { f:980 * pitch, r:2.4, idx:1.1, g:.12 });
    },
    weapon(t: number, w: number) {
      switch (w) {
        case 12:
        case 13:
          fx.whoosh(t,.32,250,w === 13 ? 3800 : 1300,.29);
          fx.fightHit(t+.34,1,w === 13,w);
          break;
        case 0:
        case 5: {
          // beam saber / rising blade
          tn(t, 0.4, { type: 'sawtooth', f0: 90, f1: 140, g: 0.18, lp: 900, rev: 0.1 });
          fx.whoosh(t, 0.25, 400, 3500, 0.45, w ? 0.3 : -0.3);
          nz(t + 0.22, 0.12, { type: 'highpass', f0: 4000, g: 0.45, a: 0.001 });
          fm(t + 0.22, 0.35, { f: 2200, f1: 900, r: 1.41, idx: 1.2, g: 0.14 });
          fx.impact(t + 0.39, 0.8);
          if (w === 5) {
            fx.whoosh(t + 0.45, 0.25, 600, 5000, 0.4, 0.3);
            fx.impact(t + 0.51, 0.9);
            [91, 96, 100].forEach((m, i) =>
              fm(t + 0.55 + i * 0.05, 0.6, { f: mtof(m), r: 3.5, idx: 0.6, g: 0.12, rev: 0.5 }),
            );
          }
          break;
        }
        case 1:
        case 7: // lance / plasma cross hand
          [0, 0.15, 0.3].forEach((dt, i) => {
            fx.whoosh(t + dt, 0.1, 700, 2600, 0.3);
            nz(t + dt + 0.09, 0.06, { type: 'highpass', f0: 3000, g: 0.4, a: 0.001 });
            fm(t + dt + 0.09, 0.25, {
              f: w === 7 ? 220 : 900,
              r: w === 7 ? 1.07 : 1.41,
              idx: w === 7 ? 6 : 1.5,
              g: 0.2,
            });
            sub(t + dt + 0.09, 140, 60, 0.15, 0.7);
            if (w === 7) crackle(t + dt + 0.09, 0.12, 5, 0.25);
          });
          if (w === 7) {
            tn(t, 0.55, { type: 'square', f0: 60, g: 0.1, lp: 1500, hold: 0.4, rev: 0.1 });
          }
          break;
        case 2: {
          // drill
          const X = sx(),
            out = outNode(0.15),
            e = G(0),
            car = O(X, 'sawtooth', 120, t),
            m = O(X, 'square', 30, t),
            mg = G(40),
            lp = BQ('lowpass', 2200, 2);
          car.frequency.linearRampToValueAtTime(240, t + 0.7);
          m.connect(mg);
          mg.connect(car.frequency);
          car.connect(lp);
          lp.connect(e);
          e.connect(out);
          ahr(e, t, 0.04, 0.25, 0.6, 0.1);
          run(car, t, t + 0.8);
          run(m, t, t + 0.8);
          nz(t, 0.75, { type: 'bandpass', f0: 1800, f1: 3000, Q: 2, g: 0.2, a: 0.05 });
          [0.28, 0.35, 0.39, 0.48, 0.55].forEach((dt) => {
            fm(t + dt, 0.12, { f: 700, r: 1.41, idx: 3, g: 0.2 });
            nz(t + dt, 0.05, { type: 'highpass', f0: 3500, g: 0.3, a: 0.001 });
          });
          sub(t + 0.55, 110, 45, 0.3, 0.8);
          break;
        }
        case 3:
        case 4:
        case 6: {
          // linked cannon / railgun / twin buster
          if (w === 4) {
            tn(t, 0.35, { f0: 800, f1: 4200, g: 0.12, rev: 0.1 });
            crackle(t, 0.35, 8, 0.18);
          }
          const t2 = t + (w === 4 ? 0.36 : 0);
          const shots =
            w === 6
              ? [
                  [0, -0.5],
                  [0.06, 0.5],
                ]
              : w === 3
                ? [
                    [0, 0],
                    [0.12, 0],
                  ]
                : [[0, 0]];
          for (const [dt, pan] of shots) {
            sub(t2 + dt, 150, 42, 0.4, 0.95);
            nz(t2 + dt, 0.35, { type: 'lowpass', f0: 3000, f1: 200, g: 0.6, a: 0.002, rev: 0.3, pan });
            fm(t2 + dt, 0.3, { f: 160, r: 1.41, idx: 3, g: 0.2, pan });
          }
          if (w === 4) tn(t2, 0.3, { type: 'sawtooth', f0: 3000, f1: 180, g: 0.2, lp: 6000, rev: 0.2 });
          if (w === 6) {
            fx.laserHum(t2 + 0.12);
          }
          break;
        }
      }
    },
    laserHum(t: number) {
      for (const r of [1, 1.5, 2])
        tn(t, 0.6, { type: 'sawtooth', f0: 220 * r, f1: 180 * r, g: 0.07, lp: 2500, hold: 0.4, rev: 0.3 });
    },
    roarBiped(t: number) {
      roar(t, {
        f: [
          [0, 110],
          [0.25, 175],
          [0.7, 150],
          [1.15, 90],
        ],
        form: [
          [700, 5, 0.9],
          [1150, 6, 0.7],
        ],
        rough: 0.6,
        rate: 38,
        g: 0.5,
        dur: 1.2,
        noise: 900,
        subF: 55,
      });
    },
    roarWyvern(t: number) {
      roar(t, {
        f: [
          [0, 330],
          [0.2, 620],
          [0.55, 520],
          [0.9, 280],
        ],
        form: [
          [1500, 5, 0.9],
          [2600, 6, 0.6],
        ],
        rough: 0.5,
        rate: 55,
        g: 0.38,
        dur: 0.95,
        noise: 2500,
        ng: 0.25,
        body: 1200,
      });
    },
    roarQuad(t: number) {
      roar(t, {
        f: [
          [0, 70],
          [0.3, 95],
          [0.8, 80],
          [1.3, 55],
        ],
        form: [
          [400, 4, 1],
          [800, 5, 0.6],
        ],
        rough: 0.7,
        rate: 25,
        g: 0.6,
        dur: 1.35,
        noise: 300,
        ng: 0.5,
        subF: 45,
        body: 350,
      });
    },
    roarMecha(t: number) {
      roar(t, {
        wave: 'square',
        f: [
          [0, 140],
          [0.25, 260],
          [0.7, 220],
          [1.15, 120],
        ],
        form: [
          [900, 5, 0.8],
          [1800, 6, 0.6],
        ],
        rough: 0.5,
        rate: 30,
        ring: 73,
        crush: 6,
        g: 0.4,
        dur: 1.2,
        subF: 60,
      });
      tn(t, 1.1, { f0: 2000, f1: 2600, g: 0.05, rev: 0.2 });
      for (let i = 0; i < 6; i++)
        tn(t + 0.1 + i * 0.15, 0.05, { type: 'square', f0: 1500 + (i % 3) * 400, g: 0.07, rev: 0.1 });
      fx.servo(t, 0.3, 200, 500, 0.1);
    },
    roarCosmic(t: number) {
      roar(t, {
        wave: 'triangle',
        f: [
          [0, 220],
          [0.5, 330],
          [1.2, 300],
          [1.6, 200],
        ],
        form: [
          [880, 3, 0.8],
          [1760, 4, 0.5],
        ],
        rough: 0.3,
        rate: 7,
        g: 0.45,
        dur: 1.6,
        rev: 0.7,
        body: 900,
      });
      fm(t, 1.6, { f: 440, r: 1.5, idx: 1.2, g: 0.12, rev: 0.7 });
      tn(t, 1.6, { f0: 223, f1: 333, g: 0.12, rev: 0.7 });
    },
    siren(t: number) {
      for (let i = 0; i < 6; i++)
        tn(t + i * 0.22, 0.22, {
          type: 'square',
          f0: i % 2 ? 660 : 880,
          g: 0.14,
          lp: 3000,
          a: 0.01,
          hold: 0.18,
          rev: 0.2,
        });
      tn(t, 1.4, {
        glide: [
          [0.35, 1100],
          [0.7, 600],
          [1.05, 1100],
          [1.4, 600],
        ],
        f0: 600,
        g: 0.1,
        rev: 0.2,
        hold: 1.2,
      });
      nz(t + 0.3, 1.4, { type: 'bandpass', f0: 300, f1: 3200, Q: 3, g: 0.3, a: 1.3, rev: 0.2 });
      tn(t + 0.3, 1.4, { type: 'sawtooth', f0: 100, f1: 900, g: 0.14, lp: 3000, a: 1.3, rev: 0.2 });
      const X = sx(),
        out = outNode(0.2),
        e = G(0),
        o = O(X, 'sawtooth', 200, t + 0.3),
        trem = O(X, 'sine', 4, t + 0.3),
        tg = G(0.5);
      o.frequency.exponentialRampToValueAtTime(1200, t + 1.7);
      trem.frequency.linearRampToValueAtTime(24, t + 1.7);
      trem.connect(tg);
      tg.connect(e.gain);
      const lp = BQ('lowpass', 2500);
      o.connect(lp);
      lp.connect(e);
      e.connect(out);
      e.gain.setValueAtTime(0.0001, t + 0.3);
      e.gain.linearRampToValueAtTime(0.12, t + 1.7);
      e.gain.linearRampToValueAtTime(0.0001, t + 1.75);
      run(o, t + 0.3, t + 1.76);
      run(trem, t + 0.3, t + 1.76);
      fm(t + 1.75, 0.5, { f: 2093, r: 3.5, idx: 0.8, g: 0.2, rev: 0.4 });
    },
    piyo(t: number) {
      for (let i = 0; i < 4; i++) tn(t + i * 0.2, 0.16, { f0: 1400, f1: 2100, g: 0.16, rev: 0.3 });
    },
    purify(t: number) {
      [84, 86, 88, 91, 93, 96, 100].forEach((m, i) =>
        fm(t + i * 0.07, 1.2, { f: mtof(m), r: 3.5, idx: 0.7, g: 0.14, rev: 0.6, pan: ((i % 3) - 1) * 0.4 }),
      );
      nz(t, 1.2, { type: 'highpass', f0: 7000, g: 0.07, a: 0.3, rev: 0.5 });
    },
    thud(t: number) {
      sub(t, 72, 28, 1.4, 1.1);
      nz(t, 1.2, { type: 'lowpass', f0: 520, f1: 70, g: 0.9, a: 0.004, rev: 0.4 });
      nz(t + 0.02, 1, { type: 'bandpass', f0: 140, Q: 1, g: 0.5, a: 0.02, rev: 0.3 });
      for (let i = 0; i < 8; i++)
        nz(t + 0.15 + Math.random() * 0.5, 0.06, {
          type: 'bandpass',
          f0: 1200 + Math.random() * 1500,
          Q: 2,
          g: 0.15,
          a: 0.001,
          rev: 0.2,
        });
    },
    fallBoom(t: number, delay = 1.15) {
      fx.thud(t);
      fx.boom(t + delay);
    },
    boom(t2: number) {
      tn(t2, 0.5, { type: 'sawtooth', f0: 2000, f1: 90, g: 0.2, lp: 6000, rev: 0.4 });
      explosion(t2, 1.35);
      fm(t2 + 0.1, 1.5, { f: 1046, r: 3.5, idx: 0.5, g: 0.06, rev: 0.7 });
    },
    ocean(t: number) {
      sub(t, 95, 40, 0.35, 0.8);
      nz(t, 0.65, { type: 'bandpass', f0: 380, f1: 2600, Q: 0.8, g: 0.75, a: 0.05, rev: 0.3 });
      nz(t + 0.15, 1.4, { type: 'highpass', f0: 1500, f1: 4000, g: 0.35, a: 0.1, rev: 0.5 });
      for (let i = 0; i < 16; i++) {
        const tt = t + 0.3 + Math.random() * 1.1,
          f = 900 + Math.random() * 1800;
        tn(tt, 0.07, { f0: f, f1: f * 1.6, g: 0.08, rev: 0.4, pan: Math.random() - 0.5 });
      }
    },
    ice(t: number) {
      nz(t, 0.03, { type: 'highpass', f0: 5000, g: 0.8, a: 0.001 });
      for (let i = 0; i < 10; i++)
        fm(t + Math.random() * 0.12, 0.2 + Math.random() * 0.7, {
          f: 1800 + Math.random() * 4200,
          r: 1.3 + Math.random() * 2.4,
          idx: 0.8,
          g: 0.1,
          rev: 0.5,
          pan: Math.random() - 0.5,
        });
      nz(t, 0.4, { type: 'highpass', f0: 6000, g: 0.25, a: 0.002, rev: 0.4 });
      sub(t, 140, 70, 0.2, 0.5);
      tn(t + 0.05, 0.9, { f0: 3520, g: 0.06, rev: 0.6 });
    },
    sky(t: number) {
      nz(t, 0.9, { type: 'lowpass', f0: 900, f1: 280, g: 0.7, a: 0.04, rev: 0.4 });
      sub(t, 110, 55, 0.35, 0.8);
      fx.whoosh(t + 0.1, 0.5, 1500, 400, 0.25);
    },
    volcano(t: number) {
      const X = sx(),
        out = outNode(0.3),
        lp = BQ('lowpass', 180, 1),
        e = G(0),
        s = NS(X),
        lfo = O(X, 'sine', 9, t),
        lg = G(0.4);
      lfo.connect(lg);
      lg.connect(e.gain);
      s.connect(lp);
      lp.connect(e);
      e.connect(out);
      e.gain.setValueAtTime(0.0001, t);
      e.gain.linearRampToValueAtTime(0.7, t + 0.6);
      e.gain.linearRampToValueAtTime(0.0001, t + 1.05);
      run(s, t, t + 1.1, 0.3);
      run(lfo, t, t + 1.1);
      sub(t, 45, 40, 1, 0.6);
      const t2 = t + 1;
      sub(t2, 85, 32, 0.5, 0.95);
      nz(t2, 0.8, { type: 'bandpass', f0: 2000, f1: 5000, Q: 1, g: 0.4, a: 0.01, rev: 0.4 });
      crackle(t2, 0.7, 14, 0.25);
    },
    canyon(t: number) {
      [0, 0.18, 0.3].forEach((dt, i) => {
        nz(t + dt, 0.35, { type: 'bandpass', f0: 700 - i * 120, Q: 1.2, g: 0.6, a: 0.002, rev: 0.35 });
        sub(t + dt, 120, 45, 0.3, 0.8);
      });
      for (let i = 0; i < 10; i++)
        nz(t + 0.3 + Math.random() * 0.6, 0.04, {
          type: 'bandpass',
          f0: 2500 + Math.random() * 2000,
          Q: 3,
          g: 0.15,
          a: 0.001,
        });
    },
    space(t: number) {
      tn(t, 1.8, { f0: 330, g: 0.18, rev: 0.7, hold: 1.2 });
      tn(t, 1.8, { f0: 333.5, g: 0.18, rev: 0.7, hold: 1.2 });
      fm(t, 1.8, { f: 660, r: 1.5, idx: 1.5, g: 0.12, rev: 0.8 });
      sub(t, 80, 50, 0.6, 0.6);
      const X = sx(),
        out = outNode(0.6),
        e = G(0),
        o = O(X, 'triangle', 110, t),
        am = O(X, 'sine', 4, t),
        ag = G(0.5);
      am.connect(ag);
      ag.connect(e.gain);
      o.connect(e);
      e.connect(out);
      ahr(e, t, 0.2, 0.2, 1.2, 0.4);
      run(o, t, t + 1.85);
      run(am, t, t + 1.85);
    },
    gachaCoin(t: number, power = 1) {
      // Rim hits the slot, then the lower metal stop. Their decays overlap.
      for (const [offset, hz, level, tail] of [[0, 1640, .116, .22], [.145, 1140, .139, .302]]) {
        const start = t + offset;
        fm(start, tail, { f: hz, r: 1.37, idx: .64, idec: .051, a: .002, g: level * power, rev: .055 });
        tn(start, tail * .71, { f0: hz * 1.72, a: .002, g: level * power * .4, rev: .035 });
        nz(start, .032, { f0: 2500, f1: 1050, Q: 1.3, a: .0016, g: .092 * power, rev: 0 });
      }
    },
    gachaRatchet(t: number, power = 1) {
      // One light pawl at 30 degrees; the 90-degree detent replaces this sound.
      shell(t, 739, .096 * power, .067);
    },
    gachaGear(t: number, power = 1) {
      shell(t, 422, .157 * power, .103);
      tn(t, .136, { f0: 191, f1: 127, a: .003, g: .117 * power, rev: 0 });
      shell(t + .031, 596, .079 * power, .058);
    },
    gachaCollision(t: number, power = 1) {
      if (power <= 0 || t - lastCollision < .08) return;
      lastCollision = t;
      shell(t, 534 + power * 118, .054 * power, .066);
    },
    gachaDrop(t: number, power = 1) {
      // Start exactly on tray contact. A low tray mode supports the shell;
      // smaller rebounds give way to slower rolling contacts at the lip.
      tn(t, .19, { f0: 232, f1: 113, a: .004, g: .188 * power, rev: .024 });
      shell(t, 438, .147 * power, .135);
      shell(t + .107, 527, .092 * power, .09);
      shell(t + .17, 568, .059 * power, .069);
      nz(t + .174, .223, { f0: 712, f1: 319, a: .033, Q: .94, g: .076 * power, rev: 0, lin: true });
      for (const [offset, level] of [[.204,.04],[.251,.034],[.312,.029],[.394,.024]]) {
        tn(t + offset, .046, { f0: 431, f1: 332, a: .002, g: level * power, rev: 0 });
      }
    },
    gachaOpen(t: number, power = 1) {
      // Flexible catch releases, then the two halves spring apart.
      nz(t, .047, { f0: 960, f1: 2480, a: .012, Q: 1, g: .17 * power, rev: 0 });
      shell(t + .016, 1014, .139 * power, .067);
      tn(t + .028, .134, { f0: 354, f1: 564, a: .0025, g: .114 * power, rev: .02 });
    },
    gachaDock(t: number, power = 1) {
      // Short, dry joint closure. No fanfare over the next spoken prompt.
      shell(t, 299, .164 * power, .115);
      fm(t + .037, .128, { f: 593, r: 1.51, idx: .94, idec: .027, g: .11 * power, rev: .03 });
      tn(t + .039, .148, { f0: 228, f1: 138, a: .003, g: .132 * power, rev: 0 });
    },
    capTap(t: number, stage = 1) {
      fm(t, 0.14, { f: 520 + stage * 120, r: 1.41, idx: 2, g: 0.3, rev: 0.2 });
      nz(t, 0.03, { type: 'highpass', f0: 3000, g: 0.4, a: 0.001 });
      sub(t, 160, 80, 0.08, 0.4);
      if (stage >= 3) fm(t + 0.05, 0.5, { f: 2093, r: 3.5, idx: 0.6, g: 0.12, rev: 0.5 });
    },
    capOpen(t: number) {
      nz(t, 0.2, { type: 'bandpass', f0: 2000, Q: 0.8, g: 0.5, a: 0.002 });
      sub(t, 140, 50, 0.3, 0.8);
      [72, 76, 79, 84, 88, 91, 96].forEach((m, i) =>
        fm(t + 0.08 + i * 0.05, 0.9, { f: mtof(m), r: 3.5, idx: 0.7, g: 0.12, rev: 0.5 }),
      );
      brassHit(t + 0.45, [60, 64, 67, 72], 0.5, 0.7);
    },
    kiran(t: number) {
      [96, 100, 103, 108].forEach((m, i) =>
        fm(t + i * 0.04, 0.7, { f: mtof(m), r: 3.5, idx: 0.6, g: 0.12, rev: 0.5 }),
      );
      nz(t, 0.4, { type: 'highpass', f0: 7000, g: 0.1, a: 0.05, rev: 0.4 });
    },
    flash(t: number) {
      sub(t, 100, 40, 0.6, 0.8);
      nz(t, 0.8, { type: 'highpass', f0: 5000, f1: 9000, g: 0.15, a: 0.01, rev: 0.5 });
    },

    city(t: number) {
      sub(t, 85, 30, 0.8, 1.05);
      fx.clank(t, 0.8);
    },
    hint(t: number) {
      [392, 523].forEach((f, i) => fm(t + 0.12 * i, 0.35, { f, r: 2, g: 0.13 }));
    },
    shield(t: number) {
      fm(t, 0.4, { f: 1319, f1: 2100, r: 1.41, g: 0.19 });
    },
    goo(t: number) {
      tn(t, 0.25, { type: 'triangle', f0: 420, f1: 65, g: 0.25 });
      sub(t, 102, 54, 0.21);
    },
    blaster(t: number) {
      fx.laserHum(t);
      tn(t, 0.65, { f0: 960, f1: 90, type: 'sawtooth', g: 0.18 });
      nz(t, 0.38, { f0: 2400, f1: 510, g: 0.32 });
    },
    transform(t: number) {
      fx.flash(t);
      brassHit(t, [48, 60, 64, 67], 0.5);
    },
    small(t: number) {
      brassHit(t, [60, 64, 67], 0.23, 0.55);
      fx.kiran(t + 0.1);
    },
  };
  return fx;
}
const aliases = {
  splash: 'ocean',
  shatter: 'ice',
  whoosh: 'sky',
  rumble: 'volcano',
  orbit: 'space',
  sand: 'canyon',
  gather: 'siren',
  release: 'coreOff',
  pack: 'small',
  connect: 'small',
  launch: 'small',
  equip: 'dock',
  beam: 'rainbow',
  spark: 'kiran',
  rail: 'railTick',
  bigclank: 'bigClank',
  kick: 'hikick',
  boost: 'rider',
  punch: 'rush',
  crack: 'impact',
  capsuleOpen: 'capOpen',
  funnel: 'laserHum',
} as const;
const legacyWeapons = { slash: 0, thrust: 1, drill: 2, cannon: 3 };
type Recipes = ReturnType<typeof recipes>;
export type Effect =
  | Exclude<keyof Recipes, 'laser'>
  | keyof typeof aliases
  | keyof typeof legacyWeapons
  | 'roar'
  | 'combine'
  | 'charge'
  | 'capsuleTap';
export type Options = { stage?: number; weapon?: number; skeleton?: Rig; delay?: number; power?: number };

export function playEffect(fx: Recipes, t: number, name: Effect, options: Options = {}) {
  switch (name) {
    case 'gachaCoin':
    case 'gachaRatchet':
    case 'gachaGear':
    case 'gachaCollision':
    case 'gachaDrop':
    case 'gachaOpen':
    case 'gachaDock': {
      const power = options.power ?? 1;
      if (Number.isFinite(power) && power > 0) fx[name](t, Math.min(1, power));
      return;
    }
    case 'roar':
      return {
        biped: fx.roarBiped,
        quad: fx.roarQuad,
        wyvern: fx.roarWyvern,
        mecha: fx.roarMecha,
        cosmic: fx.roarCosmic,
      }[options.skeleton ?? 'biped'](t);
    case 'combine':
      return fx.clank(t, 1.2);
    case 'coreOn':
    case 'charge':
      return fx.coreOn(t, options.stage ?? 1);
    case 'chargeUp':
      return fx.chargeUp(t, options.stage ?? 1);
    case 'capTap':
    case 'capsuleTap':
      return fx.capTap(t, options.stage);
    case 'clash': return fx.clash(t);
    case 'fightHit':
      return fx.fightHit(t, options.power ?? 1, options.stage === 1, options.weapon);
    case 'weapon':
      return fx.weapon(t, options.weapon ?? 0);
    case 'slash':
    case 'thrust':
    case 'drill':
    case 'cannon':
      return fx.weapon(t, options.weapon ?? legacyWeapons[name]);
    case 'fallBoom':
      return fx.fallBoom(t, options.delay);
    case 'jet':
      return fx.jet(t, 0.4);
    default:
      const id =
        name in aliases
          ? aliases[name as keyof typeof aliases]
          : (name as Exclude<typeof name, keyof typeof aliases>);
      fx[id](t);
  }
}
