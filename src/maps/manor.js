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
import { noise2, fbm, rng, pixels } from '../props.js?v=63';
import { addWorldTexture } from '../mapkit.js?v=63';
import { sfx } from '../audio.js?v=63';
import { DOOR_FLASH } from '../doors.js?v=63';
import { Storm, HouseSounds } from './manor_storm.js?v=63';
import { wetMaterials, wetWalls } from './manor_rain.js?v=63';
import { Gramophone } from './manor_music.js?v=63';
import { StormTrees } from './manor_trees.js?v=63';
import { facade, windowDress, column } from './manor_facade.js?v=63';
import { makeGrandPiano } from './manor_piano.js?v=63';
import { Household, LORD_CHAIR, guest, dressGuest } from './manor_people.js?v=63';
import { Security } from './manor_guards.js?v=63';
import * as CEL from './manor_cellar.js?v=63';
import { buildGarage, Garage, GAR, GF, RIDGE, inGarage, clearOf, ringHandles } from './manor_garage.js?v=63';

const PI = Math.PI, TAU = PI * 2, HP = PI / 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const GAR_E = 6.5;
const H = 40, E = 3.0, F0 = 3.45, F1 = 7.85, F2 = 11.85, F3 = 15.85, EAVE = 15.45, RISE = 4.5, KIT_TOP = F0 + 4.0;
const ss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
export const hz = z => E * (1 - ss((z - 4) / 30));   // the hill: level at the gate (z 34+), the plateau from z 4 up to the house
const zAt = h => { let a = 4, b = 34; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (hz(m) > h) a = m; else b = m; } return (a + b) / 2; };
const inR = (r, x, z, p = 0) => x > r[0] - p && x < r[2] + p && z > r[1] - p && z < r[3] + p;
const MAIN = [-18, -26, 18, -8], KITCH = [-26, -26, -18, -14], PORT = [-5, -8, 5, -4.6], TERR = [-10.4, -31, 10.4, -26], TOWER = [-3, -16, 3, -10];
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
tex('m_damask', 0.52, 512, (g, w, h, r) => {
  // a silk damask: an ogee trellis of little leaves, a palmette flower in each frame, half-drop; tone on tone
  g.fillStyle = 'rgb(204,196,174)'; g.fillRect(0, 0, w, h);
  const HI = 'rgba(219,210,186,.95)', MID = 'rgba(224,215,190,.95)', LO = 'rgba(176,166,140,.7)';
  const leaf = (x, y, a, l, b, col) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(b, -l * 0.3, b * 0.8, -l * 0.8, 0, -l); g.bezierCurveTo(-b * 0.8, -l * 0.8, -b, -l * 0.3, 0, 0); g.fill(); g.strokeStyle = LO; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -l * 0.08); g.lineTo(0, -l * 0.86); g.stroke(); g.restore(); };
  const ogee = t => Math.sin(t * PI) * (1 - 0.22 * Math.cos(t * PI) ** 2);   // half a frame's width from its point (0) to its other point (1)
  const frame = (cx, cy) => {
    for (const e of [1, -1]) for (let i = 0; i < 26; i++) { const t = i / 26, x = cx + e * ogee(t) * w * 0.25, y = cy - h / 2 + t * h, x2 = cx + e * ogee(t + 0.04) * w * 0.25, a = Math.atan2(h * 0.04, x2 - x) + PI / 2; leaf(x, y, a + 0.55 * e, w * 0.042, w * 0.014, MID); leaf(x, y, a - 0.55 * e, w * 0.042, w * 0.014, MID); }
    const s = w * 0.15, y = cy + s * 0.25;   // the palmette: a fan of petals over curled leaves, a bud above
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.42; leaf(cx, y, a, s * (1.15 - Math.abs(i - 3) * 0.13), s * 0.15, HI); }
    for (const e of [1, -1]) { leaf(cx, y + s * 0.1, e * 1.9, s * 0.8, s * 0.14, HI); leaf(cx, y + s * 0.15, e * 2.5, s * 0.85, s * 0.13, MID); g.strokeStyle = HI; g.lineWidth = w * 0.006; g.beginPath(); g.arc(cx + e * s * 0.34, y + s * 0.86, s * 0.2, e > 0 ? PI : 0, e > 0 ? PI * 2.4 : -PI * 1.4, e < 0); g.stroke(); }
    leaf(cx, y - s * 1.3, 0, s * 0.42, s * 0.1, MID); leaf(cx, y + s * 1.55, PI, s * 0.4, s * 0.09, MID);
    g.fillStyle = LO; g.beginPath(); g.arc(cx, y, s * 0.1, 0, TAU); g.fill();
  };
  for (const [cx, cy] of [[w / 4, h / 2], [w * 3 / 4, 0], [w * 3 / 4, h]]) frame(cx, cy);
  const n = noise2(206), im = g.getImageData(0, 0, w, h); for (let i = 0; i < im.data.length; i += 4) { const x = i / 4 % w, y = i / 4 / w | 0, k = 0.95 + 0.07 * fbm(x / w, y / h, 4, 3, n) + ((x & 1) ? 0.012 : -0.012) + (n(x * 0.8, y * 0.05, 410) - 0.5) * 0.03; for (let c = 0; c < 3; c++) im.data[i + c] *= k; } g.putImageData(im, 0, 0);
});
tex('m_hedge', 1.1, 512, (g, w, h, r) => {   // clipped yew: thousands of little leaves, dark in between
  g.fillStyle = '#0c120c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) { const x = r() * w, y = r() * h, a = r() * TAU, l = 7 + r() * 9, q = i / 5200, k = 0.45 + q * 0.75 + r() * 0.25; g.fillStyle = `rgb(${52 * k | 0},${78 * k | 0},${40 * k | 0})`; for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { if (x + ox < -20 || x + ox > w + 20 || y + oy < -20 || y + oy > h + 20) continue; g.save(); g.translate(x + ox, y + oy); g.rotate(a); g.beginPath(); g.ellipse(0, 0, l, l * 0.34, 0, 0, TAU); g.fill(); g.restore(); } }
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
function heightfield(k, mat, x0, z0, x1, z1, step, hf, tf, no) {
  const B = k.bucket(mat), nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step), b = B.n, m = TM[mat] ?? 1;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * step, z = z0 + j * step, y = hf(x, z), dx = hf(x + 0.3, z) - hf(x - 0.3, z), dz = hf(x, z + 0.3) - hf(x, z - 0.3), l = Math.hypot(dx, 0.6, dz);
    B.v(x, y, z, -dx / l, 0.6 / l, -dz / l, x / m, -z / m, tf(x, z));
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (no?.(x0 + (i + 0.5) * step, z0 + (j + 0.5) * step)) continue; const p = b + j * (nx + 1) + i, q = p + nx + 1; B.I.push(p, q, p + 1, p + 1, q, q + 1); }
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
    const wy = S.wain ? (o.baseY ?? y0) + S.wain : -1e9;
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
    if (q.y1 < y1 - 1e-3) { piece(q.a, q.b, q.y1, y1); if (!q.door) capH(q.a, q.b, q.y1, false); }
    if (!q.door) { capV(q.a, q.y0, q.y1, 1); capV(q.b, q.y0, q.y1, -1); }   // (a doorway is lined with wood: doorIn)
    if (q.win) windowIn(k, X, c, t, q, o.out ?? 0, o);
    if (q.door) doorIn(k, X, c, t, q, o);
    s = q.b;
  }
  piece(s, s1, y0, y1);
  // skirting on the inside faces
  // (only the faces you can see, the front and the top, straight into the panelling's bucket: a long
  // board as six faces of the prop atlas cost thousands of triangles once the light was baked along it)
  for (const side of [1, -1]) {
    const S = side > 0 ? o.A : o.B; if (!S || S.noBase || (o.out ?? 0) === side) continue;
    const tint = S.base ? [1.02, 0.99, 0.93] : [0.27, 0.18, 0.12], cc = c + side * t / 2;
    // each board runs between the openings that cross its height (and stops at a doorway's casing)
    const board = (y, h, d) => { let s2 = s0; for (const q of [...ops.filter(q => q.door || (q.y0 < y + h && q.y1 > y)), { a: s1, b: s1 }]) { const m = q.door ? CASE_W : 0; if (q.a - m - s2 > 0.05) trim(k, X, cc, side, s2, q.a - m, y, h, d, tint); s2 = q.b + m; } };
    const yb = o.baseY ?? y0; board(yb, 0.16, 0.022); if (S.rail) board(yb + S.wain - 0.025, 0.05, 0.03);
  }
}
// a painted board along a wall's face (skirting, a dado rail): its front and its top, d proud of the face at cc
function trim(k, X, cc, side, s0, s1, y, h, d, tint) {
  const f = cc + side * d, P = (s, yy, c2) => X ? [s, yy, c2] : [c2, yy, s], n = X ? [0, 0, side] : [side, 0, 0], L = s1 - s0, uv = X ? (x, yy) => [x, yy] : (x, yy, z) => [z, yy];
  k.rect('m_plaster', P(s0, y, f), X ? [L, 0, 0] : [0, 0, L], [0, h, 0], n, uv, { step: 2.0, tint });
  k.rect('m_plaster', P(s0, y + h, cc), X ? [L, 0, 0] : [0, 0, L], X ? [0, 0, side * d] : [side * d, 0, 0], [0, 1, 0], uv, { step: 2.0, tint });
  if (h < 0.1) k.rect('m_plaster', P(s0, y, cc), X ? [L, 0, 0] : [0, 0, L], X ? [0, 0, side * d] : [side * d, 0, 0], [0, -1, 0], uv, { step: 2.0, tint });   // (a rail: you see under it from below)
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
  const fr = (s, y, ww, hh, dd = 0.07) => k.det.box('paint', 0xe6e0d2, X ? ww : dd, hh, X ? dd : ww, { x: X ? s : c, y, z: X ? c : s, b: 0 });
  fr(q.a + 0.03, ym, 0.06, h); fr(q.b - 0.03, ym, 0.06, h); fr(m, q.y0 + 0.03, w, 0.06, 0.064); fr(m, q.y1 - 0.03, w, 0.06, 0.064); fr(m, ym, w, 0.07, 0.058);   // (each a little thinner than what it's let into)
  for (const f of [1 / 3, 2 / 3]) fr(q.a + w * f, ym, 0.025, h, 0.05);
  for (const f of [0.25, 0.75]) fr(m, q.y0 + h * f, w, 0.025, 0.044);
  // sills and, outside, a stone surround with a keystone
  if (out) {
    windowDress(k, FC, X, c, t, q, out);   // (manor_facade.js: architrave, sill, hood or keystone)
    const ci = c - out * (t / 2 + 0.03);
    k.det.box('wood2', 0x6a4a30, X ? w + 0.1 : 0.08, 0.04, X ? 0.08 : w + 0.1, { x: X ? m : ci, y: q.y0 - 0.014, z: X ? ci : m, b: 0 });
    // curtains, gathered back each side, and a pelmet
    if (o.curtain !== false) {
      const cur = lift(o.curtain ?? 0x6a1a1a, 1.75), cc = c - out * (t / 2 + 0.07), hh = q.y1 - (o.floorY ?? q.y0 - 0.8) + 0.35;
      for (const e of [-1, 1]) {
        const sA = e < 0 ? q.a - 0.34 : q.b + 0.04, quads = [], rows = Math.max(1, Math.ceil(hh / 1.2)), yb = q.y1 + 0.3 - hh, F = 7, W = 0.3;
        for (let j = 0; j < rows; j++) for (let i = 0; i < F; i++) {
          const y0 = yb + hh * j / rows, y1 = yb + hh * (j + 1) / rows, s0 = sA + W * i / F, s1 = sA + W * (i + 1) / F, d0 = (i & 1) * 0.05, d1 = ((i + 1) & 1) * 0.05;
          const pt = (s, y, dd) => { const cx = cc - out * dd; return X ? [s, y, cx] : [cx, y, s]; };
          const A = pt(s0, y0, d0), B = pt(s0, y1, d0), C2 = pt(s1, y1, d1), D = pt(s1, y0, d1);
          if (out * (X ? 1 : -1) > 0) quads.push([A, B, C2, D]); else quads.push([A, D, C2, B]);
          quads.push(out * (X ? 1 : -1) > 0 ? [A, D, C2, B] : [A, B, C2, D]);   // (and the back of each pleat: seen along the wall)
        }
        k.det.add(quadGeo(quads), 'fabric', cur);
      }
      k.det.box('wood2', CASING, X ? w + 0.74 : 0.16, 0.22, X ? 0.16 : w + 0.74, { x: X ? m : cc, y: q.y1 + 0.32, z: X ? cc : m, b: 0 });
    }
  }
}
// A door in an opening. The leaf (or a pair) is real (doors.js) and hangs in the middle of the wall, both
// ways; round it: a wooden lining right through the wall, a rounded hanging post on the hinge line (its
// radius is half the leaf's thickness, so the leaf turns round it without a gap or cutting into the
// frame), stop beads either side of the shut leaf (over it, and down the side it shuts against), a moulded casing on both faces and a threshold.
const CASE_W = 0.1, LINING = 0.02, LEAF_T = { grand: 0.058, panel: 0.045, glass: 0.045, plank: 0.045 };
function doorIn(k, X, c, t, q, o) {
  const d = q.door, w = q.b - q.a, h = q.y1 - q.y0, base = X ? 0 : -HP, P = (s, cc) => X ? [s, cc] : [cc, s], two = d.two || w > 1.3;
  const style = d.style ?? (two ? 'grand' : 'panel'), T = LEAF_T[style] ?? 0.045, off = LINING + T / 2 + 0.002, lh = h - LINING - 0.008;
  const leaf = { y: q.y0, h: lh, style, tint: d.tint ?? 0xffffff, both: true, max: 1.5 }, [x0, z0] = P(q.a + off, c), [x1, z1] = P(q.b - off, c);   // (they swing both ways, to just short of square: walk into one from either side)
  if (two) {
    const half = w / 2 - off + 0.001, sd = d.side ?? 1;
    k.door({ ...leaf, x: x0, z: z0, w: half, base, side: sd });
    k.door({ ...leaf, x: x1, z: z1, w: half, base: base + PI, side: -sd });
  } else if (d.flip) k.door({ ...leaf, x: x1, z: z1, w: w - off - LINING - 0.004, base: base + PI, side: d.side });   // (hung on the other side)
  else k.door({ ...leaf, x: x0, z: z0, w: w - off - LINING - 0.004, base, side: d.side });
  const skin = d.casing ? 'paint' : 'wood2', ct = d.casing ?? CASING, m = (q.a + q.b) / 2;
  const bx = (s, y, cc, ww, hh, dd, sk = skin, tint = ct) => k.det.box(sk, tint, X ? ww : dd, hh, X ? dd : ww, { x: X ? s : cc, y, z: X ? cc : s, b: 0 });
  // the lining, the hanging posts and the stops
  bx(q.a + LINING / 2, q.y0 + h / 2, c, LINING, h, t); bx(q.b - LINING / 2, q.y0 + h / 2, c, LINING, h, t); bx(m, q.y1 - LINING / 2, c, w - LINING * 2, LINING, t);
  for (const [x, z] of two ? [[x0, z0], [x1, z1]] : d.flip ? [[x1, z1]] : [[x0, z0]]) k.det.cyl(skin, ct, T / 2, lh - 0.008, { x, y: q.y0 + 0.008, z, seg: 10 });
  const st = T / 2 + 0.014;
  for (const e of [-1, 1]) { if (!two) bx(d.flip ? q.a + LINING + 0.004 : q.b - LINING - 0.004, q.y0 + h / 2, c + e * st, 0.008, h - LINING * 2, 0.014); bx(m, q.y1 - LINING - 0.003, c + e * st, w - LINING * 2, 0.006, 0.014); }
  bx(m, q.y0 - 0.036, c, w - 0.002, 0.09, t + (d.stone ? 0.14 : 0.02), d.stone ? 'stone' : 'wood2', d.stone ? 0x9a9284 : 0x8a6444);
  // the casing: a board, a raised band round its outside, a frieze and a cornice over it
  for (const e of [-1, 1]) {
    const f = c + e * t / 2, at = (s, y, ww, hh, dd) => bx(s, y, f + e * dd / 2, ww, hh, dd);
    for (const g of [-1, 1]) { const s = g < 0 ? q.a : q.b; at(s + g * 0.041, q.y0 + (h - 0.008) / 2, 0.098, h - 0.008, 0.024); at(s + g * 0.084, q.y0 + (h - 0.008) / 2, 0.02, h - 0.008, 0.036); }
    at(m, q.y1 + 0.066, w + 0.2, 0.148, 0.03); at(m, q.y1 + 0.158, w + 0.26, 0.036, 0.06);
    if (d.pediment) { at(m, q.y1 + 0.236, w + 0.1, 0.12, 0.03); at(m, q.y1 + 0.312, w + 0.22, 0.034, 0.075); }
  }
}
const win = (a, w, y0, y1, o = {}) => ({ a: a - w / 2, b: a + w / 2, y0, y1, win: true, ...o });
const door = (a, w, y0, h, d = {}) => ({ a: a - w / 2, b: a + w / 2, y0, y1: y0 + h, door: d });

// ------------------------------------------------------------------ furniture (all built here)
const BAL = [[0.025, 0], [0.03, 0.12], [0.015, 0.3], [0.03, 0.55], [0.015, 0.82], [0.02, 0.9]];   // a baluster's turned profile
const GOLD = 0xc8a04a, BRASS = 0xd0a850, WALNUT = 0xa87850, MAHOG = 0xa85a3c, CASING = 0xb08058, CANDLE = 0xfff0d8, FLAME = 0xffc070, WARM = 0xffb060;
const lift = (c, q) => { const R = c >> 16, G = c >> 8 & 255, B = c & 255, g = R * 0.35 + G * 0.5 + B * 0.15, f = v => Math.min(255, Math.round((v * 0.7 + g * 0.3) * q + 6)); return f(R) << 16 | f(G) << 8 | f(B); };   // (a deep colour made lighter: the prop pictures and the dim rooms both darken it)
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
  const W = 0.62 * n + 0.36, c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c], skin = 'vinyl'; col = lift(col, 1.55);
  k.det.box(skin, col, W, 0.24, 0.86, { x, y: y + 0.24, z, ry, b: 0.05 });
  for (let i = 0; i < n; i++) { const [cx, cz] = P(-W / 2 + 0.18 + 0.31 + i * 0.62, 0.05); k.det.box(skin, col, 0.6, 0.14, 0.7, { x: cx, y: y + 0.43, z: cz, ry, b: 0.05 }); }
  const [bx, bz] = P(0, -0.33); k.det.box(skin, col, W, 0.5, 0.22, { x: bx, y: y + 0.6, z: bz, ry, b: 0.06 });
  k.det.box(skin, col, W - 0.05, 0.12, 0.26, { x: bx, y: y + 0.84, z: bz, ry, b: 0.06 });
  for (const e of [-1, 1]) { const [ax, az] = P(e * (W / 2 - 0.09), 0.02); k.det.box(skin, col, 0.2, 0.42, 0.84, { x: ax, y: y + 0.46, z: az, ry, b: 0.06 }); k.det.cyl(skin, col, 0.12, 0.84, { x: ax, y: y + 0.66, z: az, rx: HP, ry, ord: 'YXZ', c: true, seg: 10 }); }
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
  const COLS = [0x5a1a14, 0x1a3a24, 0x2a2440, 0x6a4a20, 0x3a1a10, 0x1a2a3a, 0x7a6a50, 0x4a1a2a, 0x2a2a22].map(c => lift(c, 2.1));
  for (let j = 0; j <= shelves; j++) {
    const sy = y + 0.1 + j * (h - 0.2) / shelves; B(0, d / 2 - 0.005, w, 0.03, d - 0.01, sy);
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
  const [dx, dz] = P(0, 0.152); k.det.cyl('paper', 0xf2ead2, 0.16, 0.01, { x: dx, y: y + 1.85, z: dz, rx: HP, ry, ord: 'YXZ', c: true, seg: 20 });
  const [rx, rz] = P(0, 0.155); k.det.torus('chrome', BRASS, 0.165, 0.01, { x: rx, y: y + 1.85, z: rz, ry, ts: 20 });
  const [nx2, nz2] = P(0, 0.162); k.det.box('iron', 0x111111, 0.012, 0.11, 0.004, { x: nx2, y: y + 1.89, z: nz2, ry, rz: 0.5, b: 0 }); k.det.box('iron', 0x111111, 0.01, 0.075, 0.004, { x: nx2, y: y + 1.87, z: nz2, ry, rz: -1.9, b: 0 });
  const [px, pz] = P(0, 0.1); k.det.box('chrome', BRASS, 0.012, 0.55, 0.01, { x: px, y: y + 1.05, z: pz, ry, b: 0 }); k.det.cyl('chrome', BRASS, 0.06, 0.012, { x: px, y: y + 0.76, z: pz, rx: HP, ry, ord: 'YXZ', c: true, seg: 14 });
  k.solid(x - 0.3, y, z - 0.3, x + 0.3, y + 2.3, z + 0.3, { shadow: false });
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
  const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c], W = o.w ?? 1.8, L = 2.2, wood = o.wood ?? MAHOG, cov = lift(o.cover ?? 0x6a1a24, 1.5);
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
// --- smaller things for the bedrooms and the kitchen
// a pendant oil lamp: chain, brass font, a glowing glass globe
function oilLamp(k, x, yTop, z, o = {}) {
  const y = yTop - (o.drop ?? 0.75), D = k.det;
  D.box('chrome', BRASS, 0.012, yTop - y - 0.2, 0.012, { x, y: (yTop + y + 0.2) / 2, z, b: 0 }); D.lathe('chrome', BRASS, [[0, 0], [0.05, 0], [0.06, 0.02], [0, 0.03]], { x, y: yTop - 0.03, z, seg: 10 });
  D.lathe('chrome', BRASS, [[0, -0.2], [0.03, -0.19], [0.085, -0.13], [0.09, -0.1], [0.05, -0.07], [0, -0.07]], { x, y, z, seg: 12 });
  D.lathe('plain', 0xffdcA0, [[0.04, -0.07], [0.1, -0.02], [0.115, 0.05], [0.08, 0.13], [0.045, 0.16]], { x, y, z, seg: 12, glow: 1.5 });
  D.lathe('chrome', BRASS, [[0, 0.16], [0.16, 0.15], [0.1, 0.2], [0.03, 0.24], [0, 0.24]], { x, y, z, seg: 12 });
  k.lamp(x, y - 0.1, z, 0xffcc88, o.power ?? 2.4, o.radius ?? 7.5); k.halo(x, y + 0.04, z, 0xffc070, 0.45);
}
// a travelling trunk: canvas sides, a domed lid, wooden battens, brass corners
function trunk(k, x, y, z, ry, col = 0x4a3a28) {
  const c = Math.cos(ry), s = Math.sin(ry), D = k.det, at = (a, h, b, o = {}) => ({ x: x + a * c + b * s, y: y + h, z: z - a * s + b * c, ry, ...o });
  D.box('canvas', col, 0.96, 0.34, 0.5, at(0, 0.18, 0, { b: 0.012 }));
  D.ext('canvas', col, [[-0.25, 0], [0.25, 0], [0.25, 0.04], [0.19, 0.12], [0.08, 0.16], [-0.08, 0.16], [-0.19, 0.12], [-0.25, 0.04]], 0.96, at(0, 0.36, 0, { ry: ry + HP }));
  for (const a of [-0.44, -0.16, 0.16, 0.44]) { D.box('wood2', WALNUT, 0.05, 0.35, 0.52, at(a, 0.18, 0, { b: 0.004 })); D.box('wood2', WALNUT, 0.05, 0.02, 0.2, at(a, 0.522, 0, { b: 0.004 })); }
  for (const a of [-0.47, 0.47]) for (const b of [-0.24, 0.24]) D.box('chrome', BRASS, 0.05, 0.07, 0.05, at(a, 0.045, b, { b: 0.008 }));
  D.box('chrome', BRASS, 0.07, 0.1, 0.012, at(0, 0.34, 0.258, { b: 0.004 })); for (const a of [-0.3, 0.3]) D.box('vinyl', 0x3a2212, 0.035, 0.22, 0.01, at(a, 0.32, 0.256, { b: 0 }));
  const hw = Math.abs(c) * 0.48 + Math.abs(s) * 0.25, hd = Math.abs(s) * 0.48 + Math.abs(c) * 0.25; k.solid(x - hw, y, z - hd, x + hw, y + 0.5, z + hd, { shadow: false });
}
// a marble-topped washstand: the bowl and jug, a towel over the rail
function washstand(k, x, y, z, ry) {
  const c = Math.cos(ry), s = Math.sin(ry), D = k.det, at = (a, h, b, o = {}) => ({ x: x + a * c + b * s, y: y + h, z: z - a * s + b * c, ry, ...o });
  table(k, x, y, z, 0.9, 0.46, 0.74, ry, WALNUT); D.box('stone', 0xe4e0d8, 0.94, 0.025, 0.5, at(0, 0.755, 0, { b: 0.006 })); D.box('stone', 0xe4e0d8, 0.94, 0.16, 0.02, at(0, 0.84, -0.24, { b: 0.004 }));
  D.lathe('plain', 0xf0ece2, [[0.05, 0], [0.07, 0.01], [0.15, 0.07], [0.185, 0.12], [0.175, 0.12], [0.13, 0.06], [0, 0.03]], at(0.14, 0.767, 0.02, { seg: 16 }));
  D.lathe('plain', 0xf0ece2, [[0, 0], [0.055, 0], [0.09, 0.07], [0.085, 0.14], [0.05, 0.21], [0.055, 0.26], [0, 0.25]], at(-0.24, 0.767, 0.0, { seg: 14 })); D.torus('plain', 0xf0ece2, 0.055, 0.009, at(-0.33, 0.93, 0, { rs: 5, ts: 12 }));
  D.box('fabric', 0xece6da, 0.24, 0.4, 0.015, at(-0.12, 0.5, 0.245, { b: 0.006 }));
}
// a dressing table: two small drawers, an oval looking-glass, a stool, bottles and a brush
function dressing(k, x, y, z, ry, fab) {
  const c = Math.cos(ry), s = Math.sin(ry), D = k.det, at = (a, h, b, o = {}) => ({ x: x + a * c + b * s, y: y + h, z: z - a * s + b * c, ry, ...o });
  table(k, x, y, z, 1.1, 0.5, 0.74, ry, MAHOG); for (const e of [-1, 1]) { D.box('wood2', MAHOG, 0.26, 0.16, 0.2, at(e * 0.4, 0.82, -0.12, { b: 0.006 })); D.sphere('chrome', BRASS, 0.012, at(e * 0.4, 0.82, -0.012, { ws: 6, hs: 4 })); }
  for (const e of [-1, 1]) D.box('wood2', MAHOG, 0.03, 0.6, 0.03, at(e * 0.25, 1.04, -0.16, { b: 0.006 }));
  D.lathe('wood2', MAHOG, [[0, 0], [0.235, 0], [0.25, 0.012], [0.235, 0.028], [0.205, 0.03]], at(0, 1.16, -0.18, { rx: HP, ord: 'YXZ', sz: 1.3, seg: 24 })); D.lathe('chrome', 0xb8c4cc, [[0, 0.02], [0.207, 0.02], [0.207, 0.027], [0, 0.027]], at(0, 1.16, -0.18, { rx: HP, ord: 'YXZ', sz: 1.3, seg: 24 }));
  for (const [a, b, h, t] of [[-0.14, 0.06, 0.09, 0x8ab0a0], [-0.06, 0.1, 0.06, 0xc08a9a], [0.2, 0.08, 0.07, 0xd0b060]]) D.lathe('glass', t, [[0, 0], [0.022, 0], [0.026, h * 0.5], [0.008, h * 0.75], [0.012, h], [0, h]], at(a, 0.74, b, { seg: 8 }));
  D.box('chrome', 0xd8d4c8, 0.05, 0.02, 0.17, at(0.07, 0.752, 0.08, { ry: ry + 0.5, b: 0.008 }));
  D.lathe('wood2', MAHOG, [[0, 0], [0.16, 0], [0.16, 0.02], [0.03, 0.06], [0.03, 0.34], [0.12, 0.4], [0, 0.4]], at(0, 0, 0.52, { seg: 12 })); D.lathe('plush', lift(fab, 1.5), [[0, 0.4], [0.18, 0.4], [0.19, 0.44], [0.16, 0.48], [0, 0.49]], at(0, 0, 0.52, { seg: 14 }));
}
// a kitchen dresser: cupboards below, plates and jugs on the shelves
function dresser(k, x, y, z, ry, w = 1.8) {
  const c = Math.cos(ry), s = Math.sin(ry), D = k.det, W = 0xa08058, at = (a, h, b, o = {}) => ({ x: x + a * c + b * s, y: y + h, z: z - a * s + b * c, ry, ...o });
  cabinet(k, x, y, z, ry, w, 0.88, 0.48, W); D.box('wood2', lift(W, 0.7), w, 1.3, 0.02, at(0, 1.57, -0.22, { b: 0 }));
  for (const e of [-1, 1]) D.box('wood2', W, 0.04, 1.3, 0.26, at(e * (w / 2 - 0.02), 1.57, -0.1, { b: 0.005 })); D.box('wood2', W, w + 0.08, 0.07, 0.32, at(0, 2.25, -0.08, { b: 0.012 }));
  for (let r = 0; r < 3; r++) { const h = 0.94 + r * 0.44; if (r) D.box('wood2', W, w - 0.08, 0.028, 0.24, at(0, h - 0.014, -0.1, { b: 0.004 }));
    for (let i = 0; i < 6; i++) { const a = (i - 2.5) * w * 0.145, q = k.rand(); if (r === 1 || q < 0.55) D.lathe('plain', r === 1 ? (i & 1 ? 0x9ab0d0 : 0xf0ece2) : 0xe8e2d4, [[0, 0], [0.06, 0.004], [0.125, 0.02], [0.125, 0.026], [0.06, 0.012], [0, 0.012]], at(a, h + 0.125, -0.17, { rx: HP - 0.2, ord: 'YXZ', seg: 14 })); else D.lathe('plain', q < 0.75 ? 0xb08a5a : 0xe0d8c8, [[0, 0], [0.05, 0], [0.065, 0.06], [0.055, 0.13], [0.035, 0.15], [0.04, 0.18], [0, 0.18]], at(a, h, -0.09, { seg: 10 })); } }
}
function bench(k, x, y, z, w) { k.det.box('wood2', 0xa88a64, w, 0.045, 0.28, { x, y: y + 0.44, z, b: 0.01 }); for (const e of [-1, 1]) k.det.box('wood2', 0x98785a, 0.05, 0.42, 0.24, { x: x + e * (w / 2 - 0.2), y: y + 0.21, z, b: 0.006 }); k.det.box('wood2', 0x98785a, w - 0.4, 0.06, 0.03, { x, y: y + 0.2, z, b: 0.004 }); k.solid(x - w / 2, y, z - 0.14, x + w / 2, y + 0.46, z + 0.14, { shadow: false }); }
// a child's cot: turned corner posts, bars all round, a quilt
function cot(k, x, y, z) {
  const D = k.det, W = 0.66, L = 1.25; D.box('fabric', 0xe8e0d0, W - 0.06, 0.12, L - 0.06, { x, y: y + 0.42, z, b: 0.04 }); D.box('quilt', 0x8aa0b8, W - 0.04, 0.05, L * 0.62, { x, y: y + 0.5, z: z - 0.18, b: 0.02 }); D.box('fabric', 0xf2eee4, W * 0.6, 0.08, 0.24, { x, y: y + 0.52, z: z + L / 2 - 0.2, b: 0.03 });
  for (const a of [-1, 1]) { for (const b of [-1, 1]) D.lathe('wood2', 0xc8b898, [[0, 0], [0.022, 0], [0.03, 0.3], [0.022, 0.8], [0.034, 0.9], [0, 0.95]], { x: x + a * W / 2, y, z: z + b * L / 2, seg: 8 });
    for (const h of [0.34, 0.8]) { D.box('wood2', 0xc8b898, 0.03, 0.035, L, { x: x + a * W / 2, y: y + h, z, b: 0.004 }); D.box('wood2', 0xc8b898, W, 0.035, 0.03, { x, y: y + h, z: z + a * L / 2, b: 0.004 }); }
    for (let i = 1; i < 9; i++) D.box('wood2', 0xc8b898, 0.014, 0.46, 0.014, { x: x + a * W / 2, y: y + 0.57, z: z - L / 2 + L * i / 9, b: 0 }); for (let i = 1; i < 5; i++) D.box('wood2', 0xc8b898, 0.014, 0.46, 0.014, { x: x - W / 2 + W * i / 5, y: y + 0.57, z: z + a * L / 2, b: 0 }); }
  k.solid(x - W / 2, y, z - L / 2, x + W / 2, y + 0.8, z + L / 2, { shadow: false });
}
// where a piece's own right (a), up (h) and front (b) fall in the house
const AT = (x, y, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry); return (a, h, b, o = {}) => ({ x: x + a * c + b * s, y: y + h, z: z - a * s + b * c, ry: ry + (o.tw ?? 0), ...o }); };
const block = (k, x, y, z, ry, w, h, d) => { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), hw = c * w / 2 + s * d / 2, hd = s * w / 2 + c * d / 2; k.solid(x - hw, y, z - hd, x + hw, y + h, z + hd, { shadow: false }); };
const SPINE = [0x6a2a22, 0x2a4a3a, 0x2a3458, 0x6a4a22, 0x4a2a44, 0x8a7448];
function books(k, at, a, h, b, n = 4) { let y = h; for (let i = 0; i < n; i++) { const t = 0.022 + k.rand() * 0.022, w = 0.13 + k.rand() * 0.05; k.det.box('vinyl', lift(SPINE[Math.floor(k.rand() * 6)], 1.6), w, t, 0.2, at(a, y + t / 2, b, { tw: k.rand(-0.4, 0.4), b: 0.003 })); y += t; } }
// a writing desk with its chair: blotter, letters, an inkwell and quill, a pile of books
function writingDesk(k, x, y, z, ry, o = {}) {
  const at = AT(x, y, z, ry), D = k.det, w = o.w ?? 1.25; table(k, x, y, z, w, 0.66, 0.76, ry, o.wood ?? MAHOG);
  D.box('vinyl', 0x35503c, 0.5, 0.008, 0.36, at(0, 0.765, 0.06, { b: 0 })); for (const [a, b, t] of [[-0.06, 0.08, 0.2], [0.05, 0.05, -0.15], [0.3, 0.14, 0.5]]) D.box('paper', 0xf0e6cc, 0.15, 0.003, 0.21, at(a, 0.772 + t * 0.004, b, { tw: t, b: 0 }));
  D.lathe('glass', 0x2a3a5a, [[0, 0], [0.03, 0], [0.032, 0.03], [0.014, 0.04], [0.016, 0.05], [0, 0.05]], at(0.2, 0.76, -0.14, { seg: 8 })); D.tube('paper', 0xf4f0e4, [[0, 0.03, 0], [0.03, 0.12, 0.01], [0.09, 0.2, 0.03]], 0.004, at(0.2, 0.76, -0.14, { seg: 4, n: 5 }));
  books(k, at, -w / 2 + 0.16, 0.76, -0.1, 4); const [cx, cz] = [at(0, 0, -0.62).x, at(0, 0, -0.62).z]; diningChair(k, cx, y, cz, ry, o.fab ?? 0x4a3424);
  if (o.candle !== false) { const q = at(w / 2 - 0.16, 0.76, -0.12); candelabra(k, q.x, q.y, q.z, 3, true); }
}
// a tall looking-glass on its stand
function cheval(k, x, y, z, ry) {
  const at = AT(x, y, z, ry), D = k.det; for (const e of [-1, 1]) { D.lathe('wood2', MAHOG, [[0, 0.06], [0.022, 0.06], [0.03, 0.2], [0.018, 0.5], [0.028, 0.9], [0.016, 1.5], [0.03, 1.56], [0, 1.6]], at(e * 0.33, 0, 0, { seg: 8 })); D.box('wood2', MAHOG, 0.05, 0.05, 0.44, at(e * 0.33, 0.05, 0, { b: 0.015 })); }
  D.box('wood2', MAHOG, 0.64, 0.04, 0.03, at(0, 0.3, 0, { b: 0.006 })); D.box('wood2', MAHOG, 0.58, 1.3, 0.035, at(0, 0.98, 0.01, { rx: -0.1, ord: 'YXZ', b: 0.012 })); D.box('chrome', 0xa8b8c4, 0.49, 1.2, 0.01, at(0, 0.98, 0.029, { rx: -0.1, ord: 'YXZ', b: 0 })); block(k, x, y, z, ry, 0.7, 1.5, 0.4);
}
// a folding screen, painted panels
function screen(k, x, y, z, ry, col) {
  const at = AT(x, y, z, ry), D = k.det; for (let i = 0; i < 4; i++) { const t = i & 1 ? 0.42 : -0.42, a = (i - 1.5) * 0.46, b = 0; D.box('fabric', i & 1 ? lift(col, 1.5) : col, 0.44, 1.5, 0.02, at(a, 0.92, b, { tw: t, b: 0 })); for (const h of [0.14, 0.92, 1.7]) D.box('wood2', WALNUT, 0.5, 0.05, 0.035, at(a, h, b, { tw: t, b: 0.005 })); for (const e of [-1, 1]) { const q = at(a + e * 0.235 * Math.cos(t), 0.88, b - e * 0.235 * Math.sin(t)); D.box('wood2', WALNUT, 0.03, 1.7, 0.035, { ...q, ry: ry + t, b: 0.004 }); } }
  block(k, x, y, z, ry, 1.8, 1.7, 0.22);
}
function coatStand(k, x, y, z, coat = 0x3a3226) {
  const D = k.det; D.lathe('wood2', WALNUT, [[0, 0], [0.2, 0], [0.2, 0.03], [0.05, 0.08], [0.025, 0.2], [0.03, 0.9], [0.02, 1.7], [0.04, 1.76], [0, 1.82]], { x, y, z, seg: 10 });
  for (let i = 0; i < 5; i++) { const a = i * 1.257, c = Math.cos(a), s = Math.sin(a); D.tube('wood2', WALNUT, [[x + c * 0.02, y + 1.56, z + s * 0.02], [x + c * 0.14, y + 1.56, z + s * 0.14], [x + c * 0.18, y + 1.68, z + s * 0.18]], 0.01, { seg: 5, n: 5 }); }
  D.loft('fabric', lift(coat, 1.5), [[x + 0.13, y + 0.5, z, 0.2, 0.08, 2.4], [x + 0.14, y + 0.9, z, 0.17, 0.075, 2.4], [x + 0.14, y + 1.3, z, 0.2, 0.07, 2.4], [x + 0.14, y + 1.5, z, 0.13, 0.05, 2.2], [x + 0.15, y + 1.6, z, 0.03, 0.03, 2]], { axis: 'y', seg: 12 });
  D.lathe('fabric', 0x2a2420, [[0, 0.12], [0.085, 0.12], [0.09, 0.02], [0.15, 0.0], [0.15, 0.012], [0, 0.02]], { x: x - 0.06, y: y + 1.76, z: z - 0.03, seg: 14 }); k.solid(x - 0.2, y, z - 0.2, x + 0.2, y + 1.7, z + 0.2, { shadow: false });
}
// a packing case: boards and corner battens; hat boxes and suitcases
function crate(k, x, y, z, ry, w = 0.7, h = 0.5, d = 0.5, solid = true) { const at = AT(x, y, z, ry), D = k.det, c = 0xc8a678; D.box('wood', c, w, h - 0.016, d, at(0, h / 2, 0, { b: 0.004 })); for (const e of [-1, 1]) { D.box('wood', lift(c, 0.75), 0.06, h - 0.008, d + 0.03, at(e * (w / 2 - 0.026), h / 2, 0, { b: 0.003 })); D.box('wood', lift(c, 0.75), w + 0.016, 0.06, d + 0.026, at(0, h / 2 + e * (h / 2 - 0.03), 0, { b: 0.003 })); } if (solid) block(k, x, y, z, ry, w, h, d); }
function hatBox(k, x, y, z, r, h, col) { k.det.cyl('paper', col, r, h, { x, y, z, seg: 18 }); k.det.cyl('paper', lift(col, 0.8), r + 0.008, 0.05, { x, y: y + h - 0.045, z, seg: 18 }); k.det.box('fabric', 0x8a3a3a, 0.03, 0.006, r * 2, { x, y: y + h + 0.008, z, b: 0 }); }
function suitcase(k, x, y, z, ry, col, w = 0.66) { const at = AT(x, y, z, ry), D = k.det; D.box('vinyl', col, w, 0.2, 0.42, at(0, 0.1, 0, { b: 0.02 })); for (const a of [-0.2, 0.2]) D.box('vinyl', lift(col, 0.6), 0.04, 0.206, 0.426, at(a, 0.1, 0, { b: 0.006 })); D.box('chrome', BRASS, 0.05, 0.04, 0.01, at(0, 0.12, 0.212, { b: 0 })); D.tube('vinyl', lift(col, 0.6), [[-0.08, 0, 0], [-0.06, 0, 0.04], [0.06, 0, 0.04], [0.08, 0, 0]], 0.01, at(0, 0.1, 0.21, { seg: 5, n: 6 })); }
// something big under a dust sheet: rounded shoulders, the hem spread on the floor in folds
function sheeted(k, x, y, z, w, h, d, ry, back = 0) {
  const g = [], N = 36, R = [[0.0, 1.16], [0.05, 1.1], [0.3, 1.03], [0.75, 1.0], [0.93, 0.96], [0.985, 0.86], [1.0, 0.6]], c = Math.cos(ry), s = Math.sin(ry), P = (i, j) => { const a = i / N * TAU, [t, q] = R[j], ca = Math.cos(a), sa = Math.sin(a), n = 5, r = 1 / Math.pow(Math.pow(Math.abs(ca), n) + Math.pow(Math.abs(sa), n), 1 / n), f = 1 + (1 - t) * 0.07 * Math.sin(a * 9 + x * 5) + (1 - t) * 0.04 * Math.sin(a * 17 + z * 3), px = ca * r * q * f * w / 2, pz = sa * r * q * f * d / 2, top = h - (back ? (pz > -d * 0.18 ? back : 0) : 0) * Math.min(1, t * 1.4); return [x + px * c + pz * s, y + 0.004 + t * top, z - px * s + pz * c]; };
  const pos = [], uv = []; for (let j = 0; j + 1 < R.length; j++) for (let i = 0; i < N; i++) { const A = P(i, j), B = P(i + 1, j), C2 = P(i + 1, j + 1), D2 = P(i, j + 1); for (const [p, u, v] of [[A, i / N, j / 7], [C2, (i + 1) / N, (j + 1) / 7], [B, (i + 1) / N, j / 7], [A, i / N, j / 7], [D2, i / N, (j + 1) / 7], [C2, (i + 1) / N, (j + 1) / 7]]) { pos.push(...p); uv.push(u, v); } }
  const L = R.length - 1; for (let i = 0; i < N; i++) { const A = P(i, L), B = P(i + 1, L), a = i / N * TAU; const mid = [x, (A[1] + B[1]) / 2, z]; mid[1] = y + h - back * 0.5; pos.push(...A, ...mid, ...B); uv.push(0.2, 0.2, 0.5, 0.5, 0.8, 0.2); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); // smooth folds: the cloth's own slope at each point
  const nAt = (i, j) => { const a = P(i + 0.6, j), b = P(i - 0.6, j), u = P(i, Math.min(L, j + 1)), v = P(i, Math.max(0, j - 1)), e = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], f = [u[0] - v[0], u[1] - v[1], u[2] - v[2]]; let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1, p = P(i, j), o = Math.sign(n[0] * (p[0] - x) + n[2] * (p[2] - z) || 1); n = n.map(q => q / l * o); n[1] = Math.abs(n[1]) + (j >= L - 1 ? 0.9 : 0.15); const m = Math.hypot(...n); return n.map(q => q / m); }, nrm = [];
  for (let j = 0; j < L; j++) for (let i = 0; i < N; i++) for (const [q, w] of [[i, j], [i + 1, j + 1], [i + 1, j], [i, j], [i, j + 1], [i + 1, j + 1]]) nrm.push(...nAt(q, w));
  for (let i = 0; i < N; i++) nrm.push(...nAt(i, L), 0, 1, 0, ...nAt(i + 1, L));
  G.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); k.det.add(G, 'fabric', 0xcfc8b8); block(k, x, y, z, ry, w, h - back, d);
}
function dressForm(k, x, y, z, ry, col) { const D = k.det, at = AT(x, y, z, ry); D.lathe('wood2', WALNUT, [[0, 0], [0.2, 0], [0.18, 0.03], [0.03, 0.07], [0.02, 0.8], [0, 0.8]], at(0, 0, 0, { seg: 12 })); D.loft('canvas', col, [[x, y + 0.78, z, 0.16, 0.12, 2.2], [x, y + 0.92, z, 0.185, 0.135, 2.2], [x, y + 1.08, z, 0.125, 0.1, 2.1], [x, y + 1.28, z, 0.175, 0.13, 2.2], [x, y + 1.4, z, 0.185, 0.095, 2.5], [x, y + 1.46, z, 0.07, 0.06, 2], [x, y + 1.54, z, 0.055, 0.055, 2]], { axis: 'y', seg: 16 }); D.sphere('wood2', WALNUT, 0.045, at(0, 1.58, 0, { ws: 8, hs: 6 })); k.solid(x - 0.2, y, z - 0.2, x + 0.2, y + 1.5, z + 0.2, { shadow: false }); }
// pictures stood on the floor against something, backs and faces
function leaning(k, x, y, z, ry, n = 3) { for (let i = 0; i < n; i++) { const at = AT(x, y, z, ry), w = 0.9 - i * 0.16, h = 0.7 - i * 0.1, t = -0.2, b = i * 0.07; k.det.box('chrome', i & 1 ? GOLD : 0x6a4a2a, w, h, 0.035, at(i * 0.06 - 0.06, h / 2 * Math.cos(t), b, { rx: t, ord: 'YXZ', b: 0.008 })); k.det.box('canvas', [0x4a5a50, 0x6a4a3a, 0x3a4458][i % 3], w - 0.12, h - 0.12, 0.006, at(i * 0.06 - 0.06, h / 2 * Math.cos(t) + 0.004, b + 0.019, { rx: t, ord: 'YXZ', b: 0 })); } }
function rolledRug(k, x, y, z, ry, L, col) { const at = AT(x, y, z, ry); k.det.rod('fabric', col, 0.1, L, at(0, 0.1, 0, { seg: 12 })); k.det.rod('fabric', lift(col, 1.5), 0.085, L + 0.02, at(0, 0.1, 0, { seg: 12 })); for (const a of [-0.3, 0.3]) k.det.rod('fabric', 0xc8b890, 0.104, 0.025, at(a * L, 0.1, 0, { seg: 12 })); }
function sideTable(k, x, y, z, r = 0.3, wood = MAHOG) { k.det.lathe('wood2', wood, [[0, 0], [0.19, 0], [0.17, 0.03], [0.035, 0.1], [0.03, 0.35], [0.045, 0.5], [0.03, 0.58], [0.1, 0.62], [r - 0.02, 0.625], [r, 0.64], [r - 0.01, 0.655], [0, 0.655]], { x, y, z, seg: 18 }); k.solid(x - r * 0.8, y, z - r * 0.8, x + r * 0.8, y + 0.65, z + r * 0.8, { shadow: false }); }
function teaThings(k, x, y, z) { const D = k.det; D.lathe('chrome', 0xd8d4c8, [[0, 0], [0.19, 0], [0.2, 0.012], [0, 0.008]], { x, y, z, seg: 18 }); D.lathe('plain', 0xe8e4f0, [[0, 0], [0.045, 0], [0.07, 0.05], [0.055, 0.1], [0.02, 0.115], [0.012, 0.13], [0, 0.13]], { x: x - 0.04, y: y + 0.01, z, seg: 12 }); D.tube('plain', 0xe8e4f0, [[x + 0.02, y + 0.045, z], [x + 0.07, y + 0.07, z], [x + 0.09, y + 0.11, z]], 0.009, { seg: 5, n: 5 }); for (const [a, b] of [[0.09, 0.1], [0.06, -0.11]]) { D.lathe('plain', 0xf0ece2, [[0, 0.004], [0.05, 0.008], [0.055, 0.014], [0, 0.01]], { x: x + a, y: y + 0.01, z: z + b, seg: 12 }); D.lathe('plain', 0xf0ece2, [[0.018, 0.012], [0.032, 0.04], [0.034, 0.055], [0.028, 0.05], [0, 0.02]], { x: x + a, y: y + 0.01, z: z + b, seg: 10 }); } }
function dollHouse(k, x, y, z, ry) { const at = AT(x, y, z, ry), D = k.det; D.box('wood2', 0xe0d4c0, 0.8, 0.62, 0.42, at(0, 0.35, 0, { b: 0.006 })); D.ext('wood2', 0x7a3a34, [[-0.27, 0], [0.27, 0], [0, 0.26]], 0.88, at(0, 0.66, 0, { tw: HP })); D.box('wood2', 0x7a3a34, 0.09, 0.2, 0.09, at(0.24, 0.86, 0, { b: 0.004 })); D.box('wood2', 0x2a4a3a, 0.12, 0.22, 0.01, at(0, 0.15, 0.214, { b: 0.002 })); for (const a of [-0.26, 0, 0.26]) for (const h of [0.2, 0.5]) if (a || h > 0.3) { D.box('plain', 0xffdca0, 0.12, 0.14, 0.006, at(a, h, 0.212, { b: 0, glow: 0.35 })); D.box('wood2', 0xf4f0e8, 0.012, 0.15, 0.008, at(a, h, 0.214, { b: 0 })); D.box('wood2', 0xf4f0e8, 0.13, 0.012, 0.008, at(a, h, 0.214, { b: 0 })); } block(k, x, y, z, ry, 0.82, 0.9, 0.46); }
function armoire(k, x, y, z, ry, wood = WALNUT) { const at = AT(x, y, z, ry), D = k.det; D.box('wood2', wood, 1.25, 1.9, 0.56, at(0, 1.05, 0, { b: 0.01 })); D.box('wood2', wood, 1.36, 0.1, 0.64, at(0, 2.04, 0, { b: 0.02 })); D.ext('wood2', wood, [[-0.64, 0], [0.64, 0], [0.5, 0.1], [0.2, 0.16], [0, 0.24], [-0.2, 0.16], [-0.5, 0.1]], 0.05, at(0, 2.08, 0.26)); D.box('wood2', wood, 1.32, 0.12, 0.61, at(0, 0.1, 0, { b: 0.015 }));
  for (const e of [-1, 1]) { D.box('wood2', lift(wood, 1.3), 0.56, 1.5, 0.025, at(e * 0.3, 1.12, 0.288, { b: 0.01 })); for (const [h, q] of [[0.74, 0.5], [1.46, 0.66]]) D.box('wood2', lift(wood, 0.75), 0.4, q, 0.02, at(e * 0.3, h, 0.297, { b: 0.012 })); D.sphere('chrome', BRASS, 0.02, at(e * 0.05, 1.1, 0.31, { ws: 8, hs: 6 })); for (const b of [-1, 1]) D.sphere('wood2', wood, 0.05, at(e * 0.56, 0.04, b * 0.22, { ws: 8, hs: 6 })); } block(k, x, y, z, ry, 1.3, 2.1, 0.6); }
function wingChair(k, x, y, z, ry, col = 0x2a4a3a) {
  col = lift(col, 1.55); const D = k.det, dk = lift(col, 0.72), c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c], at = (a, h, b, o = {}) => { const [px, pz] = P(a, b); return { x: px, y: y + h, z: pz, ry, ...o }; };
  D.box('plush', dk, 0.64, 0.2, 0.62, at(0, 0.27, 0.01, { b: 0.035 })); D.box('plush', col, 0.5, 0.15, 0.6, at(0, 0.42, 0.06, { b: 0.06 }));   // the frame, the seat cushion
  const back = [[-0.29, 0], [0.29, 0], [0.315, 0.4], [0.3, 0.62], [0.2, 0.75], [0.08, 0.79], [-0.08, 0.79], [-0.2, 0.75], [-0.3, 0.62], [-0.315, 0.4]];
  D.ext('plush', dk, back, 0.09, at(0, 0.36, -0.33, { rx: -0.13, ord: 'YXZ' })); D.ext('plush', col, back.map(([a, b]) => [a * 0.8, 0.07 + b * 0.86]), 0.07, at(0, 0.36, -0.265, { rx: -0.13, ord: 'YXZ' }));
  for (let i = 0; i < 3; i++) for (let q = -1; q <= 1; q++) { const h = 0.62 + i * 0.16; D.sphere('plush', dk, 0.011, at(q * 0.13 + (i & 1 ? 0.065 : 0) * (q < 1 ? 1 : 0), h, -0.215 - (h - 0.36) * 0.13, { ws: 6, hs: 4 })); }   // buttoned
  for (const e of [-1, 1]) {
    D.ext('plush', dk, [[-0.36, 0.55], [0.0, 0.55], [0.02, 0.66], [-0.05, 0.8], [-0.1, 0.96], [-0.2, 1.07], [-0.38, 1.1]].map(([a, b]) => [-a, b - 0.55]), 0.055, at(e * 0.315, 0.55, 0, { ry: ry + HP + e * 0.1 }));   // the wings
    D.box('plush', dk, 0.085, 0.3, 0.6, at(e * 0.32, 0.45, 0.02, { b: 0.03 }));   // the arms, rolled over at the top
    const [ax, az] = P(e * 0.325, 0.03); D.cyl('plush', col, 0.062, 0.62, { x: ax, y: y + 0.61, z: az, rx: HP, ry, ord: 'YXZ', c: true, seg: 12 });
    const [fx, fz] = P(e * 0.325, 0.345); D.sphere('plush', dk, 0.05, { x: fx, y: y + 0.61, z: fz, ws: 10, hs: 6, sy: 1, sz: 1, ry });
    for (const b of [-1, 1]) { const [lx, lz] = P(e * 0.27, b * 0.26); D.lathe('wood2', WALNUT, [[0, 0], [0.018, 0], [0.026, 0.02], [0.016, 0.07], [0.034, 0.15], [0, 0.18]], { x: lx, y, z: lz, seg: 8 }); }
  }
  k.solid(x - 0.36, y, z - 0.36, x + 0.36, y + 0.5, z + 0.36, { shadow: false });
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
  attach(ctx) { attach(ctx); HOUSE.attach(ctx); GUARDS.attach(ctx); }, guardIO: x => { DOORS = x.doors; GUARDS.attach(x); }, ray: (o, d, max) => FX?.wine?.ray(o, d, max), guards: () => GUARDS,   // the security (manor_guards.js)
  folk: () => { if (FX?.wine?.all.some(b => b.gone || b.loose)) FX.wine.reset(); return [...HOUSE.list(), ...GUARDS.list()]; }, folkN: 14, folkFar: [17, 8], household: () => HOUSE,   // the butlers and the owner (manor_people.js)
  openings: () => WALLS.flatMap(w => w.ops.filter(q => !q.win).map(q => ({ ax: w.X, m: (q.a + q.b) / 2, c: w.c, w: q.b - q.a, y: q.y0, h: q.y1 - q.y0, door: !!q.door }))),   // (for checking the house)
  guest, dressGuest,   // (anyone spawned here is dressed for the evening)
  placeGuest(d, x, z, head) {   // whoever is spawned starts on the floor you're standing on, or on the ground outside (not at height 0, inside the hill)
    const main = Math.abs(x) < 18 && z < -8 && z > -26; let y = groundAt(x, z); const low = CEL.below(head) && CEL.below({ x, y: 1, z }) || CEL.inWell(x, z); if (low) y = CEL.FL;
    if (main && !low) for (const f of [F1, F2, F3]) if (head.y - 1.2 > f && houseFloor(head.x, head.z)) y = f;
    const up = y - (d.base ?? 0); for (const p of d.all) { p.pos.y += up; p.prev.y += up; } d.base = y;
  },
  wallsBetween: (a, b) => wallsBetween({ x: a.x, y: Math.max(a.y, b.y), z: a.z }, b),   // (the house has floors at its own heights)
  frame(t, dt) { frame(t, dt); },
};
export default def;

let FX = null;   // this visit's moving parts (made in build, run in frame)
const GUARDS = new Security(); GUARDS.staff = () => HOUSE.all;
const HOUSE = new Household({ walls: (a, b) => wallsBetween(a, b), inside: p => insideAt(p) });
let DOORS = null;   // the game's doors (which ones stand open)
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
      CEL.cut([-H - 1, zLo, H + 1, zHi], CEL.HOLES, (a, b, c, d) => { k.solid(a, 0, b, c, top, d, { shadow: false }).ground = true; });
    }
    for (const r of [MAIN, KITCH, TERR]) CEL.cut(r, CEL.HOLES, (a, b, c, d) => { k.solid(a, 0, b, c, F0, d, { shadow: false }).ground = true; });
    CEL.clearCellar(); CEL.digSolids(k);
  }
  const edge = (x, z) => Math.max(0, Math.abs(x) - H, Math.abs(z) - H);
  const hill = (x, z) => { const e = edge(x, z), nn = fbm(((x * 0.013) % 1 + 1) % 1, ((z * 0.013) % 1 + 1) % 1, 3, 3); return hz(clamp(z, -60, 60)) + e * (0.35 + nn * 0.4) + (e > 0 ? nn * 4 * Math.min(1, e / 20) : 0); };
  heightfield(k, 'm_turf', -H, -H, H, H, 1, (x, z) => hz(z) + (houseFloor(x, z) ? -0.05 : 0), (x, z) => { const nn = fbm(((x * 0.05) % 1 + 1) % 1, ((z * 0.05) % 1 + 1) % 1, 3, 3), q = 1.15 + nn * 1.1; return [q * 0.96, q * 1.06, q * 0.9]; }, (x, z) => inR([-18, -26, 18, -8], x, z) || inR([-26, -26, -18, -14], x, z) || inR([-16, -28, -10, -26], x, z));   // (none under the house: the cellar's there; nor over the cellar steps)
  for (const [x0, z0, x1, z1] of [[-130, -130, 130, -H], [-130, H, 130, 130], [-130, -H, -H, H], [H, -H, 130, H]]) heightfield(k, 'm_turf', x0, z0, x1, z1, 6, hill, () => 0.7);
  // the drive, its ruts and its puddles; the forecourt's gravel round a fountain
  strip(k, 'm_mud', DRIVE, 4.2, 1, 0.03, 0.6, 0.15);
  for (const off of [-0.75, 0.75]) strip(k, 'm_mud', DRIVE.map(([x, z], i, a) => { const b = a[Math.min(a.length - 1, i + 1)], c = a[Math.max(0, i - 1)], dx = b[0] - c[0], dz = b[1] - c[1], l = Math.hypot(dx, dz) || 1; return [x - dz / l * off, z + dx / l * off]; }), 0.42, [0.62, 0.58, 0.55], 0.04, 0.6, 0.3);
  for (let i = 0; i < 22; i++) { const t = R(0, DRIVE.length - 1.01), j = Math.floor(t), f = t - j, x = DRIVE[j][0] + (DRIVE[j + 1][0] - DRIVE[j][0]) * f + R(-1.3, 1.3), z = DRIVE[j][1] + (DRIVE[j + 1][1] - DRIVE[j][1]) * f + R(-1, 1); disc(k, 'm_puddle', x, z, R(0.35, 1.1), 1, 0.05, R(0.7, 1.4), R(0.7, 1.4)); }
  disc(k, 'm_grav', 0, -0.8, 8.6, 1, 0.035, 1.25, 0.82);
  // the fountain in the middle of the turning circle
  {
    const fx = 0, fz = -0.6, y = E;
    const ST = 0xd6cebc;
    k.det.lathe('stone', ST, [[2.42, 0], [2.42, 0.1], [2.3, 0.16], [2.26, 0.4], [2.36, 0.48], [2.36, 0.58], [2.3, 0.62], [2.06, 0.62], [2.04, 0.5], [2.04, 0.1]], { x: fx, y, z: fz, seg: 32 });
    k.det.cyl('plain', 0x10141a, 2.1, 0.4, { x: fx, y, z: fz, seg: 24 }); disc(k, 'm_puddle', fx, fz, 1.84, 1.3, 0.45);   // the water
    k.det.lathe('stone', ST, [[0.52, 0], [0.52, 0.5], [0.4, 0.58], [0.24, 0.66], [0.17, 0.85], [0.2, 1.1], [0.15, 1.22], [0.3, 1.3], [0.78, 1.42], [1.02, 1.56], [1.04, 1.64], [0.96, 1.64], [0.7, 1.52], [0.16, 1.5]], { x: fx, y, z: fz, seg: 24 });   // the stem and the great bowl
    k.det.lathe('stone', ST, [[0.2, 1.48], [0.12, 1.6], [0.1, 1.9], [0.16, 1.98], [0.42, 2.1], [0.5, 2.2], [0.44, 2.2], [0.1, 2.12], [0.08, 2.35], [0.17, 2.45], [0.2, 2.58], [0.1, 2.74], [0.04, 2.8], [0, 2.92]], { x: fx, y, z: fz, seg: 16 });   // the little bowl and its finial
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; k.det.sphere('stone', ST, 0.12, { x: fx + Math.cos(a) * 0.82, y: y + 1.44, z: fz + Math.sin(a) * 0.82, ws: 6, hs: 4, sy: 0.6 }); }   // gadroons under the bowl
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU; k.det.box('stone', ST, 0.5, 0.24, 0.05, { x: fx + Math.cos(a) * 2.29, y: y + 0.28, z: fz + Math.sin(a) * 2.29, ry: HP - a, b: 0.012 }); }
    k.solid(fx - 2.36, 0, fz - 1.6, fx + 2.36, y + 0.6, fz + 1.6, { shadow: false }); k.solid(fx - 1.6, 0, fz - 2.36, fx + 1.6, y + 0.6, fz + 2.36, { shadow: false }); k.solid(fx - 0.3, y + 0.6, fz - 0.3, fx + 0.3, y + 2.7, fz + 0.3, { shadow: false });   // (nothing shades its own stone)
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
    k.door({ x: -2.31, y: 0.02, z, w: 2.3, h: 2.2, base: 0, style: 'gate', tint: 0xffffff, side: 1, both: true, max: 1.52 });   // (they swing in, up the drive)
    k.door({ x: 2.31, y: 0.02, z, w: 2.3, h: 2.2, base: PI, style: 'gate', tint: 0xffffff, side: -1, both: true, max: 1.52 });
  }
  // lamp posts up the drive (some still lit, one leaning, dead)
  [[2.2, 31, true], [-9.2, 24.5, false, 0.22, 2.5], [-2.8, 16.5, true], [7.6, 9.5, false], [7.2, 3, true], [-7.2, 3, true]].forEach(([x, z, on, lean, la]) => lampPost(k, x, z, on, { lean, la }));
  // rough grass: tufts of blades on the lawn, thick by the drive, the lamps and the house
  {
    const B = k.bucket('m_turf'), inDrive = (x, z, w) => { for (let i = 0; i + 1 < DRIVE.length; i++) { const [a, b] = [DRIVE[i], DRIVE[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < w) return true; } return false; };
    const tuft = (x, z, s) => { if (inDrive(x, z, 2.2) || clearOf(x, z) || houseFloor(x, z) || inR([-16.2, -28.1, -10.4, -26], x, z) || inR([-18.4, -8, 18.4, -6.5], x, z) || Math.hypot(x / 1.25, (z + 0.8) / 0.82) < 8.5 || Math.abs(z - 36) < 0.5) return; const y = groundAt(x, z) - 0.02; for (let i = 0; i < 4; i++) { const a = k.rand(0, TAU), h = s * k.rand(0.16, 0.34), w = 0.022, lx = Math.cos(a) * h * 0.45, lz = Math.sin(a) * h * 0.45, ox = k.rand(-0.09, 0.09), oz = k.rand(-0.09, 0.09), px = -Math.sin(a) * w, pz = Math.cos(a) * w, q = k.rand(1.6, 2.7), b = B.n; B.v(x + ox - px, y, z + oz - pz, 0, 1, 0, 0.1, 0.1, [q * 0.5, q * 0.55, q * 0.4]); B.v(x + ox + px, y, z + oz + pz, 0, 1, 0, 0.13, 0.1, [q * 0.5, q * 0.55, q * 0.4]); B.v(x + ox + lx, y + h, z + oz + lz, 0, 1, 0, 0.12, 0.2, [q * 0.95, q, q * 0.7]); B.I.push(b, b + 1, b + 2, b, b + 2, b + 1); } };
    for (let i = 0; i + 1 < DRIVE.length; i++) for (let q = 0; q < 90; q++) { const t = k.rand(), e = k.rand() < 0.5 ? -1 : 1, [a, b] = [DRIVE[i], DRIVE[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), o = e * (2.2 + Math.pow(k.rand(), 1.6) * 3.4); tuft(a[0] + dx * t - dz / l * o, a[1] + dz * t + dx / l * o, 1); }
    for (let q = 0; q < 260; q++) { const a = k.rand(0, TAU), d = 1 + Math.pow(k.rand(), 2) * 0.6; tuft(Math.cos(a) * 10.9 * d, -0.8 + Math.sin(a) * 7.2 * d, 1.1); }
    for (let q = 0; q < 220; q++) tuft(k.rand(-30, 30), k.rand(-5, 32), 1.2);
  }
  // trees: old oaks and dark pines over the whole hillside, kept off the drive and the house
  {
    const nearDrive = (x, z) => { for (let i = 0; i + 1 < DRIVE.length; i++) { const [a, b] = [DRIVE[i], DRIVE[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < 4.2) return true; } return false; };
    const clear = (x, z) => nearDrive(x, z) || clearOf(x, z) || inR([-31, -34, 22, 6], x, z) || Math.hypot(x, z - 38.6) < 4 || Math.abs(z - 36) < 1.8 || Math.hypot(x, z + 0.8) < 10;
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
  ext('x', -8, -6, 6, F0, F1, 1, ROOM.foyer, [W0(-3.4, 1.1), W0(3.4, 1.1), door(0, 2.0, F0, 3.1, { style: 'grand', two: true, pediment: true, stone: true })], { curtain: 0x5a1a14 });
  ext('x', -8, 6, 18, F0, F1, 1, ROOM.ballroom, [W0(8.6), W0(12), W0(15.4)], { curtain: 0x6a5020 });
  ext('x', -26, -18, -6, F0, F1, -1, ROOM.dining, [W0(-15), W0(-9.2)], { curtain: 0x3a0e0c });
  ext('x', -26, -6, 6, F0, F1, -1, ROOM.rear, [W0(-3.6, 1.1), W0(3.6, 1.1), door(0, 1.8, F0, 3.0, { style: 'glass', two: true, casing: 0xe0d8c8, stone: true })], { curtain: 0x2a3a4a });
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
  ext('z', -26, -26, -14, F0, KIT_TOP, -1, ROOM.kitchen, [win(-18.55, 1.0, F0 + 1.0, F0 + 2.8), win(-23.5, 1.1, F0 + 1.0, F0 + 2.8), door(-20.5, 1.15, F0, 2.3, { style: 'plank', tint: 0x8a7a68, stone: true })], { curtain: false });
  // the cellar stair, boxed off along the front of the kitchen, behind a plank door
  int('x', -15.75, -23.6, -18.1, F0, KIT_TOP - 0.3, ROOM.kitchen, ROOM.kitchen, []);
  int('z', -23.5, -15.65, -14.18, F0, KIT_TOP - 0.3, ROOM.kitchen, ROOM.kitchen, [door(-14.92, 1.0, F0, 2.1, { style: 'plank', tint: 0x8a7a68 })]);
  ext('x', -26, -26, -18, F0, KIT_TOP, -1, ROOM.kitchen, [win(-22, 1.2, F0 + 1.0, F0 + 2.8)], { curtain: false });
  ext('z', -18, -26, -14, KIT_TOP, KIT_TOP + 0.4, -1, ROOM.kitchen, []);   // (the main wall's outside face above the kitchen roof line is the floors above)
  // first floor (F1 .. F2)
  ext('x', -8, -18, -6, F1, F2, 1, ROOM.master, [W1(-15.4), W1(-12), W1(-8.6)], { curtain: 0x1a2a4a });
  ext('x', -8, -6, 6, F1, F2, 1, ROOM.foyer, [-3.4, 0, 3.4].map(a => win(a, a ? 1.1 : 1.6, F1 + 0.95, F1 + 3.0)), { curtain: 0x5a1a14 });
  ext('x', -8, 6, 18, F1, F2, 1, ROOM.bed2, [W1(8.6), W1(12), W1(15.4)], { curtain: 0x4a2a4a });
  ext('x', -26, -18, -6, F1, F2, -1, ROOM.study, [W1(-15), W1(-9.2)], { curtain: 0x3a2414 });
  ext('x', -26, -6, 6, F1, F2, -1, ROOM.sitting, [W1(3.6, 1.1)], { curtain: 0x5a3a14 });
  ext('x', -26, 6, 18, F1, F2, -1, ROOM.bed3, [W1(8.6), W1(15.4)], { curtain: 0x2a3a2a });
  ext('z', -18, -16.2, -8, F1, F2, -1, ROOM.master, [W1(-10.0), W1(-15.0)], { curtain: 0x1a2a4a });
  ext('z', -18, -18.2, -16.2, F1, F2, -1, ROOM.corridor, [W1(-17.2, 1.0)], { curtain: 0x3a0e0c });
  ext('z', -18, -26, -18.2, F1, F2, -1, ROOM.study, [W1(-19.8), W1(-24.6)], { curtain: 0x3a2414 });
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
  ext('z', -18, -16.2, -8, F2, EAVE, -1, ROOM.attic2, [W2(-10.0), W2(-15.0)], { curtain: 0x3a3a2a });
  ext('z', -18, -18.2, -16.2, F2, EAVE, -1, ROOM.attic, [W2(-17.2, 0.9)], { curtain: false });
  ext('z', -18, -26, -18.2, F2, EAVE, -1, ROOM.attic, [W2(-19.8, 1.0, { lit: false }), W2(-24.6, 1.0, { lit: false })], { curtain: false });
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
  ext('x', -10, -3, 3, T0, T1, 1, ROOM.tower, [win(0, 1.1, F3 + 0.7, F3 + 2.9)], { curtain: 0x2a1a3a, floorY: F3, baseY: F3 });
  ext('x', -16, -3, 3, T0, T1, -1, ROOM.tower, [win(0, 1.1, F3 + 0.7, F3 + 2.9)], { curtain: 0x2a1a3a, floorY: F3, baseY: F3 });
  ext('z', -3, -16, -10, T0, T1, -1, ROOM.tower, [win(-13, 1.1, F3 + 0.7, F3 + 2.9)], { curtain: 0x2a1a3a, floorY: F3, baseY: F3 });
  ext('z', 3, -16, -10, T0, T1, 1, ROOM.tower, [win(-13, 1.1, F3 + 0.7, F3 + 2.9)], { curtain: 0x2a1a3a, floorY: F3, baseY: F3 });

  // floors and ceilings: slabs (solid), what you walk on, what you look up at
  const floor = (r, y, mat, tint = 1, skip = []) => k.floor(r[0], r[1], r[2], r[3], mat, { y, tint, step: 0.7, skip });
  const cut = (r, skip, f) => { const X = [...new Set([r[0], r[2], ...skip.flatMap(s => [s[0], s[2]])])].filter(v => v >= r[0] && v <= r[2]).sort((a, b) => a - b), Z = [...new Set([r[1], r[3], ...skip.flatMap(s => [s[1], s[3]])])].filter(v => v >= r[1] && v <= r[3]).sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < Z.length; j++) if (!skip.some(s => inR(s, (X[i] + X[i + 1]) / 2, (Z[j] + Z[j + 1]) / 2))) f(X[i], Z[j], X[i + 1], Z[j + 1]); };
  const ceil = (r, y, tint = 1, skip = []) => cut(r, skip, (a, b, c, d) => k.ceiling(a, b, c, d, 'm_plaster', { y, tint, step: 0.9 }));
  // the edges of a hole through a floor (its top at y): a board round the inside of the well
  const well = (r, y, tint, sides = 'xXzZ') => { const q = { step: 1, tint }, h = 0.302; if (sides.includes('x')) k.rect('m_plaster', [r[0], y - h, r[1]], [0, 0, r[3] - r[1]], [0, h, 0], [1, 0, 0], (x, yy, z) => [z, yy], q); if (sides.includes('X')) k.rect('m_plaster', [r[2], y - h, r[1]], [0, 0, r[3] - r[1]], [0, h, 0], [-1, 0, 0], (x, yy, z) => [z, yy], q); if (sides.includes('z')) k.rect('m_plaster', [r[0], y - h, r[1]], [r[2] - r[0], 0, 0], [0, h, 0], [0, 0, 1], (x, yy) => [x, yy], q); if (sides.includes('Z')) k.rect('m_plaster', [r[0], y - h, r[3]], [r[2] - r[0], 0, 0], [0, h, 0], [0, 0, -1], (x, yy) => [x, yy], q); };
  const slab = (r, y, skip = []) => { const xs = [r[0], r[2]], zs = [r[1], r[3]]; for (const s of skip) { xs.push(s[0], s[2]); zs.push(s[1], s[3]); } const X = [...new Set(xs)].sort((a, b) => a - b), Z = [...new Set(zs)].sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < Z.length; j++) { const cx = (X[i] + X[i + 1]) / 2, cz = (Z[j] + Z[j + 1]) / 2; if (cx < r[0] || cx > r[2] || cz < r[1] || cz > r[3] || skip.some(s => inR(s, cx, cz))) continue; k.solid(X[i], y - 0.3, Z[j], X[i + 1], y, Z[j + 1]); } };
  const FOYER_VOID = [-6, -16, 6, -8], STAIR2 = [-4.7, -25.85, 1.5, -23.7], STAIR3 = [-5.1, -16.05, 1.0, -14.0];
  // F0
  floor([-6, -20, 6, -8], F0, 'm_marble'); floor([-18, -17, -6, -8], F0, 'm_parquet'); floor([-18, -26, -6, -17], F0, 'm_parquet', [0.85, 0.75, 0.7]); floor([6, -26, 18, -8], F0, 'm_parquet', [1.05, 1.0, 0.95]); floor([-6, -26, 6, -20], F0, 'm_marble'); floor(KITCH, F0, 'm_flag', [1.6, 1.5, 1.4], [[CEL.STAIR[0], CEL.STAIR[1], -18, -14]]);
  ceil([-18, -26, -6, -8], F1 - 0.3); ceil([6, -26, 18, -8], F1 - 0.3, [1.05, 1.02, 0.96]); ceil([-6, -26, 6, -16], F1 - 0.3);
  k.ceiling(KITCH[0], KITCH[1], KITCH[2], KITCH[3], 'm_plaster', { y: KIT_TOP - 0.3, tint: 0.85, step: 0.9 }); k.solid(KITCH[0], KIT_TOP - 0.3, KITCH[1], KITCH[2], KIT_TOP, KITCH[3]);
  // F1
  slab(MAIN, F1, [FOYER_VOID]);
  floor([-18, -26, -6, -8], F1, 'm_parquet'); floor([6, -26, 18, -8], F1, 'm_parquet', [0.95, 0.9, 0.85]); floor([-6, -20, 6, -16], F1, 'm_marble'); floor([-6, -26, 6, -20], F1, 'm_parquet', [0.9, 0.82, 0.75]);   // (the floor runs on under the back stair)
  ceil(MAIN, F2 - 0.3, 1, [STAIR2]); well(STAIR2, F2, 0.85);
  // F2
  slab(MAIN, F2, [STAIR2]);
  floor(MAIN, F2, 'm_stair', [1.5, 1.4, 1.3], [STAIR2]);
  const TIN = [TOWER[0] + 0.18, TOWER[1] + 0.18, TOWER[2] - 0.18, TOWER[3] - 0.18]; ceil(MAIN, EAVE - 0.3, 0.9, [TIN]); slab(MAIN, EAVE, [TOWER]); ceil(TIN, F3 - 0.3, 0.9, [STAIR3]);
  // the tower
  slab(TOWER, F3, [STAIR3]); floor(TOWER, F3, 'm_parquet', [0.8, 0.72, 0.7], [STAIR3]); ceil(TOWER, T1 - 0.3, [0.5, 0.45, 0.6]); well([-2.82, STAIR3[1], STAIR3[2], STAIR3[3]], F3, [0.5, 0.36, 0.24], 'XZ'); k.solid(-3, T1 - 0.3, -16, 3, T1, -10);
  // runner rugs in the corridors
  for (const [x0, x1, y] of [[-18, -6, F1], [6, 18, F1], [-18, 18, F2]]) k.rect('m_runner', [x0 + 0.4, y + 0.01, -17.6], [x1 - x0 - 0.8, 0, 0], [0, 0, 0.8], [0, 1, 0], (x, yy, z) => [(z + 17.6) / 0.8 * 0.7, x], { step: 0.8 });

  // ------------------------------------------------ stairs
  const steps = (x0, x1, z0, dz, n, y, along = 'z', o = {}) => {
    for (let i = 0; i < n; i++) {
      const top = y + (i + 1) * 0.2, a = along === 'z' ? [x0, z0 + dz * i, x1, z0 + dz * (i + 1)] : [z0 + dz * i, x0, z0 + dz * (i + 1), x1];
      const bx0 = Math.min(a[0], a[2]), bx1 = Math.max(a[0], a[2]), bz0 = Math.min(a[1], a[3]), bz1 = Math.max(a[1], a[3]);
      k.box(bx0, y, bz0, bx1, top, bz1, 'm_stair', { step: 0.5, tint: 0.9, faces: along === 'z' ? (dz < 0 ? 'YZ' : 'Yz') : dz > 0 ? 'Yx' : 'YX' });   // (the tread and the riser)
      if (i === n - 1) { const sg = Math.sign(dz); k.rect('m_oak', along === 'z' ? [bx0, y, sg < 0 ? bz0 : bz1] : [sg < 0 ? bx0 : bx1, y, bz0], along === 'z' ? [bx1 - bx0, 0, 0] : [0, 0, bz1 - bz0], [0, top - y, 0], along === 'z' ? [0, 0, sg] : [sg, 0, 0], along === 'z' ? (px, py) => [px, py] : (px, py, pz) => [pz, py], { step: 0.8, tint: 1.1 }); }   // the tall end under the top step
      for (const e of [-1, 1]) {   // the sides: oak panelling, a moulded edge under each tread
        const c = along === 'z' ? (e > 0 ? bx1 : bx0) : (e > 0 ? bz1 : bz0), nn = along === 'z' ? [e, 0, 0] : [0, 0, e];
        k.rect('m_oak', along === 'z' ? [c, y, bz0] : [bx0, y, c], along === 'z' ? [0, 0, bz1 - bz0] : [bx1 - bx0, 0, 0], [0, top - y, 0], nn, along === 'z' ? (px, py, pz) => [pz, py] : (px, py) => [px, py], { step: 0.8, tint: 1.1 });
        k.det.box('wood2', MAHOG, along === 'z' ? 0.03 : bx1 - bx0, 0.035, along === 'z' ? bz1 - bz0 : 0.03, { x: along === 'z' ? c + e * 0.012 : (bx0 + bx1) / 2, y: top - 0.019, z: along === 'z' ? (bz0 + bz1) / 2 : c + e * 0.012, b: 0 });
      }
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
    const a = Math.max(x0, -5.9), b = Math.min(x1, 5.9);
    for (let x = a + 0.1; x < b - 0.05; x += 0.16) k.det.lathe('wood2', 0xe8e2d4, BAL, { x, y: F1, z: -16.05, seg: 5 });
    k.det.box('wood2', MAHOG, b - a, 0.07, 0.1, { x: (a + b) / 2, y: F1 + 0.94, z: -16.05, b: 0.01 });
    k.det.box('wood2', MAHOG, b - a, 0.34, 0.05, { x: (a + b) / 2, y: F1 - 0.172, z: -15.978, b: 0 });   // the gallery's fascia (between the stairs)
    k.solid(x0, F1, -16.12, x1, F1 + 1.0, -15.98, { shadow: false });
  }
  // a landing's balustrade: balusters between a foot rail and a handrail (as the gallery's)
  const rail = (x0, z0, x1, z1, y) => { const X = x1 - x0 > z1 - z0, L = X ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, b = (w, yy, h, d) => k.det.box('wood2', MAHOG, X ? w : d, h, X ? d : w, { x: cx, y: y + yy, z: cz, b: 0.006 }); b(L, 0.95, 0.07, 0.1); b(L, 0.03, 0.06, 0.08); for (let s = 0.08; s < L; s += 0.15) k.det.lathe('wood2', 0xd8d0c0, BAL, { x: X ? x0 + s : cx, y, z: X ? cz : z0 + s, seg: 5 }); };
  // the back stair (F1 -> F2) along the sitting room's back wall, and the attic stair to the tower
  steps(-25.75, -24.3, -4.5, 0.3, 20, F1, 'x');
  for (let i = 0; i < 20; i++) k.det.lathe('wood2', 0xd8d0c0, [[0, 0], [0.02, 0], [0.025, 0.4], [0, 0.85]], { x: -4.5 + i * 0.3 + 0.15, y: F1 + (i + 1) * 0.2, z: -24.3, seg: 6 });
  k.det.tube('wood2', MAHOG, [[-4.6, F1 + 1.1, -24.3], [1.5, F1 + 4.85, -24.3]], 0.03, { seg: 6, n: 2 });
  for (const [x0, z0, x1, z1] of [[-4.7, -23.75, 1.5, -23.65], [1.45, -23.7, 1.55, -22.9]]) { k.solid(x0, F2, z0, x1, F2 + 1.0, z1, { shadow: false }); rail(x0, z0, x1, z1, F2); }
  steps(-15.9, -14.6, -5.0, 0.3, 20, F2, 'x');
  k.det.tube('wood2', MAHOG, [[-5.1, F2 + 1.1, -14.6], [1.0, F2 + 4.85, -14.6]], 0.03, { seg: 6, n: 2 });
  for (let i = 0; i < 20; i++) k.det.lathe('wood2', 0xd8d0c0, [[0, 0], [0.02, 0], [0.025, 0.4], [0, 0.85]], { x: -5 + i * 0.3 + 0.15, y: F2 + (i + 1) * 0.2, z: -14.6, seg: 6 });
  k.solid(-3, F3, -14.05, 1.0, F3 + 1.0, -13.95, { shadow: false }); rail(-2.82, -14.05, 1.0, -13.95, F3);

  // ------------------------------------------------ outside the house: plinth, string courses, cornice, portico, roofs, chimneys, terrace
  {
    facade(k, FC);   // (manor_facade.js: the cornice, string courses, quoins, portico mouldings, chimney caps, pipes)
    // the plinth: the house stands on a stone base above the ground
    const pl = (x0, z0, x1, z1, faces) => k.box(x0, E - 0.3, z0, x1, F0 + 0.1, z1, 'm_ashlar', { faces, collide: false, shadow: false, tint: 0.7, step: 1 });
    pl(-18.3, -8, -1.1, -7.79, 'XZ'); pl(1.1, -8, 18.3, -7.79, 'xZ');              // the front, either side of the door
    pl(-26.3, -26.21, -1.0, -26, 'Xz'); pl(1.0, -26.21, 18.3, -26, 'xz');          // the back
    pl(18, -26.2, 18.3, -7.8, 'X'); pl(-18.3, -13.8, -18, -7.8, 'x');                // the sides
    pl(-26.3, -26.2, -26, -21.17, 'xZ'); pl(-26.3, -19.83, -26, -13.8, 'xz'); pl(-26.3, -14, -18.3, -13.79, 'Z');   // the kitchen wing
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
    k.det.ext('stone', 0xc8c0b0, [[-5.4, 0], [5.4, 0], [0, 1.5]], 0.5, { x: 0, y: F0 + 5.1, z: -4.95 });   // the gable (the roof behind it is flat: the hall's windows look out over it)
    k.det.ext('stone', 0x9a9284, [[-4.6, 0.15], [4.6, 0.15], [0, 1.2]], 0.1, { x: 0, y: F0 + 5.1, z: -4.6 });
    // carved in the gable: the house's raven on a shield, between sprays of laurel; two lamps on the ledge light it
    { const z = -4.5, y = F0 + 5.66, cs = 0xd8d0be;
      k.det.ext('stone', cs, [[-0.34, 0.36], [0.34, 0.36], [0.34, 0.02], [0.24, -0.2], [0, -0.4], [-0.24, -0.2], [-0.34, 0.02]], 0.09, { x: 0, y, z });
      k.det.ext('stone', 0x6a645a, [[-0.22, 0.02], [-0.1, 0.1], [-0.06, 0.2], [0.02, 0.26], [0.1, 0.24], [0.2, 0.19], [0.11, 0.17], [0.1, 0.06], [0.06, -0.06], [0.02, -0.1], [0.03, -0.2], [-0.02, -0.2], [-0.03, -0.09], [-0.12, -0.04], [-0.26, -0.1]], 0.04, { x: 0, y, z: z + 0.06 });
      for (const e of [-1, 1]) for (let i = 0; i < 9; i++) for (const q of [-1, 1]) { const t = i / 8, a = 0.5 - t * 0.55 + q * 0.55; k.det.sphere('stone', cs, 0.13 - t * 0.04, { x: e * (0.5 + t * 1.9), y: y - 0.24 + Math.sin(t * 2.4) * 0.16 + q * 0.05, z: z + 0.02, rz: e * a, sy: 0.36, sz: 0.4, ws: 6, hs: 4 }); }
    }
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
    for (const [x, z, w, d] of [[-18.4, -26.4, 36.8, 0.6], [-18.4, -8.2, 36.8, 0.6], [-18.4, -25.8, 0.6, 17.6], [17.8, -25.8, 0.6, 17.6]]) k.rect('m_plaster', [x, EAVE - 0.02, z], [w, 0, 0], [0, 0, d], [0, -1, 0], (x, y, z) => [x, z], { step: 2, tint: 0.4 });   // under the eaves only: right across the house it closed the tower stairs from below
    for (const [x0, x1] of [[-9, 9]]) k.det.box('stone', 0x3a3a40, x1 - x0, 0.12, 0.18, { x: 0, y: EAVE + RISE + 0.04, z: -17, b: 0.02 });
    // the kitchen's roof: a ridge along z
    const KY = KIT_TOP + 0.1, KR = 1.6;
    roofQ([[-26.4, KY, -13.6], [-22, KY + KR, -13.6], [-22, KY + KR, -26.4], [-26.4, KY, -26.4]], [-0.6, 0.8, 0]);
    roofQ([[-22, KY + KR, -13.6], [-18, KY, -13.6], [-18, KY, -26.4], [-22, KY + KR, -26.4]], [0.6, 0.8, 0]);
    k.det.ext('stone', 0xa8a090, [[-26.4, 0], [-18.1, 0], [-22, KR]], 0.2, { x: 0, y: KY, z: -13.7 }); k.det.ext('stone', 0xa8a090, [[-26.4, 0], [-18.1, 0], [-22, KR]], 0.2, { x: 0, y: KY, z: -26.3 });
    // the tower's spire
    const TT = T1;
    k.det.box('stone', 0xc0b8a8, 6.7, 0.3, 6.7, { x: 0, y: TT + 0.15, z: -13, b: 0.01 });
    for (const [a, b, n] of [[[-3.35, -9.65], [3.35, -9.65], [0, 0.9, 0.43]], [[3.35, -16.35], [-3.35, -16.35], [0, 0.9, -0.43]], [[-3.35, -16.35], [-3.35, -9.65], [-0.43, 0.9, 0]], [[3.35, -9.65], [3.35, -16.35], [0.43, 0.9, 0]]]) roofQ([[a[0], TT + 0.3, a[1]], [b[0], TT + 0.3, b[1]], [0, TT + 4.6, -13], [0, TT + 4.6, -13]], n);
    k.det.lathe('iron', 0x1a1a1a, [[0, 0], [0.08, 0], [0.04, 0.4], [0.12, 0.5], [0.04, 0.6], [0.015, 1.6], [0, 1.7]], { x: 0, y: TT + 4.5, z: -13, seg: 8 });
    k.det.box('iron', 0x1a1a1a, 0.5, 0.03, 0.03, { x: 0, y: TT + 5.7, z: -13, b: 0 }); k.det.box('iron', 0x1a1a1a, 0.03, 0.03, 0.5, { x: 0, y: TT + 5.7, z: -13, b: 0 });
    // chimneys (with pots), over the fireplaces
    for (const [x, z] of CHIMNEYS) { const yb = EAVE - 0.1, yt = EAVE + RISE + 1.6; k.box(x - 0.55, yb, z - 0.4, x + 0.55, yt, z + 0.4, 'm_ashlar', { collide: false, step: 1, tint: 0.8 }); k.det.box('stone', 0xb0a898, 1.3, 0.15, 1.0, { x, y: yt + 0.07, z, b: 0.01 }); for (const e of [-1, 1]) k.det.lathe('plain', 0x8a4a30, [[0, 0], [0.13, 0], [0.11, 0.35], [0.14, 0.42], [0.1, 0.45], [0, 0.45]], { x: x + e * 0.28, y: yt + 0.14, z, seg: 8 }); }
    // the terrace at the back, with its balustrade and stone urns
    k.box(TERR[0], E - 0.3, TERR[1], TERR[2], F0, TERR[3], 'm_ashlar', { faces: 'xXzZ', step: 1, tint: 0.8, collide: false });
    k.rect('m_flag', [TERR[0], F0 + 0.005, TERR[1]], [TERR[2] - TERR[0], 0, 0], [0, 0, TERR[3] - TERR[1]], [0, 1, 0], (x, y, z) => [x, -z], { step: 0.8, tint: 0.85 });
    for (const [x0, z0, x1, z1] of [[-10.4, -31, -1.2, -30.85], [1.2, -31, 10.4, -30.85], [-10.4, -30.85, -10.25, -26.2], [10.25, -30.85, 10.4, -26.2]]) {
      const X = x1 - x0 > z1 - z0, L = X ? x1 - x0 : z1 - z0;
      for (let s = 0.12; s < L; s += 0.22) k.det.lathe('stone', 0xb8b0a0, [[0.05, 0], [0.07, 0.15], [0.035, 0.35], [0.06, 0.55], [0.04, 0.72]], { x: X ? x0 + s : (x0 + x1) / 2, y: F0, z: X ? (z0 + z1) / 2 : z0 + s, seg: 6 });
      k.det.box('stone', 0xc0b8a8, X ? L : 0.26, 0.1, X ? 0.26 : L, { x: (x0 + x1) / 2, y: F0 + 0.77, z: (z0 + z1) / 2, b: 0.01 });
      k.solid(x0, F0, z0, x1, F0 + 0.85, z1, { shadow: false });
    }
    for (const x of [-10.35, 10.35, -1.3, 1.3]) k.det.lathe('stone', 0xb8b0a0, [[0, 0], [0.2, 0], [0.12, 0.1], [0.14, 0.2], [0.3, 0.45], [0.32, 0.6], [0.2, 0.68], [0, 0.68]], { x, y: F0 + 0.82, z: -30.9, seg: 12 });
    for (const e of [-1, 1]) { const x = e * 1.6, z = -26.36, y = F0 + 2.4; k.det.box('iron', 0x141414, 0.05, 0.3, 0.2, { x, y: y + 0.15, z: z + 0.08, b: 0 }); k.det.box('plain', 0xffd8a0, 0.2, 0.32, 0.2, { x, y, z: z - 0.06, glow: 2.3 }); k.det.lathe('iron', 0x141414, [[0, 0], [0.16, 0], [0.06, 0.12], [0, 0.16]], { x, y: y + 0.16, z: z - 0.06, seg: 4, rot: PI / 4 }); k.lamp(x, y, z - 0.5, 0xffb468, 2.2, 8); k.halo(x, y, z - 0.07, 0xffc880, 0.6); }   // lanterns by the terrace doors
    for (let i = 0; i < 2; i++) { const z0 = -31 - i * 0.35; k.box(-1.2, E - 0.3, z0 - 0.35, 1.2, F0 - 0.15 * (i + 1), z0, 'm_ashlar', { step: 1, tint: 0.8 }); k.boxes[k.boxes.length - 1].ground = true; }
    // the kitchen door's steps
    for (let i = 0; i < 2; i++) { const x0 = -26.2 - i * 0.35; k.box(x0 - 0.35, E - 0.3, -21.2, x0, F0 - 0.15 * (i + 1), -19.8, 'm_ashlar', { step: 1, tint: 0.8 }); k.boxes[k.boxes.length - 1].ground = true; }
    k.door && null;
    const lx = -26.45, ly = F0 + 2.5; k.det.box('plain', 0xffd8a0, 0.16, 0.26, 0.16, { x: lx, y: ly, z: -19.6, glow: 2 }); k.lamp(lx - 0.3, ly, -19.6, 0xffb468, 1.4, 6); k.halo(lx, ly, -19.6, 0xffc880, 0.5);
    // hedges along the front of the house
    const HP2 = [[-0.5, -0.05], [-0.54, 0.35], [-0.5, 0.8], [-0.4, 0.98], [-0.16, 1.06], [0.16, 1.06], [0.4, 0.98], [0.5, 0.8], [0.54, 0.35], [0.5, -0.05]];   // clipped yew: upright sides, a rounded top
    for (const [x0, x1] of [[-17.5, -6], [6, 17.5]]) {
      const B = k.bucket('m_hedge'), b = B.n, n = Math.round((x1 - x0) / 0.3), M = HP2.length, hn = noise2(231);
      for (let i = 0; i <= n; i++) for (let j = 0; j < M; j++) {
        const x = x0 + (x1 - x0) * i / n, [a, yy] = HP2[j], end = i === 0 || i === n ? 0.86 : 1, q = (1 + (hn(i * 0.9, j * 1.3, 64) - 0.5) * 0.2) * end, p0 = HP2[Math.max(0, j - 1)], p1 = HP2[Math.min(M - 1, j + 1)], l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        B.v(x + (hn(j * 2.1, i * 0.7, 64) - 0.5) * 0.08, E + Math.max(-0.05, yy * (0.94 + q * 0.06)), -7.16 + a * q, 0, (p1[0] - p0[0]) / l, -(p1[1] - p0[1]) / l, x / 1.1, (j * 0.28) / 1.1, 0.9 + hn(i * 1.7, j * 0.9, 64) * 0.5);
      }
      for (let i = 0; i < n; i++) for (let j = 0; j + 1 < M; j++) { const p = b + i * M + j, q = p + M; B.I.push(p, p + 1, q, q, p + 1, q + 1); }
      for (const [i, e] of [[0, -1], [n, 1]]) { const c = B.n, x = i ? x1 : x0; B.v(x + e * 0.05, E + 0.5, -7.16, e, 0, 0, 0, 0.5, 1); for (let j = 0; j < M; j++) { const [a, yy] = HP2[j]; B.v(x, E + yy, -7.16 + a * 0.86, e, 0, 0, a / 1.1, yy / 1.1, 1); } for (let j = 0; j + 1 < M; j++) { if (e > 0) B.I.push(c, c + 2 + j, c + 1 + j); else B.I.push(c, c + 1 + j, c + 2 + j); } }
    }
    k.solid(-17.6, E, -7.6, -5.9, E + 1.0, -6.7, { shadow: false }); k.solid(5.9, E, -7.6, 17.6, E + 1.0, -6.7, { shadow: false });
  }

  // ------------------------------------------------ the rooms
  // the HALL: marble, the double stair, the great chandelier, the clock, portraits
  chandelier(k, 0, F2 - 0.3, -12.5, { drop: 3.2, r: 1.05, n: 10, s: 1.4, tiers: [[1.05, 0], [0.7, 0.4], [0.4, 0.75]], power: 9, radius: 14 });
  for (const [x, z, nx] of [[-5.88, -10.5, 1], [-5.88, -15.5, 1], [5.88, -10.5, -1], [5.88, -15.5, -1]]) sconce(k, x, F0 + 2.4, z, nx, 0, { power: 1.0 });
  grandfatherClock(k, CLOCK.x, F0, -19.65, 0);
  painting(k, 1, -5.88, F0 + 2.4, -18.6 + 1.9, 1, 0, 1.0, 1.3);
  painting(k, 5, 5.88, F0 + 2.4, -16.5, -1, 0, 1.0, 1.3);
  painting(k, 9, -4.3, F1 + 2.1, -19.88, 0, 1, 1.8, 1.3); painting(k, 13, 4.3, F1 + 2.1, -19.88, 0, 1, 1.8, 1.3);   // (either side of the doors)
  painting(k, 0, -5.88, F1 + 2.0, -11.5, 1, 0, 2.0, 1.4); painting(k, 12, 5.88, F1 + 2.0, -11.5, -1, 0, 2.0, 1.4);
  rug(k, 1, 0, F0, -17.5, 3.4, 2.2); rug(k, 0, 0, F1, -18.1, 3.2, 2.0, 0);
  plant(k, -5.1, F0, -8.98); plant(k, 5.1, F0, -8.98);
  cabinet(k, 3.6, F0, -19.65, 0, 1.1, 0.95, 0.42, MAHOG); candelabra(k, 3.6, F0 + 0.99, -19.65, 3, false);
  sconce(k, -2.6, F1 + 1.9, -19.88, 0, 1, { power: 0.9 }); sconce(k, 2.6, F1 + 1.9, -19.88, 0, 1, { power: 0.9 });
  sconce(k, -1.6, F0 + 2.5, -19.88, 0, 1, { power: 1.1 }); sconce(k, 1.6, F0 + 2.5, -19.88, 0, 1, { power: 1.1 });   // under the gallery

  // the LIBRARY: green damask, shelves to the ceiling, a fire, deep leather chairs, a globe, a ladder
  bookcase(k, -12, F0, -16.88, 0, 1, 11.4, 3.5);
  bookcase(k, -6.12, F0, -9.3, -1, 0, 2.0, 3.3); bookcase(k, -6.12, F0, -15.35, -1, 0, 2.06, 3.3);
  const libFire = fireplace(k, -17.82, F0, -12.6, 1, 0, { marble: 0x5a5a58 });
  painting(k, 4, -17.82, F0 + 2.6, -12.6, 1, 0, 1.4, 0.95);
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
  diningChair(k, DT.x - 3.6, F0, DT.z, HP); diningChair(k, DT.x + 3.6, F0, DT.z, -HP);
  for (const x of [-2, 0, 2]) candelabra(k, DT.x + x, F0 + 0.78, DT.z, 5, x === 0);
  for (let i = 0; i < 6; i++) for (const e of [-1, 1]) { const x = DT.x - 2.75 + i * 1.1, z = DT.z + e * 0.42; k.place('plate', x, F0 + 0.78, z, 0); }
  for (const x of [-3, -1, 1, 3]) k.place('bottle', DT.x + x * 0.8, F0 + 0.78, DT.z + 0.12, 0);
  rug(k, 3, DT.x, F0, DT.z, 7.4, 3.6);
  chandelier(k, DT.x, F1 - 0.3, DT.z, { drop: 1.3, r: 0.8, n: 8, power: 5, radius: 10 });
  const dinFire = fireplace(k, -6.12, F0, -23.0, -1, 0, { marble: 0xd8d0c4 });
  cabinet(k, -12, F0, -17.4, PI, 2.4, 0.95, 0.5, MAHOG); candelabra(k, -13, F0 + 0.99, -17.4, 3, false); candelabra(k, -11, F0 + 0.99, -17.4, 3, false);
  painting(k, 2, -12, F0 + 2.5, -17.12, 0, -1, 1.4, 1.0); painting(k, 5, -6.12, F0 + 2.7, -23.0, -1, 0, 1.0, 1.3); painting(k, 13, -6.12, F0 + 2.4, -18.6 + -1.5, -1, 0, 0.8, 1.0);

  // the BALLROOM: ivory and gold, parquet, two chandeliers, the piano, the gramophone, chairs round the walls
  chandelier(k, 12, F1 - 0.3, -12.5, { drop: 1.5, r: 1.0, n: 10, s: 1.2, tiers: [[1.0, 0], [0.6, 0.35]], power: 4.4, radius: 12 });
  chandelier(k, 12, F1 - 0.3, -21.5, { drop: 1.5, r: 1.0, n: 10, s: 1.2, tiers: [[1.0, 0], [0.6, 0.35]], power: 4.4, radius: 12 });
  const balFire = fireplace(k, 12, F0, -25.82, 0, 1, { marble: 0xf0ece4, w: 2.1 });
  painting(k, 8, 12, F0 + 2.8, -25.82, 0, 1, 1.6, 1.1);
  PIANO?.dispose(); PIANO = makeGrandPiano({ k, sfx, x: 9.0, y: F0, z: -11.0, ry: PI * 0.82, room: [6.1, -25.9, 17.9, -8.1] });
  wingChair(k, LORD_CHAIR.x, F0, LORD_CHAIR.z, LORD_CHAIR.yaw, 0x5a1c16);   // his lordship's, by the fire
  table(k, 13.75, F0, -24.75, 0.45, 0.45, 0.55, 0, WALNUT); k.place('book', 13.75, F0 + 0.55, -24.75, 0.6);
  gramophone(k, GRAM.x, F0, GRAM.z + 0.1, PI * 1.25);
  for (const z of [-12.5, -15.5, -18.5, -21.5]) { k.det.box('chrome', 0x8a8878, 0.04, 2.4, 0.9, { x: 17.755, y: F0 + 1.8, z, b: 0.004 }); k.det.box('chrome', GOLD, 0.08, 2.6, 1.05, { x: 17.785, y: F0 + 1.8, z, b: 0.01 }); }   // pier glasses between the windows
  for (const z of [-11.5, -17.8, -20.8]) for (const dz of [-0.5, 0.5]) diningChair(k, 6.48, F0, z + dz, HP, 0xc8a860);   // (backs to the wall)
  for (const x of [8.0, 9.6, 14.4, 16.0]) diningChair(k, x, F0, -8.6, PI, 0xc8a860);
  for (const [x, z, nx, nz] of [[6.12, -10.5, 1, 0], [6.12, -16.5, 1, 0], [6.12, -20.5, 1, 0], [17.82, -9.6, -1, 0], [17.82, -24.6, -1, 0]]) sconce(k, x, F0 + 2.5, z, nx, nz, { power: 1.0 });
  painting(k, 3, 6.12, F0 + 2.4, -24.82, 1, 0, 1.2, 0.95);

  // the GARDEN ROOM at the back: a settee, palms, the French doors out to the terrace
  chesterfield(k, 0, F0, -22.0, PI, 2, 0x2a3a4a); wingChair(k, -3.2, F0, -23.7, HP * 0.6, 0x2a3a4a); wingChair(k, 3.2, F0, -23.7, -HP * 0.6, 0x2a3a4a);
  table(k, 0, F0, -23.6, 1.0, 0.6, 0.45, 0, WALNUT); plant(k, -4.95, F0, -24.9, 1.2); plant(k, 4.95, F0, -24.9, 1.2);
  rug(k, 1, 0, F0, -23.2, 4.0, 3.0);
  chandelier(k, 0, F1 - 0.3, -23, { drop: 1.0, r: 0.5, n: 6, power: 3.2, radius: 8 });
  painting(k, 7, -5.88, F0 + 2.4, -23, 1, 0, 1.2, 0.9); painting(k, 11, 5.88, F0 + 2.4, -21.2, -1, 0, 1.0, 0.8);

  // the KITCHEN: a black range, the scrubbed table, copper pans, a stone sink
  {
    const y = F0;
    k.det.box('iron', 0x161616, 2.0, 0.9, 0.75, { x: -25.45, y: y + 0.45, z: -15.5, ry: HP, b: 0.02 }); k.det.box('iron', 0x2a2a2a, 2.1, 0.04, 0.8, { x: -25.45, y: y + 0.92, z: -15.5, ry: HP, b: 0.01 });
    // the chimney breast over it: a stone shelf, the sloping hood up to the ceiling, white tiles behind
    k.det.box('stone', 0xb0a898, 0.62, 0.08, 2.5, { x: -25.51, y: y + 1.72, z: -15.5, b: 0.015 });
    k.det.ext('stone', 0xa8a090, [[0, 0], [0.54, 0], [0.54, 0.3], [0.3, 1.1], [0.3, 1.94], [0, 1.94]], 2.3, { x: -25.82, y: y + 1.76, z: -15.5 });
    k.det.box('tile' in TM ? 'tile' : 'paint', 0xd8d6cc, 0.03, 0.76, 2.3, { x: -25.81, y: y + 1.31, z: -15.5, b: 0 });
    for (const e of [-1, 1]) k.det.box('stone', 0xa8a090, 0.2, 0.72, 0.16, { x: -25.72, y: y + 1.32, z: -15.5 + e * 1.13, b: 0.01 });
    k.det.box('plain', 0x1a0a04, 0.5, 0.35, 0.05, { x: -25.06, y: y + 0.5, z: -15.1, ry: HP, b: 0, glow: 0.4 });
    FIRES.push({ x: -25.0, y: y + 0.36, z: -15.1, w: 0.35, tx: 0, tz: 1 }); k.solid(-25.82, y, -16.55, -25.05, y + 0.95, -14.45, { shadow: false }); k.lamp(-24.6, y + 0.6, -15.1, 0xff8a3a, 1.6, 5);
    table(k, -22, y, -20.5, 2.6, 1.1, 0.82, 0, 0xb8a080, { shadow: true });
    for (const [kind, x, z] of [['pot', -22.6, -20.4], ['pan', -21.5, -20.6], ['kettle', -25.4, -16.1], ['mug', -21.9, -20.2], ['bottle', -22.2, -20.8], ['bottle', -20.9, -20.3], ['plate', -21.2, -20.7]]) k.place(kind, x, kind === 'kettle' ? y + 0.94 : y + 0.82, z, k.rand(0, TAU));
    k.det.box('stone', 0xb8b4a8, 1.4, 0.3, 0.6, { x: -22, y: y + 0.82, z: -25.55, b: 0.02 }); k.det.box('stone', 0xa8a498, 1.2, 0.68, 0.5, { x: -22, y: y + 0.34, z: -25.55, b: 0.01 }); k.solid(-22.7, y, -25.85, -21.3, y + 1.0, -25.25);
    k.det.box('wood2', 0x9a7a58, 2.5, 0.04, 0.3, { x: -19.95, y: y + 2.2, z: -16.0, b: 0.004 });
    for (let i = 0; i < 6; i++) { const x = -20.95 + i * 0.4; k.det.cyl('chrome', 0xc87a48, 0.09 + (i % 3) * 0.02, 0.12, { x, y: y + 1.7 - (i % 2) * 0.1, z: -16.05, seg: 12 }); const ph = 0.36 + (i % 2) * 0.1; k.det.box('chrome', 0xc87a48, 0.02, ph, 0.012, { x, y: y + 2.18 - ph / 2, z: -16.05 + 0.08 + (i % 3) * 0.02, b: 0 }); }
    dresser(k, -18.43, y, -24.2, -HP, 1.8); bench(k, -22, y, -19.62, 1.9); bench(k, -22, y, -21.38, 1.9);
    for (const z of [-17.1, -19.2, -21.4, -24.6]) k.det.box('wood2', 0x6a4a30, 7.64, 0.2, 0.17, { x: -22, y: KIT_TOP - 0.4, z, b: 0.012 });   // old oak beams
    for (const [x, z, c] of [[-24.6, -19.2, 0x6a8048], [-24.2, -19.2, 0x8a9058], [-23.8, -19.2, 0x7a6a8a], [-20.2, -19.2, 0x6a8048], [-19.8, -19.2, 0x9a8a50], [-23.9, -21.4, 0x7a8a50], [-20.4, -21.4, 0x8a9a5a]]) { const yy = KIT_TOP - 0.5; k.det.box('rope' in TM ? 'rope' : 'fabric', 0xb0a080, 0.008, 0.12, 0.008, { x, y: yy - 0.05, z, b: 0 }); for (let i = 0; i < 5; i++) { const a = i * 1.26; k.det.lathe('fabric', c, [[0.004, -0.42], [0.05, -0.36], [0.035, -0.2], [0.008, -0.02], [0, 0]], { x: x + Math.cos(a) * 0.028, y: yy - 0.1, z: z + Math.sin(a) * 0.028, rx: Math.sin(a) * 0.16, rz: -Math.cos(a) * 0.16, seg: 5 }); } }   // herbs drying
    for (let i = 0; i < 9; i++) k.det.sphere('plain', i % 3 ? 0xb87a3a : 0xa05a3a, 0.042, { x: -22.9 + Math.sin(i * 2.4) * 0.035, y: KIT_TOP - 0.62 - i * 0.052, z: -21.4 + Math.cos(i * 2.4) * 0.035, ws: 8, hs: 6 });   // a string of onions
    for (const [x, z, h, r] of [[-25.3, -25.35, 0.62, 0.27], [-25.35, -24.75, 0.5, 0.25]]) k.det.lathe('canvas', 0xcabb98, [[0, 0], [r * 0.9, 0], [r * 1.05, h * 0.25], [r, h * 0.6], [r * 0.6, h * 0.82], [r * 0.25, h * 0.88], [r * 0.42, h], [0, h * 0.95]], { x, y, z, seg: 12 });   // flour
    k.det.lathe('wood2', 0x8a6238, [[0, 0], [0.23, 0], [0.29, 0.4], [0.24, 0.8], [0, 0.78]], { x: -24.45, y, z: -25.45, seg: 14 }); for (const [h, r] of [[0.12, 0.256], [0.3, 0.284], [0.55, 0.279], [0.72, 0.255]]) k.det.torus('iron', 0x3a3a3a, r, 0.012, { x: -24.45, y: y + h, z: -25.45, rx: HP, rs: 4, ts: 18 });
    k.solid(-25.6, y, -25.72, -24.16, y + 0.75, -25.1, { shadow: false });
    for (const [x, z] of [[-22, -17.5], [-22, -23.5]]) { k.det.lathe('chrome', BRASS, [[0, -0.16], [0.02, -0.16], [0.18, -0.12], [0.15, -0.02], [0, 0]], { x, y: KIT_TOP - 0.7, z, seg: 10 }); k.det.box('plain', 0xffd8a0, 0.08, 0.1, 0.08, { x, y: KIT_TOP - 0.86, z, glow: 2.6 }); k.det.box('iron', 0x222222, 0.01, 0.4, 0.01, { x, y: KIT_TOP - 0.5, z, b: 0 }); k.lamp(x, KIT_TOP - 1.0, z, 0xffc880, 2.4, 7); }
  }

  const shop = buildGarage(k, { wall, door, win, strip, disc, TM, OUT });   // the garage on the east lawn
  CEL.buildCellar(k, { table, bench, candelabra, door, doorIn });   // the wine cellar under the dining room
  k.lamp(-22.6, F0 + 2.3, -14.9, 0xffc880, 1.1, 4.5);

  // FIRST FLOOR: the gallery, corridors with sconces, the master bedroom, the study, two more bedrooms, the sitting room
  for (const e of [-1, 1]) { for (const x of [9.3, 15]) sconce(k, e * x, F1 + 2.1, -16.32, 0, -1, { power: 0.8, radius: 4.5 }); painting(k, e < 0 ? 4 : 3, e * 12, F1 + 1.9, -16.32, 0, -1, 0.9, 1.15); painting(k, e < 0 ? 10 : 11, e * 16.7, F1 + 1.9, -16.32, 0, -1, 0.9, 1.15); }
  chandelier(k, 0, F2 - 0.3, -18, { drop: 0.9, r: 0.5, n: 6, power: 3, radius: 7 });
  // master bedroom
  bed(k, -12, F1, -14.9, 0, { cover: 0x1e2a5a, w: 2.0 });
  const masFire = fireplace(k, -17.82, F1, -12.6, 1, 0, { marble: 0xe0d8cc, w: 1.6 });
  cabinet(k, -6.45, F1, -10.2, -HP, 1.6, 2.2, 0.6, MAHOG); cabinet(k, -10.5, F1, -15.82, 0, 0.5, 0.7, 0.45); cabinet(k, -13.5, F1, -15.82, 0, 0.5, 0.7, 0.45);
  candelabra(k, -10.5, F1 + 0.74, -15.82, 3, true); candelabra(k, -13.5, F1 + 0.74, -15.82, 1, false);
  rug(k, 0, -12, F1, -12.5, 3.6, 4.4); wingChair(k, -16.2, F1, -10.3, PI * 0.75, 0x1e2a5a);
  painting(k, 14, -12, F1 + 3.05, -16.08, 0, 1, 1.3, 0.8);
  chandelier(k, -12, F2 - 0.3, -12, { drop: 0.8, r: 0.45, n: 6, power: 2.6, radius: 7 });
  // the study
  table(k, -12, F1, -22.6, 1.8, 0.95, 0.78, 0, MAHOG); k.det.box('vinyl', 0x2a4a2a, 1.3, 0.01, 0.6, { x: -12, y: F1 + 0.785, z: -22.6, b: 0 });
  diningChair(k, -12, F1, -23.4, 0, 0x3a2414); wingChair(k, -15.5, F1, -20, PI * 0.25, 0x5a2a18);
  bookcase(k, -12.1, F1, -25.82, 0, 1, 3.6, 3.3, { wood: MAHOG }); bookcase(k, -6.12, F1, -22.5, -1, 0, 3.6, 3.3, { wood: MAHOG });
  candelabra(k, -12.6, F1 + 0.78, -22.4, 3, true); k.place('book', -11.6, F1 + 0.78, -22.5, 0.4); k.place('book2', -11.3, F1 + 0.78, -22.8, 1.2);
  const stuFire = fireplace(k, -17.82, F1, -22.1, 1, 0, { marble: 0x4a4a48, w: 1.5 });
  rug(k, 3, -12.6, F1, -21.8, 4.0, 3.0); painting(k, 10, -15, F1 + 2.2, -18.32, 0, -1, 1.5, 1.0);
  chandelier(k, -12, F2 - 0.3, -22, { drop: 0.8, r: 0.45, n: 6, power: 2.4, radius: 7 });
  // bedroom two (front, east) and three (back, east)
  oilLamp(k, 12, F2 - 0.3, -11.6, { power: 2.8 }); trunk(k, 12, F1, -13.45, 0, 0x5a3a30); dressing(k, 6.46, F1, -13.5, HP, 0x5a2a5a);
  bed(k, 12, F1, -14.9, 0, { cover: 0x5a2a5a }); cabinet(k, 10.6, F1, -15.82, 0, 0.5, 0.7, 0.45); candelabra(k, 10.6, F1 + 0.74, -15.82, 3, true);
  rug(k, 1, 12, F1, -12.4, 3.4, 4.0); painting(k, 6, 12, F1 + 3.05, -16.08, 0, 1, 1.0, 0.8); sconce(k, 6.12, F1 + 2.0, -12, 1, 0, { power: 1.2 }); wingChair(k, 8.6, F1, -10.2, PI * 0.25, 0x4a3048);
  oilLamp(k, 12, F2 - 0.3, -22.6, { power: 2.8 }); trunk(k, 12, F1, -20.96, 0, 0x3a4438); washstand(k, 17.5, F1, -19.1, -HP); wingChair(k, 8.1, F1, -24.5, PI * 0.2, 0x3a4a30);
  bed(k, 12, F1, -19.5, PI, { cover: 0x2a4a2a, posts: false }); cabinet(k, 13.4, F1, -18.58, PI, 0.5, 0.7, 0.45); candelabra(k, 13.4, F1 + 0.74, -18.58, 3, true);
  rug(k, 2, 12, F1, -22.5, 3.2, 3.0); painting(k, 15, 12, F1 + 2.4, -25.82, 0, 1, 1.2, 0.9);
  // the sitting room, and the stair up to the attics
  chesterfield(k, 1.6, F1, -22.4, HP, 2, 0x6a4a1a); wingChair(k, -3.2, F1, -22.0, HP * 0.6, 0x6a4a1a); table(k, 3.4, F1, -22.5, 0.6, 1.0, 0.45, 0, WALNUT);
  const sitFire = fireplace(k, 5.88, F1, -22.6, -1, 0, { marble: 0xd8d0c4, w: 1.5 });
  painting(k, 4, 2, F1 + 2.4, -20.12, 0, -1, 1.2, 0.8); rug(k, 0, 0, F1, -22.4, 3.0, 2.4);
  chandelier(k, 0, F2 - 0.3, -22.2, { drop: 0.8, r: 0.45, n: 6, power: 2.6, radius: 7 });

  // ---- lived in: bedroom two's writing desk, tea by the window, a screen and a looking-glass
  armoire(k, 17.46, F1, -12.2, -HP, MAHOG); writingDesk(k, 14.7, F1, -10.9, 0.3, { fab: 0x5a2a5a }); cheval(k, 16.7, F1, -14.9, -0.8); screen(k, 16.6, F1, -9.5, -0.5, 0x7a5a78);
  sideTable(k, 9.5, F1, -9.7); teaThings(k, 9.5, F1 + 0.655, -9.7); wingChair(k, 10.5, F1, -10.3, -PI * 0.2, 0x4a3048); plant(k, 6.7, F1, -8.8, 1); books(k, AT(13.3, F1, -13.45, 0), -1.1, 0.53, 0, 4);
  painting(k, 4, 6.12, F1 + 2.0, -14.6, 1, 0, 0.8, 0.65); painting(k, 10, 17.82, F1 + 2.0, -15.25, -1, 0, 0.6, 0.75); hatBox(k, 17.4, F1, -13.4, 0.2, 0.2, 0xb89ab0); hatBox(k, 17.4, F1 + 0.21, -13.4, 0.16, 0.16, 0xd0c0a0); coatStand(k, 9.2, F1, -15.6, 0x5a3a50);
  // bedroom three: a reading corner, a low bookcase between the windows, a desk
  bookcase(k, 12, F1, -25.82, 0, 1, 2.4, 1.45, { wood: WALNUT }); candelabra(k, 11.2, F1 + 1.53, -25.6, 3, true); books(k, AT(12.8, F1, -25.62, 0), 0, 1.49, 0, 4); armoire(k, 6.44, F1, -21.4, HP); sideTable(k, 9.2, F1, -24.9); books(k, AT(9.2, F1, -24.9, 0.4), 0, 0.655, 0, 3);
  writingDesk(k, 15.4, F1, -23.2, -0.5, { wood: WALNUT, fab: 0x2a4a2a }); screen(k, 16.2, F1, -18.85, 0, 0x4a5a44); coatStand(k, 9.5, F1, -18.8, 0x2a3a30); cheval(k, 9.9, F1, -20.9, HP * 0.8); plant(k, 17.1, F1, -25.1, 0.8); chesterfield(k, 13.4, F1, -24.5, 0, 2, 0x3a4a30);
  painting(k, 3, 6.12, F1 + 2.0, -24.9, 1, 0, 0.7, 0.9); painting(k, 11, 17.82, F1 + 2.0, -22.1, -1, 0, 0.6, 0.75);
  // the attic bedrooms: what the staff (and a hundred years) have left in them
  writingDesk(k, -15.3, F2, -11.2, 0.35, { w: 1.05, wood: WALNUT }); armoire(k, -17.4, F2, -14.7, HP); cheval(k, -8.0, F2, -11.2, -1.0); dressForm(k, -7.4, F2, -13.4, 0.4, 0xa88a6a); bookcase(k, -6.12, F2, -9.6, -1, 0, 1.5, 1.7, { wood: WALNUT });
  suitcase(k, -9.0, F2, -9.0, 0.2, 0x6a4028); suitcase(k, -9.02, F2 + 0.21, -9.0, 0.05, 0x3a4a3a, 0.56); hatBox(k, -9.05, F2 + 0.42, -9.0, 0.17, 0.17, 0xb0a088); coatStand(k, -10.3, F2, -15.5); wingChair(k, -16.6, F2, -9.2, 0.8, 0x4a4a3a); sideTable(k, -15.7, F2, -9.0, 0.24, WALNUT); books(k, AT(-15.7, F2, -9.0, 0), 0, 0.655, 0, 3); painting(k, 11, -6.12, F2 + 1.9, -12.6, -1, 0, 0.6, 0.75);
  crate(k, -7.1, F2, -15.4, 0.15); crate(k, -7.15, F2 + 0.5, -15.4, -0.1, 0.55, 0.4, 0.42, false); leaning(k, -8.0, F2, -15.95, 0.0, 2);
  writingDesk(k, 8.6, F2, -10.4, -0.4, { w: 1.05, wood: WALNUT, fab: 0x3a3a4a }); armoire(k, 6.5, F2, -14.3, HP); screen(k, 14.9, F2, -11.0, HP * 0.85, 0x5a5048); dressForm(k, 16.2, F2, -10.9, -0.6, 0x8a7a88); bookcase(k, 17.82, F2, -9.0, -1, 0, 1.2, 1.5, { wood: MAHOG });
  wingChair(k, 16.4, F2, -13.2, -1.1, 0x3a3a4a); sideTable(k, 16.7, F2, -12.3, 0.25); teaThings(k, 16.7, F2 + 0.655, -12.3); cheval(k, 10.2, F2, -14.9, 0.4); suitcase(k, 15.2, F2, -15.5, 0.1, 0x4a3a50); suitcase(k, 15.22, F2 + 0.21, -15.5, -0.12, 0x7a5a38, 0.54); coatStand(k, 13.9, F2, -15.6, 0x2a2a3a); rolledRug(k, 10.4, F2, -8.5, 0, 1.6, 0x6a2a2a);
  // the back attic: a bed kept made up in a room that's filling with boxes
  sheeted(k, 8.2, F2, -20.4, 1.7, 1.0, 0.85, 0.25, 0.42); sheeted(k, 7.2, F2, -22.6, 0.95, 1.45, 0.7, 1.4); crate(k, 8.7, F2, -22.3, 0.3); crate(k, 8.6, F2 + 0.5, -22.35, 0.0, 0.55, 0.4, 0.42, false); crate(k, 9.5, F2, -22.6, -0.2, 0.6, 0.42, 0.45); leaning(k, 10.2, F2, -18.62, PI, 3);
  writingDesk(k, 15.4, F2, -22.6, -0.5, { w: 1.05, wood: WALNUT, fab: 0x4a3a3a }); armoire(k, 17.42, F2, -25.12, -HP, MAHOG); cheval(k, 16.9, F2, -19.1, -2.4); hatBox(k, 14.2, F2, -18.8, 0.2, 0.2, 0x9ab0a0); hatBox(k, 14.22, F2 + 0.21, -18.8, 0.16, 0.16, 0xc0a0a0); suitcase(k, 14.9, F2, -18.8, 0.15, 0x5a3a28); rolledRug(k, 9.6, F2, -25.4, 0.05, 1.7, 0x2a4050); bookcase(k, 6.12, F2, -24.9, 1, 0, 1.4, 1.6, { wood: WALNUT });
  // the lumber room, sheeted and stacked
  for (const [x, z, w, h, d, r, b] of [[-15, -21, 1.9, 1.0, 0.9, 0.2, 0.45], [-12.3, -23.6, 1.2, 1.5, 0.7, -0.3, 0], [-9, -21.3, 2.0, 0.95, 1.0, -0.15, 0], [-14.4, -24.9, 0.85, 1.9, 0.65, 0.1, 0], [-16.6, -23.4, 0.85, 1.05, 0.8, 1.2, 0.5], [-10.5, -19.6, 0.8, 1.05, 0.8, 2.4, 0.5]]) sheeted(k, x, F2, z, w, h, d, r, b);
  trunk(k, -8.6, F2, -23.4, 0.3, 0x4a3a28); trunk(k, -7.4, F2, -24.6, -0.9, 0x3a4440); crate(k, -10.6, F2, -25.2, 0.1); crate(k, -10.5, F2 + 0.5, -25.2, 0.3, 0.6, 0.42, 0.45, false); crate(k, -9.6, F2, -25.3, -0.15, 0.6, 0.6, 0.5); leaning(k, -17.6, F2, -20.0, HP, 3); leaning(k, -6.4, F2, -20.4, -HP, 2); rolledRug(k, -12.6, F2, -21.6, 0.6, 1.9, 0x6a3028); rolledRug(k, -12.72, F2, -21.8, 0.6, 1.8, 0x2a3a50); suitcase(k, -8.62, F2 + 0.53, -23.4, 0.1, 0x7a5a38, 0.56); dressForm(k, -16.9, F2, -25.2, 0.7, 0x9a8468); hatBox(k, -7.4, F2 + 0.53, -24.6, 0.18, 0.18, 0xa89878); books(k, AT(-9.6, F2, -25.3, 0), 0, 0.6, 0, 5); oilLamp(k, -12, F2 + 3.3, -21.4, { power: 1.5 });
  // the nursery: a low table and chairs, the dolls' house, a shelf of books and toys, nurse's chair
  table(k, 1.6, F2, -13.0, 0.9, 0.6, 0.5, 0.2, 0xb89a70); for (const [x, z, r] of [[1.5, -13.6, 0.2], [1.75, -12.4, PI + 0.2]]) { k.det.box('wood2', 0xb89a70, 0.3, 0.04, 0.3, { x, y: F2 + 0.3, z, ry: r, b: 0.008 }); const at = AT(x, F2, z, r); for (const a of [-0.12, 0.12]) for (const b of [-0.12, 0.12]) k.det.box('wood2', 0xb89a70, 0.028, b < 0 ? 0.62 : 0.3, 0.028, at(a, b < 0 ? 0.31 : 0.15, b, { b: 0 })); k.det.box('wood2', 0xb89a70, 0.26, 0.1, 0.02, at(0, 0.55, -0.12, { b: 0.004 })); }
  books(k, AT(1.9, F2, -13.0, 0.2), 0, 0.5, 0, 3); k.place('block', 1.35, F2 + 0.5, -12.95, 0.3); dollHouse(k, -2.6, F2, -8.75, 0); bookcase(k, 5.88, F2, -14.0, -1, 0, 1.4, 1.2, { wood: 0x8a6a48 }); wingChair(k, 4.5, F2, -10.4, 2.2, 0x6a7a8a); armoire(k, -5.4, F2, -13.0, HP, 0x9a8468); k.place('teddy', 5.6, F2 + 1.24, -13.7, -HP);
  painting(k, 4, 5.88, F2 + 2.0, -11.8, -1, 0, 0.8, 0.65); painting(k, 7, -5.88, F2 + 2.0, -9.4, 1, 0, 0.8, 0.65); rug(k, 2, -2.8, F2, -11.4, 2.4, 1.8);
  // the stair hall: a hall table and a chair, boxes waiting to be carried on up
  table(k, 4.2, F2, -25.5, 1.2, 0.45, 0.8, 0, MAHOG); candelabra(k, 3.9, F2 + 0.8, -25.5, 3, true); books(k, AT(4.2, F2, -25.5, 0), 0.35, 0.8, 0, 4); diningChair(k, 5.3, F2, -25.3, -0.3, 0x5a2a20); painting(k, 14, 5.88, F2 + 1.9, -22.6, -1, 0, 1.0, 0.75); trunk(k, 5.4, F2, -23.2, HP, 0x3a3428); crate(k, 5.3, F2, -21.6, 0.1); rug(k, 1, 3.6, F2, -22.2, 2.2, 1.8); plant(k, 2.4, F2, -25.1, 0.8);

  // THE ATTIC FLOOR: the long corridor, old bedrooms, a nursery with the tower stair, the lumber room
  for (const x of [-14, -6.5, 0.5, 8, 15]) { sconce(k, x, F2 + 2.0, -18.08, 0, 1, { power: 0.75, radius: 4.5 }); }
  bed(k, -12, F2, -9.5, PI, { cover: 0x4a4a3a, posts: false, w: 1.3 }); cabinet(k, -10.95, F2, -8.62, PI, 0.45, 0.62, 0.4); candelabra(k, -10.95, F2 + 0.66, -8.62, 3, true); oilLamp(k, -12, F2 + 3.3, -12.6); trunk(k, -12, F2, -10.95, 0, 0x3a3428); washstand(k, -9.2, F2, -15.82, 0); rug(k, 2, -12, F2, -13.2, 2.4, 1.8); painting(k, 4, -17.8, F2 + 1.9, -12.6, 1, 0, 0.8, 0.65);
  bed(k, 12, F2, -9.5, PI, { cover: 0x3a3a4a, posts: false, w: 1.3 }); cabinet(k, 13.05, F2, -8.62, PI, 0.45, 0.62, 0.4); candelabra(k, 13.05, F2 + 0.66, -8.62, 3, true); oilLamp(k, 12, F2 + 3.3, -12.6); trunk(k, 12, F2, -10.95, 0, 0x2a3440); washstand(k, 9.2, F2, -15.82, 0); rug(k, 1, 12, F2, -13.2, 2.4, 1.8); painting(k, 7, 6.12, F2 + 1.9, -12.6, 1, 0, 0.8, 0.65);
  bed(k, 12, F2, -24.7, 0, { cover: 0x4a3a3a, posts: false, w: 1.3 }); cabinet(k, 13.05, F2, -25.4, 0, 0.45, 0.62, 0.4); candelabra(k, 13.05, F2 + 0.66, -25.4, 3, true); oilLamp(k, 12, F2 + 3.3, -21.4); trunk(k, 12, F2, -23.25, 0, 0x40302a); rug(k, 0, 12, F2, -21.2, 2.4, 1.8);
  // the nursery: a rocking horse, toys, the tower stair
  k.place('rockinghorse', -1.5, F2, -10.0, PI * 0.2); k.place('teddy', 2.5, F2, -9.2, 0.6); k.place('drum', 3.5, F2, -11.5, 0); k.place('block', 2.8, F2, -12.6, 0.3); k.place('ragdoll', 4.8, F2, -9.4, 2.0);
  cabinet(k, 5.2, F2, -15.82, 0, 0.7, 0.7, 0.4); candelabra(k, 5.2, F2 + 0.74, -15.82, 3, true); oilLamp(k, 4.2, F2 + 3.3, -12.4, { power: 2.0 }); cot(k, 5.3, F2, -11.8); trunk(k, -5.4, F2, -10.6, HP, 0x6a3a3a); sconce(k, -4.1, F2 + 2.5, -16.08, 0, 1, { power: 1.2 }); rug(k, 1, 2.2, F2, -11.2, 2.6, 2.0);
  // the lumber room: furniture under dust sheets
  k.lamp(-12, F2 + 2.4, -24, 0xc8d0e0, 0.8, 7);   // (and the storm's light through the windows)
  // the stair hall at the top of the back stair
  sconce(k, -2, F2 + 2.0, -25.82, 0, 1, { power: 0.9 });
  // the TOWER ROOM: a writing desk, a telescope at the window, one lamp
  table(k, 1.6, F3, -11.2, 1.3, 0.7, 0.76, 0, MAHOG); diningChair(k, 1.6, F3, -11.9, 0, 0x2a1a3a); candelabra(k, 1.2, F3 + 0.76, -11.1, 3, true);
  k.place('book', 2.0, F3 + 0.76, -11.2, 0.3);
  k.det.cyl('chrome', BRASS, 0.05, 0.9, { x: -1.8, y: F3 + 1.2, z: -11.0, rx: 1.0, ry: 0.3, c: true, seg: 10 }); for (const a of [0, 2.1, 4.2]) k.det.box('wood2', WALNUT, 0.03, 1.1, 0.03, { x: -1.8 + Math.cos(a) * 0.2, y: F3 + 0.55, z: -11.3 + Math.sin(a) * 0.2, rx: Math.sin(a) * 0.2, rz: -Math.cos(a) * 0.2, b: 0 });
  rug(k, 3, 0, F3, -12.4, 2.6, 2.0); painting(k, 1, 2.79, F3 + 1.9, -14.6, -1, 0, 0.7, 0.9);
  chandelier(k, 0.4, T1 - 0.3, -12.2, { drop: 0.7, r: 0.4, n: 5, power: 2.4, radius: 7 });

  // soft fill light: the glow the walls give back (baked into the vertices, no cost to draw), so the far
  // sides of the rooms and the furniture read in the dark instead of going black
  for (const [y, p, spots] of [
    [F0 + 2.3, 1.0, [[-9, -9.6], [-15, -15], [-9, -14.6], [-15.5, -19], [-8.8, -24.6], [-15.5, -24.8], [-9, -18.8], [-3.8, -21.4], [3.8, -24.8], [-4.9, -13], [4.9, -13], [-24.4, -23.6], [-20.4, -16.2], [8, -17], [16, -17], [12, -9.4], [12, -23.5]]],
    [F1 + 2.3, 1.5, [[-8, -9.6], [-15.4, -14], [-8.6, -19.6], [-15.5, -24.8], [8.6, -9.6], [15.6, -10], [15.2, -15], [8.4, -14.4], [8, -24.6], [15.6, -24.6], [9, -19.6], [15.5, -19.8], [-4, -21.4], [4, -24.8], [-12, -17.2], [12, -17.2]]],
    [F2 + 2.1, 2.6, [[-9, -13], [-15, -9.6], [4, -9.8], [-4.6, -11], [-0.5, -12.4], [9, -12.6], [15, -10], [-9, -24.4], [-15.4, -19.8], [9, -21], [15.6, -24.2], [3.4, -20.6], [-3, -21.2]]],
  ]) for (const [x, z] of spots) k.lamp(x, y, z, 0xffcf9c, p, 7.5);
  for (const [x, y, z, p] of [[-24, F0 + 1.6, -18.2, 1.7], [-20, F0 + 1.6, -18.6, 1.7], [-24, F0 + 1.6, -22.6, 1.7], [-20, F0 + 1.6, -23, 1.7], [-3.6, F2 + 1.7, -11, 1.6], [0, F2 + 1.7, -10.4, 1.6], [3.2, F2 + 1.7, -13.4, 1.6], [-14.6, F2 + 1.6, -12, 1.4], [-9, F2 + 1.6, -11.8, 1.4], [9, F2 + 1.6, -11.8, 1.4], [15.4, F2 + 1.6, -12.4, 1.4], [9, F2 + 1.6, -21.6, 1.4], [15, F2 + 1.6, -22, 1.4], [-14, F2 + 1.6, -22.4, 1.3], [-9, F2 + 1.6, -22.6, 1.3], [-14, F2 + 1.5, -19, 1.1], [-8, F2 + 1.5, -19, 1.1], [8.4, F2 + 1.5, -18.8, 0.9], [6.8, F2 + 1.4, -21.6, 0.7]]) k.lamp(x, y, z, 0xffcf9c, p, 7);   // low down, for the floors
  for (const x of [-16, -10, -3, 4, 11]) k.lamp(x, F2 + 1.9, -17.2, 0xffcf9c, 0.5, 5);   // the attic corridor

  // ------------------------------------------------ moving parts, made now (the kit's bake leaves them alone)
  FX = { fires: FIRES.slice(), group: k.group, mats: null, panes: null };
  FX.fireMesh = fireMesh(k.group, FIRES);
  FX.trees = new StormTrees(k.group, TREES);
  FX.disc = recordDisc(k.group);
  FX.rain = null;
  // the rain: the lights it shows up in (the lamps outside, the lit windows), the edges water runs off
  // and drips from, the two gutters that overflow, the puddles; and what the rain's sound needs to know
  const outdoor = L => !inR(MAIN, L.x, L.z, -0.05) && !inR(KITCH, L.x, L.z, -0.05) && !inR(TOWER, L.x, L.z) && !inR(GAR, L.x, L.z, -0.05);
  FX.lamps = k.lamps.slice();
  const lights = k.lamps.filter(outdoor).map(L => ({ x: L.x, y: L.y, z: L.z, r: L.r, g: L.g, b: L.b, p: L.p * 0.5, R: Math.min(L.R, 9), mist: L.y > groundAt(L.x, L.z) + 1.2 }))
    .concat(WINS.filter(w => w.lit).map(w => ({ x: w.x, y: w.y, z: w.z, nx: w.nx, nz: w.nz, r: 1, g: 0.7, b: 0.42, p: 0.5 * w.w * w.h / 3, R: 4.2, win: true })));
  const KY = KIT_TOP + 0.1, edges = [   // [x0, z0, x1, z1, from, down to, drips]
    [-18.3, -7.5, -5.6, -7.5, EAVE, E + 0.95, 90], [5.6, -7.5, 18.3, -7.5, EAVE, E + 0.95, 90],   // the front eaves (onto the hedges)
    [-5.3, -4.62, 5.3, -4.62, F0 + 4.45, E + 0.3, 70],                                           // the portico's front, onto the steps
    [-5.35, -7.9, -5.35, -4.7, F0 + 4.45, E, 20], [5.35, -7.9, 5.35, -4.7, F0 + 4.45, E, 20],
    [18.5, -26.4, 18.5, -7.6, EAVE, E, 60], [-18.5, -13.4, -18.5, -7.6, EAVE, E, 25],
    [-18.4, -26.5, -16, -26.5, EAVE, E, 8], ...[0, 1, 2, 3, 4, 5, 6].map(i => [-16 + i * 0.56, -26.5, -15.44 + i * 0.56, -26.5, EAVE, CEL.wellY(-15.72 + i * 0.56 + 0.14), 2]), [-12.08, -26.5, -10.4, -26.5, EAVE, CEL.FL, 5], [-10.4, -26.5, 10.4, -26.5, EAVE, F0, 50], [10.4, -26.5, 18.4, -26.5, EAVE, E, 25],
    [-26.5, -26.4, -26.5, -13.6, KY, E, 40], [GAR[0] - 0.3, GAR[3] + 0.5, GAR[2] + 0.3, GAR[3] + 0.5, GAR_E, E, 50], [GAR[0] - 0.3, GAR[1] - 0.5, GAR[2] + 0.3, GAR[1] - 0.5, GAR_E, E, 24],
  ];
  const pours = [[-18.35, -7.45, EAVE, E], [18.35, -7.45, EAVE, E], [-5.3, -4.6, F0 + 4.45, E + 0.3], [5.3, -4.6, F0 + 4.45, E + 0.3]];
  FX.storm = new Storm({ group: k.group, roofs: [[-18.5, -26.5, 18.5, -7.5, EAVE + RISE + 1], [-26.5, -26.5, -17.5, -13.5, KIT_TOP + 2], [-5.4, -8.4, 5.4, -4.5, F0 + 5.5], [-3.5, -16.5, 3.5, -9.5, 26], [GAR[0] - 0.4, GAR[1] - 0.5, GAR[2] + 0.4, GAR[3] + 0.5, RIDGE + 0.3]], E, F0, terr: TERR, pit: CEL.WELL,
    lights, puddles: PUDDLES.slice(), edges, pours,
    sound: { windows: WINS.map(w => [w.x, w.y, w.z]), pours, drips: edges.map(e => [e[0], e[1], e[2], e[3], e[5]]), puddles: PUDDLES.slice(), F0, top: EAVE + RISE } });
  // what light the night gives (baked only, so after the rain has picked its lamps): the clouds' dull glow over
  // the grounds, the lamps under the fountain's water, the ledge lamps on the gable
  for (const [x, z] of [[-30, 32], [-15, 31], [13, 31], [29, 32], [-29, 18], [-15, 17], [1, 22], [14, 19], [29, 18], [-28, 4], [-14, 6], [14, 6], [28, 4], [-32, -12], [-32, -27], [25, -10], [25, -25], [-24, -35], [-8, -34.5], [8, -34.5], [22, -35]]) k.lamp(x, groundAt(x, z) + 6, z, 0x9cabc8, 26, 19);
  for (const a of [0.8, 2.9, 5.0]) k.lamp(Math.cos(a) * 1.5, E + 0.75, -0.6 + Math.sin(a) * 1.5, 0xffc080, 1.3, 4.5);
  for (const e of [-1, 1]) { k.lamp(e * 1.5, F0 + 5.35, -3.9, 0xffd0a0, 1.5, 4.2); k.lamp(e * 6.5, F0 + 1.4, -29.2, 0xa8b4d0, 1.1, 6.5); k.lamp(e * 2.7, E + 1.3, 2.3, 0xb8c4e0, 1.2, 6); }
  FX.kit = k; FX.shop = shop;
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
const FLASH_MATS = ['m_turf', 'm_mud', 'm_puddle', 'm_grav', 'm_ashlar', 'm_slate', 'm_dress', 'm_hedge'];
let HEMI = null; const HL = { t: 0, r: 0, g: 0, b: 0, in: 0 };
function attach(ctx) {
  CTX = ctx; AUD = null;
  try { if (FX) FX.chunks = chunkKit(FX.group); } catch (e) { console.warn('manor chunks', e); }
  try { if (FX) wetMaterials(FX.group, findMat); } catch (e) { console.warn('manor wet', e); }
  try { if (FX) wetWalls(FX.group, findMat); } catch (e) { console.warn('manor wet walls', e); }
  try { if (FX) FX.garage = new Garage(FX.kit, FX.group, FX.shop); } catch (e) { console.warn('manor garage', e); }
  try { if (FX) { FX.wine = new CEL.Bottles(FX.group, FX.kit, ctx); FX.dark = null; } } catch (e) { console.warn('manor wine', e); }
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
  const src = []; group.traverse(o => { if (o.isMesh && o.geometry.index && (o.name === 'kit:props' || (/^kit:m_(?!dress|brick|car|paver)/.test(o.name) && o.geometry.index.count > 24000))) src.push(o); });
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
    const tower = y >= EAVE + 0.2 && y < F3 + 3.7 && inR(TOWER, x, z, -0.1);
    const house = tower || (dIn > 0.1 && y > F0 - 0.4 && y < EAVE + 0.2);
    let key;
    if (y < F0 - 0.02 && (inR(CEL.ROOM, x, z, 0.15) || inR(CEL.STAIR, x, z, 0.05)) && (z > -25.7 || y > 3.2)) key = 32;   // the cellar
    else if (house) { let i = STAIR_SLICE; if (fine) { i = 0; while (i < CHUNK_X.length - 2 && x > CHUNK_X[i + 1]) i++; } key = floorOf(ky < -0.5 ? y - 0.6 : ky > 0.5 ? y - 0.3 : y - 0.45) * 8 + i; }   // (a wall belongs to the floor it stands on right up to the ceiling)
    else if (!fine) key = 100;
    else if (inR(GAR, x, z, -0.3) && y > GF - 0.02 && y < RIDGE) key = 40;   // the garage's insides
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
  const D = cellarSeen(head), gseen = !D.down && !!FX.garage?.look(head, inside), ing = !D.down && !!FX.garage?.in;
  if (FX.wine && (FX.wineOn !== (D.down || D.see) || (FX.wineT = (FX.wineT ?? 0) + 1) % 40 === 0)) FX.wine.seen(FX.wineOn = D.down || D.see);   // the racks, only when you could see them
  if (ing !== !!FX.ing) { if (ing) { FX.ing = FX.group.children.filter(o => o.visible && HOUSE_IN.test(o.name) && !(FX.chunks ?? []).includes(o)); for (const o of FX.ing) o.visible = false; } else { for (const o of FX.ing) o.visible = true; FX.ing = null; } }   // the house's insides, not from the garage
  for (const m of FX.chunks ?? []) {
    const u = m.userData, f = u.floor; if (f === 5) { m.visible = gseen; continue; }
    if (D.down ? f !== 4 : f === 4) { m.visible = f === 4 ? D.see : f === 0 ? D.up : f < 0 && D.out && !u.high; continue; }
    if (f === 4) { m.visible = true; continue; }
    if (ing && f >= 0) { m.visible = false; continue; }
    m.visible = f < 0 ? !(inside && u.high) : inside ? f === fl || (Math.abs(f - fl) === 1 && u.slice === STAIR_SLICE) : f === 0 && m.geometry.boundingBox.distanceToPoint(head) < 14;
  }
}
// the cellar: drawn when you're in it, or could look down into it; and from down there, only what its two doors let you see
const nearDoor = (x, z, y) => DOORS?.list?.find(d => Math.hypot(d.x - x, d.z - z) < 0.9 && Math.abs(d.y - y) < 0.5);
const HOUSE_IN = /^(piano|manor:(fires|curtain)|kit:(m_damask|m_parquet|m_oak|m_rug|m_runner|m_marble|m_art|m_carpet|m_tile))/;
const CS = { down: false, see: true, up: true, out: true };
function cellarSeen(h) {
  const a = FX.kdoor ??= nearDoor(-23.5, -15.4, F0), b = FX.cdoor ??= nearDoor(-11.3, -25.75, CEL.FL), openK = !a || Math.abs(a.a) > 0.015, openC = !b || Math.abs(b.a) > 0.015;
  CS.down = CEL.below(h); const stair = h.x > -23.6 && h.x < -17.6 && h.z > -15.75 && h.z < -14;
  CS.up = stair || h.x < -13 && h.z > -17.5; CS.out = openC && h.z < -14 || inR(CEL.PASS, h.x, h.z, 0.1) || stair && h.y > F0 - 0.6;
  CS.see = openK && inR(KITCH, h.x, h.z, 0.1) && h.y < KIT_TOP || openC && h.z < -25.8 && h.x < -4 && h.x > -24 && h.y < F0 + 3 || stair;
  if (!CS.down && inR(CEL.WELL, h.x, h.z, 0.4) && openC) CS.see = true;
  // everything else of the house and grounds, out of sight from down here
  const dark = CS.down && !CS.out, M = FX.brick ??= FX.group.children.filter(o => o.name === 'kit:m_brick'); for (const m of M) m.visible = CS.down || CS.see;
  if (dark !== !!FX.dark) {
    if (dark) { FX.dark = FX.group.children.filter(o => o.visible && !KEEP.test(o.name) && !(FX.chunks ?? []).includes(o)); for (const o of FX.dark) o.visible = false; }
    else { for (const o of FX.dark) o.visible = true; FX.dark = null; }
  }
  return CS;
}
const KEEP = /^(kit:(m_brick|m_flag|m_plaster|props|decal|halo|doors:plank|m_pane)|manor:(wine|fires)|items:)/;
// which floor you're on, and are you indoors
const floorOf = y => y < F0 - 1.2 ? 0 : y < F1 - 0.5 ? 0 : y < F2 - 0.5 ? 1 : y < F3 - 0.5 ? 2 : 3;
function insideAt(p) {
  const y = p.y - 1.5; if (CEL.below(p) || inGarage(p) && y < 6.4) return 1;
  if (inR(MAIN, p.x, p.z, -0.1) && y > F0 - 0.6) return 1;
  if (inR(KITCH, p.x, p.z, -0.1) && y > F0 - 0.6) return 1;
  if (inR(TOWER, p.x, p.z) && y > EAVE) return 1;
  if (inR(PORT, p.x, p.z, -0.1) && y > F0 - 0.6) return 0.35;
  return 0;
}
// walls between you and something on a floor: counted along the line in the plan
function wallsBetween(a, b) {
  const la = CEL.below(a), lb = CEL.below(b); if (la && lb) return 0.2 * (Math.abs(a.z - b.z) > 3.6) + (inR(CEL.STAIR, a.x, a.z) !== inR(CEL.STAIR, b.x, b.z) ? 0.2 : 0);
  if (la !== lb) { const u = la ? b : a, s = la ? a : b; return inR(CEL.STAIR, s.x, s.z) && inR(KITCH, u.x, u.z) ? 1 : CEL.inWell(u.x, u.z) ? 1 : 2.4; }   // (a floor between, or a door)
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
  if (!FX.dark) FX.trees?.update(t, FX.storm.gust); FX.wine?.update(dt, head);
  if (DOORS?.list?.length && FX.rings !== DOORS.list) { FX.rings = DOORS.list; ringHandles(DOORS); }
  FX.garage?.doors(DOORS); showChunks(inside > 0.5 && !inGarage(head), floorOf(head.y - 1.5), head);
  HOUSE.frame(dt); GUARDS.frame(dt);
  PIANO?.update(dt, { hands: CTX.hands?.(), camera: cam, inVR: CTX.inVR?.(), paused: CTX.isPaused?.(), walls: inside > 0.5 ? wallsBetween(head, PIANO.pos) + Math.abs(floorOf(head.y - 1.5)) * 1.5 : 3 });
  // the lightning lights the world outside (and comes in at the windows)
  const f = FX.storm.flash;
  if (!FX.mats) { FX.mats = FLASH_MATS.map(n => CTX && FX.group ? findMat(FX.group, n) : null).filter(Boolean); FX.panes = findMat(FX.group, 'm_pane'); FX.lit = findMat(FX.group, 'm_lit'); }
  for (const m of FX.mats) m.color.setRGB(1 + f * 5.5, 1 + f * 5.8, 1 + f * 7);
  if (FX.panes) FX.panes.color.setRGB(1 + f * 3, 1 + f * 3.3, 1 + f * 4);   // (the rain on the glass moves by itself now: manor_rain.js)
  DOOR_FLASH.value = f * (inside > 0.5 ? 0.15 : 0.6);
  HEMI ??= findHemi(CTX.camera);
  if (HEMI) {   // people, hands and held things are lit by the sky's light: indoors it takes on the lamps round you
    if ((HL.t -= dt) <= 0) { HL.t = 0.3; let r = 0, g = 0, b = 0; for (const L of FX.lamps ?? []) { const dx = L.x - head.x, dy = L.y - head.y, dz = L.z - head.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > L.R * L.R || Math.abs(dy) > 2.6 || (d2 > 1 && wallsBetween(head, L) >= 1)) continue; const a = L.p / (1 + d2 * 0.5) * (1 - d2 / (L.R * L.R)); const w = (L.r + L.g + L.b) / 3 * 0.35; r += (L.r * 0.65 + w) * a; g += (L.g * 0.6 + w) * a; b += (L.b * 0.65 + w) * a; } HL.r = Math.min(1.5, r); HL.g = Math.min(1.5, g); HL.b = Math.min(1.5, b); HL.in = inside > 0.3 ? 1 : 0; }
    const e = Math.min(1, dt * 3), N = HL.in ? [0.64, 0.5, 0.4] : [0.094, 0.127, 0.254], S = HL.in ? [0.3, 0.2, 0.12] : [0.0103, 0.0103, 0.013], K = HL.in ? 0.75 : 0.35;
    HEMI.color.r += (N[0] + HL.r * K - HEMI.color.r) * e; HEMI.color.g += (N[1] + HL.g * K - HEMI.color.g) * e; HEMI.color.b += (N[2] + HL.b * K - HEMI.color.b) * e;
    HEMI.groundColor.r += (S[0] + HL.r * K * 0.4 - HEMI.groundColor.r) * e; HEMI.groundColor.g += (S[1] + HL.g * K * 0.4 - HEMI.groundColor.g) * e; HEMI.groundColor.b += (S[2] + HL.b * K * 0.4 - HEMI.groundColor.b) * e;
    HL.k = (HL.k ?? 0.75) + ((HL.in ? 1.35 : 0.75) - (HL.k ?? 0.75)) * e; HEMI.intensity = HL.k + f * 3 * (HL.in ? 0.12 : 1);
  }
  if (FIRE_MAT) FIRE_MAT.uniforms.uTime.value = t;
  if (FX.disc) FX.disc.rotation.z -= dt * 8.17;   // 78 turns a minute
  if (AUD) {
    const L = { x: head.x, y: head.y, z: head.z };
    const fl = CEL.below(head) ? 1.2 : Math.abs(floorOf(head.y - 1.5) - 0);
    AUD.gram.update(dt, { pos: GRAM, listener: L, yaw, inside: inside > 0.5 ? 1 : 0, walls: wallsBetween(head, GRAM), floors: inside > 0.5 ? fl : 0 });
    AUD.house.update(dt, L, p => inside > 0.5 ? wallsBetween(head, p) + Math.abs(floorOf(head.y - 1.5) - floorOf(p.y)) * 1.5 : 3);
    sfx.reverb?.(inside > 0.5 ? INDOOR_VERB : OUTDOOR_VERB);
  }
}
const INDOOR_VERB = { secs: 1.9, wet: 0.26, damp: 0.55 }, OUTDOOR_VERB = { secs: 1.4, wet: 0.12, damp: 0.6 };
function findMat(group, name) { let m = null; group.traverse(o => { if (!m && o.material?.name === 'kit:' + name) m = o.material; }); return m; }
function findHemi(cam) { let s = cam; while (s?.parent) s = s.parent; let h = null; s?.traverse?.(o => { if (!h && o.isHemisphereLight) h = o; }); return h; }
