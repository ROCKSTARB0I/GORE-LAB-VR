// The manor's gramophone: an original slow waltz for piano and cello, played off an old 78.
// Everything is made here: the piano strings (stretched, two per note, hammer thump), the
// cello (a bowed waveguide string with a wooden body), and then the record itself: the horn's
// narrow band, a little saturation, surface hiss, crackle and the odd pop, and the turntable's
// wow. It's mono, like the real thing, and it comes out of the horn: you hear it from where the
// gramophone stands, through the walls of the house, and not at all from outside.
//
//   const g = new Gramophone(ac, out);  g.build()  (renders a bit at a time; plays when ready)
//   g.update(dt, { pos, listener, yaw, inside, walls, floors })   every frame
//   g.stop()
const TAU = Math.PI * 2, SR = 22050;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const idle = () => new Promise(r => setTimeout(r, 0));

// ------------------------------------------------------------------ the instruments
// a piano string pair: stretched partials, a fast and a slow decay, a felt hammer
function piano(f, secs = 3.2) {
  const n = Math.floor(SR * secs), d = new Float32Array(n), r = rng(Math.round(f * 13));
  const B = 0.00038, K = Math.min(14, Math.floor(4800 / f));
  for (let k = 1; k <= K; k++) {
    const fk = k * f * Math.sqrt(1 + B * k * k), a = Math.pow(0.72, 1 + k * 0.12) / Math.pow(k, 1.1) * (k === 2 ? 0.85 : 1) * (k === 1 && f < 130 ? 0.7 : 1);
    const df = Math.exp(-(3.2 + k * 1.0 + f / 400) / SR), ds = Math.exp(-(0.35 + k * 0.2 + f / 1400) / SR);
    for (const det of [-0.00045, 0.00045]) {
      const w = TAU * fk * (1 + det) / SR, c = Math.cos(w), s = Math.sin(w), ph = r() * TAU;
      let re = Math.cos(ph), im = Math.sin(ph), e1 = 0.5 * a, e2 = 0.5 * a;
      for (let i = 0; i < n; i++) { d[i] += (e1 + e2) * im; const nr = re * c - im * s; im = re * s + im * c; re = nr; e1 *= df; e2 *= ds; }
    }
  }
  let lp = 0; const hn = SR * 0.01 | 0; for (let i = 0; i < hn; i++) { lp += (r() * 2 - 1 - lp) * 0.3; d[i] += lp * 0.22 * (1 - i / hn); }
  let pk = 1e-6; for (const v of d) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < n; i++) d[i] /= pk;
  return d;
}
// a cello note: the bow's stick-slip on a waveguide string, vibrato that comes in late, a wooden body
function cello(f, dur, att = 0.35, seed = 1) {
  const rel = 0.6, n = Math.ceil(SR * (dur + rel + 0.1)), d = new Float32Array(n), r = rng(seed * 7 + 13);
  const beta = 0.13, base = SR / f - 1.45, bl0 = base * beta, nl0 = base * (1 - beta), size = Math.ceil(base) + 8;
  const neck = new Float32Array(size), bridge = new Float32Array(size); let wi = 0, lp = 0;
  const pole = 0.75 - 0.2 * 22050 / SR;
  const read = (line, dl) => { let p = wi - dl; if (p < 0) p += size; const i0 = p | 0, fr = p - i0, i1 = i0 + 1 === size ? 0 : i0 + 1; return line[i0] * (1 - fr) + line[i1] * fr; };
  const vRate = 5.1 + r() * 0.6, vDepth = 0.004, slope = 5 - 4 * 0.62, vmax = 0.17;
  const mode = (fc, q, g) => { const w = TAU * fc / SR, al = Math.sin(w) / (2 * q), a0 = 1 + al; return { b0: al / a0 * g, b2: -al / a0 * g, a1: -2 * Math.cos(w) / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 }; };
  const modes = [mode(205, 3, 1.0), mode(410, 4, 0.7), mode(1500, 1.5, 0.3)];
  let hiss = 0, rms = 0, cnt = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let env = t < att ? Math.sin(t / att * Math.PI / 2) ** 2 : t < dur ? 1 - 0.15 * (t - att) / Math.max(0.1, dur - att) : Math.max(0, 1 - (t - dur) / rel) ** 1.5;
    env *= 1 + 0.05 * Math.sin(t * 1.3 + seed);
    const bowV = vmax * env, vib = clamp((t - 0.4) / 0.5, 0, 1) * vDepth * Math.sin(TAU * vRate * t + seed);
    const nl = nl0 * (1 - vib), bl = bl0 * (1 - vib);
    lp = 0.95 * (1 - pole) * read(bridge, bl) + pole * lp;
    const bR = -lp, nR = -read(neck, nl), vd = bowV - (bR + nR);
    let fr = Math.abs(vd * slope) + 0.75; fr = Math.min(1, 1 / (fr * fr * fr * fr));
    const nv = vd * fr; neck[wi] = bR + nv; bridge[wi] = nR + nv; if (++wi === size) wi = 0;
    hiss += ((r() * 2 - 1) - hiss) * 0.3;
    const y = read(bridge, bl) + hiss * bowV * 0.2; let body = y * 0.4;
    for (const m of modes) { const o = m.b0 * y + m.b2 * m.x2 - m.a1 * m.y1 - m.a2 * m.y2; m.x2 = m.x1; m.x1 = y; m.y2 = m.y1; m.y1 = o; body += o; }
    d[i] = body; if (t > att && t < dur) { rms += body * body; cnt++; }
  }
  rms = Math.sqrt(rms / Math.max(1, cnt)) || 1;
  for (let i = 0; i < n; i++) d[i] /= rms * 3.2;
  return d;
}

// ------------------------------------------------------------------ the piece: "Valse de minuit", A minor, 3/4
// melody per bar: [beat, midi, beats]; harmony per bar: chord name
const CH = {
  Am: [45, [57, 60, 64]], Dm: [50, [57, 62, 65]], DmF: [41, [57, 62, 65]], E7: [40, [56, 62, 64]], E: [40, [56, 59, 64]],
  F: [41, [57, 60, 65]], G7: [43, [55, 59, 65]], C: [48, [55, 60, 64]], Am2: [45, [60, 64, 69]],
};
const A1 = [
  ['Am', [[0, 76, 2], [2, 72, 1]]], ['DmF', [[0, 74, 1.5], [1.5, 76, 0.5], [2, 77, 1]]], ['E7', [[0, 76, 2], [2, 68, 1]]], ['Am', [[0, 69, 2.5], [2.5, 71, 0.5]]],
  ['F', [[0, 72, 1.5], [1.5, 69, 0.5], [2, 72, 1]]], ['Dm', [[0, 77, 2], [2, 76, 0.5], [2.5, 74, 0.5]]], ['E', [[0, 72, 1], [1, 71, 1], [2, 68, 1]]], ['E7', [[0, 71, 2], [2, 64, 1]]],
];
const A2 = [
  ['Am', [[0, 76, 2], [2, 81, 1]]], ['Dm', [[0, 81, 1.5], [1.5, 79, 0.5], [2, 77, 1]]], ['G7', [[0, 77, 1], [1, 74, 1], [2, 71, 1]]], ['C', [[0, 76, 2], [2, 72, 1]]],
  ['F', [[0, 81, 1.5], [1.5, 79, 0.5], [2, 77, 1]]], ['Dm', [[0, 77, 1], [1, 76, 1], [2, 74, 1]]], ['E7', [[0, 74, 1.5], [1.5, 72, 0.5], [2, 71, 1]]], ['Am', [[0, 69, 3]]],
];
const B1 = [
  ['C', [[0, 79, 2], [2, 76, 1]]], ['G7', [[0, 77, 1.5], [1.5, 74, 0.5], [2, 71, 1]]], ['C', [[0, 72, 1], [1, 76, 1], [2, 79, 1]]], ['F', [[0, 81, 2], [2, 84, 1]]],
  ['Dm', [[0, 81, 1.5], [1.5, 77, 0.5], [2, 74, 1]]], ['G7', [[0, 79, 1], [1, 77, 1], [2, 74, 1]]], ['C', [[0, 76, 2], [2, 74, 0.5], [2.5, 72, 0.5]]], ['E7', [[0, 71, 2], [2, 76, 1]]],
];
const A3 = [...A1.slice(0, 6), ['E7', [[0, 71, 1], [1, 74, 1], [2, 68, 1]]], ['Am2', [[0, 69, 3]]]];
const CELLO = [[52, 3], [50, 3], [48, 3], [53, 3], [50, 3], [47, 3], [48, 3], [47, 1.5], [52, 1.5]];   // under the middle section, a bar each
function score() {
  const bars = [...A1, ...A2, ...B1, ...A3], notes = [], cello = [];
  let t = 0.8;   // (the needle finding the groove first)
  bars.forEach(([ch, mel], bi) => {
    const phraseEnd = bi % 8 === 7, last = bi === bars.length - 1, inPhrase = bi % 8;
    // rubato: a breath into each phrase's end, a slight push in the middle
    const beat = 0.5 * (1 + (phraseEnd ? 0.16 : 0) + (inPhrase === 3 ? 0.05 : 0) - (inPhrase === 1 || inPhrase === 5 ? 0.025 : 0) + (last ? 0.3 : 0));
    const [bass, chord] = CH[ch];
    notes.push({ t, m: bass, dur: beat * 2.6, v: 0.62 });
    if (!last) for (const b of [1, 2]) for (const [j, m] of chord.entries()) notes.push({ t: t + b * beat + j * 0.006, m, dur: beat * 0.8, v: 0.3 });
    else for (const [j, m] of chord.entries()) notes.push({ t: t + 0.04 + j * 0.05, m, dur: beat * 6, v: 0.36 });   // the last chord, rolled and held
    for (const [b, m, len] of mel) {
      notes.push({ t: t + b * beat + 0.012, m, dur: len * beat * (last ? 2.2 : 1.05), v: 0.78 - (b ? 0.08 : 0) });
      if (bi >= 24 && bi < 30 && b === 0) notes.push({ t: t + b * beat + 0.02, m: m - 12, dur: len * beat, v: 0.35 });   // the return: melody doubled an octave down
    }
    if (bi >= 16 && bi < 24) { const c = CELLO[bi - 16]; cello.push({ t, m: c[0], dur: c[1] * beat * 0.98 }); if (bi === 23) cello.push({ t: t + 1.5 * beat, m: CELLO[8][0], dur: 1.5 * beat }); }
    t += beat * 3;
  });
  return { notes, cello, len: t + 3.4 };
}

// ------------------------------------------------------------------ the record
export class Gramophone {
  constructor(ac, out) {
    this.ac = ac; this.out = out; this.buf = null; this.src = null; this.on = false; this.gone = false; this.k = 0;
    const g = this.gain = ac.createGain(); g.gain.value = 0;
    const lp = this.lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000; lp.Q.value = 0.5;
    const pan = this.pan = ac.createStereoPanner();
    const horn = ac.createBiquadFilter(); horn.type = 'peaking'; horn.frequency.value = 1400; horn.Q.value = 0.9; horn.gain.value = 5;   // the horn's honk
    this.inp = horn; horn.connect(lp).connect(pan).connect(g).connect(out);
  }
  async build() {
    const S = score(), mix = new Float32Array(Math.ceil(S.len * SR)), cache = new Map();
    for (const nt of S.notes) {
      if (this.gone) return;
      let d = cache.get(nt.m); if (!d) { d = piano(mtof(nt.m)); cache.set(nt.m, d); await idle(); }
      const i0 = Math.floor(nt.t * SR), n = Math.min(d.length, Math.floor((nt.dur + 0.18) * SR)), rel = Math.floor(0.16 * SR), damp = Math.floor(nt.dur * SR);
      for (let i = 0; i < n && i0 + i < mix.length; i++) { const e = i < damp ? 1 : Math.max(0, 1 - (i - damp) / rel); mix[i0 + i] += d[i] * nt.v * e * e; }
    }
    for (const c of S.cello) {
      if (this.gone) return;
      const d = cello(mtof(c.m), c.dur, 0.3, c.m); await idle();
      const i0 = Math.floor(c.t * SR); for (let i = 0; i < d.length && i0 + i < mix.length; i++) mix[i0 + i] += d[i] * 0.55;
    }
    // the 78: narrow band (two passes each way), a touch of saturation, hiss, crackle and pops
    const r = rng(78); let h1 = 0, h2 = 0, l1 = 0, l2 = 0, l3 = 0, pk = 1e-6;
    for (const v of mix) pk = Math.max(pk, Math.abs(v));
    const a = Math.exp(-TAU * 230 / SR), b = 1 - Math.exp(-TAU * 3900 / SR);
    let prev = 0, prev2 = 0;
    for (let i = 0; i < mix.length; i++) {
      let x = mix[i] / pk * 0.8;
      h1 = a * (h1 + x - prev); prev = x; h2 = a * (h2 + h1 - prev2); prev2 = h1;   // (high-pass x2)
      l1 += (h2 - l1) * b; l2 += (l1 - l2) * b; l3 += (l2 - l3) * b;            // (low-pass x3)
      x = Math.tanh(l3 * 1.5) / 1.2;
      x += (r() * 2 - 1) * 0.012;                                                    // surface hiss
      if (r() < 0.0009) x += (r() * 2 - 1) * (0.1 + r() * 0.2);                       // crackle
      if (r() < 0.00004) { const L = 40 + r() * 60 | 0; for (let k = 0; k < L && i + k < mix.length; k++) mix[i + k] += (r() - 0.5) * 0.5 * (1 - k / L); }   // a pop
      mix[i] = x;
      if ((i & 32767) === 0) await idle();
    }
    // the needle runs on in the run-out groove for a moment, then it starts again
    const buf = this.ac.createBuffer(1, mix.length, SR); buf.copyToChannel(mix, 0);
    this.buf = buf; if (!this.gone) this._start();
  }
  _start() {
    const ac = this.ac, s = ac.createBufferSource(); s.buffer = this.buf; s.loop = true;
    const wow = ac.createOscillator(), wg = ac.createGain(); wow.frequency.value = 0.55; wg.gain.value = 0.0035;   // the turntable's wow
    wow.connect(wg).connect(s.playbackRate); s.connect(this.inp); s.start(); wow.start();
    this.src = s; this.wow = wow; this.on = true;
  }
  // o: pos (the horn), listener {x, y, z}, yaw, inside (0..1: are you in the house), walls (how many between), floors
  update(dt, o) {
    if (!this.on) return;
    const L = o.listener, p = o.pos, dx = p.x - L.x, dz = p.z - L.z, dy = p.y - L.y, dist = Math.hypot(dx, dy, dz), t = this.ac.currentTime;
    const occ = (o.walls ?? 0) + (o.floors ?? 0) * 1.4;
    let k = 2.2 / Math.max(2.2, 2.2 + (dist - 2.2) * 1.05);
    k *= Math.pow(0.4, occ) * clamp(o.inside ?? 1, 0, 1);
    this.k += (k - this.k) * Math.min(1, dt * 4);
    const ang = Math.atan2(dx, -dz) + (o.yaw ?? 0);
    this.pan.pan.setTargetAtTime(clamp(Math.sin(ang), -1, 1) * (occ ? 0.35 : 0.8), t, 0.1);
    this.lp.frequency.setTargetAtTime(occ >= 2 ? 650 : occ >= 1 ? 1300 : Math.max(2800, 5200 - dist * 90), t, 0.15);
    this.gain.gain.setTargetAtTime(this.k * 0.55 * (o.master ?? 1), t, 0.08);
  }
  stop() {
    this.gone = true;
    try { this.gain.gain.setTargetAtTime(0, this.ac.currentTime, 0.05); } catch { }
    const s = this.src, w = this.wow; setTimeout(() => { try { s?.stop(); w?.stop(); this.gain.disconnect(); } catch { } }, 300);
    this.on = false;
  }
}
