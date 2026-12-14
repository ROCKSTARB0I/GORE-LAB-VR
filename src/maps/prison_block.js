// What moves in the prison (prison.js draws the building): the cell doors, the failing lights,
// the sounds of the place. The people are in prison_folk.js.
// Cell doors slide on a track. They're locked; the red GROUP RELEASE button in the control bubble opens
// C-Block (there's another on the desk in the SHU), and shooting a door's lock box off opens that one.
// Unlocked, a door can be pulled along by hand.
import * as THREE from '../../vendor/three.module.js';
import { PB } from '../props.js?v=62';
import { PrisonFolk } from './prison_folk.js?v=62';

const V3 = THREE.Vector3, clamp = (v, a, b) => v < a ? a : v > b ? b : v, PI = Math.PI;
const R = (a = 0, b = 1) => a + Math.random() * (b - a);
const SLIDE = 0.88, SLIDE2 = 1.06;   // how far a cell door and an SHU door go

// the doors, round their own middle, feet on y = 0. Light comes from the room (a tint for each door),
// so the shapes carry a little shading of their own.
function shaded(b) {
  const g = b.done(), N = g.attributes.normal, C = g.attributes.color;
  for (let i = 0; i < N.count; i++) { const f = 0.78 + 0.22 * Math.abs(N.getZ(i)) + 0.22 * N.getY(i) - 0.16 * Math.abs(N.getX(i)); C.setXYZ(i, C.getX(i) * f, C.getY(i) * f, C.getZ(i) * f); }
  return g;
}
function barLeaf() {
  const b = new PB(), T = 0x8a96a0;
  for (const s of [-1, 1]) b.box('steel', T, 0.05, 2.16, 0.035, { x: s * 0.435, y: 1.1, b: 0 });
  for (const y of [0.1, 1.0, 1.3, 2.14]) b.box('steel', T, 0.92, 0.05, 0.035, { y, b: 0 });
  for (let i = -3; i <= 3; i++) b.cyl('steel', T, 0.013, 2.0, { x: i * 0.11, y: 0.12, seg: 6, open: true });
  b.box('steel', 0x6a747c, 0.36, 0.26, 0.04, { y: 1.15, b: 0 });
  for (const s of [-1, 1]) b.cyl('steel', 0x4a5258, 0.035, 0.03, { x: s * 0.34, y: 2.2, rx: PI / 2, c: true, seg: 8 });   // its rollers
  return shaded(b);
}
function steelLeaf() {
  const b = new PB(), T = 0x56625c, t = 0.06;
  // a hole in it at eye level (0.48 x 0.4), barred
  b.box('paint', T, 1.04, 1.4, t, { y: 0.71, b: 0 }); b.box('paint', T, 1.04, 0.34, t, { y: 1.98, b: 0 });
  for (const s of [-1, 1]) b.box('paint', T, 0.28, 0.4, t, { x: s * 0.38, y: 1.61, b: 0 });
  for (const s of [-1, 1]) { b.box('steel', 0x3a4248, 0.54, 0.035, t + 0.03, { y: 1.61 + s * 0.2, b: 0 }); b.box('steel', 0x3a4248, 0.035, 0.43, t + 0.03, { x: s * 0.25, y: 1.61, b: 0 }); }
  for (let i = 0; i < 3; i++) b.cyl('steel', 0x9aa4ac, 0.012, 0.38, { x: -0.11 + i * 0.11, y: 1.42, seg: 6, open: true });
  for (const z of [-1, 1]) { b.box('steel', 0x2a2e30, 0.36, 0.14, 0.02, { y: 1.06, z: z * 0.035, b: 0 }); b.box('steel', 0x8a9096, 0.3, 0.02, 0.03, { y: 1.0, z: z * 0.045, b: 0 }); }
  b.box('steel', 0x8a9096, 0.04, 0.26, 0.05, { x: -0.44, y: 1.15, z: -0.05, b: 0 });   // the pull
  for (const y of [0.3, 1.25]) b.box('steel', 0x46504c, 1.0, 0.05, t + 0.012, { y, b: 0 });
  for (const s of [-1, 1]) b.cyl('steel', 0x2a2e30, 0.04, 0.03, { x: s * 0.36, y: 2.19, rx: PI / 2, c: true, seg: 8 });
  return shaded(b);
}

export class Block {
  constructor(plan) { this.plan = plan; this.far = [11, 3]; this.folks = new PrisonFolk(this); this.snd = new Sounds(); }
  // ---------------------------------------------------------------- the plan (called while the map is built)
  begin(k) { this.k = k; this.doors = []; this.tubes = []; this.buttons = []; this.io = null; this.nearT = 0; }
  cell(o) {
    this.doors.push({ kind: 'cell', name: o.name, tier: o.tier, unit: 'c', x: (o.dx0 + o.dx1) / 2, y: o.y, z: o.zr, w: 0.92, dir: -1, travel: SLIDE, open0: !!o.open,
      boxes: [o.box], lock: [o.dx1 + 0.04, o.y + 1.15, o.zf + 0.06, 0.1, 0.16, 0.08], x0: o.x0, x1: o.x1, zf: o.zf, bars: [o.x0 + 0.06, o.dx0 - 0.1], side: 1 });
    o.box.walk = true;
  }
  hole(o) {
    this.doors.push({ kind: 'shu', name: o.name, tier: 0, unit: 'shu', x: o.c, y: 0, z: this.plan.SS - 0.15, w: 1.04, dir: 1, travel: SLIDE2, open0: !!o.open,
      boxes: o.boxes, lock: [...o.lock, 0.11, 0.18, 0.08], x0: o.x0, x1: o.x1, zf: this.plan.SS, side: -1 });
  }
  tube(o) { this.tubes.push({ ...o, v: 1, t: R(0, 4), q: [], to: 1 }); }
  button(k, x, y, z, unit) {
    k.det.box('paint', 0x8a8e90, 0.3, 0.06, 0.2, { x, y: y + 0.03, z, rx: 0.0, b: 0.006 }); k.det.cyl('steel', 0x2a2c30, 0.052, 0.012, { x, y: y + 0.06, z, seg: 14 });
    k.det.cyl('plastic', 0xc81c14, 0.04, 0.03, { x, y: y + 0.066, z, seg: 14 });
    for (const s of [-1, 1]) k.det.box('steel', 0x9aa0a4, 0.012, 0.07, 0.11, { x: x + s * 0.07, y: y + 0.09, z, b: 0 });   // the guards either side, so nobody leans on it
    this.buttons.push({ x, y: y + 0.1, z, unit, down: false, cd: 0 });
  }
  // ---------------------------------------------------------------- into the game
  attach(o) {
    this.io = o; const k = this.k, G = k.group, c = new THREE.Color();
    for (const d of this.doors) { d.lockedBox = d.boxes.map(b => [b.min.x, b.max.x]); d.k = -1; }
    for (const m of Object.values(this.meshes ?? {})) m.dispose();
    this.meshes = {};
    for (const [kind, geo] of [['cell', barLeaf()], ['shu', steelLeaf()]]) {
      const list = this.doors.filter(d => d.kind === kind), m = new THREE.InstancedMesh(geo, k.mat('props'), list.length);
      m.name = 'kit:prison:' + kind; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      list.forEach((d, i) => { d.mesh = m; d.i = i; k.lightAt(d.x, d.y + 1.3, d.z + (kind === 'cell' ? 0.35 : -0.35), c); m.setColorAt(i, c.multiplyScalar(k.itemRef)); });
      G.add(m); this.meshes[kind] = m;
    }
    this.reset();
    for (const m of Object.values(this.meshes)) m.computeBoundingSphere(), m.boundingSphere.radius += 1.1;
    this._glow(k, G);
    // blood flies between bars instead of sticking to the air between them
    if (o.gore && !o.gore.throughBars) {
      const w = o.gore.world, seen = new WeakMap();
      o.gore.world = Object.create(w, { boxesNear: { value: (x, z) => { const a = w.boxesNear(x, z); if (!a.length) return a; let f = seen.get(a); if (!f) seen.set(a, f = a.some(b => b.walk) ? a.filter(b => !b.walk) : a); return f; } } });
      o.gore.throughBars = true;
    }
    this.folks.attach(o);
  }
  reset() {
    for (const d of this.doors) { d.locked = !d.open0; d.to = d.k = d.open0 ? 1 : 0; d.v = 0; d.shake = 0; d.held = false; d.solid = null; this._put(d); this._box(d, false); }
    if (this.buttons) for (const b of this.buttons) b.cd = 0;
    this.released = { c: false, shu: false };
  }
  folk() { if (!this.io) return []; this.reset(); this.io.world._gridOf = null; this.io.buildNav?.(); return this.folks.list(); }
  _put(d) {
    const x = d.x + d.dir * d.travel * d.k + (d.shake > 0 ? Math.sin(d.shake * 90) * 0.006 * d.shake * 3 : 0);
    d.mesh.setMatrixAt(d.i, _m.makeTranslation(x, d.y, d.z)); d.mesh.instanceMatrix.needsUpdate = true;
  }
  // shut, it's solid; slid clear, the way's open (an SHU door then stands against the wall)
  _box(d, nav = true) {
    const solid = d.k < 0.6; if (d.solid === solid) return;
    d.solid = solid;
    d.boxes.forEach((b, i) => { const [a, c] = d.lockedBox[i], off = solid ? 0 : d.kind === 'shu' ? d.dir * d.travel : 400; b.min.x = a + off; b.max.x = c + off; });
    if (nav) { this.io.world._gridOf = null; this.io.buildNav?.(); }
  }
  clearOf(d) {   // nobody standing in the doorway?
    const inWay = (x, y, z, r) => Math.abs(x - d.x) < d.w / 2 + r && Math.abs(z - d.z) < 0.16 + r && y > d.y && y < d.y + 2.2;
    const h = this.io.headPos(); if (inWay(h.x, h.y - 0.7, h.z, 0.1)) return false;
    for (const q of this.io.dummies) { const p = q.p?.pelvis?.pos, e = q.p?.chest?.pos; if (p && (inWay(p.x, p.y, p.z, 0.1) || inWay(e.x, e.y, e.z, 0.1))) return false; }
    return true;
  }
  unlock(d, by) {
    if (!d.locked) return; d.locked = false;
    this.snd.clunk(this.io, d, 1);
    if (by === 'button') d.to = 1;
  }
  release(unit) {
    const all = this.doors.filter(d => d.unit === unit), open = !this.released[unit];
    this.released[unit] = open; this.io.sfx.buzzer?.(0.8);
    let t = 0.5; for (const d of all) { d.delay = t; d.want = open ? 1 : 0; t += 0.16; }   // they go one after another down the row
    this.io.note?.(open ? 'DOORS RELEASED' : 'DOORS CLOSING', 2.5);
  }
  // ---------------------------------------------------------------- hands on the doors
  _near(p) {
    for (const d of this.doors) {
      const x = d.x + d.dir * d.travel * d.k;
      if (Math.abs(p.z - d.z) < 0.13 && Math.abs(p.x - x) < d.w / 2 + 0.06 && p.y > d.y + 0.05 && p.y < d.y + 2.2) return d;
    }
    return null;
  }
  grabAt(p) {
    const d = this._near(p); if (!d) return null;
    if (d.locked) {   // you can shake it all you like
      this.rattle(d); const p0 = p.clone();
      return { drag: q => { if (q.distanceTo(p0) > 0.35) return false; if (d.locked && Math.abs(q.x - p0.x) + Math.abs(q.z - p0.z) > 0.04) { p0.copy(q); this.rattle(d); } return true; }, release() { } };
    }
    const off = p.x - (d.x + d.dir * d.travel * d.k), self = this; d.held = true; let last = performance.now();
    return {
      drag(q) {
        if (Math.abs(q.z - d.z) > 0.55 || Math.abs(q.y - d.y - 1.1) > 1.5 || d.locked) { d.held = false; return false; }
        const now = performance.now(), k = clamp((q.x - off - d.x) / (d.dir * d.travel), 0, 1), dk = clamp(k - d.k, -0.08, 0.08);
        if (dk < 0 && !self.clearOf(d)) return true;
        if (Math.abs(dk) > 0.002) { d.v = dk / Math.max(0.005, (now - last) / 1000); d.k += dk; d.to = d.k; self.snd.roll(self.io, d, Math.abs(d.v)); self._put(d); self._box(d); } last = now; return true;
      },
      release() { d.held = false; d.to = d.k > 0.5 ? 1 : 0; },
    };
  }
  rattle(d) { if (d.shake > 0.1) return; d.shake = 0.4; this.snd.clank(this.io, d, 0.5); }
  // the desktop: a click on the release button, or on a door
  use(o, dir, max) {
    const tAt = (p, r) => { _a.subVectors(p, o); const t = _a.dot(dir); if (t < 0 || t > Math.min(2.8, max + 0.2)) return Infinity; return _a.addScaledVector(dir, -t).lengthSq() < r * r ? t : Infinity; };
    for (const b of this.buttons) if (tAt(_b.set(b.x, b.y, b.z), 0.11) < 9) { if (b.cd <= 0) { b.cd = 1.5; this.release(b.unit); } return true; }
    let best = 2.6, hit = null;
    if (Math.abs(dir.z) > 0.05) for (const d of this.doors) {
      const t = (d.z - o.z) / dir.z; if (t < 0 || t > best) continue;
      const x = o.x + dir.x * t, y = o.y + dir.y * t - d.y, px = d.x + d.dir * d.travel * d.k; if (Math.abs(x - px) < d.w / 2 && y > 0 && y < 2.2) { best = t; hit = d; }
    }
    if (!hit) return false;
    // (someone standing at the bars, nearer than the door: that punch is for them)
    if (hit.locked) { this.rattle(hit); this.io.note?.('Locked. The release is in the control room.', 2.2); return true; }
    if (hit.to > 0.5 && !this.clearOf(hit)) return true;
    hit.to = hit.to > 0.5 ? 0 : 1; return true;
  }
  // a round went from o along dir for max metres: did it take a lock off?
  shot(o, dir, max) {
    for (const d of this.doors) {
      if (!d.locked) continue;
      const [x, y, z, hx, hy, hz] = d.lock; let t0 = 0, t1 = max + 0.15;
      for (const [p, u, lo, hi] of [[o.x, dir.x, x - hx, x + hx], [o.y, dir.y, y - hy, y + hy], [o.z, dir.z, z - hz, z + hz]]) {
        if (Math.abs(u) < 1e-6) { if (p < lo || p > hi) t1 = -1; continue; }
        let a = (lo - p) / u, b = (hi - p) / u; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      }
      if (t0 > t1) continue;
      this.io.gore.sparks?.(_a.set(o.x + dir.x * t0, o.y + dir.y * t0, o.z + dir.z * t0), 14);
      this.unlock(d, 'shot'); d.to = 0.12; return;   // (it jumps off its catch)
    }
  }
  // ---------------------------------------------------------------- every frame
  frame(dt) {
    const io = this.io; if (!io) return;
    dt = Math.min(dt, 0.05);
    if (!io.isPaused()) {
      // a hand on a release button
      for (const b of this.buttons) {
        b.cd -= dt; let on = false;
        if (io.inVR()) for (const h of io.hands()) if (h?.active !== false && h?.pos && Math.hypot(h.pos.x - b.x, h.pos.z - b.z) < 0.075 && Math.abs(h.pos.y - b.y) < 0.07) on = true;
        if (on && !b.down && b.cd <= 0) { b.cd = 1.5; this.release(b.unit); }
        b.down = on;
      }
      for (const d of this.doors) {
        if (d.delay > 0 && (d.delay -= dt) <= 0) { if (d.want) { this.unlock(d, 'button'); d.to = 1; } else if (this.clearOf(d)) { d.to = 0; d.lockAt = true; } }
        if (d.shake > 0) { d.shake -= dt; this._put(d); }
        if (d.held || d.to === d.k) continue;
        const dir = Math.sign(d.to - d.k); if (dir < 0 && d.k > 0.3 && !this.clearOf(d)) { d.to = 1; continue; }
        d.v = Math.min(1.5, (d.v > 0 ? d.v : 0) + dt * 3); const k = d.k + dir * d.v * dt; d.k = dir > 0 ? Math.min(d.to, k) : Math.max(d.to, k);
        if (d.k === d.to) { d.v = 0; this.snd.clunk(io, d, 0.8); if (d.lockAt && d.k === 0) d.locked = true; d.lockAt = false; } else this.snd.roll(io, d, 1);
        this._put(d); this._box(d);
      }
      this._tubes(dt);
    }
    this.snd.frame(io, dt);
    this.folks.frame(dt);
  }
  // ---------------------------------------------------------------- the failing lights
  // Each is a bright strip and the pool it throws on the floor, all in one added-light mesh: when a tube dips
  // only its colours change (no relighting, no new shader). Slow and irregular: never as much as three dips a second.
  _glow(k, G) {
    const P = [], C = [], U = [], I = [], col = [0.9, 1, 0.92];
    const quad = (pts, cs) => { const b = P.length / 3; pts.forEach((p, i) => { P.push(...p); U.push(0.5, 0.5); C.push(...cs[i]); }); I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    for (const t of this.tubes) {
      t.v0 = P.length / 3; const hw = t.w / 2, hd = t.d / 2, tl = Math.tan(t.rz ?? 0), w = [1.3, 1.45, 1.3];
      quad([[t.x - hw, t.y - hw * tl, t.z - hd], [t.x + hw, t.y + hw * tl, t.z - hd], [t.x + hw, t.y + hw * tl, t.z + hd], [t.x - hw, t.y - hw * tl, t.z + hd]], [w, w, w, w]);
      const n = 8, b = P.length / 3, [pw, pd] = t.pool;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, v = j / n * 2 - 1, r = Math.min(1, Math.hypot(u, v)), f = (1 - r * r) ** 2 * t.p * 0.3; P.push(t.x + u * pw / 2, t.floor + 0.012, t.z + v * pd / 2); U.push(0.5, 0.5); C.push(col[0] * f, col[1] * f, col[2] * f); }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = b + j * (n + 1) + i, q = p + n + 1; I.push(p, q, p + 1, p + 1, q, q + 1); }
      t.v1 = P.length / 3;
    }
    for (const b of this.buttons) {   // a lamp round each release button
      b.v0 = P.length / 3; const r = 0.07, w = [0.9, 0.06, 0.03];
      for (const s of [-1, 1]) quad([[b.x - 0.1 * s - r * 0.14, b.y - 0.036, b.z + 0.07], [b.x - 0.1 * s + r * 0.14, b.y - 0.036, b.z + 0.07], [b.x - 0.1 * s + r * 0.14, b.y - 0.036, b.z + 0.09], [b.x - 0.1 * s - r * 0.14, b.y - 0.036, b.z + 0.09]], [w, w, w, w]);
      b.v1 = P.length / 3;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeBoundingSphere();
    g.attributes.color.setUsage(THREE.DynamicDrawUsage);
    this.glow0 = new Float32Array(C); this.gm = new THREE.Mesh(g, this.mat ??= (() => { const m = k.mat('halo').clone(); m.side = THREE.DoubleSide; m.name = 'kit:prison:glow'; return m; })());
    this.gm.name = 'kit:prison:glow'; this.gm.renderOrder = 2; this.gm.matrixAutoUpdate = false; G.add(this.gm);
  }
  _level(a, b, v, c = null) { const C = this.gm.geometry.attributes.color, A = C.array, Z = this.glow0; for (let i = a * 3; i < b * 3; i++) A[i] = c ? c[i % 3] : Z[i] * v; C.needsUpdate = true; }
  _tubes(dt) {
    const h = this.io.headPos();
    for (const t of this.tubes) {
      t.t -= dt;
      if (t.t <= 0) {
        if (t.q.length) { const [to, hold] = t.q.shift(); t.to = to; t.t = hold; if (to < 0.5 && Math.hypot(h.x - t.x, h.z - t.z) < 7) this.snd.tink(this.io, t); }
        else {   // a bad spell: one to four dips, each 0.4 s or longer, then a steady stretch (or a while out)
          const n = 1 + Math.floor(R(0, 3.6)); for (let i = 0; i < n; i++) { t.q.push([R(0.04, 0.4), R(0.16, 0.4)]); t.q.push([R(0.7, 1), R(0.28, 0.7)]); }
          if (R() < 0.3) t.q.push([0.03, R(2, 6)]);
          t.q.push([1, R(4, 13)]); t.t = 0;
        }
      }
      const was = t.v; t.v += clamp(t.to - t.v, -dt * 6, dt * 6);   // (never faster than about a sixth of a second from lit to dark)
      const hum = t.v * (0.97 + 0.03 * Math.sin(performance.now() * 0.004 + t.x));
      if (Math.abs(was - t.v) > 1e-4 || t.s !== 1) this._level(t.v0, t.v1, hum);
      t.s = 1;
    }
    for (const b of this.buttons) { const on = this.released[b.unit]; if (b.lit !== on) { b.lit = on; this._level(b.v0, b.v1, 1, on ? [0.05, 0.8, 0.15] : [0.9, 0.06, 0.03]); } }
  }
}
const _m = new THREE.Matrix4(), _a = new V3(), _b = new V3();

// ------------------------------------------------------------------ the sounds
// All made here: the draught down the corridors, the mains hum, water dripping somewhere, a gate a long
// way off. Quiet. They stop when the map does (frame() isn't called any more and the watchdog lets go).
class Sounds {
  _on(io) {
    const out = io.sfx.bus?.(); if (!out) return null;
    this.last = performance.now();
    if (this.n && this.n.out === out) return this.n;
    const ac = out.context, n = this.n = { ac, out, next: 5, drip: 3 };
    if (!this.noise || this.noise.sampleRate !== ac.sampleRate) { const b = this.noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), d = b.getChannelData(0); let v = 0; for (let i = 0; i < d.length; i++) { v = v * 0.985 + (Math.random() * 2 - 1) * 0.12; d[i] = v; } const f = ac.sampleRate * 0.2 | 0; for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[d.length - f + i] * (1 - k); } }   // (brown noise; its end fades into its start)
    n.master = ac.createGain(); n.master.gain.value = 0; n.master.gain.linearRampToValueAtTime(1, ac.currentTime + 2.5); n.master.connect(out);
    const src = ac.createBufferSource(); src.buffer = this.noise; src.loop = true; src.loopEnd = 3.8;
    n.bp = ac.createBiquadFilter(); n.bp.type = 'bandpass'; n.bp.frequency.value = 340; n.bp.Q.value = 2.2; n.wind = ac.createGain(); n.wind.gain.value = 0.05; src.connect(n.bp).connect(n.wind).connect(n.master); src.start();
    n.hum = ac.createGain(); n.hum.gain.value = 0.006; n.hum.connect(n.master);
    const o = [60, 120, 180].map((f, i) => { const q = ac.createOscillator(), g = ac.createGain(); q.type = 'sine'; q.frequency.value = f; g.gain.value = [1, 0.7, 0.2][i]; q.connect(g).connect(n.hum); q.start(); return q; });
    n.stop = [src, ...o]; n.t = R(0, 50);
    this.dog = setInterval(() => { if (performance.now() - this.last > 1200) this.off(); }, 600);
    return n;
  }
  off() {
    const n = this.n; clearInterval(this.dog); this.n = null; if (!n) return;
    const t = n.ac.currentTime; n.master.gain.cancelScheduledValues(t); n.master.gain.setTargetAtTime(0, t, 0.25);
    for (const s of n.stop) try { s.stop(t + 1.5); } catch { /* it had stopped */ }
    setTimeout(() => n.master.disconnect(), 2000);
  }
  frame(io, dt) {
    const n = this._on(io); if (!n) return;
    n.t += dt; const t = n.ac.currentTime, g = 0.5 + 0.5 * Math.sin(n.t * 0.31) * Math.sin(n.t * 0.17 + 1);
    n.wind.gain.setTargetAtTime(0.025 + 0.06 * g, t, 0.6); n.bp.frequency.setTargetAtTime(260 + 240 * g, t, 0.8);
    if ((n.next -= dt) <= 0) { n.next = R(14, 32); this.far(n); }
    if ((n.drip -= dt) <= 0) { n.drip = R(2.2, 9); this.drop(n); }
  }
  _path(n, vol, pan = R(-0.8, 0.8), cut = 1400) { const g = n.ac.createGain(), p = n.ac.createStereoPanner(), lp = n.ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cut; g.gain.value = vol; p.pan.value = pan; g.connect(lp).connect(p).connect(n.master); return g; }
  // struck steel: a handful of partials that don't line up, each dying at its own rate, and the thump that set them off
  steel(n, to, t, f0, len, k = 1) {
    const ac = n.ac;
    for (const [r, a, d] of [[1, 1, 1], [1.83, 0.6, 0.8], [2.71, 0.5, 0.55], [4.1, 0.32, 0.4], [5.63, 0.2, 0.26]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f0 * r * R(0.985, 1.015); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * 0.22 * k, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0002, t + len * d); o.connect(g).connect(to); o.start(t); o.stop(t + len * d + 0.02); }
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = this.noise; g.gain.setValueAtTime(0.9 * k, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09); s.connect(g).connect(to); s.start(t, R(0, 3)); s.stop(t + 0.1);
  }
  far(n) {   // somewhere else in the building: a gate shutting, a pipe knocking, a bar dragged along bars
    const t = n.ac.currentTime + 0.05, k = R();
    if (k < 0.45) { const p = this._path(n, 0.16, undefined, 700); this.steel(n, p, t, R(95, 140), 1.6, 1.2); this.steel(n, p, t + R(0.16, 0.3), R(150, 210), 0.9, 0.6); }
    else if (k < 0.8) { const p = this._path(n, 0.1, undefined, 1000); let q = t; const m = 2 + Math.floor(R(0, 4)); for (let i = 0; i < m; i++) { this.steel(n, p, q, R(210, 235), 0.5, R(0.4, 1)); q += R(0.28, 0.6); } }
    else { const p = this._path(n, 0.07, undefined, 1500); for (let i = 0; i < 9; i++) this.steel(n, p, t + i * 0.085, 420 + i * 6, 0.22, 0.5); }
  }
  drop(n) {
    const ac = n.ac, t = ac.currentTime + 0.02, p = this._path(n, R(0.03, 0.07), undefined, 4000), o = ac.createOscillator(), g = ac.createGain(), f = R(900, 1500);
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.9, t + 0.05); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.003); g.gain.exponentialRampToValueAtTime(0.001, t + 0.075); o.connect(g).connect(p); o.start(t); o.stop(t + 0.09);
  }
  _at(io, d, vol, cut = 5000) {   // at a door: quieter and duller the further off
    const n = this._on(io); if (!n) return null; const h = io.headPos(), dx = d.x - h.x, dz = d.z - h.z, r = Math.hypot(dx, dz, (d.y ?? 0) + 1 - h.y);
    const e = io.camera.matrixWorld.elements, L = Math.hypot(dx, dz) || 1; return [n, this._path(n, vol * 2 / (2 + r), clamp((dx * e[0] + dz * e[2]) / L, -1, 1) * 0.8, cut / (1 + r * 0.12))];
  }
  clank(io, d, k) { const a = this._at(io, d, 0.5 * k); if (!a) return; const t = a[0].ac.currentTime; for (let i = 0; i < 3; i++) this.steel(a[0], a[1], t + i * 0.075 + R(0, 0.02), R(260, 330), 0.3, 0.8 - i * 0.2); }
  clunk(io, d, k) { const a = this._at(io, d, 0.6 * k); if (a) { this.steel(a[0], a[1], a[0].ac.currentTime, d.kind === 'shu' ? 88 : 125, 0.8, 1.2); this.steel(a[0], a[1], a[0].ac.currentTime + 0.05, 310, 0.25, 0.5); } }
  roll(io, d, v) {   // steel wheels on a steel track, a short grain at a time while it moves
    const now = performance.now(); if (now - (d.rollAt ?? 0) < 90) return; d.rollAt = now;
    const a = this._at(io, d, 0.32 * Math.min(1, 0.35 + v * 0.5), 2600); if (!a) return; const [n, p] = a, t = n.ac.currentTime, s = n.ac.createBufferSource(), g = n.ac.createGain(), b = n.ac.createBiquadFilter();
    b.type = 'bandpass'; b.frequency.value = R(420, 560); b.Q.value = 1.2; s.buffer = this.noise; s.playbackRate.value = 1.6; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.4, t + 0.04); g.gain.linearRampToValueAtTime(0, t + 0.15); s.connect(b).connect(g).connect(p); s.start(t, R(0, 3)); s.stop(t + 0.16);
  }
  tink(io, t) { const a = this._at(io, t, 0.1, 7000); if (a) this.steel(a[0], a[1], a[0].ac.currentTime, R(1500, 1900), 0.09, 0.6); }
}
