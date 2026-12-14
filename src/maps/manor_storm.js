// The storm over the manor: everything here is made in code. A painted night sky that follows
// your head (black cloud, the last deep blue of dusk low in the west, mountain ridges all round),
// lightning that lights the whole valley for a moment (with a bolt you can see when it's close), the
// rain itself (manor_rain.js: streaks, splashes, drips, wet ground, wet glass), and the sound of it all:
// a heavy downpour built only from noise (the open hiss and patter, puddles, a low roar; drips and
// pouring gutters at the portico; drumming on the roof and taps on the glass indoors), wind in gusts,
// and thunder that comes after the flash (a crack if it's close, then a long rolling rumble).
//
//   const st = new Storm({ group, roofs, E, F0, terr, lights, puddles, edges, pours, sound });
//   st._audio(ac, out);   st.update(dt, { head, yaw, inside, port, pix })
//   st.flash -> 0..1 (how lit the world is by lightning right now)
import * as THREE from '../../vendor/three.module.js';
import { noise2, fbm, rng } from '../props.js?v=63';
import { RainFX } from './manor_rain.js?v=63';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ------------------------------------------------------------------ the sky
function skyCanvas(seed = 9) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const m = document.createElement('canvas'); m.width = W / 2; m.height = H / 2;
  const g = c.getContext('2d', { willReadFrequently: true }), gm = m.getContext('2d', { willReadFrequently: true }), n = noise2(seed), r = rng(seed);
  const im = g.getImageData(0, 0, W, H), D = im.data, mim = gm.getImageData(0, 0, W / 2, H / 2), M = mim.data;
  // the ridge lines round the horizon: three layers, nearer ones darker and higher
  const ridge = (ph, k) => { const u = ph / TAU; let h = 0; for (let o = 0; o < 5; o++) h += Math.abs(fbm(((u * (1 + o * 0.37) + k * 0.31) % 1 + 1) % 1, 0.5 + k * 0.1, 6 << Math.min(o, 2), 3, n) - 0.5) * (0.5 / (o + 1)); return h; };
  const RID = [0, 1, 2].map(k => Array.from({ length: W }, (_, x) => { const ph = x / W * TAU; return [0.035, 0.065, 0.1][k] * (0.35 + ridge(ph, k) * 3.2) + (k === 2 ? 0.012 * Math.sin(ph * 3 + 1) : 0); }));
  const west = 1.05 * PI;   // where the last of the dusk is (azimuth on the canvas)
  for (let y = 0; y < H; y++) {
    const th = y / H * PI, ey = Math.cos(th);
    for (let x = 0; x < W; x++) {
      const ph = x / W * TAU, i = (y * W + x) * 4;
      const dusk = Math.pow(Math.max(0, Math.cos(ph - west)), 2.2);
      let col, mk = 0;
      if (ey < 0) col = [4, 5, 8];
      else {
        const f = Math.pow(ey, 0.45);
        const hor = [16 + dusk * 14, 22 + dusk * 10, 44 + dusk * 30];   // a deep blue band, a little purple in the west
        col = hor.map((v, q) => v + ([5, 6, 10][q] - v) * f);
        // heavy cloud: dark, lumpy, lighter where it's thin; the dusk shows through low in the west
        const k2 = 1 / Math.max(0.05, ey), u = -Math.cos(ph) * Math.sqrt(1 - ey * ey) * k2 * 0.07 + 3.3, v = Math.sin(ph) * Math.sqrt(1 - ey * ey) * k2 * 0.07 + 1.9;
        const cl = fbm(((u % 1) + 1) % 1, ((v % 1) + 1) % 1, 4, 5, n), cl2 = fbm(((u * 2.3 % 1) + 1) % 1, ((v * 2.3 % 1) + 1) % 1, 4, 4, n);
        const dens = clamp((cl * 0.8 + cl2 * 0.35 - 0.38) * 2.6, 0, 1) * Math.min(1, ey * 6 + 0.3);
        const under = [10 + dusk * 8, 12 + dusk * 6, 20 + dusk * 10], top = [26, 29, 38];
        const cc = under.map((v2, q) => v2 + (top[q] - v2) * clamp((cl2 - 0.45) * 2, 0, 1) * 0.6);
        col = col.map((v2, q) => v2 + (cc[q] - v2) * dens * (1 - dusk * Math.max(0, 0.25 - ey) * 3));
        mk = 0.35 + dens * 0.65;
        // the mountains, in front of it all
        for (let k = 2; k >= 0; k--) if (ey < RID[k][x]) { col = [[11, 13, 20], [7, 8, 13], [3, 4, 6]][k]; mk = [0.12, 0.05, 0.0][k]; }
      }
      D[i] = col[0]; D[i + 1] = col[1]; D[i + 2] = col[2]; D[i + 3] = 255;
      if (!(x & 1) && !(y & 1)) { const j = ((y >> 1) * (W >> 1) + (x >> 1)) * 4; M[j] = M[j + 1] = M[j + 2] = mk * 255; M[j + 3] = 255; }
    }
  }
  g.putImageData(im, 0, 0); gm.putImageData(mim, 0, 0);
  // a few lit windows far off in the valley (farms), on the nearest ridge's foot
  for (let i = 0; i < 9; i++) { const x = r() * W, y = H / 2 - 2 - r() * 6; g.fillStyle = `rgba(255,${180 + r() * 40 | 0},110,${0.35 + r() * 0.4})`; g.fillRect(x, y, 1.2, 1); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mtex = new THREE.CanvasTexture(m);
  return { tex, mtex };
}
const SKY_VS = `varying vec2 vUv; varying vec3 vDir; void main(){ vUv = uv; vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FS = `uniform sampler2D map; uniform sampler2D mask; uniform float uFlash; uniform vec3 uFlashDir; varying vec2 vUv; varying vec3 vDir;
void main(){
  vec3 c = texture2D(map, vUv).rgb; float m = texture2D(mask, vUv).r;
  float near = pow(max(0.0, dot(normalize(vDir), uFlashDir)), 3.0);
  c += uFlash * m * vec3(0.5, 0.56, 0.75) * (0.25 + 1.2 * near);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

// ------------------------------------------------------------------ the sounds
// Everything here is noise: no oscillators, no ringing filters, nothing with a pitch (lowpass and
// highpass filters are set flat, Q -3 dB; the only bandpass is wide). Real heavy rain is a dense wash of
// broadband noise rolling off at the top, made of thousands of tiny impacts, with a low roar under it,
// and that's how it's built: pink and brown noise beds plus loops of thousands of little noise bursts.
const BUFS = new WeakMap();
function loopFade(d, sr) { const f = Math.floor(sr * 0.08), n = d.length; for (let i = 0; i < f; i++) { const k = i / f; d[n - f + i] = d[n - f + i] * (1 - k) + d[i] * k; } }
// stereo pink (Paul Kellet's filter) or brown noise, the two sides independent
function bedBuf(ac, secs, seed, kind) {
  const sr = ac.sampleRate, n = Math.floor(sr * secs), b = ac.createBuffer(2, n, sr), r = rng(seed);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, br = 0;
    for (let i = 0; i < n; i++) {
      const w = r() * 2 - 1;
      if (kind === 'brown') { br = (br + w * 0.02) * 0.996; d[i] = br * 3.2; }
      else { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
    }
    loopFade(d, sr);
  }
  return b;
}
// a loop of thousands of tiny impacts: each a burst of noise that dies in a few milliseconds, through a
// random one- or two-pole lowpass (real poles: no resonance, so no pitch), sizes on a power law (lots of
// small ones, a few big), each placed somewhere left to right. o: rate /s, dec [s], lp [coef], pow, amp, hp
function impactBuf(ac, secs, seed, o, into = null) {
  const sr = ac.sampleRate, n = Math.floor(sr * secs), b = into ?? ac.createBuffer(2, n, sr), r = rng(seed), L = b.getChannelData(0), R = b.getChannelData(1);
  const total = Math.floor(o.rate * secs), k48 = 48000 / sr;
  for (let k = 0; k < total; k++) {
    const at = Math.floor(r() * n), dec = (o.dec[0] + (o.dec[1] - o.dec[0]) * r() ** 2) * sr, len = Math.min(Math.floor(dec * 5), 6000);
    const amp = (o.amp ?? 1) * Math.pow(r(), o.pow ?? 3), cf = Math.min(1, (o.lp[0] + (o.lp[1] - o.lp[0]) * r()) * k48), pan = 0.5 + (r() - 0.5) * (o.width ?? 1);
    const gl = Math.cos(pan * PI / 2) * amp, gr = Math.sin(pan * PI / 2) * amp, hp = o.hp ?? 0;
    let y = 0, y2 = 0, prev = 0;
    for (let i = 0; i < len; i++) {
      const w = r() * 2 - 1, e = Math.exp(-i / dec) * (i < 6 ? (i + 1) / 6 : 1);
      y += (w - y) * cf; y2 += (y - y2) * cf;
      let s = o.two ? y2 * 1.8 : y; if (hp) { const h = s - prev; prev = s; s = s * (1 - hp) + h * hp * 2; }
      const j = at + i < n ? at + i : at + i - n; L[j] += s * e * gl; R[j] += s * e * gr;
    }
  }
  if (!into) { loopFade(L, sr); loopFade(R, sr); }
  return b;
}
// to a set loudness, with the rare huge drop rounded off (soft knee at 'crest' x the RMS) so the
// rain never trips the effects limiter and ducks the game
function normBuf(b, rms = 0.25, crest = 4) {
  const scale = () => { let s = 0, c = 0; for (let ch = 0; ch < b.numberOfChannels; ch++) for (const v of b.getChannelData(ch)) { s += v * v; c++; } return rms / Math.sqrt(s / c || 1e-9); };
  for (let pass = 0; pass < 2; pass++) {
    const k = scale(), T = rms * crest;
    for (let ch = 0; ch < b.numberOfChannels; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < d.length; i++) { const v = d[i] * k, a = Math.abs(v); d[i] = a > T ? Math.sign(v) * (T + (a - T) / (1 + (a - T) / (T * 0.5))) : v; } }
  }
  const k = scale(); for (let ch = 0; ch < b.numberOfChannels; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] *= k; }
  return b;
}
// thunder: for a close strike a ripping crack first, then the long rumble: each part of the bolt's
// sound arriving one after another (the rolls), a deep layer and a lower-mid grumble that still comes
// through small headphones; the further off, the slower it swells and the duller it is.
function thunderBuf(ac, dist, seed) {
  const sr = 22050, close = clamp(1 - dist / 1800, 0, 1), len = clamp(5.5 + dist / 600, 6, 12), n = Math.floor(sr * len), r = rng(seed);
  const b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), lowA = new Float32Array(n), midA = new Float32Array(n);
  const rolls = Array.from({ length: 5 + (r() * 6 | 0) }, (_, i) => [i === 0 ? 0.05 + r() * 0.3 : (0.1 + r() * 0.75) * len * 0.75, 0.3 + r() * 1.3, 0.3 + r() * 0.7]);
  const att = 0.04 + (1 - close) * 0.9, lo = 0.045, mid = 0.07 + close * 0.14;
  let l1 = 0, l2 = 0, m1 = 0, m2 = 0, am = 0.6, amS = 0.6, amT = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, w = r() * 2 - 1;
    let env = Math.min(1, t / att) * 0.5;
    for (const [at, wd, a] of rolls) { const x = (t - at) / wd; env += a * (x < 0 ? Math.exp(-x * x * 4) : Math.exp(-x * 0.9)); }
    env *= Math.exp(-t / (len * 0.32)) * Math.min(1, (len - t) / 0.5);
    l1 += (w - l1) * lo; l2 += (l1 - l2) * lo;
    m1 += (w - m1) * mid; m2 += (m1 - m2) * mid;
    if (--amT <= 0) { amT = sr * (0.04 + r() * 0.16) | 0; am = 0.25 + r() * 0.75; }
    amS += (am - amS) * 0.0015;
    lowA[i] = l2 * env; midA[i] = m2 * env * amS;
  }
  const rmsOf = a => { let s = 0; for (const v of a) s += v * v; return Math.sqrt(s / a.length) || 1e-9; };
  const kl = 1 / rmsOf(lowA), km = (0.55 + close * 0.35) / rmsOf(midA);
  for (let i = 0; i < n; i++) d[i] = lowA[i] * kl + midA[i] * km;
  if (close > 0.15) {   // the crack: a quick rip of sharp bursts
    const k = 6 + (close * 16 | 0), span = 0.08 + close * 0.35;
    for (let q = 0; q < k; q++) {
      const at = Math.floor((q === 0 ? 0 : r() ** 1.5 * span) * sr), dec = (0.004 + r() * 0.03) * sr, a = (q === 0 ? 1 : 0.3 + r() * 0.7) * close * 5.5, cf = 0.3 + r() * 0.5;
      let y = 0, p = 0;
      for (let i = 0; i < dec * 5 && at + i < n; i++) { const w = r() * 2 - 1; y += (w - y) * cf; const s = y - p * 0.6; p = y; d[at + i] += s * a * Math.exp(-i / dec); }
    }
  }
  let pk = 1e-6; for (const v of d) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < n; i++) d[i] /= pk;
  return b;
}
function makeBufs(ac) {
  return {
    pink: bedBuf(ac, 7.3, 11, 'pink'), pink2: bedBuf(ac, 6.1, 13, 'pink'), brown: bedBuf(ac, 6.7, 12, 'brown'),
    // out in it: the hiss of thousands of drops on mud and gravel round you
    patter: normBuf(impactBuf(ac, 5.3, 21, { rate: 2600, dec: [0.0004, 0.004], lp: [0.25, 0.95], pow: 3, hp: 0.3 })),
    // the splashes in the puddles near you: bigger, softer, wetter
    puddle: normBuf(impactBuf(ac, 4.7, 22, { rate: 70, dec: [0.004, 0.03], lp: [0.08, 0.35], pow: 1.6, two: true }, impactBuf(ac, 4.7, 23, { rate: 900, dec: [0.0008, 0.006], lp: [0.15, 0.6], pow: 2.5 }))),
    // big drips off the portico's edge onto the stone and the steps, and the small ones between
    drips: normBuf(impactBuf(ac, 4.1, 24, { rate: 16, dec: [0.006, 0.045], lp: [0.12, 0.45], pow: 1.2, two: true, width: 0.6 }, impactBuf(ac, 4.1, 25, { rate: 120, dec: [0.001, 0.008], lp: [0.2, 0.7], pow: 2, width: 0.6 }))),
    // water pouring off a gutter: a dense, bubbling run of soft bursts
    pour: normBuf(impactBuf(ac, 3.7, 26, { rate: 520, dec: [0.004, 0.03], lp: [0.04, 0.22], pow: 1.3, two: true, width: 0.3 })),
    // indoors: the drumming on the roof (dull and close), the taps on the window glass (sharp, light)
    roof: normBuf(impactBuf(ac, 5.9, 27, { rate: 1900, dec: [0.002, 0.012], lp: [0.03, 0.16], pow: 2.6, two: true })),
    glass: normBuf(impactBuf(ac, 4.3, 28, { rate: 650, dec: [0.0005, 0.003], lp: [0.4, 0.95], pow: 3, hp: 0.6 })),
    thunder: [500, 1300, 2500, 4200].map((d, i) => [d, thunderBuf(ac, d, 101 + i * 17)]),
  };
}
// The sounds take most of a second to make, so they're made off the main thread, in a worker built from
// the same functions (with a stand-in for the audio context that just hands out arrays), and the rain
// fades in when they're ready. (If a worker can't be made, they're made here.)
const PENDING = new WeakMap();
function soundBufs(ac) {
  let P = PENDING.get(ac); if (P) return P;
  P = new Promise(res => {
    const done = B => { BUFS.set(ac, B); res(B); };
    const local = () => done(makeBufs(ac));
    let w = null;
    try {
      const src = `const PI = Math.PI, TAU = PI * 2; const clamp = ${clamp}; ${rng}
${loopFade}
${bedBuf}
${impactBuf}
${normBuf}
${thunderBuf}
${makeBufs}
const fake = sr => ({ sampleRate: sr, createBuffer: (ch, n, r) => { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { numberOfChannels: ch, sampleRate: r, length: n, getChannelData: c => d[c], d }; } });
onmessage = e => { const B = makeBufs(fake(e.data)), out = {}, tr = [], pack = b => { tr.push(...b.d.map(a => a.buffer)); return { sr: b.sampleRate, d: b.d }; };
  for (const [k, v] of Object.entries(B)) out[k] = k === 'thunder' ? v.map(([dd, b]) => [dd, pack(b)]) : pack(v);
  postMessage(out, tr); };`;
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      w = new Worker(url); URL.revokeObjectURL(url);
    } catch { w = null; }
    if (!w) { local(); return; }
    const unpack = p => { const b = ac.createBuffer(p.d.length, p.d[0].length, p.sr); p.d.forEach((a, c) => b.copyToChannel(a, c)); return b; };
    w.onmessage = e => { const B = {}; for (const [k, v] of Object.entries(e.data)) B[k] = k === 'thunder' ? v.map(([dd, p]) => [dd, unpack(p)]) : unpack(v); w.terminate(); done(B); };
    w.onerror = e => { e.preventDefault?.(); w.terminate(); local(); };
    w.postMessage(ac.sampleRate);
  });
  PENDING.set(ac, P);
  return P;
}
// the rain as you hear it, changing with where you stand: out in the open, under the portico, indoors
//   o: { windows: [[x,y,z]], pours: [[x,z,yTop,yBot]], drips: [[x0,z0,x1,z1,y]], puddles: [[x,z,rx,rz]], F0, top }
export class RainSound {
  constructor(ac, out, o = {}) {
    this.ac = ac; this.o = o; this.srcs = [];
    const m = this.master = ac.createGain(); m.gain.value = 0; m.connect(out);
    const B = new Proxy({}, { get: (_, k) => k }), names = [];   // (the loops are wired now, and get their sounds when they're made)
    const src = name => { const s = ac.createBufferSource(); s.loop = true; this.srcs.push(s); names.push(name); return s; };
    const flt = (type, f, q) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q ?? -3; return x; };
    const gain = (v = 0) => { const g = ac.createGain(); g.gain.value = v; return g; };
    // OUT IN IT: the downpour all round (pink noise, band-limited), the patter near you, the puddles, the roar
    const bed = src(B.pink);
    this.bedLP = flt('lowpass', 8000); this.gBed = gain();
    bed.connect(flt('highpass', 140)).connect(this.bedLP).connect(this.gBed).connect(m);
    this.gPat = gain(); src(B.patter).connect(flt('highpass', 300)).connect(flt('lowpass', 11000)).connect(this.gPat).connect(m);
    this.gPud = gain(); src(B.puddle).connect(this.gPud).connect(m);
    this.gRum = gain(); src(B.brown).connect(flt('lowpass', 240)).connect(this.gRum).connect(m);
    // UNDER THE PORTICO: drips off its edge, the gutters pouring (both placed left/right)
    this.pDrip = ac.createStereoPanner(); this.gDrip = gain(); src(B.drips).connect(this.gDrip).connect(this.pDrip).connect(m);
    this.pPour = ac.createStereoPanner(); this.gPour = gain(); src(B.pour).connect(flt('lowpass', 3200)).connect(this.gPour).connect(this.pPour).connect(m);
    // INDOORS: the roof drumming, the downpour dulled by the walls, the taps on the nearest window
    this.gRoof = gain(); src(B.roof).connect(flt('lowpass', 1300)).connect(this.gRoof).connect(m);
    this.gInBed = gain(); bed.connect(flt('lowpass', 380)).connect(this.gInBed).connect(m);
    this.pGlass = ac.createStereoPanner(); this.gGlass = gain(); src(B.glass).connect(flt('highpass', 1000)).connect(flt('lowpass', 9000)).connect(this.gGlass).connect(this.pGlass).connect(m);
    // the wind, in gusts: noise through a wide band that wanders (Q 0.5: a rush, never a whistle)
    this.wBP = flt('bandpass', 420, 0.5); this.wLP = flt('lowpass', 1800); this.gWind = gain();
    src(B.pink2).connect(this.wBP).connect(this.wLP).connect(this.gWind).connect(m);
    // thunder goes through its own filter (indoors it loses its top)
    this.tLP = flt('lowpass', 9000); this.tG = gain(1); this.tLP.connect(this.tG).connect(m);
    soundBufs(ac).then(B => { if (this.dead) return; const t0 = ac.currentTime; this.srcs.forEach((s, i) => { s.buffer = B[names[i]]; s.start(t0, (i * 1.37) % 3); }); this.ready = true; });
    this.inside = 0;
  }
  // nearest of a list by f(item) -> [distance, item]
  static near(list, f) { let best = 1e9, bp = null; for (const p of list ?? []) { const d = f(p); if (d < best) { best = d; bp = p; } } return [best, bp]; }
  update(dt, o) {
    const T = this.ac.currentTime, h = o.head, mv = o.master ?? 1, gu = o.gust ?? 0.3, yaw = o.yaw ?? 0, O = this.o;
    const ins = this.inside += ((o.inside ?? 0) - this.inside) * Math.min(1, dt * 3), out = 1 - ins, port = o.port ?? 0;
    const pan = (x, z) => { const dx = x - h.x, dz = z - h.z, l = Math.hypot(dx, dz) || 1; return clamp((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / l, -1, 1) * 0.75; };
    const segD = (s, y) => { const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1, t = clamp(((h.x - s[0]) * dx + (h.z - s[1]) * dz) / l2, 0, 1), px = s[0] + dx * t, pz = s[1] + dz * t; return [Math.hypot(px - h.x, y - h.y, pz - h.z), px, pz]; };
    const [dWin, wp] = RainSound.near(O.windows, p => Math.hypot(p[0] - h.x, p[1] - h.y, p[2] - h.z));
    const [dPud] = RainSound.near(O.puddles, p => Math.max(0, Math.hypot(p[0] - h.x, p[1] - h.z) - Math.max(p[2], p[3])));
    const [dPour, pp] = RainSound.near(O.pours, p => Math.hypot(p[0] - h.x, p[3] + 1.2 - h.y, p[1] - h.z));
    let dDrip = 1e9, dpx = 0, dpz = 0; for (const s of O.drips ?? []) { const [d, px, pz] = segD(s, s[4] + 1.5); if (d < dDrip) { dDrip = d; dpx = px; dpz = pz; } }
    const set = (g, v, tc = 0.12) => g.gain.setTargetAtTime(v * mv, T, tc);
    // out in it (less of the open downpour under the portico's roof)
    const open = out * (1 - port * 0.55);
    set(this.gBed, (0.34 + gu * 0.1) * (0.12 + 0.88 * open));
    set(this.gPat, (0.30 + gu * 0.08) * open);
    set(this.gPud, 0.26 * open / (1 + (dPud / 2.0) ** 2));
    set(this.gRum, (0.15 + gu * 0.07) * (1 - ins * 0.6));
    this.bedLP.frequency.setTargetAtTime(6000 + gu * 4000, T, 0.5);
    // the portico's drips and the pouring gutters
    set(this.gDrip, 0.3 / (1 + (dDrip / 1.8) ** 2) * (1 - ins * 0.85));
    set(this.gPour, 0.3 / (1 + (dPour / 2.4) ** 2) * (1 - ins * 0.85));
    this.pDrip.pan.setTargetAtTime(dDrip < 1e8 ? pan(dpx, dpz) * clamp(dDrip / 2, 0, 1) : 0, T, 0.1);
    if (pp) this.pPour.pan.setTargetAtTime(pan(pp[0], pp[1]), T, 0.1);
    // indoors: louder up near the roof and by the windows, quiet deep in the house
    const F0 = O.F0 ?? 0, up = clamp((h.y - 1.5 - F0) / ((O.top ?? 15) - F0), 0, 1), winK = 1 / (1 + (dWin / 2.0) ** 2), deep = clamp((dWin - 2.5) / 6, 0, 1);
    set(this.gRoof, ins * (0.16 + 0.34 * up ** 1.3) * (1 - 0.6 * deep) * (0.85 + gu * 0.3));
    set(this.gInBed, ins * (0.08 + 0.3 * winK) * (1 - 0.65 * deep));
    set(this.gGlass, (ins * 0.4 + out * 0.1) * winK);
    if (wp) this.pGlass.pan.setTargetAtTime(pan(wp[0], wp[2]), T, 0.1);
    // the wind
    set(this.gWind, (0.03 + gu * 0.16) * (1 - ins * 0.8), 0.3);
    this.wBP.frequency.setTargetAtTime(260 + gu * 480, T, 0.6);
    this.wLP.frequency.setTargetAtTime(ins > 0.5 ? 450 : 2200, T, 0.3);
    this.tLP.frequency.setTargetAtTime(ins > 0.5 ? 420 : 9000, T, 0.2);
    this.tG.gain.setTargetAtTime((ins > 0.5 ? 0.8 : 1) * mv, T, 0.2);
  }
  thunder(d) {
    const ac = this.ac, B = BUFS.get(ac); if (!B) return;
    const [, buf] = B.thunder.reduce((a, b) => Math.abs(b[0] - d) < Math.abs(a[0] - d) ? b : a);
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = buf; s.playbackRate.value = 0.9 + Math.random() * 0.2;
    g.gain.value = clamp(1.35 - d / 4000, 0.3, 1.2) * 0.6;
    s.connect(g).connect(this.tLP); s.start();
  }
  stop() {
    this.dead = true;
    const m = this.master, s = this.srcs;
    try { m.gain.setTargetAtTime(0, this.ac.currentTime, 0.05); } catch { }
    setTimeout(() => { for (const x of s) try { x.stop(); } catch { } try { m.disconnect(); } catch { } }, 300);
  }
}

let CURRENT = null;
export class Storm {
  constructor(o) {
    CURRENT?.destroy(); CURRENT = this;
    this.o = o; this.t = 0; this.flash = 0; this.flashDir = new THREE.Vector3(0, 0.3, -1).normalize(); this.next = 3 + Math.random() * 4; this.strikes = []; this.pending = [];
    this.lastUpdate = performance.now(); this.muted = false; this.gust = 0.3; this.gustTo = 0.3; this.gustT = 0;
    const g = o.group;
    // sky
    const S = skyCanvas(o.seed ?? 9);
    this.skyU = { map: { value: S.tex }, mask: { value: S.mtex }, uFlash: { value: 0 }, uFlashDir: { value: this.flashDir } };
    const sky = this.sky = new THREE.Mesh(new THREE.SphereGeometry(48, 48, 24), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false }));
    sky.name = 'manor:sky'; sky.renderOrder = -10; sky.frustumCulled = false; sky.matrixAutoUpdate = false;
    const v = new THREE.Vector3();
    const follow = m => (rr, s, cam) => { v.setFromMatrixPosition(cam.matrixWorld); m.matrixWorld.makeTranslation(v.x, v.y, v.z); m.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, m.matrixWorld); };
    sky.onBeforeRender = follow(sky); g.add(sky);
    // the bolt: a jagged ribbon on the sky, shown for the flicker of a close strike (behind the house and the trees)
    this.boltMat = new THREE.MeshBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide });
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), this.boltMat); this.bolt.name = 'manor:bolt'; this.bolt.renderOrder = -8; this.bolt.frustumCulled = false; this.bolt.matrixAutoUpdate = false;
    this.bolt.onBeforeRender = follow(this.bolt); g.add(this.bolt);
    // the rain (manor_rain.js)
    this.rain = new RainFX({ group: g, roofs: o.roofs, E: o.E ?? 0, F0: o.F0, terr: o.terr, pit: o.pit, lights: o.lights, puddles: o.puddles, edges: o.edges, pours: o.pours });
    this.dog = setInterval(() => { if (performance.now() - this.lastUpdate > 700 && this.master) { this.master.gain.setTargetAtTime(0, this.ac.currentTime, 0.15); this.muted = true; } }, 250);
  }
  _audio(ac, out) {
    if (!ac || !out) return;
    this.snd?.stop();
    this.ac = ac; this.snd = new RainSound(ac, out, this.o.sound ?? {}); this.master = this.snd.master;
  }
  // a strike: d metres away, in direction az (radians round from -z)
  strike(d = 300 + Math.random() * 3500, az = Math.random() * TAU) {
    const el = 0.05 + Math.random() * 0.25;
    this.flashDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    // the flicker: a few return strokes over half a second
    const n = 2 + (Math.random() * 3 | 0), k = clamp(1.4 - d / 3000, 0.35, 1.3);
    let t = 0; const pulses = [];
    for (let i = 0; i < n; i++) { pulses.push([t, (i ? 0.5 + Math.random() * 0.5 : 1) * k, 0.05 + Math.random() * 0.05]); t += 0.06 + Math.random() * 0.14; }
    this.strikes.push({ t0: this.t, pulses, end: t + 0.3 });
    if (d < 2600) this._boltShape(az, d);
    if (this.ac) this.pending.push({ at: this.t + d / 343, d });
  }
  _boltShape(az, d) {
    const P = [], R = 44, w = clamp(0.32 - d / 12000, 0.1, 0.3);
    const sx = Math.sin(az), sz = -Math.cos(az), tx = Math.cos(az), tz = Math.sin(az);
    const seg = (pts, ww) => { for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]]; const A = [sx * R + tx * a[0], a[1], sz * R + tz * a[0]], B = [sx * R + tx * b[0], b[1], sz * R + tz * b[0]]; P.push(A[0] - tx * ww, A[1], A[2] - tz * ww, A[0] + tx * ww, A[1], A[2] + tz * ww, B[0] + tx * ww, B[1], B[2] + tz * ww, A[0] - tx * ww, A[1], A[2] - tz * ww, B[0] + tx * ww, B[1], B[2] + tz * ww, B[0] - tx * ww, B[1], B[2] - tz * ww); } };
    const walk = (x, y, yEnd, ww, depth) => {
      const pts = [[x, y]];
      while (y > yEnd) { x += (Math.random() - 0.5) * 2.4; y -= 0.6 + Math.random() * 1.6; pts.push([x, Math.max(yEnd, y)]); if (depth < 2 && Math.random() < 0.18) walk(x, y, y - 3 - Math.random() * 6, ww * 0.5, depth + 1); }
      seg(pts, ww);
    };
    walk((Math.random() - 0.5) * 8, 22 + Math.random() * 6, 1.2, w, 0);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    this.bolt.geometry.dispose(); this.bolt.geometry = g; this.boltOn = 0.3;
  }
  update(dt, o) {
    if (this.muted && this.master) { this.master.gain.setTargetAtTime(1, this.ac.currentTime, 0.3); this.muted = false; }
    this.lastUpdate = performance.now();
    this.t += dt;
    const head = o.head;
    // lightning
    if ((this.next -= dt) <= 0) { this.strike(); this.next = 5 + Math.random() * 14; if (Math.random() < 0.25) this.next = 1.5 + Math.random() * 2; }
    let f = 0;
    this.strikes = this.strikes.filter(s => { const t = this.t - s.t0; for (const [a, k, w] of s.pulses) if (t >= a) f = Math.max(f, k * Math.exp(-(t - a) / w)); return t < s.end + 0.6; });
    this.flash = f;
    this.skyU.uFlash.value = f;
    this.boltOn = Math.max(0, (this.boltOn ?? 0) - dt);
    this.boltMat.opacity = this.boltOn > 0 ? clamp(f * 1.6, 0, 1) : 0;
    // the wind's gusts (the rain leans with them, and you hear them)
    this.gustT -= dt; if (this.gustT <= 0) { this.gustTo = Math.random() ** 1.4; this.gustT = 1.5 + Math.random() * 4.5; }
    this.gust += (this.gustTo - this.gust) * Math.min(1, dt * 0.5);
    this.rain.update(dt, { head, flash: f, pix: o.pix, gust: this.gust });
    // sound
    if (!this.snd) return;
    for (const p of this.pending) if (this.t >= p.at) { p.done = true; this.snd.thunder(p.d); }
    this.pending = this.pending.filter(p => !p.done);
    this.snd.update(dt, { ...o, gust: this.gust });
  }
  destroy() {
    clearInterval(this.dog);
    this.snd?.stop();
    this.rain.destroy();
    this.boltMat.dispose(); this.skyU.map.value.dispose(); this.skyU.mask.value.dispose();
    if (CURRENT === this) CURRENT = null;
  }
}

// ------------------------------------------------------------------ the house's own small sounds: a clock, the fires
export class HouseSounds {
  constructor(ac, out, o = {}) {
    this.ac = ac; this.out = out; this.clock = o.clock; this.fires = o.fires ?? []; this.t = 0; this.tickN = 0;
    const sr = ac.sampleRate;
    // a tick and a tock: a dry little wooden knock (a click and a short dull thud of noise, no ringing tone)
    const knock = (bright, seed) => {
      const n = Math.floor(sr * 0.05), b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), r = rng(seed); let y = 0, y2 = 0, p = 0;
      for (let i = 0; i < n; i++) { const w = r() * 2 - 1, t = i / sr; y += (w - y) * bright; y2 += (y - y2) * bright; d[i] = y2 * 2.2 * Math.exp(-t / 0.006) + (w - p) * 0.35 * Math.exp(-t / 0.0012); p = w; }
      return b;
    };
    this.ticks = [knock(0.22, 1), knock(0.15, 2)];
    // the fires: one crackling bed, its loudness from the nearest fire
    const n = Math.floor(sr * 6), b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), r = rng(31);
    let br = 0; for (let i = 0; i < n; i++) { br = (br + (r() * 2 - 1) * 0.02) * 0.995; d[i] = br * 3; if (r() < 0.0006) { const L = 30 + r() * 200 | 0, a = 0.3 + r() * 0.7; for (let k = 0; k < L && i + k < n; k++) d[i + k] += (r() * 2 - 1) * a * Math.exp(-k / (L * 0.25)); } }
    const s = ac.createBufferSource(); s.buffer = b; s.loop = true; this.fg = ac.createGain(); this.fg.gain.value = 0;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 120; hp.Q.value = -3; s.connect(hp).connect(this.fg).connect(out); s.start(); this.src = s;
  }
  update(dt, L, occl) {
    const T = this.ac.currentTime;
    if (this.clock) {
      this.t += dt;
      if (this.t >= 1) {
        this.t -= 1; this.tickN++;
        const c = this.clock, dist = Math.hypot(c.x - L.x, c.y - L.y, c.z - L.z);
        if (dist < 14) { const s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = this.ticks[this.tickN & 1]; g.gain.value = 0.16 / (1 + dist * 0.6) * Math.pow(0.35, occl?.(c) ?? 0); s.connect(g).connect(this.out); s.start(); }
      }
    }
    let k = 0; for (const f of this.fires) { const dd = Math.hypot(f.x - L.x, f.y - L.y, f.z - L.z); if (dd < 9) k = Math.max(k, 0.5 / (1 + dd * dd * 0.25) * Math.pow(0.3, occl?.(f) ?? 0)); }
    this.fg.gain.setTargetAtTime(k, T, 0.2);
  }
  stop() { try { this.src.stop(); } catch { } }
}
