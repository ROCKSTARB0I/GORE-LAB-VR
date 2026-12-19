// The LOW GEAR ROADHOUSE: a small-town bar out on the county road, on a Saturday night. One low wooden room with
// a long bar, booths, a pool table, darts, a jukebox and a knee-high stage with a four-piece on it; the toilets
// down a hall that should have been painted years ago; the stock room and the kitchen out back; and a gravel lot
// with bikes and pickups under the road sign. Nothing like the nightclub in town, and proud of it.
// The plan is in bar_plan.js, the signs in bar_signs.js, the people in bar_people.js, the band in bar_band.js.
import * as THREE from '../../vendor/three.module.js';
import { addWorldTexture } from '../mapkit.js?v=65';
import { PB } from '../props.js?v=65';
import { Signs } from './bar_signs.js?v=65';
import { P } from './bar_plan.js?v=65';
import * as FOLK from './bar_people.js?v=65';
import * as BAND from './bar_band.js?v=65';
const PI = Math.PI, HP = PI / 2, TAU = PI * 2, H = 16, CH = P.H;

// painted boards on the outside, gone chalky
addWorldTexture('barboards', 1.6, 512, (g, w, h, r) => {
  const n = 10, bh = h / n;
  for (let i = 0; i < n; i++) {
    const k = 0.82 + r() * 0.3; g.fillStyle = `rgb(${118 * k | 0},${50 * k | 0},${38 * k | 0})`; g.fillRect(0, i * bh, w, bh);
    for (let q = 0; q < 70; q++) { g.fillStyle = `rgba(${r() < 0.5 ? '40,14,8' : '190,120,96'},${0.05 + r() * 0.12})`; g.fillRect(r() * w, i * bh + r() * bh, 20 + r() * 120, 1); }
    for (let q = 0; q < 7; q++) { const x = r() * w, y = i * bh + bh * (0.5 + r() * 0.45), s = 3 + r() * 16; g.fillStyle = `rgba(${128 + r() * 30 | 0},${116 + r() * 20 | 0},${100 + r() * 20 | 0},.85)`; g.beginPath(); for (let a = 0; a < 9; a++) g.lineTo(x + Math.cos(a / 9 * TAU) * s * (0.5 + r()), y + Math.sin(a / 9 * TAU) * s * 0.35 * (0.5 + r())); g.fill(); }
    const q = g.createLinearGradient(0, i * bh, 0, (i + 1) * bh); q.addColorStop(0, 'rgba(0,0,0,.55)'); q.addColorStop(0.1, 'rgba(0,0,0,.12)'); q.addColorStop(0.85, 'rgba(255,230,210,.06)'); q.addColorStop(1, 'rgba(255,230,210,.16)'); g.fillStyle = q; g.fillRect(0, i * bh, w, bh);
  }
  for (const x of [w * 0.31, w * 0.77]) for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x + (i % 3) * 30, i * bh, 2, bh); g.fillStyle = 'rgba(110,60,30,.7)'; g.fillRect(x + (i % 3) * 30 - 8, i * bh + bh * 0.6, 3, 3 + r() * 14); }
});
// a pressed-tin ceiling that has had fifty years of smoke under it
addWorldTexture('bartin', 1.22, 512, (g, w, h, r) => {
  const s = w / 2; g.fillStyle = '#a08a62'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const x = i * s, y = j * s, k = 0.92 + r() * 0.14, c = v => `rgb(${168 * v * k | 0},${146 * v * k | 0},${104 * v * k | 0})`; g.fillStyle = c(0.86); g.fillRect(x, y, s, s);
    const bev = (o, lw, a, b) => { g.lineWidth = lw; g.strokeStyle = c(a); g.beginPath(); g.moveTo(x + o, y + s - o); g.lineTo(x + o, y + o); g.lineTo(x + s - o, y + o); g.stroke(); g.strokeStyle = c(b); g.beginPath(); g.moveTo(x + s - o, y + o); g.lineTo(x + s - o, y + s - o); g.lineTo(x + o, y + s - o); g.stroke(); };
    bev(4, 8, 0.5, 0.62); bev(16, 6, 1.12, 0.6); bev(44, 5, 0.66, 1.1);
    for (let a = 0; a < 8; a++) { g.save(); g.translate(x + s / 2, y + s / 2); g.rotate(a / 8 * TAU); g.fillStyle = c(1.04); g.beginPath(); g.ellipse(0, -42, 14, 36, 0, 0, TAU); g.fill(); g.strokeStyle = c(0.62); g.lineWidth = 3; g.beginPath(); g.ellipse(0, -42, 14, 36, 0, -0.4, 2.2); g.stroke(); g.restore(); }
    g.fillStyle = c(1.15); g.beginPath(); g.arc(x + s / 2, y + s / 2, 14, 0, TAU); g.fill(); g.strokeStyle = c(0.6); g.lineWidth = 3; g.beginPath(); g.arc(x + s / 2, y + s / 2, 14, -0.3, 2); g.stroke();
    for (const [a, b] of [[60, 60], [s - 60, 60], [60, s - 60], [s - 60, s - 60]]) { g.fillStyle = c(1.08); g.beginPath(); g.arc(x + a, y + b, 10, 0, TAU); g.fill(); g.strokeStyle = c(0.6); g.beginPath(); g.arc(x + a, y + b, 10, 0, 2); g.stroke(); }
  }
  for (let i = 0; i < 22; i++) { const x = r() * w, y = r() * h, s2 = 20 + r() * 80, q = g.createRadialGradient(x, y, 0, x, y, s2); q.addColorStop(0, `rgba(66,42,16,${0.1 + r() * 0.2})`); q.addColorStop(1, 'rgba(66,42,16,0)'); g.fillStyle = q; g.fillRect(x - s2, y - s2, s2 * 2, s2 * 2); }
  for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(110,48,16,.5)'; g.beginPath(); g.ellipse(r() * w, (r() < 0.5 ? 0 : s) + r() * 8, 3 + r() * 16, 2 + r() * 4, 0, 0, TAU); g.fill(); }
});

// ---------------------------------------------------------------- building helpers
// build something in its own space, then stand it in the room
export function into(k, x, y, z, ry, fn) {
  const b = new PB(); fn(b); const c = Math.cos(ry), s = Math.sin(ry), D = k.det;
  for (let i = 0; i < b.P.length; i += 3) { const px = b.P[i], pz = b.P[i + 2], nx = b.N[i], nz = b.N[i + 2]; D.P.push(x + px * c + pz * s, y + b.P[i + 1], z - px * s + pz * c); D.N.push(nx * c + nz * s, b.N[i + 1], -nx * s + nz * c); }
  for (const K of ['U', 'C', 'G']) for (const v of b[K]) D[K].push(v);
}
// a motorcycle: long, low, loud. It points along +z, its wheels on y = 0, leaning on its stand.
function motorcycle(b, col, o = {}) {
  const CR = 'chrome', BK = 0x101012, W = [[0.83, 0.335, 0.055], [-0.78, 0.32, 0.085]], lean = -0.16;
  const n0 = b.P.length;
  for (const [z, R, r] of W) {
    b.torus('rubber', 0x1c1c1e, R - r, r, { z, y: R, ry: HP, rs: 8, ts: 24 }); b.torus(CR, 0xffffff, R - r * 1.9, 0.013, { z, y: R, ry: HP, rs: 5, ts: 22 });
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; const x = (i & 1 ? 1 : -1) * 0.018, q = R - r * 2; b.tube('steel', 0xd8dce0, [[x, R, z], [x * 0.3, R + Math.sin(a) * q, z + Math.cos(a) * q]], 0.0028, { seg: 3, n: 1 }); }
    b.rod(CR, 0xffffff, 0.045, 0.11, { z, y: R, seg: 12 }); b.rod('steel', 0xb0b4b8, 0.1, 0.006, { z, y: R, x: 0.06, seg: 18 });
    // the mudguard
    const A = z > 0 ? [0.35, 2.5] : [0.25, 2.75], pts = []; for (let i = 0; i <= 12; i++) { const a = A[0] + (A[1] - A[0]) * i / 12; pts.push(a); }
    for (let i = 0; i < 12; i++) { const a = (pts[i] + pts[i + 1]) / 2, q = R + 0.028; b.box('enamel', col, r * 2 + 0.05, 0.008, q * (pts[1] - pts[0]) * 1.06, { y: R + Math.sin(a) * q, z: z + Math.cos(a) * q, rx: HP - a, b: 0.002 }); }
  }
  // forks, raked out, the lamp and the bars
  for (const s of [-1, 1]) { b.tube(CR, 0xffffff, [[s * 0.085, 0.335, 0.83], [s * 0.085, 0.62, 0.69], [s * 0.085, 0.95, 0.53]], 0.021, { seg: 8, n: 4 }); b.tube(CR, 0xe0e0e0, [[s * 0.085, 0.335, 0.83], [s * 0.085, 0.58, 0.71]], 0.028, { seg: 8, n: 2 }); }
  b.box('steel', 0x2a2a2c, 0.22, 0.035, 0.07, { y: 0.93, z: 0.54, rx: 0.45 }); b.box('steel', 0x2a2a2c, 0.22, 0.03, 0.07, { y: 0.76, z: 0.62, rx: 0.45 });
  b.lathe(CR, 0xffffff, [[0, 0], [0.06, 0.02], [0.088, 0.09], [0.092, 0.13], [0.084, 0.135]], { rx: HP, y: 0.84, z: 0.66, seg: 16 }); b.lathe('glass', 0xf0f4ff, [[0.084, 0.13], [0.05, 0.142], [0, 0.145]], { rx: HP, y: 0.84, z: 0.66, seg: 14 });
  const ape = o.apes ? 0.26 : 0.06; b.tube(CR, 0xffffff, [[-0.4, 1.0 + ape, 0.24], [-0.36, 1.02 + ape, 0.38], [-0.12, 1.0, 0.5], [0.12, 1.0, 0.5], [0.36, 1.02 + ape, 0.38], [0.4, 1.0 + ape, 0.24]], 0.013, { seg: 7, n: 22 });
  for (const s of [-1, 1]) { b.rod('rubber', 0x141414, 0.018, 0.13, { x: s * 0.405, y: 0.998 + ape, z: 0.2, ry: HP, seg: 9 }); b.rod(CR, 0xe0e0e0, 0.006, 0.14, { x: s * 0.36, y: 1.0 + ape, z: 0.29, ry: HP + s * 0.5, seg: 5 }); b.rod(CR, 0xe0e0e0, 0.005, 0.11, { x: s * 0.34, y: 1.08 + ape, z: 0.36, rz: HP, seg: 5 }); b.sphere(CR, 0xffffff, 0.045, { x: s * 0.36, y: 1.15 + ape, z: 0.36, sx: 1, sy: 0.8, sz: 0.4, ws: 10, hs: 6 }); }
  // the tank, with a stripe
  b.loft('enamel', col, [[0, 0.86, 0.46, 0.03, 0.05, 2.4], [0, 0.865, 0.38, 0.1, 0.09, 2.4], [0, 0.865, 0.22, 0.135, 0.11, 2.3], [0, 0.845, 0.05, 0.115, 0.1, 2.3], [0, 0.82, -0.1, 0.06, 0.055, 2.3], [0, 0.81, -0.14, 0.02, 0.03, 2]], { seg: 16 });
  b.lathe(CR, 0xffffff, [[0.03, 0], [0.03, 0.012], [0, 0.016]], { y: 0.968, z: 0.18, x: 0.03, seg: 10 }); b.box('enamel', o.stripe ?? 0xd8c8a0, 0.026, 0.004, 0.34, { y: 0.975, z: 0.16, rx: 0.05 });
  // the seat and the sissy bar
  b.loft('vinyl', 0x1a1614, [[0, 0.75, -0.1, 0.06, 0.03, 2.6], [0, 0.72, -0.2, 0.13, 0.045, 2.8], [0, 0.71, -0.36, 0.16, 0.05, 2.8], [0, 0.76, -0.5, 0.15, 0.05, 2.8], [0, 0.8, -0.56, 0.11, 0.05, 2.6], [0, 0.8, -0.8, 0.1, 0.035, 2.8], [0, 0.79, -0.9, 0.05, 0.02, 2.4]], { seg: 14 });
  if (o.sissy !== false) b.tube(CR, 0xffffff, [[-0.11, 0.52, -0.82], [-0.11, 1.02, -1.0], [0, 1.12, -1.03], [0.11, 1.02, -1.0], [0.11, 0.52, -0.82]], 0.009, { seg: 6, n: 18 });
  // frame
  for (const s of [-1, 1]) { b.tube('enamel', BK, [[s * 0.03, 0.8, 0.52], [s * 0.12, 0.4, 0.46], [s * 0.13, 0.2, 0.3], [s * 0.13, 0.19, -0.2], [s * 0.12, 0.32, -0.78]], 0.017, { seg: 6, n: 14 }); b.tube('enamel', BK, [[s * 0.1, 0.62, -0.1], [s * 0.11, 0.6, -0.5], [s * 0.1, 0.35, -0.78]], 0.015, { seg: 6, n: 6 }); b.rod(CR, 0xffffff, 0.026, 0.3, { x: s * 0.125, y: 0.48, z: -0.66, rz: HP, rx: 0.45, seg: 8 }); }
  // the engine: a big twin in a V, finned barrels, cases, the air cleaner
  for (const [a, z] of [[0.38, 0.17], [-0.38, 0.0]]) for (let i = 0; i < 9; i++) { const d = 0.1 + i * 0.026, w = i > 6 ? 0.072 : 0.064; b.cyl(i & 1 ? 'steel' : 'iron', i & 1 ? 0xb8bcc0 : 0x1e1e20, w, 0.013, { c: true, seg: 12, y: 0.36 + Math.cos(a) * d, z: z - 0.0 + Math.sin(a) * d + 0.0, rx: a }); }
  for (const [a, z] of [[0.38, 0.17], [-0.38, 0.0]]) { b.box(CR, 0xffffff, 0.1, 0.045, 0.12, { y: 0.36 + Math.cos(a) * 0.345, z: z + Math.sin(a) * 0.345, rx: a, b: 0.014 }); b.rod(CR, 0xffffff, 0.008, 0.26, { x: 0.075, y: 0.36 + Math.cos(a) * 0.2, z: z + Math.sin(a) * 0.2 + 0.02, rz: HP, rx: a * 0.8, seg: 5 }); }
  b.loft('steel', 0x9a9ea2, [[-0.12, 0.33, 0.08, 0.16, 0.12, 2.6], [0.12, 0.33, 0.08, 0.16, 0.12, 2.6]], { axis: 'x', seg: 16 }); b.lathe(CR, 0xffffff, [[0, 0.0], [0.1, 0], [0.1, 0.025], [0.08, 0.04], [0, 0.042]], { rz: -HP, x: 0.115, y: 0.32, z: 0.12, seg: 16 }); b.loft(CR, 0xf4f4f4, [[-0.19, 0.32, 0.02, 0.2, 0.085, 2.8], [-0.12, 0.32, 0.02, 0.22, 0.095, 2.8]], { axis: 'x', seg: 16 });
  b.lathe(CR, 0xffffff, [[0.02, 0], [0.085, 0.01], [0.085, 0.045], [0.06, 0.06], [0, 0.062]], { rz: -HP, x: 0.09, y: 0.6, z: 0.09, seg: 16 }); b.box('steel', 0x8a8e92, 0.18, 0.14, 0.2, { y: 0.34, z: -0.2, b: 0.02 }); b.lathe('enamel', BK, [[0, 0], [0.07, 0], [0.07, 0.17], [0, 0.17]], { rz: HP, x: 0.085, y: 0.52, z: -0.24, seg: 12 });
  // two pipes down the right side
  for (const [i, z0, a] of [[0, 0.17, 0.38], [1, 0, -0.38]]) { b.tube(CR, i ? 0xf4f0e8 : 0xffffff, [[0.07, 0.58, z0 + Math.sin(a) * 0.26 + 0.05], [0.16, 0.54, z0 + Math.sin(a) * 0.26 + 0.11], [0.17, 0.36 - i * 0.02, z0 + 0.12 - i * 0.1], [0.175, 0.22 + i * 0.1, -0.1], [0.18, 0.21 + i * 0.1, -0.4]], 0.02, { seg: 7, n: 16 }); b.lathe(CR, 0xffffff, [[0.02, 0], [0.037, 0.06], [0.041, 0.4], [0.048, 0.56], [0.04, 0.565], [0.03, 0.5]], { rx: -HP + 0.04, x: 0.185, y: 0.21 + i * 0.1, z: -0.38, seg: 10 }); }
  for (const s of [-1, 1]) { b.rod('rubber', 0x1a1a1a, 0.016, 0.1, { x: s * 0.24, y: 0.27, z: 0.36, seg: 8 }); b.rod(CR, 0xe0e0e0, 0.008, 0.14, { x: s * 0.16, y: 0.27, z: 0.36, seg: 5 }); }
  b.tube('steel', 0x2c2c2e, [[-0.12, 0.2, 0.0], [-0.24, 0.05, 0.1], [-0.27, 0.0, 0.11]], 0.011, { seg: 5, n: 6 });
  b.loft('plain', 0xb01010, [[0, 0.72, -1.08, 0.05, 0.026, 2.6], [0, 0.72, -1.05, 0.055, 0.03, 2.6]], { seg: 10 }); b.box('l_plate', 0xffffff, 0.18, 0.1, 0.004, { y: 0.6, z: -1.09, ry: PI });
  if (o.bags) for (const s of [-1, 1]) { b.loft('vinyl', 0x2a1c14, [[s * 0.2, 0.5, -0.5, 0.06, 0.15, 4], [s * 0.2, 0.49, -0.9, 0.065, 0.16, 4]], { seg: 12 }); for (const z of [-0.62, -0.78]) b.box('vinyl', 0x120c08, 0.135, 0.2, 0.025, { x: s * 0.2, y: 0.55, z }); for (const z of [-0.62, -0.78]) b.box(CR, 0xffffff, 0.006, 0.025, 0.03, { x: s * 0.27, y: 0.46, z }); }
  // over on its stand
  const c = Math.cos(lean), sn = Math.sin(lean); for (let i = n0; i < b.P.length; i += 3) { const x = b.P[i], y = b.P[i + 1], nx = b.N[i], ny = b.N[i + 1]; b.P[i] = x * c + y * sn; b.P[i + 1] = -x * sn + y * c; b.N[i] = nx * c + ny * sn; b.N[i + 1] = -nx * sn + ny * c; }
}
// a pickup truck, nose along +x
function pickup(b, col, o = {}) {
  const EN = 'enamel', GL = 0x1c242a, w = 0.92;
  b.loft(EN, col, [[0.62, 0.86, 0, w, 0.26, 5], [1.5, 0.86, 0, w, 0.25, 5], [2.25, 0.82, 0, w * 0.98, 0.23, 5], [2.42, 0.78, 0, w * 0.94, 0.18, 5]], { axis: 'x', seg: 20 });   // the bonnet
  b.loft(EN, col, [[-0.72, 0.8, 0, w, 0.34, 6], [0.66, 0.8, 0, w, 0.34, 6]], { axis: 'x', seg: 20 });                                                                         // the doors
  b.loft('glass', GL, [[-0.7, 1.15, 0, w * 0.93, 0.04, 5], [-0.6, 1.4, 0, w * 0.87, 0.26, 5], [0.3, 1.4, 0, w * 0.87, 0.26, 5], [0.86, 1.13, 0, w * 0.92, 0.04, 5]], { axis: 'x', seg: 18 });
  b.box(EN, col, 1.16, 0.07, 1.56, { x: -0.18, y: 1.68, b: 0.03 });
  for (const s of [-1, 1]) { b.tube(EN, col, [[0.8, 1.12, s * 0.86], [0.36, 1.66, s * 0.77]], 0.032, { seg: 5, n: 2 }); b.box(EN, col, 0.07, 0.6, 0.06, { x: -0.66, y: 1.38, z: s * 0.82, rx: s * 0.14 }); b.box('chrome', 0xffffff, 0.14, 0.025, 0.02, { x: -0.4, y: 0.98, z: s * (w + 0.006) }); b.box('plain', 0x0a0a0a, 0.008, 0.52, 0.006, { x: 0.62, y: 0.82, z: s * (w + 0.002) }); b.box('plain', 0x0a0a0a, 0.008, 0.52, 0.006, { x: -0.64, y: 0.82, z: s * (w + 0.002) }); b.box(EN, col, 0.1, 0.14, 0.2, { x: 0.66, y: 1.2, z: s * 1.03, b: 0.02 }); b.box('steel', 0xd0d4d8, 0.004, 0.11, 0.16, { x: 0.607, y: 1.2, z: s * 1.03 }); }
  // the bed
  for (const s of [-1, 1]) b.box(EN, col, 1.72, 0.56, 0.08, { x: -1.6, y: 0.83, z: s * (w - 0.04), b: 0.02 }); b.box(EN, col, 0.06, 0.52, w * 2 - 0.1, { x: -2.44, y: 0.83, b: 0.015 }); b.box(EN, col, 0.05, 0.54, w * 2 - 0.1, { x: -0.78, y: 0.84 }); b.box('steel', 0x3a3a3c, 1.7, 0.04, w * 2 - 0.14, { x: -1.6, y: 0.62 });
  if (o.load) { for (let i = 0; i < 4; i++) b.box('wood', 0xffffff, 1.9, 0.04, 0.14, { x: -1.7, y: 0.66 + (i > 2 ? 0.04 : 0), z: -0.5 + i * 0.17, ry: i * 0.02 }); b.torus('rubber', 0x1a1a1a, 0.24, 0.1, { x: -1.4, y: 0.74, z: 0.48, rx: HP, ts: 18, rs: 7 }); b.box('paint', 0x8a1c14, 0.42, 0.22, 0.22, { x: -1.05, y: 0.75, z: -0.1 }); }
  // wheels in dark arches
  for (const [x, z] of [[-1.62, -1], [-1.62, 1], [1.56, -1], [1.56, 1]]) { b.cyl('plain', 0x060606, 0.44, 0.05, { c: true, rx: HP, x, y: 0.4, z: z * (w - 0.01), seg: 18 }); b.lathe('rubber', 0x161616, [[0.2, 0], [0.34, 0.01], [0.38, 0.05], [0.38, 0.19], [0.34, 0.23], [0.2, 0.22]], { rx: z * HP, x, y: 0.38, z: z * (w - 0.2), seg: 20 }); b.lathe(o.chromeWheels ? 'chrome' : 'steel', o.chromeWheels ? 0xffffff : 0xc8c4b8, [[0.21, 0.2], [0.17, 0.16], [0.08, 0.17], [0.06, 0.215], [0, 0.22]], { rx: z * HP, x, y: 0.38, z: z * (w - 0.2), seg: 14 }); }
  // nose: grille, lamps, bumpers
  b.box('plain', 0x101012, 0.02, 0.22, 1.14, { x: 2.43, y: 0.82 }); for (let i = 0; i < 4; i++) b.box('chrome', 0xffffff, 0.025, 0.016, 1.14, { x: 2.44, y: 0.74 + i * 0.054 });
  for (const s of [-1, 1]) { b.lathe('chrome', 0xffffff, [[0.085, 0], [0.095, 0.02], [0.08, 0.026]], { rz: -HP, x: 2.42, y: 0.83, z: s * 0.72, seg: 14 }); b.lathe('plain', 0xe8ead8, [[0.08, 0.014], [0.04, 0.026], [0, 0.028]], { rz: -HP, x: 2.42, y: 0.83, z: s * 0.72, seg: 12 }); b.box('plain', 0x9a1010, 0.02, 0.2, 0.1, { x: -2.475, y: 0.86, z: s * 0.82 }); }
  b.box('chrome', 0xffffff, 0.1, 0.16, 1.84, { x: 2.5, y: 0.5, b: 0.03 }); b.box('chrome', 0xe8e8e8, 0.1, 0.14, 1.84, { x: -2.52, y: 0.5, b: 0.03 }); b.box('steel', 0x202022, 4.4, 0.16, 1.2, { y: 0.42 }); b.box('l_plate', 0xffffff, 0.004, 0.14, 0.3, { x: -2.575, y: 0.52, ry: PI }); b.box('l_plate', 0xffffff, 0.004, 0.14, 0.3, { x: 2.555, y: 0.5 });
}
// liquor bottles, eight shapes; tint by what's in them
const LIQ = [[0x8a4a12, 'l'], [0xc87a20, 't'], [0xe8f0f4, 't'], [0x2a5a2c, 'w'], [0x5a2410, 's'], [0xd8c050, 'w'], [0x7a1812, 's'], [0x3a6a9a, 'l']];
function liquor(b, x, y, z, i, r) {
  const [c, sh] = LIQ[i % 8], q = sh === 's' ? [0.044, 0.15, 0.24] : sh === 't' ? [0.034, 0.21, 0.3] : sh === 'w' ? [0.036, 0.2, 0.31] : [0.039, 0.18, 0.28], lab = [0xe8dcc0, 0x1c1a18, 0xc8b060, 0x8a1c16, 0xf0f0ea][Math.floor(r() * 5)];
  b.lathe('glass', c, [[0, 0], [q[0], 0.004], [q[0], q[1] * 0.28, 'paper', lab], [q[0] + 0.0006, q[1] * 0.78, 'glass', c], [q[0], q[1]], [0.014, q[1] + 0.035], [0.013, q[2] - 0.02, 'plain', r() < 0.5 ? 0x1a1a1a : 0xb89030], [0.015, q[2]], [0, q[2]]], { x, y, z, seg: 8, ry: r() * 6 });
}

const BAR = {
  key: 'bar', kit: true, name: 'ROADHOUSE', blurb: 'the Low Gear: a live band, bikers, cold beer, no manners',
  half: H, ceil: 7, seed: 1971,
  bg: 0x070a12, fog: [0x070a12, 14, 62], hemi: [0xffd0a0, 0x4a3020, 1.15], sun: [0xffb878, 0.55],
  verb: { secs: 0.55, wet: 0.14, damp: 0.6 }, amb: null,
  playerStart: [1.9, 10.4, 0], dummySpots: [], survivalSpots: [[1.5, 1], [-4.5, -4], [3.5, -3.5], [6, 10], [-6, 10], [-12, 8]],
  shot: { pos: [2.4, 1.7, 2.6], look: [-4.5, 1.1, -7] },
  plan: P, doorStyle: { style: 'panel', tint: 0x7a5238 },
  folk() { return FOLK.folk(); }, folkN: 34, folkFar: [1.6, 1.2],
  // what the bar sells (drinks.js does the pouring, the money and the rest)
  drinks: {
    menu: ['beer', 'shot', 'vodka', 'rum', 'water'], title: 'THE LOW GEAR', accent: '#ffb040',
    bars: [{ x0: P.bar.x0, z0: P.bar.z0, x1: P.bar.x1, z1: P.bar.z1, top: P.bar.top, floor: 0, face: PI }],
    wallet: true, prices: { beer: 4, shot: 3, vodka: 5, rum: 6, water: 0 }, names: { beer: 'OLD TANNER LAGER' }, charm: true, sick: [{ x: -11.9, z: 3.3, yaw: 0, y: 0 }, { x: -11.9, z: -4.4, yaw: PI, y: 0 }],
  },
  // last time's pictures and people's clothes, given back (main.js leaves anything named kit: alone)
  clean() { const g = this.kitRef?.group, seen = new Set(); if (!g) return; g.traverse(o => { if (o.name?.startsWith('kit:') && o.geometry) o.geometry.dispose(); if (!o.material || !o.name?.startsWith('kit:bar')) return; for (const m of [o.material].flat()) if (!seen.has(m)) { seen.add(m); for (const q of ['map', 'emissiveMap', 'alphaMap', 'bumpMap']) m[q]?.dispose?.(); m.dispose(); } }); FOLK.clean(); this.kitRef = null; },
  song() { return { stop() { } }; },   // whatever's on the playlist, the band's playing in here
  attach(io) { this.io = io; BAND.attach(io, this); FOLK.attach(io, this); },
  frame(t, dt, beat) { BAND.frame(t, dt); FOLK.frame(t, dt); },
  build(k) {
    const R = (a, b) => k.rand(a, b), r = () => k.rand(), D = k.det, S = new Signs(); this.clean(); k.signs = S; this.kitRef = k; this.dyn = new THREE.Group(); this.dyn.name = 'bar:people'; k.group.add(this.dyn);
    k.amb = [0x9a8470, 0.32]; k.itemRef = 0.5; k.step = 0.45; k.lightCell = 0.7; k.lightYs = [0.15, 0.8, 1.6, 2.4];
    { const box0 = D.box.bind(D); D.box = (s, t, w, h, d, o = {}) => box0(s, t, w, h, d, { b: 0, ...o }); }
    const WD = 0x8a5a34, DK = 0x4a2c18, CRM = 0xd8c8a0;
    const rail = (x0, y, z0, x1, y1, z1, rad, skin = 'wood2', tint = WD) => D.tube(skin, tint, [[x0, y, z0], [x1, y1, z1]], rad, { seg: 8, n: 2 });

    // ================================================= the ground and the sky
    k.lamp(60, 160, 200, 0x8ea8dc, 26000, 700);
    for (let i = 0; i < 200; i++) { const a = R(0, TAU), e = Math.asin(R(0.1, 1) ** 0.7), d = 55, s = R(0.06, 0.13) * (r() < 0.08 ? 1.7 : 1); D.box('plain', r() < 0.25 ? 0xd8e0ff : 0xfff4e0, s, s, s, { x: Math.cos(a) * Math.cos(e) * d, y: Math.sin(e) * d, z: Math.sin(a) * Math.cos(e) * d, rx: R(0, 3), ry: R(0, 3), glow: R(0.8, 2) }); }
    const inside = [[-8, -9, 9, 4], [-3, -13, 9, -9], [-13, -5, -8, 4]];
    k.floor(-H, -H, H, 13.2, 'gravel', { step: 0.8, tint: [0.62, 0.58, 0.52], skip: inside });
    k.floor(-H, 13.2, H, 22, 'asphalt', { step: 1, tint: 0.8 });
    for (const [x0, z0, x1, z1] of [[-60, -60, 60, -H], [-60, -H, -H, 13.2], [H, -H, 60, 13.2], [-60, 23, 60, 60]]) k.floor(x0, z0, x1, z1, 'grass', { step: 7, tint: [0.3, 0.32, 0.22] });
    for (const x of [-38, 38]) k.floor(x - 22, 13.2, x + 22, 22, 'asphalt', { step: 4, tint: 0.7 }); k.floor(-60, 22, 60, 23, 'gravel', { step: 4, tint: 0.4 });
    for (let x = -46; x < 46; x += 3.4) D.box('paint', 0xc8a028, 1.6, 0.004, 0.12, { x, y: 0.004, z: 17.6 }); D.box('paint', 0xb8b4a8, 92, 0.004, 0.1, { y: 0.004, z: 13.9 });
    for (let i = 0; i < 9; i++) k.decal(['oil', 'mud', 'oil'][i % 3], R(-12, 14), 0, R(6, 12.6), 'floor', R(0.7, 1.8), R(0.6, 1.4), R(0, 3), R(0.4, 0.9));
    // the tree line, and the poles along the road
    for (let i = 0; i < 74; i++) { const a = i / 74 * TAU + R(-0.03, 0.03), d = R(30, 44), x = Math.cos(a) * d, z = Math.sin(a) * d; if (z > 10 && z < 26) continue; const h = R(6, 12), w = h * R(0.17, 0.25); D.lathe('bark', 0x161a12, [[w * 0.3, 0], [w, h * 0.12], [w * 0.5, h * 0.42], [w * 0.72, h * 0.44], [w * 0.28, h * 0.72], [w * 0.42, h * 0.74], [0, h]], { x, z, seg: 6, ry: r() * 3, smooth: 2 }); }
    for (const x of [-22, 0.0, 22]) { D.cyl('bark', 0x3a2c20, 0.1, 8, { r2: 0.15, x, z: 23.4, seg: 7 }); D.box('oldwood', 0x5a4632, 2.2, 0.12, 0.1, { x, y: 7.3, z: 23.4 }); for (const s of [-0.95, -0.45, 0.45, 0.95]) D.cyl('glass', 0x7aa0a0, 0.04, 0.1, { x: x + s, y: 7.36, z: 23.4, seg: 6 }); }
    for (const s of [-0.95, 0.95, 0.45]) D.tube('rubber', 0x0c0c0c, Array.from({ length: 17 }, (_, i) => { const x = -44 + i * 5.5, t = ((x + 44) % 22) / 22; return [x, 7.46 - Math.sin(t * PI) * 0.7, 23.4 + s * 0.02]; }), 0.012, { seg: 3, n: 48 });

    // ================================================= the shell
    const OUT = 'barboards', IN = 'paneling', t = 0.2, HO = 3.35, TP = [0.62, 0.44, 0.3];
    const wall = (x0, z0, x1, z1, h, a, b, o = {}) => k.wall(x0, z0, x1, z1, h, a, { t, matB: b, trimTint: DK, ...o });
    const win = (at, w = 1.3, y0 = 1.25, y1 = 2.1) => ({ at, w, y0, y1, glow: 0xffa850, bright: 0.55, light: 0.22, radius: 4.5, side: 1 });
    // k.wall lays side A to +z or +x and B to the other
    const WX = P.booths.map(q => (q.x0 + q.x1) / 2);
    wall(-8, 4, 9, 4, HO, OUT, IN, { doors: [{ at: P.door.x + 8, w: 1.0, h: 2.08 }], windows: [...WX.map(x => win(x + 8, 1.15)), win(13.6, 1.5)] });
    wall(-13, 4, -8, 4, HO, OUT, 'paintedBlock', { windows: [{ ...win(3.2, 0.6, 1.8, 2.2), glow: 0xb8c8c0, bright: 0.5, light: 0.1 }] });
    wall(9, -9, 9, 4, HO, OUT, IN); wall(9, -13, 9, -9, HO, OUT, 'drywall');
    wall(-3, -13, 3, -13, HO, 'plywood', OUT, { doors: [{ at: 1.6, w: 0.95, h: 2.05, leaf: false, trim: false }] }); wall(3, -13, 9, -13, HO, 'drywall', OUT, { windows: [{ ...win(3.4, 1, 1.4, 2), side: -1 }] });
    wall(-3, -13, -3, -9, HO, 'plywood', OUT); wall(-8, -9, -3, -9, HO, IN, OUT); wall(-8, -9, -8, -5, HO, IN, OUT); wall(-13, -5, -8, -5, HO, 'tile', OUT, { windows: [{ ...win(2, 0.6, 1.8, 2.2), glow: 0xb8c8c0, bright: 0.5, light: 0.1, side: -1 }] });
    wall(-13, -5, -13, 4, HO, 'paintedBlock', OUT, { doors: [{ at: 4.35, w: 0.95, h: 2.05, leaf: false, trim: false }] });
    for (const [x, z, b] of [[-1.4, -13, 0], [-13, -0.65, -HP]]) {   // the two steel doors out
      const X = b === 0; for (const e of [-1, 1]) D.box('paint', 0x3a3a3c, X ? 0.05 : t + 0.03, 2.08, X ? t + 0.03 : 0.05, { x: x + (X ? e * 0.5 : 0), y: 1.04, z: z + (X ? 0 : e * 0.5) }); D.box('paint', 0x3a3a3c, X ? 1.05 : t + 0.03, 0.05, X ? t + 0.03 : 1.05, { x, y: 2.07, z });
      k.door({ x: X ? x - 0.47 : x, z: X ? z : z - 0.47, w: 0.94, h: 2.03, base: b, style: 'steel', tint: 0x5a4a40, both: true });
      S.put('glow', 'exit', X ? x : x + 0.115, 2.32, X ? z + 0.115 : z, X ? '+z' : '+x', 0.34, 0.17, [1.1, 0.9, 0.85]); k.lamp(X ? x : x + 0.4, 2.2, X ? z + 0.4 : z, 0xff5040, 0.25, 2.4);
    }
    // (swing doors where it's tight: the two toilets, and the kitchen's)
    for (const [x, z, w, b] of [[-9.62, 0, 0.838, 0], [-9.62, -1.3, 0.838, 0], [3, -10.47, 0.938, -HP]]) k.door({ x, z, w, h: 2.008, base: b, style: 'panel', tint: 0x7a5238, both: true });
    // inside walls
    wall(-3, -9, 9, -9, CH, IN, 'drywall', { doors: [{ at: 1.7, w: 0.9, h: 2.02 }, { at: 11.15, w: 0.9, h: 2.02 }] });
    wall(3, -13, 3, -9, CH, 'drywall', 'plywood', { doors: [{ at: 3.0, w: 0.95, h: 2.02, leaf: false }] });
    wall(-8, -5, -8, 4, CH, IN, 'paintedBlock', { doors: [{ at: 4.35, w: 1.0, h: 2.08, leaf: false }] });
    wall(-13, 0, -8, 0, CH, 'paintedBlock', 'paneling', { doors: [{ at: 3.8, w: 0.85, h: 2.02, leaf: false }] });
    wall(-13, -1.3, -8, -1.3, CH, 'paneling', 'tile', { doors: [{ at: 3.8, w: 0.85, h: 2.02, leaf: false }] });
    k.box(-8, HO, -9, 9, HO + 0.16, 4, 'corrugated', { faces: 'XxZzY', step: 2, collide: false, tint: 0.5 }); k.box(-3, HO, -13, 9, HO + 0.14, -9, 'corrugated', { faces: 'XxzY', step: 2, collide: false, tint: 0.5 }); k.box(-13, HO, -5, -8, HO + 0.14, 4, 'corrugated', { faces: 'xZzY', step: 2, collide: false, tint: 0.5 });
    // the false front, cut like a saloon's
    k.box(-6.6, HO, 3.96, 8.4, 4.15, 4.1, OUT, { collide: false, step: 0.6 }); k.box(-2.6, 4.15, 3.96, 6.4, 4.95, 4.1, OUT, { collide: false, step: 0.6 }); for (const [a, b, y] of [[-6.66, -2.6, 4.17], [6.4, 8.46, 4.17], [-2.6, 6.4, 4.97]]) D.box('wood', 0x3a2416, b - a + 0.12, 0.07, 0.24, { x: (a + b) / 2, y, z: 4.03 });
    // ceilings and floors
    k.ceiling(-8, -9, 9, 4, 'bartin', { y: CH, step: 0.5, tint: [0.62, 0.5, 0.38] }); k.ceiling(-3, -13, 9, -9, 'subfloor', { y: CH, tint: 0.6 }); k.ceiling(-13, -5, -8, 4, 'drywall', { y: CH, tint: 0.62 });
    k.solid(-13, CH, -13, 9, CH + 0.3, 4, { collide: true });
    for (const x of [-5.2, -1.2, 2.8, 6.6]) k.box(x - 0.11, CH - 0.2, -9, x + 0.11, CH, 3.9, 'joist', { faces: 'xXy', step: 0.5, collide: false, tint: [0.42, 0.3, 0.22], grain: 'z' });
    k.floor(-8, -9, 9, 4, 'woodFloor', { step: 0.4, tint: [0.78, 0.58, 0.42] }); k.floor(-3, -13, 3, -9, 'concrete', { tint: 0.6 }); k.floor(3, -13, 9, -9, 'linoleum', { tint: 0.75 }); k.floor(-13, 0, -8, 4, 'tile', { tint: [0.55, 0.52, 0.46] }); k.floor(-13, -5, -8, -1.3, 'tile', { tint: [0.62, 0.55, 0.5] }); k.floor(-13, -1.3, -8, 0, 'linoleum', { tint: 0.5 });
    for (const [x, z] of [[1.9, 3.2], [0.3, -4.9], [3.2, -4.8], [5.8, -4.9], [-2.4, -3.2], [-5.5, -3.6], [4.4, 0.9], [7.5, 0.9], [2.1, 0.5], [-3.5, 1.5], [6.6, 2.7]]) k.decal(r() < 0.5 ? 'grime' : 'mud', x, 0, z, 'floor', R(1, 2), R(0.8, 1.5), R(0, 3), R(0.35, 0.6));
    for (const [x, z] of [[0.6, -3.1], [-1.9, 0.9], [4, -5], [-4.8, -2.9], [7.8, -4.2]]) k.decal('water', x, 0, z, 'floor', R(0.3, 0.6), R(0.3, 0.6), R(0, 3), 0.55);
    for (const [x, z] of [[-3, -2], [5, 2], [1, -6]]) k.decal('damp', x, CH, z, 'ceil', 1.3, 1.1, R(0, 3), 0.7);
    // a chair rail and skirting round the room, and the wainscot darker under it
    const trims = (x0, z0, x1, z1) => { const X = z0 === z1, L = X ? x1 - x0 : z1 - z0; for (const [y, h2, d] of [[0.07, 0.14, 0.03], [1.0, 0.06, 0.045]]) D.box('wood2', DK, X ? L : d, h2, X ? d : L, { x: (x0 + x1) / 2, y, z: (z0 + z1) / 2 }); };
    trims(2.5, 3.885, 8.9, 3.885); trims(8.885, -8.9, 8.885, 3.9); trims(-7.885, -5.9, -7.885, -1.25); trims(-7.885, -0.05, -7.885, 3.9); trims(-7.9, 3.885, 1.3, 3.885);

    // ================================================= the long bar
    const B = P.bar;
    k.box(B.x0 + 0.02, 0, B.z0 + 0.08, B.x1 - 0.02, B.top - 0.05, B.z1 - 0.06, IN, { tint: [0.46, 0.28, 0.17], step: 0.35 });
    D.box('wood2', 0x7a4624, B.x1 - B.x0 + 0.1, 0.055, B.z1 - B.z0 + 0.12, { x: (B.x0 + B.x1) / 2, y: B.top - 0.027, z: (B.z0 + B.z1) / 2 + 0.02, b: 0.012 }); k.solid(B.x0 - 0.05, B.top - 0.06, B.z0 - 0.04, B.x1 + 0.05, B.top, B.z1 + 0.08);
    for (let x = B.x0 + 0.1; x < B.x1; x += 1.1) D.box('wood2', 0x6a3c20, 0.07, B.top - 0.2, 0.03, { x, y: (B.top - 0.14) / 2, z: B.z1 - 0.05 }); D.box('vinyl', 0x4a1a12, B.x1 - B.x0 + 0.1, 0.07, 0.07, { x: (B.x0 + B.x1) / 2, y: B.top - 0.02, z: B.z1 + 0.08, b: 0.028 });   // a padded rail to lean on
    rail(B.x0, 0.2, B.z1 + 0.13, B.x1, 0.2, B.z1 + 0.13, 0.022, 'steel', 0xc89a48); for (let x = B.x0 + 0.2; x < B.x1; x += 1.5) D.box('steel', 0xa87c38, 0.03, 0.1, 0.18, { x, y: 0.17, z: B.z1 + 0.04 });
    D.box('rubber', 0x1a1a1a, 7.4, 0.02, 0.7, { x: 3.3, y: 0.01, z: -7.3 });
    // beer taps, two towers
    for (const tx of [2.75, 5.15]) {
      D.lathe('chrome', 0xffffff, [[0.07, 0], [0.07, 0.015], [0.03, 0.03], [0.03, 0.3]], { x: tx, y: B.top, z: -6.3, seg: 14 }); D.rod('chrome', 0xffffff, 0.034, 0.5, { x: tx, y: B.top + 0.31, z: -6.3, seg: 12 });
      [0xb82a1c, 0x2a5aa0, 0x2a7a3c, 0xd8a028].forEach((c, i) => { const x = tx - 0.18 + i * 0.12; D.tube('chrome', 0xf0f0f0, [[x, B.top + 0.31, -6.32], [x, B.top + 0.3, -6.4], [x, B.top + 0.22, -6.41]], 0.011, { seg: 6, n: 6 }); D.loft('wood2', c, [[x, B.top + 0.35, -6.31, 0.012, 0.01, 2], [x, B.top + 0.42, -6.31, 0.02, 0.014, 3], [x, B.top + 0.56, -6.31, 0.028, 0.015, 3], [x, B.top + 0.6, -6.31, 0.012, 0.01, 2]], { axis: 'y', seg: 10 }); });
      D.box('steel', 0x8a8e92, 0.56, 0.016, 0.16, { x: tx, y: B.top + 0.008, z: -6.42 });
    }
    // sinks, the till, the ice, rags and the jar
    D.box('steel', 0xa8acb0, 2.2, 0.06, 0.42, { x: 3.9, y: 0.86, z: -6.6, sz: 0.5 }); D.box('steel', 0x6a6e72, 2.2, 0.2, 0.2, { x: 3.9, y: 0.74, z: -6.6 }); k.solid(2.8, 0, -6.54, 5.0, 0.88, -6.48);
    into(k, 6.65, B.top, -6.28, PI, b => { b.box('plastic', 0x2c2c30, 0.36, 0.1, 0.36, { y: 0.05 }); b.box('plastic', 0x3a3a40, 0.34, 0.05, 0.22, { y: 0.15, z: 0.05, rx: 0.4 }); b.box('plastic', 0x1c1c20, 0.3, 0.2, 0.03, { y: 0.32, z: -0.08, rx: -0.2 }); b.box('glass', 0x6ad0a0, 0.26, 0.15, 0.004, { y: 0.322, z: -0.062, rx: -0.2, glow: 0.7 }); for (let i = 0; i < 12; i++) b.box('plain', i % 5 ? 0xd8d8d0 : 0xb82a1c, 0.03, 0.012, 0.03, { x: -0.1 + (i % 4) * 0.05, y: 0.185 - Math.floor(i / 4) * 0.018, z: 0.02 + Math.floor(i / 4) * 0.045, rx: 0.4 }); });
    D.lathe('glass', 0xc8d8d0, [[0, 0.004], [0.075, 0], [0.08, 0.02], [0.08, 0.17], [0.06, 0.2], [0.062, 0.22], [0.055, 0.22], [0.054, 0.2], [0.073, 0.168], [0.073, 0.02], [0, 0.015]], { x: 1.2, y: B.top, z: -6.36, seg: 14 }); for (let i = 0; i < 7; i++) D.box('paper', 0x8aa07a, 0.06, 0.002, 0.04, { x: 1.2 + R(-0.02, 0.02), y: B.top + 0.02 + i * 0.011, z: -6.36 + R(-0.02, 0.02), rx: R(-0.7, 0.7), ry: R(0, 3), rz: R(-0.5, 0.5) });
    S.put('lit', 'tips', 1.2, B.top + 0.1, -6.277, '+z', 0.12, 0.04, 1.2); for (const [x, z] of [[0.4, -6.1], [2.0, -6.05], [4.4, -6.12], [6.0, -6.08]]) { D.box('plastic', 0x1c1c1e, 0.14, 0.09, 0.1, { x, y: B.top + 0.045, z: z - 0.18 }); D.box('paper', 0xf0ece0, 0.11, 0.06, 0.08, { x, y: B.top + 0.1, z: z - 0.18 }); }
    for (let i = 0; i < 10; i++) D.cyl('cardboard', [0xd8c8a0, 0xb82a1c, 0x2a5a8a][i % 3], 0.048, 0.003, { x: R(B.x0 + 0.2, B.x1 - 0.3), y: B.top, z: -5.98 - r() * 0.1, seg: 12 }); for (const x of [0.2, 3.6, 5.9]) D.box('fabric', 0xc8c0b0, 0.22, 0.012, 0.16, { x, y: B.top + 0.006, z: -6.38, ry: R(-0.5, 0.5) });
    // the stools
    const stool = (x, z, h) => { D.lathe('chrome', 0xffffff, [[0.2, 0], [0.2, 0.012], [0.05, 0.04], [0.032, 0.07], [0.03, h - 0.09], [0.1, h - 0.07], [0.15, h - 0.06]], { x, z, seg: 12 }); D.lathe('vinyl', 0x5a1812, [[0.15, h - 0.06], [0.175, h - 0.045], [0.18, h - 0.02], [0.16, h - 0.002], [0, h + 0.004]], { x, z, seg: 16 }); D.torus('chrome', 0xffffff, 0.15, 0.009, { x, y: 0.3, z, rx: HP, ts: 16, rs: 5 }); for (const a of [0, HP]) D.rod('chrome', 0xffffff, 0.006, 0.3, { x, y: 0.3, z, ry: a, seg: 5 }); k.solid(x - 0.11, 0, z - 0.11, x + 0.11, h, z + 0.11, { shadow: false }); k.shade(x - 0.15, h - 0.07, z - 0.15, x + 0.15, h, z + 0.15); };
    for (const x of P.stools) stool(x, P.stoolZ, P.stoolH);
    // the back bar: cupboards, the mirror between two posts, three shelves of bottles each side
    k.box(0.2, 0, -8.9, 7.2, 0.92, -8.5, IN, { tint: [0.42, 0.25, 0.15] }); D.box('wood2', 0x6a3c20, 7.1, 0.05, 0.5, { x: 3.7, y: 0.94, z: -8.66, b: 0.01 });
    for (const [x0, x1] of [[0.35, 1.5], [4.85, 6.05]]) { D.box('plain', 0x0c0e10, x1 - x0, 0.72, 0.01, { x: (x0 + x1) / 2, y: 0.48, z: -8.49 }); D.box('steel', 0x9a9ea2, x1 - x0 + 0.06, 0.78, 0.012, { x: (x0 + x1) / 2, y: 0.48, z: -8.498 }); D.box('glass', 0x8ab8d8, x1 - x0 - 0.04, 0.66, 0.004, { x: (x0 + x1) / 2, y: 0.48, z: -8.483, glow: 0.35 }); for (let i = 0; i < 12; i++) for (const y of [0.2, 0.5]) D.lathe('glass', [0x7a4014, 0x2a6a34, 0x7a4014][i % 3], [[0.028, 0], [0.028, 0.12], [0.012, 0.17], [0.012, 0.21], [0, 0.21]], { x: x0 + 0.08 + i * (x1 - x0 - 0.16) / 11, y, z: -8.472, seg: 6, glow: 0.3 }); k.lamp((x0 + x1) / 2, 0.6, -8.2, 0xa8d0ff, 0.3, 2); }
    S.put('lit', 'mirror', 3.7, 1.72, -8.885, '+z', 3.7, 0.84, 1.15); D.box('wood2', 0x6a3c20, 3.86, 0.06, 0.06, { x: 3.7, y: 2.17, z: -8.86 }); D.box('wood2', 0x5a3018, 7.1, 0.12, 0.3, { x: 3.7, y: 2.36, z: -8.76 });
    for (const x of [0.25, 1.8, 5.6, 7.15]) { D.loft('wood2', 0x6a3c20, [[x, 0.96, -8.74, 0.04, 0.05, 3], [x, 1.1, -8.74, 0.055, 0.07, 3], [x, 1.2, -8.74, 0.04, 0.05, 3], [x, 2.2, -8.74, 0.035, 0.045, 3], [x, 2.32, -8.74, 0.055, 0.07, 3]], { axis: 'y', seg: 10 }); }
    for (const [x0, x1] of [[0.3, 1.75], [5.65, 7.1]]) for (const y of [1.32, 1.68, 2.02]) D.box('wood2', 0x5a3018, x1 - x0, 0.025, 0.24, { x: (x0 + x1) / 2, y, z: -8.78 });
    for (const [x0, x1, ys, z] of [[0.36, 1.7, [0.965, 1.333, 1.693], -8.76], [5.71, 7.05, [0.965, 1.333, 1.693], -8.76], [1.95, 5.45, [0.965], -8.7]]) for (const y of ys) for (let x = x0 + 0.05; x < x1 - 0.03; x += R(0.085, 0.1)) if (r() < 0.93) liquor(D, x, y, z + R(-0.02, 0.03), Math.floor(r() * 8), r);
    for (let i = 0; i < 26; i++) { const x = 0.4 + (i % 13) * 0.1, y = 2.033, z = -8.83 + Math.floor(i / 13) * 0.09; D.lathe('glass', 0xd8e4e8, [[0.028, 0], [0.036, 0.12], [0.034, 0.12], [0.026, 0.008]], { x, y, z, seg: 7 }); D.lathe('glass', 0xd8e4e8, [[0.028, 0], [0.036, 0.12], [0.034, 0.12], [0.026, 0.008]], { x: x + 5.35, y, z, seg: 7 }); }
    for (const x of [2.2, 3.7, 5.2]) { D.box('plain', 0xffb060, 1.1, 0.012, 0.02, { x, y: 2.29, z: -8.66, glow: 1.7 }); k.lamp(x, 2.15, -8.45, 0xffa850, 0.75, 4); } for (const x of [1.0, 6.4]) k.lamp(x, 2.2, -8.3, 0xffa850, 0.5, 2.6);
    S.put('lit', 'menu', 3.7, 2.6, -8.6, '+z', 1.0, 0.46, 1.5);
    // shelves over the bar with hanging glasses and the pendant lamps
    for (const x of [0.7, 2.4, 4.1, 5.8]) { D.rod('rubber', 0x141414, 0.004, 0.72, { rz: HP, x, y: CH - 0.36, z: -6.15, seg: 4 }); D.lathe('enamel', 0x1c3a2a, [[0.03, 0.14], [0.05, 0.12], [0.16, 0.02], [0.17, 0]], { x, y: 2.0, z: -6.15, seg: 18 }); D.lathe('plain', 0xfff0c8, [[0.165, 0.004], [0.05, 0.11], [0.03, 0.13]], { x, y: 2.0, z: -6.15, seg: 16, glow: 1.2 }); D.sphere('plain', 0xfff4d8, 0.035, { x, y: 2.04, z: -6.15, ws: 8, hs: 6, glow: 3.5 }); k.lamp(x, 1.94, -6.1, 0xffc078, 1.5, 6); k.halo(x, 2.0, -6.15, 0xffb060, 0.34); }
    // the wall of dollar bills
    S.put('lit', 'bills', -2.15, 2.45, -8.893, '+z', 0.8, 0.5, 1.1); S.put('lit', 'bills', 8.1, 2.45, -8.893, '+z', 1.4, 0.6, 1.1);

    // ================================================= neons: what lights a place like this
    const NE = (c, x, y, z, f, w, hex, p = 0.5) => { const h2 = w * 2 / 3, off = { '+z': [0, 0.4], '-z': [0, -0.4], '+x': [0.4, 0], '-x': [-0.4, 0] }[f]; S.put('add', c, x, y, z, f, w, h2, 1.25); D.box('plain', 0x0a0a0a, f[1] === 'z' ? w * 0.94 : 0.014, h2 * 0.92, f[1] === 'z' ? 0.014 : w * 0.94, { x: x - off[0] * 0.05, y, z: z - off[1] * 0.05 }); k.lamp(x + off[0], y, z + off[1], hex, p, 3.4); };
    NE('n_tanner', -7.86, 1.95, -3.6, '+x', 0.95, 0xff4028, 0.6); NE('n_badger', 8.86, 1.95, -5.3, '-x', 0.85, 0x50ff90, 0.45); NE('n_nail', 8.86, 1.95, -2.2, '-x', 0.95, 0x50a8ff, 0.5); NE('n_creek', 0.35, 2.2, 3.86, '-z', 0.85, 0xffa040, 0.4); NE('n_pool', 8.86, 2.25, 0.4, '-x', 0.7, 0x60c8ff, 0.4);
    // signs that face the road, in the windows
    for (const [i, c, hex] of [[0, 'n_tanner', 0xff4028], [1, 'n_nail', 0x50a8ff], [2, 'n_creek', 0xffa040], [3, 'n_badger', 0x50ff90]]) { S.put('add', c, WX[i], 1.69, 4.125, '+z', 0.98, 0.65, 1.2); k.lamp(WX[i], 1.6, 4.5, hex, 0.5, 3); } S.put('add', 'n_open', 5.6, 1.83, 4.125, '+z', 0.85, 0.42, 1.4); k.lamp(5.6, 1.7, 4.5, 0xff4048, 0.5, 3); S.put('add', 'n_live', 5.6, 1.43, 4.125, '+z', 0.6, 0.3, 1.3);
    for (const x of [...WX, 5.6]) { const w = x === 5.6 ? 1.46 : 1.11; D.box('glass', 0x10141c, w, 0.81, 0.006, { x, y: 1.675, z: 3.96, glow: 0.35 }); D.box('wood2', DK, w + 0.14, 0.06, 0.06, { x, y: 1.22, z: 3.88 }); D.box('wood2', DK, w + 0.14, 0.06, 0.05, { x, y: 2.13, z: 3.885 }); for (const s of [-1, 1]) D.box('wood2', DK, 0.06, 0.9, 0.05, { x: x + s * (w / 2 + 0.04), y: 1.675, z: 3.885 }); }

    // ================================================= the booths
    P.booths.forEach((q, i) => {
      const zc = (q.z0 + q.z1) / 2, L = q.z1 - q.z0, xm = (q.x0 + q.x1) / 2, RD = 0x5c1a14;
      for (const s of [-1, 1]) {
        const xb = s < 0 ? q.x0 : q.x1, xs = xb - s * 0.28; D.box('wood2', DK, 0.4, 0.38, L, { x: xs + s * 0.04, y: 0.19, z: zc }); D.box('vinyl', RD, 0.48, 0.1, L - 0.02, { x: xs, y: 0.41, z: zc, b: 0.03 });
        D.box('vinyl', RD, 0.1, 0.62, L - 0.02, { x: xb - s * 0.075, y: 0.8, z: zc, rz: -s * 0.1, b: 0.03 }); for (let z = q.z0 + 0.17; z < q.z1; z += 0.2) D.box('vinyl', 0x2a0c08, 0.004, 0.5, 0.006, { x: xb - s * 0.128, y: 0.8, z, rz: -s * 0.1 });
        k.solid(xs - 0.24, 0, q.z0, xs + 0.24, P.seatH, q.z1);
      }
      if (i === 0) { D.box('wood2', DK, 0.05, 1.2, L + 0.04, { x: q.x0, y: 0.6, z: zc }); } D.box('wood2', DK, 0.05, 1.2, L + 0.04, { x: q.x1, y: 0.6, z: zc }); D.box('wood2', WD, 0.09, 0.04, L + 0.06, { x: q.x1, y: 1.21, z: zc }); k.solid(q.x1 - 0.03, 0, q.z0, q.x1 + 0.03, 1.2, q.z1);
      D.box('wood2', 0x8a5630, 0.66, 0.045, L - 0.1, { x: xm, y: 0.73, z: zc + 0.03, b: 0.01 }); D.box('chrome', 0xffffff, 0.668, 0.022, L - 0.092, { x: xm, y: 0.728, z: zc + 0.03 }); D.lathe('iron', 0x1a1a1a, [[0.22, 0], [0.2, 0.02], [0.04, 0.05], [0.04, 0.7]], { x: xm, z: zc, seg: 10 }); k.solid(xm - 0.33, 0.69, q.z0 + 0.08, xm + 0.33, 0.752, q.z1);
      // sauce, napkins, a lamp over each
      D.cyl('plastic', 0xb02014, 0.026, 0.15, { x: xm - 0.06, y: 0.752, z: q.z1 - 0.12, seg: 8 }); D.cyl('plastic', 0xd8a820, 0.026, 0.14, { x: xm + 0.02, y: 0.752, z: q.z1 - 0.1, seg: 8 }); D.box('chrome', 0xffffff, 0.12, 0.13, 0.08, { x: xm + 0.13, y: 0.817, z: q.z1 - 0.1 });
      D.rod('rubber', 0x141414, 0.004, 0.95, { rz: HP, x: xm, y: CH - 0.47, z: zc, seg: 4 }); D.lathe('glass', [0xd87820, 0xb83018][i & 1], [[0.03, 0.15], [0.07, 0.13], [0.13, 0.03], [0.14, 0]], { x: xm, y: 1.76, z: zc, seg: 10, glow: 1.5 }); k.lamp(xm, 1.7, zc, 0xffa458, 0.95, 4); k.halo(xm, 1.82, zc, 0xff9040, 0.3);
    });
    // ================================================= tables
    const T = P.biker; D.cyl('wood2', 0x7a4a28, T.r, 0.04, { x: T.x, y: T.top - 0.04, z: T.z, seg: 24 }); D.lathe('iron', 0x1a1a1a, [[0.28, 0], [0.26, 0.025], [0.05, 0.06], [0.045, T.top - 0.05]], { x: T.x, z: T.z, seg: 12 }); k.solid(T.x - 0.44, T.top - 0.05, T.z - 0.44, T.x + 0.44, T.top, T.z + 0.44); k.solid(T.x - 0.1, 0, T.z - 0.1, T.x + 0.1, T.top, T.z + 0.1);
    for (const [hx, hz] of P.high) { D.cyl('wood2', 0x7a4a28, 0.34, 0.035, { x: hx, y: P.highTop - 0.035, z: hz, seg: 20 }); D.lathe('iron', 0x1a1a1a, [[0.24, 0], [0.22, 0.02], [0.04, 0.05], [0.035, P.highTop - 0.03]], { x: hx, z: hz, seg: 12 }); k.solid(hx - 0.22, P.highTop - 0.05, hz - 0.22, hx + 0.22, P.highTop, hz + 0.22); k.solid(hx - 0.06, 0, hz - 0.06, hx + 0.06, P.highTop, hz + 0.06); }
    // chairs that don't match anything
    P.chairs.forEach((q, i) => { into(k, q.x, 0, q.z, q.yaw, b => { const c = [0x6a3c20, 0x5a3018, 0x7a4a28, 0x6a3c20][i], h = P.chairH; b.box('wood2', c, 0.42, 0.035, 0.42, { y: h - 0.018, b: 0.012 }); b.box('vinyl', 0x4a1a12, 0.36, 0.02, 0.36, { y: h + 0.002, b: 0.008 }); for (const a of [-1, 1]) { b.tube('wood2', c, [[a * 0.17, h - 0.03, 0.17], [a * 0.19, 0, 0.19]], 0.016, { seg: 6, n: 1 }); b.tube('wood2', c, [[a * 0.19, 0, -0.2], [a * 0.18, h, -0.185], [a * 0.18, 0.92, -0.25]], 0.017, { seg: 6, n: 6 }); b.rod('wood2', c, 0.011, 0.34, { ry: HP, x: a * 0.18, y: 0.2, seg: 5 }); } b.rod('wood2', c, 0.011, 0.36, { y: 0.24, z: 0.18, seg: 5 }); for (const [y, z] of [[0.66, -0.212], [0.86, -0.24]]) b.box('wood2', c, 0.36, 0.09, 0.018, { y, z, rx: -0.13, b: 0.005 }); }); k.solid(q.x - 0.15, 0, q.z - 0.15, q.x + 0.15, P.chairH, q.z + 0.15, { shadow: false }); k.shade(q.x - 0.2, 0.4, q.z - 0.2, q.x + 0.2, 0.44, q.z + 0.2); });
    for (const [x, z] of [[2.2, 0.35], [-1.35, -3.6], [4.2, -3.0]]) k.lamp(x, 2.5, z, 0xffa860, 0.95, 5.5); k.lamp(-5.5, 2.45, 0.5, 0xffa860, 0.7, 4.2);
    // ================================================= the pool table
    const Q = P.pool, qx = Q.L / 2, qz = Q.W / 2;
    D.box('wood2', 0x5a3018, Q.L + 0.3, 0.16, Q.W + 0.3, { x: Q.x, y: Q.top - 0.1, z: Q.z, b: 0.012 }); D.box('plain', 0x1a6a44, Q.L, 0.012, Q.W, { x: Q.x, y: Q.top - 0.012, z: Q.z });
    for (const s of [-1, 1]) { D.box('wood2', 0x6a3a1c, Q.L + 0.3, 0.05, 0.11, { x: Q.x, y: Q.top + 0.02, z: Q.z + s * (qz + 0.095), b: 0.012 }); D.box('wood2', 0x6a3a1c, 0.11, 0.05, Q.W + 0.3, { x: Q.x + s * (qx + 0.095), y: Q.top + 0.02, z: Q.z, b: 0.012 }); for (const e of [-1, 1]) D.box('plain', 0x165a3a, qx - 0.13, 0.035, 0.04, { x: Q.x + e * qx / 2, y: Q.top + 0.018, z: Q.z + s * (qz + 0.02) }); D.box('plain', 0x165a3a, 0.04, 0.035, Q.W - 0.14, { x: Q.x + s * (qx + 0.02), y: Q.top + 0.018, z: Q.z }); for (const e of [-0.75, -0.5, -0.25, 0.25, 0.5, 0.75]) D.cyl('plain', 0xf0e8d0, 0.007, 0.002, { x: Q.x + e * qx, y: Q.top + 0.045, z: Q.z + s * (qz + 0.1), seg: 6 }); }
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, -1], [0, 1]]) { const px = Q.x + a * (qx + 0.015), pz = Q.z + b * (qz + (a ? 0.015 : 0.035)); D.cyl('plain', 0x050505, 0.062, 0.004, { x: px, y: Q.top + 0.0442, z: pz, seg: 14 }); D.cyl('plain', 0x050505, 0.058, 0.003, { x: px, y: Q.top + 0.0005, z: pz, seg: 12 }); D.torus('steel', 0xa88848, 0.064, 0.006, { x: px, y: Q.top + 0.046, z: pz, rx: HP, ts: 14, rs: 4 }); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) { D.lathe('wood2', 0x5a3018, [[0.06, 0], [0.05, 0.03], [0.09, 0.2], [0.1, 0.45], [0.07, 0.55], [0.11, Q.top - 0.16]], { x: Q.x + a * (qx - 0.12), z: Q.z + b * (qz - 0.1), seg: 12 }); } k.solid(Q.x - qx - 0.15, 0.4, Q.z - qz - 0.15, Q.x + qx + 0.15, Q.top + 0.04, Q.z + qz + 0.15); for (const a of [-1, 1]) for (const b of [-1, 1]) k.solid(Q.x + a * (qx - 0.12) - 0.08, 0, Q.z + b * (qz - 0.1) - 0.08, Q.x + a * (qx - 0.12) + 0.08, 0.5, Q.z + b * (qz - 0.1) + 0.08);
    D.box('wood2', 0x4a2814, 1.5, 0.1, 0.36, { x: Q.x, y: 1.96, z: Q.z }); for (const s of [-1, 1]) { D.box('glass', 0x2a7a44, 1.52, 0.16, 0.012, { x: Q.x, y: 1.9, z: Q.z + s * 0.2, rx: s * -0.35, glow: 0.7 }); D.rod('steel', 0x6a6a6a, 0.004, CH - 2, { rz: HP, x: Q.x + s * 0.6, y: CH / 2 + 1, z: Q.z, seg: 4 }); } D.box('plain', 0xfff2d0, 1.4, 0.01, 0.3, { x: Q.x, y: 1.9, z: Q.z, glow: 2.6 }); for (const s of [-0.45, 0.45]) k.lamp(Q.x + s, 1.84, Q.z, 0xffe0a8, 1.7, 4.5); k.halo(Q.x, 1.86, Q.z, 0xffd890, 0.3, [1.7, 0.6]);
    // the cue rack and the chalk shelf on the east wall, beer ledge
    D.box('wood2', 0x5a3018, 0.03, 0.12, 0.8, { x: 8.88, y: 0.75, z: -0.6 }); D.box('wood2', 0x5a3018, 0.05, 0.05, 0.8, { x: 8.87, y: 1.5, z: -0.6 }); for (const z of [-0.9, -0.75, -0.45]) D.cyl('wood', 0xd8a860, 0.006, 1.44, { r2: 0.014, x: 8.845, y: 0.12, z, seg: 6 }); D.box('wood2', WD, 0.22, 0.035, 1.5, { x: 8.78, y: 1.05, z: -3.4 });
    // ================================================= darts
    const A = P.dart; D.cyl('wood2', 0x1a1410, 0.34, 0.02, { rz: HP, x: A.x - 0.005, y: A.y, z: A.z, seg: 22 }); D.torus('steel', 0x2a2a2a, 0.228, 0.01, { x: A.x - 0.04, y: A.y, z: A.z, ry: HP, ts: 22, rs: 5 }); D.cyl('rubber', 0x151515, 0.225, 0.03, { rz: HP, x: A.x - 0.012, y: A.y, z: A.z, seg: 22 }); S.put('lit', 'dart', A.x - 0.044, A.y, A.z, '-x', 0.46, 0.46, 1.3); D.box('paint', 0xe0dccc, 0.05, 0.004, 0.9, { x: A.oche, y: 0.003, z: A.z }); k.lamp(8.0, 2.35, A.z, 0xffd8a0, 0.7, 3); D.lathe('steel', 0x2a2a2c, [[0.05, 0], [0.04, 0.12], [0, 0.13]], { x: 8.3, y: 2.35, z: A.z, rz: 0.7, seg: 10 }); D.box('slots', 0x141a16, 0.02, 0.6, 0.4, { x: 8.88, y: 1.75, z: A.z - 0.75 });
    // ================================================= the jukebox
    into(k, P.juke.x, 0, P.juke.z, PI, b => { b.box('wood2', 0x5a2c14, 0.82, 1.1, 0.44, { y: 0.55, b: 0.02 }); b.cyl('wood2', 0x5a2c14, 0.41, 0.44, { c: true, rx: HP, y: 1.1, seg: 22 }); for (const [R0, c] of [[0.39, 0xff9a30], [0.34, 0xff3a28], [0.29, 0x50d0ff]]) { b.torus('plain', c, R0, 0.016, { y: 1.1, z: 0.222, arc: PI, ts: 20, rs: 6, glow: 1.6 }); for (const s of [-1, 1]) b.cyl('plain', c, 0.016, 0.98, { x: s * R0, y: 0.12, z: 0.222, seg: 6, glow: 1.6 }); } b.box('chrome', 0xffffff, 0.86, 0.06, 0.48, { y: 0.03, b: 0.01 }); });
    S.put('glow', 'juke', P.juke.x, 0.78, P.juke.z - 0.232, '-z', 0.54, 0.95, 1.0); k.lamp(P.juke.x, 1.0, P.juke.z - 0.7, 0xff8a40, 0.9, 3.6); k.solid(P.juke.x - 0.42, 0, P.juke.z - 0.24, P.juke.x + 0.42, 1.5, P.juke.z + 0.24);
    // a cigarette-burned shelf with a TV over the end of the bar (the game, sound off)
    D.box('plastic', 0x101012, 0.06, 0.66, 1.06, { x: 8.7, y: 2.3, z: -7.4, rz: 0.16 }); S.put('glow', 'tv', 8.655, 2.292, -7.4, '-x', 0.98, 0.58, 0.9); D.rod('steel', 0x2a2a2a, 0.02, 0.3, { x: 8.82, y: 2.35, z: -7.4 }); k.lamp(8.2, 2.2, -7.4, 0xa8d0a8, 0.3, 3);

    // ================================================= the walls: tin signs, plates, posters, things nailed up
    const E = '-x', W = '+x', N = '-z', SS = '+z';
    for (const [c, x, y, z, f, w, o] of [['tin0', -7.89, 1.9, -2.2, W, 0.72], ['tin2', -7.89, 1.95, 0.85, W, 0.66], ['tin1', 1.0, 2.35, 3.895, N, 0.7], ['tin3', 8.89, 1.6, -4.3, E, 0.62], ['post0', -7.89, 1.55, 1.75, W, 0.42], ['post1', 2.85, 1.5, 3.895, N, 0.42], ['post2', 7.3, 1.6, 3.895, N, 0.44], ['post3', 2.82, 1.95, 3.895, N, 0.3], ['post0', 7.85, 1.65, 3.895, N, 0.42], ['tin0', 8.2, 2.35, 3.895, N, 0.6], ['plate0', -7.89, 2.45, -1.9, W, 0.31], ['plate1', -7.89, 2.38, -2.8, W, 0.31], ['plate2', 8.89, 2.5, -3.5, E, 0.31], ['plate3', 8.89, 2.45, -4.1, E, 0.31], ['plate4', 8.89, 2.52, -1.1, E, 0.31], ['plate5', 2.5, 2.45, 3.895, N, 0.31], ['plate1', 8.89, 2.4, 1.5, E, 0.31], ['plate4', -7.89, 2.5, 1.0, W, 0.31], ['tab', 2.0, 2.45, -8.885, SS, 0.5], ['smoke', 1.9, 2.35, 3.895, N, 0.44]]) {
      const [sw, sh] = [1, { t: 0.75, p: c.startsWith('plate') ? 0.5 : 1.333 }[c[0]] ?? 0.25], h2 = c === 'tab' ? w * 0.25 : c === 'smoke' ? w * 0.25 : w * sh, X = f[1] === 'z', s = f[0] === '+' ? 1 : -1, th = 0.008; if (!c.startsWith('post')) D.box('paint', 0x2a2420, X ? w : th, h2, X ? th : w, { x, y, z }); S.put('lit', c, X ? x : x + s * 0.006, y, X ? z + s * 0.006 : z, f, w, h2, 1.15, { rot: (r() - 0.5) * 0.07 });
    }
    // a stuffed catfish, a wagon wheel, a guitar nobody may touch, a string of coloured bulbs along the beams
    into(k, 8.84, 2.15, 1.95, -HP, b => { b.ext('wood', 0x5a3418, [[-0.4, -0.12, 0.04], [0.4, -0.12, 0.04], [0.44, 0.1, 0.04], [0, 0.17, 0.1], [-0.44, 0.1, 0.04]], 0.03); b.loft('vinyl', 0x4a5040, [[-0.36, 0.02, 0.07, 0.03, 0.02, 2], [-0.26, 0.0, 0.08, 0.06, 0.075, 2.2], [-0.05, 0.02, 0.08, 0.05, 0.075, 2], [0.2, 0.03, 0.075, 0.025, 0.04, 2], [0.3, 0.035, 0.07, 0.008, 0.03, 2], [0.38, 0.05, 0.07, 0.004, 0.085, 2]], { axis: 'x', seg: 12 }); for (const s of [-1, 1]) b.tube('rubber', 0x2a2c20, [[-0.35, 0.02, 0.08], [-0.42, 0.05 * s, 0.11], [-0.47, 0.09 * s, 0.1]], 0.004, { seg: 4, n: 6 }); b.sphere('plain', 0x101010, 0.009, { x: -0.3, y: 0.035, z: 0.135, ws: 6, hs: 5 }); });
    into(k, -7.83, 2.05, 2.9, HP, b => { b.torus('wood', 0x6a4424, 0.42, 0.028, { ts: 26, rs: 6 }); b.cyl('wood', 0x5a3418, 0.07, 0.09, { c: true, rx: HP, seg: 12 }); for (let i = 0; i < 10; i++) b.rod('wood', 0x6a4424, 0.014, 0.38, { x: Math.cos(i / 10 * TAU) * 0.23, y: Math.sin(i / 10 * TAU) * 0.23, rz: i / 10 * TAU, seg: 6 }); });
    const CB = [0xff4030, 0xffb030, 0x40c060, 0x4090ff, 0xff60a0]; for (const [x0, z0, x1, z1] of [[-7.8, -5.95, -2, -5.95], [-7.8, 3.6, 1, 3.6], [8.7, -5, 8.7, 3.4]]) { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 0.34), pts = []; for (let i = 0; i <= n; i++) { const t2 = i / n, y = CH - 0.12 - 0.08 * Math.abs(Math.sin(t2 * PI * Math.round(L / 1.4))), x = x0 + (x1 - x0) * t2, z = z0 + (z1 - z0) * t2; pts.push([x, y, z]); D.lathe('plain', CB[i % 5], [[0.006, 0.02], [0.016, 0], [0.012, -0.03], [0, -0.042]], { x, y: y - 0.012, z, seg: 6, glow: 2.0 }); } D.tube('rubber', 0x0c1c10, pts, 0.004, { seg: 3, n: pts.length }); for (let i = 0.2; i < 1; i += 0.3) k.lamp(x0 + (x1 - x0) * i, 2.45, z0 + (z1 - z0) * i, 0xff9868, 0.28, 3); }
    // two slow ceiling fans (still: they've been broken since spring)
    for (const [x, z] of [[-3.2, 1.4], [4.3, -2.9]]) { D.cyl('steel', 0x8a6a38, 0.018, 0.2, { x, y: CH - 0.2, z, seg: 6 }); D.lathe('steel', 0x8a6a38, [[0, 0], [0.09, 0.01], [0.1, 0.07], [0.05, 0.11]], { x, y: CH - 0.31, z, seg: 14 }); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + x; D.box('wood2', 0x6a3c20, 0.46, 0.008, 0.12, { x: x + Math.cos(a) * 0.34, y: CH - 0.26, z: z - Math.sin(a) * 0.34, ry: a, rx: 0.16 }); } }

    // ================================================= the stage
    const G = P.stage; k.box(G.x0, 0, G.z0, G.x1, G.y - 0.04, G.z1, IN, { faces: 'XZ', tint: [0.3, 0.2, 0.14] }); k.rect('carpet', [G.x0, G.y, G.z0], [G.x1 - G.x0, 0, 0], [0, 0, G.z1 - G.z0], [0, 1, 0], (x, y, z) => [x, -z], { step: 0.35, tint: [0.24, 0.12, 0.1] }); D.box('wood2', 0x4a2c18, G.x1 - G.x0, 0.05, 0.05, { x: (G.x0 + G.x1) / 2, y: G.y - 0.024, z: G.z1 }); D.box('wood2', 0x4a2c18, 0.05, 0.05, G.z1 - G.z0, { x: G.x1, y: G.y - 0.024, z: (G.z0 + G.z1) / 2 }); k.solid(G.x0, 0, G.z0, G.x1, G.y, G.z1);
    k.box(G.x1, 0, -7.6, G.x1 + 0.32, 0.15, -6.6, 'plywood', { tint: 0.4 });
    for (let i = 0; i < 24; i++) { const x = G.x0 + 0.08 + i * 0.185, z = G.z0 + 0.14 + (i & 1) * 0.05; if (x > -3.4) break; D.box('fabric', i & 1 ? 0x3a0e0c : 0x4c1410, 0.2, 2.4, 0.04, { x, y: 1.55, z, ry: (i & 1 ? 1 : -1) * 0.2 }); }
    D.rod('steel', 0x3a3a3a, 0.02, 5, { x: -5.4, y: CH - 0.1, z: -8.8 }); S.put('lit', 'noband', -3.0, 1.95, -8.885, SS, 0.5, 0.125, 1.2); S.put('add', 'n_live', -2.5, 2.05, -8.88, SS, 0.66, 0.33, 1.2); k.lamp(-2.5, 2, -8.4, 0xff6050, 0.3, 2.5);
    for (const [x, c] of [[-7.2, 0xff5028], [-5.9, 0xffa040], [-4.6, 0xff3040], [-3.2, 0x5078ff]]) { D.lathe('paint', 0x141416, [[0.05, 0], [0.075, 0.03], [0.085, 0.2], [0.08, 0.2]], { x, y: CH - 0.3, z: -5.4, rx: PI + 0.9, seg: 12 }); D.cyl('plain', c, 0.078, 0.004, { x, y: CH - 0.42, z: -5.56, rx: 0.9, seg: 12, glow: 2.6 }); D.box('steel', 0x2a2a2a, 0.03, 0.16, 0.03, { x, y: CH - 0.14, z: -5.4 }); k.lamp(x, CH - 0.45, -5.75, c, 1.7, 5.5); S.put('add', 'beam', x, 1.75, -6.4, '+z', 1.1, 1.9, new THREE.Color(c).multiplyScalar(0.28).toArray()); k.halo(x, CH - 0.42, -5.6, c, 0.22); }
    D.rod('steel', 0x2a2a2a, 0.022, 5.6, { x: -5.1, y: CH - 0.06, z: -5.4 }); k.lamp(-5.1, 2.5, -7.6, 0xffb070, 1.1, 4); k.lamp(-5.0, 2.35, -4.9, 0xffd0a0, 0.75, 4.2);
    BAND.fit(k, S, into);

    // ================================================= the hall and the toilets
    k.lamp(-10.5, 2.5, -0.65, 0xffc890, 0.9, 5); D.box('plain', 0xfff0d0, 0.3, 0.05, 0.3, { x: -10.5, y: CH - 0.03, z: -0.65, glow: 1.8 }); for (const x of [-8.7, -11.6]) S.put('lit', 'graf', x, 1.5, -1.19, SS, 1.1, 0.55, 1); S.put('lit', 'post1', -12.0, 1.55, -0.11, N, 0.4, 0.53, 1.1); S.put('lit', 'post2', -10.4, 1.6, -0.11, N, 0.4, 0.53, 1.1);
    S.put('lit', 'men', -9.2, 2.3, -0.112, N, 0.5, 0.125, 1.3); S.put('lit', 'women', -9.2, 2.3, -1.188, SS, 0.5, 0.125, 1.3); S.put('lit', 'staff', -1.3, 2.28, -8.888, SS, 0.52, 0.13, 1.3); S.put('lit', 'staff', 8.15, 2.22, -8.886, SS, 0.5, 0.125, 1.2);
    into(k, -12.4, 0, -0.18, PI, b => { b.box('steel', 0x8a8c90, 0.28, 0.5, 0.2, { y: 1.35, b: 0.01 }); b.box('plastic', 0x1a1a1a, 0.08, 0.2, 0.06, { x: -0.08, y: 1.4, z: 0.12 }); b.box('plain', 0xd8d8d0, 0.1, 0.1, 0.01, { x: 0.06, y: 1.4, z: 0.102 }); b.tube('rubber', 0x101010, [[-0.08, 1.31, 0.12], [-0.1, 1.05, 0.14], [0.0, 1.08, 0.12], [0.05, 1.12, 0.1]], 0.006, { seg: 5, n: 10 }); });
    const basin = (x, z, ry) => into(k, x, 0, z, ry, b => { b.loft('enamel', 0xe0dcd0, [[0, 0.7, 0.14, 0.12, 0.1, 2.4], [0, 0.78, 0.2, 0.22, 0.18, 2.6], [0, 0.84, 0.21, 0.25, 0.2, 3]], { axis: 'y', seg: 18 }); b.cyl('plain', 0x9a948a, 0.17, 0.004, { y: 0.8405, z: 0.22, seg: 14 }); b.tube('chrome', 0xffffff, [[0, 0.84, 0.05], [0, 0.95, 0.06], [0, 0.96, 0.15], [0, 0.93, 0.17]], 0.012, { seg: 6, n: 8 }); b.tube('chrome', 0xd0d0d0, [[0, 0.7, 0.14], [0, 0.45, 0.14], [0, 0.4, 0.02]], 0.018, { seg: 6, n: 6 }); b.box('steel', 0xa8b0b4, 0.5, 0.62, 0.01, { y: 1.5, z: 0.01 }); b.box('glass', 0x7a8a8c, 0.46, 0.58, 0.004, { y: 1.5, z: 0.017 }); });
    const loo = (x, z, ry) => into(k, x, 0, z, ry, b => { b.loft('enamel', 0xe4e0d4, [[0, 0, 0.32, 0.1, 0.15, 2.4], [0, 0.2, 0.34, 0.1, 0.15, 2.3], [0, 0.36, 0.38, 0.17, 0.22, 2.2], [0, 0.4, 0.38, 0.185, 0.235, 2.2]], { axis: 'y', seg: 18 }); b.loft('plastic', 0x1a1a1a, [[0, 0.402, 0.39, 0.19, 0.24, 2.2], [0, 0.425, 0.39, 0.19, 0.24, 2.2]], { axis: 'y', seg: 18 }); b.loft('plain', 0x4a5048, [[0, 0.426, 0.4, 0.11, 0.15, 2.1], [0, 0.427, 0.4, 0.11, 0.15, 2.1]], { axis: 'y', seg: 14 }); b.box('enamel', 0xe4e0d4, 0.4, 0.36, 0.18, { y: 0.6, z: 0.1, b: 0.02 }); b.box('enamel', 0xe4e0d4, 0.43, 0.03, 0.2, { y: 0.79, z: 0.1, b: 0.008 }); b.rod('chrome', 0xffffff, 0.008, 0.06, { x: -0.15, y: 0.72, z: 0.21 }); });
    const cubicle = (x0, x1, zf, zb, tint) => { for (const x of [x0, x1]) { D.box('paint', tint, 0.03, 1.75, Math.abs(zf - zb), { x, y: 1.0, z: (zf + zb) / 2 }); k.solid(x - 0.015, 0.1, Math.min(zf, zb), x + 0.015, 1.88, Math.max(zf, zb)); } for (const [a, b] of [[x0, x0 + 0.17], [x1 - 0.17, x1]]) { D.box('paint', tint, b - a, 1.85, 0.03, { x: (a + b) / 2, y: 0.95, z: zf }); k.solid(a, 0, zf - 0.015, b, 1.88, zf + 0.015); } k.door({ x: x0 + 0.175, z: zf, w: x1 - x0 - 0.35, h: 1.7, y: 0.13, base: 0, style: 'stall', tint, both: true }); };
    // gents: a trough of three, one cubicle, one basin
    cubicle(-12.85, -11.75, 2.55, 3.9, 0x4a5a48); loo(-12.3, 3.88, PI); basin(-10.0, 0.12, 0); basin(-10.9, 0.12, 0);
    for (const x of [-11.2, -10.4, -9.6]) into(k, x, 0, 3.89, PI, b => { b.loft('enamel', 0xe4e0d4, [[0, 0.45, 0.16, 0.12, 0.13, 2.5], [0, 0.56, 0.17, 0.17, 0.16, 2.5], [0, 0.62, 0.15, 0.17, 0.14, 3]], { axis: 'y', seg: 16 }); b.box('enamel', 0xe4e0d4, 0.34, 0.62, 0.08, { y: 0.86, z: 0.04, b: 0.03 }); b.box('plain', 0x8a8478, 0.22, 0.34, 0.004, { y: 0.86, z: 0.083 }); b.tube('chrome', 0xffffff, [[0, 1.17, 0.04], [0, 1.35, 0.04], [0.05, 1.4, 0.03]], 0.012, { seg: 6, n: 6 }); });
    for (const x of [-10.8, -10.0]) D.box('paint', 0x4a5a48, 0.025, 0.9, 0.4, { x, y: 1.0, z: 3.7 }); S.put('lit', 'graf', -10.4, 1.75, 3.892, N, 1.3, 0.65, 1.1); S.put('lit', 'graf', -12.888, 1.5, 1.3, W, 1.4, 0.7, 1); S.put('lit', 'post3', -8.112, 1.5, 2.2, E, 0.34, 0.45, 1); S.put('lit', 'id', -8.112, 1.7, 1.2, E, 0.5, 0.125, 1);
    k.shoplight(-10.5, 1.9, { len: 1.2, power: 2.2, y: 2.62, radius: 5, col: 0xe0f0dc }); k.decal('grime', -10.4, 0, 3.5, 'floor', 2.4, 0.8, 0, 0.8); k.decal('water', -9.8, 0, 0.8, 'floor', 0.8, 0.6, 1, 0.6); k.decal('mould', -12.9, 0.5, 3.2, '+x', 0.8, 0.8, 0, 0.5);
    // ladies: two cubicles and two basins
    cubicle(-12.85, -11.8, -3.6, -4.9, 0x7a3a3c); cubicle(-11.77, -10.72, -3.6, -4.9, 0x7a3a3c); loo(-12.32, -4.88, 0); loo(-11.24, -4.88, 0); basin(-10.4, -1.42, PI); basin(-11.4, -1.42, PI); S.put('lit', 'graf', -8.112, 1.55, -3.2, E, 1.2, 0.6, 1);
    k.shoplight(-10.5, -2.9, { len: 1.2, power: 2.2, y: 2.62, radius: 5, col: 0xf0e8d8 }); k.decal('water', -10.9, 0, -2.1, 'floor', 0.9, 0.6, 1, 0.6); for (const [x, z] of [[-8.5, 3.5], [-8.5, -1.75]]) k.place('trashcan', x, 0, z, 0, { fixed: true });

    // ================================================= the stock room and the kitchen
    const st = []; for (const z of [-12.5, -11.4]) st.push(k.place('metalshelf', 2.6, 0, z, -HP, { fixed: true })); st.push(k.place('metalshelf', 1.35, 0, -12.6, 0, { fixed: true }));
    for (const s of st) if (s?.levels?.length) k.fillShelf(s, { boxS: 2, boxM: 2, bottle: 3 }, 0.6);
    for (const [x, z] of [[-2.55, -12.5], [-2.55, -11.95], [-2.1, -12.5], [-2.55, -11.4]]) { D.lathe('galv', 0xd0d4d8, [[0.16, 0], [0.19, 0.02], [0.185, 0.06], [0.2, 0.1], [0.2, 0.46], [0.185, 0.5], [0.19, 0.56], [0.17, 0.58], [0.15, 0.53], [0.03, 0.53], [0.03, 0.57], [0, 0.57]], { x, z, seg: 16 }); k.solid(x - 0.17, 0, z - 0.17, x + 0.17, 0.57, z + 0.17); } D.lathe('galv', 0xc8ccd0, [[0.16, 0], [0.19, 0.02], [0.2, 0.1], [0.2, 0.46], [0.19, 0.56], [0.15, 0.53], [0, 0.53]], { x: -2.5, y: 0.585, z: -12.4, seg: 16 });
    for (const [x, z, n] of [[-2.5, -10.2, 4], [-2.5, -9.7, 3], [-0.2, -12.6, 3], [0.35, -12.6, 2]]) for (let i = 0; i < n; i++) { D.box('cardboard', [0xffffff, 0xe8d8c0][i & 1], 0.42, 0.28, 0.3, { x: x + R(-0.02, 0.02), y: 0.14 + i * 0.282, z: z + R(-0.02, 0.02), ry: R(-0.06, 0.06) }); if (i === n - 1) k.solid(x - 0.21, 0, z - 0.15, x + 0.21, n * 0.282, z + 0.15); }
    k.bulb(0, -11, { y: 2.45, top: CH, power: 2.2, radius: 5.5 }); D.box('steel', 0x5a5e62, 0.7, 0.04, 0.5, { x: 0.9, y: 0.75, z: -9.4 }); for (const a of [-1, 1]) for (const b of [-1, 1]) D.box('steel', 0x3a3e42, 0.03, 0.74, 0.03, { x: 0.9 + a * 0.32, y: 0.37, z: -9.4 + b * 0.22 }); k.solid(0.55, 0, -9.65, 1.25, 0.77, -9.15); D.box('paper', 0xe8e4d4, 0.21, 0.02, 0.3, { x: 0.8, y: 0.78, z: -9.4, ry: 0.2 }); S.put('lit', 'bills', -2.888, 1.8, -11.1, W, 0.9, 0.5, 0.8);
    // kitchen: range and hood, flat-top, fryer, steel bench, fridge
    into(k, 6.2, 0, -12.88, 0, b => { b.box('steel', 0xb0b4b8, 2.3, 0.88, 0.66, { y: 0.44, z: 0.35, b: 0.006 }); b.box('iron', 0x1a1a1a, 0.8, 0.03, 0.56, { x: 0.65, y: 0.9, z: 0.36 }); b.box('steel', 0x6a6e70, 0.85, 0.05, 0.56, { x: -0.3, y: 0.9, z: 0.36 }); for (let i = 0; i < 4; i++) b.torus('iron', 0x0c0c0c, 0.09, 0.012, { x: 0.46 + (i & 1) * 0.36, y: 0.93, z: 0.22 + (i >> 1) * 0.28, rx: HP, ts: 12, rs: 4 }); b.box('plain', 0x6a4a10, 0.36, 0.004, 0.44, { x: -0.95, y: 0.885, z: 0.36 }); for (const z of [0.25, 0.47]) b.box('steel', 0xc8ccd0, 0.15, 0.1, 0.18, { x: -0.95, y: 0.94, z }); for (let i = 0; i < 8; i++) b.cyl('plastic', 0x141414, 0.022, 0.03, { rx: HP, x: -1.0 + i * 0.28, y: 0.78, z: 0.68, seg: 8 }); b.box('steel', 0x9a9ea2, 2.5, 0.35, 0.8, { y: 2.2, z: 0.4 }); b.box('steel', 0x7a7e82, 0.5, 0.5, 0.5, { y: 2.6, z: 0.3 }); b.box('grille', 0x8a8c8e, 2.3, 0.02, 0.6, { y: 2.03, z: 0.4 }); });
    k.solid(5.05, 0, -12.88, 7.35, 0.9, -12.2); k.solid(4.95, 2.02, -12.88, 7.45, CH, -12.08); k.lamp(6.2, 1.95, -12.4, 0xffe0b0, 0.7, 3);
    into(k, 6.0, 0, -10.6, 0, b => { b.box('steel', 0xc0c4c8, 2.2, 0.04, 0.8, { y: 0.9, b: 0.006 }); b.box('steel', 0x9a9ea2, 2.1, 0.02, 0.7, { y: 0.3 }); for (const s of [-1, 1]) for (const e of [-1, 1]) b.rod('steel', 0x9a9ea2, 0.02, 0.88, { rz: HP, x: s * 1.03, y: 0.45, z: e * 0.34 }); b.box('plastic', 0xe8e4d8, 0.45, 0.018, 0.3, { x: -0.5, y: 0.93 }); }); k.solid(4.9, 0.85, -11.0, 7.1, 0.92, -10.2); k.solid(4.95, 0, -10.95, 7.05, 0.32, -10.25);
    for (const [kd, x, z] of [['plate', 5.1, -10.5], ['plate', 6.4, -10.7], ['pan', 6.0, -10.45], ['pot', 6.85, -10.5], ['mug', 5.75, -10.85]]) k.place(kd, x, 0.922, z, r() * 3); k.place('pot', 6.95, 0.945, -12.4, 0); k.pile('plate', 5.1, -10.8, 4);
    for (let i = 0; i < 3; i++) { const x = 5.38 + i * 0.13; D.lathe('plain', 0xb07838, [[0.045, 0], [0.05, 0.015], [0.045, 0.028, 'plain', 0x4a2412], [0.05, 0.04], [0.046, 0.045, 'plain', 0xc08a44], [0.045, 0.06], [0.02, 0.078], [0, 0.08]], { x, y: 0.94, z: -10.6, seg: 12 }); }
    k.place('fridge', 8.5, 0, -12.5, -HP, { fixed: true }); k.place('freezer', 8.45, 0, -11.3, -HP, { fixed: true }); k.shoplight(6, -11.4, { len: 1.4, power: 3.4, y: 2.62, radius: 6, col: 0xf0f0e0 }); k.decal('oil', 6, 0, -11.7, 'floor', 2, 0.9, 0, 0.6); k.decal('grime', 4.2, 0, -9.8, 'floor', 1.4, 1, 1, 0.5); k.place('extinguisher', 3.2, 0, -9.25, 0);
    into(k, 3.14, 0, -12.2, HP, b => { b.box('steel', 0xb0b4b8, 1.1, 0.3, 0.5, { y: 0.78, z: 0.26 }); b.box('plain', 0x4a4e52, 0.46, 0.004, 0.38, { x: -0.26, y: 0.932, z: 0.27 }); b.box('plain', 0x4a4e52, 0.46, 0.004, 0.38, { x: 0.26, y: 0.932, z: 0.27 }); b.tube('chrome', 0xffffff, [[0, 0.93, 0.05], [0, 1.25, 0.06], [0, 1.28, 0.2], [0, 1.16, 0.26]], 0.014, { seg: 6, n: 10 }); for (const s of [-1, 1]) for (const z of [0.05, 0.47]) b.box('steel', 0x8a8e92, 0.03, 0.64, 0.03, { x: s * 0.5, y: 0.32, z }); }); k.solid(3.12, 0.6, -12.75, 3.65, 0.94, -11.95);   // (the pot sink)

    // ================================================= out front: the porch, the road sign, what people came on
    D.box('galv', 0x6a4a38, 5.6, 0.05, 1.75, { x: 1.9, y: 2.72, z: 4.95, rx: 0.1 }); for (const x of [-0.75, 4.55]) { D.box('wood', 0x6a4a30, 0.13, 2.62, 0.13, { x, y: 1.31, z: 5.65 }); k.solid(x - 0.07, 0, 5.58, x + 0.07, 2.62, 5.72); D.box('wood', 0x6a4a30, 0.08, 0.6, 0.08, { x: x + (x < 0 ? 0.2 : -0.2), y: 2.42, z: 5.65, rz: x < 0 ? -0.8 : 0.8 }); } D.box('wood', 0x5a3c26, 5.6, 0.14, 0.12, { x: 1.9, y: 2.63, z: 5.65 }); for (let x = -0.6; x < 4.6; x += 0.6) D.box('wood', 0x5a3c26, 0.05, 0.09, 1.6, { x, y: 2.68, z: 4.9, rx: 0.1 });
    k.floor(-0.9, 4.1, 4.7, 5.8, 'woodFloor', { y: 0.02, tint: [0.42, 0.34, 0.27] }); D.box('rubber', 0x2a221c, 1, 0.012, 0.6, { x: 1.9, y: 0.03, z: 4.5 }); for (const x of [0.9, 2.9]) { D.lathe('enamel', 0x2a2a2a, [[0.02, 0.1], [0.05, 0.09], [0.13, 0.01], [0.135, 0]], { x, y: 2.32, z: 4.5, seg: 14 }); D.sphere('plain', 0xffe8b8, 0.035, { x, y: 2.33, z: 4.5, ws: 8, hs: 6, glow: 3.4 }); k.lamp(x, 2.25, 4.6, 0xffb868, 1.5, 6); k.halo(x, 2.3, 4.5, 0xffb060, 0.4); }
    S.put('add', 'name', 1.9, 4.0, 4.125, '+z', 4.4, 1.76, 1.35); D.box('plain', 0x120a08, 4.5, 1.5, 0.02, { x: 1.9, y: 4.02, z: 4.11 }); k.lamp(1.9, 4.0, 5.6, 0xff6a30, 4, 9);
    S.put('lit', 'id', 2.75, 1.7, 4.112, '+z', 0.5, 0.125, 1.4); S.put('lit', 'tin1', 0.95, 1.72, 4.112, '+z', 0.52, 0.39, 1.3); S.put('lit', 'post0', 3.5, 1.55, 4.112, '+z', 0.4, 0.53, 1.3);
    D.box('wood', 0x7a5a3a, 1.5, 0.05, 0.36, { x: 3.75, y: 0.45, z: 4.42 }); D.box('wood', 0x7a5a3a, 1.5, 0.3, 0.04, { x: 3.75, y: 0.75, z: 4.2, rx: -0.1 }); for (const x of [3.1, 4.4]) D.box('wood', 0x5a3c26, 0.06, 0.45, 0.34, { x, y: 0.225, z: 4.42 }); k.solid(3.0, 0, 4.2, 4.5, 0.48, 4.6); D.lathe('galv', 0x8a8070, [[0.13, 0], [0.15, 0.02], [0.16, 0.5], [0.14, 0.5], [0.13, 0.46], [0, 0.46]], { x: 0.2, z: 4.5, seg: 14 }); k.solid(0.06, 0, 4.36, 0.34, 0.5, 4.64); D.cyl('stone', 0xb8a888, 0.13, 0.004, { x: 0.2, y: 0.462, z: 4.5, seg: 12 });
    k.place('trashcan', 5.2, 0, 4.5, 0.4, { fixed: true });
    // the sign on its pole by the road
    const px = -9.6, pz = 11.4; for (const s of [-1.1, 1.1]) { D.box('steel', 0x4a4a4c, 0.14, 4.6, 0.14, { x: px, y: 2.3, z: pz + s }); k.solid(px - 0.08, 0, pz + s - 0.08, px + 0.08, 4.6, pz + s + 0.08); }
    D.box('paint', 0x3a1a10, 0.3, 1.62, 3.5, { x: px, y: 4.9, z: pz, b: 0.03 }); D.box('paint', 0x2a2a2c, 0.22, 1.1, 2.6, { x: px, y: 3.35, z: pz }); for (const [f, s] of [['+x', 1], ['-x', -1]]) { S.put('glow', 'road', px + s * 0.153, 4.9, pz, f, 3.36, 1.4, 1.05); S.put('glow', 'board', px + s * 0.113, 3.35, pz, f, 2.46, 0.98, 0.85); k.lamp(px + s * 1.2, 4.4, pz, 0xffd890, 5.5, 11); k.halo(px + s * 0.3, 4.9, pz, 0xffc870, 1.5, [1, 4]); }
    { const n = 22; for (let i = 0; i < n; i++) { const u = i / n, z = pz + (u < 0.5 ? -1.75 + u * 7 : 1.75 - (u - 0.5) * 7), y = u < 0.5 ? 5.76 : 4.05; for (const s of [1, -1]) D.sphere('plain', 0xffc860, 0.035, { x: px + s * 0.15, y, z, ws: 6, hs: 4, glow: i % 3 ? 2.6 : 0.5 }); } }
    // the bikes, the trucks, a tired saloon car
    const BC = [[0x14141a, { apes: 1, stripe: 0xb82a1c }], [0x5a1010, { bags: 1 }], [0x1c2a4a, { stripe: 0xd8d8d8 }], [0x1a1a1c, { bags: 1, stripe: 0x6a6a6a }], [0x4a3a1a, { apes: 1 }]];
    P.bikes.forEach(([x, z, ry], i) => { into(k, x, 0, z, ry, b => motorcycle(b, ...BC[i])); const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), ex = 0.24 * c + 0.9 * s, ez = 0.95 * c; k.solid(x - ex, 0.0, z - ez, x + ex, 0.85, z + ez); });
    const park = (x, z, ry, fn, L = 2.5, W2 = 0.95, cab = [-0.7, 0.85]) => { into(k, x, 0, z, ry, fn); const c = Math.cos(ry), s = Math.sin(ry), bx = (a, b, y1) => { const p = [[a, -W2], [a, W2], [b, -W2], [b, W2]].map(([u, v]) => [x + u * c + v * s, z - u * s + v * c]); k.solid(Math.min(...p.map(q => q[0])), 0, Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), y1, Math.max(...p.map(q => q[1]))); }; bx(-L, L, 1.05); bx(...cab, 1.7); };
    park(8.4, 9.4, HP, b => pickup(b, 0x2c4a5c, { load: 1 })); park(11.3, 9.2, HP, b => pickup(b, 0x7a6a52)); park(13.4, 0.5, HP, b => pickup(b, 0x5a1c16, { chromeWheels: 1 }));
    k.place('sedan', -12.6, 0, 9.3, HP, { fixed: true }); k.place('van', 13.2, 0, -8.6, HP, { fixed: true });
    for (let i = 0; i < 6; i++) { D.box('concrete', 0x8a8680, 1.5, 0.12, 0.16, { x: -4.6 + i * 3.2 + (i > 2 ? 1.6 : 0), y: 0.06, z: 6.75 }); }
    k.place('streetlamp', 7, 0, 12.6, PI, { fixed: true }); k.place('mailbox', 14.8, 0, 12.4, PI, { fixed: true });
    // ================================================= round the back
    k.place('dumpster', 4.6, 0, -14.4, 0, { fixed: true }); for (const [x, z] of [[2.9, -14.2], [3.1, -14.8], [6.3, -14.3]]) k.place('trashbag', x, 0, z, r() * 3, { fixed: true }); for (const [x, z] of [[0.6, -14], [0.65, -14.75]]) k.place('pallet', x, 0, z, 0, { fixed: true }); k.place('propane', -5, 0, -9.8, 0, { fixed: true }); k.place('picnictable', -11, 0, -9.6, 0.3, { fixed: true });
    D.box('paint', 0x2a2a2c, 0.16, 0.2, 0.14, { x: -1.4, y: 2.5, z: -13.16 }); D.box('plain', 0xfff0c8, 0.12, 0.1, 0.02, { x: -1.4, y: 2.48, z: -13.235, rx: 0.4, glow: 3 }); k.lamp(-1.4, 2.4, -13.6, 0xffd090, 3, 8); k.halo(-1.4, 2.48, -13.25, 0xffc880, 0.4); D.box('paint', 0x2a2a2c, 0.14, 0.2, 0.16, { x: -13.16, y: 2.5, z: -0.65 }); D.box('plain', 0xfff0c8, 0.02, 0.1, 0.12, { x: -13.235, y: 2.48, z: -0.65, glow: 3 }); k.lamp(-13.6, 2.4, -0.65, 0xffd090, 2.6, 8);
    D.box('steel', 0xa0a49c, 0.95, 0.85, 0.75, { x: 8, y: 0.45, z: -13.7 }); D.box('grille', 0x6a6c68, 0.85, 0.6, 0.01, { x: 8, y: 0.5, z: -14.08 }); k.solid(7.5, 0, -14.08, 8.5, 0.88, -13.3); for (let i = 0; i < 5; i++) k.decal(i & 1 ? 'oil' : 'mud', R(-14, 8), 0, R(-15.5, -13.5), 'floor', R(0.8, 1.6), 1, R(0, 3), 0.6);
    // a fence round the yard
    for (let x = -15.9; x < 9; x += 0.16) D.box('oldwood', r() < 0.5 ? 0x8a7a68 : 0x76685a, 0.15, 1.8 + R(-0.05, 0.05), 0.02, { x, y: 0.9, z: -15.85 }); k.solid(-16, 0, -15.95, 9, 2.2, -15.8);
    // loose things to throw: empties, ashtrays, plates
    for (const [x, y, z] of [[0.5, P.biker.top, -2.35], [1.35, P.biker.top, -1.8], [8.78, 1.07, -3.7], [8.76, 1.07, -3.1], [4.2, B.top, -6.2], [0.35, B.top, -6.15], [-2.5, P.highTop, 0.35]]) k.place('bottle', x, y, z, r() * 3);
    k.place('plate', WX[1] + 0.05, 0.752, 3.3, 0); k.place('mug', 2.2, B.top, -6.3, 1);
    for (const l of k.lamps) if (l.x > -13 && l.x < 9 && l.z > -13 && l.z < 3.98 && l.y < CH) { const st = l.x < -2 && l.z < -4.5 ? 0.3 : 0.6, lum = Math.max(l.r, l.g, l.b); l.r = l.r * (1 - st) + lum * st; l.g = l.g * (1 - st) + lum * 0.84 * st; l.b = l.b * (1 - st) + lum * 0.66 * st; l.p *= 3.2; l.R *= 1.2; } else if (l.R < 50) { l.p *= 2; l.R *= 1.1; }
    k.lamp(-1.6, 3.3, 7.4, 0xffdcb0, 9, 11); k.lamp(5.4, 3.3, 7.6, 0xffdcb0, 8, 11);
    const fin = k.finish.bind(k); k.finish = () => { const o = fin(); S.build(k); return o; };
  },
};
export default BAR;
