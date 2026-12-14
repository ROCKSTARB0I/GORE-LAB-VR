// Club NULLROOM: an underground techno club at three in the morning, on two floors. In off the
// street past the queue, the rope and the ID booth, the cloakroom, a black corridor of posters,
// then into the main hall: two storeys high, an LED dance floor, a raised DJ booth in front of an
// LED wall, speaker stacks, a lighting truss with moving heads, lasers and strobes in the haze,
// a long bar under the east balcony and private booths under the west one. Two stairs go up to
// the balconies that run round the hall (an upstairs bar, sofas, the rail over the floor) and the
// VIP rooms and toilets over the back. Grim toilets downstairs, the chill-out room, the staff
// corridor, office (camera screens) and stockroom, and a fire exit to the alley. 48 x 48 m.
// Built with the map kit; the light show is a handful of extra meshes animated in
// frame(t, dt, beat), all original (no real club, artist or brand).
import * as THREE from '../../vendor/three.module.js';

const PI = Math.PI, TAU = PI * 2, HP = PI / 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const hexLin = h => [lin(h >> 16 & 255), lin(h >> 8 & 255), lin(h & 255)];
function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// the plan (metres). The main hall is two storeys high; a balcony runs round three sides of it
// at the upper floor (slab top UP), leaving the atrium over the dance floor open to the roof.
const UP = 4.4, SB = UP - 0.25, TOPH = 9.5, GH = 3.4, UH = 7.4;      // upper floor, slab bottom, roof, ground-floor rooms, upstairs rooms
const X0 = -14, X1 = 23.6, Z0 = -23.6, ZF = 10, HW = -3, HS = -1;   // the building; the hall's west and south walls
const ROOM = { x0: HW, x1: X1, z0: Z0, z1: HS, h: TOPH };           // the main hall (where the music and the light show are)
const ATR = { x0: 1, x1: 19, z0: Z0, z1: -7 };                       // the open atrium
const FLOOR = { x0: 3, z0: -19, nx: 14, nz: 10 };   // LED tiles, 1 m
const FCX = FLOOR.x0 + FLOOR.nx / 2, FCZ = FLOOR.z0 + FLOOR.nz / 2;

// ------------------------------------------------------------------ the sign atlas
// One 2048 x 1280 canvas: the neon logo, signs, posters, graffiti, screens, windows.
const AW = 2048, AH = 1280, CELLS = {}, DRAW = [];
const cell = (name, x, y, w, h, fn) => { CELLS[name] = [x, y, w, h]; DRAW.push([name, fn]); };
const SANS = '"Helvetica Neue", Helvetica, Arial, Roboto, sans-serif';
const HEAVY = '"Arial Black", "Helvetica Neue", Helvetica, Arial, Roboto, sans-serif';
const COND = '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif';
const MONO = 'Menlo, "Courier New", monospace';
function font(g, size, o = {}) { g.font = `${o.style ?? ''} ${o.weight ?? 'bold'} ${size}px ${o.font ?? SANS}`; }
function fitFont(g, s, size, maxW, o) { let z = size; font(g, z, o); while (maxW && g.measureText(s).width > maxW && z > 6) { z -= 1; font(g, z, o); } return z; }
function txt(g, s, x, y, size, col, o = {}) {
  g.save(); const z = fitFont(g, s, size, o.maxW, o); g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle';
  if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = o.blur ?? z * 0.3; }
  if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.lw ?? z * 0.12; g.strokeStyle = o.stroke; g.strokeText(s, x, y); }
  g.fillStyle = col; g.fillText(s, x, y); g.restore(); return z;
}
const whiten = (hex, k = 0.65) => { const n = parseInt(hex.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.round(v + (255 - v) * k)); return `rgb(${c})`; };
function neon(g, s, x, y, size, col, o = {}) {
  g.save(); const z = fitFont(g, s, size, o.maxW, o); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineCap = 'round';
  const lw = z * (o.lw ?? 0.075);
  g.strokeStyle = col; g.shadowColor = col;
  g.globalAlpha = 0.45; g.shadowBlur = z * 0.55; g.lineWidth = lw * 3; g.strokeText(s, x, y);
  g.globalAlpha = 0.9; g.shadowBlur = z * 0.22; g.lineWidth = lw * 1.5; g.strokeText(s, x, y);
  g.globalAlpha = 1; g.shadowBlur = z * 0.06; g.strokeStyle = o.core ?? whiten(col); g.lineWidth = lw * 0.6; g.strokeText(s, x, y);
  g.restore();
}
function neonPath(g, col, lw, path) {
  g.save(); g.strokeStyle = col; g.shadowColor = col; g.lineJoin = 'round'; g.lineCap = 'round';
  g.globalAlpha = 0.5; g.shadowBlur = 18; g.lineWidth = lw * 3; path(); g.stroke();
  g.globalAlpha = 1; g.shadowBlur = 6; g.lineWidth = lw; path(); g.stroke();
  g.strokeStyle = whiten(col); g.shadowBlur = 2; g.lineWidth = lw * 0.4; path(); g.stroke(); g.restore();
}
function paper(g, w, h, r, col) {
  g.fillStyle = col; g.beginPath(); const pts = [];
  for (let i = 0; i <= 12; i++) pts.push([3 + i * (w - 6) / 12, 2 + r() * 4]);
  for (let i = 0; i <= 16; i++) pts.push([w - 2 - r() * 4, 3 + i * (h - 6) / 16]);
  for (let i = 12; i >= 0; i--) pts.push([3 + i * (w - 6) / 12, h - 2 - r() * (i > 9 ? 18 : 4)]);
  for (let i = 16; i >= 0; i--) pts.push([2 + r() * 4, 3 + i * (h - 6) / 16]);
  pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill();
}
function age(g, w, h, r, k = 1) {
  g.save(); g.globalCompositeOperation = 'source-atop';
  const q = g.createLinearGradient(0, 0, w * 0.3, h); q.addColorStop(0, 'rgba(120,100,60,.04)'); q.addColorStop(1, `rgba(90,70,40,${0.3 * k})`); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26 * k; i++) { g.fillStyle = `rgba(60,50,35,${0.05 + r() * 0.1})`; g.beginPath(); g.ellipse(r() * w, r() * h, 3 + r() * 14, 2 + r() * 9, r() * 3, 0, TAU); g.fill(); }
  for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1; g.beginPath(); const y = r() * h; g.moveTo(0, y); g.lineTo(w, y + (r() - 0.5) * 20); g.stroke(); }
  g.restore();
}
function grime(g, w, h, r, k = 1) {
  const q = g.createLinearGradient(0, h * 0.55, 0, h); q.addColorStop(0, 'rgba(40,30,20,0)'); q.addColorStop(1, `rgba(40,30,20,${0.45 * k})`); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40 * k; i++) { g.fillStyle = `rgba(30,24,18,${0.05 + r() * 0.15})`; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 4, 0, TAU); g.fill(); }
}

// ---- row A: the neon logo, the drinks board, small signs
cell('logo', 0, 0, 1024, 256, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  neon(g, 'NULLROOM', w / 2, h * 0.43, 168, '#ff2bd6', { font: HEAVY, maxW: w - 150, lw: 0.055 });
  neonPath(g, '#22e4ff', 6, () => { g.beginPath(); g.moveTo(40, 40); g.lineTo(18, 40); g.lineTo(18, h - 40); g.lineTo(40, h - 40); g.moveTo(w - 40, 40); g.lineTo(w - 18, 40); g.lineTo(w - 18, h - 40); g.lineTo(w - 40, h - 40); });
  neon(g, 'TECHNO  ·  LATE  ·  LOUD', w / 2, h * 0.84, 34, '#22e4ff', { maxW: w * 0.6 });
});
cell('drinks', 1024, 0, 512, 256, (g, w, h) => {
  g.fillStyle = '#0c0c0e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ff2bd6'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
  txt(g, 'BAR', w / 2, 30, 34, '#fff', { font: HEAVY });
  const L = [['BEER', '6'], ['HOUSE VODKA', '7'], ['GIN + TONIC', '9'], ['RUM + COLA', '9'], ['SHOT OF THE NIGHT', '5'], ['YERBA SODA', '5'], ['ENERGY DRINK', '5'], ['WATER', '3']];
  L.forEach(([a, b], i) => { const cx = i < 4 ? 28 : w / 2 + 14, y = 72 + (i % 4) * 44; txt(g, a, cx, y, 22, '#e8e8f0', { align: 'left', maxW: w / 2 - 80, font: COND }); txt(g, b, cx + w / 2 - 50, y, 26, '#22e4ff', { align: 'right', font: HEAVY }); });
  txt(g, 'CASH ONLY  ·  NO TABS  ·  $1 BACK ON EVERY GLASS', w / 2, h - 18, 13, '#ff2bd6', { maxW: w - 40 });
});
cell('exit', 1536, 0, 256, 128, (g, w, h) => {
  g.fillStyle = '#0a8a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8fff0'; g.fillRect(6, 6, w - 12, h - 12); g.fillStyle = '#0a8a3a'; g.fillRect(12, 12, w - 24, h - 24);
  g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(48, 34, 8, 0, TAU); g.stroke();
  g.beginPath(); g.moveTo(46, 46); g.lineTo(40, 76); g.lineTo(26, 96); g.moveTo(40, 76); g.lineTo(58, 92); g.lineTo(56, 108); g.moveTo(44, 54); g.lineTo(28, 64); g.moveTo(44, 54); g.lineTo(62, 62); g.stroke();
  txt(g, 'EXIT', 150, h / 2 + 2, 56, '#fff', { font: HEAVY });
});
cell('staff', 1536, 128, 256, 128, (g, w, h) => {
  g.fillStyle = '#f2c21a'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; for (let i = -2; i < 12; i++) { g.beginPath(); g.moveTo(i * 26, h); g.lineTo(i * 26 + 13, h); g.lineTo(i * 26 + 33, h - 20); g.lineTo(i * 26 + 20, h - 20); g.fill(); }
  g.fillStyle = '#f2c21a'; g.fillRect(0, 0, w, h - 20); txt(g, 'STAFF ONLY', w / 2, 50, 40, '#111', { font: HEAVY, maxW: w - 24 });
});
cell('wc', 1792, 0, 256, 128, (g, w, h) => {
  g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ddd'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
  g.fillStyle = '#eee'; for (const [x, dress] of [[44, 0], [92, 1]]) { g.beginPath(); g.arc(x, 34, 9, 0, TAU); g.fill(); if (dress) { g.beginPath(); g.moveTo(x - 6, 46); g.lineTo(x + 6, 46); g.lineTo(x + 15, 82); g.lineTo(x - 15, 82); g.fill(); } else g.fillRect(x - 10, 46, 20, 36); g.fillRect(x - 8, 82, 6, 26); g.fillRect(x + 2, 82, 6, 26); }
  txt(g, 'WC', 182, h / 2 + 2, 56, '#fff', { font: HEAVY });
});
cell('cloak', 1792, 128, 256, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); neon(g, 'CLOAKROOM', w / 2, 48, 44, '#ffffff', { maxW: w - 30, core: '#fff' }); neon(g, '3.00  PER ITEM', w / 2, 98, 24, '#ff2bd6', { maxW: w - 60 }); });

// ---- row B: posters (256 x 384 each), all made up
const posterFns = [
  (g, w, h, r) => {   // concentric rings
    g.fillStyle = '#0b0b0e'; g.fillRect(0, 0, w, h);
    for (let i = 14; i > 0; i--) { g.strokeStyle = i % 2 ? '#ff2a2a' : '#5a0a0a'; g.lineWidth = 6; g.beginPath(); g.arc(w * 0.62, h * 0.42, i * 11, 0, TAU); g.stroke(); }
    txt(g, 'NULLROOM PRESENTS', w / 2, 26, 16, '#fff', { maxW: w - 20 });
    txt(g, 'VELOX', 20, h * 0.73, 58, '#fff', { font: HEAVY, align: 'left', maxW: w - 30 }); txt(g, 'KARR', 20, h * 0.85, 58, '#fff', { font: HEAVY, align: 'left', maxW: w - 30 });
    txt(g, 'ALL NIGHT LONG  ·  SAT  ·  23:00', w / 2, h - 16, 14, '#ff2a2a', { maxW: w - 20 });
  },
  (g, w, h, r) => {   // a field of dots
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#1a0036'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    for (let y = 12; y < h * 0.66; y += 14) for (let x = 10; x < w; x += 14) { const d = Math.hypot(x - w * 0.3, y - h * 0.25) / 160, s = clamp(1.2 - d) * 5.5; if (s < 0.4) continue; g.fillStyle = `rgb(${(80 + 175 * d) | 0},${(230 - 180 * d) | 0},255)`; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); }
    txt(g, 'LUMEN DRIFT', w / 2, h * 0.74, 38, '#fff', { font: HEAVY, maxW: w - 20 }); txt(g, 'b2b', w / 2, h * 0.81, 18, '#22e4ff');
    txt(g, 'SISTER STATIC', w / 2, h * 0.88, 30, '#ff2bd6', { font: HEAVY, maxW: w - 20 }); txt(g, 'FRI · MAIN ROOM · TIL LATE', w / 2, h - 14, 12, '#aaa');
  },
  (g, w, h, r) => {   // a geometric moth
    g.fillStyle = '#e6dfcf'; g.fillRect(0, 0, w, h); const cx = w / 2, cy = h * 0.38;
    g.fillStyle = '#111'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx, cy - 30); g.lineTo(cx + s * 110, cy - 70); g.lineTo(cx + s * 70, cy + 10); g.closePath(); g.fill(); g.beginPath(); g.moveTo(cx, cy + 4); g.lineTo(cx + s * 80, cy + 30); g.lineTo(cx + s * 30, cy + 90); g.closePath(); g.fill(); }
    g.fillStyle = '#ff6a00'; for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * 62, cy - 34, 12, 0, TAU); g.fill(); } g.fillStyle = '#111'; g.fillRect(cx - 5, cy - 50, 10, 120);
    txt(g, 'MOTH ENGINE', w / 2, h * 0.78, 34, '#111', { font: HEAVY, maxW: w - 20 }); txt(g, '( LIVE )', w / 2, h * 0.86, 18, '#ff6a00'); txt(g, 'DOORS 23:00 · NULLROOM', w / 2, h - 16, 12, '#111');
    age(g, w, h, r, 0.7);
  },
  (g, w, h, r) => {   // glitch bars
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { const y = r() * h * 0.7, hh = 2 + r() * 12, x = r() * w * 0.4; g.fillStyle = ['#ff2040', '#20ff90', '#2060ff', '#ffffff'][i % 4]; g.globalAlpha = 0.5 + r() * 0.5; g.fillRect(x, y, w * (0.3 + r() * 0.7), hh); }
    g.globalAlpha = 1; txt(g, 'TWELVE', 16, h * 0.76, 44, '#fff', { font: HEAVY, align: 'left', maxW: w - 24 }); txt(g, 'HOURS OF', 16, h * 0.84, 24, '#20ff90', { font: HEAVY, align: 'left' }); txt(g, 'STATIC', 16, h * 0.92, 44, '#fff', { font: HEAVY, align: 'left', maxW: w - 24 });
  },
  (g, w, h, r) => {   // hazard stripes
    g.fillStyle = '#ffd21a'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; for (let i = -10; i < 20; i++) { g.beginPath(); g.moveTo(i * 40, 0); g.lineTo(i * 40 + 20, 0); g.lineTo(i * 40 + 20 + h * 0.5, h * 0.5); g.lineTo(i * 40 + h * 0.5, h * 0.5); g.fill(); }
    g.fillStyle = '#ffd21a'; g.fillRect(0, h * 0.5, w, h * 0.5);
    txt(g, 'KAI', w / 2, h * 0.6, 54, '#111', { font: HEAVY }); txt(g, 'VORTEN', w / 2, h * 0.72, 54, '#111', { font: HEAVY, maxW: w - 20 }); txt(g, 'HARD / DARK / FAST', w / 2, h * 0.84, 18, '#111', { maxW: w - 20 }); txt(g, '140 BPM AND UP', w / 2, h - 18, 14, '#111');
    age(g, w, h, r, 0.5);
  },
  (g, w, h, r) => {   // contour lines
    g.fillStyle = '#06140c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3aff8a'; g.lineWidth = 1.6;
    for (let k = 1; k < 16; k++) { g.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU, rr = k * 9 * (1 + 0.18 * Math.sin(a * 3 + k * 0.4) + 0.08 * Math.sin(a * 7 - k)); g.lineTo(w * 0.5 + Math.cos(a) * rr, h * 0.36 + Math.sin(a) * rr * 0.9); } g.closePath(); g.globalAlpha = 0.3 + k / 25; g.stroke(); }
    g.globalAlpha = 1; txt(g, 'SUBHARMONIC', w / 2, h * 0.78, 34, '#fff', { font: HEAVY, maxW: w - 20 }); txt(g, 'SOCIETY', w / 2, h * 0.86, 30, '#3aff8a', { font: HEAVY }); txt(g, 'MONTHLY · LAST THURSDAY', w / 2, h - 14, 12, '#9ad8aa');
  },
  (g, w, h, r) => {   // house rules
    g.fillStyle = '#c81e2a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 10; g.beginPath(); g.arc(w / 2, h * 0.32, 70, 0, TAU); g.stroke();
    g.fillStyle = '#fff'; g.fillRect(w / 2 - 36, h * 0.32 - 24, 72, 50); g.fillStyle = '#c81e2a'; g.beginPath(); g.arc(w / 2, h * 0.32 + 1, 15, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.fillRect(w / 2 - 12, h * 0.32 - 34, 24, 10);
    g.strokeStyle = '#fff'; g.lineWidth = 10; g.beginPath(); g.moveTo(w / 2 - 50, h * 0.32 - 50); g.lineTo(w / 2 + 50, h * 0.32 + 50); g.stroke();
    txt(g, 'NO PHONES', w / 2, h * 0.64, 38, '#fff', { font: HEAVY, maxW: w - 20 }); txt(g, 'ON THE FLOOR', w / 2, h * 0.73, 26, '#fff', { font: HEAVY, maxW: w - 20 }); txt(g, "DANCE. DON'T FILM.", w / 2, h * 0.84, 20, '#111', { maxW: w - 20 }); txt(g, 'BE KIND · LOOK AFTER EACH OTHER', w / 2, h - 18, 12, '#fff', { maxW: w - 16 });
  },
  (g, w, h, r) => {   // concrete blocks
    g.fillStyle = '#8a8a86'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { const x = r() * w * 0.8, y = r() * h * 0.55, s = 30 + r() * 60; g.fillStyle = i === 4 ? '#ff2bd6' : `rgb(${(60 + r() * 100) | 0},${(60 + r() * 100) | 0},${(60 + r() * 95) | 0})`; g.fillRect(x, y, s, s * (0.6 + r())); }
    g.fillStyle = '#111'; g.fillRect(0, h * 0.68, w, h * 0.32);
    txt(g, 'CONCRETE', w / 2, h * 0.76, 40, '#fff', { font: HEAVY, maxW: w - 20 }); txt(g, 'PULSE', w / 2, h * 0.86, 40, '#ff2bd6', { font: HEAVY }); txt(g, 'EVERY FRIDAY', w / 2, h - 14, 12, '#bbb');
    age(g, w, h, r, 0.6);
  },
];
posterFns.forEach((fn, i) => cell('p' + i, i * 256, 256, 256, 384, fn));

// ---- row C: small signs, screens, the mirror
cell('vip', 0, 640, 256, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); neon(g, 'VIP', w / 2, h / 2 + 4, 96, '#ffc21a', { font: HEAVY, maxW: w - 40 }); });
cell('nophoto', 256, 640, 256, 128, (g, w, h, r) => { g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff2bd6'; g.fillRect(8, 8, 8, h - 16); txt(g, 'WHAT HAPPENS', 30, 42, 30, '#fff', { font: HEAVY, align: 'left', maxW: w - 40 }); txt(g, 'ON THE FLOOR', 30, 76, 30, '#fff', { font: HEAVY, align: 'left', maxW: w - 40 }); txt(g, 'STAYS ON THE FLOOR', 30, 106, 18, '#ff2bd6', { align: 'left', maxW: w - 40 }); });
cell('glow', 512, 640, 128, 128, (g, w, h) => { const q = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.25, 'rgba(255,255,255,.4)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
cell('mirror', 640, 640, 256, 128, (g, w, h, r) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#5a6470'); q.addColorStop(1, '#22262c'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5; i++) { const x = r() * w; g.save(); g.translate(x, 0); g.transform(1, 0, -0.5, 1, 0, 0); g.fillStyle = `rgba(220,235,255,${0.08 + r() * 0.12})`; g.fillRect(0, 0, 10 + r() * 30, h); g.restore(); }
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(230,230,220,${r() * 0.25})`; g.beginPath(); g.arc(r() * w, r() * h, 0.5 + r() * 2, 0, TAU); g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(w * 0.7, 8); g.lineTo(w * 0.78, 40); g.lineTo(w * 0.74, 60); g.stroke();
  g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(0, 0, w, h);
});
cell('cctv', 896, 640, 256, 128, (g, w, h, r) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) { const x = (i % 2) * w / 2 + 3, y = (i >> 1) * h / 2 + 3, cw = w / 2 - 6, ch = h / 2 - 6; const q = g.createLinearGradient(x, y, x, y + ch); q.addColorStop(0, '#5a6a6a'); q.addColorStop(1, '#1a2222'); g.fillStyle = q; g.fillRect(x, y, cw, ch);
    g.fillStyle = 'rgba(10,14,14,.8)'; for (let k = 0; k < 4; k++) { const px = x + 10 + r() * (cw - 20), py = y + ch * 0.5; g.beginPath(); g.arc(px, py, 4, 0, TAU); g.fill(); g.fillRect(px - 4, py + 4, 8, 16); }
    for (let k = 0; k < ch; k += 3) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, y + k, cw, 1); }
    g.fillStyle = '#e8f0e0'; font(g, 9, { font: MONO }); g.fillText('CAM ' + (i + 1) + '  03:12:4' + i, x + 4, y + 10); }
});
cell('laptop', 1152, 640, 128, 128, (g, w, h, r) => {
  g.fillStyle = '#16171c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 6; i++) { const y = 10 + i * 17; g.fillStyle = ['#ff2bd6', '#22e4ff', '#ffb01a', '#3aff8a', '#8a6aff', '#ff5a3a'][i]; for (let x = 6; x < w - 8;) { const L = 8 + r() * 26; if (r() < 0.75) g.fillRect(x, y, L, 12); x += L + 2; } }
  g.fillStyle = '#fff'; g.fillRect(w * 0.6, 4, 1.5, h - 8);
});
cell('cdj', 1280, 640, 256, 128, (g, w, h, r) => {
  g.fillStyle = '#05070c'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#3a8aff'; g.lineWidth = 1; for (let x = 0; x < w; x++) { const a = (Math.sin(x * 0.21) * 0.5 + Math.sin(x * 0.047) * 0.5 + (r() - 0.5) * 0.6) * h * 0.22; g.beginPath(); g.moveTo(x, h * 0.4 - Math.abs(a)); g.lineTo(x, h * 0.4 + Math.abs(a)); g.stroke(); }
  g.fillStyle = '#ff3a3a'; g.fillRect(w * 0.5, 6, 2, h * 0.7); txt(g, '126.00', 40, h - 18, 18, '#fff', { font: MONO }); txt(g, '-03:41', w - 46, h - 18, 18, '#ffb01a', { font: MONO });
});
cell('djfront', 1536, 640, 256, 128, (g, w, h) => { g.fillStyle = '#050505'; g.fillRect(0, 0, w, h); txt(g, 'NULLROOM', w / 2, h / 2 + 2, 44, '#f4f4f4', { font: HEAVY, maxW: w - 30 }); g.fillStyle = '#ff2bd6'; g.fillRect(18, h - 22, w - 36, 4); g.fillStyle = '#22e4ff'; g.fillRect(18, 18, w - 36, 4); });
cell('idcheck', 1792, 640, 256, 128, (g, w, h) => { g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, w, h); g.fillStyle = '#c81e2a'; g.fillRect(0, h - 26, w, 26); txt(g, 'ID CHECK', w / 2, 46, 48, '#fff', { font: HEAVY, maxW: w - 24 }); txt(g, '18+  ·  PHOTO ID ONLY', w / 2, h - 13, 16, '#fff', { maxW: w - 20 }); });
cell('queue', 1792, 768, 256, 128, (g, w, h) => { g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12); txt(g, 'QUEUE HERE', w / 2, 44, 36, '#fff', { font: HEAVY, maxW: w - 30 }); txt(g, 'GUESTLIST  ·  LEFT DOOR', w / 2, 88, 18, '#22e4ff', { maxW: w - 30 }); });
cell('sky', 1792, 896, 256, 128, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.6, 'rgba(40,30,60,.5)'); q.addColorStop(1, 'rgba(90,60,80,1)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });

// ---- row D: graffiti, stickers, windows across the street
function tag(g, w, h, r, s, fill, outline, o = {}) {
  g.save(); g.translate(w / 2, h / 2 + 6); g.rotate(o.rot ?? -0.06);
  const z = fitFont(g, s, o.size ?? 130, w * 0.9, { font: HEAVY }); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = z * 0.32; g.strokeStyle = '#0c0c0c'; g.strokeText(s, 6, 8);
  g.lineWidth = z * 0.2; g.strokeStyle = outline; g.strokeText(s, 0, 0);
  const q = g.createLinearGradient(0, -z / 2, 0, z / 2); q.addColorStop(0, fill[0]); q.addColorStop(1, fill[1]); g.fillStyle = q; g.fillText(s, 0, 0);
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.75)'; g.beginPath(); for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * w * 0.8, y = -z * 0.25; g.moveTo(x, y); g.lineTo(x + 8 + r() * 10, y - 4); } g.stroke();
  g.restore();
  g.strokeStyle = outline; for (let i = 0; i < 9; i++) { const x = w * (0.12 + r() * 0.76), y = h * (0.62 + r() * 0.12); g.lineWidth = 2 + r() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 2, y + 12 + r() * 40); g.stroke(); }
}
cell('g1', 0, 768, 512, 256, (g, w, h, r) => tag(g, w, h, r, 'VEXA', ['#22e4ff', '#2a5bff'], '#ff2bd6'));
cell('g2', 512, 768, 512, 256, (g, w, h, r) => tag(g, w, h, r, 'K0DE', ['#c8ff1a', '#2aa83a'], '#111111', { rot: 0.05 }));
cell('stickers', 1024, 768, 256, 256, (g, w, h, r) => {
  g.fillStyle = '#18181a'; g.fillRect(0, 0, w, h);
  const words = ['NR', '4/4', 'BASS', 'NO SLEEP', '303', 'DANCE', 'ACID', 'LOVE', '808', 'KICK', 'XO', 'RAVE'];
  for (let i = 0; i < 46; i++) { const x = r() * w, y = r() * h, s = 18 + r() * 30, c = ['#ff2bd6', '#22e4ff', '#ffd21a', '#f4f4f4', '#3aff8a', '#ff5a3a', '#8a6aff'][i % 7];
    g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 0.9); g.fillStyle = c;
    if (i % 3 === 0) { g.beginPath(); g.arc(0, 0, s * 0.6, 0, TAU); g.fill(); } else g.fillRect(-s, -s * 0.4, s * 2, s * 0.8);
    txt(g, words[i % words.length], 0, 0, s * 0.5, i % 2 ? '#111' : '#fff', { font: HEAVY, maxW: s * 1.7 }); g.restore(); }
  for (let i = 0; i < 20; i++) { g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(r() * w, r() * h); g.lineTo(r() * w, r() * h); g.stroke(); }
});
function windowCell(g, w, h, r, v) {
  g.fillStyle = '#16130f'; g.fillRect(0, 0, w, h);
  const x0 = 5, y0 = 5, iw = w - 10, ih = h - 12;
  if (v < 4) { const pal = [['#ffd8a0', '#8a5020'], ['#a8c0ff', '#202a50'], ['#ffc890', '#5a2a10'], ['#e8f0ff', '#606870']][v]; const q = g.createLinearGradient(0, y0, 0, y0 + ih); q.addColorStop(0, pal[0]); q.addColorStop(1, pal[1]); g.fillStyle = q; g.fillRect(x0, y0, iw, ih); g.fillStyle = 'rgba(30,20,12,.5)'; g.fillRect(x0 + iw * 0.6, y0 + ih * 0.55, iw * 0.4, ih * 0.45); if (v === 2) for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(120,80,40,.5)'; g.fillRect(x0, y0 + i * 6, iw, 3); } }
  else { const q = g.createLinearGradient(0, y0, 0, y0 + ih); q.addColorStop(0, '#1a2030'); q.addColorStop(1, '#06080e'); g.fillStyle = q; g.fillRect(x0, y0, iw, ih); if (v === 6) { g.fillStyle = 'rgba(255,60,200,.25)'; g.fillRect(x0, y0 + ih * 0.6, iw, ih * 0.4); } }
  g.fillStyle = '#2a2622'; g.fillRect(w / 2 - 2, y0, 4, ih); g.fillRect(x0, y0 + ih * 0.48, iw, 4); g.fillStyle = '#4a443c'; g.fillRect(0, h - 7, w, 7);
}
for (let v = 0; v < 8; v++) cell('w' + v, 1280 + v * 64, 768, 64, 128, (g, w, h, r) => windowCell(g, w, h, r, v));
cell('shutter', 1280, 896, 512, 128, (g, w, h, r) => {
  for (let y = 0; y < h; y += 8) { const q = g.createLinearGradient(0, y, 0, y + 8); q.addColorStop(0, '#8a8c90'); q.addColorStop(1, '#4a4c50'); g.fillStyle = q; g.fillRect(0, y, w, 8); }
  tag(g, w, h, r, 'NOCT', ['#ff5a3a', '#ff2bd6'], '#111', { size: 90, rot: 0.02 }); grime(g, w, h, r, 1);
});

// ---- row E: the toilets (signs, scrawl, a tag), the booths, the upstairs lounge
cell('g3', 0, 1024, 512, 256, (g, w, h, r) => tag(g, w, h, r, 'MURK', ['#ffd21a', '#ff6a00'], '#2a5bff', { rot: -0.03 }));
cell('scrawl', 512, 1024, 256, 256, (g, w, h, r) => {   // marker on a cubicle wall
  g.fillStyle = '#b9bcb8'; g.fillRect(0, 0, w, h);
  const ink = ['#1a1a1a', '#23308a', '#9a1a18', '#1a5a24', '#1a1a1a'];
  const lines = ['J + R', 'NO SLEEP TIL MONDAY', 'call ur mum', 'KICK DRUM 4EVER', 'who took my lighter??', 'B. was here', '3AM CLUB', 'ACID SAVED ME', 'dont trust the DJ', 'ok', 'MORE BASS'];
  lines.forEach((s, i) => { g.save(); g.translate(14 + r() * (w * 0.35), 18 + i * 22 + r() * 6); g.rotate((r() - 0.5) * 0.35); txt(g, s, 0, 0, 13 + r() * 7, ink[i % ink.length], { align: 'left', maxW: w - 30, font: i % 3 ? COND : SANS, weight: i % 2 ? 'bold' : 'normal' }); g.restore(); });
  g.strokeStyle = '#1a1a1a'; g.lineWidth = 2; for (let k = 0; k < 2; k++) { const x0 = 150 + k * 40, y0 = 190 + k * 20; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(x0 + i * 6, y0); g.lineTo(x0 + i * 6 + 1, y0 + 22); g.stroke(); } g.beginPath(); g.moveTo(x0 - 3, y0 + 18); g.lineTo(x0 + 28, y0 + 4); g.stroke(); }
  g.strokeStyle = '#9a1a18'; g.lineWidth = 2.5; g.beginPath(); g.arc(200, 60, 10, PI, 0); g.arc(220, 60, 10, PI, 0); g.lineTo(210, 84); g.closePath(); g.stroke();
  grime(g, w, h, r, 0.7);
});
const loo = (g, w, h, dress, word) => {
  g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ddd'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
  g.fillStyle = '#eee'; const x = 56; g.beginPath(); g.arc(x, 32, 11, 0, TAU); g.fill();
  if (dress) { g.beginPath(); g.moveTo(x - 8, 46); g.lineTo(x + 8, 46); g.lineTo(x + 19, 88); g.lineTo(x - 19, 88); g.fill(); } else g.fillRect(x - 12, 46, 24, 42);
  g.fillRect(x - 10, 88, 7, 28); g.fillRect(x + 3, 88, 7, 28);
  txt(g, word, 168, h / 2 + 2, 44, '#fff', { font: HEAVY, maxW: w - 120 });
};
cell('men', 768, 1024, 256, 128, (g, w, h) => loo(g, w, h, 0, 'MEN'));
cell('women', 768, 1152, 256, 128, (g, w, h) => loo(g, w, h, 1, 'WOMEN'));
cell('private', 1024, 1024, 256, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); neon(g, 'PRIVATE', w / 2, h / 2 + 4, 64, '#ff2bd6', { font: HEAVY, maxW: w - 36 }); });
cell('oneper', 1024, 1152, 256, 128, (g, w, h, r) => {
  g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#c81e2a'; g.fillRect(0, 0, w, 30);
  txt(g, 'NOTICE', w / 2, 16, 20, '#fff', { font: HEAVY }); txt(g, 'ONE PERSON PER CUBICLE', w / 2, 56, 20, '#111', { font: HEAVY, maxW: w - 20 });
  txt(g, 'staff check every 15 minutes', w / 2, 84, 15, '#333', { maxW: w - 20 }); txt(g, 'NO SMOKING · NO GLASS', w / 2, 108, 14, '#c81e2a', { maxW: w - 20 }); grime(g, w, h, r, 0.5);
});
cell('lounge', 1280, 1024, 512, 256, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  neonPath(g, '#ffb01a', 5, () => { g.beginPath(); g.arc(w / 2, h * 0.47, 92, PI * 1.05, PI * 1.95); });
  neon(g, 'HALFLIGHT', w / 2, h * 0.5, 92, '#ffb01a', { font: HEAVY, maxW: w - 60 });
  neon(g, 'LOUNGE  ·  BAR', w / 2, h * 0.8, 30, '#22e4ff', { maxW: w * 0.7 });
});
const arrowSign = (g, w, h, dir, a, b) => {
  g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#eee'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
  g.fillStyle = '#ff2bd6'; g.save(); g.translate(44, h / 2); g.rotate(dir); g.beginPath(); g.moveTo(0, -30); g.lineTo(24, -4); g.lineTo(9, -4); g.lineTo(9, 28); g.lineTo(-9, 28); g.lineTo(-9, -4); g.lineTo(-24, -4); g.closePath(); g.fill(); g.restore();
  txt(g, a, 160, 44, 28, '#fff', { font: HEAVY, maxW: 168 }); txt(g, b, 160, 86, 18, '#22e4ff', { maxW: 168 });
};
cell('up', 1792, 1024, 256, 128, (g, w, h) => arrowSign(g, w, h, 0, 'UPSTAIRS', 'LOUNGE · BAR · WC'));
cell('down', 1792, 1152, 256, 128, (g, w, h) => arrowSign(g, w, h, PI, 'DOWN', 'DANCE FLOOR · EXIT'));

let ATLAS = null;
function atlasTexture() {
  if (ATLAS) return ATLAS;
  const c = document.createElement('canvas'); c.width = AW; c.height = AH; const g = c.getContext('2d');
  DRAW.forEach(([name, fn], i) => { const [x, y, w, h] = CELLS[name]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(g, w, h, rng(2000 + i * 77)); g.restore(); });
  ATLAS = new THREE.CanvasTexture(c); ATLAS.colorSpace = THREE.SRGBColorSpace; ATLAS.anisotropy = 4;
  return ATLAS;
}
function cellUV(name) { const [x, y, w, h] = CELLS[name]; return [(x + 2) / AW, 1 - (y + h - 2) / AH, (x + w - 2) / AW, 1 - (y + 2) / AH]; }
// which way a face looks: right and up across it, and its normal
const FACES = { '+z': [[1, 0, 0], [0, 1, 0], [0, 0, 1]], '-z': [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], '+x': [[0, 0, -1], [0, 1, 0], [1, 0, 0]], '-x': [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], up: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], down: [[1, 0, 0], [0, 0, 1], [0, -1, 0]] };

// The static sign meshes (glow: lit from inside; lit: painted, takes the baked light; add: neon)
function buildSigns(k, FX) {
  const tex = atlasTexture();
  const mats = {
    glow: new THREE.MeshBasicMaterial({ map: tex, vertexColors: true }),
    lit: new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    add: new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }),
  };
  const c3 = new THREE.Color(), amb = (c3.setHex(k.amb[0]), [c3.r * k.amb[1], c3.g * k.amb[1], c3.b * k.amb[1]]), L = [0, 0, 0], near = [];
  let tris = 0, calls = 0;
  for (const [type, list] of Object.entries(FX)) {
    if (!list.length) continue;
    const P = [], U = [], C = [], I = [];
    for (const q of list) {
      let [R0, U0, N] = FACES[q.face]; const c = Math.cos(q.rot ?? 0), s = Math.sin(q.rot ?? 0);
      if (q.ry) { const cy = Math.cos(q.ry), sy = Math.sin(q.ry), Y = v => [v[0] * cy + v[2] * sy, v[1], -v[0] * sy + v[2] * cy]; R0 = Y(R0); U0 = Y(U0); N = Y(N); }   // turned about y (a sign on a door standing ajar)
      const ax = R0.map((v, i) => v * c + U0[i] * s), bx = R0.map((v, i) => -v * s + U0[i] * c);
      const [u0, v0, u1, v1] = cellUV(q.cell), tint = typeof q.tint === 'number' ? [q.tint, q.tint, q.tint] : q.tint;
      const nu = type === 'lit' ? Math.max(1, Math.round(q.w / 0.7)) : 1, nv = type === 'lit' ? Math.max(1, Math.round(q.h / 0.7)) : 1, base = P.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const fu = i / nu - 0.5, fv = j / nv - 0.5, x = q.x + ax[0] * fu * q.w + bx[0] * fv * q.h, y = q.y + ax[1] * fu * q.w + bx[1] * fv * q.h, z = q.z + ax[2] * fu * q.w + bx[2] * fv * q.h;
        P.push(x, y, z); U.push(u0 + (u1 - u0) * (i / nu), v0 + (v1 - v0) * (j / nv));
        if (type === 'lit') { const ao = k._ao(k._G, x, y, z, N[0], N[1], N[2], near); k._direct(x, y, z, N[0], N[1], N[2], L, ao); for (let e = 0; e < 3; e++) C.push(Math.min(1.8, amb[e] * ao + L[e]) * tint[e]); }
        else C.push(...tint);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * (nu + 1) + i, r = p + nu + 1; I.push(p, p + 1, r, p + 1, r + 1, r); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mats[type]); m.name = 'club:' + type; m.matrixAutoUpdate = false; m.renderOrder = type === 'add' ? 3 : type === 'lit' ? 1 : 0;
    k.group.add(m); tris += I.length / 3; calls++;
  }
  return { tris, calls };
}

// ------------------------------------------------------------------ the light show
// One small texture: an LED floor tile, an LED pixel, a soft glow, a strip segment,
// a beam (bright at the lamp, fading out), a laser line, a soft pool.
let FXT = null;
function fxTexture() {
  if (FXT) return FXT;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  // tile (0,0)-(128,128): frosted square, bright middle, dark grout
  { const q = g.createRadialGradient(64, 64, 4, 64, 64, 70); q.addColorStop(0, '#fff'); q.addColorStop(0.7, '#d8d8d8'); q.addColorStop(1, '#8a8a8a'); g.fillStyle = q; g.fillRect(6, 6, 116, 116); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.strokeRect(10, 10, 108, 108); g.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 6; i++) g.fillRect(6, 6 + i * 20, 116, 1); }
  // pixel (128,0)-(256,128)
  { const q = g.createRadialGradient(192, 64, 0, 192, 64, 58); q.addColorStop(0, '#fff'); q.addColorStop(0.55, '#f0f0f0'); q.addColorStop(0.8, '#404040'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(128, 0, 128, 128); }
  // glow (256,0)-(384,128)
  { const q = g.createRadialGradient(320, 64, 0, 320, 64, 62); q.addColorStop(0, '#fff'); q.addColorStop(0.2, 'rgba(255,255,255,.55)'); q.addColorStop(0.55, 'rgba(255,255,255,.12)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(256, 0, 128, 128); }
  // strip (384,0)-(512,128): a lit diffuser, soft at the ends
  { const q = g.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, '#000'); q.addColorStop(0.3, '#bbb'); q.addColorStop(0.5, '#fff'); q.addColorStop(0.7, '#bbb'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(388, 0, 120, 128); }
  // beam (0,128)-(128,512): bright at the top (v = 1), fading down; soft at the sides
  { const im = g.getImageData(0, 128, 128, 384); for (let y = 0; y < 384; y++) for (let x = 0; x < 128; x++) { const t = y / 383, a = Math.pow(1 - t, 1.6) * (0.25 + 0.75 * Math.exp(-t * 5)), sx = Math.sin(x / 127 * PI), v = 255 * a * (0.35 + 0.65 * sx); const i = (y * 128 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } g.putImageData(im, 0, 128); }
  // laser (128,128)-(256,256): a thin hot line across u
  { const im = g.getImageData(128, 128, 128, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const d = Math.abs(x - 63.5) / 64, v = 255 * (Math.exp(-d * d * 60) + 0.25 * Math.exp(-d * d * 6)); const i = (y * 128 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = Math.min(255, v); im.data[i + 3] = 255; } g.putImageData(im, 128, 128); }
  // pool (256,128)-(384,256): wide soft falloff
  { const q = g.createRadialGradient(320, 192, 0, 320, 192, 62); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.5, 'rgba(255,255,255,.45)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(256, 128, 128, 128); }
  FXT = new THREE.CanvasTexture(c); FXT.colorSpace = THREE.SRGBColorSpace; FXT.anisotropy = 4;
  return FXT;
}
const UVR = (x, y, w, h, p = 2) => [(x + p) / 512, 1 - (y + h - p) / 512, (x + w - p) / 512, 1 - (y + p) / 512];
const UV = { tile: UVR(0, 0, 128, 128, 1), pixel: UVR(128, 0, 128, 128, 1), glow: UVR(256, 0, 128, 128), strip: UVR(384, 0, 128, 128), beam: UVR(0, 128, 128, 384), laser: UVR(128, 128, 128, 128), pool: UVR(256, 128, 128, 128) };
// growable vertex buffers for the dynamic meshes
class Dyn {
  constructor() { this.P = []; this.U = []; this.C = []; this.I = []; }
  get n() { return this.P.length / 3; }
  // a rectangle centred on c, across R and U (normal = R x U), w x h, uv rect
  quad(c, R, U, w, h, uv) {
    const b = this.n;
    for (const [fu, fv] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { this.P.push(c[0] + R[0] * fu * w + U[0] * fv * h, c[1] + R[1] * fu * w + U[1] * fv * h, c[2] + R[2] * fu * w + U[2] * fv * h); this.U.push(fu < 0 ? uv[0] : uv[2], fv < 0 ? uv[1] : uv[3]); this.C.push(0, 0, 0); }
    this.I.push(b, b + 1, b + 2, b, b + 2, b + 3); return b;
  }
  face(c, f, w, h, uv) { const [R, U] = FACES[f]; return this.quad(c, R, U, w, h, uv); }
  // three crossed cards (a glow seen from anywhere)
  star(c, s, uv = UV.glow) { const b = this.n; this.quad(c, [1, 0, 0], [0, 1, 0], s, s, uv); this.quad(c, [0, 0, 1], [0, 1, 0], s, s, uv); this.quad(c, [1, 0, 0], [0, 0, 1], s, s, uv); return b; }
  // n vertices whose positions are written every frame, with their own index pattern
  raw(nv, uvs, idx) { const b = this.n; for (let i = 0; i < nv; i++) { this.P.push(0, -50, 0); this.U.push(...uvs[i]); this.C.push(0, 0, 0); } for (const i of idx) this.I.push(b + i); return b; }
  mesh(mat, name) {
    const g = new THREE.BufferGeometry();
    const pa = new THREE.BufferAttribute(new Float32Array(this.P), 3), ca = new THREE.BufferAttribute(new Float32Array(this.C), 3);
    pa.setUsage(THREE.DynamicDrawUsage); ca.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', pa); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('color', ca); g.setIndex(this.I);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(10, 4.7, -12), 30);
    const m = new THREE.Mesh(g, mat); m.name = name; m.matrixAutoUpdate = false; m.frustumCulled = false;
    this.pos = pa.array; this.col = ca.array; this.pa = pa; this.ca = ca; this.m = m;
    return m;
  }
  setCol(b, nv, r, g, bl) { const C = this.col; for (let i = b; i < b + nv; i++) { C[i * 3] = r; C[i * 3 + 1] = g; C[i * 3 + 2] = bl; } }
}

// colours: pairs per phrase (linear)
const PALS = [[0xff1ec8, 0x19d6ff], [0xff2a1a, 0xffa01a], [0x3a4bff, 0xb23aff], [0x19ff8a, 0x1ec8ff], [0xff5a00, 0xff1e8c], [0x00e5ff, 0x2a5bff], [0xc8ff1a, 0xff1ec8], [0xb0a0ff, 0x7a2aff]].map(p => p.map(hexLin));
const LASERS = [0x20ff40, 0xff1a1a, 0x1ad8ff, 0x9a3aff].map(hexLin);
const hsv = (h, s, v) => { h = ((h % 1) + 1) % 1; const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s); return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6].map(x => x * x); };

let ST = null;   // the show's state (one club at a time)

// what's in the show, built once the kit has finished
function buildShow(k, spec) {
  const group = k.group, tex = fxTexture();
  // ---- opaque: LED floor, LED wall, LED strips
  const led = new Dyn();
  const floor = [];
  for (let j = 0; j < FLOOR.nz; j++) for (let i = 0; i < FLOOR.nx; i++) floor.push(led.face([FLOOR.x0 + i + 0.5, 0.012, FLOOR.z0 + j + 0.5], 'up', 0.985, 0.985, UV.tile));
  const LW = spec.ledWall, wall = [];
  for (let j = 0; j < LW.ny; j++) for (let i = 0; i < LW.nx; i++) wall.push(led.face([LW.x0 + (i + 0.5) * LW.p, LW.y0 + (j + 0.5) * LW.p, LW.z], '+z', LW.p, LW.p, UV.pixel));
  const strips = spec.strips.map(s => { const out = []; for (let i = 0; i < s.n; i++) { const t = (i + 0.5) / s.n; out.push(led.face([mix(s.a[0], s.b[0], t), mix(s.a[1], s.b[1], t), mix(s.a[2], s.b[2], t)], s.face, s.len / s.n * (s.vert ? s.w : 1.02), s.vert ? s.len / s.n * 1.02 : s.w, UV.strip)); } return out; });
  // the logo on the LED wall: a mask of the word
  const mask = new Float32Array(LW.nx * LW.ny);
  { const c = document.createElement('canvas'); c.width = LW.nx; c.height = LW.ny; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; let z = Math.round(LW.ny * 0.5); font(g, z, { font: HEAVY }); while (g.measureText('NULL').width > LW.nx - 4 && z > 5) { z--; font(g, z, { font: HEAVY }); } g.fillText('NULL', LW.nx / 2, LW.ny * 0.27); g.fillText('ROOM', LW.nx / 2, LW.ny * 0.77); const d = g.getImageData(0, 0, c.width, c.height).data; for (let j = 0; j < LW.ny; j++) for (let i = 0; i < LW.nx; i++) mask[j * LW.nx + i] = d[((LW.ny - 1 - j) * LW.nx + i) * 4] / 255; }
  const ledMat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true });
  const ledMesh = led.mesh(ledMat, 'club:led');
  ledMesh.onBeforeRender = (r, scene, cam) => { if (ST) { ST.scene = scene; ST.cam = cam; } };
  group.add(ledMesh);

  // ---- additive: beams, floor spots, lens glows, lasers, strobes, wall washes
  const add = new Dyn(), SEG = 12;
  const coneUV = [], coneIdx = [];
  for (let i = 0; i <= SEG; i++) { const u = mix(UV.beam[0], UV.beam[2], i / SEG); coneUV.push([u, UV.beam[3]], [u, UV.beam[1]]); }
  for (let i = 0; i < SEG; i++) { const a = i * 2; coneIdx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  const heads = spec.heads.map((p, i) => ({ p, cone: add.raw((SEG + 1) * 2, coneUV, coneIdx), spot: add.raw(4, [[UV.pool[0], UV.pool[1]], [UV.pool[2], UV.pool[1]], [UV.pool[2], UV.pool[3]], [UV.pool[0], UV.pool[3]]], [0, 1, 2, 0, 2, 3]), lens: add.star([p[0], p[1] - 0.02, p[2]], 0.5), i }));
  const lzUV = [[UV.laser[0], UV.laser[1]], [UV.laser[2], UV.laser[1]], [UV.laser[2], UV.laser[3]], [UV.laser[0], UV.laser[3]]], q4 = [0, 1, 2, 0, 2, 3];
  const lasers = spec.lasers.map(p => ({ p, beams: Array.from({ length: 9 }, () => ({ a: add.raw(4, lzUV, q4), b: add.raw(4, lzUV, q4), dot: add.raw(4, [[UV.glow[0], UV.glow[1]], [UV.glow[2], UV.glow[1]], [UV.glow[2], UV.glow[3]], [UV.glow[0], UV.glow[3]]], q4) })), lens: add.star(p, 0.35) }));
  const strobes = spec.strobes.map(p => ({ p, glow: add.star(p, 1.4), pool: add.face([p[0], 0.02, p[2]], 'up', 7, 7, UV.pool) }));
  const washes = spec.washes.map(w => ({ ...w, b: add.face(w.c, w.f, w.w, w.h, UV.pool) }));
  const addMat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const addMesh = add.mesh(addMat, 'club:show'); addMesh.renderOrder = 4; group.add(addMesh);

  // ---- two coloured lights for the bodies and loose things on the floor
  const pl = [new THREE.PointLight(0xff00ff, 0, 11, 2), new THREE.PointLight(0x00ffff, 0, 11, 2)];
  pl[0].position.set(FCX - 4, 4.4, FCZ); pl[1].position.set(FCX + 4, 4.4, FCZ);
  for (const l of pl) { l.name = 'club:light'; group.add(l); }

  ST = { led, add, floor, wall, strips, mask, LW, heads, lasers, strobes, washes, pl, clock: 0, inW: 0, scene: null, cam: null, fogObj: null, fogBase: null, hemi: null, hemiBase: null };
  return 2;
}

// ray from p along d (unit) to the inside of a box: distance (and which way it left: 'x', 'y' or 'z')
let _hitAx = 'y';
function roomHit(p, d, R = ROOM, y0 = 0.01) {
  let t = 60; _hitAx = 'y';
  const T = (v, ax) => { if (v < t) { t = v; _hitAx = ax; } };
  if (d[0] > 1e-5) T((R.x1 - 0.12 - p[0]) / d[0], 'x'); else if (d[0] < -1e-5) T((R.x0 + 0.12 - p[0]) / d[0], 'x');
  if (d[1] > 1e-5) T((R.h - 0.05 - p[1]) / d[1], 'y'); else if (d[1] < -1e-5) T((y0 - p[1]) / d[1], 'y');
  if (d[2] > 1e-5) T((R.z1 - 0.12 - p[2]) / d[2], 'z'); else if (d[2] < -1e-5) T((R.z0 + 0.12 - p[2]) / d[2], 'z');
  return Math.max(0.1, t);
}
// a beam from the truss: across the atrium, then on under the balconies or over them (it stops on the slab's edge)
const ATRB = { x0: ATR.x0 + 0.12, x1: ATR.x1 - 0.12, z0: ATR.z0, z1: ATR.z1 + 0.12, h: TOPH };
function beamLen(p, d) {
  const t = roomHit(p, d, ATRB);
  if (_hitAx === 'y' || (_hitAx === 'z' && d[2] < 0)) return t;
  const y = p[1] + d[1] * t;
  if (y < SB - 0.03) return roomHit(p, d, { ...ROOM, h: SB + 0.05 });
  if (y > UP + 0.03) return roomHit(p, d, ROOM, UP + 0.01);
  return t;
}
const _u = [0, 0, 0], _v = [0, 0, 0];
function basis(d) {   // two unit vectors across d
  const a = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  _u[0] = d[1] * a[2] - d[2] * a[1]; _u[1] = d[2] * a[0] - d[0] * a[2]; _u[2] = d[0] * a[1] - d[1] * a[0];
  let l = Math.hypot(_u[0], _u[1], _u[2]); _u[0] /= l; _u[1] /= l; _u[2] /= l;
  _v[0] = d[1] * _u[2] - d[2] * _u[1]; _v[1] = d[2] * _u[0] - d[0] * _u[2]; _v[2] = d[0] * _u[1] - d[1] * _u[0];
}
function setV(P, i, x, y, z) { P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; }
// a thin line as a flat card across u (written into 4 vertices)
function card(P, b, p, d, L, u, w) { const hx = u[0] * w, hy = u[1] * w, hz = u[2] * w, ex = p[0] + d[0] * L, ey = p[1] + d[1] * L, ez = p[2] + d[2] * L; setV(P, b, p[0] - hx, p[1] - hy, p[2] - hz); setV(P, b + 1, p[0] + hx, p[1] + hy, p[2] + hz); setV(P, b + 2, ex + hx, ey + hy, ez + hz); setV(P, b + 3, ex - hx, ey - hy, ez - hz); }

const _c = new THREE.Color();
// Animate the show. beat = { bpm, phase (0..1 in the beat), bar (beats so far) } or null.
function showFrame(t, dt, beat) {
  const F = ST; if (!F) return;
  dt = Math.min(0.1, dt || 0.016);
  const live = !!beat;
  let bt;
  if (live) bt = (beat.bar ?? 0) + (beat.phase ?? 0); else { F.clock += dt * 2; bt = F.clock; }   // no music: a slow 120 bpm idle show
  const ph = bt - Math.floor(bt), bi = Math.floor(bt), phrase = Math.floor(bt / 32), inP = bt - phrase * 32;
  const kick = Math.exp(-ph * 5) * (live ? 1 : 0.45), soft = live ? 1 : 0.6;
  const [A, B] = PALS[(phrase * 5 + 3) % PALS.length];
  const build = live && inP >= 28, drop = live && inP < 1;
  const strobe = live ? Math.max(build ? Math.exp(-ph * 16) : 0, drop ? Math.exp(-inP * 3) * 0.8 : 0) : 0;
  const mode = Math.floor(hash(phrase * 1.7) * 4), fmode = Math.floor(hash(phrase * 2.3 + 1) * 5), wmode = build ? 2 : Math.floor(hash(phrase * 3.1 + 2) * 4);
  // room light: how much the camera is in the main hall (on the floor or up on the balcony)
  if (F.cam) { const e = F.cam.matrixWorld.elements, cx = e[12], cz = e[14], inside = cx > ROOM.x0 && cx < ROOM.x1 && cz > ROOM.z0 && cz < ROOM.z1 ? 1 : 0; F.inW += (inside - F.inW) * Math.min(1, dt * 3); }

  // ---- LED floor
  const led = F.led, LC = led.col;
  const put = (b, r, g, bl) => { for (let v = b; v < b + 4; v++) { LC[v * 3] = r; LC[v * 3 + 1] = g; LC[v * 3 + 2] = bl; } };
  const nx = FLOOR.nx, nz = FLOOR.nz, cxF = (nx - 1) / 2, czF = (nz - 1) / 2;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    let r, g, b, v, c;
    if (fmode === 0) { const on = (i + j + bi) & 1; v = on ? 0.35 + 1.0 * kick : 0.06; c = on ? A : B; r = c[0] * v; g = c[1] * v; b = c[2] * v; }
    else if (fmode === 1) { const d = Math.hypot(i - cxF, (j - czF) * 1.2), w = Math.max(0, Math.cos((d - ph * 7) * 1.1)); v = w ** 3; r = mix(B[0] * 0.08, A[0] * 1.3, v); g = mix(B[1] * 0.08, A[1] * 1.3, v); b = mix(B[2] * 0.08, A[2] * 1.3, v); }
    else if (fmode === 2) { const pos = ((bt % 4) / 4) * (nx + 4) - 2, dir = (bi >> 2) & 1 ? nx - 1 - i : i; v = Math.max(0, 1 - Math.abs(dir - pos) / 1.6); c = j & 1 ? A : B; r = c[0] * (0.06 + 1.2 * v); g = c[1] * (0.06 + 1.2 * v); b = c[2] * (0.06 + 1.2 * v); }
    else if (fmode === 3) { const h = hash(i * 31.7 + j * 17.3 + bi * 7.1); v = h > 0.62 ? (0.25 + kick) : 0.04; c = h > 0.81 ? A : B; r = c[0] * v; g = c[1] * v; b = c[2] * v; }
    else { const col = hsv((i + j) * 0.06 + bt * 0.12, 0.9, 0.55 + 0.45 * kick); r = col[0]; g = col[1]; b = col[2]; }
    r *= soft; g *= soft; b *= soft;
    if (strobe > 0.05) { r += strobe * 0.6; g += strobe * 0.6; b += strobe * 0.6; }
    put(F.floor[j * nx + i], r, g, b);
  }
  // ---- LED wall
  const LW = F.LW;
  for (let j = 0; j < LW.ny; j++) for (let i = 0; i < LW.nx; i++) {
    let v = 0, mixT = j / LW.ny;
    if (wmode === 0) { const hgt = (0.2 + 0.65 * kick * (0.6 + 0.4 * hash(i * 3.3 + bi))) * (0.55 + 0.45 * Math.sin(i * 0.45 + bt * 1.7)); v = j / LW.ny < hgt ? 1 : 0.02; }
    else if (wmode === 1) { const d = Math.hypot(i - LW.nx / 2, (j - LW.ny / 2) * 1.1); v = Math.max(0, Math.sin(d * 0.55 - bt * PI)) ** 4; mixT = (d / 24) % 1; }
    else if (wmode === 2) { const m = F.mask[j * LW.nx + i], scan = Math.abs(((bt * 0.5) % 1) * LW.ny - j) < 1.5 ? 0.4 : 0; v = m * (0.55 + 0.6 * kick) + scan * 0.3 + 0.02; mixT = m > 0.5 ? 0 : 1; }
    else { v = (Math.sin(i * 0.23 + bt * 0.8) + Math.sin(j * 0.31 - bt * 1.1) + Math.sin((i + j) * 0.17 + bt * 0.6)) / 3; mixT = 0.5 + 0.5 * v; v = 0.2 + 0.55 * (0.5 + 0.5 * v) + 0.35 * kick; }
    v *= soft;
    const r = mix(A[0], B[0], mixT) * v + strobe * 0.5, g = mix(A[1], B[1], mixT) * v + strobe * 0.5, b = mix(A[2], B[2], mixT) * v + strobe * 0.5;
    put(F.wall[j * LW.nx + i], r, g, b);
  }
  // ---- strips: a chase along each
  F.strips.forEach((s, si) => s.forEach((b, i) => { const w = 0.5 + 0.5 * Math.sin(i * 0.6 - bt * PI * (si & 1 ? -1 : 1)); const k2 = (0.35 + 0.8 * kick) * soft; put(b, mix(A[0], B[0], w) * k2, mix(A[1], B[1], w) * k2, mix(A[2], B[2], w) * k2); }));
  led.ca.needsUpdate = true;

  // ---- moving heads
  const add = F.add, P = add.pos, C = add.col, d = [0, 0, 0];
  for (const h of F.heads) {
    const p = h.p, i = h.i, front = p[2] > FCZ;
    let tx, ty, tz;
    if (mode === 0) { tx = FCX + 6.5 * Math.sin(TAU * bt / 8 + i * 0.8); ty = 0; tz = FCZ + 4.6 * Math.cos(TAU * bt / 11 + i * 1.1); }
    else if (mode === 1) { tx = FCX + 11 * Math.sin(TAU * bt / 4 + (i % 4) * 0.55); ty = 1.0 + 6.5 * (0.5 + 0.5 * Math.sin(TAU * bt / 2 + i)); tz = front ? ROOM.z1 : ROOM.z0; }   // sweeping the walls, the balconies, the crowd up there
    else if (mode === 2) { const a = TAU * bt / 4 + i * HP; tx = p[0] + Math.cos(a) * 2.6; ty = 0; tz = p[2] + Math.sin(a) * 2.6 + (front ? 2 : -2); }
    else { const a = TAU * bt / 8; tx = FCX + Math.cos(a) * 2.2; ty = 0; tz = FCZ + Math.sin(a) * 1.7; }
    d[0] = tx - p[0]; d[1] = ty - p[1]; d[2] = tz - p[2]; const l = Math.hypot(d[0], d[1], d[2]); d[0] /= l; d[1] /= l; d[2] /= l;
    const L = Math.min(beamLen(p, d), 30), spread = mode === 3 ? 0.035 : 0.06, r0 = 0.07, r1 = r0 + L * spread;
    basis(d);
    for (let s = 0; s <= SEGN; s++) { const a = s / SEGN * TAU, ca = Math.cos(a), sa = Math.sin(a), ox = _u[0] * ca + _v[0] * sa, oy = _u[1] * ca + _v[1] * sa, oz = _u[2] * ca + _v[2] * sa; setV(P, h.cone + s * 2, p[0] + ox * r0, p[1] + oy * r0, p[2] + oz * r0); setV(P, h.cone + s * 2 + 1, p[0] + d[0] * L + ox * r1, p[1] + d[1] * L + oy * r1, p[2] + d[2] * L + oz * r1); }
    const c = (i + (mode === 1 ? bi : 0)) & 1 ? A : B, gate = mode === 2 && ((bi + i) & 3) === 0 ? 0.25 : 1, k2 = (0.16 + 0.3 * kick) * gate * soft;
    add.setCol(h.cone, (SEGN + 1) * 2, c[0] * k2, c[1] * k2, c[2] * k2);
    // where it lands: a pool on the floor (or the wall)
    const ex = p[0] + d[0] * L, ey = p[1] + d[1] * L, ez = p[2] + d[2] * L, sz = r1 * 1.6;
    if (ey < 0.05) { setV(P, h.spot, ex - sz, 0.012, ez + sz); setV(P, h.spot + 1, ex + sz, 0.012, ez + sz); setV(P, h.spot + 2, ex + sz, 0.012, ez - sz); setV(P, h.spot + 3, ex - sz, 0.012, ez - sz); }
    else { const bx = ex - d[0] * 0.03, by = ey - d[1] * 0.03, bz = ez - d[2] * 0.03; setV(P, h.spot, bx - (_u[0] + _v[0]) * sz, by - (_u[1] + _v[1]) * sz, bz - (_u[2] + _v[2]) * sz); setV(P, h.spot + 1, bx + (_u[0] - _v[0]) * sz, by + (_u[1] - _v[1]) * sz, bz + (_u[2] - _v[2]) * sz); setV(P, h.spot + 2, bx + (_u[0] + _v[0]) * sz, by + (_u[1] + _v[1]) * sz, bz + (_u[2] + _v[2]) * sz); setV(P, h.spot + 3, bx - (_u[0] - _v[0]) * sz, by - (_u[1] - _v[1]) * sz, bz - (_u[2] - _v[2]) * sz); }
    const ks = k2 * 1.6; add.setCol(h.spot, 4, c[0] * ks, c[1] * ks, c[2] * ks);
    const kl = (0.5 + 1.2 * kick) * gate * soft; add.setCol(h.lens, 12, c[0] * kl + 0.1, c[1] * kl + 0.1, c[2] * kl + 0.1);
  }
  // ---- lasers (not in every phrase)
  const lzOn = (live ? phrase % 3 !== 1 : true) && !build, lc = LASERS[phrase % LASERS.length], lmode = phrase & 1;
  for (const [e, lz] of F.lasers.entries()) {
    const p = lz.p;
    lz.beams.forEach((bm, k2) => {
      if (!lzOn) { add.setCol(bm.a, 4, 0, 0, 0); add.setCol(bm.b, 4, 0, 0, 0); add.setCol(bm.dot, 4, 0, 0, 0); return; }
      let yaw, pitch;
      if (lmode === 0) { yaw = (k2 - 4) / 4 * 0.75 + 0.25 * Math.sin(TAU * bt / 8 + e * PI); pitch = -0.1 - 0.12 * (0.5 + 0.5 * Math.sin(TAU * bt / 4 + e)); }
      else { const a = k2 / 9 * TAU + bt * 1.4 * (e ? -1 : 1); yaw = Math.cos(a) * 0.32 + (e ? 0.15 : -0.15); pitch = -0.2 + Math.sin(a) * 0.17; }
      d[0] = Math.sin(yaw) * Math.cos(pitch); d[1] = Math.sin(pitch); d[2] = Math.cos(yaw) * Math.cos(pitch);
      const L = beamLen(p, d); basis(d);
      card(P, bm.a, p, d, L, _u, 0.022); card(P, bm.b, p, d, L, _v, 0.022);
      const ex = p[0] + d[0] * (L - 0.04), ey = p[1] + d[1] * (L - 0.04), ez = p[2] + d[2] * (L - 0.04), s = 0.09;
      setV(P, bm.dot, ex - (_u[0] + _v[0]) * s, ey - (_u[1] + _v[1]) * s, ez - (_u[2] + _v[2]) * s); setV(P, bm.dot + 1, ex + (_u[0] - _v[0]) * s, ey + (_u[1] - _v[1]) * s, ez + (_u[2] - _v[2]) * s); setV(P, bm.dot + 2, ex + (_u[0] + _v[0]) * s, ey + (_u[1] + _v[1]) * s, ez + (_u[2] + _v[2]) * s); setV(P, bm.dot + 3, ex - (_u[0] - _v[0]) * s, ey - (_u[1] - _v[1]) * s, ez - (_u[2] - _v[2]) * s);
      const kk = (0.45 + 0.5 * kick) * soft; add.setCol(bm.a, 4, lc[0] * kk, lc[1] * kk, lc[2] * kk); add.setCol(bm.b, 4, lc[0] * kk, lc[1] * kk, lc[2] * kk); add.setCol(bm.dot, 4, lc[0] * kk * 2, lc[1] * kk * 2, lc[2] * kk * 2);
    });
    const kl = lzOn ? 0.8 : 0; add.setCol(lz.lens, 12, lc[0] * kl, lc[1] * kl, lc[2] * kl);
  }
  // ---- strobes (at most once a beat) and the washes on the walls
  for (const s of F.strobes) { add.setCol(s.glow, 12, strobe * 1.4, strobe * 1.4, strobe * 1.5); add.setCol(s.pool, 4, strobe * 0.3, strobe * 0.3, strobe * 0.32); }
  F.washes.forEach((w, i) => { const c = i & 1 ? A : B, k2 = (0.12 + 0.3 * kick) * w.k * soft; add.setCol(w.b, 4, c[0] * k2 + strobe * 0.15, c[1] * k2 + strobe * 0.15, c[2] * k2 + strobe * 0.15); });
  add.pa.needsUpdate = true; add.ca.needsUpdate = true;
  // ---- the coloured lights, the fog and the sky light: only while you're in the main room
  const inW = F.inW;
  F.pl[0].color.setRGB(A[0], A[1], A[2]); F.pl[1].color.setRGB(B[0], B[1], B[2]);
  for (const l of F.pl) l.intensity = (6 + 22 * kick + 40 * strobe) * soft * inW;
  const sc = F.scene;
  if (sc) {
    const fog = sc.fog; if (fog && fog !== F.fogObj) { F.fogObj = fog; F.fogBase = fog.color.clone(); }
    if (fog) fog.color.copy(F.fogBase).lerp(_c.setRGB((A[0] + B[0]) * 0.035 * (0.6 + 0.6 * kick) + strobe * 0.08, (A[1] + B[1]) * 0.035 * (0.6 + 0.6 * kick) + strobe * 0.08, (A[2] + B[2]) * 0.035 * (0.6 + 0.6 * kick) + strobe * 0.08), inW);
    if (!F.hemi) { F.hemi = sc.children.find(o => o.isHemisphereLight) ?? null; if (F.hemi) F.hemiBase = F.hemi.color.clone(); }
    if (F.hemi) F.hemi.color.copy(F.hemiBase).lerp(_c.setRGB(mix(A[0], B[0], 0.5) * 0.9 + 0.1, mix(A[1], B[1], 0.5) * 0.9 + 0.1, mix(A[2], B[2], 0.5) * 0.9 + 0.1), inW * 0.6);
  }
}
const SEGN = 12;

// ------------------------------------------------------------------ the map
const SEDAN = c => { const r = c[0]; if (r < 0.02 || r > 0.16) return 0; const g = c[1] / r, b = c[2] / r; return g > 0.08 && g < 0.18 && b > 0.06 && b < 0.15 ? r / 0.1441 : 0; };
const BAR = { bottle: 4, jar: 3, mug: 1, soda: 1 };
const TRASH = { trashbag: 4, bottle: 2, boxS: 2, soda: 2, magazine: 1 };

// Which way someone faces: yaw = atan2(dx, dz) of the way they look (0 = towards +z, HP = towards +x).
const FACE = { px: HP, nx: -HP, pz: 0, nz: PI };
const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
const SEAT = 0.45;   // the top of every sofa seat, above its floor

// ---- the private booths: a U of sofas round a low table, the opening towards +x
// back wall at xb, the room's front (curtain) wall at xf, inner side walls z0 / z1, floor y
function boothSpots(name, xb, xf, z0, z1, y) {
  const zm = (z0 + z1) / 2;
  return { name, y, seatH: SEAT, region: [xb, z0, xf, z1],
    seats: [[xb + 0.5, zm - 0.7, FACE.px], [xb + 0.5, zm + 0.7, FACE.px], [xb + 1.25, z0 + 0.45, FACE.pz], [xb + 2.0, z0 + 0.45, FACE.pz], [xb + 1.25, z1 - 0.45, FACE.nz], [xb + 2.0, z1 - 0.45, FACE.nz]],
    stand: [[xf - 0.7, z1 - 0.55, yawTo(xf - 0.7, z1 - 0.55, xb + 1.5, zm)], [xf - 0.9, z0 + 0.55, yawTo(xf - 0.9, z0 + 0.55, xb + 1.5, zm)]] };
}
const BOOTHS = [
  boothSpots('Booth 1', -2.875, 0.875, -19.6, -16.0, 0), boothSpots('Booth 2', -2.875, 0.875, -15.8, -12.2, 0), boothSpots('Booth 3', -2.875, 0.875, -12.0, -8.4, 0),
  boothSpots('VIP 4', -14, -7.1, -23.6, -19.4, UP), boothSpots('VIP 5', -14, -7.1, -19.2, -15.3, UP), boothSpots('VIP 6', -14, -7.1, -15.1, -11.0, UP),
];
// the UP booths are deep: two more people standing about at the back of the room, by the curtain
for (const b of BOOTHS.slice(3)) { const zm = (b.region[1] + b.region[3]) / 2; b.stand.push([-8.4, zm + 0.9, FACE.nx]); }
const RESTROOMS = [
  { name: "Women's", y: 0, region: [X0, -9.0, -9.5, -1.125],
    sinks: [[-13.15, -5.6, FACE.nx], [-13.15, -4.6, FACE.nx], [-13.15, -3.6, FACE.nx]],
    stalls: [[-13.3, -7.95, FACE.pz], [-11.9, -7.95, FACE.pz], [-10.5, -7.95, FACE.pz]],
    lean: [[-10.1, -2.1, yawTo(-10.1, -2.1, -12, -5)], [-12.6, -6.7, FACE.pz]] },
  { name: "Men's", y: 0, region: [-9.3, -9.0, -4.925, -1.125],
    sinks: [[-8.45, -5.7, FACE.nx], [-8.45, -4.7, FACE.nx], [-8.45, -3.7, FACE.nx]],
    stalls: [[-8.6, -7.95, FACE.pz], [-7.2, -7.95, FACE.pz]],
    urinals: [[-5.6, -6.6, FACE.px], [-5.6, -5.8, FACE.px], [-5.6, -5.0, FACE.px]],
    lean: [[-6.0, -2.3, yawTo(-6.0, -2.3, -8, -5)], [-7.0, -6.9, FACE.nz]] },
  { name: 'Upstairs WC', y: UP, region: [X0, -10.8, -7.1, -1.125],
    sinks: [[-11.9, -1.95, FACE.pz], [-10.9, -1.95, FACE.pz], [-9.9, -1.95, FACE.pz]],
    stalls: [[-12.95, -10.05, FACE.px], [-12.95, -8.55, FACE.px], [-12.95, -7.05, FACE.px], [-12.95, -5.55, FACE.px]],
    lean: [[-8.0, -3.6, yawTo(-8.0, -3.6, -10, -5)], [-7.9, -8.6, FACE.nx], [-11.2, -9.6, FACE.pz]] },
];
const RAIL = 0.45;   // how far back from a railing people lean
const LOUNGE = [
  // up on the balconies, leaning on the rail and watching the floor
  [ATR.x0 - RAIL, UP, -21.0, FACE.px, 'rail'], [ATR.x0 - RAIL, UP, -16.5, FACE.px, 'rail'], [ATR.x0 - RAIL, UP, -12.5, FACE.px, 'rail'],
  [3.0, UP, ATR.z1 + RAIL, FACE.nz, 'rail'], [6.0, UP, ATR.z1 + RAIL, FACE.nz, 'rail'], [9.5, UP, ATR.z1 + RAIL, FACE.nz, 'rail'], [13.5, UP, ATR.z1 + RAIL, FACE.nz, 'rail'], [16.5, UP, ATR.z1 + RAIL, FACE.nz, 'rail'],
  [ATR.x1 + RAIL, UP, -20.0, FACE.nx, 'rail'], [ATR.x1 + RAIL, UP, -14.0, FACE.nx, 'rail'],
  // the upstairs bar (HALFLIGHT): barmen behind it, people at it
  [22.45, UP, -16.2, FACE.nx, 'barman'], [22.45, UP, -12.6, FACE.nx, 'barman'],
  [20.6, UP, -17.2, FACE.px, 'bar2'], [20.6, UP, -14.6, FACE.px, 'bar2'], [20.6, UP, -12.0, FACE.px, 'bar2'],
  // sofas against the back wall of the south balcony
  [2.2, UP, -1.6, FACE.nz, 'sit'], [3.0, UP, -1.6, FACE.nz, 'sit'], [3.8, UP, -1.6, FACE.nz, 'sit'], [7.2, UP, -1.6, FACE.nz, 'sit'], [8.0, UP, -1.6, FACE.nz, 'sit'], [8.8, UP, -1.6, FACE.nz, 'sit'],
  // the hallway outside the VIP rooms
  [-4.0, UP, -22.4, yawTo(-4.0, -22.4, -5.5, -20.5), 'stand'], [-5.6, UP, -20.6, yawTo(-5.6, -20.6, -4.0, -22.4), 'stand'],
  // downstairs: the chill-out room's sofas, the lounge corner under the west balcony
  [-13.5, 0, 4.7, FACE.px, 'sit'], [-13.5, 0, 5.5, FACE.px, 'sit'], [-10.6, 0, 9.5, FACE.nz, 'sit'], [-9.8, 0, 9.5, FACE.nz, 'sit'], [-2.6, 0, 6.0, FACE.nx, 'sit'], [-2.6, 0, 6.8, FACE.nx, 'sit'],
  [-1.6, 0, -2.4, yawTo(-1.6, -2.4, -0.4, -3.6), 'stand'], [-0.4, 0, -3.6, yawTo(-0.4, -3.6, -1.6, -2.4), 'stand'],
];
// the line outside: along the front wall behind the rope, facing the door, the bouncer at the head of it
const QUEUE = [];
{ let x = 12.3; for (let i = 0; i < 13; i++) { const z = 10.95 + Math.sin(i * 2.3) * 0.17; QUEUE.push([+x.toFixed(2), +z.toFixed(2), FACE.px + Math.sin(i * 1.7) * 0.35]); x -= 0.82 + 0.16 * hash(i * 3.1); } }
// extra people, if there's room for them (filled at runtime as many as the headset can take)
const CROWD = [
  // round the edge of the dance floor (a lane stays clear along z -3.2..-5 from the door to the bar and the stairs, and x 17.3..18.4 down the bar)
  [4.0, 0, -8.5, FACE.nz, 'dance'], [6.6, 0, -8.4, FACE.nz, 'dance'], [9.1, 0, -8.5, FACE.nz, 'dance'], [11.7, 0, -8.4, FACE.nz, 'dance'], [14.3, 0, -8.5, FACE.nz, 'dance'],
  [2.3, 0, -11.5, FACE.px, 'dance'], [2.2, 0, -14.0, FACE.px, 'dance'], [2.3, 0, -16.6, FACE.px, 'dance'], [16.5, 0, -12.0, FACE.nx, 'dance'], [16.4, 0, -16.2, FACE.nx, 'dance'],
  [5.6, 0, -20.0, FACE.nz, 'dance'], [14.4, 0, -20.1, FACE.nz, 'dance'], [8.8, 0, -18.4, FACE.nz, 'dance'], [11.3, 0, -18.3, FACE.nz, 'dance'],
  // at the bar, between the stools
  [18.85, 0, -18.8, FACE.px, 'drink'], [18.85, 0, -16.4, FACE.px, 'drink'], [18.85, 0, -14.0, FACE.px, 'drink'], [18.85, 0, -11.6, FACE.px, 'drink'],
  // under the south balcony, the lounge corner
  [1.6, 0, -3.0, yawTo(1.6, -3.0, 1.9, -5.6), 'chat'], [1.9, 0, -5.6, yawTo(1.9, -5.6, 1.6, -3.0), 'chat'], [8.5, 0, -2.0, yawTo(8.5, -2.0, 9.4, -2.4), 'chat'], [9.4, 0, -2.4, yawTo(9.4, -2.4, 8.5, -2.0), 'chat'],
  [13.6, 0, -6.2, FACE.nx, 'drink'], [16.0, 0, -6.1, FACE.nx, 'chat'], [-0.6, 0, -6.0, FACE.px, 'chat'], [0.3, 0, -22.9, FACE.px, 'phone'],
  // the corridor, by the toilets, the lobby
  [-1.0, 0, 2.05, FACE.nz, 'phone'], [-9.6, 0, 2.05, FACE.nz, 'phone'], [-12.9, 0, 2.0, FACE.px, 'phone'], [-8.4, 0, 1.9, yawTo(-8.4, 1.9, -7.6, 1.4), 'chat'], [-7.6, 0, 1.4, yawTo(-7.6, 1.4, -8.4, 1.9), 'chat'], [1.0, 0, -0.35, FACE.pz, 'chat'],
  [10.6, 0, 1.6, FACE.px, 'chat'], [11.4, 0, 6.6, FACE.nx, 'phone'], [17.6, 0, 8.6, FACE.pz, 'chat'], [-5.0, 0, 5.0, FACE.nx, 'chat'],
  // upstairs
  [ATR.x0 - RAIL, UP, -18.6, FACE.px, 'rail'], [ATR.x0 - RAIL, UP, -14.5, FACE.px, 'rail'], [ATR.x0 - RAIL, UP, -10.5, FACE.px, 'rail'],
  [4.5, UP, ATR.z1 + RAIL, FACE.nz, 'rail'], [7.7, UP, ATR.z1 + RAIL, FACE.nz, 'rail'], [11.8, UP, ATR.z1 + RAIL, FACE.nz, 'rail'], [15.0, UP, ATR.z1 + RAIL, FACE.nz, 'rail'],
  [ATR.x1 + RAIL, UP, -17.0, FACE.nx, 'rail'], [ATR.x1 + RAIL, UP, -11.0, FACE.nx, 'rail'],
  [20.4, UP, -20.3, FACE.px, 'drink'], [-5.0, UP, -14.0, FACE.nx, 'chat'], [-4.2, UP, -14.6, FACE.nx, 'chat'], [-6.2, UP, -3.0, FACE.pz, 'phone'], [5.4, UP, -3.6, FACE.nz, 'chat'],
];
// the security cameras (live pictures, drawn by the game): pos is just in front of each lens
const CCTV = {
  cams: [
    { name: 'CAM 1 DANCE FLOOR', pos: [22.9, 8.4, -1.55], look: [9, 0.5, -16], fov: 70 },
    { name: 'CAM 2 MAIN BAR', pos: [16.9, 3.75, -23.0], look: [21.0, 0.9, -12], fov: 66 },
    { name: 'CAM 3 FRONT DOOR', pos: [2.6, 3.6, 10.62], look: [14.5, 0.8, 12.3], fov: 60 },
    { name: 'CAM 4 BALCONY', pos: [-2.55, 7.0, -1.55], look: [8, 4.4, -7.5], fov: 74 },
    { name: 'CAM 5 CORRIDOR', pos: [7.55, 3.1, 0.5], look: [-8, 0.8, 1.0], fov: 62 },
    { name: 'CAM 6 STAFF DOOR', pos: [0.6, 3.6, -23.15], look: [-3, 0.9, -21.2], fov: 64 },
  ],
  // the office's monitor wall (2 rows of 3) and a pair in the ID booth
  screens: [
    ...[0, 1, 2].flatMap(i => [0, 1].map(j => ({ pos: [-11.9 + i * 0.7, 1.84 - j * 0.42, -23.53], yaw: 0, w: 0.6, h: 0.34, cam: j * 3 + i }))),
    { pos: [21.0, 1.47, 7.4], yaw: PI, w: 0.36, h: 0.22, cam: 2 }, { pos: [21.45, 1.47, 7.4], yaw: PI, w: 0.36, h: 0.22, cam: 0 },
  ],
};

export default {
  key: 'club', name: 'Club Nullroom',
  blurb: 'An underground techno club at 3 AM, on two floors. LED floor, lasers, balconies, private booths, two bars, grim toilets and the alley out back.',
  half: 24, ceil: TOPH,
  bg: 0x05040a, fog: [0x07050c, 8, 50],
  hemi: [0x6a5a8a, 0x1a1420, 1.0], sun: [0xb090ff, 0.35],
  verb: { secs: 1.7, wet: 0.32, damp: 0.5 }, amb: 'club',
  playerStart: [5.3, -2.2, 0],
  dummySpots: [[6.0, -4.8], [9.0, -4.0], [12.6, -5.8], [2.6, -9.4], [15.8, -4.0], [-0.8, -4.6], [6.8, -6.2]],
  survivalSpots: [[-17, -20], [-17.5, 6], [-10, 12.5], [8, 13.5], [20, 15], [18, 4], [-8, 1.2], [3, 1.2], [-8.5, 6.5], [-11.5, -11.5], [-11, -20], [-5, -21], [21.3, -22.3], [-1.0, -21.5], [3, 7.5], [17.0, -4.2], [21, -4]],
  // the music plays from these (x, y, z): the two main stacks by the booth, the two flown arrays
  speakers: [[5.0, 1.9, -22.4], [15.0, 1.9, -22.4], [1.6, 6.0, -12], [18.4, 6.0, -12]],
  dj: [10.0, 1.0, -22.85], djYaw: PI,
  dancers: [4.4, 7.2, 10.0, 12.8, 15.6].flatMap((x, i) => [-17.6, -15.2, -12.8, -10.4].map((z, j) => [x + ((i + j) & 1 ? 0.3 : -0.3), z])),
  // behind the bar (facing the counter) first, then patrons along the front of it
  bar: [[21.75, -18.5, FACE.nx], [21.75, -14.6, FACE.nx], [21.75, -10.8, FACE.nx], [19.5, -20.0, FACE.px], [19.5, -17.6, FACE.px], [19.5, -15.2, FACE.px], [19.5, -12.8, FACE.px], [19.5, -10.4, FACE.px]],
  staff: [[14.3, 11.25, FACE.nx, 'bouncer'], [20.6, 5.2, FACE.nx, 'id booth'], [7.2, 6.6, FACE.px, 'cloakroom'], [-4.2, -20.6, FACE.px, 'security'], [-12.3, -21.7, FACE.nz, 'office']],
  // [club2] drinks, money, getting drunk and talking to people (drinks.js, wallet.js, charm.js). bars: the counter's top
  // (x0, z0, x1, z1, its height, the way the customers face), and the price board on the wall, if there is one
  drinks: {
    menu: ['beer', 'vodka', 'gin', 'rum', 'shot', 'yerba', 'energy', 'water'], title: 'NULLROOM BAR', accent: '#ff2bd6',
    bars: [
      { x0: 19.86, z0: -21, x1: 20.82, z1: -9, top: 1.07, floor: 0, face: FACE.px, board: { at: [X1 - 0.06, 3.05, -15.05], w: 3.0, h: 1.5, face: FACE.nx, rects: i => { const c = i < 4 ? 0.04 : 0.515, y = (72 + (i % 4) * 44) / 256; return [c, y - 0.08, c + 0.455, y + 0.08]; } } },
      { x0: 21.19, z0: -19, x1: 21.91, z1: -10, top: UP + 1.07, floor: UP, face: FACE.px },
    ],
    wallet: true, charm: false, floor: [3, -20.8, 17, -8],
    // where people lose cash: down the sofas, by the sinks, along the bar, on the floor
    cash: [[-13.1, 0.012, 5.1], [-10.2, 0.012, 9.0], [-2.95, 0.012, 6.4], [16.6, 0.012, -7.4], [2.5, 0.012, -20.4], [-12.6, 0.012, -4.1], [-8.0, 0.012, -5.2], [-6.4, 0.012, 1.6], [12.2, 0.012, 2.4], [18.9, 0.012, -22.2], [1.0, 0.012, -9.2], [17.9, UP + 0.012, -20.8], [-6.6, UP + 0.012, -4.2], [-11.4, UP + 0.012, -2.6], [6.0, UP + 0.012, -5.2], [20.1, UP + 0.012, -9.2]],
    sick: RESTROOMS.flatMap(r => r.stalls.map(([x, z, yaw]) => ({ x, z, yaw: yaw + PI, y: r.y }))),
  },
  // the two floors: the upper floor's height, the stairs between them (x0, z0, x1, z1 footprints)
  upper: UP, seatH: SEAT,
  stairs: [[11.4, -2.725, 18.0, -1.125], [-4.675, -8.0, -3.125, -1.4]],
  booths: BOOTHS, restrooms: RESTROOMS, lounge: LOUNGE, queue: QUEUE, crowd: CROWD, cctv: CCTV,
  shot: { pos: [17.2, 7.4, -6.2], look: [8.4, 2.4, -21] },
  frame(t, dt, beat) { showFrame(t, dt, beat); },
  build(k) {
    ST = null;
    const R = (a, b) => k.rand(a, b);
    const CS = 2.6, LX = 8, AL = -20;   // corridor's south wall, the lobby's west wall, the alley's far wall
    k.amb = [0x5a4880, 0.13]; k.itemRef = 0.5;
    k.lightYs = [0.15, 0.8, 1.6, 2.6, UP + 0.15, UP + 0.9, UP + 1.8]; k.lightCell = 0.6;   // the props' light grid covers both floors
    const FX = { glow: [], lit: [], add: [] };
    const fx = (type, cell, x, y, z, face, w, h, tint = 1, rot = 0, ry = 0) => FX[type].push({ cell, x, y, z, face, w, h, tint, rot, ry });
    // keep every spot clear (at its own floor)
    const keep = (x, z, y = 0, r = 0.45) => k.taken.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, y0: y, y1: y + 3, it: null });
    for (const [x, z] of [...this.dummySpots, ...this.survivalSpots, this.playerStart, ...this.dancers, ...this.bar, ...this.staff, ...QUEUE]) keep(x, z);
    for (const b of BOOTHS) for (const [x, z] of [...b.seats, ...b.stand]) keep(x, z, b.y, 0.35);
    for (const r of RESTROOMS) for (const [x, z] of [...r.sinks, ...r.stalls, ...r.lean, ...(r.urinals ?? [])]) keep(x, z, r.y, 0.35);
    for (const [x, y, z] of [...LOUNGE, ...CROWD]) keep(x, z, y, 0.4);
    k.taken.push({ x0: 2.8, x1: 4.6, z0: -7.2, z1: -1.2, y0: 0, y1: 3, it: null });   // where the weapons table goes
    { const box0 = k.det.box.bind(k.det); k.det.box = (s, t, w, h, d, o = {}) => box0(s, t, w, h, d, { b: 0, ...o }); }
    const level = (x0, x1, z0, z1, y, rot = 0, clear = 0.5) => ({ levels: [{ y, x0, x1, z0, z1, clear, rot }] });

    // A wall along x (z = c) or z (x = c) from s0 to s1, from y0 up to h. ops: openings [a, b, top, bottom = y0].
    // only: '+' or '-' draws one side (two-skinned walls are two thin walls side by side)
    const wall = (ax, c, s0, s1, h, mat, o = {}) => {
      const t = o.t ?? 0.25, y0 = o.y0 ?? 0, ops = (o.ops ?? []).slice().sort((p, q) => p[0] - q[0]), X = ax === 'x';
      const side = o.only === '+' ? (X ? 'Z' : 'X') : o.only === '-' ? (X ? 'z' : 'x') : (X ? 'zZ' : 'xX'), ends = o.noEnds ? '' : X ? 'xX' : 'zZ';
      const seg = (a, b, ya, yb, extra = '') => { if (b - a < 1e-3 || yb - ya < 1e-3) return; const f = side + ends + extra + (o.top ? 'Y' : ''), op = { faces: f, tint: o.tint, step: o.step ?? 0.42 }; if (X) k.box(a, ya, c - t / 2, b, yb, c + t / 2, mat, op); else k.box(c - t / 2, ya, a, c + t / 2, yb, b, mat, op); };
      let s = s0;
      for (const [a, b, top, bot = y0] of ops) { seg(s, a, y0, h); if (bot > y0) seg(a, b, y0, bot, 'Y'); seg(a, b, top, h, 'y'); s = b; }
      seg(s, s1, y0, h);
    };
    // two skins: one material on the + side, another on the - side
    const wall2 = (ax, c, s0, s1, h, plus, minus, o = {}) => { const t = o.t ?? 0.25; wall(ax, c + t / 4, s0, s1, o.hPlus ?? h, plus[0], { ...o, t: t / 2, only: '+', tint: plus[1] }); wall(ax, c - t / 4, s0, s1, o.hMinus ?? h, minus[0], { ...o, t: t / 2, only: '-', tint: minus[1] }); };
    // a thin face laid over a wall (a room's own finish), facing dir (+1 / -1)
    const skin = (ax, c, s0, s1, y0, y1, mat, tint, dir, step = 0.42) => { const X = ax === 'x', e = dir * 0.012, f = X ? (dir > 0 ? 'Z' : 'z') : (dir > 0 ? 'X' : 'x'), op = { faces: f, tint, collide: false, shadow: false, step }; if (X) k.box(s0, y0, c, s1, y1, c + e, mat, op); else k.box(c, y0, s0, c + e, y1, s1, mat, op); };
    const ceiling = (x0, z0, x1, z1, y, mat, tint, step = 0.6) => k.box(x0, y, z0, x1, y + 0.2, z1, mat, { faces: 'y', tint, step });
    // A door: a frame round an opening in a wall along ax at c (middle m, width w), the leaf hinged at
    // one jamb (hinge -1 = the low end). It's a real door now (doors.js): shut until someone pushes it.
    // (side and ang were how it used to be drawn standing open; they're not used)
    const door = (ax, c, m, w, o = {}) => {
      const X = ax === 'x', h = o.h ?? 2.1, t = o.t ?? 0.25, s = o.side ?? 1, ang = o.ang ?? 1.3, hb = o.hinge ?? -1, y = o.y ?? 0, lw = w - 0.03, ft = o.frame ?? 0x16161a;
      const P = (a, cc) => X ? [a, cc] : [cc, a];
      for (const e of [-1, 1]) { const [x, z] = P(m + e * (w / 2 + 0.03), c); k.det.box('paint', ft, X ? 0.06 : t + 0.03, h + 0.06, X ? t + 0.03 : 0.06, { x, y: y + (h + 0.06) / 2, z }); }
      { const [x, z] = P(m, c); k.det.box('paint', ft, X ? w + 0.12 : t + 0.03, 0.06, X ? t + 0.03 : w + 0.12, { x, y: y + h + 0.03, z }); }
      // the leaf is a real door (doors.js): shut, hinged at that jamb, it swings both ways; a pair if it's wide
      const leaf = (e, lw2) => { const [hx, hz] = P(m + e * (w / 2 - 0.01), c); k.door({ x: hx, y, z: hz, w: lw2, h: h - 0.03, base: X ? (e < 0 ? 0 : PI) : e * HP, style: 'flush', tint: o.tint ?? 0x2c2e34, both: true }); };
      if (w > 1.3) { leaf(-1, w / 2 - 0.02); leaf(1, w / 2 - 0.02); } else leaf(hb, w - 0.04);
      // its signs go on the wall over it, both sides
      if (o.sign) for (const e of [-1, 1]) { const [sx, sz] = P(m, c + e * (t / 2 + 0.015)); fx('lit', o.sign, sx, y + h + 0.1 + (o.signW ?? 0.5) / 4 + 0.06, sz, X ? (e > 0 ? '+z' : '-z') : (e > 0 ? '+x' : '-x'), o.signW ?? 0.5, (o.signW ?? 0.5) / 2, 1.1, 0, 0); }
    };
    // a security camera: housing on a bracket, a red light, aimed from pos (just in front of the lens) at look
    const cctvCam = (c, mount) => {
      const [px, py, pz] = c.pos, d = c.look.map((v, i) => v - c.pos[i]), L = Math.hypot(...d), ux = d[0] / L, uy = d[1] / L, uz = d[2] / L;
      const ry = Math.atan2(ux, uz), rx = Math.asin(-uy), o = { ry, rx, ord: 'YXZ' }, bx = px - ux * 0.19, by = py - uy * 0.19, bz = pz - uz * 0.19;
      k.det.box('paint', 0xd8d8d2, 0.13, 0.12, 0.3, { x: bx, y: by, z: bz, ...o }); k.det.box('paint', 0xc8c8c2, 0.16, 0.02, 0.34, { x: bx - ux * 0.01, y: by + 0.07, z: bz - uz * 0.01, ...o });   // housing, sun hood
      k.det.cyl('glass', 0x101418, 0.04, 0.01, { x: px - ux * 0.04, y: py - uy * 0.04, z: pz - uz * 0.04, rx: HP - rx, ry, ord: 'YXZ', seg: 10 });
      k.det.sphere('plain', 0xff2020, 0.008, { x: bx + uy * 0.0 - uz * 0.05, y: by + 0.035, z: bz + ux * 0.05, ws: 6, hs: 4, glow: 3 });
      const [mx, my, mz] = mount, pts = [[mx, my, mz], [bx - ux * 0.1, by + 0.05, bz - uz * 0.1]];
      k.det.tube('steel', 0x8a8a8a, pts, 0.014, { seg: 5, n: 2 }); k.det.box('paint', 0x8a8a8a, 0.1, 0.1, 0.1, { x: mx, y: my, z: mz });
    };
    const monitor = (sc, bezel = 0.03, foot = 0) => {
      const c = Math.cos(sc.yaw), s = Math.sin(sc.yaw), [x, y, z] = sc.pos;
      if (foot) k.det.box('plastic', 0x141416, 0.08, foot, 0.08, { x: x - s * 0.04, y: y - sc.h / 2 - bezel - foot / 2, z: z - c * 0.04 });
      k.det.box('plastic', 0x141416, sc.w + bezel * 2, sc.h + bezel * 2, 0.05, { x: x - s * 0.03, y, z: z - c * 0.03, ry: sc.yaw });
      k.det.box('glass', 0x0c1014, sc.w, sc.h, 0.004, { x: x - s * 0.002, y, z: z - c * 0.002, ry: sc.yaw, glow: 0.12 });
    };
    // a sofa: seat along (x0, z0)-(x1, z1) (one of them a line), its back on the side 'back' ('-x', '+x', '-z', '+z'), floor y
    const VEL = 0x3a1430;
    const sofa = (x0, z0, x1, z1, back, y, col = VEL) => {
      [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)]; [z0, z1] = [Math.min(z0, z1), Math.max(z0, z1)];
      k.det.box('vinyl', col, x1 - x0, 0.42, z1 - z0, { x: (x0 + x1) / 2, y: y + 0.21, z: (z0 + z1) / 2 }); k.solid(x0, y, z0, x1, y + SEAT, z1);
      const bt = 0.2, [bx0, bx1, bz0, bz1] = back === '-x' ? [x0, x0 + bt, z0, z1] : back === '+x' ? [x1 - bt, x1, z0, z1] : back === '-z' ? [x0, x1, z0, z0 + bt] : [x0, x1, z1 - bt, z1];
      k.det.box('vinyl', col, bx1 - bx0, 0.72, bz1 - bz0, { x: (bx0 + bx1) / 2, y: y + 0.42 + 0.36, z: (bz0 + bz1) / 2 }); k.solid(bx0, y, bz0, bx1, y + 1.14, bz1);
      // buttons in the back
      const along = back === '-x' || back === '+x', L = along ? z1 - z0 : x1 - x0;
      for (let q = 0.25; q < L - 0.15; q += 0.3) k.det.box('vinyl', 0x24081a, along ? 0.21 : 0.02, 0.6, along ? 0.02 : 0.21, { x: along ? (bx0 + bx1) / 2 : x0 + q, y: y + 0.8, z: along ? z0 + q : (bz0 + bz1) / 2 });
    };
    const lowTable = (x, z, w, d, y, top = 0x24141c) => { k.det.box('stone', top, w, 0.04, d, { x, y: y + 0.44, z }); k.det.box('paint', 0x101012, w - 0.1, 0.42, d - 0.1, { x, y: y + 0.21, z }); k.solid(x - w / 2, y, z - d / 2, x + w / 2, y + 0.46, z + d / 2); };
    // the U of sofas, the table with an ice bucket and bottles, a candle, the booth's own light
    const boothFit = (b, col, lightCol) => {
      const [xb, z0, xf, z1] = b.region, y = b.y, zm = (z0 + z1) / 2;
      sofa(xb, z0 + 0.05, xb + 0.65, z1 - 0.05, '-x', y); sofa(xb + 0.65, z0, xb + 2.4, z0 + 0.65, '-z', y); sofa(xb + 0.65, z1 - 0.65, xb + 2.4, z1, '+z', y);
      const tx = xb + 1.5; lowTable(tx, zm, 1.0, 1.1, y, 0x1c1418);
      const ty = y + 0.46; k.det.lathe('chrome', 0xd0d4d8, [[0, 0], [0.09, 0], [0.12, 0.2], [0.125, 0.21], [0.115, 0.21], [0.085, 0.01], [0, 0.01]], { seg: 12, x: tx + 0.15, y: ty, z: zm });
      k.det.cyl('glass', 0xe0f0ff, 0.105, 0.012, { x: tx + 0.15, y: ty + 0.15, z: zm, seg: 10 });   // the ice
      k.place('bottle', tx + 0.13, ty + 0.01, zm - 0.03, 0); k.place('bottle', tx + 0.18, ty + 0.01, zm + 0.04, 1);
      k.fillShelf(level(tx - 0.42, tx - 0.05, zm - 0.48, zm + 0.48, ty, HP, 0.3), { jar: 3, bottle: 1, soda: 1 }, 0.45);
      k.det.cyl('glass', 0xff6a30, 0.035, 0.06, { x: tx - 0.3, y: ty, z: zm + 0.4, seg: 8, glow: 1.6 }); k.lamp(tx - 0.3, ty + 0.15, zm + 0.4, 0xff9a40, 0.25, 2.2);   // a candle in a glass
      k.lamp(xb + 1.6, y + 2.3, zm, lightCol, 1.3, 4.5); k.det.cyl('plain', lightCol, 0.08, 0.01, { x: xb + 1.6, y: y + 2.99, z: zm, seg: 10, glow: 2.4 });
      k.lamp(xb + 0.15, y + 1.2, zm, lightCol, 0.35, 2.5);   // a glow strip behind the back of the sofa
      k.det.box('plain', lightCol, 0.02, 0.02, z1 - z0 - 0.4, { x: xb + 0.03, y: y + 1.16, z: zm, glow: 2.0 });
    };
    // a curtain drawn back to both sides of an opening in a wall along z at x = c (middle m, width w), on the +x/-x side s
    const curtain = (c, m, w, y, h, s = 1, col = 0x5a0e2a) => {
      k.det.rod('chrome', 0xb8b8b8, 0.012, w + 0.5, { ry: HP, x: c + s * 0.18, y: y + h + 0.04, z: m });
      for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const z = m + e * (w / 2 + 0.05 - i * 0.07); k.det.box('fabric', col, 0.09, h, 0.08, { x: c + s * (0.18 + (i & 1) * 0.04), y: y + h / 2 + 0.02, z, rz: 0.01 * e }); }
    };

    // ================================================= floors
    const SK = [[FLOOR.x0, FLOOR.z0, FLOOR.x0 + FLOOR.nx, FLOOR.z0 + FLOOR.nz], [HW, -19.8, ATR.x0, -8.2]];
    k.floor(HW, Z0, X1, HS, 'concrete', { step: 0.6, tint: [0.62, 0.6, 0.68], skip: SK });
    k.floor(HW, -19.8, ATR.x0, -8.2, 'carpet', { step: 0.5, tint: [0.42, 0.12, 0.24] });   // the booths
    k.floor(X0, Z0, -7, -17.2, 'carpet', { step: 0.5, tint: [0.32, 0.32, 0.4] });           // office
    k.floor(-7, Z0, HW, -17.2, 'concrete', { step: 0.5, tint: 0.75 }); k.floor(X0, -17.2, HW, -9.1, 'concrete', { step: 0.5, tint: 0.75 });
    k.floor(X0, -9.1, -4.8, HS, 'tile', { step: 0.45, tint: [0.72, 0.76, 0.78] }); k.floor(-4.8, -9.1, HW, HS, 'concrete', { step: 0.5, tint: 0.5 });
    k.floor(X0, HS, LX, CS, 'concrete', { step: 0.5, tint: 0.36 });
    k.floor(X0, CS, -2, ZF, 'carpet', { step: 0.5, tint: [0.3, 0.22, 0.3] }); k.floor(-2, CS, LX, ZF, 'woodFloor', { step: 0.5, tint: 0.55 });
    k.floor(LX, HS, X1, ZF, 'tile', { step: 0.5, tint: [0.3, 0.28, 0.33] });
    k.floor(AL, Z0, X0, ZF, 'asphalt', { step: 0.7, tint: 0.85 });
    k.box(-25, 0, ZF, 25, 0.15, 12.4, 'sidewalk', { faces: 'YZ', step: 0.6 });
    k.floor(-25, 12.4, 25, 21, 'asphalt', { step: 0.8 });
    k.box(-25, 0, 21, 25, 0.15, 23.2, 'sidewalk', { faces: 'Yz', step: 1.2 });
    // the upper floor: a slab, and its finishes
    const slab = (x0, z0, x1, z1, faces = 'y', tint = 0.12) => k.box(x0, SB, z0, x1, UP, z1, 'concrete', { faces, tint, step: 0.6 });
    slab(HW, Z0, ATR.x0, HS, 'yX'); slab(ATR.x1, Z0, X1, HS, 'yx');
    slab(ATR.x0, ATR.z1, 11.4, HS, 'yz'); slab(11.4, ATR.z1, ATR.x1, -2.95, 'yzZ'); slab(18.3, -2.95, ATR.x1, HS, 'yx');
    slab(X0, Z0, HW, -8.0, ''); slab(X0, -8.0, -4.675, HS, '');   // over the west rooms (their own ceilings hide it)
    k.floor(HW, Z0, ATR.x0, HS, 'concrete', { y: UP, step: 0.6, tint: [0.3, 0.28, 0.34] }); k.floor(ATR.x1, Z0, X1, HS, 'woodFloor', { y: UP, step: 0.6, tint: 0.4 });
    k.floor(ATR.x0, ATR.z1, ATR.x1, HS, 'concrete', { y: UP, step: 0.6, tint: [0.3, 0.28, 0.34], skip: [[11.4, -2.95, 18.3, HS]] });
    k.floor(X0, Z0, -7, -10.9, 'carpet', { y: UP, step: 0.5, tint: [0.36, 0.1, 0.2] }); k.floor(X0, -10.9, -7, HS, 'tile', { y: UP, step: 0.45, tint: [0.6, 0.62, 0.66] });
    k.floor(-7, Z0, HW, HS, 'woodFloor', { y: UP, step: 0.5, tint: 0.45, skip: [[-4.675, -8.0, HW, HS]] });

    // ================================================= walls
    // the outside: the alley side, the back, the east side, the street front (outer skins; the rooms lay their own faces over them)
    wall('z', X0 - 0.125, Z0 - 0.25, ZF, 8.2, 'brick', { t: 0.25, only: '-', tint: 0.55, ops: [[0.25, 1.35, 2.2]], step: 0.6 });
    wall('x', Z0 - 0.125, X0 - 0.25, X1 + 0.25, TOPH, 'concreteWall', { t: 0.25, only: '+', tint: 0.4, step: 0.5 });
    wall('z', X1 + 0.125, Z0, ZF, TOPH, 'brick', { t: 0.25, only: '-', tint: 0.5, step: 0.5 });
    wall('x', ZF + 0.125, X0 - 0.25, X1 + 0.25, 7.0, 'brick', { t: 0.25, only: '+', tint: 0.45, ops: [[14.0, 16.0, 2.5]], step: 0.5 });
    k.box(X0 - 0.25, 7.0, ZF - 0.1, X1 + 0.25, 7.2, ZF + 0.35, 'concrete', { faces: 'ZYy', tint: 0.4, collide: false });   // the parapet
    // the alley's far wall and its end
    wall('z', AL - 0.05, Z0 - 0.25, ZF + 0.2, 8, 'brick', { t: 0.1, only: '+', tint: 0.5, step: 0.6 });
    wall('x', Z0 - 0.05, AL, X0 - 0.25, 8, 'brick', { t: 0.1, only: '+', tint: 0.45 });
    wall('x', 23.35, -25, 25, 12, 'brick', { t: 0.2, only: '-', tint: 0.5, step: 1.2 });   // across the street
    // the hall: its west wall (booths, the staff door, the arches upstairs) and its south wall (the way in, the stairs)
    wall2('z', HW, Z0, HS, TOPH, ['concreteWall', 0.38], ['paintedBlock', 0.3], { step: 0.5, ops: [[-21.9, -20.9, 2.1], [-20.6, -18.2, UP + 2.6, UP], [-13.6, -11.2, UP + 2.6, UP]] });
    wall2('x', HS, HW, X1, TOPH, ['block', 0.34], ['paintedBlock', 0.26], { step: 0.5, ops: [[4.0, 6.6, 3.0]] });
    wall2('x', HS, X0, HW - 0.125, UH, ['block', 0.34], ['tile', [0.7, 0.74, 0.76]], { ops: [[-12.2, -11.2, 2.1], [-7.9, -6.9, 2.1], [-4.6, -3.2, 2.6]] });   // corridor | toilets, the back stairs
    // ---- the hall's skins: a black stage wall, dark walls over the bar, the booths' backs
    skin('z', HW + 0.126, -19.8, -8.2, 0, SB, 'wallpaper', [0.4, 0.16, 0.28], 1);

    // ---- the west block, downstairs: the staff corridor, office, stockroom, toilets, back stairs
    wall2('x', -17.2, X0, -7, GH, ['block', 0.7], ['drywall', 0.62], { t: 0.2 });                                  // office | stock
    wall2('z', -7, Z0, -17.3, GH, ['block', 0.7], ['drywall', 0.62], { t: 0.2, ops: [[-19.1, -18.1, 2.1]] });       // office | staff corridor
    wall2('x', -9.1, X0, -4.925, GH, ['tile', [0.7, 0.74, 0.76]], ['block', 0.7], { t: 0.2 });                     // stock | toilets
    wall2('x', -9.1, -4.925, HW - 0.125, SB, ['paintedBlock', 0.3], ['block', 0.7], { t: 0.2 });                   // stock | stairs
    wall('z', -9.4, -9.0, HS - 0.125, GH, 'tile', { t: 0.2, tint: [0.7, 0.74, 0.76] });                             // women | men
    wall2('z', -4.8, -9.2, HS - 0.125, UP, ['paintedBlock', 0.3], ['tile', [0.7, 0.74, 0.76]]);                    // men | stairs
    for (const [s0, s1, mat, tint] of [[Z0, -17.2, 'drywall', 0.62], [-17.2, -9.1, 'block', 0.7], [-9.1, HS, 'tile', [0.7, 0.74, 0.76]]]) skin('z', X0, s0, s1, 0, GH, mat, tint, 1);
    skin('x', Z0, X0, HW - 0.125, 0, GH, 'drywall', 0.62, 1);
    ceiling(X0, Z0, HW, -9.1, GH, 'drywall', 0.6); ceiling(X0, -9.1, -4.8, HS, GH, 'drywall', 0.7);
    door('z', HW, -21.4, 1.0, { side: -1, hinge: -1, ang: 1.35, sign: 'staff', signW: 0.5, tint: 0x3a3c44 });   // STAFF ONLY, ajar into the staff corridor
    door('z', -7, -18.6, 1.0, { t: 0.2, side: -1, hinge: 1, ang: 1.45, tint: 0x6a5a48 });                         // the office
    door('x', HS, -11.7, 1.0, { side: -1, hinge: 1, ang: 1.5, sign: 'women', signW: 0.44, tint: 0x2c3a44 });
    door('x', HS, -7.4, 1.0, { side: -1, hinge: -1, ang: 1.5, sign: 'men', signW: 0.44, tint: 0x2c3a44 });

    // ---- the west block, upstairs: the VIP rooms, the upstairs WC, the hallway, the back stairs coming up
    wall2('z', -7, Z0, HS, UH, ['paneling', 0.4], ['wallpaper', [0.42, 0.18, 0.3]], { t: 0.2, y0: UP, ops: [[-22.3, -20.7, UP + 2.4], [-18.05, -16.45, UP + 2.4], [-13.85, -12.25, UP + 2.4], [-6.4, -5.4, UP + 2.1]] });
    for (const z of [-19.3, -15.2]) wall('x', z, X0, -7.1, UH, 'wallpaper', { t: 0.2, y0: UP, tint: [0.42, 0.18, 0.3] });
    wall2('x', -10.9, X0, -7.1, UH, ['tile', [0.66, 0.7, 0.72]], ['wallpaper', [0.42, 0.18, 0.3]], { t: 0.2, y0: UP });
    skin('z', X0, Z0, -10.9, UP, UH, 'wallpaper', [0.42, 0.18, 0.3], 1); skin('z', X0, -10.9, HS, UP, UH, 'tile', [0.66, 0.7, 0.72], 1);
    skin('x', Z0, X0, -7.1, UP, UH, 'wallpaper', [0.42, 0.18, 0.3], 1); skin('x', Z0, -6.9, HW - 0.125, UP, UH, 'paneling', 0.4, 1);
    ceiling(X0, Z0, HW - 0.125, HS, UH, 'drywall', 0.35);
    door('z', -7, -5.9, 1.0, { t: 0.2, y: UP, side: -1, hinge: 1, ang: 1.5, sign: 'wc', signW: 0.44, tint: 0x2c3a44 });
    // the back stairs: 22 steps up from the corridor to the hallway (railing upstairs round the well)
    const RISE = UP / 22, TREAD = 0.3;
    for (let i = 0; i < 22; i++) { const za = -1.4 - (i + 1) * TREAD, zb = -1.4 - i * TREAD, y = (i + 1) * RISE; k.box(-4.675, 0, za, -3.125, y, zb, 'concrete', { faces: 'YZ', tint: 0.32, step: 0.5 }); k.det.box('paint', 0xc8a81a, 1.5, 0.01, 0.04, { x: -3.9, y: y + 0.005, z: za + 0.03 }); }
    k.det.tube('chrome', 0x9a9a9a, [[-4.6, 1.15, -1.4], [-4.6, UP + 0.95, -8.0]], 0.02, { seg: 6, n: 2 });
    const rail = (x0, z0, x1, z1, y, o = {}) => {   // a balcony railing: posts, glass, a steel top rail; solid 1.05 m
      const X = Math.abs(z1 - z0) < 1e-6, L = X ? Math.abs(x1 - x0) : Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, H = 1.05;
      k.det.box('chrome', 0xb8bcc4, X ? L : 0.06, 0.05, X ? 0.06 : L, { x: cx, y: y + H - 0.025, z: cz });
      for (const h of [0.12, 0.42, 0.72]) k.det.box('chrome', 0x6a6e76, X ? L : 0.025, 0.025, X ? 0.025 : L, { x: cx, y: y + h, z: cz });   // open rails: you can see the floor through them
      const n = Math.max(1, Math.round(L / 1.5)); for (let i = 0; i <= n; i++) { const f = i / n, x = X ? Math.min(x0, x1) + L * f : cx, z = X ? cz : Math.min(z0, z1) + L * f; k.det.box('chrome', 0x8a8e96, 0.05, H, 0.05, { x, y: y + H / 2, z }); }
      k.solid(X ? Math.min(x0, x1) : cx - 0.04, y, X ? cz - 0.04 : Math.min(z0, z1), X ? Math.max(x0, x1) : cx + 0.04, y + H, X ? cz + 0.04 : Math.max(z0, z1), { shadow: false });
    };
    rail(-4.8, -8.0, -4.8, HS - 0.125, UP, { glass: false });
    fx('glow', 'down', HW - 0.14, UP + 2.2, -6.0, '-x', 0.7, 0.35, 0.8); k.lamp(-3.9, 3.6, -4.5, 0xc8d8ff, 1.2, 6).lamp(-3.9, UP + 2.4, -4.5, 0xc8d8ff, 1.0, 6);

    // ================================================= THE MAIN HALL
    k.ceil = TOPH;
    ceiling(HW, Z0, X1, HS, TOPH, 'concrete', 0.1, 1.0);
    // the balcony fronts: a black fascia over the floor, the steel columns holding it up
    for (const [x0, z0, x1, z1] of [[ATR.x0 - 0.02, Z0, ATR.x0 + 0.02, ATR.z1], [ATR.x1 - 0.02, Z0, ATR.x1 + 0.02, ATR.z1], [ATR.x0, ATR.z1 - 0.02, ATR.x1, ATR.z1 + 0.02]]) k.det.box('paint', 0x0c0c0e, x1 - x0 + 0.02, 0.3, z1 - z0 + 0.02, { x: (x0 + x1) / 2, y: SB + 0.12, z: (z0 + z1) / 2 });
    for (const [x, z] of [[ATR.x0, -22.6], [ATR.x0, ATR.z1], [7.0, ATR.z1], [13.0, ATR.z1], [ATR.x1, ATR.z1], [ATR.x1, -22.6]]) { k.box(x - 0.15, 0, z - 0.15, x + 0.15, SB, z + 0.15, 'metal', { faces: 'xXzZ', tint: 0.2, step: 0.5 }); k.det.box('paint', 0xf2c21a, 0.31, 0.12, 0.31, { x, y: 1.1, z }); }
    rail(ATR.x0 + 0.04, Z0, ATR.x0 + 0.04, ATR.z1, UP); rail(ATR.x1 - 0.04, Z0, ATR.x1 - 0.04, ATR.z1, UP); rail(ATR.x0, ATR.z1 + 0.04, ATR.x1, ATR.z1 + 0.04, UP);
    rail(11.4, -2.95, 18.3, -2.95, UP); rail(18.3, -2.95, 18.3, HS - 0.125, UP);
    // ---- the LED floor's frame
    const FX0 = FLOOR.x0, FZ0 = FLOOR.z0, FX1 = FX0 + FLOOR.nx, FZ1 = FZ0 + FLOOR.nz;
    for (const [x, z, w, d] of [[(FX0 + FX1) / 2, FZ0 - 0.04, FLOOR.nx + 0.16, 0.08], [(FX0 + FX1) / 2, FZ1 + 0.04, FLOOR.nx + 0.16, 0.08], [FX0 - 0.04, (FZ0 + FZ1) / 2, 0.08, FLOOR.nz], [FX1 + 0.04, (FZ0 + FZ1) / 2, 0.08, FLOOR.nz]]) k.det.box('chrome', 0x8a8a90, w, 0.012, d, { x, y: 0.006, z });
    k.box(FX0, -0.05, FZ0, FX1, 0.0, FZ1, 'concrete', { faces: 'Y', tint: 0.05, collide: false, shadow: false });
    for (const [x, z] of [[FCX - 3.5, FCZ - 2.5], [FCX + 3.5, FCZ - 2.5], [FCX - 3.5, FCZ + 2.5], [FCX + 3.5, FCZ + 2.5]]) k.lamp(x, 0.4, z, 0xb060ff, 1.3, 6.5);

    // ---- the DJ booth: a raised stage, the decks, an LED wall behind (the old room's booth, moved: x + 4.5, z - 6.8)
    const SX = x => x + 4.5, SZ = z => z - 6.8, BZ = SZ(-14.4);
    k.box(SX(2.6), 0, Z0, SX(8.4), 1.0, BZ, 'metal', { faces: 'YxXZ', tint: 0.22, step: 0.4 });
    k.box(SX(8.85), 0, SZ(-16.3), SX(9.3), 0.34, SZ(-15.0), 'metal', { faces: 'YXzZ', tint: 0.3 }); k.box(SX(8.4), 0, SZ(-16.3), SX(8.85), 0.67, SZ(-15.0), 'metal', { faces: 'YzZ', tint: 0.3 });
    for (const y of [0.34, 0.67]) k.det.box('paint', 0xf2c21a, 0.45, 0.02, 0.04, { x: y < 0.5 ? SX(9.07) : SX(8.62), y: y + 0.01, z: SZ(-15.02) });
    fx('glow', 'djfront', SX(5.5), 0.5, BZ + 0.012, '+z', 2.0, 1.0, 0.85);
    k.det.box('paint', 0x0c0c0e, 3.9, 0.92, 0.76, { x: SX(5.5), y: 1.46, z: SZ(-15.3) }); k.solid(SX(3.55), 1.0, SZ(-15.68), SX(7.45), 1.92, SZ(-14.92));
    k.det.box('paint', 0x0c0c0e, 3.9, 0.03, 0.8, { x: SX(5.5), y: 1.935, z: SZ(-15.3) });
    const TOP = 1.95;
    for (const x of [SX(4.78), SX(6.22)]) {
      k.det.box('plastic', 0x1c1c20, 0.34, 0.09, 0.42, { x, y: TOP + 0.045, z: SZ(-15.35) });
      k.det.cyl('chrome', 0x3a3a40, 0.105, 0.014, { x, y: TOP + 0.09, z: SZ(-15.44), seg: 18 });
      k.det.torus('plain', 0x22e4ff, 0.105, 0.005, { x, y: TOP + 0.098, z: SZ(-15.44), rx: HP, ts: 20, rs: 4, glow: 2.4 });
      k.det.box('plain', 0x3a7aff, 0.16, 0.004, 0.06, { x, y: TOP + 0.094, z: SZ(-15.23), glow: 1.6 });
      for (const s of [-1, 1]) k.det.box('plain', s > 0 ? 0x3aff6a : 0xffb01a, 0.035, 0.012, 0.035, { x: x + s * 0.12, y: TOP + 0.095, z: SZ(-15.53), glow: 2.2 });
    }
    k.det.box('plastic', 0x18181c, 0.36, 0.1, 0.42, { x: SX(5.5), y: TOP + 0.05, z: SZ(-15.35) });
    for (let i = 0; i < 4; i++) { const x = SX(5.5) - 0.12 + i * 0.08; for (let j = 0; j < 4; j++) k.det.cyl('plastic', j === 3 ? 0xff2bd6 : 0xc8c8c8, 0.011, 0.014, { x, y: TOP + 0.1, z: SZ(-15.2) - j * 0.055, seg: 8 }); k.det.box('plastic', 0xe8e8e8, 0.018, 0.012, 0.03, { x, y: TOP + 0.106, z: SZ(-15.48) }); for (let m = 0; m < 6; m++) k.det.box('plain', m > 4 ? 0xff2a1a : m > 3 ? 0xffb01a : 0x3aff6a, 0.012, 0.004, 0.01, { x: x + 0.025, y: TOP + 0.102, z: SZ(-15.35) + m * 0.016, glow: 1.8 }); }
    k.det.box('plastic', 0x2a2a2e, 0.3, 0.012, 0.22, { x: SX(7.0), y: TOP + 0.1, z: SZ(-15.35), rx: -0.25 }); k.det.box('chrome', 0x6a6a70, 0.04, 0.09, 0.04, { x: SX(7.0), y: TOP + 0.045, z: SZ(-15.3) });
    k.det.box('plastic', 0x2a2a2e, 0.3, 0.2, 0.01, { x: SX(7.0), y: TOP + 0.21, z: SZ(-15.47), rx: 0.25 }); fx('glow', 'laptop', SX(7.0), TOP + 0.21, SZ(-15.461), '+z', 0.27, 0.18, 0.9, 0);
    k.det.torus('rubber', 0x1a1a1a, 0.08, 0.012, { x: SX(4.1), y: TOP + 0.02, z: SZ(-15.3), rx: HP, ts: 14, rs: 5 });
    for (const x of [SX(3.05), SX(7.95)]) { k.det.box({ all: 'paint', pz: 'grille' }, 0x18181a, 0.42, 0.5, 0.36, { x, y: 1.25, z: SZ(-15.8), ry: x < SX(5) ? 0.5 : -0.5 }); k.solid(x - 0.25, 1.0, SZ(-16.05), x + 0.25, 1.5, SZ(-15.55)); }
    k.lamp(SX(5.5), 2.5, SZ(-15.6), 0xffb070, 0.5, 3.2);
    k.det.tube('steel', 0x2a2a2a, [[SX(3.75), TOP, SZ(-15.6)], [SX(3.8), TOP + 0.3, SZ(-15.62)], [SX(3.95), TOP + 0.42, SZ(-15.45)]], 0.006, { seg: 4, n: 6 }); k.det.lathe('paint', 0x1a1a1a, [[0, 0], [0.04, 0], [0.05, -0.06], [0, -0.06]], { seg: 8, x: SX(3.97), y: TOP + 0.44, z: SZ(-15.42) }); k.det.cyl('plain', 0xffd8a0, 0.03, 0.005, { x: SX(3.97), y: TOP + 0.375, z: SZ(-15.42), glow: 3 });
    k.fillShelf(level(SX(3.6), SX(4.4), SZ(-15.66), SZ(-14.96), TOP, PI, 0.4), { bottle: 2, jar: 2, soda: 1 }, 0.7);
    const LW = { x0: FCX - 56 * 0.15 / 2, y0: 2.05, z: Z0 + 0.06, nx: 56, ny: 26, p: 0.15 };
    k.det.box('paint', 0x0a0a0a, LW.nx * LW.p + 0.16, LW.ny * LW.p + 0.16, 0.12, { x: LW.x0 + LW.nx * LW.p / 2, y: LW.y0 + LW.ny * LW.p / 2, z: Z0 - 0.01 });
    k.lamp(FCX, 4.0, Z0 + 0.8, 0x7a50ff, 2.2, 8);

    // ---- speaker stacks either side of the booth, and flown arrays over the sides of the floor
    const stack = (x, z) => {
      for (let i = 0; i < 2; i++) { const y = 0.31 + i * 0.62; k.det.box({ all: 'paint', pz: 'grille' }, 0x1a1a1c, 1.2, 0.6, 0.85, { x, y, z }); k.det.box('paint', 0x050505, 1.0, 0.05, 0.02, { x, y: y - 0.2, z: z + 0.43 }); }
      for (let i = 0; i < 2; i++) { const y = 1.24 + 0.275 + i * 0.55, zz = z - 0.12;
        k.det.box('paint', 0x1a1a1c, 1.0, 0.53, 0.6, { x, y, z: zz });
        for (const s of [-0.25, 0.25]) k.det.lathe('rubber', 0x0e0e0e, [[0, -0.07], [0.05, -0.06], [0.16, -0.005], [0.18, 0], [0.18, 0.012], [0, 0.012]], { seg: 14, x: x + s, y, z: zz + 0.3, rx: HP });
        k.det.box('paint', 0x0a0a0a, 0.18, 0.12, 0.02, { x, y: y + 0.12, z: zz + 0.305 }); k.det.box('plain', 0x2a6aff, 0.02, 0.02, 0.01, { x: x + 0.42, y: y - 0.2, z: zz + 0.31, glow: 3 });
      }
      k.solid(x - 0.6, 0, z - 0.45, x + 0.6, 2.34, z + 0.45);
    };
    stack(5.0, -22.4); stack(15.0, -22.4);
    const FY = 7.2;
    const flown = (x, z) => {
      k.det.box('paint', 0x1a1a1a, 1.0, 0.06, 0.6, { x, y: FY, z });
      for (const s of [-0.45, 0.45]) k.det.rod('steel', 0x6a6a6a, 0.008, TOPH - FY, { rz: HP, x: x + s, y: (TOPH + FY) / 2, z });
      for (let i = 0; i < 5; i++) { const tilt = 0.05 + i * 0.08, y = FY - 0.22 - i * 0.29; k.det.box({ all: 'paint', pz: 'grille' }, 0x18181a, 0.9, 0.27, 0.55, { x, y, z: z + i * 0.03, rx: tilt, ry: x < FCX ? 0.35 : -0.35 }); }
      k.shade(x - 0.45, FY - 1.6, z - 0.3, x + 0.45, FY, z + 0.3);
    };
    flown(1.6, -12); flown(18.4, -12);

    // ---- the lighting truss over the floor, hung from the roof
    const TY = 6.6, TW = 0.3, tx0 = FX0 - 0.4, tx1 = FX1 + 0.4, tz0 = FZ0 - 1.0, tz1 = FZ1 + 0.6, tzm = (tz0 + tz1) / 2;
    const truss = (a, b) => {
      const X = Math.abs(b[1] - a[1]) < 1e-3, L = X ? Math.abs(b[0] - a[0]) : Math.abs(b[1] - a[1]), h = TW / 2;
      for (const sy of [0, TW]) for (const s of [-h, h]) { const p0 = X ? [a[0], TY + sy, a[1] + s] : [a[0] + s, TY + sy, a[1]], p1 = X ? [b[0], TY + sy, b[1] + s] : [b[0] + s, TY + sy, b[1]]; k.det.tube('chrome', 0xb8bcc4, [p0, p1], 0.022, { seg: 5, n: 1 }); }
      const n = Math.max(1, Math.round(L / 0.6));
      for (let i = 0; i < n; i++) for (const s of [-h, h]) { const t0 = i / n, t1 = (i + 1) / n, up = i & 1; const P = (t, y) => X ? [mix(a[0], b[0], t), TY + y, a[1] + s] : [a[0] + s, TY + y, mix(a[1], b[1], t)]; k.det.tube('chrome', 0xa8acb4, [P(t0, up ? TW : 0), P(t1, up ? 0 : TW)], 0.01, { seg: 4, n: 1 }); }
    };
    truss([tx0, tz0], [tx1, tz0]); truss([tx0, tz1], [tx1, tz1]); truss([tx0, tz0], [tx0, tz1]); truss([tx1, tz0], [tx1, tz1]); truss([tx0, tzm], [tx1, tzm]);
    for (const x of [tx0, tx1]) for (const z of [tz0, tz1]) { k.det.box('chrome', 0x9a9ea6, TW + 0.06, TW + 0.06, TW + 0.06, { x, y: TY + TW / 2, z }); k.det.rod('steel', 0x4a4a4a, 0.01, TOPH - TY - TW, { rz: HP, x, y: (TOPH + TY + TW) / 2, z }); }
    const HEADS = [];
    for (const z of [tz0, tz1]) for (const x of [FCX - 5.6, FCX - 1.9, FCX + 1.9, FCX + 5.6]) {
      const y = TY - 0.02; k.det.box('paint', 0x141416, 0.34, 0.12, 0.28, { x, y: y - 0.06, z });
      for (const s of [-1, 1]) k.det.box('paint', 0x141416, 0.04, 0.32, 0.14, { x: x + s * 0.14, y: y - 0.26, z });
      k.det.cyl('paint', 0x1c1c1e, 0.11, 0.3, { x, y: y - 0.52, z, seg: 12 }); k.det.cyl('plain', 0xdde4ff, 0.075, 0.01, { x, y: y - 0.53, z, seg: 12, glow: 0.6 });
      HEADS.push([x, y - 0.54, z]);
    }
    const STROBES = [[tx0, TY - 0.15, tzm], [tx1, TY - 0.15, tzm], [FCX - 2.4, TY - 0.15, tzm], [FCX + 2.4, TY - 0.15, tzm]];
    for (const [x, y, z] of STROBES) { k.det.box('paint', 0x141416, 0.5, 0.22, 0.26, { x, y, z }); k.det.box('plain', 0xe8eef8, 0.44, 0.15, 0.01, { x, y, z: z + 0.135, glow: 0.4 }); k.det.box('plain', 0xe8eef8, 0.44, 0.15, 0.01, { x, y, z: z - 0.135, glow: 0.4 }); }
    const LASERS = [[FCX - 2.8, TY - 0.12, tz0 + 0.05], [FCX + 2.8, TY - 0.12, tz0 + 0.05]];
    for (const [x, y, z] of LASERS) { k.det.box('paint', 0x101012, 0.3, 0.16, 0.36, { x, y, z: z - 0.05 }); k.det.box('plain', 0x40ff60, 0.08, 0.04, 0.01, { x, y, z: z + 0.135, glow: 1.5 }); }
    // ducts and the grid of the black roof
    k.det.rod('galv', 0x3a3a3e, 0.4, 26, { x: 10.3, y: TOPH - 0.6, z: -4.0, seg: 16 });
    k.det.rod('galv', 0x3a3a3e, 0.32, 21, { ry: HP, x: 22.4, y: TOPH - 0.5, z: -12.3, seg: 14 });
    for (const z of [-22, -17, -12, -7, -2]) k.det.box('paint', 0x141416, 26.4, 0.35, 0.15, { x: 10.3, y: TOPH - 0.17, z });
    // baked washes: coloured light on the walls, the balcony fronts and the roof
    k.lamp(HW + 0.6, 6.5, -16, 0xff30c0, 4.5, 12).lamp(X1 - 0.6, 6.5, -16, 0x3060ff, 4.5, 12).lamp(FCX, 6.5, HS - 0.6, 0x20b8ff, 4.5, 12);
    k.lamp(3.0, 4.2, -22.6, 0xff30d0, 3.0, 8).lamp(17.0, 4.2, -22.6, 0x3060ff, 3.4, 9).lamp(FCX, 8.5, FCZ, 0x8a40ff, 3.0, 13);
    k.lamp(FCX - 5, 2.6, -7.8, 0x7030ff, 1.6, 7).lamp(FCX + 5, 2.6, -7.8, 0x2070ff, 1.6, 7);
    // under the south balcony: dark, a few downlights, high tables
    for (const x of [2.5, 7.5, 12.5, 17.0]) { k.det.cyl('plain', 0xffd0a0, 0.06, 0.01, { x, y: SB - 0.01, z: -4.2, seg: 10, glow: 3 }); k.lamp(x, SB - 0.3, -4.2, 0xffb080, 1.1, 5); }
    for (const [x, z] of [[10.2, -5.9], [16.6, -5.6], [-1.6, -4.8]]) { k.det.cyl('chrome', 0x5a5a5e, 0.25, 0.02, { x, y: 0, z, seg: 14 }); k.det.cyl('chrome', 0x8a8a8e, 0.035, 1.05, { x, y: 0, z, seg: 8 }); k.det.cyl('stone', 0x1e1e24, 0.36, 0.04, { x, y: 1.05, z, seg: 18 }); k.solid(x - 0.3, 0, z - 0.3, x + 0.3, 1.09, z + 0.3); k.fillShelf(level(x - 0.25, x + 0.25, z - 0.25, z + 0.25, 1.09, R(0, TAU), 0.35), { bottle: 2, jar: 2, soda: 1 }, 0.6); }

    // ---- the grand stair: up along the south wall, from the bar end to the south balcony
    const GX = 18.0, GZ0 = -2.725, GZ1 = HS - 0.125;
    for (let i = 0; i < 22; i++) {
      const xa = GX - (i + 1) * TREAD, xb = GX - i * TREAD, y = (i + 1) * RISE;
      k.box(xa, 0, GZ0, xb, y, GZ1, 'metal', { faces: 'YXz', tint: 0.18, step: 0.5 });
      k.det.box('plain', 0x22e4ff, 0.02, 0.012, GZ1 - GZ0 - 0.1, { x: xb - 0.015, y: y - 0.02, z: (GZ0 + GZ1) / 2, glow: 1.2 });   // a lit nosing on each step
      if (i % 2 === 0) { k.det.box('chrome', 0x8a8e96, 0.04, 1.0, 0.04, { x: (xa + xb) / 2, y: y + 0.5, z: GZ0 + 0.04 }); }
      k.solid(xa, y, GZ0 - 0.08, xb, y + 1.0, GZ0, { shadow: false });   // the stair's railing
    }
    { const L = Math.hypot(22 * TREAD, UP), a = Math.atan2(UP, 22 * TREAD); k.det.tube('chrome', 0xc0c4cc, [[GX, RISE + 1.0, GZ0 + 0.04], [GX - 22 * TREAD, UP + 1.0, GZ0 + 0.04]], 0.022, { seg: 6, n: 2 }); for (const h of [0.35, 0.7]) k.det.box('chrome', 0x6a6e76, L, 0.025, 0.025, { x: GX - 11 * TREAD, y: UP / 2 + 0.1 + h, z: GZ0 + 0.04, rz: -a }); }
    k.det.tube('chrome', 0x9a9a9a, [[GX, RISE + 0.95, GZ1 - 0.05], [GX - 22 * TREAD, UP + 0.95, GZ1 - 0.05]], 0.02, { seg: 6, n: 2 });
    fx('glow', 'up', GX + 0.25, 2.6, HS - 0.14, '-z', 0.8, 0.4, 0.9); fx('glow', 'down', 10.6, UP + 2.3, HS - 0.14, '-z', 0.7, 0.35, 0.8);
    k.lamp(15, 3.0, -1.9, 0x40c0ff, 1.2, 5).lamp(11.0, UP + 2.4, -2.0, 0xffc890, 1.0, 5);

    // ---- the bar (under the east balcony)
    const CX = 20.4, C0 = -21.0, C1 = -9.0, CL = C1 - C0, CM = (C0 + C1) / 2, BX = X1;
    k.det.box('wood2', 0x3a2418, 0.72, 1.02, CL, { x: CX, y: 0.51, z: CM });
    for (let z = C0 + 0.3; z < C1; z += 0.3) k.det.box('wood2', 0x2a1a12, 0.02, 0.9, 0.12, { x: CX - 0.37, y: 0.5, z });
    k.det.box('stone', 0x24242a, 0.96, 0.05, CL + 0.1, { x: CX - 0.06, y: 1.045, z: CM });
    k.det.rod('chrome', 0xc8c8c8, 0.022, CL - 0.2, { ry: HP, x: CX - 0.55, y: 0.22, z: CM });
    for (let z = C0 + 0.6; z < C1; z += 1.5) k.det.box('chrome', 0xa8a8a8, 0.18, 0.04, 0.03, { x: CX - 0.45, y: 0.22, z });
    k.solid(CX - 0.42, 0, C0, CX + 0.42, 1.07, C1);
    k.fillShelf(level(CX - 0.5, CX + 0.36, C0 + 0.1, C1 - 0.1, 1.07, -HP, 0.4), BAR, 0.28);
    k.det.box('chrome', 0xd0d0d0, 0.08, 0.36, 0.7, { x: CX + 0.1, y: 1.25, z: -15.0 }); k.det.box('chrome', 0xd0d0d0, 0.12, 0.06, 0.8, { x: CX + 0.06, y: 1.46, z: -15.0 });
    for (let i = 0; i < 4; i++) { const z = -15.27 + i * 0.18; k.det.rod('chrome', 0xd8d8d8, 0.012, 0.1, { x: CX + 0.01, y: 1.4, z }); k.det.cyl('plastic', [0xff2bd6, 0xffb01a, 0x22e4ff, 0xf4f4f4][i], 0.016, 0.12, { x: CX - 0.04, y: 1.42, z, seg: 8 }); }
    k.det.box('plastic', 0x1a1a1a, 0.28, 0.06, 0.3, { x: CX + 0.15, y: 1.1, z: -11.2 }); k.det.box('plastic', 0x1a1a1a, 0.04, 0.24, 0.3, { x: CX + 0.08, y: 1.25, z: -11.2, rz: 0.2 }); k.det.box('plain', 0x6ab0ff, 0.005, 0.2, 0.26, { x: CX + 0.055, y: 1.25, z: -11.2, rz: 0.2, glow: 1.3 });
    for (const z of [-19.6, -17.6, -12.8]) for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) k.det.lathe('glass', 0xd8e8f0, [[0, 0], [0.03, 0], [0.034, 0.11], [0.031, 0.11], [0.027, 0.005], [0, 0.005]], { seg: 7, x: CX + 0.24 - i * 0.075, y: 1.07, z: z + j * 0.075 });
    // the back bar: fridges, a counter, glass shelves of bottles lit from behind, the drinks board
    const backBar = (BX, z0, z1, y, secs, big = true) => {
      const L = z1 - z0, zm = (z0 + z1) / 2;
      k.det.box('paint', 0x111113, 0.62, 0.95, L, { x: BX - 0.31, y: y + 0.475, z: zm }); k.det.box('stone', 0x24242a, 0.66, 0.04, L + 0.1, { x: BX - 0.33, y: y + 0.97, z: zm }); k.solid(BX - 0.64, y, z0, BX, y + 0.99, z1);
      for (let i = 0; i < Math.floor(L / 1.95); i++) { const z = z0 + 0.8 + i * 1.95; k.det.box('plain', 0xb8e0ff, 0.01, 0.62, 1.4, { x: BX - 0.625, y: y + 0.46, z, glow: 0.75 }); for (const yy of [0.3, 0.6]) k.det.box('paint', 0x0a0a0a, 0.012, 0.012, 1.4, { x: BX - 0.632, y: y + yy, z }); for (let j = 0; j < 9; j++) for (const yy of [0.17, 0.47]) k.det.box('plain', [0x3a6a2a, 0x6a3a1a, 0x1a1a1a][(i + j) % 3], 0.012, 0.16, 0.06, { x: BX - 0.635, y: y + yy + 0.06, z: z - 0.6 + j * 0.15 }); }
      k.fillShelf(level(BX - 0.62, BX - 0.05, z0 + 0.1, z1 - 0.1, y + 0.99, -HP, 0.32), { bottle: 2, jar: 2, soda: 1 }, big ? 0.3 : 0.2);
      for (const [a, b] of secs) {
        const m = (a + b) / 2, LL = b - a;
        k.det.box('plain', 0xff9a3c, 0.01, 1.05, LL - 0.06, { x: BX - 0.005, y: y + 1.68, z: m, glow: 1.15 });
        for (const yy of [1.32, 1.68, 2.04]) { k.det.box('glass', 0xc8e0f0, 0.3, 0.012, LL - 0.08, { x: BX - 0.17, y: y + yy, z: m }); k.solid(BX - 0.32, y + yy - 0.006, a, BX, y + yy + 0.006, b, { shadow: false }); }
        for (const z of [a, b]) k.det.box('paint', 0x111111, 0.32, 1.2, 0.04, { x: BX - 0.16, y: y + 1.68, z });
        if (big) k.fillShelf(level(BX - 0.31, BX - 0.02, a + 0.06, b - 0.06, y + 1.326, -HP, 0.33), { bottle: 5, jar: 1 }, 0.4);
        for (const yy of big ? [1.686, 2.046] : [1.686, 2.046]) for (let z = a + 0.1; z < b - 0.06; z += 0.12) { const hh = 0.24 + k.r() * 0.1, rr = 0.032 + k.r() * 0.012, col = k.pick([0x7a4a1a, 0x2a5a2a, 0xd8e8f0, 0xb8b0a0, 0x5a1a2a, 0xd8a030]);
          k.det.lathe('glass', col, [[0, 0], [rr, 0], [rr, hh * 0.62], [rr * 0.45, hh * 0.8], [rr * 0.32, hh * 0.86], [rr * 0.32, hh], [0, hh]], { seg: 6, x: BX - 0.17 + (k.r() - 0.5) * 0.06, y: y + yy + 0.006, z }); }
        k.lamp(BX - 0.25, y + 1.7, m, 0xffa050, 0.75, 3.2);
      }
    };
    backBar(BX, -21.0, -9.2, 0, [[-21.0, -17.1], [-16.9, -13.1], [-12.9, -9.2]]);
    fx('glow', 'drinks', BX - 0.06, 3.05, -15.05, '-x', 3.0, 1.5, 0.75); k.det.box('paint', 0x0a0a0a, 0.06, 1.6, 3.1, { x: BX - 0.02, y: 3.05, z: -15.05 });
    k.lamp(22.6, 3.0, -15.05, 0xd0a0ff, 0.6, 3.5);
    for (let i = 0; i < 6; i++) { const z = -20.0 + i * 2.0, y = 2.55; k.det.rod('rubber', 0x111111, 0.004, SB - y - 0.15, { rz: HP, x: CX, y: (SB + y + 0.15) / 2, z }); k.det.lathe('paint', 0x1a1a1a, [[0.006, 0.17], [0.03, 0.16], [0.13, 0.0], [0.125, -0.005], [0.025, 0.15]], { seg: 14, x: CX, y, z }); k.det.cyl('plain', 0xffc880, 0.05, 0.01, { x: CX, y: y + 0.03, z, glow: 3 }); k.lamp(CX, y - 0.1, z, 0xffb060, 1.4, 4.5); }
    k.lamp(19.8, 0.15, -17, 0x20d0ff, 0.5, 3.5).lamp(19.8, 0.15, -12, 0x20d0ff, 0.5, 3.5);
    for (const z of [-20.9, -18.8, -16.4, -14.0, -11.6, -9.3]) k.place('stool', 19.62 + (k.r() - 0.5) * 0.06, 0, z, R(0, TAU));
    k.place('cooler', 21.9, 0, -23.1, 0.1); k.place('trashcan', 21.6, 0, -8.6, 0);
    k.scatter(21.0, -20.8, 22.7, -9.4, { bottle: 2, boxS: 1, soda: 2 }, 3, { pad: 0.15 });

    // ---- the booths downstairs, under the west balcony: three little rooms with curtains
    for (const z of [-19.7, -15.9, -12.1, -8.3]) wall('x', z, HW + 0.125, ATR.x0 - 0.125, SB, 'wallpaper', { t: 0.2, tint: [0.4, 0.16, 0.28] });
    wall2('z', ATR.x0, -19.8, -8.2, SB, ['concreteWall', 0.3], ['wallpaper', [0.4, 0.16, 0.28]], { ops: [[-18.6, -17.0, 2.4], [-14.8, -13.2, 2.4], [-11.0, -9.4, 2.4]] });
    const BOOTHCOL = [0xa040ff, 0xff3a6a, 0x3a8aff, 0xffa030, 0x30e0a0, 0xff40c0];
    BOOTHS.slice(0, 3).forEach((b, i) => {
      const [xb, z0, xf, z1] = b.region, zm = (z0 + z1) / 2;
      ceiling(xb, z0, xf, z1, 3.1, 'drywall', [0.32, 0.18, 0.28], 0.5);
      boothFit(b, VEL, BOOTHCOL[i]); curtain(ATR.x0, zm, 1.6, 0, 2.38, 1);
      fx('add', 'private', ATR.x0 + 0.14, 2.8, zm, '+x', 1.0, 0.5, 0.8); fx('lit', i === 1 ? 'p2' : 'p' + (i * 3 % 8), xb + 0.02, 1.9, zm, '+x', 0.5, 0.75, 1.0);
    });
    k.lamp(0.6, 3.2, -14, 0xff60c0, 0.9, 5);
    // the corner by the stage and the lounge corner at the other end
    sofa(HW + 0.125, -7.4, HW + 0.775, -4.6, '-x', 0); lowTable(-1.2, -6.0, 0.7, 1.1, 0);
    for (const [x, z] of [[-2.4, -21.6], [-1.0, -7.2]]) k.lamp(x, 3.4, z, 0x8040ff, 0.8, 5);
    fx('lit', 'nophoto', ATR.x0 - 0.13, 1.9, -20.9, '-x', 1.2, 0.6, 1.0); k.det.box('plain', 0xffe8c0, 0.05, 0.05, 0.4, { x: HW + 0.16, y: 2.4, z: -21.4, glow: 2.2 }); k.lamp(HW + 0.5, 2.3, -21.4, 0xffd8a0, 0.5, 3);
    fx('lit', 'stickers', HW + 0.14, 1.5, -2.6, '+x', 0.7, 0.7, 1.0, 0.1); fx('lit', 'p6', 3.6, 1.7, HS - 0.13, '-z', 0.6, 0.9, 1.2); fx('lit', 'p3', 8.0, 1.7, HS - 0.13, '-z', 0.6, 0.9, 1.2);
    fx('glow', 'exit', 5.3, 3.35, HS - 0.14, '-z', 0.8, 0.4, 1.0); k.lamp(5.3, 3.2, HS - 0.4, 0x30ff70, 0.25, 2.5);
    k.place('trashcan', -2.5, 0, -1.6, 0); k.place('trashcan', 18.6, 0, -6.5, 0.5);
    k.scatter(-2.5, -7.4, 18.5, -1.4, { bottle: 4, jar: 2, soda: 3, plate: 1 }, 10, { pad: 0.25 });
    k.scatter(FX0, FZ0 - 1.8, FX1, FZ0 - 0.4, { bottle: 2, soda: 2 }, 3, { pad: 0.2 });
    k.decal('water', 9.5, 0, -6.5, 'floor', 1.2, 0.9, 0.4, 0.7); k.decal('grime', 19.0, 0, -15, 'floor', 1.4, 12, 0, 0.6); k.decal('grime', 9.0, 0, -4.0, 'floor', 14, 2.4, 0, 0.5);

    // ================================================= UPSTAIRS: the balconies
    // the south balcony: sofas along the back wall, low tables, people at the rail
    sofa(1.6, HS - 0.775, 4.4, HS - 0.125, '+z', UP); sofa(6.6, HS - 0.775, 9.4, HS - 0.125, '+z', UP);
    lowTable(3.0, -2.6, 1.3, 0.7, UP); lowTable(8.0, -2.6, 1.3, 0.7, UP);
    for (const x of [3.0, 8.0]) { k.fillShelf(level(x - 0.55, x + 0.55, -2.85, -2.35, UP + 0.46, 0, 0.3), { jar: 2, bottle: 1, soda: 1 }, 0.5); k.lamp(x, UP + 2.4, -2.0, 0xff70c0, 0.9, 5); }
    for (const x of [2.0, 6.0, 10.0, 14.0, 17.6]) { k.det.cyl('plain', 0xffc890, 0.05, 0.01, { x, y: UP + 0.02, z: ATR.z1 + 0.25, seg: 8, glow: 2 }); }   // floor lights along the rail
    fx('lit', 'p1', 5.5, UP + 1.7, HS - 0.13, '-z', 0.6, 0.9, 1.1); fx('lit', 'p5', 12.4, UP + 1.7, HS - 0.13, '-z', 0.6, 0.9, 1.1); fx('lit', 'g2', 14.5, UP + 1.9, HS - 0.13, '-z', 2.2, 1.1, 0.8);
    // the west balcony: high tables, the arches into the VIP hallway
    for (const z of [-22.6, -15.6, -8.6]) { const x = -1.4; k.det.cyl('chrome', 0x5a5a5e, 0.25, 0.02, { x, y: UP, z, seg: 14 }); k.det.cyl('chrome', 0x8a8a8e, 0.035, 1.05, { x, y: UP, z, seg: 8 }); k.det.cyl('stone', 0x1e1e24, 0.36, 0.04, { x, y: UP + 1.05, z, seg: 18 }); k.solid(x - 0.3, UP, z - 0.3, x + 0.3, UP + 1.09, z + 0.3); k.fillShelf(level(x - 0.25, x + 0.25, z - 0.25, z + 0.25, UP + 1.09, R(0, TAU), 0.35), { bottle: 1, jar: 2, soda: 1 }, 0.6); }
    for (const z of [-19.4, -12.4]) fx('add', 'vip', HW + 0.14, UP + 3.1, z, '+x', 1.4, 0.7, 0.9);
    k.lamp(-0.8, UP + 2.6, -19.4, 0xffb020, 1.2, 6).lamp(-0.8, UP + 2.6, -12.4, 0xffb020, 1.2, 6).lamp(-0.8, UP + 2.6, -5, 0xc040ff, 1.0, 6);
    // the east balcony: HALFLIGHT, the upstairs bar
    const UC = 21.55, U0 = -19.0, U1 = -10.0, UL = U1 - U0, UM = (U0 + U1) / 2;
    k.det.box('wood2', 0x2a1a14, 0.6, 1.02, UL, { x: UC, y: UP + 0.51, z: UM }); k.det.box('stone', 0x1a1a20, 0.8, 0.05, UL + 0.1, { x: UC - 0.06, y: UP + 1.045, z: UM });
    k.det.rod('chrome', 0xc8c8c8, 0.02, UL - 0.2, { ry: HP, x: UC - 0.45, y: UP + 0.22, z: UM }); k.solid(UC - 0.36, UP, U0, UC + 0.36, UP + 1.07, U1);
    k.fillShelf(level(UC - 0.42, UC + 0.3, U0 + 0.1, U1 - 0.1, UP + 1.07, -HP, 0.4), BAR, 0.25);
    backBar(BX, -18.6, -10.4, UP, [[-18.6, -14.6], [-14.4, -10.4]], false);
    fx('add', 'lounge', BX - 0.1, UP + 3.3, UM, '-x', 3.4, 1.7, 1.0); k.lamp(22.8, UP + 3.2, UM, 0xffa020, 1.6, 7);
    for (let i = 0; i < 4; i++) { const z = U0 + 1.1 + i * 2.25, y = UP + 2.5; k.det.rod('rubber', 0x111111, 0.004, TOPH - y - 0.2, { rz: HP, x: UC, y: (TOPH + y + 0.2) / 2, z }); k.det.sphere('plain', 0xffc070, 0.09, { x: UC, y, z, ws: 10, hs: 8, glow: 2.4 }); k.lamp(UC, y - 0.1, z, 0xffb060, 1.2, 4.5); }
    k.det.box('plain', 0x22e4ff, 0.02, 0.03, UL - 0.2, { x: UC - 0.31, y: UP + 0.08, z: UM, glow: 1.6 });
    for (const z of [-17.9, -15.9, -13.4, -10.9]) k.place('stool', 20.85 + (k.r() - 0.5) * 0.06, UP, z, R(0, TAU));
    k.place('cooler', 22.9, UP, -20.4, 0.2); k.place('trashcan', 22.9, UP, -8.4, 0);
    // stuff on the floor up there, the light on the people
    k.scatter(HW + 0.3, -23.2, ATR.x0 - 0.4, -2, { bottle: 2, soda: 2, jar: 1 }, 5, { y: UP, pad: 0.25 });
    k.scatter(1.5, -6.5, 11, -3.2, { bottle: 2, soda: 1, jar: 1 }, 3, { y: UP, pad: 0.25 });
    k.lamp(4.0, UP + 2.8, -4.5, 0xb040ff, 1.6, 7).lamp(15.0, UP + 2.8, -4.5, 0x3070ff, 1.6, 7).lamp(21.0, UP + 2.8, -4.5, 0xb040ff, 1.0, 6).lamp(21.0, UP + 2.8, -21.5, 0x3070ff, 1.0, 6);
    // ---- the VIP hallway and rooms (upstairs in the west block)
    for (const z of [-21.6, -15.0, -9.0]) { k.det.cyl('plain', 0xffd8a8, 0.06, 0.01, { x: -5.0, y: UH - 0.01, z, seg: 10, glow: 3 }); k.lamp(-5.0, UH - 0.4, z, 0xffb880, 1.3, 5.5); }
    k.lamp(-5.9, UH - 0.6, -3.5, 0xffb880, 0.9, 5);
    fx('lit', 'p4', -3.3, UP + 1.6, -16.0, '-x', 0.6, 0.9, 1.1); fx('lit', 'p7', -3.3, UP + 1.6, -9.6, '-x', 0.6, 0.9, 1.1); fx('lit', 'stickers', -6.8, UP + 1.3, -9.6, '+x', 0.5, 0.5, 1.0, 0.2);
    BOOTHS.slice(3).forEach((b, i) => {
      const [xb, z0, xf, z1] = b.region, zm = (z0 + z1) / 2;
      boothFit(b, VEL, BOOTHCOL[i + 3]); curtain(-7.1, zm, 1.6, UP, 2.38, -1, 0x2a0e40);
      fx('add', 'private', -6.88, UP + 2.75, zm, '+x', 0.8, 0.4, 0.8);
      fx('lit', ['p0', 'p5', 'p7'][i], xb + 0.02, UP + 1.95, zm + 1.2, '+x', 0.5, 0.75, 1.0); fx('lit', ['p6', 'p1', 'p3'][i], xb + 0.02, UP + 1.95, zm - 1.2, '+x', 0.5, 0.75, 1.0);
      k.lamp(-8.8, UP + 2.4, zm, 0xd080ff, 0.7, 4.5);
      lowTable(-9.2, zm, 0.6, 0.6, UP);   // a side table by the curtain
      k.decal('grime', xb + 1.6, UP, zm, 'floor', 3, 2.6, 0, 0.35);
    });
    k.ceil = UH; k.scatter(-6.6, -22.9, -3.5, -9, { bottle: 1, soda: 1, magazine: 1 }, 3, { y: UP, pad: 0.3 }); k.ceil = TOPH;

    // ================================================= THE TOILETS
    const loos = (x0, x1, z0, depth, y, n, open) => {   // n stalls side by side along x, from the wall at z0 (doors on the +z side)
      const W = (x1 - x0) / n, zf = z0 + depth;
      for (let i = 1; i < n; i++) { const x = x0 + i * W; k.det.box('paint', 0x6a7684, 0.03, 1.85, depth, { x, y: y + 1.075, z: z0 + depth / 2 }); k.solid(x - 0.02, y + 0.15, z0, x + 0.02, y + 2.0, zf, { shadow: false }); }
      k.det.box('paint', 0x6a7684, 0.03, 1.85, depth, { x: x1 - 0.015, y: y + 1.075, z: z0 + depth / 2 }); k.solid(x1 - 0.04, y + 0.15, z0, x1, y + 2.0, zf, { shadow: false });
      for (let i = 0; i < n; i++) {
        const a = x0 + i * W, cx = a + W / 2;
        for (const [p, q] of [[a, a + 0.25], [a + W - 0.25, a + W]]) { k.det.box('paint', 0x6a7684, q - p, 1.85, 0.03, { x: (p + q) / 2, y: y + 1.075, z: zf }); k.solid(p, y + 0.15, zf - 0.02, q, y + 2.0, zf + 0.02, { shadow: false }); }
        k.door({ x: a + 0.255, y: y + 0.15, z: zf, w: W - 0.51, h: 1.8, base: 0, side: 1, both: true, style: 'stall', tint: 0x7a8694 });   // a real stall door, hinged at the low side, shut
        fx('lit', ['scrawl', 'g2', 'stickers', 'scrawl', 'g3'][i % 5], cx, y + 1.4, z0 + 0.02, '+z', 0.9, i % 5 === 1 || i % 5 === 4 ? 0.45 : 0.9, 0.9, (k.r() - 0.5) * 0.15);
        k.det.lathe('enamel', 0xf0f0ec, [[0, 0], [0.13, 0], [0.12, 0.2], [0.19, 0.38], [0.2, 0.4], [0.15, 0.405], [0.13, 0.3], [0, 0.25]], { seg: 14, x: cx, y, z: z0 + 0.45, sz: 1.25 });
        k.det.box('enamel', 0xf0f0ec, 0.42, 0.38, 0.16, { x: cx, y: y + 0.62, z: z0 + 0.1 }); k.solid(cx - 0.21, y, z0, cx + 0.21, y + 0.42, z0 + 0.7);
        k.decal(k.pick(['grime', 'water', 'damp']), cx, y, z0 + 0.6, 'floor', 0.8, 0.6, k.r() * 3, 0.7);
      }
      k.det.box('paint', 0x6a7684, x1 - x0, 0.05, 0.05, { x: (x0 + x1) / 2, y: y + 2.02, z: zf });
    };
    const sinks = (ax, c, s0, s1, y, dir) => {   // a counter with basins along a wall (ax 'x': wall at z = c; 'z': at x = c), facing dir
      const X = ax === 'x', L = s1 - s0, m = (s0 + s1) / 2, cc = c + dir * 0.275, P = (s, q) => X ? { x: s, z: q } : { x: q, z: s };
      k.det.box('stone', 0x2a2a30, X ? L : 0.55, 0.06, X ? 0.55 : L, { ...P(m, cc), y: y + 0.85 }); k.det.box('paint', 0x18181c, X ? L : 0.5, 0.2, X ? 0.5 : L, { ...P(m, c + dir * 0.25), y: y + 0.72 });
      if (X) k.solid(s0, y + 0.6, Math.min(c, c + dir * 0.55), s1, y + 0.88, Math.max(c, c + dir * 0.55)); else k.solid(Math.min(c, c + dir * 0.55), y + 0.6, s0, Math.max(c, c + dir * 0.55), y + 0.88, s1);
      for (let s = s0 + 0.5; s < s1; s += 1.0) { const p = P(s, c + dir * 0.3); k.det.lathe('enamel', 0xf0f0ec, [[0, 0.79], [0.06, 0.79], [0.17, 0.875], [0.19, 0.885], [0, 0.885]], { seg: 12, x: p.x, y, z: p.z }); const t0 = P(s, c + dir * 0.06), t1 = P(s, c + dir * 0.2); k.det.tube('chrome', 0xd0d0d0, [[t0.x, y + 0.88, t0.z], [t0.x, y + 1.02, t0.z], [t1.x, y + 1.02, t1.z], [t1.x, y + 0.96, t1.z]], 0.012, { seg: 6, n: 8 }); }
      const mp = P(m, c + dir * 0.015); fx('glow', 'mirror', mp.x, y + 1.6, mp.z, X ? (dir > 0 ? '+z' : '-z') : (dir > 0 ? '+x' : '-x'), L, 1.0, 0.5);
      const lp = P(m, c + dir * 0.05); k.det.box('plain', 0xe8f4ff, X ? L : 0.06, 0.04, X ? 0.06 : L, { x: lp.x, y: y + 2.18, z: lp.z, glow: 2.4 });
      const q = P(m, c + dir * 0.4); k.lamp(q.x, y + 2.1, q.z, 0xd8ecff, 0.8, 4);
      k.fillShelf(level(X ? s0 + 0.05 : Math.min(c + dir * 0.03, c + dir * 0.12), X ? s1 - 0.05 : Math.max(c + dir * 0.03, c + dir * 0.12), X ? Math.min(c + dir * 0.03, c + dir * 0.12) : s0 + 0.05, X ? Math.max(c + dir * 0.03, c + dir * 0.12) : s1 - 0.05, y + 0.88, 0, 0.3), { bottle: 1, jar: 1, soda: 1 }, 0.25);
    };
    const dryer = (x, y, z, ry) => k.det.box('chrome', 0xc0c0c0, 0.25, 0.3, 0.15, { x, y: y + 1.35, z, ry });
    const tube = (x, y, z, on = 1, along = 'x') => { k.det.box('plain', on > 0.5 ? 0xd8ecff : 0x8a9aa8, along === 'x' ? 1.2 : 0.3, 0.02, along === 'x' ? 0.3 : 1.2, { x, y: y - 0.01, z, glow: on > 0.5 ? 2.2 : 0.8 }); k.lamp(x, y - 0.3, z, on > 0.5 ? 0xc8e4ff : 0xa8c8ff, on > 0.5 ? 1.2 : 0.35, 6); };
    // women's (downstairs)
    loos(X0, -9.8, -9.0, 1.5, 0, 3, [1.2, 0.3, 1.5]);
    sinks('z', X0, -6.6, -3.2, 0, 1); dryer(-9.62, 0, -4.4, -HP);
    tube(-11.7, GH, -5.5); tube(-11.7, GH, -2.4, 0.3);
    fx('lit', 'oneper', -9.63, 1.7, -6.4, '-x', 0.5, 0.25, 1.0); fx('lit', 'stickers', -12.0, 1.4, HS - 0.14, '-z', 0.6, 0.6, 1.0, 0.2);
    k.place('trashcan', -10.0, 0, -1.6, 0); k.decal('water', -12.0, 0, -4.8, 'floor', 2.0, 1.0, 0.1, 0.8); k.decal('grime', -11.7, 0, -6.0, 'floor', 4, 5, 0, 0.5);
    // men's (downstairs): two stalls, a trough of urinals
    loos(-9.3, -6.5, -9.0, 1.5, 0, 2, [0.4, 1.4]);
    sinks('z', -9.3, -6.2, -3.0, 0, 1); dryer(-5.05, 0, -2.3, -HP);
    for (let i = 0; i < 3; i++) { const z = -6.6 + i * 0.8; k.det.box('enamel', 0xf0f0ec, 0.3, 0.6, 0.4, { x: -5.1, y: 0.85, z }); k.det.box('enamel', 0xd8d8d4, 0.02, 0.5, 0.3, { x: -5.26, y: 0.85, z }); k.solid(-5.25, 0.5, z - 0.2, -4.925, 1.15, z + 0.2); }
    fx('lit', 'g1', -4.94, 2.0, -5.8, '-x', 1.6, 0.8, 0.8); fx('lit', 'oneper', -5.6, 1.7, -8.98, '+z', 0.5, 0.25, 1.0);
    tube(-7.2, GH, -5.2, 0.3); tube(-7.2, GH, -2.6);
    k.place('bucket', -8.8, 0, -1.6, 0.5); k.decal('water', -6.0, 0, -5.8, 'floor', 1.4, 2.0, 0.1, 0.8); k.decal('damp', -7.0, 2.6, -8.98, '+z', 2.0, 1.2, 0);
    // upstairs WC: four stalls along the outside wall, basins on the back wall
    { const sx0 = X0, sx1 = X0 + 1.5; // stalls run along z here: build them by hand
      for (let i = 0; i <= 4; i++) { const z = -10.8 + i * 1.5; if (i > 0 && i < 4) { k.det.box('paint', 0x5a6676, 1.5, 1.85, 0.03, { x: (sx0 + sx1) / 2, y: UP + 1.075, z }); k.solid(sx0, UP + 0.15, z - 0.02, sx1, UP + 2.0, z + 0.02, { shadow: false }); } }
      k.det.box('paint', 0x5a6676, 1.5, 1.85, 0.03, { x: (sx0 + sx1) / 2, y: UP + 1.075, z: -4.815 }); k.solid(sx0, UP + 0.15, -4.84, sx1, UP + 2.0, -4.8, { shadow: false });
      for (let i = 0; i < 4; i++) {
        const z0 = -10.8 + i * 1.5, cz = z0 + 0.75;
        for (const [p, q] of [[z0, z0 + 0.25], [z0 + 1.25, z0 + 1.5]]) { k.det.box('paint', 0x5a6676, 0.03, 1.85, q - p, { x: sx1, y: UP + 1.075, z: (p + q) / 2 }); k.solid(sx1 - 0.02, UP + 0.15, p, sx1 + 0.02, UP + 2.0, q, { shadow: false }); }
        const ang = [1.3, 0.25, 1.5, 0.8][i], dw = 1.0, hz = z0 + 0.25, dz = Math.cos(ang), dx = -Math.sin(ang);
        k.det.box('paint', 0x6a7684, dw, 1.8, 0.03, { x: sx1 + dx * dw / 2, y: UP + 1.05, z: hz + dz * dw / 2, ry: Math.atan2(-dz, dx) });
        fx('lit', ['scrawl', 'g3', 'scrawl', 'stickers'][i], X0 + 0.02, UP + 1.45, cz, '+x', 0.9, i === 1 ? 0.45 : 0.9, 0.9, (k.r() - 0.5) * 0.15);
        k.det.lathe('enamel', 0xf0f0ec, [[0, 0], [0.13, 0], [0.12, 0.2], [0.19, 0.38], [0.2, 0.4], [0.15, 0.405], [0.13, 0.3], [0, 0.25]], { seg: 14, x: X0 + 0.45, y: UP, z: cz, sx: 1.25 });
        k.det.box('enamel', 0xf0f0ec, 0.16, 0.38, 0.42, { x: X0 + 0.1, y: UP + 0.62, z: cz }); k.solid(X0, UP, cz - 0.21, X0 + 0.7, UP + 0.42, cz + 0.21);
        k.decal(k.pick(['grime', 'water', 'damp', 'oldblood']), X0 + 0.6, UP, cz, 'floor', 0.8, 0.6, k.r() * 3, 0.6);
      }
      k.det.box('paint', 0x5a6676, 0.05, 0.05, 6.0, { x: sx1, y: UP + 2.02, z: -7.8 });
    }
    sinks('x', HS - 0.125, -12.4, -9.2, UP, -1); dryer(-7.25, UP, -3.4, -HP);
    tube(-11.0, UH, -7.0, 1, 'z'); tube(-9.0, UH, -3.0, 0.3, 'z');
    fx('lit', 'oneper', -7.22, UP + 1.7, -7.6, '-x', 0.5, 0.25, 1.0); fx('lit', 'g1', -10.6, UP + 1.6, -10.78, '+z', 2.4, 1.2, 0.7);
    k.place('trashcan', -8.0, UP, -1.6, 0); k.decal('water', -10.0, UP, -6.0, 'floor', 2.2, 1.4, 0.2, 0.8); k.decal('grime', -10.6, UP, -6.0, 'floor', 5.5, 8.6, 0, 0.5);

    // ================================================= STAFF: the corridor in, the office (the camera screens), the stockroom
    k.ceil = GH;
    fx('lit', 'staff', HW + 0.14, 1.5, -20.35, '+x', 0.55, 0.28, 1.0); fx('lit', 'p5', -4.9, 1.6, Z0 + 0.02, '+z', 0.6, 0.9, 1.0);
    k.lamp(-5.0, GH - 0.3, -21.0, 0xe8f0ff, 1.0, 5); k.det.box('plain', 0xe8f4ff, 0.3, 0.02, 1.2, { x: -5.0, y: GH - 0.01, z: -21.0, glow: 2 });
    k.place('extinguisher', -3.5, 0, -23.2, 0); k.place('bin', -6.5, 0, -22.9, 0.3);
    for (const z of [-15.6, -12.0]) k.shoplight(-8.5, z, { along: 'x', power: 2.4, col: 0xe8f2ff });
    for (const z of [-16.3, -15.08, -13.86, -12.64]) { const s = k.place('metalshelf', X0, 0, z, HP, { back: true }); k.fillShelf(s, { boxM: 2, boxS: 2, bottle: 2, jar: 2, soda: 1 }, 0.5); }
    { const s = k.place('metalshelf', X0, 0, -10.9, HP, { back: true }); k.fillShelf(s, { boxM: 3, boxL: 1, bin: 1, filebox: 1 }, 0.5); }
    const keg = (x, y, z) => { k.det.lathe('steel', 0xc8ccd0, [[0, 0], [0.2, 0], [0.205, 0.03], [0.2, 0.06], [0.21, 0.29], [0.2, 0.53], [0.205, 0.56], [0.2, 0.59], [0.06, 0.6], [0.03, 0.62], [0, 0.62]], { seg: 12, x, y, z }); };
    for (const [x, z] of [[-6.0, -16.5], [-5.55, -16.5], [-6.0, -16.05], [-5.55, -16.05], [-5.1, -16.5]]) { keg(x, 0, z); k.solid(x - 0.2, 0, z - 0.2, x + 0.2, 0.62, z + 0.2); }
    keg(-5.8, 0.62, -16.3); k.solid(-6.0, 0.62, -16.5, -5.6, 1.24, -16.1);
    const crate = (x, y, z, full = true) => {
      const W = 0.4, D = 0.3, Hc = 0.28, col = 0x1a5a2a;
      k.det.box('plastic', col, W, 0.02, D, { x, y: y + 0.01, z }); for (const s of [-1, 1]) { k.det.box('plastic', col, W, Hc, 0.02, { x, y: y + Hc / 2, z: z + s * (D / 2 - 0.01) }); k.det.box('plastic', col, 0.02, Hc, D, { x: x + s * (W / 2 - 0.01), y: y + Hc / 2, z }); }
      k.solid(x - W / 2, y, z - D / 2, x + W / 2, y + 0.02, z + D / 2); for (const s of [-1, 1]) { k.solid(x - W / 2, y, z + s * D / 2 - 0.015, x + W / 2, y + Hc, z + s * D / 2 + 0.015, { shadow: false }); k.solid(x + s * W / 2 - 0.015, y, z - D / 2, x + s * W / 2 + 0.015, y + Hc, z + D / 2, { shadow: false }); }
      if (full) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if (k.r() < 0.8) k.place('bottle', x - 0.135 + i * 0.09, y + 0.02, z - 0.09 + j * 0.09, k.r() * TAU);
    };
    for (const [x, z, n] of [[-4.2, -10.0, 3], [-4.7, -10.0, 2], [-3.7, -10.0, 1]]) { for (let i = 0; i < n - 1; i++) crate(x, i * 0.28, z, false); crate(x, (n - 1) * 0.28, z, true); }
    k.pile('crate', -8.4, -9.8, 2, 0.2); k.pile('boxL', -10.2, -9.9, 2, -0.1); k.place('cooler', -3.6, 0, -13.0, HP); k.place('bucket', -4.0, 0, -14.6, 0);
    k.place('pallet', -9.5, 0, -13.6, 0.05); k.pile('boxM', -9.7, -13.6, 3, 0.1); k.pile('boxM', -9.2, -13.4, 2, -0.2);
    k.scatter(-13.3, -16.8, -3.5, -9.6, { boxS: 2, bottle: 1, trashbag: 1, magazine: 1 }, 5, { pad: 0.3 });
    k.decal('oil', -8.0, 0, -12.0, 'floor', 1.2, 0.9, 0.5); k.decal('grime', -8.5, 0, -13, 'floor', 9, 6, 0, 0.5);
    // the office: a desk facing the wall of camera screens, filing, a safe
    k.bulb(-10.6, -20.4, { drop: 0.3, power: 1.6, col: 0xffd8a8 });
    k.det.box('wood2', 0x5a3a24, 2.2, 0.04, 0.8, { x: -10.5, y: 0.76, z: -22.9 }); k.det.box('paint', 0x2a2a2a, 0.04, 0.74, 0.76, { x: -11.58, y: 0.37, z: -22.9 }); k.det.box('paint', 0x2a2a2a, 0.45, 0.74, 0.76, { x: -9.65, y: 0.37, z: -22.9 }); k.solid(-11.6, 0, -23.3, -9.4, 0.78, -22.5);
    k.fillShelf(level(-11.5, -9.5, -22.75, -22.5, 0.78, PI, 0.4), { mug: 1, magazine: 2, boxS: 1, lamp: 1 }, 0.6);
    k.det.box('paint', 0x1a1a1c, 2.3, 1.0, 0.06, { x: -11.2, y: 1.63, z: -23.57 });   // the bracket the screens hang on
    for (const sc of CCTV.screens.slice(0, 6)) monitor(sc, 0.025);
    k.lamp(-11.2, 1.4, -22.6, 0x8ab0c8, 0.45, 3);
    k.place('chair', -10.6, 0, -22.0, PI + 0.3); k.place('filecab', X0, 0, -18.4, HP, { back: true }); k.place('filecab', X0, 0, -19.1, HP, { back: true });
    k.det.box('paint', 0x3a3a3e, 0.6, 0.7, 0.55, { x: -13.7, y: 0.35, z: -20.6 }); k.det.box('chrome', 0xc8c8c8, 0.08, 0.08, 0.02, { x: -13.45, y: 0.45, z: -20.31 }); k.solid(-14.0, 0, -20.88, -13.4, 0.7, -20.32);
    { const s = k.place('woodshelf', -8.0, 0, -17.3, PI, { back: true }); k.fillShelf(s, { filebox: 2, boxS: 2, magazine: 2, radio: 1, mug: 1 }, 0.55); }
    fx('lit', 'p4', -13.98, 1.6, -21.8, '+x', 0.6, 0.9, 1.0);

    // ================================================= THE CORRIDOR, CHILL-OUT ROOM, CLOAKROOM, LOBBY
    wall2('x', CS, X0, LX + 0.125, GH, ['paneling', 0.45], ['paintedBlock', 0.28], { ops: [[-6.8, -5.2, 2.3], [6.15, 7.05, 2.1]] });   // corridor | chill-out, cloakroom
    wall2('z', -2, CS + 0.125, ZF, GH, ['paneling', 0.5], ['wallpaper', [0.36, 0.22, 0.34]]);                                       // chill-out | cloakroom
    wall2('z', LX, CS - 0.125, ZF, GH, ['paintedBlock', 0.26], ['paneling', 0.5], { ops: [[4.6, 8.6, 2.3, 1.05]] });                // cloakroom | lobby (the hatch)
    skin('z', X0, HS + 0.125, 0.25, 0, GH, 'paintedBlock', 0.28, 1); skin('z', X0, 0.25, 1.35, 2.2, GH, 'paintedBlock', 0.28, 1); skin('z', X0, 1.35, CS - 0.125, 0, GH, 'paintedBlock', 0.28, 1);   // (round the fire exit)
    skin('z', X0, CS + 0.125, ZF, 0, GH, 'wallpaper', [0.36, 0.22, 0.34], 1);
    skin('x', ZF, X0, -2.125, 0, GH, 'wallpaper', [0.36, 0.22, 0.34], -1); skin('x', ZF, -1.875, LX - 0.125, 0, GH, 'paneling', 0.5, -1); skin('x', ZF, LX + 0.125, 14.0, 0, GH, 'paintedBlock', 0.26, -1); skin('x', ZF, 14.0, 16.0, 2.5, GH, 'paintedBlock', 0.26, -1); skin('x', ZF, 16.0, X1, 0, GH, 'paintedBlock', 0.26, -1);   // (round the way in)
    skin('z', X1 - 0.002, HS + 0.125, ZF, 0, GH, 'paintedBlock', 0.22, -1);
    ceiling(X0, HS, X1, ZF, GH, 'concrete', 0.18);
    door('x', CS, 6.6, 0.9, { side: 1, hinge: 1, ang: 1.4, sign: 'staff', signW: 0.4, tint: 0x5a4a3a });   // the cloakroom's back door
    door('x', CS, -6.0, 1.6, { side: 1, hinge: -1, ang: PI - 0.06, h: 2.3, tint: 0x3a1a2a });                // the chill-out room: a big door swung right back
    // the corridor: posters both sides, a purple tube down the middle
    for (let x = -12.5; x < 7; x += 3.4) { k.det.box('plain', 0x9a50ff, 2.4, 0.03, 0.05, { x, y: GH - 0.03, z: 0.8, glow: 2.6 }); k.lamp(x, GH - 0.25, 0.8, 0x9a50ff, 1.4, 5); }
    const posterRow = [[-13.0, 'p0', '-z'], [-10.4, 'p3', '-z'], [-4.0, 'p1', '-z'], [-2.6, 'p5', '-z'], [-1.2, 'p4', '-z'], [1.4, 'p7', '-z'], [2.8, 'p2', '-z'], [4.6, 'p0', '-z'],
      [-13.2, 'p7', '+z'], [-9.0, 'p2', '+z'], [-1.2, 'p6', '+z'], [0.2, 'p3', '+z'], [1.6, 'p1', '+z'], [7.2, 'p4', '+z']];
    for (const [x, c, f] of posterRow) { const z = f === '-z' ? CS - 0.13 : HS + 0.13; fx('lit', c, x, 1.6, z, f, 0.66, 0.99, 1.25, (k.r() - 0.5) * 0.04); }
    fx('lit', 'stickers', -8.0, 1.3, CS - 0.13, '-z', 0.8, 0.8, 1.1, 0.05); fx('lit', 'g3', 3.6, 1.6, CS - 0.13, '-z', 1.6, 0.8, 0.9);
    fx('glow', 'exit', X0 + 0.15, 2.5, 0.8, '+x', 0.7, 0.35, 1.0); k.lamp(X0 + 0.5, 2.4, 0.8, 0x30ff70, 0.3, 2.5);
    fx('glow', 'up', -3.9, 2.98, HS + 0.14, '+z', 0.7, 0.35, 0.9);
    k.decal('grime', -3, 0, 0.8, 'floor', 20, 1.6, 0, 0.6); k.decal('water', -7.0, 0, 0.0, 'floor', 1.1, 0.8, 0.3, 0.7);
    k.scatter(-13.5, -0.6, 7.6, 2.2, { bottle: 2, soda: 2, magazine: 1 }, 4, { pad: 0.3 });
    k.det.box({ all: 'paint', px: 'paint' }, 0x4a5a6a, 0.05, 2.15, 1.05, { x: X0 - 0.7, y: 1.08, z: 1.35, ry: -1.3 });   // the fire exit, wedged open onto the alley
    k.det.box('steel', 0xb0b0b0, 0.03, 0.04, 0.8, { x: X0 - 0.62, y: 1.05, z: 1.3, ry: -1.3 });
    k.place('crate', X0 - 0.4, 0, -0.25, 0.3);
    // CCTV in the corridor and by the staff door, the cameras in the hall, the street
    cctvCam(CCTV.cams[4], [7.9, GH - 0.05, 0.5]);
    cctvCam(CCTV.cams[5], [0.85, 3.9, Z0 + 0.05]);
    cctvCam(CCTV.cams[0], [X1 - 0.1, 8.7, HS - 0.12]);
    cctvCam(CCTV.cams[1], [16.9, 3.95, Z0 + 0.05]);
    cctvCam(CCTV.cams[3], [HW + 0.1, 7.3, HS - 0.15]);
    cctvCam(CCTV.cams[2], [2.6, 3.85, ZF + 0.3]);
    // the chill-out room: two sofa corners, a rug, low light
    sofa(X0, 4.2, X0 + 0.65, 6.0, '-x', 0); sofa(-11.4, ZF - 0.65, -9.0, ZF, '+z', 0); sofa(-2.775, 5.5, -2.125, 7.3, '+x', 0);
    lowTable(-12.2, 7.6, 1.0, 1.0, 0); lowTable(-3.8, 6.4, 0.8, 1.2, 0);
    k.fillShelf(level(-12.6, -11.8, 7.2, 8.0, 0.46, 0, 0.3), { jar: 2, bottle: 1, soda: 1 }, 0.5);
    k.decal('grime', -8.0, 0, 6.3, 'floor', 6, 3.8, 0, 0.4);
    for (const [x, z, c] of [[-12.0, 6.6, 0xff40a0], [-4.0, 6.6, 0x40a0ff], [-8.0, 4.0, 0xa040ff]]) k.lamp(x, 2.2, z, c, 0.9, 5);
    fx('add', 'logo', -8.0, 2.3, CS + 0.14, '+z', 2.4, 0.6, 0.7); fx('lit', 'g1', -6.0, 1.5, ZF - 0.14, '-z', 2.6, 1.3, 0.7);
    k.place('trashcan', -3.0, 0, 3.4, 0); k.scatter(-13.4, 3.3, -2.8, 9.2, { bottle: 2, soda: 1, magazine: 1 }, 4, { pad: 0.3 });
    // the lobby: dark, a red-lit logo, downlights, the ID booth, the doors in
    for (const [x, z] of [[10.5, 1.0], [14, 1.0], [17.5, 1.0], [11.0, 5.0], [15.0, 5.0], [11.0, 8.8], [15.0, 8.8]]) { k.det.cyl('plain', 0xffe0b0, 0.06, 0.01, { x, y: GH - 0.012, z, seg: 10, glow: 3 }); k.lamp(x, GH - 0.2, z, 0xffb880, 1.8, 5.5); }
    fx('add', 'logo', 14.0, 2.3, HS + 0.14, '+z', 3.2, 0.8, 0.9); k.lamp(14.0, 2.2, HS + 0.6, 0xff30d0, 1.0, 5);
    fx('lit', 'p2', 9.2, 1.6, HS + 0.13, '+z', 0.66, 0.99, 1.2); fx('lit', 'p6', 19.4, 1.6, HS + 0.13, '+z', 0.66, 0.99, 1.2); fx('lit', 'nophoto', 20.8, 2.2, HS + 0.13, '+z', 1.2, 0.6, 1.1);
    const IB = { x0: 19.6, x1: X1, z0: 3.5, z1: 7.8, h: 2.6 };
    k.box(IB.x0, 0, IB.z0, IB.x0 + 0.12, 1.05, IB.z1, 'paneling', { tint: 0.4, step: 0.35 }); k.det.box('stone', 0x24242a, 0.45, 0.04, IB.z1 - IB.z0, { x: IB.x0 + 0.1, y: 1.07, z: (IB.z0 + IB.z1) / 2 });
    k.det.box('glass', 0xa8c0d8, 0.012, 1.2, IB.z1 - IB.z0, { x: IB.x0 + 0.06, y: 1.7, z: (IB.z0 + IB.z1) / 2 }); k.solid(IB.x0, 1.05, IB.z0, IB.x0 + 0.12, 2.3, IB.z1, { shadow: false });
    k.det.box('paint', 0x111111, 0.14, 0.3, IB.z1 - IB.z0, { x: IB.x0 + 0.06, y: 2.45, z: (IB.z0 + IB.z1) / 2 });
    k.box(IB.x0, 0, IB.z0 - 0.06, IB.x1, IB.h, IB.z0 + 0.06, 'paneling', { tint: 0.4, step: 0.35 });
    wall('x', IB.z1, IB.x0, IB.x1, IB.h, 'paneling', { t: 0.12, tint: 0.4, ops: [[21.9, 22.9, 2.1]], top: true });
    k.box(IB.x0, IB.h, IB.z0, IB.x1, IB.h + 0.06, IB.z1, 'paneling', { faces: 'yY', tint: 0.3 });
    door('x', IB.z1, 22.4, 1.0, { t: 0.12, h: 2.1, side: 1, hinge: 1, ang: 1.4, tint: 0x4a3a2a, frame: 0x2a2018 });
    fx('glow', 'idcheck', IB.x0 - 0.01, 2.45, (IB.z0 + IB.z1) / 2, '-x', 1.0, 0.5, 0.9);
    k.det.box('wood2', 0x4a3424, 1.2, 0.04, 0.5, { x: 21.2, y: 1.21, z: 7.5 }); for (const x of [20.7, 21.7]) k.det.box('paint', 0x2a2a2a, 0.04, 1.19, 0.4, { x, y: 0.6, z: 7.5 }); k.solid(20.6, 0, 7.25, 21.8, 1.23, 7.74);   // the shelf the two screens stand on
    for (const sc of CCTV.screens.slice(6)) monitor(sc, 0.02, sc.pos[1] - sc.h / 2 - 0.02 - 1.23);
    k.fillShelf(level(IB.x0 + 0.14, IB.x0 + 0.32, IB.z0 + 0.1, IB.z1 - 0.1, 1.09, -HP, 0.4), { magazine: 1, mug: 1, soda: 1 }, 0.6);
    k.place('stool', 20.9, 0, 4.4, 0.3); k.place('radio', 23.2, 0, 4.0, -HP); k.lamp(21.6, 2.3, 5.6, 0xfff0d8, 0.8, 3.5);
    for (const [x, ry] of [[14.05, 1.2], [15.95, -1.2]]) k.det.box({ all: 'paint', pz: 'glass', nz: 'glass' }, 0x1a1a1e, 0.98, 2.45, 0.05, { x: x + (ry > 0 ? 0.2 : -0.2), y: 1.23, z: ZF - 0.5, ry });
    k.decal('grime', 15, 0, 7.5, 'floor', 2.6, 5, 0, 0.5);
    // the cloakroom: a hatch onto the lobby, rails of coats
    k.det.box('stone', 0x24242a, 0.5, 0.05, 4.4, { x: LX, y: 1.075, z: 6.6 });
    k.fillShelf(level(LX - 0.22, LX + 0.22, 4.8, 8.4, 1.1, HP, 0.4), { magazine: 1, mug: 1, boxS: 1 }, 0.5);
    fx('add', 'cloak', LX + 0.14, 2.65, 6.6, '+x', 1.0, 0.5, 1.0); k.lamp(LX + 0.6, 2.4, 6.6, 0xff70d0, 0.5, 3.5);
    const coat = [0x1a1a1c, 0x2a2a30, 0x3a2a20, 0x14141a, 0x4a3a2a, 0x5a1a1a, 0x1a2a3a, 0x6a6a6a, 0x2a3a2a, 0xa89880];
    for (const z of [4.4, 6.4, 8.6]) {
      k.det.rod('chrome', 0xc8c8c8, 0.015, 7.0, { x: 2.0, y: 1.85, z }); for (const x of [-1.5, 2.0, 5.5]) k.det.rod('chrome', 0xa8a8a8, 0.02, 1.85, { rz: HP, x, y: 0.925, z });
      k.shade(-1.5, 0.9, z - 0.22, 5.5, 1.8, z + 0.22);
      for (let x = -1.3; x < 5.4; x += 0.14 + k.r() * 0.08) { if (k.r() < 0.2) continue; const hh = 0.8 + k.r() * 0.4, ry = (k.r() - 0.5) * 0.4; k.det.box('fabric', k.pick(coat), 0.07, hh, 0.44, { x, y: 1.82 - hh / 2, z, ry }); }
    }
    for (const [x, z] of [[2.0, 3.4], [6.5, 6.6], [0.0, 9.4]]) k.lamp(x, GH - 0.3, z, 0xffd0a0, 1.3, 5);
    k.det.cyl('plain', 0xffe0b0, 0.06, 0.01, { x: 6.5, y: GH - 0.012, z: 6.6, glow: 3 });
    k.pile('boxM', -1.4, 3.3, 2, 0.1); k.place('bin', 1.5, 0, 9.5, 0.2); k.place('chair', 6.9, 0, 5.2, -1.4);

    // ================================================= THE ALLEY
    k.ceil = TOPH;
    k.place('dumpster', AL + 0.15, 0, -6.0, HP, { back: true }); k.place('dumpster', AL + 0.15, 0, -2.6, HP, { back: true }); k.place('dumpster', AL + 0.15, 0, -16.0, HP, { back: true });
    k.place('pallet', -19.4, 0, -12.5, HP + 0.1); k.place('pallet', -19.45, 0.144, -12.45, HP - 0.05);
    k.pile('crate', -15.0, -21.6, 2, 0.3); k.pile('trashbag', -18.4, -4.3, 2); k.pile('trashbag', -18.6, 0.6, 1);
    k.scatter(-19.6, -23.2, -14.4, 9.5, TRASH, 20, { pad: 0.25 });
    k.place('trashcan', -14.5, 0, 3.4, 0); k.place('trashcan', -14.5, 0, -9.8, 0.3); k.place('crate', -18.8, 0, 7.6, 0.4); k.place('crate', -18.9, 0.44, 7.55, 0.6);
    { const x = X0 - 0.3, y = 3.0, z = 0.8; k.det.box('paint', 0x2a2a2a, 0.2, 0.12, 0.25, { x, y: y + 0.08, z }); k.det.lathe('glass', 0xffe0a0, [[0, 0], [0.07, 0], [0.07, 0.12], [0, 0.14]], { seg: 10, x, y: y - 0.1, z, glow: 2.4 }); k.lamp(x - 0.2, y - 0.1, z, 0xffa850, 3.2, 12); k.halo(x - 0.05, y - 0.05, z, 0xffa850, 0.45); }
    for (const z of [-19.0, -10.0]) { const x = X0 - 0.2, y = 4.4; k.det.box('paint', 0x2a2a2a, 0.26, 0.18, 0.3, { x, y, z }); k.det.box('plain', 0xe8f0ff, 0.02, 0.12, 0.24, { x: x - 0.14, y: y - 0.02, z, glow: 2.4 }); k.lamp(x - 0.4, y - 0.2, z, 0x8aa8ff, 2.2, 12); }
    k.pipe([[X0 - 0.1, 8.0, -22.5], [X0 - 0.1, 0.25, -22.5], [X0 - 0.35, 0.05, -22.5]], 0.05, 'galv');
    for (const z of [-14.5, 6.5]) { k.det.box({ all: 'paint', px: 'grille', nx: 'grille' }, 0xb8b8b0, 0.5, 0.55, 0.8, { x: X0 - 0.28, y: 3.6, z }); k.decal('rustdrip', X0 - 0.26, 2.9, z, '-x', 0.4, 0.9); }
    fx('lit', 'g1', AL + 0.06, 1.7, -0.5, '+x', 3.4, 1.7, 0.9); fx('lit', 'g2', X0 - 0.26, 1.4, -6.5, '-x', 2.8, 1.4, 0.9); fx('lit', 'g3', AL + 0.06, 1.6, -17.0, '+x', 3.0, 1.5, 0.8);
    fx('lit', 'p0', X0 - 0.26, 1.6, 6.0, '-x', 0.6, 0.9, 1.0); fx('lit', 'p5', X0 - 0.26, 1.6, 6.8, '-x', 0.6, 0.9, 1.0);
    for (const [x, z, s] of [[-18, -3.5, 2.2], [-17.5, 4.5, 1.8], [-18.6, -10, 1.6], [-17, -20, 2.0]]) k.decal('water', x, 0, z, 'floor', s, s * 0.7, k.r() * 3, 0.9);
    k.decal('oil', -17.2, 0, -7.2, 'floor', 1.0, 0.8, 0.4); k.decal('grime', -17.9, 0, -6, 'floor', 3.6, 30, 0, 0.6); k.decal('oldblood', -18.2, 0, 9.0, 'floor', 0.9, 0.7, 0.8, 0.8);

    // ================================================= THE STREET OUT FRONT
    k.det.box('paint', 0x101012, 4.4, 0.16, 1.7, { x: 15.0, y: 3.05, z: ZF + 1.1 }); for (const x of [13.0, 17.0]) k.det.tube('steel', 0x6a6a6a, [[x, 3.1, ZF + 1.9], [x, 4.6, ZF + 0.27]], 0.012, { seg: 4, n: 1 });
    for (const x of [13.6, 15.0, 16.4]) { k.det.cyl('plain', 0xffe0b0, 0.06, 0.01, { x, y: 2.96, z: ZF + 1.15, seg: 10, glow: 3 }); k.lamp(x, 2.7, ZF + 1.25, 0xffc890, 0.9, 5); }
    k.shade(12.8, 2.97, ZF + 0.25, 17.2, 3.13, ZF + 1.95);
    k.det.box('paint', 0x050505, 5.9, 1.55, 0.08, { x: 15.0, y: 4.55, z: ZF + 0.33 }); fx('add', 'logo', 15.0, 4.55, ZF + 0.39, '+z', 5.6, 1.4, 1.1);
    k.lamp(15.0, 4.2, ZF + 1.4, 0xff30d0, 2.2, 8).lamp(8.0, 4.0, ZF + 1.2, 0x30d0ff, 0.9, 6);
    fx('glow', 'queue', 1.0, 1.9, ZF + 0.32, '+z', 0.9, 0.45, 0.85); k.lamp(1.0, 2.5, ZF + 0.75, 0xffffff, 0.3, 3);
    // the rope line: the queue stands between it and the wall, all the way back along the front
    const rope = [], RZ = 11.75; for (let x = 13.4; x > QUEUE[QUEUE.length - 1][0] - 1.2; x -= 1.6) rope.push(+x.toFixed(2));
    for (const x of rope) { k.det.cyl('chrome', 0xd0d0d0, 0.15, 0.03, { x, y: 0.15, z: RZ, seg: 12 }); k.det.cyl('chrome', 0xd0d0d0, 0.025, 0.95, { x, y: 0.15, z: RZ, seg: 8 }); k.det.sphere('chrome', 0xd8c070, 0.04, { x, y: 1.13, z: RZ, ws: 8, hs: 6 }); }
    for (let i = 0; i + 1 < rope.length; i++) { const a = rope[i], b = rope[i + 1], pts = []; for (let s = 0; s <= 6; s++) { const t = s / 6; pts.push([mix(a, b, t), 1.05 - Math.sin(t * PI) * 0.12, RZ]); } k.det.tube('fabric', 0x8a1020, pts, 0.017, { seg: 6, n: 12 }); k.solid(Math.min(a, b), 0.15, RZ - 0.05, Math.max(a, b), 1.07, RZ + 0.05, { shadow: false }); }
    k.det.box('paint', 0x111111, 0.5, 1.1, 0.4, { x: 13.4, y: 0.7, z: 11.25 }); k.det.box('stone', 0x24242a, 0.56, 0.03, 0.46, { x: 13.4, y: 1.265, z: 11.25, rx: -0.2 }); k.solid(13.15, 0.15, 11.05, 13.65, 1.28, 11.45);   // the podium
    for (const [x, c] of [[-3.5, 'p0'], [-2.8, 'p3'], [-2.1, 'p0'], [-1.4, 'p5'], [-0.7, 'p3'], [0.0, 'p7'], [4.2, 'p1'], [4.9, 'p4']]) fx('lit', c, x, 1.65, ZF + 0.265, '+z', 0.64, 0.96, 1.0, (k.r() - 0.5) * 0.06);
    fx('lit', 'g1', -9.0, 1.6, ZF + 0.265, '+z', 3.6, 1.8, 0.9); fx('lit', 'stickers', 7.0, 1.3, ZF + 0.265, '+z', 0.9, 0.9, 1.0, 0.05); fx('lit', 'g3', 20.5, 1.7, ZF + 0.265, '+z', 3.2, 1.6, 0.8);
    k.decal('grime', 2, 0.15, 11.2, 'floor', 40, 1.8, 0, 0.6); k.decal('water', 9.0, 0.15, 12.0, 'floor', 1.4, 0.8, 0.2, 0.7);
    for (const [x, z] of [[-6, 11.5], [4, 11.2], [12, 11.4]]) k.lamp(x, 1.6, z, 0xffb070, 0.4, 4);
    const line = (x0, z0, x1, z1, col) => k.rect('concrete', [Math.min(x0, x1), 0.008, Math.min(z0, z1)], [Math.abs(x1 - x0), 0, 0], [0, 0, Math.abs(z1 - z0)], [0, 1, 0], (x, y, z) => [x, -z], { step: 3, tint: col });
    for (let x = -24; x < 24; x += 4) line(x, 16.65, x + 2, 16.75, [1.1, 1.1, 1.04]);
    for (const x of [-12.5, 0, 12.5]) k.place('streetlamp', x, 0.15, 12.15, -HP);
    { const B0 = k.bucket('props'), n0 = B0.n; k.place('sedan', -6.5, 0, 14.0, HP); k.place('sedan', 6.0, 0, 19.4, -HP); const col = hexLin(0x2a2a30), col2 = hexLin(0x4a1a1a); let half = (B0.n - n0) / 2; for (let i = n0; i < B0.n; i++) { const c = [B0.C[i * 3], B0.C[i * 3 + 1], B0.C[i * 3 + 2]], s = SEDAN(c), cc = i - n0 < half ? col : col2; if (s) for (let e = 0; e < 3; e++) B0.C[i * 3 + e] = cc[e] * s; } }
    const jersey = (x, z, rot) => { k.det.ext('concrete', 0xb8b4aa, [[-0.3, 0], [0.3, 0], [0.3, 0.08], [0.12, 0.3], [0.08, 0.82], [-0.08, 0.82], [-0.12, 0.3], [-0.3, 0.08]], 3.0, { ry: rot, x, z, bevel: 0 }); const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot)); k.solid(x - 0.3 * c - 1.5 * s, 0, z - 0.3 * s - 1.5 * c, x + 0.3 * c + 1.5 * s, 0.82, z + 0.3 * s + 1.5 * c); };
    for (const x of [-23.4, 23.4]) { jersey(x, 14.0, 0); jersey(x, 17.0, 0); jersey(x, 19.8, 0); }
    for (const [x, z] of [[-22.6, 13.0], [22.7, 13.0], [-22.2, 18.6], [22.9, 18.5]]) k.place('cone', x, 0, z, R(0, TAU));
    k.place('barrier', 21.8, 0, 15.6, HP + 0.2); k.place('trashcan', -5.0, 0.15, 11.9, 0.2);
    k.scatter(-24, 10.4, 24, 12.2, { trashbag: 1, bottle: 3, soda: 3, magazine: 1 }, 9, { y: 0.15, pad: 0.3 });
    k.scatter(-22, 12.8, 22, 20.5, { bottle: 2, soda: 2 }, 4, { pad: 0.4 });
    // across the street: a dark building, lit windows, shuttered shops
    for (let x = -24; x < 25; x += 2.6) for (let fl = 0; fl < 3; fl++) { if (k.r() < 0.1) continue; const lit = k.r() < 0.3, v = lit ? Math.floor(k.r() * 4) : 4 + Math.floor(k.r() * 4); fx('glow', 'w' + v, x, 4.6 + fl * 3.2, 23.24, '-z', 1.05, 1.6, lit ? R(0.6, 1.0) : R(0.4, 0.7)); }
    fx('lit', 'shutter', -9.0, 1.75, 23.23, '-z', 5.6, 2.8, 1.0); fx('lit', 'shutter', 9.0, 1.75, 23.23, '-z', 4.4, 2.6, 0.8);
    k.lamp(0, 3.6, 22.0, 0xffb060, 1.0, 8).lamp(-14, 3.6, 22.0, 0xffb060, 0.8, 8);
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * PI, r = 70, x = Math.cos(a) * r, z = 12 + Math.sin(a) * r * 0.6 + 30; FX.add.push({ cell: 'sky', x, y: 24, z, face: '-z', w: 44, h: 44, tint: [0.4, 0.35, 0.45], rot: 0 }); }

    k.ceil = TOPH;
    k.finish();
    const sg = buildSigns(k, FX);
    const SPEC = {
      ledWall: LW,
      strips: [
        { a: [SX(2.7), 0.06, BZ + 0.013], b: [SX(8.3), 0.06, BZ + 0.013], face: '+z', n: 16, len: 5.6, w: 0.06 },
        { a: [SX(2.7), 0.95, BZ + 0.013], b: [SX(8.3), 0.95, BZ + 0.013], face: '+z', n: 16, len: 5.6, w: 0.05 },
        { a: [CX - 0.425, 0.07, C0 + 0.1], b: [CX - 0.425, 0.07, C1 - 0.1], face: '-x', n: 24, len: CL - 0.2, w: 0.05 },
        { a: [CX - 0.58, 1.025, C0 + 0.1], b: [CX - 0.58, 1.025, C1 - 0.1], face: '-x', n: 24, len: CL - 0.2, w: 0.025 },
        // the balcony fronts, chasing round the atrium
        { a: [ATR.x0 + 0.03, SB + 0.06, Z0 + 0.3], b: [ATR.x0 + 0.03, SB + 0.06, ATR.z1], face: '+x', n: 28, len: ATR.z1 - Z0 - 0.3, w: 0.05 },
        { a: [ATR.x0, SB + 0.06, ATR.z1 - 0.03], b: [ATR.x1, SB + 0.06, ATR.z1 - 0.03], face: '-z', n: 30, len: ATR.x1 - ATR.x0, w: 0.05 },
        { a: [ATR.x1 - 0.03, SB + 0.06, Z0 + 0.3], b: [ATR.x1 - 0.03, SB + 0.06, ATR.z1], face: '-x', n: 28, len: ATR.z1 - Z0 - 0.3, w: 0.05 },
      ],
      heads: HEADS, lasers: LASERS, strobes: STROBES,
      washes: [
        { c: [2.6, 6.2, Z0 + 0.03], f: '+z', w: 5.5, h: 5.6, k: 1 }, { c: [17.4, 6.2, Z0 + 0.03], f: '+z', w: 5.5, h: 5.6, k: 1 },
        { c: [HW + 0.14, 7.0, -13], f: '+x', w: 18, h: 4.6, k: 0.8 }, { c: [FCX, 7.0, HS - 0.14], f: '-z', w: 20, h: 4.6, k: 0.9 },
        { c: [X1 - 0.03, 7.0, -13], f: '-x', w: 18, h: 4.6, k: 0.7 }, { c: [FCX, TOPH - 0.03, FCZ], f: 'down', w: 20, h: 16, k: 0.6 },
        { c: [ATR.x0 + 0.03, SB - 1.0, -15.3], f: '+x', w: 16.5, h: 1.5, k: 0.5 }, { c: [FCX, SB - 1.0, ATR.z1 - 0.03], f: '-z', w: 18, h: 1.5, k: 0.5 },
      ],
    };
    const n = buildShow(k, SPEC);   // (2 meshes)
    if (k.stats) { k.stats.calls += sg.calls + n; k.stats.worldTris += sg.tris; }
    showFrame(0, 0.016, null);
  },
};
