// The Mountain Range's moving parts (maps/range.js builds the place itself):
//  - targets: glass bottles that shatter, cans that jump off the log and tumble, old pots and
//    pans on strings that ring, swing, spin, and drop when the string lets go
//  - the stopwatch: a big START button and a RESET one beside the bench, a 3-2-1 beep, and a
//    board you can read from the bench (the time, your best, how many are left). Best is saved.
//  - the map's own song (light, plucky, happy) and the wind, the creek and a woodpecker
// Everything is made here in code: the shapes (with props.js's builder), every sound and the
// tune. No files, no samples. Targets answer bullets (the map's ray()), blasts, thrown things,
// swung things and fists.
import * as THREE from '../vendor/three.module.js';
import { PB, rng } from './props.js?v=60';
import { sfx } from './audio.js?v=60';

const V3 = THREE.Vector3, Q = THREE.Quaternion, PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const R = (a = 0, b = 1) => a + (b - a) * Math.random();
const BEST_KEY = 'goreLabRangeBest';
const UP = new V3(0, 1, 0), _v = new V3(), _v2 = new V3(), _v3 = new V3(), _q = new Q(), _q2 = new Q(), _m = new THREE.Matrix4(), _c = new THREE.Color(), _s = new V3();

// ------------------------------------------------------------------ shapes (standing on y = 0, up the y axis)
function pbGeo(fill) { const b = new PB(); fill(b); const g = b.done(); g.computeBoundingSphere(); return g; }
// h: height, r: radius (for hits and tumbling), glass: the colour its bits are
const SHAPES = {
  beer: { h: 0.222, r: 0.031, glass: 0x6a3a14, b: b => b.lathe('glass', 0x5a3010, [[0, 0.003], [0.028, 0], [0.031, 0.005], [0.031, 0.055, 'l_bottle', 0xffffff], [0.031, 0.115, 'glass', 0x5a3010], [0.031, 0.135], [0.02, 0.165], [0.0125, 0.185], [0.0125, 0.21], [0.0145, 0.212, 'steel', 0xd0b040], [0.0145, 0.222], [0, 0.222]], { seg: 12 }) },
  wine: { h: 0.335, r: 0.038, glass: 0x2e5a30, b: b => b.lathe('glass', 0x24502a, [[0, 0.02], [0.036, 0], [0.038, 0.006], [0.038, 0.09, 'paper', 0xeee2c4], [0.038, 0.17, 'glass', 0x24502a], [0.038, 0.2], [0.03, 0.235], [0.016, 0.26], [0.0145, 0.305], [0.0162, 0.307, 'foil', 0x8a1a24], [0.0162, 0.335], [0, 0.335]], { seg: 12 }) },
  pop: { h: 0.236, r: 0.032, glass: 0x9ad0c4, b: b => b.lathe('glass', 0x8ec8bc, [[0, 0.003], [0.03, 0], [0.032, 0.006], [0.03, 0.03], [0.032, 0.06], [0.032, 0.068, 'paper', 0xf2c02a], [0.032, 0.112, 'glass', 0x8ec8bc], [0.03, 0.14], [0.016, 0.182], [0.0128, 0.222], [0.0146, 0.224, 'steel', 0xc8302a], [0.0146, 0.236], [0, 0.236]], { seg: 12 }) },
  soda: { h: 0.122, r: 0.034, b: b => { b.lathe('steel', 0xd8dce0, [[0, 0.006], [0.022, 0], [0.028, 0.002], [0.033, 0.012, 'l_soda', 0xffffff], [0.033, 0.104, 'steel', 0xd8dce0], [0.028, 0.116], [0.027, 0.122], [0.0255, 0.1215], [0.024, 0.118], [0, 0.118]], { seg: 12 }); b.box('steel', 0xc0c4c8, 0.012, 0.001, 0.02, { y: 0.1185, z: 0.008, b: 0.0003 }); } },
  beans: { h: 0.11, r: 0.038, b: b => b.lathe('steel', 0xd0d4d8, [[0, 0.004], [0.035, 0], [0.037, 0.004], [0.037, 0.009], [0.036, 0.013, 'l_beans', 0xffffff], [0.036, 0.097, 'steel', 0xd0d4d8], [0.037, 0.101], [0.037, 0.108], [0.031, 0.11], [0, 0.107]], { seg: 12 }) },
  // a skillet hangs by the hole in its handle (the handle runs along +x, the pan's inside faces +y)
  pan: { h: 0.05, r: 0.132, hang: [0.312, 0.07, 0], b: b => {
    b.lathe('iron', 0x8a8a8a, [[0, 0], [0.1, 0], [0.128, 0.045], [0.132, 0.048], [0.125, 0.048], [0.097, 0.006], [0, 0.006]], { seg: 22 });
    b.loft('iron', 0x8a8a8a, [[0.12, 0.04, 0, 0.018, 0.008, 3], [0.2, 0.055, 0, 0.014, 0.007, 3], [0.29, 0.07, 0, 0.016, 0.007, 3]], { axis: 'x', seg: 10 });
    b.torus('iron', 0x7a7a7a, 0.014, 0.0045, { x: 0.3, y: 0.07, rx: PI / 2, ts: 10, rs: 4 });
  } },
  // a pot hangs from a wire bail over its rim
  pot: { h: 0.2, r: 0.112, hang: [0, 0.335, 0], b: b => {
    b.lathe('steel', 0xd0d4d8, [[0, 0], [0.105, 0], [0.11, 0.006], [0.11, 0.17], [0.114, 0.174], [0.105, 0.17], [0.105, 0.008], [0, 0.008]], { seg: 22 });
    for (const s of [-1, 1]) b.sphere('steel', 0xb8bcc0, 0.012, { x: s * 0.114, y: 0.15, ws: 6, hs: 4 });
    b.tube('steel', 0xa8acb0, [[-0.116, 0.15, 0], [-0.1, 0.27, 0], [0, 0.335, 0], [0.1, 0.27, 0], [0.116, 0.15, 0]], 0.0025, { seg: 4, n: 16 });
  } },
};
const GEO = {};
const geoOf = k => GEO[k] ??= pbGeo(SHAPES[k].b);
// hanging things turn so the pan's handle points up its string and the inside faces the bench (+z)
const HANG_Q = { pan: new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(0, 1, 0), new V3(0, 0, 1), new V3(1, 0, 0))), pot: new Q() };

// ------------------------------------------------------------------ sounds (rendered once, sample by sample)
const BUF = {};
const ctxOK = () => { const ac = sfx.context?.(); return ac && ac.state !== 'closed' ? ac : null; };
function render(ac, secs, sr, fill, peak = 0.9, ch = 1) {
  const n = Math.ceil(secs * sr), b = ac.createBuffer(ch, n, sr);
  for (let c = 0; c < ch; c++) fill(b.getChannelData(c), sr, c);
  let mx = 1e-6; for (let c = 0; c < ch; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) mx = Math.max(mx, Math.abs(d[i])); }
  const k = peak / mx; for (let c = 0; c < ch; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] *= k; const f = Math.min(n, sr * 0.01 | 0); for (let i = 0; i < f; i++) d[n - 1 - i] *= i / f; }
  return b;
}
// a bank of decaying sine modes: [freq, amp, decay secs, start secs]
function modes(d, sr, list) {
  for (const [f, a, dec, t0 = 0, ph = 0] of list) {
    if (f >= sr / 2) continue;
    const i0 = t0 * sr | 0, n = Math.min(d.length - i0, dec * 7 * sr | 0), w = TAU * f / sr, k = Math.exp(-1 / (dec * sr));
    let e = a;
    for (let i = 0; i < n; i++) { d[i0 + i] += Math.sin(ph + w * i) * e; e *= k; }
  }
}
function noiseBurst(d, sr, r, t0, dur, amp, hp = 0, lp = 1) {
  const i0 = t0 * sr | 0, n = Math.min(d.length - i0, dur * 6 * sr | 0);
  let y = 0, xp = 0, l = 0;
  for (let i = 0; i < n; i++) {
    const x = r() * 2 - 1; y = hp ? hp * (y + x - xp) : x; xp = x; l += (y - l) * lp;
    d[i0 + i] += l * amp * Math.exp(-i / (dur * sr));
  }
}
const SND = {
  // a glass bottle going: the crack, the body's knock, a shower of tiny ringing pieces, the bits landing
  glass: (ac, v) => render(ac, 1.2, 32000, (d, sr) => {
    const r = rng(901 + v * 17);
    noiseBurst(d, sr, r, 0, 0.0025, 1.4, 0.6);
    modes(d, sr, [[180 + r() * 80, 0.35, 0.025], [520 + r() * 200, 0.25, 0.02]]);
    noiseBurst(d, sr, r, 0.001, 0.05, 0.35, 0.85);
    for (let k = 0; k < 90; k++) {
      const t0 = 0.002 + Math.pow(r(), 2.4) * 0.6, a = (0.08 + r() * 0.35) * Math.max(0.15, 1 - t0 * 1.3);
      modes(d, sr, [[2400 + r() * 9000, a, 0.006 + r() * 0.035, t0, r() * TAU], [5000 + r() * 8000, a * 0.4, 0.004 + r() * 0.012, t0, r() * TAU]]);
    }
    for (let k = 0; k < 14; k++) { const t0 = 0.3 + r() * 0.75; noiseBurst(d, sr, r, t0, 0.003, 0.12 * (1.1 - t0), 0.7); modes(d, sr, [[3000 + r() * 6000, 0.08, 0.01, t0]]); }
  }, 0.95),
  // a tin can: a bright tinny ping and the thump of it going
  can: (ac, v) => render(ac, 0.45, 32000, (d, sr) => {
    const r = rng(77 + v * 31), f = 950 + r() * 500;
    noiseBurst(d, sr, r, 0, 0.002, 0.9, 0.5);
    modes(d, sr, [[f, 0.6, 0.07], [f * 2.31, 0.45, 0.05], [f * 3.52, 0.3, 0.035], [f * 5.1, 0.2, 0.02], [f * 7.3, 0.12, 0.012], [170 + r() * 50, 0.5, 0.03]]);
  }, 0.9),
  // a can or a pan landing in the grass: duller and shorter
  land: (ac, v) => render(ac, 0.3, 24000, (d, sr) => {
    const r = rng(311 + v * 13), f = 600 + r() * 400;
    noiseBurst(d, sr, r, 0, 0.006, 0.6, 0, 0.3);
    modes(d, sr, [[f, 0.35, 0.03], [f * 2.4, 0.2, 0.02], [120 + r() * 40, 0.5, 0.04]]);
  }, 0.7),
  // countdown beeps, the GO, the finish ding and a little fanfare for a new best
  beep: ac => render(ac, 0.2, 24000, (d, sr) => { for (let i = 0; i < d.length; i++) { const t = i / sr, e = Math.min(1, t / 0.004) * Math.min(1, (0.16 - t) / 0.01); if (e > 0) d[i] = (Math.sin(TAU * 988 * t) + 0.25 * Math.sin(TAU * 2964 * t)) * e; } }, 0.55),
  go: ac => render(ac, 0.6, 24000, (d, sr) => { for (let i = 0; i < d.length; i++) { const t = i / sr, e = Math.min(1, t / 0.004) * Math.min(1, (0.5 - t) / 0.03); if (e > 0) d[i] = (Math.sin(TAU * 1480 * t) + 0.25 * Math.sin(TAU * 4440 * t)) * e; } }, 0.6),
  ding: ac => render(ac, 2.2, 32000, (d, sr) => { for (const [f, t0] of [[1318.5, 0], [1975.5, 0.16]]) modes(d, sr, [[f, 0.5, 0.7, t0], [f * 2.756, 0.2, 0.25, t0], [f * 5.404, 0.08, 0.08, t0]]); }, 0.6),
  best: ac => render(ac, 2.6, 32000, (d, sr) => { [1046.5, 1318.5, 1568, 2093].forEach((f, i) => modes(d, sr, [[f, 0.5, 0.8, i * 0.11], [f * 2.756, 0.18, 0.25, i * 0.11], [f * 5.404, 0.07, 0.08, i * 0.11]])); }, 0.65),
  // the big button: a plastic click and the switch's thunk
  press: ac => render(ac, 0.18, 24000, (d, sr) => { const r = rng(5); noiseBurst(d, sr, r, 0, 0.003, 0.8, 0.6); modes(d, sr, [[2300, 0.3, 0.008], [150, 0.6, 0.03, 0.004], [420, 0.25, 0.02, 0.004]]); }, 0.7),
  // a woodpecker in the pines, far off: a fast run of knocks that slows at the end
  pecker: (ac, v) => render(ac, 1.4, 24000, (d, sr) => {
    const r = rng(41 + v), n = 12 + (r() * 8 | 0); let t = 0.02;
    for (let k = 0; k < n; k++) { const a = 0.6 + 0.4 * Math.sin(k / n * PI); noiseBurst(d, sr, r, t, 0.002, a * 0.5, 0.2); modes(d, sr, [[900 + r() * 80, a * 0.6, 0.012, t], [1900 + r() * 200, a * 0.25, 0.006, t]]); t += 0.055 + k * k * 0.0004; }
  }, 0.8),
};
// pots and pans: each one its own pitch. Metal: a few inharmonic modes, beating pairs, a long ring.
function clangBuf(ac, f0, kind) {
  const iron = kind === 'pan';
  return render(ac, iron ? 1.6 : 2.6, 32000, (d, sr) => {
    const r = rng(f0 | 0);
    noiseBurst(d, sr, r, 0, 0.002, 1.2, 0.4);
    noiseBurst(d, sr, r, 0, 0.012, iron ? 0.5 : 0.25, 0, 0.25);
    const ratios = iron ? [1, 1.71, 2.62, 3.4, 4.53, 5.9] : [1, 1.59, 2.14, 2.65, 3.37, 4.1, 5.2, 6.6];
    const list = [];
    ratios.forEach((q, i) => {
      const f = f0 * q * (1 + (r() - 0.5) * 0.03), a = (iron ? 0.8 : 1) / Math.pow(i + 1, 0.55) * (0.7 + r() * 0.5), dec = (iron ? 0.45 : 1.25) / (1 + i * 0.45) * (0.8 + r() * 0.4);
      list.push([f, a, dec], [f * (1.0025 + r() * 0.003), a * 0.6, dec * 0.9, 0, r() * TAU]);
    });
    modes(d, sr, list);
  }, 0.9);
}
function snd(name, v = 0) {
  const ac = ctxOK(); if (!ac) return null;
  const key = name + v; if (!BUF[key]) { try { BUF[key] = SND[name](ac, v); } catch (e) { console.warn(e); return null; } }
  return BUF[key];
}
function play(name, pos, vol = 1, rate = 1, vars = 1) { const b = snd(name, Math.floor(Math.random() * vars)); if (b) sfx.playBuf?.(b, pos, vol, rate); }

// ------------------------------------------------------------------ geometry helpers
// closest approach between segments p0-p1 and q0-q1: squared distance, and the fraction along p
function segSeg(p0, p1, q0, q1) {
  const ux = p1.x - p0.x, uy = p1.y - p0.y, uz = p1.z - p0.z, vx = q1.x - q0.x, vy = q1.y - q0.y, vz = q1.z - q0.z, wx = p0.x - q0.x, wy = p0.y - q0.y, wz = p0.z - q0.z;
  const a = ux * ux + uy * uy + uz * uz, b = ux * vx + uy * vy + uz * vz, c = vx * vx + vy * vy + vz * vz, d = ux * wx + uy * wy + uz * wz, e = vx * wx + vy * wy + vz * wz;
  const D = a * c - b * b; let s, t;
  if (D < 1e-9) { s = 0; t = c > 1e-9 ? e / c : 0; } else { s = (b * e - c * d) / D; t = (a * e - b * d) / D; }
  s = clamp(s, 0, 1); t = c > 1e-9 ? clamp((b * s + e) / c, 0, 1) : 0; s = a > 1e-9 ? clamp((b * t - d) / a, 0, 1) : 0;
  const dx = wx + ux * s - vx * t, dy = wy + uy * s - vy * t, dz = wz + uz * s - vz * t;
  segSeg.s = s; return dx * dx + dy * dy + dz * dz;
}

// ------------------------------------------------------------------ the range
// L: { bottles, cans, hangers, supports, board, buttons, creek, trees }; see maps/range.js
export function makeRange(k, L) {
  const group = k.group, props = k.mat('props');
  const T = [];          // every target
  const meshes = {};     // kind -> InstancedMesh
  const counts = {};
  const add = (kind, o) => { (counts[kind] ??= []).push(o); };
  for (const b of L.bottles) add(b.kind, b);
  for (const c of L.cans) add(c.kind, c);
  for (const h of L.hangers) add(h.kind, h);
  for (const [kind, list] of Object.entries(counts)) {
    const m = new THREE.InstancedMesh(geoOf(kind), props, list.length);
    m.name = 'kit:range-' + kind; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, _c.setRGB(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    group.add(m); meshes[kind] = m;
    list.forEach((o, i) => {
      const sh = SHAPES[kind], s = o.s ?? 1, type = o.len ? 'hang' : sh.glass ? 'bottle' : 'can';
      const t = {
        type, kind, mesh: m, idx: i, s, tint: new THREE.Color().setRGB(...(o.tint ?? [1, 1, 1])),
        home: { pos: new V3(o.x, o.y ?? 0, o.z), quat: new Q().setFromAxisAngle(UP, o.ry ?? R(0, TAU)) },
        pos: new V3(), quat: new Q(), vel: new V3(), ang: new V3(), state: 'stand', done: false, hits: 0, cd: 0, lit: -1,
        r: sh.r * s, h: sh.h * s, glass: sh.glass, f0: o.f0, ringCd: 0, landCd: 0,
      };
      if (type === 'hang') {
        Object.assign(t, { pivot: new V3(o.x, o.y, o.z), len: o.len, hang: new V3(...sh.hang).multiplyScalar(s), baseQ: HANG_Q[kind].clone().premultiply(new Q().setFromAxisAngle(UP, o.ry ?? 0)), sx: 0, sz: 0, vx: 0, vz: 0, tw: 0, vtw: 0, mass: (kind === 'pan' ? 1.8 : 1.1) * s * s });
        t.r = kind === 'pan' ? 0.14 * s : 0.12 * s;
      }
      T.push(t);
    });
  }
  const N = T.length;
  const supports = L.supports ?? [];
  // the highest support top under (x, z) that something at height y could be resting on
  const floorAt = (x, z, y) => { let f = 0; for (const [x0, z0, x1, z1, top] of supports) if (x > x0 && x < x1 && z > z0 && z < z1 && top <= y + 0.06 && top > f) f = top; return f; };

  // ---- glass bits
  const SH_MAX = 280;
  const shardGeo = (() => {   // a thin curved sliver: two triangles, a little bent, both sides
    const g = new THREE.BufferGeometry(), P = [-0.5, 0, 0, 0.5, 0, 0.02, 0.1, 0.9, 0, -0.15, -0.6, 0.015];
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex([0, 1, 2, 0, 3, 1]); g.computeVertexNormals(); return g;
  })();
  const shardMat = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0xffffff, shininess: 140, side: THREE.DoubleSide, transparent: true, opacity: 0.82, depthWrite: false });
  const shards = new THREE.InstancedMesh(shardGeo, shardMat, SH_MAX);
  shards.name = 'range:shards'; shards.count = 0; shards.frustumCulled = false; shards.renderOrder = 2;
  shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shards.setColorAt(0, _c.setRGB(1, 1, 1)); shards.instanceColor.setUsage(THREE.DynamicDrawUsage);
  group.add(shards);
  const SH = [];   // { pos, vel, q, spin(axis*rate), size, rest }
  let shNext = 0, shDirty = false;
  function shatter(t, at, dir, power) {
    t.state = 'gone'; t.done = true; show(t);
    const n = 26 + (Math.random() * 10 | 0), col = _c.setHex(t.glass);
    play('glass', at, 2.2, R(0.92, 1.08), 3);
    for (let i = 0; i < n; i++) {
      let sd;
      if (SH.length < SH_MAX) { sd = { pos: new V3(), vel: new V3(), q: new Q(), spin: new V3(), size: 0, rest: false }; SH.push(sd); }
      else { sd = SH[shNext]; shNext = (shNext + 1) % SH_MAX; }
      const y = t.home.pos.y + R(0.01, t.h * 0.95);
      sd.pos.set(t.pos.x + R(-1, 1) * t.r * 0.8, y, t.pos.z + R(-1, 1) * t.r * 0.8);
      // most of it goes on with the bullet, the rest bursts out every way
      const out = _v.set(sd.pos.x - t.pos.x, R(-0.2, 1), sd.pos.z - t.pos.z).normalize();
      sd.vel.copy(out).multiplyScalar(R(0.6, 2.6)).addScaledVector(dir, R(0.5, 3.2) * Math.min(2, power)).add(_v2.set(0, R(0.5, 2.2), 0));
      sd.q.setFromAxisAngle(_v2.set(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(), R(0, TAU));
      sd.spin.set(R(-1, 1), R(-1, 1), R(-1, 1)).normalize().multiplyScalar(R(6, 26));
      sd.size = (i < 4 ? R(0.035, 0.06) : i < 14 ? R(0.018, 0.035) : R(0.006, 0.016)) * t.s;
      sd.rest = false; sd.col = col.clone().multiplyScalar(1.4);
      sd.i = SH.indexOf(sd);
    }
    shDirty = true;
  }
  function shardTick(dt) {
    if (!SH.length) return;
    let moving = false;
    for (const s of SH) {
      if (s.rest) continue;
      moving = true;
      s.vel.y -= 9.8 * dt; s.vel.multiplyScalar(Math.exp(-0.25 * dt));
      s.pos.addScaledVector(s.vel, dt);
      const f = floorAt(s.pos.x, s.pos.z, s.pos.y);
      if (s.pos.y < f + 0.003) {
        s.pos.y = f + 0.003;
        if (s.vel.y < -1.2) { s.vel.y *= -0.25; s.vel.x *= 0.5; s.vel.z *= 0.5; s.spin.multiplyScalar(0.5); }
        else {   // it settles, lying flat-ish
          s.rest = true; s.vel.set(0, 0, 0);
          _q.setFromAxisAngle(_v.set(1, 0, 0), PI / 2 + R(-0.25, 0.25)); s.q.copy(_q.premultiply(_q2.setFromAxisAngle(UP, R(0, TAU))));
        }
      }
      if (!s.rest) { const w = s.spin.length(); if (w > 0.01) s.q.premultiply(_q.setFromAxisAngle(_v.copy(s.spin).divideScalar(w), w * dt)); }
    }
    if (moving || shDirty) {
      SH.forEach((s, i) => { shards.setMatrixAt(i, _m.compose(s.pos, s.q, _s.setScalar(s.size))); shards.setColorAt(i, s.col); });
      shards.count = SH.length; shards.instanceMatrix.needsUpdate = true; shards.instanceColor.needsUpdate = true; shDirty = false;
    }
  }

  // ---- strings
  const hangers = T.filter(t => t.type === 'hang');
  const strGeo = new THREE.BufferGeometry(); strGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(hangers.length * 6), 3));
  const strings = new THREE.LineSegments(strGeo, new THREE.LineBasicMaterial({ color: 0x5a4a38 }));
  strings.name = 'range:strings'; strings.frustumCulled = false; group.add(strings);

  // ---- placing a target's picture
  function show(t) {
    if (t.state === 'gone') t.mesh.setMatrixAt(t.idx, _m.makeScale(0, 0, 0));
    else t.mesh.setMatrixAt(t.idx, _m.compose(t.pos, t.quat, _s.setScalar(t.s)));
    t.mesh.instanceMatrix.needsUpdate = true;
    // re-light it from the bake when it's moved a bit
    if (t.lit < 0 || Math.abs(t.pos.x - t.lx) + Math.abs(t.pos.y - t.ly) + Math.abs(t.pos.z - t.lz) > 0.2) {
      t.lx = t.pos.x; t.ly = t.pos.y; t.lz = t.pos.z; t.lit = 1;
      k.lightAt(t.pos.x, t.pos.y + 0.1, t.pos.z, _c); _c.multiply(t.tint);
      t.mesh.setColorAt(t.idx, _c); t.mesh.instanceColor.needsUpdate = true;
    }
  }
  // where a hanging thing is, from its swing and twist
  const hangEnd = new V3(), hangDir = new V3();
  function placeHanger(t) {
    hangDir.set(Math.tan(t.sx), -1, Math.tan(t.sz)).normalize();
    hangEnd.copy(t.pivot).addScaledVector(hangDir, t.len);
    _q.setFromUnitVectors(_v.set(0, -1, 0), hangDir);
    t.quat.copy(_q).multiply(_q2.setFromAxisAngle(UP, t.tw)).multiply(t.baseQ);
    t.pos.copy(hangEnd).sub(_v.copy(t.hang).applyQuaternion(t.quat));
  }
  // the middle of a target (for hits), in world space
  function centre(t, out) {
    if (t.type === 'hang') { const sh = SHAPES[t.kind]; return out.set(0, (t.kind === 'pan' ? 0.025 : sh.h * 0.5), 0).multiplyScalar(t.s).applyQuaternion(t.quat).add(t.pos); }
    return out.set(0, t.h * 0.5, 0).applyQuaternion(t.quat).add(t.pos);
  }
  function reset() {
    for (const t of T) {
      t.state = t.type === 'hang' ? 'hang' : 'stand'; t.done = false; t.hits = 0; t.cd = 0; t.ringCd = 0; t.landCd = 0;
      t.vel.set(0, 0, 0); t.ang.set(0, 0, 0);
      if (t.type === 'hang') { t.sx = t.sz = t.vx = t.vz = t.tw = t.vtw = 0; placeHanger(t); }
      else { t.pos.copy(t.home.pos); t.quat.copy(t.home.quat); }
      t.lit = -1; show(t);
    }
    SH.length = 0; shNext = 0; shards.count = 0;
    drawStrings();
  }
  function drawStrings() {
    const a = strGeo.attributes.position.array;
    hangers.forEach((t, i) => {
      a[i * 6] = t.pivot.x; a[i * 6 + 1] = t.pivot.y; a[i * 6 + 2] = t.pivot.z;
      if (t.state === 'hang') { _v.copy(t.hang).applyQuaternion(t.quat).add(t.pos); a[i * 6 + 3] = _v.x; a[i * 6 + 4] = _v.y; a[i * 6 + 5] = _v.z; }
      else { a[i * 6 + 3] = t.pivot.x + Math.sin(t.tw * 3) * 0.02; a[i * 6 + 4] = t.pivot.y - t.len * 0.4; a[i * 6 + 5] = t.pivot.z; }   // the snapped end, dangling
    });
    strGeo.attributes.position.needsUpdate = true; strGeo.computeBoundingSphere();
  }

  // ---- hits: from a bullet, a blast, a thrown thing, a swing or a fist
  // dir: unit direction it was going; power: about 1 for a pistol round, more for big guns and blasts
  function hit(t, at, dir, power = 1, how = 'shot') {
    if (t.state === 'gone') return;
    const now = performance.now();
    if (how !== 'shot' && now < t.cd) return;
    t.cd = now + 250;
    t.hits++;
    if (t.type === 'bottle') { shatter(t, at, dir, power); count(); return; }
    if (t.type === 'can') {
      if (!t.done) { t.done = true; count(); }
      t.state = 'fly';
      t.vel.copy(dir).multiplyScalar(R(2.2, 3.4) * Math.min(2.5, 0.7 + power * 0.5)).add(_v.set(0, R(1.6, 3.0) + Math.min(1.5, power * 0.3), 0));
      // spun by where it was struck
      centre(t, _v2); _v3.subVectors(at, _v2);
      t.ang.crossVectors(_v3, dir).multiplyScalar(260).add(_v.set(R(-6, 6), R(-6, 6), R(-6, 6)));
      if (t.ang.length() > 32) t.ang.setLength(32);
      play('can', at, how === 'shot' ? 1.6 : 1.2, R(0.9, 1.12), 3);
      return;
    }
    // pots and pans: a clang, a swing and a spin; enough of a knock and the string goes
    if (!t.done) { t.done = true; count(); }
    ring(t, at, Math.min(1.6, 0.6 + power * 0.35));
    if (t.state === 'hang') {
      const k2 = Math.min(3.5, power) * (how === 'shot' ? 1 : 0.7) / (t.mass * t.len);
      t.vx += dir.x * k2 * R(0.8, 1.2); t.vz += dir.z * k2 * R(0.8, 1.2);
      centre(t, _v2); _v3.subVectors(at, _v2).cross(dir);
      t.vtw += clamp(_v3.y * 120, -14, 14) + R(-2, 2);
      const snap = power >= 3.2 ? 0.5 : t.hits >= 7 ? 0.6 : 0;
      if (Math.random() < snap) {   // the string lets go
        t.state = 'fly';
        t.vel.set(t.vx * t.len, R(0.2, 1), t.vz * t.len).addScaledVector(dir, 1.2);
        t.ang.set(R(-5, 5), t.vtw * 0.3 + R(-3, 3), R(-5, 5));
        drawStrings();
      }
    } else {   // already down: knocked along the ground
      t.state = 'fly';
      t.vel.copy(dir).multiplyScalar(R(1, 2) * Math.min(2, power)).add(_v.set(0, R(1, 2), 0));
      t.ang.set(R(-8, 8), R(-8, 8), R(-8, 8));
    }
  }
  function ring(t, at, vol) {
    const ac = ctxOK(); if (!ac) return;
    const key = 'clang' + t.f0;
    if (!BUF[key]) BUF[key] = clangBuf(ac, t.f0, t.kind);
    if (performance.now() < t.ringCd) vol *= 0.6;
    t.ringCd = performance.now() + 120;
    sfx.playBuf?.(BUF[key], at, 1.7 * vol, R(0.98, 1.02));
  }
  // a can, or a pot or pan off its string, flying and tumbling and coming to rest
  function bodyTick(t, dt) {
    t.vel.y -= 9.8 * dt;
    t.pos.addScaledVector(t.vel, dt);
    const w = t.ang.length(); if (w > 1e-3) t.quat.premultiply(_q.setFromAxisAngle(_v.copy(t.ang).divideScalar(w), w * dt)).normalize();
    // the lowest point: a can is a short cylinder, a pan a disc
    const ax = _v.set(0, 1, 0).applyQuaternion(t.quat), ay = Math.abs(ax.y), side = Math.sqrt(Math.max(0, 1 - ax.y * ax.y));
    const disc = t.kind === 'pan', r = disc ? 0.132 * t.s : t.r, hh = disc ? 0.024 * t.s : t.h / 2;
    centre(t, _v2);
    const low = _v2.y - hh * ay - r * side, f = floorAt(_v2.x, _v2.z, low + 0.02);
    if (low < f) {
      t.pos.y += f - low;
      const sp = -t.vel.y;
      if (sp > 1.3 && performance.now() > t.landCd) { t.landCd = performance.now() + 90; if (t.type === 'hang') ring(t, _v2, Math.min(0.8, sp * 0.15)); else play('land', _v2, Math.min(1.2, sp * 0.3), R(0.9, 1.15), 3); }
      if (t.vel.y < 0) t.vel.y = sp > 1 ? sp * 0.28 : 0;
      t.vel.x *= Math.exp(-7 * dt); t.vel.z *= Math.exp(-7 * dt); t.ang.multiplyScalar(Math.exp(-5 * dt));
      // settle into a way it can lie: a can upright or on its side, a pan flat
      let want;
      if (disc || ay > 0.72) want = _v3.set(0, Math.sign(ax.y) || 1, 0);
      else want = _v3.set(ax.x, 0, ax.z).normalize();
      _q.setFromUnitVectors(ax, want); _q2.identity().slerp(_q, Math.min(1, dt * 7)); t.quat.premultiply(_q2).normalize();
      // a can on its side rolls a little
      if (!disc && ay <= 0.72) { const roll = _v.crossVectors(want, UP).normalize(); const v = t.vel.x * roll.x + t.vel.z * roll.z; t.ang.copy(want).multiplyScalar(-v / Math.max(0.02, r)); }
      if (t.vel.lengthSq() < 0.02 && sp < 0.3) { t.state = 'rest'; t.vel.set(0, 0, 0); t.ang.set(0, 0, 0); }
    }
    if (t.pos.y < -3) { t.state = 'rest'; t.pos.copy(t.home.pos); }
    show(t);
  }
  function hangTick(t, dt) {
    const g = 9.8 / t.len, c = 0.55;
    t.vx += (-g * Math.sin(t.sx) - c * t.vx) * dt; t.vz += (-g * Math.sin(t.sz) - c * t.vz) * dt;
    t.sx = clamp(t.sx + t.vx * dt, -1.25, 1.25); t.sz = clamp(t.sz + t.vz * dt, -1.25, 1.25);
    t.vtw += (-1.2 * t.tw - 0.7 * t.vtw) * dt; t.tw += t.vtw * dt;
    // a gentle sway in the mountain breeze even when nobody's shooting
    t.vx += Math.sin(clock * 0.7 + t.idx * 1.9) * 0.012 * dt; t.vz += Math.sin(clock * 0.53 + t.idx) * 0.02 * dt;
    placeHanger(t); show(t);
  }

  // ---- the stopwatch
  const W = { st: 'idle', t: 0, cnt: 0, best: null, newBest: false, done: 0, flash: 0, beeps: 0 };
  try { const b = parseFloat(localStorage.getItem(BEST_KEY)); if (b > 0) W.best = b; } catch { /* private mode */ }
  function count() { W.done = T.filter(t => t.done).length; }
  function start() {
    reset(); count();
    Object.assign(W, { st: 'count', cnt: 0, t: 0, newBest: false, beeps: 0 });
    drawBoard(true);
  }
  function stopReset() { reset(); count(); Object.assign(W, { st: 'idle', t: 0, newBest: false }); drawBoard(true); }
  function finish() {
    W.st = 'done'; W.flash = 0;
    if (W.best === null || W.t < W.best) { W.best = W.t; W.newBest = true; try { localStorage.setItem(BEST_KEY, W.t.toFixed(3)); } catch { /* ignore */ } }
    play(W.newBest ? 'best' : 'ding', L.board.pos, 1.4);
    drawBoard(true);
  }

  // ---- the board: a canvas on a plank sign, digits drawn as seven segments (readable from the bench)
  const BW = 1024, BH = 512, cv = document.createElement('canvas'); cv.width = BW; cv.height = BH;
  const g = cv.getContext('2d'), boardTex = new THREE.CanvasTexture(cv); boardTex.colorSpace = THREE.SRGBColorSpace; boardTex.anisotropy = 4;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(L.board.w, L.board.h), new THREE.MeshBasicMaterial({ map: boardTex, fog: false }));
  board.name = 'range:board'; board.position.set(...L.board.pos); board.rotation.y = L.board.yaw; group.add(board);
  L.board.pos = board.position;
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '', G: 'acdef', O: 'abcdef' };
  function digit(ch, x, y, w, h, on, off) {
    const t = w * 0.17, segs = SEG[ch] ?? '';
    const bar = (s, horiz, bx, by, len) => {
      g.fillStyle = segs.includes(s) ? on : off; g.beginPath();
      if (horiz) { g.moveTo(bx, by); g.lineTo(bx + t / 2, by - t / 2); g.lineTo(bx + len - t / 2, by - t / 2); g.lineTo(bx + len, by); g.lineTo(bx + len - t / 2, by + t / 2); g.lineTo(bx + t / 2, by + t / 2); }
      else { g.moveTo(bx, by); g.lineTo(bx + t / 2, by + t / 2); g.lineTo(bx + t / 2, by + len - t / 2); g.lineTo(bx, by + len); g.lineTo(bx - t / 2, by + len - t / 2); g.lineTo(bx - t / 2, by + t / 2); }
      g.fill();
    };
    const gap = t * 0.12, hh = h / 2;
    bar('a', true, x + gap, y, w - gap * 2); bar('g', true, x + gap, y + hh, w - gap * 2); bar('d', true, x + gap, y + h, w - gap * 2);
    bar('f', false, x, y + gap, hh - gap * 2); bar('b', false, x + w, y + gap, hh - gap * 2); bar('e', false, x, y + hh + gap, hh - gap * 2); bar('c', false, x + w, y + hh + gap, hh - gap * 2);
  }
  // a time as seven-segment digits, right-aligned at x
  function segTime(secs, xr, y, h, on, off) {
    const w = h * 0.5, step = w * 1.45, s = secs === null ? '--.--' : secs < 60 ? secs.toFixed(2).padStart(5, ' ') : Math.floor(secs / 60) + ':' + (secs % 60).toFixed(1).padStart(4, '0');
    let x = xr;
    for (let i = s.length - 1; i >= 0; i--) {
      const ch = s[i];
      if (ch === '.' || ch === ':') {
        g.fillStyle = on; const r = h * 0.075;
        if (ch === '.') { g.beginPath(); g.arc(x - r * 1.6, y + h, r, 0, TAU); g.fill(); }
        else for (const yy of [0.3, 0.72]) { g.beginPath(); g.arc(x - r * 1.6, y + h * yy, r, 0, TAU); g.fill(); }
        x -= r * 4; continue;
      }
      x -= step; digit(ch, x, y, w, h, on, off);
    }
  }
  let boardKey = '', boardT = 0;
  function drawBoard(force = false) {
    const blink = Math.floor(clock * 2.2) % 2 === 0;
    let big = W.t, status, statusCol = '#f2e6c8';
    if (W.st === 'idle') { status = blink ? 'HIT START' : ''; big = 0; }
    else if (W.st === 'count') { status = 'GET READY'; }
    else if (W.st === 'run') status = W.cnt < 0.8 ? 'GO!' : 'SHOOT THEM ALL';
    else { status = W.newBest ? (blink ? 'NEW BEST!' : '') : 'DONE!'; statusCol = W.newBest ? '#ffd23a' : '#8ff08a'; }
    const cd = W.st === 'count' ? String(3 - Math.min(2, Math.floor(W.cnt))) : '';
    const key = [W.st, W.st === 'run' ? Math.floor(W.t * 20) : W.t.toFixed(2), W.best, W.done, status, cd].join('|');
    if (!force && key === boardKey) return;
    boardKey = key;
    // the panel
    g.fillStyle = '#121310'; g.fillRect(0, 0, BW, BH);
    const q = g.createLinearGradient(0, 0, 0, BH); q.addColorStop(0, 'rgba(255,255,255,0.05)'); q.addColorStop(1, 'rgba(0,0,0,0.25)'); g.fillStyle = q; g.fillRect(0, 0, BW, BH);
    g.strokeStyle = '#3a3a34'; g.lineWidth = 6; g.strokeRect(10, 10, BW - 20, BH - 20);
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = 'bold 34px "Avenir Next", "Trebuchet MS", sans-serif'; g.fillStyle = '#c9b48a';
    g.fillText('STOPWATCH', 40, 52);
    g.textAlign = 'right'; g.fillStyle = statusCol; g.font = 'bold 40px "Avenir Next", "Trebuchet MS", sans-serif'; g.fillText(status, BW - 40, 52);
    // the big time (or the countdown)
    const ON = '#ffae2a', OFF = 'rgba(255,174,42,0.07)';
    if (cd) {
      digit(Number(cd), BW / 2 - 70, 110, 140, 250, ON, OFF);
    } else segTime(big, BW - 60, 115, 240, W.st === 'done' && W.newBest && !blink ? '#ffd86a' : ON, OFF);
    // best and targets
    g.textAlign = 'left'; g.font = 'bold 34px "Avenir Next", "Trebuchet MS", sans-serif'; g.fillStyle = '#7fd67a'; g.fillText('BEST', 40, 440);
    segTime(W.best, 400, 405, 70, '#6ee06a', 'rgba(110,224,106,0.07)');
    g.textAlign = 'right'; g.fillStyle = '#c9b48a'; g.fillText('TARGETS', BW - 210, 440);
    g.font = 'bold 64px "Avenir Next", "Trebuchet MS", sans-serif'; g.fillStyle = '#f2e6c8'; g.fillText(`${N - W.done}`, BW - 40, 440);
    boardTex.needsUpdate = true;
  }

  // ---- the buttons: big mushroom caps (green START, red RESET) that go down when pressed
  const capGeo = pbGeo(b => b.lathe('plastic', 0xffffff, [[0, 0.055], [0.05, 0.053], [0.068, 0.042], [0.072, 0.028], [0.068, 0.02], [0.03, 0.018], [0.03, 0], [0, 0]], { seg: 20 }));
  const caps = new THREE.InstancedMesh(capGeo, new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 70, specular: 0x666666 }), L.buttons.length);
  caps.name = 'range:buttons'; caps.frustumCulled = false; caps.instanceMatrix.setUsage(THREE.DynamicDrawUsage); caps.setColorAt(0, _c.setRGB(1, 1, 1)); caps.instanceColor.setUsage(THREE.DynamicDrawUsage);
  group.add(caps);
  const BT = L.buttons.map((b, i) => ({ ...b, i, base: new V3(b.x, b.y, b.z), down: 0, col: new THREE.Color(b.kind === 'start' ? 0x2fbf4a : 0xd8322a), touch: new Set() }));
  function drawButtons() {
    for (const b of BT) {
      caps.setMatrixAt(b.i, _m.compose(_v.copy(b.base).add(_v2.set(0, -0.022 * Math.min(1, b.down / 0.08), 0)), _q.identity(), _s.setScalar(1)));
      let k2 = 1;
      if (b.kind === 'start' && (W.st === 'idle' || W.st === 'done')) k2 = 0.85 + 0.5 * Math.max(0, Math.sin(clock * 5));   // it glows to be pressed
      caps.setColorAt(b.i, _c.copy(b.col).multiplyScalar(k2));
    }
    caps.instanceMatrix.needsUpdate = true; caps.instanceColor.needsUpdate = true;
  }
  function press(b) {
    if (b.down > 0.05) return;
    b.down = 0.25;
    play('press', b.base, 1.2);
    if (b.kind === 'start') start(); else stopReset();
  }
  const capTop = (b, out) => out.copy(b.base).setY(b.base.y + 0.055);

  // ---- the game's things (from the map's attach)
  let G = null, clock = 0, lastFrame = 0, blastHooked = null;
  const prevTip = new WeakMap(), prevHand = new WeakMap(), prevItem = new WeakMap();
  function attach(ctx) {
    G = ctx;
    // blasts (grenades, rockets, barrels) push the map's loose things through items.push: catch those too
    const it = ctx.items;
    if (it && !it._rangeHook) {
      const orig = it.push.bind(it);
      it.push = (at, radius, strength) => { orig(at, radius, strength); try { it._rangeHook?.(at, radius, strength); } catch (e) { console.error(e); } };
    }
    if (it) it._rangeHook = (at, radius, strength) => { if (performance.now() - lastFrame < 500) blast(at, radius, strength); };
    blastHooked = it;
  }
  function blast(at, radius, strength) {
    for (const t of T) {
      centre(t, _v); const d = _v.distanceTo(at);
      if (d > radius * 1.4) continue;
      hit(t, _v.clone(), _v2.subVectors(_v, at).normalize().clone(), Math.max(1, strength * 0.4 * (1 - d / (radius * 1.4))), 'blast');
    }
  }

  // ---- things moving through the targets: thrown items, loose tools, balls, swung blades and bats, fists
  const SA = new V3(), SB = new V3();
  function touchTargets(a, b, rad, dir, power, how) {
    for (const t of T) {
      if (t.state === 'gone') continue;
      centre(t, _v);
      const rr = t.r + rad + (t.type === 'bottle' || t.type === 'can' ? t.h * 0.35 : 0.02);
      if (segSeg(a, b, _v, _v) < rr * rr) hit(t, _v.clone(), dir.clone(), power, how);
    }
    for (const bt of BT) { capTop(bt, _v); if (segSeg(a, b, _v, _v) < (0.08 + rad) ** 2 && how !== 'thrown') press(bt); }
  }
  function contacts(dt) {
    if (!G || dt <= 0) return;
    // thrown loose things (cans, bottles, firewood...): where they went since the last frame
    for (const it of G.items?.awake ?? []) {
      const pv = prevItem.get(it); prevItem.set(it, it.pos.clone());
      if (it.held || !pv || (it.speed ?? 0) < 3) continue;
      _v3.subVectors(it.pos, pv); if (_v3.lengthSq() < 1e-6 || _v3.lengthSq() > 4) continue;
      touchTargets(pv, it.pos, Math.max(it.half.x, it.half.y, it.half.z) * 0.8, _v3.normalize().clone(), Math.min(3, (it.mass ?? 1) * it.speed * 0.25), 'thrown');
    }
    // tools: thrown ones flying, and melee ones swung
    for (const t of G.tools ?? []) {
      if (t.npc || t.holster || !t.mesh) continue;
      const len = t.def?.len ?? 0.3;
      SA.copy(t.mesh.position); SB.set(0, 0, -len).applyQuaternion(t.mesh.quaternion).add(t.mesh.position);
      const pv = prevTip.get(t); prevTip.set(t, SB.clone());
      if (!pv) continue;
      const sp = pv.distanceTo(SB) / dt;
      if (sp < (t.held ? 2.2 : 3) || sp > 60) continue;
      if (!t.held && !t.def?.melee && sp < 3) continue;
      _v3.subVectors(SB, pv).normalize();
      touchTargets(SA, SB, 0.03, _v3, Math.min(3, sp * (t.def?.heavy ? 0.6 : 0.3)), t.held ? 'melee' : 'thrown');
    }
    // fists (an empty hand moving fast) and fingers on the buttons
    for (const h of G.hands?.() ?? []) {
      if (!h.pos) continue;
      const pv = prevHand.get(h); prevHand.set(h, h.pos.clone());
      if (h.ctrl && h.active) for (const bt of BT) {   // VR: press it with your hand (or whatever you're holding)
        capTop(bt, _v); const dx = h.pos.x - _v.x, dz = h.pos.z - _v.z, dy = h.pos.y - _v.y;
        const on = dx * dx + dz * dz < 0.085 * 0.085 && dy > -0.06 && dy < 0.07;
        if (on && !bt.touch.has(h)) press(bt);
        if (on) bt.touch.add(h); else bt.touch.delete(h);
      }
      if (!pv || h.held || !h.ctrl) continue;
      const sp = pv.distanceTo(h.pos) / dt;
      if (sp > 2.4 && sp < 40) touchTargets(pv, h.pos, 0.05, _v3.subVectors(h.pos, pv).normalize().clone(), Math.min(2, sp * 0.25), 'melee');
    }
    for (const b of G.balls ?? []) {
      const p = b.p; if (!p) continue;
      const pv = prevItem.get(b); prevItem.set(b, p.pos.clone());
      if (!pv) continue;
      _v3.subVectors(p.pos, pv); const sp = _v3.length() / dt;
      if (sp < 3 || sp > 80) continue;
      touchTargets(pv, p.pos, 0.14, _v3.normalize().clone(), Math.min(2, sp * 0.2), 'thrown');
    }
    // desktop: click with an empty hand while looking at a button within reach
    const d = G.desk;
    if (d && !G.inVR?.()) {
      if (d.trigger && !d.wasRangeTrig && !d.held) {
        const o = G.headPos(), fw = _v2.set(0, 0, -1).applyQuaternion(G.camera.getWorldQuaternion(_q));
        _v3.copy(o).addScaledVector(fw, 2.6);
        for (const bt of BT) { capTop(bt, _v); if (segSeg(o, _v3, _v, _v) < 0.1 * 0.1) { press(bt); break; } }
      }
      d.wasRangeTrig = d.trigger;
    }
  }

  // ---- the ray (from the game's hitscan): the nearest target or button along it
  function ray(o, dir, maxT) {
    _v3.copy(o).addScaledVector(dir, maxT);
    let best = null, bt = maxT;
    for (const t of T) {
      if (t.state === 'gone') continue;
      let d2;
      if (t.type === 'hang' && t.kind === 'pan') { centre(t, _v); d2 = segSeg(o, _v3, _v, _v); }
      else {   // a cylinder: its axis, a bit inside each end
        _v.set(0, t.h * 0.1, 0).applyQuaternion(t.quat).add(t.pos); _v2.set(0, t.h * (t.type === 'hang' ? 0.8 : 0.92), 0).applyQuaternion(t.quat).add(t.pos);
        if (t.type === 'hang') { _v.set(0, 0.02 * t.s, 0).applyQuaternion(t.quat).add(t.pos); _v2.set(0, SHAPES.pot.h * t.s * 0.9, 0).applyQuaternion(t.quat).add(t.pos); }
        d2 = segSeg(o, _v3, _v, _v2);
      }
      const rr = t.r + 0.008;
      if (d2 < rr * rr) { const tt = segSeg.s * maxT - Math.sqrt(Math.max(0, rr * rr - d2)); if (tt > 0 && tt < bt) { bt = tt; best = t; } }
    }
    for (const b of BT) { capTop(b, _v); _v.y -= 0.02; const d2 = segSeg(o, _v3, _v, _v); if (d2 < 0.075 * 0.075) { const tt = segSeg.s * maxT; if (tt > 0 && tt < bt) { bt = tt; best = b; } } }
    if (!best) return null;
    if (best.kind === 'start' || best.kind === 'reset') return { t: bt, hit: () => press(best) };
    const tg = best;
    return {
      t: bt,
      hit(pt, d, def) {
        const power = Math.max(0.6, (def?.push ?? 3.5) / 3.5 * (def?.dmg ?? 1) ** 0.3) * (def?.pellets > 1 ? 0.55 : 1);
        if (tg.type !== 'bottle') G?.gore?.sparks?.(pt, tg.type === 'hang' ? 5 : 2);
        hit(tg, pt.clone(), d.clone(), power, 'shot');
      },
    };
  }

  // ---- the sound of the place: wind in the pines, the creek, now and then a woodpecker
  const AMB = { on: false, nodes: null, timer: 0, pecker: R(15, 40) };
  function ambStart() {
    const ac = ctxOK(), bus = ac && sfx.bus?.();
    if (!ac || !bus || ac.state !== 'running') return;
    const wind = BUF.wind ??= render(ac, 9, 16000, (d, sr, c) => {   // soft, pinkish, stereo
      const r = rng(3 + c); let b0 = 0, b1 = 0, b2 = 0, br = 0;
      for (let i = 0; i < d.length; i++) { const w = r() * 2 - 1; b0 = 0.997 * b0 + w * 0.03; b1 = 0.985 * b1 + w * 0.04; b2 = 0.95 * b2 + w * 0.06; br += (w - br) * 0.02; d[i] = b0 + b1 + b2 + br * 0.6; }
      const f = sr * 1.5 | 0; for (let i = 0; i < f; i++) { const a = i / f; d[i] = d[i] * a + d[d.length - f + i] * (1 - a); }
    }, 0.8, 2);
    const creek = BUF.creek ??= render(ac, 7, 22050, (d, sr, c) => {   // a shallow creek over stones: a bed of hiss and lots of little bubbles
      const r = rng(11 + c * 7); let l = 0;
      for (let i = 0; i < d.length; i++) { l += ((r() * 2 - 1) - l) * 0.18; d[i] = l * 0.25; }
      for (let k2 = 0; k2 < 900; k2++) {
        const t0 = r() * 6.9, f0 = 350 + Math.pow(r(), 1.6) * 1900, dur = 0.008 + r() * 0.03, a = 0.05 + r() * 0.12, i0 = t0 * sr | 0, n = dur * sr | 0;
        let ph = 0;
        for (let i = 0; i < n && i0 + i < d.length; i++) { const q = i / n, f = f0 * (1 + q * 0.7); ph += TAU * f / sr; d[i0 + i] += Math.sin(ph) * a * Math.sin(PI * q) ** 2; }
      }
      const f = sr * 0.8 | 0; for (let i = 0; i < f; i++) { const a = i / f; d[i] = d[i] * a + d[d.length - f + i] * (1 - a); }
    }, 0.8, 2);
    const mk = (buf, loopEnd) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0; s.loopEnd = loopEnd; return s; };
    const wSrc = mk(wind, wind.duration - 1.5), wLp = ac.createBiquadFilter(), wG = ac.createGain();
    wLp.type = 'lowpass'; wLp.frequency.value = 600; wG.gain.value = 0;
    wSrc.connect(wLp).connect(wG).connect(bus); wSrc.start();
    const cSrc = mk(creek, creek.duration - 0.8), cPan = ac.createStereoPanner(), cG = ac.createGain(), cOut = ac.createGain();
    cG.gain.value = 0; cOut.gain.value = 0;
    cSrc.connect(cPan).connect(cG).connect(cOut).connect(bus); cSrc.start();
    cOut.gain.setTargetAtTime(1, ac.currentTime, 0.8);
    AMB.nodes = { ac, wSrc, wLp, wG, cSrc, cPan, cG, cOut };
    AMB.on = true;
  }
  function ambStop() {
    const n = AMB.nodes; AMB.on = false; AMB.nodes = null;
    if (!n) return;
    const t = n.ac.currentTime;
    for (const gg of [n.wG.gain, n.cOut.gain]) { gg.cancelScheduledValues(t); gg.setValueAtTime(gg.value, t); gg.linearRampToValueAtTime(0, t + 0.8); }
    setTimeout(() => { try { n.wSrc.stop(); n.cSrc.stop(); n.wSrc.disconnect(); n.cSrc.disconnect(); n.cOut.disconnect(); } catch { /* gone */ } }, 1000);
  }
  // nothing calls frame() once you've left the map (or gone back to the menu): the sounds go too
  const watch = setInterval(() => {
    if (AMB.on && performance.now() - lastFrame > 700) ambStop();
    if (!group.parent && performance.now() - lastFrame > 3000) { ambStop(); clearInterval(watch); }   // this build of the map is gone for good
  }, 300);
  const creekPt = new V3();
  function ambTick(dt) {
    const quiet = G?.S?.follow;   // AMBIENT FOLLOWING has the music and the place's sound to itself
    if (!AMB.on && !quiet) ambStart();
    if (AMB.on && quiet) { ambStop(); return; }
    const n = AMB.nodes; if (!n) return;
    const t = n.ac.currentTime;
    // gusts: slow swells, now and then a stronger one through the pines
    const gust = 0.5 + 0.3 * Math.sin(clock * 0.21) + 0.2 * Math.sin(clock * 0.067 + 1) + 0.25 * Math.max(0, Math.sin(clock * 0.043 + 2)) ** 3;
    n.wG.gain.setTargetAtTime(0.055 * gust, t, 0.4); n.wLp.frequency.setTargetAtTime(380 + 650 * gust, t, 0.5);
    // the creek: loud by the water, faint from the bench
    if (L.creek?.length && G?.headPos) {
      const h = G.headPos(); let bd = 1e9;
      for (let i = 0; i + 1 < L.creek.length; i++) {
        const [ax, az] = L.creek[i], [bx, bz] = L.creek[i + 1], dx = bx - ax, dz = bz - az, q = clamp(((h.x - ax) * dx + (h.z - az) * dz) / (dx * dx + dz * dz), 0, 1), px = ax + dx * q, pz = az + dz * q, dd = (h.x - px) ** 2 + (h.z - pz) ** 2;
        if (dd < bd) { bd = dd; creekPt.set(px, 0.05, pz); }
      }
      sfx.place?.(n.cPan, n.cG, creekPt, 0.16);
    }
    if ((AMB.pecker -= dt) < 0) {
      AMB.pecker = R(25, 70);
      const tr = L.trees?.length ? L.trees[Math.random() * L.trees.length | 0] : [0, -20];
      play('pecker', _v.set(tr[0], 6, tr[1]), 0.9, R(0.92, 1.08), 3);
    }
  }

  // ---- every frame
  function frame(time, dt) {
    lastFrame = performance.now();
    dt = Math.min(0.05, dt || 0.016);
    clock += dt;
    const paused = G?.isPaused?.();
    if (!paused) {
      for (const t of T) {
        if (t.state === 'fly') bodyTick(t, dt);
        else if (t.state === 'hang') hangTick(t, dt);
      }
      shardTick(dt);
      drawStrings();
      contacts(dt);
      // the watch
      if (W.st === 'count') {
        W.cnt += dt;
        if (W.beeps < 3 && W.cnt >= W.beeps) { W.beeps++; play('beep', L.board.pos, 1.6); }
        if (W.cnt >= 3) { W.st = 'run'; W.t = 0; W.cnt = 0; play('go', L.board.pos, 1.8); }
      } else if (W.st === 'run') {
        W.t += dt; W.cnt += dt;
        if (W.done >= N) finish();
      }
    }
    for (const b of BT) b.down = Math.max(0, b.down - dt);
    drawButtons();
    if ((boardT -= dt) <= 0 || W.st === 'count') { boardT = 0.05; drawBoard(); }
    ambTick(dt);
  }

  // first look
  for (const t of T) { if (t.type === 'hang') placeHanger(t); }
  reset(); count(); drawBoard(true); drawButtons();
  return { attach, frame, ray, start, reset: stopReset, get watch() { return W; }, targets: T, get shards() { return SH.length; }, _hit: hit };
}

// ------------------------------------------------------------------ the song
// "Pinecone Porch": a happy little tune in G for the range. 104 bpm, a light shuffle.
// Ukulele strumming, a marimba (and later a whistle) on the tune, glockenspiel sparkles, a soft
// round bass, a kick, finger snaps and a shaker. Written for this map; every note is in here.
const SR_I = 24000;
const NOTE = m => 440 * Math.pow(2, (m - 69) / 12);
const IBUF = new Map();
function inst(ac, name, m, len = 0) {
  const key = name + ':' + m + ':' + len;
  let b = IBUF.get(key); if (b) return b;
  const f = NOTE(m);
  if (name === 'uke') b = render(ac, 1.6, SR_I, (d, sr) => {   // a plucked nylon string (Karplus-Strong), thumb-soft
    const r = rng(m * 7 + 3), D = sr / f - 0.5, gl = Math.pow(0.001, 1 / (f * (1.1 + 120 / f)));
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      let x = 0; if (i < D) { lp += ((r() * 2 - 1) - lp) * 0.45; x = lp; }
      let fb = 0;
      if (i > D + 2) { const j = i - D, j0 = Math.floor(j), fr = j - j0, a = d[j0] * (1 - fr) + d[j0 + 1] * fr, c = d[j0 - 1] * (1 - fr) + d[j0] * fr; fb = 0.5 * (a + c) * gl; }
      d[i] = x + fb;
    }
    let hp = 0, xp = 0; for (let i = 0; i < d.length; i++) { const x = d[i]; hp = 0.995 * (hp + x - xp); xp = x; d[i] = hp; }
  }, 0.5);
  else if (name === 'marimba') b = render(ac, 1.4, SR_I, (d, sr) => {
    const T1 = clamp(0.75 * Math.pow(440 / f, 0.45), 0.25, 1.1);
    modes(d, sr, [[f, 1, T1], [f * 3.93, 0.22, T1 * 0.2], [f * 9.2, 0.05, 0.03], [f * 2, 0.04, T1 * 0.4]]);
    for (let i = 0; i < 30 && i < d.length; i++) d[i] *= i / 30;   // a soft yarn mallet
  }, 0.5);
  else if (name === 'glock') b = render(ac, 2.0, SR_I, (d, sr) => { modes(d, sr, [[f, 1, 1.4], [f * 2.756, 0.35, 0.45], [f * 5.404, 0.14, 0.15], [f * 8.933, 0.05, 0.06]]); }, 0.5);
  else if (name === 'bass') b = render(ac, 1.1, SR_I, (d, sr) => {
    modes(d, sr, [[f, 1, 0.55], [f * 2, 0.35, 0.25], [f * 3, 0.12, 0.12], [f * 4, 0.04, 0.06]]);
    for (let i = 0; i < 120 && i < d.length; i++) d[i] *= i / 120;
  }, 0.5);
  else if (name === 'whistle') b = render(ac, len + 0.15, SR_I, (d, sr) => {   // a person whistling: pure, a breath, vibrato coming in, a little scoop up to the note
    const r = rng(m); let ph = 0, l = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, scoop = Math.min(1, t / 0.05), vib = Math.min(1, Math.max(0, (t - 0.12) / 0.2)) * 0.006 * Math.sin(TAU * 5.3 * t);
      const ff = f * Math.pow(2, (-0.35 * (1 - scoop)) / 12) * (1 + vib); ph += TAU * ff / sr;
      const env = Math.min(1, t / 0.035) * Math.min(1, Math.max(0, (len + 0.1 - t) / 0.08));
      l += ((r() * 2 - 1) - l) * 0.3;
      d[i] = (Math.sin(ph) + 0.06 * Math.sin(ph * 2) + l * 0.04) * env;
    }
  }, 0.5);
  else if (name === 'kick') b = render(ac, 0.3, SR_I, (d, sr) => { let ph = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, ff = 46 + 80 * Math.exp(-t / 0.03); ph += TAU * ff / sr; d[i] = Math.sin(ph) * Math.exp(-t / 0.11) * Math.min(1, t / 0.002); } }, 0.6);
  else if (name === 'snap') b = render(ac, 0.2, SR_I, (d, sr) => { const r = rng(9); noiseBurst(d, sr, r, 0, 0.012, 0.8, 0.85, 0.6); modes(d, sr, [[2100, 0.25, 0.01], [1300, 0.2, 0.015]]); }, 0.5);
  else if (name === 'shaker') b = render(ac, 0.12, SR_I, (d, sr) => { const r = rng(13); for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] = (r() * 2 - 1) * Math.min(1, t / 0.018) * Math.exp(-Math.max(0, t - 0.018) / 0.025); } let y = 0, xp = 0; for (let i = 0; i < d.length; i++) { const x = d[i]; y = 0.7 * (y + x - xp); xp = x; d[i] = y; } }, 0.5);
  else if (name === 'block') b = render(ac, 0.15, SR_I, (d, sr) => { modes(d, sr, [[f, 1, 0.03], [f * 2.4, 0.4, 0.015]]); }, 0.5);
  else if (name === 'tri') b = render(ac, 1.6, SR_I, (d, sr) => { modes(d, sr, [[4200, 0.5, 0.9], [6150, 0.3, 0.6], [8050, 0.2, 0.4], [9800, 0.1, 0.2]]); }, 0.5);
  IBUF.set(key, b);
  return b;
}
// ukulele chord shapes (G C E A strings, low to high as strummed)
const UKE = { G: [67, 62, 67, 71], Em: [67, 64, 67, 71], C: [67, 60, 64, 72], D: [69, 62, 66, 69], Bm: [71, 62, 66, 71], Am: [69, 60, 64, 69] };
const ROOT = { G: 43, Em: 40, C: 48, D: 50, Bm: 47, Am: 45 };
const FIFTH = { G: 50, Em: 47, C: 43, D: 45, Bm: 42, Am: 40 };
const ARP = { G: [67, 71, 74, 79], Em: [64, 67, 71, 76], C: [64, 67, 72, 76], D: [66, 69, 74, 78], Bm: [66, 71, 74, 78], Am: [64, 69, 72, 76] };
// melody: [step (16ths in the bar), midi note, length in 16ths]
const MEL_A = [
  [[0, 74, 2], [2, 71, 1], [3, 74, 1], [4, 76, 2], [6, 74, 2], [8, 71, 3], [11, 67, 1], [12, 69, 2], [14, 71, 2]],
  [[0, 67, 2], [2, 64, 2], [4, 67, 4], [10, 71, 1], [11, 74, 1], [12, 76, 4]],
  [[0, 76, 2], [2, 79, 2], [4, 76, 2], [6, 74, 2], [8, 72, 3], [11, 71, 1], [12, 69, 2], [14, 67, 2]],
  [[0, 69, 4], [4, 66, 2], [6, 69, 2], [8, 74, 6]],
  [[0, 74, 2], [2, 71, 1], [3, 74, 1], [4, 76, 2], [6, 74, 2], [8, 71, 3], [11, 67, 1], [12, 71, 2], [14, 74, 2]],
  [[0, 79, 3], [3, 78, 1], [4, 76, 2], [6, 74, 2], [8, 71, 4], [14, 71, 1], [15, 72, 1]],
  [[0, 72, 2], [2, 76, 2], [4, 79, 3], [7, 76, 1], [8, 74, 2], [10, 72, 2], [12, 71, 2], [14, 69, 2]],
  [[0, 69, 2], [2, 71, 2], [4, 69, 2], [6, 66, 2], [8, 67, 6]],
];
const MEL_B = [
  [[0, 76, 3], [3, 76, 1], [4, 79, 4], [8, 76, 2], [10, 74, 2], [12, 72, 4]],
  [[0, 74, 3], [3, 74, 1], [4, 78, 4], [8, 81, 4], [12, 78, 4]],
  [[0, 78, 3], [3, 76, 1], [4, 74, 4], [8, 71, 2], [10, 74, 2], [12, 78, 4]],
  [[0, 79, 6], [6, 78, 1], [7, 76, 1], [8, 76, 8]],
  [[0, 72, 2], [2, 76, 2], [4, 79, 2], [6, 84, 2], [8, 83, 2], [10, 79, 2], [12, 76, 4]],
  [[0, 78, 2], [2, 81, 2], [4, 78, 2], [6, 74, 2], [8, 69, 4], [12, 74, 2], [14, 78, 2]],
  [[0, 79, 8], [8, 74, 2], [10, 71, 2], [12, 67, 4]],
  [[10, 67, 1], [11, 69, 1], [12, 71, 2], [14, 72, 2]],
];
const CH_A = ['G', 'Em', 'C', 'D', 'G', 'Em', 'C', ['D', 'G']], CH_B = ['C', 'D', 'Bm', 'Em', 'C', 'D', 'G', 'G'];
// the whole song as bars: { ch, mel, lead, sec }
const SONG = (() => {
  const intro = ['G', 'Em', 'C', 'D'].map((ch, i) => ({ ch, mel: i === 3 ? [[12, 69, 2], [14, 72, 2]] : null, lead: 'marimba', sec: 'intro', i }));
  const A = CH_A.map((ch, i) => ({ ch, mel: MEL_A[i], lead: 'marimba', sec: 'A', i }));
  const B = CH_B.map((ch, i) => ({ ch, mel: MEL_B[i], lead: 'marimba', sec: 'B', i }));
  const A2 = CH_A.map((ch, i) => ({ ch, mel: i === 7 ? [[0, 69, 2], [2, 71, 2], [4, 72, 2], [6, 71, 2], [8, 67, 8]] : MEL_A[i], lead: 'whistle', sec: 'A2', i }));
  const brk = ['Em', 'C', 'D', 'D'].map((ch, i) => ({ ch, mel: i === 3 ? [[8, 74, 2], [10, 72, 2], [12, 71, 2], [14, 72, 2]] : null, lead: 'glock', sec: 'brk', i }));
  return { intro, loop: [...A, ...B, ...A2, ...brk] };
})();
const chordAt = (bar, step) => Array.isArray(bar.ch) ? bar.ch[step < 8 ? 0 : 1] : bar.ch;
// fn(ac, out[, { offline: secs }]) -> { stop(fade) }: what music.setMapSong wants
export function rangeSong(ac, out, opt = {}) {
  const BPM = 104, sd = 60 / BPM / 4, SW = 0.1;
  const t0 = ac.currentTime + 0.12;
  const master = ac.createGain(); master.gain.setValueAtTime(0, t0); master.gain.linearRampToValueAtTime(1.25, t0 + 1.2);   // (was 0.55: it sat ~8 dB under the other music) master.connect(out);
  // a small warm room on it
  const verb = ac.createConvolver(), wet = ac.createGain(); wet.gain.value = 0.16;
  { const n = ac.sampleRate * 1.3 | 0, ib = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ib.getChannelData(c), r = rng(71 + c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += ((r() * 2 - 1) - lp) * (0.5 - 0.4 * t); d[i] = lp * Math.pow(1 - t, 3); } } verb.buffer = ib; }
  verb.connect(wet).connect(master);
  const CH = {};
  const chan = (name, vol, pan, send = 0.5) => { const gn = ac.createGain(), p = ac.createStereoPanner(), s = ac.createGain(); gn.gain.value = vol; p.pan.value = pan; s.gain.value = send; gn.connect(p).connect(master); p.connect(s).connect(verb); return CH[name] = gn; };
  chan('uke', 0.42, -0.25, 0.5); chan('marimba', 0.5, 0.18, 0.6); chan('whistle', 0.3, 0.05, 0.8); chan('glock', 0.2, 0.32, 0.9); chan('bass', 0.62, 0, 0.1);
  chan('kick', 0.42, 0, 0.05); chan('snap', 0.2, 0.12, 0.6); chan('shaker', 0.11, -0.4, 0.3); chan('block', 0.13, 0.38, 0.5); chan('tri', 0.07, 0.3, 0.9);
  const live = new Set();
  const note = (ch, buf, t, vol = 1, stopAt = 0, rate = 1) => {
    if (!buf) return;
    const s = ac.createBufferSource(), gn = ac.createGain(); s.buffer = buf; s.playbackRate.value = rate; gn.gain.value = vol;
    s.connect(gn).connect(CH[ch]); s.start(t);
    if (stopAt) { gn.gain.setValueAtTime(vol, stopAt); gn.gain.setTargetAtTime(0, stopAt, 0.035); s.stop(stopAt + 0.25); }
    live.add(s); s.onended = () => live.delete(s);
  };
  const STRUM = [[0, 1, 1], [4, 1, 0.8], [6, -1, 0.55], [10, -1, 0.6], [12, 1, 0.8], [14, -1, 0.5]], STRUM_BRK = [[0, 1, 0.8], [6, -1, 0.45], [8, 1, 0.65], [14, -1, 0.4]];
  function schedule(step, t) {
    const b = Math.floor(step / 16), s16 = step % 16, bar = b < SONG.intro.length ? SONG.intro[b] : SONG.loop[(b - SONG.intro.length) % SONG.loop.length], sec = bar.sec, ch = chordAt(bar, s16);
    const stepT = k => { let tt = 0; for (let j = 0; j < k; j++) tt += sd * ((s16 + j) % 2 ? 1 - SW : 1 + SW); return t + tt; };
    // ukulele: strums, each choked by the next
    const pat = sec === 'brk' ? STRUM_BRK : STRUM;
    const si = pat.findIndex(p => p[0] === s16);
    if (si >= 0) {
      const [, dir, v] = pat[si], next = pat[si + 1]?.[0] ?? 16, until = stepT(next - s16), notes = dir > 0 ? UKE[ch] : [...UKE[ch]].reverse().slice(0, 3);
      notes.forEach((m, j) => note('uke', inst(ac, 'uke', m), t + j * (dir > 0 ? 0.013 : 0.009), v * (0.85 + Math.random() * 0.15), until + 0.02));
    }
    // bass: root, a bounce, the fifth, a pickup
    if (sec !== 'intro' || b >= 2) {
      const bp = sec === 'brk' ? [[0, 'r', 6], [8, 'f', 6]] : [[0, 'r', 3], [3, 'r', 1], [6, 'f', 2], [8, 'r', 3], [11, 'r', 1], [14, 'f', 2]];
      for (const [p, w, l] of bp) if (p === s16) { const c2 = chordAt(bar, p); note('bass', inst(ac, 'bass', w === 'r' ? ROOT[c2] : FIFTH[c2]), t, p % 8 === 0 ? 1 : 0.75, stepT(l)); }
    }
    // the tune
    if (bar.mel) for (const [p, m, l] of bar.mel) if (p === s16) {
      if (bar.lead === 'whistle') note('whistle', inst(ac, 'whistle', m + 12, Math.round(l * sd * 100) / 100), t, 0.9);
      else if (bar.lead === 'glock') note('glock', inst(ac, 'glock', m + 12), t, 0.9);
      else note('marimba', inst(ac, 'marimba', m), t, p % 4 === 0 ? 1 : 0.85);
      if (sec === 'B' && m >= 74) note('glock', inst(ac, 'glock', m + 12), t + 0.004, 0.45);   // the chorus sparkles
    }
    // a marimba under the whistle and through the break: chord tones in eighths
    if ((sec === 'A2' || sec === 'brk') && s16 % 2 === 0) { const a = ARP[ch], m = a[(s16 / 2) % 4]; note('marimba', inst(ac, 'marimba', m - 12), t, 0.4); }
    // drums
    const drums = sec !== 'intro' && sec !== 'brk';
    if (drums && (s16 === 0 || s16 === 8 || (s16 === 10 && bar.i % 2))) note('kick', inst(ac, 'kick', 0), t, s16 ? 0.8 : 1);
    if ((drums || sec === 'brk') && (s16 === 4 || s16 === 12)) note('snap', inst(ac, 'snap', 0), t + 0.003, sec === 'brk' ? 0.7 : 1);
    if (sec !== 'brk' || s16 % 2 === 0) note('shaker', inst(ac, 'shaker', 0), t, s16 % 4 === 2 ? 1 : s16 % 2 ? 0.45 : 0.7);
    if (sec === 'B' && (s16 === 14 || (s16 === 6 && bar.i % 2))) note('block', inst(ac, 'block', bar.i % 2 ? 88 : 84), t, 0.9);
    if (s16 === 0 && bar.i % 4 === 0 && sec !== 'brk') note('tri', inst(ac, 'tri', 0), t, 0.8);
  }
  let step = 0, next = t0, timer = 0, stopped = false;
  const tick = () => {
    if (stopped) return;
    if (next < ac.currentTime) next = ac.currentTime + 0.05;   // the tab was asleep: don't play the backlog
    while (next < ac.currentTime + 0.45) { schedule(step, next); next += sd * (step % 2 ? 1 - SW : 1 + SW); step++; }
  };
  if (opt.offline) { while (next < t0 + opt.offline) { schedule(step, next); next += sd * (step % 2 ? 1 - SW : 1 + SW); step++; } }
  else {
    // warm the instruments up a few at a time, so the first bars don't stall
    const want = [];
    for (const bar of [...SONG.intro, ...SONG.loop]) { for (const ch of (Array.isArray(bar.ch) ? bar.ch : [bar.ch])) { for (const m of UKE[ch]) want.push(['uke', m]); want.push(['bass', ROOT[ch]], ['bass', FIFTH[ch]]); for (const m of ARP[ch]) want.push(['marimba', m - 12]); } for (const [, m] of bar.mel ?? []) want.push(['marimba', m], ['glock', m + 12]); }
    let wi = 0; const warm = () => { if (stopped) return; const t1 = performance.now(); while (wi < want.length && performance.now() - t1 < 4) { inst(ac, ...want[wi++]); } if (wi < want.length) setTimeout(warm, 30); };
    tick(); timer = setInterval(tick, 90); setTimeout(warm, 200);
  }
  return {
    tick() { if (!opt.offline) tick(); },   // also called every frame (music.frame): keeps playing if timers are slowed
    stop(fade = 0.6) {
      if (stopped) return; stopped = true; clearInterval(timer);
      const t = ac.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(0, t + Math.max(0.05, fade));
      setTimeout(() => { for (const s of live) { try { s.stop(); } catch { /* done */ } } master.disconnect(); }, (Math.max(0.05, fade) + 0.2) * 1000);
    },
  };
}
