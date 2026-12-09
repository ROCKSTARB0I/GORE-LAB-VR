// The player's own body: real hands (one smooth skinned mesh each, anatomically rigged),
// real gloves, wearable accessories, a clothed full body and a sculpted head and neck.
// Everything is made in code: hands and head are implicit surfaces (smooth unions of
// capsules and ellipsoids) turned into triangles once, simplified and kept in
// localStorage, skinned, and their colour / normal / roughness pictures are painted on the
// GPU once (initAvatar). Gloves and heads are painted the first time they're needed.
//
// API (see each function for details)
//   initAvatar(renderer)                 once at load, before VR (bakes the skin)
//   buildHand(side, opts) -> root         side 'left'|'right'; opts { glove, gloveColor, forearm, tone, items }
//     root.userData.pose(index, rest, k, thumb)   0 open .. 1 fist (0.95 = round a handle); thumb 0 up .. 1 down
//     root.userData.setPose(name, k)              HAND_POSES: relaxed point trigger fist grip thumbsup open
//     root.userData.setElbow(worldPoint|null)     aims the bare forearm at the elbow (poseBody does this)
//     root.userData.setGlove(id|null, colour)     root.userData.attach(id) / detach(id) for wrist + finger items
//     root.userData.skin (Soak kind 1), .glove (Soak kind 0), .wristPoint, .wrist, .bones, .meshes
//   GLOVES, ACCESSORIES, SLOTS, HAND_POSES, HAIR_STYLES, HAIR_COLORS
//   buildAccessory(id, opts) -> Object3D in its slot's frame;  accessoriesFor(ids);  dressPlayer(target, ids)
//   makeBody(opts) -> body;  poseBody(body, eyes, yaw, handFor, floorY, grounded)
//   buildHead(opts) -> head;  head.userData.mouthOpen(0..1), setNeckBase(pos, quat), accFrame, skin
//
// Frames (all metres):
//  - hand root: the VR grip frame, exactly as main.js's old buildHand. Inside it a
//    `flat` group holds the hand built palm down, fingers along -Z, wrist at
//    flat (0, 0, 0.05) = root (-s*0.012, -0.03, 0.125), s = left ? 1 : -1.
//  - wrist frame (hand.userData.wrist): on the forearm bone, origin at the wrist
//    joint, +Z up the forearm to the elbow, +Y the back of the hand, +X the thumb
//    side on a left hand (mirrored on a right one).
//  - head frame H (buildHead's root): where main.js puts the head centre (0.11 m below and
//    0.085 m behind the eyes), -Z where the face looks, +Y up.
//  - accessory head frame (head.userData.accFrame, or the old round head's centre): +Y up,
//    -Z forward, eyes 0.03 m above its origin. The real head's frame carries a `fit`.
//  - neck frame (body.neckFrame): the middle of the shirt collar, +Y up, -Z forward (chest).
import * as THREE from '../vendor/three.module.js';
import { toolMats } from './handtools.js?v=53';
import { stumpGeos, stumpMats } from './insides.js?v=53';

const V3 = THREE.Vector3, Q = THREE.Quaternion;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ================================================================ the hand's anatomy
// Canonical LEFT hand in the flat frame: palm down (-Y), fingers along -Z, thumb on +X.
// A right hand is the same shape mirrored in X.
const FINGERS = [
  // name, MCP joint, yaw (toward the thumb), [proximal, middle, distal] lengths, half widths at [MCP, PIP, DIP, tip]
  // The fingers are built fanned out a little more than a relaxed hand holds them (like any rigged hand),
  // so each has its own surface from a third of the way up its first bone; poseBones turns them back in.
  { name: 'index', at: [0.0283, 0.0025, -0.0418], yaw: 0.145, len: [0.0420, 0.0250, 0.0222], r: [0.0104, 0.0097, 0.0086, 0.0078] },
  { name: 'middle', at: [0.0089, 0.0025, -0.0442], yaw: 0.012, len: [0.0455, 0.0285, 0.0235], r: [0.0107, 0.0100, 0.0088, 0.0080] },
  { name: 'ring', at: [-0.0104, 0.0022, -0.0425], yaw: -0.11, len: [0.0430, 0.0270, 0.0225], r: [0.0101, 0.0094, 0.0083, 0.0076] },
  { name: 'little', at: [-0.0284, 0.0005, -0.0352], yaw: -0.24, len: [0.0340, 0.0205, 0.0200], r: [0.0090, 0.0084, 0.0075, 0.0069] },
];
const THUMB = {
  name: 'thumb', at: [0.0205, -0.0088, 0.0245],
  dirs: [[0.56, -0.38, -0.74], [0.38, -0.30, -0.88], [0.24, -0.24, -0.94]],
  len: [0.0450, 0.0325, 0.0285], r: [0.0135, 0.0118, 0.0106, 0.0094],
};
export const WRIST = new V3(0, 0, 0.05);   // the wrist joint, flat frame
const FOREARM_END = 0.265;                  // flat z where the bare forearm stops (inside the sleeve)

// joints, directions and dorsal ('up') vectors for the five chains: 0-3 fingers, 4 thumb
const CHAINS = [];
{
  for (const f of FINGERS) {
    const d = new V3(Math.sin(f.yaw), -0.035, -Math.cos(f.yaw)).normalize(), up = new V3(0, 1, 0).addScaledVector(d, -d.y).normalize();
    const J = [new V3(...f.at)];
    for (let k = 0; k < 3; k++) J.push(J[k].clone().addScaledVector(d, f.len[k]));
    CHAINS.push({ name: f.name, J, d: [d, d, d], up: [up, up, up], r: f.r, asp: [0.86, 0.84, 0.80], len: f.len });
  }
  const t = THUMB, J = [new V3(...t.at)], d = t.dirs.map(a => new V3(...a).normalize());
  for (let k = 0; k < 3; k++) J.push(J[k].clone().addScaledVector(d[k], t.len[k]));
  // the thumb is turned so its nail faces out and up, not down like the palm
  const up = d.map(dd => new V3(0.80, 0.60, 0.0).addScaledVector(dd, -dd.dot(new V3(0.80, 0.60, 0))).normalize());
  CHAINS.push({ name: 'thumb', J, d, up, r: t.r, asp: [0.86, 0.86, 0.78], len: t.len });
}
const chainSide = (c, k) => new V3().crossVectors(c.up[k], c.d[k]).normalize();   // lateral axis of a segment

// ---------------------------------------------------------------- signed distance
// Primitives: tapered elliptical capsule, ellipsoid, rounded slab. Each is
// smooth-unioned (or carved, k < 0) into the shape in order.
let prims = [];
let PRIMS = prims;
// which finger (0-3) the next primitives belong to; -1 = the rest of the hand. Each finger is
// smooth-joined to the hand on its own and only hard-joined to its neighbours, so the sides
// of neighbouring fingers never melt together (see handSDF).
let GROUP = -1;
const FGROUPS = [0, 1, 2, 3].map(() => ({ prims: [], cx: 0, cy: 0, cz: 0, R: 0 }));
function seg(a, b, ra, rb, up, asp, k = 0.004) {
  const d = new V3().subVectors(b, a), L = d.length(); d.normalize();
  const u = up.clone().addScaledVector(d, -up.dot(d)).normalize(), x = new V3().crossVectors(u, d);
  PRIMS.push({ t: 0, ax: a.x, ay: a.y, az: a.z, dx: d.x, dy: d.y, dz: d.z, ux: u.x, uy: u.y, uz: u.z, xx: x.x, xy: x.y, xz: x.z, L, ra, rb, ia: 1 / asp, sa: Math.sqrt(asp), k,
    cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, cz: (a.z + b.z) / 2, R: L / 2 + Math.max(ra, rb), g: GROUP });
}
function ell(c, r, d = new V3(0, 0, -1), up = new V3(0, 1, 0), k = 0.004) {
  d = d.clone().normalize(); const u = up.clone().addScaledVector(d, -up.dot(d)).normalize(), x = new V3().crossVectors(u, d);
  PRIMS.push({ t: 1, ax: c.x, ay: c.y, az: c.z, dx: d.x, dy: d.y, dz: d.z, ux: u.x, uy: u.y, uz: u.z, xx: x.x, xy: x.y, xz: x.z, r0: r[0], r1: r[1], r2: r[2], k,
    cx: c.x, cy: c.y, cz: c.z, R: Math.max(...r), g: GROUP });
}
function primDist(P, px, py, pz) {
  const vx = px - P.ax, vy = py - P.ay, vz = pz - P.az;
  const a = vx * P.dx + vy * P.dy + vz * P.dz, l = vx * P.xx + vy * P.xy + vz * P.xz, u = vx * P.ux + vy * P.uy + vz * P.uz;
  if (P.t === 0) {
    const t = a < 0 ? 0 : a > P.L ? 1 : a / P.L, w = a - t * P.L, h = u * P.ia;
    return (Math.sqrt(l * l + h * h + w * w) - (P.ra + (P.rb - P.ra) * t)) * P.sa;
  }
  // ellipsoid (iq's bound)
  const X = l / P.r0, Y = u / P.r1, Z = a / P.r2, k0 = Math.sqrt(X * X + Y * Y + Z * Z);
  const k1 = Math.sqrt(X * X / (P.r0 * P.r0) + Y * Y / (P.r1 * P.r1) + Z * Z / (P.r2 * P.r2));
  return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(P.r0, P.r1, P.r2);
}
const hyp2 = (a, b) => Math.sqrt(a * a + b * b), hyp3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

// The palm: a rounded slab whose outline (seen from the back) is a four-sided shape,
// wide and arched at the knuckles, narrower at the wrist, thicker toward the wrist,
// with a gentle dome across the back.
const PALM = [[0.0345, -0.0425], [0.0105, -0.0470], [-0.0105, -0.0450], [-0.0300, -0.0360], [-0.0248, 0.0560], [0.0236, 0.0560]];
function poly2(px, pz) {
  // signed distance to the convex outline in x/z
  let d = Infinity, inside = true;
  for (let i = 0; i < PALM.length; i++) {
    const [ax, az] = PALM[i], [bx, bz] = PALM[(i + 1) % PALM.length];
    const ex = bx - ax, ez = bz - az, wx = px - ax, wz = pz - az, t = clamp((wx * ex + wz * ez) / (ex * ex + ez * ez), 0, 1);
    d = Math.min(d, hyp2(wx - ex * t, wz - ez * t));
    if (ex * wz - ez * wx > 0) inside = false;
  }
  return inside ? -d : d;
}
function palmDist(px, py, pz) {
  const t = clamp((pz + 0.045) / 0.085, 0, 1);
  const hy = 0.0100 + 0.0050 * t * t, rr = 0.0085;
  const dome = 0.0026 * Math.max(0, 1 - ((px - 0.003) / 0.034) ** 2);
  const d2 = poly2(px, pz) + 0.0035, dy = Math.abs(py - 0.0006 - dome * 0.5) - hy + rr;
  return hyp2(Math.max(d2, 0), Math.max(dy, 0)) + Math.min(Math.max(d2, dy), 0) - rr;
}
// half width / half thickness / centre height of the wrist+forearm at flat z
function armSection(z) {
  const s = z - WRIST.z;   // metres up the arm from the wrist joint
  const w = s < 0 ? 0.0285 + s * 0.15 : 0.0280 + 0.040 * s + 0.13 * s * s * (s < 0.12 ? 1 : 0) + (s >= 0.12 ? 0.13 * 0.0144 + 0.035 * (s - 0.12) : 0);
  const h = s < 0 ? 0.0158 : 0.0158 + 0.065 * s + (s > 0.08 ? 0.05 * (s - 0.08) : 0);
  return [Math.min(w, 0.040), Math.min(h, 0.033), 0.0012 + 0.02 * Math.max(0, s - 0.05)];
}
function armDist(px, py, pz) {
  if (pz < 0.02) return 1;
  const zc = clamp(pz, 0.02, FOREARM_END);
  let [w, h, cy] = armSection(zc);
  // the arm's end inside the hand is rounded off, so it grows out of the palm without a step
  if (zc < 0.066) { const f = Math.sqrt(Math.max(0.02, 1 - ((0.066 - zc) / 0.04) ** 2)); w *= f; h *= f; }
  const X = px / w, Y = (py - cy) / h, r = Math.sqrt(X * X + Y * Y);
  let d = (r - 1) * Math.min(w, h) * (0.5 + 0.5 * Math.min(w, h) / Math.max(w, h)) * 1.15;
  if (pz > FOREARM_END) d = Math.max(d, pz - FOREARM_END - 0.012);
  return d;
}

let primsBuilt = false;
function buildPrims() {
  if (primsBuilt) return; primsBuilt = true;
  const Y = new V3(0, 1, 0);
  CHAINS.forEach((c, i) => {
    const thumb = i === 4, J = c.J, r = c.r;
    GROUP = thumb ? -1 : i;
    for (let k = 0; k < 3; k++) {
      const d = c.d[k], up = c.up[k], side = chainSide(c, k);
      const a = J[k].clone(), b = J[k + 1].clone();
      if (k === 0 && !thumb) a.addScaledVector(d, -0.004);
      const tip = k === 2;
      if (tip) b.addScaledVector(d, -r[3] * 0.92);
      // the shaft narrows a little between knuckles
      const ra = r[k] * (k === 0 ? 0.90 : 0.93), rb = tip ? r[3] : r[k + 1] * 0.92;
      seg(a, b, ra, rb, up, c.asp[k], k === 0 ? (thumb ? 0.010 : 0.007) : 0.0035);
      // fleshy pad on the palm side of every segment
      const L = c.len[k], mid = J[k].clone().addScaledVector(d, L * (tip ? 0.58 : 0.5));
      ell(mid.addScaledVector(up, -r[k + 1] * (tip ? 0.22 : 0.30)), [r[k + 1] * (tip ? 0.92 : 0.86), r[k + 1] * (tip ? 0.66 : 0.58), L * (tip ? 0.40 : 0.36)], d, up, 0.004);
      // the joint at the far end is a little knobbly on the back
      if (k < 2) ell(J[k + 1].clone().addScaledVector(up, r[k + 1] * 0.10), [r[k + 1] * 1.0, r[k + 1] * 0.86, 0.0062], d, up, 0.0035);
      // nail bed: the back of the fingertip is flatter
      if (tip) ell(J[2].clone().addScaledVector(d, L * 0.55).addScaledVector(up, r[3] * 0.18), [r[3] * 0.88, r[3] * 0.62, L * 0.42], d, up, 0.003);
      void side;
    }
  });
  GROUP = -1;
  // thenar (the thumb's ball) and hypothenar pads, pads under the knuckles, webs
  const T = CHAINS[4];
  ell(T.J[0].clone().lerp(T.J[1], 0.42).add(new V3(-0.0075, -0.0028, 0.002)), [0.0190, 0.0138, 0.032], T.d[0], new V3(0.25, 1, 0), 0.013);
  ell(new V3(-0.0265, -0.0068, 0.004), [0.0128, 0.0105, 0.034], new V3(0.08, 0, -1), Y, 0.012);
  for (const c of CHAINS.slice(0, 4)) ell(c.J[0].clone().add(new V3(0, -0.0072, 0.002)), [0.0102, 0.0072, 0.0125], c.d[0], Y, 0.006);
  // the webs between the fingers: low, on the palm side, ending about a third of the way up the first finger bone
  for (let i = 0; i < 3; i++) {
    const a = CHAINS[i], b = CHAINS[i + 1], m = a.J[0].clone().lerp(b.J[0], 0.5);
    ell(m.add(new V3(0, -0.0030, -0.0060)), [0.0085, 0.0040, 0.0080], a.d[0].clone().add(b.d[0]), Y, 0.006);
  }
  // the web between thumb and index
  {
    const a = T.J[1].clone().lerp(T.J[0], 0.35).add(new V3(-0.006, 0.004, 0)), b = CHAINS[0].J[0].clone().add(new V3(0.006, -0.0015, 0.008));
    seg(a, b, 0.0070, 0.0058, new V3(0.3, 1, 0), 0.68, 0.010);
  }
  // knuckle heads (the ends of the hand bones) on the back of the hand
  for (const c of CHAINS.slice(0, 4)) ell(c.J[0].clone().add(new V3(0, 0.0032, 0.0035)), [0.0084, 0.0082, 0.0095], c.d[0], Y, 0.005);
  // the knob of the ulna on the back of the wrist, little-finger side
  ell(new V3(-0.0222, 0.0070, 0.057), [0.0050, 0.0042, 0.0062], new V3(0, 0, -1), Y, 0.007);
  // the fingers' primitives go in their own lists, each with a bounding sphere
  for (const P of prims.splice(0)) (P.g >= 0 ? FGROUPS[P.g].prims : prims).push(P);
  for (const G of FGROUPS) {
    const n = G.prims.length; G.cx = G.cy = G.cz = 0;
    for (const P of G.prims) { G.cx += P.cx / n; G.cy += P.cy / n; G.cz += P.cz / n; }
    for (const P of G.prims) G.R = Math.max(G.R, hyp3(P.cx - G.cx, P.cy - G.cy, P.cz - G.cz) + P.R);
  }
}

// The whole hand + bare forearm. k-weighted smooth union; the palm hollow is carved.
// Each finger is smooth-joined to the palm (FJOIN), but the fingers are only hard-joined
// to each other: union of (hand + finger i), so the gap between two fingers is never filled in.
const FJOIN = 0.007;
export function handSDF(px, py, pz) {
  let d = palmDist(px, py, pz);
  d = smin(d, armDist(px, py, pz), 0.012);
  for (let i = 0; i < prims.length; i++) {
    const P = prims[i], k = P.k;
    const cx = px - P.cx, cy = py - P.cy, cz = pz - P.cz;
    const lb = Math.sqrt(cx * cx + cy * cy + cz * cz) - P.R * 1.2;
    if (lb > d + k) continue;
    d = smin(d, primDist(P, px, py, pz), k);
  }
  let out = d;
  for (let g = 0; g < 4; g++) {
    const G = FGROUPS[g], lim = d + FJOIN;
    if (hyp3(px - G.cx, py - G.cy, pz - G.cz) - G.R * 1.2 > lim) continue;   // too far to change anything
    let f = Infinity;
    for (let i = 0; i < G.prims.length; i++) {
      const P = G.prims[i], k = P.k;
      const cx = px - P.cx, cy = py - P.cy, cz = pz - P.cz;
      if (Math.sqrt(cx * cx + cy * cy + cz * cz) - P.R * 1.2 > Math.min(f, lim) + k) continue;
      f = smin(f, primDist(P, px, py, pz), k);
    }
    out = Math.min(out, smin(d, f, FJOIN));
  }
  d = out;
  // the hollow of the palm
  const hx = (px - 0.0015) / 0.021, hy = (py + 0.0238) / 0.0118, hz = (pz + 0.008) / 0.024;
  const hk0 = Math.sqrt(hx * hx + hy * hy + hz * hz), hk1 = Math.sqrt(hx * hx / 0.021 ** 2 + hy * hy / 0.0118 ** 2 + hz * hz / 0.024 ** 2);
  d = smax(d, -(hk0 * (hk0 - 1) / hk1), 0.008);
  return d;
}

// ---------------------------------------------------------------- polygonising (surface nets)
function surfaceNets(f, min, max, h) {
  const nx = Math.ceil((max.x - min.x) / h) + 1, ny = Math.ceil((max.y - min.y) / h) + 1, nz = Math.ceil((max.z - min.z) / h) + 1;
  const N = nx * ny * nz, val = new Float32Array(N);
  // coarse pass first: only evaluate the fine grid near the surface
  const C = 4, cx = Math.ceil(nx / C) + 1, cy = Math.ceil(ny / C) + 1, cz = Math.ceil(nz / C) + 1, cv = new Float32Array(cx * cy * cz);
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) cv[(k * cy + j) * cx + i] = f(min.x + i * C * h, min.y + j * C * h, min.z + k * C * h);
  const band = C * h * 1.15;
  for (let k = 0; k < nz; k++) {
    const K = Math.floor(k / C), fk = k / C - K;
    for (let j = 0; j < ny; j++) {
      const J = Math.floor(j / C), fj = j / C - J;
      for (let i = 0; i < nx; i++) {
        const I = Math.floor(i / C), fi = i / C - I;
        // trilinear estimate from the coarse grid
        let near = false, est = 0;
        for (let c = 0; c < 8; c++) {
          const v = cv[((K + (c >> 2)) * cy + J + (c >> 1 & 1)) * cx + I + (c & 1)];
          if (Math.abs(v) < band) near = true;
          est += v * ((c & 1) ? fi : 1 - fi) * ((c >> 1 & 1) ? fj : 1 - fj) * ((c >> 2) ? fk : 1 - fk);
        }
        val[(k * ny + j) * nx + i] = near ? f(min.x + i * h, min.y + j * h, min.z + k * h) : est;
      }
    }
  }
  // one vertex per cell that the surface crosses
  const vid = new Int32Array(N).fill(-1), pos = [];
  const at = (i, j, k) => val[(k * ny + j) * nx + i];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv8 = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { const v = cv8[c] = at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2)); if (v < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) {
      const va = cv8[a], vb = cv8[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++;
    }
    vid[(k * ny + j) * nx + i] = pos.length / 3;
    pos.push(min.x + (i + sx / n) * h, min.y + (j + sy / n) * h, min.z + (k + sz / n) * h);
  }
  // a quad for every grid edge the surface crosses
  const idx = [];
  const cell = (i, j, k) => vid[(k * ny + j) * nx + i];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = at(i, j, k), in0 = v0 < 0;
    // edge along x: (i,j,k)-(i+1,j,k), shared by cells (i, j-1..j, k-1..k)
    if (i < nx - 1 && in0 !== (at(i + 1, j, k) < 0)) {
      const a = cell(i, j - 1, k - 1), b = cell(i, j, k - 1), c = cell(i, j, k), d = cell(i, j - 1, k);
      if (in0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
    }
    if (j < ny - 1 && in0 !== (at(i, j + 1, k) < 0)) {
      const a = cell(i - 1, j, k - 1), b = cell(i, j, k - 1), c = cell(i, j, k), d = cell(i - 1, j, k);
      if (in0) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
    }
    if (k < nz - 1 && in0 !== (at(i, j, k + 1) < 0)) {
      const a = cell(i - 1, j - 1, k), b = cell(i, j - 1, k), c = cell(i, j, k), d = cell(i - 1, j, k);
      if (in0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
    }
  }
  return { pos: new Float64Array(pos), idx: new Uint32Array(idx) };
}

// move points onto the surface along the gradient
const GE = 1e-4;
function sdfGrad(f, x, y, z, out) {
  out[0] = f(x + GE, y, z) - f(x - GE, y, z); out[1] = f(x, y + GE, z) - f(x, y - GE, z); out[2] = f(x, y, z + GE) - f(x, y, z - GE);
  const l = hyp3(out[0], out[1], out[2]) || 1; out[0] /= l; out[1] /= l; out[2] /= l;
  return out;
}
function project(f, pos, iters = 3) {
  const g = [0, 0, 0];
  for (let v = 0; v < pos.length; v += 3) {
    for (let it = 0; it < iters; it++) {
      const d = f(pos[v], pos[v + 1], pos[v + 2]);
      if (Math.abs(d) < 2e-6) break;
      sdfGrad(f, pos[v], pos[v + 1], pos[v + 2], g);
      pos[v] -= g[0] * d; pos[v + 1] -= g[1] * d; pos[v + 2] -= g[2] * d;
    }
  }
}

// make the triangles face outward
function orient(pos, idx) {
  let vol = 0;
  for (let k = 0; k < idx.length; k += 3) {
    const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3;
    vol += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  if (vol < 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
}

// ---------------------------------------------------------------- simplifying (quadric edge collapse)
function simplify(pos, idx, target) {
  const nv = pos.length / 3, nf = idx.length / 3;
  const Qm = new Float64Array(nv * 10), F = Int32Array.from(idx), alive = new Uint8Array(nf).fill(1), fn = new Float64Array(nf * 3);
  const faceNormal = (f, out, o = 0) => {
    const a = F[f * 3] * 3, b = F[f * 3 + 1] * 3, c = F[f * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z) || 1;
    out[o] = x / l; out[o + 1] = y / l; out[o + 2] = z / l;
    return l / 2;
  };
  // vertex -> faces, as flat lists that grow
  let vfStart = new Int32Array(nv), vfCount = new Int32Array(nv);
  for (let k = 0; k < F.length; k++) vfCount[F[k]]++;
  let cap = 0; for (let v = 0; v < nv; v++) { vfStart[v] = cap; cap += vfCount[v] + 8; }
  let vfData = new Int32Array(cap); vfCount.fill(0);
  let vfEnd = cap;
  const vfPush = (v, f) => {
    if (vfCount[v] >= (v + 1 < nv ? vfStart[v + 1] : vfEnd) - vfStart[v] && false) {}
    vfData[vfStart[v] + vfCount[v]++] = f;
  };
  for (let f = 0; f < nf; f++) {
    const area = faceNormal(f, fn, f * 3), A = fn[f * 3], B = fn[f * 3 + 1], C = fn[f * 3 + 2], p = F[f * 3] * 3, d = -(A * pos[p] + B * pos[p + 1] + C * pos[p + 2]);
    const q0 = A * A, q1 = A * B, q2 = A * C, q3 = A * d, q4 = B * B, q5 = B * C, q6 = B * d, q7 = C * C, q8 = C * d, q9 = d * d;
    for (let k = 0; k < 3; k++) {
      const v = F[f * 3 + k], o = v * 10; vfPush(v, f);
      Qm[o] += q0 * area; Qm[o + 1] += q1 * area; Qm[o + 2] += q2 * area; Qm[o + 3] += q3 * area; Qm[o + 4] += q4 * area; Qm[o + 5] += q5 * area; Qm[o + 6] += q6 * area; Qm[o + 7] += q7 * area; Qm[o + 8] += q8 * area; Qm[o + 9] += q9 * area;
    }
  }
  // when a vertex's list fills up, move it to the end of a bigger pool
  const faceList = v => vfData.subarray(vfStart[v], vfStart[v] + vfCount[v]);
  const growTo = (v, need) => {
    if (vfEnd + need > vfData.length) { const nd = new Int32Array((vfEnd + need) * 2); nd.set(vfData); vfData = nd; }
    vfData.copyWithin(vfEnd, vfStart[v], vfStart[v] + vfCount[v]); vfStart[v] = vfEnd; vfEnd += need;
  };
  const room = new Int32Array(nv); for (let v = 0; v < nv; v++) room[v] = vfCount[v] + 8;
  const ver = new Uint32Array(nv), gone = new Uint8Array(nv);
  // binary heap of candidate collapses, in typed arrays
  let hc = new Float64Array(1 << 16), ha = new Int32Array(1 << 16), hb = new Int32Array(1 << 16), hva = new Uint32Array(1 << 16), hvb = new Uint32Array(1 << 16), hx = new Float64Array(3 << 16), hn = 0;
  const swap = (i, j) => {
    let t = hc[i]; hc[i] = hc[j]; hc[j] = t; t = ha[i]; ha[i] = ha[j]; ha[j] = t; t = hb[i]; hb[i] = hb[j]; hb[j] = t;
    t = hva[i]; hva[i] = hva[j]; hva[j] = t; t = hvb[i]; hvb[i] = hvb[j]; hvb[j] = t;
    for (let k = 0; k < 3; k++) { t = hx[i * 3 + k]; hx[i * 3 + k] = hx[j * 3 + k]; hx[j * 3 + k] = t; }
  };
  const grow = () => {
    const n = hc.length * 2, g = (A, m = 1) => { const B = new A.constructor(n * m); B.set(A); return B; };
    hc = g(hc); ha = g(ha); hb = g(hb); hva = g(hva); hvb = g(hvb); hx = g(hx, 3) ;
  };
  const q = new Float64Array(10), best = new Float64Array(4);
  const err = (x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const cost = (a, b) => {
    for (let i = 0; i < 10; i++) q[i] = Qm[a * 10 + i] + Qm[b * 10 + i];
    const A = q[0], B = q[1], C = q[2], D = q[4], E = q[5], G = q[7];
    const det = A * (D * G - E * E) - B * (B * G - E * C) + C * (B * E - D * C);
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2], bx = pos[b * 3], by = pos[b * 3 + 1], bz = pos[b * 3 + 2];
    const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2, L2 = (ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2;
    best[0] = err(mx, my, mz); best[1] = mx; best[2] = my; best[3] = mz;
    if (Math.abs(det) > 1e-18) {
      const rx = -q[3], ry = -q[6], rz = -q[8];
      const x = (rx * (D * G - E * E) - B * (ry * G - E * rz) + C * (ry * E - D * rz)) / det;
      const y = (A * (ry * G - E * rz) - rx * (B * G - E * C) + C * (B * rz - ry * C)) / det;
      const z = (A * (D * rz - ry * E) - B * (B * rz - ry * C) + rx * (B * E - D * C)) / det;
      if ((x - mx) ** 2 + (y - my) ** 2 + (z - mz) ** 2 < L2) { const e = err(x, y, z); if (e < best[0]) { best[0] = e; best[1] = x; best[2] = y; best[3] = z; } }
    }
    let e = err(ax, ay, az); if (e < best[0]) { best[0] = e; best[1] = ax; best[2] = ay; best[3] = az; }
    e = err(bx, by, bz); if (e < best[0]) { best[0] = e; best[1] = bx; best[2] = by; best[3] = bz; }
    best[0] = Math.max(0, best[0]) + L2 * 2e-6;   // a small push toward short edges keeps the triangles even
  };
  const addEdge = (a, b) => {
    cost(a, b);
    if (hn >= hc.length) grow();
    let i = hn++; hc[i] = best[0]; ha[i] = a; hb[i] = b; hva[i] = ver[a]; hvb[i] = ver[b]; hx[i * 3] = best[1]; hx[i * 3 + 1] = best[2]; hx[i * 3 + 2] = best[3];
    while (i > 0) { const p = (i - 1) >> 1; if (hc[p] <= hc[i]) break; swap(p, i); i = p; }
  };
  const popTop = () => {
    hn--; if (hn > 0) { swap(0, hn); let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hn && hc[l] < hc[m]) m = l; if (r < hn && hc[r] < hc[m]) m = r; if (m === i) break; swap(m, i); i = m; } }
    return hn;   // the popped entry now sits at index hn
  };
  for (let f = 0; f < nf; f++) for (let k = 0; k < 3; k++) { const a = F[f * 3 + k], b = F[f * 3 + (k + 1) % 3]; if (a < b) addEdge(a, b); }
  let faces = nf, stamp = 1;
  const mark = new Uint32Array(nv), mark2 = new Uint32Array(nv), tmpN = new Float64Array(3);
  while (faces > target && hn > 0) {
    const e = popTop(), a = ha[e], b = hb[e];
    if (gone[a] || gone[b] || ver[a] !== hva[e] || ver[b] !== hvb[e]) continue;
    const nx = hx[e * 3], ny = hx[e * 3 + 1], nz = hx[e * 3 + 2];
    // link condition: a and b may share exactly two neighbours
    stamp++;
    let La = faceList(a);
    for (let i = 0; i < La.length; i++) { const f = La[i]; if (alive[f]) for (let k = 0; k < 3; k++) mark[F[f * 3 + k]] = stamp; }
    let shared = 0; const Lb = faceList(b);
    for (let i = 0; i < Lb.length; i++) { const f = Lb[i]; if (!alive[f]) continue; for (let k = 0; k < 3; k++) { const v = F[f * 3 + k]; if (v !== a && v !== b && mark[v] === stamp && mark2[v] !== stamp) { mark2[v] = stamp; shared++; } } }
    if (shared !== 2) continue;
    // would any triangle flip?
    const ox = pos[a * 3], oy = pos[a * 3 + 1], oz = pos[a * 3 + 2], bx0 = pos[b * 3], by0 = pos[b * 3 + 1], bz0 = pos[b * 3 + 2];
    let bad = false;
    for (const [v, L] of [[a, La], [b, Lb]]) {
      for (let i = 0; i < L.length && !bad; i++) {
        const f = L[i]; if (!alive[f]) continue;
        let hasA = false, hasB = false; for (let k = 0; k < 3; k++) { if (F[f * 3 + k] === a) hasA = true; if (F[f * 3 + k] === b) hasB = true; }
        if (hasA && hasB) continue;
        pos[v * 3] = nx; pos[v * 3 + 1] = ny; pos[v * 3 + 2] = nz;
        const ar = faceNormal(f, tmpN);
        pos[a * 3] = ox; pos[a * 3 + 1] = oy; pos[a * 3 + 2] = oz; pos[b * 3] = bx0; pos[b * 3 + 1] = by0; pos[b * 3 + 2] = bz0;
        if (ar < 1e-12 || tmpN[0] * fn[f * 3] + tmpN[1] * fn[f * 3 + 1] + tmpN[2] * fn[f * 3 + 2] < 0.3) bad = true;
      }
      if (bad) break;
    }
    if (bad) continue;
    // collapse b into a
    pos[a * 3] = nx; pos[a * 3 + 1] = ny; pos[a * 3 + 2] = nz;
    for (let i = 0; i < 10; i++) Qm[a * 10 + i] += Qm[b * 10 + i];
    gone[b] = 1;
    // a's new face list: its live faces plus b's that survive
    const keep = [];
    for (let i = 0; i < La.length; i++) if (alive[La[i]]) keep.push(La[i]);
    for (let i = 0; i < Lb.length; i++) {
      const f = Lb[i]; if (!alive[f]) continue;
      let hasA = false; for (let k = 0; k < 3; k++) if (F[f * 3 + k] === a) hasA = true;
      if (hasA) { alive[f] = 0; faces--; continue; }
      for (let k = 0; k < 3; k++) if (F[f * 3 + k] === b) F[f * 3 + k] = a;
      keep.push(f);
    }
    const live = keep.filter(f => alive[f]);
    if (live.length > room[a]) { growTo(a, live.length + 8); room[a] = live.length + 8; }
    vfData.set(live, vfStart[a]); vfCount[a] = live.length;
    for (const f of live) faceNormal(f, fn, f * 3);
    ver[a]++;
    stamp++;
    for (const f of live) for (let k = 0; k < 3; k++) { const v = F[f * 3 + k]; if (v !== a && mark[v] !== stamp) { mark[v] = stamp; addEdge(Math.min(a, v), Math.max(a, v)); } }
  }
  // compact
  const remap = new Int32Array(nv).fill(-1), P = [], I = [];
  for (let f = 0; f < nf; f++) {
    if (!alive[f]) continue;
    for (let k = 0; k < 3; k++) { const v = F[f * 3 + k]; if (remap[v] < 0) { remap[v] = P.length / 3; P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } I.push(remap[v]); }
  }
  return { pos: new Float64Array(P), idx: new Uint32Array(I) };
}

// ---------------------------------------------------------------- the hand's shape, made once
let HAND = null;
// The shape takes a second or two to make, so it's kept in localStorage; any change to the
// numbers above makes a new key (old ones are removed).
const SHAPE_VERSION = 4;   // 4: fingers no longer melt into each other (separate finger groups, lower webs)
function shapeKey(opts) {
  const str = JSON.stringify([SHAPE_VERSION, FINGERS, THUMB, PALM, FOREARM_END, opts.cell ?? 0, opts.tris ?? 0]) + handSDF.toString() + buildPrims.toString() + primDist.toString() + palmDist.toString() + armDist.toString() + armSection.toString();
  let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'goreLabHandShape:' + (h >>> 0).toString(36);
}
function loadShape(key) {  // (any shape: key carries its own prefix)
  try {
    const b64 = localStorage.getItem(key); if (!b64) return null;
    const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const head = new Uint32Array(u8.buffer, 0, 2), nv = head[0], ni = head[1];
    const pos = new Float32Array(u8.buffer, 8, nv * 3), nrm = new Float32Array(u8.buffer, 8 + nv * 12, nv * 3), idx = new Uint16Array(u8.buffer, 8 + nv * 24, ni);
    return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint32Array(idx), rawTris: 0, ms: [0, 0], cached: true };
  } catch { return null; }
}
function saveShape(key, s) {
  try {
    const nv = s.pos.length / 3, ni = s.idx.length, buf = new ArrayBuffer(8 + nv * 24 + ni * 2 + 2);
    new Uint32Array(buf, 0, 2).set([nv, ni]); new Float32Array(buf, 8, nv * 3).set(s.pos); new Float32Array(buf, 8 + nv * 12, nv * 3).set(s.nrm); new Uint16Array(buf, 8 + nv * 24, ni).set(s.idx);
    const u8 = new Uint8Array(buf); let bin = ''; for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
    const pre = key.slice(0, key.indexOf(':') + 1);
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k?.startsWith(pre) && k !== key) localStorage.removeItem(k); }
    localStorage.setItem(key, btoa(bin));
  } catch { /* storage full or blocked: make it again next time */ }
}
export function handShape(opts = {}) {
  if (HAND) return HAND;
  buildPrims();
  const key = shapeKey(opts);
  if (!opts.fresh) { const c = loadShape(key); if (c) return HAND = c; }
  const t0 = performance.now();
  const h = opts.cell ?? 0.0020;
  const raw = surfaceNets(handSDF, new V3(-0.056, -0.064, -0.150), new V3(0.090, 0.050, FOREARM_END + 0.02), h);
  project(handSDF, raw.pos, 2);
  orient(raw.pos, raw.idx);
  const t1 = performance.now();
  const s = simplify(raw.pos, raw.idx, opts.tris ?? 5600);
  project(handSDF, s.pos, 4);
  const t2 = performance.now();
  const nrm = new Float32Array(s.pos.length), g = [0, 0, 0];
  for (let v = 0; v < s.pos.length; v += 3) { sdfGrad(handSDF, s.pos[v], s.pos[v + 1], s.pos[v + 2], g); nrm[v] = g[0]; nrm[v + 1] = g[1]; nrm[v + 2] = g[2]; }
  HAND = { pos: new Float32Array(s.pos), nrm, idx: s.idx, rawTris: raw.idx.length / 3, ms: [t1 - t0, t2 - t1] };
  saveShape(key, HAND);
  return HAND;
}

// ================================================================ skeleton and skin weights
// Bones (canonical left, flat frame). Every bone's rest orientation is the flat frame's,
// so bending is a plain rotation about a fixed axis in its parent.
// Helper bones keep volume where plain skinning would pinch: one at the wrist and one at each
// knuckle (MCP) and middle joint (PIP), each turned half as far as the joint; and one in the ball of
// the thumb that swells as the thumb comes across the palm.
const BONE_NAMES = ['hand', 'forearm', 'cup',
  'index1', 'index2', 'index3', 'middle1', 'middle2', 'middle3', 'ring1', 'ring2', 'ring3', 'little1', 'little2', 'little3',
  'thumb1', 'thumb2', 'thumb3',
  'wristMid', 'thenar', 'indexK', 'middleK', 'ringK', 'littleK', 'indexP', 'middleP', 'ringP', 'littleP'];
const NB = BONE_NAMES.length;
const CUP = new V3(-0.006, 0.001, 0.030);   // where the ring and little fingers' hand bones fold from
const THENAR_C = CHAINS[4].J[0].clone().lerp(CHAINS[4].J[1], 0.45).add(new V3(-0.009, -0.006, 0.002));
const BONE_AT = [new V3(), WRIST.clone(), CUP.clone()];
const BONE_PARENT = [-1, 0, 0];
CHAINS.forEach((c, i) => {
  for (let k = 0; k < 3; k++) {
    BONE_AT.push(c.J[k].clone());
    BONE_PARENT.push(k > 0 ? BONE_AT.length - 2 : i === 2 || i === 3 ? 2 : 0);
  }
});
BONE_AT.push(WRIST.clone(), THENAR_C.clone()); BONE_PARENT.push(0, 0);
for (let i = 0; i < 4; i++) { BONE_AT.push(CHAINS[i].J[0].clone()); BONE_PARENT.push(i >= 2 ? 2 : 0); }
for (let i = 0; i < 4; i++) { BONE_AT.push(CHAINS[i].J[1].clone()); BONE_PARENT.push(3 + i * 3); }
export const BONES = BONE_NAMES;

const tv = new V3(), tw = new V3();
// distance from p to segment k of chain c (its axis), and how far along it
function segInfo(c, k, p) {
  const C = CHAINS[c], a = C.J[k], d = C.d[k], L = C.len[k];
  tv.subVectors(p, a); const s = tv.dot(d), t = clamp(s / L, 0, 1);
  tw.copy(tv).addScaledVector(d, -t * L);
  return { s, t, dist: tw.length(), up: tw.dot(C.up[k]) };
}
const bell = x => 4 * x * (1 - x);   // 0 at either side of a joint, 1 in its middle
function weightsAt(p) {
  const w = new Float32Array(NB);
  const fa = sstep(-0.012, 0.016, p.z - WRIST.z);
  w[1] = fa;
  const hand = 1 - fa;
  if (hand > 1e-4) {
    // the thumb, metacarpal included: the ball of the thumb moves with it
    const T = CHAINS[4];
    let tl = Infinity; for (let k = 0; k < 3; k++) tl = Math.min(tl, segInfo(4, k, p).dist);
    const s0 = segInfo(4, 0, p).s;
    const tw0 = (1 - sstep(0.0125, 0.026, tl)) * sstep(-0.014, 0.004, s0);
    const k1 = sstep(-0.006, 0.006, tv.subVectors(p, T.J[1]).dot(T.d[1])), k2 = sstep(-0.0045, 0.0045, tv.subVectors(p, T.J[2]).dot(T.d[2]));
    const th = hand * tw0;
    w[15] += th * (1 - k1); w[16] += th * k1 * (1 - k2); w[17] += th * k1 * k2;
    const rest = hand - th;
    // fingers: which one and how far out. In the palm and the webs the share is soft, so the webs
    // stretch evenly between neighbours; from the webs out each vertex belongs only to the finger
    // whose surface it is on, so a finger never drags its neighbour's side along.
    const E = [0, 0, 0, 0]; let en = Infinity, sn = 0;
    for (let i = 0; i < 4; i++) {
      let e = Infinity;
      for (let k = 0; k < 3; k++) { const q = segInfo(i, k, p), ee = q.dist - lerp(CHAINS[i].r[k], CHAINS[i].r[k + 1], q.t); if (ee < e) e = ee; }
      E[i] = e; if (e < en) { en = e; sn = tv.subVectors(p, CHAINS[i].J[0]).dot(CHAINS[i].d[0]); }
    }
    const sharp = sstep(0.004, 0.013, sn);
    let sumA = 0, sumB = 0; const A = [0, 0, 0, 0], B = [0, 0, 0, 0], F = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const C = CHAINS[i];
      tv.subVectors(p, C.J[0]); const s = tv.dot(C.d[0]), lat = tw.copy(tv).addScaledVector(C.d[0], -s).length();
      const dorsal = tv.dot(C.up[0]) > 0;
      A[i] = Math.exp(-((lat / 0.0095) ** 2)) + 1e-9; sumA += A[i];
      B[i] = Math.max(0, 1 - (E[i] - en) / 0.0025) ** 2; sumB += B[i];
      F[i] = sstep(-0.0065, 0.0085, s - (dorsal ? -0.0005 : 0.0065));
    }
    const cup = sstep(-0.004, -0.021, p.x) * sstep(0.045, 0.015, p.z);
    for (let i = 0; i < 4; i++) {
      const C = CHAINS[i], n = rest * lerp(A[i] / sumA, B[i] / sumB, sharp);
      // knuckle: palm | half-turned helper | first finger bone
      const kh = 0.75 * bell(F[i]);
      const palm = n * (1 - F[i]) * (1 - kh), f = n * F[i] * (1 - kh);
      w[20 + i] += n * kh;
      w[2] += palm * cup; w[0] += palm * (1 - cup);
      // middle joint: first bone | helper | second bone, then the end joint
      const a = sstep(-0.0045, 0.0045, tv.subVectors(p, C.J[1]).dot(C.d[1])), b = sstep(-0.004, 0.004, tv.subVectors(p, C.J[2]).dot(C.d[2]));
      const ph = 0.7 * bell(a);
      w[3 + i * 3] += f * (1 - a) * (1 - ph); w[24 + i] += f * ph;
      w[4 + i * 3] += f * a * (1 - ph) * (1 - b); w[5 + i * 3] += f * a * (1 - ph) * b;
    }
  }
  // the ball of the thumb: a share goes to the helper that swells it
  const tq = tv.subVectors(p, THENAR_C), tb = Math.exp(-((tq.x / 0.017) ** 2 + (tq.y / 0.013) ** 2 + (tq.z / 0.024) ** 2)) * 0.65;
  if (tb > 0.01) { for (let i = 0; i < NB; i++) w[i] *= 1 - tb; w[19] += tb; }
  // the wrist: a helper turned half way between hand and forearm takes the middle of the bend
  const mid = 0.8 * Math.sin(Math.PI * fa) ** 2;
  if (mid > 0.005) { for (let i = 0; i < NB; i++) w[i] *= 1 - mid; w[18] += mid; }
  return w;
}

// ---------------------------------------------------------------- ambient occlusion per vertex, from the shape itself
function vertexAO(pos, nrm) {
  const out = new Float32Array(pos.length / 3);
  for (let v = 0; v < out.length; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], nx = nrm[v * 3], ny = nrm[v * 3 + 1], nz = nrm[v * 3 + 2];
    let occ = 0;
    for (let i = 1; i <= 5; i++) {
      const dd = i * 0.0032, d = handSDF(x + nx * dd, y + ny * dd, z + nz * dd);
      occ += (dd - Math.max(0, d)) / 2 ** i;
    }
    out[v] = clamp(1 - occ * 70, 0.35, 1);
  }
  return out;
}

// ---------------------------------------------------------------- UV charts
// Each chart is a flat projection: the back of the hand and the palm straight down,
// the thumb along its own nail, the forearm unrolled round its axis. The pictures are
// painted from the 3D surface, so colour and relief run on across the seams.
const ATLAS = 1024;
// Charts: 0 forearm (unrolled), 1 back of the hand, 2 palm, 3 thumb-side edge, 4 little-finger edge
// (those four are straight projections), 5-8 the fingers and 9 the thumb (each unrolled round its own axis).
function makeCharts(pos, nrm, idx, W) {
  const nt = idx.length / 3;
  const P = (i, out) => out.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const Nn = (i, out) => out.set(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]);
  // each finger's straight axis for unrolling: from its first joint to its tip, with its 'up'
  const axes = CHAINS.map(c => { const d = c.J[3].clone().sub(c.J[0]).normalize(), up = c.up[1].clone().addScaledVector(d, -c.up[1].dot(d)).normalize(); return { o: c.J[0], d, up, x: new V3().crossVectors(up, d), r: (c.r[0] + c.r[3]) / 2 }; });
  const groupW = (v, c) => c === 4 ? W[v * NB + 15] + W[v * NB + 16] + W[v * NB + 17] : W[v * NB + 3 + c * 3] + W[v * NB + 4 + c * 3] + W[v * NB + 5 + c * 3] + W[v * NB + 24 + c];
  const chartOf = new Uint8Array(nt), cen = new V3(), pa = new V3(), nn = new V3(), tmp = new V3();
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    cen.copy(P(a, pa)).add(P(b, pa)).add(P(c, pa)).multiplyScalar(1 / 3);
    nn.copy(Nn(a, tmp)).add(Nn(b, tmp)).add(Nn(c, tmp)).normalize();
    if (cen.z > WRIST.z + 0.022) { chartOf[t] = 0; continue; }
    let best = -1, bw = 0.5;
    for (let ch = 0; ch < 5; ch++) { const w = (groupW(a, ch) + groupW(b, ch) + groupW(c, ch)) / 3; if (w > bw) { bw = w; best = ch; } }
    if (best >= 0) { chartOf[t] = 5 + best; continue; }
    if (Math.abs(nn.x) > 0.62) chartOf[t] = nn.x > 0 ? 3 : 4;
    else chartOf[t] = cen.y > 0.0012 + 0.0013 * Math.max(0, 1 - ((cen.x - 0.003) / 0.034) ** 2) ? 1 : 2;
  }
  const TAU = Math.PI * 2;
  // 2D coordinates (metres) per chart; round ones have their seam along the palm side
  const proj = (ch, p) => {
    if (ch === 0) { const cy = armSection(p.z)[2]; return [Math.atan2(p.x, p.y - cy) * 0.034, p.z]; }
    if (ch === 1) return [p.x, p.z];
    if (ch === 2) return [-p.x, p.z];
    if (ch === 3) return [p.y, p.z];
    if (ch === 4) return [-p.y, p.z];
    const A = axes[ch - 5]; tmp.subVectors(p, A.o);
    return [Math.atan2(tmp.dot(A.x), tmp.dot(A.up)) * A.r, tmp.dot(A.d)];
  };
  const radius = ch => ch === 0 ? 0.034 : ch >= 5 ? axes[ch - 5].r : 0;
  const corners = new Float64Array(nt * 6), NC = 10;
  const box = Array.from({ length: NC }, () => [Infinity, Infinity, -Infinity, -Infinity]);
  for (let t = 0; t < nt; t++) {
    const ch = chartOf[t], uv = [0, 1, 2].map(k => proj(ch, P(idx[t * 3 + k], pa)));
    const R = radius(ch);
    if (R) { const us = uv.map(q => q[0]); if (Math.max(...us) - Math.min(...us) > Math.PI * R) for (const q of uv) if (q[0] < 0) q[0] += TAU * R; }
    for (let k = 0; k < 3; k++) {
      corners[t * 6 + k * 2] = uv[k][0]; corners[t * 6 + k * 2 + 1] = uv[k][1];
      const bx = box[ch]; bx[0] = Math.min(bx[0], uv[k][0]); bx[1] = Math.min(bx[1], uv[k][1]); bx[2] = Math.max(bx[2], uv[k][0]); bx[3] = Math.max(bx[3], uv[k][1]);
    }
  }
  // pack into rows: try many orders and turns, keep whichever fits the most texels per metre
  // (the forearm gets a bit less detail than the hand)
  const pad = 5, used = [...Array(NC).keys()].filter(c => box[c][0] < Infinity), scale = c => c === 0 ? 0.72 : 1;
  let rs = 12345; const rnd = () => (rs = rs * 16807 % 2147483647) / 2147483647;
  const tryPack = (order, rot) => {
    let lo = 500, hi = 20000, best = null;
    for (let it = 0; it < 26; it++) {
      const D = (lo + hi) / 2, spots = {}; let x = 0, y = 0, rowH = 0, ok = true;
      for (const c of order) {
        const w0 = (box[c][2] - box[c][0]) * D * scale(c), h0 = (box[c][3] - box[c][1]) * D * scale(c);
        const w = (rot[c] ? h0 : w0) + pad * 2, h = (rot[c] ? w0 : h0) + pad * 2;
        if (x + w > ATLAS) { x = 0; y += rowH; rowH = 0; }
        if (x + w > ATLAS || y + h > ATLAS) { ok = false; break; }
        spots[c] = [x + pad, y + pad]; x += w; rowH = Math.max(rowH, h);
      }
      if (ok) { lo = D; best = { D, spots, rot: { ...rot } }; } else hi = D;
    }
    return best;
  };
  let place = null;
  for (let attempt = 0; attempt < 400; attempt++) {
    const rot = {}; for (const c of used) rot[c] = attempt === 0 ? (box[c][3] - box[c][1]) > (box[c][2] - box[c][0]) : rnd() < 0.5;
    const h = c => (rot[c] ? box[c][2] - box[c][0] : box[c][3] - box[c][1]) * scale(c);
    const order = used.slice().sort((a, b) => h(b) - h(a) + (attempt ? (rnd() - 0.5) * 0.04 : 0));
    const r = tryPack(order, rot);
    if (r && (!place || r.D > place.D)) place = r;
  }
  const rot = place.rot;
  // split vertices along chart borders
  const key = new Map(), outP = [], outN = [], outUV = [], outSrc = [], outIdx = new Uint32Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const ch = chartOf[t], R = radius(ch);
    for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k], u0 = corners[t * 6 + k * 2], v0 = corners[t * 6 + k * 2 + 1];
      const kk = v * 32 + ch * 2 + (R && u0 > Math.PI * R ? 1 : 0);
      let id = key.get(kk);
      if (id === undefined) {
        id = outSrc.length; key.set(kk, id); outSrc.push(v);
        outP.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); outN.push(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]);
        const [sx, sy] = place.spots[ch];
        let a = (u0 - box[ch][0]) * place.D * scale(ch), b = (v0 - box[ch][1]) * place.D * scale(ch);
        if (rot[ch]) [a, b] = [b, a];
        outUV.push((sx + a) / ATLAS, (sy + b) / ATLAS);
      }
      outIdx[t * 3 + k] = id;
    }
  }
  return { pos: new Float32Array(outP), nrm: new Float32Array(outN), uv: new Float32Array(outUV), idx: outIdx, src: outSrc, chartOf, density: place.D };
}

// ---------------------------------------------------------------- the canonical hand geometry (left), made once
let GEO = null;
function handGeometry() {
  if (GEO) return GEO;
  const s = handShape();
  const nv = s.pos.length / 3, W = new Float32Array(nv * NB), p = new V3();
  for (let v = 0; v < nv; v++) { p.set(s.pos[v * 3], s.pos[v * 3 + 1], s.pos[v * 3 + 2]); W.set(weightsAt(p), v * NB); }
  const ao = vertexAO(s.pos, s.nrm);
  const ch = makeCharts(s.pos, s.nrm, s.idx, W);
  const n = ch.src.length, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), aAO = new Float32Array(n);
  for (let v = 0; v < n; v++) {
    const o = ch.src[v], list = [];
    for (let b = 0; b < NB; b++) if (W[o * NB + b] > 0.002) list.push([b, W[o * NB + b]]);
    list.sort((a, b) => b[1] - a[1]); list.length = Math.min(4, list.length);
    const tot = list.reduce((a, x) => a + x[1], 0) || 1;
    list.forEach(([b, x], k) => { si[v * 4 + k] = b; sw[v * 4 + k] = x / tot; });
    aAO[v] = ao[o];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(ch.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(ch.nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(ch.uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setAttribute('aAO', new THREE.BufferAttribute(aAO, 1));
  g.setIndex(new THREE.BufferAttribute(ch.idx, 1));
  g.computeBoundingSphere();
  // where each vertex is along the fingers (for cutting gloves)
  const vc = new Int8Array(n), vs = new Float32Array(n), ve = new Float32Array(n);
  for (let v = 0; v < n; v++) {
    p.set(ch.pos[v * 3], ch.pos[v * 3 + 1], ch.pos[v * 3 + 2]);
    let best = Infinity;
    for (let c = 0; c < 5; c++) for (let k = 0; k < 3; k++) {
      const q = segInfo(c, k, p), r = lerp(CHAINS[c].r[k], CHAINS[c].r[k + 1], q.t), e = q.dist - r;
      if (e < best) { best = e; vc[v] = c; vs[v] = q.s + (k > 0 ? CHAINS[c].len[0] : 0) + (k > 1 ? CHAINS[c].len[1] : 0); ve[v] = e; }
    }
  }
  GEO = { left: g, right: mirrorGeo(g), shape: s, charts: ch, vinfo: { c: vc, s: vs, e: ve } };
  return GEO;
}
function mirrorGeo(g) {
  const m = g.clone();
  for (const name of ['position', 'normal']) { const a = m.attributes[name]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); }
  const I = m.index.array; for (let k = 0; k < I.length; k += 3) { const t = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = t; }
  return m;
}

// ================================================================ painting the pictures on the GPU
// The hand is drawn in its own texture space: each texel learns where on the 3D
// surface it lies, and the recipe works out colour, relief and shine there.
const BAKE_VERT = `
attribute float aAO;
varying vec3 vP; varying vec3 vN; varying float vAO;
void main() { vP = position; vN = normal; vAO = aAO; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;
const LIB = `
uniform vec3 uJ[20]; uniform vec3 uD[15]; uniform vec3 uU[15]; uniform float uL[15]; uniform vec4 uR[5];
uniform int uPass; uniform vec3 uTint; uniform vec3 uTint2; uniform float uVar; uniform float uCuffZ, uFingerCut, uThumbCut;
float gCover = 1.0;
varying vec3 vP; varying vec3 vN; varying float vAO;
vec3 srgb(vec3 c) { return pow(c / 255.0, vec3(2.2)); }
float hsh(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hsh(i), hsh(i + vec3(1, 0, 0)), f.x), mix(hsh(i + vec3(0, 1, 0)), hsh(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hsh(i + vec3(0, 0, 1)), hsh(i + vec3(1, 0, 1)), f.x), mix(hsh(i + vec3(0, 1, 1)), hsh(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return 0.5 * vn(p) + 0.25 * vn(p * 2.03 + 7.1) + 0.125 * vn(p * 4.01 + 3.7) + 0.125 * vn(p * 8.1 + 1.3); }
// cells: x = distance to the nearest centre, y = gap to the edge between two cells, z = which cell
vec3 vor(vec3 p) {
  vec3 n = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = vec3(float(i), float(j), float(k)), c = n + g;
    float d = length(g + vec3(hsh(c), hsh(c + 17.3), hsh(c + 41.7)) - f);
    if (d < a) { b = a; a = d; id = hsh(c + 7.9); } else if (d < b) b = d;
  }
  return vec3(a, b - a, id);
}
float segD(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
// nearest finger segment: chain c (0-3 fingers, 4 thumb), segment k, s along it, lat/up across it
struct CI { int c; int k; float s; float t; float lat; float up; float ang; float r; float dist; float e; float L; };
float rad(int c, int k) { vec4 r = uR[c]; return k == 0 ? r.x : k == 1 ? r.y : k == 2 ? r.z : r.w; }
CI chainAt(vec3 p) {
  CI o; o.e = 1e9;
  for (int c = 0; c < 5; c++) for (int k = 0; k < 3; k++) {
    int i = c * 3 + k;
    vec3 a = uJ[c * 4 + k], d = uD[i], u = uU[i]; float L = uL[i];
    vec3 v = p - a; float s = dot(v, d), t = clamp(s / L, 0.0, 1.0);
    vec3 w = v - d * (t * L); float dist = length(w);
    float r = mix(rad(c, k), rad(c, k + 1), t), e = dist - r;
    if (e < o.e) {
      vec3 x = cross(u, d);
      o.c = c; o.k = k; o.s = s; o.t = t; o.lat = dot(w, x); o.up = dot(w, u); o.ang = atan(o.lat, o.up); o.r = r; o.dist = dist; o.e = e; o.L = L;
    }
  }
  return o;
}
// distance along a chain from joint j (1 = second joint, 2 = third), using whichever segment we are on
float fromJoint(CI ci, int j) { return ci.k == j ? ci.s : ci.k == j - 1 ? ci.s - ci.L : 1.0; }
float gauss(float x, float w) { return exp(-(x * x) / (w * w)); }
`;
// the main program: pass 0 colour (alpha = coverage), 1 height (16 bits in r+g, and how stretched the
// texture is in b), 2 occlusion/roughness/metal. The normal map is worked out from the height afterwards.
const BAKE_MAIN = `
void main() {
  vec3 N = normalize(vN), col; float rough, occ, metal = 0.0;
  float h = paint(vP, N, col, rough, occ, metal);
  if (uPass == 0) gl_FragColor = vec4(col, 0.25 + 0.75 * clamp(gCover, 0.0, 1.0));
  else if (uPass == 2) gl_FragColor = vec4(occ, rough, metal, 1.0);
  else {
    // the frame three.js builds from the uv: T = grad u, B = grad v, both divided by the longer
    vec3 a = dFdx(vP) * uSize, b = dFdy(vP) * uSize;
    float aa = dot(a, a), ab = dot(a, b), bb = dot(b, b), det = max(aa * bb - ab * ab, 1e-30);
    float m = max(length((bb * a - ab * b) / det), length((aa * b - ab * a) / det));
    float e = floor(clamp(h / 0.003 + 0.5, 0.0, 1.0) * 65535.0 + 0.5);
    float hi = floor(e / 256.0);
    gl_FragColor = vec4(hi / 255.0, (e - hi * 256.0) / 255.0, clamp((log2(m) + 2.0) / 14.0, 0.0, 1.0), 1.0);
  }
}`;
// tangent-space normals from the painted height
const NORMAL_FRAG = `
uniform sampler2D uSrc; uniform vec2 uTexel; varying vec2 vUv;
float H(vec2 uv) { vec4 t = texture2D(uSrc, uv); return ((floor(t.r * 255.0 + 0.5) * 256.0 + floor(t.g * 255.0 + 0.5)) / 65535.0 - 0.5) * 0.003; }
void main() {
  float m = exp2(texture2D(uSrc, vUv).b * 14.0 - 2.0);
  float hx = (H(vUv + vec2(uTexel.x, 0.0)) - H(vUv - vec2(uTexel.x, 0.0))) / (2.0 * uTexel.x);
  float hy = (H(vUv + vec2(0.0, uTexel.y)) - H(vUv - vec2(0.0, uTexel.y))) / (2.0 * uTexel.y);
  vec3 n = normalize(vec3(-hx * m, -hy * m, 1.0));
  gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
}`;
// fills empty texels from the nearest painted ones, so mipmaps and filtering don't pull in black
const DILATE_FRAG = `
uniform sampler2D uSrc; uniform vec2 uTexel; uniform vec3 uFill; uniform int uNearest; varying vec2 vUv;
void main() {
  vec4 c = texture2D(uSrc, vUv);
  if (c.a > 0.1) { gl_FragColor = c; return; }
  vec4 acc = vec4(0.0); float n = 0.0, best = 99.0;
  for (int j = -7; j <= 7; j++) for (int i = -7; i <= 7; i++) {
    vec4 s = texture2D(uSrc, vUv + vec2(float(i), float(j)) * uTexel);
    float d = length(vec2(float(i), float(j)));
    if (s.a > 0.1) { if (d < best - 0.5) { best = d; acc = s; n = 1.0; } else if (d < best + 0.5 && uNearest == 0) { acc += s; n += 1.0; } }
  }
  gl_FragColor = n > 0.0 ? acc / n : vec4(uFill, 1.0);
}`;

function chainUniforms() {
  const J = [], D = [], U = [], L = [], R = [];
  for (const c of CHAINS) { J.push(...c.J.map(v => v.clone())); for (let k = 0; k < 3; k++) { D.push(c.d[k].clone()); U.push(c.up[k].clone()); L.push(c.len[k]); } R.push(new THREE.Vector4(...c.r)); }
  return { uJ: { value: J }, uD: { value: D }, uU: { value: U }, uL: { value: L }, uR: { value: R } };
}

let RENDERER = null;
const bakeShared = {};
// Paint one recipe: returns { map, normalMap, orm } (render target textures, mipmapped)
function bake(geo, recipe, size, uniforms = {}) {
  const renderer = RENDERER;
  const mk = (srgb, mips) => {
    const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter, magFilter: mips ? THREE.LinearFilter : THREE.NearestFilter });
    if (srgb) rt.texture.colorSpace = THREE.SRGBColorSpace;
    rt.texture.anisotropy = 4;
    return rt;
  };
  const out = { map: mk(true, true), normalMap: mk(false, true), orm: mk(false, true) };
  const rawS = mk(true, false), rawL = mk(false, false), height = mk(false, false);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...chainUniforms(), uPass: { value: 0 }, uSize: { value: size }, uTint: { value: new THREE.Color(0xffffff) }, uTint2: { value: new THREE.Color(0xffffff) }, uVar: { value: 0 }, uCuffZ: { value: 1 }, uFingerCut: { value: 1 }, uThumbCut: { value: 1 }, ...uniforms },
    vertexShader: BAKE_VERT, fragmentShader: 'uniform float uSize;\n' + LIB + recipe + BAKE_MAIN,
    side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  });
  const quadMat = frag => new THREE.ShaderMaterial({
    uniforms: { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFill: { value: new THREE.Vector3() }, uNearest: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: frag, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  });
  const dil = bakeShared.dil ??= quadMat(DILATE_FRAG), nrm = bakeShared.nrm ??= quadMat(NORMAL_FRAG);
  dil.uniforms.uTexel.value.set(1 / size, 1 / size); nrm.uniforms.uTexel.value.set(1 / size, 1 / size);
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh);
  const qs = bakeShared.qs ??= new THREE.Scene(), quad = bakeShared.quad ??= (() => { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); q.frustumCulled = false; qs.add(q); return q; })();
  const before = renderer.getRenderTarget(), xr = renderer.xr.enabled, ac = renderer.autoClear, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  renderer.xr.enabled = false; renderer.autoClear = false;
  const tiles = size >= 1024 ? 4 : 2, ts = size / tiles;
  const fills = [new THREE.Vector3(0.6, 0.4, 0.3), new THREE.Vector3(0.5, 0.5, 0.15), new THREE.Vector3(1, 0.6, 0)];
  const quadTo = (m, src, dst) => { m.uniforms.uSrc.value = src.texture; quad.material = m; renderer.setRenderTarget(dst); renderer.render(qs, cam); };
  [[0, out.map], [2, out.orm], [1, height]].forEach(([pass, rt]) => {
    const raw = pass === 0 ? rawS : rawL;
    mat.uniforms.uPass.value = pass;
    raw.scissorTest = false;
    renderer.setRenderTarget(raw); renderer.setClearColor(0x000000, 0); renderer.clear();
    // in tiles, so no single draw runs long enough to upset a mobile GPU
    raw.scissorTest = true;
    for (let j = 0; j < tiles; j++) for (let i = 0; i < tiles; i++) { raw.scissor.set(i * ts, j * ts, ts, ts); renderer.setRenderTarget(raw); renderer.render(scene, cam); }
    raw.scissorTest = false;
    dil.uniforms.uFill.value = fills[pass]; dil.uniforms.uNearest.value = pass === 1 ? 1 : 0;
    quadTo(dil, raw, rt);
  });
  quadTo(nrm, height, out.normalMap);
  renderer.setRenderTarget(before); renderer.xr.enabled = xr; renderer.autoClear = ac; renderer.setClearColor(cc, ca);
  mat.dispose(); rawS.dispose(); rawL.dispose(); height.dispose();
  return { map: out.map.texture, normalMap: out.normalMap.texture, orm: out.orm.texture, rts: out };
}

// ---------------------------------------------------------------- recipe: bare skin
// Returns the height (metres) and fills colour, roughness and occlusion.
const SKIN_RECIPE = `
float palmLines(vec2 q, out float minor) {
  vec2 a = q;
  float heart = min(min(segD(a, vec2(-0.041, -0.0205), vec2(-0.022, -0.0262)), segD(a, vec2(-0.022, -0.0262), vec2(-0.002, -0.0318))), segD(a, vec2(-0.002, -0.0318), vec2(0.0145, -0.0405)));
  float head = min(min(segD(a, vec2(0.038, -0.0178), vec2(0.020, -0.0128)), segD(a, vec2(0.020, -0.0128), vec2(0.0, -0.0066))), segD(a, vec2(0.0, -0.0066), vec2(-0.023, 0.0035)));
  float life = min(min(min(segD(a, vec2(0.038, -0.0178), vec2(0.027, -0.0055)), segD(a, vec2(0.027, -0.0055), vec2(0.0185, 0.0115))), segD(a, vec2(0.0185, 0.0115), vec2(0.0140, 0.0295))), segD(a, vec2(0.0140, 0.0295), vec2(0.0115, 0.0445)));
  float wrist = min(abs(a.y - 0.0470 - 3.0 * a.x * a.x), abs(a.y - 0.0525 - 2.0 * a.x * a.x)) + max(0.0, abs(a.x) - 0.021) * 2.0;
  // a soft fold with a fine dark line at its bottom
  float c = 0.0;
  c = max(c, gauss(heart, 0.0011) * 0.55 + gauss(heart, 0.00028) * 0.45);
  c = max(c, (gauss(head, 0.0010) * 0.55 + gauss(head, 0.00026) * 0.45) * 0.85);
  c = max(c, gauss(life, 0.0012) * 0.55 + gauss(life, 0.0003) * 0.45);
  c = max(c, (gauss(wrist, 0.0008) * 0.6 + gauss(wrist, 0.00024) * 0.4) * 0.6);
  minor = gauss(heart, 0.00028) + gauss(head, 0.00026) + gauss(life, 0.0003);
  return c;
}
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  metal = 0.0; occ = vAO;
  CI ci = chainAt(p);
  bool thumb = ci.c == 4;
  float onF = 1.0 - smoothstep(0.0025, 0.008, ci.e);
  if (thumb && ci.k == 0) onF *= smoothstep(0.55, 1.0, ci.t);
  float dF = ci.up / max(ci.dist, 1e-5);
  float dors = mix(n.y, dF, onF);
  float arm = smoothstep(0.056, 0.076, p.z);
  float h = 0.0;
  // ---- base colour: backs a little darker and warmer, palms paler and pinker, forearm more tanned on top
  vec3 back = srgb(vec3(212.0, 158.0, 124.0)), front = srgb(vec3(230.0, 180.0, 154.0));
  vec3 armBack = srgb(vec3(204.0, 150.0, 115.0)), armFront = srgb(vec3(228.0, 184.0, 158.0));
  float bf = smoothstep(-0.45, 0.35, dors);
  col = mix(mix(front, back, bf), mix(armFront, armBack, bf), arm);
  float m1 = fbm(p * 140.0), m2 = fbm(p * 430.0 + 5.0);
  col *= 0.93 + 0.14 * m1;
  col = mix(col, col * vec3(1.0, 0.83, 0.80), smoothstep(0.45, 0.8, fbm(p * 70.0 + 11.0)) * 0.35);
  col *= 0.97 + 0.06 * m2;
  rough = mix(0.62, 0.54, bf) + 0.07 * (m2 - 0.5);
  // ---- palm: the big creases, pinker pads
  float palmar = smoothstep(0.15, -0.45, dors) * (1.0 - onF) * (1.0 - arm);
  vec2 q = p.xz + 0.0007 * (vec2(vn(p * 900.0), vn(p * 900.0 + 3.1)) - 0.5);
  float minor;
  float pl = palmLines(q, minor) * palmar;
  // lots of small creases all over the palm
  float rid = 1.0 - abs(2.0 * vn(p * vec3(300.0, 300.0, 210.0) + 2.0) - 1.0), rid2 = 1.0 - abs(2.0 * vn(p * vec3(520.0, 520.0, 700.0) + 9.0) - 1.0);
  float pm = (smoothstep(0.90, 0.99, rid) * 0.5 + smoothstep(0.92, 0.995, rid2) * 0.35) * palmar;
  col = mix(col, col * vec3(1.0, 0.86, 0.84), palmar * 0.35 * smoothstep(0.4, 0.75, fbm(p * 90.0 + 4.0)));
  pl *= 0.6 + 0.4 * vn(p * 420.0 + 2.0);
  h -= pl * 0.00045 + pm * 0.00010;
  col *= mix(vec3(1.0), vec3(0.90, 0.80, 0.78), clamp(minor * palmar * 0.7 + pm * 0.4, 0.0, 1.0));
  occ *= 1.0 - 0.30 * pl;
  rough += 0.06 * pl;
  // ---- creases across the palm side of each finger joint
  float j1 = fromJoint(ci, 1), j2 = fromJoint(ci, 2);
  float fc = 0.0;
  float jw = 0.00075 + 0.0002 * vn(p * 800.0);
  if (!thumb) {
    fc += gauss(j1 + 0.0011, jw) * 0.8 + gauss(j1 - 0.0010, jw * 0.8) * 0.6;
    fc += gauss(j2 + 0.0004, jw * 0.9) * 0.8;
    if (ci.k == 0) fc += gauss(ci.s - 0.0192, jw) * 0.8 + gauss(ci.s - 0.0218, jw * 0.7) * 0.4;
  } else {
    fc += gauss(j1 + 0.0004, jw) * 0.7 + gauss(j1 - 0.0014, jw * 0.7) * 0.35;
    fc += gauss(j2 + 0.0005, jw) * 0.85;
  }
  fc *= smoothstep(-0.5, -0.92, dF) * onF * (0.6 + 0.4 * vn(p * 500.0));
  h -= fc * 0.00030;
  col *= mix(vec3(1.0), vec3(0.92, 0.84, 0.82), clamp(fc, 0.0, 1.0));
  occ *= 1.0 - 0.3 * fc;
  // ---- the back of each knuckle: redder, with lens-shaped wrinkles
  float bk = smoothstep(0.05, 0.55, dF) * onF;
  float latn = ci.lat / ci.r;
  float wob = (vn(p * 2600.0) - 0.5) * 0.00045 + (vn(p * 700.0) - 0.5) * 0.0005;
  float e1 = gauss(j1, thumb ? 0.0035 : 0.0042) * smoothstep(1.0, 0.45, abs(latn));
  float w1 = pow(0.5 + 0.5 * cos(6.2832 * (j1 + 0.0019 * latn * latn + wob) / 0.00118), 5.0);
  float e2 = gauss(j2, 0.0026) * smoothstep(0.95, 0.4, abs(latn));
  float w2 = pow(0.5 + 0.5 * cos(6.2832 * (j2 + 0.0012 * latn * latn + wob) / 0.00092), 5.0);
  float kw = bk * (e1 * w1 * (thumb ? 0.7 : 1.0) + e2 * w2 * 0.7);
  h -= kw * 0.00010;
  col *= 1.0 - 0.10 * kw;
  float kn = bk * (gauss(j1, 0.0058) * (thumb ? 0.6 : 1.0) + gauss(j2, 0.0036) * 0.65);
  col = mix(col, col * vec3(0.90, 0.70, 0.66), kn * 0.55);
  rough += 0.05 * kw;
  // the big knuckles of the hand, and the loose skin over them
  float mk = 0.0;
  for (int c = 0; c < 4; c++) mk = max(mk, gauss(length(p - uJ[c * 4] - vec3(0.0, 0.0095, 0.002)), 0.0078));
  float backHand = smoothstep(0.2, 0.7, n.y) * (1.0 - arm);
  col = mix(col, col * vec3(0.92, 0.75, 0.71), mk * 0.45 * backHand);
  if (!thumb && ci.k == 0) {
    float mw = pow(0.5 + 0.5 * cos(6.2832 * (ci.s + 0.0022 * latn * latn + wob) / 0.0016), 4.0) * gauss(ci.s - 0.0005, 0.0045) * smoothstep(0.2, 0.7, dF) * smoothstep(1.0, 0.5, abs(latn));
    h -= mw * 0.00006; col *= 1.0 - 0.06 * mw;
  }
  // ---- fingertips flush pink
  float tip = ci.k == 2 ? smoothstep(0.2, 1.0, ci.t) * onF : 0.0;
  col = mix(col, col * vec3(1.0, 0.80, 0.78), tip * (0.30 + 0.25 * smoothstep(0.0, -0.6, dF)));
  rough = mix(rough, 0.48, tip * 0.5);
  // ---- nails
  float nail = 0.0;
  if (ci.k == 2 && onF > 0.3) {
    float W = ci.r * (thumb ? 0.86 : 0.80), x = ci.ang * ci.r, L = ci.L;
    float xx = clamp(x / W, -1.0, 1.0);
    float y0 = L * (thumb ? 0.30 : 0.34) + W * (1.0 - sqrt(1.0 - xx * xx)) * 0.65;
    float y1 = L - 0.0009;
    float side = abs(x) - W, prox = y0 - ci.s, dist = ci.s - y1;
    float dn = max(max(side, prox), dist);
    nail = smoothstep(0.00022, -0.00022, dn);
    float free = smoothstep(y1 - 0.0019, y1 - 0.0013, ci.s);
    // the plate stands proud of the skin; the folds round its sides and base stand a little proud too
    h += 0.00032 * smoothstep(0.0, -0.0007, dn);
    float fold = gauss(max(side, prox) - 0.00055, 0.00042) * (1.0 - smoothstep(-0.002, 0.0, dist + 0.0016));
    h += 0.00016 * fold;
    float groove = gauss(dn, 0.00022) * (1.0 - free);
    occ *= 1.0 - 0.35 * groove - 0.15 * fold;
    h += nail * 0.000012 * (vn(vec3(x * 9000.0, ci.s * 420.0, float(ci.c) * 7.0)) - 0.5) * 2.0;
    vec3 bed = mix(srgb(vec3(214.0, 152.0, 140.0)), srgb(vec3(226.0, 176.0, 160.0)), vn(p * 900.0));
    float lu = smoothstep(0.0030, 0.0012, ci.s - y0) * smoothstep(W * 0.8, W * 0.35, abs(x)) * (thumb ? 1.0 : 0.55);
    bed = mix(bed, srgb(vec3(230.0, 200.0, 186.0)), lu * 0.8);
    bed = mix(bed, srgb(vec3(226.0, 214.0, 192.0)), free * 0.85);
    bed = mix(bed, srgb(vec3(196.0, 128.0, 116.0)), gauss(ci.s - (y1 - 0.0017), 0.00025) * 0.45);
    float cut = gauss(ci.s - y0 - 0.00025, 0.00028) * nail;
    bed = mix(bed, col * 1.08, cut * 0.6);
    col = mix(col * (1.0 - 0.12 * fold), bed, nail);
    rough = mix(rough, mix(0.20, 0.34, free + cut), nail);
  }
  // ---- veins on the back of the hand and up the forearm, tendons to the knuckles
  vec2 v2 = p.xz + 0.0016 * (vec2(fbm(p * 230.0), fbm(p * 230.0 + 9.0)) - 0.5);
  float vd = 1.0;
  vd = min(vd, min(min(segD(v2, vec2(-0.021, 0.080), vec2(-0.016, 0.046)), segD(v2, vec2(-0.016, 0.046), vec2(-0.010, 0.021))), min(segD(v2, vec2(-0.010, 0.021), vec2(-0.004, 0.001)), segD(v2, vec2(-0.004, 0.001), vec2(0.0005, -0.022)))));
  vd = min(vd, min(min(segD(v2, vec2(0.019, 0.085), vec2(0.016, 0.050)), segD(v2, vec2(0.016, 0.050), vec2(0.0135, 0.029))), min(segD(v2, vec2(0.0135, 0.029), vec2(0.012, 0.009)), segD(v2, vec2(0.012, 0.009), vec2(0.0115, -0.016)))));
  vd = min(vd, min(segD(v2, vec2(-0.010, 0.021), vec2(0.001, 0.027)), segD(v2, vec2(0.001, 0.027), vec2(0.0135, 0.029))));
  vd = min(vd, min(segD(v2, vec2(0.012, 0.009), vec2(0.021, -0.010)), segD(v2, vec2(0.021, -0.010), vec2(0.025, -0.027))));
  vd = min(vd, min(segD(v2, vec2(-0.004, 0.001), vec2(-0.017, -0.014)), segD(v2, vec2(-0.017, -0.014), vec2(-0.0235, -0.027))));
  vd = min(vd, min(segD(v2, vec2(0.019, 0.085), vec2(0.024, 0.16)), segD(v2, vec2(0.024, 0.16), vec2(0.020, 0.27))));
  vd = min(vd, min(segD(v2, vec2(-0.021, 0.080), vec2(-0.026, 0.15)), segD(v2, vec2(-0.026, 0.15), vec2(-0.030, 0.27))));
  float vOn = smoothstep(-0.05, 0.45, dors) * (1.0 - onF) * smoothstep(-0.040, -0.024, p.z);
  // the inside of the wrist and forearm shows a couple too
  float vd2 = min(min(segD(v2, vec2(-0.009, 0.044), vec2(-0.011, 0.11)), segD(v2, vec2(-0.011, 0.11), vec2(-0.008, 0.27))), min(segD(v2, vec2(0.010, 0.046), vec2(0.014, 0.12)), segD(v2, vec2(0.014, 0.12), vec2(0.010, 0.27))));
  float vOn2 = smoothstep(-0.1, -0.55, dors) * smoothstep(0.042, 0.06, p.z) * 0.75;
  float vw = 0.0032 + 0.0012 * vn(p * 120.0);
  float va = max(0.0, 1.0 - (vd / vw) * (vd / vw)), vb = max(0.0, 1.0 - (vd2 / vw) * (vd2 / vw));
  float vein = max(vOn * va * va, vOn2 * vb * vb) * (0.55 + 0.45 * vn(p * 160.0 + 8.0));
  h += 0.00013 * vein;
  col = mix(col, col * vec3(0.86, 0.89, 1.03), vein * 0.32);
  float td = 1.0;
  for (int c = 0; c < 4; c++) td = min(td, segD(p.xz, vec2(0.002 - float(c) * 0.0012, 0.036), uJ[c * 4].xz + vec2(0.0, 0.004)));
  float ten = max(0.0, 1.0 - (td / 0.0024) * (td / 0.0024)) * smoothstep(0.35, 0.8, n.y) * (1.0 - onF) * smoothstep(0.045, 0.028, p.z) * smoothstep(-0.046, -0.032, p.z);
  h += 0.00009 * ten;
  // ---- the fine surface: a net of tiny lines and pores; finer on palms
  vec3 c1 = vor(p * mix(950.0, 1500.0, palmar));
  float ml = 1.0 - smoothstep(0.0, 0.11, c1.y);
  vec3 c2 = vor(p * 2400.0 + 3.0);
  float pore = (1.0 - smoothstep(0.0, 0.22, c2.x)) * (1.0 - palmar * 0.6);
  h -= (ml * 0.000014 + pore * 0.000013) * (1.0 - nail);
  occ *= 1.0 - 0.06 * ml * (1.0 - nail);
  // a few freckles; fine hair on the forearm
  vec3 fr = vor(p * 260.0 + 21.0);
  float frk = smoothstep(0.30, 0.12, fr.x) * step(0.955, fr.z) * smoothstep(0.0, 0.5, dors) * (1.0 - nail);
  col = mix(col, col * vec3(0.80, 0.64, 0.54), frk * 0.45);
  float hn = vn(p * vec3(1500.0, 1500.0, 170.0) + 13.0);
  float hair = smoothstep(0.80, 0.93, hn) * arm * smoothstep(-0.3, 0.4, dors);
  col = mix(col, srgb(vec3(70.0, 48.0, 36.0)), hair * 0.22);
  rough = clamp(rough, 0.15, 0.95);
  occ = clamp(occ, 0.0, 1.0);
  return h;
}`;

// ================================================================ materials
// Skin: three's standard material with the baked pictures, plus light that wraps a
// little past the shadow line, redder than it is blue, the way it does through skin.
// The patch chains with anything else that sets onBeforeCompile later (Soak), and
// survives clone().
const SKIN_LIGHT = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
  `float wNL = dot( geometryNormal, directLight.direction );
	vec3 wrapW = vec3( 0.42, 0.20, 0.13 );
	reflectedLight.directDiffuse += clamp( ( vec3( wNL ) + wrapW ) / ( 1.0 + wrapW ), 0.0, 1.0 ) * directLight.color * BRDF_Lambert( material.diffuseColor );`);
function patchSkin(mat) {
  let other = null, otherKey = null;
  const mine = (sh, r) => { other?.(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', SKIN_LIGHT); };
  Object.defineProperty(mat, 'onBeforeCompile', { configurable: true, get: () => mine, set: f => { other = f; } });
  Object.defineProperty(mat, 'customProgramCacheKey', { configurable: true, get: () => () => 'avskin|' + (otherKey ? otherKey() : ''), set: f => { otherKey = f; } });
  mat.clone = function () { const m = THREE.MeshStandardMaterial.prototype.clone.call(this); patchSkin(m); return m; };
  mat.userData.avatarSkin = true;
  return mat;
}
let SKIN = null, ENV = null;
// a soft grey studio for the skin and metal to pick up a sheen from
function studioEnv(renderer) {
  const shared = toolMats()?.bright?.envMap;
  if (shared) return shared;
  const room = new THREE.Scene(), xr = renderer.xr.enabled;
  room.add(new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), new THREE.MeshBasicMaterial({ color: 0x787e86, side: THREE.BackSide })));
  const lamp = (w, h, x, y, z, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 0.96), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  lamp(5, 1.2, 0, 2.9, -1.5, 9); lamp(5, 1.2, 0, 2.9, 2, 7); lamp(1, 4, -4.8, 0.5, 0, 3); lamp(2.2, 2.2, 4.8, 1, -2, 4);
  renderer.xr.enabled = false;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(room, 0.03).texture;
  pm.dispose(); renderer.xr.enabled = xr;
  room.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return env;
}
export function skinMaterial(tone = 0xffffff) {
  const m = new THREE.MeshStandardMaterial({
    color: tone, map: SKIN?.map ?? null, normalMap: SKIN?.normalMap ?? null, roughnessMap: SKIN?.orm ?? null, aoMap: SKIN?.orm ?? null, aoMapIntensity: 1,
    roughness: SKIN ? 1 : 0.6, metalness: 0, envMap: ENV, envMapIntensity: 0.32,
  });
  if (!SKIN) m.color.setHex(0xd9a98a);
  return patchSkin(m);
}

// Call once at load, before entering VR (like bakeInsides): makes the hand shape and paints its pictures.
export function initAvatar(renderer) {
  RENDERER = renderer;
  if (SKIN) return;
  const t = performance.now();
  ENV = studioEnv(renderer);
  const g = handGeometry(), t1 = performance.now();
  SKIN = bake(g.left, SKIN_RECIPE, ATLAS);
  initAvatar.ms = performance.now() - t; initAvatar.geoMs = t1 - t;
}

// ================================================================ the hand
// rest-pose quaternions of the bones, built per hand from the canonical numbers
const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), AZ = new V3(0, 0, 1);
const qa = new Q(), qb = new Q(), qc = new Q();
// how each finger bends: spread when open, closing toward the thumb side in a fist
// (turns away from the thumb side, relative to the fanned-out shape the hand is built in: FINGERS' yaws.
// The open hand keeps a little of that fan so the fingers read as separate; a fist closes them right up.)
const SPREAD = [0.112, 0.0, -0.096, -0.216], CONVERGE = [0.04, 0.02, 0.01, 0.03], TILT = [0.0, 0.06, 0.13, 0.22];
const FLEX_AXIS = CHAINS.map((c, i) => {
  const ax = new V3().crossVectors(c.d[0], c.up[0]).normalize();
  return i < 4 ? ax.applyAxisAngle(c.up[0], TILT[i]) : ax;
});
const THUMB_FLEX = [0, 1, 2].map(k => new V3().crossVectors(CHAINS[4].d[k], CHAINS[4].up[k]).normalize());
// the thumb's hand bone swings across toward the index and rolls its nail up as the hand closes
const TUNE = { t0: [0.16, -0.55, -0.82], twist: 0.5, t1: 0.75, t2: 0.45, t2b: 0.30, mcp: 1.48, pip: 1.72, dip: 1.05, cup: 0.17 };
const T0_CLOSED = new Q();
function tuneThumb() { T0_CLOSED.setFromUnitVectors(CHAINS[4].d[0], new V3(...TUNE.t0).normalize()).multiply(new Q().setFromAxisAngle(CHAINS[4].d[0], TUNE.twist)); }
tuneThumb();
const T0_OPEN = new Q().setFromUnitVectors(CHAINS[4].d[0], new V3(0.66, -0.30, -0.69).normalize());

// Finger joints for a curl c (0 open .. 1 fist). Up to 0.95 the fingers close round a handle
// (the middle joint leads, the knuckle follows); the last stretch squeezes into a tight fist.
// The end joint follows the middle one at about two thirds. Each finger curls a little more
// than the one before it at the same input (the little finger most).
const CASCADE = [0.96, 1.0, 1.04, 1.09];
const REST_FLEX = [[0.02, 0.07], [0.04, 0.10], [0.07, 0.14], [0.10, 0.18]];   // open hand: a slight natural curl
const GRIP = [1.18, 1.44], FIST = [1.70, 2.05];
function fingerAngles(i, c) {
  const cc = clamp(c * CASCADE[i] + (i === 3 ? 0.02 : 0), 0, 1), [m0, p0] = REST_FLEX[i];
  let mcp, pip;
  if (cc <= 0.95) { const u = cc / 0.95; mcp = m0 + (GRIP[0] - m0) * u ** 1.25; pip = p0 + (GRIP[1] - p0) * u ** 0.85; }
  else { const v = (cc - 0.95) / 0.05; mcp = lerp(GRIP[0], FIST[0], v); pip = lerp(GRIP[1], FIST[1], v); }
  return [mcp, pip, Math.min(1.28, 0.04 + 0.66 * pip), cc];
}
// the thumb: 0 lifted (thumbs-up), ~0.5 relaxed beside the hand, 1 down: along the side of the
// index on an open hand, folded over the fingers in a fist
const thumbKey = (dir, twist, f1, f2) => ({ q: new Q().setFromUnitVectors(CHAINS[4].d[0], new V3(...dir).normalize()).multiply(new Q().setFromAxisAngle(CHAINS[4].d[0], twist)), f1, f2 });
const TH_LIFT = thumbKey([0.80, 0.10, -0.59], -0.25, -0.05, -0.18);
const TH_RELAX = thumbKey([0.66, -0.30, -0.69], 0.0, 0.15, 0.30);
const TH_ALONG = thumbKey([0.42, -0.36, -0.83], 0.25, 0.32, 0.38);
const TH_OVER = thumbKey([0.30, -0.26, -0.92], 0.35, 0.95, 0.55);
const tq1 = new Q(), tq2 = new Q();
function poseBones(bones, left, ci, cr, thumb) {
  const mirror = q => { if (!left) { q.y = -q.y; q.z = -q.z; } return q; };
  for (let i = 0; i < 4; i++) {
    const [mcp, pip, dip, cc] = fingerAngles(i, i === 0 ? ci : cr);
    const spread = lerp(SPREAD[i], CONVERGE[i], Math.min(1, cc * 1.3));
    qa.setFromAxisAngle(CHAINS[i].up[0], spread).multiply(qb.setFromAxisAngle(FLEX_AXIS[i], -mcp));
    bones[3 + i * 3].quaternion.copy(mirror(qa));
    bones[20 + i].quaternion.copy(bones[3 + i * 3].quaternion).slerp(qc.identity(), 0.5);
    bones[4 + i * 3].quaternion.copy(mirror(qa.setFromAxisAngle(FLEX_AXIS[i], -pip)));
    bones[24 + i].quaternion.copy(bones[4 + i * 3].quaternion).slerp(qc.identity(), 0.5);
    bones[5 + i * 3].quaternion.copy(mirror(qa.setFromAxisAngle(FLEX_AXIS[i], -dip)));
  }
  // the palm cups a little on the little-finger side
  bones[2].quaternion.copy(mirror(qa.setFromAxisAngle(new V3(0.08, 0, -1).normalize(), -0.17 * cr)));
  // the thumb
  const t = thumb ?? 0.5 + 0.5 * Math.max(cr, ci * 0.6);
  const fist = clamp(Math.max(cr, ci * 0.7), 0, 1) ** 1.5;
  tq1.copy(TH_ALONG.q).slerp(TH_OVER.q, fist);
  const down = { f1: lerp(TH_ALONG.f1, TH_OVER.f1, fist), f2: lerp(TH_ALONG.f2, TH_OVER.f2, fist) };
  let f1, f2;
  if (t < 0.5) { const u = t / 0.5; tq2.copy(TH_LIFT.q).slerp(TH_RELAX.q, u); f1 = lerp(TH_LIFT.f1, TH_RELAX.f1, u); f2 = lerp(TH_LIFT.f2, TH_RELAX.f2, u); }
  else { const u = (t - 0.5) / 0.5; tq2.copy(TH_RELAX.q).slerp(tq1, u); f1 = lerp(TH_RELAX.f1, down.f1, u); f2 = lerp(TH_RELAX.f2, down.f2, u); }
  bones[15].quaternion.copy(mirror(tq2));
  bones[16].quaternion.copy(mirror(qa.setFromAxisAngle(THUMB_FLEX[1], -f1)));
  bones[17].quaternion.copy(mirror(qa.setFromAxisAngle(THUMB_FLEX[2], -f2)));
  // the ball of the thumb swells as the thumb comes across, flattens as it lifts away
  const sw = 0.16 * clamp((t - 0.45) / 0.55, 0, 1) * (0.5 + 0.5 * fist) - 0.05 * clamp((0.4 - t) / 0.4, 0, 1);
  bones[19].scale.set(1 + sw, 1 + sw * 1.1, 1 + sw * 0.5);
}

// side: 'left' | 'right'
// opts: { glove: id | null, gloveColor: index into that glove's colours (or a hex), forearm: true (bare forearm
//         up to the sleeve, aimed at the elbow with setElbow; false = short stub inside a dark cuff),
//         tone: skin colour multiplier (hex), items: accessory ids to wear on this hand }
export function buildHand(side, opts = {}) {
  const left = side === 'left', s = left ? 1 : -1;
  const root = new THREE.Group(), flat = new THREE.Group();
  root.name = 'hand-' + side;
  flat.rotation.z = s * Math.PI / 2; flat.position.set(-s * 0.012, -0.03, 0.075); root.add(flat);
  const G = handGeometry(), geo = left ? G.left : G.right;
  const bones = BONE_NAMES.map(n => { const b = new THREE.Bone(); b.name = n; return b; });
  BONE_AT.forEach((at, i) => {
    const pi = BONE_PARENT[i], p = at.clone();
    if (pi >= 0) p.sub(BONE_AT[pi]);
    if (!left) p.x = -p.x;
    bones[i].position.copy(p);
    if (pi >= 0) bones[pi].add(bones[i]);
  });
  flat.add(bones[0]);
  const skel = new THREE.Skeleton(bones);
  const skin = opts.skinMat ?? skinMaterial(opts.tone ?? 0xffffff);
  const mesh = new THREE.SkinnedMesh(geo, skin);
  mesh.name = 'skin'; mesh.frustumCulled = false;
  flat.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(skel);
  const ud = root.userData;
  ud.side = side; ud.flat = flat; ud.bones = Object.fromEntries(BONE_NAMES.map((n, i) => [n, bones[i]])); ud.skeleton = skel;
  ud.skin = skin; ud.skinMesh = mesh; ud.meshes = [mesh];
  // the wrist frame: watches and bracelets go here
  const wrist = new THREE.Group(); wrist.name = 'wrist'; bones[1].add(wrist);
  if (!left) wrist.scale.x = -1;
  ud.wrist = wrist;
  // fingers: 0 open .. 1 fist; k eases toward it
  const cur = { index: 0.15, rest: 0.15, thumb: null };
  // index, rest: 0 open .. 1 fist (0.95 = round a handle). thumb: 0 lifted (thumbs-up), 1 down on the
  // controller / folded in a fist; leave it out and the thumb follows the fingers. k eases toward the target.
  ud.pose = (index, rest, k = 1, thumb) => {
    cur.index += (index - cur.index) * k; cur.rest += (rest - cur.rest) * k;
    if (thumb === undefined) cur.thumb = null;
    else cur.thumb = cur.thumb == null ? thumb : cur.thumb + (thumb - cur.thumb) * k;
    poseBones(bones, left, clamp(cur.index, 0, 1), clamp(cur.rest, 0, 1), cur.thumb == null ? undefined : clamp(cur.thumb, 0, 1));
  };
  // named poses: relaxed, point, trigger, fist, grip, thumbsup
  ud.setPose = (name, k = 1) => { const p = HAND_POSES[name]; if (p) ud.pose(p[0], p[1], k, p[2]); };
  ud.pose(0.15, 0.15);
  // aim the forearm at the elbow (a world point), or straight back (null)
  const el = new V3(), wl = new V3(0, 0, WRIST.z);
  ud.setElbow = p => {
    const fb = bones[1];
    if (!p) { fb.quaternion.identity(); fb.scale.set(1, 1, 1); bones[18].quaternion.identity(); return; }
    flat.updateWorldMatrix(true, false);
    flat.worldToLocal(el.copy(p)).sub(wl);
    const len = el.length();
    if (len < 1e-4) return;
    fb.quaternion.setFromUnitVectors(AZ, el.divideScalar(len));
    fb.scale.set(1, 1, clamp(len / FORE_LEN, 0.75, 1.6));
    bones[18].quaternion.copy(fb.quaternion).slerp(qc.identity(), 0.5);
  };
  // the wrist joint in the root frame (where the body's forearm meets the hand)
  ud.wristPoint = new V3(-s * 0.012, -0.03, 0.075 + WRIST.z);
  if (opts.forearm === false) addCuff(root, bones[1], left);
  if (opts.glove) wearGlove(root, opts.glove, opts.gloveColor);
  for (const id of opts.items ?? []) attachToHand(root, id);
  ud.attach = id => attachToHand(root, id);
  ud.detach = id => detachFromHand(root, id);
  ud.setGlove = (id, color) => wearGlove(root, id, color);
  ud.dispose = () => { for (const m of ud.meshes) if (m.material !== skin) m.material.dispose?.(); skin.dispose(); };
  return root;
}
const FORE_LEN = 0.265;   // wrist to elbow at rest
export const HAND_POSES = { relaxed: [0.28, 0.32, 0.62], point: [0, 1, 0.9], trigger: [0.75, 0.95, 0.9], fist: [1, 1, 1], grip: [0.95, 0.95, 0.95], thumbsup: [1, 1, 0], open: [0, 0, 0.45] };

// Without a body: a dark jacket cuff round the forearm (the bare arm stops inside it).
let CUFF_GEO = null;
function addCuff(root, bone, left) {
  CUFF_GEO ??= (() => {
    const rings = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12, z = WRIST.z + 0.030 + t * (FOREARM_END - WRIST.z - 0.02), [w, h, cy] = armSection(z);
      const flare = 0.0065 + 0.004 * Math.sin(t * 18) * 0.15 + (t < 0.08 ? -0.004 * (1 - t / 0.08) : 0);
      rings.push({ at: new V3(0, cy, z - WRIST.z), x: w + flare, y: h + flare, n: 2.1, side: AX, up: AY });
    }
    return loftOpen(rings, 28);
  })();
  const m = new THREE.Mesh(CUFF_GEO, new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.85, side: THREE.DoubleSide }));
  m.name = 'cuff'; if (!left) m.scale.x = -1;
  bone.add(m);
  root.userData.cuff = m;
}
// a tube through rings, open at both ends, smooth normals
function loftOpen(rings, seg) {
  const pos = [], uv = [], idx = [], R = rings.length;
  rings.forEach((r, j) => {
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / (r.n ?? 2);
      const x = Math.sign(c) * Math.abs(c) ** e * r.x, y = Math.sign(s) * Math.abs(s) ** e * r.y;
      pos.push(r.at.x + r.side.x * x + r.up.x * y, r.at.y + r.side.y * x + r.up.y * y, r.at.z + r.side.z * x + r.up.z * y);
      uv.push(i / seg, j / (R - 1));
    }
  });
  const W = seg + 1;
  for (let j = 0; j + 1 < R; j++) for (let i = 0; i < seg; i++) { const a = j * W + i; idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- glove catalogue
// colours: [name, main, second (thread / palm / trim)]. cuff: where it ends up the forearm (flat z;
// the wrist joint is at 0.05). fingerCut / thumbCut: how far along the fingers it reaches (metres
// from the knuckle joint / from the thumb's base). price: kills to unlock (a suggestion).
export const GLOVES = {
  work: { name: 'LEATHER WORK GLOVES', price: 15, thick: 0.0016, tipSlack: 0.0008, cuff: 0.086, env: 0.35,
    colors: [['Tan', 0xb48550, 0xe6d8b8], ['Brown', 0x5a3920, 0xcdb894], ['Black', 0x24211e, 0x8f897c]] },
  nitrile: { name: 'NITRILE GLOVES', price: 10, thick: 0.00045, cuff: 0.128, bead: 0.0006, env: 0.6,
    colors: [['Blue', 0x2f62d0, 0], ['Purple', 0x5b44b8, 0], ['Black', 0x18181c, 0]] },
  latex: { name: 'SURGICAL LATEX GLOVES', price: 10, thick: 0.0004, cuff: 0.155, bead: 0.0007, env: 0.7,
    colors: [['Cream', 0xeadcbc, 0], ['White', 0xefece4, 0]] },
  tactical: { name: 'TACTICAL GLOVES', price: 40, thick: 0.0018, tipSlack: 0.0006, cuff: 0.088, env: 0.3, armour: true,
    colors: [['Black', 0x1c1d1f, 0x2a2a2c], ['Coyote', 0x8a7352, 0x4a4036], ['Olive', 0x4d5337, 0x34352c]] },
  fingerless: { name: 'FINGERLESS LEATHER GLOVES', price: 20, thick: 0.0014, cuff: 0.079, fingerCut: 0.023, thumbCut: 0.062, env: 0.4,
    colors: [['Black', 0x1d1b1a, 0x555050], ['Brown', 0x56361f, 0xb09a7a]] },
  knit: { name: 'WOOL KNIT GLOVES', price: 15, thick: 0.0024, tipSlack: 0.001, cuff: 0.098, env: 0.08,
    colors: [['Charcoal', 0x3a3b3e, 0x55575c], ['Red', 0x8a2222, 0xa83434], ['Navy', 0x232d4c, 0x34406a], ['Cream', 0xd5cbb4, 0xbfb49a]] },
  rubber: { name: 'RUBBER KITCHEN GLOVES', price: 10, thick: 0.0009, tipSlack: 0.001, cuff: 0.178, flare: 0.005, bead: 0.0009, env: 0.75,
    colors: [['Yellow', 0xdcae14, 0], ['Pink', 0xe2689c, 0], ['Green', 0x3b9446, 0]] },
  welding: { name: 'WELDING GAUNTLETS', price: 35, thick: 0.0030, tipSlack: 0.0015, cuff: 0.215, flare: 0.019, env: 0.12,
    colors: [['Tan', 0xb08550, 0x6b5030], ['Blue', 0x2d4c82, 0x1d2d4a], ['Red', 0x8a2a1e, 0x4a1a12]] },
  mechanic: { name: 'MECHANIC GLOVES', price: 25, thick: 0.0013, tipSlack: 0.0005, cuff: 0.092, env: 0.35,
    colors: [['Red', 0xc0241c, 0x6c7075], ['Blue', 0x1d5cc4, 0x6c7075], ['Orange', 0xe46a16, 0x6c7075], ['Grey', 0x8a8f96, 0x45484d]] },
  wraps: { name: 'BOXING HAND WRAPS', price: 15, thick: 0.0022, cuff: 0.128, fingerCut: 0.008, thumbCut: 0.050, env: 0.05,
    colors: [['White', 0xecebe6, 0], ['Red', 0xa81c1c, 0], ['Black', 0x222224, 0]] },
};
const GLOVE_SIZE = 1024;
const gloveGeos = {}, gloveMaps = {};
function gloveColors(id, color) {
  const spec = GLOVES[id];
  if (typeof color === 'number' && color > 64) return [color, spec.colors[0][2] || color];
  const c = spec.colors[clamp(color | 0, 0, spec.colors.length - 1)];
  return [c[1], c[2] || c[1]];
}
// the glove's shape (left and right), and the hand without the part the glove hides
function gloveGeometry(id) {
  if (gloveGeos[id]) return gloveGeos[id];
  const spec = GLOVES[id], G = handGeometry(), base = G.left, P = base.attributes.position, N = base.attributes.normal, I = base.index.array, vi = G.vinfo, n = P.count;
  const cutF = spec.fingerCut ?? 9, cutT = spec.thumbCut ?? 9;
  // covered: m > 0 asks for that much margin outward, m < 0 inward
  const covered = (i, m) => {
    if (P.getZ(i) > spec.cuff + m) return false;
    if (vi.e[i] < 0.0045) return vi.s[i] < (vi.c[i] === 4 ? cutT : cutF) + m;
    return true;
  };
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const z = P.getZ(i), tip = vi.e[i] < 0.004 && vi.c[i] < 4 && vi.s[i] > CHAINS[vi.c[i]].len[0] + CHAINS[vi.c[i]].len[1] ? 1 : 0;
    const t = spec.thick + (spec.tipSlack ?? 0) * tip + (spec.flare ?? 0) * Math.pow(sstep(0.058, spec.cuff, z), 1.4) + (spec.bead ?? 0) * Math.exp(-(((z - spec.cuff + 0.0016) / 0.0016) ** 2));
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = P.array[i * 3 + k] + N.array[i * 3 + k] * t;
  }
  const gIdx = [], hIdx = [];
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    if (covered(a, 0.004) || covered(b, 0.004) || covered(c, 0.004)) gIdx.push(a, b, c);
    if (!(covered(a, -0.004) && covered(b, -0.004) && covered(c, -0.004))) hIdx.push(a, b, c);
  }
  const make = (src, posArr, idx, mirror) => {
    const g = new THREE.BufferGeometry();
    for (const name of ['normal', 'uv', 'skinIndex', 'skinWeight']) g.setAttribute(name, src.attributes[name]);
    g.setAttribute('position', posArr ? new THREE.BufferAttribute(posArr, 3) : src.attributes.position);
    const ix = Uint32Array.from(idx);
    if (mirror) for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; }
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    g.computeBoundingSphere();
    return g;
  };
  const posR = pos.slice(); for (let i = 0; i < n; i++) posR[i * 3] = -posR[i * 3];
  const out = { left: make(G.left, pos, gIdx, false), right: make(G.right, posR, gIdx, true), handLeft: make(G.left, null, hIdx, false), handRight: make(G.right, null, hIdx, true), tris: gIdx.length / 3 };
  if (spec.armour) out.armour = armourGeometry();
  return gloveGeos[id] = out;
}
function gloveTextures(id, main, second) {
  const key = id + ':' + main + ':' + second;
  if (gloveMaps[key]) return gloveMaps[key];
  if (!RENDERER) throw new Error('avatar.js: call initAvatar(renderer) before wearing gloves');
  const spec = GLOVES[id];
  return gloveMaps[key] = bake(handGeometry().left, GLOVE_RECIPES[id], GLOVE_SIZE, {
    uTint: { value: new THREE.Color(main) }, uTint2: { value: new THREE.Color(second) },
    uCuffZ: { value: spec.cuff }, uFingerCut: { value: spec.fingerCut ?? 9 }, uThumbCut: { value: spec.thumbCut ?? 9 },
  });
}
// hard knuckle guard (moulded over the four big knuckles) and plates on the first finger bones
let ARMOUR = null;
function armourGeometry() {
  if (ARMOUR) return ARMOUR;
  const parts = [];
  // a bar over the knuckles, a bump over each
  const ks = CHAINS.slice(0, 4).map(c => c.J[0].clone().add(new V3(0, 0.0128, 0.0015)));
  const path = [ks[0].clone().add(new V3(0.009, -0.003, 0.002)), ...ks, ks[3].clone().add(new V3(-0.008, -0.004, 0.003))];
  const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal'), rings = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, at = curve.getPoint(t), tan = curve.getTangent(t), up = new V3(0, 1, 0).addScaledVector(tan, -tan.y).normalize(), side = new V3().crossVectors(tan, up);
    let bump = 0; for (const k of ks) bump = Math.max(bump, Math.exp(-((at.distanceTo(k) / 0.0065) ** 2)));
    const end = Math.min(1, Math.min(t, 1 - t) / 0.06);
    rings.push({ at: at.clone().addScaledVector(up, 0.0015 * bump), x: 0.0105 * (0.7 + 0.3 * end), y: (0.0022 + 0.0018 * bump) * end + 0.0004, n: 3.2, side: side.negate(), up });
  }
  parts.push([closedLoft(rings, 20), 0]);
  // plates on the backs of the first finger bones
  CHAINS.slice(0, 4).forEach((c, i) => {
    const r = [];
    for (let j = 0; j <= 8; j++) {
      const t = 0.30 + 0.45 * j / 8, at = c.J[0].clone().addScaledVector(c.d[0], c.len[0] * t).addScaledVector(c.up[0], c.r[1] * 0.92 + 0.0018);
      const end = Math.min(1, Math.min(j, 8 - j) / 2.2);
      r.push({ at, x: c.r[1] * 0.62, y: 0.0014 * end + 0.0004, n: 3, side: chainSide(c, 0), up: c.up[0] });
    }
    parts.push([closedLoft(r, 14), 3 + i * 3]);
  });
  // merge, every vertex fully on its bone
  const geos = parts.map(([g, bone]) => { const n = g.attributes.position.count; g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4).fill(0).map((_, k) => k % 4 === 0 ? bone : 0), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, k) => k % 4 === 0 ? 1 : 0), 4)); return g; });
  const left = mergeGeos(geos), right = mirrorGeo(left);
  return ARMOUR = { left, right };
}
function closedLoft(rings, seg) {
  const g = loftOpen(rings, seg), P = g.attributes.position;
  // cap both ends with a fan
  const pos = Array.from(P.array), idx = Array.from(g.index.array), uv = Array.from(g.attributes.uv.array), W = seg + 1;
  for (const [j, flip] of [[0, true], [rings.length - 1, false]]) {
    const c = pos.length / 3; pos.push(rings[j].at.x, rings[j].at.y, rings[j].at.z); uv.push(0.5, 0.5);
    for (let i = 0; i < seg; i++) { const a = j * W + i, b = a + 1; flip ? idx.push(c, a, b) : idx.push(c, b, a); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.setIndex(idx);
  out.computeVertexNormals();
  return out;
}
function mergeGeos(list) {
  const out = new THREE.BufferGeometry(), names = Object.keys(list[0].attributes).filter(n => list.every(g => g.attributes[n]));
  for (const name of names) {
    const sz = list[0].attributes[name].itemSize, Arr = list[0].attributes[name].array.constructor;
    const arr = new Arr(list.reduce((a, g) => a + g.attributes[name].array.length, 0)); let o = 0;
    for (const g of list) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, sz));
  }
  const idx = []; let base = 0;
  for (const g of list) { const I = g.index ? g.index.array : [...Array(g.attributes.position.count).keys()]; for (const i of I) idx.push(i + base); base += g.attributes.position.count; }
  out.setIndex(idx);
  return out;
}
const armourMat = () => new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.42, metalness: 0, envMap: ENV, envMapIntensity: 0.6 });

// put a glove on a hand built by buildHand (null takes it off)
function wearGlove(root, id, color) {
  const ud = root.userData, left = ud.side === 'left';
  for (const m of ud.meshes.slice(1)) { m.removeFromParent(); m.material.dispose(); }
  ud.meshes.length = 1; ud.glove = null; ud.gloveMesh = null; ud.gloveId = null;
  const G = handGeometry();
  if (!id || !GLOVES[id]) { ud.skinMesh.geometry = left ? G.left : G.right; return; }
  const spec = GLOVES[id], geo = gloveGeometry(id), [main, second] = gloveColors(id, color), tex = gloveTextures(id, main, second);
  ud.skinMesh.geometry = left ? geo.handLeft : geo.handRight;
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map, normalMap: tex.normalMap, roughnessMap: tex.orm, aoMap: tex.orm, metalnessMap: tex.orm, roughness: 1, metalness: 1,
    envMap: ENV, envMapIntensity: spec.env, alphaTest: 0.62, side: THREE.DoubleSide,
  });
  const mesh = new THREE.SkinnedMesh(left ? geo.left : geo.right, mat);
  mesh.name = 'glove'; mesh.frustumCulled = false;
  ud.flat.add(mesh); mesh.bind(ud.skeleton, ud.skinMesh.bindMatrix);
  ud.meshes.push(mesh); ud.glove = mat; ud.gloveMesh = mesh; ud.gloveId = id;
  if (geo.armour) {
    const am = new THREE.SkinnedMesh(left ? geo.armour.left : geo.armour.right, armourMat());
    am.name = 'armour'; am.frustumCulled = false; ud.flat.add(am); am.bind(ud.skeleton, ud.skinMesh.bindMatrix);
    ud.meshes.push(am);
  }
}

export const _debug = { FIST, GRIP, TH: { TH_LIFT, TH_RELAX, TH_ALONG, TH_OVER }, thumbKey, CHAINS, handSDF, surfaceNets, simplify, prims, handGeometry, weightsAt, get SKIN() { return SKIN; } };

// ================================================================ gloves
// A glove is the hand's own surface pushed out a little (same skeleton, same pose), cut
// to shape by its picture's alpha. Each glove's look is a recipe painted on the GPU the
// first time it's worn, once per colour, shared by every hand that wears it.
const GLOVE_LIB = `
CI ci; float sT, onF, dF, dors, arm, latn; bool th;
float sTotal(CI c) { float s = c.s; if (c.k > 0) s += uL[c.c * 3]; if (c.k > 1) s += uL[c.c * 3 + 1]; return s; }
void setup(vec3 p, vec3 n) {
  ci = chainAt(p); th = ci.c == 4; sT = sTotal(ci);
  onF = 1.0 - smoothstep(0.0025, 0.008, ci.e);
  if (th && ci.k == 0) onF *= smoothstep(0.55, 1.0, ci.t);
  dF = ci.up / max(ci.dist, 1e-5); dors = mix(n.y, dF, onF); arm = smoothstep(0.056, 0.076, p.z); latn = ci.lat / ci.r;
  bool fing = ci.e < 0.0045;
  gCover = (p.z < uCuffZ && (!fing || sT < (th ? uThumbCut : uFingerCut))) ? 1.0 : 0.0;
}
// how far inside the glove's cut edge (cuff or cut finger) we are, in metres
float edgeDist(vec3 p) { float d = uCuffZ - p.z; if (ci.e < 0.0045) d = min(d, (th ? uThumbCut : uFingerCut) - sT); return d; }
float around(vec3 p) { return atan(p.x, p.y - 0.002) * 0.032; }
float stitch(float along, float across, float pitch, float w) { float ph = fract(along / pitch); return smoothstep(0.06, 0.18, ph) * smoothstep(0.78, 0.64, ph) * gauss(across, w); }
float grain(vec3 p, float sc) { vec3 c = vor(p * sc); return 1.0 - smoothstep(0.0, 0.14, c.y); }
float knuckles(vec3 p, float w) { float mk = 0.0; for (int c = 0; c < 4; c++) mk = max(mk, gauss(length(p - uJ[c * 4] - vec3(0.0, 0.0105, 0.002)), w)); return mk; }
// bunched-up material at the finger joints: uneven creases, deeper on the palm side
float folds(float pitch1, float pitch2) {
  float j1 = fromJoint(ci, 1), j2 = fromJoint(ci, 2);
  vec3 q = vec3(ci.ang * 2.5, sT * 250.0, float(ci.c) * 3.7);
  float wob = (vn(q) - 0.5) * pitch1 * 1.4, amp = 0.35 + 0.65 * vn(q * 1.7 + 5.0);
  float side = mix(0.45, 1.0, smoothstep(0.3, -0.5, dF));
  return onF * amp * side * (gauss(j1, 0.0050) * pow(0.5 + 0.5 * cos(6.2832 * (j1 + wob + 0.0025 * latn * latn) / pitch1), 3.0) + gauss(j2, 0.0032) * pow(0.5 + 0.5 * cos(6.2832 * (j2 + wob * 0.7 + 0.0015 * latn * latn) / pitch2), 3.0) * 0.8);
}
// folds across the palm, where it bends
float palmFolds(vec3 p) {
  float a = abs(p.z + 0.030 - 2.2 * p.x * p.x - 0.18 * p.x), b = abs(p.z + 0.010 + 0.25 * p.x), c = abs(p.z - 0.044 - 2.0 * p.x * p.x);
  return (gauss(a, 0.0012) + gauss(b, 0.0014) * 0.7 + gauss(c, 0.0010) * 0.6) * smoothstep(0.1, -0.4, dors) * (1.0 - onF);
}
// side seams of the fingers (a little toward the palm), x = distance from the seam
float sideSeam() { return abs(abs(ci.ang) - 1.66) * ci.r; }
`;
const W_ = s => GLOVE_LIB + s;
const GLOVE_RECIPES = {
  // cowhide work gloves: grain leather, side seams with double stitching, a palm patch, shirred wrist, hemmed cuff
  work: W_(`
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  setup(p, n); metal = 0.0; occ = vAO; float h = 0.0;
  float gr = grain(p, 1500.0), gr2 = grain(p + 3.0, 520.0);
  col = uTint * (0.86 + 0.24 * fbm(p * 150.0)) * (1.0 - 0.07 * gr);
  h -= gr * 0.000035 + gr2 * 0.00005;
  float palmP = smoothstep(0.1, -0.3, dors);
  col = mix(col, col * vec3(0.90, 0.86, 0.80), palmP * 0.45);
  float tip = ci.k == 2 ? smoothstep(0.35, 1.0, ci.t) * onF : 0.0;
  float wear = clamp(onF * (gauss(fromJoint(ci, 1), 0.006) + gauss(fromJoint(ci, 2), 0.004)) * smoothstep(0.0, 0.6, dF) * 0.7 + knuckles(p, 0.009) * 0.6 + tip * 0.8, 0.0, 1.0) * (0.55 + 0.45 * fbm(p * 300.0));
  col = mix(col, min(col * 1.35 + 0.035, vec3(1.0)), wear * 0.5);
  float dirt = smoothstep(0.55, 0.8, fbm(p * 90.0 + 4.0)) * (palmP * 0.6 + tip * 0.5);
  col *= 1.0 - 0.35 * dirt;
  float fo = folds(0.0034, 0.0029) + palmFolds(p);
  h -= fo * 0.00028; col *= 1.0 - 0.22 * fo; occ *= 1.0 - 0.35 * fo;
  // seams: finger sides (double stitched), round the thumb, the palm patch
  float sd = sideSeam();
  float seam = onF * gauss(sd, 0.0006);
  float st = onF * (stitch(sT, sd - 0.0017, 0.0032, 0.0003) + stitch(sT, sd + 0.0017, 0.0032, 0.0003));
  float pd = abs(p.z + 0.006 - 3.0 * p.x * p.x) * (1.0 - onF) * smoothstep(0.0, -0.4, dors);
  float tb = th ? abs(ci.t - 0.75) * ci.L : 1.0;
  seam += gauss(pd, 0.0006) + gauss(tb, 0.0006) * (th ? 1.0 : 0.0);
  st += (1.0 - onF) * smoothstep(0.0, -0.4, dors) * stitch(p.x, pd - 0.0016, 0.0032, 0.0003) + (th ? stitch(ci.ang * ci.r, tb - 0.0016, 0.0032, 0.0003) : 0.0);
  h -= seam * 0.00045; h += st * 0.00012;
  col *= 1.0 - 0.35 * seam; col = mix(col, uTint2, clamp(st, 0.0, 1.0) * 0.8); occ *= 1.0 - 0.3 * seam;
  // elastic gathered across the back of the wrist
  float wr = smoothstep(0.026, 0.032, p.z) * smoothstep(0.050, 0.044, p.z) * smoothstep(0.0, 0.5, dors);
  h += wr * 0.00035 * (0.5 + 0.5 * cos(p.x * 6.2832 / 0.0042 + 2.0 * vn(p * 300.0)));
  // turned-over hem at the cuff
  float ed = edgeDist(p);
  h += 0.00035 * smoothstep(0.0085, 0.0075, ed) - 0.0002 * smoothstep(0.0015, 0.0, ed);
  float hs = stitch(around(p), ed - 0.0045, 0.0032, 0.0003);
  col = mix(col, uTint2, hs * 0.8); h += hs * 0.0001;
  rough = 0.62 + 0.08 * gr - 0.15 * wear + 0.1 * dirt;
  return h;
}`),
  // thin nitrile exam gloves: satin, textured fingertips, rolled bead at the cuff
  nitrile: W_(`
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  setup(p, n); metal = 0.0; occ = vAO; float h = 0.0;
  col = uTint * (0.95 + 0.08 * fbm(p * 90.0));
  float tip = ci.k == 2 ? smoothstep(0.3, 0.8, ci.t) * onF : 0.0;
  vec3 c = vor(p * 2600.0);
  h -= tip * (1.0 - smoothstep(0.0, 0.2, c.x)) * 0.00003;
  float fo = folds(0.0026, 0.0022) * 0.7 + palmFolds(p) * 0.6;
  float wrinkle = smoothstep(0.035, 0.05, p.z) * smoothstep(0.12, 0.08, p.z) * pow(0.5 + 0.5 * cos(p.z * 6.2832 / 0.0045 + 3.0 * vn(p * 150.0)), 4.0);
  h -= (fo + wrinkle * 0.6) * 0.00016; col *= 1.0 - 0.12 * fo; occ *= 1.0 - 0.25 * fo;
  // where it's stretched thin over the knuckles it shows a little lighter
  col = mix(col, col * 1.25 + 0.02, (knuckles(p, 0.008) + onF * gauss(fromJoint(ci, 1), 0.005) * smoothstep(0.2, 0.8, dF)) * 0.3);
  float ed = edgeDist(p);
  h += 0.0004 * gauss(ed - 0.0012, 0.0011);
  rough = 0.42 + 0.08 * tip + 0.04 * vn(p * 400.0);
  return h;
}`),
  // latex surgical gloves: smoother and shinier than nitrile, a little see-through, powdery, long beaded cuff
  latex: W_(`
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  setup(p, n); metal = 0.0; occ = vAO; float h = 0.0;
  col = uTint * (0.95 + 0.07 * fbm(p * 80.0));
  // thin where it stretches, so the skin's pink shows through
  float thin = clamp(knuckles(p, 0.009) + onF * (gauss(fromJoint(ci, 1), 0.006) + (ci.k == 2 ? smoothstep(0.4, 1.0, ci.t) : 0.0)) * 0.7, 0.0, 1.0);
  col = mix(col, col * vec3(1.0, 0.86, 0.80), 0.25 + 0.3 * thin);
  float fo = folds(0.0024, 0.002) * 0.6 + palmFolds(p) * 0.5;
  h -= fo * 0.00014; occ *= 1.0 - 0.2 * fo;
  float powder = smoothstep(0.55, 0.85, fbm(p * 260.0));
  col = mix(col, vec3(0.95), powder * 0.12);
  float ed = edgeDist(p);
  h += 0.00045 * gauss(ed - 0.0013, 0.0012);
  rough = 0.30 + 0.2 * powder;
  return h;
}`),
  // tactical: ripstop fabric back, padded finger backs, synthetic suede palm, velcro wrist strap
  tactical: W_(`
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  setup(p, n); metal = 0.0; occ = vAO; float h = 0.0;
  float palmP = smoothstep(0.15, -0.35, dors);
  // ripstop: a fine weave with a heavier thread every 5 mm
  vec2 q = onF > 0.5 ? vec2(ci.ang * ci.r, sT) : p.xz;
  float weave = 0.5 + 0.25 * sin(q.x * 6.2832 / 0.0006) * sin(q.y * 6.2832 / 0.0006);
  float rip = max(gauss(fract(q.x / 0.005) - 0.5, 0.04), gauss(fract(q.y / 0.005) - 0.5, 0.04));
  col = uTint * (0.82 + 0.25 * weave + 0.30 * rip);
  h += (weave * 0.00005 + rip * 0.00009) * (1.0 - palmP);
  // synthetic suede palm: darker, matte, fine nap; reinforced patch over the thumb web
  vec3 suede = uTint2 * (0.85 + 0.2 * fbm(p * 400.0));
  float pad = palmP;
  col = mix(col, suede, pad);
  // padded ribs on the backs of the fingers
  float rib = onF * smoothstep(0.3, 0.7, dF) * (ci.k < 2 ? 1.0 : 0.0) * (th ? 0.0 : 1.0);
  float ridge = pow(abs(sin(fromJoint(ci, ci.k + 1) * 6.2832 / 0.009)), 0.4);
  h += rib * ridge * 0.0006; occ *= 1.0 - rib * (1.0 - ridge) * 0.3;
  float sd = sideSeam();
  float seam = onF * gauss(sd, 0.0006) + gauss(abs(dors + 0.1) , 0.05) * (1.0 - onF) * 0.6;
  h -= seam * 0.0003; col *= 1.0 - 0.3 * seam;
  float fo = folds(0.0034, 0.003) * (1.0 - rib) + palmFolds(p);
  h -= fo * 0.00022; occ *= 1.0 - 0.3 * fo;
  // velcro strap across the back of the wrist, with its pull tab
  float strap = smoothstep(0.040, 0.043, p.z) * smoothstep(0.066, 0.063, p.z);
  float hook = vor(p * 3000.0).y;
  col = mix(col, uTint * 0.75, strap); h += strap * (0.0006 + 0.00004 * (1.0 - smoothstep(0.0, 0.2, hook)));
  float strapEdge = gauss(p.z - 0.0415, 0.0005) + gauss(p.z - 0.0645, 0.0005);
  h -= strapEdge * 0.0003 * smoothstep(0.0, 0.3, dors);
  float ed = edgeDist(p);
  h += 0.0003 * smoothstep(0.006, 0.005, ed);
  rough = mix(0.78, 0.92, pad) - 0.06 * rip;
  return h;
}`),
  // fingerless leather (cycling/driving): perforated back, padded palm, cut finger ends with a hem, velcro strap
  fingerless: W_(`
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  setup(p, n); metal = 0.0; occ = vAO; float h = 0.0;
  float gr = grain(p, 1600.0);
  col = uTint * (0.85 + 0.25 * fbm(p * 170.0)) * (1.0 - 0.08 * gr);
  h -= gr * 0.00003;
  float palmP = smoothstep(0.1, -0.3, dors);
  // rows of air holes over the back of the hand
  vec2 g = p.xz / 0.0032; vec2 cell = fract(g + vec2(0.5 * mod(floor(g.y), 2.0), 0.0)) - 0.5;
  float hole = smoothstep(0.24, 0.17, length(cell)) * smoothstep(0.5, 0.8, dors) * (1.0 - onF) * smoothstep(-0.035, -0.025, p.z) * smoothstep(0.03, 0.02, p.z);
  col *= 1.0 - 0.75 * hole; h -= hole * 0.0005; occ *= 1.0 - 0.6 * hole;
  // gel pads in the palm
  float padA = smoothstep(0.012, 0.009, length(p.xz - vec2(-0.02, 0.008))) + smoothstep(0.011, 0.008, length(p.xz - vec2(0.02, 0.012)));
  h += padA * palmP * 0.0006; col = mix(col, col * 0.8, padA * palmP * 0.4);
  float fo = folds(0.0034, 0.003) + palmFolds(p);
  h -= fo * 0.00025; col *= 1.0 - 0.2 * fo; occ *= 1.0 - 0.3 * fo;
  float sd = sideSeam();
  float seam = onF * gauss(sd, 0.0006);
  h -= seam * 0.0004; col *= 1.0 - 0.3 * seam;
  // hems: rolled edges round each finger hole, and the cuff
  float ed = edgeDist(p);
  float hem = smoothstep(0.0045, 0.0035, ed);
  h += hem * 0.00035 - 0.00025 * gauss(ed - 0.0042, 0.0004);
  col = mix(col, col * 0.75, hem * 0.3);
  float strap = smoothstep(0.040, 0.043, p.z) * smoothstep(0.066, 0.063, p.z) * smoothstep(-0.2, 0.3, dors);
  h += strap * 0.0005; col = mix(col, col * 0.7 + uTint2 * 0.08, strap);
  rough = 0.55 + 0.1 * gr + 0.15 * palmP;
  return h;
}`),
  // wool knit: V stitches in rows, ribbed cuff, fuzzy
  knit: W_(`
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  setup(p, n); metal = 0.0; occ = vAO; float h = 0.0;
  // knit coordinates: round and along each finger, flat across the hand
  vec2 q = onF > 0.5 ? vec2(ci.ang * ci.r, sT) : vec2(p.x, p.z);
  float cuff = smoothstep(0.050, 0.056, p.z);
  vec2 k = q / vec2(0.0026, 0.0024);
  float row = floor(k.y), fx = fract(k.x) - 0.5, fy = fract(k.y);
  // each stitch is a V: two slanted loops
  float v = abs(fx) - (fy - 0.5) * 0.45;
  float loopH = (1.0 - smoothstep(0.0, 0.32, abs(v - 0.18))) * (0.6 + 0.4 * sin(fy * 3.1416));
  float ribs = 0.5 + 0.5 * cos(q.x * 6.2832 / 0.0034);
  float knit = mix(loopH, ribs, cuff);
  float fuzz = fbm(p * 2500.0);
  col = uTint * (0.75 + 0.35 * knit) * (0.92 + 0.16 * fuzz);
  col = mix(col, uTint2, smoothstep(0.75, 0.9, vn(vec3(row * 7.0, floor(k.x) * 3.0, 1.0))) * 0.12);
  h += knit * 0.0006 + fuzz * 0.00008;
  occ *= 0.7 + 0.3 * knit;
  float ed = edgeDist(p);
  h += 0.0004 * gauss(ed - 0.002, 0.0015);
  rough = 0.96;
  return h;
}`),
  // rubber kitchen gloves: glossy, a raised diamond grip on the palm and fingers, long rolled cuff
  rubber: W_(`
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  setup(p, n); metal = 0.0; occ = vAO; float h = 0.0;
  col = uTint * (0.94 + 0.08 * fbm(p * 70.0));
  float palmP = smoothstep(0.05, -0.35, dors);
  vec2 q = onF > 0.5 ? vec2(ci.ang * ci.r, sT) : p.xz;
  vec2 d = vec2(q.x + q.y, q.x - q.y) / 0.0022;
  vec2 f = abs(fract(d) - 0.5);
  float dia = smoothstep(0.38, 0.30, max(f.x, f.y)) * palmP * smoothstep(0.075, 0.06, p.z);
  h += dia * 0.00018;
  occ *= 1.0 - 0.12 * dia;
  float fo = folds(0.0036, 0.003) * 0.8 + palmFolds(p) * 0.6;
  float wr = smoothstep(0.04, 0.06, p.z) * pow(0.5 + 0.5 * cos(p.z * 6.2832 / 0.009 + 4.0 * vn(p * 60.0) + p.x * 60.0), 3.0) * 0.6;
  h -= (fo + wr) * 0.00025; occ *= 1.0 - 0.3 * fo;
  float ed = edgeDist(p);
  h += 0.0007 * gauss(ed - 0.002, 0.0018);
  // the inside of the cuff turned back shows the paler, matte lining
  col = mix(col, uTint * 0.8 + 0.12, smoothstep(0.004, 0.0, ed) * 0.6);
  rough = 0.22 + 0.25 * dia + 0.15 * smoothstep(0.004, 0.0, ed);
  return h;
}`),
  // welding gauntlets: thick split-leather suede, welted seams, big flared cuff, scorch marks
  welding: W_(`
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  setup(p, n); metal = 0.0; occ = vAO; float h = 0.0;
  float nap = fbm(p * 900.0), blot = fbm(p * 120.0 + 7.0);
  col = uTint * (0.78 + 0.34 * blot) * (0.84 + 0.32 * nap);
  h += nap * 0.00028 + fbm(p * 2600.0) * 0.00006;
  float palmP = smoothstep(0.1, -0.3, dors);
  // palm patch and thumb in a second piece, a little different in tone
  col = mix(col, col * vec3(0.95, 0.92, 0.86) * 1.05, palmP * 0.6);
  float sd = sideSeam();
  float welt = onF * gauss(sd, 0.0009);
  float cuffSeam = (1.0 - onF) * gauss(abs(p.x) - 0.031 + 0.03 * (p.z - 0.05), 0.0011) * arm;
  float pd = abs(p.z + 0.004 - 3.0 * p.x * p.x) * (1.0 - onF) * palmP;
  welt += gauss(pd, 0.0009) + cuffSeam + gauss(p.z - 0.062, 0.001) * 0.8;
  float st = onF * (stitch(sT, sd - 0.0024, 0.0045, 0.0004) + stitch(sT, sd + 0.0024, 0.0045, 0.0004));
  h += welt * 0.0007 + st * 0.00012; col = mix(col * (1.0 - 0.2 * welt), uTint2, clamp(st, 0.0, 1.0) * 0.6);
  float fo = folds(0.0045, 0.004) * 0.7 + palmFolds(p);
  float cuffFold = arm * pow(0.5 + 0.5 * cos(atan(p.x, p.y) * 7.0 + 3.0 * vn(p * 40.0)), 3.0) * 0.6;
  h -= (fo + cuffFold) * 0.0005; occ *= 1.0 - 0.35 * fo - 0.2 * cuffFold;
  // spatter burns and soot, mostly on the back and fingertips
  float burn = smoothstep(0.80, 0.90, vn(p * 150.0 + 11.0)) * smoothstep(0.45, 0.75, fbm(p * 600.0)) * smoothstep(-0.2, 0.5, dors);
  float soot = smoothstep(0.55, 0.85, fbm(p * 70.0 + 2.0)) * (0.5 + 0.5 * (ci.k == 2 ? ci.t * onF : 0.0));
  col = mix(col, vec3(0.05, 0.035, 0.025), burn * 0.7); col *= 1.0 - 0.45 * soot;
  float ed = edgeDist(p);
  h += 0.0004 * smoothstep(0.009, 0.007, ed);
  col = mix(col, uTint2 * 0.6, smoothstep(0.009, 0.0075, ed) * 0.3);
  rough = 0.92 - 0.1 * burn;
  return h;
}`),
  // mechanic gloves: grey synthetic palm with reinforcement, black stretch back with coloured panels, TPR knuckle strip, velcro
  mechanic: W_(`
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  setup(p, n); metal = 0.0; occ = vAO; float h = 0.0;
  float palmP = smoothstep(0.12, -0.3, dors);
  // stretch fabric back: black, a fine knit
  vec2 q = onF > 0.5 ? vec2(ci.ang * ci.r, sT) : p.xz;
  float kn = 0.5 + 0.5 * sin(q.x * 6.2832 / 0.0008) * sin(q.y * 6.2832 / 0.0011);
  vec3 back = vec3(0.025, 0.026, 0.028) * (0.85 + 0.3 * kn);
  // coloured panels: down the backs of the fingers and a swoosh across the back of the hand
  float fp = smoothstep(0.75, 0.85, onF) * smoothstep(0.66, 0.70, dF) * smoothstep(0.56, 0.52, abs(latn)) * (th ? 0.0 : 1.0) * smoothstep(0.004, 0.006, sT);
  float sw = (1.0 - onF) * smoothstep(0.4, 0.7, dors) * smoothstep(0.0032, 0.0027, abs(p.z - 0.018 + 0.35 * p.x));
  back = mix(back, uTint * (0.9 + 0.15 * kn), clamp(fp + sw, 0.0, 1.0));
  // synthetic leather palm, grey, with a darker reinforced patch on the thumb and index
  vec3 palm = uTint2 * (0.85 + 0.2 * fbm(p * 300.0)) * (1.0 - 0.06 * grain(p, 1700.0));
  float reinf = palmP * (th ? 1.0 : 0.0) + palmP * smoothstep(0.012, 0.004, length(p.xz - vec2(0.03, -0.02)));
  palm = mix(palm, palm * 0.55, clamp(reinf, 0.0, 1.0));
  col = mix(back, palm, palmP);
  // rubbery knuckle strip
  float ks = (1.0 - onF * 0.5) * smoothstep(0.35, 0.7, dors) * smoothstep(0.009, 0.006, abs(p.z + 0.040 + 1.2 * p.x * p.x));
  col = mix(col, vec3(0.03), ks); h += ks * 0.0012;
  float sd = sideSeam();
  float seam = onF * gauss(sd, 0.0005) + gauss(abs(palmP - 0.5), 0.12) * 0.5;
  float edgeP = onF * gauss(abs(abs(latn) - 0.62), 0.05) * smoothstep(0.4, 0.75, dF) * (th ? 0.0 : 1.0);
  h -= (seam + edgeP * 0.5) * 0.0003; col *= 1.0 - 0.3 * seam;
  float fo = folds(0.003, 0.0026) + palmFolds(p);
  h -= fo * 0.00022; occ *= 1.0 - 0.3 * fo;
  float strap = smoothstep(0.040, 0.043, p.z) * smoothstep(0.068, 0.065, p.z) * smoothstep(-0.2, 0.3, dors);
  col = mix(col, mix(vec3(0.03), uTint, gauss(p.z - 0.0425, 0.0008) + gauss(p.z - 0.0655, 0.0008)), strap); h += strap * 0.0006;
  float ed = edgeDist(p);
  h += 0.0003 * smoothstep(0.006, 0.005, ed);
  rough = mix(mix(0.75, 0.6, clamp(fp + sw, 0.0, 1.0)), 0.7, palmP) - 0.25 * ks;
  return h;
}`),
  // boxing hand wraps: cotton strips wound round the wrist, across the back, round the knuckles and between the fingers
  wraps: W_(`
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  setup(p, n); metal = 0.0; occ = vAO; float h = 0.0;
  // which way the strip runs here: round the wrist, diagonal across the back, round the knuckles
  float ang = atan(p.x, p.y);
  float t;
  if (p.z > 0.035) t = p.z * 1.0 + ang * 0.004;
  else if (p.z < -0.022) t = p.z * 1.0 - ang * 0.003;
  else t = (p.z + (dors > 0.0 ? 1.0 : -1.0) * p.x * 0.9) * 0.75;
  float band = fract(t / 0.011 + 0.15 * vn(p * 80.0));
  float edge = smoothstep(0.0, 0.06, band) * smoothstep(1.0, 0.9, band);
  float weave = 0.5 + 0.5 * sin(p.x * 6.2832 / 0.0005) * sin(p.z * 6.2832 / 0.0005);
  col = uTint * (0.82 + 0.12 * weave + 0.1 * fbm(p * 200.0)) * (0.8 + 0.2 * edge);
  h += band * 0.00045 + weave * 0.00002;
  occ *= 0.75 + 0.25 * edge;
  // wrinkles across the strips
  h -= pow(0.5 + 0.5 * cos(t * 6.2832 / 0.0024 + 6.0 * vn(p * 150.0)), 6.0) * 0.00015;
  // velcro patch at the end of the wrap, on the inside of the wrist
  float vel = smoothstep(0.012, 0.010, length(p.xz - vec2(0.0, 0.085))) * smoothstep(0.0, -0.4, dors);
  col = mix(col, uTint * 0.7, vel); h += vel * 0.0003;
  float ed = edgeDist(p);
  h += 0.0003 * smoothstep(0.004, 0.0, ed);
  rough = 0.95;
  return h;
}`),
};

// ================================================================ accessories
// Every accessory is built in its slot's frame (see the top of this file):
//   head / eyes / face / ears: head frame (centre of the head, +Y up, -Z where the face looks;
//     built for a round head of radius 0.115, pass { headR } to fit another size)
//   neck: neck frame (body.neckFrame: base of the neck at collar height, -Z forward)
//   wrist: a hand's wrist frame (hand.userData.wrist)
//   finger: placed on a finger bone by hand.userData.attach (its `finger` says which)
export const ACCESSORIES = {
  cap: { name: 'BASEBALL CAP', slot: 'head', price: 20 },
  beanie: { name: 'BEANIE', slot: 'head', price: 15 },
  bucket: { name: 'BUCKET HAT', slot: 'head', price: 20 },
  cowboy: { name: 'COWBOY HAT', slot: 'head', price: 45 },
  readers: { name: 'READING GLASSES', slot: 'eyes', price: 10 },
  round: { name: 'ROUND GLASSES', slot: 'eyes', price: 15 },
  aviators: { name: 'AVIATOR SUNGLASSES', slot: 'eyes', price: 30 },
  wayfarers: { name: 'WAYFARER SUNGLASSES', slot: 'eyes', price: 25 },
  goggles: { name: 'SAFETY GOGGLES', slot: 'eyes', price: 15 },
  eyepatch: { name: 'EYE PATCH', slot: 'eyes', price: 20 },
  mask: { name: 'SURGICAL MASK', slot: 'face', price: 10 },
  gasmask: { name: 'GAS MASK', slot: 'face', price: 60 },
  bandana: { name: 'BANDANA', slot: 'face', price: 15 },
  studs: { name: 'STUD EARRINGS', slot: 'ears', price: 25 },
  hoops: { name: 'HOOP EARRINGS', slot: 'ears', price: 25 },
  goldchain: { name: 'GOLD CHAIN', slot: 'neck', price: 50 },
  silverchain: { name: 'SILVER CHAIN', slot: 'neck', price: 35 },
  dogtags: { name: 'DOG TAGS', slot: 'neck', price: 30 },
  pendant: { name: 'MEDALLION', slot: 'neck', price: 40 },
  headphones: { name: 'HEADPHONES', slot: 'neck', price: 35 },
  bowtie: { name: 'BOW TIE', slot: 'neck', price: 20 },
  steelwatch: { name: 'STEEL WATCH', slot: 'wrist', price: 45 },
  goldwatch: { name: 'GOLD WATCH', slot: 'wrist', price: 80 },
  digitalwatch: { name: 'DIGITAL WATCH', slot: 'wrist', price: 25 },
  beads: { name: 'BEAD BRACELET', slot: 'wrist', price: 15, hand: 'right' },
  bangle: { name: 'GOLD BANGLE', slot: 'wrist', price: 35, hand: 'right' },
  goldring: { name: 'GOLD RING', slot: 'finger', price: 40, finger: 'ring' },
  signet: { name: 'SIGNET RING', slot: 'finger', price: 35, finger: 'little', hand: 'right' },
};
export const SLOTS = ['head', 'eyes', 'face', 'ears', 'neck', 'wrist', 'finger'];

// ---------------------------------------------------------------- little pictures for them (canvas, once each)
function canvasTex(w, h, draw, srgb = true, wrap = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
let arnd = 1; const ar = () => (arnd = arnd * 16807 % 2147483647) / 2147483647;
const TEX = {};
const tex = (name, make) => TEX[name] ??= make();
// cotton twill / canvas: fine diagonal weave (as a bump), with stitched seam lines drawn by the caller
const twill = () => tex('twill', () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  for (let i = -h; i < w; i += 3) { g.strokeStyle = `rgba(255,255,255,${0.18 + ar() * 0.1})`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); }
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${ar() < 0.5 ? 0 : 255},${ar() < 0.5 ? 0 : 255},${ar() < 0.5 ? 0 : 255},0.06)`; g.fillRect(ar() * w, ar() * h, 2, 2); }
}, false, true));
const knitTex = () => tex('knit', () => canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#404040'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 8) for (let y = 0; y < h; y += 8) {
    for (const s of [-1, 1]) { const q = g.createLinearGradient(x + 4, y, x + 4 + s * 4, y + 8); q.addColorStop(0, '#d0d0d0'); q.addColorStop(1, '#606060'); g.fillStyle = q; g.beginPath(); g.ellipse(x + 4 + s * 1.8, y + 4, 1.9, 4.2, s * 0.45, 0, 7); g.fill(); }
  }
}, false, true));
const nap = () => tex('nap', () => canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4000; i++) { const k = 90 + ar() * 80 | 0; g.fillStyle = `rgba(${k},${k},${k},0.4)`; g.fillRect(ar() * w, ar() * h, 1, 1 + ar() * 2); }
}, false, true));
// a red paisley-ish bandana print
const bandanaTex = () => tex('bandana', () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#9e1414'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#f2ede2'; g.fillStyle = '#f2ede2';
  for (let i = 0; i < 60; i++) {
    const x = ar() * w, y = ar() * h, s = 10 + ar() * 16, a = ar() * 6.28;
    g.save(); g.translate(x, y); g.rotate(a); g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -s); g.bezierCurveTo(s * 0.9, -s * 0.6, s * 0.8, s * 0.6, 0, s * 0.7); g.bezierCurveTo(-s * 0.6, s * 0.4, -s * 0.4, -s * 0.3, s * 0.15, -s * 0.2); g.stroke();
    g.beginPath(); g.arc(s * 0.2, s * 0.15, s * 0.18, 0, 7); g.fill();
    for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(Math.cos(k) * s * 1.2, Math.sin(k) * s * 1.2, 1.6, 0, 7); g.fill(); }
    g.restore();
  }
  g.fillStyle = '#111'; for (let i = 0; i < 160; i++) { g.beginPath(); g.arc(ar() * w, ar() * h, 1.5 + ar() * 2, 0, 7); g.fill(); }
  g.lineWidth = 10; g.strokeStyle = '#f2ede2'; g.strokeRect(22, 22, w - 44, h - 44); g.lineWidth = 3; g.strokeRect(40, 40, w - 80, h - 80);
}));
const tortoiseTex = () => tex('tortoise', () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#3a1d0c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 140; i++) { const x = ar() * w, y = ar() * h, r = 4 + ar() * 22, q = g.createRadialGradient(x, y, 0, x, y, r); const c = ar() < 0.5 ? '160,92,30' : '15,6,2'; q.addColorStop(0, `rgba(${c},0.7)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
}, true, true));
// a watch dial: style 'steel' (black, baton markers), 'gold' (champagne, roman numerals)
function dialTex(style) {
  return tex('dial-' + style, () => canvasTex(256, 256, (g, w, h) => {
    const c = w / 2, gold = style === 'gold';
    const q = g.createRadialGradient(c - 30, c - 40, 10, c, c, c); q.addColorStop(0, gold ? '#efe2bd' : '#2a2d31'); q.addColorStop(1, gold ? '#c9b07a' : '#0d0e10');
    g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.strokeStyle = gold ? '#4a3a20' : '#d8dadc'; g.fillStyle = g.strokeStyle;
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, r0 = c * (i % 5 ? 0.9 : 0.78), r1 = c * 0.95; g.lineWidth = i % 5 ? 1.2 : 5; g.beginPath(); g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0); g.lineTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1); g.stroke(); }
    if (gold) { g.font = 'bold 26px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; ['XII', 'III', 'VI', 'IX'].forEach((t, i) => { const a = i / 4 * Math.PI * 2; g.fillText(t, c + Math.sin(a) * c * 0.6, c - Math.cos(a) * c * 0.6); }); }
    else { g.fillStyle = '#e8e6d8'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.arc(c + Math.sin(a) * c * 0.7, c - Math.cos(a) * c * 0.7, 4, 0, 7); g.fill(); } }
    // date window at 3
    g.fillStyle = '#f4f2ea'; g.fillRect(c + c * 0.52, c - 11, 26, 22); g.fillStyle = '#111'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('14', c + c * 0.52 + 13, c + 1);
    // hands at ten past ten
    const hand = (a, len, wd, col) => { g.save(); g.translate(c, c); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(-wd, 12); g.lineTo(wd, 12); g.lineTo(wd * 0.5, -len); g.lineTo(-wd * 0.5, -len); g.fill(); g.restore(); };
    const hc = gold ? '#2a2218' : '#e8e8ea';
    hand(-Math.PI * 2 * (50 / 60) + 0.0, c * 0.55, 6, hc); hand(Math.PI * 2 * (10 / 60), c * 0.82, 4, hc); hand(Math.PI * 0.9, c * 0.88, 1.2, gold ? '#8a2a1a' : '#d63a2a');
    g.fillStyle = hc; g.beginPath(); g.arc(c, c, 7, 0, 7); g.fill();
  }));
}
const lcdTex = () => tex('lcd', () => canvasTex(256, 192, (g, w, h) => {
  g.fillStyle = '#9fa58c'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(20,24,14,0.92)'; g.font = 'bold 92px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('12:45', w / 2, h * 0.58);
  g.font = 'bold 30px monospace'; g.fillText('TU 14', w * 0.3, h * 0.17); g.fillText('38', w * 0.82, h * 0.17);
  g.fillStyle = 'rgba(20,24,14,0.12)'; g.font = 'bold 92px monospace'; g.fillText('88:88', w / 2, h * 0.58);
}));
const tagTex = () => tex('tag', () => canvasTex(256, 160, (g, w, h) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#9a9a9a'; g.font = 'bold 26px monospace'; g.textAlign = 'left';
  ['RUFF  DOGS', '0451-7731-9', 'A POS', 'NO PREF'].forEach((t, i) => { g.fillStyle = '#5c5c5c'; g.fillText(t, 26, 40 + i * 30); g.fillStyle = '#b4b4b4'; g.fillText(t, 25, 38 + i * 30); });
}, false));
const crestTex = () => tex('crest', () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  const c = w / 2; g.lineWidth = 6; g.strokeStyle = '#c8c8c8'; g.beginPath(); g.arc(c, c, c * 0.86, 0, 7); g.stroke();
  // a compass star in relief
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, L = i % 2 ? c * 0.45 : c * 0.75; g.fillStyle = i % 2 ? '#a0a0a0' : '#e0e0e0'; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(a - 0.25) * c * 0.16, c - Math.cos(a - 0.25) * c * 0.16); g.lineTo(c + Math.sin(a) * L, c - Math.cos(a) * L); g.lineTo(c + Math.sin(a + 0.25) * c * 0.16, c - Math.cos(a + 0.25) * c * 0.16); g.fill(); }
  g.fillStyle = '#d0d0d0'; g.beginPath(); g.arc(c, c, 10, 0, 7); g.fill();
}, false));

// ---------------------------------------------------------------- materials
const AMAT = {};
const amat = (name, make) => AMAT[name] ??= make();
const std = o => new THREE.MeshStandardMaterial({ envMap: ENV, ...o });
const MAT = {
  gold: () => amat('gold', () => std({ color: 0xf3c86e, metalness: 1, roughness: 0.2, envMapIntensity: 1.2 })),
  silver: () => amat('silver', () => std({ color: 0xe9eaec, metalness: 1, roughness: 0.18, envMapIntensity: 1.2 })),
  steel: () => amat('steel', () => std({ color: 0xc6c9cd, metalness: 1, roughness: 0.32, envMapIntensity: 1.1 })),
  brushed: () => amat('brushed', () => std({ color: 0xbfc3c8, metalness: 1, roughness: 0.42, envMapIntensity: 1.0 })),
  gunmetal: () => amat('gunmetal', () => std({ color: 0x55585e, metalness: 1, roughness: 0.35 })),
  black: () => amat('black', () => std({ color: 0x111214, roughness: 0.4, metalness: 0, envMapIntensity: 0.7 })),
  acetate: () => amat('acetate', () => std({ color: 0x0b0b0c, roughness: 0.12, metalness: 0, envMapIntensity: 1.0 })),
  tortoise: () => amat('tortoise', () => std({ map: tortoiseTex(), roughness: 0.12, metalness: 0, envMapIntensity: 1.0 })),
  rubber: () => amat('rubber', () => std({ color: 0x1c1d1e, roughness: 0.62, metalness: 0, envMapIntensity: 0.4 })),
  lensClear: () => amat('lensClear', () => std({ color: 0xffffff, transparent: true, opacity: 0.14, roughness: 0.03, metalness: 0, envMapIntensity: 1.4, depthWrite: false })),
  lensDark: () => amat('lensDark', () => std({ color: 0x0d120f, transparent: true, opacity: 0.88, roughness: 0.04, metalness: 0.2, envMapIntensity: 1.3, depthWrite: false })),
  lensAviator: () => amat('lensAviator', () => std({ color: 0x2a2416, transparent: true, opacity: 0.82, roughness: 0.03, metalness: 0.35, envMapIntensity: 1.5, depthWrite: false })),
  shield: () => amat('shield', () => std({ color: 0xe8f0f0, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0, envMapIntensity: 1.4, depthWrite: false, side: THREE.DoubleSide })),
  crystal: () => amat('crystal', () => std({ color: 0xffffff, transparent: true, opacity: 0.1, roughness: 0.0, metalness: 0, envMapIntensity: 1.6, depthWrite: false })),
  gem: () => amat('gem', () => std({ color: 0xffffff, roughness: 0.0, metalness: 0.6, envMapIntensity: 2.5 })),
  leather: () => amat('leather', () => std({ color: 0x4a2c18, roughness: 0.55, bumpMap: nap(), bumpScale: 0.4, envMapIntensity: 0.5 })),
  blackLeather: () => amat('blackLeather', () => std({ color: 0x141312, roughness: 0.5, bumpMap: nap(), bumpScale: 0.4, envMapIntensity: 0.5 })),
  cord: () => amat('cord', () => std({ color: 0x111111, roughness: 0.7 })),
  satin: () => amat('satin', () => std({ color: 0x6a0d12, roughness: 0.32, envMapIntensity: 0.8, side: THREE.DoubleSide })),
  wood: () => amat('wood', () => std({ color: 0x5b3a22, roughness: 0.45, bumpMap: nap(), bumpScale: 0.2, envMapIntensity: 0.5 })),
  onyx: () => amat('onyx', () => std({ color: 0x0c0c0e, roughness: 0.12, envMapIntensity: 1.2 })),
  resin: () => amat('resin', () => std({ color: 0x161718, roughness: 0.5, envMapIntensity: 0.5 })),
  lcd: () => amat('lcd', () => std({ map: lcdTex(), roughness: 0.2, envMapIntensity: 0.4, emissive: 0x111111 })),
  cushion: () => amat('cushion', () => std({ color: 0x1a1a1b, roughness: 0.38, bumpMap: nap(), bumpScale: 0.3, envMapIntensity: 0.5 })),
  maskBlue: () => amat('maskBlue', () => std({ color: 0x9fc6e4, roughness: 0.92, bumpMap: nap(), bumpScale: 0.6, envMapIntensity: 0.15, side: THREE.DoubleSide })),
  elastic: () => amat('elastic', () => std({ color: 0xf2f2f0, roughness: 0.9 })),
  gasRubber: () => amat('gasRubber', () => std({ color: 0x2c3128, roughness: 0.55, bumpMap: nap(), bumpScale: 0.25, envMapIntensity: 0.5, side: THREE.DoubleSide })),
  olive: () => amat('olive', () => std({ color: 0x4a5136, roughness: 0.55, metalness: 0.2, envMapIntensity: 0.6 })),
  strap: () => amat('strap', () => std({ color: 0x2a2a26, roughness: 0.8, bumpMap: twill(), bumpScale: 0.5 })),
  cap: () => amat('cap', () => { const t = twill().clone(); t.needsUpdate = true; t.repeat.set(8, 4); return std({ color: 0x1c2a48, roughness: 0.9, bumpMap: t, bumpScale: 0.6, envMapIntensity: 0.2, side: THREE.DoubleSide }); }),
  beanie: () => amat('beanie', () => { const t = knitTex().clone(); t.needsUpdate = true; t.repeat.set(40, 9); return std({ color: 0xb05a1e, map: t, roughness: 1, bumpMap: t, bumpScale: 1.5, envMapIntensity: 0.1, side: THREE.DoubleSide }); }),
  bucket: () => amat('bucket', () => { const t = twill().clone(); t.needsUpdate = true; t.repeat.set(10, 5); return std({ color: 0xa89a76, roughness: 0.92, bumpMap: t, bumpScale: 0.6, envMapIntensity: 0.2, side: THREE.DoubleSide }); }),
  felt: () => amat('felt', () => { const t = nap().clone(); t.needsUpdate = true; t.repeat.set(6, 6); return std({ color: 0x5a3c26, roughness: 0.95, bumpMap: t, bumpScale: 0.5, envMapIntensity: 0.15, side: THREE.DoubleSide }); }),
  band: () => amat('band', () => std({ color: 0x1a1210, roughness: 0.6 })),
  bandana: () => amat('bandana', () => std({ map: bandanaTex(), roughness: 0.85, envMapIntensity: 0.15, side: THREE.DoubleSide })),
  tag: () => amat('tag', () => std({ color: 0xd4d6d9, metalness: 1, roughness: 0.3, bumpMap: tagTex(), bumpScale: 1.2 })),
  medal: () => amat('medal', () => std({ color: 0xf0c468, metalness: 1, roughness: 0.25, bumpMap: crestTex(), bumpScale: 2.0 })),
  signet: () => amat('signet', () => std({ color: 0xe4e5e8, metalness: 1, roughness: 0.22, bumpMap: crestTex(), bumpScale: 1.5 })),
  dialSteel: () => amat('dialSteel', () => std({ map: dialTex('steel'), roughness: 0.35, metalness: 0.2 })),
  dialGold: () => amat('dialGold', () => std({ map: dialTex('gold'), roughness: 0.3, metalness: 0.3 })),
};

// ---------------------------------------------------------------- geometry helpers
const v3 = (x, y, z) => new V3(x, y, z);
const lathe = (pts, seg = 32, phi0 = 0, phiLen = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, phi0, phiLen);
const tubeThrough = (pts, r, seg = 64, radial = 8, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), seg, r, radial, closed);
const mesh = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); if (name) m.name = name; return m; };
const put = (m, o) => { if (o.position) m.position.copy(o.position); if (o.rotation) m.rotation.copy(o.rotation); return m; };
// a ring of points round an ellipse in the x/y plane at z
const ellipsePts = (rx, ry, cy, z, n = 24) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return v3(Math.cos(a) * rx, cy + Math.sin(a) * ry, z); });
// a flat 2D outline -> points
const ovalPts = (cx, cy, rx, ry, n = 40, sq = 2.6) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return new THREE.Vector2(cx + Math.sign(c) * Math.abs(c) ** (2 / sq) * rx, cy + Math.sign(s) * Math.abs(s) ** (2 / sq) * ry); });
// bend a flat (x, y) piece round the face: z follows a sphere of radius R about the head centre, pushed out by off
function wrapToHead(geo, R, off, bendY = 1) {
  const P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z0 = P.getZ(i), r = R + off;
    const h = Math.sqrt(Math.max(1e-6, r * r - x * x - (y * bendY) ** 2));
    P.setZ(i, -h + z0);
  }
  geo.computeVertexNormals();
  return geo;
}

// points on the head's surface (radius r) from direction a, round through b, to c
function headArc(r, a, b, c, n = 24) {
  const A = a.clone().normalize(), B = b.clone().normalize(), C = c.clone().normalize(), out = [], q = new V3();
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = t < 0.5 ? t * 2 : (t - 0.5) * 2, from = t < 0.5 ? A : B, to = t < 0.5 ? B : C;
    const ang = from.angleTo(to), s0 = Math.sin((1 - u) * ang) / Math.sin(ang), s1 = Math.sin(u * ang) / Math.sin(ang);
    q.copy(from).multiplyScalar(s0).addScaledVector(to, s1).normalize().multiplyScalar(r);
    if (i === 0 || t !== 0.5 || out.length === 0) out.push(q.clone());
  }
  return out;
}

// --- head: hats
// hats are built round a rim at y = 0.035 that hugs the head, then tilted up at the front
const hatRim = R => Math.sqrt(R * R - 0.035 * 0.035) + 0.0045;
function seatHat(g, tilt = 0.26) { g.rotation.x = tilt; g.position.set(0, 0.004, 0.006); return g; }
function buildCap(R) {
  const g = new THREE.Group(), Rr = hatRim(R);
  const crown = lathe([[Rr * 1.0, 0.026], [Rr * 1.005, 0.045], [Rr * 0.97, 0.068], [Rr * 0.86, 0.092], [Rr * 0.66, 0.112], [Rr * 0.38, 0.124], [0.0001, 0.128]], 30);
  g.add(mesh(crown, MAT.cap(), 'crown'));
  // seams: six thin raised lines from the rim to the button
  const seams = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, pts = [];
    for (let k = 0; k <= 8; k++) { const t = k / 8, y = 0.03 + t * 0.098, rr = Math.sqrt(Math.max(0, 1 - ((y - 0.03) / 0.1) ** 2.2)) * Rr * 1.003 + 0.0006; pts.push(v3(Math.sin(a) * rr, y, Math.cos(a) * rr)); }
    seams.push(tubeThrough(pts, 0.0007, 10, 3));
  }
  g.add(mesh(mergeGeos(seams.map(x => x.deleteAttribute('uv') && x)), MAT.cap(), 'seams'));
  g.add(put(mesh(new THREE.SphereGeometry(0.0062, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), MAT.cap(), 'button'), { position: v3(0, 0.126, 0) }));
  // eyelets
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * Math.PI * 2; const e = mesh(new THREE.TorusGeometry(0.0022, 0.0007, 3, 8), MAT.black()); e.position.set(Math.sin(a) * Rr * 0.62, 0.108, Math.cos(a) * Rr * 0.62); e.lookAt(e.position.clone().multiplyScalar(2)); g.add(e); }
  // the brim: a curved visor out the front
  const NX = 16, NZ = 7, pos = [], idx = [], uv = [];
  const brimAt = (u, v, top) => {
    const x = (u - 0.5) * 2 * 0.088, front = Math.sqrt(Math.max(0, 1 - (x / 0.092) ** 2)) * 0.074;
    const zIn = -Math.sqrt(Math.max(0, Rr * Rr - x * x)) + 0.002, z = zIn - v * front;
    const y = 0.028 - 0.25 * x * x * 6 - v * 0.010 - v * v * 0.004 + (top ? 0.0022 : 0);
    return [x, y, z];
  };
  for (const top of [true, false]) for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { pos.push(...brimAt(i / NX, j / NZ, top)); uv.push(i / NX, j / NZ); }
  const W = NX + 1, half = W * (NZ + 1);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); const b = half + a; idx.push(b, b + 1, b + W, b + 1, b + W + 1, b + W); }
  for (let i = 0; i < NX; i++) { const a = NZ * W + i, b = half + a; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const brim = new THREE.BufferGeometry(); brim.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); brim.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); brim.setIndex(idx); brim.computeVertexNormals();
  g.add(mesh(brim, MAT.cap(), 'brim'));
  // rows of stitching on the brim
  const st = [];
  for (let r = 1; r <= 4; r++) { const pts = []; for (let i = 0; i <= 14; i++) { const p = brimAt(0.06 + 0.88 * i / 14, r / 5.2, true); pts.push(v3(p[0], p[1] + 0.0004, p[2])); } st.push(tubeThrough(pts, 0.00035, 18, 3)); }
  g.add(mesh(mergeGeos(st.map(x => x.deleteAttribute('uv') && x)), amat('thread', () => std({ color: 0x3a4660, roughness: 0.8 })), 'stitches'));
  return seatHat(g, 0.24);
}
function buildBeanie(R) {
  const g = new THREE.Group(), Rr = R + 0.007;
  const prof = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16, y = 0.004 + t * (R + 0.030), r = Rr * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (y - 0.03) / (R + 0.004)), 2.4))) + 0.002 * (1 - t); prof.push([Math.max(0.0005, r), y]); }
  const body = lathe(prof, 40); g.add(mesh(body, MAT.beanie(), 'body'));
  // folded-up cuff
  const cuff = lathe([[Rr + 0.0035, 0.002], [Rr + 0.0062, 0.006], [Rr + 0.0066, 0.030], [Rr + 0.0060, 0.046], [Rr + 0.002, 0.050]], 40);
  g.add(mesh(cuff, MAT.beanie(), 'cuff'));
  g.rotation.x = 0.2; g.position.set(0, 0.004, 0.004);
  return g;
}
function buildBucket(R) {
  const g = new THREE.Group(), Rr = hatRim(R);
  const crown = lathe([[Rr * 0.99, 0.030], [Rr * 0.97, 0.070], [Rr * 0.92, 0.104], [Rr * 0.80, 0.122], [Rr * 0.4, 0.128], [0.0001, 0.129]], 36);
  const brim = lathe([[Rr * 0.99, 0.030], [Rr + 0.020, 0.022], [Rr + 0.040, 0.008], [Rr + 0.054, -0.004], [Rr + 0.056, -0.0055]], 36);
  g.add(mesh(crown, MAT.bucket(), 'crown'), mesh(brim, MAT.bucket(), 'brim'));
  const st = [];
  for (let r = 0; r < 3; r++) { const t = (r + 0.5) / 3, rr = Rr + 0.004 + t * 0.048, y = 0.028 - t * 0.032 + 0.0012; st.push(new THREE.TorusGeometry(rr, 0.0004, 3, 48).rotateX(Math.PI / 2).translate(0, y, 0)); }
  st.push(new THREE.TorusGeometry(Rr * 0.99 + 0.0008, 0.0006, 3, 48).rotateX(Math.PI / 2).translate(0, 0.036, 0));
  g.add(mesh(mergeGeos(st.map(x => x.deleteAttribute('uv') && x)), amat('thread2', () => std({ color: 0x8a7e60, roughness: 0.8 })), 'stitches'));
  return seatHat(g, 0.24);
}
function buildCowboy(R) {
  const g = new THREE.Group(), Rr = hatRim(R);
  // crown with a crease down the middle and pinches at the front
  const crown = lathe([[Rr * 0.98, 0.034], [Rr * 0.975, 0.06], [Rr * 0.96, 0.09], [Rr * 0.93, 0.115], [Rr * 0.88, 0.135], [Rr * 0.80, 0.147], [Rr * 0.62, 0.153], [Rr * 0.32, 0.156], [0.0001, 0.157]], 48, 0, Math.PI * 2);
  const P = crown.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const top = sstep(0.09, 0.157, y);
    y -= 0.024 * Math.exp(-((x / 0.032) ** 2)) * top;                     // the crease down the middle
    if (z < 0) x *= 1 - 0.22 * top * sstep(0.0, 0.8, -z / Rr);            // pinched at the front
    z *= 1.08; P.setXYZ(i, x, y, z);
  }
  crown.computeVertexNormals();
  g.add(mesh(crown, MAT.felt(), 'crown'));
  // wide brim, curling up at the sides
  const NA = 56, NR = 6, pos = [], idx = [];
  for (const top of [true, false]) for (let j = 0; j <= NR; j++) for (let i = 0; i < NA; i++) {
    const a = i / NA * Math.PI * 2, rr = Rr * 0.97 + j / NR * 0.080, x = Math.sin(a) * rr, z = Math.cos(a) * rr * 1.08;
    const out = j / NR, y = 0.034 + out * out * 0.030 * Math.abs(Math.sin(a)) ** 2 - out * 0.006 * Math.cos(a) ** 2 + (top ? 0.0025 : 0);
    pos.push(x, y, z);
  }
  const half = NA * (NR + 1);
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const i2 = (i + 1) % NA, a = j * NA + i, b = j * NA + i2, c = a + NA, d = b + NA; idx.push(a, c, b, b, c, d); idx.push(half + a, half + b, half + c, half + b, half + d, half + c); }
  for (let i = 0; i < NA; i++) { const i2 = (i + 1) % NA, a = NR * NA + i, b = NR * NA + i2; idx.push(a, b, half + a, b, half + b, half + a); }
  const brim = new THREE.BufferGeometry(); brim.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); brim.setIndex(idx); brim.computeVertexNormals();
  const uvs = new Float32Array(pos.length / 3 * 2); for (let i = 0; i < pos.length / 3; i++) { uvs[i * 2] = pos[i * 3] * 6; uvs[i * 2 + 1] = pos[i * 3 + 2] * 6; } brim.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.add(mesh(brim, MAT.felt(), 'brim'));
  const band = lathe([[Rr * 0.975, 0.034], [Rr * 0.972, 0.046], [Rr * 0.968, 0.048]], 40);
  band.scale(1, 1, 1.08); g.add(mesh(band, MAT.band(), 'band'));
  return seatHat(g, 0.2);
}

// --- eyes: glasses. Lenses sit 1.2 cm in front of the eyes; arms run back into the head.
let TEMPLE_X = 0;
function glassesArms(g, mat, hx, y, R, r = 0.0011, flat = false) {
  const T = Math.max(hx + 0.004, TEMPLE_X);
  for (const s of [-1, 1]) {
    const pts = [v3(s * hx, y, -R - 0.002), v3(s * T, y + 0.001, -R + 0.03), v3(s * (T + 0.002), y + 0.001, -R + 0.075), v3(s * T, y - 0.012, -R + 0.11)];
    const arm = tubeThrough(pts.map(q => q.clone().setY(q.y - y)), r, 24, flat ? 4 : 6);
    if (flat) arm.scale(1, 2.2, 1);
    arm.translate(0, y, 0);
    g.add(mesh(arm, mat, 'arm'));
  }
}
function lensMesh(outline, cx, z, mat, bow = 2.5) {
  const shape = new THREE.Shape(outline.map(p => new THREE.Vector2(p.x - cx, p.y)));
  const geo = new THREE.ShapeGeometry(shape, 8);
  const P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, bow * (P.getX(i) ** 2 + (P.getY(i) - outline[0].y) ** 2 * 0.3));
  geo.translate(cx, 0, z); geo.computeVertexNormals();
  return mesh(geo, mat, 'lens');
}
function rimAlong(outline, z, r, mat) {
  return mesh(tubeThrough(outline.map(p => v3(p.x, p.y, z + 2.5 * ((p.x - Math.sign(p.x) * 0.031) ** 2))), r, Math.round(outline.length * 1.2), 4, true), mat, 'rim');
}
function buildGlasses(kind, R) {
  const g = new THREE.Group(), z = -R - 0.004, eyeY = 0.03;
  const L = [], RR = [];
  if (kind === 'readers') {
    const y = eyeY - 0.008;
    for (const s of [-1, 1]) {
      const o = ovalPts(s * 0.031, y, 0.025, 0.0135, 36, 3.2); (s < 0 ? L : RR).push(...o);
      g.add(lensMesh(o, s * 0.031, z, MAT.lensClear()));
      // only the top of the rim is metal; the bottom is a fine nylon line
      const top = o.filter(p => p.y > y - 0.002);
      g.add(mesh(tubeThrough(top.sort((a, b) => a.x - b.x).map(p => v3(p.x, p.y + 0.0006, z + 2.5 * (p.x - s * 0.031) ** 2)), 0.0012, 24, 5), MAT.gold(), 'rim'));
      const bot = o.filter(p => p.y <= y - 0.002).sort((a, b) => a.x - b.x);
      g.add(mesh(tubeThrough(bot.map(p => v3(p.x, p.y, z + 2.5 * (p.x - s * 0.031) ** 2)), 0.0003, 24, 3), MAT.lensClear(), 'line'));
    }
    g.add(mesh(tubeThrough([v3(-0.0065, y + 0.010, z), v3(0, y + 0.012, z - 0.002), v3(0.0065, y + 0.010, z)], 0.0009, 10, 5), MAT.gold(), 'bridge'));
    glassesArms(g, MAT.gold(), 0.058, y + 0.009, R, 0.0008);
    g.userData.slip = true;
  } else if (kind === 'round') {
    for (const s of [-1, 1]) {
      const o = ovalPts(s * 0.030, eyeY, 0.0215, 0.0215, 40, 2);
      g.add(lensMesh(o, s * 0.030, z, MAT.lensClear()), rimAlong(o, z, 0.0009, MAT.gold()));
    }
    g.add(mesh(tubeThrough([v3(-0.0087, eyeY + 0.006, z), v3(-0.004, eyeY + 0.010, z - 0.002), v3(0.004, eyeY + 0.010, z - 0.002), v3(0.0087, eyeY + 0.006, z)], 0.0009, 12, 5), MAT.gold(), 'bridge'));
    glassesArms(g, MAT.gold(), 0.052, eyeY + 0.004, R, 0.0008);
  } else if (kind === 'aviators') {
    for (const s of [-1, 1]) {
      // teardrop: wide at the top outside, dropping toward the nose
      const o = Array.from({ length: 44 }, (_, i) => { const a = i / 44 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); const rx = 0.027, ry = sn > 0 ? 0.021 : 0.026; const x = c * rx * (sn < 0 ? 1 - 0.18 * (1 + c * s) * 0.5 : 1), y = sn * ry; return new THREE.Vector2(s * 0.032 + x - s * 0.003 * Math.max(0, -sn), eyeY - 0.002 + y + (sn < 0 ? 0.006 * c * s : 0)); });
      g.add(lensMesh(o, s * 0.032, z, MAT.lensAviator(), 2.0), rimAlong(o, z, 0.0008, MAT.gold()));
    }
    g.add(mesh(tubeThrough([v3(-0.008, eyeY + 0.016, z), v3(0, eyeY + 0.0165, z - 0.001), v3(0.008, eyeY + 0.016, z)], 0.0009, 10, 5), MAT.gold(), 'topbar'));
    g.add(mesh(tubeThrough([v3(-0.0075, eyeY + 0.006, z), v3(0, eyeY + 0.010, z - 0.002), v3(0.0075, eyeY + 0.006, z)], 0.0008, 10, 5), MAT.gold(), 'bridge'));
    glassesArms(g, MAT.gold(), 0.058, eyeY + 0.015, R, 0.0008);
    for (const s of [-1, 1]) g.add(mesh(tubeThrough([v3(s * 0.064, eyeY + 0.002, -R + 0.075), v3(s * 0.062, eyeY - 0.011, -R + 0.11)], 0.0018, 8, 6), MAT.black(), 'tip'));
  } else if (kind === 'wayfarers') {
    // thick acetate front: a frame outline with the two lens holes, extruded
    const frame = new THREE.Shape(), lens = s => Array.from({ length: 40 }, (_, i) => { const a = i / 40 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); const w = sn > 0 ? 0.0255 : 0.0215 + 0.003 * c * s, x = Math.sign(c) * Math.abs(c) ** 0.6 * w, y = Math.sign(sn) * Math.abs(sn) ** 0.7 * (sn > 0 ? 0.0165 : 0.0185); return new THREE.Vector2(s * 0.031 + x, eyeY + y); });
    const outer = Array.from({ length: 64 }, (_, i) => { const a = i / 64 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); return new THREE.Vector2(Math.sign(c) * Math.abs(c) ** 0.45 * 0.069, eyeY + 0.001 + Math.sign(sn) * Math.abs(sn) ** 0.6 * (sn > 0 ? 0.0225 : 0.0235) - (Math.abs(c) < 0.25 && sn < 0 ? 0.0 : 0)); });
    frame.setFromPoints(outer);
    const nose = new THREE.Path(); nose.setFromPoints(Array.from({ length: 20 }, (_, i) => { const a = Math.PI + i / 19 * Math.PI; return new THREE.Vector2(Math.cos(a) * 0.0085, eyeY - 0.0245 + Math.sin(a) * -0.012 + 0.0); }));
    for (const s of [-1, 1]) { const h = new THREE.Path(); h.setFromPoints(lens(s)); frame.holes.push(h); }
    const geo = new THREE.ExtrudeGeometry(frame, { depth: 0.0045, bevelEnabled: true, bevelThickness: 0.0009, bevelSize: 0.0008, bevelSegments: 2, curveSegments: 8 });
    const P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) + z - 0.002 + 3.2 * P.getX(i) ** 2);
    geo.computeVertexNormals();
    g.add(mesh(geo, MAT.acetate(), 'frame'));
    for (const s of [-1, 1]) g.add(lensMesh(lens(s), s * 0.031, z + 0.0005, MAT.lensDark(), 1.2));
    glassesArms(g, MAT.acetate(), 0.064, eyeY + 0.014, R, 0.0016, true);
    for (const s of [-1, 1]) for (const dy of [0.004, 0.0]) { const r = mesh(new THREE.CylinderGeometry(0.0009, 0.0009, 0.0006, 8).rotateX(Math.PI / 2), MAT.silver()); r.position.set(s * 0.058, eyeY + 0.012 + dy * 0, z - 0.0022 + 3.2 * 0.058 ** 2 + 0.006 * (dy > 0 ? 1 : 0) - 0.006); g.add(r); }
  } else if (kind === 'goggles') {
    // one wraparound clear shield on a cylinder round the face, a soft rim, side vents and an elastic strap
    const NA = 28, NY = 6, pos = [], idx = [], rr = R + 0.013;
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NA; i++) {
      const a = (i / NA - 0.5) * 2 * 1.02, y = eyeY - 0.028 + j / NY * 0.054 + 0.006 * Math.cos(a * 1.6) * (j / NY) - 0.004 * (1 - j / NY) * Math.cos(a * 2.0);
      pos.push(Math.sin(a) * rr, y, -Math.cos(a) * rr * 1.0);
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i; idx.push(a, a + 1, a + NA + 1, a + 1, a + NA + 2, a + NA + 1); }
    const sh = new THREE.BufferGeometry(); sh.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sh.setIndex(idx); sh.computeVertexNormals();
    g.add(mesh(sh, MAT.shield(), 'shield'));
    const edge = (j) => Array.from({ length: NA + 1 }, (_, i) => { const k = (j * (NA + 1) + i) * 3; return v3(pos[k], pos[k + 1], pos[k + 2]); });
    const rimMat = amat('gogRim', () => std({ color: 0x3c4a44, roughness: 0.5, transparent: true, opacity: 0.85 }));
    g.add(mesh(tubeThrough(edge(0), 0.0032, 40, 6), rimMat, 'rim'), mesh(tubeThrough(edge(NY), 0.0032, 40, 6), rimMat, 'rim'));
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const a = s * (0.78 - k * 0.07), v = mesh(new THREE.BoxGeometry(0.0025, 0.012, 0.004), MAT.black()); v.position.set(Math.sin(a) * (rr + 0.001), eyeY, -Math.cos(a) * (rr + 0.001)); v.rotation.y = -a; g.add(v); }
    const strap = new THREE.TorusGeometry(R + 0.004, 0.0012, 3, 64); strap.rotateX(Math.PI / 2).scale(1, 3, 1).translate(0, eyeY + 0.002, 0);
    g.add(mesh(strap, MAT.strap(), 'strap'));
  } else if (kind === 'eyepatch') {
    const o = ovalPts(-0.031, eyeY - 0.002, 0.024, 0.019, 32, 2.2);
    const shape = new THREE.Shape(o.map(p => new THREE.Vector2(p.x, p.y)));
    const patch = new THREE.ExtrudeGeometry(shape, { depth: 0.0015, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.0012, bevelSegments: 2, curveSegments: 8 });
    wrapToHead(patch, R, 0.003, 0.6);
    g.add(mesh(patch, MAT.blackLeather(), 'patch'));
    // one cord from the patch's outer edge round the back above the ear, one from its inner edge up over the head
    const r = R + 0.0018;
    g.add(mesh(tubeThrough(headArc(r, v3(-0.052, 0.034, -0.095), v3(-0.6, 0.35, 0.72), v3(0.5, 0.75, 0.43)), 0.0008, 60, 4), MAT.cord(), 'cord'));
    g.add(mesh(tubeThrough(headArc(r, v3(-0.012, 0.042, -0.108), v3(0.15, 0.85, -0.5), v3(0.5, 0.75, 0.43)), 0.0008, 40, 4), MAT.cord(), 'cord'));
  }
  return g;
}

// --- face
function buildMask(R) {
  const g = new THREE.Group(), NA = 26, NY = 12, pos = [], uv = [], idx = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NA; i++) {
    const u = i / NA, v = j / NY, a = (u - 0.5) * 2 * 1.08, y = -0.072 + v * 0.090;
    // three pleats across, pushed out a little
    const pleat = 0.0016 * Math.max(0, Math.sin(v * Math.PI * 4 - 0.5)) * Math.sin(u * Math.PI);
    const bulge = 0.010 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) ** 0.7, r = R + 0.004 + bulge + pleat;
    const yy = y + (v > 0.85 ? 0.004 * Math.sin(u * Math.PI) : 0);
    pos.push(Math.sin(a) * r * 1.0, yy, -Math.cos(a) * r); uv.push(u, v);
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i; idx.push(a, a + 1, a + NA + 1, a + 1, a + NA + 2, a + NA + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  g.add(mesh(geo, MAT.maskBlue(), 'mask'));
  // bound edges and ear loops
  const at = (i, j) => { const k = (j * (NA + 1) + i) * 3; return v3(pos[k], pos[k + 1], pos[k + 2]); };
  for (const j of [0, NY]) g.add(mesh(tubeThrough(Array.from({ length: NA + 1 }, (_, i) => at(i, j)), 0.0011, 40, 4), MAT.elastic(), 'edge'));
  for (const s of [-1, 1]) {
    const i = s < 0 ? 0 : NA, top = at(i, NY), bot = at(i, 0);
    g.add(mesh(tubeThrough([top, v3(s * (R - 0.004), 0.018, 0.004), v3(s * (R + 0.002), -0.006, 0.02), v3(s * (R - 0.002), -0.03, 0.006), bot], 0.0007, 24, 4), MAT.elastic(), 'loop'));
  }
  return g;
}
function buildGasmask(R) {
  const g = new THREE.Group(), NA = 24, NY = 13, pos = [], uv = [], idx = [];
  const eye = [v3(-0.034, 0.03, -0.1), v3(0.034, 0.03, -0.1)];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NA; i++) {
    const u = i / NA, v = j / NY, a = (u - 0.5) * 2 * 1.25, y = -0.100 + v * 0.175;
    // a snout over the nose and mouth
    const sn = Math.exp(-((a / 0.55) ** 2)) * Math.exp(-(((y + 0.04) / 0.045) ** 2));
    const r = R + 0.011 + 0.030 * sn - 0.004 * Math.max(0, (y - 0.06) / 0.015);
    pos.push(Math.sin(a) * r, y, -Math.cos(a) * r); uv.push(u * 2, v * 2);
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i; idx.push(a, a + 1, a + NA + 1, a + 1, a + NA + 2, a + NA + 1); }
  const face = new THREE.BufferGeometry(); face.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); face.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); face.setIndex(idx); face.computeVertexNormals();
  g.add(mesh(face, MAT.gasRubber(), 'face'));
  // eyepieces: metal rings with glass
  for (const e of eye) {
    const c = e.clone().normalize().multiplyScalar(R + 0.019);
    const ringG = new THREE.TorusGeometry(0.019, 0.0035, 6, 24), glass = new THREE.CircleGeometry(0.0185, 24);
    for (const [gg, m] of [[ringG, MAT.gunmetal()], [glass, MAT.lensDark()]]) { const mm = mesh(gg, m); mm.position.copy(c).add(v3(0, 0, -0.003)); mm.lookAt(c.clone().multiplyScalar(2).setY(c.y)); g.add(mm); }
  }
  // the filter canister screwed on at the front
  const can = new THREE.Group(); can.position.set(0, -0.048, -R - 0.052); can.rotation.x = Math.PI / 2 + 0.45;
  can.add(mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.042, 24), MAT.olive(), 'can'));
  can.add(put(mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.014, 24), MAT.gunmetal(), 'thread'), { position: v3(0, 0.026, 0) }));
  for (let k = 0; k < 3; k++) can.add(put(mesh(new THREE.TorusGeometry(0.0382, 0.0012, 3, 28).rotateX(Math.PI / 2), MAT.olive()), { position: v3(0, -0.014 + k * 0.014, 0) }));
  can.add(put(mesh(new THREE.CircleGeometry(0.034, 32).rotateX(Math.PI / 2), amat('grille', () => std({ color: 0x1a1c18, roughness: 0.7 }))), { position: v3(0, -0.0212, 0), rotation: new THREE.Euler(Math.PI, 0, 0) }));
  g.add(can);
  // straps round the head
  const r = R + 0.003;
  for (const [a0, mid] of [[v3(-0.9, 0.55, -0.3), v3(0, 0.8, 0.6)], [v3(-1, 0.05, -0.15), v3(0, 0.05, 1)], [v3(-0.9, -0.45, -0.2), v3(0, -0.25, 1)]]) {
    const st = tubeThrough(headArc(r, a0, mid, v3(-a0.x, a0.y, a0.z)), 0.0018, 36, 4);
    g.add(mesh(st, MAT.strap(), 'strap'));
  }
  return g;
}
function buildBandana(R) {
  const g = new THREE.Group(), NA = 26, NY = 12, pos = [], uv = [], idx = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NA; i++) {
    const u = i / NA, v = j / NY, a = (u - 0.5) * 2 * 1.45;
    // the cloth hangs in a point under the chin
    const drop = 0.05 * Math.max(0, 1 - Math.abs(u - 0.5) * 2.2), y = 0.005 - (1 - v) * (0.085 + drop);
    const hang = (1 - v) ** 2 * 0.018 * Math.sin(u * Math.PI);
    const fold = 0.0025 * Math.sin(u * 37 + v * 3) * (1 - v) * Math.sin(u * Math.PI);
    const r = R + 0.005 + hang + fold + 0.012 * Math.exp(-(((y + 0.0) / 0.03) ** 2)) * Math.exp(-((a / 0.35) ** 2));
    pos.push(Math.sin(a) * r, y, -Math.cos(a) * r); uv.push(0.1 + u * 0.8, 0.1 + v * 0.8);
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i; idx.push(a, a + 1, a + NA + 1, a + 1, a + NA + 2, a + NA + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  g.add(mesh(geo, MAT.bandana(), 'cloth'));
  // round the back, and the knot with its two tails
  const band = new THREE.TorusGeometry(R + 0.004, 0.006, 4, 40, Math.PI * 0.62); band.rotateX(Math.PI / 2).rotateY(Math.PI * 0.19).scale(1, 0.8, 1).translate(0, 0.0, 0);
  g.add(mesh(band, MAT.bandana(), 'band'));
  const knot = mesh(new THREE.SphereGeometry(0.009, 10, 8), MAT.bandana(), 'knot'); knot.position.set(0, -0.004, R + 0.006); knot.scale.set(1.4, 1, 0.8); g.add(knot);
  for (const s of [-1, 1]) g.add(mesh(tubeThrough([v3(s * 0.004, -0.006, R + 0.008), v3(s * 0.012, -0.03, R + 0.014), v3(s * 0.016, -0.055, R + 0.012)], 0.0045, 10, 5).scale(1, 1, 0.35).translate(0, 0, (R + 0.01) * 0.65), MAT.bandana(), 'tail'));
  return g;
}
// --- ears (the head is a ball: the lobes are at its sides, a little low)
function buildEarrings(kind, R, fit) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const lobe = fit?.lobe ? fit.lobe.clone().multiply(v3(s, 1, 1)) : v3(s * R * 0.94, -0.042, 0.012);
    if (kind === 'studs') {
      const st = mesh(new THREE.OctahedronGeometry(0.0032, 0), MAT.gem(), 'stone'); st.position.copy(lobe).add(v3(s * 0.0035, 0, 0)); st.scale.set(0.8, 1, 1); st.rotation.y = 0.4; g.add(st);
      const set = mesh(new THREE.TorusGeometry(0.0028, 0.0007, 6, 16), MAT.gold(), 'setting'); set.position.copy(st.position).add(v3(-s * 0.001, 0, 0)); set.rotation.y = Math.PI / 2; g.add(set);
    } else {
      const h = mesh(new THREE.TorusGeometry(0.012, 0.0013, 8, 40), MAT.gold(), 'hoop'); h.position.copy(lobe).add(v3(s * 0.004, -0.011, 0)); h.rotation.y = Math.PI / 2 + s * 0.25; g.add(h);
    }
  }
  return g;
}

// --- neck: everything drapes on the body's collar (see makeBody: neckFrame)
// the path a necklace takes: round the back of the neck and down onto the chest
function necklacePath(drop = 0.10, n = 48) {
  // a U hanging from round the base of the neck, lying on the chest (neck frame = torso frame at the collar)
  const pts = [], tp = new V3();
  const frontAt = (y, x) => {   // the shirt's front surface at height y (torso frame) and sideways x
    let lo = 0, hi = Math.PI / 2;
    for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (Math.abs(torsoPoint(y, m, tp).x) < Math.abs(x)) lo = m; else hi = m; }
    return torsoPoint(y, (lo + hi) / 2 * Math.sign(x || 1), tp);
  };
  for (let i = 0; i < n; i++) {
    const phi = i / n * Math.PI * 2, front = Math.max(0, -Math.cos(phi));   // phi = 0 at the back
    const y = 0.008 - drop * front ** 2.4;
    const x = Math.sin(phi) * 0.068 * (1 + 0.45 * front ** 3);
    if (front < 0.02) { pts.push(v3(x, y, Math.cos(phi) * 0.062)); continue; }
    const p = frontAt(NECK_Y + Math.min(-0.004, y), x);
    const onBody = sstep(0.0, -0.02, y);
    pts.push(v3(x, y, lerp(Math.cos(phi) * 0.062, p.z - 0.004 - 0.004, onBody)));
  }
  return pts;
}
// a chain faked as a tube with a twisted relief (rope / curb), lit by its own bump picture
function chainTex(kind) {
  return tex('chain-' + kind, () => canvasTex(64, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    if (kind === 'rope') for (let i = -8; i < 40; i++) { const q = g.createLinearGradient(0, i * 8, w, i * 8 + 16); q.addColorStop(0, '#202020'); q.addColorStop(0.5, '#ffffff'); q.addColorStop(1, '#202020'); g.fillStyle = q; g.beginPath(); g.moveTo(0, i * 8); g.lineTo(w, i * 8 + 16); g.lineTo(w, i * 8 + 22); g.lineTo(0, i * 8 + 6); g.fill(); }
    else if (kind === 'curb') for (let i = 0; i < 16; i++) { g.strokeStyle = '#e0e0e0'; g.lineWidth = 5; g.beginPath(); g.ellipse(w / 2, i * 16 + 8, w * 0.36, 9, i % 2 ? 0.5 : -0.5, 0, 7); g.stroke(); }
    else for (let i = 0; i < 32; i++) { const q = g.createRadialGradient(w / 2, i * 8 + 4, 0, w / 2, i * 8 + 4, 5); q.addColorStop(0, '#fff'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, i * 8, w, 8); }
  }, false, true));
}
function chainMesh(path, r, kind, metal, closed = true) {
  const geo = tubeThrough(path, r, Math.round(path.length * 2.5), 5, closed);
  const t = chainTex(kind).clone(); t.needsUpdate = true; t.repeat.set(1, kind === 'ball' ? 60 : 40);
  const m = std({ color: metal === 'gold' ? 0xf3c86e : 0xe4e6e9, metalness: 1, roughness: 0.22, bumpMap: t, bumpScale: kind === 'ball' ? 3 : 2, envMapIntensity: 1.2 });
  return mesh(geo, m, 'chain');
}
function buildNeck(kind) {
  const g = new THREE.Group();
  if (kind === 'goldchain') g.add(chainMesh(necklacePath(0.115), 0.0019, 'rope', 'gold'));
  else if (kind === 'silverchain') { const c = chainMesh(necklacePath(0.09), 0.0014, 'curb', 'silver'); c.scale.set(1.02, 1, 1.02); g.add(c); }
  else if (kind === 'dogtags' || kind === 'pendant') {
    const path = necklacePath(kind === 'pendant' ? 0.12 : 0.135), low = path.reduce((a, b) => b.y < a.y ? b : a);
    g.add(chainMesh(path, kind === 'pendant' ? 0.0009 : 0.0012, kind === 'pendant' ? 'rope' : 'ball', kind === 'pendant' ? 'gold' : 'silver'));
    if (kind === 'dogtags') {
      for (const [dx, dy, rz] of [[-0.004, -0.028, 0.08], [0.006, -0.034, -0.12]]) {
        const sh = new THREE.Shape(ovalPts(0, 0, 0.0145, 0.0255, 32, 4.5).map(p => new THREE.Vector2(p.x, p.y)));
        const hole = new THREE.Path(); hole.absarc(0, 0.020, 0.0017, 0, Math.PI * 2, true); sh.holes.push(hole);
        const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.0005, bevelEnabled: true, bevelThickness: 0.0003, bevelSize: 0.0006, bevelSegments: 2, curveSegments: 6 });
        const uvA = geo.attributes.uv, P = geo.attributes.position; for (let i = 0; i < uvA.count; i++) uvA.setXY(i, P.getX(i) / 0.03 + 0.5, P.getY(i) / 0.052 + 0.5);
        const tagM = mesh(geo, MAT.tag(), 'tag'); tagM.position.set(low.x + dx, low.y + dy, low.z - 0.003); tagM.rotation.set(-0.25, 0.0, rz); g.add(tagM);
      }
    } else {
      const disc = new THREE.CylinderGeometry(0.0145, 0.0145, 0.0022, 40).rotateX(Math.PI / 2);
      const uvA = disc.attributes.uv, P = disc.attributes.position; for (let i = 0; i < uvA.count; i++) uvA.setXY(i, P.getX(i) / 0.03 + 0.5, P.getY(i) / 0.03 + 0.5);
      const med = mesh(disc, MAT.medal(), 'medal'); med.position.set(low.x, low.y - 0.019, low.z - 0.004); med.rotation.x = -0.28; g.add(med);
      const rim = mesh(new THREE.TorusGeometry(0.0146, 0.0012, 6, 40), MAT.gold(), 'rim'); rim.position.copy(med.position); rim.rotation.x = -0.28; g.add(rim);
      const bail = mesh(new THREE.TorusGeometry(0.003, 0.0009, 6, 16), MAT.gold(), 'bail'); bail.position.set(low.x, low.y - 0.003, low.z - 0.003); bail.rotation.y = Math.PI / 2; g.add(bail);
    }
  } else if (kind === 'headphones') {
    // around the neck: the band behind, the cups resting on the collarbones facing up
    const band = []; for (let i = 0; i <= 16; i++) { const a = -Math.PI * 0.55 + i / 16 * Math.PI * 1.1; band.push(v3(Math.sin(a) * 0.084, 0.006 + 0.010 * Math.cos(a), Math.cos(a) * 0.072)); }
    g.add(mesh(tubeThrough(band, 0.0045, 28, 6).scale(1, 1.4, 1), MAT.black(), 'band'));
    for (const s of [-1, 1]) {
      const cup = new THREE.Group(); cup.position.set(s * 0.088, -0.012, -0.030); cup.rotation.set(-1.30, s * 0.55, 0);
      cup.add(mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.026, 24), MAT.black(), 'shell'));
      cup.add(put(mesh(new THREE.TorusGeometry(0.030, 0.010, 7, 24).rotateX(Math.PI / 2), MAT.cushion(), 'cushion'), { position: v3(0, 0.016, 0) }));
      cup.add(put(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.002, 24), MAT.brushed(), 'cap'), { position: v3(0, -0.0135, 0) }));
      const yoke = mesh(new THREE.TorusGeometry(0.041, 0.0022, 6, 24, Math.PI), MAT.brushed(), 'yoke'); yoke.rotation.z = Math.PI / 2; cup.add(yoke);
      g.add(cup);
      g.add(mesh(tubeThrough([band[s < 0 ? 0 : 16], v3(s * 0.09, 0.022, -0.02), v3(s * 0.086, 0.02, -0.035)], 0.0028, 10, 6), MAT.brushed(), 'slider'));
    }
  } else if (kind === 'bowtie') {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.006); shape.bezierCurveTo(0.018, 0.018, 0.05, 0.028, 0.054, 0.0); shape.bezierCurveTo(0.05, -0.028, 0.018, -0.018, 0, -0.006); shape.lineTo(0, 0.006);
    for (const s of [-1, 1]) {
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 4, curveSegments: 12 });
      const P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i); P.setZ(i, P.getZ(i) + 0.22 * x * x * (x > 0.03 ? 1 : 0.6) + 0.004 * Math.sin(x * 120) * (x / 0.054)); }
      geo.computeVertexNormals();
      const m = mesh(geo, MAT.satin(), 'wing'); m.scale.set(s, 1, 1); m.position.set(0, -0.026, -0.082); g.add(m);
    }
    const knot = mesh(new THREE.BoxGeometry(0.016, 0.019, 0.012, 2, 2, 2), MAT.satin(), 'knot'); knot.position.set(0, -0.026, -0.086); g.add(knot);
    const band = new THREE.TorusGeometry(0.062, 0.004, 4, 48, Math.PI * 1.8); band.rotateX(Math.PI / 2).rotateY(Math.PI * 0.6).scale(1, 2, 1.1).translate(0, -0.02, -0.004); g.add(mesh(band, MAT.satin(), 'band'));
  }
  return g;
}

// --- wrist (wrist frame: origin at the wrist joint, +Z up the arm, +Y the back of the hand)
const WATCH_Z = 0.030;   // how far up the arm from the wrist joint
function wristRing(z, out = 0.0) { const [w, h, cy] = armSection(WRIST.z + z); return { w: w + out, h: h + out, cy }; }
function strapBand(z, width, thick, out, mat, gap = 0) {
  // a flat band round the wrist, leaving a gap on the top for the watch head
  const { w, h, cy } = wristRing(z, out), N = 48, pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const a = Math.PI / 2 + gap + i / N * (Math.PI * 2 - gap * 2);
    const c = Math.cos(a), s = Math.sin(a);
    for (const [side, rad] of [[-1, 0], [1, 0], [-1, thick], [1, thick]]) pos.push(c * (w + rad), cy + s * (h + rad), z + side * width / 2);
    uv.push(0, i / N * 6, 1, i / N * 6, 0, i / N * 6, 1, i / N * 6);
  }
  for (let i = 0; i < N; i++) {
    const a = i * 4, b = a + 4;
    idx.push(a + 2, b + 2, a + 3, a + 3, b + 2, b + 3);   // outside
    idx.push(a, a + 1, b, a + 1, b + 1, b);               // inside
    idx.push(a, b, a + 2, a + 2, b, b + 2); idx.push(a + 1, a + 3, b + 1, a + 3, b + 3, b + 1);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  return mesh(geo, mat, 'strap');
}
function watchHead(g, kind) {
  const { h, cy } = wristRing(WATCH_Z, 0.0015), top = cy + h;
  const head = new THREE.Group(); head.position.set(0, top + 0.0005, WATCH_Z); g.add(head);
  if (kind === 'digitalwatch') {
    const body = new THREE.BoxGeometry(0.038, 0.012, 0.044, 3, 2, 3); const P = body.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, P.getY(i) - 0.0025 * (x / 0.019) ** 2); P.setX(i, x * (1 - 0.06 * (P.getY(i) > 0 ? 1 : 0))); P.setZ(i, z * (1 - 0.06 * (P.getY(i) > 0 ? 1 : 0))); }
    body.computeVertexNormals(); body.translate(0, 0.006, 0);
    head.add(mesh(body, MAT.resin(), 'case'));
    const screen = new THREE.PlaneGeometry(0.026, 0.020).rotateX(-Math.PI / 2).rotateY(Math.PI / 2); screen.translate(0, 0.0122, 0);
    head.add(mesh(screen, MAT.lcd(), 'screen'));
    head.add(put(mesh(new THREE.PlaneGeometry(0.03, 0.026).rotateX(-Math.PI / 2), MAT.crystal()), { position: v3(0, 0.0124, 0) }));
    for (const [x, z] of [[0.0195, 0.012], [0.0195, -0.012], [-0.0195, 0.012], [-0.0195, -0.012]]) head.add(put(mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.003, 8).rotateZ(Math.PI / 2), MAT.steel()), { position: v3(x, 0.006, z) }));
    return head;
  }
  const gold = kind === 'goldwatch', metal = gold ? MAT.gold() : MAT.steel(), R = gold ? 0.0185 : 0.0205;
  // case, bezel and domed crystal; the dial's 12 o'clock points to the thumb side
  head.add(mesh(lathe([[0.0001, 0], [R * 0.96, 0], [R, 0.002], [R * 1.02, 0.006], [R * 0.98, 0.0085], [R * 0.9, 0.0095]], 48), metal, 'case'));
  if (!gold) head.add(mesh(lathe([[R * 0.9, 0.0094], [R * 0.98, 0.0098], [R * 0.95, 0.0112], [R * 0.84, 0.0112]], 48), MAT.black(), 'bezel'));
  const dial = new THREE.CircleGeometry(R * 0.82, 48).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2); dial.translate(0, 0.0098, 0);
  head.add(mesh(dial, gold ? MAT.dialGold() : MAT.dialSteel(), 'dial'));
  head.add(mesh(new THREE.SphereGeometry(R * 0.86, 32, 6, 0, Math.PI * 2, 0, 0.35).scale(1, 0.25, 1).translate(0, 0.0101 - R * 0.86 * 0.25 * Math.cos(0.35) + 0.0, 0), MAT.crystal(), 'crystal'));
  // lugs and crown
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) head.add(put(mesh(new THREE.BoxGeometry(0.0036, 0.0045, 0.008), metal), { position: v3(sx * R * 0.62, 0.0032, sz * (R + 0.0025)) }));
  head.add(put(mesh(new THREE.CylinderGeometry(0.0026, 0.0026, 0.004, 16).rotateX(Math.PI / 2), metal, 'crown'), { position: v3(0, 0.005, -(R + 0.0018)) }));
  return head;
}
function buildWrist(kind) {
  const g = new THREE.Group();
  if (kind === 'steelwatch') {
    watchHead(g, kind);
    const t = chainTex('curb').clone(); t.needsUpdate = true;
    g.add(strapBand(WATCH_Z, 0.020, 0.0028, 0.0012, amat('bracelet', () => std({ color: 0xc6c9cd, metalness: 1, roughness: 0.3, envMapIntensity: 1.1, bumpMap: (() => { const b = tex('links', () => canvasTex(64, 256, (q, w, h) => { q.fillStyle = '#fff'; q.fillRect(0, 0, w, h); q.fillStyle = '#000'; for (let i = 0; i < 16; i++) { q.fillRect(0, i * 16, w, 2); q.fillRect(w * 0.3, i * 16 + 8, 2, 8); q.fillRect(w * 0.7, i * 16, 2, 8); } }, false, true)); return b; })(), bumpScale: 1.5 }))));
  } else if (kind === 'goldwatch') {
    watchHead(g, kind);
    g.add(strapBand(WATCH_Z, 0.018, 0.0028, 0.0012, MAT.leather()));
    // buckle on the underside
    const { h, cy } = wristRing(WATCH_Z, 0.004);
    const buckle = mesh(new THREE.TorusGeometry(0.011, 0.0011, 4, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4).scale(1, 1, 1.0), MAT.gold(), 'buckle'); buckle.position.set(0, cy - h, WATCH_Z); g.add(buckle);
  } else if (kind === 'digitalwatch') {
    watchHead(g, kind);
    g.add(strapBand(WATCH_Z, 0.022, 0.0032, 0.0012, MAT.resin()));
  } else if (kind === 'beads') {
    const { w, h, cy } = wristRing(0.04, 0.0055), parts = [];
    const n = 19;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = new THREE.SphereGeometry(0.0052, 8, 6); b.translate(Math.cos(a) * w, cy + Math.sin(a) * h, 0.04); parts.push(b); }
    g.add(mesh(mergeGeos(parts), MAT.wood(), 'beads'));
  } else if (kind === 'bangle') {
    const { w, h, cy } = wristRing(0.055, 0.006);
    const b = new THREE.TorusGeometry(1, 0.0022 / Math.max(w, h), 10, 64); b.scale(w, h, Math.max(w, h)); b.translate(0, cy, 0.055); b.rotateX(0.0);
    g.add(mesh(b, MAT.gold(), 'bangle'));
  }
  return g;
}
// --- finger: built round the finger's axis (+Z along the finger toward the tip), radius r
function buildRing(kind, r) {
  const g = new THREE.Group(), w = kind === 'signet' ? 0.0045 : 0.0042, t = 0.0013;
  const prof = [[r, -w / 2], [r + t * 0.7, -w / 2 - 0.0002], [r + t, -w * 0.25], [r + t * 1.08, 0], [r + t, w * 0.25], [r + t * 0.7, w / 2 + 0.0002], [r, w / 2], [r - 0.0001, 0]];
  const band = lathe(prof.map(([a, b]) => [a, b]), 40).rotateX(Math.PI / 2);
  g.add(mesh(band, kind === 'signet' ? MAT.silver() : MAT.gold(), 'band'));
  if (kind === 'signet') {
    const top = new THREE.CylinderGeometry(0.0062, 0.0058, 0.003, 32).scale(1, 1, 0.85); top.translate(0, r + 0.0022, 0);
    const uvA = top.attributes.uv, P = top.attributes.position; for (let i = 0; i < uvA.count; i++) uvA.setXY(i, P.getX(i) / 0.0124 + 0.5, P.getZ(i) / 0.0124 + 0.5);
    g.add(mesh(top, MAT.signet(), 'face'));
  }
  return g;
}

// Build one accessory in its slot's frame. opts: { headR } for head pieces.
// opts.fit: how to fit a head that isn't the plain ball (buildHead's accFrame carries one)
export function buildAccessory(id, opts = {}) {
  const spec = ACCESSORIES[id], fit = opts.fit ?? null;
  let R = opts.headR ?? 0.115;
  if (!spec) return new THREE.Group();
  let g;
  TEMPLE_X = fit?.templeX ?? 0;
  const eyeR = fit?.eyeR ?? R;
  switch (id) {
    case 'cap': g = buildCap(R); break;
    case 'beanie': g = buildBeanie(R); break;
    case 'bucket': g = buildBucket(R); break;
    case 'cowboy': g = buildCowboy(R); break;
    case 'readers': case 'round': case 'aviators': case 'wayfarers': case 'goggles': g = buildGlasses(id, eyeR); break;
    case 'eyepatch': g = buildGlasses(id, R); break;
    case 'mask': g = buildMask(R); break;
    case 'gasmask': g = buildGasmask(R); break;
    case 'bandana': g = buildBandana(R); break;
    case 'studs': case 'hoops': g = buildEarrings(id, R, fit); break;
    case 'goldring': case 'signet': g = buildRing(id, opts.fingerR ?? 0.0095); break;
    default: g = spec.slot === 'neck' ? buildNeck(id) : buildWrist(id);
  }
  TEMPLE_X = 0;
  if (fit && spec.slot === 'head') { const w = new THREE.Group(); w.add(g); w.scale.copy(fit.hat.scale); w.position.copy(fit.hat.offset); g = w; }
  if (fit?.sdf && (spec.slot === 'face' || id === 'eyepatch' || id === 'goggles')) conformTo(g, fit.sdf, R, id === 'goggles' ? ['strap'] : null);
  g.name = 'acc-' + id; g.userData.accessory = id; g.userData.slot = spec.slot;
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; if (o.material.transparent) o.renderOrder = 2; } });
  return g;
}
// Move a piece made for the round head onto a real head's surface: each point keeps its height
// above the ball, measured along the line from the middle. Solid bits (filters, eyepieces) move whole.
function conformTo(g, sdf, R, only) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4(), p = new V3(), dir = new V3();
  const fitPoint = q => {
    const off = Math.max(0.0015, (q.length() - R) * 0.55); dir.copy(q).normalize();
    let lo = 0.0, hi = 0.25;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (sdf(dir.x * m, dir.y * m, dir.z * m) < off) lo = m; else hi = m; }
    return q.copy(dir).multiplyScalar((lo + hi) / 2);
  };
  for (const child of [...g.children]) {
    const soft = child.isMesh && (!only || only.includes(child.name)) && ['mask', 'edge', 'loop', 'face', 'strap', 'cloth', 'band', 'patch', 'cord', 'knot', 'tail', 'shield', 'rim'].includes(child.name);
    if (soft) {
      const P = child.geometry.attributes.position; inv.copy(child.matrix).invert();
      for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(child.matrix); fitPoint(p).applyMatrix4(inv); P.setXYZ(i, p.x, p.y, p.z); }
      child.geometry.computeVertexNormals();
    } else if (!only) {
      const before = child.position.clone(), after = fitPoint(child.position.clone());
      child.position.add(after.sub(before));
    }
  }
}

// ---------------------------------------------------------------- wearing them
// on a hand from buildHand: wrist items go on the wrist frame, rings on their finger's first bone
function attachToHand(root, id) {
  const spec = ACCESSORIES[id], ud = root.userData;
  if (!spec || (spec.slot !== 'wrist' && spec.slot !== 'finger')) return null;
  ud.items ??= {};
  detachFromHand(root, id);
  if (spec.slot === 'wrist') {
    const g = buildAccessory(id); ud.wrist.add(g); ud.items[id] = g;
  } else {
    const fi = ['index', 'middle', 'ring', 'little'].indexOf(spec.finger ?? 'ring'), c = CHAINS[fi], t = 0.40;
    const r = lerp(c.r[0], c.r[1], t) * 0.95 * 0.93 * 0.95 + 0.0004;   // (the first finger bone's base is slimmer than r[0])
    const g = buildAccessory(id, { fingerR: r });
    // ring axis along the finger, its top on the back of the finger
    const holder = new THREE.Group(); holder.add(g);
    const at = c.d[0].clone().multiplyScalar(c.len[0] * t);
    holder.position.copy(at); holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(chainSide(c, 0).negate(), c.up[0], c.d[0].clone().negate()));
    g.scale.set(1, c.asp[0] * 1.05, 1);
    if (ud.side !== 'left') { holder.position.x = -holder.position.x; holder.quaternion.y = -holder.quaternion.y; holder.quaternion.z = -holder.quaternion.z; }
    ud.bones[spec.finger + '1'].add(holder); ud.items[id] = holder;
  }
  fitItems(root);
  return ud.items[id];
}
function detachFromHand(root, id) {
  const it = root.userData.items?.[id];
  if (it) { it.removeFromParent(); delete root.userData.items[id]; }
}
// rings don't show over gloves; watches sit over short cuffs and hide under long ones
function fitItems(root) {
  const ud = root.userData, spec = ud.gloveId ? GLOVES[ud.gloveId] : null;
  for (const [id, it] of Object.entries(ud.items ?? {})) {
    const s = ACCESSORIES[id].slot;
    if (s === 'finger') it.visible = !spec || (spec.fingerCut ?? 9) < 0.012;
    else { it.visible = !spec || spec.cuff < 0.1; const k = spec && it.visible ? 1 + (spec.thick + 0.001) / 0.03 : 1; it.scale.set(k, k, 1); }
  }
}

// One player's accessories, built and sorted by slot: { head: [...], eyes, face, ears, neck, wrist, finger }
export function accessoriesFor(ids, opts = {}) {
  const out = Object.fromEntries(SLOTS.map(s => [s, []]));
  for (const id of ids ?? []) { const a = ACCESSORIES[id]; if (a && a.slot !== 'wrist' && a.slot !== 'finger') out[a.slot].push(buildAccessory(id, opts)); }
  return out;
}
// Dress a player: target = { head (an Object3D in the head frame, or your head mesh; set headFacesPlusZ if
// its face looks along +Z), body (from makeBody), left, right (hands from buildHand) }. Head pieces go on the
// head, neck pieces on body.neckFrame, wrist and finger pieces on the hand their entry names (left by default).
// Returns a function that takes everything off again. One item per slot; later ids win.
export function dressPlayer(target, ids, opts = {}) {
  const added = [], perSlot = {};
  for (const id of ids ?? []) { const a = ACCESSORIES[id]; if (a) perSlot[a.slot === 'wrist' || a.slot === 'finger' ? a.slot + (a.hand ?? 'left') : a.slot] = id; }
  for (const id of Object.values(perSlot)) {
    const a = ACCESSORIES[id];
    if (a.slot === 'wrist' || a.slot === 'finger') {
      const hand = target[a.hand ?? 'left'];
      if (hand) { attachToHand(hand, id); added.push(() => detachFromHand(hand, id)); }
      // the body's own spare hands (shown when an arm hangs free)
      for (const bh of target.body?.spareHands ?? []) if (bh.userData.side === (a.hand ?? 'left')) { attachToHand(bh, id); added.push(() => detachFromHand(bh, id)); }
      continue;
    }
    const parent = a.slot === 'neck' ? target.body?.neckFrame : target.head;
    if (!parent) continue;
    const g = buildAccessory(id, { fit: a.slot !== 'neck' ? parent.userData.fit : null, ...opts });
    if (a.slot !== 'neck' && target.headFacesPlusZ) g.rotation.y += Math.PI;
    parent.add(g); added.push(() => g.removeFromParent());
  }
  return () => { for (const f of added) f(); };
}

// ================================================================ the full body
// Same job as main.js's makeBody/poseBody, with the same part names and conventions:
// arms[i] = [upper sleeve, forearm sleeve], legs[i] = [thigh, shin] are unit-length shapes
// along +Y (y -0.5 .. 0.5) stretched between joints; torso and hips are rigid, facing the
// body's yaw (-Z forward); feet are boots. The bare forearm and hand belong to the hand
// (buildHand with forearm), which poseBody aims at the elbow. `wrists` is empty now.
const UPv = new V3(0, 1, 0);
// the shirt's cross-sections, torso frame (origin 0.27 below the neck point): y, half width, half depth, forward shift, squareness
const TORSO = [   // (real heights; the trapezius slopes from the collar out to the shoulders)
  [-0.2750, 0.160, 0.112, 0.000, 2.5], [-0.2024, 0.150, 0.105, 0.000, 2.5], [-0.1190, 0.147, 0.103, 0.002, 2.5], [-0.0357, 0.152, 0.107, 0.000, 2.6], [0.0357, 0.160, 0.114, -0.004, 2.7], [0.1071, 0.166, 0.117, -0.006, 2.8], [0.1607, 0.172, 0.112, -0.004, 2.9], [0.1964, 0.176, 0.100, 0.000, 3.0], [0.2202, 0.165, 0.088, 0.004, 2.7], [0.2381, 0.140, 0.078, 0.008, 2.4], [0.2524, 0.110, 0.075, 0.008, 2.2], [0.2643, 0.088, 0.072, 0.006, 2.0], [0.2726, 0.080, 0.070, 0.004, 2.0],
];
const NECK_Y = 0.225;   // collar height in the torso frame
function torsoRing(y) {
  y /= 0.84;   // the table is for a longer trunk; real proportions are 84% of it
  let i = 0; while (i < TORSO.length - 2 && TORSO[i + 1][0] < y) i++;
  const a = TORSO[i], b = TORSO[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), k = t * t * (3 - 2 * t);
  return a.map((v, j) => lerp(v, b[j], j === 0 ? t : k));
}
// surface point of the shirt at height y, angle a (0 = straight ahead, + to the right)
function torsoPoint(y, a, out = new V3()) {
  const [, hw, hd, cz, n] = torsoRing(y), c = Math.cos(a), s = Math.sin(a), e = 2 / n;
  let x = Math.sign(s) * Math.abs(s) ** e * hw, z = -Math.sign(c) * Math.abs(c) ** e * hd + cz;
  // chest a little fuller in front, shoulder blades behind
  const yy = y / 0.84;
  if (c > 0) z -= 0.010 * c * c * Math.exp(-(((yy - 0.09) / 0.07) ** 2));
  else z += 0.006 * c * c * Math.exp(-(((yy - 0.13) / 0.06) ** 2)) * Math.abs(s) * 2;
  // the neckline rises at the back (the base of the neck is higher behind than in front)
  const lift = 0.032 * Math.max(0, -c) ** 1.5 * sstep(0.16, 0.229, y);
  return out.set(x, y + lift, z);
}
// a tube round the Y axis: ring(j) gives [y, fn(angle) -> [x, z]]; u runs round, v along
function radialLoft(rings, seg, capTop = false, capBottom = false) {
  const pos = [], uv = [], idx = [], R = rings.length, W = seg + 1;
  rings.forEach(([y, fn], j) => { for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, [x, z, yy] = fn(a); pos.push(x, yy ?? y, z); uv.push(i / seg, j / (R - 1)); } });
  for (let j = 0; j + 1 < R; j++) for (let i = 0; i < seg; i++) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  for (const [j, top] of [[0, false], [R - 1, true]]) {
    if (top ? !capTop : !capBottom) continue;
    let cx = 0, cy = 0, cz = 0; for (let i = 0; i < seg; i++) { cx += pos[(j * W + i) * 3]; cy += pos[(j * W + i) * 3 + 1]; cz += pos[(j * W + i) * 3 + 2]; }
    const c = pos.length / 3; pos.push(cx / seg, cy / seg + (top ? 0.004 : -0.004), cz / seg); uv.push(0.5, top ? 1 : 0);
    for (let i = 0; i < seg; i++) { const a = j * W + i; top ? idx.push(c, a + 1, a) : idx.push(c, a, a + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  // face outward whichever way the rings run
  let vol = 0; for (let k = 0; k < idx.length; k += 3) { const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3; vol += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]); }
  if (vol < 0) { const I = g.index.array; for (let k = 0; k < I.length; k += 3) { const t = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = t; } }
  g.computeVertexNormals();
  // no seam in the shading where the round meets itself
  const N = g.attributes.normal;
  for (let j = 0; j < R; j++) { const a = j * W, b = a + seg; tv.fromBufferAttribute(N, a).add(tw.fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, tv.x, tv.y, tv.z); N.setXYZ(b, tv.x, tv.y, tv.z); }
  return g;
}
const fold = (a, y, k1, k2, amp) => amp * (Math.sin(a * k1 + y * k2) * 0.6 + Math.sin(a * k1 * 2.3 - y * k2 * 1.7 + 1.3) * 0.4);

// ---------------------------------------------------------------- cloth pictures (canvas, shared)
const jersey = () => tex('jersey', () => {
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) { g.fillStyle = `rgba(255,255,255,${0.10 + 0.05 * ((x / 2) % 2)})`; g.fillRect(x, 0, 1, h); }
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${ar() * 0.08})`; g.fillRect(ar() * w, ar() * h, 1, 2); }
  }, false, true);
  return t;
});
// shirt colour picture: soft creases and darker seams, multiplied by the shirt colour
const shirtMap = () => tex('shirtMap', () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { const x = ar() * w, y = ar() * h, r = 20 + ar() * 90, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${ar() < 0.5 ? '255,255,255' : '0,0,0'},0.06)`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  // side seams at a quarter and three quarters round
  for (const x of [w * 0.25, w * 0.75]) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x - 1.5, 0, 3, h); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x - 5, 0, 1.5, h); g.fillRect(x + 4, 0, 1.5, h); }
}));
const denimMap = () => tex('denimMap', () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#2f4a72'; g.fillRect(0, 0, w, h);
  for (let i = -h; i < w; i += 1.5) { g.strokeStyle = `rgba(${ar() < 0.5 ? '200,215,235' : '10,20,40'},${0.04 + ar() * 0.04})`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h * 0.12, h); g.stroke(); }
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(220,230,245,${ar() * 0.08})`; g.fillRect(ar() * w, ar() * h, 1 + ar() * 3, 1); }
  // faded front of the thigh and knee (u = 0 is the front)
  for (const [cx, cy, r] of [[0, h * 0.35, 120], [w, h * 0.35, 120], [0, h * 0.8, 90], [w, h * 0.8, 90]]) { const q = g.createRadialGradient(cx, cy, 0, cx, cy, r); q.addColorStop(0, 'rgba(170,195,225,0.32)'); q.addColorStop(1, 'rgba(170,195,225,0)'); g.fillStyle = q; g.fillRect(cx - r, cy - r, r * 2, r * 2); }
  // outer and inner leg seams with orange double stitching
  for (const x of [w * 0.25, w * 0.75]) {
    g.fillStyle = 'rgba(10,18,35,0.5)'; g.fillRect(x - 2, 0, 4, h);
    g.fillStyle = '#c8893a'; for (let y = 0; y < h; y += 7) { g.fillRect(x - 7, y, 1.6, 4); g.fillRect(x + 5.5, y, 1.6, 4); }
  }
}));
const denimBump = () => tex('denimBump', () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  for (let i = -h; i < w; i += 3) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h * 0.4, h); g.stroke(); }
}, false, true));
const bootMap = () => tex('bootMap', () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#5b3a22'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { const x = ar() * w, y = ar() * h, r = 8 + ar() * 40, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${ar() < 0.6 ? '20,10,4' : '150,100,60'},0.18)`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 400; i++) { g.strokeStyle = `rgba(20,10,5,${ar() * 0.25})`; g.lineWidth = 0.6; const x = ar() * w, y = ar() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (ar() - 0.5) * 14, y + (ar() - 0.5) * 4); g.stroke(); }
}));

// cloth folds as a soft bump picture: curves in (u round, v along) that are drawn blurred and
// wrapped round the seam; each is a ridge with a crease beside it
function foldTex(name, make) {
  return tex(name, () => canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    const strokes = []; make((u0, v0, u1, v1, width, k) => strokes.push([u0, v0, u1, v1, width, k]));
    for (const pass of [0, 1]) for (const [u0, v0, u1, v1, wd, k] of strokes) for (const du of [-1, 0, 1]) {
      g.save(); g.filter = `blur(${wd * 0.45}px)`;
      g.strokeStyle = pass ? `rgba(255,255,255,${0.55 * k})` : `rgba(0,0,0,${0.5 * k})`; g.lineWidth = wd * (pass ? 0.8 : 0.55); g.lineCap = 'round';
      const off = pass ? 0 : wd * 0.55;
      g.beginPath(); g.moveTo((u0 + du) * w, (1 - v0) * h + off); g.quadraticCurveTo(((u0 + u1) / 2 + du) * w + (ar() - 0.5) * 20, (1 - (v0 + v1) / 2) * h + off + (ar() - 0.5) * 20, (u1 + du) * w, (1 - v1) * h + off); g.stroke();
      g.restore();
    }
    for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(${ar() < 0.5 ? 0 : 255},${ar() < 0.5 ? 0 : 255},${ar() < 0.5 ? 0 : 255},0.05)`; g.fillRect(ar() * w, ar() * h, 1, 1); }
  }, false, true));
}
const shirtFolds = () => foldTex('shirtFolds', add => {
  // bunching round the waist, drag lines from the armpits toward the middle, a few down the back
  for (let i = 0; i < 9; i++) { const v = 0.06 + i * 0.035 + ar() * 0.02, u = (ar() - 0.5) * 0.25; add(u - 0.12 - ar() * 0.1, v + (ar() - 0.5) * 0.04, u + 0.12 + ar() * 0.1, v + (ar() - 0.5) * 0.04, 10 + ar() * 10, 0.7); }
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const u0 = 0.5 + s * (0.27 + i * 0.02); add(u0, 0.78 - i * 0.03, 0.5 + s * (0.40 + i * 0.03), 0.55 - i * 0.06, 12, 0.6); add(u0 - s * 0.5, 0.78 - i * 0.03, (s > 0 ? 0.08 : 0.92) + s * i * 0.03, 0.5 - i * 0.06, 12, 0.6); }
  for (let i = 0; i < 4; i++) { const u = 0.42 + ar() * 0.16; add(u, 0.2 + ar() * 0.2, u + (ar() - 0.5) * 0.04, 0.6 + ar() * 0.2, 9, 0.4); }
});
const sleeveFolds = () => foldTex('sleeveFolds', add => {
  // rings and twists where the sleeve bunches toward the elbow and in the pushed-up part
  for (let i = 0; i < 14; i++) { const v = 0.45 + i * 0.04, u = ar(); add(u, v, u + 0.25 + ar() * 0.2, v + (ar() - 0.5) * 0.08, 8 + ar() * 8, 0.75); }
  for (let i = 0; i < 4; i++) { const u = ar(); add(u, 0.05, u + 0.1, 0.4, 10, 0.4); }
});
const jeansFolds = () => foldTex('jeansFolds', add => {
  // whiskers at the top of the thigh, folds behind and in front of the knee, stacking at the hem
  for (let i = 0; i < 6; i++) { const v = 0.06 + i * 0.03; add(0.86 + i * 0.01, v, 1.12 - i * 0.01, v + 0.07, 6, 0.6); }
  for (let i = 0; i < 5; i++) { const v = 0.84 + i * 0.03; add(0.35 + ar() * 0.05, v, 0.65, v + (ar() - 0.5) * 0.03, 9, 0.7); add(0.9, v + 0.01, 1.1, v - 0.01, 7, 0.4); }
  for (let i = 0; i < 4; i++) { const u = ar(); add(u, 0.4, u + 0.05, 0.75, 10, 0.25); }
});
const shinFolds = () => foldTex('shinFolds', add => {
  for (let i = 0; i < 7; i++) { const v = 0.95 - i * 0.03, u = ar(); add(u, v, u + 0.3 + ar() * 0.3, v - 0.02 + (ar() - 0.5) * 0.03, 9, 0.8); }
  for (let i = 0; i < 4; i++) { const v = 0.04 + i * 0.03; add(0.35, v, 0.65, v + 0.01, 9, 0.5); }
});

// ---------------------------------------------------------------- the parts
let BODY_GEO = null;
function bodyGeometry() {
  if (BODY_GEO) return BODY_GEO;
  const G = {};
  // shirt: from the hem to the collar, with soft folds lower down
  const ys = [-0.231, -0.21, -0.185, -0.15, -0.115, -0.08, -0.045, -0.01, 0.025, 0.06, 0.09, 0.115, 0.135, 0.15, 0.163, 0.175, 0.185, 0.193, 0.200, 0.207, 0.213, 0.219, 0.224, 0.229];
  G.torso = radialLoft(ys.map(y => [y, a => {
    const p = torsoPoint(y, a), f = 1 + fold(a, y, 7, 30, 0.012) * sstep(0.0, -0.19, y) + 0.01 * sstep(-0.21, -0.231, y);
    return [p.x * f, p.z * f, p.y];
  }]), 44, true, false);   // (closed on top, so looking down you never see in at the collar)
  // a ribbed collar band round the neck opening
  // a ribbed crew collar standing up round the neck
  G.collar = radialLoft([0.0, 0.006, 0.012, 0.017, 0.019].map((h, j) => [NECK_Y - 0.004 + h, a => { const r = 1 + [0.02, 0.05, 0.05, 0.035, 0.0][j]; const p = torsoPoint(NECK_Y - 0.004, a); return [p.x * r * 0.97, (p.z - 0.004) * r * 0.97 + 0.004, p.y + h]; }]), 40);
  // neck: unit length along +Y, base flaring into the shoulders
  G.neck = radialLoft([-0.5, -0.42, -0.3, -0.1, 0.1, 0.3, 0.5].map((y, j) => [y, a => { const r = 0.052 + 0.016 * sstep(-0.3, -0.5, y); return [Math.sin(a) * r * 1.05, -Math.cos(a) * r * (1 - 0.06 * Math.cos(a))]; }]), 20);
  // upper sleeve: shoulder (y -0.5) to elbow (y 0.5); a rounded cap round the shoulder joint
  const L1 = 0.30, capH = 0.034 / L1;
  const up = [];
  for (let k = 0; k < 5; k++) { const ang = k / 5 * Math.PI / 2; up.push([-0.5 - Math.cos(ang) * capH * 0.9, Math.sin(ang) * 0.999 + 0.001, 0]); }
  for (let k = 0; k <= 10; k++) up.push([-0.5 + k / 10, 1, k / 10]);
  G.upper = radialLoft(up.map(([y, rr, t]) => [y, a => {
    // deltoid over the top, biceps in front, triceps behind, narrowing to the elbow (a = 0 is the back of the arm)
    const c = Math.cos(a), del = Math.exp(-(((t - 0.1) / 0.17) ** 2)) * (0.6 + 0.4 * Math.abs(Math.sin(a)));
    const bi = Math.exp(-(((t - 0.55) / 0.2) ** 2)) * Math.max(0, -c) ** 1.5, tri = Math.exp(-(((t - 0.38) / 0.22) ** 2)) * Math.max(0, c) ** 2;
    const r = (0.047 - 0.007 * t + 0.006 * del + 0.006 * bi + 0.005 * tri + 0.003 * Math.max(0, c) ** 4 * sstep(0.85, 1, t) + fold(a, t, 5, 9, 0.0022) * t) * rr;
    return [Math.sin(a) * r, -Math.cos(a) * r * 0.94];
  }]), 22, false, false);
  // forearm sleeve, pushed up: elbow (y -0.5) to about halfway down the forearm, bunched in rolls, open at the end
  const fr = [];
  for (let k = 0; k < 5; k++) { const ang = k / 5 * Math.PI / 2; fr.push([-0.5 - Math.cos(ang) * 0.045 / 0.265 * 0.9, Math.sin(ang) * 0.999 + 0.001, -1]); }
  const end = 0.05;
  for (let k = 0; k <= 14; k++) fr.push([-0.5 + k / 14 * (end + 0.5), 1, k / 14]);
  G.fore = radialLoft(fr.map(([y, rr, t]) => [y, a => {
    const roll = t < 0 ? 0 : 0.003 * Math.max(0, Math.sin(t * Math.PI * 3.2 + Math.sin(a * 2) * 0.8)) * sstep(0.2, 0.6, t);
    const r = ((t < 0 ? 0.047 : 0.047 - 0.004 * t) + roll + fold(a, t, 4, 7, 0.002)) * rr;
    return [Math.sin(a) * r * 1.06, -Math.cos(a) * r * 0.92];
  }]), 22, false, false);
  // the turned-back cuff at the sleeve's end, open
  G.cuffRoll = radialLoft([end - 0.07, end - 0.035, end - 0.012, end].map((y, j) => [y, a => { const r = 0.046 + [0.0, 0.003, 0.0025, -0.002][j]; return [Math.sin(a) * r * 1.06, -Math.cos(a) * r * 0.92]; }]), 22);
  // jeans: the hips piece from the waistband to the crotch
  const hy = [0.075, 0.06, 0.03, 0.0, -0.03, -0.06, -0.085, -0.105, -0.12];
  G.hips = radialLoft(hy.map(y => [y, a => {
    const hw = 0.147 + 0.020 * sstep(0.07, -0.04, y) - 0.040 * sstep(-0.075, -0.125, y), hd = 0.100 + 0.008 * sstep(0.06, -0.03, y) - 0.025 * sstep(-0.06, -0.12, y);
    const c = Math.cos(a), sn = Math.sin(a), e = 2 / 2.5;
    let x = Math.sign(sn) * Math.abs(sn) ** e * hw, z = -Math.sign(c) * Math.abs(c) ** e * hd;
    if (c < 0) z += 0.012 * c * c * sstep(0.04, -0.04, y) * sstep(-0.12, -0.06, y);   // seat
    return [x, z];
  }]), 40, false, true);
  { const U = G.hips.attributes.uv; for (let i = 0; i < U.count; i++) U.setY(i, U.getY(i) * 0.22); }
  // legs: unit length, hip (y -0.5) to knee (y 0.5) and knee to ankle
  G.thigh = radialLoft([-0.62, -0.5, -0.35, -0.15, 0.05, 0.25, 0.42, 0.5, 0.58].map((y, j) => [y, a => {
    const t = clamp((y + 0.5), 0, 1), r = 0.073 - 0.018 * t + fold(a, y, 3, 6, 0.0018) - (y > 0.5 ? 0.006 * (y - 0.5) / 0.08 : 0) - (y < -0.5 ? 0.02 * (-0.5 - y) / 0.12 : 0);
    return [Math.sin(a) * r, -Math.cos(a) * r * 0.96 - 0.004 * Math.max(0, Math.cos(a)) * (1 - t)];
  }]), 24, false, false);
  G.shin = radialLoft([-0.56, -0.5, -0.3, -0.1, 0.1, 0.3, 0.42, 0.5, 0.56, 0.62, 0.68].map(y => [y, a => {
    const t = clamp(y + 0.5, 0, 1), stack = y > 0.3 ? 0.004 * Math.max(0, Math.sin((y - 0.3) * 70 + a * 2)) : 0;
    const r = 0.056 - 0.006 * t + stack + fold(a, y, 3, 8, 0.0015) + (y > 0.5 ? 0.004 : 0);
    return [Math.sin(a) * r, -Math.cos(a) * r * 0.97];
  }]), 22, false, false);
  // work boots: foot frame (origin 6 cm ahead of the ankle, sole at y -0.04, toe along -Z)
  const bootRing = (z) => {
    const t = (z + 0.19) / 0.31;   // 0 at the toe, 1 at the heel
    const w = 0.040 + 0.012 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) - 0.006 * sstep(0.7, 1.0, t);
    const top = -0.04 + 0.050 + 0.025 * sstep(0.05, 0.55, t) + 0.018 * sstep(0.45, 0.75, t);
    return { w, top, bot: -0.033 };
  };
  const bz = []; for (let k = 0; k <= 16; k++) bz.push(-0.19 + k / 16 * 0.31);
  G.boot = radialLoft(bz.map(z => [z, a => {
    const { w, top, bot } = bootRing(z), c = Math.cos(a), sn = Math.sin(a), up = c > 0;
    const t = (z + 0.19) / 0.31, round = 0.9 + 0.1 * (1 - t);
    const y = up ? bot + (top - bot) * (0.5 + 0.5 * Math.abs(c) ** 0.7 * round) : bot + (top - bot) * 0.5 * (1 - Math.abs(c) ** 4);
    return [sn * w * (up ? 1 : 1.02), z, y];
  }]), 24, true, true);
  // rotate: the loft ran along y; it should run along z, which radialLoft's [x, z, y] did directly, so swap axes
  { const P = G.boot.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); P.setXYZ(i, x, z, y); } G.boot.computeVertexNormals(); }
  // the shaft round the ankle
  G.shaft = radialLoft([0.0, 0.03, 0.06, 0.09, 0.105].map(y => [y, a => { const r = 0.050 + 0.004 * (y / 0.105); return [Math.sin(a) * r * 1.0, -Math.cos(a) * r * 1.08 + 0.058]; }]), 22, false, false);
  // the sole: a slab under it all, a heel at the back
  {
    const sh = new THREE.Shape(); const pts = [];
    for (let k = 0; k <= 20; k++) { const z = -0.195 + k / 20 * 0.32, { w } = bootRing(Math.min(0.12, z)); pts.push(new THREE.Vector2(w + 0.004, z)); }
    for (let k = 20; k >= 0; k--) { const z = -0.195 + k / 20 * 0.32, { w } = bootRing(Math.min(0.12, z)); pts.push(new THREE.Vector2(-w - 0.004, z)); }
    sh.setFromPoints(pts);
    G.sole = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1, curveSegments: 4 }).rotateX(Math.PI / 2).translate(0, -0.03, 0);
    const P = G.sole.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i); if (z < -0.15) P.setY(i, P.getY(i) + 0.25 * (z + 0.15) ** 2 * 6); }
    G.sole.computeVertexNormals();
    G.heel = new THREE.BoxGeometry(0.084, 0.012, 0.08).translate(0, -0.047, 0.08);
  }
  // laces: crossing ties up the front of the boot
  {
    const parts = [];
    for (let k = 0; k < 6; k++) {
      const z = -0.06 + k * 0.02, y = -0.04 + 0.07 + k * 0.009 + (k > 3 ? 0.012 : 0);
      for (const s of [-1, 1]) parts.push(tubeThrough([v3(-0.016 * s, y, z), v3(0, y + 0.004, z + 0.01), v3(0.016 * s, y + 0.006, z + 0.02)], 0.0016, 6, 4));
    }
    G.laces = mergeGeos(parts.map(x => (x.deleteAttribute('uv'), x)));
  }
  return BODY_GEO = G;
}

const SKIN_FLAT = 0xd8ab8a;   // the neck: plain skin, close to the hands' and the remote faces' tone
// opts: { shirt: hex (default dark grey), pants: hex, boots: hex, glove, gloveColor, items, tone }
export function makeBody(opts = {}) {
  const G = bodyGeometry();
  const g = new THREE.Group(); g.visible = false; g.name = 'body';
  // each part its own material (main.js stains them one by one); pictures shared
  const shirtTex = shirtMap();
  const cloth = (bump, scale) => new THREE.MeshStandardMaterial({ color: opts.shirt ?? 0x3a3f47, map: shirtTex, bumpMap: bump, bumpScale: scale, roughness: 0.92, metalness: 0, envMap: ENV, envMapIntensity: 0.15 });
  const shirt = cloth(shirtFolds(), 3.0), sleeveMat = cloth(sleeveFolds(), 3.0);
  const denim = (bump) => new THREE.MeshStandardMaterial({ color: opts.pants ?? 0xffffff, map: denimMap(), bumpMap: bump, bumpScale: 2.5, roughness: 0.95, metalness: 0, envMap: ENV, envMapIntensity: 0.12 });
  const pants = denim(jeansFolds()), shinMat = denim(shinFolds());
  const boot = new THREE.MeshStandardMaterial({ color: opts.boots ?? 0xffffff, map: bootMap(), bumpMap: nap(), bumpScale: 0.3, roughness: 0.55, metalness: 0, envMap: ENV, envMapIntensity: 0.4 });
  const sole = new THREE.MeshStandardMaterial({ color: 0x1b1a19, roughness: 0.8, envMap: ENV, envMapIntensity: 0.2 });
  const lace = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.85 });
  const neckMat = new THREE.MeshStandardMaterial({ color: (opts.neckColor ?? SKIN_FLAT), roughness: 0.62, metalness: 0, envMap: ENV, envMapIntensity: 0.2 });
  const torso = new THREE.Group(); torso.name = 'torso';
  const shirtBody = new THREE.Mesh(G.torso, shirt); shirtBody.name = 'shirt';
  const collar = new THREE.Mesh(G.collar, shirt); collar.name = 'collar';
  torso.add(shirtBody, collar);
  const neckFrame = new THREE.Group(); neckFrame.name = 'neckFrame'; neckFrame.position.set(0, NECK_Y, 0.004); torso.add(neckFrame);
  const hips = new THREE.Mesh(G.hips, pants); hips.name = 'hips';
  const neck = new THREE.Mesh(G.neck, neckMat); neck.name = 'neck'; neck.visible = false;
  g.add(torso, hips, neck);
  const limb = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; g.add(m); return m; };
  const arms = [0, 1].map(i => {
    const up = limb(G.upper, sleeveMat, 'upperArm'), fo = limb(G.fore, sleeveMat, 'foreSleeve');
    const roll = new THREE.Mesh(G.cuffRoll, sleeveMat); roll.name = 'cuffRoll'; fo.add(roll);
    return [up, fo];
  });
  const legs = [0, 1].map(() => [limb(G.thigh, pants, 'thigh'), limb(G.shin, shinMat, 'shin')]);
  const feet = [0, 1].map(() => {
    const f = new THREE.Mesh(G.boot, boot); f.name = 'boot'; g.add(f);
    const sh = new THREE.Mesh(G.shaft, boot); sh.name = 'shaft'; f.add(sh);
    for (const [geo, m] of [[G.sole, sole], [G.heel, sole], [G.laces, lace]]) f.add(new THREE.Mesh(geo, m));
    return f;
  });
  const body = {
    g, torso, hips, neck, neckFrame, feet, wrists: [], arms, legs, shirt, pants, boot, neckMat,
    phase: 0, speed: 0, last: new V3(), opts: { ...opts },
    spareHands: [], stumps: null, elbows: [new V3(), new V3()], shoulders: [new V3(), new V3()], neckBase: new V3(),
  };
  // the arms' own hands, shown when nothing holds that arm up (a desktop player's free hand)
  body.spareHands = ['left', 'right'].map(side => { const h = buildHand(side, { glove: opts.glove, gloveColor: opts.gloveColor, tone: opts.tone }); h.visible = false; h.userData.pose(0.3, 0.35); g.add(h); return h; });
  if (opts.items) body.undress = dressPlayer({ body, left: null, right: null }, opts.items);
  // the spare hands wear the same gloves as the player's own
  body.setGlove = (id, color) => { for (const h of body.spareHands) h.userData.setGlove(id, color); };
  body.dispose = () => { for (const m of [shirt, sleeveMat, pants, shinMat, boot, sole, lace, neckMat]) m.dispose(); body.undress?.(); for (const h of body.spareHands) h.userData.dispose(); };
  return body;
}

// aim a unit-length limb from a to b, with its sides facing `side` (so cloth seams don't spin)
const lm = new THREE.Matrix4(), lx = new V3(), ly = new V3(), lz = new V3();
function placeLimb(m, a, b, side) {
  m.position.addVectors(a, b).multiplyScalar(0.5);
  ly.subVectors(b, a); const L = Math.max(0.01, ly.length()); ly.divideScalar(L);
  lx.copy(side).addScaledVector(ly, -side.dot(ly));
  if (lx.lengthSq() < 1e-6) lx.set(1, 0, 0).addScaledVector(ly, -ly.x);
  lx.normalize(); lz.crossVectors(lx, ly);
  m.quaternion.setFromRotationMatrix(lm.makeBasis(lx, ly, lz));
  m.scale.set(1, L, 1);
}
// elbow / knee for a two-part limb from root S to end H, bending toward `bend`
function joint(S, H, L1, L2, bend, out) {
  const d = Math.min(L1 + L2 - 0.001, Math.max(0.01, S.distanceTo(H)));
  tv.subVectors(H, S).normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  tw.copy(bend).addScaledVector(tv, -bend.dot(tv)).normalize();
  return out.copy(S).addScaledVector(tv, a).addScaledVector(tw, hh);
}
export const NECK_DROP = 0.20, TORSO_DROP = 0.226, HIP_DROP = 0.53;
const pb = { f: new V3(), r: new V3(), n: new V3(), hip: new V3(), foot: new V3(), knee: new V3(), sh: new V3(), H: new V3(), el: new V3(), w: new V3(), t: new V3(), q: new Q(), q2: new Q(), m: new THREE.Matrix4(), bend: new V3() };
// Lay the body out under a head. Same inputs as main.js's poseBody:
// head (eye point, world), yaw, handFor(side: -1 left, 1 right) -> { glove: hand root from buildHand, side } or null
// (then that arm hangs with the body's own spare hand), floorY, grounded. body.inj = injuries like main.js.
export function poseBody(body, head, yaw, handFor, floorY, grounded) {
  const fwd = pb.f.set(-Math.sin(yaw), 0, -Math.cos(yaw)), right = pb.r.set(Math.cos(yaw), 0, -Math.sin(yaw));
  // real proportions: the base of the neck 20 cm under the eyes, hip joints 53 cm under that
  const neck = pb.n.copy(head).addScaledVector(UPv, -NECK_DROP).addScaledVector(fwd, -0.07);
  body.neckBase.copy(neck).addScaledVector(UPv, -0.03);
  pb.q.setFromAxisAngle(UPv, yaw);
  body.torso.position.copy(neck).addScaledVector(UPv, -TORSO_DROP); body.torso.quaternion.copy(pb.q);
  body.hips.position.copy(neck).addScaledVector(UPv, -HIP_DROP + 0.06); body.hips.quaternion.copy(pb.q);
  // walking: stride with how fast the head moves across the floor
  const dt = 1 / 72, moved = Math.hypot(head.x - body.last.x, head.z - body.last.z);
  body.last.copy(head);
  body.speed += (Math.min(4, moved / dt) - body.speed) * 0.15;
  const walking = body.speed > 0.25 && grounded;
  body.phase += walking ? moved * 6.5 : 0;
  const stride = walking ? Math.min(0.28, body.speed * 0.12) : 0;
  const inj = body.inj, sides = ['l', 'r'];
  body.stumps ??= [0, 1].map(() => { const m = new THREE.Mesh(stumpGeos[0], stumpMats[0]); m.scale.setScalar(0.043); m.visible = false; body.g.add(m); return m; });
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1, swing = Math.sin(body.phase + i * Math.PI);
    // legs
    const hip = pb.hip.copy(neck).addScaledVector(UPv, -HIP_DROP).addScaledVector(right, side * 0.086);
    const lift = Math.max(0, swing) * stride * 0.5;
    const foot = pb.foot.set(hip.x, floorY + 0.08 + lift, hip.z).addScaledVector(fwd, 0.04 + swing * stride).addScaledVector(right, side * 0.01);
    const knee = joint(hip, foot, 0.44, 0.44, pb.bend.copy(fwd).addScaledVector(right, side * 0.08), pb.knee);
    if (inj?.[sides[i] + 'l']?.broken) knee.addScaledVector(fwd, -0.13).addScaledVector(right, side * 0.07);
    placeLimb(body.legs[i][0], hip, knee, right); placeLimb(body.legs[i][1], knee, foot, right);
    const f = body.feet[i];
    f.position.copy(foot).addScaledVector(fwd, 0.06).setY(floorY + 0.04 + lift * 0.6);
    f.quaternion.copy(pb.q).multiply(pb.q2.setFromAxisAngle(pb.t.set(1, 0, 0), walking ? -swing * 0.25 * Math.min(1, stride * 6) : 0));
    // arms reach to the hands; a free arm hangs at the side with the body's own hand
    const sh = pb.sh.copy(neck).addScaledVector(UPv, -0.075).addScaledVector(right, side * 0.168);
    const arm = inj?.[sides[i] + 'a'];
    if (arm?.out) sh.addScaledVector(UPv, -0.06).addScaledVector(right, side * 0.035).addScaledVector(fwd, 0.04);
    body.shoulders[i].copy(sh);
    const hand = handFor(side), spare = body.spareHands[i], off = !!arm?.off;
    let H, g = null, hs = 1;
    if (hand) {
      g = hand.glove; hs = hand.side === 'left' ? 1 : -1;
      g.updateMatrixWorld(true);
      H = pb.H.copy(g.userData.wristPoint ?? tv.set(-hs * 0.012, -0.03, 0.125)).applyMatrix4(g.matrixWorld);
    } else {
      H = pb.H.copy(sh).addScaledVector(UPv, -0.56).addScaledVector(right, side * 0.028).addScaledVector(fwd, 0.03 - swing * stride * 0.4);
    }
    const elbow = joint(sh, H, 0.30, 0.265, pb.bend.copy(UPv).multiplyScalar(-0.6).addScaledVector(right, side * 0.5).addScaledVector(fwd, -0.3), pb.el);
    if (arm?.broken > 0 || arm?.broken === true) elbow.addScaledVector(UPv, 0.11).addScaledVector(right, -side * 0.09);
    body.elbows[i].copy(elbow);
    placeLimb(body.arms[i][0], sh, elbow, right);
    // the sleeve's flat sides follow the forearm (the hand's own sideways axis when there is one)
    const foreSide = g ? pb.t.set(1, 0, 0).applyQuaternion(g.getWorldQuaternion(pb.q2)) : right;
    placeLimb(body.arms[i][1], elbow, H, foreSide);
    body.arms[i][1].visible = !off;
    body.stumps[i].visible = off;
    if (off) { body.stumps[i].position.copy(elbow); body.stumps[i].quaternion.setFromUnitVectors(UPv, tv.subVectors(elbow, sh).normalize()); }
    if (hand) { spare.visible = false; g.userData.setElbow?.(elbow); }
    else {
      // hang the spare hand: its forearm up toward the elbow, palm toward the leg
      spare.visible = body.g.visible && !off;
      lz.subVectors(elbow, H).normalize(); lx.copy(right).addScaledVector(lz, -right.dot(lz)).normalize(); ly.crossVectors(lz, lx);
      spare.quaternion.setFromRotationMatrix(pb.m.makeBasis(lx, ly, lz));
      spare.position.copy(H).sub(tv.copy(spare.userData.wristPoint).applyQuaternion(spare.quaternion));
      spare.updateMatrixWorld(true);
      spare.userData.setElbow(elbow);
    }
  }
}

// ================================================================ the head
// A sculpted adult head and neck, made like the hands: an implicit surface (skull, face,
// brow, cheekbones, jaw, nose, lips, eyelids, ears, neck) turned into triangles once,
// skinned to three bones (head, neck base, jaw), painted on the GPU. Separate meshes for
// the eyes, the inside of the mouth and the hair.
// Frames:  K (skull frame, used inside): origin mid-skull at eye height, eyes at (+-0.032, 0, -0.074).
//          H (the head object's own frame, what main.js places): origin 0.11 below and 0.085
//          behind the eyes (where main.js puts the head centre), -Z where the face looks.
const K2H = new V3(0, 0.11, -0.085 + 0.0865);   // K origin in H (the eye front sits 0.085 ahead of H)
const EYE_C = 0.032, EYE_Z = -0.074, EYE_R = 0.0118;
let headPrims = null;
function buildHeadPrims() {
  if (headPrims) return headPrims;
  headPrims = []; PRIMS = headPrims;
  const Y = v3(0, 1, 0), F = v3(0, 0, -1);
  // brow ridge, cheekbones, jaw, chin, nose, lips
  seg(v3(-0.044, 0.014, -0.083), v3(0.044, 0.014, -0.083), 0.0075, 0.0075, Y, 0.65, 0.012);
  ell(v3(0, 0.018, -0.090), [0.016, 0.010, 0.008], F, Y, 0.010);
  for (const s of [-1, 1]) {
    ell(v3(s * 0.045, -0.018, -0.060), [0.020, 0.013, 0.022], v3(s * 0.4, 0, -1), Y, 0.024);
    seg(v3(s * 0.056, -0.072, 0.006), v3(s * 0.022, -0.104, -0.066), 0.0150, 0.0130, Y, 0.85, 0.018);
    seg(v3(s * 0.058, -0.030, 0.010), v3(s * 0.054, -0.070, 0.004), 0.010, 0.0125, F, 0.8, 0.014);
  }
  ell(v3(0, -0.106, -0.072), [0.025, 0.016, 0.018], F, Y, 0.014);
  ell(v3(0, -0.068, -0.030), [0.057, 0.044, 0.060], F, Y, 0.03);
  for (const s of [-1, 1]) ell(v3(s * 0.040, -0.052, -0.066), [0.020, 0.022, 0.020], F, Y, 0.02);
  // the nose: bridge, tip, wings
  seg(v3(0, -0.002, -0.090), v3(0, -0.037, -0.111), 0.0062, 0.0092, F, 0.95, 0.006);
  ell(v3(0, -0.041, -0.108), [0.0105, 0.0095, 0.0105], F, Y, 0.005);
  for (const s of [-1, 1]) ell(v3(s * 0.0125, -0.046, -0.097), [0.0078, 0.0068, 0.0088], F, Y, 0.004);
  // the mouth: muzzle, upper and lower lip
  ell(v3(0, -0.064, -0.074), [0.033, 0.027, 0.030], F, Y, 0.016);
  ell(v3(0, -0.0625, -0.0945), [0.0235, 0.0058, 0.0085], F, Y, 0.004);
  ell(v3(0, -0.0745, -0.0915), [0.0215, 0.0068, 0.009], F, Y, 0.004);
  // the neck, and the cords running down its front
  seg(v3(0, -0.04, 0.014), v3(0, -0.228, -0.006), 0.061, 0.066, F, 0.90, 0.03);
  for (const s of [-1, 1]) seg(v3(s * 0.052, -0.045, 0.028), v3(s * 0.013, -0.215, -0.046), 0.010, 0.0085, v3(s, 0, 0), 0.8, 0.014);
  ell(v3(0, -0.138, -0.050), [0.010, 0.012, 0.008], F, Y, 0.010);
  PRIMS = prims;
  return headPrims;
}
const smaxE = (d, e, k) => smax(d, -e, k);
const ellD = (x, y, z, rx, ry, rz) => { const X = x / rx, Y = y / ry, Z = z / rz, k0 = Math.sqrt(X * X + Y * Y + Z * Z), k1 = Math.sqrt(X * X / (rx * rx) + Y * Y / (ry * ry) + Z * Z / (rz * rz)); return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry, rz); };
const lidU = xl => 0.0041 - 0.0098 * (xl / 0.016) ** 2 + 0.0014 * (xl / 0.016);
const lidL = xl => -0.0050 + 0.0062 * (xl / 0.016) ** 2 + 0.0008 * (xl / 0.016);
export function headSDF(x, y, z) {
  const P = headPrims;
  // skull and the mass of the face
  let d = ellD(x, y - 0.026, z - 0.006, 0.075, 0.093, 0.102);
  d = smin(d, ellD(x, y + 0.030, z + 0.030, 0.061, 0.074, 0.062), 0.03);
  for (let i = 0; i < P.length; i++) { const q = P[i]; const lb = hyp3(x - q.cx, y - q.cy, z - q.cz) - q.R * 1.2; if (lb > d + q.k) continue; d = smin(d, primDist(q, x, y, z), q.k); }
  const ax = Math.abs(x);
  // eye sockets, then the lids round the eyeballs
  d = smaxE(d, ellD(ax - EYE_C, y, z + 0.085, 0.0156, 0.0115, 0.012), 0.004);
  const xl = ax - EYE_C, sph = hyp3(xl, y, z - EYE_Z) - 0.0136;
  const lids = Math.min(Math.max(sph, lidU(xl) - y), Math.max(sph, y - lidL(xl)));
  d = smin(d, Math.max(lids, Math.abs(xl) - 0.0168), 0.0022);
  // mouth line, nostrils
  d = smaxE(d, ellD(x, y + 0.0685, z + 0.101, 0.0245, 0.0011, 0.010), 0.0012);
  d = smaxE(d, ellD(ax - 0.0072, y + 0.0505, z + 0.1035, 0.0036, 0.0024, 0.0055), 0.0018);
  // ears: a flat shell with a bowl, tilted back
  {
    const ex = ax - 0.072, ey = y + 0.004, ez = z - 0.012, c = Math.cos(0.26), s = Math.sin(0.26), ry = ey * c - ez * s, rz = ey * s + ez * c;
    let e = ellD(ex - 0.004, ry, rz, 0.0075, 0.031, 0.0185);
    e = smaxE(e, ellD(ex - 0.0085, ry + 0.004, rz + 0.001, 0.005, 0.017, 0.010), 0.002);
    e = smin(e, ellD(ex - 0.001, ry, rz + 0.012, 0.007, 0.012, 0.007), 0.004);
    d = smin(d, e, 0.006);
  }
  // the neck is cut off flat where it goes into the collar
  return Math.max(d, -0.232 - y);
}

let HEAD_SHAPE = null;
function headShape() {
  if (HEAD_SHAPE) return HEAD_SHAPE;
  buildHeadPrims();
  const key = 'goreLabHeadShape:' + (() => { const str = JSON.stringify([3, headPrims.map(q => [q.ax, q.ay, q.az, q.k, q.R])]) + headSDF.toString() + buildHeadPrims.toString() + headShape.toString(); let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); })();
  const c = loadShape(key); if (c) return HEAD_SHAPE = c;
  const t0 = performance.now();
  const raw = surfaceNets(headSDF, v3(-0.095, -0.236, -0.13), v3(0.095, 0.13, 0.12), 0.0021);
  project(headSDF, raw.pos, 2); orient(raw.pos, raw.idx);
  const sm = simplify(raw.pos, raw.idx, 4900);
  project(headSDF, sm.pos, 4);
  const nrm = new Float32Array(sm.pos.length), g = [0, 0, 0];
  for (let v = 0; v < sm.pos.length; v += 3) { sdfGrad(headSDF, sm.pos[v], sm.pos[v + 1], sm.pos[v + 2], g); nrm[v] = g[0]; nrm[v + 1] = g[1]; nrm[v + 2] = g[2]; }
  HEAD_SHAPE = { pos: new Float32Array(sm.pos), nrm, idx: sm.idx, ms: performance.now() - t0 };
  saveShape(key, HEAD_SHAPE);
  return HEAD_SHAPE;
}
// hair: a shell over the scalp, thick on the crown, thinning toward the hairline
const HAIRLINE = (x, y, z) => {
  // > 0 where hair grows (skull frame)
  const front = y - 0.046 - 9 * x * x;                                                  // forehead line, receding at the temples
  const sides = y - 0.020 + 0.45 * Math.max(0, -z - 0.02);                               // above the ears
  const back = y + 0.085 - 0.15 * Math.max(0, z);                                       // down to the nape
  const ear = hyp3((Math.abs(x) - 0.07) / 0.02, (y + 0.004) / 0.04, (z - 0.012) / 0.03) - 1;
  return Math.min(z < -0.035 ? front : Math.max(Math.min(front, sides), z > 0.02 ? back : -1), ear * 0.03) ;
};
function hairSDF(x, y, z, thick) {
  const h = headSDF(x, y, z), m = HAIRLINE(x, y, z);
  const t = thick * (0.4 + 0.6 * sstep(0.0, 0.035, m)) * (0.5 + 0.5 * sstep(-0.07, 0.08, y));
  return Math.max(h - t, Math.max(-h - 0.004, -m - 0.008));
}
let HAIR_SHAPE = {};
function hairShape(style) {
  if (HAIR_SHAPE[style]) return HAIR_SHAPE[style];
  const thick = style === 'long' ? 0.014 : 0.0065;
  const f = (x, y, z) => hairSDF(x, y, z, thick);
  const key = 'goreLabHair-' + style + ':' + (() => { const str = hairSDF.toString() + HAIRLINE.toString() + headSDF.toString() + buildHeadPrims.toString() + headShape.toString(); let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); })();
  const c = loadShape(key); if (c) return HAIR_SHAPE[style] = c;
  const raw = surfaceNets(f, v3(-0.1, -0.09, -0.13), v3(0.1, 0.14, 0.13), 0.0026);
  project(f, raw.pos, 2); orient(raw.pos, raw.idx);
  const sm = simplify(raw.pos, raw.idx, 1800);
  project(f, sm.pos, 3);
  const nrm = new Float32Array(sm.pos.length), g = [0, 0, 0];
  for (let v = 0; v < sm.pos.length; v += 3) { sdfGrad(f, sm.pos[v], sm.pos[v + 1], sm.pos[v + 2], g); nrm[v] = g[0]; nrm[v + 1] = g[1]; nrm[v + 2] = g[2]; }
  const out = { pos: new Float32Array(sm.pos), nrm, idx: sm.idx };
  saveShape(key, out);
  return HAIR_SHAPE[style] = out;
}

// charts for a head-like shape: unrolled round the vertical axis (seam at the back), a cap on
// top, one under the chin, and each ear seen from the side
function headCharts(pos, nrm, idx, earCharts = true) {
  const nt = idx.length / 3, chartOf = new Uint8Array(nt), P = new V3(), N = new V3(), A = new V3();
  for (let t = 0; t < nt; t++) {
    P.set(0, 0, 0); N.set(0, 0, 0);
    for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k]; P.x += pos[v * 3] / 3; P.y += pos[v * 3 + 1] / 3; P.z += pos[v * 3 + 2] / 3; N.x += nrm[v * 3]; N.y += nrm[v * 3 + 1]; N.z += nrm[v * 3 + 2]; }
    N.normalize();
    const ear = earCharts && Math.abs(P.x) > 0.064 && P.y > -0.045 && P.y < 0.035 && P.z > -0.025 && P.z < 0.045;
    chartOf[t] = ear ? (P.x > 0 ? 3 : 4) : N.y > 0.72 && P.y > 0.06 ? 1 : N.y < -0.55 && P.y < -0.06 && P.y > -0.2 ? 2 : 0;
  }
  const TAU = Math.PI * 2, RC = 0.085;
  const proj = (ch, p) => ch === 0 ? [Math.atan2(p.x, -p.z) * RC, p.y] : ch === 1 ? [p.x, p.z] : ch === 2 ? [-p.x, p.z] : ch === 3 ? [-p.z, p.y] : [p.z, p.y];
  const corners = new Float64Array(nt * 6), box = Array.from({ length: 5 }, () => [Infinity, Infinity, -Infinity, -Infinity]);
  for (let t = 0; t < nt; t++) {
    const ch = chartOf[t], uv = [0, 1, 2].map(k => { const v = idx[t * 3 + k]; return proj(ch, A.set(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2])); });
    if (ch === 0) { const us = uv.map(q => q[0]); if (Math.max(...us) - Math.min(...us) > Math.PI * RC) for (const q of uv) if (q[0] < 0) q[0] += TAU * RC; }
    for (let k = 0; k < 3; k++) { corners[t * 6 + k * 2] = uv[k][0]; corners[t * 6 + k * 2 + 1] = uv[k][1]; const b = box[ch]; b[0] = Math.min(b[0], uv[k][0]); b[1] = Math.min(b[1], uv[k][1]); b[2] = Math.max(b[2], uv[k][0]); b[3] = Math.max(b[3], uv[k][1]); }
  }
  // fixed layout: the unrolled head across the top, the small charts in a row under it
  const used = [0, 1, 2, 3, 4].filter(c => box[c][0] < Infinity), pad = 6;
  let D = 4000, spots;
  for (let it = 0; it < 40; it++) {
    spots = {}; let x = 0, y = 0, rowH = 0, ok = true;
    for (const c of used) { const w = (box[c][2] - box[c][0]) * D + pad * 2, h = (box[c][3] - box[c][1]) * D + pad * 2; if (x + w > ATLAS) { x = 0; y += rowH; rowH = 0; } if (x + w > ATLAS || y + h > ATLAS) { ok = false; break; } spots[c] = [x + pad, y + pad]; x += w; rowH = Math.max(rowH, h); }
    if (ok) break; D *= 0.95;
  }
  const key = new Map(), oP = [], oN = [], oUV = [], src = [], oI = new Uint32Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const ch = chartOf[t];
    for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k], u0 = corners[t * 6 + k * 2], v0 = corners[t * 6 + k * 2 + 1], kk = v * 16 + ch * 2 + (ch === 0 && u0 > Math.PI * RC ? 1 : 0);
      let id = key.get(kk);
      if (id === undefined) { id = src.length; key.set(kk, id); src.push(v); oP.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); oN.push(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]); oUV.push((spots[ch][0] + (u0 - box[ch][0]) * D) / ATLAS, (spots[ch][1] + (v0 - box[ch][1]) * D) / ATLAS); }
      oI[t * 3 + k] = id;
    }
  }
  return { pos: new Float32Array(oP), nrm: new Float32Array(oN), uv: new Float32Array(oUV), idx: oI, src, D };
}
function sdfAO(f, pos, nrm, step = 0.004, k = 50) {
  const out = new Float32Array(pos.length / 3);
  for (let v = 0; v < out.length; v++) {
    let occ = 0;
    for (let i = 1; i <= 5; i++) { const dd = i * step; occ += (dd - Math.max(0, f(pos[v * 3] + nrm[v * 3] * dd, pos[v * 3 + 1] + nrm[v * 3 + 1] * dd, pos[v * 3 + 2] + nrm[v * 3 + 2] * dd))) / 2 ** i; }
    out[v] = clamp(1 - occ * k, 0.3, 1);
  }
  return out;
}
let HEAD_GEO = null;
function headGeometry() {
  if (HEAD_GEO) return HEAD_GEO;
  const s = headShape(), ch = headCharts(s.pos, s.nrm, s.idx), n = ch.src.length;
  const ao = sdfAO(headSDF, ch.pos, ch.nrm);
  // bones: 0 head, 1 neck base, 2 jaw
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    const x = ch.pos[v * 3], y = ch.pos[v * 3 + 1], z = ch.pos[v * 3 + 2];
    const neck = sstep(-0.115, -0.205, y + 0.25 * Math.max(0, -z - 0.03));
    // the jaw: below the mouth line, rising toward the ear, and fading out down the neck
    const jl = y + 0.0688 + 0.30 * Math.max(0, z + 0.075) ** 1.0 * 0.9;
    const atLips = Math.abs(x) < 0.027 && z < -0.078;
    let jaw = (atLips ? sstep(0.0004, -0.0012, jl) : sstep(0.0015, -0.006, jl)) * sstep(0.03, -0.01, z) * (1 - sstep(-0.11, -0.135, y)) * (Math.abs(x) < 0.07 ? 1 : 0);
    jaw *= 1 - neck;
    si.set([0, 1, 2, 0], v * 4); sw.set([1 - neck - jaw, neck, jaw, 0], v * 4);
  }
  // part the lips: drop the triangles that join the upper lip to the lower one, so the mouth can open
  const keep = [];
  for (let t = 0; t < ch.idx.length; t += 3) {
    let lo = 0, hi = 0, front = true;
    for (let k = 0; k < 3; k++) { const v = ch.idx[t + k]; if (sw[v * 4 + 2] > 0.5) hi++; else lo++; if (!(Math.abs(ch.pos[v * 3]) < 0.0205 && ch.pos[v * 3 + 2] < -0.08 && Math.abs(ch.pos[v * 3 + 1] + 0.0685) < 0.008)) front = false; }
    if (front && hi && lo) continue;
    keep.push(ch.idx[t], ch.idx[t + 1], ch.idx[t + 2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(ch.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(ch.nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(ch.uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1));
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(keep), 1)); g.computeBoundingSphere();
  return HEAD_GEO = g;
}
const hairGeos = {};
function hairGeometry(style) {
  if (hairGeos[style]) return hairGeos[style];
  const s = hairShape(style), ch = headCharts(s.pos, s.nrm, s.idx, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(ch.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(ch.nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(ch.uv, 2));
  g.setAttribute('aAO', new THREE.BufferAttribute(sdfAO((x, y, z) => headSDF(x, y, z), ch.pos, ch.nrm, 0.003, 20), 1));
  g.setIndex(new THREE.BufferAttribute(ch.idx, 1)); g.computeBoundingSphere();
  return hairGeos[style] = g;
}

// ---------------------------------------------------------------- head pictures
// uTint = hair colour, uVar: 0 bald, 1 buzz cut, 2 short, 3 long (the scalp under it); uTint2.x = stubble amount
const HEAD_RECIPE = `
float lidU(float xl) { return 0.0041 - 0.0098 * pow(xl / 0.016, 2.0) + 0.0014 * (xl / 0.016); }
float lidL(float xl) { return -0.0050 + 0.0062 * pow(xl / 0.016, 2.0) + 0.0008 * (xl / 0.016); }
float hairline(vec3 p) {
  float front = p.y - 0.046 - 9.0 * p.x * p.x;
  float sides = p.y - 0.020 + 0.45 * max(0.0, -p.z - 0.02);
  float back = p.y + 0.085 - 0.15 * max(0.0, p.z);
  float ear = (length(vec3((abs(p.x) - 0.07) / 0.02, (p.y + 0.004) / 0.04, (p.z - 0.012) / 0.03)) - 1.0) * 0.03;
  return min(p.z < -0.035 ? front : max(min(front, sides), p.z > 0.02 ? back : -1.0), ear);
}
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  metal = 0.0; occ = vAO; float h = 0.0;
  float ax = abs(p.x), xl = ax - 0.032;
  vec3 skin = srgb(vec3(214.0, 164.0, 132.0));
  col = skin * (0.93 + 0.12 * fbm(p * 120.0)) * (0.97 + 0.06 * fbm(p * 420.0 + 3.0));
  rough = 0.55 + 0.08 * fbm(p * 300.0);
  // warmth: cheeks, nose and ears redder; around the eyes a touch darker; the neck paler
  float cheek = exp(-pow(length(vec2(ax - 0.042, p.y + 0.028)) / 0.022, 2.0)) * smoothstep(-0.02, -0.06, p.z);
  float nose = exp(-pow(length(vec2(p.x, p.y + 0.038)) / 0.014, 2.0)) * smoothstep(-0.075, -0.1, p.z);
  float earZ = smoothstep(0.064, 0.076, ax) * smoothstep(0.045, 0.02, abs(p.y + 0.004)) * smoothstep(-0.035, -0.005, p.z);
  col = mix(col, col * vec3(1.0, 0.80, 0.76), clamp(cheek * 0.55 + nose * 0.5 + earZ * 0.45, 0.0, 1.0));
  float under = exp(-pow(length(vec2(xl * 0.8, p.y + 0.012)) / 0.010, 2.0)) * smoothstep(-0.05, -0.07, p.z);
  col = mix(col, col * vec3(0.86, 0.78, 0.80), under * 0.5);
  col = mix(col, col * vec3(1.03, 1.0, 1.0), smoothstep(-0.11, -0.16, p.y) * 0.4);
  // lips
  float ym = -0.0685, lx = p.x / 0.024;
  float upT = ym + 0.0078 * (1.0 - lx * lx) + 0.0012 * exp(-pow(abs(p.x) - 0.0045, 2.0) / 0.00001) - 0.0009 * exp(-p.x * p.x / 0.000006);
  float loB = ym - 0.0098 * (1.0 - pow(p.x / 0.022, 2.0));
  float lipM = smoothstep(-0.0008, 0.0006, upT - p.y) * smoothstep(-0.0008, 0.0006, p.y - loB) * step(p.z, -0.085) * step(abs(p.x), 0.026);
  vec3 lipC = srgb(vec3(184.0, 104.0, 98.0)) * (0.92 + 0.12 * fbm(p * 900.0));
  float lipLines = pow(0.5 + 0.5 * sin(p.x * 6.2832 / 0.0011 + 3.0 * vn(p * 800.0)), 6.0) * lipM;
  col = mix(col, lipC * (1.0 - 0.12 * lipLines), lipM);
  rough = mix(rough, 0.38, lipM);
  h -= lipLines * 0.00004;
  // the wet inner faces of the lips (seen when the mouth opens) are dark
  float inner = smoothstep(0.0035, 0.0008, abs(p.y - ym)) * step(abs(p.x), 0.025) * step(p.z, -0.08) * smoothstep(0.35, 0.75, abs(n.y));
  col = mix(col, srgb(vec3(90.0, 30.0, 30.0)), inner); rough = mix(rough, 0.3, inner);
  float mouthLine = exp(-pow((p.y - ym) / 0.0007, 2.0)) * step(abs(p.x), 0.025) * step(p.z, -0.085);
  col *= 1.0 - 0.55 * mouthLine; occ *= 1.0 - 0.5 * mouthLine;
  // eyebrows: short hairs sweeping outward along an arch
  float bx = xl, by = p.y - (0.0165 + 0.0035 * cos((bx - 0.002) / 0.022 * 1.6) - 0.002 * smoothstep(0.0, 0.02, bx));
  float brow = 0.75 * smoothstep(0.0046, 0.0018, abs(by) + 0.0014 * smoothstep(0.0, 0.02, bx)) * smoothstep(-0.021, -0.016, bx) * smoothstep(0.026, 0.020, bx) * step(p.z, -0.07);
  float strands = vn(vec3(bx * 260.0 + by * 900.0, by * 3000.0, p.x > 0.0 ? 1.0 : 5.0));
  vec3 hairC = uTint;
  col = mix(col, hairC * (0.7 + 0.5 * strands), brow * smoothstep(0.35, 0.65, strands + 0.25));
  h += brow * strands * 0.00008;
  // eyelids: lash lines along the lid edges, a crease above
  float onLid = step(abs(xl), 0.018) * step(p.z, -0.074);
  float dU = p.y - lidU(xl), dL = p.y - lidL(xl);
  float lidEnds = smoothstep(0.0165, 0.012, abs(xl));
  float lash = (exp(-pow((dU - 0.0006) / 0.0007, 2.0)) + exp(-pow((dL + 0.0004) / 0.0005, 2.0)) * 0.45) * onLid * lidEnds;
  col = mix(col, vec3(0.02, 0.015, 0.012), clamp(lash, 0.0, 1.0) * 0.9);
  float crease = exp(-pow((dU - 0.0055) / 0.0008, 2.0)) * onLid * smoothstep(0.018, 0.008, abs(xl));
  col *= 1.0 - 0.18 * crease; h -= crease * 0.0002; occ *= 1.0 - 0.3 * crease;
  col = mix(col, col * vec3(0.92, 0.80, 0.80), smoothstep(0.0, 0.004, dU) * smoothstep(0.009, 0.004, dU) * onLid * 0.5);
  // stubble and the scalp under the hair
  float beardZone = smoothstep(-0.03, -0.05, p.y + 0.6 * max(0.0, ax - 0.03)) * smoothstep(-0.16, -0.12, p.y) * (1.0 - lipM) * smoothstep(0.03, 0.0, p.z);
  beardZone *= 1.0 - smoothstep(0.0, 0.004, -(p.y + 0.05) + 0.0) * step(ax, 0.02) * 0.0;
  vec3 dots = vor(p * 2200.0);
  float stub = (1.0 - smoothstep(0.08, 0.3, dots.x)) * beardZone * uTint2.x;
  col = mix(col, col * vec3(0.70, 0.72, 0.76), beardZone * uTint2.x * 0.35);
  col = mix(col, hairC * 0.8, stub * 0.6);
  float hl = hairline(p);
  float scalp = smoothstep(-0.002, 0.006, hl) * (uVar > 0.5 ? 1.0 : 0.0);
  vec3 buzz = mix(col * 0.75, hairC, 0.55 + 0.45 * (1.0 - smoothstep(0.05, 0.35, vor(p * 2600.0).x)));
  // short hair: fine strokes at the hairline, solid hair colour under the shell
  float strk = vn(vec3(p.x * 2600.0, p.y * 300.0, p.z * 2600.0));
  vec3 uhair = mix(col, hairC * (0.6 + 0.5 * strk), smoothstep(0.0, 0.008, hl) * (0.55 + 0.45 * smoothstep(0.3, 0.6, strk)));
  col = mix(col, uVar > 1.5 ? uhair : buzz, scalp);
  rough = mix(rough, 0.75, scalp);
  // the fine surface: pores (most on the nose and cheeks), faint forehead lines
  vec3 c2 = vor(p * 2200.0 + 7.0);
  float pore = (1.0 - smoothstep(0.0, 0.22, c2.x)) * (0.5 + cheek + nose);
  h -= pore * 0.000025 * (1.0 - lipM) + (1.0 - smoothstep(0.0, 0.1, vor(p * 900.0).y)) * 0.00002;
  float fl = pow(0.5 + 0.5 * sin(p.y * 6.2832 / 0.006 + 2.0 * vn(p * 60.0)), 8.0) * smoothstep(0.03, 0.04, p.y) * smoothstep(0.065, 0.05, p.y) * smoothstep(-0.05, -0.08, p.z) * (1.0 - scalp);
  h -= fl * 0.00006;
  occ = clamp(occ, 0.0, 1.0);
  return h;
}`;
// hair: strands combed out from the crown, darker at the roots
const HAIR_RECIPE = `
float hairline(vec3 p) {
  float front = p.y - 0.046 - 9.0 * p.x * p.x;
  float sides = p.y - 0.020 + 0.45 * max(0.0, -p.z - 0.02);
  float back = p.y + 0.085 - 0.15 * max(0.0, p.z);
  float ear = (length(vec3((abs(p.x) - 0.07) / 0.02, (p.y + 0.004) / 0.04, (p.z - 0.012) / 0.03)) - 1.0) * 0.03;
  return min(p.z < -0.035 ? front : max(min(front, sides), p.z > 0.02 ? back : -1.0), ear);
}
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  metal = 0.0; occ = vAO;
  vec3 whorl = vec3(0.012, 0.10, 0.045);
  vec3 dir = p - whorl; dir.y -= 0.03; dir = normalize(dir - n * dot(dir, n));
  // noise stretched along the combing direction: strands, finer strands, clumps
  vec3 q1 = p * 2600.0; q1 -= dir * dot(q1, dir) * 0.965;
  vec3 q2 = p * 900.0; q2 -= dir * dot(q2, dir) * 0.95;
  vec3 q3 = p * 260.0; q3 -= dir * dot(q3, dir) * 0.93;
  float s1 = vn(q1), s2 = vn(q2 + 4.0), clump = vn(q3 + 7.0);
  float k = 0.45 * s1 + 0.35 * s2 + 0.2 * clump;
  col = uTint * (0.45 + 0.95 * k);
  col = mix(col, uTint * 1.7 + 0.02, smoothstep(0.7, 0.9, s1) * 0.4);
  col *= 0.85 + 0.3 * smoothstep(0.3, 0.7, clump);
  rough = 0.42 + 0.25 * (1.0 - k);
  occ *= 0.75 + 0.25 * k;
  // the edge: tufts of strands, cut by the picture's alpha
  float fringe = hairline(p) + 0.0016 * (s2 - 0.5) + 0.0014 * (s1 - 0.5) + 0.0012 * (clump - 0.5);
  gCover = step(0.0, fringe);
  col *= 0.75 + 0.25 * smoothstep(0.0, 0.006, fringe);
  return (s1 * 0.6 + s2 * 0.4) * 0.0006 + clump * 0.0004;
}`;
let EYE_MAT = null, MOUTH_MAT = null, TEETH_MAT = null;
function eyeMaterial() {
  return EYE_MAT ??= (() => {
    const t = canvasTex(256, 128, (g, w, h) => {
      // the sphere's pole (v = 0 at the top of the picture) faces forward: iris round it
      const sc = g.createLinearGradient(0, 0, 0, h); sc.addColorStop(0, '#f2eee8'); sc.addColorStop(1, '#e6dcd2'); g.fillStyle = sc; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(190,60,60,${0.15 + ar() * 0.25})`; g.lineWidth = 0.6; let x = ar() * w, y = h * (0.3 + ar() * 0.6); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (ar() - 0.5) * 10; y -= ar() * 8; g.lineTo(x, y); } g.stroke(); }
      const iris = h * 0.17;
      for (let x = 0; x < w; x++) { const f = 0.6 + 0.4 * Math.sin(x * 0.9) * Math.sin(x * 0.23 + 1); const q = g.createLinearGradient(0, 0, 0, iris); q.addColorStop(0, '#050403'); q.addColorStop(0.36, '#050403'); q.addColorStop(0.42, `rgb(${70 * f + 30 | 0},${48 * f + 18 | 0},${26 * f + 10 | 0})`); q.addColorStop(0.8, `rgb(${110 * f + 20 | 0},${78 * f + 14 | 0},${40 * f + 8 | 0})`); q.addColorStop(0.95, '#2a1a0e'); q.addColorStop(1, 'rgba(40,30,20,0.4)'); g.fillStyle = q; g.fillRect(x, 0, 1, iris); }
    });
    return std({ map: t, roughness: 0.06, metalness: 0, envMapIntensity: 1.1 });
  })();
}
// head looks: the paint is shared per (hair colour, hair style, stubble)
const headMaps = {};
function headTextures(style, hairHex, stubble) {
  const key = style + ':' + hairHex + ':' + stubble;
  if (headMaps[key]) return headMaps[key];
  if (!RENDERER) throw new Error('avatar.js: call initAvatar(renderer) before building heads');
  const varV = { bald: 0, buzz: 1, short: 2, long: 2 }[style] ?? 2;
  return headMaps[key] = bake(headGeometry(), HEAD_RECIPE, ATLAS, { uTint: { value: new THREE.Color(hairHex) }, uTint2: { value: new THREE.Color(stubble, 0, 0) }, uVar: { value: varV } });
}
const hairMaps = {};
function hairTextures(style, hairHex) {
  const key = style + ':' + hairHex;
  return hairMaps[key] ??= bake(hairGeometry(style), HAIR_RECIPE, 512, { uTint: { value: new THREE.Color(hairHex) } });
}
export const HAIR_STYLES = ['short', 'buzz', 'bald', 'long'];   // 'long' is a fuller, thicker crop
export const HAIR_COLORS = [['Dark brown', 0x2a1a10], ['Black', 0x0e0c0b], ['Brown', 0x5a3a22], ['Blond', 0xb08a52], ['Red', 0x7a3418], ['Grey', 0x8a8580]];

// The fit of the accessories on this head (in its accessory frame, see accFrame below)
const REAL_FIT = {
  hat: { scale: v3(0.087 / 0.115, 0.104 / 0.115, 0.114 / 0.115), offset: v3(0, 0.047, 0.006) },
  eyeR: 0.096, templeX: 0.074, lobe: v3(0.074, -0.004, 0.016),
  sdf: (x, y, z) => headSDF(x, y - 0.03, z),     // the head's surface, in the accessory frame
};

// Build a head. opts: { hair: 'short'|'buzz'|'bald'|'long', hairColor: hex, stubble: 0..1, tone: hex, items: [...] }
// Returns a Group in frame H. userData: mouthOpen(0..1), setNeckBase(worldPos, worldQuat), accFrame,
// skin (the skin material, for Soak kind 1), meshes, bones { head, neck, jaw }.
export function buildHead(opts = {}) {
  const style = opts.hair ?? 'buzz', hairHex = opts.hairColor ?? 0x2a1a10, stubble = opts.stubble ?? 0.35;
  const root = new THREE.Group(); root.name = 'head';
  const k = new THREE.Group(); k.position.copy(K2H); root.add(k);
  const tex = headTextures(style, hairHex, stubble);
  const skin = patchSkin(new THREE.MeshStandardMaterial({ color: opts.tone ?? 0xffffff, map: tex.map, normalMap: tex.normalMap, roughnessMap: tex.orm, aoMap: tex.orm, roughness: 1, metalness: 0, envMap: ENV, envMapIntensity: 0.3 }));
  const bones = ['head', 'neck', 'jaw'].map(n => { const b = new THREE.Bone(); b.name = n; return b; });
  bones[1].position.set(0, -0.215, -0.006); bones[2].position.set(0, -0.022, 0.010);
  bones[0].add(bones[1], bones[2]); k.add(bones[0]);
  const mesh = new THREE.SkinnedMesh(headGeometry(), skin); mesh.name = 'headSkin'; mesh.frustumCulled = false;
  k.add(mesh); root.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
  // eyes
  const eyeGeo = new THREE.SphereGeometry(EYE_R, 16, 12).rotateX(-Math.PI / 2);
  const eyes = new THREE.Group();
  for (const s of [-1, 1]) { const e = new THREE.Mesh(eyeGeo, eyeMaterial()); e.position.set(s * EYE_C, 0, EYE_Z); e.rotation.y = -s * 0.04; eyes.add(e); }
  k.add(eyes);
  // the inside of the mouth: dark, with the upper teeth on the skull and the lower ones on the jaw
  MOUTH_MAT ??= std({ color: 0x2a0a0a, roughness: 0.5, envMapIntensity: 0.2, side: THREE.BackSide });
  TEETH_MAT ??= std({ color: 0xcfc6b2, roughness: 0.35, envMapIntensity: 0.4 });
  const cave = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 10), MOUTH_MAT); cave.position.set(0, -0.069, -0.074); cave.scale.set(1.12, 0.85, 1.05); k.add(cave);
  const teethG = new THREE.TorusGeometry(0.021, 0.0032, 4, 16, Math.PI * 0.75).rotateX(Math.PI / 2).rotateY(Math.PI * 0.125 + Math.PI / 2).scale(1, 1.4, 1.1);
  const upT = new THREE.Mesh(teethG, TEETH_MAT); upT.position.set(0, -0.0640, -0.0705); k.add(upT);
  const loT = new THREE.Mesh(teethG, TEETH_MAT); loT.position.set(0, -0.0735 + 0.022, -0.0705 - 0.010); bones[2].add(loT);
  const meshes = [mesh, eyes, cave, upT, loT];
  // hair
  let hairMat = null;
  if (style === 'short' || style === 'long') {
    const ht = hairTextures(style, hairHex);
    hairMat = new THREE.MeshStandardMaterial({ map: ht.map, normalMap: ht.normalMap, roughnessMap: ht.orm, aoMap: ht.orm, roughness: 1, metalness: 0, envMap: ENV, envMapIntensity: 0.35, alphaTest: 0.62, side: THREE.DoubleSide });
    const hm = new THREE.Mesh(hairGeometry(style), hairMat); hm.name = 'hair'; k.add(hm); meshes.push(hm);
  }
  // accessories go in this frame: the skull frame lowered by 3 cm (eyes 3 cm above its origin, as for the round head)
  const accFrame = new THREE.Group(); accFrame.name = 'accFrame'; accFrame.position.set(0, -0.03, 0); k.add(accFrame);
  accFrame.userData.fit = REAL_FIT;
  const ud = root.userData;
  ud.skin = skin; ud.hairMat = hairMat; ud.meshes = meshes; ud.accFrame = accFrame; ud.bones = { head: bones[0], neck: bones[1], jaw: bones[2] };
  ud.mouthOpen = level => { bones[2].rotation.x = -0.20 * clamp(level, 0, 1); };
  // keep the bottom of the neck in the collar: call each frame with the body's neckFrame (world)
  const nq = new Q(), np = new V3(), inv = new THREE.Matrix4();
  ud.setNeckBase = (pos, quat) => {
    if (!pos) { bones[1].position.set(0, -0.215, -0.006); bones[1].quaternion.identity(); return; }
    bones[0].updateWorldMatrix(true, false); inv.copy(bones[0].matrixWorld).invert();
    np.copy(pos).applyMatrix4(inv);
    bones[1].position.copy(np);
    bones[0].getWorldQuaternion(nq).invert(); bones[1].quaternion.copy(nq).multiply(quat);
  };
  if (opts.items) ud.undress = dressPlayer({ head: accFrame }, opts.items);
  ud.dispose = () => { skin.dispose(); hairMat?.dispose(); ud.undress?.(); };
  return root;
}
