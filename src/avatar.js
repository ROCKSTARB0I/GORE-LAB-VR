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
//     root.userData.pose(index, rest, k, thumb)   0 open .. 0.95 round a handle .. 0.96+ a tight fist; thumb 0 up .. 1 down
//                                                   (thumb >= 0.88 = all the way down, e.g. resting on the controller)
//     root.userData.setPose(name, k)              HAND_POSES: relaxed point trigger fist grip thumbsup open
//     root.userData.setElbow(worldPoint|null)     aims the bare forearm at the elbow (poseBody does this)
//     root.userData.setGlove(id|null, colour)     root.userData.attach(id) / detach(id) for wrist + finger items
//     root.userData.skin (Soak kind 1), .glove (Soak kind 0), .wristPoint, .wrist, .bones, .meshes
//   GLOVES, ACCESSORIES, SLOTS, HAND_POSES, HAIR_STYLES, HAIR_COLORS
//   buildAccessory(id, opts) -> Object3D in its slot's frame;  accessoriesFor(ids);  dressPlayer(target, ids)
//   makeBody(opts) -> body;  poseBody(body, eyes, yaw, handFor, floorY, grounded)
//   setOutfit(body, id|null)             null the shirt and jeans, 'brawler' bare-chested (dark jeans, belt) or any
//                                        OUTFITS id (shop outfits: { name, price, desc }); any time, same meshes;
//                                        makeBody({ outfit: id }) starts in one. body.outfit is the one worn
//   warmOutfit(id)                       paints an outfit's pictures ahead of its first wear (idle time, shop open)
//   warmThumbFit()                       works out the thumb-vs-fingers table in idle moments (buildHand calls it)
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
import { toolMats } from './handtools.js?v=65';
import { stumpGeos, stumpMats } from './insides.js?v=65';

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
// (maxStep: where the shape has a step in it the value jumps, and a full step would fling the point off across the gap)
function project(f, pos, iters = 3, maxStep = Infinity) {
  const g = [0, 0, 0];
  for (let v = 0; v < pos.length; v += 3) {
    for (let it = 0; it < iters; it++) {
      let d = f(pos[v], pos[v + 1], pos[v + 2]);
      if (Math.abs(d) < 2e-6) break;
      if (maxStep < Infinity) {   // (a Newton step, by the gradient's real size: a steep shape isn't overshot, a step in it barely moves the point)
        const x = pos[v], y = pos[v + 1], z = pos[v + 2], gx = f(x + GE, y, z) - f(x - GE, y, z), gy = f(x, y + GE, z) - f(x, y - GE, z), gz = f(x, y, z + GE) - f(x, y, z - GE), l2 = gx * gx + gy * gy + gz * gz;
        if (l2 < 1e-20) break;
        const k = 2 * GE * d / l2, st = Math.sqrt(l2) * Math.abs(k), c = st > maxStep ? maxStep / st : 1;
        pos[v] -= gx * k * c; pos[v + 1] -= gy * k * c; pos[v + 2] -= gz * k * c;
        continue;
      }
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
// wt(x, y, z): optional weight for a face's error at its centre (> 1 keeps more triangles there)
function simplify(pos, idx, target, wt = null) {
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
    const area0 = faceNormal(f, fn, f * 3), A = fn[f * 3], B = fn[f * 3 + 1], C = fn[f * 3 + 2], p = F[f * 3] * 3, d = -(A * pos[p] + B * pos[p + 1] + C * pos[p + 2]);
    const q0 = A * A, q1 = A * B, q2 = A * C, q3 = A * d, q4 = B * B, q5 = B * C, q6 = B * d, q7 = C * C, q8 = C * d, q9 = d * d;
    const area = area0 * (wt ? wt((pos[p] + pos[F[f * 3 + 1] * 3] + pos[F[f * 3 + 2] * 3]) / 3, (pos[p + 1] + pos[F[f * 3 + 1] * 3 + 1] + pos[F[f * 3 + 2] * 3 + 1]) / 3, (pos[p + 2] + pos[F[f * 3 + 1] * 3 + 2] + pos[F[f * 3 + 2] * 3 + 2]) / 3) : 1);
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
uniform int uPass; uniform vec3 uTint; uniform vec3 uTint2; uniform float uVar; uniform float uCuffZ, uFingerCut, uThumbCut; uniform vec4 uLine; uniform vec4 uLine2; uniform vec4 uLine3; uniform vec4 uLine4;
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
    uniforms: { ...chainUniforms(), uPass: { value: 0 }, uSize: { value: size }, uTint: { value: new THREE.Color(0xffffff) }, uTint2: { value: new THREE.Color(0xffffff) }, uVar: { value: 0 }, uLine: { value: new THREE.Vector4(0.046, 9, 0.020, 0.085) }, uLine2: { value: new THREE.Vector4(0, 0, 0, 0) }, uLine3: { value: new THREE.Vector4(0, 0, 0, 0) }, uLine4: { value: new THREE.Vector4(2.2, -0.05, 0, 0) }, uCuffZ: { value: 1 }, uFingerCut: { value: 1 }, uThumbCut: { value: 1 }, ...uniforms },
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
// TILT turns each finger's knuckle hinge, TILT2 its middle and end joints (+ = curls toward the thumb side).
// The knuckles fold nearly straight down (the ring and little fingers' hinges lean out to make up for the
// palm cupping under them), so in a fist the middle bones sit side by side as wide as the knuckles; the
// outer joints of the ring and little fingers lean in a little, so their tips gather toward the thumb.
const SPREAD = [0.112, 0.0, -0.096, -0.216], CONVERGE = [-0.001, -0.046, -0.016, 0.017], TILT = [0.061, 0.054, -0.126, -0.250], TILT2 = [-0.022, -0.029, 0.063, 0.124];
const FLEX_AXIS = [], FLEX_AXIS2 = [];
function flexAxes() {
  CHAINS.forEach((c, i) => {
    const ax = new V3().crossVectors(c.d[0], c.up[0]).normalize();
    FLEX_AXIS[i] = i < 4 ? ax.clone().applyAxisAngle(c.up[0], TILT[i]) : ax;
    FLEX_AXIS2[i] = i < 4 ? ax.clone().applyAxisAngle(c.up[0], TILT2[i]) : ax;
  });
}
flexAxes();
const THUMB_FLEX = [0, 1, 2].map(k => new V3().crossVectors(CHAINS[4].d[k], CHAINS[4].up[k]).normalize());
// the thumb's hand bone swings across toward the index and rolls its nail up as the hand closes
const TUNE = { t0: [0.16, -0.55, -0.82], twist: 0.5, t1: 0.75, t2: 0.45, t2b: 0.30, mcp: 1.48, pip: 1.72, dip: 1.05, cup: 0.17 };
const T0_CLOSED = new Q();
function tuneThumb() { T0_CLOSED.setFromUnitVectors(CHAINS[4].d[0], new V3(...TUNE.t0).normalize()).multiply(new Q().setFromAxisAngle(CHAINS[4].d[0], TUNE.twist)); }
tuneThumb();
const T0_OPEN = new Q().setFromUnitVectors(CHAINS[4].d[0], new V3(0.66, -0.30, -0.69).normalize());

// Finger joints for a curl c (0 open .. 1 fist). Up to 0.95 the fingers close round a handle
// (the middle joint leads, the knuckle follows); from 0.95 to FIST_AT they squeeze into a tight fist
// (so a controller's fully pulled trigger + grip, about 0.96, is a real fist). Each finger runs a little
// ahead of the one before it on the way (the little finger most). The FIST angles and the tilts were fitted
// in wip/avatarview (view.tuner) so neighbouring fingers lie side by side without passing into each other,
// the fingertips just meet the palm and the thumb lies across the index and middle fingers' middle bones.
const CASCADE = [0.96, 1.0, 1.04, 1.09];
const REST_FLEX = [[0.02, 0.07], [0.04, 0.10], [0.07, 0.14], [0.10, 0.18]];   // open hand: a slight natural curl
// [knuckle, middle, end joint] per finger: round a handle (0.95) and a tight fist (1)
const GRIP = [[1.066, 1.419, 0.992], [1.078, 1.254, 0.910], [1.131, 1.357, 1.013], [1.179, 1.442, 0.990]];
const FIST = [[1.442, 1.868, 1.205], [1.597, 1.854, 1.221], [1.677, 1.735, 1.175], [1.479, 1.731, 1.201]];
const FIST_AT = 0.96;
const fistAmt = c => sstep(0.95, FIST_AT, c);
function fingerAngles(i, c) {
  c = clamp(c, 0, 1);
  const [m0, p0] = REST_FLEX[i], d0 = 0.04 + 0.66 * p0, G = GRIP[i], F = FIST[i];
  let mcp, pip, dip, cc = c;
  if (c <= 0.95) { cc = 0.95 * (c / 0.95) ** (1 / CASCADE[i]); const u = cc / 0.95; mcp = m0 + (G[0] - m0) * u ** 1.25; pip = p0 + (G[1] - p0) * u ** 0.85; dip = d0 + (G[2] - d0) * u ** 0.85; }
  else { const v = fistAmt(c); mcp = lerp(G[0], F[0], v); pip = lerp(G[1], F[1], v); dip = lerp(G[2], F[2], v); }
  return [mcp, pip, dip, cc];
}
// the thumb: 0 lifted (thumbs-up), ~0.5 relaxed beside the hand, 1 down: along the side of the
// index on an open hand, folded over the fingers in a fist
const thumbKey = (dir, twist, f1, f2) => ({ q: new Q().setFromUnitVectors(CHAINS[4].d[0], new V3(...dir).normalize()).multiply(new Q().setFromAxisAngle(CHAINS[4].d[0], twist)), f1, f2 });
const TH_LIFT = thumbKey([0.80, 0.10, -0.59], -0.25, -0.05, -0.18);
const TH_RELAX = thumbKey([0.66, -0.30, -0.69], 0.0, 0.15, 0.30);
const TH_ALONG = thumbKey([0.42, -0.36, -0.83], 0.25, 0.32, 0.38);
const TH_GRIP = thumbKey([0.4031, -0.2342, -0.8488], 0.35, 1.034, 0.741);      // over a handle (curl 0.95)
const TH_OVER = thumbKey([0.5877, -0.5943, -0.6297], 0.353, 0.579, 0.978);   // a tight fist: across the index and middle fingers
const tq1 = new Q(), tq2 = new Q();
// when the thumb comes round toward the fingers: from, to (finger curl), easing; and how much it holds back
// while the index is only part way closed (its bones sweep through where the thumb goes)
const THUMB_IN = [0, 1, 1.5, 0.0];
// ---- keeping the thumb out of the fingers
// Everything here is in the canonical left hand's flat frame. CQ holds each bone's turn (before mirroring).
const CQ = BONE_NAMES.map(() => new Q());
const FK = CHAINS.map(() => [new V3(), new V3(), new V3(), new V3()]);   // joint positions of the posed chains
const FKQ = CHAINS.map(() => [new Q(), new Q(), new Q()]), FKI = CHAINS.map(() => [new Q(), new Q(), new Q()]);   // each bone's turn in the flat frame, and its inverse
const WR = BONE_NAMES.map(() => new Q()), WP = BONE_NAMES.map(() => new V3());   // every bone's turn and place in the flat frame
const fkv = new V3();
// the posed skeleton from CQ (the forearm, wrist and thumb ball held still)
function skeletonFK() {
  for (let b = 0; b < NB; b++) {
    const pb = BONE_PARENT[b];
    if (pb < 0 || b === 1 || b === 18) { WR[b].identity(); WP[b].copy(BONE_AT[b]); continue; }
    WR[b].copy(WR[pb]).multiply(b === 19 ? qc.identity() : CQ[b]);
    WP[b].copy(BONE_AT[b]).sub(BONE_AT[pb]).applyQuaternion(WR[pb]).add(WP[pb]);
  }
  for (let c = 0; c < 5; c++) chainFrom(c);
}
function chainFrom(c) {
  const b0 = c < 4 ? 3 + c * 3 : 15, P = FK[c];
  for (let k = 0; k < 3; k++) { P[k].copy(WP[b0 + k]); FKQ[c][k].copy(WR[b0 + k]); FKI[c][k].copy(WR[b0 + k]).invert(); }
  P[3].copy(CHAINS[c].J[3]).sub(CHAINS[c].J[2]).applyQuaternion(WR[b0 + 2]).add(P[2]);
}
// only the thumb has moved
function thumbFK() {
  for (const b of [15, 16, 17]) {
    const pb = BONE_PARENT[b];
    WR[b].copy(WR[pb]).multiply(CQ[b]);
    WP[b].copy(BONE_AT[b]).sub(BONE_AT[pb]).applyQuaternion(WR[pb]).add(WP[pb]);
  }
  chainFrom(4);
}
// Sample points of the skin (with their bone weights) on the thumb past its ball, and on the fingers, and
// the shape pieces of each finger and of the thumb, by the bone they move with.
let CONTACT = null;
function contactSets() {
  if (CONTACT) return CONTACT;
  buildPrims();
  // (the skin's own vertices, as the left hand is made and weighted)
  const geo = handGeometry().left, P = geo.attributes.position, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight;
  const tp = [], fp = [[], [], [], []], w = new Float32Array(NB);
  const FB = c => [3 + c * 3, 4 + c * 3, 5 + c * 3, 20 + c, 24 + c];
  for (let v = 0; v < P.count; v++) {
    if (P.getZ(v) > 0.02) continue;
    w.fill(0); const list = [];
    for (let j = 0; j < 4; j++) { const b = SI.getComponent(v, j), x = SW.getComponent(v, j); if (x > 0.01) { w[b] += x; list.push([b, x, new V3(P.getX(v), P.getY(v), P.getZ(v)).sub(BONE_AT[b])]); } }
    const sum = list.reduce((a, x) => a + x[1], 0); list.forEach(x => { x[1] /= sum; });
    if (w[16] + w[17] > 0.5) tp.push(list);
    for (let c = 0; c < 4; c++) if (FB(c).reduce((a, b) => a + w[b], 0) > 0.5 && v % 2 === 0) fp[c].push(list);
  }
  const segOf = (c, P) => { let best = 0, bd = 9; for (let k = 0; k < 3; k++) { const C = CHAINS[c], d = C.d[k]; tv.set(P.cx, P.cy, P.cz).sub(C.J[k]); const t = clamp(tv.dot(d), 0, C.len[k]); const dd = tv.addScaledVector(d, -t).length(); if (dd < bd - 1e-6) { bd = dd; best = k; } } return [best, bd]; };
  const fprims = FGROUPS.map((G, c) => G.prims.map(P => [P, segOf(c, P)[0]]));
  const tprims = prims.map(P => [P, ...segOf(4, P)]).filter(([, k, d]) => k >= 1 && d < 0.0075).map(([P, k]) => [P, k]);
  return CONTACT = { tp, fp, fprims, tprims };
}
// where a sample point is in the posed hand
const gp = new V3(), gq = new V3();
function skinned(list) {
  gp.set(0, 0, 0);
  for (const [b, w, off] of list) gp.addScaledVector(gq.copy(off).applyQuaternion(WR[b]).add(WP[b]), w);
  return gp;
}
// a shape's distance at x, y, z: each piece moved with its bone
function partSDF(list, c, x, y, z, lim) {
  let f = Infinity;
  for (const [P, k] of list) {
    fkv.set(x, y, z).sub(FK[c][k]).applyQuaternion(FKI[c][k]).add(CHAINS[c].J[k]);
    f = smin(f, primDist(P, fkv.x, fkv.y, fkv.z), P.k);
    if (f < lim) return f;
  }
  return f;
}
// the pose's worst press of thumb into finger or finger into thumb (metres, < 0 = in)
const near = (q, c) => q.distanceToSquared(FK[c][1]) < 0.0025 || q.distanceToSquared(FK[c][2]) < 0.0025 || q.distanceToSquared(FK[c][3]) < 0.0025 || q.distanceToSquared(FK[c][0]) < 0.0025;
function contactGap() {
  const C = contactSets(); let gap = Infinity;
  for (const list of C.tp) {
    skinned(list);
    for (let c = 0; c < 4; c++) if (near(gp, c)) gap = Math.min(gap, partSDF(C.fprims[c], c, gp.x, gp.y, gp.z, -0.003));
  }
  for (let c = 0; c < 4; c++) for (const list of C.fp[c]) {
    skinned(list);
    if (near(gp, 4)) gap = Math.min(gap, partSDF(C.tprims, 4, gp.x, gp.y, gp.z, -0.003));
  }
  return gap;
}
// The thumb's target assumes the fingers are where they usually are for it. When they aren't (index pulled
// in and the others open, the others gripped and the index out, half way between...), it only comes as far
// along its way from resting beside the hand as it can without passing into the fingers. How far that is
// (0..1) is worked out once for a grid of index / other-finger curls (TG), kept in localStorage, and
// read off between grid points.
const TG = [0, 0.25, 0.5, 0.6, 0.65, 0.7, 0.74, 0.78, 0.85, 0.9, 0.93, 0.95, 0.955, 0.96, 1], NG = TG.length;
const THUMB_SOFT = 0.0004;   // how far skin may press into skin
let TFRAC = null, TFKEY = '', tfSave = 0;
const THUMB_FIT = [true];   // (the viewer's tuner turns it off)
function thumbFracKey() {
  const str = JSON.stringify([3, SHAPE_VERSION, FIST, GRIP, TILT, TILT2, CONVERGE, SPREAD, CASCADE, REST_FLEX, TG, THUMB_IN, THUMB_SOFT, [TH_RELAX, TH_ALONG, TH_GRIP, TH_OVER].map(k => [k.q.toArray(), k.f1, k.f2])]);
  let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'goreLabThumbFit:' + (h >>> 0).toString(36);
}
function thumbFracTable() {
  if (TFRAC) return TFRAC;
  TFKEY = thumbFracKey(); TFRAC = new Float32Array(NG * NG * 2).fill(NaN);
  try { const a = JSON.parse(localStorage.getItem(TFKEY) ?? 'null'); if (a?.length === NG * NG * 2) a.forEach((v, i) => { TFRAC[i] = v ?? NaN; }); } catch { /* make it again */ }
  return TFRAC;
}
function saveThumbFrac() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k?.startsWith('goreLabThumbFit:') && k !== TFKEY) localStorage.removeItem(k); }
    localStorage.setItem(TFKEY, JSON.stringify(Array.from(TFRAC, v => isNaN(v) ? null : +v.toFixed(3))));
  } catch { /* storage full or blocked */ }
}
// the fingers' turns for curls ci, cr (into CQ)
function fingerCQ(ci, cr) {
  for (let i = 0; i < 4; i++) {
    const [mcp, pip, dip, cc] = fingerAngles(i, i === 0 ? ci : cr);
    const spread = lerp(SPREAD[i], CONVERGE[i], Math.min(1, cc * 1.3));
    CQ[3 + i * 3].setFromAxisAngle(CHAINS[i].up[0], spread).multiply(qb.setFromAxisAngle(FLEX_AXIS[i], -mcp));
    CQ[20 + i].copy(CQ[3 + i * 3]).slerp(qc.identity(), 0.5);
    CQ[4 + i * 3].setFromAxisAngle(FLEX_AXIS2[i], -pip);
    CQ[24 + i].copy(CQ[4 + i * 3]).slerp(qc.identity(), 0.5);
    CQ[5 + i * 3].setFromAxisAngle(FLEX_AXIS2[i], -dip);
  }
  // the palm cups a little on the little-finger side
  CQ[2].setFromAxisAngle(CUP_AXIS, -0.17 * cr);
}
// where the thumb is headed when it's all the way down, for curls ci, cr: tq1 and [f1, f2]
const TT = [0, 0];
function thumbTarget(ci, cr) {
  const fist = sstep(THUMB_IN[0], THUMB_IN[1], Math.max(cr, ci * 0.7)) ** THUMB_IN[2], tight = fistAmt(Math.min(cr, ci));
  tq1.copy(TH_ALONG.q).slerp(TH_GRIP.q, fist).slerp(TH_OVER.q, tight);
  TT[0] = lerp(lerp(TH_ALONG.f1, TH_GRIP.f1, fist), TH_OVER.f1, tight); TT[1] = lerp(lerp(TH_ALONG.f2, TH_GRIP.f2, fist), TH_OVER.f2, tight);
  return fist;
}
// the thumb u of the way from resting beside the hand to the target in tq1 / TT
function thumbAlong(u) {
  CQ[15].copy(TH_RELAX.q).slerp(tq1, u);
  CQ[16].setFromAxisAngle(THUMB_FLEX[1], -lerp(TH_RELAX.f1, TT[0], u));
  CQ[17].setFromAxisAngle(THUMB_FLEX[2], -lerp(TH_RELAX.f2, TT[1], u));
}
// For grid point i, j: [A, B] = the thumb is clear of the fingers on its way down up to A, and again from B
// to the end (B = 2: the end itself is blocked).
function nodeFrac(i, j) {
  const T = thumbFracTable(), n = (i * NG + j) * 2;
  if (!isNaN(T[n])) return T.subarray(n, n + 2);
  fingerCQ(TG[i], TG[j]); CQ[15].identity(); CQ[16].identity(); CQ[17].identity(); skeletonFK();
  thumbTarget(TG[i], TG[j]);
  const ok = u => { thumbAlong(u); thumbFK(); return contactGap() + THUMB_SOFT >= 0; };
  const S = 16, clear = []; for (let k = 0; k <= S; k++) clear.push(ok(k / S));
  let A = 1, B = 0;
  const first = clear.indexOf(false);
  if (first >= 0) {
    let lo = (first - 1) / S, hi = first / S;
    for (let it = 0; it < 4; it++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
    A = Math.max(0, lo);
    const last = clear.lastIndexOf(false);
    if (last === S) B = 2;
    else {
      let lo2 = last / S, hi2 = (last + 1) / S;
      for (let it = 0; it < 4; it++) { const m = (lo2 + hi2) / 2; if (ok(m)) hi2 = m; else lo2 = m; }
      B = hi2;
    }
  }
  T[n] = A; T[n + 1] = B;
  clearTimeout(tfSave); tfSave = setTimeout(saveThumbFrac, 500);
  return T.subarray(n, n + 2);
}
// work the whole table out a few points at a time while nothing else is going on
let warming = false;
export function warmThumbFit() {
  if (warming || typeof setTimeout === 'undefined') return; warming = true;
  const T = thumbFracTable(); let n = 0;
  const step = () => {
    const t0 = performance.now();
    while (n < NG * NG && performance.now() - t0 < 4) { if (isNaN(T[n * 2])) nodeFrac(Math.floor(n / NG), n % NG); n++; }
    if (n < NG * NG) setTimeout(step, 30);
  };
  setTimeout(step, 1500);
}
const gIdx = x => { let i = 0; while (i < NG - 2 && TG[i + 1] <= x) i++; return [i, clamp((x - TG[i]) / (TG[i + 1] - TG[i]), 0, 1)]; };
// how far along its way down (0..1) the thumb may go, wanting to go ud of the way, for curls ci, cr
function thumbFrac(ci, cr, ud) {
  const [i, a] = gIdx(clamp(ci, 0, 1)), [j, b] = gIdx(clamp(cr, 0, 1));
  const n00 = nodeFrac(i, j), n01 = nodeFrac(i, j + 1), n10 = nodeFrac(i + 1, j), n11 = nodeFrac(i + 1, j + 1);
  // leaning toward the most cautious corner: the clear region's edges are sharp, so straight blending overshoots them
  const lean = 0.75 * Math.min(1, 4 * Math.min(a, 1 - a, b, 1 - b));
  const A = lerp(lerp(lerp(n00[0], n01[0], b), lerp(n10[0], n11[0], b), a), Math.min(n00[0], n01[0], n10[0], n11[0]), lean);
  const B = lerp(lerp(lerp(n00[1], n01[1], b), lerp(n10[1], n11[1], b), a), Math.max(n00[1], n01[1], n10[1], n11[1]), lean);
  return ud <= A || ud >= B ? ud : A;
}
function poseBones(bones, left, ci, cr, thumb) {
  ci = clamp(ci, 0, 1); cr = clamp(cr, 0, 1);
  // the thumb (a controller's resting-thumb value of about 0.9 counts as all the way down)
  const t = thumb === undefined ? 0.5 + 0.5 * Math.max(cr, ci * 0.6) : thumb <= 0.5 ? thumb : 0.5 + 0.5 * sstep(0.5, 0.88, thumb);
  const ud = t > 0.5 ? (t - 0.5) / 0.5 : 0, uu = t > 0.5 && THUMB_FIT[0] ? thumbFrac(ci, cr, ud) : ud;   // (before the fingers are set: it poses them itself)
  fingerCQ(ci, cr);
  const fist = thumbTarget(ci, cr);
  let u = 0;
  if (t < 0.5) {
    const w = t / 0.5;
    CQ[15].copy(TH_LIFT.q).slerp(TH_RELAX.q, w);
    CQ[16].setFromAxisAngle(THUMB_FLEX[1], -lerp(TH_LIFT.f1, TH_RELAX.f1, w));
    CQ[17].setFromAxisAngle(THUMB_FLEX[2], -lerp(TH_LIFT.f2, TH_RELAX.f2, w));
  } else { u = uu; thumbAlong(u); }
  poseBones.eased = ud - u;
  // to the bones, mirrored for a right hand
  for (let b = 2; b < 28; b++) {
    if (b === 18 || b === 19) continue;
    const q = bones[b].quaternion.copy(CQ[b]);
    if (!left) { q.y = -q.y; q.z = -q.z; }
  }
  // the ball of the thumb swells as the thumb comes across, flattens as it lifts away
  const tt = t > 0.5 ? 0.5 + 0.5 * u : t;
  const sw = 0.16 * clamp((tt - 0.45) / 0.55, 0, 1) * (0.5 + 0.5 * fist) - 0.05 * clamp((0.4 - tt) / 0.4, 0, 1);
  bones[19].scale.set(1 + sw, 1 + sw * 1.1, 1 + sw * 0.5);
}
const CUP_AXIS = new V3(0.08, 0, -1).normalize();

// ---------------------------------------------------------------- every joint on its own (grip.js)
// A hand fitted to a real shape sets each joint itself, in the canonical left hand's flat frame:
//   J = { f: [[mcp, pip, dip, spread] x4 (index..little)], cup, tq: Quaternion (the thumb's hand bone),
//         t1, t2 (the thumb's two outer joints), swell (ball of the thumb, 0..1) }
// RIG.fk(J) poses the skeleton in the abstract (no hand is touched) and leaves every joint's place in
// RIG.FK[chain][0..3] (knuckle, middle joint, end joint, tip; chain 4 = the thumb) and every bone's turn
// in RIG.FKQ[chain][0..2]. hand.userData.poseJoints(J, k) eases a real hand toward it.
function jointsCQ(J) {
  for (let i = 0; i < 4; i++) {
    const F = J.f[i];
    CQ[3 + i * 3].setFromAxisAngle(CHAINS[i].up[0], F[3]).multiply(qb.setFromAxisAngle(FLEX_AXIS[i], -F[0]));
    CQ[20 + i].copy(CQ[3 + i * 3]).slerp(qc.identity(), 0.5);
    CQ[4 + i * 3].setFromAxisAngle(FLEX_AXIS2[i], -F[1]);
    CQ[24 + i].copy(CQ[4 + i * 3]).slerp(qc.identity(), 0.5);
    CQ[5 + i * 3].setFromAxisAngle(FLEX_AXIS2[i], -F[2]);
  }
  CQ[2].setFromAxisAngle(CUP_AXIS, -(J.cup ?? 0));
  CQ[15].copy(J.tq); CQ[16].setFromAxisAngle(THUMB_FLEX[1], -J.t1); CQ[17].setFromAxisAngle(THUMB_FLEX[2], -J.t2);
}
export const RIG = {
  CHAINS, FK, FKQ, BONE_AT, SPREAD, CONVERGE, GRIP, FIST, REST_FLEX, CASCADE, FLEX_AXIS, FLEX_AXIS2, THUMB_FLEX,
  thumbKeys: { TH_LIFT, TH_RELAX, TH_ALONG, TH_GRIP, TH_OVER },
  fingerAngles,
  handSDF: (x, y, z) => { buildPrims(); return handSDF(x, y, z); },   // the open hand's surface
  fk(J) { jointsCQ(J); skeletonFK(); },
  thumbFK(J) { CQ[15].copy(J.tq); CQ[16].setFromAxisAngle(THUMB_FLEX[1], -J.t1); CQ[17].setFromAxisAngle(THUMB_FLEX[2], -J.t2); thumbFK(); },
  // canonical left flat frame -> a hand root's frame (side 'left' | 'right'); point (w = 1) or direction (w = 0)
  toRoot(v, side, out, w = 1) { const s = side === 'left' ? 1 : -1; return out.set(-s * v.y - w * s * 0.012, v.x - w * 0.03, v.z + w * 0.075); },
};
const jq = new Q(), jsw = new V3();

// side: 'left' | 'right'
// opts: { glove: id | null, gloveColor: index into that glove's colours (or a hex), forearm: true (bare forearm
//         up to the sleeve, aimed at the elbow with setElbow; false = short stub inside a dark cuff),
//         tone: skin colour multiplier (hex), items: accessory ids to wear on this hand }
export function buildHand(side, opts = {}) {
  warmThumbFit();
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
  // every joint on its own (see RIG): eases from wherever the hand is now. ci / cr: the plain
  // pose() values it's closest to, so letting go eases open from about here.
  ud.poseJoints = (J, k = 1, ci = 0.9, cr = 0.95) => {
    jointsCQ(J);
    for (let b = 2; b < 28; b++) {
      if (b === 18 || b === 19) continue;
      jq.copy(CQ[b]); if (!left) { jq.y = -jq.y; jq.z = -jq.z; }
      bones[b].quaternion.slerp(jq, k);
    }
    const sw = 0.16 * (J.swell ?? 0.8);
    bones[19].scale.lerp(jsw.set(1 + sw, 1 + sw * 1.1, 1 + sw * 0.5), k);
    cur.index = ci; cur.rest = cr;
  };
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
  ud.dispose = () => { for (const m of ud.meshes) if (m.material !== skin) m.material.dispose?.(); skin.dispose(); skel.dispose(); };   // [mem] (and the bones' picture)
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
  // fighter's hand wraps (the brawler's own; exclusive: 'brawl' = not in the shop): worn cotton strips wound round the
  // wrist, crossed over the back, round the knuckles and between the fingers, padded over the knuckles. Colours: cloth, blood
  wraps: { name: 'Fighter wraps', exclusive: 'brawl', price: 0, thick: 0.0019, wristBulk: 0.0016, pad: 0.0034, cuff: 0.118, fingerCut: 0.0105, thumbCut: 0.047, env: 0.04,
    colors: [['Worn white', 0xe2dccd, 0x6e1a14], ['Grey', 0xa9a59c, 0x5a1712]] },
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
    let t = spec.thick + (spec.tipSlack ?? 0) * tip + (spec.flare ?? 0) * Math.pow(sstep(0.058, spec.cuff, z), 1.4) + (spec.bead ?? 0) * Math.exp(-(((z - spec.cuff + 0.0016) / 0.0016) ** 2));
    if (spec.wristBulk) t += spec.wristBulk * sstep(0.012, 0.05, z) * sstep(spec.cuff - 0.004, spec.cuff - 0.03, z);
    if (spec.pad) t += spec.pad * knucklePad(P.getX(i), P.getY(i), P.getZ(i), N.getY(i));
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
// a wrap's gauze pad over the four big knuckles (0..1): along the knuckle row, on the back of the hand
let KNUCKLE_ROW = null;
function knucklePad(x, y, z, ny) {
  KNUCKLE_ROW ??= CHAINS.slice(0, 4).map(c => c.J[0].clone().addScaledVector(c.up[0], c.r[0] * 0.7).addScaledVector(c.d[0], 0.002));
  const p = tv.set(x, y, z); let d = 9;
  for (let i = 0; i < 3; i++) d = Math.min(d, segPt(p, KNUCKLE_ROW[i], KNUCKLE_ROW[i + 1]));
  // reaching a little past the index and little-finger ends
  d = Math.min(d, p.distanceTo(KNUCKLE_ROW[0]) * 1.25, p.distanceTo(KNUCKLE_ROW[3]) * 1.4);
  return Math.exp(-((d / 0.0105) ** 2)) * sstep(-0.25, 0.55, ny);
}
function segPt(p, a, b) { tw.subVectors(b, a); const t = clamp(fkv.subVectors(p, a).dot(tw) / tw.lengthSq(), 0, 1); return fkv.addScaledVector(tw, -t).length(); }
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

// (the rest of the hand without the four fingers: palm, thumb, webs, arm; for the viewer's clipping checks)
function palmSDF(px, py, pz, list = prims) {
  let d = smin(palmDist(px, py, pz), armDist(px, py, pz), 0.012);
  for (const P of list) d = smin(d, primDist(P, px, py, pz), P.k);
  return d;
}
export const _debug = { contactGap, skeletonFK, partSDF, WR, WP, FK, FKQ, FKI, CQ, contactSets, thumbFrac, resetThumbFit: () => { TFRAC = null; }, THUMB_FIT, get TFRAC() { return TFRAC; }, TG, FIST, GRIP, SPREAD, CONVERGE, TILT, TILT2, CASCADE, REST_FLEX, flexAxes, THUMB_IN, TH: { TH_LIFT, TH_RELAX, TH_ALONG, TH_GRIP, TH_OVER }, thumbKey, CHAINS, handSDF, surfaceNets, simplify, prims, FGROUPS, BONE_AT, BONE_NAMES, primDist, palmSDF, smin, buildPrims, handGeometry, weightsAt, poseBones, TUNE, get SKIN() { return SKIN; } };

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
  // fighter's wraps: worn cotton strips, about 5 cm wide, each lap half over the last. Round and round the wrist,
  // crossed over the back of the hand in an X, round the knuckles over a gauze pad, between the fingers and once round
  // the thumb. Off-white gone grey with sweat and dirt; some old blood soaked into the knuckles.
  wraps: W_(`
// one family of laps: t runs across the strips (metres); returns how far across this lap we are (0 = its
// leading edge, which lies on top of the lap before), and in id which lap it is
float lap(float t, float P, out float id) { float u = t / P; id = floor(u); return fract(u); }
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  setup(p, n); metal = 0.0; occ = vAO; float h = 0.0;
  float wob = (vn(p * 90.0) - 0.5) * 0.004 + (vn(p * 420.0) - 0.5) * 0.0006;   // strips aren't laid dead straight
  float ang = atan(p.x, p.y - 0.004);
  // --- which way the top strip runs here: t = across the strips, and its lap width
  float t, P = 0.019, id, fold = 0.0;
  float kn = smoothstep(-0.016, -0.028, p.z);                           // round the knuckles (on top of the rest)
  float wr = smoothstep(0.022, 0.036, p.z + wob * 2.0);                  // round the wrist
  if (th) { t = sT * 0.95 + ci.lat * 0.35; P = 0.016; }                  // once or twice round the thumb's base
  else if (onF > 0.5) { t = -sT + abs(latn) * 0.0035; P = 0.016; }       // down between the fingers, round their bases
  else if (kn > 0.5) { t = p.z + ang * 0.0028; P = 0.017; }
  else if (wr > 0.5) { t = p.z + ang * 0.0042; P = 0.020; }
  else if (dors > -0.15) {
    // the X over the back: two diagonal families, the later lap on top where they cross
    float i1, i2, t1 = p.z + p.x * 0.85, t2 = p.z - p.x * 0.85;
    float b1 = lap(t1 + wob, 0.019, i1), b2 = lap(t2 + wob, 0.019, i2);
    bool one = fract(b1 - b2 * 0.999 + 0.5 * hsh(vec3(i1, i2, 3.0))) > 0.5;
    t = one ? t1 : t2; P = 0.019; fold = one ? 0.0 : 1.0;
  }
  else { t = p.z * 0.95 + p.x * 0.18; P = 0.019; }                       // across the palm
  float b = lap(t + wob, P, id);
  // each lap lies on the one before: its edge (b = 0) is a rolled step up, the lap below runs into its shadow (b -> 1)
  float rollUp = smoothstep(0.0, 0.035, b);
  h += 0.00048 * (1.0 - b) * rollUp + 0.00006 * gauss(b - 0.02, 0.015);
  float tight = 0.45 + 0.55 * vn(vec3(p.x * 160.0, p.y * 160.0, t * 40.0 + id));   // how snug the edge lies, along it
  float shade = smoothstep(0.84, 1.0, b) * tight, lip = gauss(b - 0.018, 0.014);
  occ *= 1.0 - 0.32 * shade;
  // frayed threads lifting off the edges
  float fray = gauss(b - 0.01, 0.012) * step(0.6, vn(vec3(t * 1800.0, p.x * 700.0, p.y * 700.0)));
  // cotton fuzz, and soft wrinkles where the strip was pulled tight round the bones
  float fz = fbm(p * 650.0), fz2 = vn(p * 1500.0);
  h += 0.00002 * fz + 0.00001 * fz2;
  float wr2 = fbm(vec3(t * 260.0, p.x * 90.0 + id, p.y * 90.0));
  h += 0.00012 * (wr2 - 0.5); occ *= 0.95 + 0.1 * wr2;
  // bulk crease lines at the finger joints / wrist bend
  float fo = folds(0.0036, 0.003) + palmFolds(p);
  h -= fo * 0.0002; occ *= 1.0 - 0.25 * fo;
  // --- colour: off-white cotton, each lap a slightly different age, sweat and grime soaked in
  vec3 c = uTint * (0.94 + 0.06 * hsh(vec3(id, 1.3, 2.0))) * (0.94 + 0.05 * fz + 0.03 * fz2);
  float palmP = smoothstep(0.1, -0.4, dors);
  float grime = smoothstep(0.4, 0.8, fbm(p * 60.0 + 2.0)) * 0.45 + palmP * 0.3 + knuckles(p, 0.012) * 0.3 + shade * 0.3;
  c = mix(c, c * vec3(0.72, 0.71, 0.67), clamp(grime, 0.0, 1.0) * 0.6);
  c = mix(c, c * vec3(1.0, 0.95, 0.82), smoothstep(0.55, 0.8, fbm(p * 30.0 + 9.0)) * 0.3);   // old sweat stains
  c *= 1.0 - 0.14 * shade;
  c = mix(c, min(uTint * 1.08, vec3(1.0)), lip * 0.35 + fray * 0.5);
  // a little blood on the knuckles, soaked into the cotton: dark at the dried rims, a few small flecks round about
  float kb = knuckles(p, 0.0085) * smoothstep(-0.1, 0.5, dors);
  float bn = fbm(p * 240.0 + 11.0) * 0.75 + 0.25 * vn(p * 900.0);
  float bl = smoothstep(0.60, 0.70, bn + kb * 0.32 - 0.12) * smoothstep(0.08, 0.4, kb);
  float rim = bl * (1.0 - smoothstep(0.70, 0.78, bn + kb * 0.32 - 0.12));
  vec3 blood = mix(uTint2, uTint2 * vec3(0.62, 0.5, 0.46), 0.4 + 0.6 * fbm(p * 400.0));
  c = mix(c, mix(blood, blood * 0.62, rim), clamp(bl * 0.8, 0.0, 0.85));
  // and a pinkish halo where it wicked out thin
  float halo = smoothstep(0.52, 0.62, bn + kb * 0.32 - 0.12) * smoothstep(0.05, 0.3, kb) * (1.0 - bl);
  c = mix(c, c * mix(vec3(1.0), uTint2 * 3.0, 0.35), halo * 0.35);
  float sp = smoothstep(0.86, 0.9, vn(p * 1100.0)) * smoothstep(0.55, 0.8, fbm(p * 45.0 + 4.0)) * smoothstep(0.0, 0.5, dors) * smoothstep(0.0, -0.03, p.z);
  c = mix(c, blood * 0.85, sp * 0.75);
  col = c;
  // the gauze pad shows as a firmer, smoother hump under the strips
  rough = 0.94 - 0.1 * bl + 0.03 * fz;
  // ragged ends where the wrap stops on the fingers and arm
  float ed = edgeDist(p) + (vn(p * 600.0) - 0.5) * 0.0016;
  h += 0.00025 * smoothstep(0.004, 0.0015, ed);
  gCover *= step(0.0, ed);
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
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) head.add(put(mesh(new THREE.BoxGeometry(0.0065, 0.0035, 0.0024).translate(sx * 0.0032, 0, 0).rotateZ(-sx * 0.38), metal), { position: v3(sx * (R - 0.0012), 0.0042, sz * (R * 0.5 + 0.0016)) }));   // (the strap leaves the case across the wrist, so the lugs sit on those sides)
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
// ---------------------------------------------------------------- footwear
// Foot frame: origin 6 cm ahead of the ankle, the floor at y -0.04, the toe along -Z. Three makes, each an
// upper (one loft from the heel round to the toe), a sole (the welt or cupsole wall and the tread), laces, and
// for the work boot a shaft round the ankle: 'boot' (lug sole, toe cap, hooks up the shaft), 'trainer' (chunky
// cupsole, overlays, perforated toe) and 'shoe' (an oxford: thin leather sole, a stacked heel, a toe cap).
const FT_FLOOR = -0.04, FT_HEEL = 0.118, FT_TOE = -0.196;
const FT_S = [0, 0.015, 0.04, 0.08, 0.13, 0.19, 0.25, 0.29, 0.33, 0.38, 0.44, 0.5, 0.56, 0.62, 0.68, 0.74, 0.79, 0.84, 0.88, 0.92, 0.95, 0.975, 0.99, 1];
const FT_NA = 20;
function footShape(style, s) {
  const boot = style === 'boot', tr = style === 'trainer', dress = style === 'shoe';
  // the outline from above: narrow at the heel, widest across the ball, a rounded toe (fuller on a trainer, finer on an oxford)
  const toeT = Math.max(0, (s - 0.7) / 0.3), heelT = Math.max(0, 1 - s / 0.15);
  const W = (0.031 + 0.019 * sstep(0.04, 0.64, s) + (dress ? 0 : 0.003)) * Math.sqrt(Math.max(0, 1 - toeT ** (tr ? 2.2 : dress ? 3.4 : 2.3))) * Math.sqrt(Math.max(0, 1 - heelT * heelT));
  // the tread: flat under the heel and the ball, the toe sprung up off the floor, the waist lifted under the arch
  const spring = (tr ? 0.016 : 0.014) * Math.max(0, (s - 0.76) / 0.24) ** 1.8;
  const arch = dress ? 0.012 * sstep(0.25, 0.3, s) * (1 - sstep(0.47, 0.58, s)) : boot ? 0.008 * sstep(0.26, 0.3, s) * (1 - sstep(0.46, 0.56, s)) : 0.003 * Math.sin(Math.PI * clamp((s - 0.25) / 0.35, 0, 1));
  const bot = spring + arch;
  // the sole's top: a stacked heel down to a thinner forefoot (a deep midsole on a trainer)
  const heelH = dress ? 0.027 : boot ? 0.034 : 0.028, foreH = dress ? 0.010 : boot ? 0.019 : 0.019;
  const top = spring + heelH + (foreH - heelH) * sstep(0.2, 0.62, s);
  // the upper: collar at the heel, rising over the instep, falling to the toe box, closing down at the tip
  const collar = boot ? 0.092 : dress ? 0.068 : 0.083, instep = boot ? 0.097 : tr ? 0.094 : 0.083;
  const toeBox = spring + (tr ? 0.054 : dress ? 0.041 : 0.058);
  let up = s < 0.4 ? collar + (instep - collar) * sstep(0.18, 0.4, s) : instep + (toeBox - instep) * sstep(0.4, 0.9, s);
  up += (top - up) * 0.55 * toeT ** 3;
  return { W, bot, top, up, welt: dress ? 0.0032 : boot ? 0.0055 : 0.0025, cup: tr ? 0.006 : 0 };
}
// a point on the upper: s along (0 heel, 1 toe), a round (0 under the foot, 0.25 one side, 0.5 on top, 0.75 the other)
function footPt(style, s, a, out = []) {
  const { W, top, up } = footShape(style, s), ang = a * Math.PI * 2, sx = Math.sin(ang), cy = Math.cos(ang), mid = top + (up - top) * 0.3;
  out[0] = Math.sign(sx) * Math.abs(sx) ** (cy > 0 ? 0.35 : 0.75) * W * (cy > 0 ? 1 : 1 - 0.1 * -cy);
  out[1] = FT_FLOOR + (cy > 0 ? mid + (top - mid) * Math.abs(cy) ** 0.4 : mid + (up - mid) * (-cy) ** 0.85);
  out[2] = FT_HEEL + (FT_TOE - FT_HEEL) * s;
  return out;
}
// a loft along the shoe: rings of [x, y, z, u, v] (each ring the same count), faced away from the ring's middle
function footLoft(rings, ends = true) {
  const pos = [], uv = [], idx = [], nr = rings[0].length;
  const col = rings[0][0].length > 5 ? [] : null;
  for (const ring of rings) for (const [x, y, z, u, v, k] of ring) { pos.push(x, y, z); uv.push(u, v); col?.push(k, k, k); }
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i + 1 < nr; i++) { const a = j * nr + i, b = a + nr; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  // which way out: the faces should look away from the middle of their ring
  let out = 0;
  for (let k = 0; k < idx.length; k += 3) {
    const [a, b, c] = [idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3], j = Math.floor(idx[k] / nr), ring = rings[j];
    let my = 0, mx = 0; for (const p of ring) { mx += p[0]; my += p[1]; } mx /= nr; my /= nr;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz;
    out += nx * (pos[a] - mx) + ny * (pos[a + 1] - my);
  }
  if (out < 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // the closed ends (heel and toe, where the ring shrinks to a line): face back and forward, not sideways
  if (ends) {
    const N = g.attributes.normal, R = rings.length;
    for (const [j, k, dz] of [[0, 1, 1], [R - 1, R - 2, -1]]) for (let i = 0; i < nr; i++) {
      const nx = N.getX(k * nr + i) * 0.3, ny = N.getY(k * nr + i), l = Math.hypot(nx, ny, 1);
      N.setXYZ(j * nr + i, nx / l, ny / l, dz / l);
    }
  }
  return g;
}
// the picture's layout (512 x 256): the upper over rows 0-200 (x along the shoe, heel to toe; y round it), the boot's shaft below
const FT_UP = 200 / 256;
const FOOTWEAR = {};
function footwear(style) {
  if (FOOTWEAR[style]) return FOOTWEAR[style];
  const boot = style === 'boot', tr = style === 'trainer', dress = style === 'shoe', P = [];
  // the upper
  const upper = footLoft(FT_S.map(s => { const r = []; for (let i = 0; i <= FT_NA; i++) { const a = i / FT_NA; footPt(style, s, a, P); r.push([P[0], P[1], P[2], 0.002 + s * 0.996, 1 - a * FT_UP]); } return r; }));
  // the sole: the welt ledge (the cupsole wall hugging the upper on a trainer), the side wall, the tread; doubled points keep the edges crisp
  const sole = footLoft(FT_S.map(s => {
    const { W, bot, top, welt, cup } = footShape(style, s), z = FT_HEEL + (FT_TOE - FT_HEEL) * s, y = h => FT_FLOOR + h;
    const w = W + welt * Math.min(1, W / 0.018), wb = w + (tr ? 0.0015 : 0), lip = top + cup, inner = (W + 0.0006) * (cup ? 1 : 0.86);
    // the wall in two bands: the midsole (or welt and stacked leather) over the outsole (rubber, lugs) - shaded apart
    const band = bot + (tr ? 0.008 : boot ? 0.009 : 0.003), wm = (wb + w) / 2, hi = 1, lo = tr ? 0.36 : boot ? 0.6 : 0.8;
    const pts = [[-inner, lip, hi], [-w, lip, hi], [-w, lip, hi], [-wm, band, hi], [-wm, band, lo], [-wb, bot + 0.003, lo], [-wb, bot + 0.003, lo * 0.8], [-wb * 0.95, bot, lo * 0.8],
      [wb * 0.95, bot, lo * 0.8], [wb, bot + 0.003, lo * 0.8], [wb, bot + 0.003, lo], [wm, band, lo], [wm, band, hi], [w, lip, hi], [w, lip, hi], [inner, lip, hi]];
    return pts.map(([x, h, k], i) => [W > 1e-5 ? x : 0, y(h), z, s, i / (pts.length - 1), k]);   // (closed to a line at the heel and toe)
  }));
  // a trainer's midsole flares out a little toward the floor; a boot's lugs step down under the heel and ball
  // laces: criss-crossed between eyelets up the throat, a bow at the top
  const rows = boot ? [0.43, 0.49, 0.55, 0.61, 0.67] : tr ? [0.40, 0.455, 0.51, 0.565, 0.62, 0.675] : [0.45, 0.5, 0.55, 0.6, 0.65];
  const da = boot ? 0.062 : tr ? 0.058 : 0.034, r = boot ? 0.0019 : tr ? 0.0022 : 0.0013, lift = boot ? 0.0022 : 0.0018;
  const at = (s, a, dh = 0) => { footPt(style, s, a, P); return new THREE.Vector3(P[0], P[1] + dh, P[2]); };
  const parts = [];
  const tube = (pts, rr = r) => { const g = tubeThrough(pts, rr, 8, 4); g.deleteAttribute('uv'); parts.push(g); };
  rows.slice().reverse().forEach((s, k, R) => {
    if (k === 0) tube([at(s, 0.5 - da, lift), at(s, 0.5, lift * 1.6), at(s, 0.5 + da, lift)]);   // the bar across the lowest pair
    if (k + 1 < R.length) { const s2 = R[k + 1]; for (const d of [-1, 1]) tube([at(s, 0.5 + d * da, lift), at((s + s2) / 2, 0.5, lift * 1.5), at(s2, 0.5 - d * da, lift)]); }
  });
  // boot hooks: the laces carry on up the front of the shaft
  const shaftC = 0.062, srx = 0.04, shaftPt = (h, th, grow = 0) => { const c = Math.cos(th); return new THREE.Vector3(Math.sin(th) * (srx + grow), FT_FLOOR + h, shaftC - c * ((c > 0 ? 0.049 : 0.037) + grow)); };
  let bowAt = at(rows[0], 0.5, lift * 2.5);
  if (boot) {
    const hs = [0.108, 0.125, 0.142], th = 0.36;
    let prev = [at(rows[0], 0.5 - da, lift), at(rows[0], 0.5 + da, lift)];
    for (const h of hs) {
      const next = [shaftPt(h, -th, 0.004), shaftPt(h, th, 0.004)];
      for (const d of [0, 1]) tube([prev[d], prev[d].clone().lerp(next[1 - d], 0.5).add(new THREE.Vector3(0, 0, -0.006)), next[1 - d]]);
      prev = next;
      for (const p of next) { const hk = new THREE.SphereGeometry(0.0032, 6, 4); hk.translate(p.x, p.y, p.z - 0.001); hk.deleteAttribute('uv'); parts.push(hk); }
    }
    bowAt = shaftPt(0.146, 0, 0.007);
  }
  // the bow: two loops and two ends
  {
    const b = bowAt, side = new THREE.Vector3(1, 0, 0), fwd = boot ? new THREE.Vector3(0, -0.25, -1).normalize() : new THREE.Vector3(0, 0.35, -1).normalize(), upv = new THREE.Vector3().crossVectors(fwd, side).normalize();
    const p = (x, f, u) => b.clone().addScaledVector(side, x).addScaledVector(fwd, f).addScaledVector(upv, u);
    for (const d of [-1, 1]) {
      tube([p(0, 0, 0.001), p(d * 0.012, -0.004, 0.004), p(d * 0.022, 0.002, 0.003), p(d * 0.014, 0.007, 0.002), p(0, 0.001, 0.0015)]);
      tube([p(0, 0, 0.001), p(d * 0.006, 0.012, 0.001), p(d * 0.01, 0.026, -0.003)]);
    }
    const knot = new THREE.SphereGeometry(r * 2.2, 6, 4); knot.translate(b.x, b.y, b.z); knot.deleteAttribute('uv'); parts.push(knot);
  }
  const laces = mergeGeos(parts); laces.computeVertexNormals();
  // the shaft (only the boot shows one): round the ankle, a padded collar rolled over at the top
  const sh = [[0.05, 1.02, 0], [0.07, 1, 0.08], [0.1, 0.99, 0.35], [0.125, 0.99, 0.62], [0.146, 1.0, 0.9], [0.153, 1.03, 0.96], [0.158, 1.01, 1], [0.156, 0.93, 1]];
  const shaft = footLoft(sh.map(([h, k, v]) => { const ring = []; for (let i = 0; i <= 28; i++) { const th = i / 28 * Math.PI * 2, p = shaftPt(h, th); ring.push([(p.x) * k, p.y, shaftC + (p.z - shaftC) * k, 0.002 + i / 28 * 0.996, 1 - (FT_UP + (1 - FT_UP) * (1 - v)) * 0.999]); } return ring; }), false);
  return FOOTWEAR[style] = { upper, sole, laces, shaft };
}
// the pictures: drawn pale so the outfit's colour tints them (FEET), the details in shade
const footMap = style => tex('foot_' + style, () => canvasTex(512, 256, (g, W, H) => {
  const boot = style === 'boot', tr = style === 'trainer', dress = style === 'shoe', UH = 200;
  const X = s => s * W, Y = a => a * UH;
  // the side seams' rounds (a) and the eyestay's
  const da = boot ? 0.062 : tr ? 0.058 : 0.034;
  g.fillStyle = tr ? '#f4f4f2' : '#e6e1dc'; g.fillRect(0, 0, W, H);
  if (!tr) {   // leather: soft mottling, creases over the ball
    for (let i = 0; i < 160; i++) { const x = ar() * W, y = ar() * H, r = 6 + ar() * 30, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, ar() < 0.55 ? 'rgba(60,40,30,.10)' : 'rgba(255,255,255,.12)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.strokeStyle = 'rgba(40,25,15,.22)'; g.lineWidth = 1;
    for (let i = 0; i < 14; i++) { const x = X(0.56 + ar() * 0.14); g.beginPath(); g.moveTo(x, Y(0.3 + ar() * 0.05)); g.quadraticCurveTo(x + 6, Y(0.5), x + (ar() - 0.5) * 8, Y(0.66 + ar() * 0.05)); g.stroke(); }
  } else {   // knit / mesh: a fine grid
    g.fillStyle = 'rgba(0,0,0,.05)'; for (let y = 0; y < UH; y += 3) for (let x = (y / 3 & 1) * 2; x < W; x += 4) g.fillRect(x, y, 2, 2);
  }
  // seams: a dark line with stitching beside it
  const seam = (pts, stitch = 1, dark = 0.35, wd = 1.4) => {
    g.strokeStyle = `rgba(20,12,8,${dark})`; g.lineWidth = wd; g.beginPath(); pts.forEach(([s, a], i) => i ? g.lineTo(X(s), Y(a)) : g.moveTo(X(s), Y(a))); g.stroke();
    if (!stitch) return;
    g.save(); g.setLineDash([3, 2.5]); g.strokeStyle = boot ? 'rgba(250,215,120,.95)' : tr ? 'rgba(0,0,0,.28)' : 'rgba(30,20,15,.45)'; g.lineWidth = 1;
    for (const off of stitch === 2 ? [-3, 3] : [3]) { g.beginPath(); pts.forEach(([s, a], i) => i ? g.lineTo(X(s) + off, Y(a)) : g.moveTo(X(s) + off, Y(a))); g.stroke(); }
    g.restore();
  };
  const curve = (f, a0, a1, n = 24) => { const p = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([f(a), a]); } return p; };
  // the low line where the upper meets the sole (a welt stitch on the leather ones)
  for (const a of [0.07, 0.93]) seam([[0, a], [1, a]], boot ? 1 : dress ? 1 : 0, 0.18);
  // heel counter
  for (const sg of [-1, 1]) seam(curve(a => 0.2 - 0.07 * ((a - 0.5) / 0.4) ** 2 * (sg > 0 ? 1 : 1), sg > 0 ? 0.5 : 0.1, sg > 0 ? 0.9 : 0.5), 2);
  // vamp / quarter seams up each side to the eyestay
  for (const sg of [-1, 1]) seam(curve(a => 0.38 + 0.05 * Math.abs(a - 0.5) / 0.4, 0.5 + sg * 0.1, 0.5 + sg * 0.4), dress ? 1 : 2);
  // the throat: eyestays either side, the tongue between
  g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(X(0.36), Y(0.5 - da * 0.75), X(0.36) * 0.95, Y(da * 1.5));
  for (const sg of [-1, 1]) seam([[0.38, 0.5 + sg * (da + 0.02)], [0.72, 0.5 + sg * (da + 0.012)], [0.75, 0.5]], 1, 0.3);
  const rows = boot ? [0.43, 0.49, 0.55, 0.61, 0.67] : tr ? [0.40, 0.455, 0.51, 0.565, 0.62, 0.675] : [0.45, 0.5, 0.55, 0.6, 0.65];
  for (const s of rows) for (const sg of [-1, 1]) { const x = X(s), y = Y(0.5 + sg * da); g.fillStyle = 'rgba(15,10,8,.75)'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); g.fillStyle = boot ? 'rgba(230,220,200,.9)' : tr ? 'rgba(255,255,255,.9)' : 'rgba(60,50,45,.8)'; g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); }
  // the collar: a padded band round the top at the back
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, Y(0.4), X(0.3), Y(0.2));
  seam([[0, 0.4], [0.3, 0.4], [0.36, 0.5 - da - 0.02]], 1, 0.25); seam([[0, 0.6], [0.3, 0.6], [0.36, 0.5 + da + 0.02]], 1, 0.25);
  if (boot) {   // a toe cap and a pull tab
    seam(curve(a => 0.79 - 0.09 * ((a - 0.5) / 0.38) ** 2, 0.12, 0.88), 2, 0.45);
  } else if (dress) {   // an oxford's straight toe cap with a punched line, and fine creasing
    const cap = curve(a => 0.8 - 0.03 * ((a - 0.5) / 0.38) ** 2, 0.12, 0.88);
    seam(cap, 1, 0.5, 1.2);
    g.fillStyle = 'rgba(10,8,6,.55)'; for (const [s, a] of cap) if (a > 0.15 && a < 0.85) { g.beginPath(); g.arc(X(s) + 6, Y(a), 1.1, 0, 7); g.fill(); }
  } else {   // a trainer's overlays: the toe bumper, a mudguard round the bottom, two side panels, the heel tab
    g.fillStyle = 'rgba(0,0,0,.07)';
    g.beginPath(); g.moveTo(X(0.84), 0); g.lineTo(X(1), 0); g.lineTo(X(1), UH); g.lineTo(X(0.84), UH); g.bezierCurveTo(X(0.8), Y(0.7), X(0.8), Y(0.3), X(0.84), 0); g.fill();
    seam(curve(a => 0.84 - 0.04 * Math.sin(Math.PI * a), 0, 1), 1, 0.3);
    g.fillRect(0, 0, W, Y(0.13)); g.fillRect(0, Y(0.87), W, UH - Y(0.87));
    seam([[0, 0.13], [1, 0.13]], 1, 0.25); seam([[0, 0.87], [1, 0.87]], 1, 0.25);
    for (const sg of [-1, 1]) for (const k of [0, 1]) {
      const a0 = 0.5 + sg * (0.17 + k * 0.09); g.fillStyle = 'rgba(70,75,85,.35)';
      g.beginPath(); g.moveTo(X(0.2), Y(a0 + sg * 0.1)); g.bezierCurveTo(X(0.35), Y(a0 + sg * 0.05), X(0.5), Y(a0), X(0.66), Y(a0 - sg * 0.06));
      g.lineTo(X(0.66), Y(a0 - sg * 0.03)); g.bezierCurveTo(X(0.5), Y(a0 + sg * 0.03), X(0.35), Y(a0 + sg * 0.08), X(0.2), Y(a0 + sg * 0.14)); g.fill();
    }
    g.fillStyle = 'rgba(0,0,0,.22)'; for (let s = 0.86; s < 0.97; s += 0.018) for (let a = 0.38; a <= 0.62; a += 0.035) { g.beginPath(); g.arc(X(s), Y(a), 1.2, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(60,65,75,.45)'; g.fillRect(0, Y(0.44), X(0.05), Y(0.12));
  }
  // the shaft strip: leather, the lace opening at the front (both ends of the strip), the padded collar at the top
  if (boot) {
    const y0 = UH, sh = H - UH;
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, y0, W, sh * 0.16);
    seam([[0, (y0 + sh * 0.16) / UH], [1, (y0 + sh * 0.16) / UH]], 2, 0.3);
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, y0, 26, sh); g.fillRect(W - 26, y0, 26, sh);
    for (const x of [30, W - 30]) seam([[x / W, y0 / UH], [x / W, 1.28]], 1, 0.3);
  }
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

// the jeans round the hips at height y (hips frame), angle a: [x, z]
function hipsPoint(y, a) {
  const hw = 0.147 + 0.020 * sstep(0.07, -0.04, y) - 0.040 * sstep(-0.075, -0.125, y), hd = 0.100 + 0.008 * sstep(0.06, -0.03, y) - 0.025 * sstep(-0.06, -0.12, y);
  const c = Math.cos(a), sn = Math.sin(a), e = 2 / 2.5;
  const x = Math.sign(sn) * Math.abs(sn) ** e * hw;
  let z = -Math.sign(c) * Math.abs(c) ** e * hd;
  if (c < 0) z += 0.012 * c * c * sstep(0.04, -0.04, y) * sstep(-0.12, -0.06, y);   // seat
  return [x, z];
}
const HIPS_UP = 0.244;   // torso frame y + this = hips frame y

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
  G.hips = radialLoft(hy.map(y => [y, a => hipsPoint(y, a)]), 40, false, true);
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
  // footwear (see footwear()): the work boot by default; outfits swap the make (setFootwear)
  { const F = footwear('boot'); G.boot = F.upper; G.shaft = F.shaft; G.sole = F.sole; G.laces = F.laces; }
  // Outfits read the second set of picture coordinates. The plain collar and cuffs share the shirt's material, and a map
  // load compiles hidden parts too, so without a second set on them the jacket's shader failed and its torso vanished.
  for (const g of Object.values(G)) if (g?.attributes?.uv && !g.attributes.uv1) g.setAttribute('uv1', g.attributes.uv);
  return BODY_GEO = G;
}

const SKIN_FLAT = 0xd8ab8a;   // the neck: plain skin, close to the hands' and the remote faces' tone
// opts: { shirt: hex (default dark grey), pants: hex, boots: hex, glove, gloveColor, items, tone, outfit: 'brawler' (or shirtless: true) }
export function makeBody(opts = {}) {
  const G = bodyGeometry();
  const g = new THREE.Group(); g.visible = false; g.name = 'body';
  // each part its own material (main.js stains them one by one); pictures shared
  const shirtTex = shirtMap();
  const cloth = (bump, scale) => new THREE.MeshStandardMaterial({ color: opts.shirt ?? 0x3a3f47, map: shirtTex, bumpMap: bump, bumpScale: scale, roughness: 0.92, metalness: 0, envMap: ENV, envMapIntensity: 0.15 });
  const shirt = cloth(shirtFolds(), 3.0), sleeveMat = cloth(sleeveFolds(), 3.0);
  const denim = (bump) => new THREE.MeshStandardMaterial({ color: opts.pants ?? 0xffffff, map: denimMap(), bumpMap: bump, bumpScale: 2.5, roughness: 0.95, metalness: 0, envMap: ENV, envMapIntensity: 0.12 });
  const pants = denim(jeansFolds()), shinMat = denim(shinFolds());
  const boot = new THREE.MeshStandardMaterial({ color: opts.boots ?? 0x80553a, map: footMap('boot'), bumpMap: nap(), bumpScale: 0.3, roughness: 0.55, metalness: 0, envMap: ENV, envMapIntensity: 0.4 });
  const sole = new THREE.MeshStandardMaterial({ color: 0x2a2826, vertexColors: true, roughness: 0.8, envMap: ENV, envMapIntensity: 0.2 });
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
  // (each arm part its own material: a bare arm's pictures differ between the upper arm and the elbow)
  const armMats = [];
  const arms = [0, 1].map(i => {
    const mu = sleeveMat.clone(), mf = sleeveMat.clone(); armMats.push(mu, mf);
    const up = limb(G.upper, mu, 'upperArm'), fo = limb(G.fore, mf, 'foreSleeve');
    const roll = new THREE.Mesh(G.cuffRoll, sleeveMat); roll.name = 'cuffRoll'; fo.add(roll);
    return [up, fo];
  });
  const legs = [0, 1].map(() => [limb(G.thigh, pants, 'thigh'), limb(G.shin, shinMat, 'shin')]);
  const feet = [0, 1].map(() => {
    const f = new THREE.Mesh(G.boot, boot); f.name = 'boot'; g.add(f);
    const sh = new THREE.Mesh(G.shaft, boot); sh.name = 'shaft'; f.add(sh);
    for (const [geo, m, name] of [[G.sole, sole, 'sole'], [G.laces, lace, 'laces']]) { const p = new THREE.Mesh(geo, m); p.name = name; f.add(p); }
    return f;
  });
  const body = {
    g, torso, hips, neck, neckFrame, feet, wrists: [], arms, legs, shirt, sleeve: sleeveMat, pants, boot, sole, lace, neckMat, outfit: null, kit: null, outfitMeshes: [],
    phase: 0, speed: 0, last: new V3(), opts: { ...opts },
    spareHands: [], stumps: null, elbows: [new V3(), new V3()], shoulders: [new V3(), new V3()], neckBase: new V3(),
  };
  // the arms' own hands, shown when nothing holds that arm up (a desktop player's free hand)
  body.spareHands = ['left', 'right'].map(side => { const h = buildHand(side, { glove: opts.glove, gloveColor: opts.gloveColor, tone: opts.tone }); h.visible = false; h.userData.pose(0.3, 0.35); g.add(h); return h; });
  if (opts.items) body.undress = dressPlayer({ body, left: null, right: null }, opts.items);
  // the spare hands wear the same gloves as the player's own
  body.setGlove = (id, color) => { for (const h of body.spareHands) h.userData.setGlove(id, color); };
  // the plain clothes as made, to go back to from an outfit (the live materials change)
  const snap = m => ({ color: m.color.clone(), map: m.map, bumpMap: m.bumpMap, bumpScale: m.bumpScale, roughness: m.roughness, metalness: m.metalness, envMapIntensity: m.envMapIntensity });
  body.look0 = { shirt: snap(shirt), sleeve: snap(sleeveMat), pants: snap(pants), shin: snap(shinMat), boot: snap(boot), sole: sole.color.clone(), lace: lace.color.clone() };
  body.setOutfit = o => setOutfit(body, o);
  body.dispose = () => { if (body.kit) undressOutfit(body); for (const m of [shirt, sleeveMat, ...armMats, pants, shinMat, boot, sole, lace, neckMat, ...(body.beltMats ?? [])]) m.dispose(); body.undress?.(); for (const h of body.spareHands) h.userData.dispose(); };
  const fit = opts.outfit === 'brawler' || OUTFITS[opts.outfit] ? opts.outfit : opts.shirtless ? 'brawler' : null;
  if (fit) setOutfit(body, fit);
  return body;
}

// ================================================================ the brawler: no shirt
// setOutfit(body, 'brawler') swaps the shirt and sleeves for a bare, hard-trained torso and arms (same meshes, so
// anything keyed to them, like main.js's stains, carries on), darkens the jeans and buckles a belt on.
// setOutfit(body, null) puts the shirt back. The bare forearm and hand are the hand's own (buildHand).
// the bare torso's skin at height y (torso frame), angle a (0 = straight ahead, + to the right)
function bareTorsoPoint(y, a, out = new V3()) {
  const c = Math.cos(a), s = Math.sin(a), side = Math.abs(s), fw = Math.max(0, c) ** 1.2, bw = Math.max(0, -c) ** 1.2;
  const [, , , cz] = torsoRing(Math.min(y, 0.229));
  const base = torsoPoint(Math.min(y, 0.2), a), x0 = base.x, X = Math.abs(x0);
  let d = 0;
  // V shape: a hard waist, a wide ribcage and back, broad shoulders, the trapezius sloping up to the neck
  d -= 0.007 * sstep(-0.01, -0.12, y) * side ** 2;
  d += 0.008 * Math.exp(-(((y - 0.11) / 0.06) ** 2)) * side ** 1.5;
  d += 0.002 * Math.exp(-(((y - 0.168) / 0.03) ** 2)) * side ** 2;
  d += 0.007 * Math.exp(-(((y - 0.2) / 0.025) ** 2)) * sstep(0.03, 0.07, X) * (1 - sstep(0.12, 0.155, X)) * (0.45 + 0.55 * bw);
  // pectorals: a full slab with a crisp lower edge rising toward the armpit, split down the breastbone
  const yL = 0.07 + 0.32 * Math.max(0, X - 0.05);
  const pec = fw * sstep(0.004, 0.028, X) * (1 - sstep(0.105, 0.15, X)) * sstep(yL - 0.008, yL + 0.005, y) * (1 - sstep(0.15, 0.205, y));
  d += 0.0155 * pec * (0.62 + 0.38 * Math.exp(-(((y - yL - 0.018) / 0.026) ** 2)));
  d -= 0.004 * fw * Math.exp(-((x0 / 0.012) ** 2)) * sstep(0.05, 0.09, y) * (1 - sstep(0.17, 0.2, y));
  // collarbones
  d += 0.0025 * fw * Math.exp(-(((y - 0.203 + 0.05 * X) / 0.006) ** 2)) * sstep(0.02, 0.04, X) * (1 - sstep(0.11, 0.14, X));
  // the six-pack: two columns of blocks, the white line between them, tendon lines across
  const absY = sstep(-0.17, -0.145, y) * (1 - sstep(0.05, 0.075, y));
  const colm = sstep(0.003, 0.012, X) * (1 - sstep(0.044, 0.064, X));
  let line = 0; for (const yl of [0.045, 0.008, -0.034]) line = Math.max(line, Math.exp(-(((y - yl - 0.004 * X / 0.05) / 0.0055) ** 2)));
  d += fw * absY * colm * 0.0075 - 0.002 * fw * absY * line * colm;
  d -= 0.003 * fw * Math.exp(-((x0 / 0.008) ** 2)) * sstep(-0.13, -0.09, y) * (1 - sstep(0.06, 0.08, y));
  // obliques over the hips, the V line in front of them, the saw-tooth serratus below the armpit
  d += 0.0055 * Math.exp(-(((side - 0.86) / 0.2) ** 2)) * sstep(-0.172, -0.14, y) * (1 - sstep(-0.06, 0.0, y));
  { const ax = 0.088, ay = -0.10, bx = 0.042, by = -0.18, ux = bx - ax, uy = by - ay, t = clamp(((X - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy), 0, 1); d -= 0.0032 * fw * Math.exp(-((Math.hypot(X - ax - ux * t, y - ay - uy * t) / 0.006) ** 2)); }
  d += 0.0024 * Math.exp(-(((side - 0.8) / 0.12) ** 2)) * (c > 0 ? 1 : 0.35) * Math.max(0, Math.sin((y - 0.01 + 0.02 * side) * 6.2832 / 0.024)) * sstep(0.0, 0.03, y) * (1 - sstep(0.085, 0.105, y));
  // the back: a deep spine groove between the long muscles, shoulder blades, lats flaring under them
  d -= 0.0045 * bw * Math.exp(-((x0 / 0.011) ** 2)) * (1 - sstep(0.19, 0.22, y));
  d += 0.0055 * bw * Math.exp(-(((X - 0.027) / 0.012) ** 2)) * (1 - sstep(0.02, 0.09, y));
  d += 0.006 * bw * Math.exp(-(((X - 0.072) / 0.028) ** 2) - (((y - 0.148) / 0.034) ** 2));
  d += 0.005 * Math.max(0, -c) ** 0.6 * Math.exp(-(((side - 0.75) / 0.16) ** 2)) * Math.exp(-(((y - 0.07) / 0.05) ** 2));
  // from skin to radius, then into the jeans at the waist and round into the neck at the top
  const sh = 0.975;
  let px = x0 * sh, pz = (base.z - cz) * sh, r = Math.hypot(px, pz) || 1;
  px += px / r * d; pz += pz / r * d;
  const jk = sstep(-0.148, -0.172, y);
  if (jk > 0) { const [jx, jz] = hipsPoint(Math.min(0.075, y + HIPS_UP), a); px = lerp(px, jx * 0.985, jk); pz = lerp(pz, jz * 0.985 - cz, jk); }
  const nk = sstep(0.198, 0.252, y);
  if (nk > 0) { px = lerp(px, Math.sin(a) * 0.057, nk); pz = lerp(pz, -Math.cos(a) * 0.052 + 0.006 - cz, nk); }
  return out.set(px, y, pz + cz);
}
// how far each vertex sits in a hollow (from its neighbours) as an occlusion term, for the baked pictures
function cavityAO(g, k = 30) {
  const P = g.attributes.position, N = g.attributes.normal, I = g.index.array, n = P.count;
  const sum = new Float32Array(n * 3), cnt = new Float32Array(n);
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3]; for (const [u, v] of [[a, b], [b, a]]) { sum[u * 3] += P.getX(v); sum[u * 3 + 1] += P.getY(v); sum[u * 3 + 2] += P.getZ(v); cnt[u]++; } }
  const ao = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = Math.max(1, cnt[i]), lx = sum[i * 3] / c - P.getX(i), ly = sum[i * 3 + 1] / c - P.getY(i), lz = sum[i * 3 + 2] / c - P.getZ(i);
    ao[i] = clamp(1 - k * Math.max(0, lx * N.getX(i) + ly * N.getY(i) + lz * N.getZ(i)), 0.6, 1);
  }
  g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1));
  return g;
}
const UPPER_L = 0.30;
let BARE_GEO = null;
function bareGeometry() {
  if (BARE_GEO) return BARE_GEO;
  const G = {};
  // torso: inside the jeans' waistband up to the root of the neck; the seam down the spine
  const ys = [-0.231, -0.215, -0.2, -0.188, -0.176, -0.166, -0.156, -0.146, -0.136, -0.126, -0.116, -0.106, -0.094, -0.082, -0.07, -0.058, -0.046, -0.034, -0.022, -0.01, 0.002, 0.014, 0.026, 0.038, 0.05, 0.062, 0.074, 0.084, 0.094, 0.104, 0.114, 0.124, 0.134, 0.145, 0.156, 0.167, 0.178, 0.188, 0.196, 0.203, 0.21, 0.217, 0.224, 0.232, 0.24, 0.25, 0.258];
  G.torso = cavityAO(radialLoft(ys.map(y => [y, a => { const p = bareTorsoPoint(y, a + Math.PI); return [p.x, p.z]; }]), 64, true, false));
  // upper arm: shoulder (y -0.5) to elbow (y 0.5), round at both ends; a = 0 is the back of the arm
  const capH = 0.05 / UPPER_L, capE = 0.03 / UPPER_L, up = [];
  for (let k = 0; k < 6; k++) { const ang = k / 6 * Math.PI / 2; up.push([-0.5 - Math.cos(ang) * capH, Math.sin(ang) * 0.999 + 0.001, 0]); }
  for (let k = 0; k <= 22; k++) up.push([-0.5 + k / 22, 1, k / 22]);
  for (let k = 1; k < 5; k++) { const ang = k / 5 * Math.PI / 2; up.push([0.5 + Math.sin(ang) * capE, Math.cos(ang) * 0.999 + 0.001, 1]); }
  const upperR = (t, a) => {
    const c = Math.cos(a), sa = Math.abs(Math.sin(a));
    const del = Math.exp(-(((t - 0.1) / 0.17) ** 2)) * (0.6 + 0.4 * sa);
    const bi = Math.exp(-(((t - 0.55) / 0.19) ** 2)) * Math.max(0, -c) ** 1.4;
    const tri = Math.exp(-(((t - 0.38) / 0.2) ** 2)) * Math.max(0, c) ** 1.6, triL = Math.exp(-(((t - 0.3) / 0.12) ** 2)) * Math.exp(-(((Math.abs(a) - 0.75) / 0.3) ** 2));
    const brach = Math.exp(-(((t - 0.74) / 0.12) ** 2)) * sa ** 2, groove = Math.exp(-(((t - 0.43) / 0.05) ** 2)) * sa * (1 - Math.max(0, -c));
    return 0.050 - 0.0095 * t + 0.017 * del + 0.0135 * bi + 0.0105 * tri + 0.003 * triL + 0.004 * brach - 0.0025 * groove;
  };
  G.upper = radialLoft(up.map(([y, rr, t]) => [y, a => { const r = upperR(t, a) * rr; return [Math.sin(a) * r, -Math.cos(a) * r * 0.95]; }]), 32, true, false);
  // the elbow and the top of the forearm: from the elbow (y -0.5) down inside the hand's own bare forearm, a hair
  // smaller than it there, so the forearm's skin carries on unbroken and this only shows past its end. The forearm's
  // centre sits a little toward the back of the hand: -x in the limb's frame for a left arm, +x for a right.
  const FL = FORE_LEN, fe = -0.25, sEnd = (FOREARM_END - WRIST.z) / FL, yEnd = 0.5 - sEnd;   // where the forearm's full width stops
  const [fw0, fh0, fc0] = armSection(FOREARM_END);
  const foreGeo = dorsal => {
    const fr = [];
    for (let k = 0; k < 5; k++) { const ang = k / 5 * Math.PI / 2; fr.push([-0.5 - Math.cos(ang) * 0.036 / FL, Math.sin(ang) * 0.999 + 0.001]); }
    for (let k = 0; k <= 12; k++) fr.push([-0.5 + k / 12 * (fe + 0.5), 1]);
    return radialLoft(fr.map(([y, rr]) => [y, a => {
      // from the elbow's own shape to just over the forearm's end, then tucking inside it toward the wrist
      const k = sstep(-0.5, yEnd - 0.04, y), off = lerp(0.0007, -0.003, sstep(yEnd + 0.005, fe, y));
      const rx = lerp(0.0375, fh0 + off, k) * rr, rz = lerp(0.0415, fw0 + off, k) * rr, cx = dorsal * lerp(0.002, fc0, k);
      return [Math.sin(a) * rx + cx, -Math.cos(a) * rz];
    }]), 26, false, false);
  };
  G.foreL = foreGeo(-1); G.foreR = foreGeo(1);
  // the bakes' copies at true length (the limbs are unit length along y, stretched when placed)
  const scaled = (g, L) => { const c = g.clone(); c.scale(1, L, 1); c.computeVertexNormals(); return cavityAO(c); };
  G.upperBake = scaled(G.upper, UPPER_L); G.foreBake = scaled(G.foreL, FL);
  G.upper.setAttribute('aAO', G.upperBake.attributes.aAO); G.foreL.setAttribute('aAO', G.foreBake.attributes.aAO); G.foreR.setAttribute('aAO', G.foreBake.attributes.aAO);
  // a leather belt over the jeans' waistband, and its buckle (hips frame)
  const y0 = 0.034, y1 = 0.071;
  G.belt = radialLoft([[y0, 0], [y0 + 0.002, 0.0032], [y1 - 0.002, 0.0032], [y1, 0]].map(([y, o]) => [y, a => { const [x, z] = hipsPoint(y, a), r = Math.hypot(x, z) || 1, k = (r + 0.0028 + o * 0.6) / r; return [x * k, z * k]; }]), 56);
  { const U = G.belt.attributes.uv; for (let i = 0; i < U.count; i++) U.setX(i, (U.getX(i) + 0.5) % 1.0001); }
  const [bx, bz] = hipsPoint((y0 + y1) / 2, 0.08), fz = bz - 0.0055;
  const frame = [];
  for (const [w, h, x, y] of [[0.054, 0.007, 0, 0.0185], [0.054, 0.007, 0, -0.0185], [0.007, 0.044, 0.0235, 0], [0.007, 0.044, -0.0235, 0]]) frame.push(new THREE.BoxGeometry(w, h, 0.005, 1, 1, 1).translate(x, y, 0));
  frame.push(new THREE.BoxGeometry(0.004, 0.038, 0.004).translate(-0.004, 0, -0.002));   // the prong
  G.buckle = mergeGeos(frame.map(g => (g.deleteAttribute('uv'), g))); G.buckle.computeVertexNormals();
  G.buckle.translate(-0.012, (y0 + y1) / 2, fz);
  G.buckleAt = new V3(bx, (y0 + y1) / 2, fz);
  return BARE_GEO = G;
}
// bare skin pictures for the torso, upper arm and elbow, painted like the hands' (once, shared)
const BODY_SKIN = `
uniform float uPart, uDorsal;
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  metal = 0.0; occ = vAO; float h = 0.0;
  if (uPart > 1.5) {
    // the elbow piece carries on the hand's own forearm skin: darker and hairier on the back of the arm
    float dors = n.x * uDorsal, bf = smoothstep(-0.45, 0.35, dors);
    col = mix(srgb(vec3(228.0, 184.0, 158.0)), srgb(vec3(204.0, 150.0, 115.0)), bf);
    col *= 0.93 + 0.14 * fbm(p * 140.0);
    col = mix(col, col * vec3(1.0, 0.83, 0.80), smoothstep(0.45, 0.8, fbm(p * 70.0 + 11.0)) * 0.35);
    float m2 = fbm(p * 430.0 + 5.0); col *= 0.97 + 0.06 * m2;
    rough = mix(0.62, 0.54, bf) + 0.07 * (m2 - 0.5);
    float hn = vn(p * vec3(1500.0, 170.0, 1500.0) + 13.0);
    col = mix(col, srgb(vec3(70.0, 48.0, 36.0)), smoothstep(0.80, 0.93, hn) * smoothstep(-0.3, 0.4, dors) * 0.22);
    // the point of the elbow: rougher, darker, a few creases
    float tip = smoothstep(-0.105, -0.135, p.y);
    float cr = pow(0.5 + 0.5 * cos(atan(p.z, p.x) * 9.0 + 4.0 * vn(p * 200.0)), 6.0) * tip;
    col *= 1.0 - 0.1 * tip - 0.08 * cr; h -= cr * 0.0001; rough += 0.08 * tip;
    vec3 c2 = vor(p * 2400.0 + 3.0); h -= (1.0 - smoothstep(0.0, 0.22, c2.x)) * 0.000013;
    return h;
  }
  float torso = uPart < 0.5 ? 1.0 : 0.0, front = torso * smoothstep(0.01, -0.05, p.z), up = smoothstep(0.0, 0.6, n.y);
  // tanned where the sun gets it (shoulders, upper back, the outside of the arms), paler underneath and inside
  vec3 dark = srgb(vec3(204.0, 150.0, 115.0)), light = srgb(vec3(226.0, 180.0, 152.0));
  float tan = torso > 0.5 ? clamp(0.35 + 0.5 * up + 0.25 * smoothstep(0.08, 0.2, p.y) - 0.3 * smoothstep(-0.03, -0.15, p.y), 0.0, 1.0) : (uPart > 1.5 ? 0.5 : clamp(0.42 + 0.2 * abs(n.x) - 0.12 * smoothstep(0.0, -0.8, n.z), 0.0, 1.0));
  col = mix(light, dark, tan);
  float m1 = fbm(p * 60.0), m2 = fbm(p * 260.0 + 5.0);
  col *= 0.94 + 0.12 * m1;
  col = mix(col, col * vec3(1.0, 0.84, 0.80), smoothstep(0.45, 0.8, fbm(p * 35.0 + 11.0)) * 0.30);   // blotchy flush
  col = mix(col, col * vec3(1.02, 0.86, 0.82), torso * smoothstep(0.1, 0.19, p.y) * front * 0.35);    // a redder upper chest
  col *= 0.97 + 0.06 * m2;
  rough = 0.58 + 0.08 * (m2 - 0.5) + 0.06 * (1.0 - up);
  // nipples
  if (torso > 0.5) {
    vec2 q = vec2(abs(p.x) - 0.096, p.y - 0.104); float dn = length(q);
    float ar = smoothstep(0.0125, 0.0105, dn + 0.0012 * (vn(p * 600.0) - 0.5)), ni = smoothstep(0.0042, 0.0032, dn);
    ar *= front; ni *= front;
    col = mix(col, srgb(vec3(172.0, 110.0, 92.0)), ar * 0.75); col = mix(col, srgb(vec3(156.0, 94.0, 80.0)), ni * 0.8);
    h += ni * 0.0011 + ar * 0.0002 * vn(p * 2500.0);
    // the fine lines of the muscles: the white line down the middle, tendons across the abs, the crease under each
    // pec, the navel, the serratus teeth, the collarbones; the spine and the edges of the shoulder blades behind
    float X = abs(p.x), y = p.y;
    float colm = smoothstep(0.003, 0.012, X) * smoothstep(0.066, 0.046, X);
    float absY = smoothstep(-0.16, -0.14, y) * smoothstep(0.075, 0.05, y);
    float ab = 0.0;
    for (int i = 0; i < 3; i++) { float yl = i == 0 ? 0.045 : i == 1 ? 0.008 : -0.034; yl += 0.004 * X / 0.05 + 0.002 * (vn(vec3(X * 80.0, float(i), 1.0)) - 0.5); ab = max(ab, gauss(y - yl, 0.0075)); }
    float alba = gauss(p.x, 0.0065) * smoothstep(-0.112, -0.1, y) * smoothstep(0.085, 0.06, y) + gauss(p.x, 0.005) * smoothstep(-0.17, -0.13, y) * smoothstep(-0.12, -0.105, y) * 0.6;
    float yL = 0.07 + 0.32 * max(0.0, X - 0.05);
    float pecC = gauss(y - yL + 0.003, 0.0085) * smoothstep(0.012, 0.03, X) * smoothstep(0.15, 0.11, X);
    float nav = length(vec2(p.x, y + 0.118)), navel = smoothstep(0.0062, 0.0015, nav);
    float side = abs(atan(p.x, -p.z)) / 3.14159;
    float ser = gauss(side - 0.27, 0.05) * max(0.0, sin((y - 0.01 + 0.04 * side) * 6.2832 / 0.024)) * smoothstep(0.0, 0.03, y) * smoothstep(0.105, 0.085, y);
    float clav = gauss(y - 0.203 + 0.05 * X, 0.005) * smoothstep(0.02, 0.04, X) * smoothstep(0.14, 0.11, X);
    float vl; { vec2 a = vec2(0.088, -0.10), b = vec2(0.042, -0.18), q = vec2(X, y) - a, ba = b - a; vl = gauss(length(q - ba * clamp(dot(q, ba) / dot(ba, ba), 0.0, 1.0)), 0.009); }
    float back = smoothstep(-0.02, 0.05, p.z);
    float spine = gauss(p.x, 0.010) * back * smoothstep(0.21, 0.18, y);
    float blade = gauss(length(vec2(X - 0.085, y - 0.145)) - 0.045, 0.009) * back * smoothstep(0.0, 0.04, X - 0.04);
    float dents = (ab * colm * absY * 0.8 + alba * 0.6) * front + pecC * front * 0.9 + vl * front * 0.5 + spine * 0.8 + blade * 0.35;
    h -= 0.0011 * dents + 0.0016 * navel * front;
    h += 0.0005 * ser * front + 0.0003 * clav * front;
    occ *= 1.0 - 0.25 * clamp(dents, 0.0, 1.0) - 0.5 * navel * front;
    col *= 1.0 - 0.035 * clamp(dents, 0.0, 1.0) - 0.2 * navel * front;
    // a line of hair down from the navel
    float trail = gauss(p.x, 0.008) * smoothstep(-0.125, -0.145, y) * front;
    float hn = vn(p * vec3(2200.0, 900.0, 2200.0) + 13.0);
    col = mix(col, srgb(vec3(60.0, 42.0, 32.0)), smoothstep(0.75, 0.92, hn) * trail * 0.35);
  }
  // veins: up the inside of the biceps, round the elbow
  if (torso < 0.5) {
    vec2 v = vec2(atan(p.x, -p.z), p.y);
    float w = 0.0028 + 0.001 * vn(p * 150.0);
    float k1 = abs(v.x - 2.55 - 0.25 * sin(p.y * 22.0) - 0.08 * (fbm(p * 90.0) - 0.5) * 6.0) * 0.045;
    float k2 = abs(v.x - 2.2 + 0.4 * sin(p.y * 14.0 + 1.0)) * 0.045;
    float vein = max(max(0.0, 1.0 - pow(k1 / w, 2.0)), max(0.0, 1.0 - pow(k2 / w, 2.0)) * 0.7) * (0.5 + 0.5 * vn(p * 120.0 + 4.0));
    vein *= uPart < 1.5 ? smoothstep(-0.05, 0.08, p.y) : 1.0;
    h += 0.00025 * vein; col = mix(col, col * vec3(0.84, 0.88, 1.04), vein * 0.4);
    // the folds inside the elbow
    float ef = (uPart > 1.5 ? smoothstep(-0.08, -0.12, p.y) : smoothstep(0.1, 0.14, p.y)) * smoothstep(0.2, -0.7, n.z);
    float fl = pow(0.5 + 0.5 * cos(p.y * 6.2832 / 0.006 + 3.0 * vn(p * 200.0)), 6.0) * ef;
    h -= fl * 0.00012; col *= 1.0 - 0.06 * fl;
  }
  // pores, the fine net of lines, a few moles and freckles
  vec3 c1 = vor(p * 750.0); float ml = 1.0 - smoothstep(0.0, 0.1, c1.y);
  vec3 c2 = vor(p * 1900.0 + 3.0); float pore = 1.0 - smoothstep(0.0, 0.22, c2.x);
  h -= ml * 0.000012 + pore * 0.000014;
  occ *= 1.0 - 0.05 * ml;
  vec3 fr = vor(p * 110.0 + 21.0);
  col = mix(col, col * vec3(0.78, 0.62, 0.52), smoothstep(0.26, 0.1, fr.x) * step(0.94, fr.z) * 0.45);
  vec3 mo = vor(p * 22.0 + 7.0);
  col = mix(col, srgb(vec3(96.0, 62.0, 48.0)), smoothstep(0.07, 0.04, mo.x) * step(0.93, mo.z) * 0.85);
  // hollows read darker too
  col *= mix(0.9, 1.0, smoothstep(0.6, 1.0, vAO));
  rough = clamp(rough, 0.3, 0.9); occ = clamp(occ, 0.0, 1.0);
  return h;
}`;
let BODY_SKIN_TEX = null;
function bodySkinTextures() {
  if (BODY_SKIN_TEX || !RENDERER) return BODY_SKIN_TEX;
  const G = bareGeometry();
  return BODY_SKIN_TEX = { torso: bake(G.torso, BODY_SKIN, 1024, { uPart: { value: 0 }, uDorsal: { value: 0 } }), upper: bake(G.upperBake, BODY_SKIN, 512, { uPart: { value: 1 }, uDorsal: { value: 0 } }), foreL: bake(G.foreBake, BODY_SKIN, 256, { uPart: { value: 2 }, uDorsal: { value: -1 } }), foreR: bake(G.foreBake, BODY_SKIN, 256, { uPart: { value: 2 }, uDorsal: { value: 1 } }) };
}
// lighting that wraps past the shadow line on bare skin, switched with the outfit; chains with Soak
const BARE_PATCHED = new WeakSet(), BARE_ON = new WeakSet();
function bareSwitch(mat, on) {
  if (!BARE_PATCHED.has(mat)) {
    BARE_PATCHED.add(mat);
    const own = k => Object.prototype.hasOwnProperty.call(mat, k) ? mat[k] : null;
    let other = own('onBeforeCompile'), otherKey = own('customProgramCacheKey');
    const mine = (sh, r) => { other?.call(mat, sh, r); if (BARE_ON.has(mat)) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', SKIN_LIGHT); };
    Object.defineProperty(mat, 'onBeforeCompile', { configurable: true, get: () => mine, set: f => { other = f; } });
    Object.defineProperty(mat, 'customProgramCacheKey', { configurable: true, get: () => () => (BARE_ON.has(mat) ? 'bare|' : 'dressed|') + (otherKey ? otherKey.call(mat) : ''), set: f => { otherKey = f; } });
  }
  if (on) BARE_ON.add(mat); else BARE_ON.delete(mat);
}
function toSkin(mat, tex, tone) {
  bareSwitch(mat, true);
  mat.color.setHex(tex ? tone : 0xd2a284); mat.map = tex?.map ?? null; mat.normalMap = tex?.normalMap ?? null; mat.normalScale?.set(1, 1);
  mat.roughnessMap = tex?.orm ?? null; mat.aoMap = tex?.orm ?? null; mat.aoMapIntensity = 1; mat.bumpMap = null; mat.metalnessMap = null;
  mat.roughness = tex ? 1 : 0.6; mat.metalness = 0; mat.envMapIntensity = 0.32;
  mat.needsUpdate = true;
}
function toCloth(mat, ref) {
  bareSwitch(mat, false);
  mat.color.copy(ref.color); mat.map = ref.map; mat.bumpMap = ref.bumpMap; mat.bumpScale = ref.bumpScale; mat.normalMap = null;
  mat.roughnessMap = null; mat.aoMap = null; mat.metalnessMap = null; mat.roughness = ref.roughness; mat.metalness = ref.metalness; mat.envMapIntensity = ref.envMapIntensity;
  mat.needsUpdate = true;
}
const beltMap = () => tex('beltMap', () => canvasTex(512, 64, (g, w, h) => {
  g.fillStyle = '#2b1f17'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${ar() < 0.5 ? '10,6,4' : '90,66,48'},${ar() * 0.12})`; g.fillRect(ar() * w, ar() * h, 2 + ar() * 14, 1 + ar() * 2); }
  // worn edges, stitching along both, the holes by the buckle (u = 0.5 is the front)
  g.fillStyle = 'rgba(120,90,66,0.35)'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4);
  g.fillStyle = 'rgba(150,120,90,0.55)'; for (let x = 0; x < w; x += 5) { g.fillRect(x, 9, 3, 1.5); g.fillRect(x, h - 11, 3, 1.5); }
  for (let k = 0; k < 4; k++) { const x = w * 0.5 + 18 + k * 9; g.fillStyle = 'rgba(0,0,0,0.85)'; g.beginPath(); g.arc(x, h / 2, 2.2, 0, 7); g.fill(); g.fillStyle = 'rgba(110,80,55,0.5)'; g.fillRect(x - 3, h / 2 - 3, 6, 1); }
}));
// outfit: 'brawler' (no shirt, dark jeans, belt), null (the shirt and sleeves) or any OUTFITS id. Any time, either way.
export function setOutfit(body, outfit = null) {
  const id = outfit === 'brawler' ? 'brawler' : OUTFITS[outfit] ? outfit : null;
  if ((body.outfit ?? null) === id) return;
  if (body.kit) undressOutfit(body);
  dressBare(body, id === 'brawler');
  body.outfit = id;
  if (id && id !== 'brawler') dressOutfit(body, id);
}
function dressBare(body, bare) {
  const G = bodyGeometry(), B = bare ? bareGeometry() : null, T = bare ? bodySkinTextures() : null, tone = body.opts.tone ?? 0xffffff;
  const shirt = body.torso.children.find(m => m.name === 'shirt'), collar = body.torso.children.find(m => m.name === 'collar');
  const parts = [[shirt, 'torso', body.look0.shirt]];
  body.arms.forEach(([upper, fore], i) => parts.push([upper, 'upper', body.look0.sleeve], [fore, 'fore', body.look0.sleeve, i ? 'foreR' : 'foreL']));
  for (const [m, k, ref, gk] of parts) {
    if (!m) continue;
    m.geometry = bare ? B[gk ?? k] : G[k];
    if (bare) toSkin(m.material, T?.[gk ?? k], tone); else toCloth(m.material, ref);
  }
  if (collar) collar.visible = !bare;
  for (const [, fore] of body.arms) { const roll = fore.children.find(c => c.name === 'cuffRoll'); if (roll) roll.visible = !bare; }
  // dark jeans
  const jeans = bare ? 0x4b5263 : (body.opts.pants ?? 0xffffff);
  for (const m of [body.hips, ...body.legs.flat()]) m.material.color.setHex(jeans);
  // the belt
  if (bare && !body.belt) {
    const leather = new THREE.MeshStandardMaterial({ map: beltMap(), roughness: 0.55, metalness: 0, envMap: ENV, envMapIntensity: 0.35 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.32, metalness: 1, envMap: ENV, envMapIntensity: 0.9 });
    const belt = new THREE.Mesh(B.belt, leather); belt.name = 'belt';
    belt.add(new THREE.Mesh(B.buckle, metal));
    body.belt = belt; body.hips.add(belt);
    body.beltMats = [leather, metal];
  }
  if (body.belt) body.belt.visible = bare;
}

// ================================================================ shop outfits
// Fifteen whole outfits for the shop (price = kills to unlock, the same scale as GLOVES and ACCESSORIES; listed
// cheapest first, the order the shop steps through them). Each one
// re-cuts the body's own meshes (the shirt, sleeves, hips and legs keep their materials, so main.js's stains carry
// on) and adds its collars, hoods, lapels, vests and pouches as one merged mesh on the torso (plus one on the hips
// for belts and cords, and a skirt for the butcher's apron and the trench coat). Everything an outfit needs is made
// once and shared by every body wearing it: the shapes, one painted picture set (colour, relief + cut-out,
// roughness / metal; 1024 / 512 / 256) and the add-ons' material. Long sleeves stop at the wrist, or higher round a
// watch, a bracelet or a gauntlet (poseBody fits them to whatever each hand wears).
export const OUTFITS = {
  hoodie: { name: 'HOODIE AND JOGGERS', price: 15, desc: 'Heavy grey fleece hoodie with the hood down, black joggers, white trainers.' },
  prison: { name: 'PRISON JUMPSUIT', price: 15, desc: 'Faded orange county jail jumpsuit, snap front, stencilled number and lettering, white slip-ons.' },
  tracksuit: { name: 'TRACKSUIT', price: 20, desc: 'Bottle-green zip-up track top and bottoms with twin white stripes.' },
  flannel: { name: 'FLANNEL AND WORK JEANS', price: 22, desc: 'Red and black flannel shirt worn open over a grey tee, heavy work jeans, brown leather work boots.' },
  hivis: { name: 'HI-VIS WORK GEAR', price: 25, desc: 'Fluorescent safety vest with reflective bands over a navy work shirt, cargo work trousers.' },
  scrubs: { name: 'SURGICAL SCRUBS', price: 28, desc: 'Teal V-neck scrub top over a black long-sleeve undershirt, drawstring scrub trousers, ID badge and a pen.' },
  mechanic: { name: "MECHANIC'S COVERALLS", price: 32, desc: 'Navy one-piece coveralls, sleeves rolled, worked-in grease, a red shop rag in the back pocket.' },
  butcher: { name: "BUTCHER'S APRON", price: 35, desc: 'Heavy white rubber apron that has seen some use, over a waffle thermal with the sleeves pushed up.' },
  denim: { name: 'DENIM JACKET', price: 40, desc: 'Mid-blue denim trucker jacket worn open over a faded black band tee, black jeans, boots.' },
  biker: { name: 'LEATHER BIKER JACKET', price: 45, desc: 'Black leather jacket with an offset zip, snap lapels and a belted hem, over a white tee and dark jeans.' },
  puffer: { name: 'PUFFER JACKET', price: 50, desc: 'Navy quilted down jacket zipped up to its high collar, grey jeans, black boots.' },
  tactical: { name: 'TACTICAL FATIGUES', price: 55, desc: 'Camouflage combat shirt and cargo trousers, plate carrier with pouches, knee pads, tan boots.' },
  security: { name: 'SECURITY GUARD', price: 60, desc: 'Pale blue uniform shirt with epaulettes, shoulder patches and a badge, black tie, duty belt and radio, navy trousers.' },
  suit: { name: 'SUIT AND TIE', price: 70, desc: 'Charcoal two-button suit, white shirt, dark red tie, black shoes.' },
  trench: { name: 'TRENCH COAT', price: 80, desc: 'Long double-breasted khaki trench coat, belted, storm flaps and epaulettes, over a dark roll-neck and wool trousers.' },
};
// how each is cut. torso: hem (torso frame y), ease (metres let out), band (rib band height), flare, pad (shoulders).
// fore: end (where the cuff stops, metres up from the wrist joint), cuff (cuff length), gap / cuffGap (room over the
// arm above / in the cuff), taper, roll (pushed-up), step (a jacket sleeve over a shirt cuff). legs: 'jeans' keeps the
// jeans. neck: how the neck frame (necklaces) moves out over the garment [sx, sz, dz]
const OSPEC = {
  hoodie: { torso: { hem: -0.262, ease: 0.017, band: 0.058, bandEase: 0.006, folds: 0.004 }, upper: { ease: 0.011 },
    fore: { end: 0.026, cuff: 0.055, gap: 0.009, cuffGap: 0.0042, taper: 0.016, ease: 0.006 },
    hips: { ease: 0.004 }, thigh: { ease: 0.009 }, shin: { ease: 0.005, hem: 'cuff' }, feet: 'trainer', env: 0.1, bump: 1.6, neck: [1.14, 1.2, -0.004] },
  tracksuit: { torso: { hem: -0.25, ease: 0.011, band: 0.045, bandEase: 0.005, folds: 0.003 }, upper: { ease: 0.007 },
    fore: { end: 0.026, cuff: 0.045, gap: 0.008, cuffGap: 0.004, taper: 0.012, ease: 0.005 },
    hips: { ease: 0.004 }, thigh: { ease: 0.007 }, shin: { ease: 0.003, hem: 'cuff' }, feet: 'trainer', env: 0.35, bump: 1.2, neck: [1.1, 1.14, -0.004] },
  hivis: { torso: { hem: -0.245, ease: 0.009, folds: 0.003 }, upper: { ease: 0.006 },
    fore: { end: 0.028, cuff: 0.06, gap: 0.008, cuffGap: 0.006, taper: 0.01, ease: 0.005 },
    hips: { ease: 0.006 }, thigh: { ease: 0.010, cargo: 0.010 }, shin: { ease: 0.006, hem: 'boot', pad: 0.004 }, feet: 'black', env: 0.15, bump: 1.4, neck: [1.1, 1.2, -0.007] },
  butcher: { torso: { hem: -0.24, ease: 0.006, folds: 0.002 }, upper: { ease: 0.004 },
    fore: { end: 0.125, cuff: 0.04, gap: 0.005, cuffGap: 0.008, taper: 0.01, ease: 0.004, roll: true },
    hips: { ease: 0.006 }, thigh: { ease: 0.009 }, shin: { ease: 0.006, hem: 'boot' }, feet: 'black', env: 0.2, bump: 1.4, neck: [1.05, 1.1, -0.004] },
  biker: { torso: { hem: -0.232, ease: 0.012, band: 0.042, bandEase: 0.010, folds: 0.002, pad: 0.003 }, upper: { ease: 0.008 },
    fore: { end: 0.03, cuff: 0.07, gap: 0.007, cuffGap: 0.007, taper: 0.008, ease: 0.006 },
    legs: 'jeans', jeans: 0x77839e, feet: 'black', env: 0.55, bump: 1.5, neck: [1.12, 1.25, -0.007] },
  tactical: { torso: { hem: -0.24, ease: 0.008, folds: 0.003 }, upper: { ease: 0.006 },
    fore: { end: 0.03, cuff: 0.05, gap: 0.008, cuffGap: 0.006, taper: 0.01, ease: 0.005 },
    hips: { ease: 0.007 }, thigh: { ease: 0.012, cargo: 0.012 }, shin: { ease: 0.008, hem: 'boot', pad: 0.011 }, feet: 'tan', env: 0.12, bump: 1.4, neck: [1.22, 1.5, -0.012] },
  suit: { torso: { hem: -0.36, ease: 0.013, flare: 0.012, pad: 0.006, folds: 0.0015 }, upper: { ease: 0.009 },
    fore: { end: 0.02, cuff: 0.065, gap: 0.008, cuffGap: 0.0055, taper: 0.008, ease: 0.006, step: 0.012 },
    hips: { ease: 0.005 }, thigh: { ease: 0.010 }, shin: { ease: 0.007, hem: 'straight' }, feet: 'shoe', env: 0.15, bump: 1.3, neck: [1.08, 1.18, -0.01] },
  // (upper.sleeve [t, ease]: a short sleeve over a tight undershirt, ending t of the way to the elbow; quilt
  // [amp, pitch / count]: a quilted jacket's baffles; upper.rows: how finely the upper arm is cut)
  scrubs: { torso: { hem: -0.25, ease: 0.013, folds: 0.004 }, upper: { ease: 0.003, sleeve: [0.45, 0.009] },
    fore: { end: 0.026, cuff: 0.05, gap: 0.006, cuffGap: 0.004, taper: 0.008, ease: 0.004 },
    hips: { ease: 0.006 }, thigh: { ease: 0.014 }, shin: { ease: 0.011, hem: 'straight' }, feet: 'trainer', env: 0.12, bump: 1.3, neck: [1.06, 1.12, -0.004] },
  mechanic: { torso: { hem: -0.272, ease: 0.016, folds: 0.004 }, upper: { ease: 0.011 },
    fore: { end: 0.12, cuff: 0.045, gap: 0.006, cuffGap: 0.009, taper: 0.011, ease: 0.006, roll: true },
    hips: { ease: 0.011 }, thigh: { ease: 0.015 }, shin: { ease: 0.011, hem: 'boot' }, feet: 'black', env: 0.1, bump: 1.5, neck: [1.12, 1.22, -0.006] },
  denim: { torso: { hem: -0.235, ease: 0.014, band: 0.04, bandEase: 0.011, folds: 0.002, pad: 0.002 }, upper: { ease: 0.009 },
    fore: { end: 0.024, cuff: 0.06, gap: 0.008, cuffGap: 0.0065, taper: 0.009, ease: 0.006 },
    legs: 'jeans', jeans: 0x4e5159, feet: 'black', env: 0.14, bump: 1.6, neck: [1.12, 1.24, -0.007] },
  puffer: { torso: { hem: -0.25, ease: 0.019, band: 0.03, bandEase: 0.008, folds: 0.0015, quilt: [0.011, 0.07] }, upper: { ease: 0.013, quilt: [0.007, 5], rows: 30 },
    fore: { end: 0.024, cuff: 0.032, gap: 0.011, cuffGap: 0.004, taper: 0.004, ease: 0.008, quilt: [0.006, 4] },
    legs: 'jeans', jeans: 0x6a7183, feet: 'black', env: 0.55, bump: 1.2, neck: [1.22, 1.38, -0.012] },
  flannel: { torso: { hem: -0.262, ease: 0.013, folds: 0.004 }, upper: { ease: 0.009 },
    fore: { end: 0.026, cuff: 0.06, gap: 0.008, cuffGap: 0.0055, taper: 0.01, ease: 0.005 },
    hips: { ease: 0.006 }, thigh: { ease: 0.011 }, shin: { ease: 0.008, hem: 'boot' }, feet: 'brown', env: 0.12, bump: 1.5, neck: [1.1, 1.2, -0.006] },
  prison: { torso: { hem: -0.275, ease: 0.02, folds: 0.005 }, upper: { ease: 0.012 },
    fore: { end: 0.03, cuff: 0.03, gap: 0.012, cuffGap: 0.011, taper: 0.012, ease: 0.007 },
    hips: { ease: 0.014 }, thigh: { ease: 0.018 }, shin: { ease: 0.013, hem: 'straight' }, feet: 'trainer', env: 0.1, bump: 1.4, neck: [1.14, 1.24, -0.006] },
  security: { torso: { hem: -0.232, ease: 0.009, folds: 0.003 }, upper: { ease: 0.007 },
    fore: { end: 0.026, cuff: 0.06, gap: 0.008, cuffGap: 0.006, taper: 0.01, ease: 0.005 },
    hips: { ease: 0.005 }, thigh: { ease: 0.009 }, shin: { ease: 0.006, hem: 'straight' }, feet: 'shoe', env: 0.2, bump: 1.3, neck: [1.08, 1.18, -0.008] },
  trench: { torso: { hem: -0.205, ease: 0.016, pad: 0.006, folds: 0.002 }, upper: { ease: 0.011 },
    fore: { end: 0.018, cuff: 0.07, gap: 0.009, cuffGap: 0.008, taper: 0.008, ease: 0.007 },
    hips: { ease: 0.005 }, thigh: { ease: 0.010 }, shin: { ease: 0.007, hem: 'straight' }, feet: 'shoe', env: 0.15, bump: 1.4, neck: [1.14, 1.32, -0.012] },
};
// footwear: the make (footwear()) and its colours
const FEET = {
  trainer: { shape: 'trainer', color: 0xf2f1ee, rough: 0.62, env: 0.3, sole: 0xf3f1ea, lace: 0xf6f5f1 },
  shoe: { shape: 'shoe', color: 0x2a2526, rough: 0.2, env: 1.0, sole: 0x0e0c0b, lace: 0x141213 },
  black: { shape: 'boot', color: 0x3a3634, rough: 0.45, env: 0.5, sole: 0x141414, lace: 0x1a1a1a },
  tan: { shape: 'boot', color: 0xb08a5c, rough: 0.7, env: 0.2, sole: 0x3a2f24, lace: 0x4a3c2a },
  brown: { shape: 'boot', color: 0x8a5f3c, rough: 0.5, env: 0.35, sole: 0x2a2018, lace: 0x3b2a1c },
};
// put a make of footwear on the body's feet (the boot's shaft only shows on the boot)
function setFootwear(body, style) {
  const P = footwear(style);
  for (const f of body.feet) {
    f.geometry = P.upper;
    for (const c of f.children) if (c.name === 'shaft') { c.geometry = P.shaft; c.visible = style === 'boot'; } else if (c.name === 'sole') c.geometry = P.sole; else if (c.name === 'laces') c.geometry = P.laces;
  }
  body.boot.map = footMap(style); body.boot.needsUpdate = true;
}

// ---------------------------------------------------------------- the picture layout (1024 colour atlas, canvas pixels)
const AT = 1024;
const REG = { torso: [0, 0, 1024, 512], upper: [0, 512, 512, 192], fore: [512, 512, 512, 192], hips: [0, 704, 384, 192], thigh: [384, 704, 320, 192], shin: [704, 704, 320, 192] };
const PPM = { torso: [1.12, 1.07], upper: [1.55, 0.58], fore: [2.0, 0.63], hips: [0.47, 0.98], thigh: [0.78, 0.36], shin: [0.97, 0.36] };   // pixels per mm, across / along
const CELL = (i, n = 1) => [i * 128, 896, n * 128, 128];   // the bottom row: eight trim cells for the add-ons
const atlasUV = (r, u, v) => [(r[0] + 1 + u * (r[2] - 2)) / AT, 1 - (r[1] + 1 + (1 - v) * (r[3] - 2)) / AT];
function toAtlas(g, r) {
  const U = g.attributes.uv, out = new Float32Array(U.count * 2);
  for (let i = 0; i < U.count; i++) { const [x, y] = atlasUV(r, U.getX(i), U.getY(i)); out[i * 2] = x; out[i * 2 + 1] = y; }
  g.setAttribute('uv1', new THREE.BufferAttribute(out, 2));
  return g;
}

// ---------------------------------------------------------------- shapes
// a grid of points: at(i, j, out) for i 0..nu round / across, j 0..nv along; uvAt(i, j) -> [u, v].
// out(m, o): roughly outward at m, to face the triangles that way. wrap: the last column meets the first.
// caps: { top: V3, bottom: V3 } closes the last / first row with a fan.
const gf = [new V3(), new V3(), new V3(), new V3(), new V3()];
function gridGeo(nu, nv, at, uvAt, out = null, wrap = false, caps = null) {
  const W = nu + 1, n = W * (nv + 1) + (caps?.top ? 1 : 0) + (caps?.bottom ? 1 : 0);
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [], p = new V3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const k = j * W + i; at(i, j, p); pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z;
    const t = uvAt(i, j); uv[k * 2] = t[0]; uv[k * 2 + 1] = t[1];
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  // face the sides outward
  if (out) {
    let s = 0; const [a, b, c, m, d] = gf;
    for (let t = 0; t < idx.length; t += 3) {
      a.fromArray(pos, idx[t] * 3); b.fromArray(pos, idx[t + 1] * 3); c.fromArray(pos, idx[t + 2] * 3);
      m.copy(a).add(b).add(c).divideScalar(3); b.sub(a); c.sub(a); b.cross(c);
      s += b.dot(out(m, d));
    }
    if (s < 0) for (let t = 0; t < idx.length; t += 3) { const x = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = x; }
  }
  let k = W * (nv + 1);
  for (const [cap, j, up] of [[caps?.top, nv, 1], [caps?.bottom, 0, -1]]) {
    if (!cap) continue;
    pos[k * 3] = cap.x; pos[k * 3 + 1] = cap.y; pos[k * 3 + 2] = cap.z; uv[k * 2] = 0.5; uv[k * 2 + 1] = uvAt(0, j)[1];
    for (let i = 0; i < nu; i++) {
      const a = j * W + i, b = a + 1, [A, B, C] = gf;
      A.fromArray(pos, a * 3); B.fromArray(pos, b * 3); C.fromArray(pos, k * 3);
      B.sub(A); C.sub(A); B.cross(C);
      if (B.y * up > 0) idx.push(a, b, k); else idx.push(a, k, b);
    }
    k++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  if (wrap) { const N = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * W, b = a + nu; tv.fromBufferAttribute(N, a).add(tw.fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, tv.x, tv.y, tv.z); N.setXYZ(b, tv.x, tv.y, tv.z); } }
  return g;
}
const radialOut = (m, o) => o.set(m.x, 0, m.z);

// the body under the clothes, torso frame: the shirt's cross-sections, carried on down over the hips
function bodyRingPt(y, a, out) {
  if (y >= -0.231) torsoPoint(y, a, out);
  else { torsoPoint(-0.231, a, out); const k = sstep(-0.231, -0.275, y), [hx, hz] = hipsPoint(Math.max(-0.06, y + HIPS_UP), a); out.set(lerp(out.x, hx, k), y, lerp(out.z, hz, k)); }
  // over the trousers' waist, never inside it
  const hy = y + HIPS_UP;
  if (hy < 0.09) {
    const [hx, hz] = hipsPoint(clamp(hy, -0.06, 0.075), a), rh = Math.hypot(hx, hz) + 0.007 * sstep(0.09, 0.07, hy), r = Math.hypot(out.x, out.z);
    if (r < rh) { out.x *= rh / r; out.z *= rh / r; }
  }
  return out;
}
function torsoEase(t, y, a) {
  let e = t.ease * (1 - 0.72 * sstep(0.17, 0.229, y));
  if (t.band) e = lerp(e, t.bandEase, sstep(t.hem + t.band + 0.016, t.hem + t.band, y));
  if (t.flare) e += t.flare * sstep(-0.2, t.hem, y);
  // a quilted jacket: each baffle puffed out round, pinched in at its stitch lines (up from the hem band, fading
  // out over the shoulders)
  if (t.quilt) { const y0 = t.hem + (t.band ?? 0), q = Math.abs(Math.sin(Math.PI * (y - y0) / t.quilt[1])); e += t.quilt[0] * (0.2 + 0.8 * Math.sqrt(q)) * sstep(y0 - 0.004, y0 + 0.008, y) * sstep(0.215, 0.19, y); }
  if (t.pad) e += t.pad * Math.exp(-(((y - 0.17) / 0.035) ** 2)) * Math.abs(Math.sin(a)) ** 4;
  return e + (t.folds ?? 0.003) * fold(a, y, 7, 30, 1) * sstep(0.03, -0.15, y);
}
// a point on the outfit's torso (torso frame), angle a (0 = the front, + to the right), let out by more
function garmentPt(t, y, a, out, more = 0) {
  bodyRingPt(y, a, out);
  const cz = y >= -0.231 ? torsoRing(y)[3] : 0, dx = out.x, dz = out.z - cz, r = Math.hypot(dx, dz) || 1, e = torsoEase(t, y, a) + more;
  out.x += dx / r * e; out.z += dz / r * e;
  return out;
}
const gnA = new V3(), gnB = new V3(), gnC = new V3();
function garmentN(t, y, a, out) {
  garmentPt(t, y, a + 0.01, gnA); garmentPt(t, y, a - 0.01, gnB); gnA.sub(gnB);
  garmentPt(t, y + 0.004, a, gnB); garmentPt(t, y - 0.004, a, gnC); gnB.sub(gnC);
  out.crossVectors(gnB, gnA).normalize();
  garmentPt(t, y, a, gnC); if (out.x * gnC.x + out.z * gnC.z < 0) out.negate();
  return out;
}
// the angle round the body at height y whose surface is x across (front, or back)
const tp0 = new V3();
function angleAt(x, y, back = false) {
  let lo = back ? Math.PI : 0, hi = Math.PI / 2;
  for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (Math.abs(bodyRingPt(y, m, tp0).x) < Math.abs(x)) lo = m; else hi = m; }
  const a = (lo + hi) / 2; return x < 0 ? -a : a;
}
const torsoU = a => a / (Math.PI * 2) + 0.5;   // (a in -PI..PI: the back at 0 and 1, the front at 0.5)
function torsoYs(hem, quilt = null, y0 = hem) {
  const ys = [];
  if (quilt) { if (y0 > hem) ys.push(hem, (hem + y0) / 2); for (let y = y0; y < 0.085; y += quilt[1] / 6) ys.push(y); }   // (six rows to a baffle)
  else for (let y = hem; y < 0.085; y += 0.017) ys.push(y);
  ys.push(0.09, 0.105, 0.12, 0.135, 0.15, 0.163, 0.175, 0.185, 0.193, 0.2, 0.207, 0.213, 0.219, 0.224, 0.229); return ys; }
const TORSO_TOP = 0.229;
function torsoGeo(t) {
  const ys = torsoYs(t.hem, t.quilt, t.hem + (t.band ?? 0)), nu = 64, rows = [{ y: t.hem + 0.006, more: -0.007, v: 0 }, ...ys.map(y => ({ y, more: 0, v: (y - t.hem) / (TORSO_TOP - t.hem) }))];
  const cz = torsoRing(TORSO_TOP)[3];
  return gridGeo(nu, rows.length - 1, (i, j, o) => garmentPt(t, rows[j].y, (i / nu - 0.5) * Math.PI * 2, o, rows[j].more), (i, j) => [i / nu, rows[j].v],
    radialOut, true, { top: new V3(0, TORSO_TOP + 0.006, cz) });
}
// a shell over part of the torso: map(u, v) -> [a, y]; lift(u, v) metres off the garment
function torsoPatch(t, nu, nv, map, lift, uvOf = null) {
  const n = new V3();
  return gridGeo(nu, nv, (i, j, o) => { const [a, y] = map(i / nu, j / nv); garmentPt(t, y, a, o); garmentN(t, y, a, n); return o.addScaledVector(n, lift(i / nu, j / nv)); },
    (i, j) => uvOf ? uvOf(...map(i / nu, j / nv)) : [i / nu, j / nv], radialOut);
}
// a soft edge: 0 at the border of a patch, 1 inside (e: how far in, in u / v)
const pillow = (u, v, eu, ev = eu) => sstep(0, eu, u) * sstep(1, 1 - eu, u) * sstep(0, ev, v) * sstep(1, 1 - ev, v);
// a strip along a path of points with outward normals: section(k) -> [across, out] for k 0..ns, around
function sweep(pts, nrm, ns, section, closed = false, out = null) {
  if (closed) { pts = [...pts, pts[0]]; nrm = [...nrm, nrm[0]]; }
  const n = pts.length, m0 = closed ? n - 1 : n, T = new V3(), B = new V3(), N = new V3();
  return gridGeo(ns, n - 1, (k, j, o) => {
    const a = pts[closed ? (j - 1 + m0) % m0 : Math.max(0, j - 1)], b = pts[closed ? (j + 1) % m0 : Math.min(n - 1, j + 1)];
    T.subVectors(b, a).normalize(); N.copy(nrm[j]).addScaledVector(T, -nrm[j].dot(T)).normalize(); B.crossVectors(T, N);
    const [x, y] = section(k, j); return o.copy(pts[j]).addScaledVector(B, x).addScaledVector(N, y);
  }, (k, j) => [k / ns, j / (n - 1)], out);
}
const pillSection = (w, th) => k => { const P = [[-w / 2, -0.0004], [-w / 2, th * 0.6], [-w / 2 + th * 0.6, th], [w / 2 - th * 0.6, th], [w / 2, th * 0.6], [w / 2, -0.0004], [-w / 2, -0.0004]]; return P[k]; };
const roundSection = (r, ns) => (k, j) => { const a = k / ns * Math.PI * 2, R = typeof r === 'function' ? r(j) : r; return [Math.cos(a) * R, Math.sin(a) * R]; };
// a box laid on the torso at (a, y): w across, h up, d out; tilt (radians) about its out axis; taper: the top's width
function torsoBox(t, a, y, w, h, d, lift = 0, opts = {}) {
  const g = new THREE.BoxGeometry(w, h, d, 2, 2, 1), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), yy = P.getY(i), z = P.getZ(i), front = z > 0 ? 1 : 0;
    const k = 1 - (opts.round ?? 0.12) * front * (Math.abs(x) / (w / 2)) ** 4, top = opts.taper ? lerp(1, opts.taper, yy / h + 0.5) : 1;
    P.setXYZ(i, x * k * top, yy * (1 - (opts.round ?? 0.12) * 0.5 * front * (Math.abs(yy) / (h / 2)) ** 4), z + d / 2);
  }
  g.computeVertexNormals();
  const p = garmentPt(t, y, a, new V3()), n = garmentN(t, y, a, new V3()), up = new V3(0, 1, 0).addScaledVector(n, -n.y).normalize(), side = new V3().crossVectors(up, n);
  const m = new THREE.Matrix4().makeBasis(side, up, n);
  if (opts.tilt) m.multiply(new THREE.Matrix4().makeRotationZ(opts.tilt));
  if (opts.pitch) m.multiply(new THREE.Matrix4().makeRotationX(opts.pitch));
  g.applyMatrix4(m); g.translate(p.x + n.x * lift, p.y + n.y * lift, p.z + n.z * lift);
  return g;
}
// a collar round the neckline: rows(a) -> [[out, up], ...] from the outside at the base, over and back down inside.
// a = 0 is the front; aFrom..aTo the part round the back it covers (full: a whole ring)
function collarGeo(t, rows, nu = 72, aFrom = -Math.PI, aTo = Math.PI, at = 0.224) {
  const nr = rows(0).length - 1, base = new V3(), R = new V3(), cz = torsoRing(TORSO_TOP)[3];
  const full = aTo - aFrom > 6.2;
  return gridGeo(nu, nr, (i, j, o) => {
    let a = aFrom + (aTo - aFrom) * i / nu; if (!full) a = a > Math.PI ? a - Math.PI * 2 : a;
    garmentPt(t, at, a, base); R.set(base.x, 0, base.z - cz).normalize();
    const [dr, dy] = rows(a)[j]; return o.copy(base).addScaledVector(R, dr).setY(base.y + dy);
  }, (i, j) => [i / nu, 1 - j / nr], null, full);
}

// the arms: unit length along +Y (the shoulder / elbow at -0.5), the outside of a right arm at +x; mirrorGeo for the left.
// u: 0 the inside seam, 0.25 the back, 0.5 the outside, 0.75 the front; v: 1 at the top
const UP_TOP = -0.5 - 0.034 / 0.30 * 0.9;
function upperGeo(s) {
  const rows = [];
  for (let k = 0; k < 6; k++) { const ang = k / 6 * Math.PI / 2; rows.push([-0.5 - Math.cos(ang) * 0.034 / 0.30 * 0.9, Math.sin(ang) * 0.999 + 0.001, 0]); }
  const n = s.rows ?? 14, ts = [];
  for (let k = 0; k <= n; k++) ts.push(k / n);
  if (s.sleeve) { for (const d of [-0.03, -0.012, -0.004, 0, 0.006]) ts.push(s.sleeve[0] + d); ts.sort((a, b) => a - b); }   // (rows close round a short sleeve's hem)
  for (const t of ts) rows.push([-0.5 + t, 1, t]);
  const nu = 32;
  return gridGeo(nu, rows.length - 1, (i, j, o) => {
    const a = i / nu * Math.PI * 2 - Math.PI / 2, [y, rr, t] = rows[j], c = Math.cos(a);
    const del = Math.exp(-(((t - 0.1) / 0.17) ** 2)) * (0.6 + 0.4 * Math.abs(Math.sin(a)));
    const bi = Math.exp(-(((t - 0.55) / 0.2) ** 2)) * Math.max(0, -c) ** 1.5, tri = Math.exp(-(((t - 0.38) / 0.22) ** 2)) * Math.max(0, c) ** 2;
    // a short sleeve stands off the undershirt, a little wider toward its hem; quilting puffs between stitch lines
    const sl = s.sleeve ? s.sleeve[1] * (0.6 + 0.4 * t / s.sleeve[0]) * sstep(s.sleeve[0] + 0.002, s.sleeve[0] - 0.01, t) : 0;
    const ql = s.quilt ? s.quilt[0] * (0.2 + 0.8 * Math.sqrt(Math.abs(Math.sin(Math.PI * t * s.quilt[1])))) * sstep(0, 0.05, t) : 0;
    const r = (0.047 - 0.007 * t + 0.006 * del + 0.006 * bi + 0.005 * tri + 0.003 * Math.max(0, c) ** 4 * sstep(0.85, 1, t) + s.ease * (0.5 + 0.5 * rr) + sl + ql - 0.004 * sstep(0.9, 1, t) + fold(a, t, 5, 9, 0.0022) * t * (1 - sstep(0.8, 0.95, t))) * rr;
    return o.set(Math.sin(a) * r, y, -Math.cos(a) * r * 0.94);
  }, (i, j) => [i / nu, (0.5 - rows[j][0]) / (0.5 - UP_TOP)], radialOut, true);
}
// the forearm sleeve, elbow (-0.5) to the cuff sEnd metres up from the wrist joint, fitted over the hand's own forearm
// (its section from armSection; the back of a right hand at +x). v: the cuff takes 0..0.2, the rest 0.2..1
const FORE_TOP = 0.265 + 0.045 * 0.9;
function foreV(f, s, sEnd) { const c = sEnd + f.cuff; return s <= c ? (s - sEnd) / f.cuff * 0.2 : 0.2 + (s - c) / (FORE_TOP - c) * 0.8; }
function foreGeo(f, sEnd, uEase = 0.008) {
  const FL = FORE_LEN, rows = [];
  for (let k = 0; k < 5; k++) { const ang = k / 5 * Math.PI / 2; rows.push({ y: -0.5 - Math.cos(ang) * 0.045 / FL * 0.9, rr: Math.sin(ang) * 0.999 + 0.001 }); }
  const sJ = f.step ? sEnd + f.step : sEnd, yJ = 0.5 - sJ / FL, n = 22;
  for (let k = 0; k <= n; k++) { const t = 1 - (1 - k / n) ** 1.4; rows.push({ y: lerp(-0.5, yJ, t), rr: 1 }); }
  if (f.step) { rows.push({ y: yJ + 0.0005, rr: 1, gap: f.cuffGap }); for (let k = 1; k <= 3; k++) rows.push({ y: yJ + (0.5 - sEnd / FL - yJ) * k / 3, rr: 1, gap: f.cuffGap }); }
  rows.push({ y: 0.5 - sEnd / FL - 0.004 / FL, rr: 1, gap: 0.0016, lip: true });   // turned in under the edge
  const nu = 30;
  return gridGeo(nu, rows.length - 1, (i, j, o) => {
    const a = i / nu * Math.PI * 2 - Math.PI / 2, R = rows[j], s = (0.5 - R.y) * FL;
    const k = sstep(0.15, 0.25, s), [w, h, cy] = armSection(WRIST.z + clamp(s, 0, 0.215));
    const inCuff = sstep(sEnd + f.cuff + 0.012, sEnd + f.cuff, s);
    let gap = R.gap ?? lerp(f.gap + f.taper * Math.max(0, s - sEnd), f.step ? f.gap + 0.001 : f.cuffGap, inCuff);
    if (f.roll && !R.lip) gap += (0.0025 * Math.sin((s - sEnd) / f.cuff * Math.PI * 2.5) ** 2 + 0.0008 * Math.sin(a * 3 + s * 90)) * inCuff;
    // quilting: f.quilt[1] baffles between the cuff and the elbow (spaced the way the picture's v is, see foreV)
    if (f.quilt && !R.lip) { const c = sEnd + f.cuff, q = Math.max(0, s - c) / (FORE_TOP - c) * f.quilt[1]; gap += f.quilt[0] * (0.2 + 0.8 * Math.sqrt(Math.abs(Math.sin(Math.PI * q)))) * (1 - inCuff); }
    const wob = R.lip ? 0 : fold(a, s * 8, 4, 7, 0.0018) * (1 - inCuff * 0.8) * sstep(0.22, 0.16, s);
    const rx = (lerp(h + gap, 0.041 + uEase, k) + wob) * R.rr, rz = (lerp(w + gap, 0.0385 + uEase, k) + wob) * R.rr, cx = lerp(cy, 0, k) * R.rr;
    return o.set(Math.sin(a) * rx + cx, R.y, -Math.cos(a) * rz);
  }, (i, j) => { const R = rows[j]; return [i / nu, R.lip ? 0 : clamp(foreV(f, (0.5 - R.y) * FL, sEnd), 0, 1)]; }, (m, o) => o.set(m.x, 0, m.z), true);
}
// hips (hips frame, the waistband at 0.075 to the crotch), thighs and shins (unit length, like the arms; the front at u 0.75)
function hipsGeo(h) {
  const ys = [0.075, 0.06, 0.045, 0.03, 0.01, -0.01, -0.03, -0.05, -0.07, -0.09, -0.105, -0.12], nu = 48;
  return gridGeo(nu, ys.length - 1, (i, j, o) => {
    const a = (i / nu - 0.5) * Math.PI * 2, [x, z] = hipsPoint(ys[j], a), r = Math.hypot(x, z) || 1, e = h.ease + 0.0015 * fold(a, ys[j], 5, 40, 1);
    return o.set(x + x / r * e, ys[j], z + z / r * e);
  }, (i, j) => [i / nu, (ys[j] + 0.12) / 0.195], radialOut, true, { bottom: new V3(0, -0.13, 0.005) });
}
const THIGH_Y = [-0.62, 0.58];
function thighGeo(L) {
  const ys = [-0.62, -0.5, -0.42, -0.34, -0.26, -0.18, -0.1, -0.02, 0.06, 0.14, 0.22, 0.3, 0.38, 0.46, 0.52, 0.58], nu = 32;
  return gridGeo(nu, ys.length - 1, (i, j, o) => {
    const y = ys[j], a = i / nu * Math.PI * 2 - Math.PI / 2, t = clamp(y + 0.5, 0, 1);
    let r = 0.073 - 0.018 * t + fold(a, y, 3, 6, 0.0018) - (y > 0.5 ? 0.003 * (y - 0.5) / 0.08 : 0) - (y < -0.5 ? 0.02 * (-0.5 - y) / 0.12 : 0) + L.ease;
    if (L.cargo) r += L.cargo * Math.exp(-(((a - Math.PI / 2) / 0.55) ** 2)) * sstep(-0.24, -0.12, y) * sstep(0.3, 0.2, y) * (0.85 + 0.15 * Math.sin(y * 30));
    return o.set(Math.sin(a) * r, y, -Math.cos(a) * r * 0.96 - 0.004 * Math.max(0, Math.cos(a)) * (1 - t));
  }, (i, j) => [i / nu, (THIGH_Y[1] - ys[j]) / (THIGH_Y[1] - THIGH_Y[0])], radialOut, true);
}
const SHIN_END = { boot: 0.68, cuff: 0.56, straight: 0.64 };
function shinGeo(L) {
  const end = SHIN_END[L.hem], nu = 30, ys = [];
  for (let y = -0.56; y < end - 0.01; y += 0.06) ys.push(y);
  if (L.hem === 'cuff') ys.push(0.4, 0.42, 0.44, 0.47, 0.5, 0.53, 0.56); else ys.push(end - 0.08, end - 0.04, end);
  ys.sort((a, b) => a - b);
  return gridGeo(nu, ys.length - 1, (i, j, o) => {
    const y = ys[j], a = i / nu * Math.PI * 2 - Math.PI / 2, t = clamp(y + 0.5, 0, 1), front = Math.max(0, -Math.cos(a));
    let r;
    if (L.hem === 'cuff') r = lerp(0.054 - 0.010 * t, 0.0465, sstep(0.415, 0.43, y)) + 0.003 * Math.max(0, Math.sin(y * 90 + a * 2)) * sstep(0.28, 0.4, y) * sstep(0.43, 0.42, y);
    else if (L.hem === 'straight') r = 0.054 - 0.002 * t + 0.004 * sstep(0.45, 0.6, y) * front;
    else r = 0.054 - 0.005 * t + (y > 0.3 ? 0.004 * Math.max(0, Math.sin((y - 0.3) * 70 + a * 2)) : 0) + (y > 0.5 ? 0.004 : 0);
    r += fold(a, y, 3, 8, 0.0015) * (L.hem === 'straight' ? 0.4 : 1) + L.ease - (y < -0.5 ? 0.01 * (-0.5 - y) / 0.06 : 0);
    if (L.pad) r += L.pad * Math.exp(-(((a - Math.PI) / 0.75) ** 4)) * sstep(-0.6, -0.52, y) * sstep(-0.24, -0.34, y);
    return o.set(Math.sin(a) * r, y, -Math.cos(a) * r * 0.97);
  }, (i, j) => [i / nu, (end - ys[j]) / (end + 0.56)], radialOut, true);
}

// ---------------------------------------------------------------- painting the pictures (canvas, once per outfit)
// Four passes over the same drawing: colour (1024), relief (512, grey: 128 flat), cut-out (512: white where the add-ons
// show) and roughness / metal (256). The relief and cut-out share one picture (R relief, G cut-out).
class Painter {
  constructor(g, pass, S) { this.g = g; this.pass = pass; this.S = S; this.r = REG.torso; this.wrap = true; this.du = 0; this.seed = 7; }
  rnd() { return (this.seed = this.seed * 16807 % 2147483647) / 2147483647; }
  ppm() { return PPM[this.key] ?? [1, 1]; }
  at(r, wrap) { this.key = typeof r === 'string' ? r : null; this.r = typeof r === 'string' ? REG[r] : r; this.wrap = wrap ?? typeof r === 'string'; this.seed = 7 + this.r[0] * 3 + this.r[1]; return this; }
  X(u) { return (this.r[0] + 1 + (u + this.du) * (this.r[2] - 2)) * this.S; }
  Y(v) { return (this.r[1] + 1 + (1 - v) * (this.r[3] - 2)) * this.S; }
  W(px) { return px * this.S; }
  style(o) {
    switch (this.pass) {
      case 'col': return o.c ?? null;
      case 'h': return o.h == null ? null : typeof o.h === 'number' ? `rgb(${o.h},${o.h},${o.h})` : o.h;
      case 'a': return o.a == null ? null : o.a ? '#fff' : '#000';
      default: return o.r == null && o.m == null ? null : `rgb(255,${Math.round((o.r ?? 0.9) * 255)},${Math.round((o.m ?? 0) * 255)})`;
    }
  }
  each(fn) {
    const g = this.g, r = this.r, S = this.S; g.save(); g.beginPath(); g.rect(r[0] * S, r[1] * S, r[2] * S, r[3] * S); g.clip();
    for (const du of this.wrap ? [-1, 0, 1] : [0]) { this.du = du; fn(); }
    this.du = 0; g.restore();
  }
  path(pts, close) { const g = this.g; g.beginPath(); pts.forEach(([u, v], i) => i ? g.lineTo(this.X(u), this.Y(v)) : g.moveTo(this.X(u), this.Y(v))); if (close) g.closePath(); }
  fill(o) { const s = this.style(o); if (s == null) return; const r = this.r, S = this.S; this.g.fillStyle = s; this.g.fillRect(r[0] * S, r[1] * S, r[2] * S, r[3] * S); }
  poly(pts, o) { const s = this.style(o); if (s == null) return; this.each(() => { this.path(pts, true); this.g.fillStyle = s; this.g.fill(); }); }
  rect(u0, v0, u1, v1, o) { this.poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], o); }
  line(pts, w, o, dash = null) {
    const s = this.style(o); if (s == null) return;
    this.each(() => { const g = this.g; this.path(pts, o.close); g.strokeStyle = s; g.lineWidth = this.W(w); g.lineCap = o.cap ?? 'round'; g.lineJoin = 'round'; g.setLineDash(dash ? dash.map(d => this.W(d)) : []); g.stroke(); g.setLineDash([]); });
  }
  dot(u, v, rad, o) { const s = this.style(o); if (s == null) return; this.each(() => { this.g.beginPath(); this.g.arc(this.X(u), this.Y(v), this.W(rad), 0, 7); this.g.fillStyle = s; this.g.fill(); }); }
  blur(px, fn) { const g = this.g; g.save(); g.filter = `blur(${this.W(px)}px)`; fn(); g.restore(); }
  // the raw context for the colour pass, in this region's pixels (x right, y down), clipped
  raw(fn) { if (this.pass !== 'col') return; const r = this.r, g = this.g; g.save(); g.beginPath(); g.rect(r[0], r[1], r[2], r[3]); g.clip(); g.translate(r[0], r[1]); fn(g, r[2], r[3]); g.restore(); }
  rawH(fn) { if (this.pass !== 'h') return; const r = this.r, g = this.g, S = this.S; g.save(); g.beginPath(); g.rect(r[0] * S, r[1] * S, r[2] * S, r[3] * S); g.clip(); g.translate(r[0] * S, r[1] * S); fn(g, r[2] * S, r[3] * S); g.restore(); }
}
// fabric: a flat colour with soft blotches and flecks, and its weave in the relief
function cloth(p, c, o = {}) {
  p.fill({ c, h: 128, a: o.a ?? 1, r: o.r ?? 0.9, m: o.m ?? 0 });
  const R = p.r, area = R[2] * R[3];
  p.raw((g, w, h) => {
    for (let i = 0; i < area / 9000; i++) { const x = p.rnd() * w, y = p.rnd() * h, r = 15 + p.rnd() * 70, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${p.rnd() < 0.5 ? '255,255,255' : '0,0,0'},${o.blotch ?? 0.05})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
    const nf = area / (o.heather ? 60 : 400);
    for (let i = 0; i < nf; i++) { g.fillStyle = `rgba(${p.rnd() < 0.5 ? '255,255,255' : '0,0,0'},${o.heather ? 0.08 : 0.05})`; g.fillRect(p.rnd() * w, p.rnd() * h, 1 + p.rnd() * (o.heather ? 1.2 : 1.5), 1); }
  });
  weave(p, o.weave ?? 'jersey');
}
function weave(p, kind, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
  p.rawH((g, w, h) => {
    const x0 = u0 * w, x1 = u1 * w, y0 = (1 - v1) * h, y1 = (1 - v0) * h;
    g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
    if (kind === 'rib') { for (let x = x0; x < x1; x += 2.5) { g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(x, y0, 1.1, y1 - y0); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 1.3, y0, 0.9, y1 - y0); } }
    else if (kind === 'jersey') { for (let x = x0; x < x1; x += 1.6) { g.fillStyle = `rgba(255,255,255,${0.1 + 0.06 * p.rnd()})`; g.fillRect(x, y0, 0.7, y1 - y0); } }
    else if (kind === 'twill') { g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 0.9; for (let x = x0 - (y1 - y0); x < x1; x += 2.2) { g.beginPath(); g.moveTo(x, y1); g.lineTo(x + (y1 - y0), y0); g.stroke(); } }
    else if (kind === 'waffle') { for (let x = x0; x < x1; x += 4) for (let y = y0; y < y1; y += 4) { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x + 1, y + 1, 2.2, 2.2); } }
    else if (kind === 'leather') { for (let i = 0; i < (x1 - x0) * (y1 - y0) / 6; i++) { g.fillStyle = `rgba(${p.rnd() < 0.5 ? '0,0,0' : '255,255,255'},0.12)`; g.fillRect(x0 + p.rnd() * (x1 - x0), y0 + p.rnd() * (y1 - y0), 1 + p.rnd(), 1); } }
    else if (kind === 'nylon') { g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 0.6; for (let x = x0; x < x1; x += 5) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); } for (let y = y0; y < y1; y += 5) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); } }
    else if (kind === 'fleece' || kind === 'wool') { for (let i = 0; i < (x1 - x0) * (y1 - y0) / 3; i++) { g.fillStyle = `rgba(${p.rnd() < 0.5 ? '0,0,0' : '255,255,255'},${kind === 'wool' ? 0.06 : 0.08})`; g.fillRect(x0 + p.rnd() * (x1 - x0), y0 + p.rnd() * (y1 - y0), 1, 1 + p.rnd()); } }
  });
}
// a sewn seam: a dark groove with a line of stitching beside it (offset [du, dv] for the stitching)
function seam(p, pts, off = null, o = {}) {
  p.line(pts, o.w ?? 2.2, { c: o.c ?? 'rgba(0,0,0,0.38)', h: 58 });
  p.line(pts, (o.w ?? 2.2) * 2.4, { c: 'rgba(255,255,255,0.035)', h: null });
  if (off) for (const s of o.both ? [1, -1] : [1]) stitch(p, pts.map(([u, v]) => [u + off[0] * s, v + off[1] * s]), o.thread);
}
function stitch(p, pts, c = 'rgba(255,255,255,0.16)', w = 1.1) { p.line(pts, w, { c, h: 165, cap: 'butt' }, [3.2, 2.4]); }
function zipLine(p, pts, o = {}) {
  p.line(pts, o.tape ?? 7, { c: o.tc ?? '#141414', h: 150, r: 0.7, m: 0 });
  p.line(pts, 3.6, { c: o.metal ?? '#a6a8ab', h: 205, r: 0.35, m: 1, cap: 'butt' }, [1.5, 1.2]);
}
// soft folds in the relief: strokes [[u, v], [u, v], [u, v]] (a curve through three points), k strength
function folds(p, list, w = 14) {
  if (p.pass !== 'h' && p.pass !== 'col') return;
  for (const [a, b, c, k = 0.6, ww = w] of list) for (const pass of [0, 1]) {
    p.blur(ww * 0.45, () => p.each(() => {
      const g = p.g; g.beginPath(); const off = pass ? 0 : p.W(ww * 0.5);
      g.moveTo(p.X(a[0]), p.Y(a[1]) + off); g.quadraticCurveTo(p.X(b[0]), p.Y(b[1]) + off, p.X(c[0]), p.Y(c[1]) + off);
      g.lineCap = 'round'; g.lineWidth = p.W(ww * (pass ? 0.7 : 0.55));
      g.strokeStyle = p.pass === 'h' ? (pass ? `rgba(255,255,255,${0.5 * k})` : `rgba(0,0,0,${0.45 * k})`) : (pass ? `rgba(255,255,255,${0.035 * k})` : `rgba(0,0,0,${0.08 * k})`);
      g.stroke();
    }));
  }
}
// rib knit bands (cuffs, hems, waistbands): darker, ribbed along v
function ribBand(p, c, v0, v1, o = {}) { p.rect(-0.02, v0, 1.02, v1, { c, h: 128, r: o.r ?? 0.95, m: 0 }); weave(p, 'rib', 0, v0, 1, v1); p.line([[0, v1], [1, v1]], 1.6, { c: 'rgba(0,0,0,0.4)', h: 70 }); }
// faint old stains, mostly washed out (for the apron)
function oldStains(p, n, area = [0, 0, 1, 1], k = 1) {
  p.raw((g, w, h) => {
    for (let i = 0; i < n; i++) {
      const x = (area[0] + p.rnd() * (area[2] - area[0])) * w, y = (1 - area[1] - p.rnd() * (area[3] - area[1])) * h, r = (6 + p.rnd() * 26) * k;
      const q = g.createRadialGradient(x, y, 0, x, y, r); const c = p.rnd() < 0.6 ? '120,40,30' : '140,105,70';
      q.addColorStop(0, `rgba(${c},${0.10 + p.rnd() * 0.14})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q;
      g.beginPath(); g.ellipse(x, y, r * (0.6 + p.rnd()), r * (0.4 + p.rnd() * 1.4), p.rnd() * 3, 0, 7); g.fill();
      if (p.rnd() < 0.5) { g.strokeStyle = `rgba(${c},0.08)`; g.lineWidth = 1.5 + p.rnd() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (p.rnd() - 0.5) * 6, y + 10 + p.rnd() * 40); g.stroke(); }
    }
  });
}
// a random number source of its own, so the colour and relief passes can make the same marks
const rng = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
// oil and grease worked into the cloth, and smeared where hands got wiped on it (area in u / v, k: size)
function grease(p, n, area = [0, 0, 1, 1], k = 1) {
  p.raw((g, w, h) => {
    for (let i = 0; i < n; i++) {
      const x = (area[0] + p.rnd() * (area[2] - area[0])) * w, y = (1 - area[1] - p.rnd() * (area[3] - area[1])) * h, r = (4 + p.rnd() * 20) * k, c = p.rnd() < 0.75 ? '16,15,14' : '58,42,24';
      const q = g.createRadialGradient(x, y, 0, x, y, r);
      q.addColorStop(0, `rgba(${c},${0.22 + p.rnd() * 0.3})`); q.addColorStop(0.55, `rgba(${c},${0.07 + p.rnd() * 0.1})`); q.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = q; g.beginPath(); g.ellipse(x, y, r * (0.5 + p.rnd() * 1.2), r * (0.4 + p.rnd()), p.rnd() * 3, 0, 7); g.fill();
      if (p.rnd() < 0.4) {   // three fingers wiped across it
        const a = p.rnd() * 6.3, L = (12 + p.rnd() * 22) * k; g.lineCap = 'round';
        for (let f = 0; f < 3; f++) {
          const ox = x + Math.cos(a + 1.57) * f * 4 * k, oy = y + Math.sin(a + 1.57) * f * 4 * k;
          g.strokeStyle = `rgba(${c},${0.1 + p.rnd() * 0.14})`; g.lineWidth = (2 + p.rnd() * 2) * k; g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + Math.cos(a) * L, oy + Math.sin(a) * L); g.stroke();
        }
      }
    }
  });
}
// denim: the white weft showing through the indigo in flecks and slubs; fade() lightens it along a seam or a crease
function slub(p) {
  p.raw((g, w, h) => {
    for (let i = 0; i < w * h / 35; i++) { g.fillStyle = `rgba(${p.rnd() < 0.65 ? '210,222,238' : '12,20,40'},${0.04 + p.rnd() * 0.07})`; g.fillRect(p.rnd() * w, p.rnd() * h, 1, 2 + p.rnd() * 7); }
    g.strokeStyle = 'rgba(255,255,255,0.035)'; g.lineWidth = 1; for (let x = -h; x < w; x += 3) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h * 0.6, 0); g.stroke(); }
  });
}
function denimCloth(p, c) { cloth(p, c, { weave: 'twill', r: 0.92, blotch: 0.08 }); slub(p); }
function fade(p, pts, w = 12, k = 0.16) { if (p.pass === 'col') p.blur(w * 0.4, () => p.line(pts, w, { c: `rgba(205,218,236,${k})` })); }
// a woven check: bands [colour, offset mm, width mm, alpha] laid both ways over the ground, repeating every rep mm
// (round the body a whole number of repeats, so they meet at the back seam)
function plaid(p, ground, bands, rep, o = {}) {
  cloth(p, ground, { weave: 'twill', r: o.r ?? 0.95, blotch: 0.035 });
  p.raw((g, w, h) => {
    const [sx, sy] = o.ppm ?? p.ppm(), rx = p.wrap ? w / Math.max(1, Math.round(w / (rep * sx))) : rep * sx, kx = rx / rep, ry = rep * sy;
    for (const [c, off, wd, al] of bands) {
      g.fillStyle = c; g.globalAlpha = al;
      for (let x = off * kx - rx; x < w; x += rx) g.fillRect(x, 0, wd * kx, h);
      for (let y = h - off * sy + ry; y > -ry; y -= ry) g.fillRect(0, y - wd * sy, w, wd * sy);
    }
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(0,0,0,0.07)'; g.lineWidth = 1; for (let x = -h; x < w; x += 2.5) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke(); }
    for (let i = 0; i < w * h / 20; i++) { g.fillStyle = `rgba(255,240,230,${0.025 + p.rnd() * 0.04})`; g.fillRect(p.rnd() * w, p.rnd() * h, 1, 1); }   // the brushed nap
  });
}
// lettering sprayed through a stencil: (u, v) its middle, mm its height; bridges across the letters, a little
// overspray, worn by washing. The torso's picture runs right to left seen from outside, so it's drawn mirrored
function stencil(p, text, u, v, mm, o = {}) {
  p.raw((g, w, h) => {
    const [sx, sy] = o.ppm ?? p.ppm(), H = mm * sy, c = document.createElement('canvas'), cg = c.getContext('2d');
    const font = `900 ${Math.round(H * 1.3)}px Impact, "Arial Black", "Helvetica Neue", Arial, sans-serif`;
    cg.font = font; const tw = Math.ceil(cg.measureText(text).width) + 8;
    c.width = tw; c.height = Math.ceil(H * 1.7);
    cg.font = font; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillStyle = o.c ?? '#16130f'; cg.fillText(text, tw / 2, c.height / 2);
    cg.globalCompositeOperation = 'destination-out';
    cg.fillRect(0, c.height / 2 - H * 0.035, tw, H * 0.07);
    for (let i = 0; i < tw * c.height / 25; i++) { cg.globalAlpha = 0.3 + p.rnd() * 0.7; cg.fillRect(p.rnd() * tw, p.rnd() * c.height, 1 + p.rnd() * 2, 1); }
    cg.globalAlpha = 1; cg.globalCompositeOperation = 'source-over';
    for (const du of o.wrap ? [-1, 0, 1] : [0]) {
      g.save(); g.translate(1 + (u + du) * (w - 2), 1 + (1 - v) * (h - 2)); g.scale((o.mirror === false ? 1 : -1) * (o.wide ?? 1) * sx / sy, 1);
      g.globalAlpha = (o.alpha ?? 0.85) * 0.3; g.filter = 'blur(3px)'; g.drawImage(c, -tw / 2, -c.height / 2);
      g.filter = 'none'; g.globalAlpha = o.alpha ?? 0.85; g.drawImage(c, -tw / 2, -c.height / 2);
      g.restore();
    }
  });
}
// a pocket flap's own cell: its cloth, pointed at the bottom (cut away either side), stitched round, maybe a button
function flapCell(p, cell, paint, o = {}) {
  p.at(cell, false); paint();
  const pt = o.point ?? 0.38;
  p.poly([[-0.05, -0.05], [0.5, -0.05], [0.5, 0], [-0.05, pt]], { a: 0 }); p.poly([[1.05, -0.05], [0.5, -0.05], [0.5, 0], [1.05, pt]], { a: 0 });
  p.line([[0, 1], [0, pt], [0.5, 0], [1, pt], [1, 1]], 6, { c: 'rgba(0,0,0,0.22)', h: 95 });
  stitch(p, [[0.08, 1], [0.08, pt + 0.03], [0.5, 0.1], [0.92, pt + 0.03], [0.92, 1]], o.thread);
  p.line([[0, 0.95], [1, 0.95]], 3, { c: 'rgba(0,0,0,0.3)', h: 80 });   // where it folds over at the top
  if (o.button) { p.dot(0.5, 0.21, 9, { c: o.button, h: 205, r: 0.35, m: o.metal ? 1 : 0 }); p.dot(0.5, 0.21, 3, { c: 'rgba(0,0,0,0.3)', h: 110 }); }
}
// a sewn badge: a shield (u, v its middle, w x h mm) edged in one colour, a star on it
const SHIELD = [[-0.5, 0.5], [0, 0.56], [0.5, 0.5], [0.5, 0.02], [0.44, -0.2], [0.26, -0.38], [0, -0.5], [-0.26, -0.38], [-0.44, -0.2], [-0.5, 0.02]];
const starPts = (n = 5, r1 = 0.42) => { const P = []; for (let i = 0; i < n * 2; i++) { const q = Math.PI / 2 + i * Math.PI / n, r = i % 2 ? r1 : 1; P.push([Math.cos(q) * r, Math.sin(q) * r]); } return P; };
function emblem(p, u, v, w, h, fill, edge) {
  const [sx, sy] = p.ppm(), ku = sx / (p.r[2] - 2), kv = sy / (p.r[3] - 2);
  const at = (pts, kw, kh = kw, dv = 0) => pts.map(([x, y]) => [u + x * w * kw * ku, v + (y * h * kh + dv) * kv]);
  p.poly(at(SHIELD, 1), { c: edge, h: 176 }); p.poly(at(SHIELD, 0.86), { c: fill, h: 162 });
  p.poly(at([[-0.43, 0.43], [0.43, 0.43], [0.43, 0.31], [-0.43, 0.31]], 1), { c: edge, h: 172 });
  p.poly(at(starPts(), 0.22, 0.22 * w / h, -h * 0.03), { c: edge, h: 186 });
  const rim = at(SHIELD, 0.93); stitch(p, [...rim, rim[0]], 'rgba(0,0,0,0.3)', 0.8);
}
// paint an outfit: returns { map, bump, orm }
function paintAtlas(paint) {
  const out = {};
  for (const [pass, size] of [['col', 1024], ['h', 512], ['a', 512], ['orm', 256]]) {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
    const p = new Painter(g, pass, size / AT);
    if (pass === 'col') { g.fillStyle = '#808080'; g.fillRect(0, 0, size, size); }
    if (pass === 'h') { g.fillStyle = '#808080'; g.fillRect(0, 0, size, size); }
    if (pass === 'a') { g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); }
    if (pass === 'orm') { g.fillStyle = 'rgb(255,230,0)'; g.fillRect(0, 0, size, size); }
    paint(p);
    out[pass] = c;
  }
  // relief in red, cut-out in green
  const hg = out.h.getContext('2d'), hd = hg.getImageData(0, 0, 512, 512), ad = out.a.getContext('2d').getImageData(0, 0, 512, 512).data;
  for (let i = 0; i < hd.data.length; i += 4) { hd.data[i + 1] = ad[i]; hd.data[i + 2] = 0; hd.data[i + 3] = 255; }
  hg.putImageData(hd, 0, 0);
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.channel = 1; return t; };
  return { map: T(out.col, true), bump: T(out.h, false), orm: T(out.orm, false) };
}

// ---------------------------------------------------------------- the seven, painted
// helpers each painter gets: F(x, y) a point on the front of the torso (metres across, + to the right; torso
// frame y), Bk(x, y) on the back, TV(y), and the limbs' v from metres along them
function painterKit(o) {
  const t = o.torso, TV = y => (y - t.hem) / (TORSO_TOP - t.hem);
  const F = (x, y) => [torsoU(angleAt(x, y)), TV(y)];
  const Bk = (x, y) => { let a = angleAt(x, y, true); if (a < 0) a += Math.PI * 2; return [a / (Math.PI * 2) + 0.5, TV(y)]; };
  const A = (a, y) => [torsoU(a), TV(y)];
  const UV = d => (0.5 - (-0.5 + d / 0.30)) / (0.5 - UP_TOP);           // metres down from the shoulder joint
  const TH = d => (THIGH_Y[1] - (-0.5 + d / 0.44)) / (THIGH_Y[1] - THIGH_Y[0]);   // metres down from the hip joint
  const SH = d => { const end = SHIN_END[o.shin?.hem ?? 'boot']; return (end - (-0.5 + d / 0.44)) / (end + 0.56); };   // metres down from the knee
  const HV = y => (y + 0.12) / 0.195;   // hips frame y
  // a polyline of front points (x, y), cut fine so it curves on the picture the way it does on the body
  const FL = (pts, n = 12) => { const out = []; for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < n; k++) out.push(F(lerp(pts[i][0], pts[i + 1][0], k / n), lerp(pts[i][1], pts[i + 1][1], k / n))); out.push(F(...pts[pts.length - 1])); return out; };
  return { t, TV, F, FL, Bk, A, UV, TH, SH, HV };
}
// the usual bits of trousers on the hips (fly, pockets, loops, waistband) and seams down the legs
function trousers(p, K, c, o = {}) {
  const { HV } = K;
  p.at('hips'); cloth(p, c, { weave: o.weave ?? 'twill', r: o.r ?? 0.9 });
  const vw = HV(0.075 - (o.band ?? 0.038));
  if (o.rib) ribBand(p, o.rib, vw, 1); else { p.line([[0, vw], [1, vw]], 1.8, { c: 'rgba(0,0,0,0.45)', h: 70 }); stitch(p, [[0, vw - 0.03], [1, vw - 0.03]]); stitch(p, [[0, 0.985], [1, 0.985]]); }
  if (o.loops) for (const u of [0.07, 0.22, 0.36, 0.64, 0.78, 0.93]) { p.rect(u - 0.008, vw - 0.03, u + 0.008, 0.99, { c: o.loopC ?? 'rgba(0,0,0,0.25)', h: 175 }); stitch(p, [[u - 0.009, vw - 0.03], [u + 0.009, vw - 0.03]]); }
  if (o.fly) { seam(p, [[0.5, 0.0], [0.5, vw]]); stitch(p, [[0.515, vw], [0.515, 0.35], [0.5, 0.25]]); }
  else seam(p, [[0.5, 0.0], [0.5, vw]]);
  seam(p, [[0, 0], [0, vw]]);
  for (const s of [1, -1]) { // slanted front pockets
    p.line([[0.5 + s * 0.12, vw], [0.5 + s * 0.2, HV(-0.01)]], 2, { c: 'rgba(0,0,0,0.5)', h: 55 });
    stitch(p, [[0.5 + s * 0.125, vw], [0.5 + s * 0.205, HV(-0.005)]]);
    if (o.backPockets) { const u = s * 0.1; p.line([[u - 0.05, HV(0.0)], [u + 0.05, HV(0.0)]], 2.2, { c: 'rgba(0,0,0,0.55)', h: 55 }); stitch(p, [[u - 0.05, HV(-0.006)], [u + 0.05, HV(-0.006)]]); }
  }
  folds(p, [[[0.38, 0.3], [0.45, 0.2], [0.48, 0.05], 0.5], [[0.62, 0.3], [0.55, 0.2], [0.52, 0.05], 0.5]]);
  p.at('thigh'); cloth(p, c, { weave: o.weave ?? 'twill', r: o.r ?? 0.9 });
  seam(p, [[0.5, 1], [0.5, 0]], [0.012, 0], { both: !!o.double }); seam(p, [[0.0, 1], [0.0, 0]]); seam(p, [[1.0, 1], [1.0, 0]]);
  folds(p, [[[0.65, 0.95], [0.75, 0.9], [0.85, 0.93], 0.6], [[0.6, 0.85], [0.72, 0.82], [0.88, 0.86], 0.5], [[0.15, 0.12], [0.25, 0.1], [0.35, 0.13], 0.7], [[0.12, 0.06], [0.25, 0.04], [0.38, 0.07], 0.6], [[0.7, 0.1], [0.78, 0.06], [0.86, 0.1], 0.4]]);
  p.at('shin'); cloth(p, c, { weave: o.weave ?? 'twill', r: o.r ?? 0.9 });
  seam(p, [[0.5, 1], [0.5, 0]], [0.012, 0], { both: !!o.double }); seam(p, [[0.0, 1], [0.0, 0]]); seam(p, [[1.0, 1], [1.0, 0]]);
  folds(p, [[[0.15, 0.95], [0.3, 0.92], [0.45, 0.96], 0.6], [[0.2, 0.9], [0.32, 0.88], [0.42, 0.9], 0.4], [[0.6, 0.15], [0.75, 0.1], [0.9, 0.14], 0.6], [[0.55, 0.08], [0.72, 0.05], [0.92, 0.09], 0.5]]);
}
const OPAINT = {
  hoodie(p, K) {
    const { t, TV, F, UV } = K, G = '#7c7f85', RIB = '#72757b', JOG = '#242528';
    p.at('torso'); cloth(p, G, { weave: 'fleece', heather: true, r: 0.97 });
    const vb = TV(t.hem + t.band); ribBand(p, RIB, 0, vb);
    stitch(p, [[0, vb + 0.012], [1, vb + 0.012]]);
    for (const u of [0.25, 0.75]) seam(p, [[u, vb], [u, TV(0.16)]]);
    // the kangaroo pocket: stitched round, its mouths on the slanted sides
    const yb = t.hem + t.band + 0.006, ym = -0.165, yt = -0.07, pk = [F(-0.135, yb), F(0.135, yb), F(0.135, ym), F(0.092, yt), F(-0.092, yt), F(-0.135, ym)];
    p.poly(pk, { c: 'rgba(0,0,0,0.0)', h: 140 });
    stitch(p, [pk[5], pk[0], pk[1], pk[2]], 'rgba(255,255,255,0.18)'); stitch(p, [pk[3], pk[4]]);
    stitch(p, [F(-0.128, ym), F(-0.128, yb + 0.007), F(0.128, yb + 0.007), F(0.128, ym)]); stitch(p, [F(-0.086, yt - 0.007), F(0.086, yt - 0.007)]);
    for (const s of [1, -1]) { p.line([F(s * 0.135, ym), F(s * 0.092, yt)], 3.5, { c: 'rgba(0,0,0,0.55)', h: 40 }); p.line([F(s * 0.131, ym - 0.002), F(s * 0.088, yt - 0.002)], 2, { c: 'rgba(255,255,255,0.08)', h: 200 }); }
    // where the hood is sewn on, the drawstring holes
    p.line([[0, TV(0.221)], [1, TV(0.221)]], 2.5, { c: 'rgba(0,0,0,0.3)', h: 70 });
    folds(p, [[F(-0.2, -0.17), F(-0.12, -0.19), F(-0.03, -0.175), 0.6], [F(0.04, -0.18), F(0.13, -0.195), F(0.21, -0.17), 0.6], [F(-0.16, 0.08), F(-0.1, 0.0), F(-0.06, -0.06), 0.4], [F(0.16, 0.08), F(0.1, 0.0), F(0.06, -0.06), 0.4], [F(-0.14, 0.04), F(-0.05, 0.03), F(0.05, 0.06), 0.3]], 18);
    p.at('upper'); cloth(p, G, { weave: 'fleece', heather: true, r: 0.97 });
    seam(p, [[0, 1], [0, 0]]); seam(p, [[1, 1], [1, 0]]); seam(p, [[0, UV(-0.035)], [1, UV(-0.035)]]);
    folds(p, [[[0.6, 0.12], [0.75, 0.08], [0.9, 0.12], 0.7], [[0.55, 0.2], [0.7, 0.16], [0.85, 0.22], 0.5], [[0.1, 0.1], [0.25, 0.05], [0.4, 0.1], 0.5]]);
    p.at('fore'); cloth(p, G, { weave: 'fleece', heather: true, r: 0.97 }); ribBand(p, RIB, 0, 0.2);
    seam(p, [[0, 1], [0, 0.2]]); seam(p, [[1, 1], [1, 0.2]]);
    folds(p, [[[0.05, 0.27], [0.25, 0.22], [0.45, 0.28], 0.9], [[0.5, 0.25], [0.7, 0.3], [0.95, 0.24], 0.9], [[0.1, 0.36], [0.3, 0.33], [0.55, 0.37], 0.6], [[0.6, 0.4], [0.8, 0.36], [1.0, 0.41], 0.6], [[0.2, 0.85], [0.45, 0.8], [0.7, 0.86], 0.6]], 16);
    trousers(p, K, JOG, { weave: 'jersey', r: 0.95, rib: '#1f2023', band: 0.04 });
    p.at('hips'); for (const s of [-1, 1]) { p.dot(0.5 + s * 0.018, K.HV(0.055), 3.2, { c: '#9a9da1', h: 200, r: 0.35, m: 1 }); p.dot(0.5 + s * 0.018, K.HV(0.055), 1.6, { c: '#111', h: 60 }); }
    p.at('shin'); ribBand(p, '#1e1f22', 0, K.SH((0.43 + 0.5) * 0.44));
    // trims: 0 the hood, 1 cord, 2 metal
    p.at(CELL(0), false); cloth(p, G, { weave: 'fleece', heather: true, r: 0.97 }); seam(p, [[0.5, 0], [0.5, 1]], [0.03, 0], { both: true }); p.rect(0, 0.92, 1, 1, { c: RIB, h: 128 }); weave(p, 'rib', 0, 0.92, 1, 1);
    p.at(CELL(1), false); p.fill({ c: '#dedad0', h: 128, r: 0.9, m: 0 }); p.rect(0, 0.9, 1, 1, { c: '#b7b9bc', h: 128, r: 0.3, m: 1 });
    p.at(CELL(2), false); p.fill({ c: '#b5b7ba', h: 128, r: 0.3, m: 1 });
  },
  tracksuit(p, K) {
    const { t, TV, F, UV } = K, GR = '#1c4b38', RIB = '#183f30', WH = '#ebe8df';
    const stripes = (u, v0, v1, k = 1) => { for (const d of [-0.016, 0.016]) p.rect(u + d * k - 0.01 * k, v0, u + d * k + 0.01 * k, v1, { c: WH, h: 140, r: 0.6 }); };
    p.at('torso'); cloth(p, GR, { weave: 'nylon', r: 0.55, blotch: 0.035 });
    const vb = TV(t.hem + t.band); ribBand(p, RIB, 0, vb, { r: 0.8 });
    zipLine(p, [[0.5, 0], [0.5, 1.01]], { tc: '#123226' });
    for (const u of [0.25, 0.75]) seam(p, [[u, vb], [u, TV(0.15)]]);
    // raglan seams from the collar to under the arms, white piping along them
    for (const s of [1, -1]) for (const back of [0, 1]) {
      const pts = [[0.5 + s * (back ? 0.37 : 0.13), 1], [0.5 + s * (back ? 0.33 : 0.17), TV(0.17)], [0.5 + s * 0.25, TV(0.08)]];
      p.line(pts, 3, { c: WH, h: 150, r: 0.6 }); seam(p, pts);
    }
    for (const s of [1, -1]) stripes(0.5 + s * 0.25, TV(0.15), 1, 0.9);
    // zipped hand pockets
    for (const s of [1, -1]) { const a = F(s * 0.095, -0.075), b = F(s * 0.125, -0.18); p.line([a, b], 9, { c: 'rgba(0,0,0,0.35)', h: 70 }); zipLine(p, [a, b], { tape: 5, tc: '#123226' }); }
    folds(p, [[F(-0.18, -0.16), F(-0.1, -0.18), F(-0.02, -0.165), 0.5], [F(0.03, -0.17), F(0.11, -0.185), F(0.19, -0.16), 0.5], [F(-0.15, 0.08), F(-0.08, 0.0), F(-0.04, -0.07), 0.3], [F(0.15, 0.08), F(0.08, 0.0), F(0.04, -0.07), 0.3]], 16);
    p.at('upper'); cloth(p, GR, { weave: 'nylon', r: 0.55, blotch: 0.035 }); stripes(0.5, 0, 1); seam(p, [[0, 1], [0, 0]]);
    folds(p, [[[0.6, 0.12], [0.75, 0.08], [0.9, 0.12], 0.6], [[0.1, 0.1], [0.25, 0.05], [0.4, 0.1], 0.5]]);
    p.at('fore'); cloth(p, GR, { weave: 'nylon', r: 0.55, blotch: 0.035 }); stripes(0.5, 0.2, 1); ribBand(p, RIB, 0, 0.2, { r: 0.8 }); seam(p, [[0, 1], [0, 0.2]]);
    folds(p, [[[0.05, 0.26], [0.25, 0.22], [0.45, 0.27], 0.8], [[0.55, 0.25], [0.75, 0.29], [0.95, 0.24], 0.8], [[0.1, 0.34], [0.3, 0.31], [0.5, 0.35], 0.5]], 16);
    trousers(p, K, GR, { weave: 'nylon', r: 0.55, rib: RIB, band: 0.04 });
    p.at('hips'); stripes(0.25, 0, K.HV(0.035), 0.5); stripes(0.75, 0, K.HV(0.035), 0.5); for (const s of [-1, 1]) p.dot(0.5 + s * 0.016, K.HV(0.055), 3, { c: '#c9cbce', h: 200, r: 0.35, m: 1 });
    p.at('thigh'); stripes(0.5, 0, 1, 0.7); p.at('shin'); stripes(0.5, 0, 1, 0.7); ribBand(p, RIB, 0, K.SH((0.43 + 0.5) * 0.44), { r: 0.8 });
    // trims: 0 the collar (front at u 0.5), 1 metal, 2 cord
    p.at(CELL(0), false); cloth(p, GR, { weave: 'nylon', r: 0.55 }); p.rect(0, 0.0, 1, 0.12, { c: WH, h: 150, r: 0.6 }); zipLine(p, [[0.5, 0.1], [0.5, 1]], { tc: '#123226' }); p.rect(0, 0.5, 1, 1, { c: '#173d2e', h: 120 });
    p.at(CELL(1), false); p.fill({ c: '#c4c6c9', h: 128, r: 0.3, m: 1 });
    p.at(CELL(2), false); p.fill({ c: WH, h: 128, r: 0.8, m: 0 });
  },
  hivis(p, K) {
    const { t, TV, F, Bk, A, UV } = K, NAVY = '#1f2a3d', Y = '#d2ec2c', YD = '#a9c21c', TAPE = '#c9ccca';
    p.at('torso'); cloth(p, NAVY, { weave: 'twill', r: 0.88 });
    // the shirt shows round the neck and the armholes: its front placket, and the vest over everything else
    p.line([[0.5, TV(0.0)], [0.5, 1]], 9, { c: 'rgba(0,0,0,0.25)', h: 150 });
    for (const y of [0.18, 0.12, 0.06]) p.dot(0.5, TV(y), 2.6, { c: '#d9d6cc', h: 190 });
    const vestTop = 0.219;
    // the vest outline, as polygons in uv: the whole torso minus the neck V, the back neck and the armholes
    const vest = [], N = 64;
    for (let i = 0; i <= N; i++) { const a = -Math.PI + i / N * Math.PI * 2; vest.push(A(a, Math.abs(a) < 0.95 ? lerp(0.075, vestTop, sstep(0.0, 0.95, Math.abs(a)) ** 0.8) : vestTop)); }
    p.poly([[-0.02, TV(t.hem + 0.012)], ...vest, [1.02, TV(t.hem + 0.012)]], { c: Y, h: 135, a: 1, r: 0.8 });
    p.raw((g, w, h) => { g.globalAlpha = 0.18; for (let x = 0; x < w; x += 3) for (let y = 0; y < h; y += 3) { g.fillStyle = (x + y) % 6 ? '#000' : '#fff'; g.fillRect(x, y, 1, 1); } g.globalAlpha = 1; });
    weave(p, 'nylon');
    // armholes back to the shirt
    for (const side of [0.25, 0.75]) { const pts = []; for (let i = 0; i < 40; i++) { const q = i / 40 * Math.PI * 2; pts.push([side + Math.cos(q) * 0.115, TV(0.125) + Math.sin(q) * (TV(0.203) - TV(0.125))]); } p.poly(pts, { c: NAVY, h: 128, a: 0, r: 0.88 }); p.line(pts.concat([pts[0]]), 7, { c: YD, h: 160, a: 1, r: 0.8 }); }
    // above the vest: the shirt
    p.poly([...vest, [1.02, 1.02], [-0.02, 1.02]], { c: NAVY, h: 128, a: 0, r: 0.88 }); p.line(vest, 7, { c: YD, h: 160, a: 1, r: 0.8 });
    p.rect(-0.02, -0.02, 1.02, TV(t.hem + 0.012), { c: NAVY, h: 128, a: 0, r: 0.88 }); p.line([[-0.02, TV(t.hem + 0.012)], [1.02, TV(t.hem + 0.012)]], 7, { c: YD, h: 160, a: 1 });
    p.line([[0.5, TV(t.hem + 0.012)], [0.5, TV(0.075)]], 4, { c: 'rgba(40,50,10,0.6)', h: 90 });
    // reflective bands: two hoops, braces over the shoulders in front, crossing behind
    const tape = (pts, w = 26) => { p.line(pts, w, { c: TAPE, h: 175, r: 0.28, m: 0.55, cap: 'butt' }); stitch(p, pts.map(([u, v]) => [u, v + 0.012]), 'rgba(0,0,0,0.25)'); stitch(p, pts.map(([u, v]) => [u, v - 0.012]), 'rgba(0,0,0,0.25)'); };
    for (const y of [-0.165, -0.065]) tape([[-0.02, TV(y)], [1.02, TV(y)]]);
    for (const s of [1, -1]) { tape([F(s * 0.085, -0.04), F(s * 0.085, 0.12), F(s * 0.09, 0.2), A(s * Math.PI / 2, 0.214)], 22); tape([A(s * Math.PI / 2, 0.214), Bk(s * 0.1, 0.18), Bk(-s * 0.12, -0.04)], 22); }
    p.raw((g, w, h) => { for (let i = 0; i < 9000; i++) { g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(p.rnd() * w, p.rnd() * h, 1, 1); } });
    folds(p, [[F(-0.17, -0.2), F(-0.1, -0.215), F(-0.02, -0.2), 0.4], [F(0.03, -0.2), F(0.1, -0.22), F(0.18, -0.2), 0.4]], 14);
    p.at('upper'); cloth(p, NAVY, { weave: 'twill', r: 0.88 }); seam(p, [[0, 1], [0, 0]], [0.015, 0]); seam(p, [[0, UV(-0.035)], [1, UV(-0.035)]], [0, -0.03]);
    folds(p, [[[0.6, 0.12], [0.75, 0.08], [0.9, 0.12], 0.6], [[0.1, 0.1], [0.25, 0.05], [0.4, 0.1], 0.5]]);
    p.at('fore'); cloth(p, NAVY, { weave: 'twill', r: 0.88 }); seam(p, [[0, 1], [0, 0.2]], [0.015, 0]);
    p.rect(-0.02, 0, 1.02, 0.2, { c: '#1c2638', h: 128 }); p.line([[0, 0.2], [1, 0.2]], 2, { c: 'rgba(0,0,0,0.45)', h: 60 }); stitch(p, [[0, 0.03], [1, 0.03]]); stitch(p, [[0, 0.175], [1, 0.175]]);
    p.line([[0.62, 0.2], [0.62, 0.45]], 2, { c: 'rgba(0,0,0,0.4)', h: 60 }); p.dot(0.56, 0.1, 3, { c: '#cfccc2', h: 190 });
    folds(p, [[[0.05, 0.3], [0.25, 0.26], [0.45, 0.31], 0.6], [[0.55, 0.28], [0.75, 0.32], [0.95, 0.27], 0.6]], 14);
    trousers(p, K, '#2d3137', { weave: 'twill', r: 0.9, loops: true, fly: true, backPockets: true, double: true });
    // cargo pockets, knee pad pockets, reflective bands round the shins
    p.at('thigh'); const v0 = K.TH(0.2), v1 = K.TH(0.38);
    p.rect(0.42, v1, 0.58, v0, { c: 'rgba(0,0,0,0.08)', h: 140 }); stitch(p, [[0.42, v0], [0.42, v1], [0.58, v1], [0.58, v0]]);
    p.rect(0.41, v0 - 0.08, 0.59, v0 + 0.005, { c: '#2a2e34', h: 150 }); p.line([[0.41, v0 - 0.08], [0.59, v0 - 0.08]], 2.5, { c: 'rgba(0,0,0,0.6)', h: 40 }); stitch(p, [[0.415, v0 - 0.07], [0.585, v0 - 0.07]]);
    p.at('shin'); p.rect(0.62, K.SH(0.13), 0.88, K.SH(0.0), { c: '#24272c', h: 150 }); stitch(p, [[0.62, K.SH(0.13)], [0.88, K.SH(0.13)]]); stitch(p, [[0.62, K.SH(0.0)], [0.62, K.SH(0.13)]]); stitch(p, [[0.88, K.SH(0.0)], [0.88, K.SH(0.13)]]);
    for (const d of [0.22, 0.3]) { p.rect(-0.02, K.SH(d + 0.05), 1.02, K.SH(d), { c: TAPE, h: 175, r: 0.28, m: 0.55 }); stitch(p, [[0, K.SH(d + 0.047)], [1, K.SH(d + 0.047)]], 'rgba(0,0,0,0.25)'); stitch(p, [[0, K.SH(d + 0.003)], [1, K.SH(d + 0.003)]], 'rgba(0,0,0,0.25)'); }
    // trims: 0 shirt collar (navy), 1 metal, 2 black leather (belt)
    p.at(CELL(0), false); cloth(p, NAVY, { weave: 'twill', r: 0.88 }); stitch(p, [[0, 0.1], [1, 0.1]]); stitch(p, [[0, 0.9], [1, 0.9]]);
    p.at(CELL(1), false); p.fill({ c: '#a9abaf', h: 128, r: 0.3, m: 1 });
    p.at(CELL(2), false); p.fill({ c: '#1b1a19', h: 128, r: 0.5, m: 0 }); stitch(p, [[0, 0.15], [1, 0.15]]); stitch(p, [[0, 0.85], [1, 0.85]]);
  },
  butcher(p, K) {
    const { t, TV, F, Bk, A, UV } = K, TH = '#46505d', AP = '#e5e1d5', APD = '#cfcabb';
    p.at('torso'); cloth(p, TH, { weave: 'waffle', r: 0.95 });
    p.raw((g, w, h) => { g.globalAlpha = 0.07; for (let x = 0; x < w; x += 4) { g.fillStyle = '#000'; g.fillRect(x, 0, 1, h); } for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1); g.globalAlpha = 1; });
    for (const u of [0.25, 0.75]) seam(p, [[u, 0], [u, TV(0.15)]]);
    // henley placket
    p.rect(0.493, TV(0.09), 0.507, 1, { c: '#414a56', h: 150 }); stitch(p, [[0.492, TV(0.09)], [0.492, 1]]); stitch(p, [[0.508, TV(0.09)], [0.508, 1]]); stitch(p, [[0.492, TV(0.09)], [0.508, TV(0.09)]]);
    for (const y of [0.2, 0.165, 0.13]) { p.dot(0.5, TV(y), 3.4, { c: '#2a2a2a', h: 200 }); p.dot(0.5, TV(y), 1, { c: '#555', h: 100 }); }
    // the apron's bib, painted on so it takes the blood: rubber, glossy, a ridge round its edge
    const side = [[0.125, 0.185], [0.128, 0.14], [0.135, 0.09], [0.15, 0.04], [0.172, -0.0]], bib = [];
    for (const [x, y] of side) bib.push(F(-x, y));
    for (const [a, y] of [[-1.0, -0.06], [-1.2, -0.12], [-1.35, -0.2], [-1.4, -0.26]]) bib.push(A(a, y));
    for (const [a, y] of [[1.4, -0.26], [1.35, -0.2], [1.2, -0.12], [1.0, -0.06]]) bib.push(A(a, y));
    for (const [x, y] of side.slice().reverse()) bib.push(F(x, y));
    p.poly(bib, { c: AP, h: 150, r: 0.42 });
    p.line(bib.concat([bib[0]]), 5, { c: APD, h: 185, r: 0.42 }); stitch(p, bib.map(([u, v]) => [u, v]), 'rgba(0,0,0,0.12)');
    // neck strap round the back of the neck, waist ties round to a knot behind
    for (const s of [1, -1]) {
      p.line([F(s * 0.105, 0.183), F(s * 0.085, 0.205), A(s * 1.15, 0.226)], 18, { c: AP, h: 165, r: 0.45 });
      p.line([A(s * 1.3, -0.175), A(s * 2.2, -0.178), A(s * 3.1, -0.18)], 15, { c: AP, h: 165, r: 0.45 });
    }
    p.line([[0, TV(0.226)], [1, TV(0.226)]], 16, { c: AP, h: 165, r: 0.45 });
    oldStains(p, 26, [0.36, TV(-0.2), 0.64, TV(0.17)]);
    p.raw((g, w, h) => { for (let i = 0; i < 40; i++) { const x = w * (0.38 + p.rnd() * 0.24), y = h * (1 - TV(-0.15 + p.rnd() * 0.3)); g.strokeStyle = 'rgba(0,0,0,0.05)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (p.rnd() - 0.5) * 30, y + (p.rnd() - 0.5) * 6); g.stroke(); } });
    folds(p, [[F(-0.15, -0.21), F(-0.08, -0.225), F(0, -0.21), 0.3], [F(0.0, -0.21), F(0.08, -0.225), F(0.15, -0.21), 0.3]], 14);
    p.at('upper'); cloth(p, TH, { weave: 'waffle', r: 0.95 }); seam(p, [[0, 1], [0, 0]]); seam(p, [[0, UV(-0.035)], [1, UV(-0.035)]]);
    folds(p, [[[0.6, 0.12], [0.75, 0.08], [0.9, 0.12], 0.6], [[0.1, 0.1], [0.25, 0.05], [0.4, 0.1], 0.5]]);
    // pushed-up sleeves: bunched rolls at the end
    p.at('fore'); cloth(p, TH, { weave: 'waffle', r: 0.95 }); seam(p, [[0, 1], [0, 0]]);
    p.rect(-0.02, 0, 1.02, 0.2, { c: '#4b5562', h: 128 });
    folds(p, [[[0.0, 0.05], [0.3, 0.02], [0.6, 0.06], 1, 10], [[0.4, 0.09], [0.7, 0.13], [1.0, 0.08], 1, 10], [[0.0, 0.15], [0.25, 0.12], [0.55, 0.17], 1, 10], [[0.5, 0.19], [0.75, 0.23], [1.0, 0.2], 0.9, 10], [[0.05, 0.28], [0.3, 0.26], [0.6, 0.3], 0.7]], 12);
    trousers(p, K, '#35332f', { weave: 'twill', r: 0.9, loops: true, fly: true, backPockets: true });
    // trims: 0-3 the apron skirt (u across, v down from the waist), 4 thermal rib (neckband), 5 apron rubber (ties)
    p.at(CELL(0, 4), false); p.fill({ c: AP, h: 128, r: 0.42, m: 0 });
    p.raw((g, w, h) => { for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${p.rnd() < 0.5 ? '0,0,0' : '255,255,255'},0.04)`; g.fillRect(p.rnd() * w, p.rnd() * h, 1 + p.rnd() * 3, 1); } });
    oldStains(p, 30, [0.15, 0.1, 0.85, 1], 0.7);
    p.rect(0, 0, 1, 0.05, { c: APD, h: 175 }); p.rect(0, 0, 0.012, 1, { c: APD, h: 175 }); p.rect(0.988, 0, 1, 1, { c: APD, h: 175 });
    stitch(p, [[0, 0.06], [1, 0.06]], 'rgba(0,0,0,0.12)');
    folds(p, [[[0.3, 0.0], [0.31, 0.5], [0.3, 1.0], 0.5, 18], [[0.55, 0.0], [0.56, 0.5], [0.55, 1.0], 0.4, 18], [[0.75, 0.0], [0.74, 0.5], [0.75, 1.0], 0.5, 18]], 14);
    p.at(CELL(4), false); p.fill({ c: '#414a56', h: 128, r: 0.95, m: 0 }); weave(p, 'rib');
    p.at(CELL(5), false); p.fill({ c: AP, h: 128, r: 0.45, m: 0 }); p.rect(0, 0.0, 1, 0.08, { c: APD, h: 160 }); p.rect(0, 0.92, 1, 1, { c: APD, h: 160 });
  },
  biker(p, K) {
    const { t, TV, F, FL, Bk, A, UV } = K, L = '#19181b', LL = '#232126', TEE = '#cdcac2';
    const leather = () => { cloth(p, L, { weave: 'leather', r: 0.42, blotch: 0.07 }); p.raw((g, w, h) => { for (let i = 0; i < w * h / 900; i++) { const x = p.rnd() * w, y = p.rnd() * h; g.strokeStyle = 'rgba(255,255,255,0.025)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (p.rnd() - 0.5) * 14, y + (p.rnd() - 0.5) * 4); g.stroke(); } }); };
    p.at('torso'); leather();
    // the white tee in the opening
    const V = FL([[-0.072, 0.112], [-0.066, 0.165], [-0.062, 0.212], [-0.06, 0.24], [0.064, 0.24], [0.062, 0.212], [0.052, 0.175], [0.04, 0.138]]);
    p.poly(V, { c: TEE, h: 128, r: 0.92 });
    p.blur(6, () => { p.line(FL([[-0.068, 0.112], [-0.062, 0.165], [-0.058, 0.215]]), 14, { c: 'rgba(0,0,0,0.3)' }); p.line(FL([[0.036, 0.138], [0.048, 0.175], [0.058, 0.215]]), 14, { c: 'rgba(0,0,0,0.3)' }); }); p.line([F(-0.06, 0.218), F(0, 0.212), F(0.064, 0.218)], 6, { c: '#d9d7d0', h: 150, r: 0.92 });
    // the offset zip, the belted hem, panel seams with topstitching
    zipLine(p, [F(0.035, t.hem), F(0.03, -0.1), F(-0.02, 0.02), F(-0.072, 0.112)], { tc: '#0d0d0e', metal: '#b8babd' });
    const vb = TV(t.hem + t.band);
    p.rect(-0.02, 0, 1.02, vb, { c: LL, h: 140, r: 0.38 }); p.line([[0, vb], [1, vb]], 2, { c: 'rgba(0,0,0,0.6)', h: 60 }); stitch(p, [[0, vb - 0.01], [1, vb - 0.01]], 'rgba(255,255,255,0.12)'); stitch(p, [[0, 0.012], [1, 0.012]], 'rgba(255,255,255,0.12)');
    for (const s of [1, -1]) {
      seam(p, [F(s * 0.105, 0.17), F(s * 0.1, 0.05), F(s * 0.095, t.hem + t.band)], [s * 0.006, 0]);   // front panels
      seam(p, [Bk(s * 0.09, 0.15), Bk(s * 0.085, t.hem + t.band)], [s * 0.006, 0]);                       // back panels
      p.line([F(s * 0.14, 0.05), F(s * 0.155, -0.06)], 2, { c: 'rgba(0,0,0,0.4)', h: 60 });
    }
    seam(p, [Bk(-0.2, 0.15), Bk(0, 0.15), Bk(0.2, 0.15)], [0, -0.012]);   // back yoke
    for (const u of [0.25, 0.75]) seam(p, [[u, vb], [u, TV(0.12)]]);
    // zipped pockets: one on the chest, two at the hands; belt loops and the belt's tongue
    zipLine(p, [F(0.06, 0.085), F(0.13, 0.115)], { tape: 5, tc: '#0d0d0e', metal: '#b8babd' });
    for (const s of [1, -1]) zipLine(p, [F(s * 0.11, -0.075), F(s * 0.135, -0.175)], { tape: 5, tc: '#0d0d0e', metal: '#b8babd' });
    for (const u of [0.25, 0.75]) p.rect(u - 0.009, -0.01, u + 0.009, vb + 0.03, { c: LL, h: 175, r: 0.38 });
    p.rect(F(-0.11, 0)[0] - 0.05, TV(t.hem + 0.009), F(-0.11, 0)[0], TV(t.hem + t.band - 0.009), { c: '#141315', h: 160, r: 0.4 });
    folds(p, [[F(-0.16, -0.14), F(-0.1, -0.17), F(-0.03, -0.15), 0.6], [F(0.04, -0.15), F(0.1, -0.17), F(0.17, -0.14), 0.6], [F(-0.17, 0.09), F(-0.12, 0.02), F(-0.11, -0.05), 0.5], [F(0.17, 0.09), F(0.12, 0.02), F(0.11, -0.05), 0.5], [Bk(-0.15, -0.12), Bk(0, -0.15), Bk(0.15, -0.12), 0.6]], 16);
    p.at('upper'); leather(); seam(p, [[0, 1], [0, 0]]); seam(p, [[0, UV(-0.035)], [1, UV(-0.035)]], [0, -0.03]);
    folds(p, [[[0.55, 0.12], [0.72, 0.06], [0.9, 0.12], 0.9], [[0.6, 0.2], [0.75, 0.16], [0.88, 0.21], 0.6], [[0.1, 0.1], [0.25, 0.05], [0.4, 0.1], 0.7]], 12);
    p.at('fore'); leather(); seam(p, [[0, 1], [0, 0]]);
    zipLine(p, [[0.5, 0.0], [0.5, 0.2]], { tape: 6, tc: '#0d0d0e', metal: '#b8babd' }); p.rect(0.47, 0.17, 0.53, 0.205, { c: '#b8babd', h: 210, r: 0.3, m: 1 });
    folds(p, [[[0.55, 0.9], [0.75, 0.86], [0.95, 0.9], 0.9], [[0.6, 0.8], [0.76, 0.77], [0.92, 0.8], 0.7], [[0.05, 0.3], [0.25, 0.27], [0.45, 0.31], 0.4]], 12);
    // trims: 0-1 leather (lapels, collar, epaulettes), 2 metal (snaps, zip pulls, buckle)
    p.at(CELL(0, 2), false); leather(); for (const v of [0.06, 0.94]) stitch(p, [[0, v], [1, v]], 'rgba(255,255,255,0.14)');
    p.at(CELL(2), false); p.fill({ c: '#c2c4c7', h: 128, r: 0.25, m: 1 });
  },
  tactical(p, K) {
    const { t, TV, F, UV } = K, KH = '#8b8565', CAMO = ['#5a6141', '#6b5739', '#2c2b26'], RG = '#4a4e3c';
    const camo = (scale = 1) => {
      cloth(p, KH, { weave: 'twill', r: 0.92, blotch: 0.04 });
      p.raw((g, w, h) => {
        const [sx, sy] = p.ppm();
        for (const [ci, n] of [[0, 1.2], [1, 0.9], [2, 0.55]]) for (let i = 0; i < (w / sx) * (h / sy) / 2300 * n / scale; i++) {
          const x = p.rnd() * w, y = p.rnd() * h, r = (9 + p.rnd() * 18) * scale, k = 5 + (p.rnd() * 4 | 0);
          g.fillStyle = CAMO[ci];
          const pts = []; for (let j = 0; j < k; j++) { const q = j / k * Math.PI * 2, rr = r * (0.45 + p.rnd() * 0.8); pts.push([x + Math.cos(q) * rr * 1.5 * sx, y + Math.sin(q) * rr * sy]); }
          for (const dx of [-w, 0, w]) {
            g.beginPath();
            for (let j = 0; j <= k; j++) { const a = pts[j % k], b = pts[(j + 1) % k], m = [(a[0] + b[0]) / 2 + dx, (a[1] + b[1]) / 2]; j ? g.quadraticCurveTo(a[0] + dx, a[1], m[0], m[1]) : g.moveTo(m[0], m[1]); }
            g.fill();
          }
        }
        for (let i = 0; i < w * h / 30; i++) { g.fillStyle = `rgba(${p.rnd() < 0.5 ? '0,0,0' : '255,255,255'},0.06)`; g.fillRect(p.rnd() * w, p.rnd() * h, 1, 1); }
        g.strokeStyle = 'rgba(0,0,0,0.05)'; g.lineWidth = 1; for (let x = -h; x < w; x += 3) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke(); }
      });
    };
    p.at('torso'); camo();
    for (const u of [0.25, 0.75]) seam(p, [[u, 0], [u, TV(0.15)]], [0.008, 0]);
    seam(p, [[0.5, TV(0.06)], [0.5, 1]]); zipLine(p, [[0.5, TV(0.1)], [0.5, 1]], { tape: 6, tc: '#2a2a22', metal: '#3a3a36' });
    p.at('upper'); camo(); seam(p, [[0, 1], [0, 0]], [0.015, 0]);
    // the shoulder pocket: a flap over a blank hook-and-loop panel
    const s0 = UV(0.06), s1 = UV(0.17);
    p.rect(0.4, s1, 0.6, s0, { c: 'rgba(0,0,0,0.06)', h: 145 }); stitch(p, [[0.4, s0], [0.4, s1], [0.6, s1], [0.6, s0]], 'rgba(0,0,0,0.3)');
    p.rect(0.42, s0 - 0.02, 0.58, s0 - 0.17, { c: '#5b5a47', h: 150, r: 1 }); p.rawH((g, w, h) => { for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(w * (0.42 + p.rnd() * 0.16), h * (1 - s0 + 0.02 + p.rnd() * 0.15), 1, 1); } });
    p.line([[0.4, s0], [0.6, s0]], 2.5, { c: 'rgba(0,0,0,0.5)', h: 50 });
    folds(p, [[[0.6, 0.12], [0.75, 0.08], [0.9, 0.12], 0.6], [[0.1, 0.1], [0.25, 0.05], [0.4, 0.1], 0.5]]);
    p.at('fore'); camo(); seam(p, [[0, 1], [0, 0]], [0.015, 0]);
    p.rect(-0.02, 0, 1.02, 0.2, { c: 'rgba(0,0,0,0.07)', h: 128 }); p.line([[0, 0.2], [1, 0.2]], 2, { c: 'rgba(0,0,0,0.4)', h: 60 });
    p.rect(0.44, 0.02, 0.6, 0.15, { c: '#5b5a47', h: 165, r: 1 }); stitch(p, [[0.44, 0.02], [0.6, 0.02], [0.6, 0.15], [0.44, 0.15], [0.44, 0.02]], 'rgba(0,0,0,0.35)');
    p.rect(0.68, 0.75, 0.84, 0.97, { c: 'rgba(0,0,0,0.06)', h: 140 }); stitch(p, [[0.68, 0.75], [0.84, 0.75], [0.84, 0.97], [0.68, 0.97], [0.68, 0.75]], 'rgba(0,0,0,0.3)');
    folds(p, [[[0.05, 0.3], [0.25, 0.26], [0.45, 0.31], 0.6], [[0.55, 0.28], [0.75, 0.32], [0.95, 0.27], 0.6]], 14);
    for (const reg of ['hips', 'thigh', 'shin']) { p.at(reg); camo(); }
    {
      p.at('hips'); const vw = K.HV(0.037); p.line([[0, vw], [1, vw]], 1.8, { c: 'rgba(0,0,0,0.45)', h: 70 }); seam(p, [[0.5, 0], [0.5, vw]]); stitch(p, [[0.515, vw], [0.515, 0.35], [0.5, 0.25]]);
      for (const s of [1, -1]) p.line([[0.5 + s * 0.12, vw], [0.5 + s * 0.2, K.HV(-0.01)]], 2, { c: 'rgba(0,0,0,0.5)', h: 55 });
      p.at('thigh'); seam(p, [[0.5, 1], [0.5, 0]], [0.012, 0], { both: true }); seam(p, [[0, 1], [0, 0]]); seam(p, [[1, 1], [1, 0]]);
      const v0 = K.TH(0.12), v1 = K.TH(0.32);
      p.rect(0.4, v1, 0.6, v0, { c: 'rgba(0,0,0,0.07)', h: 140 }); stitch(p, [[0.4, v0], [0.4, v1], [0.6, v1], [0.6, v0]], 'rgba(0,0,0,0.3)');
      for (const u of [0.45, 0.55]) seam(p, [[u, v1 + 0.02], [u, v0 - 0.05]]);
      p.rect(0.39, v0 - 0.075, 0.61, v0 + 0.005, { c: 'rgba(0,0,0,0.1)', h: 150 }); p.line([[0.39, v0 - 0.075], [0.61, v0 - 0.075]], 2.5, { c: 'rgba(0,0,0,0.6)', h: 40 });
      folds(p, [[[0.65, 0.95], [0.75, 0.9], [0.85, 0.93], 0.6], [[0.15, 0.12], [0.25, 0.1], [0.35, 0.13], 0.7], [[0.12, 0.06], [0.25, 0.04], [0.38, 0.07], 0.6]]);
      p.at('shin'); seam(p, [[0.5, 1], [0.5, 0]], [0.012, 0], { both: true }); seam(p, [[0, 1], [0, 0]]); seam(p, [[1, 1], [1, 0]]);
      // knee pads: hard black caps with ridges, and their straps round the back
      const k0 = K.SH(0.0), k1 = K.SH(0.12);
      p.poly([[0.63, k0], [0.87, k0], [0.89, k1 + 0.04], [0.82, k1], [0.68, k1], [0.61, k1 + 0.04]], { c: '#1d1d1c', h: 175, r: 0.5 });
      for (const k of [0.3, 0.5, 0.7]) p.line([[0.66, lerp(k1, k0, k)], [0.84, lerp(k1, k0, k)]], 3, { c: '#2c2c2b', h: 205 });
      for (const v of [lerp(k1, k0, 0.2), lerp(k1, k0, 0.8)]) p.rect(-0.02, v - 0.012, 0.63, v + 0.012, { c: '#262622', h: 165 }), p.rect(0.87, v - 0.012, 1.02, v + 0.012, { c: '#262622', h: 165 });
      folds(p, [[[0.15, 0.95], [0.3, 0.92], [0.45, 0.96], 0.6], [[0.55, 0.12], [0.72, 0.06], [0.92, 0.1], 0.9], [[0.1, 0.08], [0.3, 0.04], [0.5, 0.09], 0.8]]);
    }
    // trims: 0-1 plate carrier front (MOLLE rows), 2 plain nylon (cummerbund, straps, belt), 3 pouch, 4 black plastic / metal, 5 camo (collar)
    const molle = (n) => { for (let r = 0; r < n; r++) { const v = 0.1 + r * (0.8 / n); p.rect(0, v, 1, v + 0.55 / n, { c: '#42463a', h: 160 }); for (let u = 0.02; u < 1; u += 0.08) p.rect(u, v - 0.005, u + 0.008, v + 0.55 / n + 0.005, { c: 'rgba(0,0,0,0.5)', h: 90 }); } };
    p.at(CELL(0, 2), false); cloth(p, RG, { weave: 'nylon', r: 0.85, blotch: 0.06 }); molle(6); p.rect(0, 0, 1, 0.04, { c: '#3c3f31', h: 150 }); p.rect(0, 0.96, 1, 1, { c: '#3c3f31', h: 150 });
    p.at(CELL(2), false); cloth(p, RG, { weave: 'nylon', r: 0.85, blotch: 0.06 }); molle(3); stitch(p, [[0, 0.04], [1, 0.04]], 'rgba(0,0,0,0.3)'); stitch(p, [[0, 0.96], [1, 0.96]], 'rgba(0,0,0,0.3)');
    p.at(CELL(3), false); cloth(p, RG, { weave: 'nylon', r: 0.85, blotch: 0.06 }); p.rect(0, 0.62, 1, 1, { c: '#454938', h: 150 }); p.line([[0, 0.62], [1, 0.62]], 3, { c: 'rgba(0,0,0,0.6)', h: 50 }); p.rect(0.4, 0.5, 0.6, 0.72, { c: '#1a1a19', h: 170, r: 0.6 }); stitch(p, [[0.03, 0.03], [0.97, 0.03], [0.97, 0.97], [0.03, 0.97], [0.03, 0.03]], 'rgba(0,0,0,0.3)');
    p.at(CELL(4), false); p.fill({ c: '#1b1b1a', h: 128, r: 0.55, m: 0 });
    p.at(CELL(5), false); camo(0.6); zipLine(p, [[0.5, 0], [0.5, 1]], { tape: 6, tc: '#2a2a22', metal: '#3a3a36' });
  },
  suit(p, K) {
    const { t, TV, F, FL, Bk, A, UV } = K, W = '#2c2f35', SH = '#d9d9d3';
    const wool = () => { cloth(p, W, { weave: 'wool', r: 0.82, blotch: 0.035 }); p.raw((g, w, h) => { for (let x = 0; x < w; x += 13) { g.fillStyle = 'rgba(255,255,255,0.045)'; g.fillRect(x, 0, 1, h); } }); };
    p.at('torso'); wool();
    // the shirt in the V of the lapels
    const V = FL([[0, -0.04], [-0.028, 0.09], [-0.05, 0.214], [-0.05, 0.24], [0.05, 0.24], [0.05, 0.214], [0.028, 0.09], [0, -0.04]]);
    p.poly(V, { c: SH, h: 128, r: 0.85 });
    p.blur(6, () => { for (const s of [-1, 1]) p.line(FL([[s * 0.003, -0.03], [s * 0.025, 0.09], [s * 0.046, 0.214]]), 14, { c: 'rgba(0,0,0,0.28)' }); }); p.line([F(0, -0.04), F(0, 0.232)], 3, { c: 'rgba(0,0,0,0.12)', h: 150 });
    for (const y of [0.0, 0.06, 0.12]) p.dot(0.5 + 0.004, TV(y), 2.2, { c: '#dcdcd6', h: 190 });
    for (const s of [-1, 1]) {
      const outer = FL([[s * 0.004, -0.04], [s * 0.1, 0.1], [s * 0.128, 0.158], [s * 0.098, 0.168], [s * 0.088, 0.2], [s * 0.07, 0.226]]);
      p.line(outer, 3.2, { c: 'rgba(0,0,0,0.6)', h: 55 }); stitch(p, outer.map(([u, v]) => [u - s * 0.006, v]), 'rgba(255,255,255,0.07)');
      p.line([F(s * 0.128, 0.158), F(s * 0.104, 0.163)], 2.5, { c: 'rgba(0,0,0,0.55)', h: 60 });
      p.line(FL([[0, -0.04], [s * 0.028, 0.09], [s * 0.05, 0.214]]), 5, { c: 'rgba(255,255,255,0.05)', h: 165 });
    }
    // the fronts below the buttons curve away, the right over the left
    const edge = FL([[0.0, -0.04], [0.004, -0.15], [0.03, -0.28], [0.075, t.hem]], 6);
    p.line(edge, 3, { c: 'rgba(0,0,0,0.55)', h: 50 }); p.line(edge.map(([u, v]) => [u - 0.004, v]), 4, { c: 'rgba(0,0,0,0.18)' }); stitch(p, edge.map(([u, v]) => [u + 0.004, v]), 'rgba(255,255,255,0.08)');
    // pockets: a welt on the left chest, flaps low on both sides; darts, side and back seams, the vent
    p.line([F(-0.155, 0.122), F(-0.085, 0.128)], 5, { c: 'rgba(0,0,0,0.5)', h: 60 }); p.line([F(-0.155, 0.118), F(-0.085, 0.124)], 2, { c: 'rgba(255,255,255,0.06)', h: 180 });
    for (const s of [1, -1]) { p.line([F(s * 0.05, -0.215), F(s * 0.19, -0.215)], 3, { c: 'rgba(0,0,0,0.5)', h: 60 }); seam(p, [F(s * 0.1, -0.2), F(s * 0.095, -0.06), F(s * 0.098, 0.07)]); }
    for (const u of [0.25, 0.75]) seam(p, [[u, 0], [u, TV(0.14)]]);
    seam(p, [Bk(0, t.hem), Bk(0, 0.22)]); p.line([Bk(0.004, t.hem), Bk(0.004, -0.23)], 3, { c: 'rgba(0,0,0,0.45)', h: 50 });
    stitch(p, [[0, 0.01], [1, 0.01]], 'rgba(0,0,0,0.25)');
    folds(p, [[F(-0.17, -0.05), F(-0.1, -0.09), F(-0.02, -0.06), 0.4], [F(0.02, -0.06), F(0.1, -0.09), F(0.17, -0.05), 0.4], [Bk(-0.12, -0.05), Bk(0, -0.09), Bk(0.12, -0.05), 0.4]], 16);
    p.at('upper'); wool(); seam(p, [[0, 1], [0, 0]]); seam(p, [[0, UV(-0.04)], [1, UV(-0.04)]]);
    folds(p, [[[0.6, 0.12], [0.75, 0.08], [0.9, 0.12], 0.5], [[0.1, 0.1], [0.25, 0.05], [0.4, 0.1], 0.4]]);
    // the sleeve: four buttons by the cuff, the shirt cuff showing under it
    p.at('fore'); wool(); seam(p, [[0, 1], [0, 0]]); seam(p, [[0.35, 0.2], [0.35, 0.05]]);
    for (let k = 0; k < 4; k++) { p.dot(0.42, 0.065 + k * 0.035, 3.6, { c: '#141414', h: 205, r: 0.35 }); p.dot(0.42, 0.065 + k * 0.035, 1.2, { c: '#3a3a3a', h: 120 }); }
    p.rect(-0.02, -0.02, 1.02, 0.2 * 0.012 / 0.065 + 0.004, { c: SH, h: 128, r: 0.85 });
    folds(p, [[[0.55, 0.9], [0.75, 0.86], [0.95, 0.9], 0.5], [[0.05, 0.3], [0.25, 0.27], [0.45, 0.31], 0.3]], 14);
    trousers(p, K, W, { weave: 'wool', r: 0.82, loops: true, fly: true, backPockets: true, loopC: 'rgba(0,0,0,0.15)' });
    for (const reg of ['thigh', 'shin']) { p.at(reg); p.raw((g, w, h) => { for (let x = 0; x < w; x += 7) { g.fillStyle = 'rgba(255,255,255,0.045)'; g.fillRect(x, 0, 1, h); } }); p.line([[0.75, 1], [0.75, 0]], 2.2, { c: 'rgba(255,255,255,0.06)', h: 185 }); }
    // trims: 0 tie silk, 1 white cotton (shirt collar, pocket square), 2 horn buttons, 3 the jacket's wool (collar)
    p.at(CELL(0), false); p.fill({ c: '#6a1519', h: 128, r: 0.45, m: 0 }); p.raw((g, w, h) => { g.strokeStyle = 'rgba(160,50,55,0.6)'; g.lineWidth = 3; for (let x = -h; x < w; x += 12) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke(); } });
    p.at(CELL(1), false); p.fill({ c: SH, h: 128, r: 0.85, m: 0, a: 1 }); stitch(p, [[0, 0.1], [1, 0.1]], 'rgba(0,0,0,0.12)');
    p.at(CELL(2), false); p.fill({ c: '#1a1715', h: 128, r: 0.3, m: 0 }); for (const [u, v] of [[0.4, 0.4], [0.6, 0.4], [0.4, 0.6], [0.6, 0.6]]) p.dot(u, v, 4, { c: '#070707', h: 60 });
    p.at(CELL(3), false); wool(); stitch(p, [[0, 0.08], [1, 0.08]], 'rgba(255,255,255,0.08)');
    // the pocket square's points (cut out of a white cell)
    p.at(CELL(4), false); p.fill({ c: SH, h: 128, r: 0.85, a: 0 }); p.poly([[0, 0], [0.12, 0.7], [0.3, 0.45], [0.48, 1], [0.62, 0.5], [0.8, 0.85], [1, 0.3], [1, 0]], { a: 1, h: 150 });
  },
  // ---- the second eight
  scrubs(p, K) {
    const { t, TV, F, FL, UV, TH, HV } = K, S = '#4b7873', SD = '#416a66', U = '#2a2c31', UR = '#232529';
    const poplin = () => cloth(p, S, { weave: 'twill', r: 0.88, blotch: 0.045 });
    p.at('torso'); poplin();
    // the V neck: the undershirt in it, the bound edge round it (an add-on lies over this), mitred at the point
    p.poly(FL([[-0.074, 0.25], [-0.069, 0.229], [0, 0.1], [0.069, 0.229], [0.074, 0.25]]), { c: U, h: 128, r: 0.95 });
    weave(p, 'jersey', F(-0.07, 0.2)[0], TV(0.1), F(0.07, 0.2)[0], 1);
    for (const s of [-1, 1]) { p.line(FL([[0, 0.093], [s * 0.075, 0.229]]), 12, { c: SD, h: 165, r: 0.86 }); stitch(p, FL([[0, 0.084], [s * 0.081, 0.229]])); }
    p.blur(5, () => { for (const s of [-1, 1]) p.line(FL([[0, 0.104], [s * 0.066, 0.229]]), 10, { c: 'rgba(0,0,0,0.35)' }); });
    // a chest pocket with a pen slot, two low patch pockets
    const pocket = (x0, x1, y0, y1, slot) => {
      p.poly([F(x0, y0), F(x1, y0), F(x1, y1), F(x0, y1)], { c: 'rgba(0,0,0,0.035)', h: 142 });
      p.line([F(x0, y1), F(x1, y1)], 2, { c: 'rgba(0,0,0,0.4)', h: 60 }); stitch(p, [F(x0 + 0.004, y1 - 0.013), F(x1 - 0.004, y1 - 0.013)]);
      stitch(p, [F(x0 + 0.003, y1), F(x0 + 0.003, y0 + 0.003), F(x1 - 0.003, y0 + 0.003), F(x1 - 0.003, y1)]);
      if (slot != null) stitch(p, [F(slot, y1), F(slot, y0 + 0.003)]);
    };
    pocket(-0.148, -0.062, 0.0, 0.1, -0.124); pocket(-0.145, -0.052, -0.215, -0.12); pocket(0.052, 0.145, -0.215, -0.12);
    // side seams, open at the hem in short vents
    const vt = TV(t.hem + 0.045);
    for (const u of [0.25, 0.75]) { seam(p, [[u, vt], [u, TV(0.15)]]); p.line([[u, -0.02], [u, vt]], 2.6, { c: 'rgba(0,0,0,0.55)', h: 40 }); stitch(p, [[u - 0.008, 0], [u - 0.008, vt], [u + 0.008, vt], [u + 0.008, 0]]); }
    stitch(p, [[0, 0.03], [1, 0.03]]);
    folds(p, [[F(-0.15, -0.2), F(-0.1, -0.225), F(-0.02, -0.205), 0.5], [F(0.03, -0.205), F(0.1, -0.225), F(0.15, -0.2), 0.5], [F(-0.15, 0.06), F(-0.1, -0.02), F(-0.05, -0.08), 0.4], [F(0.15, 0.06), F(0.1, -0.02), F(0.05, -0.08), 0.4]], 16);
    // short sleeves over the undershirt's long ones
    p.at('upper'); poplin(); const sv = UV(0.135);
    p.rect(-0.02, -0.02, 1.02, sv, { c: U, h: 128, r: 0.95 }); weave(p, 'jersey', 0, 0, 1, sv);
    p.line([[-0.02, sv], [1.02, sv]], 2.6, { c: 'rgba(0,0,0,0.6)', h: 40 }); stitch(p, [[0, UV(0.117)], [1, UV(0.117)]]);
    seam(p, [[0, 1], [0, sv]]); seam(p, [[0, UV(-0.035)], [1, UV(-0.035)]]);
    folds(p, [[[0.55, UV(0.1)], [0.72, UV(0.088)], [0.9, UV(0.1)], 0.6], [[0.1, UV(0.09)], [0.25, UV(0.078)], [0.4, UV(0.09)], 0.4], [[0.5, 0.3], [0.7, 0.26], [0.9, 0.3], 0.4]]);
    p.at('fore'); cloth(p, U, { weave: 'jersey', r: 0.95 }); ribBand(p, UR, 0, 0.2); seam(p, [[0, 1], [0, 0.2]]);
    folds(p, [[[0.05, 0.27], [0.25, 0.23], [0.45, 0.28], 0.6], [[0.5, 0.25], [0.7, 0.29], [0.95, 0.24], 0.6], [[0.2, 0.85], [0.45, 0.8], [0.7, 0.86], 0.5]], 14);
    // drawstring trousers: a gathered waist, its eyelets, a patch pocket on each thigh
    trousers(p, K, S, { weave: 'twill', r: 0.88, rib: SD, band: 0.032 });
    p.at('hips'); for (const s of [-1, 1]) { p.dot(0.5 + s * 0.02, HV(0.058), 3, { c: '#c9ccce', h: 200, r: 0.35, m: 1 }); p.dot(0.5 + s * 0.02, HV(0.058), 1.5, { c: '#111', h: 60 }); }
    p.at('thigh'); const c0 = TH(0.17), c1 = TH(0.33);
    p.rect(0.43, c1, 0.57, c0, { c: 'rgba(0,0,0,0.04)', h: 142 }); stitch(p, [[0.43, c0], [0.43, c1], [0.57, c1], [0.57, c0]]); p.line([[0.43, c0], [0.57, c0]], 2, { c: 'rgba(0,0,0,0.4)', h: 60 });
    p.at('shin'); stitch(p, [[0, 0.035], [1, 0.035]]);
    // trims: 0 the undershirt's rib (neck), 1 the pen, 2 the ID card, 3 drawstring, 4 metal, 5 the V's binding
    p.at(CELL(0), false); p.fill({ c: UR, h: 128, r: 0.95, m: 0 }); weave(p, 'rib');
    p.at(CELL(1), false); p.fill({ c: '#1d2230', h: 128, r: 0.3, m: 0 }); p.rect(0, 0.74, 1, 1, { c: '#b9bbbe', h: 150, r: 0.3, m: 1 }); p.rect(0, 0.68, 1, 0.74, { c: '#2a3040', h: 110 });
    p.at(CELL(2), false); p.fill({ c: '#ecebe6', h: 128, r: 0.5, m: 0 }); p.rect(0, 0.82, 1, 1, { c: '#7d2328', h: 128 });
    p.rect(0.1, 0.34, 0.44, 0.74, { c: '#8fa3b5', h: 128 });
    p.raw((g, w, h) => { g.fillStyle = '#4b4f57'; g.beginPath(); g.ellipse(w * 0.27, h * 0.44, w * 0.07, h * 0.085, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(w * 0.27, h * 0.66, w * 0.13, h * 0.09, 0, Math.PI, 0); g.fill(); });
    for (const [v, l] of [[0.66, 0.9], [0.58, 0.78], [0.5, 0.86], [0.42, 0.7]]) p.rect(0.5, v, l, v + 0.035, { c: '#55585e', h: 128 });
    for (let k = 0; k < 22; k++) p.rect(0.1 + k * 0.036, 0.08, 0.1 + k * 0.036 + (k % 3 ? 0.012 : 0.022), 0.24, { c: '#202020', h: 128 });
    p.at(CELL(3), false); p.fill({ c: '#6c9590', h: 128, r: 0.9, m: 0 });
    p.at(CELL(4), false); p.fill({ c: '#b9bbbe', h: 128, r: 0.3, m: 1 });
    p.at(CELL(5), false); cloth(p, SD, { weave: 'twill', r: 0.86 }); stitch(p, [[0.78, 0], [0.78, 1]]);
  },
  mechanic(p, K) {
    const { t, TV, F, Bk, A, UV, TH, SH, HV } = K, N = '#34445a';
    const drill = () => { cloth(p, N, { weave: 'twill', r: 0.88, blotch: 0.07 }); p.raw((g, w, h) => { for (let i = 0; i < w * h / 2200; i++) { const x = p.rnd() * w, y = p.rnd() * h, r = 12 + p.rnd() * 45, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(160,172,190,0.07)'); q.addColorStop(1, 'rgba(160,172,190,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); } }); };
    const worn = (u, v, rx, ry, a = 0.13) => p.raw((g, w, h) => { const x = u * w, y = (1 - v) * h, q = g.createRadialGradient(0, 0, 0, 0, 0, rx); q.addColorStop(0, `rgba(175,185,200,${a})`); q.addColorStop(1, 'rgba(175,185,200,0)'); g.save(); g.translate(x, y); g.scale(1, ry / rx); g.fillStyle = q; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore(); });
    p.at('torso'); drill();
    // the fly front: a placket over the two-way zip, collar to crotch
    p.rect(0.496, -0.02, 0.522, 1.02, { h: 148 }); p.line([[0.522, -0.02], [0.522, 1.02]], 2.2, { c: 'rgba(0,0,0,0.5)', h: 55 }); stitch(p, [[0.513, 0], [0.513, 1]]);
    // chest pockets (their flaps are add-ons), a pen slot in the right one
    for (const s of [-1, 1]) {
      const x0 = s * 0.064, x1 = s * 0.15;
      p.poly([F(x0, -0.025), F(x1, -0.025), F(x1, 0.07), F(x0, 0.07)], { c: 'rgba(0,0,0,0.03)', h: 142 });
      stitch(p, [F(x0 + s * 0.003, 0.07), F(x0 + s * 0.003, -0.022), F(x1 - s * 0.003, -0.022), F(x1 - s * 0.003, 0.07)]);
      p.blur(4, () => p.line([F(x0, 0.044), F(x1, 0.044)], 8, { c: 'rgba(0,0,0,0.25)' }));
    }
    stitch(p, [F(0.092, 0.045), F(0.092, -0.022)]);
    // the name patch over the left pocket
    const pat = []; for (let i = 0; i < 28; i++) { const q = i / 28 * Math.PI * 2; pat.push(F(-0.105 + Math.cos(q) * 0.042, 0.112 + Math.sin(q) * 0.019)); }
    p.poly(pat, { c: '#e9e5da', h: 160, r: 0.8 });
    p.raw((g, w, h) => {
      const [u, v] = F(-0.105, 0.112), [sx, sy] = p.ppm(); g.save(); g.translate(1 + u * (w - 2), 1 + (1 - v) * (h - 2)); g.scale(-sx, sy);
      g.strokeStyle = '#9e1c21'; g.lineWidth = 2.4; g.beginPath(); g.ellipse(0, 0, 39, 16, 0, 0, 7); g.stroke();
      g.fillStyle = '#9e1c21'; g.font = 'italic bold 19px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Eddie', 0, 1);
      g.fillStyle = 'rgba(40,30,20,0.25)'; for (let i = 0; i < 40; i++) g.fillRect((p.rnd() - 0.5) * 70, (p.rnd() - 0.5) * 26, 2 + p.rnd() * 4, 1);
      g.restore();
    });
    // pass-through slits at the hips, side seams, the back yoke, an elastic across the small of the back
    for (const s of [1, -1]) { p.line([A(s * 1.22, -0.075), A(s * 1.3, -0.205)], 2.5, { c: 'rgba(0,0,0,0.55)', h: 45 }); stitch(p, [A(s * 1.19, -0.075), A(s * 1.27, -0.205)]); }
    for (const u of [0.25, 0.75]) seam(p, [[u, 0], [u, TV(0.15)]], [0.006, 0]);
    seam(p, [Bk(-0.2, 0.165), Bk(0, 0.15), Bk(0.2, 0.165)], [0, -0.012]);
    { const [ua] = Bk(0.13, -0.18), [ub] = Bk(-0.13, -0.18), v0 = TV(-0.2), v1 = TV(-0.16);
      p.rect(ua, v0, ub, v1, { c: 'rgba(0,0,0,0.07)', h: 128 }); weave(p, 'rib', ua, v0, 1, v1); weave(p, 'rib', 0, v0, ub - 1, v1);
      stitch(p, [[ua, v0], [ub, v0]]); stitch(p, [[ua, v1], [ub, v1]]); }
    grease(p, 26, [0.32, 0.0, 0.68, TV(-0.02)], 1); grease(p, 10, [0, 0, 1, 1], 0.8);
    for (const u of [0.31, 0.69]) grease(p, 6, [u - 0.03, TV(t.hem + 0.02), u + 0.03, TV(-0.12)], 1.3);   // where the hands get wiped
    folds(p, [[F(-0.15, -0.21), F(-0.08, -0.235), F(0, -0.215), 0.7], [F(0.0, -0.215), F(0.08, -0.235), F(0.15, -0.21), 0.7], [Bk(-0.12, -0.21), Bk(0, -0.235), Bk(0.12, -0.21), 0.6], [F(-0.14, 0.12), F(-0.09, 0.03), F(-0.06, -0.05), 0.4], [F(0.14, 0.12), F(0.09, 0.03), F(0.06, -0.05), 0.4]], 18);
    p.at('upper'); drill(); seam(p, [[0, 1], [0, 0]], [0.015, 0]); seam(p, [[0, UV(-0.035)], [1, UV(-0.035)]], [0, -0.03]); grease(p, 6, [0.4, 0, 1, 0.6], 0.8);
    folds(p, [[[0.6, 0.12], [0.75, 0.08], [0.9, 0.12], 0.7], [[0.1, 0.1], [0.25, 0.05], [0.4, 0.1], 0.5]]);
    // the sleeves rolled up: the lighter inside of the cloth showing, bunched
    p.at('fore'); drill(); seam(p, [[0, 1], [0, 0]], [0.015, 0]);
    p.rect(-0.02, 0, 1.02, 0.2, { c: '#46566d', h: 128 });
    folds(p, [[[0.0, 0.05], [0.3, 0.02], [0.6, 0.06], 1, 10], [[0.4, 0.09], [0.7, 0.13], [1.0, 0.08], 1, 10], [[0.0, 0.15], [0.25, 0.12], [0.55, 0.17], 1, 10], [[0.5, 0.19], [0.75, 0.23], [1.0, 0.2], 0.9, 10], [[0.05, 0.28], [0.3, 0.26], [0.6, 0.3], 0.7]], 12);
    grease(p, 8, [0, 0, 1, 0.5], 0.7);
    // one piece: the placket on down to the crotch, patch pockets behind
    p.at('hips'); drill();
    p.rect(0.496, HV(-0.085), 0.522, 1.02, { h: 148 }); p.line([[0.522, HV(-0.085)], [0.522, 1.02]], 2.2, { c: 'rgba(0,0,0,0.5)', h: 55 }); stitch(p, [[0.513, 1], [0.513, HV(-0.08)], [0.497, HV(-0.095)]]);
    seam(p, [[0, 0], [0, 1]]);
    for (const s of [1, -1]) { const u = s * 0.11, v0 = HV(-0.112), v1 = HV(-0.04); p.rect(u - 0.055, v0, u + 0.055, v1, { c: 'rgba(0,0,0,0.03)', h: 142 }); stitch(p, [[u - 0.052, v1], [u - 0.052, v0 + 0.01], [u + 0.052, v0 + 0.01], [u + 0.052, v1]]); p.line([[u - 0.055, v1], [u + 0.055, v1]], 2, { c: 'rgba(0,0,0,0.45)', h: 55 }); }
    grease(p, 12, [0.25, 0, 0.75, 1], 1);
    p.at('thigh'); drill(); seam(p, [[0.5, 1], [0.5, 0]], [0.012, 0], { both: true }); seam(p, [[0, 1], [0, 0]]); seam(p, [[1, 1], [1, 0]]);
    { const r0 = TH(0.08), r1 = TH(0.3); p.rect(0.53, r1, 0.6, r0, { c: 'rgba(0,0,0,0.04)', h: 142 }); stitch(p, [[0.53, r0], [0.53, r1], [0.6, r1], [0.6, r0]]); p.line([[0.53, r0], [0.6, r0]], 2, { c: 'rgba(0,0,0,0.45)', h: 55 }); }   // a rule pocket
    worn(0.75, 0.06, 40, 26); grease(p, 14, [0.55, 0.45, 0.95, 1.0], 1.2); grease(p, 10, [0.6, 0, 0.9, 0.2], 1);
    folds(p, [[[0.65, 0.95], [0.75, 0.9], [0.85, 0.93], 0.6], [[0.15, 0.12], [0.25, 0.1], [0.35, 0.13], 0.7], [[0.12, 0.06], [0.25, 0.04], [0.38, 0.07], 0.6]]);
    p.at('shin'); drill(); seam(p, [[0.5, 1], [0.5, 0]], [0.012, 0], { both: true }); seam(p, [[0, 1], [0, 0]]); seam(p, [[1, 1], [1, 0]]);
    worn(0.75, 0.95, 40, 22); grease(p, 10, [0, 0, 1, 0.35], 0.9); grease(p, 5, [0.6, 0.75, 0.9, 1], 1);
    folds(p, [[[0.15, 0.95], [0.3, 0.92], [0.45, 0.96], 0.6], [[0.55, 0.12], [0.72, 0.06], [0.92, 0.1], 0.9], [[0.1, 0.08], [0.3, 0.04], [0.5, 0.09], 0.8]]);
    // trims: 0 the collar, 1 metal (snaps), 2 the shop rag, 3 the pocket flaps
    p.at(CELL(0), false); drill(); for (const v of [0.08, 0.92]) stitch(p, [[0, v], [1, v]]);
    p.at(CELL(1), false); p.fill({ c: '#8e9195', h: 128, r: 0.35, m: 1 });
    p.at(CELL(2), false); p.fill({ c: '#a32a26', h: 128, r: 0.95, m: 0 }); weave(p, 'twill'); p.rect(0, 0.86, 1, 0.9, { c: '#7a1d1b', h: 120 }); p.rect(0, 0.1, 1, 0.13, { c: '#7a1d1b', h: 120 }); grease(p, 12, [0, 0, 1, 1], 0.7);
    p.at(CELL(3), false); drill(); stitch(p, [[0.06, 0.06], [0.94, 0.06], [0.94, 0.94], [0.06, 0.94], [0.06, 0.06]]); grease(p, 3, [0, 0, 1, 1], 0.4);
  },
  denim(p, K) {
    const { t, TV, F, FL, Bk, A, UV } = K, D = '#46618a', TEE = '#262628', TH = 'rgba(206,140,64,0.6)', CU = '#a3713e';
    const jean = () => denimCloth(p, D);
    const dseam = (pts, off = null, w = 12) => { fade(p, pts, w); seam(p, pts, off, { thread: TH, both: true }); };
    const gap = s => [[s * 0.092, t.hem - 0.01], [s * 0.08, -0.08], [s * 0.07, 0.1], [s * 0.064, 0.232]];
    const xAt = (e, y) => { for (let i = 0; i + 1 < e.length; i++) if (y <= e[i + 1][1]) return lerp(e[i][0], e[i + 1][0], clamp((y - e[i][1]) / (e[i + 1][1] - e[i][1]), 0, 1)); return e[e.length - 1][0]; };
    p.at('torso'); jean();
    const vb = TV(t.hem + t.band);
    // the black band tee between the open fronts, its neck, the print on it cracked and faded with washing
    p.poly(FL([...gap(-1), [-0.064, 0.25], [0.064, 0.25], ...gap(1).reverse()], 8), { c: TEE, h: 128, r: 0.95 });
    weave(p, 'jersey', F(-0.095, 0)[0], 0, F(0.095, 0)[0], 1);
    p.line(FL([[-0.064, 0.222], [0, 0.214], [0.064, 0.222]]), 7, { c: '#303032', h: 150 });
    p.raw((g, w, h) => {
      const [u, v] = F(0, 0.04), [sx, sy] = p.ppm(); g.save(); g.translate(1 + u * (w - 2), 1 + (1 - v) * (h - 2)); g.scale(sx, sy);
      g.strokeStyle = g.fillStyle = 'rgba(214,208,196,0.85)';
      g.lineWidth = 4.5; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.stroke();
      for (let k = 0; k < 16; k++) { const q = k / 16 * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(q) * 8, Math.sin(q) * 8); g.lineTo(Math.cos(q + 0.09) * 33, Math.sin(q + 0.09) * 33); g.lineTo(Math.cos(q - 0.09) * 33, Math.sin(q - 0.09) * 33); g.fill(); }
      g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); g.fillRect(-52, -60, 104, 8); g.fillRect(-52, 52, 104, 8);
      g.fillStyle = TEE; for (let i = 0; i < 700; i++) { const a = p.rnd() * 6.3, r = p.rnd() * 62; g.globalAlpha = 0.3 + p.rnd() * 0.6; g.fillRect(Math.cos(a) * r, Math.sin(a) * r, 0.6 + p.rnd() * 2.2, 0.5 + p.rnd() * 0.8); }
      g.restore();
    });
    p.blur(6, () => { for (const s of [-1, 1]) p.line(FL(gap(s), 8), 16, { c: 'rgba(0,0,0,0.38)' }); });
    // the fronts: their edges, double topstitched; buttonholes down the left, the buttons on the right are add-ons
    for (const s of [-1, 1]) {
      const e = gap(s), off = d => FL(e.map(([x, y]) => [x + s * d, y]), 8);
      p.line(FL(e, 8), 2.5, { c: 'rgba(0,0,0,0.6)', h: 50 }); fade(p, off(0.008), 10);
      stitch(p, off(0.007), TH); stitch(p, off(0.027), TH);
      if (s < 0) for (const y of [0.17, 0.105, 0.04, -0.025, -0.09, -0.155]) { const x = xAt(e, y); p.line([F(x - 0.009, y), F(x - 0.024, y)], 2.6, { c: 'rgba(0,0,0,0.65)', h: 60 }); }
      // the pointed yoke, the chest pocket under its flap, pleats on down to the waistband
      dseam([A(s * 1.3, 0.172), F(s * 0.105, 0.15), F(xAt(e, 0.168) + s * 0.004, 0.168)], [0, -0.008]);
      p.poly([F(s * 0.076, 0.075), F(s * 0.134, 0.075), F(s * 0.134, 0.128), F(s * 0.076, 0.128)], { c: 'rgba(0,0,0,0.03)', h: 140 });
      stitch(p, [F(s * 0.078, 0.128), F(s * 0.078, 0.077), F(s * 0.132, 0.077), F(s * 0.132, 0.128)], TH);
      p.blur(4, () => p.line([F(s * 0.074, 0.098), F(s * 0.136, 0.098)], 8, { c: 'rgba(0,0,0,0.3)' }));
      for (const x of [0.09, 0.122]) dseam([F(s * x, 0.075), F(s * (x + 0.002), t.hem + t.band)], [0.004, 0]);
      dseam([Bk(s * 0.09, 0.15), Bk(s * 0.088, t.hem + t.band)], [0.004, 0]);   // back panels
      const [bu, bv] = Bk(s * 0.12, t.hem + t.band / 2); p.dot(bu, bv, 4.5, { c: CU, h: 205, r: 0.4, m: 1 }); p.rect(bu - 0.02, bv - 0.025, bu + 0.02, bv + 0.025, { c: 'rgba(0,0,0,0.05)', h: 150 });   // waist tabs
    }
    dseam([Bk(-0.2, 0.17), Bk(0, 0.135), Bk(0.2, 0.17)], [0, -0.01]);   // back yoke
    for (const u of [0.25, 0.75]) dseam([[u, vb], [u, TV(0.12)]]);
    // the waistband
    p.rect(-0.02, 0, 1.02, vb, { c: '#41597f', h: 140 }); p.line([[0, vb], [1, vb]], 2, { c: 'rgba(0,0,0,0.5)', h: 60 }); fade(p, [[0, vb], [1, vb]], 8);
    stitch(p, [[0, vb - 0.012], [1, vb - 0.012]], TH); stitch(p, [[0, 0.012], [1, 0.012]], TH);
    folds(p, [[F(-0.16, -0.14), F(-0.11, -0.17), F(-0.06, -0.15), 0.5], [F(0.06, -0.15), F(0.11, -0.17), F(0.16, -0.14), 0.5], [Bk(-0.15, -0.12), Bk(0, -0.15), Bk(0.15, -0.12), 0.5], [F(-0.17, 0.09), F(-0.13, 0.02), F(-0.12, -0.05), 0.4], [F(0.17, 0.09), F(0.13, 0.02), F(0.12, -0.05), 0.4]], 16);
    p.at('upper'); jean(); dseam([[0, 1], [0, 0]], [0.012, 0]); seam(p, [[0, UV(-0.035)], [1, UV(-0.035)]], [0, -0.025], { thread: TH });
    folds(p, [[[0.55, 0.12], [0.72, 0.07], [0.9, 0.12], 0.7], [[0.1, 0.1], [0.25, 0.05], [0.4, 0.1], 0.5]]);
    // buttoned cuffs, the sleeve placket
    p.at('fore'); jean(); dseam([[0, 1], [0, 0.2]], [0.012, 0]);
    p.rect(-0.02, 0, 1.02, 0.2, { c: '#425d86', h: 140 }); p.line([[0, 0.2], [1, 0.2]], 2.2, { c: 'rgba(0,0,0,0.5)', h: 60 }); fade(p, [[0, 0.2], [1, 0.2]], 8); fade(p, [[0, 0.01], [1, 0.01]], 8);
    stitch(p, [[0, 0.03], [1, 0.03]], TH); stitch(p, [[0, 0.18], [1, 0.18]], TH);
    p.dot(0.62, 0.1, 5, { c: CU, h: 205, r: 0.4, m: 1 }); p.line([[0.38, 0.1], [0.44, 0.1]], 2.5, { c: 'rgba(0,0,0,0.6)', h: 60 }); p.line([[0.5, 0.2], [0.5, 0.42]], 2, { c: 'rgba(0,0,0,0.45)', h: 60 }); stitch(p, [[0.51, 0.2], [0.51, 0.42]], TH);
    folds(p, [[[0.55, 0.9], [0.75, 0.86], [0.95, 0.9], 0.8], [[0.6, 0.8], [0.76, 0.77], [0.92, 0.8], 0.6], [[0.05, 0.3], [0.25, 0.27], [0.45, 0.31], 0.5]], 12);
    // trims: 0 the collar, 1 a pocket flap, 2 copper buttons
    p.at(CELL(0), false); jean(); for (const v of [0.08, 0.9]) stitch(p, [[0, v], [1, v]], TH); fade(p, [[0, 0.5], [1, 0.5]], 10);
    flapCell(p, CELL(1), jean, { thread: TH });
    p.at(CELL(2), false); p.fill({ c: CU, h: 128, r: 0.38, m: 1 }); p.dot(0.5, 0.5, 30, { c: '#8a5c30', h: 160 });
  },
  puffer(p, K) {
    const { t, TV, F, UV, o } = K, P = '#222b38', PR = '#1b222d', GM = '#5a5d62';
    const shell = () => cloth(p, P, { weave: 'nylon', r: 0.36, blotch: 0.05 });
    // the down's puff between the stitch lines: a sheen across each baffle's middle, shadow at its seams, little
    // creases where the stitching pulls
    const baffles = vs => {
      for (let i = 0; i + 1 < vs.length; i++) {
        const a = vs[i], b = vs[i + 1];
        const puff = (g, w, h, k) => { const q = g.createLinearGradient(0, (1 - a) * h, 0, (1 - b) * h); q.addColorStop(0, `rgba(0,0,0,${0.3 * k})`); q.addColorStop(0.5, `rgba(255,255,255,${0.26 * k})`); q.addColorStop(1, `rgba(0,0,0,${0.3 * k})`); g.fillStyle = q; g.fillRect(0, (1 - b) * h, w, (b - a) * h); };
        p.raw((g, w, h) => puff(g, w, h, 0.3)); p.rawH((g, w, h) => puff(g, w, h, 1));
      }
      const crease = (g, w, h, k, sc) => { const R = rng(17 + vs.length * 31); g.lineCap = 'round'; g.lineWidth = 1.3 * sc; g.strokeStyle = `rgba(0,0,0,${k})`;
        for (const v of vs) for (let n = 0; n < w / (22 * sc); n++) { const x = R() * w, s = R() < 0.5 ? 1 : -1, y = (1 - v) * h, L = (5 + R() * 9) * sc; g.beginPath(); g.moveTo(x, y + s * sc); g.lineTo(x + (R() - 0.5) * L * 0.8, y + s * L); g.stroke(); } };
      p.raw((g, w, h) => crease(g, w, h, 0.16, 1)); p.rawH((g, w, h) => crease(g, w, h, 0.4, p.S));
      for (const v of vs) { p.line([[-0.02, v], [1.02, v]], 3, { c: 'rgba(0,0,0,0.55)', h: 25 }); stitch(p, [[0, v], [1, v]], 'rgba(255,255,255,0.07)', 0.8); }
    };
    p.at('torso'); shell();
    { const y0 = t.hem + t.band, vs = []; for (let y = y0; y < 0.2; y += t.quilt[1]) vs.push(TV(y)); vs.push(TV(0.215)); baffles(vs); }
    const vb = TV(t.hem + t.band); p.rect(-0.02, -0.02, 1.02, vb, { c: PR, h: 128, r: 0.5 }); weave(p, 'rib', 0, 0, 1, vb); stitch(p, [[0, vb - 0.01], [1, vb - 0.01]], 'rgba(255,255,255,0.08)');
    zipLine(p, [[0.5, 0], [0.5, 1.01]], { tc: PR, metal: GM }); p.line([[0.513, 0], [0.513, 1.01]], 2, { c: 'rgba(0,0,0,0.5)', h: 60 });
    for (const s of [1, -1]) { const a = F(s * 0.1, -0.085), b = F(s * 0.123, -0.19); p.line([a, b], 9, { c: 'rgba(0,0,0,0.4)', h: 70 }); zipLine(p, [a, b], { tape: 5, tc: PR, metal: GM }); }
    for (const u of [0.25, 0.75]) seam(p, [[u, vb], [u, TV(0.2)]]);
    p.at('upper'); shell(); baffles([0, 1, 2, 3, 4, 5].map(k => UV(k / o.upper.quilt[1] * 0.3))); seam(p, [[0, 1], [0, 0]]);
    p.at('fore'); shell(); { const n = o.fore.quilt[1], vs = []; for (let k = 0; k <= n; k++) vs.push(0.2 + 0.8 * k / n); baffles(vs); }
    ribBand(p, PR, 0, 0.2, { r: 0.5 }); seam(p, [[0, 1], [0, 0.2]]);
    // trims: 0 the stand collar (quilted, zipped at the front), 1 gunmetal
    p.at(CELL(0), false); shell(); for (const v of [0.62, 0.84]) { p.line([[0, v], [1, v]], 2.5, { c: 'rgba(0,0,0,0.5)', h: 40 }); stitch(p, [[0, v], [1, v]], 'rgba(255,255,255,0.07)', 0.8); }
    zipLine(p, [[0.5, 0], [0.5, 1]], { tc: PR, metal: GM });
    p.at(CELL(1), false); p.fill({ c: GM, h: 128, r: 0.35, m: 1 });
  },
  flannel(p, K) {
    const { t, TV, F, FL, Bk, A, UV } = K, RED = '#84261f', TEE = '#8a8c90', BT = '#2d2420';
    const bands = [['#151515', 0, 24, 0.6], ['#151515', 36, 3, 0.45], ['#20402c', 45, 5, 0.42], ['#e0d2a8', 53, 1.5, 0.3]];
    const check = (o = {}) => plaid(p, RED, bands, 64, o);
    const gap = s => [[s * 0.11, t.hem - 0.01], [s * 0.095, -0.08], [s * 0.078, 0.1], [s * 0.066, 0.232]];
    const xAt = (e, y) => { for (let i = 0; i + 1 < e.length; i++) if (y <= e[i + 1][1]) return lerp(e[i][0], e[i + 1][0], clamp((y - e[i][1]) / (e[i + 1][1] - e[i][1]), 0, 1)); return e[e.length - 1][0]; };
    p.at('torso'); check();
    // the grey tee between the open fronts
    p.poly(FL([...gap(-1), [-0.066, 0.25], [0.066, 0.25], ...gap(1).reverse()], 8), { c: TEE, h: 128, r: 0.95 });
    p.raw((g, w, h) => { const x0 = F(-0.115, 0)[0] * w, x1 = F(0.115, 0)[0] * w; for (let i = 0; i < (x1 - x0) * h / 50; i++) { g.fillStyle = `rgba(${p.rnd() < 0.5 ? '255,255,255' : '0,0,0'},0.07)`; g.fillRect(x0 + p.rnd() * (x1 - x0), p.rnd() * h, 1, 1.5); } });
    weave(p, 'jersey', F(-0.115, 0)[0], 0, F(0.115, 0)[0], 1);
    p.line(FL([[-0.066, 0.222], [0, 0.214], [0.066, 0.222]]), 7, { c: '#7d7f83', h: 150 });
    p.blur(6, () => { for (const s of [-1, 1]) p.line(FL(gap(s), 8), 16, { c: 'rgba(0,0,0,0.35)' }); });
    for (const s of [-1, 1]) {
      const e = gap(s), off = d => FL(e.map(([x, y]) => [x + s * d, y]), 8);
      p.line(FL(e, 8), 2.4, { c: 'rgba(0,0,0,0.55)', h: 55 });
      // the left front's placket with its buttonholes; the right front's buttons are add-ons
      if (s < 0) { stitch(p, off(0.005)); stitch(p, off(0.031)); for (const y of [0.2, 0.12, 0.04, -0.04, -0.12, -0.2]) { const x = xAt(e, y); p.line([F(x - 0.017, y + 0.007), F(x - 0.017, y - 0.007)], 2.4, { c: 'rgba(0,0,0,0.6)', h: 60 }); } }
      else stitch(p, off(0.006));
      // chest pockets under pointed flaps
      p.poly([F(s * 0.09, 0.03), F(s * 0.15, 0.03), F(s * 0.15, 0.115), F(s * 0.09, 0.115)], { c: 'rgba(0,0,0,0.04)', h: 140 });
      stitch(p, [F(s * 0.092, 0.115), F(s * 0.092, 0.032), F(s * 0.148, 0.032), F(s * 0.148, 0.115)]);
      p.blur(4, () => p.line([F(s * 0.088, 0.088), F(s * 0.152, 0.088)], 8, { c: 'rgba(0,0,0,0.3)' }));
    }
    seam(p, [Bk(-0.2, 0.165), Bk(0, 0.165), Bk(0.2, 0.165)], [0, -0.01]); p.line([Bk(0.012, 0.165), Bk(0.012, 0.12)], 2, { c: 'rgba(0,0,0,0.4)', h: 60 }); p.line([Bk(-0.012, 0.165), Bk(-0.012, 0.12)], 2, { c: 'rgba(0,0,0,0.4)', h: 60 });   // the yoke, a box pleat
    for (const u of [0.25, 0.75]) seam(p, [[u, 0], [u, TV(0.15)]], [0.006, 0]);
    stitch(p, [[0, 0.025], [1, 0.025]]);
    folds(p, [[F(-0.16, -0.2), F(-0.12, -0.23), F(-0.09, -0.21), 0.7], [F(0.09, -0.21), F(0.12, -0.23), F(0.16, -0.2), 0.7], [Bk(-0.14, -0.2), Bk(0, -0.23), Bk(0.14, -0.2), 0.7], [F(-0.16, 0.1), F(-0.13, 0.0), F(-0.12, -0.08), 0.6], [F(0.16, 0.1), F(0.13, 0.0), F(0.12, -0.08), 0.6], [Bk(-0.12, 0.1), Bk(-0.08, 0.0), Bk(-0.1, -0.1), 0.4]], 18);
    p.at('upper'); check(); seam(p, [[0, 1], [0, 0]], [0.015, 0]); seam(p, [[0, UV(-0.035)], [1, UV(-0.035)]]);
    folds(p, [[[0.6, 0.12], [0.75, 0.07], [0.9, 0.12], 0.8], [[0.1, 0.1], [0.25, 0.05], [0.4, 0.1], 0.6], [[0.55, 0.3], [0.7, 0.25], [0.88, 0.3], 0.5]]);
    p.at('fore'); check(); seam(p, [[0, 1], [0, 0.2]], [0.015, 0]);
    p.line([[0, 0.2], [1, 0.2]], 2.2, { c: 'rgba(0,0,0,0.5)', h: 60 }); stitch(p, [[0, 0.03], [1, 0.03]]); stitch(p, [[0, 0.18], [1, 0.18]]);
    p.dot(0.62, 0.1, 4.5, { c: BT, h: 205, r: 0.35 }); p.line([[0.38, 0.1], [0.44, 0.1]], 2.4, { c: 'rgba(0,0,0,0.6)', h: 60 }); p.line([[0.5, 0.2], [0.5, 0.42]], 2, { c: 'rgba(0,0,0,0.45)', h: 60 });
    folds(p, [[[0.05, 0.3], [0.25, 0.26], [0.45, 0.31], 0.8], [[0.55, 0.28], [0.75, 0.32], [0.95, 0.27], 0.8], [[0.1, 0.4], [0.3, 0.36], [0.5, 0.41], 0.5], [[0.55, 0.9], [0.75, 0.86], [0.95, 0.9], 0.6]], 14);
    // heavy work jeans: slubbed, faded at the creases and the knees
    trousers(p, K, '#3c4d6c', { weave: 'twill', r: 0.9, loops: true, fly: true, backPockets: true, double: true });
    for (const reg of ['hips', 'thigh', 'shin']) { p.at(reg); slub(p); }
    p.at('hips'); for (const s of [1, -1]) for (const k of [0, 1, 2]) fade(p, [[0.5 + s * (0.06 + k * 0.025), 0.32 - k * 0.04], [0.5 + s * (0.11 + k * 0.03), 0.22 - k * 0.04]], 6, 0.18);
    p.at('thigh'); fade(p, [[0.62, 0.06], [0.75, 0.04], [0.88, 0.06]], 40, 0.14); fade(p, [[0.6, 0.8], [0.75, 0.75], [0.9, 0.8]], 30, 0.1);
    p.at('shin'); fade(p, [[0.62, 0.95], [0.75, 0.97], [0.88, 0.95]], 34, 0.14);
    // trims: 0 the collar, 1 a pocket flap, 2 horn buttons, 3 the tee's rib (neck)
    p.at(CELL(0), false); check({ ppm: [0.32, 2.1] }); for (const v of [0.08, 0.9]) stitch(p, [[0, v], [1, v]]);
    flapCell(p, CELL(1), () => check({ ppm: [0.55, 1.6] }), { button: BT });
    p.at(CELL(2), false); p.fill({ c: BT, h: 128, r: 0.35, m: 0 }); for (const [u, v] of [[0.43, 0.43], [0.57, 0.43], [0.43, 0.57], [0.57, 0.57]]) p.dot(u, v, 5, { c: '#0e0b09', h: 60 });
    p.at(CELL(3), false); p.fill({ c: '#7d7f83', h: 128, r: 0.95, m: 0 }); weave(p, 'rib');
  },
  prison(p, K) {
    const { t, TV, F, Bk, UV, HV } = K, O = '#c45a20';
    const cot = () => { cloth(p, O, { weave: 'twill', r: 0.92, blotch: 0.1 }); p.raw((g, w, h) => {
      for (let i = 0; i < w * h / 3000; i++) { const x = p.rnd() * w, y = p.rnd() * h, r = 10 + p.rnd() * 50, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(235,200,170,0.08)'); q.addColorStop(1, 'rgba(235,200,170,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
      for (let i = 0; i < w * h / 160; i++) { g.fillStyle = 'rgba(255,225,200,0.1)'; g.fillRect(p.rnd() * w, p.rnd() * h, 1.5, 1.5); }   // pilling
    }); };
    const TS = 'rgba(255,236,215,0.22)';
    p.at('torso'); cot();
    // the snap front, collar to crotch (the snaps are add-ons)
    p.rect(0.484, -0.02, 0.516, 1.02, { h: 148 }); p.line([[0.516, -0.02], [0.516, 1.02]], 2, { c: 'rgba(0,0,0,0.45)', h: 55 }); stitch(p, [[0.508, 0], [0.508, 1]], TS); stitch(p, [[0.488, 0], [0.488, 1]], TS);
    // a chest pocket, the number stencilled over the right chest, the jail's name across the back
    p.poly([F(-0.148, -0.005), F(-0.064, -0.005), F(-0.064, 0.095), F(-0.148, 0.095)], { c: 'rgba(0,0,0,0.03)', h: 142 });
    p.line([F(-0.148, 0.095), F(-0.064, 0.095)], 2, { c: 'rgba(0,0,0,0.4)', h: 60 }); stitch(p, [F(-0.145, 0.095), F(-0.145, -0.002), F(-0.067, -0.002), F(-0.067, 0.095)], TS); stitch(p, [F(-0.145, 0.083), F(-0.067, 0.083)], TS);
    { const [u, v] = F(0.1, 0.075); stencil(p, '40318', u, v, 20, { alpha: 0.8 }); }
    stencil(p, 'COUNTY JAIL', 1, TV(0.095), 40, { wrap: true, alpha: 0.85, wide: 0.92 });
    for (const u of [0.25, 0.75]) seam(p, [[u, 0], [u, TV(0.15)]], [0.008, 0], { thread: TS });
    seam(p, [Bk(-0.2, 0.17), Bk(0, 0.17), Bk(0.2, 0.17)], [0, -0.012], { thread: TS });
    folds(p, [[F(-0.15, -0.22), F(-0.08, -0.245), F(0, -0.225), 0.8], [F(0.0, -0.225), F(0.08, -0.245), F(0.15, -0.22), 0.8], [Bk(-0.12, -0.22), Bk(0, -0.245), Bk(0.12, -0.22), 0.7], [F(-0.15, 0.1), F(-0.11, 0.0), F(-0.09, -0.1), 0.5], [F(0.15, 0.1), F(0.11, 0.0), F(0.09, -0.1), 0.5]], 20);
    p.at('upper'); cot(); seam(p, [[0, 1], [0, 0]], [0.015, 0], { thread: TS }); seam(p, [[0, UV(-0.035)], [1, UV(-0.035)]], [0, -0.03], { thread: TS });
    folds(p, [[[0.6, 0.12], [0.75, 0.07], [0.9, 0.12], 0.8], [[0.1, 0.1], [0.25, 0.05], [0.4, 0.1], 0.6]]);
    p.at('fore'); cot(); seam(p, [[0, 1], [0, 0]], [0.015, 0], { thread: TS }); stitch(p, [[0, 0.12], [1, 0.12]], TS); p.line([[0, 0.02], [1, 0.02]], 3, { c: 'rgba(0,0,0,0.2)', h: 150 });
    folds(p, [[[0.05, 0.28], [0.25, 0.24], [0.45, 0.29], 0.7], [[0.55, 0.26], [0.75, 0.3], [0.95, 0.25], 0.7], [[0.2, 0.8], [0.45, 0.75], [0.7, 0.8], 0.5]], 14);
    p.at('hips'); cot();
    p.rect(0.484, HV(-0.09), 0.516, 1.02, { h: 148 }); p.line([[0.516, HV(-0.09)], [0.516, 1.02]], 2, { c: 'rgba(0,0,0,0.45)', h: 55 }); stitch(p, [[0.508, 1], [0.508, HV(-0.09)]], TS); stitch(p, [[0.488, 1], [0.488, HV(-0.09)]], TS);
    seam(p, [[0, 0], [0, 1]], null, { thread: TS }); for (const s of [1, -1]) p.line([[0.5 + s * 0.24, HV(0.06)], [0.5 + s * 0.25, HV(-0.04)]], 2.5, { c: 'rgba(0,0,0,0.5)', h: 45 });
    folds(p, [[[0.38, 0.3], [0.45, 0.2], [0.48, 0.05], 0.6], [[0.62, 0.3], [0.55, 0.2], [0.52, 0.05], 0.6]]);
    for (const reg of ['thigh', 'shin']) { p.at(reg); cot(); seam(p, [[0.5, 1], [0.5, 0]], [0.012, 0], { thread: TS }); seam(p, [[0, 1], [0, 0]]); seam(p, [[1, 1], [1, 0]]); }
    p.at('thigh'); folds(p, [[[0.65, 0.95], [0.75, 0.9], [0.85, 0.93], 0.7], [[0.15, 0.12], [0.25, 0.1], [0.35, 0.13], 0.8], [[0.6, 0.5], [0.75, 0.45], [0.9, 0.5], 0.5]]);
    p.at('shin'); stitch(p, [[0, 0.03], [1, 0.03]], TS); folds(p, [[[0.15, 0.95], [0.3, 0.92], [0.45, 0.96], 0.6], [[0.55, 0.12], [0.72, 0.06], [0.92, 0.1], 0.8], [[0.1, 0.08], [0.3, 0.04], [0.5, 0.09], 0.8]]);
    // trims: 0 the collar, 1 snaps
    p.at(CELL(0), false); cot(); for (const v of [0.08, 0.92]) stitch(p, [[0, v], [1, v]], TS);
    p.at(CELL(1), false); p.fill({ c: '#8d8f92', h: 128, r: 0.4, m: 1 });
  },
  security(p, K) {
    const { t, TV, F, Bk, UV } = K, SB = '#a9bdd2', NV = '#1c2232', GD = '#c9a54a', TS = 'rgba(0,0,0,0.13)';
    const poplin = () => cloth(p, SB, { weave: 'twill', r: 0.82, blotch: 0.035 });
    p.at('torso'); poplin();
    // the front placket and its buttons
    p.rect(0.488, -0.02, 0.512, 1.02, { h: 146 }); stitch(p, [[0.49, 0], [0.49, 1]], TS); stitch(p, [[0.51, 0], [0.51, 1]], TS);
    for (const y of [0.165, 0.095, 0.025, -0.045, -0.115, -0.185]) { p.dot(0.5, TV(y), 3, { c: '#e8e6df', h: 205, r: 0.3 }); p.dot(0.5, TV(y), 0.9, { c: 'rgba(0,0,0,0.4)', h: 90 }); }
    // chest pockets with a box pleat down each (their flaps are add-ons)
    for (const s of [-1, 1]) {
      const x0 = s * 0.052, x1 = s * 0.138, xm = (x0 + x1) / 2;
      p.poly([F(x0, 0.0), F(x1, 0.0), F(x1, 0.118), F(x0, 0.118)], { c: 'rgba(0,0,0,0.035)', h: 142 });
      stitch(p, [F(x0 + s * 0.003, 0.118), F(x0 + s * 0.003, 0.003), F(x1 - s * 0.003, 0.003), F(x1 - s * 0.003, 0.118)], TS);
      for (const d of [-0.008, 0.008]) p.line([F(xm + d, 0.002), F(xm + d, 0.1)], 1.5, { c: 'rgba(0,0,0,0.22)', h: 95 });
      p.blur(4, () => p.line([F(x0, 0.094), F(x1, 0.094)], 8, { c: 'rgba(0,0,0,0.2)' }));
    }
    seam(p, [Bk(-0.2, 0.165), Bk(0, 0.165), Bk(0.2, 0.165)], [0, -0.01], { thread: TS }); for (const d of [-0.012, 0.012]) p.line([Bk(d, 0.165), Bk(d, 0.12)], 1.8, { c: 'rgba(0,0,0,0.3)', h: 80 });
    for (const u of [0.25, 0.75]) seam(p, [[u, 0], [u, TV(0.15)]], [0.006, 0], { thread: TS });
    stitch(p, [[0, 0.025], [1, 0.025]], TS);
    folds(p, [[F(-0.15, -0.21), F(-0.1, -0.23), F(-0.04, -0.215), 0.4], [F(0.04, -0.215), F(0.1, -0.23), F(0.15, -0.21), 0.4], [Bk(-0.12, -0.21), Bk(0, -0.23), Bk(0.12, -0.21), 0.4]], 14);
    // the sleeves: a sewn shield on each shoulder, pressed creases, buttoned cuffs
    p.at('upper'); poplin(); seam(p, [[0, 1], [0, 0]], [0.015, 0], { thread: TS }); seam(p, [[0, UV(-0.035)], [1, UV(-0.035)]], [0, -0.03], { thread: TS });
    emblem(p, 0.5, UV(0.085), 76, 92, NV, GD);
    p.line([[0.75, UV(0.0)], [0.75, 0]], 1.6, { c: 'rgba(255,255,255,0.08)', h: 180 });
    folds(p, [[[0.6, 0.12], [0.75, 0.08], [0.9, 0.12], 0.5], [[0.1, 0.1], [0.25, 0.05], [0.4, 0.1], 0.4]]);
    p.at('fore'); poplin(); seam(p, [[0, 1], [0, 0.2]], [0.015, 0], { thread: TS });
    p.rect(-0.02, 0, 1.02, 0.2, { h: 140 }); p.line([[0, 0.2], [1, 0.2]], 2, { c: 'rgba(0,0,0,0.35)', h: 60 }); stitch(p, [[0, 0.03], [1, 0.03]], TS); stitch(p, [[0, 0.18], [1, 0.18]], TS);
    p.dot(0.62, 0.1, 4, { c: '#e8e6df', h: 205, r: 0.3 }); p.line([[0.38, 0.1], [0.44, 0.1]], 2, { c: 'rgba(0,0,0,0.4)', h: 60 }); p.line([[0.5, 0.2], [0.5, 0.4]], 1.8, { c: 'rgba(0,0,0,0.3)', h: 70 });
    p.line([[0.75, 1], [0.75, 0.2]], 1.6, { c: 'rgba(255,255,255,0.08)', h: 180 });
    folds(p, [[[0.05, 0.28], [0.25, 0.24], [0.45, 0.29], 0.5], [[0.55, 0.26], [0.75, 0.3], [0.95, 0.25], 0.5]], 12);
    // navy uniform trousers: pressed creases, a black braid down each side
    trousers(p, K, NV, { weave: 'twill', r: 0.8, loops: true, fly: true, backPockets: true });
    for (const reg of ['thigh', 'shin']) { p.at(reg); p.line([[0.75, 1], [0.75, 0]], 2, { c: 'rgba(255,255,255,0.05)', h: 185 }); p.rect(0.488, -0.02, 0.512, 1.02, { c: '#0c0e14', h: 150, r: 0.45 }); }
    // trims: 0 the collar, 1 a pocket flap, 2 epaulettes, 3 the badge, 4 the name bar, 5 black (duty belt, tie), 6 chrome, 7 the radio
    p.at(CELL(0), false); poplin(); stitch(p, [[0, 0.1], [1, 0.1]], TS); stitch(p, [[0, 0.9], [1, 0.9]], TS);
    flapCell(p, CELL(1), poplin, { thread: TS, button: '#e8e6df' });
    p.at(CELL(2), false); cloth(p, NV, { weave: 'twill', r: 0.7 }); p.rect(0, 0.7, 1, 0.8, { c: '#b9bdc2', h: 178, r: 0.3, m: 1 }); stitch(p, [[0.1, 0], [0.1, 1]], 'rgba(255,255,255,0.12)'); stitch(p, [[0.9, 0], [0.9, 1]], 'rgba(255,255,255,0.12)');
    p.at(CELL(3), false); p.fill({ c: '#c4c6c9', h: 140, r: 0.28, m: 1 });
    { const ring = []; for (let i = 0; i <= 32; i++) { const q = i / 32 * Math.PI * 2; ring.push([0.5 + Math.cos(q) * 0.27, 0.5 + Math.sin(q) * 0.24]); } p.line(ring, 3, { c: 'rgba(0,0,0,0.35)', h: 80 }); }
    p.poly(starPts().map(([x, y]) => [0.5 + x * 0.2, 0.5 + y * 0.18]), { c: '#d6bf72', h: 205, r: 0.3, m: 1 });
    p.line(SHIELD.map(([x, y]) => [0.5 + x * 0.95, 0.5 + y / 1.1 * 0.95]).concat([[0.5 - 0.95 / 2, 0.5 + 0.5 / 1.1 * 0.95]]), 5, { c: 'rgba(0,0,0,0.25)', h: 90 });
    p.at(CELL(4), false); p.fill({ c: '#121316', h: 128, r: 0.35, m: 0 });
    p.raw((g, w, h) => { g.save(); g.translate(w / 2, h / 2 + 3); g.scale(0.229, 1); g.fillStyle = '#e8e8e4'; g.font = 'bold 76px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SECURITY', 0, 0); g.restore(); });
    p.at(CELL(5), false); p.fill({ c: '#121214', h: 128, r: 0.4, m: 0 }); stitch(p, [[0, 0.12], [1, 0.12]], 'rgba(255,255,255,0.1)'); stitch(p, [[0, 0.88], [1, 0.88]], 'rgba(255,255,255,0.1)');
    p.at(CELL(6), false); p.fill({ c: '#c2c4c7', h: 128, r: 0.25, m: 1 });
    p.at(CELL(7), false); p.fill({ c: '#1c1d1f', h: 128, r: 0.55, m: 0 }); p.rect(0.2, 0.72, 0.8, 0.86, { c: '#3a4a3c', h: 110, r: 0.2 });
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) p.dot(0.3 + i * 0.1, 0.25 + j * 0.1, 2.2, { c: '#050505', h: 60 });
  },
  trench(p, K) {
    const { t, TV, F, FL, Bk, A, UV } = K, KH = '#a68d60', KD = '#8f784f', KN = '#2b2b2e', TS = 'rgba(70,50,25,0.4)';
    const gab = (weave = 'twill') => { cloth(p, KH, { weave, r: 0.8, blotch: 0.045 }); p.raw((g, w, h) => { g.strokeStyle = 'rgba(0,0,0,0.045)'; g.lineWidth = 1; for (let x = -h; x < w; x += 2.4) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h * 0.45, 0); g.stroke(); } }); };
    p.at('torso'); gab();
    // the dark knit in the neck, between the lapels (they're add-ons that wear this same picture, edges and all)
    p.poly(FL([[0, 0.075], [-0.05, 0.214], [-0.05, 0.25], [0.05, 0.25], [0.05, 0.214], [0, 0.075]]), { c: KN, h: 128, r: 0.95 }); weave(p, 'rib', F(-0.05, 0.2)[0], TV(0.075), F(0.05, 0.2)[0], 1);
    p.blur(6, () => { for (const s of [-1, 1]) p.line(FL([[s * 0.004, 0.08], [s * 0.05, 0.214]]), 14, { c: 'rgba(0,0,0,0.32)' }); });
    for (const s of [-1, 1]) {
      const outer = FL([[s * 0.006, 0.075], [s * 0.12, 0.13], [s * 0.155, 0.172], [s * 0.118, 0.182], [s * 0.1, 0.214]]);
      p.line(outer, 3, { c: 'rgba(0,0,0,0.55)', h: 55 }); stitch(p, outer.map(([u, v]) => [u - s * 0.008, v]), TS);
      p.line([F(s * 0.155, 0.172), F(s * 0.13, 0.176)], 2.5, { c: 'rgba(0,0,0,0.5)', h: 60 });
      p.line(FL([[s * 0.004, 0.075], [s * 0.05, 0.214]]), 5, { c: 'rgba(255,255,255,0.05)', h: 165 });
    }
    // double-breasted: the left front laps over to the right, its edge down to the belt
    const edge = FL([[0.006, 0.075], [0.06, 0.062], [0.078, 0.0], [0.08, t.hem]], 8);
    p.blur(4, () => p.line(edge.map(([u, v]) => [u + 0.005, v]), 7, { c: 'rgba(0,0,0,0.3)' })); p.line(edge, 3, { c: 'rgba(0,0,0,0.55)', h: 50 }); stitch(p, edge.map(([u, v]) => [u - 0.008, v]), TS);
    // shadows under the gun flap and the storm shield (add-ons)
    p.blur(5, () => { p.line([F(0.09, 0.084), A(1.32, 0.084)], 9, { c: 'rgba(0,0,0,0.3)' }); const sh = []; for (let i = 0; i <= 24; i++) sh.push(A(Math.PI + (i / 24 - 0.5) * 2.7, 0.046)); p.line(sh, 9, { c: 'rgba(0,0,0,0.3)' }); });
    // raglan sleeve seams, side seams, the centre back seam
    for (const s of [1, -1]) for (const back of [0, 1]) seam(p, [[0.5 + s * (back ? 0.37 : 0.13), 1], [0.5 + s * (back ? 0.33 : 0.17), TV(0.17)], [0.5 + s * 0.25, TV(0.08)]], [s * 0.008, 0], { thread: TS });
    for (const u of [0.25, 0.75]) seam(p, [[u, 0], [u, TV(0.08)]], null, { thread: TS });
    seam(p, [Bk(0, t.hem), Bk(0, 0.046)], null, { thread: TS });
    // gathered in by the belt
    folds(p, [[F(-0.14, -0.08), F(-0.11, -0.11), F(-0.1, -0.135), 0.6], [F(0.14, -0.08), F(0.11, -0.11), F(0.1, -0.135), 0.6], [Bk(-0.12, -0.07), Bk(-0.1, -0.1), Bk(-0.08, -0.135), 0.6], [Bk(0.12, -0.07), Bk(0.1, -0.1), Bk(0.08, -0.135), 0.6], [F(-0.16, 0.05), F(-0.14, -0.02), F(-0.13, -0.08), 0.4], [F(0.16, 0.05), F(0.14, -0.02), F(0.13, -0.08), 0.4]], 16);
    p.at('upper'); gab(); seam(p, [[0, 1], [0, 0]], [0.015, 0], { thread: TS });
    folds(p, [[[0.6, 0.12], [0.75, 0.08], [0.9, 0.12], 0.6], [[0.1, 0.1], [0.25, 0.05], [0.4, 0.1], 0.5]]);
    // the sleeve's strap round the wrist, buckled
    p.at('fore'); gab(); seam(p, [[0, 1], [0, 0]], [0.015, 0], { thread: TS });
    p.rect(-0.02, 0.3, 1.02, 0.39, { c: KD, h: 178 }); p.line([[0, 0.3], [1, 0.3]], 2, { c: 'rgba(0,0,0,0.45)', h: 60 }); p.line([[0, 0.39], [1, 0.39]], 2, { c: 'rgba(0,0,0,0.45)', h: 60 }); stitch(p, [[0, 0.315], [1, 0.315]], TS); stitch(p, [[0, 0.375], [1, 0.375]], TS);
    p.rect(0.47, 0.29, 0.53, 0.4, { c: '#5e5a54', h: 205, r: 0.35, m: 1 }); p.rect(0.485, 0.305, 0.515, 0.385, { c: KD, h: 150 });
    stitch(p, [[0, 0.03], [1, 0.03]], TS);
    folds(p, [[[0.05, 0.46], [0.25, 0.43], [0.45, 0.47], 0.7], [[0.55, 0.45], [0.75, 0.49], [0.95, 0.44], 0.7], [[0.55, 0.9], [0.75, 0.86], [0.95, 0.9], 0.5]], 14);
    trousers(p, K, '#2c2d31', { weave: 'wool', r: 0.82, loops: true, fly: true, backPockets: true, loopC: 'rgba(0,0,0,0.15)' });
    // trims: 0 the collar, epaulettes and storm flaps, 1 the roll neck, horn | steel in 2, 3 the belt, 4-7 the coat's skirt
    p.at(CELL(0), false); gab('wool'); stitch(p, [[0, 0.09], [1, 0.09]], TS); stitch(p, [[0, 0.91], [1, 0.91]], TS); p.line([[0, 0.02], [1, 0.02]], 3, { c: 'rgba(0,0,0,0.3)', h: 80 });
    p.at(CELL(1), false); p.fill({ c: KN, h: 128, r: 0.95, m: 0 }); weave(p, 'rib');
    p.at([256, 896, 64, 128], false); p.fill({ c: '#2a1f18', h: 128, r: 0.3, m: 0 }); p.dot(0.5, 0.5, 14, { c: 'rgba(0,0,0,0.3)', h: 90 }); for (const [u, v] of [[0.38, 0.45], [0.62, 0.45], [0.38, 0.55], [0.62, 0.55]]) p.dot(u, v, 3, { c: '#0b0806', h: 50 });
    p.at([320, 896, 64, 128], false); p.fill({ c: '#6d6a66', h: 128, r: 0.35, m: 1 });
    p.at(CELL(3), false); gab('wool'); stitch(p, [[0, 0.16], [1, 0.16]], TS); stitch(p, [[0, 0.84], [1, 0.84]], TS);
    p.at(CELL(4, 4), false); gab('wool');
    p.line([[0, 0.014], [1, 0.014]], 3, { c: 'rgba(0,0,0,0.3)', h: 80 }); stitch(p, [[0, 0.05], [1, 0.05]], TS);
    for (const u of [0.012, 0.988]) { p.line([[u, 0], [u, 1]], 3, { c: 'rgba(0,0,0,0.3)', h: 80 }); stitch(p, [[u + (u < 0.5 ? 0.012 : -0.012), 0], [u + (u < 0.5 ? 0.012 : -0.012), 1]], TS); }
    p.line([[0.5, -0.02], [0.5, 0.5]], 3, { c: 'rgba(0,0,0,0.5)', h: 45 }); stitch(p, [[0.508, 0.05], [0.508, 0.5], [0.492, 0.52]], TS);   // the back vent
    for (const u of [0.248, 0.751]) { p.line([[u - 0.012, 0.86], [u + 0.012, 0.64]], 4, { c: 'rgba(0,0,0,0.55)', h: 45 }); stitch(p, [[u - 0.018, 0.86], [u + 0.006, 0.64]], TS); }   // slant pockets
    folds(p, [[[0.15, 1.0], [0.16, 0.5], [0.14, 0.0], 0.4, 18], [[0.35, 1.0], [0.36, 0.5], [0.34, 0.0], 0.4, 18], [[0.65, 1.0], [0.64, 0.5], [0.66, 0.0], 0.4, 18], [[0.85, 1.0], [0.84, 0.5], [0.86, 0.0], 0.4, 18]], 14);
  },
};

// ---------------------------------------------------------------- the add-ons (collars, hoods, lapels, vests, pouches)
// each returns { torso: [geometries in the torso frame], hips: [...in the hips frame], skirt: geometry }
const C = (g, r) => toAtlas(g, r);
const onTorso = (t, a, y, more = 0) => garmentPt(t, y, a, new V3(), more);
const nrmTorso = (t, a, y) => garmentN(t, y, a, new V3());
// a curve lying on the torso through (a, y) points, lifted off it
function torsoPath(t, pts, lift, n = 24) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([a, y]) => new V3(a, y, 0))), out = [], nr = [];
  for (let i = 0; i <= n; i++) { const q = curve.getPoint(i / n); const nn = nrmTorso(t, q.x, q.y); out.push(onTorso(t, q.x, q.y).addScaledVector(nn, lift)); nr.push(nn); }
  return [out, nr];
}
// a flap / lapel / tie over the torso between two edges, each a list of front points (x, y) from bottom to top
function torsoFlap(t, inner, outer, thick, roll = 0, nu = 8, nv = 16, uvOf = null, base = 0.0012) {
  const at = (pts, v) => { const f = v * (pts.length - 1), i = Math.min(pts.length - 2, f | 0), k = f - i; return [lerp(pts[i][0], pts[i + 1][0], k), lerp(pts[i][1], pts[i + 1][1], k)]; };
  return torsoPatch(t, nu, nv, (u, v) => { const a = at(inner, v), b = at(outer, v), x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u); return [angleAt(x, y), y]; },
    (u, v) => base + thick * pillow(u, v, 0.15, 0.06) + roll * (1 - u) ** 2 * sstep(0, 0.3, v), uvOf);
}
const tUV = (t, r) => (a, y) => atlasUV(r, torsoU(a), (y - t.hem) / (TORSO_TOP - t.hem));
// a point collar (shirts): a band standing round the neck and a leaf folded down over it, open at the front
function pointCollar(t, h, drop, spread, gap = 0.13) {
  return collarGeo(t, a => {
    const f = Math.abs(a), pt = sstep(gap, gap + 0.03, f), tip = Math.exp(-(((f - gap - 0.09) / 0.12) ** 2)) * pt;
    const d = (drop + 0.02 * tip) * pt, sp = (0.006 + spread * tip) * pt;
    return [[0.0, -0.008], [0.001, h * 0.5], [0.0, h], [0.002, h + 0.003], [0.002 + (0.004 + sp * 0.3) * pt, h - d * 0.3], [0.002 + (0.006 + sp) * pt, h - d]];
  }, 96);
}
function zipPull(t, a, y, lift = 0.004, tilt = 0) { return torsoBox(t, a, y - 0.012, 0.008, 0.02, 0.0025, lift, { tilt, round: 0.3 }); }
function snap(t, a, y, lift) { const g = new THREE.CylinderGeometry(0.0055, 0.006, 0.003, 14).rotateX(Math.PI / 2); const p = onTorso(t, a, y), n = nrmTorso(t, a, y); g.lookAt(n); g.translate(p.x + n.x * lift, p.y + n.y * lift, p.z + n.z * lift); return g; }
const OADD = {
  hoodie(K) {
    const t = K.o.torso, out = [], cz = torsoRing(TORSO_TOP)[3];
    // the hood, down: a soft roll round the neck, heaped at the back and lying down the shoulder blades
    const ring = [], nr = [];
    for (let i = 0; i < 48; i++) { const a = (i / 48 - 0.5) * Math.PI * 2, p = onTorso(t, a, 0.222), R = new V3(p.x, 0, p.z - cz).normalize(), back = (1 - Math.cos(a)) / 2; ring.push(p.addScaledVector(R, 0.004 + 0.01 * back).setY(p.y + 0.004 + 0.008 * back)); nr.push(R.clone().multiplyScalar(0.6).add(new V3(0, 0.8, 0)).normalize()); }
    out.push(C(sweep(ring, nr, 12, roundSection(j => { const a = (j / 48 - 0.5) * Math.PI * 2, back = (1 - Math.cos(a)) / 2; return 0.008 + 0.009 * back; }, 12), true), [CELL(0)[0], 896, 128, 11]));
    out.push(C(torsoPatch(t, 20, 14, (u, v) => { const a = Math.PI + (u - 0.5) * 1.95, y0 = 0.045 + 0.13 * ((u - 0.5) * 2) ** 2; return [a > Math.PI ? a - Math.PI * 2 : a, lerp(y0, 0.218, v ** 0.8)]; },
      (u, v) => 0.001 + (0.007 + 0.02 * v ** 0.7 * (1 - ((u - 0.5) * 2) ** 2)) * pillow(u, v, 0.1, 0.12) + 0.006 * sstep(0.8, 1, v)), CELL(0)));
    // the kangaroo pocket (sampling the torso's own picture, so the fleece lines up)
    const yb = t.hem + t.band + 0.006;
    out.push(torsoPatch(t, 14, 8, (u, v) => { const y = lerp(yb, -0.07, v), w = y < -0.165 ? 0.135 : lerp(0.135, 0.092, (y + 0.165) / 0.095); return [angleAt(lerp(-w, w, u), y), y]; },
      (u, v) => 0.0008 + 0.0035 * pillow(u, v, 0.06, 0.08), tUV(t, REG.torso)));
    out[out.length - 1].setAttribute('uv1', out[out.length - 1].attributes.uv);
    // drawstrings out of two eyelets, hanging on the chest
    for (const s of [-1, 1]) {
      const [pts, nn] = torsoPath(t, [[angleAt(s * 0.032, 0.214), 0.214], [angleAt(s * 0.04, 0.17), 0.17], [angleAt(s * 0.05, 0.12), 0.12], [angleAt(s * 0.045, 0.07), 0.07]], 0.006);
      out.push(C(sweep(pts, nn, 6, roundSection(0.0028, 6)), CELL(1)));
      const e = new THREE.TorusGeometry(0.0045, 0.0013, 6, 14), p = onTorso(t, angleAt(s * 0.032, 0.21), 0.21), n = nrmTorso(t, angleAt(s * 0.032, 0.21), 0.21);
      e.lookAt(n); e.translate(p.x + n.x * 0.003, p.y + n.y * 0.003, p.z + n.z * 0.003); out.push(C(e, CELL(2)));
    }
    // the joggers' waist cord
    const hips = [];
    for (const s of [-1, 1]) hips.push(C(waistCord(s * 0.016, 0.085, 0.0026), CELL(1)));
    return { torso: out, hips };
  },
  tracksuit(K) {
    const t = K.o.torso, out = [];
    out.push(C(collarGeo(t, a => { const h = 0.042 - 0.006 * Math.cos(a) ** 2; return [[0.003, -0.006], [0.001, h * 0.55], [-0.003, h], [-0.006, h + 0.001], [-0.009, h - 0.004], [-0.01, -0.004]]; }), CELL(0)));
    out.push(C(torsoBox(t, 0, 0.255, 0.009, 0.022, 0.0025, 0.009, { round: 0.3 }), CELL(1)));
    const hips = [];
    for (const s of [-1, 1]) hips.push(C(waistCord(s * 0.014, 0.08, 0.0024), CELL(2)));
    return { torso: out, hips };
  },
  hivis(K) {
    const t = K.o.torso, out = [];
    out.push(C(pointCollar(t, 0.028, 0.024, 0.008), CELL(0)));
    out.push(C(torsoBox(t, 0, 0.068, 0.012, 0.022, 0.003, 0.006, { round: 0.3 }), CELL(1)));
    // a belt with a plain buckle
    const hips = [beltGeo(0.0, 0.034, 0.0, CELL(2)), C(buckleGeo(0.04, 0.034, 0.0), CELL(1))];
    return { torso: out, hips };
  },
  butcher(K) {
    const t = K.o.torso, out = [];
    out.push(C(collarGeo(t, () => [[0.003, -0.005], [0.002, 0.008], [-0.002, 0.012], [-0.006, 0.006], [-0.007, -0.004]]), CELL(4)));
    for (const [y, lift] of [[0.2, 0.004], [0.165, 0.004], [0.13, 0.004]]) { const g = new THREE.CylinderGeometry(0.0042, 0.0042, 0.002, 12).rotateX(Math.PI / 2), p = onTorso(t, 0, y), n = nrmTorso(t, 0, y); g.lookAt(n); g.translate(p.x + n.x * lift, p.y + n.y * lift, p.z + n.z * lift); out.push(C(g, CELL(4))); }
    // the ties' knot behind, its ends hanging
    const back = new V3(0, 0.07, hipsPoint(0.07, Math.PI)[1] + 0.008), hips = [];
    const knot = new THREE.SphereGeometry(0.012, 12, 8).scale(1.5, 0.85, 0.55); knot.translate(back.x, back.y, back.z + 0.004); hips.push(C(knot, CELL(5)));
    for (const s of [-1, 1]) {
      const pts = [], nn = [];
      for (let k = 0; k <= 8; k++) { const y = 0.068 - k * 0.022, x = s * (0.012 + k * 0.0045), a = Math.PI - s * Math.atan2(Math.abs(x), 0.1), [, z] = hipsPoint(Math.max(-0.07, y), Math.PI); pts.push(new V3(x, y, z + 0.006 + 0.004 * (k < 2 ? 2 - k : 0))); nn.push(new V3(0, 0, 1)); void a; }
      hips.push(C(sweep(pts, nn, 6, pillSection(0.022, 0.0015)), CELL(5)));
    }
    // the skirt: from the waist round the front, down past the knees, hanging clear of the thighs
    const nu = 28, nv = 16, y0 = 0.07, y1 = -0.5;
    const skirt = gridGeo(nu, nv, (i, j, o) => {
      const u = i / nu, v = j / nv, a = (u - 0.5) * 3.3, y = lerp(y0, y1, v);
      const [hx, hz] = hipsPoint(Math.max(-0.06, Math.min(0.075, y)), a), r = Math.hypot(hx, hz), top = (r + 0.016) / r;
      const hang = [Math.sin(a) * 0.205, -Math.cos(a) * 0.124 - 0.006], k = sstep(0.04, -0.14, y), wave = 0.006 * Math.sin(u * 22) * sstep(0.0, -0.2, y);
      return o.set(lerp(hx * top, hang[0], k), y + 0.01 * Math.cos(a) * v, lerp(hz * top, hang[1], k) - wave * Math.cos(a));
    }, (i, j) => [i / nu, 1 - j / nv], (m, o) => o.set(m.x, 0, m.z));
    return { torso: out, hips, skirt: C(skirt, CELL(0, 4)) };
  },
  biker(K) {
    const t = K.o.torso, out = [], LC = [CELL(0)[0], 896, 256, 128];
    // lapels, folded back over the chest and fastened with a snap at each point
    const L = [[[-0.072, 0.112], [-0.066, 0.165], [-0.062, 0.212]], [[-0.072, 0.112], [-0.17, 0.168], [-0.13, 0.186], [-0.118, 0.212]]];
    const R = [[[0.04, 0.138], [0.052, 0.175], [0.062, 0.212]], [[0.04, 0.138], [0.155, 0.178], [0.12, 0.192], [0.108, 0.212]]];
    for (const [inner, outer] of [L, R]) out.push(C(torsoFlap(t, inner, outer, 0.003, 0.004, 10, 18), LC));
    out.push(C(snap(t, angleAt(-0.158, 0.165), 0.165, 0.007), CELL(2)), C(snap(t, angleAt(0.143, 0.173), 0.173, 0.007), CELL(2)));
    // the collar round the back of the neck
    out.push(C(collarGeo(t, a => { const f = Math.abs(a), d = 0.045 + 0.01 * sstep(1.4, 0.7, f), e = 0.3 + 0.7 * sstep(0.62, 1.0, f), h = 0.03 * e; return [[0.002, -0.006], [0.0, h * 0.55], [-0.003 * e, h * 0.8], [0.002, h], [0.012, h - d * 0.4 * e], [0.02, h - d * e]]; }, 56, 0.62, Math.PI * 2 - 0.62), LC));
    // epaulettes, each with a snap by the collar
    for (const s of [-1, 1]) {
      const [pts, nn] = torsoPath(t, [[s * Math.PI / 2, 0.222], [s * Math.PI / 2, 0.205], [s * Math.PI / 2, 0.188]], 0.0015, 8);
      pts.push(pts[pts.length - 1].clone().add(new V3(s * 0.025, -0.012, 0))); nn.push(nn[nn.length - 1].clone());
      out.push(C(sweep(pts, nn, 6, pillSection(0.03, 0.003)), LC));
      out.push(C(snap(t, s * Math.PI / 2, 0.215, 0.006), CELL(2)));
    }
    // zip pulls (main zip, chest, pockets) and the belt's buckle on the hem
    out.push(C(zipPull(t, angleAt(-0.072, 0.11), 0.11, 0.005, 0.3), CELL(2)), C(zipPull(t, angleAt(0.128, 0.113), 0.113, 0.004), CELL(2)));
    for (const s of [1, -1]) out.push(C(zipPull(t, angleAt(s * 0.11, -0.074), -0.074, 0.004), CELL(2)));
    const by = t.hem + t.band / 2;
    out.push(C(buckleOn(t, angleAt(-0.115, by), by), CELL(2)));
    return { torso: out };
  },
  tactical(K) {
    const t = K.o.torso, out = [], MC = CELL(0, 2);
    out.push(C(collarGeo(t, a => { const h = 0.04 - 0.008 * Math.cos(a) ** 2; return [[0.003, -0.006], [0.001, h * 0.55], [-0.003, h], [-0.006, h + 0.001], [-0.009, h - 0.004], [-0.01, -0.004]]; }), CELL(5)));
    // plates front and back: 25 x 30 cm, 2.5 cm thick, corners cut at the top
    const plate = back => torsoPatch(t, 14, 16, (u, v) => { const y = lerp(-0.13, 0.17, v), w = 0.13 - 0.04 * sstep(0.75, 1, v) * Math.abs(u - 0.5) * 2, x = lerp(-w, w, u); return back ? [Math.PI - (angleAt(x, y, false)), y] : [angleAt(x, y), y]; },
      (u, v) => 0.004 + 0.022 * pillow(u, v, 0.1, 0.07), null);
    out.push(C(plate(false), MC), C(plate(true), MC));
    // the cummerbund round each side between them, and the shoulder straps over the top
    for (const s of [-1, 1]) {
      out.push(C(torsoPatch(t, 14, 6, (u, v) => [s * lerp(0.82, 2.35, u), lerp(-0.13, 0.02, v)], (u, v) => 0.006 + 0.008 * pillow(u, v, 0.05, 0.12)), CELL(2)));
      const [pts, nn] = torsoPath(t, [[s * 0.62, 0.12], [s * 0.85, 0.19], [s * Math.PI / 2, 0.209], [s * 2.3, 0.19], [s * 2.52, 0.12]], 0.004, 20);
      out.push(C(sweep(pts, nn, 6, pillSection(0.05, 0.007)), CELL(2)));
    }
    // three rifle magazine pouches on the front plate, a radio pouch on the left side
    for (const x of [-0.072, 0, 0.072]) out.push(C(torsoBox(t, angleAt(x, -0.05), -0.05, 0.064, 0.1, 0.034, 0.024, { round: 0.18 }), CELL(3)));
    out.push(C(torsoBox(t, -1.55, -0.07, 0.06, 0.12, 0.04, 0.012, { round: 0.18 }), CELL(3)));
    out.push(C(torsoBox(t, angleAt(0, 0.1), 0.1, 0.12, 0.07, 0.012, 0.024, { round: 0.1 }), CELL(3)));
    // the belt
    const hips = [beltGeo(0.0, 0.045, 0.004, CELL(2)), C(buckleGeo(0.055, 0.04, 0.006, 0.0225), CELL(4))];
    return { torso: out, hips };
  },
  suit(K) {
    const t = K.o.torso, out = [], TR = tUV(t, REG.torso);
    const lap = (inner, outer, tk, roll, base = 0.0034) => { const g = torsoFlap(t, inner, outer, tk, roll, 10, 18, TR, base); g.setAttribute('uv1', g.attributes.uv); return g; };
    // notched lapels rolling from the top button up to the collar
    for (const s of [-1, 1]) out.push(lap([[0, -0.04], [s * 0.028, 0.09], [s * 0.05, 0.214]], [[s * 0.004, -0.04], [s * 0.1, 0.1], [s * 0.128, 0.158], [s * 0.098, 0.168], [s * 0.088, 0.2]], 0.0022, 0.004));
    // the jacket's collar, and the shirt's above it
    out.push(C(collarGeo(t, a => { const f = Math.abs(a), d = 0.032 + 0.012 * sstep(1.3, 0.75, f); return [[0.002, -0.006], [0.0, 0.014], [-0.002, 0.02], [0.004, 0.024], [0.012, 0.024 - d * 0.5], [0.017, 0.024 - d]]; }, 56, 0.72, Math.PI * 2 - 0.72, 0.222), CELL(3)));
    out.push(C(pointCollar(t, 0.03, 0.024, 0.006, 0.09), CELL(1)));
    // pocket flaps (the jacket's own cloth), a pocket square, two buttons
    for (const s of [1, -1]) { const g = lap([[s * 0.055, -0.245], [s * 0.055, -0.212]], [[s * 0.19, -0.245], [s * 0.19, -0.212]], 0.0018, 0, 0.0012); out.push(g); }
    out.push(C(torsoFlap(t, [[-0.14, 0.125], [-0.14, 0.142]], [[-0.108, 0.128], [-0.108, 0.145]], 0.002, 0, 4, 4), CELL(4)));
    for (const y of [-0.045, -0.145]) { const g = new THREE.CylinderGeometry(0.0095, 0.0095, 0.004, 16).rotateX(Math.PI / 2), p = onTorso(t, 0.0, y), n = nrmTorso(t, 0, y); g.lookAt(n); g.translate(p.x + n.x * 0.004, p.y + n.y * 0.004, p.z + n.z * 0.004); out.push(C(g, CELL(2))); }
    // the tie: a knot in the collar and its blade down to the button (a separate list, dropped for a bow tie)
    const tie = [];
    tie.push(C(torsoFlap(t, [[0, -0.022], [-0.034, 0.018], [-0.019, 0.19]], [[0, -0.022], [0.034, 0.018], [0.019, 0.19]], 0.0016, 0, 6, 16), CELL(0)));
    { // the knot: a soft wedge, wider at the top
      const g = new THREE.SphereGeometry(1, 12, 10), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = 1 + 0.4 * y; P.setXYZ(i, P.getX(i) * 0.0145 * k, y * 0.015, (P.getZ(i) + 1) * 0.0055); }
      g.computeVertexNormals();
      const p = onTorso(t, 0, 0.205), n = nrmTorso(t, 0, 0.205), up = new V3(0, 1, 0).addScaledVector(n, -n.y).normalize(), side = new V3().crossVectors(up, n);
      g.applyMatrix4(new THREE.Matrix4().makeBasis(side, up, n)); g.translate(p.x + n.x * 0.002, p.y + n.y * 0.002, p.z + n.z * 0.002);
      tie.push(C(g, CELL(0)));
    }
    return { torso: out, tie };
  },
  // ---- the second eight
  scrubs(K) {
    const t = K.o.torso, out = [];
    out.push(C(collarGeo(t, () => [[0.003, -0.005], [0.002, 0.008], [-0.002, 0.012], [-0.006, 0.006], [-0.007, -0.004]]), CELL(0)));   // the undershirt's crew neck
    for (const s of [-1, 1]) {   // the V's bound edge
      const [pts, nn] = torsoPath(t, [[0, 0.096], [angleAt(s * 0.037, 0.163), 0.163], [angleAt(s * 0.074, 0.231), 0.231]], 0.0006, 16);
      out.push(C(sweep(pts, nn, 6, pillSection(0.012, 0.0016)), CELL(5)));
    }
    // a pen in the chest pocket's slot, its clip over the edge
    const pa = angleAt(-0.137, 0.12);
    out.push(C(placeOn(new THREE.CylinderGeometry(0.0042, 0.0042, 0.046, 10), t, pa, 0.12, 0.0048), CELL(1)));
    out.push(C(placeOn(new THREE.BoxGeometry(0.0028, 0.03, 0.0012), t, pa, 0.115, 0.0098), CELL(4)));
    // the ID card on its strap, clipped to the right chest
    out.push(C(placeOn(new THREE.BoxGeometry(0.054, 0.085, 0.0012), t, angleAt(0.1, 0.052), 0.052, 0.0028, -0.04), CELL(2)));
    out.push(C(placeOn(new THREE.BoxGeometry(0.012, 0.032, 0.0008), t, angleAt(0.1, 0.108), 0.108, 0.0022), CELL(0)));
    out.push(C(placeOn(new THREE.BoxGeometry(0.016, 0.012, 0.004), t, angleAt(0.1, 0.128), 0.128, 0.0035), CELL(4)));
    const hips = [];
    for (const s of [-1, 1]) hips.push(C(waistCord(s * 0.02, 0.09, 0.0024), CELL(3)));
    return { torso: out, hips };
  },
  mechanic(K) {
    const t = K.o.torso, out = [];
    out.push(C(pointCollar(t, 0.03, 0.03, 0.012, 0.11), CELL(0)));
    for (const s of [-1, 1]) {   // the chest pockets' flaps, snapped shut
      const x0 = s * 0.064, x1 = s * 0.15;
      out.push(C(torsoFlap(t, [[x0, 0.046], [x0, 0.079]], [[x1, 0.046], [x1, 0.079]], 0.0022, 0, 8, 4), CELL(3)));
      out.push(C(snap(t, angleAt(s * 0.107, 0.056), 0.056, 0.0045), CELL(1)));
    }
    out.push(C(snap(t, 0, 0.212, 0.004), CELL(1)));
    // a red shop rag stuffed in the right back pocket, hanging out of it
    const nu = 6, nv = 9, hips = [C(gridGeo(nu, nv, (i, j, o) => {
      const u = i / nu, v = j / nv, a = 2.45 + (u - 0.5) * 0.42, y = -0.045 - v * 0.13;
      const [x, z] = hipsPoint(clamp(y, -0.06, 0.075), a), r = Math.hypot(x, z), off = 0.013 + 0.018 * v * v + 0.004 * Math.sin(u * 9 + v * 4);
      return o.set(x + x / r * off, y + 0.008 * Math.sin(u * 7) * v, z + z / r * off);
    }, (i, j) => [i / nu, 1 - j / nv], radialOut), CELL(2))];
    return { torso: out, hips };
  },
  denim(K) {
    const t = K.o.torso, out = [], TR = tUV(t, REG.torso);
    const gap = s => [[s * 0.092, t.hem + 0.004], [s * 0.08, -0.08], [s * 0.07, 0.1], [s * 0.064, 0.226]];
    // the fronts' edges standing proud of the tee, wearing the torso's own picture (topstitching and all)
    for (const s of [-1, 1]) { const g = edgeStrip(t, gap(s), s, 0.034, 0.0032, TR); g.setAttribute('uv1', g.attributes.uv); out.push(g); }
    // the collar lying open over the shoulders, its points spread
    out.push(C(collarGeo(t, a => { const f = Math.abs(a), pt = Math.exp(-(((f - 0.5) / 0.18) ** 2)), h = 0.028, d = 0.036 + 0.02 * pt; return [[0.003, -0.006], [0.001, h * 0.55], [-0.002, h * 0.85], [0.003, h], [0.013, h - d * 0.45], [0.02 + 0.006 * pt, h - d]]; }, 60, 0.36, Math.PI * 2 - 0.36), CELL(0)));
    // pointed flaps over the chest pockets, copper buttons on them, down the right front and on the waistband
    for (const s of [-1, 1]) {
      out.push(C(torsoFlap(t, [[s * 0.073, 0.096], [s * 0.073, 0.134]], [[s * 0.137, 0.096], [s * 0.137, 0.134]], 0.002, 0, 8, 6), CELL(1)));
      out.push(C(button(t, angleAt(s * 0.105, 0.104), 0.104, 0.0058, 0.0052), CELL(2)));
    }
    for (const y of [0.17, 0.105, 0.04, -0.025, -0.09, -0.155, t.hem + t.band / 2]) { const x = edgeX(gap(1), y) + 0.016; out.push(C(button(t, angleAt(x, y), y, 0.0068, 0.0058), CELL(2))); }
    return { torso: out };
  },
  puffer(K) {
    const t = K.o.torso, out = [];
    // the high stand collar, zipped to the top; the zip's pull halfway down it, the pockets'
    out.push(C(collarGeo(t, a => { const h = 0.052 - 0.006 * Math.cos(a) ** 2; return [[0.007, -0.006], [0.008, h * 0.5], [0.004, h], [-0.002, h + 0.002], [-0.007, h - 0.004], [-0.009, -0.004]]; }), CELL(0)));
    out.push(C(zipPull(t, 0, 0.212, 0.007), CELL(1)));
    for (const s of [1, -1]) out.push(C(zipPull(t, angleAt(s * 0.1, -0.084), -0.084, 0.004, s * 0.2), CELL(1)));
    return { torso: out };
  },
  flannel(K) {
    const t = K.o.torso, out = [], TR = tUV(t, REG.torso);
    const gap = s => [[s * 0.11, t.hem + 0.004], [s * 0.095, -0.08], [s * 0.078, 0.1], [s * 0.066, 0.226]];
    out.push(C(collarGeo(t, () => [[0.0, -0.005], [-0.001, 0.008], [-0.003, 0.012], [-0.006, 0.006], [-0.007, -0.004]]), CELL(3)));   // the tee's crew neck
    out.push(C(collarGeo(t, a => { const f = Math.abs(a), pt = Math.exp(-(((f - 0.48) / 0.16) ** 2)), h = 0.03, d = 0.03 + 0.025 * pt; return [[0.003, -0.006], [0.002, h * 0.55], [0.0, h * 0.85], [0.004, h], [0.012, h - d * 0.45], [0.018 + 0.008 * pt, h - d]]; }, 60, 0.34, Math.PI * 2 - 0.34), CELL(0)));
    for (const s of [-1, 1]) {
      const g = edgeStrip(t, gap(s), s, 0.036, 0.0024, TR); g.setAttribute('uv1', g.attributes.uv); out.push(g);
      out.push(C(torsoFlap(t, [[s * 0.088, 0.087], [s * 0.088, 0.122]], [[s * 0.152, 0.087], [s * 0.152, 0.122]], 0.0016, 0, 8, 6), CELL(1)));
    }
    for (const y of [0.2, 0.12, 0.04, -0.04, -0.12, -0.2]) { const x = edgeX(gap(1), y) + 0.017; out.push(C(button(t, angleAt(x, y), y, 0.0052, 0.004, 0.0028), CELL(2))); }
    return { torso: out };
  },
  prison(K) {
    const t = K.o.torso, out = [];
    out.push(C(pointCollar(t, 0.03, 0.03, 0.011, 0.1), CELL(0)));
    for (const y of [0.19, 0.12, 0.05, -0.02, -0.09, -0.16, -0.23]) out.push(C(snap(t, 0, y, 0.0035), CELL(1)));
    const [, z] = hipsPoint(-0.065, 0), g = new THREE.CylinderGeometry(0.0055, 0.006, 0.003, 14).rotateX(Math.PI / 2);   // the last snap, on the hips
    g.translate(0, -0.065, z - K.o.hips.ease - 0.0032);
    return { torso: out, hips: [C(g, CELL(1))] };
  },
  security(K) {
    const t = K.o.torso, out = [];
    out.push(C(pointCollar(t, 0.03, 0.026, 0.008), CELL(0)));
    for (const s of [-1, 1]) {
      out.push(C(torsoFlap(t, [[s * 0.05, 0.096], [s * 0.05, 0.128]], [[s * 0.14, 0.096], [s * 0.14, 0.128]], 0.0018, 0, 8, 6), CELL(1)));
      // epaulettes, buttoned by the collar
      const [pts, nn] = torsoPath(t, [[s * Math.PI / 2, 0.222], [s * Math.PI / 2, 0.205], [s * Math.PI / 2, 0.188]], 0.0015, 8);
      pts.push(pts[pts.length - 1].clone().add(new V3(s * 0.03, -0.012, 0))); nn.push(nn[nn.length - 1].clone());
      out.push(C(sweep(pts, nn, 6, pillSection(0.034, 0.0028)), CELL(2)));
      out.push(C(button(t, s * Math.PI / 2, 0.214, 0.0052, 0.0058), CELL(6)));
    }
    // the badge over the left pocket, the name bar over the right
    out.push(C(placeOn(shieldGeo(0.044, 0.054, 0.0016), t, angleAt(-0.095, 0.158), 0.158, 0.0016), CELL(3)));
    out.push(C(placeOn(new THREE.BoxGeometry(0.07, 0.016, 0.002), t, angleAt(0.095, 0.145), 0.145, 0.0012), CELL(4)));
    // a black tie down to the belt, a tie bar
    const tie = [C(torsoFlap(t, [[0, -0.19], [-0.034, -0.15], [-0.031, -0.08], [-0.027, 0.0], [-0.023, 0.08], [-0.02, 0.15], [-0.016, 0.202]], [[0, -0.19], [0.034, -0.15], [0.031, -0.08], [0.027, 0.0], [0.023, 0.08], [0.02, 0.15], [0.016, 0.202]], 0.0016, 0, 6, 36), CELL(5))];
    { const g = new THREE.SphereGeometry(1, 12, 10), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = 1 + 0.4 * y; P.setXYZ(i, P.getX(i) * 0.0135 * k, y * 0.014, (P.getZ(i) + 1) * 0.005); }
      g.computeVertexNormals(); tie.push(C(placeOn(g, t, 0, 0.205, 0.002), CELL(5))); }
    tie.push(C(placeOn(new THREE.BoxGeometry(0.046, 0.0045, 0.0015), t, 0, 0.055, 0.0042), CELL(6)));
    // the duty belt, its buckle, a radio clipped on the left hip
    const hips = [beltGeo(-0.004, 0.044, 0.0065, CELL(5)), C(buckleGeo(0.05, 0.042, 0.0085, 0.02), CELL(6))];
    hips.push(C(hipsBox(-1.5, -0.03, 0.056, 0.1, 0.03, 0.0155), CELL(7)), C(hipsBox(-1.5, 0.012, 0.036, 0.055, 0.005, 0.0105), CELL(5)), C(hipsBox(-1.5, 0.042, 0.009, 0.05, 0.009, 0.026), CELL(7)));
    return { torso: out, tie, hips };
  },
  trench(K) {
    const t = K.o.torso, out = [], TR = tUV(t, REG.torso), HORN = [256, 896, 64, 128], STEEL = [320, 896, 64, 128];
    const own = g => { g.setAttribute('uv1', g.attributes.uv); return g; };   // (shells that wear the torso's own picture)
    // wide lapels from the top button up to the collar
    for (const s of [-1, 1]) out.push(own(torsoFlap(t, [[s * 0.006, 0.075], [s * 0.03, 0.15], [s * 0.05, 0.214]], [[s * 0.006, 0.075], [s * 0.12, 0.13], [s * 0.155, 0.172], [s * 0.118, 0.182], [s * 0.1, 0.214]], 0.0026, 0.005, 10, 18, TR, 0.0036)));
    // the coat's collar turned down round the back, the roll neck inside it
    out.push(C(collarGeo(t, a => { const f = Math.abs(a), d = 0.04 + 0.016 * sstep(1.3, 0.75, f); return [[0.004, -0.006], [0.002, 0.016], [0.0, 0.026], [0.006, 0.03], [0.016, 0.03 - d * 0.5], [0.024, 0.03 - d]]; }, 56, 0.72, Math.PI * 2 - 0.72, 0.222), CELL(0)));
    out.push(C(collarGeo(t, () => [[0.0005, -0.004], [0.0, 0.018], [-0.002, 0.03], [-0.006, 0.027], [-0.008, -0.004]]), CELL(1)));
    // the gun flap over the right chest, the storm shield across the back of the shoulders
    out.push(C(torsoPatch(t, 10, 10, (u, v) => { const y = lerp(0.088, 0.214, v); return [lerp(angleAt(0.09, y), 1.32, u), y]; }, (u, v) => 0.0012 + 0.0018 * pillow(u, v, 0.08, 0.1)), CELL(0)));
    out.push(C(torsoPatch(t, 24, 10, (u, v) => { let a = Math.PI + (u - 0.5) * 2.7; if (a > Math.PI) a -= Math.PI * 2; return [a, lerp(0.05, 0.216, v)]; }, (u, v) => 0.0012 + 0.0018 * pillow(u, v, 0.04, 0.1)), CELL(0)));
    // epaulettes, horn buttons (two rows of three, one on each epaulette)
    for (const s of [-1, 1]) {
      const [pts, nn] = torsoPath(t, [[s * Math.PI / 2, 0.222], [s * Math.PI / 2, 0.205], [s * Math.PI / 2, 0.188]], 0.004, 8);
      pts.push(pts[pts.length - 1].clone().add(new V3(s * 0.03, -0.012, 0))); nn.push(nn[nn.length - 1].clone());
      out.push(C(sweep(pts, nn, 6, pillSection(0.034, 0.003)), CELL(0)));
      out.push(C(button(t, s * Math.PI / 2, 0.214, 0.0058, 0.0085), HORN));
      for (const y of [0.035, -0.04, -0.105]) out.push(C(button(t, angleAt(s * 0.055, y), y, 0.0095, 0.004, 0.004), HORN));
    }
    // the belt round the waist, buckled, its end hanging free
    out.push(C(torsoPatch(t, 72, 4, (u, v) => [(u - 0.5) * Math.PI * 2, lerp(-0.168, -0.128, v)], (u, v) => 0.0075 + 0.0022 * Math.sin(v * Math.PI)), CELL(3)));
    { const fr = mergeGeos([[0.046, 0.006, 0, 0.02], [0.046, 0.006, 0, -0.02], [0.006, 0.046, 0.02, 0], [0.006, 0.046, -0.02, 0], [0.004, 0.042, -0.003, 0]].map(([w, h, x, y]) => new THREE.BoxGeometry(w, h, 0.004).translate(x, y, 0)));
      fr.computeVertexNormals(); out.push(C(placeOn(fr, t, angleAt(0.06, -0.148), -0.148, 0.0128), STEEL)); }
    out.push(C(placeOn(new THREE.BoxGeometry(0.04, 0.11, 0.003), t, angleAt(0.1, -0.2), -0.2, 0.0125, 0.18), CELL(3)));
    // the skirt: under the belt down past the knees, round the back, the left front lapping over the right
    const nu = 56, nv = 18, y0 = 0.1, y1 = -0.56, A0 = -0.42, A1 = Math.PI * 2 + 0.42, q = new V3();
    const skirt = gridGeo(nu, nv, (i, j, o) => {
      const u = i / nu, v = j / nv, a = lerp(A0, A1, u), y = lerp(y0, y1, v), ty = y - HIPS_UP;
      let bx, bz;
      // over the coat's body above its hem, over the trousers below it: whichever stands further out
      garmentPt(t, Math.max(ty, t.hem + 0.004), a, q); bx = q.x; bz = q.z;
      if (ty < t.hem + 0.02) { const [hx, hz] = hipsPoint(clamp(y, -0.06, 0.075), a), w = sstep(t.hem - 0.06, t.hem, ty); if (Math.hypot(hx, hz) > Math.hypot(bx, bz)) { bx = hx; bz = hz; } else { bx = lerp(hx, bx, w); bz = lerp(hz, bz, w); } }
      const r0 = Math.hypot(bx, bz) || 1, off = 0.005 + 0.007 * sstep(0.86, 0.89, u) - 0.002 * sstep(0.14, 0.11, u);
      // below the seat it hangs free: an oval clear of the thighs and the seat, a little wider at the hem
      const k = sstep(0.06, -0.22, y), back = Math.cos(a) < 0;
      let x = lerp(bx * (r0 + off) / r0, Math.sin(a) * (0.205 + 0.015 * v + off), k), z = lerp(bz * (r0 + off) / r0, -Math.cos(a) * ((back ? 0.155 : 0.135) * (1 + 0.06 * v) + off), k);
      const r = Math.hypot(x, z), rmin = r0 + off; if (r < rmin) { x *= rmin / r; z *= rmin / r; }
      const wv = 0.005 * Math.sin(u * 40 + 1.3) * sstep(0.02, -0.25, y) * sstep(0.12, 0.16, u) * sstep(0.88, 0.84, u); x += Math.sin(a) * wv; z -= Math.cos(a) * wv;   // soft folds
      return o.set(x, y, z);
    }, (i, j) => [i / nu, 1 - j / nv], (m, o) => o.set(m.x, 0, m.z));
    return { torso: out, skirt: C(skirt, CELL(4, 4)), skirtFull: true };
  },
};
// on the torso at (a, y): a shape's x across, y up, z out; lift off the cloth, tilt (radians) about its out axis
function placeOn(g, t, a, y, lift = 0, tilt = 0) {
  const p = onTorso(t, a, y), n = nrmTorso(t, a, y), up = new V3(0, 1, 0).addScaledVector(n, -n.y).normalize(), side = new V3().crossVectors(up, n);
  const m = new THREE.Matrix4().makeBasis(side, up, n); if (tilt) m.multiply(new THREE.Matrix4().makeRotationZ(tilt));
  g.applyMatrix4(m); g.translate(p.x + n.x * lift, p.y + n.y * lift, p.z + n.z * lift);
  return g;
}
const button = (t, a, y, r, lift, d = 0.0035) => placeOn(new THREE.CylinderGeometry(r, r * 0.94, d, 14).rotateX(Math.PI / 2), t, a, y, lift);
// a box hung on the hips (hips frame) at angle a: w across, h up, d out, lift off the trousers (+ dz further out)
function hipsBox(a, y, w, h, d, lift = 0, dz = 0) {
  const g = new THREE.BoxGeometry(w, h, d), [x, z] = hipsPoint(clamp(y, -0.06, 0.075), a), n = new V3(Math.sin(a), 0, -Math.cos(a)), side = new V3().crossVectors(new V3(0, 1, 0), n);
  g.applyMatrix4(new THREE.Matrix4().makeBasis(side, new V3(0, 1, 0), n)); const k = lift + d / 2 + dz;
  return g.translate(x + n.x * k, y, z + n.z * k);
}
// x across at height y along an edge of front points (x, y), bottom to top
const edgeX = (e, y) => { for (let i = 0; i + 1 < e.length; i++) if (y <= e[i + 1][1]) return lerp(e[i][0], e[i + 1][0], clamp((y - e[i][1]) / (e[i + 1][1] - e[i][1]), 0, 1)); return e[e.length - 1][0]; };
// an open jacket's front edge, standing th proud of what's under it and easing back into the cloth over w; s its side
function edgeStrip(t, e, s, w, th, uvOf) {
  const y0 = e[0][1], y1 = e[e.length - 1][1];
  return torsoPatch(t, 10, 22, (u, v) => { const y = lerp(y0, y1, v), k = Math.max(0, (u - 0.1) / 0.9); return [angleAt(edgeX(e, y) + s * w * k, y), y]; },
    (u) => u < 0.1 ? 0.0004 + th * u / 0.1 : th * (1 - sstep(0.5, 1, (u - 0.1) / 0.9)), uvOf);
}
// a badge's shield, w x h, d thick (its uv: the shield fills the cell)
function shieldGeo(w, h, d) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, h / 2); s.quadraticCurveTo(0, h * 0.58, w / 2, h / 2); s.lineTo(w / 2, -h * 0.02);
  s.quadraticCurveTo(w / 2, -h * 0.34, 0, -h / 2); s.quadraticCurveTo(-w / 2, -h * 0.34, -w / 2, -h * 0.02); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: d * 0.4, bevelSize: d * 0.4, bevelSegments: 1, curveSegments: 6 });
  const P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / w + 0.5, P.getY(i) / (h * 1.1) + 0.5);
  return g;
}
// a drawcord hanging from the front of the waistband (hips frame)
function waistCord(x, len, r) {
  const z = hipsPoint(0.055, 0)[1] - 0.007, pts = [new V3(x, 0.055, z), new V3(x * 1.3, 0.055 - len * 0.45, z - 0.004), new V3(x * 1.2, 0.055 - len, z + 0.001)];
  const curve = new THREE.CatmullRomCurve3(pts), P = [], N = [];
  for (let i = 0; i <= 10; i++) { P.push(curve.getPoint(i / 10)); N.push(new V3(0, 0, -1)); }
  return sweep(P, N, 6, roundSection(r, 6));
}
// a belt round the hips (hips frame) from y0 to y1, lifted
function beltGeo(y0, y1, lift, cell) {
  const nu = 56;
  return C(gridGeo(nu, 3, (i, j, o) => { const a = (i / nu - 0.5) * Math.PI * 2, y = [y0, y0 + 0.002, y1 - 0.002, y1][j], [x, z] = hipsPoint(y, a), r = Math.hypot(x, z) || 1, k = (r + 0.0035 + lift + (j === 1 || j === 2 ? 0.0025 : 0)) / r; return o.set(x * k, y, z * k); },
    (i, j) => [i / nu * 6 % 1.0001, j / 3], radialOut, true), cell);
}
function buckleGeo(w, h, lift, y = 0.017) {
  const [, z] = hipsPoint(0.02, 0), parts = [];
  for (const [bw, bh, x, y] of [[w, 0.006, 0, h / 2 - 0.003], [w, 0.006, 0, -h / 2 + 0.003], [0.006, h, w / 2 - 0.003, 0], [0.006, h, -w / 2 + 0.003, 0]]) parts.push(new THREE.BoxGeometry(bw, bh, 0.005).translate(x, y, 0));
  const g = mergeGeos(parts); g.computeVertexNormals(); g.translate(0, y, z - 0.008 - lift);
  return g;
}
function buckleOn(t, a, y) {
  const parts = [];
  for (const [bw, bh, x, yy] of [[0.04, 0.005, 0, 0.0145], [0.04, 0.005, 0, -0.0145], [0.005, 0.034, 0.0175, 0], [0.005, 0.034, -0.0175, 0], [0.003, 0.03, -0.004, 0]]) parts.push(new THREE.BoxGeometry(bw, bh, 0.004).translate(x, yy, 0.002));
  const g = mergeGeos(parts); g.computeVertexNormals();
  const p = onTorso(t, a, y), n = nrmTorso(t, a, y), up = new V3(0, 1, 0).addScaledVector(n, -n.y).normalize(), side = new V3().crossVectors(up, n);
  g.applyMatrix4(new THREE.Matrix4().makeBasis(side, up, n)); g.translate(p.x + n.x * 0.003, p.y + n.y * 0.003, p.z + n.z * 0.003);
  return g;
}

// ---------------------------------------------------------------- one kit per outfit, shared by every body wearing it
const KITS = {};
function outfitKit(id) {
  if (KITS[id]) return KITS[id];
  const o = OSPEC[id], K = { id, o, foreGeos: {} };
  K.torso = toAtlas(torsoGeo(o.torso), REG.torso);
  const up = toAtlas(upperGeo(o.upper), REG.upper); K.upper = [mirrorGeo(up), up];
  if (o.legs !== 'jeans') {
    K.hips = toAtlas(hipsGeo(o.hips), REG.hips);
    const th = toAtlas(thighGeo(o.thigh), REG.thigh), sh = toAtlas(shinGeo(o.shin), REG.shin);
    K.thigh = [mirrorGeo(th), th]; K.shin = [mirrorGeo(sh), sh];
  }
  K.fore = sEnd => { const k = Math.round(sEnd * 200); if (!K.foreGeos[k]) { const r = toAtlas(foreGeo(o.fore, k / 200, o.upper.ease), REG.fore); K.foreGeos[k] = [mirrorGeo(r), r]; } return K.foreGeos[k]; };
  Object.assign(K, paintAtlas(p => OPAINT[id](p, Object.assign(painterKit(o), { o }))));
  const add = OADD[id](K), merge = list => { if (!list?.length) return null; for (const g of list) { if (!g.attributes.uv1) g.setAttribute('uv1', g.attributes.uv); if (g.index === null) g.setIndex([...Array(g.attributes.position.count).keys()]); } const m = mergeGeos(list.map(g => { const c = g.index ? g : g; return c; })); m.computeVertexNormals(); return m; };
  K.addTorso = merge(add.torso); K.addHips = merge(add.hips); K.skirt = add.skirt ?? null; K.skirtFull = !!add.skirtFull;
  if (add.tie) { K.addTorsoTie = merge([...add.torso, ...add.tie]); }
  K.mat = new THREE.MeshStandardMaterial({ map: K.map, bumpMap: K.bump, bumpScale: o.bump, roughnessMap: K.orm, metalnessMap: K.orm, roughness: 1, metalness: 1, alphaMap: K.bump, alphaTest: 0.5,
    side: THREE.DoubleSide, envMap: ENV, envMapIntensity: o.env });
  return KITS[id] = K;
}
// build an outfit's shapes and pictures ahead of time (the first wear otherwise paints them then: ~50-150 ms on a
// desktop, more on a headset). Safe to call for any id, any number of times.
export function warmOutfit(id) { if (OUTFITS[id]) outfitKit(id); }
// a body part's material in an outfit's pictures
function clothOn(mat, K) {
  bareSwitch(mat, false);
  mat.color.setHex(0xffffff); mat.map = K.map; mat.bumpMap = K.bump; mat.bumpScale = K.o.bump; mat.normalMap = null; mat.aoMap = null;
  mat.roughnessMap = K.orm; mat.metalnessMap = K.orm; mat.roughness = 1; mat.metalness = 1; mat.envMapIntensity = K.o.env;
  mat.emissive.setHex(K.o.glow ?? 0); mat.emissiveMap = K.o.glow ? K.map : null;   // (fluorescent cloth)
  mat.needsUpdate = true;
}
function dressOutfit(body, id) {
  const K = outfitKit(id), o = K.o;
  body.kit = K;
  const shirt = body.torso.children.find(m => m.name === 'shirt'), collar = body.torso.children.find(m => m.name === 'collar');
  shirt.geometry = K.torso; clothOn(shirt.material, K); if (collar) collar.visible = false;
  body.arms.forEach(([upper, fore], i) => {
    upper.geometry = K.upper[i]; clothOn(upper.material, K);
    fore.geometry = K.fore(o.fore.end)[i]; clothOn(fore.material, K);
    const roll = fore.children.find(c => c.name === 'cuffRoll'); if (roll) roll.visible = false;
  });
  body.sleeveEnd = [o.fore.end, o.fore.end];
  if (K.hips) {
    body.hips.geometry = K.hips; clothOn(body.hips.material, K);
    body.legs.forEach(([th, sh], i) => { th.geometry = K.thigh[i]; sh.geometry = K.shin[i]; clothOn(th.material, K); clothOn(sh.material, K); });
  } else if (o.jeans) for (const m of [body.hips, ...body.legs.flat()]) m.material.color.setHex(o.jeans);
  // shoes
  const F = FEET[o.feet];
  if (F) {
    setFootwear(body, F.shape);
    body.boot.color.setHex(F.color); body.boot.roughness = F.rough; body.boot.envMapIntensity = F.env;
    body.sole.color.setHex(F.sole); body.lace.color.setHex(F.lace);
  }
  // the add-ons, each in a group of its own (so code that walks the torso's own meshes, like main.js's stains, leaves them be)
  body.addMats = [K.mat.clone(), K.mat.clone()];   // (torso, hips: each takes on its part's stains, see fitOutfit)
  const add = (geo, parent, name) => { if (!geo) return null; const m = new THREE.Mesh(geo, body.addMats[parent === body.torso ? 0 : 1]), holder = new THREE.Group(); m.name = name; holder.name = 'outfitKit'; holder.add(m); parent.add(holder); body.outfitMeshes.push(m); return m; };
  body.outfitMeshes = [];
  body.addTorso = add(K.addTorsoTie ?? K.addTorso, body.torso, 'outfit');
  add(K.addHips, body.hips, 'outfitHips');
  if (K.skirt) { const sk = add(K.skirt.clone(), body.hips, 'apron'); body.skirt = { mesh: sk, rest: K.skirt.attributes.position.array.slice(), restN: K.skirt.attributes.normal.array.slice(), th: [9, 9], full: K.skirtFull }; }
  // necklaces and the like lie on the outfit, not the shirt under it
  const [sx, sz, dz] = o.neck; body.neckFrame.scale.set(sx, 1, sz); body.neckFrame.position.z = 0.004 + dz;
}
function undressOutfit(body) {
  for (const m of body.outfitMeshes ?? []) { m.parent?.removeFromParent(); m.removeFromParent(); if (m.name === 'apron') m.geometry.dispose(); }
  body.outfitMeshes = []; body.skirt = null; body.addTorso = null;
  for (const m of body.addMats ?? []) m.dispose(); body.addMats = null;
  const G = bodyGeometry(), L = body.look0;
  for (const m of [body.torso.children.find(c => c.name === 'shirt')?.material, body.hips.material, ...body.arms.flat().map(m => m.material), ...body.legs.flat().map(m => m.material)]) if (m) { m.emissive.setHex(0); m.emissiveMap = null; }
  body.hips.geometry = G.hips; toCloth(body.hips.material, L.pants);
  body.legs.forEach(([th, sh]) => { th.geometry = G.thigh; sh.geometry = G.shin; toCloth(th.material, L.pants); toCloth(sh.material, L.shin); });
  setFootwear(body, 'boot'); toCloth(body.boot, L.boot); body.sole.color.copy(L.sole); body.lace.color.copy(L.lace);
  body.neckFrame.scale.set(1, 1, 1); body.neckFrame.position.z = 0.004;
  body.kit = null; body.sleeveEnd = null;
}
// where a long sleeve has to stop on this hand (metres up from the wrist joint): clear of a watch or bracelet,
// tucked inside a gauntlet; over any other glove's cuff
const WRIST_CLEAR = { steelwatch: 0.064, goldwatch: 0.062, digitalwatch: 0.064, beads: 0.054, bangle: 0.066 };
function sleeveEndFor(f, hand) {
  let s = f.end;
  const ud = hand?.userData;
  if (ud?.items) for (const id in ud.items) if (ud.items[id].visible && WRIST_CLEAR[id]) s = Math.max(s, WRIST_CLEAR[id]);
  const gl = ud?.gloveId ? GLOVES[ud.gloveId] : null;
  if (gl && (gl.flare ?? 0) > 0.008) s = Math.max(s, gl.cuff - WRIST.z - 0.012);
  return Math.round(s * 200) / 200;
}
// the apron's skirt follows whichever thigh swings forward (bent about the hip line, more toward the hem). A coat's
// skirt (full: all the way round) swings back behind a leg that goes back, too
const skQ = new Q(), skV = new V3();
function swingSkirt(body) {
  const sk = body.skirt; if (!sk) return;
  skQ.copy(body.hips.quaternion).invert();
  const th = [0, 1].map(i => { const leg = body.legs[i][0]; skV.set(0, 1, 0).applyQuaternion(leg.quaternion).applyQuaternion(skQ); const q = Math.atan2(-skV.z, -skV.y) * 1.15; return sk.full ? q : Math.max(0, q); });
  if (Math.abs(th[0] - sk.th[0]) < 0.01 && Math.abs(th[1] - sk.th[1]) < 0.01) return;
  sk.th = th;
  const P = sk.mesh.geometry.attributes.position, N = sk.mesh.geometry.attributes.normal, R = sk.rest, RN = sk.restN;
  const f0 = Math.max(0, th[0]), f1 = Math.max(0, th[1]), b0 = Math.min(0, th[0]), b1 = Math.min(0, th[1]);
  for (let i = 0; i < P.count; i++) {
    const x = R[i * 3], y = R[i * 3 + 1], z = R[i * 3 + 2], side = sstep(-0.07, 0.07, x);
    let phi = lerp(f0, f1, side);
    if (sk.full) phi = lerp(phi, lerp(b0, b1, side), sstep(-0.02, 0.06, z));
    phi *= sstep(-0.03, -0.2, y);
    const c = Math.cos(phi), s = Math.sin(phi), dy = y + 0.06;
    // (a coat's skirt swings from the hip line like a pendulum, so its front doesn't ride up and fold over itself)
    if (sk.full) { const d = Math.max(0, -dy); P.setXYZ(i, x, d > 0 ? -0.06 - d * c : y, z - d * s); }
    else P.setXYZ(i, x, -0.06 + dy * c - z * s, dy * s + z * c);
    const ny = RN[i * 3 + 1], nz = RN[i * 3 + 2]; N.setXYZ(i, RN[i * 3], ny * c - nz * s, ny * s + nz * c);
  }
  P.needsUpdate = true; N.needsUpdate = true;
}
// after poseBody has placed everything: fit the sleeves to the hands, swing the apron, drop the tie for a bow tie
function fitOutfit(body, hands) {
  const K = body.kit; if (!K) return;
  for (let i = 0; i < 2; i++) {
    const s = sleeveEndFor(K.o.fore, hands[i]);
    if (s !== body.sleeveEnd[i]) { body.sleeveEnd[i] = s; body.arms[i][1].geometry = K.fore(s)[i]; }
  }
  swingSkirt(body);
  // the add-ons bleed with the part they're on: take on its stain shader (main.js's Soak works in world space, so it
  // fits any mesh) whenever that part's material changes
  const shirt = body.torso.children.find(c => c.name === 'shirt');
  for (const [am, src] of [[body.addMats[0], shirt?.material], [body.addMats[1], body.hips.material]]) {
    if (!src) continue;
    const key = src.uuid + Object.keys(src.defines ?? {}).join();
    if (am.userData.src === key) continue;
    am.userData.src = key;
    if (Object.prototype.hasOwnProperty.call(src, 'onBeforeCompile')) { am.onBeforeCompile = src.onBeforeCompile; am.customProgramCacheKey = src.customProgramCacheKey; }
    am.defines = { ...(src.defines ?? {}) }; am.needsUpdate = true;
  }
  if (K.addTorsoTie && body.addTorso) { const bow = body.neckFrame.children.some(c => c.userData.accessory === 'bowtie'); body.addTorso.geometry = bow ? K.addTorso : K.addTorsoTie; }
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
const pb = { f: new V3(), r: new V3(), n: new V3(), hip: new V3(), foot: new V3(), knee: new V3(), sh: new V3(), H: new V3(), el: new V3(), w: new V3(), t: new V3(), q: new Q(), q2: new Q(), m: new THREE.Matrix4(), bend: new V3(), hands: [null, null] };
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
  const worn = pb.hands;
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
    worn[i] = hand ? hand.glove : spare;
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
  if (body.kit) fitOutfit(body, worn);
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
  // brow ridge (fuller over the inner brows), glabella, cheekbones, jaw, chin, nose, lips
  seg(v3(-0.044, 0.013, -0.082), v3(0.044, 0.013, -0.082), 0.0072, 0.0072, Y, 0.62, 0.012);
  for (const s of [-1, 1]) ell(v3(s * 0.020, 0.017, -0.087), [0.012, 0.007, 0.006], v3(s * 0.25, 0, -1), Y, 0.010);
  ell(v3(0, 0.016, -0.089), [0.013, 0.010, 0.008], F, Y, 0.010);
  for (const s of [-1, 1]) {
    // cheekbone (malar) and the arch running back from it toward the ear
    ell(v3(s * 0.043, -0.016, -0.060), [0.017, 0.011, 0.018], v3(s * 0.45, 0, -1), Y, 0.026);
    seg(v3(s * 0.054, -0.012, -0.040), v3(s * 0.062, -0.006, -0.008), 0.0055, 0.0050, Y, 0.8, 0.016);
    // the jaw: angle (gonion) to the chin, and the ramus up to the ear
    seg(v3(s * 0.050, -0.080, 0.004), v3(s * 0.019, -0.109, -0.069), 0.0115, 0.0105, Y, 0.85, 0.016);
    seg(v3(s * 0.056, -0.028, 0.010), v3(s * 0.052, -0.075, 0.004), 0.0100, 0.0118, F, 0.8, 0.018);
  }
  // chin
  ell(v3(0, -0.1055, -0.0765), [0.0215, 0.0155, 0.0185], F, Y, 0.012);
  ell(v3(0, -0.062, -0.030), [0.053, 0.040, 0.058], F, Y, 0.028);
  for (const s of [-1, 1]) ell(v3(s * 0.038, -0.050, -0.066), [0.017, 0.020, 0.018], F, Y, 0.018);
  // the nose: a narrower bony bridge, a tip with two soft lobules, the wings (alae)
  seg(v3(0, -0.001, -0.0895), v3(0, -0.035, -0.1105), 0.0050, 0.0072, F, 1.25, 0.006);
  ell(v3(0, -0.0405, -0.1085), [0.0098, 0.0088, 0.0098], F, Y, 0.005);
  for (const s of [-1, 1]) ell(v3(s * 0.0034, -0.0415, -0.1115), [0.0050, 0.0052, 0.0052], F, Y, 0.003);
  for (const s of [-1, 1]) ell(v3(s * 0.0115, -0.0455, -0.0975), [0.0064, 0.0060, 0.0080], v3(s * 0.25, 0, -1), Y, 0.005);
  // the mouth: muzzle, upper lip (with a cupid's bow tubercle) and the fuller lower lip
  ell(v3(0, -0.064, -0.074), [0.032, 0.027, 0.030], F, Y, 0.016);
  ell(v3(0, -0.0624, -0.0942), [0.0228, 0.0056, 0.0084], F, Y, 0.004);
  ell(v3(0, -0.0650, -0.1005), [0.0055, 0.0030, 0.0030], F, Y, 0.003);
  ell(v3(0, -0.0748, -0.0912), [0.0205, 0.0070, 0.0092], F, Y, 0.004);
  // the neck (slimmer under the jaw, full where it meets the collar), and the cords down its front
  seg(v3(0, -0.06, 0.024), v3(0, -0.228, -0.006), 0.056, 0.066, F, 0.84, 0.03);
  for (const s of [-1, 1]) seg(v3(s * 0.050, -0.048, 0.028), v3(s * 0.013, -0.215, -0.046), 0.0095, 0.0085, v3(s, 0, 0), 0.8, 0.014);
  ell(v3(0, -0.140, -0.046), [0.008, 0.011, 0.006], F, Y, 0.012);
  PRIMS = prims;
  return headPrims;
}
const smaxE = (d, e, k) => smax(d, -e, k);
const ellD = (x, y, z, rx, ry, rz) => { const X = x / rx, Y = y / ry, Z = z / rz, k0 = Math.sqrt(X * X + Y * Y + Z * Z), k1 = Math.sqrt(X * X / (rx * rx) + Y * Y / (ry * ry) + Z * Z / (rz * rz)); return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry, rz); };
const lidU = xl => 0.0034 - 0.0092 * (xl / 0.016) ** 2 + 0.0016 * (xl / 0.016);
const lidL = xl => -0.0048 + 0.0060 * (xl / 0.016) ** 2 + 0.0010 * (xl / 0.016);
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
  d = smaxE(d, ellD(x, y + 0.0685, z + 0.0995, 0.0238, 0.0011, 0.0115), 0.0012);
  d = smaxE(d, ellD(ax - 0.0070, y + 0.0515, z + 0.1015, 0.0034, 0.0024, 0.0050), 0.0018);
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
  const key = 'goreLabHeadShape:' + (() => { const str = JSON.stringify([3, headPrims.map(q => [q.ax, q.ay, q.az, q.k, q.R])]) + headSDF.toString() + lidU.toString() + lidL.toString() + buildHeadPrims.toString() + headShape.toString(); let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); })();
  const c = loadShape(key); if (c) return HEAD_SHAPE = c;
  const t0 = performance.now();
  const raw = surfaceNets(headSDF, v3(-0.095, -0.236, -0.13), v3(0.095, 0.13, 0.12), 0.0016);   // fine enough for the eyelids
  project(headSDF, raw.pos, 2); orient(raw.pos, raw.idx);
  const faceW = (x, y, z) => (1 + 5 * sstep(-0.045, -0.07, z) * sstep(-0.13, -0.11, y) * sstep(0.05, 0.03, y) * sstep(0.065, 0.05, Math.abs(x))) * (1 + 6 * sstep(0.008, 0.003, Math.abs(y + 0.0685)) * sstep(0.03, 0.024, Math.abs(x)) * sstep(-0.075, -0.085, z));
  const sm = simplify(raw.pos, raw.idx, 5600, faceW);
  project(headSDF, sm.pos, 4);
  const nrm = new Float32Array(sm.pos.length), g = [0, 0, 0];
  for (let v = 0; v < sm.pos.length; v += 3) { sdfGrad(headSDF, sm.pos[v], sm.pos[v + 1], sm.pos[v + 2], g); nrm[v] = g[0]; nrm[v + 1] = g[1]; nrm[v + 2] = g[2]; }
  HEAD_SHAPE = { pos: new Float32Array(sm.pos), nrm, idx: sm.idx, ms: performance.now() - t0 };
  saveShape(key, HEAD_SHAPE);
  return HEAD_SHAPE;
}
// hair: a shell over the scalp, thick on the crown, thinning toward the hairline. Each cut (HAIR_CUTS) moves the
// hairline (line: forehead height, how far the temples recede, the sides, the nape), shapes the shell and adds to it.
// The pictures read the same hairline (HAIRLINE_GLSL, uniforms uLine / uLine2), so keep the two in step.
const HAIR_CUTS = {
  short: { under: 2, thick: 0.0065 },
  buzz: { under: 1 },
  bald: { under: 0 },
  long: { under: 2, thick: 0.014 },   // a fuller, thicker crop
  crew: { under: 2, thick: 0.011, taper: 1 },   // clipped short at the sides, longer on top
  quiff: { under: 2, thick: 0.008, taper: 1, quiff: 0.024, mode: 1, box: [-0.1, -0.09, -0.15, 0.1, 0.17, 0.13] },   // swept up and back off the forehead
  slick: { under: 2, thick: 0.0075, mode: 1, gloss: 1 },   // combed straight back, with product in it
  receding: { under: 2, thick: 0.006, line: [0.064, 18, 0.020, 0.085] },
  balding: { under: 2, thick: 0.006, crown: 0.05 },   // a horseshoe round the sides and back
  mohawk: { under: 1, thick: 0.0065, mohawk: 0.024, crest: 0.042, box: [-0.06, -0.09, -0.13, 0.06, 0.19, 0.18], tris: 2400 },   // a crest down the middle, the sides clipped
  curly: { under: 2, thick: 0.016, curl: 0.0045, mode: 3, box: [-0.12, -0.09, -0.14, 0.12, 0.16, 0.15] },
  afro: { under: 2, thick: 0.012, curl: 0.005, mode: 3, afro: [0, 0.052, 0.03, 0.136, 0.118, 0.14], stand: 0.118, box: [-0.16, -0.07, -0.16, 0.16, 0.21, 0.19], tris: 2400 },
  cornrows: { under: 2, thick: 0.0045, rows: 0.019, mode: 4 },
  bun: { under: 2, thick: 0.0075, mode: 1, bun: [0, 0.06, 0.112, 0.029], box: [-0.1, -0.09, -0.13, 0.1, 0.14, 0.16] },   // pulled back into a bun
  shoulder: { under: 2, thick: 0.009, line: [0.046, 9, -0.006, 0.085], curtain: -0.17, mode: 2, box: [-0.14, -0.2, -0.14, 0.14, 0.15, 0.16], tris: 2600 },   // down to the shoulders
  // (top: [y, fade] the hair stops at y, the sides below clipped, fading to skin over 'fade'; sweep: the fringe slants
  // across the forehead; bang: extra weight in it; spikes: [count, height, width]; locks: [count, length, radius, lift];
  // tail: a ponytail's path, tailR its radius at the root and the tip; stand: hair standing this far off the scalp is all
  // hair in the picture; curtainZ: how far back hanging hair starts; flare: how far it tucks in under; shag: ragged ends;
  // blunt: full thickness right to the edge; temple: how fast the forehead line lets go going back, 0 a level line all round)
  fade: { under: 1, thick: 0.01, curl: 0.0035, mode: 3, top: [0.05, 0.11], box: [-0.1, -0.09, -0.13, 0.1, 0.16, 0.13] },   // a skin fade, curly texture on top
  undercut: { under: 2, thick: 0.013, mode: 1, gloss: 0.5, top: [0.047, 0], box: [-0.1, -0.09, -0.13, 0.1, 0.16, 0.13] },   // long on top, combed back, sides shaved
  swept: { under: 2, thick: 0.009, mode: 5, line: [0.036, 3, 0.02, 0.085], sweep: 0.32, bang: 0.007, box: [-0.1, -0.09, -0.14, 0.1, 0.15, 0.13] },   // a fringe swept across
  spiky: { under: 2, thick: 0.006, taper: 1, stand: 0.118, spikes: [60, 0.04, 0.28], box: [-0.13, -0.09, -0.15, 0.13, 0.19, 0.16], tris: 2500 },
  pompadour: { under: 1, thick: 0.009, mode: 1, gloss: 1, stand: 0.118, quiff: 0.04, quiffW: 0.08, top: [0.036, 0.04], box: [-0.11, -0.09, -0.17, 0.11, 0.2, 0.13], tris: 2200 },
  topknot: { under: 2, thick: 0.008, mode: 1, gloss: 0.3, top: [0.047, 0], bun: [0, 0.128, 0.04, 0.031], box: [-0.1, -0.09, -0.13, 0.1, 0.2, 0.13] },   // a man bun on top, sides shaved
  dreads: { under: 2, thick: 0.004, mode: 6, locks: [30, 0.065, 0.0098, 0.12], box: [-0.15, -0.11, -0.16, 0.15, 0.19, 0.18], tris: 2600 },
  longdreads: { under: 2, thick: 0.004, mode: 6, locks: [38, 0.27, 0.0074, 0], box: [-0.17, -0.31, -0.16, 0.17, 0.17, 0.2], tris: 2600 },
  ponytail: { under: 2, thick: 0.0075, mode: 1, gloss: 0.3, stand: 0.122, tail: [[0, 0.045, 0.105], [0, 0.02, 0.128], [0, -0.06, 0.11], [0, -0.2, 0.085]], tailR: [0.028, 0.013], bun: [0, 0.042, 0.112, 0.02], box: [-0.1, -0.24, -0.13, 0.1, 0.15, 0.19], tris: 2300 },
  mullet: { under: 2, thick: 0.0075, taper: 1, mode: 2, stand: 0.122, curtain: -0.15, curtainZ: 0.02, shag: 0.02, box: [-0.12, -0.18, -0.13, 0.12, 0.15, 0.16], tris: 2300 },   // short at the front, long at the back
  wolf: { under: 2, thick: 0.012, mode: 2, line: [0.03, 5, -0.006, 0.085], curtain: -0.095, flare: 0.004, shag: 0.03, box: [-0.15, -0.14, -0.15, 0.15, 0.16, 0.16], tris: 2600 },   // shaggy, layered, a heavy fringe
  bowl: { under: 2, thick: 0.012, blunt: 1, temple: 0, line: [0.03, 0, -0.012, 0.07], box: [-0.12, -0.09, -0.14, 0.12, 0.16, 0.14] },
};
const LINE0 = [0.046, 9, 0.020, 0.085];
const hairCut = style => HAIR_CUTS[style] ?? HAIR_CUTS.short;
const HAIRLINE = (x, y, z, cut = HAIR_CUTS.short, full = false) => {
  // > 0 where hair grows (skull frame)
  // one smooth line all round, no corners: the forehead, receding at the temples and letting go going back, so at
  // the temple it turns down along the face to the sideburn; under it the sideburn in front of the ear, then behind
  // the ear rising over it and coming down to the nape in a soft U (a little point in the middle)
  const [fy, fk, sy, by] = cut.line ?? LINE0;
  const front = y - fy - fk * x * x - (cut.sweep ?? 0) * x + (cut.temple ?? 2.2) * Math.max(0, z + 0.08);
  const side = sy - 0.45 * Math.max(0, -z - 0.02), nape = -by + 0.15 * Math.max(0, z) + 0.06 * Math.sqrt(x * x + 1e-4) + 2 * x * x + 25 * Math.max(0, Math.abs(x) - 0.035) ** 2;
  const low = y - (side + (nape - side) * sstep(-0.01, 0.04, z));
  const ear = hyp3((Math.abs(x) - 0.07) / 0.02, (y + 0.004) / 0.04, (z - 0.012) / 0.03) - 1;
  let m = Math.min(front, low, ear * 0.03);
  if (full) return m;
  if (cut.mohawk) m = Math.min(m, cut.mohawk - Math.abs(x));
  if (cut.crown) m = Math.min(m, cut.crown - y + 0.3 * Math.max(0, z) - 0.4 * Math.max(0, -z) - 1.6 * Math.max(0, -z - 0.01));   // (none left at the front)
  if (cut.top) m = Math.min(m, y - cut.top[0]);
  return m;
};
const HAIRLINE_GLSL = `
float sq0(float v) { v = max(v, 0.0); return v * v; }
float hairlineFull(vec3 p) {
  float front = p.y - uLine.x - uLine.y * p.x * p.x - uLine3.z * p.x + uLine4.x * max(0.0, p.z + 0.08);
  float side = uLine.z - 0.45 * max(0.0, -p.z - 0.02), nape = -uLine.w + 0.15 * max(0.0, p.z) + 0.06 * sqrt(p.x * p.x + 1e-4) + 2.0 * p.x * p.x + 25.0 * sq0(abs(p.x) - 0.035);
  float low = p.y - mix(side, nape, smoothstep(-0.01, 0.04, p.z));
  float ear = (length(vec3((abs(p.x) - 0.07) / 0.02, (p.y + 0.004) / 0.04, (p.z - 0.012) / 0.03)) - 1.0) * 0.03;
  return min(min(front, low), ear);
}
float hairline(vec3 p) {
  float m = hairlineFull(p);
  if (uLine2.x > 0.0) m = min(m, uLine2.x + 0.01 - abs(p.x));   // (a little wider than the shell's strip: its sides are the crest's walls)
  if (uLine2.y > 0.0) m = min(m, uLine2.y - p.y + 0.3 * max(0.0, p.z) - 0.4 * max(0.0, -p.z) - 1.6 * max(0.0, -p.z - 0.01));
  if (uLine3.x > 0.0) m = min(m, p.y - uLine3.x);
  return m;
}`;
// the uniforms that tell the pictures which cut: uLine (the hairline), uLine2 (crest half-width, bald crown, combing, gloss),
// uLine3 (top, fade, sweep, stand), uLine4 (temple, where hanging hair starts)
const cutUniforms = cut => ({
  uLine: { value: new THREE.Vector4(...(cut.line ?? LINE0)) },
  uLine2: { value: new THREE.Vector4(cut.mohawk ?? 0, cut.crown ?? 0, cut.mode ?? 0, cut.gloss ?? 0) },
  uLine3: { value: new THREE.Vector4(cut.top?.[0] ?? 0, cut.top?.[1] ?? 0, cut.sweep ?? 0, cut.stand ?? 0) },
  uLine4: { value: new THREE.Vector4(cut.temple ?? 2.2, cut.curtainZ ?? -0.05, 0, 0) },
});
// a capsule [ax, ay, az, bx, by, bz, ra, rb], its radius running from ra to rb
const capsuleSDF = (x, y, z, s) => {
  const px = x - s[0], py = y - s[1], pz = z - s[2], ex = s[3] - s[0], ey = s[4] - s[1], ez = s[5] - s[2];
  const k = clamp((px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez || 1), 0, 1);
  return hyp3(px - ex * k, py - ey * k, pz - ez * k) - (s[6] + (s[7] - s[6]) * k);
};
// points spread evenly over a sphere
const fibDirs = n => Array.from({ length: n }, (_, i) => { const uy = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - uy * uy), a = i * 2.39996323; return [r * Math.cos(a), uy, r * Math.sin(a)]; });
const SPIKE_DIRS = new Map(), LOCK_PATHS = new Map();
// locks (dreadlocks): each from a root on the scalp, lying back over the head (off the face) and then hanging
function lockPaths(cut) {
  if (LOCK_PATHS.has(cut)) return LOCK_PATHS.get(cut);
  const [n, len, r, lift] = cut.locks, C = [0, 0.01, 0.01], out = [];
  const surf = (ux, uy, uz) => { let lo = 0.02, hi = 0.2; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (headSDF(C[0] + ux * m, C[1] + uy * m, C[2] + uz * m) < 0) lo = m; else hi = m; } return lo; };
  for (const [ux, uy, uz] of fibDirs(Math.round(n * 3.2))) {
    const R0 = surf(ux, uy, uz);
    if (HAIRLINE(C[0] + ux * R0, C[1] + uy * R0, C[2] + uz * R0, cut) < 0.006) continue;
    if (len > 0.15 && uz < -0.4) continue;   // (long locks don't start right at the front: they'd fall over the face)
    const th0 = Math.acos(uy), az = Math.atan2(ux, uz), azE = Math.sign(az || 1) * Math.min(Math.abs(az), 1.4), thE = Math.max(th0, 1.72);
    const pts = []; let run = 0;
    for (let k = 0; k <= 6; k++) {   // over the head
      // (round to the side first, then down: locks from the front go back past the temples, not over the face)
      const t = k / 6, th = th0 + (thE - th0) * sstep(0.35, 1, t), a = az + (azE - az) * sstep(0, 0.6, t), dx = Math.sin(th) * Math.sin(a), dy = Math.cos(th), dz = Math.sin(th) * Math.cos(a);
      const R = surf(dx, dy, dz) + r + 0.0025 + lift * run, q = [C[0] + dx * R, C[1] + dy * R, C[2] + dz * R];
      if (pts.length) { const b = pts[pts.length - 1], seg = hyp3(q[0] - b[0], q[1] - b[1], q[2] - b[2]); if (run + seg > len) { const f = (len - run) / seg; pts.push([b[0] + (q[0] - b[0]) * f, b[1] + (q[1] - b[1]) * f, b[2] + (q[2] - b[2]) * f]); run = len; break; } run += seg; }
      pts.push(q);
    }
    if (run < len) {   // and down, flaring out a little
      const b = pts[pts.length - 1], o = hyp2(b[0], b[2] - 0.01) || 1, left = len - run;
      pts.push([b[0] + b[0] / o * 0.15 * left, b[1] - left, b[2] + (b[2] - 0.01) / o * 0.15 * left]);
    }
    const segs = []; for (let i = 0; i < pts.length - 1; i++) segs.push([...pts[i], ...pts[i + 1], r * (1 - 0.25 * i / pts.length), r * (1 - 0.25 * (i + 1) / pts.length)]);
    const c = [0, 1, 2].map(j => pts.reduce((a, q) => a + q[j], 0) / pts.length);
    out.push({ c, R: Math.max(...pts.map(q => hyp3(q[0] - c[0], q[1] - c[1], q[2] - c[2]))) + r, segs });
  }
  LOCK_PATHS.set(cut, out);
  return out;
}
// lumps for curls (a few crossed waves: smooth, so the shell stays a clean surface)
const curlBumps = (x, y, z) => (Math.sin(x * 410 + Math.sin(z * 230) * 2) * Math.sin(y * 390 + 1.3) + Math.sin(z * 430 + Math.sin(x * 210) * 2) * Math.sin(y * 370 + x * 150)) * 0.25 + 0.5;
function hairSDF(x, y, z, cut) {
  const h = headSDF(x, y, z), m = HAIRLINE(x, y, z, cut);
  if (cut.locks) {   // dreadlocks: nothing but the locks
    let dl = 1;
    for (const L of lockPaths(cut)) { if (hyp3(x - L.c[0], y - L.c[1], z - L.c[2]) - L.R > dl) continue; for (const sg of L.segs) dl = Math.min(dl, capsuleSDF(x, y, z, sg)); }
    return Math.max(dl, -h + 0.0005);
  }
  let t = cut.thick * (cut.blunt ? 1 : 0.4 + 0.6 * sstep(0.0, 0.035, m)) * (0.5 + 0.5 * sstep(-0.07, 0.08, y));
  if (cut.bang) t += cut.bang * sstep(-0.03, -0.075, z) * sstep(0.0, 0.015, m) * (0.6 + 0.4 * sstep(0.05, -0.05, x));
  if (cut.spikes) {   // spikes: cones standing out from the scalp, pointed
    const [n, H, w] = cut.spikes, D = SPIKE_DIRS.get(cut) ?? (SPIKE_DIRS.set(cut, fibDirs(n)), SPIKE_DIRS.get(cut));
    const r = hyp3(x, y - 0.01, z - 0.01) || 1e-4; let best = -1;
    for (const q of D) best = Math.max(best, (q[0] * x + q[1] * (y - 0.01) + q[2] * (z - 0.01)) / r);
    t += H * Math.max(0, 1 - Math.acos(Math.min(1, best)) / w) * sstep(0.004, 0.02, m) * (0.55 + 0.45 * sstep(-0.02, 0.08, y));
  }
  if (cut.taper) t *= 0.3 + 0.7 * sstep(0.02, 0.085, y);
  if (cut.quiff) t += cut.quiff * Math.exp(-((x / (cut.quiffW ?? 0.045)) ** 2) - (((z + 0.06) / 0.04) ** 2)) * sstep(0.02, 0.07, y) * sstep(0.0, cut.quiff > 0.03 ? 0.035 : 0.012, m);
  if (cut.curl) t += cut.curl * (curlBumps(x, y, z) - 0.3) * sstep(0.0, 0.02, m);
  if (cut.rows) t *= 0.45 + 0.55 * Math.abs(Math.sin(Math.PI * x / cut.rows));
  let d = Math.max(h - t, Math.max(-h - 0.004, -m - 0.008));
  if (cut.crest) {   // a crest: a blade standing up off the strip, tapering to its edge, tallest over the crown
    const H = cut.crest * (0.35 + 0.65 * sstep(-0.04, 0.07, y)) * (0.5 + 0.5 * sstep(-0.09, -0.04, z)), we = cut.mohawk * (1 - 0.6 * clamp(h / H, 0, 1));
    // (bounded by the hairline where a line from the middle of the head meets the scalp: it stands up, it doesn't overhang the brow)
    const r = hyp3(x, y - 0.01, z - 0.01), k = 0.1 / Math.max(r, 1e-4), mf = HAIRLINE(x * k, 0.01 + (y - 0.01) * k, 0.01 + (z - 0.01) * k, cut, true);
    const fin = Math.max(Math.max(Math.abs(x) - we, h - H), Math.max(-h - 0.002, Math.max(-HAIRLINE(x, y, z, cut, true), -mf) - 0.004));
    d = smin(d, fin, 0.004);
  }
  if (cut.afro) {   // a big round mass, framed by the hairline, lumpy with curls
    const [ax, ay, az, rx, ry, rz] = cut.afro, e = (hyp3((x - ax) / rx, (y - ay) / ry, (z - az) / rz) - 1) * Math.min(rx, ry, rz) - 0.006 * (curlBumps(x * 0.7, y * 0.7, z * 0.7) - 0.5);
    // the hairline it grows from: read where a line from the middle of the head meets the scalp
    // (a smooth line of its own: the scalp's hairline steps behind the temples, which would slice the mass)
    const r = hyp3(x, y - 0.01, z - 0.01), k = 0.1 / Math.max(r, 1e-4), xs = x * k, ys = 0.01 + (y - 0.01) * k, zs = 0.01 + (z - 0.01) * k;
    const wF = sstep(-0.01, -0.07, zs), ms = ys - (wF * (cut.line ?? LINE0)[0] + (1 - wF) * 0.004) - 9 * xs * xs * wF;
    const edge = -ms * (0.6 + 6 * Math.max(0, r - 0.1)) - 0.006;   // (a rounded edge where it meets the forehead, not a cut)
    d = Math.min(d, Math.max(-smin(-e, -edge, 0.012), -h + 0.002));
  }
  if (cut.bun) { const [bx, by, bz, br] = cut.bun; d = smin(d, hyp3(x - bx, (y - by) * 1.1, z - bz) - br, 0.012); }
  if (cut.tail) {   // a ponytail: a tapering rope from the band down the back
    const P = cut.tail, [r0, r1] = cut.tailR, nn = P.length - 1; let dt = 1;
    for (let i = 0; i < nn; i++) dt = Math.min(dt, capsuleSDF(x, y, z, [...P[i], ...P[i + 1], r0 + (r1 - r0) * i / nn, r0 + (r1 - r0) * (i + 1) / nn]));
    d = smin(d, Math.max(dt - 0.0012 * Math.sin(Math.atan2(x, z - 0.14) * 9 + y * 60), -h), 0.01);
  }
  if (cut.curtain) {
    // hair hanging from the crown: a sheet round the head's widest slice (above the ears), flaring a little as it falls,
    // ragged at the ends, open in front of the face
    const y0 = 0.035, below = y < y0;
    const body = (below ? headSDF(x, y0, z) : h) - (cut.flare ?? 0.022) * sstep(y0 + 0.02, y0 - 0.05, y);
    const end = cut.curtain + (cut.shag ?? 0.012) * (Math.sin(x * 180) * 0.6 + Math.sin(z * 140 + 1) * 0.4);
    const sheet = Math.max(Math.max(body - 0.009, 0.0015 - body), Math.max(end - y, Math.max((cut.curtainZ ?? -0.05) - z, y - 0.09)));
    d = Math.min(d, Math.max(sheet, -h + 0.001));
  }
  return d;
}
let HAIR_SHAPE = {};
function hairShape(style) {
  if (HAIR_SHAPE[style]) return HAIR_SHAPE[style];
  const cut = hairCut(style);
  const f = (x, y, z) => hairSDF(x, y, z, cut);
  const key = 'goreLabHair-' + style + ':' + (() => { const str = JSON.stringify(cut) + hairShape.toString() + hairSDF.toString() + lockPaths.toString() + capsuleSDF.toString() + curlBumps.toString() + HAIRLINE.toString() + headSDF.toString() + lidU.toString() + lidL.toString() + buildHeadPrims.toString() + headShape.toString(); let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); })();
  const c = loadShape(key); if (c) return HAIR_SHAPE[style] = c;
  const B = cut.box ?? [-0.1, -0.09, -0.13, 0.1, 0.14, 0.13];
  const vol = (B[3] - B[0]) * (B[4] - B[1]) * (B[5] - B[2]);   // (big cuts sampled a little coarser)
  const raw = surfaceNets(f, v3(B[0], B[1], B[2]), v3(B[3], B[4], B[5]), vol > 0.016 ? 0.0032 : 0.0026);
  project(f, raw.pos, 3, 0.003); orient(raw.pos, raw.idx);
  const sm = simplify(raw.pos, raw.idx, cut.tris ?? 1800);
  project(f, sm.pos, 8, 0.003);
  // tidy: drop triangles the projection threw off the surface or stretched long, then crumbs (tiny islands)
  {
    const P = sm.pos, I = sm.idx, nt = I.length / 3, ok = [];
    const off = v => Math.abs(f(P[v * 3], P[v * 3 + 1], P[v * 3 + 2])) > 0.005, far = vol > 0.016 ? 0.05 : 0.032, len = (a, b) => hyp3(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
    // (long triangles are fine: the simplifier makes them where it's flat; what goes is what lies off the surface)
    const gT = [0, 0, 0];
    for (let t = 0; t < nt; t++) {
      const [a, b, c] = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]];
      if (off(a) || off(b) || off(c) || Math.max(len(a, b), len(b, c), len(c, a)) > far * 2) continue;
      // (and fins: a triangle standing across the surface instead of lying in it, where the shape has a step)
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = hyp3(nx, ny, nz) || 1;
      sdfGrad(f, (P[a * 3] + P[b * 3] + P[c * 3]) / 3, (P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3, (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3, gT);
      if (Math.abs(nx * gT[0] + ny * gT[1] + nz * gT[2]) / nl < 0.12) continue;
      ok.push(t);
    }
    const parent = new Int32Array(P.length / 3).map((_, i) => i), find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    for (const t of ok) { const a = find(I[t * 3]); parent[find(I[t * 3 + 1])] = a; parent[find(I[t * 3 + 2])] = a; }
    const size = new Map(); for (const t of ok) { const r = find(I[t * 3]); size.set(r, (size.get(r) ?? 0) + 1); }
    const keep = ok.filter(t => size.get(find(I[t * 3])) >= 24), out = new Uint32Array(keep.length * 3);
    keep.forEach((t, i) => out.set([I[t * 3], I[t * 3 + 1], I[t * 3 + 2]], i * 3));
    sm.idx = out;
  }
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
    // the flat undersides of the nose and the inner faces of the lips get charts of their own (seen from below or
    // above): unrolled round the head they'd be squashed to nothing, and under the chin they'd share its spot
    const front = earCharts && P.z < -0.075 && Math.abs(P.x) < 0.03;
    const nose = front && N.y < -0.45 && P.y > -0.06 && P.y < -0.035, mouth = front && Math.abs(N.y) > 0.45 && P.y > -0.076 && P.y < -0.061;
    // (hair: the back of the head gets a chart of its own, seen from behind, so a bun, a crest or hanging hair
    // isn't split by the unrolled chart's seam)
    const back = !earCharts && P.z > 0.06 && N.z > 0.5;
    chartOf[t] = ear ? (P.x > 0 ? 3 : 4) : nose || back ? 5 : mouth ? (N.y < 0 ? 6 : 7) : N.y > 0.72 && P.y > 0.06 ? 1 : N.y < -0.55 && P.y < -0.085 && P.y > -0.2 ? 2 : 0;
  }
  const TAU = Math.PI * 2, RC = 0.085;
  // the unrolled chart gives the face more of the picture than the back of the head and the neck:
  // u runs faster round the front (1.45x) than the back (0.55x), v faster from the chin to the brows
  const erf = t => { const a = Math.abs(t), k = 1 / (1 + 0.3275911 * a), e = 1 - (((((1.061405429 * k - 1.453152027) * k) + 1.421413741) * k - 0.284496736) * k + 0.254829592) * k * Math.exp(-a * a); return t < 0 ? -e : e; };
  const wu = a => (a + 0.45 * Math.sin(a)) * RC, wv = y => 0.7 * y + 0.8 * 0.075 * 0.886227 * erf((y + 0.035) / 0.075);
  const proj = (ch, p) => ch === 0 ? [wu(Math.atan2(p.x, -p.z)), wv(p.y)] : ch === 1 || ch === 7 ? [p.x, p.z] : ch === 5 && !earCharts ? [-p.x, p.y] : ch === 2 || ch === 5 || ch === 6 ? [-p.x, p.z] : ch === 3 ? [-p.z, p.y] : [p.z, p.y];
  const corners = new Float64Array(nt * 6), box = Array.from({ length: 8 }, () => [Infinity, Infinity, -Infinity, -Infinity]);
  for (let t = 0; t < nt; t++) {
    const ch = chartOf[t], uv = [0, 1, 2].map(k => { const v = idx[t * 3 + k]; return proj(ch, A.set(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2])); });
    if (ch === 0) { const us = uv.map(q => q[0]); if (Math.max(...us) - Math.min(...us) > Math.PI * RC) for (const q of uv) if (q[0] < 0) q[0] += TAU * RC; }
    for (let k = 0; k < 3; k++) { corners[t * 6 + k * 2] = uv[k][0]; corners[t * 6 + k * 2 + 1] = uv[k][1]; const b = box[ch]; b[0] = Math.min(b[0], uv[k][0]); b[1] = Math.min(b[1], uv[k][1]); b[2] = Math.max(b[2], uv[k][0]); b[3] = Math.max(b[3], uv[k][1]); }
  }
  // fixed layout: the unrolled head across the top, the small charts in a row under it
  const used = [0, 1, 2, 3, 4, 5, 6, 7].filter(c => box[c][0] < Infinity), pad = 6;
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
  const ao = sdfAO(headSDF, ch.pos, ch.nrm, 0.005, 22);   // gentle: sampled at the vertices, strong AO shows the triangles
  // bones: 0 head, 1 neck base, 2 jaw
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    const x = ch.pos[v * 3], y = ch.pos[v * 3 + 1], z = ch.pos[v * 3 + 2];
    const neck = sstep(-0.115, -0.205, y + 0.25 * Math.max(0, -z - 0.03));
    // the jaw: below the mouth line, rising toward the ear, and fading out down the neck
    const jl = y + 0.0688 + 0.30 * Math.max(0, z + 0.075) ** 1.0 * 0.9;
    const atLips = Math.abs(x) < 0.027 && z < -0.078;
    let jaw = (atLips ? sstep(0.0005, -0.0001, jl) : sstep(0.0015, -0.006, jl)) * sstep(0.03, -0.01, z) * (1 - sstep(-0.11, -0.135, y)) * (Math.abs(x) < 0.07 ? 1 : 0);
    jaw *= 1 - neck;
    si.set([0, 1, 2, 0], v * 4); sw.set([1 - neck - jaw, neck, jaw, 0], v * 4);
  }
  // part the lips: drop the triangles that join the upper lip to the lower one, so the mouth can open
  const keep = [];
  for (let t = 0; t < ch.idx.length; t += 3) {
    let lo = 0, hi = 0, front = true;
    for (let k = 0; k < 3; k++) { const v = ch.idx[t + k]; if (sw[v * 4 + 2] > 0.5) hi++; else lo++; if (!(Math.abs(ch.pos[v * 3]) < 0.0205 && ch.pos[v * 3 + 2] < -0.078 && Math.abs(ch.pos[v * 3 + 1] + 0.0685) < 0.008)) front = false; }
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
  // the bake paints triangles in order and the unrolled charts can overlap (a bun over the back of the head, the
  // two faces of hanging hair): paint the outermost, outward-facing ones last so they're the ones that show
  {
    const I = ch.idx, P = ch.pos, N = ch.nrm, nt = I.length / 3, score = new Float32Array(nt), order = [...Array(nt).keys()];
    for (let t = 0; t < nt; t++) {
      let cx = 0, cy = 0, cz = 0, nx = 0, nz = 0;
      for (let k = 0; k < 3; k++) { const v = I[t * 3 + k]; cx += P[v * 3] / 3; cy += P[v * 3 + 1] / 3; cz += P[v * 3 + 2] / 3; nx += N[v * 3]; nz += N[v * 3 + 2]; }
      score[t] = headSDF(cx, cy, cz) + 0.01 * Math.sign(nx * cx + nz * (cz - 0.01));
    }
    order.sort((a, b) => score[a] - score[b]);
    const out = new Uint32Array(I.length); order.forEach((t, i) => out.set(I.subarray(t * 3, t * 3 + 3), i * 3)); ch.idx = out;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(ch.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(ch.nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(ch.uv, 2));
  g.setAttribute('aAO', new THREE.BufferAttribute(sdfAO((x, y, z) => headSDF(x, y, z), ch.pos, ch.nrm, 0.003, 20), 1));
  g.setIndex(new THREE.BufferAttribute(ch.idx, 1)); g.computeBoundingSphere();
  return hairGeos[style] = g;
}

// ---------------------------------------------------------------- head pictures
// uTint = hair colour, uVar: 0 bald, 1 buzz cut, 2 short, 3 long (the scalp under it); uTint2.x = stubble amount
const HEAD_RECIPE = `
float lidU(float xl) { float t = xl / 0.016; return 0.0034 - 0.0092 * t * t + 0.0016 * t; }
float lidL(float xl) { float t = xl / 0.016; return -0.0048 + 0.0060 * t * t + 0.0010 * t; }
${HAIRLINE_GLSL}
float sq(float x) { return x * x; }
float g2(vec2 d, float w) { return exp(-dot(d, d) / (w * w)); }
// clipped hair, d from 0 (bare skin) to 1: a shadow of it in the skin and the stubs themselves (vc: the follicle
// cells), each stub showing once d passes its own threshold, so it thins out as a stipple, not a tint
vec3 clipped(vec3 c, vec3 hc, vec3 vc, float d) {
  d = clamp(d, 0.0, 1.0);
  vec3 base = mix(c, mix(c * 0.75, hc, 0.55), d);
  return mix(base, hc, (1.0 - smoothstep(0.05, 0.35, vc.x)) * step(vc.z, d) * (0.5 + 0.4 * d));
}
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  metal = 0.0; occ = vAO; float h = 0.0;
  float ax = abs(p.x), xl = ax - 0.032;
  float front = smoothstep(-0.03, -0.065, p.z);
  vec3 hairC = uTint;
  // ---- the base: a warm mid skin broken up at a few scales (blotches, mottling, grain)
  vec3 skin = srgb(vec3(214.0, 164.0, 132.0));
  float blot = fbm(p * 70.0), mott = fbm(p * 260.0 + 5.0), grain = vn(p * 1300.0);
  col = skin * (0.95 + 0.08 * blot) * (0.97 + 0.05 * mott) * (0.985 + 0.03 * grain);
  col = mix(col, col * vec3(1.0, 0.93, 0.90), smoothstep(0.5, 0.72, mott) * 0.45);
  rough = 0.57 + 0.06 * mott;
  // regions: forehead lighter and yellower, cheeks, nose and ears redder, under the jaw paler
  float cheek = g2(vec2(ax - 0.040, p.y + 0.028), 0.020) * front;
  float noseZ = g2(vec2(p.x, (p.y + 0.034) * 0.6), 0.011) * smoothstep(-0.085, -0.1, p.z);
  float tip = g2(vec2(p.x, p.y + 0.041), 0.008) * smoothstep(-0.1, -0.112, p.z);
  float earZ = smoothstep(0.064, 0.076, ax) * smoothstep(0.045, 0.02, abs(p.y + 0.004)) * smoothstep(-0.035, -0.005, p.z);
  float fore = smoothstep(0.022, 0.045, p.y) * front;
  col = mix(col, col * vec3(1.04, 1.01, 0.95), fore * 0.55);
  col = mix(col, col * vec3(1.0, 0.82, 0.78), clamp(cheek * 0.42 + noseZ * 0.3 + tip * 0.35 + earZ * 0.45, 0.0, 1.0));
  col = mix(col, col * vec3(1.03, 1.0, 1.0), smoothstep(-0.11, -0.16, p.y) * 0.4);
  // the T-zone is shinier
  rough = mix(rough, 0.42, clamp(noseZ + tip + fore * g2(vec2(p.x, 0.0), 0.03), 0.0, 1.0) * 0.7);
  // ---- lips: soft-edged, not painted on; upper lip a shade darker, a pale rolled border above it
  float ym = -0.0685, lx = p.x / 0.024;
  float upT = ym + 0.0076 * (1.0 - lx * lx) + 0.0013 * exp(-(ax - 0.0045) * (ax - 0.0045) / 0.00001) - 0.0010 * exp(-p.x * p.x / 0.000006);
  float lq = p.x / 0.022, loB = ym - 0.0095 * (1.0 - lq * lq);
  float lipF = smoothstep(-0.082, -0.087, p.z) * smoothstep(0.026, 0.021, ax);
  float lipM = smoothstep(-0.0005, 0.0009, upT - p.y) * smoothstep(-0.0005, 0.0009, p.y - loB) * lipF;
  float lower = step(p.y, ym);
  vec3 lipC = mix(srgb(vec3(168.0, 98.0, 92.0)), srgb(vec3(184.0, 112.0, 104.0)), lower) * (0.93 + 0.12 * fbm(p * 700.0));
  lipC = mix(lipC, lipC * 1.12, lower * g2(vec2(p.x * 0.5, p.y - ym + 0.004), 0.004));
  float lipLines = pow(0.5 + 0.5 * sin(p.x * 6.2832 / 0.0014 + 3.0 * vn(p * 500.0)), 4.0) * lipM;
  col = mix(col, lipC * (1.0 - 0.07 * lipLines), lipM * 0.9);
  rough = mix(rough, 0.33, lipM);
  h -= lipLines * 0.00003;
  float roll = exp(-sq((p.y - upT - 0.0008) / 0.0006)) * smoothstep(0.022, 0.012, ax) * lipF;
  col *= 1.0 + 0.07 * roll; h += roll * 0.00005;
  // the philtrum: a faint groove between two soft columns
  float phil = smoothstep(-0.051, -0.055, p.y) * smoothstep(0.0, 0.0015, p.y - upT) * lipF;
  col *= 1.0 - 0.05 * phil * g2(vec2(p.x, 0.0), 0.0028);
  // the wet inner faces of the lips (seen when the mouth opens) are dark red
  float inner = smoothstep(0.0035, 0.0008, abs(p.y - ym)) * step(ax, 0.025) * step(p.z, -0.08) * smoothstep(0.35, 0.75, abs(n.y));
  col = mix(col, srgb(vec3(96.0, 34.0, 34.0)), inner); rough = mix(rough, 0.45, inner); occ *= 1.0 - 0.7 * inner;
  float mouthLine = exp(-sq((p.y - ym) / 0.0006)) * step(ax, 0.024) * step(p.z, -0.085);
  float corner = g2(vec2(ax - 0.0235, (p.y - ym) * 1.4), 0.0024) * front;
  col *= (1.0 - 0.55 * mouthLine) * (1.0 - 0.22 * corner); occ *= (1.0 - 0.5 * mouthLine) * (1.0 - 0.3 * corner);
  // ---- the nose: dark nostrils, the crease round each wing, the folds down to the mouth corners
  float nd = length(vec3((ax - 0.0070) / 0.0044, (p.y + 0.0515) / 0.0034, (p.z + 0.1015) / 0.0062));
  float nost = smoothstep(1.3, 0.85, nd) * (0.55 + 0.45 * smoothstep(0.4, -0.2, n.y));
  col = mix(col, col * vec3(0.32, 0.21, 0.20), nost * 0.75); occ *= 1.0 - 0.85 * nost; rough = mix(rough, 0.85, nost);
  float under = smoothstep(-0.4, -0.8, n.y) * g2(vec2(p.x, p.y + 0.047), 0.012) * smoothstep(-0.09, -0.1, p.z);
  col *= 1.0 - 0.12 * under;
  float alar = exp(-sq((length(vec2(ax - 0.012, (p.y + 0.0455) * 1.1)) - 0.0088) / 0.0012)) * smoothstep(0.010, 0.016, ax) * smoothstep(-0.03, -0.055, p.y) * front;
  col *= 1.0 - 0.14 * alar; h -= alar * 0.00012; occ *= 1.0 - 0.25 * alar;
  float nl = exp(-sq(segD(vec2(ax, p.y), vec2(0.0215, -0.049), vec2(0.0285, -0.071)) / 0.0022)) * front;
  col *= 1.0 - 0.06 * nl; h -= nl * 0.00008;
  // ---- eyes: lid rims, lashes, the lid crease, the hollows round the eye
  float r = length(vec3(xl, p.y, p.z + 0.074));
  float dU = p.y - lidU(xl), dL = p.y - lidL(xl);
  float inLid = smoothstep(0.0185, 0.0150, abs(xl)) * step(p.z, -0.068);
  float lidEnds = smoothstep(0.0165, 0.012, abs(xl));
  float marg = smoothstep(0.45, 0.8, abs(n.y)) * smoothstep(0.0143, 0.0137, r) * inLid;
  col = mix(col, col * vec3(0.78, 0.62, 0.60), marg * 0.6); rough = mix(rough, 0.28, marg);
  float outer = smoothstep(-0.01, 0.014, xl);
  float lash = exp(-sq((dU - 0.0004) / 0.00075)) * (0.75 + 0.35 * outer) + exp(-sq((dL + 0.0003) / 0.0005)) * 0.35;
  lash *= inLid * lidEnds * (1.0 - marg * 0.6) * smoothstep(0.0128, 0.0138, r + 0.0006);
  col = mix(col, mix(hairC * 0.35, vec3(0.018, 0.014, 0.012), 0.6), clamp(lash, 0.0, 1.0) * 0.92);
  float lidSkin = smoothstep(0.0008, 0.002, dU) * smoothstep(0.0075, 0.004, dU) * inLid;
  col = mix(col, col * vec3(0.94, 0.85, 0.85), lidSkin * 0.55); rough = mix(rough, 0.45, lidSkin);
  float crease = exp(-sq((dU - 0.0058) / 0.0009)) * inLid * smoothstep(0.019, 0.008, abs(xl + 0.002));
  col *= 1.0 - 0.2 * crease; h -= crease * 0.00025; occ *= 1.0 - 0.3 * crease;
  float sock = g2(vec2(xl + 0.012, p.y - 0.003), 0.008) * front * (1.0 - marg);
  col = mix(col, col * vec3(0.84, 0.78, 0.82), sock * 0.4);
  float trough = smoothstep(0.0, -0.002, dL) * smoothstep(-0.012, -0.004, dL) * smoothstep(0.02, 0.006, abs(xl + 0.002)) * front;
  col = mix(col, col * vec3(0.90, 0.83, 0.87), trough * 0.4);
  float car = g2(vec2(xl + 0.0132, p.y + 0.0014), 0.0013) * smoothstep(0.0142, 0.0134, r);
  col = mix(col, col * vec3(0.95, 0.72, 0.70), car * 0.8); rough = mix(rough, 0.25, car);
  // a few fine lines at the outer corners
  float crow = pow(0.5 + 0.5 * sin(atan(p.y, xl - 0.016) * 9.0 + 2.0 * vn(p * 300.0)), 6.0) * smoothstep(0.016, 0.02, xl) * smoothstep(0.032, 0.022, xl) * smoothstep(0.009, 0.0, abs(p.y)) * front;
  h -= crow * 0.00005;
  // ---- eyebrows: thick at the inner end where the hairs grow upward, thinning to a tail combed outward
  float t = clamp((xl + 0.018) / 0.044, 0.0, 1.0);
  float yc = 0.0145 + 0.0055 * sin(t * 2.7) - 0.0020 * t * t;
  float hw = mix(0.0036, 0.0015, t * t);
  float by = p.y - yc;
  float shape = smoothstep(hw * 1.25, hw * 0.1, abs(by) + (by < 0.0 ? 0.0 : 0.0004)) * smoothstep(-0.0185, -0.0150, xl) * smoothstep(0.027, 0.021, xl) * smoothstep(-0.04, -0.06, p.z);
  vec2 bd = normalize(mix(vec2(0.35, 1.0), vec2(1.0, 0.25 - 0.6 * t), smoothstep(0.05, 0.3, t)));
  vec2 bq = vec2(xl, p.y);
  float along = dot(bq, bd), across = dot(bq, vec2(-bd.y, bd.x)), side = p.x > 0.0 ? 1.0 : 5.0;
  float str = vn(vec3(across * 1100.0, along * 170.0, side)), str2 = vn(vec3(across * 1700.0 + 3.0, along * 260.0, side + 2.0));
  float bcov = smoothstep(0.1, 0.6, shape * (0.6 + 0.55 * str) + 0.2 * (str2 - 0.5));
  vec3 browC = mix(hairC, col * 0.5, 0.18) * (0.75 + 0.45 * str2);
  col = mix(col, browC, bcov * 0.88);
  h += bcov * (0.00004 + 0.00005 * str); rough = mix(rough, 0.62, bcov);
  // ---- stubble: a cool shadow and fine grain over the beard area
  float yTop = -0.052 + 0.9 * max(0.0, ax - 0.022);
  float beard = smoothstep(0.0, -0.018, p.y - yTop) * smoothstep(-0.165, -0.13, p.y) * smoothstep(0.03, 0.006, p.z) * (1.0 - lipM) * (1.0 - nost);
  float stubble = uTint2.x;
  vec3 dots = vor(p * 1500.0);
  float bristle = (1.0 - smoothstep(0.12, 0.38, dots.x)) * beard * stubble;
  col = mix(col, col * vec3(0.78, 0.80, 0.84), beard * stubble * 0.32);
  col = mix(col, hairC * 0.85, bristle * 0.4);
  rough = mix(rough, 0.65, beard * stubble * 0.5);
  // ---- the scalp under the hair
  // (the lines wander a little, a few mm, so no edge is ruled)
  float hl = hairline(p), jit = vn(p * 700.0) - 0.5;
  vec3 vc = vor(p * 2600.0);
  float scalp = smoothstep(-0.002, 0.006, hl + 0.0015 * jit) * (uVar > 0.5 ? 1.0 : 0.0);
  vec3 buzz = mix(col * 0.75, hairC, 0.55 + 0.45 * (1.0 - smoothstep(0.05, 0.35, vc.x)));
  float strk = vn(vec3(p.x * 2600.0, p.y * 300.0, p.z * 2600.0));
  vec3 uhair = mix(col, hairC * (0.55 + 0.4 * strk), smoothstep(0.0, 0.008, hl + 0.002 * jit) * (0.78 + 0.22 * smoothstep(0.3, 0.6, strk)));
  // clipped hair round it: a buzz cut thins out over its last cm; a crest (mohawk) or an undercut has the sides
  // shaved to a soft even stubble with a clean edge; a fade runs from dense up top to bare skin over 2-3 cm
  float dens = 0.0;
  bool sides = uLine2.x > 0.0 || uLine3.x > 0.0;
  if (sides) {
    float e = hairlineFull(p) + 0.003 * jit;
    dens = uLine3.y > 0.0 ? smoothstep(0.0, 0.026, e) * (0.75 + 0.25 * smoothstep(uLine3.x - uLine3.y, uLine3.x, p.y)) : 0.7 * smoothstep(-0.001, 0.004, e);
  } else if (uVar > 0.5 && uVar < 1.5) {
    dens = smoothstep(-0.001, 0.01, hl + 0.003 * jit);
    scalp *= smoothstep(0.004, 0.014, hl + 0.003 * jit);
  }
  col = mix(clipped(col, hairC, vc, dens), uVar > 1.5 ? uhair : buzz, scalp);
  rough = mix(rough, 0.75, scalp);
  // ---- the fine surface: pores (most on the nose and cheeks), faint forehead lines
  vec3 c2 = vor(p * 2000.0 + 7.0);
  float pore = (1.0 - smoothstep(0.0, 0.22, c2.x)) * (0.5 + cheek + noseZ + tip);
  h -= pore * 0.000022 * (1.0 - lipM) + (1.0 - smoothstep(0.0, 0.1, vor(p * 900.0).y)) * 0.000018;
  h += (blot - 0.5) * 0.00004;
  float fl = pow(0.5 + 0.5 * sin(p.y * 6.2832 / 0.006 + 2.0 * vn(p * 60.0)), 8.0) * smoothstep(0.03, 0.04, p.y) * smoothstep(0.065, 0.05, p.y) * smoothstep(-0.05, -0.08, p.z) * (1.0 - scalp);
  h -= fl * 0.00005;
  occ = clamp(occ, 0.0, 1.0);
  return h;
}`;
// hair: strands combed out from the crown, darker at the roots
const HAIR_RECIPE = `
${HAIRLINE_GLSL}
float paint(vec3 p, vec3 n, out vec3 col, out float rough, out float occ, out float metal) {
  metal = 0.0; occ = vAO;
  // which way it's combed (uLine2.z): 0 out from the crown, 1 straight back, 2 out from the crown then down (long),
  // 3 curls, 4 braided rows front to back
  float mode = uLine2.z;
  vec3 whorl = vec3(0.012, 0.10, 0.045);
  vec3 dir = p - whorl; dir.y -= 0.03;
  if (mode > 0.5 && mode < 1.5) dir = mix(vec3(0.0, -0.35 * smoothstep(0.0, 0.1, p.z), 1.0), vec3(0.0, -1.0, 0.1), smoothstep(0.04, -0.01, p.y) * smoothstep(0.08, 0.11, p.z));   // (a ponytail hangs)
  if (mode > 1.5 && mode < 2.5) dir = mix(dir, vec3(0.0, -1.0, 0.15), smoothstep(0.06, 0.0, p.y));
  if (mode > 3.5 && mode < 4.5) dir = vec3(0.0, -0.2, 1.0);
  if (mode > 4.5 && mode < 5.5) dir = mix(dir, vec3(-0.8, -0.55, -0.1), smoothstep(-0.02, -0.07, p.z));   // 5: a fringe swept across
  if (mode > 5.5) dir = mix(p - vec3(0.0, 0.01, 0.01), vec3(0.0, -1.0, 0.0), smoothstep(0.06, -0.02, p.y));   // 6: locks
  dir -= n * dot(dir, n);
  if (length(dir) < 0.25) dir = cross(n, vec3(0.0, 1.0, 0.0)) + 0.3 * dir;   // (combed round where it faces the way it's combed: a bun)
  dir = normalize(dir + vec3(1e-5));
  // noise stretched along the combing direction: strands, finer strands, clumps
  vec3 q1 = p * 2600.0; q1 -= dir * dot(q1, dir) * 0.965;
  vec3 q2 = p * 900.0; q2 -= dir * dot(q2, dir) * 0.95;
  vec3 q3 = p * 260.0; q3 -= dir * dot(q3, dir) * 0.93;
  float s1 = vn(q1), s2 = vn(q2 + 4.0), clump = vn(q3 + 7.0);
  float k = 0.45 * s1 + 0.35 * s2 + 0.2 * clump;
  if (mode > 2.5 && mode < 3.5) {
    // curls: little rings, each lit on one side
    vec3 c = vor(p * 520.0), c2 = vor(p * 1100.0 + 3.0);
    float ring = smoothstep(0.08, 0.3, c.x) * smoothstep(0.75, 0.35, c.x), ring2 = smoothstep(0.1, 0.3, c2.x) * smoothstep(0.7, 0.35, c2.x);
    s1 = 0.55 * ring + 0.45 * ring2; s2 = ring; k = 0.3 + 0.7 * s1 * (0.7 + 0.3 * clump);
  }
  if (mode > 3.5 && mode < 4.5) {
    // cornrows: tight plaits in rows, scalp showing in the partings
    float rx = p.x / 0.019 + 0.5, fr = fract(rx), across = abs(fr - 0.5) * 2.0;
    float plait = fract(p.z / 0.007 + (fr - 0.5) * 1.6 * sign(fract(p.z / 0.014) - 0.5));
    float bump = sqrt(max(0.0, 1.0 - across * across)) * (0.65 + 0.35 * sin(plait * 6.2832));
    k = mix(k * 0.4, 0.35 + 0.65 * bump * (0.6 + 0.4 * s1), smoothstep(0.98, 0.8, across));
    s1 = k;
  }
  if (mode > 5.5) {   // locks: matted, twisted rope
    float tw = 0.5 + 0.5 * sin(dot(p, dir) * 1500.0 + 5.0 * vn(p * 300.0));
    k = k * 0.5 + 0.5 * tw * (0.6 + 0.4 * clump); s1 = k;
  }
  col = uTint * (0.45 + 0.95 * k);
  col = mix(col, uTint * 1.7 + 0.02, smoothstep(0.7, 0.9, s1) * 0.4);
  col *= 0.85 + 0.3 * smoothstep(0.3, 0.7, clump);
  rough = 0.42 + 0.25 * (1.0 - k) - 0.14 * uLine2.w;
  occ *= 0.75 + 0.25 * k;
  // the edge: tufts of strands, cut by the picture's alpha
  vec3 ps = p;   // (curls and an afro stand well off the scalp: read the hairline where they grow from)
  if (mode > 2.5 && mode < 3.5) ps = vec3(0.0, 0.01, 0.01) + (p - vec3(0.0, 0.01, 0.01)) * (0.1 / max(length(p - vec3(0.0, 0.01, 0.01)), 1e-4));
  float fringe = hairline(ps) + 0.0016 * (s2 - 0.5) + 0.0014 * (s1 - 0.5) + 0.0012 * (clump - 0.5) + 0.002 * (vn(p * 700.0) - 0.5);
  if (mode > 1.5 && mode < 2.5) fringe = max(fringe, min(0.09 - p.y, p.z - uLine4.y));   // the hanging part is all hair (behind where it starts to hang)
  if (uLine3.w > 0.0) fringe = max(fringe, length(p - vec3(0.0, 0.015, 0.012)) - uLine3.w);   // (or all that stands off the scalp)
  if (mode > 5.5) fringe = 1.0;   // (locks: all of it)
  if (uLine2.x > 0.0) fringe = max(fringe, length(p - vec3(0.0, 0.015, 0.012)) - 0.122);   // a crest: all hair once it stands off the scalp
  gCover = step(0.0, fringe);
  col *= 0.75 + 0.25 * smoothstep(0.0, 0.006, fringe);
  return (s1 * 0.6 + s2 * 0.4) * 0.0006 + clump * 0.0004;
}`;
let EYE_MAT = null, MOUTH_MAT = null, TEETH_MAT = null;
function eyeMaterial() {
  return EYE_MAT ??= (() => {
    // painted per texel from the direction on the ball: v = angle from the front pole (v = 0 at the top of
    // the picture), u = round the pole (u = 0.25 is up). Brown iris with fibres, a pale collarette and a
    // dark limbal ring; an off-white sclera, pinker toward the corners, in the shadow of the upper lid.
    const t = canvasTex(512, 256, (g, w, h) => {
      const img = g.createImageData(w, h), D = img.data;
      const hs = (i, j) => { let n = Math.imul(i * 374761393 + j * 668265263, 1274126177); n ^= n >>> 13; n = Math.imul(n, 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
      const vn1 = (x, j) => { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return hs(i, j) * (1 - s) + hs(i + 1, j) * s; };
      const vn2 = (x, y, j) => { const i = Math.floor(y), f = y - i, s = f * f * (3 - 2 * f); return vn1(x, i * 31 + j) * (1 - s) + vn1(x, (i + 1) * 31 + j) * s; };
      const IR = 0.53, PR = 0.19, mix = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const th = (y + 0.5) / h * Math.PI, ph = (x + 0.5) / w * Math.PI * 2, st = Math.sin(th);
        const X = -Math.cos(ph) * st, Y = Math.sin(ph) * st;
        let r, gg, b;
        if (th < IR + 0.03) {
          // iris: fibres running out from the pupil, darker crypts, the collarette, the limbal ring
          const k = th / IR, a = ph * 40;
          const fib = 0.55 * vn2(ph * 90, k * 5, 1) + 0.3 * vn2(ph * 190, k * 9, 2) + 0.15 * vn2(ph * 25, k * 3, 3);
          const crypt = ss(0.62, 0.8, vn2(ph * 22, k * 7, 4)) * ss(0.35, 0.5, k) * ss(0.95, 0.8, k);
          const coll = Math.exp(-(((k - 0.46 - 0.04 * (vn1(a * 0.25, 5) - 0.5)) / 0.07) ** 2));
          let base = [mix(128, 62, ss(0.3, 0.95, k)), mix(84, 38, ss(0.3, 0.95, k)), mix(42, 20, ss(0.3, 0.95, k))];
          const f = 0.62 + 0.62 * fib - 0.35 * crypt + 0.35 * coll;
          r = base[0] * f; gg = base[1] * f; b = base[2] * f;
          const limb = ss(0.78, 1.0, k); r = mix(r, 24, limb * 0.85); gg = mix(gg, 16, limb * 0.85); b = mix(b, 12, limb * 0.85);
          const pe = ss(PR / IR + 0.08, PR / IR, k); r = mix(r, 40, pe * 0.6); gg = mix(gg, 24, pe * 0.6); b = mix(b, 14, pe * 0.6);
          if (th < PR) { r = 6; gg = 5; b = 5; }
          else if (th < PR + 0.02) { const e = (th - PR) / 0.02; r = mix(6, r, e); gg = mix(5, gg, e); b = mix(5, b, e); }
          // blend into the sclera across the limbus
          if (th > IR) { const e = (th - IR) / 0.03; r = mix(r, 205, e); gg = mix(gg, 190, e); b = mix(b, 178, e); }
        } else {
          // sclera: off-white, greyer toward the back, pink toward the corners, with a few fine vessels
          const back = ss(0.6, 1.6, th), side = ss(0.45, 0.95, Math.abs(X));
          r = mix(234, 208, back); gg = mix(226, 192, back); b = mix(214, 180, back);
          r = mix(r, 222, side * 0.55); gg = mix(gg, 170, side * 0.55); b = mix(b, 160, side * 0.55);
          const vein = ss(0.86, 0.97, vn2(ph * 26, th * 9, 6) * 0.5 + vn2(ph * 70, th * 20, 7) * 0.5) * side * ss(0.6, 1.0, th);
          r = mix(r, 190, vein * 0.6); gg = mix(gg, 70, vein * 0.6); b = mix(b, 70, vein * 0.6);
          const lim = Math.exp(-(((th - IR - 0.05) / 0.06) ** 2)); r *= 1 - 0.12 * lim; gg *= 1 - 0.14 * lim; b *= 1 - 0.14 * lim;
        }
        // the upper lid's shadow across the top of the ball, the corners in shade
        const sh = (1 - 0.42 * ss(0.05, 0.6, Y)) * (1 - 0.22 * ss(0.55, 0.95, Math.abs(X)));
        const o = (y * w + x) * 4; D[o] = r * sh; D[o + 1] = gg * sh; D[o + 2] = b * sh; D[o + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    });
    return std({ map: t, roughness: 0.05, metalness: 0, envMapIntensity: 1.2 });
  })();
}
// the eyeball: a sphere with the cornea bulging out over the iris (so the highlight sits on a clear dome)
let EYE_GEO = null;
function eyeGeometry() {
  if (EYE_GEO) return EYE_GEO;
  const g = new THREE.SphereGeometry(EYE_R, 32, 24).rotateX(-Math.PI / 2), P = g.attributes.position, v = new V3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); const th = Math.acos(clamp(-v.z / EYE_R, -1, 1)), k = th / 0.62;
    if (k < 1) { v.multiplyScalar(1 + 0.0009 / EYE_R * (1 - k * k) ** 1.5); P.setXYZ(i, v.x, v.y, v.z); }
  }
  g.computeVertexNormals();
  return EYE_GEO = g;
}
// head looks: the paint is shared per (hair colour, hair style, stubble)
const headMaps = {};
function headTextures(style, hairHex, stubble) {
  const key = style + ':' + hairHex + ':' + stubble;
  if (headMaps[key]) return headMaps[key];
  if (!RENDERER) throw new Error('avatar.js: call initAvatar(renderer) before building heads');
  const cut = hairCut(style);
  return headMaps[key] = bake(headGeometry(), HEAD_RECIPE, ATLAS, { uTint: { value: new THREE.Color(hairHex) }, uTint2: { value: new THREE.Color(stubble, 0, 0) }, uVar: { value: cut.under }, ...cutUniforms(cut) });
}
const hairMaps = {};
function hairTextures(style, hairHex) {
  const key = style + ':' + hairHex;
  return hairMaps[key] ??= bake(hairGeometry(style), HAIR_RECIPE, 512, { uTint: { value: new THREE.Color(hairHex) }, ...cutUniforms(hairCut(style)) });
}
export const HAIR_STYLES = Object.keys(HAIR_CUTS);   // (see HAIR_CUTS: 'long' is a fuller, thicker crop; 'shoulder' is long hair)
export const HAIR_COLORS = [['Dark brown', 0x2a1a10], ['Black', 0x0e0c0b], ['Brown', 0x5a3a22], ['Blond', 0xb08a52], ['Red', 0x7a3418], ['Grey', 0x8a8580]];

// The fit of the accessories on this head (in its accessory frame, see accFrame below)
const REAL_FIT = {
  hat: { scale: v3(0.087 / 0.115, 0.104 / 0.115, 0.114 / 0.115), offset: v3(0, 0.047, 0.006) },
  eyeR: 0.096, templeX: 0.074, lobe: v3(0.074, -0.004, 0.016),
  sdf: (x, y, z) => headSDF(x, y - 0.03, z),     // the head's surface, in the accessory frame
};

// Build a head. opts: { hair: one of HAIR_STYLES, hairColor: hex, stubble: 0..1, tone: hex, items: [...] }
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
  const eyeGeo = eyeGeometry();
  const eyes = new THREE.Group();
  for (const s of [-1, 1]) { const e = new THREE.Mesh(eyeGeo, eyeMaterial()); e.position.set(s * EYE_C, 0, EYE_Z); e.rotation.y = -s * 0.04; eyes.add(e); }
  k.add(eyes);
  // the inside of the mouth: dark, with the upper teeth on the skull and the lower ones on the jaw
  MOUTH_MAT ??= std({ color: 0x2a0a0a, roughness: 0.8, envMapIntensity: 0.06, side: THREE.BackSide });
  // teeth: a rounded band with the gaps between the teeth drawn on (u runs round the arch, 0.5 = the front);
  // a shade darker than white, as they sit in the mouth's shadow
  TEETH_MAT ??= std({ map: canvasTex(256, 32, (g, w, h) => {
    g.fillStyle = '#d6cdbb'; g.fillRect(0, 0, w, h);
    const gaps = [0, 8.5, 15.5, 22.5].flatMap(m => m ? [0.5 - m / 49.5, 0.5 + m / 49.5] : [0.5]);
    for (const u of gaps) { const x = u * w, q = g.createLinearGradient(x - 3, 0, x + 3, 0); q.addColorStop(0, 'rgba(70,52,40,0)'); q.addColorStop(0.5, 'rgba(70,52,40,0.85)'); q.addColorStop(1, 'rgba(70,52,40,0)'); g.fillStyle = q; g.fillRect(x - 3, 0, 6, h); }
    const side = g.createLinearGradient(0, 0, w, 0); side.addColorStop(0, 'rgba(40,25,20,0.7)'); side.addColorStop(0.25, 'rgba(40,25,20,0)'); side.addColorStop(0.75, 'rgba(40,25,20,0)'); side.addColorStop(1, 'rgba(40,25,20,0.7)'); g.fillStyle = side; g.fillRect(0, 0, w, h);
  }), color: 0xbdb3a2, roughness: 0.32, envMapIntensity: 0.3 });
  const cave = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 10), MOUTH_MAT); cave.position.set(0, -0.069, -0.074); cave.scale.set(1.12, 0.85, 1.05); k.add(cave);
  const teethG = new THREE.TorusGeometry(0.021, 0.0032, 8, 24, Math.PI * 0.75).rotateX(Math.PI / 2).rotateY(Math.PI * 0.125 + Math.PI / 2).scale(1, 1.5, 0.95);
  const upT = new THREE.Mesh(teethG, TEETH_MAT); upT.position.set(0, -0.0630, -0.0675); k.add(upT);
  const loT = new THREE.Mesh(teethG, TEETH_MAT); loT.position.set(0, -0.0745 + 0.022, -0.0675 - 0.010); bones[2].add(loT);
  const meshes = [mesh, eyes, cave, upT, loT];
  // hair
  let hairMat = null;
  if (hairCut(style).thick) {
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
  ud.dispose = () => { skin.dispose(); hairMat?.dispose(); ud.undress?.(); mesh.skeleton.dispose(); };   // [mem]
  return root;
}
