// [v70] MERCY GENERAL: a city hospital on the night shift. The ground floor (3.6 m up: the basement is under it at
// the physics floor) has the emergency department (five curtained bays, the nurses' station island, the ambulance
// doors), a long corridor, operating theatre 2 with its lamps and tray tables, the scrub room, the north ward
// (eight beds, most of the lights down for the night) and reception with its waiting chairs. A stairwell takes you
// down to the basement: the stores, a pipe-lined corridor and the mortuary (a wall of cold drawers, two autopsy
// tables). Built with the map kit; signs painted in code; raised floors and stairs from raised.js.
import * as THREE from '../../vendor/three.module.js';
import { addWorldTexture } from '../mapkit.js?v=66';
import { noise2, fbm, pixels, specks, scratches, blotches } from '../props.js?v=66';
import { Atlas, FX, glass, txt, grime, stripes, trefoil, HEAVY, COND, MONO, SANS, PI, TAU, HP } from './og_a.js?v=66';
import { Ground, wallAt, at, curtain, looseKind, look, hat, packer } from './raised.js?v=66';

const F = 3.6, CH = 6.5, H = CH - F, BC = 3.2, E = 17.8;   // ground floor height, its ceiling, room height, basement ceiling, outer walls
const G = new Ground();
const GH = G.hooks();

// ------------------------------------------------------------------ world pictures
addWorldTexture('h_vinyl', 2.2, 512, (g, w, h, r) => {   // sheet vinyl: pale grey-green with darker and lighter flecks, welded seams
  const n = noise2(171);
  pixels(g, w, h, (u, v, x, y) => { const f = fbm(u, v, 5, 4, n), k = 186 + 20 * f + 8 * (n(x * 1.9, y * 1.9, 256) - 0.5); return [k * 0.93, k * 0.98, k * 0.95]; });
  specks(g, w, h, r, 2600, ['#6a7a74', '#8a9690', '#e8ece6', '#4a5450'], 0.6, 1.8, 0.25, 0.7);
  g.fillStyle = 'rgba(60,70,66,.35)'; g.fillRect(0, h / 2, w, 1.5);
  scratches(g, w, h, r, 40, '#5a6460', 26, 0.18); blotches(g, w, h, r, 10, 'rgba(90,96,80,A)', 20, 60, 0.1);
});
addWorldTexture('h_wall', 2, 256, (g, w, h, r) => {   // painted plaster, eggshell
  const n = noise2(172);
  pixels(g, w, h, (u, v, x, y) => { const k = 226 + 10 * fbm(u, v, 4, 4, n) + 4 * (n(x * 2, y * 2, 256) - 0.5); return [k, k, k * 0.97]; });
  scratches(g, w, h, r, 14, '#8a8a84', 22, 0.2); blotches(g, w, h, r, 5, 'rgba(120,110,90,A)', 10, 40, 0.08);
});
addWorldTexture('h_ceil', 1.2, 256, (g, w, h, r) => {   // 600 mm acoustic tiles in a white grid, pinholes, the odd water stain
  const n = noise2(173); pixels(g, w, h, (u, v, x, y) => { const k = 214 + 12 * fbm(u, v, 6, 3, n); return [k, k, k * 0.97]; });
  specks(g, w, h, r, 1800, ['#9a9a94', '#b8b8b0'], 0.5, 1.1, 0.4, 0.8);
  g.fillStyle = '#f0f0ec'; for (const q of [0, w / 2]) { g.fillRect(q, 0, 4, h); g.fillRect(0, q, w, 4); }
  g.fillStyle = 'rgba(80,80,80,.35)'; for (const q of [4, w / 2 + 4]) { g.fillRect(q, 0, 1, h); g.fillRect(0, q, w, 1); }
  blotches(g, w, h, r, 2, 'rgba(150,110,50,A)', 12, 30, 0.18);
});
addWorldTexture('h_tile', 0.9, 512, (g, w, h, r) => {   // 150 mm glazed wall tile, grey grout, crazing and stains
  const n = noise2(174), s = w / 6;
  pixels(g, w, h, (u, v, x, y) => { const fx = x % s, fy = y % s; if (fx < 3 || fy < 3) { const k = 140 + 24 * n(x, y, 256); return [k, k, k * 0.96]; } const i = Math.floor(x / s), j = Math.floor(y / s), t = 0.94 + 0.06 * Math.sin(i * 12.9 + j * 78.2) ** 2, k = (228 + 10 * fbm(u, v, 5, 3, n)) * t - (fx < 6 || fy < 6 ? 10 : 0); return [k * 0.94, k, k * 0.97]; });
  cracks(g, w, h, r); blotches(g, w, h, r, 6, 'rgba(110,100,70,A)', 10, 40, 0.12);
});
addWorldTexture('h_greentile', 0.9, 512, (g, w, h, r) => {   // the theatre's: sea-green glazed tile
  const n = noise2(175), s = w / 6;
  pixels(g, w, h, (u, v, x, y) => { const fx = x % s, fy = y % s; if (fx < 3 || fy < 3) { const k = 150 + 20 * n(x, y, 256); return [k * 0.95, k, k * 0.98]; } const i = Math.floor(x / s), j = Math.floor(y / s), t = 0.93 + 0.07 * Math.sin(i * 12.9 + j * 78.2) ** 2, k = (0.92 + 0.1 * fbm(u, v, 5, 3, n)) * t; return [120 * k, 172 * k, 158 * k]; });
  cracks(g, w, h, r); blotches(g, w, h, r, 4, 'rgba(70,60,40,A)', 10, 40, 0.1);
});
addWorldTexture('h_epoxy', 2.4, 512, (g, w, h, r) => {   // poured resin floor: grey, glossy wear paths, a drain-fall stain
  const n = noise2(176);
  pixels(g, w, h, (u, v, x, y) => { const f = fbm(u, v, 3, 5, n), k = 150 + 30 * f + 6 * (n(x * 1.3, y * 1.3, 256) - 0.5); return [k * 0.96, k, k * 0.99]; });
  specks(g, w, h, r, 700, ['#7a807e', '#c8ccc8'], 0.5, 1.4, 0.2, 0.5); scratches(g, w, h, r, 60, '#6a706e', 30, 0.2); blotches(g, w, h, r, 5, 'rgba(70,74,66,A)', 20, 80, 0.05);
});
addWorldTexture('h_curtainwall', 1.6, 256, (g, w, h, r) => {   // the basement's painted block
  const n = noise2(177), cols = 4, rows = 8, bw = w / cols, bh = h / rows;
  pixels(g, w, h, (u, v, x, y) => { const row = Math.floor(y / bh), off = (row & 1) * bw / 2, fx = (x + off) % bw, fy = y % bh; const k = (fx < 3 || fy < 3 ? 168 : 206) + 14 * fbm(u, v, 5, 4, n); return [k * 0.97, k, k * 0.95]; });
  blotches(g, w, h, r, 8, 'rgba(90,80,60,A)', 20, 60, 0.14); scratches(g, w, h, r, 20, '#6a6a60', 20, 0.25);
});
function cracks(g, w, h, r) { g.strokeStyle = 'rgba(60,60,56,.25)'; g.lineWidth = 0.7; for (let i = 0; i < 6; i++) { let x = r() * w, y = r() * h, a = r() * TAU; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 8; k++) { a += (r() - 0.5) * 1.3; x += Math.cos(a) * 7; y += Math.sin(a) * 7; g.lineTo(x, y); } g.stroke(); } }

// ------------------------------------------------------------------ the sign atlas
const A = new Atlas(2048, 2048, 70), PK = packer(A), cell = PK.cell;
const TEAL = '#0f5f6a', NAVY = '#13294a';
cell('logo', 768, 160, (g, w, h, r) => {
  g.fillStyle = NAVY; g.fillRect(0, 0, w, h);
  g.fillStyle = '#2aa8b8'; g.beginPath(); g.arc(90, h / 2, 56, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.fillRect(78, h / 2 - 38, 24, 76); g.fillRect(52, h / 2 - 12, 76, 24);
  txt(g, 'MERCY GENERAL', 172, h * 0.42, 72, '#f4f6f8', { font: HEAVY, align: 'left', maxW: w - 190 }); txt(g, 'HOSPITAL  ·  EST. 1931', 176, h * 0.78, 26, '#8ad4de', { align: 'left' });
  grime(g, w, h, r, 0.6);
});
cell('emerg', 640, 128, (g, w, h) => { g.fillStyle = '#b8141a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16); txt(g, 'EMERGENCY', w / 2, h / 2 + 3, 86, '#fff', { font: HEAVY, maxW: w - 40 }); });
cell('amb', 640, 128, (g, w, h) => { g.fillStyle = '#1a1c20'; g.fillRect(0, 0, w, h); g.fillStyle = '#b8141a'; g.fillRect(0, 0, 18, h); txt(g, 'AMBULANCE ENTRANCE', w / 2 + 8, h * 0.4, 48, '#fff', { font: HEAVY, maxW: w - 60 }); txt(g, 'KEEP CLEAR AT ALL TIMES', w / 2 + 8, h * 0.78, 26, '#f2c21a', { font: HEAVY }); });
cell('exit', 256, 128, (g, w, h) => {
  g.fillStyle = '#0a8a3a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineCap = 'round'; const x = 52, y = h / 2;
  g.beginPath(); g.arc(x, y - 30, 8, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(x - 2, y - 18); g.lineTo(x - 8, y + 10); g.lineTo(x - 22, y + 32); g.moveTo(x - 8, y + 10); g.lineTo(x + 10, y + 26); g.lineTo(x + 8, y + 40); g.moveTo(x - 4, y - 10); g.lineTo(x - 22, y); g.moveTo(x - 4, y - 10); g.lineTo(x + 16, y - 2); g.stroke();
  txt(g, 'EXIT', 160, y + 2, 56, '#fff', { font: HEAVY });
});
const plate = (name, w, h, a, b, bg = '#f2f4f2', ink = NAVY, bar = TEAL) => cell(name, w, h, (g, W, Hh, r) => { g.fillStyle = bg; g.fillRect(0, 0, W, Hh); g.fillStyle = bar; g.fillRect(0, 0, 14, Hh); txt(g, a, W / 2 + 7, b ? Hh * 0.38 : Hh / 2 + 2, Hh * (b ? 0.36 : 0.5), ink, { font: HEAVY, maxW: W - 40 }); if (b) txt(g, b, W / 2 + 7, Hh * 0.76, Hh * 0.2, '#4a5a60', { font: HEAVY, maxW: W - 40 }); grime(g, W, Hh, r, 0.4); });
plate('ward', 512, 128, 'NORTH WARD  4', 'GENERAL MEDICINE  ·  VISITING 2–8 PM');
cell('theatre', 512, 160, (g, w, h, r) => { g.fillStyle = '#f2f4f2'; g.fillRect(0, 0, w, h); g.fillStyle = TEAL; g.fillRect(0, 0, w, 54); txt(g, 'THEATRE 2', w / 2, 29, 40, '#fff', { font: HEAVY }); txt(g, 'STERILE AREA', w / 2, 82, 32, NAVY, { font: HEAVY }); txt(g, 'NO ENTRY WITHOUT THEATRE ATTIRE', w / 2, 124, 20, '#b8141a', { font: HEAVY, maxW: w - 30 }); grime(g, w, h, r, 0.4); });
cell('inuse', 256, 80, (g, w, h) => { g.fillStyle = '#300'; g.fillRect(0, 0, w, h); txt(g, 'IN USE', w / 2, h / 2 + 2, 48, '#ff3a2a', { font: HEAVY, glow: '#ff2010', blur: 14 }); });
plate('scrub', 384, 96, 'SCRUB ROOM');
cell('morgue', 512, 160, (g, w, h, r) => { g.fillStyle = '#e8ebe8'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2e34'; g.fillRect(0, 0, w, 66); txt(g, 'MORTUARY', w / 2, 35, 48, '#fff', { font: HEAVY }); txt(g, 'AUTHORISED PERSONNEL ONLY', w / 2, 98, 26, '#b8141a', { font: HEAVY, maxW: w - 30 }); txt(g, 'ALL VISITS BY APPOINTMENT', w / 2, 134, 18, '#3a4048', { maxW: w - 30 }); grime(g, w, h, r, 0.9); });
cell('stairs', 384, 160, (g, w, h, r) => {
  g.fillStyle = '#f2f4f2'; g.fillRect(0, 0, w, h); g.fillStyle = TEAL; g.fillRect(0, 0, w, 60);
  g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) g.fillRect(24 + i * 18, 44 - i * 9, 18, 9 + i * 9);
  txt(g, 'STAIRS', 240, 31, 40, '#fff', { font: HEAVY }); txt(g, 'B  ·  MORTUARY', w / 2, 92, 26, NAVY, { font: HEAVY }); txt(g, 'B  ·  STORES  ·  LINEN', w / 2, 128, 22, NAVY, { font: HEAVY }); grime(g, w, h, r, 0.4);
});
cell('way', 768, 320, (g, w, h, r) => {
  g.fillStyle = NAVY; g.fillRect(0, 0, w, h); const rows = [['←', 'EMERGENCY  ·  RESUS'], ['←', 'THEATRES 1–3'], ['→', 'WARDS 1–4'], ['→', 'RECEPTION  ·  MAIN EXIT'], ['↓', 'MORTUARY  ·  STORES (B)']];
  rows.forEach(([a, s], i) => { const y = 34 + i * 62; g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(12, y + 26, w - 24, 2); txt(g, a, 46, y, 48, '#f2c21a', { font: HEAVY }); txt(g, s, 92, y, 36, '#f4f6f8', { font: HEAVY, align: 'left', maxW: w - 110 }); });
  grime(g, w, h, r, 0.5);
});
plate('recept', 512, 128, 'RECEPTION', 'ADMISSIONS  ·  PLEASE TAKE A NUMBER');
plate('waiting', 384, 96, 'WAITING AREA');
plate('lift', 256, 96, 'LIFTS', 'OUT OF SERVICE', '#f2f4f2', NAVY, '#b8141a');
cell('wash', 256, 352, (g, w, h, r) => {
  g.fillStyle = '#eaf6f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#2aa8b8'; g.fillRect(0, 0, w, 70); txt(g, 'CLEAN', w / 2, 24, 30, '#fff', { font: HEAVY }); txt(g, 'YOUR HANDS', w / 2, 52, 26, '#fff', { font: HEAVY });
  for (let i = 0; i < 6; i++) { const x = 20 + (i % 2) * 118, y = 86 + Math.floor(i / 2) * 82; g.strokeStyle = '#2a6a78'; g.lineWidth = 2; g.strokeRect(x, y, 100, 72); g.fillStyle = '#e8c4a8'; g.beginPath(); g.ellipse(x + 40 + i * 2, y + 38, 22, 14, 0.4 + i * 0.3, 0, TAU); g.fill(); g.beginPath(); g.ellipse(x + 60 - i * 2, y + 34, 22, 14, -0.4 - i * 0.2, 0, TAU); g.fill(); txt(g, String(i + 1), x + 10, y + 12, 14, '#2a6a78', { font: HEAVY }); }
  txt(g, '20–30 SECONDS', w / 2, h - 16, 18, '#2a6a78', { font: HEAVY }); grime(g, w, h, r, 0.5);
});
cell('quiet', 256, 256, (g, w, h, r) => { g.fillStyle = '#13294a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f6f8'; g.beginPath(); g.arc(w / 2, 100, 60, 0, TAU); g.fill(); g.fillStyle = NAVY; g.fillRect(w / 2 - 4, 50, 8, 70); txt(g, 'QUIET', w / 2, 192, 44, '#fff', { font: HEAVY }); txt(g, 'PATIENTS SLEEPING', w / 2, 230, 20, '#8ad4de', { font: HEAVY }); grime(g, w, h, r, 0.5); });
const board = (name, w, h, title, rows) => cell(name, w, h, (g, W, Hh, r) => {
  g.fillStyle = '#f6f7f4'; g.fillRect(0, 0, W, Hh); g.strokeStyle = '#9aa2a6'; g.lineWidth = 10; g.strokeRect(0, 0, W, Hh);
  txt(g, title, W / 2, 30, 26, '#1a3aa8', { font: COND });
  g.strokeStyle = '#7a8a9a'; g.lineWidth = 1.5; for (let i = 0; i <= rows.length; i++) { g.beginPath(); g.moveTo(16, 56 + i * 38); g.lineTo(W - 16, 56 + i * 38); g.stroke(); }
  rows.forEach((rw, i) => rw.forEach((s, j) => txt(g, s, 26 + j * (W - 40) / rw.length, 75 + i * 38, 20, j === 2 && /!|NBM|ISOL/.test(s) ? '#c8202a' : '#1a1e24', { align: 'left', font: COND, maxW: (W - 50) / rw.length })));
  g.fillStyle = 'rgba(60,80,120,.08)'; for (let i = 0; i < 10; i++) { g.beginPath(); g.ellipse(r() * W, r() * Hh, 30 + r() * 60, 8 + r() * 14, r(), 0, TAU); g.fill(); }
});
board('triage', 512, 300, 'ED  ·  TRIAGE', [['BAY', 'PATIENT', 'COMPLAINT', 'DR'], ['1', 'R. OKAFOR', 'CHEST PAIN', 'MH'], ['2', 'D. KRUEGER', 'LAC. FOREARM', 'MH'], ['3', 'unknown', 'ASSAULT !!', 'TS'], ['4', 'M. ALVES', 'FALL', '—'], ['5', '—', 'CLEAN', '—']]);
board('wardboard', 512, 380, 'NORTH WARD  ·  NIGHTS', [['BED', 'PATIENT', 'NOTE'], ['1', 'H. DOYLE', 'NBM'], ['2', 'P. SARKISSIAN', 'FALLS RISK !'], ['3', 'E. WHITLOCK', '—'], ['4', 'T. MBEKI', 'O2 2L'], ['5', 'G. FERRANTE', 'ISOL'], ['6', 'A. LINDQVIST', '—'], ['7', 'B. NOWAK', 'NBM'], ['8', 'empty', '—']]);
cell('ecg', 256, 160, (g, w, h) => {
  g.fillStyle = '#04090a'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(40,120,90,.25)'; g.lineWidth = 1; for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  const trace = (y0, col, f) => { g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath(); for (let x = 6; x < 168; x++) { const y = y0 - f(x); x === 6 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); };
  trace(52, '#3aff8a', x => { const p = (x - 6) % 52; return p > 20 && p < 24 ? (p - 20) * 9 : p > 24 && p < 28 ? (28 - p) * 9 - 8 : p > 34 && p < 44 ? Math.sin((p - 34) / 10 * PI) * 6 : 0; });
  trace(104, '#3ad8ff', x => Math.max(0, Math.sin((x - 6) / 52 * TAU)) ** 3 * 16);
  txt(g, '72', 214, 46, 40, '#3aff8a', { font: MONO }); txt(g, '97', 214, 98, 34, '#3ad8ff', { font: MONO }); txt(g, '128/84', 200, 140, 22, '#f2f2f2', { font: MONO });
});
cell('xray', 256, 320, (g, w, h, r) => {   // a chest film on the lightbox (an adult)
  const q = g.createRadialGradient(w / 2, h * 0.45, 20, w / 2, h * 0.45, 190); q.addColorStop(0, '#2a2e30'); q.addColorStop(1, '#060708'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(220,226,228,.75)'; g.lineCap = 'round';
  g.lineWidth = 12; g.beginPath(); g.moveTo(w / 2, 30); g.lineTo(w / 2, h - 20); g.stroke();
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) { const y = 70 + i * 20; g.lineWidth = 6 - i * 0.25; g.beginPath(); g.moveTo(w / 2 + s * 8, y); g.quadraticCurveTo(w / 2 + s * (70 + i * 3), y - 26, w / 2 + s * (92 + i * 2), y + 14 + i * 3); g.stroke(); }
  g.lineWidth = 8; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w / 2 + s * 10, 62); g.quadraticCurveTo(w / 2 + s * 60, 48, w / 2 + s * 108, 58); g.stroke(); }
  g.fillStyle = 'rgba(200,206,208,.35)'; g.beginPath(); g.ellipse(w / 2 + 18, 196, 46, 50, 0.3, 0, TAU); g.fill();
  g.fillStyle = 'rgba(230,236,238,.5)'; g.fillRect(w / 2 - 110, h - 46, 220, 24);
  txt(g, 'R', 22, 22, 22, '#e8ecec', { font: HEAVY }); txt(g, 'MERCY GEN  PA ERECT', w / 2, h - 10, 12, '#c8d0d0', { font: MONO });
});
cell('vend', 320, 576, (g, w, h, r) => {
  g.fillStyle = '#1a2a4a'; g.fillRect(0, 0, w, h); g.fillStyle = '#0a1020'; g.fillRect(18, 18, w * 0.66, h - 120);
  const cols = ['#c8202a', '#e8e8e8', '#2a7ac8', '#f2a21a', '#3a9a3a', '#1a1a1a'];
  for (let j = 0; j < 6; j++) for (let i = 0; i < 5; i++) { const x = 26 + i * 38, y = 30 + j * 72; g.fillStyle = cols[(i + j * 2) % 6]; g.fillRect(x + 6, y + 8, 18, 50); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x + 8, y + 10, 4, 44); g.fillStyle = '#c8c8c8'; g.fillRect(x, y + 60, 34, 3); }
  g.fillStyle = '#2a3a5a'; g.fillRect(w * 0.72, 30, w * 0.24, 200); for (let i = 0; i < 12; i++) { g.fillStyle = '#8a9ab8'; g.fillRect(w * 0.74 + (i % 3) * 22, 60 + Math.floor(i / 3) * 34, 18, 26); }
  g.fillStyle = '#3aff8a'; g.fillRect(w * 0.74, 36, 66, 16); txt(g, 'COLD DRINKS', w / 2, h - 70, 30, '#fff', { font: HEAVY }); g.fillStyle = '#05080e'; g.fillRect(30, h - 48, w - 60, 34);
});
cell('biohaz', 256, 256, (g, w, h, r) => { g.fillStyle = '#f2c21a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#111'; g.lineWidth = 10; g.strokeRect(10, 10, w - 20, h - 20); trefoil(g, w / 2, 112, 70); txt(g, 'BIOHAZARD', w / 2, 212, 36, '#111', { font: HEAVY }); grime(g, w, h, r, 0.6); });
cell('oxy', 320, 192, (g, w, h, r) => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d6a3a'; g.fillRect(0, 0, w, 60); txt(g, 'OXYGEN IN USE', w / 2, 31, 34, '#fff', { font: HEAVY }); txt(g, 'NO SMOKING', w / 2, 100, 32, '#c8202a', { font: HEAVY }); txt(g, 'NO NAKED FLAMES', w / 2, 146, 26, '#c8202a', { font: HEAVY }); grime(g, w, h, r, 0.5); });
cell('cold', 384, 160, (g, w, h, r) => { g.fillStyle = '#dfe8ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d4f8a'; g.fillRect(0, 0, w, 58); txt(g, 'COLD ROOM', w / 2, 30, 38, '#fff', { font: HEAVY }); txt(g, '+4 °C   ·   KEEP SHUT', w / 2, 100, 28, '#1d4f8a', { font: HEAVY }); txt(g, 'LOG ALL TRANSFERS', w / 2, 138, 18, '#3a4048', { font: HEAVY }); grime(g, w, h, r, 0.9); });
cell('tags', 512, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { const x = i * 64; g.fillStyle = '#f4f2ea'; g.fillRect(x + 3, 4, 58, h - 8); g.strokeStyle = '#8a8a80'; g.strokeRect(x + 3.5, 4.5, 57, h - 9); txt(g, String(i + 1).padStart(2, '0'), x + 32, 22, 20, '#111', { font: MONO }); g.fillStyle = '#555'; g.fillRect(x + 10, 40, 44, 2); g.fillRect(x + 10, 48, 30, 2); } });
cell('nbm', 256, 96, (g, w, h) => { g.fillStyle = '#c8202a'; g.fillRect(0, 0, w, h); txt(g, 'NIL BY MOUTH', w / 2, h / 2 + 2, 30, '#fff', { font: HEAVY, maxW: w - 20 }); });
cell('outside', 512, 512, (g, w, h, r) => {   // the ambulance bay at night, through the glass: wet tarmac, a parked ambulance, rain
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#04060a'); q.addColorStop(0.5, '#0a0e16'); q.addColorStop(0.58, '#16181c'); q.addColorStop(1, '#26262a'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  const lq = g.createRadialGradient(w * 0.25, h * 0.22, 4, w * 0.25, h * 0.22, 220); lq.addColorStop(0, 'rgba(255,210,150,.9)'); lq.addColorStop(0.08, 'rgba(255,190,120,.35)'); lq.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = lq; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e8e8e4'; g.fillRect(150, h * 0.38, 300, 150); g.fillStyle = '#c8202a'; g.fillRect(150, h * 0.38 + 70, 300, 14); g.fillStyle = '#1a2a3a'; g.fillRect(380, h * 0.38 + 14, 60, 50);
  txt(g, 'AMBULANCE', 280, h * 0.38 + 40, 30, '#1a4aa8', { font: HEAVY });
  g.fillStyle = '#ff8a20'; g.fillRect(170, h * 0.38 - 10, 30, 10); g.fillStyle = '#2a6aff'; g.fillRect(400, h * 0.38 - 10, 30, 10);
  g.fillStyle = '#0c0c0c'; for (const x of [200, 400]) { g.beginPath(); g.arc(x, h * 0.38 + 152, 26, 0, TAU); g.fill(); }
  for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(190,200,220,${0.05 + r() * 0.14})`; g.lineWidth = 1; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y + 16); g.stroke(); }
  g.fillStyle = 'rgba(255,190,120,.16)'; g.beginPath(); g.ellipse(w * 0.35, h * 0.86, 190, 30, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,60,40,.12)'; g.beginPath(); g.ellipse(w * 0.6, h * 0.9, 120, 18, 0, 0, TAU); g.fill();
});
cell('night', 256, 256, (g, w, h, r) => {   // a ward window: the city at night, far off
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#060a14'); q.addColorStop(0.7, '#101a2a'); q.addColorStop(1, '#1a2030'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { const x = i * 30 - 10 + r() * 10, bw = 20 + r() * 24, top = h * (0.35 + r() * 0.35); g.fillStyle = '#05070c'; g.fillRect(x, top, bw, h); for (let y = top + 6; y < h; y += 9) for (let xx = x + 3; xx < x + bw - 4; xx += 7) if (r() < 0.28) { g.fillStyle = r() < 0.8 ? 'rgba(255,200,120,.85)' : 'rgba(200,220,255,.8)'; g.fillRect(xx, y, 3, 4); } }
  g.fillStyle = 'rgba(255,60,40,.9)'; g.fillRect(118, h * 0.35 - 4, 3, 3);
});
cell('notice', 384, 256, (g, w, h, r) => {
  g.fillStyle = '#7a5a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#a8865e'; g.fillRect(10, 10, w - 20, h - 20);
  for (let i = 0; i < 9; i++) { const x = 20 + (i % 4) * 88 + r() * 10, y = 20 + Math.floor(i / 4) * 78 + r() * 10, pw = 60 + r() * 20, ph = 64 + r() * 12; g.save(); g.translate(x + pw / 2, y + ph / 2); g.rotate((r() - 0.5) * 0.12); g.fillStyle = ['#f4f2ea', '#f8f0a0', '#e8f4f8', '#f8d8d8'][i % 4]; g.fillRect(-pw / 2, -ph / 2, pw, ph); g.fillStyle = '#555'; for (let l = 0; l < 6; l++) g.fillRect(-pw / 2 + 6, -ph / 2 + 10 + l * 8, pw * (0.5 + r() * 0.4), 2); g.fillStyle = '#c8202a'; g.beginPath(); g.arc(0, -ph / 2 + 4, 3, 0, TAU); g.fill(); g.restore(); }
});
cell('bay', 512, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { const x = i * 64; g.fillStyle = '#13294a'; g.fillRect(x + 2, 2, 60, h - 4); txt(g, String(i + 1), x + 32, h / 2 + 2, 40, '#f2f4f2', { font: HEAVY }); } });
cell('clock', 128, 128, (g, w, h) => { g.fillStyle = '#f4f4f0'; g.beginPath(); g.arc(64, 64, 62, 0, TAU); g.fill(); g.strokeStyle = '#111'; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.lineWidth = i % 3 ? 2 : 4; g.beginPath(); g.moveTo(64 + Math.sin(a) * 50, 64 - Math.cos(a) * 50); g.lineTo(64 + Math.sin(a) * 58, 64 - Math.cos(a) * 58); g.stroke(); } g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.sin(3.1) * 30, 64 - Math.cos(3.1) * 30); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.sin(0.65) * 46, 64 - Math.cos(0.65) * 46); g.stroke(); g.strokeStyle = '#c8202a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.sin(4.4) * 52, 64 - Math.cos(4.4) * 52); g.stroke(); });
cell('screen', 256, 160, (g, w, h) => { g.fillStyle = '#e8ecf0'; g.fillRect(0, 0, w, h); g.fillStyle = TEAL; g.fillRect(0, 0, w, 18); txt(g, 'PAS  ·  ED TRACKING', 8, 9, 11, '#fff', { align: 'left', font: MONO }); for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#fff' : '#dfe8ec'; g.fillRect(4, 24 + i * 14, w - 8, 14); txt(g, ['B1  CP   2:14', 'B2  LAC  0:52', 'B3  ASLT 0:21 !', 'B4  FALL 1:40', 'WR  x6', 'RESUS FREE', 'TH2 IN USE', 'MORT  3 IN', 'BEDS: 0'][i], 10, 31 + i * 14, 10, i === 2 ? '#c8202a' : '#222', { align: 'left', font: MONO, weight: 'normal' }); } });

PK.pack();

// ------------------------------------------------------------------ loose things of its own
const KINDS = () => {
  looseKind('h_kidney', { name: 'Kidney dish', mass: 0.2 }, b => b.lathe('chrome', 0xdfe4e8, [[0, 0], [0.06, 0], [0.085, 0.01], [0.09, 0.035], [0.086, 0.036], [0.06, 0.006], [0, 0.006]], { seg: 18, sx: 1.4 }));
  looseKind('h_scalpel', { name: 'Scalpel', mass: 0.03, hit: 'sharp' }, b => { b.box('steel', 0xd8dce0, 0.012, 0.004, 0.12, { z: -0.02 }); b.box('chrome', 0xffffff, 0.009, 0.002, 0.035, { z: 0.058, y: 0.001 }); });
  looseKind('h_forceps', { name: 'Forceps', mass: 0.05 }, b => { for (const s of [-1, 1]) b.box('chrome', 0xe8ecf0, 0.006, 0.004, 0.14, { x: s * 0.008, ry: s * 0.05 }); b.torus('chrome', 0xe8ecf0, 0.012, 0.0025, { rx: HP, z: -0.08, x: 0.01, ts: 10 }); b.torus('chrome', 0xe8ecf0, 0.012, 0.0025, { rx: HP, z: -0.08, x: -0.012, ts: 10 }); });
  looseKind('h_pills', { name: 'Pill bottle', mass: 0.1 }, b => { b.cyl('plastic', 0xd87a20, 0.022, 0.07, { seg: 12 }); b.cyl('plastic', 0xf4f4f0, 0.024, 0.02, { y: 0.07, seg: 12 }); b.cyl('paper', 0xf4f2ea, 0.0225, 0.04, { y: 0.015, seg: 12 }); });
  looseKind('h_saline', { name: 'Saline bag', mass: 1.0 }, b => { b.box('plastic', 0xe8f0f4, 0.14, 0.24, 0.035, { b: 0.012 }); b.box('paper', 0xf4f4f4, 0.09, 0.09, 0.036, { y: 0.02 }); b.cyl('plastic', 0xf0f0f0, 0.008, 0.05, { y: -0.17 }); });
  looseKind('h_bedpan', { name: 'Bedpan', mass: 0.6 }, b => { b.lathe('chrome', 0xdfe4e8, [[0, 0], [0.13, 0], [0.15, 0.05], [0.14, 0.06], [0.1, 0.06], [0.0, 0.06]], { seg: 18, sz: 1.3 }); b.box('chrome', 0xdfe4e8, 0.06, 0.03, 0.14, { z: 0.2, y: 0.03 }); });
  looseKind('h_jar', { name: 'Specimen jar', mass: 0.5 }, b => { b.cyl('glass', 0xc8d8c0, 0.055, 0.14, { seg: 14 }); b.cyl('plastic', 0xf2f2f2, 0.058, 0.025, { y: 0.14, seg: 14 }); b.cyl('plastic', 0x9a8a5a, 0.048, 0.08, { y: 0.02, seg: 12 }); b.box('paper', 0xf4f4f0, 0.05, 0.04, 0.003, { y: 0.07, z: 0.056 }); });
  looseKind('h_gloves', { name: 'Box of gloves', mass: 0.3 }, b => { b.box({ all: 'paper', top: 'cardboard' }, 0x5a7ab8, 0.24, 0.07, 0.12, { b: 0.003 }); b.box('plastic', 0x8aa8e8, 0.07, 0.012, 0.03, { y: 0.04 }); });
  looseKind('h_bonesaw', { name: 'Bone saw', mass: 0.9, hit: 'sharp' }, b => { b.box('chrome', 0xd8dce0, 0.004, 0.08, 0.32, { z: 0.08 }); b.box('plastic', 0x2a2a2e, 0.03, 0.12, 0.12, { z: -0.14, y: 0.02, b: 0.01 }); });
  looseKind('h_clipboard', { name: 'Clipboard', mass: 0.3 }, b => { b.box('plastic', 0x6a5a48, 0.23, 0.008, 0.32); b.box('paper', 0xf4f4ee, 0.21, 0.003, 0.28, { y: 0.005, z: 0.01 }); b.box('steel', 0xc8c8c8, 0.1, 0.014, 0.03, { y: 0.008, z: -0.14 }); });
  looseKind('h_o2', { name: 'Oxygen cylinder', mass: 5 }, b => { b.lathe('paint', 0xf2f2f0, [[0, 0], [0.05, 0], [0.052, 0.02], [0.052, 0.48], [0.044, 0.53], [0.016, 0.55], [0, 0.55]], { seg: 14 }); b.cyl('paint', 0x2a7a3a, 0.0525, 0.06, { y: 0.46, seg: 14 }); b.cyl('steel', 0xa8a8a0, 0.016, 0.06, { y: 0.55, seg: 8 }); });
  looseKind('h_wetsign', { name: 'Wet floor sign', mass: 1.2 }, b => { for (const s of [-1, 1]) b.box({ all: 'plastic', pz: 'l_hazard', nz: 'l_hazard' }, 0xf2c21a, 0.3, 0.6, 0.012, { z: s * 0.1, rx: -s * 0.17, y: 0 }); });
};

// ------------------------------------------------------------------ the people (adults: staff, patients, visitors)
const SCRUBS = 0x3e7f86, SCRUBB = 0x4a6a9a, GOWN = 0x9ab8c8, COAT = 0xe8e8e2;
const cap = (d, col) => hat(d, 'cap' + col, b => b.lathe('fabric', col, [[0.12, 0.045], [0.127, 0.075], [0.12, 0.112], [0.085, 0.142], [0.04, 0.155], [0, 0.158]], { seg: 20, rx: -0.12, sz: 1.08 }));
function people(r) {
  const out = [], add = (role, x, z, yaw, o = {}, extra = {}) => out.push({ role, at: [x, z, yaw], opts: look(r, o), ...extra });
  const staff = (role, x, z, yaw, col, female, extra = {}, capCol = null) => add(role, x, z, yaw, { shirt: col, pants: col, female }, { ...extra, dress: capCol ? d => cap(d, capCol) : undefined });
  // the emergency department
  staff('clerk', -8.5, 1.9, PI, SCRUBS, true);                                                   // at the nurses' station, inside the island
  add('walker', 0, 0, 0, { shirt: COAT, pants: 0x2a2e3a, female: false }, { route: [[-4.0, 2.6], [-8.4, 3.4], [-13.6, 3.4], [-15.6, 0.6]] });   // the night registrar doing rounds of the bays
  add('sitter', -7.45, 5.55, PI, { shirt: GOWN, pants: GOWN }, { sit: 'sit' });                   // a patient in the chair in bay 3
  // reception and the waiting room
  add('clerk', 4.6, -2.45, 0, { shirt: 0x2a3a5a, pants: 0x1a1a1a, female: true });
  add('sitter', 5.48, 3.3, 0, {}, { sit: 'sitchat' }); add('sitter', 8.28, 3.3, 0, {}, { sit: 'sit' });
  add('phoner', 15.8, 0.4, -HP, {});
  // the ward
  add('walker', 0, 0, 0, { shirt: SCRUBB, pants: SCRUBB, female: true }, { route: [[-2.0, -9.4], [7.0, -12.4], [15.6, -12.4], [15.6, -9.6], [6.0, -10.2]] });
  add('sitter', 3.95, -15.6, -HP, { shirt: GOWN, pants: GOWN }, { sit: 'sit' }); add('sitter', 12.75, -15.6, -HP, { shirt: GOWN, pants: GOWN, female: true }, { sit: 'sitchat' });
  // theatre 2: the surgeon and the scrub nurse
  staff('staffer', -12.5, -12.0, -HP, 0x3a6a8a, false, {}, 0x3a6a8a); staff('staffer', -14.3, -12.9, HP - 0.2, 0x3a6a8a, true, {}, 0x6a8aa8);
  // the mortuary: the technician at the second table
  staff('staffer', -7.85, 13.9, -HP, 0x5a6a5a, false, {}, 0x8a9a8a);
  return out;
}

// ------------------------------------------------------------------ the def
const START = [2.4, -5.0, HP];
const def = {
  key: 'hospital', kit: true, name: 'Mercy General', short: 'Hospital',
  blurb: 'the night shift at a city hospital: the emergency department, theatre 2, the north ward, and the mortuary down in the basement',
  half: 18, ceil: CH, seed: 1931,
  bg: 0x05070a, fog: [0x080a0e, 16, 46],
  hemi: [0xe8eef0, 0x3a3c40, 1.15], sun: [0xe0e8f0, 0.45],
  verb: { secs: 1.5, wet: 0.3, damp: 0.5 }, amb: 'lab',
  playerStart: START, startY: F, dummySpots: [], peaceful: true,
  survivalSpots: [[-15.5, -5], [10, -5], [16.5, -5], [-13.5, -1.5], [-4.0, 3.6], [6, 6.5], [15.5, -1.5], [2.5, -11], [10, -11], [-6.5, -12], [-15, -15], [-10, 12.5], [6, 16], [8, 11]].map(([x, z]) => [x, z]),
  shot: { pos: [-1.4, F + 2.15, -1.2], look: [-13.5, F + 0.7, 5.0] },
  doorStyle: { style: 'flush', tint: 0xd8dcd8 },
  folkN: 14, folkFar: [14, 6],
  ...GH,
  folk() { return people(Math.random); },
  build(k) { build(k); },
  frame(t, dt) { if (!FL) return; for (const f of FL) { const on = Math.sin(t * f.a) + Math.sin(t * f.b + f.c) * 0.7 > -0.55 || Math.sin(t * 31) > 0.6; if (on !== f.on) { f.on = on; for (const m of f.m) m.visible = on; } } },
  clean() { FL = null; },
};
let FL = null;   // the flickering tubes (their glow, shown and hidden)
export default def;

// ------------------------------------------------------------------ building
function build(k) {
  window.lab?.BARE?.add('hospital');   // (people live here: no weapons table or test dummies)
  G.R.length = 0; FL = [];
  KINDS();
  k.step = 0.5; k.amb = [0x7a8a98, 0.12]; k.itemRef = 0.62; k.lightCell = 0.75; k.lightYs = [0.3, 1.0, 1.8, F + 0.2, F + 0.9, F + 1.6, F + 2.4];
  const fx = new FX(k, A), panes = [], R = (a, b) => k.rand(a, b);
  const sign = (c, x, y, z, face, w, h, t = 1, o) => fx.add('lit', c, x, y, z, face, w, h, t, o), glow = (c, x, y, z, face, w, h, t = 1, o) => fx.add('glow', c, x, y, z, face, w, h, t, o);
  for (const [x, z] of [...def.survivalSpots, START]) k.reserve(x, z, 0.5);

  // ------------------------------------------------ the floors: the ground floor block, the basement's floor, ceilings
  G.slab(k, -18, -18, 18, 8, F, 'h_vinyl', { sides: 's', sideMat: 'h_curtainwall', sideTint: [0.86, 0.88, 0.86], tint: [0.95, 0.97, 0.96] });
  k.floor(-18, 8, 12.8, 18, 'h_epoxy', { tint: [0.8, 0.82, 0.82] }); k.floor(12.8, 8, 16.2, 18, 'concrete', { tint: [0.8, 0.8, 0.78] });
  k.ceiling(-18, -18, 18, 8, 'h_ceil', { tint: [0.92, 0.93, 0.93] }); k.ceiling(12.8, 8, 16.2, 18, 'h_wall', { tint: 0.7 });
  k.box(-18, BC, 8, -4, BC + 0.3, 18, 'h_ceil', { faces: 'y', tint: [0.82, 0.83, 0.82] }); k.box(-4, BC, 8, 12.8, BC + 0.3, 18, 'concrete', { faces: 'y', tint: [0.7, 0.7, 0.68] });   // the basement's ceiling (a solid: the void above is nobody's)

  // ------------------------------------------------ ground floor walls
  const W = (x0, z0, x1, z1, mat, o = {}) => wallAt(k, x0, z0, x1, z1, F, H, mat, { base: 'AB', baseTint: 0x3a4a4c, ...o });
  // outside walls (only their inside faces show)
  W(-E, -E, E, -E, 'h_wall', { noB: true, windows: [-1.6, 2.8, 7.2, 11.6, 16.0].map(x => ({ at: x + E, w: 1.6, y0: 0.95, y1: 2.25 })) });
  W(-E, -E, -E, 8, 'h_wall', { noB: true, doors: [{ at: E + 2.6, w: 2.2, h: 2.3, style: 'glass', tint: 0xffffff, both: true }] });
  W(E, -E, E, 8, 'h_wall', { noA: true, doors: [{ at: E - 0.4, w: 2.0, h: 2.3, style: 'glass', tint: 0xffffff, both: true }] });
  W(-E, 8, 12.8, 8, 'h_wall', { noA: true }); W(16.2, 8, E, 8, 'h_wall', { noA: true });
  // the corridor (z -7 .. -3)
  W(-E, -7, E, -7, 'h_wall', { doors: [{ at: E - 13.6, w: 1.7, h: 2.2, style: 'steel', tint: 0x9ab0b0, both: true }, { at: E - 6.6, w: 0.95, style: 'flush', tint: 0xc8d4d4 }, { at: E + 3.0, w: 1.6, style: 'steel', tint: 0x9ab0b0, both: true }, { at: E + 9.4, w: 0.95, style: 'flush', tint: 0xc8d4d4 }] });
  W(-E, -3, E, -3, 'h_wall', { doors: [{ at: E - 9.0, w: 2.6, h: 2.35, leaf: false }, { at: E + 10.5, w: 3.0, h: 2.35, leaf: false }] });
  W(-9, -E, -9, -7, 'h_wall', { matB: 'h_greentile', doors: [{ at: 9.0, w: 1.2, h: 2.2, style: 'steel', tint: 0x9ab0b0, both: true }], windows: [{ at: 5.2, w: 1.6, y0: 1.1, y1: 2.0 }] });
  W(-4, -E, -4, -7, 'h_wall');
  W(0, -3, 0, 8, 'h_wall', { doors: [{ at: 6.0, w: 0.95, style: 'flush', tint: 0xc8d4d4 }] });
  // the stairwell's head (a door from the waiting room) and its walls all the way down
  W(12.8, 5, 16.2, 5, 'h_wall', { doors: [{ at: 1.7, w: 1.0, style: 'steel', tint: 0x6a8a90 }] });
  W(12.8, 5, 12.8, 8, 'h_wall'); W(16.2, 5, 16.2, 8, 'h_wall');
  k.wall(12.8, 8, 12.8, 17.8, CH, 'h_curtainwall', { doors: [{ at: 7.9, w: 1.0 }], matB: 'h_curtainwall' });
  k.wall(16.2, 8, 16.2, 17.8, CH, 'h_curtainwall'); k.wall(12.8, 17.8, 16.2, 17.8, CH, 'h_curtainwall');
  // the theatre's and the scrub room's tiled faces: tiles over the paint on the corridor wall's north side
  k.box(-17.72, F, -7.086, -9.08, CH, -7.085, 'h_greentile', { collide: false, shadow: false, faces: 'z' });
  k.box(-17.716, F, -17.72, -17.715, CH, -7.08, 'h_greentile', { collide: false, shadow: false, faces: 'X' }); k.box(-17.72, F, -17.716, -9.08, CH, -17.715, 'h_greentile', { collide: false, shadow: false, faces: 'Z' });
  k.floor(-17.7, -17.7, -4.08, -7.08, 'h_epoxy', { y: F + 0.004, tint: [0.86, 0.94, 0.92] });

  // ------------------------------------------------ basement walls (stood on the physics floor)
  const B = (x0, z0, x1, z1, o = {}) => k.wall(x0, z0, x1, z1, BC, o.mat ?? 'h_curtainwall', { matB: o.matB ?? o.mat ?? 'h_curtainwall', doors: o.doors });
  B(-E, 8, -E, 17.8, { mat: 'h_tile' }); B(-E, 17.8, 12.8, 17.8);
  B(-4, 8, -4, 17.8, { mat: 'h_curtainwall', matB: 'h_tile', doors: [{ at: 7.9, w: 1.6 }] });
  B(-4, 14.2, 12.8, 14.2, { doors: [{ at: 8.2, w: 1.0 }] });
  k.box(-17.9, 0, 8.02, -4.1, BC, 8.03, 'h_tile', { collide: false, shadow: false, faces: 'Z' });   // the mortuary's north face (the floor block above)
  // the stairs: up north from the landing by the door, to the ground floor's landing
  G.stairs(k, 12.9, 8.0, 16.1, 13.4, '-z', 0, F, 'concrete', { tint: [0.78, 0.78, 0.76], nose: 0xc8a020 });
  for (const x of [12.98, 16.02]) k.det.tube('steel', 0x8a9094, [[x, 1.0, 14.0], [x, 0.95 + F, 7.8], [x, 0.95 + F, 6.0]], 0.022, { seg: 6, n: 8 });

  // ------------------------------------------------ light fittings
  const troffer = (x, z, on = true, o = {}) => {   // a recessed 600 x 1200 panel
    const y = o.y ?? CH, ax = o.along ?? 'x', L = 1.2, Wd = 0.6, dims = ax === 'x' ? [L, 0.03, Wd] : [Wd, 0.03, L];
    k.det.box('paint', 0xeceeec, dims[0] + 0.04, 0.02, dims[2] + 0.04, { x, y: y - 0.01, z, b: 0 });
    k.det.box('plain', on ? 0xf4f8ff : 0x9aa0a4, dims[0] - 0.04, 0.012, dims[2] - 0.04, { x, y: y - 0.024, z, glow: on ? (o.dim ? 1.4 : 2.4) : 0 });
    if (on) { k.lamp(x, y - 0.35, z, o.col ?? 0xe8f0ff, o.p ?? 2.4, o.R ?? 7.5); k.halo(x, y - 0.05, z, o.col ?? 0xe8f0ff, 0.45, ax === 'x' ? [1.6, 0.8] : [0.8, 1.6]); }
  };
  const batten = (x, z, y, ax = 'x', on = true, p = 2.2, flick = false) => {   // a bare tube in a steel batten (the basement)
    k.det.box('paint', 0xd8dcd8, ax === 'x' ? 1.5 : 0.1, 0.05, ax === 'x' ? 0.1 : 1.5, { x, y: y + 0.03, z, b: 0.008 });
    if (flick) { const m = new THREE.Mesh(new THREE.BoxGeometry(ax === 'x' ? 1.42 : 0.035, 0.035, ax === 'x' ? 0.035 : 1.42), new THREE.MeshBasicMaterial({ color: 0xe8f2ff })); m.position.set(x, y, z); m.name = 'hospital:flicker'; k.group.add(m); FL.push({ m: [m], on: true, a: 2 + R(0, 3), b: 7 + R(0, 9), c: R(0, 6) }); k.lamp(x, y - 0.1, z, 0xd8e8ff, p * 0.6, 7); return; }
    k.det.rod('plain', on ? 0xf0f6ff : 0x9a9ea0, 0.017, 1.42, { x, y, z, ry: ax === 'x' ? 0 : HP, glow: on ? 2.8 : 0 });
    if (on) { k.lamp(x, y - 0.1, z, 0xdae8ff, p, 7.5); k.halo(x, y, z, 0xdae8ff, 0.35, ax === 'x' ? [1.8, 0.4] : [0.4, 1.8]); }
  };
  // corridor: every other one dimmed for the night
  for (let x = -16; x <= 16; x += 4) troffer(x, -5, true, { dim: (x / 4) % 2 !== 0, p: (x / 4) % 2 ? 1.0 : 1.9 });
  // emergency: bright
  for (const x of [-15.2, -11.8, -8.4, -5.0, -1.6]) troffer(x, 5.6, true, { p: 2.0 });
  for (const x of [-14, -8.5, -3]) troffer(x, 1.0, true, { p: 2.2, along: 'z' });
  // reception and waiting
  for (const x of [3, 7.5, 12]) for (const z of [-0.6, 4.4]) troffer(x, z, !(x === 12 && z === 4.4), { p: 1.8 });
  troffer(14.5, 6.6, true, { p: 1.2 });
  // the ward: lights down; a blue night light down the middle, bedside lamps over two beds, the nurses' desk lamp
  for (const x of [-1, 5, 11, 16]) troffer(x, -12.4, x === 5, { dim: true, p: 0.8, R: 8 });
  for (const x of [0, 7, 14]) { k.det.box('plain', 0x6a8ad8, 0.18, 0.02, 0.08, { x, y: F + 0.32, z: -7.12, glow: 1.6 }); k.lamp(x, F + 0.4, -7.4, 0x5a78c8, 0.35, 4); }
  // theatre 2: its ceiling panels, the scrub room
  for (const x of [-16, -11]) for (const z of [-15.5, -9.5]) troffer(x, z, true, { p: 1.4, col: 0xf0f6ff });
  troffer(-6.5, -12.4, true, { p: 1.6, along: 'z' });
  // basement
  for (const x of [-15, -10.5, -6]) batten(x, 12.8, BC - 0.12, 'x', true, 2.6, x === -6);
  batten(-12.5, 9.4, BC - 0.12, 'x', true, 1.8);
  for (const x of [-2, 3, 8]) batten(x, 16.0, BC - 0.12, 'x', x !== 3, 1.6, x === 8);
  for (const x of [1, 8]) batten(x, 11.2, BC - 0.12, 'x', x === 1, 1.5);
  batten(14.5, 16.4, BC - 0.1, 'x', true, 1.4); batten(14.5, 7.0, CH - 0.12, 'x', true, 1.2);
  k.lamp(14.5, F + 0.8, 10.5, 0xd8e8ff, 0.8, 6);

  // ------------------------------------------------ signs on the walls
  sign('way', -6.0, F + 2.15, -3.09, '-z', 1.6, 0.67); sign('way', 9.0, F + 2.15, -6.91, '+z', 1.6, 0.67);
  sign('theatre', -13.6, F + 2.55, -6.91, '+z', 1.1, 0.34); glow('inuse', -11.9, F + 2.55, -6.9, '+z', 0.44, 0.14);
  sign('scrub', -6.6, F + 2.4, -6.91, '+z', 0.8, 0.2); sign('ward', 3.0, F + 2.55, -6.91, '+z', 1.2, 0.3); sign('ward', 9.4, F + 2.4, -6.91, '+z', 0.9, 0.22);
  glow('emerg', -9.0, F + 2.6, -3.09, '-z', 1.5, 0.3); sign('emerg', -9.0, F + 2.6, -2.91, '+z', 1.5, 0.3, 0.9);
  sign('recept', 4.4, F + 2.45, -2.91, '+z', 1.2, 0.3); sign('waiting', 3.6, F + 2.3, 7.91, '-z', 0.9, 0.22);
  sign('stairs', 14.5, F + 2.45, 4.91, '-z', 0.84, 0.35); sign('stairs', 14.5, 2.4, 17.69, '-z', 0.84, 0.35); sign('lift', 15.0, F + 2.5, -3.09, '-z', 0.6, 0.22);
  sign('morgue', -4.11, 2.45, 15.9, '+x', 1.1, 0.34); sign('cold', -10.5, 2.75, 8.04, '+z', 0.9, 0.38);
  sign('wash', -0.095, F + 1.5, 2.2, '-x', 0.32, 0.44); sign('wash', -4.09, F + 1.5, -12.0, '-x', 0.32, 0.44); sign('quiet', -3.91, F + 1.55, -10.0, '+x', 0.4, 0.4); sign('quiet', 16.0, F + 1.6, -6.91, '+z', 0.4, 0.4);
  sign('triage', -2.0, F + 1.55, -2.91, '+z', 1.1, 0.64); sign('wardboard', 1.0, F + 1.5, -7.09, '-z', 1.0, 0.74); sign('notice', 11.0, F + 1.55, 7.89, '-z', 0.9, 0.6);
  sign('biohaz', -9.6, 1.6, 17.69, '-z', 0.34, 0.34); sign('oxy', -15.0, F + 1.75, -0.2 - 2.8, '+z', 0.42, 0.25); sign('oxy', 6.0, F + 1.9, -17.69, '+z', 0.42, 0.25);
  sign('logo', 10.2, F + 2.4, 7.89, '-z', 2.3, 0.48, 0.95);
  glow('exit', 17.69, F + 2.55, -0.4, '-x', 0.44, 0.22); k.lamp(17.4, F + 2.5, -0.4, 0x40ff80, 0.25, 2.2); glow('exit', 14.5, F + 2.45, 5.09, '+z', 0.44, 0.22);
  glow('exit', 14.5, 2.5, 17.68, '-z', 0.44, 0.22); glow('exit', -4.11, 2.55, 17.0, '+x', 0.44, 0.22);
  // the outside, through the glass doors
  glow('outside', -18.0, F + 1.15, 2.6, '+x', 2.2, 2.3, 0.75); k.lamp(-17.2, F + 1.5, 2.6, 0xffb878, 0.7, 4.5); panes.push({ x: -E, y: F + 1.15, z: 2.6, face: '+x', w: 2.2, h: 2.3 }); k.solid(-18.05, F, 1.4, -17.93, F + 2.4, 3.8, { shadow: false });
  glow('outside', 18.0, F + 1.15, -0.4, '-x', 2.0, 2.3, 0.6, { flip: true }); k.lamp(17.2, F + 1.5, -0.4, 0xffb878, 0.5, 4); panes.push({ x: E, y: F + 1.15, z: -0.4, face: '-x', w: 2.0, h: 2.3 }); k.solid(17.93, F, -1.5, 18.05, F + 2.4, 0.7, { shadow: false });
  sign('amb', -17.69, F + 2.55, 2.6, '+x', 1.4, 0.28);
  // ward windows (night)
  for (const x of [-1.6, 2.8, 7.2, 11.6, 16.0]) { glow('night', x, F + 1.6, -17.95, '+z', 1.6, 1.3, 0.85); panes.push({ x, y: F + 1.6, z: -E, face: '+z', w: 1.6, h: 1.3 }); k.lamp(x, F + 1.5, -17.2, 0x4a64a0, 0.35, 3.5); k.det.box('paint', 0xe8e8e4, 1.7, 0.04, 0.2, { x, y: F + 0.93, z: -17.62, b: 0.006 }); k.solid(x - 0.8, F + 0.95, -E - 0.05, x + 0.8, F + 2.25, -E + 0.03, { shadow: false }); }
  // the theatre's viewing window from the scrub room
  panes.push({ x: -9, y: F + 1.55, z: -12.6, face: '+x', w: 1.6, h: 0.9 }); k.solid(-9.04, F + 1.1, -13.4, -8.96, F + 2.0, -11.8, { shadow: false });

  // ------------------------------------------------ furniture builders
  const bed = (x, z, ry, o = {}) => {   // a hospital bed: head at local -z
    const b = at(k, x, F, z, ry), M = o.sheet ?? 0xeef2f2, rail = 0xc8ccd0;
    b.box('paint', 0x8a9094, 0.86, 0.08, 1.95, 0, 0.42, 0); b.box('steel', 0x5a5e62, 0.08, 0.32, 1.7, 0, 0.22, 0);
    for (const sx of [-0.38, 0.38]) for (const sz of [-0.85, 0.85]) { b.cyl('rubber', 0x2a2a2c, 0.055, 0.04, sx, 0.06, sz, { rz: HP, c: true, seg: 10 }); b.box('steel', 0x9a9ea2, 0.03, 0.12, 0.03, sx, 0.14, sz); }
    b.box('fabric', 0xd8e2e2, 0.86, 0.16, 1.32, 0, 0.54, 0.3, { b: 0.04 }); b.box('fabric', 0xd8e2e2, 0.86, 0.12, 0.7, 0, 0.66, -0.6, { rx: -0.45, b: 0.03 });   // mattress, backrest up
    b.box('fabric', M, 0.9, 0.04, 1.3, 0, 0.63, 0.32, { b: 0.02 }); b.box('fabric', M, 0.88, 0.05, 0.72, 0, 0.73, -0.58, { rx: -0.45, b: 0.02 });
    b.box('plush', 0xf4f6f6, 0.56, 0.1, 0.34, 0, 0.86, -0.8, { rx: -0.6, b: 0.04 });
    if (o.blanket !== false) b.box('quilt', o.blanket ?? 0x8aa0c8, 0.92, 0.05, 0.9, 0.0, 0.67, 0.48, { b: 0.02, rz: 0.02 });
    b.box('paint', 0xe8eae8, 0.9, 0.5, 0.05, 0, 0.82, -1.0, { b: 0.015 }); b.box('paint', 0xe8eae8, 0.9, 0.3, 0.05, 0, 0.62, 0.98, { b: 0.015 });
    for (const sx of [-0.47, 0.47]) { b.box('plastic', rail, 0.03, 0.22, 0.75, sx, 0.75, -0.35, { b: 0.008 }); if (o.rails) b.box('plastic', rail, 0.03, 0.22, 0.6, sx, 0.75, 0.45, { b: 0.008 }); }
    b.solid(-0.48, 0, -1.0, 0.48, 0.66, 1.0);
    if (o.blood) k.decal('oldblood', ...b.pt(0.1, 0.656, 0.2).map((v, i) => v), 'floor', 0.6, 0.5, R(0, 3), 0.85);
    return b;
  };
  const locker = (x, z, ry) => { const b = at(k, x, F, z, ry); b.box('paint', 0xe4e8e4, 0.45, 0.82, 0.45, 0, 0.41, 0, { b: 0.012 }); b.box('wood2', 0xc8a880, 0.47, 0.03, 0.47, 0, 0.835, 0); b.box('paint', 0xd0d4d0, 0.38, 0.32, 0.01, 0, 0.34, 0.226); b.box('steel', 0xb8b8b4, 0.1, 0.02, 0.02, 0, 0.54, 0.235); b.solid(-0.23, 0, -0.23, 0.23, 0.85, 0.23); return b; };
  const visitorChair = (x, z, ry) => {   // padded vinyl armchair; the seat's front edge open so a sitter can sit
    const b = at(k, x, F, z, ry);
    b.box('vinyl', 0x2a5a6a, 0.52, 0.1, 0.5, 0, 0.42, 0, { b: 0.03 }); b.box('vinyl', 0x2a5a6a, 0.52, 0.55, 0.1, 0, 0.72, -0.24, { rx: 0.1, b: 0.03 });
    for (const s of [-1, 1]) { b.box('wood2', 0xb89060, 0.06, 0.05, 0.5, s * 0.28, 0.62, 0); b.box('steel', 0x8a8e92, 0.03, 0.6, 0.03, s * 0.27, 0.3, -0.2); b.box('steel', 0x8a8e92, 0.03, 0.42, 0.03, s * 0.27, 0.21, 0.2); }
    b.solid(-0.3, 0, -0.32, 0.3, 1.0, -0.18);
  };
  const ivPole = (x, z, bags = 1) => { k.det.cyl('steel', 0xc8ccd0, 0.012, 1.95, { x, y: F, z, seg: 8 }); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; k.det.box('steel', 0x8a8e92, 0.28, 0.02, 0.025, { x: x + Math.cos(a) * 0.14, y: F + 0.06, z: z + Math.sin(a) * 0.14, ry: -a }); } k.det.torus('steel', 0xc8ccd0, 0.06, 0.006, { x, y: F + 1.95, z, rx: HP, ts: 10 }); for (let i = 0; i < bags; i++) { k.det.box('plastic', 0xe8f0f4, 0.12, 0.2, 0.03, { x: x + (i ? -0.08 : 0.08), y: F + 1.8, z, b: 0.01 }); k.det.tube('plastic', 0xe8f0f4, [[x + (i ? -0.08 : 0.08), F + 1.69, z], [x + 0.1, F + 1.3, z + 0.1], [x + 0.25, F + 0.9, z + 0.25]], 0.003, { seg: 3, n: 6 }); } k.solid(x - 0.06, F, z - 0.06, x + 0.06, F + 1.9, z + 0.06, { shadow: false }); };
  const monitor = (x, y, z, face, ry) => { const b = at(k, x, y, z, ry); b.box('plastic', 0xd8dad8, 0.36, 0.27, 0.08, 0, 0, 0, { b: 0.02 }); b.box('steel', 0x8a8e92, 0.04, 0.04, 0.3, 0, -0.02, -0.18); glow('ecg', ...b.pt(0, 0.01, 0.042), face, 0.3, 0.19); b.lamp(0, 0, 0.3, 0x40ff90, 0.12, 1.6); };
  const headwall = (x, z, ry) => { const b = at(k, x, F, z, ry); b.box('paint', 0xe8ecec, 1.4, 0.24, 0.08, 0, 1.55, 0, { b: 0.01 }); for (const [i, c] of [[-0.45, 0x2a7a3a], [-0.25, 0xf2f2f0], [0.3, 0xe8c020]].entries()) b.cyl('plastic', c[1], 0.03, 0.03, c[0], 1.55, 0.05, { rx: HP, seg: 10 }); b.box('plastic', 0xf4f4f0, 0.08, 0.05, 0.05, 0.5, 1.6, 0.05); };
  const track = (x0, z0, x1, z1, y = F + H - 0.08) => { const ax = Math.abs(z1 - z0) < 1e-6; k.det.box('steel', 0xc8ccd0, ax ? Math.abs(x1 - x0) : 0.03, 0.03, ax ? 0.03 : Math.abs(z1 - z0), { x: (x0 + x1) / 2, y, z: (z0 + z1) / 2, b: 0.004 }); };
  const drape = (x0, z0, x1, z1, open, tint) => {   // a curtain on a straight run, pulled open to `open` (0..1) of it bunched at the start
    const L = Math.hypot(x1 - x0, z1 - z0), f = Math.max(0.12, 1 - open), ex = x0 + (x1 - x0) * f, ez = z0 + (z1 - z0) * f;
    curtain(k, x0, z0, ex, ez, F + 0.32, F + H - 0.1, tint, { pitch: open > 0.5 ? 0.06 : 0.17, deep: open > 0.5 ? 0.07 : 0.045 });
    k.det.box('fabric', 0xe8ece8, Math.abs(ex - x0) || 0.03, 0.28, Math.abs(ez - z0) || 0.03, { x: (x0 + ex) / 2, y: F + H - 0.22, z: (z0 + ez) / 2, b: 0 });   // the mesh band at the top
  };
  const cart = (x, z, ry, col = 0xc8202a, o = {}) => {   // a trolley with drawers (crash cart in red; others in blue)
    const b = at(k, x, F, z, ry); b.box('paint', col, 0.6, 0.9, 0.48, 0, 0.55, 0, { b: 0.02 }); for (let i = 0; i < 4; i++) { b.box('paint', col, 0.56, 0.18, 0.01, 0, 0.27 + i * 0.21, 0.245); b.box('plastic', 0xd8d8d8, 0.2, 0.025, 0.02, 0, 0.32 + i * 0.21, 0.255); }
    b.box('plastic', 0x3a3a3e, 0.64, 0.04, 0.52, 0, 1.02, 0, { b: 0.01 }); for (const sx of [-0.25, 0.25]) for (const sz of [-0.18, 0.18]) b.cyl('rubber', 0x1a1a1a, 0.045, 0.035, sx, 0.05, sz, { rz: HP, c: true, seg: 8 });
    if (o.defib) { b.box('plastic', 0xf2c21a, 0.34, 0.2, 0.26, 0.05, 1.14, -0.04, { b: 0.03 }); b.box('plastic', 0x1a1a1a, 0.16, 0.1, 0.01, 0.05, 1.18, 0.09); }
    b.solid(-0.32, 0, -0.26, 0.32, 1.05, 0.26); return b;
  };
  const wheelchair = (x, z, ry) => { const b = at(k, x, F, z, ry); for (const s of [-1, 1]) { b.torus('rubber', 0x1a1a1a, 0.29, 0.016, s * 0.3, 0.3, -0.05, { ry: HP, ts: 20 }); b.torus('chrome', 0xc8c8c8, 0.25, 0.006, s * 0.32, 0.3, -0.05, { ry: HP, ts: 16 }); b.cyl('rubber', 0x1a1a1a, 0.06, 0.03, s * 0.22, 0.06, 0.36, { rz: HP, c: true, seg: 8 }); b.tube('chrome', 0xc8c8c8, [[s * 0.25, 0.95, -0.25], [s * 0.25, 0.5, -0.2], [s * 0.25, 0.48, 0.3], [s * 0.22, 0.1, 0.36]], 0.011, { seg: 5, n: 10 }); } b.box('vinyl', 0x1a1a1e, 0.46, 0.03, 0.44, 0, 0.5, 0.05); b.box('vinyl', 0x1a1a1e, 0.46, 0.4, 0.02, 0, 0.72, -0.22); b.solid(-0.33, 0, -0.3, 0.33, 0.9, 0.4); };
  const gurney = (x, z, ry, o = {}) => {   // a trolley stretcher; o.bag = a body bag on it, o.sheet = someone under a sheet
    const b = at(k, x, F * (o.y0 ?? 1), z, ry);
    b.box('chrome', 0xc8ccd0, 0.62, 0.05, 1.95, 0, 0.78, 0); b.box('vinyl', 0x2a3a4a, 0.58, 0.06, 1.88, 0, 0.83, 0, { b: 0.02 });
    for (const sx of [-0.27, 0.27]) for (const sz of [-0.85, 0.85]) { b.box('chrome', 0xc8ccd0, 0.03, 0.75, 0.03, sx, 0.4, sz); b.cyl('rubber', 0x1a1a1a, 0.06, 0.04, sx, 0.06, sz, { rz: HP, c: true, seg: 8 }); }
    if (o.bag) b.loft('vinyl', 0x14161a, [[0, 0.86, -0.95, 0.04, 0.02], [0, 0.86, -0.85, 0.15, 0.09], [0, 0.86, -0.62, 0.2, 0.12], [0, 0.86, -0.3, 0.26, 0.13], [0, 0.86, 0.2, 0.24, 0.11], [0, 0.86, 0.6, 0.2, 0.09], [0, 0.86, 0.88, 0.14, 0.08], [0, 0.86, 0.96, 0.04, 0.02]], { axis: 'z', seg: 12 });
    if (o.sheet) body(b, 0.86, o.sheet);
    b.solid(-0.32, 0, -0.98, 0.32, 0.9, 0.98); return b;
  };
  // someone under a sheet, lying along local z (feet at +z), on a surface at height y
  const body = (b, y, tint = 0xe8ecea, o = {}) => {
    b.loft('fabric', tint, [[0, y, -0.95, 0.05, 0.02, 2], [0, y, -0.9, 0.11, 0.1], [0, y, -0.78, 0.12, 0.12], [0, y, -0.66, 0.1, 0.08], [0, y, -0.55, 0.26, 0.11], [0, y, -0.3, 0.27, 0.14], [0, y, -0.05, 0.24, 0.12], [0, y, 0.12, 0.26, 0.12], [0, y, 0.35, 0.24, 0.1], [0, y, 0.6, 0.2, 0.08], [0, y, 0.78, 0.18, 0.07], [0, y, 0.86, 0.2, 0.13], [0, y, 0.93, 0.19, 0.12], [0, y, 0.98, 0.1, 0.02]], { axis: 'z', seg: 14 });
    if (o.blood) k.decal('oldblood', ...b.pt(0.05, y + 0.135, -0.2), 'floor', 0.35, 0.3, R(0, 3), 0.8);
  };
  const waitChair = (x, z, ry, n) => {   // a beam of joined chairs; each seat 0.45 up
    const b = at(k, x, F, z, ry), L = n * 0.56;
    b.box('steel', 0x2a2c30, L, 0.05, 0.06, 0, 0.36, -0.05); for (const s of [-1, 1]) { b.box('steel', 0x2a2c30, 0.05, 0.36, 0.05, s * (L / 2 - 0.2), 0.18, -0.05); b.box('steel', 0x2a2c30, 0.05, 0.03, 0.5, s * (L / 2 - 0.2), 0.015, -0.05); }
    for (let i = 0; i < n; i++) { const lx = -L / 2 + 0.28 + i * 0.56; b.box('plastic', [0x2a5a7a, 0x2a5a7a, 0x6a2a2a][(i + Math.round(x)) % 3 === 2 ? 2 : 0], 0.48, 0.05, 0.44, lx, 0.43, 0.0, { b: 0.02 }); b.box('plastic', 0x2a5a7a, 0.48, 0.42, 0.04, lx, 0.68, -0.22, { rx: 0.12, b: 0.015 }); }
    b.solid(-L / 2, 0, -0.3, L / 2, 0.92, -0.18); b.solid(-L / 2, 0, -0.18, L / 2, 0.3, 0.12, { shadow: false });
  };

  // ------------------------------------------------ the emergency department (x -17.8..0, z -3..8)
  for (let i = 0; i < 5; i++) {
    const cxB = -15.2 + i * 3.4, z0 = 4.6, z1 = E - 9.85;
    const b = bed(cxB, 6.75, PI, { blood: i === 2, rails: i === 2, blanket: i === 4 ? false : i % 2 ? 0x8aa0c8 : 0xc8b4a0, sheet: i === 2 ? 0xe8e0dc : undefined });
    headwall(cxB, 7.88, PI); monitor(cxB + 0.65, F + 1.65, 7.6, '-z', PI);
    sign('bay', cxB - 1.2, F + 2.55, 7.89, '-z', 0.22, 0.22, 1, { uv: [i / 8, 0, (i + 1) / 8, 1] });
    track(cxB - 1.6, 4.6, cxB + 1.6, 4.6); if (i === 0) track(cxB - 1.6, 4.6, cxB - 1.6, 7.9); track(cxB + 1.6, 4.6, cxB + 1.6, 7.9);
    if (i < 4) drape(cxB + 1.6, 7.85, cxB + 1.6, 4.62, i === 1 ? 0.85 : 0.1, 0x8fb2ae);   // the curtain between this bay and the next
    drape(cxB - 1.58, 4.6, cxB + 1.58, 4.6, [0.8, 0.85, 0.15, 0.75, 0.9][i], 0x8fb2ae);
    if (i === 0) drape(cxB - 1.6, 7.85, cxB - 1.6, 4.62, 0.1, 0x8fb2ae);
    if (i !== 3) visitorChair(cxB + 0.95, 5.6, PI); else ivPole(cxB - 0.7, 6.0, 2);
    k.scatter(cxB - 1.4, 7.4, cxB - 0.6, 7.8, { h_kidney: 1, h_gloves: 1, h_pills: 1 }, 1, { y: F, pad: 0.05 });
  }
  k.decal('oldblood', -8.4, F + 0.003, 5.2, 'floor', 1.2, 0.9, 0.6, 0.8); k.decal('hand', -8.0, F + 0.004, 4.4, 'floor', 0.4, 0.4, 2.1, 0.7);
  // the nurses' station: an island, high counter round the outside, desks inside
  { const x0 = -11.6, x1 = -5.4, z0 = -0.3, z1 = 2.4, Y = F;
    for (const [a, b2, c, d2] of [[x0, z0, x1, z0 + 0.4], [x0, z0, x0 + 0.4, z1], [x1 - 0.4, z0, x1, z1]]) { k.box(a, Y, b2, c, Y + 1.08, d2, 'h_wall', { tint: [0.62, 0.74, 0.76] }); k.det.box('wood2', 0xd8b890, c - a + 0.1, 0.04, d2 - b2 + 0.12, { x: (a + c) / 2, y: Y + 1.1, z: (b2 + d2) / 2, b: 0.006 }); }
    k.det.box('wood2', 0xc8a880, x1 - x0 - 0.9, 0.04, 0.7, { x: (x0 + x1) / 2, y: Y + 0.74, z: z0 + 0.75, b: 0.006 }); k.solid(x0 + 0.4, Y, z0 + 0.4, x1 - 0.4, Y + 0.76, z0 + 1.1);
    for (const x of [-10.4, -8.5, -6.6]) { k.det.box('plastic', 0x1a1c20, 0.5, 0.32, 0.04, { x, y: Y + 1.02, z: z0 + 0.62, b: 0.006 }); k.det.box('plastic', 0x1a1c20, 0.05, 0.2, 0.05, { x, y: Y + 0.86, z: z0 + 0.6 }); glow('screen', x, Y + 1.02, z0 + 0.645, '+z', 0.46, 0.28, 0.95); k.lamp(x, Y + 1.0, z0 + 1.0, 0x9ac8e8, 0.25, 2.2); }
    k.scatter(x0 + 0.5, z0 + 0.45, x1 - 0.5, z0 + 1.05, { h_clipboard: 2, mug: 2, h_pills: 1, book: 1, magazine: 1 }, 6, { y: Y + 0.76, pad: 0.03 });
    k.scatter(x0 + 0.05, z0 + 0.05, x1 - 0.05, z0 + 0.35, { h_clipboard: 1, h_gloves: 1, mug: 1 }, 3, { y: Y + 1.12, pad: 0.03 });
    for (const x of [-10.0, -7.4]) k.place('stool', x, Y, z0 + 1.6, R(0, 3));
    k.place('filecab', x0 + 0.45, Y, z1 - 0.35, HP); }
  cart(-15.6, -1.6, 0, 0xc8202a, { defib: true }); cart(-3.6, 1.0, -HP, 0x2a5a9a);
  gurney(-15.4, 1.4, HP + 0.12, { sheet: false }); wheelchair(-1.2, -1.8, 0.6); wheelchair(-16.9, -2.3, 2.6); ivPole(-12.8, 2.8, 1);
  glow('xray', -0.115, F + 1.6, -1.2, '-x', 0.36, 0.45, 0.85); k.lamp(-0.6, F + 1.6, -1.2, 0xd8e8ff, 0.4, 2.4);
  k.det.box('paint', 0xf2f2f0, 0.03, 0.5, 0.4, { x: -0.095, y: F + 1.6, z: -1.2 });
  sign('clock', -9.0, F + 2.55, 7.88, '-z', 0.3, 0.3); k.det.cyl('plastic', 0x1a1a1a, 0.16, 0.04, { x: -9.0, y: F + 2.55, z: 7.92, rx: HP, c: true, seg: 18 });
  k.scatter(-14, 3.4, -2, 4.4, { h_saline: 1, h_clipboard: 1, h_wetsign: 1, bin: 1 }, 3, { y: F, pad: 0.3 });
  k.place('extinguisher', -17.5, F, -2.6, HP); k.place('trashcan', -4.6, F, -2.5, 0.2);
  k.decal('grime', -9, F + 0.003, 2.4, 'floor', 14, 8, 0, 0.3); k.decal('water', -16.8, F + 0.003, 2.6, 'floor', 2.2, 2.6, 0.2, 0.7); k.decal('mud', -16.2, F + 0.004, 3.0, 'floor', 0.8, 0.8, 1.2, 0.6);

  // ------------------------------------------------ the corridor (z -7..-3)
  for (const z of [-6.86, -3.14]) k.det.box('wood2', 0xb89a70, 35.4, 0.06, 0.05, { x: 0, y: F + 0.9, z, b: 0.01 });   // handrails
  gurney(6.0, -3.6, HP, {}); wheelchair(-1.8, -6.5, -0.8); cart(12.4, -6.55, PI, 0x6a8ab8);
  k.place('bucket', 2.2, F, -6.4, 0); k.place('h_wetsign', 2.9, F, -5.6, 0.7); k.decal('water', 2.4, F + 0.003, -5.8, 'floor', 1.8, 1.4, 0.3, 0.9);
  for (const x of [14.2, 16.4]) { k.det.box('steel', 0xa8aeb0, 1.0, 2.15, 0.03, { x, y: F + 1.075, z: -3.11, b: 0.004 }); k.det.box('steel', 0x6a7074, 0.01, 2.15, 0.034, { x, y: F + 1.075, z: -3.11 }); k.det.box('plastic', 0x1a1a1a, 0.06, 0.12, 0.02, { x: x + 0.65, y: F + 1.1, z: -3.13 }); k.det.sphere('plain', 0xff8a30, 0.012, { x: x + 0.65, y: F + 1.12, z: -3.15, glow: 2 }); }
  k.place('extinguisher', 0.6, F, -6.75, 0); k.place('trashcan', -16.8, F, -6.6, 0);
  k.decal('grime', 0, F + 0.003, -5, 'floor', 34, 3.4, 0, 0.35);

  // ------------------------------------------------ theatre 2 (x -17.8..-9, z -17.8..-7)
  { const tx = -13.4, tz = -12.4, Y = F;
    // the table: column, base, a padded top with arm boards, a green drape with blood on it
    k.det.box('steel', 0x8a9094, 0.7, 0.1, 1.0, { x: tx, y: Y + 0.05, z: tz, b: 0.02 }); k.det.cyl('steel', 0xb8bcc0, 0.11, 0.7, { x: tx, y: Y + 0.1, z: tz, seg: 14 });
    k.det.box('vinyl', 0x1a1c20, 0.56, 0.1, 2.0, { x: tx, y: Y + 0.88, z: tz, b: 0.03 }); k.det.box('chrome', 0xc8ccd0, 0.6, 0.03, 2.02, { x: tx, y: Y + 0.82, z: tz });
    for (const s of [-1, 1]) k.det.box('vinyl', 0x1a1c20, 0.62, 0.05, 0.16, { x: tx + s * 0.55, y: Y + 0.9, z: tz - 0.4, b: 0.02 });
    k.det.box('fabric', 0x3a6a5a, 1.2, 0.02, 1.4, { x: tx, y: Y + 0.94, z: tz + 0.15, b: 0.01, rz: 0.02 }); for (const s of [-1, 1]) k.det.box('fabric', 0x3a6a5a, 0.02, 0.6, 1.4, { x: tx + s * 0.6, y: Y + 0.64, z: tz + 0.15 });
    k.decal('oldblood', tx + 0.1, Y + 0.955, tz - 0.1, 'floor', 0.6, 0.5, 0.5, 0.9); k.decal('oldblood', tx - 0.4, Y + 0.004, tz + 0.5, 'floor', 1.3, 1.0, 1.2, 0.85); k.decal('oldblood', tx + 0.7, Y + 0.004, tz - 0.6, 'floor', 0.5, 0.4, 2.2, 0.7);
    k.solid(tx - 0.32, Y, tz - 1.0, tx + 0.32, Y + 0.95, tz + 1.0);
    // the lamps: a ceiling hub, two arms, two big domes (one lit and aimed at the table)
    const hub = [tx, CH, tz]; k.det.cyl('paint', 0xe8eaea, 0.16, 0.2, { x: tx, y: CH - 0.2, z: tz, seg: 16 });
    for (const [dx, dz, on] of [[0.55, -0.35, true], [-0.7, 0.5, false]]) {
      const lx = tx + dx, lz = tz + dz, ly = Y + 2.05, mid = [tx + dx * 0.4, CH - 0.55, tz + dz * 0.4];
      k.det.tube('paint', 0xe8eaea, [[tx, CH - 0.18, tz], mid, [lx, ly + 0.3, lz]], 0.035, { seg: 8, n: 10 });
      k.det.lathe('paint', 0xeef0f0, [[0.05, 0.3], [0.12, 0.28], [0.36, 0.1], [0.4, 0.04], [0.4, 0], [0.34, 0], [0.12, 0.2], [0.05, 0.22]], { seg: 22, x: lx, y: ly, z: lz });
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, rr = i ? 0.2 : 0; k.det.sphere('plain', on ? 0xfffef4 : 0xb8bcbc, 0.05, { x: lx + Math.cos(a) * rr, y: ly + 0.02, z: lz + Math.sin(a) * rr, ws: 8, hs: 4, t1: HP, rx: PI, glow: on ? 4 : 0 }); }
      if (on) { k.lamp(lx, ly - 0.15, lz, 0xfff8ec, 5.5, 6); k.halo(lx, ly - 0.02, lz, 0xfff8ec, 0.6); }
    }
    // Mayo stand and the back table with instruments on it
    k.det.box('chrome', 0xdfe4e8, 0.5, 0.02, 0.36, { x: tx + 1.0, y: Y + 1.15, z: tz - 0.3 }); k.det.cyl('chrome', 0xc8ccd0, 0.015, 1.14, { x: tx + 1.0, y: Y, z: tz - 0.48, seg: 8 }); k.det.box('chrome', 0xc8ccd0, 0.5, 0.03, 0.5, { x: tx + 1.0, y: Y + 0.02, z: tz - 0.5 });
    k.scatter(tx + 0.78, tz - 0.46, tx + 1.22, tz - 0.14, { h_scalpel: 2, h_forceps: 2 }, 3, { y: Y + 1.16, pad: 0.01 });
    k.det.box('chrome', 0xdfe4e8, 1.4, 0.03, 0.6, { x: -15.9, y: Y + 0.9, z: -9.0, b: 0.005 }); k.det.box('chrome', 0xc8ccd0, 1.3, 0.02, 0.5, { x: -15.9, y: Y + 0.3, z: -9.0 }); for (const sx of [-0.65, 0.65]) for (const sz of [-0.25, 0.25]) k.det.box('chrome', 0xc8ccd0, 0.025, 0.9, 0.025, { x: -15.9 + sx, y: Y + 0.45, z: -9.0 + sz });
    k.det.box('fabric', 0x3a6a8a, 1.3, 0.01, 0.55, { x: -15.9, y: Y + 0.92, z: -9.0 }); k.solid(-16.6, Y, -9.3, -15.2, Y + 0.92, -8.7);
    k.scatter(-16.5, -9.25, -15.3, -8.75, { h_scalpel: 2, h_forceps: 2, h_kidney: 1, h_bonesaw: 1, h_gloves: 1 }, 6, { y: Y + 0.93, pad: 0.01 });
    // the anaesthetic machine, its monitor, the kick bucket, suction, the film viewer
    { const b = at(k, -15.0, Y, -13.9, HP); b.box('plastic', 0xc8ccc8, 0.7, 1.2, 0.6, 0, 0.7, 0, { b: 0.02 }); b.box('plastic', 0x6a7074, 0.72, 0.08, 0.62, 0, 0.08, 0); b.box('plastic', 0x2a2c30, 0.5, 0.36, 0.06, 0, 1.55, 0.1, { b: 0.02 }); glow('ecg', ...b.pt(0, 1.55, 0.135), '+x', 0.44, 0.28); b.lamp(0, 1.5, 0.5, 0x40ff90, 0.2, 2);
      for (let i = 0; i < 3; i++) b.cyl('chrome', 0xd8dcd8, 0.04, 0.04, -0.2 + i * 0.2, 1.0, 0.31, { rx: HP, seg: 10 }); b.tube('rubber', 0x2a6a9a, [[0.2, 1.1, 0.3], [0.5, 1.2, 0.8], [0.6, 1.0, 1.4]], 0.016, { seg: 6, n: 10 }); b.solid(-0.36, 0, -0.31, 0.36, 1.4, 0.31); }
    k.det.lathe('chrome', 0xd8dcd8, [[0, 0], [0.16, 0], [0.19, 0.3], [0.2, 0.32], [0, 0.32]], { seg: 16, x: -12.2, y: Y, z: -10.6 }); k.decal('oldblood', -12.2, Y + 0.305, -10.6, 'floor', 0.3, 0.3, 0, 0.9);
    glow('xray', -17.684, Y + 1.7, -11.24, '+x', 0.42, 0.52, 0.9); glow('xray', -17.684, Y + 1.7, -11.76, '+x', 0.42, 0.52, 0.55, { flip: true }); k.det.box('paint', 0xf2f2f0, 0.03, 0.66, 1.1, { x: -17.7, y: Y + 1.7, z: -11.5 }); k.lamp(-17.2, Y + 1.7, -11.5, 0xd8e8ff, 0.35, 2.4);
    ivPole(-12.4, -13.8, 2); k.place('trashcan', -9.5, Y, -16.9, 0); k.place('h_o2', -17.3, Y, -16.6, 0, {}); k.place('h_o2', -17.0, Y, -16.9, 0.4, {});
    k.decal('drain', tx, Y + 0.003, tz + 2.2, 'floor', 0.4, 0.4, 0, 0.8);
  }
  // the scrub room (x -9..-4): the trough sink with knee taps, gowns and gloves on shelves
  { const Y = F; k.det.box('chrome', 0xd8dcd8, 0.6, 0.35, 2.6, { x: -8.6, y: Y + 0.78, z: -13.6, b: 0.02 }); k.solid(-8.95, Y, -14.9, -8.3, Y + 0.96, -12.3);
    for (const z of [-14.5, -13.6, -12.7]) { k.det.tube('chrome', 0xe8ecf0, [[-8.92, Y + 1.25, z], [-8.75, Y + 1.32, z], [-8.62, Y + 1.18, z]], 0.012, { seg: 6, n: 6 }); k.det.box('chrome', 0xc8ccd0, 0.06, 0.16, 0.12, { x: -8.4, y: Y + 0.45, z }); }
    const sh = k.place('metalshelf', -4.1, Y, -16.0, -HP, { back: true }); k.fillShelf(sh, { h_gloves: 3, boxS: 2, h_saline: 2, h_pills: 1 }, 0.85);
    const sh2 = k.place('metalshelf', -4.1, Y, -9.0, -HP, { back: true }); k.fillShelf(sh2, { h_gloves: 2, boxS: 2, filebox: 1, h_saline: 1 }, 0.8);
    k.place('trashcan', -6.0, Y, -7.6, 0); k.decal('water', -7.9, Y + 0.003, -13.6, 'floor', 1.2, 2.2, 0, 0.8); sign('wash', -8.98, Y + 1.6, -15.8, '+x', 0.3, 0.42); }

  // ------------------------------------------------ the north ward (x -4..17.8, z -17.8..-7)
  { const beds = [[-1.6, -16.5, 0], [2.8, -16.5, 0], [7.2, -16.5, 0], [11.6, -16.5, 0], [16.0, -16.5, 0], [7.2, -8.1, PI], [11.6, -8.1, PI], [16.0, -8.1, PI]];
    beds.forEach(([x, z, ry], i) => {
      bed(x, z, ry, { blanket: [0x8aa0c8, 0x8aa0c8, 0xc8b4a0, 0x8aa0c8, 0x8aa0c8, 0xa8b49a, 0x8aa0c8, 0xc8b4a0][i], rails: i === 4 });
      const s = ry ? -1 : 1, hz = z - s * 1.05;
      locker(x + 0.85, z - s * 0.7, ry); headwall(x, ry ? -7.12 : -17.68, ry);
      if (i === 1 || i === 3) visitorChair(x + 1.15, z + s * 0.9, -HP);
      if (i === 0 || i === 6) { sign('nbm', x, F + 2.2, ry ? -7.11 : -17.69, ry ? '-z' : '+z', 0.36, 0.13); }
      // the curtain track round each bed, the curtain pulled back to the wall (one drawn round the bed with the lamp on)
      const zf = z + s * 1.25; track(x - 1.35, zf, x + 1.35, zf); track(x - 1.35, hz, x - 1.35, zf); track(x + 1.35, hz, x + 1.35, zf);
      if (i === 2) { drape(x - 1.35, hz + s * 0.02, x - 1.35, zf, 0.05, 0x9aaab8); drape(x - 1.33, zf, x + 1.33, zf, 0.08, 0x9aaab8); drape(x + 1.35, zf, x + 1.35, hz + s * 0.02, 0.6, 0x9aaab8); }
      else { drape(x - 1.35, hz + s * 0.02, x - 1.35, zf, 0.82, 0x9aaab8); drape(x + 1.35, hz + s * 0.02, x + 1.35, zf, 0.86, 0x9aaab8); }
      // reading lamps over beds 3 and 7
      if (i === 2 || i === 6) { const ly = F + 1.85, lz = (ry ? -7.12 : -17.68) + s * 0.25; k.det.box('paint', 0xe8eae8, 0.25, 0.08, 0.16, { x: x - 0.4, y: ly, z: lz, b: 0.02 }); k.det.box('plain', 0xfff0d0, 0.2, 0.01, 0.1, { x: x - 0.4, y: ly - 0.045, z: lz, glow: 3 }); k.lamp(x - 0.4, ly - 0.2, lz + s * 0.3, 0xffd8a0, 1.2, 4.5); k.halo(x - 0.4, ly - 0.06, lz, 0xffd8a0, 0.3); }
      k.scatter(x + 0.65, z - s * 0.92, x + 1.05, z - s * 0.48, { mug: 1, h_pills: 1, book: 1, magazine: 1, h_jar: 0 }, 2, { y: F + 0.85, pad: 0.02 });
    });
    ivPole(3.6, -16.0, 1); ivPole(15.2, -15.8, 2); k.place('h_o2', 17.2, F, -14.6, 0); k.place('h_bedpan', 12.6, F, -14.9, 0.3);
    // the nurses' desk by the door
    { const b = at(k, 4.8, F, -9.0, 0); b.box('wood2', 0xc8a880, 1.6, 0.04, 0.7, 0, 0.74, 0, { b: 0.006 }); b.box('paint', 0xd8dcd8, 0.45, 0.72, 0.66, -0.55, 0.36, 0); b.box('paint', 0xd8dcd8, 0.04, 0.72, 0.66, 0.78, 0.36, 0); b.solid(-0.8, 0, -0.35, 0.8, 0.76, 0.35);
      b.box('paint', 0x2a2c30, 0.12, 0.3, 0.12, 0.45, 0.91, -0.18, { b: 0.01 }); b.box('paint', 0x2a2c30, 0.22, 0.1, 0.16, 0.45, 1.08, -0.1, { rx: 0.5, b: 0.01 }); b.box('plain', 0xffe0b0, 0.18, 0.005, 0.12, 0.45, 1.03, -0.07, { glow: 2.6, rx: 0.5 }); b.lamp(0.4, 0.95, 0.1, 0xffd8a0, 1.0, 4);
      b.box('plastic', 0x1a1c20, 0.48, 0.3, 0.04, -0.25, 1.0, -0.25, { b: 0.006 }); glow('screen', ...b.pt(-0.25, 1.0, -0.228), '+z', 0.44, 0.26, 0.8); k.scatter(3.4, -9.3, 5.4, -8.75, { h_clipboard: 2, mug: 1, h_pills: 1 }, 3, { y: F + 0.76, pad: 0.03 }); }
    k.place('chair', 4.6, F, -8.2, PI + 0.4); k.place('trashcan', 6.2, F, -7.5, 0); wheelchair(-3.0, -8.2, 2.2);
    k.decal('grime', 7, F + 0.003, -12.4, 'floor', 20, 3.6, 0, 0.3);
  }

  // ------------------------------------------------ reception and the waiting room (x 0..17.8, z -3..8)
  { const Y = F;
    k.box(1.2, Y, -1.25, 7.8, Y + 1.1, -0.85, 'h_wall', { tint: [0.6, 0.7, 0.78] }); k.det.box('wood2', 0xd8b890, 6.7, 0.04, 0.55, { x: 4.5, y: Y + 1.12, z: -1.0, b: 0.006 });
    k.det.box('wood2', 0xc8a880, 6.4, 0.04, 0.7, { x: 4.5, y: Y + 0.74, z: -1.7, b: 0.006 }); k.solid(1.4, Y, -2.05, 7.6, Y + 0.76, -1.35); k.box(7.8, Y, -2.9, 8.0, Y + 1.1, -0.85, 'h_wall', { tint: [0.6, 0.7, 0.78] });
    for (const x of [2.2, 4.4, 6.6]) { k.det.box('glass', 0xc8dce4, 2.0, 0.9, 0.01, { x, y: Y + 1.62, z: -0.9 }); k.det.box('steel', 0xb8bcc0, 0.04, 0.95, 0.05, { x: x + 1.0, y: Y + 1.62, z: -0.9 }); panes.push({ x, y: Y + 1.62, z: -0.9, face: '+z', w: 2.0, h: 0.9 }); }
    k.solid(1.2, Y + 1.1, -0.95, 7.8, Y + 2.1, -0.85, { shadow: false });
    for (const x of [2.6, 6.2]) { k.det.box('plastic', 0x1a1c20, 0.5, 0.32, 0.04, { x, y: Y + 1.02, z: -1.9, b: 0.006 }); glow('screen', x, Y + 1.02, -1.877, '+z', 0.46, 0.28, 0.85); }
    k.scatter(1.8, -2.0, 7.2, -1.4, { h_clipboard: 2, mug: 1, book: 1, magazine: 2 }, 5, { y: Y + 0.76, pad: 0.03 }); k.scatter(1.6, -1.2, 7.4, -0.9, { h_clipboard: 1, h_pills: 1 }, 2, { y: Y + 1.14, pad: 0.03 });
    k.place('chair', 2.6, Y, -2.45, 0.3); k.place('filecab', 0.42, Y, -2.5, HP, { back: false });
    // the waiting chairs, the TV on the wall, the vending machines, a low table of magazines
    waitChair(6.6, 3.2, 0, 7); waitChair(6.6, 5.4, 0, 7); waitChair(16.9, 1.8, -HP, 4);
    { const b = at(k, 7.0, Y, 7.75, PI); b.box('wood2', 0x6a4a30, 1.2, 0.04, 0.4, 0, 1.78, 0.2); b.box('steel', 0x3a3a3a, 0.06, 0.3, 0.3, 0, 1.6, 0.05); } k.place('tv', 7.0, Y + 1.8, 7.55, PI);
    for (const z of [0.0, 1.0]) { const b = at(k, 0.46, Y, z, HP); b.box('paint', 0x1a2a4a, 0.92, 1.85, 0.8, 0, 0.925, 0, { b: 0.02 }); glow('vend', ...b.pt(0, 1.0, 0.405), '+x', 0.82, 1.48, 0.9); b.lamp(0, 1.0, 0.8, 0xc8d8ff, 0.5, 3); b.solid(-0.46, 0, -0.4, 0.46, 1.85, 0.4); }
    { const b = at(k, 11.0, Y, 4.6, 0); b.box('wood2', 0xb89060, 1.2, 0.04, 0.6, 0, 0.42, 0); for (const sx of [-0.55, 0.55]) for (const sz of [-0.25, 0.25]) b.box('steel', 0x2a2a2a, 0.03, 0.4, 0.03, sx, 0.2, sz); b.solid(-0.6, 0, -0.3, 0.6, 0.44, 0.3); k.scatter(10.5, 4.35, 11.5, 4.85, { magazine: 4, mug: 1 }, 4, { y: Y + 0.44, pad: 0.01 }); }
    k.place('trashcan', 12.5, Y, 7.5, 0); k.place('trashcan', 1.0, Y, 7.4, 0); k.place('extinguisher', 17.5, Y, 4.0, -HP);
    for (let i = 0; i < 4; i++) k.det.box('rubber', 0x2a2c2a, 1.8, 0.01, 1.2, { x: 16.6, y: Y + 0.005, z: -0.4 + (i - 1.5) * 0.002, b: 0 });
    k.decal('mud', 16.2, Y + 0.004, -0.2, 'floor', 1.4, 1.2, 0.4, 0.6); k.decal('grime', 8, Y + 0.003, 2.4, 'floor', 14, 8, 0, 0.3);
  }

  // ------------------------------------------------ the basement: the stores (x -4..12.8, z 8..14.2)
  { for (const x of [-3.4, -0.4, 2.6]) { const s = k.place('metalshelf', x, 0, 8.25, 0, { back: true }); k.fillShelf(s, { boxL: 2, boxM: 3, boxS: 2, filebox: 2, h_gloves: 1, h_saline: 2 }, 0.85); }
    for (const x of [6.2, 9.2]) { const s = k.place('metalshelf', x, 0, 8.25, 0, { back: true }); k.fillShelf(s, { boxM: 2, bin: 2, h_o2: 1, bucket: 1, h_wetsign: 1, filebox: 1 }, 0.8); }
    for (const [x, z, ry] of [[1.0, 12.0, 0.2], [4.0, 11.4, -0.1]]) { const b = at(k, x, 0, z, ry); b.box('galv', 0xb8bcc0, 0.8, 1.4, 1.3, 0, 0.75, 0, { b: 0.01 }); b.box('fabric', 0xe8ece8, 0.75, 0.3, 1.2, 0, 1.4, 0, { b: 0.05 }); for (const sx of [-0.35, 0.35]) for (const sz of [-0.55, 0.55]) b.cyl('rubber', 0x1a1a1a, 0.05, 0.04, sx, 0.05, sz, { rz: HP, c: true, seg: 8 }); b.solid(-0.4, 0, -0.65, 0.4, 1.5, 0.65); }
    k.place('boiler', 11.6, 0, 12.6, -HP); k.pipe([[11.6, 2.0, 12.6], [11.6, BC - 0.15, 12.6], [-4, BC - 0.15, 12.6]], 0.05, 'galv'); k.pipe([[12.4, 2.4, 9.0], [12.4, BC - 0.3, 9.0], [-4, BC - 0.3, 9.0]], 0.04, 'copper');
    gurney(7.6, 9.8, HP + 0.1, { y0: 0 }); k.scatter(-3.5, 9.6, 10.5, 13.8, { boxL: 2, boxM: 2, h_o2: 2, bucket: 1, trashbag: 2 }, 8, { pad: 0.25 });
    k.decal('water', 6.0, 0.003, 12.6, 'floor', 2.2, 1.6, 0.4, 0.8); k.decal('grime', 4, 0.003, 11, 'floor', 16, 6, 0, 0.45); k.decal('rustdrip', 12.7, 2.2, 10.0, '-x', 0.5, 1.2);
  }
  // the basement corridor (x -4..12.8, z 14.2..17.8): pipes, a laundry cage, a body bag waiting its turn
  { k.pipe([[-4, BC - 0.2, 17.5], [12.8, BC - 0.2, 17.5]], 0.07, 'iron'); k.pipe([[-4, BC - 0.38, 17.55], [12.8, BC - 0.38, 17.55]], 0.03, 'red'); k.pipe([[-4, BC - 0.15, 14.5], [12.8, BC - 0.15, 14.5]], 0.045, 'galv');
    for (let x = -3; x < 12.8; x += 2.2) k.det.box('steel', 0x6a6e70, 0.04, 0.22, 0.4, { x, y: BC - 0.12, z: 17.45 });
    gurney(3.8, 16.4, HP, { y0: 0, bag: true }); gurney(-2.2, 15.4, HP - 0.1, { y0: 0 });
    { const b = at(k, 9.6, 0, 16.4, 0); b.box('galv', 0x9aa0a4, 1.0, 1.5, 0.7, 0, 0.8, 0, { b: 0.006 }); b.box('fabric', 0xc8ccc8, 0.95, 0.5, 0.65, 0, 1.3, 0, { b: 0.08 }); b.solid(-0.5, 0, -0.35, 0.5, 1.55, 0.35); }
    k.scatter(-3.4, 14.6, 11.8, 17.4, { trashbag: 2, h_o2: 1, bucket: 1, boxM: 1 }, 4, { pad: 0.3 });
    k.decal('water', 6.0, 0.003, 16.0, 'floor', 2.4, 1.4, 1.2, 0.9); k.decal('drain', 1.2, 0.003, 16.0, 'floor', 0.4, 0.4, 0, 0.9); k.decal('grime', 4, 0.003, 16, 'floor', 17, 3.4, 0, 0.55); k.decal('mould', 12.75, 0.5, 17.0, '-x', 1.4, 0.8); k.decal('damp', -3.9, 0.6, 16.6, '+x', 1.6, 1.0);
  }
  // the mortuary (x -17.8..-4, z 8..17.8)
  { // the cold drawers: three high, eight across, steel doors with latches and tags; one pulled out with someone on its tray
    const x0 = -16.6, n = 8, dw = 0.86, dy = [0.3, 1.02, 1.74], dh = 0.66, front = 8.62;
    k.box(x0 - 0.1, 0, 8.02, x0 + n * dw + 0.1, 2.5, front, 'h_wall', { tint: [0.7, 0.72, 0.74], faces: 'Zx X'.replace(' ', '') });
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
      const x = x0 + dw * (i + 0.5), y = dy[j] + dh / 2, out = i === 5 && j === 1;
      if (out) continue;
      k.det.box('steel', 0xc8ccd0, dw - 0.04, dh - 0.04, 0.04, { x, y, z: front + 0.02, b: 0.006 }); k.det.box('chrome', 0xe8ecf0, 0.05, 0.22, 0.05, { x: x + dw / 2 - 0.12, y, z: front + 0.06, b: 0.01 });
      fx.add('lit', 'tags', x - 0.18, y + 0.2, front + 0.042, '+z', 0.14, 0.05, 0.95, { uv: [((i + j * 3) % 8) / 8, 0, ((i + j * 3) % 8 + 1) / 8, 1] });
    }
    { const i = 5, x = x0 + dw * (i + 0.5), y = dy[1]; k.det.box('steel', 0x2a2c2e, dw - 0.06, dh - 0.06, 0.02, { x, y: y + dh / 2, z: front - 0.02 }); k.det.box('chrome', 0xc8ccd0, dw - 0.12, 0.04, 1.95, { x, y: y + 0.08, z: front + 0.97 }); k.det.box('steel', 0xc8ccd0, dw - 0.04, dh - 0.04, 0.04, { x, y: y + dh / 2, z: front + 1.95 });
      body(at(k, x, 0, front + 0.98, 0), y + 0.1, 0xdfe4e4); k.solid(x - dw / 2, y, front, x + dw / 2, y + 0.4, front + 1.97); }
    k.det.box('steel', 0xa8acb0, n * dw + 0.2, 0.14, 0.05, { x: x0 + n * dw / 2, y: 2.57, z: front - 0.02 }); k.det.box('plain', 0x2a2c30, 0.3, 0.12, 0.02, { x: x0 + n * dw + 0.35, y: 1.6, z: 8.05 }); glow('ecg', x0 + n * dw + 0.35, 1.6, 8.065, '+z', 0.26, 0.1, 0.4);
    // the autopsy tables: steel, raised lips, a drain at the foot, a sink at the head, a hanging scale and a lamp over each
    for (const [tx, tz, who] of [[-13.0, 13.6, true], [-8.6, 13.6, false]]) {
      const b = at(k, tx, 0, tz, 0);
      b.box('chrome', 0xd8dce0, 0.8, 0.06, 2.3, 0, 0.88, 0, { b: 0.01 }); for (const s of [-1, 1]) b.box('chrome', 0xd8dce0, 0.04, 0.06, 2.3, s * 0.38, 0.93, 0);
      b.box('steel', 0xb8bcc0, 0.4, 0.86, 0.5, 0, 0.43, 0.7, { b: 0.01 }); b.box('steel', 0xb8bcc0, 0.3, 0.86, 0.3, 0, 0.43, -0.6, { b: 0.01 });
      b.box('chrome', 0xd8dce0, 0.7, 0.25, 0.45, 0, 0.98, -1.35, { b: 0.02 }); b.tube('chrome', 0xe8ecf0, [[0, 0.95, -1.55], [0, 1.35, -1.5], [0, 1.32, -1.3]], 0.012, { seg: 6, n: 6 });
      b.cyl('plain', 0x1a1a1a, 0.03, 0.003, 0, 0.912, 1.05, { seg: 10 });
      b.tube('steel', 0x8a8e92, [[0.5, BC, 0.4], [0.5, 2.0, 0.4]], 0.006, { seg: 3, n: 2 }); b.lathe('chrome', 0xe8ecf0, [[0, 0], [0.16, 0.0], [0.18, 0.06], [0.0, 0.06]], 0.5, 1.75, 0.4, { seg: 16 }); b.box('plastic', 0xf4f4f0, 0.16, 0.2, 0.06, 0.5, 2.1, 0.4, { b: 0.01 });
      b.lathe('paint', 0xe8eaea, [[0.04, 0.2], [0.24, 0.1], [0.28, 0], [0.24, 0], [0.04, 0.12]], 0, BC - 0.95, 0, { seg: 18 }); b.tube('steel', 0x8a8e92, [[0, BC, 0], [0, BC - 0.75, 0]], 0.012, { seg: 4, n: 2 });
      b.sphere('plain', 0xfffef0, 0.09, 0, BC - 0.95, 0, { glow: 3.2, ws: 10, hs: 6 }); b.lamp(0, BC - 1.2, 0, 0xf4f8ff, 3.0, 5);
      b.solid(-0.4, 0, -1.6, 0.4, 0.96, 1.15);
      if (who) { body(b, 0.92, 0xdfe2e0, { blood: true }); k.decal('oldblood', tx + 0.3, 0.004, tz + 1.4, 'floor', 1.0, 0.8, 0.4, 0.85); }
      else { k.decal('oldblood', tx, 0.915, tz + 0.3, 'floor', 0.5, 0.9, 0.2, 0.75); k.scatter(tx - 0.3, tz - 0.9, tx + 0.3, tz + 0.9, { h_scalpel: 1, h_forceps: 1 }, 2, { y: 0.92, pad: 0.02 }); }
      k.decal('drain', tx, 0.003, tz + 1.6, 'floor', 0.36, 0.36, 0, 0.95); k.decal('water', tx + 0.2, 0.003, tz + 1.2, 'floor', 1.6, 1.4, R(0, 3), 0.8);
    }
    // the instrument trolley, specimen shelving, the desk, a body bag on a gurney, the extractor hood
    { const b = at(k, -10.8, 0, 12.2, 0); b.box('chrome', 0xd8dce0, 0.9, 0.03, 0.5, 0, 0.9, 0); b.box('chrome', 0xd8dce0, 0.86, 0.02, 0.46, 0, 0.35, 0); for (const sx of [-0.42, 0.42]) for (const sz of [-0.22, 0.22]) b.box('chrome', 0xc8ccd0, 0.025, 0.9, 0.025, sx, 0.45, sz); b.solid(-0.45, 0, -0.25, 0.45, 0.92, 0.25);
      k.scatter(-11.2, 11.98, -10.4, 12.42, { h_bonesaw: 1, h_scalpel: 2, h_forceps: 1, h_kidney: 1, h_jar: 1 }, 5, { y: 0.915, pad: 0.01 }); }
    for (const z of [11.0, 13.6, 16.2]) { const s = k.place('metalshelf', -17.75, 0, z, HP, { back: true }); k.fillShelf(s, { h_jar: 5, h_gloves: 1, boxS: 1, filebox: 1 }, 0.8); }
    { const b = at(k, -6.0, 0, 16.9, PI); b.box('wood2', 0x8a7050, 1.4, 0.04, 0.7, 0, 0.74, 0, { b: 0.006 }); b.box('paint', 0x6a7078, 0.4, 0.72, 0.66, -0.45, 0.36, 0); b.box('paint', 0x6a7078, 0.04, 0.72, 0.66, 0.68, 0.36, 0); b.solid(-0.7, 0, -0.35, 0.7, 0.76, 0.35);
      b.box('paint', 0x2a2c30, 0.1, 0.3, 0.1, 0.45, 0.91, 0.15, { b: 0.01 }); b.box('paint', 0x2a2c30, 0.2, 0.1, 0.15, 0.45, 1.08, 0.08, { rx: -0.5, b: 0.01 }); b.box('plain', 0xfff0c8, 0.16, 0.005, 0.1, 0.45, 1.03, 0.05, { glow: 2.6, rx: -0.5 }); b.lamp(0.45, 0.95, -0.2, 0xffe0b0, 0.8, 3.5);
      k.scatter(-6.6, 16.7, -5.4, 17.1, { h_clipboard: 2, mug: 1, book: 1 }, 3, { y: 0.76, pad: 0.02 }); k.place('chair', -6.1, 0, 16.2, 0.3); sign('notice', -6.0, 1.6, 17.69, '-z', 0.9, 0.6); sign('clock', -9.0, 2.6, 17.69, '-z', 0.28, 0.28); }
    gurney(-15.8, 16.2, HP, { y0: 0, bag: true }); k.place('trashcan', -4.6, 0, 9.0, 0); k.place('bucket', -16.9, 0, 9.4, 0); k.place('h_wetsign', -11.0, 0, 15.8, 0.4);
    k.duct(-17.6, BC - 0.42, 16.4, -4.2, BC - 0.04, 17.0);
    k.decal('grime', -11, 0.003, 13, 'floor', 14, 9, 0, 0.35); k.decal('oldblood', -12.0, 0.004, 15.6, 'floor', 1.4, 0.4, 1.4, 0.55); k.decal('hand', -4.15, 1.2, 14.8, '+x', 0.3, 0.3, 0.2, 0.55);
  }
  k.finish();
  fx.build();
  glass(k, panes, [0.55, 0.66, 0.72]);
}
