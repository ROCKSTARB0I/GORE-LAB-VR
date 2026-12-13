// Ravenscourt: a great old manor in the mountains, near midnight, in a thunderstorm. You start at
// the bottom of the long muddy drive by the iron gates, in the rain; the drive winds up the hill
// past old gas lamps (a few still lit) to the forecourt and the fountain, and the house above it is
// the only light for miles: three floors and a tower, every window warm. Inside it's dry and quiet
// and rich: the marble hall with its double staircase and chandelier, the library, the dining room,
// the ballroom, where an old gramophone is playing a waltz, the kitchen, the bedrooms and the study
// upstairs, the long attic corridor, and the tower room at the top. Nothing to do here. Just fun.
//
// Everything is made here in code with the map kit: the hillside, the drive, the trees, the house
// and its rooms and furniture, all the pictures (stone, slate, wallpaper, parquet, marble, the
// paintings and the rugs), and the storm and the music (manor_storm.js, manor_music.js).
import * as THREE from '../../vendor/three.module.js';
import { noise2, fbm, rng, pixels } from '../props.js?v=61';
import { addWorldTexture } from '../mapkit.js?v=61';
import { sfx } from '../audio.js?v=61';
import { DOOR_FLASH } from '../doors.js?v=61';
import { Storm, HouseSounds } from './manor_storm.js?v=61';
import { wetMaterials, wetWalls } from './manor_rain.js?v=61';
import { Gramophone } from './manor_music.js?v=61';
import { StormTrees } from './manor_trees.js?v=61';
import { facade, windowDress, column } from './manor_facade.js?v=61';
import { makeGrandPiano } from './manor_piano.js?v=61';

const PI = Math.PI, TAU = PI * 2, HP = PI / 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const H = 40, E = 3.0, F0 = 3.45, F1 = 7.85, F2 = 11.85, F3 = 15.85, EAVE = 15.45, RISE = 4.5, KIT_TOP = F0 + 4.0;
const ss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
export const hz = z => E * (1 - ss((z - 4) / 30));   // the hill: level at the gate (z 34+), the plateau from z 4 up to the house
const zAt = h => { let a = 4, b = 34; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (hz(m) > h) a = m; else b = m; } return (a + b) / 2; };
const inR = (r, x, z, p = 0) => x > r[0] - p && x < r[2] + p && z > r[1] - p && z < r[3] + p;
const MAIN = [-18, -26, 18, -8], KITCH = [-26, -26, -18, -14], PORT = [-5, -8, 5, -4.6], TERR = [-10, -31, 10, -26], TOWER = [-3, -16, 3, -10];
const houseFloor = (x, z) => inR(MAIN, x, z) || inR(KITCH, x, z) || inR(PORT, x, z) || inR(TERR, x, z);
const groundAt = (x, z) => houseFloor(x, z) ? F0 : hz(z);
const START = [0, 38.6, 0];
const GRAM = { x: 16.55, y: F0 + 1.05, z: -24.7 };   // the gramophone's horn
const CLOCK = { x: -3.6, y: F0 + 1.6, z: -19.7 };

// ------------------------------------------------------------------ pictures
const TM = {};   // metres per repeat, for geometry written straight into the buckets
const tex = (name, m, px, draw) => { TM[name] = m; addWorldTexture(name, m, px, draw); };
const C = (a) => a.map(v => clamp(v, 0, 255));
tex('m_turf', 2, 256, (g, w, h, r) => { const n = noise2(201); pixels(g, w, h, (u, v, x, y) => { const a = fbm(u, v, 4, 4, n), b = n(x * 0.5, y * 0.5, 128), bl = n(x * 2.1, y * 0.35, 256 * 2.1 | 0); const k = 0.62 + a * 0.6 + (b - 0.5) * 0.25 + (bl - 0.5) * 0.3; const mud = a < 0.38 ? (0.38 - a) * 2.5 : 0; return C([(34 + mud * 30) * k, (46 - mud * 10) * k, (28 + mud * 6) * k]); }); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(190,200,210,${0.1 + r() * 0.2})`; g.fillRect(r() * w, r() * h, 1, 1); } });
tex('m_mud', 2, 256, (g, w, h, r) => { const n = noise2(202); pixels(g, w, h, (u, v, x, y) => { const a = fbm(u, v, 4, 5, n), b = n(x * 0.7, y * 0.7, 179); let c = [64 + a * 34, 50 + a * 24, 38 + a * 16]; if (a < 0.42) { const wet = Math.min(1, (0.42 - a) * 6); c = c.map((q, i) => q * (1 - wet * 0.45) + [50, 54, 60][i] * wet * 0.35); } const k = 0.85 + (b - 0.5) * 0.3; return C(c.map(q => q * k)); }); for (let i = 0; i < 260; i++) { const s = 1 + r() * 3; g.fillStyle = `rgba(${110 + r() * 40},${104 + r() * 30},${92 + r() * 30},.8)`; g.beginPath(); g.ellipse(r() * w, r() * h, s, s * 0.7, r() * 3, 0, TAU); g.fill(); } });
tex('m_puddle', 3, 256, (g, w, h, r) => { const n = noise2(203); pixels(g, w, h, (u, v, x, y) => { const a = fbm(u * 0.5 + 0.2, v, 3, 4, n), s = Math.pow(Math.abs(Math.sin((u + a * 0.3) * TAU * 3)), 18); return C([14 + s * 30 + a * 8, 17 + s * 34 + a * 8, 23 + s * 46 + a * 10]); }); for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(120,130,150,${0.08 + r() * 0.1})`; g.lineWidth = 1; g.beginPath(); g.arc(r() * w, r() * h, 3 + r() * 14, 0, TAU); g.stroke(); } });
tex('m_grav', 1.5, 256, (g, w, h, r) => { g.fillStyle = '#4a4640'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const s = 1 + r() * 3.2, t = 70 + r() * 70; g.fillStyle = `rgb(${t},${t * 0.96 | 0},${t * 0.9 | 0})`; g.beginPath(); g.ellipse(r() * w, r() * h, s, s * (0.6 + r() * 0.4), r() * 3, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(r() * w, r() * h, 1, 1); } });
tex('m_ashlar', 2.4, 512, (g, w, h, r) => {
  const n = noise2(204), rows = 6, rh = h / rows, br = [];
  for (let j = 0; j < rows; j++) { const xs = [0]; let x = 0; while (x < w - 60) { x += 120 + r() * 110; if (x < w - 50) xs.push(x | 0); } br.push({ xs, off: r() * w | 0, t: xs.map(() => 0.85 + r() * 0.3) }); }
  pixels(g, w, h, (u, v, x, y) => {
    const j = Math.floor(y / rh), R = br[j], xx = (x + R.off) % w; let k = 0; while (k + 1 < R.xs.length && xx >= R.xs[k + 1]) k++;
    const ex = Math.min(xx - R.xs[k], (R.xs[k + 1] ?? w) - xx), ey = Math.min(y - j * rh, (j + 1) * rh - y), mortar = ex < 2.5 || ey < 2.5;
    const a = fbm(u, v, 8, 4, n), streak = fbm(u * 3 % 1, v * 0.15, 6, 3, n), tone = R.t[k] * (0.82 + a * 0.36) * (0.9 + streak * 0.2) * (ex < 6 || ey < 6 ? 0.92 : 1);
    if (mortar) return C([92 * (0.9 + a * 0.2), 88 * (0.9 + a * 0.2), 80 * (0.9 + a * 0.2)]);
    return C([150 * tone, 143 * tone, 130 * tone]);
  });
});
tex('m_dress', 1.6, 256, (g, w, h, r) => { const n = noise2(216); pixels(g, w, h, (u, v, x, y) => { const a = fbm(u, v, 6, 4, n), st = fbm(u * 4 % 1, v * 0.2, 5, 3, n), k = (0.86 + a * 0.22) * (0.93 + st * 0.12) - (n(x * 1.7, y * 1.7, 435) - 0.5) * 0.06; return C([196 * k, 189 * k, 172 * k]); }); });   // dressed stone: the mouldings, quoins and sills
tex('m_slate', 1.2, 256, (g, w, h, r) => { const n = noise2(205), rows = 8, rh = h / rows, br = []; for (let j = 0; j < rows; j++) { const xs = [0]; let x = 0; while (x < w - 20) { x += 26 + r() * 16; if (x < w - 14) xs.push(x | 0); } br.push({ xs, off: (j & 1) * 17, t: xs.map(() => 0.8 + r() * 0.35) }); } pixels(g, w, h, (u, v, x, y) => { const j = Math.floor(y / rh), R = br[j], xx = (x + R.off) % w; let k = 0; while (k + 1 < R.xs.length && xx >= R.xs[k + 1]) k++; const ex = Math.min(xx - R.xs[k], (R.xs[k + 1] ?? w) - xx), fy = (y - j * rh) / rh, a = fbm(u, v, 8, 3, n); const t = R.t[k] * (0.8 + a * 0.3) * (ex < 1.5 ? 0.45 : 1) * (fy > 0.86 ? 0.5 : 1 - fy * 0.15); return C([50 * t, 54 * t, 62 * t]); }); });
tex('m_damask', 0.64, 256, (g, w, h, r) => {
  g.fillStyle = 'rgb(206,198,176)'; g.fillRect(0, 0, w, h);
  const motif = (cx, cy, s) => { g.save(); g.translate(cx, cy); g.fillStyle = 'rgba(232,218,170,.9)'; g.strokeStyle = 'rgba(160,140,100,.35)'; g.lineWidth = 1.2;
    for (const sx of [1, -1]) { g.save(); g.scale(sx, 1); g.beginPath(); g.moveTo(0, -s); g.bezierCurveTo(s * 0.55, -s * 0.7, s * 0.25, -s * 0.2, s * 0.6, 0); g.bezierCurveTo(s * 0.25, s * 0.2, s * 0.55, s * 0.7, 0, s); g.lineTo(0, -s); g.fill(); g.stroke(); g.beginPath(); g.ellipse(s * 0.42, -s * 0.55, s * 0.1, s * 0.22, 0.6, 0, TAU); g.fill(); g.beginPath(); g.ellipse(s * 0.42, s * 0.55, s * 0.1, s * 0.22, -0.6, 0, TAU); g.fill(); g.restore(); }
    g.fillStyle = 'rgba(190,176,140,.9)'; g.beginPath(); g.ellipse(0, 0, s * 0.16, s * 0.3, 0, 0, TAU); g.fill(); g.restore(); };
  for (const [cx, cy] of [[w / 2, h / 2], [0, 0], [w, 0], [0, h], [w, h]]) motif(cx, cy, w * 0.24);
  for (const [cx, cy] of [[0, h / 2], [w, h / 2], [w / 2, 0], [w / 2, h]]) { g.fillStyle = 'rgba(232,218,170,.7)'; g.beginPath(); g.arc(cx, cy, w * 0.05, 0, TAU); g.fill(); }
  const n = noise2(206), im = g.getImageData(0, 0, w, h); for (let i = 0; i < im.data.length; i += 4) { const k = 0.93 + 0.1 * fbm((i / 4 % w) / w, (i / 4 / w | 0) / h, 4, 3, n); for (let c = 0; c < 3; c++) im.data[i + c] *= k; } g.putImageData(im, 0, 0);
});
const woodPx = (n, u, v, base, dark, rings = 18, warp = 6) => { const wv = fbm(u * 0.5 % 1, v * 0.3 % 1, 3, 3, n) * warp, ring = Math.abs(Math.sin((u * rings + wv) * PI)), fine = n(u * 300, v * 40, 300); const k = 0.7 + 0.22 * Math.pow(ring, 0.7) + 0.1 * (fine - 0.5); return base.map((b, i) => dark[i] + (b - dark[i]) * k); };
tex('m_oak', 1.0, 256, (g, w, h, r) => { const n = noise2(207); pixels(g, w, h, (u, v) => { const pu = (u * 2) % 1, inP = pu > 0.12 && pu < 0.88 && v > 0.1 && v < 0.82, bev = inP && (pu < 0.2 || pu > 0.8 || v < 0.18 || v > 0.74); let c = woodPx(n, inP ? v : u, inP ? u : v, [118, 74, 42], [58, 34, 18], 14); const k = bev ? ((pu < 0.2 || v < 0.18) ? 1.12 : 0.78) : inP ? 1.04 : 0.94; return C(c.map(q => q * k)); }); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, h * 0.82, w, 3); });
tex('m_stair', 1.2, 256, (g, w, h, r) => { const n = noise2(208); pixels(g, w, h, (u, v) => C(woodPx(n, u, v, [112, 70, 40], [54, 30, 16], 10))); for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, i * h / 6, w, 1.5); } });
tex('m_parquet', 1.2, 512, (g, w, h, r) => {
  const n = noise2(209), sq = w / 4, tones = Array.from({ length: 64 }, () => 0.82 + r() * 0.3);
  pixels(g, w, h, (u, v, x, y) => {
    const i = Math.floor(x / sq), j = Math.floor(y / sq), lx = x - i * sq, ly = y - j * sq, horiz = (i + j) & 1, a = horiz ? ly : lx, s = Math.floor(a / (sq / 3)), e = a - s * sq / 3;
    const t = tones[((i * 4 + j) * 3 + s) % 64], gu = horiz ? lx / sq : ly / sq, gv = (s + 0.5) / 3 + i * 0.37 + j * 0.61;
    let c = woodPx(n, gu * 0.9 + 0.05, gv % 1, [150, 98, 56], [82, 50, 26], 9, 4).map(q => q * t);
    if (e < 1.2 || lx < 1.2 || ly < 1.2) c = c.map(q => q * 0.55);
    return C(c);
  });
});
tex('m_marble', 1.2, 512, (g, w, h, r) => {
  const n = noise2(210), s = w / 2;
  pixels(g, w, h, (u, v, x, y) => {
    const black = ((Math.floor(x / s) + Math.floor(y / s)) & 1) === 1, t = fbm(u, v, 3, 5, n), vein = Math.pow(Math.abs(Math.sin((u * 2 + v * 3 + t * 4) * PI)), 0.25), fine = Math.pow(Math.abs(Math.sin((u * 7 - v * 5 + t * 6) * PI)), 0.15);
    const gr = (x % s) < 1.5 || (y % s) < 1.5;
    if (gr) return [70, 66, 60];
    if (black) { const k = 22 + (1 - vein) * 50 + (1 - fine) * 20; return C([k, k, k + 2]); }
    const k = 228 - (1 - vein) * 70 - (1 - fine) * 30 - t * 12; return C([k, k - 3, k - 8]);
  });
});
tex('m_plaster', 2, 256, (g, w, h, r) => { const n = noise2(211); pixels(g, w, h, (u, v) => { const k = 0.92 + 0.08 * fbm(u, v, 6, 4, n); return C([226 * k, 219 * k, 202 * k]); }); });
tex('m_flag', 1.8, 256, (g, w, h, r) => { const n = noise2(212); const cells = [[0, 0, 0.55, 0.45], [0.55, 0, 1, 0.3], [0.55, 0.3, 1, 0.7], [0, 0.45, 0.35, 1], [0.35, 0.45, 0.55, 1], [0.55, 0.7, 1, 1]], tn = cells.map(() => 0.8 + r() * 0.3); pixels(g, w, h, (u, v) => { let t = 0.9, e = 1; cells.forEach((c, i) => { if (u >= c[0] && u < c[2] && v >= c[1] && v < c[3]) { t = tn[i]; e = Math.min(u - c[0], c[2] - u, v - c[1], c[3] - v); } }); const a = fbm(u, v, 6, 4, n); const k = t * (0.85 + a * 0.3) * (e < 0.006 ? 0.45 : 1); return C([128 * k, 120 * k, 108 * k]); }); });
tex('m_runner', 0.7, 256, (g, w, h, r) => { g.fillStyle = 'rgb(112,18,22)'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgb(176,140,70)'; g.fillRect(0, 0, w * 0.1, h); g.fillRect(w * 0.9, 0, w * 0.1, h); g.fillStyle = 'rgb(40,20,36)'; g.fillRect(w * 0.12, 0, w * 0.04, h); g.fillRect(w * 0.84, 0, w * 0.04, h); for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(190,150,80,.55)'; g.beginPath(); g.moveTo(w / 2, y + 4); g.lineTo(w / 2 + 22, y + 16); g.lineTo(w / 2, y + 28); g.lineTo(w / 2 - 22, y + 16); g.closePath(); g.fill(); } const n = noise2(213), im = g.getImageData(0, 0, w, h); for (let i = 0; i < im.data.length; i += 4) { const k = 0.88 + 0.2 * n((i / 4 % w) * 0.8, (i / 4 / w | 0) * 0.8, 204.8 | 0); for (let c = 0; c < 3; c++) im.data[i + c] *= k; } g.putImageData(im, 0, 0); });
// night glass from inside: rain running down it (scrolled down while you watch)
tex('m_pane', 1, 256, (g, w, h, r) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#0b1018'); q.addColorStop(1, '#141a26'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 24; i++) { let x = r() * w; g.strokeStyle = `rgba(120,140,170,${0.1 + r() * 0.18})`; g.lineWidth = 0.8 + r() * 1.6; g.beginPath(); g.moveTo(x, -4); for (let y = 0; y <= h + 8; y += 8) { x += (r() - 0.5) * 2.4; g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 160; i++) { const x = r() * w, y = r() * h, s = 0.6 + r() * 1.8; g.fillStyle = `rgba(150,170,200,${0.15 + r() * 0.25})`; g.beginPath(); g.ellipse(x, y, s, s * 1.3, 0, 0, TAU); g.fill(); }
});
// a lit window seen from outside in the rain: warm, curtains drawn back, drops on the glass
tex('m_lit', 1, 256, (g, w, h, r) => {
  const q = g.createRadialGradient(w / 2, h * 0.42, 10, w / 2, h * 0.5, w * 0.75); q.addColorStop(0, 'rgb(255,214,150)'); q.addColorStop(0.5, 'rgb(236,160,86)'); q.addColorStop(1, 'rgb(150,82,38)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (const side of [0, 1]) for (let i = 0; i < 9; i++) { const x0 = side ? w - w * 0.22 + i * w * 0.024 : i * w * 0.024; g.fillStyle = `rgba(${110 + (i & 1) * 30},${36 + (i & 1) * 10},24,.9)`; g.fillRect(x0, 0, w * 0.026, h); }
  g.fillStyle = 'rgba(90,30,20,.95)'; g.fillRect(0, 0, w, h * 0.08);
  for (let i = 0; i < 18; i++) { let x = r() * w; g.strokeStyle = `rgba(255,236,200,${0.12 + r() * 0.15})`; g.lineWidth = 1 + r(); g.beginPath(); g.moveTo(x, -4); for (let y = 0; y <= h + 8; y += 8) { x += (r() - 0.5) * 2; g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(255,240,210,${0.12 + r() * 0.2})`; g.beginPath(); g.arc(r() * w, r() * h, 0.6 + r() * 1.6, 0, TAU); g.fill(); }
});
// the paintings: 16 old oils, all made up (landscapes, portraits, still lifes, ships), and the rugs
const SHAPES = { land: 0, portrait: 1, still: 2, sea: 3 };
tex('m_art', 1, 1024, (g, w, h, r) => {
  const S = 256;
  for (let i = 0; i < 16; i++) {
    const x0 = (i % 4) * S, y0 = (i >> 2) * S, kind = i % 4;
    g.save(); g.beginPath(); g.rect(x0, y0, S, S); g.clip(); g.translate(x0, y0);
    const lg = (a, b) => { const q = g.createLinearGradient(0, 0, 0, S); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
    if (kind === 0) {   // a landscape: evening sky, hills, a lake, trees
      g.fillStyle = lg(['#c8a060', '#8aa0a8', '#b07848', '#a8b098'][i >> 2], '#3a3020'); g.fillRect(0, 0, S, S);
      g.fillStyle = 'rgba(255,230,180,.35)'; g.beginPath(); g.ellipse(S * (0.3 + r() * 0.4), S * 0.35, S * 0.4, S * 0.08, 0, 0, TAU); g.fill();
      for (let l = 0; l < 3; l++) { g.fillStyle = ['#5a5a48', '#3e4430', '#2a2c1c'][l]; g.beginPath(); g.moveTo(0, S); for (let x = 0; x <= S; x += 8) g.lineTo(x, S * (0.5 + l * 0.12) - Math.sin(x / S * (3 + l) + i) * S * 0.06 - r() * 4); g.lineTo(S, S); g.fill(); }
      g.fillStyle = 'rgba(160,170,160,.35)'; g.fillRect(S * 0.1, S * 0.72, S * 0.55, S * 0.06);
      for (let t = 0; t < 4; t++) { const tx = r() * S, ty = S * (0.55 + r() * 0.2); g.fillStyle = '#1e2014'; g.beginPath(); g.ellipse(tx, ty, S * 0.06, S * 0.12, 0, 0, TAU); g.fill(); g.fillRect(tx - 2, ty, 4, S * 0.15); }
    } else if (kind === 1) {   // a portrait: a dark ground, a figure in black with a white collar, the face lit from the left
      g.fillStyle = lg(['#3a2e22', '#24281e', '#302024', '#2a2a30'][i >> 2], '#120e0a'); g.fillRect(0, 0, S, S);
      g.fillStyle = ['#141210', '#2a1418', '#18202a', '#1a1a14'][i >> 2]; g.beginPath(); g.moveTo(S * 0.12, S); g.quadraticCurveTo(S * 0.18, S * 0.58, S * 0.5, S * 0.55); g.quadraticCurveTo(S * 0.82, S * 0.58, S * 0.88, S); g.fill();
      g.fillStyle = '#d8d0c0'; g.beginPath(); g.ellipse(S * 0.5, S * 0.6, S * 0.12, S * 0.04, 0, 0, TAU); g.fill();
      const fq = g.createRadialGradient(S * 0.46, S * 0.38, 2, S * 0.5, S * 0.4, S * 0.13); fq.addColorStop(0, '#e8c0a0'); fq.addColorStop(1, '#6a4030'); g.fillStyle = fq; g.beginPath(); g.ellipse(S * 0.5, S * 0.4, S * 0.09, S * 0.12, 0, 0, TAU); g.fill();
      g.fillStyle = ['#2a1a10', '#6a6a68', '#3a2414', '#5a3a1a'][i >> 2]; g.beginPath(); g.ellipse(S * 0.5, S * 0.3, S * 0.1, S * 0.06, 0, PI, TAU); g.fill();
      g.fillStyle = 'rgba(40,20,10,.6)'; g.beginPath(); g.ellipse(S * 0.54, S * 0.41, S * 0.05, S * 0.09, 0, 0, TAU); g.fill();
    } else if (kind === 2) {   // still life: fruit, a jug, a cloth on a dark table
      g.fillStyle = lg('#2a2018', '#0e0a06'); g.fillRect(0, 0, S, S); g.fillStyle = '#3a2a1a'; g.fillRect(0, S * 0.66, S, S * 0.34);
      g.fillStyle = '#d8d0b8'; g.beginPath(); g.moveTo(S * 0.1, S * 0.66); g.lineTo(S * 0.6, S * 0.66); g.lineTo(S * 0.5, S * 0.9); g.lineTo(S * 0.05, S * 0.85); g.fill();
      g.fillStyle = '#8a6a3a'; g.beginPath(); g.ellipse(S * 0.68, S * 0.5, S * 0.1, S * 0.18, 0, 0, TAU); g.fill();
      for (let f = 0; f < 6; f++) { g.fillStyle = ['#a02818', '#c89020', '#6a7a20', '#8a1a30', '#d0a040', '#4a2a50'][(f + i) % 6]; g.beginPath(); g.arc(S * (0.22 + f * 0.06 + r() * 0.03), S * (0.6 - (f % 2) * 0.05), S * (0.05 + r() * 0.02), 0, TAU); g.fill(); g.fillStyle = 'rgba(255,240,200,.35)'; g.beginPath(); g.arc(S * (0.21 + f * 0.06), S * (0.58 - (f % 2) * 0.05), S * 0.012, 0, TAU); g.fill(); }
    } else {   // a ship in a storm
      g.fillStyle = lg('#5a6068', '#20262a'); g.fillRect(0, 0, S, S);
      g.fillStyle = 'rgba(230,220,190,.25)'; g.beginPath(); g.ellipse(S * 0.7, S * 0.2, S * 0.25, S * 0.1, 0.3, 0, TAU); g.fill();
      for (let wv = 0; wv < 6; wv++) { g.fillStyle = `rgba(${30 + wv * 6},${42 + wv * 6},${46 + wv * 6},1)`; g.beginPath(); g.moveTo(0, S); for (let x = 0; x <= S; x += 6) g.lineTo(x, S * (0.6 + wv * 0.07) + Math.sin(x * 0.05 + wv * 2 + i) * 8); g.lineTo(S, S); g.fill(); }
      g.save(); g.translate(S * 0.45, S * 0.62); g.rotate(-0.15); g.fillStyle = '#1a120c'; g.beginPath(); g.moveTo(-S * 0.18, 0); g.lineTo(S * 0.2, 0); g.lineTo(S * 0.14, S * 0.06); g.lineTo(-S * 0.14, S * 0.06); g.fill(); g.fillRect(-2, -S * 0.32, 3, S * 0.32); g.fillRect(S * 0.08, -S * 0.25, 3, S * 0.25); g.fillStyle = '#c8bca0'; for (const [mx, my, mw, mh] of [[-S * 0.1, -S * 0.3, S * 0.09, S * 0.12], [-S * 0.1, -S * 0.16, S * 0.1, S * 0.12], [S * 0.1, -S * 0.22, S * 0.08, S * 0.1]]) g.fillRect(mx, my, mw, mh); g.restore();
      g.fillStyle = 'rgba(230,236,240,.5)'; for (let f = 0; f < 30; f++) g.fillRect(r() * S, S * (0.6 + r() * 0.35), 3 + r() * 8, 1.5);
    }
    // varnish, cracks, a dark edge
    g.fillStyle = 'rgba(120,80,20,.18)'; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(20,14,8,.18)'; g.lineWidth = 0.6; for (let c = 0; c < 60; c++) { let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 4; s++) { x += (r() - 0.5) * 14; y += (r() - 0.5) * 14; g.lineTo(x, y); } g.stroke(); }
    const vq = g.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.75); vq.addColorStop(0, 'rgba(0,0,0,0)'); vq.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = vq; g.fillRect(0, 0, S, S);
    g.restore();
  }
});
tex('m_rug', 1, 1024, (g, w, h, r) => {
  const S = 512, P = [['#6a1018', '#1a2448', '#c8a060', '#e0d0b0'], ['#1a2a48', '#7a1a20', '#c09050', '#d8c8a8'], ['#5a2a14', '#1e3a30', '#c8a060', '#d8c8a0'], ['#2a1a30', '#6a3a14', '#b89050', '#d0c0a0']];
  for (let i = 0; i < 4; i++) {
    const [field, bord, gold, ivory] = P[i], x0 = (i % 2) * S, y0 = (i >> 1) * S;
    g.save(); g.translate(x0, y0); g.beginPath(); g.rect(0, 0, S, S); g.clip();
    g.fillStyle = bord; g.fillRect(0, 0, S, S); g.fillStyle = gold; g.fillRect(S * 0.05, S * 0.05, S * 0.9, S * 0.9); g.fillStyle = bord; g.fillRect(S * 0.07, S * 0.07, S * 0.86, S * 0.86);
    for (let k = 0; k < 24; k++) { const t = k / 24; for (const [x, y] of [[S * (0.1 + t * 0.8), S * 0.1], [S * (0.1 + t * 0.8), S * 0.9], [S * 0.1, S * (0.1 + t * 0.8)], [S * 0.9, S * (0.1 + t * 0.8)]]) { g.fillStyle = k & 1 ? gold : ivory; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 6, y); g.lineTo(x, y + 6); g.lineTo(x - 6, y); g.fill(); } }
    g.fillStyle = gold; g.fillRect(S * 0.15, S * 0.15, S * 0.7, S * 0.7); g.fillStyle = field; g.fillRect(S * 0.16, S * 0.16, S * 0.68, S * 0.68);
    for (let k = 0; k < 140; k++) { const x = S * (0.18 + r() * 0.64), y = S * (0.18 + r() * 0.64); g.fillStyle = [gold, ivory, bord][k % 3]; g.globalAlpha = 0.5; g.beginPath(); g.ellipse(x, y, 3 + r() * 5, 2 + r() * 3, r() * 3, 0, TAU); g.fill(); g.globalAlpha = 1; }
    g.fillStyle = bord; g.beginPath(); g.moveTo(S / 2, S * 0.24); g.lineTo(S * 0.72, S / 2); g.lineTo(S / 2, S * 0.76); g.lineTo(S * 0.28, S / 2); g.fill();
    g.fillStyle = gold; g.beginPath(); g.moveTo(S / 2, S * 0.3); g.lineTo(S * 0.66, S / 2); g.lineTo(S / 2, S * 0.7); g.lineTo(S * 0.34, S / 2); g.fill();
    g.fillStyle = field; g.beginPath(); g.arc(S / 2, S / 2, S * 0.1, 0, TAU); g.fill(); g.fillStyle = ivory; g.beginPath(); g.arc(S / 2, S / 2, S * 0.04, 0, TAU); g.fill();
    const n = noise2(220 + i), im = g.getImageData(0, 0, S, S); for (let j = 0; j < im.data.length; j += 4) { const px = j / 4 % S, py = j / 4 / S | 0, k = 0.82 + 0.25 * n(px * 0.7, py * 0.7, 358) * (1 - 0.3 * fbm(px / S, py / S, 3, 3, n)); for (let c = 0; c < 3; c++) im.data[j + c] *= k; } g.putImageData(im, 0, 0);
    g.restore();
  }
});

// ------------------------------------------------------------------ geometry helpers
// a quad straight into a bucket (any winding: it faces n); uv in the picture's own 0..1 (or metres / TM)
function quad(k, mat, P, n, U, tint = 1, glow = 0) {
  const B = k.bucket(mat), b = B.n;
  for (let i = 0; i < 4; i++) B.v(P[i][0], P[i][1], P[i][2], n[0], n[1], n[2], U[i][0], U[i][1], tint, glow);
  const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], e2 = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
  const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0) B.I.push(b, b + 1, b + 2, b, b + 2, b + 3); else B.I.push(b, b + 2, b + 1, b, b + 3, b + 2);
}
// a tessellated quad (so the baked light can pool on it): corners P0..P3 (P0->P1 = u, P0->P3 = v)
function tquad(k, mat, P, n, uvOf, step = 0.6, tint = 1) {
  const B = k.bucket(mat), lu = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]), lv = Math.hypot(P[3][0] - P[0][0], P[3][1] - P[0][1], P[3][2] - P[0][2]);
  const nu = Math.max(1, Math.ceil(lu / step)), nv = Math.max(1, Math.ceil(lv / step)), b = B.n, m = TM[mat] ?? 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const s = i / nu, t = j / nv, p = [0, 1, 2].map(c => (P[0][c] * (1 - s) + P[1][c] * s) * (1 - t) + (P[3][c] * (1 - s) + P[2][c] * s) * t), [u, v] = uvOf(p[0], p[1], p[2]);
    B.v(p[0], p[1], p[2], n[0], n[1], n[2], u / m, v / m, typeof tint === 'function' ? tint(p[0], p[1], p[2]) : tint);
  }
  const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], e2 = [P[3][0] - P[0][0], P[3][1] - P[0][1], P[3][2] - P[0][2]];
  const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], flip = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = b + j * (nu + 1) + i, q = p + nu + 1; if (flip) B.I.push(p, q, p + 1, p + 1, q, q + 1); else B.I.push(p, p + 1, q, p + 1, q + 1, q); }
}
// the ground: a height field (light baked per vertex), mat/tint per point
function heightfield(k, mat, x0, z0, x1, z1, step, hf, tf) {
  const B = k.bucket(mat), nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step), b = B.n, m = TM[mat] ?? 1;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * step, z = z0 + j * step, y = hf(x, z), dx = hf(x + 0.3, z) - hf(x - 0.3, z), dz = hf(x, z + 0.3) - hf(x, z - 0.3), l = Math.hypot(dx, 0.6, dz);
    B.v(x, y, z, -dx / l, 0.6 / l, -dz / l, x / m, -z / m, tf(x, z));
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const p = b + j * (nx + 1) + i, q = p + nx + 1; B.I.push(p, q, p + 1, p + 1, q, q + 1); }
}
// a strip laid on the hill along a polyline (the drive, its ruts), ragged edges
function strip(k, mat, pts, w, tint, lift = 0.02, step = 0.6, j = 0.12) {
  const P = [];
  for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let q = 0; q < n; q++) P.push([a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n]); }
  P.push(pts[pts.length - 1]);
  const B = k.bucket(mat), m = TM[mat] ?? 1, base = B.n;
  P.forEach(([x, z], i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
    for (const f of [1, 0.5, 0, -0.5, -1]) { const ww = w / 2 * f * (Math.abs(f) === 1 ? 1 + (k.rand() - 0.5) * j * 2 : 1), px = x + nx * ww, pz = z + nz * ww; B.v(px, groundAt(px, pz) + lift, pz, 0, 1, 0, px / m, -pz / m, tint); }
  });
  for (let i = 0; i + 1 < P.length; i++) for (let c = 0; c < 4; c++) { const a = base + i * 5 + c, b = a + 1, d = a + 5, e = a + 6; B.I.push(a, d, b, b, d, e); }
}
// a soft disc laid on the hill (a puddle, a worn patch)
function disc(k, mat, cx, cz, r, tint, lift = 0.03, sx = 1, sz = 1) {
  if (mat === 'm_puddle') PUDDLES.push([cx, cz, r * sx, r * sz]);
  const B = k.bucket(mat), m = TM[mat] ?? 1, n = 18, b = B.n, ph = k.rand(0, TAU);
  B.v(cx, groundAt(cx, cz) + lift, cz, 0, 1, 0, cx / m, -cz / m, tint);
  for (let i = 0; i < n; i++) { const a = i / n * TAU, rr = r * (0.8 + 0.2 * Math.sin(a * 3 + ph) + 0.1 * Math.sin(a * 5 + ph * 2)), x = cx + Math.cos(a) * rr * sx, z = cz + Math.sin(a) * rr * sz; B.v(x, groundAt(x, z) + lift, z, 0, 1, 0, x / m, -z / m, tint); }
  for (let i = 0; i < n; i++) B.I.push(b, b + 1 + (i + 1) % n, b + 1 + i);
}
// a surface of revolution in a bucket (tree crowns and trunks)
function revolve(k, mat, cx, cy, cz, prof, seg, tint, o = {}) {
  const B = k.bucket(mat), rot = o.rot ?? 0, jit = o.jit, m = TM[mat] ?? 1.5;
  let vacc = 0;
  for (let i = 0; i + 1 < prof.length; i++) {
    const [ra, ya] = prof[i], [rb, yb] = prof[i + 1], dr = rb - ra, dy = yb - ya, l = Math.hypot(dr, dy); if (l < 1e-6) continue;
    const nr = dy / l, ny = -dr / l, base = B.n;
    for (const [r, y, v] of [[ra, ya, vacc], [rb, yb, vacc + l]]) for (let j = 0; j <= seg; j++) { const a = rot + j / seg * TAU, ca = Math.cos(a), sa = Math.sin(a), rr = r * (jit ? jit[j % seg] : 1), lx = (o.lean?.[0] ?? 0) * y, lz = (o.lean?.[1] ?? 0) * y; B.v(cx + ca * rr + lx, cy + y, cz + sa * rr + lz, ca * nr, ny, sa * nr, j / seg * Math.max(0.6, r) * TAU / m, v / m, tint); }
    vacc += l;
    for (let j = 0; j < seg; j++) { const a0 = base + j, a1 = a0 + 1, b0 = base + seg + 1 + j, b1 = b0 + 1; if (ra > 1e-6) B.I.push(a0, b0, a1); if (rb > 1e-6) B.I.push(a1, b0, b1); }
  }
}

// ------------------------------------------------------------------ the house: walls with windows and doors
const WALLS = [];   // for the music's walls-between (and nothing else)
// A wall along x (ax 'x', at z = c) or along z ('z', at x = c), from s0 to s1, y0 up to y1, t thick.
// o.A / o.B: the +z (+x) and -z (-x) faces { mat, tint, wain, wmat, wtint }; o.out: +1 (A) or -1 (B)
// is outdoors; o.ops: openings [{ a, b, y0, y1, win, lit, door: { style, tint, two } }]
function wall(k, ax, c, s0, s1, y0, y1, t, o) {
  const X = ax === 'x', P = (s, y, cc) => X ? [s, y, cc] : [cc, y, s];
  const ops = (o.ops ?? []).filter(q => q.b > s0 && q.a < s1).sort((p, q) => p.a - q.a);
  WALLS.push({ X, c, s0, s1, y0, y1, ops });
  const face = (side, sa, sb, ya, yb) => {
    const S = side > 0 ? o.A : o.B; if (!S || sb - sa < 1e-3 || yb - ya < 1e-3) return;
    const cc = c + side * t / 2, n = X ? [0, 0, side] : [side, 0, 0];
    const uv = X ? (side > 0 ? (x, y) => [x, y] : (x, y) => [-x, y]) : (side > 0 ? (x, y, z) => [-z, y] : (x, y, z) => [z, y]);
    const seg = (mat, tint, a, b) => { if (b - a < 1e-3) return; k.rect(mat, P(sa, a, cc), X ? [sb - sa, 0, 0] : [0, 0, sb - sa], [0, b - a, 0], n, uv, { step: S.step ?? 0.7, tint }); };
    const wy = S.wain ? y0 + S.wain : -1e9;
    if (wy > ya) { seg(S.wmat ?? 'm_oak', S.wtint ?? 1, ya, Math.min(yb, wy)); seg(S.mat, S.tint ?? 1, Math.max(ya, wy), yb); }
    else seg(S.mat, S.tint ?? 1, ya, yb);
  };
  const rev = o.rev ?? 'm_plaster', revT = o.revT ?? 0.9;
  const piece = (sa, sb, ya, yb) => {
    if (sb - sa < 1e-3 || yb - ya < 1e-3) return;
    face(1, sa, sb, ya, yb); face(-1, sa, sb, ya, yb);
    const lo = P(sa, ya, c - t / 2), hi = P(sb, yb, c + t / 2); k.solid(lo[0], lo[1], lo[2], hi[0], hi[1], hi[2]);
  };
  const T = X ? [0, 0, t] : [t, 0, 0];
  const capH = (sa, sb, y, up) => k.rect(rev, P(sa, y, c - t / 2), X ? [sb - sa, 0, 0] : [0, 0, sb - sa], T, [0, up ? 1 : -1, 0], X ? (x, yy, z) => [x, z] : (x, yy, z) => [z, x], { step: 0.6, tint: revT });
  const capV = (s, ya, yb, dir) => k.rect(rev, P(s, ya, c - t / 2), T, [0, yb - ya, 0], X ? [dir, 0, 0] : [0, 0, dir], X ? (x, y, z) => [z, y] : (x, y, z) => [x, y], { step: 0.6, tint: revT });
  let s = s0;
  for (const q of ops) {
    piece(s, q.a, y0, y1);
    if (q.y0 > y0 + 1e-3) { piece(q.a, q.b, y0, q.y0); capH(q.a, q.b, q.y0, true); }
    if (q.y1 < y1 - 1e-3) { piece(q.a, q.b, q.y1, y1); capH(q.a, q.b, q.y1, false); }
    capV(q.a, q.y0, q.y1, 1); capV(q.b, q.y0, q.y1, -1);
    if (q.win) windowIn(k, X, c, t, q, o.out ?? 0, o);
    if (q.door) doorIn(k, X, c, t, q, o);
    s = q.b;
  }
  piece(s, s1, y0, y1);
  // skirting on the inside faces
  // (only the faces you can see, the front and the top, straight into the panelling's bucket: a long
  // board as six faces of the prop atlas cost thousands of triangles once the light was baked along it)
  for (const side of [1, -1]) { const S = side > 0 ? o.A : o.B; if (!S || S.noBase || (o.out ?? 0) === side) continue; const tint = S.base ? [1.02, 0.99, 0.93] : [0.27, 0.18, 0.12]; let s2 = s0; for (const q of [...ops.filter(q => q.door || q.y0 < y0 + 0.05), { a: s1, b: s1 }]) { if (q.a - s2 > 0.05) { trim(k, X, c + side * t / 2, side, s2, q.a, y0, 0.16, 0.022, tint); if (S.rail) trim(k, X, c + side * t / 2, side, s2, q.a, y0 + S.wain - 0.025, 0.05, 0.03, tint); } s2 = q.b; } }
}
// a painted board along a wall's face (skirting, a dado rail): its front and its top, d proud of the face at cc
function trim(k, X, cc, side, s0, s1, y, h, d, tint) {
  const f = cc + side * d, P = (s, yy, c2) => X ? [s, yy, c2] : [c2, yy, s], n = X ? [0, 0, side] : [side, 0, 0], L = s1 - s0, uv = X ? (x, yy) => [x, yy] : (x, yy, z) => [z, yy];
  k.rect('m_plaster', P(s0, y, f), X ? [L, 0, 0] : [0, 0, L], [0, h, 0], n, uv, { step: 2.0, tint });
  k.rect('m_plaster', P(s0, y + h, cc), X ? [L, 0, 0] : [0, 0, L], X ? [0, 0, side * d] : [side * d, 0, 0], [0, 1, 0], uv, { step: 2.0, tint });
}
// quads straight into a geometry for the prop atlas (k.det.add): [[p0, p1, p2, p3], ...], each facing its winding
function quadGeo(quads) {
  const P = [], N = [], U = [];
  for (const q of quads) {
    const [a, b, c, d] = q, e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
    for (const [p, uv] of [[a, [0, 0]], [b, [1, 0]], [c, [1, 1]], [a, [0, 0]], [c, [1, 1]], [d, [0, 1]]]) { P.push(...p); N.push(...n); U.push(...uv); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return g;
}
// a tall sash window: the glass (warm and lit from outside, dark and wet from in), glazing bars, sills, curtains
function windowIn(k, X, c, t, q, out, o) {
  const w = q.b - q.a, h = q.y1 - q.y0, m = (q.a + q.b) / 2, ym = (q.y0 + q.y1) / 2, P = (s, y, cc) => X ? [s, y, cc] : [cc, y, s];
  const pane = (side, mat, glow, flip) => {
    const cc = c + side * 0.012, n = X ? [0, 0, side] : [side, 0, 0], u0 = flip ? 1 : 0, u1 = flip ? 0 : 1;
    quad(k, mat, [P(q.a, q.y0, cc), P(q.b, q.y0, cc), P(q.b, q.y1, cc), P(q.a, q.y1, cc)], n, [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], 1, glow);
  };
  const lit = q.lit !== false && out !== 0;
  if (out) { const cc = c + out * (t / 2 + 0.02), [wx, , wz] = P(m, ym, cc); WINS.push({ x: wx, y: ym, z: wz, nx: X ? 0 : out, nz: X ? out : 0, w, h, lit }); }
  if (out) { pane(out, lit ? 'm_lit' : 'm_pane', lit ? (q.glow ?? 1.15) : 1, out < 0); pane(-out, 'm_pane', 1, out > 0); }
  else { pane(1, 'm_pane', 1, false); pane(-1, 'm_pane', 1, true); }
  // glazing bars and frame (white paint), a meeting rail across the middle
  const fr = (s, y, ww, hh) => k.det.box('paint', 0xe6e0d2, X ? ww : 0.07, hh, X ? 0.07 : ww, { x: X ? s : c, y, z: X ? c : s, b: 0 });
  fr(q.a + 0.03, ym, 0.06, h); fr(q.b - 0.03, ym, 0.06, h); fr(m, q.y0 + 0.03, w, 0.06); fr(m, q.y1 - 0.03, w, 0.06); fr(m, ym, w, 0.07);
  for (const f of [1 / 3, 2 / 3]) fr(q.a + w * f, ym, 0.025, h);
  for (const f of [0.25, 0.75]) fr(m, q.y0 + h * f, w, 0.025);
  // sills and, outside, a stone surround with a keystone
  if (out) {
    windowDress(k, FC, X, c, t, q, out);   // (manor_facade.js: architrave, sill, hood or keystone)
    const ci = c - out * (t / 2 + 0.03);
    k.det.box('wood2', 0x6a4a30, X ? w + 0.1 : 0.08, 0.04, X ? 0.08 : w + 0.1, { x: X ? m : ci, y: q.y0 - 0.02, z: X ? ci : m, b: 0 });
    // curtains, gathered back each side, and a pelmet
    if (o.curtain !== false) {
      const cur = o.curtain ?? 0x6a1a1a, cc = c - out * (t / 2 + 0.07), hh = q.y1 - (o.floorY ?? q.y0 - 0.8) + 0.35;
      for (const e of [-1, 1]) {
        const sA = e < 0 ? q.a - 0.34 : q.b + 0.04, quads = [], rows = Math.max(1, Math.ceil(hh / 1.2)), yb = q.y1 + 0.3 - hh, F = 7, W = 0.3;
        for (let j = 0; j < rows; j++) for (let i = 0; i < F; i++) {
          const y0 = yb + hh * j / rows, y1 = yb + hh * (j + 1) / rows, s0 = sA + W * i / F, s1 = sA + W * (i + 1) / F, d0 = (i & 1) * 0.05, d1 = ((i + 1) & 1) * 0.05;
          const pt = (s, y, dd) => { const cx = cc - out * dd; return X ? [s, y, cx] : [cx, y, s]; };
          quads.push(out * (X ? 1 : -1) > 0 ? [pt(s0, y0, d0), pt(s0, y1, d0), pt(s1, y1, d1), pt(s1, y0, d1)] : [pt(s0, y0, d0), pt(s1, y0, d1), pt(s1, y1, d1), pt(s0, y1, d0)]);
        }
        k.det.add(quadGeo(quads), 'fabric', cur);
      }
      k.det.box('wood2', 0x4a2e1a, X ? w + 0.7 : 0.12, 0.22, X ? 0.12 : w + 0.7, { x: X ? m : cc, y: q.y1 + 0.32, z: X ? cc : m, b: 0 });
    }
  }
}
// a door in an opening: the leaf (or a pair) is real (doors.js); a moulded casing round it both sides
function doorIn(k, X, c, t, q, o) {
  const d = q.door, w = q.b - q.a, h = q.y1 - q.y0, base = X ? 0 : -HP, P = (s, cc) => X ? [s, cc] : [cc, s];
  if (d.two || w > 1.3) {
    const [x0, z0] = P(q.a + 0.005, c), [x1, z1] = P(q.b - 0.005, c), half = w / 2 - 0.008;
    const sd = d.side ?? 1;   // (both leaves the same way: in, for the front door)
    k.door({ x: x0, y: q.y0, z: z0, w: half, h: h - 0.01, base, style: d.style ?? 'grand', tint: d.tint ?? 0xffffff, side: sd, both: true });
    k.door({ x: x1, y: q.y0, z: z1, w: half, h: h - 0.01, base: base + PI, style: d.style ?? 'grand', tint: d.tint ?? 0xffffff, side: -sd, both: true });
  } else { const [x, z] = P(q.a + 0.01, c); k.door({ x, y: q.y0, z, w: w - 0.05, h: h - 0.01, base, style: d.style ?? 'panel', tint: d.tint ?? 0xffffff, side: d.side, both: true }); }   // (they swing both ways: walk into one from either side)
  if (d.casing === false) return;
  const ct = d.casing ?? 0x4a2e1a;
  for (const side of [1, -1]) {
    const cc = c + side * (t / 2 + 0.012), at = (s, y, ww, hh) => k.det.box('wood2', ct, X ? ww : 0.025, hh, X ? 0.025 : ww, { x: X ? s : cc, y, z: X ? cc : s, b: 0 });
    at(q.a - 0.05, q.y0 + h / 2 + 0.04, 0.1, h + 0.08); at(q.b + 0.05, q.y0 + h / 2 + 0.04, 0.1, h + 0.08); at((q.a + q.b) / 2, q.y1 + 0.08, w + 0.26, 0.16);
    if (d.pediment) at((q.a + q.b) / 2, q.y1 + 0.22, w + 0.4, 0.07);
  }
}
const win = (a, w, y0, y1, o = {}) => ({ a: a - w / 2, b: a + w / 2, y0, y1, win: true, ...o });
const door = (a, w, y0, h, d = {}) => ({ a: a - w / 2, b: a + w / 2, y0, y1: y0 + h, door: d });

// ------------------------------------------------------------------ furniture (all built here)
const BAL = [[0.025, 0], [0.03, 0.12], [0.015, 0.3], [0.03, 0.55], [0.015, 0.82], [0.02, 0.9]];   // a baluster's turned profile
const GOLD = 0xc8a04a, BRASS = 0xd0a850, WALNUT = 0x5a3820, MAHOG = 0x5a2618, CANDLE = 0xfff0d8, FLAME = 0xffc070, WARM = 0xffb060;
function candle(k, x, y, z, h = 0.14) {
  k.det.box('plain', CANDLE, 0.02, h, 0.02, { x, y: y + h / 2, z, b: 0 });
  k.det.box('plain', FLAME, 0.012, 0.03, 0.012, { x, y: y + h + 0.016, z, ry: 0.78, b: 0, glow: 4 });
}
function chandelier(k, x, yTop, z, o = {}) {
  const drop = o.drop ?? 1.6, y = yTop - drop, R = o.r ?? 0.7, n = o.n ?? 8, s = o.s ?? 1;
  k.det.box('chrome', BRASS, 0.03, drop - 0.3, 0.03, { x, y: yTop - (drop - 0.3) / 2, z, b: 0 });
  k.det.lathe('chrome', BRASS, [[0, -0.25 * s], [0.05 * s, -0.22 * s], [0.12 * s, -0.08 * s], [0.09 * s, 0.02 * s], [0.05 * s, 0.1 * s], [0.03 * s, 0.3 * s], [0, 0.32 * s]], { x, y, z, seg: 12 });
  for (const ring of o.tiers ?? [[R, 0], [R * 0.55, 0.35 * s]]) {
    const [rr, dy] = ring;
    k.det.torus('chrome', BRASS, rr, 0.012, { x, y: y + dy, z, rx: HP, ts: 24 });
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + dy, cx = x + Math.cos(a) * rr, cz = z + Math.sin(a) * rr;
      k.det.tube('chrome', BRASS, [[x + Math.cos(a) * 0.08, y + dy - 0.05, z + Math.sin(a) * 0.08], [x + Math.cos(a) * rr * 0.6, y + dy - 0.12, z + Math.sin(a) * rr * 0.6], [cx, y + dy + 0.02, cz]], 0.008, { seg: 3, n: 4 });
      k.det.lathe('chrome', BRASS, [[0, 0], [0.035, 0.02], [0, 0.03]], { x: cx, y: y + dy + 0.02, z: cz, seg: 6 });
      candle(k, cx, y + dy + 0.05, cz, 0.12);
      k.det.box('glass', 0xf0f4ff, 0.016, 0.03, 0.016, { x: cx, y: y + dy - 0.06, z: cz, ry: 0.78, b: 0, glow: 1.4 });   // a crystal drop
    }
  }
  for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, rr = R * 0.8; k.det.box('glass', 0xf4f6ff, 0.014, 0.026, 0.014, { x: x + Math.cos(a) * rr, y: y - 0.12 - (i & 1) * 0.06, z: z + Math.sin(a) * rr, ry: 0.78, b: 0, glow: 1.2 }); }
  k.lamp(x, y + 0.05, z, WARM, o.power ?? 6, o.radius ?? 11);
  k.halo(x, y + 0.08, z, 0xffc070, R * 1.6);
}
function sconce(k, x, y, z, nx, nz, o = {}) {
  k.det.box('chrome', BRASS, Math.abs(nz) > 0.5 ? 0.12 : 0.02, 0.22, Math.abs(nx) > 0.5 ? 0.12 : 0.02, { x, y, z, b: 0 });
  for (const e of [-1, 1]) {
    const ox = x + nx * 0.14 + nz * e * 0.11, oz = z + nz * 0.14 - nx * e * 0.11;
    k.det.tube('chrome', BRASS, [[x + nx * 0.02, y - 0.05, z + nz * 0.02], [x + nx * 0.1 + nz * e * 0.06, y - 0.06, z + nz * 0.1 - nx * e * 0.06], [ox, y + 0.02, oz]], 0.007, { seg: 4, n: 5 });
    candle(k, ox, y + 0.03, oz, 0.1);
  }
  if (o.lamp !== false) { k.lamp(x + nx * 0.25, y + 0.15, z + nz * 0.25, WARM, o.power ?? 1.1, o.radius ?? 5.5); k.halo(x + nx * 0.15, y + 0.15, z + nz * 0.15, 0xffc070, 0.35); }
}
function candelabra(k, x, y, z, n = 5, lamp = true) {
  k.det.lathe('chrome', 0xd8d4c8, [[0, 0], [0.08, 0], [0.085, 0.02], [0.03, 0.05], [0.02, 0.25], [0.035, 0.28], [0, 0.3]], { x, y, z, seg: 10 });
  for (let i = 0; i < n; i++) { const a = i / n * TAU, r = i === 0 ? 0 : 0.13; const cx = x + Math.cos(a) * (i ? r : 0), cz = z + Math.sin(a) * (i ? r : 0); if (i) k.det.tube('chrome', 0xd8d4c8, [[x, y + 0.26, z], [x + Math.cos(a) * r * 0.6, y + 0.24, z + Math.sin(a) * r * 0.6], [cx, y + 0.32, cz]], 0.007, { seg: 4, n: 4 }); candle(k, cx, y + (i ? 0.33 : 0.31), cz, 0.16); }
  if (lamp) { k.lamp(x, y + 0.6, z, WARM, 1.3, 5); k.halo(x, y + 0.5, z, 0xffc070, 0.4); }
}
const FIRES = [];
const WINS = [], PUDDLES = [];   // (the rain: every outside window, and the puddles)
// a fireplace in a wall's face: (x, z) where the face is, n = the way into the room, w wide
function fireplace(k, x, y, z, nx, nz, o = {}) {
  const w = o.w ?? 1.9, tx = -nz, tz = nx, P = (a, d) => [x + tx * a + nx * d, z + tz * a + nz * d], mar = o.marble ?? 0xe8e2d8;
  const B = (a, d, ww, hh, dd, yy, skin = 'stone', tint = mar) => { const [px, pz] = P(a, d); k.det.box(skin, tint, Math.abs(tx) * ww + Math.abs(nx) * dd, hh, Math.abs(tz) * ww + Math.abs(nz) * dd, { x: px, y: yy, z: pz, b: 0.006 }); };
  B(0, 0.25, w + 0.4, 0.06, 0.55, y + 0.03, 'stone', 0x8a8478);                              // the hearth
  B(-w / 2 + 0.12, 0.12, 0.24, 1.15, 0.24, y + 0.575); B(w / 2 - 0.12, 0.12, 0.24, 1.15, 0.24, y + 0.575);   // the jambs
  B(0, 0.12, w, 0.28, 0.24, y + 1.29); B(0, 0.2, w + 0.3, 0.06, 0.42, y + 1.46);           // the frieze and the mantel shelf
  B(0, 0.02, w - 0.48, 1.0, 0.04, y + 0.5, 'plain', 0x0c0a08);                              // the firebox's black back
  for (let i = 0; i < 3; i++) { const [lx, lz] = P(-0.3 + i * 0.3, 0.16); k.det.cyl('bark', 0x4a3424, 0.06, 0.55, { x: lx, y: y + 0.12, z: lz, rz: HP, ry: Math.atan2(tz, tx), c: true, seg: 7 }); }
  const [gx, gz] = P(0, 0.12); k.det.box('iron', 0x1a1a1a, Math.abs(tx) * 0.7 + Math.abs(nx) * 0.3, 0.06, Math.abs(tz) * 0.7 + Math.abs(nz) * 0.3, { x: gx, y: y + 0.07, z: gz, b: 0 });
  const [fx, fz] = P(0, 0.2);
  FIRES.push({ x: fx, y: y + 0.12, z: fz, w: w - 0.7, tx, tz });
  const [lx, lz] = P(0, 0.9); k.lamp(lx, y + 0.55, lz, 0xff8a3a, o.power ?? 2.6, o.radius ?? 7); k.halo(fx, y + 0.35, fz, 0xff9040, 0.5);
  const [sx, sz] = P(0, 0.12); k.solid(sx - Math.abs(tx) * (w / 2 + 0.2) - Math.abs(nx) * 0.15, y, sz - Math.abs(tz) * (w / 2 + 0.2) - Math.abs(nz) * 0.15, sx + Math.abs(tx) * (w / 2 + 0.2) + Math.abs(nx) * 0.15, y + 1.5, sz + Math.abs(tz) * (w / 2 + 0.2) + Math.abs(nz) * 0.15, { shadow: false });
  // things on the mantel: candlesticks, a clock
  for (const e of [-1, 1]) { const [cx, cz] = P(e * (w / 2 - 0.15), 0.22); k.det.lathe('chrome', BRASS, [[0, 0], [0.04, 0], [0.012, 0.03], [0.012, 0.2], [0.025, 0.22], [0, 0.22]], { x: cx, y: y + 1.49, z: cz, seg: 8 }); candle(k, cx, y + 1.71, cz, 0.12); }
  if (o.clock !== false) { const [cx, cz] = P(0, 0.2); k.det.box('wood2', WALNUT, Math.abs(tx) * 0.26 + Math.abs(nx) * 0.12, 0.3, Math.abs(tz) * 0.26 + Math.abs(nz) * 0.12, { x: cx, y: y + 1.64, z: cz, b: 0.01 }); const [dx, dz] = P(0, 0.265); k.det.cyl('paper', 0xf0e8d0, 0.07, 0.01, { x: dx, y: y + 1.66, z: dz, rx: HP * Math.abs(nz), rz: -HP * nx, seg: 14 }); }
  return { x: fx, y: y + 0.4, z: fz };
}
// a picture on a wall: (x, y, z) its middle, on the face looking along n; w x h; cell 0..15
function painting(k, cell, x, y, z, nx, nz, w, h) {
  const tx = -nz, tz = nx, e = 0.03, P = (a, b) => [x + tx * a + nx * e, y + b, z + tz * a + nz * e];
  const u0 = (cell % 4) / 4 + 0.004, u1 = (cell % 4 + 1) / 4 - 0.004, v1 = 1 - (cell >> 2) / 4 - 0.004, v0 = 1 - ((cell >> 2) + 1) / 4 + 0.004;
  // the picture's middle stays square: crop to the frame's shape
  const asp = w / h, cu = (u1 - u0), cv = (v1 - v0), uu0 = asp < 1 ? u0 + cu * (1 - asp) / 2 : u0, uu1 = asp < 1 ? u1 - cu * (1 - asp) / 2 : u1, vv0 = asp > 1 ? v0 + cv * (1 - 1 / asp) / 2 : v0, vv1 = asp > 1 ? v1 - cv * (1 - 1 / asp) / 2 : v1;
  tquad(k, 'm_art', [P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2)], [nx, 0, nz], (px, py, pz) => { const a = (px - x) * tx + (pz - z) * tz, b = py - y; return [uu0 + (a / w + 0.5) * (uu1 - uu0), vv0 + (b / h + 0.5) * (vv1 - vv0)]; }, 0.5, 1);
  const fw = 0.09, B = (a, b, ww, hh) => k.det.box('chrome', GOLD, Math.abs(tx) * ww + Math.abs(nx) * 0.06, hh, Math.abs(tz) * ww + Math.abs(nz) * 0.06, { x: x + tx * a + nx * 0.03, y: y + b, z: z + tz * a + nz * 0.03, b: 0.012 });
  B(0, h / 2 + fw / 2, w + fw * 2, fw); B(0, -h / 2 - fw / 2, w + fw * 2, fw); B(-w / 2 - fw / 2, 0, fw, h); B(w / 2 + fw / 2, 0, fw, h);
}
function rug(k, cell, x, y, z, w, d, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, y + 0.012, z - a * s + b * c];
  const u0 = (cell % 2) / 2 + 0.002, v1 = 1 - (cell >> 1) / 2 - 0.002, u1 = u0 + 0.496, v0 = v1 - 0.496;
  tquad(k, 'm_rug', [P(-w / 2, d / 2), P(w / 2, d / 2), P(w / 2, -d / 2), P(-w / 2, -d / 2)], [0, 1, 0], (px, py, pz) => { const a = (px - x) * c - (pz - z) * s, b = (px - x) * s + (pz - z) * c; return [u0 + (a / w + 0.5) * (u1 - u0), v0 + (0.5 - b / d) * (v1 - v0)]; }, 0.5, 1);
  for (const e of [-1, 1]) { const [px, , pz] = P(0, e * (d / 2 + 0.03)); k.det.box('fabric', 0xd8ccb0, w, 0.004, 0.06, { x: px, y: y + 0.014, z: pz, ry, b: 0 }); }
}
// a table: top w (x) by d (z) at height h, turned legs; ry turns it
function table(k, x, y, z, w, d, h, ry = 0, wood = MAHOG, o = {}) {
  const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c];
  k.det.box('wood2', wood, w, 0.045, d, { x, y: y + h - 0.022, z, ry, b: 0.012 });
  k.det.box('wood2', wood, w - 0.12, 0.1, d - 0.12, { x, y: y + h - 0.095, z, ry, b: 0.004 });
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [lx, lz] = P(a * (w / 2 - 0.08), b * (d / 2 - 0.08)); k.det.lathe('wood2', wood, [[0, 0], [0.025, 0], [0.03, 0.08], [0.02, 0.2], [0.035, h * 0.45], [0.022, h * 0.75], [0.03, h - 0.14], [0, h - 0.14]], { x: lx, y, z: lz, seg: 8 }); }
  if (o.solid !== false) { const hw = Math.abs(c) * w / 2 + Math.abs(s) * d / 2, hd = Math.abs(s) * w / 2 + Math.abs(c) * d / 2; k.solid(x - hw, y, z - hd, x + hw, y + h, z + hd, { shadow: o.shadow ?? false }); }
  return { y: y + h };
}
function diningChair(k, x, y, z, ry, fab = 0x7a1a20) {
  const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c];
  k.det.box('wood2', MAHOG, 0.46, 0.05, 0.46, { x, y: y + 0.45, z, ry, b: 0.01 }); k.det.box('plush', fab, 0.42, 0.05, 0.42, { x, y: y + 0.49, z, ry, b: 0.015 });
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [lx, lz] = P(a * 0.2, b * 0.2); k.det.box('wood2', MAHOG, 0.035, 0.45, 0.035, { x: lx, y: y + 0.225, z: lz, ry, b: 0 }); }
  const [bx, bz] = P(0, -0.21); k.det.box('wood2', MAHOG, 0.44, 0.62, 0.04, { x: bx, y: y + 0.78, z: bz, ry, b: 0.01 });
  const [fx, fz] = P(0, -0.185); k.det.box('plush', fab, 0.32, 0.4, 0.02, { x: fx, y: y + 0.76, z: fz, ry, b: 0.01 });
  k.det.box('wood2', MAHOG, 0.5, 0.06, 0.05, { x: bx, y: y + 1.1, z: bz, ry, b: 0.012 });
  k.solid(x - 0.24, y, z - 0.24, x + 0.24, y + 0.5, z + 0.24, { shadow: false });
}
// a deep leather club chair / chesterfield (n seats)
function chesterfield(k, x, y, z, ry, n = 1, col = 0x5a2a18) {
  const W = 0.62 * n + 0.36, c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c], skin = 'vinyl';
  k.det.box(skin, col, W, 0.24, 0.86, { x, y: y + 0.24, z, ry, b: 0.05 });
  for (let i = 0; i < n; i++) { const [cx, cz] = P(-W / 2 + 0.18 + 0.31 + i * 0.62, 0.05); k.det.box(skin, col, 0.6, 0.14, 0.7, { x: cx, y: y + 0.43, z: cz, ry, b: 0.05 }); }
  const [bx, bz] = P(0, -0.33); k.det.box(skin, col, W, 0.5, 0.22, { x: bx, y: y + 0.6, z: bz, ry, b: 0.06 });
  k.det.box(skin, col, W - 0.05, 0.12, 0.26, { x: bx, y: y + 0.84, z: bz, ry, b: 0.06 });
  for (const e of [-1, 1]) { const [ax, az] = P(e * (W / 2 - 0.09), 0.02); k.det.box(skin, col, 0.2, 0.42, 0.84, { x: ax, y: y + 0.46, z: az, ry, b: 0.06 }); k.det.cyl(skin, col, 0.12, 0.84, { x: ax, y: y + 0.66, z: az, rx: HP, ry, c: true, seg: 10 }); }
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [lx, lz] = P(a * (W / 2 - 0.06), b * 0.36); k.det.lathe('wood2', WALNUT, [[0, 0], [0.03, 0], [0.04, 0.06], [0, 0.12]], { x: lx, y, z: lz, seg: 8 }); }
  const hw = Math.abs(c) * W / 2 + Math.abs(s) * 0.44, hd = Math.abs(s) * W / 2 + Math.abs(c) * 0.44; k.solid(x - hw, y, z - hd, x + hw, y + 0.55, z + hd, { shadow: false });
}
function bookcase(k, x, y, z, nx, nz, w, h, o = {}) {
  const tx = -nz, tz = nx, d = 0.36, wood = o.wood ?? WALNUT, P = (a, b) => [x + tx * a + nx * b, z + tz * a + nz * b], r = k.r;
  const B = (a, b, ww, hh, dd, yy, skin = 'wood2', tint = wood) => { const [px, pz] = P(a, b); k.det.box(skin, tint, Math.abs(tx) * ww + Math.abs(nx) * dd, hh, Math.abs(tz) * ww + Math.abs(nz) * dd, { x: px, y: yy, z: pz, b: 0 }); };
  // a book: its spine, and its top where you can look down on it (above eye height you can't); a gilt band
  const pt = (a, b, yy) => { const [px, pz] = P(a, b); return [px, yy, pz]; };
  const book = (a0, a1, f, y0, y1, col) => { const q = [[pt(a1, f, y0), pt(a0, f, y0), pt(a0, f, y1), pt(a1, f, y1)]]; if (y1 - y < 1.5) q.push([pt(a0, f - 0.16, y1), pt(a1, f - 0.16, y1), pt(a1, f, y1), pt(a0, f, y1)]); k.det.add(quadGeo(q), 'wood2', col); };
  const gilt = (a0, a1, f, y0, y1) => k.det.add(quadGeo([[pt(a1, f, y0), pt(a0, f, y0), pt(a0, f, y1), pt(a1, f, y1)]]), 'chrome', GOLD);
  B(0, 0.01, w, h, 0.02, y + h / 2); B(-w / 2, d / 2, 0.04, h, d, y + h / 2); B(w / 2, d / 2, 0.04, h, d, y + h / 2); B(0, d / 2 + 0.02, w + 0.12, 0.08, d + 0.06, y + h + 0.04);
  const bays = Math.max(1, Math.round(w / 0.9)), bw = w / bays, shelves = Math.max(3, Math.floor((h - 0.2) / 0.36));
  for (let i = 1; i < bays; i++) B(-w / 2 + i * bw, d / 2, 0.035, h, d, y + h / 2);
  const COLS = [0x5a1a14, 0x1a3a24, 0x2a2440, 0x6a4a20, 0x3a1a10, 0x1a2a3a, 0x7a6a50, 0x4a1a2a, 0x2a2a22];
  for (let j = 0; j <= shelves; j++) {
    const sy = y + 0.1 + j * (h - 0.2) / shelves; B(0, d / 2, w, 0.03, d, sy);
    if (j === shelves) break;
    for (let i = 0; i < bays; i++) {
      let a = -w / 2 + i * bw + 0.04; const end = a + bw - 0.08;
      while (a < end - 0.04) {
        if (r() < 0.06) { a += 0.1 + r() * 0.15; continue; }
        const bt = 0.025 + r() * 0.035, bh = 0.2 + r() * 0.1, bd = 0.17 + r() * 0.08; if (a + bt > end) break;
        book(a, a + bt, 0.04 + bd, sy + 0.015, sy + 0.015 + bh, COLS[(r() * COLS.length) | 0]);
        if (r() < 0.12) gilt(a + bt * 0.2, a + bt * 0.8, 0.04 + bd + 0.002, sy + 0.015 + bh * 0.75 - 0.006, sy + 0.015 + bh * 0.75 + 0.006);
        a += bt + 0.002;
      }
    }
  }
  const [s0x, s0z] = P(-w / 2, 0), [s1x, s1z] = P(w / 2, d); k.solid(Math.min(s0x, s1x), y, Math.min(s0z, s1z), Math.max(s0x, s1x), y + h, Math.max(s0z, s1z), { shadow: false });   // (it mustn't shade its own books)
}
function grandfatherClock(k, x, y, z, ry) {
  const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c], wood = MAHOG;
  k.det.box('wood2', wood, 0.56, 0.4, 0.32, { x, y: y + 0.2, z, ry, b: 0.01 });
  k.det.box('wood2', wood, 0.44, 1.2, 0.26, { x, y: y + 1.0, z, ry, b: 0.01 });
  const [gx, gz] = P(0, 0.131); k.det.box('glass', 0x2a2014, 0.2, 0.8, 0.005, { x: gx, y: y + 1.0, z: gz, ry, b: 0 });
  k.det.box('wood2', wood, 0.54, 0.5, 0.3, { x, y: y + 1.85, z, ry, b: 0.01 });
  const [hx, hz] = P(0, 0); k.det.box('wood2', wood, 0.6, 0.1, 0.34, { x: hx, y: y + 2.15, z: hz, ry, b: 0.01 });
  for (const e of [-1, 0, 1]) { const [fx, fz] = P(e * 0.22, 0); k.det.sphere('chrome', BRASS, 0.035, { x: fx, y: y + 2.24, z: fz, ws: 6, hs: 4 }); }
  const [dx, dz] = P(0, 0.152); k.det.cyl('paper', 0xf2ead2, 0.16, 0.01, { x: dx, y: y + 1.85, z: dz, rx: HP, ry, c: true, seg: 20 });
  const [rx, rz] = P(0, 0.155); k.det.torus('chrome', BRASS, 0.165, 0.01, { x: rx, y: y + 1.85, z: rz, ry, ts: 20 });
  const [nx2, nz2] = P(0, 0.162); k.det.box('iron', 0x111111, 0.012, 0.11, 0.004, { x: nx2, y: y + 1.89, z: nz2, ry, rz: 0.5, b: 0 }); k.det.box('iron', 0x111111, 0.01, 0.075, 0.004, { x: nx2, y: y + 1.87, z: nz2, ry, rz: -1.9, b: 0 });
  const [px, pz] = P(0, 0.1); k.det.box('chrome', BRASS, 0.012, 0.55, 0.01, { x: px, y: y + 1.05, z: pz, ry, b: 0 }); k.det.cyl('chrome', BRASS, 0.06, 0.012, { x: px, y: y + 0.76, z: pz, rx: HP, ry, c: true, seg: 14 });
  k.solid(x - 0.3, y, z - 0.3, x + 0.3, y + 2.3, z + 0.3, { shadow: false });
}
function grandPiano(k, x, y, z, ry) {
  const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c];
  // the case outline (keys along local -z), a curve round the tail
  const pts = [[-0.74, -0.75], [0.74, -0.75], [0.74, 0.2], [0.6, 0.6], [0.3, 0.8], [0.15, 1.15], [-0.1, 1.35], [-0.55, 1.4], [-0.74, 1.2]];
  k.det.ext('enamel', 0x0a0a0c, pts.map(([a, b]) => [a, -b]), 0.34, { rx: -HP, ry, x, y: y + 0.62, z });
  k.det.ext('enamel', 0x0a0a0c, pts.map(([a, b]) => [a, -b]), 0.02, { rx: -HP - 0.62, ry, x: P(0, 1.4)[0], y: y + 0.98, z: P(0, 1.4)[1], sx: 0.98 });
  const [kx, kz] = P(0, -0.86); k.det.box('plain', 0xf0ece0, 1.4, 0.03, 0.16, { x: kx, y: y + 0.76, z: kz, ry, b: 0.002 });
  for (let i = 0; i < 36; i++) { const o = [1, 3, 6, 8, 10][i % 5]; const [bx, bz] = P(-0.66 + i * 0.038, -0.83); if (i % 7 === 2 || i % 7 === 6) continue; k.det.box('plain', 0x0c0c0c, 0.018, 0.02, 0.09, { x: bx, y: y + 0.785, z: bz, ry, b: 0.002 }); }
  k.det.box('enamel', 0x0a0a0c, 1.5, 0.12, 0.2, { x: P(0, -0.84)[0], y: y + 0.69, z: P(0, -0.84)[1], ry, b: 0.01 });
  for (const [a, b] of [[-0.65, -0.65], [0.65, -0.65], [-0.4, 1.2]]) { const [lx, lz] = P(a, b); k.det.lathe('enamel', 0x0a0a0c, [[0, 0], [0.05, 0], [0.04, 0.1], [0.06, 0.3], [0.045, 0.55], [0, 0.62]], { x: lx, y, z: lz, seg: 10 }); }
  const [sx, sz] = P(0, -1.35); k.det.box('vinyl', 0x101010, 0.8, 0.08, 0.36, { x: sx, y: y + 0.5, z: sz, ry, b: 0.02 }); for (const e of [-1, 1]) for (const f of [-1, 1]) { const [lx, lz] = P(e * 0.35, -1.35 + f * 0.14); k.det.box('enamel', 0x0a0a0c, 0.04, 0.46, 0.04, { x: lx, y: y + 0.23, z: lz, ry, b: 0 }); }
  const hw = 0.9, hd = 1.0; const [cx, cz] = P(0, 0.3); k.solid(cx - hw, y, cz - hd, cx + hw, y + 1.0, cz + hd, { shadow: false });
}
// the gramophone: a walnut cabinet, the turntable (the record is its own mesh, it turns), a big brass horn
function gramophone(k, x, y, z, ry) {
  const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c];
  table(k, x, y, z, 0.7, 0.55, 0.78, ry, WALNUT);
  const yt = y + 0.78; k.det.box('wood2', 0x6a4022, 0.46, 0.22, 0.46, { x, y: yt + 0.11, z, ry, b: 0.012 });
  k.det.box('chrome', BRASS, 0.42, 0.006, 0.42, { x, y: yt + 0.222, z, ry, b: 0 });
  const [cx, cz] = P(0.17, 0.17); k.det.box('chrome', BRASS, 0.02, 0.02, 0.06, { x: cx + c * 0.04, y: yt + 0.13, z: cz - s * 0.04, ry, b: 0 });   // the crank
  // the horn: a tone arm from the back, up and over, to a great flared bell
  const [ax, az] = P(0.15, -0.16), [bx, bz] = P(0.05, -0.42), [hx, hz] = P(-0.08, -0.62);
  k.det.tube('chrome', BRASS, [[ax, yt + 0.24, az], [ax, yt + 0.36, az], [bx, yt + 0.5, bz], [hx, yt + 0.62, hz]], 0.03, { seg: 10, n: 12 });
  const [tx, tz] = P(0.15, -0.12); k.det.tube('chrome', BRASS, [[tx, yt + 0.25, tz], [tx - c * 0.05 + s * 0.12, yt + 0.27, tz + s * 0.05 + c * 0.12], [x + c * 0.04 + s * 0.06, yt + 0.25, z - s * 0.04 + c * 0.06]], 0.008, { seg: 5, n: 6 });
  const prof = []; for (let i = 0; i <= 10; i++) { const t = i / 10; prof.push([0.035 + Math.pow(t, 2.6) * 0.33, t * 0.62]); }
  const bell = [...prof, [prof[10][0] - 0.01, 0.6]];
  // the bell opens towards the room (local +z, up a little)
  k.det.lathe('chrome', 0xd8a848, bell, { x: hx, y: yt + 0.62, z: hz, seg: 20, rx: 1.0, ry, ord: 'YXZ' });
  k.lamp(x + s * 0.3, yt + 0.5, z + c * 0.3, WARM, 0.5, 3);
}
function bed(k, x, y, z, ry, o = {}) {
  const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c], W = o.w ?? 1.8, L = 2.2, wood = o.wood ?? MAHOG, cov = o.cover ?? 0x6a1a24;
  k.det.box('wood2', wood, W, 0.3, L, { x, y: y + 0.3, z, ry, b: 0.01 });
  k.det.box('fabric', 0xe8e0d0, W - 0.1, 0.22, L - 0.12, { x, y: y + 0.56, z, ry, b: 0.04 });
  const [qx, qz] = P(0, 0.2); k.det.box('quilt', cov, W - 0.02, 0.1, L - 0.5, { x: qx, y: y + 0.66, z: qz, ry, b: 0.04 });
  for (const e of [-1, 1]) { const [px, pz] = P(e * W * 0.24, -L / 2 + 0.3); k.det.box('fabric', 0xf2eee4, W * 0.44, 0.16, 0.42, { x: px, y: y + 0.74, z: pz, ry, b: 0.06 }); }
  const [hx, hz] = P(0, -L / 2 + 0.04); k.det.box('wood2', wood, W, 1.2, 0.07, { x: hx, y: y + 0.9, z: hz, ry, b: 0.01 });
  const [fx, fz] = P(0, L / 2 - 0.04); k.det.box('wood2', wood, W, 0.6, 0.06, { x: fx, y: y + 0.55, z: fz, ry, b: 0.01 });
  if (o.posts !== false) {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [lx, lz] = P(a * (W / 2 - 0.03), b * (L / 2 - 0.03)); k.det.lathe('wood2', wood, [[0, 0], [0.06, 0], [0.05, 0.4], [0.035, 0.6], [0.045, 1.2], [0.025, 2.0], [0.03, 2.35], [0, 2.4]], { x: lx, y, z: lz, seg: 8 }); }
    k.det.box('fabric', cov, W + 0.1, 0.25, L + 0.1, { x, y: y + 2.3, z, ry, b: 0.02 });
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [lx, lz] = P(a * (W / 2 + 0.02), b * (L / 2 - 0.15)); k.det.box('fabric', cov, 0.14, 2.0, 0.22, { x: lx, y: y + 1.25, z: lz, ry, b: 0.03 }); }
  }
  const hw = Math.abs(c) * W / 2 + Math.abs(s) * L / 2, hd = Math.abs(s) * W / 2 + Math.abs(c) * L / 2; k.solid(x - hw, y, z - hd, x + hw, y + 0.7, z + hd, { shadow: false });
}
function cabinet(k, x, y, z, ry, w = 1.2, h = 0.9, d = 0.5, wood = WALNUT) {
  const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c];
  k.det.box('wood2', wood, w, h, d, { x, y: y + h / 2, z, ry, b: 0.012 });
  k.det.box('wood2', wood, w + 0.06, 0.04, d + 0.05, { x, y: y + h + 0.02, z, ry, b: 0.008 });
  const rows = Math.max(1, Math.round(h / 0.3));
  for (let i = 0; i < rows; i++) for (const e of w > 0.9 ? [-0.25, 0.25] : [0]) { const [hx, hz] = P(e * w, d / 2 + 0.01); k.det.sphere('chrome', BRASS, 0.016, { x: hx, y: y + h * (i + 0.6) / rows, z: hz, ws: 6, hs: 4 }); const [lx, lz] = P(e * w, d / 2 + 0.002); k.det.box('wood2', 0x2a1a0c, w * 0.42, 0.006, 0.004, { x: lx, y: y + h * (i + 1) / rows - 0.01, z: lz, ry, b: 0 }); }
  const hw = Math.abs(c) * w / 2 + Math.abs(s) * d / 2, hd = Math.abs(s) * w / 2 + Math.abs(c) * d / 2; k.solid(x - hw, y, z - hd, x + hw, y + h, z + hd, { shadow: false });
}
function wingChair(k, x, y, z, ry, col = 0x2a4a3a) {
  const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c];
  k.det.box('plush', col, 0.78, 0.3, 0.76, { x, y: y + 0.3, z, ry, b: 0.04 });
  const [bx, bz] = P(0, -0.32); k.det.box('plush', col, 0.74, 0.8, 0.16, { x: bx, y: y + 0.85, z: bz, ry, b: 0.05 });
  for (const e of [-1, 1]) { const [ax, az] = P(e * 0.34, 0); k.det.box('plush', col, 0.12, 0.26, 0.7, { x: ax, y: y + 0.56, z: az, ry, b: 0.04 }); const [wx, wz] = P(e * 0.34, -0.22); k.det.box('plush', col, 0.1, 0.5, 0.3, { x: wx, y: y + 0.95, z: wz, ry, b: 0.04 }); }
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [lx, lz] = P(a * 0.32, b * 0.3); k.det.lathe('wood2', WALNUT, [[0, 0], [0.025, 0], [0.03, 0.06], [0, 0.15]], { x: lx, y, z: lz, seg: 8 }); }
  k.solid(x - 0.4, y, z - 0.4, x + 0.4, y + 0.5, z + 0.4, { shadow: false });
}
function plant(k, x, y, z, s = 1) {
  k.det.lathe('enamel', 0x2a4a5a, [[0, 0], [0.16, 0], [0.2, 0.3], [0.22, 0.34], [0, 0.34]], { x, y, z, seg: 12 });
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + k.rand(0, 0.5), l = (0.5 + k.rand(0, 0.4)) * s; k.det.tube('plain', 0x2a4a22, [[x, y + 0.3, z], [x + Math.cos(a) * l * 0.4, y + 0.3 + l * 0.9, z + Math.sin(a) * l * 0.4], [x + Math.cos(a) * l * 0.8, y + 0.3 + l * 0.7, z + Math.sin(a) * l * 0.8]], 0.02, { seg: 3, n: 5 }); }
}

// ------------------------------------------------------------------ the outside
// a tree: drawn by manor_trees.js (instanced, swaying, lit in the shader); here only its place and its trunk's solid
const TREES = [];
function tree(k, x, z, s, kind) {
  const y = groundAt(x, z), rb = (kind === 'pine' ? 0.24 : 0.4) * s;
  TREES.push({ x, y, z, s, kind, ry: k.rand(0, TAU) });
  k.solid(x - rb, 0, z - rb, x + rb, y + 5, z + rb, { shadow: false });
}
function lampPost(k, x, z, on, o = {}) {
  const y = groundAt(x, z), lean = o.lean ?? 0, la = o.la ?? 0, top = 3.3;
  const lx = x + Math.sin(lean) * Math.cos(la) * top, lz = z + Math.sin(lean) * Math.sin(la) * top, ly = y + Math.cos(lean) * top;
  k.det.lathe('iron', 0x1a1a1a, [[0, 0], [0.16, 0], [0.16, 0.08], [0.1, 0.14], [0.08, 0.5], [0.055, 0.6], [0.05, 2.9], [0.07, 3.0], [0, 3.0]], { x, y, z, seg: 10, rz: Math.sin(la) * lean, rx: -Math.cos(la) * lean });
  // the lantern: a little glass house on top
  k.det.box('iron', 0x161616, 0.32, 0.03, 0.32, { x: lx, y: ly, z: lz, b: 0.004 });
  k.det.box(on ? 'plain' : 'glass', on ? 0xffd8a0 : 0x1a2028, 0.26, 0.38, 0.26, { x: lx, y: ly + 0.2, z: lz, b: 0.004, glow: on ? 2.2 : 0 });
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.det.box('iron', 0x161616, 0.025, 0.42, 0.025, { x: lx + a * 0.14, y: ly + 0.2, z: lz + b * 0.14, b: 0 });
  k.det.lathe('iron', 0x161616, [[0, 0], [0.24, 0], [0.12, 0.14], [0.03, 0.22], [0.03, 0.3], [0, 0.32]], { x: lx, y: ly + 0.4, z: lz, seg: 4, rot: PI / 4 });
  if (on) { k.lamp(lx, ly + 0.2, lz, 0xffb468, o.power ?? 2.4, o.radius ?? 9); k.halo(lx, ly + 0.2, lz, 0xffc880, 0.9); }
  k.solid(x - 0.12, 0, z - 0.12, x + 0.12, y + 2.8, z + 0.12, { shadow: false });
}

// ------------------------------------------------------------------ the map
const DRIVE = [[0, 41], [0, 37.5], [-1.5, 33], [-5.5, 28], [-7, 23], [-5, 18], [0.5, 13.5], [5, 9.5], [5.5, 5.5], [3.8, 2.4]];
const ROOM = {
  foyer: { mat: 'm_damask', tint: [0.84, 0.78, 0.62], wain: 1.15, rail: true },
  library: { mat: 'm_damask', tint: [0.3, 0.46, 0.34], wain: 1.0, rail: true },
  dining: { mat: 'm_damask', tint: [0.62, 0.14, 0.12], wain: 1.0, rail: true },
  ballroom: { mat: 'm_damask', tint: [0.94, 0.9, 0.8], wain: 1.2, wtint: [1.35, 1.3, 1.2], rail: true, base: 0xe8e0d0 },
  rear: { mat: 'm_damask', tint: [0.46, 0.56, 0.6], wain: 1.0, rail: true },
  kitchen: { mat: 'm_plaster', tint: [0.88, 0.85, 0.76], wain: 1.3, wmat: 'm_plaster', wtint: [0.6, 0.66, 0.6] },
  corridor: { mat: 'm_damask', tint: [0.56, 0.2, 0.16], wain: 1.0, rail: true },
  master: { mat: 'm_damask', tint: [0.34, 0.4, 0.6], wain: 0.95, rail: true },
  study: { mat: 'm_damask', tint: [0.46, 0.32, 0.2], wain: 1.2, rail: true },
  bed2: { mat: 'm_damask', tint: [0.6, 0.5, 0.64], wain: 0.95, rail: true },
  bed3: { mat: 'm_damask', tint: [0.42, 0.54, 0.42], wain: 0.95, rail: true },
  sitting: { mat: 'm_damask', tint: [0.72, 0.56, 0.32], wain: 1.0, rail: true },
  attic: { mat: 'm_plaster', tint: [0.72, 0.68, 0.6] },
  attic2: { mat: 'm_damask', tint: [0.5, 0.46, 0.4], wain: 0.9 },
  tower: { mat: 'm_damask', tint: [0.3, 0.24, 0.4], wain: 0.9, rail: true },
};
const OUT = { mat: 'm_ashlar', tint: 1, noBase: true, step: 1.0 };
const CHIMNEYS = [[-17.3, -12.6], [-6.3, -22.8], [12, -25.6], [-17.3, -21], [17.3, -12.5]];
// what manor_facade.js needs from here
const FC = { F0, F1, F2, EAVE, RISE, KIT_TOP, E, tquad: (...a) => tquad(...a), chimneys: CHIMNEYS };
const def = {
  key: 'manor', name: 'Ravenscourt Manor', short: 'Manor',
  blurb: 'Near midnight in a thunderstorm in the mountains: run up the muddy drive to the only lit house for miles. Inside, a waltz on the gramophone.',
  half: H, ceil: 26, wallH: 26,
  bg: 0x07090f, fog: [0x07090f, 14, 88],
  hemi: [0x56648a, 0x1a1a1e, 0.75], sun: [0x8a98c0, 0.22],
  amb: null, verb: { secs: 1.4, wet: 0.12, damp: 0.6 },
  song: () => ({ stop() { } }),   // (no music track here: only the gramophone, inside)
  playerStart: START,
  dummySpots: [[-3, 30], [3, 30], [-6, 25], [5, 26]],
  survivalSpots: [[-8, 33], [8, 33], [-14, 31], [14, 31], [0, 33]],
  // no weapons table here (Atlas: new maps get none): main.js's BARE set lists the manor (no table, tools,
  // balls, grenades or test dummies)
  groundAt,
  shot: { pos: [-6.5, 2.0, 31], look: [1, 9, -14] },
  build(k) { build(k); },
  fx: () => FX,   // (for testing: this visit's storm and moving parts)
  attach(ctx) { attach(ctx); },
  frame(t, dt) { frame(t, dt); },
};
export default def;

let FX = null;   // this visit's moving parts (made in build, run in frame)
let PIANO = null;   // the playable grand piano in the ballroom
function build(k) {
  WALLS.length = 0; FIRES.length = 0; WINS.length = 0; PUDDLES.length = 0; TREES.length = 0;
  const R = (a, b) => k.rand(a, b);
  k.amb = [0x3a4866, 0.16]; k.itemRef = 0.7;
  k.lightCell = 1.0; k.lightYs = [0.4, 1.4, 2.6, F0 + 0.4, F0 + 1.3, F1 + 0.4, F1 + 1.3, F2 + 0.4, F2 + 1.3, F3 + 1];
  k.reserve(START[0], START[1], 0.8);

  // ------------------------------------------------ the hill: physics steps, the ground you see
  {
    const s = 0.15, n = Math.round(E / s);
    for (let i = 0; i < n; i++) {
      const zHi = i === 0 ? 34 : zAt(i * s), zLo = i === n - 1 ? -H - 1 : zAt((i + 1) * s), top = i === n - 1 ? E : (i + 0.5) * s + 0.02;
      const b = k.solid(-H - 1, 0, zLo, H + 1, top, zHi, { shadow: false }); b.ground = true;
    }
    for (const r of [MAIN, KITCH, TERR]) { const b = k.solid(r[0], 0, r[1], r[2], F0, r[3], { shadow: false }); b.ground = true; }
  }
  const edge = (x, z) => Math.max(0, Math.abs(x) - H, Math.abs(z) - H);
  const hill = (x, z) => { const e = edge(x, z), nn = fbm(((x * 0.013) % 1 + 1) % 1, ((z * 0.013) % 1 + 1) % 1, 3, 3); return hz(clamp(z, -60, 60)) + e * (0.35 + nn * 0.4) + (e > 0 ? nn * 4 * Math.min(1, e / 20) : 0); };
  heightfield(k, 'm_turf', -H, -H, H, H, 1, (x, z) => hz(z) + (houseFloor(x, z) ? -0.05 : 0), (x, z) => { const nn = fbm(((x * 0.05) % 1 + 1) % 1, ((z * 0.05) % 1 + 1) % 1, 3, 3); return [0.85 + nn * 0.3, 0.85 + nn * 0.3, 0.85 + nn * 0.3]; });
  for (const [x0, z0, x1, z1] of [[-130, -130, 130, -H], [-130, H, 130, 130], [-130, -H, -H, H], [H, -H, 130, H]]) heightfield(k, 'm_turf', x0, z0, x1, z1, 6, hill, () => 0.7);
  // the drive, its ruts and its puddles; the forecourt's gravel round a fountain
  strip(k, 'm_mud', DRIVE, 4.2, 1, 0.03, 0.6, 0.15);
  for (const off of [-0.75, 0.75]) strip(k, 'm_mud', DRIVE.map(([x, z], i, a) => { const b = a[Math.min(a.length - 1, i + 1)], c = a[Math.max(0, i - 1)], dx = b[0] - c[0], dz = b[1] - c[1], l = Math.hypot(dx, dz) || 1; return [x - dz / l * off, z + dx / l * off]; }), 0.42, [0.62, 0.58, 0.55], 0.04, 0.6, 0.3);
  for (let i = 0; i < 22; i++) { const t = R(0, DRIVE.length - 1.01), j = Math.floor(t), f = t - j, x = DRIVE[j][0] + (DRIVE[j + 1][0] - DRIVE[j][0]) * f + R(-1.3, 1.3), z = DRIVE[j][1] + (DRIVE[j + 1][1] - DRIVE[j][1]) * f + R(-1, 1); disc(k, 'm_puddle', x, z, R(0.35, 1.1), 1, 0.05, R(0.7, 1.4), R(0.7, 1.4)); }
  disc(k, 'm_grav', 0, -0.8, 8.6, 1, 0.035, 1.25, 0.82);
  // the fountain in the middle of the turning circle
  {
    const fx = 0, fz = -0.6, y = E;
    k.det.lathe('stone', 0x8a8478, [[0, 0], [2.3, 0], [2.3, 0.55], [2.12, 0.6], [2.1, 0.12], [0, 0.12]], { x: fx, y, z: fz, seg: 28 });
    k.det.cyl('plain', 0x10141a, 2.1, 0.44, { x: fx, y, z: fz, seg: 28 });
    k.det.lathe('stone', 0x9a9488, [[0, 0], [0.28, 0], [0.22, 0.4], [0.16, 1.2], [0.9, 1.3], [0.92, 1.42], [0.1, 1.5], [0.12, 2.1], [0.32, 2.2], [0, 2.5]], { x: fx, y, z: fz, seg: 16 });
    k.solid(fx - 2.3, 0, fz - 1.6, fx + 2.3, y + 0.6, fz + 1.6); k.solid(fx - 1.6, 0, fz - 2.3, fx + 1.6, y + 0.6, fz + 2.3);
  }
  // the gates, the wall and railings along the bottom of the grounds
  {
    const z = 36, y = 0;
    for (const e of [-1, 1]) {
      const px = e * 2.75; k.det.box('stone', 0x8a8476, 0.8, 2.7, 0.8, { x: px, y: 1.35, z, b: 0.01 }); k.det.box('stone', 0x9a9486, 0.96, 0.16, 0.96, { x: px, y: 2.78, z, b: 0.01 }); k.det.sphere('stone', 0x9a9486, 0.28, { x: px, y: 3.08, z, ws: 10, hs: 8 });
      k.solid(px - 0.4, 0, z - 0.4, px + 0.4, 2.86, z + 0.4);
      const x0 = e * 3.15, x1 = e * H; k.det.box('stone', 0x7a766c, Math.abs(x1 - x0), 0.6, 0.45, { x: (x0 + x1) / 2, y: 0.3, z, b: 0.01 });
      { const q = [], h = 0.01; for (let x = Math.min(x0, x1) + 0.1; x < Math.max(x0, x1); x += 0.2) {   // (open-ended square pales and a flat spearhead, in one go)
        const ya = 0.6, yb = 1.9; q.push([[x - h, ya, z + h], [x + h, ya, z + h], [x + h, yb, z + h], [x - h, yb, z + h]], [[x + h, ya, z - h], [x - h, ya, z - h], [x - h, yb, z - h], [x + h, yb, z - h]], [[x + h, ya, z + h], [x + h, ya, z - h], [x + h, yb, z - h], [x + h, yb, z + h]], [[x - h, ya, z - h], [x - h, ya, z + h], [x - h, yb, z + h], [x - h, yb, z - h]]);
        for (const f of [h, -h]) { const d = [[x, 1.885, z + f], [x + 0.028, 1.94, z + f], [x, 1.995, z + f], [x - 0.028, 1.94, z + f]]; q.push(f > 0 ? d : [d[0], d[3], d[2], d[1]]); }
      } k.det.add(quadGeo(q), 'iron', 0x161616); }
      for (const yy of [0.75, 1.75]) k.det.box('iron', 0x161616, Math.abs(x1 - x0), 0.03, 0.03, { x: (x0 + x1) / 2, y: yy, z, b: 0 });
      k.solid(Math.min(x0, x1), 0, z - 0.25, Math.max(x0, x1), 1.95, z + 0.25);
      // a lantern on the right pier, the left one dead
      if (e > 0) { k.det.box('plain', 0xffd8a0, 0.2, 0.3, 0.2, { x: px, y: 3.52, z, glow: 2.2 }); k.det.lathe('iron', 0x161616, [[0, 0], [0.18, 0], [0.08, 0.12], [0, 0.18]], { x: px, y: 3.67, z, seg: 4 }); k.lamp(px, 3.5, z + 0.3, 0xffb468, 2.0, 8); k.halo(px, 3.52, z, 0xffc880, 0.7); }
      else { k.det.box('glass', 0x1a2028, 0.2, 0.3, 0.2, { x: px, y: 3.52, z }); }
    }
    // the iron gates themselves (real, heavy, shut)
    k.door({ x: -2.33, y: 0, z, w: 2.31, h: 2.2, base: 0, style: 'gate', tint: 0xffffff, side: 1, both: true });   // (they swing in, up the drive)
    k.door({ x: 2.33, y: 0, z, w: 2.31, h: 2.2, base: PI, style: 'gate', tint: 0xffffff, side: -1, both: true });
  }
  // lamp posts up the drive (some still lit, one leaning, dead)
  [[2.2, 31, true], [-9.2, 24.5, false, 0.22, 2.5], [-2.8, 16.5, true], [7.6, 9.5, false], [7.2, 3, true], [-7.2, 3, true]].forEach(([x, z, on, lean, la]) => lampPost(k, x, z, on, { lean, la }));
  // trees: old oaks and dark pines over the whole hillside, kept off the drive and the house
  {
    const nearDrive = (x, z) => { for (let i = 0; i + 1 < DRIVE.length; i++) { const [a, b] = [DRIVE[i], DRIVE[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < 4.2) return true; } return false; };
    const clear = (x, z) => nearDrive(x, z) || inR([-31, -34, 22, 6], x, z) || Math.hypot(x, z - 38.6) < 4 || Math.abs(z - 36) < 1.8 || Math.hypot(x, z + 0.8) < 10;
    for (let z = -H + 2; z < H - 1; z += 4.6) for (let x = -H + 2; x < H - 1; x += 4.6) {
      const px = x + R(-1.6, 1.6), pz = z + R(-1.6, 1.6); if (clear(px, pz) || k.rand() < 0.42) continue;
      tree(k, px, pz, R(0.8, 1.2), k.rand() < 0.55 ? 'pine' : 'oak');
    }
  }

  // ------------------------------------------------ the house
  const ext = (ax, c, s0, s1, y0, y1, out, inSpec, ops, o = {}) => wall(k, ax, c, s0, s1, y0, y1, 0.36, { A: out > 0 ? OUT : inSpec, B: out > 0 ? inSpec : OUT, out, ops, rev: 'm_plaster', curtain: o.curtain, floorY: y0, ...o });
  const int = (ax, c, s0, s1, y0, y1, A, B, ops, o = {}) => wall(k, ax, c, s0, s1, y0, y1, 0.2, { A, B, out: 0, ops, rev: 'm_plaster', ...o });
  const W0 = (a, w = 1.25, o = {}) => win(a, w, F0 + 0.75, F0 + 3.55, { key: true, ...o }), W1 = (a, w = 1.15, o = {}) => win(a, w, F1 + 0.6, F1 + 3.0, o), W2 = (a, w = 1.0, o = {}) => win(a, w, F2 + 0.6, F2 + 2.5, o);
  // ground floor (F0 .. F1)
  ext('x', -8, -18, -6, F0, F1, 1, ROOM.library, [W0(-15.4), W0(-12), W0(-8.6)], { curtain: 0x1e3a28 });
  ext('x', -8, -6, 6, F0, F1, 1, ROOM.foyer, [W0(-3.4, 1.1), W0(3.4, 1.1), door(0, 2.0, F0, 3.1, { style: 'grand', two: true, pediment: true, casing: 0x3a2414 })], { curtain: 0x5a1a14 });
  ext('x', -8, 6, 18, F0, F1, 1, ROOM.ballroom, [W0(8.6), W0(12), W0(15.4)], { curtain: 0x6a5020 });
  ext('x', -26, -18, -6, F0, F1, -1, ROOM.dining, [W0(-15), W0(-9.2)], { curtain: 0x3a0e0c });
  ext('x', -26, -6, 6, F0, F1, -1, ROOM.rear, [W0(-3.6, 1.1), W0(3.6, 1.1), door(0, 1.8, F0, 3.0, { style: 'glass', two: true, casing: 0xe0d8c8 })], { curtain: 0x2a3a4a });
  ext('x', -26, 6, 18, F0, F1, -1, ROOM.ballroom, [W0(8.6), W0(15.4)], { curtain: 0x6a5020 });
  ext('z', -18, -14, -8, F0, F1, -1, ROOM.library, [W0(-9.8, 1.15)], { curtain: 0x1e3a28 });
  int('z', -18, -17, -14, F0, F1, ROOM.library, ROOM.kitchen, []);
  int('z', -18, -26, -17, F0, F1, ROOM.dining, ROOM.kitchen, [door(-21.6, 1.0, F0, 2.4, { style: 'panel', tint: 0xd8c8b0 })]);
  ext('z', 18, -26, -8, F0, F1, 1, ROOM.ballroom, [W0(-11), W0(-14), W0(-17), W0(-20), W0(-23)], { curtain: 0x6a5020 });
  int('z', -6, -17, -8, F0, F1, ROOM.foyer, ROOM.library, [door(-12.6, 1.4, F0, 2.9, { style: 'grand', two: true })]);
  int('z', -6, -20, -17, F0, F1, ROOM.foyer, ROOM.dining, [door(-18.5, 1.2, F0, 2.6, { style: 'grand' })]);
  int('z', -6, -26, -20, F0, F1, ROOM.rear, ROOM.dining, []);
  int('z', 6, -20, -8, F0, F1, ROOM.ballroom, ROOM.foyer, [door(-14, 2.0, F0, 3.1, { style: 'grand', two: true, pediment: true })]);
  int('z', 6, -26, -20, F0, F1, ROOM.ballroom, ROOM.rear, [door(-23, 1.2, F0, 2.6, { style: 'grand' })]);
  int('x', -17, -18, -6, F0, F1, ROOM.library, ROOM.dining, []);
  int('x', -20, -6, 6, F0, F1, ROOM.foyer, ROOM.rear, [door(0, 1.4, F0, 2.9, { style: 'grand', two: true })]);
  // the kitchen wing (one storey)
  ext('x', -14, -26, -18, F0, KIT_TOP, 1, ROOM.kitchen, [win(-22, 1.2, F0 + 1.0, F0 + 2.8)], { curtain: false });
  ext('z', -26, -26, -14, F0, KIT_TOP, -1, ROOM.kitchen, [win(-17, 1.1, F0 + 1.0, F0 + 2.8), win(-23.5, 1.1, F0 + 1.0, F0 + 2.8), door(-20.5, 1.15, F0, 2.3, { style: 'plank', tint: 0x8a7a68 })], { curtain: false });
  ext('x', -26, -26, -18, F0, KIT_TOP, -1, ROOM.kitchen, [win(-22, 1.2, F0 + 1.0, F0 + 2.8)], { curtain: false });
  ext('z', -18, -26, -14, KIT_TOP, KIT_TOP + 0.4, -1, ROOM.kitchen, []);   // (the main wall's outside face above the kitchen roof line is the floors above)
  // first floor (F1 .. F2)
  ext('x', -8, -18, -6, F1, F2, 1, ROOM.master, [W1(-15.4), W1(-12), W1(-8.6)], { curtain: 0x1a2a4a });
  ext('x', -8, -6, 6, F1, F2, 1, ROOM.foyer, [W1(-3.4, 1.1), W1(3.4, 1.1), W1(0, 1.6)], { curtain: 0x5a1a14 });
  ext('x', -8, 6, 18, F1, F2, 1, ROOM.bed2, [W1(8.6), W1(12), W1(15.4)], { curtain: 0x4a2a4a });
  ext('x', -26, -18, -6, F1, F2, -1, ROOM.study, [W1(-15), W1(-9.2)], { curtain: 0x3a2414 });
  ext('x', -26, -6, 6, F1, F2, -1, ROOM.sitting, [W1(3.6, 1.1)], { curtain: 0x5a3a14 });
  ext('x', -26, 6, 18, F1, F2, -1, ROOM.bed3, [W1(8.6), W1(15.4)], { curtain: 0x2a3a2a });
  ext('z', -18, -16.2, -8, F1, F2, -1, ROOM.master, [W1(-10.6), W1(-13.8)], { curtain: 0x1a2a4a });
  ext('z', -18, -18.2, -16.2, F1, F2, -1, ROOM.corridor, [W1(-17.2, 1.0)], { curtain: 0x3a0e0c });
  ext('z', -18, -26, -18.2, F1, F2, -1, ROOM.study, [W1(-20.6), W1(-23.6)], { curtain: 0x3a2414 });
  ext('z', 18, -16.2, -8, F1, F2, 1, ROOM.bed2, [W1(-10.6), W1(-13.8)], { curtain: 0x4a2a4a });
  ext('z', 18, -18.2, -16.2, F1, F2, 1, ROOM.corridor, [W1(-17.2, 1.0)], { curtain: 0x3a0e0c });
  ext('z', 18, -26, -18.2, F1, F2, 1, ROOM.bed3, [W1(-20.6), W1(-23.6, 1.15, { lit: false })], { curtain: 0x2a3a2a });
  int('z', -6, -16.2, -8, F1, F2, ROOM.foyer, ROOM.master, []);
  int('z', -6, -18.2, -16.2, F1, F2, ROOM.foyer, ROOM.corridor, [door(-17.2, 1.2, F1, 2.6, { style: 'grand' })]);
  int('z', -6, -20, -18.2, F1, F2, ROOM.foyer, ROOM.study, []);
  int('z', -6, -26, -20, F1, F2, ROOM.sitting, ROOM.study, []);
  int('z', 6, -16.2, -8, F1, F2, ROOM.bed2, ROOM.foyer, []);
  int('z', 6, -18.2, -16.2, F1, F2, ROOM.corridor, ROOM.foyer, [door(-17.2, 1.2, F1, 2.6, { style: 'grand' })]);
  int('z', 6, -20, -18.2, F1, F2, ROOM.bed3, ROOM.foyer, []);
  int('z', 6, -26, -20, F1, F2, ROOM.bed3, ROOM.sitting, []);
  int('x', -16.2, -18, -6, F1, F2, ROOM.master, ROOM.corridor, [door(-7.4, 1.0, F1, 2.4)]);
  int('x', -18.2, -18, -6, F1, F2, ROOM.corridor, ROOM.study, [door(-12, 1.0, F1, 2.4)]);
  int('x', -16.2, 6, 18, F1, F2, ROOM.bed2, ROOM.corridor, [door(7.4, 1.0, F1, 2.4)]);
  int('x', -18.2, 6, 18, F1, F2, ROOM.corridor, ROOM.bed3, [door(7.4, 1.0, F1, 2.4)]);
  int('x', -20, -6, 6, F1, F2, ROOM.foyer, ROOM.sitting, [door(0, 1.4, F1, 2.9, { style: 'grand', two: true })]);
  // second floor, under the roof (F2 .. EAVE)
  ext('x', -8, -18, -6, F2, EAVE, 1, ROOM.attic2, [W2(-15.4), W2(-12, 1.0, { lit: false }), W2(-8.6)], { curtain: 0x3a3a2a });
  ext('x', -8, -6, 6, F2, EAVE, 1, ROOM.attic2, [W2(-4.4), W2(4.4)], { curtain: 0x3a3a2a });
  ext('x', -8, 6, 18, F2, EAVE, 1, ROOM.attic2, [W2(8.6), W2(12), W2(15.4, 1.0, { lit: false })], { curtain: 0x3a3a2a });
  ext('x', -26, -18, -6, F2, EAVE, -1, ROOM.attic, [W2(-15, 1.0, { lit: false }), W2(-9.2, 1.0, { lit: false })], { curtain: false });
  ext('x', -26, -6, 6, F2, EAVE, -1, ROOM.attic, [W2(3.6)], { curtain: false });
  ext('x', -26, 6, 18, F2, EAVE, -1, ROOM.attic2, [W2(8.6), W2(15.4)], { curtain: 0x3a3a2a });
  ext('z', -18, -16.2, -8, F2, EAVE, -1, ROOM.attic2, [W2(-10.6), W2(-13.8)], { curtain: 0x3a3a2a });
  ext('z', -18, -18.2, -16.2, F2, EAVE, -1, ROOM.attic, [W2(-17.2, 0.9)], { curtain: false });
  ext('z', -18, -26, -18.2, F2, EAVE, -1, ROOM.attic, [W2(-20.6, 1.0, { lit: false }), W2(-23.6, 1.0, { lit: false })], { curtain: false });
  ext('z', 18, -16.2, -8, F2, EAVE, 1, ROOM.attic2, [W2(-10.6), W2(-13.8)], { curtain: 0x3a3a2a });
  ext('z', 18, -18.2, -16.2, F2, EAVE, 1, ROOM.attic, [W2(-17.2, 0.9)], { curtain: false });
  ext('z', 18, -26, -18.2, F2, EAVE, 1, ROOM.attic2, [W2(-20.6), W2(-23.6)], { curtain: 0x3a3a2a });
  int('x', -16.2, -18, 18, F2, EAVE, ROOM.attic2, ROOM.attic, [door(-12, 1.0, F2, 2.4), door(3.6, 1.0, F2, 2.4), door(12, 1.0, F2, 2.4)]);
  int('x', -18.2, -18, 18, F2, EAVE, ROOM.attic, ROOM.attic2, [door(-12, 1.0, F2, 2.4), door(3.6, 1.0, F2, 2.4, { tint: 0xd0c0a8 }), door(12, 1.0, F2, 2.4)]);
  int('z', -6, -16.2, -8, F2, EAVE, ROOM.attic2, ROOM.attic2, []);
  int('z', 6, -16.2, -8, F2, EAVE, ROOM.attic2, ROOM.attic2, []);
  int('z', -6, -26, -18.2, F2, EAVE, ROOM.attic, ROOM.attic, []);
  int('z', 6, -26, -18.2, F2, EAVE, ROOM.attic2, ROOM.attic, []);
  // the tower room at the top (F3), windows all round
  const T0 = EAVE - 0.3, T1 = F3 + 3.8;
  ext('x', -10, -3, 3, T0, T1, 1, ROOM.tower, [win(0, 1.1, F3 + 0.7, F3 + 2.9)], { curtain: 0x2a1a3a });
  ext('x', -16, -3, 3, T0, T1, -1, ROOM.tower, [win(0, 1.1, F3 + 0.7, F3 + 2.9)], { curtain: 0x2a1a3a });
  ext('z', -3, -16, -10, T0, T1, -1, ROOM.tower, [win(-13, 1.1, F3 + 0.7, F3 + 2.9)], { curtain: 0x2a1a3a });
  ext('z', 3, -16, -10, T0, T1, 1, ROOM.tower, [win(-13, 1.1, F3 + 0.7, F3 + 2.9)], { curtain: 0x2a1a3a });

  // floors and ceilings: slabs (solid), what you walk on, what you look up at
  const floor = (r, y, mat, tint = 1, skip = []) => k.floor(r[0], r[1], r[2], r[3], mat, { y, tint, step: 0.7, skip });
  const ceil = (r, y, tint = 1, skip = []) => k.ceiling(r[0], r[1], r[2], r[3], 'm_plaster', { y, tint, step: 0.9, skip });
  const slab = (r, y, skip = []) => { const xs = [r[0], r[2]], zs = [r[1], r[3]]; for (const s of skip) { xs.push(s[0], s[2]); zs.push(s[1], s[3]); } const X = [...new Set(xs)].sort((a, b) => a - b), Z = [...new Set(zs)].sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < Z.length; j++) { const cx = (X[i] + X[i + 1]) / 2, cz = (Z[j] + Z[j + 1]) / 2; if (cx < r[0] || cx > r[2] || cz < r[1] || cz > r[3] || skip.some(s => inR(s, cx, cz))) continue; k.solid(X[i], y - 0.3, Z[j], X[i + 1], y, Z[j + 1]); } };
  const FOYER_VOID = [-6, -16, 6, -8], STAIR2 = [-4.7, -25.85, 1.5, -23.7], STAIR3 = [-5.1, -16.05, 1.0, -14.0];
  // F0
  floor([-6, -20, 6, -8], F0, 'm_marble'); floor([-18, -17, -6, -8], F0, 'm_parquet'); floor([-18, -26, -6, -17], F0, 'm_parquet', [0.85, 0.75, 0.7]); floor([6, -26, 18, -8], F0, 'm_parquet', [1.05, 1.0, 0.95]); floor([-6, -26, 6, -20], F0, 'm_marble'); floor(KITCH, F0, 'm_flag');
  ceil([-18, -26, -6, -8], F1 - 0.3); ceil([6, -26, 18, -8], F1 - 0.3, [1.05, 1.02, 0.96]); ceil([-6, -26, 6, -16], F1 - 0.3);
  k.ceiling(KITCH[0], KITCH[1], KITCH[2], KITCH[3], 'm_plaster', { y: KIT_TOP - 0.3, tint: 0.85, step: 0.9 }); k.solid(KITCH[0], KIT_TOP - 0.3, KITCH[1], KITCH[2], KIT_TOP, KITCH[3]);
  // F1
  slab(MAIN, F1, [FOYER_VOID]);
  floor([-18, -26, -6, -8], F1, 'm_parquet'); floor([6, -26, 18, -8], F1, 'm_parquet', [0.95, 0.9, 0.85]); floor([-6, -20, 6, -16], F1, 'm_marble'); floor([-6, -26, 6, -20], F1, 'm_parquet', [0.9, 0.82, 0.75], [STAIR2]);
  ceil(MAIN, F2 - 0.3, 1, [STAIR2]);
  // F2
  slab(MAIN, F2, [STAIR2]);
  floor(MAIN, F2, 'm_stair', [0.85, 0.82, 0.78], [STAIR2]);
  ceil(MAIN, EAVE - 0.3, 0.9, [TOWER]); slab(MAIN, EAVE, [TOWER]);
  // the tower
  slab(TOWER, F3, [STAIR3]); floor(TOWER, F3, 'm_parquet', [0.8, 0.72, 0.7], [STAIR3]); ceil(TOWER, T1 - 0.3, [0.5, 0.45, 0.6]); k.solid(-3, T1 - 0.3, -16, 3, T1, -10);
  // runner rugs in the corridors
  for (const [x0, x1, y] of [[-18, -6, F1], [6, 18, F1], [-18, 18, F2]]) k.rect('m_runner', [x0 + 0.4, y + 0.01, -17.6], [x1 - x0 - 0.8, 0, 0], [0, 0, 0.8], [0, 1, 0], (x, yy, z) => [(z + 17.6) / 0.8 * 0.7, x], { step: 0.8 });

  // ------------------------------------------------ stairs
  const steps = (x0, x1, z0, dz, n, y, along = 'z', o = {}) => {
    for (let i = 0; i < n; i++) {
      const top = y + (i + 1) * 0.2, a = along === 'z' ? [x0, z0 + dz * i, x1, z0 + dz * (i + 1)] : [z0 + dz * i, x0, z0 + dz * (i + 1), x1];
      const bx0 = Math.min(a[0], a[2]), bx1 = Math.max(a[0], a[2]), bz0 = Math.min(a[1], a[3]), bz1 = Math.max(a[1], a[3]);
      k.box(bx0, y, bz0, bx1, top, bz1, 'm_stair', { step: 0.5, tint: 0.9 });
      // the runner up the middle
      const w = (along === 'z' ? bx1 - bx0 : bz1 - bz0) * 0.66, cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
      k.det.box('fabric', 0x7a141a, along === 'z' ? w : bx1 - bx0 + 0.01, 0.012, along === 'z' ? bz1 - bz0 + 0.01 : w, { x: cx, y: top + 0.006, z: cz, b: 0 });
    }
  };
  // the hall's two flights, from the front up to the gallery
  for (const e of [-1, 1]) {
    const x0 = e > 0 ? 2.4 : -3.9, x1 = e > 0 ? 3.9 : -2.4;
    steps(x0, x1, -9.4, -0.3, 22, F0, 'z');
    for (const xr of [x0, x1]) {   // balusters and a handrail both sides
      for (let i = 0; i < 22; i++) { const zz = -9.4 - 0.3 * i - 0.15, top = F0 + (i + 1) * 0.2; k.det.lathe('wood2', 0xe8e2d4, BAL, { x: xr, y: top, z: zz, seg: 5 }); }
      k.det.tube('wood2', MAHOG, [[xr, F0 + 1.15, -9.3], [xr, F0 + 0.2 * 22 + 0.95, -16]], 0.03, { seg: 6, n: 2 });
      k.det.lathe('wood2', MAHOG, [[0, 0], [0.09, 0], [0.09, 0.9], [0.11, 0.95], [0.06, 1.1], [0.07, 1.2], [0, 1.32]], { x: xr, y: F0, z: -9.25, seg: 8 });
      k.solid(xr - 0.04, F0, -16, xr + 0.04, F0 + 5.4, -9.4, { shadow: false });
    }
    // the passage beside it: its wall side is the hall's
  }
  // the gallery's balustrade over the hall
  for (const [x0, x1] of [[-6, -3.9], [-2.4, 2.4], [3.9, 6]]) {
    for (let x = x0 + 0.1; x < x1 - 0.05; x += 0.16) k.det.lathe('wood2', 0xe8e2d4, BAL, { x, y: F1, z: -16.05, seg: 5 });
    k.det.box('wood2', MAHOG, x1 - x0, 0.07, 0.1, { x: (x0 + x1) / 2, y: F1 + 0.94, z: -16.05, b: 0.01 });
    k.solid(x0, F1, -16.12, x1, F1 + 1.0, -15.98, { shadow: false });
  }
  // the back stair (F1 -> F2) along the sitting room's back wall, and the attic stair to the tower
  steps(-25.75, -24.3, -4.5, 0.3, 20, F1, 'x');
  for (let i = 0; i < 20; i++) k.det.lathe('wood2', 0xd8d0c0, [[0, 0], [0.02, 0], [0.025, 0.4], [0, 0.85]], { x: -4.5 + i * 0.3 + 0.15, y: F1 + (i + 1) * 0.2, z: -24.3, seg: 6 });
  k.det.tube('wood2', MAHOG, [[-4.6, F1 + 1.1, -24.3], [1.5, F1 + 4.85, -24.3]], 0.03, { seg: 6, n: 2 });
  for (const [x0, z0, x1, z1] of [[-4.7, -23.75, 1.5, -23.65], [1.45, -23.7, 1.55, -22.9]]) { k.solid(x0, F2, z0, x1, F2 + 1.0, z1, { shadow: false }); k.det.box('wood2', MAHOG, x1 - x0, 1.0, z1 - z0, { x: (x0 + x1) / 2, y: F2 + 0.5, z: (z0 + z1) / 2, b: 0.004 }); }
  steps(-15.9, -14.6, -5.0, 0.3, 20, F2, 'x');
  k.det.tube('wood2', MAHOG, [[-5.1, F2 + 1.1, -14.6], [1.0, F2 + 4.85, -14.6]], 0.03, { seg: 6, n: 2 });
  for (let i = 0; i < 20; i++) k.det.lathe('wood2', 0xd8d0c0, [[0, 0], [0.02, 0], [0.025, 0.4], [0, 0.85]], { x: -5 + i * 0.3 + 0.15, y: F2 + (i + 1) * 0.2, z: -14.6, seg: 6 });
  k.solid(-3, F3, -14.05, 1.0, F3 + 1.0, -13.95, { shadow: false }); k.det.box('wood2', MAHOG, 4, 1.0, 0.1, { x: -1, y: F3 + 0.5, z: -14, b: 0.004 });

  // ------------------------------------------------ outside the house: plinth, string courses, cornice, portico, roofs, chimneys, terrace
  {
    facade(k, FC);   // (manor_facade.js: the cornice, string courses, quoins, portico mouldings, chimney caps, pipes)
    // the plinth: the house stands on a stone base above the ground
    for (const [x0, z0, x1, z1] of [[-18.25, -8.2, 18.25, -7.9], [-18.25, -26.2, 18.25, -26.0], [-18.3, -26.2, -18.0, -8], [18, -26.2, 18.3, -8], [-26.25, -26.2, -18, -25.95], [-26.3, -26.2, -26, -14], [-26.25, -14.2, -18, -13.95]]) k.box(x0, E - 0.3, z0, x1, F0 + 0.1, z1, 'm_ashlar', { faces: 'xXzZ', collide: false, shadow: false, tint: 0.7, step: 1 });
    // the portico: steps, a floor, four columns, an entablature and a pediment
    k.box(PORT[0], E - 0.3, PORT[1], PORT[2], F0, PORT[3], 'm_ashlar', { step: 1, tint: 0.85 }); { const b = k.boxes[k.boxes.length - 1]; b.ground = true; }
    k.rect('m_flag', [PORT[0], F0 + 0.005, PORT[1]], [PORT[2] - PORT[0], 0, 0], [0, 0, PORT[3] - PORT[1]], [0, 1, 0], (x, y, z) => [x, -z], { step: 0.8, tint: 0.9 });
    for (const [i, top] of [[0, E + 0.3], [1, E + 0.15]]) { const z0 = PORT[3] + i * 0.35, z1 = z0 + 0.35; k.box(PORT[0] - 0.3 * (i + 1), E - 0.3, z0, PORT[2] + 0.3 * (i + 1), top, z1, 'm_ashlar', { step: 1, tint: 0.8 }); k.boxes[k.boxes.length - 1].ground = true; }
    // (the columns: dressed stone from manor_facade.js. Their solids cast no baked shadow, or the stone
    // inside them came out black: every ray off the shaft started inside its own box; a slimmer box well
    // inside each shaft throws their shadows instead. A small uplighter in the floor before each one.)
    for (const x of [-4.4, -1.6, 1.6, 4.4]) {
      column(k, x, F0, -5.3); k.solid(x - 0.3, F0, -5.6, x + 0.3, F0 + 4.45, -5.0, { shadow: false }); k.solid(x - 0.17, F0 + 0.2, -5.47, x + 0.17, F0 + 4.3, -5.13, { collide: false });
      k.det.box('iron', 0x1a1a1a, 0.2, 0.03, 0.2, { x, y: F0 + 0.015, z: -4.75, b: 0 }); k.det.box('plain', 0xffe0b0, 0.14, 0.01, 0.14, { x, y: F0 + 0.032, z: -4.75, glow: 2 }); k.lamp(x, F0 + 0.12, -4.6, 0xffc080, 1.6, 5.5);
    }
    k.det.box('stone', 0xc8c0b0, 10.6, 0.65, 3.3, { x: 0, y: F0 + 4.78, z: -6.35, b: 0 });
    k.det.ext('stone', 0xc8c0b0, [[-5.4, 0], [5.4, 0], [0, 1.5]], 3.0, { x: 0, y: F0 + 5.1, z: -6.3 });   // (kept out of the hall: the wall's face is at z -7.82)
    k.det.ext('stone', 0x9a9284, [[-4.6, 0.15], [4.6, 0.15], [0, 1.2]], 0.1, { x: 0, y: F0 + 5.1, z: -4.6 });
    const roofQ = (P, n) => tquad(k, 'm_slate', P, n, (x, y, z) => [x, Math.hypot(y, z) * 1], 3, 0.9);
    // lanterns either side of the front door
    for (const e of [-1, 1]) { const x = e * 1.55, z = -7.65, y = F0 + 2.4; k.det.box('iron', 0x141414, 0.05, 0.3, 0.2, { x, y: y + 0.15, z: z - 0.1, b: 0 }); k.det.box('plain', 0xffd8a0, 0.2, 0.32, 0.2, { x, y, z: z + 0.05, glow: 2.3 }); k.det.lathe('iron', 0x141414, [[0, 0], [0.16, 0], [0.06, 0.12], [0, 0.16]], { x, y: y + 0.16, z: z + 0.05, seg: 4, rot: PI / 4 }); k.lamp(x, y, z + 0.4, 0xffb468, 1.8, 7); k.halo(x, y, z + 0.06, 0xffc880, 0.6); }
    // lights washing up the front of the house from the forecourt
    for (const x of [-13, -6.5, 6.5, 13]) { k.lamp(x, E + 0.4, -5.2, 0xffc080, 4.5, 11); k.det.box('iron', 0x1a1a1a, 0.3, 0.2, 0.3, { x, y: E + 0.1, z: -5.4, b: 0.01 }); k.det.box('plain', 0xffe0b0, 0.22, 0.02, 0.22, { x, y: E + 0.21, z: -5.4, glow: 2 }); }
    // the roof: a hipped slate roof over the main block (cut round the tower), a low one over the kitchen
    const xl = z => -18.4 + (-7.6 - z), xr = z => 18.4 - (-7.6 - z), fy = z => EAVE + RISE * (-7.6 - z) / 9.4, by = z => EAVE + RISE * (z + 26.4) / 9.4;
    const front = (z0, z1, a0, a1) => roofQ([[a0(z0), fy(z0), z0], [a1(z0), fy(z0), z0], [a1(z1), fy(z1), z1], [a0(z1), fy(z1), z1]], [0, 0.9, 0.43]);
    front(-7.6, -10, xl, xr); front(-10, -16, xl, () => -3); front(-10, -16, () => 3, xr); front(-16, -17, xl, xr);
    roofQ([[-18.4, EAVE, -26.4], [18.4, EAVE, -26.4], [9, EAVE + RISE, -17], [-9, EAVE + RISE, -17]], [0, 0.9, -0.43]);
    roofQ([[-18.4, EAVE, -7.6], [-9, EAVE + RISE, -17], [-9, EAVE + RISE, -17], [-18.4, EAVE, -26.4]], [-0.43, 0.9, 0]);
    roofQ([[18.4, EAVE, -7.6], [18.4, EAVE, -26.4], [9, EAVE + RISE, -17], [9, EAVE + RISE, -17]], [0.43, 0.9, 0]);
    k.rect('m_plaster', [-18.4, EAVE - 0.02, -26.4], [36.8, 0, 0], [0, 0, 18.8], [0, -1, 0], (x, y, z) => [x, z], { step: 2, tint: 0.4 });
    for (const [x0, x1] of [[-9, 9]]) k.det.box('stone', 0x3a3a40, x1 - x0, 0.12, 0.18, { x: 0, y: EAVE + RISE + 0.04, z: -17, b: 0.02 });
    // the kitchen's roof: a ridge along z
    const KY = KIT_TOP + 0.1, KR = 1.6;
    roofQ([[-26.4, KY, -13.6], [-22, KY + KR, -13.6], [-22, KY + KR, -26.4], [-26.4, KY, -26.4]], [-0.6, 0.8, 0]);
    roofQ([[-22, KY + KR, -13.6], [-18, KY, -13.6], [-18, KY, -26.4], [-22, KY + KR, -26.4]], [0.6, 0.8, 0]);
    k.det.ext('stone', 0xa8a090, [[-26.4, 0], [-17.9, 0], [-22, KR]], 0.2, { x: 0, y: KY, z: -13.7 }); k.det.ext('stone', 0xa8a090, [[-26.4, 0], [-17.9, 0], [-22, KR]], 0.2, { x: 0, y: KY, z: -26.5 });
    // the tower's spire
    const TT = T1;
    k.det.box('stone', 0xc0b8a8, 6.7, 0.3, 6.7, { x: 0, y: TT + 0.15, z: -13, b: 0.01 });
    for (const [a, b, n] of [[[-3.35, -9.65], [3.35, -9.65], [0, 0.9, 0.43]], [[3.35, -16.35], [-3.35, -16.35], [0, 0.9, -0.43]], [[-3.35, -16.35], [-3.35, -9.65], [-0.43, 0.9, 0]], [[3.35, -9.65], [3.35, -16.35], [0.43, 0.9, 0]]]) roofQ([[a[0], TT + 0.3, a[1]], [b[0], TT + 0.3, b[1]], [0, TT + 4.6, -13], [0, TT + 4.6, -13]], n);
    k.det.lathe('iron', 0x1a1a1a, [[0, 0], [0.08, 0], [0.04, 0.4], [0.12, 0.5], [0.04, 0.6], [0.015, 1.6], [0, 1.7]], { x: 0, y: TT + 4.5, z: -13, seg: 8 });
    k.det.box('iron', 0x1a1a1a, 0.5, 0.03, 0.03, { x: 0, y: TT + 5.7, z: -13, b: 0 }); k.det.box('iron', 0x1a1a1a, 0.03, 0.03, 0.5, { x: 0, y: TT + 5.7, z: -13, b: 0 });
    // chimneys (with pots), over the fireplaces
    for (const [x, z] of CHIMNEYS) { const yb = EAVE - 0.6, yt = EAVE + RISE + 1.6; k.box(x - 0.55, yb, z - 0.4, x + 0.55, yt, z + 0.4, 'm_ashlar', { collide: false, step: 1, tint: 0.8 }); k.det.box('stone', 0xb0a898, 1.3, 0.15, 1.0, { x, y: yt + 0.07, z, b: 0.01 }); for (const e of [-1, 1]) k.det.lathe('plain', 0x8a4a30, [[0, 0], [0.13, 0], [0.11, 0.35], [0.14, 0.42], [0.1, 0.45], [0, 0.45]], { x: x + e * 0.28, y: yt + 0.14, z, seg: 8 }); }
    // the terrace at the back, with its balustrade and stone urns
    k.box(TERR[0], E - 0.3, TERR[1], TERR[2], F0, TERR[3], 'm_ashlar', { faces: 'xXzZ', step: 1, tint: 0.8, collide: false });
    k.rect('m_flag', [TERR[0], F0 + 0.005, TERR[1]], [TERR[2] - TERR[0], 0, 0], [0, 0, TERR[3] - TERR[1]], [0, 1, 0], (x, y, z) => [x, -z], { step: 0.8, tint: 0.85 });
    for (const [x0, z0, x1, z1] of [[-10, -31, -1.2, -30.85], [1.2, -31, 10, -30.85], [-10, -31, -9.85, -26.2], [9.85, -31, 10, -26.2]]) {
      const X = x1 - x0 > z1 - z0, L = X ? x1 - x0 : z1 - z0;
      for (let s = 0.12; s < L; s += 0.22) k.det.lathe('stone', 0xb8b0a0, [[0.05, 0], [0.07, 0.15], [0.035, 0.35], [0.06, 0.55], [0.04, 0.72]], { x: X ? x0 + s : (x0 + x1) / 2, y: F0, z: X ? (z0 + z1) / 2 : z0 + s, seg: 6 });
      k.det.box('stone', 0xc0b8a8, X ? L : 0.26, 0.1, X ? 0.26 : L, { x: (x0 + x1) / 2, y: F0 + 0.77, z: (z0 + z1) / 2, b: 0.01 });
      k.solid(x0, F0, z0, x1, F0 + 0.85, z1, { shadow: false });
    }
    for (const x of [-10, 10, -1.3, 1.3]) k.det.lathe('stone', 0xb8b0a0, [[0, 0], [0.2, 0], [0.12, 0.1], [0.14, 0.2], [0.3, 0.45], [0.32, 0.6], [0.2, 0.68], [0, 0.68]], { x, y: F0 + 0.82, z: -30.9, seg: 12 });
    for (let i = 0; i < 3; i++) { const z0 = -31 - i * 0.35; k.box(-1.2, E - 0.3, z0 - 0.35, 1.2, F0 - 0.15 * (i + 1), z0, 'm_ashlar', { step: 1, tint: 0.8 }); k.boxes[k.boxes.length - 1].ground = true; }
    // the kitchen door's steps
    for (let i = 0; i < 2; i++) { const x0 = -26.2 - i * 0.35; k.box(x0 - 0.35, E - 0.3, -21.2, x0, F0 - 0.15 * (i + 1), -19.8, 'm_ashlar', { step: 1, tint: 0.8 }); k.boxes[k.boxes.length - 1].ground = true; }
    k.door && null;
    const lx = -26.45, ly = F0 + 2.5; k.det.box('plain', 0xffd8a0, 0.16, 0.26, 0.16, { x: lx, y: ly, z: -19.6, glow: 2 }); k.lamp(lx - 0.3, ly, -19.6, 0xffb468, 1.4, 6); k.halo(lx, ly, -19.6, 0xffc880, 0.5);
    // hedges along the front of the house
    for (const [x0, x1] of [[-17.5, -6], [6, 17.5]]) for (let x = x0; x < x1; x += 0.7) { k.det.sphere('fabric', 0x1a2a1a, 0.55, { x, y: E + 0.45, z: -7.2, sy: 1.1, ws: 7, hs: 5 }); }
    k.solid(-17.6, E, -7.6, -5.9, E + 1.0, -6.7, { shadow: false }); k.solid(5.9, E, -7.6, 17.6, E + 1.0, -6.7, { shadow: false });
  }

  // ------------------------------------------------ the rooms
  // the HALL: marble, the double stair, the great chandelier, the clock, portraits
  chandelier(k, 0, F2 - 0.3, -12.5, { drop: 3.2, r: 1.05, n: 10, s: 1.4, tiers: [[1.05, 0], [0.7, 0.4], [0.4, 0.75]], power: 9, radius: 14 });
  for (const [x, z, nx] of [[-5.88, -10.5, 1], [-5.88, -15, 1], [5.88, -10.5, -1], [5.88, -15, -1]]) sconce(k, x, F0 + 2.4, z, nx, 0, { power: 1.0 });
  grandfatherClock(k, CLOCK.x, F0, -19.65, 0);
  painting(k, 1, -5.88, F0 + 2.4, -18.6 + 1.9, 1, 0, 1.0, 1.3);
  painting(k, 5, 5.88, F0 + 2.4, -16.5, -1, 0, 1.0, 1.3);
  painting(k, 9, 0, F1 + 2.1, -19.88, 0, 1, 2.2, 1.5);
  painting(k, 0, -5.88, F1 + 2.0, -11.5, 1, 0, 2.0, 1.4); painting(k, 12, 5.88, F1 + 2.0, -11.5, -1, 0, 2.0, 1.4);
  rug(k, 1, 0, F0, -17.5, 3.4, 2.2); rug(k, 0, 0, F1, -18.1, 3.2, 2.0, 0);
  plant(k, -5.3, F0, -8.7); plant(k, 5.3, F0, -8.7);
  cabinet(k, 3.6, F0, -19.65, 0, 1.1, 0.95, 0.42, MAHOG); candelabra(k, 3.6, F0 + 0.97, -19.65, 3, false);
  sconce(k, -2.6, F1 + 1.9, -19.88, 0, 1, { power: 0.9 }); sconce(k, 2.6, F1 + 1.9, -19.88, 0, 1, { power: 0.9 });
  sconce(k, -1.6, F0 + 2.5, -19.88, 0, 1, { power: 1.1 }); sconce(k, 1.6, F0 + 2.5, -19.88, 0, 1, { power: 1.1 });   // under the gallery
  k.det.box('wood2', MAHOG, 12, 0.36, 0.06, { x: 0, y: F1 - 0.15, z: -15.98, b: 0 });   // the gallery's fascia

  // the LIBRARY: green damask, shelves to the ceiling, a fire, deep leather chairs, a globe, a ladder
  bookcase(k, -12, F0, -16.88, 0, 1, 11.4, 3.5);
  bookcase(k, -6.12, F0, -9.3, -1, 0, 2.0, 3.3); bookcase(k, -6.12, F0, -15.6, -1, 0, 2.4, 3.3);
  const libFire = fireplace(k, -17.82, F0, -12.6, 1, 0, { marble: 0x5a5a58 });
  painting(k, 4, -17.84, F0 + 2.6, -12.6, 1, 0, 1.4, 0.95);
  rug(k, 2, -13.5, F0, -12.6, 4.2, 3.0, HP);
  chesterfield(k, -13.2, F0, -12.6, -HP, 3, 0x4a1e12);
  wingChair(k, -16.0, F0, -10.4, PI * 0.8, 0x4a1e12); wingChair(k, -16.0, F0, -14.8, PI * 0.2, 0x4a1e12);
  table(k, -14.8, F0, -12.6, 0.6, 1.2, 0.45, 0, WALNUT);
  table(k, -9.5, F0, -11.2, 1.6, 0.9, 0.78, 0, MAHOG); candelabra(k, -9.9, F0 + 0.78, -11.2, 3, true);
  k.det.lathe('wood2', WALNUT, [[0, 0], [0.25, 0], [0.06, 0.1], [0.05, 0.7], [0, 0.72]], { x: -8.2, y: F0, z: -14.6, seg: 10 }); k.det.sphere('canvas', 0xc8b88a, 0.26, { x: -8.2, y: F0 + 0.98, z: -14.6, ws: 14, hs: 10 }); k.det.torus('chrome', BRASS, 0.29, 0.01, { x: -8.2, y: F0 + 0.98, z: -14.6, ry: 0.4, ts: 20 });
  k.det.box('wood2', WALNUT, 0.5, 3.3, 0.06, { x: -10.5, y: F0 + 1.7, z: -16.4, rx: -0.18, b: 0.004 });   // the library ladder
  chandelier(k, -12, F1 - 0.3, -12.5, { drop: 1.1, r: 0.55, n: 6, power: 3.5, radius: 8 });
  for (const it of [['book', -9.3, F0 + 0.78, -11.3], ['book2', -9.0, F0 + 0.78, -11.0], ['bible', -14.8, F0 + 0.45, -12.4]]) k.place(it[0], it[1], it[2], it[3], k.rand(0, TAU));

  // the DINING ROOM: deep red, the long table laid for twelve, candelabras, a fire, the sideboard
  const DT = { x: -12, z: -21.5 };
  table(k, DT.x, F0, DT.z, 6.4, 1.3, 0.78, 0, MAHOG, { shadow: true });
  for (let i = 0; i < 6; i++) { const x = DT.x - 2.75 + i * 1.1; diningChair(k, x, F0, DT.z - 1.0, 0); diningChair(k, x, F0, DT.z + 1.0, PI); }
  diningChair(k, DT.x - 3.6, F0, DT.z, -HP); diningChair(k, DT.x + 3.6, F0, DT.z, HP);
  for (const x of [-2, 0, 2]) candelabra(k, DT.x + x, F0 + 0.78, DT.z, 5, x === 0);
  for (let i = 0; i < 6; i++) for (const e of [-1, 1]) { const x = DT.x - 2.75 + i * 1.1, z = DT.z + e * 0.42; k.place('plate', x, F0 + 0.78, z, 0); }
  for (const x of [-3, -1, 1, 3]) k.place('bottle', DT.x + x * 0.8, F0 + 0.78, DT.z + 0.12, 0);
  rug(k, 3, DT.x, F0, DT.z, 7.4, 3.6);
  chandelier(k, DT.x, F1 - 0.3, DT.z, { drop: 1.3, r: 0.8, n: 8, power: 5, radius: 10 });
  const dinFire = fireplace(k, -6.12, F0, -23.0, -1, 0, { marble: 0xd8d0c4 });
  cabinet(k, -12, F0, -17.4, PI, 2.4, 0.95, 0.5, MAHOG); candelabra(k, -13, F0 + 0.97, -17.4, 3, false); candelabra(k, -11, F0 + 0.97, -17.4, 3, false);
  painting(k, 2, -12, F0 + 2.5, -17.12, 0, -1, 1.4, 1.0); painting(k, 5, -6.12, F0 + 2.7, -23.0, -1, 0, 1.0, 1.3); painting(k, 13, -6.12, F0 + 2.4, -18.6 + -1.5, -1, 0, 0.8, 1.0);

  // the BALLROOM: ivory and gold, parquet, two chandeliers, the piano, the gramophone, chairs round the walls
  chandelier(k, 12, F1 - 0.3, -12.5, { drop: 1.5, r: 1.0, n: 10, s: 1.2, tiers: [[1.0, 0], [0.6, 0.35]], power: 4.4, radius: 12 });
  chandelier(k, 12, F1 - 0.3, -21.5, { drop: 1.5, r: 1.0, n: 10, s: 1.2, tiers: [[1.0, 0], [0.6, 0.35]], power: 4.4, radius: 12 });
  const balFire = fireplace(k, 12, F0, -25.82, 0, 1, { marble: 0xf0ece4, w: 2.1 });
  painting(k, 8, 12, F0 + 2.8, -25.84, 0, 1, 1.6, 1.1);
  PIANO?.dispose(); PIANO = makeGrandPiano({ k, sfx, x: 9.0, y: F0, z: -11.0, ry: PI * 0.82, room: [6.1, -25.9, 17.9, -8.1] });
  gramophone(k, GRAM.x, F0, GRAM.z + 0.1, PI * 1.25);
  for (const z of [-12.5, -15.5, -18.5, -21.5]) { k.det.box('chrome', 0x8a8878, 0.04, 2.4, 0.9, { x: 17.8, y: F0 + 1.8, z, b: 0.004 }); k.det.box('chrome', GOLD, 0.06, 2.6, 1.05, { x: 17.82, y: F0 + 1.8, z, b: 0.01 }); }   // pier glasses between the windows
  for (const z of [-11.5, -17.8, -20.8]) for (const dz of [-0.5, 0.5]) diningChair(k, 6.6, F0, z + dz, -HP, 0xc8a860);
  for (const x of [8.0, 9.6, 14.4, 16.0]) diningChair(k, x, F0, -8.6, PI, 0xc8a860);
  for (const [x, z, nx, nz] of [[6.12, -10.5, 1, 0], [6.12, -16.5, 1, 0], [6.12, -20.5, 1, 0], [17.88, -9.6, -1, 0], [17.88, -24.6, -1, 0]]) sconce(k, x, F0 + 2.5, z, nx, nz, { power: 1.0 });
  painting(k, 3, 6.12, F0 + 2.6, -24, 1, 0, 1.3, 1.0);

  // the GARDEN ROOM at the back: a settee, palms, the French doors out to the terrace
  chesterfield(k, 0, F0, -22.0, PI, 2, 0x2a3a4a); wingChair(k, -3.8, F0, -24.0, HP * 0.5, 0x2a3a4a); wingChair(k, 3.8, F0, -24.0, -HP * 0.5, 0x2a3a4a);
  table(k, 0, F0, -23.6, 1.0, 0.6, 0.45, 0, WALNUT); plant(k, -5.3, F0, -25.3, 1.2); plant(k, 5.3, F0, -25.3, 1.2);
  rug(k, 1, 0, F0, -23.2, 4.0, 3.0);
  chandelier(k, 0, F1 - 0.3, -23, { drop: 1.0, r: 0.5, n: 6, power: 3.2, radius: 8 });
  painting(k, 7, -5.88, F0 + 2.4, -23, 1, 0, 1.2, 0.9); painting(k, 11, 5.88, F0 + 2.4, -21.2, -1, 0, 1.0, 0.8);

  // the KITCHEN: a black range, the scrubbed table, copper pans, a stone sink
  {
    const y = F0;
    k.det.box('iron', 0x161616, 2.0, 0.9, 0.75, { x: -25.45, y: y + 0.45, z: -16.4, ry: HP, b: 0.02 }); k.det.box('iron', 0x2a2a2a, 2.1, 0.04, 0.8, { x: -25.45, y: y + 0.92, z: -16.4, ry: HP, b: 0.01 });
    k.det.box('ashlar' in TM ? 'stone' : 'stone', 0x8a8478, 2.4, 1.6, 0.4, { x: -25.75, y: y + 1.7, z: -16.4, ry: HP, b: 0.01 });
    k.det.box('plain', 0x1a0a04, 0.5, 0.35, 0.05, { x: -25.06, y: y + 0.5, z: -16.0, ry: HP, b: 0, glow: 0.4 });
    FIRES.push({ x: -25.0, y: y + 0.36, z: -16.0, w: 0.35, tx: 0, tz: 1 }); k.lamp(-24.6, y + 0.6, -16.0, 0xff8a3a, 1.6, 5);
    table(k, -22, y, -20.5, 2.6, 1.1, 0.82, 0, 0xb8a080, { shadow: true });
    for (const [kind, x, z] of [['pot', -22.6, -20.4], ['pan', -21.5, -20.6], ['kettle', -25.4, -17.0], ['mug', -21.9, -20.2], ['bottle', -22.2, -20.8], ['bottle', -20.9, -20.3], ['plate', -21.2, -20.7]]) k.place(kind, x, kind === 'kettle' ? y + 0.94 : y + 0.82, z, k.rand(0, TAU));
    k.det.box('stone', 0xb8b4a8, 1.4, 0.3, 0.6, { x: -22, y: y + 0.85, z: -25.55, b: 0.02 }); k.det.box('stone', 0xa8a498, 1.2, 0.8, 0.05, { x: -22, y: y + 0.4, z: -25.3, b: 0.01 }); k.solid(-22.7, y, -25.85, -21.3, y + 1.0, -25.25);
    k.det.box('wood2', 0x6a5040, 3.4, 0.04, 0.3, { x: -22, y: y + 2.2, z: -14.32, b: 0.004 });
    for (let i = 0; i < 6; i++) { const x = -23.4 + i * 0.55; k.det.cyl('chrome', 0xc87a48, 0.09 + (i % 3) * 0.02, 0.12, { x, y: y + 1.7 - (i % 2) * 0.1, z: -14.4, seg: 12 }); k.det.box('chrome', 0xc87a48, 0.02, 0.2, 0.02, { x, y: y + 1.9 - (i % 2) * 0.05, z: -14.4, b: 0 }); }
    cabinet(k, -18.55, y, -24.2, -HP, 1.8, 2.0, 0.5, 0x7a6048);
    for (const [x, z] of [[-22, -17.5], [-22, -23.5]]) { k.det.lathe('chrome', BRASS, [[0, 0], [0.15, -0.02], [0.18, -0.12], [0.02, -0.16], [0, -0.16]], { x, y: KIT_TOP - 0.7, z, seg: 10 }); k.det.box('plain', 0xffd8a0, 0.08, 0.1, 0.08, { x, y: KIT_TOP - 0.86, z, glow: 2.6 }); k.det.box('iron', 0x222222, 0.01, 0.4, 0.01, { x, y: KIT_TOP - 0.5, z, b: 0 }); k.lamp(x, KIT_TOP - 1.0, z, 0xffc880, 2.4, 7); }
  }

  // FIRST FLOOR: the gallery, corridors with sconces, the master bedroom, the study, two more bedrooms, the sitting room
  for (const [x0, x1] of [[-18, -6], [6, 18]]) for (const x of [x0 + 3, x0 + 9]) { sconce(k, x, F1 + 2.1, -16.32, 0, -1, { power: 0.8, radius: 4.5 }); painting(k, (x * 7 | 0) & 15, x + 3, F1 + 1.9, -16.32, 0, -1, 0.9, 1.15); }
  chandelier(k, 0, F2 - 0.3, -18, { drop: 0.9, r: 0.5, n: 6, power: 3, radius: 7 });
  // master bedroom
  bed(k, -12, F1, -14.9, 0, { cover: 0x1e2a5a, w: 2.0 });
  const masFire = fireplace(k, -17.82, F1, -12.6, 1, 0, { marble: 0xe0d8cc, w: 1.6 });
  cabinet(k, -6.4, F1, -10.2, -HP, 1.6, 2.2, 0.6, MAHOG); cabinet(k, -9.2, F1, -15.95, 0, 0.5, 0.7, 0.45); cabinet(k, -14.8, F1, -15.95, 0, 0.5, 0.7, 0.45);
  candelabra(k, -9.2, F1 + 0.72, -15.95, 3, true); candelabra(k, -14.8, F1 + 0.72, -15.95, 1, false);
  rug(k, 0, -12, F1, -12.5, 3.6, 4.4); wingChair(k, -16.2, F1, -10.3, PI * 0.75, 0x1e2a5a);
  painting(k, 14, -12, F1 + 2.5, -16.08, 0, 1, 1.4, 1.0);
  chandelier(k, -12, F2 - 0.3, -12, { drop: 0.8, r: 0.45, n: 6, power: 2.6, radius: 7 });
  // the study
  table(k, -12, F1, -22.6, 1.8, 0.95, 0.78, 0, MAHOG); k.det.box('vinyl', 0x2a4a2a, 1.3, 0.01, 0.6, { x: -12, y: F1 + 0.785, z: -22.6, b: 0 });
  diningChair(k, -12, F1, -23.4, 0, 0x3a2414); wingChair(k, -15.5, F1, -20, PI * 0.25, 0x5a2a18);
  bookcase(k, -12, F1, -25.82, 0, 1, 5.0, 3.3, { wood: MAHOG }); bookcase(k, -6.12, F1, -22.5, -1, 0, 3.6, 3.3, { wood: MAHOG });
  candelabra(k, -12.6, F1 + 0.78, -22.4, 3, true); k.place('book', -11.6, F1 + 0.78, -22.5, 0.4); k.place('book2', -11.3, F1 + 0.78, -22.8, 1.2);
  const stuFire = fireplace(k, -17.82, F1, -22.1, 1, 0, { marble: 0x4a4a48, w: 1.5 });
  rug(k, 3, -12.6, F1, -21.8, 4.0, 3.0); painting(k, 10, -12, F1 + 2.6, -18.32, 0, -1, 1.5, 1.0);
  chandelier(k, -12, F2 - 0.3, -22, { drop: 0.8, r: 0.45, n: 6, power: 2.4, radius: 7 });
  // bedroom two (front, east) and three (back, east)
  bed(k, 12, F1, -14.9, 0, { cover: 0x5a2a5a }); cabinet(k, 17.4, F1, -11, HP, 1.4, 2.0, 0.55); cabinet(k, 9.4, F1, -15.95, 0, 0.5, 0.7, 0.45); candelabra(k, 9.4, F1 + 0.72, -15.95, 3, true);
  rug(k, 1, 12, F1, -12.4, 3.4, 4.0); painting(k, 6, 12, F1 + 2.4, -16.08, 0, 1, 1.0, 0.8); sconce(k, 6.12, F1 + 2.0, -12, 1, 0, { power: 1.2 });
  bed(k, 12, F1, -19.5, PI, { cover: 0x2a4a2a, posts: false }); cabinet(k, 6.4, F1, -23.5, HP, 1.4, 2.0, 0.55); cabinet(k, 14.6, F1, -18.55, PI, 0.5, 0.7, 0.45); candelabra(k, 14.6, F1 + 0.72, -18.55, 3, true);
  rug(k, 2, 12, F1, -22.5, 3.2, 3.0); painting(k, 15, 12, F1 + 2.4, -25.82, 0, 1, 1.2, 0.9);
  // the sitting room, and the stair up to the attics
  chesterfield(k, 1.6, F1, -22.4, HP, 2, 0x6a4a1a); wingChair(k, -3.2, F1, -22.0, HP * 0.6, 0x6a4a1a); table(k, 3.4, F1, -22.5, 0.6, 1.0, 0.45, 0, WALNUT);
  const sitFire = fireplace(k, 5.88, F1, -22.6, -1, 0, { marble: 0xd8d0c4, w: 1.5 });
  painting(k, 4, 2, F1 + 2.4, -20.12, 0, -1, 1.2, 0.8); rug(k, 0, 0, F1, -22.4, 3.0, 2.4);
  chandelier(k, 0, F2 - 0.3, -22.2, { drop: 0.8, r: 0.45, n: 6, power: 2.6, radius: 7 });

  // THE ATTIC FLOOR: the long corridor, old bedrooms, a nursery with the tower stair, the lumber room
  for (const x of [-14, -6.5, 0.5, 8, 15]) { sconce(k, x, F2 + 2.0, -18.08, 0, 1, { power: 0.75, radius: 4.5 }); }
  bed(k, -12, F2, -9.5, PI, { cover: 0x4a4a3a, posts: false, w: 1.3 }); cabinet(k, -16.5, F2, -15.5, HP, 1.0, 1.8, 0.5); candelabra(k, -9.6, F2, -15.8, 3, true);
  bed(k, 12, F2, -9.5, PI, { cover: 0x3a3a4a, posts: false, w: 1.3 }); cabinet(k, 16.5, F2, -15.5, -HP, 1.0, 1.8, 0.5); candelabra(k, 9.6, F2, -15.8, 3, true);
  bed(k, 12, F2, -24.7, 0, { cover: 0x4a3a3a, posts: false, w: 1.3 }); candelabra(k, 15.2, F2, -20.8, 3, true);
  // the nursery: a rocking horse, toys, the tower stair
  k.place('rockinghorse', -1.5, F2, -10.0, PI * 0.2); k.place('teddy', 2.5, F2, -9.2, 0.6); k.place('drum', 3.5, F2, -11.5, 0); k.place('block', 2.8, F2, -12.6, 0.3); k.place('ragdoll', 4.8, F2, -9.4, 2.0);
  candelabra(k, 4.5, F2, -15.6, 3, true); rug(k, 1, 2.2, F2, -11.2, 2.6, 2.0);
  // the lumber room: furniture under dust sheets
  for (const [x, z, w, h, d] of [[-15, -21, 1.6, 0.9, 0.9], [-12.5, -23.5, 1.2, 1.4, 0.7], [-9, -21.5, 2.0, 0.8, 1.0], [-14, -25, 0.8, 1.9, 0.6]]) { k.det.box('canvas', 0xd8d0c0, w, h, d, { x, y: F2 + h / 2, z, b: 0.06 }); k.solid(x - w / 2, F2, z - d / 2, x + w / 2, F2 + h, z + d / 2, { shadow: false }); }
  k.lamp(-12, F2 + 2.4, -21.5, 0xc8d0e0, 0.6, 6);   // (only the storm's light in here, through the windows)
  // the stair hall at the top of the back stair
  sconce(k, -2, F2 + 2.0, -25.82, 0, 1, { power: 0.9 });
  // the TOWER ROOM: a writing desk, a telescope at the window, one lamp
  table(k, 1.6, F3, -11.2, 1.3, 0.7, 0.76, 0, MAHOG); diningChair(k, 1.6, F3, -11.9, 0, 0x2a1a3a); candelabra(k, 1.2, F3 + 0.76, -11.1, 3, true);
  k.place('book', 2.0, F3 + 0.76, -11.2, 0.3);
  k.det.cyl('chrome', BRASS, 0.05, 0.9, { x: -1.8, y: F3 + 1.2, z: -11.0, rx: 1.0, ry: 0.3, c: true, seg: 10 }); for (const a of [0, 2.1, 4.2]) k.det.box('wood2', WALNUT, 0.03, 1.1, 0.03, { x: -1.8 + Math.cos(a) * 0.2, y: F3 + 0.55, z: -11.3 + Math.sin(a) * 0.2, rx: Math.sin(a) * 0.2, rz: -Math.cos(a) * 0.2, b: 0 });
  rug(k, 3, 0, F3, -12.4, 2.6, 2.0); painting(k, 1, 2.79, F3 + 1.9, -14.6, -1, 0, 0.7, 0.9);
  chandelier(k, 0.4, T1 - 0.3, -12.2, { drop: 0.7, r: 0.4, n: 5, power: 2.4, radius: 7 });

  // ------------------------------------------------ moving parts, made now (the kit's bake leaves them alone)
  FX = { fires: FIRES.slice(), group: k.group, mats: null, panes: null };
  FX.fireMesh = fireMesh(k.group, FIRES);
  FX.trees = new StormTrees(k.group, TREES);
  FX.disc = recordDisc(k.group);
  FX.rain = null;
  // the rain: the lights it shows up in (the lamps outside, the lit windows), the edges water runs off
  // and drips from, the two gutters that overflow, the puddles; and what the rain's sound needs to know
  const outdoor = L => !inR(MAIN, L.x, L.z, -0.05) && !inR(KITCH, L.x, L.z, -0.05) && !inR(TOWER, L.x, L.z);
  const lights = k.lamps.filter(outdoor).map(L => ({ x: L.x, y: L.y, z: L.z, r: L.r, g: L.g, b: L.b, p: L.p * 0.5, R: Math.min(L.R, 9), mist: L.y > groundAt(L.x, L.z) + 1.2 }))
    .concat(WINS.filter(w => w.lit).map(w => ({ x: w.x, y: w.y, z: w.z, nx: w.nx, nz: w.nz, r: 1, g: 0.7, b: 0.42, p: 0.5 * w.w * w.h / 3, R: 4.2, win: true })));
  const KY = KIT_TOP + 0.1, edges = [   // [x0, z0, x1, z1, from, down to, drips]
    [-18.3, -7.5, -5.6, -7.5, EAVE, E + 0.95, 90], [5.6, -7.5, 18.3, -7.5, EAVE, E + 0.95, 90],   // the front eaves (onto the hedges)
    [-5.3, -4.62, 5.3, -4.62, F0 + 4.45, E + 0.3, 70],                                           // the portico's front, onto the steps
    [-5.35, -7.9, -5.35, -4.7, F0 + 4.45, E, 20], [5.35, -7.9, 5.35, -4.7, F0 + 4.45, E, 20],
    [18.5, -26.4, 18.5, -7.6, EAVE, E, 60], [-18.5, -13.4, -18.5, -7.6, EAVE, E, 25],
    [-18.4, -26.5, -10, -26.5, EAVE, E, 25], [-10, -26.5, 10, -26.5, EAVE, F0, 50], [10, -26.5, 18.4, -26.5, EAVE, E, 25],
    [-26.5, -26.4, -26.5, -13.6, KY, E, 40],
  ];
  const pours = [[-18.35, -7.45, EAVE, E], [18.35, -7.45, EAVE, E], [-5.3, -4.6, F0 + 4.45, E + 0.3], [5.3, -4.6, F0 + 4.45, E + 0.3]];
  FX.storm = new Storm({ group: k.group, roofs: [[-18.5, -26.5, 18.5, -7.5, EAVE + RISE + 1], [-26.5, -26.5, -17.5, -13.5, KIT_TOP + 2], [-5.4, -8.4, 5.4, -4.5, F0 + 5.5], [-3.5, -16.5, 3.5, -9.5, 26]], E, F0, terr: TERR,
    lights, puddles: PUDDLES.slice(), edges, pours,
    sound: { windows: WINS.map(w => [w.x, w.y, w.z]), pours, drips: edges.map(e => [e[0], e[1], e[2], e[3], e[5]]), puddles: PUDDLES.slice(), F0, top: EAVE + RISE } });
  FX.fireSpots = [libFire, dinFire, balFire, masFire, stuFire, sitFire];
}

// ------------------------------------------------------------------ the fires: crossed cards with a moving flame drawn in the shader
const FIRE_VS = `attribute vec3 aOff; varying vec2 vUv; varying float vSeed; void main(){ vUv = uv; vSeed = aOff.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FIRE_FS = `uniform float uTime; varying vec2 vUv; varying float vSeed;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec2 uv = vUv; float t = uTime * 1.6 + vSeed * 10.0;
  float q = n(vec2(uv.x * 5.0 + vSeed, uv.y * 3.0 - t * 2.2)) * 0.6 + n(vec2(uv.x * 11.0, uv.y * 7.0 - t * 3.4)) * 0.4;
  float x = abs(uv.x - 0.5) * 2.0, shape = (1.0 - uv.y) * (1.0 - x * x) - q * 0.55 * uv.y - 0.12;
  float a = smoothstep(0.0, 0.25, shape);
  vec3 c = mix(vec3(1.0, 0.25, 0.03), vec3(1.0, 0.85, 0.45), smoothstep(0.1, 0.55, shape));
  if (a < 0.01) discard;
  gl_FragColor = vec4(c * (1.4 + 0.3 * sin(t * 3.0)), a);
}`;
let FIRE_MAT = null;
function fireMesh(group, fires) {
  if (!fires.length) return null;
  const P = [], U = [], O = [], I = [];
  fires.forEach((f, i) => {
    for (const ang of [0, 0.9, -0.9]) {
      const c = Math.cos(ang), s = Math.sin(ang), w = f.w / 2 * (ang ? 0.7 : 1), hh = ang ? 0.45 : 0.55, base = P.length / 3;
      const ox = (f.tx * c - f.tz * s) * w, oz = (f.tx * s + f.tz * c) * w;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(f.x + ox * (u * 2 - 1), f.y + v * hh, f.z + oz * (u * 2 - 1)); U.push(u, v); O.push(i * 1.37 + ang, 0, 0); }
      I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aOff', new THREE.Float32BufferAttribute(O, 3)); g.setIndex(I);
  FIRE_MAT ??= new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, vertexShader: FIRE_VS, fragmentShader: FIRE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  FIRE_MAT.name = 'kit:manor-fire';
  const m = new THREE.Mesh(g, FIRE_MAT); m.name = 'manor:fires'; m.renderOrder = 3; group.add(m);
  return m;
}
// the record on the gramophone: black shellac, grooves, a red label (it turns at 78)
let DISC_MAT = null;
function recordDisc(group) {
  if (!DISC_MAT) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#0c0c0e'; g.beginPath(); g.arc(128, 128, 127, 0, TAU); g.fill();
    for (let r = 50; r < 124; r += 1.5) { g.strokeStyle = `rgba(${40 + (r * 7 % 30)},${40 + (r * 7 % 30)},${46 + (r * 7 % 30)},.6)`; g.lineWidth = 0.6; g.beginPath(); g.arc(128, 128, r, 0, TAU); g.stroke(); }
    g.fillStyle = 'rgba(200,200,220,.18)'; g.beginPath(); g.moveTo(128, 128); g.arc(128, 128, 124, -0.5, -0.2); g.fill(); g.beginPath(); g.moveTo(128, 128); g.arc(128, 128, 124, 2.6, 2.9); g.fill();
    g.fillStyle = '#8a1a18'; g.beginPath(); g.arc(128, 128, 44, 0, TAU); g.fill(); g.fillStyle = '#d8b860'; g.font = 'bold 13px serif'; g.textAlign = 'center'; g.fillText('VALSE', 128, 112); g.fillText('DE MINUIT', 128, 128); g.font = '9px serif'; g.fillText('78', 128, 150);
    g.fillStyle = '#000'; g.beginPath(); g.arc(128, 128, 3, 0, TAU); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    DISC_MAT = new THREE.MeshBasicMaterial({ map: t, color: 0x9a8070 }); DISC_MAT.name = 'kit:manor-disc';
  }
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.15, 32), DISC_MAT); m.name = 'manor:disc';
  m.rotation.order = 'YXZ'; m.rotation.x = -HP; m.position.set(GRAM.x - 0.0, F0 + 0.78 + 0.228, GRAM.z + 0.1); group.add(m);
  return m;
}

// ------------------------------------------------------------------ while you're here
let CTX = null, AUD = null;
const FLASH_MATS = ['m_turf', 'm_mud', 'm_puddle', 'm_grav', 'm_ashlar', 'm_slate', 'm_dress'];
let HEMI = null;
function attach(ctx) {
  CTX = ctx; AUD = null;
  try { if (FX) FX.chunks = chunkKit(FX.group); } catch (e) { console.warn('manor chunks', e); }
  try { if (FX) wetMaterials(FX.group, findMat); } catch (e) { console.warn('manor wet', e); }
  try { if (FX) wetWalls(FX.group, findMat); } catch (e) { console.warn('manor wet walls', e); }
  try {
    const out = sfx.bus?.(); if (!out || !FX?.storm) return;
    const ac = out.context;
    FX.storm._audio(ac, out);
    const house = FX.storm.master;
    AUD = { ac, gram: new Gramophone(ac, house), house: new HouseSounds(ac, house, { clock: CLOCK, fires: FX.fireSpots.filter(Boolean) }) };
    AUD.gram.build().catch(e => console.warn('gramophone', e));
    const s = FX.storm, prev = s.destroy.bind(s); s.destroy = () => { prev(); AUD?.gram?.stop(); AUD?.house?.stop(); };
  } catch (e) { console.warn('manor audio', e); }
}
// The kit bakes each material into one big mesh (and all the small things: furniture, trim, books,
// chandeliers, into one more), so the whole house was drawn wherever you looked. Cut the big ones into
// pieces by floor and by a slice of the plan, so the ones behind you are skipped, and the floors you
// can't see from where you stand are hidden. The pieces share the baked vertices; each has its own
// list of triangles. (Ceilings go with the floor below them, floors with the room above.)
const CHUNK_X = [-27, -15, -6.2, 6.2, 19], STAIR_SLICE = 2;   // (every stairwell is in the middle slice: the hall, the back stair, the tower stair)
function chunkKit(group) {
  const src = []; group.traverse(o => { if (o.isMesh && o.geometry.index && (o.name === 'kit:props' || (/^kit:m_(?!dress)/.test(o.name) && o.geometry.index.count > 24000))) src.push(o); });
  const out = [];
  for (const m of src) out.push(...chunkMesh(m, m.name === 'kit:props'));   // (the dressed stone stays whole: one draw)
  return out;
}
// fine: the props, in many pieces (by floor and slice indoors; by side of the house and patch of the
// grounds outside). Otherwise one piece per floor and one for the outside, so they cost few draws.
function chunkMesh(src, fine) {
  const g = src.geometry, P = g.attributes.position.array, I = g.index.array, lists = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, x = (P[a] + P[b] + P[c]) / 3, y = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, ky = ny / (Math.hypot(nx, ny, nz) || 1);
    // indoors: well inside the outer walls (the outside faces, sills and window frames count as the outside)
    const dIn = Math.max(inR(MAIN, x, z) ? Math.min(x - MAIN[0], MAIN[2] - x, z - MAIN[1], MAIN[3] - z) : -1, inR(KITCH, x, z) ? Math.min(x - KITCH[0], z - KITCH[1], KITCH[3] - z) : -1);
    const house = dIn > 0.1 && y > F0 - 0.4 && y < EAVE + 0.2;
    let key;
    if (house) { let i = STAIR_SLICE; if (fine) { i = 0; while (i < CHUNK_X.length - 2 && x > CHUNK_X[i + 1]) i++; } key = floorOf(ky < -0.5 ? y - 0.6 : y + 0.6) * 8 + i; }
    else if (!fine) key = 100;
    else if (inR(MAIN, x, z, 3) || inR(KITCH, x, z, 3)) key = 200 + (z > -17 ? 0 : 1) + (y > F1 + 0.3 && !inR(PORT, x, z, 1.5) ? 10 : 0);   // the house's outside: front and back halves, low and high
    else key = z < -7.4 ? 100 : 101 + (x < 0 ? 0 : 1);   // the grounds: behind the house, and the front left and right
    let L = lists.get(key); if (!L) lists.set(key, L = []); L.push(I[t], I[t + 1], I[t + 2]);
  }
  if (lists.size < 2) return [];
  const out = [], sp = new THREE.Vector3(), bb = new THREE.Box3(), big = P.length / 3 > 65535;
  for (const [key, L] of lists) {
    const cg = new THREE.BufferGeometry();
    for (const n of Object.keys(g.attributes)) cg.setAttribute(n, g.attributes[n]);
    cg.setIndex(big ? new THREE.Uint32BufferAttribute(L, 1) : new THREE.Uint16BufferAttribute(L, 1));
    bb.makeEmpty(); for (const i of L) bb.expandByPoint(sp.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
    cg.boundingBox = bb.clone(); cg.boundingSphere = new THREE.Sphere(); bb.getBoundingSphere(cg.boundingSphere);
    const m = new THREE.Mesh(cg, src.material); m.name = src.name + ':' + key; m.matrixAutoUpdate = false; m.renderOrder = src.renderOrder;
    m.userData.floor = key < 100 ? Math.floor(key / 8) : -1; m.userData.slice = key < 100 ? key % 8 : -1; m.userData.high = key >= 210;
    src.parent.add(m); out.push(m);
  }
  src.parent.remove(src); g.setIndex(null);   // (the old mesh goes; its attributes live on in the pieces)
  return out;
}
// show the pieces you could see from here. Indoors: your own floor, and the stairwells' slice of the floors
// above and below; not the trim high on the house's outside (you can't see your own walls from inside).
// Outside: only the ground floor's, and only near enough to see in at the doors and windows.
function showChunks(inside, fl, head) {
  for (const m of FX.chunks ?? []) {
    const u = m.userData, f = u.floor;
    m.visible = f < 0 ? !(inside && u.high) : inside ? f === fl || (Math.abs(f - fl) === 1 && u.slice === STAIR_SLICE) : f === 0 && m.geometry.boundingBox.distanceToPoint(head) < 14;
  }
}
// which floor you're on, and are you indoors
const floorOf = y => y < F1 - 0.5 ? 0 : y < F2 - 0.5 ? 1 : y < F3 - 0.5 ? 2 : 3;
function insideAt(p) {
  const y = p.y - 1.5;
  if (inR(MAIN, p.x, p.z, -0.1) && y > F0 - 0.6) return 1;
  if (inR(KITCH, p.x, p.z, -0.1) && y > F0 - 0.6) return 1;
  if (inR(TOWER, p.x, p.z) && y > EAVE) return 1;
  if (inR(PORT, p.x, p.z, -0.1) && y > F0 - 0.6) return 0.35;
  return 0;
}
// walls between you and something on a floor: counted along the line in the plan
function wallsBetween(a, b) {
  let n = 0; const fa = floorOf(a.y - 1.5), Y = [F0, F1, F2, F3][fa] + 1.2;
  for (const w of WALLS) {
    if (Y < w.y0 || Y > w.y1) continue;
    const ca = w.X ? a.z : a.x, cb = w.X ? b.z : b.x; if ((ca - w.c) * (cb - w.c) > 0) continue;
    const t = (w.c - ca) / ((cb - ca) || 1e-6), s = w.X ? a.x + (b.x - a.x) * t : a.z + (b.z - a.z) * t;
    if (s < w.s0 || s > w.s1) continue;
    const op = w.ops.find(q => s > q.a && s < q.b && Y > q.y0 && Y < q.y1);
    n += op ? (op.door ? 0.25 : 0.8) : 1;
    if (n >= 4) break;
  }
  return n;
}
const _hv = new THREE.Vector3();
function frame(t, dt) {
  if (!FX || !CTX) return;
  dt = Math.min(dt, 0.1);
  const head = CTX.headPos ? CTX.headPos() : _hv, cam = CTX.camera;
  const yaw = cam ? new THREE.Euler().setFromQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y : 0;
  const inside = insideAt(head);
  const port = inR(PORT, head.x, head.z, 0.2) && head.y - 1.5 > F0 - 0.6 ? 1 : 0;
  const pix = CTX.inVR?.() ? 0.0011 : 2 * Math.tan((cam?.fov ?? 70) * PI / 360) / Math.max(300, innerHeight * Math.min(2, devicePixelRatio || 1));
  FX.storm.update(dt, { head, yaw, inside, port, pix, master: 1 });
  FX.trees?.update(t, FX.storm.gust);
  showChunks(inside > 0.5, floorOf(head.y - 1.5), head);
  PIANO?.update(dt, { hands: CTX.hands?.(), camera: cam, inVR: CTX.inVR?.(), paused: CTX.isPaused?.(), walls: inside > 0.5 ? wallsBetween(head, PIANO.pos) + Math.abs(floorOf(head.y - 1.5)) * 1.5 : 3 });
  // the lightning lights the world outside (and comes in at the windows)
  const f = FX.storm.flash;
  if (!FX.mats) { FX.mats = FLASH_MATS.map(n => CTX && FX.group ? findMat(FX.group, n) : null).filter(Boolean); FX.panes = findMat(FX.group, 'm_pane'); FX.lit = findMat(FX.group, 'm_lit'); }
  for (const m of FX.mats) m.color.setRGB(1 + f * 5.5, 1 + f * 5.8, 1 + f * 7);
  if (FX.panes) FX.panes.color.setRGB(1 + f * 3, 1 + f * 3.3, 1 + f * 4);   // (the rain on the glass moves by itself now: manor_rain.js)
  DOOR_FLASH.value = f * (inside > 0.5 ? 0.15 : 0.6);
  HEMI ??= findHemi(CTX.camera);
  if (HEMI) HEMI.intensity = 0.75 + f * 3;
  if (FIRE_MAT) FIRE_MAT.uniforms.uTime.value = t;
  if (FX.disc) FX.disc.rotation.z -= dt * 8.17;   // 78 turns a minute
  if (AUD) {
    const L = { x: head.x, y: head.y, z: head.z };
    const fl = Math.abs(floorOf(head.y - 1.5) - 0);
    AUD.gram.update(dt, { pos: GRAM, listener: L, yaw, inside: inside > 0.5 ? 1 : 0, walls: wallsBetween(head, GRAM), floors: inside > 0.5 ? fl : 0 });
    AUD.house.update(dt, L, p => inside > 0.5 ? wallsBetween(head, p) + Math.abs(floorOf(head.y - 1.5) - floorOf(p.y)) * 1.5 : 3);
    sfx.reverb?.(inside > 0.5 ? INDOOR_VERB : OUTDOOR_VERB);
  }
}
const INDOOR_VERB = { secs: 1.9, wet: 0.26, damp: 0.55 }, OUTDOOR_VERB = { secs: 1.4, wet: 0.12, damp: 0.6 };
function findMat(group, name) { let m = null; group.traverse(o => { if (!m && o.material?.name === 'kit:' + name) m = o.material; }); return m; }
function findHemi(cam) { let s = cam; while (s?.parent) s = s.parent; let h = null; s?.traverse?.(o => { if (!h && o.isHemisphereLight) h = o; }); return h; }
