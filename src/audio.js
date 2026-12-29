// Synthesised sound effects -- no audio files. Weapons, impacts and bodies come
// from sfxgen.js (built sample by sample); menus and music are made here.
import { buffers, warm } from './sfxgen.js?v=66';
import * as GF from './gunfx.js?v=66';   // gunshots and explosions
let ac = null, noiseBuf = null, buzzN = null;

let fxOut = null, verb = null, verbWet = null, verbWant = null, verbKey = '';
// A room's reverb: tail length in seconds and how much of it you hear. null = outdoors, dry.
function impulse(secs, damp) {
  const n = Math.floor(ac.sampleRate * secs), buf = ac.createBuffer(2, n, ac.sampleRate), pre = Math.floor(ac.sampleRate * 0.012);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / (n - pre);
      lp += (Math.random() * 2 - 1 - lp) * (1 - damp * t);   // later echoes get duller
      d[i] = lp * Math.pow(1 - t, 3.2);
    }
  }
  return buf;
}
function ctx() {
  if (!ac) {
    ac = window.__boot?.ac ?? new (window.AudioContext || window.webkitAudioContext)();   // (made on the tap that started the game)
    ac.resume?.();
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // sound effects go through one bus with a reverb send (music and voice chat stay dry)
    // a limiter keeps a room full of gunfire from clipping
    const lim = ac.createDynamicsCompressor();
    lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = 0.002; lim.release.value = 0.15;
    lim.connect(earNode()).connect(softNode()).connect(ac.destination); fxLim = lim;   // (earNode: a close blast dulls your ears; see gunshots below)
    fxOut = ac.createGain(); fxOut.connect(lim);
    verb = ac.createConvolver(); verbWet = ac.createGain(); verbWet.gain.value = 0;
    fxOut.connect(verb).connect(verbWet).connect(lim);
    warm(ac);
    if (verbWant) sfx.reverb(verbWant);
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

function noise(dur, vol, freq, type = 'lowpass', freqEnd = freq) {
  if (!ac) return;
  const t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noiseBuf; src.loopStart = Math.random() * 0.5; src.loop = true;
  f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(fxOut);
  src.start(t); src.stop(t + dur);
}

const later = (ms, fn) => setTimeout(fn, ms);
// ---- small bits of metal (the grenade's pin, ring and spoon). parts: [[Hz, seconds to die away, level]],
// all inharmonic like a real piece of wire; at = seconds from now. Placed in the world if pos is given.
function metal(pos, parts, vol, at = 0) {
  if (!ac) return;
  const t = ac.currentTime + at, out = ac.createGain(); out.gain.value = vol;
  out.connect(pos ? spatial(pos) : fxOut);
  for (const [f, d, k] of parts) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.02);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(k, t + 0.0015); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.02);
  }
}
function hiss(pos, dur, vol, freq, type = 'bandpass', freqEnd = freq, at = 0, q = 1) {
  if (!ac) return;
  const t = ac.currentTime + at, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noiseBuf; src.loopStart = Math.random() * 0.5; src.loop = true;
  f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.004, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(pos ? spatial(pos) : fxOut);
  src.start(t); src.stop(t + dur + 0.02);
}
function tone(type, f0, f1, dur, vol) {
  if (!ac) return;
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(fxOut);
  o.start(t); o.stop(t + dur);
}

// one of the generated sounds (a random variation), optionally placed in the world
function play(name, pos, vol = 1, rate = 1, jitter = 0.05) {
  if (!ac) return null;
  const list = buffers(ac, name);
  if (!list) return null;
  const src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = list[Math.floor(Math.random() * list.length)];
  src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter);
  g.gain.value = vol;
  src.connect(g).connect(pos ? spatial(pos) : fxOut); src.start();
  return src;
}
const GUN_SOUND = { pistol: 'pistol', revolver: 'revolver', smg: 'smg', rifle: 'rifle', shotgun: 'shotgun', sniper: 'sniper', minigun: 'minigun', launcher: 'launcher', rocket: 'rocket', crossbow: 'crossbow', pocket: 'pocket', service: 'service', handcannon: 'handcannon', mpistol: 'mpistol', snub: 'snub', magnum: 'magnum', sawnoff: 'sawnoff', lever: 'lever' };
let sawLoops = null, flameLoop = null; const machines = new Map();
// ---- the chainsaw: a set of engine recordings in sfx/chainsaw/ (pull, start, idle,
// rev up, full revs, under load, rev down, stop) crossfaded by what the saw is doing
const CS = { buf: {}, meta: null, ready: false, loops: null, level: 0, idleAt: 0, revAt: 0, loading: false };
function loadChainsaw() {
  if (CS.loading || !ac) return;
  CS.loading = true;
  fetch('sfx/chainsaw/chainsaw.json').then(r => r.ok ? r.json() : null).then(async meta => {
    if (!meta) return;
    const names = ['pull1', 'pull2', 'pull3', 'pull_start1', 'pull_start2', 'idle', 'revup', 'rev', 'cut', 'revdown', 'stop'];
    await Promise.all(names.map(async n => { try { const r = await fetch('sfx/chainsaw/' + n + '.m4a'); if (r.ok) CS.buf[n] = await ac.decodeAudioData(await r.arrayBuffer()); } catch { /* missing: skipped */ } }));
    CS.meta = meta; CS.ready = !!(CS.buf.idle && CS.buf.rev);
  }).catch(() => {});
}
const csMeta = n => CS.meta?.[n] ?? CS.meta?.loops?.[n] ?? CS.meta?.files?.[n] ?? null;
function csLoop(n) {
  const src = ac.createBufferSource(), g = ac.createGain(), m = csMeta(n);
  src.buffer = CS.buf[n]; src.loop = true;
  if (m?.loopEnd > m?.loopStart) { src.loopStart = m.loopStart; src.loopEnd = m.loopEnd; }
  g.gain.value = 0; src.connect(g).connect(fxOut); src.start(0, m?.loopStart ?? 0);
  return { src, g };
}
function csOne(n, vol = 1) {
  const b = CS.buf[n];
  if (!b) return 0;
  const src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = b; g.gain.value = vol; src.connect(g).connect(fxOut); src.start();
  return b.duration;
}
function loop(name) {
  const src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = buffers(ac, name)[0]; src.loop = true; g.gain.value = 0;
  src.connect(g).connect(fxOut); src.start();
  return { src, g };
}

export const sfx = {
  init() { ctx(); loadVoices(); loadChainsaw(); mfMeta(); },
  // the effects bus (with the room's reverb), for sounds made elsewhere (doors.js, a map's weather)
  bus() { ctx(); return fxOut; },
  // pos: where the gun is (other players and enemies); your own guns are right at your hands
  shot(kind, pos) { gunShot(kind, pos); },   // (gunfx.js; see gunshots below)
  // [gore2] the wet layers on top of a hit. kind: exit | skull | tear | slap | drip; v: how much of it, 0 to 1
  gore(kind, pos, v = 0.5) {
    if (!ac) return;
    const now = ac.currentTime, t = this._wet ??= {}, gap = { exit: 0.05, skull: 0.08, tear: 0.08, slap: 0.06, drip: 0.10 }[kind] ?? 0.05;
    if (now - (t[kind] ?? -9) < gap) return;
    t[kind] = now; pos = { x: pos.x, y: pos.y, z: pos.z };
    const r = (a, b) => a + (b - a) * Math.random();
    // it coming down again all round: a scatter of small taps, thinning out
    const patter = (n, from, over) => { for (let i = 0; i < n; i++) { const k = Math.random(), at = from + over * k * k; hiss(pos, r(0.008, 0.022), r(0.05, 0.16) * (1 - 0.6 * k), r(900, 2600), 'bandpass', r(500, 1100), at, 2.2); } };
    if (kind === 'exit') { play('splat', pos, 0.35 + 0.45 * v, 1.0 - 0.28 * v, 0.1); hiss(pos, 0.10 + 0.12 * v, 0.22 * v, 1500, 'bandpass', 280, 0, 0.9); patter(Math.round(3 + 7 * v), 0.16, 0.5); }
    else if (kind === 'skull') {
      play('snap', pos, 0.5 + 0.4 * v, 0.72, 0.12); play('squish', pos, 0.5 + 0.5 * v, 0.8, 0.1);
      hiss(pos, 0.22, 0.34 * v, 420, 'lowpass', 70, 0, 0.8); hiss(pos, 0.16 + 0.14 * v, 0.28 * v, 2100, 'bandpass', 240, 0.02, 0.9);
      patter(Math.round(6 + 12 * v), 0.2, 0.9);
    } else if (kind === 'tear') { play('rip', pos, 0.3 + 0.5 * v, 0.72, 0.12); hiss(pos, 0.2, 0.12 * v, 700, 'bandpass', 1900, 0, 1.6); }
    else if (kind === 'slap') { play('squish', pos, 0.10 + 0.25 * v, r(1.15, 1.5)); hiss(pos, 0.03, 0.16 * v, 800, 'lowpass', 160, 0, 0.8); }
    else if (kind === 'neck') { play('neck', pos, 0.75 + 0.35 * v, 1, 0.06); patter(3, 0.25, 0.3); }   // [v70] a neck wrung
    else if (kind === 'drip') { const f = r(520, 1150); metal(pos, [[f, 0.035, 0.5], [f * 1.5, 0.02, 0.25]], 0.05 + 0.06 * v); hiss(pos, 0.010, 0.05 * v, 2400, 'bandpass', 1200, 0, 2); }
  },
  squish(pos) { play('squish', pos, 0.8); },
  splat(pos) { play('splat', pos); },
  thud(pos) { play('punchBody', pos, 0.9); },
  slice(pos) { play('cut', pos); play('swingMedium', pos, 0.5); },
  boom(pos, R = 5, kind = 'grenade') { gunBoom(pos, R, kind); },   // kind: grenade | barrel | rocket
  spawn() { tone('sine', 400, 1200, 0.12, 0.25); tone('triangle', 800, 1600, 0.1, 0.12); },
  tick() { tone('square', 1100, 1100, 0.03, 0.08); },
  // a grenade's pin coming out: the split pin rasps through the fuse, then the ring tinks
  pin(pos) {
    hiss(pos, 0.045, 0.16, 3800, 'bandpass', 2200, 0, 2.5);
    hiss(pos, 0.012, 0.4, 7000, 'highpass', 7000, 0.04);
    metal(pos, [[3320, 0.26, 0.5], [5170, 0.17, 0.34], [7480, 0.1, 0.22], [9930, 0.06, 0.14]], 0.3, 0.04);
  },
  // the spoon flying off: the striker snaps over (a hard click and the spring's ping),
  // the primer pops, and the delay fuse fizzes quietly
  spoon(pos) {
    hiss(pos, 0.014, 0.6, 2600, 'bandpass', 2600, 0, 1.4);
    metal(pos, [[1730, 0.42, 0.45], [2610, 0.3, 0.3], [4390, 0.16, 0.2], [6070, 0.09, 0.1]], 0.32);
    hiss(pos, 0.03, 0.45, 900, 'lowpass', 300, 0.035);
    hiss(pos, 0.9, 0.05, 5200, 'bandpass', 3200, 0.06, 0.8);
  },
  // a pin or a spoon landing
  clink(pos, vol = 1) { metal(pos, [[4210 + Math.random() * 600, 0.09, 0.5], [6800 + Math.random() * 800, 0.05, 0.3]], 0.16 * vol); },
  click() { noise(0.018, 0.22, 2600, 'bandpass'); noise(0.035, 0.1, 700); },   // a plastic button
  // the taser: the gas charge throwing the probes, then the current: a hard snapping crackle about
  // twenty times a second. zap() returns a function that cuts it off early.
  // [v71] machines that keep running: one loop each, made when it's first heard, let go when it stops. key: whose,
  // level 0..1, rate: how fast it's turning
  machine(key, kind, pos, level, rate = 1) {
    if (!ac) return; let m = machines.get(key); const t = ac.currentTime;
    if (m && (level < 0.004 || (kind && m.kind !== kind))) { machines.delete(key); m.g.gain.setTargetAtTime(0, t, 0.12); const q = m; setTimeout(() => { for (const s of q.src) { try { s.stop(); } catch { /* done */ } } q.g.disconnect(); q.pan.disconnect(); }, 900); m = null; }
    if (level < 0.004 || !kind) return;
    if (!m) { m = { kind, src: [], osc: [], g: ac.createGain(), pan: ac.createStereoPanner(), lv: 0 }; m.g.gain.value = 0; m.pan.connect(m.g).connect(fxOut); machines.set(key, m);
      const N = (type, f, v, Q = 0.8) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = Q; g.gain.value = v; s.connect(b).connect(g).connect(m.pan); s.start(0, Math.random() * 0.4); m.src.push(s); return g; };
      const O = (type, f, v, lp) => { const o = ac.createOscillator(), b = ac.createBiquadFilter(), g = ac.createGain(); o.type = type; o.frequency.value = f; b.type = 'lowpass'; b.frequency.value = lp; g.gain.value = v; o.connect(b).connect(g).connect(m.pan); o.start(); m.src.push(o); m.osc.push([o, f]); return g; };
      const wob = (g, hz, d) => { const o = ac.createOscillator(), q = ac.createGain(); o.frequency.value = hz; q.gain.value = d; o.connect(q).connect(g.gain); o.start(); m.src.push(o); };
      if (kind === 'train') { N('lowpass', 150, 3.2); N('lowpass', 420, 0.8); N('bandpass', 2700, 0.16, 2); wob(N('bandpass', 900, 0.4, 1.2), 5.2, 0.35); O('sawtooth', 41, 0.22, 160); }
      else if (kind === 'motor') { O('sawtooth', 58, 0.24, 320); O('sine', 116, 0.1, 400); N('lowpass', 380, 0.35); }
      else if (kind === 'grind') { O('sawtooth', 52, 0.34, 420); N('lowpass', 480, 0.7); wob(N('bandpass', 1100, 0.5, 1.4), 11, 0.4); wob(N('bandpass', 520, 0.8, 1), 7.3, 0.5); }
      else if (kind === 'belt') { N('bandpass', 260, 0.5, 1); wob(N('bandpass', 760, 0.2, 2), 3.1, 0.14); }
      else if (kind === 'bandsaw') { O('sawtooth', 118, 0.13, 900); O('sine', 236, 0.08, 900); N('bandpass', 3400, 0.22, 1.6); N('lowpass', 300, 0.3); }
      else if (kind === 'bonesaw') { O('sawtooth', 196, 0.16, 1900); O('square', 98, 0.06, 700); N('bandpass', 4300, 0.16, 1.5); }
      else if (kind === 'bonecut') { O('sawtooth', 160, 0.17, 1500); N('bandpass', 2300, 0.6, 1.2); wob(N('bandpass', 1200, 0.4, 1.4), 23, 0.3); } }
    const dx = pos.x - listener.x, dz = pos.z - listener.z, dist = Math.hypot(dx, dz, pos.y - listener.y); m.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, Math.sin(Math.atan2(dx, -dz) + listener.yaw))) * Math.min(1, dist), t, 0.06);
    m.g.gain.setTargetAtTime(level / (1 + dist * 0.28), t, 0.07); for (const [o, f] of m.osc) o.frequency.setTargetAtTime(f * Math.max(0.2, rate), t, 0.1);
  },
  horn(pos) { if (!ac) return; const t = ac.currentTime, out = spatial(pos), g = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.1, t + 0.06); g.gain.setValueAtTime(1.1, t + 1.15); g.gain.linearRampToValueAtTime(0, t + 1.45); lp.connect(g).connect(out); for (const f of [277, 329, 415, 554]) { const o = ac.createOscillator(), q = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.006); q.gain.value = 0.2; o.connect(q).connect(lp); o.start(t); o.stop(t + 1.5); } },
  clunk(pos) { play('metalHit', pos, 0.5, 0.6); tone('triangle', 92, 44, 0.12, 0.35 / (1 + Math.hypot(pos.x - listener.x, pos.z - listener.z) * 0.3)); },
  railZap(pos) { const k = 1 / (1 + Math.hypot(pos.x - listener.x, pos.z - listener.z) * 0.3); noise(0.35, 0.6 * k, 5200, 'bandpass', 2400); for (let i = 0; i < 6; i++) setTimeout(() => noise(0.02, 0.7 * k, 6500, 'highpass'), i * 42); tone('sawtooth', 120, 96, 0.3, 0.22 * k); },
  ecg(pos, flat) { if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = flat ? 890 : 980; const n = flat ? 3.2 : 0.085; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(flat ? 0.1 : 0.14, t + 0.006); g.gain.setValueAtTime(flat ? 0.1 : 0.14, t + n - 0.02); g.gain.linearRampToValueAtTime(0, t + n); o.connect(g).connect(spatial(pos)); o.start(t); o.stop(t + n + 0.02); },
  defib() { tone('sine', 78, 32, 0.22, 0.95); noise(0.05, 0.6, 2200, 'lowpass', 300); noise(0.09, 0.25, 6800, 'highpass'); },
  // [v71] the bosses: something heavy coming down, a big man's boots, the air a cleaver moves, the bell by the ring
  slam(pos) { if (!ac) return; const k = 1 / (1 + Math.hypot(pos.x - listener.x, pos.z - listener.z) * 0.16); tone('sine', 74, 24, 0.55, 1.1 * k); noise(0.4, 1.2 * k, 520, 'lowpass', 70); noise(0.09, 0.7 * k, 1900, 'lowpass', 300); later(70, () => noise(0.7, 0.25 * k, 900, 'bandpass', 260)); },
  stepBig(pos, vol = 1) { if (!ac) return; const k = vol / (1 + Math.hypot(pos.x - listener.x, pos.z - listener.z) * 0.24); tone('sine', 66, 30, 0.2, 0.75 * k); noise(0.13, 0.6 * k, 420, 'lowpass', 90); noise(0.05, 0.16 * k, 2400, 'bandpass', 1200); },
  whoosh(pos) { play('swingHeavy', pos, 1, 0.72); },
  bell(pos, n = 3) { if (!ac) return; const out = spatial(pos); for (let i = 0; i < n; i++) { const t = ac.currentTime + i * 0.34; for (const [f, v, d] of [[1046, 0.34, 1.7], [2093, 0.16, 1.1], [2794, 0.12, 0.7], [4310, 0.07, 0.35], [523, 0.1, 1.9]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05); } } },
  // [v71] the toys
  nail() { noise(0.035, 0.75, 3200, 'bandpass', 1100); noise(0.09, 0.4, 700, 'lowpass', 160); tone('triangle', 170, 60, 0.05, 0.3); later(45, () => noise(0.06, 0.12, 5200, 'highpass')); },
  hookShot() { noise(0.05, 0.6, 1900, 'lowpass', 420); noise(0.4, 0.22, 2600, 'bandpass', 900); tone('triangle', 130, 48, 0.12, 0.4); },
  gravOn() { tone('sine', 52, 96, 0.5, 0.35); noise(0.5, 0.1, 260, 'lowpass', 900); }, gravGo() { noise(0.22, 0.5, 420, 'lowpass', 90); tone('sine', 120, 34, 0.3, 0.55); },
  trapSnap(pos) { play('bash', pos, 0.9, 1.25); play('snap', pos, 1); noise(0.03, 0.7, 4600, 'bandpass', 2300); tone('triangle', 820, 610, 0.18, 0.12); },
  creak(pos) { noise(0.5, 0.18, 380, 'bandpass', 210); later(180, () => noise(0.35, 0.14, 300, 'bandpass', 460)); },
  taserPop() { noise(0.05, 0.5, 1600, 'lowpass', 500); noise(0.012, 0.5, 4200, 'bandpass'); later(25, () => noise(0.25, 0.06, 5000, 'highpass')); },
  zap(dur = 5, vol = 0.55) {
    if (!ac) return () => {};
    const t0 = ac.currentTime, n = Math.floor(dur * 19), srcs = [];
    for (let i = 0; i < n; i++) {
      const t = t0 + i / 19 + Math.random() * 0.006, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = noiseBuf; src.loopStart = Math.random() * 0.5; src.loop = true;
      f.type = 'bandpass'; f.frequency.value = 2400 + Math.random() * 2600; f.Q.value = 0.7;
      const v = vol * (0.7 + Math.random() * 0.3);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.0008); g.gain.exponentialRampToValueAtTime(0.001, t + 0.011);
      src.connect(f).connect(g).connect(fxOut); src.start(t); src.stop(t + 0.014); srcs.push(src);
    }
    // under the snaps, the hum of the circuit
    const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = 19 * 6;
    og.gain.setValueAtTime(0.0001, t0); og.gain.linearRampToValueAtTime(vol * 0.05, t0 + 0.02); og.gain.setValueAtTime(vol * 0.05, t0 + dur - 0.02); og.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    o.connect(og).connect(fxOut); o.start(t0); o.stop(t0 + dur); srcs.push(o);
    return () => { const now = ac.currentTime; for (const x of srcs) { try { x.stop(now); } catch { /* already done */ } } };
  },
  // reloading: small steel parts sliding and locking (all synthesised)
  dry() { noise(0.012, 0.35, 4200, 'bandpass'); tone('square', 2400, 1800, 0.012, 0.04); },   // the hammer falling on nothing
  magOut() { noise(0.02, 0.45, 3000, 'bandpass'); later(40, () => noise(0.07, 0.16, 1300, 'bandpass', 600)); },
  magIn() { noise(0.05, 0.14, 900, 'bandpass', 2200); later(55, () => { noise(0.018, 0.6, 3500, 'bandpass'); tone('triangle', 1900, 1500, 0.035, 0.12); }); },
  rack() { noise(0.08, 0.32, 1800, 'bandpass', 900); later(110, () => { noise(0.025, 0.6, 3800, 'bandpass'); tone('triangle', 2300, 1700, 0.045, 0.12); }); },
  pump() { noise(0.09, 0.38, 1100, 'bandpass', 700); later(140, () => { noise(0.09, 0.42, 900, 'bandpass', 1500); later(70, () => noise(0.02, 0.5, 3200, 'bandpass')); }); },
  shellIn() { noise(0.045, 0.24, 1400, 'bandpass', 2600); later(35, () => tone('triangle', 1400, 1200, 0.03, 0.1)); },
  cylOpen() { noise(0.03, 0.4, 2600, 'bandpass'); tone('triangle', 1600, 1400, 0.05, 0.08); },
  cylClose() { noise(0.02, 0.6, 3000, 'bandpass'); tone('triangle', 1200, 1000, 0.05, 0.12); },
  casings(n = 6) { for (let i = 0; i < n; i++) later(260 + i * (35 + Math.random() * 30), () => { tone('sine', 3600 + Math.random() * 900, 3300, 0.14, 0.045); noise(0.01, 0.08, 5200, 'bandpass'); }); },   // brass on the floor
  // a flock going up: a flurry of soft feathered flaps, from where the birds are
  wings(pos, n = 4, big = false, quiet = false) {
    if (!ac) return;
    const out = spatial(pos), t0 = ac.currentTime, flaps = Math.min(24, (quiet ? 2 : 4) + n * (quiet ? 1 : 3));
    for (let i = 0; i < flaps; i++) {
      const t = t0 + Math.random() * 0.75 * (0.3 + i / flaps), src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = noiseBuf; src.loopStart = Math.random() * 0.5; src.loop = true;
      f.type = 'bandpass'; f.frequency.value = (big ? 650 : 1500) * (0.7 + Math.random() * 0.7); f.Q.value = 0.8;
      const v = (big ? 0.2 : 0.11) * (quiet ? 0.4 : 1) * (1 - i / flaps * 0.6), d = big ? 0.09 : 0.05;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + d * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      src.connect(f).connect(g).connect(out); src.start(t); src.stop(t + d + 0.02);
    }
  },
  // flies round your head: a thin wavering buzz, louder the more of them and the closer
  buzz(level) {
    if (!ac || !fxOut) return;
    if (!buzzN) {
      if (level < 0.01) return;
      const o = ac.createOscillator(), o2 = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = 'sawtooth'; o.frequency.value = 205; o2.type = 'sawtooth'; o2.frequency.value = 233; lfo.frequency.value = 5.3; lg.gain.value = 16;
      lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
      f.type = 'bandpass'; f.frequency.value = 850; f.Q.value = 1.1; g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g).connect(fxOut); o.start(); o2.start(); lfo.start();
      buzzN = { g, o, o2, f };
    }
    const t = ac.currentTime;
    buzzN.g.gain.setTargetAtTime(Math.min(1, level) * 0.045, t, 0.15);
    if (Math.random() < 0.05) { buzzN.o.frequency.setTargetAtTime(180 + Math.random() * 50, t, 0.25); buzzN.o2.frequency.setTargetAtTime(215 + Math.random() * 45, t, 0.25); buzzN.f.frequency.setTargetAtTime(650 + Math.random() * 500, t, 0.2); }
  },
  hurt() { play('hurt', null, 0.9); },
  wave() { tone('square', 330, 330, 0.12, 0.2); setTimeout(() => tone('square', 495, 495, 0.2, 0.2), 140); },
  // a round arriving: 'flesh', 'wall' (sometimes whining off as a ricochet) or 'metal'
  impact(kind, pos, vol = 1) {
    if (kind === 'wall' && Math.random() < 0.22) { play('ricochet', pos, vol * 0.9); return; }
    play(kind === 'metal' ? 'metalHit' : kind, pos, vol);
  },
  // a fist landing: harder and on the face = smack and crunch
  punch(speed, face, pos) {
    const v = Math.min(1.2, 0.45 + speed * 0.13);
    play(face ? (speed > 4.5 ? 'punchCrunch' : 'punchFace') : 'punchBody', pos, v, 1.05 - Math.min(0.15, speed * 0.02));
  },
  // the air a swing moves: weight 0 light, 1 medium, 2 heavy
  swing(weight, speed = 4) { play(['swingLight', 'swingMedium', 'swingHeavy'][weight], null, Math.min(1, 0.35 + speed * 0.08), 0.9 + Math.min(0.3, speed * 0.03), 0.08); },
  bash(pos, vol = 1) { play('bash', pos, vol); },
  stab(pos) { play('stab', pos); },
  snap(pos, vol = 1) { play('snap', pos, vol, 1, 0.12); },
  rip(pos, hard = 0.5) { play('rip', pos, 0.35 + hard * 0.65, 0.85 + hard * 0.3, 0.12); },
  wrench(pos) { play('wrench', pos, 1.1, 1, 0.08); },
  hammer(pos, vol = 1) { play('hammer', pos, vol, 1, 0.06); },
  rasp(bone, pos, speed) { play(bone ? 'sawBone' : 'sawFlesh', pos, Math.min(1, 0.35 + speed * 0.3), 0.85 + Math.min(0.4, speed * 0.16), 0.06); },
  cut(pos) { play('cut', pos); },
  // a body hitting the floor; strength ~ how fast it landed
  bodyfall(pos, strength = 1) { play('bodyfall', pos, Math.min(1.2, 0.3 + strength * 0.25), 1.05 - Math.min(0.2, strength * 0.04)); },
  // flamethrower roar while it's firing
  flame(on) {
    if (!ac || (!flameLoop && !on)) return;
    flameLoop ??= loop('flame');
    flameLoop.g.gain.setTargetAtTime(on ? 0.55 : 0, ac.currentTime, on ? 0.04 : 0.12);
  },
  // level: 0 off, 1 idling in the hand, 2 revving; cutting = biting into something
  saw(level, cutting) {
    if (CS.ready) {
      CS.loops ??= { idle: csLoop('idle'), rev: csLoop('rev'), cut: CS.buf.cut ? csLoop('cut') : null, grind: loop('sawGrind') };
      const t = ac.currentTime, L = CS.loops;
      if (level !== CS.level) {
        if (CS.level === 1 && level === 2) CS.revAt = t + csOne('revup', 0.95) * 0.72;
        if (CS.level === 2 && level === 1) CS.idleAt = t + csOne('revdown', 0.95) * 0.8;
        if (CS.level === 0 && level === 2) CS.revAt = t;
        CS.level = level;
      }
      const idle = level === 1 && t >= CS.idleAt, rev = level === 2 && t >= CS.revAt, load = rev && cutting && !!L.cut;
      L.idle.g.gain.setTargetAtTime(idle ? 0.5 : 0, t, idle ? 0.06 : 0.03);
      L.rev.g.gain.setTargetAtTime(rev && !load ? 0.62 : 0, t, 0.05);
      L.cut?.g.gain.setTargetAtTime(load ? 0.7 : 0, t, 0.06);
      L.grind.g.gain.setTargetAtTime(cutting && level === 2 ? 0.22 : 0, t, 0.04);
      return;
    }
    if (!ac || (!sawLoops && !level)) return;
    sawLoops ??= { engine: loop('sawEngine'), grind: loop('sawGrind') };
    const t = ac.currentTime, { engine, grind } = sawLoops;
    // the engine note follows the revs; cutting drags it down a little
    engine.src.playbackRate.setTargetAtTime(level === 2 ? (cutting ? 1.85 + Math.random() * 0.15 : 2.45) : 1, t, level === 2 ? 0.12 : 0.25);
    engine.g.gain.setTargetAtTime(level === 2 ? 0.42 : level === 1 ? 0.16 : 0, t, 0.05);
    grind.g.gain.setTargetAtTime(cutting && level === 2 ? 0.45 : 0, t, 0.04);
  },
  // a pull on the starter cord; starts = this one catches
  sawPull(pos, starts) {
    if (!CS.ready) return;
    const n = starts ? 'pull_start' + (1 + Math.floor(Math.random() * 2)) : 'pull' + (1 + Math.floor(Math.random() * 3));
    const d = csOne(n, 1);
    if (starts) { CS.idleAt = ac.currentTime + Math.max(0, d - 0.3); CS.level = 1; }
  },
  sawReady() { return CS.ready; },
  context() { return ac; },
  // a sound source that stays somewhere (a TV): feed `node`, call update(pos) every frame
  // A sound that lives somewhere in the room (the TV). It falls off with distance like a
  // real speaker, goes duller far away, is muffled and quieter through each wall in the
  // way (occl = how many), and is silent past `far`.
  emitter({ ref = 1.3, far = 17 } = {}) {
    if (!ac) return null;
    const inp = ac.createGain(), lp = ac.createBiquadFilter(), pan = ac.createStereoPanner(), g = ac.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 18000; lp.Q.value = 0.4; g.gain.value = 0;
    inp.connect(lp).connect(pan).connect(g).connect(fxOut);
    return { node: inp, update(p, occl = 0) {
      const dx = p.x - listener.x, dz = p.z - listener.z, dist = Math.hypot(dx, dz, p.y - listener.y), ang = Math.atan2(dx, -dz) + listener.yaw, t = ac.currentTime;
      let k = ref / Math.max(ref, ref + (dist - ref) * 1.15);                  // inverse distance from a speaker-sized source
      k *= Math.max(0, Math.min(1, (far - dist) / (far * 0.35)));              // and gone well before the far side of the map
      k *= Math.pow(0.3, occl);                                                // each wall takes most of it
      const cut = occl >= 2 ? 520 : occl >= 1 ? 1000 : Math.max(5500, 18000 - dist * 650);   // walls eat the highs; so does distance
      pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, Math.sin(ang))) * (occl ? 0.4 : 0.9), t, 0.06);   // through a wall it comes from round the doorway, roughly
      lp.frequency.setTargetAtTime(cut, t, 0.08); g.gain.setTargetAtTime(k, t, 0.08);
    } };
  },
  sawStop() { if (CS.ready) { csOne('stop', 0.9); CS.level = 0; } },
  beep() { tone('square', 660, 880, 0.08, 0.15); },
  // ---- the tutorial's doors (made here, nothing recorded)
  // the door buzzer: a relay clacks, then a harsh mains buzz (two detuned saws and a square on
  // 120 Hz, clipped hard and pushed through a tinny speaker band), then the relay lets go
  buzzer(dur = 1.15) {
    ctx(); const t = ac.currentTime + 0.02, end = t + dur;
    const sh = ac.createWaveShaper(), curve = new Float32Array(512);
    for (let i = 0; i < 512; i++) { const x = i / 255.5 - 1; curve[i] = Math.tanh(x * 5) * 0.9; }
    sh.curve = curve;
    const hp = ac.createBiquadFilter(), bp = ac.createBiquadFilter(), g = ac.createGain();
    hp.type = 'highpass'; hp.frequency.value = 220; bp.type = 'peaking'; bp.frequency.value = 1350; bp.Q.value = 1.4; bp.gain.value = 9;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.42, t + 0.012); g.gain.setValueAtTime(0.42, end - 0.03); g.gain.linearRampToValueAtTime(0.0001, end);
    for (const [type, f, v] of [['sawtooth', 120, 0.5], ['sawtooth', 120.8, 0.4], ['square', 240, 0.22]]) {
      const o = ac.createOscillator(), og = ac.createGain();
      o.type = type; o.frequency.value = f; og.gain.value = v; o.connect(og).connect(sh);
      o.start(t); o.stop(end + 0.05);
    }
    sh.connect(hp).connect(bp).connect(g).connect(fxOut);
    // the armature rattling in its housing
    const src = ac.createBufferSource(), rf = ac.createBiquadFilter(), rg = ac.createGain(), am = ac.createOscillator(), amg = ac.createGain();
    src.buffer = noiseBuf; src.loop = true; rf.type = 'bandpass'; rf.frequency.value = 3200; rf.Q.value = 2;
    rg.gain.value = 0; am.frequency.value = 120; amg.gain.value = 0.05; am.connect(amg).connect(rg.gain);
    src.connect(rf).connect(rg).connect(fxOut); src.start(t); src.stop(end); am.start(t); am.stop(end);
    noise(0.014, 0.5, 4200, 'bandpass'); later(dur * 1000 + 20, () => noise(0.02, 0.35, 2800, 'bandpass'));
  },
  // a heavy door sliding on its track: the motor whines up, the rollers rumble, it clunks home
  doorSlide(dur = 1.1, shut = false) {
    ctx(); const t = ac.currentTime, end = t + dur;
    const o = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(48, t); o.frequency.linearRampToValueAtTime(74, t + dur * 0.4); o.frequency.linearRampToValueAtTime(60, end);
    lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + 0.12); g.gain.setValueAtTime(0.22, end - 0.15); g.gain.linearRampToValueAtTime(0.0001, end);
    o.connect(lp).connect(g).connect(fxOut); o.start(t); o.stop(end + 0.05);
    const src = ac.createBufferSource(), rf = ac.createBiquadFilter(), rg = ac.createGain();
    src.buffer = noiseBuf; src.loop = true; rf.type = 'lowpass'; rf.frequency.value = 260;
    rg.gain.setValueAtTime(0.0001, t); rg.gain.linearRampToValueAtTime(0.5, t + 0.1); rg.gain.setValueAtTime(0.5, end - 0.12); rg.gain.linearRampToValueAtTime(0.0001, end);
    src.connect(rf).connect(rg).connect(fxOut); src.start(t); src.stop(end + 0.05);
    later(dur * 1000, () => {
      noise(shut ? 0.32 : 0.18, shut ? 0.95 : 0.55, 700, 'lowpass', 90); tone('sine', shut ? 80 : 110, 40, shut ? 0.35 : 0.2, shut ? 0.55 : 0.3);
      if (shut) later(70, () => { noise(0.02, 0.5, 3000, 'bandpass'); tone('triangle', 1500, 1100, 0.04, 0.08); });   // the latch
    });
  },
};

// ---------------------------------------------------------------- music
// Generated on the fly: each track is a tempo, a key, a chord loop and a few
// patterns. The melody is rolled from a fixed seed so a track always sounds the same.
const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10],
};
const TRACKS = [
  { name: 'Chill: Drift', bpm: 74, root: 48, mode: 'major', prog: [0, 5, 3, 4], seed: 11,
    pad: { type: 'triangle', vol: 0.07, notes: [0, 2, 4, 6] }, bass: { type: 'sine', pat: 'x.......x.....x.', vol: 0.2, len: 5 },
    lead: { type: 'sine', vol: 0.09, density: 0.3, len: 5 }, kick: 'x.......x.......', kickVol: 0.3, hat: '..x...x...x...x.', hatVol: 0.03 },
  { name: 'Chill: Lagoon', bpm: 88, root: 53, mode: 'lydian', prog: [0, 2, 3, 0], seed: 23, swing: 0.12,
    pad: { type: 'triangle', vol: 0.06, notes: [0, 2, 4, 6] }, bass: { type: 'sine', pat: 'x.....x...x.....', vol: 0.2, len: 4 },
    lead: { type: 'triangle', vol: 0.08, density: 0.42, len: 3 }, kick: 'x.....x...x.....', kickVol: 0.3, snare: '....x.......x...', snareVol: 0.06, hat: 'x.x.x.x.x.x.x.x.', hatVol: 0.025 },
  { name: 'Suspense: Creep', bpm: 56, root: 38, mode: 'phrygian', prog: [0, 0, 1, 0], seed: 37,
    pad: { type: 'sawtooth', vol: 0.06, cut: 380, oct: 1, notes: [0, 4, 7] }, bass: { type: 'sine', pat: 'x...............', vol: 0.26, len: 14 },
    lead: { type: 'sine', vol: 0.06, density: 0.1, len: 9, oct: 4 }, kick: 'x..x............', kickVol: 0.35 },
  { name: 'Suspense: Stalker', bpm: 66, root: 40, mode: 'minor', prog: [0, 5, 0, 6], seed: 41,
    pad: { type: 'sawtooth', vol: 0.05, cut: 500, oct: 1, notes: [0, 2, 4] }, bass: { type: 'triangle', pat: 'x.......x..x....', vol: 0.2, len: 3 },
    lead: { type: 'square', vol: 0.03, density: 0.13, len: 2, oct: 3 }, kick: 'x.......x..x....', kickVol: 0.3, hat: 'x...x...x...x...', hatVol: 0.035 },
  { name: 'Action: Overdrive', bpm: 142, root: 33, mode: 'minor', prog: [0, 0, 5, 6], seed: 53,
    pad: { type: 'sawtooth', vol: 0.035, cut: 1400, oct: 2, notes: [0, 2, 4] }, bass: { type: 'sawtooth', pat: 'x.x.x.x.x.x.x.x.', vol: 0.13, cut: 700, len: 1.4, oct: 0 },
    lead: { type: 'square', vol: 0.04, density: 0.55, len: 1.5, oct: 3 }, kick: 'x...x...x...x...', kickVol: 0.55, snare: '....x.......x...', snareVol: 0.2, hat: 'x.x.x.x.x.x.x.x.', hatVol: 0.05 },
  { name: 'Action: Bloodrush', bpm: 160, root: 31, mode: 'phrygian', prog: [0, 1, 0, 6], seed: 67,
    pad: { type: 'sawtooth', vol: 0.03, cut: 1600, oct: 2, notes: [0, 4, 7] }, bass: { type: 'sawtooth', pat: 'x.xxx.xxx.xxx.xx', vol: 0.12, cut: 800, len: 0.9, oct: 0 },
    lead: { type: 'sawtooth', vol: 0.035, density: 0.5, len: 1.2, oct: 3 }, kick: 'x..x..x.x..x..x.', kickVol: 0.55, snare: '....x.......x..x', snareVol: 0.2, hat: 'xxxxxxxxxxxxxxxx', hatVol: 0.04 },
  { name: 'Bored: Waiting Room', bpm: 104, root: 48, mode: 'major', prog: [0, 5, 1, 4], seed: 71, swing: 0.1,
    pad: { type: 'triangle', vol: 0.05, notes: [0, 2, 4, 6] }, bass: { type: 'sine', pat: 'x.....x.x.....x.', vol: 0.18, len: 2.5 },
    lead: { type: 'triangle', vol: 0.09, density: 0.45, len: 2.2 }, snare: '...x..x...x..x..', snareVol: 0.025, hat: 'x.xxx.xxx.xxx.xx', hatVol: 0.02 },
  { name: 'Bored: Hold Music', bpm: 92, root: 51, mode: 'major', prog: [0, 3, 4, 0], seed: 83,
    pad: { type: 'sine', vol: 0.07, notes: [0, 2, 4] }, bass: { type: 'triangle', pat: 'x...x...x...x...', vol: 0.14, len: 2.5 },
    lead: { type: 'square', vol: 0.035, density: 0.5, len: 1.8 }, hat: '..x...x...x...x.', hatVol: 0.02 },
];
let musicGain = null, mBus = null, mBuses = 0, mTimer = null, mCur = -1, mStep = 0, mNext = 0, mVol = 0.5, mMelody = null;
let mapSong = null, mapSongOn = null, mWant = -1;   // a map's own song (music.setMapSong), the one playing, the track last asked for

function rng(seed) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function mFreq(tr, deg, oct) {
  const m = MODES[tr.mode], o = Math.floor(deg / 7);
  return 440 * Math.pow(2, (tr.root + m[((deg % 7) + 7) % 7] + 12 * (o + oct) - 69) / 12);
}
function mNote(type, f, t, dur, v, attack, cut, pluck) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + attack);
  if (pluck) g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  else { g.gain.setValueAtTime(v, t + Math.max(attack, dur - 0.06)); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.1); }
  let node = o;
  if (cut) { const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cut; o.connect(lp); node = lp; }
  node.connect(g).connect(mBus);
  o.start(t); o.stop(t + dur + 0.15);
}
function mNoise(t, dur, v, freq, type) {
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noiseBuf; src.loop = true; src.loopStart = Math.random() * 0.5;
  f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  src.connect(f).connect(g).connect(mBus);
  src.start(t); src.stop(t + dur + 0.02);
}
function mKick(t, v) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.22);
  o.connect(g).connect(mBus); o.start(t); o.stop(t + 0.25);
}
function mSchedule() {
  const tr = TRACKS[mCur];
  if (!tr || !ac) return;
  const sd = 60 / tr.bpm / 4, bars = tr.prog.length, sw = tr.swing ?? 0;
  if (mNext < ac.currentTime) mNext = ac.currentTime + 0.05;   // tab was asleep: don't burst-play the backlog
  while (mNext < ac.currentTime + 0.3) {
    const s16 = mStep % 16, bar = Math.floor(mStep / 16) % bars, pass = Math.floor(mStep / (16 * bars)) % 2;
    const deg = tr.prog[bar], t = mNext;
    if (s16 === 0 && tr.pad) for (const k of tr.pad.notes) mNote(tr.pad.type, mFreq(tr, deg + k, tr.pad.oct ?? 1), t, sd * 16, tr.pad.vol, 0.5, tr.pad.cut);
    if (tr.bass && tr.bass.pat[s16] === 'x') mNote(tr.bass.type, mFreq(tr, deg, tr.bass.oct ?? 0), t, sd * tr.bass.len, tr.bass.vol, 0.012, tr.bass.cut);
    const m = mMelody[pass][bar * 16 + s16];
    if (m !== null) mNote(tr.lead.type, mFreq(tr, deg + m, tr.lead.oct ?? 2), t, sd * tr.lead.len, tr.lead.vol, 0.008, 0, true);
    if (tr.kick?.[s16] === 'x') mKick(t, tr.kickVol);
    if (tr.snare?.[s16] === 'x') mNoise(t, 0.14, tr.snareVol, 1800, 'bandpass');
    if (tr.hat?.[s16] === 'x') mNoise(t, 0.04, tr.hatVol, 7000, 'highpass');
    mNext += sd * (s16 % 2 ? 1 - sw : 1 + sw); mStep++;
  }
}
// ---------------------------------------------------------------- recorded music
// The intro, the menu theme and the in-game songs are recordings (music/tracks.json).
// Until that list has loaded, or if it's missing, the old generated tracks play.
const MF = { meta: null, metaP: null, bufs: new Map(), song: null, menu: null, intro: null };
function ensureMusic() { ctx(); if (!musicGain) { musicGain = ac.createGain(); musicGain.connect(ac.destination); } musicGain.gain.value = mVol * 0.7; }
function mfMeta() {
  return MF.metaP ??= fetch('music/tracks.json').then(r => r.ok ? r.json() : null).then(j => { MF.meta = j; if (j?.tracks?.length) music.onTracks?.(); return j; }).catch(() => null);
}
function mfBuf(file) {
  if (!MF.bufs.has(file)) {
    // keep only the intro, the menu theme and what's playing decoded (each song is ~40 MB decoded): a headset runs short
    const keep = new Set([file, MF.meta?.intro?.file, MF.meta?.menu?.file, MF.song?.src?.buffer?._file]);
    for (const k of [...MF.bufs.keys()]) if (!keep.has(k)) MF.bufs.delete(k);
    MF.bufs.set(file, fetch('music/' + file).then(r => { if (!r.ok) throw new Error(file); return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b))
      .then(b => { if (b) b._file = file; return b; }).catch(() => { MF.bufs.delete(file); return null; }));   // a failure is tried again next time
  }
  return MF.bufs.get(file);
}
function mfStart(buf, { loopStart = 0, loopEnd = 0, when = 0, gain = 1, fade = 0.03 } = {}) {
  ensureMusic();
  const src = ac.createBufferSource(), g = ac.createGain(), t = Math.max(ac.currentTime, when);
  src.buffer = buf;
  if (loopEnd > loopStart) { src.loop = true; src.loopStart = loopStart; src.loopEnd = loopEnd; }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + fade);
  src.connect(g).connect(musicGain); src.start(t);
  return { src, g };
}
function mfStop(h, fade = 0.5) {
  if (!h || !ac) return;
  const t = ac.currentTime;
  h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.linearRampToValueAtTime(0, t + fade);
  try { h.src.stop(t + fade + 0.05); } catch { /* already stopped */ }
}
const fileTracks = () => MF.meta?.tracks?.length ? MF.meta.tracks : null;
// [v66] songs from mods (mods.js): after the game's own; one decoded at a time
const MODT = [], MODB = { t: null, p: null };
const baseCount = () => fileTracks()?.length ?? TRACKS.length;
function modBuf(t) { if (MODB.t !== t) { MODB.t = t; MODB.p = t.blob.arrayBuffer().then(b => ac.decodeAudioData(b)).catch(() => null); } return MODB.p; }
export const music = {
  get tracks() { return [...(fileTracks() ?? TRACKS.map(t => ({ name: t.name }))), ...MODT.map(t => ({ name: t.name, mod: t.mod }))]; },
  addModTrack(t) { if (!MODT.includes(t)) MODT.push(t); },
  dropModTrack(t) { const i = MODT.indexOf(t); if (i < 0) return; const playing = mCur === baseCount() + i; MODT.splice(i, 1); if (MODB.t === t) { MODB.t = null; MODB.p = null; } if (playing) this.play(-1); },
  onTracks: null,
  load() { ctx(); return mfMeta(); },
  // the boot intro: resolves to when it started on the audio clock, and its cues (null: no recording)
  async intro() {
    const j = await mfMeta();
    if (!j?.intro) return null;
    const [ib, mb] = await Promise.all([mfBuf(j.intro.file), j.menu ? mfBuf(j.menu.file) : null]);
    if (!ib) return null;
    this.stopAll(0.05);
    const t0 = ac.currentTime + 0.12, at = j.intro.menuAt ?? 19.2;
    MF.intro = mfStart(ib, { when: t0, fade: 0.005 });
    if (mb) MF.menu = mfStart(mb, { when: t0 + at, loopStart: j.menu.loopStart, loopEnd: j.menu.loopEnd, fade: 0.005, gain: j.menu.gain ?? 1 });
    setTimeout(() => club.prefetch().catch(() => {}), 6000);   // the club's and the street fight's long tracks, ready before they're needed
    return { t0, cues: j.intro.cues ?? [4.8, 9.6, 14.4], menuAt: at };
  },
  // straight into the menu theme (skipping the intro, or back from a game)
  async menuTheme() {
    const j = await mfMeta();
    if (!j?.menu) return;
    if (MF.menu) { mfStop(MF.intro, 0.6); MF.intro = null; return; }
    const mb = await mfBuf(j.menu.file);
    if (!mb || MF.menu) return;
    mfStop(MF.song, 0.4); MF.song = null; clearInterval(mTimer); mTimer = null; mCur = -1;
    if (mapSongOn) { mapSongOn.stop(0.4); mapSongOn = null; } mWant = -1;
    if (mBus) mBus.gain.setTargetAtTime(0, ac.currentTime, 0.1);
    MF.menu = mfStart(mb, { loopStart: j.menu.loopStart, loopEnd: j.menu.loopEnd, fade: 1.2, gain: j.menu.gain ?? 1 });
  },
  stopMenu(fade = 1) { mfStop(MF.intro, fade); mfStop(MF.menu, fade); MF.intro = MF.menu = null; },
  stopAll(fade = 0.3) { this.stopMenu(fade); mfStop(MF.song, fade); MF.song = null; if (mapSongOn) { mapSongOn.stop(fade); mapSongOn = null; } mWant = -1; },
  // A map's own music, made in code (maps/range.js): fn(ac, out) starts it and returns { stop(fade) }.
  // null puts the picked track back. Whatever's playing switches over straight away.
  setMapSong(fn) {
    if (fn === mapSong) return;
    mapSong = fn ?? null;
    if (mWant >= 0) this.play(mWant);
  },
  // every frame from the game loop: a map's own song keeps time from here as well as its
  // timer (a headset can slow page timers right down; the frame loop always runs)
  frame() { mapSongOn?.tick?.(); },
  now() { return ac ? ac.currentTime : 0; },
  // the music output (after the volume), for the live score
  out() { ensureMusic(); return musicGain; },
  get current() { return mCur; },
  get buses() { return mBuses; },
  get volume() { return mVol; },
  setVolume(v) { mVol = Math.max(0, Math.min(1, Math.round(v * 10) / 10)); if (musicGain) musicGain.gain.value = mVol * 0.7; },
  play(i) {
    clearInterval(mTimer); mTimer = null; mCur = -1;
    mfStop(MF.song, 0.4); MF.song = null;
    if (mapSongOn) { mapSongOn.stop(); mapSongOn = null; }
    mWant = i;
    if (mapSong && i >= 0) {   // this map has its own song: it plays whatever track is picked (music off is still off)
      if (mBus) { const old = mBus; mBus = null; old.gain.setTargetAtTime(0, ac.currentTime, 0.05); setTimeout(() => { old.disconnect(); mBuses--; }, 200); }
      ensureMusic(); mCur = i;
      try { mapSongOn = mapSong(ac, musicGain); } catch (e) { console.error(e); }
      return;
    }
    if (i >= baseCount()) {   // [v66] a mod's song
      const mt = MODT[i - baseCount()]; if (!mt) return;
      if (mBus) { const old = mBus; mBus = null; old.gain.setTargetAtTime(0, ac.currentTime, 0.05); setTimeout(() => { old.disconnect(); mBuses--; }, 200); }
      ensureMusic(); mCur = i;
      modBuf(mt).then(b => { if (b && mCur === i && !MF.song) MF.song = mfStart(b, { loopStart: 0, loopEnd: mt.loop ? b.duration : 0, gain: mt.gain ?? 1, fade: 0.8 }); });
      return;
    }
    const ft = fileTracks();
    if (ft) {
      if (mBus) { const old = mBus; mBus = null; old.gain.setTargetAtTime(0, ac.currentTime, 0.05); setTimeout(() => { old.disconnect(); mBuses--; }, 200); }
      const tr = ft[i];
      if (!tr) return;
      ensureMusic(); mCur = i;
      mfBuf(tr.file).then(b => { if (b && mCur === i && !MF.song) MF.song = mfStart(b, { loopStart: tr.loopStart, loopEnd: tr.loopEnd, gain: tr.gain ?? 1, fade: 0.8 }); });
      return;
    }
    // Only one track is ever audible: each track plays into its own bus, and
    // the old bus is silenced and unplugged before the next one starts, so
    // notes that were already ringing or queued can't overlap the new track.
    if (mBus) {
      const old = mBus; mBus = null;
      old.gain.cancelScheduledValues(ac.currentTime);
      old.gain.setValueAtTime(old.gain.value, ac.currentTime);
      old.gain.linearRampToValueAtTime(0, ac.currentTime + 0.1);
      setTimeout(() => { old.disconnect(); mBuses--; }, 150);
    }
    const tr = TRACKS[i];
    if (!tr) return;
    ctx();
    if (!musicGain) { musicGain = ac.createGain(); musicGain.connect(ac.destination); }
    musicGain.gain.value = mVol * 0.7;
    mBus = ac.createGain(); mBus.connect(musicGain); mBuses++;
    // two passes of melody so the loop doesn't repeat too soon
    const r = rng(tr.seed), n = tr.prog.length * 16;
    mMelody = [0, 1].map(() => {
      let cur = 2;
      return Array.from({ length: n }, (_, s) => {
        const p = tr.lead.density * (s % 4 === 0 ? 1.6 : s % 2 === 0 ? 1 : 0.45);
        if (r() >= p) return null;
        cur = Math.max(0, Math.min(9, cur + [-2, -1, -1, 0, 1, 1, 2][Math.floor(r() * 7)]));
        if (s % 4 === 0) cur = [0, 2, 4, 7, 9].reduce((a, b) => Math.abs(b - cur) < Math.abs(a - cur) ? b : a);
        return cur;
      });
    });
    mCur = i; mStep = 0; mNext = ac.currentTime + 0.1;
    mTimer = setInterval(mSchedule, 80);
  },
};

// ---------------------------------------------------------------- voices
// All recorded (voice/manifest.json lists the files, voice/VOICE_LINES.md the script).
// There are no made-up voices: no recording, no sound.
// Every voice is one of the recordings. Each cue is the part of one that's wanted:
// [file, from, to] in seconds, with the silence (and any words that don't fit) cut off.
const CUES = {
  agh: ['hurt_01', 0.11, 0.42], ow: ['hurt_02', 0.03, 0.45], owOw: ['hurt_02', 0.03, 1.28], stopIt: ['hurt_03', 0.05, 1.20], whatFor: ['hurt_04', 0.20, 1.20],
  nngh: ['hurt_05', 0.11, 0.48], reallyHurt: ['hurt_06', 0.07, 1.05],
  aaagh: ['hurt_bad_01', 0.07, 0.48], noMore: ['hurt_bad_01', 0.69, 1.72], aaaghNoMore: ['hurt_bad_01', 0.07, 1.72], bleeding: ['hurt_bad_02', 0.05, 2.04],
  why: ['hurt_bad_03', 0.11, 1.98], helpMe: ['hurt_bad_04', 0.18, 1.76],
  ghk: ['stabbed_01', 0.05, 0.42], inMe: ['stabbed_01', 0.05, 1.48], getItOut: ['stabbed_02', 0.04, 1.68], ohGod: ['stabbed_03', 0.07, 0.68], ohGodOhGod: ['stabbed_03', 0.07, 1.60],
  myArm: ['dismember_01', 0.09, 2.16], myLeg: ['dismember_02', 0.07, 1.32], putItBack: ['dismember_03', 0.38, 2.60], scream: ['dismember_04', 0.42, 2.04],
  isThatMine: ['gutted_01', 0.16, 2.86], holdItIn: ['gutted_02', 0.08, 2.62], wetScream: ['gutted_03', 0.12, 0.90],
  gasp: ['heart_01', 0.07, 0.56], lastGasp: ['heart_01', 0.07, 1.22], myHeart: ['heart_02', 0.08, 2.54],
  notLikeThis: ['die_01', 0.07, 1.38], rattle: ['die_02', 0.08, 2.06], tellMom: ['die_03', 0.10, 2.16], gettingCold: ['die_04', 0.14, 2.14],
  fire: ['burn_start_01', 0.04, 2.66], putItOut: ['burn_start_02', 0.10, 1.74], itBurns: ['burn_start_03', 0.14, 1.90], highScream: ['burning_01', 0.11, 1.24],
  helpHelp: ['burning_02', 0.09, 1.88], water: ['burning_03', 0.34, 2.82], burnScream: ['burn_die_01', 0.26, 2.16], cantBreathe: ['burn_die_02', 0.36, 3.16],
  gag: ['choke_01', 0.20, 1.28], hack: ['choke_01', 0.20, 0.60], splutter: ['choke_01', 0.84, 1.28], letGo: ['choke_02', 0.12, 3.76], gasping: ['choke_03', 0.08, 1.22], gasping2: ['choke_03', 1.60, 3.12],
  goLimp: ['passout_01', 0.42, 2.30], mmh: ['passout_02', 0.26, 1.02], ugh: ['wake_01', 0.28, 1.08], whatHappened: ['wake_01', 0.28, 2.40], myHead: ['wake_02', 0.28, 3.02],
  putMeDown: ['grabbed_01', 0.14, 1.36], letGoOfMe: ['grabbed_02', 0.10, 0.92], whoa: ['grabbed_03', 0.07, 1.38],
  grunt: ['attack_01', 0.17, 0.74], overHere: ['attack_02', 0.15, 1.28], mine: ['attack_03', 0.28, 0.84],
  cantHide: ['taunt_01', 0.38, 2.22], missed: ['taunt_02', 0.14, 0.88], forTheLab: ['bomber_01', 0.12, 1.16], inPieces: ['bomber_02', 0.16, 2.26],
};
// What can be said when, and how loud (0.34 screamed, 0.24 spoken, 0.16 weak).
const LINES = {
  punched: [0.22, 'ow', 'nngh', 'stopIt', 'whatFor', 'reallyHurt', 'owOw'],   // fists: annoyed more than scared
  hurt: [0.26, 'agh', 'ow', 'nngh', 'agh', 'owOw', 'aaagh'],                   // a real wound
  hurtBad: [0.32, 'aaagh', 'aaaghNoMore', 'why', 'helpMe', 'noMore'],
  stabbed: [0.26, 'inMe', 'getItOut', 'ohGodOhGod'],                           // the blade is still in them
  broken: [0.34, 'aaagh', 'scream', 'highScream', 'aaaghNoMore'],              // a bone goes
  peeled: [0.34, 'highScream', 'scream', 'noMore', 'helpMe', 'aaagh'],   // being skinned
  jaw: [0.3, 'gag', 'splutter', 'hack'],                                          // no jaw: no words
  agony: [0.34, 'scream', 'highScream', 'noMore', 'helpMe', 'aaagh', 'wetScream'],   // being sawn
  dismember: [0.34, 'myLeg', 'putItBack', 'scream'], dismemberArm: [0.34, 'myArm', 'putItBack', 'scream'],
  legs: [0.28, 'myLeg'],                                                        // shot through the spine
  gutted: [0.26, 'isThatMine', 'holdItIn', 'wetScream'], holdIn: [0.2, 'holdItIn'],
  groan: [0.16, 'nngh', 'mmh', 'ugh', 'ohGod', 'ghk'], groanBad: [0.24, 'ohGodOhGod', 'noMore', 'ugh', 'nngh', 'helpMe'],
  bleeding: [0.28, 'bleeding'], cold: [0.16, 'gettingCold', 'mmh', 'ugh'],
  breath: [0.2, 'cantBreathe', 'gasping', 'gasping2', 'cantBreathe'], cough: [0.2, 'hack', 'splutter', 'gag'], retch: [0.24, 'gag', 'splutter'],
  throat: [0.3, 'gag'], choke: [0.22, 'gag', 'letGo', 'gasping', 'gasping2'],
  heart: [0.26, 'lastGasp', 'myHeart'],
  die: [0.22, 'rattle', 'rattle', 'gasp', 'notLikeThis'],                      // quick
  dieSlow: [0.18, 'gettingCold', 'tellMom', 'notLikeThis', 'rattle'],          // bled out
  burn: [0.34, 'fire', 'putItOut', 'itBurns'], burning: [0.34, 'highScream', 'helpHelp', 'water'], burnDie: [0.28, 'burnScream', 'cantBreathe'],
  passout: [0.18, 'goLimp', 'mmh'], wake: [0.2, 'whatHappened', 'myHead'],
  pelted: [0.24, 'stopIt', 'whatFor', 'ow', 'stopIt', 'owOw'],   // something thrown at them: more annoyed than hurt
  startled: [0.26, 'whoa', 'ohGod', 'agh'], panicked: [0.34, 'helpMe', 'helpHelp', 'why', 'ohGodOhGod'],   // townsfolk: a shot, a body
  pleading: [0.24, 'noMore', 'why', 'ohGodOhGod', 'ohGod'], whimper: [0.14, 'ohGod', 'mmh', 'nngh'],
  grabbed: [0.26, 'putMeDown', 'letGoOfMe', 'whoa'], attack: [0.26, 'grunt', 'grunt', 'overHere', 'mine'], taunt: [0.26, 'cantHide', 'missed'], bomber: [0.3, 'forTheLab', 'inPieces'],
};
const voiceBufs = {};
let voicesLoaded = false, voicesPlaying = 0;
const listener = { x: 0, y: 1.6, z: 0, yaw: 0 };
// The files start downloading as soon as the page opens; they can only be
// unpacked once the game has been started and there's an audio context.
const voiceFiles = (async () => {
  try {
    const list = await (await fetch('voice/manifest.json', { cache: 'no-cache' })).json(), files = [], left = [...list];
    const next = async () => { for (let f; (f = left.shift());) try { files.push([f, await (await fetch('voice/' + f)).arrayBuffer()]); } catch { /* a missing file just isn't said */ } };
    await Promise.all(Array.from({ length: 6 }, next));
    return files;
  } catch { return []; }   // no recordings, no voices
})();
async function loadVoices() {
  if (voicesLoaded) return;
  voicesLoaded = true;
  await Promise.all((await voiceFiles).map(async ([file, bytes]) => {
    try { voiceBufs[file.replace(/\.[a-z0-9]+$/i, '')] = await ac.decodeAudioData(bytes); } catch { /* a broken one neither */ }
  }));
}
// left/right and distance from the player
function spatial(pos) {
  const dx = pos.x - listener.x, dz = pos.z - listener.z, dist = Math.hypot(dx, dz, pos.y - listener.y);
  const ang = Math.atan2(dx, -dz) + listener.yaw;
  const pan = ac.createStereoPanner(); pan.pan.value = Math.max(-1, Math.min(1, Math.sin(ang)));
  const g = ac.createGain(); g.gain.value = 1 / (1 + dist * 0.35);
  pan.connect(g).connect(fxOut);
  return pan;
}
// how loud a cue was recorded, at its loudest; some are forty times quieter than others
const cueLoud = {};
function loudness(id) {
  if (cueLoud[id]) return cueLoud[id];
  const [file, from, to] = CUES[id], b = voiceBufs[file], d = b.getChannelData(0), H = Math.floor(b.sampleRate / 25);
  let most = 1e-4;
  for (let k = Math.floor(from * b.sampleRate); k + H < Math.min(d.length, to * b.sampleRate); k += H) {
    let e = 0; for (let i = k; i < k + H; i += 2) e += d[i] * d[i];
    most = Math.max(most, Math.sqrt(e / (H / 2)));
  }
  return cueLoud[id] = most;
}
const lastCue = {};
// The club's sound system (music/club/club.json): one track at a time, played out of
// the map's speakers (each a real source in the room: walls muffle it, the far end of
// the building hears the thump), with a beat clock the lights and dancers follow.
const CLUB = { metaP: null, list: [], src: null, g: null, emits: [], tr: null, t0: 0, i: -1, want: false };
function clubMeta() {
  return CLUB.metaP ??= fetch('music/club/club.json').then(r => r.ok ? r.json() : null).then(j => {
    const all = Array.isArray(j) ? j : [...(j?.tracks ?? []), ...(j?.fight ? [].concat(j.fight).map(t => ({ ...t, fight: true })) : [])];
    CLUB.list = all.filter(t => t?.file); return CLUB.list;
  }).catch(() => (CLUB.list = []));
}
// These tracks are long (3 to 3.5 minutes: ~80 MB each once decoded), so on a headset:
// the compressed bytes are fetched ahead of time (club.prefetch, a few MB each), only the
// one track in use is kept decoded, and a failed fetch or decode is tried again next time.
CLUB.raw = new Map();   // file -> Promise<ArrayBuffer|null> (the compressed bytes)
const clubRaw = f => {
  if (!CLUB.raw.has(f)) CLUB.raw.set(f, fetch('music/club/' + f).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null)
    .then(b => { if (!b) CLUB.raw.delete(f); return b; }));
  return CLUB.raw.get(f);
};
const clubBuf = f => {
  if (!CLUB.bufs) CLUB.bufs = new Map();
  if (!CLUB.bufs.has(f)) {
    for (const k of [...CLUB.bufs.keys()]) if (k !== f && k !== CLUB.src?.buffer?._file && k !== CLUB.fsrc?.buffer?._file) CLUB.bufs.delete(k);   // free the others
    CLUB.bufs.set(f, clubRaw(f).then(raw => raw && ac.decodeAudioData(raw.slice(0))).then(b => { if (b) b._file = f; else CLUB.bufs.delete(f); return b; })
      .catch(() => { CLUB.bufs.delete(f); return null; }));
  }
  return CLUB.bufs.get(f);
};
const isFight = t => t.fight || /fight|brawl|street/i.test(t.name + ' ' + t.file);
export const club = {
  // the techno sets (not the street-fight track)
  async sets() { await clubMeta(); return CLUB.list.filter(t => !isFight(t)); },
  async fightTrack() { await clubMeta(); return CLUB.list.find(isFight) ?? null; },
  // start the club's music out of n speakers (i: which set; it loops)
  // fetch the next club set's and the street-fight track's bytes now, so they're ready
  async prefetch() {
    const sets = await this.sets();
    if (sets.length && CLUB.next == null) CLUB.next = Math.floor(Math.random() * sets.length);
    const ft = await this.fightTrack();
    if (ft) await clubRaw(ft.file);
    if (sets.length) await clubRaw(sets[CLUB.next].file);
  },
  get pending() { return CLUB.want && !CLUB.src; },
  async start(n, i = -1) {
    if (!ac) return false; CLUB.want = true;
    const sets = await this.sets(); if (!sets.length || !CLUB.want) return false;
    const k = i >= 0 ? i % sets.length : CLUB.next ?? Math.floor(Math.random() * sets.length), tr = sets[k];
    const b = await clubBuf(tr.file); if (!b || !CLUB.want) return !!b;
    this.stop(0.05);
    CLUB.want = true;
    if (!CLUB.emits.length || CLUB.emits.length !== n) {
      for (const e of CLUB.emits) e.node.disconnect?.();
      CLUB.emits = Array.from({ length: n }, () => sfx.emitter({ ref: 4.5, far: 46 })).filter(Boolean);
    }
    const src = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime + 0.05;
    src.buffer = b;
    const ls = tr.loopStart ?? 0, le = tr.loopEnd ?? b.duration;
    if (le > ls) { src.loop = true; src.loopStart = ls; src.loopEnd = le; }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((tr.gain ?? 1) * mVol * 1.1, t + 1.2);
    src.connect(g); for (const e of CLUB.emits) g.connect(e.node);
    src.start(t);
    Object.assign(CLUB, { src, g, tr, t0: t, i: k });
    if (i < 0 && CLUB.next === k) { CLUB.next = null; setTimeout(() => this.prefetch().catch(() => {}), 15000); }   // the next visit's set
    return true;
  },
  stop(fade = 0.6) {
    CLUB.want = false;
    if (!CLUB.src || !ac) return;
    const { src, g } = CLUB, t = ac.currentTime;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade);
    try { src.stop(t + fade + 0.05); } catch { /* done */ }
    CLUB.src = null; CLUB.tr = null;
  },
  // the street-fight track for a brawl: ordinary music (no speakers), through the music volume
  async fight(on) {
    CLUB.fightWant = on;
    if (CLUB.fsrc) { const { fsrc, fg } = CLUB, t = ac.currentTime; CLUB.fsrc = null; fg.gain.setTargetAtTime(0, t, 0.3); try { fsrc.stop(t + 1.5); } catch { /* done */ } }
    if (!on || !ac) return false;
    const tr = await this.fightTrack(); if (!tr || !CLUB.fightWant) return false;
    const b = await clubBuf(tr.file); if (!b || !CLUB.fightWant || CLUB.fsrc) return !!b;
    ensureMusic();
    const src = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime + 0.05;
    src.buffer = b; const ls = tr.loopStart ?? 0, le = tr.loopEnd ?? b.duration;
    if (le > ls) { src.loop = true; src.loopStart = ls; src.loopEnd = le; }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(tr.gain ?? 1, t + 0.8);
    src.connect(g).connect(musicGain); src.start(t);
    CLUB.fsrc = src; CLUB.fg = g;
    return true;
  },
  get on() { return !!CLUB.src; },
  get name() { return CLUB.tr?.name ?? ''; },
  get index() { return CLUB.i; },
  // place the speakers (and how many walls are between each and you) every frame
  update(spk, occl) {
    CLUB.emits.forEach((e, i) => spk[i] && e.update(spk[i], occl?.[i] ?? 0));
    if (CLUB.src && ac.currentTime > CLUB.t0 + 1.3) CLUB.g.gain.setTargetAtTime((CLUB.tr.gain ?? 1) * mVol * 1.1, ac.currentTime, 0.2);   // follows the music volume
  },
  // where we are in the music: { bpm, phase 0..1 through the beat, bar: beats so far }
  beat() {
    const tr = CLUB.tr; if (!tr || !ac) return null;
    let p = ac.currentTime - CLUB.t0; if (p < 0) return null;
    const ls = tr.loopStart ?? 0, le = tr.loopEnd ?? CLUB.src.buffer.duration;
    if (CLUB.src.loop && p > le) p = ls + (p - ls) % (le - ls);
    const bpm = tr.bpm ?? 126, b = Math.max(0, (p - (tr.firstBeat ?? 0)) * bpm / 60);
    return { bpm, phase: b % 1, bar: Math.floor(b) };
  },
};
export const audioCtx = () => ctx();
sfx.reverb = cfg => {
  verbWant = cfg;
  if (!ac || !verb) return;
  const t = ac.currentTime;
  if (!cfg) { verbWet.gain.setTargetAtTime(0, t, 0.1); return; }
  const key = cfg.secs + '_' + cfg.damp;
  if (key !== verbKey) { verb.buffer = impulse(cfg.secs, cfg.damp); verbKey = key; }
  verbWet.gain.setTargetAtTime(cfg.wet, t, 0.1);
};
// keep a live source (a player's voice) placed: same panning and falloff as one-shot sounds
sfx.place = (pan, gain, pos, vol = 1) => {
  const dx = pos.x - listener.x, dz = pos.z - listener.z, dist = Math.hypot(dx, dz, pos.y - listener.y);
  const ang = Math.atan2(dx, -dz) + listener.yaw;
  pan.pan.value = Math.max(-1, Math.min(1, Math.sin(ang)));
  gain.gain.value = vol * 1.6 / (1 + dist * 0.3);
};
// a sound a map made itself (an AudioBuffer), placed in the world like the rest (no pos: in your head)
sfx.playBuf = (buf, pos, vol = 1, rate = 1) => {
  if (!ac || !buf) return null;
  const src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = buf; src.playbackRate.value = rate; g.gain.value = vol;
  src.connect(g).connect(pos ? spatial(pos) : fxOut); src.start();
  return src;
};
// the sound-effects bus (after the reverb send and the limiter), for a map's own looping sounds
sfx.bus = () => { ctx(); return fxOut; };
// [v71] the thump under a heavy hit: a low drop you feel more than hear, and a dull knock on the front of it
sfx.thump = k => {
  if (!ac || ac.state !== 'running') return;
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), n = ac.createBufferSource(), f = ac.createBiquadFilter(), ng = ac.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(92 + 20 * k, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.16);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55 * k, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.3 + 0.12 * k);
  n.buffer = noiseBuf; n.loop = true; f.type = 'lowpass'; f.frequency.value = 260; ng.gain.setValueAtTime(0.4 * k, t); ng.gain.exponentialRampToValueAtTime(0.0008, t + 0.07);
  o.connect(g).connect(fxOut); n.connect(f).connect(ng).connect(fxOut); o.start(t); o.stop(t + 0.45); n.start(t, Math.random() * 0.5); n.stop(t + 0.09);
};
sfx.setListener = (x, y, z, yaw) => { listener.x = x; listener.y = y; listener.z = z; listener.yaw = yaw; };
sfx.loadVoices = () => { if (ac) loadVoices(); };
// type: who's speaking (giants and bosses deeper, runners higher); scale: body size
// Only ever the recordings: if there isn't one ready, nothing is said. Returns null then.
sfx.voice = (ev, pos, type, scale = 1) => {
  if (!ac || voicesPlaying > 3 || !LINES[ev]) return null;
  const [loud, ...all] = LINES[ev], ready = all.filter(id => voiceBufs[CUES[id][0]]);
  if (!ready.length) return null;
  // not the same one twice running
  const fresh = ready.filter(id => id !== lastCue[ev]), pick = fresh.length ? fresh : ready, id = lastCue[ev] = pick[Math.floor(Math.random() * pick.length)];
  voicesPlaying++; setTimeout(() => voicesPlaying--, 900);
  const [file, from, to] = CUES[id], pitch = (type === 'runner' ? 1.15 : 1) / scale * (0.97 + Math.random() * 0.06);
  // a cut throat: the choking, deeper and wetter
  const wet = ev === 'throat', rate = pitch * (wet ? 0.86 : 1), secs = (to - from) / rate, t = ac.currentTime;
  const src = ac.createBufferSource(), level = ac.createGain(), out = ac.createGain();
  src.buffer = voiceBufs[file]; src.playbackRate.value = rate;
  // brought to the right volume, and eased in and out so a cut never clicks
  const vol = Math.min(18, loud / loudness(id));
  level.gain.setValueAtTime(0, t); level.gain.linearRampToValueAtTime(vol, t + 0.012);
  level.gain.setValueAtTime(vol, t + Math.max(0.02, secs - 0.07)); level.gain.linearRampToValueAtTime(0, t + secs);
  if (wet) {
    const low = ac.createBiquadFilter(), top = ac.createBiquadFilter();
    low.type = 'peaking'; low.frequency.value = 420; low.Q.value = 0.8; low.gain.value = 7;
    top.type = 'highshelf'; top.frequency.value = 3500; top.gain.value = -6;
    src.connect(low).connect(top).connect(level);
  } else src.connect(level);
  level.connect(out).connect(spatial(pos));
  src.start(t, from, to - from);
  // one gain at the end, so the line can be cut off when there's something more important to say
  return { id, end: t + secs, stop() { out.gain.setTargetAtTime(0, ac.currentTime, 0.03); this.end = 0; } };
};
// [v71] a whole recording by its name in lines.js (idle_001), whichever voices there are of it. null if there aren't any
const takes = (id, fem) => { const all = Object.keys(voiceBufs).filter(k => k.startsWith(id) && k.length <= id.length + 2), f = all.filter(k => k.includes('f', id.length)); return fem && f.length ? f : all.filter(k => !f.includes(k)); };
sfx.hasLine = id => takes(id, false).length > 0;
sfx.lineFile = (id, pos, scale = 1, fem = false) => {
  if (!ac || voicesPlaying > 3) return null;
  const T = takes(id, fem); if (!T.length) return null;
  const k = T[Math.floor(Math.random() * T.length)], b = voiceBufs[k], own = fem && k.includes('f', id.length), rate = (own ? 1 : 1 / scale) * (0.98 + Math.random() * 0.04), t = ac.currentTime;
  let peak = 0; const D = b.getChannelData(0); for (let i = 0; i < D.length; i += 7) peak = Math.max(peak, Math.abs(D[i]));
  const src = ac.createBufferSource(), out = ac.createGain(); src.buffer = b; src.playbackRate.value = rate; out.gain.value = Math.min(8, 0.6 / (peak || 1));
  src.connect(out).connect(spatial(pos)); src.start(t); voicesPlaying++; setTimeout(() => voicesPlaying--, 900);
  return { id: k, end: t + b.duration / rate, stop() { out.gain.setTargetAtTime(0, ac.currentTime, 0.03); this.end = 0; } };
};
sfx.now = () => ac ? ac.currentTime : performance.now() / 1000;

// ---------------------------------------------------------------- gunshots and explosions
// Made in gunfx.js (crack, blast, action, the space's echo, brass). Shots run through their
// own gentle limiter, then the effects limiter, but not the map's reverb: each shot carries
// the echo of the space it's in (a tight slap indoors, a long rolling echo outdoors).
// A close explosion dulls your ears for a second (a low-pass after the effects limiter).
var fxLim = null, earLP = null, gunIn = null, gunSpaceNow = '', lastBrass = 0, lastSpin = null;
const spins = new WeakMap();
// (made with the audio context: also starts building the shots in the background)
// [club2] a few drinks take the edge off everything: a gentle low-pass after the rest (k 0..1)
var softLP = null;
function softNode() { softLP = ac.createBiquadFilter(); softLP.type = 'lowpass'; softLP.frequency.value = 20000; softLP.Q.value = 0.3; return softLP; }
const softBy = {};   // [v71] being drunk and Focus both muffle things: the stronger one wins
sfx.soften = (k, who = 'drink') => { if (softBy[who] === k) return; softBy[who] = k; k = Math.max(0, ...Object.values(softBy)); if (softLP && ac) softLP.frequency.setTargetAtTime(20000 * Math.pow(900 / 20000, Math.max(0, Math.min(1, k))), ac.currentTime, 0.4); };
function earNode() { earLP = ac.createBiquadFilter(); earLP.type = 'lowpass'; earLP.frequency.value = 20000; earLP.Q.value = 0.5; setTimeout(gunSpace, 300); return earLP; }
// which space the map is (by its name, else by the reverb it asked for: the manor changes
// as you go in and out)
function gunSpace() {
  const sp = GF.spaceFor(globalThis.lab?.S?.map, verbWant);
  if (sp !== gunSpaceNow && ac) { gunSpaceNow = sp; GF.warm(ac.sampleRate, sp); }
  return sp;
}
function gunOut() {
  if (!gunIn) { gunIn = GF.makeBus(ac, fxLim ?? fxOut); GF.warm(ac.sampleRate, gunSpace()); }
  return gunIn;
}
// how far away and which side (no pos: in your own hands)
function gunWhere(pos) {
  if (!pos) return { dist: 0, pan: 0 };
  const dx = pos.x - listener.x, dz = pos.z - listener.z, dist = Math.hypot(dx, dz, pos.y - listener.y);
  return { dist, pan: Math.sin(Math.atan2(dx, -dz) + listener.yaw) * Math.min(1, dist / 1.5) };
}
function gunShot(kind, pos) {
  if (!ac) return;
  if (kind === 'crossbow') { play('crossbow', pos); return; }   // (a string, not a gun)
  const w = gunWhere(pos);
  GF.shot(ac, gunOut(), kind, { dist: w.dist, pan: w.pan, space: gunSpace() });   // (brass: the visible cases call sfx.brass when they land)
  if (kind === 'minigun' && !pos) lastSpin?.fire();
}
function gunBoom(pos, R, kind) {
  if (!ac) return;
  const w = gunWhere(pos);
  GF.boom(ac, gunOut(), { dist: w.dist, pan: w.pan, space: gunSpace(), kind, vol: Math.min(1.15, 0.8 + R * 0.05) });
  GF.ear(ac, earLP, w.dist);
}
// a spent case (or a shotgun hull) hitting the floor
sfx.brass = (pos, kind = 'brass') => {
  if (!ac) return;
  const t = ac.currentTime; if (t - lastBrass < 0.035) return; lastBrass = t;
  const w = gunWhere(pos); GF.brass(ac, gunOut(), kind, { dist: w.dist, pan: w.pan });
};
// the minigun's barrels winding up and down (level 0..1, every frame it's held)
sfx.spin = (t, level) => {
  if (!ac) return;
  let s = spins.get(t);
  if (!s?.alive) { if (level < 0.02) return; s = GF.spinner(ac, gunOut()); spins.set(t, s); }
  s.set(level); lastSpin = s;
};
// a new map (or the manor's in/out): get that space's echoes ready
{ const rv = sfx.reverb; sfx.reverb = cfg => { rv(cfg); if (ac) setTimeout(gunSpace, 0); }; }

// ---------------------------------------------------------------- ambience
// birdsong by day in the backyard, crickets at night
let ambTimer = null;
function chirp(base, notes, pan, vol) {
  const t0 = ac.currentTime, p = ac.createStereoPanner(); p.pan.value = pan; p.connect(ac.destination);
  for (let i = 0; i < notes; i++) {
    const t = t0 + i * (0.07 + Math.random() * 0.05), o = ac.createOscillator(), g = ac.createGain();
    const f = base * (0.9 + Math.random() * 0.4);
    o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (Math.random() < 0.5 ? 1.5 : 0.7), t + 0.06);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g).connect(p); o.start(t); o.stop(t + 0.08);
  }
}
function cricket(pan) {
  const t0 = ac.currentTime, p = ac.createStereoPanner(); p.pan.value = pan; p.connect(ac.destination);
  for (let i = 0; i < 3; i++) {
    const t = t0 + i * 0.05, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'square'; o.frequency.value = 4400;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.012, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    o.connect(g).connect(p); o.start(t); o.stop(t + 0.04);
  }
}
// Recorded ambience beds (sfx/amb/), one per map, looping under everything.
// Until a map has one, the old generated birds and crickets play.
const AMB = { meta: null, metaP: null, bufs: new Map(), cur: null, want: null };
function ambMeta() { return AMB.metaP ??= fetch('sfx/amb/amb.json').then(r => r.ok ? r.json() : null).catch(() => null); }
function ambStop(fade = 1.2) {
  const h = AMB.cur; AMB.cur = null;
  if (!h) return;
  const t = ac.currentTime; h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.linearRampToValueAtTime(0, t + fade);
  try { h.src.stop(t + fade + 0.05); } catch { /* stopped */ }
}
async function ambFile(kind) {
  const j = await ambMeta(), m = j?.[kind];
  if (!m || AMB.want !== kind) return false;
  if (!AMB.bufs.has(m.file)) AMB.bufs.set(m.file, fetch('sfx/amb/' + m.file).then(r => r.ok ? r.arrayBuffer() : null).then(b => b && ac.decodeAudioData(b)).catch(() => null));
  const buf = await AMB.bufs.get(m.file);
  if (!buf || AMB.want !== kind) return !!buf;
  ambStop(0.8);
  const src = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime;
  src.buffer = buf; src.loop = true;
  if (m.loopEnd > m.loopStart) { src.loopStart = m.loopStart; src.loopEnd = m.loopEnd; }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((m.gain ?? 1) * 0.8, t + 2.5);
  src.connect(g).connect(ac.destination); src.start(t, m.loopStart ?? 0);
  AMB.cur = { src, g, kind };
  return true;
}
sfx.ambience = (kind) => {
  clearTimeout(ambTimer); ambTimer = null;
  AMB.want = kind ?? null;
  if (!ac) return;
  if (AMB.cur?.kind === kind) return;
  ambStop();
  if (!kind) return;
  // a recording if there is one; the generated birds and crickets only if not
  ambFile(kind).then(ok => { if (!ok && AMB.want === kind) synthAmb(kind); });
};
function synthAmb(kind) {
  clearTimeout(ambTimer); ambTimer = null;
  if (kind === 'forest') return forestAmb();   // (the deer hunt's woods, made below)
  if (kind !== 'birds' && kind !== 'crickets') return;
  const next = () => {
    if (kind === 'birds') {
      const n = 1 + Math.floor(Math.random() * 2);
      for (let k = 0; k < n; k++) setTimeout(() => chirp(2200 + Math.random() * 2600, 2 + Math.floor(Math.random() * 6), Math.random() * 2 - 1, 0.03 + Math.random() * 0.03), k * 300);
      ambTimer = setTimeout(next, 900 + Math.random() * 2600);
    } else {
      cricket(Math.random() * 2 - 1);
      ambTimer = setTimeout(next, 250 + Math.random() * 700);
    }
  };
  next();
};

// ---- the autumn woods at first light (the deer hunt): wind in the trees in slow gusts, the creek
// running over stones, and over the top songbirds, a crow now and then, a woodpecker far off.
// One noise source feeds the beds so the usual fade-and-stop ends it all.
function forestAmb() {
  if (!ac || AMB.want !== 'forest') return;
  ambStop(0.8);
  const t = ac.currentTime, src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = noiseBuf; src.loop = true;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 3);
  g.connect(ac.destination);
  // wind: low rumble plus leaves hissing in the canopy
  const wl = ac.createBiquadFilter(), wh = ac.createBiquadFilter(), wg = ac.createGain(), hg = ac.createGain();
  wl.type = 'lowpass'; wl.frequency.value = 380; wh.type = 'bandpass'; wh.frequency.value = 2600; wh.Q.value = 0.6;
  wg.gain.value = 0.05; hg.gain.value = 0.012;
  src.connect(wl).connect(wg).connect(g); src.connect(wh).connect(hg).connect(g);
  // the creek: narrow bands of noise that wobble fast, panned a little to one side
  const cp = ac.createStereoPanner(), cg = ac.createGain(); cp.pan.value = -0.35; cg.gain.value = 0.012; cg.connect(cp).connect(g);
  const bands = [];
  for (const f of [900, 1500, 2300, 3400]) { const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 7; src.connect(b).connect(cg); bands.push([b, f]); }
  src.start(t);
  AMB.cur = { src, g, kind: 'forest' };
  const gust = () => {   // the wind rising and falling; the creek burbling
    if (AMB.cur?.src !== src) return;
    const n = ac.currentTime, up = Math.random();
    wg.gain.setTargetAtTime(0.03 + up * 0.07, n, 1.2 + Math.random() * 2);
    hg.gain.setTargetAtTime(0.006 + up * up * 0.03, n, 1.0 + Math.random() * 2);
    wh.frequency.setTargetAtTime(1800 + up * 1800, n, 1.5);
    for (const [b, f] of bands) b.frequency.setTargetAtTime(f * (0.8 + Math.random() * 0.45), n, 0.06);
    setTimeout(gust, 250 + Math.random() * 500);
  };
  gust();
  const next = () => {
    if (AMB.want !== 'forest') return;
    const r = Math.random(), pan = Math.random() * 2 - 1;
    if (r < 0.42) songbird(pan, 0.025 + Math.random() * 0.02);
    else if (r < 0.62) chickadee(pan, 0.03);
    else if (r < 0.74) crow(pan, 0.05 + Math.random() * 0.03, 1 + Math.floor(Math.random() * 3));
    else if (r < 0.82) woodpecker(pan, 0.035);
    else if (r < 0.9) chirp(3200 + Math.random() * 1800, 3 + Math.floor(Math.random() * 4), pan, 0.02);
    ambTimer = setTimeout(next, 1400 + Math.random() * 3800);
  };
  ambTimer = setTimeout(next, 1200);
}
const ambPan = (pan) => { const p = ac.createStereoPanner(); p.pan.value = pan; p.connect(ac.destination); return p; };
function whistle(out, t, f0, f1, dur, vol, vib = 0) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 28 + Math.random() * 14; lg.gain.value = vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur + 0.02); }
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.3)); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
// a little warbling phrase, different every time
function songbird(pan, vol) {
  const out = ambPan(pan), base = 2600 + Math.random() * 2200, n = 3 + Math.floor(Math.random() * 6);
  let t = ac.currentTime;
  for (let i = 0; i < n; i++) { const f = base * (0.75 + Math.random() * 0.6), d = 0.05 + Math.random() * 0.12; whistle(out, t, f, f * (0.7 + Math.random() * 0.7), d, vol * (0.6 + Math.random() * 0.4), Math.random() < 0.4 ? f * 0.04 : 0); t += d + 0.02 + Math.random() * 0.06; }
}
// "fee-bee": two clear notes falling a step
function chickadee(pan, vol) {
  const out = ambPan(pan), t = ac.currentTime, f = 3600 + Math.random() * 300;
  whistle(out, t, f, f * 0.99, 0.32, vol); whistle(out, t + 0.42, f * 0.83, f * 0.82, 0.34, vol * 0.9);
}
// a crow far off: harsh, nasal caws
function crow(pan, vol, n) {
  const out = ambPan(pan), lp = ac.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.value = 1300; lp.Q.value = 1.2; lp.connect(out);
  for (let i = 0; i < n; i++) {
    const t = ac.currentTime + i * (0.45 + Math.random() * 0.15), o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f = 520 + Math.random() * 60;
    o.type = 'sawtooth'; o2.type = 'square'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 0.86, t + 0.3); o2.frequency.setValueAtTime(f * 1.51, t); o2.frequency.linearRampToValueAtTime(f * 1.3, t + 0.3);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.03); g.gain.setValueAtTime(vol * 0.8, t + 0.22); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    o.connect(g); o2.connect(g); g.connect(lp); o.start(t); o2.start(t); o.stop(t + 0.36); o2.stop(t + 0.36);
  }
}
// a woodpecker drumming on a dead limb somewhere
function woodpecker(pan, vol) {
  const out = ambPan(pan), n = 12 + Math.floor(Math.random() * 10), t0 = ac.currentTime, gap = 0.045 + Math.random() * 0.015;
  for (let i = 0; i < n; i++) {
    const t = t0 + i * gap * (1 + i * 0.012), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = 1100 + Math.random() * 200; f.Q.value = 4;
    g.gain.setValueAtTime(vol * (1 - i / n * 0.5), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + 0.035);
  }
}

// ---- deer: hooves on leaves and dirt, the alarm blow, crashing off through the brush, a fawn's bleat, the fall
function burst(pos, dur, vol, freq, type = 'lowpass', freqEnd = freq, q = 1, at = 0) {
  if (!ac) return;
  const t = ac.currentTime + at, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(pos ? spatial(pos) : fxOut); src.start(t, Math.random() * 0.6); src.stop(t + dur + 0.02);
}
sfx.deerHoof = (pos, vol = 1) => {
  if (!ac) return;
  burst(pos, 0.07, 0.22 * vol, 260, 'lowpass', 120);
  burst(pos, 0.05, 0.05 * vol, 3200, 'bandpass', 2000, 0.8);   // leaves crunching under it
};
sfx.deerSnort = (pos, vol = 1) => {   // the blow: a hard puff of air through the nose, often twice
  if (!ac) return;
  const n = Math.random() < 0.6 ? 2 : 1;
  for (let i = 0; i < n; i++) { const at = i * (0.5 + Math.random() * 0.3); burst(pos, 0.42, 0.5 * vol, 1300, 'bandpass', 650, 1.4, at); burst(pos, 0.3, 0.25 * vol, 420, 'lowpass', 200, 1, at); }
};
sfx.deerBrush = (pos, vol = 1) => {   // branches whipping, dry leaves thrashed
  if (!ac) return;
  burst(pos, 0.35 + Math.random() * 0.2, 0.28 * vol, 2400, 'bandpass', 900, 0.7);
  for (let i = 0; i < 4; i++) burst(pos, 0.03, 0.18 * vol, 2800 + Math.random() * 2000, 'highpass', 2000, 0.7, Math.random() * 0.3);
  burst(pos, 0.12, 0.2 * vol, 200, 'lowpass', 90, 1, 0.05);
};
sfx.deerBleat = (pos, vol = 1) => {   // a fawn: thin and nasal
  if (!ac) return;
  const t = ac.currentTime, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(760, t); o.frequency.linearRampToValueAtTime(640, t + 0.45);
  l.frequency.value = 9; lg.gain.value = 18; l.connect(lg).connect(o.frequency);
  f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 2.5;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12 * vol, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  o.connect(f).connect(g).connect(pos ? spatial(pos) : fxOut); o.start(t); l.start(t); o.stop(t + 0.52); l.stop(t + 0.52);
};
sfx.deerFall = (pos, vol = 1) => {   // a heavy body going down in the leaves
  if (!ac) return;
  burst(pos, 0.45, 0.55 * vol, 160, 'lowpass', 60);
  burst(pos, 0.3, 0.16 * vol, 2600, 'bandpass', 1200, 0.7, 0.02);
  burst(pos, 0.2, 0.3 * vol, 120, 'lowpass', 50, 1, 0.22);
};
// [gore2] the tap that started the game already made somewhere to play sounds: have them made while the rest of it loads
if (globalThis.__boot?.ac) { warm(globalThis.__boot.ac); GF.warm(globalThis.__boot.ac.sampleRate, 'room'); }
