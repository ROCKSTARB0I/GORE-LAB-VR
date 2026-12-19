// The Aldermere's furniture: beds, nightstands, desks, dressers, bathrooms, lounge chairs, the front desk's
// brass bell. Each is drawn into a PB in its own space (standing on y = 0, its front towards +z) and dropped
// into the kit's detail geometry where it goes (into()), so it's baked and lit with the rooms.
import { PB } from '../props.js?v=66';
const PI = Math.PI, HP = PI / 2, TAU = PI * 2;

export function into(k, x, y, z, ry, fn) {
  const b = new PB(); fn(b); const c = Math.cos(ry), s = Math.sin(ry), D = k.det;
  for (let i = 0; i < b.P.length; i += 3) { const px = b.P[i], pz = b.P[i + 2], nx = b.N[i], nz = b.N[i + 2]; D.P.push(x + px * c + pz * s, y + b.P[i + 1], z - px * s + pz * c); D.N.push(nx * c + nz * s, b.N[i + 1], -nx * s + nz * c); }
  for (const K of ['U', 'C', 'G']) for (const v of b[K]) D[K].push(v);
}

// ---- beds. w: across, L: head to foot (the headboard at z = 0, the foot towards +z); o.style: padded, slats, wing, brass, low, round
export function bed(b, w, L, o = {}) {
  const quilt = o.quilt ?? 0xe8e2d4, sheet = o.sheet ?? 0xf4f2ec, frame = o.frame ?? 0x4a3020, st = o.style ?? 'padded', made = o.made !== false, r = o.r ?? Math.random;
  // base and mattress
  b.box('fabric', o.base ?? 0x3a3430, w - 0.04, 0.3, L - 0.06, { x: 0, y: 0.17, z: L / 2 + 0.03, b: 0.02 });
  b.box('quilt', sheet, w - 0.02, 0.24, L - 0.08, { x: 0, y: 0.43, z: L / 2 + 0.04, b: 0.04 });
  if (made) {
    b.box('quilt', quilt, w + 0.06, 0.08, L * 0.72, { x: 0, y: 0.58, z: L * 0.62, b: 0.035 });
    for (const s of [-1, 1]) b.box('quilt', quilt, 0.03, 0.34, L * 0.72, { x: s * (w / 2 + 0.035), y: 0.42, z: L * 0.62, b: 0.012 });
    b.box('quilt', quilt, w + 0.06, 0.34, 0.03, { x: 0, y: 0.42, z: L * 0.98 + 0.005, b: 0.012 });
    b.box('fabric', o.runner ?? 0x6a2430, w + 0.08, 0.085, 0.42, { x: 0, y: 0.6, z: L * 0.78, b: 0.02 });   // the runner across the foot
    b.box('quilt', sheet, w - 0.02, 0.06, 0.32, { x: 0, y: 0.58, z: L * 0.28, b: 0.03 });   // turned-down sheet
  } else {
    // slept in: the duvet thrown back in a heap, a dent where someone was
    b.loft('quilt', quilt, [[0, 0.6, L * 0.5, w * 0.5, 0.08], [0.05, 0.66, L * 0.66, w * 0.54, 0.14], [-0.04, 0.62, L * 0.86, w * 0.5, 0.1], [0, 0.58, L * 0.98, w * 0.46, 0.05]], { axis: 'z', seg: 10 });
    b.box('quilt', sheet, w * 0.5, 0.04, 0.6, { x: -w * 0.18, y: 0.56, z: L * 0.35, ry: 0.15, b: 0.02 });
  }
  // pillows
  const n = w > 1.5 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : (i - 0.5) * w * 0.48, tilt = made ? -0.35 : (r() - 0.5) * 0.6;
    b.sphere('quilt', sheet, 0.5, { sx: Math.min(0.68, w / n - 0.12) / 1, sy: 0.12, sz: 0.36, x, y: made ? 0.68 : 0.6, z: made ? 0.18 : 0.25 + r() * 0.1, rx: tilt, ws: 12, hs: 8 });
    if (made && o.cushions !== false) b.sphere('plush', o.cushion ?? 0x8a3a3a, 0.5, { sx: 0.4, sy: 0.08, sz: 0.3, x: x * 0.9, y: 0.68, z: 0.36, rx: -0.5, ws: 10, hs: 6 });
  }
  // headboard
  if (st === 'padded') { b.box('plush', o.head ?? 0x6a5a4a, w + 0.12, 1.05, 0.1, { x: 0, y: 0.72, z: -0.02, b: 0.03 }); for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) b.sphere('plain', 0x2a2420, 0.008, { x: -w / 2 + (i + 0.5) * w / 6, y: 0.48 + j * 0.24, z: 0.035, ws: 5, hs: 3 }); }
  else if (st === 'slats') { b.box('wood', frame, w + 0.3, 1.1, 0.04, { x: 0, y: 0.6, z: -0.03 }); for (let i = 0; i < 9; i++) b.box('wood2', frame, (w + 0.3) / 9 - 0.015, 1.06, 0.03, { x: -(w + 0.3) / 2 + (i + 0.5) * (w + 0.3) / 9, y: 0.6, z: 0.0 }); }
  else if (st === 'wing') { b.box('plush', o.head ?? 0x2a3a5a, w + 0.1, 1.4, 0.14, { x: 0, y: 0.82, z: -0.04, b: 0.05 }); for (const s of [-1, 1]) b.box('plush', o.head ?? 0x2a3a5a, 0.12, 1.4, 0.4, { x: s * (w / 2 + 0.11), y: 0.82, z: 0.1, b: 0.05 }); }
  else if (st === 'brass') { for (const s of [-1, 1]) b.cyl('chrome', 0xc8a050, 0.025, 1.25, { x: s * (w / 2 + 0.02), y: 0, z: 0.0 }); b.rod('chrome', 0xc8a050, 0.02, w + 0.05, { x: 0, y: 1.2, z: 0 }); for (let i = 1; i < 6; i++) b.cyl('chrome', 0xc8a050, 0.01, 0.55, { x: -w / 2 + i * w / 6, y: 0.6, z: 0 }); b.rod('chrome', 0xc8a050, 0.015, w + 0.05, { x: 0, y: 0.62, z: 0 }); }
  else if (st === 'low') { b.box('wood', frame, w + 0.5, 0.12, L + 0.3, { x: 0, y: 0.06, z: L / 2 }); b.box('wood', frame, w + 0.6, 0.5, 0.06, { x: 0, y: 0.55, z: -0.02 }); }
  else if (st === 'round') { b.lathe('plush', o.head ?? 0xa02838, [[0, 0], [w * 0.72, 0], [w * 0.74, 0.7], [0, 0.7]], { seg: 24, x: 0, y: 0, z: L / 2 - 0.2, sx: 1, sz: 0.9 }); }
  if (st !== 'round' && st !== 'low') { b.box('wood', frame, w + 0.04, 0.12, 0.05, { x: 0, y: 0.08, z: L + 0.02 }); for (const s of [-1, 1]) b.box('wood', frame, 0.05, 0.12, L, { x: s * (w / 2 + 0.01), y: 0.08, z: L / 2 }); }
}
// a nightstand with a drawer, a lamp on it (glow: whether it's on), a phone or a clock
export function nightstand(b, o = {}) {
  const wd = o.wood ?? 0x5a3a24;
  b.box('wood', wd, 0.5, 0.55, 0.42, { x: 0, y: 0.275, z: 0, b: 0.01 });
  b.box('wood2', wd, 0.44, 0.15, 0.01, { x: 0, y: 0.43, z: 0.215 }); b.cyl('chrome', 0xc0a060, 0.01, 0.02, { x: 0, y: 0.43, z: 0.225, rx: HP });
  if (o.lamp !== false) lamp(b, { x: o.lx ?? -0.08, y: 0.55, z: -0.04, on: o.on, shade: o.shade, base: o.lampBase });
  if (o.phone) { b.box('plastic', 0x1c1c1c, 0.16, 0.05, 0.2, { x: 0.13, y: 0.575, z: 0.06, ry: -0.3 }); b.box('plastic', 0x2a2a2a, 0.05, 0.04, 0.2, { x: 0.13, y: 0.62, z: 0.06, ry: -0.3 }); }
  if (o.clock) { b.box('plastic', 0x101010, 0.14, 0.06, 0.06, { x: 0.14, y: 0.58, z: 0.05, ry: -0.4 }); b.box('plain', 0xff3a1a, 0.1, 0.025, 0.004, { x: 0.135, y: 0.585, z: 0.081, ry: -0.4, glow: 1.6 }); }
}
// a table lamp: turned base, drum shade (glows when on)
export function lamp(b, o = {}) {
  const x = o.x ?? 0, y = o.y ?? 0, z = o.z ?? 0, on = o.on !== false, sh = o.shade ?? 0xf2e6cc;
  b.lathe('enamel', o.base ?? 0x8a7a5a, [[0, 0], [0.07, 0], [0.075, 0.02], [0.05, 0.06], [0.08, 0.18], [0.05, 0.3], [0.015, 0.33], [0.012, 0.42], [0, 0.42]], { seg: 12, x, y, z });
  b.lathe('fabric', sh, [[0.12, 0], [0.09, 0.2]], { seg: 16, x, y: y + 0.32, z, open: true, glow: on ? 1.9 : 0 });
  b.lathe('fabric', sh, [[0.0, 0.2], [0.09, 0.2]], { seg: 16, x, y: y + 0.32, z, glow: on ? 1.2 : 0 });
}
// a writing desk with a chair-gap, a lamp, a pad and a pen; drawers on the right
export function desk(b, w = 1.2, o = {}) {
  const wd = o.wood ?? 0x5a3a24;
  b.box('wood', wd, w, 0.04, 0.55, { x: 0, y: 0.75, z: 0 });
  for (const s of [-1, 1]) b.box('wood', wd, 0.04, 0.73, 0.52, { x: s * (w / 2 - 0.03), y: 0.365, z: 0 });
  b.box('wood', wd, 0.42, 0.5, 0.5, { x: w / 2 - 0.24, y: 0.48, z: 0 }); for (let i = 0; i < 3; i++) { b.box('wood2', wd, 0.38, 0.14, 0.01, { x: w / 2 - 0.24, y: 0.34 + i * 0.16, z: 0.252 }); b.box('chrome', 0xc0a060, 0.08, 0.01, 0.015, { x: w / 2 - 0.24, y: 0.36 + i * 0.16, z: 0.262 }); }
  b.box('paper', 0xf4f0e6, 0.2, 0.006, 0.28, { x: -0.1, y: 0.773, z: 0.06, ry: 0.1 }); b.rod('plastic', 0x1a1a40, 0.004, 0.14, { x: 0.02, y: 0.78, z: 0.06, ry: 0.6 });
  if (o.lamp !== false) lamp(b, { x: -w / 2 + 0.16, y: 0.77, z: -0.12, on: o.on });
  if (o.laptop) { b.box('plastic', 0x2a2c30, 0.33, 0.012, 0.23, { x: 0.05, y: 0.78, z: 0.02 }); b.box('plastic', 0x2a2c30, 0.33, 0.22, 0.01, { x: 0.05, y: 0.89, z: -0.09, rx: -0.2 }); b.box('plain', o.screen ?? 0x6a9ad0, 0.3, 0.19, 0.002, { x: 0.05, y: 0.89, z: -0.083, rx: -0.2, glow: 1.4 }); }
}
// a low dresser with the TV on it and the minibar fridge in its end
export function dresser(b, w = 1.6, o = {}) {
  const wd = o.wood ?? 0x5a3a24;
  b.box('wood', wd, w, 0.72, 0.5, { x: 0, y: 0.38, z: 0, b: 0.01 }); b.box('wood', wd, w + 0.04, 0.03, 0.54, { x: 0, y: 0.755, z: 0 });
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { b.box('wood2', wd, w * 0.32, 0.26, 0.01, { x: -w * 0.18 + i * w * 0.34 - w * 0.13, y: 0.24 + j * 0.3, z: 0.252 }); b.box('chrome', 0xc0a060, 0.1, 0.012, 0.016, { x: -w * 0.18 + i * w * 0.34 - w * 0.13, y: 0.32 + j * 0.3, z: 0.262 }); }
  // the minibar: a little fridge behind a door, its light on
  b.box('wood2', wd, w * 0.3, 0.56, 0.01, { x: w * 0.33, y: 0.36, z: 0.252 }); b.box('chrome', 0xc0a060, 0.012, 0.1, 0.016, { x: w * 0.2, y: 0.4, z: 0.262 });
  b.box('l_window', 0xe8f0ff, w * 0.24, 0.05, 0.005, { x: w * 0.33, y: 0.66, z: 0.258, glow: 0.4 });
  if (o.tv !== false) tv(b, { x: 0, y: 0.77, z: -0.08, size: o.size ?? 1.0, on: o.on, screen: o.screen });
  if (o.kettle) { b.lathe('chrome', 0xd8d8d8, [[0, 0], [0.08, 0], [0.085, 0.12], [0.06, 0.2], [0, 0.2]], { x: w / 2 - 0.15, y: 0.77, z: 0.05, seg: 12 }); for (let i = 0; i < 2; i++) b.lathe('enamel', 0xffffff, [[0, 0], [0.04, 0], [0.045, 0.09], [0.04, 0.09], [0.035, 0.01], [0, 0.01]], { x: w / 2 - 0.35 - i * 0.12, y: 0.77, z: 0.1, seg: 10 }); b.box('wood2', 0x3a2416, 0.24, 0.04, 0.16, { x: w / 2 - 0.4, y: 0.79, z: -0.1 }); }
}
// a flat screen on a stand (or on the wall: o.wall), the picture glowing if it's on
export function tv(b, o = {}) {
  const x = o.x ?? 0, y = o.y ?? 0, z = o.z ?? 0, s = o.size ?? 1, W = 0.98 * s, H = 0.57 * s;
  if (!o.wall) { b.box('plastic', 0x141414, 0.3, 0.015, 0.2, { x, y: y + 0.008, z }); b.box('plastic', 0x141414, 0.06, 0.12, 0.03, { x, y: y + 0.07, z: z - 0.02 }); }
  const cy = o.wall ? y : y + 0.12 + H / 2;
  b.box('plastic', 0x0c0c0e, W, H, 0.04, { x, y: cy, z: z - 0.01, b: 0.006 });
  b.box('glass', o.on ? (o.screen ?? 0x4a7ab8) : 0x0a0c10, W - 0.03, H - 0.03, 0.004, { x, y: cy, z: z + 0.011, glow: o.on ? 1.1 : 0 });
}
// an armchair (o.club: a deep leather club chair; o.wing)
export function armchair(b, o = {}) {
  const c = o.col ?? 0x7a6a50, sk = o.leather ? 'vinyl' : 'plush';
  b.box(sk, c, 0.78, 0.22, 0.75, { x: 0, y: 0.3, z: 0, b: 0.05 });
  b.box(sk, c, 0.66, 0.14, 0.6, { x: 0, y: 0.46, z: 0.05, b: 0.05 });
  b.box(sk, c, 0.78, o.wing ? 0.85 : 0.55, 0.16, { x: 0, y: o.wing ? 0.78 : 0.62, z: -0.3, b: 0.05 });
  for (const s of [-1, 1]) b.box(sk, c, 0.12, o.club ? 0.32 : 0.26, 0.72, { x: s * 0.36, y: o.club ? 0.58 : 0.54, z: 0.0, b: 0.05 });
  if (o.wing) for (const s of [-1, 1]) b.box(sk, c, 0.1, 0.4, 0.25, { x: s * 0.36, y: 0.98, z: -0.2, b: 0.04 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('wood', o.legs ?? 0x2a1a10, 0.022, 0.19, { x: sx * 0.33, y: 0, z: sz * 0.3, r2: 0.016 });
}
// a sofa, w wide
export function sofa(b, w = 2, o = {}) {
  const c = o.col ?? 0x6a5a48, sk = o.leather ? 'vinyl' : 'plush';
  b.box(sk, c, w, 0.24, 0.85, { x: 0, y: 0.3, z: 0, b: 0.05 });
  const n = Math.max(2, Math.round(w / 0.7)); for (let i = 0; i < n; i++) b.box(sk, c, (w - 0.3) / n - 0.01, 0.13, 0.66, { x: -(w - 0.3) / 2 + (i + 0.5) * (w - 0.3) / n, y: 0.47, z: 0.06, b: 0.05 });
  b.box(sk, c, w, 0.5, 0.2, { x: 0, y: 0.65, z: -0.33, b: 0.06 });
  for (const s of [-1, 1]) b.box(sk, c, 0.15, 0.3, 0.84, { x: s * (w / 2 - 0.075), y: 0.57, z: 0, b: 0.06 });
  for (let i = 0; i < (o.cushions ?? 2); i++) b.box('plush', o.cushion ?? 0xc8a060, 0.4, 0.4, 0.12, { x: (i - 0.5) * (w - 0.8), y: 0.66, z: -0.18, rx: -0.25, rz: (i - 0.5) * 0.2, b: 0.05 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('wood', 0x2a1a10, 0.02, 0.18, { x: sx * (w / 2 - 0.08), y: 0, z: sz * 0.36 });
}
// a low coffee table (glass top on brass, or wood)
export function coffeeTable(b, w = 1.1, d = 0.6, o = {}) {
  if (o.glass) { b.box('glass', 0xa8c0c0, w, 0.015, d, { x: 0, y: 0.42, z: 0 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('chrome', 0xc8a050, 0.015, 0.41, { x: sx * (w / 2 - 0.05), y: 0, z: sz * (d / 2 - 0.05) }); b.box('chrome', 0xc8a050, w - 0.1, 0.015, d - 0.1, { x: 0, y: 0.12, z: 0 }); }
  else { b.box('wood', o.wood ?? 0x4a2e1a, w, 0.05, d, { x: 0, y: 0.42, z: 0, b: 0.01 }); b.box('wood', o.wood ?? 0x4a2e1a, w - 0.1, 0.36, d - 0.1, { x: 0, y: 0.2, z: 0 }); }
}
// a round dining or café table with a pedestal
export function roundTable(b, r = 0.45, o = {}) {
  b.cyl(o.cloth ? 'fabric' : 'wood', o.top ?? 0x5a3a24, r, 0.04, { x: 0, y: 0.72, z: 0, seg: 20 });
  if (o.cloth) b.cyl('fabric', o.top ?? 0xf2efe6, r + 0.03, 0.5, { x: 0, y: 0.26, z: 0, seg: 20, r2: r + 0.14, open: true });
  else { b.lathe('iron', 0x1a1a1a, [[0, 0], [0.25, 0], [0.24, 0.03], [0.05, 0.05], [0.04, 0.7], [0, 0.72]], { seg: 12, x: 0, y: 0, z: 0 }); }
}
// a dining chair (upholstered seat)
export function chair(b, o = {}) {
  const wd = o.wood ?? 0x3a2414;
  b.box('plush', o.col ?? 0x8a2a2a, 0.44, 0.07, 0.44, { x: 0, y: 0.47, z: 0, b: 0.02 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood', wd, 0.035, 0.45, 0.035, { x: sx * 0.19, y: 0.22, z: sz * 0.19 });
  for (const sx of [-1, 1]) b.box('wood', wd, 0.035, 0.5, 0.035, { x: sx * 0.19, y: 0.75, z: -0.2, rx: -0.08 });
  b.box(o.back ?? 'wood', o.back ? o.col ?? 0x8a2a2a : wd, 0.38, 0.3, 0.03, { x: 0, y: 0.82, z: -0.21, rx: -0.08, b: 0.01 });
}
// a wardrobe: open front (hangers, a robe, the safe, the iron)
export function wardrobe(b, w = 1.0, o = {}) {
  const wd = o.wood ?? 0x5a3a24;
  b.box('wood', wd, w, 2.2, 0.03, { x: 0, y: 1.1, z: -0.27 }); for (const s of [-1, 1]) b.box('wood', wd, 0.03, 2.2, 0.58, { x: s * (w / 2 - 0.015), y: 1.1, z: 0 });
  b.box('wood', wd, w, 0.03, 0.58, { x: 0, y: 2.2, z: 0 }); b.box('wood', wd, w, 0.03, 0.58, { x: 0, y: 1.75, z: 0 }); b.rod('chrome', 0xc8c8c8, 0.012, w - 0.06, { x: 0, y: 1.65, z: 0 });
  for (let i = 0; i < 5; i++) { const x = -w / 2 + 0.15 + i * (w - 0.3) / 4; b.tube('chrome', 0x9a9a9a, [[x - 0.2, 1.52, 0], [x, 1.6, 0], [x + 0.2, 1.52, 0]], 0.004, { seg: 3 }); }
  if (o.robe !== false) { b.loft('fabric', 0xf4f2ee, [[-w / 4, 1.55, 0, 0.22, 0.08], [-w / 4, 1.2, 0.0, 0.24, 0.1], [-w / 4, 0.55, 0.02, 0.27, 0.11]], { axis: 'y', seg: 10 }); }
  b.box('steel', 0x2a2c30, 0.4, 0.25, 0.35, { x: w / 4, y: 1.9, z: 0, b: 0.01 }); b.box('plain', 0x40ff80, 0.06, 0.02, 0.003, { x: w / 4 + 0.1, y: 1.95, z: 0.177, glow: 1.2 });   // the room safe
  b.box('wood2', 0xc8a878, 0.11, 0.06, 0.42, { x: w / 4, y: 0.06, z: 0.04 });   // luggage rack
  if (o.doors) for (const s of [-1, 1]) b.box('wood2', wd, w / 2 - 0.01, 2.16, 0.025, { x: s * w / 4, y: 1.1, z: 0.29 });
}
// a folding luggage rack, a suitcase on it (open or shut)
export function luggage(b, o = {}) {
  for (const sx of [-1, 1]) b.tube('wood', 0x8a6a40, [[sx * 0.28, 0, -0.2], [sx * 0.28, 0.5, 0.2]], 0.012, { seg: 5 }), b.tube('wood', 0x8a6a40, [[sx * 0.28, 0, 0.2], [sx * 0.28, 0.5, -0.2]], 0.012, { seg: 5 });
  for (const sz of [-0.15, 0, 0.15]) b.box('fabric', 0x3a2a1a, 0.6, 0.006, 0.05, { x: 0, y: 0.5, z: sz });
  if (o.bag === false) return;
  const c = o.col ?? 0x1a2a3a;
  if (o.open) { b.box('vinyl', c, 0.68, 0.12, 0.44, { x: 0, y: 0.57, z: 0, b: 0.02 }); b.box('vinyl', c, 0.68, 0.44, 0.06, { x: 0, y: 0.82, z: -0.24, rx: -0.2, b: 0.02 }); for (let i = 0; i < 4; i++) b.box('fabric', [0xf0f0e8, 0x3a4a6a, 0x8a2a2a, 0x2a2a2a][i], 0.24, 0.05, 0.18, { x: -0.16 + (i % 2) * 0.3, y: 0.64, z: -0.08 + (i >> 1) * 0.18, ry: (i - 1.5) * 0.15, b: 0.02 }); }
  else { b.box('vinyl', c, 0.7, 0.26, 0.46, { x: 0, y: 0.64, z: 0, b: 0.025 }); b.box('plastic', 0x101010, 0.18, 0.03, 0.03, { x: 0, y: 0.78, z: 0, b: 0.01 }); }
}
// a suitcase standing on the floor, its handle up
export function suitcase(b, o = {}) {
  const c = o.col ?? 0x2a2a30; b.box('plastic', c, 0.42, 0.62, 0.25, { x: 0, y: 0.34, z: 0, b: 0.03 }); for (const s of [-1, 1]) b.rod('chrome', 0x9a9a9a, 0.008, 0.35, { x: s * 0.06, y: 0.82, z: -0.1, rz: HP }); b.box('plastic', 0x101010, 0.15, 0.02, 0.025, { x: 0, y: 1.0, z: -0.1 });
  for (const s of [-1, 1]) b.cyl('rubber', 0x101010, 0.025, 0.02, { x: s * 0.16, y: 0.025, z: -0.08, rz: HP, c: true });
}
// ---- the bathroom
export function tub(b, L = 1.6, o = {}) {   // along x, against a wall behind it (z = 0 back)
  const W = 0.75, c = o.col ?? 0xf6f4ee;
  b.box('enamel', c, L, 0.55, W, { x: 0, y: 0.275, z: W / 2, b: 0.03 });
  b.box('enamel', 0xd8dad8, L - 0.14, 0.02, W - 0.14, { x: 0, y: 0.545, z: W / 2 });   // the water-dark inside
  b.box('enamel', 0xc8ccd0, L - 0.2, 0.01, W - 0.2, { x: 0, y: 0.25, z: W / 2 });
  b.cyl('chrome', 0xd8d8d8, 0.02, 0.18, { x: -L / 2 + 0.12, y: 0.6, z: 0.05 }); b.rod('chrome', 0xd8d8d8, 0.015, 0.14, { x: -L / 2 + 0.12, y: 0.78, z: 0.12, ry: HP });
  if (o.shower !== false) { b.cyl('chrome', 0xd8d8d8, 0.012, 1.2, { x: -L / 2 + 0.12, y: 0.8, z: 0.03 }); b.cyl('chrome', 0xd8d8d8, 0.09, 0.02, { x: -L / 2 + 0.12, y: 2.0, z: 0.15 }); b.rod('chrome', 0xd8d8d8, 0.012, 0.15, { x: -L / 2 + 0.12, y: 2.02, z: 0.08, ry: HP });
    b.rod('chrome', 0xd8d8d8, 0.012, L, { x: 0, y: 2.05, z: W + 0.02 });
    b.box('fabric', o.curtain ?? 0xe8e8e0, L * (o.drawn ? 0.9 : 0.25), 1.5, 0.02, { x: o.drawn ? 0 : L / 2 - L * 0.13, y: 1.28, z: W + 0.02 }); }
  b.box('fabric', 0xf8f8f4, 0.5, 0.01, 0.3, { x: L * 0.15, y: 0.01, z: W + 0.25 });   // the bath mat
}
export function toilet(b, o = {}) {
  const c = o.col ?? 0xf6f4ee;
  b.lathe('enamel', c, [[0, 0], [0.12, 0], [0.11, 0.2], [0.17, 0.32], [0.19, 0.4], [0, 0.4]], { seg: 14, x: 0, y: 0, z: 0.12, sz: 1.3 });
  b.box('enamel', c, 0.4, 0.36, 0.18, { x: 0, y: 0.58, z: -0.12, b: 0.03 }); b.box('enamel', c, 0.42, 0.03, 0.2, { x: 0, y: 0.775, z: -0.12 });
  b.lathe('plastic', 0xf8f8f4, [[0, 0], [0.19, 0], [0.19, 0.02], [0, 0.02]], { seg: 14, x: 0, y: 0.4, z: 0.14, sz: 1.25 });
  b.box('chrome', 0xd8d8d8, 0.06, 0.015, 0.015, { x: 0.15, y: 0.72, z: -0.02 });
  b.cyl('plastic', 0xffffff, 0.06, 0.11, { x: 0.32, y: 0.6, z: 0.05, rz: HP, c: true });   // the roll
}
export function vanity(b, w = 1.0, o = {}) {
  b.box(o.stone ?? 'stone', o.top ?? 0xe8e2d8, w, 0.04, 0.55, { x: 0, y: 0.84, z: 0.0 });
  b.box('wood', o.wood ?? 0x4a3020, w - 0.04, 0.8, 0.5, { x: 0, y: 0.41, z: -0.01 });
  const n = w > 1.3 ? 2 : 1;
  for (let i = 0; i < n; i++) { const x = n === 1 ? 0 : (i - 0.5) * w * 0.5; b.lathe('enamel', 0xf8f8f4, [[0, 0], [0.18, 0], [0.2, 0.12], [0, 0.12]], { x, y: 0.75, z: 0.03, seg: 14, sz: 0.75 }); b.cyl('chrome', 0xd8d8d8, 0.015, 0.2, { x, y: 0.86, z: -0.17 }); b.rod('chrome', 0xd8d8d8, 0.012, 0.12, { x, y: 1.04, z: -0.12, ry: HP }); }
  // the mirror, its light over it
  b.box('glass', 0x9ab0b8, w - 0.06, 0.85, 0.01, { x: 0, y: 1.42, z: -0.27, glow: 0.35 });
  b.box('chrome', 0xd8d8d8, w - 0.02, 0.03, 0.03, { x: 0, y: 1.86, z: -0.25 }); b.box('plain', 0xfff4e0, w - 0.1, 0.04, 0.02, { x: 0, y: 1.92, z: -0.25, glow: 2.4 });
  // towels, the little bottles
  b.box('fabric', 0xf8f6f0, 0.3, 0.08, 0.25, { x: w / 2 - 0.2, y: 0.9, z: 0.05, b: 0.02 }); b.box('fabric', 0xf8f6f0, 0.3, 0.06, 0.25, { x: w / 2 - 0.2, y: 0.97, z: 0.05, b: 0.02 });
  for (let i = 0; i < 3; i++) b.cyl('plastic', [0xe8d8b8, 0xc8e0d8, 0xf0e0e8][i], 0.018, 0.1, { x: -w / 2 + 0.12 + i * 0.05, y: 0.86, z: -0.1 });
}
export function towelRail(b, o = {}) { b.rod('chrome', 0xd8d8d8, 0.012, 0.6, { x: 0, y: 1.2, z: 0.07 }); for (const s of [-1, 1]) b.box('chrome', 0xd8d8d8, 0.02, 0.04, 0.08, { x: s * 0.3, y: 1.2, z: 0.03 }); b.box('fabric', 0xf8f6f0, 0.45, 0.6, 0.04, { x: 0, y: 0.92, z: 0.08, b: 0.02 }); }
// a big glass-walled shower (penthouse, spa)
export function walkInShower(b, w = 1.2, d = 1.0) {
  b.box('stone', 0x8a8a88, w, 0.04, d, { x: 0, y: 0.02, z: d / 2 }); b.box('glass', 0xb8d0d4, 0.01, 2.0, d, { x: w / 2, y: 1.04, z: d / 2 }); b.box('glass', 0xb8d0d4, w * 0.5, 2.0, 0.01, { x: w * 0.25, y: 1.04, z: d });
  b.cyl('chrome', 0xd8d8d8, 0.15, 0.015, { x: 0, y: 2.15, z: d / 2 }); b.cyl('chrome', 0xd8d8d8, 0.012, 0.3, { x: 0, y: 2.16, z: d / 2 });
}
// ---- curtains on a rod, gathered either side of a window w wide (o.shut: drawn)
export function curtains(b, w, h, o = {}) {
  const c = o.col ?? 0x8a6a4a, sh = o.shut ? 0.5 : 0.18;
  b.rod('chrome', 0xb0a080, 0.014, w + 0.4, { x: 0, y: h, z: 0 });
  for (const s of [-1, 1]) {
    const pw = (w + 0.4) * sh, cx = s * ((w + 0.4) / 2 - pw / 2);
    const n = Math.max(3, Math.round(pw / 0.09));
    for (let i = 0; i < n; i++) b.cyl('fabric', c, 0.05, h - 0.02, { x: cx - pw / 2 + (i + 0.5) * pw / n, y: 0.02, z: 0.03 + (i % 2) * 0.03, sz: 0.6, seg: 7 });
  }
  if (o.sheer !== false && !o.shut) b.box('fabric', 0xf4f2ea, w * 0.7, h - 0.05, 0.005, { x: 0, y: h / 2, z: 0.1, glow: 0 });
}
// a potted plant (fern, palm or tall leaf)
export function plant(b, o = {}) {
  const h = o.h ?? 1.2, r = o.r ?? Math.random;
  b.lathe(o.pot === 'brass' ? 'chrome' : 'enamel', o.potCol ?? 0xe8e0d0, [[0, 0], [0.15, 0], [0.2, 0.35], [0.21, 0.38], [0, 0.38]], { seg: 14 });
  b.cyl('concrete', 0x2a1e14, 0.19, 0.01, { y: 0.36 });
  for (let i = 0; i < (o.n ?? 9); i++) {
    const a = i / (o.n ?? 9) * TAU + r(), L = h * (0.55 + r() * 0.45), lean = 0.35 + r() * 0.5;
    const pts = [[0, 0.37, 0], [Math.cos(a) * L * 0.15, 0.37 + L * 0.6, Math.sin(a) * L * 0.15], [Math.cos(a) * L * lean, 0.37 + L * (0.95 - lean * 0.4), Math.sin(a) * L * lean]];
    b.tube('fabric', 0x3a5a2a, pts, 0.008, { seg: 3 });
    b.loft('fabric', [0x3a6a30, 0x4a7a38, 0x2e5a28][i % 3], [[pts[1][0], pts[1][1], pts[1][2], 0.01, 0.004], [(pts[1][0] + pts[2][0]) / 2, (pts[1][1] + pts[2][1]) / 2 + 0.05, (pts[1][2] + pts[2][2]) / 2, 0.09, 0.006], [pts[2][0], pts[2][1], pts[2][2], 0.01, 0.004]], { axis: 'y', seg: 6 });
  }
}
// a wall sconce (o.on glows): a backplate, an arm, a little shade
export function sconce(b, o = {}) {
  const c = o.metal ?? 0xc8a050;
  b.box('chrome', c, 0.08, 0.16, 0.02, { x: 0, y: 0, z: 0.01 }); b.tube('chrome', c, [[0, 0, 0.02], [0, 0.04, 0.1], [0, 0.08, 0.14]], 0.006, { seg: 5 });
  b.lathe('fabric', o.shade ?? 0xf4e6c8, [[0.07, 0], [0.05, 0.11]], { seg: 12, y: 0.06, z: 0.14, open: true, glow: o.on === false ? 0 : 2.2 });
}
// a glass globe on a stem (modern pendants, the deco floor's)
export function globe(b, o = {}) { b.rod('steel', o.metal ?? 0x2a2a2a, 0.005, o.drop ?? 0.4, { y: -(o.drop ?? 0.4) / 2, rz: HP }); b.sphere('plain', o.col ?? 0xfff0d8, o.r ?? 0.12, { y: -(o.drop ?? 0.4) - (o.r ?? 0.12) * 0.8, glow: 2.6, ws: 14, hs: 10 }); }
// a chandelier: tiers of crystal and candle bulbs (s: size)
export function chandelier(b, s = 1, o = {}) {
  b.rod('chrome', 0xc8a050, 0.01, 0.6 * s, { y: -0.3 * s, rz: HP });
  b.lathe('chrome', 0xc8a050, [[0, 0], [0.12 * s, 0.05 * s], [0.06 * s, 0.2 * s], [0, 0.22 * s]], { y: -0.85 * s, seg: 12 });
  for (const [R, y, n] of [[0.55, -0.7, 10], [0.36, -0.52, 8]]) for (let i = 0; i < n; i++) {
    const a = i / n * TAU, x = Math.cos(a) * R * s, z = Math.sin(a) * R * s;
    b.tube('chrome', 0xc8a050, [[0, (y - 0.1) * s, 0], [x * 0.6, (y - 0.12) * s, z * 0.6], [x, y * s, z]], 0.008 * s, { seg: 4 });
    b.cyl('plain', 0xfff8e8, 0.012 * s, 0.07 * s, { x, y: y * s, z }); b.sphere('plain', 0xfff0c8, 0.02 * s, { x, y: (y + 0.1) * s, z, glow: 3, ws: 6, hs: 4 });
    for (let q = 0; q < 2; q++) b.sphere('glass', 0xe8f0ff, 0.016 * s, { x: x * (0.9 - q * 0.15), y: (y - 0.08 - q * 0.08) * s, z: z * (0.9 - q * 0.15), sy: 1.8, glow: 0.9, ws: 5, hs: 4 });
  }
}
// a framed print's frame (the picture itself goes on the sign sheet)
export function frame(b, w, h, o = {}) { const c = o.col ?? 0x2a1e14, t = 0.035; b.box(o.gilt ? 'chrome' : 'wood', c, w + 2 * t, t, 0.03, { y: h / 2 + t / 2 }); b.box(o.gilt ? 'chrome' : 'wood', c, w + 2 * t, t, 0.03, { y: -h / 2 - t / 2 }); for (const s of [-1, 1]) b.box(o.gilt ? 'chrome' : 'wood', c, t, h, 0.03, { x: s * (w / 2 + t / 2) }); }
// a housekeeping cart: linen shelves, a bag, bottles, a mop bucket
export function maidCart(b, o = {}) {
  b.box('plastic', 0x2a2a2c, 1.1, 0.03, 0.5, { y: 0.12 }); b.box('plastic', 0x2a2a2c, 1.1, 0.03, 0.5, { y: 0.6 }); b.box('plastic', 0x2a2a2c, 1.1, 0.03, 0.5, { y: 1.05 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('steel', 0xa0a0a0, 0.012, 1.05, { x: sx * 0.53, y: 0.07, z: sz * 0.23 });
  for (let i = 0; i < 5; i++) b.box('fabric', 0xf8f8f4, 0.32, 0.06, 0.35, { x: -0.3 + (i % 3) * 0.3, y: 0.66 + Math.floor(i / 3) * 0.07, z: 0, b: 0.02 });
  for (let i = 0; i < 6; i++) b.box('fabric', 0xf0f0ea, 0.25, 0.04, 0.3, { x: -0.35 + (i % 3) * 0.3, y: 0.16 + Math.floor(i / 3) * 0.05, z: 0, b: 0.015 });
  for (let i = 0; i < 6; i++) b.cyl('plastic', [0x3a8ac8, 0xe8e030, 0x40a050][i % 3], 0.03, 0.2, { x: -0.4 + i * 0.14, y: 1.065, z: 0.1 });
  b.loft('canvas', o.bag ?? 0x3a3a60, [[0.62, 1.0, 0, 0.15, 0.2], [0.66, 0.6, 0, 0.18, 0.22], [0.64, 0.2, 0, 0.14, 0.18]], { axis: 'y', seg: 8 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('rubber', 0x101010, 0.05, 0.03, { x: sx * 0.48, y: 0.05, z: sz * 0.2, rx: HP, c: true });
}
// a brass luggage trolley (the bellhop's birdcage)
export function bellCart(b, o = {}) {
  b.box('plush', 0x7a1a1a, 1.1, 0.06, 0.6, { y: 0.22 }); b.box('chrome', 0xc8a050, 1.14, 0.03, 0.64, { y: 0.19 });
  for (const s of [-1, 1]) { b.cyl('chrome', 0xc8a050, 0.018, 1.6, { x: s * 0.52, y: 0.22, z: 0 }); }
  b.tube('chrome', 0xc8a050, [[-0.52, 1.82, 0], [-0.3, 1.98, 0], [0.3, 1.98, 0], [0.52, 1.82, 0]], 0.02, { seg: 6 }); b.rod('chrome', 0xc8a050, 0.014, 1.04, { y: 1.55 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('rubber', 0x101010, 0.07, 0.03, { x: sx * 0.48, y: 0.07, z: sz * 0.26, rx: HP, c: true });
  if (o.bags !== false) { suitcase(b, { col: 0x5a2a1a }); b.box('vinyl', 0x1a1a1a, 0.5, 0.25, 0.32, { x: 0.25, y: 0.38, z: 0.05, b: 0.04 }); b.box('canvas', 0x3a4a3a, 0.45, 0.3, 0.3, { x: -0.25, y: 0.4, z: 0.08, b: 0.06 }); }
}
// a vending machine (glowing front, rows of things); o.ice: the ice machine instead
export function vending(b, o = {}) {
  if (o.ice) { b.box('steel', 0xc8ccd0, 0.8, 1.0, 0.7, { y: 0.5 }); b.box('steel', 0xb0b4b8, 0.8, 0.8, 0.62, { y: 1.4, z: -0.04 }); b.box('plastic', 0x1a1a1a, 0.4, 0.35, 0.04, { y: 0.75, z: 0.36 }); b.box('plain', 0x4ab0ff, 0.12, 0.03, 0.005, { x: 0.25, y: 1.65, z: 0.27, glow: 1.6 }); return; }
  b.box('paint', o.col ?? 0xb01a1a, 0.95, 1.85, 0.8, { y: 0.925, b: 0.01 });
  b.box('glass', 0xc0d8e8, 0.62, 1.3, 0.01, { x: -0.1, y: 1.12, z: 0.405, glow: 1.0 });
  for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) b.box('plastic', [0xe02020, 0x2060e0, 0xf0c020, 0x20a040, 0xf07020, 0xe0e0e0][(r + c * 2) % 6], 0.07, 0.13, 0.06, { x: -0.36 + c * 0.105, y: 0.6 + r * 0.2, z: 0.35, glow: 0.8 });
  b.box('plastic', 0x1a1a1a, 0.18, 0.5, 0.02, { x: 0.33, y: 1.2, z: 0.405 }); b.box('plain', 0x40ff60, 0.12, 0.04, 0.005, { x: 0.33, y: 1.38, z: 0.417, glow: 1.4 });
  b.box('plastic', 0x101010, 0.6, 0.16, 0.05, { x: -0.1, y: 0.25, z: 0.4 });
}
// a work light on a tripod (renovation), a stepladder, a sawhorse
export function worklight(b, o = {}) { for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; b.tube('steel', 0xe0c020, [[Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35], [0, 1.0, 0]], 0.012, { seg: 4 }); } b.cyl('steel', 0xe0c020, 0.015, 0.6, { y: 1.0 }); b.box('paint', 0xe0c020, 0.25, 0.2, 0.1, { y: 1.65, rx: 0.3 }); b.box('glass', 0xfff4d8, 0.2, 0.15, 0.01, { y: 1.65, z: 0.055, rx: 0.3, glow: o.on === false ? 0 : 3.5 }); }
export function ladder(b, h = 1.8) { for (const s of [-1, 1]) { b.box('galv', 0xc8c8c8, 0.05, h, 0.03, { x: s * 0.22, y: h / 2, z: 0.25, rx: -0.25 }); b.box('galv', 0xc8c8c8, 0.04, h * 0.95, 0.03, { x: s * 0.22, y: h / 2 - 0.05, z: -0.25, rx: 0.25 }); } for (let i = 1; i < 6; i++) b.box('galv', 0xb0b0b0, 0.46, 0.025, 0.08, { y: i * h / 6, z: 0.25 - i * h / 6 * 0.25 + 0.02 }); b.box('galv', 0xb0b0b0, 0.5, 0.03, 0.2, { y: h, z: 0 }); }
export function sawhorse(b) { b.box('wood2', 0xc8a878, 1.0, 0.09, 0.05, { y: 0.75 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood2', 0xc8a878, 0.05, 0.78, 0.04, { x: sx * 0.4, y: 0.37, z: sz * 0.12, rx: sz * 0.18 }); }
// plastic dust sheeting hung from the ceiling (a renovation; a fumigated floor)
export function sheeting(b, w, h, o = {}) { const n = Math.max(2, Math.round(w / 0.25)); for (let i = 0; i < n; i++) b.box('plastic', o.col ?? 0xd8dcd8, w / n + 0.02, h, 0.004, { x: -w / 2 + (i + 0.5) * w / n, y: h / 2, z: (i % 2) * 0.03 - (i % 3) * 0.02, rx: (i % 2 ? 0.02 : -0.02), glow: 0 }); }
// a dust sheet thrown over a piece of furniture (w x h x d), lumpy
export function shroud(b, w, h, d, o = {}) { b.loft('canvas', o.col ?? 0xe8e4d8, [[0, 0.02, -d / 2 - 0.03, w / 2 + 0.06, 0.02], [0, h * 0.5, -d / 2 + 0.02, w / 2 + 0.05, h * 0.5], [0, h * 0.55, 0, w / 2 + 0.04, h * 0.55], [0, h * 0.5, d / 2 - 0.02, w / 2 + 0.05, h * 0.5], [0, 0.02, d / 2 + 0.03, w / 2 + 0.06, 0.02]], { axis: 'z', seg: 10 }); }
// the front desk's bell
export function bell(b) { b.cyl('wood', 0x2a1a10, 0.05, 0.015); b.lathe('chrome', 0xd8b860, [[0, 0], [0.045, 0], [0.04, 0.03], [0.02, 0.05], [0, 0.055]], { y: 0.015, seg: 14 }); b.cyl('chrome', 0xd8b860, 0.005, 0.02, { y: 0.07 }); }
// a room-service tray: cloches, a plate, a glass, a rose
export function serviceTray(b, o = {}) {
  b.box('chrome', 0xc8c8c8, 0.5, 0.015, 0.35, { y: 0.008 });
  b.lathe('chrome', 0xd8d8d8, [[0.12, 0], [0.11, 0.06], [0.06, 0.1], [0, 0.11]], { x: -0.1, y: 0.015, z: 0, seg: 14, open: true }); b.sphere('chrome', 0xd8d8d8, 0.012, { x: -0.1, y: 0.13, z: 0 });
  b.cyl('enamel', 0xf8f8f4, 0.1, 0.01, { x: 0.13, y: 0.016, z: -0.03 }); b.box('enamel', o.food ?? 0xc87a3a, 0.08, 0.02, 0.06, { x: 0.13, y: 0.03, z: -0.03 });
  b.lathe('glass', 0xe0e8f0, [[0, 0], [0.03, 0], [0.004, 0.01], [0.004, 0.09], [0.035, 0.13], [0.035, 0.18], [0, 0.18]], { x: 0.17, y: 0.015, z: 0.11, seg: 10 });
}
// a champagne bucket on a stand, a bottle in ice
export function champagne(b) { b.cyl('chrome', 0xd8d8d8, 0.012, 0.6); b.lathe('chrome', 0xe0e0e0, [[0, 0], [0.1, 0], [0.12, 0.22], [0, 0.22]], { y: 0.6, seg: 14 }); b.cyl('glass', 0x1a3a1a, 0.04, 0.3, { x: 0.02, y: 0.65, rz: 0.2 }); b.cyl('foil', 0xd8c060, 0.015, 0.06, { x: 0.06, y: 0.93, rz: 0.2 }); }
// candles (lit), a cluster
export function candles(b, n = 3, r = Math.random) { for (let i = 0; i < n; i++) { const h = 0.08 + r() * 0.14, x = (r() - 0.5) * 0.18, z = (r() - 0.5) * 0.12; b.cyl('enamel', 0xf4ecd8, 0.025, h, { x, z }); b.sphere('plain', 0xffc060, 0.008, { x, y: h + 0.012, z, sy: 1.8, glow: 4, ws: 5, hs: 4 }); } }
// rose petals scattered on something flat (y up), r: random
export function petals(b, w, d, n, r = Math.random) { for (let i = 0; i < n; i++) b.box('fabric', [0xb01020, 0x8a0818, 0xd02030][i % 3], 0.035, 0.003, 0.025, { x: (r() - 0.5) * w, y: 0.002, z: (r() - 0.5) * d, ry: r() * TAU, glow: 0 }); }
// empty bottles and cans, a pizza box, a party's leavings (on the floor round a point)
export function mess(b, n, rad, r = Math.random) {
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = r() * rad, x = Math.cos(a) * d, z = Math.sin(a) * d, k = r();
    if (k < 0.35) b.cyl('glass', [0x2a5a2a, 0x5a3a1a, 0xc8c8b8][i % 3], 0.035, 0.24, { x, y: 0.035, z, rz: HP, ry: r() * TAU, c: true });
    else if (k < 0.65) b.cyl('foil', [0xc82020, 0xd8d8d8, 0x2050c0, 0x20a040][i % 4], 0.033, 0.12, { x, y: 0.034, z, rz: HP, ry: r() * TAU, c: true });
    else if (k < 0.75) b.box('cardboard', 0xd8c8a0, 0.36, 0.04, 0.36, { x, y: 0.02, z, ry: r() * 3 });
    else if (k < 0.9) b.box('fabric', [0x2a2a2a, 0x3a4a6a, 0xa02020][i % 3], 0.4, 0.04, 0.3, { x, y: 0.02, z, ry: r() * 3, b: 0.02 });
    else b.cyl('plastic', 0xd02020, 0.045, 0.11, { x, y: 0, z, r2: 0.035 });
  }
}
