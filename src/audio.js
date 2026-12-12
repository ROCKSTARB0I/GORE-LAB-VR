// Synthesised sound effects -- no audio files. Weapons, impacts and bodies come
// from sfxgen.js (built sample by sample); menus and music are made here.
import { buffers, warm } from './sfxgen.js?v=57';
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
    lim.connect(ac.destination);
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
let sawLoops = null, flameLoop = null;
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
  // pos: where the gun is (other players and enemies); your own guns are right at your hands
  shot(kind, pos) { play(GUN_SOUND[kind] ?? 'pistol', pos, kind === 'minigun' ? 0.75 : 1, 1, kind === 'minigun' ? 0.08 : 0.04); },
  squish(pos) { play('squish', pos, 0.8); },
  splat(pos) { play('splat', pos); },
  thud(pos) { play('punchBody', pos, 0.9); },
  slice(pos) { play('cut', pos); play('swingMedium', pos, 0.5); },
  boom(pos) { play('explosion', pos, 1.2, 1, 0.08); },
  spawn() { tone('sine', 400, 1200, 0.12, 0.25); tone('triangle', 800, 1600, 0.1, 0.12); },
  tick() { tone('square', 1100, 1100, 0.03, 0.08); },
  click() { noise(0.018, 0.22, 2600, 'bandpass'); noise(0.035, 0.1, 700); },   // a plastic button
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
  if (!MF.bufs.has(file)) MF.bufs.set(file, fetch('music/' + file).then(r => { if (!r.ok) throw new Error(file); return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)).catch(() => null));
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
export const music = {
  get tracks() { return fileTracks() ?? TRACKS.map(t => ({ name: t.name })); },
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
    if (mBus) mBus.gain.setTargetAtTime(0, ac.currentTime, 0.1);
    MF.menu = mfStart(mb, { loopStart: j.menu.loopStart, loopEnd: j.menu.loopEnd, fade: 1.2, gain: j.menu.gain ?? 1 });
  },
  stopMenu(fade = 1) { mfStop(MF.intro, fade); mfStop(MF.menu, fade); MF.intro = MF.menu = null; },
  stopAll(fade = 0.3) { this.stopMenu(fade); mfStop(MF.song, fade); MF.song = null; },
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
const clubBuf = f => { if (!CLUB.bufs) CLUB.bufs = new Map(); if (!CLUB.bufs.has(f)) CLUB.bufs.set(f, fetch('music/club/' + f).then(r => r.ok ? r.arrayBuffer() : null).then(b => b && ac.decodeAudioData(b)).catch(() => null)); return CLUB.bufs.get(f); };
const isFight = t => t.fight || /fight|brawl|street/i.test(t.name + ' ' + t.file);
export const club = {
  // the techno sets (not the street-fight track)
  async sets() { await clubMeta(); return CLUB.list.filter(t => !isFight(t)); },
  async fightTrack() { await clubMeta(); return CLUB.list.find(isFight) ?? null; },
  // start the club's music out of n speakers (i: which set; it loops)
  async start(n, i = -1) {
    if (!ac) return; CLUB.want = true;
    const sets = await this.sets(); if (!sets.length || !CLUB.want) return;
    const k = i >= 0 ? i % sets.length : Math.floor(Math.random() * sets.length), tr = sets[k];
    const b = await clubBuf(tr.file); if (!b || !CLUB.want) return;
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
sfx.now = () => ac ? ac.currentTime : 0;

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
