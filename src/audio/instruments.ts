export const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
export function curveSoft(ceiling = 1) {
  const c = new Float32Array(2049);
  for (let i = 0; i < c.length; i++) {
    const x = (2 * i) / (c.length - 1) - 1,
      a = Math.abs(x);
    const knee = 0.8 * ceiling, rest = ceiling - knee;
    c[i] = Math.sign(x) * (a <= knee ? a : knee + rest * Math.tanh((a - knee) / rest));
  }
  return c;
}
export function curveDrive(k: number) {
  const c = new Float32Array(2049),
    n = Math.tanh(k);
  for (let i = 0; i < c.length; i++) {
    const x = (2 * i) / (c.length - 1) - 1;
    c[i] = Math.tanh(k * x) / n;
  }
  return c;
}
export function curveCrush(steps: number) {
  const c = new Float32Array(2049);
  for (let i = 0; i < c.length; i++) {
    const x = (2 * i) / (c.length - 1) - 1;
    c[i] = Math.round(x * steps) / steps;
  }
  return c;
}

export type Registry = { reg: Set<AudioScheduledSourceNode> };
export type Part = 'brass' | 'lead' | 'deco' | 'bass' | 'drums';
export function createSynth(ctx: AudioContext) {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  function G(v = 1) {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
  }
  function BQ(type: BiquadFilterType, f: number, Q = 1, gain = 0) {
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = Q;
    b.gain.value = gain;
    return b;
  }
  function shaper(curve: Float32Array<ArrayBuffer>) {
    const w = ctx.createWaveShaper();
    w.curve = curve;
    w.oversample = '2x';
    return w;
  }
  function track<T extends AudioScheduledSourceNode>(X: Registry, node: T) {
    X.reg.add(node);
    node.onended = () => {
      X.reg.delete(node);
      try {
        node.disconnect();
      } catch (e) {}
    };
    return node;
  }
  function O(X: Registry, type: OscillatorType | 'pulse', f: number, t: number) {
    const o = track(X, ctx.createOscillator());
    if (type === 'pulse') o.setPeriodicWave(pulseWave());
    else o.type = type;
    o.frequency.setValueAtTime(f, t);
    return o;
  }
  function NS(X: Registry) {
    const s = track(X, ctx.createBufferSource());
    s.buffer = noise;
    s.loop = true;
    return s;
  }
  let pw: { ctx: AudioContext; w: PeriodicWave } | undefined;
  function pulseWave() {
    if (pw && pw.ctx === ctx) return pw.w;
    const n = 32,
      re = new Float32Array(n),
      im = new Float32Array(n);
    for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25);
    pw = { ctx, w: ctx.createPeriodicWave(re, im) };
    return pw.w;
  }
  function perc(g: GainNode, t: number, a: number, peak: number, dec: number) {
    const p = g.gain;
    p.setValueAtTime(0.0001, t);
    p.linearRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    p.exponentialRampToValueAtTime(0.0001, t + a + dec);
    return t + a + dec;
  }
  function ahr(g: GainNode, t: number, a: number, peak: number, hold: number, rel: number) {
    const p = g.gain;
    p.setValueAtTime(0.0001, t);
    p.linearRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    p.setValueAtTime(Math.max(peak, 0.0002), t + a + hold);
    p.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
    return t + a + hold + rel;
  }
  function run(src: AudioScheduledSourceNode, t: number, end: number, off?: number) {
    if (off !== undefined && 'buffer' in src) (src as AudioBufferSourceNode).start(t, off);
    else src.start(t);
    src.stop(end + 0.05);
  }

  return { ctx, G, BQ, shaper, O, NS, perc, ahr, run };
}
export type Synth = ReturnType<typeof createSynth>;
export type Instruments = ReturnType<typeof makeInst>;
export function makeInst(
  { G, BQ, shaper, O, NS, perc, ahr, run }: Synth,
  X: Registry & { out: Record<Part, GainNode> },
) {
  const o = X.out;
  const leadIn = G(1),
    lsh = shaper(curveDrive(3.2)),
    llp = BQ('lowpass', 3800, 0.7),
    lhp = BQ('highpass', 140, 0.7),
    lout = G(0.55);
  leadIn.connect(lsh);
  lsh.connect(llp);
  llp.connect(lhp);
  lhp.connect(lout);
  lout.connect(o.lead);
  const bassIn = G(1),
    bsh = shaper(curveDrive(1.6)),
    blp = BQ('lowpass', 2600, 0.7);
  bassIn.connect(bsh);
  bsh.connect(blp);
  blp.connect(o.bass);

  const I = {
    brass(t: number, m: number, dur: number, v = 0.8) {
      const f = mtof(m),
        g = G(0),
        lp = BQ('lowpass', 400, 1.1),
        fo = BQ('peaking', 1300, 1.3, 4);
      const end = t + Math.max(dur, 0.08),
        e1 = t + 0.035,
        e2 = Math.max(e1 + 0.01, Math.min(t + 0.22, end)),
        eE = Math.max(e2, end);
      const top = Math.min(f * 8 + 1500, 9000),
        sus = Math.min(f * 4 + 700, 5200);
      lp.frequency.setValueAtTime(Math.max(f * 1.1, 260), t);
      lp.frequency.linearRampToValueAtTime(top * (0.6 + 0.4 * v), t + 0.06);
      lp.frequency.exponentialRampToValueAtTime(sus, Math.max(t + 0.07, e2));
      lp.frequency.setValueAtTime(sus, eE);
      lp.frequency.exponentialRampToValueAtTime(Math.max(f, 220), eE + 0.18);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.3 * v, e1);
      g.gain.linearRampToValueAtTime(0.22 * v, e2);
      g.gain.setValueAtTime(0.22 * v, eE);
      g.gain.exponentialRampToValueAtTime(0.0001, eE + 0.17);
      for (const [type, d, lv] of [
        ['sawtooth', -10, 0.34],
        ['sawtooth', 0, 0.34],
        ['sawtooth', 9, 0.34],
        ['square', -1200, 0.12],
      ] as const) {
        const s = O(X, type, f, t),
          sg = G(lv);
        s.detune.setValueAtTime(d - 45, t);
        s.detune.linearRampToValueAtTime(d, t + 0.055);
        s.connect(sg);
        sg.connect(lp);
        run(s, t, eE + 0.2);
      }
      lp.connect(fo);
      fo.connect(g);
      g.connect(o.brass);
    },
    lead(t: number, m: number, dur: number, v = 0.8) {
      const f = mtof(m),
        g = G(0),
        end = t + Math.max(dur, 0.06);
      const lfo = O(X, 'sine', 5.6, t),
        lg = G(0);
      lg.gain.setValueAtTime(0, t);
      lg.gain.setValueAtTime(0, t + 0.14);
      lg.gain.linearRampToValueAtTime(dur > 0.25 ? 24 : 4, t + 0.34);
      lfo.connect(lg);
      run(lfo, t, end + 0.15);
      for (const [type, d] of [
        ['sawtooth', -7],
        ['square', 7],
        ['sawtooth', 1200],
      ] as const) {
        const s = O(X, type, f, t),
          sg = G(type === 'sawtooth' && d === 1200 ? 0.12 : 0.5);
        if (dur > 0.25) {
          s.detune.setValueAtTime(d - 110, t);
          s.detune.linearRampToValueAtTime(d, t + 0.06);
        } else s.detune.setValueAtTime(d, t);
        lg.connect(s.detune);
        s.connect(sg);
        sg.connect(g);
        run(s, t, end + 0.15);
      }
      const e1 = t + 0.012,
        e2 = Math.max(e1 + 0.01, Math.min(t + 0.16, end));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.32 * v, e1);
      g.gain.linearRampToValueAtTime(0.24 * v, e2);
      g.gain.setValueAtTime(0.24 * v, Math.max(e2, end));
      g.gain.exponentialRampToValueAtTime(0.0001, Math.max(e2, end) + 0.12);
      g.connect(leadIn);
    },
    chug(t: number, m: number, dur: number, v = 0.5) {
      const g = G(0),
        lp = BQ('lowpass', 1100, 1.2);
      for (const iv of [0, 7, 12]) {
        const s = O(X, 'sawtooth', mtof(m + iv), t);
        s.connect(lp);
        run(s, t, t + dur + 0.05);
      }
      lp.connect(g);
      perc(g, t, 0.003, 0.26 * v, Math.max(dur, 0.08));
      g.connect(leadIn);
    },
    pluck(t: number, m: number, dur: number, v = 0.7) {
      const f = mtof(m),
        g = G(0),
        lp = BQ('lowpass', 4500, 3);
      lp.frequency.setValueAtTime(5200, t);
      lp.frequency.exponentialRampToValueAtTime(900, t + 0.2);
      for (const [type, d] of [
        ['sawtooth', -8],
        ['square', 8],
      ] as const) {
        const s = O(X, type, f, t);
        s.detune.value = d;
        s.connect(lp);
        run(s, t, t + 0.5);
      }
      lp.connect(g);
      perc(g, t, 0.003, 0.26 * v, Math.max(0.32, dur));
      g.connect(o.lead);
    },
    bass(t: number, m: number, dur: number, v = 0.8) {
      const f = mtof(m),
        end = t + Math.max(dur, 0.06);
      const car = O(X, 'sawtooth', f, t),
        lp = BQ('lowpass', f * 10, 2),
        g = G(0);
      lp.frequency.setValueAtTime(Math.min(f * 12, 3200), t);
      lp.frequency.exponentialRampToValueAtTime(f * 3, t + 0.14);
      const mod = O(X, 'sine', f, t),
        mg = G(0);
      mg.gain.setValueAtTime(f * 1.6, t);
      mg.gain.exponentialRampToValueAtTime(f * 0.15, t + 0.12);
      mod.connect(mg);
      mg.connect(car.frequency);
      car.connect(lp);
      lp.connect(g);
      g.connect(bassIn);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.32 * v, t + 0.005);
      g.gain.linearRampToValueAtTime(0.22 * v, Math.min(t + 0.1, end));
      g.gain.setValueAtTime(0.22 * v, end);
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.07);
      run(car, t, end + 0.08);
      run(mod, t, end + 0.08);
      const sf = f < 92 ? f : f / 2,
        so = O(X, 'sine', sf, t),
        sg = G(0);
      so.connect(sg);
      sg.connect(o.bass);
      ahr(sg, t, 0.012, 0.24 * v, Math.max(dur - 0.02, 0.02), 0.08);
      run(so, t, end + 0.1);
    },
    kick(t: number, v = 1) {
      const s = O(X, 'sine', 170, t),
        g = G(0);
      s.frequency.exponentialRampToValueAtTime(48, t + 0.12);
      s.connect(g);
      g.connect(o.drums);
      perc(g, t, 0.002, 0.95 * v, 0.38);
      run(s, t, t + 0.42);
      const k = O(X, 'triangle', 240, t),
        kg = G(0);
      k.frequency.exponentialRampToValueAtTime(110, t + 0.04);
      k.connect(kg);
      kg.connect(o.drums);
      perc(kg, t, 0.001, 0.28 * v, 0.05);
      run(k, t, t + 0.08);
      const n = NS(X),
        hp = BQ('highpass', 2600),
        ng = G(0);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(o.drums);
      perc(ng, t, 0.001, 0.32 * v, 0.016);
      run(n, t, t + 0.04, Math.random());
    },
    snare(t: number, v = 0.8) {
      const n = NS(X),
        hp = BQ('highpass', 900),
        g = G(0);
      n.connect(hp);
      hp.connect(g);
      g.connect(o.drums);
      perc(g, t, 0.001, 0.5 * v, 0.17);
      run(n, t, t + 0.2, Math.random());
      const n2 = NS(X),
        bp = BQ('bandpass', 4800, 0.8),
        g2 = G(0);
      n2.connect(bp);
      bp.connect(g2);
      g2.connect(o.drums);
      perc(g2, t, 0.001, 0.28 * v, 0.06);
      run(n2, t, t + 0.09, Math.random());
      const b = O(X, 'triangle', 235, t),
        bg = G(0);
      b.frequency.exponentialRampToValueAtTime(180, t + 0.08);
      b.connect(bg);
      bg.connect(o.drums);
      perc(bg, t, 0.001, 0.42 * v, 0.09);
      run(b, t, t + 0.12);
    },
    hat(t: number, open: boolean, v = 0.5) {
      const n = NS(X),
        hp = BQ('highpass', 7200),
        g = G(0);
      n.connect(hp);
      hp.connect(g);
      g.connect(o.drums);
      perc(g, t, 0.001, 0.22 * v, open ? 0.28 : 0.045);
      run(n, t, t + (open ? 0.32 : 0.07), Math.random());
    },
    crash(t: number, v = 0.8) {
      const n = NS(X),
        hp = BQ('highpass', 3600),
        g = G(0);
      n.connect(hp);
      hp.connect(g);
      g.connect(o.drums);
      perc(g, t, 0.002, 0.34 * v, 1.5);
      run(n, t, t + 1.55, Math.random());
      const n2 = NS(X),
        bp = BQ('bandpass', 7000, 0.7),
        g2 = G(0);
      n2.connect(bp);
      bp.connect(g2);
      g2.connect(o.drums);
      perc(g2, t, 0.002, 0.2 * v, 0.8);
      run(n2, t, t + 0.85, Math.random());
    },
    tom(t: number, m: number, v = 0.7) {
      const f = mtof(m),
        s = O(X, 'sine', f * 1.7, t),
        g = G(0);
      s.frequency.exponentialRampToValueAtTime(f, t + 0.16);
      s.connect(g);
      g.connect(o.drums);
      perc(g, t, 0.002, 0.62 * v, 0.32);
      run(s, t, t + 0.36);
      const n = NS(X),
        bp = BQ('bandpass', f * 3, 1),
        ng = G(0);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(o.drums);
      perc(ng, t, 0.001, 0.14 * v, 0.05);
      run(n, t, t + 0.07, Math.random());
    },
    timp(t: number, m: number, v = 0.8) {
      const f = mtof(m);
      for (const [r, lv, d] of [
        [1, 0.7, 1.0],
        [1.5, 0.2, 0.5],
        [2, 0.14, 0.4],
      ]) {
        const s = O(X, 'sine', f * r * 1.04, t),
          g = G(0);
        s.frequency.exponentialRampToValueAtTime(f * r, t + 0.1);
        s.connect(g);
        g.connect(o.drums);
        perc(g, t, 0.004, lv * v, d);
        run(s, t, t + d + 0.05);
      }
      const n = NS(X),
        lp = BQ('lowpass', 500),
        ng = G(0);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(o.drums);
      perc(ng, t, 0.001, 0.35 * v, 0.09);
      run(n, t, t + 0.12, Math.random());
    },
    swell(t: number, dur: number, v = 0.7) {
      const n = NS(X),
        hp = BQ('highpass', 3000),
        g = G(0);
      n.connect(hp);
      hp.connect(g);
      g.connect(o.drums);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.32 * v, t + dur);
      g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.03);
      run(n, t, t + dur + 0.05, Math.random());
    },
    arp(t: number, m: number, dur: number, v = 0.6) {
      const s = O(X, 'pulse', mtof(m), t),
        lp = BQ('lowpass', 3600, 2),
        g = G(0);
      lp.frequency.setValueAtTime(3600, t);
      lp.frequency.exponentialRampToValueAtTime(1100, t + Math.max(dur, 0.05));
      s.connect(lp);
      lp.connect(g);
      g.connect(o.deco);
      perc(g, t, 0.003, 0.2 * v, Math.max(dur, 0.05));
      run(s, t, t + dur + 0.05);
    },
    pad(t: number, ms: number[], dur: number, v = 0.6) {
      const lp = BQ('lowpass', 1800, 0.5),
        g = G(0);
      lp.connect(g);
      g.connect(o.deco);
      for (const m of ms)
        for (const d of [-9, 9]) {
          const s = O(X, 'sawtooth', mtof(m), t);
          s.detune.value = d;
          s.connect(lp);
          run(s, t, t + dur + 0.6);
        }
      ahr(
        g,
        t,
        Math.min(0.25, dur * 0.4),
        (0.09 * v) / Math.max(1, ms.length / 3),
        Math.max(0.02, dur - 0.25),
        0.45,
      );
    },
    bell(t: number, m: number, dur: number, v = 0.6, ratio = 3.5) {
      const f = mtof(m),
        c = O(X, 'sine', f, t),
        md = O(X, 'sine', f * ratio, t),
        mg = G(0),
        g = G(0);
      mg.gain.setValueAtTime(f * 1.6, t);
      mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.3);
      md.connect(mg);
      mg.connect(c.frequency);
      c.connect(g);
      g.connect(o.deco);
      const d = Math.max(dur, 0.8);
      perc(g, t, 0.002, 0.26 * v, d);
      run(c, t, t + d);
      run(md, t, t + d);
    },
    bubble(t: number, m: number, v = 0.5) {
      const f = mtof(m),
        s = O(X, 'sine', f * 0.7, t),
        g = G(0);
      s.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.08);
      s.connect(g);
      g.connect(o.deco);
      perc(g, t, 0.002, 0.3 * v, 0.12);
      run(s, t, t + 0.16);
    },
    heavy(t: number, m: number, dur: number, v = 0.6) {
      const f = mtof(m),
        lp = BQ('lowpass', 900, 3),
        g = G(0),
        sh = shaper(curveDrive(2.5));
      lp.frequency.setValueAtTime(1600, t);
      lp.frequency.exponentialRampToValueAtTime(300, t + dur);
      for (const [type, r] of [
        ['sawtooth', 1],
        ['sawtooth', 1.007],
        ['square', 0.5],
      ] as const) {
        const s = O(X, type, f * r, t);
        s.connect(lp);
        run(s, t, t + dur + 0.05);
      }
      lp.connect(sh);
      sh.connect(g);
      g.connect(o.deco);
      perc(g, t, 0.004, 0.32 * v, dur);
    },
    shimmer(t: number, ms: number[], dur: number, v = 0.5) {
      const g = G(0),
        trem = O(X, 'sine', 6, t),
        tg = G(0.3);
      trem.connect(tg);
      tg.connect(g.gain);
      run(trem, t, t + dur + 0.5);
      for (const m of ms) {
        const s = O(X, 'sine', mtof(m), t);
        s.connect(g);
        run(s, t, t + dur + 0.5);
      }
      g.connect(o.deco);
      ahr(g, t, 0.3, 0.1 * v, Math.max(0.02, dur - 0.3), 0.4);
    },
  };
  return I;
}
