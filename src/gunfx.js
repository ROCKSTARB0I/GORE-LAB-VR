// Gunshots and explosions, built sample by sample the way a field recording is made up:
//  - the supersonic crack: an N-shaped pressure wave a fraction of a millisecond long
//  - the muzzle blast: a Friedlander pressure pulse (the real shape of a blast wave) for the
//    thump, and shaped noise with a fast attack and a 60-150 ms decay for the body
//  - the gun's action: the slide or bolt slamming home, the pump, the cylinder, the lever
//  - the space it's in: a tight slap off the walls indoors, a long rolling echo outdoors
//  - brass (or a shotgun hull) landing a moment later
// No pitched oscillators anywhere: every layer is noise or a pressure pulse, so nothing
// "pews". Several takes of every layer are made, and each shot picks a take, a slight
// speed and level change and its own echo pair, so automatic fire never repeats itself.
// Everything here is plain functions on any AudioContext (the live one, or an
// OfflineAudioContext for test renders). audio.js wires it into the game.

let SR = 48000;            // sample rate of the shot layers (set from the first context)
const TSR = 24000;         // tails, debris and loops are dark: half the rate, half the memory
const TAU = Math.PI * 2;

function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// RBJ biquad run per sample (low-pass, high-pass, band-pass at 0 dB peak); cutoff can glide
class BQ {
  constructor(type, f, q = 0.707, sr = SR) { this.t = type; this.q = q; this.sr = sr; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(f); }
  set(f) {
    f = Math.max(10, Math.min(this.sr * 0.45, f));
    const w = TAU * f / this.sr, c = Math.cos(w), al = Math.sin(w) / (2 * this.q);
    let b0, b1, b2;
    if (this.t === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
    else if (this.t === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; }
    const a0 = 1 + al;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}
// a chain of the same filter (steeper slopes)
const chain = (type, f, n, q, sr) => Array.from({ length: n }, () => new BQ(type, f, q, sr));
const runChain = (c, x) => { for (const f of c) x = f.run(x); return x; };

// ---------------------------------------------------------------- layers (add into d)
// shaped noise: attack, then a two-stage decay (fast + slow); low-pass gliding lp -> lp1,
// optional high-pass / band-pass, optional rough amplitude flutter (am)
function nz(d, r, o, sr = SR) {
  const { at = 0, atk = 0.0003, dec = 0.05, dec2 = 0, mix2 = 0, gain = 1, lp = 0, lp1 = lp, ltau = 0.02, poles = 1, hp = 0, bp = 0, q = 0.8, am = 0, amRate = 60 } = o;
  const len = o.len ?? Math.max(dec, dec2) * 6 + atk;
  const s0 = Math.floor(at * sr), n = Math.min(d.length - s0, Math.floor(len * sr));
  if (n <= 0) return;
  const L = lp ? chain('lp', lp, poles, 0.707, sr) : null, H = hp ? new BQ('hp', hp, 0.707, sr) : null, B = bp ? new BQ('bp', bp, q, sr) : null;
  let amv = 1, amT = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if (L && lp1 !== lp && (i & 15) === 0) { const f = lp1 + (lp - lp1) * Math.exp(-t / ltau); for (const b of L) b.set(f); }
    const e = t < atk ? t / atk : (1 - mix2) * Math.exp(-(t - atk) / dec) + (mix2 ? mix2 * Math.exp(-(t - atk) / dec2) : 0);
    let x = r() * 2 - 1;
    if (L) x = runChain(L, x);
    if (H) x = H.run(x);
    if (B) x = B.run(x);
    if (am) { if ((amT -= 1 / sr) <= 0) { amT = (0.4 + r()) / amRate; amv = 1 - am * r(); } x *= amv; }
    d[s0 + i] += x * e * gain;
  }
}
// Friedlander blast wave: a near-instant rise, then p = (1 - t/T) e^(-b t/T) (a positive
// pressure phase and a longer, shallower suction phase), low-passed by the air
function fried(d, r, { at = 0, T = 0.003, b = 1.8, gain = 1, lp = 1000, poles = 2, rise = 0.00012 }, sr = SR) {
  const s0 = Math.floor(at * sr), n = Math.min(d.length - s0, Math.floor((T * 7 + 0.03) * sr)), L = chain('lp', lp, poles, 0.707, sr);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let p = 0;
    if (t < rise) p = t / rise;
    else if (t < T * 7) { const u = (t - rise) / T; p = (1 - u) * Math.exp(-b * u); }
    d[s0 + i] += runChain(L, p) * gain;
  }
}
// supersonic crack: an N-wave (+ to -) a fraction of a millisecond long, and the hiss of
// the shock reaching the ear
function crack(d, r, { at = 0, w = 0.0003, gain = 1 }, sr = SR) {
  const s0 = Math.floor(at * sr), n = Math.max(3, Math.floor(w * sr));
  for (let i = 0; i < n && s0 + i < d.length; i++) d[s0 + i] += gain * (1 - 2 * i / n);
  nz(d, r, { at, atk: 0.00005, dec: 0.0007, gain: gain * 0.55, hp: 3500, len: 0.006 }, sr);
}
// a steel part slamming into another: a click of noise and a few inharmonic modes that die
// within a few milliseconds (so it reads as a clack, not a ring)
function clack(d, r, { at = 0, gain = 0.3, f = 2600, modes = [1.0, 1.47, 2.21, 3.06], mdec = 0.004, ndec = 0.0016, q = 0.9 }, sr = SR) {
  nz(d, r, { at, atk: 0.0001, dec: ndec, gain, bp: f * (0.9 + r() * 0.2), q, len: ndec * 8 }, sr);
  nz(d, r, { at, atk: 0.0001, dec: ndec * 0.5, gain: gain * 0.5, hp: 4000, len: ndec * 5 }, sr);
  const s0 = Math.floor(at * sr);
  for (const m of modes) {
    const fr = f * m * (0.95 + r() * 0.1), dc = mdec * (0.6 + r() * 0.8), g = gain * 0.35 / modes.length * (0.5 + r()), ph = r() * TAU;
    const n = Math.min(d.length - s0, Math.floor(dc * 7 * sr));
    for (let i = 0; i < n; i++) d[s0 + i] += Math.sin(ph + TAU * fr * i / sr) * Math.exp(-i / sr / dc) * g;
  }
}
// sliding steel (a slide, a pump, a bolt pulled back)
function scrape(d, r, { at = 0, len = 0.06, f = 1800, gain = 0.2 }, sr = SR) {
  nz(d, r, { at, atk: len * 0.35, dec: len * 0.35, gain, bp: f, q: 1.4, am: 0.6, amRate: 140, len: len * 1.6 }, sr);
}
// spent brass bouncing on a hard floor
function tinkle(d, r, { at = 0, gain = 0.12, f = 4200 }, sr = SR) {
  let t = at, g = gain;
  for (let b = 0; b < 3 + (r() < 0.5); b++) {
    clack(d, r, { at: t, gain: g, f: f * (0.9 + r() * 0.2), modes: [1, 1.52, 2.17, 2.79, 3.6], mdec: 0.014 / (b * 0.5 + 1), ndec: 0.0008, q: 1.2 }, sr);
    t += 0.05 + r() * 0.09 / (b + 1); g *= 0.45 + r() * 0.2;
  }
}
// a plastic shotgun hull: duller, a tock and a skid
function hull(d, r, { at = 0, gain = 0.14 }, sr = SR) {
  clack(d, r, { at, gain, f: 1400, modes: [1, 1.8, 2.9], mdec: 0.005, ndec: 0.002, q: 0.7 }, sr);
  clack(d, r, { at: at + 0.07 + r() * 0.05, gain: gain * 0.45, f: 1600, modes: [1, 1.8], mdec: 0.004, ndec: 0.0015 }, sr);
  nz(d, r, { at: at + 0.1, atk: 0.01, dec: 0.03, gain: gain * 0.15, bp: 2500, q: 1, am: 0.7, amRate: 200 }, sr);
}
// high-pass the rumble off, squash the loud first instant (real recordings of guns always
// clip a little), normalise, fade the end
function finish(d, drive = 2, peak = 0.95, sr = SR, tailFade = 0) {
  const h1 = new BQ('hp', 28, 0.707, sr), h2 = new BQ('hp', 28, 0.707, sr);
  let m = 0;
  for (let i = 0; i < d.length; i++) { d[i] = h2.run(h1.run(d[i])); m = Math.max(m, Math.abs(d[i])); }
  if (m > 0 && drive > 1) {
    const k = drive / m, norm = Math.tanh(drive);
    m = 0;
    for (let i = 0; i < d.length; i++) { d[i] = Math.tanh(d[i] * k) / norm; m = Math.max(m, Math.abs(d[i])); }
  }
  // (long sounds ease out over their last part, so nothing stops dead)
  const fade = tailFade < 0 ? 0 : Math.min(d.length, Math.floor(tailFade ? d.length * tailFade : 0.008 * sr));   // (-1: a loop, no fade)
  for (let i = 0; i < fade; i++) { const u = i / fade; d[d.length - 1 - i] *= tailFade ? 0.5 - 0.5 * Math.cos(Math.PI * u) : u; }
  if (m > 0) for (let i = 0; i < d.length; i++) d[i] *= peak / m;
  return d;
}

// ---------------------------------------------------------------- the guns
// crack [level, width s]; fr: Friedlander [T s, level, low-pass]; blast: [level, fast decay,
// slow decay, slow share, low-pass from, to, glide s]; bark: mid body [level, Hz, decay];
// low: low-mid thump [level, Hz, decay]; brake: side blast from a brake/compensator;
// mech: the action and when it moves; cas: what lands on the floor; tail: echo level;
// trate: echo speed (bigger guns darker and longer); vol: loudness in the mix
export const GUN = {
  // full-size 9 mm: snappy, a bright crack and a short hard blast
  pistol: { vol: 0.78, len: 0.3, crack: [0.55, 0.0003], fr: [0.0026, 0.9, 1100], blast: [1, 0.009, 0.055, 0.3, 8500, 1300, 0.01], bark: [0.38, 1050, 0.035], low: [0.66, 165, 0.032], drive: 1.8, mech: 'slide', mechAt: 0.02, cas: 'brass', tail: 0.55 },
  // short-barrel carry 9 mm: more of the powder burns in the air: louder top, shorter
  pocket: { vol: 0.74, len: 0.26, crack: [0.5, 0.00028], fr: [0.0022, 0.85, 1300], blast: [1.05, 0.008, 0.045, 0.28, 10000, 1700, 0.009], bark: [0.42, 1300, 0.03], low: [0.52, 190, 0.026], drive: 1.9, mech: 'slide', mechAt: 0.018, cas: 'brass', tail: 0.5 },
  // big-bore .45 service pistol: subsonic, rounder and heavier
  service: { vol: 0.82, len: 0.34, crack: [0.32, 0.00036], fr: [0.0034, 1, 900], blast: [1, 0.011, 0.065, 0.32, 7000, 1000, 0.012], bark: [0.4, 850, 0.045], low: [0.78, 135, 0.042], drive: 2, mech: 'slide', mechAt: 0.024, cas: 'brass', tail: 0.6 },
  // machine pistol: light, very fast, a high snap
  mpistol: { vol: 0.62, len: 0.17, crack: [0.45, 0.00026], fr: [0.002, 0.8, 1300], blast: [1, 0.007, 0.035, 0.22, 10000, 1800, 0.008], bark: [0.36, 1200, 0.025], low: [0.4, 210, 0.02], drive: 1.8, mech: 'auto', mechAt: 0.012, cas: 'brass', tail: 0.45, auto: true },
  // .50 hand cannon with a brake: enormous, deep, the brake's side blast, heavy slide
  handcannon: { vol: 1, len: 0.5, crack: [0.9, 0.00035], fr: [0.0045, 1.25, 700], blast: [1.2, 0.014, 0.11, 0.38, 9000, 800, 0.016], bark: [0.45, 700, 0.06], low: [0.8, 120, 0.06], brake: 0.55, drive: 2.5, mech: 'slideHeavy', mechAt: 0.03, cas: 'brassBig', tail: 0.95, trate: 0.92 },
  // .357 revolver: a deep boom, then the hammer back and the cylinder turning
  revolver: { vol: 0.95, len: 0.45, crack: [0.8, 0.00032], fr: [0.0038, 1.15, 800], blast: [1.1, 0.013, 0.095, 0.36, 8500, 900, 0.014], bark: [0.42, 800, 0.055], low: [0.75, 130, 0.055], gap: 0.4, drive: 2.3, mech: 'cyl', mechAt: 0.26, tail: 0.85, trate: 0.95 },
  // snub .38: short barrel, flat, loud and slappy
  snub: { vol: 0.9, len: 0.38, crack: [0.55, 0.0004], fr: [0.003, 1.1, 1000], blast: [1.25, 0.012, 0.07, 0.3, 7500, 1200, 0.012], bark: [0.5, 950, 0.045], low: [0.6, 160, 0.04], gap: 0.45, drive: 2.5, mech: 'cyl', mechAt: 0.24, tail: 0.7 },
  // long hunting magnum: the biggest revolver boom
  magnum: { vol: 1, len: 0.5, crack: [1, 0.0003], fr: [0.0046, 1.25, 700], blast: [1.2, 0.015, 0.12, 0.4, 9000, 800, 0.016], bark: [0.4, 700, 0.07], low: [0.85, 115, 0.07], gap: 0.35, drive: 2.6, mech: 'cyl', mechAt: 0.3, tail: 1, trate: 0.9 },
  // 9 mm SMG: sharp, tight, fast
  smg: { vol: 0.66, len: 0.2, crack: [0.5, 0.0003], fr: [0.0024, 0.85, 1000], blast: [1, 0.009, 0.04, 0.25, 9500, 1600, 0.009], bark: [0.35, 1100, 0.03], low: [0.56, 170, 0.026], drive: 1.9, mech: 'auto', mechAt: 0.014, cas: 'brass', tail: 0.5, auto: true },
  // 5.56 rifle: the hardest crack, bright and tight
  rifle: { vol: 0.78, len: 0.28, crack: [1, 0.00022], fr: [0.0024, 0.9, 1200], blast: [1, 0.008, 0.06, 0.3, 12000, 1700, 0.008], bark: [0.3, 1300, 0.035], low: [0.6, 150, 0.036], drive: 2, mech: 'auto', mechAt: 0.016, cas: 'brassRifle', tail: 0.65, auto: true },
  // full-power sniper: a massive crack, a deep blast through the brake, and the bolt
  sniper: { vol: 1, len: 0.55, crack: [1.3, 0.0002], fr: [0.005, 1.3, 650], blast: [1.3, 0.012, 0.14, 0.42, 14000, 900, 0.012], bark: [0.4, 800, 0.07], low: [0.9, 105, 0.08], brake: 0.35, drive: 2.8, mech: 'bolt', mechAt: 0.78, cas: 'brassRifle', casAt: 0.95, tail: 1.15, trate: 0.86 },
  // .30-30 lever gun: rifle crack, a fuller body, the lever thrown
  lever: { vol: 0.88, len: 0.35, crack: [0.85, 0.00028], fr: [0.0034, 1, 900], blast: [1.05, 0.01, 0.08, 0.32, 11000, 1300, 0.01], bark: [0.35, 1000, 0.045], low: [0.6, 140, 0.045], drive: 2.2, mech: 'lever', mechAt: 0.46, cas: 'brassRifle', casAt: 0.56, tail: 0.85, trate: 0.95 },
  // 12 gauge pump: a huge, wide boom, then the pump racked
  shotgun: { vol: 1, len: 0.55, crack: [0.45, 0.0005], fr: [0.0065, 1.35, 500], blast: [1.25, 0.016, 0.14, 0.45, 6500, 650, 0.02], bark: [0.55, 500, 0.07], low: [1, 95, 0.09], drive: 2.8, mech: 'pump', mechAt: 0.36, cas: 'hull', casAt: 0.62, tail: 1, trate: 0.92 },
  // sawn-off double: even wider and flatter, nothing moves after it
  sawnoff: { vol: 1, len: 0.55, crack: [0.55, 0.0006], fr: [0.0075, 1.45, 480], blast: [1.4, 0.018, 0.15, 0.48, 6000, 600, 0.022], bark: [0.6, 480, 0.075], low: [1.1, 90, 0.1], drive: 3, tail: 1, trate: 0.9 },
  // 7.62 out of a minigun: a short snap (the roar and spin are separate loops)
  minigun: { vol: 0.42, len: 0.1, crack: [0.6, 0.00025], fr: [0.0022, 0.8, 1100], blast: [1, 0.006, 0.03, 0.22, 10000, 1800, 0.006], bark: [0.3, 1200, 0.02], low: [0.4, 180, 0.02], drive: 1.8, tail: 0.5, auto: true },
  // 40 mm grenade launcher: a hollow "thoomp", no crack
  launcher: { vol: 0.85, len: 0.4, special: 'launcher', tail: 0.5, mech: 'tube', mechAt: 0.32 },
  // rocket: the ignition pop and the motor's roar going away
  rocket: { vol: 0.95, len: 1.4, special: 'rocket', tail: 0.8, trate: 0.9 },
};
const ALIAS = { compact: 'pocket', hunter: 'magnum', bullpup: 'rifle' };
export const gunKey = k => GUN[k] ? k : GUN[ALIAS[k]] ? ALIAS[k] : 'pistol';

function gunBody(P, r) {
  const d = new Float32Array(Math.floor(SR * P.len));
  if (P.special === 'launcher') {
    fried(d, r, { T: 0.009, gain: 1.4, lp: 380, b: 1.6 });
    nz(d, r, { atk: 0.001, dec: 0.06, gain: 0.9, lp: 160, poles: 2 });
    nz(d, r, { atk: 0.0008, dec: 0.025, gain: 0.5, bp: 230, q: 2.2 });                      // the tube
    nz(d, r, { atk: 0.0005, dec: 0.012, dec2: 0.05, mix2: 0.25, gain: 0.45, lp: 3500, lp1: 600, ltau: 0.01 });
    clack(d, r, { at: 0.001, gain: 0.12, f: 1600, mdec: 0.006 });
    return finish(d, 1.8);
  }
  if (P.special === 'rocket') {
    crack(d, r, { w: 0.0004, gain: 0.35 });
    fried(d, r, { T: 0.008, gain: 1.1, lp: 500 });                                          // the back-blast
    nz(d, r, { atk: 0.001, dec: 0.08, gain: 0.8, lp: 200, poles: 2 });
    // the motor: a roar that sweeps up as it lights, then thins out as it goes
    nz(d, r, { at: 0.004, atk: 0.04, dec: 0.5, gain: 0.75, bp: 700, q: 0.7, am: 0.35, amRate: 45, len: 1.3 });
    nz(d, r, { at: 0.01, atk: 0.06, dec: 0.4, gain: 0.45, hp: 2500, am: 0.3, amRate: 70, len: 1.2 });
    nz(d, r, { at: 0.002, atk: 0.02, dec: 0.35, gain: 0.5, lp: 1800, lp1: 400, ltau: 0.4, len: 1.2 });
    // the whoosh: the band rises as it ignites and falls away as it leaves
    const s0 = Math.floor(0.02 * SR), n = Math.min(d.length - s0, Math.floor(1.2 * SR)), B = new BQ('bp', 600, 1.1);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      if ((i & 15) === 0) B.set(500 + 2400 * Math.exp(-((t - 0.15) ** 2) / 0.03) + 300 * Math.exp(-t / 0.5));
      d[s0 + i] += B.run(r() * 2 - 1) * Math.min(1, t / 0.05) * Math.exp(-t / 0.45) * 0.9;
    }
    return finish(d, 2.2, 0.95, SR, 0.25);
  }
  const [cg, cw] = P.crack, [fT, fg, flp] = P.fr, [bg, bd1, bd2, bm, bl0, bl1, blt] = P.blast;
  crack(d, r, { w: cw * (0.9 + r() * 0.2), gain: cg * (0.85 + r() * 0.3) });
  fried(d, r, { T: fT * (0.9 + r() * 0.2), gain: fg, lp: flp });
  nz(d, r, { atk: 0.00025, dec: bd1 * (0.9 + r() * 0.2), dec2: bd2 * (0.85 + r() * 0.3), mix2: bm, gain: bg, lp: bl0, lp1: bl1, ltau: blt, hp: 60 });
  if (P.bark) nz(d, r, { atk: 0.0005, dec: P.bark[2], gain: P.bark[0], bp: P.bark[1] * (0.9 + r() * 0.2), q: 0.9 });
  if (P.low) nz(d, r, { atk: 0.0008, dec: P.low[2], gain: P.low[0] * 2.2, lp: P.low[1], poles: 2 });
  if (P.brake) nz(d, r, { at: 0.0002, atk: 0.0002, dec: 0.006, dec2: 0.02, mix2: 0.3, gain: P.brake, hp: 2200 });   // gas thrown sideways out of the brake
  if (P.gap) nz(d, r, { atk: 0.0001, dec: 0.002, gain: P.gap, hp: 3000, len: 0.012 });   // the cylinder gap spits
  return finish(d, P.drive);
}
// the action after the shot (its own buffer, started mechAt after the shot)
function mechBuf(kind, r) {
  const d = new Float32Array(Math.floor(SR * 0.5));
  switch (kind) {
    case 'slide': clack(d, r, { gain: 0.5, f: 2400, mdec: 0.003 }); scrape(d, r, { at: 0.004, len: 0.02, f: 3200, gain: 0.12 }); clack(d, r, { at: 0.03 + r() * 0.006, gain: 0.32, f: 3100, mdec: 0.0025 }); break;
    case 'slideHeavy': clack(d, r, { gain: 0.6, f: 1800, mdec: 0.004 }); scrape(d, r, { at: 0.005, len: 0.03, f: 2400, gain: 0.15 }); clack(d, r, { at: 0.04 + r() * 0.008, gain: 0.45, f: 2300, mdec: 0.003 }); break;
    case 'auto': clack(d, r, { gain: 0.45, f: 2700, mdec: 0.0025 }); clack(d, r, { at: 0.018 + r() * 0.004, gain: 0.25, f: 3400, mdec: 0.002 }); break;
    case 'cyl':   // hammer drawn back: the pawl turns the cylinder (a ratchet), the sear catches
      for (let i = 0; i < 3; i++) clack(d, r, { at: i * 0.012 + r() * 0.003, gain: 0.1, f: 4200, mdec: 0.0015, ndec: 0.0006 });
      clack(d, r, { at: 0.05 + r() * 0.01, gain: 0.32, f: 2900, mdec: 0.0025 });
      clack(d, r, { at: 0.075 + r() * 0.01, gain: 0.22, f: 3600, mdec: 0.002 });
      break;
    case 'pump':   // fore-end back (the empty kicked out), then forward and locked
      clack(d, r, { gain: 0.25, f: 1900, mdec: 0.003 }); scrape(d, r, { at: 0.004, len: 0.075, f: 1500, gain: 0.32 });
      clack(d, r, { at: 0.085, gain: 0.5, f: 1500, mdec: 0.004 });
      scrape(d, r, { at: 0.16, len: 0.06, f: 1700, gain: 0.3 });
      clack(d, r, { at: 0.225, gain: 0.7, f: 1300, mdec: 0.005, modes: [1, 1.38, 2.05, 2.9, 3.7] });
      break;
    case 'bolt':   // handle up, bolt back (the case flies), forward, handle down
      clack(d, r, { gain: 0.28, f: 2300, mdec: 0.0025 });
      scrape(d, r, { at: 0.05, len: 0.08, f: 2100, gain: 0.26 }); clack(d, r, { at: 0.13, gain: 0.42, f: 1900, mdec: 0.003 });
      scrape(d, r, { at: 0.23, len: 0.07, f: 1900, gain: 0.24 }); clack(d, r, { at: 0.3, gain: 0.4, f: 1700, mdec: 0.0035 });
      clack(d, r, { at: 0.37, gain: 0.5, f: 1400, mdec: 0.004 });
      break;
    case 'lever':
      clack(d, r, { gain: 0.25, f: 2100, mdec: 0.0025 }); scrape(d, r, { at: 0.01, len: 0.06, f: 1800, gain: 0.26 });
      clack(d, r, { at: 0.08, gain: 0.45, f: 1600, mdec: 0.003 });
      scrape(d, r, { at: 0.17, len: 0.05, f: 1600, gain: 0.24 }); clack(d, r, { at: 0.23, gain: 0.6, f: 1250, mdec: 0.004 });
      break;
    case 'tube': clack(d, r, { gain: 0.3, f: 1500, mdec: 0.004 }); clack(d, r, { at: 0.05, gain: 0.35, f: 1200, mdec: 0.004 }); break;
  }
  return finish(d, 1, 0.9);
}
function casBuf(kind, r) {
  const d = new Float32Array(Math.floor(SR * 0.45));
  if (kind === 'hull') hull(d, r, { gain: 0.5 });
  else tinkle(d, r, { gain: 0.5, f: kind === 'brassBig' ? 3300 : kind === 'brassRifle' ? 3700 : 4400 });
  return finish(d, 1, 0.9);
}

// ---------------------------------------------------------------- explosions
export const BOOM = {
  // frag grenade, mine, a bomber's vest: sharp and hard
  grenade: { crack: [1, 0.0008], fr: [0.012, 1.3, 600], sub: [1.4, 62, 0.35], roar: [1, 0.03, 0.45, 0.35, 6000, 400, 0.08], deb: 'dirt', vol: 1 },
  // fuel barrel: softer crack, a huge round boom and a fireball that roars and crackles
  barrel: { crack: [0.75, 0.001], fr: [0.02, 1.3, 450], sub: [1.6, 55, 0.5], roar: [1.1, 0.05, 0.7, 0.45, 4500, 300, 0.15], fire: 0.5, deb: 'metal', vol: 1 },
  // the rocket's warhead
  rocket: { crack: [1.1, 0.0007], fr: [0.016, 1.4, 550], sub: [1.5, 58, 0.45], roar: [1.1, 0.035, 0.55, 0.4, 7000, 380, 0.1], deb: 'mixed', vol: 1 },
};
function boomBody(P, r) {
  const d = new Float32Array(Math.floor(SR * 2.8));
  crack(d, r, { w: P.crack[1] * (0.85 + r() * 0.3), gain: P.crack[0] });
  nz(d, r, { atk: 0.00008, dec: 0.003, gain: 0.6, hp: 2500, len: 0.02 });
  fried(d, r, { T: P.fr[0] * (0.85 + r() * 0.3), gain: P.fr[1], lp: P.fr[2], b: 1.5 });
  fried(d, r, { T: P.fr[0] * 2.2, gain: P.fr[1] * 0.5, lp: 120, b: 1.3 });                       // the sub push you feel
  nz(d, r, { atk: 0.004, dec: P.sub[2] * (0.85 + r() * 0.3), gain: P.sub[0] * 3, lp: P.sub[1], poles: 3, len: 2 });
  const [g, d1, d2, m, l0, l1, lt] = P.roar;
  nz(d, r, { atk: 0.0006, dec: d1, dec2: d2 * (0.85 + r() * 0.3), mix2: m, gain: g, lp: l0, lp1: l1, ltau: lt, hp: 40, am: 0.25, amRate: 25, len: 2.8 });
  nz(d, r, { at: 0.002, atk: 0.003, dec: 0.08, gain: 0.5, bp: 380, q: 0.7 });
  if (P.fire) {   // the fireball: a rolling whoosh with crackling in it
    nz(d, r, { at: 0.03, atk: 0.08, dec: 0.7, gain: P.fire, bp: 650, q: 0.6, am: 0.5, amRate: 18, len: 2 });
    for (let i = 0; i < 40; i++) { const t = 0.08 + r() ** 1.6 * 1.6; nz(d, r, { at: t, atk: 0.0002, dec: 0.002 + r() * 0.004, gain: (0.04 + r() * 0.1) * Math.exp(-t / 0.9), bp: 1500 + r() * 3000, q: 0.8 }); }
  }
  return finish(d, 2.4, 0.95, SR, 0.3);
}
// dirt, stones and bits of metal coming back down after it
function debrisBuf(kind, r) {
  const sr = TSR, d = new Float32Array(Math.floor(sr * 2.8));
  const metal = kind === 'metal' || kind === 'mixed', dirt = kind !== 'metal';
  if (dirt) nz(d, r, { at: 0.25, atk: 0.35, dec: 0.6, gain: 0.07, hp: 1600, am: 0.6, amRate: 90, len: 2.3 }, sr);   // the dirt hiss
  for (let i = 0; i < 160; i++) {   // the patter: thickest about a second after
    const t = 0.25 + (r() + r() + r()) / 3 * 2.2 * (0.6 + r() * 0.5);
    if (t > 2.6) continue;
    const big = r() < 0.12, g = (big ? 0.35 : 0.12) * (0.2 + r() ** 2) * Math.exp(-((t - 0.9) ** 2) / 1.2);
    if (big) nz(d, r, { at: t, atk: 0.0005, dec: 0.012 + r() * 0.012, gain: g, lp: 500 + r() * 600, poles: 2 }, sr);
    else nz(d, r, { at: t, atk: 0.0002, dec: 0.0015 + r() * 0.003, gain: g, bp: 1500 + r() * 5500, q: 0.8 }, sr);
  }
  if (metal) for (let i = 0; i < 9; i++) { const t = 0.35 + r() * 1.6; clack(d, r, { at: t, gain: 0.12 + r() * 0.12, f: 900 + r() * 1800, mdec: 0.01, ndec: 0.002, modes: [1, 1.41, 2.32, 3.1] }, sr); }
  return finish(d, 1, 0.9, sr, 0.3);
}

// ---------------------------------------------------------------- the space (echo tails)
// room: tight slap off near walls and a short dense tail (lab, basement, club, tutorial)
// hall: bigger, later slaps and a longer tail (prison, warehouse)
// street: slaps off the buildings, a few distinct echoes down the road (city, alley)
// open: almost nothing close, then echoes off hills and treelines and a long rolling
//       rumble (range, hunt, town, rooftops, backyards, camp)
const SPACE = {
  room: { g: 0.4, len: 0.9, taps: [[0.004, 0.024, 7, 0.55]], rt: 0.55, diff: 0.32, lp: [7000, 1700, 0.18], roll: 0 },
  hall: { g: 0.34, len: 1.8, taps: [[0.009, 0.05, 8, 0.45]], rt: 1.35, diff: 0.3, lp: [6000, 1200, 0.45], roll: 0 },
  street: { g: 0.27, len: 2.0, taps: [[0.012, 0.07, 5, 0.42], [0.12, 0.5, 4, 0.26]], rt: 0.9, diff: 0.16, lp: [4200, 900, 0.4], roll: 0.12 },
  open: { g: 0.2, len: 3.2, taps: [[0.25, 2.3, 7, 0.24]], rt: 0, diff: 0, lp: [2600, 600, 1.2], roll: 0.32 },
};
function tailBuf(space, r, big = false) {
  const S = SPACE[space] ?? SPACE.room, sr = TSR, k = big ? 1.4 : 1, d = new Float32Array(Math.floor(sr * S.len * k));
  // discrete reflections: each a smeared, darker copy of the bang (later ones smear more)
  for (const [t0, t1, n, g0] of S.taps) for (let i = 0; i < n; i++) {
    const u = (i + r() * 0.8) / n, t = (t0 + (t1 - t0) * u * u) * k, smear = 0.0015 + t * (space === 'open' ? 0.12 : 0.06);
    const lp = (big ? 0.55 : 1) * Math.max(500, (space === 'open' ? 2600 : 6000) / (1 + t * 3));
    nz(d, r, { at: t, atk: smear * 0.3, dec: smear, gain: g0 * (1 - 0.6 * u) * (0.6 + r() * 0.6) * (big ? 1.3 : 1), lp, poles: 2 }, sr);
  }
  // the diffuse tail: noise dying away, getting darker as it goes
  if (S.diff) nz(d, r, { at: 0.006, atk: 0.012, dec: S.rt * k / 6.9, gain: S.diff * (big ? 1.3 : 1), lp: S.lp[0] * (big ? 0.5 : 1), lp1: S.lp[1] * (big ? 0.5 : 1), ltau: S.lp[2], poles: 2, len: S.len * k }, sr);
  // the rolling rumble that comes back from far away outdoors
  if (S.roll) {
    const n = d.length, L = chain('lp', (big ? 260 : 420), 2, 0.707, sr), B = new BQ('bp', big ? 380 : 650, 0.7, sr);
    let amv = 1, amT = 0, amTo = 1;
    for (let i = 0; i < n; i++) {
      const t = i / sr, e = (1 - Math.exp(-t / (0.12 * k))) * Math.exp(-t / ((space === 'open' ? 0.85 : 0.5) * k));
      if ((amT -= 1 / sr) <= 0) { amT = (0.08 + r() * 0.25) * k; amTo = 0.45 + r() * 0.55; }
      amv += (amTo - amv) * 0.0006;
      const x = r() * 2 - 1;
      d[i] += (runChain(L, x) * 2.2 + B.run(x) * 0.5) * e * amv * S.roll * (big ? 1.6 : 1);
    }
  }
  return finish(d, 1, 0.9, sr, 0.35);
}
// which space a map is (by name first, then by the room reverb it asks for)
const ROOMS = { lab: 'room', basement: 'room', club: 'room', tutorial: 'room', prison: 'hall', warehouse: 'hall', city: 'street', alley: 'street',
  range: 'open', hunt: 'open', town: 'open', rooftop: 'open', rooftopDay: 'open', backyard: 'open', backyardNight: 'open', yard: 'open', camp: 'open' };
export function spaceFor(map, verb) {
  if (map && ROOMS[map] && map !== 'manor') return ROOMS[map];
  if (!verb || verb.wet < 0.18) return 'open';
  if (verb.secs >= 2.1) return 'hall';
  return 'room';
}

// ---------------------------------------------------------------- loops (the minigun)
// The barrels spinning: air chopped by six barrels going past (in time with the model's
// spin) and the motor; a one-second loop played faster as it winds up.
function spinBuf(r) {
  const sr = TSR, n = sr, d = new Float32Array(n + sr / 5), B = new BQ('bp', 1100, 1.6, sr), B2 = new BQ('bp', 2600, 3, sr), L = new BQ('lp', 300, 0.707, sr);
  for (let i = 0; i < d.length; i++) {
    const t = i / sr, ph = (t * 43) % 1, chop = 0.35 + 0.65 * Math.exp(-ph * 9);
    const x = r() * 2 - 1;
    d[i] = B.run(x) * chop * 0.8 + B2.run(x) * 0.25 + L.run(x) * 0.5 * (0.6 + 0.4 * Math.sin(TAU * 43 * t));
  }
  return finish(looped(d, n, sr / 5), 1, 0.8, sr, -1);
}
// the roar while it fires: rounds at fifty a second smear into a buzzsaw
function roarBuf(r) {
  const n = Math.floor(SR * 0.5), d = new Float32Array(n + Math.floor(SR * 0.05));
  for (let k = 0; k < 25; k++) {
    const at = k / 50 + (r() - 0.5) * 0.0015, g = 0.75 + r() * 0.5;
    crack(d, r, { at, w: 0.00025, gain: 0.45 * g });
    fried(d, r, { at, T: 0.0018, gain: 0.7 * g, lp: 1200 });
    nz(d, r, { at, atk: 0.0002, dec: 0.005, dec2: 0.02, mix2: 0.25, gain: 0.9 * g, lp: 7000, lp1: 1500, ltau: 0.005, len: 0.04 });
  }
  for (let i = n; i < d.length; i++) d[i - n] += d[i];   // fold the overhang back to the start: seamless
  return finish(d.subarray(0, n).slice(), 2, 0.9, SR, -1);
}
function looped(d, n, xf) {
  const out = d.slice(0, n);
  for (let i = 0; i < xf; i++) { const a = i / xf; out[i] = out[i] * a + d[n + i] * (1 - a); }
  return out;
}

// ---------------------------------------------------------------- buffers (made once)
// Every take is named "type:what" and made from its name and number alone, so the same take
// comes out the same wherever it's made. They're made in a worker (this same file) so the
// game never stalls; a shot that needs one before it's ready makes it on the spot.
const MAKERS = {
  b: (k, r) => gunBody(GUN[k], r), m: (k, r) => mechBuf(k, r), c: (k, r) => casBuf(k, r),
  t: (k, r) => { const [sp, big] = k.split(':'); return tailBuf(sp, r, big === 'big'); },
  x: (k, r) => boomBody(BOOM[k], r), d: (k, r) => debrisBuf(k, r), spin: (k, r) => spinBuf(r), roar: (k, r) => roarBuf(r),
};
const rateOf = key => /^(t|d):|^spin$/.test(key) ? TSR : SR;
function makeData(key, idx) {
  const i = key.indexOf(':'), type = i < 0 ? key : key.slice(0, i);
  return MAKERS[type](i < 0 ? '' : key.slice(i + 1), rng(seedOf(key) + idx * 7919));
}
const cache = new Map();
const mk = (data, sr) => { const b = new AudioBuffer({ length: data.length, sampleRate: sr, numberOfChannels: 1 }); b.copyToChannel(data, 0); return b; };
const seedOf = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
const listOf = key => { let l = cache.get(key); if (!l) cache.set(key, l = []); return l; };
// at least n takes of key (made here and now if the worker hasn't got to them)
function takes(key, n) {
  const list = listOf(key);
  while (list.length < n) list.push(mk(makeData(key, list.length), rateOf(key)));
  return list;
}
const AUTO_TAKES = 6, TAKES = 4;
const bodyTakes = k => takes('b:' + k, 1), mechTakes = m => takes('m:' + m, 1), casTakes = c => takes('c:' + c, 1);
const tailTakes = (s, big) => takes('t:' + s + (big ? ':big' : ''), 2), boomTakes = k => takes('x:' + k, 1), debTakes = k => takes('d:' + k, 1);
export function setRate(sr) { if (!cache.size) SR = sr; }

const inWorker = typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope;
if (inWorker) self.onmessage = e => { const { key, idx, sr } = e.data; SR = sr; const d = makeData(key, idx); self.postMessage({ key, idx, d }, [d.buffer]); };
let worker = null, noWorker = false;
const asked = new Map(), queue = [];
let pumping = false, warmed = false;
function arrived(key, idx, d) { const list = listOf(key); if (list.length === idx) list.push(mk(d, rateOf(key))); }
function getWorker() {
  if (worker || noWorker) return worker;
  try {
    worker = new Worker(new URL(import.meta.url), { type: 'module' });
    worker.onmessage = e => arrived(e.data.key, e.data.idx, e.data.d);
    worker.onerror = () => { noWorker = true; worker = null; for (const [key, n] of asked) for (let i = listOf(key).length; i < n; i++) queue.push([key, i]); pump(); };
  } catch { noWorker = true; worker = null; }
  return worker;
}
// no worker: one take every few frames on the main thread
function pump() {
  if (pumping) return;
  pumping = true;
  const next = () => { const j = queue.shift(); if (!j) { pumping = false; return; } if (listOf(j[0]).length === j[1]) arrived(j[0], j[1], makeData(j[0], j[1])); setTimeout(next, 20); };
  setTimeout(next, 30);
}
function want(key, n, first = false) {
  const from = Math.max(asked.get(key) ?? 0, listOf(key).length);
  if (from >= n) return;
  asked.set(key, n);
  const jobs = []; for (let i = from; i < n; i++) jobs.push([key, i]);
  const w = getWorker();
  if (w) for (const [k, i] of jobs) w.postMessage({ key: k, idx: i, sr: SR });
  else { first ? queue.unshift(...jobs) : queue.push(...jobs); pump(); }
}
// Get everything made in the background. Called again when the map changes: that space's
// echoes are asked for first.
export function warm(sr, space = 'room') {
  setRate(sr);
  want('t:' + space, 4, true); want('t:' + space + ':big', 4, true);
  if (warmed) return;
  warmed = true;
  const first = ['pistol', 'rifle', 'smg', 'shotgun', 'revolver'], rest = Object.keys(GUN).filter(k => !first.includes(k));
  for (const k of [...first, ...rest]) want('b:' + k, GUN[k].auto ? AUTO_TAKES : TAKES);
  for (const m of ['slide', 'slideHeavy', 'auto', 'cyl', 'pump', 'bolt', 'lever', 'tube']) want('m:' + m, 3);
  for (const c of ['brass', 'brassBig', 'brassRifle', 'hull']) want('c:' + c, 3);
  for (const k of Object.keys(BOOM)) want('x:' + k, 3);
  for (const k of ['dirt', 'metal', 'mixed']) want('d:' + k, 3);
  want('spin', 1); want('roar', 1);
}
export const ready = () => [...cache.values()].reduce((n, l) => n + l.length, 0);
export const bytes = () => [...cache.values()].flat().reduce((n, b) => n + b.length * 4, 0);
// everything at once (test renders)
export function buildAll(sr) {
  setRate(sr);
  for (const k of Object.keys(GUN)) takes('b:' + k, GUN[k].auto ? AUTO_TAKES : TAKES);
  for (const s of Object.keys(SPACE)) { takes('t:' + s, 4); takes('t:' + s + ':big', 4); }
  for (const k of Object.keys(BOOM)) takes('x:' + k, 3);
  for (const k of ['dirt', 'metal', 'mixed']) takes('d:' + k, 3);
  for (const k of ['slide', 'slideHeavy', 'auto', 'cyl', 'pump', 'bolt', 'lever', 'tube']) takes('m:' + k, 3);
  for (const k of ['brass', 'brassBig', 'brassRifle', 'hull']) takes('c:' + k, 3);
}
// how long building one of each takes (ms), to judge the load on a headset
export function timeAll(sr) {
  setRate(sr); const t = {}, T = (k, f) => { const a = performance.now(); f(); t[k] = +(performance.now() - a).toFixed(1); };
  for (const k of Object.keys(GUN)) T('body:' + k, () => gunBody(GUN[k], rng(1)));
  for (const s of Object.keys(SPACE)) { T('tail:' + s, () => tailBuf(s, rng(1))); T('tailBig:' + s, () => tailBuf(s, rng(1), true)); }
  for (const k of Object.keys(BOOM)) T('boom:' + k, () => boomBody(BOOM[k], rng(1)));
  T('debris', () => debrisBuf('mixed', rng(1))); T('spin', () => spinBuf(rng(1))); T('roar', () => roarBuf(rng(1)));
  return t;
}
// A close explosion: your ears shut down for a moment (a low-pass on everything, deeper and
// longer the closer it was), then come back. lp: a BiquadFilterNode on the master.
const EAR = { until: 0, amt: 0 };
export function ear(ac, lp, dist, when = ac.currentTime) {
  if (!lp || dist > 14) return;
  const a = Math.pow(1 - dist / 14, 1.5);
  if (when < EAR.until && a <= EAR.amt) return;
  const hold = 0.2 + 0.5 * a, back = 0.7 + 0.6 * a, f = 20000 * Math.pow(420 / 20000, a), p = lp.frequency, t0 = when + 0.03 + dist / 343;
  EAR.amt = a; EAR.until = t0 + hold + back * 0.5;
  p.cancelScheduledValues(when); p.setValueAtTime(Math.max(400, Math.min(20000, p.value || 20000)), when);
  p.exponentialRampToValueAtTime(f, t0 + 0.05); p.setValueAtTime(f, t0 + hold); p.exponentialRampToValueAtTime(20000, t0 + hold + back);
}

// ---------------------------------------------------------------- playing them
const pick = (list, avoid) => { let b = list[Math.floor(Math.random() * list.length)]; if (b === avoid && list.length > 1) b = list[(list.indexOf(b) + 1) % list.length]; return b; };
const lastBody = {}, lastTail = {}, lastMech = {};
function src(ac, buf, dest, when, gain, rate = 1) {
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = buf; s.playbackRate.value = rate; g.gain.value = gain;
  s.connect(g).connect(dest); s.start(Math.max(ac.currentTime, when));
  return s;
}
// distance: quieter, duller, later, and the echo matters more than the bang
function place(ac, out, dist, pan, when, cutFar = 1200, ref = 0.12) {
  const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan || 0)); p.connect(out);
  let into = p;
  if (dist > 2) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = Math.max(cutFar, 19000 / (1 + dist / 9)); f.connect(p); into = f; }
  return { into, g: 1 / (1 + Math.max(0, dist - 1) * ref), at: when + Math.min(0.3, dist / 343) };
}
function tails(ac, out, space, big, when, gain, rate) {
  const list = tailTakes(space, big), key = space + big;
  const a = pick(list, lastTail[key]), b = pick(list, a); lastTail[key] = b;
  for (const [buf, pan] of [[a, -0.75], [b, 0.75]]) {
    const p = ac.createStereoPanner(); p.pan.value = pan; p.connect(out);
    src(ac, buf, p, when, gain * (SPACE[space] ?? SPACE.room).g, rate * (0.98 + Math.random() * 0.04));
  }
}
// The gun bus: a gentle limiter so bursts never clip and the music and voices keep their room
export function makeBus(ac, dest) {
  const inp = ac.createGain(), lim = ac.createDynamicsCompressor();
  inp.gain.value = 0.9;
  lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.001; lim.release.value = 0.14;
  inp.connect(lim).connect(dest);
  return inp;
}
const lastAuto = {};
// one shot. o: { when, dist (m, 0 = in your hands), pan, space, vol, casing (bool: play the
// brass here; the game lets the visible brass make its own sound), mech (bool) }
export function shot(ac, out, kind, o = {}) {
  const k = gunKey(kind), P = GUN[k], now = ac.currentTime, when = o.when ?? now, dist = o.dist ?? 0;
  const { into, g, at } = place(ac, out, dist, o.pan, when);
  const jit = P.auto ? 0.03 : 0.02, vol = (o.vol ?? 1) * P.vol * g * (0.89 + Math.random() * 0.22);
  const body = pick(bodyTakes(k), lastBody[k]); lastBody[k] = body;
  src(ac, body, into, at, vol, 1 + (Math.random() * 2 - 1) * jit);
  // full-auto: the echoes and action still sound every round, but no more than they can
  const la = lastAuto[k] ?? -1, close = P.auto && when - la < 0.085;
  if (!close) lastAuto[k] = when;
  const near = Math.max(0, 1 - dist / 7);
  if (P.mech && o.mech !== false && near > 0 && (!close || P.mech === 'auto')) {
    const m = pick(mechTakes(P.mech), lastMech[P.mech]); lastMech[P.mech] = m;
    src(ac, m, into, at + P.mechAt + (P.auto ? 0 : (Math.random() - 0.5) * 0.016), 0.22 * (o.vol ?? 1) * near * (P.auto ? 0.6 : 1), 0.97 + Math.random() * 0.06);
  }
  if (P.cas && o.casing && near > 0 && !close) src(ac, pick(casTakes(P.cas)), into, at + (P.casAt ?? 0.38) + Math.random() * 0.12, 0.09 * near * (o.vol ?? 1), 0.95 + Math.random() * 0.1);
  if (!close) {
    // indoors the slap is right there; far away the echo is most of what you hear
    const big = P.tail >= 0.95, tg = P.tail * (o.vol ?? 1) * (P.auto && when - la < 0.2 ? 0.75 : 1) / (1 + dist * 0.03) * (o.space === 'open' ? 1.1 : o.space === 'room' ? 0.8 : 0.95);
    tails(ac, out, o.space ?? 'room', big, at + dist / 343 * 0.3, tg * P.vol, P.trate ?? 1);
  }
}
// brass/hull landing somewhere (the visible cases call this on their first bounce)
export function brass(ac, out, kind, o = {}) {
  const c = kind === 'hull' ? 'hull' : kind === 'brassBig' || kind === 'brassRifle' ? kind : 'brass';
  const { into, g, at } = place(ac, out, o.dist ?? 0, o.pan, o.when ?? ac.currentTime, 2000, 0.4);
  src(ac, pick(casTakes(c)), into, at, 0.11 * g * (o.vol ?? 1), 0.92 + Math.random() * 0.16);
}
// an explosion. o: { when, dist, pan, space, kind: grenade|barrel|rocket, vol }
export function boom(ac, out, o = {}) {
  const k = BOOM[o.kind] ? o.kind : 'grenade', P = BOOM[k], dist = o.dist ?? 0, when = o.when ?? ac.currentTime;
  const { into, g, at } = place(ac, out, dist, o.pan, when, 700, 0.07);
  const v = (o.vol ?? 1) * P.vol;
  src(ac, pick(boomTakes(k)), into, at, v * g * (0.9 + Math.random() * 0.2), 0.95 + Math.random() * 0.1);
  src(ac, pick(debTakes(P.deb)), into, at + 0.05 + Math.random() * 0.1, v * 0.26 / (1 + dist * 0.12), 0.94 + Math.random() * 0.12);
  tails(ac, out, o.space ?? 'room', true, at + dist / 343 * 0.3, v * (o.space === 'open' ? 0.95 : 0.75) / (1 + dist * 0.02), 0.95 + Math.random() * 0.08);
}
// The minigun's barrels and roar. set(spin 0..1) every frame it's held; fire() each round.
// Fades itself out if nobody calls set() for a moment (dropped, holstered, map changed).
export function spinner(ac, out, auto = true) {
  const spinB = takes('spin', 1)[0], roarB = takes('roar', 1)[0];
  const sg = ac.createGain(), rg = ac.createGain(); sg.gain.value = 0; rg.gain.value = 0;
  sg.connect(out); rg.connect(out);
  const s = ac.createBufferSource(); s.buffer = spinB; s.loop = true; s.playbackRate.value = 0.2; s.connect(sg); s.start();
  const r = ac.createBufferSource(); r.buffer = roarB; r.loop = true; r.connect(rg); r.start();
  let alive = true, idle = null, lastFire = -1;
  const stop = () => { if (!alive) return; alive = false; const t = ac.currentTime; sg.gain.setTargetAtTime(0, t, 0.08); rg.gain.setTargetAtTime(0, t, 0.03); setTimeout(() => { try { s.stop(); r.stop(); } catch { } sg.disconnect(); rg.disconnect(); }, 600); };
  return {
    get alive() { return alive; },
    set(level) {
      if (!alive) return;
      const t = ac.currentTime;
      s.playbackRate.setTargetAtTime(0.25 + 0.75 * level, t, 0.05);
      sg.gain.setTargetAtTime(0.32 * level ** 1.3, t, 0.05);
      if (t - lastFire > 0.07) rg.gain.setTargetAtTime(0, t, 0.025);
      if (auto) { clearTimeout(idle); idle = setTimeout(stop, 250); }
    },
    fire(vol = 1) { if (!alive) return; lastFire = ac.currentTime; rg.gain.setTargetAtTime(0.55 * vol, lastFire, 0.008); },
    stop,
  };
}
