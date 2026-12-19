// THE ALDERMERE: the hotel's own pictures. Tileable wallpapers, carpets, stone and tile for the map kit (one each,
// drawn the first time a floor asks for it), and the sign sheet: room numbers, floor plates, EXIT signs, the
// framed prints on the walls, all painted onto one canvas per floor and drawn as one mesh.
import * as THREE from '../../vendor/three.module.js';
import { addWorldTexture } from '../mapkit.js?v=65';
import { noise2, fbm, pixels, specks, scratches, blotches } from '../props.js?v=65';
const PI = Math.PI, TAU = PI * 2;
const hex = c => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const css = (c, a = 1) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; };
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const T = (name, m, px, draw) => { addWorldTexture(name, m, px, draw); return name; };
// a soft paper/fabric grain laid over a whole picture (k: how strong)
function grain(g, w, h, seed, k = 0.12, s = 4) {
  const n = noise2(seed), im = g.getImageData(0, 0, w, h), d = im.data;
  for (let i = 0, y = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const f = 1 + k * (fbm(x / w, y / h, s, 3, n) - 0.5) * 2 + k * 0.5 * (n(x * 1.9, y * 1.9, 256) - 0.5); d[i] *= f; d[i + 1] *= f; d[i + 2] *= f; }
  g.putImageData(im, 0, 0);
}

// ------------------------------------------------------------------ walls
// damask: a cream or coloured ground with a big formal flower in a slightly glossier tone
export const damask = (name, ground, ink) => T(name, 0.64, 256, (g, w, h, r) => {
  g.fillStyle = css(ground); g.fillRect(0, 0, w, h);
  const motif = (cx, cy, s) => {
    g.save(); g.translate(cx, cy); g.fillStyle = css(ink, 0.55);
    for (const sx of [1, -1]) {
      g.save(); g.scale(sx, 1);
      g.beginPath(); g.moveTo(0, -s); g.bezierCurveTo(s * 0.5, -s * 0.8, s * 0.65, -s * 0.2, s * 0.18, 0); g.bezierCurveTo(s * 0.7, s * 0.2, s * 0.55, s * 0.8, 0, s); g.lineTo(0, -s); g.fill();
      g.beginPath(); g.ellipse(s * 0.42, -s * 0.55, s * 0.12, s * 0.3, 0.6, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(s * 0.48, s * 0.52, s * 0.1, s * 0.26, -0.6, 0, TAU); g.fill();
      g.restore();
    }
    g.fillStyle = css(ground, 0.7); g.beginPath(); g.ellipse(0, 0, s * 0.1, s * 0.34, 0, 0, TAU); g.fill();
    g.restore();
  };
  motif(w / 2, h / 2, 58); for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) motif(x, y, 58);
  g.strokeStyle = css(ink, 0.18); g.lineWidth = 2; for (const x of [w / 4, w * 3 / 4]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  grain(g, w, h, 71, 0.07);
});
// regency stripes, two colours and a hairline
export const stripes = (name, a, b, line = null, n = 4) => T(name, 0.6, 256, (g, w, h, r) => {
  const sw = w / n; for (let i = 0; i < n; i++) { g.fillStyle = css(i % 2 ? b : a); g.fillRect(i * sw, 0, sw, h); }
  if (line != null) { g.fillStyle = css(line, 0.7); for (let i = 0; i < n; i++) { g.fillRect(i * sw + 2, 0, 2, h); g.fillRect((i + 1) * sw - 4, 0, 2, h); } }
  grain(g, w, h, 72, 0.06, 8);
});
// a plain painted wall: roller texture, a little patchiness
export const paint = (name, col) => T(name, 1.4, 128, (g, w, h, r) => {
  const n = noise2(73), c = hex(col);
  pixels(g, w, h, (u, v, x, y) => { const k = 0.93 + 0.08 * fbm(u, v, 3, 3, n) + 0.04 * (n(x * 3, y * 0.6, 256) - 0.5); return [c[0] * k, c[1] * k, c[2] * k]; });
});
// leaves on a green ground (the garden floor)
export const botanic = name => T(name, 0.7, 256, (g, w, h, r) => {
  g.fillStyle = '#cfd8c0'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    const x = r() * w, y = r() * h, a = r() * TAU, s = 10 + r() * 22, c = [[58, 96, 62], [84, 120, 70], [40, 74, 58], [120, 140, 84]][i % 4];
    for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
      g.save(); g.translate(x + ox, y + oy); g.rotate(a); g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},.85)`;
      g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * 0.55, 0, 0, s); g.quadraticCurveTo(-s * 0.55, 0, 0, -s); g.fill();
      g.strokeStyle = 'rgba(210,225,190,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -s); g.lineTo(0, s); g.stroke(); g.restore();
    }
  }
  grain(g, w, h, 74, 0.08);
});
// art deco fans: teal and gold (the 1920s floor)
export const deco = name => T(name, 0.5, 256, (g, w, h, r) => {
  g.fillStyle = '#1e3b3e'; g.fillRect(0, 0, w, h);
  const fan = (cx, cy, s) => { for (let k = 6; k >= 1; k--) { g.fillStyle = k % 2 ? 'rgba(196,160,92,.9)' : '#1e3b3e'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, s * k / 6, PI, TAU); g.fill(); } g.strokeStyle = 'rgba(30,59,62,.9)'; g.lineWidth = 2; for (let i = 1; i < 8; i++) { const a = PI + i * PI / 8; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * s, cy + Math.sin(a) * s); g.stroke(); } };
  for (let j = 0; j < 3; j++) for (let i = -1; i < 3; i++) fan(i * w / 2 + (j % 2) * w / 4 + w / 4, j * h / 2 + h / 4 + 30, w / 4 - 4);
  grain(g, w, h, 75, 0.08);
});
// modern geometric: pale grey with fine white lines
export const geo = name => T(name, 0.9, 256, (g, w, h, r) => {
  g.fillStyle = '#c9cbcb'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(245,245,242,.75)'; g.lineWidth = 2;
  const s = w / 4; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const x = i * s, y = j * s; g.beginPath(); g.moveTo(x, y + s / 2); g.lineTo(x + s / 2, y); g.lineTo(x + s, y + s / 2); g.lineTo(x + s / 2, y + s); g.closePath(); g.stroke(); }
  grain(g, w, h, 76, 0.05);
});
// seventies: big orange and brown rings
export const seventies = name => T(name, 0.8, 256, (g, w, h, r) => {
  g.fillStyle = '#e2c48e'; g.fillRect(0, 0, w, h);
  for (const [x, y] of [[0, 0], [w / 2, h / 2], [w, 0], [0, h], [w, h]]) for (const [rad, c] of [[60, '#7a3e1a'], [46, '#c4621e'], [32, '#e89a32'], [18, '#7a3e1a']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill(); }
  for (const [x, y] of [[w / 2, 0], [0, h / 2], [w, h / 2], [w / 2, h]]) for (const [rad, c] of [[30, '#9a5426'], [18, '#e2c48e']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill(); }
  grain(g, w, h, 77, 0.1);
});
// grasscloth: woven horizontal fibres (the quiet floors)
export const grasscloth = (name, col) => T(name, 0.9, 256, (g, w, h, r) => {
  const c = hex(col), n = noise2(78);
  pixels(g, w, h, (u, v, x, y) => { const f = 0.82 + 0.22 * n(x * 0.08, y * 2.2, 256) + 0.08 * fbm(u, v, 4, 3, n) - ((x % 64) < 1.4 ? 0.18 : 0); return [c[0] * f, c[1] * f, c[2] * f]; });
});
// rich walnut panels with a raised field (lobby, bar, penthouse)
export const walnut = (name, col = 0x5a3620) => T(name, 1.2, 256, (g, w, h, r) => {
  const c = hex(col), n = noise2(79);
  pixels(g, w, h, (u, v, x, y) => { const ring = (u * 26 + fbm(u * 0.5, v, 3, 3, n) * 5) % 1, k = 0.7 + 0.22 * Math.abs(ring - 0.5) * 2 + 0.1 * n(x * 2.5, y * 0.15, 256); return [c[0] * k, c[1] * k, c[2] * k]; });
  const bev = (x0, y0, x1, y1) => { g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.45)'; g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.strokeStyle = 'rgba(255,220,170,.18)'; g.strokeRect(x0 + 5, y0 + 5, x1 - x0 - 10, y1 - y0 - 10); };
  bev(14, 14, w - 14, h - 14); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h);
});
// marble: veined stone (floors and walls)
export const marble = (name, base = 0xe8e4dc, vein = 0x6a6660, m = 1.6) => T(name, m, 512, (g, w, h, r) => {
  const n = noise2(80), b = hex(base), v = hex(vein);
  pixels(g, w, h, (u, vv, x, y) => { const t = fbm(u, vv, 2, 5, n), s = Math.abs(Math.sin((u * 3 + vv * 2 + t * 4.5) * PI)), ve = Math.pow(1 - s, 9) * 0.85 + Math.pow(1 - Math.abs(Math.sin((u * 7 - vv * 3 + t * 6) * PI)), 22) * 0.4; const k = 0.95 + 0.08 * fbm(u, vv, 8, 3, n); const c = lerp3(b, v, Math.min(1, ve)); return [c[0] * k, c[1] * k, c[2] * k]; });
  g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1.5; g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
});
// terrazzo: chips in cement
export const terrazzo = name => T(name, 1.2, 256, (g, w, h, r) => {
  const n = noise2(81); pixels(g, w, h, (u, v) => { const k = 200 + 18 * fbm(u, v, 4, 3, n); return [k, k * 0.97, k * 0.92]; });
  specks(g, w, h, r, 900, ['#7a6a5a', '#3a3a3a', '#b89070', '#e8e0d0', '#5a7068'], 1, 4, 0.5, 0.95);
});
// small square tile with grout (bathrooms, kitchens, pool)
export const tiles = (name, col, grout = 0xb8b4aa, n = 8, m = 0.8) => T(name, m, 256, (g, w, h, r) => {
  const c = hex(col), gr = hex(grout), s = w / n, N = noise2(82), shade = [];
  for (let i = 0; i < n * n; i++) shade.push(0.92 + r() * 0.12);
  pixels(g, w, h, (u, v, x, y) => { const fx = x % s, fy = y % s; if (fx < 2 || fy < 2) return gr; const k = shade[Math.floor(y / s) * n + Math.floor(x / s)] * (0.97 + 0.05 * N(x * 0.5, y * 0.5, 256)) * (fx < 4 || fy < 4 ? 1.06 : 1); return [c[0] * k, c[1] * k, c[2] * k]; });
});
// hexagon mosaic (penthouse bath, spa)
export const hexes = (name, a, b) => T(name, 0.5, 256, (g, w, h, r) => {
  g.fillStyle = '#9a968c'; g.fillRect(0, 0, w, h); const R = w / 12, dx = R * Math.sqrt(3);
  for (let j = -1; j < 10; j++) for (let i = -1; i < 9; i++) { const x = i * dx + (j % 2) * dx / 2, y = j * R * 1.5; g.fillStyle = css(r() < 0.12 ? b : a); g.beginPath(); for (let k = 0; k < 6; k++) { const q = PI / 6 + k * PI / 3; g.lineTo(x + Math.cos(q) * (R - 1.2), y + Math.sin(q) * (R - 1.2)); } g.fill(); }
});
// acoustic ceiling tile in its grid
export const acoustic = name => T(name, 1.22, 256, (g, w, h, r) => {
  const n = noise2(83); pixels(g, w, h, (u, v, x, y) => { const fx = x % (w / 2), fy = y % (h / 2); if (fx < 3 || fy < 3) return [228, 228, 224]; const k = 196 + 18 * fbm(u, v, 6, 3, n) - (n(x * 3, y * 3, 256) > 0.82 ? 40 : 0); return [k, k * 0.99, k * 0.95]; });
});
// smooth plaster ceiling
export const plaster = (name, col = 0xeae6dc) => T(name, 2, 128, (g, w, h, r) => { const n = noise2(84), c = hex(col); pixels(g, w, h, (u, v) => { const k = 0.95 + 0.06 * fbm(u, v, 3, 3, n); return [c[0] * k, c[1] * k, c[2] * k]; }); });
// herringbone parquet
export const parquet = (name, col = 0x9a6a3a) => T(name, 1.0, 256, (g, w, h, r) => {
  const c = hex(col), s = w / 8; g.fillStyle = '#2a1a10'; g.fillRect(0, 0, w, h);
  for (let j = -2; j < 10; j++) for (let i = -2; i < 10; i++) {
    const x = i * s * 2 + (j % 2) * s, y = j * s, k = 0.78 + r() * 0.3;
    for (const [a, ox] of [[PI / 4, 0], [-PI / 4, s]]) { g.save(); g.translate(x + ox, y); g.rotate(a); g.fillStyle = `rgb(${c[0] * k | 0},${c[1] * k | 0},${c[2] * k | 0})`; g.fillRect(0, 0, s * 1.4 - 2, s * 0.7 - 2); g.restore(); }
  }
  grain(g, w, h, 85, 0.1, 12);
});
// rubber gym floor with flecks
export const rubber = name => T(name, 1, 256, (g, w, h, r) => { g.fillStyle = '#2a2c2e'; g.fillRect(0, 0, w, h); specks(g, w, h, r, 2000, ['#4a5058', '#1a1a1a', '#6a3a30'], 0.6, 1.8, 0.4, 0.9); });
// sealed garage floor: grey epoxy, tyre marks
export const epoxy = name => T(name, 3, 512, (g, w, h, r) => {
  const n = noise2(86); pixels(g, w, h, (u, v) => { const k = 128 + 26 * fbm(u, v, 3, 4, n); return [k, k * 1.01, k * 1.03]; });
  blotches(g, w, h, r, 10, 'rgba(20,20,20,A)', 20, 80, 0.3); scratches(g, w, h, r, 30, '#202020', 120, 0.15, 0.2);
});

// ------------------------------------------------------------------ carpets
// carpet: ground colour, pattern ink, kind (diamond, swirl, border, loop, shag, plaid, floral, deco, dots)
export const carpet = (name, kind, ground, ink, ink2 = ink, m = 1.2) => T(name, m, 256, (g, w, h, r) => {
  g.fillStyle = css(ground); g.fillRect(0, 0, w, h);
  if (kind === 'diamond') { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = (i + (j % 2) / 2) * w / 4, y = j * h / 4; g.fillStyle = css((i + j) % 2 ? ink : ink2, 0.85); g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x + 14, y); g.lineTo(x, y + 14); g.lineTo(x - 14, y); g.fill(); g.strokeStyle = css(ink2, 0.4); g.lineWidth = 1.5; g.strokeRect(x - 30, y - 30, 60, 60); } }
  else if (kind === 'swirl') { g.lineWidth = 7; for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h, s = 14 + r() * 30; g.strokeStyle = css(i % 2 ? ink : ink2, 0.8); for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { g.beginPath(); for (let k = 0; k < 30; k++) { const a = k / 30 * TAU * 1.4, rr = s * (1 - k / 40); g.lineTo(x + ox + Math.cos(a) * rr, y + oy + Math.sin(a) * rr); } g.stroke(); } } }
  else if (kind === 'border') { g.fillStyle = css(ink, 0.9); g.fillRect(0, 0, w, 26); g.fillRect(0, h - 26, w, 26); g.fillStyle = css(ink2, 0.9); for (let x = 0; x < w; x += 32) { g.fillRect(x + 6, 8, 18, 10); g.fillRect(x + 6, h - 18, 18, 10); } g.strokeStyle = css(ink2, 0.35); g.lineWidth = 2; for (let x = 16; x < w; x += 64) for (let y = 60; y < h - 40; y += 64) { g.beginPath(); g.arc(x + 16, y, 12, 0, TAU); g.stroke(); } }
  else if (kind === 'shag') { for (let i = 0; i < 5000; i++) { g.strokeStyle = css(r() < 0.5 ? ink : ink2, 0.35 + r() * 0.4); g.lineWidth = 1.5; const x = r() * w, y = r() * h, a = r() * TAU; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); g.stroke(); } }
  else if (kind === 'plaid') { for (const [c, s, o] of [[ink, 44, 0], [ink2, 14, 30], [ink, 8, 90]]) { g.fillStyle = css(c, 0.42); for (let x = o; x < w; x += 128) { g.fillRect(x, 0, s, h); g.fillRect(0, x, w, s); } } }
  else if (kind === 'floral') { for (let i = 0; i < 30; i++) { const x = r() * w, y = r() * h, s = 6 + r() * 8; for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; g.fillStyle = css(i % 3 ? ink : ink2, 0.8); g.beginPath(); g.ellipse(x + Math.cos(a) * s, y + Math.sin(a) * s, s * 0.7, s * 0.4, a, 0, TAU); g.fill(); } } }
  else if (kind === 'deco') { g.strokeStyle = css(ink, 0.9); g.lineWidth = 3; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = i * w / 4 + w / 8, y = j * h / 4 + h / 8; for (const s of [26, 18, 10]) { g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); g.stroke(); } g.fillStyle = css(ink2); g.fillRect(x - 3, y - 3, 6, 6); } }
  else if (kind === 'dots') { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = css((i + j) % 2 ? ink : ink2, 0.8); g.beginPath(); g.arc(i * w / 4 + w / 8, j * h / 4 + h / 8, 8, 0, TAU); g.fill(); } }
  // loop pile: every carpet gets it underneath the pattern
  const n = noise2(87), im = g.getImageData(0, 0, w, h), d = im.data;
  for (let i = 0, y = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const f = (kind === 'loop' ? 0.82 : 0.88) + 0.2 * n(x * 2.6, y * 2.6, 256) + 0.08 * fbm(x / w, y / h, 4, 3, n); d[i] *= f; d[i + 1] *= f; d[i + 2] *= f; }
  g.putImageData(im, 0, 0);
});

// ------------------------------------------------------------------ the sign sheet
// One canvas a floor: cells are packed in rows as they're asked for; quads are laid on walls with them.
// Lit ones (EXIT, the lift's numbers) glow; the rest take the baked light where they hang.
export class Sheet {
  constructor(W = 2048, H = 1024) {
    this.c = document.createElement('canvas'); this.c.width = W; this.c.height = H; this.g = this.c.getContext('2d');
    this.W = W; this.H = H; this.x = 0; this.y = 0; this.row = 0; this.Q = []; this.cache = new Map();
  }
  // a cell w x h px drawn by fn(g, w, h); key: draw it once and share it
  cell(w, h, fn, key = null) {
    if (key && this.cache.has(key)) return this.cache.get(key);
    if (this.x + w + 2 > this.W) { this.x = 0; this.y += this.row + 2; this.row = 0; }
    if (this.y + h > this.H) { console.warn('hotel: sign sheet full'); return this.cell0 ??= { u0: 0, v0: 0, u1: 0.001, v1: 0.001 }; }
    const g = this.g; g.save(); g.translate(this.x, this.y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(g, w, h); g.restore();
    const c = { u0: (this.x + 0.5) / this.W, u1: (this.x + w - 0.5) / this.W, v1: 1 - (this.y + 0.5) / this.H, v0: 1 - (this.y + h - 0.5) / this.H };
    this.x += w + 2; this.row = Math.max(this.row, h);
    if (key) this.cache.set(key, c);
    return c;
  }
  // a quad centred at (x, y, z), facing face ('+x', '-x', '+z', '-z', 'up', 'down'), w x h metres; glow > 0 = lit
  quad(c, x, y, z, face, w, h, glow = 0, tint = 0xffffff) { this.Q.push({ c, x, y, z, face, w, h, glow, tint }); }
  // after the bake: one mesh, coloured by the light where each sign hangs
  mesh(kit) {
    const P = [], U = [], C = [], I = [], col = new THREE.Color(), tc = new THREE.Color();
    for (const q of this.Q) {
      const F = { '+z': [[1, 0, 0], [0, 1, 0], [0, 0, 1]], '-z': [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], '+x': [[0, 0, -1], [0, 1, 0], [1, 0, 0]], '-x': [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], up: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], down: [[1, 0, 0], [0, 0, 1], [0, -1, 0]] }[q.face];
      const [A, B, N] = F, e = 0.006, b = P.length / 3;
      tc.setHex(q.tint);
      if (q.glow > 0) col.setRGB(q.glow, q.glow, q.glow); else { kit.lightAt(q.x + N[0] * 0.2, q.y, q.z + N[2] * 0.2, col); col.multiplyScalar(0.9); }
      col.multiply(tc);
      for (const [s, t, u, v] of [[-0.5, -0.5, q.c.u0, q.c.v0], [0.5, -0.5, q.c.u1, q.c.v0], [0.5, 0.5, q.c.u1, q.c.v1], [-0.5, 0.5, q.c.u0, q.c.v1]]) {
        P.push(q.x + N[0] * e + A[0] * s * q.w + B[0] * t * q.h, q.y + N[1] * e + A[1] * s * q.w + B[1] * t * q.h, q.z + N[2] * e + A[2] * s * q.w + B[2] * t * q.h); U.push(u, v); C.push(col.r, col.g, col.b);
      }
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeBoundingSphere();
    const t = new THREE.CanvasTexture(this.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true;
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    m.name = 'hotel:signs'; m.renderOrder = 3; m.matrixAutoUpdate = false;
    return m;
  }
}

// ------------------------------------------------------------------ things painted on the sheet
const FONT = (px, w = 'bold', f = 'Georgia, "Times New Roman", serif') => `${w} ${px}px ${f}`;
const SANS = (px, w = 'bold') => `${w} ${px}px "Helvetica Neue", Arial, sans-serif`;
// brass (or brushed steel, or enamel) room number plate
export function roomPlate(S, num, style) {
  return S.cell(128, 64, (g, w, h) => {
    const bg = style.plate ?? 0xb08a4a, ink = style.plateInk ?? 0x1a120a;
    const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, css(bg)); q.addColorStop(0.5, css(bg, 0.85)); q.addColorStop(1, css(bg)); g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = css(ink); g.font = style.plateSans ? SANS(38) : FONT(38); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(num), w / 2, h / 2 + 2);
  }, 'room' + num + (style.plate ?? ''));
}
export function exitSign(S) {
  return S.cell(128, 48, (g, w, h) => { g.fillStyle = '#1a0d0c'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff2a1e'; g.font = SANS(34); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EXIT', w / 2, h / 2 + 2); g.strokeStyle = 'rgba(255,60,40,.6)'; g.lineWidth = 2; g.strokeRect(2, 2, w - 4, h - 4); }, 'exit');
}
// a plain sign: text lines on a ground, optional arrow ('<' or '>')
export function textSign(S, lines, o = {}) {
  const w = o.w ?? 256, h = o.h ?? 64;
  return S.cell(w, h, (g) => {
    g.fillStyle = css(o.bg ?? 0x1c1c1c); g.fillRect(0, 0, w, h);
    if (o.frame !== false) { g.strokeStyle = css(o.ink ?? 0xe8e0c8, 0.6); g.lineWidth = 2; g.strokeRect(4, 4, w - 8, h - 8); }
    g.fillStyle = css(o.ink ?? 0xe8e0c8); g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = lines.length, lh = (h - 12) / n;
    lines.forEach((t, i) => { g.font = (o.serif ? FONT : SANS)(Math.min(o.px ?? 40, lh * 0.8), o.weight ?? 'bold'); g.fillText(t, w / 2 + (o.arrow ? (o.arrow === '<' ? 14 : -14) : 0), 6 + lh * (i + 0.5) + 1); });
    if (o.arrow) { const x = o.arrow === '<' ? 22 : w - 22, d = o.arrow === '<' ? -1 : 1; g.beginPath(); g.moveTo(x + d * 12, h / 2); g.lineTo(x - d * 4, h / 2 - 12); g.lineTo(x - d * 4, h / 2 + 12); g.fill(); g.fillRect(Math.min(x - d * 4, x - d * 18), h / 2 - 3, 14, 6); }
  }, o.key ?? null);
}
// the hotel's name, in gold leaf on dark (the lobby, the lift)
export function crest(S, w = 512, h = 128, sub = 'EST. 1928') {
  return S.cell(w, h, (g) => {
    g.fillStyle = '#14100c'; g.fillRect(0, 0, w, h);
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#f4d690'); q.addColorStop(0.5, '#b88a3a'); q.addColorStop(1, '#f0cc80');
    g.fillStyle = q; g.strokeStyle = q; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, h - 16);
    g.font = FONT(h * 0.42, 'bold'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('THE ALDERMERE', w / 2, h * 0.44);
    g.font = FONT(h * 0.14, 'normal'); g.fillText(sub, w / 2, h * 0.8);
  }, 'crest' + w + sub);
}
// a framed print: a seeded landscape, abstract or botanical (kind), in a mat
export function art(S, seed, kind, w = 192, h = 144) {
  return S.cell(w, h, (g) => {
    let s = seed * 9301 + 49297; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    g.fillStyle = '#f0ebe0'; g.fillRect(0, 0, w, h);
    const x0 = 14, y0 = 14, iw = w - 28, ih = h - 28; g.save(); g.beginPath(); g.rect(x0, y0, iw, ih); g.clip();
    if (kind === 'land') {
      const sky = g.createLinearGradient(0, y0, 0, y0 + ih); const hue = r() * 60 + 180; sky.addColorStop(0, `hsl(${hue},40%,${55 + r() * 20}%)`); sky.addColorStop(1, `hsl(${hue - 160},50%,80%)`); g.fillStyle = sky; g.fillRect(x0, y0, iw, ih);
      for (let L = 0; L < 4; L++) { g.fillStyle = `hsl(${100 + r() * 60},${20 + L * 8}%,${55 - L * 11}%)`; g.beginPath(); g.moveTo(x0, y0 + ih); let y = y0 + ih * (0.45 + L * 0.12); for (let x = x0; x <= x0 + iw; x += 8) { y += (r() - 0.5) * 8; g.lineTo(x, y); } g.lineTo(x0 + iw, y0 + ih); g.fill(); }
    } else if (kind === 'abstract') {
      g.fillStyle = `hsl(${r() * 360},25%,85%)`; g.fillRect(x0, y0, iw, ih);
      for (let i = 0; i < 7; i++) { g.fillStyle = `hsla(${r() * 360},${40 + r() * 40}%,${30 + r() * 40}%,.8)`; if (r() < 0.5) g.fillRect(x0 + r() * iw, y0 + r() * ih, 20 + r() * 80, 10 + r() * 60); else { g.beginPath(); g.arc(x0 + r() * iw, y0 + r() * ih, 10 + r() * 40, 0, TAU); g.fill(); } }
    } else if (kind === 'botanic') {
      g.fillStyle = '#f4efe2'; g.fillRect(x0, y0, iw, ih); g.strokeStyle = '#4a6a3a'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, y0 + ih); g.quadraticCurveTo(w / 2 + 10, h / 2, w / 2 - 4, y0 + 10); g.stroke();
      for (let i = 0; i < 9; i++) { const y = y0 + ih - 14 - i * (ih / 10), sd = i % 2 ? 1 : -1; g.fillStyle = `rgba(${70 + r() * 40},${110 + r() * 30},${60},.85)`; g.beginPath(); g.ellipse(w / 2 + sd * 16, y, 16, 6, sd * 0.5, 0, TAU); g.fill(); }
    } else if (kind === 'city') {
      g.fillStyle = '#1a2038'; g.fillRect(x0, y0, iw, ih); for (let i = 0; i < 16; i++) { const bw = 8 + r() * 18, bh = 20 + r() * ih * 0.7, x = x0 + r() * iw; g.fillStyle = '#0c0e18'; g.fillRect(x, y0 + ih - bh, bw, bh); g.fillStyle = 'rgba(255,210,120,.8)'; for (let k = 0; k < 8; k++) g.fillRect(x + 2 + r() * (bw - 4), y0 + ih - bh + 3 + r() * (bh - 6), 1.5, 1.5); }
    } else {   // sea
      g.fillStyle = '#9ab8c8'; g.fillRect(x0, y0, iw, ih * 0.5); g.fillStyle = '#3a6a88'; g.fillRect(x0, y0 + ih * 0.5, iw, ih * 0.5); g.strokeStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < 20; i++) { const y = y0 + ih * 0.5 + r() * ih * 0.5; g.beginPath(); g.moveTo(x0 + r() * iw, y); g.lineTo(x0 + r() * iw, y); g.stroke(); }
      g.fillStyle = '#f4f0e8'; g.beginPath(); g.moveTo(w / 2, y0 + ih * 0.2); g.lineTo(w / 2 + 14, y0 + ih * 0.46); g.lineTo(w / 2, y0 + ih * 0.46); g.fill();
    }
    g.restore(); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; g.strokeRect(x0, y0, iw, ih);
  });
}
// a seven-segment style number for a lift indicator (on its own small canvas: it changes)
export function digits(g, w, h, text, col = '#ff7a1a', bg = '#120604') {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 10; g.font = `bold ${h * 0.78}px "Courier New", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2); g.shadowBlur = 0;
}
export { css, hex, FONT, SANS };
