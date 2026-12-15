// Ravenscourt's wine cellar: three brick vaults under the dining room. Down a stair behind a plank door
// in the kitchen, or down stone steps from the back lawn to a door in the foot of the house wall.
// (The engine has nothing below 0, but the house stands 3.45 m up on its hill: the cellar's floor is at
// 0.2 and the hill is solid everywhere else, so nothing had to change for it.)
// The bottles in the racks are real: take one out, throw it, shoot it. They smash.
import * as THREE from '../../vendor/three.module.js';
import { noise2, fbm, rng, pixels, PB, propMaterial } from '../props.js?v=64';
import { addWorldTexture } from '../mapkit.js?v=64';

const PI = Math.PI, TAU = PI * 2, HP = PI / 2, V3 = THREE.Vector3;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const inR = (r, x, z, p = 0) => x > r[0] - p && x < r[2] + p && z > r[1] - p && z < r[3] + p;
export const FL = 0.2, TOP = 3.1, G0 = 3.0, HF = 3.45;                 // the floor, the underside of the slab, the lawn, the house's ground floor
export const ROOM = [-17.6, -25.5, -6.4, -14.2];                       // the vaults
export const STAIR = [-23.0, -15.65, -17.6, -14.18];                   // the stair's cut, under the kitchen and the wall to the cellar
export const PASS = [-11.85, -26.0, -10.75, -25.5];                    // the way through the house's foot
export const WELL = [-16.0, -27.7, -10.4, -26.0];                      // the outside steps
export const HOLES = [ROOM, STAIR, PASS, WELL];
const ST_N = 16, ST_D = 0.265, ST_H = (HF - FL) / ST_N, OUT_N = 14, OUT_D = 0.28;

addWorldTexture('m_brick', 1.35, 512, (g, w, h, r) => {   // old handmade brick, limewashed once, sooty and damp
  const n = noise2(931), rows = 18, rh = h / rows, bw = w / 6, t = Array.from({ length: rows * 14 }, () => [0.72 + r() * 0.5, r(), r()]);
  pixels(g, w, h, (u, v, x, y) => {
    const j = Math.floor(y / rh), hd = j & 1, W = hd ? bw / 2 : bw, xx = (x + (hd ? W / 2 : 0)) % w, i = Math.floor(xx / W), wob = (n(x * 0.12, y * 0.12, 62) - 0.5) * 3, ex = Math.min(xx - i * W, (i + 1) * W - xx) + wob * 0.5, ey = Math.min(y - j * rh, (j + 1) * rh - y) + wob * 0.4;
    const a = fbm(u, v, 5, 5, n), gr = n(x * 0.9, y * 0.9, 461), [k0, hu, li] = t[j * 14 + i % 12], lime = Math.max(0, fbm(u, v, 3, 4, noise) - 0.5 + (li - 0.6) * 0.25) * 2.2;
    if (ex < 1.6 || ey < 1.5) { const k = 0.62 + a * 0.5 + (gr - 0.5) * 0.2; return [128 * k, 118 * k, 102 * k]; }
    const k = k0 * (0.72 + a * 0.5) + (gr - 0.5) * 0.16, e = ex < 4 || ey < 4 ? 0.86 : 1; let c = [(132 + hu * 20) * k * e, (92 + hu * 16) * k * e, (74 + hu * 10) * k * e]; const q = clamp(lime + 0.1, 0, 0.7); c = c.map((v2, m) => v2 * (1 - q) + [176, 168, 150][m] * (0.75 + a * 0.4) * q); return c.map(v2 => clamp(v2, 0, 255));
  });
});
const noise = noise2(932);

// ------------------------------------------------------------------ the diggings
// cut(r, holes, f): f(x0, z0, x1, z1) for every piece of r that isn't a hole
export function cut(r, holes, f) {
  const H = holes.filter(s => s[2] > r[0] && s[0] < r[2] && s[3] > r[1] && s[1] < r[3]), U = (a, b, l) => [...new Set([a, b, ...l.filter(v => v > a && v < b)])].sort((p, q) => p - q);
  const X = U(r[0], r[2], H.flatMap(s => [s[0], s[2]])); let runs = [];
  for (let i = 0; i + 1 < X.length; i++) { const m = (X[i] + X[i + 1]) / 2, hs = H.filter(s => m > s[0] && m < s[2]), Z = U(r[1], r[3], hs.flatMap(s => [s[1], s[3]])); for (let j = 0; j + 1 < Z.length; j++) { const z = (Z[j] + Z[j + 1]) / 2; if (!hs.some(s => z > s[1] && z < s[3])) runs.push([X[i], Z[j], X[i + 1], Z[j + 1]]); } }
  for (const q of runs) f(...q);
}
export const below = p => inR(ROOM, p.x, p.z, 0.3) && p.y < TOP + 0.2 || inR(STAIR, p.x, p.z, 0.05) && p.y < HF + 1.2 || inR(PASS, p.x, p.z, 0.02) && p.y < TOP;
export const inWell = (x, z) => inR(WELL, x, z);
// the height of the outside steps (smoothed), for rain and drips
export const wellY = x => clamp(G0 - (x - WELL[0]) / OUT_D * 0.2, FL, G0);

export function digSolids(k) {   // floors to stand on, and the slab over the vaults
  const s = (r, y0, y1, o) => { const b = k.solid(r[0], y0, r[1], r[2], y1, r[3], o); b.ground = true; return b; };
  for (const r of HOLES) s(r, 0, FL, { shadow: false });
  s(ROOM, TOP, HF); s([-18.1, STAIR[1], STAIR[2], STAIR[3] + 0.0], TOP, HF); s(PASS, 2.2, HF);
}

// ------------------------------------------------------------------ the building
export function buildCellar(k, A) {
  const B = k.bucket('m_brick'), TMb = 1.35, r = rng(4711), R = (a, b) => a + (b - a) * r();
  const damp = (x, y, z) => { const q = 0.86 + 0.3 * fbm(((x * 0.11) % 1 + 1) % 1, (((z + y) * 0.11) % 1 + 1) % 1, 3, 3, noise), lo = clamp(1 - (y - FL) / 0.7, 0, 1); return [q * (1 - lo * 0.34), q * (1 - lo * 0.3), q * (1 - lo * 0.32)]; };
  // a sheet of brick from a grid of points P[j][i] with a normal each; uv in metres
  const sheet = (P, N, UV) => { const b = B.n, h = P.length, w = P[0].length; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = P[j][i]; B.v(...p, ...N[j][i], UV[j][i][0] / TMb, UV[j][i][1] / TMb, damp(...p)); }
    const e1 = [0, 1, 2].map(c => P[0][1][c] - P[0][0][c]), e2 = [0, 1, 2].map(c => P[1][0][c] - P[0][0][c]), n = N[0][0], c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], f = c[0] * n[0] + c[1] * n[1] + c[2] * n[2] < 0;
    for (let j = 0; j + 1 < h; j++) for (let i = 0; i + 1 < w; i++) { const a = b + j * w + i, q = a + w; if (f) B.I.push(a, q, a + 1, a + 1, q, q + 1); else B.I.push(a, a + 1, q, a + 1, q + 1, q); } };
  const flat = (x0, y0, z0, x1, y1, z1, n, st = 0.5) => {   // a flat upright (or level) piece
    const X = Math.abs(x1 - x0) > 1e-4, Z = Math.abs(z1 - z0) > 1e-4, Y = Math.abs(y1 - y0) > 1e-4, lu = Y ? (X ? x1 - x0 : z1 - z0) : x1 - x0, lv = Y ? y1 - y0 : z1 - z0; if (Math.abs(lu) < 1e-3 || Math.abs(lv) < 1e-3) return; const nu = Math.max(1, Math.ceil(Math.abs(lu) / st)), nv = Math.max(1, Math.ceil(Math.abs(lv) / st)), P = [], N = [], U = [];
    for (let j = 0; j <= nv; j++) { P.push([]); N.push([]); U.push([]); for (let i = 0; i <= nu; i++) { const s = i / nu, t = j / nv, p = Y ? (X ? [x0 + lu * s, y0 + lv * t, z0] : [x0, y0 + lv * t, z0 + lu * s]) : [x0 + lu * s, y0, z0 + lv * t]; P[j].push(p); N[j].push(n); U[j].push(Y ? [X ? p[0] : p[2], p[1]] : [p[0], p[2]]); } }
    sheet(P, N, U);
  };
  const VS = 2.3, VC = 3.08, aisles = [[-17.7, -14.2], [-21.6, -18.1], [-25.5, -22.0]], [x0, , x1] = ROOM;
  // the vaults
  for (const [za, zb] of aisles) {
    const c = (za + zb) / 2, h = (zb - za) / 2, n = 14, nx = 18, P = [], N = [], U = []; let arc = 0, last = null;
    for (let j = 0; j <= n; j++) { const a = PI * j / n, z = c - Math.cos(a) * h, y = VS + Math.sin(a) * (VC - VS), ny = -Math.sin(a) / (VC - VS), nz = Math.cos(a) / h, l = Math.hypot(ny, nz); if (last) arc += Math.hypot(z - last[0], y - last[1]); last = [z, y]; P.push([]); N.push([]); U.push([]); for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx; P[j].push([x, y, z]); N[j].push([0, ny / l, nz / l]); U[j].push([x, arc]); } }
    sheet(P, N, U);
    for (const [z, e] of [[za, 1], [zb, -1]]) k.solid(x0, 2.62, z, x1, TOP, z + e * 0.28, { shadow: false });
  }
  // the outer walls: south, north (with the way out), west (with the stair), east
  flat(x0, FL, -14.2, x1, VS, -14.2, [0, 0, -1]);
  flat(x0, FL, -25.5, PASS[0], VS, -25.5, [0, 0, 1]); flat(PASS[2], FL, -25.5, x1, VS, -25.5, [0, 0, 1]); flat(PASS[0], 2.2, -25.5, PASS[2], VS, -25.5, [0, 0, 1]);
  flat(x1, FL, -25.5, x1, TOP, -14.2, [-1, 0, 0]);
  const OZ0 = -15.5, OZ1 = -14.36, OY = 2.42;   // the opening at the stair's foot
  flat(x0, FL, -25.5, x0, TOP, OZ0, [1, 0, 0]); flat(x0, FL, OZ1, x0, TOP, -14.18, [1, 0, 0]); flat(x0, OY, OZ0, x0, TOP, OZ1, [1, 0, 0]);
  const xw = x0 - 0.3; flat(xw, FL, STAIR[1], xw, TOP, OZ0, [-1, 0, 0]); flat(xw, FL, OZ1, xw, TOP, STAIR[3], [-1, 0, 0]); flat(xw, OY, OZ0, xw, TOP, OZ1, [-1, 0, 0]); flat(xw, OY, OZ0, x0, OY, OZ1, [0, -1, 0]); flat(xw, FL, OZ0, x0, OY, OZ0, [0, 0, 1]); flat(xw, FL, OZ1, x0, OY, OZ1, [0, 0, -1]);
  for (const [a, b] of [[STAIR[1], OZ0], [OZ1, STAIR[3]]]) k.solid(xw, FL, a, x0, TOP, b); k.solid(xw, OY, OZ0, x0, TOP, OZ1);
  k.det.box('oldwood', 0x7a5c40, 0.34, 0.16, 1.5, { x: x0 - 0.15, y: OY + 0.07, z: (OZ0 + OZ1) / 2, b: 0.01 });   // an oak lintel
  // the two arcades: piers and low arches
  const piers = [[-17.6, -17.3], [-14.1, -13.6], [-10.4, -9.9], [-6.7, -6.4]], AS = 1.7, AC = 2.2;
  for (const c of [-17.9, -21.8]) {
    for (const [a, b] of piers) { for (const e of [1, -1]) flat(a, FL, c + e * 0.2, b, VS, c + e * 0.2, [0, 0, e]); if (a > x0) flat(a, FL, c - 0.2, a, AS, c + 0.2, [-1, 0, 0]); if (b < x1) flat(b, FL, c - 0.2, b, AS, c + 0.2, [1, 0, 0]); k.solid(a, FL, c - 0.2, b, TOP, c + 0.2); k.det.box('stone', 0x8a8478, b - a + (a > x0 && b < x1 ? 0.08 : 0.04), 0.14, 0.48, { x: a > x0 && b < x1 ? (a + b) / 2 : a > x0 ? a + (b - a) / 2 - 0.02 : b - (b - a) / 2 + 0.02, y: FL + 0.07, z: c, b: 0.012 }); }
    for (let i = 0; i + 1 < piers.length; i++) {
      const a = piers[i][1], b = piers[i + 1][0], m = (a + b) / 2, h = (b - a) / 2, n = 14, S = [[], []], SN = [[], []], SU = [[], []]; let arc = 0, last = null;
      const F = [1, -1].map(e => ({ e, P: [[], []], N: [[], []], U: [[], []] }));
      for (let j = 0; j <= n; j++) { const t = PI * j / n, x = m - Math.cos(t) * h, y = AS + Math.sin(t) * (AC - AS), nx = Math.cos(t) / h, ny = -Math.sin(t) / (AC - AS), l = Math.hypot(nx, ny); if (last) arc += Math.hypot(x - last[0], y - last[1]); last = [x, y]; for (const q of [0, 1]) { S[q].push([x, y, c + (q ? 0.2 : -0.2)]); SN[q].push([nx / l, ny / l, 0]); SU[q].push([q * 0.4, arc]); } for (const f of F) { f.P[0].push([x, y, c + f.e * 0.2]); f.P[1].push([x, VS, c + f.e * 0.2]); for (const q of [0, 1]) { f.N[q].push([0, 0, f.e]); f.U[q].push([x, q ? VS : y]); } } }
      sheet(S, SN, SU); for (const f of F) sheet(f.P, f.N, f.U);
      k.solid(a, AC, c - 0.2, b, TOP, c + 0.2); for (const [p, q] of [[a, a + 0.3], [b - 0.3, b]]) k.solid(p, AS + 0.2, c - 0.2, q, AC, c + 0.2, { shadow: false });
    }
  }
  // the floor: worn flags; the thresholds
  k.floor(...ROOM, 'm_flag', { y: FL, step: 0.4, tint: [0.92, 0.86, 0.78] }); k.floor(...PASS, 'm_flag', { y: FL, step: 0.5, tint: 0.8 });
  const footX = STAIR[0] + ST_D * (ST_N - 1); k.floor(footX, STAIR[1], x0, STAIR[3], 'm_flag', { y: FL, step: 0.5, tint: [0.92, 0.86, 0.78] });
  // the kitchen stair: stone treads down to the east between brick walls
  for (let i = 0; i < ST_N - 1; i++) { const x = STAIR[0] + i * ST_D, y = HF - (i + 1) * ST_H; k.box(x, FL, STAIR[1], x + ST_D, y, STAIR[3], 'm_flag', { faces: 'YX', step: 0.4, tint: [1.0, 0.94, 0.86], collide: false }); const b = k.solid(x, 0, STAIR[1], x + ST_D, y, STAIR[3], { shadow: false }); b.ground = true; }
  flat(STAIR[0], HF - ST_H, STAIR[1], STAIR[0], HF, STAIR[3], [1, 0, 0]);
  flat(STAIR[0], FL, STAIR[1], x0 - 0.3, HF, STAIR[1], [0, 0, 1]); flat(STAIR[0], FL, STAIR[3], x0 - 0.3, HF, STAIR[3], [0, 0, -1]);
  flat(-18.1, TOP, STAIR[1], -18.1, HF, STAIR[3], [-1, 0, 0]); flat(-18.1, TOP, STAIR[1], x0 - 0.3, TOP, STAIR[3], [0, -1, 0]);
  const rail = (pts, posts, z) => { k.det.tube('iron', 0x1c1c1c, pts, 0.016, { seg: 6, n: Math.max(2, pts.length) }); for (const [x, y] of posts) k.det.box('iron', 0x1c1c1c, 0.02, 0.02, 0.07, { x, y: y - 0.02, z, b: 0 }); };
  rail([[STAIR[0] + 0.1, HF + 0.85, STAIR[1] + 0.07], [footX, FL + 1.0, STAIR[1] + 0.07], [x0 - 0.5, FL + 1.0, STAIR[1] + 0.07]], [0.4, 1.6, 2.8, 3.7].map(d => [STAIR[0] + d, HF + 0.85 - (d - 0.1) * (HF - FL - 0.15) / (footX - STAIR[0] - 0.1)]), STAIR[1] + 0.035);

  // ---- outside: the stone-lined cut beside the house, steps down from the lawn
  const ash = (a, b, c, d, e, f, n, uv) => k.rect('m_ashlar', [a, b, c], d, e, n, uv, { step: 0.7, tint: 0.66 });
  ash(WELL[0], FL, WELL[3], [PASS[0] - WELL[0], 0, 0], [0, 2.75 - FL, 0], 0, [0, 0, -1], (x, y) => [-x, y]); ash(PASS[2], FL, WELL[3], [WELL[2] - PASS[2], 0, 0], [0, 2.75 - FL, 0], 0, [0, 0, -1], (x, y) => [-x, y]); ash(PASS[0], 2.2, WELL[3], [PASS[2] - PASS[0], 0, 0], [0, 0.55, 0], 0, [0, 0, -1], (x, y) => [-x, y]);
  ash(WELL[0], FL, WELL[1], [WELL[2] - WELL[0], 0, 0], [0, G0 - FL, 0], 0, [0, 0, 1], (x, y) => [x, y]); ash(WELL[2], FL, WELL[1], [0, 0, WELL[3] - WELL[1]], [0, 2.75 - FL, 0], 0, [-1, 0, 0], (x, y, z) => [z, y]);
  k.rect('m_ashlar', [WELL[0], 2.7, -26.21], [WELL[2] - WELL[0], 0, 0], [0, 0, 0.21], [0, -1, 0], (x, y, z) => [x, z], { step: 0.8, tint: 0.5 });   // the underside of the house's plinth
  k.floor(WELL[0] + OUT_D * (OUT_N - 1), WELL[1], WELL[2], WELL[3], 'm_flag', { y: FL, step: 0.5, tint: 0.85 });
  for (let i = 0; i < OUT_N - 1; i++) { const x = WELL[0] + i * OUT_D, y = G0 - (i + 1) * 0.2; k.box(x, FL, WELL[1], x + OUT_D, y, WELL[3], 'm_flag', { faces: 'YX', step: 0.5, tint: 0.9, collide: false }); const b = k.solid(x, 0, WELL[1], x + OUT_D, y, WELL[3], { shadow: false }); b.ground = true; }
  k.rect('m_flag', [WELL[0], G0 - 0.2, WELL[1]], [0, 0.2, 0], [0, 0, WELL[3] - WELL[1]], [1, 0, 0], (x, y, z) => [z, y], { step: 0.5, tint: 0.8 });
  // its coping, and iron rails to keep you out of it
  k.box(WELL[0] - 0.12, 2.9, -28.02, WELL[2], G0 + 0.13, WELL[1] + 0.03, 'm_dress', { faces: 'xXYzZ', step: 0.8, tint: 0.8, collide: false }); { const b = k.solid(WELL[0] - 0.12, 0, -28.02, WELL[2], G0 + 0.13, WELL[1], { shadow: false }); b.ground = true; }
  for (let i = 0; i <= 5; i++) { const x = WELL[0] + 0.1 + i * (WELL[2] - WELL[0] - 0.2) / 5; k.det.box('iron', 0x181818, 0.035, 0.98, 0.035, { x, y: G0 + 0.6, z: -27.86, b: 0.003 }); k.det.sphere('iron', 0x181818, 0.035, { x, y: G0 + 1.11, z: -27.86, ws: 6, hs: 4 }); }
  for (const y of [0.28, 1.02]) k.det.box('iron', 0x181818, WELL[2] - WELL[0] - 0.2, 0.026, 0.03, { x: (WELL[0] + WELL[2]) / 2, y: G0 + y, z: -27.86, b: 0 });
  for (let x = WELL[0] + 0.23; x < WELL[2] - 0.12; x += 0.135) k.det.box('iron', 0x181818, 0.014, 0.74, 0.014, { x, y: G0 + 0.65, z: -27.86, b: 0 });
  k.solid(WELL[0], G0, -27.92, WELL[2], G0 + 1.05, -27.8, { shadow: false });
  rail([[WELL[0], G0 + 0.9, -27.62], [WELL[0] + OUT_D * 13, FL + 1.0, -27.62], [WELL[2] - 0.4, FL + 1.0, -27.62]], [0.3, 1.5, 2.7, 3.6, 4.7].map(d => [WELL[0] + d, d < 3.64 ? G0 + 0.9 - d * 0.742 : FL + 1.0]), -27.66);
  // the door at the foot: thick planks in an oak frame; a lantern beside it
  A.doorIn(k, true, -25.75, 0.5, A.door((PASS[0] + PASS[2]) / 2, PASS[2] - PASS[0], FL, 2.0, { style: 'plank', tint: 0x7a6a58, casing: 0x4a4238, stone: true, flip: true }), {});
  lantern(k, WELL[2] - 0.12, 2.25, -26.8, 1.5, 6, [1, 0]);
  k.decal('drain', -11.6, FL, -27.2, 'floor', 0.42, 0.42); k.decal('water', -11.4, FL, -26.9, 'floor', 1.5, 1.1, 0.4, 0.6); k.decal('damp', -14, 1.9, -27.7, '+z', 1.8, 1.4, 0, 0.7);

  // ---- light: a few caged lamps under the vaults, not enough of them
  for (const [x, z] of [[-15.7, -15.95], [-8.3, -15.95], [-12, -19.85], [-15.7, -23.75], [-8.3, -23.75]]) { k.det.box('iron', 0x1c1c1c, 0.008, VC - 2.62, 0.008, { x, y: (VC + 2.62) / 2, z, b: 0 }); lantern(k, x, 2.48, z, z === -19.85 ? 3.4 : 2.7, 6.2); }
  k.lamp(-8.9, 2.1, -19.9, 0xffb870, 1.9, 4.8); k.lamp(-16.0, 2.1, -20.4, 0xffb870, 1.45, 4.4);
  lantern(k, -19.6, 2.45, STAIR[3] - 0.1, 1.5, 4.6, [0, 1]);

  // ---- the racks, the casks, the table
  rackRun(k, r, -17.15, -14.3, -25.5, 1); rackRun(k, r, -10.2, -6.75, -25.5, 1); rackRun(k, r, -16.35, -11.9, -14.2, -1); rackRun(k, r, -11.5, -8.2, -14.2, -1);
  const cask = (x, y, z, o = {}) => barrel(k, x, y, z, o);
  for (const [z, y] of [[-21.15, 0], [-20.4, 0], [-19.65, 0], [-18.9, 0], [-20.77, 1], [-20.02, 1], [-19.27, 1]]) cask(-6.98, FL + 0.46 + y * 0.655, z, { tap: !y, dx: R(-0.03, 0.03) });
  for (const x of [-7.25, -6.72]) k.det.box('oldwood', 0x6a5038, 0.12, 0.12, 2.95, { x, y: FL + 0.06, z: -20.02, b: 0.008 });
  k.solid(-7.5, FL, -21.55, -6.4, FL + 1.45, -18.5, { shadow: false });
  for (const [x, z] of [[-7.0, -17.05], [-7.0, -16.3], [-7.75, -17.1]]) { barrel(k, x, FL + 0.47, z, { up: true }); } k.solid(-7.35, FL, -17.4, -6.62, FL + 0.96, -15.95, { shadow: false }); k.solid(-8.1, FL, -17.4, -7.35, FL + 0.96, -16.75, { shadow: false });
  k.det.lathe('chrome', 0xc8a050, [[0.0, 0], [0.07, 0], [0.075, 0.012], [0.02, 0.03], [0.016, 0.09], [0.03, 0.1], [0, 0.1]], { x: -7.0, y: FL + 0.945, z: -16.3, seg: 12 }); k.det.cyl('plain', 0xe8dcc0, 0.014, 0.12, { x: -7.0, y: FL + 1.04, z: -16.3, seg: 8 }); k.det.box('plain', 0xffc070, 0.012, 0.03, 0.012, { x: -7.0, y: FL + 1.178, z: -16.3, ry: 0.78, b: 0, glow: 4 }); k.lamp(-7.15, FL + 1.25, -16.3, 0xffb060, 0.8, 3.2);
  // the west end of the middle vault: cases, and the cellarman's bench with his books
  crate(k, -17.2, FL, -20.9, 0.06); crate(k, -17.18, FL + 0.31, -20.88, -0.05); crate(k, -17.15, FL, -20.28, 0.02, true); crate(k, -16.6, FL, -21.15, 1.5); k.solid(-17.5, FL, -21.3, -16.95, FL + 0.6, -19.98, { shadow: false }); k.solid(-16.85, FL, -21.4, -16.3, FL + 0.3, -20.9, { shadow: false });
  A.table(k, -17.2, FL, -18.85, 0.62, 1.1, 0.84, 0, 0x9a7a5a); k.det.box('vinyl', 0x5a2a20, 0.24, 0.045, 0.34, { x: -17.22, y: FL + 0.865, z: -18.7, ry: 0.2, b: 0.004 }); k.det.box('paper', 0xe8dcc0, 0.22, 0.02, 0.32, { x: -17.18, y: FL + 0.9, z: -18.69, ry: 0.2, b: 0.002 }); A.candelabra(k, -17.36, FL + 0.84, -19.18, 1, true);
  // the tasting table
  A.table(k, -12, FL, -19.85, 2.3, 0.82, 0.8, 0, 0xa88a68); A.bench(k, -12, FL, -19.12, 1.9); A.bench(k, -12, FL, -20.58, 1.9);
  // what's under them is in shade (the tops only: a solid block would light the floor beneath and throw its shadow out in front), and darkest round the feet
  k.shade(-13.15, FL + 0.72, -20.26, -10.85, FL + 0.8, -19.44); for (const z of [-19.12, -20.58]) k.shade(-12.95, FL + 0.4, z - 0.14, -11.05, FL + 0.46, z + 0.14);
  k.decal('oil', -12, FL, -19.85, 'floor', 3.0, 1.5, 0, 0.4); for (const z of [-19.12, -20.58]) { k.decal('oil', -12, FL, z, 'floor', 2.5, 0.6, 0, 0.32); for (const e of [-1, 1]) k.decal('oil', -12 + e * 0.75, FL, z, 'floor', 0.26, 0.5, 0, 0.55); } for (const a of [-1, 1]) for (const b of [-1, 1]) k.decal('oil', -12 + a * 1.07, FL, -19.85 + b * 0.33, 'floor', 0.24, 0.24, 0, 0.55);
  const ty = FL + 0.8; A.candelabra(k, -12.05, ty, -19.86, 3, true);
  const glass = (x, z, wine) => { k.det.lathe('glass', 0xd8e0e0, [[0.032, 0], [0.034, 0.003], [0.005, 0.008], [0.0045, 0.07], [0.012, 0.08], [0.033, 0.105], [0.038, 0.135], [0.033, 0.17]], { x, y: ty, z, seg: 10 }); if (wine) k.det.lathe('plain', 0x4a0c14, [[0, 0.084], [0.012, 0.084], [0.034, 0.112], [0.0355, 0.122], [0, 0.122]], { x, y: ty, z, seg: 10 }); };
  for (const [x, z, w] of [[-12.6, -19.62, 1], [-12.52, -20.1, 0], [-11.5, -19.6, 1], [-11.3, -20.08, 1], [-11.62, -20.02, 0]]) glass(x, z, w);
  k.det.lathe('glass', 0x8a3038, [[0, 0.002], [0.075, 0], [0.095, 0.02], [0.088, 0.06], [0.03, 0.14], [0.02, 0.2], [0.036, 0.235]], { x: -11.95, y: ty, z: -19.56, seg: 14 });   // a decanter
  k.det.box('wood2', 0xc09a68, 0.34, 0.02, 0.2, { x: -12.95, y: ty + 0.01, z: -19.9, ry: 0.15, b: 0.004 }); k.det.ext('plain', 0xe0b860, [[0, 0], [0.11, 0], [0.11, 0.06], [0, 0.06]], 0.09, { x: -13.0, y: ty + 0.02, z: -19.88, ry: 0.4 }); k.det.sphere('wood', 0xc08a4a, 0.07, { x: -12.86, y: ty + 0.06, z: -19.93, ws: 10, hs: 7, sy: 0.62, sz: 0.75 });   // cheese and a loaf
  // the loose ones: on the table, the casks and the bench
  for (const [x, z, w] of [[-12.35, -19.72, 0], [-11.75, -19.98, 1], [-11.18, -19.75, 0], [-12.75, -20.12, 1]]) SPOTS.push({ x, y: ty, z, k: w, up: true });
  for (const [x, y, z, w] of [[-7.78, FL + 0.945, -17.05, 0], [-7.0, FL + 0.945, -17.12, 1], [-17.3, FL + 0.84, -18.5, 1], [-17.05, FL + 0.84, -19.05, 0]]) SPOTS.push({ x, y, z, k: w, up: true });
  // age: webs, damp, spills
  for (const [x, y, z, f, w, rt] of [[-17.45, 2.2, -25.35, '+x', 0.7, 0], [-6.5, 2.4, -25.2, '-x', 0.8, HP], [-6.45, 2.5, -18.3, '-x', 0.7, 0.4], [-13.9, 2.1, -17.7, '-z', 0.0, 0]]) if (w) k.decal('web', x < -17 ? x0 : x, y, z, f, w, w, rt, 0.8);
  for (const [x, z, w, kd] of [[-7.9, -20.3, 0.9, 'water'], [-12.8, -23.4, 1.6, 'damp'], [-9.4, -16.2, 1.3, 'damp'], [-15.2, -19.6, 1.4, 'grime'], [-11.3, -24.6, 1.4, 'mud']]) k.decal(kd, x, FL, z, 'floor', w, w * 0.8, R(0, 6), 0.55);
  for (const [x, y, z, f, w] of [[-16.2, 1.4, -21.6, '+z', 1.2], [-9, 1.3, -25.5, '+z', 1.4], [-6.4, 1.2, -23.2, '-x', 1.6], [-12.6, 1.5, -14.2, '-z', 1.5]]) if (f !== '+z' || z < -22) k.decal('damp', x, y, z, f, w, w, 0, 0.6);
  k.decal('web', -22.6, HF + 2.2, STAIR[1] + 0.0, '+z', 0.6, 0.6, 0, 0.6);
}
function lantern(k, x, y, z, power, radius, wall) {
  k.det.box('plain', 0xffc880, 0.075, 0.12, 0.075, { x, y, z, b: 0.01, glow: 1.9 }); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.det.box('iron', 0x1a1a1a, 0.008, 0.18, 0.008, { x: x + a * 0.055, y, z: z + b * 0.055, b: 0 });
  for (const e of [-1, 1]) k.det.box('iron', 0x1a1a1a, 0.13, 0.014, 0.13, { x, y: y + e * 0.09, z, b: 0.002 }); k.det.lathe('iron', 0x1a1a1a, [[0.075, 0], [0.02, 0.05], [0, 0.055]], { x, y: y + 0.095, z, seg: 4, rot: PI / 4 });
  if (wall) k.det.box('iron', 0x1a1a1a, wall[0] ? 0.12 : 0.02, 0.02, wall[1] ? 0.12 : 0.02, { x: x + wall[0] * 0.06, y: y + 0.12, z: z + wall[1] * 0.06, b: 0 });
  k.lamp(x - (wall?.[0] ?? 0) * 0.12, y - 0.04, z - (wall?.[1] ?? 0) * 0.12, 0xffbc78, power * 1.25, radius);
}
function barrel(k, x, y, z, o = {}) {   // a cask, on its side (its head to the west) or standing
  const P = [[0, -0.43], [0.262, -0.43], [0.268, -0.47], [0.288, -0.47], [0.318, -0.25], [0.333, 0], [0.318, 0.25], [0.288, 0.47], [0.268, 0.47], [0.262, 0.43], [0, 0.43]], q = o.up ? {} : { rz: HP }, X = x + (o.dx ?? 0);
  k.det.lathe('wood', 0x9a7248, P, { x: X, y, z, seg: 16, swap: true, ...q }); for (const [h, r] of [[-0.44, 0.294], [-0.31, 0.314], [-0.12, 0.332], [0.12, 0.332], [0.31, 0.314], [0.44, 0.294]]) k.det.lathe('iron', 0x4a4642, [[r - 0.004, -0.02], [r + 0.004, -0.02], [r + 0.004, 0.02], [r - 0.004, 0.02]], o.up ? { x: X, y: y + h, z, seg: 16 } : { x: X - h, y, z, seg: 16, ...q });
  if (!o.up) { k.det.cyl('wood2', 0xb89468, 0.02, 0.02, { x: X - 0.44, y: y + 0.02, z, seg: 8, rz: HP }); if (o.tap) { k.det.rod('chrome', 0xc09048, 0.012, 0.13, { x: X - 0.5, y: y - 0.2, z }); k.det.box('chrome', 0xc09048, 0.02, 0.05, 0.02, { x: X - 0.555, y: y - 0.215, z, b: 0.003 }); k.det.box('chrome', 0xc09048, 0.012, 0.03, 0.06, { x: X - 0.52, y: y - 0.165, z, b: 0.003 }); } }
}
function crate(k, x, y, z, ry, open) {   // a wooden case of a dozen
  const W = 0.5, D = 0.36, h = 0.29, c = Math.cos(ry), s = Math.sin(ry), at = (a, b) => ({ x: x + a * c + b * s, z: z - a * s + b * c, ry }), t = 0.014, col = 0xd8b888;
  for (const e of [-1, 1]) { k.det.box('wood', col, W, h, t, { ...at(0, e * D / 2), y: y + h / 2, b: 0 }); k.det.box('wood', col, t, h, D - t, { ...at(e * (W / 2 - t / 2), 0), y: y + h / 2, b: 0 }); } k.det.box('wood', col, W - t, t, D - t, { ...at(0, 0), y: y + t / 2, b: 0 });
  if (!open) k.det.box('wood', col, W + 0.006, t, D + 0.01, { ...at(0, 0), y: y + h + t / 2, b: 0 }); else { k.det.box('fabric', 0xc8b070, W - 0.04, 0.08, D - 0.04, { ...at(0, 0), y: y + 0.13, b: 0.02 }); for (let i = 0; i < 3; i++) { const p = at(-0.15 + i * 0.15, 0.05); SPOTS.push({ x: p.x, y: y + 0.015, z: p.z, k: i & 1, up: true }); } }
  k.det.box('plain', 0x5a2018, 0.2, 0.09, 0.004, { ...at(0, D / 2 + t / 2 + 0.001), y: y + h * 0.55, b: 0 });
}
const CELL = 0.125, ROWS = 11;
function rackRun(k, r, xa, xb, zw, e) {   // pigeonholes against a wall at z = zw, facing e
  const n = Math.round((xb - xa) / CELL), D = 0.27, y0 = FL + 0.1, zc = zw + e * (D / 2 + 0.02), H = ROWS * CELL, W = n * CELL, xm = xa + W / 2, col = 0x8a6848;
  for (let i = 0; i <= n; i++) k.det.box('oldwood', col, i % 8 === 0 || i === n ? 0.03 : 0.012, H + 0.02, D, { x: xa + i * CELL, y: y0 + H / 2, z: zc, b: 0 });
  for (let j = 0; j <= ROWS; j++) k.det.box('oldwood', col, W, 0.012, D - 0.01, { x: xm, y: y0 + j * CELL, z: zc, b: 0 });
  k.det.box('oldwood', 0x6a4e34, W + 0.08, 0.05, D + 0.05, { x: xm, y: y0 + H + 0.035, z: zc + e * 0.01, b: 0.006 }); k.det.box('oldwood', 0x6a4e34, W + 0.04, 0.1, D - 0.02, { x: xm, y: FL + 0.05, z: zc, b: 0.004 });
  k.solid(xa, FL, Math.min(zw, zw + e * 0.3), xa + W, y0 + H + 0.06, Math.max(zw, zw + e * 0.3), { shadow: false }); k.shade(xa, FL, Math.min(zw, zw + e * 0.2), xa + W, y0 + H, Math.max(zw, zw + e * 0.2));
  const bank = RACKS.push(0) - 1; let kind = 0;
  for (let i = 0; i < n; i++) { if (i % 8 === 0) kind = r() < 0.55 ? 0 : 1; for (let j = 0; j < ROWS; j++) if (r() < (j > 8 ? 0.6 : 0.82)) SPOTS.push({ x: xa + (i + 0.5) * CELL + (r() - 0.5) * 0.02, y: y0 + j * CELL + 0.045, z: zw + e * (0.19 + r() * 0.012), k: kind, e, roll: r() * TAU, bank }); }
  for (let i = 4; i < n; i += 8) k.det.box('paper', 0xe0d4b4, 0.07, 0.04, 0.003, { x: xa + i * CELL, y: y0 + H + 0.036, z: zc + e * (D / 2 + 0.037), b: 0 });   // little labels
}
const SPOTS = [], RACKS = [];
export const clearCellar = () => { SPOTS.length = 0; RACKS.length = 0; };

// ------------------------------------------------------------------ the bottles
const KINDS = [
  { g: 0x3c6e48, foil: 0x922430, p: [[0, 0.012], [0.02, 0.004], [0.034, 0], [0.037, 0.006], [0.0372, 0.06], [0.0376, 0.061, 'paper', 0xd8ccb0], [0.0376, 0.145, 'glass', 0], [0.0372, 0.146], [0.0372, 0.19], [0.031, 0.21], [0.016, 0.226], [0.0145, 0.235, 'foil', 1], [0.0145, 0.292], [0.0165, 0.293], [0.0165, 0.3], [0, 0.3]], wine: [0.075, 0.004, 0.012] },
  { g: 0x6a6a2c, foil: 0xe0b858, p: [[0, 0.014], [0.02, 0.004], [0.038, 0], [0.041, 0.006], [0.0412, 0.05], [0.0416, 0.051, 'paper', 0xe4dcc8], [0.0416, 0.12, 'glass', 0], [0.0412, 0.121], [0.041, 0.15], [0.034, 0.19], [0.02, 0.222], [0.0145, 0.24, 'foil', 1], [0.0145, 0.29], [0.0165, 0.291], [0.0165, 0.298], [0, 0.298]], wine: [0.09, 0.005, 0.014] },
];
const GEO = [];
function bottleGeo(i) {
  if (GEO[i]) return GEO[i]; const K = KINDS[i % 2], b = new PB(); if (i > 1) { const r = K.p[4][0]; b.lathe('glass', K.g, [[0, 0.004], [r, 0.004], [r, 0.18 - (i & 1) * 0.03], [0.0145, 0.232, 'foil', K.foil], [0.016, 0.3], [0, 0.3]], { seg: 8 }); } else b.lathe('glass', K.g, K.p.map(q => q.length > 2 ? [q[0], q[1], q[2], q[2] === 'glass' ? K.g : q[2] === 'foil' ? K.foil : q[3]] : q), { seg: 9 });
  const g = b.done(); g.computeBoundingBox(); const c = g.boundingBox.getCenter(new V3()); g.translate(-c.x, -c.y, -c.z); g.computeBoundingBox(); const h = g.boundingBox.getSize(new V3()).multiplyScalar(0.5); return GEO[i] = { g, h };
}
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _v = new V3(), _w = new V3(), _s = new V3(1, 1, 1), _c = new THREE.Color(), UP = new V3(0, 1, 0), OFF = new THREE.Matrix4().makeScale(0, 0, 0);
export class Bottles {
  constructor(group, kit, ctx) {
    this.C = ctx; this.kit = kit; this.group = new THREE.Group(); this.group.name = 'manor:wine'; group.add(this.group); this.all = []; this.near = new Set(); this.t = 0;
    this.pool = [0, 1].map(i => { const m = new THREE.InstancedMesh(bottleGeo(i).g, propMaterial(), 44); m.name = 'items:wine'; m.frustumCulled = false; m.count = 0; m.setColorAt(0, _c.setRGB(1, 1, 1)); this.group.add(m); return m; });   // the ones out of the racks, in full
    const sets = new Map(); for (const s of SPOTS) { const key = s.up ? 'x' + s.k : s.bank + ':' + s.k; if (!sets.has(key)) sets.set(key, []); sets.get(key).push(s); }
    for (const list of sets.values()) {
      const up = list[0].up, h = bottleGeo(list[0].k).h, m = up ? this.pool[list[0].k] : new THREE.InstancedMesh(bottleGeo(list[0].k + 2).g, propMaterial(), list.length); if (up) m.count = list.length; else { m.name = 'items:wine'; m.setColorAt(0, _c.setRGB(1, 1, 1)); }
      list.forEach((s, i) => {
        const pos = new V3(), quat = new THREE.Quaternion(); if (s.up) { quat.setFromAxisAngle(UP, Math.random() * TAU); pos.set(s.x, s.y + h.y, s.z); } else { quat.setFromUnitVectors(UP, _v.set(0, 0.03, s.e).normalize()).multiply(_q.setFromAxisAngle(UP, s.roll)); pos.set(s.x, s.y, s.z); }
        const it = { kind: 'wine', wine: s.k, pos, quat, half: h.clone(), mass: 1.2, hit: 'blunt', kit, mesh: m, index: i, parts: null, still: 0, held: null, e: s.e, home: { p: pos.clone(), q: quat.clone(), m, i, e: s.e }, gone: false }; this.all.push(it); this.place(it, true);
      }); if (!up) { m.computeBoundingSphere(); this.group.add(m); }
    }
    this.base = this.pool.map(m => m.count); this.shards();
  }
  seen(on) { const loose = on || this.all.some(it => it.loose && !it.gone); for (const m of this.group.children) if (m.name === 'items:wine') m.visible = this.pool.includes(m) ? loose : on; }
  place(it, light) { it.mesh.setMatrixAt(it.index, it.gone ? OFF : _m.compose(it.pos, it.quat, _s)); it.mesh.instanceMatrix.needsUpdate = true; if (light) { it.kit.lightAt(it.pos.x, it.pos.y + (it.e ? 0.5 : 0), it.pos.z + (it.e ?? 0) * 0.8, _c); if (it.e) _c.multiplyScalar(1.5); it.mesh.setColorAt(it.index, _c); it.mesh.instanceColor.needsUpdate = true; } }
  full(it) {   // out of the rack: the full bottle instead of the simple one
    const m = this.pool[it.wine]; if (it.mesh === m || m.count >= 44) return; it.mesh.setMatrixAt(it.index, OFF); it.mesh.instanceMatrix.needsUpdate = true; it.mesh = m; it.index = m.count++; it.e = 0; this.place(it, true);
  }
  reset() {   // a clean slate: every one back where it was
    const I = this.C.items; for (const it of this.all) { if (it.parts) I.sleep(it); if (it.held) it.held = null; it.gone = false; it.loose = false; it.vel = null; it.mesh = it.home.m; it.index = it.home.i; it.e = it.home.e; it.pos.copy(it.home.p); it.quat.copy(it.home.q); it._lx = it.speed = it.prevSpeed = undefined; it.last = null; this.place(it, true); } I.list = I.list.filter(q => !q.wine && q.wine !== 0); this.near.clear(); this.pool.forEach((m, i) => m.count = this.base[i]); this.S.length = 0; this.D.length = 0; this.puds = 0; this.draw();
  }
  add(it) { if (!this.near.has(it)) { this.near.add(it); this.C.items.list.push(it); } }
  drop(it) { if (this.near.delete(it)) { const L = this.C.items.list, i = L.indexOf(it); if (i >= 0) L.splice(i, 1); } }
  update(dt, head) {
    const I = this.C.items, far = !below(head) && !(inR(WELL, head.x, head.z, 1) && head.y < G0 + 1.8);
    if ((this.t -= dt) <= 0) {   // only the ones you could reach are "there" for hands and flying things: hundreds would cost too much
      this.t = 0.2; const hs = (this.C.hands?.() ?? []).filter(h => h?.pos); const R = this.C.inVR?.() ? 0.9 : 2.2;
      for (const it of this.all) { if (it.gone) continue; let d = far ? 99 : Math.hypot(it.pos.x - head.x, it.pos.z - head.z); if (!far && R < 1) for (const h of hs) d = Math.min(d, it.pos.distanceTo(h.pos) * 1.6); if (it.parts || it.held || d < R) this.add(it); else if (d > R + 0.4) this.drop(it); }
    }
    for (const it of [...this.near]) {
      if (!it.parts) { it.last = null; continue; } if (!it.loose) { it.loose = true; this.full(it); }
      if (it.held) {   // swung into something hard
        _v.set(0, 1, 0).applyQuaternion(it.quat); const e = this.hit ??= new V3(); let best = 0; it.ends ??= [new V3(), new V3()]; for (const [k, s] of [[0, 1], [1, -1]]) { e.copy(it.pos).addScaledVector(_v, s * it.half.y * 0.92); const sp = it.last ? e.distanceTo(it.ends[k]) / Math.max(dt, 0.004) : 0; if (sp > 2.8 && sp < 40 && this.solidAt(e)) best = sp; it.ends[k].copy(e); } it.last = true; it.vel = null; if (best) { for (const h of this.C.hands?.() ?? []) if (h.held?.it === it) h.held = null; this.smash(it, _w.set(0, 0.5, 0)); } continue;
      }
      it.last = null; _w.set(0, 0, 0); for (const p of it.parts) _w.add(p.pos).sub(p.prev); _w.divideScalar(4 * Math.max(1e-3, this.C.world.dt)); const Q = it.vel ??= []; let V = null; for (const q of Q) if (_v.subVectors(_w, q).length() > 2.9 && q.length() > 2.5) V = q;   // a sudden change of speed in the last few frames: it hit something
      if (V) this.smash(it, _w.lerp(V, 0.4)); else { Q.push(_w.clone()); if (Q.length > 5) Q.shift(); }
    }
    if (this.S.length || this.D.length) this.fly(dt);
  }
  solidAt(p) { for (const b of this.C.world.boxesNear?.(p.x, p.z) ?? this.C.world.boxes) if (p.x > b.min.x && p.x < b.max.x && p.y > b.min.y && p.y < b.max.y && p.z > b.min.z && p.z < b.max.z) return true; return false; }
  under(x, y, z) { let f = 0; for (const b of this.C.world.boxesNear?.(x, z) ?? this.C.world.boxes) if (!b.door && b.max.y > f && b.max.y <= y + 0.05 && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z) f = b.max.y; return f; }
  // a shot: the first one in its way
  ray(o, d, max) {
    let b = null, bt = max + 0.4; for (const it of this.all) { if (it.gone || it.held) continue; const far = it.e ? max + 0.4 : max;   // (a racked one lies inside the rack's own solid box)
      _v.subVectors(it.pos, o); const t = _v.dot(d); if (t < 0.05 || t > bt + 0.15) continue; if (_v.lengthSq() - t * t > 0.034) continue;
      _w.set(0, 1, 0).applyQuaternion(it.quat); const a = _w.dot(d), c = _v.dot(_w), den = 1 - a * a, s = clamp(den > 1e-4 ? (a * t - c) / den : 0, -it.half.y, it.half.y); const px = _v.x + _w.x * s, py = _v.y + _w.y * s, pz = _v.z + _w.z * s, tt = px * d.x + py * d.y + pz * d.z, m2 = px * px + py * py + pz * pz - tt * tt; if (m2 < 0.04 * 0.04 && tt < bt && tt < far && tt > 0) { bt = tt; b = it; } }
    return b && { t: Math.min(bt, max - 0.001), hit: (at, dir) => this.smash(b, _w.copy(dir).multiplyScalar(2.2)) };
  }
  smash(it, vel) {
    if (it.gone) return; if (it.parts) this.C.items.sleep(it); it.gone = true; it.held = null; this.drop(it); this.place(it); const K = KINDS[it.wine], g = new THREE.Color().setHex(K.g), L = this.C && it.kit.lightAt(it.pos.x, it.pos.y, it.pos.z, new THREE.Color()); _v.set(0, 1, 0).applyQuaternion(it.quat); const R = (a, b) => a + (b - a) * Math.random();
    for (let i = 0; i < 24; i++) { const s = R(-1, 1) * it.half.y; this.S.push({ p: new V3().copy(it.pos).addScaledVector(_v, s), v: new V3(R(-1, 1), R(0.1, 1.6), R(-1, 1)).multiplyScalar(R(0.6, 1.8)).addScaledVector(vel, 0.28), q: new THREE.Quaternion().random(), w: new V3(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(), r: R(5, 22), s: i < 5 ? R(0.03, 0.05) : R(0.009, 0.026), c: g.clone().multiplyScalar(2.2).add(_c.setRGB(0.05, 0.06, 0.05)).multiply(L), rest: false }); }
    for (let i = 0; i < 16; i++) this.S.push({ drop: true, p: new V3().copy(it.pos).addScaledVector(_v, R(-1, 1) * it.half.y * 0.7), v: new V3(R(-1, 1), R(0, 1.5), R(-1, 1)).multiplyScalar(R(0.5, 1.7)).addScaledVector(vel, 0.32), q: new THREE.Quaternion(), w: UP, r: 0, s: R(0.006, 0.014), c: new THREE.Color(...K.wine).multiplyScalar(1.6).multiply(L), rest: false });
    while (this.S.length > this.max) this.S.shift(); const y = this.under(it.pos.x, it.pos.y, it.pos.z); if (it.pos.y - y < 2.5) this.D.push({ x: it.pos.x + vel.x * 0.05, y: y + 0.004 + Math.random() * 0.002, z: it.pos.z + vel.z * 0.05, r: 0.05, want: R(0.22, 0.34), a: Math.random() * TAU, c: new THREE.Color(...K.wine).multiply(L) }); if (this.D.length > 20) this.D.shift();
    this.sound(it.pos); this.C.gore?.onNoise?.(it.pos); this.smashed = (this.smashed ?? 0) + 1;
  }
  sound(p) {   // glass going on stone, and the wine after it
    const s = this.C.sfx, ac = s?.context?.(), out = s?.bus?.(); if (!ac || !out || ac.state !== 'running') return; const H = this.C.headPos(), L = H.distanceTo(p), v = 0.8 / (1 + L * 0.28), t = ac.currentTime;
    this.nz ??= (() => { const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
    const N = (t0, len, f, q, g, type = 'bandpass') => { const a = ac.createBufferSource(), fl = ac.createBiquadFilter(), G = ac.createGain(); a.buffer = this.nz; fl.type = type; fl.frequency.value = f; fl.Q.value = q; G.gain.setValueAtTime(g * v, t + t0); G.gain.exponentialRampToValueAtTime(0.0004, t + t0 + len); a.connect(fl).connect(G).connect(out); a.start(t + t0, Math.random() * 0.5, len + 0.02); };
    N(0, 0.06, 2600, 0.6, 0.9); N(0.004, 0.22, 5200, 0.5, 0.5, 'highpass'); N(0.05, 0.5, 900, 0.8, 0.12); for (let i = 0; i < 14; i++) { const o = ac.createOscillator(), G = ac.createGain(), t0 = Math.random() ** 2 * 0.42, f = 2300 + Math.random() * 5200; o.frequency.value = f; G.gain.setValueAtTime(0, t + t0); G.gain.linearRampToValueAtTime(0.07 * v * Math.random(), t + t0 + 0.002); G.gain.exponentialRampToValueAtTime(0.0003, t + t0 + 0.05 + Math.random() * 0.14); o.connect(G).connect(out); o.start(t + t0); o.stop(t + t0 + 0.25); }
  }
  shards() {
    this.S = []; this.D = []; this.max = 260; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0.06, 0.12, 0.9, 0, -0.15, -0.6, 0.05], 3)); g.setIndex([0, 1, 2, 0, 3, 1]);
    const mk = (geo, mat, n, name) => { const m = new THREE.InstancedMesh(geo, mat, n); m.name = name; m.count = 0; m.frustumCulled = false; m.setColorAt(0, _c.setRGB(1, 1, 1)); m.visible = false; this.group.add(m); return m; };
    this.mS = mk(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), this.max, 'wine:shards'); this.mD = mk(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial(), this.max, 'wine:drops');
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, q = 15 + 9 * Math.abs(Math.sin(i * 2.3)); x.beginPath(); x.arc(32 + Math.cos(a) * q * 0.75, 32 + Math.sin(a) * q * 0.75, 5 + 3 * Math.sin(i * 5.1), 0, TAU); x.fill(); } x.beginPath(); x.arc(32, 32, 17, 0, TAU); x.fill();
    const pg = new THREE.PlaneGeometry(2, 2); pg.rotateX(-HP); this.mP = mk(pg, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 20, 'wine:spill'); this.mP.renderOrder = 1;
  }
  fly(dt) {
    let on = false; for (const s of this.S) { if (s.rest) continue; on = true; s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); if ((s.f = (s.f ?? 0) - 1) <= 0) { s.f = 4; s.y = this.under(s.p.x, s.p.y + 0.1, s.p.z); } if (s.p.y < s.y + 0.003) { s.p.y = s.y + 0.003; if (s.drop) { s.rest = true; s.flat = true; } else if (s.v.y < -1.1) { s.v.y *= -0.28; s.v.x *= 0.55; s.v.z *= 0.55; s.r *= 0.5; } else { s.rest = true; s.q.setFromAxisAngle(_v.set(1, 0, 0), HP + (Math.random() - 0.5) * 0.4).premultiply(_q.setFromAxisAngle(UP, Math.random() * TAU)); } } else if (s.r) s.q.premultiply(_q.setFromAxisAngle(s.w, s.r * dt)); }
    for (const d of this.D) if (d.r < d.want - 0.002) { d.r += (d.want - d.r) * Math.min(1, dt * 2.6); on = true; } if (on) this.draw();
  }
  draw() {
    let a = 0, b = 0; for (const s of this.S) { const m = s.drop ? this.mD : this.mS, i = s.drop ? b++ : a++; _w.setScalar(s.s); if (s.flat) _w.set(s.s * 1.7, s.s * 0.12, s.s * 1.7); m.setMatrixAt(i, _m.compose(s.p, s.q, _w)); m.setColorAt(i, s.c); }
    this.mS.count = a; this.mD.count = b; let p = 0; for (const d of this.D) { this.mP.setMatrixAt(p, _m.compose(_v.set(d.x, d.y, d.z), _q2.setFromAxisAngle(UP, d.a), _w.set(d.r * 1.15, 1, d.r))); this.mP.setColorAt(p++, d.c); } this.mP.count = p;
    for (const m of [this.mS, this.mD, this.mP]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}
