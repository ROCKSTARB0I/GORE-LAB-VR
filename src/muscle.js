// [body2] Bodies that balance, stumble, get dragged down, thrown and beaten like real people.
//
// Undisturbed people are still walked about by Dummy.tick (cheap: a whole club of them). The moment
// somebody is grabbed, shoved, hit or falls, this takes over their muscles: forces towards a pose measured
// from their own body, with limited strength. Only what stands on the floor can hold them up, so they tip
// over when their weight gets past their feet. When they've steadied themselves they're handed back.
//
//   MU.BODY2.on = false     the old behaviour, everywhere
//   MU.after(d, h)          every tick, once the old housekeeping's done (limp joints, landings, being held)
//   MU.upright(d, h)        every tick, alive and not held: true while this is running them
//   MU.shove / MU.topple    Dummy.stagger / Dummy.fall come here
//   MU.find / grab / hold / release   a hand taking hold of a point on somebody, and letting go or throwing
//   MU.touch                is this hand against somebody, and where
//   MU.strike(d, bone, point, dir, speed, how)   every blow: d.beat(...) does the harm, react() the body
import * as THREE from '../vendor/three.module.js';
import { segSeg, HALF } from './physics.js?v=66';

export const BODY2 = { on: true };   // <- false: the old bodies

const V3 = THREE.Vector3;
const NAMES = ['head', 'neck', 'chest', 'lSh', 'rSh', 'pelvis', 'lHip', 'rHip', 'lElbow', 'lHand', 'rElbow', 'rHand', 'lKnee', 'lFoot', 'rKnee', 'rFoot'];
const N = 16, HEAD = 0, NECK = 1, CHEST = 2, LSH = 3, RSH = 4, PEL = 5, LHIP = 6, LEL = 8, LHA = 9, LKN = 12, LFT = 13;   // (the right side's: hip +1, elbow, hand, knee, foot +2)
const TRUNK = [NECK, CHEST, LSH, RSH, LHIP, LHIP + 1];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const t1 = new V3(), t2 = new V3(), t3 = new V3(), AP = new V3(), AD = new V3(), q1 = new THREE.Quaternion();
const IK = { x: 0, y: 0, z: 0 }, SUP = { x: 0, z: 0, out: 0 }, WALL = { x: 0, y: 0, z: 0, nx: 0, nz: 0 };

// the highest thing to stand on under (x, z), no higher than y
function floorAt(world, x, z, y) {
  let g = 0;
  for (const b of world.boxesNear(x, z)) if (b.max.y > g && b.max.y <= y && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z) g = b.max.y;
  return g;
}
// where the middle joint of a limb goes: from (ax..) to (bx..), bones l1 and l2, bending towards the pole
function ik(ax, ay, az, bx, by, bz, l1, l2, px, py, pz) {
  let dx = bx - ax, dy = by - ay, dz = bz - az; const D = Math.hypot(dx, dy, dz) || 1e-5;
  dx /= D; dy /= D; dz /= D;
  const L = Math.min(D, (l1 + l2) * 0.998), a = clamp((L * L + l1 * l1 - l2 * l2) / (2 * L || 1e-5), -l1, l1), b = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const k = px * dx + py * dy + pz * dz; px -= dx * k; py -= dy * k; pz -= dz * k;
  const P = Math.hypot(px, py, pz) || 1e-5;
  IK.x = ax + dx * a + px / P * b; IK.y = ay + dy * a + py / P * b; IK.z = az + dz * a + pz / P * b;
}

// A hand closed round something: each finger a chain of joints laid round a bar, the thumb round the other side.
// (the same frame as ragdoll.js handGeo: +y to the fingertips, the palm faces the body, the thumb's at -z)
const gripGeos = {};
function gripGeo(sd, far) {
  const key = sd * 2 + far; if (gripGeos[key]) return gripGeos[key]; const m = sd ? 1 : -1, rad = far ? 0.037 : 0.030, cx = -(0.017 + rad), cy = 0.078, parts = [];
  const add = (g, x, y, z) => { g.translate(x, y, z); parts.push(g); }, cap = (x0, y0, x1, y1, z0, z1, r) => { const a = new V3(x0 * m, y0, z0), b = new V3(x1 * m, y1, z1), l = a.distanceTo(b), g = new THREE.CapsuleGeometry(r, l, 3, 7); g.applyQuaternion(q1.setFromUnitVectors(t1.set(0, 1, 0), t2.subVectors(b, a).normalize())); t3.addVectors(a, b).multiplyScalar(0.5); add(g, t3.x, t3.y, t3.z); };
  { const p = new THREE.SphereGeometry(1, 12, 8); p.scale(0.016, 0.048, 0.040); add(p, 0, 0.046, 0); }
  // round the bar from (x, y), a joint at a time; way: 1 over the top (the fingers), -1 under it (the thumb)
  const chain = (x, y, z, dz, lens, r, way) => { let an = Math.atan2(y - cy, x - cx); for (const l of lens) { const R = rad + r * 0.94, R0 = Math.hypot(x - cx, y - cy); let best = an, e = 9; for (let k = 0.05; k < 2; k += 0.02) { const q = an + way * k, X = cx + R * Math.cos(q), Y = cy + R * Math.sin(q), dl = Math.abs(Math.hypot(X - x, Y - y) - l); if (dl < e) { e = dl; best = q; } } const X = cx + R * Math.cos(best), Y = cy + R * Math.sin(best); cap(x, y, X, Y, z, z + dz, r); x = X; y = Y; z += dz; an = best; r *= 0.93; void R0; } };
  for (const [z, k] of [[-0.027, 0.95], [-0.009, 1.04], [0.009, 1], [0.026, 0.84]]) chain(0, 0.092, z, 0, [0.037 * k, 0.026 * k, 0.021 * k], 0.0088, 1);
  chain(-0.004, 0.03, -0.03, -0.006, [0.034, 0.028], 0.0105, -1);
  let n = 0, ni = 0; for (const g of parts) { n += g.attributes.position.count; ni += g.index.count; } const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), U = new Float32Array(n * 2), I = new Uint16Array(ni); let o = 0, oi = 0;
  for (const g of parts) { P.set(g.attributes.position.array, o * 3); Nn.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2); for (let i = 0; i < g.index.count; i++) I[oi++] = g.index.getX(i) + o; o += g.attributes.position.count; g.dispose(); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); G.setAttribute('uv', new THREE.BufferAttribute(U, 2)); G.setIndex(new THREE.BufferAttribute(I, 1)); return (gripGeos[key] = G);
}
const still = () => {}, GRIPD = 0.093, mb1 = new THREE.Matrix4(), q2 = new THREE.Quaternion();

export class Muscle {
  constructor(d) {
    this.d = d; const s = this.s = d.s, R = d.R0 ?? d.mf?.R0 ?? d.R;   // (the clean rest pose: prison and manor people's own moves with their acting)
    this.q = new Array(N).fill(null); this.ok = new Uint8Array(N); this.m = new Float32Array(N);
    this.X = new Float64Array(N * 3); this.V = new Float64Array(N * 3); this.A = new Float64Array(N * 3); this.E = new Float64Array(N * 3); this.L = new Float64Array(N * 3);
    this.O = new Float64Array(N * 3);   // the rest pose, from the pelvis
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) this.O[i * 3 + k] = (R[NAMES[i]][k] - R.pelvis[k]) * s;
    const len = (a, b) => Math.hypot(...R[a].map((v, i) => v - R[b][i])) * s;
    this.th = len('lHip', 'lKnee'); this.sh = len('lKnee', 'lFoot'); this.ua = len('lSh', 'lElbow'); this.fa = len('lElbow', 'lHand'); this.nk = len('neck', 'head');
    this.tall = 0.98 * s; this.footR = d.p.lFoot.r;
    this.u = new V3(0, 1, 0); this.r = new V3(1, 0, 0); this.f = new V3(0, 0, 1);
    this.c = new V3(); this.cv = new V3(); this.uw = new V3(0, 1, 0); this.hw = new V3(0, 1, 0); this.fw = new V3(0, 0, 1); this.rw = new V3(1, 0, 0);
    this.foot = [0, 1].map(i => ({ i, on: false, x: 0, y: 0, z: 0, t: 0, T: 0, fx: 0, fy: 0, fz: 0, tx: 0, tz: 0, up: 0.1 }));
    this.knee = [0, 1].map(i => ({ i, on: false, x: 0, z: 0 }));
    this.grips = [];
    this.mode = null;      // null (the old walking is in charge), 'stand', 'kneel', 'fall', 'lie', 'up', 'hang'
    this.st = 2;           // 2 on their feet, 1 one knee, 0 both, -1 all fours, -2 flat
    this.yaw = d.yaw; this.ease = 1; this.gy = 0; this.sup = 0; this.hp = this.tall;
    this.t = 0; this.calm = 0; this.steps = 0; this.stepT = 9; this.last = 1; this.tone = 1;
    this.dx = 0; this.dz = 1; this.fold = 0; this.guard = 0; this.daze = 0; this.flail = 0; this.lost = 0; this.hitCd = 0; this.fresh = 0;
    this.k0 = { x: 0, z: 0 }; this.strain = 0; this.drop = 0; this.rise = 0; this.strug = 0; this.strugT = 1; this.strugX = 0; this.strugZ = 0; this.thrown = 0; this.by = false; this.told = new Set();
    this.phase = Math.random() * 6; this.upT = 0; this.side = 1; this.how = ''; this.still = 0; this.limpT = 0; this.lk = 0; this.nl = null; this.pitch = 0; this.px = this.pz = 0;
    this.yawV = 0; this.up1 = 0; this.rest = 0; this.tripped = 0; this.out = 0; this.slip = 0; this.easy = false; this.reel = 0; this.choking = 0; this.claw = [null, null]; this.tip = 0; this.tipAxis = new V3(-1, 0, 0); this.cough = 0; this.coughT = 0; this.saved = false; this.gaV = 0;
  }
  get alive() { const d = this.d; return d.alive && d.state !== 'out' && !(d.tased > 0); }
  // how much of their strength they have
  str() { const v = this.d.vit; return clamp(v.strength, 0.25, 1) * (1 - 0.65 * Math.min(1, this.daze)) * (1 - 0.8 * clamp((this.choking - 0.35) * 1.8, 0, 1)) * (this.d.boss ? 1.5 : 1); }
  legs() { const v = this.d.vit; return clamp(1 - 0.55 * Math.max(v.leg('l'), v.leg('r')) - 0.25 * v.level, 0.3, 1); }
  able() { const d = this.d; return d.canStand() && !d.bleedOut && this.daze < 0.8 && this.choking < 0.72; }

  // ---- where everything is
  read(h) {
    const d = this.d, P = d.p, X = this.X, V = this.V;
    let M = 0, cx = 0, cy = 0, cz = 0, vx = 0, vy = 0, vz = 0;
    for (let i = 0, j = 0; i < N; i++, j += 3) {
      const p = this.q[i] = P[NAMES[i]], m = this.m[i] = 1 / p.invMass;
      const pos = p.pos, prev = p.prev;
      X[j] = pos.x; X[j + 1] = pos.y; X[j + 2] = pos.z;
      V[j] = (pos.x - prev.x) / h; V[j + 1] = (pos.y - prev.y) / h; V[j + 2] = (pos.z - prev.z) / h;
      this.ok[i] = p.detached || p.gone || p.pinned ? 0 : p.limp ? 2 : 1;   // (2: on the body, but nothing works it)
      if (p.detached || p.gone) continue;
      M += m; cx += m * X[j]; cy += m * X[j + 1]; cz += m * X[j + 2]; vx += m * V[j]; vy += m * V[j + 1]; vz += m * V[j + 2];
    }
    this.M = M; this.c.set(cx / M, cy / M, cz / M); this.cv.set(vx / M, vy / M, vz / M);
    this.u.subVectors(P.neck.pos, P.pelvis.pos).normalize();
    this.f.crossVectors(t1.subVectors(P.rSh.pos, P.lSh.pos), this.u).normalize();
    this.r.crossVectors(this.u, this.f);
    this.gy = floorAt(d.world, P.pelvis.pos.x, P.pelvis.pos.z, P.pelvis.pos.y + 0.02);
    if (this.gy > 0 && (this.mode === 'stand' || this.mode === 'sat' || this.mode === 'kneel' || this.mode === 'hang')) { const g = this.underfoot(); if (g < this.gy - 0.2) this.gy = g; }   // (a seat or a table under the hips isn't the floor they're on)
    this.A.fill(0); this.E.fill(0);
  }
  // a muscle: part i towards (x, y, z), w = how stiff, cap = its strength (m/s²), moving with (vx, vy, vz)
  pd(i, x, y, z, w, cap, vx, vy, vz, zeta = 0.9) {
    if (this.ok[i] !== 1) return;
    const j = i * 3, X = this.X, V = this.V, k = w * w, c = 2 * zeta * w;
    let ax = k * (x - X[j]) - c * (V[j] - vx), ay = k * (y - X[j + 1]) - c * (V[j + 1] - vy), az = k * (z - X[j + 2]) - c * (V[j + 2] - vz);
    const a = Math.hypot(ax, ay, az); if (a > cap) { const q = cap / a; ax *= q; ay *= q; az *= q; }
    const A = this.A; A[j] += ax; A[j + 1] += ay; A[j + 2] += az;
  }
  // the trunk turned towards uw (up the spine) and fw (out of the chest)
  trunk(w, cap) {
    const X = this.X, V = this.V, O = this.O, uw = this.uw.normalize(), fw = this.fw.addScaledVector(uw, -this.fw.dot(uw)).normalize(), rw = this.rw.crossVectors(uw, fw);
    const px = X[PEL * 3], py = X[PEL * 3 + 1], pz = X[PEL * 3 + 2], vx = V[PEL * 3], vy = V[PEL * 3 + 1], vz = V[PEL * 3 + 2];
    for (let n = 0; n < 6; n++) {
      const i = TRUNK[n], j = i * 3, a = O[j], b = O[j + 1], c = O[j + 2];
      this.pd(i, px + rw.x * a + uw.x * b + fw.x * c, py + rw.y * a + uw.y * b + fw.y * c, pz + rw.z * a + uw.z * b + fw.z * c, w, cap, vx, vy, vz);
    }
  }
  // the head on the neck: up the spine, fwd forward of it
  head(up, fwd, w, cap) {
    const j = NECK * 3, X = this.X, V = this.V, L = this.nk, u = this.u, f = this.f; let x = u.x * up + f.x * fwd, y = u.y * up + f.y * fwd, z = u.z * up + f.z * fwd; const l = Math.hypot(x, y, z) || 1;
    this.pd(HEAD, X[j] + x / l * L, X[j + 1] + y / l * L, X[j + 2] + z / l * L, w, cap, V[j], V[j + 1], V[j + 2]);
  }
  // a hand to a point in the world, the elbow following (sd 0 left, 1 right)
  arm(sd, x, y, z, w, cap) {
    const sh = (LSH + sd) * 3, X = this.X, V = this.V, d = this.d, hand = LHA + sd * 2;
    if (this.ok[hand] !== 1 || d.vit.armsDead) return;
    if (d.clutch && d.clutch.hand === NAMES[hand]) cap *= 0.15;
    const bad = d.vit.arm(sd ? 'r' : 'l'); cap *= 1 - 0.7 * Math.min(1, bad);
    for (const g of this.grips) if (g.limb === (sd ? 'r' : 'l') && g.arm) { cap *= 0.12; }   // (that arm's in your hand)
    const sx = X[sh], sy = X[sh + 1], sz = X[sh + 2], R = (this.ua + this.fa) * 0.97; let dx = x - sx, dy = y - sy, dz = z - sz; const l = Math.hypot(dx, dy, dz);
    if (l > R) { const k = R / l; x = sx + dx * k; y = sy + dy * k; z = sz + dz * k; }
    const o = sd ? 1 : -1, r = this.r, f = this.f, u = this.u;
    ik(sx, sy, sz, x, y, z, this.ua, this.fa, r.x * o * 0.8 - f.x * 0.5 - u.x * 0.7, r.y * o * 0.8 - f.y * 0.5 - u.y * 0.7, r.z * o * 0.8 - f.z * 0.5 - u.z * 0.7);
    this.pd(LEL + sd * 2, IK.x, IK.y, IK.z, w, cap, V[sh], V[sh + 1], V[sh + 2]);
    this.pd(hand, x, y, z, w, cap, V[sh], V[sh + 1], V[sh + 2]);
  }
  // the same, the point given from the shoulders' middle: out to its own side, up the spine, forward
  armB(sd, out, up, fwd, w, cap) {
    const j = NECK * 3, X = this.X, o = (sd ? 1 : -1) * out * this.s, s = this.s, r = this.r, u = this.u, f = this.f;
    this.arm(sd, X[j] + r.x * o + u.x * up * s + f.x * fwd * s, X[j + 1] + r.y * o + u.y * up * s + f.y * fwd * s, X[j + 2] + r.z * o + u.z * up * s + f.z * fwd * s, w, cap);
  }
  // knee bent the way knees bend, between the hip and wherever the foot is
  kneeTo(sd, fx, fy, fz, w, cap, px, py, pz) {
    const hj = (LHIP + sd) * 3, X = this.X, V = this.V;
    ik(X[hj], X[hj + 1], X[hj + 2], fx, fy, fz, this.th, this.sh, px, py, pz);
    this.pd(LKN + sd * 2, IK.x, IK.y, IK.z, w, cap, V[hj] * 0.5, V[hj + 1] * 0.5, V[hj + 2] * 0.5);
  }
  // the foot hung from the hip (nothing under it): out, down the spine's line, forward
  legB(sd, out, down, fwd, w, cap) {
    const hj = (LHIP + sd) * 3, X = this.X, V = this.V, s = this.s, o = (sd ? 1 : -1) * out * s, r = this.r, u = this.u, f = this.f; let py = f.y;
    let x = X[hj] + r.x * o - u.x * down * s + f.x * fwd * s, y = X[hj + 1] + r.y * o - u.y * down * s + f.y * fwd * s, z = X[hj + 2] + r.z * o - u.z * down * s + f.z * fwd * s;
    // on their back nobody holds a foot up in the air: the knee comes up and the sole's flat on the floor
    const top = this.gy + 0.07 * s; if (u.y < 0.6 && f.y > 0.2 && X[hj + 1] - this.gy < 0.35 * s && y > top) { const k = clamp((y - top) / s, 0, 0.35); y = top; x += u.x * k * 0.35 * s; z += u.z * k * 0.35 * s; py = 1.2; }
    ik(X[hj], X[hj + 1], X[hj + 2], x, y, z, this.th, this.sh, f.x + r.x * 0.15 * (sd ? 1 : -1), py, f.z + r.z * 0.15 * (sd ? 1 : -1));
    this.pd(LKN + sd * 2, IK.x, IK.y, IK.z, w, cap, V[hj], V[hj + 1], V[hj + 2]);
    this.pd(LFT + sd * 2, x, y, z, w, cap, V[hj], V[hj + 1], V[hj + 2]);
  }
  // Add it all up. In the air muscles can only bend a body, not move or turn it, so whatever they'd add to its
  // speed or spin is taken out again (sup: how much of them has the floor to push on).
  apply(h, sup) {
    const A = this.A, E = this.E, X = this.X, m = this.m, ok = this.ok, k = 1 - sup, kh = this.st === -2 ? 1 : k;   // (lying down, muscles can roll them over, but not slide or spin them along the floor)
    if (k > 0.01) {
      let M = 0, x = 0, y = 0, z = 0; const c = this.c;
      for (let i = 0, j = 0; i < N; i++, j += 3) if (ok[i]) { M += m[i]; x += m[i] * A[j]; y += m[i] * A[j + 1]; z += m[i] * A[j + 2]; }
      x /= M; y /= M; z /= M;
      let Lx = 0, Ly = 0, Lz = 0, xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0;
      for (let i = 0, j = 0; i < N; i++, j += 3) if (ok[i]) {
        const a = X[j] - c.x, b = X[j + 1] - c.y, e = X[j + 2] - c.z, w = m[i], p = A[j] - x, q = A[j + 1] - y, r = A[j + 2] - z;
        Lx += w * (b * r - e * q); Ly += w * (e * p - a * r); Lz += w * (a * q - b * p);
        xx += w * (b * b + e * e); yy += w * (a * a + e * e); zz += w * (a * a + b * b); xy -= w * a * b; xz -= w * a * e; yz -= w * b * e;
      }
      const D = xx * (yy * zz - yz * yz) - xy * (xy * zz - yz * xz) + xz * (xy * yz - yy * xz);
      let ox = 0, oy = 0, oz = 0;
      if (D > 1e-6) {
        ox = ((yy * zz - yz * yz) * Lx + (xz * yz - xy * zz) * Ly + (xy * yz - xz * yy) * Lz) / D;
        oy = ((yz * xz - xy * zz) * Lx + (xx * zz - xz * xz) * Ly + (xy * xz - xx * yz) * Lz) / D;
        oz = ((xy * yz - yy * xz) * Lx + (xy * xz - xx * yz) * Ly + (xx * yy - xy * xy) * Lz) / D;
      }
      for (let i = 0, j = 0; i < N; i++, j += 3) if (ok[i]) {
        const a = X[j] - c.x, b = X[j + 1] - c.y, e = X[j + 2] - c.z;
        A[j] -= kh * (x + oy * e) - k * oz * b; A[j + 1] -= k * (y + oz * a - ox * e); A[j + 2] -= kh * (z - oy * a) + k * ox * b;
      }
    }
    const hh = h * h;
    for (let i = 0, j = 0; i < N; i++, j += 3) { if (!ok[i] || !(A[j] + A[j + 1] + A[j + 2] + E[j] + E[j + 1] + E[j + 2] < 1e6)) continue; const p = this.q[i].prev; p.x -= (A[j] + E[j]) * hh; p.y -= (A[j + 1] + E[j + 1]) * hh; p.z -= (A[j + 2] + E[j + 2]) * hh; }
  }
  // push on everything above the knees
  lift(ax, ay, az) { const E = this.E; for (let i = 0; i < LKN; i++) { const j = i * 3; E[j] += ax; E[j + 1] += ay; E[j + 2] += az; } }

  // Knees don't bend backwards, hips don't fold back over, legs don't spread like a doll's. Soft, so a limp body flops.
  joints(h) {
    const P = this.d.p, r = this.r, f = this.f;
    for (let sd = 0; sd < 2; sd++) {
      const H = P[sd ? 'rHip' : 'lHip'], K = P[sd ? 'rKnee' : 'lKnee'], F = P[sd ? 'rFoot' : 'lFoot'];
      if (!K.detached && !K.pinned && !K.gone && !K.limp) {
        const tx = (K.pos.x - H.pos.x) / this.th, ty = (K.pos.y - H.pos.y) / this.th, tz = (K.pos.z - H.pos.z) / this.th;
        const b = tx * f.x + ty * f.y + tz * f.z, o = (tx * r.x + ty * r.y + tz * r.z) * (sd ? 1 : -1);
        let k = b < -0.3 ? (-0.3 - b) * this.th * 0.25 : 0; if (k) this.nudge(K, H, f.x * k, f.y * k, f.z * k);
        k = o > 0.62 ? -(o - 0.62) : o < -0.25 ? -0.25 - o : 0; if (k) { k *= this.th * 0.25 * (sd ? 1 : -1); this.nudge(K, H, r.x * k, r.y * k, r.z * k); }
        // nobody folds flat in half: the thigh stops at the belly, and a straight leg well before that
        const u = this.u, w = tx * u.x + ty * u.y + tz * u.z; if (w > 0.72) { k = (0.72 - w) * this.th * 0.25; this.nudge(K, H, u.x * k, u.y * k, u.z * k); }
        if (!F.detached && !F.gone && !F.limp) { const v = (F.pos.x - H.pos.x) * u.x + (F.pos.y - H.pos.y) * u.y + (F.pos.z - H.pos.z) * u.z, q = 0.36 * this.s; if (v > q) { k = (q - v) * 0.2; this.nudge(F, H, u.x * k, u.y * k, u.z * k); } }
        // a dead or limp leg lying with its shin stood up: the hip rolls and it falls flat (the knee's rule would prop it there)
        const gy = this.gy, L9 = this.flop ??= [0, 0]; if ((!this.alive || this.d.state === 'out') && !this.grips.length && K.pos.y < gy + 0.25) { if (L9[sd] < 0.4) L9[sd] = F.pos.y > K.pos.y + 0.1 ? L9[sd] + this.d.world.dt : 0; } else L9[sd] = 0;
        if (!F.detached && !F.gone && !F.limp && L9[sd] < 0.4) {
          // (F - H) x right: the way the knee points
          const ax = F.pos.x - H.pos.x, ay = F.pos.y - H.pos.y, az = F.pos.z - H.pos.z, nx = ay * r.z - az * r.y, ny = az * r.x - ax * r.z, nz = ax * r.y - ay * r.x, l = Math.hypot(nx, ny, nz);
          if (l > 0.05) { const e = ((K.pos.x - H.pos.x) * nx + (K.pos.y - H.pos.y) * ny + (K.pos.z - H.pos.z) * nz) / l; if (e < 0.004) { const g = (0.004 - e) * 0.4 / l; this.nudge(K, F, nx * g, ny * g, nz * g); } }
        }
      }
      const S = P[sd ? 'rSh' : 'lSh'], L = P[sd ? 'rElbow' : 'lElbow'], W = P[sd ? 'rHand' : 'lHand'];
      if (!L.detached && !L.pinned && !L.gone && !L.limp && !W.detached && !W.limp) {
        const ax = W.pos.x - S.pos.x, ay = W.pos.y - S.pos.y, az = W.pos.z - S.pos.z, nx = ay * r.z - az * r.y, ny = az * r.x - ax * r.z, nz = ax * r.y - ay * r.x, l = Math.hypot(nx, ny, nz);
        if (l > 0.12 * this.s) { const e = ((L.pos.x - S.pos.x) * nx + (L.pos.y - S.pos.y) * ny + (L.pos.z - S.pos.z) * nz) / l; if (e > 0.03) { const g = (0.03 - e) * 0.25 / l; this.nudge(L, W, nx * g, ny * g, nz * g); } }
      }
    }
  }
  nudge(p, q, x, y, z) {   // (p one way, q the other: no push on the body as a whole)
    p.pos.x += x * 0.6; p.pos.y += y * 0.6; p.pos.z += z * 0.6; p.prev.x += x * 0.45; p.prev.y += y * 0.45; p.prev.z += z * 0.45;
    if (q.pinned) return; q.pos.x -= x * 0.4; q.pos.y -= y * 0.4; q.pos.z -= z * 0.4; q.prev.x -= x * 0.3; q.prev.y -= y * 0.3; q.prev.z -= z * 0.3;
  }

  // ---- taking over, and handing back
  start(mode) {
    const d = this.d;
    if (this.mode === null) {
      this.yaw = Math.atan2(this.f.x, this.f.z); this.gy = Math.max(0, floorAt(d.world, d.p.pelvis.pos.x, d.p.pelvis.pos.z, d.p.pelvis.pos.y));
      this.hp = d.p.pelvis.pos.y - this.gy; this.st = 2; this.steps = 0; this.stepT = 9; this.lost = 0; this.fold = 0; this.flail = 0; this.strain = 0; this.calm = 0;
      for (const F of this.foot) { const p = d.p[F.i ? 'rFoot' : 'lFoot']; F.on = p.pos.y < this.gy + p.r + 0.06; F.T = 0; F.x = p.pos.x; F.z = p.pos.z; F.y = this.gy; }
      this.knee[0].on = this.knee[1].on = false;
      for (const k of ['stg']) { d[k].vx = d[k].vz = d[k].lx = d[k].lz = d[k].a = 0; }
    }
    this.mode = mode; this.t = 0;
  }
  // steady again: the old walking picks them up, gently
  hand() {
    const d = this.d, P = d.p;
    this.mode = null; this.chair = false; if (!d.pose) d.poseK = 0; this.ease = 0.05; d.state = 'stand'; d.rise = 1; d.downT = 0; d.stun = Math.min(d.stun, 0.25);
    d.root.x = P.pelvis.pos.x; d.root.z = P.pelvis.pos.z; d.yaw = this.yaw; d.base = this.gy; d.phase = 0; d.moveAmt = 0; d.fallDir = null; this.daze = Math.min(this.daze, 0.3);
    if (d.hold && d.faceYaw == null) d.faceYaw = this.yaw;
  }

  grav() { return -this.d.world.gravity; }
  // the nearest place to (x, z) their weight can rest: the soles on the floor and the ground between them
  support(x, z) {
    const a = this.foot[0], b = this.foot[1], A = a.on && !(a.T > 0), B = b.on && !(b.T > 0), s = this.s, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), o = 0.055 * s;
    if (!A && !B) { SUP.x = x; SUP.z = z; SUP.out = 9; return; }
    const p = A ? a : b, q = B ? b : a, ax = p.x + fx * o, az = p.z + fz * o, dx = q.x - p.x, dz = q.z - p.z, l = dx * dx + dz * dz;
    const t = l > 1e-6 ? clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1) : 0, cx = ax + dx * t, cz = az + dz * t;
    const rx = x - cx, rz = z - cz, f = clamp(rx * fx + rz * fz, -0.11 * s, 0.115 * s), w = (this.easy ? 0.2 : A && B ? 0.05 : 0.11) * s, r = clamp(rx * fz - rz * fx, -w, w);   // (easy: a step they chose to take, weight shifted over first)
    SUP.x = cx + fx * f + fz * r; SUP.z = cz + fz * f - fx * r; SUP.out = Math.hypot(x - SUP.x, z - SUP.z);
  }
  // ---- feet: planted ones stay put (and slide if they're dragged), one at a time steps
  feet(h) {
    const X = this.X, leg = this.th + this.sh; let sup = 0;
    for (const F of this.foot) {
      const i = LFT + F.i * 2, p = this.q[i];
      if (this.ok[i] !== 1) { F.on = false; F.T = 0; continue; }
      const floor = floorAt(this.d.world, p.pos.x, p.pos.z, p.pos.y + 0.1);
      if (F.T > 0) {
        F.t += h; const k = Math.min(1, F.t / F.T), e = ease(k), x = lerp(F.fx, F.tx, e), z = lerp(F.fz, F.tz, e), y = lerp(F.fy, this.gy, e) + p.r + F.up * 4 * k * (1 - k);
        // something in the way of it: they've tripped
        if (k > 0.25 && Math.hypot(p.pos.x - F.lx, p.pos.z - F.lz) > 0.11 * this.s) { F.T = 0; F.on = false; this.tripped = 0.3; continue; }
        p.pos.x += (x - p.pos.x) * 0.55; p.pos.y += (y - p.pos.y) * 0.55; p.pos.z += (z - p.pos.z) * 0.55; p.prev.copy(p.pos);
        F.lx = p.pos.x; F.lz = p.pos.z;
        if (k >= 1) { F.T = 0; F.on = p.pos.y < floor + p.r + 0.12; F.x = p.pos.x; F.z = p.pos.z; }
        continue;
      }
      if (F.on) {
        if (p.pos.y > floor + p.r + 0.07 * this.s) { F.on = false; continue; }
        const dx = p.pos.x - F.x, dz = p.pos.z - F.z, l = Math.hypot(dx, dz), sl = 0.035 * this.s;
        if (l > sl) { F.x += dx / l * (l - sl); F.z += dz / l * (l - sl); }
        p.pos.x += (F.x - p.pos.x) * 0.6; p.pos.z += (F.z - p.pos.z) * 0.6; p.prev.x = p.pos.x; p.prev.z = p.pos.z;
        const j = (LHIP + F.i) * 3, D = Math.hypot(X[j] - p.pos.x, X[j + 1] - p.pos.y, X[j + 2] - p.pos.z);
        // the leg's run out: the foot peels off the floor and trails, rather than holding them back by it
        const hx = X[j] - p.pos.x, hz = X[j + 2] - p.pos.z; if (D > leg * 0.985 && hx * this.cv.x + hz * this.cv.z > 0.12 && this.mode === 'stand') { F.on = false; F.off = 0.12; continue; }
        if (X[j + 1] > p.pos.y + 0.15 * this.s) sup = Math.max(sup, clamp((leg * 1.1 - D) / (leg * 0.08), 0, 1));
      } else if ((F.off = (F.off ?? 0) - h) < 0 && p.pos.y < floor + p.r + 0.015) { F.on = true; F.x = p.pos.x; F.z = p.pos.z; }
    }
    this.sup += (sup - this.sup) * 0.35;
    return this.sup;
  }
  step(F, x, z, T, up) {
    const p = this.q[LFT + F.i * 2];
    F.T = T; F.t = 0; F.fx = F.lx = p.pos.x; F.fz = F.lz = p.pos.z; F.fy = p.pos.y - p.r; F.tx = x; F.tz = z; F.up = up * this.s; this.last = F.i;
  }
  get stepping() { return this.foot[0].T > 0 || this.foot[1].T > 0; }

  // ---- ON THEIR FEET: keep the weight over the feet, and when it gets past them, step after it.
  // ga: where the hand has them (a point to lean to), or null. Returns false once they can't save it.
  stand(h, ga, hpW) {
    const d = this.d, s = this.s, X = this.X, V = this.V, g = this.grav(), str = this.str(), legs = this.legs(), c = this.c, cv = this.cv;
    const sup = this.feet(h), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), px = X[PEL * 3], py = X[PEL * 3 + 1], pz = X[PEL * 3 + 2];
    const z = Math.max(0.45 * s, c.y - this.gy), w2 = g / z, w = Math.sqrt(w2);
    const A = this.foot[0], B = this.foot[1], mx = (A.x + B.x) / 2 + fx * 0.055 * s, mz = (A.z + B.z) / 2 + fz * 0.055 * s;
    const one = A.T > 0 || !A.on ? B : B.T > 0 || !B.on ? A : null, rx = one ? one.x + fx * 0.055 * s : mx, rz = one ? one.z + fz * 0.055 * s : mz;
    // press with the side of the feet that stops it
    this.support(rx + (c.x - rx) * 1.4 + cv.x * 1.3 / w, rz + (c.z - rz) * 1.4 + cv.z * 1.3 / w);
    let ax = 0, az = 0;
    if (SUP.out < 9) { ax = w2 * (c.x - SUP.x); az = w2 * (c.z - SUP.z); const a = Math.hypot(ax, az), cap = 8.5 * (1 - 0.75 * this.reel); if (a > cap) { ax *= cap / a; az *= cap / a; }
      // on one foot, hips go over it before the other one leaves the floor: someone steady doesn't topple to that side with every step
      if (one) { const l = ax * fz - az * fx, v = Math.abs(cv.x * fz - cv.z * fx), k = -l * 0.75 * legs * (1 - this.reel) * clamp(1.4 - v * 1.6, 0, 1); ax += fz * k; az -= fx * k; } }
    // where it's all going to end up if nothing's done
    const ex = c.x + cv.x / w, ez = c.z + cv.z / w; this.support(ex, ez); const out = SUP.out, sx = SUP.x, sz = SUP.z, sp = Math.hypot(cv.x, cv.z);
    this.stepT += h;
    if (!this.stepping && sup > 0.2 && out > 0.02 * s && out < 9 && this.stepT > 0.03) {
      let ux = ex - mx, uz = ez - mz; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
      const lat = ux * fz - uz * fx;   // how much of it is to their right
      let F = Math.abs(lat) > 0.65 ? this.foot[lat > 0 ? 1 : 0] : (A.x - mx) * ux + (A.z - mz) * uz < (B.x - mx) * ux + (B.z - mz) * uz ? A : B;
      if (!A.on) F = A; else if (!B.on) F = B;
      const O = F === A ? B : A, T = clamp(0.3 - out * 0.25, 0.19, 0.3) / (0.6 + 0.4 * legs), gr = Math.exp(w * T);
      let tx = sx + (ex - sx) * gr + ux * 0.05 * s - fx * 0.055 * s, tz = sz + (ez - sz) * gr + uz * 0.05 * s - fz * 0.055 * s; const os = (F.i ? 0.07 : -0.07) * s; tx += fz * os; tz -= fx * os;
      if (this.reel > 0.05) { const sh = 0.42 * this.reel * Math.max(0, (tx - c.x) * ux + (tz - c.z) * uz); tx -= ux * sh; tz -= uz * sh; }   // reeling: the steps come late and fall short
      // not further than a leg goes, and not across the other one
      const L = 0.66 * s * legs; let qx = tx - O.x, qz = tz - O.z; const ql = Math.hypot(qx, qz); if (ql > L) { qx *= L / ql; qz *= L / ql; }
      const o = (F.i ? 1 : -1), side = (qx * fz - qz * fx) * o, wide = 0.21 * s; if (side < wide) { qx += fz * o * (wide - side); qz -= fx * o * (wide - side); }
      this.easy = false; this.step(F, O.x + qx, O.z + qz, T, 0.05 + 0.1 * Math.min(1, ql)); this.steps++; this.stepT = 0; this.calm = 0;
    } else if (!this.stepping && sup > 0.8 && out < 0.02 * s && sp < 0.3 && this.stepT > 0.12) {
      // steady, but stood awkwardly: shuffle the feet back under them
      let F = null, far = (ga ? 0.16 : 0.09) * s;
      for (const q of this.foot) { const o = q.i ? 0.12 : -0.12, e = Math.hypot(px + fz * o * s - q.x, pz - fx * o * s - q.z); if (e > far) { far = e; F = q; } }
      if (F) { const o = F.i ? 0.12 : -0.12; this.step(F, px + fz * o * s, pz - fx * o * s, 0.3, 0.045); this.easy = true; this.stepT = 0; } else { this.calm += h; this.steps = 0; }
    } else if (sp > 0.3) this.calm = 0;
    this.out = out; if (!this.stepping) this.easy = false;

    // how far off balance: arms go out, knees give a little
    const bad = clamp(Math.max(out < 9 ? out / (0.3 * s) : 1, (sp - 0.5) / 1.1), 0, 1); this.flail += (bad - this.flail) * Math.min(1, h * 9);
    const want = (hpW ?? this.tall) - (0.05 * this.flail + 0.13 * this.fold + 0.05 * this.daze + (1 - legs) * 0.05) * s;
    // (hips drop into a long step)
    let room = 9; for (const F of this.foot) if (F.on && !(F.T > 0)) { const q = this.q[LFT + F.i * 2].pos, j = (LHIP + F.i) * 3, l = (this.th + this.sh) * 0.985, dx = X[j] - q.x, dz = X[j + 2] - q.z; room = Math.min(room, Math.sqrt(Math.max(0.2 * l * l, l * l - dx * dx - dz * dz)) + q.y - this.gy + 0.03 * s); }
    this.hp += clamp(Math.min(want, Math.max(room, 0.66 * s)) - this.hp, -2.4 * h, 1.3 * h);
    const e = this.hp + this.gy - py, vy = V[PEL * 3 + 1];
    this.lift(ax * sup, sup * clamp(g + 150 * e - 21 * vy, 0, g * 2.4 * legs * Math.max(0.45, str)), az * sup);
    this.E[LKN * 3 + 1] += g * sup; this.E[LKN * 3 + 7] += g * sup;

    // the trunk: upright, or bent the way they're pulled, or folded over a blow
    const uw = this.uw, fw = this.fw; let pitch = this.fold * 1.15 + this.daze * 0.2 + (this.pitch > 0 ? 0.42 : 0);
    if (ga) {
      uw.set(ga.x - px, ga.y - py, ga.z - pz); const l = uw.length() || 1; uw.divideScalar(l); uw.y = Math.max(uw.y, 0.05); uw.y += 0.1 * str;
      const b = uw.x * fx + uw.z * fz; if (b < -0.35) { uw.x += fx * (-0.35 - b); uw.z += fz * (-0.35 - b); }
    } else { const le = 0.07 + 0.16 * this.reel; uw.set(cv.x * le + fx * Math.sin(pitch), Math.cos(pitch), cv.z * le + fz * Math.sin(pitch)); }
    uw.normalize(); const k = uw.x * fx + uw.z * fz, hl = Math.sqrt(Math.max(0.0001, 1 - k * k)); fw.set(fx * hl, -k, fz * hl);
    this.trunk(ga ? 13 : 9, (ga ? 60 : 42) * str * this.tone);
    this.head(1, this.fold * 0.5 + (this.guard > 0 ? 0.45 : 0.06), 13, 60 * this.tone);
    for (let sd = 0; sd < 2; sd++) { const F = this.q[LFT + sd * 2].pos, o = sd ? 0.18 : -0.18; this.kneeTo(sd, F.x, F.y, F.z, 20, 130, fx + fz * o, 0.1, fz - fx * o); }
    return sup;
  }
  // what free arms do while they're up
  arms(h) {
    const s = this.s, d = this.d, t = d.time;
    if (d.bleedOut) return;
    for (let sd = 0; sd < 2; sd++) {
      const fl = this.flail;
      if (this.pitch > 0) { const q = clamp(1.15 - this.pitch * 1.8, 0, 1); this.armB(sd, 0.3 - 0.14 * q, -0.3 + 0.2 * q + (sd ? 0.08 : 0), 0.1 + 0.34 * q, 12, 60); continue; }   // going: hands out to meet the floor
      if (this.cough > 0 && fl < 0.8 && (sd === 0 || this.cough > 1.2)) { const j = NECK * 3, X = this.X, f = this.f, r2 = (sd ? 0.04 : -0.04) * s; this.arm(sd, X[j] + f.x * 0.09 * s + this.r.x * r2, X[j + 1] + 0.015 * s, X[j + 2] + f.z * 0.09 * s + this.r.z * r2, 13, 50); }   // hands to the throat
      else if (this.fold > 0.25) this.armB(sd, 0.05, -0.42, 0.17, 12, 45);                                            // over the belly
      else if (this.guard > 0 && fl < 0.6) this.armB(sd, 0.09, 0.12, 0.2, 14, 55);                               // up in front of the face
      else if (this.grab && fl > 0.15) this.reachWall(sd, h);
      else if (fl > 0.12) { const p = t * 12 + (sd ? 0 : Math.PI); this.armB(sd, 0.3 + 0.22 * fl, -0.35 + 0.35 * fl + Math.sin(p) * 0.24 * fl, 0.05 + Math.cos(p) * 0.24 * fl, 11, 42); }   // windmilling
      else this.armB(sd, 0.25, -0.57, 0.06, 8, 24);
    }
  }
  // a wall, a bar or a table within reach on the way over: a hand goes out to it
  findWall(dx, dz) {
    const X = this.X, j = NECK * 3, x = X[j], y = X[j + 1], z = X[j + 2], s = this.s, R = 0.8 * s; let best = R, got = false;
    for (const b of this.d.world.boxesNear(x, z)) {
      if (b.max.y < this.gy + 0.6 * s || b.min.y > y) continue;
      const qx = clamp(x, b.min.x, b.max.x), qz = clamp(z, b.min.z, b.max.z), ex = qx - x, ez = qz - z, l = Math.hypot(ex, ez);
      if (l < 0.02 || l > best || (ex * dx + ez * dz) / l < 0.35) continue;
      best = l; got = true; WALL.x = qx; WALL.z = qz; WALL.y = Math.min(b.max.y + 0.03, y - 0.12); WALL.nx = -ex / l; WALL.nz = -ez / l;
    }
    for (const [ex, ez, l] of [[1, 0, HALF - x], [-1, 0, HALF + x], [0, 1, HALF - z], [0, -1, HALF + z]]) if (l < best && l > 0 && ex * dx + ez * dz > 0.35) { best = l; got = true; WALL.x = x + ex * l; WALL.z = z + ez * l; WALL.y = y - 0.12; WALL.nx = -ex; WALL.nz = -ez; }
    return got;
  }
  reachWall(sd) {
    const w = this.grab, o = (sd ? 1 : -1) * 0.2 * this.s, x = w.x - w.nz * -o, z = w.z - w.nx * o;
    this.arm(sd, x + w.nx * 0.05, w.y, z + w.nz * 0.05, 15, 70);
    const p = this.q[LHA + sd * 2].pos, l = Math.hypot(p.x - x, p.y - w.y, p.z - z);
    if (l < 0.17 * this.s) {   // got it: it takes some of their weight
      const cv = this.cv, v = cv.x * w.nx + cv.z * w.nz, a = clamp(-v * 5.5, 0, 9) * this.str(); this.lift(w.nx * a, 0, w.nz * a); this.held1 = true;
    }
  }

  // ---- ON THEIR KNEES. st 1: one knee down; 0: both; -1: all fours.
  // ---- SAT DOWN (a chair, a bench, a bar stool): taken hold of there, they stay sat until they're lifted up off it or hauled off the front.
  // Is there a seat under them, and their thighs out along it?
  onSeat() {
    const X = this.X, s = this.s, x = X[PEL * 3], y = X[PEL * 3 + 1], z = X[PEL * 3 + 2], gy = this.underfoot(); let kx = 0, kz = 0, n = 0;
    for (let sd = 0; sd < 2; sd++) { const i = LKN + sd * 2; if (this.ok[i] !== 1) continue; if (X[i * 3 + 1] < y - 0.24 * s) return false; kx += X[i * 3] - x; kz += X[i * 3 + 2] - z; n++; }
    if (!n || Math.hypot(kx, kz) < 0.2 * s * n || y - gy < 0.35 * s || this.u.y < 0.5) return false;
    this.gy = gy; if (!this.d.seated && !this.seatAt(x, y, z)) return false;
    this.yaw = Math.atan2(kx, kz); this.sx = x; this.sz = z; this.sy = y - this.gy; return true;
  }
  underfoot() { const w = this.d.world; let g = 0; for (let sd = 0; sd < 2; sd++) if (this.ok[LFT + sd * 2] === 1) { const p = this.q[LFT + sd * 2].pos; g = Math.max(g, floorAt(w, p.x, p.z, p.y)); } return g; }
  seatAt(x, y, z, wide = 99) { const e = 0.1; for (const b of this.d.world.boxes) if (b.max.x - b.min.x < wide && b.max.z - b.min.z < wide && b.max.y > this.gy + 0.25 && b.max.y < y + 0.03 && b.max.y > y - 0.3 * this.s && x > b.min.x - e && x < b.max.x + e && z > b.min.z - e && z < b.max.z + e) return true; return false; }
  // the back of the chair (the seat's solid, the back's only drawn): nobody goes through it, limp or not, while they're still on the seat
  chairBack() {
    const X = this.X, fx = Math.sin(this.cy), fz = Math.cos(this.cy), dx = X[PEL * 3] - this.s0x, dz = X[PEL * 3 + 2] - this.s0z, on = dx * fx + dz * fz;
    if (on > 0.45 * this.s || on < -0.3 || Math.abs(dx * fz - dz * fx) > 0.3 || X[PEL * 3 + 1] - this.gy0 < 0.4 * this.s) { this.chair = false; return; }
    for (let i = 0; i < LKN; i++) { const p = this.q[i], q = p.pos; if (p.pinned || p.detached) continue; const k = ((q.x - this.s0x) * fx + (q.z - this.s0z) * fz + 0.2 - p.r * 0.5 + (q.y - this.gy0 - 0.5) * 0.12) * -0.35; if (k > 0 && q.y - this.gy0 < 1.2) { q.x += fx * k; q.z += fz * k; p.prev.x += fx * k; p.prev.z += fz * k; } }
  }
  sat(h, ga, Lg) {
    const s = this.s, X = this.X, V = this.V, g = this.grav(), str = this.str(), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), px = X[PEL * 3], py = X[PEL * 3 + 1], pz = X[PEL * 3 + 2];
    // the seat itself: it carries them, and their trousers grip it a bit. Pulled harder than that, they slide
    let dx = px - this.sx, dz = pz - this.sz; const l = Math.hypot(dx, dz), sl = 0.07 * s; if (l > sl) { const k = (l - sl) / l; this.sx += dx * k; this.sz += dz * k; dx *= 1 - k; dz *= 1 - k; }
    // (there's a back to it: they can't be pushed out that way)
    const bk = -((this.sx - this.s0x) * fx + (this.sz - this.s0z) * fz) - 0.05 * s; if (bk > 0) { this.sx += fx * bk; this.sz += fz * bk; dx = px - this.sx; dz = pz - this.sz; }
    this.sup += (1 - this.sup) * 0.3; const sup = this.sup;
    this.lift((-(bk > 0 ? 260 : 170) * dx - 18 * V[PEL * 3]) * sup, sup * clamp(g + 120 * (this.sy + this.gy - py) - 19 * V[PEL * 3 + 1], 0, g * 1.15), (-(bk > 0 ? 260 : 170) * dz - 18 * V[PEL * 3 + 2]) * sup);
    // feet flat in front, knees over them
    for (let sd = 0; sd < 2; sd++) {
      const fi = LFT + sd * 2, ki = LKN + sd * 2, hj = (LHIP + sd) * 3, o = (sd ? 1 : -1) * 0.05 * s, kick = this.strug ? 0.07 * Math.sin(this.d.time * 9 + sd * 2.6) * (1 - this.choking) : 0; if (this.ok[fi] !== 1) continue;
      const drop = Math.max(0, X[hj + 1] - this.gy - 0.07 * s), R = this.upT > 0 ? this.th * 0.98 - Math.hypot(this.sx - this.s0x, this.sz - this.s0z) - 0.1 * s * Math.min(1, this.upT * 4) : this.th * 0.98 + kick, x = X[hj] + fx * R + fz * o, z = X[hj + 2] + fz * R - fx * o, y = this.gy + Math.max(0.06 * s, drop - this.sh * 0.98 + 0.07 * s);
      this.pd(fi, x, y, z, 13, 55 * this.tone, 0, 0, 0); this.kneeTo(sd, x, y, z, 14, 70 * this.tone, fx * 0.5 + fz * o, 1, fz * 0.5 - fx * o); this.E[fi * 3 + 1] += g * 0.5; this.E[ki * 3 + 1] += g * 0.6;
    }
    const uw = this.uw;
    if (ga) {   // the way the hand's moved since it took hold, on top of how they were sitting
      const a = ga.x - px, b = ga.y - py, c = ga.z - pz, o = this.h0 ??= new V3(), u0 = this.u0 ??= new V3(); if (this.hn !== this.grips.length) { this.hn = this.grips.length; u0.copy(this.u).multiplyScalar(Math.max(0.62 * s, Lg)); o.set(a, b, c); this.y0 = ga.y - this.gy; }
      uw.set(a - o.x + u0.x, Math.max(-0.1, b - o.y + u0.y), c - o.z + u0.z).normalize(); uw.y += 0.06 * str;
    } else { const l = 0.06 + (this.lean ?? 0); uw.set(fx * Math.sin(l), Math.cos(l), fz * Math.sin(l)); }
    uw.normalize(); const k = uw.x * fx + uw.z * fz, hl = Math.sqrt(Math.max(0.0001, 1 - k * k)); this.fw.set(fx * hl, -k, fz * hl);
    this.trunk(ga ? 12 : 10, (ga ? 52 : 44) * str * this.tone); this.head(1, 0.1, 12, 50 * this.tone);
    return sup;
  }
  // up out of the chair by themselves: lean out over the feet, then push
  standUp(h) {
    const s = this.s, k = clamp((this.upT += h) / 1.1, 0, 1), a = ease(clamp(k / 0.45, 0, 1)), b = ease(clamp((k - 0.35) / 0.65, 0, 1)), q = h * 0.36 * s * (k > 0.2 && k < 1 ? 1.25 : 0) / 1.1;
    this.lean = 0.75 * a * (1 - b); this.sx += Math.sin(this.yaw) * q; this.sz += Math.cos(this.yaw) * q; this.sy = Math.max(this.sy, lerp(this.sy, 0.9 * s, b * 0.12));
    if (k >= 1 && this.X[PEL * 3 + 1] - this.gy > 0.74 * s) { this.lean = 0; this.offSeat(2); } else if (this.upT > 2.5) { this.lean = 0; this.offSeat(0, this.f.x, this.f.z); }
  }
  // off the seat: onto their feet (2), their knees (1), or the floor (0)
  offSeat(to, hx, hz) {
    const d = this.d, X = this.X; this.rise = this.lost = this.drop = this.strain = 0; this.chair = false; this.hp = X[PEL * 3 + 1] - this.gy; d.seated = false;
    if (to === 2) { this.mode = 'stand'; this.st = 2; this.up1 = 0.75; this.footDown(); d.state = 'stand'; }
    else if (to) { this.kneelDown(1); this.st = 0; const k = clamp(0.34 * this.s + (this.s0x - X[PEL * 3]) * Math.sin(this.yaw) + (this.s0z - X[PEL * 3 + 2]) * Math.cos(this.yaw), Math.min(0.62 * this.s, Math.max(0.12 * this.s, Math.hypot(hx ?? 0, hz ?? 0) - 0.12 * this.s)), 0.62 * this.s); this.slideT = 1.5; this.k0.x = X[PEL * 3] + Math.sin(this.yaw) * k; this.k0.z = X[PEL * 3 + 2] + Math.cos(this.yaw) * k; }
    else { this.fall(hx, hz, 'drag'); d.state = 'down'; d.downT = Math.max(d.downT, 0.8); }
  }
  kneel(h, ga, Lg) {
    const s = this.s, X = this.X, V = this.V, g = this.grav(), str = this.str(), st = this.st, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), K = this.k0;
    const px = X[PEL * 3], py = X[PEL * 3 + 1], pz = X[PEL * 3 + 2], r = this.knee[0].r = 0.052 * s, lead = this.side;   // lead: the leg that's still on its foot when st is 1
    let low = 0;
    for (let sd = 0; sd < 2; sd++) {
      const o = (sd ? 1 : -1) * 0.12 * s, ki = LKN + sd * 2, fi = LFT + sd * 2, k = this.q[ki], f = this.q[fi], F = this.foot[sd], Q = this.knee[sd];
      if (st === 1 && sd === lead) {
        Q.on = false;
        const tx = K.x + fx * 0.4 * s + fz * o, tz = K.z + fz * 0.4 * s - fx * o;
        if (!(F.T > 0) && (!F.on || Math.hypot(F.x - tx, F.z - tz) > 0.2 * s) && this.ok[fi] === 1) this.step(F, tx, tz, 0.26, 0.07);
        this.kneeTo(sd, f.pos.x, f.pos.y, f.pos.z, 18, 110, fx, 0.35, fz); this.E[ki * 3 + 1] += g;
        continue;
      }
      F.on = false; F.T = 0;
      const kx = K.x + fz * o, kz = K.z - fx * o;
      if (this.ok[ki] === 1) {
        const down = k.pos.y < this.gy + r + 0.05 * s;
        if (down) { low++; k.pos.x += (kx - k.pos.x) * 0.12; k.pos.z += (kz - k.pos.z) * 0.12; k.prev.x = k.pos.x; k.prev.z = k.pos.z; k.prev.y = Math.min(k.prev.y, k.pos.y + 0.01); }
        else this.pd(ki, kx, this.gy + r, kz, 15, 75, 0, 0, 0);
      }
      this.pd(fi, k.pos.x - fx * this.sh * 0.93, this.gy + 0.06 * s, k.pos.z - fz * this.sh * 0.93, 14, 60, 0, 0, 0);
    }
    this.feet1(h);   // (the lead foot)
    // the hips: over the knees, or sat back towards the heels when the hand wants the head low
    let hp = st === 1 ? 0.54 * s : st === 0 ? 0.485 * s : 0.46 * s, b = st === 1 ? 0.1 * s : st === 0 ? -0.03 * s : 0.02 * s, o = 0;
    if (ga) {
      const y = ga.y - this.gy; if (st === 0) hp = clamp(y - Lg * 0.25, 0.33 * s, 0.49 * s);
      const need = Math.sqrt(Math.max(0, Lg * Lg - (y - hp) * (y - hp))), ax = (ga.x - K.x) * fx + (ga.z - K.z) * fz;
      b = clamp(ax - need, -0.34 * s, 0.16 * s); o = clamp((ga.x - K.x) * fz - (ga.z - K.z) * fx, -0.16 * s, 0.16 * s);
      // dragged along on their knees
      const over = ax - need - b, oo = (ga.x - K.x) * fz - (ga.z - K.z) * fx - o, l = Math.hypot(over, oo); this.slip = l;
      if (l > 0.02) { const q = Math.min(1.1 * h, l) / l; K.x += (fx * over + fz * oo) * q; K.z += (fz * over - fx * oo) * q; }
    }
    if (this.slideT > 0) { this.slideT -= h; if (this.seatAt(px, py, pz)) hp = Math.max(hp, py - this.gy + 0.05 * s); }   // (coming off a chair: over the edge of it first)
    this.hp += clamp(hp - this.hp, -2.6 * h, 0.9 * h);
    const on = low || this.foot[lead].on ? 1 : 0; this.sup += (on - this.sup) * 0.3; const sup = this.sup;
    const wx = K.x + fx * b + fz * o, wz = K.z + fz * b - fx * o, vx = V[PEL * 3], vy = V[PEL * 3 + 1], vz = V[PEL * 3 + 2];
    let ax = 70 * (wx - px) - 14 * vx, az = 70 * (wz - pz) - 14 * vz; const a = Math.hypot(ax, az), cap = 13 * str; if (a > cap) { ax *= cap / a; az *= cap / a; }
    this.lift(ax * sup, sup * clamp(g + 120 * (this.hp + this.gy - py) - 19 * vy, 0, g * 2.2 * Math.max(0.5, str)), az * sup);
    // the trunk
    const uw = this.uw; let pitch = st === 1 ? 0.22 : st === 0 ? 0.16 + 0.3 * this.daze : 1.36; pitch = Math.max(pitch, this.fold);
    if (ga) { uw.set(ga.x - px, ga.y - py, ga.z - pz).normalize(); if (st > -1) uw.y += 0.12 * str; } else uw.set(fx * Math.sin(pitch), Math.cos(pitch), fz * Math.sin(pitch));
    uw.normalize(); const k = uw.x * fx + uw.z * fz, hl = Math.sqrt(Math.max(0.0001, 1 - k * k)); this.fw.set(fx * hl, -k, fz * hl);
    this.trunk(ga ? 13 : 10, (ga ? 60 : 46) * str * this.tone);
    this.head(1, st === -1 ? -0.35 : 0.1, 12, 50 * this.tone);
    return sup;
  }
  feet1(h) { const F = this.foot[this.side], O = this.foot[1 - this.side], k = this.sup; if (this.st !== 1) return; O.on = false; O.T = 0; this.feet(h); this.sup = k; }
  // hands on the floor under the shoulders, taking the weight
  prop(h, out = 0.2, fwd = 0.06) {
    const X = this.X, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), s = this.s; let n = 0;
    for (let sd = 0; sd < 2; sd++) {
      const j = (LSH + sd) * 3, o = (sd ? 1 : -1) * (out - 0.19) * s; this.arm(sd, X[j] + fz * o + fx * fwd * s, this.gy + 0.04, X[j + 2] - fx * o + fz * fwd * s, 14, 60);
      const i = LHA + sd * 2; if (this.ok[i] === 1 && this.q[i].pos.y < this.gy + 0.1 * s) { n++; const p = this.q[i]; p.prev.x += (p.pos.x - p.prev.x) * 0.5; p.prev.z += (p.pos.z - p.prev.z) * 0.5; }
    }
    return n;
  }

  // ---- GOING OVER. how: 'over' (lost their balance), 'buckle' (legs gone), 'limp' (out cold), 'fold', 'thrown', 'drag'
  fall(dx, dz, how = 'over') {
    const l = Math.hypot(dx, dz); if (l > 0.01) { this.dx = dx / l; this.dz = dz / l; } else { this.dx = -this.f.x; this.dz = -this.f.z; }
    if (this.mode === null) this.start('fall'); this.mode = 'fall'; this.t = 0; this.how = how; this.still = 0; this.sup = 0; this.st = -2; this.drop = this.strain = this.rise = 0;
    for (const F of this.foot) F.T = 0; this.pitch = 0;
  }
  falling(h) {
    const s = this.s, X = this.X, V = this.V, f = this.f, r = this.r, u = this.u, how = this.how, d = this.d, g = this.grav();
    this.sup = 0; this.t += 0;
    const tone = (how === 'limp' ? 0 : how === 'buckle' ? 0.35 : 1) * this.str() * this.tone, py = X[PEL * 3 + 1] - this.gy, up = X[CHEST * 3 + 1] - this.gy;
    const b = this.dx * f.x + this.dz * f.z, prone = u.y < 0.6 && f.y < -0.25, flat = (py < 0.28 * s || prone && py < 0.42 * s && this.t > 0.7) && up < 0.4 * s;
    if (tone > 0.03) {
      const front = b > 0.35, back = b < -0.35, k = clamp(this.t / 0.15, 0.3, 1) * tone, air = X[PEL * 3 + 1] - this.gy > 1.15 * s || how === 'thrown' && this.t < 1.2 && !flat;
      for (let sd = 0; sd < 2; sd++) {
        if (air) {   // nothing under them: arms and legs going everywhere
          const p = d.time * 9 + (sd ? 0 : 2.4); this.armB(sd, 0.4, -0.08 + 0.34 * Math.sin(p), 0.16 + 0.32 * Math.cos(p), 8, 24 * tone);
          this.legB(sd, 0.16, 0.56 + 0.16 * Math.sin(p + 1), 0.2 + 0.36 * Math.cos(p), 7, 18 * tone);
        } else {
          // knees give, feet trail; then hands out to where they're going to land
          if (prone) this.legB(sd, 0.13, 0.84, -0.04, 8, 24 * tone); else if (front) this.legB(sd, 0.12, 0.7, -0.22, 8, 20 * tone); else if (back) this.legB(sd, 0.14, 0.52, 0.46, 9, 26 * tone); else if (sd === (this.dx * r.x + this.dz * r.z > 0 ? 1 : 0)) this.legB(sd, 0.2, 0.5, 0.34, 9, 26 * tone); else this.legB(sd, 0.1, 0.7, 0.12, 8, 22 * tone);
          const j = (LSH + sd) * 3, o = (sd ? 1 : -1) * 0.13 * s;
          if (flat) this.armB(sd, 0.2, 0.06, 0.2, 7, 18 * tone);
          else if (front || prone) this.arm(sd, X[j] + this.dx * 0.34 * s + r.x * o, Math.max(this.gy + 0.04, X[j + 1] - 0.45 * s), X[j + 2] + this.dz * 0.34 * s + r.z * o, 15, 75 * k);
          else if (back) this.arm(sd, X[j] + this.dx * 0.28 * s + r.x * o * 1.5, this.gy + 0.05, X[j + 2] + this.dz * 0.28 * s + r.z * o * 1.5, 13, 55 * k);
          else this.arm(sd, X[j] + this.dx * 0.36 * s + r.x * o, this.gy + 0.05, X[j + 2] + this.dz * 0.36 * s + r.z * o, 14, 62 * k);
        }
        // a hand that's down takes some of the fall
        const p = this.q[LHA + sd * 2], cy = V[NECK * 3 + 1];
        if (!flat && this.ok[LHA + sd * 2] === 1 && p.pos.y < this.gy + 0.09 * s && cy < 0 && u.y < 0.8) { const a = clamp(-cy * 9, 0, 15) * tone; for (const i of [NECK, CHEST, LSH, LSH + 1, HEAD]) this.E[i * 3 + 1] += a; }
      }
      this.head(1, back ? 0.75 : front ? -0.3 : 0.2, 12, 45 * tone);   // chin in going backwards, face kept up going forwards
      // the trunk stiffens, and turns a little to take it on a shoulder
      if (how === 'fold') { this.uw.copy(u); }
    }
    this.apply(h, 0);
    const sp = Math.hypot(this.cv.x, this.cv.y, this.cv.z); this.t += h;
    this.still = flat && sp < 0.75 ? this.still + h : Math.max(0, this.still - h);
    if (this.still > 0.16 || this.t > 4) { this.mode = 'lie'; this.t = 0; this.thrown = 0; this.by = false; this.told.clear(); }
  }
  // ---- DOWN: holding what hurts, covering up, twisting about
  lying(h) {
    const s = this.s, X = this.X, f = this.f, u = this.u, d = this.d, str = this.str() * this.tone, hurt = clamp(d.vit.level + this.guard * 0.5, 0, 1), up = f.y > 0.35, t = d.time;
    this.sup = 0.35; this.st = -2; if (d.vit.writhe !== still) d.vit.writhe = still;   // (its random kicks walked people along the floor; the rolling and curling up below does it instead)
    const tone = str * (this.how === 'limp' && this.t < 1 ? 0.1 : 1) * clamp(this.t * 2.5, 0.15, 1), sq = Math.sin(t * 1.7 + this.phase) * (1 + 2.2 * hurt);
    for (let sd = 0; sd < 2; sd++) {
      const curl = Math.max(hurt * 0.8, this.guard > 0 ? 0.9 : 0);
      if (this.guard > 0) this.armB(sd, 0.1, 0.2, 0.14, 11, 40 * tone);   // arms round the head
      else if (up) this.armB(sd, 0.22 - 0.1 * curl, -0.4 + 0.1 * curl, 0.14, 6, 13 * tone); else this.armB(sd, 0.26, 0.02 + 0.06 * sq, 0.08, 6, 13 * tone);
      this.legB(sd, 0.13 - 0.05 * curl, lerp(0.8 - (sd ? 0.12 : 0.02) - 0.04 * sq, 0.36, curl), lerp(up ? 0.16 : 0.03, 0.42, curl) + (sd ? 0.08 : 0), 6, (9 + 14 * curl) * tone);
    }
    this.head(1, up ? 0.25 : -0.12, 8, 18 * tone);
    if (hurt > 0.3 && !d.vit.legsDead) {   // rolling to and fro with it
      const a = Math.sin(t * 2.1 + this.phase) * 2.6 * hurt * tone, r = this.r; this.E[LSH * 3 + 1] += a * 2; this.E[LSH * 3 + 4] -= a * 2; this.E[LHIP * 3 + 1] += a; this.E[LHIP * 3 + 4] -= a;
    }
    this.apply(h, this.sup); this.t += h;
  }
  // ---- GETTING UP: over onto the front, hands under, knees under, one foot, up.
  getup(h) {
    const s = this.s, X = this.X, f = this.f, u = this.u, d = this.d, str = this.str(), rate = (0.6 + 0.4 * str) * (d.fight || d.boss ? 1.6 : 1) * (1 - 0.35 * this.daze);
    this.upT += h * rate;
    if (this.st < 0) {   // shifting about down there isn't skating: only so fast over the floor
      const v = Math.hypot(this.cv.x, this.cv.z); if (v > 0.45) { const q = -Math.min(14, 12 * (v - 0.45)) / v, E = this.E; for (let i = 0; i < N; i++) { E[i * 3] += this.cv.x * q; E[i * 3 + 2] += this.cv.z * q; } }
    }
    if (this.st === -2) {
      this.sup = Math.min(1, this.sup + h * 4);
      if (f.y > -0.5 && this.upT < (f.y > 0 ? 3 : 1.7)) {
        // roll: the far shoulder thrown across, the same knee after it
        const ux = u.x, uz = u.z, l = Math.hypot(ux, uz) || 1; this.uw.set(ux / l, 0.05, uz / l);
        const a = Math.atan2(f.y, (this.r.y > 0 ? 1 : -1) * Math.hypot(f.x, f.z)); if (this.upT < 0.03) this.side = this.r.y > 0 ? 0 : 1;
        const o = this.side ? 1 : -1, sx = uz / l * o, sz = -ux / l * o; let c = f.x * sx + f.z * sz, y = f.y;   // the chest's way round, in the plane across the spine
        let an = Math.atan2(c, y) + 0.95; if (an < 0.95 && an > -1) an = Math.max(an, 0.9); an = Math.min(an, Math.PI);
        this.fw.set(sx * Math.sin(an), Math.cos(an), sz * Math.sin(an));
        this.trunk(9, 46 * str);
        this.legB(this.side, 0.0, 0.5, 0.4, 9, 30 * str); this.legB(1 - this.side, 0.1, 0.8, 0.1, 7, 20 * str);
        this.armB(this.side, -0.12, -0.05, 0.35, 10, 34 * str); this.armB(1 - this.side, 0.22, -0.1, 0.15, 7, 20 * str); this.head(1, 0.25, 9, 24);
        if (this.upT > 0.45) {   // not over yet: they shove off the floor with the near arm and heel
          const a = clamp((this.upT - 0.45) * 14, 0, 12) * str * clamp(an - Math.atan2(c, y), 0, 1), n = this.side, E = this.E; for (const b of [LSH, LHIP]) { E[(b + 1 - n) * 3 + 1] -= a * 0.5; E[(b + n) * 3 + 1] += a * 1.5; }
        }
        this.lift(0, 2.5 * str, 0); this.apply(h, 0.6); return false;
      }
      // face down: which way are they pointing, and up onto hands and knees
      this.yaw = Math.atan2(u.x, u.z); this.st = -1; this.upT = 0; this.hp = Math.max(0.1 * s, X[PEL * 3 + 1] - this.gy); this.k0.x = X[PEL * 3]; this.k0.z = X[PEL * 3 + 2]; this.side = Math.random() < 0.5 ? 0 : 1;
    }
    if (this.st === -1) {
      const n = this.kneel(h, null, 0); this.prop(h); this.apply(h, n);
      if (this.upT > 0.75 && X[PEL * 3 + 1] - this.gy > 0.36 * s) { this.st = 1; this.upT = 0; }
      else if (this.upT > 2.2) { this.st = 1; this.upT = 0; }
      return false;
    }
    if (this.st === 1) {
      const n = this.kneel(h, null, 0), L = this.side;
      // a hand on the knee to push off it, the other for balance
      const kn = this.q[LKN + L * 2].pos; if (this.upT > 0.2) this.arm(L, kn.x, kn.y + 0.06, kn.z, 11, 40); else this.prop(h); this.armB(1 - L, 0.28, -0.45, 0.12, 8, 26);
      this.apply(h, n);
      if (this.upT > 0.62) { this.st = 2; this.upT = 0; this.mode = 'stand'; this.rising(); return true; }
    }
    return false;
  }
  // from the knees to the feet: the back foot comes up under them
  rising() {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), L = this.foot[this.side], O = this.foot[1 - this.side], o = (O.i ? 1 : -1) * 0.23 * this.s;
    if (!L.on) { const p = this.q[LFT + L.i * 2].pos; L.x = p.x; L.z = p.z; L.on = true; L.T = 0; }
    this.st = 2; this.steps = 0; this.stepT = 0; this.calm = 0; this.flail = 0; this.lost = 0; this.up1 = 0.75;
    this.step(O, L.x + fz * o - fx * 0.06 * this.s, L.z - fx * o - fz * 0.06 * this.s, 0.42, 0.07);
  }

  // ==== on their own two feet (nobody holding them)
  free(h) {
    const d = this.d; this.clock(h);
    if (this.mode === 'kneel') {   // let go of while they were on their knees: they stay there a bit
      const n = this.kneel(h, null, 0); this.st < 0 ? this.prop(h) : this.arms(h); this.apply(h, n); this.save(h);
      if ((this.rest -= h) <= 0 && this.able()) { this.mode = 'up'; this.upT = 0; if (this.st === 0) this.st = 1; d.state = 'down'; d.downT = 0; }
      return;
    }
    if (this.mode === 'sat') {   // let go of in their chair: they sit there getting their breath, then carry on (or get up, if they've had enough of sitting)
      const n = this.sat(h, null, 0); this.arms(h); this.apply(h, n); this.save(h);
      if ((this.rest -= h) <= 0 && this.able() && this.cough <= 0) { if (d.seated) this.hand(); else this.standUp(h); }
      return;
    }
    if (this.mode !== 'stand') { d.state = 'down'; return this.down(h); }
    if (this.up1 > 0) this.up1 -= h;
    this.yaw += this.yawV * h; this.yawV *= Math.exp(-h * 4);
    const sp = Math.hypot(this.cv.x, this.cv.z); this.grab = this.flail > 0.15 && this.findWall(this.cv.x / (sp || 1), this.cv.z / (sp || 1)) ? WALL : null;
    if (this.pitch > 0) {   // sent flying from behind: running to keep their feet under them, and not managing it
      this.pitch -= h; this.reel = Math.max(this.reel, 0.4); for (const i of [HEAD, NECK, CHEST, LSH, LSH + 1]) { this.E[i * 3] += this.px * 3.4; this.E[i * 3 + 2] += this.pz * 3.4; }
      if (this.pitch <= 0 || this.u.y < 0.5) { this.pitch = 0; const v = Math.max(1.1, sp * 0.5); topple(d, this.px * v, this.pz * v); return; }
    }
    const n = this.stand(h, null, null); this.arms(h); this.apply(h, n); this.save(h);
    const py = this.X[PEL * 3 + 1] - this.gy, up = this.u.y;
    const gone = this.tripped > 0 && sp > 0.7 || this.out > (this.stepping ? 0.95 : 0.7) * this.s && this.out < 9 || this.steps > 8 || (this.up1 > 0 ? 0 : py < 0.6 * this.s || up < 0.5 - this.fold * 0.5) || n < 0.15 && (this.lost += h) > 0.26;
    if (n > 0.3) this.lost = 0;
    if (gone) { d.state = 'down'; d.downT = Math.max(d.downT, 1.1 + Math.random() * 0.9); this.fall(this.cv.x, this.cv.z, 'over'); return; }
    if (!this.able()) { d.knockdown(1.2); return; }
    if (this.calm > 0.3 && this.fold < 0.08 && this.guard <= 0 && this.cough <= 0 && this.daze < 0.35 && up > 0.95 && py > 0.88 * this.s) this.hand();
  }
  down(h) {
    const d = this.d; this.clock(h);
    if (this.mode === null || this.mode === 'stand' || this.mode === 'kneel' || this.mode === 'hang') this.fall(this.cv.x - this.f.x * 0.2, this.cv.z - this.f.z * 0.2, 'buckle');
    d.downT -= h;
    if (this.mode === 'fall') this.falling(h);
    else if (this.mode === 'up') { if (this.getup(h)) { d.state = 'stand'; d.rise = 1; } else if (!this.able()) { this.mode = 'lie'; this.t = 0; d.downT = 1; } }
    else {
      this.lying(h);
      if (d.downT <= 0 && this.t > 0.25) {
        if (!d.canStand()) { d.state = 'crawl'; this.mode = null; this.ease = 1; }
        else if (d.bleedOut || this.daze > 0.75 || d.vit.failRise()) d.downT = 1.2 + Math.random() * 1.6;
        else { this.mode = 'up'; this.upT = 0; this.st = -2; }
      }
    }
    this.save(h);
  }
  clock(h) {
    this.fold = Math.max(0, this.fold - h * 0.85); this.guard = Math.max(0, this.guard - h); this.daze = Math.max(0, this.daze - h * 0.22); this.tone = Math.min(1, this.tone + h * 1.7); this.reel = Math.max(0, this.reel - h * 0.75 * this.str());
    if (!this.grips.length && this.choking > 0) this.choking = Math.max(0, this.choking - h * 0.16);
    if (this.cough > 0) { this.cough -= h; if ((this.coughT -= h) <= 0) { this.coughT = 0.55 + Math.random() * 0.8; this.fold = Math.max(this.fold, 0.22 + Math.random() * 0.2); this.d.constructor.say?.(this.d, 'cough'); } } this.tripped = Math.max(0, (this.tripped ?? 0) - h); this.fresh = Math.max(0, this.fresh - h);
  }
  // what their speed ought to be next tick, if nothing's in the way (see landings)
  save(h) { const L = this.L, V = this.V, A = this.A, E = this.E; for (let j = 0; j < N * 3; j++) L[j] = V[j] + (A[j] + E[j]) * h; const g = this.grav() * h; for (let j = 1; j < N * 3; j += 3) L[j] -= g; this.saved = true; }

  // ==== HELD. Where the hand has them decides everything: high and they stay up, lower and they bend,
  // then a knee goes, then both, then hands, then flat. Away and they step after it.
  // The point that's being pulled, where it should be, and how long the body is from the hips to it.
  anchor() {
    let n = 0, x = 0, y = 0, z = 0, nat = 0, back = false, leg = null; const X = this.X, s = this.s;
    for (const g of this.grips) {
      if (g.loose) continue;
      if (g.leg) { leg = g; continue; }
      let ax = g.ax.x, ay = g.ax.y, az = g.ax.z, na = g.nat;
      if (g.arm) {   // by the arm: nothing until it's pulled straight, then the shoulder goes with it
        const j = (LSH + (g.limb === 'r' ? 1 : 0)) * 3, dx = X[j] - ax, dy = X[j + 1] - ay, dz = X[j + 2] - az, l = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, g.slack / l);
        ax += dx * k; ay += dy * k; az += dz * k; na = this.tall + this.O[LSH * 3 + 1];
        if (l < g.slack) ay = Math.max(ay, Math.min(this.gy + na, g.ax.y + g.slack));
      }
      x += ax; y += ay; z += az; nat += na; n++; back ||= g.back;
    }
    this.legGrip = leg; if (!n) return null;
    const a = this.ga ??= new V3(), was = this.gaY; a.set(x / n, y / n, z / n); this.nat = nat / n; this.back = back; this.gaY = a.y; this.gaV = was === undefined ? 0 : a.y - was; return a;
  }
  // how far down the hand wants them, in stances
  level(y, Lg) {
    const k = clamp(Lg / (0.7 * this.s), 0, 1), s = this.s, at = (a, b) => lerp(a, b, k) * s, up = this.st;
    const A = at(0.74, 1.0) + (up < 2 ? at(0.1, 0.24) : 0), B = at(0.54, 0.80) + (up < 1 ? 0.08 * s : 0), C = at(0.36, 0.56) + (up < 0 ? 0.08 * s : 0), D = at(0.2, 0.27) + (up < -1 ? 0.07 * s : 0);
    return y > A ? 2 : y > B ? 1 : y > C ? 0 : y > D ? -1 : -2;
  }
  held(h) {
    const d = this.d, s = this.s, X = this.X, str = this.str(); this.clock(h); d.stun = 0.5;
    const ga = this.anchor(), leg = this.legGrip, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    if (this.mode === null) this.start('stand');
    this.struggle(h); this.choke(h); if (d.state === 'out') { this.save(h); return; } if (d.choked) this.loll(h);
    if (d.state === 'down' && d.downT > 0) d.downT -= h;
    if (!ga) return this.byLeg(h, leg);
    const y = ga.y - this.gy, Lg = Math.max(0.02, this.nat - this.tall), want = this.level(y, Lg), px = X[PEL * 3], pz = X[PEL * 3 + 2], able = this.able();
    const hx = ga.x - px, hz = ga.z - pz, far = Math.hypot(hx, hz);
    // they turn to face whoever's got them by the front, or get backed along by the hair
    if (far > 0.26 * s && this.mode !== 'sat' && this.mode !== 'fall' && this.mode !== 'lie') { const a = angle(Math.atan2(hx, hz) + (this.back ? Math.PI : 0) - this.yaw), w = 2.2 * h * clamp((far / s - 0.26) / 0.25, 0, 1) * (this.mode === 'kneel' ? 0.4 : 1); if (Math.abs(a) > 0.35 && Math.abs(a) < 2.2) this.yaw += clamp(a, -w, w); }
    switch (this.mode) {
      case 'up': this.mode = this.st === 2 ? 'stand' : this.st < -1 ? 'lie' : 'kneel'; break;
      case 'stand': {
        const n = this.stand(h, ga, clamp(y - Lg * 0.24, 0.7 * s, this.tall + (y > this.nat + 0.02 * s ? 0.06 * s : 0))); this.clutchAt(h, ga, y); this.apply(h, n);
        const on = this.foot[0].on || this.foot[1].on || this.stepping;
        if (!on && n < 0.12) { this.mode = 'hang'; this.t = 0; break; }
        // how long they can stand bent double before a knee goes
        const tired = lerp(0.84, 1.2, clamp(Lg / (0.7 * s), 0, 1)) * s;
        this.strain = y < tired ? this.strain + h * (0.5 + (tired - y) / s * 5) / (0.4 + 0.6 * str) : Math.max(0, this.strain - h);
        this.drop = want < 2 ? this.drop + h * (this.gaV < -0.014 ? 2.5 : 1) : Math.max(0, this.drop - h * 2);
        const bk = (hx * fx + hz * fz) < -0.22 * s || this.back && want < 2;
        if (bk && (want < 2 || far > 0.5 * s)) this.lost += h * (far > 0.5 * s ? 1.5 : 1); else if (far > 0.95 * s || n < 0.2) this.lost += h; else this.lost = Math.max(0, this.lost - h * 2);
        if (this.lost > 0.28 || !able) { this.fall(hx, hz, able ? 'drag' : 'buckle'); d.state = 'down'; d.downT = Math.max(d.downT, 0.8); break; }
        if (this.strain > 1 || this.drop > 0.12 + 0.2 * str) this.kneelDown(want);
        break;
      }
      case 'sat': {
        const n = this.sat(h, ga, Lg), py = X[PEL * 3 + 1] - this.gy, up = y - (this.hn === this.grips.length ? this.y0 : y), out = hx * Math.sin(this.yaw) + hz * Math.cos(this.yaw); this.clutchAt(h, ga, y); this.apply(h, n); d.state = 'stand';
        this.rise = up > 0.09 * s || py > this.sy + 0.12 * s ? this.rise + h : 0;   // lifted: up onto their feet
        this.lost = this.seatAt(px, X[PEL * 3 + 1], pz) || d.seated && Math.hypot(px - this.s0x, pz - this.s0z) < 0.2 * s ? 0 : this.lost + h;   // dragged off it
        if (this.rise > 0.12 && able) this.offSeat(2);
        else if (this.lost > 0.05 || out > 0.62 * s && this.sup > 0.5 && y > 0.95 * s) { if (y > 0.95 * s && able) this.offSeat(2); else if (this.lost > 0.05) this.offSeat(y > 0.5 * s && able && this.u.x * Math.sin(this.yaw) + this.u.z * Math.cos(this.yaw) > -0.3 ? 1 : 0, hx, hz); }
        else if (y < 0.62 * s && out > 0.4 * s) { if ((this.drop += h) > 0.3) this.offSeat(able ? 1 : 0, hx, hz); } else this.drop = 0;   // face down past their knees: off the front of it, onto them
        break;
      }
      case 'kneel': {
        const n = this.kneel(h, ga, Lg); this.clutchAt(h, ga, y); this.apply(h, n);
        this.drop = want < this.st ? this.drop + h * (this.gaV < -0.014 ? 2.5 : 1) : 0; this.rise = want > this.st ? this.rise + h : 0;
        if (!able && this.st > -1) this.drop += h;
        if (this.slip > 0.5 * s) this.lost += h; else this.lost = Math.max(0, this.lost - h);
        if (this.drop > 0.13 + 0.07 * str) { this.drop = 0; this.st--; if (this.st < -1) { this.mode = 'lie'; this.t = 0; this.how = ''; } }
        else if (this.rise > 0.22 && able) { this.rise = 0; if (++this.st === 2) { this.mode = 'stand'; this.rising(); } }
        else if (this.lost > 0.35) this.fall(hx, hz, 'drag');
        d.state = this.st === 2 ? 'stand' : 'down'; if (d.state === 'down') d.downT = Math.max(d.downT, 0.4);
        break;
      }
      case 'hang': this.hang(h); if (y < this.nat + 0.02 * s && this.footDown()) { if (able) { this.mode = 'stand'; this.st = 2; this.lost = 0; this.hp = X[PEL * 3 + 1] - this.gy; d.state = 'stand'; } else this.fall(0, 0, 'buckle'); } break;
      case 'fall':
        this.falling(h);
        // hauled back up before they're down, or stood up again off the floor
        if (this.t > 0.45 && able) this.regain(y, want);
        break;
      default: {   // flat out with a hand holding them there: pushing up, twisting
        this.lying(h);
        if (want > -2) this.rise += h; else this.rise = 0;
        if (this.rise > 0.25 && able && this.f.y < 0.2) { this.rise = 0; this.mode = 'kneel'; this.st = -1; this.yaw = Math.atan2(this.u.x, this.u.z); this.hp = X[PEL * 3 + 1] - this.gy; this.k0.x = px; this.k0.z = pz; }
        else if (this.rise > 0.3 && able) this.regain(y, want);
      }
    }
    this.save(h);
  }
  // A hand round the throat. The harder it's squeezed, the quicker they go: fighting it, then weaker, then the
  // knees, then nothing.
  choke(h) {
    const d = this.d; let q = 0; for (const g of this.grips) if (g.kind === 'neck' && !g.loose) q += g.h.ctrl ? clamp(((g.h.gripV ?? 1) - 0.45) * 2, 0, 1) : 1;
    d.choked = q > 0.3 && !d.bleedOut; if (!d.choked) { d.chokeT = Math.max(0, d.chokeT - h * 0.5); this.choking = Math.max(0, this.choking - h * 0.12); return; }
    d.chokeT += h; this.choking += h * Math.min(1.4, q) * (d.boss ? 0.05 : 0.15);
    const say = d.constructor.say; if ((this.coughT -= h) <= 0) { this.coughT = 1.1 + Math.random() * 1.6; if (d.chokeT > 0.6) say?.(d, 'choke'); }
    if (this.choking >= 1 && !d.boss) { this.slump = this.mode === 'sat'; d.state = 'out'; d.outT = 9 + Math.random() * 4; d.chokeT = 0; this.choking = 0.5; this.mode = 'fall'; this.how = 'limp'; say?.(d, 'passout'); }
  }
  // how the head goes with a hand on the throat: forced back, thrashing, then lolling to one side
  // Dead weight on the end of somebody's arm. One hand can't keep it up: it drags the arm down until the knees are on the floor;
  // the head falls over to one side and forward, over the hand. (Two hands hold it. A hand that's moving fast is throwing.)
  // (nothing left in the neck: how far the head's allowed over. 0: as they were made, 1: all the way)
  give(k) {
    this.lk = clamp(k, 0, 1); const P = this.d.p;
    if (!this.nl) { this.nl = []; for (const st of this.d.sticks) if (st.min && st.a === P.head && (st.b === P.chest || st.b === P.lSh || st.b === P.rSh)) this.nl.push([st, st.len, st.b === P.chest ? 0.88 : 0.9]); }
    for (const [st, len, q] of this.nl) st.len = len * (1 - (1 - q) * this.lk);
  }
  // is there furniture right under a joint, that it would come down on?
  above(i) {
    const X = this.X, x = X[i], y = X[i + 1], z = X[i + 2], e = 0.15 * this.s;
    for (const b of this.d.world.boxes) if (b.max.y < y + 0.05 && b.max.y > y - 0.65 * this.s && b.max.y > this.gy + 0.2 && x > b.min.x - e && x < b.max.x + e && z > b.min.z - e && z < b.max.z + e) return true;
    return false;
  }
  // which way your arm runs from where it's got them: AP the wrist, AD towards the elbow
  armLine(g) {
    if (!g.wrist || !g.wax) return false; AP.copy(g.wrist); const e = g.h.elbow; if (e && e.distanceToSquared(AP) > 0.01 && e.distanceToSquared(AP) < 0.2) AD.subVectors(e, AP).normalize(); else AD.copy(g.wax); return true;
  }
  // their head and the arm that's holding their throat don't go through each other
  clearArm() {
    const H = this.q[HEAD]; if (this.ok[HEAD] !== 1) return;
    for (const g of this.grips) {
      if (g.kind !== 'neck' || g.loose || !this.armLine(g)) continue; const p = H.pos, x = p.x - AP.x, y = p.y - AP.y, z = p.z - AP.z, t = clamp(x * AD.x + y * AD.y + z * AD.z, -0.02, 0.3);
      let a = x - AD.x * t, b = y - AD.y * t, c = z - AD.z * t, l = Math.hypot(a, b, c); const R = 0.155 * this.s; if (l >= R) continue;
      if (l < 0.02) { a = this.r.x; b = this.r.y; c = this.r.z; l = 1; } const k = (R - Math.min(l, R)) * 0.3 / l; p.x += a * k; p.y += b * k; p.z += c * k; H.prev.x += a * k; H.prev.y += b * k; H.prev.z += c * k;
    }
  }
  dangle(h) {
    const X = this.X, V = this.V, r = this.r, f = this.f, u = this.u, E = this.E; let n = 0, nk = false;
    const over = this.above(NECK * 3) || this.above(HEAD * 3);
    for (const g of this.grips) if (!g.loose) { n++; if (g.kind === 'neck' || g.kind === 'head') nk = true; }
    for (const g of this.grips) {
      const top = g.loose || g.leg ? 0 : (n > 1 ? 0.1 : g.kind === 'neck' || g.kind === 'head' ? 0.56 : g.kind === 'limb' ? 0.4 : 0.14) * this.s, v = g.h.vel.length();
      if (g.kind === 'neck' && g.W.length === 2 && g.W[1][1] > 0.03 && g.mesh) {   // (the hand holds the neck up, not the head as well: that's free to drop)
        const c = Math.min(g.W[1][1], h * 1.2); axis(g, t1); g.W[1][1] -= c; g.W[0][1] += c; t1.sub(axis(g, t2)); g.off.add(t1.applyQuaternion(q1.copy(g.mesh.quaternion).invert())); }
      // only what's hanging drags: not down onto a bench, a bed or a table that's carrying them, or that they're sliding off
      const rest = u.y < 0.3 || over || axis(g, t2).y - g.ax.y > 0.05 * this.s;
      g.sag = clamp(g.sag + (v > 1.3 || rest ? -1.2 : g.sag < top ? 0.42 : -0.3) * h, 0, 0.6);
    }
    if (u.y > 0.35) {
      for (let sd = 0; sd < 2; sd++) { const k = (LKN + sd * 2) * 3, a = (LHIP + sd) * 3, b = (LFT + sd * 2) * 3, l = Math.hypot(X[a] - X[b], X[a + 1] - X[b + 1], X[a + 2] - X[b + 2]); if (X[b + 1] - this.gy < 0.13 * this.s && this.ok[LKN + sd * 2] && l > 0.9 * (this.th + this.sh)) { E[k] += f.x * 9; E[k + 2] += f.z * 9; } }   // (legs don't prop anybody up)
    }
    if (this.slump) {   // passed out in a chair: they slide down it, they don't swing round your hand
      const sx = Math.cos(this.cy), sz = -Math.sin(this.cy), x = X[PEL * 3] - this.s0x, z = X[PEL * 3 + 2] - this.s0z; if (x * x + z * z > 0.5 || X[PEL * 3 + 1] - this.gy0 < 0.3 * this.s) this.slump = false;
      else for (const i of [PEL, LHIP, LHIP + 1]) { const q = clamp(-30 * (x * sx + z * sz) - 8 * (V[i * 3] * sx + V[i * 3 + 2] * sz), -9, 9); E[i * 3] += sx * q; E[i * 3 + 2] += sz * q; }
    }
    if (nk) {   // a hand doesn't let them spin round under it, or roll over in it
      const R = (LSH + 1) * 3, L = LSH * 3, w = 0.36 * this.s, rate = -((V[R] - V[L]) * f.x + (V[R + 1] - V[L + 1]) * f.y + (V[R + 2] - V[L + 2]) * f.z) / w, yx = Math.sin(this.yaw), yz = Math.cos(this.yaw);
      t1.set(yx * u.y, -(u.x * yx + u.z * yz), yz * u.y); t2.crossVectors(f, t1); const T = clamp(14 * Math.atan2(t2.dot(u), f.dot(t1)) - 6 * rate, -25, 25) * w;   // (t1: which way their front faces, tipped over by as much as they are)
      E[R] -= f.x * T; E[R + 1] -= f.y * T; E[R + 2] -= f.z * T; E[L] += f.x * T; E[L + 1] += f.y * T; E[L + 2] += f.z * T;
    }
    if (this.ok[HEAD] === 1) {
      this.give(this.lk + h * 5); const sd = this.phase > 3 ? 1 : -1, k = this.nk, j = NECK * 3; t1.copy(u).multiplyScalar(0.2).addScaledVector(r, 0.4 * sd).addScaledVector(f, 0.9).normalize();
      for (const g of this.grips) if (g.kind === 'neck' && !g.loose && this.armLine(g)) { const a = t1.dot(AD); if (a > 0.3) t1.addScaledVector(AD, 0.3 - a).normalize(); }   // (your arm's in the way there: it comes down beside it)
      if (u.y > 0.2 && this.cv.lengthSq() < 2) this.pd(HEAD, X[j] + t1.x * k, X[j + 1] + t1.y * k, X[j + 2] + t1.z * k, 11, 45, V[j], V[j + 1], V[j + 2]);
    }
    this.apply(h, 0);
  }
  loll(h) {
    const c = this.choking, f = this.f, r = this.r, t = this.d.time, w = 0.35 * Math.sin(t * 5.1) * this.strug * (1 - c), o = clamp((c - 0.5) * 2, 0, 1) * 0.7 + w;
    this.hw.set(this.u.x - f.x * (0.5 - 0.3 * c) + r.x * o, this.u.y, this.u.z - f.z * (0.5 - 0.3 * c) + r.z * o).normalize(); const k = 0.18 * this.s, X = this.X, j = NECK * 3;
    this.pd(HEAD, X[j] + this.hw.x * k, X[j + 1] + this.hw.y * k, X[j + 2] + this.hw.z * k, 12, 38 * (1 - 0.75 * c), this.V[j], this.V[j + 1], this.V[j + 2]);
  }
  footDown() { let n = false; for (let i = 0; i < 2; i++) { const p = this.q[LFT + i * 2]; if (this.ok[LFT + i * 2] === 1 && p.pos.y < this.gy + p.r + 0.05 * this.s) { const F = this.foot[i]; F.on = true; F.T = 0; F.x = p.pos.x; F.z = p.pos.z; n = true; } } return n; }
  kneelDown(want) {
    const X = this.X, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), A = this.foot[0], B = this.foot[1];
    this.mode = 'kneel'; this.st = 1; this.drop = this.strain = this.rise = this.lost = 0; this.slip = 0;
    this.side = (A.x - B.x) * fx + (A.z - B.z) * fz > 0 ? 0 : 1;   // the one behind goes down
    const O = this.side ? A : B; this.k0.x = lerp(X[PEL * 3], O.x + fx * 0.34 * this.s, 0.6); this.k0.z = lerp(X[PEL * 3 + 2], O.z + fz * 0.34 * this.s, 0.6);
    this.d.state = 'down'; this.d.downT = 0.4; this.told.clear();
  }
  regain(y, want) {
    if (want < 1 || this.back && y < this.nat - 0.35 * this.s) return;
    const X = this.X, h = X[PEL * 3 + 1] - this.gy; if (h < 0.3 * this.s) return;
    this.yaw = Math.atan2(this.f.x, this.f.z); this.hp = h; this.lost = this.drop = 0;
    if (want === 2 && h > 0.62 * this.s) {
      this.mode = 'stand'; this.st = 2; this.d.state = 'stand';
      for (const F of this.foot) { const o = (F.i ? 0.12 : -0.12) * this.s; this.step(F, X[PEL * 3] + Math.cos(this.yaw) * o, X[PEL * 3 + 2] - Math.sin(this.yaw) * o, 0.24 + F.i * 0.08, 0.03); }
    } else { this.mode = 'kneel'; this.st = 0; this.k0.x = X[PEL * 3]; this.k0.z = X[PEL * 3 + 2]; }
  }
  // lifted clean off the floor: legs kicking, both hands on yours
  hang(h) {
    const t = this.d.time, str = this.str(), k = 0.5 + 0.5 * Math.max(0, this.strug); this.sup = 0; this.t += h;
    this.uw.copy(this.u); this.uw.y += 0.6; this.fw.copy(this.f); this.trunk(5, 12 * str);
    for (let sd = 0; sd < 2; sd++) { const p = t * 8.5 + sd * 2.9; this.legB(sd, 0.1, 0.68 + 0.1 * Math.sin(p), 0.1 + 0.3 * k * Math.cos(p), 10, (16 + 34 * k) * str); }
    // they hang from the hand: it steadies them, so the kicking rocks them about but doesn't set them swinging or spinning
    const X = this.X, V = this.V, E = this.E; let gv = null, tw = 0; for (const g of this.grips) if (!g.loose && !g.leg) { gv = g.h.vel; if (g.kind === 'neck' || g.kind === 'head') { const q = g.wax ? Math.atan2(g.wax.x, g.wax.z) : 0; g.yr ??= angle(this.yaw - q); tw = clamp(16 * angle(q + g.yr - Math.atan2(this.f.x, this.f.z)), -10, 10); } break; }   // (tw: by the throat they face the way you hold them: turn your hand and they turn)
    if (gv) { const c = this.c, cv = this.cv, f = this.f, w = (tw ? 6 : 2.5) * ((V[LSH * 3 + 3] - V[LSH * 3]) * f.x + (V[LSH * 3 + 5] - V[LSH * 3 + 2]) * f.z) / (0.36 * this.s) + tw;   // (w: against how fast they're turning)
      for (let i = 0; i < N; i++) { const j = i * 3; E[j] -= 2.4 * (cv.x - gv.x) - w * (X[j + 2] - c.z); E[j + 2] -= 2.4 * (cv.z - gv.z) + w * (X[j] - c.x); } }
    this.clutchAt(h, this.ga, 9); this.head(1, 0.1, 8, 20); this.apply(h, 0);
  }
  // by the ankle: hopping after it, then off their feet and dragged
  byLeg(h, g) {
    const d = this.d, X = this.X, s = this.s; if (!g) { this.save(h); return; }
    const sd = g.limb === 'r' ? 1 : 0, y = g.ax.y - this.gy;
    if (this.mode === 'stand') {
      this.foot[sd].on = false; this.foot[sd].T = 0; const n = this.stand(h, null, null); this.arms(h); this.apply(h, n);
      const away = Math.hypot(g.ax.x - X[PEL * 3], g.ax.z - X[PEL * 3 + 2]);
      this.flail = Math.max(this.flail, 0.5); if (y > 0.5 * s || away > 0.42 * s || this.out > 0.3 * s || !this.able()) this.lost += h; else this.lost = Math.max(0, this.lost - h);
      if (this.lost > 0.2) { this.fall(X[PEL * 3] - g.ax.x, X[PEL * 3 + 2] - g.ax.z, 'over'); d.state = 'down'; d.downT = 1; }
    } else {
      if (this.mode !== 'fall' && this.mode !== 'lie') this.fall(this.cv.x, this.cv.z, 'over');
      if (this.mode === 'fall') this.falling(h);
      else {
        // clawing at the floor, the free leg kicking at your hand
        const str = this.str(), t = d.time * 6, o = 1 - sd; this.sup = 0.3; this.t += h;
        for (let i = 0; i < 2; i++) this.armB(i, 0.22, 0.3 + 0.16 * Math.sin(t + i * Math.PI), 0.12, 9, 26 * str);
        const k = Math.max(0, Math.sin(t * 1.1)); this.legB(o, 0.1, 0.45 + 0.4 * k, 0.35 - 0.2 * k, 12, 45 * str * (0.4 + 0.6 * this.strug)); this.head(1, 0.2, 8, 18); this.apply(h, 0.3);
      }
    }
    this.save(h);
  }
  // bursts of fight, with rests between
  struggle(h) {
    if ((this.strugT -= h) <= 0) { const go = this.strug <= 0; this.strug = go ? 1 : 0; this.strugT = go ? 0.35 + Math.random() * 0.5 : 0.5 + Math.random() * 1.3 + (1 - this.str()) * 2; const a = Math.random() * 6.28; this.strugX = Math.cos(a); this.strugZ = Math.sin(a); }
    if (!this.strug) return;
    const k = this.str() * (0.5 + 0.5 * Math.sin(this.d.time * 17)), a = (this.mode === 'hang' ? 3 : 7) * k, flat = this.mode === 'lie';
    for (const i of [NECK, CHEST, LSH, LSH + 1]) { const j = i * 3; this.E[j] += this.strugX * a; this.E[j + 2] += this.strugZ * a; if (flat) this.E[j + 1] += 17 * k; }   // (pinned down: shoving up off the floor)
    if (flat) { this.E[PEL * 3 + 1] += 9 * k; this.E[HEAD * 3] += this.strugZ * 14 * k; this.E[HEAD * 3 + 2] -= this.strugX * 14 * k; }
  }
  // what their hands do about it: hold on to your wrist; nearer the floor, catch themselves
  clutchAt(h, ga, y) {
    const d = this.d, s = this.s, X = this.X; if (d.bleedOut) return;
    let g = null; for (const q of this.grips) if (!q.leg && !q.loose) { g = q; break; } if (!g) return;
    const floor = (this.mode === 'kneel' && (this.st < 0 || this.st === 0 && this.u.y < 0.72)) || this.mode === 'stand' && this.drop > 0.1 && this.u.y < 0.4, w = g.wp;
    for (let sd = 0; sd < 2; sd++) {
      if (floor && (this.st < 0 || sd === this.side || g.arm)) {
        const j = (LSH + sd) * 3, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), o = (sd ? 1 : -1) * 0.02 * s; this.arm(sd, X[j] + fx * 0.1 * s + fz * o, this.gy + 0.04, X[j + 2] + fz * 0.1 * s - fx * o, 13, 60);
      } else {
        // one hand either side of your wrist, hauling at it; slower and weaker as they run out of air
        const c = clamp((this.choking - 0.45) * 2.2, 0, 1), tug = this.strug ? 0.03 * Math.sin(d.time * 21 + sd * 2) * (1 - c) : 0, o = (sd ? 1 : -1) * 0.062 * s, r = this.r, q = g.wrist ?? w; if (c >= 1) continue;
        if (g.wax) {   // a real wrist to get hold of: one hand on it and the other a bit further up the arm, each coming at it from their own elbow
          const C = this.claw[sd] ??= { q: new V3(), u: new V3(), p: new V3(), on: 0, near: 9, free: 0, e: null }; C.seen = d.time; C.q.copy(g.wrist).addScaledVector(g.wax, sd === (g.h.side === 'left' ? 0 : 1) ? 0.032 : 0.115);
          const air = this.mode === 'hang', e = (LSH + sd) * 3; t1.set(X[e] + r.x * o * 0.6, X[e + 1] - 0.34 * s, X[e + 2] + r.z * o * 0.6).sub(C.q); t1.addScaledVector(g.wax, -t1.dot(g.wax)); if (t1.lengthSq() < 1e-5) t1.set(r.x * o, -0.1, r.z * o); t1.normalize();
          if (C.on || C.near < 9) C.u.lerp(t1, 0.12).normalize(); else C.u.copy(t1); C.u.addScaledVector(g.wax, -C.u.dot(g.wax)).normalize();
          const ok = !(d.clutch && d.clutch.hand === NAMES[LHA + sd * 2]) && this.ok[LHA + sd * 2] === 1 && !d.vit.armsDead; C.p.copy(C.q).addScaledVector(C.u, GRIPD * s + 0.018); const H = (LHA + sd * 2) * 3; C.near = Math.hypot(X[H] - C.p.x, X[H + 1] - C.p.y, X[H + 2] - C.p.z);
          // got it: they hang on, until it's wrenched away or there's no strength left; now and then a hand comes off and grabs again
          if ((C.free -= h) > 0 || !ok || c > 0.8) C.on = 0; else if (C.on) { if (C.near > (air && C.free < -0.25 ? 0.032 : 0.11) || (this.strug && Math.random() < h * 0.22)) { C.on = 0; C.free = 0.15 + Math.random() * 0.3; } } else if (C.near < (air ? 0.045 : 0.06)) { C.on = 1; C.free = 0; }
          C.w = (air ? 0.024 : 0.16) * (1 - c); const lift = C.on ? 0 : 1; this.arm(sd, C.p.x + C.u.x * 0.03 * lift, C.p.y + (C.on ? tug * 0.6 : 0) - (air && C.on ? 0 : 0.3 * c * s), C.p.z + C.u.z * 0.03 * lift, 15, (C.on && !air ? 22 : air ? 60 : 70) * (1 - c)); continue;
        }
        this.arm(sd, q.x + r.x * o, q.y - (0.03 + 0.3 * c) * s + tug, q.z + r.z * o, 14, 62 * (1 - c));
      }
    }
  }
  // Their hands, drawn closed round your wrist (called once your own hand's been put in its place, so nothing lags).
  hands(g) {
    const d = this.d, s = this.s;
    for (let sd = 0; sd < 2; sd++) {
      const C = this.claw[sd]; if (!C) continue; const b = d.bone[sd ? 'rForearm' : 'lForearm'], e = b?.extra; if (!e || b.severed) continue;
      const want = g && C.on && d.time - C.seen < 0.05 && g.wax; C.k = clamp((C.k ?? 0) + (want ? 0.25 : -0.2), 0, 1);
      if (C.k <= 0) { if (C.e) { C.e.geometry === C.grip && (C.e.geometry = C.e0); C.e.quaternion.identity(); C.e.position.set(0, C.y0, 0); C.e = null; } continue; }
      if (C.e !== e) { C.e = e; C.e0 = e.geometry; C.y0 = e.position.y; C.grip = null; }
      const far = sd !== (g && g.h.side === 'left' ? 0 : 1) ? 1 : 0, m = sd ? 1 : -1, rad = far ? 0.037 : 0.030, a = 0.017 + rad / s, D = Math.hypot(a, 0.078); if (C.k > 0.5 && e.geometry === C.e0) e.geometry = C.grip = gripGeo(sd, far);
      if (want) { C.q.copy(g.wrist).addScaledVector(g.wax, far ? 0.115 : 0.032); const sg = (C.sg ??= t1.set(0, 0, 1).applyQuaternion(b.mesh.quaternion).dot(g.wax) < 0 ? -1 : 1), cs = m * a / D, sn = 0.078 / D; t3.copy(g.wax).multiplyScalar(sg); t2.crossVectors(t3, C.u);
        t1.copy(C.u).multiplyScalar(cs).addScaledVector(t2, sn); t2.crossVectors(t3, t1); mb1.makeBasis(t1, t2, t3); C.hq ??= new THREE.Quaternion(); C.hp ??= new V3(); C.hq.setFromRotationMatrix(mb1); C.hp.copy(C.q).addScaledVector(C.u, D * s); } else C.sg = null;
      if (!C.hq) continue; q1.copy(b.mesh.quaternion).invert(); e.quaternion.identity().slerp(q2.copy(q1).multiply(C.hq), C.k); e.position.copy(C.hp).sub(b.mesh.position).applyQuaternion(q1); t1.set(0, C.y0, 0); if (e.position.distanceTo(t1) > 0.05) e.position.sub(t1).setLength(0.05).add(t1); e.position.lerp(t1, 1 - C.k);
    }
  }

  // ==== LANDINGS: how fast each part was going against how fast it is now. The difference went into
  // whatever it's up against.
  landings(h) {
    if (!this.saved) return; this.saved = false;
    const L = this.L, X = this.X, V = this.V, d = this.d; let best = 0, bi = -1, bn = 0, floor = false; this.hitCd -= h;
    for (let i = 0; i < N; i++) {
      const j = i * 3, v2 = L[j] * L[j] + L[j + 1] * L[j + 1] + L[j + 2] * L[j + 2]; if (v2 < 4 || !this.ok[i]) continue;
      const p = this.q[i], w = i === HEAD ? 1.5 : i <= LHIP + 1 ? 1 : 0.55;
      const g = L[j + 1] < -2 && V[j + 1] > L[j + 1] * 0.4 ? floorAt(d.world, X[j], X[j + 2], X[j + 1]) : -9;
      if (g > -9 && X[j + 1] < g + p.r + 0.03) { const v = -L[j + 1]; if (v * w > best) { best = v * w; bi = i; bn = v; floor = true; } continue; }
      let nx = 0, nz = 0; const rr = p.r + 0.02;
      if (X[j] > HALF - rr) nx = -1; else if (X[j] < rr - HALF) nx = 1; else if (X[j + 2] > HALF - rr) nz = -1; else if (X[j + 2] < rr - HALF) nz = 1;
      else for (const b of d.world.boxesNear(X[j], X[j + 2])) {
        if (X[j + 1] < b.min.y || X[j + 1] > b.max.y) continue;
        const a = b.min.x - X[j], c = X[j] - b.max.x, e = b.min.z - X[j + 2], k = X[j + 2] - b.max.z, m = Math.max(a, c, e, k); if (m > rr || m < -0.05) continue;
        if (m === a) nx = -1; else if (m === c) nx = 1; else if (m === e) nz = -1; else nz = 1; break;
      }
      if (!nx && !nz) continue;
      const v = -(L[j] * nx + L[j + 2] * nz), left = -(V[j] * nx + V[j + 2] * nz); if (v < 2 || left > v * 0.5) continue;
      if (v * w > best) { best = v * w; bi = i; bn = v; floor = false; t3.set(nx, 0, nz); }
    }
    if (bi < 0 || this.hitCd > 0) return;
    const mine = this.by || this.grips.length > 0, thr = mine ? 2.6 : 3.4; if (bn < thr) return;
    this.hitCd = 0.22; const p = this.q[bi]; if (floor) t3.set(0, 1, 0);
    const pt = t2.copy(p.pos).addScaledVector(t3, -p.r), way = t1.copy(t3).negate(), bone = bi === HEAD ? d.bone.head : bi >= LEL ? d.bones.find(b => b.b === p) ?? null : null;
    strike(d, bone, pt.clone(), way.clone(), mine ? bn : bn * 0.45, floor ? 'floor' : 'wall');
  }
  // a body in flight takes people with it
  bowl() {
    const d = this.d, sp = this.cv.length(); if (sp < 2) return;
    for (const B of d.world.bodies) {
      const o = B.owner; if (o === d || !o.p?.chest || o.gone || o.asleep || this.told.has(o) || this.grips.some(g => g.h.body === o)) continue;
      let hit = null; const c = o.p.chest.pos, e = o.p.pelvis.pos;
      if (Math.abs(c.x - this.c.x) > 1.4 || Math.abs(c.z - this.c.z) > 1.4) continue;
      for (const i of [HEAD, CHEST, PEL, LKN, LKN + 2]) { const p = this.q[i].pos; if (segSeg(p, p, c, e) < 0.12 * this.s) { hit = p; break; } }
      if (!hit) continue; this.told.add(o); t1.copy(this.cv).normalize();
      if (o.alive) { strike(o, null, hit.clone(), t1.clone(), Math.min(6, sp * 0.8), 'body'); if (sp > 3.2) topple(o, this.cv.x, this.cv.z, 1.6); else shove(o, this.cv.x, this.cv.z, sp * 1.1); }
      if (d.alive) strike(d, null, hit.clone(), t1.clone().negate(), sp * 0.5, 'body');
      for (let i = 0; i < N; i++) if (this.ok[i]) this.q[i].prev.addScaledVector(this.cv, d.world.dt * 0.4);   // (it's taken some of the speed out of them)
    }
  }
}

// ================================================================ from Dummy.tick
function of(d) { return d.mus ??= new Muscle(d); }
// Every tick, for everybody who isn't just walking about. True: this ran them, there's nothing more to do.
export function after(d, h) {
  let m = d.mus;
  if (!m) { if (d.alive && d.state === 'stand') return false; m = of(d); }
  for (let i = m.grips.length - 1; i >= 0; i--) if (m.grips[i].h.held?.grip !== m.grips[i]) m.grips.splice(i, 1);
  if (m.lk > 0) m.give(m.lk - h * 1.5);
  for (const C of m.claw) if (C?.e && d.time - C.seen > 0.04) { m.hands(null); break; }   // (let go of you: their hands open again)
  if (d.split && !m.grips.length) { m.mode = null; return false; }
  if (d.alive && m.mode === null && !m.grips.length && d.state === 'stand') { if (m.ease < 1) m.ease = Math.min(1, m.ease + h * 1.1); m.tip *= 0.95; d.heldBy = null; return false; }
  if (d.alive && d.state === 'dying' && !m.grips.length) { if (m.mode !== null) { m.hand(); d.state = 'dying'; } return false; }
  // a hand on the throat pushes the head over (grip.js fits the hand to it, ragdoll.js sync() draws it)
  let tip = 0; for (const g of m.grips) if (g.kind === 'neck' && !g.loose && g.tipAxis) { tip = m.tip > 0.1 && m.tipAxis.dot(g.tipAxis) < 0.6 ? 0 : 1; if (tip) { if (m.tip < 0.12) m.tipAxis.copy(g.tipAxis); else m.tipAxis.lerp(g.tipAxis, 0.3).normalize(); } break; }
    // and one on the face keeps the face turned to it: pulled down onto all fours their chin stays up, as far as a neck goes
    else if (g.face && !g.loose && !d.split) { t1.copy(g.face).applyQuaternion(g.h.quat).applyQuaternion(q1.copy(d.neckMesh.quaternion).invert()); const a = Math.atan2(Math.hypot(t1.x, t1.y), t1.z); if (a > 0.06) { t2.set(-t1.y, t1.x, 0).normalize(); if (m.tip < 0.12) m.tipAxis.copy(t2); else if (m.tipAxis.dot(t2) > -0.5) m.tipAxis.lerp(t2, 0.12).normalize(); tip = m.tipAxis.dot(t2) > -0.5 ? Math.min(a, 0.95) / 0.38 : 0; } if (tip > 0) { m.tip += (tip - m.tip) * Math.min(1, h * 9); tip = m.tip; } break; }
  m.tip += (tip - m.tip) * Math.min(1, h * (tip ? 16 : 5));
  m.read(h); m.landings(h); if (m.chair) m.chairBack(); if (m.grips.length && !d.split) m.clearArm();
  if (!d.split) m.joints(h);
  for (const g of m.grips) m.follow(g, h);
  const on = m.grips.find(g => !g.loose); d.heldBy = on ? on.h : null;
  if (m.by) m.bowl();
  if (!m.alive || d.split) { if (m.mode === 'sat') m.slump = true; if (m.mode !== null && !m.grips.length) { m.limpT += h; if (m.limpT > 4) m.by = false; } m.mode = m.mode === null ? null : 'fall'; m.how = 'limp'; m.sup = 0; if (on && !d.split) m.dangle(h); m.save(h); return false; }
  m.limpT = 0;
  if (!on) return false;
  const dying = d.state === 'dying', st = d.state; m.held(h); if (dying) d.state = 'dying'; else if (st === 'crawl') d.state = 'crawl';
  return true;
}
// and the same for someone up and about (or down) with nobody holding them
export function upright(d, h) {
  const m = d.mus; if (!m) return false;
  if (d.state === 'down') { m.down(h); return true; }
  if (d.state === 'stand' && m.mode !== null) { m.free(h); return true; }
  if (d.state === 'crawl' || d.state === 'dying') m.mode = null;
  return false;
}
// shoved: dx, dz the way; power: how hard (m/s, as Dummy.stagger always took it)
const massOf = d => d.s * d.s * (d.boss ? 2.2 : 1) * (d.fighter ? 1.3 : 1) * (d.female ? 0.85 : 1);
export function shove(d, dx, dz, power, o = {}) {
  if (!d.alive || !(power > 0) || d.state === 'out' || d.tased > 0) return false;
  const L = Math.hypot(dx, dz); if (L < 1e-6) return false; dx /= L; dz /= L;
  const m = of(d), h = d.world.dt, k = power / massOf(d) * 0.62;
  if (d.seated && d.state === 'stand' && (m.mode === null || m.mode === 'sat')) { if (power < 1.2) return false; topple(d, dx * k, dz * k); return true; }
  if (d.state === 'stand' && m.mode === null) { m.read(h); m.start('stand'); }
  const low = o.low ?? 0;
  for (let i = 0; i < N; i++) { const p = d.p[NAMES[i]]; if (p.detached || p.gone || p.pinned || i >= LKN) continue; const f = i === PEL || i === LHIP || i === LHIP + 1 ? 0.8 + low * 0.5 : 1.12 - low * 0.5; p.prev.x -= dx * k * f * h; p.prev.z -= dz * k * f * h; }
  // a heavy one from behind that they never saw: nothing to brace against, so it's a step or two after their own feet and down onto their hands (free())
  if (!d.boss && !low && !m.grips.length && m.mode === 'stand' && !(m.pitch > 0) && dx * m.f.x + dz * m.f.z > 0.45 && power > 1.6 && Math.random() < (power - 1.4) * 0.8) { m.yawV *= 0.3; m.tone = 1; m.pitch = 0.5 + Math.random() * 0.35; m.px = dx; m.pz = dz; }
  m.calm = 0; m.reel = Math.max(m.reel, clamp((k - 0.9) * 0.9, 0, 1)); if (m.mode === 'kneel' && k > 0.9) { m.fall(dx, dz, 'over'); d.state = 'down'; }
  return false;
}
// over they go, with the speed they were hit at
export function topple(d, vx, vz, secs, how = 'over') {
  if (!d.alive || d.state === 'crawl' || d.state === 'out') return;
  const m = of(d), h = d.world.dt, sp = Math.hypot(vx, vz), k = (m.chair = false, sp > 0.01) ? Math.min(3.2, sp) / sp * 0.75 : 0;
  m.read(h);
  for (let i = 0; i < LKN; i++) { const p = d.p[NAMES[i]]; if (p.detached || p.gone || p.pinned) continue; const f = k * (i === PEL || i === LHIP || i === LHIP + 1 ? 0.6 : 1.1); p.prev.x -= vx * f * h; p.prev.z -= vz * f * h; }
  for (let i = LFT; i < N; i += 2) { const p = d.p[NAMES[i]]; if (!p.detached && !p.pinned) p.prev.copy(p.pos); }
  m.fall(vx, vz, how); d.knockdown(secs ?? 1.3 + Math.random() * 1.1);
}

// ================================================================ hands on people
const hitOut = { d: null, bone: null, kind: '', t: 0, dist: 9, at: new V3(), n: new V3() };
// The nearest bit of somebody's surface to a point. reach: how far off it can be. (The result's reused.)
export function near(d, p, reach, out = hitOut) {
  out.d = null; out.dist = reach;
  if (d.gone || d.asleep) return null;
  const c = d.p.chest.pos, P = d.p, s = d.s;
  if (p.distanceToSquared(c) > 4 && !d.all.some(q => q.pos.distanceToSquared(p) < 0.3)) return null;
  const take = (dist, kind, bone, t) => { if (dist < out.dist) { out.dist = dist; out.kind = kind; out.bone = bone; out.t = t; out.d = d; return true; } return false; };
  if (!d.headGone && !d.headL && !d.headPieces) { const q = P.head.pos, l = t1.subVectors(p, q).length(); if (take(l - 0.112 * s, 'head', d.bone.head, 1)) { out.n.copy(t1).divideScalar(l || 1); out.at.copy(q).addScaledVector(out.n, 0.112 * s); } }
  for (const b of d.bones) {
    if (b.name === 'head') continue; if (!b.mesh?.visible) continue;
    const a = b.a.pos, e = b.b.pos, dd = Math.sqrt(segSeg(p, p, a, e)), t = segSeg.t, r = b.rAt ? b.rAt((t - 0.5) * b.len) : b.r;
    if (take(dd - r, 'limb', b, t)) { t2.copy(a).lerp(e, t); out.n.subVectors(p, t2).normalize(); out.at.copy(t2).addScaledVector(out.n, r); }
  }
  if (!d.bone.head.severed && !d.headGone && !d.skeleton) {
    t2.subVectors(P.head.pos, P.neck.pos).normalize(); const low = t1.subVectors(p, P.head.pos).dot(t2) < -0.07 * s && t1.lengthSq() < 0.05 * s * s;   // (under the jaw: it's the throat they're after)
    t2.copy(P.neck.pos).lerp(P.head.pos, 0.5); const dd = Math.sqrt(segSeg(p, p, P.neck.pos, t2)), t = segSeg.t, r = 0.056 * s; t3.copy(P.neck.pos).lerp(t2, t); if (take(dd - r - (d.mus?.grips.some(g => g.kind === 'neck') ? 0.1 : low ? 0.065 : 0.005) * s, 'neck', null, t * 0.5)) { out.n.subVectors(p, t3).normalize(); out.at.copy(t3).addScaledVector(out.n, r); } }
  if (!d.split && d.torsoMesh.visible) {
    const tm = d.torsoMesh; t1.copy(p).sub(tm.position).applyQuaternion(q1.copy(tm.quaternion).invert()).divideScalar(s);
    const y = clamp(t1.y, -0.31, 0.25), W = (y > 0.1 ? 0.185 : y > -0.1 ? 0.155 : 0.168) * (d.female ? 0.9 : 1), D = 0.108, k = (Math.abs(t1.x / W) ** 3.2 + Math.abs(t1.z / D) ** 3.2) ** (1 / 3.2);
    t2.set(t1.x, y, t1.z); if (k > 1e-3) { t2.x /= k; t2.z /= k; }
    const dd = k > 1 || y !== t1.y ? t3.subVectors(t1, t2).length() * s : -0.01;
    if (take(dd, 'trunk', null, 0)) { out.n.set(t2.x / W / W, 0, t2.z / D / D).normalize().applyQuaternion(tm.quaternion); out.at.copy(t2).multiplyScalar(s).applyQuaternion(tm.quaternion).add(tm.position); }
  } else if (d.split) for (const k of ['neck', 'chest', 'pelvis', 'lSh', 'rSh', 'lHip', 'rHip']) { const q = P[k]; if (q.gone) continue; const l = q.pos.distanceTo(p); if (take(l - 0.1 * s, 'joint', null, 0)) { out.j = q; out.at.copy(q.pos); out.n.set(0, 1, 0); } }
  return out.d ? out : null;
}
export function find(p, people, reach) { let r = reach, got = null; for (const d of people) { const o = near(d, p, r); if (o) { r = o.dist; got = { ...o, at: o.at.clone(), n: o.n.clone() }; } } return got; }
// along a line of sight (flatscreen)
export function look(o, dir, people, far) {
  let best = far, got = null; const e = t3.copy(o).addScaledVector(dir, far).clone();
  for (const d of people) {
    if (d.gone || d.asleep) continue; const r = d.raycast(o, e); if (!r) continue;
    let t = Math.max(0.1, r.s * far - 0.1); const p = o.clone().addScaledVector(dir, t);
    if (!d.headGone && !d.bone.head.severed) {   // looking straight at the throat: it's the throat you get, not the chin above it
      const N9 = d.p.neck.pos; t2.copy(N9).lerp(d.p.head.pos, 0.4); if (segSeg(o, e, N9, t2) < (0.058 * d.s) ** 2) { const a = (N9.x - o.x) * dir.x + (N9.y - o.y) * dir.y + (N9.z - o.z) * dir.z - 0.07 * d.s; if (a > t && a < t + 0.2) { t = a; p.copy(o).addScaledVector(dir, t); } }
    }
    const n = near(d, p, 0.3); if (n && t < best) { best = t; got = { ...n, at: n.at.clone(), n: n.n.clone(), far: t }; }
  }
  return got;
}
const solved = new WeakSet();
// take hold: f is what find() or look() gave
export function grab(h, f) {
  const { d, bone, kind } = f, m = of(d), P = d.p, w = d.world, s = d.s;
  if (!solved.has(w)) { solved.add(w); w.solve = () => { for (const B of w.bodies) if (B.owner?.mus?.grips.length) { for (const g of B.owner.mus.grips) pull(g); hang(B.owner); } }; }
  const g = { h, d, kind, bone, t: f.t, len: bone?.len ?? 0, W: [], off: new V3(), mesh: null, wp: f.at.clone(), n: f.n.clone(), ax: new V3(), tgt: f.at.clone(), hoff: new V3(), nat: 0, arm: false, leg: false, limb: '', slack: 0, back: false, loose: false, sag: 0, t0: 0, brace: 1, vp: new V3(), wq: h.quat.clone(), spin: new V3(), p: null };
  const R0 = d.R0 ?? d.mf?.R0 ?? d.R, R = k => R0[k][1] * s;
  if (kind === 'head') { g.W = [[P.head, 1]]; g.mesh = d.headMesh; g.p = P.head; g.nat = R('head'); g.loose = bone.severed; }
  else if (kind === 'neck') { g.W = [[P.neck, 1 - f.t], [P.head, f.t]]; g.mesh = d.headMesh; g.p = P.neck; g.nat = lerp(R('neck'), R('head'), f.t); }
  else if (kind === 'limb') {
    g.W = [[bone.a, 1 - f.t], [bone.b, f.t]]; g.mesh = bone.mesh; g.p = f.t > 0.45 ? bone.b : bone.a; if (!['lHand', 'rHand', 'lElbow', 'rElbow', 'lKnee', 'rKnee', 'lFoot', 'rFoot'].includes(g.p.name)) g.p = bone.b;
    g.loose = bone.severed || !!bone.a.detached || !!bone.b.detached; g.limb = bone.name[0]; g.leg = !!bone.leg; g.arm = !g.leg;
    g.slack = (/Upper/.test(bone.name) ? (bone.len + (bone.upper?.len ?? 0)) * f.t : m.ua + (bone.upper ? bone.upper.len : 0) + bone.len * f.t) * 0.97; g.nat = R(g.leg ? 'lKnee' : 'lElbow');
  } else if (kind === 'joint') { g.W = [[f.j, 1]]; g.p = f.j; g.nat = R(f.j.name) || 1; }
  else {   // anywhere on the trunk: shared between its four corners
    const tm = d.torsoMesh, l = t1.copy(f.at).sub(tm.position).applyQuaternion(q1.copy(tm.quaternion).invert()).divideScalar(s), u = clamp(l.x / 0.38 + 0.5, 0, 1), v = clamp((l.y + 0.3) / 0.51, 0, 1);
    g.W = [[P.lSh, (1 - u) * v], [P.rSh, u * v], [P.lHip, (1 - u) * (1 - v)], [P.rHip, u * (1 - v)]]; g.mesh = tm; g.p = v > 0.75 ? P.neck : v < 0.3 ? P.pelvis : P.chest; g.nat = (l.y + 1.24) * s; g.back = l.z < 0;
  }
  if (g.mesh) {
    axis(g, t1); g.off.copy(f.at).sub(t1).applyQuaternion(q1.copy(g.mesh.quaternion).invert());
    if (kind === 'head' || kind === 'neck') { g.back = g.off.z < -0.02 * s; g.nat += g.off.y; if (kind === 'head' && h.ctrl) g.face = new V3(0, 0, 1).applyQuaternion(g.mesh.quaternion).applyQuaternion(q1.copy(h.quat).invert()); }
  }
  g.ax.copy(t1); g.hoff.copy(f.at).sub(h.pos); if (!h.ctrl) g.hoff.set(0, 0, 0); g.hoff.applyQuaternion(q1.copy(h.quat).invert());
  if (h.ctrl) rigidOf(g, h.quat);
  m.grips.push(g); m.brace = 1; m.read(w.dt);
  if (!g.loose) { d.heldBy = h; if (d.alive && d.state === 'stand' && m.mode === null && m.alive) { m.start('stand'); if (m.onSeat()) { m.mode = 'sat'; m.hn = -1; m.rise = m.upT = m.lean = 0; m.s0x = m.sx; m.s0z = m.sz; m.gy0 = m.gy; m.cy = m.yaw; m.chair = m.seatAt(m.sx, m.gy + m.sy, m.sz, 1.1); } } m.strugT = 0.5; m.strug = 0; }
  return g;
}
// [v65] a real grip (Atlas: "our guys do not actually stay where we grab em they just spin around like we have no real grip on them").
// Not just the one spot you took hold of: the whole part in your hand is held where it was against your palm, so it turns
// with your wrist (a forearm, a head and neck, a fistful of shirt, a cut-off leg) and the rest of them hangs off it by its weight.
// g.R: [particle, where it sits from the grip's middle in the hand's own frame, how firmly]
function rigidOf(g, q) {
  const d = g.d, P = d.p, R = g.R = [], c = axis(g, t3).clone(), iq = new THREE.Quaternion().copy(q).invert();
  const add = (p, k) => { if (p && !p.gone && !R.some(r => r[0] === p)) R.push([p, new V3().subVectors(p.pos, c).applyQuaternion(iq), k]); };
  g.rq = (g.rq ?? new THREE.Quaternion()).copy(q); g.rk = 0;
  if (g.loose) { for (const [p] of g.W) if (p.detached) add(p, 1); if (g.bone?.a) { if (g.bone.a.detached) add(g.bone.a, 1); if (g.bone.b.detached) add(g.bone.b, 1); } }   // (only what's come off with it)
  else if (g.kind === 'head' || g.kind === 'neck') { add(P.head, 1); add(P.neck, 0.85); add(P.lSh, 0.22); add(P.rSh, 0.22); }
  else if (g.kind === 'limb') { add(g.bone.a, 1); add(g.bone.b, 1); }
  else if (g.kind === 'joint') { add(g.p, 1); for (const b of d.bones) { if (b.a === g.p) add(b.b, 0.55); else if (b.b === g.p) add(b.a, 0.55); } }
  else { add(P.lSh, 1); add(P.rSh, 1); add(P.lHip, 1); add(P.rHip, 1); add(P.neck, 0.5); add(P.pelvis, 0.5); }
  if (R.length < 2) g.R = null; g.wasLoose = g.loose; g.wasBone = g.bone;
}
const axis = (g, o) => { o.set(0, 0, 0); for (const [p, w] of g.W) o.addScaledVector(p.pos, w); return o; };
Muscle.prototype.follow = function (g, h) {
  const b = g.bone, d = this.d, H = g.h;
  if (b && g.kind === 'limb') {
    if (Math.abs(b.len - g.len) > 1e-4) {   // it's broken in two since: hold whichever half the hand was on
      const at = g.t * g.len; if (at > b.len) { const far = d.bones.find(x => x.upper === b); if (far) { g.t = clamp((at - b.len) / far.len, 0, 1); g.bone = far; g.mesh = far.mesh; } } else g.t = at / b.len; g.len = g.bone.len;
    }
    const q = g.bone; g.W[0][0] = q.a; g.W[0][1] = 1 - g.t; g.W[1][0] = q.b; g.W[1][1] = g.t; g.loose = q.severed || !!q.b.detached;
  } else if (g.kind === 'head') g.loose = b.severed;
  else if (g.kind === 'neck' && d.bone.head.severed) { g.W[0][1] = 1; g.W[1][1] = 0; }
  g.t0 += h;
  if (H.ctrl && g.rq && (g.loose !== g.wasLoose || g.bone !== g.wasBone)) rigidOf(g, g.rq);
  if (g.ideal && H.ctrl) {   // (sideways only: if it shifted them up or down, taking hold would lift people off their feet)
    t1.copy(g.ideal); const hy = t2.copy(g.hoff).applyQuaternion(H.quat).y; t1.y = hy; t1.applyQuaternion(q1.copy(H.quat).invert()); g.hoff.lerp(t1, Math.min(1, h * 4)); }
  if (this.alive && g.sag > 0) g.sag = Math.max(0, g.sag - h * 0.5);
  t1.copy(g.hoff).applyQuaternion(H.quat).add(H.pos); t1.y -= g.sag; const lag = t1.distanceTo(g.tgt);
  // Follow the hand: a person resists, a weight lags. Two hands wrenching apart are exact (that's how things tear).
  let k = g.loose ? 0.8 : this.sup > 0.4 ? 0.32 : this.grips.length > 1 ? 0.36 : 0.27;
  if (!g.loose && this.alive && this.sup > 0.3 && !g.arm) { if (lag > 0.05) g.brace = Math.max(0, g.brace - h * 2.6 / (0.4 + 0.6 * this.str())); else g.brace = Math.min(1, g.brace + h * 0.5); k *= 1 - 0.72 * g.brace * this.str(); }
  if (this.grips.length > 1) { const o = this.grips[0] === g ? this.grips[1] : this.grips[0]; t2.copy(o.hoff).applyQuaternion(o.h.quat).add(o.h.pos); const far = t1.distanceTo(t2) - axisGap(g, o); if (far > 0.05) k = Math.max(k, 0.85); }
  g.tgt.lerp(t1, Math.pow(k, 1) * clamp(h * 90, 0.2, 1));
  if (g.R) {   // [v65] the turn of the hand: a weight lags a little, someone fighting you gives less
    g.rq.slerp(H.quat, Math.min(1, (g.loose ? 0.8 : 0.5) * clamp(h * 90, 0.2, 1)));
    g.rk = g.loose ? 0.9 : (this.grips.length > 1 ? 0.3 : 0.55) * (this.alive && this.sup > 0.3 && !g.arm ? 1 - 0.6 * g.brace * this.str() : 1);
  }
  if (g.mesh) { t2.copy(g.off).applyQuaternion(g.mesh.quaternion); g.oy ??= t2.y; if (this.mode === 'sat' && g.kind === 'trunk') t2.y = g.oy; } else t2.set(0, 0, 0);   // (sat: a fist on the shirt doesn't lever them over backwards)
  g.ax.copy(g.tgt).sub(t2); g.lag = lag;
};
const axisGap = (a, b) => axis(a, t3).distanceTo(b.wp);
// a hand that's got hold of your wrist goes where the wrist goes
function hang(d) {
  const m = d.mus; for (let sd = 0; sd < 2; sd++) { const C = m.claw[sd]; if (!C?.on || d.time - C.seen > 0.03) continue; const p = d.p[sd ? 'rHand' : 'lHand']; if (p.pinned || p.detached) continue; const k = C.w; p.pos.x += (C.p.x - p.pos.x) * k; p.pos.y += (C.p.y - p.pos.y) * k; p.pos.z += (C.p.z - p.pos.z) * k; }
}
function pull(g) {
  let x = -g.ax.x, y = -g.ax.y, z = -g.ax.z, k = 0;
  for (const [p, w] of g.W) { if (p.gone) return; x += p.pos.x * w; y += p.pos.y * w; z += p.pos.z * w; k += p.invMass * w * w; }
  if (k < 1e-6) return; k = -0.95 / k;
  for (const [p, w] of g.W) { const a = k * w * p.invMass; p.pos.x += x * a; p.pos.y += y * a; p.pos.z += z * a; }
  const R = g.R; if (R && g.rk > 0) for (const [p, r, w] of R) {   // [v65] and the rest of what's in the hand, turned with it
    if (p.gone || p.pinned) continue; t3.copy(r).applyQuaternion(g.rq).add(g.ax); const a = g.rk * w;
    p.pos.x += (t3.x - p.pos.x) * a; p.pos.y += (t3.y - p.pos.y) * a; p.pos.z += (t3.z - p.pos.z) * a;
  }
}
// Every frame: where the hand actually is on them, and whether it's been pulled off. False: it's slipped.
export function hold(h, g, dt) {
  axis(g, t1); if (g.mesh) t1.add(t2.copy(g.off).applyQuaternion(g.mesh.quaternion)); g.wp.copy(t1);
  const v = h.vel.length(); if (v > g.vp.length()) g.vp.copy(h.vel); else g.vp.lerp(h.vel, Math.min(1, dt * 9));   // (the best of the last moment: people let go late)
  q1.copy(g.wq).invert().premultiply(h.quat); g.wq.copy(h.quat); const a = 2 * Math.acos(clamp(Math.abs(q1.w), 0, 1)), l = Math.hypot(q1.x, q1.y, q1.z);
  if (l > 1e-5) g.spin.lerp(t1.set(q1.x, q1.y, q1.z).multiplyScalar((q1.w < 0 ? -1 : 1) * a / l / Math.max(dt, 1e-3)), 0.35); else g.spin.multiplyScalar(0.65);
  t1.copy(g.hoff).applyQuaternion(h.quat).add(h.pos); t1.y -= g.sag;
  if (g.t0 > 0.4 && t1.distanceTo(g.wp) > (h.ctrl ? 0.62 : 1.0)) { g.slipT = (g.slipT ?? 0) + dt; if (g.slipT > 0.2) return false; } else g.slipT = 0;
  return !g.d.gone;
}
// where to draw the glove: on the spot it took hold of
export function glove(g, o) { return o.copy(g.hoff).applyQuaternion(g.h.quat).negate().add(g.wp); }
export function unhand(g) { const m = g.d.mus, i = m?.grips.indexOf(g) ?? -1; if (i >= 0) m.grips.splice(i, 1); const o = m?.grips.find(x => !x.loose); g.d.heldBy = o ? o.h : null; g.d.choked = false; }
export const gripped = p => !!p.body?.mus?.grips.some(g => g.p === p);
// Let go. power: a wound-up throw from the flatscreen (m/s), or undefined: however fast the hand was going.
export function release(h, g, throwV = null) {
  const d = g.d, m = d.mus; if (!m) return 0; const i = m.grips.indexOf(g); if (i >= 0) m.grips.splice(i, 1);
  const rest = m.grips.find(x => !x.loose); d.heldBy = rest ? rest.h : null; d.choked = false;
  const v = (throwV ?? g.vp).clone(), sp = v.length(), dt = d.world.dt;
  if (g.loose) { for (const [p] of g.W) p.prev.copy(p.pos).addScaledVector(v, -dt); return sp; }
  if (g.kind === 'neck' && m.choking > 0.12 && m.alive) { m.cough = 1.5 + 3 * m.choking; m.coughT = 0.15; m.reel = Math.max(m.reel, 0.5 + 0.5 * m.choking); m.guard = 0; if (v.length() < 1.2) { const a = m.yaw + Math.PI + (Math.random() - 0.5) * 1.6; m.lost = 0; m.tumble = [a, 0.9 + 0.9 * m.choking]; } }
  if (rest) return sp;
  if (m.tumble) { const [a, k] = m.tumble; m.tumble = null; if (m.sup > 0.3 && m.mode === 'stand') { shove(d, Math.sin(a), Math.cos(a), k); return sp; } }   // (let go of their throat: they reel back, holding it)
  m.read(dt); const alive = m.alive, up = alive && m.sup > 0.45 && m.mode === 'stand' && m.st === 2, hs = Math.hypot(v.x, v.z);
  if (up && (sp < 3.4 || g.arm)) { if (hs > 0.5) { m.lost = 0; shove(d, v.x, v.z, hs * (g.arm ? 0.55 : 0.95)); } return sp; }   // shoved away
  if (sp < 1.1) {
    if (!alive) return sp;
    if (m.mode === 'sat') { m.rest = 0.5 + Math.random() * 0.6; return sp; }
    if (m.mode === 'kneel') { d.state = 'down'; m.rest = 0.5 + Math.random() * 0.8 + m.daze; d.state = 'stand'; return sp; }
    if (m.mode === 'hang' || m.mode === 'fall') { m.fall(v.x, v.z, 'over'); d.state = 'down'; d.downT = Math.max(d.downT, 1.2); }
    return sp;
  }
  launch(d, v, g.spin, t2.subVectors(g.wp, m.c).clone(), throwV ? 1 : g.two ? 1.4 : 1.25);
  return sp;
}
// The whole body goes: every joint takes the hand's speed, turning about its middle.
export function launch(d, v, spin, at, gain = 1) {
  const m = of(d), dt = d.world.dt, X = m.X, V = m.V, c = m.c, hs = Math.hypot(v.x, v.z); m.read(dt);
  v.multiplyScalar(gain); if (hs > 1.5) v.y += Math.min(1.5, 0.35 + hs * 0.13); const sp = v.length(); if (sp > 11) v.multiplyScalar(11 / sp);
  // spin: the wrist's, and the twist of being thrown by one end
  const w = t3.copy(spin).clampLength(0, 8).multiplyScalar(0.35).addScaledVector(t2.crossVectors(at, v), 0.9).clampLength(0, 5.5), wx = w.x, wy = w.y, wz = w.z, keep = 0.2;
  for (const p of d.all) {
    if (p.detached || p.gone || p.pinned) continue; const x = p.pos.x - c.x, y = p.pos.y - c.y, z = p.pos.z - c.z;
    const nx = v.x + wy * z - wz * y, ny = v.y + wz * x - wx * z, nz = v.z + wx * y - wy * x, ox = (p.pos.x - p.prev.x) / dt, oy = (p.pos.y - p.prev.y) / dt, oz = (p.pos.z - p.prev.z) / dt;
    p.prev.set(p.pos.x - lerp(nx, ox, keep) * dt, p.pos.y - lerp(ny, oy, keep) * dt, p.pos.z - lerp(nz, oz, keep) * dt);
  }
  if (d.alive && m.alive) { m.fall(v.x, v.z, 'thrown'); d.state = 'down'; d.downT = Math.max(d.downT, 1.8 + Math.random()); } else m.mode = 'fall';
  m.by = true; m.told.clear(); m.limpT = 0; m.saved = false;
}

// ================================================================ being hit
// Is a moving hand (from a to b) against them? Where, and how deep.
export function touch(d, p, r = 0.055) { const n = near(d, p, r); return n; }
// Shoved out of the way of a hand or an arm: the bit that was touched moves, the rest follows.
export function press(n, deep) {
  const P = n.d.p, b = n.bone, ps = n.kind === 'head' ? [P.head] : n.kind === 'limb' ? [n.t > 0.5 ? b.b : b.a] : n.kind === 'neck' ? [P.neck] : [P.chest, P.lSh, P.rSh];
  for (const p of ps) if (!p.pinned && !p.gone) { p.pos.addScaledVector(n.n, -deep); p.prev.addScaledVector(n.n, -deep * 0.6); }
}
// Every blow comes through here. bone: a bone, or null for the trunk. point: where on the surface (world).
// dir: the way it was going. speed: m/s. how: 'fist', 'knee', 'stomp', 'wall', 'floor', 'body', or a tool's kind.
export function strike(d, bone, point, dir, speed, how) {
  const was = d.alive;
  const out = d.beat?.(bone, point, dir, speed, how === 'body' ? 'fist' : how);      // the harm (ragdoll.js)
  MU_HIT.on?.(d, bone, point, dir, speed, how, was);   // the sound and the buzz in your hand (main.js)
  react(d, bone, point, dir, speed, how); return out;
}
export const MU_HIT = { on: null };
const PUSH = { fist: 0.36, knee: 0.5, stomp: 0.5, wall: 0, floor: 0, body: 0.2 };
// What a blow does to the way they're standing.
export function react(d, bone, point, dir, speed, how) {
  const head = bone?.name === 'head', h = d.world.dt, k = PUSH[how] ?? 0.4, m = of(d), P = d.p, s = d.s;
  if (d.gone || !BODY2.on) return;
  if (bone && !bone.a.detached) { const v = Math.min(6, speed * (head ? 0.62 : 0.5)) * (k ? 1 : 0); for (const p of head ? [P.head] : [bone.a, bone.b]) if (!p.pinned && !p.gone) p.prev.addScaledVector(dir, -v * h); }
  if (!d.alive || d.state === 'out' || d.tased > 0) { if (k) for (const i of [NECK, CHEST, PEL]) { const p = P[NAMES[i]]; if (!p.pinned) p.prev.addScaledVector(dir, -speed * k * 0.35 * h); } if (m.grips.length === 0 && !d.alive) { m.mode ??= 'fall'; m.how = 'limp'; } return; }
  m.tone = Math.min(m.tone, clamp(1 - speed * 0.09, 0.25, 1)); m.guard = how === 'body' ? 0 : 1.1 + Math.random() * 0.6; if (dir.x * m.f.x + dir.z * m.f.z > 0.35) m.guard = 0;   // (from behind: they never saw it)
  m.fresh = 0.4;
  const daze = head ? clamp((speed - 3.5) * 0.11, 0, 0.5) : how === 'wall' || how === 'floor' ? clamp((speed - 4) * 0.05, 0, 0.25) : 0; m.daze = Math.min(1.3, m.daze + daze / (d.boss ? 3 : 1));
  // out cold: a hard one to the head, or one too many
  if (head && !d.boss && (speed > 7.5 && Math.random() < 0.55 || m.daze > 1 || speed > 5 && d.hp < d.maxHp * 0.2 && Math.random() < 0.4)) {
    d.state = 'out'; d.outT = 5 + Math.random() * 6; m.mode = 'fall'; m.how = 'limp'; m.dx = dir.x; m.dz = dir.z; m.daze = 0.6; d.constructor.say?.(d, 'passout'); return;
  }
  if (!k) return;
  if (!head && !bone) {
    const tm = d.torsoMesh, l = t1.copy(point).sub(tm.position).applyQuaternion(q1.copy(tm.quaternion).invert()), f = t2.copy(dir).applyQuaternion(q1);
    if (l.y < 0.03 * s && f.z < -0.2) { m.fold = Math.min(0.95, m.fold + clamp(speed * 0.13, 0.2, 0.9)); m.guard = 0; }                  // in the gut: doubled over it
    else if (Math.abs(l.x) > 0.09 * s) m.yawV = clamp(m.yawV + (l.z * f.x - l.x * f.z) / s * speed * 5.5, -7, 7);                      // on the shoulder: spun round by it
  }
  if (bone?.leg && d.state === 'stand' && speed > 3.5) { for (const p of [bone.a, bone.b]) if (!p.pinned) p.prev.addScaledVector(dir, -speed * 0.25 * h); if (speed > 6 || Math.random() < 0.35) { d.knockdown(0.8); return; } }
  if (m.grips.length || d.state !== 'stand') { for (const i of [NECK, CHEST, LSH, RSH, PEL]) { const p = P[NAMES[i]]; if (!p.pinned) p.prev.addScaledVector(dir, -speed * k * 0.3 * h); } return; }
  const pw = (speed - 1.2) * k * (head ? 1.12 : 1);
  if (d.fight && pw < 1.3) return;   // (a boxer takes the light ones standing)
  if (pw > 0.25) shove(d, dir.x, dir.z, pw);
}
