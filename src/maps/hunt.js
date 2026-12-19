// Whitetail Ridge: a deer hunt at first light in late autumn. A meadow of tall gold grass in a ring
// of oak, maple and pine going orange and red; mist lying in the low ground; a pond with cattails
// fed by a creek in the north-west corner. Deer camp is at the south end: the old pickup on the
// two-track, the plank shack with its porch, the buck pole, the fire ring, the tally board. Out in
// the field: a tripod corn feeder, a box feeder by the treeline, two salt licks worn to mud, an old
// apple tree the deer love, and on the east edge a shooting house up on legs with a stair.
// No people here: only the deer (src/deer.js). 60 x 60 m, built with the map kit.
import * as THREE from '../../vendor/three.module.js';
import { PI, TAU, HP, arr, tintMul, inR, revolve, quad, ribbon, patch, ground, trunk, conifer, shrub, tuft, rock, owall, roof, doorLeaf, skyLamp, sky, signs } from './og_b.js?v=65';
import { Herd } from '../deer.js?v=65';
import { Pelts } from '../pelt.js?v=65';

const H = 30;
const START = [-3, 21, 0];
const TOWER = { x0: 17.2, x1: 19.8, z0: -1.3, z1: 1.3, y: 3.0 }, STAIR = { x0: 19.8, n: 12, run: 0.33, rise: 0.25, z0: -0.45, z1: 0.45 };
const FEED1 = [5, -7], FEED2 = [-9, -12.5], LICK1 = [10.5, 5.5], LICK2 = [-7.5, 0.5], APPLE = [-2.5, -11], OAK = [13, -15];
const POND = { x: -19.5, z: -16, rx: 5.8, rz: 4.4 };
const CREEK = [[[-22, -33], [-22.6, -28], [-21.6, -24], [-20.6, -20.6]], [[-24.8, -15.2], [-27.5, -13.4], [-31, -12], [-34, -11]]];
const SHACK = { x0: -18.5, z0: 18.5, x1: -14.5, z1: 22 }, TRUCK = { x: -9.6, z: 23.2 };
const BOARD = { x: -6.9, y: 1.5, z: 19.2, ry: 1.1, w: 1.2, h: 0.9 };
const PATHS = [
  [2.4, [[-7.2, 31], [-7.8, 28.5], [-9.2, 26.6]]],                                   // the two-track in to the truck
  [1.2, [[-5.5, 16.5], [-3.2, 12], [-1.2, 6], [1.5, 0], [4.2, -5.4]]],                // the mown path out into the field
  [1.0, [[4.6, -5], [9, -3.6], [13.5, -1.4], [17, -0.2], [20.2, 0]]],                  // on to the shooting house
  [0.9, [[0.6, 1.2], [-4, -4], [-8.2, -11.2]]],                                        // and to the box feeder
];

// ------------------------------------------------------------------ the lie of the land
function vn(x, z) {   // value noise
  const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return (h(xi, zi) * (1 - u) + h(xi + 1, zi) * u) * (1 - v) + (h(xi, zi + 1) * (1 - u) + h(xi + 1, zi + 1) * u) * v;
}
const fbm = (x, z) => vn(x, z) * 0.55 + vn(x * 2.1 + 7, z * 2.1 + 3) * 0.3 + vn(x * 4.3 + 1, z * 4.3 + 9) * 0.15;
const meadowE = (x, z) => ((x - 1) / 21) ** 2 + ((z + 2.5) / 17.5) ** 2 - 0.22 * (fbm(x * 0.12 + 3, z * 0.12) - 0.5) - 0.06 * Math.sin(Math.atan2(z + 2.5, x - 1) * 3 + 1);
const inMeadow = (x, z, m = 0) => meadowE(x, z) < 1 + m;
const campE = (x, z) => ((x + 8.5) / 13.5) ** 2 + ((z - 24.5) / 8.8) ** 2 - 0.3 * (fbm(x * 0.2 + 5, z * 0.2 + 1) - 0.5);
const inCamp = (x, z, m = 0) => campE(x, z) < 1 + m * 0.12;
const pondE = (x, z) => ((x - POND.x) / POND.rx) ** 2 + ((z - POND.z) / POND.rz) ** 2 - 0.12 * (vn(x * 0.5, z * 0.5) - 0.5);
const inPond = (x, z, m = 0) => pondE(x, z) < 1 + m;
function segD(x, z, pts) { let best = 1e9; for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); best = Math.min(best, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); } return best; }
const nearCreek = (x, z, m) => CREEK.some(c => segD(x, z, c) < m);
const nearPath = (x, z, m) => PATHS.some(([w, p]) => segD(x, z, p) < w / 2 + m);
const inTower = (x, z, m = 0) => x > TOWER.x0 - 1.2 - m && x < STAIR.x0 + STAIR.n * STAIR.run + 0.6 + m && z > TOWER.z0 - 1 - m && z < TOWER.z1 + 1 + m;
const SPOTS = [FEED1, FEED2, LICK1, LICK2];
const nearSpot = (x, z, m) => SPOTS.some(([a, b]) => Math.hypot(x - a, z - b) < m);

// autumn colours (tints over the kit's grass and dirt pictures)
const T = {
  meadow: [2.4, 0.8, 2.3], meadow2: [2.1, 0.7, 1.9], green: [1.75, 0.86, 1.3], litter: [1.25, 0.9, 0.62], litter2: [1.05, 0.78, 0.56], mud: [0.62, 0.52, 0.42], track: [0.9, 0.78, 0.62],
  gravel: [0.86, 0.84, 0.8], bank: [0.6, 0.52, 0.42], pond: [0.2, 0.25, 0.27], far: [1.0, 0.78, 0.55],
};
const LEAVES = [[2.2, 0.62, 0.22], [2.5, 0.42, 0.2], [2.0, 0.9, 0.24], [1.6, 0.5, 0.2], [2.6, 0.75, 0.26], [1.15, 0.85, 0.36], [2.3, 0.3, 0.18]];   // orange, red, gold, rust, amber, fading green, scarlet
const PINE = [0.34, 0.48, 0.36], SPRUCE = [0.3, 0.42, 0.36], SUMAC = [2.4, 0.38, 0.2];

// a hardwood in its autumn colour: trunk, limbs, a crown of lumpy blobs; bare = only the limbs
function hardwood(k, x, z, s, o = {}) {
  const r = () => k.rand(), Ht = (o.h ?? 7 + r() * 4) * s, rb = (0.19 + r() * 0.09) * (0.7 + 0.3 * s), lo = !!o.lo;
  const lean = [(r() - 0.5) * 0.06, (r() - 0.5) * 0.06];
  trunk(k, x, z, rb, Ht * 0.85, { lean: [lean[0] * -2, lean[1] * 2], seg: 5, bark: o.birch ? [1.3, 1.28, 1.22] : [0.62, 0.56, 0.5] });
  const leaf = o.leaf ?? LEAVES[(r() * LEAVES.length) | 0], blobs = o.bare ? 0 : lo ? 3 : 3 + (r() * 2 | 0), cy = Ht * 0.66, CR = 2.0 * s * (o.wide ?? 1), seg = lo ? 5 : 6;
  for (let i = 0; i < blobs; i++) {
    const a = r() * TAU, d = i === 0 ? 0 : CR * (0.45 + r() * 0.5), rr = 1.3 * s * (0.75 + r() * 0.45) * (o.wide ?? 1) * (o.thin ? 0.8 : 1);
    const bx = x + Math.cos(a) * d + lean[0] * cy * -2, by = cy + (i === 0 ? 0.8 : (r() * 2 - 0.7) * 1.1) * s, bz = z + Math.sin(a) * d + lean[1] * cy * 2;
    revolve(k, 'grass', bx, by, bz, [[0.05, -rr * 0.6], [rr * 0.85, -rr * 0.4, 0.2], [rr, 0.05], [rr * 0.7, rr * 0.55], [0, rr * 0.75]], seg, tintMul(leaf, 0.78 + r() * 0.34), { jit: arr(k, seg, 0.6, 1.3), dro: arr(k, seg, -1, 1.5), rot: r() * TAU });
  }
  if (!lo) for (let i = 0; i < (o.bare ? 5 : 1); i++) {
    const a = r() * TAU, y0 = Ht * (0.4 + r() * 0.25), L = (1.4 + r() * 1.6) * s;
    k.det.tube('bark', 0x5e544a, [[x, y0, z], [x + Math.cos(a) * L * 0.5, y0 + L * 0.45, z + Math.sin(a) * L * 0.5], [x + Math.cos(a + 0.3) * L, y0 + L * 0.75 + r() * 0.5, z + Math.sin(a + 0.3) * L]], rb * 0.32, { seg: 3, n: 3 });
  }
  if (o.solid !== false) { k.solid(x - rb, 0, z - rb, x + rb, Math.min(Ht * 0.6, 5), z + rb); if (!o.bare) k.shade(x - 1.6 * s, cy - 0.8 * s, z - 1.6 * s, x + 1.6 * s, cy + 1.3 * s, z + 1.6 * s); }
  else if (o.shade && !o.bare) k.shade(x - 1.6 * s, cy - 0.8 * s, z - 1.6 * s, x + 1.6 * s, cy + 1.3 * s, z + 1.6 * s);
  return { cy, Ht };
}
function stump(k, x, z, r, h) {
  k.det.lathe('bark', 0x6a5a4a, [[0, 0, 'bark', 0x6a5a4a], [r * 1.25, 0], [r * 1.05, 0.08], [r, h * 0.7], [r * 0.98, h, 'endgrain', 0xb8a080], [0, h + 0.01]], { seg: 9, x, z });
  k.solid(x - r, 0, z - r, x + r, h, z + r, { shadow: false });
}
function log(k, x, z, a, L, rr) {
  k.det.lathe('bark', 0x6e6052, [[0, 0, 'endgrain', 0xb8a080], [rr, 0, 'bark', 0x6e6052], [rr * 1.04, 0.1], [rr, L * 0.5], [rr * 0.94, L - 0.05], [rr * 0.9, L, 'endgrain', 0xa89070], [0, L]], { seg: 8, rz: -PI / 2, ry: a, x: x - Math.cos(a) * L / 2, y: rr * 0.85, z: z + Math.sin(a) * L / 2 });
  for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4 - 0.5, px = x + Math.cos(a) * L * t, pz = z - Math.sin(a) * L * t; k.solid(px - rr, 0, pz - rr, px + rr, rr * 1.7, pz + rr); }
}

// ------------------------------------------------------------------ camp
// the old pickup: two-tone, rust round the arches, tailgate down; along z, nose to the north
function pickup(k, cx, cz) {
  const G = 0x2e4636, TAN = 0xb8a882, CH = 0xd8dce0, RUB = 0x1c1c1e, y0 = 0.42, z0 = cz - 2.65, z1 = cz + 2.65, W = 1.9, D = k.det;
  // wheels
  for (const [zz, sx] of [[cz - 1.6, 1], [cz - 1.6, -1], [cz + 1.62, 1], [cz + 1.62, -1]]) {
    D.torus('rubber', RUB, 0.29, 0.11, { x: cx + sx * 0.86, y: 0.4, z: zz, ry: HP, rs: 8, ts: 18 });
    D.cyl('rubber', RUB, 0.3, 0.24, { x: cx + sx * 0.86, y: 0.4, z: zz, rz: HP, c: true, seg: 16 });
    D.cyl('steel', 0xc8ccd0, 0.19, 0.25, { x: cx + sx * 0.86, y: 0.4, z: zz, rz: HP, c: true, seg: 12 });
    D.cyl('steel', 0x8a8e92, 0.05, 0.27, { x: cx + sx * 0.86, y: 0.4, z: zz, rz: HP, c: true, seg: 8 });
  }
  D.box('iron', 0x2a2826, 1.2, 0.18, 5.0, { x: cx, y: 0.36, z: cz, b: 0.01 });   // the frame
  // lower body with arches (front and rear fenders as separate blocks)
  for (const [za, zb] of [[z0 + 0.12, cz - 2.05], [cz - 1.15, cz + 1.18], [cz + 2.08, z1]]) D.box('enamel', G, W, 0.55, zb - za, { x: cx, y: y0 + 0.4, z: (za + zb) / 2, b: 0.03 });
  for (const zz of [cz - 1.6, cz + 1.62]) { D.box('enamel', G, W, 0.24, 1.0, { x: cx, y: y0 + 0.56, z: zz, b: 0.04 }); for (const sx of [1, -1]) D.box('rust', 0x8a5030, 0.02, 0.1, 0.9, { x: cx + sx * (W / 2 + 0.003), y: y0 + 0.5, z: zz, b: 0 }); }
  D.box('enamel', TAN, W + 0.01, 0.1, 5.2, { x: cx, y: y0 + 0.42, z: cz, b: 0.01 });   // the tan stripe
  // hood and grille
  D.box('enamel', G, W - 0.02, 0.14, 1.45, { x: cx, y: y0 + 0.73, z: cz - 1.85, b: 0.05, rx: 0.04 });
  D.box('chrome', CH, W - 0.1, 0.42, 0.06, { x: cx, y: y0 + 0.5, z: z0 + 0.06, b: 0.01 });
  for (let i = 0; i < 6; i++) D.box('iron', 0x1a1a1a, W - 0.24, 0.03, 0.02, { x: cx, y: y0 + 0.34 + i * 0.06, z: z0 + 0.03, b: 0 });
  for (const sx of [1, -1]) { D.cyl('plain', 0xfff2d0, 0.085, 0.04, { x: cx + sx * 0.7, y: y0 + 0.52, z: z0 + 0.02, rx: HP, c: true, seg: 12 }); D.torus('chrome', CH, 0.09, 0.014, { x: cx + sx * 0.7, y: y0 + 0.52, z: z0 + 0.01, rs: 4, ts: 12 }); }
  D.box('chrome', CH, W + 0.12, 0.14, 0.16, { x: cx, y: y0 + 0.16, z: z0 - 0.03, b: 0.03 });
  D.box('chrome', CH, W + 0.12, 0.14, 0.16, { x: cx, y: y0 + 0.16, z: z1 + 0.03, b: 0.03 });
  // the cab: pillars, roof, dark glass
  const c0 = cz - 1.12, c1 = cz + 0.38;
  D.box('enamel', G, W, 0.08, c1 - c0, { x: cx, y: y0 + 0.66, z: (c0 + c1) / 2, b: 0.02 });
  D.box('enamel', G, W - 0.08, 0.06, c1 - c0 - 0.3, { x: cx, y: y0 + 1.42, z: (c0 + c1) / 2 + 0.1, b: 0.03 });
  D.box('glass', 0x2a3a44, W - 0.16, 0.62, 0.03, { x: cx, y: y0 + 1.06, z: c0 + 0.24, rx: -0.42, b: 0 });
  D.box('glass', 0x2a3a44, W - 0.2, 0.5, 0.03, { x: cx, y: y0 + 1.08, z: c1 - 0.03, b: 0 });
  for (const sx of [1, -1]) {
    D.box('glass', 0x2a3a44, 0.03, 0.5, c1 - c0 - 0.5, { x: cx + sx * (W / 2 - 0.04), y: y0 + 1.08, z: (c0 + c1) / 2 + 0.12, b: 0 });
    D.box('enamel', G, 0.06, 0.74, 0.07, { x: cx + sx * (W / 2 - 0.04), y: y0 + 1.04, z: c0 + 0.24, rx: -0.42, b: 0.01 });
    D.box('enamel', G, 0.07, 0.74, 0.08, { x: cx + sx * (W / 2 - 0.04), y: y0 + 1.04, z: c1 - 0.04, b: 0.01 });
    D.box('chrome', CH, 0.04, 0.16, 0.12, { x: cx + sx * (W / 2 + 0.12), y: y0 + 1.0, z: c0 + 0.32, b: 0.01 });   // mirrors
    D.box('chrome', CH, 0.12, 0.025, 0.025, { x: cx + sx * (W / 2 + 0.05), y: y0 + 0.96, z: c0 + 0.32, b: 0 });
    D.box('chrome', CH, 0.03, 0.03, 0.16, { x: cx + sx * (W / 2 + 0.01), y: y0 + 0.62, z: (c0 + c1) / 2 + 0.25, b: 0.005 });   // door handles
  }
  D.box('fabric', 0x4a3e32, W - 0.3, 0.5, 0.18, { x: cx, y: y0 + 0.86, z: c1 - 0.22, b: 0.04 });   // the bench seat
  D.cyl('rubber', 0x1a1a1a, 0.19, 0.03, { x: cx + 0.42, y: y0 + 0.95, z: c0 + 0.62, rx: -1.0, seg: 14 });
  // the bed: walls, floor, wheel tubs, tailgate down
  const b0 = c1 + 0.06, b1 = z1;
  D.box('galv', 0x8a8c88, W - 0.12, 0.03, b1 - b0, { x: cx, y: y0 + 0.5, z: (b0 + b1) / 2, b: 0 });
  for (const sx of [1, -1]) { D.box('enamel', G, 0.06, 0.48, b1 - b0, { x: cx + sx * (W / 2 - 0.03), y: y0 + 0.86, z: (b0 + b1) / 2, b: 0.015 }); D.box('enamel', G, 0.1, 0.03, b1 - b0, { x: cx + sx * (W / 2 - 0.05), y: y0 + 1.1, z: (b0 + b1) / 2, b: 0.01 }); D.box('enamel', G, 0.3, 0.26, 0.95, { x: cx + sx * (W / 2 - 0.2), y: y0 + 0.65, z: cz + 1.62, b: 0.05 }); }
  D.box('enamel', G, W - 0.1, 0.48, 0.06, { x: cx, y: y0 + 0.86, z: b0, b: 0.015 });
  D.box('enamel', G, W - 0.12, 0.05, 0.5, { x: cx, y: y0 + 0.5, z: b1 + 0.26, b: 0.01 });   // tailgate, down
  for (const sx of [1, -1]) { D.box('plain', 0x8a1a12, 0.16, 0.24, 0.05, { x: cx + sx * (W / 2 - 0.1), y: y0 + 0.62, z: b1 + 0.01, b: 0.01, glow: 0.15 }); D.tube('steel', 0x9a9a9a, [[cx + sx * (W / 2 - 0.1), y0 + 1.0, b1 - 0.02], [cx + sx * (W / 2 - 0.12), y0 + 0.75, b1 + 0.3], [cx + sx * (W / 2 - 0.12), y0 + 0.52, b1 + 0.5]], 0.006, { seg: 3, n: 4 }); }
  D.box('plain', 0xe8d8a0, 0.32, 0.16, 0.02, { x: cx, y: y0 + 0.2, z: z1 + 0.12, b: 0 });   // plate
  D.box('rust', 0x7a4a2a, 0.5, 0.4, 0.04, { x: cx - 0.45, y: y0 + 0.48, z: z0 + 0.1, b: 0 });
  k.solid(cx - W / 2 - 0.05, 0, z0 - 0.1, cx + W / 2 + 0.05, 1.86, z1 + 0.1);
  k.solid(cx - W / 2 + 0.1, 0, z1 + 0.1, cx + W / 2 - 0.1, 0.94, z1 + 0.52, { shadow: false });
}
// the deer camp shack: plank walls, a tin roof, a porch, the door open
function shack(k) {
  const { x0, z0, x1, z1 } = SHACK, h = 2.5;
  owall(k, x0, z0, x1, z0, h, 'plywood', 'paneling', { tintB: [0.66, 0.6, 0.54], tintA: [0.9, 0.86, 0.8], opens: [{ p: (x0 + x1) / 2, w: 0.8, y0: 1.0, y1: 1.7 }] });
  owall(k, x0, z1, x1, z1, h, 'paneling', 'plywood', { tintA: [0.66, 0.6, 0.54], tintB: [0.9, 0.86, 0.8] });
  owall(k, x0, z0, x0, z1, h, 'plywood', 'paneling', { tintB: [0.66, 0.6, 0.54], tintA: [0.9, 0.86, 0.8] });
  owall(k, x1, z0, x1, z1, h, 'paneling', 'plywood', { tintA: [0.66, 0.6, 0.54], tintB: [0.9, 0.86, 0.8], opens: [{ p: 20.25, w: 0.9, y1: 2.0 }, { p: 18.95, w: 0.7, y0: 1.0, y1: 1.6 }] });
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) k.det.box('wood2', 0x7a6450, 0.16, h, 0.16, { x, y: h / 2, z, b: 0 });
  roof(k, x0, z0, x1, z1, h, { mat: 'corrugated', tint: [0.62, 0.5, 0.42], pitch: 0.38, over: 0.4, along: 'z', fascia: 0x5a4a3a, gableTint: [0.66, 0.6, 0.54], inside: true });
  k.box(x0, 0, z0, x1, 0.06, z1, 'woodFloor', { collide: false, tint: [0.7, 0.62, 0.54] });
  doorLeaf(k, x1, 20.7, -0.9 + HP, 0.86, 2.0, 0x6a5440);
  // the porch and its roof on two posts
  k.box(x1, 0, z0 + 0.3, x1 + 1.6, 0.18, z1 - 0.3, 'woodFloor', { collide: true, tint: [0.72, 0.64, 0.56] });
  for (const z of [z0 + 0.4, z1 - 0.4]) k.det.box('wood2', 0x7a6450, 0.12, 2.25, 0.12, { x: x1 + 1.5, y: 1.3, z, b: 0 });
  k.det.box('wood2', 0x6a5848, 0.1, 0.14, z1 - z0 - 0.4, { x: x1 + 1.5, y: 2.36, z: (z0 + z1) / 2, b: 0 });
  k.det.box('galv', 0x8a8478, 1.75, 0.03, z1 - z0 - 0.3, { x: x1 + 0.82, y: 2.5, z: (z0 + z1) / 2, rz: 0.12, b: 0 });
  k.shade(x1, 2.4, z0 + 0.3, x1 + 1.6, 2.55, z1 - 0.3);
  // inside: cots, a table, a stove, coats on pegs
  k.place('bunkbed', x0 + 0.5, 0, z0 + 1.6, HP, { fixed: true });
  k.place('cardtable', x0 + 2.4, 0, z0 + 0.9, 0, { fixed: true });
  k.place('lantern', x0 + 2.4, 0.74, z0 + 0.9, 0);
  k.det.cyl('iron', 0x2a2826, 0.25, 0.55, { x: x1 - 0.5, y: 0.1, z: z1 - 0.5, seg: 12 });
  k.det.cyl('iron', 0x2a2826, 0.06, 2.4, { x: x1 - 0.5, y: 0.65, z: z1 - 0.5, seg: 8 });
  for (let i = 0; i < 3; i++) k.det.box('fabric', [0xb84a1a, 0x5a5a3a, 0xc85a18][i], 0.3, 0.7, 0.12, { x: x0 + 0.9 + i * 0.5, y: 1.4, z: z1 - 0.12, b: 0.03 });
  // on the porch
  k.place('campchair', x1 + 0.8, 0.18, z0 + 0.8, -2.2, { fixed: true });
  k.place('bucket', x1 + 0.5, 0.18, z1 - 0.7, 0);
  k.place('gascan', x0 - 0.5, 0, z1 - 0.6, 0.3);
}
// a buck pole: two posts and a crossbar, a gambrel and rope hanging off it
function buckPole(k, x, z) {
  for (const s of [-1, 1]) { k.det.cyl('bark', 0x6a5a48, 0.09, 2.5, { x: x + s * 1.4, z, seg: 8 }); k.solid(x + s * 1.4 - 0.1, 0, z - 0.1, x + s * 1.4 + 0.1, 2.5, z + 0.1); }
  k.det.rod('bark', 0x6a5a48, 0.07, 3.3, { x, y: 2.45, z, seg: 8 });
  for (const ox of [-0.6, 0.55]) { k.det.tube('fabric', 0xc8b88a, [[x + ox, 2.4, z], [x + ox + 0.02, 2.0, z], [x + ox, 1.75, z]], 0.008, { seg: 4, n: 3 }); k.det.box('steel', 0x6a6a6a, 0.5, 0.02, 0.02, { x: x + ox, y: 1.74, z, b: 0 }); }
  k.decal('oldblood', x - 0.6, 0, z + 0.1, 'floor', 0.8, 0.6, 0.4, 0.55);
}
// the board itself is drawn by the herd (deer.js); here, its posts and frame
function boardPosts(k, b) {
  const dx = Math.cos(b.ry), dz = -Math.sin(b.ry);
  for (const s of [-1, 1]) { const x = b.x + dx * s * (b.w / 2 + 0.05) - Math.sin(b.ry) * 0.05, z = b.z + dz * s * (b.w / 2 + 0.05) - Math.cos(b.ry) * 0.05; k.det.box('wood2', 0x6a5848, 0.09, 2.2, 0.09, { x, y: 1.1, z, ry: b.ry, b: 0.005 }); k.solid(x - 0.06, 0, z - 0.06, x + 0.06, 2.2, z + 0.06, { shadow: false }); }
  k.det.box('wood2', 0x5a4a3a, b.w + 0.2, b.h + 0.12, 0.04, { x: b.x - Math.sin(b.ry) * 0.03, y: b.y, z: b.z - Math.cos(b.ry) * 0.03, ry: b.ry, b: 0.005 });
  k.det.box('galv', 0x8a8478, b.w + 0.4, 0.03, 0.32, { x: b.x + Math.sin(b.ry) * 0.06, y: b.y + b.h / 2 + 0.12, z: b.z + Math.cos(b.ry) * 0.06, ry: b.ry, rx: 0.25, b: 0 });
}

// ------------------------------------------------------------------ out in the field
function tripodFeeder(k, x, z) {
  const top = 3.1;
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU + 0.3, fx = x + Math.cos(a) * 1.5, fz = z + Math.sin(a) * 1.5;
    k.det.tube('galv', 0x7a7e74, [[fx, 0, fz], [x + Math.cos(a) * 0.12, top, z + Math.sin(a) * 0.12]], 0.028, { seg: 6, n: 2 });
    k.solid(fx - 0.06, 0, fz - 0.06, fx + 0.06, 1.0, fz + 0.06, { shadow: false });
  }
  k.det.cyl('paint', 0x3e4a32, 0.3, 0.85, { x, y: top - 1.1, z, seg: 14 });
  k.det.cyl('paint', 0x34402a, 0.32, 0.05, { x, y: top - 0.27, z, seg: 14 });
  k.det.cyl('iron', 0x2a2a28, 0.12, 0.16, { x, y: top - 1.28, z, seg: 10 });
  k.det.cyl('iron', 0x2a2a28, 0.06, 0.04, { x, y: top - 1.33, z, seg: 8 });
  k.shade(x - 0.3, top - 1.1, z - 0.3, x + 0.3, top - 0.25, z + 0.3);
  // corn thrown round it, and the ground worn bare
  patch(k, 'dirt', x, z, 2.3, T.mud, 0.006, { j0: 0.8, j1: 1.15 });
  for (let i = 0; i < 70; i++) { const a = k.rand(0, TAU), r = Math.sqrt(k.rand()) * 1.6; k.det.box('plain', k.rand() < 0.8 ? 0xe8b830 : 0xc89420, 0.012, 0.008, 0.009, { x: x + Math.cos(a) * r, y: 0.01, z: z + Math.sin(a) * r, ry: k.rand(0, 3), b: 0 }); }
  hoofPrints(k, x, z, 2.2, 40);
}
function boxFeeder(k, x, z) {
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { k.det.box('wood2', 0x6a5a48, 0.09, 1.5, 0.09, { x: x + sx * 0.42, y: 0.75, z: z + sz * 0.32, b: 0 }); }
  k.det.box('plywood', 0x8a7a60, 0.95, 0.85, 0.75, { x, y: 1.85, z, b: 0.01 });
  k.det.box('galv', 0x7a7a70, 1.15, 0.04, 0.95, { x, y: 2.32, z, rz: 0.12, b: 0 });
  k.det.box('wood2', 0x5a4a38, 1.1, 0.12, 0.25, { x, y: 1.0, z: z + 0.45, b: 0 });
  for (let i = 0; i < 30; i++) k.det.box('plain', 0xe0b030, 0.012, 0.008, 0.009, { x: x + k.rand(-0.5, 0.5), y: 1.07, z: z + 0.45 + k.rand(-0.08, 0.08), ry: k.rand(0, 3), b: 0 });
  k.solid(x - 0.5, 0, z - 0.4, x + 0.5, 2.3, z + 0.6);
  patch(k, 'dirt', x, z + 0.4, 1.8, T.mud, 0.006);
  hoofPrints(k, x, z + 0.6, 1.8, 30);
}
function saltLick(k, x, z) {
  stump(k, x, z, 0.26, 0.42);
  k.det.box('stone', 0xd8d0c4, 0.24, 0.16, 0.22, { x, y: 0.5, z, ry: 0.4, b: 0.03 });
  patch(k, 'dirt', x, z, 1.9, T.mud, 0.006, { j0: 0.7, j1: 1.2 });
  k.decal('mud', x + 0.3, 0, z - 0.2, 'floor', 2.2, 1.6, k.rand(0, 3), 0.9);
  k.decal('salt', x, 0, z, 'floor', 0.9, 0.9, 0, 0.6);
  hoofPrints(k, x, z, 2, 50);
}
// split-hoof prints, in pairs, pressed into the mud
function hoofPrints(k, x, z, r, n) {
  n = Math.ceil(n * 0.5);
  for (let i = 0; i < n; i++) {
    const a = k.rand(0, TAU), d = Math.sqrt(k.rand()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = k.rand(0, TAU);
    for (const s of [-1, 1]) k.det.box('plain', 0x3a2c20, 0.022, 0.002, 0.06, { x: px + Math.cos(h) * s * 0.014, y: 0.009, z: pz - Math.sin(h) * s * 0.014, ry: h, b: 0 });
  }
}
// the shooting house: a box on four legs, open above the rail, a tin roof, a steep stair up the back
function tower(k) {
  const { x0, x1, z0, z1, y } = TOWER, D = k.det, WOOD = 0x8a7458, DARK = 0x5a4a3a;
  for (const [x, z] of [[x0 + 0.08, z0 + 0.08], [x1 - 0.08, z0 + 0.08], [x0 + 0.08, z1 - 0.08], [x1 - 0.08, z1 - 0.08]]) {
    D.box('wood2', WOOD, 0.14, y + 2.3, 0.14, { x, y: (y + 2.3) / 2, z, b: 0.01 }); k.solid(x - 0.08, 0, z - 0.08, x + 0.08, y, z + 0.08, { shadow: true });
  }
  // cross braces
  for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) {
    D.tube('wood2', DARK, [[ax, 0.3, az], [bx, y - 0.2, bz]], 0.035, { seg: 4, n: 2 }); D.tube('wood2', DARK, [[bx, 0.3, bz], [ax, y - 0.2, az]], 0.035, { seg: 4, n: 2 });
  }
  k.box(x0, y - 0.14, z0, x1, y, z1, 'woodFloor', { collide: true, tint: [0.74, 0.66, 0.56] });
  // waist-high walls (the doorway at the back where the stair comes up)
  const wall = (ax, az, bx, bz) => k.box(Math.min(ax, bx), y, Math.min(az, bz), Math.max(ax, bx), y + 1.0, Math.max(az, bz), 'paneling', { collide: true, tint: [0.62, 0.58, 0.46] });
  wall(x0, z0, x0 + 0.06, z1); wall(x0, z0, x1, z0 + 0.06); wall(x0, z1 - 0.06, x1, z1);
  wall(x1 - 0.06, z0, x1, STAIR.z0 - 0.02); wall(x1 - 0.06, STAIR.z1 + 0.02, x1, z1);
  // the shooting rail, padded, and the roof posts
  for (const [ax, az, bx, bz] of [[x0, z0, x0, z1], [x0, z0, x1, z0], [x0, z1, x1, z1]]) D.box('fabric', 0x3e4a30, Math.abs(bx - ax) + 0.1, 0.06, Math.abs(bz - az) + 0.1 || 0.12, { x: (ax + bx) / 2, y: y + 1.03, z: (az + bz) / 2, b: 0.02 });
  roof(k, x0 - 0.05, z0 - 0.05, x1 + 0.05, z1 + 0.05, y + 2.25, { mat: 'corrugated', tint: [0.5, 0.52, 0.44], pitch: 0.25, over: 0.35, along: 'z', fascia: DARK, gableTint: [0.62, 0.58, 0.46] });
  // a seat and a few things on the floor
  D.box('fabric', 0x2e3a26, 0.4, 0.08, 0.4, { x: x0 + 1.1, y: y + 0.48, z: 0, b: 0.03 }); D.cyl('steel', 0x4a4a4a, 0.03, 0.44, { x: x0 + 1.1, y, z: 0, seg: 6 });
  k.place('mug', x0 + 0.25, y + 1.06, z1 - 0.3, 0);
  for (let i = 0; i < 5; i++) D.cyl('chrome', 0xc8a050, 0.006, 0.05, { x: x0 + 0.6 + k.rand(0, 1.2), y: y + 0.006, z: k.rand(-0.9, 0.9), rz: HP, ry: k.rand(0, 3), c: true, seg: 6 });
  // the stair: treads on two stringers, a handrail; each step a solid you walk up
  const { n, run, rise, z0: sz0, z1: sz1 } = STAIR, sx = STAIR.x0;
  for (let i = 0; i < n; i++) {
    const top = (i + 1) * rise, xa = sx + (n - 1 - i) * run, xb = xa + run;
    D.box('wood2', 0x9a8466, run + 0.04, 0.045, sz1 - sz0, { x: (xa + xb) / 2, y: top - 0.022, z: (sz0 + sz1) / 2, b: 0.005 });
    k.solid(xa, 0, sz0, xb, top, sz1, { shadow: false });
  }
  const L = Math.hypot(n * run, n * rise), ang = Math.atan2(n * rise, n * run);
  for (const z of [sz0 - 0.03, sz1 + 0.03]) {
    D.box('wood2', DARK, L + 0.2, 0.22, 0.05, { x: sx + n * run / 2, y: n * rise / 2 - 0.1, z, rz: ang, b: 0.005 });
    D.tube('wood2', DARK, [[sx + n * run, 0.95, z], [sx, y + 0.95, z]], 0.025, { seg: 5, n: 2 });
    D.box('wood2', WOOD, 0.08, 0.95, 0.08, { x: sx + n * run - 0.05, y: 0.47, z, b: 0 });
  }
  k.shade(x0, y - 0.14, z0, x1, y, z1);
  hoofPrints(k, x0 - 2, 0, 1, 4);
}
// an old ladder stand strapped to a tree (scenery: you can't climb this one)
function ladderStand(k, x, z, face) {
  trunk(k, x, z, 0.24, 9, { seg: 7 });
  const fx = Math.sin(face), fz = Math.cos(face), px = x + fx * 0.55, pz = z + fz * 0.55, rx = Math.cos(face), rz = -Math.sin(face);
  for (const s of [-1, 1]) k.det.tube('steel', 0x3a3e36, [[px + fx * 1.1 + rx * s * 0.22, 0, pz + fz * 1.1 + rz * s * 0.22], [px + rx * s * 0.22, 4.1, pz + rz * s * 0.22]], 0.02, { seg: 5, n: 2 });
  for (let i = 1; i < 12; i++) { const t = i / 12; k.det.rod('steel', 0x3a3e36, 0.012, 0.44, { x: px + fx * 1.1 * (1 - t), y: 4.1 * t, z: pz + fz * 1.1 * (1 - t), ry: -face + HP + HP, seg: 5 }); }
  k.det.box('steel', 0x3a3e36, 0.7, 0.04, 0.6, { x: px, y: 4.1, z: pz, ry: face, b: 0 });
  k.det.box('fabric', 0x3e4a30, 0.45, 0.06, 0.35, { x: x + fx * 0.4, y: 4.65, z: z + fz * 0.4, ry: face, b: 0.02 });
  k.det.tube('steel', 0x3a3e36, [[x + fx * 0.3 + rx * -0.3, 5.1, z + fz * 0.3 + rz * -0.3], [px + fx * 0.25, 5.15, pz + fz * 0.25], [x + fx * 0.3 + rx * 0.3, 5.1, z + fz * 0.3 + rz * 0.3]], 0.016, { seg: 5, n: 6 });
  for (const y of [4.4, 5.3]) k.det.torus('fabric', 0xc8a020, 0.27, 0.012, { x, y, z, rx: HP, rs: 4, ts: 14 });
  k.solid(x - 0.25, 0, z - 0.25, x + 0.25, 5, z + 0.25);
}

// ------------------------------------------------------------------ after the bake: tall grass (instanced, swaying) and low mist
function tallGrass(k) {
  // one clump: a few bent blades, darker at the root
  const P = [], C = [], S = [], I = [], blades = 4;
  for (let b = 0; b < blades; b++) {
    const a = b / blades * TAU + Math.random() * 0.6, r = Math.random() * 0.1, h = 0.55 + Math.random() * 0.55, lean = 0.12 + Math.random() * 0.35, w = 0.022 + Math.random() * 0.014;
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r, dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx, seg = 2, base = P.length / 3;
    const q = Math.random(), c0 = q < 0.4 ? [0.56, 0.36, 0.1] : q < 0.65 ? [0.62, 0.45, 0.14] : q < 0.85 ? [0.44, 0.28, 0.1] : [0.38, 0.2, 0.07];   // tawny, gold, tan, brown
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, y = h * t, o = lean * t * t * h, ww = w * (1 - t * 0.92);
      for (const s of [-1, 1]) { P.push(bx + dx * o + px * ww * s, y, bz + dz * o + pz * ww * s); const f = 0.28 + 0.72 * Math.sqrt(t), g = t > 0.9 ? 1.12 : 1; C.push(c0[0] * f * g, c0[1] * f * g, c0[2] * f); S.push(t * t); }
    }
    for (let i = 0; i < seg; i++) { const q = base + i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setAttribute('sway', new THREE.Float32BufferAttribute(S, 1)); geo.setIndex(I);
  // where it grows: the meadow, thinner near the paths, none on the worn spots
  const spots = [];
  for (let i = 0; i < 12000 && spots.length < 1150; i++) {
    const x = k.rand(-H + 0.5, H - 0.5), z = k.rand(-H + 0.5, H - 0.5);
    if (!inMeadow(x, z, -0.04) || inCamp(x, z, 1) || nearPath(x, z, 0.3) || nearSpot(x, z, 2.4) || inTower(x, z, 0.4) || inPond(x, z, 0.5) || Math.hypot(x - APPLE[0], z - APPLE[1]) < 1.6 || Math.hypot(x - START[0], z - START[1]) < 3) continue;
    const dens = fbm(x * 0.18 + 11, z * 0.18 + 4); if (k.rand() > dens * 1.7) continue;
    spots.push([x, z, 0.9 + dens * 0.8 + k.rand(-0.15, 0.15)]);
  }
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const U = { uTime: { value: 0 } };
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = 'attribute float sway;\nuniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
      float gust = sin(uTime * 0.6 + ip.x * 0.07 - ip.z * 0.05) * 0.5 + 0.5;
      float wv = sin(uTime * 1.9 + ip.x * 0.45 + ip.z * 0.3) * (0.35 + gust * 0.65) + sin(uTime * 3.3 + ip.z * 0.9) * 0.18;
      transformed.x += wv * 0.07 * sway; transformed.z += wv * 0.04 * sway;`);
  };
  mat.customProgramCacheKey = () => 'hunt-grass';
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), col = new THREE.Color();
  for (const [qx, qz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const mine = spots.filter(([x, z]) => (x > 1) === !!qx && (z > -2.5) === !!qz);
    if (!mine.length) continue;
    const mesh = new THREE.InstancedMesh(geo, mat, mine.length);
    mine.forEach(([x, z, s], i) => {
      Q.setFromAxisAngle(V.set(0, 1, 0), k.rand(0, TAU)); Sc.set(s * k.rand(0.9, 1.3), s, s * k.rand(0.9, 1.3));
      M.compose(V.set(x, 0, z), Q, Sc); mesh.setMatrixAt(i, M);
      k.lightAt(x, 0.5, z, col); const f = k.itemRef * k.rand(0.88, 1.12), g = fbm(x * 0.3, z * 0.3);
      mesh.setColorAt(i, col.setRGB(col.r * f * (1.02 + g * 0.1), col.g * f, col.b * f * (0.92 + g * 0.1)));
    });
    mesh.name = 'hunt:grass'; mesh.computeBoundingSphere(); mesh.frustumCulled = true; mesh.matrixAutoUpdate = false;
    k.group.add(mesh);
  }
  return t => { U.uTime.value = t; };
}
// the far woods: painted cards that turn to face you (one draw for hundreds of trees, out in the fog)
function farTrees(k, list) {
  if (!list.length) return;
  const CW = 256, CH = 512, c = document.createElement('canvas'); c.width = CW * 4; c.height = CH; const g = c.getContext('2d');
  let sd = 5; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const rgb = (a, m = 1) => `rgb(${Math.min(255, a[0] * m) | 0},${Math.min(255, a[1] * m) | 0},${Math.min(255, a[2] * m) | 0})`;
  const trunk = (x0, w, top, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x0 - w, CH); g.lineTo(x0 - w * 0.35, top); g.lineTo(x0 + w * 0.35, top); g.lineTo(x0 + w, CH); g.fill(); };
  // 0: a spruce, tiers of ragged boughs
  {
    const x0 = CW / 2; trunk(x0, 9, 120, '#3a2c22');
    const base = [44, 74, 50];
    for (let t = 0; t < 9; t++) {
      const f = t / 8, y = CH - 60 - f * 420, w = 112 * (1 - f * 0.85) + 8, h = 90 - f * 30;
      for (let pass = 0; pass < 2; pass++) {
        g.fillStyle = rgb(base, pass ? 1.25 - f * 0.1 : 0.8);
        g.beginPath(); g.moveTo(x0, y - h);
        for (let i = 0; i <= 14; i++) { const u = i / 14, xx = x0 - w + u * w * 2, yy = y + (r() * 10 - 4) + Math.abs(u - 0.5) * -14; g.lineTo(xx + (pass ? -6 : 0), yy - (pass ? 8 : 0)); }
        g.closePath(); g.fill();
      }
    }
    g.fillStyle = rgb(base, 1.1); g.beginPath(); g.moveTo(x0, 10); g.lineTo(x0 - 10, 70); g.lineTo(x0 + 10, 70); g.fill();
  }
  // 1-3: hardwoods turning: orange, gold, rust-red
  [[196, 104, 34], [204, 156, 44], [158, 64, 30]].forEach((col, v) => {
    const x0 = CW * (v + 1) + CW / 2; trunk(x0, 11, 200, '#4a3a2e');
    g.strokeStyle = '#4a3a2e'; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (r() - 0.5) * 1.8, L = 60 + r() * 60, y0 = 230 + r() * 120; g.lineWidth = 5; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(a) * L, y0 + Math.sin(a) * L); g.stroke(); }
    const blobs = [];
    for (let i = 0; i < 22; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()), bx = x0 + Math.cos(a) * d * 92, by = 190 + Math.sin(a) * d * 120 - (1 - d) * 20, br = 30 + r() * 26; blobs.push([bx, by, br]); }
    blobs.sort((a, b) => a[1] - b[1]);
    for (const [bx, by, br] of blobs) {
      const q = g.createRadialGradient(bx - br * 0.35, by - br * 0.4, br * 0.1, bx, by, br);
      const m = 0.85 + r() * 0.3; q.addColorStop(0, rgb(col, 1.25 * m)); q.addColorStop(0.7, rgb(col, 0.95 * m)); q.addColorStop(1, rgb(col, 0.7 * m));
      g.fillStyle = q; g.beginPath();
      for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI * 2, rr = br * (0.82 + r() * 0.3); g.lineTo(bx + Math.cos(a) * rr, by + Math.sin(a) * rr); }
      g.fill();
    }
    for (let i = 0; i < 500; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()); g.fillStyle = rgb(col, r() < 0.5 ? 0.65 : 1.3); g.fillRect(x0 + Math.cos(a) * d * 100, 190 + Math.sin(a) * d * 130, 3, 3); }
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
  const cell = new Float32Array(list.length);
  const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv.x = (vMapUv.x + aCell) * 0.25;')
      .replace('#include <project_vertex>', `
        vec3 ctr = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
        vec3 rt = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
        vec4 mvPosition = viewMatrix * vec4(ctr + rt * position.x * sx + vec3(0.0, position.y * sy, 0.0), 1.0);
        gl_Position = projectionMatrix * mvPosition;`);
  };
  mat.customProgramCacheKey = () => 'hunt-fartrees';
  const mesh = new THREE.InstancedMesh(geo, mat, list.length), M = new THREE.Matrix4(), col = new THREE.Color();
  list.forEach(([x, z, s, v], i) => {
    const w = (v ? 6.2 : 4.4) * s * (0.9 + Math.random() * 0.2), h = (v ? 11 : 12) * s * (0.9 + Math.random() * 0.2);
    M.makeScale(w, h, 1).setPosition(x, -0.1, z); mesh.setMatrixAt(i, M); cell[i] = v;
    k.lightAt(Math.max(-k.half + 1, Math.min(k.half - 1, x)), 3, Math.max(-k.half + 1, Math.min(k.half - 1, z)), col);
    const f = k.itemRef * (0.8 + Math.random() * 0.25); mesh.setColorAt(i, col.setRGB(col.r * f, col.g * f, col.b * f));
  });
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 1));
  mesh.name = 'hunt:farTrees'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  k.group.add(mesh);
}
function mist(k) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), im = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const u = x / 128 * TAU, v = y / 128 * TAU, f = (Math.sin(u) * 0.5 + 0.5) * 0.3 + vn(Math.cos(u) * 2 + 5, Math.sin(v) * 2 + Math.cos(v) * 1.3 + 7) * 0.7;
    const a = Math.max(0, f - 0.38) * 1.6, i = (y * 128 + x) * 4; im.data[i] = 236; im.data[i + 1] = 232; im.data[i + 2] = 226; im.data[i + 3] = Math.min(255, a * 255);
  }
  g.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2.2, 2.2);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.22, fog: true });
  const P = [], UV = [], I = [];
  for (const [y, s] of [[0.35, 1], [0.9, 0.9], [1.6, 0.75]]) {
    const b = P.length / 3, e = 42 * s;
    for (const [x, z] of [[-e, -e], [e, -e], [e, e], [-e, e]]) { P.push(x, y, z - 4); UV.push((x + e) / (2 * e) + y, (z + e) / (2 * e) + y * 0.7); }
    I.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); geo.setIndex(I);
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'hunt:mist'; mesh.renderOrder = 4; mesh.matrixAutoUpdate = false; k.group.add(mesh);
  return t => { tex.offset.set(t * 0.004, t * 0.0016); };
}

// ------------------------------------------------------------------ the deer
const herd = new Herd({
  deer: [
    { kind: 'doe', at: [4, -10], band: 0 }, { kind: 'doe', at: [6.5, -9], band: 0 }, { kind: 'fawn', at: [5.5, -11], band: 0 },
    { kind: 'buck', at: [-6, -1.5], band: 1, points: 8 }, { kind: 'doe', at: [-9.2, -0.8], band: 1 },
    { kind: 'buck', at: [12, 7], band: 2, points: 10 }, { kind: 'doe', at: [13, 3.8], band: 2 }, { kind: 'doe', at: [-2, -12], band: 3 },
  ],
  pois: [
    { x: FEED1[0], z: FEED1[1], r: 2.0, pull: 3, kind: 'feeder' }, { x: FEED2[0], z: FEED2[1] + 0.7, r: 1.4, pull: 2, kind: 'feeder' },
    { x: LICK1[0], z: LICK1[1], r: 1.5, pull: 2, kind: 'lick' }, { x: LICK2[0], z: LICK2[1], r: 1.5, pull: 2, kind: 'lick' },
    { x: APPLE[0], z: APPLE[1], r: 2.2, pull: 2.5, kind: 'apples' }, { x: -14.5, z: -12.5, r: 1.5, pull: 1, kind: 'water' },
    { x: 8, z: -13, r: 4, pull: 1.5, kind: 'field' }, { x: -10, z: -5, r: 4, pull: 1.5, kind: 'field' }, { x: 2, z: 4, r: 4, pull: 1, kind: 'field' }, { x: 15, z: -8, r: 3, pull: 1, kind: 'field' },
  ],
  board: BOARD,
  water: (x, z) => inPond(x, z, 0.08),
});

// skinning them (pelt.js): finished hides go over the buck pole's crossbar
const pelts = new Pelts(herd, { pole: { x: -12.2, y: 2.55, z: 16.2, ry: 0, slots: 2, gap: 1.2 } });

let GRASS = null, MIST = null;
export default {
  key: 'hunt', name: 'Whitetail Ridge', short: 'Hunt',
  blurb: 'Deer season at first light: a misty meadow in the autumn woods, feeders, salt licks, a shooting house. Deer only.',
  half: H, ceil: 16, wallH: 16,
  bg: 0xcfcabd, fog: [0xcfcabd, 14, 78],
  hemi: [0xdfe2e6, 0x5a4a36, 1.75], sun: [0xffd8a8, 1.45],
  amb: 'forest',
  playerStart: START,
  dummySpots: [],
  survivalSpots: [],
  peaceful: true,   // (no dummies, no survival waves: only the deer)
  tools: ['sniper', 'lever', 'shotgun', 'hunter', 'knife'],
  herd, pelts,
  clean() { herd.clean(); },   // [mem]
  attach(ctx) { pelts.attach(ctx); pelts.on = ctx.S?.skinning !== false; },
  grabAt: p => pelts.grabAt(p), grabRay: (o, d) => pelts.grabRay(o, d),
  shot: { pos: [-1.5, 2.2, 17.5], look: [6, 1.2, -8] },
  frame(t, dt) { herd.tick(dt); pelts.tick(dt); GRASS?.(t); MIST?.(t); },
  build(k) {
    const R = (a, b) => k.rand(a, b);
    k.amb = [0xc4ccd8, 0.58]; k.itemRef = 1.0;
    k.reserve(START[0], START[1], 0.6); k.taken.push({ x0: -5.4, x1: -3.8, z0: 16, z1: 21, y0: 0, y1: 3, it: null });   // (the weapons table)

    // ------------------------------------------------ the low sun in the east-north-east, a pale morning sky
    const sun = skyLamp(k, -0.5, 0.4, 0xffd2a0, 1.05);
    const dome = sky(k, 'day', sun, { seed: 33, cover: 0.32, fog: [206, 200, 188] });
    {   // morning haze: the bottom of the sky washed pale and warm, the blue softened
      const c = dome.material.map.image, g = c.getContext('2d'), W = c.width, Hh = c.height;
      g.fillStyle = 'rgba(200,214,232,0.28)'; g.fillRect(0, 0, W, Hh / 2);
      const q = g.createLinearGradient(0, Hh * 0.22, 0, Hh * 0.5); q.addColorStop(0, 'rgba(224,218,206,0)'); q.addColorStop(0.6, 'rgba(226,218,204,0.55)'); q.addColorStop(1, 'rgba(214,208,196,0.95)');
      g.fillStyle = q; g.fillRect(0, Hh * 0.22, W, Hh * 0.28); g.fillStyle = 'rgb(206,200,188)'; g.fillRect(0, Hh * 0.5, W, Hh * 0.5);
      dome.material.map.needsUpdate = true;
    }

    // ------------------------------------------------ ground: meadow grass, leaf litter under the trees, camp gravel, mud by the water
    ground(k, -H, -H, H, H, 1, (x, z) => {
      const n = fbm(x * 0.25, z * 0.25);
      if (inPond(x, z, 0.35)) return ['dirt', T.bank];
      if (inCamp(x, z) && !inMeadow(x, z)) return n > 0.55 ? ['gravel', T.gravel] : ['dirt', T.track];
      if (inMeadow(x, z)) return n > 0.62 ? ['grass', T.green] : n > 0.42 ? ['grass', T.meadow] : ['grass', T.meadow2];
      return n > 0.5 ? ['dirt', T.litter] : ['dirt', T.litter2];
    });
    // beyond the edge: leaf litter fading into the fog
    for (const [x0, z0, x1, z1] of [[-90, -90, 90, -H], [-90, H, 90, 90], [-90, -H, -H, H], [H, -H, 90, H]]) k.rect('dirt', [x0, 0, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, 1, 0], (x, y, z) => [x, -z], { step: 6, tint: T.far });
    PATHS.forEach(([w, pts], i) => ribbon(k, 'dirt', pts, w * (i ? 0.7 : 0.45), i ? T.track : T.mud, 0.007 + i * 0.001));
    for (const s of [-0.75, 0.75]) ribbon(k, 'dirt', PATHS[0][1].map(([x, z], j, a) => { const b = a[Math.min(a.length - 1, j + 1)], c = a[Math.max(0, j - 1)], dx = b[0] - c[0], dz = b[1] - c[1], l = Math.hypot(dx, dz) || 1; return [x - dz / l * s, z + dx / l * s]; }), 0.5, T.mud, 0.009);
    patch(k, 'dirt', -8, 22.5, 5.5, T.track, 0.005, { sx: 1.3 });
    patch(k, 'gravel', -14.5, 25.5, 2.6, T.gravel, 0.006);

    // ------------------------------------------------ the pond and the creek
    revolve(k, 'drywall', POND.x, 0.02, POND.z, [[POND.rx * 1.02, 0], [POND.rx * 0.6, 0], [0, 0]], 40, T.pond, { sx: 1, sz: POND.rz / POND.rx, jit: arr(k, 40, 0.97, 1.03) });
    for (const c of CREEK) ribbon(k, 'drywall', c, 1.1, T.pond, 0.018, { step: 0.4 });
    for (const c of CREEK) ribbon(k, 'dirt', c, 2.2, T.bank, 0.012, { step: 0.5 });
    // invisible walls round the water so you can't walk on it (deer go round too)
    {
      const cell = 0.5, wet = (x, z) => inPond(x, z, -0.05), edges = [];
      for (let z = POND.z - 7; z < POND.z + 7; z += cell) for (let x = POND.x - 8; x < POND.x + 8; x += cell) {
        const cx = x + cell / 2, cz = z + cell / 2; if (wet(cx, cz)) continue;
        for (const [dx, dz] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) { if (!wet(cx + dx * cell, cz + dz * cell)) continue; edges.push([dx, dz, dx ? (dx > 0 ? x + cell : x) : x, dz ? (dz > 0 ? z + cell : z) : z]); }
      }
      const hz = edges.filter(e => e[1]).sort((a, b) => a[3] - b[3] || a[2] - b[2]), vx = edges.filter(e => e[0]).sort((a, b) => a[2] - b[2] || a[3] - b[3]);
      for (let i = 0; i < hz.length;) { let j = i; while (j + 1 < hz.length && hz[j + 1][3] === hz[i][3] && Math.abs(hz[j + 1][2] - hz[j][2] - cell) < 1e-6) j++; k.solid(hz[i][2], 0, hz[i][3] - 0.06, hz[j][2] + cell, 1.0, hz[i][3] + 0.06, { shadow: false }).walk = true; i = j + 1; }
      for (let i = 0; i < vx.length;) { let j = i; while (j + 1 < vx.length && vx[j + 1][2] === vx[i][2] && Math.abs(vx[j + 1][3] - vx[j][3] - cell) < 1e-6) j++; k.solid(vx[i][2] - 0.06, 0, vx[i][3], vx[i][2] + 0.06, 1.0, vx[j][3] + cell, { shadow: false }).walk = true; i = j + 1; }
    }
    // cattails, reeds, stones round the water
    for (let i = 0; i < 100; i++) {
      const a = R(0, TAU), e = R(0.85, 1.08), x = POND.x + Math.cos(a) * POND.rx * e, z = POND.z + Math.sin(a) * POND.rz * e, hh = R(0.8, 1.6), la = R(0, TAU), lean = R(0, 0.2);
      if (Math.cos(a) > 0.6 && Math.sin(a) > -0.2 && Math.sin(a) < 0.5) continue;   // (the deer's drinking spot, east side)
      k.det.box('plain', k.rand() < 0.35 ? 0x8a7a4a : 0x6a7040, 0.014, hh, 0.014, { x: x + Math.cos(la) * lean * hh * 0.5, y: hh / 2, z: z + Math.sin(la) * lean * hh * 0.5, rz: Math.cos(la) * lean, rx: -Math.sin(la) * lean, b: 0 });
      if (k.rand() < 0.4) k.det.cyl('fabric', 0x4a3220, 0.018, 0.16, { x: x + Math.cos(la) * lean * hh, y: hh - 0.12, z: z + Math.sin(la) * lean * hh, seg: 6 });
    }
    for (let i = 0; i < 26; i++) { const a = R(0, TAU), x = POND.x + Math.cos(a) * POND.rx * 1.02, z = POND.z + Math.sin(a) * POND.rz * 1.02; k.det.sphere('stone', [0x7a7670, 0x6a665e, 0x8a8478][i % 3], R(0.1, 0.32), { x, y: 0, z, sx: R(1, 1.6), sy: 0.5, sz: R(0.8, 1.3), ry: R(0, 3), ws: 7, hs: 5 }); }
    for (const c of CREEK) for (let i = 0; i < 14; i++) { const s = c[(k.rand() * (c.length - 1)) | 0], x = s[0] + R(-1, 1), z = s[1] + R(-1, 1); if (Math.abs(x) > H - 0.3 || Math.abs(z) > H - 0.3) continue; k.det.sphere('stone', 0x7a7670, R(0.08, 0.22), { x, y: 0.01, z, sx: R(1, 1.5), sy: 0.55, sz: R(0.8, 1.2), ws: 6, hs: 4 }); }

    // ------------------------------------------------ the woods: oak, maple and birch turning, pines and spruce dark among them
    const trees = [];
    const clear = (x, z) => inMeadow(x, z, 0.12) || inCamp(x, z, 0.5) || inPond(x, z, 0.6) || nearCreek(x, z, 1.4) || nearPath(x, z, 1.2) || inTower(x, z, 1.2) || Math.hypot(x - TRUCK.x, z - TRUCK.z) < 4.5;
    for (let z = -H + 1; z < H - 0.6; z += 3.3) for (let x = -H + 1; x < H - 0.6; x += 3.3) {
      const px = x + R(-1.1, 1.1), pz = z + R(-1.1, 1.1);
      if (clear(px, pz) || Math.abs(px) > H - 0.6 || Math.abs(pz) > H - 0.6) continue;
      trees.push([px, pz]);
      const c = k.rand(), s = R(0.85, 1.25), lo = Math.max(Math.abs(px), Math.abs(pz)) > H - 6.5;   // (back in the woods by the edge: plainer crowns)
      if (c < 0.3) conifer(k, px, pz, s, { leaf: k.rand() < 0.5 ? PINE : SPRUCE });
      else if (c < 0.38) hardwood(k, px, pz, s * 0.9, { birch: true, thin: true, leaf: LEAVES[2], lo });
      else if (c < 0.44) hardwood(k, px, pz, s * 0.85, { bare: true });
      else hardwood(k, px, pz, s, { lo });
    }
    // the edge of the field: sumac and hazel scrub in reds
    for (let i = 0; i < 75; i++) {
      const a = R(0, TAU), x = 1 + Math.cos(a) * 21 * R(0.93, 1.12), z = -2.5 + Math.sin(a) * 17.5 * R(0.93, 1.12);
      if (Math.abs(x) > H - 0.5 || Math.abs(z) > H - 0.5 || inCamp(x, z, 0.5) || nearPath(x, z, 0.8) || inTower(x, z, 0.6) || inPond(x, z, 0.5)) continue;
      shrub(k, x, z, R(0.9, 1.6), k.rand() < 0.5 ? SUMAC : tintMul(LEAVES[(k.rand() * LEAVES.length) | 0], 0.8));
    }
    // a few trees out in the meadow
    hardwood(k, APPLE[0], APPLE[1], 0.75, { h: 5.5, leaf: [1.15, 0.9, 0.36], wide: 1.2 });
    for (let i = 0; i < 26; i++) { const a = R(0, TAU), r = R(0.4, 2.2) * (i < 18 ? 1 : 0.6); k.det.sphere('plain', k.rand() < 0.7 ? 0xa8221a : 0x8a6a1a, 0.035, { x: APPLE[0] + Math.cos(a) * r, y: i < 18 ? 0.03 : R(2.6, 4.2), z: APPLE[1] + Math.sin(a) * r, ws: 6, hs: 4 }); }
    hoofPrints(k, APPLE[0], APPLE[1], 2.2, 30);
    hardwood(k, OAK[0], OAK[1], 1.45, { h: 8.5, leaf: LEAVES[3], wide: 1.25 });
    conifer(k, -13, 6.5, 0.8, { leaf: SPRUCE }); conifer(k, 16.5, 10, 0.7, { leaf: PINE }); hardwood(k, 7.5, 11.5, 0.8, { leaf: LEAVES[0] }); hardwood(k, -14.5, -6, 0.9, { leaf: LEAVES[1] });
    // the wall of woods out past the edge, into the mist
    const FAR = [];
    for (let z = -62; z < 62; z += 4.4) for (let x = -62; x < 62; x += 4.4) {
      const px = x + R(-1.4, 1.4), pz = z + R(-1.4, 1.4), e = Math.max(Math.abs(px), Math.abs(pz));
      if (e < H + 0.8 || nearCreek(px, pz, 1.3) || nearPath(px, pz, 1.4) || k.rand() < (e - H - 8) / 45) continue;
      const lo = e > H + 2.5, c = k.rand(), s = R(0.95, 1.4);
      if (e > H + 4.5) { FAR.push([px, pz, s, c < 0.36 ? 0 : 1 + ((k.rand() * 3) | 0)]); continue; }
      if (c < 0.36) conifer(k, px, pz, s, { lo, solid: false, leaf: k.rand() < 0.5 ? PINE : SPRUCE });
      else hardwood(k, px, pz, s, { lo, solid: false });
    }
    // under the trees: rocks, logs, stumps, scattered leaves
    for (let i = 0; i < 60; i++) { const x = R(-H + 1, H - 1), z = R(-H + 1, H - 1); if (clear(x, z)) continue; rock(k, x, z, R(0.12, 0.45), true, [0x8a8680, 0x7a766e, 0x6a6862][i % 3]); }
    for (const [x, z, a, L, r] of [[-24, 4, 0.4, 4.2, 0.26], [23.5, -12, 1.2, 3.6, 0.22], [-4, -25.5, 0.1, 5, 0.3], [24, 14, 2.2, 3.4, 0.24], [-26, -24, 0.9, 3, 0.2], [9, 24.5, 0.2, 3.8, 0.25]]) if (!clear(x, z)) log(k, x, z, a, L, r);
    for (const [x, z] of [[-23, 9], [21.5, -18], [-11, -23], [25, 6], [3, -25], [-25, -3]]) if (!clear(x, z)) stump(k, x, z, R(0.2, 0.32), R(0.3, 0.6));
    for (let i = 0; i < 90; i++) {
      const x = R(-H, H), z = R(-H, H); if (inMeadow(x, z, -0.08) || inPond(x, z, 0.2) || nearCreek(x, z, 0.6)) continue;
      k.det.box('paper', [0xc8601c, 0xb83a1a, 0xd89a2a, 0x9a4a1a, 0xe0802a][(k.rand() * 5) | 0], R(0.05, 0.08), 0.003, R(0.04, 0.06), { x, y: 0.006, z, ry: R(0, TAU), rx: R(-0.2, 0.2), b: 0 });
    }

    // ------------------------------------------------ camp: the truck, the shack, the buck pole, the fire ring, the board
    pickup(k, TRUCK.x, TRUCK.z);
    k.place('cooler', TRUCK.x + 0.4, 0.95, TRUCK.z + 2.0, 0.1, { fixed: true });
    k.place('gascan', TRUCK.x - 0.55, 0.95, TRUCK.z + 1.4, 1.2);
    k.place('rope', TRUCK.x - 0.3, 0.95, TRUCK.z + 2.3, 0);
    k.det.box('plastic', 0x2a2c26, 1.25, 0.12, 0.3, { x: TRUCK.x + 0.1, y: 1.01, z: TRUCK.z + 1.1, ry: 0.15, b: 0.03 });   // a gun case
    shack(k);
    buckPole(k, -12.2, 16.2);
    k.place('firering', -12.5, 0, 25.6, 0, { fixed: true });
    k.place('firewood', -14.6, 0, 27.4, 0.4, { fixed: true });
    k.place('campchair', -11.2, 0, 26.6, 2.2, { fixed: true }); k.place('campchair', -13.6, 0, 24.3, -0.6, { fixed: true });
    k.place('stump', -10.9, 0, 24.6, 0, { fixed: true });
    boardPosts(k, BOARD);
    // an old fence along the south, posts leaning, wire sagging
    for (let x = -H + 0.5; x < H - 0.4; x += 2.6) {
      if (Math.abs(x + 7.4) < 2.2) continue;
      const lean = R(-0.08, 0.08); k.det.cyl('bark', 0x6a5e50, 0.055, 1.3, { x, z: 28.6, rz: lean, seg: 6 });
      if (x + 2.6 < H - 0.4 && Math.abs(x + 2.6 + 7.4) >= 2.2) for (const y of [0.55, 0.95, 1.2]) k.det.tube('steel', 0x6a6a64, [[x, y, 28.6], [x + 1.3, y - 0.07, 28.6], [x + 2.6, y, 28.6]], 0.004, { seg: 3, n: 4 });
    }
    // posted signs
    const S = signs(k, 512);
    S.cell('posted', 220, 160, (g, w, h) => { g.fillStyle = '#e8c838'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1a1a'; g.font = 'bold 54px "Arial Black", Impact, sans-serif'; g.textAlign = 'center'; g.fillText('POSTED', w / 2, 66); g.font = 'bold 20px Arial, sans-serif'; g.fillText('PRIVATE PROPERTY', w / 2, 100); g.fillText('HUNTING BY PERMISSION', w / 2, 126); g.fillText('ONLY', w / 2, 150); g.strokeStyle = '#1a1a1a'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); });
    S.cell('camp', 300, 80, (g, w, h) => { g.fillStyle = '#5a4632'; g.fillRect(0, 0, w, h); g.fillStyle = '#f0e6cc'; g.font = 'bold 40px "Courier New", monospace'; g.textAlign = 'center'; g.fillText('WHITETAIL RIDGE', w / 2, 54); });
    S.put('posted', -20.5, 1.4, 28.55, [0, -1], 0.33, 0.24); S.put('posted', 6.3, 1.4, 28.55, [0, -1], 0.33, 0.24);
    S.put('camp', SHACK.x1 + 0.03, 2.12, (SHACK.z0 + SHACK.z1) / 2, [1, 0], 1.5, 0.4);

    // ------------------------------------------------ out in the field
    tripodFeeder(k, ...FEED1);
    boxFeeder(k, ...FEED2);
    saltLick(k, ...LICK1); saltLick(k, ...LICK2);
    tower(k);
    ladderStand(k, -22.6, -3.5, HP);
    for (let i = 0; i < 40; i++) { const x = R(-18, 20), z = R(-18, 13); if (!inMeadow(x, z, -0.1) || nearPath(x, z, 0.5) || nearSpot(x, z, 2.4)) continue; tuft(k, x, z, R(1.2, 2), [0.95, 0.8, 0.45]); }
    for (let i = 0; i < 14; i++) { const x = R(-16, 18), z = R(-16, 9); if (!inMeadow(x, z, -0.1) || nearPath(x, z, 0.8) || nearSpot(x, z, 2.5) || inTower(x, z, 1)) continue; rock(k, x, z, R(0.2, 0.5), true, 0x8a8478); }

    k.finish();
    S.make();
    farTrees(k, FAR);
    GRASS = tallGrass(k);
    MIST = mist(k);
    herd.build(k); pelts.build(k);
  },
};
