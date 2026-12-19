// Realistic weapon, impact and body sounds, synthesised sample by sample into
// AudioBuffers. Each sound is built from physical layers: the supersonic crack,
// the muzzle blast, the low "body" of the shot, metal parts moving, the room
// tail and echoes. Several variations of each are made so repeats don't sound
// identical. Buffers are built lazily the first time a sound is asked for, and
// warmed up in the background after the audio starts.

let SR = 44100;

function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// RBJ-cookbook biquad, run per sample; cutoff can sweep while it runs
class Biquad {
  constructor(type, f, q = 0.707) { this.type = type; this.q = q; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(f); }
  set(f) {
    f = Math.max(20, Math.min(SR * 0.45, f));
    const w = 2 * Math.PI * f / SR, c = Math.cos(w), al = Math.sin(w) / (2 * this.q);
    let b0, b1, b2;
    if (this.type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
    else if (this.type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; }   // band-pass, 0 dB peak
    const a0 = 1 + al;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

// ---------------------------------------------------------------- layers
// Every layer adds into the sample array d. Times are in seconds.

// filtered noise with an attack / exponential decay envelope; the filter cutoff
// glides from f0 to f1 (time constant ftau). am = rough wet modulation.
function noise(d, r, o) {
  const { at = 0, attack = 0.0005, decay = 0.05, gain = 1, type = 'lp', f0 = 4000, f1 = f0, ftau = decay, q = 0.707, hp = 0, am = 0, amRate = 50, len = decay * 7 } = o;
  const s0 = Math.floor(at * SR), n = Math.min(d.length - s0, Math.floor((len + attack) * SR));
  const f = new Biquad(type, f0, q), h = hp ? new Biquad('hp', hp) : null;
  let amv = 1, amT = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if ((i & 15) === 0 && f0 !== f1) f.set(f1 + (f0 - f1) * Math.exp(-t / ftau));
    const env = t < attack ? t / attack : Math.exp(-(t - attack) / decay);
    let x = f.run(r() * 2 - 1);
    if (h) x = h.run(x);
    if (am) { if ((amT -= 1 / SR) <= 0) { amT = (0.5 + r()) / amRate; amv = 1 - am * r(); } x *= amv; }
    d[s0 + i] += x * env * gain;
  }
}

// a pitched thump: sine gliding from f0 down to f1
function tone(d, r, o) {
  const { at = 0, attack = 0.001, decay = 0.05, gain = 1, f0 = 120, f1 = 50, ftau = decay * 0.8, len = decay * 7 } = o;
  const s0 = Math.floor(at * SR), n = Math.min(d.length - s0, Math.floor((len + attack) * SR));
  let ph = r() * 0.3;
  for (let i = 0; i < n; i++) {
    const t = i / SR, fr = f1 + (f0 - f1) * Math.exp(-t / ftau);
    ph += 2 * Math.PI * fr / SR;
    const env = t < attack ? t / attack : Math.exp(-(t - attack) / decay);
    d[s0 + i] += Math.sin(ph) * env * gain;
  }
}

// metal parts: a few inharmonic ringing modes struck by a click
function metal(d, r, o) {
  const { at = 0, freqs = [2300, 3700, 5100, 6900], decay = 0.015, gain = 0.3 } = o;
  const s0 = Math.floor(at * SR);
  for (const f0 of freqs) {
    const fr = f0 * (0.96 + r() * 0.08), dc = decay * (0.6 + r() * 0.8), n = Math.min(d.length - s0, Math.floor(dc * 7 * SR));
    const g = gain / freqs.length * (0.6 + r() * 0.8), ph = r() * 6.28;
    for (let i = 0; i < n; i++) d[s0 + i] += Math.sin(ph + 2 * Math.PI * fr * i / SR) * Math.exp(-i / SR / dc) * g;
  }
  noise(d, r, { at, decay: 0.0015, gain: gain * 0.8, type: 'hp', f0: 3000 });
}

// supersonic crack: an N-shaped pressure wave a fraction of a millisecond long
function crack(d, r, o) {
  const { at = 0, width = 0.0004, gain = 1 } = o;
  const s0 = Math.floor(at * SR), n = Math.max(3, Math.floor(width * SR));
  for (let i = 0; i < n && s0 + i < d.length; i++) d[s0 + i] += gain * (1 - 2 * i / n);
}

// a plucked string (crossbow), Karplus-Strong
function string(d, r, o) {
  const { at = 0, f = 140, decay = 0.12, gain = 0.5 } = o;
  const p = Math.max(2, Math.round(SR / f)), buf = new Float32Array(p);
  for (let i = 0; i < p; i++) buf[i] = r() * 2 - 1;
  const s0 = Math.floor(at * SR), n = Math.min(d.length - s0, Math.floor(decay * 6 * SR));
  let k = 0;
  for (let i = 0; i < n; i++) {
    const nx = (k + 1) % p, v = buf[k];
    buf[k] = (v + buf[nx]) * 0.5 * 0.998; k = nx;
    d[s0 + i] += v * gain * Math.exp(-i / SR / decay);
  }
}

// late reflections: delayed, darker copies of what is already there
function echoes(d, list) {
  const src = Float32Array.from(d);
  for (const [t, g, lp = 1800] of list) {
    const off = Math.floor(t * SR), f = new Biquad('lp', lp);
    for (let i = 0; i + off < d.length; i++) d[i + off] += f.run(src[i]) * g;
  }
}

// Squash only the loud first instant (real recordings of guns always clip a
// little) and leave the tail alone, remove DC, fade the end and normalise.
// drive 1 = clean; higher pushes more of the bang into the soft limiter.
function finish(d, drive = 1.5, peak = 0.95) {
  const hp = new Biquad('hp', 25);
  let m = 0;
  for (let i = 0; i < d.length; i++) { d[i] = hp.run(d[i]); m = Math.max(m, Math.abs(d[i])); }
  const k = m > 0 ? (0.45 + 0.3 * drive) / m : 1, T = 0.6;
  m = 0;
  for (let i = 0; i < d.length; i++) {
    const x = d[i] * k, a = Math.abs(x);
    d[i] = a <= T ? x : Math.sign(x) * (T + (1 - T) * Math.tanh((a - T) / (1 - T)));
    m = Math.max(m, Math.abs(d[i]));
  }
  const fade = Math.min(d.length, Math.floor(0.01 * SR));
  for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
  if (m > 0) for (let i = 0; i < d.length; i++) d[i] *= peak / m;
  return d;
}

// spent brass bouncing on the floor
function casing(d, r, at) {
  for (let b = 0, t = at; b < 3; b++) {
    metal(d, r, { at: t, freqs: [5200, 7800, 9900, 12100], decay: 0.03 / (b + 1), gain: 0.07 / (b + 1) });
    t += 0.06 + r() * 0.08;
  }
}
// slide / pump / bolt friction: a short scrape
function scrape(d, r, at, len, f, gain) { noise(d, r, { at, attack: len * 0.3, decay: len * 0.5, gain, type: 'bp', f0: f, q: 2.2, len }); }

// ---- [v70] the wet and the bone, made the way the real thing makes its sound
// Liquid is bubbles: every one that forms or bursts rings at a pitch set by its size and climbs as it
// closes (van den Doel). Hundreds of them close together are what a squelch, a gush or a splat is.
function bubbles(d, r, o) {
  const { at = 0, n = 20, over = 0.1, fmin = 300, fmax = 2500, gain = 0.3, rise = 0.1, shape = 2, fade = 0.6 } = o;
  for (let k = 0; k < n; k++) {
    const u = r(), t0 = at + over * Math.pow(u, shape), f0 = fmin * Math.pow(fmax / fmin, r());
    const dd = 0.043 * f0 + 0.0014 * Math.pow(f0, 1.5), s0 = Math.floor(t0 * SR), len = Math.min(d.length - s0, Math.floor(Math.min(6 / dd, 0.2) * SR));
    const a = gain * (0.25 + 0.75 * r() * r()) * (1 - fade * u) * Math.sqrt(600 / f0);
    let ph = 0;
    for (let i = 0; i < len; i++) { const t = i / SR; ph += 2 * Math.PI * f0 * (1 + rise * dd * t) / SR; d[s0 + i] += Math.sin(ph) * Math.exp(-dd * t) * a * Math.min(1, i / 8); }
  }
}
// Stick-slip: tissue dragging over tissue, gristle and cartilage creaking as they're twisted. A train of tiny
// jerks, ragged in time, that speeds up as it's forced, rung through the body's own resonances.
function creak(d, r, o) {
  const { at = 0, len = 0.15, f0 = 60, f1 = 220, gain = 0.4, res = [900, 1700, 2600], q = 5, jit = 0.35, wet = 0 } = o;
  const s0 = Math.floor(at * SR), n = Math.min(d.length - s0, Math.floor(len * SR)), x = new Float32Array(n);
  for (let t = 0; t < len;) { const k = t / len, i = Math.floor(t * SR); if (i >= n) break; x[i] = (0.4 + 0.6 * r()) * (r() < 0.5 ? 1 : -1); t += (1 + (r() * 2 - 1) * jit) / (f0 + (f1 - f0) * k * k); }
  const fs = res.map(f => new Biquad('bp', f * (0.9 + r() * 0.2), q)), lp = new Biquad('lp', 700);
  for (let i = 0; i < n; i++) { const t = i / n, env = Math.min(1, t * 5) * Math.min(1, (1 - t) * 8); let y = 0; for (const f of fs) y += f.run(x[i]); y += lp.run(x[i]) * 0.6; d[s0 + i] += y * env * gain; }
  if (wet) bubbles(d, r, { at, n: Math.round(len * 160 * wet), over: len, shape: 1, fmin: 500, fmax: 3200, gain: 0.12 * wet, fade: 0 });
}
// A bone giving way: the crack itself (broadband, a fraction of a millisecond), the bone ringing for an
// instant like a dry stick, then the fibres going one after another, and the meat round it taking the jolt.
function bone(d, r, o) {
  const { at = 0, gain = 1, size = 1, fibres = 12, spread = 0.05 } = o;
  crack(d, r, { at, gain: 0.8 * gain, width: 0.00018 * size });
  noise(d, r, { at, decay: 0.0025, gain: 0.9 * gain, type: 'hp', f0: 1800 });
  const s0 = Math.floor(at * SR);
  for (const [f, dc, g] of [[780, 0.03, 0.5], [1450, 0.02, 0.45], [2350, 0.014, 0.35], [3600, 0.009, 0.25]]) {
    const fr = f / size * (0.88 + r() * 0.24), n = Math.min(d.length - s0, Math.floor(dc * 6 * SR)), ph = r() * 6.28;
    for (let i = 0; i < n; i++) d[s0 + i] += Math.sin(ph + 2 * Math.PI * fr * i / SR) * Math.exp(-i / SR / dc) * g * gain;
  }
  for (let i = 0; i < fibres; i++) { const k = r(); noise(d, r, { at: at + 0.002 + spread * k * k, decay: 0.0006 + r() * 0.0018, gain: (0.25 + r() * 0.6) * gain * (1 - 0.6 * k), type: 'bp', q: 1.6, f0: 1400 + r() * 4200 }); }
  tone(d, r, { at, f0: 170 / size, f1: 70 / size, decay: 0.045, gain: 0.75 * gain });
  noise(d, r, { at: at + 0.004, decay: 0.05, gain: 0.35 * gain, f0: 900, f1: 260, am: 0.7, amRate: 50 });
}
// meat taking a hit: the slap of skin, the thump of the mass behind it
function meat(d, r, o) {
  const { at = 0, gain = 1, low = 1 } = o;
  noise(d, r, { at, decay: 0.004, gain: 0.8 * gain, type: 'hp', f0: 1100 });
  noise(d, r, { at, decay: 0.018, gain: 0.55 * gain, type: 'bp', q: 1.1, f0: 1300 + r() * 600 });
  tone(d, r, { at, f0: 125 * low, f1: 52 * low, decay: 0.06, gain: 0.9 * gain });
}
// thick stuff moving: a low suck with gloops in it
function gloop(d, r, o) {
  const { at = 0, len = 0.2, gain = 0.5, n = 5 } = o;
  noise(d, r, { at, attack: len * 0.15, decay: len * 0.4, gain: 0.5 * gain, f0: 700, f1: 180, am: 0.92, amRate: 28 + r() * 20, len });
  for (let i = 0; i < n; i++) tone(d, r, { at: at + r() * len * 0.8, f0: 260 + r() * 240, f1: 110 + r() * 60, decay: 0.018 + r() * 0.02, gain: gain * (0.3 + r() * 0.4) });
  bubbles(d, r, { at, n: n * 6, over: len, shape: 1.3, fmin: 180, fmax: 900, gain: 0.35 * gain, rise: -0.05 });
}

// ---------------------------------------------------------------- recipes
// each returns a filled Float32Array
const RECIPES = {
  pistol: r => {
    const d = new Float32Array(SR * 0.85);
    crack(d, r, { gain: 0.6, width: 0.0003 });
    noise(d, r, { decay: 0.03, gain: 1, f0: 9000, f1: 1300, ftau: 0.012 });
    tone(d, r, { f0: 170, f1: 55, decay: 0.05, gain: 0.8 });
    noise(d, r, { at: 0.004, decay: 0.11, gain: 0.25, f0: 2200, f1: 400 });
    metal(d, r, { at: 0.012, decay: 0.012, gain: 0.25 });
    metal(d, r, { at: 0.045 + r() * 0.01, freqs: [1900, 3100, 4600], decay: 0.01, gain: 0.2 });
    noise(d, r, { at: 0.02, attack: 0.01, decay: 0.3, gain: 0.1, f0: 1300, f1: 300 });
    echoes(d, [[0.085, 0.18], [0.2, 0.08, 1200]]);
    casing(d, r, 0.42 + r() * 0.2);
    return finish(d, 2.2);
  },
  revolver: r => {
    const d = new Float32Array(SR * 1.1);
    crack(d, r, { gain: 0.8, width: 0.00035 });
    noise(d, r, { decay: 0.05, gain: 1.1, f0: 8000, f1: 900, ftau: 0.018 });
    tone(d, r, { f0: 140, f1: 42, decay: 0.09, gain: 1 });
    noise(d, r, { at: 0.005, decay: 0.18, gain: 0.3, f0: 1800, f1: 300 });
    noise(d, r, { at: 0.025, attack: 0.015, decay: 0.55, gain: 0.16, f0: 1100, f1: 250 });
    echoes(d, [[0.1, 0.22], [0.26, 0.1, 1000]]);
    metal(d, r, { at: 0.55 + r() * 0.05, freqs: [2600, 4100, 5800], decay: 0.008, gain: 0.12 });   // hammer back
    return finish(d, 2.6);
  },
  smg: r => {
    const d = new Float32Array(SR * 0.4);
    crack(d, r, { gain: 0.5, width: 0.0003 });
    noise(d, r, { decay: 0.022, gain: 1, f0: 9500, f1: 1600, ftau: 0.01 });
    tone(d, r, { f0: 200, f1: 70, decay: 0.035, gain: 0.7 });
    metal(d, r, { at: 0.008, freqs: [2500, 3900, 5600], decay: 0.008, gain: 0.25 });
    noise(d, r, { at: 0.015, attack: 0.008, decay: 0.16, gain: 0.08, f0: 1400, f1: 350 });
    echoes(d, [[0.07, 0.12]]);
    return finish(d, 2);
  },
  rifle: r => {
    const d = new Float32Array(SR * 0.9);
    crack(d, r, { gain: 1, width: 0.00025 });
    noise(d, r, { decay: 0.035, gain: 1, f0: 12000, f1: 1500, ftau: 0.01 });
    tone(d, r, { f0: 150, f1: 48, decay: 0.06, gain: 0.75 });
    noise(d, r, { at: 0.006, decay: 0.12, gain: 0.3, f0: 2600, f1: 450 });
    metal(d, r, { at: 0.01, freqs: [2100, 3300, 4700, 6400], decay: 0.01, gain: 0.25 });
    noise(d, r, { at: 0.02, attack: 0.01, decay: 0.45, gain: 0.15, f0: 2000, f1: 380 });
    echoes(d, [[0.09, 0.2], [0.23, 0.1, 1100]]);
    if (r() < 0.6) casing(d, r, 0.45 + r() * 0.2);
    return finish(d, 2.5);
  },
  shotgun: r => {
    const d = new Float32Array(SR * 1.05);
    crack(d, r, { gain: 0.6, width: 0.0005 });
    noise(d, r, { decay: 0.07, gain: 1.2, f0: 6500, f1: 500, ftau: 0.02 });
    tone(d, r, { f0: 100, f1: 33, decay: 0.14, gain: 1.1 });
    noise(d, r, { at: 0.004, decay: 0.25, gain: 0.4, f0: 450, f1: 150 });
    noise(d, r, { at: 0.03, attack: 0.02, decay: 0.7, gain: 0.18, f0: 1000, f1: 200 });
    echoes(d, [[0.11, 0.25], [0.28, 0.12, 900]]);
    // pump: slide back, then forward and lock
    const p = 0.42 + r() * 0.04;
    scrape(d, r, p, 0.06, 1700, 0.3); metal(d, r, { at: p + 0.055, freqs: [1400, 2600, 3900], decay: 0.012, gain: 0.35 });
    scrape(d, r, p + 0.14, 0.05, 1500, 0.28); metal(d, r, { at: p + 0.19, freqs: [900, 1700, 2600, 4100], decay: 0.02, gain: 0.45 });
    return finish(d, 3);
  },
  sniper: r => {
    const d = new Float32Array(SR * 1.5);
    crack(d, r, { gain: 1.2, width: 0.0002 });
    noise(d, r, { decay: 0.06, gain: 1.2, f0: 14000, f1: 900, ftau: 0.015 });
    tone(d, r, { f0: 95, f1: 28, decay: 0.2, gain: 1.2 });
    noise(d, r, { at: 0.006, decay: 0.3, gain: 0.35, f0: 1500, f1: 200 });
    noise(d, r, { at: 0.03, attack: 0.03, decay: 1.1, gain: 0.22, f0: 1500, f1: 200 });
    echoes(d, [[0.25, 0.25, 1200], [0.6, 0.12, 800]]);
    // bolt: lift, back, forward, lock
    const b = 0.78 + r() * 0.05;
    metal(d, r, { at: b, freqs: [2200, 3500], decay: 0.008, gain: 0.2 });
    scrape(d, r, b + 0.06, 0.07, 2100, 0.22); metal(d, r, { at: b + 0.13, freqs: [1800, 2900, 4300], decay: 0.012, gain: 0.3 });
    scrape(d, r, b + 0.24, 0.06, 1900, 0.2); metal(d, r, { at: b + 0.31, freqs: [1200, 2100, 3600], decay: 0.015, gain: 0.35 });
    return finish(d, 3);
  },
  // a short-barrelled carry 9mm: sharper and snappier than the full-size pistol
  pocket: r => {
    const d = new Float32Array(SR * 0.75);
    crack(d, r, { gain: 0.55, width: 0.00028 });
    noise(d, r, { decay: 0.026, gain: 1.1, f0: 10500, f1: 1700, ftau: 0.009 });
    tone(d, r, { f0: 210, f1: 70, decay: 0.035, gain: 0.65 });
    noise(d, r, { at: 0.003, decay: 0.08, gain: 0.25, f0: 2800, f1: 500 });
    metal(d, r, { at: 0.010, freqs: [2600, 4000, 5600], decay: 0.010, gain: 0.25 });
    noise(d, r, { at: 0.018, attack: 0.008, decay: 0.25, gain: 0.09, f0: 1500, f1: 350 });
    echoes(d, [[0.08, 0.16], [0.19, 0.07, 1300]]);
    casing(d, r, 0.38 + r() * 0.2);
    return finish(d, 2.2);
  },
  // a big-bore steel service pistol: rounder and heavier, with the hammer slapping home
  service: r => {
    const d = new Float32Array(SR * 0.95);
    crack(d, r, { gain: 0.45, width: 0.00035 });
    noise(d, r, { decay: 0.036, gain: 1, f0: 7500, f1: 1000, ftau: 0.014 });
    tone(d, r, { f0: 145, f1: 46, decay: 0.07, gain: 0.95 });
    noise(d, r, { at: 0.004, decay: 0.14, gain: 0.28, f0: 1900, f1: 350 });
    metal(d, r, { at: 0.011, freqs: [1700, 2900, 4300], decay: 0.014, gain: 0.3 });
    metal(d, r, { at: 0.05 + r() * 0.01, freqs: [1500, 2600, 3900], decay: 0.012, gain: 0.22 });
    noise(d, r, { at: 0.02, attack: 0.012, decay: 0.36, gain: 0.12, f0: 1200, f1: 260 });
    echoes(d, [[0.09, 0.2], [0.22, 0.09, 1100]]);
    casing(d, r, 0.45 + r() * 0.2);
    return finish(d, 2.4);
  },
  // a magnum semi-auto hand cannon: enormous blast out of the brake, deep body, long tail
  handcannon: r => {
    const d = new Float32Array(SR * 1.4);
    crack(d, r, { gain: 1.1, width: 0.00035 });
    noise(d, r, { decay: 0.07, gain: 1.35, f0: 9000, f1: 700, ftau: 0.02 });
    noise(d, r, { at: 0.001, decay: 0.03, gain: 0.6, type: 'hp', f0: 3500 });   // the brake's side blast
    tone(d, r, { f0: 115, f1: 32, decay: 0.16, gain: 1.3 });
    noise(d, r, { at: 0.005, decay: 0.24, gain: 0.38, f0: 1500, f1: 220 });
    metal(d, r, { at: 0.016, freqs: [1300, 2200, 3500, 5000], decay: 0.02, gain: 0.3 });
    noise(d, r, { at: 0.03, attack: 0.03, decay: 0.8, gain: 0.2, f0: 1200, f1: 200 });
    echoes(d, [[0.14, 0.26, 1300], [0.36, 0.13, 900]]);
    casing(d, r, 0.6 + r() * 0.2);
    return finish(d, 3.2);
  },
  // the machine pistol: a light, fast, high snap (it fires very quickly, so it is short)
  mpistol: r => {
    const d = new Float32Array(SR * 0.28);
    crack(d, r, { gain: 0.45, width: 0.00026 });
    noise(d, r, { decay: 0.018, gain: 1, f0: 10500, f1: 1900, ftau: 0.008 });
    tone(d, r, { f0: 240, f1: 85, decay: 0.025, gain: 0.55 });
    metal(d, r, { at: 0.006, freqs: [2900, 4400, 6100], decay: 0.006, gain: 0.25 });
    noise(d, r, { at: 0.01, attack: 0.006, decay: 0.1, gain: 0.07, f0: 1600, f1: 400 });
    echoes(d, [[0.06, 0.1]]);
    return finish(d, 2);
  },
  // the snub revolver: a short barrel means more of the powder burns in the air - flat, loud, slappy
  snub: r => {
    const d = new Float32Array(SR * 1.0);
    crack(d, r, { gain: 0.6, width: 0.0004 });
    noise(d, r, { decay: 0.055, gain: 1.35, f0: 7000, f1: 1200, ftau: 0.02 });
    tone(d, r, { f0: 160, f1: 50, decay: 0.07, gain: 0.85 });
    noise(d, r, { at: 0.003, decay: 0.16, gain: 0.32, f0: 2200, f1: 380 });
    noise(d, r, { at: 0.02, attack: 0.012, decay: 0.45, gain: 0.14, f0: 1200, f1: 260 });
    echoes(d, [[0.09, 0.2], [0.24, 0.09, 1000]]);
    return finish(d, 2.8);
  },
  // the long hunting revolver: deep magnum boom, rolling echo, then the hammer cocked back
  magnum: r => {
    const d = new Float32Array(SR * 1.5);
    crack(d, r, { gain: 1.1, width: 0.0003 });
    noise(d, r, { decay: 0.06, gain: 1.2, f0: 9000, f1: 750, ftau: 0.02 });
    tone(d, r, { f0: 115, f1: 34, decay: 0.15, gain: 1.25 });
    noise(d, r, { at: 0.005, decay: 0.26, gain: 0.32, f0: 1500, f1: 220 });
    noise(d, r, { at: 0.03, attack: 0.03, decay: 0.9, gain: 0.2, f0: 1100, f1: 200 });
    echoes(d, [[0.2, 0.26, 1100], [0.52, 0.13, 750]]);
    const k = 0.95 + r() * 0.06;
    metal(d, r, { at: k, freqs: [2200, 3600], decay: 0.006, gain: 0.12 }); metal(d, r, { at: k + 0.05, freqs: [2700, 4200, 5900], decay: 0.008, gain: 0.16 });
    return finish(d, 3);
  },
  // the sawn-off: a huge flat boom from short barrels, then nothing but ringing
  sawnoff: r => {
    const d = new Float32Array(SR * 1.2);
    crack(d, r, { gain: 0.7, width: 0.0006 });
    noise(d, r, { decay: 0.09, gain: 1.45, f0: 5500, f1: 420, ftau: 0.025 });
    tone(d, r, { f0: 88, f1: 28, decay: 0.18, gain: 1.25 });
    noise(d, r, { at: 0.003, decay: 0.3, gain: 0.45, f0: 420, f1: 130 });
    noise(d, r, { at: 0.03, attack: 0.02, decay: 0.75, gain: 0.2, f0: 950, f1: 190 });
    metal(d, r, { at: 0.004, freqs: [640, 1500, 2700], decay: 0.06, gain: 0.08 });
    echoes(d, [[0.12, 0.27], [0.3, 0.13, 850]]);
    return finish(d, 3.2);
  },
  // the lever gun: a rifle crack, then the lever thrown down and back up
  lever: r => {
    const d = new Float32Array(SR * 1.15);
    crack(d, r, { gain: 0.9, width: 0.0003 });
    noise(d, r, { decay: 0.04, gain: 1, f0: 10000, f1: 1200, ftau: 0.012 });
    tone(d, r, { f0: 135, f1: 44, decay: 0.08, gain: 0.85 });
    noise(d, r, { at: 0.005, decay: 0.15, gain: 0.3, f0: 2200, f1: 380 });
    noise(d, r, { at: 0.02, attack: 0.012, decay: 0.5, gain: 0.15, f0: 1600, f1: 300 });
    echoes(d, [[0.1, 0.22], [0.25, 0.1, 1000]]);
    const l = 0.5 + r() * 0.04;
    metal(d, r, { at: l, freqs: [1900, 3100], decay: 0.008, gain: 0.18 });
    scrape(d, r, l + 0.02, 0.06, 1800, 0.24); metal(d, r, { at: l + 0.085, freqs: [1300, 2400, 3700], decay: 0.014, gain: 0.32 });
    casing(d, r, l + 0.1);
    scrape(d, r, l + 0.2, 0.05, 1600, 0.22); metal(d, r, { at: l + 0.26, freqs: [1000, 1900, 3000, 4400], decay: 0.018, gain: 0.4 });
    return finish(d, 2.6);
  },
  minigun: r => {
    const d = new Float32Array(SR * 0.14);
    crack(d, r, { gain: 0.5, width: 0.0003 });
    noise(d, r, { decay: 0.014, gain: 0.9, f0: 9000, f1: 1600, ftau: 0.008 });
    tone(d, r, { f0: 230, f1: 95, decay: 0.02, gain: 0.6 });
    noise(d, r, { at: 0.01, attack: 0.005, decay: 0.04, gain: 0.08, f0: 1500 });
    return finish(d, 2);
  },
  launcher: r => {
    const d = new Float32Array(SR * 0.7);
    noise(d, r, { decay: 0.05, gain: 0.7, f0: 1600, f1: 300 });
    tone(d, r, { f0: 125, f1: 55, decay: 0.1, gain: 1 });
    metal(d, r, { at: 0.002, freqs: [380, 1150, 2100, 3300], decay: 0.12, gain: 0.18 });
    noise(d, r, { at: 0.01, attack: 0.01, decay: 0.2, gain: 0.1, f0: 900, f1: 200 });
    return finish(d, 1.8);
  },
  rocket: r => {
    const d = new Float32Array(SR * 1.3);
    crack(d, r, { gain: 0.3 });
    noise(d, r, { attack: 0.01, decay: 0.45, gain: 0.8, type: 'bp', q: 0.8, f0: 600, f1: 2600, ftau: 0.2 });
    tone(d, r, { f0: 75, f1: 38, decay: 0.3, gain: 0.8 });
    noise(d, r, { attack: 0.02, decay: 0.6, gain: 0.3, type: 'hp', f0: 3200 });
    noise(d, r, { at: 0.02, attack: 0.03, decay: 0.5, gain: 0.25, f0: 500, f1: 150 });
    return finish(d, 2.4);
  },
  crossbow: r => {
    const d = new Float32Array(SR * 0.5);
    string(d, r, { f: 130 + r() * 30, decay: 0.09, gain: 0.6 });
    noise(d, r, { decay: 0.025, gain: 0.7, type: 'bp', q: 1.2, f0: 520 });
    tone(d, r, { f0: 180, f1: 90, decay: 0.03, gain: 0.4 });
    noise(d, r, { at: 0.003, decay: 0.04, gain: 0.15, type: 'hp', f0: 4000 });
    return finish(d, 1.6);
  },
  explosion: r => {
    const d = new Float32Array(SR * 2.4);
    crack(d, r, { gain: 1, width: 0.0008 });
    noise(d, r, { decay: 0.3, gain: 1.3, f0: 5000, f1: 140, ftau: 0.07 });
    tone(d, r, { f0: 60, f1: 22, decay: 0.6, gain: 1.4 });
    noise(d, r, { at: 0.02, attack: 0.03, decay: 1.2, gain: 0.55, f0: 260, f1: 90 });
    for (let i = 0; i < 26; i++) noise(d, r, { at: 0.12 + r() * 1.3, decay: 0.006 + r() * 0.01, gain: 0.05 + r() * 0.12, type: 'hp', f0: 1500 + r() * 2500 });   // debris
    echoes(d, [[0.3, 0.2, 600], [0.75, 0.1, 400]]);
    return finish(d, 3);
  },

  // ---- impacts
  flesh: r => {   // a bullet going into a body: the hit, then the wet burst out of it
    const d = new Float32Array(SR * 0.35);
    meat(d, r, { gain: 0.9, low: 0.9 });
    noise(d, r, { decay: 0.02, gain: 0.6, f0: 2200, f1: 500 });
    bubbles(d, r, { at: 0.002, n: 70, over: 0.07, fmin: 700, fmax: 4500, gain: 0.5, shape: 2.4 });
    gloop(d, r, { at: 0.01, len: 0.12, gain: 0.35, n: 3 });
    return finish(d, 1.7, 0.85);
  },
  wall: r => {     // concrete / plaster
    const d = new Float32Array(SR * 0.25);
    crack(d, r, { gain: 0.6, width: 0.00015 });
    noise(d, r, { decay: 0.011, gain: 0.9, type: 'bp', q: 1, f0: 2500 + r() * 800 });
    noise(d, r, { decay: 0.06, gain: 0.35, f0: 3200, f1: 600 });
    tone(d, r, { f0: 320, f1: 150, decay: 0.014, gain: 0.25 });
    return finish(d, 1.6, 0.7);
  },
  ricochet: r => {
    const d = new Float32Array(SR * 0.6);
    crack(d, r, { gain: 0.5, width: 0.00015 });
    noise(d, r, { decay: 0.01, gain: 0.8, type: 'bp', f0: 2800 });
    // the whine of the deformed bullet tumbling away
    const f0 = 3600 + r() * 1500, f1 = 1300 + r() * 500, n = Math.floor(0.42 * SR), s0 = Math.floor(0.008 * SR);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, fr = f0 + (f1 - f0) * t + Math.sin(i / SR * 2 * Math.PI * 23) * 120;
      ph += 2 * Math.PI * fr / SR;
      d[s0 + i] += Math.sin(ph) * 0.22 * Math.sin(Math.PI * Math.min(1, t * 6)) * (1 - t);
    }
    return finish(d, 1.3, 0.6);
  },
  metalHit: r => { // a round off a barrel, helmet or vest plate
    const d = new Float32Array(SR * 0.9);
    crack(d, r, { gain: 0.5, width: 0.0002 });
    metal(d, r, { freqs: [520, 1360, 2410, 3700, 5600], decay: 0.25, gain: 0.7 });
    noise(d, r, { decay: 0.02, gain: 0.4, type: 'bp', f0: 3000 });
    return finish(d, 1.4, 0.65);
  },
  punchBody: r => {
    const d = new Float32Array(SR * 0.3);
    tone(d, r, { f0: 90, f1: 45, decay: 0.07, gain: 1 });
    noise(d, r, { decay: 0.04, gain: 0.6, f0: 700, f1: 200 });
    noise(d, r, { decay: 0.03, gain: 0.14, type: 'hp', f0: 2500 });   // clothing
    return finish(d, 2, 0.9);
  },
  punchFace: r => {
    const d = new Float32Array(SR * 0.25);
    noise(d, r, { decay: 0.005, gain: 1, type: 'hp', f0: 1300 });    // skin smack
    noise(d, r, { decay: 0.02, gain: 0.5, type: 'bp', q: 1, f0: 1700 + r() * 500 });
    tone(d, r, { f0: 150, f1: 70, decay: 0.035, gain: 0.75 });
    return finish(d, 2, 0.9);
  },
  punchCrunch: r => { // a hard one: cartilage and bone giving way
    const d = new Float32Array(SR * 0.4);
    meat(d, r, { gain: 1 });
    bone(d, r, { at: 0.003, gain: 0.7, size: 0.8, fibres: 10, spread: 0.035 });
    bubbles(d, r, { at: 0.01, n: 25, over: 0.08, fmin: 600, fmax: 3000, gain: 0.22 });
    return finish(d, 2.4, 0.95);
  },
  rip: r => {      // skin coming away: it stretches, creaks, and tears wet
    const d = new Float32Array(SR * 0.32);
    creak(d, r, { len: 0.11, f0: 90, f1: 420, gain: 0.5, res: [1100, 2300, 3400], q: 3, wet: 1 });
    noise(d, r, { at: 0.06, attack: 0.008, decay: 0.07, gain: 0.7, type: 'bp', q: 1, f0: 2400 + r() * 600, f1: 1000, am: 0.95, amRate: 110 + r() * 60 });
    for (let i = 0; i < 7; i++) noise(d, r, { at: 0.06 + r() * 0.12, decay: 0.0012 + r() * 0.002, gain: 0.3 + r() * 0.4, type: 'bp', q: 1.5, f0: 2000 + r() * 3000 });
    bubbles(d, r, { at: 0.07, n: 45, over: 0.16, fmin: 800, fmax: 4000, gain: 0.3, shape: 1.6 });
    gloop(d, r, { at: 0.09, len: 0.14, gain: 0.3, n: 3 });
    return finish(d, 1.8, 0.8);
  },
  wrench: r => {   // a limb or a head torn off: the joint creaks round, pops, the meat tears, then it gives
    const d = new Float32Array(SR * 0.85);
    creak(d, r, { len: 0.22, f0: 40, f1: 260, gain: 0.55, res: [700, 1400, 2200], q: 4, wet: 0.6 });
    for (let i = 0; i < 3; i++) bone(d, r, { at: 0.18 + i * (0.025 + r() * 0.03), gain: 0.55 + r() * 0.3, size: 1.1, fibres: 6, spread: 0.02 });
    noise(d, r, { at: 0.2, attack: 0.02, decay: 0.14, gain: 0.8, type: 'bp', q: 0.9, f0: 1900, f1: 650, am: 0.95, amRate: 80 });
    bubbles(d, r, { at: 0.22, n: 110, over: 0.35, fmin: 300, fmax: 3500, gain: 0.45, shape: 1.8 });
    gloop(d, r, { at: 0.26, len: 0.3, gain: 0.55, n: 6 });
    tone(d, r, { at: 0.3, f0: 110, f1: 45, decay: 0.1, gain: 0.7 });
    return finish(d, 2.2, 0.95);
  },
  snap: r => {     // a bone breaking: the crack, the fibres going, the meat round it taking the jolt
    const d = new Float32Array(SR * 0.45);
    const two = r() < 0.4;   // sometimes it goes in two stages
    bone(d, r, { gain: 1, size: 0.9 + r() * 0.3, fibres: 12 + Math.floor(r() * 8), spread: 0.06 });
    if (two) bone(d, r, { at: 0.03 + r() * 0.04, gain: 0.5, size: 1.2, fibres: 6, spread: 0.03 });
    bubbles(d, r, { at: 0.01, n: 30, over: 0.12, fmin: 400, fmax: 2600, gain: 0.18 });
    gloop(d, r, { at: 0.02, len: 0.1, gain: 0.25, n: 2 });
    return finish(d, 2.6, 0.95);
  },
  hammer: r => {   // steel on skull: a hard, dull knock with a little ring to it
    const d = new Float32Array(SR * 0.4);
    noise(d, r, { decay: 0.003, gain: 0.9, type: 'hp', f0: 2200 });
    noise(d, r, { decay: 0.028, gain: 0.9, type: 'bp', q: 5, f0: 720 + r() * 160 });
    tone(d, r, { f0: 120, f1: 50, decay: 0.07, gain: 1 });
    tone(d, r, { f0: 3100 + r() * 300, f1: 3050, decay: 0.05, gain: 0.07 });
    noise(d, r, { at: 0.008, decay: 0.05, gain: 0.4, f0: 1100, f1: 300, am: 0.8, amRate: 55 });
    return finish(d, 2.4, 0.95);
  },
  sawFlesh: r => { // teeth chewing through meat: wet, ragged
    const d = new Float32Array(SR * 0.26);
    noise(d, r, { attack: 0.03, decay: 0.09, gain: 0.7, type: 'bp', q: 0.8, f0: 1300 + r() * 300, f1: 700, am: 0.9, amRate: 62 + r() * 20 });
    creak(d, r, { len: 0.2, f0: 120, f1: 160, gain: 0.35, res: [900, 1800], q: 2.5, jit: 0.5 });
    bubbles(d, r, { n: 50, over: 0.22, shape: 1, fmin: 500, fmax: 3200, gain: 0.3, fade: 0.2 });
    gloop(d, r, { at: 0.02, len: 0.18, gain: 0.3, n: 3 });
    return finish(d, 1.6, 0.72);
  },
  sawBone: r => {  // ...and grating through bone
    const d = new Float32Array(SR * 0.24);
    noise(d, r, { attack: 0.015, decay: 0.12, gain: 0.9, type: 'bp', q: 2.2, f0: 2300 + r() * 400, f1: 1900, am: 0.95, amRate: 88 + r() * 24 });
    noise(d, r, { attack: 0.015, decay: 0.11, gain: 0.7, type: 'bp', q: 4, f0: 820 + r() * 120, am: 0.9, amRate: 84 });
    tone(d, r, { f0: 190, f1: 180, decay: 0.09, gain: 0.2 });
    return finish(d, 1.9, 0.8);
  },
  bash: r => {     // bat, sledge or axe-back into a body
    const d = new Float32Array(SR * 0.38);
    noise(d, r, { decay: 0.05, gain: 0.55, type: 'bp', q: 6, f0: 650 + r() * 150 });   // the wood knocks
    noise(d, r, { decay: 0.03, gain: 0.28, type: 'bp', q: 5, f0: 1300 + r() * 200 });
    meat(d, r, { gain: 1, low: 0.78 });
    noise(d, r, { decay: 0.05, gain: 0.45, f0: 800, f1: 220 });
    bubbles(d, r, { at: 0.004, n: 20, over: 0.06, fmin: 500, fmax: 2500, gain: 0.15 });
    return finish(d, 2.2, 0.95);
  },
  cut: r => {      // a blade opening flesh: the edge goes in, the meat parts wet behind it
    const d = new Float32Array(SR * 0.36);
    noise(d, r, { decay: 0.045, gain: 0.55, type: 'bp', q: 1.2, f0: 3800, f1: 1200, ftau: 0.03 });
    meat(d, r, { gain: 0.45, low: 1.2 });
    bubbles(d, r, { at: 0.005, n: 60, over: 0.12, fmin: 900, fmax: 5000, gain: 0.35, shape: 1.6 });
    gloop(d, r, { at: 0.02, len: 0.14, gain: 0.3, n: 2 });
    return finish(d, 1.6, 0.85);
  },
  stab: r => {     // in: the skin gives with a pop, the blade sinks through and sucks
    const d = new Float32Array(SR * 0.45);
    meat(d, r, { gain: 0.6, low: 1.1 });
    noise(d, r, { at: 0.004, decay: 0.006, gain: 0.5, type: 'bp', q: 2, f0: 1800 });   // the skin going
    gloop(d, r, { at: 0.01, len: 0.25, gain: 0.7, n: 5 });
    bubbles(d, r, { at: 0.01, n: 40, over: 0.18, fmin: 300, fmax: 2200, gain: 0.3, shape: 1.4 });
    return finish(d, 1.7, 0.88);
  },
  neck: r => {     // [v70] a neck wrung: the cartilage grinds round, the vertebrae go one, two, three, and it's loose
    const d = new Float32Array(SR * 0.7);
    creak(d, r, { len: 0.2, f0: 35, f1: 190, gain: 0.6, res: [600, 1250, 2100], q: 5, wet: 0.4 });
    let t = 0.17;
    for (let i = 0; i < 3; i++) { bone(d, r, { at: t, gain: i === 1 ? 1 : 0.55 + r() * 0.25, size: 0.85 + r() * 0.3, fibres: 8, spread: 0.025 }); t += 0.03 + r() * 0.035; }
    creak(d, r, { at: t, len: 0.12, f0: 70, f1: 30, gain: 0.3, res: [500, 1100], q: 4 });   // the grind of it hanging loose
    bubbles(d, r, { at: 0.2, n: 30, over: 0.2, fmin: 300, fmax: 1800, gain: 0.15 });
    tone(d, r, { at: 0.2, f0: 120, f1: 50, decay: 0.08, gain: 0.6 });
    return finish(d, 2.4, 0.95);
  },
  squish: r => {   // soft meat squashed: a thick suck and a crowd of bubbles
    const d = new Float32Array(SR * 0.4);
    gloop(d, r, { len: 0.22, gain: 0.8, n: 6 });
    bubbles(d, r, { n: 90, over: 0.18, fmin: 350, fmax: 3200, gain: 0.45, shape: 1.5 });
    tone(d, r, { f0: 140, f1: 60, decay: 0.05, gain: 0.3 });
    return finish(d, 1.6, 0.85);
  },
  splat: r => {    // a lot of it hitting at once, then the patter of it coming down
    const d = new Float32Array(SR * 0.75);
    meat(d, r, { gain: 0.8, low: 0.75 });
    noise(d, r, { decay: 0.12, gain: 0.6, f0: 2400, f1: 300, am: 0.7, amRate: 40 });
    bubbles(d, r, { n: 160, over: 0.12, fmin: 500, fmax: 5000, gain: 0.55, shape: 2.2 });
    gloop(d, r, { at: 0.01, len: 0.2, gain: 0.5, n: 4 });
    bubbles(d, r, { at: 0.15, n: 40, over: 0.5, fmin: 1200, fmax: 4200, gain: 0.2, shape: 1.5, fade: 0.8 });   // drips
    return finish(d, 1.8, 0.95);
  },
  bodyfall: r => {
    const d = new Float32Array(SR * 0.45);
    tone(d, r, { f0: 72, f1: 36, decay: 0.12, gain: 1 });
    noise(d, r, { decay: 0.09, gain: 0.7, f0: 420, f1: 120 });
    noise(d, r, { decay: 0.05, gain: 0.12, type: 'hp', f0: 2000 });
    tone(d, r, { at: 0.08 + r() * 0.04, f0: 80, f1: 45, decay: 0.05, gain: 0.3 });
    return finish(d, 2, 0.9);
  },
  hurt: r => {     // the player taking a hit
    const d = new Float32Array(SR * 0.3);
    tone(d, r, { f0: 85, f1: 40, decay: 0.09, gain: 1 });
    noise(d, r, { decay: 0.05, gain: 0.6, f0: 900, f1: 200 });
    return finish(d, 2.2, 0.9);
  },
};
// swings: light (knife), medium (machete, katana), heavy (bat, axe, sledge)
for (const [name, T, fc, g] of [['swingLight', 0.17, 2600, 0.5], ['swingMedium', 0.24, 1600, 0.55], ['swingHeavy', 0.33, 850, 0.6]]) {
  RECIPES[name] = r => {
    const d = new Float32Array(Math.floor(SR * (T + 0.05)));
    const f = new Biquad('bp', fc, 1.3), n = Math.floor(T * SR), c = fc * (0.85 + r() * 0.3);
    for (let i = 0; i < n; i++) {
      const t = i / n, s = Math.sin(Math.PI * t);
      if ((i & 15) === 0) f.set(c * (0.55 + 0.9 * s));
      d[i] += f.run(r() * 2 - 1) * s * s * g;
    }
    return finish(d, 1.2, 0.6);
  };
}

// ---------------------------------------------------------------- loops
// seamless: the end is cross-faded into the start
function looped(d, xf) {
  const n = d.length - xf, out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = d[i];
  for (let i = 0; i < xf; i++) { const k = i / xf; out[i] = d[i] * k + d[n + i] * (1 - k); }
  return out;
}
const LOOPS = {
  // two-stroke engine at idle: one rough combustion pulse per revolution
  sawEngine: r => {
    const f = 46, cycles = 46, n = Math.floor(SR * cycles / f), d = new Float32Array(n);
    const lp = new Biquad('lp', 1900, 1.2);
    let ph = 0;
    for (let c = 0; c < cycles; c++) {
      const s0 = Math.floor(c * SR / f), amp = 0.75 + r() * 0.5, len = Math.floor(SR / f);
      for (let i = 0; i < len && s0 + i < n; i++) {
        const t = i / SR, e = Math.exp(-t / 0.0045) * amp;
        ph += 2 * Math.PI * 92 / SR;
        d[s0 + i] += (r() * 2 - 1) * e * 0.9 + Math.sin(ph) * e * 0.7 + ((ph / Math.PI) % 2 - 1) * 0.08;
      }
    }
    for (let i = 0; i < n; i++) d[i] = lp.run(d[i]);
    return finish(d, 3.2, 0.9);
  },
  // the chain biting into meat and bone
  sawGrind: r => {
    const d = new Float32Array(SR * 1.05);
    noise(d, r, { attack: 0.02, decay: 100, gain: 1, type: 'bp', q: 0.9, f0: 1400, am: 0.9, amRate: 38, len: 1.05 });
    noise(d, r, { attack: 0.02, decay: 100, gain: 0.5, f0: 380, am: 0.7, amRate: 22, len: 1.05 });
    return finish(looped(d, Math.floor(SR * 0.05)), 2.5, 0.9);
  },
  // gas roar with crackles
  flame: r => {
    const d = new Float32Array(SR * 2.1);
    noise(d, r, { attack: 0.01, decay: 100, gain: 1, f0: 800, len: 2.1 });
    noise(d, r, { attack: 0.01, decay: 100, gain: 0.8, f0: 160, len: 2.1 });
    for (let i = 0; i < 60; i++) noise(d, r, { at: r() * 2, decay: 0.004 + r() * 0.006, gain: 0.3 + r() * 0.5, type: 'hp', f0: 1800 + r() * 3000 });
    const ph = [r() * 6, r() * 6, r() * 6];
    for (let i = 0; i < d.length; i++) { const t = i / SR; d[i] *= 0.75 + 0.15 * Math.sin(t * 2 * Math.PI * 1 + ph[0]) + 0.1 * Math.sin(t * 2 * Math.PI * 3.5 + ph[1]); }
    return finish(looped(d, Math.floor(SR * 0.1)), 1.8, 0.9);
  },
};

const VARIANTS = { neck: 4, minigun: 4, flesh: 5, wall: 5, punchBody: 4, punchFace: 4, punchCrunch: 3, bash: 4, snap: 5, rip: 6, wrench: 4, hammer: 4, sawFlesh: 5, sawBone: 5, cut: 4, stab: 3, squish: 4, splat: 3, bodyfall: 4 };
const cache = {}, asked = new Set();
// [gore2] every take is made from its name and number alone, so it's the same wherever it's made: normally on another thread (this
// same file), started while the game loads. A sound that's needed before it has come gets one take made here, not all of them.
const takesOf = name => LOOPS[name] ? 1 : VARIANTS[name] ?? 3;
function makeTake(name, v, rate) { SR = rate; return (RECIPES[name] || LOOPS[name])(rng(name.length * 977 + v * 7919 + name.charCodeAt(0))); }
function put(ac, name, v, data) { const l = cache[name] ??= []; if (l.length !== v) return; const b = ac.createBuffer(1, data.length, ac.sampleRate); b.copyToChannel(data, 0); l.push(b); }
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = e => { const { name, v, rate } = e.data, d = makeTake(name, v, rate); self.postMessage({ name, v, d }, [d.buffer]); };
let maker = null, noMaker = false, due = 0; const queue = []; let pumping = false;
function ask(ac, name) {
  if (asked.has(name)) return; asked.add(name); const jobs = []; for (let v = cache[name]?.length ?? 0; v < takesOf(name); v++) jobs.push([name, v]);
  if (!maker && !noMaker) try {
    maker = new Worker(new URL(import.meta.url), { type: 'module' });
    maker.onmessage = e => { put(ac, e.data.name, e.data.v, e.data.d); if (--due <= 0) { maker.terminate(); maker = null; } };
    maker.onerror = () => { noMaker = true; maker = null; due = 0; for (const n of asked) for (let v = cache[n]?.length ?? 0; v < takesOf(n); v++) queue.push([n, v]); pump(ac); };
  } catch { noMaker = true; maker = null; }
  if (maker) for (const [name, v] of jobs) { due++; maker.postMessage({ name, v, rate: ac.sampleRate }); } else { queue.push(...jobs); pump(ac); }
}
// no other thread to be had: one take every few frames
function pump(ac) {
  if (pumping) return; pumping = true;
  const next = () => { const j = queue.shift(); if (!j) { pumping = false; return; } if ((cache[j[0]]?.length ?? 0) === j[1]) put(ac, j[0], j[1], makeTake(j[0], j[1], ac.sampleRate)); setTimeout(next, 15); };
  setTimeout(next, 50);
}
// the takes of one sound there are so far (always at least one)
export function buffers(ac, name) {
  if (!RECIPES[name] && !LOOPS[name]) return null;
  if (!cache[name]?.length) put(ac, name, 0, makeTake(name, 0, ac.sampleRate));
  if (cache[name].length < takesOf(name)) ask(ac, name);
  return cache[name];
}
// get everything made in the background: what a fight needs first. The guns and bangs in here aren't asked for: those come from gunfx.js now
const FIRST = ['flesh', 'splat', 'squish', 'snap', 'neck', 'punchBody', 'punchFace', 'punchCrunch', 'bodyfall', 'rip', 'wall', 'metalHit', 'ricochet', 'hurt', 'bash', 'cut', 'stab'];
const OLD = new Set(['pistol', 'explosion', 'handcannon', 'sniper', 'rocket', 'sawnoff', 'lever', 'magnum', 'shotgun', 'service', 'launcher', 'revolver', 'rifle', 'snub', 'pocket', 'smg', 'mpistol', 'minigun']);
export function warm(ac) { for (const n of new Set([...FIRST, ...Object.keys(RECIPES), ...Object.keys(LOOPS)])) if (!OLD.has(n) && (RECIPES[n] || LOOPS[n])) ask(ac, n); }
