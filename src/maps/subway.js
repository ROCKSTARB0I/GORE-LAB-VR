// [v70] HALLORAN ST.: a subway station after midnight. The ticket hall (token booth, turnstiles, ticket machines, the
// street stairs gated shut for the night) is up top; wide stairs go down to the uptown platform, where a two-car
// 9 train stands with its doors open. Columns down the middle between the tracks, a downtown platform across the
// way, tunnel mouths at both ends going off into the dark. You can drop down onto the track bed (the steps at the
// platform ends get you back up). Built with the map kit; signs painted in code; raised floors from raised.js.
import * as THREE from '../../vendor/three.module.js';
import { addWorldTexture } from '../mapkit.js?v=66';
import { noise2, fbm, pixels, specks, scratches, blotches } from '../props.js?v=66';
import { Atlas, FX, glass, txt, grime, stripes, HEAVY, COND, MONO, SANS, PI, TAU, HP } from './og_a.js?v=66';
import { Ground, wallAt, at, looseKind, look, hat, packer } from './raised.js?v=66';

const PLAT = 1.15, HALL = 3.75, PC = 4.75, CEIL = 8.4, HC = 7.0, TC = 4.3;   // platform, ticket hall, platform ceiling, map ceiling, hall ceiling, tunnel ceiling
const XS = 17, XT = 23.6;   // the station box ends at +-XS; the tunnels run on to +-XT
const NE = -4.0, SE = 4.0, NB = -10.3, SB = 9.5;   // platform edges and back walls
const TN = -2.45, TS = 2.45;   // track centres
const G = new Ground(), GH = G.hooks();

// ------------------------------------------------------------------ world pictures
addWorldTexture('sw_tile', 0.61, 512, (g, w, h, r) => {   // 3 x 6 in. white glazed tile in running bond, grey grout, crazing, grime
  const n = noise2(271), tw = w / 4, th = h / 8;
  pixels(g, w, h, (u, v, x, y) => {
    const row = Math.floor(y / th), off = (row & 1) * tw / 2, fx = (x + off) % tw, fy = y % th;
    if (fx < 3 || fy < 3) { const k = 118 + 26 * n(x, y, 256); return [k, k * 0.98, k * 0.92]; }
    const i = Math.floor((x + off) / tw), t = 0.95 + 0.05 * Math.sin(i * 12.9 + row * 78.2) ** 2, edge = fx < 7 || fy < 6 || fx > tw - 4 || fy > th - 3 ? 0.93 : 1, k = (226 + 12 * fbm(u, v, 5, 3, n)) * t * edge;
    return [k * 0.99, k * 0.97, k * 0.9];
  });
  g.strokeStyle = 'rgba(70,64,50,.18)'; g.lineWidth = 0.6; for (let i = 0; i < 10; i++) { let x = r() * w, y = r() * h, a = r() * TAU; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { a += (r() - 0.5) * 1.4; x += Math.cos(a) * 6; y += Math.sin(a) * 6; g.lineTo(x, y); } g.stroke(); }
  blotches(g, w, h, r, 8, 'rgba(90,76,50,A)', 10, 40, 0.12);
});
addWorldTexture('sw_plat', 2.4, 512, (g, w, h, r) => {   // platform concrete: grey, scuffed, black gum spots, stains
  const n = noise2(272);
  pixels(g, w, h, (u, v, x, y) => { const f = fbm(u, v, 4, 5, n), k = 118 + 36 * f + 10 * (n(x * 1.7, y * 1.7, 256) - 0.5); return [k, k * 0.98, k * 0.95]; });
  specks(g, w, h, r, 1800, ['#4a4844', '#8a8680', '#2a2826'], 0.6, 1.6, 0.25, 0.6);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${20 + r() * 20},${20 + r() * 18},${18 + r() * 14},${0.5 + r() * 0.4})`; g.beginPath(); g.ellipse(r() * w, r() * h, 2 + r() * 5, 2 + r() * 4, r() * 3, 0, TAU); g.fill(); }
  blotches(g, w, h, r, 14, 'rgba(40,36,30,A)', 20, 80, 0.15); scratches(g, w, h, r, 50, '#3a3834', 30, 0.18);
});
addWorldTexture('sw_steel', 1.0, 256, (g, w, h, r) => {   // a subway car's fluted stainless side
  const n = noise2(273);
  pixels(g, w, h, (u, v, x, y) => { const p = (x % 16) / 16, rib = p < 0.5 ? 0.9 + 0.18 * Math.sin(p * 2 * PI) : 0.86 + 0.04 * Math.sin(p * 2 * PI), k = (160 + 30 * fbm(u * 0.4, v * 3, 3, 3, n)) * rib; return [k * 0.97, k * 0.99, k]; });
  scratches(g, w, h, r, 30, '#6a6e72', 40, 0.25); blotches(g, w, h, r, 10, 'rgba(60,54,40,A)', 10, 50, 0.14);
});
addWorldTexture('sw_carin', 1.2, 256, (g, w, h, r) => {   // interior laminate: pale grey-beige, faint speckle, scuffs
  const n = noise2(274); pixels(g, w, h, (u, v, x, y) => { const k = 196 + 14 * fbm(u, v, 4, 3, n); return [k * 0.98, k * 0.96, k * 0.9]; });
  specks(g, w, h, r, 600, ['#8a8478', '#c8c0b0'], 0.5, 1.2, 0.2, 0.5); scratches(g, w, h, r, 30, '#6a6458', 24, 0.25);
});
addWorldTexture('sw_carfloor', 1.0, 256, (g, w, h, r) => {   // speckled rubber flooring, worn paths, grit
  const n = noise2(275); pixels(g, w, h, (u, v, x, y) => { const k = 92 + 22 * fbm(u, v, 3, 4, n); return [k * 0.96, k * 0.94, k * 0.9]; });
  specks(g, w, h, r, 3000, ['#d8d0c0', '#3a3632', '#a8a090', '#c84a2a'], 0.6, 1.4, 0.3, 0.8); blotches(g, w, h, r, 8, 'rgba(30,28,24,A)', 20, 60, 0.2);
});
addWorldTexture('sw_terrazzo', 1.2, 512, (g, w, h, r) => {   // the ticket hall: 12 in. terrazzo squares, brown-grey with chips, dark joints
  const n = noise2(276), s = w / 4;
  pixels(g, w, h, (u, v, x, y) => { const fx = x % s, fy = y % s; if (fx < 2 || fy < 2) return [52, 48, 44]; const i = Math.floor(x / s) + Math.floor(y / s), t = i & 1 ? 1 : 0.9, k = (146 + 22 * fbm(u, v, 5, 3, n)) * t; return [k, k * 0.93, k * 0.84]; });
  specks(g, w, h, r, 5000, ['#f2ead8', '#2a2622', '#8a5a3a', '#c8b898', '#5a6a6a'], 0.6, 2.2, 0.4, 0.9);
  blotches(g, w, h, r, 10, 'rgba(40,34,26,A)', 20, 70, 0.14);
});
addWorldTexture('sw_soot', 2.0, 256, (g, w, h, r) => {   // tunnel and track wall: blackened concrete, brake dust, seepage
  const n = noise2(277); pixels(g, w, h, (u, v, x, y) => { const k = 54 + 26 * fbm(u, v, 3, 5, n) - 14 * Math.max(0, n(x * 0.5, y * 3, 256) - 0.55); return [k, k * 0.96, k * 0.9]; });
  for (let i = 0; i < 14; i++) { const x = r() * w, q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(80,70,50,0)'); q.addColorStop(0.3, 'rgba(70,62,40,.25)'); q.addColorStop(1, 'rgba(60,50,30,0)'); g.fillStyle = q; g.fillRect(x, 0, 2 + r() * 6, h); }
  scratches(g, w, h, r, 20, '#24221e', 30, 0.3);
});

// ------------------------------------------------------------------ the sign atlas
const A = new Atlas(2048, 2048, 71), PK = packer(A), cell = PK.cell;
const bullet = (g, x, y, r, s = '9', col = '#d8302a') => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); txt(g, s, x, y + r * 0.06, r * 1.35, '#fff', { font: HEAVY }); };
cell('mosaic', 1024, 256, (g, w, h, r) => {   // the station's name in little tiles, with its border
  const s = 16; for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { const k = 0.88 + r() * 0.12; g.fillStyle = `rgb(${232 * k},${226 * k},${206 * k})`; g.fillRect(x + 1, y + 1, s - 2, s - 2); }
  for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { if (y < 32 || y >= h - 32 || x < 32 || x >= w - 32) { const k = 0.85 + r() * 0.15, even = ((x + y) / s) & 1; g.fillStyle = even ? `rgb(${130 * k},${40 * k},${30 * k})` : `rgb(${40 * k},${86 * k},${70 * k})`; g.fillRect(x + 1, y + 1, s - 2, s - 2); } }
  const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d'); txt(q, 'HALLORAN ST', w / 2, h / 2 + 6, 132, '#000', { font: SANS, maxW: w - 120 });
  const im = q.getImageData(0, 0, w, h).data; for (let y = 32; y < h - 32; y += s / 2) for (let x = 32; x < w - 32; x += s / 2) { if (im[((y + 4) * w + x + 4) * 4 + 3] > 100) { const k = 0.8 + r() * 0.2; g.fillStyle = `rgb(${30 * k},${32 * k},${34 * k})`; g.fillRect(x + 0.5, y + 0.5, s / 2 - 1, s / 2 - 1); } }
  g.fillStyle = 'rgba(40,30,20,.25)'; for (let i = 0; i < 30; i++) { g.beginPath(); g.ellipse(r() * w, h * (0.6 + r() * 0.4), 10 + r() * 40, 4 + r() * 10, 0, 0, TAU); g.fill(); } grime(g, w, h, r, 0.8);
});
cell('band', 512, 64, (g, w, h, r) => { g.fillStyle = '#7a2a22'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a5646'; g.fillRect(0, 10, w, h - 20); for (let x = 0; x < w; x += 32) { g.fillStyle = '#c8b070'; g.fillRect(x + 12, h / 2 - 6, 8, 12); } grime(g, w, h, r, 0.7); });
cell('uptown', 768, 192, (g, w, h, r) => { g.fillStyle = '#121416'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(0, 10, w, 3); bullet(g, 70, h / 2 + 4, 46); txt(g, 'Uptown & North Shore', 136, h * 0.42, 52, '#fff', { font: SANS, align: 'left', maxW: w - 160 }); txt(g, 'all times  ·  late nights local', 138, h * 0.76, 30, '#c8c8c8', { font: SANS, align: 'left', weight: 'normal' }); grime(g, w, h, r, 0.5); });
cell('downtown', 768, 192, (g, w, h, r) => { g.fillStyle = '#121416'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(0, 10, w, 3); bullet(g, 70, h / 2 + 4, 46); txt(g, 'Downtown & Harbor', 136, h * 0.42, 52, '#fff', { font: SANS, align: 'left', maxW: w - 160 }); txt(g, 'trains to Ferry Terminal', 138, h * 0.76, 30, '#c8c8c8', { font: SANS, align: 'left', weight: 'normal' }); grime(g, w, h, r, 0.5); });
cell('totrains', 768, 160, (g, w, h, r) => { g.fillStyle = '#121416'; g.fillRect(0, 0, w, h); txt(g, '↓', 60, h / 2, 90, '#fff', { font: HEAVY }); txt(g, 'To trains', 120, h * 0.36, 50, '#fff', { font: SANS, align: 'left' }); bullet(g, 150, h * 0.74, 22); txt(g, 'Uptown  ·  Downtown via steps at end', 186, h * 0.74, 26, '#d8d8d8', { font: SANS, align: 'left', maxW: w - 200, weight: 'normal' }); grime(g, w, h, r, 0.4); });
cell('exit', 384, 128, (g, w, h, r) => { g.fillStyle = '#121416'; g.fillRect(0, 0, w, h); txt(g, 'Exit', 30, h * 0.38, 46, '#fff', { font: SANS, align: 'left' }); txt(g, 'Halloran St & 4 Av  ·  NW corner', 30, h * 0.74, 22, '#d8d8d8', { font: SANS, align: 'left', maxW: w - 40, weight: 'normal' }); g.fillStyle = '#e8b818'; g.fillRect(w - 70, 26, 44, 44); txt(g, '↖', w - 48, 49, 40, '#121416', { font: HEAVY }); });
cell('led', 1024, 128, (g, w, h) => {   // the next-train board: amber dot matrix
  g.fillStyle = '#060402'; g.fillRect(0, 0, w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d');
  txt(q, '9  UPTOWN', 30, 40, 44, '#fff', { font: MONO, align: 'left' }); txt(q, 'STAND CLEAR · 1 min', w - 30, 40, 44, '#fff', { font: MONO, align: 'right' }); txt(q, '9  UPTOWN', 30, 94, 44, '#fff', { font: MONO, align: 'left' }); txt(q, '22 min', w - 30, 94, 44, '#fff', { font: MONO, align: 'right' });
  const im = q.getImageData(0, 0, w, h).data; for (let y = 4; y < h; y += 6) for (let x = 4; x < w; x += 6) { const on = im[(y * w + x) * 4 + 3] > 90; g.fillStyle = on ? '#ffb020' : '#1a1006'; g.beginPath(); g.arc(x, y, 2.3, 0, TAU); g.fill(); }
});
cell('closed', 512, 256, (g, w, h, r) => { g.fillStyle = '#f2f0e8'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8202a'; g.fillRect(0, 0, w, 70); txt(g, 'ENTRANCE CLOSED', w / 2, 37, 46, '#fff', { font: HEAVY }); txt(g, '12 midnight to 5 AM', w / 2, 112, 36, '#111', { font: SANS }); txt(g, 'Use entrance at Halloran St & 4 Av', w / 2, 166, 26, '#111', { font: SANS, weight: 'normal', maxW: w - 30 }); txt(g, 'BY ORDER  ·  TRANSIT AUTHORITY', w / 2, 220, 18, '#555', { font: SANS }); grime(g, w, h, r, 1.1); });
cell('noentry', 512, 192, (g, w, h, r) => { g.fillStyle = '#f2f0e8'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8202a'; g.fillRect(0, 0, w, 60); txt(g, 'NO ENTRY', w / 2, 32, 44, '#fff', { font: HEAVY }); txt(g, 'Unauthorized persons are not', w / 2, 96, 26, '#111', { font: SANS, weight: 'normal' }); txt(g, 'permitted beyond this point', w / 2, 128, 26, '#111', { font: SANS, weight: 'normal' }); stripes(g, 0, h - 26, w, 26, '#e8b818', '#151515', 18); grime(g, w, h, r, 1.0); });
cell('booth', 768, 128, (g, w, h, r) => { g.fillStyle = '#121416'; g.fillRect(0, 0, w, h); txt(g, 'Station Agent', 30, h * 0.36, 48, '#fff', { font: SANS, align: 'left' }); txt(g, 'Fare cards · Information · Lost & Found', 30, h * 0.75, 28, '#d8d8d8', { font: SANS, align: 'left', weight: 'normal', maxW: w - 40 }); });
cell('fare', 320, 448, (g, w, h, r) => { g.scale(w / 384, h / 512); w = 384; h = 512;   // a ticket machine's face
  g.fillStyle = '#1a1c20'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8b818'; g.fillRect(0, 0, w, 40); txt(g, 'FARES', w / 2, 21, 26, '#111', { font: HEAVY });
  g.fillStyle = '#0a2a4a'; g.fillRect(30, 60, w - 60, 200); g.fillStyle = '#2a6ac8'; g.fillRect(40, 70, w - 80, 34); txt(g, 'Start', w / 2, 88, 22, '#fff', { font: SANS });
  for (let i = 0; i < 4; i++) { g.fillStyle = '#e8eef8'; g.fillRect(48 + (i % 2) * 150, 120 + Math.floor(i / 2) * 64, 136, 50); txt(g, ['Single ride', 'Refill', 'New card', 'Español'][i], 116 + (i % 2) * 150, 145 + Math.floor(i / 2) * 64, 18, '#0a2a4a', { font: SANS }); }
  g.fillStyle = '#2a2c30'; g.fillRect(30, 290, w - 60, 90); g.fillStyle = '#05060a'; g.fillRect(60, 310, 90, 10); g.fillRect(w - 150, 310, 90, 40); g.fillStyle = '#3aff8a'; g.fillRect(w - 140, 320, 8, 8);
  g.fillStyle = '#05060a'; g.fillRect(60, 420, w - 120, 50); txt(g, 'TAKE CARD', w / 2, 486, 18, '#888', { font: SANS });
});
cell('map', 640, 448, (g, w, h, r) => { g.scale(w / 768, h / 512); w = 768; h = 512;   // the system map: a harbour, coloured lines, stations (made up)
  g.fillStyle = '#f2f0e6'; g.fillRect(0, 0, w, h); g.fillStyle = '#b8d0dc'; g.beginPath(); g.moveTo(0, h * 0.7); g.bezierCurveTo(w * 0.3, h * 0.6, w * 0.4, h * 0.95, w * 0.7, h * 0.82); g.lineTo(w, h * 0.9); g.lineTo(w, h); g.lineTo(0, h); g.fill();
  g.fillStyle = '#d8e4c8'; g.fillRect(w * 0.55, h * 0.2, w * 0.18, h * 0.16);
  const lines = [['#d8302a', [[60, 60], [200, 150], [330, 230], [420, 330], [520, 420]]], ['#2a7a3a', [[700, 80], [560, 160], [420, 240], [300, 330], [140, 400]]], ['#1a5ab8', [[40, 260], [200, 250], [380, 240], [560, 250], [740, 230]]], ['#f2a21a', [[380, 30], [390, 140], [380, 240], [400, 360], [470, 470]]]];
  for (const [c, pts] of lines) { g.strokeStyle = c; g.lineWidth = 9; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); for (const [x, y] of pts) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 2; g.stroke(); } }
  g.fillStyle = '#d8302a'; g.beginPath(); g.arc(330, 230, 12, 0, TAU); g.fill(); txt(g, 'YOU ARE HERE', 350, 214, 14, '#d8302a', { font: HEAVY, align: 'left' });
  txt(g, 'SUBWAY', 24, 24, 30, '#111', { font: HEAVY, align: 'left' }); g.fillStyle = 'rgba(80,60,40,.15)'; for (let i = 0; i < 12; i++) { g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 40, 6 + r() * 10, r(), 0, TAU); g.fill(); }
  g.strokeStyle = 'rgba(30,30,30,.5)'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 60, y + r() * 30 - 15); g.stroke(); }
});
const ad = (name, fn) => cell(name, 336, 448, (g, w, h, r) => { g.scale(w / 384, h / 512); w = 384; h = 512; fn(g, w, h, r); g.strokeStyle = '#1a1a1a'; g.lineWidth = 10; g.strokeRect(0, 0, w, h); grime(g, w, h, r, 0.8); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, 0, w, h * 0.3); });
ad('ad1', (g, w, h) => { g.fillStyle = '#7a1414'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2e8d0'; g.fillRect(24, 24, w - 48, h * 0.5); g.fillStyle = '#c84a3a'; g.beginPath(); g.ellipse(w / 2, h * 0.3, 110, 70, 0.2, 0, TAU); g.fill(); g.fillStyle = '#f2e0d0'; g.beginPath(); g.ellipse(w / 2 + 30, h * 0.28, 30, 18, 0.2, 0, TAU); g.fill(); txt(g, "KESSLER'S", w / 2, h * 0.64, 56, '#f2e8d0', { font: HEAVY }); txt(g, 'QUALITY MEATS SINCE 1952', w / 2, h * 0.73, 22, '#f2c86a', { font: HEAVY }); txt(g, 'Ask your butcher.', w / 2, h * 0.86, 26, '#f2e8d0', { font: SANS, weight: 'normal' }); });
ad('ad2', (g, w, h) => { g.fillStyle = '#e8f2f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#13294a'; g.fillRect(0, h * 0.62, w, h * 0.38); g.fillStyle = '#2aa8b8'; g.beginPath(); g.arc(w / 2, h * 0.3, 90, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.fillRect(w / 2 - 20, h * 0.3 - 62, 40, 124); g.fillRect(w / 2 - 62, h * 0.3 - 20, 124, 40); txt(g, 'MERCY GENERAL', w / 2, h * 0.7, 40, '#fff', { font: HEAVY }); txt(g, 'We never close.', w / 2, h * 0.8, 30, '#8ad4de', { font: SANS }); txt(g, 'Emergency care 24 / 7', w / 2, h * 0.9, 22, '#fff', { font: SANS, weight: 'normal' }); });
ad('ad3', (g, w, h) => { g.fillStyle = '#f2c21a'; g.fillRect(0, 0, w, h); txt(g, 'HURT?', w / 2, h * 0.17, 92, '#111', { font: HEAVY }); txt(g, 'ON THE JOB · ON THE ROAD', w / 2, h * 0.32, 24, '#111', { font: HEAVY, maxW: w - 30 }); txt(g, 'ON THE STAIRS', w / 2, h * 0.39, 24, '#111', { font: HEAVY }); g.fillStyle = '#111'; g.fillRect(0, h * 0.5, w, h * 0.3); txt(g, '1-800-555-0199', w / 2, h * 0.65, 44, '#f2c21a', { font: HEAVY }); txt(g, 'Feld & Okonkwo · Attorneys', w / 2, h * 0.9, 24, '#111', { font: SANS }); });
ad('ad4', (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#1a2a5a'); q.addColorStop(1, '#5a2a6a'); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect((i * 97) % w, (i * 57) % (h * 0.5), 2, 2); } txt(g, 'NIGHT', w / 2, h * 0.5, 80, '#fff', { font: HEAVY }); txt(g, 'SCHOOL', w / 2, h * 0.62, 80, '#f2c86a', { font: HEAVY }); txt(g, 'Change your life after dark.', w / 2, h * 0.76, 22, '#fff', { font: SANS }); txt(g, 'Harbor Community College', w / 2, h * 0.9, 20, '#d8c8f0', { font: SANS, weight: 'normal' }); });
ad('ad5', (g, w, h) => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); txt(g, 'IF YOU SEE', w / 2, h * 0.18, 50, '#111', { font: HEAVY }); txt(g, 'SOMETHING,', w / 2, h * 0.29, 50, '#111', { font: HEAVY }); g.fillStyle = '#1a5ab8'; g.fillRect(0, h * 0.4, w, h * 0.2); txt(g, 'SAY SOMETHING.', w / 2, h * 0.5, 44, '#fff', { font: HEAVY }); txt(g, 'Tell a police officer or station agent.', w / 2, h * 0.72, 20, '#111', { font: SANS, maxW: w - 30 }); txt(g, 'Transit Authority', w / 2, h * 0.9, 18, '#555', { font: SANS }); });
ad('ad6', (g, w, h, r) => { g.fillStyle = '#e8d8c0'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { g.save(); g.translate(60 + r() * (w - 120), 60 + r() * (h - 120)); g.rotate((r() - 0.5) * 0.4); g.fillStyle = ['#f4f2ea', '#f8f0a0', '#e8f4f8', '#f8d8d8'][i]; g.fillRect(-70, -50, 140, 100); g.fillStyle = '#333'; for (let l = 0; l < 5; l++) g.fillRect(-60, -38 + l * 16, 60 + r() * 60, 4); g.restore(); } g.fillStyle = 'rgba(20,20,20,.75)'; g.font = 'bold 60px ' + COND; g.save(); g.translate(w / 2, h / 2); g.rotate(-0.3); g.fillText('R.I.P. T', -80, 0); g.restore(); });   // a torn, tagged poster
cell('cabfront', 448, 320, (g, w, h, r) => { g.scale(w / 512, h / 384); w = 512; h = 384;   // the train's end: dark windscreen, destination box, number
  g.fillStyle = '#0a0c10'; g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, 'rgba(120,140,160,.18)'); q.addColorStop(0.5, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(80,100,120,.12)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = '#060402'; g.fillRect(w * 0.18, 18, w * 0.64, 70); txt(g, '9  UPTOWN', w / 2, 54, 46, '#ffb020', { font: MONO, glow: '#ff8a00', blur: 12 });
  bullet(g, w / 2, h * 0.6, 50);
});
cell('carad', 1024, 96, (g, w, h, r) => {   // the ad cards over a car's windows
  const cols = ['#c8302a', '#f2c21a', '#2a6ac8', '#e8e8e0', '#2a7a3a', '#5a2a6a', '#f4f4f0', '#1a1a1a'];
  for (let i = 0; i < 8; i++) { const x = i * 128; g.fillStyle = cols[i]; g.fillRect(x + 3, 3, 122, h - 6); txt(g, ['DR. ZWEIG', 'HURT?', 'LEARN ENGLISH', 'POEMS', 'GET TESTED', 'NIGHT SCHOOL', 'MERCY GEN.', 'KESSLER\'S'][i], x + 64, h * 0.4, 18, i === 1 || i === 3 || i === 6 ? '#111' : '#fff', { font: HEAVY, maxW: 116 }); txt(g, ['smile again', '555-0199', 'free classes', 'in motion', 'it\'s free', 'enrol now', 'open 24 h', 'since 1952'][i], x + 64, h * 0.72, 14, i === 1 || i === 3 || i === 6 ? '#333' : '#ddd', { font: SANS, weight: 'normal', maxW: 116 }); }
});
cell('route', 768, 96, (g, w, h) => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8302a'; g.fillRect(30, h / 2 - 4, w - 60, 8); for (let i = 0; i < 12; i++) { const x = 30 + i * (w - 60) / 11; g.fillStyle = i === 5 ? '#d8302a' : '#fff'; g.beginPath(); g.arc(x, h / 2, 9, 0, TAU); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 2; g.stroke(); txt(g, ['Ferry Term.', 'Bowline', 'Canal', 'Market', 'Grand', 'Halloran', '14 St', 'Park', 'Union', '41 St', 'Mills', 'North Shore'][i], x, i % 2 ? h * 0.82 : h * 0.18, 12, '#111', { font: COND }); } });
cell('street', 384, 384, (g, w, h, r) => { g.scale(w / 512, h / 512); w = 512; h = 512;   // the street up the stairs: wet night, a sodium lamp, a shop's shutter
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#05070c'); q.addColorStop(0.55, '#0e1218'); q.addColorStop(1, '#1a1814'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  const lq = g.createRadialGradient(w * 0.7, h * 0.18, 4, w * 0.7, h * 0.18, 260); lq.addColorStop(0, 'rgba(255,190,110,.95)'); lq.addColorStop(0.06, 'rgba(255,170,90,.45)'); lq.addColorStop(1, 'rgba(255,150,70,0)'); g.fillStyle = lq; g.fillRect(0, 0, w, h);
  g.fillStyle = '#2a2a2c'; g.fillRect(40, h * 0.35, 220, 200); for (let y = h * 0.35; y < h * 0.35 + 200; y += 8) { g.fillStyle = 'rgba(90,90,96,.6)'; g.fillRect(40, y, 220, 2); }
  for (let i = 0; i < 200; i++) { g.strokeStyle = `rgba(200,200,220,${0.04 + r() * 0.1})`; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y + 14); g.stroke(); }
});

cell('rail', 256, 128, (g, w, h, r) => { g.fillStyle = '#f2f0e8'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8b818'; g.fillRect(0, 0, w, 36); txt(g, 'DANGER', w / 2, 19, 26, '#111', { font: HEAVY }); txt(g, 'THIRD RAIL', w / 2, 62, 24, '#c8202a', { font: HEAVY }); txt(g, '625 VOLTS', w / 2, 96, 20, '#111', { font: HEAVY }); grime(g, w, h, r, 1.2); });
cell('clock', 128, 128, (g, w, h) => { g.fillStyle = '#f4f4f0'; g.beginPath(); g.arc(64, 64, 62, 0, TAU); g.fill(); g.strokeStyle = '#111'; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.lineWidth = i % 3 ? 2 : 4; g.beginPath(); g.moveTo(64 + Math.sin(a) * 50, 64 - Math.cos(a) * 50); g.lineTo(64 + Math.sin(a) * 58, 64 - Math.cos(a) * 58); g.stroke(); } g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.sin(0.35) * 30, 64 - Math.cos(0.35) * 30); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.sin(2.2) * 46, 64 - Math.cos(2.2) * 46); g.stroke(); });
cell('graffiti', 512, 256, (g, w, h, r) => { g.clearRect(0, 0, w, h); g.lineCap = 'round'; g.lineJoin = 'round'; for (const [s, x, y, c, sz] of [['KRO', 40, 120, '#c8302a', 120], ['ZEKE', 250, 170, '#1a1a1a', 80], ['7th', 380, 80, '#2a6ac8', 60]]) { g.font = `bold ${sz}px ${HEAVY}`; g.lineWidth = sz * 0.12; g.strokeStyle = '#111'; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); } g.strokeStyle = 'rgba(20,20,20,.8)'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(r() * w, r() * h); g.bezierCurveTo(r() * w, r() * h, r() * w, r() * h, r() * w, r() * h); g.stroke(); } });
PK.pack();

// ------------------------------------------------------------------ loose things of its own
const KINDS = () => {
  looseKind('sw_paper', { name: 'Newspaper', mass: 0.3 }, b => { b.box('paper', 0xe8e4d8, 0.3, 0.02, 0.4, { b: 0.004 }); b.box('paper', 0x3a3a3a, 0.26, 0.021, 0.06, { z: -0.15 }); });
  looseKind('sw_cup', { name: 'Coffee cup', mass: 0.15 }, b => { b.lathe('paper', 0xf2f0e8, [[0, 0], [0.03, 0], [0.042, 0.12], [0, 0.12]], { seg: 14 }); b.cyl('plastic', 0xf2f2f2, 0.043, 0.012, { y: 0.12, seg: 14 }); b.cyl('paper', 0x2a6ac8, 0.039, 0.04, { y: 0.05, seg: 14, r2: 0.035 }); });
  looseKind('sw_can', { name: 'Beer can', mass: 0.4 }, b => { b.cyl('chrome', 0xd8c88a, 0.033, 0.12, { seg: 14 }); b.cyl('paint', 0x1a3a7a, 0.0335, 0.07, { y: 0.025, seg: 14 }); });
  looseKind('sw_umbrella', { name: 'Umbrella', mass: 0.5 }, b => { b.loft('fabric', 0x141414, [[0, 0, -0.38, 0.005, 0.005], [0, 0, -0.33, 0.04, 0.04], [0, 0, 0.2, 0.05, 0.05], [0, 0, 0.3, 0.02, 0.02]], { axis: 'z', seg: 8 }); b.tube('plastic', 0x2a1a10, [[0, 0, 0.3], [0, 0, 0.42], [0, -0.04, 0.48], [0, -0.07, 0.44]], 0.012, { seg: 6 }); });
  looseKind('sw_bag', { name: 'Shopping bag', mass: 1.2 }, b => { b.box('paper', 0xb8946a, 0.3, 0.32, 0.16, { b: 0.01 }); b.tube('paper', 0xb8946a, [[-0.08, 0.16, 0], [-0.06, 0.26, 0], [0.06, 0.26, 0], [0.08, 0.16, 0]], 0.008, { seg: 4 }); });
};

// ------------------------------------------------------------------ the people (adults, night travellers and the agent)
function people(r) {
  const out = [], add = (role, x, z, yaw, o = {}, extra = {}) => out.push({ role, at: [x, z, yaw], opts: look(r, o), ...extra });
  add('clerk', 5.5, -20.15, PI, { shirt: 0x2a3a5a, pants: 0x1a1e2a }, { dress: d => hat(d, 'mtacap', b => { b.lathe('fabric', 0x1a2234, [[0.122, 0.05], [0.126, 0.12], [0.11, 0.15], [0, 0.155]], { seg: 18 }); b.box('plastic', 0x101010, 0.2, 0.01, 0.09, { y: 0.055, z: 0.13, rx: -0.15 }); }) });
  add('walker', 0, 0, 0, { shirt: 0x3a3a40, pants: 0x1a1a1a }, { route: [[-14.5, -6.0], [-6.0, -5.6], [6.0, -5.6], [14.5, -6.0]] });   // pacing the platform edge, looking down the tunnel
  add('phoner', 8.6, -8.2, -HP + 0.4, { shirt: 0x6a2a2a });
  add('sitter', -6.0, -9.55, 0, { shirt: 0x5a6a4a }, { sit: 'sit' }); add('sitter', 6.45, -9.55, 0, {}, { sit: 'sitchat' });
  add('chatter', -3.6, 6.6, HP + 0.3, { shirt: 0x8a7a5a }); add('chatter', -2.7, 6.9, -HP - 0.4, {});
  add('sitter', 5.2, -1.25, PI, { shirt: 0x1a1a1a }, { sit: 'sit' });   // dozing on the train
  add('sitter', 12.0, 8.95, PI, { shirt: 0x2a4a6a }, { sit: 'sitchat' });
  return out;
}

// ------------------------------------------------------------------ the def
const START = [0, -16.4, PI];
let FL = null;
const def = {
  key: 'subway', kit: true, name: 'Halloran St. Station', short: 'Subway',
  blurb: 'a subway station after midnight: the ticket hall, the stairs down, a 9 train standing with its doors open, and the tunnels going off into the dark',
  half: 24, ceil: CEIL, seed: 909,
  bg: 0x020203, fog: [0x040405, 12, 40],
  hemi: [0xd8dce0, 0x2a2824, 0.9], sun: [0xd0d8e0, 0.3],
  verb: { secs: 2.4, wet: 0.36, damp: 0.4 }, amb: 'basement',
  playerStart: START, startY: HALL, dummySpots: [], peaceful: true,
  survivalSpots: [[-12, -6.5], [-3, -8.4], [4, -6.8], [12.5, -7.6], [-14, 6.0], [1.5, 7.6], [13, 6.2], [-5, -18], [6, -16], [-7, -22], [-20, -2.4], [20, 2.4], [-8, 0], [8, 2.4], [-10, -2.5], [9, -2.45]],
  shot: { pos: [-11, PLAT + 2.3, -9.6], look: [6, PLAT + 0.6, -2.2] },
  doorStyle: { style: 'steel', tint: 0x6a7a6a },
  folkN: 10, folkFar: [16, 4],
  ...GH,
  folk() { return people(Math.random); },
  build(k) { build(k); },
  frame(t) { if (!FL) return; for (const f of FL) { const on = Math.sin(t * f.a) + Math.sin(t * f.b + f.c) * 0.7 > -0.5 || Math.sin(t * 29) > 0.7; if (on !== f.on) { f.on = on; f.m.visible = on; } } },
  clean() { FL = null; },
};
export default def;

// ------------------------------------------------------------------ building
function build(k) {
  window.lab?.BARE?.add('subway');
  G.R.length = 0; FL = [];
  KINDS();
  k.step = 0.5; k.amb = [0x6a7080, 0.09]; k.itemRef = 0.6; k.lightCell = 0.8; k.lightYs = [0.3, 1.0, PLAT + 0.3, PLAT + 1.0, PLAT + 1.8, PLAT + 2.8, HALL + 0.3, HALL + 1.2, HALL + 2.4];
  const fx = new FX(k, A), panes = [], R = (a, b) => k.rand(a, b), D = k.det;
  const sign = (c, x, y, z, face, w, h, t = 1, o) => fx.add('lit', c, x, y, z, face, w, h, t, o), glow = (c, x, y, z, face, w, h, t = 1, o) => fx.add('glow', c, x, y, z, face, w, h, t, o);
  for (const [x, z] of [...def.survivalSpots, START]) k.reserve(x, z, 0.5);

  // ------------------------------------------------ floors: the track bed (the physics floor), the platforms, the hall
  k.floor(-XT, NE, XT, SE, 'gravel', { tint: [0.34, 0.32, 0.3] });
  G.slab(k, -XS, NB, 15.8, NE, PLAT, 'sw_plat', { sides: 's', sideMat: 'sw_soot', sideTint: 0.8 });
  G.slab(k, 15.8, NB, XS, -5.3, PLAT, 'sw_plat', { sides: 's', sideMat: 'sw_soot', sideTint: 0.8 });
  G.slab(k, -15.8, SE, 15.8, SB, PLAT, 'sw_plat', { sides: 'n', sideMat: 'sw_soot', sideTint: 0.8 });
  G.slab(k, -XS, 5.3, -15.8, SB, PLAT, 'sw_plat', { sides: 'n', sideMat: 'sw_soot', sideTint: 0.8 }); G.slab(k, 15.8, 5.3, XS, SB, PLAT, 'sw_plat', { sides: 'n', sideMat: 'sw_soot', sideTint: 0.8 });
  // the steps down to the tracks at the platform ends (behind a NO ENTRY gate)
  for (const [x0, x1, z0, z1, dir] of [[15.8, XS, -5.3, NE, '-z'], [15.8, XS, SE, 5.3, '+z'], [-XS, -15.8, SE, 5.3, '+z']]) {
    G.stairs(k, x0, z0, x1, z1, dir, 0, PLAT, 'concrete', { tint: 0.6, nose: 0xd8b020 });
    const xe = x0 > 0 ? x0 : x1, zz = dir === '-z' ? z1 : z0;   // a railing on the platform side, and the gate (left open)
    D.tube('steel', 0x6a6e70, [[xe, PLAT, Math.min(z0, z1)], [xe, PLAT + 1.0, Math.min(z0, z1)], [xe, PLAT + 1.0, Math.max(z0, z1)], [xe, PLAT, Math.max(z0, z1)]], 0.022, { seg: 6, n: 12, tension: 0 });
    k.solid(xe - 0.04, PLAT, Math.min(z0, z1), xe + 0.04, PLAT + 1.05, Math.max(z0, z1), { shadow: false });
    sign('noentry', xe + (x0 > 0 ? -0.03 : 0.03), PLAT + 0.7, (z0 + z1) / 2, x0 > 0 ? '-x' : '+x', 0.6, 0.22);
  }
  G.slab(k, -9, -23.5, 9, -14.5, HALL, 'sw_terrazzo', { tint: [0.95, 0.93, 0.9] });
  G.stairs(k, -2.2, -14.5, 2.2, NB, '-z', PLAT, HALL, 'sw_terrazzo', { tint: 0.85, nose: 0xb8bcc0 });
  // ceilings: over the platforms and tracks, the hall, the tunnels (solid: nothing thrown gets lost above them)
  k.box(-XS, PC, NB, XS, CEIL, SB, 'concreteWall', { faces: 'y', tint: [0.42, 0.42, 0.4] });
  k.box(-9.2, HC, -23.7, 9.2, CEIL, -14.3, 'concreteWall', { faces: 'y', tint: [0.6, 0.6, 0.58] });
  k.box(-2.3, HC, -14.5, 2.3, CEIL, NB, 'concreteWall', { faces: 'y', tint: [0.5, 0.5, 0.48] });
  k.box(-2.2, PC, NB - 0.1, 2.2, HC, NB, 'sw_tile', { faces: 'z', collide: false, tint: 0.7 });
  for (const s of [-1, 1]) {
    const x0 = s > 0 ? XS : -XT, x1 = s > 0 ? XT : -XS;
    k.box(x0, TC, NE - 0.1, x1, CEIL, SE + 0.1, 'sw_soot', { faces: 'y', tint: 0.55 });
    k.box(s > 0 ? XS - 0.05 : -XS, TC, NE, s > 0 ? XS : -XS + 0.05, PC, SE, 'sw_soot', { faces: s > 0 ? 'x' : 'X', tint: 0.5 });   // the header over the tunnel mouth
    k.wall(x0, NE - 0.08, x1, NE - 0.08, TC, 'sw_soot', { matB: 'sw_soot', noB: true }); k.wall(x0, SE + 0.08, x1, SE + 0.08, TC, 'sw_soot', { noA: true });
    k.box(s > 0 ? XT - 0.2 : -XT, 0, NE, s > 0 ? XT : -XT + 0.2, TC, SE, 'sw_soot', { faces: s > 0 ? 'x' : 'X', tint: 0.15 });   // far off: the dark
  }

  // ------------------------------------------------ the station's walls
  const TW = (x0, z0, x1, z1, y0, h, o = {}) => wallAt(k, x0, z0, x1, z1, y0, h, 'sw_tile', { t: 0.2, trim: 0x2a4a3a, ...o });
  TW(-XS, NB, XS, NB, PLAT, PC - PLAT, { noB: true, doors: [{ at: XS, w: 4.4, h: PC - PLAT, leaf: false, trim: false }] });
  TW(-XS, SB, XS, SB, PLAT, PC - PLAT, { noA: true });
  for (const s of [-1, 1]) {
    const x = s * XS, fac = s > 0 ? { noA: true } : { noB: true };
    TW(x, NB, x, NE, PLAT, PC - PLAT, fac); TW(x, SE, x, SB, PLAT, PC - PLAT, fac);
    for (const z of s < 0 ? [-8.3, 7.0] : [7.0]) {   // the staff doors at the platform ends (locked)
      const xf = x - s * 0.11, f = s > 0 ? '-x' : '+x';
      D.box('steel', 0x4a5a4a, 0.04, 2.1, 0.95, { x: xf, y: PLAT + 1.05, z, b: 0.006 }); D.box('steel', 0x2a2c2a, 0.05, 2.18, 1.05, { x: x - s * 0.105, y: PLAT + 1.09, z, b: 0.004 });
      D.box('chrome', 0xc8ccd0, 0.06, 0.03, 0.14, { x: xf - s * 0.03, y: PLAT + 1.0, z: z + 0.3 }); sign('noentry', xf - s * 0.025, PLAT + 1.55, z, f, 0.6, 0.22);
    }
  }
  // the stair's side walls, and the ticket hall's
  k.wall(-2.3, -14.5, -2.3, NB, HC, 'sw_tile', { noB: true }); k.wall(2.3, -14.5, 2.3, NB, HC, 'sw_tile', { noA: true });
  const HW = (x0, z0, x1, z1, o = {}) => wallAt(k, x0, z0, x1, z1, HALL, HC - HALL, 'sw_tile', { t: 0.2, trim: 0x2a4a3a, ...o });
  HW(-9, -23.5, 9, -23.5, { noB: true }); HW(-9, -14.5, 9, -14.5, { noA: true, doors: [{ at: 9, w: 4.6, h: HC - HALL, leaf: false, trim: false }] });
  HW(9, -23.5, 9, -14.5, { noA: true }); HW(-9, -23.5, -9, -14.5, { noB: true, doors: [{ at: 2.0, w: 2.2, h: 2.6, leaf: false }] });
  // the colour band along the tiles (platforms and hall)
  for (const [x0, x1, z, f, y] of [[-XS + 0.2, -2.3, NB + 0.105, '+z', PC - 0.42], [2.3, XS - 0.2, NB + 0.105, '+z', PC - 0.42], [-XS + 0.2, XS - 0.2, SB - 0.105, '-z', PC - 0.42], [-8.8, 8.8, -23.39, '+z', HC - 0.38], [-8.8, -2.4, -14.61, '-z', HC - 0.38], [2.4, 8.8, -14.61, '-z', HC - 0.38]]) {
    for (let x = x0; x < x1 - 0.01; x += 2.0) { const w = Math.min(2.0, x1 - x); sign('band', x + w / 2, y, z, f, w, 0.25, 0.9, { uv: [0, 0, w / 2, 1] }); }
  }

  // ------------------------------------------------ the tracks
  for (const tc of [TN, TS]) {
    for (let x = -XT + 0.3; x < XT - 0.2; x += 0.62) D.box('wood', 0x4a3a2a, 0.24, 0.14, 2.6, { x, y: 0.07, z: tc, b: 0.01 });
    for (const s of [-1, 1]) { D.box('steel', 0x6a6460, 2 * XT, 0.08, 0.07, { x: 0, y: 0.18, z: tc + s * 0.7175, b: 0.005 }); D.box('chrome', 0xd8dce0, 2 * XT, 0.012, 0.06, { x: 0, y: 0.225, z: tc + s * 0.7175 }); }
    // the third rail on the side away from the platform, under its wooden cover
    const tz = tc + (tc < 0 ? 1.35 : -1.35); D.box('steel', 0x5a5450, 2 * XT, 0.1, 0.08, { x: 0, y: 0.25, z: tz }); D.box('wood', 0xa89060, 2 * XT, 0.03, 0.26, { x: 0, y: 0.38, z: tz + (tc < 0 ? -0.04 : 0.04) });
    for (let x = -XT + 1; x < XT; x += 3) D.box('steel', 0x3a3632, 0.06, 0.3, 0.06, { x, y: 0.15, z: tz + (tc < 0 ? 0.14 : -0.14) });
    k.decal('oil', 5, 0.01, tc, 'floor', 3.0, 1.3, 0.1, 0.7); k.decal('oil', -9, 0.01, tc + 0.2, 'floor', 2.2, 1.1, 2.1, 0.6); k.decal('water', -14, 0.01, tc - 0.6, 'floor', 2.0, 1.2, 0.5, 0.7);
  }
  k.decal('grime', 0, 0.006, 0, 'floor', 40, 7.6, 0, 0.5);
  sign('rail', 12.0, PLAT - 0.45, SE - 0.005, '-z', 0.42, 0.21); sign('rail', -12.0, PLAT - 0.45, NE + 0.005, '+z', 0.42, 0.21); sign('rail', -4.0, PLAT - 0.45, SE - 0.005, '-z', 0.42, 0.21);
  k.scatter(-XT + 1, -0.5, XT - 1, 0.5, { sw_can: 3, sw_paper: 2, sw_cup: 2, trashbag: 1 }, 6, { pad: 0.1 });
  k.scatter(-XS, 0.9, XS, 3.8, { sw_can: 2, sw_paper: 2, sw_cup: 1 }, 4, { pad: 0.1 });

  // ------------------------------------------------ columns: the I-beams down the middle and along the platforms
  const ibeam = (x, z, y0, y1, col = 0x2a3a30) => {
    const h = y1 - y0, m = (y0 + y1) / 2;
    D.box('paint', col, 0.3, h, 0.03, { x, y: m, z: z - 0.135, b: 0.004 }); D.box('paint', col, 0.3, h, 0.03, { x, y: m, z: z + 0.135, b: 0.004 }); D.box('paint', col, 0.025, h, 0.25, { x, y: m, z, b: 0.003 });
    D.box('paint', col, 0.36, 0.04, 0.36, { x, y: y1 - 0.02, z }); D.box('concrete', 0x7a7874, 0.4, 0.14, 0.4, { x, y: y0 + 0.07, z, b: 0.01 });
    k.solid(x - 0.16, y0, z - 0.16, x + 0.16, y1, z + 0.16);
  };
  for (let x = -20; x <= 20; x += 5) ibeam(x, 0, 0, Math.abs(x) > XS ? TC : PC);
  for (const x of [-15, -10, -5, 5, 10, 15]) { ibeam(x, -7.3, PLAT, PC); ibeam(x, 6.9, PLAT, PC); }
  ibeam(0, 6.9, PLAT, PC);
  // the platform edge: concrete coping, a white line, the yellow strip with its bumps
  for (const [x0, x1, z, s] of [[-XS, XS, NE, 1], [-XS, XS, SE, -1]]) {
    const L = x1 - x0, xm = (x0 + x1) / 2;
    D.box('concrete', 0xa8a49c, L, 0.1, 0.12, { x: xm, y: PLAT - 0.05, z: z - s * 0.02, b: 0.006 });
    D.box('tread', 0xe8c020, L, 0.008, 0.6, { x: xm, y: PLAT + 0.004, z: z - s * 0.34 });
    D.box('paint', 0xe8e8e0, L, 0.008, 0.1, { x: xm, y: PLAT + 0.004, z: z - s * 0.7 });
  }

  // ------------------------------------------------ lights
  const strip = (x, z, y = PC, o = {}) => {   // a fluorescent strip in a steel channel, hung on short rods
    const yy = y - 0.32; D.box('paint', 0xc8ccc8, 1.3, 0.07, 0.16, { x, y: yy + 0.035, z, b: 0.01 }); for (const s of [-0.5, 0.5]) D.rod('steel', 0x6a6e70, 0.006, 0.28, { x: x + s, y: yy + 0.2, z, rz: HP });
    if (o.flick) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.036, 0.036), new THREE.MeshBasicMaterial({ color: 0xe0f0ff })); m.position.set(x, yy - 0.015, z); m.name = 'subway:flicker'; k.group.add(m); FL.push({ m, on: true, a: 1.5 + R(0, 3), b: 6 + R(0, 9), c: R(0, 6) }); k.lamp(x, yy - 0.2, z, 0xd8e8ff, (o.p ?? 1.5) * 0.5, 7); return; }
    if (o.dead) { D.rod('plain', 0x8a8c88, 0.017, 1.22, { x, y: yy - 0.015, z }); return; }
    D.rod('plain', o.col ?? 0xeef4ff, 0.017, 1.22, { x, y: yy - 0.015, z, glow: 2.6 }); k.lamp(x, yy - 0.15, z, o.col ?? 0xdce6f4, o.p ?? 1.5, o.R ?? 7.5); k.halo(x, yy - 0.02, z, o.col ?? 0xdce6f4, 0.35, [1.7, 0.4]);
  };
  for (let x = -15.5, i = 0; x <= 15.6; x += 3.1, i++) {
    strip(x, -5.2, PC, { flick: i === 7, dead: i === 3 }); strip(x, -8.8, PC, { p: 1.2, dead: i === 9 });
    strip(x, 5.2, PC, { dead: i === 2 || i === 8, flick: i === 5, p: 1.3 }); strip(x, 8.4, PC, { p: 1.0, dead: i === 6 });
  }
  for (let x = -21.5; x <= 21.5; x += 43) for (const z of [NE + 0.1, SE - 0.1]) { D.box('steel', 0x3a3632, 0.16, 0.16, 0.1, { x, y: 3.0, z, b: 0.02 }); D.sphere('plain', 0xffc880, 0.05, { x, y: 3.0, z: z + (z < 0 ? 0.08 : -0.08), glow: 2.4 }); k.lamp(x, 2.9, z * 0.8, 0xffb060, 0.45, 5); }
  // signals at the tunnel mouths
  for (const [x, z, c] of [[-18.2, 0.18, 0xff2a1a], [18.2, -0.18, 0x2aff6a], [-18.2, -0.18, 0x2aff6a], [18.2, 0.18, 0xff2a1a]]) { D.box('paint', 0x1a1a1a, 0.18, 0.5, 0.14, { x, y: 2.6, z, b: 0.02 }); D.sphere('plain', c, 0.045, { x, y: 2.75, z: z + (z > 0 ? 0.075 : -0.075), glow: 4 }); D.sphere('plain', 0x2a2a2a, 0.045, { x, y: 2.5, z: z + (z > 0 ? 0.075 : -0.075) }); k.lamp(x, 2.75, z + (z > 0 ? 0.4 : -0.4), c, 0.35, 2.6); k.halo(x, 2.75, z + (z > 0 ? 0.08 : -0.08), c, 0.22); }
  // the hall: caged ceiling lamps, warmer
  for (const [x, z] of [[-6, -21], [0, -21], [6, -21.5], [-6, -16.5], [0, -17], [6, -16.5]]) { D.box('paint', 0xd8d4c8, 1.3, 0.08, 0.3, { x, y: HC - 0.04, z, b: 0.01 }); D.box('plain', 0xfff4e0, 1.2, 0.02, 0.22, { x, y: HC - 0.09, z, glow: 2.2 }); k.lamp(x, HC - 0.4, z, 0xffe8c8, 1.8, 8); k.halo(x, HC - 0.1, z, 0xffe8c8, 0.4, [1.6, 0.6]); }
  k.lamp(0, HALL + 1.6, -12.4, 0xffe8c8, 1.0, 6);

  // ------------------------------------------------ signs on the platforms
  for (const x of [-9.5, 9.5]) { sign('mosaic', x, PLAT + 2.55, NB + 0.106, '+z', 2.4, 0.6); sign('mosaic', x, PLAT + 2.55, SB - 0.106, '-z', 2.4, 0.6); }
  sign('mosaic', -13.8, PLAT + 2.55, SB - 0.106, '-z', 2.4, 0.6); sign('mosaic', 0, PLAT + 2.55, SB - 0.106, '-z', 2.4, 0.6);
  const ads = ['ad1', 'ad2', 'ad3', 'ad4', 'ad5', 'ad6'];
  [[-13.0, NB, '+z'], [-6.0, NB, '+z'], [6.0, NB, '+z'], [13.0, NB, '+z'], [-10.0, SB, '-z'], [-4.0, SB, '-z'], [5.0, SB, '-z'], [13.0, SB, '-z']].forEach(([x, z, f], i) => {
    const zz = z + (f === '+z' ? 0.112 : -0.112); D.box('steel', 0x3a3c3a, 1.06, 1.42, 0.03, { x, y: PLAT + 1.5, z: zz - (f === '+z' ? 0.005 : -0.005), b: 0.005 }); sign(ads[i % 6], x, PLAT + 1.5, zz + (f === '+z' ? 0.012 : -0.012), f, 0.94, 1.26, 0.95);
  });
  sign('graffiti', -15.6, PLAT + 1.0, NB + 0.105, '+z', 1.6, 0.8, 0.9); sign('graffiti', 14.4, PLAT + 0.9, SB - 0.105, '-z', 1.6, 0.8, 0.85, { flip: true });
  sign('graffiti', 8.0, 0.62, SE - 0.004, '-z', 1.6, 0.8, 0.7);
  const hang = (c, x, z, f, w = 1.6, h = 0.4) => { D.box('paint', 0x121416, w + 0.06, h + 0.06, 0.06, { x, y: PC - 0.62, z, b: 0.008 }); for (const s of [-1, 1]) D.rod('steel', 0x4a4c4a, 0.008, 0.38, { x: x + s * w * 0.4, y: PC - 0.2, z, rz: HP }); sign(c, x, PC - 0.62, z + (f === '+z' ? 0.032 : -0.032), f, w, h); sign(c, x, PC - 0.62, z + (f === '+z' ? -0.032 : 0.032), f === '+z' ? '-z' : '+z', w, h); };
  hang('uptown', -6.5, -6.3, '+z'); hang('uptown', 9.0, -6.3, '+z'); hang('downtown', -6.5, 6.0, '-z'); hang('downtown', 8.0, 6.0, '-z');
  { const x = 0, z = -8.0, y = PC - 0.75; D.box('paint', 0x101010, 2.2, 0.36, 0.14, { x, y, z, b: 0.01 }); for (const s of [-1, 1]) D.rod('steel', 0x4a4c4a, 0.01, 0.6, { x: x + s * 0.9, y: y + 0.45, z, rz: HP }); glow('led', x, y, z + 0.072, '+z', 2.06, 0.26); glow('led', x, y, z - 0.072, '-z', 2.06, 0.26); k.lamp(x, y - 0.2, z + 0.4, 0xffa030, 0.35, 3); }
  sign('clock', -2.9, PLAT + 2.65, NB + 0.11, '+z', 0.36, 0.36); sign('clock', 2.5, PLAT + 2.65, SB - 0.11, '-z', 0.36, 0.36);
  // benches: old wooden slats on cast frames
  const bench = (x, z, ry) => { const b = at(k, x, PLAT, z, ry), L = 2.3;
    for (let i = 0; i < 4; i++) b.box('wood', 0x8a6a40, L, 0.03, 0.09, 0, 0.44, -0.18 + i * 0.1, { b: 0.006 }); for (let i = 0; i < 3; i++) b.box('wood', 0x8a6a40, L, 0.09, 0.03, 0, 0.62 + i * 0.12, -0.26, { rx: 0.15, b: 0.006 });
    for (const s of [-1, 0, 1]) { b.box('iron', 0x2a2a28, 0.05, 0.44, 0.45, s * (L / 2 - 0.15), 0.22, -0.02); b.box('iron', 0x2a2a28, 0.05, 0.5, 0.05, s * (L / 2 - 0.15), 0.72, -0.27, { rx: 0.15 }); }
    b.solid(-L / 2, 0, -0.3, L / 2, 0.98, -0.2); b.solid(-L / 2, 0, -0.2, L / 2, 0.3, 0.2, { shadow: false }); };
  for (const x of [-13.0, -6.0, 6.0, 13.0]) bench(x, NB + 0.62, 0);
  for (const x of [-10.0, -4.0, 5.0, 12.0]) bench(x, SB - 0.62, PI);
  for (const [x, z] of [[-3.6, -9.85], [3.4, -9.85], [-12, SB - 0.35], [10, SB - 0.35]]) k.place('trashcan', x, PLAT, z, R(0, 3));
  k.place('payphone', -15.8, PLAT, NB + 0.12, 0, { back: true }); k.place('newsbox', 14.6, PLAT, NB + 0.3, 0, { back: true });
  k.scatter(-16, NB + 0.8, 15, NE - 1.0, { sw_paper: 3, sw_cup: 3, sw_can: 2, sw_umbrella: 1, sw_bag: 1, trashbag: 1 }, 9, { y: PLAT, pad: 0.15 });
  k.scatter(-15, SE + 1.0, 15, SB - 1.2, { sw_paper: 2, sw_cup: 2, sw_can: 2, sw_bag: 1 }, 6, { y: PLAT, pad: 0.15 });
  for (const [x, z, w, r] of [[-11, -6, 3, 0.3], [4, -7.5, 2.4, 1.2], [-2, 6.5, 2.6, 2.0], [11, 7.8, 2, 0.6]]) k.decal('grime', x, PLAT + 0.005, z, 'floor', w, w * 0.7, r, 0.6);
  k.decal('water', 14, PLAT + 0.005, -8.6, 'floor', 1.8, 1.2, 0.3, 0.8); k.decal('oldblood', -14.2, PLAT + 0.006, -6.9, 'floor', 0.9, 0.6, 1.1, 0.55); k.decal('rustdrip', -16.9, PLAT + 2.6, -7.0, '+x', 0.6, 1.6, 0, 0.8);
  k.decal('damp', 16.88, PLAT + 2.9, 7.0, '-x', 1.6, 1.2, 0, 0.7); k.decal('mould', -16.88, PLAT + 3.1, 7.4, '+x', 1.4, 0.9, 0, 0.6);
  // pipes and conduit along the ceiling, a drip
  k.pipe([[-XS, PC - 0.18, NB + 0.3], [XS, PC - 0.18, NB + 0.3]], 0.05, 'iron'); k.pipe([[-XS, PC - 0.12, SB - 0.3], [XS, PC - 0.12, SB - 0.3]], 0.035, 'galv'); k.pipe([[-XT, TC - 0.2, NE + 0.25], [XT, TC - 0.2, NE + 0.25]], 0.025, 'black');
  for (const s of [-1, 1]) k.wire([[s * XS, TC - 0.3, SE - 0.2], [s * 20, TC - 0.4, SE - 0.2], [s * XT, TC - 0.3, SE - 0.2]], 0.012, 0x111111);

  // ------------------------------------------------ the train: two cars standing at the uptown platform, doors open
  { const zA = NE + 0.05, zB = NE + 3.05, cz = (zA + zB) / 2, FY = PLAT, CH2 = 2.2, RY = PLAT + 2.62, cars = [[-16, -1.2], [-0.8, 14]];
    const DOORS = [2.4, 7.4, 12.4], WINS = [[1.05, 1.1], [4.15, 1.3], [5.65, 1.3], [9.15, 1.3], [10.65, 1.3], [13.65, 1.1]];
    cars.forEach(([x0, x1], ci) => {
      const L = x1 - x0, xm = (x0 + x1) / 2;
      G.slab(k, x0, zA, x1, zB, FY, 'sw_carfloor', { tint: 0.9 });
      // the sides: open doors on the platform side, closed ones on the other
      const win = WINS.map(([a, w]) => ({ at: a, w, y0: 0.82, y1: 1.82 }));
      wallAt(k, x0, zA, x1, zA, FY, CH2, 'sw_carin', { matB: 'sw_steel', t: 0.08, step: 0.25, doors: DOORS.map(a => ({ at: a, w: 1.3, h: 1.95, leaf: false, trim: false })), windows: win });
      wallAt(k, x0, zB, x1, zB, FY, CH2, 'sw_steel', { matB: 'sw_carin', t: 0.08, step: 0.25, windows: [...win, ...DOORS.flatMap(a => [{ at: a - 0.33, w: 0.42, y0: 1.0, y1: 1.8 }, { at: a + 0.33, w: 0.42, y0: 1.0, y1: 1.8 }])] });
      for (const [a, w] of WINS) for (const z of [zA, zB]) panes.push({ x: x0 + a, y: FY + 1.32, z, face: '+z', w, h: 1.0 });
      for (const a of DOORS) { for (const s of [-0.33, 0.33]) panes.push({ x: x0 + a + s, y: FY + 1.4, z: zB, face: '+z', w: 0.42, h: 0.8 });
        for (const s of [-1, 1]) { D.box('rubber', 0x111111, 0.04, 1.95, 0.1, { x: x0 + a + s * 0.67, y: FY + 0.975, z: zA }); D.box('steel', 0xa8acb0, 0.62, 1.95, 0.02, { x: x0 + a + s * 0.33, y: FY + 0.975, z: zB - 0.05 }); D.box('steel', 0xa8acb0, 0.62, 1.95, 0.02, { x: x0 + a + s * 0.33, y: FY + 0.975, z: zB + 0.05 }); }
        D.box('rubber', 0x111111, 0.03, 1.95, 0.12, { x: x0 + a, y: FY + 0.975, z: zB }); D.box('steel', 0xc8ccd0, 1.3, 0.02, 0.1, { x: x0 + a, y: FY + 0.01, z: zA + 0.01 });
        D.box('plain', 0xff4a1a, 0.06, 0.06, 0.02, { x: x0 + a + 0.8, y: FY + 2.05, z: zA - 0.05, glow: 2 }); }
      // ends: a cab at each end of the train, a gangway between the cars
      const outer = ci === 0 ? x0 : x1, inner = ci === 0 ? x1 : x0, so = ci === 0 ? -1 : 1;
      wallAt(k, outer, zA, outer, zB, FY, CH2, so < 0 ? 'sw_carin' : 'sw_steel', { matB: so < 0 ? 'sw_steel' : 'sw_carin', t: 0.1 });
      wallAt(k, inner, zA, inner, zB, FY, CH2, 'sw_carin', { matB: 'sw_carin', t: 0.1, doors: [{ at: 1.5, w: 0.95, h: 1.95, leaf: false, trim: false }] });
      glow('cabfront', outer + so * 0.06, FY + 1.35, cz, so > 0 ? '+x' : '-x', 2.2, 1.65, 0.9, { flip: so < 0 });
      for (const s of [-1, 1]) { D.sphere('plain', ci === 0 ? 0xfff8e0 : 0xff2010, 0.07, { x: outer + so * 0.07, y: FY + 0.25, z: cz + s * 1.05, glow: 3.5 }); k.halo(outer + so * 0.1, FY + 0.25, cz + s * 1.05, ci === 0 ? 0xfff4d8 : 0xff3010, ci === 0 ? 0.45 : 0.25); }
      if (ci === 0) k.lamp(outer - 1.2, FY + 0.4, cz, 0xfff0d0, 2.0, 7); else k.lamp(outer + 0.6, FY + 0.4, cz, 0xff2010, 0.5, 3);
      D.box('steel', 0x8a8e92, 0.12, 0.2, 2.6, { x: outer + so * 0.08, y: FY - 0.05, z: cz, b: 0.02 });   // the anticlimber
      // roof, skirt, bogies
      k.box(x0, FY + CH2, zA - 0.04, x1, RY, zB + 0.04, 'sw_steel', { faces: 'YzZ' + (ci === 0 ? 'x' : 'X'), tint: 0.9 });
      k.box(x0 + 0.05, FY + CH2 - 0.01, zA + 0.04, x1 - 0.05, FY + CH2, zB - 0.04, 'sw_carin', { faces: 'y', collide: false, tint: 1.05 });
      D.box('steel', 0x8a8e92, L, 0.03, 0.06, { x: xm, y: RY + 0.01, z: zA - 0.02 }); D.box('steel', 0x8a8e92, L, 0.03, 0.06, { x: xm, y: RY + 0.01, z: zB + 0.02 });
      D.box('paint', 0x2a2c2e, L - 0.4, FY - 0.62, 2.7, { x: xm, y: 0.62 + (FY - 0.62) / 2, z: cz, b: 0.02 });
      D.box('paint', 0xd8302a, L - 0.1, 0.08, 0.01, { x: xm, y: FY + 0.5, z: zA - 0.045 }); D.box('paint', 0xd8302a, L - 0.1, 0.08, 0.01, { x: xm, y: FY + 0.5, z: zB + 0.045 });
      for (const bx of [x0 + 2.4, x1 - 2.4]) { D.box('iron', 0x24221e, 2.4, 0.3, 2.3, { x: bx, y: 0.5, z: cz, b: 0.02 }); for (const wx of [-0.95, 0.95]) for (const s of [-1, 1]) D.cyl('iron', 0x3a3632, 0.41, 0.12, { x: bx + wx, y: 0.43, z: TN + s * 0.7175, rx: HP, c: true, seg: 16 }); }
      // the inside: benches along both walls, poles, grab rails, straps, light strips, ad cards, the route map
      const segs = [[0.25, DOORS[0] - 0.7], [DOORS[0] + 0.7, DOORS[1] - 0.7], [DOORS[1] + 0.7, DOORS[2] - 0.7], [DOORS[2] + 0.7, L - 0.25]];
      for (const [a, b2] of segs) for (const [zw, s] of [[zA + 0.04, 1], [zB - 0.04, -1]]) {
        const xa = x0 + a, xb = x0 + b2, w = xb - xa, mx = (xa + xb) / 2, zs = zw + s * 0.24;
        D.box('plastic', ci ? 0xd86a2a : 0x2a5ab8, w - 0.04, 0.06, 0.44, { x: mx, y: FY + 0.42, z: zs, b: 0.02 }); D.box('plastic', ci ? 0xd86a2a : 0x2a5ab8, w - 0.04, 0.42, 0.05, { x: mx, y: FY + 0.7, z: zw + s * 0.04, rx: s * -0.12, b: 0.015 });
        D.box('steel', 0x8a8e92, w, 0.36, 0.03, { x: mx, y: FY + 0.2, z: zs + s * 0.18 }); k.solid(xa, FY, Math.min(zw, zs + s * 0.22), xb, FY + 0.38, Math.max(zw, zs + s * 0.22));
        D.rod('chrome', 0xe8ecf0, 0.017, w, { x: mx, y: FY + 1.95, z: cz + s * -0.6 });
        for (let q = xa + 0.25; q < xb - 0.1; q += 0.45) { D.rod('plastic', 0x1a1a1a, 0.008, 0.18, { x: q, y: FY + 1.85, z: cz + s * -0.6, rz: HP }); D.torus('plastic', 0x1a1a1a, 0.05, 0.008, { x: q, y: FY + 1.72, z: cz + s * -0.6, ry: HP, ts: 10 }); }
        if (w > 2) fx.add('lit', 'carad', mx, FY + 2.0, zw + s * 0.06, s > 0 ? '+z' : '-z', Math.min(w, 3.2), 0.3, 0.9, { uv: [((a * 3) % 5) / 8, 0, ((a * 3) % 5) / 8 + Math.min(w, 3.2) / 3.2 * 0.375, 1] });
      }
      for (const a of DOORS) { D.cyl('chrome', 0xe8ecf0, 0.02, CH2, { x: x0 + a, y: FY, z: cz, seg: 10 }); sign('route', x0 + a, FY + 2.05, zB - 0.05, '-z', 1.2, 0.15); }
      for (const s of [-0.55, 0.55]) { D.box('plastic', 0xf4f8ff, L - 0.6, 0.02, 0.16, { x: xm, y: FY + CH2 - 0.03, z: cz + s, glow: 2.2 }); }
      for (let q = x0 + 1.8; q < x1 - 1; q += 3.6) k.lamp(q, FY + 1.9, cz, 0xe8f0ff, 1.15, 4.2);
      k.decal('grime', xm, FY + 0.004, cz, 'floor', L - 0.4, 1.4, 0, 0.25);
      k.scatter(x0 + 0.4, cz - 0.5, x1 - 0.4, cz + 0.5, { sw_paper: 2, sw_cup: 1, sw_can: 1 }, 3, { y: FY, pad: 0.1 });
    });
    // the gangway between the cars
    G.slab(k, -1.2, cz - 0.5, -0.8, cz + 0.5, FY, 'sw_carfloor', { tint: 0.7 });
    for (const s of [-1, 1]) { D.box('rubber', 0x141414, 0.42, 2.0, 0.06, { x: -1.0, y: FY + 1.0, z: cz + s * 0.52 }); k.solid(-1.2, FY, cz + s * 0.52 - 0.04, -0.8, FY + 2.0, cz + s * 0.52 + 0.04); }
    D.box('rubber', 0x141414, 0.42, 0.06, 1.1, { x: -1.0, y: FY + 2.0, z: cz });
  }

  // ------------------------------------------------ the ticket hall
  { const Y = HALL;
    // the fare line: railings, turnstiles, the service gate, the booth
    const rail = (x0, x1, z) => { D.box('steel', 0xa8acb0, x1 - x0, 0.05, 0.05, { x: (x0 + x1) / 2, y: Y + 1.0, z, b: 0.008 }); D.box('steel', 0xa8acb0, x1 - x0, 0.03, 0.03, { x: (x0 + x1) / 2, y: Y + 0.5, z }); for (let x = x0; x <= x1 + 0.01; x += Math.max(0.5, (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 1.2)))) D.box('steel', 0x8a8e92, 0.05, 1.0, 0.05, { x, y: Y + 0.5, z }); k.solid(x0, Y, z - 0.04, x1, Y + 1.05, z + 0.04, { shadow: false }); };
    const Z = -19.0;
    rail(-8.9, -3.7, Z);
    for (let i = 0; i < 6; i++) { const x = -3.6 + i * 0.95; const b = at(k, x, Y, Z, 0);
      b.box('steel', 0xb8bcc0, 0.26, 1.0, 1.1, 0, 0.5, 0, { b: 0.02 }); b.box('plastic', 0x1a1a1a, 0.27, 0.04, 1.12, 0, 1.0, 0); b.box('plastic', 0x101010, 0.12, 0.02, 0.18, 0, 1.03, -0.3, { rx: -0.3 }); b.box('plain', i === 2 ? 0xff3020 : 0x30ff60, 0.04, 0.02, 0.04, 0, 1.03, -0.12, { glow: 2.5 });
      if (i < 5) for (let a = 0; a < 3; a++) { const ang = a / 3 * TAU + 0.4; b.rod('chrome', 0xe8ecf0, 0.02, 0.45, 0.13 + 0.22, 0.88 + Math.sin(ang) * 0.06, Math.cos(ang) * 0.06, { rz: 0, ry: 0 }); }
      b.solid(-0.13, 0, -0.55, 0.13, 1.02, 0.55); }
    { const b = at(k, 2.5, Y, Z, 0); b.box('steel', 0xa8acb0, 1.1, 1.05, 0.06, 0, 0.6, 0, { b: 0.01 }); b.box('paint', 0xd8302a, 0.5, 0.15, 0.065, 0, 0.8, 0); b.solid(-0.55, 0, -0.05, 0.55, 1.2, 0.05); }
    rail(3.05, 4.0, Z); rail(7.0, 8.9, Z);
    // the booth
    { const x0 = 4.0, x1 = 7.0, z0 = -21.2, z1 = Z, h = 2.45;
      for (const [a, b2, c, d2] of [[x0, z0, x1, z0 + 0.12], [x0, z0, x0 + 0.12, z1], [x1 - 0.12, z0, x1, z1]]) { k.box(a, Y, b2, c, Y + 1.05, d2, 'sw_tile', { tint: [0.78, 0.74, 0.68] }); k.solid(a, Y, b2, c, Y + h, d2, { shadow: false }); }
      k.box(x0, Y, z1 - 0.12, x1, Y + h, z1, 'sw_tile', { tint: [0.78, 0.74, 0.68] });
      k.box(x0 - 0.05, Y + h, z0 - 0.05, x1 + 0.05, Y + h + 0.2, z1 + 0.05, 'concreteWall', { tint: 0.5 });
      for (const [x, z, f, w] of [[(x0 + x1) / 2, z0 + 0.06, '-z', x1 - x0 - 0.2], [x0 + 0.06, (z0 + z1) / 2, '-x', z1 - z0 - 0.4], [x1 - 0.06, (z0 + z1) / 2, '+x', z1 - z0 - 0.4]]) { panes.push({ x, y: Y + 1.75, z, face: f, w, h: 1.3 }); }
      D.box('steel', 0x6a6e70, x1 - x0, 0.06, 0.18, { x: (x0 + x1) / 2, y: Y + 1.08, z: z0 + 0.05 }); D.box('steel', 0x8a8e92, 0.5, 0.05, 0.3, { x: 5.5, y: Y + 1.02, z: z0 - 0.05 }); D.cyl('steel', 0x4a4c4e, 0.09, 0.01, { x: 5.5, y: Y + 1.5, z: z0 + 0.0, rx: HP, c: true, seg: 14 });
      sign('booth', (x0 + x1) / 2, Y + h + 0.1, z0 - 0.06, '-z', 2.6, 0.18);
      D.box('wood2', 0x7a6040, 2.6, 0.04, 0.6, { x: 5.5, y: Y + 0.8, z: z0 + 0.42 }); k.solid(4.2, Y, z0 + 0.12, 6.8, Y + 0.82, z0 + 0.72);
      for (const x of [4.6, 6.4]) { D.box('plastic', 0x1a1c20, 0.4, 0.3, 0.3, { x, y: Y + 1.0, z: z0 + 0.5, b: 0.02 }); glow('led', x, Y + 1.0, z0 + 0.345, '-z', 0.3, 0.2, 0.35, { uv: [0, 0, 0.3, 1] }); }
      k.lamp(5.5, Y + 2.1, -20.1, 0xfff0d0, 1.2, 4); D.box('plain', 0xfff4e0, 1.0, 0.02, 0.2, { x: 5.5, y: Y + h - 0.02, z: -20.1, glow: 2.2 });
      k.scatter(4.3, z0 + 0.2, 6.7, z0 + 0.65, { sw_paper: 1, sw_cup: 1, mug: 1, book: 1 }, 3, { y: Y + 0.82, pad: 0.03 }); }
    // ticket machines, the map, a bench and a payphone on the free side
    for (const x of [-6.5, -5.2, -3.9]) { const b = at(k, x, Y, -23.4, 0); b.box('paint', 0x2a2c30, 1.0, 1.8, 0.6, 0, 0.9, 0.3, { b: 0.03 }); glow('fare', ...b.pt(0, 1.05, 0.605), '+z', 0.72, 0.96, 0.9); b.lamp(0, 1.1, 0.9, 0xb8d0ff, 0.45, 2.6); b.solid(-0.5, 0, 0, 0.5, 1.8, 0.62); }
    sign('map', 0.8, Y + 1.55, -23.39, '+z', 1.9, 1.27); D.box('steel', 0x2a2c2a, 2.0, 1.36, 0.03, { x: 0.8, y: Y + 1.55, z: -23.4 });
    sign('exit', -8.88, Y + 2.85, -19.6, '+x', 0.9, 0.3); sign('totrains', 0, HC - 0.55, -15.0, '+z', 1.9, 0.4); sign('totrains', 0, HC - 0.55, -15.06, '-z', 1.9, 0.4);
    D.box('paint', 0x121416, 1.96, 0.46, 0.04, { x: 0, y: HC - 0.55, z: -15.03 }); for (const s of [-1, 1]) D.rod('steel', 0x4a4c4a, 0.008, 0.3, { x: s * 0.8, y: HC - 0.18, z: -15.03, rz: HP });
    k.place('payphone', 8.88, Y, -22.0, -HP, { back: true }); k.place('newsbox', 8.6, Y, -17.2, -HP, { back: true }); k.place('trashcan', -1.5, Y, -22.8, 0); k.place('trashcan', 3.5, Y, -15.2, 0);
    k.scatter(-8.5, -23, 8.5, -19.6, { sw_paper: 2, sw_cup: 2, sw_can: 1, sw_umbrella: 1 }, 5, { y: Y, pad: 0.2 });
    k.decal('grime', 0, Y + 0.004, -19, 'floor', 17, 8.6, 0, 0.45); k.decal('water', -7.6, Y + 0.004, -21.4, 'floor', 2.4, 2.4, 0.2, 0.85); k.decal('mud', -8.2, Y + 0.005, -21.5, 'floor', 1.2, 1.4, 1.0, 0.7);
    // the street stairs, gated shut for the night
    { const g0 = -20.4, g1 = -22.6;
      for (let i = 0; i < 14; i++) { const x = -9.15 - i * 0.29; k.box(x - 0.29, Y, g1, x, Y + 0.17 * (i + 1), g0, 'sw_terrazzo', { faces: 'Yx', collide: false, tint: 0.7 }); }
      k.box(-13.4, Y, g1 - 0.2, -9.1, CEIL, g1, 'sw_tile', { faces: 'Z', collide: false, tint: 0.6 }); k.box(-13.4, Y, g0, -9.1, CEIL, g0 + 0.2, 'sw_tile', { faces: 'z', collide: false, tint: 0.6 });
      D.box('concrete', 0x6a6a68, 4.4, 0.1, 2.3, { x: -11.4, y: HC + 0.9, z: (g0 + g1) / 2, rz: -0.5 });
      glow('street', -13.35, Y + 3.3, (g0 + g1) / 2, '+x', 2.2, 2.4, 0.9); k.lamp(-12.6, Y + 3.0, (g0 + g1) / 2, 0xffb070, 0.9, 5.5);
      for (let i = 0; i < 9; i++) { const z = g1 + 0.12 + i * 0.245; D.box('steel', 0x8a8e92, 0.03, 2.5, 0.03, { x: -9.12, y: Y + 1.25, z }); }
      for (let j = 0; j < 6; j++) for (const s of [-1, 1]) D.box('steel', 0x7a7e82, 0.02, 0.7, 0.02, { x: -9.1, y: Y + 0.35 + j * 0.37, z: (g0 + g1) / 2, rx: s * 1.05, sz: 1 });
      D.box('steel', 0x6a6e72, 0.05, 0.08, 2.2, { x: -9.12, y: Y + 2.52, z: (g0 + g1) / 2 }); D.box('iron', 0x8a6a2a, 0.1, 0.16, 0.08, { x: -9.06, y: Y + 1.1, z: -21.5 });
      k.solid(-9.25, Y, g1, -9.0, Y + 2.6, g0, { shadow: false });
      sign('closed', -9.04, Y + 1.55, -21.5, '+x', 0.62, 0.31);
    }
  }
  k.finish();
  fx.build();
  glass(k, panes, [0.4, 0.46, 0.5]);
}
