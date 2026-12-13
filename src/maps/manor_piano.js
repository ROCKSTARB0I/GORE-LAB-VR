// The ballroom's grand piano: a 2.27 m semi-concert grand you can really play. Everything is made
// here in code: the case and its curved bentside, the lid up on its stick, three legs on brass
// casters, the lyre and its three pedals, the music desk, the fallboard and cheek blocks, the
// gold plate, the strings, the hammers and the dampers, and the 88 keys (A0 to C8, the real
// layout and sizes). The whole instrument is ONE mesh and one draw call: the keys, hammers,
// dampers and the right pedal move in its vertex shader, each by its own angle.
//
// The sound is made here too, note by note, in a Web Worker: a felt hammer on two or three
// stiff, slightly detuned strings (stretched partials, a fast then a slow decay, far longer in
// the bass), the soundboard's knock and body, brighter and louder the harder you play, and a
// damper's soft thud when you let go. Each note is rendered the first time it's wanted (at
// its loudness band) and kept; the middle of the keyboard is warmed up in the background after
// the map loads. It comes out of the piano, through the room (the game's emitter: distance,
// walls, the reverb), and rings on with the sustain pedal down.
//
// Playing it:
//   VR: press the keys with your fingertips (both hands, chords: what you see touch a key plays
//       it; harder is louder). Held tools poke keys too.
//   Sustain pedal (VR): hold either trigger while that hand is at the keyboard, like resting a
//       foot on the pedal. Or press the real right pedal down with a hand.
//   Desktop: click a key (it plays while the button is held); hold Shift for the sustain pedal.
//
//   const piano = makeGrandPiano({ k, sfx, x, y, z, ry, room })   in the map's build (k = the map kit)
//   piano.update(dt, { hands, camera, inVR, paused, walls })        every frame
//   piano.dispose()
import * as THREE from '../../vendor/three.module.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ------------------------------------------------------------------ the keyboard (piano frame: player at +z facing -z, treble at +x, floor y = 0)
const KEY_TOP = 0.725, WHITE_P = 0.0235, N_WHITE = 52, KB_W = WHITE_P * N_WHITE, KB_X0 = -KB_W / 2;
const BLACK_W = 0.0137, BLACK_TOPW = 0.0098, BLACK_H = 0.0127, BLACK_Z0 = -0.055, KEY_Z1 = -0.150, KEY_BACK = -0.165;
const PIVOT_Y = KEY_TOP - 0.03, PIVOT_Z = -0.42, A_MAX = 0.010 / (0 - PIVOT_Z);   // a key goes down 10 mm at its front
const IS_BLACK = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
const UNDAMPED = 90;   // from F#6 up there are no dampers (like a real grand): those notes ring on
export const KEYS = (() => {
  const out = []; let wi = 0;
  for (let m = 21; m <= 108; m++) {
    const n = m % 12, k = { m, i: m - 21, black: !!IS_BLACK[n] };
    if (!k.black) { k.x0 = KB_X0 + wi * WHITE_P + 0.0006; k.x1 = k.x0 + WHITE_P - 0.0012; k.wi = wi++; }
    out.push(k);
  }
  // the backs of the white keys and the black keys: C-E split into 5 equal slots, F-B into 7
  for (const k of out) {
    const n = k.m % 12, cGroup = n < 5, base = cGroup ? n : n - 5, slot = cGroup ? 3 * WHITE_P / 5 : 4 * WHITE_P / 7;
    const firstM = k.m - base, first = out.find(q => q.m === firstM);
    const gx = first ? first.x0 - 0.0006 : out.find(q => !q.black).x0 - 0.0006 - (firstM === 17 ? 2 : 0) * WHITE_P;   // (A0's group starts at a missing F0)
    k.sl = gx + base * slot; k.sr = k.sl + slot;
    if (k.black) { k.cx = (k.sl + k.sr) / 2; k.x0 = k.cx - BLACK_W / 2; k.x1 = k.cx + BLACK_W / 2; k.top = KEY_TOP + BLACK_H; }
    else { k.cx = (k.x0 + k.x1) / 2; k.top = KEY_TOP; }
  }
  for (const k of out) if (!k.black) {
    const lo = out[k.i - 1], hi = out[k.i + 1];
    k.bx0 = lo?.black ? k.sl + 0.0009 : k.x0; k.bx1 = hi?.black ? k.sr - 0.0009 : k.x1;
  }
  return out;
})();
const WHITE_BY_INDEX = KEYS.filter(k => !k.black);
const BLACKS = KEYS.filter(k => k.black);
// which key is under (x, z) on the keyboard (piano frame), or null
function keyAt(x, z) {
  if (x < KB_X0 || x > -KB_X0 || z > 0.004 || z < KEY_Z1) return null;
  if (z < BLACK_Z0 + 0.003) for (const b of BLACKS) if (Math.abs(x - b.cx) < BLACK_W / 2 + 0.0012) return b;
  return WHITE_BY_INDEX[clamp(Math.floor((x - KB_X0) / WHITE_P), 0, N_WHITE - 1)];
}

// ------------------------------------------------------------------ the sound of one note (runs in the worker; must not use anything outside itself)
// m: MIDI note, v: 0..1 how hard, sr: sample rate. Equal temperament, A4 = 440, the fundamental exact.
function pianoSynth(m, v, sr, draft) {
  const TAU = Math.PI * 2;
  let seed = (m * 7919 + 101) | 0;
  const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const f0 = 440 * Math.pow(2, (m - 69) / 12), x = (m - 21) / 87;
  // string stiffness: inharmonicity B (wound bass strings low, the short treble strings high)
  const BT = [[21, 3.2e-4], [33, 1.6e-4], [45, 1.4e-4], [52, 2.0e-4], [60, 3.8e-4], [72, 8.5e-4], [84, 2.2e-3], [96, 6e-3], [108, 1.6e-2]];
  let B = 1.6e-2;
  for (let i = 0; i < BT.length - 1; i++) if (m <= BT[i + 1][0]) { const t = (m - BT[i][0]) / (BT[i + 1][0] - BT[i][0]); B = Math.exp(Math.log(BT[i][1]) * (1 - t) + Math.log(BT[i + 1][1]) * t); break; }
  const dur = draft ? 1.6 : clamp(11 * Math.pow(2, -(m - 33) / 22), 1.8, 12);
  const n = Math.ceil(dur * sr), out = new Float32Array(n);
  // the two decays: the prompt sound (strings in step, energy pouring into the soundboard) and the aftersound
  const tau1 = Math.max(0.14, 3.2 * Math.pow(2, -(m - 21) / 18)), slow = 3.6;
  const nStr = draft ? 1 : m < 31 ? 1 : m < 48 ? 2 : 3;
  const dc = (0.3 + 0.9 * rnd()) * (m < 48 ? 0.8 : m < 72 ? 1 : 0.5), det = nStr === 1 ? [0] : nStr === 2 ? [-dc, dc] : [-dc, 0, dc];   // cents, centred on the note
  const xs = 0.118 - 0.022 * x;   // where the hammer strikes (an eighth to a tenth of the string)
  const fc = Math.min(12000, (180 + 3200 * Math.pow(v, 1.8)) * Math.pow(2, (m - 60) / 30));   // the felt: harder blows are brighter
  const fmax = Math.min(sr * 0.45, draft ? 4000 : 11000);
  const BODY = [[105, 0.5, 30], [190, 0.6, 45], [290, 0.4, 60], [420, 0.35, 90], [650, 0.25, 140], [1100, 0.25, 300], [2400, 0.2, 700]];
  const body = f => { let g = 1; for (const b of BODY) g += b[1] / (1 + ((f - b[0]) / b[2]) ** 2); return g / (1 + (f / 6500) ** 2); };
  const parts = [];
  let amax = 0;
  for (let k = 1; k <= (draft ? 10 : 100); k++) {
    const fk = k * f0 * Math.sqrt((1 + B * k * k) / (1 + B));
    if (fk > fmax) break;
    const H = 1 / (1 + Math.pow(fk / fc, 2.5)), r = (fk / 100) ** 2, R = r / (1 + r);   // hammer, and the soundboard's weak radiation down low
    const a = Math.abs(Math.sin(Math.PI * k * xs)) / k * H * R * body(fk);
    parts.push([fk, a, k]); amax = Math.max(amax, a);
  }
  const floor = amax * 2e-4;
  for (const [fk, a, k] of parts) {
    if (a < floor) continue;
    const d1 = 1 / tau1 * (1 + 0.012 * Math.pow(k - 1, 1.5)) + 1.2e-5 * Math.pow(fk, 1.5), d2 = d1 / slow, w2 = 0.22 / (1 + 0.15 * (k - 1));
    const g1 = Math.exp(-d1 / sr), g2 = Math.exp(-d2 / sr), stop = amax * 3e-5;
    for (const c of det) {
      const w = TAU * fk * Math.pow(2, c / 1200) / sr, cw = Math.cos(w), sw = Math.sin(w);
      let re = 1, im = 0, e1 = a * (1 - w2) / nStr, e2 = a * w2 / nStr;   // (sine phase: the string starts from rest)
      for (let i = 0; i < n; i++) {
        out[i] += (e1 + e2) * im;
        const nr = re * cw - im * sw; im = re * sw + im * cw; re = nr; e1 *= g1; e2 *= g2;
        if ((i & 511) === 0 && e1 + e2 < stop) break;
      }
    }
  }
  // the hammer's felt meeting the string over a millisecond or few (longer when soft, and in the bass)
  const na = Math.max(2, Math.floor((0.0006 + 0.0028 * (1 - v)) * (1 + 0.8 * (1 - x)) * sr));
  for (let i = 0; i < na && i < n; i++) out[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / na);
  let sp = 1e-9; for (let i = 0, e = Math.min(n, sr * 0.15 | 0); i < e; i++) sp = Math.max(sp, Math.abs(out[i]));
  if (!draft) {
    // the knock: the blow shakes the soundboard and the case (a bank of wooden modes), and the key hits the keybed
    const kn = sp * (0.06 + 0.12 * v) * (1.25 - 0.6 * x), KM = [52, 74, 98, 131, 164, 207, 262, 330, 415, 523, 680, 880, 1150, 1500, 2100];
    for (let j = 0; j < KM.length; j++) {
      const f = KM[j] * (0.96 + 0.08 * rnd()), tau = 0.035 + 0.09 * Math.pow(100 / f, 0.35) * (0.7 + 0.6 * rnd()), g = kn * (0.16 / (1 + j * 0.18)) * (0.6 + 0.8 * rnd());
      const w = TAU * f / sr, cw = Math.cos(w), sw = Math.sin(w), len = Math.min(n, Math.ceil(tau * 7 * sr)), dk = Math.exp(-1 / (tau * sr)), at = Math.max(2, sr * 0.0012 | 0);
      let re = 1, im = 0, e = g;
      for (let i = 0; i < len; i++) { out[i] += e * im * (i < at ? i / at : 1); const nr = re * cw - im * sw; im = re * sw + im * cw; re = nr; e *= dk; }
    }
    // felt noise on contact: a short brightish burst (shorter and brighter at forte)
    const tn = 0.0010 + 0.0025 * (1 - v), nl = Math.min(n, Math.ceil(tn * 8 * sr)), cut = 1 - Math.exp(-TAU * Math.min(sr * 0.4, fc * 2.2) / sr);
    let l1 = 0, l2 = 0; const ng = sp * 0.07 * Math.pow(v, 1.1);
    for (let i = 0; i < nl; i++) { l1 += ((rnd() * 2 - 1) - l1) * cut; l2 += (l1 - l2) * cut; out[i] += l2 * ng * Math.exp(-i / (tn * sr)) * Math.min(1, i / (sr * 0.0003)); }
    // the key bottoming on the keybed a few ms later: a dull low thump, mostly when played hard
    const t0 = Math.floor((0.004 + 0.006 * (1 - v)) * sr), tl = Math.min(n - t0, Math.ceil(0.05 * sr)), tc = 1 - Math.exp(-TAU * 220 / sr);
    let q1 = 0, q2 = 0; const tg = sp * 0.05 * v * v;
    for (let i = 0; i < tl; i++) { q1 += ((rnd() * 2 - 1) - q1) * tc; q2 += (q1 - q2) * tc; out[t0 + i] += q2 * tg * 4 * Math.exp(-i / (0.012 * sr)) * Math.min(1, i / (sr * 0.001)); }
  }
  // level to 1 at the peak (the player's velocity sets the loudness), and a gentle fade over the last quarter
  let pk = 1e-9; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(out[i]));
  const fs = Math.floor(n * 0.75);
  for (let i = 0; i < n; i++) { let g = 1 / pk; if (i > fs) g *= 0.5 + 0.5 * Math.cos(Math.PI * (i - fs) / (n - fs)); out[i] *= g; }
  out[n - 1] = 0;
  return out;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
}
// the strings ringing in sympathy when the dampers are up: an impulse response of all 88 notes' strings
function resonanceIR(sr, secs) {
  const TAU = Math.PI * 2, n = Math.ceil(sr * secs), d = new Float32Array(n);
  let seed = 4242; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  for (let m = 21; m <= 108; m++) {
    const f0 = 440 * Math.pow(2, (m - 69) / 12), tau = Math.min(secs * 0.4, Math.max(0.12, 3.2 * Math.pow(2, -(m - 21) / 18)) * 1.6);
    for (let k = 1; k <= 6; k++) {
      const f = k * f0 * (1 + 0.0002 * k * k); if (f > sr * 0.45) break;
      const w = TAU * f / sr, cw = Math.cos(w), sw = Math.sin(w), ph = rnd() * TAU, dk = Math.exp(-1 / (tau * sr));
      let re = Math.cos(ph), im = Math.sin(ph), e = 1 / k;
      for (let i = 0; i < n; i++) { d[i] += e * im; const nr = re * cw - im * sw; im = re * sw + im * cw; re = nr; e *= dk; if (e < 1e-4) break; }
    }
  }
  let en = 0; for (let i = 0; i < n; i++) en += d[i] * d[i];
  const g = 1 / Math.sqrt(en || 1), fade = Math.floor(n * 0.85);
  for (let i = 0; i < n; i++) d[i] *= g * (i < 16 ? i / 16 : 1) * (i > fade ? 1 - (i - fade) / (n - fade) : 1);
  return d;
}
export { pianoSynth, resonanceIR };

const WORKER_SRC = `const synth = ${pianoSynth.toString()};
const resIR = ${resonanceIR.toString()};
onmessage = e => { const q = e.data; const d = q.kind === 'res' ? resIR(q.sr, q.secs) : synth(q.m, q.v, q.sr, false); postMessage({ id: q.id, d, sr: q.sr }, [d.buffer]); };`;

// ------------------------------------------------------------------ the voices
const BANDS = [0.12, 0.3, 0.5, 0.7, 0.9];
const bandOf = v => { let b = 0; for (let i = 1; i < BANDS.length; i++) if (Math.abs(v - BANDS[i]) < Math.abs(v - BANDS[b])) b = i; return b; };
const loud = v => 0.012 + 0.988 * Math.pow(clamp(v, 0, 1), 2.1);
const srOf = m => m < 50 ? 24000 : 32000;
const dampTau = m => m < 40 ? 0.14 : m < 64 ? 0.085 : 0.055;
const promptTau = m => Math.max(0.14, 3.2 * Math.pow(2, -(m - 21) / 18));
// PianoEngine(ac, out): the sound of the whole piano into `out` (any AudioContext, offline too)
//   noteOn(m, v, when)  noteOff(m, when)  setSustain(on, when)  prepare([[m, v]...]) -> Promise  warm()  silence()  dispose()
export class PianoEngine {
  constructor(ac, out, o = {}) {
    this.ac = ac; this.cap = o.cap ?? 48e6;
    this.bus = ac.createGain(); this.bus.gain.value = o.level ?? 0.55; this.bus.connect(out);
    this.cache = new Map(); this.bytes = 0; this.queue = []; this.inflight = null; this.wait = new Map(); this.drafts = new Map();
    this.voices = new Map(); this.all = new Set(); this.held = new Set(); this.sus = false; this.jobId = 1; this.renders = 0; this.renderMs = 0;
    // sympathetic resonance (only with the dampers up)
    this.resSend = ac.createGain(); this.resSend.gain.value = 0; this.resOut = ac.createGain(); this.resOut.gain.value = 0.7; this.resOut.connect(this.bus);
    this.conv = null; this.resLive = false; this.susOffAt = -99;
    try { this.worker = new Worker(URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }))); this.worker.onmessage = e => this._done(e.data); this.worker.onerror = e => { console.warn('piano worker', e.message); this.worker = null; this._pump(); }; }
    catch (e) { this.worker = null; }
    this._noises();
    this.resReady = this._job({ kind: 'res', sr: ac.sampleRate, secs: 1.2 }, true).then(d => {
      if (this.dead) return; const b = ac.createBuffer(1, d.length, ac.sampleRate); b.copyToChannel(d, 0);
      this.conv = ac.createConvolver(); this.conv.normalize = false; this.conv.buffer = b; this.conv.connect(this.resOut);
    });
  }
  // ---- rendering, one job at a time in the worker (playing jumps the queue)
  _job(q, front = false) {
    return new Promise(res => { q.id = this.jobId++; q.res = res; front ? this.queue.unshift(q) : this.queue.push(q); this._pump(); });
  }
  _pump() {
    if (this.inflight || !this.queue.length || this.dead) return;
    const q = this.inflight = this.queue.shift(); q.t0 = performance.now();
    const msg = { id: q.id, kind: q.kind, m: q.m, v: q.v, sr: q.sr, secs: q.secs };
    if (this.worker) this.worker.postMessage(msg);
    else setTimeout(() => { const d = q.kind === 'res' ? resonanceIR(q.sr, q.secs) : pianoSynth(q.m, q.v, q.sr, false); this._done({ id: q.id, d, sr: q.sr }); }, 0);   // (no worker: in idle moments here)
  }
  _done(r) {
    const q = this.inflight; this.inflight = null;
    if (q && q.id === r.id) { if (q.kind === 'note') { this.renders++; this.renderMs += performance.now() - q.t0; } q.res(r.d); }
    this._pump();
  }
  _want(m, b, front) {
    const key = m * 8 + b;
    if (this.cache.has(key)) return Promise.resolve(this.cache.get(key));
    let p = this.wait.get(key); if (p) { if (front) { const i = this.queue.findIndex(q => q.key === key); if (i > 0) this.queue.unshift(...this.queue.splice(i, 1)); } return p; }
    const q = { kind: 'note', m, v: BANDS[b], sr: srOf(m), key };
    p = new Promise(res => { q.id = this.jobId++; q.res = d => {
      this.wait.delete(key); if (this.dead) return res(null);
      const buf = this.ac.createBuffer(1, d.length, q.sr); buf.copyToChannel(d, 0);
      const e = { buf, bytes: d.length * 4, last: this.ac.currentTime, key }; this.cache.set(key, e); this.bytes += e.bytes; this._evict(); res(e);
    }; front ? this.queue.unshift(q) : this.queue.push(q); this._pump(); });
    this.wait.set(key, p); return p;
  }
  _evict() {
    if (this.bytes <= this.cap) return;
    const list = [...this.cache.values()].sort((a, b) => a.last - b.last);
    for (const e of list) { if (this.bytes <= this.cap * 0.85) break; this.cache.delete(e.key); this.bytes -= e.bytes; }
  }
  // the middle of the keyboard, in the background (after the map has loaded)
  warm() { for (const m of [60, 64, 67, 72, 55, 62, 65, 69, 71, 57, 59, 74, 76, 77, 79, 48, 52, 53, 50, 43, 45, 47, 81, 83, 84, 61, 63, 66, 68, 70, 73, 75, 78, 80, 82, 49, 51, 54, 56, 58, 36, 40, 41, 38, 33, 86, 88, 89, 91, 93]) this._want(m, 2, false); }
  prepare(list) { return Promise.all(list.map(([m, v]) => this._want(m, bandOf(v), true))); }
  // a sound for this note right now: its own band if ready, another band, a neighbour retuned, or a quick draft
  _pick(m, v) {
    const b = bandOf(v); let e = this.cache.get(m * 8 + b);
    if (e) return { e, rate: 1 };
    this._want(m, b, true);
    for (let d = 1; d < 5; d++) for (const bb of [b - d, b + d]) if (bb >= 0 && bb < BANDS.length && (e = this.cache.get(m * 8 + bb))) return { e, rate: 1 };
    for (const d of [1, -1, 2, -2, 3, -3]) { const mm = m + d; if (mm < 21 || mm > 108) continue; for (let bb = 0; bb < BANDS.length; bb++) { const bi = (b + bb) % BANDS.length; if ((e = this.cache.get(mm * 8 + bi))) return { e, rate: Math.pow(2, -d / 12) }; } }
    let dr = this.drafts.get(m);
    if (!dr) { const d = pianoSynth(m, 0.5, 16000, true), buf = this.ac.createBuffer(1, d.length, 16000); buf.copyToChannel(d, 0); dr = { buf, last: 0 }; this.drafts.set(m, dr); }
    return { e: dr, rate: 1 };
  }
  noteOn(m, v, when = this.ac.currentTime) {
    if (this.dead) return;
    const ac = this.ac, { e, rate } = this._pick(m, v); e.last = ac.currentTime;
    const old = this.voices.get(m); if (old) this._kill(old, when, 0.03);   // struck again: the new blow takes over the string
    if (this.all.size >= 56) { let o = null; for (const vc of this.all) if (!o || vc.t0 < o.t0) o = vc; if (o) this._kill(o, when, 0.03); }
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = e.buf; src.playbackRate.value = rate; g.gain.value = loud(v); g.gain.setValueAtTime(loud(v), when);
    src.connect(g); g.connect(this.bus); g.connect(this.resSend);
    const vc = { m, v, src, g, t0: when, damped: false, pend: false };
    src.onended = () => { this.all.delete(vc); if (this.voices.get(m) === vc) this.voices.delete(m); try { g.disconnect(); } catch { } };
    src.start(when); this.voices.set(m, vc); this.all.add(vc); this.held.add(m);
  }
  noteOff(m, when = this.ac.currentTime) {
    this.held.delete(m);
    const vc = this.voices.get(m); if (!vc || vc.damped) return;
    if (this.sus) { vc.pend = true; return; }
    this._damp(vc, when, true);
  }
  _damp(vc, when, noise) {
    if (vc.damped || vc.m >= UNDAMPED) return;   // (the top notes have no dampers)
    vc.damped = true; const tau = dampTau(vc.m);
    vc.g.gain.setTargetAtTime(0, when, tau); try { vc.src.stop(when + tau * 9); } catch { }
    if (noise) {   // the felt landing back on the strings
      const age = Math.max(0, when - vc.t0), est = loud(vc.v) * Math.max(0.04, Math.exp(-age / (promptTau(vc.m) * 2)));
      this._noise(this.relN[(vc.m * 7) % this.relN.length], 0.004 + 0.07 * est, vc.m < 40 ? 0.72 : vc.m < 70 ? 1 : 1.3, when);
    }
  }
  _kill(vc, when, tau) { if (vc.killed) return; vc.killed = vc.damped = true; vc.g.gain.cancelScheduledValues(when); vc.g.gain.setTargetAtTime(0, when, tau); try { vc.src.stop(when + tau * 9); } catch { } this.all.delete(vc); if (this.voices.get(vc.m) === vc) this.voices.delete(vc.m); }
  setSustain(on, when = this.ac.currentTime) {
    if (on === this.sus) return;
    this.sus = on;
    if (on) {
      if (this.conv && !this.resLive) { this.resSend.connect(this.conv); this.resLive = true; }
      this.resSend.gain.setTargetAtTime(0.22, when, 0.06);
      this._noise(this.pedDown, 0.02, 1, when);
    } else {
      this.susOffAt = this.ac.currentTime;
      this.resSend.gain.setTargetAtTime(0, when, 0.08);
      let n = 0; for (const vc of [...this.voices.values()]) if (!this.held.has(vc.m) && !vc.damped) { this._damp(vc, when, n < 6); n++; }
      this._noise(this.pedUp, 0.025, 1, when);
    }
  }
  tick() {   // (unhook the resonance once it has died away)
    if (this.resLive && !this.sus && this.ac.currentTime - this.susOffAt > 2) { try { this.resSend.disconnect(this.conv); } catch { } this.resLive = false; }
  }
  silence() { const t = this.ac.currentTime; for (const vc of [...this.all]) this._kill(vc, t, 0.06); this.held.clear(); this.sus = false; this.resSend.gain.setTargetAtTime(0, t, 0.05); }
  _noise(buf, gain, rate, when) {
    const s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = buf; s.playbackRate.value = rate * (0.94 + Math.random() * 0.12); g.gain.value = gain;
    s.connect(g).connect(this.bus); s.onended = () => { try { g.disconnect(); } catch { } }; s.start(when);
  }
  // the small mechanical sounds: dampers landing, the pedal going down (all the dampers lift: a soft swish) and up
  _noises() {
    const sr = 22050, mk = (dur, fn) => { const n = Math.ceil(dur * sr), b = this.ac.createBuffer(1, n, sr), d = b.getChannelData(0); fn(d, n); let pk = 1e-9; for (const x of d) pk = Math.max(pk, Math.abs(x)); for (let i = 0; i < n; i++) d[i] /= pk; d[n - 1] = 0; return b; };
    const lpNoise = (d, n, cut, env, mix = 1) => { let a = 0, b = 0; const k = 1 - Math.exp(-TAU * cut / sr); for (let i = 0; i < n; i++) { a += ((Math.random() * 2 - 1) - a) * k; b += (a - b) * k; d[i] += b * env(i / sr) * mix; } };
    const ring = (d, n, f, tau, g) => { const w = TAU * f / sr; for (let i = 0; i < n; i++) { const t = i / sr; d[i] += Math.sin(w * i) * Math.exp(-t / tau) * g * Math.min(1, t / 0.002); } };
    this.relN = [0, 1, 2, 3].map(j => mk(0.22, (d, n) => { lpNoise(d, n, 700 + j * 150, t => (1 - Math.exp(-t / 0.003)) * Math.exp(-t / 0.03)); ring(d, n, 120 + j * 25, 0.045, 0.25); ring(d, n, 310 + j * 40, 0.02, 0.1); }));
    this.pedDown = mk(0.45, (d, n) => { lpNoise(d, n, 1800, t => (1 - Math.exp(-t / 0.035)) * Math.exp(-t / 0.12), 0.6); ring(d, n, 90, 0.06, 0.5); });
    this.pedUp = mk(0.3, (d, n) => { lpNoise(d, n, 900, t => (1 - Math.exp(-t / 0.004)) * Math.exp(-t / 0.04)); ring(d, n, 105, 0.05, 0.35); });
  }
  stats() { return { cached: this.cache.size, MB: +(this.bytes / 1e6).toFixed(1), voices: this.all.size, queued: this.queue.length, renders: this.renders, msPerRender: this.renders ? +(this.renderMs / this.renders).toFixed(1) : 0, worker: !!this.worker }; }
  dispose() {
    this.dead = true; this.silence(); this.worker?.terminate(); this.worker = null; this.queue.length = 0;
    setTimeout(() => { try { this.bus.disconnect(); this.resOut.disconnect(); } catch { } }, 400);
    this.cache.clear(); this.drafts.clear(); this.bytes = 0;
  }
}

// ------------------------------------------------------------------ building the instrument
// every vertex carries its colour, [metalness, roughness, clearcoat], the key it belongs to and the pivot it turns on
const LAC = { c: 0x030304, m: [0, 0.2, 1] }, IVORY = { c: 0xf0ece2, m: [0, 0.3, 0.55] }, EBONY = { c: 0x0a0a0b, m: [0, 0.3, 0.6] };
const GOLD = { c: 0xc49a4c, m: [1, 0.4, 0.25] }, BRASS = { c: 0xdcb660, m: [1, 0.22, 0] }, STEEL = { c: 0xd2d4d6, m: [1, 0.22, 0] }, COPPER = { c: 0xb8743c, m: [1, 0.36, 0] };
const SPRUCE = { c: 0xd2ab72, m: [0, 0.55, 0.4] }, RIMWOOD = { c: 0x9a6232, m: [0, 0.45, 0.5] }, FELT = { c: 0xece6d6, m: [0, 0.95, 0] }, REDFELT = { c: 0x7a0d14, m: [0, 0.95, 0] };
const DARK = { c: 0x141416, m: [0, 0.85, 0] }, DAMPWOOD = { c: 0x2a1c12, m: [0, 0.5, 0.3] }, HAMWOOD = { c: 0xc8a070, m: [0, 0.6, 0.2] }, LEATHER = { c: 0x16100c, m: [0, 0.55, 0.25] };
const NOPIV = [0, 0, 0];
const _m = new THREE.Matrix4(), _n3 = new THREE.Matrix3(), _v = new THREE.Vector3(), _c = new THREE.Color(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _one = new THREE.Vector3(1, 1, 1);
class Builder {
  constructor() { this.P = []; this.N = []; this.C = []; this.M = []; this.K = []; this.Q = []; this.I = []; this.n = 0; this.tags = {}; this.tag = 'misc'; }
  add(geo, mtx, mat, key = -1, piv = NOPIV) {
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const I0 = this.I.length, pos = geo.attributes.position, nor = geo.attributes.normal, n0 = this.n, cnt = pos.count, flip = mtx.determinant() < 0;
    _n3.getNormalMatrix(mtx); _c.setHex(mat.c);
    for (let i = 0; i < cnt; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(mtx); this.P.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(nor, i).applyMatrix3(_n3).normalize(); this.N.push(_v.x, _v.y, _v.z);
      this.C.push(_c.r, _c.g, _c.b); this.M.push(mat.m[0], mat.m[1], mat.m[2]); this.K.push(key); this.Q.push(piv[0], piv[1], piv[2]);
    }
    const I = geo.index ? geo.index.array : null, ni = I ? I.length : cnt;
    for (let t = 0; t < ni; t += 3) { const a = I ? I[t] : t, b = I ? I[t + 1] : t + 1, c = I ? I[t + 2] : t + 2; if (flip) this.I.push(n0 + a, n0 + c, n0 + b); else this.I.push(n0 + a, n0 + b, n0 + c); }
    this.n += cnt; geo.dispose();
    const r = (this.tags[this.tag] ??= []); r.push([I0, this.I.length]);
  }
  box(w, h, d, x, y, z, mat, o = {}) { this.add(new THREE.BoxGeometry(w, h, d), mtx(x, y, z, o.rx, o.ry, o.rz), mat, o.key, o.piv); }
  cyl(r0, r1, h, x, y, z, mat, o = {}) { this.add(new THREE.CylinderGeometry(r0, r1, h, o.seg ?? 12, 1, !!o.open), mtx(x, y, z, o.rx, o.ry, o.rz), mat, o.key, o.piv); }
  // a rod from a to b
  rod(a, b, r, mat, seg = 8) { const d = _v.subVectors(b, a), L = d.length(), g = new THREE.CylinderGeometry(r, r, L, seg, 1, false); _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); _m.compose(a.clone().lerp(b, 0.5), _q, _one); this.add(g, _m.clone(), mat); }
  build() {
    const g = new THREE.BufferGeometry(), F = a => new THREE.Float32BufferAttribute(a, 3);
    g.setAttribute('position', F(this.P)); g.setAttribute('normal', F(this.N)); g.setAttribute('color', F(this.C)); g.setAttribute('aMat', F(this.M));
    g.setAttribute('aKey', new THREE.Float32BufferAttribute(this.K, 1)); g.setAttribute('aPiv', F(this.Q));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1));
    g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}
function mtx(x, y, z, rx = 0, ry = 0, rz = 0) { _e.set(rx, ry, rz); _q.setFromEuler(_e); return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, _one); }
const V2 = (x, y) => new THREE.Vector2(x, y);
// an extrusion of a profile drawn in (a, b), laid into the piano frame by `place`
function extrude(pts, depth, holes = [], o = {}) {
  const s = new THREE.Shape(pts.map(p => V2(p[0], p[1])));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(p => V2(p[0], p[1]))));
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: !!o.bevel, bevelThickness: o.bevel ?? 0, bevelSize: o.bevel ?? 0, bevelSegments: 2, curveSegments: o.curve ?? 8 });
}
// plan shapes: (x, z) drawn top-down, extruded upward from y0 by h
const planMtx = y0 => new THREE.Matrix4().makeRotationX(-PI / 2).premultiply(new THREE.Matrix4().makeTranslation(0, y0, 0));
const plan = (b, pts, y0, h, mat, holes = [], o = {}) => b.add(extrude(pts.map(([x, z]) => [x, -z]), h, holes.map(H => H.map(([x, z]) => [x, -z])), o), o.m ? o.m.clone().multiply(planMtx(y0)) : planMtx(y0), mat);
// side profiles: (z, y) drawn from the side, extruded along +x from x0 by w
const sideMtx = x0 => new THREE.Matrix4().makeRotationY(PI / 2).premultiply(new THREE.Matrix4().makeTranslation(x0, 0, 0));
const side = (b, pts, x0, w, mat, o = {}) => b.add(extrude(pts.map(([z, y]) => [-z, y]), w, [], o), sideMtx(x0), mat, o.key, o.piv);
const circle = (cx, cz, rx, rz, n = 20) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * rx, cz + Math.sin(i / n * TAU) * rz]);

// the case outline seen from above: straight bass side, the tail, the concave bentside up to the treble cheek
const OUTLINE_CTRL = [[-0.775, -0.20], [-0.775, -0.8], [-0.775, -1.4], [-0.775, -1.85], [-0.755, -2.02], [-0.69, -2.15], [-0.58, -2.24], [-0.44, -2.27], [-0.30, -2.25], [-0.17, -2.18], [-0.06, -2.07],
  [0.00, -1.95], [0.12, -1.70], [0.27, -1.45], [0.45, -1.20], [0.62, -1.00], [0.72, -0.86], [0.765, -0.74], [0.775, -0.60], [0.775, -0.40], [0.775, -0.20]];
function outline(n = 110) {
  const c = new THREE.CatmullRomCurve3(OUTLINE_CTRL.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  return c.getSpacedPoints(n).map(p => [p.x, p.z]);
}
// offset an open polyline toward the inside by t
function inset(pts, t) {
  const N = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; });
  return pts.map((p, i) => [p[0] + N[i][0] * t, p[1] + N[i][1] * t]);
}
// keep the part of a closed polygon with z <= zc (below) or z >= zc
function clipZ(poly, zc, below) {
  const out = [], inside = p => below ? p[1] <= zc : p[1] >= zc;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], ia = inside(a), ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) { const t = (zc - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * t, zc]); }
  }
  return out;
}
// the furthest-back z of a closed polygon at x
function rearZ(poly, x) {
  let z = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if ((a[0] - x) * (b[0] - x) > 0 || a[0] === b[0]) continue; const t = (x - a[0]) / (b[0] - a[0]); z = Math.min(z, a[1] + (b[1] - a[1]) * t); }
  return z;
}
function pointIn(poly, x, z) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }

const RIM_T = 0.055, CASE_Y0 = 0.63, RIM_TOP = 1.0, LID_T = 0.022, LID_ANGLE = 0.62, SB_Y = 0.80, PLATE_Y = 0.842, PLATE_T = 0.024, STR_Y = 0.871, BASS_Y = 0.884;
const LID_HINGE = new THREE.Vector3(-0.775, RIM_TOP, 0);
function buildPiano() {
  const b = new Builder(), out = outline(), inner = inset(out, RIM_T), closed = out, innerClosed = inner;
  b.tag = 'rim';
  // ---- the rim: a U of black lacquer, with a wood liner inside
  plan(b, [...out, ...inner.slice().reverse()], CASE_Y0, RIM_TOP - CASE_Y0, LAC, [], { bevel: 0.004, curve: 4 });
  {
    const liner = inset(out, RIM_T + 0.001), P = [], N = [], I = [];
    liner.forEach((p, i) => { const q = liner[Math.min(liner.length - 1, i + 1)], r = liner[Math.max(0, i - 1)], dx = q[0] - r[0], dz = q[1] - r[1], l = Math.hypot(dx, dz) || 1; for (const y of [SB_Y, RIM_TOP - 0.004]) { P.push(p[0], y, p[1]); N.push(-dz / l, 0, dx / l); } if (i) { const a = (i - 1) * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    b.add(g, new THREE.Matrix4(), RIMWOOD);
  }
  b.tag = 'bottom'; plan(b, closed, CASE_Y0 - 0.006, 0.03, LAC);                                             // the bottom
  b.tag = 'board'; plan(b, clipZ(innerClosed, -0.50, true), SB_Y - 0.01, 0.01, SPRUCE);                      // the soundboard
  // ---- the plate, with its openings, and the front flange the strings start from
  b.tag = 'plate'; const plateP = clipZ(inset(out, RIM_T + 0.02), -0.505, true);
  const holes = [circle(-0.50, -1.55, 0.12, 0.30), circle(-0.22, -1.42, 0.11, 0.33), circle(0.05, -1.17, 0.10, 0.27), circle(0.33, -0.97, 0.09, 0.2), circle(-0.46, -0.98, 0.14, 0.22),
    ...[-0.5, -0.33, -0.16, 0.01, 0.18, 0.35].map(x => circle(x, -0.72, 0.035, 0.035, 12))];
  plan(b, plateP, PLATE_Y, PLATE_T, GOLD, holes, { bevel: 0.004, curve: 4 });
  b.box(1.44, PLATE_T, 0.055, 0, PLATE_Y + PLATE_T / 2, -0.4175, GOLD);
  // ---- the strings: overstrung bass (copper, raised), then steel in twos and threes; tuning pins at the front; dampers
  b.tag = 'strings'; const span = KEYS.map(k => {
    const bass = k.i < 20, xf = bass ? -0.68 + k.i / 19 * 0.32 : -0.32 + (k.i - 20) / 67 * 0.94;
    const xe = bass ? -0.60 + k.i * 0.025 : xf - 0.02 * (1 - (k.i - 20) / 67);
    const ze = rearZ(plateP, xe) + (bass ? 0.09 : 0.06);
    return { k, bass, xf, xe, zf: -0.445, ze, n: k.m < 31 ? 1 : k.m < 48 ? 2 : 3, y: bass ? BASS_Y : STR_Y };
  });
  const along = (s, z) => s.xf + (s.xe - s.xf) * (z - s.zf) / (s.ze - s.zf);
  for (const s of span) {
    const L = Math.hypot(s.xe - s.xf, s.ze - s.zf), ang = Math.atan2(s.xe - s.xf, s.ze - s.zf);
    for (let j = 0; j < s.n; j++) {
      const o = (j - (s.n - 1) / 2) * (s.bass ? 0.0042 : 0.0021), cx = (s.xf + s.xe) / 2 + o, cz = (s.zf + s.ze) / 2;
      if (s.bass) b.box(0.0034, 0.0034, L, cx, s.y, cz, COPPER, { ry: ang });
      else b.add(new THREE.PlaneGeometry(0.0011, L).rotateX(-PI / 2), mtx(cx, s.y, cz, 0, ang, 0), STEEL);
      b.box(0.005, 0.022, 0.005, s.xf + o, PLATE_Y + PLATE_T + 0.006, -0.405 - (j & 1) * 0.014, STEEL);   // a tuning pin
    }
    if (s.k.m < UNDAMPED) {   // a damper: felt on the strings, a wooden head; it lifts with its key (or the pedal)
      const z = -0.60, x = along(s, z), w = s.bass ? 0.018 : Math.min(0.0125, (s.n * 0.0021) + 0.007), piv = [0.9, -0.45, -2.8];
      b.box(w, 0.008, 0.03, x, s.y + 0.006, z, DARK, { key: s.k.i, piv });
      b.box(w, 0.022, 0.032, x, s.y + 0.021, z, DAMPWOOD, { key: s.k.i, piv });
      b.box(0.003, 0.03, 0.003, x, s.y + 0.047, z - 0.004, BRASS, { key: s.k.i, piv });
    }
    // the hammer: a felt head under the strings at the strike point, its molding and shank; it rises with the key
    const hz = -0.475, hx = along(s, hz), hw = s.bass ? 0.017 : 0.0115, piv = [0.80, -0.33, 7.5];
    b.box(hw, 0.028, 0.017, hx, 0.822, hz, FELT, { key: s.k.i, piv });
    b.box(hw * 0.8, 0.014, 0.021, hx, 0.802, hz, HAMWOOD, { key: s.k.i, piv });
    b.box(0.004, 0.005, 0.14, hx, 0.796, -0.40, HAMWOOD, { key: s.k.i, piv });
  }
  // ---- the front: cheek blocks, arms, keybed, keyslip, the fallboard (open) and its red felt, the desk shelf and the music desk
  b.tag = 'front'; const cheek = [[0.026, 0.665], [0.026, 0.748], [0.020, 0.758], [0.006, 0.765], [-0.03, 0.766], [-0.21, 0.766], [-0.21, 0.665]];
  side(b, cheek, -0.775, 0.161, LAC, { bevel: 0.003 }); side(b, cheek, 0.614, 0.161, LAC, { bevel: 0.003 });
  const arm = [[-0.03, 0.766], [-0.10, 0.776], [-0.15, 0.80], [-0.185, 0.85], [-0.205, 0.93], [-0.21, RIM_TOP], [-0.26, RIM_TOP], [-0.26, 0.766]];
  side(b, arm, -0.775, RIM_T, LAC, { bevel: 0.003 }); side(b, arm, 0.775 - RIM_T, RIM_T, LAC, { bevel: 0.003 });
  b.box(1.55, 0.04, 0.33, 0, 0.645, -0.135, LAC);                                         // keybed
  b.box(1.228, 0.037, 0.024, 0, 0.6865, 0.014, LAC);                                       // keyslip
  b.box(1.226, 0.035, 0.32, 0, 0.6825, -0.16, DARK);                                       // the key frame under the keys
  side(b, [[-0.150, 0.727], [-0.150, 0.772], [-0.156, 0.786], [-0.170, 0.796], [-0.19, 0.80], [-0.30, 0.80], [-0.30, 0.727]], -0.613, 1.226, LAC, { bevel: 0.002 });   // the fallboard, folded back
  b.box(1.224, 0.004, 0.006, 0, 0.729, -0.147, REDFELT);
  b.box(1.44, 0.016, 0.10, 0, 0.852, -0.345, LAC);                                         // the shelf the desk stands on (over the action)
  {
    // fretwork: two rows of narrow arched slots either side of a plain middle
    const W = 0.9, H = 0.31, slot = (cx, y0, w, h) => { const p = [[cx - w / 2, y0], [cx + w / 2, y0]]; for (let i = 0; i <= 6; i++) { const a = i / 6 * PI; p.push([cx + Math.cos(a) * w / 2, y0 + h + Math.sin(a) * w / 2]); } return p; };
    const cut = []; for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const cx = s * (0.11 + i * 0.033); cut.push(slot(cx, 0.05, 0.014, 0.09), slot(cx, 0.17, 0.014, 0.07)); }
    const dm = mtx(0, 0.872, -0.322, -0.21, 0, 0);
    b.add(extrude([[-W / 2, 0], [W / 2, 0], [W / 2, H - 0.03], [W / 2 - 0.03, H], [-W / 2 + 0.03, H], [-W / 2, H - 0.03]], 0.016, cut, { bevel: 0.002 }), dm.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.008)), LAC);
    b.box(W, 0.018, 0.055, 0, 0.872, -0.30, LAC);                                          // its ledge
    for (const x of [-0.3, 0.3]) b.box(0.02, 0.2, 0.02, x, 0.95, -0.37, LAC, { rx: 0.5 });  // the struts behind
  }
  // ---- the keys (they turn on their balance point, hidden under the fallboard)
  b.tag = 'keys'; const kp = i => [PIVOT_Y, PIVOT_Z, 1];
  for (const k of KEYS) {
    if (!k.black) {
      const fw = k.x1 - k.x0, h = 0.022, yc = KEY_TOP - h / 2;
      b.box(fw, h, 0.0556, k.cx, yc, -0.0278, IVORY, { key: k.i, piv: kp(k.i) });
      b.box(k.bx1 - k.bx0, h, BLACK_Z0 - KEY_BACK, (k.bx0 + k.bx1) / 2, yc, (BLACK_Z0 + KEY_BACK) / 2 - 0.0002, IVORY, { key: k.i, piv: kp(k.i) });
      b.box(fw - 0.001, 0.016, 0.003, k.cx, KEY_TOP - 0.03, -0.0015, IVORY, { key: k.i, piv: kp(k.i) });   // the key's front skirt below
    } else {
      const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const sx = Math.sign(p.getX(i)), sy = p.getY(i) > 0, sz = p.getZ(i) > 0;
        const hw = (sy ? BLACK_TOPW : BLACK_W) / 2, y = sy ? k.top : KEY_TOP - 0.006, z = sz ? (sy ? BLACK_Z0 - 0.009 : BLACK_Z0) : KEY_BACK;
        p.setXYZ(i, k.cx + sx * hw, y, z);
      }
      g.deleteAttribute('normal'); g.computeVertexNormals();
      b.add(g, new THREE.Matrix4(), EBONY, k.i, kp(k.i));
    }
  }
  // ---- the lid, up on its long stick (the front fold lies back on top of it), and its hinges
  b.tag = 'lid'; const lidM = new THREE.Matrix4().makeTranslation(LID_HINGE.x, LID_HINGE.y, 0).multiply(new THREE.Matrix4().makeRotationZ(LID_ANGLE)).multiply(new THREE.Matrix4().makeTranslation(-LID_HINGE.x, -LID_HINGE.y, 0));
  plan(b, clipZ(closed, -0.48, true), RIM_TOP, LID_T, LAC, [], { m: lidM, bevel: 0.004, curve: 4 });
  b.tag = 'fold'; plan(b, clipZ(closed, -0.48, false).map(([x, z]) => [x, -0.96 - z]).reverse(), RIM_TOP + LID_T + 0.001, LID_T * 0.9, LAC, [], { m: lidM, bevel: 0.003, curve: 4 });
  b.tag = 'stick'; for (const z of [-0.62, -1.2, -1.75]) b.box(0.01, 0.03, 0.07, -0.78, RIM_TOP + 0.01, z, BRASS);
  {
    const zs = -0.98, xr = (out.filter(p => p[0] > 0).reduce((a, p) => Math.abs(p[1] - zs) < Math.abs(a[1] - zs) ? p : a, [0, 0]))[0] - RIM_T / 2;
    const base = new THREE.Vector3(xr, RIM_TOP, zs), top = new THREE.Vector3(xr - 0.02, RIM_TOP, zs).applyMatrix4(lidM);
    b.rod(base, top, 0.011, LAC, 10);
    b.cyl(0.016, 0.016, 0.02, base.x, base.y + 0.008, base.z, BRASS); b.cyl(0.018, 0.018, 0.012, top.x, top.y, top.z, BRASS, { rz: LID_ANGLE });
  }
  // ---- the legs: tapered, a collar, brass ferrules and casters
  b.tag = 'legs'; for (const [x, z] of [[-0.64, -0.30], [0.64, -0.30], [-0.33, -1.98]]) {
    b.box(0.15, 0.06, 0.15, x, CASE_Y0 - 0.03, z, LAC);
    b.add(new THREE.LatheGeometry([[0.036, 0.105], [0.04, 0.115], [0.042, 0.20], [0.048, 0.33], [0.054, 0.46], [0.058, 0.50], [0.066, 0.505], [0.066, 0.525], [0.058, 0.53], [0.062, 0.57]].map(p => V2(p[0], p[1])), 16), mtx(x, 0, z), LAC);
    b.add(new THREE.LatheGeometry([[0.001, 0.075], [0.034, 0.075], [0.037, 0.08], [0.037, 0.108], [0.03, 0.11]].map(p => V2(p[0], p[1])), 14), mtx(x, 0, z), BRASS);
    b.box(0.03, 0.04, 0.045, x, 0.058, z + 0.012, BRASS);
    b.cyl(0.033, 0.033, 0.022, x, 0.034, z + 0.024, BRASS, { rz: PI / 2, seg: 16 });
  }
  // ---- the lyre and its three pedals (left: soft, middle: sostenuto, right: sustain)
  {
    b.tag = 'lyre'; const z = -0.38;
    b.box(0.36, 0.035, 0.09, 0, 0.6075, z, LAC);
    for (const s of [-1, 1]) {
      const c = new THREE.CatmullRomCurve3([[0.13, 0.615], [0.165, 0.52], [0.16, 0.40], [0.12, 0.27], [0.10, 0.16], [0.11, 0.12]].map(([x, y]) => new THREE.Vector3(s * x, y, z)));
      b.add(new THREE.TubeGeometry(c, 24, 0.016, 8, false), new THREE.Matrix4(), LAC);
      b.rod(new THREE.Vector3(s * 0.12, 0.11, z - 0.04), new THREE.Vector3(s * 0.2, CASE_Y0, -0.85), 0.011, LAC);   // the braces back to the case
    }
    for (const x of [-0.055, 0, 0.055]) b.cyl(0.005, 0.005, 0.47, x, 0.375, z, BRASS, { seg: 6 });
    b.box(0.31, 0.06, 0.13, 0, 0.10, z, LAC, {});
    const pedal = [[-0.40, 0.093], [-0.215, 0.088], [-0.192, 0.095], [-0.186, 0.106], [-0.197, 0.112], [-0.24, 0.104], [-0.40, 0.105]];
    for (const [x, key] of [[-0.06, -1], [0, -1], [0.06, 88]]) side(b, pedal, x - 0.015, 0.03, BRASS, { bevel: 0.002, key, piv: [0.098, -0.40, 1] });
  }
  // ---- the bench: black lacquer legs, a buttoned leather top
  {
    b.tag = 'bench'; const z = 0.43, y = 0.50;
    b.box(0.82, 0.07, 0.36, 0, y - 0.035, z, LAC, {});
    b.add(new THREE.BoxGeometry(0.80, 0.045, 0.34, 8, 1, 4), mtx(0, y + 0.02, z), LEATHER);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(new THREE.LatheGeometry([[0.02, 0], [0.026, 0.04], [0.024, 0.2], [0.03, 0.38], [0.028, 0.43]].map(p => V2(p[0], p[1])), 10), mtx(sx * 0.36, 0.0, z + sz * 0.14), LAC);
    for (const sx of [-1, 1]) b.box(0.03, 0.1, 0.3, sx * 0.36, 0.09, z, LAC);
  }
  return { geo: b.build(), out, inner, plateP, tags: b.tags };
}

// ------------------------------------------------------------------ the material: lacquer and the rest in one, the moving parts in the vertex shader
function pianoMaterial(env) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, metalness: 1, roughness: 1, clearcoat: 1, clearcoatRoughness: 0.04, specularIntensity: 0.35, envMap: env, envMapIntensity: 1.5 });
  m.name = 'piano:main';
  const uKey = { value: Array.from({ length: 23 }, () => new THREE.Vector4(0, 0, 0, 0)) };
  m.userData.uKey = uKey;
  m.onBeforeCompile = sh => {
    sh.uniforms.uKey = uKey;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aKey; attribute vec3 aPiv; attribute vec3 aMat; uniform vec4 uKey[23]; varying vec3 vMat;
float pianoAngle() {
  if (aKey < -0.5) return 0.0;
  int k = int(aKey + 0.5); vec4 q = uKey[k / 4]; int j = k - (k / 4) * 4;
  float a = j == 0 ? q.x : (j == 1 ? q.y : (j == 2 ? q.z : q.w));
  if (aPiv.z < 0.0) a = max(a, uKey[22].w);
  return a * abs(aPiv.z);
}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
vMat = aMat; float pkA = pianoAngle(), pkC = cos(pkA), pkS = sin(pkA);
objectNormal = vec3(objectNormal.x, objectNormal.y * pkC - objectNormal.z * pkS, objectNormal.y * pkS + objectNormal.z * pkC);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ float pry = transformed.y - aPiv.x, prz = transformed.z - aPiv.y; transformed.y = aPiv.x + pry * pkC - prz * pkS; transformed.z = aPiv.y + pry * pkS + prz * pkC; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMat;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.x;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.y;')
      .replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment.replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat * vMat.z;'));
  };
  m.customProgramCacheKey = () => 'grand-piano-1';
  return m;
}
// The room as the piano sees it, for its reflections and its light: warm walls, a dark floor, and every
// lamp in the room as a hot spot where it really is (the map's lamps are baked, so nothing else lights it).
const ENV_W = 256, ENV_H = 128;
function roomEnv(center, lamps) {
  const data = new Uint16Array(ENV_W * ENV_H * 4), H = THREE.DataUtils.toHalfFloat, L = [];
  for (const l of lamps) {
    const dx = l.x - center.x, dy = l.y - center.y, dz = l.z - center.z, d = Math.hypot(dx, dy, dz) || 1, big = l.p >= 2.5;
    const core = Math.max(0.035, Math.atan((big ? 0.45 : 0.16) / d)), fall = Math.max(1, d * d / 9);
    L.push({ x: dx / d, y: dy / d, z: dz / d, r: l.r, g: l.g, b: l.b, c2: core * core, h2: (core * 3) ** 2, pc: 10 * l.p / fall, ph: 0.22 * l.p / fall });
  }
  for (let j = 0; j < ENV_H; j++) {
    const lat = ((j + 0.5) / ENV_H - 0.5) * PI, y = Math.sin(lat), cl = Math.cos(lat);
    for (let i = 0; i < ENV_W; i++) {
      const th = ((i + 0.5) / ENV_W - 0.5) * TAU, x = Math.cos(th) * cl, z = Math.sin(th) * cl;
      const fl = clamp((-y - 0.05) * 4, 0, 1), ce = clamp((y - 0.45) * 3, 0, 1), wa = 1 - fl - ce;
      let r = 0.03 * fl + 0.085 * wa + 0.05 * ce, g = 0.013 * fl + 0.052 * wa + 0.038 * ce, b = 0.006 * fl + 0.027 * wa + 0.025 * ce;
      for (const l of L) {
        const c = x * l.x + y * l.y + z * l.z; if (c < 0.5) continue;
        const a2 = 2 * (1 - c), k = l.pc * Math.exp(-a2 / l.c2) + l.ph * Math.exp(-a2 / l.h2);
        r += l.r * k; g += l.g * k; b += l.b * k;
      }
      const o = (j * ENV_W + i) * 4; data[o] = H(r); data[o + 1] = H(g); data[o + 2] = H(b); data[o + 3] = H(1);
    }
  }
  const t = new THREE.DataTexture(data, ENV_W, ENV_H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
// a soft contact shadow on the floor under the case and the legs
function shadowDecal(out) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 320; const g = c.getContext('2d');
  const X = x => (x + 1.0) / 2.0 * 256, Z = z => (z + 2.45) / 2.6 * 320;
  g.filter = 'blur(10px)'; g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); out.forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.closePath(); g.fill();
  g.filter = 'blur(4px)'; g.fillStyle = 'rgba(0,0,0,0.55)'; for (const [x, z] of [[-0.64, -0.30], [0.64, -0.30], [-0.33, -1.98], [0, -0.38]]) { g.beginPath(); g.ellipse(X(x), Z(z), 9, 9, 0, 0, TAU); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.name = 'piano:shadow';
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.6).rotateX(-PI / 2), m);
  mesh.position.set(0, 0.004, 0.15 - 1.3); mesh.renderOrder = 1; mesh.name = 'piano:shadow';
  return mesh;
}

// ------------------------------------------------------------------ the piano in the map
const TIPS = ['thumb3', 'index3', 'middle3', 'ring3', 'little3'], MIDS = ['thumb2', 'index2', 'middle2', 'ring2', 'little2'], TIPLEN = [0.024, 0.02, 0.022, 0.021, 0.018];
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3(), _f = new THREE.Vector3(), NEG_Z = new THREE.Vector3(0, 0, -1);
export function makeGrandPiano(o = {}) { return new GrandPiano(o); }
class GrandPiano {
  constructor(o) {
    const t0 = performance.now();
    this.o = o; this.sfx = o.sfx ?? null; this.kit = o.k ?? null;
    const ry = o.ry ?? 0, x = o.x ?? 0, y = o.y ?? 0, z = o.z ?? 0, c = Math.cos(ry), s = Math.sin(ry);
    // (x, z, ry) are the old placeholder's: its keys faced local -z. The keyboard's front edge sits 0.95 m in front of (x, z).
    const g = this.group = new THREE.Group(); g.name = 'piano';
    g.position.set(x - 0.95 * s, y, z - 0.95 * c); g.rotation.y = ry + PI;
    const B = buildPiano(); this.outline = B.out; this.tags = B.tags;
    this.room = o.room ?? null;
    this.env = roomEnv(this._center(), this._lamps());
    this.mat = pianoMaterial(this.env); this.uKey = this.mat.userData.uKey.value;
    this.mesh = new THREE.Mesh(B.geo, this.mat); this.mesh.name = 'piano:body'; g.add(this.mesh);
    this.shadow = shadowDecal(B.out); g.add(this.shadow);
    (o.parent ?? o.k?.group ?? o.group)?.add(g);
    g.updateMatrixWorld(true);
    this.inv = g.matrixWorld.clone().invert();
    this.pos = new THREE.Vector3(0, 0.95, -1.1).applyMatrix4(g.matrixWorld);   // where the sound comes from (the soundboard)
    this.kb = new THREE.Vector3(0, KEY_TOP, -0.05).applyMatrix4(g.matrixWorld);
    // the case stops you (in small boxes, so you can still walk right up to the keys)
    if (this.kit?.solid) for (let zz = -0.32; zz > -2.3; zz -= 0.42) for (let xx = -0.775; xx < 0.775; xx += 0.39) {
      const cx = xx + 0.195, cz = zz - 0.21; if (!pointIn(B.out.concat([[0.775, -0.2], [-0.775, -0.2]]), cx, cz)) continue;
      const P = [[xx, zz], [xx + 0.39, zz], [xx, zz - 0.42], [xx + 0.39, zz - 0.42]].map(([a, b]) => new THREE.Vector3(a, 0, b).applyMatrix4(g.matrixWorld));
      this.kit.solid(Math.min(...P.map(p => p.x)), y, Math.min(...P.map(p => p.z)), Math.max(...P.map(p => p.x)), y + RIM_TOP, Math.max(...P.map(p => p.z)), { shadow: false });
    }
    // the keys: how far down each is, and whether its note is sounding
    this.keys = KEYS.map(k => ({ k, a: 0, push: 0, down: false, armed: true, spd: 0 }));
    this.probes = new Map(); this.pedal = 0; this.sus = false; this.lastUpdate = 0; this.muted = false; this.mouseKey = -1; this.shift = false;
    this._ondown = e => this._mouse(e, true); this._onup = e => this._mouse(e, false);
    this._onkey = e => { if (e.key === 'Shift') this.shift = e.type === 'keydown'; };
    addEventListener('mousedown', this._ondown, true); addEventListener('mouseup', this._onup, true); addEventListener('keydown', this._onkey); addEventListener('keyup', this._onkey);
    this.born = performance.now();
    this.dog = setInterval(() => {
      // left behind (another map loaded, this one thrown away): tidy up after a few seconds
      if (performance.now() - Math.max(this.lastUpdate, this.born) > 5000) { let o = this.group, sc = false; while (o) { if (o.isScene) sc = true; o = o.parent; } if (!sc) return this.dispose(); }
      if (!this.muted && this.eng && performance.now() - this.lastUpdate > 700) { this.eng.silence(); this.muted = true; for (const s of this.keys) { s.down = false; s.a = 0; } } }, 250);
    this.buildMs = performance.now() - t0;
    this.stats = { tris: B.geo.index.count / 3, verts: B.geo.attributes.position.count, drawCalls: 2, buildMs: Math.round(this.buildMs) };
  }
  _center() { return new THREE.Vector3(0, 1.0, -1.0).applyMatrix4(new THREE.Matrix4().compose(this.group.position, new THREE.Quaternion().setFromEuler(this.group.rotation), _one)); }
  _lamps() {
    const C = this._center(), R = this.room;
    return (this.kit?.lamps ?? []).filter(l => R ? l.x > R[0] && l.x < R[2] && l.z > R[1] && l.z < R[3] && Math.abs(l.y - C.y) < 4 : Math.hypot(l.x - C.x, l.z - C.z) < 10 && Math.abs(l.y - C.y) < 3.5);
  }
  // ---- desktop: click a key (aim with the view's centre, like everything else in the game)
  _mouse(e, down) {
    if (e.button !== 0) return;
    if (!down) { this.mouseKey = -1; return; }
    if (this.inVR || this.paused || !this.cam || performance.now() - this.lastUpdate > 500) return;
    this.cam.getWorldPosition(_o); this.cam.getWorldDirection(_d);
    if (_o.distanceTo(this.kb) > 3.2) return;
    const o = _a.copy(_o).applyMatrix4(this.inv), d = _b.copy(_o).add(_d).applyMatrix4(this.inv).sub(o);
    if (d.y >= -1e-4) return;
    let hit = null;
    const tb = (KEY_TOP + BLACK_H - o.y) / d.y, xb = o.x + d.x * tb, zb = o.z + d.z * tb, kb = keyAt(xb, zb);
    if (kb?.black) hit = kb;
    else { const tw = (KEY_TOP - o.y) / d.y, k = keyAt(o.x + d.x * tw, o.z + d.z * tw); if (k && !k.black) hit = k; }
    if (!hit && d.z < 0 && o.z > 0) { const tf = (0 - o.z) / d.z, yf = o.y + d.y * tf; if (yf < KEY_TOP && yf > KEY_TOP - 0.03) { const k = keyAt(o.x + d.x * tf, -0.001); if (k && !k.black) hit = k; } }
    if (hit) { this.mouseKey = hit.i; this.mouseVel = 0.55 + Math.random() * 0.1; }
  }
  _audio() {
    if (this.eng || !this.sfx) return this.eng;
    const ac = this.sfx.context?.(); if (!ac) return null;
    const em = this.sfx.emitter?.({ ref: 1.8, far: 32 }); if (!em) return null;
    this.emit = em; this.eng = new PianoEngine(ac, em.node, {}); this.eng.warm();
    return this.eng;
  }
  // fingertips (and held tools) near the keyboard, in the piano's frame
  _gather(hands) {
    const P = []; if (!this.inVR || !hands) return P;
    hands.forEach((h, hi) => {
      if (!h || !h.ctrl || !h.active) return;
      _a.copy(h.pos).applyMatrix4(this.inv);
      if (_a.x < -1.0 || _a.x > 1.0 || _a.z < -0.65 || _a.z > 0.5 || _a.y < 0.0 || _a.y > 1.4) return;
      const trig = (h.trigV ?? (h.trigger ? 1 : 0)) > 0.6;
      if (trig && _a.y > 0.55 && _a.z > -0.45 && _a.z < 0.35 && Math.abs(_a.x) < 0.8) this._susHand = true;
      const t = h.held?.type === 'tool' ? h.held.tool : null;
      if (t) { if (t.b?.pos) P.push({ id: hi * 8 + 5, p: _b.copy(t.b.pos).applyMatrix4(this.inv).clone(), r: 0.012 }); return; }
      if (h.held) return;
      const Bn = h.glove?.userData?.bones;
      if (Bn && h.glove.visible !== false) {
        h.glove.updateMatrixWorld(true);
        for (let f = 0; f < 5; f++) {
          const b3 = Bn[TIPS[f]], b2 = Bn[MIDS[f]]; if (!b3 || !b2) continue;
          b3.getWorldPosition(_a); b2.getWorldPosition(_b); _f.subVectors(_a, _b).normalize().multiplyScalar(TIPLEN[f]).add(_a);
          P.push({ id: hi * 8 + f, p: _f.applyMatrix4(this.inv).clone(), r: 0.0075 });
        }
      } else P.push({ id: hi * 8 + 6, p: _f.copy(NEG_Z).applyQuaternion(h.quat).multiplyScalar(0.09).add(h.pos).applyMatrix4(this.inv).clone(), r: 0.01 });
    });
    return P;
  }
  // o: hands (the game's hand list), camera, inVR, paused, walls (between you and the piano)
  update(dt, o = {}) {
    if (this.dead) return;
    dt = clamp(dt || 0.016, 1 / 240, 0.1);
    this.lastUpdate = performance.now(); this.cam = o.camera ?? this.cam; this.inVR = !!o.inVR; this.paused = !!o.paused;
    if (this.muted) { this.muted = false; }
    // the lamps' reflections: the full set, once the map has finished adding them (same size: no shader rebuild)
    if (!this.envFull && this.kit) { this.envFull = true; const L = this._lamps(); if (L.length) { const old = this.env; this.env = this.mat.envMap = roomEnv(this._center(), L); old.dispose(); } }
    let head = null; if (this.cam) head = this.cam.getWorldPosition(_o);
    const far = head ? head.distanceTo(this.kb) : 0;
    this.group.visible = !head || (far < 30 && Math.abs(head.y - 1.5 - this.group.position.y) < 3.2);
    const eng = far < 34 ? this._audio() : this.eng;
    if (this.emit) this.emit.update(this.pos, o.walls ?? 0);
    eng?.tick();
    // the keys
    this._susHand = false;
    const near = far < 2.2, P = near && !this.paused ? this._gather(o.hands) : [], ks = this.keys;
    for (const s of ks) s.push = 0;
    const seen = new Set();
    for (const pr of P) {
      seen.add(pr.id);
      const st = this.probes.get(pr.id) ?? { prev: null, eng: false }, p = pr.p, prev = st.prev && st.prev.distanceTo(p) < 0.1 ? st.prev : null;
      this.probes.set(pr.id, st); st.prev = p;
      // the sustain pedal, pressed with a hand
      if (p.x > 0.03 && p.x < 0.09 && p.y < 0.16 && p.z > -0.36 && p.z < -0.15) this._pedalHand = true;
      const k = keyAt(p.x, p.z);
      if (!k || p.y > k.top + 0.03 || p.y < KEY_TOP - 0.1) { st.eng = false; continue; }
      const s = ks[k.i], lever = p.z - PIVOT_Z, need = clamp((k.top - (p.y - pr.r)) / lever, 0, A_MAX);
      if (need <= 0) { if (p.y - pr.r > k.top + 0.004) st.eng = false; continue; }
      // a key only goes down if the finger came onto it from above (or slid over from the next key, still down)
      if (!st.eng) { const surf = prev ? k.top - (prev.z - PIVOT_Z) * Math.sin(s.a) : -1; if (prev && prev.y - pr.r >= surf - 0.0015) st.eng = true; }
      if (!st.eng) continue;
      s.push = Math.max(s.push, need);
      if (prev) s.spd = Math.max(s.spd, (prev.y - p.y) / dt);
    }
    for (const id of [...this.probes.keys()]) if (!seen.has(id)) this.probes.delete(id);
    if (this.mouseKey >= 0 && !this.inVR) { const s = ks[this.mouseKey]; s.push = A_MAX; if (!s.down) s.spd = -1; }
    const t = eng ? eng.ac.currentTime : 0;
    for (const s of ks) {
      if (s.push >= s.a) s.a = s.push; else s.a = Math.max(s.push, s.a - dt * A_MAX / 0.04);   // the key springs back up in about 40 ms
      if (s.a < 0.55 * A_MAX && !s.armed) { s.armed = true; s.spd = 0; }
      if (s.a >= 0.75 * A_MAX && s.armed) {
        const v = s.spd < 0 ? this.mouseVel ?? 0.6 : clamp(Math.pow(Math.max(0, s.spd - 0.02) / 1.1, 0.65), 0.05, 1);
        eng?.noteOn(s.k.m, v, t); s.down = true; s.armed = false; this.played = (this.played ?? 0) + 1; this.lastVel = v;
      }
      if (s.down && s.a <= 0.4 * A_MAX) { eng?.noteOff(s.k.m, t); s.down = false; }
      if (s.push < 0.3 * A_MAX && !s.down) s.spd = 0;
      this.uKey[s.k.i >> 2].setComponent(s.k.i & 3, s.a);
    }
    // the sustain pedal: a trigger at the keyboard, a hand on the pedal, or Shift on the desktop
    const sus = this._susHand || this._pedalHand || (!this.inVR && this.shift && far < 3.2);
    this._pedalHand = false;
    if (sus !== this.sus) { this.sus = sus; eng?.setSustain(sus, t); }
    this.pedal += ((sus ? 0.09 : 0) - this.pedal) * Math.min(1, dt * 25);
    this.uKey[22].x = this.pedal; this.uKey[22].w = this.pedal / 0.09 * A_MAX;
  }
  // (for tests: press key i (0..87) as if a fingertip at speed spd m/s did it, or let it go)
  press(i, v = 0.6) { const s = this.keys[i]; this._audio(); this.eng?.noteOn(s.k.m, v); s.a = A_MAX; s.down = true; s.armed = false; this.uKey[i >> 2].setComponent(i & 3, s.a); }
  release(i) { const s = this.keys[i]; this.eng?.noteOff(s.k.m); s.down = false; s.armed = true; s.a = 0; this.uKey[i >> 2].setComponent(i & 3, 0); }
  dispose() {
    if (this.dead) return; this.dead = true;
    clearInterval(this.dog);
    removeEventListener('mousedown', this._ondown, true); removeEventListener('mouseup', this._onup, true); removeEventListener('keydown', this._onkey); removeEventListener('keyup', this._onkey);
    this.eng?.dispose(); this.eng = null;
    try { this.emit?.node.disconnect(); } catch { }
    this.group.parent?.remove(this.group);
    this.mesh.geometry.dispose(); this.mat.dispose(); this.env.dispose(); this.shadow.geometry.dispose(); this.shadow.material.map.dispose(); this.shadow.material.dispose();
  }
}
