// Saturday night at the LOW GEAR: who's in, what they've got on, and what they get up to until somebody spoils it.
//   the CINDER HOUNDS (three round their table, two on the pool table, two out by the bikes), three couples, the townies
//   (three along the bar, two throwing darts, two who came for the band), Marlene behind the bar, Tiny on the door
//   and LUGNUT REVIVAL on the stage (bar_band.js). How they're drawn and moved is in bar_crowd.js.
import * as THREE from '../../vendor/three.module.js';
import * as DR from '../drinks.js?v=66';
import * as SND from '../barsfx.js?v=66';
import { PB, propMaterial } from '../props.js?v=66';
import { P as PL } from './bar_plan.js?v=66';
import * as BAND from './bar_band.js?v=66';
import { CROWD, Drink, clamp, lerp, ease, wrapPi, dye, plaid, vestGeo, vestCloth, hounds, capGeo, handQuat } from './bar_crowd.js?v=66';
const V3 = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4, PI = Math.PI, HP = PI / 2, TAU = PI * 2, R = Math.random;
const t1 = new V3(), t2 = new V3(), t3 = new V3(), q1 = new Q(), m1 = new M4(), ONE = new V3(1, 1, 1), UP = new V3(0, 1, 0);
const SKIN = { fair: 0xe6bc9c, tan: 0xd0a07c, ruddy: 0xe0a488, olive: 0xb98860, brown: 0x8a5a3c, deep: 0x5c3a28 };
const SET = BAND.SET, STAGE = new V3(-4.9, 1.5, -7.4);

// ================================================================ what they're wearing
const sleeves = (d, paint, col) => ({ upper: dye(d.bone.lUpperArm.mesh, 128, 256, paint, col), fore: dye(d.bone.lForearm.mesh, 128, 256, paint, col) });
const print = (lines, c, y = 0.36) => (g, w, h) => { g.fillStyle = c; g.textAlign = 'center'; g.font = 'bold ' + (Math.max(...lines.map(s => s.length)) > 9 ? 15 : 20) + 'px Impact, sans-serif'; g.save(); g.translate(w * 0.25, 0); g.scale(-1, 1); lines.forEach((s, i) => g.fillText(s, 0, h * y + i * 21)); g.restore(); };
// a Hound: cut-off leather with the colours on the back, over a tee, a hoodie or nothing much
const hound = (o = {}) => d => {
  const front = g => { hounds(o.role)(g); g.fillStyle = '#e8dcc0'; g.fillRect(36, 76, 42, 13); g.fillRect(434, 76, 42, 13); g.fillStyle = '#5a1410'; g.font = 'bold 10px Impact'; g.textAlign = 'center'; g.fillText(o.tag ?? 'HOUNDS', 57, 86); g.fillText(o.tag2 ?? 'H. PINE', 455, 86); for (const [x, y, c] of [[48, 106, '#c8a040'], [66, 112, '#b8b8b8'], [450, 108, '#a83020']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); } };
  const k = { wrap: vestCloth(o.base ?? '#1b1816', front, { stitch: 'rgba(190,180,160,.22)' }), kit: [{ on: 'torso', geo: vestGeo(d, { open: o.open ?? 0.36 }), cell: 'wrap' }] };
  if (o.long) Object.assign(k, sleeves(d, o.long === true ? null : o.long, o.longCol)); if (o.cap) k.kit.push({ on: 'head', geo: capGeo(PB, ...o.cap), cell: 'white' }); if (o.print) k.shirt = dye(d.torsoMesh, 512, 256, o.print); return k;
};
// plaid, worn buttoned or open over a tee
const flannel = (a, b, c, o = {}) => d => { const pl = plaid(a, b, c, o.n ?? 8), k = { ...sleeves(d, pl, 0xffffff), kit: [] }; if (o.open) { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; pl(cv.getContext('2d'), 512, 256); k.wrap = cv; k.kit.push({ on: 'torso', geo: vestGeo(d, { open: 0.48, from: 1, out: 0.009 }), cell: 'wrap' }); } else k.shirt = dye(d.torsoMesh, 512, 256, (g, w, h) => { pl(g, w, h); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(w * 0.25 + 7, 0, 1.5, h); g.fillStyle = '#e8e0d0'; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(w * 0.25, 14 + i * 34, 2.2, 0, TAU); g.fill(); } }, 0xffffff); if (o.cap) k.kit.push({ on: 'head', geo: capGeo(PB, ...o.cap), cell: 'white' }); return k; };
// a waxed or denim work jacket
const jacket = (col, back, o = {}) => d => { const k = { ...sleeves(d, null, col), wrap: vestCloth(back, null, { stitch: o.stitch ?? 'rgba(220,180,110,.4)' }), kit: [{ on: 'torso', geo: vestGeo(d, { open: 0.34, from: 2, out: 0.012 }), cell: 'wrap' }] }; if (o.cap) k.kit.push({ on: 'head', geo: capGeo(PB, ...o.cap), cell: 'white' }); if (o.print) k.shirt = dye(d.torsoMesh, 512, 256, o.print); return k; };
const plain = (o = {}) => d => { const k = { kit: [] }; if (o.print) k.shirt = dye(d.torsoMesh, 512, 256, o.print); if (o.long) Object.assign(k, sleeves(d, null, o.long)); if (o.cap) k.kit.push({ on: 'head', geo: capGeo(PB, ...o.cap), cell: 'white' }); return k; };

// ================================================================ the bits of business everyone shares
const body = (p, x, y, z, out) => p.pup.at([x, y, z], out);
const dirOf = (p, x, y, z, out) => { const a = p.pup.yaw, c = Math.cos(a), n = Math.sin(a); return out.set(x * c + z * n, y, -x * n + z * c); };
// a hand somewhere in front of them, pointing and facing as told (all in their own frame)
const K1 = new V3(), K2 = new V3(), K3 = new V3();
const put = (p, S, b, f, n, name = 'relax', o = {}) => p.lay(S, body(p, ...b, K1), dirOf(p, ...f, K2), dirOf(p, ...n, K3), name, o);
const free = (p, S) => !(p.drink?.on && p.drink.S === S && p.drink.k > 0.02);
// clapping along, or for the end of a song; someone with a bottle in their fist lifts it instead
function clapping(p, dt) {
  const want = BAND.crowdClap.t > 0.3 + p.seed % 1.4 ? 1 : 0; p.ck = lerp(p.ck ?? 0, want, Math.min(1, dt * 5)); if (p.ck < 0.03) return false; const held = p.drink?.on && (p.drink.held || p.drink.t >= 0);
  if (held) { const S = p.drink.S === 'L' ? 'R' : 'L', s = S === 'L' ? 1 : -1, k = p.ck, w = Math.sin(p.t * 9 + p.seed) * 0.05; put(p, S, [s * lerp(0.26, 0.3, k), lerp(0.95, 1.62, k) + w * k, 0.22], [0, 1, 0.25], [-s * 0.4, 0, 1], 'fist', { el: 0.7 }); return true; }
  const r = 3.5 + p.seed % 1.1, a = Math.abs(Math.sin(p.t * r * PI)), g = 0.012 + a * 0.085, y = p.seat ? p.pup.P.pel[1] + 0.36 : 1.24, k = p.ck, z = 0.33;
  for (const [S, s] of [['L', 1], ['R', -1]]) put(p, S, [s * lerp(0.2, 0.028 + g, k), lerp(y - 0.2, y + (s > 0 ? -0.015 : 0.01), k), z + (s > 0 ? 0 : 0.012)], [-s * 0.12 * (1 - a), 0.72, 0.7], [-s, 0.1, 0.1], 'clap', { el: 0.55 }); p.pup.P.hp -= 0.03; return true;
}
// moving to the beat: how much (0..1)
const groove = (p, k) => { if (!BAND.playing()) return 0; const ph = SET.phase * TAU, P = p.pup.P, c = 0.5 + 0.5 * Math.cos(ph); P.hp += 0.11 * k * c; P.pel[1] -= 0.008 * k * c; P.side += Math.sin((SET.beat + SET.phase) * PI) * 0.03 * k; return c; };
// people talking: one at a time, with their hands, and the rest looking at whoever it is
class Talk {
  constructor(ids, o = {}) { this.ids = ids; this.who = 0; this.t = 1 + R() * 2; this.lively = o.lively ?? 1; this.at = 0; this.laugh = 0; }
  tick(p, dt) {
    if (p.id === this.ids[0] || !CROWD.by(this.ids[0])?.on) if ((this.t -= dt) <= 0) { const n = this.ids.length; this.who = n > 1 ? (this.who + 1 + Math.floor(R() * (n - 1))) % n : 0; this.t = 2 + R() * 4.5; if (R() < 0.3) this.laugh = 1.8; } if (p.id === this.ids[0]) this.laugh -= dt;
    const me = this.ids[this.who] === p.id, P = p.pup.P, t = p.t, o = CROWD.by(this.ids[this.who]); this.eye ??= {}; const E = this.eye[p.id] ??= new V3();
    if (me) { const a = CROWD.by(this.ids[(this.who + 1 + Math.floor(t / 2.3)) % this.ids.length]); if (a && a !== p) { E.copy(a.d.p.head.pos); p.watch(E); } P.hp += Math.sin(t * 5.1) * 0.035; P.hy += Math.sin(t * 2.3) * 0.06; P.lean += 0.04; } else if (o) { E.copy(o.d.p.head.pos); p.watch(E); P.hp += Math.max(0, Math.sin(t * 2.1 + p.seed)) ** 6 * 0.14; }
    if (this.laugh > 0) { const k = Math.sin(clamp(this.laugh / 1.8) * PI); P.lean -= 0.1 * k; P.hp -= 0.16 * k; P.pel[1] += Math.sin(t * 21) * 0.004 * k; } return me;
  }
  // the speaker's hand, from wherever it was resting
  hand(p, S, rest, dt) { const me = this.ids[this.who] === p.id && this.laugh <= 0, s = S === 'L' ? 1 : -1; p.tk = lerp(p.tk ?? 0, me ? 1 : 0, Math.min(1, dt * 4)); const k = ease(p.tk) * this.lively, t = p.t, a = rest.b, u = p.pup.P.pel[1] - 0.97; const up = [s * (0.22 + 0.05 * Math.sin(t * 2.7)), 1.18 + u + 0.07 * Math.sin(t * 3.9 + 1), 0.36 + 0.05 * Math.sin(t * 2.1)]; put(p, S, [lerp(a[0], up[0], k), lerp(a[1], up[1], k), lerp(a[2], up[2], k)], [lerp(rest.f[0], -s * 0.2, k), lerp(rest.f[1], 0.35, k), lerp(rest.f[2], 0.9, k)], [lerp(rest.n[0], -s * 0.5, k), lerp(rest.n[1], 0.75 * Math.sin(t * 1.9) + 0.1, k), lerp(rest.n[2], 0.15, k)], k > 0.5 ? 'relax' : rest.name ?? 'flat', { el: 0.45 }); }
}
const look = (p, x, y, z) => { (p.eye ??= new V3()).set(x, y, z); p.watch(p.eye); };
const atStage = p => { (p.eye ??= new V3()).set(STAGE.x + Math.sin(p.t * 0.17 + p.seed) * 2, STAGE.y, STAGE.z); p.watch(p.eye); };
// what a resting hand does: on a table at (x, z), or on their own thigh
const onTable = (s, x, y, z) => ({ b: [s * x, y + 0.028, z], f: [-s * 0.45, -0.06, 0.9], n: [0, -1, 0], name: 'flat' });
const onThigh = (p, s) => ({ b: [s * 0.14, p.pup.P.pel[1] + 0.075, 0.28], f: [-s * 0.3, -0.12, 0.95], n: [0, -1, 0], name: 'flat' });
const rest = (p, S, r) => put(p, S, r.b, r.f, r.n, r.name, r);

// ================================================================ their evenings
// ---- round the Hounds' table: beers, stories, and now and then an arm wrestle
const tbl = new Talk(['hound1', 'hound2', 'hound3'], { lively: 1 }), WR = { t: 0, on: false, next: 22, push: 0 };
function houndSeat(i) { const c = PL.chairs[i]; return {
  pose(p, dt) {
    const u = p.pup; u.x = c.x; u.z = c.z; u.yaw = c.yaw; p.sit(PL.chairH + 0.01, { lean: i === 1 ? 0.2 : 0.02 + 0.03 * Math.sin(p.t * 0.2 + i), knee: 0.45, out: 0.42, fx: 0.2 }); const s = p.d.s; if (!p.drink) { const a = Math.atan2(PL.biker.x - c.x, PL.biker.z - c.z), rx = Math.cos(a), rz = -Math.sin(a), S = i === 1 ? 'L' : 'R', g = S === 'L' ? 1 : -1; p.drink = new Drink(p, 'bottle', { side: S, at: [c.x + Math.sin(a) * 0.43 + rx * g * 0.2, PL.biker.top, c.z + Math.cos(a) * 0.43 + rz * g * 0.2], every: 13 }); }
    if (i === 0) { WR.t += dt; if (!WR.on && WR.t > WR.next && !BAND.playing() | WR.t > WR.next + 25) { WR.on = true; WR.t = 0; WR.push = 0; } if (WR.on && WR.t > 11) { WR.on = false; WR.t = 0; WR.next = 30 + R() * 30; } }
    const ty = (PL.biker.top) / s, O = p.drink.S === 'L' ? 'R' : 'L', o = O === 'L' ? 1 : -1; p.drink.busy = WR.on && i < 2;
    if (WR.on && i < 2) { const a = CROWD.by('hound1'), b = CROWD.by('hound2'); if (a?.on && b?.on) { p.drink.next = Math.max(p.drink.next, 1); const k = ease(WR.t / 1.2) * (1 - ease((WR.t - 10) / 0.8)), w = WR.t < 9 ? Math.sin(WR.t * 1.3) * 0.2 + Math.sin(WR.t * 9) * 0.02 : lerp(Math.sin(11.7) * 0.2, 1.15, ease((WR.t - 9) / 0.5)); const S = 'R', f = 1; const mx = lerp(a.pup.x, b.pup.x, 0.5), mz = lerp(a.pup.z, b.pup.z, 0.5); t1.set(b.pup.x - a.pup.x, 0, b.pup.z - a.pup.z).normalize(); t2.set(-t1.z, 0, t1.x); t3.set(lerp(mx, PL.biker.x, 0.5), PL.biker.top + 0.3 * Math.cos(w), lerp(mz, PL.biker.z, 0.5)).addScaledVector(t2, 0.3 * Math.sin(w)); const me = i ? -1 : 1; body(p, -0.2, p.pup.P.pel[1] + 0.08, 0.26, K1); K1.lerp(t3.addScaledVector(t1, me * -0.035), k); K2.set(t2.x * Math.sin(w), Math.cos(w), t2.z * Math.sin(w)); K3.copy(t1).multiplyScalar(me); p.lay(S, K1, K2, K3, 'fist', { el: 0.35, eu: -0.2 }); p.pup.P.lean += 0.24 * k; p.pup.P.twist += 0.15 * k; look(p, t3.x, 1.0, t3.z); if (p.drink.S !== 'L') rest(p, 'L', onTable(1, 0.25, ty, 0.34)); return; } }
    if (clapping(p, dt)) return; tbl.tick(p, dt); groove(p, 0.5); tbl.hand(p, O, i === 2 ? onThigh(p, o) : onTable(o, 0.16, ty, 0.34), dt); if (p.drink.k < 1) { const g = -o, pr = i === 0 ? onTable(g, 0.3, ty, 0.3) : onThigh(p, g); rest(p, p.drink.S, pr); }
  } }; }

// ---- eight ball: real balls on a real table, two players taking turns
export const _T = {}; const BR = 0.0286, POOL = { balls: [], turn: 0, ph: 'rack', t: 0, shot: null, mesh: null, cues: null, rest: 0 }, TOP = PL.pool.top - 0.006;
const PX = PL.pool.L / 2, PZ = PL.pool.W / 2, POCK = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]].map(([a, b]) => [a * (PX + 0.012), b * (PZ + (a ? 0.012 : 0.03))]);
const BCOL = [0xf4f0e4, 0xe8b420, 0x1c3c9c, 0xc02418, 0x4a2470, 0xe06a1c, 0x1c6a3c, 0x7a1c1c, 0x121214, 0xe8c860, 0x4a66b8, 0xd85a50, 0x7a5aa0, 0xe89a5c, 0x58a070, 0xa85050];
function rack() { POOL.balls = [{ x: -PX * 0.5, z: (R() - 0.5) * 0.1, vx: 0, vz: 0, n: 0 }]; let n = 1; const ord = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15]; for (let r = 0; r < 5; r++) for (let i = 0; i <= r; i++) POOL.balls.push({ x: PX * 0.5 + r * BR * 1.74, z: (i - r / 2) * BR * 2.02, vx: 0, vz: 0, n: ord[n++ - 1] }); POOL.brk = true; }
const still = () => !POOL.balls.some(b => !b.in && b.vx * b.vx + b.vz * b.vz > 1e-5);
function roll(dt) {
  const B = POOL.balls.filter(b => !b.in), n = Math.ceil(dt / 0.004), h = dt / n;
  for (let s = 0; s < n; s++) {
    for (const b of B) { if (b.in) continue; const v = Math.hypot(b.vx, b.vz); if (v > 0) { const k = Math.max(0, v - 0.32 * h - v * 0.16 * h) / v; b.vx *= k; b.vz *= k; } b.x += b.vx * h; b.z += b.vz * h; for (const [px, pz] of POCK) if (Math.hypot(b.x - px, b.z - pz) < 0.056) { b.in = true; b.vx = b.vz = 0; CROWD.io?.sfx && sound('drop', b); } if (b.in) continue; if (Math.abs(b.x) > PX - BR) { b.x = Math.sign(b.x) * (PX - BR); b.vx *= -0.72; } if (Math.abs(b.z) > PZ - BR) { b.z = Math.sign(b.z) * (PZ - BR); b.vz *= -0.72; } }
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j]; if (a.in || b.in) continue; const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz; if (d2 >= 4 * BR * BR || d2 < 1e-9) continue; const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, o = (2 * BR - d) / 2; a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o; const v = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (v <= 0) continue; const j2 = v * 0.96; a.vx -= nx * j2; a.vz -= nz * j2; b.vx += nx * j2; b.vz += nz * j2; if (v > 0.25) sound('clack', a, Math.min(1, v / 3)); }
  }
}
const SN = {}; function sound(k, b, v = 0.5) { const S = CROWD.io?.sfx, A = S?.context?.(); if (!A || (SN.t ?? 0) > A.currentTime - 0.02) return; SN.t = A.currentTime; const f = k === 'clack' ? 2900 : k === 'drop' ? 220 : k === 'dart' ? 420 : 900, key = k; if (!SN[key]) { const n = Math.floor(A.sampleRate * (k === 'drop' ? 0.25 : 0.05)), q = SN[key] = A.createBuffer(1, n, A.sampleRate), d = q.getChannelData(0); for (let i = 0; i < n; i++) { const t = i / A.sampleRate; d[i] = (Math.sin(t * TAU * f) * 0.6 + Math.sin(t * TAU * f * 1.72) * 0.25 + (R() - 0.5) * 0.5) * Math.exp(-t * (k === 'drop' ? 22 : k === 'dart' ? 90 : 190)) * 0.7; } } S.playBuf?.(SN[key], t3.set(PL.pool.x + (b.x ?? 0), 0.9, PL.pool.z + (b.z ?? 0)).clone(), v * 0.5, 0.95 + R() * 0.1); }
// the best ball on: what can be potted, how thin, how far, and whether they can get to it
function aim() {
  const B = POOL.balls, c = B[0]; let best = null, bs = -1e9; if (POOL.brk) { const a = Math.atan2(B[1].z - c.z, B[1].x - c.x) + (R() - 0.5) * 0.02; return stanceFor(a, 5.6); }
  for (const b of B) { if (b.in || b.n === 0) continue; for (const [px, pz] of POCK) { const L = Math.hypot(px - b.x, pz - b.z), nx = (px - b.x) / L, nz = (pz - b.z) / L, gx = b.x - nx * 2 * BR, gz = b.z - nz * 2 * BR, dx = gx - c.x, dz = gz - c.z, D = Math.hypot(dx, dz), cut = (dx * nx + dz * nz) / D; if (cut < 0.25) continue; let ok = 0; for (const o of B) { if (o.in || o === b || o.n === 0) continue; const t = clamp(((o.x - c.x) * dx + (o.z - c.z) * dz) / D, 0, D); if (Math.hypot(c.x + dx / D * t - o.x, c.z + dz / D * t - o.z) < 2 * BR) ok++; const u = clamp((o.x - b.x) * nx + (o.z - b.z) * nz, 0, L); if (Math.hypot(b.x + nx * u - o.x, b.z + nz * u - o.z) < 2 * BR) ok++; } const st = stanceFor(Math.atan2(dz, dx), clamp(1.1 + (D + L / Math.max(0.4, cut)) * 0.75, 1.3, 3.4)); const sc = cut * 2 - L * 0.5 - D * 0.3 - ok * 3 - Math.max(0, st.far - 0.95) * 4 + (b.n === 8 ? -2 : 0); if (sc > bs) { bs = sc; best = st; } } }
  if (best) best.a += (R() - 0.5) * 0.035; return best ?? stanceFor(R() * TAU, 2);
}
// where to stand for a shot along a, and how far that is from the cue ball
function stanceFor(a, v) { const c = POOL.balls[0], dx = Math.cos(a), dz = Math.sin(a), X = PX + 0.46, Zz = PZ + 0.46; let s = 0.5; for (; s < 3; s += 0.03) { const x = c.x - dx * s, z = c.z - dz * s; if (Math.abs(x) > X || Math.abs(z) > Zz) break; } return { a, v, far: s, s: Math.max(0.86, s) }; }
const cueLen = 1.45, CU2 = [0, 1].map(() => ({ butt: new V3(), dir: new V3(0, 1, 0) }));
function poolPlayer(i) { const wait = [[4.05, -1.75, 1.15], [7.75, 0.75, -2.2]][i]; return {
  pose(p, dt, C) {
    const u = p.pup, P = u.P, G = POOL, mine = G.turn === i, cue = CU2[i], o = CROWD.by(i ? 'pool1' : 'pool2'); if (i === 0 || !o?.on) { if (!G.balls.length) rack(); if (G.ph === 'roll') roll(dt); G.t += dt; }
    const cx = PL.pool.x, cz = PL.pool.z; p.stand();
    if (mine && G.ph === 'rack') { G.shot = aim(); G.ph = 'walk'; G.t = 0; }
    if (mine && (G.ph === 'walk' || G.ph === 'shoot')) {
      const S = G.shot, c = G.balls[0], dx = Math.cos(S.a), dz = Math.sin(S.a), yaw = Math.atan2(dx, dz), lx = dz, lz = -dx;   // (l: to their left)
      const gx = cx + c.x - dx * S.s + lx * 0.31, gz = cz + c.z - dz * S.s + lz * 0.31;
      if (G.ph === 'walk') { if (p.go(gx, gz, dt, C, yaw + 0.5, 0.8)) { G.ph = 'shoot'; G.t = 0; } this.hold(p, cue, true); look(p, cx + c.x, 0.8, cz + c.z); return; }
      // down on it: feet either side of the line, chest over the rail, the left hand flat on the cloth
      const t = G.t, k = ease(t / 0.9) * (1 - ease((t - 4.1) / 0.8)), s = p.d.s; p.face(yaw + 0.5 * (1 - k) + 0.42 * k, dt, 3); P.pel = [0, lerp(0.968, 0.9, k), -0.12 * k]; P.lean = lerp(0.02, 1.02, k); P.twist = -0.5 * k; P.hips = -0.1 * k; P.foot.L = [0.16, 0.07, lerp(0.03, 0.2, k)]; P.foot.R = [-0.14, 0.07, lerp(0, -0.3, k)]; P.hp -= 0.72 * k; P.hy += 0.06 * k;
      const br = clamp(S.s - 0.82, 0.2, 0.62), tip = t < 1.4 ? 0.05 : t < 3.0 ? 0.05 + 0.055 * (1 - Math.cos((t - 1.4) * 3.93 * 1)) : t < 3.3 ? 0.05 + 0.12 * ease((t - 3.0) / 0.3) : t < 3.42 ? lerp(0.17, -0.09, (t - 3.3) / 0.12) : -0.09; G.tip = tip;
      const bx = cx + c.x0 - dx * br, bz = cz + c.z0 - dz * br; if (c.x0 === undefined || t < 3.3) { c.x0 = c.x; c.z0 = c.z; }
      const ex = 0.045; t1.set(cx + c.x0 - dx * (br + 0.0), TOP + 0.052, cz + c.z0 - dz * (br + 0.0)); t2.set(dx, -ex, dz).normalize();   // the line of the cue, through the bridge
      const tp = t3.copy(t1).addScaledVector(t2, br - BR - tip); const butt = tp.clone().addScaledVector(t2, -cueLen), grip = tp.clone().addScaledVector(t2, -(cueLen - 0.24));
      const bh = K1.set(bx, TOP, bz); if (k > 0.02) { const B0 = body(p, 0.2, 1.0, 0.35, new V3()); p.lay('L', t1.set(bh.x - dx * 0.11 + lx * 0.035, TOP + 0.045, bh.z - dz * 0.11 + lz * 0.035).lerp(B0, 1 - k), K2.set(dx - lx * 0.15, -0.12, dz - lz * 0.15), K3.set(0, -1, 0), 'bridge', { el: 0.5 }); const Rg = body(p, -0.2, 1.05, 0.1, new V3()); K1.copy(grip).addScaledVector(UP, 0.055).addScaledVector(t2, 0.0).lerp(Rg, 1 - k); p.lay('R', K1, K2.set(t2.x * 0.25 + lx * 0.15, -0.95, t2.z * 0.25 + lz * 0.15), K3.set(lx, 0, lz), 'cue', { el: 0.35, eb: 0.9, eu: 0.75 }); }
      // the stick itself: swung down from upright as they bend
      const h = this.upright(p, {}); cue.butt.copy(h.butt).lerp(butt, k); cue.dir.copy(h.dir).lerp(t2, k).normalize(); look(p, cx + c.x0 + dx * 0.8, 0.8, cz + c.z0 + dz * 0.8);
      if (t > 3.39 && !G.hit) { G.hit = true; c.vx = dx * S.v; c.vz = dz * S.v; G.brk = false; sound('tock', c, 0.5); } if (t > 4.9) { G.hit = false; G.ph = 'roll'; G.t = 0; c.x0 = undefined; } if (G.hit) roll(dt); return;
    }
    if (mine && G.ph === 'roll' && G.t > 0.4 && (still() || G.t > 12)) { const c = G.balls[0]; for (const b of G.balls) b.vx = b.vz = 0; const left = G.balls.filter(b => !b.in && b.n).length; if (c.in) { c.in = false; c.x = -PX * 0.5; c.z = 0; while (G.balls.some(b => b !== c && !b.in && Math.hypot(b.x - c.x, b.z - c.z) < 2.2 * BR)) c.z += 0.03; } if (left < 2) rack(); G.turn = 1 - i; G.ph = 'rack'; G.t = 0; }
    // watching the other one, leaning on the cue
    const done = mine && G.ph === 'roll' ? true : p.go(wait[0], wait[1], dt, C, wait[2], 0.85); this.hold(p, cue, !done); if (G.ph === 'roll') { const c = G.balls[0]; look(p, cx + c.x, 0.8, cz + c.z); } else if (o) { (p.eye ??= new V3()).copy(o.d.p.head.pos); p.watch(p.eye); } if (done) { clapping(p, dt) || groove(p, 0.35); if (p.ck > 0.03) this.hold(p, cue, false); }
  },
  upright(p, out) { const b = body(p, -0.27, 0, 0.2, new V3()); b.y = 0.01; const tl = body(p, -0.2, cueLen, 0.24, new V3()).sub(b).normalize(); out.butt = b; out.dir = tl; return out; },
  hold(p, cue, walk) { const w = walk ? 0.12 : 0, h = this.upright(p, {}); h.butt.y += w; cue.butt.copy(h.butt); cue.dir.copy(h.dir); const g = K1.copy(h.butt).addScaledVector(h.dir, (walk ? 0.95 : 1.12)); dirOf(p, -0.15, 0.05, 1, K2).normalize(); dirOf(p, 1, 0, 0.1, K3); g.addScaledVector(K2, -0.078).addScaledVector(K3, -0.028); p.lay('R', g, K2, K3, 'cue', { el: 0.5 }); },
  left(p) { (POOL.drop ??= [])[i] = { t: 0, v: new V3((R() - 0.5), 0, (R() - 0.5)) }; },
}; }
function poolDraw(dt) {
  const C = CROWD, G = POOL; if (!G.mesh) {
    const c = C.lightAt(PL.pool.x, 0.8, PL.pool.z, new THREE.Color()); G.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(BR, 14, 10), new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x888888, shininess: 90 }), 16); G.mesh.name = 'kit:bar:balls'; G.mesh.frustumCulled = false; for (let i = 0; i < 16; i++) G.mesh.setColorAt(i, new THREE.Color(BCOL[i]).multiply(c)); C.group.add(G.mesh);
    const b = new PB(); b.lathe('wood', 0xe0b878, [[0, 0, 'rubber', 0x1a1a1a], [0.0145, 0], [0.0145, 0.02, 'wood2', 0x3a1a10], [0.0135, 0.4], [0.0125, 0.72, 'brass', 0xe0b860], [0.0122, 0.735, 'wood', 0xe8c88c], [0.0068, 1.42, 'plain', 0xf4f0e8], [0.0065, 1.44, 'plain', 0x3a66a0], [0.004, 1.45], [0, 1.45]], { seg: 8 }); G.cues = new THREE.InstancedMesh(b.done(), propMaterial(), 2); G.cues.name = 'kit:bar:cues'; G.cues.frustumCulled = false; for (let i = 0; i < 2; i++) G.cues.setColorAt(i, c); C.group.add(G.cues);
  }
  for (let i = 0; i < 16; i++) { const b = G.balls[i]; b && !b.in ? m1.makeTranslation(PL.pool.x + b.x, TOP + BR, PL.pool.z + b.z) : m1.makeScale(0, 0, 0); G.mesh.setMatrixAt(b ? b.n : i, m1); } G.mesh.instanceMatrix.needsUpdate = true;
  CU2.forEach((q, i) => { const d = G.drop?.[i]; if (d && d.t < 1.4) { d.t += dt; const k = ease(d.t / 0.75); d.b ??= q.butt.clone(); d.d ??= q.dir.clone(); d.to ??= new V3(d.v.x, 0, d.v.z || 0.3).normalize(); q.dir.copy(d.d).lerp(d.to, k).normalize(); q.butt.copy(d.b); q.butt.y = lerp(d.b.y, 0.016, k); } m1.compose(q.butt, q1.setFromUnitVectors(UP, q.dir), ONE); G.cues.setMatrixAt(i, m1); }); G.cues.instanceMatrix.needsUpdate = true;
}

// ---- darts: three each, go and get them, swap
const DT = { turn: 0, ph: 'up', t: 0, n: 0, darts: [], mesh: null, fly: null };
function dartPlayer(i) { const A = PL.dart, wait = [A.oche - 0.35 - i * 0.25, A.z - 0.95 + i * 0.1, 1.2]; return {
  pose(p, dt, C) {
    const mine = DT.turn === i; p.stand(); if (!p.drink) p.drink = new Drink(p, i ? 'bottle' : 'beer', { side: 'L', held: [0.17, 1.06, 0.3], every: 12 }); p.drink.held = [0.17, 1.06 + 0.01 * Math.sin(p.t), 0.3]; p.drink.busy = mine;
    if (mine) {
      if (DT.ph === 'up') { look(p, A.x, A.y, A.z); if (p.go(A.oche - 0.18, A.z + 0.02, dt, C, HP - 0.35)) { DT.ph = 'throw'; DT.t = 0; DT.n = 0; } }
      else if (DT.ph === 'throw') { p.face(HP - 0.35, dt); look(p, A.x, A.y, A.z); DT.t += dt; const t = DT.t, P = p.pup.P; P.lean = 0.1; P.foot.R = [-0.06, 0.07, 0.2]; P.foot.L = [0.12, 0.07, -0.16]; P.twist = 0.3; const back = ease((t - 0.7) / 0.5), go = ease((t - 1.35) / 0.13), z = lerp(lerp(0.34, 0.16, back), 0.56, go), y = lerp(lerp(1.56, 1.6, back), 1.5, go), k = ease(t / 0.5) * (1 - ease((t - 1.9) / 0.5)); put(p, 'R', [lerp(-0.25, -0.13, k), lerp(0.95, y, k), lerp(0.1, z, k)], [0.1, lerp(0.4, lerp(0.9, -0.1, go), k), lerp(0.9, lerp(0.15, 1, go), k)], [0.75, -0.2, lerp(0.3, lerp(0.7, -0.6, go), k)], 'dart', { el: 0.5, eu: 0.15 * k });
        DT.inHand = t < 1.46 && DT.n < 3 ? p : null; if (t >= 1.46 && !DT.thrown && DT.n < 3) { DT.thrown = true; const a = R() * TAU, r = Math.sqrt(R()) * 0.085, tz = A.z + Math.cos(a) * r, ty = A.y + Math.sin(a) * r + (R() < 0.4 ? 0.1 : 0); DT.fly = { t: 0, a: this.tipOf(p, new V3()), b: new V3(A.x - 0.05, ty, tz) }; } if (t > 2.5) { DT.t = 0; DT.thrown = false; if (++DT.n >= 3) { DT.ph = 'fetch'; DT.inHand = null; } } }
      else if (DT.ph === 'fetch') { look(p, A.x, A.y, A.z); if (p.go(A.x - 0.62, A.z - 0.05, dt, C, HP)) { DT.t += dt; const k = ease(DT.t / 0.4) * (1 - ease((DT.t - 1.6) / 0.4)); put(p, 'R', [lerp(-0.25, -0.02, k), lerp(0.95, 1.6, k), lerp(0.1, 0.46, k)], [0.1, 0.35, 0.95], [0.6, -0.5, 0], 'dart'); if (DT.t > 1.0) DT.darts.length = 0; if (DT.t > 2.1) { DT.ph = 'up'; DT.t = 0; DT.turn = 1 - i; } } }
      return;
    }
    const done = p.go(wait[0], wait[1], dt, C, HP - 0.2); const o = CROWD.by(i ? 'dart1' : 'dart2'); if (DT.ph === 'throw') look(p, A.x, A.y, A.z); else if (o) { (p.eye ??= new V3()).copy(o.d.p.head.pos); p.watch(p.eye); } if (done && !clapping(p, dt)) { groove(p, 0.3); p.arm('R', [-0.2, 1.0, 0.12], { el: 0.8, eb: 0.6 }); rest(p, 'R', { b: [-0.17, 0.98, 0.13], f: [0.5, -0.35, 0.8], n: [0.75, 0.1, -0.6], name: 'relax', el: 0.9, eb: 0.5 }); }
  },
  tipOf(p, out) { const H = p.pup.hands.R; return out.set(0.02, 0.0, -0.115).applyQuaternion(H.q).add(H.pos); }, left() { DT.inHand = null; },
}; }
function dartDraw(dt) {
  if (!DT.mesh) { const b = new PB(); b.lathe('steel', 0xe0e0e0, [[0, 0], [0.001, 0.004], [0.0011, 0.03], [0.0035, 0.035, 'brass', 0xd8b060], [0.0036, 0.08], [0.0022, 0.085, 'plastic', 0x1a1a1a], [0.002, 0.125]], { seg: 6 }); for (const a of [0, HP]) b.box('plain', 0xd82818, 0.032, 0.036, 0.0008, { y: 0.126, ry: a }); DT.mesh = new THREE.InstancedMesh(b.done(), propMaterial(), 8); DT.mesh.name = 'kit:bar:darts'; DT.mesh.frustumCulled = false; for (let i = 0; i < 8; i++) DT.mesh.setColorAt(i, new THREE.Color(0.9, 0.85, 0.75)); CROWD.group.add(DT.mesh); }
  let n = 0; const draw = (p, d) => { DT.mesh.setMatrixAt(n++, m1.compose(p, q1.setFromUnitVectors(UP, d), ONE)); };   // (point at the origin, flights along d)
  const F = DT.fly; if (F) { F.t += dt / 0.22; const k = Math.min(1, F.t); t1.lerpVectors(F.a, F.b, k); t1.y += Math.sin(k * PI) * 0.05; t2.set(-1, 0.12 - 0.24 * (1 - k), 0).normalize(); if (F.t >= 1) { DT.darts.push([F.b.clone(), t2.clone()]); DT.fly = null; sound('dart', { x: 3, z: 3.4 }, 0.6); } draw(t1, t2); }
  for (const [p, d] of DT.darts) if (n < 7) draw(p, d); const h = DT.inHand; if (h?.on && h.vis) { const H = h.pup.hands.R; dartPlayer.tip ??= 0; t1.set(0.02, 0.0, -0.125).applyQuaternion(H.q).add(H.pos); t2.set(-1, 0.08, 0).normalize(); t1.addScaledVector(t2, -0.06); draw(t1, t2); } DT.mesh.count = n; DT.mesh.visible = n > 0; DT.mesh.instanceMatrix.needsUpdate = true;
}

// ---- along the bar: pints, the band over a shoulder, and one who can't sit still
const barTalk = new Talk(['bar1', 'bar2'], { lively: 0.8 });
function stoolie(i, o = {}) { const x = PL.stools[i], z = PL.stoolZ; return {
  st: 'sit', t: 12 + R() * 14,
  pose(p, dt, C) {
    const u = p.pup, s = p.d.s;
    if (!p.drink) p.drink = new Drink(p, o.drink ?? 'beer', { side: o.side ?? 'R', at: [x + (o.side === 'L' ? -0.17 : 0.17), PL.bar.top + 0.001, -5.99], every: 10 });
    if (o.roams) {   // off to the jukebox, or down the hall, and back
      this.t -= dt; if (this.st === 'sit' && this.t <= 0 && p.drink.t < 0) { this.st = 'off'; this.to = R() < 0.5 ? [PL.juke.x - 0.05, PL.juke.z - 0.78, 0] : [-8.75, -0.62, -HP]; this.k = 0; p.drink.next = 60; }
      if (this.st === 'off' || this.st === 'on') { this.k += dt / 0.8; const k = ease(this.st === 'off' ? this.k : 1 - this.k), sx = x + 0.42 * k, sz = z + 0.34 * k; p.sit(PL.stoolH + 0.01, { rail: 0.2, fz: 0.2 }); const P = u.P; P.pel[1] = lerp(P.pel[1], 0.96, k); P.foot.L = [0.12, lerp(0.35, 0.07, k), lerp(0.2, 0, k)]; P.foot.R = [-0.12, lerp(0.35, 0.07, k), lerp(0.2, 0, k)]; u.x = sx; u.z = sz; u.yaw = PI + 0.9 * k; p.seat = k < 0.5 ? PL.stoolH : 0; if (this.k >= 1) { this.st = this.st === 'off' ? 'go' : 'sit'; this.t = 25 + R() * 25; p.drink.next = 2; } return; }
      if (this.st === 'go') { p.stand(); if (p.go(this.to[0], this.to[1], dt, C, this.to[2])) { this.st = 'there'; this.t = 4 + R() * 5; } return; }
      if (this.st === 'there') { p.stand(); this.t -= dt; if (this.to[0] > 0) { look(p, PL.juke.x, 1.0, PL.juke.z); put(p, 'R', [-0.1 + 0.06 * Math.sin(p.t * 0.8), 1.12 + 0.05 * Math.sin(p.t * 1.1), 0.5], [0.1, 0.1, 1], [0, -1, 0.1], 'point'); u.P.lean = 0.2; } if (this.t <= 0) this.st = 'back'; return; }
      if (this.st === 'back') { p.stand(); if (p.go(x + 0.42, z + 0.34, dt, C, PI + 0.9)) { this.st = 'on'; this.k = 0; } return; }
    }
    u.x = x; u.z = z; const turn = o.turn && BAND.playing() && p.drink.t < 0 && Math.sin(p.t * 0.11 + p.seed) > 0.1 ? 1 : 0; this.yk = lerp(this.yk ?? 0, turn, Math.min(1, dt * 1.5)); u.yaw = PI + this.yk * (o.turn ?? 0); p.drink.busy = this.yk > 0.1;
    p.sit(PL.stoolH + 0.01, { rail: 0.22, fz: 0.24, lean: 0.2 - 0.14 * this.yk, knee: 0.35, back: 0.0 }); const ty = PL.bar.top / s; if (clapping(p, dt)) return; groove(p, 0.5);
    if (this.yk > 0.5) atStage(p); else if (o.talk) o.talk.tick(p, dt); else if (Math.sin(p.t * 0.19 + p.seed) > 0.3) { const b = CROWD.by('marlene'); if (b) { (p.eye ??= new V3()).copy(b.d.p.head.pos); p.watch(p.eye); } } else look(p, x, 1.25, -8);
    const S = p.drink.S, O = S === 'L' ? 'R' : 'L', sg = O === 'L' ? 1 : -1, br = onTable(sg, 0.2, ty, 0.43), th = onThigh(p, sg); if (this.yk > 0.3) { rest(p, 'L', onThigh(p, 1)); rest(p, 'R', onThigh(p, -1)); } else { if (o.talk) o.talk.hand(p, O, br, dt); else rest(p, O, br); rest(p, S, onTable(-sg, 0.24, ty, 0.42)); }
  } }; }

// ---- Marlene: wipes, pulls pints, dries glasses, has a word, keeps an eye on everybody
export const barkeep = { st: 'wipe', t: 4, x: 1.7, pose(p, dt, C) {
  const u = p.pup, Zb = -6.86, spots = [0.35, 1.7, 2.3, 5.45, 6.1]; this.t -= dt; p.stand();
  if (this.t <= 0) { const k = R(); this.st = k < 0.34 ? 'wipe' : k < 0.62 ? 'pull' : k < 0.82 ? 'dry' : 'chat'; this.x = this.st === 'pull' ? (R() < 0.5 ? 2.72 : 5.15) : spots[Math.floor(R() * 5)]; this.t = this.st === 'pull' ? 8 : 6 + R() * 6; this.go = true; this.n = 0; this.k = 0; }
  if (this.go) { if (Math.abs(u.z - Zb) < 0.1 && Math.abs(u.x - this.x) > 0.6) this.mid = true; const far = Math.abs(u.x - this.x) > 0.5; const tz = far ? -7.25 : Zb; const a = p.go(this.x, tz, dt, C, far ? null : 0, 1.0); this.t += dt; look(p, this.x, 1.1, -6.2); if (a && !far) this.go = false; else if (a) this.go = true; return; }
  this.k += dt; p.face(0, dt); const P = u.P, t = p.t, ty = PL.bar.top / p.d.s; P.lean = 0.12; const c = CROWD.by(u.x < 3 ? 'bar1' : 'bar3');
  if (this.st === 'wipe') { const a = t * 3.1; P.lean = 0.24; put(p, 'R', [-0.12 + Math.sin(a) * 0.17, ty + 0.035, 0.47 + Math.cos(a) * 0.06], [0.1, -0.1, 1], [0, -1, 0], 'flat', { el: 0.6 }); rest(p, 'L', onTable(1, 0.26, ty, 0.4)); look(p, u.x - 0.1, 1.0, -6.2); this.rag = true; }
  else if (this.st === 'pull') { this.rag = false; const T = this.k, pull = ease((T - 1) / 0.3) * (1 - ease((T - 4.6) / 0.3)); P.lean = 0.2; t1.set(u.x - 0.06, PL.bar.top + 0.5 - 0.02 * pull, -6.32 - 0.13 * pull); p.lay('R', t1.add(t2.set(0, 0.0, -0.08)), dirOf(p, 0.1, 0.35, 0.9, K2), dirOf(p, 1, 0, 0.1, K3), 'cue', { el: 0.6 }); const g = this.g ?? (this.g = this.glass(C, p)); look(p, u.x, PL.bar.top + 0.15, -6.4); if (g) g.fill = clamp((T - 1.1) / 3.5) * 0.92; if (g) g.foam = 0.014 * clamp(g.fill); this.hold(p, g, C, T); if (T > 6.6) this.t = 0; if (T > 5.2 && c && g && T > 6.3) { g.fill = 0.0; } }
  else if (this.st === 'dry') { this.rag = true; P.lean = 0.02; const a = t * 5; const g = this.g ?? (this.g = this.glass(C, p)); if (g) g.fill = 0; this.hold(p, g, C, 9); put(p, 'R', [-0.02 + Math.sin(a) * 0.02, 1.2 + Math.cos(a) * 0.02, 0.34], [0.8, 0.2, 0.55], [0.4, -0.2, -0.9], 'fist', { el: 0.6 }); atStage(p); groove(p, 0.5); }
  else { this.rag = false; P.lean = 0.28; rest(p, 'L', onTable(1, 0.32, ty, 0.42)); rest(p, 'R', onTable(-1, 0.32, ty, 0.42)); if (c) { (p.eye ??= new V3()).copy(c.d.p.head.pos); p.watch(p.eye); P.hp += Math.max(0, Math.sin(t * 1.9)) ** 4 * 0.12; } }
  if (this.st !== 'pull' && this.st !== 'dry' && this.g) this.drop();
},
  glass(C, p) { const g = C.LQ.makeGlass('beer', 0.01); g.mode = 'folk'; g.owner = p.d; g.seen = true; g.foam = 0; return g; },
  hold(p, g, C, T) { if (!g) return; const F = DR.CU.fit('pint', 'left'), pull = this.st === 'pull'; if (pull) t1.set(p.pup.x - 0.06, PL.bar.top + 0.045, -6.415); else body(p, 0.09, 1.1, 0.33, t1); t2.set(pull ? 0.04 : 0, 1, pull ? -0.18 : 0).normalize(); dirOf(p, 0.7, -0.1, -0.7, K2).normalize(); DR.CU.turnFor(F, t2, K2, g.quat); g.pos.copy(t1); DR.CU.handFromGlass(F, g.pos, g.quat, K1, q1); const H = this.H ??= { p: new V3(), q: new Q() }; H.q.copy(q1); H.p.set(-0.012, -0.03, 0.125).applyQuaternion(q1).add(K1); p.pup.P.hand.L = { p: H.p, q: H.q, n: 'pint', el: 0.6 }; g.awake = true; },
  drop() { if (this.g) { CROWD.LQ.removeGlass(this.g); this.g = null; } }, left(p) { this.drop(); this.st = 'wipe'; this.t = 2; this.go = false; },
};

// ---- Tiny, on the door
const doorman = { pose(p, dt, C) { const u = p.pup, P = u.P, t = p.t % 46; p.stand({ spread: 0.17 }); const walk = t > 34 && t < 45; if (!p.go(walk ? 0.9 : 3.0, walk ? 2.0 : 3.35, dt, C, walk ? -2.6 : PI + 0.55, 0.7)) { look(p, -2, 1.5, -3); return; } groove(p, 0.4); atStage(p); if (Math.sin(p.t * 0.23) > 0.55) look(p, 4 + Math.sin(p.t * 0.4) * 4, 1.2, -2); if (p.t % 30 < 2.2) { look(p, PL.door.x, 1.5, 4); }
  // arms folded
  put(p, 'L', [-0.075, 1.2, 0.235], [-0.95, 0.12, -0.1], [0, 0.1, -1], 'flat', { el: 0.9, eb: -0.1 }); put(p, 'R', [0.06, 1.15, 0.285], [0.95, 0.2, -0.15], [0, 0, -1], 'flat', { el: 0.9, eb: -0.1 }); } };

// ---- couples: one in a booth, one dancing, one leaning on a high table
const palTalk = new Talk(['ray', 'dot'], { lively: 0.9 }), standTalk = new Talk(['cal', 'lou'], { lively: 1 });
// two old friends across a booth table
function pal(i) { const B = PL.booths[0], x = i ? B.x1 - 0.3 : B.x0 + 0.3, s0 = i ? -1 : 1; return { pose(p, dt) { const u = p.pup; u.x = x; u.z = 3.15 + i * 0.06; u.yaw = s0 * HP; p.sit(PL.seatH + 0.005, { lean: 0.14, knee: 0.3, out: 0.38 }); const ty = 0.752 / p.d.s, S = i ? 'L' : 'R', O = i ? 'R' : 'L', g = O === 'L' ? 1 : -1; if (!p.drink) p.drink = new Drink(p, i ? 'rum' : 'beer', { side: S, at: [x + s0 * 0.5, 0.753, u.z + (i ? -1 : 1) * s0 * (i ? 0.16 : 0.16)], every: 12 }); if (clapping(p, dt)) return; palTalk.tick(p, dt); groove(p, 0.35); palTalk.hand(p, O, onTable(g, 0.14, ty, 0.36), dt); if (p.drink.k < 1) rest(p, S, onTable(-g, 0.24, ty, 0.38)); } }; }
const boothTalk = new Talk(['beau', 'belle'], { lively: 0.5 }), highTalk = new Talk(['hank', 'june'], { lively: 0.9 });
const BT = PL.booths[2];
const booth = { beau: { pose(p, dt) {
  const u = p.pup; u.x = BT.x0 + 0.3; u.z = 3.47; u.yaw = HP; p.sit(PL.seatH + 0.005, { lean: -0.06, knee: 0.3, out: 0.40 }); const ty = 0.752 / p.d.s; if (!p.drink) p.drink = new Drink(p, 'beer', { side: 'R', at: [BT.x0 + 0.72, 0.753, 3.6], every: 15 }); const o = CROWD.by('belle'); u.P.side = -0.05;
  if (o?.on) { const S = o.d.p.lSh.pos; t1.set(S.x - 0.075, S.y + 0.035, S.z - 0.03); p.lay('L', t1, K2.set(0.55, -0.6, -0.3), K3.set(0.2, -0.35, 1), 'relax', { el: 1, eu: 0.9, eb: 0.9 }); } else rest(p, 'L', onThigh(p, 1)); if (!boothTalk.tick(p, dt) && Math.sin(p.t * 0.2) > 0.2) atStage(p); rest(p, 'R', onTable(-1, 0.2, ty, 0.38)); } },
  belle: { pose(p, dt) { const u = p.pup; u.x = BT.x0 + 0.3; u.z = 2.98; u.yaw = HP - 0.2; p.sit(PL.seatH + 0.005, { lean: -0.03, knee: 0.1, out: 0.40, fx: 0.09 }); u.P.side = 0.13; const ty = 0.752 / p.d.s; if (!p.drink) p.drink = new Drink(p, 'rum', { side: 'R', at: [BT.x0 + 0.76, 0.753, 3.1], every: 13 }); if (!boothTalk.tick(p, dt) && Math.sin(p.t * 0.2) > 0.2) atStage(p); u.P.hy += 0.1; rest(p, 'R', onTable(-1, 0.16, ty, 0.4)); boothTalk.hand(p, 'L', onTable(1, 0.1, ty, 0.36), dt); } } };
// the dancers: close and slow for the slow one, loose hands and a two-step for the rest, and a clap in between
const DN = { x: -4.9, z: -4.15, a: 0.6, c: 1 };
function dancer(f) { return { pose(p, dt) {
  const u = p.pup, P = u.P, on = BAND.playing(), slow = on && SET.song?.bpm < 70, o = CROWD.by(f ? 'dancer1' : 'dancer2'); if (!f) { DN.c = lerp(DN.c, slow ? 0 : on ? 1 : 2, Math.min(1, dt * 1.1)); if (on) DN.a += dt * (slow ? 0.16 : 0.1 + 0.25 * Math.max(0, Math.sin(p.t * 0.3))); DN.x = -4.9 + Math.sin(p.t * 0.07) * 0.5; DN.z = -4.1 + Math.cos(p.t * 0.09) * 0.4; }
  const c = DN.c, b = SET.beat + SET.phase, sw = Math.sin(b * PI * (slow ? 0.5 : 1)), gap = clamp(c - 1), a = DN.a + (f ? PI : 0), r = lerp(lerp(0.165, 0.34, Math.min(1, c)), 0.4, gap), face = a + PI, st = Math.atan2(STAGE.x - u.x, STAGE.z - u.z); u.x = DN.x + Math.sin(a) * r + (f ? -1 : 1) * 0.0; u.z = DN.z + Math.cos(a) * r; u.yaw = face + wrapPi(st - face) * ease(gap); p.stand({ spread: 0.1 });
  const k = on ? 1 : 0; P.pel = [sw * 0.035 * (f ? -1 : 1) * k, 0.955 - 0.014 * Math.abs(Math.cos(b * PI)) * k, 0]; P.side = -sw * 0.05 * (f ? -1 : 1) * k; const lift = v => Math.max(0, v) * (slow ? 0.018 : 0.06) * k; P.foot.L = [0.1, 0.07 + lift(-sw * (f ? -1 : 1) * 1), 0.02]; P.foot.R = [-0.1, 0.07 + lift(sw * (f ? -1 : 1)), -0.02]; if (gap > 0.5) { atStage(p); clapping(p, dt); return; } if (!o?.on) { atStage(p); return; }
  const T = o.d.p, me = p.d.p; if (c < 0.5) {   // holding each other
    if (f) { P.hy -= 0.75; P.hp += 0.05; P.lean += 0.05; p.watch(null); for (const [S, s] of [['L', 1], ['R', -1]]) { t1.copy(T.lSh.pos).add(T.rSh.pos).multiplyScalar(0.5).add(dirOf(o, -s * 0.085, 0.1 + (s > 0 ? 0.012 : 0), -0.075, t2)); p.lay(S, t1, dirOf(p, -s * 0.8, -0.1, 0.5, K2), dirOf(p, -s * 0.35, -0.25, -0.9, K3), 'relax', { el: 1.3, eu: 0.55, eb: -0.3 }); } } else { P.hy += 0.5; P.hp += 0.22; p.watch(null); for (const [S, s] of [['L', 1], ['R', -1]]) { t1.copy(T.pelvis.pos).lerp(T.chest.pos, S === 'L' ? 0.62 : 0.4).addScaledVector(dirOf(o, 0, 0, 1, t2), -0.15).add(dirOf(o, -s * 0.1, 0, 0, t2)); p.lay(S, t1, dirOf(p, -s * 0.95, -0.1, 0.3, K2), dirOf(p, 0, 0, -1, K3), 'flat', { el: 0.75 }); } }
  } else { (p.eye ??= new V3()).copy(T.head.pos); p.watch(p.eye); const pump = 0.035 * Math.sin(b * TAU), s0 = f ? 1 : -1; for (const [S, s] of [['L', 1], ['R', -1]]) { const side = f ? -s : s; t1.set(DN.x, 1.12 + pump * side, DN.z).add(dirOf(p, s * 0.27, 0, 0, t2)); t1.addScaledVector(dirOf(p, 0, 0, 1, t2), -0.065); p.lay(S, t1, dirOf(p, -s * 0.15, f ? 0.15 : 0.0, 1, K2), dirOf(p, -s * 0.2, f ? -1 : 1, 0, K3), 'relax', { el: 0.6 }); } }
} }; }
function leaner(i, n = 1, talk = highTalk) { const [hx, hz] = PL.high[n], s0 = i ? 1 : -1; return { pose(p, dt) { const u = p.pup, P = u.P; u.x = hx + s0 * 0.5; u.z = hz + 0.22; u.yaw = -s0 * 1.75 + (i ? 0.35 : -0.35) + PI * 0; p.stand(); P.lean = 0.1; const ty = PL.highTop / p.d.s; if (!p.drink) p.drink = new Drink(p, i ? 'vodka' : 'beer', { side: i ? 'L' : 'R', at: [hx + s0 * 0.17, PL.highTop + 0.001, hz + (i ? -0.02 : 0.02)], every: 11 }); if (clapping(p, dt)) return; if (!talk.tick(p, dt) && Math.sin(p.t * 0.17 + 1) > 0) atStage(p); groove(p, 0.6); const S = p.drink.S, O = S === 'L' ? 'R' : 'L', s = O === 'L' ? 1 : -1; talk.hand(p, O, { b: [s * 0.17, 0.97, 0.14], f: [-s * 0.5, -0.3, 0.8], n: [-s * 0.75, 0.1, -0.6], name: 'relax' }, dt); if (p.drink.k < 1) put(p, S, [-s * 0.17, ty + 0.03, 0.33], [s * 0.2, 0, 1], [0, -1, 0], 'flat', { el: 0.7 }); } }; }
// ---- two who came to hear the band
function fan(i) { const [x, z] = [[-2.75, -4.35], [-1.95, -3.85]][i]; return { pose(p, dt, C) { const u = p.pup, P = u.P; u.x = x; u.z = z; u.yaw = Math.atan2(STAGE.x + 0.8 - x, STAGE.z - z); p.stand({ spread: 0.15 }); const b = SET.beat + SET.phase, big = /solo|stops|end/.test(SET.sec) && BAND.playing(); if (!p.drink) p.drink = new Drink(p, i ? 'beer' : 'bottle', { side: 'R', held: [-0.17, 1.08, 0.3], every: 10 }); groove(p, 1); atStage(p); p.cheer = lerp(p.cheer ?? 0, big && i === 0 && SET.secT % 14 < 5 ? 1 : 0, Math.min(1, dt * 3)); if (clapping(p, dt)) return;
  if (p.cheer > 0.05) { const k = p.cheer; put(p, 'L', [lerp(0.25, 0.28, k), lerp(0.95, 1.85, k) + 0.04 * Math.sin(b * TAU) * k, 0.18], [0, 1, 0.2], [-0.3, 0, 1], 'fist', { el: 0.7, eu: 0.3 * k }); } else { const tap = Math.max(0, Math.cos(b * TAU)) * 0.02; put(p, 'L', [0.16, 0.9 + tap, 0.13], [-0.2, -0.9, 0.3], [-0.9, 0, -0.3], 'relax', { el: 0.5 }); } if (BAND.playing()) P.foot.L = [0.15, 0.07, 0.05 + 0.0 * b]; } }; }
// ---- out front: one with his head in an engine, one telling him what's wrong with it
const outTalk = new Talk(['wrench', 'smoke'], { lively: 1 });
const wrench = { pose(p, dt) { const [bx, bz] = PL.bikes[2], u = p.pup, P = u.P; u.x = bx + 0.63; u.z = bz + 0.02; u.yaw = -HP; p.stand(); p.seat = 0.3; const up = Math.sin(p.t * 0.16) > 0.75; P.pel = [0, 0.40, -0.1]; P.lean = 0.5; P.knee = 0.65; P.foot.L = [0.17, 0.07, 0.12]; P.foot.R = [-0.16, 0.1, -0.16]; if (up) outTalk.tick(p, dt); else { outTalk.ids[0] === p.id && outTalk.tick(p, dt); look(p, bx, 0.5, bz + 0.1); } const a = p.t * 2.2, w = up ? 0 : Math.sin(a) * 0.3; t1.set(bx + 0.21, 0.55, bz + 0.12); p.lay('R', K1.copy(t1).add(t2.set(0.07, 0.07 * Math.cos(w) - 0.05, 0.07 * Math.sin(w))), K2.set(-1, -0.15, w * 0.5), K3.set(0.1, Math.sin(w) - 0.4, -0.8), 'cue', { el: 0.5 }); p.lay('L', K1.set(bx + 0.27, 0.42, bz - 0.12), K2.set(-1, 0.1, 0.1), K3.set(0, 0.5, 0.8), 'relax', { el: 0.4 }); } };
const smoke = { pose(p, dt) { const u = p.pup; u.x = 0.42; u.z = 7.35; u.yaw = Math.atan2(PL.bikes[2][0] + 0.63 - u.x, PL.bikes[2][1] - u.z); p.stand({ spread: 0.14 }); if (!p.drink) p.drink = new Drink(p, 'bottle', { side: 'R', held: [-0.18, 1.06, 0.28], every: 9 }); outTalk.tick(p, dt); outTalk.hand(p, 'L', { b: [0.17, 0.96, 0.12], f: [-0.5, -0.35, 0.8], n: [-0.75, 0.1, -0.6], name: 'relax' }, dt); } };

// ================================================================ the list
const HR = { grey: 0x9a948a, dark: 0x1c1410, brown: 0x3c281a, sandy: 0x8a6a42, red: 0x7a3418, blonde: 0xc8a468, white: 0xd8d4cc, black: 0x100c0c };
export function folk() {
  // the table's business starts over
  Object.assign(POOL, { balls: [], turn: 0, ph: 'rack', t: 0, shot: null, hit: false, drop: null }); Object.assign(DT, { turn: 0, ph: 'up', t: 0, n: 0, darts: [], fly: null, inHand: null, thrown: false }); Object.assign(WR, { on: false, t: 0 }); barkeep.g = null; barkeep.go = false; barkeep.t = 3; WARY.clear();
  const out = BAND.cast(), go = (id, role, at, brain, opts, wear, exit, o = {}) => out.push({ role, at, female: !!opts.female, opts: { speed: 1, shoe: 1, ...opts }, dress(d, f) { const p = CROWD.add(d, f, { id, wear, brain, exit }); p.kind = o.kind ?? role; f.stay = !['fan2', 'cal', 'lou'].includes(id); f.partner = COUPLE[id] ?? null; if (o.tough) { d.bouncer = true; d.brave = 1; } } });
  const B = { kind: 'biker', tough: true }, ch = PL.chairs, st = PL.stools;
  go('hound1', 'biker', [ch[0].x, ch[0].z, ch[0].yaw], houndSeat(0), { skin: SKIN.ruddy, hair: HR.grey, hairStyle: 4, beard: 2, shirt: 0x1a1a1c, pants: 0x2a3444, scale: 1.05, muscle: 1.45, tough: 1.5, hp: 130 }, hound({ role: 'PRESIDENT', tag: 'DUTCH', cap: ['band', 0x1a1a1c] }), [1.6, -0.75], B);
  go('hound2', 'biker', [ch[1].x, ch[1].z, ch[1].yaw], houndSeat(1), { skin: SKIN.brown, hair: null, beard: 2, shirt: 0x6a6a68, pants: 0x18181a, scale: 1.08, muscle: 1.6, tough: 1.5, hp: 140 }, hound({ tag: 'MOOSE', base: '#16130f' }), [2.35, -2.6], B);
  go('hound3', 'biker', [ch[2].x, ch[2].z, ch[2].yaw], houndSeat(2), { skin: SKIN.tan, hair: HR.dark, hairStyle: 4, beard: 4, shirt: 0x7a1c18, pants: 0x27303c, scale: 1.0, muscle: 1.1, hp: 110 }, hound({ tag: 'SLIM', long: true, longCol: 0x2a2a2c }), [0.2, -3.6], B);
  go('pool1', 'biker', [4.05, -1.75, 1.15], poolPlayer(0), { skin: SKIN.fair, hair: HR.red, hairStyle: 1, beard: 2, shirt: 0xc8c0b0, pants: 0x2a3444, scale: 1.02, muscle: 1.35, tough: 1.4, hp: 120 }, hound({ tag: 'ROOK' }), null, B);
  go('pool2', 'biker', [7.75, 0.75, -2.2], poolPlayer(1), { skin: SKIN.olive, hair: HR.black, hairStyle: 2, female: true, shirt: 0x16161a, pants: 0x1a1a1e, scale: 0.98, hp: 105 }, hound({ tag: 'VIX', open: 0.4 }), null, B);
  go('wrench', 'biker', [0.03, 8.22, -HP], wrench, { skin: SKIN.tan, hair: HR.white, hairStyle: 0, beard: 2, shirt: 0x3a3c34, pants: 0x3a4658, scale: 1.0, muscle: 1.2, hp: 110 }, hound({ tag: 'PAPPY', role: 'ROAD CREW' }), [0.7, 8.6], B);
  go('smoke', 'biker', [0.42, 7.35, -0.4], smoke, { skin: SKIN.fair, hair: HR.sandy, hairStyle: 4, beard: 1, shirt: 0x202226, pants: 0x222c3a, scale: 1.03, muscle: 1.25, hp: 115 }, hound({ tag: 'DECK', role: 'PROSPECT', long: true, longCol: 0x1a1a1c, cap: ['band', 0x5a1410] }), null, B);
  go('marlene', 'bartender', [1.7, -6.86, 0], barkeep, { skin: SKIN.fair, hair: HR.red, hairStyle: 2, female: true, shirt: 0x1c1c20, pants: 0x27344a, scale: 0.98, shoe: 3 }, plain({ print: print(['LOW GEAR'], 'rgba(230,170,80,.85)') }), null);
  go('tiny', 'bouncer', [3.0, 3.35, PI + 0.55], doorman, { skin: SKIN.deep, hair: HR.black, hairStyle: 1, beard: 3, shirt: 0x141416, pants: 0x1a1a1e, scale: 1.16, muscle: 1.55, tough: 1.6, hp: 150 }, plain({ print: print(['LOW GEAR', 'DOOR'], 'rgba(230,220,200,.85)') }), null, { kind: 'door', tough: true });
  go('beau', 'local', [BT.x0 + 0.3, 3.47, HP], booth.beau, { skin: SKIN.tan, hair: HR.brown, hairStyle: 0, beard: 3, shirt: 0xb8b0a0, pants: 0x2c3a50, scale: 1.0, muscle: 1.05 }, jacket(0x3a4c64, '#33465e'), [BT.x0 + 0.9, 2.1]);
  go('belle', 'local', [BT.x0 + 0.3, 2.98, HP], booth.belle, { skin: SKIN.fair, hair: HR.blonde, hairStyle: 0, female: true, shirt: 0x8a2430, pants: 0x1c2230, scale: 0.96, shoe: 1 }, plain(), [BT.x0 + 0.3, 2.0]);
  go('dancer1', 'local', [-4.9, -3.9, 0], dancer(false), { skin: SKIN.brown, hair: HR.black, hairStyle: 1, beard: 3, shirt: 0xd8d0c0, pants: 0x2a3850, scale: 1.01, muscle: 1.1 }, flannel('#24344e', '#16202e', '#b8c4d0', { open: true }), null);
  go('dancer2', 'local', [-4.9, -4.4, PI], dancer(true), { skin: SKIN.olive, hair: HR.dark, hairStyle: 0, female: true, shirt: 0xc8a24a, pants: 0x2c3a50, scale: 0.95, shoe: 1 }, plain(), null);
  go('hank', 'local', [-6.0, 0.12, 1.4], leaner(0), { skin: SKIN.ruddy, hair: HR.sandy, hairStyle: 1, beard: 2, shirt: 0xa83a2a, pants: 0x3a3226, scale: 1.03, muscle: 1.2 }, flannel('#8a2a1c', '#2a1410', '#d8b870', { cap: ['trucker', 0xe0d8c4, 0x1c3a5a] }), null);
  go('june', 'local', [-5.0, 0.12, -1.4], leaner(1), { skin: SKIN.fair, hair: HR.brown, hairStyle: 1, female: true, shirt: 0x2c5a50, pants: 0x1c2028, scale: 0.97, shoe: 0 }, jacket(0x6a4426, '#5c3a20', { stitch: 'rgba(0,0,0,.4)' }), null);
  go('bar1', 'local', [st[1], PL.stoolZ, PI], stoolie(1, { talk: barTalk, side: 'L', turn: 0.0 }), { skin: SKIN.ruddy, hair: HR.white, hairStyle: 1, beard: 3, shirt: 0x5a6a50, pants: 0x3c3a34, scale: 0.98, muscle: 1.05 }, jacket(0x7a5a34, '#6a4c2a', { cap: ['plain', 0x3c4a34, 0x2c3826] }), [st[1], -4.7]);
  go('bar2', 'local', [st[2], PL.stoolZ, PI], stoolie(2, { talk: barTalk, side: 'R', roams: true }), { skin: SKIN.fair, hair: HR.brown, hairStyle: 2, beard: 1, shirt: 0x3a4a6a, pants: 0x2c3646, scale: 1.0, muscle: 1.0 }, flannel('#3a5a3c', '#1a2a1c', '#d0c890'), [st[2] + 0.3, -4.7]);
  go('bar3', 'local', [st[7], PL.stoolZ, PI], stoolie(7, { drink: 'rum', side: 'R', turn: 1.15 }), { skin: SKIN.deep, hair: HR.black, hairStyle: 1, female: true, shirt: 0x8a5a9a, pants: 0x23262e, scale: 0.97, shoe: 0 }, jacket(0x2a3a52, '#26364c'), [st[7], -4.7]);
  go('dart1', 'local', [6.1, 1.8, 1.2], dartPlayer(0), { skin: SKIN.tan, hair: HR.grey, hairStyle: 1, beard: 3, shirt: 0x8a8c88, pants: 0x3a4658, scale: 0.99, muscle: 1.05 }, plain({ print: print(['HOLLOW PINE', 'FEED & SEED'], 'rgba(40,70,40,.85)'), cap: ['trucker', 0xd8a028, 0x2a2a2c] }), null);
  go('dart2', 'local', [5.9, 1.9, 1.2], dartPlayer(1), { skin: SKIN.brown, hair: HR.black, hairStyle: 1, beard: 1, shirt: 0x2a3a52, pants: 0x4a3e2c, scale: 1.04, muscle: 1.25 }, flannel('#c08a2c', '#4a2c10', '#f0e0b0', { open: true }), null);
  go('fan1', 'local', [-2.75, -4.35, 3.6], fan(0), { skin: SKIN.fair, hair: HR.sandy, hairStyle: 4, beard: 2, shirt: 0x1a1a1c, pants: 0x2c3a50, scale: 1.0, muscle: 1.1 }, plain({ print: print(['LUGNUT', 'REVIVAL'], 'rgba(220,90,40,.9)') }), null);
  go('fan2', 'local', [-1.95, -3.85, 3.7], fan(1), { skin: SKIN.olive, hair: HR.dark, hairStyle: 2, female: true, shirt: 0xb8b4a8, pants: 0x2a3448, scale: 0.95, shoe: 2 }, jacket(0x3c5470, '#385070'), null);
  const B0 = PL.booths[0], H0 = PL.high[0];
  go('ray', 'local', [B0.x0 + 0.3, 3.15, HP], pal(0), { skin: SKIN.deep, hair: HR.grey, hairStyle: 1, beard: 3, shirt: 0x4a4238, pants: 0x2a2c30, scale: 1.0, muscle: 1.1 }, jacket(0x4a5238, '#414a30', { cap: ['plain', 0x2a2c30, 0x202226] }), [B0.x0 + 0.5, 2.1]);
  go('dot', 'local', [B0.x1 - 0.3, 3.21, -HP], pal(1), { skin: SKIN.ruddy, hair: HR.white, hairStyle: 1, female: true, shirt: 0x7a3a4a, pants: 0x2c3040, scale: 0.94, shoe: 2 }, flannel('#5a6a8a', '#2a3448', '#e0dccc', { open: true }), [B0.x1 - 0.5, 2.1]);
  go('cal', 'local', [H0[0] - 0.5, H0[1] + 0.22, 1.4], leaner(0, 0, standTalk), { skin: SKIN.olive, hair: HR.black, hairStyle: 2, beard: 2, shirt: 0xc87a2c, pants: 0x3a4252, scale: 1.02, muscle: 1.3 }, plain({ print: print(['COUNTY', 'ROAD CREW'], 'rgba(40,30,20,.8)'), cap: ['trucker', 0xc8c0b0, 0x6a2418] }), null);
  go('lou', 'local', [H0[0] + 0.5, H0[1] + 0.22, -1.4], leaner(1, 0, standTalk), { skin: SKIN.tan, hair: HR.red, hairStyle: 4, beard: 2, shirt: 0xa8a498, pants: 0x2a3448, scale: 1.04, muscle: 1.15 }, flannel('#2c5a5a', '#14282a', '#d8c8a0', { open: true }), null);
  go('earl', 'local', [st[4], PL.stoolZ, PI], stoolie(4, { drink: 'rum', side: 'R', turn: -0.9 }), { skin: SKIN.fair, hair: HR.white, hairStyle: 4, beard: 2, shirt: 0x3a3a3c, pants: 0x3a3630, scale: 0.97, muscle: 1.0 }, jacket(0x3a2c20, '#33261b', { stitch: 'rgba(0,0,0,.4)' }), [st[4], -4.7]);
  return out;
}

// ================================================================ when it goes wrong
// The room notices in its own time: the near ones first, then the rest. Most make for a door, some get down behind something.
const COUPLE = { beau: 'belle', belle: 'beau', dancer1: 'dancer2', dancer2: 'dancer1', hank: 'june', june: 'hank' };
// you've been making eyes at somebody who's here with somebody: the somebody sees it
function jealous() { for (const p of CROWD.list) { const q = p.f.chm; if (!p.f.partner) continue; if (!q || q.lv >= 0) { p.noN = 0; continue; } if (q.no > (p.noN ?? 0)) { p.noN = q.no; const o = CROWD.by(p.f.partner); if (o?.on && o.f.state === 'calm') { o.stareT = 5 + 2 * q.no; p.noD = { o, t: 0.7 }; } } } }
const WARY = new Map(), DOORS = [[[1.9, 5.2], [3.5, 10.5]], [[-1.4, -9.8], [-1.4, -14.2]], [[-13.7, -0.65], [-14.6, -3]]], HIDE = [[7.9, -1.6], [8.2, 1.4], [-7.5, 1.9], [4.2, 1.0], [7.9, -7.6], [1.0, -7.4], [-9.6, -3.2], [-8.6, -0.6]];
let heat = 0;
function panic(dt) {
  const C = CROWD, L = C.list; heat = Math.max(0, heat - dt); let src = null;
  for (const p of L) { const d = p.d, f = p.f; if (p.seenHit !== true && (!d.alive || f.struck || f.fighting || d.state === 'down' && f.fear > 0.6 || f.fear > 0.85)) { p.seenHit = true; src = d.p.chest.pos; heat = 8; } else if (p.seenHit && f.state === 'calm' && d.alive && f.fear < 0.1) p.seenHit = false; }
  if (src) for (const p of L) { if (!p.d.alive || p.f.state !== 'calm' || WARY.has(p)) continue; const q = p.d.p.chest.pos, r = Math.hypot(q.x - src.x, q.z - src.z), wall = C.between(q, src, 2.2); if (wall && r > 9) continue; WARY.set(p, { t: 0.12 + r * 0.07 + R() * 0.55 + (wall ? 1.6 : 0), x: src.x, z: src.z, r }); }
  for (const [p, w] of WARY) if ((w.t -= dt) <= 0) { WARY.delete(p); if (!p.d.alive) continue; p.f.fear = Math.max(p.f.fear, 0.8 + R() * 0.3); p.f.src = { x: w.x, z: w.z }; }
  for (const p of L) {
    const f = p.f, d = p.d; if (!d.alive || f.state !== 'flee' || f.fighting) { if (p.run && f.state === 'calm') p.run = null; continue; } const me = d.p.pelvis.pos;
    if (!p.run) { const h = C.head, inside = Math.abs(me.x) < 9 && me.z < 4; let path = null; if (R() < 0.72 || !inside) { let bs = 1e9; if (inside) for (const D of DOORS) { const a = C.navPath(me.x, me.z, D[0][0], D[0][1]); if (!a) continue; let len = 0, q = me, nr = 9; for (const v of a) { len += Math.hypot(v.x - q.x, v.z - q.z); nr = Math.min(nr, Math.hypot(v.x - h.x, v.z - h.z)); q = v; } const sc = len + (nr < 2 ? 14 : 0) + R() * 5; if (sc < bs) { bs = sc; path = [...a.map(v => [v.x, v.z]), D[1]]; } } } else { const s = HIDE.map(q => [q, Math.hypot(q[0] - me.x, q[1] - me.z) - Math.hypot(q[0] - h.x, q[1] - h.z) * 0.7]).sort((a, b) => a[1] - b[1])[Math.floor(R() * 2)][0], a = C.navPath(me.x, me.z, s[0], s[1]); if (a) path = a.map(v => [v.x, v.z]); p.low2 = true; } p.run = { path: path ?? [], i: 0, t: 0 }; }
    const r = p.run; r.t += dt; while (r.i < r.path.length && Math.hypot(r.path[r.i][0] - me.x, r.path[r.i][1] - me.z) < 0.85) { r.i++; r.t = 0; } if (r.i < r.path.length && r.t < 6) { f.to = { x: r.path[r.i][0], z: r.path[r.i][1] }; f.st = Math.min(f.st ?? 0, 1); } else if (r.path.length && !r.end) { r.end = true; f.to = null; f.state = 'hide'; f.home = { x: me.x, z: me.z, yaw: d.yaw }; }
  }
}

// ================================================================ the words, for Atlas to record
export const LINES = [
  ['bar_marlene_hello', 'Marlene, behind the bar', 'you walk up to the bar', "What're you drinking, hon?"],
  ['bar_marlene_beer', 'Marlene', 'putting a beer down', "There you go. Don't spill it on the band."],
  ['bar_marlene_last', 'Marlene', 'before the slow song', "Find somebody to hold on to, this one's slow."],
  ['bar_marlene_stop', 'Marlene', 'the trouble starts', 'Hey! Hey! Take it outside!'],
  ['bar_marlene_down', 'Marlene', 'weapons out', 'Everybody get down!'],
  ['bar_tiny_hello', 'Tiny, on the door', 'you come in', 'Evening. Keep it friendly.'],
  ['bar_tiny_warn', 'Tiny', 'you start pushing people', "That's your one. There isn't a two."],
  ['bar_tiny_go', 'Tiny', 'coming for you', 'All right, out. Now.'],
  ['bar_dutch_look', 'Dutch, biker, about sixty', 'you stand by their table', 'You lost, friend?'],
  ['bar_dutch_story', 'Dutch', 'telling a story', "So I says to him, that ain't my bike, that ain't my wife, and that sure ain't my dog."],
  ['bar_moose_win', 'Moose, biker, huge', 'he wins the arm wrestle', "Ha! That's another round you owe me."],
  ['bar_rook_shot', 'Rook, biker at the pool table', 'a good shot', 'Right in the pocket. Look at that.'],
  ['bar_vix_miss', 'Vix, biker at the pool table', 'he misses', 'You want to borrow my glasses?'],
  ['bar_hound_fight1', 'any Hound', 'you hit one of them', 'Wrong table, pal!'],
  ['bar_hound_fight2', 'any Hound', 'the fight starts', 'Get him! Get him!'],
  ['bar_hound_fight3', 'any Hound', 'one of theirs goes down', 'He just killed Slim! Block the door!'],
  ['bar_pappy_bike', 'Pappy, outside, in his seventies', 'you go near the bikes', "Don't even breathe on the paint."],
  ['bar_earl_regular', 'old regular at the bar', 'any time', "I been sitting on this stool since before you was born."],
  ['bar_dart_bull', 'darts player', 'he hits the middle', 'Bullseye! Pay up!'],
  ['bar_crowd_whoo1', 'man in the crowd', 'a song ends', 'Wooo! Yeah!'],
  ['bar_crowd_whoo2', 'woman in the crowd', 'a song ends', 'Yeah! One more!'],
  ['bar_crowd_solo', 'man in the crowd', 'the guitar solo', "Play it! Come on, play it!"],
  ['bar_crowd_scream1', 'woman in the crowd', 'it turns violent', 'Oh my God! (a scream)'],
  ['bar_crowd_scream2', 'man in the crowd', 'running for the door', 'Go, go, get out!'],
  ['bar_band_intro', 'lead guitarist, at the mic', 'before the first song', "Evening. We're Lugnut Revival. This one's called Gravel Lot."],
  ['bar_band_slow', 'lead guitarist', 'before Last Call', "We're gonna slow it down. This is Last Call."],
  ['bar_band_fast', 'lead guitarist', 'before Kickstand', 'This one is for the Hounds. Kickstand!'],
  ['bar_band_stop', 'drummer', 'the fight reaches the stage', 'Hey, hey! Not the drums!'],
];

// ================================================================
export function attach(io, map) { CROWD.attach(io, map, { LQ: DR.LQ, drop: DR.drop, give: DR.give }); CROWD.smashBottle = d => SND.sound('clink', d.pos, 0.8); POOL.mesh = POOL.cues = DT.mesh = null; }
export function clean() { for (const p of CROWD.list) { p.gone = true; p.look?.dispose(); } CROWD.list = []; }
export function frame(t, dt) { if (!CROWD.list.length) return; dt = Math.min(dt, 0.05); CROWD.frame(dt); jealous(); for (const p of CROWD.list) if (p.noD && (p.noD.t -= dt) <= 0) { const o = p.noD.o; p.noD = null; if (o.on && !o.d.gest) o.d.gest = { k: 'no', t: 0, dur: 1.9 }; } panic(dt); poolDraw(dt); dartDraw(dt); }
Object.assign(_T, { POOL, DT, WR, DN, CU2, WARY });   // (for tests)
