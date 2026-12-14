import { curveCrush, makeInst, type Synth, type Registry } from './instruments';
type Envelope = { g?: number; a?: number; rev?: number; pan?: number; f1?: number };
type Sweep = Envelope & { f0?: number };
type Roar = {
  wave?: OscillatorType;
  f: [number, number][];
  form: [number, number, number][];
  rough: number;
  rate: number;
  g: number;
  dur: number;
  rev?: number;
  body?: number;
  noise?: number;
  ng?: number;
  subF?: number;
  ring?: number;
  crush?: number;
};
export function primitives(synth: Synth, A: { SX: Registry; sfx: GainNode; revIn: AudioNode }) {
  const { ctx, G, BQ, shaper, O, NS, perc, ahr, run } = synth;
  function sx() {
    return A.SX;
  }
  function outNode(rev = 0.2, pan = 0) {
    let head = G(1),
      tail: AudioNode = head;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      head.connect(p);
      tail = p;
    }
    tail.connect(A.sfx);
    if (rev) {
      const s = G(rev);
      tail.connect(s);
      s.connect(A.revIn);
    }
    return head;
  }
  // noise burst with filter sweep
  function nz(t: number, d: number, o: Sweep & { type?: BiquadFilterType; Q?: number; lin?: boolean } = {}) {
    const X = sx(),
      { type = 'bandpass', f0 = 1000, f1 = 0, Q = 1, g = 0.5, a = 0.004, rev = 0.2, pan = 0, lin = false } = o;
    const s = NS(X),
      f = BQ(type, f0, Q),
      e = G(0),
      out = outNode(rev, pan);
    f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + d);
    e.gain.setValueAtTime(0.0001, t);
    e.gain.linearRampToValueAtTime(g, t + a);
    if (lin) e.gain.linearRampToValueAtTime(0.0001, t + d);
    else e.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f);
    f.connect(e);
    e.connect(out);
    run(s, t, t + d, Math.random());
  }
  // tone with pitch sweep (glide: array of [time, freq])
  function tn(
    t: number,
    d: number,
    o: Sweep & { type?: OscillatorType; glide?: [number, number][]; det?: number; lp?: number; hold?: number } = {},
  ) {
    const X = sx(),
      {
        type = 'sine',
        f0 = 440,
        f1 = 0,
        g = 0.4,
        a = 0.005,
        rev = 0.15,
        pan = 0,
        glide = null,
        det = 0,
        lp = 0,
        hold = 0,
      } = o;
    const s = O(X, type, f0, t),
      e = G(0),
      out = outNode(rev, pan);
    s.detune.value = det;
    if (glide) for (const [dt, f] of glide) s.frequency.exponentialRampToValueAtTime(f, t + dt);
    else if (f1) s.frequency.exponentialRampToValueAtTime(f1, t + d);
    if (hold) ahr(e, t, a, g, hold, Math.max(0.02, d - hold - a));
    else perc(e, t, a, g, d);
    if (lp) {
      const f = BQ('lowpass', lp, 0.8);
      s.connect(f);
      f.connect(e);
    } else s.connect(e);
    e.connect(out);
    run(s, t, t + d + 0.05);
    return s;
  }
  // FM metallic/crystal partial
  function fm(t: number, d: number, o: Envelope & { f?: number; r?: number; idx?: number; idec?: number } = {}) {
    const X = sx(),
      { f = 440, r = 1.41, idx = 1, g = 0.3, a = 0.002, rev = 0.25, pan = 0, f1 = 0, idec = 0 } = o;
    const c = O(X, 'sine', f, t),
      m = O(X, 'sine', f * r, t),
      mg = G(0),
      e = G(0),
      out = outNode(rev, pan);
    mg.gain.setValueAtTime(f * idx, t);
    mg.gain.exponentialRampToValueAtTime(Math.max(1, f * idx * 0.05), t + (idec || d));
    if (f1) {
      c.frequency.exponentialRampToValueAtTime(f1, t + d);
      m.frequency.exponentialRampToValueAtTime(f1 * r, t + d);
    }
    m.connect(mg);
    mg.connect(c.frequency);
    c.connect(e);
    perc(e, t, a, g, d);
    e.connect(out);
    run(c, t, t + d + 0.05);
    run(m, t, t + d + 0.05);
  }
  function sub(t: number, f0: number, f1: number, d: number, g = 0.9) {
    tn(t, d, { f0, f1, g, a: 0.004, rev: 0.05 });
  }
  function crackle(t: number, d: number, n: number, g = 0.25, f = 3500) {
    for (let i = 0; i < n; i++)
      nz(t + Math.random() * d, 0.012 + Math.random() * 0.02, {
        type: 'highpass',
        f0: f + Math.random() * 3000,
        g: g * (0.5 + Math.random() * 0.5),
        a: 0.001,
        rev: 0.1,
        pan: Math.random() * 1.2 - 0.6,
      });
  }
  function brassHit(t: number, ms: number[], dur: number, v = 0.8) {
    const X = {
      reg: A.SX.reg,
      out: { brass: outNode(0.25), lead: outNode(0.2), bass: outNode(0), drums: outNode(0.08), deco: outNode(0.3) },
    };
    const I = makeInst(synth, X);
    for (const m of ms) I.brass(t, m, dur, v);
    return I;
  }
  function sxInst(rev = 0.2) {
    const X = {
      reg: A.SX.reg,
      out: {
        brass: outNode(rev),
        lead: outNode(rev),
        bass: outNode(0),
        drums: outNode(0.08),
        deco: outNode(rev + 0.1),
      },
    };
    return makeInst(synth, X);
  }
  function explosion(t: number, size = 1) {
    sub(t, 115, 30, 1.2 * size, 1);
    nz(t, 1.3 * size, { type: 'lowpass', f0: 6500, f1: 140, Q: 0.7, g: 0.85, a: 0.003, rev: 0.5 });
    nz(t + 0.05, 1.6 * size, { type: 'bandpass', f0: 380, f1: 90, Q: 0.8, g: 0.55, a: 0.03, rev: 0.4 });
    fm(t, 0.35, { f: 90, r: 1.41, idx: 4, g: 0.35, rev: 0.3 });
    crackle(t + 0.08, 0.8 * size, Math.round(12 * size), 0.28);
    sxInst(0.3).crash(t, 0.8);
  }
  function roar(t: number, p: Roar) {
    const X = sx(),
      out = outNode(p.rev ?? 0.35),
      d = p.dur;
    const s = O(X, p.wave || 'sawtooth', p.f[0][1], t);
    for (const [dt, f] of p.f.slice(1)) s.frequency.linearRampToValueAtTime(f, t + dt);
    const s2 = O(X, p.wave || 'sawtooth', p.f[0][1] * 1.012, t);
    for (const [dt, f] of p.f.slice(1)) s2.frequency.linearRampToValueAtTime(f * 1.012, t + dt);
    const am = G(1 - p.rough / 2),
      lfo = O(X, 'sine', p.rate, t),
      lg = G(p.rough / 2);
    lfo.connect(lg);
    lg.connect(am.gain);
    const mix = G(1);
    s.connect(mix);
    s2.connect(mix);
    let src: AudioNode = mix;
    if (p.crush) {
      const c = shaper(curveCrush(p.crush));
      mix.connect(c);
      src = c;
    }
    if (p.ring) {
      const rg = G(0),
        ro = O(X, 'sine', p.ring, t);
      ro.connect(rg.gain);
      src.connect(rg);
      src = rg;
      run(ro, t, t + d + 0.1);
    }
    src.connect(am);
    const env = G(0);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(p.g, t + 0.08);
    env.gain.setValueAtTime(p.g, t + d * 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, t + d);
    for (const [ff, q, lv] of p.form) {
      const b = BQ('bandpass', ff, q),
        bg = G(lv);
      am.connect(b);
      b.connect(bg);
      bg.connect(env);
    }
    const body = BQ('lowpass', p.body || 600, 0.7),
      bdg = G(0.5);
    am.connect(body);
    body.connect(bdg);
    bdg.connect(env);
    env.connect(out);
    for (const o of [s, s2, lfo]) run(o, t, t + d + 0.1);
    if (p.noise) nz(t, d, { type: 'lowpass', f0: p.noise, Q: 0.7, g: p.ng || 0.35, a: 0.06, rev: 0.3 });
    if (p.subF) sub(t, p.subF * 1.3, p.subF, d * 0.9, 0.7);
  }

  return { sx, outNode, nz, tn, fm, sub, crackle, brassHit, sxInst, explosion, roar };
}
