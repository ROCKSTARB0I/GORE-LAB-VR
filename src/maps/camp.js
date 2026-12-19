// Camp Blackwater: an abandoned summer camp in the pines, at night, on the shore of a black lake.
// A mown field in the middle with the fire circle still smouldering, a row of four bunk cabins on
// a dirt trail (two with lights on, one dark, one that something happened in), the mess hall with
// supper left on the tables, the lodge office and the nurse's room, the boathouse and the dock out
// over the water, a tent clearing in the trees, the outhouse, the maintenance shed full of tools,
// an archery range, the swing set, and the gravel lot by the gate with the van's headlights on.
// 44 x 44 m, open sky (particle ceiling 8 m). Everything is built here with the map kit: ground,
// lake and trees are written straight into the kit's baked buckets; moonlight is one far lamp.
import { leafSpec } from '../doors.js?v=66';
const PI = Math.PI, TAU = PI * 2, H = 22;
const TOOLS = ['hammer', 'wrench', 'adjwrench', 'screwdriver', 'phillips', 'pliers', 'tapemeasure', 'utilityknife', 'clamp', 'level', 'handsaw', 'mallet', 'file', 'paintbrush', 'ducttape'];
const POWER = ['drill', 'impact', 'grinder', 'circsaw', 'jigsaw', 'recipsaw', 'nailgun', 'battery'];
const PANTRY = { soup: 4, beans: 5, jar: 3, cereal: 3, flakes: 3, boxS: 2 };
const KITCHEN = { pot: 1, pan: 2, kettle: 1, mug: 2, plate: 3, jar: 2, soup: 2, beans: 2, cereal: 1 };
const KIDS = { teddy: 1, toycar: 1, robot: 1, ball: 1, duck: 1, block: 3, game1: 2, game2: 2, game3: 2, book: 2, magazine: 3, flakes: 2, cereal: 1, frame: 1, jar: 1 };
const CAMPGEAR = { sleepingbag: 2, lantern: 1, cooler: 2, campchair: 1, firewood: 3, log: 2, pot: 1, kettle: 1, paddle: 1, beans: 2, soda: 1, bottle: 2, magazine: 1, book: 1 };

// ------------------------------------------------------------------ layout (world metres; x east, z south)
const shoreZ = x => -14.5 + 1.2 * Math.sin(x * 0.21 + 1) + 0.6 * Math.sin(x * 0.53);
const CABINS = [[-17, -7, PI / 2, 'lit'], [-17, 1, PI / 2, 'dark'], [-17, 9, PI / 2, 'lit'], [-8, 6, -PI / 2, 'bad']];
const MESS = [10, -13, 21, -4], LODGE = [11, 3, 19, 10], SHED = [12, 14, 17, 19], BOAT = [-12, -14, -5, -9.5], OUT = [-19.5, 13, -18, 14.5];
const FOOT = [...CABINS.map(([x, z]) => [x - 2.5, z - 3, x + 2.5, z + 3]), MESS, LODGE, SHED, BOAT, OUT];
const DOCK = [[3, -19.5, 5, -12], [1.5, -21.5, 6.5, -19.5]];
const PARK = [-3, 13, 9, 20.5], ROAD = [2, 20.5, 5.5, 40];
const FIELD = [-5.5, -16, 9.5, 8.5], RANGE = [9.5, -3, 21, 2.5];
const FIRE = [-1.5, -5.5], TENTS = [-10, 18];
const CLEAR = [[FIRE[0], FIRE[1], 4.2], [TENTS[0], TENTS[1], 4.3]], KEEP = [[10.2, 20.4, 1.8], [-14.6, 15, 0.9], [-10.6, 12.3, 0.9]];
const PATHS = [
  [3.4, [[3.5, 7.5], [3.7, 10.5], [3.5, 13.4]]],                                      // the drive in from the lot
  [1.8, [[-5.4, 0.3], [-8, 1.2], [-10.5, 0.7], [-12.5, 0.4]]],                        // field to the cabin row
  [2.0, [[-12.4, -8.5], [-12.7, -4], [-12.3, 0], [-12.7, 5], [-12.2, 9.5], [-12.6, 13.5]]],   // the cabin row
  [1.8, [[-12.4, -8.5], [-9, -8.7], [-6, -8.4], [-3.6, -7.3]]],                      // cabins, boathouse, fire
  [1.3, [[-12.6, 13.5], [-15.5, 13.9], [-17.8, 13.75]]],                              // outhouse
  [1.5, [[-12.6, 13.5], [-11.2, 15.4]]],                                              // to the tents
  [1.5, [[-6.6, 17.3], [-5.2, 15.5], [-3, 15.7]]],                                    // tents to the lot
  [1.8, [[8.2, -8.4], [10, -8.5]]],                                                   // mess hall door
  [1.6, [[8.5, 4.8], [9.7, 6.5], [11, 6.5]]],                                         // lodge porch
  [1.5, [[17.3, 10.2], [16, 12], [13, 12.8], [11, 14.2], [10.2, 15.5], [9, 16]]],      // lodge back door to the lot
  [1.4, [[10.2, 15.5], [12, 16.5]]],                                                  // shed door
  [1.4, [[20.3, -4], [19.4, -2.6]]],                                                  // kitchen back door
  [1.5, [[-4.6, -14.6], [-1, -13.8], [2, -12.8], [4, -12.2]]],                        // along the beach to the dock
];
const inR = (r, x, z, p = 0) => x > r[0] - p && x < r[2] + p && z > r[1] - p && z < r[3] + p;
function segDist(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }
const pathDist = (x, z) => { let d = 1e9; for (const [w, pts] of PATHS) for (let i = 0; i + 1 < pts.length; i++) d = Math.min(d, segDist(x, z, pts[i], pts[i + 1]) - w / 2); return d; };
const inDock = (x, z) => DOCK.some(r => inR(r, x, z));
const water = (x, z) => z < shoreZ(x);

// ground: what covers the ground at a point -> [world texture, tint] or null (water, buildings)
const T = {
  field: [0.7, 0.78, 0.6], duff: [0.56, 0.48, 0.38], grassy: [0.5, 0.56, 0.4], trail: [0.92, 0.86, 0.76], beach: [0.78, 0.72, 0.62], gravel: [0.86, 0.86, 0.84],
  road: [0.8, 0.8, 0.82], far: [0.42, 0.4, 0.33], lake: [0.085, 0.12, 0.17], bank: [0.75, 0.66, 0.55],
};
// (trails, clearings and the beach are laid over the top as ribbons with ragged edges; deep inside them
// the ground underneath is left out so they never fight)
const duffNoise = (x, z) => Math.sin(x * 0.37 + Math.sin(z * 0.23) * 2.1) + Math.sin(z * 0.41 - x * 0.13 + 1.7);
function groundAt(x, z, cs = 0.5) {
  if (FOOT.some(r => inR(r, x, z))) return null;
  if (z < shoreZ(x) + 0.9 - cs / 2) return null;
  if (inR(ROAD, x, z)) return ['asphalt', 'road'];
  if (inR(PARK, x, z)) return ['gravel', 'gravel'];
  if (pathDist(x, z) < -0.6) return null;
  for (const [cx, cz, r] of CLEAR) if (Math.hypot(x - cx, z - cz) < r - 1.1) return null;
  if (inR(FIELD, x, z) || inR(RANGE, x, z)) return ['grass', 'field'];
  if (Math.abs(x) > H || Math.abs(z) > H) return ['dirt', 'far'];
  return duffNoise(x, z) > 1.1 ? ['grass', 'grassy'] : ['dirt', 'duff'];
}

// ------------------------------------------------------------------ geometry straight into the kit's buckets
// a surface of revolution (cones, blobs, mounds) in a world-texture bucket; prof: [[r, y, droop?], ...]
function revolve(k, mat, cx, cy, cz, prof, seg, tint, o = {}) {
  const B = k.bucket(mat), rot = o.rot ?? 0, jit = o.jit, dro = o.dro, sx = o.sx ?? 1, sz = o.sz ?? 1, m = o.m ?? 1.5, lx = o.lean?.[0] ?? 0, lz = o.lean?.[1] ?? 0;
  let vacc = 0;
  for (let i = 0; i + 1 < prof.length; i++) {
    const [ra, ya, da = 0] = prof[i], [rb, yb, db = 0] = prof[i + 1], dr = rb - ra, dy = yb - ya, l = Math.hypot(dr, dy);
    if (l < 1e-6) continue;
    const nr = dy / l, ny = -dr / l, base = B.n;
    for (const [r, y, d, v] of [[ra, ya, da, vacc], [rb, yb, db, vacc + l]])
      for (let j = 0; j <= seg; j++) {
        const a = rot + j / seg * TAU, ca = Math.cos(a), sa = Math.sin(a), rr = r * (jit ? jit[j % seg] : 1), yy = y - d * (dro ? dro[j % seg] : 1);
        B.v(cx + ca * rr * sx + lx * yy, cy + yy, cz + sa * rr * sz + lz * yy, ca * nr, ny, sa * nr, (j / seg) * Math.max(0.6, r) * 6.28 / m, v / m, tint);
      }
    vacc += l;
    for (let j = 0; j < seg; j++) {
      const a0 = base + j, a1 = a0 + 1, b0 = base + seg + 1 + j, b1 = b0 + 1;
      if (ra > 1e-6) B.I.push(a0, b0, a1);
      if (rb > 1e-6) B.I.push(a1, b0, b1);
    }
  }
}
// a flat quad in a world-texture bucket (any orientation), corners in order, facing n
function quad(k, mat, p, n, tint, m = 1.5) {
  const B = k.bucket(mat), base = B.n;
  for (const q of p) B.v(q[0], q[1], q[2], n[0], n[1], n[2], (Math.abs(n[0]) > 0.7 ? q[2] : q[0]) / m, (Math.abs(n[1]) > 0.7 ? q[2] : q[1]) / m, tint);
  const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
  const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0) B.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  else B.I.push(base, base + 2, base + 1, base, base + 3, base + 2);
}
// a ribbon of ground laid along a polyline (a trail), ragged edges, ~0.5 m between cross-sections
function ribbon(k, mat, pts, w, tint, y, o = {}) {
  const P = [];
  for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (o.step ?? 0.5))); for (let j = 0; j < n; j++) P.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); }
  P.push(pts[pts.length - 1]);
  const jl = P.map(() => k.rand(o.j0 ?? 0.82, o.j1 ?? 1.12)), jr = P.map(() => k.rand(o.j0 ?? 0.82, o.j1 ?? 1.12)), sm = a => a.map((v, i) => (v * 2 + (a[i - 1] ?? v) + (a[i + 1] ?? v)) / 4);
  const L = sm(jl), Rr = sm(jr), B = k.bucket(mat), m = o.m ?? 1.5, base = B.n;
  P.forEach(([x, z], i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
    const wl = o.wl ? o.wl(i, P.length) : w / 2, wr = o.wr ? o.wr(i, P.length) : w / 2;
    for (const [f, ww] of [[1, wl * L[i]], [0, 0], [-1, wr * Rr[i]]]) { const px = x + nx * ww * f, pz = z + nz * ww * f; B.v(px, y, pz, 0, 1, 0, px / m, -pz / m, tint); }
  });
  for (let i = 0; i + 1 < P.length; i++) for (let c = 0; c < 2; c++) {
    const a = base + i * 3 + c, b = a + 1, d = a + 3, e = a + 4;
    // keep the faces looking up whichever way the line runs
    const ax = B.P[a * 3], az = B.P[a * 3 + 2], bx = B.P[b * 3], bz = B.P[b * 3 + 2], dxx = B.P[d * 3], dzz = B.P[d * 3 + 2];
    const up = (bz - az) * (dxx - ax) - (bx - ax) * (dzz - az) > 0;
    if (up) B.I.push(a, b, d, b, e, d); else B.I.push(a, d, b, b, d, e);
  }
}
const arr = (k, n, a, b) => Array.from({ length: n }, () => k.rand(a, b));
const tintMul = (t, f) => [t[0] * f, t[1] * f, t[2] * f];

// ------------------------------------------------------------------ trees and growth
const BARK = [0.62, 0.6, 0.58], BIRCHBARK = [0.92, 0.9, 0.86];
function trunk(k, x, z, rb, Ht, o = {}) {
  const birch = !!o.birch, t = tintMul(birch ? BIRCHBARK : o.grey ? [0.55, 0.55, 0.56] : BARK, 0.85 + k.rand() * 0.25);
  revolve(k, birch ? 'drywall' : 'paneling', x, 0, z, [[rb * 1.45, -0.06], [rb * 1.05, 0.5], [rb, 1.6], [rb * 0.68, Ht * 0.5], [0.025, Ht]], o.seg ?? 6, t, { rot: k.rand() * TAU, lean: o.lean, m: birch ? 1.2 : 1.22 });
}
const PINE = [0.36, 0.5, 0.4], OAK = [0.4, 0.45, 0.28], BIRCH = [0.52, 0.55, 0.32], SHRUB = [0.3, 0.37, 0.25];
function pine(k, x, z, s, o = {}) {
  const r = () => k.rand(), Ht = (8.5 + r() * 5) * s, rb = (0.15 + r() * 0.08) * (0.65 + 0.45 * s), lo = !!o.lo, seg = lo ? 5 : 6;
  trunk(k, x, z, rb, Ht, { seg: lo ? 5 : 6 });
  const n = lo ? 3 : 5 + (r() * 1.7 | 0), base = Math.max(2.3, Ht * (0.2 + r() * 0.15)), top = Ht + 0.35, R0 = (1.55 + r() * 0.75) * (0.7 + 0.3 * s), tint = tintMul(PINE, 0.82 + r() * 0.3);
  const lean = [(r() - 0.5) * 0.025, (r() - 0.5) * 0.025];
  for (let t = 0; t < n; t++) {
    const f = t / (n - 1), y0 = base + (top - base) * f * 0.82, R = R0 * (1 - f * 0.78) * (0.9 + r() * 0.2), th = Math.min(top - y0, (top - base) / n * 2.3);
    revolve(k, 'grass', x, 0, z, [[0.08, y0 + 0.45], [R, y0, 0.45], [0, y0 + th]], seg, tintMul(tint, 0.9 + f * 0.2), { jit: arr(k, seg, 0.72, 1.22), dro: arr(k, seg, 0, 1), rot: r() * TAU, lean });
  }
  if (o.solid !== false) {
    k.solid(x - rb, 0, z - rb, x + rb, Math.min(Ht * 0.7, 6.5), z + rb);
    const mid = base + (top - base) * 0.45;
    k.shade(x - R0 * 0.55, base + 0.2, z - R0 * 0.55, x + R0 * 0.55, mid, z + R0 * 0.55);
    k.shade(x - R0 * 0.3, mid, z - R0 * 0.3, x + R0 * 0.3, top - 1, z + R0 * 0.3);
  }
}
function broadleaf(k, x, z, s, o = {}) {
  const r = () => k.rand(), birch = !!o.birch, Ht = (birch ? 7 + r() * 3 : 6.5 + r() * 3) * s, rb = (birch ? 0.11 : 0.2 + r() * 0.08) * (0.7 + 0.3 * s);
  const lean = [(r() - 0.5) * 0.06, (r() - 0.5) * 0.06], bark = birch ? 0xd8d4cc : 0x7a6c60;
  trunk(k, x, z, rb, Ht * 0.85, { birch, lean: [lean[0] * -2, lean[1] * 2] });
  const blobs = birch ? 5 + (r() * 2 | 0) : 6 + (r() * 3 | 0), cy = Ht * 0.68, tint = tintMul(birch ? BIRCH : OAK, 0.8 + r() * 0.3), CR = (birch ? 1.3 : 2.0) * s;
  for (let i = 0; i < blobs; i++) {
    const a = r() * TAU, d = i === 0 ? 0 : CR * (0.45 + r() * 0.5), rr = (birch ? 0.8 : 1.05) * s * (0.75 + r() * 0.45);
    const bx = x + Math.cos(a) * d + lean[0] * cy * -2, by = cy + (i === 0 ? 0.8 : (r() * 2 - 0.7) * (birch ? 1.4 : 1.1)) * s, bz = z + Math.sin(a) * d + lean[1] * cy * 2;
    revolve(k, 'grass', bx, by, bz, [[0.05, -rr * 0.6], [rr * 0.85, -rr * 0.4, 0.2], [rr, 0.05], [rr * 0.7, rr * 0.55], [0, rr * 0.75]], 6, tintMul(tint, 0.8 + r() * 0.3), { jit: arr(k, 6, 0.65, 1.3), dro: arr(k, 6, -1, 1.5), rot: r() * TAU });
    if (i > 0 && i < 3) k.det.tube('bark', bark, [[x + lean[0] * -2 * Ht * 0.42, Ht * 0.42, z + lean[1] * 2 * Ht * 0.42], [(x + bx) / 2, (Ht * 0.42 + by) / 2 + 0.2, (z + bz) / 2], [bx, by - rr * 0.3, bz]], rb * 0.35, { seg: 4, n: 3 });
  }
  if (o.solid !== false) { k.solid(x - rb, 0, z - rb, x + rb, Math.min(Ht * 0.6, 5), z + rb); k.shade(x - 1.6 * s, cy - 0.8 * s, z - 1.6 * s, x + 1.6 * s, cy + 1.3 * s, z + 1.6 * s); }
}
function deadTree(k, x, z, s) {
  const r = () => k.rand(), Ht = (6 + r() * 4) * s, rb = 0.16 * s;
  trunk(k, x, z, rb, Ht, { grey: true });
  for (let i = 0; i < 5; i++) {
    const a = r() * TAU, y = Ht * (0.35 + r() * 0.5), L = (1 + r() * 1.8) * s * (1.1 - y / Ht);
    k.det.tube('bark', 0x6a6460, [[x, y, z], [x + Math.cos(a) * L * 0.5, y + L * 0.35, z + Math.sin(a) * L * 0.5], [x + Math.cos(a + 0.3) * L, y + L * 0.55 + r() * 0.4, z + Math.sin(a + 0.3) * L]], 0.035 * s, { seg: 4, n: 3 });
  }
  k.solid(x - rb, 0, z - rb, x + rb, Ht * 0.6, z + rb);
}
function shrub(k, x, z, s, tint = SHRUB) {
  const r = () => k.rand(), rr = (0.32 + r() * 0.35) * s, n = r() < 0.45 ? 2 : 1;
  for (let i = 0; i < n; i++) { const ox = i ? (r() - 0.5) * rr * 1.6 : 0, oz = i ? (r() - 0.5) * rr * 1.6 : 0, q = i ? 0.7 : 1;
    revolve(k, 'grass', x + ox, 0, z + oz, [[rr * q, -0.04], [rr * q * 0.85, rr * q * 0.42, 0.12], [0, rr * q * 0.72]], 7, tintMul(tint, 0.7 + r() * 0.4), { jit: arr(k, 7, 0.6, 1.3), dro: arr(k, 7, -1, 1), rot: r() * TAU, sx: 0.8 + r() * 0.5, sz: 0.8 + r() * 0.5 }); }
}
function rock(k, x, z, s, solid = false) {
  const r = () => k.rand(), rr = s * (0.6 + r() * 0.5);
  k.det.sphere('stone', [0x8a8882, 0x7a7670, 0x9a968c][r() * 3 | 0], rr, { x, y: rr * 0.15, z, sx: 1 + r() * 0.5, sy: 0.55 + r() * 0.3, sz: 0.9 + r() * 0.4, ry: r() * TAU, ws: 7, hs: 5 });
  if (solid && rr > 0.3) k.solid(x - rr * 0.8, 0, z - rr * 0.8, x + rr * 0.8, rr * 0.7, z + rr * 0.8);
}
// a fallen log lying along angle a, with a few boxes so it stops you (low enough to step on)
function fallenLog(k, x, z, a, L, rr) {
  k.det.lathe('bark', 0x7a6c60, [[0, 0, 'endgrain', 0xc8b090], [rr, 0, 'bark', 0x7a6c60], [rr * 1.04, 0.1], [rr, L * 0.5], [rr * 0.94, L - 0.05], [rr * 0.9, L, 'endgrain', 0xb8a080], [0, L]], { seg: 8, rz: -PI / 2, ry: a, x: x - Math.cos(a) * L / 2, y: rr * 0.85, z: z + Math.sin(a) * L / 2 });
  for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4 - 0.5, px = x + Math.cos(a) * L * t, pz = z - Math.sin(a) * L * t; k.solid(px - rr, 0, pz - rr, px + rr, rr * 1.7, pz + rr); }
}

// ------------------------------------------------------------------ buildings
const LIT = { glow: 0xffb060, bright: 1.15, light: 0.32, radius: 4.5 }, DARK = { glow: 0x1c2430, bright: 0.75, light: 0 }, DIM = { glow: 0x8a6a48, bright: 0.8, light: 0.1, radius: 3 };
// four walls around [x0, z0, x1, z1]; openings by world position along the wall (p); inside inM, outside outM
function shell(k, x0, z0, x1, z1, h, inM, outM, S = {}, o = {}) {
  const e = 0.1, trim = o.trim ?? 0x6a5040;
  const op = (s, start, side) => ({ doors: (s?.doors ?? []).map(d => ({ ...d, at: d.p - start })), windows: (s?.windows ?? []).map(d => ({ w: 0.9, y0: 1.0, y1: 1.72, side, ...d, at: d.p - start })), trimTint: trim, ends: s?.ends });
  k.wall(x0 - e, z0, x1 + e, z0, h, inM, { matB: outM, ...op(S.n, x0 - e, -1) });
  k.wall(x0 - e, z1, x1 + e, z1, h, outM, { matB: inM, ...op(S.s, x0 - e, 1) });
  k.wall(x0, z0 + e, x0, z1 - e, h, inM, { matB: outM, ...op(S.w, z0 + e, -1) });
  k.wall(x1, z0 + e, x1, z1 - e, h, outM, { matB: inM, ...op(S.e, z0 + e, 1) });
  // corner boards (they also hide the wall ends)
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) k.det.box('wood2', 0x9a7a60, 0.26, h, 0.26, { x, y: h / 2, z, b: 0 });
}
// gable roof over [x0, z0, x1, z1] on walls h high; ridge along the long side unless o.along.
// The roof planes and gables go straight into world-texture buckets (big flat faces, no subdividing).
function roof(k, x0, z0, x1, z1, h, o = {}) {
  const along = o.along ?? ((x1 - x0) >= (z1 - z0) ? 'x' : 'z'), ov = o.over ?? 0.45, pitch = o.pitch ?? 0.7, mat = o.mat ?? 'woodFloor', tint = o.tint ?? [0.5, 0.48, 0.46];
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L = along === 'x' ? x1 - x0 : z1 - z0, half = (along === 'x' ? z1 - z0 : x1 - x0) / 2;
  const s = half + ov, eave = h - ov * pitch, ridge = h + half * pitch, ang = Math.atan(pitch), th = 0.07, cs = Math.cos(ang), sn = Math.sin(ang);
  // P(a, c, y): a along the ridge, c across it (signed from the ridge line)
  const P = (a, c, y) => along === 'x' ? [a, y, cz + c] : [cx + c, y, a], a0 = (along === 'x' ? x0 : z0) - ov, a1 = (along === 'x' ? x1 : z1) + ov;
  const N = (c, y) => along === 'x' ? [0, y, c] : [c, y, 0];
  for (const side of [-1, 1]) {
    // tessellated, so the bake can shade them (tree shadows on top, the room's own light underneath)
    const sub = (y0, n, m2, t) => { const o0 = P(a0, side * s, y0), A = P(a1, side * s, y0).map((v, i) => v - o0[i]), Bv = P(a0, 0, y0 + (ridge - eave)).map((v, i) => v - o0[i]); k.rect(m2, o0, A, Bv, n, along === 'x' ? (x, y, z) => [x, z] : (x, y, z) => [z, x], { step: 0.6, tint: t }); };
    sub(eave + th, N(side * sn, cs), mat, tint);
    sub(eave, N(-side * sn, -cs), o.under ?? 'plywood', o.underTint ?? [0.62, 0.58, 0.54]);
    quad(k, 'paneling', [P(a0, side * s, eave), P(a1, side * s, eave), P(a1, side * s, eave + th), P(a0, side * s, eave + th)], N(side, 0), [0.7, 0.68, 0.66]);
    // fascia board along the eave
    if (along === 'x') k.det.box('wood2', 0x8a7060, L + ov * 2 + 0.04, 0.16, 0.035, { x: cx, y: eave - 0.02, z: cz + side * (s + 0.01), b: 0 });
    else k.det.box('wood2', 0x8a7060, 0.035, 0.16, L + ov * 2 + 0.04, { x: cx + side * (s + 0.01), y: eave - 0.02, z: cz, b: 0 });
  }
  if (along === 'x') k.det.box('wood2', 0x6a5a50, L + ov * 2, 0.08, 0.2, { x: cx, y: ridge + 0.09, z: cz, b: 0 });
  else k.det.box('wood2', 0x6a5a50, 0.2, 0.08, L + ov * 2, { x: cx, y: ridge + 0.09, z: cz, b: 0 });
  // gables: outside the wall's siding, inside its lining
  const hw = half + 0.1, top = ridge + 0.04;
  for (const end of [-1, 1]) {
    const a = along === 'x' ? (end < 0 ? x0 : x1) : (end < 0 ? z0 : z1), out = 0.1 * end, inn = -0.1 * end, NO = along === 'x' ? [end, 0, 0] : [0, 0, end];
    const tri = (aa, n, m2, t) => quad(k, m2, [P(aa, -hw, h), P(aa, hw, h), P(aa, 0, top), P(aa, 0, top)], n, t, 1.22);
    tri(a + out, NO, o.gable ?? 'paneling', o.gableTint ?? 1); tri(a + inn, NO.map(v => -v), o.inGable ?? 'plywood', 1);
  }
  const n = Math.max(1, Math.round(L / 2.4));
  for (let i = 1; i < n; i++) {
    const t = (along === 'x' ? x0 : z0) + L * i / n;
    if (along === 'x') k.det.box('wood2', 0xb09070, 0.12, 0.16, half * 2, { x: t, y: h - 0.08, z: cz, b: 0 });
    else k.det.box('wood2', 0xb09070, half * 2, 0.16, 0.12, { x: cx, y: h - 0.08, z: t, b: 0 });
  }
  k.shade(x0 + 0.05, h, z0 + 0.05, x1 - 0.05, h + 0.14, z1 - 0.05);   // keeps the moon out of the rooms
  // the attic: blocks the moon from the inside of the gables, and gives the building a roof shadow
  if (along === 'x') k.shade(x0 + 0.16, h, z0 + 0.1, x1 - 0.16, ridge + 0.12, z1 - 0.1); else k.shade(x0 + 0.1, h, z0 + 0.16, x1 - 0.1, ridge + 0.12, z1 - 0.16);
  return { ridge, eave };
}
// a plank deck at height y with a solid under it (low enough to step onto)
function deck(k, x0, z0, x1, z1, y = 0.17, along = 'x', tint = 0xb8a898) {
  const W = along === 'x' ? z1 - z0 : x1 - x0, n = Math.round(W / 0.15);
  for (let i = 0; i < n; i++) {
    const c = (along === 'x' ? z0 : x0) + (i + 0.5) * W / n, tt = tint - ((i * 7919) % 3) * 0x060606;
    if (along === 'x') k.det.box('oldwood', tt, x1 - x0, 0.04, W / n - 0.012, { x: (x0 + x1) / 2, y: y - 0.02, z: c, b: 0 });
    else k.det.box('oldwood', tt, W / n - 0.012, 0.04, z1 - z0, { x: c, y: y - 0.02, z: (z0 + z1) / 2, b: 0 });
  }
  if (along === 'x') for (const z of [z0 + 0.06, z1 - 0.06]) k.det.box('wood2', 0x7a6a5a, x1 - x0, y - 0.04, 0.08, { x: (x0 + x1) / 2, y: (y - 0.04) / 2, z, b: 0.004 });
  else for (const x of [x0 + 0.06, x1 - 0.06]) k.det.box('wood2', 0x7a6a5a, 0.08, y - 0.04, z1 - z0, { x, y: (y - 0.04) / 2, z: (z0 + z1) / 2, b: 0.004 });
  k.solid(x0, 0, z0, x1, y, z1, { shadow: false });
}
// an open door leaf hinged at (x, z), swung to angle a (radians, 0 = along +x)
function doorLeaf(k, x, z, a, w = 0.86, h = 2.0, tint = 0x8a6a50) {
  if (k.door) { k.door(leafSpec(x, z, a, w, h, tint, 'wood2')); return; }   // a real door now (doors.js)
  k.det.box('wood2', tint, w, h, 0.04, { x: x + Math.cos(a) * w / 2, y: h / 2 + 0.02, z: z - Math.sin(a) * w / 2, ry: a, b: 0.006 });
  k.det.sphere('chrome', 0xb8a070, 0.025, { x: x + Math.cos(a) * (w - 0.08), y: 1.0, z: z - Math.sin(a) * (w - 0.08) + 0.04, ws: 6, hs: 4 });
}
// a light on a wall or post: a bulb under a little enamel shade
function wallLight(k, x, y, z, power = 1.1, col = 0xffc890, radius = 7, on = true) {
  k.det.lathe('enamel', 0x2a4a3a, [[0, 0.1], [0.05, 0.1], [0.06, 0.06], [0.16, -0.02], [0.155, -0.03], [0.05, 0.05], [0, 0.05]], { seg: 10, x, y, z });
  k.det.lathe('plain', on ? 0xfff4d8 : 0xb8b4a8, [[0, -0.07], [0.028, -0.055], [0.03, -0.03], [0.016, 0.0], [0, 0.0]], { seg: 8, x, y: y + 0.03, z, glow: on ? 3.2 : 0 });
  if (on) { k.lamp(x, y - 0.1, z, col, power, radius); k.halo(x, y - 0.06, z, col, 0.45); }
}
// letters for painted signs: 3x5 / 5x5 pixel font made of little boards
const FONT = {
  A: ['010', '101', '111', '101', '101'], B: ['110', '101', '110', '101', '110'], C: ['111', '100', '100', '100', '111'], E: ['111', '100', '110', '100', '111'],
  K: ['101', '101', '110', '101', '101'], L: ['100', '100', '100', '100', '111'], M: ['10001', '11011', '10101', '10001', '10001'], P: ['110', '101', '110', '100', '100'],
  R: ['110', '101', '110', '101', '101'], T: ['111', '010', '010', '010', '010'], W: ['10001', '10001', '10101', '11011', '10001'], S: ['111', '100', '111', '001', '111'],
  H: ['101', '101', '111', '101', '101'], O: ['111', '101', '101', '101', '111'], D: ['110', '101', '101', '101', '110'], G: ['111', '100', '101', '101', '111'], N: ['1001', '1101', '1011', '1001', '1001'],
  '1': ['010', '110', '010', '010', '111'], '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '011', '001', '111'], '4': ['101', '101', '111', '001', '001'],
};
function letters(k, text, cx, cy, cz, px, dir, n, tint = 0xe0d6bc) {
  let w = 0; for (const ch of text) w += ch === ' ' ? 2 : FONT[ch][0].length + 1; w -= 1;
  const ry = Math.atan2(-dir[1], dir[0]); let cur = -w / 2;
  for (const ch of text) {
    if (ch === ' ') { cur += 2; continue; }
    const g = FONT[ch], gw = g[0].length;
    for (let row = 0; row < 5; row++) for (let i = 0; i < gw;) {
      if (g[row][i] !== '1') { i++; continue; }
      let j = i; while (j < gw && g[row][j] === '1') j++;
      const mid = (cur + (i + j) / 2) * px;
      k.det.box('paint', tint, (j - i) * px, px * 0.94, 0.012, { x: cx + dir[0] * mid + n[0] * 0.012, y: cy + (2 - row) * px, z: cz + dir[1] * mid + n[1] * 0.012, ry, b: 0 });
      i = j;
    }
    cur += gw + 1;
  }
}
// a bare bulb hanging from a beam whose underside is at top (the kit's own bulb measures from kit.ceil)
const bulb = (k, x, z, top, drop, o = {}) => k.bulb(x, z, { ...o, top, y: top - drop });
// a double-tube shop light hanging on chains from top
function tubeLight(k, x, z, y, top, along = 'x', power = 2, flicker = false) {
  const L = 1.22, dims = along === 'x' ? [L, 0.05, 0.16] : [0.16, 0.05, L];
  k.det.box('paint', 0xe8e8e2, ...dims, { x, y: y + 0.03, z, b: 0.008 });
  for (const s of [-1, 1]) k.det.rod('plain', 0xf4f8ff, 0.013, L - 0.06, { x: along === 'x' ? x : x + s * 0.04, y, z: along === 'x' ? z + s * 0.04 : z, ry: along === 'x' ? 0 : PI / 2, glow: flicker ? 1.4 : 3 });
  for (const s of [-1, 1]) { const px = along === 'x' ? x + s * L * 0.4 : x, pz = along === 'x' ? z : z + s * L * 0.4; k.det.tube('steel', 0x8a8a8a, [[px, y + 0.05, pz], [px, top, pz]], 0.003, { seg: 3, n: 2 }); }
  for (const s of [-0.3, 0.3]) k.lamp(along === 'x' ? x + s * L : x, y - 0.05, along === 'x' ? z : z + s * L, 0xe8f0ff, power / 2, 8);
  k.halo(x, y - 0.03, z, 0xe8f0ff, 0.5, along === 'x' ? [L * 1.2, 0.5] : [0.5, L * 1.2]);
}
const surf = (y, x0, x1, z0, z1, rot = 0, clear = 0.7) => ({ levels: [{ y, x0, x1, z0, z1, clear, rot }] });

// a bunk cabin, 6 m wide (front) x 5 m deep, front door facing local +z; R = PI/2 (faces east) or -PI/2 (west)
function cabin(k, cx, cz, R, mood, num) {
  const W = 6, D = 5, h = 2.6, s = Math.round(Math.sin(R));
  const P = (lx, lz) => [cx + lz * s, cz - lx * s];
  const x0 = cx - D / 2, x1 = cx + D / 2, z0 = cz - W / 2, z1 = cz + W / 2;
  const lit = mood === 'lit', bad = mood === 'bad', WIN = lit ? LIT : mood === 'bad' ? DIM : DARK;
  const front = s > 0 ? 'e' : 'w', back = s > 0 ? 'w' : 'e', right = s > 0 ? 'n' : 's', left = s > 0 ? 's' : 'n';
  const doorZ = P(1.3, 0)[1], S = {};
  S[front] = { doors: [{ p: doorZ, w: 0.9, h: 2.05 }], windows: [{ p: P(-1.5, 0)[1], ...WIN }] };
  S[right] = { windows: [{ p: P(0, 1.6)[0], ...WIN }] };
  S[left] = { windows: [{ p: P(0, -1.0)[0], w: 0.7, y0: 1.25, y1: 1.75, ...(lit ? LIT : DARK) }] };
  S[back] = {};
  k.floor(x0, z0, x1, z1, 'plywood');
  shell(k, x0, z0, x1, z1, h, 'woodFloor', 'paneling', S);
  roof(k, x0, z0, x1, z1, h, { along: 'z', pitch: 0.7, over: 0.38, tint: [0.48, 0.46, 0.44] });
  // porch and step at the front door
  const [px0, pz0] = P(-0.4, D / 2 + 0.1), [px1, pz1] = P(2.9, D / 2 + 1.1);
  deck(k, Math.min(px0, px1), Math.min(pz0, pz1), Math.max(px0, px1), Math.max(pz0, pz1), 0.17, 'z');
  const [hx, hz] = P(0.85, D / 2); doorLeaf(k, hx, hz, (s > 0 ? PI / 2 : -PI / 2) + (bad ? -1.75 : 1.5));
  if (lit) { const [lx, lz] = P(2.25, D / 2 + 0.22); wallLight(k, lx, 2.15, lz, 0.9, 0xffc080, 6.5); }
  // the cabin's number over the door, and the stovepipe through the roof
  { const [nx, nz] = P(2.25, D / 2 + 0.115); k.det.box('wood2', 0x5a4030, 0.035, 0.3, 0.26, { x: nx, y: 1.72, z: nz, b: 0.004 }); letters(k, String(num), nx + 0.018 * s, 1.72, nz, 0.042, [0, -s], [s, 0], 0xd8ccb0); }
  { const [px, pz] = P(-1.9, -0.6); k.det.cyl('iron', 0x3a3836, 0.075, 4.6 - 1.9, { x: px, y: 1.9, z: pz, seg: 8 }); k.det.cyl('iron', 0x2a2826, 0.11, 0.08, { x: px, y: 4.5, z: pz, seg: 8 }); k.det.box('iron', 0x3a3836, 0.5, 0.6, 0.45, { x: px, y: 0.3 + 0, z: pz, b: 0.02 }); k.solid(px - 0.25, 0, pz - 0.23, px + 0.25, 0.6, pz + 0.23); k.det.cyl('iron', 0x3a3836, 0.075, 1.3, { x: px, y: 0.6, z: pz, seg: 8 }); }
  // inside: three bunks, a shelf of cubbies, a table, foot lockers
  const put = (kind, lx, lz, r = 0, o = {}) => { const [x, z] = P(lx, lz); return k.place(kind, x, o.y ?? 0, z, R + r, o); };
  const KID = bad ? { ...KIDS, bottle: 2, ducttape: 1, ragdoll: 1 } : KIDS;
  for (const lx of [-1.42, 1.42]) { const b = put('bunkbed', lx, -D / 2 + 0.1, 0, { back: true }); k.fillShelf(b, { sleepingbag: 2, magazine: 2, book: 1, flakes: 1, ...(lx > 0 && lit ? { teddy: 1 } : {}) }, 0.26); }
  if (lit) { const b3 = put('bunkbed', -W / 2 + 0.1, 0.95, PI / 2, { back: true }); k.fillShelf(b3, { sleepingbag: 2, bunny: 1, magazine: 2, game1: 1 }, 0.3); }
  else { const tr = put('cardtable', -W / 2 + 0.55, 0.9, PI / 2); k.fillShelf(tr, bad ? { bottle: 3, magazine: 2, frame: 1 } : { magazine: 2, game2: 1, book: 1, cereal: 1, jar: 1 }, 0.7); put('chair', -W / 2 + 1.25, 0.6, -PI / 2 + 0.4); }
  const sh = put('woodshelf', W / 2 - 0.1, 0.05, -PI / 2, { back: true }); k.fillShelf(sh, KID, 0.52, { stack: ['magazine', 'game1', 'game2', 'game3', 'boxS'] });
  if (!bad) { const t = put('cardtable', -0.7, 1.05, 0.15); k.fillShelf(t, { soda: 2, book: 1, magazine: 1, game3: 1, mug: 1, radio: 1 }, 0.75); put('chair', -0.1, 1.5, 2.4); }
  for (const [lx, lz] of [[-1.42, -1.12], [1.42, -1.12]]) put(k.rand() < 0.5 ? 'cooler' : 'boxM', lx, lz, (k.rand() - 0.5) * 0.3);
  const [ax, az] = P(-1.9, -0.9), [bx, bz] = P(2.3, 2.2);
  k.scatter(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), bad ? { sleepingbag: 1, bottle: 3, magazine: 2, crowbar: 1, frame: 1, beans: 1 } : { sleepingbag: 1, toycar: 1, magazine: 2, block: 2, cereal: 1 }, bad ? 8 : 5, { pad: 0.05 });
  // lights
  if (lit) { const [x, z] = P(0.0, 0.0); bulb(k, x + 0.06 * s, z, h - 0.16, 0.35, { power: 1.5, radius: 6 }); }
  else if (bad) { const [x, z] = P(-0.5, 1.3); k.place('lantern', x, 0, z, 0.4, { fixed: true }); k.lamp(x, 0.3, z, 0xff8a50, 0.55, 4); k.det.sphere('plain', 0xffa060, 0.03, { x, y: 0.17, z, glow: 2.2 }); }
  // stains and marks
  const dec = (kind, lx, y, lz, face, w, hh, rot = 0, a = 1) => { const [x, z] = P(lx, lz); k.decal(kind, x, y, z, face, w, hh, rot, a); };
  dec('grime', 0, 0, 0, 'floor', 3.6, 3.2, k.rand(0, 3)); dec('mud', 1.3, 0, 1.6, 'floor', 0.8, 0.8, k.rand(0, 3)); dec('mud', 1.0, 0, 0.6, 'floor', 0.8, 0.8, k.rand(0, 3));
  const bIn = s > 0 ? '+x' : '-x';
  const [wx] = P(0, -D / 2 + 0.103); k.decal('web', wx, 2.15, cz + 2.85 * (s > 0 ? -1 : 1), bIn, 0.45, 0.45);
  if (bad) {
    dec('oldblood', -0.6, 0, 0.6, 'floor', 1.3, 1.1, 0.4); dec('oldblood', 0.9, 0, 1.9, 'floor', 0.7, 0.6, 1.2); dec('oldblood', 1.3, 0, 3.3, 'floor', 0.6, 0.6, 2.1);
    const [tx] = P(0, -D / 2 + 0.103); for (const [lz, y] of [[-1.9, 1.0], [-0.9, 1.25], [0.3, 0.95]]) k.decal('tally', tx, y, cz - lz * s, bIn, 0.7, 0.55);
    const [hx2] = P(0, D / 2 - 0.103); k.decal('hand', hx2, 1.05, cz + 1.9 * s, s > 0 ? '-x' : '+x', 0.35, 0.4, 0.3); k.decal('hand', hx2, 0.85, cz + 2.2 * s, s > 0 ? '-x' : '+x', 0.3, 0.36, -0.2);
    const [ox] = P(0, D / 2 + 0.103); k.decal('hand', ox, 1.2, cz - 2.2 * s, s > 0 ? '+x' : '-x', 0.35, 0.4, 0.5); k.decal('paintdrip', ox, 1.6, cz + 2.4 * s, s > 0 ? '+x' : '-x', 0.6, 0.8);
  } else { const [x] = P(0, -D / 2 + 0.103); k.decal('damp', x, 1.9, cz + 1.8 * s, bIn, 1.2, 0.9); }
}

export default {
  key: 'camp', name: 'Camp Blackwater',
  blurb: 'An empty summer camp in the pines by a black lake. Cabins, mess hall, boathouse, and the fire still going.',
  half: H, ceil: 8,
  bg: 0x121a28, fog: [0x0a0e16, 12, 95],
  hemi: [0x8a9cc8, 0x1e2026, 1.35], sun: [0xa8bce8, 0.6],
  verb: { secs: 1.6, wet: 0.16, damp: 0.35 }, amb: 'camp',
  playerStart: [2.5, 3.5, 0],
  dummySpots: [[1.8, -1.3], [3.4, -1.7], [5.0, -1.1], [2.4, -3.2], [4.2, -3.5], [6.0, -2.6], [0.9, -2.9]],
  survivalSpots: [[2, -10], [4, -17], [-8.5, -11.8], [-17.5, -7.6], [-17.5, 0.4], [-17.5, 8.4], [-7.5, 6.6], [13.5, -8.5], [13, 6.5], [14.5, 16.5], [-10, 18], [6.5, 14.4], [16, -0.5], [-12.5, 4.5]],
  shot: { pos: [6, 2.9, 2.5], look: [-1.2, 4.8, -30] },
  build(k) {
    const R = (a, b) => k.rand(a, b);
    k.amb = [0x56658a, 0.18]; k.itemRef = 0.45;
    for (const [x, z] of [...this.dummySpots, ...this.survivalSpots, this.playerStart]) k.reserve(x, z, 0.55);
    k.reserve(1.2, 1.3, 0.6); k.reserve(1.2, -0.6, 0.6);   // where the weapons table goes

    // ------------------------------------------------ the moon: one far lamp for the light and the shadows, and its disc
    k.lamp(-60, 220, -300, 0x8ea8dc, 62000, 1000);
    k.det.sphere('plain', 0xeef2ff, 2.2, { x: -11, y: 41, z: -56, ws: 12, hs: 8, glow: 3.2 });
    k.halo(-11, 41, -56, 0x9ab0e0, 9);
    // stars: specks on a dome, thinner near the horizon and around the moon
    for (let i = 0; i < 260; i++) {
      const a = R(0, TAU), e = Math.asin(R(0.12, 1) ** 0.7), d = 62, x = Math.cos(a) * Math.cos(e) * d, y = Math.sin(e) * d, z = Math.sin(a) * Math.cos(e) * d;
      if (Math.hypot(x + 11, y - 41, z + 56) < 14) continue;
      const sz = R(0.07, 0.16) * (k.rand() < 0.08 ? 1.8 : 1);
      k.det.box('plain', k.rand() < 0.2 ? 0xd8e0ff : 0xfff4e0, sz, sz, sz, { x, y, z, rx: R(0, 3), ry: R(0, 3), b: 0, glow: R(1.2, 2.6) });
    }

    // ------------------------------------------------ ground: the play square at half-metre cells, a ring beyond at a metre
    const runs = (x0, z0, x1, z1, cs, skip) => {
      for (let z = z0; z < z1 - 1e-6; z += cs) {
        let run = null;
        const flush = xe => { if (run) { k.rect(run.m, [run.x, 0, z], [xe - run.x, 0, 0], [0, 0, cs], [0, 1, 0], (x, y, zz) => [x, -zz], { step: cs, tint: T[run.t] }); run = null; } };
        for (let x = x0; x < x1 - 1e-6; x += cs) {
          const cx = x + cs / 2, cz = z + cs / 2, g = skip && Math.abs(cx) < H && Math.abs(cz) < H ? null : groundAt(cx, cz, cs), key = g ? g[0] + g[1] : null;
          if (run && run.key === key) continue;
          flush(x); if (g) run = { key, m: g[0], t: g[1], x };
        }
        flush(x1);
      }
    };
    runs(-H, -H, H, H, 0.5, false);
    runs(-34, -22, 34, 36, 1, true);
    PATHS.forEach(([w, pts], i) => ribbon(k, 'dirt', pts, w, T.trail, 0.006 + (i % 4) * 0.0015));
    CLEAR.forEach(([cx, cz, r]) => revolve(k, 'dirt', cx, 0.004, cz, [[r, 0], [r * 0.75, 0], [r * 0.5, 0], [r * 0.25, 0], [0, 0]], 30, T.trail, { jit: arr(k, 30, 0.93, 1.08) }));
    // the beach: a band of sand and mud from the waterline, and the little earth bank down to the water
    const shoreLine = []; for (let x = -34; x <= 34.01; x += Math.abs(x) < H ? 0.5 : 1) shoreLine.push([x, shoreZ(x) - 0.04]);
    ribbon(k, 'dirt', shoreLine, 0, T.beach, 0.009, { wl: () => 0, wr: () => 1.25, j0: 0.85, j1: 1.15 });
    for (let i = 0; i + 1 < shoreLine.length; i++) { const [xa, za] = shoreLine[i], [xb, zb] = shoreLine[i + 1], l = Math.hypot(xb - xa, zb - za); quad(k, 'dirt', [[xa, 0.009, za], [xb, 0.009, zb], [xb, -0.16, zb], [xa, -0.16, za]], [(zb - za) / l, 0, -(xb - xa) / l], T.bank); }
    for (const [x0, z0, x1, z1] of [[-90, -14, -34, 90], [34, -14, 90, 90], [-34, 36, 34, 90], [-90, -90, 90, -48]]) k.rect('grass', [x0, 0, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, 1, 0], (x, y, z) => [x, -z], { step: 14, tint: T.far });
    // the lake: fine near the shore, coarse out in the dark
    k.rect('drywall', [-H, -0.12, -H], [2 * H, 0, 0], [0, 0, H - 12.4], [0, 1, 0], (x, y, z) => [x * 3, -z * 3], { step: 0.8, tint: T.lake });
    for (const [x0, z0, x1, z1, st] of [[-90, -48, 90, -H, 6], [-90, -H, -H, -12, 3], [H, -H, 90, -12, 3]]) k.rect('drywall', [x0, -0.12, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, 1, 0], (x, y, z) => [x * 3, -z * 3], { step: st, tint: T.lake });
    // invisible walls along the water so you can't walk in
    const cell = 0.5, walk = (x, z) => (!water(x, z) || inDock(x, z)), edges = [];
    for (let z = -H; z < -10; z += cell) for (let x = -H; x < H; x += cell) {
      const cx = x + cell / 2, cz = z + cell / 2; if (!walk(cx, cz)) continue;
      for (const [dx, dz] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) {
        const nx = cx + dx * cell, nz = cz + dz * cell; if (Math.abs(nx) > H || Math.abs(nz) > H || walk(nx, nz)) continue;
        edges.push([dx, dz, dx ? (dx > 0 ? x + cell : x) : x, dz ? (dz > 0 ? z + cell : z) : z]);
      }
    }
    // merge the wall edges into runs
    const hz = edges.filter(e => e[1]).sort((a, b) => a[3] - b[3] || a[2] - b[2]), vx = edges.filter(e => e[0]).sort((a, b) => a[2] - b[2] || a[3] - b[3]);
    for (let i = 0; i < hz.length;) { let j = i; while (j + 1 < hz.length && hz[j + 1][3] === hz[i][3] && Math.abs(hz[j + 1][2] - hz[j][2] - cell) < 1e-6) j++; k.solid(hz[i][2], 0, hz[i][3] - 0.06, hz[j][2] + cell, 1.6, hz[i][3] + 0.06, { shadow: false }); i = j + 1; }
    for (let i = 0; i < vx.length;) { let j = i; while (j + 1 < vx.length && vx[j + 1][2] === vx[i][2] && Math.abs(vx[j + 1][3] - vx[j][3] - cell) < 1e-6) j++; k.solid(vx[i][2] - 0.06, 0, vx[i][3], vx[i][2] + 0.06, 1.6, vx[j][3] + cell, { shadow: false }); i = j + 1; }
    // stones, reeds and mud along the waterline
    for (let x = -21.5; x < 21.5; x += R(0.6, 1.6)) {
      const z = shoreZ(x) + R(-0.25, 0.35); if (inR([1.4, -22, 6.6, -11], x, z)) continue;
      if (k.rand() < 0.55) k.det.sphere('stone', [0x7a7670, 0x6a665e, 0x8a8478][k.rand() * 3 | 0], R(0.1, 0.3), { x, y: -0.04, z, sx: R(1, 1.6), sy: 0.55, sz: R(0.8, 1.3), ry: R(0, 3), ws: 7, hs: 5 });
      if (k.rand() < 0.5) k.decal('mud', x, 0.01, z + 0.6, 'floor', R(0.8, 1.4), R(0.6, 1), R(0, 3), 0.8);
    }
    for (const [cx, n] of [[-19.5, 26], [-15, 16], [-1.5, 9], [12, 14], [18.5, 22]]) for (let i = 0; i < n; i++) {
      const x = cx + R(-2.2, 2.2), z = shoreZ(x) - R(0.1, 1.4), hh = R(0.7, 1.28), a = R(0, TAU), lean = R(0, 0.25);
      if (Math.abs(x) > H - 0.2 || z < -H + 0.2) continue;
      k.det.box('plain', k.rand() < 0.3 ? 0x6a5a38 : 0x4a5a30, 0.012, hh, 0.012, { x: x + Math.cos(a) * lean * hh * 0.5, y: -0.12 + hh / 2, z: z + Math.sin(a) * lean * hh * 0.5, rz: Math.cos(a) * lean, rx: -Math.sin(a) * lean, b: 0 });
      if (k.rand() < 0.25) k.det.box('fabric', 0x4a3420, 0.03, 0.14, 0.03, { x: x + Math.cos(a) * lean * hh, y: -0.12 + hh - 0.05, z: z + Math.sin(a) * lean * hh, b: 0 });
    }
    for (const [cx, n] of [[-19, 16], [-14.5, 10], [12.5, 12], [18, 16]]) for (let i = 0; i < n; i++) {
      const x = cx + R(-2.4, 2.4), z = shoreZ(x) - R(0.5, 2.6); if (Math.abs(x) > H - 0.3 || z < -H + 0.3) continue;
      revolve(k, 'grass', x, -0.112, z, [[R(0.12, 0.26), 0], [0, 0]], 7, [0.22, 0.3, 0.18], { jit: arr(k, 7, 0.85, 1.1), rot: R(0, 6) });
    }
    // moonlight on the water: broken streaks from the dock out towards the moon
    for (let i = 0; i < 120; i++) {
      const t = k.rand() ** 0.8, z = -16 - t * 34, spread = 0.6 + t * 4.5, x = 3.6 + (z + 16) * 0.2 + (k.rand() + k.rand() - 1) * spread;
      if (water(x, z) && !inDock(x, z) && z < shoreZ(x) - 0.4) k.det.box('plain', 0xa8bce0, R(0.25, 1.2), 0.004, R(0.03, 0.1), { x, y: -0.115, z, b: 0, glow: R(0.35, 0.9) * (1 - t * 0.5) });
    }

    // ------------------------------------------------ the forest: trees all round, thick at the edges, trails through it
    const trees = [], treeOK = (x, z, gap) => trees.every(t => (t[0] - x) ** 2 + (t[1] - z) ** 2 > gap * gap);
    const clearOf = (x, z, p) => {
      if (z < shoreZ(x) + 1.3) return false;
      if (FOOT.some(r => inR(r, x, z, p + 1.0))) return false;
      if (inR(FIELD, x, z, p) || inR(RANGE, x, z, p) || inR(PARK, x, z, p + 1) || inR(ROAD, x, z, p + 0.5)) return false;
      if (pathDist(x, z) < p + 0.55) return false;
      for (const [cx, cz, r] of CLEAR) if (Math.hypot(x - cx, z - cz) < r + p + 0.6) return false;
      for (const [sx, sz] of [...this.survivalSpots, ...this.dummySpots]) if (Math.hypot(x - sx, z - sz) < 1.4) return false;
      for (const [cx, cz, r] of KEEP) if (Math.hypot(x - cx, z - cz) < r + p) return false;
      return true;
    };
    const plant = (x, z, s, o) => { trees.push([x, z]); const t = k.rand(); if (o?.kind === 'pine' || t < 0.74) pine(k, x, z, s, o); else if (t < 0.86) broadleaf(k, x, z, s * 0.95, { ...o, birch: true }); else if (t < 0.95) broadleaf(k, x, z, s, o); else deadTree(k, x, z, s); };
    // a few lone trees in and around the field
    for (const [x, z, s, kind] of [[8.6, -12.2, 1.1, 'pine'], [-4.9, -1.6, 1.0, 'oak'], [8.4, 1.6, 0.9, 'birch'], [-3.2, 8.2, 1.1, 'pine'], [-4.4, -11.3, 1.0, 'pine'], [9.2, 8.6, 1.0, 'pine'], [-7.2, -5.0, 0.95, 'dead']]) {
      trees.push([x, z]); if (kind === 'pine') pine(k, x, z, s); else if (kind === 'oak') broadleaf(k, x, z, s); else if (kind === 'birch') broadleaf(k, x, z, s, { birch: true }); else deadTree(k, x, z, s);
    }
    // the rope swing: an old oak leaning out over the water at the west shore
    { const x = -17.6, z = -13.3; trees.push([x, z]); broadleaf(k, x, z, 1.15);
      k.det.tube('bark', 0x6a5c50, [[x, 3.6, z], [x + 0.2, 4.4, z - 1.2], [x + 0.35, 4.7, z - 2.6]], 0.11, { seg: 6, n: 6 });
      k.det.tube('fabric', 0xb8a888, [[x + 0.3, 4.62, z - 2.2], [x + 0.33, 2.6, z - 2.25], [x + 0.3, 1.15, z - 2.2]], 0.012, { seg: 4, n: 6 });
      k.det.rod('wood2', 0x8a6a50, 0.025, 0.45, { x: x + 0.3, y: 1.12, z: z - 2.2, ry: 0.4 }); }
    for (let i = 0; i < 5200 && trees.length < 162; i++) {
      const x = R(-H + 0.4, H - 0.4), z = R(-H + 0.4, H - 0.4), edge = Math.min(H - Math.abs(x), H - Math.abs(z));
      if (!clearOf(x, z, 0.3) || !treeOK(x, z, edge < 3 ? 1.9 : 2.6)) continue;
      plant(x, z, R(0.75, 1.2));
    }
    // beyond the edge: more forest (no collision; the edge stops you anyway)
    for (let i = 0; i < 2600; i++) {
      const x = R(-H - 8, H + 8), z = R(-H, H + 8);
      if (Math.abs(x) < H + 0.4 && Math.abs(z) < H + 0.4) continue;
      if (z < shoreZ(x) + 1 || inR([0.5, 20, 7, 40], x, z) || !treeOK(x, z, 2.9)) continue;
      trees.push([x, z]); if (k.rand() < 0.86) pine(k, x, z, R(0.85, 1.3), { lo: true, solid: false }); else broadleaf(k, x, z, R(0.9, 1.2), { solid: false, birch: k.rand() < 0.5 });
    }
    // and a black wall of pines further out, and on the far shore of the lake
    const farTree = (x, z, s) => { const h = (10 + k.rand() * 8) * s, r0 = h * 0.22, t = tintMul(PINE, 0.55 + k.rand() * 0.25); revolve(k, 'grass', x, 0, z, [[r0, h * 0.15], [0, h * 0.75]], 5, t, { jit: arr(k, 5, 0.7, 1.2), rot: k.rand() * 6 }); revolve(k, 'grass', x, 0, z, [[r0 * 0.7, h * 0.5], [0, h]], 5, t, { jit: arr(k, 5, 0.7, 1.2), rot: k.rand() * 6 }); };
    for (let x = -90; x < 90; x += R(1.6, 3)) { farTree(x, -48 - R(0, 4), R(0.9, 1.4)); farTree(x + 1, -54 - R(0, 4), R(1.1, 1.6)); }
    for (let a = 0; a < TAU; a += R(0.055, 0.1)) {
      const ca = Math.cos(a), sa = Math.sin(a), d = R(34, 40), x = ca * d, z = sa * d;
      if (z < -12 || (Math.abs(x - 3.5) < 4 && z > 0)) continue;
      farTree(x, z, R(0.9, 1.4)); farTree(x * 1.18, z * 1.18, R(1.1, 1.6));
    }
    // undergrowth, rocks and fallen trees in the woods
    for (let i = 0, n = 0; i < 3000 && n < 112; i++) {
      const x = R(-H - 3, H + 3), z = R(-H, H + 3); if (!clearOf(x, z, -0.2) || pathDist(x, z) < 0.3) continue;
      shrub(k, x, z, R(0.8, 1.6)); n++;
    }
    for (let i = 0, n = 0; i < 800 && n < 26; i++) { const x = R(-H, H), z = R(-H, H); if (!clearOf(x, z, 0) || !treeOK(x, z, 1)) continue; rock(k, x, z, R(0.2, 0.75), true); n++; }
    for (const [x, z, a, L, rr] of [[-20.6, -3, 0.2, 4.5, 0.26], [-15.6, 16.6, 0.3, 3.4, 0.22], [-20.2, 17.6, 2.2, 3.8, 0.24], [20.4, 9.4, 1.7, 5, 0.28], [-15.5, -12.6, 0.4, 3.4, 0.2], [17.2, 21, 0.1, 4.2, 0.24]]) {
      const a0 = [x - Math.cos(a) * L / 2, z + Math.sin(a) * L / 2], a1 = [x + Math.cos(a) * L / 2, z - Math.sin(a) * L / 2];
      if (trees.some(t => segDist(t[0], t[1], a0, a1) < 0.55)) continue;
      fallenLog(k, x, z, a, L, rr);
    }
    for (let i = 0; i < 30; i++) { const x = R(-H + 1, H - 1), z = R(-H + 2, H - 1); if (clearOf(x, z, 0)) k.decal('grime', x, 0, z, 'floor', R(1.5, 3), R(1.2, 2.5), R(0, 3), 0.7); }

    // ------------------------------------------------ the cabin row
    CABINS.forEach(([x, z, rot, mood], i) => cabin(k, x, z, rot, mood, i + 1));
    k.place('signpost', -11.1, 0, -1.6, 0.3);
    // pole light at the junction where the field path meets the cabin row
    const pole = (x, z, on, power = 1.6) => { k.det.lathe('bark', 0x7a6a5a, [[0.11, -0.05], [0.1, 1], [0.08, 4.0], [0, 4.05]], { seg: 6, x, z }); k.det.box('wood2', 0x7a6a5a, 0.7, 0.08, 0.08, { x: x + 0.3, y: 3.7, z, b: 0.01 }); k.solid(x - 0.1, 0, z - 0.1, x + 0.1, 4, z + 0.1); wallLight(k, x + 0.55, 3.55, z, power, 0xffc888, 10, on); k.wire([[x, 3.9, z], [x + 0.55, 3.75, z]], 0.006); };
    pole(-10.9, 2.2, true, 2.2);
    pole(-11.2, 11.2, false);
    k.wire([[-10.9, 3.95, 2.2], [-14.3, 2.45, 2.6]], 0.006); k.wire([[-10.9, 3.95, 2.2], [-11.2, 3.95, 11.2]], 0.006); k.wire([[-11.2, 3.95, 11.2], [-14.3, 2.45, 10.6]], 0.006);
    k.wire([[-10.9, 3.95, 2.2], [-10.62, 2.5, 4.2]], 0.006); k.wire([[-10.9, 3.95, 2.2], [-6.5, 3.4, -3.5], [-5.1, 2.5, -9.6]], 0.006);
    k.decal('mud', -12.5, 0.013, -2.4, 'floor', 0.9, 0.9, 0.3); k.decal('mud', -12.6, 0.013, 6.5, 'floor', 0.9, 0.9, 1.3); k.decal('mud', -9, 0.013, 1.0, 'floor', 0.9, 0.9, 2.2);
    k.scatter(-13.6, -6, -11.4, 12, { firewood: 1, ball: 1, paddle: 1, magazine: 1, log: 1 }, 4, { pad: 0.2 });

    // ------------------------------------------------ the fire circle: still burning, log benches, chairs
    const [fx, fz] = FIRE;
    k.place('firering', fx, 0, fz, 0.4);
    k.lamp(fx, 0.9, fz, 0xff7a2a, 3.2, 11); k.halo(fx, 0.45, fz, 0xff8a38, 0.9);
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + R(0, 1), d = R(0, 0.15), hh = R(0.4, 0.85); k.det.lathe('plain', i % 2 ? 0xffb040 : 0xff7020, [[0.09, 0], [0.07, hh * 0.4], [0, hh]], { seg: 5, x: fx + Math.cos(a) * d, y: 0.1, z: fz + Math.sin(a) * d, rz: R(-0.2, 0.2), rx: R(-0.2, 0.2), glow: i % 2 ? 2.6 : 2.0 }); }
    k.decal('scorch', fx, 0, fz, 'floor', 2.0, 2.0, 0.3);
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU + 0.35, d = 2.7, x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d, along = a + PI / 2;
      k.det.lathe('bark', 0x8a7a68, [[0, 0, 'endgrain', 0xc8b090], [0.19, 0, 'bark', 0x8a7a68], [0.2, 0.1], [0.19, 1.9], [0.18, 2.0, 'endgrain', 0xc0a888], [0, 2.0]], { seg: 9, rz: -PI / 2, ry: -along, x: x - Math.cos(along) * 1.0, y: 0.18, z: z - Math.sin(along) * 1.0 });
      for (const t of [-0.6, 0, 0.6]) k.solid(x + Math.cos(along) * t - 0.2, 0, z + Math.sin(along) * t - 0.2, x + Math.cos(along) * t + 0.2, 0.36, z + Math.sin(along) * t + 0.2);
    }
    k.place('stump', fx - 3.9, 0, fz - 1.2); k.place('stump', fx + 1.9, 0, fz - 3.6);
    k.place('campchair', fx + 1.6, 0, fz + 1.4, -2.3); k.place('campchair', fx - 1.9, 0, fz + 0.9, 2.0);
    k.place('cooler', fx - 3.4, 0, fz + 2.0, 0.6); k.place('lantern', fx - 3.9, 0.45, fz - 1.2, 0, { fixed: true }); k.lamp(fx - 3.9, 0.75, fz - 1.2, 0xffc070, 0.5, 3.5);
    // the woodpile
    for (let i = 0; i < 9; i++) k.det.lathe('bark', 0x8a7a68, [[0, 0, 'endgrain', 0xd0b898], [0.09, 0, 'bark', 0x8a7a68], [0.09, 0.55], [0, 0.55, 'endgrain', 0xd0b898]], { seg: 7, rz: -PI / 2, x: fx - 4.9 + (i % 4) * 0.19 + (i >= 4 ? 0.09 : 0) + (i >= 7 ? 0.09 : 0), y: 0.09 + (i >= 4 ? 0.16 : 0) + (i >= 7 ? 0.16 : 0), z: fz + 1.6 - 0.27 });
    k.solid(fx - 4.95, 0, fz + 1.3, fx - 4.1, 0.5, fz + 1.9);
    k.scatter(fx - 5.2, fz - 4, fx + 3.4, fz + 3.6, { firewood: 4, log: 2, bottle: 2, soda: 1, mug: 1, pot: 1, kettle: 1, beans: 2, sleepingbag: 1, paddle: 1 }, 10, { pad: 0.08 });
    k.decal('mud', fx + 2.8, 0, fz + 2.6, 'floor', 1, 1, 0.4);

    // ------------------------------------------------ the field: flagpole, swing set, picnic tables
    for (let i = 0, n = 0; i < 200 && n < 16; i++) {
      const x = R(-5, 9), z = R(-12, 8), r = R(0.8, 2.4);
      if (Math.hypot(x - FIRE[0], z - FIRE[1]) < 4.2 + r || pathDist(x, z) < r || z < shoreZ(x) + 1.4 + r) continue;
      revolve(k, 'grass', x, 0.0015 + n * 0.0003, z, [[r, 0], [r * 0.5, 0], [0, 0]], 20, tintMul(T.field, n % 3 ? 0.87 : 1.08), { jit: arr(k, 20, 0.82, 1.14) }); n++;
    }
    k.det.cyl('concrete', 0x9a968c, 0.3, 0.12, { x: 6.5, z: -8, seg: 10 }); k.det.cyl('steel', 0xc8ccd0, 0.05, 7.6, { x: 6.5, z: -8, r2: 0.07, seg: 8 }); k.det.sphere('chrome', 0xd8c080, 0.08, { x: 6.5, y: 7.65, z: -8, ws: 8, hs: 6 });
    k.det.tube('fabric', 0xd8d0c0, [[6.56, 7.5, -8], [6.6, 4, -8], [6.56, 1.2, -8]], 0.004, { seg: 3, n: 6 });
    k.det.ext('canvas', 0x6a5a58, [[0, 0], [0.9, -0.05], [0.85, -0.4], [0.95, -0.62], [0, -0.58]], 0.006, { x: 6.55, y: 7.4, z: -8, ry: -0.3, bevel: 0 });
    k.solid(6.3, 0, -8.2, 6.7, 1.5, -7.8);
    // the swing set, one seat hanging by a single chain
    const sx0 = -4.2, sx1 = -0.8, sz = 5.5, sy = 2.45;
    for (const x of [sx0, sx1]) { for (const d of [-1, 1]) k.det.tube('paint', 0x4a6a8a, [[x, 0, sz + d * 0.9], [x, sy, sz]], 0.03, { seg: 6, n: 2 }); k.solid(x - 0.08, 0, sz - 0.95, x + 0.08, 1.4, sz + 0.95); }
    k.det.rod('paint', 0x4a6a8a, 0.035, sx1 - sx0 + 0.1, { x: (sx0 + sx1) / 2, y: sy, z: sz });
    for (const [x, twist] of [[-3.3, 0], [-1.7, 1]]) {
      const seatY = 0.55;
      if (!twist) { for (const d of [-0.2, 0.2]) k.det.tube('steel', 0x8a8a88, [[x + d, sy, sz], [x + d, seatY, sz]], 0.006, { seg: 3, n: 2 }); k.det.box('rubber', 0x2a2a2a, 0.46, 0.03, 0.16, { x, y: seatY, z: sz, b: 0.01 }); }
      else { k.det.tube('steel', 0x8a8a88, [[x - 0.2, sy, sz], [x - 0.2, 0.62, sz]], 0.006, { seg: 3, n: 2 }); k.det.box('rubber', 0x2a2a2a, 0.46, 0.03, 0.16, { x: x - 0.2, y: 0.4, z: sz, rz: 1.35, b: 0.01 }); k.det.tube('steel', 0x8a8a88, [[x + 0.2, sy, sz], [x + 0.21, 1.6, sz + 0.02], [x + 0.19, 1.2, sz]], 0.006, { seg: 3, n: 3 }); }
    }
    k.decal('mud', -3.3, 0, sz, 'floor', 0.9, 0.6, 0); k.decal('mud', -1.7, 0, sz, 'floor', 0.9, 0.6, 0);
    for (const [x, z, r] of [[6.4, -11.9, 0.15], [7.2, 6.8, -0.2]]) { const t = k.place('picnictable', x, 0, z, r); k.fillShelf(t, { plate: 1, mug: 1, bottle: 1, magazine: 2, flakes: 1 }, 0.35); }
    // notice board by the mess hall door
    for (const dz of [-0.75, 0.75]) k.det.box('wood2', 0x8a7058, 0.1, 2.1, 0.1, { x: 8.3, y: 1.05, z: -10.8 + dz, b: 0.008 });
    k.det.box('plywood', 0xb8a080, 0.04, 0.95, 1.5, { x: 8.32, y: 1.45, z: -10.8, b: 0.004 });
    for (let i = 0; i < 7; i++) k.det.box('paper', [0xf0ead8, 0xe8e0a8, 0xd8e0e8][i % 3], 0.005, R(0.2, 0.32), R(0.16, 0.24), { x: 8.29, y: R(1.1, 1.8), z: -10.8 + R(-0.6, 0.6), rx: R(-0.15, 0.15), b: 0 });
    k.solid(8.22, 0, -11.6, 8.4, 1.95, -10.0);

    // ------------------------------------------------ the entrance arch over the drive, and the gate at the road
    const ax0 = 1.3, ax1 = 5.7, az = 11.2;
    for (const x of [ax0, ax1]) { k.det.lathe('bark', 0x7a6a5a, [[0.2, -0.05], [0.18, 1], [0.16, 4.3], [0, 4.35]], { seg: 7, x, z: az }); k.solid(x - 0.18, 0, az - 0.18, x + 0.18, 4.2, az + 0.18); }
    k.det.lathe('bark', 0x7a6a5a, [[0, 0, 'endgrain', 0xc0a888], [0.17, 0, 'bark', 0x7a6a5a], [0.16, 5.4], [0, 5.4, 'endgrain', 0xc0a888]], { seg: 8, rz: -PI / 2, x: (ax0 + ax1) / 2 - 2.7, y: 4.05, z: az });
    k.det.box('wood2', 0x6a4a34, 3.5, 1.0, 0.06, { x: (ax0 + ax1) / 2, y: 3.25, z: az, b: 0.01 });
    for (const x of [ax0 + 0.7, ax1 - 0.7]) k.det.box('steel', 0x4a4a4a, 0.015, 0.25, 0.015, { x, y: 3.85, z: az, b: 0 });
    letters(k, 'CAMP', (ax0 + ax1) / 2, 3.47, az + 0.03, 0.075, [1, 0], [0, 1]); letters(k, 'BLACKWATER', (ax0 + ax1) / 2, 3.02, az + 0.03, 0.06, [1, 0], [0, 1]);
    letters(k, 'CAMP', (ax0 + ax1) / 2, 3.47, az - 0.03, 0.075, [-1, 0], [0, -1]); letters(k, 'BLACKWATER', (ax0 + ax1) / 2, 3.02, az - 0.03, 0.06, [-1, 0], [0, -1]);
    for (const x of [1.6, 5.9]) { k.det.cyl('paint', 0x6a6a62, 0.07, 1.3, { x, z: 21.5, seg: 8 }); k.solid(x - 0.08, 0, 21.4, x + 0.08, 1.3, 21.6); }
    k.det.rod('paint', 0xc8b030, 0.035, 4.2, { x: 3.75, y: 1.05, z: 21.5 }); k.det.rod('paint', 0xc8b030, 0.03, 4.2, { x: 3.75, y: 0.6, z: 21.5 });
    for (let i = 0; i < 6; i++) k.det.tube('paint', 0xc8b030, [[1.75 + i * 0.75, 0.6, 21.5], [2.1 + i * 0.75, 1.05, 21.5]], 0.02, { seg: 4, n: 2 });
    k.det.torus('steel', 0x8a8a8a, 0.05, 0.008, { x: 5.6, y: 0.85, z: 21.5, ts: 10, rs: 4 }); k.det.box('steel', 0x5a5a5a, 0.07, 0.09, 0.03, { x: 5.62, y: 0.72, z: 21.52, b: 0.005 });
    k.solid(1.6, 0, 21.42, 5.9, 1.3, 21.58);

    // ------------------------------------------------ the lot: the van with its lights on, an old sedan, a street lamp
    k.place('van', 0.4, 0, 16.9, PI / 2);
    for (const dx of [-0.68, 0.68]) { k.det.box('plain', 0xfff2d0, 0.25, 0.14, 0.02, { x: 0.4 + dx, y: 0.72, z: 14.47, b: 0, glow: 3 }); k.halo(0.4 + dx, 0.72, 14.38, 0xfff0c8, 0.35); }
    k.lamp(0.4, 0.9, 13.2, 0xfff0d0, 2.4, 10); k.lamp(0.4, 0.8, 11.0, 0xfff0d0, 1.6, 9);
    k.place('sedan', 6.6, 0, 17.8, PI / 2 + 0.12);
    k.place('streetlamp', -2.4, 0, 13.7, 0);
    for (const x of [-1.8, 2.4]) k.det.lathe('bark', 0x8a7a68, [[0, 0, 'endgrain', 0xc8b090], [0.11, 0, 'bark', 0x8a7a68], [0.11, 1.7], [0, 1.7, 'endgrain', 0xc8b090]], { seg: 7, rz: -PI / 2, x: x - 0.85, y: 0.11, z: 20.0 });
    k.place('dumpster', 10.2, 0, 20.4, PI);
    k.scatter(-2.6, 13.4, 8.8, 20.2, { trashbag: 2, cone: 1, cooler: 1, tyre: 1, gascan: 1, sleepingbag: 1, boxM: 1 }, 7, { pad: 0.25 });
    k.scatter(8.6, 18.5, 11.5, 21.5, { trashbag: 3, trashcan: 1, boxM: 1 }, 4, { pad: 0.1 });
    k.decal('oil', 0.4, 0, 16.5, 'floor', 1.4, 1, 0.2); k.decal('oil', 6.5, 0, 17.6, 'floor', 1.1, 0.9, 1.6); k.decal('mud', 3.6, 0.013, 12.2, 'floor', 1.2, 1.2, 0.3); k.decal('mud', 3.2, 0.013, 9.4, 'floor', 1.2, 1.2, 1.7); k.decal('oil', 3.4, 0.013, 10.6, 'floor', 0.7, 0.5, 0.4);

    // ------------------------------------------------ the mess hall: supper still on the tables
    {
      const [x0, z0, x1, z1] = MESS, h = 3.0;
      k.floor(x0, z0, x1, z1, 'linoleum');
      shell(k, x0, z0, x1, z1, h, 'woodFloor', 'paneling', {
        w: { doors: [{ p: -8.5, w: 1.6, h: 2.2 }], windows: [{ p: -11.3, ...LIT }, { p: -5.7, ...LIT }] },
        n: { windows: [{ p: 11.6, ...LIT }, { p: 14.2, ...DIM }, { p: 18.5, ...DARK }] },
        s: { doors: [{ p: 20.3 }], windows: [{ p: 11.6, ...LIT }, { p: 14.4, ...LIT }] },
        e: { windows: [{ p: -10.5, ...DARK }, { p: -6.5, ...DARK }] },
      });
      k.wall(17, z0 + 0.1, 17, z1 - 0.1, h, 'woodFloor', { doors: [{ at: 4.4, w: 1.0 }], trimTint: 0x6a5040 });
      roof(k, x0, z0, x1, z1, h, { along: 'x', pitch: 0.6, mat: 'corrugated', tint: [0.34, 0.42, 0.36] });
      deck(k, 8.7, -9.9, x0 - 0.1, -7.1, 0.17, 'z'); wallLight(k, 9.72, 2.55, -9.6, 1.1, 0xffc888, 7);
      k.det.box('wood2', 0x6a5040, 0.12, 0.08, 0.08, { x: 9.84, y: 2.66, z: -9.6, b: 0.005 });
      // the dinner triangle hanging by the door, its striker on a string
      { const tx = 9.8, ty = 1.75, tz = -7.3, r = 0.2; k.det.box('wood2', 0x6a5040, 0.12, 0.06, 0.06, { x: 9.86, y: 2.2, z: tz, b: 0.005 }); k.det.tube('steel', 0x8a8a8a, [[tx, 2.17, tz], [tx, ty + r * 0.95, tz]], 0.003, { seg: 3, n: 2 });
        const c = [0, 1, 2].map(i => [tz + Math.sin(i / 3 * TAU) * r, ty + Math.cos(i / 3 * TAU) * r]);
        for (let i = 0; i < 3; i++) { const [za, ya] = c[i], [zb, yb] = c[(i + 1) % 3]; if (i === 2) continue; k.det.tube('steel', 0x9a9a98, [[tx, ya, za], [tx, yb, zb]], 0.008, { seg: 5, n: 2 }); }
        k.det.tube('steel', 0x9a9a98, [[tx, c[2][1], c[2][0]], [tx, c[0][1] - 0.03, c[0][0] - 0.03]], 0.008, { seg: 5, n: 2 });
        k.det.tube('fabric', 0xc8b890, [[tx, 2.17, tz + 0.05], [tx - 0.02, 1.5, tz + 0.25]], 0.003, { seg: 3, n: 2 }); k.det.rod('steel', 0x9a9a98, 0.006, 0.3, { x: tx - 0.02, y: 1.35, z: tz + 0.27, rz: PI / 2 }); }
      k.wire([[10.4, 2.75, -3.6], [11.4, 2.3, 2.6]], 0.006);
      const tables = [[12, -11], [15, -11], [12, -6], [15, -6]];
      for (const [x, z] of tables) { const t = k.place('picnictable', x, 0, z, (k.rand() - 0.5) * 0.06); k.fillShelf(t, { plate: 2, mug: 1, cereal: 2, flakes: 2, beans: 1, magazine: 1, game3: 1 }, 0.36); }
      k.fillShelf(k.place('woodshelf', 13.5, 0, z0 + 0.1, 0, { back: true }), { game1: 2, game2: 2, game3: 2, book: 2, boxS: 2, magazine: 2, frame: 1, radio: 1 }, 0.6, { stack: ['game1', 'game2', 'game3', 'magazine', 'boxS'] });
      const lf = k.place('cardtable', 10.6, 0, -4.6, 0.05); k.fillShelf(lf, { teddy: 1, ball: 1, boxS: 1, book: 1, duck: 1, toytruck: 1, lantern: 1 }, 0.85);
      k.pile('boxM', 16.5, -4.5, 2, 0.1);
      k.scatter(10.3, -12.8, 16.8, -4.2, { chair: 1, plate: 1, soda: 1, ball: 1, magazine: 2, cereal: 1 }, 5, { pad: 0.08 });
      // kitchen: counter, pantry, fridge, freezer, island
      k.det.box('plywood', 0xc8b8a0, 0.66, 0.06, 6.6, { x: 20.55, y: 0.91, z: -8.5, b: 0.005 });
      k.det.box('paint', 0xe0dcd0, 0.6, 0.88, 6.5, { x: 20.57, y: 0.44, z: -8.5, b: 0.01 });
      for (let i = 0; i < 6; i++) k.det.box('steel', 0xc8c8c0, 0.01, 0.02, 0.12, { x: 20.26, y: 0.75, z: -11.2 + i * 1.08, b: 0 });
      k.det.box('steel', 0xd0d4d8, 0.5, 0.18, 0.7, { x: 20.55, y: 0.85, z: -6.0, b: 0.01 }); k.det.box('plain', 0x2a2a2a, 0.4, 0.005, 0.6, { x: 20.55, y: 0.945, z: -6.0 });
      k.solid(20.22, 0, -11.8, 20.9, 0.94, -5.2);
      k.fillShelf(surf(0.94, 20.27, 20.83, -11.6, -6.5, -PI / 2, 0.8), KITCHEN, 0.6);
      for (const x of [17.9, 19.5]) k.fillShelf(k.place('woodshelf', x, 0, z0 + 0.1, 0, { back: true }), PANTRY, 0.62);
      k.place('fridge', 17.7, 0, z1 - 0.1, PI, { back: true }); k.place('freezer', 18.9, 0, z1 - 0.1, PI, { back: true });
      const isl = k.place('table', 18.7, 0, -8.6, PI / 2); k.fillShelf(isl, { pot: 1, pan: 1, kettle: 1, plate: 2, jar: 1, soup: 1, mug: 1 }, 0.8);
      k.scatter(17.3, -12.3, 20, -5, { bucket: 1, bleach: 1, boxM: 1, pot: 1, soup: 1, beans: 1 }, 5, { pad: 0.08 });
      bulb(k, 12.2, -8.5, h - 0.16, 0.45, { power: 1.9, radius: 8 }); bulb(k, 14.4, -8.5, h - 0.16, 0.45, { power: 1.1, radius: 7, col: 0xffb870 }); bulb(k, 12.2, -5.8, h - 0.16, 0.45, { on: false });
      tubeLight(k, 18.8, -8.5, h - 0.6, h - 0.16, 'x', 1.6, true);
      k.decal('grime', 13.5, 0, -8.5, 'floor', 6, 3, 0.1); k.decal('mud', 11, 0, -8.5, 'floor', 1, 1, 0.4); k.decal('mud', 12.8, 0, -8.2, 'floor', 1, 1, 1.4);
      k.decal('oldblood', 18.9, 0, -9.6, 'floor', 1.0, 0.8, 0.6); k.decal('oldblood', 18.2, 0, -10.6, 'floor', 0.5, 0.5, 2.2); k.decal('hand', 20.22 - 0.0, 0.9, -10.2, '-x', 0.3, 0.35, 0.3);
      k.decal('grime', 19, 0, -8.5, 'floor', 3.5, 6, 0); k.decal('web', 10.12, 2.8, -12.88, '+x', 0.5, 0.5); k.decal('damp', 20.88, 2.4, -12, '-x', 1.4, 1.0);
    }

    // ------------------------------------------------ the lodge: the office and the nurse's room
    {
      const [x0, z0, x1, z1] = LODGE, h = 2.6;
      k.floor(x0, z0, 15, z1, 'carpet'); k.floor(15, z0, x1, z1, 'woodFloor');
      shell(k, x0, z0, x1, z1, h, 'drywall', 'paneling', {
        w: { doors: [{ p: 6.5 }], windows: [{ p: 4.4, ...LIT }, { p: 8.6, ...LIT }] },
        n: { windows: [{ p: 12.6, ...LIT }, { p: 17, ...DARK }] },
        s: { doors: [{ p: 17.3 }], windows: [{ p: 12.2, ...LIT }] },
        e: { windows: [{ p: 6.5, ...DARK }] },
      });
      k.wall(15, z0 + 0.1, 15, z1 - 0.1, h, 'drywall', { doors: [{ at: 1.9 }], trimTint: 0x6a5040 });
      roof(k, x0, z0, x1, z1, h, { along: 'x', pitch: 0.65, tint: [0.44, 0.42, 0.4] });
      deck(k, 9.4, 5.0, x0 - 0.1, 8.0, 0.17, 'z');
      for (const z of [5.1, 7.9]) { k.det.box('wood2', 0x8a7058, 0.1, 2.35, 0.1, { x: 9.5, y: 1.35, z, b: 0.01 }); k.solid(9.45, 0, z - 0.05, 9.55, 2.4, z + 0.05); }
      k.det.box('oldwood', 0x7a7068, 1.9, 0.05, 3.3, { x: 10.0, y: 2.52, z: 6.5, rz: -0.12, b: 0 });
      wallLight(k, 10.4, 2.3, 7.4, 1.2, 0xffc888, 7);
      k.place('chair', 10.2, 0.17, 5.6, 1.2);
      // office
      const desk = k.place('table', 12.6, 0, 8.7, 0); k.place('lamp', 12.15, desk.levels[0].y, 8.85, 0.3, { fixed: true }); k.lamp(12.15, 1.35, 8.85, 0xffc070, 1.1, 5.5);
      k.fillShelf(desk, { radio: 1, clock: 1, book2: 1, magazine: 1, mug: 1, frame: 1 }, 0.85);
      k.place('chair', 12.6, 0, 8.05, PI + 0.3);
      for (const x of [13.65, 14.2]) { const f = k.place('filecab', x, 0, z0 + 0.1, 0, { back: true }); k.fillShelf(f, { filebox: 1, book: 1, clock: 1 }, 0.6); }
      k.fillShelf(k.place('woodshelf', 14.0, 0, z1 - 0.1, PI, { back: true }), { book: 3, book2: 1, bible: 1, frame: 2, magazine: 3, filebox: 2, radio: 1, game2: 1 }, 0.62, { stack: ['magazine', 'filebox'] });
      k.place('armchair', 11.75, 0, 4.0, 0.6);
      k.scatter(11.2, 3.2, 14.8, 9.8, { filebox: 1, boxS: 1, magazine: 2, book: 1, bin: 1 }, 5, { pad: 0.1 });
      // bulletin board on the partition
      k.det.box('plywood', 0xa88a68, 0.03, 0.9, 1.4, { x: 14.88, y: 1.5, z: 7.8, b: 0.004 });
      for (let i = 0; i < 9; i++) k.det.box('paper', [0xf0ead8, 0xe8e0a8, 0xd8e0e8, 0xf0d0c8][i % 4], 0.004, R(0.18, 0.3), R(0.14, 0.22), { x: 14.86, y: R(1.15, 1.85), z: 7.8 + R(-0.55, 0.55), rx: R(-0.2, 0.2), b: 0 });
      k.decal('grime', 13, 0, 6.5, 'floor', 3.4, 5.5, 0.4); k.decal('mud', 11.5, 0, 6.5, 'floor', 1, 1, 0.2);
      // nurse's room / storage
      const cot = k.place('bunkbed', x1 - 0.1, 0, 5.2, -PI / 2, { back: true }); k.fillShelf(cot, { sleepingbag: 1, teddy: 1, book: 1 }, 0.4);
      for (const x of [16.0, 17.35]) { const s = k.place('metalshelf', x, 0, z0 + 0.1, 0, { back: true }); k.fillShelf(s, { bin: 1, boxS: 4, filebox: 2, extinguisher: 1, bleach: 1, jar: 3, lantern: 1, battery: 1, ducttape: 1, cereal: 1 }, 0.6); }
      k.fillShelf(k.place('woodshelf', 15.1, 0, 8.2, PI / 2, { back: true }), { boxS: 3, jar: 3, bottle: 2, book: 1, teddy: 1, bunny: 1, magazine: 2, block: 2 }, 0.56);
      k.scatter(15.4, 4.2, 18.0, 9.7, { teddy: 1, ball: 1, bucket: 1, boxM: 1, sleepingbag: 1, toytruck: 1 }, 5, { pad: 0.1 });
      bulb(k, 16.33, 6.8, h - 0.16, 0.3, { power: 0.7, col: 0xffb070, radius: 5 });
      k.decal('oldblood', 17.6, 0, 5.4, 'floor', 1.1, 0.9, 1.2); k.decal('web', 18.88, 2.45, 9.88, '-x', 0.45, 0.45); k.decal('damp', 17, 2.3, z0 + 0.102, '+z', 1.6, 0.8);
    }

    // ------------------------------------------------ the maintenance shed: tools and power tools
    {
      const [x0, z0, x1, z1] = SHED, h = 2.5;
      k.floor(x0, z0, x1, z1, 'concrete');
      shell(k, x0, z0, x1, z1, h, 'plywood', 'corrugated', { w: { doors: [{ p: 16.5, w: 1.6, h: 2.15 }] }, n: { windows: [{ p: 14.6, ...DARK }] }, s: { windows: [{ p: 15.6, ...DIM }] } }, { trim: 0x5a5a58 });
      roof(k, x0, z0, x1, z1, h, { along: 'x', pitch: 0.35, mat: 'corrugated', tint: [0.62, 0.5, 0.42], gable: 'corrugated', gableTint: [0.8, 0.8, 0.82], over: 0.3 });
      const wb = k.place('workbench', x1 - 0.1, 0, 16.6, -PI / 2, { back: true });
      k.place('benchgrinder', x1 - 0.45, 0.9, 15.75, -PI / 2);
      k.fillShelf(wb, [...TOOLS, ...POWER, 'battery', 'charger', 'spraycan', 'mug'], 0.85, { levels: [0] });
      k.fillShelf(wb, { paintcan: 2, toolbox: 1, socketset: 1, gascan: 1, bucket: 1, carbattery: 1 }, 0.9, { levels: [1] });
      for (const x of [13.2, 14.6]) { const s = k.place('metalshelf', x, 0, z0 + 0.1, 0, { back: true }); k.fillShelf(s, { paintcan: 2, paintquart: 3, spraycan: 3, motoroil: 1, gascan: 1, boxS: 3, battery: 2, toolbox: 1, socketset: 1, charger: 1 }, 0.6); }
      k.place('mower', 13.0, 0, 18.2, 0.3);
      k.scatter(12.3, 15.0, 16.1, 18.8, { shopvac: 1, cordreel: 1, worklight: 1, sledge: 1, crowbar: 1, pipe: 1, propane: 1, gascan: 1, rope: 1, tyre: 1, circsaw: 1 }, 10, { pad: 0.06 });
      tubeLight(k, 14.5, 16.5, h - 0.55, h - 0.16, 'z', 2.2, true);
      k.decal('oil', 14.2, 0, 17.2, 'floor', 1.2, 0.9, 0.3); k.decal('oil', 15.8, 0, 15.3, 'floor', 0.7, 0.6, 1.1); k.decal('grime', 14.5, 0, 16.5, 'floor', 4, 4, 0);
      k.decal('rustdrip', 12.1 + 0.002, 1.6, 15.2, '+x', 0.4, 0.8);
    }

    // ------------------------------------------------ the boathouse
    {
      const [x0, z0, x1, z1] = BOAT, h = 2.6;
      k.floor(x0, z0, x1, z1, 'concrete');
      shell(k, x0, z0, x1, z1, h, 'plywood', 'paneling', {
        n: { doors: [{ p: -8.5, w: 3.4, h: 2.3, trim: false }] },
        s: { doors: [{ p: -6.0 }], windows: [{ p: -10.4, ...DARK }] },
        w: { windows: [{ p: -11.8, ...DARK }] }, e: { windows: [{ p: -10.7, ...DIM }] },
      });
      roof(k, x0, z0, x1, z1, h, { along: 'x', pitch: 0.55, tint: [0.46, 0.44, 0.42] });
      k.place('canoe', -9.6, 0, -10.17, 0);
      for (const x of [-11.2, -8.0]) { k.det.box('wood2', 0x7a6050, 0.06, 0.06, 0.55, { x, y: 1.3, z: -9.88, b: 0.004 }); }
      k.place('canoe', -9.6, 1.33, -10.15, 0.0, { tint: 0.8 });
      const wb = k.place('workbench', x0 + 0.1, 0, -12.3, PI / 2, { back: true });
      k.fillShelf(wb, { hammer: 1, handsaw: 1, rope: 1, ducttape: 1, paintbrush: 1, paintquart: 2, spraycan: 1, pliers: 1, utilityknife: 1, drill: 1, file: 1 }, 0.85, { levels: [0] });
      k.fillShelf(wb, { paintcan: 2, gascan: 1, bucket: 1, boxS: 1 }, 0.9, { levels: [1] });
      const ms = k.place('metalshelf', x1 - 0.1, 0, -12.8, -PI / 2, { back: true }); k.fillShelf(ms, { cooler: 1, lantern: 1, rope: 1, gascan: 1, motoroil: 1, sleepingbag: 1, boxS: 3, filebox: 2, paintquart: 2 }, 0.6);
      k.scatter(-11.3, -13.8, -5.3, -10.9, { paddle: 4, cooler: 1, crate: 1, log: 1 }, 6, { pad: 0.06 });
      bulb(k, -7.33, -11.8, h - 0.16, 0.3, { power: 1.1, col: 0xffc080, radius: 6 });
      k.decal('damp', -8.5, 0, -13.2, 'floor', 3, 1.6, 0); k.decal('mould', x0 + 0.102, 0.5, -10.6, '+x', 1.2, 0.8); k.decal('web', -5.12, 2.4, -13.88, '-x', 0.45, 0.45);
      // a life ring on the outside wall
      k.det.torus('paint', 0xe8e0d8, 0.24, 0.06, { x: -6.6, y: 1.5, z: z0 - 0.17, ts: 16, rs: 6 });
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; k.det.box('paint', 0xc02a20, 0.07, 0.07, 0.125, { x: -6.6 + Math.cos(a) * 0.24, y: 1.5 + Math.sin(a) * 0.24, z: z0 - 0.17, rz: a, b: 0.01 }); }
    }
    // canoes up on a rack on the beach
    const rz = -12.55;
    for (const x of [-3.1, -0.3]) for (const dz of [-0.55, 0.55]) k.det.box('wood2', 0x7a6050, 0.08, 0.52, 0.08, { x, y: 0.26, z: rz + dz, rx: dz > 0 ? 0.25 : -0.25, b: 0.006 });
    for (const x of [-3.1, -0.3]) { k.det.box('wood2', 0x7a6050, 0.1, 0.08, 1.2, { x, y: 0.5, z: rz, b: 0.006 }); k.solid(x - 0.1, 0, rz - 0.55, x + 0.1, 0.55, rz + 0.55); }
    k.place('canoe', -1.7, 0.54, rz, 0.03, { tint: 0.9 });
    k.solid(-4.0, 0.54, rz - 0.45, 0.6, 1.0, rz + 0.45);
    // the dock, out over the water
    {
      deck(k, 3, -19.5, 5, -12, 0.22, 'x', 0xa89888); deck(k, 1.5, -21.5, 6.5, -19.5, 0.22, 'z', 0xa89888);
      for (let z = -12.5; z > -21.6; z -= 2) for (const x of [2.95, 5.05]) k.det.cyl('bark', 0x6a6058, 0.09, 0.95, { x, y: -0.7, z, seg: 7 });
      for (const x of [1.45, 3.4, 4.6, 6.55]) k.det.cyl('bark', 0x6a6058, 0.09, 1.1, { x, y: -0.7, z: -21.55, seg: 7 });
      k.det.cyl('steel', 0x9a9a98, 0.04, 0.35, { x: 6.3, y: 0.2, z: -19.7, seg: 6 }); k.det.torus('fabric', 0xc8b890, 0.06, 0.012, { x: 6.3, y: 0.38, z: -19.7, rx: PI / 2, ts: 10, rs: 4 });
      k.place('lantern', 2.0, 0.22, -21.1, 0.3, { fixed: true }); k.lamp(2.0, 0.55, -21.1, 0xffc070, 0.9, 6); k.det.sphere('plain', 0xffd090, 0.03, { x: 2.0, y: 0.37, z: -21.1, glow: 2.6 }); k.halo(2.0, 0.37, -21.1, 0xffc070, 0.35);
      k.fillShelf(surf(0.22, 3.15, 4.85, -19.3, -13), { paddle: 2, cooler: 1, toolbox: 1, bottle: 2, sleepingbag: 1, magazine: 1, log: 1 }, 0.45);
      k.decal('oldblood', 4.1, 0.221, -17.5, 'floor', 0.8, 1.4, 0.2); k.decal('oldblood', 3.8, 0.221, -20.6, 'floor', 1.1, 0.9, 1.1); k.decal('hand', 4.9, 0.221, -20.9, 'floor', 0.3, 0.35, 2.5);
      k.place('canoe', 8.2, -0.27, -17.6, 0.55);   // one drifted off, upside down
    }

    // ------------------------------------------------ the archery range
    for (const [z, i] of [[-2, 0], [-0.2, 1], [1.6, 2]]) {
      const x = 20.3;
      for (const dz of [-0.45, 0.45]) k.det.box('wood2', 0x7a6a5a, 0.07, 1.5, 0.07, { x: x + 0.25, y: 0.75, z: z + dz, rz: -0.2, b: 0.005 });
      const th = PI / 2 + 0.2, ax = -Math.sin(th), ay = Math.cos(th);   // the boss's axis, pointing at the shooters
      k.det.cyl('canvas', 0xc8b080, 0.62, 0.22, { x: x - 0.02, y: 1.05, z, rz: th, seg: 16 });
      [[0.56, 0xe8e4d8], [0.45, 0x2a2a2a], [0.34, 0x2a5aa8], [0.23, 0xc02a20], [0.12, 0xe8c030]].forEach(([rr, col], q) => { const d = 0.22 + q * 0.003; k.det.cyl('paint', col, rr, 0.006, { x: x - 0.02 + ax * d, y: 1.05 + ay * d, z, rz: th, seg: 14, e: 0 }); });
      k.solid(x - 0.2, 0, z - 0.6, x + 0.35, 1.6, z + 0.6);
      if (i === 1) k.det.box('canvas', 0xb8a070, 0.9, 0.45, 1.3, { x: x + 0.9, y: 0.225, z: z + 0.2, ry: 0.2, b: 0.04 });
    }
    k.det.box('canvas', 0xb8a070, 0.9, 0.45, 1.3, { x: 21.2, y: 0.225, z: -2.6, ry: -0.1, b: 0.04 }); k.solid(20.6, 0, -3.2, 21.7, 0.45, -1.4);
    k.det.box('canvas', 0xa89060, 0.9, 0.45, 1.3, { x: 21.2, y: 0.675, z: -2.5, ry: 0.15, b: 0.04 }); k.solid(20.6, 0, 0.0, 21.7, 0.45, 1.0);
    for (const z of [-2.8, 2.3]) k.det.box('wood2', 0x7a6a5a, 0.1, 0.9, 0.1, { x: 12.6, y: 0.45, z, b: 0.008 });
    k.det.lathe('bark', 0x8a7a68, [[0, 0], [0.07, 0], [0.07, 5.2], [0, 5.2]], { seg: 6, rz: -PI / 2, ry: -PI / 2, x: 12.6, y: 0.86, z: -2.8 });
    k.solid(12.5, 0, -2.85, 12.7, 0.95, 2.35);
    k.scatter(13, -2.6, 19.5, 2.2, { ball: 1, cooler: 1, campchair: 1, log: 1 }, 4, { pad: 0.3 });

    // ------------------------------------------------ the tent clearing
    {
      const [cx, cz] = TENTS;
      for (const [x, z, r] of [[-12.6, 16.4, 0.3], [-7.4, 16.6, -0.55], [-11.6, 20.4, 0.08], [-7.6, 20.3, 2.75]]) k.place('tent', x, 0, z, r);
      k.place('firering', cx + 0.1, 0, cz + 0.2, 1.1, { light: false });
      k.decal('scorch', cx + 0.1, 0, cz + 0.2, 'floor', 1.6, 1.6, 1.1);
      k.place('campchair', cx - 1.3, 0, cz + 0.6, 1.8); k.place('campchair', cx + 1.2, 0, cz - 0.9, -0.9); k.place('stump', cx + 1.4, 0, cz + 1.2);
      k.place('cooler', cx - 0.9, 0, cz - 1.2, 0.3);
      k.place('lantern', cx + 1.4, 0.45, cz + 1.2, 0, { fixed: true }); k.lamp(cx + 1.4, 0.8, cz + 1.2, 0xffb860, 0.8, 5.5); k.det.sphere('plain', 0xffd090, 0.03, { x: cx + 1.4, y: 0.6, z: cz + 1.2, glow: 2.6 });
      k.scatter(cx - 4, cz - 3.6, cx + 3.6, cz + 3.6, CAMPGEAR, 14, { pad: 0.1 });
      k.decal('oldblood', -12.2, 0, 17.9, 'floor', 0.9, 0.7, 0.6); k.decal('mud', cx, 0, cz - 2.4, 'floor', 1, 1, 0.3);
      // a washing line between two trees
      k.det.tube('fabric', 0xd8d0c0, [[-14.6, 1.85, 15], [-12.6, 1.62, 13.6], [-10.6, 1.8, 12.3]], 0.004, { seg: 3, n: 8 });
      for (const [t, col] of [[0.25, 0x8a3a30], [0.45, 0xd8d0c0], [0.62, 0x3a5a7a]]) { const x = -14.6 + t * 4, z = 15 - t * 2.7; k.det.box('fabric', col, 0.36, 0.42, 0.01, { x, y: 1.45, z, ry: -0.6, b: 0 }); }
      for (const [x, z] of [[-14.6, 15], [-10.6, 12.3]]) { k.det.cyl('wood2', 0x7a6a5a, 0.04, 1.95, { x, z, seg: 6 }); k.solid(x - 0.05, 0, z - 0.05, x + 0.05, 1.9, z + 0.05); }
    }

    // ------------------------------------------------ the outhouse
    {
      const [x0, z0, x1, z1] = OUT, h = 2.2;
      k.floor(x0, z0, x1, z1, 'plywood');
      shell(k, x0, z0, x1, z1, h, 'plywood', 'plywood', { e: { doors: [{ p: 13.75, w: 0.75, h: 1.95 }] }, n: { windows: [{ p: -18.75, w: 0.35, y0: 1.7, y1: 1.95, ...DARK }] } });
      roof(k, x0, z0, x1, z1, h, { along: 'z', pitch: 0.5, over: 0.25, gable: 'plywood', gableTint: [0.8, 0.76, 0.7] });
      k.det.box('plywood', 0xb09870, 0.6, 0.46, 1.3, { x: x0 + 0.4, y: 0.23, z: 13.75, b: 0.006 }); k.decal('drain', x0 + 0.42, 0.462, 13.75, 'floor', 0.3, 0.32); k.solid(x0 + 0.1, 0, 13.1, x0 + 0.7, 0.46, 14.4);
      k.door(leafSpec(x1, 14.12, -PI / 2 + 0.5, 0.74, 1.92, 0x9a8060, 'wood2', { base: PI / 2, side: -1 }));
      k.place('magazine', x0 + 0.45, 0.46, 14.2, 0.3); k.place('bucket', -18.4, 0, 13.3, 0);
      k.decal('web', x0 + 0.12, 2.0, 13.12, '+x', 0.4, 0.4); k.decal('grime', -18.75, 0, 13.75, 'floor', 1.2, 1.2);
    }

    // ------------------------------------------------ more junk out in the woods (things people dropped)
    k.scatter(-21, -12, -14, 12, { firewood: 2, log: 2, bucket: 1, cooler: 1, sleepingbag: 1, lantern: 1, bottle: 2 }, 8, { pad: 0.3 });
    k.scatter(14, 10.5, 21.5, 21.5, { log: 2, firewood: 2, tyre: 1, bottle: 1, pipe: 1 }, 6, { pad: 0.3 });
    k.scatter(10.5, -14.1, 21.5, -13.2, { log: 1, paddle: 1, cooler: 1, firewood: 1 }, 3, { pad: 0.3 });
    k.scatter(-5.5, -12.5, 9.5, 8.5, { ball: 1, firewood: 1, soda: 1, bottle: 1, campchair: 1 }, 5, { pad: 0.5 });

    k.finish();
  },
};
