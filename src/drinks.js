// Drinks in the club: who's holding one and how, sipping it, your own glass, getting drunk and being sick.
// The glasses and what's in them are liquid.js; the hands closed on them are cuphand.js; money is wallet.js.
import * as THREE from '../vendor/three.module.js';
import * as LQ from './liquid.js?v=66';
import * as CU from './cuphand.js?v=66';
import * as WA from './wallet.js?v=66';
import * as CH from './charm.js?v=66';
import * as SND from './barsfx.js?v=66';

const { GLASS, DRINK } = LQ;
const V3 = THREE.Vector3, Q = THREE.Quaternion, PI = Math.PI, UP = new V3(0, 1, 0);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let C = null;
// A map turns all this on by having `drinks` in its definition: { menu, bars, cash, ... } (see wallet.js for the bars);
// drinks: {} alone is enough for people with glasses in their hands, and for you to pick one up.
export const on = () => !!C?.map()?.drinks;
export const conf = () => C?.map()?.drinks ?? null;

// ================================================================ people with a glass
// d.cup: { g, k (0..1 how far the arm has taken it up), B foot of the glass, U its line, e the way the forearm comes from
// (all in the world: where they want it), sip: { t, ... } | null, T: where that puts the joints (body space) }
const t1 = new V3(), t2 = new V3(), t3 = new V3(), t4 = new V3(), t5 = new V3(), q1 = new Q(), q2 = new Q(), q3 = new Q(), hp = new V3(), hq = new Q();
const toWorld = (d, x, y, z, out) => { const s = d.s, c = Math.cos(d.yaw), n = Math.sin(d.yaw); x *= s; z *= s; return out.set(d.root.x + x * c + z * n, y * s + (d.base ?? 0), d.root.z - x * n + z * c); };
const dirWorld = (d, x, y, z, out) => { const c = Math.cos(d.yaw), n = Math.sin(d.yaw); return out.set(x * c + z * n, y, -x * n + z * c); };
const toBody = (d, p, o) => { const dx = p.x - d.root.x, dz = p.z - d.root.z, c = Math.cos(d.yaw), n = Math.sin(d.yaw), s = d.s; o[0] = (dx * c - dz * n) / s; o[1] = (p.y - (d.base ?? 0)) / s; o[2] = (dx * n + dz * c) / s; return o; };
// what people drink, and how much of it's left when you meet them
const ORDERS = ['beer', 'beer', 'beer', 'gin', 'gin', 'rum', 'rum', 'vodka', 'shot', 'water', 'yerba', 'energy'];
const pick = a => a[Math.floor(Math.random() * a.length)];
export const wants = o => /patron|chatter|rail/.test(o.role) ? Math.random() < (o.role === 'patron' ? 0.95 : 0.6) : o.role === 'sitter' ? (o.sit === 'sitdrink' || Math.random() < 0.35) : o.role === 'dancer' && Math.random() < 0.12;

export function give(d, kind = pick(conf()?.orders ?? ORDERS), fill = 0.35 + Math.random() * 0.55, old = null) {
  if (!d?.folk || d.folk.glass || !d.bone.rForearm?.extra || d.bone.rForearm.severed) return null;
  const g = old ?? LQ.makeGlass(kind, fill); g.mode = 'folk'; g.owner = d;
  d.cup = { g, k: 0, sip: null, next: 2 + Math.random() * 9, rest: null, B: new V3(), U: new V3(0, 1, 0), e: new V3(1, 0, 0), T: { rHand: [0, 0, 0], rElbow: [0, 0, 0], head: [0, 0, 0] }, hk: 0, had: 0, ext: d.bone.rForearm.extra, geo: d.bone.rForearm.extra.geometry, py: d.bone.rForearm.extra.position.y, sc: d.bone.rForearm.extra.scale.x, seed: Math.random() * 100, off: new V3(), fix: new V3(), fresh: true };
  d.folk.glass = g;
  aim(d, 0.016); d.cup.lift = 0;
  return g;
}
function handBack(d) {   // the hand goes back to how it was
  const c = d.cup, m = c?.ext; if (!m) return;
  if (m.geometry === c.hg) m.geometry = c.geo; m.position.set(0, c.py, 0); m.quaternion.identity(); m.scale.setScalar(c.sc);
}
// let go of it: how 'drop' (it falls), 'put' (stood down where the hand is)
function dropCup(d, how = 'drop') {
  const c = d.cup, g = d.folk?.glass; if (!c) { if (d.folk) d.folk.glass = null; return null; }
  handBack(d); d.cup = null; if (d.folk) d.folk.glass = null; if (d.mood === 'sip') d.mood = null;
  if (!g || g.gone) return null;
  g.owner = null; g.mouth = false;
  if (how === 'put') { const y = LQ.under(t1.copy(g.pos).setY(g.pos.y + 0.05), 0.06); g.mode = y > g.pos.y - 0.12 ? 'rest' : 'free'; if (g.mode === 'rest') { g.pos.y = y; stand(g); g.t = 0; } else g.vel.set(0, 0, 0); }
  else LQ.release(g, t1.subVectors(d.p.rHand.pos, d.p.rHand.prev).multiplyScalar(60).clampLength(0, 2.5));
  return g;
}
const stand = g => { t2.set(0, 1, 0).applyQuaternion(g.quat); g.quat.premultiply(q1.setFromUnitVectors(t2, UP)); };
// two bones from a to b, bent toward `bend`: where the elbow goes
function elbow(a, b, L1, L2, bend, out) {
  t4.subVectors(b, a); const D = clamp(t4.length(), 0.05, L1 + L2 - 0.004); t4.normalize();
  const x = (L1 * L1 - L2 * L2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, L1 * L1 - x * x));
  t5.copy(bend).addScaledVector(t4, -bend.dot(t4)).normalize();
  return out.copy(a).addScaledVector(t4, x).addScaledVector(t5, h);
}
// where the lips are, and which way they face
const MOUTH = [0, -0.0655, 0.0995];
export function mouthOf(d, out, fwd) { const m = d.headMesh; out.set(MOUTH[0], MOUTH[1], MOUTH[2]).multiplyScalar(d.s).applyQuaternion(m.quaternion).add(m.position); fwd?.set(0, 0, 1).applyQuaternion(m.quaternion); return out; }

// a sip from start to finish, in seconds: up, lips to the rim, over it goes, swallow, down
const SIP = { up: 0.75, kiss: 0.95, tip: 1.35, end: 2.5, gulp: 2.75, down: 3.6 };
export function sip(d, big = 1) { const c = d.cup; if (!c || c.sip || c.g.fill < 0.02) return false; c.sip = { t: 0, take: Math.min(c.g.fill, (c.g.type === 'shot' ? 1 : 0.10 + Math.random() * 0.08) * big), from: c.g.fill, gulp: 0 }; c.sip.end = SIP.end + (c.g.type === 'shot' ? 0.1 : Math.random() * 0.5); return true; }
const fw = new V3(), mo = new V3(), rgt = new V3(), B1 = new V3(), U1 = new V3(), e1 = new V3(), B2 = new V3(), U2 = new V3(), e2 = new V3(), W = new V3(), El = new V3(), Sh = new V3(), bend = new V3();
// something to stand it on in front of them, as near the edge as it'll stand: looked for only when they've moved
const BX = [0.17, 0.10, 0.24, 0.03, 0.30];
function bar(d, c) {
  if (c.lx != null && Math.hypot(d.root.x - c.lx, d.root.z - c.lz) < 0.06 && Math.abs(d.yaw - c.ly) < 0.12) return;
  c.lx = d.root.x; c.lz = d.root.z; c.ly = d.yaw; c.at = null; const b = d.base ?? 0;
  for (const x of BX) for (let q = 0.34; q < 0.50; q += 0.03) { const a = LQ.under(toWorld(d, x, 1.32, q - 0.05, t1)), top = LQ.under(toWorld(d, x, 1.32, q + 0.04, t1)); if (top > b + 0.85 && top < b + 1.25 && Math.abs(a - top) < 0.01) { c.at = top; c.atZ = q; c.atX = x; return; } }
}
// where they'd like the glass just now
function aim(d, dt) {
  const c = d.cup, g = c.g, T = GLASS[g.type], F = CU.fit(g.type, 'left'), s = d.s, P = d.p, pose = d.pose, tm = d.time + c.seed;
  dirWorld(d, 1, 0, 0, rgt);
  // at rest: in front of the chest, on the bar, over the rail, on the knee
  let x = 0.15, y = 1.10, z = 0.34, ex = 0.5, ey = -0.1, ez = -0.86; c.surf = null;
  if (d.seated) { x = 0.17; y = 0.655; z = 0.30; ex = 0.42; ez = -0.9; ey = 0.12; }
  else if (c.toast > 0) { x = 0.14; y = 1.44; z = 0.40; ex = 0.35; ey = -0.5; ez = -0.8; }
  else if (pose === 'lean' || pose === 'order') { x = 0.17; ex = 0.42; ey = 0.12; bar(d, c); if (c.at != null) { c.surf = c.at; z = c.atZ; x = c.atX; } else { ex = 0.5; ey = -0.1; if (pose === 'lean') d.pose = 'drink'; } }
  else if (pose === 'rail') { x = 0.13; y = 1.12; z = 0.56; ex = 0.25; ez = -0.95; ey = -0.05; }
  else if (pose === 'couple' || pose === 'kiss') { x = 0.36; y = 1.08; z = 0.16; ex = 0.0; ez = -1; }
  else if (d.moveAmt > 0.3) { x = 0.17; y = 1.07 + Math.sin(d.phase * 2) * 0.008; z = 0.31; }
  else if (d.folk.role === 'dancer') { x = 0.20; y = 1.22; z = 0.30; ey = -0.35; }
  else { x += Math.sin(tm * 0.5) * 0.012; y += Math.sin(tm * 0.7) * 0.012; if (pose === 'chat' || pose === 'flirt') { y += 0.03 + 0.02 * Math.sin(tm * 2.1); z += 0.015 * Math.sin(tm * 1.7); } }
  toWorld(d, x, y ?? 0, z, B1); if (c.surf != null) B1.y = c.surf + 0.0005;
  if (c.to) { c.toK = Math.min(1, (c.toK ?? 0) + dt * 1.6); const q = ss(0, 1, c.toK); B1.lerp(c.to, q); B1.y += Math.sin(q * PI) * 0.06; }   // (handing it over)
  dirWorld(d, ex, ey, ez, e1).normalize(); U1.set(0, 1, 0);
  if (c.surf == null && !d.seated) { U1.addScaledVector(rgt, Math.sin(tm * 0.9) * 0.03); dirWorld(d, 0, 0, 1, t1); U1.addScaledVector(t1, Math.sin(tm * 0.63) * 0.03 + (d.moveAmt > 0.3 ? 0.04 * Math.sin(d.phase) : 0)).normalize(); }
  let k = 0, tip = 0;
  if (c.sip) {
    const q = c.sip; k = ss(0.05, SIP.up, q.t) * (1 - ss(q.end + 0.3, SIP.down + q.end - SIP.end, q.t)); tip = ss(SIP.kiss, SIP.tip, q.t) * (1 - ss(q.end, q.end + 0.3, q.t)); c.tip = tip;
    mouthOf(d, mo, fw); mo.addScaledVector(fw, 0.002);
    // far enough over for what's left to reach the lip, and a touch more while they swallow
    const a = 0.20 + (clamp(LQ.pourAngle(g.type, g.fill) + 0.05, 0.3, 1.22) - 0.20) * tip;
    t1.set(fw.x, 0, fw.z).normalize(); U2.copy(UP).multiplyScalar(Math.cos(a)).addScaledVector(t1, -Math.sin(a));
    t2.copy(t1).negate().addScaledVector(U2, t1.dot(U2)).normalize();   // across the rim, to the side that's at the lips
    B2.copy(mo).addScaledVector(U2, -T.h + 0.003).addScaledVector(t2, -(T.r1 - 0.004));
    e2.copy(rgt).multiplyScalar(0.80).addScaledVector(t1, 0.10).addScaledVector(UP, -0.55).normalize();
    // (swung up in an arc, out in front of them, not through the chin)
    B1.lerp(B2, k); const arc = Math.sin(k * PI) * 0.06; B1.addScaledVector(t1, arc); U1.lerp(U2, k).normalize(); e1.lerp(e2, k).normalize();
  }
  c.mk = k;
  // the hand on it, the wrist, and the elbow that goes with them
  CU.turnFor(F, U1, e1, q3); CU.handFromGlass(F, B1, q3, hp, hq); W.copy(CU.WRISTS.left).applyQuaternion(hq).add(hp).addScaledVector(e1, c.gap ?? 0).add(c.fix);
  Sh.copy(P.rSh.pos); const L1 = P.rSh.pos.distanceTo(P.rElbow.pos), L2 = P.rElbow.pos.distanceTo(P.rHand.pos);
  bend.copy(UP).multiplyScalar(k > 0.5 ? -0.75 : -1).addScaledVector(rgt, 0.45 + 0.35 * k); dirWorld(d, 0, 0, -1, t1); bend.addScaledVector(t1, 0.35 * (1 - k));
  t1.subVectors(W, Sh); const D = t1.length(), mx = 0.552 * s * 0.985; if (D > mx) W.copy(Sh).addScaledVector(t1, mx / D);
  elbow(Sh, W, clamp(L1, 0.24, 0.34), clamp(L2, 0.22, 0.32), bend, El);
  toBody(d, W, c.T.rHand); toBody(d, El, c.T.rElbow);
  c.B.copy(B1); c.U.copy(U1); c.e.copy(e1); c.qt ??= new Q(); c.qt.copy(q3);
}
// an arm caught behind their own back (a quick turn can do it) comes round the outside to the front again
const uH = [0, 0, 0];
function untangle(d, dt) {
  const c = d.cup, H = d.p.rHand, T = c.T.rHand;
  if (c.round == null) {
    toBody(d, H.pos, uH); c.stuck = d.state === 'stand' && c.k > 0.95 && uH[2] < T[2] - 0.16 && uH[2] < 0.04 ? (c.stuck ?? 0) + dt : 0;
    if (c.stuck < 0.35) return; c.round = 0; c.r0 = [uH[0], uH[1], uH[2]]; c.stuck = 0;
  }
  const q = c.round = Math.min(1, c.round + dt * 2.6), k = ss(0, 1, q), a = (1 - k) * (1 - k), b = 2 * k * (1 - k), e = k * k, r = c.r0;
  const put = (p, x, y, z) => { toWorld(d, x, y, z, t1); p.prev.add(t2.subVectors(t1, p.pos)); p.pos.copy(t1); p.prev.lerp(p.pos, 0.5); };
  put(H, r[0] * a + 0.62 * b + T[0] * e, r[1] * a + 1.2 * b + T[1] * e, r[2] * a + 0.02 * b + T[2] * e);
  const E = c.T.rElbow; toBody(d, d.p.rElbow.pos, uH); put(d.p.rElbow, lerp(uH[0], E[0], 0.2), lerp(uH[1], E[1], 0.2), lerp(uH[2], E[2], 0.2));
  if (q >= 1) c.round = null;
}
// what ragdoll.js asks while it's holding them up: where this joint wants to be (body space), or null
const HT = [0, 0, 0], GP = [0, 0, 0], gw = new V3(), gsh = new V3(), gel = new V3();
function set(x, y, z, o, k) { HT[0] = lerp(o[0], x, k); HT[1] = lerp(o[1], y, k); HT[2] = lerp(o[2], z, k); return HT; }
// an arm to a place in the world (side 1: the right)
function armTo(n, d, p, o, k, side) {
  const S = side > 0 ? 'r' : 'l'; if (n !== S + 'Hand' && n !== S + 'Elbow') return null;
  gsh.copy(d.p[S + 'Sh'].pos); gw.copy(p); t1.subVectors(gw, gsh); const D = t1.length(), mx = 0.545 * d.s; if (D > mx) gw.copy(gsh).addScaledVector(t1, mx / D);
  if (n === S + 'Hand') { toBody(d, gw, GP); return set(GP[0], GP[1], GP[2], o, k); }
  dirWorld(d, side * 0.5, -0.85, -0.3, bend); elbow(gsh, gw, 0.29 * d.s, 0.27 * d.s, bend, gel); toBody(d, gel, GP); return set(GP[0], GP[1], GP[2], o, k);
}
const G2 = new V3();
// small things people do with their hands, heads and bodies: d.gest = { k, t, dur, p }
function gestPose(n, d, o) {
  const q = d.gest, t = q.t, k = ss(0, 0.25, t) * (1 - ss(q.dur - 0.3, q.dur, t)), L = n[0] === 'l', cup = !!d.cup;
  switch (q.k) {
    case 'no': if (n === 'lHand') return set(-0.19 + Math.sin(t * 7) * 0.035, 1.30, 0.33, o, k); if (n === 'lElbow') return set(-0.31, 1.09, 0.13, o, k); if (!cup && n === 'rHand') return set(0.19 - Math.sin(t * 7) * 0.035, 1.30, 0.33, o, k); if (!cup && n === 'rElbow') return set(0.31, 1.09, 0.13, o, k); return null;
    case 'ask': if (n === 'lHand') return set(-0.24, 1.16, 0.34, o, k); if (n === 'lElbow') return set(-0.31, 1.07, 0.06, o, k); return cup ? null : q.p ? armTo(n, d, q.p, o, k, 1) : null;
    case 'reach': if (n === 'chest') return set(o[0], o[1] - 0.02, o[2] + 0.10, o, k); if (n === 'head') return set(o[0], o[1] - 0.02, o[2] + 0.13, o, k); return q.p ? armTo(n, d, q.p, o, k, cup ? -1 : 1) : null;
    case 'bottle': { const p = WA.pourHand(d, G2); return p ? armTo(n, d, p, o, k, -1) ?? (n === 'head' ? set(o[0], o[1] - 0.015, o[2] + 0.05, o, k) : null) : null; }
    case 'wave': if (cup) { if (n === 'lHand') return set(-0.30 + Math.sin(t * 9) * 0.09, 1.72, 0.14, o, k); if (n === 'lElbow') return set(-0.34, 1.44, 0.08, o, k); } else { if (n === 'rHand') return set(0.30 + Math.sin(t * 9) * 0.09, 1.72, 0.14, o, k); if (n === 'rElbow') return set(0.34, 1.44, 0.08, o, k); } return null;
    case 'hair': if (n === 'lHand') return set(-0.10, 1.60, 0.10, o, k); if (n === 'lElbow') return set(-0.29, 1.42, 0.08, o, k); if (n === 'head') return set(0.03, 1.665, 0.03, o, k); return null;
    case 'laugh': if (n === 'head') return set(0.02, 1.665, -0.045 + Math.sin(t * 13) * 0.012, o, k); if (n === 'chest') return set(0, 1.30, 0.02 + Math.sin(t * 13) * 0.008, o, k); if (n === 'lHand') return set(-0.05, 1.22, 0.17, o, k); if (n === 'lElbow') return set(-0.26, 1.12, 0.06, o, k); return null;
    case 'lean': if (n === 'chest') return set(0, 1.30, 0.12, o, k); if (n === 'neck') return set(0, 1.49, 0.13, o, k); if (n === 'head') return set(0.03, 1.655, 0.17, o, k); if (n === 'lHand') return set(-0.06, 1.58, 0.28, o, k); if (n === 'lElbow') return set(-0.26, 1.36, 0.22, o, k); return null;   // (a hand up, to be heard over the music)
    case 'touch': if (n === 'chest') return set(0, 1.30, 0.07, o, k); return q.p ? armTo(n, d, q.p, o, k, -1) : null;
    case 'away': if (n === 'chest') return set(0, 1.32, -0.03, o, k); if (n === 'head') return set(0, 1.68, -0.03, o, k); return null;
    case 'ew': if (n === 'chest') return set(0, 1.30, -0.07, o, k); if (n === 'head') return set(0, 1.66, -0.10, o, k); if (n === 'lHand') return set(-0.02, 1.55, 0.13, o, k); if (n === 'lElbow') return set(-0.25, 1.32, 0.10, o, k); return null;
    case 'sick': { const h = q.heave ?? 0; switch (n) {   // bent over, hands on their knees
      case 'pelvis': return set(0, 0.86, -0.17, o, k); case 'lHip': return set(-0.1, 0.83, -0.16, o, k); case 'rHip': return set(0.1, 0.83, -0.16, o, k); case 'lKnee': return set(-0.13, 0.47, 0.06, o, k); case 'rKnee': return set(0.13, 0.47, 0.06, o, k);
      case 'chest': return set(0, 1.10 - h * 0.03, 0.17 + h * 0.03, o, k); case 'lSh': return set(-0.18, 1.14 - h * 0.03, 0.24, o, k); case 'rSh': return set(0.18, 1.14 - h * 0.03, 0.24, o, k); case 'neck': return set(0, 1.18 - h * 0.05, 0.31, o, k); case 'head': return set(0, 1.18 - h * 0.10, 0.50 + h * 0.02, o, k);
      case 'lHand': return set(-0.15, 0.62, 0.16, o, k); case 'rHand': return set(0.15, 0.62, 0.16, o, k); case 'lElbow': return set(-0.26, 0.88, 0.14, o, k); case 'rElbow': return set(0.26, 0.88, 0.14, o, k); } return null; }
    case 'woozy': { const w = Math.sin(t * 1.3 + (d.time0 ?? 0)) * 0.05; if (n === 'chest') return set(w, 1.31, 0.05, o, k); if (n === 'head') return set(w * 1.8, 1.655, 0.07 + w * 0.6, o, k); if (n === 'neck') return set(w * 1.4, 1.49, 0.05, o, k); return null; }
  }
  return null;
}
function holdPose(n, d, o) {
  const c = d.cup;
  if (d.gest) { const g = gestPose(n, d, o); if (g && !(c && (n === 'rHand' || n === 'rElbow') && d.gest.k !== 'sick')) return g; }
  if (!c) return null;
  if (n === 'rHand' || n === 'rElbow') { const T = c.T[n], k = c.k; return set(T[0], T[1], T[2], o, k); }
  if (c.sip && n === 'head') { const tp = c.tip ?? 0, mk = c.mk ?? 0; HT[0] = o[0]; HT[1] = o[1] - 0.006 * tp; HT[2] = o[2] + 0.020 * mk - 0.062 * tp; return HT; }   // (leans to meet it, then tips back)
  if (c.to && c.toK > 0 && (n === 'chest' || n === 'head')) { HT[0] = o[0]; HT[1] = o[1] - 0.015 * c.toK; HT[2] = o[2] + (n === 'chest' ? 0.08 : 0.10) * c.toK; return HT; }
  return null;
}
// open hands while they say no, hold a hand out or wave: palms to you, fingers up. (the body's "r" arm is their left)
const PALM = { no: ['l', 'r'], ask: ['l'], wave: ['r'] }, pF = new V3(), pN = new V3(), pQ = new Q(), pR = new Q(), pH = { l: 'right', r: 'left' };
function palms(d) {
  const q = d.gest, want = q && d.alive && d.state === 'stand' ? PALM[q.k] : null; if (!want && !d.palm) return;
  const P = d.palm ??= {}, k = want ? ss(0.02, 0.28, q.t) * (1 - ss(q.dur - 0.3, q.dur - 0.02, q.t)) : 0; let any = false;
  for (const s of ['l', 'r']) {
    const b = d.bone[s + 'Forearm'], m = b?.extra, on = k > 0.02 && m && !b.severed && !(s === 'r' && d.cup) && (want.includes(s) || q.k === 'wave' && d.cup && s === 'l') && !(q.k === 'wave' && d.cup && s === 'r'); let o = P[s];
    if (!on) { if (o) { if (o.m.geometry === o.hg) { o.m.geometry = o.geo; o.m.position.set(0, o.py, 0); o.m.quaternion.identity(); o.m.scale.setScalar(o.sc); } P[s] = null; } continue; }
    o ??= P[s] = { m, geo: m.geometry, py: m.position.y, sc: m.scale.x, hg: null }; any = true; const side = pH[s], g = CU.baked('open', t1.copy(d.p.chest.pos).sub(C.headPos()).lengthSq() > 20, side); if (o.hg && m.geometry !== o.hg) { P[s] = null; continue; }   // (something's happened to that hand)
    m.geometry = o.hg = g; pQ.copy(b.mesh.quaternion); pF.set(0, 1, 0).applyQuaternion(pQ);   // the way the forearm points
    const out = s === 'r' ? 1 : -1; if (q.k === 'ask') { dirWorld(d, out * 0.1, 0.15, 1, pF).normalize(); dirWorld(d, -out * 0.25, 1, -0.1, pN); } else { dirWorld(d, out * 0.10, 1, 0.10, t2).normalize(); pF.lerp(t2, 0.82).normalize(); dirWorld(d, -out * 0.08, 0, 1, pN); }
    pN.addScaledVector(pF, -pN.dot(pF)).normalize(); CU.openTurn(side, pF, pN, pR);
    CU.openTurn(side, t2.set(0, 1, 0).applyQuaternion(pQ), t3.copy(pN).addScaledVector(t2, -pN.dot(t2)).normalize(), q1); q1.slerp(pR, k);   // (it bends back at the wrist)
    m.position.set(0, o.py, 0); m.quaternion.copy(pQ).invert().multiply(q1); m.scale.setScalar(d.s);
  }
  if (!any && !want) d.palm = null;
}
// the head turned and nodded (ragdoll.js asks when d.gest or d.look2 is set): yaw, then pitch
const hA = new V3(1, 0, 0), hq2 = new Q();
function headTurn(d, m) {
  const q = d.gest; let y = 0, p = 0;
  if (d.look2) { y = d.look2.y; p = d.look2.p; }
  if (q) { const t = q.t, k = ss(0, 0.15, t) * (1 - ss(q.dur - 0.25, q.dur, t)); if (q.k === 'no') y += Math.sin(t * 9) * 0.42 * k; else if (q.k === 'nod') p += (0.5 - 0.5 * Math.cos(t * 12)) * 0.30 * k; else if (q.k === 'away') { y += (q.side ?? 1) * 0.75 * k; p += 0.08 * k; } else if (q.k === 'hair') p += 0.10 * k; else if (q.k === 'sick') p += 0.35 * k; else if (q.k === 'bottle') p += 0.30 * k; else if (q.k === 'lean') { y -= 0.35 * k; } else if (q.k === 'woozy') p += 0.22 * k * (0.6 + 0.4 * Math.sin(t * 1.7)); }
  if (y) m.quaternion.multiply(hq2.setFromAxisAngle(UP, y)); if (p) m.quaternion.multiply(hq2.setFromAxisAngle(hA, p));
}
// after the body's been drawn: the hand onto the glass, the glass into the hand
const wr = new V3(), fQ = new Q(), gp = new V3(), gq = new Q(), off = new V3();
function settle(d, dt) {
  const c = d.cup, g = c.g, F = CU.fit(g.type, 'left'), b = d.bone.rForearm, m = c.ext, T = GLASS[g.type];
  // where the hand really is now, and how the glass stands in it
  const wrist = wr.set(0, c.py, 0).applyQuaternion(b.mesh.quaternion).add(b.mesh.position), near = t1.copy(g.pos).sub(C.headPos()).lengthSq() < 16;
  const hg = CU.baked(g.type, !near, 'left'); c.hg = hg; if (m.geometry !== hg) m.geometry = hg;
  CU.turnFor(F, c.U, t2.copy(d.p.rElbow.pos).sub(wrist).normalize().lerp(c.e, 0.55).normalize(), gq);
  hq.copy(gq).multiply(F.q);
  hp.copy(wrist).sub(t3.copy(CU.WRISTS.left).applyQuaternion(hq)); CU.glassFromHand(F, hp, hq, gp, gq);
  // the last centimetre or two: the rim to the lips, the foot to the bar
  off.subVectors(c.B, gp); c.gap = Math.max(0, c.py - d.p.rElbow.pos.distanceTo(d.p.rHand.pos) / 2);
  if (off.lengthSq() < 0.04) c.fix.addScaledVector(off, Math.min(1, dt * 3)).clampLength(0, 0.09);   // (arms sag: aim a little past it)
  const want = c.k * Math.max(c.mk ?? 0, c.surf != null ? 1 : 0.35), L = off.length(), mx = 0.032; if (L > mx) off.multiplyScalar(mx / L); off.multiplyScalar(want);
  c.off.lerp(off, Math.min(1, dt * 14)); if (c.fresh) { c.off.copy(off); c.fresh = false; }
  gp.add(c.off); if (c.surf != null && gp.y < c.surf) gp.y = c.surf;
  g.pos.copy(gp); g.quat.copy(gq); g.awake = true; if (c.glide) g.pos.lerpVectors(c.glide.a, gp, ss(0, 1, c.glide.t));
  // the hand goes with it
  fQ.copy(b.mesh.quaternion).invert(); m.quaternion.copy(fQ).multiply(hq); m.scale.setScalar(1);
  m.position.copy(wrist).add(c.off).sub(b.mesh.position).applyQuaternion(fQ);
}
function cupTick(d, dt) {
  const c = d.cup, f = d.folk, g = c.g;
  if (g.gone) { handBack(d); d.cup = null; f.glass = null; return; }
  if (!d.alive || d.state !== 'stand' || d.heldBy || d.fireT > 0 || f.state === 'flee' || f.state === 'handsup' || f.state === 'hide' || f.fighting || !d.bone.rForearm || d.bone.rForearm.severed || d.bone.rForearm.extra !== c.ext || d.p.rHand.detached || d.p.rHand.limp || d.ga || d.vit.arm('r') > 0.6) { dropCup(d); return; }
  g.seen = d.group.visible;
  if (d.asleep && !d.syncOnce && c.posed) { g.awake = false; return; }
  c.posed = true;
  c.k = Math.min(1, c.k + dt * 2.2);
  if (c.toast > 0) c.toast -= dt;
  const calm = f.state === 'calm' || f.state === 'return';
  if (c.sip) {
    const q = c.sip; q.t += dt; if (!calm) { c.sip = null; d.mood = d.mood === 'sip' ? null : d.mood; g.mouth = false; }
    else {
      const w = ss(SIP.tip - 0.1, SIP.tip + 0.15, q.t) * (1 - ss(q.end - 0.15, q.end + 0.05, q.t)); g.mouth = q.t > SIP.kiss && q.t < q.end + 0.3;
      if (w > 0) { g.fill = Math.max(0, g.fill - q.take / (q.end - SIP.tip) * w * dt); c.had += q.take / (q.end - SIP.tip) * w * dt * Math.max(0, DRINK[g.drink].alc); }
      d.mood = q.t > SIP.kiss - 0.25 && q.t < q.end + 0.12 ? 'sip' : q.t > q.end + 0.12 && q.t < q.end + 0.5 ? 'gulp' : d.mood === 'sip' || d.mood === 'gulp' ? null : d.mood;
      if (!q.gulp && q.t > q.end + 0.1) { q.gulp = 1; if (d.p.head.pos.distanceTo(C.headPos()) < 3.2) C.sound('gulp', d.p.head.pos, 0.35); }
      if (q.t > SIP.down + q.end - SIP.end + 0.15) { c.sip = null; g.mouth = false; c.next = 5 + Math.random() * 12; if (d.mood === 'sip' || d.mood === 'gulp') d.mood = null; }
    }
  } else if (calm && (c.next -= dt) <= 0 && c.k > 0.95 && !(c.toast > 0)) { if (g.fill > 0.04) sip(d); else c.next = 3; }
  else if (calm && (d.pose === 'drink' || d.pose === 'sitdrink') && c.next > 2.5) c.next = 0.4 + Math.random() * 2;
  // finished: leave it on the bar if there's one to leave it on (and go and get another)
  if (!c.sip && g.fill <= 0.045 && c.surf != null && c.k > 0.95 && c.off.length() < 0.02) { c.done = (c.done ?? 0) + dt; if (c.done > 1.5) { const h = c.had; dropCup(d, 'put'); f.drunk = (f.drunk ?? 0) + h; f.thirst = 6 + Math.random() * 10; return; } }
  aim(d, dt); untangle(d, dt); settle(d, dt);
}

// ================================================================ your own glass
// h.held = { type: 'glass', g }
const cq = new Q(), hd = new V3(), v1 = new V3(), v2 = new V3(), v3 = new V3(), rq = new Q(), lp = new V3(), up2 = new V3(), eD = new V3();
const keys = { sip: 0, tip: 0 };   // a flat screen: K and L, how far along each is
let down = {};
const yourMouth = out => out.set(0, -0.088, -0.072).applyQuaternion(C.camera.getWorldQuaternion(cq)).add(C.headPos());
function nearGlass(h) {
  let b = null, bd = 0.105;
  for (const g of LQ.glasses) { if (g.mode !== 'rest' && g.mode !== 'free') continue; const T = GLASS[g.type]; v1.set(0, 1, 0).applyQuaternion(g.quat); CU_grip(h, v2); const k = clamp(v3.subVectors(v2, g.pos).dot(v1), 0, T.h), dd = v3.copy(g.pos).addScaledVector(v1, k).distanceTo(v2) - T.r1; if (dd < bd - T.r1) { bd = dd + T.r1; b = g; } }
  return b;
}
const CU_grip = (h, out) => out.set((h.side === 'left' ? 1 : -1) * 0.0327, -0.021, -0.02).applyQuaternion(h.quat).add(h.pos);
function rayGlass(r = 2.4) {
  const o = C.headPos(), d = C.look(v1); let b = null, bd = 0.11;
  for (const g of LQ.glasses) { if (g.mode !== 'rest' && g.mode !== 'free') continue; LQ.centre(g, v2).sub(o); const k = v2.dot(d); if (k < 0.15 || k > r) continue; const dd = v2.addScaledVector(d, -k).length(); if (dd < bd) { bd = dd; b = g; } }
  return b;
}
function take(h, g) {
  h.held = { type: 'glass', g, k: 0, p0: g.pos.clone(), q0: g.quat.clone() }; g.mode = 'player'; g.owner = null; g.held = h; g.mine = true; g.keep = true; C.pulse(h, 0.35, 30); C.sound('tink', g.pos, 0.8);
  if (C.inVR() && !D.told && g.fill > 0.03) { D.told = 1; C.hint('TILT IT AT YOUR MOUTH TO DRINK', 3); }
  if (!C.inVR()) C.hint(g.fill > 0.03 ? 'HOLD K: DRINK   ·   L: TIP OUT   ·   E: PUT DOWN' + (conf().charm ? '   ·   O: RAISE IT' : '') : 'E: PUT IT DOWN   ·   BACK ON THE BAR IT\'S WORTH $1', 4);
}
export function grab(h) {
  if (!on()) return false; if (WA.grab(h)) return true;
  const g = h.ctrl ? nearGlass(h) : rayGlass(); if (g) { take(h, g); return true; } return false;
}
// somewhere to stand it, where you're looking (a flat screen)
function standSpot(out, r) {
  const o = C.headPos(), d = C.look(v1);
  for (let k = 0.35; k < 1.9; k += 0.04) { out.copy(o).addScaledVector(d, k); const f = LQ.under(out, 0.03); if (f > 0.2 && out.y - f < 0.06) { let ok = true; for (const a of [0, 1.57, 3.14, 4.71]) if (LQ.under(v2.set(out.x + Math.cos(a) * 0.045, f + 0.02, out.z + Math.sin(a) * 0.045), 0.02) < f - 0.01) ok = false; for (const g of LQ.glasses) if (g.mode === 'rest' && g !== r && Math.hypot(g.pos.x - out.x, g.pos.z - out.z) < 0.085) ok = false; if (ok) { out.y = f + 0.0005; return true; } } }
  return false;
}
export { dropCup as drop };
export function letGo(h) {
  if (!h.held) return false; if (WA.drop(h)) return true; if (h.held.type !== 'glass') return false;
  const g = h.held.g; h.held = null; g.held = null; g.mouth = false; keys.sip = keys.tip = 0; if (g.gone) return true;
  const who = CH.offerTo(h, g); if (who) return true;
  if (!h.ctrl && standSpot(v3, g)) { g.mode = 'set'; g.set = { a: g.pos.clone(), qa: g.quat.clone(), b: v3.clone(), t: 0 }; return true; }
  g.thrown = C.now(); LQ.release(g, v1.copy(h.vel).clampLength(0, 12), v2.set((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2).addScaledVector(h.vel, 0.4)); return true;
}
// a throw on a flat screen: click with a glass in your hand
function chuck(h) { const g = h.held.g; h.held = null; g.held = null; g.mouth = false; g.thrown = C.now(); C.look(v1); LQ.release(g, v2.copy(v1).multiplyScalar(7.5).addScaledVector(UP, 1.2), v3.set(v1.z * -7, 0, v1.x * 7)); }
export function click() { if (!on()) return false; if (WA.click()) return true; const h = C.desk(); if (h.held?.type === 'glass') { chuck(h); return true; } return h.held?.type === 'cash'; }
export function key(code, isDown) {
  if (!on()) { down = {}; return false; } if (!isDown) { down[code] = false; return false; }
  down[code] = true; if (code === 'KeyU') return WA.key(); if (code === 'KeyO') return CH.key(); if (code === 'KeyK' || code === 'KeyL') { if (C.desk().held?.type !== 'glass' && C.desk().held?.it?.kind !== 'bottle') C.hint('PICK UP A GLASS FIRST: LOOK AT ONE AND PRESS E', 2.2); return true; }
  return WA.digit(code);
}
// E on a flat screen: is there something of ours there?
export const wants2 = () => on() && !C.desk().held && (!!rayGlass() || WA.lookingAtNote());

// the hands, every frame. Returns true when it's holding one of these (posed and placed here)
let last = new WeakMap();
export function hand(h, dt) {
  if (!on()) return false; dt = Math.min(dt, 0.05); sway(h, dt);
  const held = h.held; if (!held) { if (!h.ctrl && C.waveT > 0) { const w = ss(0, 0.2, C.waveT) * ss(0, 0.25, 1.2 - C.waveT); C.camera.getWorldQuaternion(cq); h.pos.add(v1.set(-0.02 + Math.sin(C.waveT * 15) * 0.055, 0.20, -0.06).applyQuaternion(cq).multiplyScalar(w)); h.quat.copy(cq).multiply(q1.setFromEuler(E.set(1.35 * w, 0, Math.sin(C.waveT * 15) * 0.22 * w))); h.glove.userData.pose(0.04, 0.04, 0.3, 0.1); h.glove.position.copy(h.pos); h.glove.quaternion.copy(h.quat); h.wasTrigger = h.trigger; return true; } return false; }
  let mine = false;
  if (held.type === 'glass') { if (held.g.gone) { h.held = null; return false; } mine = true; glassHand(h, held, dt); } else if (held.type === 'item') { if (held.it.kind === 'bottle') bottleHand(h, held.it, dt); } else mine = WA.hand(h, dt);
  if (!mine) return false;
  v1.subVectors(h.pos, h.prevPos).divideScalar(Math.max(dt, 1e-4)); if (v1.length() > 40) { v1.set(0, 0, 0); h.vel.set(0, 0, 0); } h.vel.lerp(v1, 0.5); h.punchCd -= dt; h.wasTrigger = h.trigger; h.hasTip = false;
  return true;
}
function glassHand(h, held, dt) {
  const g = held.g, F = CU.fit(g.type, h.side), T = GLASS[g.type], G = h.glove; held.k = Math.min(1, held.k + dt * 6);
  if (h.ctrl) {
    // small wobbles of the wrist are taken out of it, so it isn't spilling all the time; past that it's yours to tip
    rq.copy(h.quat); CU.glassFromHand(F, h.pos, rq, v1, gq); up2.set(0, 1, 0).applyQuaternion(gq); const a = Math.acos(clamp(up2.y, -1, 1)); if (a > 0.01 && a < 0.8) { const want = a * lerp(0.25, 1, ss(0.25, 0.8, a)); v2.crossVectors(up2, UP).normalize(); rq.premultiply(q1.setFromAxisAngle(v2, a - want)); }
    CU.glassFromHand(F, h.pos, rq, g.pos, g.quat); G.position.copy(h.pos); G.quaternion.copy(rq);
  } else {
    const L = down, to = (k, on, r) => clamp(k + (on ? dt * r : -dt * r * 1.2), 0, 1); keys.sip = to(keys.sip, L.KeyK && g.fill > 0.004, 1.5); keys.tip = to(keys.tip, L.KeyL && !keys.sip, 0.75);
    C.camera.getWorldQuaternion(cq); const p = C.headPos(); C.look(v1); hd.set(v1.x, 0, v1.z).normalize(); const R0 = v3.crossVectors(hd, UP);   // (R0: your right)
    const k = ss(0, 0.6, keys.sip), over = ss(0.5, 1, keys.sip), tp = ss(0, 1, keys.tip);
    B1.set(0.17, -0.31, -0.46).applyQuaternion(cq).add(p); U1.set(0, 1, 0); e1.copy(R0).multiplyScalar(0.45).addScaledVector(hd, -0.85).addScaledVector(UP, -0.35).normalize();
    if (C.toast > 0) { const q = ss(0, 0.25, C.toast) * ss(0, 0.25, 1.1 - C.toast + 0.3); B1.addScaledVector(hd, 0.14 * q).addScaledVector(UP, 0.17 * q).addScaledVector(R0, -0.08 * q); }
    if (tp > 0) { const a = tp * Math.max(1.9, LQ.pourAngle(g.type, Math.max(0.03, g.fill)) + 0.5); B1.addScaledVector(hd, 0.18 * tp).addScaledVector(UP, 0.14 * tp); U1.copy(UP).multiplyScalar(Math.cos(a)).addScaledVector(hd, Math.sin(a)); e1.addScaledVector(R0, 1.2 * tp).normalize(); }
    if (k > 0) {
      const a = 0.2 + (clamp(LQ.pourAngle(g.type, g.fill) + 0.06, 0.3, 1.3) - 0.2) * over; yourMouth(mo); mo.addScaledVector(hd, 0.035);
      U2.copy(UP).multiplyScalar(Math.cos(a)).addScaledVector(hd, Math.sin(a) * -1); t2.copy(hd).negate().addScaledVector(U2, hd.dot(U2)).normalize(); B2.copy(mo).addScaledVector(U2, -T.h + 0.003).addScaledVector(t2, -(T.r1 - 0.004)); e2.copy(R0).multiplyScalar(0.8).addScaledVector(UP, -0.6).normalize();
      B1.lerp(B2, k).addScaledVector(hd, Math.sin(k * PI) * 0.05); U1.lerp(U2, k).normalize(); e1.lerp(e2, k).normalize();
    }
    CU.turnFor(F, U1, e1, q3); g.pos.copy(B1).add(D.off); g.quat.copy(q3).premultiply(D.offQ); CU.handFromGlass(F, g.pos, g.quat, G.position, G.quaternion);
  }
  if (held.k < 1) { const k = ss(0, 1, held.k); v2.subVectors(g.pos, held.p0).multiplyScalar(k - 1); g.pos.add(v2); G.position.add(v2); }
  g.awake = true; g.seen = true; G.userData.poseJoints(F.J, Math.min(1, dt * 16), 0.9, 0.95);
  // at your lips?
  yourMouth(mo); LQ.lip(g, lp); up2.set(0, 1, 0).applyQuaternion(g.quat); const near = lp.distanceTo(mo) < (h.ctrl ? 0.095 : 0.07) && up2.y < 0.97; if (near !== g.mouth) { g.mouth = near; g.l0 = g.lost ?? 0; }
  if (near && (g.lost ?? 0) > g.l0) { const n = g.lost - g.l0; g.l0 = g.lost; swallow(g, n, h, dt); }
}
// a bottle of beer off a shelf or a table: it pours from the neck when it's tipped, and you can drink from it
const BT = { drink: 'beer', type: 'pint', fill: 1, told: true, col: new THREE.Color(DRINK.beer.col) }, bv = new V3(), bn = new V3(), bu = new V3(), bb = new Q();
function bottleHand(h, it, dt) {
  it.ml ??= 190 + Math.random() * 120; const f = clamp(it.ml / 330, 0, 1), need = lerp(1.95, 1.12, f);
  if (!h.ctrl) {
    const to = (k, on, r) => clamp(k + (on ? dt * r : -dt * r * 1.2), 0, 1); keys.sip = to(keys.sip, down.KeyK, 1.5); keys.tip = to(keys.tip, down.KeyL && !keys.sip, 1.1); const k = ss(0, 1, Math.max(keys.sip, keys.tip));
    if (k > 0) {
      const drink = keys.sip > 0, a = (need + 0.22) * k; C.look(hd); hd.y = 0; hd.normalize(); bu.copy(UP).multiplyScalar(Math.cos(a)).addScaledVector(hd, Math.sin(a) * (drink ? -1 : 1));
      q1.copy(h.quat).multiply(it.relQuat); bv.set(0, 1, 0).applyQuaternion(q1); bb.identity().slerp(q3.setFromUnitVectors(bv, bu), Math.min(1, k * 2)); h.quat.premultiply(bb);
      bn.copy(it.relPos).applyQuaternion(h.quat).add(h.pos).addScaledVector(bv.set(0, 1, 0).applyQuaternion(q1.copy(h.quat).multiply(it.relQuat)), it.half.y);
      if (drink) h.pos.addScaledVector(bv.copy(yourMouth(mo)).addScaledVector(hd, 0.015).sub(bn), k); else h.pos.addScaledVector(hd, 0.12 * k).addScaledVector(UP, 0.10 * k);
    }
  }
  if (it.ml <= 0) return;
  q1.copy(h.quat).multiply(it.relQuat); bu.set(0, 1, 0).applyQuaternion(q1); bn.copy(it.relPos).applyQuaternion(h.quat).add(h.pos).addScaledVector(bu, it.half.y);
  const a = Math.acos(clamp(bu.y, -1, 1)); if (a < need) return; const out = Math.min(it.ml, dt * (20 + 60 * Math.min(1, (a - need) / 0.6)) * (0.75 + 0.25 * Math.sin(D.t * 21))); it.ml -= out;
  if (bn.distanceTo(yourMouth(mo)) < 0.075) { BT.fill = 1; swallow(BT, out / GLASS.pint.ml, h); return; }
  it.pend = (it.pend ?? 0) + out; if (it.pend < 0.7) return; const d = LQ.addDrop(bn.x, bn.y, bn.z, bu.x * 0.5 + h.vel.x * 0.7, Math.min(0, bu.y) * 0.5 + h.vel.y * 0.7, bu.z * 0.5 + h.vel.z * 0.7, 0.0034, BT.col, 0.72, it.pend, 0); it.pend = 0; if (d) { if (it.last?.on && D.t - it.lastT < 0.09) d.to = it.last; it.last = d; it.lastT = D.t; }
  if ((it.glug = (it.glug ?? 0) - out) <= 0) { it.glug = 16; C.sound('pour', bn, 0.7); }
}
function swallow(g, n, h) {
  const w = DRINK[g.drink]; D.had += n * GLASS[g.type].ml; D.sip = C.now(); if (w.alc > 0) D.stom += n * w.alc; else D.blood = Math.max(0, D.blood + n * w.alc * 1.6), D.stom = Math.max(0, D.stom + n * w.alc * 0.6);
  D.col.lerp(g.col, clamp(n * 1.5, 0, 1)); D.gulp += n * GLASS[g.type].ml; if (D.gulp > 26) { D.gulp = 0; C.sound('gulp', null, 0.55); C.pulse(h, 0.15, 20); }
  if (g.fill < 0.012 && !g.told) { g.told = true; C.hint('EMPTY' + (conf().bars ? ': TAKE IT BACK TO THE BAR FOR $1' : ''), 2.2); }
}

// ================================================================ drunk
// stom: what you've drunk that hasn't got to you yet; blood: what has. One drink is about 1.
// Nothing here ever moves, tilts or smears your view: it's in your hands, the edges, the colour and the sound.
export const D = { stom: 0, blood: 0, k: 0, had: 0, gulp: 0, sip: -99, col: new THREE.Color(0xc9a860), off: new V3(), offQ: new Q(), queasy: 0, sick: null, sickAt: -99, t: 0, fx: 1 };
export const REFUSE = 5.2, SICK = 5.6;
export const drunk = () => D.blood + D.stom * 0.5;
export const desk = { cash: () => C.desk().held?.type === 'cash' ? C.desk().held.notes : [] };
const SET = { fx: 'full', vomit: true };
try { Object.assign(SET, JSON.parse(localStorage.getItem('goreLabDrinks') || '{}')); } catch { /* as it comes */ }
const keepSet = () => { try { localStorage.setItem('goreLabDrinks', JSON.stringify(SET)); } catch { /* ignore */ } };
const FXN = ['full', 'mild', 'off'];
export const ROWS = [
  { sel: true, label: () => 'DRUNK EFFECTS:  ' + SET.fx.toUpperCase(), act: d => { SET.fx = FXN[(FXN.indexOf(SET.fx) + (d || 1) + 3) % 3]; keepSet(); } },
  { label: () => 'VOMIT:  ' + (SET.vomit ? 'ON' : 'OFF'), act: () => { SET.vomit = !SET.vomit; if (!SET.vomit && D.sick) D.sick = null; keepSet(); } },
];
const nz = (t, a, b) => Math.sin(t * a) * 0.6 + Math.sin(t * b + 1.3) * 0.4;
function sway(h, dt) {
  const k = D.k * D.fx, sh = D.queasy * D.fx; if (k < 0.02 && sh < 0.02) { D.off.set(0, 0, 0); D.offQ.identity(); return; }
  const t = D.t + (h.side === 'left' ? 40 : 0), a = 0.034 * k, q = 0.004 * sh;
  D.off.set(nz(t, 0.83, 1.31) * a + Math.sin(t * 31) * q, nz(t + 9, 0.61, 1.13) * a * 0.8 + Math.sin(t * 37) * q, nz(t + 17, 0.71, 1.47) * a * 0.7); D.offQ.setFromEuler(E.set(nz(t + 3, 0.9, 1.7) * 0.10 * k, nz(t + 5, 0.7, 1.2) * 0.12 * k, nz(t + 7, 0.8, 1.5) * 0.12 * k + Math.sin(t * 29) * 0.02 * sh));
  h.pos.add(D.off); h.quat.premultiply(D.offQ);
}
const E = new THREE.Euler();
// the edges of your view: warm when you've had a few, clammy when you've had too many. The middle is never touched.
let edge = null;
function buildEdge() {
  const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, uniforms: { uW: { value: 0 }, uS: { value: 0 }, uT: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uW, uS, uT; varying vec3 vP;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      void main() { vec3 d = normalize(vP); float a = acos(clamp(-d.z, -1.0, 1.0)), e = smoothstep(0.42, 0.95, a);
        vec3 c = vec3(0.40, 0.19, 0.07); float o = uW * e * 0.42;
        float p = 0.8 + 0.2 * sin(uT * 2.2), e2 = smoothstep(0.50, 1.05, a); vec3 s = vec3(0.035, 0.050, 0.022); float so = uS * e2 * 0.80 * p;
        // sweat: a few beads right out at the edges, running slowly down
        vec2 g = vec2(atan(d.x, -d.z) * 17.0, d.y * 9.0); vec2 id = floor(g); float r = h(id), run = fract(r * 7.0 + uT * 0.06 * (0.3 + r)); vec2 q = fract(g) - vec2(0.3 + 0.4 * r, 1.0 - run); q.y *= q.y > 0.0 ? 0.45 : 1.1; float rr = 0.07 + 0.07 * fract(r * 13.0), ln = length(q), b = smoothstep(rr, rr * 0.7, ln) * step(0.80, r) * smoothstep(0.62, 0.85, a) * uS * smoothstep(0.0, 0.15, run) * smoothstep(1.0, 0.85, run); float hi = smoothstep(rr * 0.5, 0.0, length(q - vec2(-rr * 0.3, rr * 0.4)));
        float al = max(max(o, so), b * (0.35 + 0.4 * hi)); if (al < 0.004) discard; gl_FragColor = vec4(mix(mix(c, s, so / max(0.001, so + o)), vec3(0.16, 0.19, 0.20) + hi * 0.55, b), al); }` });
  edge = new THREE.Mesh(new THREE.SphereGeometry(0.31, 28, 18), m); edge.renderOrder = 997; edge.visible = false; edge.layers.set(C.EYES_ONLY); edge.raycast = () => {}; C.camera.add(edge);
}
// slight double vision: only your hands and what's in them, a faint second picture of them drifting off to one side
const ghosts = new Map();
function ghostFor(h) {
  let q = ghosts.get(h); const sm = h.glove.userData.gloveMesh ?? h.glove.userData.skinMesh; if (q && q.of === sm) return q; q?.m.removeFromParent(); if (!sm?.isSkinnedMesh) return null;
  const mat = new THREE.MeshLambertMaterial({ color: 0xd8a888, transparent: true, opacity: 0.0, depthWrite: false }), off = { value: new THREE.Vector2() };
  mat.onBeforeCompile = s => { s.uniforms.uOff = off; s.vertexShader = 'uniform vec2 uOff;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n mvPosition.xy += uOff; gl_Position = projectionMatrix * mvPosition;'); };
  const m = new THREE.SkinnedMesh(sm.geometry, mat); m.bind(sm.skeleton, sm.bindMatrix); m.bindMode = sm.bindMode; m.frustumCulled = false; m.renderOrder = 3; m.raycast = () => {}; m.layers.mask = sm.layers.mask; m.position.copy(sm.position); m.quaternion.copy(sm.quaternion); m.scale.copy(sm.scale); sm.parent.add(m); q = { m, of: sm, off }; ghosts.set(h, q); return q;
}
function drunkTick(dt) {
  D.t += dt; D.fx = SET.fx === 'off' ? 0 : SET.fx === 'mild' ? 0.45 : 1;
  const go = Math.min(D.stom, dt * Math.max(0.02, D.stom) / 13); D.stom -= go; D.blood = Math.max(0, D.blood + go - dt / 110);   // [v65] easier to get drunk (Atlas)
  const k = clamp((D.blood - 0.45) / 3.3, 0, 1.15); D.k += (k - D.k) * Math.min(1, dt * 0.8);
  // too much
  const S = D.sick; if (SET.vomit && !S && C.now() - D.sickAt > 25) { const a = drunk(); if (a > SICK && (a > SICK + 1.2 || Math.random() < dt / 9)) startSick(); }
  let want = 0;
  if (S) {
    S.t += dt; if (S.ph === 'warn') { want = ss(0, 2, S.t); if (!S.gag && S.t > S.len * 0.55) { S.gag = 1; C.sfx.voice?.('cough', mouthAt(), 'player', 1); } if (S.t > S.len) { S.ph = 'go'; S.t = 0; S.v = retch(mouthAt()); } }
    else if (S.ph === 'go') { want = 1; const p = heave(S.t, 2.9); if (p > 0) { yourMouth(mo).addScaledVector(UP, -0.02); C.look(v1); v1.addScaledVector(UP, -0.18).normalize(); spew(mo, v1, p, dt, S, D.col); for (const h of C.hands()) if (Math.random() < dt * 6) C.pulse(h, 0.5 * p, 40); } if (S.t > 3.3) { S.ph = 'after'; S.t = 0; D.blood *= 0.62; D.stom *= 0.1; D.sickAt = C.now(); disgust(C.headPos(), 2.9, null); C.hint('THAT FEELS A BIT BETTER', 2.5); } }
    else if ((want = 1 - ss(0, 2.5, S.t)) <= 0) D.sick = null;
  }
  D.queasy += (want - D.queasy) * Math.min(1, dt * 3);
  C.sfx.soften?.(D.k * D.fx * 0.8 + D.queasy * D.fx * 0.35);
  const W = D.k * D.fx, Q2 = D.queasy; edge.visible = W > 0.03 || Q2 > 0.02; if (edge.visible) { const u = edge.material.uniforms; u.uW.value = W; u.uS.value = Q2 * (D.fx || 0.45); u.uT.value = D.t; }
  const gk = ss(0.35, 1, D.k) * D.fx; for (const h of C.hands()) { const q = gk > 0.02 || ghosts.has(h) ? ghostFor(h) : null; if (!q) continue; q.m.visible = gk > 0.02 && h.glove.visible; q.m.material.opacity = 0.34 * gk; q.off.value.set(Math.sin(D.t * 0.9) * 0.020 * gk, Math.sin(D.t * 0.63 + 1) * 0.010 * gk); if (h.held?.type === 'glass') h.held.g.ghost = q.m.visible ? (h.held.g.ghost2 ??= { x: 0, y: 0, a: 0 }) : null; if (h.held?.g?.ghost) { const w = h.held.g.ghost; w.a = 0.4 * gk; v1.set(q.off.value.x, q.off.value.y, 0).applyQuaternion(C.camera.getWorldQuaternion(cq)); w.x = v1.x; w.y = v1.y; w.z = v1.z; } }
}

// ================================================================ being sick
const mouthAt = () => yourMouth(new V3());
// one of the recorded throaty ones, any of them
const RETCH = ['throat', 'retch', 'cough'];
const retch = (pos, type = 'player', s = 1) => { for (const ev of [pick(RETCH), 'throat', 'retch', 'cough']) { const v = C.sfx.voice?.(ev, pos, type, s); if (v) return v; } return null; };
const heave = (t, len) => t < 0.12 || t > len ? 0 : Math.max(0, Math.sin((t - 0.12) * 5.2 + 0.6)) ** 0.7 * (1 - t / len * 0.45);
export function startSick() { if (D.sick || !SET.vomit) return false; D.sick = { ph: 'warn', t: 0, len: 4 + Math.random() * 2, acc: 0 }; C.note("YOU'RE GOING TO BE SICK", 3); return true; }
const BILE = new THREE.Color(0x9e7c34), sc = new THREE.Color(), bc = new THREE.Color();
function spew(p, dir, k, dt, S, tint) {
  const RATE = 200; S.acc = (S.acc ?? 0) + dt * RATE; sc.copy(BILE).lerp(tint, 0.22); S.last ??= [null, null]; S.lt ??= [-9, -9]; S.i ??= 0; sx.set(-dir.z, 0, dir.x).normalize();
  // one thick smooth stream, a thinner one that runs beside it and joins it, and fine drops and soft bits round them
  while (S.acc >= 1) {
    S.acc -= 1; const n = S.i++ % 5, age = S.acc / RATE, T = S.t - age, st = n === 3 ? -1 : n === 1 ? 1 : 0, spray = st < 0, sp = 1.35 + 1.25 * k + (spray ? (Math.random() - 0.4) * 0.7 : 0.06 * Math.sin(T * 13) - st * 0.14), lump = spray && Math.random() < 0.16;
    const ox = spray ? (Math.random() - 0.5) * 0.7 : st ? 0.15 * Math.sin(T * 6.1 + 1) + 0.05 * Math.sin(T * 15) : 0.08 * Math.sin(T * 4.3) + 0.055 * Math.sin(T * 23) + 0.02 * Math.sin(T * 37 + 1), oy = spray ? (Math.random() - 0.5) * 0.4 : st ? 0.06 * Math.cos(T * 7.3) : 0.03 * Math.sin(T * 27) + 0.03 * Math.sin(T * 13), w = st ? 0.012 * Math.sin(T * 5.2) : 0;
    const r = lump ? 0.004 + Math.random() * 0.003 : spray ? 0.0010 + Math.random() ** 2 * 0.0026 : (st ? 0.0042 : 0.0098) * Math.min(1, 0.35 + k * 1.1) * (0.80 + 0.22 * Math.sin(T * 14 + st * 2) + 0.16 * Math.sin(T * 37 + st)); bc.copy(sc).multiplyScalar(0.95 + 0.07 * Math.sin(T * 9) + (spray ? (Math.random() - 0.5) * 0.12 : 0));
    const vx = dir.x * sp + sx.x * ox, vy = dir.y * sp + oy, vz = dir.z * sp + sx.z * ox, d = LQ.addDrop(p.x + sx.x * w + vx * age, p.y + vy * age - 4.9 * age * age, p.z + sx.z * w + vz * age, vx, vy - 9.8 * age, vz, r, bc, lump || !spray ? 1 : 0.8, spray ? 0.2 : st ? 0.6 : 1.6, lump ? 2 : spray ? 4 : 1);
    if (!spray) { const l = S.last[st]; if (l?.on && T - S.lt[st] < 0.06) d.to = l; S.last[st] = d; S.lt[st] = T; d.ph = T * (st ? 30 : 62) + 0.8 * Math.sin(T * 17); }
  }
}
const sx = new V3();
// people near it back off, hands over their mouths
function disgust(pos, r, but) {
  for (const d of C.dummies()) { const f = d.folk; if (!f || d === but || !d.alive || d.state !== 'stand' || f.state !== 'calm' || f.role === 'bartender' && f.srv) continue; const dd = Math.hypot(d.root.x - pos.x, d.root.z - pos.z); if (dd > r || Math.abs((d.base ?? 0) - (pos.y - 1.4)) > 1.2) continue;
    if (d.asleep) C.wake(d); C.lifeEnd(d); f.ew = { x: pos.x, z: pos.z, t: 0, len: 5 + Math.random() * 3 }; d.gest = { k: 'ew', t: -Math.random() * 0.4, dur: 3.2 }; }
}
// people who've had one too many: off to the toilets (or the nearest corner) with it
function folkDrunk(d, f, me, dt) {
  const K = f.sick; if (!K) return false; d.hold = true; d.seated = false; K.t += dt;
  if (K.ph === 'go') { const g = K.to, dx = g.x - me.x, dz = g.z - me.z, dd = Math.hypot(dx, dz); if (dd > 0.5 && K.t < 50 && !K.L.fail) { C.walk(d, K.L, me, dt, g); d.faceYaw = Math.atan2(dx, dz); if (!d.gest) d.gest = { k: 'woozy', t: 0, dur: 4 }; if (!K.L.fail) return true; } if (dd > 0.6) K.yaw = null;   /* (never made it) */ d.goal = null; K.ph = 'bend'; K.t = 0; dropCup(d, 'put'); d.gest = { k: 'sick', t: 0, dur: 5.6, heave: 0 }; if (K.yaw != null) d.faceYaw = K.yaw; return true; }
  d.goal = null; d.pose = null; if (K.yaw != null) d.faceYaw = K.yaw;
  if (K.ph === 'bend') { if (K.t > 0.9 && !K.v) { K.v = 1; d.line?.stop?.(); d.line = retch(d.p.head.pos, d.type, d.female ? d.s / 1.1 : d.s); } const p = heave(K.t - 0.8, 2.6); if (d.gest) d.gest.heave = p; if (p > 0 && SET.vomit && d.p.head.pos.distanceTo(C.headPos()) < 14) { mouthOf(d, mo, fw); fw.multiplyScalar(0.7).addScaledVector(UP, -0.55).normalize(); K.s ??= { t: 0, acc: 0 }; K.s.t += dt; spew(mo, fw, p * 0.9, dt, K.s, D.col); if (!K.ew && K.t > 1.4) { K.ew = 1; disgust(v1.copy(me).setY((d.base ?? 0) + 1.5), 2.2, d); } } if (K.t > 5.6) { f.drunk = 0; f.sick = null; f.thirst = 60; d.gest = null; } return true; }
  return true;
}
function maybeSick(d, f, me) {
  const s = conf().sick ?? []; let b = null, bd = 45; for (const p of s) { if (Math.abs((d.base ?? 0) - (p.y ?? 0)) > 0.5) continue; const dd = Math.hypot(p.x - me.x, p.z - me.z); if (dd < bd) { bd = dd; b = p; } }
  const to = (d.base ?? 0) > 0.5 && bd > 4 ? null : b; f.sick = { ph: to ? 'go' : 'bend', t: 0, to: to ?? null, yaw: to?.yaw ?? null, L: { speed: 1.2 } }; if (!to) d.gest = { k: 'sick', t: 0, dur: 5.6, heave: 0 }; if (!to || d.cup?.surf != null) dropCup(d, 'put');
}
export const _sick = { maybeSick, disgust };

// ================================================================ what people do about all this. true: that's what they're doing this frame
export function mind(d, f, me, dist, toYou, dt) {
  if (!on()) return false;
  if (f.sick) return folkDrunk(d, f, me, dt);
  if (f.ew) { const e = f.ew; e.t += dt; if (e.t > e.len) f.ew = null; else { const dx = me.x - e.x, dz = me.z - e.z, L = Math.hypot(dx, dz) || 1; d.hold = true; d.faceYaw = Math.atan2(-dx, -dz); if (L < 2.3 && !d.seated && f.role !== 'sitter' && e.t < 3) { d.goal = { x: me.x + dx / L * 0.8, z: me.z + dz / L * 0.8 }; d.goalSpeed = 0.7; } return true; } }
  if (f.role === 'bartender' && WA.mind(d, f, me, dt)) return true;
  if (conf().charm && CH.mind(d, f, me, dist, toYou, dt)) return true;
  if ((f.drunk ?? 0) > 0.6 && d.state === 'stand' && f.role !== 'bartender' && f.role !== 'bouncer') { if (!d.gest && Math.random() < dt * 0.25) d.gest = { k: 'woozy', t: 0, dur: 3 + Math.random() * 3 }; if (SET.vomit && f.drunk > 1.15 && f.role !== 'sitter' && !f.life?.act && Math.random() < dt / 22) maybeSick(d, f, me); }
  return false;
}
// keeps folkTick from letting them doze
export const busy = d => !!(d.folk.sick || d.folk.ew || d.folk.srv || d.folk.chm || d.gest);

// ================================================================ the loop
const later = [];
let hintT = 0;
export function init(ctx) {
  C = ctx; SND.init(ctx.sfx, ctx.headPos, ctx.bodyYaw); C.sound = SND.sound; C.toast = 0;
  C.now ??= () => performance.now() / 1000; C.later = (t, fn) => later.push({ t, fn }); C.look = out => out.set(0, 0, -1).applyQuaternion(C.camera.getWorldQuaternion(cq)); C.lookAt = true; C.camQuat = out => C.camera.getWorldQuaternion(out);
  C.tip = (h, out) => out.set((h.side === 'left' ? 1 : -1) * 0.01, 0.0, -0.085).applyQuaternion(h.quat).add(h.pos); C.hint = (t, s) => C.note(t, s);
  LQ.init({ scene: ctx.scene, world: ctx.world, sound: (k, p, v) => C.sound(k, p, v), softAt: () => false, onSmash });
  ctx.HOLD.fn = holdPose; ctx.HOLD.head = headTurn; buildEdge(); WA.init(C, API); CH.init(C, API);
}
function onSmash(g, p) { if (C.now() - (g.thrown ?? -99) < 4) C.alarm?.(p, 0.34, 5); if (g.held) { g.held.held = null; g.held = null; } }
export function clear() { for (const d of C.dummies()) if (d.cup) d.cup = null; for (const h of [...C.vrHands(), C.desk()]) if (h.held?.type === 'glass') h.held = null; LQ.clear(); WA.clear(); CH.clear(); later.length = 0; D.sick = null; D.queasy = 0; }
const hv = new V3();
// a glass that's been thrown: does it hit anyone?
function thrownTick() {
  // [v71] or broken over somebody's head, still in your hand
  for (const h of C.hands()) { const g = h.held?.type === 'glass' ? h.held.g : null; if (!g || (h.held.k ?? 1) < 0.5 || h.vel.length() < 2.6) continue; LQ.centre(g, hv);
    for (const d of C.dummies()) { if (d.gone || d.asleep || d.p.head.pos.distanceTo(hv) > 0.19 * (d.s ?? 1)) continue; const v = h.vel.clone(); h.held = null; g.held = null; LQ.smash(g, v.clone().multiplyScalar(0.3)); C.pulse(h, 1, 90); C.hitBy?.(d, 'head', v); C.glassed?.(d, v); break; } }
  for (const g of LQ.glasses) { if (g.mode !== 'free' || !(C.now() - (g.thrown ?? -99) < 3) || g.vel.lengthSq() < 4) continue; LQ.centre(g, hv);
    for (const d of C.dummies()) { if (!d.alive || Math.abs(d.root.x - hv.x) > 0.6 || Math.abs(d.root.z - hv.z) > 0.6) continue; const a = d.p.head.pos, c = d.p.chest.pos; const hit = a.distanceTo(hv) < 0.17 ? 'head' : Math.hypot(c.x - hv.x, c.z - hv.z) < 0.23 && hv.y > (d.base ?? 0) + 0.5 && hv.y < a.y ? 'chest' : null; if (!hit) continue; const v = g.vel.clone(); LQ.smash(g, v.multiplyScalar(-0.15)); C.hitBy?.(d, hit); if (d.folk) d.folk.fear = Math.max(d.folk.fear ?? 0, hit === 'head' ? 0.85 : 0.6); CH.wronged(d, 2); return; } }
}
let primed = 0, wetT = 0;
export function tick(dt) {
  if (!C) return; const live = on(); LQ.show(live);
  if (!live) { if (D.k > 0.01 || D.queasy > 0.01 || edge.visible) { D.k = D.queasy = 0; D.blood = D.stom = 0; D.sick = null; edge.visible = false; C.sfx.soften?.(0); for (const q of ghosts.values()) q.m.visible = false; } WA.tick(dt); return; }
  if (primed < 8) { const T = ['pint', 'highball', 'rocks', 'shot'][primed >> 1]; CU.baked(T, primed & 1, 'left'); primed++; } else if (primed < 12) { CU.baked('open', primed & 1, primed & 2 ? 'left' : 'right'); primed++; }
  if (C.toast > 0) C.toast -= dt;
  for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) { const q = later.splice(i, 1)[0]; q.fn(); }
  for (const d of C.dummies()) { if (d.gest && (d.gest.t += dt) > d.gest.dur) d.gest = null; if (d.cup) cupTick(d, dt); if (d.gest || d.palm) palms(d); }
  for (const g of LQ.glasses) if (g.mode === 'set') { const S = g.set; S.t += dt / 0.28; const k = ss(0, 1, S.t); g.pos.lerpVectors(S.a, S.b, k); g.awake = true; LQ.upright(g); if (S.t >= 1) { g.mode = 'rest'; g.set = null; C.sound('put', g.pos, 0.7); } }
  drunkTick(dt); WA.tick(dt); CH.tick(dt); thrownTick(); LQ.tick(dt, C.headPos());
}
export { LQ, CU, WA, CH };
export const _d = { aim, settle, SIP, D, SET, take, keys, down: k => { down = k; }, spew, rayGlass };
const API = { conf, give, drop: dropCup, sip, drunk, REFUSE, desk, mouthOf, D, take, dropCup };
