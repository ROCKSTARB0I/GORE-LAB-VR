// The small sounds of a bar: glass, liquid, paper. Plain noise and tones, nothing that's meant to be a voice
// (those are always the recordings).
let SFX = null, HEAD = null, YAW = null, nb = null;
export function init(sfx, headPos, yaw) { SFX = sfx; HEAD = headPos; YAW = yaw; }
const ac = () => SFX?.context?.() ?? null;
function out(pos, vol) {
  const a = ac(), g = a.createGain(); let k = vol;
  if (pos) {
    const h = HEAD(), dx = pos.x - h.x, dz = pos.z - h.z, d = Math.hypot(dx, dz, pos.y - h.y); k *= 1 / (1 + d * 0.6); if (k < 0.01 || d > 14) return null;
    const p = a.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, Math.sin(Math.atan2(dx, -dz) + YAW()))) * Math.min(1, d / 1.2); g.connect(p).connect(SFX.bus());
  } else g.connect(SFX.bus());
  g.gain.value = k; return g;
}
function noise(o, at, dur, vol, f0, f1, q = 1, type = 'bandpass') {
  const a = ac(); if (!nb) { nb = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = a.currentTime + at, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = nb; s.loop = true; s.loopStart = Math.random() * 0.5;
  f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.25)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(o); s.start(t); s.stop(t + dur + 0.02);
}
function ring(o, at, f, dur, vol, f1 = f) {
  const a = ac(), t = a.currentTime + at, s = a.createOscillator(), g = a.createGain(); s.frequency.setValueAtTime(f, t); if (f1 !== f) s.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(g).connect(o); s.start(t); s.stop(t + dur + 0.02);
}
const R = Math.random, last = {};
const KINDS = {
  // air gulping through liquid: a run of little rising blips over a soft hiss
  pour: (o, v) => { noise(o, 0, 0.28, 0.10 * v, 900, 1300, 0.8); for (let i = 0; i < 5; i++) { const f = 380 + R() * 700; ring(o, i * 0.05 + R() * 0.03, f, 0.05, 0.07 * v, f * 1.5); } },
  gulp: (o, v) => { ring(o, 0, 170, 0.09, 0.5 * v, 95); noise(o, 0.0, 0.07, 0.16 * v, 420, 240, 2); ring(o, 0.13, 120, 0.11, 0.4 * v, 210); noise(o, 0.13, 0.06, 0.10 * v, 600, 350, 2); },
  smash: (o, v) => { noise(o, 0, 0.05, 0.9 * v, 5200, 3200, 0.5, 'highpass'); noise(o, 0.01, 0.35, 0.4 * v, 7000, 4200, 0.8); for (let i = 0; i < 12; i++) ring(o, R() * R() * 0.4, 2300 + R() * 5200, 0.06 + R() * 0.16, 0.10 * v); ring(o, 0, 1300, 0.05, 0.25 * v); },
  patter: (o, v) => { noise(o, 0, 0.05, 0.16 * v, 2600 + R() * 1500, 1600, 1); },
  splat: (o, v) => { noise(o, 0, 0.12, 0.5 * v, 700 + R() * 300, 260, 0.9); noise(o, 0.02, 0.2, 0.22 * v, 2100, 900, 1.4); ring(o, 0.01, 160, 0.08, 0.25 * v, 80); },
  tink: (o, v) => { ring(o, 0, 3800 + R() * 2600, 0.09, 0.09 * v); },
  clink: (o, v) => { const f = 2150 + R() * 260; ring(o, 0, f, 0.35, 0.16 * v); ring(o, 0, f * 2.32, 0.22, 0.09 * v); ring(o, 0, f * 3.9, 0.10, 0.05 * v); noise(o, 0, 0.012, 0.3 * v, 5000, 5000, 1); },
  put: (o, v) => { ring(o, 0, 210, 0.05, 0.35 * v, 130); ring(o, 0.002, 2600, 0.07, 0.05 * v); noise(o, 0, 0.02, 0.2 * v, 1200, 700, 1); },
  paper: (o, v) => { for (let i = 0; i < 3; i++) noise(o, i * 0.035 + R() * 0.02, 0.05, 0.16 * v, 3400 + R() * 2200, 2400, 1.2); },
  leather: (o, v) => { noise(o, 0, 0.10, 0.20 * v, 520, 800, 1.6); noise(o, 0.07, 0.06, 0.10 * v, 1900, 1200, 2); },
  coin: (o, v) => { ring(o, 0, 5200, 0.18, 0.06 * v); ring(o, 0.04, 6900, 0.14, 0.05 * v); },
  // [v65] a card reader: the short read blip, then the two-tone "approved"
  tap: (o, v) => { ring(o, 0, 1760, 0.07, 0.07 * v); },
  approved: (o, v) => { ring(o, 0, 1568, 0.11, 0.08 * v); ring(o, 0.12, 2093, 0.2, 0.08 * v); },
  shutter: (o, v) => { noise(o, 0, 0.025, 0.35 * v, 4200, 2600, 1.2); noise(o, 0.045, 0.03, 0.28 * v, 3000, 1900, 1.2); },
  slide: (o, v) => { noise(o, 0, 0.09, 0.12 * v, 2600, 1800, 1.5); },
  till: (o, v) => { ring(o, 0, 2093, 0.4, 0.07 * v); ring(o, 0.06, 2637, 0.4, 0.06 * v); noise(o, 0.10, 0.12, 0.2 * v, 500, 900, 1); },
};
const GAP = { patter: 0.05, pour: 0.16, splat: 0.07, tink: 0.04, smash: 0.06 };
export function sound(kind, pos, v = 1) {
  const a = ac(); if (!a || a.state !== 'running' || !KINDS[kind]) return; const t = a.currentTime; if (t - (last[kind] ?? -9) < (GAP[kind] ?? 0.03)) return; last[kind] = t;
  const o = out(pos, Math.min(1.4, v)); if (o) KINDS[kind](o, 1);
}
