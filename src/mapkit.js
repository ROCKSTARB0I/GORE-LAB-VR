// The map kit: builds real places quickly. Walls with doors and windows, floors,
// ceilings, joists, pipes, ducts, bulbs, stains, furniture and loose props. Light is
// baked into vertex colours once (lamps with falloff, shadows from every solid box,
// soft dark corners), so the static world costs a handful of draw calls and no
// lighting maths on the headset. Loose props are drawn instanced, one draw call per
// kind, and tinted by the baked light where they lie.
//
//   const kit = new MapKit(group, boxes, { half, ceil });
//   kit.wall(...); kit.place('workbench', ...); kit.fillShelf(...); ... kit.finish();
//   kit.items -> [{ kind, pos, quat, half, mass, hit }]; setItemTransform(item, pos, quat)
import * as THREE from '../vendor/three.module.js';
import { PROP_KINDS, propParts, propMaterial, propAtlas, PB, rng, noise2, fbm, pixels, specks, scratches, blotches, latheRuns } from './props.js?v=66';

const V3 = THREE.Vector3, PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------ world textures
// Tileable pictures for big surfaces. m = metres per repeat.
const W = {};
const wtex = (name, m, px, draw) => W[name] = { m, px, draw };
const rgb = (k, t = [1, 1, 1]) => [k * t[0], k * t[1], k * t[2]];
function cracks(g, w, h, r, n, col = 'rgba(20,18,16,.55)', len = 60) {
  g.strokeStyle = col; g.lineCap = 'round';
  for (let i = 0; i < n; i++) { let x = r() * w, y = r() * h, a = r() * TAU; g.lineWidth = 0.6 + r() * 0.8; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < len / 6; k++) { a += (r() - 0.5) * 1.2; x += Math.cos(a) * 6; y += Math.sin(a) * 6; g.lineTo(x, y); } g.stroke(); }
}
function blockWall(g, w, h, r, cols, rows, base, mortar, pores, paint = 0) {
  const n = noise2(41), bw = w / cols, bh = h / rows, tone = [];
  for (let i = 0; i < cols * rows * 2; i++) tone.push(0.9 + r() * 0.2);
  pixels(g, w, h, (u, v, x, y) => {
    const row = Math.floor(y / bh), off = (row & 1) * bw / 2, col = Math.floor(((x + off) % w) / bw), fx = ((x + off) % bw), fy = y % bh;
    const m = 3, edge = fx < m || fy < m;
    const f = fbm(u, v, 6, 4, n), grain = n(x * 1.7, y * 1.7, 256);
    if (edge) { const k = mortar * (0.85 + 0.3 * f); return [k, k * 0.98, k * 0.94]; }
    const t = tone[(row * cols + col) % tone.length], rel = (fx < m + 2 ? 1.12 : fy < m + 2 ? 1.08 : fx > bw - 3 || fy > bh - 3 ? 0.82 : 1);
    let k = base * t * rel * (0.85 + 0.3 * f) * (1 - pores * (grain > 0.78 ? 0.35 : 0) * (1 - paint));
    return [k, k * 0.985, k * 0.955];
  });
}
wtex('concrete', 2.5, 512, (g, w, h, r) => {
  const n = noise2(42);
  pixels(g, w, h, (u, v, x, y) => { const f = fbm(u, v, 3, 5, n), s = fbm(u, v, 1, 3, n), a = n(x * 0.9, y * 0.9, 256); const k = 118 + 50 * f - 26 * Math.max(0, s - 0.55) * 3 + (a > 0.88 ? 16 : a < 0.08 ? -14 : 0); return [k * 1.02, k, k * 0.95]; });
  blotches(g, w, h, r, 14, 'rgba(40,34,28,A)', 20, 70, 0.18); blotches(g, w, h, r, 8, 'rgba(200,196,186,A)', 20, 60, 0.1);
  cracks(g, w, h, r, 4); specks(g, w, h, r, 500, ['#5a5650', '#b8b2a8'], 0.5, 1.5, 0.2, 0.5);
});
wtex('concreteWall', 2.4, 512, (g, w, h, r) => {   // poured foundation: form-board seams, tie holes, damp at the base
  const n = noise2(43);
  pixels(g, w, h, (u, v, x, y) => { const f = fbm(u, v, 4, 5, n), seam = Math.abs((v * 8) % 1 - 0.5) > 0.493 ? -18 : 0, damp = Math.max(0, v - 0.7) / 0.3; const k = 150 + 40 * f + seam - 45 * damp * damp * (0.6 + 0.4 * fbm(u * 2, v, 4, 3, n)); return [k * 1.0, k * 0.99, k * 0.95]; });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = (i + 0.5) * w / 4, y = (j + 0.5) * h / 4; g.fillStyle = 'rgba(30,28,26,.8)'; g.beginPath(); g.arc(x, y, 3.5, 0, TAU); g.fill(); g.strokeStyle = 'rgba(120,70,40,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + 3); g.lineTo(x + (r() - 0.5) * 4, y + 12 + r() * 30); g.stroke(); }
  for (let i = 0; i < 7; i++) { const x = r() * w, q = g.createLinearGradient(0, 0, 0, h * (0.3 + r() * 0.5)); q.addColorStop(0, 'rgba(70,55,40,.35)'); q.addColorStop(1, 'rgba(70,55,40,0)'); g.fillStyle = q; g.fillRect(x, 0, 6 + r() * 30, h); }
  cracks(g, w, h, r, 3, 'rgba(20,18,16,.6)', 120); specks(g, w, h, r, 300, ['#6a6660', '#c8c2b8'], 0.5, 1.5, 0.2, 0.4);
  g.fillStyle = 'rgba(235,235,225,.18)'; for (let i = 0; i < 40; i++) { g.beginPath(); g.ellipse(r() * w, h - r() * 40, 4 + r() * 12, 2 + r() * 5, 0, 0, TAU); g.fill(); }
});
wtex('block', 1.6, 512, (g, w, h, r) => { blockWall(g, w, h, r, 4, 8, 150, 118, 1); blotches(g, w, h, r, 10, 'rgba(50,40,30,A)', 20, 60, 0.15); });
wtex('paintedBlock', 1.6, 512, (g, w, h, r) => {
  blockWall(g, w, h, r, 4, 8, 214, 176, 0.5, 0.6);
  for (let i = 0; i < 18; i++) { const x = r() * w, y = r() * h, s = 3 + r() * 10; g.fillStyle = 'rgba(140,136,126,.7)'; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, q = s * (0.5 + r() * 0.6); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }
  blotches(g, w, h, r, 10, 'rgba(90,80,60,A)', 20, 70, 0.12);
});
wtex('brick', 1.8, 512, (g, w, h, r) => {
  const n = noise2(44), cols = 8, rows = 24, bw = w / cols, bh = h / rows, tone = []; for (let i = 0; i < 400; i++) tone.push([0.85 + r() * 0.3, r()]);
  pixels(g, w, h, (u, v, x, y) => { const row = Math.floor(y / bh), off = (row & 1) * bw / 2, col = Math.floor(((x + off) % w) / bw), fx = (x + off) % bw, fy = y % bh; if (fx < 3 || fy < 3) { const k = 150 + 30 * n(x, y, 256); return [k, k * 0.97, k * 0.9]; } const [t, hue] = tone[(row * cols + col) % 400], f = fbm(u, v, 8, 3, n); return [150 * t * (0.85 + 0.3 * f), (62 + hue * 25) * t * (0.85 + 0.3 * f), 46 * t * (0.85 + 0.3 * f)]; });
});
wtex('drywall', 2, 256, (g, w, h, r) => { const n = noise2(45); pixels(g, w, h, (u, v, x, y) => { const k = 206 + 14 * fbm(u, v, 4, 4, n) + 6 * (n(x * 2, y * 2, 256) - 0.5); return [k, k * 0.98, k * 0.93]; }); scratches(g, w, h, r, 16, '#6a6258', 18, 0.25); blotches(g, w, h, r, 6, 'rgba(120,100,70,A)', 10, 40, 0.1); });
wtex('wallpaper', 0.53, 256, (g, w, h, r) => {
  g.fillStyle = '#b8a888'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(120,90,60,.35)'; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(220,200,160,.3)'; g.fillRect(x + 12, 0, 8, h); }
  for (let y = 16; y < h; y += 32) for (let x = 0; x < w; x += 32) { const ox = x + (y / 32 & 1) * 16 + 16; g.fillStyle = 'rgba(110,60,50,.45)'; for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; g.beginPath(); g.ellipse(ox + Math.cos(a) * 4, y + Math.sin(a) * 4, 3, 1.6, a, 0, TAU); g.fill(); } g.fillStyle = 'rgba(70,90,50,.4)'; g.fillRect(ox - 1, y + 5, 2, 8); }
  const n = noise2(46), im = g.getImageData(0, 0, w, h); for (let i = 0; i < im.data.length; i += 4) { const x = i / 4 % w, y = i / 4 / w | 0, k = 0.8 + 0.25 * fbm(x / w, y / h, 3, 4, n); im.data[i] *= k; im.data[i + 1] *= k; im.data[i + 2] *= k * 0.95; } g.putImageData(im, 0, 0);
});
wtex('paneling', 1.22, 256, (g, w, h, r) => {
  const n = noise2(47), grooves = [0]; while (grooves[grooves.length - 1] < w) grooves.push(grooves[grooves.length - 1] + 18 + r() * 30);
  pixels(g, w, h, (u, v, x, y) => { const warp = fbm(u * 0.5, v, 3, 3, n), ring = (u * 40 + warp * 6 + Math.sin(v * 6) * 0.3) % 1, k = 0.55 + 0.25 * Math.abs(ring - 0.5) * 2 + 0.15 * n(x * 3, y * 0.2, 256); let gr = 1; for (const q of grooves) if (Math.abs(x - q) < 1.5) gr = 0.35; return [120 * k * gr, 76 * k * gr, 44 * k * gr]; });
});
wtex('woodFloor', 1.2, 256, (g, w, h, r) => {
  const n = noise2(48), rows = 15, bh = h / rows, off = []; for (let i = 0; i < rows; i++) off.push([r() * w, 0.8 + r() * 0.35]);
  pixels(g, w, h, (u, v, x, y) => { const row = Math.floor(y / bh), [o, t] = off[row], fx = (x + o) % w, fy = y % bh; if (fy < 1.2 || Math.abs(fx - w * 0.5) < 0.8) return [40, 28, 18]; const ring = ((y * 0.3 + fbm(u, v * 4, 4, 3, n) * 8) % 1), k = t * (0.6 + 0.3 * Math.abs(ring - 0.5) * 2 + 0.1 * n(x * 0.3, y * 4, 256)); return [170 * k, 112 * k, 64 * k]; });
});
wtex('carpet', 0.8, 256, (g, w, h, r) => { const n = noise2(49); pixels(g, w, h, (u, v, x, y) => { const k = 0.55 + 0.25 * fbm(u, v, 4, 4, n) + 0.3 * (n(x * 2.3, y * 2.3, 256) - 0.5); return [150 * k, 96 * k, 46 * k]; }); blotches(g, w, h, r, 5, 'rgba(50,30,15,A)', 10, 30, 0.35); });
wtex('tile', 0.6, 256, (g, w, h, r) => { const n = noise2(50); pixels(g, w, h, (u, v, x, y) => { const fx = x % (w / 4), fy = y % (h / 4); if (fx < 2 || fy < 2) { const k = 120 + 30 * n(x, y, 256); return [k, k, k * 0.95]; } const k = 214 + 14 * fbm(u, v, 4, 3, n); return [k, k * 0.99, k * 0.96]; }); blotches(g, w, h, r, 6, 'rgba(120,100,60,A)', 8, 30, 0.12); });
wtex('linoleum', 0.9, 256, (g, w, h, r) => {
  const n = noise2(51), c = [[176, 160, 110], [150, 150, 120], [190, 176, 130], [130, 120, 90]];
  pixels(g, w, h, (u, v, x, y) => { const s = w / 6, i = Math.floor(x / s), j = Math.floor(y / s), fx = x % s, fy = y % s, cc = c[(i * 3 + j * 5 + (i * j)) % 4], k = 0.85 + 0.2 * fbm(u, v, 4, 3, n) - (fx < 1 || fy < 1 ? 0.3 : 0); return [cc[0] * k, cc[1] * k, cc[2] * k]; });
  scratches(g, w, h, r, 30, '#4a4030', 20, 0.25); blotches(g, w, h, r, 6, 'rgba(60,50,30,A)', 10, 30, 0.2);
});
wtex('asphalt', 3, 512, (g, w, h, r) => { const n = noise2(52); pixels(g, w, h, (u, v, x, y) => { const a = n(x * 1.3, y * 1.3, 256), k = 58 + 20 * fbm(u, v, 3, 4, n) + (a > 0.85 ? 30 : a < 0.1 ? -10 : 0); return [k, k, k * 1.02]; }); cracks(g, w, h, r, 6, 'rgba(10,10,10,.7)', 90); blotches(g, w, h, r, 6, 'rgba(10,10,10,A)', 20, 60, 0.25); });
wtex('sidewalk', 1.5, 256, (g, w, h, r) => { const n = noise2(53); pixels(g, w, h, (u, v, x, y) => { const k = 160 + 30 * fbm(u, v, 4, 4, n) - (x < 2 || y < 2 ? 60 : 0) + (n(x, y, 256) > 0.85 ? 14 : 0); return [k, k * 0.98, k * 0.94]; }); cracks(g, w, h, r, 2); blotches(g, w, h, r, 4, 'rgba(40,40,30,A)', 10, 40, 0.2); });
wtex('grass', 1.5, 256, (g, w, h, r) => { const n = noise2(54); pixels(g, w, h, (u, v, x, y) => { const f = fbm(u, v, 4, 4, n), b = n(x * 3, y * 3, 256); return [60 + 50 * f + 30 * b, 90 + 60 * f + 40 * b, 30 + 20 * f]; }); scratches(g, w, h, r, 400, '#9ab860', 6, 0.4, -PI / 2); scratches(g, w, h, r, 300, '#2a4a1a', 6, 0.4, -PI / 2); });
wtex('dirt', 1.5, 256, (g, w, h, r) => { const n = noise2(55); pixels(g, w, h, (u, v, x, y) => { const f = fbm(u, v, 4, 5, n), b = n(x * 2, y * 2, 256); return [92 + 50 * f + 20 * b, 70 + 40 * f + 14 * b, 48 + 24 * f]; }); specks(g, w, h, r, 200, ['#3a2a1a', '#a89070', '#6a6a60'], 0.8, 3, 0.3, 0.7); });
wtex('gravel', 1, 256, (g, w, h, r) => { g.fillStyle = '#5a5650'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1400; i++) { const k = 70 + r() * 110 | 0, x = r() * w, y = r() * h, s = 1.5 + r() * 4; g.fillStyle = `rgb(${k},${k * 0.96 | 0},${k * 0.9 | 0})`; g.beginPath(); g.ellipse(x, y, s, s * (0.6 + r() * 0.4), r() * 3, 0, TAU); g.fill(); g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x + 1, y + 1.5, s, s * 0.5, 0, 0, PI); g.fill(); } });
wtex('metal', 1.2, 256, (g, w, h, r) => { const n = noise2(56); pixels(g, w, h, (u, v) => { const k = 150 + 30 * fbm(u, v, 3, 4, n); return [k, k * 1.01, k * 1.03]; }); g.fillStyle = 'rgba(30,30,30,.6)'; for (let x = 8; x < w; x += 32) for (let y = 8; y < h; y += 32) { g.beginPath(); g.arc(x, y, 1.5, 0, TAU); g.fill(); } g.fillStyle = 'rgba(40,40,40,.5)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); scratches(g, w, h, r, 40, '#fff', 14, 0.3); blotches(g, w, h, r, 6, 'rgba(120,60,20,A)', 6, 24, 0.3); });
wtex('galv', 1.2, 256, (g, w, h, r) => { const pts = []; for (let i = 0; i < 60; i++) pts.push([r() * w, r() * h, 140 + r() * 60]); pixels(g, w, h, (u, v, x, y) => { let b = 1e9, k = 0; for (const p of pts) { let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]); dx = Math.min(dx, w - dx); dy = Math.min(dy, h - dy); const d = dx * dx + dy * dy; if (d < b) { b = d; k = p[2]; } } return [k, k + 2, k + 5]; }); g.fillStyle = 'rgba(40,40,40,.5)'; g.fillRect(0, h / 2 - 1, w, 2); scratches(g, w, h, r, 20, '#444', 12, 0.3); blotches(g, w, h, r, 5, 'rgba(60,50,40,A)', 10, 30, 0.2); });
wtex('corrugated', 1.2, 256, (g, w, h, r) => { const n = noise2(57); pixels(g, w, h, (u, v, x, y) => { const s = Math.sin(x / w * TAU * 12), k = (150 + 50 * s) * (0.85 + 0.2 * fbm(u, v, 3, 3, n)); return [k, k * 1.01, k * 1.04]; }); blotches(g, w, h, r, 10, 'rgba(130,60,20,A)', 10, 40, 0.35); });
wtex('plywood', 1.22, 256, (g, w, h, r) => { const n = noise2(58); pixels(g, w, h, (u, v, x, y) => { const ring = ((v * 5 + fbm(u, v, 2, 4, n) * 3) % 1), k = 0.75 + 0.2 * Math.abs(ring - 0.5) * 2 + 0.06 * n(x * 0.3, y * 3, 256); return [214 * k, 178 * k, 128 * k]; }); for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(120,80,40,.35)'; g.beginPath(); g.ellipse(r() * w, r() * h, 12, 5, 0, 0, TAU); g.fill(); } });
wtex('rust', 1, 256, (g, w, h, r) => { const n = noise2(59); pixels(g, w, h, (u, v, x, y) => { const a = fbm(u, v, 4, 5, n), b = n(x * 2, y * 2, 256); return [100 + 80 * a - 20 * b, 48 + 40 * a - 14 * b, 24 + 18 * a]; }); });
wtex('joist', 2.4, 256, (g, w, h, r) => { const n = noise2(60); pixels(g, w, h, (u, v, x, y) => { const ring = ((v * 3 + fbm(u, v, 3, 4, n) * 2.5) % 1), k = 0.6 + 0.3 * Math.abs(ring - 0.5) * 2 + 0.08 * n(x * 0.2, y * 3, 256); return [190 * k, 150 * k, 104 * k]; }); scratches(g, w, h, r, 20, '#3a2a1a', 30, 0.3, 0); blotches(g, w, h, r, 4, 'rgba(60,40,20,A)', 10, 30, 0.25); });
wtex('subfloor', 1.6, 256, (g, w, h, r) => { const n = noise2(61), rows = 9, t = []; for (let i = 0; i < rows; i++) t.push(0.7 + r() * 0.35); pixels(g, w, h, (u, v, x, y) => { const d = (x + y) / Math.SQRT2, row = Math.floor(((d / (w * Math.SQRT2)) * rows) % rows + rows) % rows, f = (d / (w * Math.SQRT2) * rows) % 1; if (f < 0.03) return [30, 22, 14]; const k = t[row] * (0.6 + 0.3 * fbm(u, v, 4, 3, n)); return [150 * k, 116 * k, 80 * k]; }); });

const WTEX = {};
function worldTexture(name) {
  if (WTEX[name]) return WTEX[name];
  const d = W[name]; if (!d) throw new Error('no world texture ' + name);
  const c = document.createElement('canvas'); c.width = c.height = d.px;
  const g = c.getContext('2d', { willReadFrequently: true }); d.draw(g, d.px, d.px, rng(d.px * 31 + name.length * 977 + name.charCodeAt(0)));
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return WTEX[name] = t;
}
export const WORLD_TEXTURES = Object.keys(W);
// a map's own tileable picture (m = metres per repeat), drawn once like the ones above
export function addWorldTexture(name, m, px, draw) { if (!W[name]) wtex(name, m, px, draw); }

// stains and marks, laid on surfaces (16 kinds, 128 px each)
const DECALS = ['water', 'rustdrip', 'mould', 'crack', 'oil', 'drain', 'grime', 'salt', 'oldblood', 'mud', 'scorch', 'tally', 'hand', 'paintdrip', 'web', 'damp'];
let DTEX = null;
function decalTexture() {
  if (DTEX) return DTEX;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S * 4; const g = c.getContext('2d', { willReadFrequently: true }), r = rng(777);
  const cell = (i, fn) => { g.save(); g.translate((i % 4) * S, (i >> 2) * S); g.beginPath(); g.rect(2, 2, S - 4, S - 4); g.clip(); fn(g, S); g.restore(); };
  const soft = (x, y, rad, col, a) => { const q = g.createRadialGradient(x, y, 0, x, y, rad); q.addColorStop(0, col.replace('A', a)); q.addColorStop(1, col.replace('A', 0)); g.fillStyle = q; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); };
  cell(0, () => { for (let k = 0; k < 5; k++) { g.strokeStyle = `rgba(90,60,30,${0.25 + k * 0.08})`; g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, rr = (50 - k * 8) * (1 + 0.15 * Math.sin(a * 3 + k) + 0.08 * Math.sin(a * 7)); g.lineTo(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr * 0.8); } g.closePath(); g.stroke(); } soft(64, 64, 55, 'rgba(110,80,40,A)', 0.3); });
  cell(1, () => { for (let k = 0; k < 6; k++) { const x = 30 + r() * 68, q = g.createLinearGradient(0, 10, 0, 128); q.addColorStop(0, 'rgba(130,60,20,.75)'); q.addColorStop(1, 'rgba(130,60,20,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(x - 3 - r() * 4, 8); g.quadraticCurveTo(x, 60, x - 1 + r() * 2, 70 + r() * 55); g.lineTo(x + 2, 8); g.fill(); } soft(64, 12, 30, 'rgba(120,55,20,A)', 0.6); });
  cell(2, () => { for (let k = 0; k < 140; k++) { const a = r() * TAU, d = r() ** 0.7 * 55; soft(64 + Math.cos(a) * d, 64 + Math.sin(a) * d * 0.8, 3 + r() * 9, 'rgba(30,40,25,A)', 0.35 + r() * 0.3); } });
  cell(3, () => { g.strokeStyle = 'rgba(15,12,10,.85)'; g.lineCap = 'round'; const walk = (x, y, a, n, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < n; i++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 5; y += Math.sin(a) * 5; g.lineTo(x, y); if (r() < 0.12 && w > 0.6) { g.stroke(); walk(x, y, a + (r() - 0.5) * 2, n / 2, w * 0.6); g.beginPath(); g.moveTo(x, y); } } g.stroke(); }; walk(4, 64, 0, 26, 1.8); });
  cell(4, () => { for (let k = 0; k < 8; k++) soft(64 + (r() - 0.5) * 40, 64 + (r() - 0.5) * 30, 15 + r() * 30, 'rgba(12,10,8,A)', 0.4); });
  cell(5, () => { g.fillStyle = 'rgba(60,58,54,1)'; g.beginPath(); g.arc(64, 64, 40, 0, TAU); g.fill(); g.fillStyle = 'rgba(12,12,12,1)'; for (let i = -3; i <= 3; i++) g.fillRect(64 + i * 10 - 3, 34, 6, 60); g.strokeStyle = 'rgba(90,86,80,1)'; g.lineWidth = 4; g.beginPath(); g.arc(64, 64, 40, 0, TAU); g.stroke(); soft(64, 64, 62, 'rgba(30,26,20,A)', 0.5); g.fillStyle = 'rgba(110,60,30,.5)'; g.beginPath(); g.arc(64, 64, 41, 0.3, 1.4); g.lineTo(64, 64); g.fill(); });
  cell(6, () => { for (let k = 0; k < 20; k++) soft(64 + (r() - 0.5) * 70, 64 + (r() - 0.5) * 60, 10 + r() * 25, 'rgba(40,34,26,A)', 0.2); });
  cell(7, () => { for (let k = 0; k < 60; k++) soft(64 + (r() - 0.5) * 90, 100 - r() ** 0.6 * 80, 3 + r() * 10, 'rgba(240,238,228,A)', 0.4); });
  cell(8, () => { for (let k = 0; k < 6; k++) soft(64 + (r() - 0.5) * 40, 64 + (r() - 0.5) * 40, 10 + r() * 30, 'rgba(60,16,10,A)', 0.45); g.strokeStyle = 'rgba(50,12,8,.5)'; g.lineWidth = 3; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + (r() - 0.5) * 110, 64 + (r() - 0.5) * 110); g.stroke(); } });
  cell(9, () => { for (let k = 0; k < 4; k++) { const x = 30 + k * 22, y = 110 - k * 28, a = -1.2; g.save(); g.translate(x, y); g.rotate(a + (k & 1) * 0.2); g.fillStyle = 'rgba(60,44,28,.55)'; g.beginPath(); g.ellipse(0, 0, 12, 5, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(-16, 0, 6, 4.5, 0, 0, TAU); g.fill(); g.restore(); } });
  cell(10, () => { soft(64, 64, 58, 'rgba(10,8,6,A)', 0.85); soft(64, 64, 30, 'rgba(0,0,0,A)', 0.6); });
  cell(11, () => { g.strokeStyle = 'rgba(30,26,22,.8)'; g.lineWidth = 2.2; g.lineCap = 'round'; for (let grp = 0; grp < 3; grp++) { for (let i = 0; i < 4; i++) { const x = 20 + grp * 34 + i * 6; g.beginPath(); g.moveTo(x, 40 + r() * 4); g.lineTo(x + r() * 2, 88 + r() * 4); g.stroke(); } g.beginPath(); g.moveTo(16 + grp * 34, 80); g.lineTo(46 + grp * 34, 48); g.stroke(); } });
  cell(12, () => { g.fillStyle = 'rgba(70,20,14,.6)'; g.beginPath(); g.ellipse(64, 76, 18, 22, 0, 0, TAU); g.fill(); for (let i = 0; i < 5; i++) { const a = -2.4 + i * 0.42; g.beginPath(); g.ellipse(64 + Math.cos(a) * 30, 72 + Math.sin(a) * 34, 5, 13, a + PI / 2, 0, TAU); g.fill(); } const q = g.createLinearGradient(0, 90, 0, 128); q.addColorStop(0, 'rgba(70,20,14,.5)'); q.addColorStop(1, 'rgba(70,20,14,0)'); g.fillStyle = q; g.fillRect(52, 90, 6, 38); g.fillRect(68, 92, 4, 30); });
  cell(13, () => { const cols = ['rgba(150,170,120,', 'rgba(200,200,190,']; for (let k = 0; k < 7; k++) { const x = 20 + r() * 88, c2 = cols[k & 1]; g.fillStyle = c2 + '.85)'; g.beginPath(); g.ellipse(x, 14, 8, 6, 0, 0, TAU); g.fill(); g.fillRect(x - 2, 14, 4, 30 + r() * 70); } });
  cell(14, () => { g.strokeStyle = 'rgba(230,230,225,.55)'; g.lineWidth = 0.7; for (let i = 0; i < 9; i++) { const a = i / 9 * PI / 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 128, Math.sin(a) * 128); g.stroke(); } for (let k = 1; k < 8; k++) { g.beginPath(); for (let i = 0; i <= 9; i++) { const a = i / 9 * PI / 2, d = k * 15 + Math.sin(i * 2.1 + k) * 3; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.stroke(); } });
  cell(15, () => { for (let k = 0; k < 12; k++) soft(64 + (r() - 0.5) * 60, 40 + r() * 70, 12 + r() * 26, 'rgba(30,28,24,A)', 0.25); });
  DTEX = new THREE.CanvasTexture(c); DTEX.colorSpace = THREE.SRGBColorSpace; DTEX.anisotropy = 4;
  return DTEX;
}
let HTEX = null;
export function haloTexture() {
  if (HTEX) return HTEX;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.15, 'rgba(255,255,255,.45)'); q.addColorStop(0.5, 'rgba(255,255,255,.08)'); q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  return HTEX = new THREE.CanvasTexture(c);
}

// ------------------------------------------------------------------ materials (shared between maps)
const MATS = {};
function bakedMat(name) {
  if (MATS[name]) return MATS[name];
  let m;
  if (name === 'props') { const A = propAtlas(); m = new THREE.MeshBasicMaterial({ map: A.map, specularMap: A.spec, envMap: A.env, combine: THREE.MultiplyOperation, reflectivity: 0.6, vertexColors: true }); }
  else if (name === 'decal') m = new THREE.MeshBasicMaterial({ map: decalTexture(), vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  else if (name === 'halo') m = new THREE.MeshBasicMaterial({ map: haloTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  else m = new THREE.MeshBasicMaterial({ map: worldTexture(name), vertexColors: true });
  m.name = 'kit:' + name;
  return MATS[name] = m;
}

// ------------------------------------------------------------------ geometry buckets
class Bucket {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.G = []; this.I = []; }
  get n() { return this.P.length / 3; }
  v(x, y, z, nx, ny, nz, u, v, tint = 1, glow = 0) { this.P.push(x, y, z); this.N.push(nx, ny, nz); this.U.push(u, v); if (Array.isArray(tint)) this.C.push(...tint); else this.C.push(tint, tint, tint); this.G.push(glow); return this.n - 1; }
}

// ray against a box: distance along (d) or Infinity; ignores boxes the ray starts inside
function rayBox(ox, oy, oz, dx, dy, dz, tmax, b) {
  const mn = b.min, mx = b.max;
  if (ox > mn.x && ox < mx.x && oy > mn.y && oy < mx.y && oz > mn.z && oz < mx.z) return Infinity;
  let t0 = 0, t1 = tmax, a, c, tt;
  if (dx > -1e-9 && dx < 1e-9) { if (ox < mn.x || ox > mx.x) return Infinity; } else { a = (mn.x - ox) / dx; c = (mx.x - ox) / dx; if (a > c) { tt = a; a = c; c = tt; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return Infinity; }
  if (dy > -1e-9 && dy < 1e-9) { if (oy < mn.y || oy > mx.y) return Infinity; } else { a = (mn.y - oy) / dy; c = (mx.y - oy) / dy; if (a > c) { tt = a; a = c; c = tt; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return Infinity; }
  if (dz > -1e-9 && dz < 1e-9) { if (oz < mn.z || oz > mx.z) return Infinity; } else { a = (mn.z - oz) / dz; c = (mx.z - oz) / dz; if (a > c) { tt = a; a = c; c = tt; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return Infinity; }
  return t0;
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _one = new V3(1, 1, 1), _c = new THREE.Color(), _up = new V3(0, 1, 0);

// ------------------------------------------------------------------ the kit
export class MapKit {
  // opts: half (play square half-size), ceil (ceiling height), seed, ambient [hex, level], items: light level that looks "normal" on loose props
  constructor(group, boxes, opts = {}) {
    this.group = group; this.boxes = boxes; this.half = opts.half ?? 12; this.ceil = opts.ceil ?? 2.45;
    this.r = rng(opts.seed ?? 1234); this.step = opts.step ?? 0.35;
    this.B = {}; this.occ = []; this.lamps = []; this.items = []; this.taken = []; this.halos = new Bucket();
    this.amb = opts.ambient ?? [0x6a7488, 0.05]; this.itemRef = opts.itemRef ?? 0.55;
    this.det = new PB();   // detail in the prop atlas (trim, pipes, fixtures), already in world space
    this.finished = false;
  }
  rand(a = 0, b = 1) { return a + (b - a) * this.r(); }
  pick(list) { return list[Math.floor(this.r() * list.length)]; }
  mat(name) { return bakedMat(name); }
  bucket(name) { return this.B[name] ??= new Bucket(); }
  // a solid that stops things (and casts shadows unless shadow is false)
  solid(x0, y0, z0, x1, y1, z1, o = {}) {
    const b = { min: new V3(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)), max: new V3(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)) };
    if (o.collide !== false) this.boxes.push(b);
    if (o.shadow !== false) this.occ.push(b);
    return b;
  }
  // something that only blocks light (joists, ducts overhead)
  shade(x0, y0, z0, x1, y1, z1) { return this.solid(x0, y0, z0, x1, y1, z1, { collide: false }); }

  // A grid-tessellated rectangle: corner o, edges a and b (arrays), normal n.
  // uvOf(x, y, z) -> [u, v] in metres; the material's own size scales it.
  rect(mat, o, a, b, n, uvOf, o2 = {}) {
    const B = this.bucket(mat), la = Math.hypot(...a), lb = Math.hypot(...b), st = o2.step ?? this.step;
    const na = Math.max(1, Math.ceil(la / st - 0.01)), nb = Math.max(1, Math.ceil(lb / st - 0.01)), m = mat === 'props' ? 1 : (W[mat]?.m ?? 1), base = B.n, tint = o2.tint ?? 1;
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
      const s = i / na, t = j / nb, x = o[0] + a[0] * s + b[0] * t, y = o[1] + a[1] * s + b[1] * t, z = o[2] + a[2] * s + b[2] * t, [u, v] = uvOf(x, y, z);
      B.v(x, y, z, n[0], n[1], n[2], u / m, v / m, tint);
    }
    // wind so the face looks along n
    const cr = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], flip = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0;
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
      const p = base + j * (na + 1) + i, q = p + na + 1;
      if (flip) B.I.push(p, q, p + 1, p + 1, q, q + 1); else B.I.push(p, p + 1, q, p + 1, q + 1, q);
    }
  }
  // floor rectangle at height y (default 0); skip: rectangles [x0, z0, x1, z1] left out (filled by other floors)
  floor(x0, z0, x1, z1, mat = 'concrete', o = {}) {
    const y = o.y ?? 0;
    const xs = this._cuts(x0, x1, (o.skip ?? []).flatMap(r => [r[0], r[2]])), zs = this._cuts(z0, z1, (o.skip ?? []).flatMap(r => [r[1], r[3]]));
    for (let j = 0; j + 1 < zs.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
      if ((o.skip ?? []).some(r => cx > Math.min(r[0], r[2]) && cx < Math.max(r[0], r[2]) && cz > Math.min(r[1], r[3]) && cz < Math.max(r[1], r[3]))) continue;
      this.rect(mat, [xs[i], y, zs[j]], [xs[i + 1] - xs[i], 0, 0], [0, 0, zs[j + 1] - zs[j]], [0, 1, 0], (x, yy, z) => [x, -z], o);
    }
  }
  _cuts(a, b, extra) { const lo = Math.min(a, b), hi = Math.max(a, b); return [...new Set([lo, hi, ...extra.filter(v => v > lo && v < hi)])].sort((p, q) => p - q); }
  ceiling(x0, z0, x1, z1, mat = 'subfloor', o = {}) {
    const y = o.y ?? this.ceil, lo = [Math.min(x0, x1), Math.min(z0, z1)], hi = [Math.max(x0, x1), Math.max(z0, z1)];
    this.rect(mat, [lo[0], y, lo[1]], [hi[0] - lo[0], 0, 0], [0, 0, hi[1] - lo[1]], [0, -1, 0], (x, yy, z) => [x, z], { step: 0.5, ...o });
  }
  // A box with every face drawn (textured in world space). Solid unless o.collide === false.
  box(x0, y0, z0, x1, y1, z1, mat = 'concrete', o = {}) {
    [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)]; [y0, y1] = [Math.min(y0, y1), Math.max(y0, y1)]; [z0, z1] = [Math.min(z0, z1), Math.max(z0, z1)];
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, sk = o.faces ?? 'xXyYzZ', st = { step: o.step ?? Math.max(0.3, this.step), tint: o.tint };
    if (sk.includes('X')) this.rect(mat, [x1, y0, z0], [0, 0, dz], [0, dy, 0], [1, 0, 0], (x, y, z) => [-z, y], st);
    if (sk.includes('x')) this.rect(mat, [x0, y0, z0], [0, 0, dz], [0, dy, 0], [-1, 0, 0], (x, y, z) => [z, y], st);
    if (sk.includes('Y')) this.rect(mat, [x0, y1, z0], [dx, 0, 0], [0, 0, dz], [0, 1, 0], (x, y, z) => o.grain === 'z' ? [z, x] : [x, -z], st);
    if (sk.includes('y')) this.rect(mat, [x0, y0, z0], [dx, 0, 0], [0, 0, dz], [0, -1, 0], (x, y, z) => o.grain === 'z' ? [z, x] : [x, z], st);
    if (sk.includes('Z')) this.rect(mat, [x0, y0, z1], [dx, 0, 0], [0, dy, 0], [0, 0, 1], (x, y, z) => o.grain === 'z' ? [y, x] : [x, y], st);
    if (sk.includes('z')) this.rect(mat, [x0, y0, z0], [dx, 0, 0], [0, dy, 0], [0, 0, -1], (x, y, z) => o.grain === 'z' ? [y, -x] : [-x, y], st);
    if (o.collide !== false || o.shadow) this.solid(x0, y0, z0, x1, y1, z1, { collide: o.collide !== false, shadow: o.shadow !== false });
  }
  // A straight wall from (x0, z0) to (x1, z1) (along x or z), thickness t (centred on the line).
  // doors: [{ at (distance from the start to the middle), w, h, trim }], windows: [{ at, w, y0, y1, glow, light }]
  // mat for side A (+z or +x side), matB for the other; base: baseboards ('A', 'B' or 'AB')
  wall(x0, z0, x1, z1, h = this.ceil, mat = 'block', o = {}) {
    const alongX = Math.abs(z1 - z0) < 1e-6, t = o.t ?? 0.2, c = alongX ? z0 : x0, s0 = alongX ? Math.min(x0, x1) : Math.min(z0, z1), s1 = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
    const start = alongX ? x0 : z0, dir = (alongX ? x1 - x0 : z1 - z0) >= 0 ? 1 : -1;
    const ops = [...(o.doors ?? []).map(d => ({ ...d, door: true })), ...(o.windows ?? []).map(d => ({ ...d, win: true }))].map(d => { const m = start + dir * d.at, w = d.w ?? (d.door ? 0.9 : 0.8); return { ...d, a: m - w / 2, b: m + w / 2 }; }).sort((p, q) => p.a - q.a);
    const P = (s, y, cc) => alongX ? [s, y, cc] : [cc, y, s];
    const matA = mat, matB = o.matB ?? mat, ca = c + t / 2, cb = c - t / 2;
    const uvA = alongX ? (x, y, z) => [x, y] : (x, y, z) => [-z, y], uvB = alongX ? (x, y, z) => [-x, y] : (x, y, z) => [z, y];
    const nA = alongX ? [0, 0, 1] : [1, 0, 0], nB = alongX ? [0, 0, -1] : [-1, 0, 0];
    const piece = (sa, sb, ya, yb, cutA, cutB) => {
      if (sb - sa < 1e-4 || yb - ya < 1e-4) return;
      const ds = sb - sa, dy = yb - ya, S = alongX ? [ds, 0, 0] : [0, 0, ds], Y = [0, dy, 0];
      if (!o.noA) this.rect(matA, P(sa, ya, ca), S, Y, nA, uvA);
      if (!o.noB) this.rect(matB, P(sa, ya, cb), S, Y, nB, uvB);
      const T = alongX ? [0, 0, -t] : [-t, 0, 0];
      const capU = alongX ? (x, y, z) => [x, z] : (x, y, z) => [z, x];
      if (yb < this.ceil - 1e-3) this.rect(matA, P(sa, yb, ca), S, T, [0, 1, 0], capU, { step: 0.4 });
      if (ya > 1e-3) this.rect(matA, P(sa, ya, ca), S, T, [0, -1, 0], capU, { step: 0.4 });
      const sideU = (x, y, z) => [alongX ? z : x, y];
      if (cutA || o.ends) this.rect(matA, P(sa, ya, ca), T, Y, alongX ? [-1, 0, 0] : [0, 0, -1], sideU, { step: 0.4 });
      if (cutB || o.ends) this.rect(matA, P(sb, ya, ca), T, Y, alongX ? [1, 0, 0] : [0, 0, 1], sideU, { step: 0.4 });
      const lo = P(sa, ya, cb), hi = P(sb, yb, ca); this.solid(lo[0], lo[1], lo[2], hi[0], hi[1], hi[2]);
    };
    let s = s0, prevCut = false;
    for (const d of ops) if (d.door) (this.doorways ??= []).push({ alongX, c, a: d.a, b: d.b, h: d.h ?? 2.05, t, trim: d.trim !== false, leaf: d.leaf });   // (doors.js hangs a real door in it)
    for (const d of ops) {
      piece(s, d.a, 0, h, prevCut, true);
      if (d.door) { piece(d.a, d.b, d.h ?? 2.05, h, false, false); if (d.trim !== false) this._casing(d, alongX, c, t, d.h ?? 2.05, o.trimTint ?? 0xd8c8a8); }
      else { piece(d.a, d.b, 0, d.y0 ?? 1.7, false, false); piece(d.a, d.b, d.y1 ?? 2.2, h, false, false); this._window(d, alongX, c, t, o); }
      s = d.b; prevCut = true;
    }
    piece(s, s1, 0, h, prevCut, false);
    if (o.base) for (const side of o.base) { const cc = side === 'A' ? ca + 0.008 : cb - 0.008; let s2 = s0; for (const d of [...ops.filter(q => q.door), { a: s1, b: s1 }]) { if (d.a - s2 > 0.05) { const m = (s2 + d.a) / 2, L = d.a - s2; this.det.box('wood2', o.baseTint ?? 0xffffff, alongX ? L : 0.016, 0.09, alongX ? 0.016 : L, { x: alongX ? m : cc, y: 0.045, z: alongX ? cc : m, b: 0.003 }); } s2 = d.b; } }
  }
  _casing(d, alongX, c, t, h, tint) {
    for (const side of [1, -1]) {
      const cc = c + side * (t / 2 + 0.008), at = (s, y, w, hh) => this.det.box('wood', tint, alongX ? w : 0.018, hh, alongX ? 0.018 : w, { x: alongX ? s : cc, y, z: alongX ? cc : s, b: 0.004 });
      at(d.a - 0.035, h / 2, 0.07, h); at(d.b + 0.035, h / 2, 0.07, h); at((d.a + d.b) / 2, h + 0.035, d.b - d.a + 0.14, 0.07);
    }
  }
  _window(d, alongX, c, t, o) {
    const y0 = d.y0 ?? 1.7, y1 = d.y1 ?? 2.2, m = (d.a + d.b) / 2, w = d.b - d.a, glow = d.glow ?? 0x7a90b8;
    const pane = (cc, gl) => this.det.box('l_window', glow, alongX ? w - 0.04 : 0.01, y1 - y0 - 0.04, alongX ? 0.01 : w - 0.04, { x: alongX ? m : cc, y: (y0 + y1) / 2, z: alongX ? cc : m, b: 0, glow: gl });
    pane(c, d.bright ?? 1.4);
    // frame
    for (const [s, ww, yy, hh] of [[d.a + 0.02, 0.04, (y0 + y1) / 2, y1 - y0], [d.b - 0.02, 0.04, (y0 + y1) / 2, y1 - y0], [m, w, y0 + 0.02, 0.04], [m, w, y1 - 0.02, 0.04], [m, 0.03, (y0 + y1) / 2, y1 - y0]])
      this.det.box('paint', 0xd8d4c8, alongX ? ww : t * 0.6, hh, alongX ? t * 0.6 : ww, { x: alongX ? s : c, y: yy, z: alongX ? c : s, b: 0.004 });
    if (d.light !== 0) { const side = d.side ?? 1, p = alongX ? [m, (y0 + y1) / 2 - 0.1, c + side * 0.45] : [c + side * 0.45, (y0 + y1) / 2 - 0.1, m]; this.lamp(p[0], p[1], p[2], glow, d.light ?? 0.5, d.radius ?? 5); }
  }
  // A real door (doors.js): hinge (x, y, z), w, h; base = its shut angle (or open = the angle it's
  // drawn swung to, and the walls round it say which way is shut); side +1/-1 = which way it swings;
  // style (panel, grand, flush, plank, steel, glass, stall, gate), tint
  door(o) { (this.doors ??= []).push(o); return o; }
  // a room's four walls (shared walls between rooms: draw them once with wall())
  room(x0, z0, x1, z1, o = {}) {
    const h = o.h ?? this.ceil, m = o.mat ?? 'block', d = o.doors ?? {};
    if (!o.skip?.includes('n')) this.wall(x0, z0, x1, z0, h, m, { doors: d.n, windows: o.windows?.n, matB: o.outMat ?? m });
    if (!o.skip?.includes('s')) this.wall(x0, z1, x1, z1, h, m, { doors: d.s, windows: o.windows?.s, matB: o.outMat ?? m });
    if (!o.skip?.includes('w')) this.wall(x0, z0, x0, z1, h, m, { doors: d.w, windows: o.windows?.w, matB: o.outMat ?? m });
    if (!o.skip?.includes('e')) this.wall(x1, z0, x1, z1, h, m, { doors: d.e, windows: o.windows?.e, matB: o.outMat ?? m });
    if (o.floor) this.floor(x0, z0, x1, z1, o.floor);
  }
  // overhead joists running along x or z between two edges, bottoms at ceil - depth
  joists(x0, z0, x1, z1, o = {}) {
    const along = o.along ?? 'x', sp = o.spacing ?? 0.41, dep = o.depth ?? 0.235, w = o.w ?? 0.045, top = this.ceil, bot = top - dep;
    const [a0, a1] = along === 'x' ? [Math.min(x0, x1), Math.max(x0, x1)] : [Math.min(z0, z1), Math.max(z0, z1)], [c0, c1] = along === 'x' ? [Math.min(z0, z1), Math.max(z0, z1)] : [Math.min(x0, x1), Math.max(x0, x1)];
    for (let c = c0 + sp / 2; c < c1; c += sp) {
      // leave gaps where o.skip rectangles [x0, z0, x1, z1] are (a stairwell)
      let runs = [[a0, a1]];
      for (const r of o.skip ?? []) { const [rc0, rc1, ra0, ra1] = along === 'x' ? [r[1], r[3], r[0], r[2]] : [r[0], r[2], r[1], r[3]]; if (c < Math.min(rc0, rc1) || c > Math.max(rc0, rc1)) continue; runs = runs.flatMap(([p, q]) => [[p, Math.min(q, Math.min(ra0, ra1))], [Math.max(p, Math.max(ra0, ra1)), q]]).filter(([p, q]) => q - p > 0.05); }
      for (const [p, q] of runs) {
        if (along === 'x') this.box(p, bot, c - w / 2, q, top, c + w / 2, 'joist', { collide: false, faces: 'yzZ', step: 0.8, grain: 'x' });
        else this.box(c - w / 2, bot, p, c + w / 2, top, q, 'joist', { collide: false, faces: 'yxX', step: 0.8, grain: 'z' });
      }
    }
  }
  // a rectangular duct between two corners
  duct(x0, y0, z0, x1, y1, z1, o = {}) { this.box(x0, y0, z0, x1, y1, z1, 'galv', { collide: o.collide ?? false, shadow: true, step: 0.5 }); }
  // pipe through points [[x, y, z], ...], radius r, skin + tint (copper, galv, black iron, pvc)
  pipe(pts, r = 0.016, kind = 'copper') {
    const look = { copper: ['steel', 0xc87a48], galv: ['galv', 0xd0d4d8], iron: ['iron', 0x6a6a6a], pvc: ['plastic', 0xf0f0ea], black: ['plastic', 0x2a2a2a], red: ['paint', 0xa81e1a] }[kind] ?? ['steel', 0xc0c4c8];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = new V3(...pts[i]), b = new V3(...pts[i + 1]), d = b.clone().sub(a), L = d.length(); if (L < 1e-4) continue;
      for (const run of latheRuns([[r, 0], [r, L]], kind === 'pvc' || r > 0.04 ? 12 : 8, { skin: look[0], tint: look[1], wear: false })) {
        const g = run.geo; _q.setFromUnitVectors(_up, d.clone().normalize()); g.applyMatrix4(_m4.compose(a, _q, _one)); this.det.add(g, look[0], look[1]);
      }
      if (i > 0) this.det.sphere(look[0], look[1], r * 1.25, { x: a.x, y: a.y, z: a.z, ws: r > 0.04 ? 8 : 6, hs: r > 0.04 ? 6 : 4 });
    }
  }
  // a hanging cable that sags between points
  wire(pts, r = 0.004, tint = 0x1a1a1a) {
    const sag = []; for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]]; for (let k = 0; k < 6; k++) { const t = k / 6; sag.push([mix(a[0], b[0], t), mix(a[1], b[1], t) - Math.sin(t * PI) * 0.06, mix(a[2], b[2], t)]); } }
    sag.push(pts[pts.length - 1]);
    this.det.tube('rubber', tint, sag, r, { seg: 4, n: sag.length * 2 });
  }
  // A light for the bake: colour, power (about 1 = a 40 W bulb at a metre), radius it reaches
  lamp(x, y, z, col = 0xffd8a0, power = 2, radius = 7) { _c.setHex(col); this.lamps.push({ x, y, z, r: _c.r, g: _c.g, b: _c.b, p: power, R: radius }); return this; }
  // A bare bulb in a porcelain socket on the ceiling (pull chain, optional cord drop)
  bulb(x, z, o = {}) {
    const y = o.y ?? this.ceil - (o.drop ?? 0.16), col = o.col ?? 0xffcf8a, on = o.on !== false, top = o.top ?? this.ceil;
    this.det.lathe('plastic', 0xe8e0cc, [[0, 0], [0.04, 0], [0.045, 0.02], [0.028, 0.06], [0, 0.07]], { seg: 9, x, y: top - 0.07 - (o.mount ?? 0), z });
    if (top - 0.07 - y > 0.06) this.det.rod('rubber', 0x1a1a1a, 0.004, top - 0.07 - y - 0.03, { rz: PI / 2, x, y: (top - 0.07 + y + 0.03) / 2, z });
    this.det.lathe('plain', on ? 0xfff4d8 : 0xb8b4a8, [[0, -0.07], [0.024, -0.062], [0.032, -0.035], [0.016, 0.0], [0.014, 0.02, 'steel', 0xc8c0a0], [0.014, 0.04], [0, 0.04]], { seg: 9, x, y: y - 0.02, z, glow: on ? 3.5 : 0 });
    this.det.tube('steel', 0xb8b0a0, [[x + 0.02, y + 0.03, z], [x + 0.03, y - 0.15, z + 0.01], [x + 0.025, y - 0.35, z]], 0.0015, { seg: 3, n: 6 });
    if (on) { this.lamp(x, y - 0.06, z, col, (o.power ?? 2.2) * 1.25, o.radius ?? 8); this.halo(x, y - 0.06, z, col, o.halo ?? 0.55); }
  }
  // a hanging double-tube shop light (cool white), lengthways along x or z
  shoplight(x, z, o = {}) {
    const L = o.len ?? 1.22, ax = o.along ?? 'x', y = o.y ?? this.ceil - 0.3, col = o.col ?? 0xe8f0ff, on = o.on !== false;
    const dims = ax === 'x' ? [L, 0.05, 0.16] : [0.16, 0.05, L];
    this.det.box('paint', 0xe8e8e2, ...dims, { x, y: y + 0.03, z, b: 0.008 });
    for (const s of [-1, 1]) { const off = s * 0.04; this.det.rod('plain', on ? 0xf4f8ff : 0xa8acb0, 0.013, L - 0.06, { x: ax === 'x' ? x : x + off, y, z: ax === 'x' ? z + off : z, ry: ax === 'x' ? 0 : PI / 2, glow: on ? (o.flicker ? 1.4 : 3) : 0 }); }
    for (const s of [-1, 1]) this.det.tube('steel', 0x8a8a8a, [[ax === 'x' ? x + s * L * 0.4 : x, y + 0.05, ax === 'x' ? z : z + s * L * 0.4], [ax === 'x' ? x + s * L * 0.4 : x, (o.top ?? this.ceil) - 0.24, ax === 'x' ? z : z + s * L * 0.4]], 0.003, { seg: 3, n: 2 });
    if (on) for (const s of [-0.3, 0.3]) { const lx = ax === 'x' ? x + s * L : x, lz = ax === 'x' ? z : z + s * L; this.lamp(lx, y - 0.05, lz, col, (o.power ?? 3) / 2, o.radius ?? 8); }
    if (on) this.halo(x, y - 0.03, z, col, 0.5, ax === 'x' ? [L * 1.2, 0.5] : [0.5, L * 1.2]);
  }
  // soft glow around a light (three crossed additive cards)
  halo(x, y, z, col, size = 0.5, stretch = null) {
    _c.setHex(col); const tint = [_c.r * 0.8, _c.g * 0.8, _c.b * 0.8], B = this.halos, sx = stretch ? stretch[0] / 2 : size, sz = stretch ? stretch[1] / 2 : size;
    for (const [a, b] of [[[sx, 0, 0], [0, size, 0]], [[0, 0, sz], [0, size, 0]], [[sx, 0, 0], [0, 0, sz]]]) {
      const base = B.n;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const fu = u * 2 - 1, fv = v * 2 - 1; B.v(x + a[0] * fu + b[0] * fv, y + a[1] * fu + b[1] * fv, z + a[2] * fu + b[2] * fv, 0, 1, 0, u, v, tint); }
      B.I.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  // a stain or mark: kind from DECALS, centre (x, y, z), face 'floor' | 'ceil' | '+x' | '-x' | '+z' | '-z' (the way it faces), size w x h, turned rot
  decal(kind, x, y, z, face = 'floor', w = 0.6, h = w, rot = 0, alpha = 1) {
    const i = DECALS.indexOf(kind); if (i < 0) throw new Error('no decal ' + kind);
    const B = this.bucket('decal'), u0 = (i % 4) / 4, v0 = 1 - ((i >> 2) + 1) / 4, e = 0.004;
    const F = { floor: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], ceil: [[1, 0, 0], [0, 0, 1], [0, -1, 0]], '+x': [[0, 0, -1], [0, 1, 0], [1, 0, 0]], '-x': [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], '+z': [[1, 0, 0], [0, 1, 0], [0, 0, 1]], '-z': [[-1, 0, 0], [0, 1, 0], [0, 0, -1]] }[face];
    const [A, Bv, N] = F, c = Math.cos(rot), s = Math.sin(rot), ax = A.map((q, k) => q * c + Bv[k] * s), bx = A.map((q, k) => -q * s + Bv[k] * c);
    const nu = Math.max(1, Math.round(w / 0.35)), nv = Math.max(1, Math.round(h / 0.35)), base = B.n;
    for (let j = 0; j <= nv; j++) for (let k = 0; k <= nu; k++) { const fu = k / nu - 0.5, fv = j / nv - 0.5; B.v(x + N[0] * e + ax[0] * fu * w + bx[0] * fv * h, y + N[1] * e + ax[1] * fu * w + bx[1] * fv * h, z + N[2] * e + ax[2] * fu * w + bx[2] * fv * h, N[0], N[1], N[2], u0 + (0.01 + (k / nu) * 0.98) / 4, v0 + (0.01 + (j / nv) * 0.98) / 4, alpha); }
    for (let j = 0; j < nv; j++) for (let k = 0; k < nu; k++) { const p = base + j * (nu + 1) + k, q = p + nu + 1; B.I.push(p, p + 1, q, p + 1, q + 1, q); }
  }

  // --------------------------------------------------------------- props
  // Put a prop with its bottom at y. Static kinds join the room (with their collision boxes);
  // loose kinds become items. Returns the item, or for furniture { kind, levels, front } where
  // levels are world rectangles to stock: [{ y, x0, x1, z0, z1, clear, rot }].
  place(kind, x, y = 0, z = 0, rotY = 0, o = {}) {
    const info = PROP_KINDS[kind]; if (!info) throw new Error('no prop kind ' + kind);
    const P = propParts(kind), h = P.half;
    // back: (x, z) is the middle of its back (local -z), so it can stand against a wall
    if (o.back) { x += Math.sin(rotY) * h.z; z += Math.cos(rotY) * h.z; }
    if (info.loose && !o.fixed) {
      const it = { kind, pos: new V3(x, y + h.y, z), quat: new THREE.Quaternion().setFromAxisAngle(_up, rotY), half: h.clone(), mass: info.mass, hit: info.hit, kit: this, mesh: null, index: -1 };
      this.items.push(it); this._take(x, z, h, rotY, y, y + h.y * 2, it);
      return it;
    }
    // static: bake it into the room
    const g = P.parts[0].geo, c = Math.cos(rotY), s = Math.sin(rotY), Pp = g.attributes.position, Nn = g.attributes.normal, Uu = g.attributes.uv, Cc = g.attributes.color, Gg = g.attributes.glow, cy = y + h.y;
    const tri = [];
    for (let i = 0; i < Pp.count; i++) {
      const px = Pp.getX(i), pz = Pp.getZ(i), nx = Nn.getX(i), nz = Nn.getZ(i);
      tri.push([x + px * c + pz * s, cy + Pp.getY(i), z - px * s + pz * c, nx * c + nz * s, Nn.getY(i), -nx * s + nz * c, Uu.getX(i), Uu.getY(i), Cc.getX(i), Cc.getY(i), Cc.getZ(i), Gg ? Gg.getX(i) : 0]);
    }
    const n0 = this.bucket('props').I.length; this._staticTris(tri, o.tint); (this.staticTris ??= {})[kind] = (this.staticTris[kind] ?? 0) + (this.bucket('props').I.length - n0) / 3;
    const rot = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    if (P.cols && o.collide !== false) for (const [x0, y0, z0, x1, y1, z1] of P.cols) { const a = rot(x0, z0), b = rot(x1, z1); this.solid(a[0], y + y0, a[1], b[0], y + y1, b[1]); }
    if (P.light && o.light !== false) { const [lx, ly, lz, hex, pw, R] = P.light, a = rot(lx, lz); this.lamp(a[0], y + ly, a[1], hex, pw, R); }
    if (!P.cols || !P.cols.length) this._take(x, z, h, rotY, y, y + h.y * 2, null);   // (solid ones already block with their boxes)
    // how much room above each level: up to the next level over it (less its board), or the ceiling
    const levels = (P.levels ?? []).map((l, i, all) => { const a = rot(l.x0, l.z0), b = rot(l.x1, l.z1), above = all.filter(q => q.y > l.y + 0.01).map(q => q.y); return { y: y + l.y, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]), clear: (above.length ? Math.min(...above) - 0.06 : this.ceil - 0.25 - y) - l.y, rot: rotY }; });
    return { kind, levels, x, y, z, rot: rotY };
  }
  _staticTris(tri, tint) {
    // split long triangles so the baked light has somewhere to change
    const B = this.bucket('props'), out = [], lim2 = 1.3 * 1.3;
    const split = (a, b, c, depth) => {
      const d = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2, ab = d(a, b), bc = d(b, c), ca = d(c, a), m = Math.max(ab, bc, ca);
      if (m < lim2 || depth > 5) { out.push(a, b, c); return; }
      const mid = (p, q) => p.map((v, k) => k >= 3 && k <= 5 ? (v + q[k]) / 2 : (v + q[k]) / 2);
      if (m === ab) { const e = mid(a, b); split(a, e, c, depth + 1); split(e, b, c, depth + 1); }
      else if (m === bc) { const e = mid(b, c); split(a, b, e, depth + 1); split(a, e, c, depth + 1); }
      else { const e = mid(c, a); split(a, b, e, depth + 1); split(e, b, c, depth + 1); }
    };
    for (let i = 0; i < tri.length; i += 3) split(tri[i], tri[i + 1], tri[i + 2], 0);
    // share identical corners, so each is lit once
    const seen = this._seen ??= new Map(), k = tint ?? 1, q = (v, f) => Math.round(v * f);
    for (const v of out) {
      const key = q(v[0], 2e3) + ',' + q(v[1], 2e3) + ',' + q(v[2], 2e3) + ',' + q(v[3], 20) + ',' + q(v[4], 20) + ',' + q(v[5], 20) + ',' + q(v[6], 4e3) + ',' + q(v[7], 4e3) + ',' + q(v[8] * k, 100) + ',' + q(v[11], 10);
      let i = seen.get(key);
      if (i === undefined) { i = B.v(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], [v[8] * k, v[9] * k, v[10] * k], v[11]); seen.set(key, i); }
      B.I.push(i);
    }
  }
  _take(x, z, h, rotY, y0, y1, it) {
    const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY)), hx = h.x * c + h.z * s, hz = h.x * s + h.z * c;
    this.taken.push({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y0, y1, it });
  }
  // is this footprint free of solids and other things (between heights y0 and y1)?
  free(x, z, hx, hz, y0, y1, pad = 0.02) {
    for (const t of this.taken) if (x + hx + pad > t.x0 && x - hx - pad < t.x1 && z + hz + pad > t.z0 && z - hz - pad < t.z1 && y1 > t.y0 + 0.005 && y0 < t.y1 - 0.005) return false;
    for (const b of this.boxes) if (x + hx + pad > b.min.x && x - hx - pad < b.max.x && z + hz + pad > b.min.z && z - hz - pad < b.max.z && y1 > b.min.y + 0.005 && y0 < b.max.y - 0.005) return false;
    return Math.abs(x) + hx < this.half - 0.02 && Math.abs(z) + hz < this.half - 0.02 && y1 < this.ceil;
  }
  // keep a spot clear (for dummies, the player, survival spawns)
  reserve(x, z, r = 0.45) { this.taken.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, y0: 0, y1: 3, it: null }); }
  // the highest solid top under a point (0 = the floor)
  top(x, z, below = 9) { let y = 0; for (const b of this.boxes) if (x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.max.y <= below && b.max.y > y) y = b.max.y; return y; }
  // Stock furniture levels with clutter. kinds: list (repeat a kind to make it likelier) or
  // { kind: weight }. density 0..1 = how full. stack: kinds that pile up (books, boxes).
  fillShelf(info, kinds, density = 0.75, o = {}) {
    const list = Array.isArray(kinds) ? kinds : Object.entries(kinds).flatMap(([k, n]) => Array(n).fill(k)), placed = [];
    const levels = o.levels ? o.levels.map(i => info.levels[i]).filter(Boolean) : info.levels;
    for (const L of levels) {
      const alongX = (L.x1 - L.x0) >= (L.z1 - L.z0), len = alongX ? L.x1 - L.x0 : L.z1 - L.z0, dep = alongX ? L.z1 - L.z0 : L.x1 - L.x0;
      // which way is the front (labels face it): local +z of the furniture
      const front = L.rot ?? 0;
      let cur = 0.02 + this.r() * 0.05;
      while (cur < len - 0.05) {
        let kind = null, h = null;
        for (let tries = 0; tries < 6 && !kind; tries++) {
          const k = this.pick(list), P = propParts(k), hh = P.half, ry = front + (this.r() - 0.5) * 0.3;
          const c = Math.abs(Math.cos(ry - (alongX ? 0 : PI / 2))), s = Math.abs(Math.sin(ry - (alongX ? 0 : PI / 2)));
          const w = hh.x * c + hh.z * s, d = hh.x * s + hh.z * c;
          if (d * 2 > dep + 0.04 || hh.y * 2 > (L.clear ?? 9) - 0.02 || cur + w * 2 > len) continue;
          kind = k; h = { w, d, hy: hh.y, ry };
        }
        if (!kind) { cur += 0.08; continue; }
        if (this.r() > density) { cur += h.w * 2 + 0.03; continue; }
        const along = (alongX ? L.x0 : L.z0) + cur + h.w, back = this.r() * Math.max(0, dep - h.d * 2) * 0.5, side = (alongX ? L.z0 : L.x0) + h.d + back + (o.front ? Math.max(0, dep - h.d * 2) * 0.5 : 0);
        const x = alongX ? along : side, z = alongX ? side : along;
        if (this.free(x, z, alongX ? h.w : h.d, alongX ? h.d : h.w, L.y, L.y + h.hy * 2, 0.005)) {
          placed.push(this.place(kind, x, L.y, z, h.ry));
          // a pile: more of the same on top
          if ((o.stack ?? STACKS).includes(kind)) { let yy = L.y + h.hy * 2; while (this.r() < 0.55 && yy + h.hy * 2 < L.y + (L.clear ?? 9) - 0.02) { placed.push(this.place(kind, x + (this.r() - 0.5) * 0.02, yy, z + (this.r() - 0.5) * 0.02, h.ry + (this.r() - 0.5) * 0.15)); yy += h.hy * 2; } }
        }
        cur += h.w * 2 + 0.008 + this.r() * 0.05;
      }
    }
    return placed;
  }
  // scatter loose things on the floor (or a surface at height y) inside a rectangle
  scatter(x0, z0, x1, z1, kinds, count, o = {}) {
    const list = Array.isArray(kinds) ? kinds : Object.entries(kinds).flatMap(([k, n]) => Array(n).fill(k)), placed = [];
    for (let i = 0, tries = 0; i < count && tries < count * 25; tries++) {
      const k = this.pick(list), P = propParts(k), hh = P.half, ry = o.rot ?? this.r() * TAU, c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
      const hx = hh.x * c + hh.z * s, hz = hh.x * s + hh.z * c, x = mix(Math.min(x0, x1) + hx, Math.max(x0, x1) - hx, this.r()), z = mix(Math.min(z0, z1) + hz, Math.max(z0, z1) - hz, this.r());
      const y = o.y ?? 0;
      if (!this.free(x, z, hx, hz, y, y + hh.y * 2, o.pad ?? 0.03)) continue;
      placed.push(this.place(k, x, y, z, ry)); i++;
    }
    return placed;
  }
  // a stack of the same thing (boxes in a corner)
  pile(kind, x, z, n, rotY = 0) { const P = propParts(kind); let y = this.top(x, z); const out = []; for (let i = 0; i < n; i++) { out.push(this.place(kind, x + (this.r() - 0.5) * 0.04, y, z + (this.r() - 0.5) * 0.04, rotY + (this.r() - 0.5) * 0.2)); y += P.half.y * 2; } return out; }

  // --------------------------------------------------------------- the bake
  _grid() {
    const G = { cell: 1, o: -this.half - 2, n: Math.ceil((this.half * 2 + 4) / 1), cells: null, stamp: new Int32Array(this.occ.length), tick: 1 };
    G.cells = Array.from({ length: G.n * G.n }, () => []);
    this.occ.forEach((b, i) => { const i0 = clamp(Math.floor((b.min.x - G.o) / G.cell), 0, G.n - 1), i1 = clamp(Math.floor((b.max.x - G.o) / G.cell), 0, G.n - 1), j0 = clamp(Math.floor((b.min.z - G.o) / G.cell), 0, G.n - 1), j1 = clamp(Math.floor((b.max.z - G.o) / G.cell), 0, G.n - 1); for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) G.cells[j * G.n + k].push(i); });
    return G;
  }
  _near(G, x0, z0, x1, z1, out) {
    out.length = 0; G.tick++;
    const i0 = clamp(Math.floor((Math.min(x0, x1) - G.o) / G.cell), 0, G.n - 1), i1 = clamp(Math.floor((Math.max(x0, x1) - G.o) / G.cell), 0, G.n - 1), j0 = clamp(Math.floor((Math.min(z0, z1) - G.o) / G.cell), 0, G.n - 1), j1 = clamp(Math.floor((Math.max(z0, z1) - G.o) / G.cell), 0, G.n - 1);
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) for (const i of G.cells[j * G.n + k]) if (G.stamp[i] !== G.tick) { G.stamp[i] = G.tick; out.push(this.occ[i]); }
    return out;
  }
  // is the straight line between two points blocked by a solid? (walks the grid cells it crosses)
  _blocked(ox, oy, oz, tx, ty, tz) {
    const G = this._G, dx = tx - ox, dy = ty - oy, dz = tz - oz, L = Math.hypot(dx, dy, dz); if (L < 1e-4) return false;
    const ux = dx / L, uy = dy / L, uz = dz / L, lim = L - 0.03, cs = G.cell;
    let ix = Math.floor((ox - G.o) / cs), iz = Math.floor((oz - G.o) / cs);
    const ex = Math.floor((tx - G.o) / cs), ez = Math.floor((tz - G.o) / cs), sx = ux > 0 ? 1 : -1, sz = uz > 0 ? 1 : -1;
    const hx = Math.hypot(ux, uz) > 1e-6 ? 1 : 0;
    let tmx = Math.abs(ux) > 1e-9 ? ((G.o + (ix + (sx > 0 ? 1 : 0)) * cs) - ox) / ux : Infinity, tmz = Math.abs(uz) > 1e-9 ? ((G.o + (iz + (sz > 0 ? 1 : 0)) * cs) - oz) / uz : Infinity;
    const tdx = Math.abs(ux) > 1e-9 ? cs / Math.abs(ux) : Infinity, tdz = Math.abs(uz) > 1e-9 ? cs / Math.abs(uz) : Infinity;
    G.tick++;
    for (let guard = 0; guard < 200; guard++) {
      if (ix >= 0 && iz >= 0 && ix < G.n && iz < G.n) for (const i of G.cells[iz * G.n + ix]) { if (G.stamp[i] === G.tick) continue; G.stamp[i] = G.tick; if (rayBox(ox, oy, oz, ux, uy, uz, lim, this.occ[i]) < lim) return true; }
      if ((ix === ex && iz === ez) || !hx) break;
      if (tmx < tmz) { if (tmx > lim) break; ix += sx; tmx += tdx; } else { if (tmz > lim) break; iz += sz; tmz += tdz; }
    }
    return false;
  }
  _prepLamps() {
    for (const L of this.lamps) { L.occ = this.occ.filter(b => { const dx = Math.max(b.min.x - L.x, 0, L.x - b.max.x), dy = Math.max(b.min.y - L.y, 0, L.y - b.max.y), dz = Math.max(b.min.z - L.z, 0, L.z - b.max.z); return dx * dx + dy * dy + dz * dz < L.R * L.R; }); }
  }
  // light reaching a point from the lamps: out = [r, g, b]; n = surface normal or null (all round)
  _direct(px, py, pz, nx, ny, nz, out, ao = 1) {
    out[0] = out[1] = out[2] = 0;
    const ox = px + nx * 0.025, oy = py + ny * 0.025, oz = pz + nz * 0.025;
    for (const L of this.lamps) {
      const dx = L.x - px, dy = L.y - py, dz = L.z - pz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > L.R * L.R) continue;
      const d = Math.sqrt(d2) || 1e-4, lx = dx / d, ly = dy / d, lz = dz / d, ndl = nx || ny || nz ? (nx * lx + ny * ly + nz * lz) : 0.75;
      if (ndl < -0.15) continue;
      const fall = 1 - d2 / (L.R * L.R), att = L.p / (1 + d2 * 1.1) * fall * fall;
      if (att < 0.002) continue;
      let vis = 0;
      // shadow: a ray to the lamp, and up close a second one off to the side for a softer edge
      if (d2 > 12) vis = this._blocked(ox, oy, oz, L.x, L.y, L.z) ? 0 : 1;
      else for (let s = 0; s < 2; s++) if (!this._blocked(ox, oy, oz, L.x + (s ? 0.12 * -lz : 0), L.y + (s ? 0.05 : 0), L.z + (s ? 0.12 * lx : 0))) vis += 0.5;
      const lit = att * (Math.max(0, (ndl + 0.15) / 1.15) * vis * 0.88 + 0.12 * vis) * (0.45 + 0.55 * ao);
      out[0] += L.r * lit; out[1] += L.g * lit; out[2] += L.b * lit;
    }
    return out;
  }
  _ao(G, px, py, pz, nx, ny, nz, near) {
    const R = 0.55, ox = px + nx * 0.015, oy = py + ny * 0.015, oz = pz + nz * 0.015;
    this._near(G, ox - R, oz - R, ox + R, oz + R, near);
    // tangent frame
    let tx = Math.abs(ny) < 0.9 ? -nz : 1, ty = Math.abs(ny) < 0.9 ? 0 : 0, tz = Math.abs(ny) < 0.9 ? nx : 0; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx, rot = (px * 12.9898 + pz * 78.233 + py * 37.719) % TAU;
    let occ = 0;
    for (let k = 0; k < 6; k++) {
      const a = rot + k * 2.399, rr = Math.sqrt((k + 0.5) / 6), h = Math.sqrt(1 - rr * rr), ca = Math.cos(a) * rr, sa = Math.sin(a) * rr;
      const dx = tx * ca + bx * sa + nx * h, dy = ty * ca + by * sa + ny * h, dz = tz * ca + bz * sa + nz * h;
      let t = R;
      if (dy < -1e-4) t = Math.min(t, -oy / dy); if (dy > 1e-4) t = Math.min(t, (this.ceil - oy) / dy);
      for (let q = 0; q < 2; q++) { const lim = this.half; const ax = q ? dz : dx, o = q ? oz : ox; if (ax > 1e-4) t = Math.min(t, (lim - o) / ax); else if (ax < -1e-4) t = Math.min(t, (-lim - o) / ax); }
      for (const b of near) { const hit = rayBox(ox, oy, oz, dx, dy, dz, t, b); if (hit < t) t = hit; }
      if (t < R) occ += 1 - t / R;
    }
    return clamp(1 - occ / 6 * 1.25, 0.15, 1);
  }
  finish() {
    if (this.finished) return this;
    this.finished = true;
    const t0 = performance.now(), G = this._G = this._grid(), near = [], L = [0, 0, 0];
    this._prepLamps();
    // the detail geometry (trim, pipes, fixtures) joins the static props
    if (this.det.P.length) {
      const d = this.det, tri = [];
      for (let i = 0; i < d.P.length / 3; i++) tri.push([d.P[i * 3], d.P[i * 3 + 1], d.P[i * 3 + 2], d.N[i * 3], d.N[i * 3 + 1], d.N[i * 3 + 2], d.U[i * 2], d.U[i * 2 + 1], d.C[i * 3], d.C[i * 3 + 1], d.C[i * 3 + 2], d.G[i]]);
      const n0 = this.bucket('props').I.length; this._staticTris(tri); (this.staticTris ??= {}).detail = (this.bucket('props').I.length - n0) / 3;
    }
    const [ah, al] = this.amb; _c.setHex(ah); const amb = [_c.r * al, _c.g * al, _c.b * al];
    let verts = 0, tris = 0, calls = 0;
    const order = Object.keys(this.B).sort((a, b) => (a === 'decal') - (b === 'decal'));
    for (const name of order) {
      const B = this.B[name], n = B.n, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const px = B.P[i * 3], py = B.P[i * 3 + 1], pz = B.P[i * 3 + 2], nx = B.N[i * 3], ny = B.N[i * 3 + 1], nz = B.N[i * 3 + 2], gl = B.G[i];
        if (gl > 0) { col[i * 3] = B.C[i * 3] * gl; col[i * 3 + 1] = B.C[i * 3 + 1] * gl; col[i * 3 + 2] = B.C[i * 3 + 2] * gl; continue; }
        const ao = this._ao(G, px, py, pz, nx, ny, nz, near);
        this._direct(px, py, pz, nx, ny, nz, L, ao);
        // a little grime variation so big walls aren't perfectly even
        const gv = 0.9 + 0.2 * Math.sin(px * 1.7 + Math.sin(pz * 1.3) * 2) * Math.sin(pz * 1.1 + py * 0.7), floorDark = name === 'decal' ? 1 : 1 - 0.18 * Math.max(0, 1 - py / 0.5) * (Math.abs(ny) < 0.5 ? 1 : 0);
        for (let k = 0; k < 3; k++) { const v = (amb[k] * ao + L[k]) * gv * floorDark; col[i * 3 + k] = B.C[i * 3 + k] * Math.min(1.8, v); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.U, 2));
      if (name === 'decal') { const c4 = new Float32Array(n * 4); for (let i = 0; i < n; i++) { c4[i * 4] = col[i * 3]; c4[i * 4 + 1] = col[i * 3 + 1]; c4[i * 4 + 2] = col[i * 3 + 2]; c4[i * 4 + 3] = B.C[i * 3]; const a = B.C[i * 3] || 1; c4[i * 4] /= a; c4[i * 4 + 1] /= a; c4[i * 4 + 2] /= a; } g.setAttribute('color', new THREE.BufferAttribute(c4, 4)); }
      else g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(B.I.length > 65535 || n > 65535 ? new THREE.Uint32BufferAttribute(B.I, 1) : new THREE.Uint16BufferAttribute(B.I, 1));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, bakedMat(name)); m.name = 'kit:' + name; m.matrixAutoUpdate = false; if (name === 'decal') m.renderOrder = 1;
      this.group.add(m); verts += n; tris += B.I.length / 3; calls++;
    }
    if (this.halos.n) {
      const B = this.halos, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.C, 3)); g.setIndex(B.I); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, bakedMat('halo')); m.renderOrder = 2; m.matrixAutoUpdate = false; m.name = 'kit:halo'; this.group.add(m); calls++; tris += B.I.length / 3;
    }
    const tBake = performance.now() - t0;
    this._lightGrid();
    // loose props: one instanced mesh per kind
    const byKind = {};
    for (const it of this.items) (byKind[it.kind] ??= []).push(it);
    this.meshes = {};
    for (const [kind, list] of Object.entries(byKind)) this._kindMesh(kind, list.length + (this.spare ?? 4)), list.forEach(it => this._addInstance(it));
    let itris = 0; for (const it of this.items) itris += propParts(it.kind).tris;
    calls += Object.keys(this.meshes).length;
    this.stats = { calls, worldTris: tris | 0, itemTris: itris | 0, verts, items: this.items.length, kinds: Object.keys(byKind).length, boxes: this.boxes.length, lamps: this.lamps.length, bakeMs: tBake | 0, ms: (performance.now() - t0) | 0 };
    return this;
  }
  _kindMesh(kind, cap) {
    const P = propParts(kind), m = new THREE.InstancedMesh(P.parts[0].geo, P.parts[0].mat, cap);
    m.count = 0; m.frustumCulled = false; m.name = 'items:' + kind; m.userData.kind = kind;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, _c.setRGB(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.group.add(m); return this.meshes[kind] = m;
  }
  _addInstance(it) {
    let m = this.meshes[it.kind];
    if (!m || m.count >= m.instanceMatrix.count) {   // full: make a bigger one and move everything over
      const old = m, list = this.items.filter(q => q.kind === it.kind && q.mesh), nm = this._kindMesh(it.kind, Math.max(8, (old?.count ?? 0) * 2 + 4));
      if (old) { this.group.remove(old); old.dispose(); }
      for (const q of list) { q.mesh = nm; q.index = nm.count++; setItemTransform(q, q.pos, q.quat); }
      m = nm;
    }
    it.mesh = m; it.index = m.count++; it.kit = this;
    setItemTransform(it, it.pos, it.quat, true);
  }
  // add a loose prop while playing (the spawn gun, say). Returns the item.
  spawn(kind, pos, quat = new THREE.Quaternion()) {
    const info = PROP_KINDS[kind], P = propParts(kind);
    const it = { kind, pos: pos.clone(), quat: quat.clone(), half: P.half.clone(), mass: info.mass, hit: info.hit, kit: this, mesh: null, index: -1 };
    this.items.push(it); this._addInstance(it); return it;
  }
  // baked light for loose props: a coarse grid, looked up when they move
  // (a map with an upper floor can set kit.lightYs / kit.lightCell before finish())
  _lightGrid() {
    const cs = this.lightCell ?? 0.5, n = Math.ceil(this.half * 2 / cs) + 1, ys = this.lightYs ?? [0.15, 0.6, 1.1, 1.6, 2.1], grid = new Float32Array(n * n * ys.length * 3), L = [0, 0, 0];
    const [ah, al] = this.amb; _c.setHex(ah); const amb = [_c.r * al, _c.g * al, _c.b * al];
    for (let yi = 0; yi < ys.length; yi++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -this.half + i * cs, z = -this.half + j * cs;
      this._direct(x, ys[yi], z, 0, 0, 0, L);
      const o = ((yi * n + j) * n + i) * 3; for (let k = 0; k < 3; k++) grid[o + k] = amb[k] + L[k];
    }
    this._lg = { cs, n, ys, grid };
  }
  // the light at a point, as a tint for a loose prop (1 = how the map's hemisphere + sun look)
  lightAt(x, y, z, out = new THREE.Color()) {
    const G = this._lg; if (!G) return out.setRGB(1, 1, 1);
    const i = clamp(Math.round((x + this.half) / G.cs), 0, G.n - 1), j = clamp(Math.round((z + this.half) / G.cs), 0, G.n - 1);
    let yi = 0, best = 9; G.ys.forEach((v, k) => { if (Math.abs(v - y) < best) { best = Math.abs(v - y); yi = k; } });
    const o = ((yi * G.n + j) * G.n + i) * 3, k = 1 / this.itemRef;
    return out.setRGB(clamp(G.grid[o] * k, 0.1, 1.5), clamp(G.grid[o + 1] * k, 0.1, 1.5), clamp(G.grid[o + 2] * k, 0.1, 1.5));
  }
}
const STACKS = ['book', 'book2', 'bible', 'magazine', 'game1', 'game2', 'game3', 'boxS', 'boxM', 'boxL', 'filebox', 'plate', 'bin', 'pallet', 'tyre'];

const _lc = new THREE.Color();
// Move a loose prop (and re-tint it by the light where it now is).
export function setItemTransform(item, pos, quat, force = false) {
  if (pos !== item.pos) item.pos.copy(pos); if (quat !== item.quat) item.quat.copy(quat);
  const m = item.mesh; if (!m) return;
  m.setMatrixAt(item.index, _m4.compose(item.pos, item.quat, _one)); m.instanceMatrix.needsUpdate = true;
  const lx = item._lx ?? 1e9, ly = item._ly ?? 1e9, lz = item._lz ?? 1e9, p = item.pos;
  if (force || Math.abs(p.x - lx) + Math.abs(p.y - ly) + Math.abs(p.z - lz) > 0.15) {
    item._lx = p.x; item._ly = p.y; item._lz = p.z;
    m.setColorAt(item.index, item.kit ? item.kit.lightAt(p.x, p.y, p.z, _lc) : _lc.setRGB(1, 1, 1)); m.instanceColor.needsUpdate = true;
  }
}
// hide (or show again) a loose prop without removing it
export function setItemVisible(item, on) {
  const m = item.mesh; if (!m) return;
  if (on) setItemTransform(item, item.pos, item.quat, true);
  else { m.setMatrixAt(item.index, _m4.makeScale(0, 0, 0)); m.instanceMatrix.needsUpdate = true; }
}
export { DECALS };
