// Doors that are really there: hinged leaves with weight that start shut and swing when
// something shoves them. A hand on the handle pulls or pushes one round; a shoulder, a
// thrown body, a ragdoll, a bullet or a blast swings it; people walking through push it
// open in front of them. Each leaf is a rotating body on its hinge (Verlet, like the rest
// of the physics): it carries its swing, is slowed by its hinge, bangs off its stop, and
// when it comes back to the frame slowly it catches on the latch with a click (fast, it slams).
//
//   const doors = new Doors();
//   doors.setMap(kit.doors, { group, boxes, lightAt, half })   // each map's list (kit.door())
//   doors.step(h, particles)            // every physics tick, after world.step()
//   doors.update(dt, { head, yaw, movers })  // every frame: sounds, pictures, people walking
//   doors.player(head, rig)             // after you've moved: you push them, they stop you
//   doors.touch(p, r) / grabAt(p) / drag(g, p) / release(g)   // hands
//   doors.ray(o, d, max) / toggle(d, from) / shot(...) / blast(...) / between(a, b)
//
// A door is drawn from one shared picture (door faces painted here in code) and one
// instanced mesh per shape, so a whole house of them costs a couple of draw calls.
import * as THREE from '../vendor/three.module.js';
import { noise2, fbm, rng } from './props.js?v=66';

const V3 = THREE.Vector3, PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };

// ------------------------------------------------------------------ the kinds of door
// cell: which face picture; hw: the fittings; m: kg; t: thickness; creak: how much the hinges talk
export const DOOR_STYLES = {
  panel: { cell: 0, hw: 'brass', handle: 'lever', m: 22, t: 0.045, creak: 0.7, fric: 0.5 },     // a six-panel wooden door, stained
  grand: { cell: 1, hw: 'brass', handle: 'lever', m: 34, t: 0.058, creak: 1.0, fric: 0.6, mould: true },   // tall old walnut, raised and moulded panels
  flush: { cell: 2, hw: 'steel', handle: 'lever', m: 16, t: 0.04, creak: 0.25, fric: 0.45 },    // a plain painted interior door
  plank: { cell: 3, hw: 'iron', handle: 'ring', m: 20, t: 0.045, creak: 1.0, fric: 0.6 },        // boards and a brace (sheds, cabins, gates)
  steel: { cell: 4, hw: 'steel', handle: 'lever', m: 40, t: 0.05, creak: 0.12, fric: 0.7, kick: true, pane: true },   // painted steel with a wired-glass window
  glass: { cell: 5, hw: 'steel', handle: 'bar', m: 28, t: 0.045, creak: 0.1, fric: 0.6, pane: true },        // a shop door: aluminium frame round a big pane
  stall: { cell: 6, hw: 'steel', handle: 'knob', m: 8, t: 0.03, creak: 0.3, fric: 0.35 },        // a toilet cubicle's
  gate: { cell: 7, hw: 'iron', handle: 'none', m: 45, t: 0.05, creak: 1.0, fric: 0.8, bars: true },   // wrought-iron bars, spear tops
};

// ------------------------------------------------------------------ the picture: eight door faces + metals
const AW = 1024, AH = 1024, CW = 256, CH = 512;
const cellRect = i => [(i % 4) * CW, Math.floor(i / 4) * CH, CW, CH];
// panel layouts in the face's own 0..1 (x across from the hinge, y up)
const PANELS = {
  panel: [[0.16, 0.06, 0.46, 0.26], [0.54, 0.06, 0.84, 0.26], [0.16, 0.33, 0.46, 0.57], [0.54, 0.33, 0.84, 0.57], [0.16, 0.64, 0.46, 0.93], [0.54, 0.64, 0.84, 0.93]],
  grand: [[0.14, 0.05, 0.47, 0.3], [0.53, 0.05, 0.86, 0.3], [0.14, 0.4, 0.47, 0.84], [0.53, 0.4, 0.86, 0.84], [0.14, 0.88, 0.86, 0.96]],
  flush: [[0.14, 0.07, 0.86, 0.45], [0.14, 0.53, 0.86, 0.93]],
};
let ATLAS = null;
function woodPix(g, x0, y0, w, h, base, dark, seed, o = {}) {
  const n = noise2(seed), im = g.getImageData(x0, y0, w, h), D = im.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h, warp = fbm(u * 0.6, v * 0.25, 3, 3, n) * (o.warp ?? 9);
    const ring = Math.abs(Math.sin((u * (o.rings ?? 22) + warp) * PI)), fine = n(x * 0.9, y * 0.06, 256);
    const k = 0.72 + 0.2 * Math.pow(ring, 0.6) + 0.12 * (fine - 0.5) + 0.06 * fbm(u * 3, v * 3, 4, 3, n), i = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) D[i + c] = clamp(dark[c] + (base[c] - dark[c]) * k, 0, 255);
    D[i + 3] = 255;
  }
  g.putImageData(im, x0, y0);
}
// a raised panel: lit from top-left, its field a touch lighter, a groove round it
function raised(g, x, y, w, h, s, o = {}) {
  const b = o.bevel ?? Math.min(w, h) * 0.14;
  g.save();
  g.fillStyle = `rgba(0,0,0,${0.32 * s})`; g.fillRect(x - 3, y - 3, w + 6, 3); g.fillRect(x - 3, y - 3, 3, h + 6);   // the shadow line where the stile steps down
  g.fillStyle = `rgba(255,240,210,${0.18 * s})`; g.fillRect(x - 3, y + h, w + 6, 3); g.fillRect(x + w, y - 3, 3, h + 6);
  const bevel = (pts, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(...pts[0]); for (const p of pts.slice(1)) g.lineTo(...p); g.closePath(); g.fill(); };
  bevel([[x, y], [x + w, y], [x + w - b, y + b], [x + b, y + b]], `rgba(255,236,200,${0.22 * s})`);   // top: catches the light
  bevel([[x, y], [x + b, y + b], [x + b, y + h - b], [x, y + h]], `rgba(255,236,200,${0.12 * s})`);
  bevel([[x, y + h], [x + b, y + h - b], [x + w - b, y + h - b], [x + w, y + h]], `rgba(0,0,0,${0.3 * s})`);
  bevel([[x + w, y], [x + w, y + h], [x + w - b, y + h - b], [x + w - b, y + b]], `rgba(0,0,0,${0.2 * s})`);
  g.strokeStyle = `rgba(0,0,0,${0.35 * s})`; g.lineWidth = 1.2; g.strokeRect(x + b, y + b, w - 2 * b, h - 2 * b);
  g.restore();
}
function grime(g, x0, y0, w, h, r, k) {
  for (let i = 0; i < 40 * k; i++) { const x = x0 + r() * w, y = y0 + h * (0.5 + r() * 0.5); g.fillStyle = `rgba(30,22,14,${0.03 + r() * 0.05})`; g.beginPath(); g.ellipse(x, y, 3 + r() * 14, 2 + r() * 8, 0, 0, TAU); g.fill(); }
  // hands round the handle side
  const q = g.createRadialGradient(x0 + w * 0.88, y0 + h * 0.5, 2, x0 + w * 0.88, y0 + h * 0.5, w * 0.3); q.addColorStop(0, `rgba(20,14,8,${0.2 * k})`); q.addColorStop(1, 'rgba(20,14,8,0)'); g.fillStyle = q; g.fillRect(x0, y0, w, h);
}
function atlasTexture() {
  if (ATLAS) return ATLAS;
  const c = document.createElement('canvas'); c.width = AW; c.height = AH; const g = c.getContext('2d', { willReadFrequently: true }), r = rng(4711);
  const face = (i, fn) => { const [x, y, w, h] = cellRect(i); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); fn(x, y, w, h); g.restore(); };
  const P = (L, x, y, w, h) => L.map(([a, b, cc, d]) => [x + a * w, y + (1 - d) * h, (cc - a) * w, (d - b) * h]);   // 0..1 (y up) to canvas
  // 0 panel: warm stained oak
  face(0, (x, y, w, h) => { woodPix(g, x, y, w, h, [168, 112, 62], [92, 54, 26], 31); for (const p of P(PANELS.panel, x, y, w, h)) raised(g, ...p, 1); grime(g, x, y, w, h, r, 0.6); });
  // 1 grand: dark walnut, deep mouldings (real ones are built on top), a faint varnish sheen
  face(1, (x, y, w, h) => {
    woodPix(g, x, y, w, h, [112, 66, 38], [46, 24, 12], 37, { rings: 30, warp: 12 });
    for (const p of P(PANELS.grand, x, y, w, h)) raised(g, ...p, 1.2, { bevel: Math.min(p[2], p[3]) * 0.18 });
    const q = g.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, 'rgba(255,230,190,.07)'); q.addColorStop(0.45, 'rgba(255,230,190,0)'); q.addColorStop(1, 'rgba(0,0,0,.12)'); g.fillStyle = q; g.fillRect(x, y, w, h);
    grime(g, x, y, w, h, r, 0.35);
  });
  // 2 flush: painted (light: the door's tint colours it), a shaker two-panel
  face(2, (x, y, w, h) => {
    const n = noise2(43), im = g.getImageData(x, y, w, h); for (let i = 0; i < im.data.length; i += 4) { const px = (i / 4) % w, py = (i / 4 / w) | 0, k = 226 + 10 * fbm(px / w, py / h, 3, 3, n) + 4 * (n(px * 0.5, py * 0.04, 256) - 0.5); im.data[i] = k; im.data[i + 1] = k * 0.99; im.data[i + 2] = k * 0.96; im.data[i + 3] = 255; } g.putImageData(im, x, y);
    for (const p of P(PANELS.flush, x, y, w, h)) raised(g, ...p, 0.55, { bevel: 7 });
    grime(g, x, y, w, h, r, 0.5);
  });
  // 3 plank: boards, a Z brace, nail heads (weathered: the tint colours it)
  face(3, (x, y, w, h) => {
    woodPix(g, x, y, w, h, [196, 180, 160], [110, 98, 86], 53, { rings: 9, warp: 4 });
    const nb = 5; g.fillStyle = 'rgba(20,14,10,.65)'; for (let i = 1; i < nb; i++) g.fillRect(x + i * w / nb - 1.5, y, 3, h);
    for (let i = 0; i < nb; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,240,220'},${0.04 + r() * 0.06})`; g.fillRect(x + i * w / nb, y, w / nb, h); }
    const rail = (yy) => { g.fillStyle = 'rgba(30,20,12,.5)'; g.fillRect(x, yy - 18, w, 36); g.fillStyle = 'rgba(255,240,220,.12)'; g.fillRect(x, yy - 18, w, 4); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x, yy + 14, w, 4); };
    rail(y + h * 0.15); rail(y + h * 0.85);
    g.save(); g.translate(x, y); g.strokeStyle = 'rgba(30,20,12,.5)'; g.lineWidth = 30; g.beginPath(); g.moveTo(14, h * 0.83); g.lineTo(w - 14, h * 0.17); g.stroke(); g.restore();
    g.fillStyle = 'rgba(30,26,22,.9)'; for (const yy of [0.15, 0.85]) for (let i = 0; i < nb; i++) for (const d of [-9, 9]) { g.beginPath(); g.arc(x + (i + 0.5) * w / nb, y + h * yy + d, 2.2, 0, TAU); g.fill(); }
    grime(g, x, y, w, h, r, 1);
  });
  // 4 steel: painted (tinted), a wired-glass vision panel, scuffs and a kick plate
  face(4, (x, y, w, h) => {
    const n = noise2(61), im = g.getImageData(x, y, w, h); for (let i = 0; i < im.data.length; i += 4) { const px = (i / 4) % w, py = (i / 4 / w) | 0, k = 214 + 16 * fbm(px / w, py / h, 4, 3, n); im.data[i] = k; im.data[i + 1] = k; im.data[i + 2] = k * 0.98; im.data[i + 3] = 255; } g.putImageData(im, x, y);
    const vx = x + w * 0.3, vy = y + h * 0.16, vw = w * 0.4, vh = h * 0.2;
    g.clearRect(vx, vy, vw, vh); g.fillStyle = 'rgba(28,34,38,.3)'; g.fillRect(vx, vy, vw, vh); const q = g.createLinearGradient(vx, vy, vx + vw, vy + vh); q.addColorStop(0, 'rgba(150,170,180,.35)'); q.addColorStop(0.5, 'rgba(60,70,80,.1)'); q.addColorStop(1, 'rgba(140,160,170,.25)'); g.fillStyle = q; g.fillRect(vx, vy, vw, vh);
    g.strokeStyle = 'rgba(200,210,210,.35)'; g.lineWidth = 0.8; for (let i = 0; i < vw; i += 9) { g.beginPath(); g.moveTo(vx + i, vy); g.lineTo(vx + i, vy + vh); g.stroke(); } for (let i = 0; i < vh; i += 9) { g.beginPath(); g.moveTo(vx, vy + i); g.lineTo(vx + vw, vy + i); g.stroke(); }
    g.strokeStyle = '#555'; g.lineWidth = 6; g.strokeRect(vx - 3, vy - 3, vw + 6, vh + 6);
    g.fillStyle = 'rgba(160,160,160,.6)'; g.fillRect(x, y + h * 0.88, w, h * 0.12);
    for (let i = 0; i < 30; i++) { g.strokeStyle = `rgba(70,60,50,${0.1 + r() * 0.2})`; g.lineWidth = 1; g.beginPath(); const sx = x + r() * w, sy = y + h * (0.6 + r() * 0.35); g.moveTo(sx, sy); g.lineTo(sx + (r() - 0.5) * 40, sy + (r() - 0.5) * 6); g.stroke(); }
    grime(g, x, y, w, h, r, 0.8);
  });
  // 5 glass: aluminium stiles round a dark pane with reflections
  face(5, (x, y, w, h) => {
    g.fillStyle = '#9aa0a6'; g.fillRect(x, y, w, h);
    const gx = x + w * 0.14, gy = y + h * 0.06, gw = w * 0.72, gh = h * 0.78;
    const q = g.createLinearGradient(gx, gy, gx + gw * 0.6, gy + gh); q.addColorStop(0, 'rgba(150,172,182,.2)'); q.addColorStop(0.35, 'rgba(120,140,150,.08)'); q.addColorStop(0.5, 'rgba(210,226,234,.3)'); q.addColorStop(0.62, 'rgba(120,140,150,.08)'); q.addColorStop(1, 'rgba(140,160,170,.16)'); g.clearRect(gx, gy, gw, gh); g.fillStyle = q; g.fillRect(gx, gy, gw, gh);   // (clear glass: you see through it)
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3; g.strokeRect(gx, gy, gw, gh);
    g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x, y, w, 3); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y + h - 4, w, 4);
  });
  // 6 stall: laminate board
  face(6, (x, y, w, h) => { const n = noise2(71), im = g.getImageData(x, y, w, h); for (let i = 0; i < im.data.length; i += 4) { const px = (i / 4) % w, py = (i / 4 / w) | 0, k = 210 + 18 * fbm(px / w, py / h, 5, 3, n) + 8 * (n(px, py, 256) - 0.5); im.data[i] = k; im.data[i + 1] = k; im.data[i + 2] = k; im.data[i + 3] = 255; } g.putImageData(im, x, y); grime(g, x, y, w, h, r, 1.2); for (let i = 0; i < 12; i++) { g.strokeStyle = `rgba(40,40,60,${0.2 + r() * 0.3})`; g.lineWidth = 1.5; g.beginPath(); const sx = x + 30 + r() * (w - 60), sy = y + 120 + r() * 200; g.moveTo(sx, sy); for (let k = 0; k < 6; k++) g.lineTo(sx + (r() - 0.5) * 30, sy + (r() - 0.5) * 12); g.stroke(); } });
  // 7: the metals, in strips across the cell (brass, steel, iron, dark bronze)
  face(7, (x, y, w, h) => {
    const strip = (i, stops) => { const q = g.createLinearGradient(x, 0, x + w, 0); for (const [a, cc] of stops) q.addColorStop(a, cc); g.fillStyle = q; g.fillRect(x, y + i * h / 4, w, h / 4); };
    strip(0, [[0, '#5a3c14'], [0.22, '#e8c070'], [0.38, '#9a6e28'], [0.62, '#f4d890'], [0.8, '#8a5e20'], [1, '#c89a48']]);   // brass
    strip(1, [[0, '#6a6e74'], [0.25, '#e8eaee'], [0.45, '#9a9ea4'], [0.7, '#d8dbe0'], [1, '#70747a']]);                     // steel
    strip(2, [[0, '#141414'], [0.3, '#3a3a3a'], [0.5, '#1e1e1e'], [0.75, '#2e2e2c'], [1, '#121212']]);                      // black iron
    strip(3, [[0, '#2a1c10'], [0.3, '#6a4a28'], [0.55, '#3a2814'], [1, '#2a1c10']]);
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.06})`; g.fillRect(x + r() * w, y + r() * h, 1, 1 + r() * 4); }
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return ATLAS = t;
}
// uv rectangles in the atlas
const cellUV = (i, a = 0, b = 0, cc = 1, d = 1) => { const [x, y, w, h] = cellRect(i), P = 2; return [(x + P + a * (w - 2 * P)) / AW, 1 - (y + P + (1 - b) * (h - 2 * P)) / AH, (x + P + cc * (w - 2 * P)) / AW, 1 - (y + P + (1 - d) * (h - 2 * P)) / AH]; };
const METAL = { brass: 0, steel: 1, iron: 2, bronze: 3 };
const metalUV = name => { const k = METAL[name] ?? 1; return cellUV(7, 0.05, 1 - (k + 0.9) / 4, 0.95, 1 - (k + 0.1) / 4); };

// the shared materials (kept between maps: named 'kit:')
let MATS = null;
export const DOOR_FLASH = { value: 0 };   // a map can light every door up for a moment (lightning)
function doorMats() {
  if (MATS) return MATS;
  const mk = () => {
    const m = new THREE.MeshBasicMaterial({ map: atlasTexture(), vertexColors: true });
    m.onBeforeCompile = sh => { sh.uniforms.uFlash = DOOR_FLASH; sh.fragmentShader = 'uniform float uFlash;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * uFlash * vec3(0.7, 0.78, 1.0);\n#include <opaque_fragment>'); };
    m.customProgramCacheKey = () => 'door-flash';
    return m;
  };
  MATS = { leaf: mk(), hw: mk(), glass: mk() };
  MATS.glass.transparent = true; MATS.glass.depthWrite = false; MATS.glass.name = 'kit:door-glass';   // doors with a pane in them
  MATS.leaf.name = 'kit:door-leaf'; MATS.hw.name = 'kit:door-hw';
  return MATS;
}

// ------------------------------------------------------------------ the shapes
class GB {
  constructor() { this.P = []; this.U = []; this.C = []; this.I = []; }
  // a quad: corners a b c d (counter-clockwise seen from the front), uvs [u0, v0, u1, v1] laid a->b along u, a->d along v
  quad(a, b, c, d, uv, col = 1) {
    const n = this.P.length / 3, [u0, v0, u1, v1] = uv;
    this.P.push(...a, ...b, ...c, ...d); this.U.push(u0, v0, u1, v0, u1, v1, u0, v1);
    for (let i = 0; i < 4; i++) this.C.push(col, col, col);
    this.I.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  // an axis-aligned box; uvs: { f (+z), b (-z), s (the rest) }
  box(x0, y0, z0, x1, y1, z1, uv, col = 1) {
    const f = uv.f ?? uv.s, bk = uv.b ?? f, s = uv.s ?? f;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], f, col);        // +z
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], bk, col);       // -z
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], s, col * 0.82); // +x
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], s, col * 0.82); // -x
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], s, col * 1.05); // top
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], s, col * 0.6);  // bottom
  }
  // a cylinder along an axis ('x' | 'y' | 'z') from c, length L
  cyl(cx, cy, cz, r, L, axis, uv, col = 1, seg = 8, caps = true) {
    const P = (a, t) => { const ca = Math.cos(a) * r, sa = Math.sin(a) * r; return axis === 'x' ? [cx + t, cy + ca, cz + sa] : axis === 'y' ? [cx + ca, cy + t, cz + sa] : [cx + ca, cy + sa, cz + t]; };
    const [u0, v0, u1, v1] = uv;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, sh = 0.75 + 0.35 * Math.cos((a0 + a1) / 2 - 0.8);
      const s0 = u0 + (u1 - u0) * i / seg, s1 = u0 + (u1 - u0) * (i + 1) / seg;
      const n = this.P.length / 3;
      this.P.push(...P(a0, 0), ...P(a1, 0), ...P(a1, L), ...P(a0, L)); this.U.push(s0, v0, s1, v0, s1, v1, s0, v1);
      for (let k = 0; k < 4; k++) this.C.push(col * sh, col * sh, col * sh);
      this.I.push(n, n + 1, n + 2, n, n + 2, n + 3, n, n + 2, n + 1, n, n + 3, n + 2);   // both ways round (it's cheap, and nothing shows inside out)
      if (caps) for (const t of [0, L]) { const m = this.P.length / 3, c = axis === 'x' ? [cx + t, cy, cz] : axis === 'y' ? [cx, cy + t, cz] : [cx, cy, cz + t]; this.P.push(...c, ...P(a0, t), ...P(a1, t)); this.U.push((u0 + u1) / 2, (v0 + v1) / 2, s0, v0, s1, v0); for (let k = 0; k < 3; k++) this.C.push(col, col, col); this.I.push(m, m + 1, m + 2, m, m + 2, m + 1); }
    }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setIndex(this.I); g.computeBoundingSphere(); return g;
  }
}
// One leaf, hinged on the y axis at the origin, running along +x (0..w), its faces along +-z.
// Two shapes: the leaf itself (tinted) and its fittings (metal).
function leafGeos(style, w, h, t) {
  const S = DOOR_STYLES[style] ?? DOOR_STYLES.panel, L = new GB(), H = new GB(), m = metalUV(S.hw), c = S.cell;
  const x0 = 0.006, x1 = w - 0.004, y0 = 0.008, y1 = h, z = t / 2;
  if (S.bars) {
    // a gate: rails, bars with spear points, a dog bar at the bottom, a scroll band
    const iron = metalUV('iron'), r = 0.011, n = Math.max(3, Math.round((w - 0.08) / 0.12));
    for (const yy of [0.12, 0.2, h * 0.62, h - 0.18]) H.box(x0, yy - 0.02, -0.018, x1, yy + 0.02, 0.018, { s: iron });
    H.box(x0, y0, -0.025, x0 + 0.05, h - 0.05, 0.025, { s: iron }); H.box(x1 - 0.05, y0, -0.025, x1, h - 0.1, 0.025, { s: iron });
    for (let i = 0; i <= n; i++) {
      const bx = x0 + 0.05 + i * (x1 - x0 - 0.1) / n, top = h - 0.05 + Math.sin(i / n * PI) * 0.18;
      H.cyl(bx, 0.1, 0, r, top - 0.1, 'y', iron, 1, 6, false);
      H.quad([bx - 0.03, top, 0], [bx + 0.03, top, 0], [bx, top + 0.13, 0], [bx, top + 0.13, 0], iron);   // the spear point (both sides)
      H.quad([bx + 0.03, top, 0], [bx - 0.03, top, 0], [bx, top + 0.13, 0], [bx, top + 0.13, 0], iron);
      H.quad([bx, top, -0.03], [bx, top, 0.03], [bx, top + 0.13, 0], [bx, top + 0.13, 0], iron);
      H.quad([bx, top, 0.03], [bx, top, -0.03], [bx, top + 0.13, 0], [bx, top + 0.13, 0], iron);
      if (i < n) { const mx = bx + (x1 - x0 - 0.1) / n / 2; H.cyl(mx, h * 0.62 + 0.02, 0, 0.007, h - 0.2 - h * 0.62 - 0.02, 'y', iron, 1, 5, false); }
    }
    for (let i = 0; i < n; i++) { const bx = x0 + 0.05 + (i + 0.5) * (x1 - x0 - 0.1) / n, R = (x1 - x0 - 0.1) / n * 0.42; for (let k = 0; k < 8; k++) { const a0 = k / 8 * TAU, a1 = (k + 1) / 8 * TAU; H.box(bx + Math.cos(a0) * R - 0.006, 0.28 + Math.sin(a0) * R + R - 0.006, -0.006, bx + Math.cos(a1) * R + 0.006, 0.28 + Math.sin(a1) * R + R + 0.006, 0.006, { s: iron }); } }
    // the latch on the far stile
    H.box(x1 - 0.09, 1.0, -0.035, x1 - 0.02, 1.06, 0.035, { s: iron });
    return { leaf: L.geo(), hw: H.geo() };
  }
  // the leaf: faces from the picture (the back one mirrored), edges from a sliver of it
  const F = cellUV(c), B = [F[2], F[1], F[0], F[3]], E = cellUV(c, 0.02, 0.1, 0.06, 0.9);
  L.box(x0, y0, -z, x1, y1, z, { f: F, b: B, s: E });
  if (S.mould) {
    // real mouldings round the panels, both faces (they catch the light in the headset)
    const mo = cellUV(c, 0.02, 0.02, 0.1, 0.98), d = 0.012, wd = 0.024;
    for (const [a, b, cc, dd] of PANELS.grand) {
      const X0 = a * w, X1 = cc * w, Y0 = b * h, Y1 = dd * h;
      for (const s of [1, -1]) {
        const zA = s * z, zB = s * (z + d), Z0 = Math.min(zA, zB), Z1 = Math.max(zA, zB);
        L.box(X0 - wd, Y1, Z0, X1 + wd, Y1 + wd, Z1, { s: mo }, 1.1); L.box(X0 - wd, Y0 - wd, Z0, X1 + wd, Y0, Z1, { s: mo }, 0.7);
        L.box(X0 - wd, Y0, Z0, X0, Y1, Z1, { s: mo }, 0.95); L.box(X1, Y0, Z0, X1 + wd, Y1, Z1, { s: mo }, 0.8);
      }
    }
  }
  // hinges: three knuckles on the hinge edge
  for (const yy of [0.22, h * 0.5, h - 0.25]) H.cyl(0.0, yy, 0, 0.011, 0.1, 'y', m, 1, 8);
  // the handle, both faces, near the far edge
  const hx = w - (S.handle === 'bar' ? 0.1 : 0.068), hy = S.handle === 'bar' ? 1.05 : 1.0;
  for (const s of [1, -1]) {
    const zf = s * z;
    if (S.handle === 'lever') {
      H.box(hx - 0.022, hy - 0.08, Math.min(zf, zf + s * 0.008), hx + 0.022, hy + 0.1, Math.max(zf, zf + s * 0.008), { s: m });   // the backplate
      H.cyl(hx, hy, zf, 0.009, s * 0.055, 'z', m, 1, 8, false);
      H.cyl(hx + 0.004, hy, zf + s * 0.055, 0.0095, -0.125, 'x', m, 1, 8);                                                    // the lever, pointing at the hinge
      if (style === 'grand' || style === 'panel') H.cyl(hx, hy - 0.055, zf, 0.006, s * 0.009, 'z', m, 0.4, 6);               // the keyhole escutcheon
    } else if (S.handle === 'knob') {
      H.cyl(hx, hy, zf, 0.022, s * 0.01, 'z', m, 1, 10); H.cyl(hx, hy, zf, 0.008, s * 0.04, 'z', m, 1, 6, false); H.cyl(hx, hy, zf + s * 0.04, 0.024, s * 0.022, 'z', m, 1, 10);
    } else if (S.handle === 'ring') {
      H.cyl(hx, hy, zf, 0.03, s * 0.006, 'z', m, 1, 10); H.cyl(hx, hy, zf, 0.008, s * 0.03, 'z', m, 1, 6, false);
      for (let k = 0; k < 10; k++) { const a0 = k / 10 * TAU, a1 = (k + 1) / 10 * TAU, R = 0.045; H.box(hx + Math.cos(a0) * R * 0.9 - 0.006, hy - R + Math.sin(a0) * R - 0.006, Math.min(zf + s * 0.03, zf + s * 0.042), hx + Math.cos(a1) * R * 0.9 + 0.006, hy - R + Math.sin(a1) * R + 0.006, Math.max(zf + s * 0.03, zf + s * 0.042), { s: m }); }
    } else if (S.handle === 'bar') {
      for (const yy of [hy - 0.32, hy + 0.32]) H.cyl(hx, yy, zf, 0.01, s * 0.06, 'z', m, 1, 6, false);
      H.cyl(hx, hy - 0.36, zf + s * 0.06, 0.016, 0.72, 'y', m, 1, 10);
    }
  }
  if (S.kick) for (const s of [1, -1]) H.box(x0 + 0.02, y0 + 0.01, Math.min(s * z, s * (z + 0.002)), x1 - 0.02, 0.24, Math.max(s * z, s * (z + 0.002)), { s: metalUV('steel') }, 0.7);
  return { leaf: L.geo(), hw: H.geo() };
}

// ------------------------------------------------------------------ the sounds (made here: hinges, slams, latches)
let SND = null;
function sounds(ac) {
  if (SND) return SND;
  const sr = ac.sampleRate, buf = (secs, fn) => { const b = ac.createBuffer(1, Math.floor(sr * secs), sr), d = b.getChannelData(0); fn(d, sr); let pk = 1e-4; for (const v of d) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] /= pk; return b; };
  // a resonator bank: what a wooden door does with a tick of friction
  const ring = (d, sr, at, amp, modes) => { for (const [f, decay, a] of modes) { const w = TAU * f / sr, k = Math.exp(-1 / (decay * sr)); let y1 = 0, y2 = 0, x = amp * a; for (let i = Math.floor(at); i < d.length && i < at + decay * sr * 6; i++) { const y = 2 * k * Math.cos(w) * y1 - k * k * y2 + x; x = 0; d[i] += y * (1 - k); y2 = y1; y1 = y; } } };
  // a creak: stick-slip, a train of little jolts whose rate wanders and climbs, through the wood's modes
  const creak = (seed, secs, f0, f1) => buf(secs, (d, sr) => {
    const r = rng(seed); let t = 0.01, i = 0;
    const modes = [[f0 * 2.9, 0.012, 1], [f0 * 5.3, 0.008, 0.6], [f0 * 8.1, 0.006, 0.35], [1900 + r() * 600, 0.004, 0.25]];
    while (t < secs - 0.05) {
      const p = t / secs, rate = f0 + (f1 - f0) * p + Math.sin(p * 9 + seed) * f0 * 0.15, env = Math.sin(Math.min(1, p * 1.2) * PI) ** 0.6;
      ring(d, sr, t * sr, env * (0.6 + r() * 0.8), modes);
      t += 1 / rate * (0.85 + r() * 0.3); i++;
    }
  });
  const slam = (seed, big) => buf(big ? 0.9 : 0.6, (d, sr) => {
    const r = rng(seed);
    for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] += Math.sin(TAU * (big ? 62 : 84) * t * (1 - t * 0.3)) * Math.exp(-t * (big ? 9 : 14)) * 0.9 + (r() * 2 - 1) * Math.exp(-t * 60) * 0.7; }
    ring(d, sr, 0, 0.5, [[190, 0.06, 1], [410, 0.04, 0.7], [760, 0.025, 0.5], [1250, 0.02, 0.4]]);
    for (let k = 0; k < 5; k++) ring(d, sr, (0.012 + k * 0.025 + r() * 0.02) * sr, 0.12 / (k + 1), [[2600 + r() * 900, 0.01, 1], [4100 + r() * 800, 0.006, 0.6]]);   // the latch and the handle rattling
  });
  const latch = seed => buf(0.25, (d, sr) => { const r = rng(seed); ring(d, sr, 0, 1, [[2900 + r() * 300, 0.012, 1], [4700, 0.008, 0.6], [1500, 0.02, 0.3]]); ring(d, sr, 0.05 * sr, 0.6, [[2400 + r() * 300, 0.01, 1], [3900, 0.007, 0.5]]); });
  const clank = seed => buf(1.2, (d, sr) => { const r = rng(seed); ring(d, sr, 0, 1, [[220 + r() * 30, 0.4, 1], [531, 0.3, 0.7], [912, 0.22, 0.5], [1490, 0.12, 0.35], [2350, 0.08, 0.2]]); for (let i = 0; i < 400; i++) d[i] += (r() * 2 - 1) * (1 - i / 400) * 0.5; });   // an iron gate on its stop
  SND = {
    creak: [creak(3, 0.9, 38, 70), creak(7, 1.2, 24, 52), creak(11, 0.7, 55, 34), creak(19, 1.5, 30, 64)],
    slam: [slam(5, false), slam(9, true)], latch: [latch(13), latch(17)], clank: [clank(23), clank(29)],
  };
  return SND;
}

// ------------------------------------------------------------------ the system
const tA = new V3(), tB = new V3(), tC = new V3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V3(1, 1, 1), _c = new THREE.Color(), _y = new V3(0, 1, 0);
export class Doors {
  constructor() {
    this.list = []; this.meshes = []; this.grid = null; this.gc = 2; this.listener = { x: 0, y: 1.6, z: 0, yaw: 0 };
    this.audio = null;   // () => { ac, out } (set by main.js)
    this.onHit = null;   // (door, strength) when something slams it (a map can listen)
  }
  get count() { return this.list.length; }
  // Build this map's doors. specs: from kit.door() (and the og pieces' doorLeaf()).
  setMap(specs, o = {}) {
    this.clear();
    this.boxes = o.boxes ?? []; this.lightAt = o.lightAt ?? null; this.group = o.group;
    for (const s0 of specs ?? []) { const s = o.both ? { ...s0, both: true } : s0;   // [v71] (a map can have all its doors swing both ways: you can walk through from either side)
      try { const d = this._make(s); if (d) this.list.push(d); } catch (e) { console.warn('door', e); } }
    if (!this.list.length || !this.group) return;
    // one instanced mesh per shape (style + size), leaf and fittings
    const mats = doorMats(), byKey = new Map();
    for (const d of this.list) { const k = d.style + ':' + d.w.toFixed(2) + ':' + d.h.toFixed(2) + ':' + d.t.toFixed(3); (byKey.get(k) ?? byKey.set(k, []).get(k)).push(d); }
    for (const [k, list] of byKey) {
      const d0 = list[0], G = leafGeos(d0.style, d0.w, d0.h, d0.t);
      const leaf = new THREE.InstancedMesh(G.leaf, d0.st.pane ? mats.glass : mats.leaf, list.length), hw = new THREE.InstancedMesh(G.hw, mats.hw, list.length);
      // ('kit:' so a new map doesn't throw the shared material away)
      for (const m of [leaf, hw]) { m.name = 'kit:doors:' + k; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; this.group.add(m); this.meshes.push(m); }
      if (d0.st.pane) leaf.renderOrder = 6;   // after the marks and stains on whatever's behind the glass
      if (!G.leaf.index.count) leaf.visible = false;
      list.forEach((d, i) => { d.mesh = leaf; d.hwMesh = hw; d.index = i; this._place(d, true); });
    }
    // a 2 m grid of which doors could reach each cell
    this.grid = new Map();
    for (const d of this.list) {
      const R = d.w + 0.4;
      for (let i = Math.floor((d.x - R) / 2); i <= Math.floor((d.x + R) / 2); i++) for (let k = Math.floor((d.z - R) / 2); k <= Math.floor((d.z + R) / 2); k++) {
        const key = (i + 2048) * 4096 + k + 2048; (this.grid.get(key) ?? this.grid.set(key, []).get(key)).push(d);
      }
    }
  }
  clear() {
    for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); m.dispose?.(); }
    this.meshes = []; this.list = []; this.grid = null;
  }
  // a door from its spec: hinge (x, y, z), width w, height h, closed angle base (or the open angle
  // `open` it used to be drawn at, and the walls round it say which way is shut), which way it swings
  _make(s) {
    const st = DOOR_STYLES[s.style] ?? DOOR_STYLES.panel, w = s.w ?? 0.9, h = s.h ?? 2.05, t = s.t ?? st.t;
    const d = { x: s.x, y: s.y ?? 0, z: s.z, w, h, t, style: s.style ?? 'panel', st, tint: s.tint ?? 0xffffff, mass: s.mass ?? st.m * (w / 0.9) * (h / 2.05), base: s.base, lo: 0, hi: 1.7, a: 0, prev: 0, wake: 1, held: null, latched: true, creakT: 0, lit: null, key: s.key ?? null };
    d.I = d.mass * w * w / 3;
    if (d.base === undefined) {
      const inf = this._infer(s.x, d.y, s.z, w, h, s.open ?? 0);
      d.base = inf.base; s.side ??= inf.side;
    }
    const side = s.side ?? this._pickSide(d);
    // how far round it can go before it meets something (a wall, a cupboard), up to its stop
    const most = s.max ?? 1.75, reach = this._reach(d, side, most);
    if (s.both) { d.lo = -this._reach(d, -side, most); d.hi = reach; }
    else if (side > 0) { d.lo = 0; d.hi = reach; } else { d.lo = -reach; d.hi = 0; }
    d.oneWay = !s.both;
    d.a = d.prev = clamp(s.a0 ?? 0, d.lo, d.hi); d.latched = Math.abs(d.a) < 0.01;
    d.closer = s.closer ?? 0;
    return d;
  }
  // is a point inside a solid?
  _solid(x, y, z, pad = 0) { for (const b of this.boxes) if (!b.door && x > b.min.x - pad && x < b.max.x + pad && y > b.min.y - pad && y < b.max.y + pad && z > b.min.z - pad && z < b.max.z + pad) return true; return false; }
  // which way is shut: the leaf lies across a gap in a wall (free at hand height, wall over it and either side)
  _infer(x, y, z, w, h, open) {
    let best = null;
    for (let k = 0; k < 4; k++) {
      const base = k * PI / 2 - PI, ux = Math.cos(base), uz = -Math.sin(base);
      const at = (s, yy) => this._solid(x + ux * s, y + yy, z + uz * s);
      if (at(w * 0.5, 1.0) || at(w * 0.85, 1.0)) continue;   // the leaf would be in a wall
      let sc = (at(w * 0.5, h + 0.18) ? 2 : 0) + (at(w + 0.18, 1.0) ? 1 : 0) + (at(-0.15, 1.0) ? 1 : 0);
      const off = Math.abs(Math.abs(wrap(open - base)) - PI / 2); sc -= off * 0.3;   // drawn open about a quarter turn from shut
      if (!best || sc > best.sc) best = { base, sc };
    }
    const base = best ? best.base : Math.round(open / (PI / 2)) * PI / 2;
    return { base, side: wrap(open - base) >= 0 ? 1 : -1 };
  }
  _pickSide(d) {
    const free = sg => { let n = 0; for (const a of [0.5, 1.0, 1.4]) for (const f of [0.5, 0.95]) { const r = d.base + sg * a, x = d.x + Math.cos(r) * d.w * f, z = d.z - Math.sin(r) * d.w * f; if (!this._solid(x, d.y + 1.0, z) && !this._solid(x, d.y + 0.3, z)) n++; } return n; };
    return free(-1) > free(1) ? -1 : 1;
  }
  _reach(d, side, most) {
    for (let a = 0.15; a <= most + 1e-6; a += 0.05) {
      const r = d.base + side * a;
      for (const f of [0.35, 0.7, 1.0]) {
        const x = d.x + Math.cos(r) * (d.w * f + 0.02), z = d.z - Math.sin(r) * (d.w * f + 0.02);
        if (this._solid(x, d.y + 1.0, z, 0.01) || this._solid(x, d.y + 0.25, z, 0.01) || this._solid(x, d.y + d.h - 0.2, z, 0.01)) return Math.max(0.5, a - 0.06);
      }
    }
    return most;
  }
  // where a door is drawn, and the light on it (the leaf takes its tint; the fittings only the light)
  _place(d, force = false) {
    _q.setFromAxisAngle(_y, d.base + d.a);
    _m.compose(tA.set(d.x, d.y, d.z), _q, _s);
    d.mesh.setMatrixAt(d.index, _m); d.hwMesh.setMatrixAt(d.index, _m);
    d.mesh.instanceMatrix.needsUpdate = d.hwMesh.instanceMatrix.needsUpdate = true;
    if (force || d.lit === null || Math.abs(d.a - d.lit) > 0.25) {
      d.lit = d.a;
      const r = d.base + d.a, cx = d.x + Math.cos(r) * d.w * 0.5, cz = d.z - Math.sin(r) * d.w * 0.5;
      // the light on both faces: from each side, whichever is brighter
      const nx = Math.sin(r) * 0.25, nz = Math.cos(r) * 0.25;
      const L1 = this.lightAt ? this.lightAt(cx + nx, d.y + 1.2, cz + nz, new THREE.Color()) : new THREE.Color(1, 1, 1);
      const L2 = this.lightAt ? this.lightAt(cx - nx, d.y + 1.2, cz - nz, new THREE.Color()) : L1;
      const L = L1.r + L1.g + L1.b > L2.r + L2.g + L2.b ? L1 : L2;
      d.mesh.setColorAt(d.index, _c.setHex(d.tint).multiply(L)); d.hwMesh.setColorAt(d.index, _c.copy(L).multiplyScalar(1.15));
      d.mesh.instanceColor.needsUpdate = d.hwMesh.instanceColor.needsUpdate = true;
    }
  }
  // the frame of a door right now: along the leaf (u) and out of its face (n)
  _frame(d) { const r = d.base + d.a; d.ux = Math.cos(r); d.uz = -Math.sin(r); d.nx = Math.sin(r); d.nz = Math.cos(r); }
  near(x, z) { return this.grid?.get((Math.floor(x / 2) + 2048) * 4096 + Math.floor(z / 2) + 2048) ?? null; }

  // ---- every physics tick
  step(h, particles) {
    if (!this.list.length) return;
    for (const d of this.list) {
      if (!d.wake && !d.held) continue;
      let v = (d.a - d.prev) / h;
      // the hinge: a little drag, plus friction that stops a slow swing dead
      v *= Math.exp(-h * 0.9);
      const fr = d.st.fric * h; v = Math.abs(v) <= fr ? 0 : v - Math.sign(v) * fr;
      if (d.closer) v -= d.a * d.closer * h;
      v = clamp(v, -9, 9);
      d.prev = d.a; d.a += v * h;
      this._limits(d, h);
      if (v === 0 && d.a === d.prev && !d.held) d.wake = Math.max(0, d.wake - 1);
    }
    // things in the way: anything made of particles (bodies, props, guns, gibs) pushes and is pushed
    const G = this.grid; if (!G) return;
    for (const p of particles) {
      if (p.ghost || p.gone) continue;
      const list = G.get((Math.floor(p.pos.x / 2) + 2048) * 4096 + Math.floor(p.pos.z / 2) + 2048);
      if (!list) continue;
      for (const d of list) this._hitParticle(d, p, h);
    }
  }
  _limits(d, h) {
    const v = (d.a - d.prev) / h;
    if (d.a > d.hi) {
      d.a = d.hi;
      if (d.oneWay && d.hi === 0) this._shut(d, v); else { d.prev = d.a + v * h * 0.3; if (Math.abs(v) > 2.2) this._sound(d, d.style === 'gate' ? 'clank' : 'slam', Math.min(1, Math.abs(v) / 7) * 0.6); }
    } else if (d.a < d.lo) {
      d.a = d.lo;
      if (d.oneWay && d.lo === 0) this._shut(d, v); else { d.prev = d.a + v * h * 0.3; if (Math.abs(v) > 2.2) this._sound(d, d.style === 'gate' ? 'clank' : 'slam', Math.min(1, Math.abs(v) / 7) * 0.6); }
    } else if (d.oneWay && !d.latched && Math.abs(d.a) < 0.035 && Math.abs(v) < 1.1 && Math.sign(v || 1) === -Math.sign(d.a || 1) && !d.held) {
      // swinging gently home: the latch catches it
      d.a = d.prev = 0; d.latched = true; d.wake = 0; this._sound(d, d.style === 'gate' ? 'clank' : 'latch', d.style === 'gate' ? 0.25 : 0.5);
    }
    if (Math.abs(d.a) > 0.04) d.latched = false;
  }
  // back into the frame: slams shut if it was going, bounces a little if it was going hard
  _shut(d, v) {
    const sp = Math.abs(v);
    if (sp > 1.1) { this._sound(d, d.style === 'gate' ? 'clank' : 'slam', Math.min(1, sp / 6)); this.onHit?.(d, sp); }
    else if (sp > 0.15) this._sound(d, 'latch', 0.5);
    if (sp > 3.5 && Math.random() < 0.5) { d.prev = d.a + v * 0.18 / 90; d.latched = false; }   // too hard to catch: it bounces back open a crack
    else { d.prev = d.a; d.latched = true; d.wake = 0; }
  }
  // a particle against the leaf (a slab): push it out, and the leaf round by its share
  _hitParticle(d, p, h) {
    const dx = p.pos.x - d.x, dz = p.pos.z - d.z, y = p.pos.y - d.y, r = p.r;
    if (y < -r || y > d.h + r || dx * dx + dz * dz > (d.w + r + 0.1) ** 2) return;
    this._frame(d);
    const s = dx * d.ux + dz * d.uz; if (s < -r || s > d.w + r) return;
    const q = dx * d.nx + dz * d.nz, reach = d.t / 2 + r; if (Math.abs(q) >= reach) return;
    // which side it came from (where it was a step ago, unless it was already in it)
    const pdx = p.prev.x - d.x, pdz = p.prev.z - d.z, pq = pdx * d.nx + pdz * d.nz;
    const side = Math.abs(pq) > d.t / 2 ? Math.sign(pq) : Math.sign(q || 1);
    const depth = reach - side * q; if (depth <= 0) return;
    const lev = Math.max(0.12, Math.min(d.w, s)), wd = d.held ? 0 : lev * lev / d.I, wp = p.pinned ? 0 : p.invMass, W = wd + wp;
    if (W <= 0) return;
    // the door's share: turned away from it (as far as its stop lets it)
    let da = side * depth * (wd / W) / lev;
    const was = d.a; d.a = clamp(d.a + da, d.lo - 0.02, d.hi + 0.02); da = d.a - was;
    if (da) { d.wake = 90; d.latched = false; }
    // the particle's share, plus whatever the door couldn't take
    const left = depth - Math.abs(da) * lev;
    if (left > 0 && wp > 0) {
      p.pos.x += d.nx * side * left; p.pos.z += d.nz * side * left;
      // it loses its speed into the door, keeps most along it
      const vx = p.pos.x - p.prev.x, vz = p.pos.z - p.prev.z, vn = vx * d.nx + vz * d.nz;
      if (vn * side < 0) { p.prev.x += d.nx * vn * 0.8; p.prev.z += d.nz * vn * 0.8; }
    }
  }
  // ---- every frame
  update(dt, o = {}) {
    if (!this.list.length) return;
    if (o.head) { this.listener.x = o.head.x; this.listener.y = o.head.y; this.listener.z = o.head.z; this.listener.yaw = o.yaw ?? 0; }
    // people walking into a door push it open in front of them (or pull it, if it opens their way)
    for (const m of o.movers ?? []) {
      const sp = Math.hypot(m.vx, m.vz); if (sp < 0.25) continue;
      const list = this.near(m.x, m.z); if (!list) continue;
      for (const d of list) {
        if (d.held || Math.abs(m.y - d.y) > 1.2) continue;
        this._frame(d);
        const dx = m.x - d.x, dz = m.z - d.z, s = dx * d.ux + dz * d.uz, q = dx * d.nx + dz * d.nz;
        if (s < -0.1 || s > d.w + 0.25 || Math.abs(q) > 0.95) continue;
        const toward = (m.vx * d.nx + m.vz * d.nz) * -Math.sign(q || 1);   // heading at the leaf
        if (toward < 0.2) continue;
        let dir = Math.sign(q || 1);   // pushing: the leaf goes away from them
        if ((dir > 0 && d.a >= d.hi - 0.05) || (dir < 0 && d.a <= d.lo + 0.05)) dir = -dir;   // it opens their way: they pull it
        const want = dir * Math.min(2.4, 0.9 + sp), v = (d.a - d.prev) * 90;
        const nv = v + (want - v) * Math.min(1, dt * 6);
        d.prev = d.a - nv / 90; d.wake = 90; d.latched = false;
      }
    }
    for (const d of this.list) {
      const v = (d.a - d.prev) * 90;
      if (d.mesh && (d.wake || d.held || d._shown !== d.a)) { d._shown = d.a; this._place(d); }
      // the hinges: a creak when it starts to move at a walking pace
      d.creakT -= dt;
      const sp = Math.abs(v);
      if (d.st.creak > 0 && sp > 0.35 && sp < 3.5 && d.creakT <= 0) { this._sound(d, 'creak', d.st.creak * Math.min(1, 0.35 + sp * 0.35), 0.75 + sp * 0.15); d.creakT = 0.8 + Math.random() * 1.2; }
      if (sp < 0.1) d.creakT = Math.min(d.creakT, 0.15);
    }
  }
  // ---- you
  // The body is a post under your head (r 0.25). Walk into a leaf and it swings away; if it's on
  // its stop (or the hinge side) it stops you instead.
  player(head, rig, floorY = 0, R = 0.24) {
    const list = this.near(head.x, head.z); if (!list) return;
    for (const d of list) {
      if (floorY + 1.6 < d.y || floorY > d.y + d.h - 0.3) continue;
      this._frame(d);
      const dx = head.x - d.x, dz = head.z - d.z, s = dx * d.ux + dz * d.uz, q = dx * d.nx + dz * d.nz;
      if (s < -R || s > d.w + R) continue;
      const reach = d.t / 2 + R;
      if (s < 0 || s > d.w) {   // round an end: just keep off the edge
        const ex = s < 0 ? d.x : d.x + d.ux * d.w, ez = s < 0 ? d.z : d.z + d.uz * d.w, ox = head.x - ex, oz = head.z - ez, dd = Math.hypot(ox, oz);
        if (dd < R && dd > 1e-4 && s < 0) { rig.position.x += ox / dd * (R - dd); rig.position.z += oz / dd * (R - dd); }
        if (s < 0 || dd >= R) continue;
      }
      if (Math.abs(q) >= reach) continue;
      const side = Math.sign(q || 1), depth = reach - side * q, lev = Math.max(0.2, Math.min(d.w, s));
      let da = d.held ? 0 : side * depth / lev;
      da = clamp(da, -0.09, 0.09);   // (no faster than a hard shove)
      const was = d.a; d.a = clamp(d.a + da, d.lo, d.hi); da = d.a - was;
      if (da) { d.wake = 90; d.latched = false; }
      const left = depth - Math.abs(da) * lev;
      if (left > 0.001) { rig.position.x += d.nx * side * left; rig.position.z += d.nz * side * left; }
    }
  }
  // a hand (or anything moved by hand) as a little ball: shoves the leaf, never gets stuck in it
  touch(p, r = 0.05) {
    const list = this.near(p.x, p.z); if (!list) return;
    for (const d of list) {
      const y = p.y - d.y; if (y < 0 || y > d.h || d.held) continue;
      this._frame(d);
      const dx = p.x - d.x, dz = p.z - d.z, s = dx * d.ux + dz * d.uz; if (s < 0.05 || s > d.w) continue;
      const q = dx * d.nx + dz * d.nz, reach = d.t / 2 + r; if (Math.abs(q) >= reach) continue;
      const side = Math.sign(q || 1), lev = Math.max(0.15, s);
      const was = d.a; d.a = clamp(d.a + clamp(side * (reach - side * q) / lev, -0.12, 0.12), d.lo, d.hi);
      if (d.a !== was) { d.wake = 90; d.latched = false; }
    }
  }
  // a hand closing near a handle takes hold of it
  grabAt(p, reach = 0.13) {
    const list = this.near(p.x, p.z); if (!list) return null;
    let best = null, bd = reach;
    for (const d of list) {
      if (d.st.handle === 'none' && d.style !== 'gate') continue;
      this._frame(d);
      const hs = d.style === 'gate' ? d.w - 0.06 : d.w - 0.068, hy = d.y + (d.st.handle === 'bar' ? 1.05 : 1.0);
      for (const side of [1, -1]) {
        const out = d.t / 2 + 0.05, hx = d.x + d.ux * hs + d.nx * side * out, hz = d.z + d.uz * hs + d.nz * side * out;
        const dist = Math.hypot(p.x - hx, (p.y - hy) * (d.st.handle === 'bar' ? 0.35 : 1), p.z - hz);
        if (dist < bd) { bd = dist; best = { door: d, s: hs, side }; }
      }
      // anywhere along the leading edge does too (a gate, a door left ajar)
      const ex = d.x + d.ux * (d.w - 0.03), ez = d.z + d.uz * (d.w - 0.03), de = Math.hypot(p.x - ex, p.z - ez);
      if (de < bd * 0.8 && p.y > d.y + 0.5 && p.y < d.y + d.h - 0.2) { bd = de / 0.8; best = { door: d, s: d.w - 0.03, side: 0 }; }
    }
    if (best) { best.door.held = best; best.door.wake = 90; best.door.latched = false; if (best.door.st.creak) this._sound(best.door, 'latch', 0.35); }
    return best;
  }
  // a held door follows the hand round its hinge; let go too far away and it slips
  drag(g, p) {
    const d = g.door; if (!d || d.held !== g) return false;
    const dx = p.x - d.x, dz = p.z - d.z, dist = Math.hypot(dx, dz);
    if (dist < 0.12 || Math.abs(dist - g.s) > 0.45 || p.y < d.y - 0.2 || p.y > d.y + d.h + 0.3) { this.release(g); return false; }
    // the angle that points the leaf at the hand (the hand's off the face by the handle's standoff)
    let want = Math.atan2(-dz, dx) - d.base;
    want = d.a + wrap(want - d.a);
    const off = g.side ? Math.asin(clamp(g.side * (d.t / 2 + 0.05) / Math.max(dist, 0.2), -0.5, 0.5)) : 0;
    want += off;
    const nb = clamp(want, d.lo, d.hi), step = clamp(nb - d.a, -0.08, 0.08);
    d.a += step; d.wake = 90;
    return true;
  }
  release(g) { if (g?.door?.held === g) { g.door.held = null; g.door.wake = 90; } }
  // ---- the desktop: what you're pointing at, and a push or a pull
  ray(o, dir, max = 2.6) {
    let best = null, bt = max;
    for (const d of this.list) {
      if (Math.hypot(d.x - o.x, d.z - o.z) > max + d.w + 0.5) continue;
      const t = this._rayLeaf(d, o, dir, bt, 0.06);
      if (t < bt) { bt = t; best = d; }
    }
    return best ? { door: best, t: bt } : null;
  }
  _rayLeaf(d, o, dir, max, pad = 0) {
    this._frame(d);
    const ox = o.x - d.x, oz = o.z - d.z, oy = o.y - d.y;
    const L = [ox * d.ux + oz * d.uz, oy, ox * d.nx + oz * d.nz], D = [dir.x * d.ux + dir.z * d.uz, dir.y, dir.x * d.nx + dir.z * d.nz];
    const lo = [0, 0, -d.t / 2 - pad], hi = [d.w, d.h, d.t / 2 + pad];
    let t0 = 0, t1 = max;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(D[k]) < 1e-8) { if (L[k] < lo[k] || L[k] > hi[k]) return Infinity; continue; }
      let a = (lo[k] - L[k]) / D[k], b = (hi[k] - L[k]) / D[k]; if (a > b) { const q = a; a = b; b = q; }
      if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return Infinity;
    }
    return t0;
  }
  // a shove from where you stand: shut doors open away from you (or towards you if that's how they go); open ones shut
  toggle(d, from, k = 1) {
    this._frame(d);
    const q = (from.x - d.x) * d.nx + (from.z - d.z) * d.nz;
    let v;
    if (Math.abs(d.a) < 0.25) { let dir = q >= 0 ? 1 : -1; if ((dir > 0 && d.hi < 0.3) || (dir < 0 && d.lo > -0.3)) dir = -dir; v = dir * 2.8 * k; }
    else v = -Math.sign(d.a) * 2.3 * k;
    d.prev = d.a - v / 90; d.wake = 90; d.latched = false;
    if (d.st.creak && Math.abs(d.a) < 0.05) this._sound(d, 'latch', 0.4);
  }
  // a round through it: a knock round its hinge (and it goes on through: they're only wood)
  shot(o, dir, maxT, power = 1) {
    let hit = null;
    for (const d of this.list) {
      if (Math.hypot(d.x - o.x, d.z - o.z) > maxT + d.w + 0.5) continue;
      const t = this._rayLeaf(d, o, dir, maxT);
      if (t < maxT) {
        const s = Math.max(0.1, (o.x + dir.x * t - d.x) * d.ux + (o.z + dir.z * t - d.z) * d.uz), dn = dir.x * d.nx + dir.z * d.nz;
        const dv = -dn * power * 1.6 * s / d.I;
        d.prev -= dv / 90; d.wake = 90; d.latched = false;
        if (!hit || t < hit.t) hit = { t, door: d };
      }
    }
    return hit;
  }
  // a blast: every leaf in reach is flung round, away from it
  blast(c, R = 5, power = 1) {
    for (const d of this.list) {
      this._frame(d);
      const cx = d.x + d.ux * d.w * 0.5, cz = d.z + d.uz * d.w * 0.5, cy = d.y + d.h * 0.5, dx = cx - c.x, dy = cy - c.y, dz = cz - c.z, dist = Math.hypot(dx, dy, dz);
      if (dist > R) continue;
      const f = (1 - dist / R) * power, dn = (dx * d.nx + dz * d.nz) / (dist || 1);
      const dv = -dn * f * 90 * d.w * 0.5 / d.I * 2.2;
      d.prev = d.a - ((d.a - d.prev) * 90 + dv) / 90; d.wake = 90; d.latched = false;
    }
  }
  // how many shut doors stand between two points (for sound through the house)
  between(a, b) {
    let n = 0;
    for (const d of this.list) {
      if (Math.abs(d.a) > 0.3 || Math.abs((a.y + b.y) / 2 - d.y - 1) > 2.5) continue;
      const ex = d.x + Math.cos(d.base) * d.w, ez = d.z - Math.sin(d.base) * d.w;
      if (segX(a.x, a.z, b.x, b.z, d.x, d.z, ex, ez)) n++;
    }
    return n;
  }
  // ---- sound
  _sound(d, kind, vol = 1, rate = 1) {
    const A = this.audio?.(); if (!A?.ac || !A.out) return;
    const ac = A.ac, S = sounds(ac), list = S[kind]; if (!list) return;
    const L = this.listener, dx = d.x + Math.cos(d.base + d.a) * d.w * 0.5 - L.x, dz = d.z - Math.sin(d.base + d.a) * d.w * 0.5 - L.z, dy = d.y + 1 - L.y, dist = Math.hypot(dx, dy, dz);
    if (dist > 30) return;
    const src = ac.createBufferSource(), g = ac.createGain(), pan = ac.createStereoPanner(), lp = ac.createBiquadFilter();
    src.buffer = list[Math.floor(Math.random() * list.length)]; src.playbackRate.value = rate * (0.9 + Math.random() * 0.2) * (d.style === 'grand' || d.style === 'gate' ? 0.85 : 1);
    const ang = Math.atan2(dx, -dz) + L.yaw; pan.pan.value = clamp(Math.sin(ang), -1, 1) * 0.85;
    lp.type = 'lowpass'; lp.frequency.value = Math.max(1200, 16000 - dist * 600);
    const base = { creak: 0.22, slam: 0.9, latch: 0.35, clank: 0.6 }[kind] ?? 0.5;
    g.gain.value = base * vol / (1 + dist * 0.3);
    src.connect(lp).connect(pan).connect(g).connect(A.out); src.start();
  }
}
// Doors for the plain doorways a map kit's walls were built with (a door's width, with a frame):
// one leaf up to 1.25 m, a pair up to 2.1 m; wider ones are arches and stay open. Doorways that
// already have a door of the map's own are left alone. o.style / o.tint: what they look like.
export function doorwaySpecs(ways, have = [], o = {}) {
  const out = [];
  for (const w of ways ?? []) {
    const W = w.b - w.a;
    if (w.leaf === false || !w.trim || W < 0.65 || W > 2.1 || w.h > 2.6) continue;
    const mid = (w.a + w.b) / 2, mx = w.alongX ? mid : w.c, mz = w.alongX ? w.c : mid;
    if (have.some(d => Math.hypot(d.x - mx, d.z - mz) < Math.max(0.9, W * 0.75))) continue;
    const base = w.alongX ? 0 : -PI / 2, P = s => w.alongX ? [s, w.c] : [w.c, s], st = o.style ?? 'panel', tint = o.tint ?? 0xffffff;
    if (W <= 1.25) { const [x, z] = P(w.a + 0.005); out.push({ x, z, w: W - 0.012, h: w.h - 0.012, base, style: st, tint }); }
    else {
      const [x0, z0] = P(w.a + 0.005), [x1, z1] = P(w.b - 0.005), half = W / 2 - 0.008;
      const side = o.side ?? 1;
      out.push({ x: x0, z: z0, w: half, h: w.h - 0.012, base, style: st, tint, side }, { x: x1, z: z1, w: half, h: w.h - 0.012, base: base + PI, style: st, tint, side: -side });
    }
  }
  return out;
}
// An old static leaf (og_b's doorLeaf: hinged at x, z, drawn swung to angle a) as a real door
// that starts shut. Its look comes from what it was drawn in.
const lighten = (hex, k) => { const c = new THREE.Color(hex); c.r = k + (1 - k) * c.r; c.g = k + (1 - k) * c.g; c.b = k + (1 - k) * c.b; return c.getHex(); };
export function leafSpec(x, z, a, w = 0.86, h = 2.0, tint = 0x8a6a50, skin = 'wood2', o = {}) {
  const style = o.style ?? ({ paint: 'flush', enamel: 'flush', chrome: 'glass', steel: 'steel', galv: 'steel', oldwood: 'plank', plywood: 'plank' }[skin] ?? 'panel');
  const t = style === 'glass' ? 0xffffff : style === 'flush' || style === 'steel' ? tint : lighten(tint, style === 'plank' ? 0.25 : 0.5);
  return { x, z, w, h: h + 0.01, open: a, style, tint: t, ...o };
}
// do segments a-b and c-d cross (in the floor plan)?
function segX(ax, az, bx, bz, cx, cz, dx, dz) {
  const o = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  const d1 = o(cx, cz, dx, dz, ax, az), d2 = o(cx, cz, dx, dz, bx, bz), d3 = o(ax, az, bx, bz, cx, cz), d4 = o(ax, az, bx, bz, dx, dz);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
