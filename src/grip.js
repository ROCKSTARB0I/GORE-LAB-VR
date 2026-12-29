// How your hand closes round whatever it holds: where the glove sits on the tool and what
// every finger joint does. main.js asks here first (place / pose); false = its own generic way.
//
// How it works. Each weapon's grip is cut into thin slices across its length, straight from the
// model (or from the moulded-grip outlines weapons.js records), and each slice kept as its outline
// (a convex polygon). The hand is put so its palm lies on the grip, then each finger is closed
// joint by joint, the way a real one does: all three joints bend together until a bone meets the
// grip, that joint stops and the ones beyond it keep closing until they meet it too. The thumb
// comes round the other side until it touches the grip or the fingers. The index finger of a gun
// hand is fitted three times: on the trigger face, with the trigger pulled, and lying straight
// along the frame above the guard (finger off the trigger). All of that is worked out once for
// each weapon, hand, glove thickness (and spot along a barrel for the hand that steadies it) and
// kept; every frame just eases the hand's joints toward the stored pose.
//
// Frames: tool space as the models are written (grip at the origin, -Z forward, +Y up, +X right).
// A grip's own frame: A runs along it toward the index finger (the web of the hand), F is the way
// the fingers point before they curl (they cross the grip's F face first), N goes from the palm into
// the grip. The hand's frame is the canonical left hand's (avatar.js RIG): palm down (-Y), fingers
// along -Z, thumb toward +X; a right hand is its mirror image.
import * as THREE from '../vendor/three.module.js';
import { RIG, GLOVES } from './avatar.js?v=66';
import { weaponInfo, buildWeapon, hasWeapon } from './weapons.js?v=66';
import { loft } from './handtools.js?v=66';
import { NECKS } from './grips.js?v=66';   // [body2]

const V3 = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const X = new V3(1, 0, 0), Y = new V3(0, 1, 0);
let G = null;
export function init(ctx) { G = ctx; warm(); }

// ================================================================ what each weapon's grip is
// type gun: a pistol grip (or a stock's wrist) with a trigger: index on the trigger or along the frame
//      handle: a handle you close your whole fist round (blades, bats, tools)
//      knuckles: fingers through the rings, the bar in the palm
// top / bot: the grip's line in tool space (top = the web of the hand's end); front: the way the fingers
// point before they curl round it (F). drop: from top down to the middle finger. keep(p): which bits of
// the model count as the grip. trig: the trigger's face (tool space) if not the model's own.
// sup: where the other hand goes: under (palm up under the barrel from f0 to f1, line at height y),
//      pump (the same, on the pump), fore (the vertical foregrip), bar (a bar across, from above).
// Handles: the middle finger goes on main.js's GRIPS point; theta / zc / fShift move the grip in the palm.
const P3 = (x, y, z) => new V3(x, y, z);
const SPEC = {
  // ---- pistols and revolvers: their moulded grips come from weapons.js (uprights)
  pistol: { type: 'gun' }, revolver: { type: 'gun', drop: 0.03 }, spawngun: { type: 'gun' },
  compact: { type: 'gun' }, service: { type: 'gun' }, handcannon: { type: 'gun' }, mpistol: { type: 'gun' },
  snub: { type: 'gun', drop: 0.026 }, hunter: { type: 'gun', drop: 0.03 }, taser: { type: 'gun' },
  // ---- long guns: a pistol grip, the other hand under the handguard
  smg: { type: 'gun', sup: { kind: 'vert', top: P3(0, 0.036, -0.13), bot: P3(0, -0.1, -0.127) } },
  rifle: { type: 'gun', sup: { kind: 'under', f0: 0.2, f1: 0.42, y: 0.034 } },
  bullpup: { type: 'gun', sup: { kind: 'under', f0: 0.12, f1: 0.3, y: 0.03 } },
  sniper: { type: 'gun', src: 'mesh', top: P3(0, 0.022, 0.05), bot: P3(0, -0.014, 0.125), front: P3(0, -1, -0.35), R: 0.06, fShift: -0.014, keep: p => p.z > 0.028 && p.y < 0.042, sup: { kind: 'under', f0: 0.22, f1: 0.5, y: 0.03 } },
  crossbow: { type: 'gun', sup: { kind: 'under', f0: 0.1, f1: 0.3, y: 0.03 } },
  minigun: { type: 'gun', sup: { kind: 'under', f0: 0.12, f1: 0.5, y: 0 } },
  rocket: { type: 'gun', sup: { kind: 'fore' } }, launcher: { type: 'gun', sup: { kind: 'fore' } }, flamethrower: { type: 'gun', sup: { kind: 'fore' } },
  // stocks you hold by the wrist
  shotgun: { type: 'gun', src: 'mesh', top: P3(0, 0.032, 0.066), bot: P3(0, 0.004, 0.14), front: P3(0, -1, -0.35), R: 0.04, sup: { kind: 'pump', f0: 0.3, f1: 0.42, y: 0.02 } },
  lever: { type: 'gun', src: 'mesh', top: P3(0, 0.03, 0.05), bot: P3(0, 0.016, 0.135), front: P3(0, -1, -0.3), R: 0.04, sup: { kind: 'under', f0: 0.12, f1: 0.3, y: 0.03 } },
  sawnoff: { type: 'gun', src: 'mesh', top: P3(0, 0.03, 0.05), bot: P3(0, -0.05, 0.089), front: P3(0, 0, -1), R: 0.045, keep: p => p.z > 0.035, sup: { kind: 'under', f0: 0.08, f1: 0.18, y: 0.032 } },
  // ---- tools held like a gun
  chainsaw: { type: 'gun', src: 'mesh', top: P3(0, 0.06, 0.078), bot: P3(0, -0.01, 0.1215), front: P3(0, 0, -1), R: 0.03, keep: p => p.z > 0.06, trig: P3(0, 0.022, 0.073), sup: { kind: 'bar', at: P3(0, 0.1275, -0.11), A: X, N: P3(0, -1, 0) } },
  handsaw: { type: 'gun', src: 'mesh', top: P3(0, 0.03, 0.018), bot: P3(0, -0.04, 0.026), front: P3(0, 0, -1), R: 0.04, keep: p => p.z > 0.006, noTrig: true },
  // ---- handles
  knife: { type: 'handle' }, machete: { type: 'handle' }, katana: { type: 'handle' }, bat: { type: 'handle' }, hammer: { type: 'handle' },
  axe: { type: 'handle' }, sledge: { type: 'handle' }, arm: { type: 'handle', R: 0.05 }, remote: { type: 'handle', thumb: 'along' },
  crowbar: { type: 'handle' }, pipe: { type: 'handle' }, switchblade: { type: 'handle' }, tomahawk: { type: 'handle' }, nailbat: { type: 'handle' },
  pickaxe: { type: 'handle' }, bottle: { type: 'handle' }, cleaver: { type: 'handle' },
  knuckles: { type: 'knuckles' },
  bonesaw: { type: 'handle' }, defib: { type: 'gun' }, nailgun: { type: 'gun' }, grapple: { type: 'gun' }, gravglove: { type: 'gun' }, beartrap: { type: 'handle' }, tripwire: { type: 'handle', R: 0.05 },   // [v71]
};
const HANDLE_R = 0.032;   // how far from a handle's line its slices reach

// the moulded grip nearest the hand (weapons.js uprights), and the trigger nearest that
function gunInfo(kind) {
  const info = hasWeapon(kind) ? weaponInfo(kind) : null;
  if (!info) return null;
  let best = null, bd = Infinity;
  for (const u of info.uprights) {
    const r = u.rings, top = r[0], bot = r[r.length - 1];
    if (top[0] - bot[0] < 0.035 || top[1] > 0.15) continue;    // not a hand-sized grip, or a foregrip
    const d = Math.hypot(top[1], top[0] - 0.01) + (u.mat === 'blued' ? 0.002 : 0);
    if (d < bd) { bd = d; best = u; }
  }
  // grips moulded in two parts (a frame and the panels on it) go together
  const grips = best ? info.uprights.filter(u => u === best || (Math.abs(u.rings[0][1] - best.rings[0][1]) < 0.02 && Math.abs(u.rings[0][0] - best.rings[0][0]) < 0.02)) : [];
  let trig = null, td = Infinity;
  for (const t of info.triggers) {
    const d = best ? Math.abs(t.m - best.rings[0][1]) + Math.abs(t.top - best.rings[0][0]) * 0.5 : Math.abs(t.m);
    if (d < td) { td = d; trig = t; }
  }
  return { grips, trig, info };
}

// ================================================================ slicing a shape into outlines
const tv = new V3(), tv2 = new V3(), tv3 = new V3(), tm = new M4(), tm2 = new M4();
// every triangle of an object's meshes, in its own space (9 numbers each)
function trianglesOf(root) {
  if (!root) return new Float32Array(0);
  root.updateMatrixWorld(true);
  const inv = new M4().copy(root.matrixWorld).invert(), out = [], v = new V3(), m = new M4();
  const seen = o => { for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return false; return true; };
  root.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || !seen(o) || !o.geometry?.attributes?.position) return;
    m.multiplyMatrices(inv, o.matrixWorld);
    const g = o.geometry, P = g.attributes.position, I = g.index, n = I ? I.count : P.count;
    for (let k = 0; k < n; k++) { v.fromBufferAttribute(P, I ? I.getX(k) : k).applyMatrix4(m); out.push(v.x, v.y, v.z); }
  });
  return new Float32Array(out);
}
// the moulded grips as triangles
function uprightTriangles(grips) {
  const g = new THREE.Group(), Zv = new V3(0, 0, 1);
  for (const u of grips) g.add(new THREE.Mesh(loft(u.rings.map(([y, f, rx, rz, n = 2.8]) => ({ at: new V3(u.x, y, -f), x: rx, y: rz, n, side: X, up: Zv })), 28)));
  const t = trianglesOf(g);
  g.children.forEach(m => m.geometry.dispose());
  return t;
}
// convex hull (monotone chain) of [x0, y0, x1, y1, ...]; counter-clockwise, flat array
function hull(pts) {
  const n = pts.length / 2; if (n < 3) return null;
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => pts[2 * a] - pts[2 * b] || pts[2 * a + 1] - pts[2 * b + 1]);
  const cr = (o, a, b) => (pts[2 * a] - pts[2 * o]) * (pts[2 * b + 1] - pts[2 * o + 1]) - (pts[2 * a + 1] - pts[2 * o + 1]) * (pts[2 * b] - pts[2 * o]);
  const lo = [], up = [];
  for (const i of idx) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], i) <= 0) lo.pop(); lo.push(i); }
  for (let k = idx.length - 1; k >= 0; k--) { const i = idx[k]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], i) <= 0) up.pop(); up.push(i); }
  const h = lo.slice(0, -1).concat(up.slice(0, -1));
  if (h.length < 3) return null;
  const out = new Float32Array(h.length * 2); h.forEach((i, k) => { out[2 * k] = pts[2 * i]; out[2 * k + 1] = pts[2 * i + 1]; });
  return out;
}
// signed distance from (x, y) to a convex counter-clockwise polygon
function polySD(P, x, y) {
  const n = P.length / 2; let d = Infinity, inside = true;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ex = P[2 * i] - P[2 * j], ey = P[2 * i + 1] - P[2 * j + 1], wx = x - P[2 * j], wy = y - P[2 * j + 1];
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-12), 0, 1), dx = wx - ex * t, dy = wy - ey * t;
    d = Math.min(d, dx * dx + dy * dy);
    if (ex * wy - ey * wx < 0) inside = false;
  }
  return inside ? -Math.sqrt(d) : Math.sqrt(d);
}
// Cut triangles into slices across a grip's frame { O, A, F, N } (tool space), every `step` along A
// from a0 to a1, keeping what's within R of the line (and passes keep). -> { a0, step, polys: [Float32Array | null] }
function slice(tris, fr, a0, a1, step, R, keep) {
  const ns = Math.floor((a1 - a0) / step + 1e-6) + 1, pts = Array.from({ length: ns }, () => []);
  const { O, A, F, N } = fr, va = [0, 0, 0], vf = [0, 0, 0], vn = [0, 0, 0];
  for (let t = 0; t < tris.length; t += 9) {
    let amin = Infinity, amax = -Infinity;
    for (let j = 0; j < 3; j++) {
      const x = tris[t + 3 * j] - O.x, y = tris[t + 3 * j + 1] - O.y, z = tris[t + 3 * j + 2] - O.z;
      va[j] = x * A.x + y * A.y + z * A.z; vf[j] = x * F.x + y * F.y + z * F.z; vn[j] = x * N.x + y * N.y + z * N.z;
      if (va[j] < amin) amin = va[j]; if (va[j] > amax) amax = va[j];
    }
    if (amax < a0 || amin > a1) continue;
    if ((vf[0] > R && vf[1] > R && vf[2] > R) || (vf[0] < -R && vf[1] < -R && vf[2] < -R) || (vn[0] > R && vn[1] > R && vn[2] > R) || (vn[0] < -R && vn[1] < -R && vn[2] < -R)) continue;
    for (let i = Math.max(0, Math.ceil((amin - a0) / step)); i <= Math.min(ns - 1, Math.floor((amax - a0) / step)); i++) {
      const ap = a0 + i * step;
      for (let j = 0; j < 3; j++) {
        const k = (j + 1) % 3, da = va[j] - ap, db = va[k] - ap;
        if ((da < 0) === (db < 0) || da === db) continue;
        const u = da / (da - db), f = vf[j] + (vf[k] - vf[j]) * u, n = vn[j] + (vn[k] - vn[j]) * u;
        if (f * f + n * n > R * R) continue;
        if (keep) {
          tv.set(tris[t + 3 * j], tris[t + 3 * j + 1], tris[t + 3 * j + 2]).lerp(tv2.set(tris[t + 3 * k], tris[t + 3 * k + 1], tris[t + 3 * k + 2]), u);
          if (!keep(tv)) continue;
        }
        pts[i].push(f, n);
      }
    }
  }
  return { a0, step, polys: pts.map(hull) };
}
// signed distance to a stack of slices at a point in the grip's frame
function stackSD(S, a, f, n) {
  const u = (a - S.a0) / S.step, ns = S.polys.length;
  if (u <= 0 || u >= ns - 1) {
    const i = u <= 0 ? 0 : ns - 1, P = S.polys[i];
    if (!P) return 1;
    const d = polySD(P, f, n), da = u <= 0 ? -u * S.step : (u - ns + 1) * S.step;
    return d > 0 ? Math.hypot(d, da) : Math.max(d, da);
  }
  const i = Math.floor(u), w = u - i, P0 = S.polys[i], P1 = S.polys[i + 1];
  if (!P0 && !P1) return 1;
  if (!P0) return Math.max(polySD(P1, f, n), (1 - w) * S.step);
  if (!P1) return Math.max(polySD(P0, f, n), w * S.step);
  return lerp(polySD(P0, f, n), polySD(P1, f, n), w);
}
// several stacks together (the grip, and the frame above it)
const unionSD = (L, a, f, n) => { let d = Infinity; for (const S of L) { const x = stackSD(S, a, f, n); if (x < d) d = x; } return d; };
// a stack looked at from `off` further along it
const shifted = (S, off) => ({ a0: S.a0 - off, step: S.step, polys: S.polys });

// ================================================================ the hand
const CH = RIG.CHAINS;
const SOFT = 0.0006;    // how far skin squashes against a hard grip
const PAD = [0.88, 0.88, 0.88];   // the palm side of a finger bone, as a share of its radius (pads included)
const fingerR = (c, k, t) => lerp(CH[c].r[k], CH[c].r[k + 1], t);
// the palm's surface under (x, z) (canonical frame)
function palmY(x, z) {
  let lo = -0.05, hi = 0;
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (RIG.handSDF(x, m, z) > 0) lo = m; else hi = m; }
  return hi;
}
const restJ = () => ({
  f: [0, 1, 2, 3].map(i => [RIG.REST_FLEX[i][0], RIG.REST_FLEX[i][1], 0.04 + 0.66 * RIG.REST_FLEX[i][1], RIG.CONVERGE[i]]),
  cup: 0.16, tq: RIG.thumbKeys.TH_RELAX.q.clone(), t1: RIG.thumbKeys.TH_RELAX.f1, t2: RIG.thumbKeys.TH_RELAX.f2, swell: 0.8,
});
const copyJ = J => ({ f: J.f.map(a => a.slice()), cup: J.cup, tq: J.tq.clone(), t1: J.t1, t2: J.t2, swell: J.swell });

// A fit: the grip's frame in the canonical hand frame, and the grip's distance function there.
class Fit {
  constructor(stacks, thick) { this.stacks = stacks; this.thick = thick; this.O = new V3(); this.A = new V3(); this.F = new V3(); this.N = new V3(); }
  sd(p) { tv3.subVectors(p, this.O); return unionSD(this.stacks, tv3.dot(this.A), tv3.dot(this.F), tv3.dot(this.N)); }
  at(a, f, n, out = new V3()) { return out.copy(this.O).addScaledVector(this.A, a).addScaledVector(this.F, f).addScaledVector(this.N, n); }
}
const sp = new V3();
// lowest bone (from `from` on) of finger c that's into the grip (-1 = none)
function fingerHit(fit, c, from = 0) {
  const P = RIG.FK[c];
  for (let k = from; k < 3; k++) {
    const ts = k === 0 ? [0.3, 0.55, 0.8, 1] : k === 2 ? [0, 0.3, 0.6, 0.82] : [0, 0.35, 0.7, 1];
    for (const t of ts) {
      sp.copy(P[k]).lerp(P[k + 1], t);
      const r = fingerR(c, k, t) * PAD[k] + fit.thick - SOFT;
      if (fit.sd(sp) < r) return k;
    }
  }
  return -1;
}
// close finger c joint by joint round the grip (J.f[c] is updated)
function curl(fit, J, c) {
  const F = J.f[c], G0 = RIG.GRIP[c], lim = RIG.FIST[c].map((x, k) => x + (k === 2 ? 0.15 : 0.05)), m = Math.max(...G0), rate = G0.map(x => x / m);
  let frozen = 0;
  const step = 0.03;
  RIG.fk(J);
  if (fingerHit(fit, c) >= 0) return false;   // already in it, open: leave it
  const save = [0, 0, 0], want = [0, 0, 0];
  for (let it = 0; it < 220 && frozen < 3; it++) {
    let moved = false;
    for (let k = 0; k < 3; k++) { save[k] = F[k]; want[k] = k < frozen ? F[k] : Math.min(lim[k], F[k] + rate[k] * step); if (want[k] !== F[k]) moved = true; }
    if (!moved) break;
    for (let k = 0; k < 3; k++) F[k] = want[k];
    RIG.fk(J);
    const hit = fingerHit(fit, c);
    if (hit < 0) continue;
    let lo = 0, hi = 1, h2 = hit;
    for (let b = 0; b < 6; b++) {
      const mid = (lo + hi) / 2;
      for (let k = 0; k < 3; k++) F[k] = lerp(save[k], want[k], mid);
      RIG.fk(J);
      const hh = fingerHit(fit, c);
      if (hh < 0) lo = mid; else { hi = mid; h2 = hh; }
    }
    for (let k = 0; k < 3; k++) F[k] = lerp(save[k], want[k], lo);
    frozen = Math.max(frozen, h2 + 1);
  }
  RIG.fk(J);
  return true;
}
// shortest distance between segments p0-p1 and q0-q1
const d1 = new V3(), d2 = new V3(), rr = new V3(), c1 = new V3(), c2 = new V3();
function segSeg(p0, p1, q0, q1) {
  d1.subVectors(p1, p0); d2.subVectors(q1, q0); rr.subVectors(p0, q0);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(rr);
  let s, t;
  if (a < 1e-12 && e < 1e-12) return rr.length();
  if (a < 1e-12) { s = 0; t = clamp(f / e, 0, 1); }
  else {
    const c = d1.dot(rr);
    if (e < 1e-12) { t = 0; s = clamp(-c / a, 0, 1); }
    else {
      const b = d1.dot(d2), den = a * e - b * b;
      s = den > 1e-12 ? clamp((b * f - c * e) / den, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  c1.copy(p0).addScaledVector(d1, s); c2.copy(q0).addScaledVector(d2, t);
  return c1.distanceTo(c2);
}
// is the thumb into the grip or a finger?
const e0 = new V3(), e1 = new V3();
function thumbHit(fit) {
  const T = RIG.FK[4];
  for (let k = 1; k < 3; k++) {
    for (const t of k === 2 ? [0, 0.3, 0.6, 0.8] : [0, 0.35, 0.7, 1]) {
      sp.copy(T[k]).lerp(T[k + 1], t);
      if (fit.sd(sp) < fingerR(4, k, t) * 0.9 + fit.thick - SOFT) return true;
    }
    const te = k === 2 ? e0.copy(T[2]).lerp(T[3], 0.85) : T[k + 1];
    for (let c = 0; c < 4; c++) {
      const P = RIG.FK[c];
      for (let j = 0; j < 3; j++) {
        const lim = CH[4].r[k + 1] * 0.92 + CH[c].r[j + 1] * 0.92 + 2 * fit.thick - SOFT;
        if (segSeg(T[k], te, P[j], j === 2 ? e1.copy(P[2]).lerp(P[3], 0.85) : P[j + 1]) < lim) return true;
      }
    }
  }
  return false;
}
// the thumb's way round: 0 resting beside the hand, 1 round a handle, 2 folded over the fingers
const TK = RIG.thumbKeys;
function thumbAt(J, u, e) {
  const [a, b, w] = u <= 1 ? [TK.TH_RELAX, TK.TH_GRIP, u] : [TK.TH_GRIP, TK.TH_OVER, u - 1];
  J.tq.copy(a.q).slerp(b.q, w); J.t1 = lerp(a.f1, b.f1, w) + e; J.t2 = lerp(a.f2, b.f2, w) + e * 0.8;
}
// lying along the grip's side, pointing forward (on a remote's buttons)
function thumbAlong(J, u, e) {
  const a = TK.TH_RELAX, b = TK.TH_ALONG;
  J.tq.copy(a.q).slerp(b.q, u); J.t1 = lerp(a.f1, b.f1, u) + e; J.t2 = lerp(a.f2, b.f2, u) + e * 0.6;
}
// bring the thumb round as far as it'll go (up to uMax), then close it onto whatever's there
function wrapThumb(fit, J, uMax = 1.6, way = thumbAt) {
  let best = 0;
  for (let u = 0; u <= uMax + 1e-6; u += 0.05) {
    way(J, u, -0.35); RIG.thumbFK(J);
    if (thumbHit(fit)) break;
    best = u;
  }
  let lo = -0.35, hi = 1.0;
  way(J, best, hi); RIG.thumbFK(J);
  if (!thumbHit(fit)) lo = hi;
  else for (let b = 0; b < 10; b++) { const m = (lo + hi) / 2; way(J, best, m); RIG.thumbFK(J); if (thumbHit(fit)) hi = m; else lo = m; }
  way(J, best, lo); RIG.thumbFK(J);
  return best;
}
// how far the thumb is into the grip or the fingers (sum of squared depths)
const AXES = [new V3(1, 0, 0), new V3(0, 1, 0), new V3(0, 0, 1)], tqa = new Q(), tq0 = new Q();
function thumbPen(fit) {
  const T = RIG.FK[4];
  let pen = 0;
  for (let k = 0; k < 3; k++) {
    for (const t of k === 0 ? [0.7, 1] : k === 2 ? [0, 0.3, 0.6, 0.8] : [0, 0.35, 0.7, 1]) {
      sp.copy(T[k]).lerp(T[k + 1], t);
      const g = fit.sd(sp) - (fingerR(4, k, t) * 0.9 + fit.thick - SOFT);
      if (g < 0) pen += g * g;
    }
    if (k === 0) continue;
    const te = k === 2 ? e0.copy(T[2]).lerp(T[3], 0.85) : T[k + 1];
    for (let c = 0; c < 4; c++) {
      const P = RIG.FK[c];
      for (let j = 0; j < 3; j++) {
        const g = segSeg(T[k], te, P[j], j === 2 ? e1.copy(P[2]).lerp(P[3], 0.85) : P[j + 1]) - (CH[4].r[k + 1] * 0.92 + CH[c].r[j + 1] * 0.92 + 2 * fit.thick - SOFT);
        if (g < 0) pen += g * g;
      }
    }
  }
  return pen;
}
const tpad = new V3();
// The thumb's pad onto a goal point without going into the grip or the fingers: pattern search over the
// turn of its hand bone (about the hand's three axes, from a few starts along its usual way round) and
// its two joints.
function fitThumb(fit, J, goal, starts = [0.4, 0.8, 1.2]) {
  let bestAll = Infinity, keep = null;
  for (const u0 of starts) {
    thumbAt(J, u0, 0); tq0.copy(J.tq);
    const t10 = J.t1, t20 = J.t2;
    const ev = v => {
      J.tq.copy(tq0);
      for (let k = 0; k < 3; k++) J.tq.premultiply(tqa.setFromAxisAngle(AXES[k], v[k]));
      J.t1 = clamp(t10 + v[3], -0.3, 1.5); J.t2 = clamp(t20 + v[4], -0.4, 1.5);
      RIG.thumbFK(J);
      tpad.copy(RIG.FK[4][2]).lerp(RIG.FK[4][3], 0.5);
      return tpad.distanceToSquared(goal) + 300 * thumbPen(fit);
    };
    let x = [0, 0, 0, 0, 0], step = [0.3, 0.3, 0.3, 0.3, 0.3], best = ev(x);
    for (let it = 0; it < 300; it++) {
      let improved = false;
      for (let k = 0; k < 5; k++) for (const s of [1, -1]) {
        const y = x.slice(); y[k] += s * step[k];
        const c = ev(y);
        if (c < best - 1e-12) { best = c; x = y; improved = true; }
      }
      if (!improved) { step = step.map(v => v / 2); if (step[0] < 0.004) break; }
    }
    if (best < bestAll) { bestAll = best; ev(x); keep = [J.tq.clone(), J.t1, J.t2]; }
  }
  J.tq.copy(keep[0]); J.t1 = keep[1]; J.t2 = keep[2]; RIG.thumbFK(J);
  return bestAll;
}
// the far side of the grip (from the palm) at a, in the hand's frame: where a thumb would press
function farSide(fit, a, fShift = 0, out = new V3()) {
  let nmax = -Infinity, fs = 0, k = 0, P = null;
  for (const S of fit.stacks) { const i = Math.round((a - S.a0) / S.step); if (S.polys[i]) { P = S.polys[i]; break; } }
  if (!P) return fit.at(a, 0, 0.02, out);
  for (let i = 1; i < P.length; i += 2) nmax = Math.max(nmax, P[i]);
  for (let i = 0; i < P.length; i += 2) if (P[i + 1] > nmax - 0.002) { fs += P[i]; k++; }
  return fit.at(a, fs / k + fShift, nmax + CH[4].r[3] * 0.9 + fit.thick, out);
}
// the side of the grip away from the fingers (-F), nk of the way from the palm face to the far face:
// where a thumb lying along the grip goes
function backSide(fit, a, nk, out = new V3()) {
  let fmin = Infinity, n0 = Infinity, n1 = -Infinity, P = null;
  for (const S of fit.stacks) { const i = Math.round((a - S.a0) / S.step); if (S.polys[i]) { P = S.polys[i]; break; } }
  if (!P) return fit.at(a, -0.02, 0.01, out);
  for (let i = 0; i < P.length; i += 2) { fmin = Math.min(fmin, P[i]); n0 = Math.min(n0, P[i + 1]); n1 = Math.max(n1, P[i + 1]); }
  return fit.at(a, fmin - CH[4].r[3] * 0.9 - fit.thick, lerp(n0, n1, nk), out);
}
// The index finger to a goal (cost, after RIG.fk): pattern search over knuckle, middle joint and spread
// (the end joint follows the middle one, dipK of it).
function fitIndex(J, cost, start, dipK = 0.75) {
  const F = J.f[0];
  const ev = v => { F[0] = clamp(v[0], -0.25, 1.65); F[1] = clamp(v[1], 0, 1.95); F[2] = clamp(v[1] * dipK, 0, 1.3); F[3] = clamp(v[2], -0.35, 0.45); RIG.fk(J); return cost(); };
  let x = start.slice(), step = [0.25, 0.25, 0.08], best = ev(x);
  for (let it = 0; it < 400; it++) {
    let improved = false;
    for (let k = 0; k < 3; k++) for (const s of [1, -1]) {
      const y = x.slice(); y[k] += s * step[k];
      const c = ev(y);
      if (c < best - 1e-12) { best = c; x = y; improved = true; }
    }
    if (!improved) { step = step.map(v => v / 2); if (step[0] < 0.002) break; }
  }
  ev(x);
  return best;
}
const pad = new V3(), lineP = new V3(), lineD = new V3();
function indexPad(out = pad) { return out.copy(RIG.FK[0][2]).lerp(RIG.FK[0][3], 0.45); }
function distToLine(p) { tv.subVectors(p, lineP); return tv.addScaledVector(lineD, -tv.dot(lineD)).lengthSq(); }

// ================================================================ fitting a hand to a grip
const thickOf = h => { const id = h.glove?.userData?.gloveId; return id && GLOVES[id] ? GLOVES[id].thick : 0; };
const thickKey = t => Math.round(t / 0.0004);
// a grip's frame in tool space for one hand (s: 1 left, -1 right): F fixed, or N fixed (F follows)
function frameOf(O, A, F, N, s) {
  A = A.clone().normalize();
  if (N) { N = N.clone().addScaledVector(A, -N.dot(A)).normalize(); F = new V3().crossVectors(N, A).multiplyScalar(-s); }
  else { F = F.clone().addScaledVector(A, -F.dot(A)).normalize(); N = new V3().crossVectors(A, F).multiplyScalar(-s); }
  return { O: O.clone(), A, F, N };
}
// Put the grip in the hand: the palm's surface on the grip's palm-side face at a = 0 (of stack S).
// theta turns the grip's line in the palm (index end toward the fingertips), zc is where on the
// palm it lies (canonical z), fShift slides the grip toward the fingers (+) or the heel (-).
function seat(fit, S, o = {}) {
  const th = o.theta ?? 0.22;
  fit.A.set(Math.cos(th), 0, -Math.sin(th)); fit.F.set(-Math.sin(th), 0, -Math.cos(th)); fit.N.set(0, -1, 0);
  if (o.tilt) { fit.A.applyAxisAngle(fit.F, o.tilt); fit.N.applyAxisAngle(fit.F, o.tilt); }
  const xm = o.xm ?? 0.0089, zc = o.zc ?? -0.012, py = palmY(xm, zc);
  // the grip's palm-side face at the middle finger's level
  let P = null;
  for (let d = 0; d < 6 && !P; d++) for (const sg of [1, -1]) { const i = Math.round((0 - S.a0) / S.step) + sg * d; if (S.polys[i]) { P = S.polys[i]; break; } }
  let nmin = 0, fc = 0;
  if (P) {
    nmin = Infinity; for (let i = 1; i < P.length; i += 2) nmin = Math.min(nmin, P[i]);
    let k = 0; for (let i = 0; i < P.length; i += 2) if (P[i + 1] < nmin + 0.0015) { fc += P[i]; k++; }
    fc /= k;
  }
  fc += o.fShift ?? 0;
  fit.O.set(xm, py, zc).addScaledVector(fit.N, fit.thick - nmin).addScaledVector(fit.F, -fc);
}
// the tool-to-hand turn and the meeting points, for place()
function placement(fr, fit, s) {
  const side = s > 0 ? 'left' : 'right';
  const Ar = RIG.toRoot(fit.A, side, new V3(), 0), Fr = RIG.toRoot(fit.F, side, new V3(), 0), Nr = RIG.toRoot(fit.N, side, new V3(), 0);
  tm.makeBasis(fr.A, fr.F, fr.N); tm2.makeBasis(Ar, Fr, Nr).transpose();
  const q = new THREE.Quaternion().setFromRotationMatrix(tm.multiply(tm2));
  return { q, Ot: fr.O.clone(), Or: RIG.toRoot(fit.O, side, new V3(), 1) };
}

// ---- per kind and hand: the grip's frame and slices
const kinds = new Map();
function kindData(kind, mesh, s) {
  const key = kind + (s > 0 ? 'L' : 'R');
  if (kinds.has(key)) return kinds.get(key);
  const sp0 = SPEC[kind];
  if (!sp0) { kinds.set(key, null); return null; }
  const spec = { ...sp0 }, D = { spec, kind };
  let tris = null;
  const meshTris = () => tris ??= trianglesOf(mesh ?? (hasWeapon(kind) ? buildWeapon(kind) : null));
  if (spec.type === 'gun') {
    const gi = gunInfo(kind);
    let top, bot;
    if (spec.top) { top = spec.top; bot = spec.bot; }
    else { const g0 = gi.grips[0], r = g0.rings; top = P3(g0.x, r[0][0], -r[0][1]); bot = P3(g0.x, r[r.length - 1][0], -r[r.length - 1][1]); }
    const L = top.distanceTo(bot);
    const fr = frameOf(top, tv.subVectors(top, bot), spec.front ?? P3(0, 0, -1), null, s);
    const gt = spec.src === 'mesh' ? meshTris() : uprightTriangles(gi.grips);
    const grip = slice(gt, fr, -L - 0.008, 0.004, 0.004, spec.R ?? 0.045, spec.keep);
    // the frame above the grip (the web of the hand and the thumb press against it)
    const frame = slice(meshTris(), fr, 0.006, 0.05, 0.004, 0.05, p => p.y > top.y - 0.004);
    D.fr = fr; D.stacks = [grip, frame]; D.L = L;
    // the trigger: its face, where the pad goes
    const T = gi?.trig;
    if (!spec.noTrig && (spec.trig || T)) {
      D.trig = spec.trig ? spec.trig.clone() : P3(0, T.top - T.drop * 0.5, -(T.m + 0.0035));
      D.guardTop = spec.trig ? spec.trig.y + 0.012 : T.top;
      D.guardFront = spec.trig ? -spec.trig.z + 0.03 : (T.f1 ?? T.m + 0.024);
    } else { D.guardTop = top.y - 0.006; D.guardFront = -top.z + 0.06; }
    // how wide the frame is just above the guard (for the finger that rests along it)
    let hw = 0.009;
    { const z = -(D.guardFront - 0.012), y = D.guardTop + 0.008, t = meshTris();
      for (let i = 0; i < t.length; i += 3) if (Math.abs(t[i + 2] - z) < 0.02 && Math.abs(t[i + 1] - y) < 0.006 && Math.abs(t[i]) < 0.04) hw = Math.max(hw, Math.abs(t[i])); }
    D.hw = hw;
    if (spec.sup) D.sup = supportData(spec.sup, meshTris, s, gi);
  } else {
    const knuck = spec.type === 'knuckles', gp = knuck ? P3(0, 0, 0.016) : P3(...(G?.GRIPS?.[kind]?.[0] ?? [0, 0, 0]));
    const fr = knuck ? frameOf(gp, Y, P3(0, 0, -1), null, s) : frameOf(P3(0, gp.y, gp.z), P3(0, 0, -1), P3(0, -1, 0), null, s);
    const st = knuck ? slice(meshTris(), fr, -0.06, 0.06, 0.004, 0.03, p => p.z > 0.006) : slice(meshTris(), fr, -0.16, 0.16, 0.004, spec.R ?? HANDLE_R, spec.keep);
    D.fr = fr; D.stacks = [st];
  }
  kinds.set(key, D);
  return D;
}
// where the other hand goes on a long gun
function supportData(sup, meshTris, s, gi) {
  if (sup.kind === 'under' || sup.kind === 'pump') {
    // Palm under the handguard turned a little up the far side, the hand yawed so its knuckle line
    // runs across the guard on a slant: fingers up the far side and forward, forearm back and down
    // towards the body as a real support arm is. Each 2 cm along the guard gets its own slices.
    const yaw = sup.yaw ?? 0.6, roll = sup.roll ?? 0.35;
    const A = P3(-s * Math.sin(yaw), 0, -Math.cos(yaw)), N = P3(s * Math.sin(roll), Math.cos(roll), 0);
    const at = f => { const fr = frameOf(P3(0, sup.y, -f), A, null, N, s); return { fr, stacks: [slice(meshTris(), fr, -0.06, 0.06, 0.004, 0.06)] }; };
    return { kind: sup.kind, at, f0: sup.f0, f1: sup.f1 };
  }
  if (sup.kind === 'vert') {
    // a vertical part held like a foregrip (the SMG's magazine)
    const L = sup.top.distanceTo(sup.bot), fr = frameOf(sup.top, tv.subVectors(sup.top, sup.bot), P3(0, 0, -1), null, s);
    return { kind: 'fore', fr, stacks: [slice(meshTris(), fr, -L - 0.008, 0.004, 0.004, 0.05, p => p.y < sup.top.y)], L };
  }
  if (sup.kind === 'fore') {
    // a vertical foregrip (the one farthest forward of the moulded grips)
    const u = gi.info.uprights.filter(u => u.rings[0][1] > 0.15).sort((a, b) => b.rings[0][1] - a.rings[0][1])[0];
    if (!u) return null;
    const r = u.rings, top = P3(u.x, r[0][0], -r[0][1]), bot = P3(u.x, r[r.length - 1][0], -r[r.length - 1][1]), L = top.distanceTo(bot);
    const fr = frameOf(top, tv.subVectors(top, bot), P3(0, 0, -1), null, s);
    const st = slice(uprightTriangles([u]), fr, -L - 0.008, 0.004, 0.004, 0.045);
    const frame = slice(meshTris(), fr, 0.006, 0.04, 0.004, 0.05, p => p.y > top.y - 0.004);
    return { kind: 'fore', fr, stacks: [st, frame], L };
  }
  if (sup.kind === 'bar') {
    const fr = frameOf(sup.at, sup.A.clone().multiplyScalar(s), null, sup.N, s);
    return { kind: 'bar', fr, stacks: [slice(meshTris(), fr, -0.06, 0.06, 0.004, 0.03)] };
  }
  return null;
}

// ---- solving a whole hand
// gun hand: palm on the grip, the web up under the frame, three fingers round the grip, the thumb
// round the other side, and the index finger three ways (trigger face, pulled, along the frame)
function solveGun(D, s, thick) {
  const sp = D.spec, J = restJ(), fit = new Fit(D.stacks, thick);
  // the grip's a = 0 is its top; the middle finger goes `drop` below it
  const drop = sp.drop ?? 0.032;
  seat(fit, shifted(D.stacks[0], -drop), { theta: sp.theta ?? 0.12, zc: sp.zc ?? -0.006, fShift: sp.fShift ?? 0.004 });
  fit.O.addScaledVector(fit.A, drop);
  for (const c of [1, 2, 3]) curl(fit, J, c);
  const out = { fit, place: placement(D.fr, fit, s) };
  // the index finger, three ways
  const toC = (p, o = new V3()) => { tv.subVectors(p, D.fr.O); return fit.at(tv.dot(D.fr.A), tv.dot(D.fr.F), tv.dot(D.fr.N), o); };
  const dirC = (d, o = new V3()) => o.copy(fit.A).multiplyScalar(d.dot(D.fr.A)).addScaledVector(fit.F, d.dot(D.fr.F)).addScaledVector(fit.N, d.dot(D.fr.N)).normalize();
  const rIdx = CH[0].r[2] * PAD[2] + thick, back = dirC(P3(0, 0, 1));   // back: the way a trigger's pulled
  if (D.trig) {
    const T0 = toC(D.trig).addScaledVector(back, -rIdx), T1 = T0.clone().addScaledVector(back, 0.007);
    fitIndex(J, () => indexPad().distanceToSquared(T0), [0.75, 0.9, RIG.CONVERGE[0]]);
    out.touch = J.f[0].slice();
    fitIndex(J, () => indexPad().distanceToSquared(T1), [J.f[0][0], J.f[0][1], J.f[0][3]]);
    out.pull = J.f[0].slice();
    out.trigC = T0;
  }
  // off the trigger: straight along the frame on the palm side, just above the guard
  {
    const yL = D.guardTop + CH[0].r[1] * 0.95 + thick, zL = -(D.guardFront - 0.01), n = -(D.hw + CH[0].r[1] * 0.95 + thick);
    tv2.set(0, yL, zL).sub(D.fr.O);
    lineP.copy(fit.at(tv2.dot(D.fr.A), tv2.dot(D.fr.F), n));
    dirC(P3(0, 0, -1), lineD);
    fitIndex(J, () => distToLine(RIG.FK[0][1]) + distToLine(RIG.FK[0][2]) + 0.6 * distToLine(tv2.copy(RIG.FK[0][2]).lerp(RIG.FK[0][3], 0.7)) + 2e-5 * J.f[0][1] ** 2, [0.25, 0.15, RIG.SPREAD[0]], 0.4);
    out.rest = J.f[0].slice();
    out.restLine = [lineP.clone(), lineD.clone()];
  }
  // the thumb, round the other side (with the index finger on the trigger, as it mostly is)
  J.f[0] = (out.touch ?? out.rest).slice();
  RIG.fk(J);
  out.thumbGoal = farSide(fit, sp.thumbA ?? -0.012, sp.thumbF ?? 0.008);
  fitThumb(fit, J, out.thumbGoal);
  out.J = copyJ(J);
  if (!out.touch) out.touch = out.pull = out.rest;
  return out;
}
// a whole fist round a handle
function solveHandle(stacks, thick, o = {}) {
  const fit = new Fit(stacks, thick), J = restJ();
  seat(fit, stacks[0], o);
  for (const c of [0, 1, 2, 3]) curl(fit, J, c);
  RIG.fk(J);
  if (o.thumb === 'along') wrapThumb(fit, J, 1.0, thumbAlong);
  else {
    const aI = tv.subVectors(RIG.FK[0][1], fit.O).dot(fit.A);
    fitThumb(fit, J, o.thumbSide != null ? backSide(fit, aI + (o.thumbA ?? 0.03), o.thumbSide) : farSide(fit, aI + (o.thumbA ?? -0.004), o.thumbF ?? 0));
  }
  return { fit, J: copyJ(J) };
}
// knuckle-dusters: fingers bent into a fist through the rings, the tool put so each ring is round
// the first bone of its finger, then the fingers close the rest of the way round the bar
function solveKnuckles(D, s, thick) {
  const J = restJ();
  for (let c = 0; c < 4; c++) { J.f[c][0] = RIG.FIST[c][0] * 0.97; J.f[c][1] = 0.5; J.f[c][2] = 0.3; }
  RIG.fk(J);
  const mids = [0, 1, 2, 3].map(c => RIG.FK[c][0].clone().lerp(RIG.FK[c][1], 0.5));
  const fit = new Fit(D.stacks, thick);
  // the rings stand in a line along A: lay A along the first bones' line, N the way they point
  fit.A.subVectors(mids[0], mids[3]).normalize();
  fit.N.set(0, 0, 0);
  for (let c = 0; c < 4; c++) fit.N.add(tv.subVectors(RIG.FK[c][1], RIG.FK[c][0]).normalize());
  fit.N.addScaledVector(fit.A, -fit.N.dot(fit.A)).normalize();
  fit.F.crossVectors(fit.A, fit.N);   // canonical hand: N = -(A x F)
  // ring centres (tool: x 0, y +-0.0353 / +-0.0118, z -0.024) onto the first bones' middles
  const ys = [0.0353, 0.0118, -0.0118, -0.0353], fr = D.fr;
  fit.O.set(0, 0, 0);
  ys.forEach((y, c) => { tv.set(0, y, -0.024).sub(fr.O); const a = tv.dot(fr.A), f = tv.dot(fr.F), n = tv.dot(fr.N); fit.O.add(tv2.copy(mids[c]).addScaledVector(fit.A, -a).addScaledVector(fit.F, -f).addScaledVector(fit.N, -n)); });
  fit.O.multiplyScalar(0.25);
  for (let c = 0; c < 4; c++) curlOuter(fit, J, c);
  RIG.fk(J);
  wrapThumb(fit, J, 2.0);
  return { fit, J: copyJ(J), place: placement(fr, fit, s) };
}
// the middle and end joints only (the knuckle stays where it is)
function curlOuter(fit, J, c) {
  const F = J.f[c], lim = RIG.FIST[c];
  for (let it = 0; it < 120; it++) {
    const p = F[1], d = F[2];
    F[1] = Math.min(lim[1] + 0.05, F[1] + 0.03); F[2] = Math.min(lim[2] + 0.1, F[2] + 0.022);
    if (F[1] === p && F[2] === d) break;
    RIG.fk(J);
    if (fingerHit(fit, c, 1) >= 0) { F[1] = p; F[2] = d; break; }
  }
  RIG.fk(J);
}

// ---- the stored fits
const sols = new Map();
function solution(kind, mesh, s, thick, part = 'main', bucket = 0) {
  const key = kind + '|' + s + '|' + thickKey(thick) + '|' + part + '|' + bucket;
  if (sols.has(key)) return sols.get(key);
  let out = null;
  try { out = solve(kind, mesh, s, thick, part, bucket); } catch (e) { console.warn('grip.js:', kind, part, e); out = null; }
  sols.set(key, out);
  return out;
}
function solve(kind, mesh, s, thick, part, bucket) {
  const D = kindData(kind, mesh, s);
  if (!D) return null;
  const sp = D.spec;
  const handle = (stacks, fr, off, o) => {
    const r = solveHandle(stacks.map(S => shifted(S, off)), thick, o);
    r.fit.O.addScaledVector(r.fit.A, -off);   // back to the grip frame's own a = 0
    r.fit.stacks = stacks;
    r.place = placement(fr, r.fit, s);
    return r;
  };
  if (part === 'main') {
    if (sp.type === 'gun') return solveGun(D, s, thick);
    if (sp.type === 'knuckles') return solveKnuckles(D, s, thick);
    return handle(D.stacks, D.fr, 0, { theta: sp.theta ?? 0.1, zc: sp.zc ?? -0.014, fShift: sp.fShift, thumb: sp.thumb, thumbU: sp.thumbU });
  }
  // the other hand on the same handle, bucket cm further along it (toward the head: +)
  if (sp.type === 'handle') return handle(D.stacks, D.fr, bucket / 100, { theta: sp.theta ?? 0.1, zc: sp.zc ?? -0.014, fShift: sp.fShift });
  const U = D.sup;
  if (!U) return null;
  if (U.kind === 'fore') return handle(U.stacks, U.fr, -0.03, { theta: 0.12, zc: -0.006, fShift: 0.004, thumbU: 1.15 });
  if (U.kind === 'bar') return handle(U.stacks, U.fr, 0, { theta: 0.15, zc: -0.014, thumbU: 1.4 });
  const B = U.at(bucket / 100);
  return handle(B.stacks, B.fr, 0, { theta: 0.05, zc: -0.004, thumbSide: 0.6, thumbA: 0.035 });
}

// ================================================================ [body2] hands on people
// The same fitting, on somebody's neck, head, arm or leg: the part's own meshes are cut into slices round the spot
// the hand took hold of, the palm's put on the skin and the fingers closed until they touch. Worked out once, when
// the hand closes, in the part's own frame, so the glove stays on the surface whatever the controller does.
// Clothes (the trunk) are a fistful: a closed hand just proud of the cloth.
const bq = new Q(), bqi = new Q(), bm = new M4(), bv = new V3(), bN = new V3(), bA = new V3(), bD = new V3(), bO = new V3();
export const NK = { zc: -0.025, theta: 0.16, mix: 0.4, y: 0.004 };   // how a hand sits on a neck
const partFits = new Map(), ONE = new V3(1, 1, 1);
// triangles of these meshes near `at` (world), in the frame of a part at pos / quat
function trisNear(meshes, skip, pos, quat, at, R) {
  const out = [], a = new V3(), b = new V3(), c = new V3(), inv = new M4().compose(pos, quat, ONE).invert(), m = new M4(), ce = at.clone().applyMatrix4(inv);
  for (const root of meshes) {
    if (!root?.visible) continue; root.updateWorldMatrix(true, true);
    root.traverseVisible(o => {
      if (!o.isMesh || o.isSkinnedMesh || skip.includes(o) || !o.geometry?.attributes?.position || o.material?.transparent) return;
      m.multiplyMatrices(inv, o.matrixWorld); const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count, g = (v, k) => v.fromBufferAttribute(P, I ? I.getX(k) : k).applyMatrix4(m);
      for (let k = 0; k + 2 < n; k += 3) { g(a, k); g(b, k + 1); g(c, k + 2); if (Math.min(a.distanceToSquared(ce), b.distanceToSquared(ce), c.distanceToSquared(ce)) < R * R) out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); }
    });
  }
  return new Float32Array(out);
}
const partOf = (g, d) => g.kind === 'neck' ? d.neckMesh : g.kind === 'head' ? d.headMesh : g.kind === 'limb' ? g.mesh : g.kind === 'trunk' ? d.torsoMesh : null;
// Hands round necks, worked out ahead of time (wip/bakeneck.js; far too slow to do on a headset). Everybody's neck and
// jaw are the same shape, only bigger or smaller, so it depends on: their size, which way the head's been pushed over,
// whether the hand's upside down, and which way round the neck it came from. Right hand only; the left is its mirror image.
export const NECK_SIZES = [0.92, 0.96, 1, 1.05, 1.1, 1.2, 1.32, 1.45, 1.6, 1.75], NANG = 12;
export const tipAxisOf = (t, out = new V3()) => out.set(-Math.sin(t * Math.PI / 2), 0, -Math.cos(t * Math.PI / 2)).cross(Y).normalize();   // t: quarter turns, the way the hand pushes it
const NI = 28;   // numbers to each: 12 finger joints, the thumb (4 + 2), the hand's turn (4), a point on the neck (3), the same point in the hand (3)
let neckTab = null;
export const packNeck = (sol, out, at) => { let k = at; for (const f of sol.J.f) for (let j = 0; j < 3; j++) out[k++] = Math.round(f[j] * 5000); for (const v of sol.J.tq.toArray()) out[k++] = Math.round(v * 30000); out[k++] = Math.round(sol.J.t1 * 5000); out[k++] = Math.round(sol.J.t2 * 5000);
  for (const v of sol.place.q.toArray()) out[k++] = Math.round(v * 30000); for (const v of [...sol.place.Ot.toArray(), ...sol.oc.toArray()]) out[k++] = Math.round(v * 1e5); };
function bakedNeck(sc, t, flip, a, s, thick) {
  if (!NECKS.d) return null; if (!neckTab) { const b = atob(NECKS.d), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); neckTab = new Int16Array(u.buffer); }
  if (s > 0) { t = (4 - t) % 4; a = (NANG - a) % NANG; }   // (seen in a mirror)
  let z = 0; for (let i = 1; i < NECK_SIZES.length; i++) if (Math.abs(NECK_SIZES[i] - sc) < Math.abs(NECK_SIZES[z] - sc)) z = i;
  let k = (((z * 4 + t) * 2 + flip) * NANG + a) * NI; const T = neckTab, J = restJ(); if (!T[k + 18] && !T[k + 19] && !T[k + 20] && !T[k + 21]) return null;
  for (const f of J.f) for (let j = 0; j < 3; j++) f[j] = T[k++] / 5000 - (j ? thick * 3 : thick * 5); J.tq.set(T[k++], T[k++], T[k++], T[k++]).normalize(); J.t1 = T[k++] / 5000; J.t2 = T[k++] / 5000;
  const q = new Q(T[k++], T[k++], T[k++], T[k++]).normalize(), m = sc / NECK_SIZES[z], Ot = new V3(T[k++], T[k++], T[k++]).multiplyScalar(m / 1e5), oc = new V3(T[k++], T[k++], T[k++]).multiplyScalar(1 / 1e5);
  if (s > 0) { q.y = -q.y; q.z = -q.z; Ot.x = -Ot.x; } const n = new V3(Math.sin(a * 2 * Math.PI / NANG) * (s > 0 ? -1 : 1), 0, Math.cos(a * 2 * Math.PI / NANG)); Ot.addScaledVector(n, -thick - Math.max(0, m - 1) * 0.02);
  return { J, place: { q, Ot, Or: RIG.toRoot(oc, s > 0 ? 'left' : 'right', new V3(), 1) } };
}
// The slow way: every way the hand could sit, and the one where the fingertips and the thumb end up on the skin and the palm isn't in it.
export function solveNeck(d, t, flip, a, quick = false) {
  const sc = d.s, hm = d.headMesh, part = d.neckMesh; bq.copy(hm.quaternion); bv.copy(hm.position); tipHead(d, hm, part, tipAxisOf(t), TIP);
  const A = new V3(0, flip ? -1 : 1, 0), w = a * 2 * Math.PI / NANG, N = new V3(Math.sin(w), 0, Math.cos(w)), O = new V3(), R = 0.14 * sc, fr = frameOf(O, A, null, N, -1);
  const tris = trisNear([part, hm], [d.faceMesh, d.hairMesh], part.position, part.quaternion, bD.copy(part.position), R + 0.09); hm.quaternion.copy(bq); hm.position.copy(bv); hm.updateMatrixWorld(true);
  const S = slice(tris, fr, -0.09, 0.09, 0.005, R), pts = palmPts(), C = [], R2 = 0.24 * sc;
  const T = slice(trisNear([d.torsoMesh], [], part.position, part.quaternion, part.position, 0.4), fr, -0.12, 0.12, 0.005, R2);   // (their collar and shoulders: cloth gives a bit, but the hand shouldn't be buried in it)
  const bury = (f, p, r) => { tv3.subVectors(p, f.O); return Math.max(0, r - 0.007 - unionSD([T], tv3.dot(f.A), tv3.dot(f.F), tv3.dot(f.N))); };
  for (const y of quick ? [0, -0.02] : [0.014, 0.009, 0.005, 0, -0.005, -0.01, -0.015, -0.02, -0.025]) for (const tilt of quick ? [0, 0.3] : [-0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4]) for (const theta of quick ? [0.16] : [-0.1, 0.05, 0.2, 0.35, 0.5]) for (const zc of quick ? [-0.025] : [0, -0.012, -0.025, -0.04]) for (const off of quick ? [0.006] : [0, 0.005, 0.01]) {
    const f = new Fit([S], 0); seat(f, shifted(S, y * A.y), { theta, zc, tilt }); f.O.addScaledVector(f.A, -y * A.y).addScaledVector(f.N, off); let deep = 0, gap = 0, tb = 0;
    for (const q of pts) { const v = f.sd(q); deep = Math.max(deep, -v); tb = Math.max(tb, bury(f, q, 0)); } gap = Math.max(0, f.sd(bD.set(0.009, palmY(0.009, -0.03), -0.03)));
    C.push([Math.max(0, deep - 0.001) * 30 + gap * 6 + tb * 0.8 + Math.abs(y) * 0.2 + Math.abs(tilt) * 0.22 + Math.abs(theta - 0.16) * 0.05, f]);
  }
  C.sort((a, b) => a[0] - b[0]); const gapOf = (f, c) => Math.max(0, f.sd(RIG.FK[c][3]) - CH[c].r[3] * 0.9), L = [];
  for (const [c0, f] of C.slice(0, quick ? 3 : 60)) {
    const J = restJ(); let c = c0;
    for (let i = 0; i < 4; i++) { RIG.fk(J); if (fingerHit(f, i) >= 0) { const F = J.f[i]; F[1] = F[2] = 0; for (F[0] = 0.1; F[0] > -0.5; F[0] -= 0.1) { RIG.fk(J); if (fingerHit(f, i) < 0) break; } if (fingerHit(f, i) >= 0) c += 1; } curl(f, J, i); RIG.fk(J); c += Math.min(0.03, gapOf(f, i)) * 8 + bury(f, RIG.FK[i][3], 0.008) * 0.6 + Math.max(0, 0.1 - J.f[i][0]) * 0.3 + Math.max(0, 0.25 - J.f[i][1]) * 0.1; }
    for (let i = 0; i < 3; i++) c += Math.max(0, Math.abs(J.f[i][0] - J.f[i + 1][0]) - 0.25) * 0.15;   // (fingers lie side by side)
    L.push([c, f, J]);
  }
  // the thumb: tip on the skin, well round the side, and not folded up
  const thumbCost = (f, K) => { tv3.subVectors(RIG.FK[4][3], f.O); return Math.min(0.04, gapOf(f, 4)) * 10 + 600 * thumbPen(f) + bury(f, RIG.FK[4][3], 0.01) * 0.6 + (Math.max(0, K.t1) + Math.max(0, K.t2)) * 0.1 + Math.max(0, 0.04 - tv3.dot(f.N)) * 2; };
  L.sort((a, b) => a[0] - b[0]); let best = null;
  for (const [c0, f, J] of L.slice(0, quick ? 1 : 5)) for (const al of quick ? [0] : [-0.015, 0, 0.015, 0.03]) for (const nk of quick ? [0.5] : [0.3, 0.5, 0.7, 0.85]) {
    const K = copyJ(J); RIG.fk(K); fitThumb(f, K, backSide(f, al, nk), [0.5, 1.0]); const c = c0 + thumbCost(f, K); if (!best || c < best.c) best = { c, f, J: K };
  }
  const sol = { J: best.J, place: placement(fr, best.f, -1), oc: best.f.O.clone(), fit: best.f, c: best.c, fr };
  // back it off from the skin by `m` and close it again (bakeneck.js measures the real glove against the real neck)
  sol.back = m => { const f = best.f, K = sol.J; f.O.addScaledVector(f.N, m); for (let i = 0; i < 4; i++) { const F = K.f[i]; F[0] = Math.max(0.02, F[0] - 0.35); F[1] *= 0.3; F[2] *= 0.3; curl(f, K, i); } RIG.fk(K); let b = 1e9, keep = null; for (const al of [-0.015, 0, 0.015]) for (const nk of [0.3, 0.5, 0.7, 0.85]) { fitThumb(f, K, backSide(f, al, nk), [0.5, 1.0]); const c = thumbCost(f, K); if (c < b) { b = c; keep = copyJ(K); } } sol.J = keep; sol.place = placement(fr, f, -1); sol.oc = f.O.clone(); return sol; };
  return sol;
}
// (a generator: it's done a slice a frame, so closing your hand never costs a dropped frame)
function* fitBody(h, g) {
  const d = g.d, s = h.side === 'left' ? 1 : -1, side = s > 0 ? 'left' : 'right', thick = thickOf(h), part = partOf(g, d); if (!part) return null;
  bqi.copy(part.quaternion).invert(); const sc = d.s;
  // the hand as it came in: which way its palm faces, its knuckles run, its fingers point (in the part's frame)
  RIG.toRoot(bv.set(0, -1, 0), side, bN, 0); bN.applyQuaternion(h.quat).applyQuaternion(bqi);
  RIG.toRoot(bv.set(1, 0, 0), side, bA, 0); bA.applyQuaternion(h.quat).applyQuaternion(bqi);
  const at = bO.copy(g.wp).sub(part.position).applyQuaternion(bqi), out = bv.copy(g.n).applyQuaternion(bqi);
  if (g.kind === 'trunk') {
    const N = out.clone().negate(), A = bA.clone().addScaledVector(N, -bA.dot(N)); if (A.lengthSq() < 0.02) A.set(0, 1, 0).addScaledVector(N, -N.y); A.normalize();
    const fr = frameOf(at.clone().addScaledVector(N, -0.018), A, null, N, s), J = restJ(); for (let c = 0; c < 4; c++) for (let k = 0; k < 3; k++) J.f[c][k] = RIG.FIST[c][k] * (k ? 0.92 : 0.86);
    J.tq.copy(RIG.thumbKeys.TH_OVER.q); J.t1 = RIG.thumbKeys.TH_OVER.f1; J.t2 = RIG.thumbKeys.TH_OVER.f2; RIG.fk(J); RIG.thumbFK(J);
    const fit = new Fit([], thick); fit.A.set(1, 0, 0); fit.F.set(0, 0, -1); fit.N.set(0, -1, 0); fit.O.set(0, 0, 0); for (let c = 0; c < 4; c++) fit.O.add(RIG.FK[c][1]).add(RIG.FK[c][2]); fit.O.multiplyScalar(1 / 8);   // the middle of the fist
    return { J, place: placement(fr, fit, s) };
  }
  let N; if (g.kind === 'neck') {
    const flip = bA.y < -0.45 ? 1 : 0, other = d.mus?.grips.find(x => x !== g && x.kind === 'neck' && x.nt !== undefined); N = new V3(-out.x, 0, -out.z).normalize(); bD.set(bN.x, 0, bN.z); if (bD.lengthSq() > 0.05) { bD.normalize(); if (bD.dot(N) > -0.5) N.addScaledVector(bD, NK.mix).normalize(); }
    let w = Math.atan2(N.x, N.z); const turn = 2 * Math.PI;
    if (other) { let k = ((w - other.nw) % turn + turn * 1.5) % turn - turn / 2; if (Math.abs(k) < 1.7) { if (Math.abs(k) < 0.35) k = (Math.abs(other.nw) > Math.PI / 2 ? 1 : -1) * s; w = other.nw + Math.sign(k) * 1.7; } }   // (two hands on one throat: one each side of it, not both in the same place)
    const a = ((Math.round(w / turn * NANG) % NANG) + NANG) % NANG; g.nw = w; g.nt = other ? other.nt : ((Math.round(w / turn * 4) % 4) + 4) % 4; g.tipAxis = tipAxisOf(g.nt);
    const sol = bakedNeck(sc, g.nt, flip, a, s, thick); if (sol) return sol;
  }
  let A, O, meshes, R, key, o = { theta: 0.1, zc: -0.014 };
  if (g.kind === 'head') {
    N = out.clone().negate(); if (bN.dot(N) > 0.2) N.lerp(bN, 0.25).normalize();
    A = bA.clone().addScaledVector(N, -bA.dot(N)); if (A.lengthSq() < 0.05) A.set(0, 1, 0).addScaledVector(N, -N.y); A.normalize();
    O = at.clone().addScaledVector(N, 0.07 * sc); meshes = [d.headMesh]; R = 0.17 * sc; o = { theta: 0, zc: -0.028 };
  } else {
    // a bar: the knuckles run along it, whichever way up the hand is; the palm comes from where the hand is, turned the way the palm was
    A = new V3(0, bA.y < (g.kind === 'neck' ? -0.45 : 0) ? -1 : 1, 0); const neck = g.kind === 'neck'; R = (neck ? 0.14 * sc : Math.max(0.07, (g.bone?.r ?? 0.05) * 1.7)) * 1;
    N = new V3(-out.x, 0, -out.z).normalize(); bD.set(bN.x, 0, bN.z); if (bD.lengthSq() > 0.05) { bD.normalize(); if (bD.dot(N) > -0.5) N.addScaledVector(bD, neck ? NK.mix : 0.9).normalize(); }
    const ang = Math.round(Math.atan2(N.x, N.z) / 0.35) * 0.35; N.set(Math.sin(ang), 0, Math.cos(ang));
    const y = neck ? NK.y * sc : Math.round(at.y / 0.03) * 0.03, lim = neck ? 0 : Math.max(0, g.bone.len / 2 - 0.045); O = new V3(0, neck ? y : clamp(y, -lim, lim), 0);
    meshes = neck ? [d.neckMesh, d.headMesh] : [g.mesh]; if (neck) o = { theta: NK.theta, zc: NK.zc }; else if ((g.bone?.r ?? 0) > 0.04) o.zc = -0.014 - Math.min(0.026, (g.bone.r - 0.04) * 1.3);   // (the thicker it is, the further up the fingers it lies)
    if (!d.split && !(d.wounds?.length > 12)) key = [g.kind, g.bone?.name ?? '', s, Math.round(sc * 40), d.female ? 1 : 0, A.y, ang.toFixed(2), O.y.toFixed(2), thickKey(thick), Math.round((g.bone?.len ?? 0) * 50)].join('|');
    const second = neck && d.mus?.grips.some(x => x !== g && x.kind === 'neck' && x.tipAxis);   // (the head's already over the way the first hand pushed it)
    if (key && !second && partFits.has(key)) return partFits.get(key);
  }
  // a hand round the throat forces the head over, away from it: fit it to the head as it's going to be
  const hm = d.headMesh; if (g.kind === 'neck') { const other = d.mus?.grips.find(x => x !== g && x.kind === 'neck' && x.tipAxis); if (other) key = null; bq.copy(hm.quaternion); bv.copy(hm.position); tipHead(d, hm, d.neckMesh, g.tipAxis, TIP); }
  const tris = trisNear(meshes, [d.faceMesh], part.position, part.quaternion, bD.copy(O).applyQuaternion(part.quaternion).add(part.position), R + 0.13);
  if (g.kind === 'neck') { hm.quaternion.copy(bq); hm.position.copy(bv); hm.updateMatrixWorld(true); }
  yield; const fr = frameOf(O, A, null, N, s), S = slice(tris, fr, -0.096, 0.096, 0.006, R); if (!S.polys.some(Boolean)) return null;
  yield; let fit = new Fit([S], thick); const J = restJ(); seat(fit, S, o);
  if (g.kind === 'neck') {
    // up or down the neck, and leant away from the jaw, until the palm and the root of the thumb are clear of it
    let best = 1e9, keep = null;
    for (const y of [0, -0.01, -0.02, -0.03]) { yield; for (const tilt of [0, 0.16, 0.32, 0.48, -0.16, -0.32, -0.48]) for (const off of [0, 0.006, 0.012]) {
      const f = new Fit([S], thick); seat(f, shifted(S, y * A.y), { ...o, tilt }); f.O.addScaledVector(f.A, -y * A.y).addScaledVector(f.N, off); let deep = 0;
      for (const q of palmPts()) deep = Math.max(deep, -f.sd(q)); const c = Math.max(0, deep - 0.002) * 10 + Math.abs(y) * 0.5 + Math.abs(tilt) * 0.02 + off * 1.2; if (c < best) { best = c; keep = f; }
    } }
    fit = keep; yield;
  } else {
    // flat on a face, or round a limb: backed off and leant until the palm only just touches
    let best = 1e9, keep = fit;
    for (const tilt of [0, 0.15, 0.3, -0.15, -0.3]) for (const th of [0, 0.35, -0.35]) { yield; for (const off of [0, 0.006, 0.012, 0.02, 0.03]) {
      const f = new Fit([S], thick); seat(f, S, { ...o, theta: o.theta + th, tilt }); f.O.addScaledVector(f.N, off); let deep = 0, gap = 9; for (const q of palmPts()) { const v = f.sd(q); deep = Math.max(deep, -v); gap = Math.min(gap, v); }
      const c = Math.max(0, deep - 0.002) * 10 + Math.max(0, gap - 0.002) * 4 + Math.abs(tilt) * 0.02 + Math.abs(th) * 0.02; if (c < best) { best = c; keep = f; }
    } }
    fit = keep; yield;
  }
  for (const c of [0, 1, 2, 3]) {
    RIG.fk(J); if (fingerHit(fit, c) >= 0) { const F = J.f[c]; F[1] = F[2] = 0; for (F[0] = 0.1; F[0] > -0.6; F[0] -= 0.1) { RIG.fk(J); if (fingerHit(fit, c) < 0) break; } }   // (bent back, to start from outside)
    curl(fit, J, c); yield;
  }
  RIG.fk(J);
  if (g.kind === 'neck') {   // the thumb round the other side from the fingers, as far as it'll go
    let best = 1e9, keep = null; for (const a of [-0.008, 0.012]) for (const nk of [0.35, 0.6]) { yield; RIG.fk(J); const c = fitThumb(fit, J, backSide(fit, a, nk), [0.7]) + 300 * thumbPen(fit); if (c < best) { best = c; keep = copyJ(J); } }
    J.tq.copy(keep.tq); J.t1 = keep.t1; J.t2 = keep.t2; RIG.thumbFK(J);
  } else { wrapThumb(fit, J, 1.15); if (thumbHit(fit)) { yield; openThumb(fit, J); } }
  const sol = { J: copyJ(J), place: placement(fr, fit, s), fit }; if (key) partFits.set(key, sol);
  return sol;
}
// too thick for the thumb to lie beside the palm: swing it out, whichever way clears it soonest
const oq9 = new Q(), or9 = new V3();
function openThumb(fit, J) {
  thumbAt(J, 0, -0.35); oq9.copy(J.tq);
  for (let a = 0.1; a < 1.4; a += 0.1) for (const [x, y, z] of [[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 0.7, 0.7], [0, 0.7, -0.7], [0, -0.7, 0.7], [0, -0.7, -0.7]]) {
    J.tq.copy(oq9).premultiply(tqa.setFromAxisAngle(or9.set(x, y, z), a)); RIG.thumbFK(J); if (!thumbHit(fit)) return;
  }
  J.tq.copy(oq9); RIG.thumbFK(J);
}
// the skin of the palm, its edges and the ball of the thumb (canonical hand)
let PALM = null;
function palmPts() {
  if (PALM) return PALM; PALM = []; for (let x = -0.04; x <= 0.0401; x += 0.016) for (let z = -0.04; z <= 0.0721; z += 0.016) { const y = palmY(x, z); if (y < -0.002 && y > -0.045) PALM.push(new V3(x, y, z)); }
  const J = restJ(); RIG.fk(J); RIG.thumbFK(J); for (const t of [0, 0.5, 1]) { const q = RIG.FK[4][0].clone().lerp(RIG.FK[4][1], t), R = lerp(CH[4].r[0], CH[4].r[1], t) * 0.85; for (const a of [-0.5, 0.5, 1.4]) PALM.push(q.clone().add(new V3(Math.sin(a) * R, -Math.cos(a) * R, 0))); }   // (round the ball of the thumb)
  for (const t of [0.3, 0.6]) for (const u of [0.5, 1]) PALM.push(RIG.FK[4][0].clone().lerp(RIG.FK[4][1], u).lerp(RIG.FK[0][0], t).add(new V3(0, -0.011, 0))); return PALM;   // (and the web between the two)
}
// The head tipped over by `a` about an axis across the neck, hinged where it meets the neck. (muscle.js says how far; ragdoll.js sync() does it.)
export const TIP = 0.38;
const tq9 = new Q(), tv9 = new V3();
export function tipHead(d, hm, nm, axis, a) {
  tq9.setFromAxisAngle(axis, a); const s = d.s; tv9.set(0, -0.085 * s, -0.01 * s);   // the hinge, from the middle of the head
  const px = tv9.x, py = tv9.y, pz = tv9.z; tv9.applyQuaternion(tq9); tv9.set(px - tv9.x, py - tv9.y + 0.012 * s * a / TIP, pz - tv9.z).applyQuaternion(nm.quaternion);
  hm.position.add(tv9); hm.quaternion.copy(nm.quaternion).multiply(tq9); hm.updateMatrixWorld(true);
}
const JB = restJ();
function bodySol(h) { const g = h.held?.grip; if (!g) return null; if (g.fit === undefined || g.fitMesh !== partOf(g, g.d)) { g.fitMesh = partOf(g, g.d); g.fit = null; g.job = fitBody(h, g); }
  if (g.job) { const t0 = performance.now(); try { do { const r = g.job.next(); if (r.done) { g.fit = r.value ?? null; g.job = null; } } while (g.job && performance.now() - t0 < 1.2); } catch (e) { console.warn('grip.js body:', e); g.job = g.fit = null; } }
  return g.fit; }
const WP0 = new V3(0, -0.03, 0.12), d9 = (g, h) => { const m = g.d.mus; if (m && m.grips.find(q => !q.leg && !q.loose) === g) m.hands(g); void h; };
function placeBody(h, held) {
  const sol = bodySol(h), g = held.grip, part = g.fitMesh; if (!sol || !part) return false; const G0 = h.glove, P = sol.place;
  G0.quaternion.copy(part.quaternion).multiply(P.q); G0.position.copy(P.Ot).applyQuaternion(part.quaternion).add(part.position).sub(ga.copy(P.Or).applyQuaternion(G0.quaternion));
  // what they grab at: your wrist, and which way your arm runs from it
  const ud = G0.userData, W = ud.wrist; (g.wrist ??= new V3()).copy(ud.wristPoint ?? WP0).applyQuaternion(G0.quaternion).add(G0.position); g.wax ??= new V3();
  if (W) { W.updateWorldMatrix(true, false); tm.copy(G0.matrixWorld).invert().multiply(W.matrixWorld); g.wax.setFromMatrixColumn(tm, 2).applyQuaternion(G0.quaternion).normalize(); } else g.wax.set(0, 0, 1).applyQuaternion(G0.quaternion);
  d9(g, h);
  (g.ideal ??= new V3()).subVectors(g.wp, G0.position);   // (muscle.js eases its hold so the hand and the glove end up in the same place)
  return true;
}
// the harder the squeeze, the deeper the fingers go in
function poseBody(h, k) {
  const sol = bodySol(h); if (!sol || !h.glove?.userData?.poseJoints) return false; const J = sol.J, q = h.ctrl ? clamp(((h.gripV ?? 1) - 0.4) / 0.6, 0, 1) : 1, m = 0.8 + 0.22 * q;
  for (let c = 0; c < 4; c++) { for (let j = 0; j < 3; j++) JB.f[c][j] = J.f[c][j] * (j ? m : 0.5 + 0.5 * m); JB.f[c][3] = J.f[c][3]; }
  JB.cup = J.cup; JB.tq.copy(J.tq); JB.t1 = J.t1 * m; JB.t2 = J.t2 * m; JB.swell = J.swell; h.glove.userData.poseJoints(JB, k, 0.95, 0.95); return true;
}

// ================================================================ main.js hooks
const gq = new Q(), gp = new V3(), ga = new V3();
// the fit a hand holding `held` uses
function pick(h, held) {
  if (held?.type !== 'tool' && held?.type !== 'support') return null;
  const t = held.tool;
  if (!t?.mesh || !SPEC[t.kind] || !h.glove?.userData?.poseJoints) return null;
  const s = h.side === 'left' ? 1 : -1, thick = thickOf(h);
  if (held.type === 'tool') return solution(t.kind, t.mesh, s, thick, 'main');
  const D = kindData(t.kind, t.mesh, s);
  if (!D) return null;
  if (D.spec.type === 'handle') {
    // as far from the first hand as main.js says (at least a hand's width), toward the head or the butt
    const along = (t.supportAhead ? 1 : -1) * clamp(t.supportAlong ?? 0.12, 0.095, 0.3);
    return solution(t.kind, t.mesh, s, thick, 'sup', Math.round(along * 100));
  }
  if (!D.sup) return null;
  if (D.sup.kind === 'under' || D.sup.kind === 'pump') {
    // slide along the handguard (or the pump) to where the hand actually is, in 2 cm steps
    gp.copy(h.pos).sub(t.mesh.position).applyQuaternion(gq.copy(t.mesh.quaternion).invert());
    const f = clamp(-gp.z, D.sup.f0, D.sup.f1);
    return solution(t.kind, t.mesh, s, thick, 'sup', Math.round(f * 50) * 2);
  }
  return solution(t.kind, t.mesh, s, thick, 'sup', 0);
}
// put h.glove on the held thing; true if handled
export function place(h, held) {
  if (held.grip) return placeBody(h, held);   // [body2]
  const sol = pick(h, held);
  if (!sol?.place) return false;
  const t = held.tool, g = h.glove, P = sol.place;
  g.quaternion.copy(t.mesh.quaternion).multiply(P.q);
  g.position.copy(P.Ot).applyQuaternion(t.mesh.quaternion).add(t.mesh.position).sub(ga.copy(P.Or).applyQuaternion(g.quaternion));
  return true;
}
// set h.glove's finger pose (k = smoothing 0..1); true if handled
const JW = restJ();
export function pose(h, held, k) {
  if (held.grip) return poseBody(h, k);   // [body2]
  const sol = pick(h, held);
  if (!sol?.J) return false;
  const J = sol.J;
  if (sol.rest && held.type === 'tool') {
    // the index finger: off the trigger along the frame, or on it and squeezing
    const on = !!h.trigTouch, v = on ? clamp(h.trigV ?? 0, 0, 1) : 0, a = on ? sol.touch : sol.rest, b = on ? sol.pull : sol.rest;
    for (let c = 1; c < 4; c++) for (let j = 0; j < 4; j++) JW.f[c][j] = J.f[c][j];
    for (let j = 0; j < 4; j++) JW.f[0][j] = lerp(a[j], b[j], v);
    JW.cup = J.cup; JW.tq.copy(J.tq); JW.t1 = J.t1; JW.t2 = J.t2; JW.swell = J.swell;
    h.glove.userData.poseJoints(JW, k, on ? 0.6 + 0.35 * v : 0.2, 0.95);
  } else h.glove.userData.poseJoints(J, k, 0.95, 0.95);
  return true;
}

// ---- a phone in the hand [v65]
// The phone lies across the palm like a wide flat handle: its back on the palm, its long side running from the pinky
// up toward the index finger, slid out toward the fingers so they lie along the back and their ends close round the
// far edge. The thumb comes over onto the screen beside the near edge. Phone space: centre at the origin, +y up the
// phone, +z out of the screen, w x h x d its size. o: theta (the turn in the palm), up (how far the phone's centre is
// above the middle finger), fShift (out toward the fingers), thumbA / thumbIn (where the thumb rests: up the phone,
// in from the near edge). -> { J, q, Ot, Or } like a tool's placement (place: glove = phone * q).
const phoneFits = new Map();
export const PHONE_GRIP = { theta: 0.32, up: 0.022, fShift: -0.028, zc: -0.010, thumbA: -0.006, thumbIn: 0.011, step: 0.004 };
export function phoneGrip(side, w, h, d, thick = 0, o = PHONE_GRIP) {
  const key = [side, w, h, d, thickKey(thick), o.theta, o.up, o.fShift, o.zc, o.thumbA, o.thumbIn, o.nz, o.v].join('|');
  if (phoneFits.has(key)) return phoneFits.get(key);
  const s = side === 'left' ? 1 : -1, r = Math.min(d / 2, 0.0035);
  // the frame: A up the phone (the index end), F the way the fingers point (round the far edge), N palm -> screen
  const fr = frameOf(new V3(0, -o.up, 0), new V3(0, 1, 0), null, new V3(0, 0, o.nz ?? 1), s);
  // every slice the same rounded rectangle (f across, n palm -> screen)
  const poly = new Float32Array([-w / 2 + r, -d / 2, w / 2 - r, -d / 2, w / 2, -d / 2 + r, w / 2, d / 2 - r, w / 2 - r, d / 2, -w / 2 + r, d / 2, -w / 2, d / 2 - r, -w / 2, -d / 2 + r]);
  const a0 = -h / 2 + o.up, n = Math.floor(h / o.step) + 1, S = { a0, step: o.step, polys: Array.from({ length: n }, () => poly) };
  const fit = new Fit([S], thick), J = restJ();
  seat(fit, S, { theta: o.theta, zc: o.zc, fShift: o.fShift });
  // every finger from straight (a resting curl would already be through the back of it), then closed round it
  for (const c of [0, 1, 2, 3]) { J.f[c][0] = -0.12; J.f[c][1] = 0.02; J.f[c][2] = 0.02; curl(fit, J, c); }
  RIG.fk(J);
  // the thumb: along the near edge (thumbIn 0), or its pad on the glass thumbIn in from that edge
  const tr = CH[4].r[3] * 0.9 + thick, goal = o.thumbIn > 0 ? fit.at(o.thumbA, -w / 2 + o.thumbIn, d / 2 + tr) : fit.at(o.thumbA, -w / 2 - tr, d * 0.15);
  fitThumb(fit, J, goal, [0.2, 0.5, 0.9]);
  const out = { J: copyJ(J), ...placement(fr, fit, s), fit };
  phoneFits.set(key, out); return out;
}
// The same, but with the phone already put in the hand: Q / P its turn and centre in the hand root's frame. Only
// the fingers and thumb are solved: each closed from straight until it meets the phone (or its full curl), the thumb
// brought round onto the near edge. -> { J, fit }
const toCanon = (v, s, w, out) => out.set(v.y + w * 0.03, -(v.x + w * s * 0.012) / s, v.z - w * 0.075);
export function phoneFingers(side, w, h, d, Q, P, thick = 0, thumbIn = 0, key = '') {
  const k = ['at', side, w, h, d, thickKey(thick), thumbIn, key].join('|');
  if (phoneFits.has(k)) return phoneFits.get(k);
  const s = side === 'left' ? 1 : -1, r = Math.min(d / 2, 0.0035);
  const poly = new Float32Array([-w / 2 + r, -d / 2, w / 2 - r, -d / 2, w / 2, -d / 2 + r, w / 2, d / 2 - r, w / 2 - r, d / 2, -w / 2 + r, d / 2, -w / 2, d / 2 - r, -w / 2, -d / 2 + r]);
  const n = Math.floor(h / 0.004) + 1, S = { a0: -h / 2, step: 0.004, polys: Array.from({ length: n }, () => poly) };
  const fit = new Fit([S], thick);
  toCanon(P, s, 1, fit.O);
  toCanon(new V3(0, 1, 0).applyQuaternion(Q), s, 0, fit.A).normalize();
  toCanon(new V3(1, 0, 0).applyQuaternion(Q), s, 0, fit.F).normalize();
  toCanon(new V3(0, 0, 1).applyQuaternion(Q), s, 0, fit.N).normalize();
  const J = restJ();
  for (const c of [0, 1, 2, 3]) { J.f[c][0] = -0.1; J.f[c][1] = 0.02; J.f[c][2] = 0.02; curl(fit, J, c); }
  RIG.fk(J);
  // which side edge is nearer the thumb's base: the thumb goes on that one
  const tb = RIG.FK[4][1], fT = tv.subVectors(tb, fit.O).dot(fit.F) > 0 ? 1 : -1, aT = tv.subVectors(tb, fit.O).dot(fit.A);
  const tr = CH[4].r[3] * 0.9 + thick;
  const goal = thumbIn > 0 ? fit.at(aT + 0.035, fT * (w / 2 - thumbIn), d / 2 + tr) : fit.at(aT + 0.035, fT * (w / 2 + tr), d * 0.1);
  fitThumb(fit, J, goal, [0.2, 0.5, 0.9]);
  const out = { J: copyJ(J), fit }; phoneFits.set(k, out); return out;
}
// how far any finger or thumb sample is inside the phone (m; 0 = none) — for checking a fit
export const gloveThick = h => thickOf(h);
export function phonePen(sol) { const f = sol.fit; RIG.fk(sol.J); let worst = 0;
  for (let c = 0; c < 5; c++) { const P = RIG.FK[c]; for (let k = c === 4 ? 1 : 0; k < 3; k++) for (const t of [0, 0.25, 0.5, 0.75, 1]) { sp.copy(P[k]).lerp(P[k + 1], t); const g = f.sd(sp) - fingerR(c, k, t) * 0.85; if (g < worst) worst = g; } }
  return -worst; }

// ---- fits worked out in idle moments, so the first grab doesn't wait
function warm() {
  if (typeof setTimeout === 'undefined') return;
  const list = Object.keys(SPEC).filter(k => hasWeapon(k));
  let i = 0;
  const step = () => {
    const t0 = performance.now();
    while (i < list.length * 2 && performance.now() - t0 < 6) { solution(list[i >> 1], null, i & 1 ? -1 : 1, 0, 'main'); i++; }
    if (i < list.length * 2) setTimeout(step, 60);
  };
  setTimeout(step, 4000);
}
// (for the test pages)
export const _debug = { partFits, fitThumb, farSide, thumbPen, SPEC, kindData, solution, kinds, sols, slice, trianglesOf, stackSD, pick, RIG, thumbHit, wrapThumb, thumbAt, restJ, copyJ, fingerHit, curl, solveGun, seat, segSeg, CH };
