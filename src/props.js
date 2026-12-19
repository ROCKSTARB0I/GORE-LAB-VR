// The prop library: tools, power tools, toys, household junk, furniture, camp and
// city things, all modelled in code. Every prop is ONE merged shape drawn with ONE
// shared material: its pictures (wood grain, worn paint, labels...) live in a single
// texture atlas, and its colours in the vertex colours. So a kind of prop costs one
// draw call however many of it there are (the map kit draws them instanced).
// Measured in metres, y up. Loose things are modelled lying the way they'd rest.
import * as THREE from '../vendor/three.module.js';
import { loft } from './handtools.js?v=66';

const V3 = THREE.Vector3, PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
export function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ------------------------------------------------------------------ painting helpers
// tileable value noise: n(x, y, period) with x, y in lattice units
export function noise2(seed) {
  const N = 256, p = new Float32Array(N * N), r = rng(seed);
  for (let i = 0; i < N * N; i++) p[i] = r();
  return (x, y, per = 256) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const w = v => ((v % per) + per) % per & 255, x0 = w(xi), x1 = w(xi + 1), y0 = w(yi) * N, y1 = w(yi + 1) * N;
    return mix(mix(p[y0 + x0], p[y0 + x1], sx), mix(p[y1 + x0], p[y1 + x1], sx), sy);
  };
}
const NZ = noise2(9);
// fractal noise over a tile, u, v in 0..1, base = lattice cells across the tile
export function fbm(u, v, base = 4, oct = 4, n = NZ) {
  let s = 0, a = 0.5, t = 0;
  for (let o = 0; o < oct; o++) { const per = base << o; s += a * n(u * per, v * per, per); t += a; a *= 0.5; }
  return s / t;
}
// fill w x h of a 2d context pixel by pixel: fn(u, v, x, y) -> [r, g, b]
export function pixels(g, w, h, fn) {
  const im = g.getImageData(0, 0, w, h), d = im.data;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const c = fn(x / w, y / h, x, y); d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; }
  g.putImageData(im, 0, 0);
}
export function specks(g, w, h, r, n, cols, s0 = 1, s1 = 3, a0 = 0.1, a1 = 0.4) {
  for (let i = 0; i < n; i++) {
    const c = cols[i % cols.length]; g.globalAlpha = a0 + r() * (a1 - a0); g.fillStyle = c;
    const s = s0 + r() ** 2 * (s1 - s0); g.beginPath(); g.ellipse(r() * w, r() * h, s, s * (0.5 + r() * 0.5), r() * 3, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
}
export function scratches(g, w, h, r, n, col, len = 20, a = 0.3, dir = null) {
  g.strokeStyle = col; g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, t = dir ?? r() * TAU, l = 3 + r() * len;
    g.globalAlpha = a * (0.3 + r() * 0.7); g.lineWidth = 0.4 + r() * 0.8; g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(t) * l / 2 + (r() - 0.5) * 3, y + Math.sin(t) * l / 2 + (r() - 0.5) * 3, x + Math.cos(t) * l, y + Math.sin(t) * l); g.stroke();
  }
  g.globalAlpha = 1;
}
export function blotches(g, w, h, r, n, col, r0, r1, a = 0.15) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = r0 + r() * (r1 - r0), q = g.createRadialGradient(x, y, 0, x, y, rad);
    q.addColorStop(0, col.replace('A', a)); q.addColorStop(1, col.replace('A', 0)); g.fillStyle = q; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}
const SANS = 'Helvetica, Arial, sans-serif', SERIF = 'Georgia, "Times New Roman", serif', HAND = '"Marker Felt", "Comic Sans MS", "Chalkboard SE", cursive';
export function text(g, s, x, y, size, col, o = {}) {
  g.save(); g.font = `${o.style ?? ''} ${o.weight ?? 'bold'} ${size}px ${o.font ?? SANS}`; g.fillStyle = col; g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle';
  if (o.rot) { g.translate(x, y); g.rotate(o.rot); x = y = 0; }
  const m = g.measureText(s).width; if (o.max && m > o.max) { g.translate(x, y); g.scale(o.max / m, 1); x = y = 0; }
  if (o.stroke) { g.strokeStyle = o.stroke; g.lineWidth = o.sw ?? 2; g.lineJoin = 'round'; g.strokeText(s, x, y); }
  g.fillText(s, x, y); g.restore();
}
function grad(g, x0, y0, x1, y1, stops) { const q = g.createLinearGradient(x0, y0, x1, y1); for (const [t, c] of stops) q.addColorStop(t, c); return q; }
function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
// wood: long grain along u (x), rings drifting, a knot or two
function woodTile(g, w, h, r, light, dark, knots = 1, fine = 1) {
  const n = noise2(Math.floor(r() * 1e6));
  pixels(g, w, h, (u, v) => {
    const warp = 0.6 * fbm(u, v, 2, 3, n) + 0.08 * Math.sin(u * TAU * 2 + v * 4);
    const ring = (v * 9 * fine + warp * 5) % 1, k = Math.pow(Math.abs(ring - 0.5) * 2, 3) * 0.7 + 0.3 * fbm(u * 0.3, v * 8, 4, 2, n);
    const pore = n(u * 300, v * 40, 256) > 0.82 ? 0.85 : 1;
    return [0, 1, 2].map(i => mix(light[i], dark[i], k) * pore);
  });
  for (let i = 0; i < knots; i++) { const x = r() * w, y = r() * h, s = 3 + r() * 5; const q = g.createRadialGradient(x, y, 0, x, y, s * 2); q.addColorStop(0, 'rgba(60,30,10,.85)'); q.addColorStop(0.4, 'rgba(90,50,20,.5)'); q.addColorStop(1, 'rgba(90,50,20,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(x, y, s * 3, s * 1.3, 0, 0, TAU); g.fill(); }
}

// ------------------------------------------------------------------ the atlas
// 1024 x 1024, cut into 64 px cells. Tiles: [name, cells wide, cells high, shine 0..1, painter]
const AW = 1024, CELL = 64, PAD = 3, TILES = {}, TILE_DEFS = [];
const tile = (name, cw, ch, spec, draw) => TILE_DEFS.push({ name, cw, ch, spec, draw });
export const tileNames = () => TILE_DEFS.map(t => t.name);

// ---- surfaces (pale, so vertex colours can tint them)
tile('plain', 1, 1, 0.25, (g, w, h, r) => { g.fillStyle = '#eeeeee'; g.fillRect(0, 0, w, h); specks(g, w, h, r, 120, ['#ffffff', '#c8c8c8'], 1, 4, 0.05, 0.2); });
tile('paint', 2, 2, 0.35, (g, w, h, r) => {   // painted metal that's been knocked about
  g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, w, h);
  blotches(g, w, h, r, 30, 'rgba(255,255,255,A)', 8, 40, 0.15); blotches(g, w, h, r, 30, 'rgba(90,90,90,A)', 8, 40, 0.12);
  scratches(g, w, h, r, 60, '#ffffff', 18, 0.35); scratches(g, w, h, r, 40, '#555', 12, 0.3);
  for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h, s = 0.8 + r() ** 3 * 6; g.fillStyle = r() < 0.7 ? '#4a4846' : '#7a4a30'; g.beginPath(); for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, q = s * (0.5 + r() * 0.7); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.7); } g.fill(); }
});
tile('enamel', 2, 2, 0.45, (g, w, h, r) => {   // big painted panels: clean, a few tiny chips and some grime
  const n = noise2(21); pixels(g, w, h, (u, v) => { const k = 236 + 10 * fbm(u, v, 2, 3, n) - 22 * Math.max(0, v - 0.8) * 5 * fbm(u * 3, v, 4, 2, n); return [k, k, k * 0.99]; });
  scratches(g, w, h, r, 25, '#fff', 8, 0.3); scratches(g, w, h, r, 12, '#666', 6, 0.2);
  for (let i = 0; i < 14; i++) { g.fillStyle = r() < 0.6 ? '#5a5856' : '#8a5a3a'; g.globalAlpha = 0.7; g.beginPath(); g.ellipse(r() * w, r() * h, 0.6 + r(), 0.5 + r() * 0.8, r() * 3, 0, TAU); g.fill(); }
  g.globalAlpha = 1;
});
tile('steel', 2, 2, 0.95, (g, w, h, r) => {   // brushed, lengthways (u)
  g.fillStyle = '#b4b8bc'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) { const y = r() * h, k = 140 + r() * 90 | 0; g.strokeStyle = `rgba(${k},${k},${k + 4},.3)`; g.lineWidth = 0.6; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + (r() - 0.5) * 2); g.stroke(); }
  blotches(g, w, h, r, 10, 'rgba(70,70,70,A)', 10, 30, 0.15); scratches(g, w, h, r, 40, '#fff', 16, 0.5); scratches(g, w, h, r, 30, '#333', 10, 0.35);
});
tile('chrome', 1, 2, 1, (g, w, h, r) => { g.fillStyle = grad(g, 0, 0, w, 0, [[0, '#8c9096'], [0.25, '#f4f6f8'], [0.45, '#a8adb2'], [0.7, '#e2e5e8'], [1, '#7c8086']]); g.fillRect(0, 0, w, h); scratches(g, w, h, r, 12, '#fff', 10, 0.4); });
tile('iron', 2, 2, 0.35, (g, w, h, r) => { const n = noise2(3); pixels(g, w, h, (u, v) => { const k = 52 + 40 * fbm(u, v, 8, 4, n) + (n(u * 120, v * 120, 120) > 0.8 ? 14 : 0); return [k, k * 0.98, k * 0.96]; }); specks(g, w, h, r, 40, ['#6b4a34', '#2a2a2a'], 1, 3, 0.2, 0.5); });
tile('rust', 2, 2, 0.08, (g, w, h, r) => { const n = noise2(4); pixels(g, w, h, (u, v) => { const a = fbm(u, v, 4, 5, n), b = n(u * 64, v * 64, 64); return [110 + 80 * a - 30 * b, 52 + 40 * a - 20 * b, 26 + 18 * a]; }); specks(g, w, h, r, 120, ['#3a2214', '#c27a3a', '#5a3a2a'], 1, 4, 0.2, 0.6); });
tile('galv', 2, 2, 0.6, (g, w, h, r) => {   // galvanised steel: crystalline spangle
  const pts = []; for (let i = 0; i < 40; i++) pts.push([r() * w, r() * h, 150 + r() * 70]);
  pixels(g, w, h, (u, v, x, y) => { let b = 1e9, k = 0; for (const p of pts) { let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]); dx = Math.min(dx, w - dx); dy = Math.min(dy, h - dy); const d = dx * dx + dy * dy; if (d < b) { b = d; k = p[2]; } } return [k, k + 2, k + 5]; });
  blotches(g, w, h, r, 12, 'rgba(255,255,255,A)', 10, 40, 0.12); scratches(g, w, h, r, 30, '#555', 14, 0.3);
});
tile('plastic', 2, 2, 0.4, (g, w, h, r) => { const n = noise2(5); pixels(g, w, h, (u, v) => { const k = 222 + 18 * fbm(u, v, 3, 3, n); return [k, k, k]; }); scratches(g, w, h, r, 30, '#fff', 12, 0.3); specks(g, w, h, r, 40, ['#999'], 0.5, 1.5, 0.1, 0.3); });
tile('rubber', 1, 1, 0.12, (g, w, h, r) => { const n = noise2(6); pixels(g, w, h, (u, v) => { const k = 150 + 50 * n(u * 48, v * 48, 48) + 20 * fbm(u, v, 2, 2, n); return [k, k, k]; }); });
tile('wood', 2, 2, 0.15, (g, w, h, r) => woodTile(g, w, h, r, [222, 182, 128], [168, 116, 66], 1));
tile('wood2', 2, 2, 0.25, (g, w, h, r) => woodTile(g, w, h, r, [150, 92, 52], [86, 46, 22], 1, 1.4));
tile('oldwood', 2, 2, 0.05, (g, w, h, r) => { woodTile(g, w, h, r, [176, 160, 140], [102, 90, 78], 2, 0.8); scratches(g, w, h, r, 30, '#3a3028', 30, 0.4, 0); blotches(g, w, h, r, 10, 'rgba(40,34,28,A)', 10, 30, 0.25); });
tile('plywood', 2, 2, 0.08, (g, w, h, r) => { woodTile(g, w, h, r, [226, 196, 150], [196, 156, 104], 2, 0.6); g.fillStyle = 'rgba(140,100,60,.25)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(r() * w, r() * h, 10, 4, 0, 0, TAU); g.fill(); } });
tile('endgrain', 1, 1, 0.05, (g, w, h, r) => { const n = noise2(7); pixels(g, w, h, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2 + 0.06 * n(u * 8, v * 8, 8), ring = (d * 9) % 1, k = 0.65 + 0.25 * Math.sin(ring * TAU) + (d > 0.92 ? -0.35 : 0); return [205 * k, 160 * k, 105 * k]; }); g.strokeStyle = 'rgba(60,35,15,.6)'; g.lineWidth = 1; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(w / 2, h / 2); const a = r() * TAU; g.lineTo(w / 2 + Math.cos(a) * w * 0.45, h / 2 + Math.sin(a) * h * 0.45); g.stroke(); } });
tile('bark', 2, 2, 0.03, (g, w, h, r) => { const n = noise2(8); pixels(g, w, h, (u, v) => { const f = Math.abs(Math.sin(u * TAU * 7 + 3 * fbm(u, v, 3, 3, n))) ** 0.5, k = 40 + 60 * f * (0.6 + 0.4 * fbm(u, v * 3, 4, 3, n)); return [k * 1.05, k * 0.85, k * 0.65]; }); });
tile('cardboard', 2, 2, 0.05, (g, w, h, r) => {
  const n = noise2(10); pixels(g, w, h, (u, v) => { const k = 0.9 + 0.08 * fbm(u, v, 4, 4, n) + 0.03 * Math.sin(v * h * 0.9); return [196 * k, 152 * k, 102 * k]; });
  blotches(g, w, h, r, 6, 'rgba(110,70,30,A)', 10, 30, 0.2); scratches(g, w, h, r, 20, '#6a4a28', 16, 0.3);
});
tile('fabric', 2, 2, 0.02, (g, w, h, r) => { const n = noise2(11); pixels(g, w, h, (u, v, x, y) => { const k = 190 + 25 * ((x + y) % 4 < 2 ? 1 : -1) * 0.5 + 30 * fbm(u, v, 4, 3, n); return [k, k, k]; }); blotches(g, w, h, r, 8, 'rgba(80,70,60,A)', 8, 30, 0.15); });
tile('plush', 2, 2, 0.0, (g, w, h, r) => { const n = noise2(12); pixels(g, w, h, (u, v) => { const k = 170 + 60 * n(u * 90, v * 90, 90) * fbm(u, v, 6, 3, n) + 20; return [k, k, k]; }); scratches(g, w, h, r, 300, '#fff', 4, 0.25); scratches(g, w, h, r, 200, '#555', 4, 0.2); });
tile('canvas', 2, 2, 0.03, (g, w, h, r) => { const n = noise2(13); pixels(g, w, h, (u, v, x, y) => { const k = 200 + 18 * (x % 3 === 0 ? -1 : 0) + 18 * (y % 3 === 0 ? -1 : 0) + 30 * fbm(u, v, 4, 3, n); return [k, k, k]; }); blotches(g, w, h, r, 10, 'rgba(70,60,40,A)', 10, 34, 0.2); });
tile('vinyl', 2, 2, 0.3, (g, w, h, r) => { const n = noise2(14); pixels(g, w, h, (u, v) => { const k = 200 + 40 * (n(u * 40, v * 40, 40) - 0.5) + 25 * fbm(u, v, 3, 3, n); return [k, k, k]; }); scratches(g, w, h, r, 30, '#fff', 20, 0.5); scratches(g, w, h, r, 14, '#333', 26, 0.4); });
tile('plaid', 2, 2, 0.02, (g, w, h) => {   // the ugly old sofa
  g.fillStyle = '#9a6a3a'; g.fillRect(0, 0, w, h);
  for (const [c, s, o, a] of [['#5a3a1e', 32, 0, 0.7], ['#c89a5a', 32, 12, 0.5], ['#3a4a2a', 64, 24, 0.5], ['#e0c080', 16, 6, 0.25]]) { g.globalAlpha = a; g.fillStyle = c; for (let x = o; x < w; x += s) g.fillRect(x, 0, s / 4, h); for (let y = o; y < h; y += s) g.fillRect(0, y, w, s / 4); }
  g.globalAlpha = 1; const n = noise2(15); const im = g.getImageData(0, 0, w, h); for (let i = 0; i < im.data.length; i += 4) { const x = (i / 4) % w, y = (i / 4 / w) | 0, k = 0.85 + 0.15 * ((x + y) % 2) - 0.12 * fbm(x / w, y / h, 4, 3, n); im.data[i] *= k; im.data[i + 1] *= k; im.data[i + 2] *= k; } g.putImageData(im, 0, 0);
});
tile('quilt', 2, 2, 0.02, (g, w, h, r) => { g.fillStyle = '#e8e2d2'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(120,140,170,.45)'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 5, h); g.strokeStyle = 'rgba(90,80,60,.35)'; g.lineWidth = 1.5; for (let i = -h; i < w; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); } blotches(g, w, h, r, 5, 'rgba(170,130,60,A)', 14, 40, 0.35); blotches(g, w, h, r, 3, 'rgba(90,30,20,A)', 6, 16, 0.3); });
tile('glass', 1, 2, 1, (g, w, h) => { g.fillStyle = grad(g, 0, 0, w, 0, [[0, '#9aa0a0'], [0.18, '#e8f0f0'], [0.3, '#a0a8a8'], [0.7, '#8a9090'], [0.82, '#c8d0d0'], [1, '#8a9090']]); g.fillRect(0, 0, w, h); });
tile('paper', 1, 1, 0.05, (g, w, h, r) => { g.fillStyle = '#ece6d6'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,110,90,.35)'; g.lineWidth = 0.6; for (let y = 1; y < h; y += 2.2) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + (r() - 0.5)); g.stroke(); } });
tile('stone', 2, 2, 0.06, (g, w, h, r) => { const n = noise2(16); pixels(g, w, h, (u, v) => { const k = 100 + 70 * fbm(u, v, 4, 5, n) + (n(u * 100, v * 100, 100) > 0.85 ? 30 : 0); return [k, k * 0.97, k * 0.92]; }); });
tile('concrete', 2, 2, 0.05, (g, w, h, r) => { const n = noise2(17); pixels(g, w, h, (u, v) => { const k = 160 + 45 * fbm(u, v, 4, 5, n) - (n(u * 140, v * 140, 140) > 0.86 ? 40 : 0); return [k, k, k * 0.97]; }); blotches(g, w, h, r, 8, 'rgba(60,55,50,A)', 10, 40, 0.2); });
tile('tread', 2, 1, 0.1, (g, w, h) => { g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h); g.fillStyle = '#3a3a3a'; for (let x = 0; x < w; x += 10) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 6, h * 0.45); g.lineTo(x, h); g.lineTo(x + 3, h); g.lineTo(x + 9, h * 0.45); g.lineTo(x + 3, 0); g.fill(); } g.fillRect(0, h * 0.3, w, 2); g.fillRect(0, h * 0.68, w, 2); });
tile('grille', 1, 1, 0.2, (g, w, h) => { g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1a1a'; for (let y = 2; y < h; y += 4) for (let x = (y / 4 & 1) * 2 + 1; x < w; x += 4) { g.beginPath(); g.arc(x, y, 1.2, 0, TAU); g.fill(); } });
tile('slots', 1, 1, 0.2, (g, w, h) => { g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, w, h); g.fillStyle = '#151515'; for (let y = 4; y < h - 2; y += 6) rrect(g, 6, y, w - 12, 3, 1.5), g.fill(); });
tile('foil', 1, 1, 0.7, (g, w, h, r) => { g.fillStyle = '#b8bcc0'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(90,90,95,.5)'; g.lineWidth = 0.7; for (let y = 0; y < h; y += 2.5) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } for (let x = 0; x < w; x += 2.5) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } blotches(g, w, h, r, 6, 'rgba(255,255,255,A)', 6, 20, 0.3); });
tile('pegboard', 2, 2, 0.05, (g, w, h, r) => { g.fillStyle = '#b08a5e'; g.fillRect(0, 0, w, h); const n = noise2(18); const im = g.getImageData(0, 0, w, h); for (let i = 0; i < im.data.length; i += 4) { const x = (i / 4) % w, y = (i / 4 / w) | 0, k = 0.9 + 0.1 * fbm(x / w, y / h, 4, 3, n); im.data[i] *= k; im.data[i + 1] *= k; im.data[i + 2] *= k; } g.putImageData(im, 0, 0); g.fillStyle = '#2a1e14'; for (let y = 4; y < h; y += 8) for (let x = 4; x < w; x += 8) { g.beginPath(); g.arc(x, y, 1.4, 0, TAU); g.fill(); } });

// ---- labels (printed, drawn in full colour; parts that use them stay untinted)
const label = (name, cw, ch, spec, draw) => tile(name, cw, ch, spec, draw);
label('l_soup', 2, 1, 0.45, (g, w, h) => { g.fillStyle = '#c4161c'; g.fillRect(0, 0, w, h * 0.5); g.fillStyle = '#f3efe6'; g.fillRect(0, h * 0.5, w, h * 0.5); g.fillStyle = '#d4a84a'; g.fillRect(0, h * 0.48, w, 3); text(g, 'Harvest', w * 0.3, h * 0.25, 15, '#fff', { font: SERIF, style: 'italic' }); text(g, 'TOMATO', w * 0.3, h * 0.65, 12, '#c4161c', { max: w * 0.5 }); text(g, 'SOUP', w * 0.3, h * 0.83, 10, '#c4161c'); text(g, 'Harvest', w * 0.8, h * 0.25, 15, '#fff', { font: SERIF, style: 'italic' }); g.fillStyle = '#d4a84a'; g.beginPath(); g.arc(w * 0.8, h * 0.72, 8, 0, TAU); g.fill(); });
label('l_beans', 2, 1, 0.45, (g, w, h) => { g.fillStyle = '#1f4f2a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9d9a0'; g.fillRect(0, h * 0.2, w, h * 0.6); g.fillStyle = '#7a3a1a'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(w * 0.62 + (i % 3) * 9, h * 0.38 + (i / 3 | 0) * 8, 4.5, 3, 0.4, 0, TAU); g.fill(); } text(g, 'RANCH', w * 0.25, h * 0.38, 12, '#1f4f2a'); text(g, 'BEANS', w * 0.25, h * 0.62, 12, '#7a3a1a'); text(g, 'RANCH', w * 0.85, h * 0.1, 8, '#e9d9a0'); });
label('l_soda', 2, 1, 0.8, (g, w, h) => { g.fillStyle = '#b3121c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, h * 0.75); g.bezierCurveTo(w * 0.3, h * 0.5, w * 0.6, h * 0.95, w, h * 0.65); g.stroke(); text(g, 'FIZZ', w * 0.25, h * 0.4, 16, '#fff', { style: 'italic' }); text(g, 'COLA', w * 0.75, h * 0.35, 13, '#fff', { style: 'italic' }); g.fillStyle = '#ddd'; g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3); });
label('l_jar', 1, 1, 0.1, (g, w, h) => { g.fillStyle = '#efe6cc'; g.fillRect(0, 0, w, h); g.strokeStyle = '#9a7a4a'; g.lineWidth = 1; g.strokeRect(3, 3, w - 6, h - 6); text(g, 'Peaches', w / 2, h * 0.38, 12, '#3a2a6a', { font: HAND, weight: 'normal' }); text(g, "Aug '87", w / 2, h * 0.66, 10, '#3a2a6a', { font: HAND, weight: 'normal' }); });
label('l_bottle', 1, 1, 0.2, (g, w, h) => { g.fillStyle = '#e8dcb8'; g.fillRect(0, 0, w, h); g.fillStyle = '#7a1a14'; g.fillRect(0, h * 0.1, w, 4); g.fillRect(0, h * 0.85, w, 4); text(g, 'OLD', w / 2, h * 0.35, 11, '#2a1a10', { font: SERIF }); text(g, 'RIVER', w / 2, h * 0.55, 13, '#7a1a14', { font: SERIF }); text(g, 'LAGER', w / 2, h * 0.72, 8, '#2a1a10'); });
label('l_bleach', 1, 1, 0.3, (g, w, h) => { g.fillStyle = '#f4f6f8'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d5fb0'; g.beginPath(); g.ellipse(w / 2, h * 0.42, w * 0.42, h * 0.22, 0, 0, TAU); g.fill(); text(g, 'BLEACH', w / 2, h * 0.42, 12, '#fff'); text(g, 'REGULAR', w / 2, h * 0.75, 8, '#1d5fb0'); g.fillStyle = '#e0a000'; g.fillRect(4, h - 10, w - 8, 5); });
label('l_soap', 1, 1, 0.3, (g, w, h) => { g.fillStyle = '#f08a10'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, h * 0.45, w * 0.3, 0, TAU); g.fill(); g.fillStyle = '#1a6ac0'; g.beginPath(); g.arc(w / 2, h * 0.45, w * 0.22, 0, TAU); g.fill(); text(g, 'SUDZ', w / 2, h * 0.45, 12, '#fff'); text(g, 'ULTRA', w / 2, h * 0.86, 9, '#fff'); });
label('l_oil', 1, 1, 0.3, (g, w, h) => { g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8c010'; g.fillRect(0, h * 0.25, w, h * 0.3); text(g, 'MOTOR OIL', w / 2, h * 0.4, 9, '#1a1a1a'); text(g, '10W-30', w / 2, h * 0.72, 11, '#e8c010'); });
label('l_paint', 2, 1, 0.35, (g, w, h) => { g.fillStyle = '#f5f3ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#1e3f7a'; g.fillRect(0, 0, w, h * 0.32); text(g, 'VALLEY PAINTS', w * 0.5, h * 0.17, 11, '#fff'); g.fillStyle = '#8a9a6a'; g.fillRect(w * 0.08, h * 0.42, w * 0.22, h * 0.4); text(g, 'Interior Latex', w * 0.62, h * 0.48, 9, '#1e3f7a', { style: 'italic' }); text(g, 'EGGSHELL', w * 0.62, h * 0.7, 9, '#333'); g.fillStyle = '#c8a040'; g.fillRect(0, h * 0.9, w, 3); g.fillStyle = 'rgba(138,154,106,.8)'; g.beginPath(); g.moveTo(w * 0.35, 0); g.lineTo(w * 0.37, h * 0.6); g.lineTo(w * 0.39, 0); g.fill(); });
label('l_spray', 2, 1, 0.7, (g, w, h) => { g.fillStyle = '#1b1b1d'; g.fillRect(0, 0, w, h); g.fillStyle = '#d81e1e'; g.fillRect(0, h * 0.55, w, h * 0.12); text(g, 'PRO', w * 0.3, h * 0.25, 12, '#fff', { style: 'italic' }); text(g, 'SPRAY ENAMEL', w * 0.3, h * 0.45, 8, '#ddd'); text(g, 'GLOSS', w * 0.3, h * 0.82, 9, '#fff'); text(g, '⚠', w * 0.78, h * 0.3, 14, '#e8c010'); });
label('l_cereal', 2, 2, 0.15, (g, w, h) => { g.fillStyle = '#f2b81c'; g.fillRect(0, 0, w, h); g.fillStyle = '#d2281c'; g.fillRect(0, 0, w, h * 0.3); text(g, "CRUNCH-O's", w / 2, h * 0.15, 18, '#fff', { stroke: '#7a1010', sw: 3, max: w * 0.92 }); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(w / 2, h * 0.68, w * 0.36, h * 0.2, 0, 0, TAU); g.fill(); g.fillStyle = '#d88a1c'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(w * 0.3 + (i % 3) * 22, h * 0.6 + (i / 3 | 0) * 9, 6, 0, TAU); g.fill(); } g.fillStyle = '#2a6ad0'; g.fillRect(w * 0.08, h * 0.36, w * 0.3, 14); text(g, 'NEW!', w * 0.23, h * 0.36 + 7, 11, '#fff'); });
label('l_flakes', 2, 2, 0.15, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a7a3a'; g.fillRect(0, 0, w, h * 0.12); g.fillRect(0, h * 0.88, w, h * 0.12); text(g, 'Honey', w / 2, h * 0.24, 18, '#c8501c', { font: SERIF, style: 'italic' }); text(g, 'FLAKES', w / 2, h * 0.4, 20, '#2a7a3a'); g.fillStyle = '#e8b040'; g.beginPath(); g.arc(w / 2, h * 0.66, w * 0.22, 0, TAU); g.fill(); g.fillStyle = '#f8f0e0'; g.beginPath(); g.arc(w / 2, h * 0.66, w * 0.15, 0, TAU); g.fill(); });
label('l_box', 2, 2, 0.04, (g, w, h, r) => {   // four marker-pen box labels, one per quarter
  g.fillStyle = 'rgba(0,0,0,0)'; const words = [['XMAS', 'DECOR'], ['TOYS', 'kids rm'], ['TAXES', "98-04"], ['KITCHEN', 'misc']];
  for (let q = 0; q < 4; q++) { const ox = (q & 1) * w / 2, oy = (q >> 1) * h / 2; g.fillStyle = '#c49866'; g.fillRect(ox, oy, w / 2, h / 2); g.fillStyle = 'rgba(230,220,190,.6)'; g.fillRect(ox, oy + h / 4 - 5, w / 2, 10); text(g, words[q][0], ox + w / 4, oy + h * 0.16, 13, '#151515', { font: HAND, rot: (r() - 0.5) * 0.2, max: w * 0.45 }); text(g, words[q][1], ox + w / 4, oy + h * 0.38, 9, '#151515', { font: HAND, weight: 'normal' }); }
});
label('l_tool', 2, 1, 0.3, (g, w, h) => { g.fillStyle = '#f2b705'; g.fillRect(0, 0, w, h); g.fillStyle = '#121212'; g.fillRect(0, h * 0.62, w, h * 0.38); text(g, 'RUFFTECH', w / 2, h * 0.32, 16, '#121212', { style: 'italic', max: w * 0.9 }); text(g, '20V MAX', w / 2, h * 0.81, 10, '#f2b705'); });
label('l_batt', 1, 1, 0.3, (g, w, h) => { g.fillStyle = '#151515'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2b705'; g.fillRect(0, 0, w, h * 0.35); text(g, '20V', w / 2, h * 0.18, 12, '#111'); text(g, '5.0Ah', w / 2, h * 0.55, 10, '#f2b705'); for (let i = 0; i < 4; i++) { g.fillStyle = i < 3 ? '#3ad04a' : '#333'; g.fillRect(10 + i * 11, h * 0.78, 8, 4); } });
label('l_ext', 1, 2, 0.4, (g, w, h) => { g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); text(g, 'FIRE', w / 2, 14, 11, '#c4161c'); text(g, 'EXTINGUISHER', w / 2, 27, 6, '#c4161c'); g.fillStyle = '#222'; for (let i = 0; i < 9; i++) g.fillRect(6, 40 + i * 8, w - 12 - (i % 3) * 8, 2); for (const [x, c] of [[12, '#1a7a2a'], [32, '#1a4ab0'], [52, '#c4a010']]) { g.fillStyle = c; g.fillRect(x - 8, h - 28, 16, 16); } });
label('l_propane', 1, 1, 0.3, (g, w, h) => { g.fillStyle = '#f0f0ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#c4161c'; g.beginPath(); g.moveTo(w / 2, 6); g.lineTo(w - 8, h / 2); g.lineTo(w / 2, h - 6); g.lineTo(8, h / 2); g.fill(); text(g, 'PROPANE', w / 2, h / 2, 9, '#fff'); });
label('l_gas', 1, 1, 0.3, (g, w, h) => { g.fillStyle = '#e8c010'; g.fillRect(0, 0, w, h); text(g, 'GASOLINE', w / 2, h * 0.3, 9, '#111'); text(g, 'DANGER', w / 2, h * 0.55, 8, '#c4161c'); text(g, 'FLAMMABLE', w / 2, h * 0.75, 7, '#111'); });
label('l_carbatt', 2, 1, 0.3, (g, w, h) => { g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8281c'; g.fillRect(0, 0, w, h * 0.28); text(g, 'DURA-START', w / 2, h * 0.14, 11, '#fff'); text(g, '650 CCA', w / 2, h * 0.55, 13, '#eee'); text(g, '12V', w / 2, h * 0.82, 10, '#d8281c'); });
label('l_tv', 1, 1, 0.9, (g, w, h) => { g.fillStyle = grad(g, 0, 0, w, h, [[0, '#2a322e'], [0.5, '#141a18'], [1, '#0a0c0c']]); g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.ellipse(w * 0.32, h * 0.28, w * 0.3, h * 0.14, -0.5, 0, TAU); g.fill(); });
label('l_radio', 2, 1, 0.3, (g, w, h) => { g.fillStyle = '#d8cfb8'; g.fillRect(0, 0, w, h); g.fillStyle = '#3a2a1a'; for (let y = 6; y < h - 4; y += 3) g.fillRect(6, y, w * 0.45, 1.6); g.fillStyle = '#efe4c0'; g.fillRect(w * 0.55, 8, w * 0.4, h * 0.45); g.strokeStyle = '#3a2a1a'; g.lineWidth = 0.8; for (let i = 0; i < 14; i++) { const x = w * 0.57 + i * (w * 0.36 / 13); g.beginPath(); g.moveTo(x, 10); g.lineTo(x, i % 2 ? 14 : 18); g.stroke(); } text(g, '88  92  96  100  104', w * 0.75, 26, 6, '#3a2a1a', { weight: 'normal' }); g.fillStyle = '#c4161c'; g.fillRect(w * 0.7, 9, 1.5, h * 0.42); text(g, 'MAESTRO', w * 0.75, h * 0.82, 8, '#3a2a1a', { font: SERIF }); });
label('l_clock', 1, 1, 0.5, (g, w, h) => { g.fillStyle = '#f4f0e4'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; text(g, String(i || 12), w / 2 + Math.sin(a) * w * 0.38, h / 2 - Math.cos(a) * h * 0.38, 8, '#111'); } g.strokeStyle = '#111'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + 12, h / 2 - 8); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 - 4, h / 2 - 22); g.stroke(); g.strokeStyle = '#c4161c'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + 6, h / 2 + 22); g.stroke(); });
label('l_photo', 1, 1, 0.6, (g, w, h, r) => { g.fillStyle = grad(g, 0, 0, 0, h, [[0, '#b8a888'], [1, '#6a5a44']]); g.fillRect(0, 0, w, h); g.fillStyle = '#3a2e22'; for (const [x, s] of [[0.3, 1], [0.55, 1.15], [0.75, 0.7]]) { g.beginPath(); g.arc(w * x, h * (0.42 + (1 - s) * 0.2), 6 * s, 0, TAU); g.fill(); g.beginPath(); g.ellipse(w * x, h * 0.85, 9 * s, 16 * s, 0, PI, 0); g.fill(); } g.fillStyle = 'rgba(240,230,200,.35)'; g.fillRect(0, 0, w, h); blotches(g, w, h, r, 4, 'rgba(90,60,30,A)', 6, 20, 0.4); g.strokeStyle = '#f0e8d8'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4); });
label('l_tape', 1, 1, 0.5, (g, w, h) => { g.fillStyle = '#f2b705'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.3, 0, TAU); g.fill(); text(g, '25FT', w / 2, h / 2, 11, '#f2b705'); });
label('l_socket', 2, 1, 0.4, (g, w, h) => { g.fillStyle = '#b0161c'; g.fillRect(0, 0, w, h); text(g, 'MECH-PRO', w / 2, h * 0.35, 14, '#fff', { style: 'italic' }); text(g, '40 PC SOCKET SET', w / 2, h * 0.7, 8, '#fff'); });
label('l_breaker', 2, 2, 0.3, (g, w, h) => { g.fillStyle = '#8a8e92'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2c2e'; g.fillRect(w * 0.3, 6, w * 0.4, h - 12); for (let i = 0; i < 12; i++) for (const s of [0, 1]) { const x = w * 0.31 + s * w * 0.2, y = 9 + i * ((h - 18) / 12); g.fillStyle = '#d8d8d4'; g.fillRect(x, y, w * 0.18, 7); g.fillStyle = '#222'; g.fillRect(x + (i * 7 + s * 3) % 2 * 6 + 4, y + 2, 6, 3); } g.fillStyle = '#f4f0e0'; g.fillRect(4, 8, w * 0.24, h - 16); g.fillRect(w * 0.74, 8, w * 0.22, h - 16); for (let i = 0; i < 12; i++) { g.fillStyle = '#444'; g.fillRect(7, 12 + i * 9, 12 + (i * 37 % 14), 1.5); g.fillRect(w * 0.76, 12 + i * 9, 10 + (i * 23 % 14), 1.5); } });
label('l_furnace', 1, 1, 0.2, (g, w, h) => { g.fillStyle = '#e8e4d8'; g.fillRect(0, 0, w, h); text(g, 'COMFORT-AIRE', w / 2, 10, 7, '#1e3f7a'); g.fillStyle = '#333'; for (let i = 0; i < 8; i++) g.fillRect(6, 20 + i * 5, w - 12 - (i % 3) * 9, 1.5); g.fillStyle = '#c4161c'; g.fillRect(6, h - 12, w - 12, 6); });
label('l_heater', 1, 2, 0.2, (g, w, h) => { g.fillStyle = '#f2d21a'; g.fillRect(0, 0, w, h); text(g, 'ENERGY', w / 2, 10, 9, '#111'); text(g, 'GUIDE', w / 2, 22, 9, '#111'); g.fillStyle = '#111'; g.fillRect(6, 34, w - 12, 2); text(g, '$412', w / 2, 52, 13, '#111'); g.fillRect(8, 70, w - 16, 6); g.fillStyle = '#f2d21a'; g.fillRect(8 + (w - 16) * 0.6, 69, 4, 8); for (let i = 0; i < 5; i++) { g.fillStyle = '#333'; g.fillRect(6, 88 + i * 6, w - 12 - i * 5, 1.5); } });
label('l_washer', 2, 1, 0.3, (g, w, h) => { g.fillStyle = '#ecebe6'; g.fillRect(0, 0, w, h); for (const x of [0.15, 0.85]) { g.fillStyle = '#c8c8c4'; g.beginPath(); g.arc(w * x, h / 2, 12, 0, TAU); g.fill(); g.fillStyle = '#222'; g.fillRect(w * x - 1, h / 2 - 11, 2, 8); } g.fillStyle = '#5a6a7a'; g.fillRect(w * 0.32, h * 0.25, w * 0.36, h * 0.5); text(g, 'HEAVY DUTY', w / 2, h * 0.5, 8, '#e8e8e8'); g.strokeStyle = '#555'; g.lineWidth = 0.6; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.beginPath(); g.moveTo(w * 0.15 + Math.sin(a) * 14, h / 2 - Math.cos(a) * 14); g.lineTo(w * 0.15 + Math.sin(a) * 17, h / 2 - Math.cos(a) * 17); g.stroke(); } });
label('l_plate', 1, 1, 0.6, (g, w, h) => { g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a3a8a'; text(g, 'RUF-D0G', w / 2, h * 0.52, 14, '#1a3a8a', { max: w * 0.9 }); text(g, 'CARCER STATE', w / 2, h * 0.2, 6, '#8a1a1a'); g.strokeStyle = '#1a3a8a'; g.lineWidth = 1.5; g.strokeRect(2, 2, w - 4, h - 4); });
label('l_mug', 2, 1, 0.6, (g, w, h) => { g.fillStyle = '#f6f4ef'; g.fillRect(0, 0, w, h); text(g, "WORLD'S", w * 0.3, h * 0.3, 10, '#1a3a8a'); text(g, 'BEST DAD', w * 0.3, h * 0.6, 12, '#c4161c'); g.fillStyle = '#1a3a8a'; g.fillRect(0, h - 6, w, 3); });
label('l_willow', 1, 1, 0.6, (g, w, h) => { g.fillStyle = '#f6f6f2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2a4a9a'; g.lineWidth = 1.5; for (let x = 0; x < w; x += 8) { g.beginPath(); g.arc(x + 4, h * 0.5, 3.5, 0, TAU); g.stroke(); } g.fillStyle = '#2a4a9a'; g.fillRect(0, 2, w, 2); g.fillRect(0, h - 4, w, 2); });
label('l_game1', 2, 2, 0.35, (g, w, h) => { g.fillStyle = '#1a3a7a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8c040'; g.beginPath(); g.moveTo(w * 0.2, h * 0.85); g.lineTo(w * 0.2, h * 0.45); g.lineTo(w * 0.35, h * 0.35); g.lineTo(w * 0.5, h * 0.45); g.lineTo(w * 0.65, h * 0.3); g.lineTo(w * 0.8, h * 0.45); g.lineTo(w * 0.8, h * 0.85); g.fill(); text(g, 'CASTLE', w / 2, h * 0.12, 20, '#fff', { stroke: '#000', sw: 3 }); text(g, 'QUEST', w / 2, h * 0.26, 16, '#e8c040', { stroke: '#000', sw: 3 }); text(g, 'Ages 8+', w * 0.85, h * 0.95, 7, '#fff'); });
label('l_game2', 2, 2, 0.35, (g, w, h) => { g.fillStyle = '#c84a1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2e0b0'; g.beginPath(); g.arc(w / 2, h * 0.6, w * 0.3, 0, TAU); g.fill(); g.fillStyle = '#5a3a1a'; g.fillRect(w * 0.38, h * 0.52, w * 0.24, h * 0.16); g.fillStyle = '#e8c040'; g.fillRect(w * 0.4, h * 0.5, w * 0.2, 4); text(g, "PIRATE'S", w / 2, h * 0.14, 16, '#fff', { stroke: '#3a1a0a', sw: 3 }); text(g, 'GOLD', w / 2, h * 0.3, 22, '#f2d040', { stroke: '#3a1a0a', sw: 3 }); });
label('l_game3', 2, 2, 0.35, (g, w, h) => { g.fillStyle = '#2a1a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a3a5a'; g.fillRect(w * 0.25, h * 0.4, w * 0.5, h * 0.45); g.fillStyle = '#f2e060'; for (let i = 0; i < 6; i++) g.fillRect(w * 0.3 + (i % 3) * w * 0.15, h * 0.48 + (i / 3 | 0) * h * 0.18, 8, 10); g.fillStyle = '#4a3a5a'; g.beginPath(); g.moveTo(w * 0.2, h * 0.42); g.lineTo(w / 2, h * 0.22); g.lineTo(w * 0.8, h * 0.42); g.fill(); text(g, 'MYSTERY', w / 2, h * 0.1, 16, '#e8e0f0', { font: SERIF }); text(g, 'MANOR', w / 2, h * 0.9, 16, '#e8e0f0', { font: SERIF }); });
label('l_book', 2, 2, 0.2, (g, w, h) => {   // four covers, one per quarter
  const C = [['#7a1a1a', 'THE LONG', 'WINTER'], ['#1a3a5a', 'HOME', 'REPAIR'], ['#2a4a2a', 'FIELD', 'GUIDE'], ['#3a2a1a', 'HOLY', 'BIBLE']];
  for (let q = 0; q < 4; q++) { const ox = (q & 1) * w / 2, oy = (q >> 1) * h / 2, W = w / 2, H = h / 2; g.fillStyle = C[q][0]; g.fillRect(ox, oy, W, H); g.strokeStyle = '#c8a040'; g.lineWidth = 1; g.strokeRect(ox + 4, oy + 4, W - 8, H - 8); text(g, C[q][1], ox + W / 2, oy + H * 0.35, 9, '#e8d090', { font: SERIF, max: W - 10 }); text(g, C[q][2], ox + W / 2, oy + H * 0.55, 9, '#e8d090', { font: SERIF, max: W - 10 }); }
});
label('l_mag', 2, 2, 0.5, (g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, [[0, '#6a8ab0'], [1, '#c8a080']]); g.fillRect(0, 0, w, h); g.fillStyle = '#3a2a2a'; g.beginPath(); g.ellipse(w * 0.55, h * 0.75, w * 0.25, h * 0.32, 0, PI, 0); g.fill(); g.beginPath(); g.arc(w * 0.55, h * 0.4, 14, 0, TAU); g.fill(); text(g, 'MECHANIX', w / 2, h * 0.1, 20, '#d81e1e', { max: w * 0.95 }); text(g, 'FIX ANYTHING', w * 0.25, h * 0.5, 8, '#fff', { max: w * 0.4 }); text(g, '$2.95', w * 0.12, h * 0.94, 7, '#fff'); });
label('l_abc', 2, 2, 0.15, (g, w, h) => { const L = ['A', 'B', 'C', 'D'], C = ['#c4161c', '#1a5ab0', '#1a8a3a', '#e8a010']; for (let q = 0; q < 4; q++) { const ox = (q & 1) * w / 2, oy = (q >> 1) * h / 2; g.fillStyle = '#efdcb0'; g.fillRect(ox, oy, w / 2, h / 2); g.strokeStyle = C[q]; g.lineWidth = 3; g.strokeRect(ox + 4, oy + 4, w / 2 - 8, h / 2 - 8); text(g, L[q], ox + w / 4, oy + h / 4 + 2, 36, C[q], { font: SERIF }); } });
label('l_drum', 2, 1, 0.4, (g, w, h) => { g.fillStyle = '#d81e1e'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f0e0'; g.beginPath(); for (let x = 0; x <= w; x += 16) { g.lineTo(x, h * 0.15); g.lineTo(x + 8, h * 0.85); } g.lineTo(w, h * 0.15); g.lineTo(w, h * 0.15); g.lineTo(w, 0); g.lineTo(0, 0); g.fill(); g.strokeStyle = '#e8c040'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= w; x += 16) { g.lineTo(x, h * 0.15); g.lineTo(x + 8, h * 0.85); } g.stroke(); });
label('l_jack', 1, 1, 0.3, (g, w, h) => { g.fillStyle = '#1a5ab0'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8c010'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) { g.beginPath(); g.arc(8 + i * 16, 8 + j * 16, 5, 0, TAU); g.fill(); } g.fillStyle = '#d81e1e'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4); text(g, '?', w / 2, h / 2, 24, '#fff', { stroke: '#d81e1e', sw: 3 }); });
label('l_robot', 1, 1, 0.5, (g, w, h) => { g.fillStyle = '#b8bcc4'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1a1a'; g.fillRect(8, 10, w - 16, h * 0.4); g.fillStyle = '#e83a1a'; g.beginPath(); g.arc(w * 0.35, h * 0.32, 5, 0, TAU); g.arc(w * 0.65, h * 0.32, 5, 0, TAU); g.fill(); g.fillStyle = '#333'; for (let i = 0; i < 5; i++) g.fillRect(14 + i * 8, h * 0.72, 5, 8); });
label('l_trail', 2, 1, 0.05, (g, w, h, r) => { woodTile(g, w, h, r, [150, 110, 70], [100, 70, 40], 0); g.fillStyle = '#f0e8d0'; text(g, 'LAKE TRAIL  →', w / 2, h * 0.36, 14, '#f0e8d0', { max: w * 0.9 }); text(g, 'CAMP 2 mi', w / 2, h * 0.72, 11, '#f0e8d0'); });
label('l_news', 1, 1, 0.3, (g, w, h) => { g.fillStyle = '#e8e4da'; g.fillRect(0, 0, w, h); text(g, 'DAILY', w / 2, 10, 10, '#111', { font: SERIF }); text(g, 'NEWS', w / 2, 22, 12, '#111', { font: SERIF }); g.fillStyle = '#333'; for (let i = 0; i < 8; i++) g.fillRect(5 + (i % 2) * 28, 32 + (i >> 1) * 7, 24, 2); text(g, '50¢', w / 2, h - 7, 8, '#c4161c'); });
label('l_mail', 1, 1, 0.3, (g, w, h) => { g.fillStyle = '#1a3a7a'; g.fillRect(0, 0, w, h); text(g, 'MAIL', w / 2, h * 0.3, 16, '#fff'); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.strokeRect(10, h * 0.55, w - 20, h * 0.28); g.beginPath(); g.moveTo(10, h * 0.55); g.lineTo(w / 2, h * 0.72); g.lineTo(w - 10, h * 0.55); g.stroke(); });
label('l_phone', 1, 2, 0.5, (g, w, h) => { g.fillStyle = '#9aa0a6'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a3a7a'; g.fillRect(0, 0, w, 18); text(g, 'PHONE', w / 2, 9, 10, '#fff'); g.fillStyle = '#d8dade'; for (let i = 0; i < 12; i++) { g.fillRect(14 + (i % 3) * 14, 56 + (i / 3 | 0) * 12, 10, 8); } g.fillStyle = '#222'; g.fillRect(w * 0.7, 26, 4, 14); g.fillStyle = '#f0f0e8'; g.fillRect(8, 26, w * 0.5, 22); for (let i = 0; i < 4; i++) g.fillRect(10, 30 + i * 4, w * 0.4, 1); g.fillStyle = '#222'; g.fillRect(14, h - 20, w - 28, 8); });
label('l_ad', 2, 2, 0.6, (g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, [[0, '#0a1a3a'], [1, '#3a1a4a']]); g.fillRect(0, 0, w, h); g.fillStyle = '#f2d040'; g.beginPath(); g.arc(w * 0.5, h * 0.45, w * 0.22, 0, TAU); g.fill(); g.fillStyle = '#c4161c'; g.fillRect(w * 0.36, h * 0.38, w * 0.28, h * 0.18); text(g, 'GORE LAB', w / 2, h * 0.12, 20, '#fff', { stroke: '#c4161c', sw: 3 }); text(g, 'NOW IN VR', w / 2, h * 0.82, 12, '#f2d040'); });
label('l_dump', 2, 1, 0.2, (g, w, h) => { g.fillStyle = 'rgba(0,0,0,0)'; g.fillStyle = '#2e5a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f0f0e8'; g.fillRect(w * 0.1, h * 0.2, w * 0.8, h * 0.6); text(g, 'NO DUMPING', w / 2, h * 0.38, 11, '#c4161c'); text(g, 'CITY WASTE CO.', w / 2, h * 0.62, 8, '#111'); });
label('l_hazard', 2, 1, 0.3, (g, w, h) => { g.fillStyle = '#f0f0ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#e86a10'; for (let x = -h; x < w; x += 20) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 10, h); g.lineTo(x + 10 + h, 0); g.lineTo(x + h, 0); g.fill(); } });
label('l_window', 2, 1, 0.9, (g, w, h, r) => {   // grimy basement window with the night behind it
  g.fillStyle = grad(g, 0, 0, 0, h, [[0, '#d8e0ec'], [0.6, '#9aa8bc'], [1, '#5a6478']]); g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(30,40,20,.55)'; for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(r() * w, h - r() * 14, 4 + r() * 10, 3 + r() * 6, 0, 0, TAU); g.fill(); }
  blotches(g, w, h, r, 16, 'rgba(70,60,40,A)', 6, 26, 0.35); scratches(g, w, h, r, 40, '#3a3a30', 10, 0.25);
  g.strokeStyle = 'rgba(240,240,240,.5)'; g.lineWidth = 0.5; for (let i = 0; i < 7; i++) { const a = i / 7 * PI / 2; g.beginPath(); g.moveTo(w, 0); g.lineTo(w - Math.cos(a) * 40, Math.sin(a) * 40); g.stroke(); } for (let k = 1; k < 6; k++) { g.beginPath(); for (let i = 0; i <= 7; i++) { const a = i / 7 * PI / 2; g.lineTo(w - Math.cos(a) * k * 7, Math.sin(a) * k * 7); } g.stroke(); }
});
label('l_detergent', 1, 1, 0.3, (g, w, h) => { g.fillStyle = '#1a6ac0'; g.fillRect(0, 0, w, h); g.fillStyle = '#f08a10'; g.beginPath(); g.moveTo(0, h * 0.7); g.bezierCurveTo(w * 0.3, h * 0.45, w * 0.6, h * 0.95, w, h * 0.6); g.lineTo(w, h); g.lineTo(0, h); g.fill(); text(g, 'TIDAL', w / 2, h * 0.28, 13, '#fff'); text(g, 'WAVE', w / 2, h * 0.48, 11, '#e8f0ff'); });

// lay out the atlas once (painting waits until the material is first asked for)
(function layout() {
  const G = AW / CELL, used = new Uint8Array(G * G);
  const order = TILE_DEFS.slice().sort((a, b) => b.cw * b.ch - a.cw * a.ch);
  for (const t of order) {
    let done = false;
    for (let y = 0; y + t.ch <= G && !done; y++) for (let x = 0; x + t.cw <= G && !done; x++) {
      let free = true; for (let j = 0; j < t.ch && free; j++) for (let i = 0; i < t.cw; i++) if (used[(y + j) * G + x + i]) { free = false; break; }
      if (!free) continue;
      for (let j = 0; j < t.ch; j++) for (let i = 0; i < t.cw; i++) used[(y + j) * G + x + i] = 1;
      const px = x * CELL, py = y * CELL, w = t.cw * CELL, h = t.ch * CELL;
      TILES[t.name] = { ...t, px, py, w, h, u0: (px + PAD) / AW, u1: (px + w - PAD) / AW, v1: 1 - (py + PAD) / AW, v0: 1 - (py + h - PAD) / AW };
      done = true;
    }
    if (!done) throw new Error('prop atlas full at ' + t.name);
  }
})();

let ATLAS = null;
function paintAtlas() {
  if (ATLAS) return ATLAS;
  const c = document.createElement('canvas'); c.width = c.height = AW;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#808080'; g.fillRect(0, 0, AW, AW);
  for (const t of Object.values(TILES)) {
    const w = t.w - PAD * 2, h = t.h - PAD * 2, tc = document.createElement('canvas'); tc.width = w; tc.height = h;
    const tg = tc.getContext('2d', { willReadFrequently: true }); t.draw(tg, w, h, rng(t.name.length * 7919 + t.px * 31 + t.py));
    // the picture, then its edge pixels stretched into the gutter so mipmaps don't bleed
    g.drawImage(tc, 0, 0, w, 1, t.px + PAD, t.py, w, PAD); g.drawImage(tc, 0, h - 1, w, 1, t.px + PAD, t.py + t.h - PAD, w, PAD);
    g.drawImage(tc, 0, 0, 1, h, t.px, t.py + PAD, PAD, h); g.drawImage(tc, w - 1, 0, 1, h, t.px + t.w - PAD, t.py + PAD, PAD, h);
    g.drawImage(tc, t.px + PAD, t.py + PAD);
  }
  // shine map: half size, grey picture times how shiny each tile is
  const S = AW / 2, sc = document.createElement('canvas'); sc.width = sc.height = S;
  const sg = sc.getContext('2d', { willReadFrequently: true }); sg.drawImage(c, 0, 0, S, S);
  const im = sg.getImageData(0, 0, S, S), d = im.data, lv = new Float32Array(S * S);
  for (const t of Object.values(TILES)) for (let y = t.py / 2; y < (t.py + t.h) / 2; y++) for (let x = t.px / 2; x < (t.px + t.w) / 2; x++) lv[y * S + x] = t.spec;
  for (let i = 0, p = 0; i < d.length; i += 4, p++) { const k = (d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15) / 255, s = lv[p] * (0.55 + 0.6 * k) * 255; d[i] = d[i + 1] = d[i + 2] = Math.min(255, s); }
  sg.putImageData(im, 0, 0);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const spec = new THREE.CanvasTexture(sc); spec.anisotropy = 2;
  // something dim for the shiny bits to reflect: a dark room with a bulb overhead and a light window
  const face = (fn) => { const f = document.createElement('canvas'); f.width = f.height = 32; const q = f.getContext('2d'); fn(q); return f; };
  const side = (spot) => face(q => { q.fillStyle = grad(q, 0, 0, 0, 32, [[0, '#c8c4bc'], [0.45, '#7a766e'], [0.55, '#4a4640'], [1, '#2a2826']]); q.fillRect(0, 0, 32, 32); if (spot) { q.fillStyle = '#fffaf0'; q.fillRect(spot, 8, 7, 5); } });
  const env = new THREE.CubeTexture([side(6), side(0), face(q => { q.fillStyle = '#9a968e'; q.fillRect(0, 0, 32, 32); const r = q.createRadialGradient(16, 16, 0, 16, 16, 14); r.addColorStop(0, '#ffffff'); r.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = r; q.fillRect(0, 0, 32, 32); }), face(q => { q.fillStyle = '#2a2826'; q.fillRect(0, 0, 32, 32); }), side(20), side(0)]);
  env.colorSpace = THREE.SRGBColorSpace; env.needsUpdate = true;
  ATLAS = { canvas: c, map, spec, env };
  return ATLAS;
}
export const propAtlas = paintAtlas;

let PMAT = null;
// The one material every loose prop is drawn with (lit by the scene's lights).
export function propMaterial() {
  if (!PMAT) { const A = paintAtlas(); PMAT = new THREE.MeshPhongMaterial({ map: A.map, specularMap: A.spec, envMap: A.env, combine: THREE.MultiplyOperation, reflectivity: 0.7, specular: 0x9a9a9a, shininess: 42, vertexColors: true }); }
  return PMAT;
}

// ------------------------------------------------------------------ shapes
// Each returns a non-indexed geometry with position, normal, uv (0..1 within its picture)
// and a 'face' code: 0 side, 1 top, 2 bottom, 3 front (+z), 4 back (-z), 5 +x, 6 -x, 7 a worn edge.
const FK = ['side', 'top', 'bot', 'pz', 'nz', 'px', 'nx', 'edge'];
const _e = new THREE.Euler(), _m = new THREE.Matrix4();
function xf(g, o) {
  if (o.sx || o.sy || o.sz) g.scale(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  if (o.rx || o.ry || o.rz) g.applyMatrix4(_m.makeRotationFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, o.ord || 'XYZ')));
  if (o.x || o.y || o.z) g.translate(o.x || 0, o.y || 0, o.z || 0);
  return g;
}
function geoFrom(pos, nrm, uv, face) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('face', new THREE.Float32BufferAttribute(face, 1));
  return g;
}
// a box with chamfered edges (b = chamfer). Pictures face the right way on every side.
export function boxGeo(w, h, d, b = 0) {
  const H = [w / 2, h / 2, d / 2]; b = Math.min(b, H[0] * 0.45, H[1] * 0.45, H[2] * 0.45);
  const vt = (s, k) => [0, 1, 2].map(a => s[a] * (H[a] - (a === k || b === 0 ? 0 : b)));
  const polys = [], S = [-1, 1], code = (k, s) => [s > 0 ? 5 : 6, s > 0 ? 1 : 2, s > 0 ? 3 : 4][k];
  for (let k = 0; k < 3; k++) for (const sk of S) { const a = (k + 1) % 3, c = (k + 2) % 3, pts = []; for (const [sa, sc] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const s = [0, 0, 0]; s[k] = sk; s[a] = sa; s[c] = sc; pts.push(vt(s, k)); } polys.push([pts, code(k, sk)]); }
  if (b > 0) {
    for (let m = 0; m < 3; m++) { const k1 = (m + 1) % 3, k2 = (m + 2) % 3; for (const s1 of S) for (const s2 of S) { const p = []; for (const sm of S) { const s = [0, 0, 0]; s[m] = sm; s[k1] = s1; s[k2] = s2; p.push(vt(s, k1), vt(s, k2)); } polys.push([[p[0], p[1], p[3], p[2]], 7]); } }
    for (const sx of S) for (const sy of S) for (const sz of S) { const s = [sx, sy, sz]; polys.push([[vt(s, 0), vt(s, 1), vt(s, 2)], 7]); }
  }
  const pos = [], nrm = [], uv = [], face = [], A = new V3(), B = new V3(), C = new V3(), n = new V3();
  const proj = (p, f, nn) => {
    const ax = Math.abs(nn.x), ay = Math.abs(nn.y), az = Math.abs(nn.z), [x, y, z] = p;
    const U = (v, s) => (v + H[s]) / (2 * H[s]);
    if (f === 5 || (f === 7 && ax >= ay && ax >= az && nn.x > 0)) return [1 - U(z, 2), U(y, 1)];
    if (f === 6 || (f === 7 && ax >= ay && ax >= az)) return [U(z, 2), U(y, 1)];
    if (f === 1 || (f === 7 && ay >= az && nn.y > 0)) return [U(x, 0), 1 - U(z, 2)];
    if (f === 2 || (f === 7 && ay >= az)) return [U(x, 0), U(z, 2)];
    if (f === 3 || nn.z > 0) return [U(x, 0), U(y, 1)];
    return [1 - U(x, 0), U(y, 1)];
  };
  for (const [pts, f] of polys) {
    A.fromArray(pts[0]); B.fromArray(pts[1]); C.fromArray(pts[2]);
    n.subVectors(B, A).cross(C.clone().sub(A)).normalize();
    const cen = pts.reduce((s, p) => s.add(new V3(...p)), new V3()).multiplyScalar(1 / pts.length);
    let order = pts; if (n.dot(cen) < 0) { order = pts.slice().reverse(); n.negate(); }
    for (let i = 1; i + 1 < order.length; i++) for (const p of [order[0], order[i], order[i + 1]]) { pos.push(...p); nrm.push(n.x, n.y, n.z); uv.push(...proj(p, f, n)); face.push(f); }
  }
  return geoFrom(pos, nrm, uv, face);
}
// Turned shape: profile [[r, y, picture?, tint?], ...] from the bottom middle round to the top.
// Each band takes the picture/tint of the point it starts at (or the last one given).
// Short bands count as worn edges. Flat bands get a flat (top-down) picture.
export function latheRuns(pts, seg = 16, o = {}) {
  const runs = []; let cur = null, sk = o.skin, tn = o.tint;
  const N = pts.length, nr = [];
  for (let i = 0; i + 1 < N; i++) { const dr = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, dy) || 1; nr.push([dy / l, -dr / l, l]); }
  const R = Math.max(...pts.map(p => p[0]));
  for (let i = 0; i + 1 < N; i++) {
    if (pts[i][2] !== undefined && pts[i][2] !== null) sk = pts[i][2]; if (pts[i][3] !== undefined) tn = pts[i][3];
    const [a, b] = [pts[i], pts[i + 1]], [nx, ny, len] = nr[i];
    if (len < 1e-6 || (a[0] < 1e-6 && b[0] < 1e-6)) continue;
    if (!cur || cur.skin !== sk || cur.tint !== tn) { cur = { skin: sk, tint: tn, bands: [], len: 0 }; runs.push(cur); }
    // smooth the normal across a gentle bend
    const sm = (j, k) => { if (j < 0 || j >= nr.length || nr[j][2] < 1e-6) return [nx, ny]; const d = nr[j][0] * nx + nr[j][1] * ny; return d > (o.smooth ?? 0.82) ? [(nx + nr[j][0]) / 2, (ny + nr[j][1]) / 2] : [nx, ny]; };
    cur.bands.push({ a, b, na: sm(i - 1), nb: sm(i + 1), v0: cur.len, len, flat: Math.abs(b[1] - a[1]) < 1e-5, edge: o.wear !== false && len < (o.edge ?? 0.004) });
    cur.len += len;
  }
  return runs.map(run => {
    const pos = [], nrm = [], uv = [], face = [];
    for (const bd of run.bands) {
      const f = bd.edge ? 7 : bd.flat ? (bd.na[1] > 0 ? 1 : 2) : 0;
      for (let i = 0; i < seg; i++) {
        const t0 = i / seg, t1 = (i + 1) / seg, q = [];
        for (const [t, p, nn, vv] of [[t0, bd.a, bd.na, bd.v0], [t1, bd.a, bd.na, bd.v0], [t1, bd.b, bd.nb, bd.v0 + bd.len], [t0, bd.b, bd.nb, bd.v0 + bd.len]]) {
          const ang = t * TAU, s = Math.sin(ang), c = Math.cos(ang), l = Math.hypot(nn[0], nn[1]) || 1;
          q.push({ p: [p[0] * s, p[1], p[0] * c], n: [nn[0] / l * s, nn[1] / l, nn[0] / l * c], uv: bd.flat ? [0.5 + p[0] * s / (2 * R), 0.5 + p[0] * c / (2 * R)] : [t, run.len ? vv / run.len : 0] });
        }
        for (const tri of [[0, 1, 2], [0, 2, 3]]) {
          const [A, B, C] = tri.map(k => q[k]);
          if (Math.hypot(A.p[0] - B.p[0], A.p[2] - B.p[2]) < 1e-9 && Math.hypot(A.p[0] - C.p[0], A.p[2] - C.p[2]) < 1e-9 && A.p[1] === C.p[1]) continue;
          const e1 = new V3(B.p[0] - A.p[0], B.p[1] - A.p[1], B.p[2] - A.p[2]), e2 = new V3(C.p[0] - A.p[0], C.p[1] - A.p[1], C.p[2] - A.p[2]), fn = e1.cross(e2);
          if (fn.lengthSq() < 1e-16) continue;
          const order = fn.dot(new V3(...A.n)) < 0 ? [A, C, B] : [A, B, C];
          for (const v of order) { pos.push(...v.p); nrm.push(...v.n); uv.push(...v.uv); face.push(f); }
        }
      }
    }
    return { geo: geoFrom(pos, nrm, uv, face), skin: run.skin, tint: run.tint };
  });
}
// rounded outline [x, y, cornerRadius] in the xy plane
export function shapeOf(pts, Kind = THREE.Shape) {
  const s = new Kind(), n = pts.length, p = i => pts[(i + n) % n];
  for (let i = 0; i < n; i++) {
    const [x, y, r = 0] = p(i), [px, py] = p(i - 1), [nx, ny] = p(i + 1), la = Math.hypot(px - x, py - y) || 1, lb = Math.hypot(nx - x, ny - y) || 1, k = Math.min(r, la * 0.49, lb * 0.49);
    const ax = x + (px - x) / la * k, ay = y + (py - y) / la * k;
    i ? s.lineTo(ax, ay) : s.moveTo(ax, ay);
    if (k > 0) s.quadraticCurveTo(x, y, x + (nx - x) / lb * k, y + (ny - y) / lb * k);
  }
  s.closePath(); return s;
}
// an outline in the xy plane, `depth` thick along z, edges bevelled
export function extGeo(pts, depth, o = {}) {
  const s = Array.isArray(pts) ? shapeOf(pts) : pts; for (const h of o.holes ?? []) s.holes.push(shapeOf(h, THREE.Path));
  const bev = Math.min(o.bevel ?? 0.0015, depth * 0.3);
  let g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, depth - 2 * bev), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 1, curveSegments: o.curve ?? 4 });
  g.translate(0, 0, -(depth - 2 * bev) / 2); if (g.index) g = g.toNonIndexed();
  g.computeBoundingBox(); const bb = g.boundingBox, W = bb.max.x - bb.min.x || 1, Hh = bb.max.y - bb.min.y || 1, D = bb.max.z - bb.min.z || 1;
  const P = g.attributes.position, N = g.attributes.normal, uv = [], face = [];
  for (let i = 0; i < P.count; i++) {
    const x = (P.getX(i) - bb.min.x) / W, y = (P.getY(i) - bb.min.y) / Hh, z = (P.getZ(i) - bb.min.z) / D, nz = N.getZ(i), ny = N.getY(i), nx = N.getX(i);
    if (Math.abs(nz) > 0.9) { uv.push(nz > 0 ? x : 1 - x, y); face.push(nz > 0 ? 3 : 4); }
    else if (Math.abs(nz) > 0.15) { uv.push(x, y); face.push(7); }
    else { uv.push(o.grainY ? y : (Math.abs(ny) > Math.abs(nx) ? x : y), z); face.push(o.sideFace ?? 0); }
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('face', new THREE.Float32BufferAttribute(face, 1));
  return g;
}
const withFace = (g, f = 0) => { if (g.index) g = g.toNonIndexed(); g.setAttribute('face', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(f), 1)); return g; };

// ------------------------------------------------------------------ the builder
const _col = new THREE.Color(), tintCache = new Map();
const lin = hex => { let c = tintCache.get(hex); if (!c) { _col.setHex(hex); c = [_col.r, _col.g, _col.b]; tintCache.set(hex, c); } return c; };
export class PB {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.G = []; }
  // skin: picture name, or { all, side, top, bot, pz, nz, px, nx, edge }; tint the same
  add(g, skin = 'plain', tint = 0xffffff, o = {}) {
    if (g.index) g = g.toNonIndexed();
    const P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv, F = g.attributes.face, n = P.count;
    const us = o.us ?? 1, vs = o.vs ?? 1, uo = o.uo ?? 0, vo = o.vo ?? 0, wear = o.wear ?? 1.22, sh = o.shade ?? 1;
    for (let i = 0; i < n; i++) {
      const f = F ? F.getX(i) : 0, key = FK[f];
      const sn = typeof skin === 'string' ? skin : (skin[key] ?? (f === 7 ? null : null) ?? skin.all ?? 'plain');
      const T = TILES[sn] ?? TILES.plain;
      let u = UV ? UV.getX(i) : 0, v = UV ? UV.getY(i) : 0;
      if (o.swap) [u, v] = [v, u];
      u = clamp(u * us + uo); v = clamp(v * vs + vo);
      this.U.push(T.u0 + u * (T.u1 - T.u0), T.v0 + v * (T.v1 - T.v0));
      const th = typeof tint === 'number' ? tint : (tint[key] ?? tint.all ?? 0xffffff), c = lin(th), k = (f === 7 ? wear : 1) * sh;
      this.C.push(c[0] * k, c[1] * k, c[2] * k);
      this.P.push(P.getX(i), P.getY(i), P.getZ(i)); this.N.push(N.getX(i), N.getY(i), N.getZ(i)); this.G.push(o.glow ?? 0);
      if (o.clampY !== undefined && this.P[this.P.length - 2] < o.clampY) this.P[this.P.length - 2] = o.clampY;
    }
    return this;
  }
  box(skin, tint, w, h, d, o = {}) { return this.add(xf(boxGeo(w, h, d, o.b ?? Math.min(0.004, Math.min(w, h, d) * 0.12)), o), skin, tint, o); }
  // turned shape standing on y: [[r, y, skin?, tint?], ...]
  lathe(skin, tint, pts, o = {}) { for (const r of latheRuns(pts, o.seg ?? 16, { ...o, skin, tint })) this.add(xf(r.geo, o), r.skin, r.tint, o); return this; }
  // a cylinder standing on y = 0 (or centred on it with c: true); r2 = bottom radius
  cyl(skin, tint, r, h, o = {}) {
    const rb = o.r2 ?? r, e = o.e ?? Math.min(0.002, r * 0.15, h * 0.2), y0 = o.c ? -h / 2 : 0;
    const pts = o.open ? [[rb, 0], [r, h]] : [[0, 0], [rb - e, 0], [rb, e], [r, h - e], [r - e, h], [0, h]];
    return this.lathe(skin, tint, pts.map(([a, b]) => [a, b + y0]), o);
  }
  // a centred cylinder lying along x (handles, pipes, axles); ry turns it
  rod(skin, tint, r, len, o = {}) { return this.cyl(skin, tint, r, len, { seg: 10, ...o, c: true, rz: (o.rz ?? 0) - PI / 2 }); }
  tube(skin, tint, pts, r, o = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new V3(...p)), !!o.closed, 'centripetal', o.tension ?? 0.5);
    return this.add(xf(withFace(new THREE.TubeGeometry(c, o.n ?? pts.length * 4, r, o.seg ?? 6, !!o.closed)), o), skin, tint, { ...o, swap: o.swap ?? false });
  }
  sphere(skin, tint, r, o = {}) { return this.add(xf(withFace(new THREE.SphereGeometry(r, o.ws ?? 12, o.hs ?? 8, 0, TAU, o.t0 ?? 0, o.t1 ?? PI)), o), skin, tint, o); }
  torus(skin, tint, R, r, o = {}) { return this.add(xf(withFace(new THREE.TorusGeometry(R, r, o.rs ?? 6, o.ts ?? 16, o.arc ?? TAU)), o), skin, tint, o); }
  ext(skin, tint, pts, depth, o = {}) { return this.add(xf(extGeo(pts, depth, o), o), skin, tint, o); }
  // smooth tube through rings [x, y, z, halfWidth, halfHeight, squareness] along an axis ('x', 'y' or 'z')
  loft(skin, tint, rings, o = {}) {
    const ax = o.axis ?? 'z', side = ax === 'x' ? new V3(0, 0, 1) : new V3(1, 0, 0), up = ax === 'y' ? new V3(0, 0, 1) : new V3(0, 1, 0);
    const g = loft(rings.map(([x, y, z, a, b, n = 2.2]) => ({ at: new V3(x, y, z), x: a, y: b, n, side, up })), o.seg ?? 16, 1);
    return this.add(xf(withFace(g), o), skin, tint, o);
  }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    if (this.G.some(v => v)) g.setAttribute('glow', new THREE.Float32BufferAttribute(this.G, 1));
    g.computeBoundingBox();
    return g;
  }
}

// ------------------------------------------------------------------ the props
// c: category, l: loose (can be picked up), m: kg, h: 'blunt' | 'sharp' | null
// b(b, r): model it. lv: shelf levels [{ y, x0, x1, z0, z1 }] and cols: collision boxes
// [x0, y0, z0, x1, y1, z1], both in model space. light: [x, y, z, hex, power, radius].
const C = {
  steel: 0xd4d8dc, dsteel: 0x8e959c, black: 0x262628, rub: 0x2b2b2d, yel: 0xf2b705, red: 0xb81f17, orange: 0xe8641c, blue: 0x1f4f9a,
  green: 0x2f6a3a, white: 0xf2f2ee, brass: 0xc8a050, cream: 0xe8e0c8, wood: 0xffffff, dark: 0x151515, grey: 0x7a7e84, chrome: 0xffffff,
};
const ST = 'steel', PA = 'paint', PL = 'plastic', RU = 'rubber', WO = 'wood';
const circle = (r, n = 14, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * r, cy + Math.sin(i / n * TAU) * r]);
const flat = { rx: PI / 2 };   // an outline drawn in (x, z), lying flat, thickness up y
const K = {};

// ---- hand tools (lying flat, long way along x)
K.hammer = { n: 'Claw hammer', c: 'tool', l: 1, m: 0.6, h: 'blunt', b(b) {
  b.loft(WO, 0xf0d0a0, [[-0.17, 0, 0, 0.0165, 0.0125, 2.4], [-0.1, 0, 0, 0.0158, 0.012, 2.4], [-0.02, 0, 0, 0.0128, 0.0098, 2.3], [0.08, 0, 0, 0.0118, 0.0092, 2.3], [0.13, 0, 0, 0.0125, 0.0098, 2.3]], { axis: 'x', seg: 12 });
  b.loft(RU, C.rub, [[-0.173, 0, 0, 0.0172, 0.0134, 2.6], [-0.165, 0, 0, 0.0178, 0.014, 2.6], [-0.1, 0, 0, 0.0168, 0.0131, 2.6], [-0.065, 0, 0, 0.0152, 0.0118, 2.5]], { axis: 'x', seg: 12 });
  b.box(ST, 0x8e959c, 0.03, 0.026, 0.036, { x: 0.142, b: 0.003 });
  b.lathe(ST, 0x9aa0a8, [[0, 0], [0.0125, 0], [0.0118, 0.022], [0.0132, 0.04], [0.0145, 0.05, ST, 0xe0e4e8], [0.0145, 0.056], [0.0132, 0.06], [0, 0.0605]], { seg: 14, rx: PI / 2, x: 0.142, z: 0.016 });
  b.ext(ST, 0xa0a6ae, [[0.158, -0.016], [0.126, -0.016], [0.121, -0.04, 0.012], [0.107, -0.068, 0.01], [0.09, -0.086, 0.004], [0.096, -0.09], [0.114, -0.075, 0.01], [0.134, -0.05, 0.01], [0.152, -0.03]], 0.022, { ...flat, bevel: 0.002 });
} };
K.wrench = { n: 'Combination wrench', c: 'tool', l: 1, m: 0.25, h: 'blunt', b(b) {
  b.ext('chrome', 0xffffff, [[-0.075, -0.0075], [0.07, -0.006], [0.07, 0.006], [-0.075, 0.0075]], 0.005, { ...flat, bevel: 0.0012 });
  b.ext('chrome', 0xffffff, [[0.064, -0.012], [0.088, -0.017, 0.007], [0.104, -0.01, 0.003], [0.1, -0.0075], [0.084, -0.0075, 0.002], [0.084, 0.0075, 0.002], [0.1, 0.0075], [0.104, 0.01, 0.003], [0.088, 0.017, 0.007], [0.064, 0.012]], 0.0075, { ...flat, bevel: 0.0012 });
  b.ext('chrome', 0xffffff, circle(0.0148, 16, -0.088), 0.009, { ...flat, bevel: 0.0015, holes: [circle(0.0085, 12, -0.088)] });
  b.ext(ST, 0x707478, [[-0.03, -0.002], [0.03, -0.002], [0.03, 0.002], [-0.03, 0.002]], 0.0054, { ...flat, bevel: 0.0005 });
} };
K.adjwrench = { n: 'Adjustable wrench', c: 'tool', l: 1, m: 0.4, h: 'blunt', b(b) {
  b.ext('chrome', 0xffffff, [[-0.13, -0.0085, 0.007], [0.045, -0.009], [0.045, 0.009], [-0.13, 0.0085, 0.007]], 0.008, { ...flat, bevel: 0.0016, holes: [circle(0.004, 10, -0.118)] });
  b.ext('chrome', 0xffffff, [[0.035, -0.012], [0.058, -0.025, 0.01], [0.086, -0.023, 0.006], [0.101, -0.012, 0.003], [0.08, -0.006], [0.08, 0.004], [0.099, 0.008, 0.002], [0.101, 0.017, 0.004], [0.07, 0.025, 0.01], [0.045, 0.014, 0.006]], 0.013, { ...flat, bevel: 0.002 });
  b.box(ST, 0x3a3a3a, 0.014, 0.0135, 0.008, { x: 0.064, z: -0.008, b: 0.001 });
  b.rod(ST, 0xb0b4b8, 0.0048, 0.011, { x: 0.064, z: -0.008, ry: PI / 2, seg: 10 });
  b.ext(RU, 0xb81f17, [[-0.11, -0.0092, 0.004], [-0.02, -0.0095], [-0.02, 0.0095], [-0.11, 0.0092, 0.004]], 0.0095, { ...flat, bevel: 0.002 });
} };
function screwdriver(b, a, c, phil) {
  b.lathe(PL, a, [[0, 0], [0.012, 0], [0.0145, 0.008], [0.0145, 0.03, RU, c], [0.0135, 0.07], [0.0145, 0.085, PL, a], [0.01, 0.1], [0.005, 0.106, ST, C.steel], [0, 0.107]], { seg: 10, rz: -PI / 2 });
  b.rod(ST, 0xd8dce0, 0.0032, 0.13, { x: 0.17, seg: 8 });
  if (phil) b.cyl(ST, 0xd8dce0, 0.0005, 0.012, { r2: 0.0032, rz: -PI / 2, x: 0.235, seg: 8 });
  else b.box(ST, 0xd8dce0, 0.014, 0.0012, 0.0068, { x: 0.24, b: 0.0003 });
}
K.screwdriver = { n: 'Flat screwdriver', c: 'tool', l: 1, m: 0.12, h: 'sharp', b(b) { screwdriver(b, 0xc81e1e, 0x1a1a1a, false); } };
K.phillips = { n: 'Phillips screwdriver', c: 'tool', l: 1, m: 0.12, h: 'sharp', b(b) { screwdriver(b, 0xf2c010, 0x1a1a1a, true); } };
K.pliers = { n: 'Pliers', c: 'tool', l: 1, m: 0.3, h: 'blunt', b(b) {
  b.ext('iron', 0x9aa0a6, [[-0.008, -0.013], [0.03, -0.012, 0.006], [0.062, -0.004, 0.002], [0.062, 0.004, 0.002], [0.03, 0.012, 0.006], [-0.008, 0.013]], 0.011, { ...flat, bevel: 0.0015 });
  b.box(ST, 0x3a3a3c, 0.035, 0.0115, 0.001, { x: 0.044 });
  b.cyl(ST, 0xd0d4d8, 0.007, 0.013, { c: true, seg: 12 });
  for (const s of [-1, 1]) {
    b.tube(ST, 0x9aa0a6, [[-0.005, 0, s * 0.006], [-0.05, 0, s * 0.012], [-0.1, 0, s * 0.02], [-0.14, 0, s * 0.026]], 0.0055, { seg: 6, n: 10 });
    b.tube(PL, 0xc81e1e, [[-0.035, 0, s * 0.0105], [-0.08, 0, s * 0.0165], [-0.12, 0, s * 0.023], [-0.143, 0, s * 0.0265]], 0.0085, { seg: 8, n: 10 });
  }
} };
K.crowbar = { n: 'Crowbar', c: 'tool', l: 1, m: 1.6, h: 'blunt', b(b) {
  b.tube(PA, 0xb81f17, [[-0.36, 0, 0], [0, 0, 0], [0.24, 0, 0], [0.3, 0, 0.012], [0.336, 0, 0.042], [0.342, 0, 0.078], [0.322, 0, 0.102], [0.296, 0, 0.106]], 0.0115, { seg: 8, n: 36 });
  b.ext(PA, 0xb81f17, [[-0.36, -0.011], [-0.4, -0.004], [-0.405, 0.004], [-0.36, 0.011]], 0.014, { ...flat, bevel: 0.002 });
  b.ext(ST, 0x5a5e62, [[0.29, 0.1], [0.27, 0.1], [0.268, 0.112], [0.29, 0.113]], 0.016, { ...flat, bevel: 0.002 });
} };
K.tapemeasure = { n: 'Tape measure', c: 'tool', l: 1, m: 0.3, h: 'blunt', b(b) {
  b.box({ all: RU, top: 'l_tape', bot: 'l_tape' }, { all: C.yel, top: 0xffffff, bot: 0xffffff }, 0.075, 0.037, 0.072, { b: 0.009 });
  b.box(RU, C.black, 0.077, 0.02, 0.074, { b: 0.006 });
  b.box(ST, 0xc8a050, 0.004, 0.016, 0.018, { x: 0.039, z: 0.01, b: 0.0005 });
  b.box(PL, 0xf2e070, 0.012, 0.0012, 0.018, { x: 0.035, y: 0.007, z: 0.01 });
  b.box(ST, C.steel, 0.05, 0.003, 0.03, { x: -0.005, y: -0.02, b: 0.001 });
  b.box(PL, C.red, 0.014, 0.008, 0.01, { x: 0.028, y: 0.018, z: 0.018, b: 0.002 });
} };
K.handsaw = { n: 'Hand saw', c: 'tool', l: 1, m: 0.6, h: 'sharp', b(b) {
  const pts = [[0, 0.03], [0.48, 0.016], [0.49, 0.012], [0.49, -0.02]];
  for (let i = 0; i <= 30; i++) { const x = 0.49 - i / 30 * 0.49, z = mix(-0.02, -0.075, i / 30); pts.push([x, z]); if (i < 30) pts.push([x - 0.0082, z - 0.0055]); }
  b.ext(ST, 0xe0e4e8, pts, 0.0012, { ...flat, bevel: 0 });
  b.ext('wood2', 0xffffff, [[-0.02, 0.044, 0.01], [0.035, 0.048, 0.012], [0.035, -0.09, 0.01], [-0.11, -0.095, 0.02], [-0.135, -0.06, 0.02], [-0.1, 0.0, 0.02], [-0.13, 0.04, 0.02]], 0.022, { ...flat, bevel: 0.005, curve: 5, holes: [[[-0.082, -0.016, 0.012], [-0.012, -0.016, 0.01], [-0.012, -0.068, 0.01], [-0.096, -0.072, 0.012]]] });
  for (const [x, z] of [[0.012, 0.02], [0.016, -0.045], [-0.05, 0.022]]) b.cyl(ST, C.brass, 0.0055, 0.025, { c: true, x, z, seg: 10 });
} };
K.mallet = { n: 'Rubber mallet', c: 'tool', l: 1, m: 0.7, h: 'blunt', b(b) {
  b.cyl(RU, 0x1e1e20, 0.032, 0.115, { c: true, rx: PI / 2, x: 0.135, seg: 16, e: 0.006 });
  b.loft(WO, 0xf0d0a0, [[-0.2, 0, 0, 0.014, 0.012, 2.3], [-0.12, 0, 0, 0.015, 0.013, 2.3], [0, 0, 0, 0.012, 0.011, 2.2], [0.12, 0, 0, 0.011, 0.01, 2.2]], { axis: 'x', seg: 10 });
} };
K.socketset = { n: 'Socket set case', c: 'tool', l: 1, m: 2.5, h: 'blunt', b(b) {
  b.box({ all: PL, top: 'l_socket' }, { all: 0xb0161c, top: 0xffffff }, 0.42, 0.072, 0.26, { b: 0.014, us: 1 });
  b.box(PL, 0x8a1014, 0.424, 0.006, 0.264, { y: -0.002, b: 0.002 });
  for (const x of [-0.12, 0.12]) b.box(PL, C.black, 0.05, 0.03, 0.012, { x, z: 0.132, b: 0.003 });
  b.box(PL, C.black, 0.12, 0.022, 0.03, { z: 0.14, y: 0.01, b: 0.008 });
} };
K.toolbox = { n: 'Toolbox', c: 'tool', l: 1, m: 4, h: 'blunt', b(b) {
  b.box(PA, 0xb81f17, 0.5, 0.15, 0.22, { y: 0.075, b: 0.006 });
  b.box(PA, 0xb81f17, 0.506, 0.075, 0.226, { y: 0.19, b: 0.012 });
  b.box(ST, 0x2a2a2a, 0.507, 0.006, 0.227, { y: 0.152, b: 0.001 });
  for (const x of [-0.17, 0.17]) { b.box('chrome', 0xffffff, 0.03, 0.045, 0.006, { x, y: 0.15, z: 0.114, b: 0.002 }); b.box(ST, C.dsteel, 0.02, 0.03, 0.03, { x, y: 0.235, b: 0.003 }); }
  b.tube(PL, C.black, [[-0.16, 0.235, 0], [-0.15, 0.27, 0], [0, 0.275, 0], [0.15, 0.27, 0], [0.16, 0.235, 0]], 0.011, { n: 16, seg: 8 });
} };
K.utilityknife = { n: 'Utility knife', c: 'tool', l: 1, m: 0.15, h: 'sharp', b(b) {
  b.ext(PL, C.yel, [[0, -0.012], [0.12, -0.012, 0.004], [0.138, -0.002], [0.134, 0.012], [0.02, 0.016, 0.008], [0, 0.008, 0.005]], 0.018, { ...flat, bevel: 0.003 });
  b.ext(RU, C.black, [[0.005, -0.0105], [0.085, -0.0115], [0.085, 0.0125], [0.01, 0.014, 0.006], [0.004, 0.006]], 0.0195, { ...flat, bevel: 0.003 });
  b.ext(ST, 0xe8ecf0, [[0.134, -0.006], [0.162, -0.006], [0.146, 0.006], [0.134, 0.006]], 0.0007, { ...flat, bevel: 0 });
  b.box(PL, C.black, 0.018, 0.006, 0.008, { x: 0.1, y: 0.009, z: 0.002, b: 0.002 });
} };
K.file = { n: 'Metal file', c: 'tool', l: 1, m: 0.2, h: 'blunt', b(b) {
  b.ext('iron', 0xb0b4b8, [[0, -0.011], [0.2, -0.006], [0.205, 0], [0.2, 0.006], [0, 0.011]], 0.0045, { ...flat, bevel: 0.0008 });
  b.lathe(WO, 0xe8c090, [[0, 0], [0.01, 0], [0.014, 0.012], [0.015, 0.07], [0.012, 0.1], [0.012, 0.104, ST, C.steel], [0.012, 0.112], [0, 0.112]], { seg: 10, rz: -PI / 2, x: -0.112 });
} };
K.clamp = { n: 'C-clamp', c: 'tool', l: 1, m: 0.7, h: 'blunt', b(b) {
  b.ext(PA, 0x1f4f9a, [[-0.07, -0.062, 0.022], [0.04, -0.062, 0.01], [0.04, -0.044, 0.004], [-0.05, -0.044, 0.012], [-0.05, 0.044, 0.012], [0.04, 0.044, 0.004], [0.04, 0.062, 0.01], [-0.07, 0.062, 0.022]], 0.014, { ...flat, bevel: 0.003 });
  b.cyl(ST, 0xd0d4d8, 0.0055, 0.12, { rx: PI / 2, ry: 0, x: 0.03, z: -0.105, seg: 10 });
  b.cyl(ST, 0xa0a4a8, 0.011, 0.006, { rx: PI / 2, x: 0.03, z: 0.012, seg: 12 });
  b.rod(ST, 0xd0d4d8, 0.004, 0.075, { x: 0.03, z: -0.105, seg: 8 });
  for (const s of [-1, 1]) b.sphere(ST, 0xd0d4d8, 0.006, { x: 0.03 + s * 0.04, z: -0.105, ws: 8, hs: 6 });
} };
K.level = { n: 'Spirit level', c: 'tool', l: 1, m: 0.7, h: 'blunt', b(b) {
  b.box(ST, 0xb8c0c8, 0.6, 0.026, 0.062, { b: 0.002 });
  for (const s of [-1, 1]) b.box(RU, C.black, 0.025, 0.028, 0.064, { x: s * 0.29, b: 0.005 });
  for (const x of [-0.2, 0, 0.2]) { b.box(PL, 0x151515, 0.06, 0.028, 0.026, { x, b: 0.004 }); b.rod('glass', 0xb8e060, 0.0055, 0.038, { x, y: 0.009, seg: 10 }); }
  b.box(PL, C.yel, 0.5, 0.0005, 0.012, { y: 0.0131, z: 0.022 });
} };
K.paintbrush = { n: 'Paint brush', c: 'tool', l: 1, m: 0.08, h: null, b(b) {
  b.loft(WO, 0xf0d0a0, [[-0.13, 0, 0, 0.012, 0.006, 2.3], [-0.09, 0, 0, 0.016, 0.0075, 2.4], [-0.04, 0, 0, 0.013, 0.006, 2.4], [0, 0, 0, 0.022, 0.008, 3]], { axis: 'x', seg: 10 });
  b.box('chrome', 0xffffff, 0.03, 0.014, 0.052, { x: 0.015, b: 0.002 });
  b.box('fabric', 0x4a3420, 0.045, 0.011, 0.05, { x: 0.052, b: 0.002 });
  b.box('fabric', 0x8a9a6a, 0.012, 0.0105, 0.05, { x: 0.074, b: 0.003 });
} };
function paintCan(b, r, h, quart) {
  b.lathe(ST, 0xc8ccd0, [[0, 0], [r - 0.004, 0], [r, 0.008], [r + 0.0005, 0.014, 'l_paint', 0xffffff], [r + 0.0005, h - 0.016, ST, 0xc8ccd0], [r + 0.002, h - 0.006], [r, h - 0.002], [r - 0.011, h - 0.003, ST, 0xa8aeb4], [0, h - 0.005]], { seg: 14 });
  if (!quart) { b.tube(ST, 0xb0b4b8, [[-r - 0.002, h * 0.78, 0], [-r * 0.85, h * 1.3, 0], [0, h * 1.42, 0], [r * 0.85, h * 1.3, 0], [r + 0.002, h * 0.78, 0]], 0.0018, { seg: 4, n: 18 }); for (const s of [-1, 1]) b.box(ST, 0xb0b4b8, 0.004, 0.02, 0.016, { x: s * r, y: h * 0.78, b: 0.001 }); }
}
K.paintcan = { n: 'Paint can (gallon)', c: 'tool', l: 1, m: 3.8, h: 'blunt', b(b) { paintCan(b, 0.084, 0.19); } };
K.paintquart = { n: 'Paint can (quart)', c: 'tool', l: 1, m: 1.0, h: 'blunt', b(b) { paintCan(b, 0.053, 0.12, true); } };
K.spraycan = { n: 'Spray paint', c: 'tool', l: 1, m: 0.4, h: 'blunt', b(b) {
  b.lathe(ST, 0xc8ccd0, [[0, 0.004], [0.03, 0], [0.033, 0.01, 'l_spray', 0xffffff], [0.033, 0.158, ST, 0xc8ccd0], [0.026, 0.174], [0.018, 0.18], [0.0335, 0.18, PL, 0xd81e1e], [0.0335, 0.226], [0.031, 0.23], [0, 0.23]], { seg: 12 });
} };
K.ducttape = { n: 'Duct tape', c: 'tool', l: 1, m: 0.3, h: null, b(b) {
  b.lathe('foil', 0xc0c4c8, [[0.04, 0], [0.056, 0], [0.056, 0.048], [0.04, 0.048], [0.04, 0]], { seg: 20, wear: false });
  b.lathe('cardboard', 0xd8b080, [[0.034, 0.0005], [0.0398, 0.0005], [0.0398, 0.0475], [0.034, 0.0475], [0.034, 0.0005]], { seg: 20, wear: false });
  b.box('foil', 0xc0c4c8, 0.025, 0.046, 0.001, { x: 0.068, y: 0.024, z: 0.035, ry: -0.6 });
} };
K.rope = { n: 'Rope coil', c: 'tool', l: 1, m: 1.5, h: null, b(b) {
  const pts = []; for (let i = 0; i <= 64; i++) { const t = i / 16, a = t * TAU, R = 0.15 - 0.012 * t + 0.006 * Math.sin(a * 3); pts.push([Math.cos(a) * R + 0.01 * t, 0.011 + 0.008 * Math.abs(Math.sin(t * 2.7)) + (t > 3 ? (t - 3) * 0.018 : 0), Math.sin(a) * R]); }
  pts.push([0.17, 0.012, 0.05], [0.24, 0.012, 0.09]);
  b.tube('canvas', 0xd0b888, pts, 0.011, { seg: 6, n: 90 });
} };
K.bucket = { n: 'Bucket', c: 'tool', l: 1, m: 1.2, h: 'blunt', b(b) {
  b.lathe(PL, 0xe86a10, [[0, 0], [0.13, 0], [0.135, 0.006], [0.148, 0.31], [0.156, 0.316], [0.156, 0.336], [0.148, 0.342], [0.143, 0.336], [0.129, 0.016], [0, 0.016]], { seg: 16 });
  b.lathe(PL, 0xe86a10, [[0.1456, 0.25], [0.149, 0.254], [0.149, 0.282], [0.146, 0.286]], { seg: 16 });
  b.tube(ST, 0xa0a4a8, [[-0.152, 0.29, 0], [-0.12, 0.42, 0], [0, 0.46, 0], [0.12, 0.42, 0], [0.152, 0.29, 0]], 0.0025, { seg: 5, n: 20 });
  b.cyl(PL, 0x1a1a1a, 0.012, 0.09, { c: true, rz: PI / 2, y: 0.46, seg: 10 });
} };
K.sledge = { n: 'Sledgehammer', c: 'tool', l: 1, m: 4.5, h: 'blunt', b(b) {
  b.loft(WO, 0xf0d0a0, [[-0.42, 0, 0, 0.018, 0.015, 2.4], [-0.3, 0, 0, 0.019, 0.016, 2.4], [0, 0, 0, 0.016, 0.014, 2.3], [0.38, 0, 0, 0.018, 0.016, 2.3]], { axis: 'x', seg: 12 });
  b.box(ST, 0x5a5e64, 0.06, 0.06, 0.17, { x: 0.4, b: 0.006 });
  for (const s of [-1, 1]) b.box(ST, 0x9aa0a8, 0.056, 0.056, 0.006, { x: 0.4, z: s * 0.087, b: 0.004 });
} };

// ---- power tools: one yellow-and-black brand. Standing up, nose along +x.
function toolBody(b, len, noseX) {
  const L = len;
  b.box({ all: PL, px: 'l_batt' }, { all: C.black, px: 0xffffff }, 0.085, 0.062, 0.08, { y: 0.031, b: 0.008 });
  b.ext(PL, C.yel, [[-0.045, 0.058], [0.045, 0.058], [0.045, 0.078, 0.01], [0.02, 0.085, 0.01], [0.016, 0.16, 0.01], [noseX - 0.01, 0.162, 0.01], [noseX, 0.2], [noseX - 0.01, 0.238, 0.012], [-L + 0.02, 0.238, 0.02], [-L, 0.2, 0.02], [-0.03, 0.16, 0.012], [-0.036, 0.085, 0.01], [-0.045, 0.078]], 0.06, { bevel: 0.01, curve: 4 });
  b.ext(RU, C.black, [[0.02, 0.09], [0.017, 0.158], [-0.03, 0.158], [-0.035, 0.09]], 0.063, { bevel: 0.006 });
  b.ext(PL, C.black, [[-L + 0.01, 0.17], [-L + 0.06, 0.17], [-L + 0.06, 0.236], [-L + 0.01, 0.236]], 0.0615, { bevel: 0.008 });
  b.box(PL, C.black, 0.012, 0.03, 0.016, { x: 0.026, y: 0.142, b: 0.004 });
  for (const s of [-1, 1]) { b.box('l_tool', 0xffffff, 0.08, 0.026, 0.0008, { x: (noseX - L) / 2 + 0.02, y: 0.205, z: s * 0.0306, ry: s > 0 ? 0 : PI }); b.box('slots', 0x3a3a3a, 0.03, 0.022, 0.0008, { x: -L + 0.035, y: 0.203, z: s * 0.0312 }); }
}
K.drill = { n: 'Cordless drill', c: 'power', l: 1, m: 1.6, h: 'blunt', b(b) {
  toolBody(b, 0.075, 0.09);
  b.lathe(PL, C.black, [[0, 0], [0.024, 0], [0.024, 0.012], [0.0215, 0.016], [0.0215, 0.02], [0.024, 0.024], [0.024, 0.03], [0.02, 0.034, ST, 0xc8ccd0], [0.018, 0.05], [0.012, 0.058], [0, 0.058]], { seg: 14, rz: -PI / 2, x: 0.088, y: 0.2 });
  b.rod(ST, 0xd8dce0, 0.0028, 0.05, { x: 0.165, y: 0.2, seg: 6 });
} };
K.impact = { n: 'Impact driver', c: 'power', l: 1, m: 1.3, h: 'blunt', b(b) {
  toolBody(b, 0.06, 0.06);
  b.lathe(PL, C.black, [[0, 0], [0.026, 0], [0.026, 0.02], [0.02, 0.03, ST, 0x5a5e62], [0.014, 0.036], [0.014, 0.05, PL, C.black], [0.011, 0.06], [0, 0.06]], { seg: 14, rz: -PI / 2, x: 0.058, y: 0.2 });
  b.cyl(ST, 0x9a9a9a, 0.004, 0.025, { rz: -PI / 2, x: 0.118, y: 0.2, seg: 6 });
} };
K.grinder = { n: 'Angle grinder', c: 'power', l: 1, m: 2.2, h: 'blunt', b(b) {
  b.lathe(PL, C.yel, [[0, 0], [0.024, 0, PL, C.black], [0.03, 0.02], [0.031, 0.06, PL, C.yel], [0.034, 0.12], [0.035, 0.2], [0, 0.2]], { seg: 14, rz: -PI / 2, x: -0.2, y: 0.058 });
  b.box('slots', 0x2a2a2a, 0.05, 0.06, 0.071, { x: -0.06, y: 0.058, b: 0.012 });
  b.box(ST, 0x6a7078, 0.07, 0.065, 0.075, { x: 0.035, y: 0.058, b: 0.012 });
  b.cyl(ST, 0x8a9098, 0.02, 0.02, { rx: -PI / 2, x: 0.05, y: 0.058, z: -0.055, seg: 12 });
  b.cyl('stone', 0x5a5650, 0.058, 0.0065, { rx: -PI / 2, x: 0.05, y: 0.058, z: -0.06, seg: 22 });
  b.lathe(ST, 0x9aa0a6, [[0.06, 0], [0.064, 0], [0.064, 0.016], [0.0, 0.016]], { seg: 22, phi: 0, rx: -PI / 2, x: 0.05, y: 0.058, z: -0.048 });
  b.rod(RU, C.black, 0.013, 0.09, { ry: PI / 2, x: 0.05, y: 0.058, z: 0.08 });
  for (const s of [-1, 1]) b.box('l_tool', 0xffffff, 0.07, 0.022, 0.0008, { x: -0.12, y: 0.058 + s * 0.0001, z: s * 0.0355, ry: s > 0 ? 0 : PI });
} };
K.circsaw = { n: 'Circular saw', c: 'power', l: 1, m: 4, h: 'blunt', b(b) {
  b.box(ST, 0xb8c0c8, 0.32, 0.005, 0.2, { y: 0.0025, b: 0.001 });
  b.ext(ST, 0x9aa0a6, [...Array.from({ length: 13 }, (_, i) => [Math.cos(i / 12 * PI) * 0.105, 0.005 + Math.sin(i / 12 * PI) * 0.1])], 0.035, { bevel: 0.004, z: 0.04 });
  b.cyl(ST, 0xc8ccd0, 0.092, 0.0016, { rx: PI / 2, y: 0.03, z: 0.035, seg: 24, c: true });
  b.lathe(PL, C.yel, [[0, 0], [0.048, 0], [0.05, 0.02], [0.05, 0.09, PL, C.black], [0.044, 0.11], [0, 0.11]], { seg: 14, rx: -PI / 2, y: 0.07, z: 0.02 });
  b.box('slots', 0x2a2a2a, 0.06, 0.06, 0.002, { y: 0.07, z: -0.091 });
  b.tube(RU, C.black, [[-0.05, 0.11, -0.02], [-0.09, 0.19, -0.02], [-0.02, 0.21, -0.02], [0.06, 0.15, -0.02]], 0.016, { seg: 8, n: 16 });
  b.sphere(RU, C.black, 0.022, { x: 0.12, y: 0.06, z: -0.02, sy: 1.5 });
  for (const s of [-1, 1]) b.box('l_tool', 0xffffff, 0.09, 0.03, 0.0008, { y: 0.06, z: s > 0 ? 0.058 : -0.0925, ry: s > 0 ? 0 : PI });
} };
K.jigsaw = { n: 'Jigsaw', c: 'power', l: 1, m: 2.2, h: 'blunt', b(b) {
  b.box(ST, 0xb8c0c8, 0.2, 0.006, 0.08, { y: 0.045, b: 0.002 });
  b.ext(PL, C.yel, [[-0.1, 0.05], [0.09, 0.05], [0.1, 0.11, 0.02], [0.07, 0.2, 0.02], [-0.1, 0.2, 0.03], [-0.11, 0.12, 0.02]], 0.06, { bevel: 0.01, holes: [[[-0.07, 0.12, 0.012], [0.04, 0.12, 0.012], [0.03, 0.175, 0.012], [-0.07, 0.175, 0.012]]] });
  b.ext(RU, C.black, [[-0.075, 0.175], [0.035, 0.175], [0.065, 0.2], [-0.1, 0.2, 0.01]], 0.064, { bevel: 0.006 });
  b.box(ST, 0xd8dce0, 0.008, 0.08, 0.0012, { x: 0.075, y: 0.015, b: 0 });
  for (const s of [-1, 1]) b.box('l_tool', 0xffffff, 0.08, 0.025, 0.0008, { x: 0.0, y: 0.075, z: s * 0.0305, ry: s > 0 ? 0 : PI });
} };
K.recipsaw = { n: 'Reciprocating saw', c: 'power', l: 1, m: 3.3, h: 'blunt', b(b) {
  b.loft(PL, C.yel, [[-0.2, 0.1, 0, 0.03, 0.035, 2.6], [-0.1, 0.1, 0, 0.038, 0.045, 2.6], [0.1, 0.1, 0, 0.036, 0.042, 2.4], [0.16, 0.1, 0, 0.028, 0.03, 2.2]], { axis: 'x', seg: 14 });
  b.loft(RU, C.black, [[0.03, 0.1, 0, 0.039, 0.046, 2.6], [0.12, 0.1, 0, 0.037, 0.043, 2.4]], { axis: 'x', seg: 14 });
  b.ext(PL, C.yel, [[-0.32, 0.04], [-0.18, 0.06], [-0.18, 0.14], [-0.3, 0.16, 0.02], [-0.33, 0.1, 0.02]], 0.05, { bevel: 0.01, holes: [[[-0.3, 0.075, 0.01], [-0.205, 0.085, 0.01], [-0.205, 0.125, 0.01], [-0.29, 0.135, 0.01]]] });
  b.box({ all: PL, nx: 'l_batt' }, { all: C.black, nx: 0xffffff }, 0.06, 0.08, 0.075, { x: -0.31, y: 0.04, b: 0.008 });
  b.box(ST, 0x5a5e62, 0.012, 0.05, 0.03, { x: 0.17, y: 0.1, b: 0.002 });
  b.ext(ST, 0xd0d4d8, [[0.17, 0.09], [0.32, 0.085], [0.33, 0.1], [0.17, 0.105]], 0.0012, { bevel: 0 });
  for (const s of [-1, 1]) b.box('l_tool', 0xffffff, 0.09, 0.028, 0.0008, { x: -0.08, y: 0.1, z: s * 0.0438, ry: s > 0 ? 0 : PI });
} };
K.nailgun = { n: 'Nail gun', c: 'power', l: 1, m: 3.5, h: 'blunt', b(b) {
  b.lathe(PL, C.black, [[0, 0], [0.045, 0], [0.048, 0.03, PL, C.yel], [0.048, 0.15], [0.04, 0.17], [0, 0.17]], { seg: 16, x: 0.1, y: 0.06 });
  b.box(ST, 0x5a5e62, 0.04, 0.07, 0.03, { x: 0.1, y: 0.03, b: 0.004 });
  b.loft(RU, C.black, [[-0.2, 0.16, 0, 0.018, 0.022, 2.4], [-0.1, 0.17, 0, 0.02, 0.024, 2.4], [0.06, 0.18, 0, 0.022, 0.026, 2.4]], { axis: 'x', seg: 12 });
  b.box(ST, 0x9aa0a6, 0.32, 0.04, 0.022, { x: -0.05, y: 0.05, rz: 0.22, b: 0.003 });
  b.box(PL, C.black, 0.012, 0.03, 0.016, { x: 0.035, y: 0.14, b: 0.003 });
  b.box(PL, C.yel, 0.04, 0.05, 0.03, { x: -0.21, y: 0.12, b: 0.006 });
  for (const s of [-1, 1]) b.box('l_tool', 0xffffff, 0.06, 0.02, 0.0008, { x: 0.1, y: 0.15, z: s * 0.0485, ry: s > 0 ? 0 : PI });
} };
K.battery = { n: 'Tool battery', c: 'power', l: 1, m: 0.6, h: 'blunt', b(b) {
  b.box({ all: PL, pz: 'l_batt' }, { all: C.black, pz: 0xffffff }, 0.08, 0.06, 0.11, { y: 0.03, b: 0.008 });
  b.box(PL, C.yel, 0.05, 0.02, 0.09, { y: 0.07, b: 0.004 });
  b.box(PL, C.black, 0.02, 0.012, 0.06, { y: 0.083, z: -0.01, b: 0.003 });
} };
K.charger = { n: 'Battery charger', c: 'power', l: 1, m: 0.5, h: null, b(b) {
  b.box(PL, C.black, 0.14, 0.06, 0.11, { y: 0.03, b: 0.012 });
  b.box(PL, C.yel, 0.06, 0.012, 0.09, { y: 0.064, b: 0.003 });
  b.box(PL, 0x30e040, 0.008, 0.004, 0.004, { x: 0.04, y: 0.061, z: 0.045, glow: 2 });
  b.tube(RU, C.black, [[-0.07, 0.02, 0], [-0.12, 0.012, 0.02], [-0.16, 0.01, -0.03], [-0.2, 0.008, 0.0]], 0.004, { seg: 5, n: 12 });
} };
K.shopvac = { n: 'Shop vac', c: 'power', l: 1, m: 6, h: 'blunt', b(b) {
  b.lathe(PL, C.yel, [[0, 0.05], [0.18, 0.05], [0.2, 0.08], [0.205, 0.33], [0.21, 0.34, PL, C.black], [0.21, 0.4], [0.18, 0.46], [0.06, 0.48], [0, 0.48]], { seg: 22 });
  b.box(PL, C.black, 0.25, 0.04, 0.05, { y: 0.49, b: 0.015 });
  b.box('l_tool', 0xffffff, 0.12, 0.05, 0.0008, { y: 0.24, z: 0.2075 });
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + PI / 4; b.cyl(RU, C.black, 0.025, 0.02, { c: true, rx: PI / 2, ry: a, x: Math.cos(a) * 0.15, z: Math.sin(a) * 0.15, y: 0.025, seg: 10 }); }
  b.cyl(PL, C.black, 0.032, 0.05, { rz: -PI / 2, x: 0.2, y: 0.25, seg: 12 });
  const hose = []; for (let i = 0; i <= 30; i++) { const a = i / 30 * TAU * 0.85 - 0.3; hose.push([Math.cos(a) * 0.245, 0.25 + 0.05 * Math.sin(i * 0.4), Math.sin(a) * 0.245]); }
  b.tube(RU, 0x2a2a2a, hose, 0.02, { seg: 7, n: 60 });
} };
K.benchgrinder = { n: 'Bench grinder', c: 'power', l: 1, m: 9, h: 'blunt', b(b) {
  b.box(PA, 0x4a5a4a, 0.2, 0.05, 0.16, { y: 0.025, b: 0.008 });
  b.lathe(PA, 0x4a5a4a, [[0, 0], [0.065, 0], [0.068, 0.02], [0.068, 0.17], [0.065, 0.19], [0, 0.19]], { seg: 18, rz: -PI / 2, x: -0.095, y: 0.12 });
  b.box(PA, 0x4a5a4a, 0.08, 0.06, 0.08, { y: 0.07 });
  for (const s of [-1, 1]) {
    b.rod(ST, 0x9a9a9a, 0.008, 0.08, { x: s * 0.13, y: 0.12 });
    b.cyl('stone', s > 0 ? 0x8a8478 : 0x5a5550, 0.075, 0.025, { c: true, rz: PI / 2, x: s * 0.16, y: 0.12, seg: 20 });
    const arc = []; for (let i = 0; i <= 10; i++) arc.push([Math.cos(i / 10 * PI) * 0.088, Math.sin(i / 10 * PI) * 0.088]); for (let i = 10; i >= 0; i--) arc.push([Math.cos(i / 10 * PI) * 0.078, Math.sin(i / 10 * PI) * 0.078]);
    b.ext(PA, 0x4a5a4a, arc, 0.042, { ry: PI / 2, x: s * 0.16, y: 0.11, bevel: 0.002 });
    b.box('glass', 0xd8e8e8, 0.06, 0.05, 0.003, { x: s * 0.16, y: 0.22, z: 0.06, rx: -0.5, b: 0 });
  }
  b.box(PL, 0xd81e1e, 0.02, 0.015, 0.012, { y: 0.12, z: 0.07, b: 0.003 });
} };
K.cordreel = { n: 'Extension cord reel', c: 'power', l: 1, m: 2.5, h: 'blunt', b(b) {
  for (const s of [-1, 1]) b.ext(PL, C.black, circle(0.15, 16), 0.012, { z: s * 0.065, y: 0.17, bevel: 0.002 });
  b.lathe(RU, 0xe8641c, [[0.03, -0.059], [0.11, -0.059], [0.115, -0.04], [0.112, 0], [0.115, 0.04], [0.11, 0.059], [0.03, 0.059]], { seg: 16, rx: PI / 2, y: 0.17, wear: false });
  b.tube(ST, 0xc81e1e, [[-0.12, 0, -0.08], [-0.13, 0.17, -0.08], [-0.05, 0.36, -0.08], [0.05, 0.36, -0.08], [0.13, 0.17, -0.08], [0.12, 0, -0.08]], 0.011, { seg: 5, n: 18 });
  b.tube(ST, 0xc81e1e, [[-0.12, 0, 0.08], [-0.13, 0.17, 0.08], [-0.05, 0.36, 0.08], [0.05, 0.36, 0.08], [0.13, 0.17, 0.08], [0.12, 0, 0.08]], 0.011, { seg: 5, n: 18 });
  b.rod(RU, C.black, 0.016, 0.18, { ry: PI / 2, y: 0.36 });
  b.rod(ST, 0xc81e1e, 0.01, 0.17, { ry: PI / 2, y: 0.17, x: 0 });
} };
K.worklight = { n: 'Work light', c: 'power', l: 1, m: 2, h: 'blunt', b(b) {
  b.box({ all: PL, pz: 'plain' }, { all: C.yel, pz: 0xfff6dc }, 0.22, 0.17, 0.06, { y: 0.17, b: 0.01 });
  b.box('grille', 0x2a2a2a, 0.2, 0.15, 0.002, { y: 0.17, z: 0.031 });
  b.box(PL, C.black, 0.15, 0.05, 0.03, { y: 0.17, z: -0.035, b: 0.008 });
  b.tube(ST, C.black, [[-0.13, 0, 0], [-0.135, 0.17, 0], [-0.13, 0.28, 0], [0.13, 0.28, 0], [0.135, 0.17, 0], [0.13, 0, 0]], 0.009, { seg: 6, n: 24 });
  b.rod(ST, C.black, 0.009, 0.26, { y: 0.005, z: 0.05, ry: 0 }); b.rod(ST, C.black, 0.009, 0.26, { y: 0.005, z: -0.05 });
} };

// ---- toys
function eyes(b, x, y, z, r = 0.008) { for (const s of [-1, 1]) b.sphere(PL, 0x0c0c0c, r, { x: x + s * Math.abs(z) * 0, y, z: s * z, ws: 6, hs: 4 }); }
K.teddy = { n: 'Teddy bear', c: 'toy', l: 1, m: 0.4, h: null, b(b) {
  const F = 0x9a6a3a, L = 0xd0a070, S = { ws: 8, hs: 5 };
  b.sphere('plush', F, 0.088, { y: 0.11, sy: 1.15, sz: 0.85, ws: 10, hs: 7 });
  b.sphere('plush', L, 0.06, { y: 0.1, z: 0.04, sy: 1.1, sz: 0.6, ...S });
  b.sphere('plush', F, 0.074, { y: 0.255, ws: 10, hs: 7 });
  b.sphere('plush', L, 0.034, { y: 0.238, z: 0.058, sy: 0.8, ...S });
  b.sphere(PL, 0x1a0e08, 0.011, { y: 0.248, z: 0.09, sy: 0.75, ws: 6, hs: 4 });
  for (const s of [-1, 1]) {
    b.sphere(PL, 0x0c0c0c, 0.008, { x: s * 0.027, y: 0.272, z: 0.063, ws: 6, hs: 4 });
    b.sphere('plush', F, 0.03, { x: s * 0.055, y: 0.318, sz: 0.55, ...S }); b.sphere('plush', L, 0.018, { x: s * 0.055, y: 0.316, z: 0.008, sz: 0.4, ws: 6, hs: 4 });
    b.sphere('plush', F, 0.032, { x: s * 0.097, y: 0.14, z: 0.03, sy: 1.9, rz: s * 0.55, rx: -0.4, ...S });
    b.sphere('plush', F, 0.04, { x: s * 0.052, y: 0.04, z: 0.075, sz: 1.7, ...S });
    b.sphere('plush', L, 0.03, { x: s * 0.052, y: 0.045, z: 0.137, sz: 0.35, ws: 8, hs: 5 });
  }
  b.torus('fabric', 0xb81f17, 0.045, 0.008, { y: 0.19, rx: PI / 2, ts: 14, rs: 5 });
} };
K.bunny = { n: 'Stuffed bunny', c: 'toy', l: 1, m: 0.25, h: null, b(b) {
  const F = 0xe4dcd2, P = 0xe8a8b0, S = { ws: 8, hs: 5 };
  b.sphere('plush', F, 0.07, { y: 0.085, sy: 1.15, sz: 0.9, ws: 10, hs: 7 });
  b.sphere('plush', F, 0.06, { y: 0.205, sz: 1.05, ws: 10, hs: 7 });
  b.sphere(PL, P, 0.01, { y: 0.2, z: 0.064, ws: 6, hs: 4 });
  for (const s of [-1, 1]) {
    b.sphere(PL, 0x0c0c0c, 0.008, { x: s * 0.024, y: 0.22, z: 0.05, ws: 6, hs: 4 });
    b.sphere('plush', F, 0.026, { x: s * 0.03, y: 0.31, z: -0.01, sy: 3.2, sz: 0.45, rz: s * 0.25, ...S }); b.sphere('plush', P, 0.017, { x: s * 0.031, y: 0.31, z: 0.0, sy: 3.4, sz: 0.3, rz: s * 0.25, ws: 6, hs: 5 });
    b.sphere('plush', F, 0.025, { x: s * 0.075, y: 0.11, z: 0.03, sy: 1.8, rz: s * 0.4, ...S });
    b.sphere('plush', F, 0.032, { x: s * 0.045, y: 0.03, z: 0.07, sz: 1.9, ...S });
  }
  b.sphere('plush', 0xffffff, 0.025, { y: 0.05, z: -0.07, ws: 7, hs: 5 });
} };
K.ragdoll = { n: 'Rag doll', c: 'toy', l: 1, m: 0.3, h: null, b(b) {
  b.loft('fabric', 0x3a6ab0, [[0, 0.03, -0.09, 0.07, 0.022, 2.2], [0, 0.032, 0, 0.06, 0.028, 2.2], [0, 0.03, 0.08, 0.045, 0.024, 2.2]], { seg: 12 });
  b.box('fabric', 0xf0ece0, 0.07, 0.004, 0.07, { y: 0.06, z: 0.02, b: 0.002 });
  b.sphere('fabric', 0xf0d0b0, 0.055, { y: 0.045, z: 0.14, sy: 0.75, ws: 10, hs: 7 });
  for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.6; b.tube('fabric', 0xd2501c, [[Math.sin(a) * 0.05, 0.05, 0.14 + Math.cos(a) * 0.05], [Math.sin(a) * 0.068, 0.04, 0.14 + Math.cos(a) * 0.068], [Math.sin(a) * 0.08, 0.02 + (i % 2) * 0.01, 0.14 + Math.cos(a) * 0.09]], 0.009, { seg: 4, n: 4 }); }
  for (const s of [-1, 1]) {
    b.cyl(PL, 0x0c0c0c, 0.008, 0.004, { x: s * 0.018, y: 0.086, z: 0.152, seg: 8 });
    b.tube('fabric', 0xf0d0b0, [[s * 0.055, 0.03, 0.06], [s * 0.09, 0.025, 0.02], [s * 0.11, 0.02, -0.03]], 0.014, { seg: 6, n: 8 });
    b.tube('canvas', 0xe8e8e8, [[s * 0.03, 0.025, -0.08], [s * 0.04, 0.022, -0.15], [s * 0.045, 0.02, -0.21]], 0.016, { seg: 6, n: 8 });
    b.sphere(PL, 0x2a1a10, 0.02, { x: s * 0.045, y: 0.022, z: -0.225, sz: 1.4, ws: 7, hs: 5 });
  }
  b.torus(PL, 0xc81e1e, 0.012, 0.004, { y: 0.06, z: 0.117, ts: 10, rs: 4 });
} };
function toyWheels(b, xs, z, r, w, y = r) { for (const x of xs) for (const s of [-1, 1]) b.lathe('chrome', 0xffffff, [[0, -w / 2 - 0.001], [r * 0.55, -w / 2 - 0.001, RU, 0x161616], [r, -w / 2 + w * 0.15], [r, w / 2 - w * 0.15], [r * 0.55, w / 2 + 0.001, 'chrome', 0xffffff], [0, w / 2 + 0.001]], { seg: 10, rx: PI / 2, x, y, z: s * z }); }
K.toycar = { n: 'Toy car', c: 'toy', l: 1, m: 0.15, h: 'blunt', b(b) {
  b.loft(PA, 0xc81e1e, [[-0.062, 0.02, 0, 0.027, 0.009, 4], [-0.055, 0.021, 0, 0.03, 0.012, 4], [0.05, 0.02, 0, 0.03, 0.012, 4], [0.063, 0.018, 0, 0.026, 0.008, 4]], { axis: 'x', seg: 12 });
  b.loft('glass', 0x2a3a48, [[-0.035, 0.034, 0, 0.024, 0.004, 3], [-0.028, 0.038, 0, 0.025, 0.009, 3], [0.012, 0.038, 0, 0.025, 0.009, 3], [0.025, 0.033, 0, 0.026, 0.004, 3]], { axis: 'x', seg: 12 });
  b.box(PA, 0xc81e1e, 0.036, 0.003, 0.046, { x: -0.008, y: 0.047, b: 0.001 });
  for (const s of [-1, 1]) b.box(PL, 0xfff0c0, 0.002, 0.004, 0.008, { x: 0.063, y: 0.02, z: s * 0.017 });
  toyWheels(b, [-0.038, 0.036], 0.028, 0.011, 0.008);
} };
K.toytruck = { n: 'Toy dump truck', c: 'toy', l: 1, m: 0.6, h: 'blunt', b(b) {
  b.box(PL, 0x3a3a3a, 0.34, 0.03, 0.12, { y: 0.045, b: 0.004 });
  b.box(PL, C.yel, 0.1, 0.1, 0.15, { x: 0.12, y: 0.11, b: 0.012 });
  b.box('glass', 0x2a3a48, 0.004, 0.05, 0.12, { x: 0.171, y: 0.13, b: 0 });
  for (const s of [-1, 1]) b.box('glass', 0x2a3a48, 0.05, 0.04, 0.003, { x: 0.12, y: 0.135, z: s * 0.076 });
  b.box(PL, 0x3a3a3a, 0.03, 0.03, 0.15, { x: 0.18, y: 0.07, b: 0.006 });
  const by = 0.07, w = 0.2;
  b.box(PL, C.yel, w, 0.008, 0.16, { x: -0.06, y: by }); b.box(PL, C.yel, 0.008, 0.08, 0.16, { x: -0.06 - w / 2, y: by + 0.04 }); b.box(PL, C.yel, 0.008, 0.1, 0.16, { x: -0.06 + w / 2, y: by + 0.05 });
  for (const s of [-1, 1]) b.box(PL, C.yel, w, 0.08, 0.008, { x: -0.06, y: by + 0.04, z: s * 0.08 });
  toyWheels(b, [-0.12, -0.04, 0.12], 0.072, 0.035, 0.028);
} };
K.robot = { n: 'Tin robot', c: 'toy', l: 1, m: 0.4, h: 'blunt', b(b) {
  b.box({ all: PA, pz: 'l_robot' }, { all: 0x9aa4b0, pz: 0xffffff }, 0.08, 0.09, 0.05, { y: 0.135, b: 0.006 });
  b.box({ all: PA, pz: 'l_robot' }, { all: 0xb8bcc4, pz: 0xffffff }, 0.06, 0.05, 0.05, { y: 0.21, b: 0.006, vs: 0.55, vo: 0.45 });
  b.rod('chrome', 0xffffff, 0.002, 0.03, { rz: PI / 2, y: 0.25 }); b.sphere(PL, 0xd81e1e, 0.007, { y: 0.268, ws: 8, hs: 6, glow: 0.6 });
  for (const s of [-1, 1]) {
    b.box(PA, 0x9aa4b0, 0.02, 0.07, 0.025, { x: s * 0.052, y: 0.13, rz: s * 0.15, b: 0.004 });
    b.box(PA, 0x6a7480, 0.028, 0.09, 0.03, { x: s * 0.022, y: 0.045, b: 0.004 });
    b.box(PA, 0x4a5460, 0.034, 0.014, 0.05, { x: s * 0.022, y: 0.007, z: 0.008, b: 0.003 });
    b.cyl('chrome', 0xffffff, 0.006, 0.006, { rz: s * PI / 2, x: s * 0.03, y: 0.21, seg: 8 });
  }
} };
K.block = { n: 'Wooden block', c: 'toy', l: 1, m: 0.06, h: 'blunt', b(b) {
  const g = boxGeo(0.05, 0.05, 0.05, 0.003), U = g.attributes.uv, F = g.attributes.face;
  for (let i = 0; i < U.count; i++) { const f = F.getX(i), q = [0, 0, 1, 2, 3, 1, 2, 3][f] ?? 0; U.setXY(i, U.getX(i) * 0.5 + (q & 1) * 0.5, U.getY(i) * 0.5 + (q >> 1 ? 0 : 0.5)); }
  F.array.fill(0);
  b.add(g, 'l_abc', 0xffffff);
} };
K.duck = { n: 'Rubber duck', c: 'toy', l: 1, m: 0.05, h: null, b(b) {
  b.sphere(PL, 0xf2c81a, 0.045, { y: 0.036, sx: 1.25, sy: 0.82, ws: 12, hs: 8 });
  b.sphere(PL, 0xf2c81a, 0.03, { x: 0.03, y: 0.08, ws: 10, hs: 7 });
  b.sphere(PL, 0xf2c81a, 0.018, { x: -0.052, y: 0.055, sy: 1.2, ws: 7, hs: 5 });
  b.sphere(PL, 0xe8641c, 0.016, { x: 0.062, y: 0.075, sy: 0.4, sz: 0.8, ws: 8, hs: 5 });
  for (const s of [-1, 1]) b.sphere(PL, 0x0c0c0c, 0.005, { x: 0.048, y: 0.09, z: s * 0.017, ws: 6, hs: 4 });
} };
K.ball = { n: 'Rubber ball', c: 'toy', l: 1, m: 0.35, h: 'blunt', b(b) {
  b.sphere(PL, 0xc8281c, 0.11, { y: 0.11, ws: 16, hs: 11 });
  b.torus(PL, 0xe8d8c0, 0.11, 0.004, { y: 0.11, rx: PI / 2, ts: 24, rs: 4 });
} };
K.train = { n: 'Toy train', c: 'toy', l: 1, m: 0.4, h: 'blunt', b(b) {
  b.box(PA, 0x1a1a1a, 0.2, 0.02, 0.07, { y: 0.03, b: 0.003 });
  b.rod(PA, 0xc81e1e, 0.033, 0.11, { x: 0.04, y: 0.075, seg: 14 });
  b.rod(PA, 0x1a1a1a, 0.035, 0.012, { x: 0.096, y: 0.075, seg: 14 });
  b.cyl(PA, 0x1a1a1a, 0.012, 0.045, { r2: 0.01, x: 0.075, y: 0.1, seg: 10 }); b.cyl(PA, 0x1a1a1a, 0.018, 0.008, { x: 0.075, y: 0.142, seg: 10 });
  b.sphere(PA, 0xd8b040, 0.016, { x: 0.03, y: 0.105, ws: 8, hs: 6 });
  b.box(PA, 0x2a6a3a, 0.07, 0.08, 0.075, { x: -0.06, y: 0.08, b: 0.004 }); b.box(PA, 0x1a1a1a, 0.085, 0.008, 0.085, { x: -0.06, y: 0.122, b: 0.002 });
  for (const s of [-1, 1]) b.box('glass', 0xe8d080, 0.03, 0.025, 0.002, { x: -0.06, y: 0.095, z: s * 0.038 });
  b.ext(PA, 0xc81e1e, [[0.1, 0.0], [0.13, 0.0], [0.1, 0.035]], 0.06, { bevel: 0.002, y: 0.008 });
  for (const x of [-0.07, -0.02, 0.04]) for (const s of [-1, 1]) b.cyl(PA, 0xc81e1e, x < 0 ? 0.024 : 0.016, 0.008, { c: true, rx: PI / 2, x, y: x < 0 ? 0.024 : 0.016, z: s * 0.04, seg: 10 });
} };
K.rockinghorse = { n: 'Rocking horse', c: 'toy', l: 1, m: 6, h: 'blunt', b(b) {
  const arc = (R, r, a0, a1) => { const p = []; for (let i = 0; i <= 16; i++) { const a = mix(a0, a1, i / 16); p.push([Math.sin(a) * R, R - Math.cos(a) * R]); } for (let i = 16; i >= 0; i--) { const a = mix(a0, a1, i / 16); p.push([Math.sin(a) * (R + r), R - Math.cos(a) * (R + r) + r * 0.1]); } return p; };
  for (const s of [-1, 1]) b.ext('wood2', 0xffffff, arc(1.1, 0.04, -0.42, 0.42).map(([x, y]) => [x, y]), 0.03, { z: s * 0.17, bevel: 0.006 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(PA, 0xe8dcc8, 0.04, 0.3, 0.035, { x: sx * 0.2, y: 0.22, z: sz * 0.11, rz: -sx * 0.25, rx: sz * 0.32, b: 0.006 });
  b.loft(PA, 0xe8dcc8, [[-0.27, 0.4, 0, 0.07, 0.07, 2.2], [-0.2, 0.42, 0, 0.1, 0.1, 2.2], [0.15, 0.42, 0, 0.1, 0.1, 2.2], [0.25, 0.46, 0, 0.08, 0.08, 2.2]], { axis: 'x', seg: 12 });
  b.ext(PA, 0xe8dcc8, [[0.17, 0.42], [0.27, 0.42], [0.36, 0.62, 0.03], [0.42, 0.62, 0.02], [0.43, 0.67, 0.02], [0.34, 0.74, 0.04], [0.28, 0.7], [0.2, 0.5]], 0.08, { bevel: 0.02 });
  b.ext('plush', 0x5a3a1a, [[0.18, 0.5], [0.27, 0.72], [0.32, 0.76], [0.29, 0.69], [0.22, 0.5]], 0.09, { bevel: 0.01 });
  b.box(PA, 0xb81f17, 0.18, 0.02, 0.22, { x: -0.04, y: 0.51, b: 0.01 });
  b.rod(WO, 0xd8a870, 0.012, 0.2, { ry: PI / 2, x: 0.3, y: 0.6 });
  for (const s of [-1, 1]) b.sphere(PL, 0x0c0c0c, 0.012, { x: 0.38, y: 0.66, z: s * 0.04, ws: 6, hs: 4 });
  b.tube('plush', 0x5a3a1a, [[-0.27, 0.42, 0], [-0.33, 0.36, 0], [-0.36, 0.25, 0.02]], 0.025, { seg: 6, n: 8 });
} };
K.drum = { n: 'Toy drum', c: 'toy', l: 1, m: 0.8, h: 'blunt', b(b) {
  b.lathe('l_drum', 0xffffff, [[0, 0, 'plain', 0xf4f0e4], [0.115, 0, PA, 0xd8b040], [0.12, 0.004], [0.12, 0.018, 'l_drum', 0xffffff], [0.12, 0.122, PA, 0xd8b040], [0.12, 0.136], [0.115, 0.14, 'plain', 0xf4f0e4], [0, 0.14]], { seg: 22 });
  for (const s of [-1, 1]) b.rod(WO, 0xe8c090, 0.006, 0.26, { y: 0.147, z: s * 0.03, ry: s * 0.3, seg: 6 });
} };
K.jackbox = { n: 'Jack-in-the-box', c: 'toy', l: 1, m: 0.5, h: 'blunt', b(b) {
  b.box('l_jack', 0xffffff, 0.12, 0.12, 0.12, { y: 0.06, b: 0.004 });
  b.box(PA, 0xd81e1e, 0.126, 0.012, 0.126, { y: 0.126, b: 0.004 });
  b.rod(ST, C.steel, 0.004, 0.03, { x: 0.075, y: 0.06 }); b.box(ST, C.steel, 0.004, 0.04, 0.008, { x: 0.09, y: 0.075 }); b.cyl(WO, 0xd81e1e, 0.008, 0.02, { rz: -PI / 2, x: 0.092, y: 0.095, seg: 8 });
} };
function gameBox(b, lbl, col) { b.box({ all: 'plain', top: lbl }, { all: col, top: 0xffffff }, 0.4, 0.055, 0.27, { y: 0.0275, b: 0.003 }); b.box('plain', 0xe8e4d8, 0.398, 0.004, 0.268, { y: 0.002, b: 0.001 }); }
K.game1 = { n: 'Board game (Castle Quest)', c: 'toy', l: 1, m: 0.8, h: null, b(b) { gameBox(b, 'l_game1', 0x1a3a7a); } };
K.game2 = { n: "Board game (Pirate's Gold)", c: 'toy', l: 1, m: 0.8, h: null, b(b) { gameBox(b, 'l_game2', 0xc84a1a); } };
K.game3 = { n: 'Board game (Mystery Manor)', c: 'toy', l: 1, m: 0.8, h: null, b(b) { gameBox(b, 'l_game3', 0x2a1a3a); } };

// ---- house, kitchen, garage
function can(b, lbl, r, h, top = 0xc8ccd0) {
  b.lathe(ST, top, [[0, 0.002], [r - 0.003, 0], [r, 0.006], [r + 0.0004, 0.01, lbl, 0xffffff], [r + 0.0004, h - 0.01, ST, top], [r, h - 0.004], [r - 0.0015, h], [r - 0.004, h - 0.003], [0, h - 0.003]], { seg: 11 });
}
K.soup = { n: 'Can of soup', c: 'kitchen', l: 1, m: 0.4, h: 'blunt', b(b) { can(b, 'l_soup', 0.033, 0.1); } };
K.beans = { n: 'Can of beans', c: 'kitchen', l: 1, m: 0.45, h: 'blunt', b(b) { can(b, 'l_beans', 0.037, 0.11); } };
K.soda = { n: 'Soda can', c: 'kitchen', l: 1, m: 0.37, h: 'blunt', b(b) {
  b.lathe(ST, 0xd8dce0, [[0, 0.006], [0.022, 0], [0.028, 0.002], [0.033, 0.012, 'l_soda', 0xffffff], [0.033, 0.104, ST, 0xd8dce0], [0.028, 0.116], [0.027, 0.122], [0.0255, 0.1215], [0.024, 0.118], [0, 0.118]], { seg: 12 });
  b.box(ST, 0xc0c4c8, 0.012, 0.001, 0.02, { y: 0.1185, z: 0.008, b: 0.0003 });
} };
K.jar = { n: 'Mason jar', c: 'kitchen', l: 1, m: 0.6, h: 'blunt', b(b) {
  b.lathe('glass', 0xe0a050, [[0, 0], [0.04, 0], [0.045, 0.008], [0.045, 0.05, 'l_jar', 0xffffff], [0.045, 0.1, 'glass', 0xe0a050], [0.045, 0.125], [0.035, 0.147, ST, 0xd0b050], [0.036, 0.166], [0, 0.168]], { seg: 10 });
} };
K.bottle = { n: 'Beer bottle', c: 'kitchen', l: 1, m: 0.5, h: 'blunt', b(b) {
  b.lathe('glass', 0x5a3010, [[0, 0.003], [0.028, 0], [0.031, 0.005], [0.031, 0.055, 'l_bottle', 0xffffff], [0.031, 0.115, 'glass', 0x5a3010], [0.031, 0.135], [0.02, 0.165], [0.0125, 0.185], [0.0125, 0.21], [0.0145, 0.212, ST, 0xd0b040], [0.0145, 0.222], [0, 0.222]], { seg: 10 });
} };
function jug(b, col, lbl, cap, w = 0.08, d = 0.065, h = 0.25) {
  b.loft(PL, col, [[0, 0, 0, w - 0.006, d - 0.006, 3], [0, 0.012, 0, w, d, 3.5], [0, h * 0.78, 0, w, d, 3.5], [0, h * 0.94, 0, w * 0.7, d * 0.75, 3], [0, h, 0, 0.022, 0.022, 2]], { axis: 'y', seg: 18 });
  b.cyl(PL, cap, 0.024, 0.03, { y: h - 0.005, seg: 12 });
  b.tube(PL, col, [[0, h * 0.9, -d * 0.6], [0, h * 0.95, -d * 1.05], [0, h * 0.6, -d * 1.1], [0, h * 0.5, -d * 0.7]], 0.014, { seg: 6, n: 12 });
  b.box(lbl, 0xffffff, w * 1.4, h * 0.45, 0.001, { y: h * 0.42, z: d + 0.0005 });
}
K.bleach = { n: 'Bleach jug', c: 'house', l: 1, m: 1.5, h: 'blunt', b(b) { jug(b, 0xf4f6f8, 'l_bleach', 0x1d5fb0); } };
K.detergent = { n: 'Laundry detergent', c: 'house', l: 1, m: 2, h: 'blunt', b(b) { jug(b, 0xf08a10, 'l_detergent', 0x1a6ac0, 0.09, 0.07, 0.28); } };
K.motoroil = { n: 'Motor oil', c: 'garage', l: 1, m: 0.9, h: 'blunt', b(b) { jug(b, 0x1a1a1a, 'l_oil', 0xe8c010, 0.05, 0.035, 0.22); } };
K.cereal = { n: 'Cereal box', c: 'kitchen', l: 1, m: 0.5, h: null, b(b) { b.box({ all: 'plain', pz: 'l_cereal', nz: 'l_cereal' }, { all: 0xd2281c, pz: 0xffffff, nz: 0xffffff }, 0.19, 0.28, 0.07, { y: 0.14, b: 0.002 }); } };
K.flakes = { n: 'Cereal box (flakes)', c: 'kitchen', l: 1, m: 0.45, h: null, b(b) { b.box({ all: 'plain', pz: 'l_flakes', nz: 'l_flakes' }, { all: 0x2a7a3a, pz: 0xffffff, nz: 0xffffff }, 0.2, 0.3, 0.065, { y: 0.15, b: 0.002 }); } };
function cardBox(b, w, h, d, q, open) {
  const o = { b: 0.004, us: 0.5, vs: 0.5, uo: (q & 1) * 0.5, vo: q >> 1 ? 0 : 0.5 };
  b.box({ all: 'cardboard', pz: 'l_box', px: 'l_box' }, 0xffffff, w, h, d, { y: h / 2, ...o });
  b.box('plastic', 0xc8a868, 0.062, h + 0.002, d + 0.002, { y: h / 2, b: 0.0005 });
  b.box('cardboard', 0x9a7448, w + 0.001, 0.0006, 0.004, { y: h, b: 0 });
  if (open) for (const s of [-1, 1]) b.box('cardboard', 0xe8d0b0, w * 0.98, 0.004, d * 0.45, { y: h + d * 0.18, z: s * d * 0.33, rx: s * 1.2, b: 0.001 });
}
K.boxS = { n: 'Cardboard box (small)', c: 'house', l: 1, m: 1.5, h: null, b(b) { cardBox(b, 0.3, 0.24, 0.3, 1); } };
K.boxM = { n: 'Cardboard box (medium)', c: 'house', l: 1, m: 3, h: null, b(b) { cardBox(b, 0.46, 0.34, 0.4, 0); } };
K.boxL = { n: 'Cardboard box (large)', c: 'house', l: 1, m: 6, h: null, b(b) { cardBox(b, 0.6, 0.45, 0.5, 3); } };
K.filebox = { n: 'File box', c: 'house', l: 1, m: 5, h: null, b(b) { cardBox(b, 0.4, 0.28, 0.32, 2); b.box('cardboard', 0xe0cfa8, 0.41, 0.06, 0.33, { y: 0.255, b: 0.003 }); } };
K.bin = { n: 'Storage tote', c: 'house', l: 1, m: 3, h: null, b(b) {
  b.loft(PL, 0x9aa4ac, [[0, 0.0, 0, 0.24, 0.165, 7], [0, 0.31, 0, 0.275, 0.19, 7]], { axis: 'y', seg: 24 });
  b.box(PL, 0x2a5aa0, 0.6, 0.03, 0.42, { y: 0.325, b: 0.012 });
  b.box(PL, 0x22508e, 0.5, 0.012, 0.3, { y: 0.345, b: 0.006 });
  for (const s of [-1, 1]) b.box(PL, 0x2a5aa0, 0.02, 0.06, 0.1, { x: s * 0.29, y: 0.3, b: 0.005 });
} };
function book(b, q, w, t, d, col) {
  const o = { us: 0.5, vs: 0.5, uo: (q & 1) * 0.5, vo: q >> 1 ? 0 : 0.5 };
  b.box('paper', 0xffffff, w - 0.006, t - 0.004, d - 0.006, { y: t / 2, x: 0.002, b: 0.0005 });
  b.box({ all: 'fabric', top: 'l_book' }, { all: col, top: 0xffffff }, w, 0.0025, d, { y: t - 0.00125, b: 0.0008, ...o });
  b.box({ all: 'fabric', top: 'l_book', bot: 'l_book' }, { all: col, top: 0xffffff, bot: 0xffffff }, w, 0.0025, d, { y: 0.00125, b: 0.0008, ...o });
  b.box('fabric', col, 0.004, t, d, { x: -w / 2 + 0.002, y: t / 2, b: 0.0015 });
}
K.book = { n: 'Book', c: 'house', l: 1, m: 0.6, h: 'blunt', b(b) { book(b, 0, 0.155, 0.032, 0.23, 0x7a1a1a); } };
K.book2 = { n: 'Book (repair manual)', c: 'house', l: 1, m: 0.9, h: 'blunt', b(b) { book(b, 1, 0.19, 0.04, 0.26, 0x1a3a5a); } };
K.bible = { n: 'Old bible', c: 'house', l: 1, m: 1.1, h: 'blunt', b(b) { book(b, 3, 0.15, 0.055, 0.22, 0x3a2a1a); } };
K.magazine = { n: 'Magazine', c: 'house', l: 1, m: 0.2, h: null, b(b) { b.box({ all: 'paper', top: 'l_mag' }, { all: 0xffffff }, 0.21, 0.005, 0.28, { y: 0.0025, b: 0.0005 }); } };
K.lamp = { n: 'Table lamp', c: 'house', l: 1, m: 1.5, h: 'blunt', b(b) {
  b.lathe(PL, 0x5a7a6a, [[0, 0], [0.075, 0], [0.08, 0.012], [0.07, 0.03], [0.05, 0.05], [0.07, 0.15], [0.075, 0.2], [0.05, 0.25], [0.02, 0.27], [0.012, 0.28, 'chrome', 0xffffff], [0.008, 0.29], [0.008, 0.38], [0.014, 0.385], [0.014, 0.42], [0, 0.42]], { seg: 16 });
  b.lathe('fabric', 0xe8dcc0, [[0.17, 0.3], [0.11, 0.52], [0.105, 0.52], [0.165, 0.3], [0.17, 0.3]], { seg: 20, wear: false });
  b.sphere('glass', 0xfffaf0, 0.03, { y: 0.44, ws: 8, hs: 6 });
} };
K.radio = { n: 'Old radio', c: 'house', l: 1, m: 1.5, h: 'blunt', b(b) {
  b.box({ all: 'wood2', pz: 'l_radio' }, 0xffffff, 0.3, 0.17, 0.1, { y: 0.085, b: 0.012 });
  for (const x of [0.07, 0.12]) b.cyl(PL, 0x2a1a10, 0.012, 0.012, { rx: PI / 2, x, y: 0.045, z: 0.05, seg: 12 });
  b.tube('chrome', 0xffffff, [[-0.1, 0.17, 0], [-0.08, 0.215, 0], [0.08, 0.215, 0], [0.1, 0.17, 0]], 0.005, { seg: 6, n: 12 });
  b.rod('chrome', 0xffffff, 0.002, 0.3, { x: 0.1, y: 0.32, rz: 1.2, seg: 5 });
} };
K.tv = { n: 'Old TV', c: 'house', l: 1, m: 15, h: 'blunt', b(b) {
  b.box(PL, 0x34322e, 0.46, 0.4, 0.07, { y: 0.2, z: 0.15, b: 0.018 });
  b.loft(PL, 0x2a2826, [[0, 0.2, 0.12, 0.215, 0.185, 5], [0, 0.21, -0.05, 0.18, 0.16, 4], [0, 0.22, -0.22, 0.11, 0.1, 3]], { seg: 16 });
  b.box('l_tv', 0xffffff, 0.32, 0.25, 0.01, { x: -0.04, y: 0.21, z: 0.182, b: 0.012 });
  b.box(PL, 0x5a5650, 0.08, 0.3, 0.002, { x: 0.17, y: 0.2, z: 0.186 });
  for (const y of [0.29, 0.22]) b.cyl(PL, 0x161616, 0.018, 0.018, { rx: PI / 2, x: 0.17, y, z: 0.185, seg: 14 });
  b.box('grille', 0x8a8a84, 0.06, 0.06, 0.003, { x: 0.17, y: 0.1, z: 0.187 });
  for (const s of [-1, 1]) b.rod('chrome', 0xffffff, 0.003, 0.5, { x: s * 0.13, y: 0.6, z: -0.05, rz: s * 1.05 + PI, seg: 5 });
  b.sphere(PL, 0x161616, 0.035, { y: 0.415, z: -0.05, sy: 0.5, ws: 10, hs: 6 });
} };
K.fan = { n: 'Box fan', c: 'house', l: 1, m: 2, h: 'blunt', b(b) {
  b.box({ all: PL, pz: 'grille', nz: 'grille' }, { all: 0xe8e4d8, pz: 0x9a9890, nz: 0x9a9890 }, 0.5, 0.5, 0.11, { y: 0.25, b: 0.02 });
  b.box(PL, 0xe8e4d8, 0.12, 0.03, 0.04, { y: 0.49, b: 0.01 });
  b.cyl(PL, 0x2a2a2a, 0.012, 0.012, { x: 0.2, y: 0.47, rx: -PI / 2, z: 0.05, seg: 10 });
  b.lathe(PL, 0x2a2a2a, [[0.2, 0], [0.2, 0.004], [0.04, 0.004], [0, 0.006]], { seg: 20, rx: PI / 2, y: 0.25, z: 0.056 });
} };
K.clock = { n: 'Wall clock', c: 'house', l: 1, m: 0.6, h: 'blunt', b(b) { b.lathe(PL, 0x1a1a1a, [[0, 0], [0.15, 0], [0.152, 0.03], [0.148, 0.04], [0.138, 0.04, 'l_clock', 0xffffff], [0, 0.036]], { seg: 24 }); } };
K.frame = { n: 'Picture frame', c: 'house', l: 1, m: 0.5, h: 'blunt', b(b) {
  b.ext('wood2', 0xd8a060, [[-0.125, -0.155], [0.125, -0.155], [0.125, 0.155], [-0.125, 0.155]], 0.02, { ...flat, y: 0.01, bevel: 0.004, holes: [[[-0.095, -0.125], [0.095, -0.125], [0.095, 0.125], [-0.095, 0.125]]] });
  b.box({ all: 'cardboard', top: 'l_photo' }, 0xffffff, 0.2, 0.012, 0.26, { y: 0.006, b: 0 });
} };
K.pot = { n: 'Cooking pot', c: 'kitchen', l: 1, m: 1.2, h: 'blunt', b(b) {
  b.lathe(ST, 0xd0d4d8, [[0, 0], [0.105, 0], [0.11, 0.006], [0.11, 0.17], [0.114, 0.174], [0.105, 0.17], [0.105, 0.008], [0, 0.008]], { seg: 22 });
  b.lathe(ST, 0xc8ccd0, [[0.108, 0.17], [0.09, 0.19], [0.03, 0.2], [0.014, 0.2, PL, 0x1a1a1a], [0.016, 0.22], [0, 0.222]], { seg: 22 });
  for (const s of [-1, 1]) b.torus(ST, 0xc0c4c8, 0.022, 0.0045, { x: s * 0.118, y: 0.14, ry: PI / 2, arc: PI, rz: 0, ts: 8, rs: 5, rx: 0 });
} };
K.pan = { n: 'Frying pan', c: 'kitchen', l: 1, m: 1.8, h: 'blunt', b(b) {
  b.lathe('iron', 0x8a8a8a, [[0, 0], [0.1, 0], [0.128, 0.045], [0.132, 0.048], [0.125, 0.048], [0.097, 0.006], [0, 0.006]], { seg: 22 });
  b.loft('iron', 0x8a8a8a, [[0.12, 0.04, 0, 0.018, 0.008, 3], [0.2, 0.055, 0, 0.014, 0.007, 3], [0.29, 0.07, 0, 0.016, 0.007, 3]], { axis: 'x', seg: 10 });
} };
K.mug = { n: 'Coffee mug', c: 'kitchen', l: 1, m: 0.35, h: 'blunt', b(b) {
  b.lathe(PL, 0xf0ece4, [[0, 0], [0.035, 0], [0.04, 0.005], [0.04, 0.012, 'l_mug', 0xffffff], [0.04, 0.09, PL, 0xf0ece4], [0.0415, 0.095], [0.036, 0.095], [0.035, 0.012, PL, 0x3a2414], [0, 0.07]], { seg: 16 });
  b.torus(PL, 0xf0ece4, 0.026, 0.006, { x: -0.04, y: 0.05, arc: PI, rz: PI / 2, ts: 8, rs: 5 });
} };
K.plate = { n: 'Plate', c: 'kitchen', l: 1, m: 0.4, h: 'blunt', b(b) { b.lathe(PL, 0xf4f4f0, [[0, 0], [0.07, 0], [0.074, 0.006], [0.1, 0.016, 'l_willow', 0xffffff], [0.118, 0.022], [0.12, 0.025, PL, 0xf4f4f0], [0.114, 0.024], [0.07, 0.011], [0, 0.011]], { seg: 22 }); } };
K.kettle = { n: 'Kettle', c: 'kitchen', l: 1, m: 1, h: 'blunt', b(b) {
  b.lathe(PA, 0xc81e1e, [[0, 0], [0.08, 0], [0.095, 0.03], [0.095, 0.08], [0.08, 0.13], [0.04, 0.155, 'chrome', 0xffffff], [0.035, 0.16], [0.015, 0.165, PL, 0x111111], [0.015, 0.185], [0, 0.186]], { seg: 18 });
  b.tube(PA, 0xc81e1e, [[0.075, 0.04, 0], [0.12, 0.09, 0], [0.145, 0.14, 0]], 0.013, { seg: 7, n: 8 });
  b.tube(PL, 0x111111, [[-0.05, 0.14, 0], [-0.03, 0.22, 0], [0.04, 0.22, 0], [0.06, 0.14, 0]], 0.009, { seg: 6, n: 14 });
} };
K.extinguisher = { n: 'Fire extinguisher', c: 'house', l: 1, m: 4.5, h: 'blunt', b(b) {
  b.lathe(PA, 0xc4161c, [[0, 0], [0.06, 0], [0.065, 0.01], [0.065, 0.08, 'l_ext', 0xffffff], [0.065, 0.24, PA, 0xc4161c], [0.065, 0.33], [0.055, 0.37], [0.03, 0.39], [0.018, 0.395, 'chrome', 0xffffff], [0.018, 0.43], [0, 0.43]], { seg: 18 });
  b.box('chrome', 0xffffff, 0.12, 0.012, 0.025, { x: 0.03, y: 0.44, rz: 0.15, b: 0.003 });
  b.box('chrome', 0xffffff, 0.11, 0.01, 0.025, { x: 0.03, y: 0.415, rz: -0.05, b: 0.003 });
  b.cyl('chrome', 0xffffff, 0.014, 0.008, { rx: PI / 2, y: 0.41, z: 0.02, seg: 12 });
  b.tube(RU, 0x111111, [[-0.02, 0.41, 0], [-0.07, 0.38, 0.0], [-0.075, 0.25, 0.01], [-0.07, 0.18, 0.02]], 0.008, { seg: 6, n: 14 });
} };
K.propane = { n: 'Propane tank', c: 'garage', l: 1, m: 9, h: 'blunt', b(b) {
  b.lathe(PA, 0xe8e8e4, [[0.11, 0], [0.12, 0.004], [0.115, 0.05], [0, 0.05]], { seg: 18 });
  b.lathe(PA, 0xe8e8e4, [[0, 0.04], [0.11, 0.05], [0.15, 0.09], [0.155, 0.12], [0.155, 0.32], [0.15, 0.36], [0.1, 0.4], [0, 0.41]], { seg: 20 });
  b.lathe(PA, 0xe8e8e4, [[0.08, 0.38], [0.085, 0.38], [0.09, 0.47], [0.083, 0.47], [0.08, 0.38]], { seg: 18 });
  b.cyl('chrome', C.brass, 0.014, 0.05, { y: 0.4, seg: 10 }); b.torus(PL, 0x1a1a1a, 0.03, 0.006, { y: 0.45, rx: PI / 2, ts: 14, rs: 5 });
  b.box('l_propane', 0xffffff, 0.08, 0.08, 0.001, { y: 0.24, z: 0.155 });
} };
K.gascan = { n: 'Gas can', c: 'garage', l: 1, m: 3, h: 'blunt', b(b) {
  b.box(PL, 0xc81e1e, 0.34, 0.27, 0.19, { y: 0.135, b: 0.03 });
  b.ext(PL, 0xc81e1e, [[-0.15, 0.26], [0.06, 0.26], [0.06, 0.33, 0.02], [-0.15, 0.33, 0.02]], 0.03, { bevel: 0.008, holes: [[[-0.12, 0.275, 0.008], [0.03, 0.275, 0.008], [0.03, 0.31, 0.008], [-0.12, 0.31, 0.008]]] });
  b.cyl(PL, C.black, 0.025, 0.03, { x: 0.12, y: 0.265, seg: 12 });
  b.tube(PL, 0xf2c010, [[0.12, 0.29, 0], [0.14, 0.33, 0], [0.19, 0.36, 0]], 0.012, { seg: 7, n: 8 });
  for (const s of [-1, 1]) b.box('l_gas', 0xffffff, 0.12, 0.12, 0.001, { y: 0.13, z: s * 0.0955, ry: s > 0 ? 0 : PI });
} };
K.carbattery = { n: 'Car battery', c: 'garage', l: 1, m: 18, h: 'blunt', b(b) {
  b.box({ all: PL, top: 'l_carbatt' }, { all: 0x1a1a1a, top: 0xffffff }, 0.26, 0.19, 0.175, { y: 0.095, b: 0.006 });
  for (const [x, c] of [[-0.09, 0xc81e1e], [0.09, 0x1a1a1a]]) { b.cyl('iron', 0x9a9a9a, 0.01, 0.022, { x, y: 0.19, z: 0.06, seg: 10 }); b.cyl(PL, c, 0.016, 0.006, { x, y: 0.19, z: 0.06, seg: 10 }); }
  b.tube(PL, 0x1a1a1a, [[-0.13, 0.17, 0], [-0.1, 0.24, 0], [0.1, 0.24, 0], [0.13, 0.17, 0]], 0.006, { seg: 5, n: 12 });
} };
K.tyre = { n: 'Tyre', c: 'garage', l: 1, m: 9, h: 'blunt', b(b) {
  b.lathe(RU, 0x262626, [[0.2, 0.025], [0.24, 0.002], [0.31, 0.006], [0.325, 0.03, 'tread', 0x5a5a5a], [0.33, 0.1], [0.325, 0.175, RU, 0x262626], [0.31, 0.199], [0.24, 0.203], [0.2, 0.18], [0.198, 0.1], [0.2, 0.025]], { seg: 26, smooth: 0.5 });
} };
K.pipe = { n: 'Steel pipe', c: 'garage', l: 1, m: 2.2, h: 'blunt', b(b) {
  b.lathe('galv', 0xd0d4d8, [[0.012, 0], [0.0168, 0], [0.0168, 0.86], [0.012, 0.86], [0.012, 0]], { seg: 12, rz: -PI / 2, x: -0.45 });
  b.lathe('galv', 0xc0c4c8, [[0.0165, 0], [0.022, 0], [0.023, 0.004], [0.023, 0.04], [0.022, 0.044], [0.0165, 0.044]], { seg: 12, rz: -PI / 2, x: 0.39 });
} };
K.bike = { n: 'Bicycle', c: 'garage', l: 1, m: 12, h: 'blunt', lie: [PI / 2, 0, 0], b(b) {
  const F = 0x1a4a9a, R = 0.33, wb = 0.52;
  for (const x of [-wb, wb]) {
    b.torus(RU, 0x1a1a1a, R, 0.019, { x, y: R + 0.02, ts: 24, rs: 5 });
    b.torus('chrome', 0xffffff, R - 0.022, 0.007, { x, y: R + 0.02, ts: 20, rs: 3 });
    b.cyl(ST, C.steel, 0.018, 0.1, { c: true, rx: PI / 2, x, y: R + 0.02, seg: 8 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.cyl(ST, 0xd0d4d8, 0.0015, R - 0.03, { x: x + Math.cos(a) * 0.004, y: R + 0.02, z: (i & 1 ? 1 : -1) * 0.02, rz: a, seg: 3, e: 0 }); }
  }
  const P = (x, y) => [x, y, 0], hub = [-wb, R + 0.02], bb = [-0.02, 0.32], st = [-0.15, 0.85], ht = [0.42, 0.82], hl = [0.45, 0.7];
  for (const [a, c, r] of [[bb, st, 0.016], [bb, hl, 0.019], [st.map((v, i) => i ? v - 0.05 : v + 0.01), ht, 0.015], [hl, ht, 0.02]]) b.tube(PA, F, [P(...a), P(...c)], r, { seg: 7, n: 2 });
  for (const s of [-1, 1]) { b.tube(PA, F, [[bb[0], bb[1], s * 0.04], [hub[0], hub[1], s * 0.05]], 0.01, { seg: 6, n: 2 }); b.tube(PA, F, [[st[0] + 0.005, st[1] - 0.05, s * 0.02], [hub[0], hub[1], s * 0.05]], 0.009, { seg: 6, n: 2 }); b.tube(PA, F, [[hl[0], hl[1], s * 0.02], [wb, R + 0.02, s * 0.05]], 0.012, { seg: 6, n: 2 }); }
  b.tube('chrome', 0xffffff, [[ht[0], ht[1], 0], [ht[0] - 0.02, 0.95, 0]], 0.012, { seg: 6, n: 2 });
  b.tube('chrome', 0xffffff, [[0.33, 0.97, -0.28], [0.4, 0.95, -0.1], [0.4, 0.95, 0.1], [0.33, 0.97, 0.28]], 0.011, { seg: 6, n: 12 });
  for (const s of [-1, 1]) b.cyl(RU, 0x1a1a1a, 0.016, 0.1, { c: true, rx: PI / 2, x: 0.33, y: 0.97, z: s * 0.25, seg: 8 });
  b.tube('chrome', 0xffffff, [[st[0], st[1], 0], [st[0] - 0.02, 0.95, 0]], 0.012, { seg: 6, n: 2 });
  b.loft('vinyl', 0x1a1a1a, [[-0.3, 0.97, 0, 0.08, 0.03, 2.4], [-0.17, 0.98, 0, 0.07, 0.03, 2.4], [-0.02, 0.97, 0, 0.025, 0.02, 2.4]], { axis: 'x', seg: 12 });
  b.torus(ST, 0x8a8a8a, 0.09, 0.006, { x: bb[0], y: bb[1], z: 0.05, ts: 18, rs: 4 });
  for (const s of [-1, 1]) { b.box(ST, 0x8a8a8a, 0.17, 0.02, 0.01, { x: bb[0] + s * 0.06, y: bb[1] - s * 0.04, z: s * 0.07, rz: s * 0.5 - 0.5, b: 0.003 }); b.box(PL, 0x1a1a1a, 0.08, 0.02, 0.1, { x: bb[0] + s * 0.13, y: bb[1] - s * 0.08, z: s * 0.11, b: 0.004 }); }
} };

// ---- appliances and big house things (static: they stay put and become part of the room)
K.waterheater = { n: 'Water heater', c: 'house', l: 0, m: 60, h: null, cols: 'body', b(b) {
  b.lathe('enamel', 0xe8e6e0, [[0, 0], [0.27, 0], [0.275, 0.05, PA, 0xd8d4c8], [0.28, 0.06, PA, 0xe8e6e0], [0.28, 1.38], [0.27, 1.42], [0.2, 1.46], [0, 1.47]], { seg: 24 });
  b.lathe('galv', 0xd8dce0, [[0.07, 1.45], [0.075, 1.47], [0.075, 1.62], [0.07, 1.62]], { seg: 14 });
  b.box('l_heater', 0xffffff, 0.12, 0.24, 0.001, { x: 0.12, y: 1.0, z: 0.255, ry: 0.45 });
  b.box(PL, 0x2a2a2a, 0.14, 0.12, 0.08, { y: 0.3, z: 0.3, b: 0.012 }); b.cyl(PL, 0xc81e1e, 0.025, 0.02, { rx: PI / 2, y: 0.32, z: 0.34, seg: 12 });
  for (const s of [-1, 1]) b.cyl(ST, 0xc87a40, 0.012, 0.6, { x: s * 0.12, y: 1.44, seg: 8 });
  b.cyl(ST, C.brass, 0.012, 0.05, { rx: PI / 2, y: 0.12, z: 0.27, seg: 10 });
  b.cyl(ST, 0xc87a40, 0.01, 0.4, { x: 0.18, y: 0.9, z: 0.18, seg: 8, rx: 0 });
} };
K.furnace = { n: 'Furnace', c: 'house', l: 0, m: 90, h: null, b(b) {
  const W = 0.56, D = 0.72;
  b.box('enamel', 0xcbc3ad, W, 1.3, D, { y: 0.65, b: 0.008 });
  b.box('enamel', 0xbfb7a0, W + 0.004, 0.55, 0.004, { y: 0.32, z: D / 2 });
  b.box('slots', 0x9a9280, 0.3, 0.12, 0.003, { y: 0.4, z: D / 2 + 0.002 });
  b.box(ST, 0x3a3a3a, W + 0.006, 0.006, D + 0.006, { y: 0.6 });
  b.box('l_furnace', 0xffffff, 0.12, 0.12, 0.002, { x: 0.14, y: 0.95, z: D / 2 + 0.002 });
  b.box('galv', 0xd8dce0, W + 0.04, 0.32, D + 0.04, { y: 1.46, b: 0.004 });
  b.box('galv', 0xc8ccd0, W + 0.06, 0.03, D + 0.06, { y: 1.31, b: 0.004 });
  b.box(PL, 0x1a1a1a, 0.1, 0.04, 0.006, { x: -0.12, y: 0.72, z: D / 2 + 0.002 });
  b.box(PL, 0x30d040, 0.008, 0.008, 0.004, { x: -0.08, y: 0.72, z: D / 2 + 0.006, glow: 2 });
  b.cyl('galv', 0xc8ccd0, 0.075, 0.24, { rz: PI / 2, x: -W / 2 - 0.1, y: 1.15, seg: 14 });
  b.box('enamel', 0xcbc3ad, 0.04, 0.4, 0.62, { x: W / 2 + 0.02, y: 0.4, b: 0.004 });
} };
K.boiler = { n: 'Boiler', c: 'house', l: 0, m: 200, h: null, b(b) {
  b.box(PA, 0x7a1a14, 0.62, 0.95, 0.8, { y: 0.475, b: 0.01 });
  b.box(PA, 0x1a1a1a, 0.64, 0.08, 0.82, { y: 0.04, b: 0.004 });
  b.box('iron', 0x5a5a5a, 0.3, 0.2, 0.06, { y: 0.25, z: 0.43, b: 0.01 });
  b.cyl('chrome', 0xffffff, 0.05, 0.02, { rx: PI / 2, x: 0.18, y: 0.78, z: 0.4, seg: 14 }); b.cyl('plain', 0xf4f0e4, 0.044, 0.004, { rx: PI / 2, x: 0.18, y: 0.78, z: 0.418, seg: 14 });
  b.cyl('iron', 0x2a2a2a, 0.1, 0.5, { y: 0.95, z: -0.1, seg: 14 });
  for (const s of [-1, 1]) b.cyl(ST, 0x3a3a3a, 0.03, 0.6, { x: s * 0.2, y: 0.95, seg: 10 });
  b.box(PL, 0x2a2a2a, 0.14, 0.1, 0.06, { x: -0.15, y: 0.25, z: 0.43, b: 0.008 });
} };
K.washer = { n: 'Washing machine', c: 'house', l: 0, m: 70, h: null, b(b) {
  b.box('enamel', 0xf2f2ee, 0.69, 0.9, 0.68, { y: 0.45, b: 0.02 });
  b.box('enamel', 0xe8e8e4, 0.6, 0.012, 0.42, { y: 0.906, z: 0.07, b: 0.004 });
  b.box({ all: PA, pz: 'l_washer' }, { all: 0xf2f2ee, pz: 0xffffff }, 0.69, 0.18, 0.1, { y: 0.99, z: -0.29, b: 0.015 });
  b.box(ST, 0x3a3a3a, 0.69, 0.06, 0.66, { y: 0.03 });
} };
K.dryer = { n: 'Dryer', c: 'house', l: 0, m: 50, h: null, b(b) {
  b.box('enamel', 0xf2f2ee, 0.69, 0.9, 0.68, { y: 0.45, b: 0.02 });
  b.box({ all: PA, pz: 'l_washer' }, { all: 0xf2f2ee, pz: 0xffffff }, 0.69, 0.18, 0.1, { y: 0.99, z: -0.29, b: 0.015, us: 1 });
  b.lathe('chrome', 0xffffff, [[0.2, 0], [0.22, 0], [0.225, 0.02], [0.2, 0.03], [0.17, 0.02, 'glass', 0x2a3030], [0, 0.015]], { seg: 24, rx: PI / 2, y: 0.5, z: 0.34 });
  b.box(ST, 0x3a3a3a, 0.69, 0.06, 0.66, { y: 0.03 });
  b.cyl('galv', 0xd0d4d8, 0.05, 0.4, { rx: -PI / 2, y: 0.25, z: -0.34, seg: 12 });
} };
K.fridge = { n: 'Old fridge', c: 'house', l: 0, m: 80, h: null, b(b) {
  const col = 0xc8b05a;
  b.box('enamel', col, 0.76, 1.66, 0.7, { y: 0.83, b: 0.045 });
  b.box('enamel', 0xb8a04a, 0.762, 0.01, 0.702, { y: 1.18 });
  for (const y of [1.35, 0.95]) b.box('chrome', 0xffffff, 0.035, y > 1 ? 0.2 : 0.3, 0.03, { x: 0.3, y, z: 0.37, b: 0.008 });
  b.box('slots', 0x2a2a2a, 0.6, 0.08, 0.003, { y: 0.06, z: 0.351 });
  b.box('chrome', 0xffffff, 0.12, 0.025, 0.003, { x: -0.2, y: 1.55, z: 0.351 });
} };
K.freezer = { n: 'Chest freezer', c: 'house', l: 0, m: 60, h: null, lv: [{ y: 0.86, x0: -0.5, x1: 0.5, z0: -0.28, z1: 0.28 }], b(b) {
  b.box('enamel', 0xf0f0ec, 1.1, 0.78, 0.66, { y: 0.39, b: 0.02 });
  b.box('enamel', 0xe8e8e4, 1.1, 0.08, 0.66, { y: 0.82, b: 0.02 });
  b.box(PL, 0x9a9a94, 1.1, 0.012, 0.66, { y: 0.776 });
  b.box('chrome', 0xffffff, 0.25, 0.03, 0.03, { y: 0.8, z: 0.34, b: 0.008 });
  b.box('slots', 0x7a7a74, 0.3, 0.15, 0.003, { x: 0.35, y: 0.15, z: 0.331 });
} };
K.mower = { n: 'Lawn mower', c: 'garage', l: 0, m: 28, h: null, b(b) {
  b.lathe(PA, 0xc81e1e, [[0, 0.06], [0.26, 0.06], [0.27, 0.08], [0.25, 0.17], [0, 0.18]], { seg: 20, sx: 1.1 });
  b.lathe(PA, 0x2a2a2a, [[0, 0.17], [0.1, 0.17], [0.11, 0.24], [0.09, 0.3], [0, 0.31]], { seg: 14 });
  b.cyl(PL, 0x1a1a1a, 0.04, 0.05, { x: 0.05, y: 0.31, seg: 10 });
  for (const x of [-0.24, 0.24]) for (const s of [-1, 1]) b.cyl(RU, 0x1a1a1a, 0.09, 0.04, { c: true, rx: PI / 2, x, y: 0.09, z: s * 0.27, seg: 14 });
  for (const s of [-1, 1]) b.tube(PA, 0x2a2a2a, [[-0.22, 0.16, s * 0.2], [-0.5, 0.6, s * 0.22], [-0.66, 0.92, s * 0.22]], 0.012, { seg: 6, n: 6 });
  b.rod(RU, 0x1a1a1a, 0.015, 0.46, { ry: PI / 2, x: -0.66, y: 0.92 });
  b.box('canvas', 0x3a4a3a, 0.35, 0.3, 0.4, { x: -0.42, y: 0.3, rz: 0.3, b: 0.06 });
} };
K.sofa = { n: 'Old sofa', c: 'furniture', l: 0, m: 50, h: null, lv: [{ y: 0.5, x0: -0.85, x1: 0.85, z0: -0.15, z1: 0.38 }],
  cols: [[-1.0, 0, -0.45, 1.0, 0.45, 0.45], [-1.0, 0, -0.45, 1.0, 0.85, -0.2], [-1.0, 0, -0.45, -0.82, 0.65, 0.45], [0.82, 0, -0.45, 1.0, 0.65, 0.45]], b(b) {
  b.box('plaid', 0xffffff, 2.0, 0.3, 0.9, { y: 0.24, b: 0.04 });
  for (let i = -1; i <= 1; i++) { b.box('plaid', 0xffffff, 0.56, 0.14, 0.62, { x: i * 0.55, y: 0.44, z: 0.08, b: 0.05 }); b.box('plaid', 0xffffff, 0.56, 0.48, 0.2, { x: i * 0.55, y: 0.62, z: -0.3, rx: -0.12, b: 0.07 }); }
  for (const s of [-1, 1]) b.box('plaid', 0xffffff, 0.2, 0.62, 0.9, { x: s * 0.9, y: 0.36, b: 0.07 });
  b.box('plaid', 0xffffff, 2.0, 0.5, 0.16, { y: 0.55, z: -0.37, b: 0.05 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('wood2', 0xffffff, 0.025, 0.09, { r2: 0.02, x: sx * 0.92, z: sz * 0.38, seg: 8 });
} };
K.armchair = { n: 'Armchair', c: 'furniture', l: 0, m: 30, h: null, lv: [{ y: 0.5, x0: -0.25, x1: 0.25, z0: -0.1, z1: 0.35 }],
  cols: [[-0.5, 0, -0.45, 0.5, 0.45, 0.45], [-0.5, 0, -0.45, 0.5, 0.95, -0.2], [-0.5, 0, -0.45, -0.32, 0.65, 0.45], [0.32, 0, -0.45, 0.5, 0.65, 0.45]], b(b) {
  b.box('vinyl', 0x5a3a24, 0.95, 0.3, 0.9, { y: 0.24, b: 0.04 });
  b.box('vinyl', 0x5a3a24, 0.58, 0.14, 0.64, { y: 0.44, z: 0.08, b: 0.05 });
  b.box('vinyl', 0x5a3a24, 0.6, 0.62, 0.2, { y: 0.7, z: -0.32, rx: -0.12, b: 0.07 });
  for (const s of [-1, 1]) b.box('vinyl', 0x5a3a24, 0.19, 0.62, 0.9, { x: s * 0.39, y: 0.36, b: 0.07 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('wood2', 0xffffff, 0.022, 0.09, { r2: 0.018, x: sx * 0.42, z: sz * 0.38, seg: 8 });
} };
K.mattress = { n: 'Mattress', c: 'furniture', l: 0, m: 25, h: null, lv: [{ y: 0.22, x0: -0.6, x1: 0.6, z0: -0.85, z1: 0.85 }], b(b) {
  b.box('quilt', 0xffffff, 1.37, 0.22, 1.9, { y: 0.11, b: 0.05 });
  b.box('fabric', 0xd8d0c0, 1.38, 0.02, 1.91, { y: 0.11, b: 0.008 });
} };
K.chair = { n: 'Wooden chair', c: 'furniture', l: 1, m: 5, h: 'blunt', b(b) {
  b.box('wood2', 0xffffff, 0.42, 0.03, 0.4, { y: 0.45, b: 0.008 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.lathe('wood2', 0xffffff, [[0.014, 0], [0.016, 0.1], [0.019, 0.2], [0.016, 0.3], [0.018, 0.44], [0, 0.44]], { seg: 8, x: sx * 0.18, z: sz * 0.17 });
  for (const sx of [-1, 1]) b.box('wood2', 0xffffff, 0.035, 0.48, 0.03, { x: sx * 0.18, y: 0.7, z: -0.18, rx: -0.08, b: 0.006 });
  for (const y of [0.62, 0.74, 0.86]) b.box('wood2', 0xffffff, 0.36, 0.05, 0.018, { y, z: -0.185 - (y - 0.45) * 0.08, rx: -0.08, b: 0.004 });
  for (const sz of [-1, 1]) b.box('wood2', 0xffffff, 0.36, 0.02, 0.02, { y: 0.15, z: sz * 0.17, b: 0.004 });
} };
K.stool = { n: 'Shop stool', c: 'furniture', l: 1, m: 3, h: 'blunt', b(b) {
  b.cyl('wood', 0xffffff, 0.17, 0.035, { y: 0.6, seg: 18 });
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + PI / 4; b.tube(ST, 0x3a3a3a, [[Math.cos(a) * 0.12, 0.6, Math.sin(a) * 0.12], [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2]], 0.012, { seg: 6, n: 2 }); }
  b.torus(ST, 0x3a3a3a, 0.165, 0.009, { y: 0.22, rx: PI / 2, ts: 18, rs: 5 });
} };
K.table = { n: 'Kitchen table', c: 'furniture', l: 0, m: 25, h: null, lv: [{ y: 0.76, x0: -0.57, x1: 0.57, z0: -0.37, z1: 0.37 }],
  cols: [[-0.6, 0.66, -0.4, 0.6, 0.76, 0.4], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => [x * 0.53 - 0.05, 0, z * 0.33 - 0.05, x * 0.53 + 0.05, 0.66, z * 0.33 + 0.05])], b(b) {
  b.box(PL, 0xd8cfb4, 1.2, 0.03, 0.8, { y: 0.745, b: 0.006 });
  b.box('chrome', 0xffffff, 1.205, 0.025, 0.805, { y: 0.72, b: 0.003 });
  b.box(ST, 0x9a9a9a, 1.1, 0.06, 0.7, { y: 0.69 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('chrome', 0xffffff, 0.016, 0.69, { r2: 0.012, x: sx * 0.53, z: sz * 0.33, seg: 10 });
} };
K.cardtable = { n: 'Folding table', c: 'furniture', l: 0, m: 8, h: null, lv: [{ y: 0.72, x0: -0.4, x1: 0.4, z0: -0.4, z1: 0.4 }],
  cols: [[-0.43, 0.62, -0.43, 0.43, 0.72, 0.43]], b(b) {
  b.box('vinyl', 0x2a2420, 0.86, 0.025, 0.86, { y: 0.71, b: 0.008 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(ST, 0x2a2a2a, 0.01, 0.7, { x: sx * 0.39, z: sz * 0.39, seg: 6 });
} };
// steel shelving: 5 shelves, collision board per shelf
const SH = { w: 1.22, d: 0.46, ys: [0.12, 0.52, 0.92, 1.32, 1.74] };
K.metalshelf = { n: 'Steel shelving', c: 'furniture', l: 0, m: 25, h: null,
  lv: SH.ys.map(y => ({ y: y + 0.012, x0: -0.58, x1: 0.58, z0: -0.2, z1: 0.2 })),
  cols: SH.ys.map(y => [-0.61, y + 0.012 - 0.1, -0.23, 0.61, y + 0.012, 0.23]), b(b) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.box(PA, 0x6a7078, 0.035, 1.84, 0.004, { x: sx * (0.61 - 0.0175), y: 0.92, z: sz * 0.228, b: 0 }); b.box(PA, 0x6a7078, 0.004, 1.84, 0.035, { x: sx * 0.608, y: 0.92, z: sz * (0.23 - 0.0175), b: 0 }); }
  for (const y of SH.ys) { b.box(PA, 0x7a8088, SH.w, 0.024, SH.d, { y, b: 0 }); b.box(PA, 0x6a7078, SH.w, 0.03, 0.008, { y: y - 0.01, z: SH.d / 2 - 0.004, b: 0 }); }
  for (const sx of [-1, 1]) b.tube(ST, 0x6a7078, [[sx * 0.61, 0.15, -0.23], [sx * 0.61, 1.7, 0.23]], 0.004, { seg: 4, n: 2 });
} };
const WS = { ys: [0.08, 0.6, 1.12, 1.62] };
K.woodshelf = { n: 'Wooden shelves', c: 'furniture', l: 0, m: 30, h: null,
  lv: WS.ys.map(y => ({ y: y + 0.018, x0: -0.7, x1: 0.7, z0: -0.2, z1: 0.2 })),
  cols: WS.ys.map(y => [-0.75, y + 0.018 - 0.1, -0.24, 0.75, y + 0.018, 0.24]), b(b) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('oldwood', 0xffffff, 0.04, 1.8, 0.09, { x: sx * 0.73, y: 0.9, z: sz * 0.2, b: 0.004 });
  for (const y of WS.ys) { b.box('plywood', 0xd8c8a8, 1.52, 0.018, 0.48, { y: y + 0.009, b: 0 }); for (const sz of [-1, 1]) b.box('oldwood', 0xffffff, 1.5, 0.09, 0.04, { y: y - 0.045, z: sz * 0.2, b: 0 }); }
} };
K.workbench = { n: 'Workbench', c: 'furniture', l: 0, m: 80, h: null,
  lv: [{ y: 0.9, x0: -0.95, x1: 0.95, z0: -0.25, z1: 0.32 }, { y: 0.2, x0: -0.88, x1: 0.88, z0: -0.25, z1: 0.3 }],
  cols: [[-1.0, 0.8, -0.35, 1.0, 0.9, 0.35], [-0.95, 0.1, -0.33, 0.95, 0.2, 0.33], [-1.0, 0.9, -0.45, 1.0, 1.95, -0.35], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => [x * 0.93 - 0.05, 0, z * 0.3 - 0.05, x * 0.93 + 0.05, 0.8, z * 0.3 + 0.05])], b(b) {
  for (let i = 0; i < 5; i++) b.box('wood', 0xffffff, 2.0, 0.045, 0.14, { y: 0.8775, z: -0.28 + i * 0.14, b: 0.004 });
  b.box('wood', 0xe0c8a0, 2.02, 0.12, 0.04, { y: 0.81, z: 0.34, b: 0.004 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood', 0xe8d0a8, 0.09, 0.85, 0.09, { x: sx * 0.93, y: 0.425, z: sz * 0.3, b: 0.006 });
  b.box('plywood', 0xffffff, 1.9, 0.018, 0.62, { y: 0.19, b: 0.003 });
  for (const sz of [-1, 1]) b.box('wood', 0xe8d0a8, 1.86, 0.09, 0.04, { y: 0.14, z: sz * 0.3, b: 0.004 });
  b.box('pegboard', 0xffffff, 2.0, 1.05, 0.006, { y: 1.425, z: -0.37 });
  for (const sx of [-1, 0, 1]) b.box('wood', 0xe8d0a8, 0.04, 1.05, 0.04, { x: sx * 0.98, y: 1.425, z: -0.395, b: 0.004 });
  b.box('wood', 0xe8d0a8, 2.0, 0.04, 0.12, { y: 1.95, z: -0.33, b: 0.004 });
  // vise on the front corner
  b.box(PA, 0x2a4a7a, 0.12, 0.08, 0.16, { x: 0.75, y: 0.94, z: 0.28, b: 0.008 }); b.box(PA, 0x2a4a7a, 0.12, 0.06, 0.04, { x: 0.75, y: 0.95, z: 0.41, b: 0.006 });
  b.rod(ST, 0xd0d4d8, 0.008, 0.2, { ry: PI / 2, x: 0.75, y: 0.93, z: 0.46 }); b.rod(ST, 0xd0d4d8, 0.005, 0.16, { x: 0.75, y: 0.93, z: 0.53 });
  // hooks
  for (let i = 0; i < 14; i += 2) b.tube(ST, 0xb0b4b8, [[-0.9 + i * 0.13, 1.3 + (i % 3) * 0.18, -0.366], [-0.9 + i * 0.13, 1.3 + (i % 3) * 0.18, -0.3], [-0.9 + i * 0.13, 1.33 + (i % 3) * 0.18, -0.29]], 0.0025, { seg: 4, n: 4 });
} };
K.filecab = { n: 'Filing cabinet', c: 'furniture', l: 0, m: 40, h: null, lv: [{ y: 1.32, x0: -0.2, x1: 0.2, z0: -0.3, z1: 0.3 }], b(b) {
  b.box(PA, 0x7a8474, 0.46, 1.32, 0.7, { y: 0.66, b: 0.006 });
  for (let i = 0; i < 4; i++) { const y = 0.17 + i * 0.32; b.box(PA, 0x868f80, 0.43, 0.3, 0.012, { y, z: 0.355, b: 0.004 }); b.box('chrome', 0xffffff, 0.14, 0.025, 0.025, { y: y + 0.06, z: 0.37, b: 0.006 }); b.box('chrome', 0xffffff, 0.08, 0.04, 0.004, { y: y + 0.11, z: 0.363 }); b.box('paper', 0xffffff, 0.07, 0.03, 0.004, { y: y + 0.11, z: 0.364 }); }
} };
K.breaker = { n: 'Breaker box', c: 'house', l: 0, m: 15, h: null, cols: [], b(b) {
  b.box({ all: PA, pz: 'l_breaker' }, { all: 0x8a8e92, pz: 0xffffff }, 0.36, 0.6, 0.1, { y: 0.3, b: 0.006 });
  b.box(PA, 0x9a9ea2, 0.36, 0.6, 0.012, { x: -0.19, y: 0.3, z: 0.2, ry: -1.3, b: 0.004 });
  b.cyl('galv', 0xb0b4b8, 0.02, 0.6, { x: 0.1, y: 0.6, seg: 8 }); b.cyl('galv', 0xb0b4b8, 0.016, 0.6, { x: -0.08, y: 0.6, seg: 8 });
} };
K.lally = { n: 'Steel column', c: 'house', l: 0, m: 40, h: null, b(b) {
  b.box(ST, 0x5a5e64, 0.2, 0.012, 0.2, { y: 0.006 }); b.box(ST, 0x5a5e64, 0.2, 0.012, 0.2, { y: 2.434 });
  b.cyl(PA, 0x5a6468, 0.05, 2.42, { y: 0.01, seg: 14 });
} };
K.stairs = { n: 'Basement stairs', c: 'house', l: 0, m: 200, h: null, cols: 'steps', b(b) {
  // 12 open-backed steps rising along -z, 0.2 m each, 0.9 m wide, with stringers and a rail
  for (let i = 0; i < 12; i++) { const y = (i + 1) * 0.2, z = -i * 0.25; b.box('oldwood', 0xffffff, 0.9, 0.035, 0.28, { y: y - 0.0175, z, b: 0.004 }); if (i % 3 === 0) b.box('oldwood', 0xd8d0c0, 0.88, 0.16, 0.02, { y: y - 0.115, z: z + 0.12, b: 0.003 }); }
  for (const s of [-1, 1]) b.ext('oldwood', 0xc8b8a0, [[0.14, 0], [-2.85, 2.33], [-2.9, 2.33], [-2.9, 2.2], [0.06, -0.12], [0.14, -0.12]].map(([z, y]) => [-z, y]), 0.04, { ry: PI / 2, x: s * 0.47, y: 0.12, bevel: 0.004 });
  b.tube(WO, 0xd8b890, [[0.5, 0.95, 0.1], [0.5, 3.35, -2.9]], 0.025, { seg: 8, n: 2 });
  for (const z of [0.1, -1.4, -2.9]) b.box(WO, 0xd8b890, 0.04, 0.95, 0.04, { x: 0.5, y: 0.2 + (-z * 0.8) + 0.45, z, b: 0.004 });
} };

// ---- camp
K.tent = { n: 'Tent', c: 'camp', l: 0, m: 8, h: null, b(b) {
  b.ext('canvas', 0x5a7a4a, [[-0.75, 0], [0.75, 0], [0.05, 1.15], [-0.05, 1.15]], 2.1, { bevel: 0.01, ry: PI / 2 });
  b.ext('canvas', 0x3a5232, [[-0.45, 0.005], [0.45, 0.005], [0, 0.9]], 0.01, { ry: PI / 2, x: 1.052 });
  b.ext('canvas', 0x6a8a5a, [[-0.75, 0], [0.75, 0], [0.75, 0.02], [-0.75, 0.02]], 2.2, { ry: PI / 2, bevel: 0.002 });
  for (const s of [-1, 1]) { b.cyl(ST, 0x8a9098, 0.01, 1.2, { x: s * 1.06, seg: 6 }); b.tube('canvas', 0xd8d0b8, [[s * 1.06, 1.18, 0], [s * 1.7, 0.02, 0]], 0.003, { seg: 3, n: 2 }); b.cyl(ST, 0x9a9a9a, 0.006, 0.12, { x: s * 1.72, seg: 5 }); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.tube('canvas', 0xd8d0b8, [[sx * 0.6, 0.55, sz * 0.4], [sx * 0.7, 0.02, sz * 1.05]], 0.003, { seg: 3, n: 2 });
} };
K.firering = { n: 'Campfire', c: 'camp', l: 0, m: 60, h: null, cols: [], light: [0, 0.35, 0, 0xff8a30, 1.6, 6], b(b, r) {
  for (let i = 0; i < 13; i++) { const a = i / 13 * TAU, s = 0.09 + r() * 0.05; b.sphere('stone', 0x9a948a - (i % 3) * 0x0a0a0a, s, { x: Math.cos(a) * 0.5, y: s * 0.55, z: Math.sin(a) * 0.5, sx: 1.2 + r() * 0.4, sy: 0.8, ry: r() * 3, ws: 7, hs: 5 }); }
  b.lathe('stone', 0x2a2826, [[0, 0.03], [0.42, 0.005], [0.44, 0]], { seg: 16 });
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.3; b.rod('bark', 0x4a3a2a, 0.05, 0.6, { ry: a, rz: 0.35, x: Math.cos(a) * 0.12, z: -Math.sin(a) * 0.12, y: 0.12, seg: 8 }); }
  for (let i = 0; i < 8; i++) b.sphere('stone', 0xff6a20, 0.03 + r() * 0.03, { x: (r() - 0.5) * 0.3, y: 0.03, z: (r() - 0.5) * 0.3, sy: 0.5, ws: 6, hs: 4, glow: 1.6 });
} };
K.firewood = { n: 'Firewood', c: 'camp', l: 1, m: 1.5, h: 'blunt', b(b) {
  const w = [[0, 0]]; for (let i = 0; i <= 8; i++) { const a = -0.55 + i / 8 * 1.1; w.push([Math.sin(a) * 0.095, Math.cos(a) * 0.095]); }
  b.ext({ all: 'wood', pz: 'endgrain', nz: 'endgrain' }, 0xc89a68, w, 0.4, { bevel: 0.004, ry: PI / 2, rz: PI / 2 + 0.55 });
  const bark = []; for (let i = 0; i <= 8; i++) { const a = -0.57 + i / 8 * 1.14; bark.push([Math.sin(a) * 0.1, Math.cos(a) * 0.1]); } for (let i = 8; i >= 0; i--) { const a = -0.57 + i / 8 * 1.14; bark.push([Math.sin(a) * 0.09, Math.cos(a) * 0.09]); }
  b.ext('bark', 0xffffff, bark, 0.395, { bevel: 0.002, ry: PI / 2, rz: PI / 2 + 0.55 });
} };
K.log = { n: 'Log', c: 'camp', l: 1, m: 6, h: 'blunt', b(b) { b.lathe('bark', 0xffffff, [[0, 0, 'endgrain', 0xffffff], [0.07, 0, 'bark', 0xffffff], [0.075, 0.01], [0.072, 0.3], [0.076, 0.59], [0.071, 0.6, 'endgrain', 0xffffff], [0, 0.6]], { seg: 12, rz: -PI / 2, x: -0.3 }); } };
K.stump = { n: 'Chopping stump', c: 'camp', l: 0, m: 60, h: null, lv: [{ y: 0.45, x0: -0.15, x1: 0.15, z0: -0.15, z1: 0.15 }], b(b) { b.lathe('bark', 0xffffff, [[0, 0], [0.28, 0], [0.26, 0.05], [0.24, 0.42], [0.235, 0.45, 'endgrain', 0xffffff], [0, 0.45]], { seg: 18 }); } };
K.lantern = { n: 'Camp lantern', c: 'camp', l: 1, m: 1.2, h: 'blunt', b(b) {
  b.lathe(PA, 0x2f5a3a, [[0, 0], [0.075, 0], [0.08, 0.01], [0.08, 0.09], [0.06, 0.1, 'chrome', 0xffffff], [0.05, 0.11, 'glass', 0xf8f0d8], [0.052, 0.17], [0.05, 0.22, PA, 0x2f5a3a], [0.07, 0.24], [0.055, 0.27], [0.02, 0.28], [0, 0.285]], { seg: 16 });
  b.tube('chrome', 0xffffff, [[-0.07, 0.24, 0], [-0.06, 0.34, 0], [0, 0.37, 0], [0.06, 0.34, 0], [0.07, 0.24, 0]], 0.0025, { seg: 4, n: 14 });
  b.cyl(PL, 0x1a1a1a, 0.012, 0.02, { rz: -PI / 2, x: 0.08, y: 0.05, seg: 8 });
} };
K.cooler = { n: 'Cooler', c: 'camp', l: 1, m: 4, h: 'blunt', b(b) {
  b.box(PL, 0xc81e1e, 0.56, 0.3, 0.36, { y: 0.15, b: 0.025 });
  b.box(PL, 0xf2f2ee, 0.57, 0.07, 0.37, { y: 0.33, b: 0.025 });
  for (const s of [-1, 1]) b.box(PL, 0xf2f2ee, 0.03, 0.04, 0.16, { x: s * 0.29, y: 0.26, b: 0.008 });
  b.box(PL, 0xd8d8d4, 0.4, 0.008, 0.008, { y: 0.3, z: -0.18 });
} };
K.sleepingbag = { n: 'Sleeping bag', c: 'camp', l: 1, m: 1.5, h: null, b(b) {
  b.lathe('canvas', 0x2a5a8a, [[0, 0, 'fabric', 0x3a6a9a], [0.12, 0, 'canvas', 0x2a5a8a], [0.13, 0.02], [0.13, 0.43], [0.12, 0.45, 'fabric', 0x3a6a9a], [0, 0.45]], { seg: 16, rz: -PI / 2, x: -0.225, y: 0.13 });
  for (const x of [-0.12, 0.12]) b.torus(PL, 0x1a1a1a, 0.132, 0.006, { x, y: 0.13, ry: PI / 2, ts: 18, rs: 4 });
} };
K.campchair = { n: 'Camp chair', c: 'camp', l: 1, m: 3, h: 'blunt', b(b) {
  for (const s of [-1, 1]) { b.tube(ST, 0x2a2a2a, [[s * 0.25, 0, 0.25], [s * 0.25, 0.42, -0.2], [s * 0.26, 0.85, -0.3]], 0.009, { seg: 5, n: 4 }); b.tube(ST, 0x2a2a2a, [[s * 0.25, 0, -0.22], [s * 0.25, 0.42, 0.25], [s * 0.27, 0.6, 0.27]], 0.009, { seg: 5, n: 4 }); b.box('canvas', 0x1f4f7a, 0.06, 0.02, 0.4, { x: s * 0.29, y: 0.62, z: 0.03, b: 0.006 }); }
  b.loft('canvas', 0x1f4f7a, [[-0.24, 0.4, 0.22, 0.004, 0.02, 2], [0, 0.36, 0.0, 0.24, 0.02, 3], [0.0, 0.42, -0.2, 0.24, 0.02, 3], [0, 0.8, -0.3, 0.24, 0.02, 3]], { seg: 8, axis: 'z' });
  b.cyl(PL, 0x2a2a2a, 0.04, 0.08, { x: 0.32, y: 0.55, z: 0.18, seg: 10 });
} };
K.picnictable = { n: 'Picnic table', c: 'camp', l: 0, m: 60, h: null, lv: [{ y: 0.76, x0: -0.85, x1: 0.85, z0: -0.33, z1: 0.33 }],
  cols: [[-0.9, 0.66, -0.36, 0.9, 0.76, 0.36], ...[-1, 1].map(s => [-0.9, 0.35, s * 0.6 - 0.13, 0.9, 0.45, s * 0.6 + 0.13]), ...[-1, 1].map(s => [s * 0.6 - 0.06, 0, -0.75, s * 0.6 + 0.06, 0.35, 0.75])], b(b) {
  for (let i = -2; i <= 2; i++) b.box('oldwood', 0xffffff, 1.8, 0.04, 0.14, { y: 0.74, z: i * 0.145, b: 0.005 });
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) b.box('oldwood', 0xffffff, 1.8, 0.04, 0.12, { y: 0.43, z: s * (0.53 + i * 0.13), b: 0.005 });
  for (const x of [-0.6, 0.6]) { for (const s of [-1, 1]) b.box('oldwood', 0xffffff, 0.06, 0.85, 0.1, { x, y: 0.37, z: s * 0.32, rx: s * 0.6, b: 0.005 }); b.box('oldwood', 0xffffff, 0.06, 0.08, 1.48, { x, y: 0.37, b: 0.005 }); b.box('oldwood', 0xffffff, 0.06, 0.08, 0.66, { x, y: 0.68, b: 0.005 }); }
} };
K.canoe = { n: 'Canoe (upturned)', c: 'camp', l: 0, m: 30, h: null, b(b) {
  const R = []; for (let i = 0; i <= 10; i++) { const t = i / 10, x = (t - 0.5) * 4.6, w = Math.sin(t * PI) ** 0.7 * 0.44 + 0.02, h = 0.33 + 0.12 * Math.abs(t - 0.5) * 2; R.push([x, 0, 0, w, h, 2.1]); }
  b.loft(PA, 0x2a6a3a, R, { axis: 'x', seg: 20, clampY: 0 });
  b.loft(WO, 0xd8b080, R.map(([x, y, z, w, h]) => [x, 0.015, z, w + 0.012, 0.02, 2]), { axis: 'x', seg: 20 });
} };
K.paddle = { n: 'Paddle', c: 'camp', l: 1, m: 1, h: 'blunt', b(b) {
  b.rod(WO, 0xf0d0a0, 0.015, 0.95, { x: -0.25 });
  b.ext(WO, 0xe8c090, [[0.2, -0.02], [0.3, -0.09, 0.04], [0.68, -0.09, 0.08], [0.72, 0, 0.06], [0.68, 0.09, 0.08], [0.3, 0.09, 0.04], [0.2, 0.02]], 0.014, { ...flat, bevel: 0.004 });
  b.box(WO, 0xf0d0a0, 0.03, 0.03, 0.12, { x: -0.73, b: 0.01 });
} };
K.bunkbed = { n: 'Bunk bed', c: 'camp', l: 0, m: 70, h: null, lv: [{ y: 0.47, x0: -0.9, x1: 0.9, z0: -0.4, z1: 0.4 }, { y: 1.45, x0: -0.9, x1: 0.9, z0: -0.4, z1: 0.4 }],
  cols: [[-1.0, 0, -0.46, 1.0, 0.47, 0.46], [-1.0, 1.35, -0.46, 1.0, 1.45, 0.46], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => [x * 0.98 - 0.05, 0.47, z * 0.44 - 0.05, x * 0.98 + 0.05, 1.8, z * 0.44 + 0.05])], b(b) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('oldwood', 0xffffff, 0.07, 1.8, 0.07, { x: sx * 0.98, y: 0.9, z: sz * 0.44, b: 0.006 });
  for (const y of [0.3, 1.28]) { for (const sz of [-1, 1]) b.box('oldwood', 0xffffff, 1.96, 0.14, 0.04, { y, z: sz * 0.44, b: 0.005 }); for (const sx of [-1, 1]) b.box('oldwood', 0xffffff, 0.04, 0.14, 0.86, { x: sx * 0.97, y, b: 0.005 }); b.box('quilt', 0xffffff, 1.9, 0.14, 0.84, { y: y + 0.1, b: 0.04 }); }
  b.box('oldwood', 0xffffff, 1.96, 0.06, 0.04, { y: 1.6, z: 0.44, b: 0.005 });
  for (const s of [-1, 1]) b.box('oldwood', 0xffffff, 0.04, 1.5, 0.05, { x: 0.65 + s * 0.2, y: 0.75, z: 0.48, b: 0.004 });
  for (let i = 0; i < 5; i++) b.box('oldwood', 0xffffff, 0.4, 0.03, 0.03, { x: 0.65, y: 0.25 + i * 0.28, z: 0.48 });
} };
K.signpost = { n: 'Trail sign', c: 'camp', l: 0, m: 20, h: null, cols: [[-0.06, 0, -0.06, 0.06, 2.2, 0.06]], b(b) {
  b.box('oldwood', 0xffffff, 0.1, 2.2, 0.1, { y: 1.1, b: 0.01 });
  b.ext({ all: 'oldwood', pz: 'l_trail', nz: 'l_trail' }, 0xffffff, [[0, -0.1], [0.62, -0.1], [0.72, 0], [0.62, 0.1], [0, 0.1]], 0.03, { x: 0.02, y: 1.85, z: 0.07, bevel: 0.005 });
  b.ext({ all: 'oldwood', pz: 'l_trail', nz: 'l_trail' }, 0xffffff, [[0, -0.08], [-0.5, -0.08], [-0.58, 0], [-0.5, 0.08], [0, 0.08]], 0.03, { ry: 0.5, x: -0.02, y: 1.55, z: -0.07, bevel: 0.005 });
} };

// ---- city
function carWheel(b, x, z, r = 0.31, w = 0.2) {
  const s = Math.sign(z);
  b.lathe(RU, 0x1c1c1c, [[0, 0, 'chrome', 0xc8ccd0], [r * 0.55, 0, RU, 0x1c1c1c], [r * 0.62, -0.02], [r * 0.95, -0.02], [r, w * 0.2, 'tread', 0xffffff], [r, w * 0.8, RU, 0x1c1c1c], [r * 0.95, w + 0.0], [0, w]], { seg: 16, rx: s * -PI / 2, x, y: r, z: z + s * 0.02 });
}
K.sedan = { n: 'Sedan', c: 'city', l: 0, m: 1300, h: null, b(b) {
  const col = 0x6a2420;
  b.loft('enamel', col, [[-2.3, 0.62, 0, 0.8, 0.2, 4], [-2.2, 0.62, 0, 0.87, 0.3, 4], [-1.4, 0.6, 0, 0.89, 0.33, 4.5], [1.2, 0.58, 0, 0.89, 0.31, 4.5], [2.15, 0.55, 0, 0.86, 0.26, 4], [2.32, 0.52, 0, 0.78, 0.18, 4]], { axis: 'x', seg: 18 });
  b.loft('glass', 0x2a3238, [[-1.42, 0.88, 0, 0.74, 0.05, 4], [-1.15, 1.1, 0, 0.72, 0.28, 4], [0.25, 1.12, 0, 0.72, 0.3, 4], [0.95, 0.88, 0, 0.78, 0.05, 4]], { axis: 'x', seg: 16 });
  b.box('enamel', col, 1.32, 0.05, 1.38, { x: -0.38, y: 1.4, b: 0.03 });
  for (const s of [-1, 1]) { b.box('enamel', col, 0.07, 0.36, 0.06, { x: -0.38, y: 1.21, z: s * 0.71, b: 0.01 }); b.box(ST, 0x1a1a1a, 2.4, 0.006, 0.006, { x: -0.2, y: 0.62, z: s * 0.893 }); b.box(ST, 0x1a1a1a, 0.006, 0.5, 0.006, { x: -0.4, y: 0.6, z: s * 0.893 }); b.box('chrome', 0xffffff, 0.14, 0.02, 0.02, { x: -0.25, y: 0.76, z: s * 0.9 }); b.box('chrome', 0xffffff, 0.14, 0.02, 0.02, { x: 0.55, y: 0.76, z: s * 0.9 }); b.box('enamel', col, 0.1, 0.07, 0.12, { x: 0.82, y: 0.98, z: s * 0.92, b: 0.02 }); }
  for (const [x, z] of [[-1.38, -0.79], [-1.38, 0.79], [1.38, -0.79], [1.38, 0.79]]) { b.ext('enamel', 0x141414, Array.from({ length: 11 }, (_, i) => [Math.cos(i / 10 * PI) * 0.4, Math.sin(i / 10 * PI) * 0.4]), 0.002, { x, y: 0.3, z: z * 1.135 }); carWheel(b, x, z); }
  b.box('chrome', 0xffffff, 0.12, 0.16, 1.7, { x: 2.33, y: 0.4, b: 0.04 }); b.box('chrome', 0xffffff, 0.12, 0.16, 1.7, { x: -2.33, y: 0.42, b: 0.04 });
  b.box(PL, 0x141414, 0.02, 0.16, 0.9, { x: 2.33, y: 0.6 });
  for (const s of [-1, 1]) { b.box('plain', 0xfff6dc, 0.03, 0.1, 0.22, { x: 2.33, y: 0.62, z: s * 0.64, b: 0.01 }); b.box('plain', 0xb81010, 0.03, 0.12, 0.28, { x: -2.33, y: 0.68, z: s * 0.6, b: 0.01 }); }
  b.box('l_plate', 0xffffff, 0.004, 0.15, 0.3, { x: -2.395, y: 0.42, ry: PI });
} };
K.van = { n: 'Van', c: 'city', l: 0, m: 2000, h: null, b(b) {
  const col = 0xe8e6e0;
  b.box('enamel', col, 3.6, 1.7, 1.95, { x: -0.7, y: 1.2, b: 0.12 });
  b.loft('enamel', col, [[1.1, 0.75, 0, 0.97, 0.4, 5], [1.9, 0.72, 0, 0.95, 0.36, 5], [2.35, 0.65, 0, 0.9, 0.26, 4]], { axis: 'x', seg: 16 });
  b.ext('glass', 0x2a3238, [[0, 0], [0.62, 0], [0.62, 0.02], [0, 0.65]], 1.8, { ry: PI / 2, x: 1.1, y: 1.12, bevel: 0.03 });
  for (const s of [-1, 1]) { b.box('glass', 0x2a3238, 0.6, 0.45, 0.01, { x: 0.75, y: 1.5, z: s * 0.976 }); b.box(ST, 0x2a2a2a, 0.008, 1.3, 0.006, { x: -0.3, y: 1.1, z: s * 0.977 }); }
  for (const [x, z] of [[-1.7, -0.86], [-1.7, 0.86], [1.65, -0.86], [1.65, 0.86]]) carWheel(b, x, z, 0.34, 0.22);
  b.box(PL, 0x1a1a1a, 0.12, 0.2, 1.96, { x: 2.37, y: 0.45, b: 0.04 }); b.box(PL, 0x1a1a1a, 0.12, 0.2, 1.96, { x: -2.52, y: 0.45, b: 0.04 });
  for (const s of [-1, 1]) { b.box('plain', 0xfff6dc, 0.03, 0.14, 0.25, { x: 2.38, y: 0.72, z: s * 0.68, b: 0.01 }); b.box('plain', 0xb81010, 0.03, 0.3, 0.12, { x: -2.51, y: 1.0, z: s * 0.88, b: 0.01 }); }
  b.box('l_plate', 0xffffff, 0.004, 0.15, 0.3, { x: -2.585, y: 0.6, ry: PI });
} };
K.dumpster = { n: 'Dumpster', c: 'city', l: 0, m: 400, h: null, b(b) {
  b.ext('enamel', 0x2e5a3a, [[-0.55, 0.12], [0.55, 0.12], [0.62, 1.2], [-0.55, 1.25]], 1.83, { ry: PI / 2, bevel: 0.02 });
  for (const s of [-1, 1]) b.box(PL, 0x1a1a1a, 0.9, 0.05, 1.18, { x: s * 0.46, y: 1.26, rx: 0.04, b: 0.02 });
  b.box('l_dump', 0xffffff, 0.8, 0.4, 0.002, { y: 0.7, z: 0.6, rx: -0.065 });
  for (const s of [-1, 1]) b.box(ST, 0x2a4a32, 0.08, 0.12, 1.2, { x: s * 0.5, y: 0.55, z: 0, b: 0.01 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.cyl(RU, 0x1a1a1a, 0.06, 0.04, { c: true, rx: PI / 2, x: sx * 0.75, y: 0.06, z: sz * 0.42, seg: 10 }); b.box(ST, 0x3a3a3a, 0.08, 0.06, 0.06, { x: sx * 0.75, y: 0.11, z: sz * 0.42 }); }
  b.box('rust', 0xffffff, 1.84, 0.12, 1.12, { y: 0.17, b: 0.01 });
} };
K.trashcan = { n: 'Trash can', c: 'city', l: 1, m: 8, h: 'blunt', b(b) {
  const p = [[0, 0], [0.21, 0], [0.215, 0.02]]; for (let i = 0; i < 5; i++) { const y = 0.06 + i * 0.12; p.push([0.218 + i * 0.005, y], [0.226 + i * 0.005, y + 0.015], [0.226 + i * 0.005, y + 0.04], [0.218 + i * 0.005, y + 0.055]); }
  p.push([0.245, 0.64], [0.25, 0.66], [0, 0.66]);
  b.lathe('galv', 0xd0d4d8, p, { seg: 18 });
  b.lathe('galv', 0xc8ccd0, [[0.258, 0.64], [0.26, 0.67], [0.2, 0.71], [0.03, 0.725], [0, 0.725]], { seg: 18 });
  b.tube('galv', 0xc0c4c8, [[-0.06, 0.72, 0], [-0.05, 0.765, 0], [0.05, 0.765, 0], [0.06, 0.72, 0]], 0.008, { seg: 5, n: 10 });
  for (const s of [-1, 1]) b.box('galv', 0xc0c4c8, 0.02, 0.03, 0.1, { x: s * 0.25, y: 0.55, b: 0.005 });
} };
K.trashbag = { n: 'Trash bag', c: 'city', l: 1, m: 3, h: null, b(b, r) {
  const g = new THREE.SphereGeometry(0.22, 14, 10), P = g.attributes.position, n = noise2(31);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.85 + 0.3 * n(x * 9 + 5, z * 9 + y * 4 + 5, 256); P.setXYZ(i, x * k * 1.1, y * (y < 0 ? 0.55 : 0.95) * k, z * k); }
  g.computeVertexNormals(); g.translate(0, 0.13, 0);
  b.add(withFace(g), 'vinyl', 0x1c1c1e, {});
  b.sphere('vinyl', 0x1c1c1e, 0.05, { y: 0.37, sy: 1.2, ws: 8, hs: 6 });
  for (const s of [-1, 1]) b.sphere('vinyl', 0x1c1c1e, 0.035, { x: s * 0.05, y: 0.42, sx: 1.6, sy: 0.5, rz: s * 0.6, ws: 7, hs: 5 });
} };
K.hydrant = { n: 'Fire hydrant', c: 'city', l: 0, m: 150, h: null, b(b) {
  b.lathe(PA, 0xc81e1e, [[0, 0], [0.16, 0], [0.16, 0.04], [0.12, 0.05], [0.12, 0.08], [0.15, 0.09], [0.15, 0.12], [0.11, 0.13], [0.11, 0.52], [0.13, 0.54], [0.13, 0.58], [0.1, 0.6, PA, 0xe8c010], [0.11, 0.65], [0.08, 0.72], [0.03, 0.75], [0.03, 0.8], [0, 0.8]], { seg: 18 });
  for (const a of [0, PI, PI / 2]) b.cyl(PA, a === PI / 2 ? 0xe8c010 : 0xc81e1e, a === PI / 2 ? 0.065 : 0.045, 0.1, { rz: -PI / 2, ry: a, y: 0.42, x: 0, seg: 12 });
  b.cyl(PA, 0xe8c010, 0.03, 0.04, { y: 0.79, seg: 5 });
} };
K.streetlamp = { n: 'Street lamp', c: 'city', l: 0, m: 200, h: null, cols: [[-0.12, 0, -0.12, 0.12, 4.6, 0.12]], light: [1.3, 4.45, 0, 0xffd8a0, 2.2, 11], b(b) {
  b.lathe(PA, 0x2a3a32, [[0, 0], [0.16, 0], [0.16, 0.06], [0.11, 0.1], [0.09, 0.5], [0.07, 0.55], [0.06, 4.6], [0, 4.6]], { seg: 12 });
  b.tube(PA, 0x2a3a32, [[0, 4.5, 0], [0.2, 4.72, 0], [0.8, 4.75, 0], [1.25, 4.65, 0]], 0.04, { seg: 8, n: 16 });
  b.box(PA, 0x2a3a32, 0.55, 0.1, 0.3, { x: 1.35, y: 4.6, b: 0.04 });
  b.box('glass', 0xfff0d0, 0.45, 0.03, 0.22, { x: 1.35, y: 4.54, b: 0.01, glow: 3 });
} };
K.trafficlight = { n: 'Traffic light', c: 'city', l: 0, m: 300, h: null, cols: [[-0.12, 0, -0.12, 0.12, 5.6, 0.12]], b(b) {
  b.lathe(PA, 0x3a3e42, [[0, 0], [0.18, 0], [0.18, 0.08], [0.1, 0.12], [0.09, 5.6], [0, 5.6]], { seg: 12 });
  b.tube(PA, 0x3a3e42, [[0, 5.4, 0], [1.5, 5.45, 0], [2.8, 5.45, 0]], 0.05, { seg: 8, n: 6 });
  b.box(PA, 0xd8b020, 0.36, 1.0, 0.3, { x: 2.6, y: 4.88, b: 0.03 });
  for (const [i, c, g] of [[0, 0xe01010, 2.4], [1, 0x5a4a10, 0], [2, 0x1a4a2a, 0]]) { b.cyl('glass', c, 0.11, 0.02, { rx: PI / 2, x: 2.6, y: 5.2 - i * 0.31, z: 0.15, seg: 14, glow: g }); b.cyl(PA, 0x1a1a1a, 0.13, 0.18, { rx: PI / 2, x: 2.6, y: 5.2 - i * 0.31, z: 0.15, seg: 12, open: true, r2: 0.13 }); }
} };
K.bench = { n: 'Park bench', c: 'city', l: 0, m: 60, h: null, lv: [{ y: 0.45, x0: -0.75, x1: 0.75, z0: -0.15, z1: 0.2 }],
  cols: [[-0.9, 0, -0.25, 0.9, 0.45, 0.25], [-0.9, 0.45, -0.32, 0.9, 0.9, -0.22]], b(b) {
  for (const s of [-1, 1]) b.ext('iron', 0x2a2a2a, [[0.25, 0], [0.2, 0], [0.18, 0.4], [-0.25, 0.42], [-0.3, 0.9], [-0.25, 0.9], [-0.2, 0.47], [0.2, 0.45], [0.25, 0.42]], 0.05, { ry: -PI / 2, x: s * 0.8, bevel: 0.006 });
  for (let i = 0; i < 4; i++) b.box('wood2', 0xffffff, 1.9, 0.035, 0.09, { y: 0.44, z: 0.17 - i * 0.11, b: 0.006 });
  for (let i = 0; i < 3; i++) b.box('wood2', 0xffffff, 1.9, 0.09, 0.03, { y: 0.6 + i * 0.12, z: -0.24 - i * 0.025, rx: -0.2, b: 0.006 });
} };
K.mailbox = { n: 'Mailbox', c: 'city', l: 0, m: 80, h: null, b(b) {
  b.box({ all: PA, pz: 'l_mail' }, { all: 0x1a3a7a, pz: 0xffffff }, 0.5, 0.85, 0.5, { y: 0.6, b: 0.01 });
  b.cyl('enamel', 0x1a3a7a, 0.25, 0.5, { c: true, rz: PI / 2, y: 1.025, seg: 18, sy: 0.5 });
  b.box('enamel', 0x15306a, 0.3, 0.06, 0.15, { y: 1.0, z: 0.25, rx: 0.4, b: 0.01 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('enamel', 0x1a3a7a, 0.05, 0.2, 0.05, { x: sx * 0.22, y: 0.1, z: sz * 0.22 });
} };
K.newsbox = { n: 'Newspaper box', c: 'city', l: 0, m: 40, h: null, b(b) {
  b.box('enamel', 0x2a6ac0, 0.42, 0.55, 0.38, { y: 0.55, b: 0.012 });
  b.box('l_news', 0xffffff, 0.32, 0.3, 0.003, { y: 0.6, z: 0.19 });
  b.box('chrome', 0xffffff, 0.12, 0.14, 0.04, { y: 0.92, z: 0.1, b: 0.01 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(ST, 0x3a3a3a, 0.04, 0.28, 0.04, { x: sx * 0.17, y: 0.14, z: sz * 0.15 });
} };
K.cone = { n: 'Traffic cone', c: 'city', l: 1, m: 3, h: 'blunt', b(b) {
  b.box(RU, 0x1a1a1a, 0.38, 0.03, 0.38, { y: 0.015, b: 0.01 });
  b.lathe(PL, 0xe8641c, [[0.13, 0.03], [0.11, 0.2, PL, 0xf2f2f2], [0.095, 0.29, PL, 0xe8641c], [0.075, 0.42, PL, 0xf2f2f2], [0.06, 0.5, PL, 0xe8641c], [0.03, 0.7], [0.02, 0.71], [0, 0.71]], { seg: 16 });
} };
K.barrier = { n: 'Sawhorse barrier', c: 'city', l: 1, m: 8, h: 'blunt', b(b) {
  for (const s of [-1, 1]) { b.box({ all: 'plain', pz: 'l_hazard', nz: 'l_hazard' }, { all: 0xf0f0ec, pz: 0xffffff, nz: 0xffffff }, 1.2, 0.2, 0.025, { y: s > 0 ? 0.85 : 0.5, z: 0.06, b: 0.004 }); for (const sz of [-1, 1]) b.box(PA, 0xf0f0ec, 0.05, 1.0, 0.05, { x: s * 0.5, y: 0.48, z: sz * 0.12, rx: sz * 0.25, b: 0.006 }); }
} };
K.scaffold = { n: 'Scaffold', c: 'city', l: 0, m: 80, h: null, lv: [{ y: 1.84, x0: -0.85, x1: 0.85, z0: -0.33, z1: 0.33 }],
  cols: [[-0.95, 1.74, -0.38, 0.95, 1.84, 0.38], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => [x * 0.95 - 0.05, 0, z * 0.37 - 0.05, x * 0.95 + 0.05, 1.74, z * 0.37 + 0.05])], b(b) {
  for (const sx of [-1, 1]) { for (const sz of [-1, 1]) b.cyl('galv', 0xc8ccd0, 0.024, 2.9, { x: sx * 0.95, z: sz * 0.37, seg: 8 }); for (const y of [0.35, 0.75, 1.15, 1.55, 2.4]) b.rod('galv', 0xc8ccd0, 0.02, 0.76, { ry: PI / 2, x: sx * 0.95, y }); b.tube('galv', 0xc8ccd0, [[sx * 0.95, 0.1, -0.37], [sx * 0.95, 1.7, 0.37]], 0.016, { seg: 6, n: 2 }); }
  for (const sz of [-1, 1]) { b.tube('galv', 0xc8ccd0, [[-0.95, 0.2, sz * 0.37], [0.95, 1.7, sz * 0.37]], 0.016, { seg: 6, n: 2 }); b.rod('galv', 0xc8ccd0, 0.02, 1.9, { y: 2.4, z: sz * 0.37 }); }
  for (let i = -1; i <= 1; i++) b.box('oldwood', 0xffffff, 2.0, 0.05, 0.23, { y: 1.815, z: i * 0.24, b: 0.005 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(ST, 0x8a8a8a, 0.15, 0.01, 0.15, { x: sx * 0.95, z: sz * 0.37, y: 0.005 });
} };
K.pallet = { n: 'Pallet', c: 'city', l: 0, m: 20, h: null, lv: [{ y: 0.144, x0: -0.55, x1: 0.55, z0: -0.45, z1: 0.45 }], b(b) {
  for (let i = 0; i < 7; i++) b.box('oldwood', 0xffffff, 1.2, 0.02, 0.1, { y: 0.134, z: -0.45 + i * 0.15, b: 0.003 });
  for (const z of [-0.45, 0, 0.45]) { b.box('oldwood', 0xe0d8c8, 1.2, 0.02, 0.1, { y: 0.01, z, b: 0.003 }); for (const x of [-0.55, 0, 0.55]) b.box('oldwood', 0xd8d0c0, 0.1, 0.085, 0.1, { x, y: 0.0625, z, b: 0.004 }); }
  for (const x of [-0.55, 0, 0.55]) b.box('oldwood', 0xe8e0d0, 0.1, 0.02, 1.0, { x, y: 0.115, b: 0.003 });
} };
K.crate = { n: 'Wooden crate', c: 'city', l: 1, m: 10, h: 'blunt', b(b) {
  const W = 0.6, H = 0.45, D = 0.45;
  for (const sz of [-1, 1]) { for (let i = 0; i < 3; i++) b.box('oldwood', 0xffffff, W, 0.13, 0.018, { y: 0.075 + i * 0.15, z: sz * (D / 2 - 0.009), b: 0.003 }); b.box('oldwood', 0xd8c8a8, 0.06, H, 0.02, { x: -W / 2 + 0.03, y: H / 2, z: sz * (D / 2 + 0.008) }); b.box('oldwood', 0xd8c8a8, 0.06, H, 0.02, { x: W / 2 - 0.03, y: H / 2, z: sz * (D / 2 + 0.008) }); b.box('oldwood', 0xd8c8a8, W * 1.1, 0.06, 0.02, { y: H / 2, z: sz * (D / 2 + 0.01), rz: Math.atan2(H, W) * sz, b: 0.003 }); }
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) b.box('oldwood', 0xffffff, 0.018, 0.13, D - 0.036, { x: sx * (W / 2 - 0.009), y: 0.075 + i * 0.15, b: 0.003 });
  for (let i = 0; i < 4; i++) b.box('oldwood', 0xf0e8d8, W, 0.018, D / 4 - 0.008, { y: H - 0.009, z: -D * 3 / 8 + i * D / 4, b: 0.003 });
  b.box('oldwood', 0xc8b898, W - 0.04, 0.01, D - 0.04, { y: 0.005 });
} };
K.fence = { n: 'Chain-link fence', c: 'city', l: 0, m: 30, h: null, cols: [[-1.25, 0, -0.06, 1.25, 1.9, 0.06]], b(b) {
  for (const s of [-1, 1]) b.cyl('galv', 0xc8ccd0, 0.03, 1.95, { x: s * 1.22, seg: 8 });
  b.rod('galv', 0xc8ccd0, 0.02, 2.44, { y: 1.88 }); b.rod('galv', 0xc8ccd0, 0.015, 2.44, { y: 0.08 });
  for (let i = -20; i <= 20; i++) { for (const d of [-1, 1]) { const x0 = i * 0.12, x1 = x0 + d * 1.8; const ax = Math.max(-1.2, Math.min(1.2, x0)), bx = Math.max(-1.2, Math.min(1.2, x1)); if (Math.abs(bx - ax) < 0.05) continue; const y0 = 0.08 + (ax - x0) / (x1 - x0) * 1.8, y1 = 0.08 + (bx - x0) / (x1 - x0) * 1.8; const L = Math.hypot(bx - ax, y1 - y0); b.box(ST, 0xb8bcc0, L, 0.004, 0.004, { x: (ax + bx) / 2, y: (y0 + y1) / 2, rz: Math.atan2(y1 - y0, bx - ax), b: 0 }); } }
} };
K.payphone = { n: 'Payphone', c: 'city', l: 0, m: 80, h: null, cols: [[-0.2, 0, -0.15, 0.2, 2.2, 0.15]], b(b) {
  b.box(ST, 0x8a9098, 0.12, 1.1, 0.12, { y: 0.55, b: 0.01 });
  b.box(ST, 0x9aa0a6, 0.42, 0.04, 0.32, { y: 2.1, b: 0.01 }); for (const s of [-1, 1]) b.box(ST, 0x9aa0a6, 0.03, 0.9, 0.3, { x: s * 0.2, y: 1.65, b: 0.006 });
  b.box({ all: ST, pz: 'l_phone' }, { all: 0x8a9098, pz: 0xffffff }, 0.25, 0.5, 0.14, { y: 1.45, b: 0.012 });
  b.loft(PL, 0x1a1a1a, [[0, 1.3, 0, 0.022, 0.02], [0, 1.4, 0, 0.016, 0.014], [0, 1.5, 0, 0.022, 0.02]], { axis: 'y', x: 0.14, z: 0.06 });
  b.tube(ST, 0xc0c4c8, [[0.14, 1.3, 0.06], [0.15, 1.15, 0.08], [0.1, 1.2, 0.07]], 0.006, { seg: 5, n: 8 });
} };
K.busstop = { n: 'Bus shelter', c: 'city', l: 0, m: 300, h: null, lv: [{ y: 0.45, x0: -0.8, x1: 0.8, z0: -0.5, z1: -0.3 }],
  cols: [[-1.55, 0, -0.75, 1.55, 2.3, -0.65], [-1.55, 0, -0.75, -1.45, 2.3, 0.6], [-0.9, 0, -0.65, 0.9, 0.45, -0.25]], b(b) {
  for (const x of [-1.5, 1.5]) for (const z of [-0.7, 0.6]) b.box(PA, 0x2a2e32, 0.06, 2.35, 0.06, { x, y: 1.175, z, b: 0.008 });
  b.box(PA, 0x2a2e32, 3.2, 0.08, 1.5, { y: 2.38, z: -0.05, b: 0.02 });
  b.box('glass', 0xa8bcc4, 2.94, 1.9, 0.01, { y: 1.15, z: -0.7 });
  b.box({ all: PA, px: 'l_ad', nx: 'l_ad' }, { all: 0x2a2e32, px: 0xffffff, nx: 0xffffff }, 0.08, 1.7, 1.2, { x: -1.5, y: 1.05, z: -0.05, b: 0.01 });
  b.box(ST, 0x9aa0a6, 1.8, 0.04, 0.4, { y: 0.45, z: -0.45, b: 0.008 });
  for (const x of [-0.8, 0.8]) b.box(ST, 0x5a5e62, 0.05, 0.45, 0.3, { x, y: 0.225, z: -0.45 });
} };

// ------------------------------------------------------------------ the public side
// PROP_KINDS[kind] = { name, cat, loose, mass, hit }
export const PROP_KINDS = Object.fromEntries(Object.entries(K).map(([k, d]) => [k, { name: d.n, cat: d.c, loose: !!d.l, mass: d.m, hit: d.h }]));
const hash = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const PARTS = {};
// { parts: [{ geo, mat }], half: Vector3 } for a kind, made once. The shape is centred on its
// bounding box. Also: levels (surfaces to put things on) and cols (collision boxes) for static
// furniture, light for things that give off light, all relative to the bottom centre:
// levels [{ y (up from the bottom), x0, x1, z0, z1 }], cols [[x0, y0, z0, x1, y1, z1]], light [x, y, z, hex, power, radius].
export function propParts(kind) {
  if (PARTS[kind]) return PARTS[kind];
  const d = K[kind]; if (!d) throw new Error('no prop kind ' + kind);
  const b = new PB(); d.b(b, rng(hash(kind)));
  const g = b.done();
  if (d.lie) { g.applyMatrix4(_m.makeRotationFromEuler(_e.set(...d.lie))); }
  g.computeBoundingBox();
  const bb = g.boundingBox.clone(), c = bb.getCenter(new V3()), size = bb.getSize(new V3()), half = size.clone().multiplyScalar(0.5);
  g.translate(-c.x, -c.y, -c.z);
  // a little contact shadow: darker towards the bottom and on faces looking down
  const P = g.attributes.position, N = g.attributes.normal, Co = g.attributes.color, band = d.l ? Math.max(0.02, Math.min(0.2, size.y * 0.35)) : 0.35;
  for (let i = 0; i < P.count; i++) {
    const t = clamp((P.getY(i) + half.y) / band), ny = N.getY(i);
    let k = 0.66 + 0.34 * t * t * (3 - 2 * t); if (ny < -0.5) k *= 0.78;
    Co.setXYZ(i, Co.getX(i) * k, Co.getY(i) * k, Co.getZ(i) * k);
  }
  g.computeBoundingBox(); g.computeBoundingSphere();
  const off = ([x0, y0, z0, x1, y1, z1]) => [x0 - c.x, y0 - bb.min.y, z0 - c.z, x1 - c.x, y1 - bb.min.y, z1 - c.z];
  let cols;
  if (d.l) cols = null;
  else if (Array.isArray(d.cols)) cols = d.cols.map(off);
  else if (d.cols === 'steps') { cols = []; for (let i = 0; i < 12; i++) cols.push(off([-0.45, 0, -i * 0.25 - 0.14, 0.45, (i + 1) * 0.2, -i * 0.25 + 0.14])); }
  else cols = [[-half.x, 0, -half.z, half.x, size.y, half.z]];
  const out = {
    parts: [{ geo: g, mat: propMaterial() }], half,
    levels: d.lv ? d.lv.map(l => ({ y: l.y - bb.min.y, x0: l.x0 - c.x, x1: l.x1 - c.x, z0: l.z0 - c.z, z1: l.z1 - c.z })) : null,
    cols, light: d.light ? [d.light[0] - c.x, d.light[1] - bb.min.y, d.light[2] - c.z, d.light[3], d.light[4], d.light[5]] : null,
    tris: P.count / 3,
  };
  return PARTS[kind] = out;
}
// [v66] mods (mods.js): a prop kind made from a mod's model, and taking it away again when the mod's switched off
export function addPropKind(kind, info, parts) { PROP_KINDS[kind] = info; PARTS[kind] = parts; }
export function dropPropKind(kind) { const P = PARTS[kind]; delete PROP_KINDS[kind]; delete PARTS[kind]; for (const p of P?.parts ?? []) { p.geo.dispose(); p.mat.map?.dispose(); p.mat.dispose(); } }
