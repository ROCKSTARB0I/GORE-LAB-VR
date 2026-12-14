// Graymoor State Correctional Facility, after lights-out. A real prison, not a box:
// C-Block (two tiers of barred cells round a day room, the upper walkway and its steel stair,
// some doors racked open), the control bubble with live CCTV of the block, the chow hall with
// its serving line and the kitchen behind it, the shower block, visitation (phones through the
// glass), the segregation unit (solid doors, the hole), the main corridor with its crash gate and
// sally port, and the fenced rec yard under sodium floods: razor wire, a hoop, the iron pile.
// 30 x 30 m, the block 7.6 m to the roof. Built with the map kit; every sign, screen and poster
// is painted here in code (og_a.js), nothing is downloaded.
import * as THREE from '../../vendor/three.module.js';
import { Block } from './prison_block.js?v=63';
import { Atlas, FX, glass, casing, txt, stripes, grime, safetySign, triangleSign, hexLin, HEAVY, COND, MONO, SANS, PI, TAU, HP } from './og_a.js?v=63';

// ------------------------------------------------------------------ the plan (metres; north is -z)
const UP = 3.2, SB = 3.0, CT = 6.2, RF = 7.6, LC = 3.2;   // upper tier floor, slab bottom, upper cells' ceiling, block roof, low rooms' ceiling
const NC = 5, CW = 2.94, CZB = -15, CZF = -11.4, WK = -10.1;   // cells to a tier, cell width, cells' back and front, the walkway's edge
const BS = -2.0, CSW = 0.8, BE = 1.2;                     // block | corridor, corridor | south rooms, block | yard
const BTH = { x0: -10.6, x1: -6.2, z0: -4.6, z1: BS };    // the control bubble
const ST = { x0: -0.1, x1: 1.1, zb: -5.4, zt: WK, n: 16 }; // the tier stair (rises towards -z)
const HE = -4.0, KZ = 12.0, SN = 9.0, SS = 11.2, PX0 = 3.4, PX1 = 4.8, VZ = 4.9;   // hall's east wall, kitchen wall, SHU corridor, the passage, the visiting glass
const FZ = -14.0, FXL = 14.0;                             // the yard's inner fence lines

// wall paint (tints on the block texture)
const T = {
  blockLo: [0.5, 0.62, 0.57], blockHi: [0.95, 0.93, 0.84], cellLo: [0.66, 0.7, 0.66], cell: [0.9, 0.86, 0.76],
  corLo: [0.4, 0.48, 0.6], corHi: [0.93, 0.92, 0.88], boothLo: [0.42, 0.48, 0.56], boothHi: [0.82, 0.86, 0.9],
  messLo: [0.78, 0.56, 0.4], messHi: [0.96, 0.92, 0.82], kitLo: [0.86, 0.86, 0.82], kitHi: [0.95, 0.95, 0.92],
  tileLo: [0.52, 0.72, 0.66], tileHi: [0.9, 0.94, 0.92], visLo: [0.46, 0.54, 0.72], visHi: [0.94, 0.93, 0.88],
  shuLo: [0.38, 0.42, 0.4], shuHi: [0.7, 0.7, 0.66], yard: [0.74, 0.74, 0.72],
};
const band2 = (lo, hi, h, s = 1.2, m = 'paintedBlock') => [[0, s, m, lo], [s, h, m, hi]];
const one = (m, t, h) => [[0, h, m, t]];

// ------------------------------------------------------------------ the sign atlas (2048 x 1024)
const A = new Atlas(2048, 1024, 31);
const NAVY = '#13243e', RED = '#b8231c';
// the state seal: a star in a ring
function seal(g, x, y, r, col = '#c8a040') {
  g.save(); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = r * 0.08; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.lineWidth = r * 0.03; g.beginPath(); g.arc(x, y, r * 0.82, 0, TAU); g.stroke();
  g.beginPath(); for (let i = 0; i < 10; i++) { const a = -HP + i * PI / 5, q = i % 2 ? r * 0.28 : r * 0.66; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); g.restore();
}
A.cell('logo', 0, 0, 1024, 192, (g, w, h, r) => {
  g.fillStyle = NAVY; g.fillRect(0, 0, w, h); g.fillStyle = '#c8a040'; g.fillRect(0, h - 14, w, 6);
  seal(g, 96, h / 2 - 4, 64);
  txt(g, 'GRAYMOOR STATE', 190, h * 0.33, 70, '#f2efe6', { font: HEAVY, align: 'left', maxW: w - 220 });
  txt(g, 'CORRECTIONAL FACILITY  ·  DEPT. OF CORRECTIONS', 194, h * 0.7, 32, '#c8a040', { align: 'left', maxW: w - 230 });
  grime(g, w, h, r, 0.8);
});
A.cell('unit', 1024, 0, 512, 192, (g, w, h, r) => {
  g.fillStyle = '#efece2'; g.fillRect(0, 0, w, h); g.fillStyle = NAVY; g.fillRect(0, 0, w, 56);
  txt(g, 'HOUSING UNIT', w / 2, 30, 34, '#f2efe6', { font: HEAVY });
  txt(g, 'C', 70, 124, 110, NAVY, { font: HEAVY }); g.fillStyle = NAVY; g.fillRect(132, 76, 4, 96);
  txt(g, 'GENERAL POPULATION', 320, 104, 30, '#222', { font: HEAVY, maxW: 340 }); txt(g, 'TIERS 1 & 2  ·  CELLS 101–205', 320, 146, 24, '#444', { font: COND, maxW: 340 });
  grime(g, w, h, r, 0.9);
});
A.cell('count', 1536, 0, 512, 192, (g, w, h, r) => {
  g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, w, h); g.fillStyle = RED; g.fillRect(0, 0, w, 50);
  txt(g, 'STANDING COUNT', w / 2, 27, 34, '#fff', { font: HEAVY });
  ['0600', '1130', '1630', '2100'].forEach((s, i) => { const x = 70 + i * 124; g.fillStyle = '#151515'; g.fillRect(x - 52, 64, 104, 56); txt(g, s, x, 93, 40, '#ffb020', { font: MONO }); });
  txt(g, 'STAND AT YOUR DOOR · LIGHTS ON · NO TALKING', w / 2, 154, 26, '#222', { font: HEAVY, maxW: w - 30 }); grime(g, w, h, r, 1);
});
// door signs (256 x 64)
const doorSign = (name, x, y, s, col) => A.cell(name, x, y, 256, 64, (g, w, h, r) => { g.fillStyle = '#e8e6de'; g.fillRect(0, 0, w, h); g.fillStyle = col; g.fillRect(0, 0, 12, h); txt(g, s, w / 2 + 6, h / 2 + 1, 30, '#15181c', { font: HEAVY, maxW: w - 34 }); g.strokeStyle = '#8a8a82'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2); grime(g, w, h, r, 0.5); });
doorSign('sControl', 0, 192, 'CONTROL', '#c8231c'); doorSign('sMess', 256, 192, 'DINING HALL', '#d87a18'); doorSign('sShowers', 512, 192, 'SHOWERS', '#1a8a7a'); doorSign('sVisit', 768, 192, 'VISITATION', '#2a5ab0');
doorSign('sShu', 1024, 192, 'SEGREGATION', '#5a5a5a'); doorSign('sYard', 1280, 192, 'REC YARD', '#2a8a3a'); doorSign('sSally', 1536, 192, 'SALLY PORT', '#c8231c'); doorSign('sStaff', 1792, 192, 'STAFF ONLY', '#c8231c');
doorSign('sKitchen', 0, 256, 'KITCHEN', '#d87a18'); doorSign('sBlock', 256, 256, 'C-BLOCK', '#13243e'); doorSign('sTier', 512, 256, 'TIER 2  ↑', '#13243e'); doorSign('sJan', 768, 256, 'JANITOR', '#5a5a5a');
// cell numbers: C-101..105, C-201..205, then SHU 1..4 (one strip of 14)
A.cell('nums', 1024, 256, 1024, 64, (g, w, h) => {
  const L = [...[1, 2, 3, 4, 5].map(i => 'C-10' + i), ...[1, 2, 3, 4, 5].map(i => 'C-20' + i), ...[1, 2, 3, 4].map(i => 'S-' + i)], cw = w / 14;
  L.forEach((s, i) => { const x = i * cw; g.fillStyle = i < 10 ? '#f0ece0' : '#d8d4c8'; g.fillRect(x + 1, 1, cw - 2, h - 2); g.strokeStyle = '#151515'; g.lineWidth = 2; g.strokeRect(x + 3, 3, cw - 6, h - 6); txt(g, s, x + cw / 2, h / 2 + 1, 26, '#151515', { font: HEAVY, maxW: cw - 8 }); });
});
A.cell('rules', 0, 320, 384, 256, (g, w, h, r) => {
  g.fillStyle = '#f2f0e8'; g.fillRect(0, 0, w, h); g.fillStyle = NAVY; g.fillRect(0, 0, w, 44); txt(g, 'UNIT RULES', w / 2, 24, 30, '#fff', { font: HEAVY });
  ['1. OBEY ALL STAFF ORDERS', '2. NO LOITERING ON TIERS', '3. NO PASSING ITEMS CELL TO CELL', '4. BEDS MADE BY 0700', '5. NO CONTRABAND · NO TATTOOING', '6. NO HANGING ITEMS ON BARS', '7. VIOLATIONS = WRITE-UP / SHU'].forEach((s, i) => txt(g, s, 18, 66 + i * 26, 19, '#1a1a1a', { align: 'left', font: COND, maxW: w - 30 }));
  grime(g, w, h, r, 1.2);
});
A.cell('menu', 384, 320, 384, 256, (g, w, h, r) => {
  g.fillStyle = '#1c2420'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a6a3a'; g.lineWidth = 12; g.strokeRect(0, 0, w, h);
  txt(g, "THIS WEEK'S MENU", w / 2, 34, 30, '#f2f0e0', { font: COND, weight: 'bold' });
  [['MON', 'CHILI MAC · CORN'], ['TUE', 'TURKEY LOAF · PEAS'], ['WED', 'BEANS & FRANKS'], ['THU', 'SOY PATTY · RICE'], ['FRI', 'FISH SQUARE · SLAW'], ['SAT', 'BOLOGNA · BREAD'], ['SUN', 'CHICKEN (1 PC)']].forEach(([d, s], i) => { txt(g, d, 30, 72 + i * 25, 20, '#f2c84a', { align: 'left', font: COND }); txt(g, s, 92, 72 + i * 25, 20, '#e8e8e0', { align: 'left', font: COND, weight: 'normal', maxW: w - 110 }); });
  for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.04})`; g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 40, 6 + r() * 10, r() * 3, 0, TAU); g.fill(); }
});
A.cell('notice', 768, 320, 256, 256, (g, w, h, r) => {   // the corridor's cork board
  g.fillStyle = '#b8895a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '90,60,30' : '220,180,130'},.35)`; g.fillRect(r() * w, r() * h, 2, 2); }
  const memo = (x, y, ww, hh, a, col, lines) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.fillRect(-ww / 2, -hh / 2, ww, hh); g.fillStyle = '#c8202a'; g.beginPath(); g.arc(0, -hh / 2 + 7, 5, 0, TAU); g.fill(); lines.forEach((s, i) => txt(g, s, 0, -hh / 2 + 24 + i * 16, 12, '#222', { maxW: ww - 10, weight: 'normal' })); g.restore(); };
  memo(70, 70, 112, 100, -0.05, '#fafafa', ['COMMISSARY', 'ORDERS DUE', 'THURSDAY', 'NO LATE SLIPS']); memo(188, 78, 100, 110, 0.07, '#f2e24a', ['GED CLASS', 'MON/WED', '1300', 'SIGN UP']);
  memo(80, 190, 122, 100, 0.04, '#dfefff', ['LAUNDRY', 'EXCHANGE', 'TUES & FRI', 'ONE FOR ONE']); memo(190, 196, 92, 92, -0.08, '#fafafa', ['CHAPEL', 'SUN 0900']);
  g.strokeStyle = '#6a4a2a'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
});
A.cell('recorded', 1024, 320, 256, 128, (g, w, h) => safetySign(g, w, h, 'NOTICE', '#2a5ab0', ['ALL CALLS ARE', 'RECORDED & MONITORED']));
A.cell('contact', 1024, 448, 256, 128, (g, w, h) => safetySign(g, w, h, 'VISITORS', RED, ['NO PHYSICAL CONTACT', 'REMAIN SEATED']));
A.cell('phone', 1280, 320, 256, 128, (g, w, h) => safetySign(g, w, h, 'PHONES', NAVY, ['15 MINUTE LIMIT', 'CALLS ARE RECORDED']));
A.cell('oob', 1280, 448, 512, 128, (g, w, h) => { g.clearRect(0, 0, w, h); txt(g, 'OUT OF BOUNDS', w / 2, h / 2 + 4, 84, 'rgba(232,232,226,.9)', { font: HEAVY, maxW: w - 20 }); });
A.cell('clock', 1792, 320, 256, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h); const c = w / 2; g.fillStyle = '#1a1c20'; g.beginPath(); g.arc(c, c, 124, 0, TAU); g.fill(); g.fillStyle = '#f6f4ee'; g.beginPath(); g.arc(c, c, 110, 0, TAU); g.fill();
  g.fillStyle = '#222'; for (let i = 0; i < 60; i++) { const a = i / 60 * TAU, L = i % 5 ? 6 : 16; g.save(); g.translate(c, c); g.rotate(a); g.fillRect(-1.5, -102, 3, L); g.restore(); }
  for (const [a, L, wd, col] of [[-0.35, 58, 7, '#222'], [2.3, 86, 5, '#222'], [4.1, 94, 2, '#c8202a']]) { g.save(); g.translate(c, c); g.rotate(a); g.fillStyle = col; g.fillRect(-wd / 2, -L, wd, L + 14); g.restore(); }
  // the cage over it
  g.strokeStyle = 'rgba(40,40,40,.55)'; g.lineWidth = 3; for (let i = -100; i <= 100; i += 25) { g.beginPath(); g.moveTo(c + i, c - 110); g.lineTo(c + i, c + 110); g.stroke(); g.beginPath(); g.moveTo(c - 110, c + i); g.lineTo(c + 110, c + i); g.stroke(); }
});
// a mural the inmates painted in the chow hall: mountains, a lake, a sunrise, an eagle
A.cell('mural', 0, 576, 512, 256, (g, w, h, r) => {
  const q = g.createLinearGradient(0, 0, 0, h * 0.6); q.addColorStop(0, '#2a4a8a'); q.addColorStop(0.6, '#e88a4a'); q.addColorStop(1, '#f6d27a'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff2b0'; g.beginPath(); g.arc(w * 0.62, h * 0.55, 34, 0, TAU); g.fill();
  const ridge = (y0, amp, col, seed) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 - amp * Math.abs(Math.sin(x * 0.013 + seed) + 0.5 * Math.sin(x * 0.041 + seed * 2))); g.lineTo(w, h); g.fill(); };
  ridge(h * 0.6, 60, '#5a4a6a', 1); ridge(h * 0.66, 40, '#3a3a52', 3);
  g.fillStyle = '#4a7aa8'; g.fillRect(0, h * 0.68, w, h * 0.32); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,230,160,${0.2 + r() * 0.3})`; g.fillRect(w * 0.62 - 40 + r() * 80, h * 0.7 + r() * 60, 10 + r() * 30, 2); }
  g.fillStyle = '#2a4a2a'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.74); for (let x = 0; x < w * 0.35; x += 14) { g.lineTo(x + 7, h * 0.6 - r() * 30); g.lineTo(x + 14, h * 0.76); } g.lineTo(w * 0.35, h); g.fill();
  g.fillStyle = '#2a2420'; g.save(); g.translate(w * 0.3, h * 0.26); g.beginPath(); g.moveTo(-70, 10); g.quadraticCurveTo(-30, -24, 0, 0); g.quadraticCurveTo(30, -24, 70, 10); g.quadraticCurveTo(30, -8, 0, 8); g.quadraticCurveTo(-30, -8, -70, 10); g.fill(); g.restore();
  txt(g, 'HOPE IS A GOOD THING', w * 0.7, h * 0.12, 22, 'rgba(255,250,230,.85)', { font: COND });
  g.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 300; i++) g.fillRect(r() * w, r() * h, 2, 2);
  g.strokeStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < 20; i++) { g.beginPath(); g.moveTo(r() * w, r() * h); g.lineTo(r() * w, r() * h); g.stroke(); }
});
// the basketball court's lines (the hoop end at the top)
A.cell('court', 512, 576, 512, 256, (g, w, h, r) => {
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(60,110,70,.35)'; g.fillRect(4, 4, w - 8, h - 8);
  g.fillStyle = 'rgba(150,50,40,.45)'; g.fillRect(w / 2 - 50, 4, 100, 120);
  g.strokeStyle = 'rgba(236,236,228,.85)'; g.lineWidth = 5; g.strokeRect(4, 4, w - 8, h - 8);
  g.strokeRect(w / 2 - 50, 4, 100, 120); g.beginPath(); g.arc(w / 2, 124, 40, 0, PI); g.stroke();
  g.beginPath(); g.moveTo(w / 2 - 190, 4); g.lineTo(w / 2 - 190, 50); g.arc(w / 2, 30, 190, PI - 0.14, 0.14, true); g.lineTo(w / 2 + 190, 4); g.stroke();
  g.beginPath(); g.arc(w / 2, h - 4, 46, PI, 0); g.stroke();
  // worn away where the players stand
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${0.2 + r() * 0.6})`; g.beginPath(); g.ellipse(r() * w, r() * h, 2 + r() * 14, 1 + r() * 6, r() * 3, 0, TAU); g.fill(); } g.globalCompositeOperation = 'source-over';
});
// screens
const scr = (name, x, y, fn) => A.cell(name, x, y, 256, 160, (g, w, h, r) => { g.fillStyle = '#05080c'; g.fillRect(0, 0, w, h); fn(g, w, h, r); for (let yy = 0; yy < h; yy += 3) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, yy, w, 1); } g.strokeStyle = '#1a1e22'; g.lineWidth = 6; g.strokeRect(0, 0, w, h); });
scr('doors', 1024, 576, (g, w, h) => {
  txt(g, 'C-BLOCK  DOOR CONTROL', 12, 13, 13, '#8ad8ff', { align: 'left', font: MONO });
  const open = [1, 0, 0, 1, 0, 0, 1, 0, 0, 1];
  for (let i = 0; i < 10; i++) { const x = 14 + (i % 5) * 37, y = 40 + Math.floor(i / 5) * 52; g.fillStyle = open[i] ? '#ff3a2a' : '#2aff6a'; g.fillRect(x, y, 30, 26); txt(g, String(i < 5 ? 101 + i : 196 + i), x + 15, y + 38, 11, '#c8d8e0', { font: MONO }); }
  txt(g, 'TIER 1', w - 8, 53, 11, '#8a9aa8', { align: 'right', font: MONO }); txt(g, 'TIER 2', w - 8, 105, 11, '#8a9aa8', { align: 'right', font: MONO });
  txt(g, 'GROUP RELEASE: OFF   LOCKDOWN: ARMED', 12, 148, 11, '#ffb03a', { align: 'left', font: MONO, weight: 'normal' });
});
scr('roster', 1280, 576, (g, w, h, r) => {
  txt(g, 'INMATE ROSTER  UNIT C', 10, 13, 13, '#7affc0', { align: 'left', font: MONO });
  const nm = ['ALVAREZ R', 'BROOKS T', 'CHEN D', 'DUBOIS M', 'EKWUEME J', 'FARRELL P', 'GRANT L', 'HOLLIS K', 'IVANOV S'];
  nm.forEach((s, i) => { txt(g, (i < 5 ? 101 + i : 196 + i) + '  ' + s, 10, 34 + i * 14, 12, '#c8f0d8', { align: 'left', font: MONO, weight: 'normal' }); txt(g, i === 4 ? 'SHU' : i === 7 ? 'MED' : 'IN', w - 10, 34 + i * 14, 12, i === 4 ? '#ff6a4a' : '#7affc0', { align: 'right', font: MONO }); });
});
scr('quad', 1536, 576, (g, w, h, r) => {   // a four-way split of the cameras, snow on one
  for (let i = 0; i < 4; i++) { const x = (i % 2) * w / 2, y = Math.floor(i / 2) * h / 2; const q = g.createLinearGradient(x, y, x, y + h / 2); q.addColorStop(0, '#2a3238'); q.addColorStop(1, '#14181c'); g.fillStyle = q; g.fillRect(x + 2, y + 2, w / 2 - 4, h / 2 - 4); txt(g, 'CAM 0' + (i + 4), x + 8, y + 12, 10, '#e8f0e8', { align: 'left', font: MONO });
    if (i === 3) for (let k = 0; k < 900; k++) { const v = r() * 200 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 2 + r() * (w / 2 - 4), y + 2 + r() * (h / 2 - 4), 2, 1); }
    else { g.fillStyle = 'rgba(120,130,130,.5)'; g.fillRect(x + 10, y + h / 2 - 24, w / 2 - 20, 3); g.fillRect(x + 30 + i * 20, y + 26, 4, h / 2 - 50); } }
});
scr('shumon', 1792, 576, (g, w, h, r) => {
  txt(g, 'SHU  CELL CHECKS', 10, 13, 13, '#ffd04a', { align: 'left', font: MONO });
  for (let i = 0; i < 4; i++) { txt(g, 'S-' + (i + 1), 14, 42 + i * 26, 13, '#e8e8d8', { align: 'left', font: MONO }); txt(g, ['OCC', 'OPEN', 'WATCH', 'OPEN'][i], 70, 42 + i * 26, 13, i === 2 ? '#ff5a3a' : '#9ad8a8', { align: 'left', font: MONO }); txt(g, '15 MIN', w - 12, 42 + i * 26, 12, '#8a9aa8', { align: 'right', font: MONO, weight: 'normal' }); }
});
A.cell('warn', 1024, 736, 512, 96, (g, w, h) => { g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, w, h); g.fillStyle = RED; g.fillRect(0, 0, 130, h); txt(g, 'WARNING', 65, h / 2, 30, '#fff', { font: HEAVY, maxW: 120 }); txt(g, 'DO NOT CROSS THE RED LINE', 322, 32, 28, '#111', { font: HEAVY, maxW: 370 }); txt(g, 'NO WARNING SHOTS IN THIS AREA', 322, 68, 22, RED, { font: HEAVY, maxW: 370 }); g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3); });
A.cell('razor', 1536, 736, 256, 96, (g, w, h) => { stripes(g, 0, 0, w, 18, '#f2c21a', '#151515', 12); stripes(g, 0, h - 18, w, 18, '#f2c21a', '#151515', 12); g.fillStyle = '#f2c21a'; g.fillRect(0, 18, w, h - 36); txt(g, 'DANGER  RAZOR WIRE', w / 2, h / 2, 26, '#111', { font: HEAVY, maxW: w - 16 }); });
A.cell('exit', 1792, 736, 256, 96, (g, w, h) => { g.fillStyle = '#0a8a3a'; g.fillRect(0, 0, w, h); txt(g, 'EXIT', w / 2, h / 2 + 2, 60, '#fff', { font: HEAVY }); });
A.cell('photos', 0, 832, 256, 128, (g, w, h, r) => {   // snapshots taped up in a cell
  g.clearRect(0, 0, w, h);
  for (let i = 0; i < 5; i++) {
    g.save(); g.translate(28 + i * 48 + r() * 6, 60 + (r() - 0.5) * 30); g.rotate((r() - 0.5) * 0.4);
    g.fillStyle = '#f4f2ea'; g.fillRect(-24, -30, 48, 58);
    const q = g.createLinearGradient(0, -26, 0, 14); q.addColorStop(0, ['#7ab0e0', '#e8b070', '#5a8a5a', '#c87a8a', '#8aa0c0'][i]); q.addColorStop(1, ['#3a5a3a', '#7a4a30', '#2a3a2a', '#5a3a4a', '#4a4a5a'][i]); g.fillStyle = q; g.fillRect(-20, -26, 40, 40);
    g.fillStyle = 'rgba(30,24,20,.75)'; g.beginPath(); g.arc(-4 + i * 2, -8, 6, 0, TAU); g.fill(); g.fillRect(-9 + i * 2, -2, 10, 16); if (i % 2) { g.beginPath(); g.arc(8, -4, 4.5, 0, TAU); g.fill(); g.fillRect(4, 0, 8, 12); }
    g.fillStyle = 'rgba(230,230,210,.7)'; g.fillRect(-8, -34, 16, 8); g.restore();
  }
});
A.cell('poster1', 256, 832, 128, 192, (g, w, h, r) => {   // a muscle car under a sunset
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#1a1040'); q.addColorStop(0.55, '#e0503a'); q.addColorStop(1, '#2a1a20'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffd070'; g.beginPath(); g.arc(w / 2, h * 0.5, 30, PI, 0); g.fill();
  g.fillStyle = '#0a0a0e'; g.beginPath(); g.moveTo(10, 140); g.lineTo(26, 124); g.lineTo(60, 118); g.lineTo(84, 124); g.lineTo(118, 130); g.lineTo(118, 146); g.lineTo(10, 146); g.fill(); for (const x of [32, 96]) { g.beginPath(); g.arc(x, 146, 9, 0, TAU); g.fill(); }
  txt(g, 'NIGHT RIDER', w / 2, 172, 18, '#ffd070', { font: HEAVY, maxW: w - 10 }); grime(g, w, h, r, 0.6);
});
A.cell('poster2', 384, 832, 128, 192, (g, w, h, r) => {   // a beach that isn't here
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#5ab0e8'); q.addColorStop(0.55, '#bfe6f0'); q.addColorStop(0.56, '#2a8ab0'); q.addColorStop(0.72, '#e8d8a0'); q.addColorStop(1, '#d8c088'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#4a3a20'; g.lineWidth = 5; g.beginPath(); g.moveTo(96, 170); g.quadraticCurveTo(84, 100, 70, 54); g.stroke();
  g.fillStyle = '#2a6a2a'; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.beginPath(); g.ellipse(70 + Math.cos(a) * 18, 54 + Math.sin(a) * 8, 22, 5, a, 0, TAU); g.fill(); }
  txt(g, 'SOMEDAY', w / 2, 22, 22, '#fff', { font: HEAVY, stroke: 'rgba(0,0,0,.4)' }); grime(g, w, h, r, 0.8);
});
A.cell('calendar', 512, 832, 128, 128, (g, w, h, r) => {   // days crossed off
  g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, w, h); g.fillStyle = RED; g.fillRect(0, 0, w, 24); txt(g, 'OCTOBER', w / 2, 13, 15, '#fff', { font: HEAVY });
  for (let i = 0; i < 35; i++) { const x = 6 + (i % 7) * 17, y = 30 + Math.floor(i / 7) * 19; g.strokeStyle = '#aaa'; g.lineWidth = 1; g.strokeRect(x, y, 16, 18); if (i < 23) { g.strokeStyle = '#1a1a1a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 2, y + 2); g.lineTo(x + 14, y + 16); g.moveTo(x + 14, y + 2); g.lineTo(x + 2, y + 16); g.stroke(); } }
});
A.cell('bigc', 640, 832, 192, 192, (g, w, h, r) => { g.clearRect(0, 0, w, h); txt(g, 'C', w / 2, h / 2 + 8, 200, 'rgba(20,36,62,.92)', { font: HEAVY }); });
A.cell('vend', 832, 832, 128, 192, (g, w, h, r) => {
  g.fillStyle = '#c8202a'; g.fillRect(0, 0, w, h); g.fillStyle = '#101418'; g.fillRect(8, 8, 82, 150);
  for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) { g.fillStyle = ['#e8c040', '#3a8ae8', '#e84a3a', '#5ad06a', '#f0f0e8', '#a05ad0'][(i + j * 2) % 6]; g.fillRect(12 + i * 20, 14 + j * 24, 14, 16); g.fillStyle = '#8a8a8a'; g.fillRect(12 + i * 20, 32 + j * 24, 14, 2); }
  g.fillStyle = '#d8d8d0'; g.fillRect(96, 30, 24, 40); g.fillStyle = '#222'; for (let i = 0; i < 9; i++) g.fillRect(99 + (i % 3) * 7, 34 + Math.floor(i / 3) * 10, 5, 7); g.fillStyle = '#0a0a0a'; g.fillRect(16, 164, 66, 20);
  txt(g, 'SNACKS', 108, 110, 12, '#fff', { font: HEAVY, maxW: 30 });
});
A.cell('board', 960, 832, 128, 96, (g, w, h) => { g.fillStyle = '#eeeee8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e04a1a'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8); g.strokeRect(w / 2 - 24, h - 46, 48, 38); });
A.cell('keys', 1088, 832, 192, 128, (g, w, h, r) => {
  g.fillStyle = '#d8d4c8'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2a2a'; g.fillRect(0, 0, w, 20); txt(g, 'KEY CONTROL', w / 2, 11, 13, '#fff', { font: HEAVY });
  for (let i = 0; i < 18; i++) { const x = 16 + (i % 6) * 30, y = 34 + Math.floor(i / 6) * 32; g.fillStyle = '#555'; g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill(); if (r() < 0.8) { g.strokeStyle = '#b89a40'; g.lineWidth = 2; g.beginPath(); g.arc(x, y + 9, 6, 0, TAU); g.stroke(); g.fillStyle = '#c8b060'; g.fillRect(x - 2, y + 14, 4, 10); g.fillStyle = ['#c8202a', '#2a5ab0', '#2a8a3a', '#e8c020'][i % 4]; g.fillRect(x + 4, y + 4, 9, 6); } }
});
A.cell('redzone', 1280, 832, 256, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.save(); g.globalAlpha = 0.8; stripes(g, 0, 0, w, h, '#b02a20', 'rgba(0,0,0,0)', 14); g.restore(); g.strokeStyle = 'rgba(190,40,30,.85)'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); });
A.cell('graffiti', 1280, 896, 256, 128, (g, w0, h, r) => {   // scratched and markered into the paint (drawn 512 wide, squeezed; shown at 4:1)
  const w = 512; g.clearRect(0, 0, w0, h); g.save(); g.scale(0.5, 1); g.lineCap = 'round';
  const tag = (s, x, y, size, col, a) => { g.save(); g.translate(x, y); g.rotate(a); txt(g, s, 0, 0, size, col, { font: '"Marker Felt", "Comic Sans MS", cursive', weight: 'normal' }); g.restore(); };
  tag('DAY 412', 70, 30, 26, 'rgba(30,30,40,.75)', -0.1); tag('INNOCENT', 210, 90, 30, 'rgba(120,20,20,.7)', 0.05); tag('R.T. + LISA', 380, 36, 24, 'rgba(30,40,90,.7)', -0.04); tag('13 MORE', 430, 100, 22, 'rgba(40,40,40,.65)', 0.08);
  g.strokeStyle = 'rgba(60,60,60,.6)'; g.lineWidth = 2; for (let k = 0; k < 3; k++) { const x0 = 40 + k * 26; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x0 + i * 5, 70); g.lineTo(x0 + i * 5 + 1, 108); g.stroke(); } g.beginPath(); g.moveTo(x0 - 3, 100); g.lineTo(x0 + 20, 76); g.stroke(); }
  g.strokeStyle = 'rgba(140,20,20,.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(300, 50); g.bezierCurveTo(290, 30, 268, 40, 280, 58); g.lineTo(300, 74); g.lineTo(320, 58); g.bezierCurveTo(332, 40, 310, 30, 300, 50); g.stroke();
  g.restore();
});
A.cell('wet', 1536, 832, 128, 128, (g, w, h) => { g.fillStyle = '#f2c21a'; g.fillRect(0, 0, w, h); triangleSign(g, w / 2, 48, 70, (gg, x, y, s) => { gg.fillStyle = '#111'; gg.beginPath(); gg.arc(x - 4, y - 14, 5, 0, TAU); gg.fill(); gg.fillRect(x - 6, y - 8, 6, 16); }); txt(g, 'CAUTION', w / 2, 92, 20, '#111', { font: HEAVY }); txt(g, 'WET FLOOR', w / 2, 112, 16, '#111', { font: HEAVY }); });
const wired = (name, x, base, lit) => A.cell(name, x, 832, 128, 128, (g, w, h, r) => {
  const q = g.createLinearGradient(0, 0, w, h); if (lit) { q.addColorStop(0, '#f6e2b0'); q.addColorStop(1, '#d8a868'); } else { q.addColorStop(0, '#1a2840'); q.addColorStop(1, '#0a1020'); } g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.strokeStyle = lit ? 'rgba(90,70,40,.5)' : 'rgba(150,170,200,.18)'; g.lineWidth = 1; for (let i = 0; i < w; i += 12) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
  g.fillStyle = lit ? 'rgba(60,40,20,.25)' : 'rgba(255,255,255,.06)'; g.fillRect(0, h / 2 - 2, w, 4); g.fillRect(w / 2 - 2, 0, 4, h);
});
wired('winNight', 1664, '#0a1020', false); wired('winLit', 1792, '#f6e2b0', true);
A.cell('slit', 1920, 832, 128, 128, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#2a3a5a'); q.addColorStop(1, '#0c1424'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,240,200,.5)'; g.fillRect(w * 0.3, h * 0.2, 3, 3); });
A.cell('release', 1536, 960, 256, 64, (g, w, h, r) => { g.fillStyle = '#e8c020'; g.fillRect(0, 0, w, h); g.strokeStyle = '#151515'; g.lineWidth = 5; g.strokeRect(3, 3, w - 6, h - 6); txt(g, 'GROUP RELEASE', w / 2, 24, 27, '#111', { font: HEAVY, maxW: w - 20 }); txt(g, 'ALL DOORS ON THIS UNIT', w / 2, 47, 14, '#111', { font: HEAVY, maxW: w - 20 }); grime(g, w, h, r, 0.7); });
A.cell('shuRules', 1792, 960, 256, 64, (g, w, h) => { g.fillStyle = '#e8e6de'; g.fillRect(0, 0, w, h); g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, w, 20); txt(g, 'SEGREGATION UNIT', w / 2, 11, 14, '#fff', { font: HEAVY }); txt(g, 'ALL MOVEMENT IN RESTRAINTS', w / 2, 42, 18, '#111', { font: HEAVY, maxW: w - 16 }); });

// ------------------------------------------------------------------ helpers
// A wall along x (z = c) or z (x = c) from s0 to s1, h tall. A = paint bands [[y0, y1, mat, tint]] on its
// + side (+z or +x), B on its - side (either may be null: not drawn). ops: openings [a, b, top, bottom = 0]
// in world terms along the wall. Returns the openings as { a, b, y0, y1 } (for casing()).
function wall2(k, ax, c, s0, s1, h, Aa, Bb, ops = [], o = {}) {
  const X = ax === 'x', t = o.t ?? 0.2, a0 = Math.min(s0, s1), a1 = Math.max(s0, s1), base = o.y0 ?? 0, step = o.step ?? 0.5;
  const P = X ? 'Z' : 'X', N = X ? 'z' : 'x', E0 = X ? 'x' : 'z', E1 = X ? 'X' : 'Z', capper = Aa ?? Bb;
  const piece = (sa, sb, ya, yb, cutA, cutB) => {
    if (sb - sa < 1e-3 || yb - ya < 1e-3) return;
    for (const [bands, side] of [[Aa, P], [Bb, N]]) {
      if (!bands) continue;
      for (const [b0, b1, mat, tint] of bands) {
        const y0 = Math.max(ya, b0), y1 = Math.min(yb, b1); if (y1 - y0 < 1e-3) continue;
        let f = side;
        if (bands === capper) { if (y0 === ya && ya > base + 1e-3) f += 'y'; if (y1 === yb && (yb < h - 1e-3 || o.top)) f += 'Y'; if (cutA || o.ends) f += E0; if (cutB || o.ends) f += E1; }
        if (X) k.box(sa, y0, c - t / 2, sb, y1, c + t / 2, mat, { collide: false, shadow: false, tint, faces: f, step });
        else k.box(c - t / 2, y0, sa, c + t / 2, y1, sb, mat, { collide: false, shadow: false, tint, faces: f, step });
      }
    }
    if (X) k.solid(sa, ya, c - t / 2, sb, yb, c + t / 2); else k.solid(c - t / 2, ya, sa, c + t / 2, yb, sb);
  };
  const os = ops.map(q => ({ a: q[0], b: q[1], y1: q[2] ?? 2.1, y0: q[3] ?? base })).sort((p, q) => p.a - q.a);
  let s = a0, cut = false;
  for (const q of os) { piece(s, q.a, base, h, cut, true); piece(q.a, q.b, base, q.y0, false, false); piece(q.a, q.b, q.y1, h, false, false); s = q.b; cut = true; }
  piece(s, a1, base, h, cut, false);
  return os;
}
// chain-link (and the like) for the yard fence: quads collected while building, made after k.finish()
function wireMesh(k) {
  const Q = [];
  return {
    add(x0, z0, x1, z1, y0, y1) { Q.push([x0, z0, x1, z1, y0, y1]); },
    make() {
      if (!Q.length) return null;
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.lineCap = 'round';
      for (const [col, lw, off] of [['rgba(50,52,56,.9)', 3.4, 0.8], ['rgba(200,204,208,1)', 2.1, 0]]) { g.strokeStyle = col; g.lineWidth = lw; for (let i = -1; i <= 2; i++) { g.beginPath(); g.moveTo(i * 32 + off, 0); g.lineTo(i * 32 + 32 + off, 64); g.stroke(); g.beginPath(); g.moveTo(i * 32 + 32 + off, 0); g.lineTo(i * 32 + off, 64); g.stroke(); } }
      const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const amb = hexLin(k.amb[0]).map(v => v * k.amb[1]), L = [0, 0, 0], P = [], U = [], C = [], I = [], M = 0.1;
      for (const [x0, z0, x1, z1, y0, y1] of Q) {
        const len = Math.hypot(x1 - x0, z1 - z0), nu = Math.max(1, Math.ceil(len / 1.0)), nv = Math.max(1, Math.ceil((y1 - y0) / 1.0)), base = P.length / 3;
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
          const t = i / nu, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * j / nv;
          P.push(x, y, z); U.push(t * len / M, y / M); k._direct(x, Math.max(0.15, y), z, 0, 0, 0, L); for (let e = 0; e < 3; e++) C.push(Math.min(1.8, amb[e] + L[e]) * 1.1);
        }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * (nu + 1) + i, r2 = p + nu + 1; I.push(p, p + 1, r2, p + 1, r2 + 1, r2); }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I); geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide }));
      mesh.name = 'og:prisonwire'; mesh.matrixAutoUpdate = false; k.group.add(mesh); if (k.stats) k.stats.calls++;
      return mesh;
    },
  };
}
const surf = (y, x0, x1, z0, z1, rot = 0, clear = 0.5) => ({ levels: [{ y, x0, x1, z0, z1, clear, rot }] });

// ------------------------------------------------------------------ what goes where
const CELLBITS = { book: 3, bible: 1, magazine: 2, mug: 2, soda: 1, soup: 1, radio: 1 };
const OPEN = [[1, 0, 0, 1, 0], [0, 1, 0, 0, 1]];   // cell doors racked open (tier 1, tier 2)
const DARK = [[0, 0, 0, 0, 0], [0, 0, 1, 0, 0]];   // cells with the light off
const KIND = [[0, 3, 1, 6, 5], [5, 1, 4, 0, 3]];   // how each one's furnished (4: bed rolled up, nobody in; 6: something happened in it)
const SW = 3.9, SHUC = [0, 1, 2, 3].map(i => -4 + (i + 0.5) * SW), OPEN2 = [0, 1, 0, 1], LIT2 = [1, 0, 1, 1];   // the hole: cell width, door centres, open, lit
const BLK = new Block({ NC, CW, UP, CZB, CZF, WK, SS, SW, SHUC });   // what moves in here: the cell doors, the failing lights, the sounds, the people
const START = [0.2, -3.4, 1.2];

export default {
  key: 'prison', name: 'Prison',
  blurb: 'Graymoor State Correctional after lights-out. C-Block\'s two tiers, the bubble, chow hall, showers, visitation, the hole and the yard.',
  half: 15, ceil: RF,
  bg: 0x06080d,
  hemi: [0xe4eef0, 0x5c6460, 1.55], sun: [0xeef4ff, 0.7],
  verb: { secs: 2.3, wet: 0.42, damp: 0.5 }, amb: 'warehouse',
  playerStart: START,
  dummySpots: [[-4.0, -7.6], [-6.2, -8.3], [-2.4, -8.0], [-7.6, -6.6], [-5.0, -9.4], [-3.0, -6.6], [-8.4, -9.2]],
  survivalSpots: [[-13.8, -10.6], [-14.0, -3.0], [-5.2, -10.7], [-14.0, -0.6], [13.6, -0.6], [0.6, -0.4], [-14.0, 1.8], [-5.0, 10.8], [-5.2, 13.4],
    [-3.0, 7.8], [2.4, 5.0], [6.2, 2.2], [13.5, 7.2], [-3.0, 10.2], [12.8, 10.2], [13.0, -3.2], [2.6, -12.6], [7.6, -5.6]],
  shot: { pos: [0.6, 2.3, -3.2], look: [-9.6, 2.9, -12.4] },
  cctv: {
    cams: [
      { name: 'CAM 01  C-BLOCK', pos: [0.75, 6.9, -2.45], look: [-9.5, 1.0, -11.6], fov: 76 },
      { name: 'CAM 02  DINING', pos: [-4.45, 3.0, 1.15], look: [-12.5, 0.5, 9.5], fov: 74 },
      { name: 'CAM 03  REC YARD', pos: [13.6, 5.3, -2.55], look: [5.0, 0.3, -11.0], fov: 76 },
    ],
    screens: [
      { cam: 0, pos: [-10.462, 1.92, -3.66], w: 0.56, h: 0.32, yaw: HP },
      { cam: 1, pos: [-10.462, 1.92, -3.04], w: 0.56, h: 0.32, yaw: HP },
      { cam: 2, pos: [-10.462, 1.52, -3.66], w: 0.56, h: 0.32, yaw: HP },
    ],
  },
  // (see prison_block.js: main.js calls these if a map has them)
  folk() { return BLK.folk(); }, folkN: 23, folkFar: BLK.far,   // (how far off people are put to sleep: prison_life.js brings it in when it's busy)
  attach(o) { BLK.attach(o); }, frame(t, dt) { BLK.frame(dt); },
  grabAt(p) { return BLK.grabAt(p); }, use(o, d, max) { return BLK.use(o, d, max); }, shotAt(o, d, max) { BLK.shot(o, d, max); },
  build(k) {
    BLK.begin(k);
    const R = (a, b) => k.rand(a, b), fx = new FX(k, A), panes = [], wire = wireMesh(k), det = k.det;
    const B0 = (s, t, w, h, d, o = {}) => det.box(s, t, w, h, d, { b: 0, ...o });
    const sign = (cell, x, y, z, face, w, h, t = 1, o) => fx.add('lit', cell, x, y, z, face, w, h, t, o);
    const glow = (cell, x, y, z, face, w, h, t = 1, o) => fx.add('glow', cell, x, y, z, face, w, h, t, o);
    k.amb = [0x8a98a8, 0.075]; k.itemRef = 0.55; k.step = 0.45;
    k.lightYs = [0.2, 0.9, 1.7, 2.6, UP + 0.3, UP + 1.2, UP + 2.2]; k.lightCell = 0.7;   // the props' light grid covers both tiers
    for (const [x, z] of [...this.dummySpots, ...this.survivalSpots, this.playerStart]) k.reserve(x, z, 0.55);

    // ================================================= floors, ceilings, slabs
    k.floor(-15, -15, BE, BS, 'concrete', { tint: [0.6, 0.63, 0.63], step: 0.5 });             // the block (sealed grey)
    k.floor(-15, BS, 15, CSW, 'concrete', { tint: [0.72, 0.71, 0.66], step: 0.5 });            // corridor
    k.floor(-15, CSW, HE, 15, 'tile', { tint: [0.74, 0.5, 0.4], step: 0.5 });                  // chow hall + kitchen (quarry tile)
    k.floor(HE, CSW, PX0, SN, 'tile', { tint: [0.8, 0.87, 0.85], step: 0.45 });                // showers
    k.floor(PX0, CSW, PX1, SN, 'concrete', { tint: 0.66, step: 0.5 });                          // passage
    k.floor(PX1, CSW, 15, SN, 'tile', { tint: [0.84, 0.77, 0.64], step: 0.5 });                // visitation
    k.floor(HE, SN, 15, 15, 'concrete', { tint: [0.5, 0.5, 0.47], step: 0.5 });                // SHU
    k.floor(BE, -15, 15, BS, 'asphalt', { step: 0.7 });                                         // the yard
    // the tier: one slab under the upper cells and the walkway, a lid over the upper cells
    k.box(-15, SB, -15, BE, UP, WK, 'concrete', { faces: 'yZ', tint: 0.5, step: 0.5 });
    k.floor(-15, -15, -0.3, CZF, 'concrete', { y: UP, tint: [0.58, 0.6, 0.6], step: 0.5 });
    k.floor(-15, CZF, BE, WK, 'metal', { y: UP, tint: [0.62, 0.66, 0.68], step: 0.5 }); k.floor(-0.3, -15, BE, CZF, 'metal', { y: UP, tint: [0.62, 0.66, 0.68], step: 0.5 });
    k.box(-15, CT, -15, -0.3, CT + 0.25, CZF, 'concrete', { faces: 'yZ', tint: 0.45, step: 0.5 });
    k.ceiling(-15, -15, BE, BS, 'concrete', { y: RF, tint: 0.34, step: 1.0 });
    k.ceiling(-15, BS, 15, CSW, 'concrete', { y: LC, tint: 0.78, step: 0.6 });
    k.ceiling(-15, CSW, 15, 15, 'concrete', { y: LC, tint: 0.74, step: 0.6 });
    k.solid(-15, LC, BS, 15, LC + 0.3, 15, { shadow: false });   // (things thrown up hit the low ceilings)
    // roof steel over the block
    for (const z of [-13.4, -9.8, -6.2, -2.6]) { B0('steel', 0x3a4048, 16.2, 0.3, 0.14, { x: -6.9, y: RF - 0.15, z }); B0('steel', 0x3a4048, 16.2, 0.02, 0.24, { x: -6.9, y: RF - 0.3, z }); }

    // ================================================= walls
    const H2 = LC + 0.4;
    // outside walls (inner faces at +-15)
    wall2(k, 'x', -15.15, -15.3, BE, RF, band2(T.cellLo, T.cell, RF, 1.1), null, [], { t: 0.3 });
    wall2(k, 'x', -15.15, BE, 15.3, 6.0, one('concreteWall', T.yard, 6.0), null, [], { t: 0.3, step: 0.6 });
    wall2(k, 'z', -15.15, -15.3, CZF, RF, band2(T.cellLo, T.cell, RF, 1.1), null, [], { t: 0.3 });
    wall2(k, 'z', -15.15, CZF, BS, RF, band2(T.blockLo, T.blockHi, RF), null, [], { t: 0.3 });
    wall2(k, 'z', -15.15, BS, CSW, H2, band2(T.corLo, T.corHi, H2), null, [], { t: 0.3 });
    wall2(k, 'z', -15.15, CSW, 15.3, H2, band2(T.messLo, T.messHi, H2), null, [], { t: 0.3 });
    wall2(k, 'x', 15.15, -15.3, HE, H2, null, band2(T.kitLo, T.kitHi, H2, 1.4, 'tile'), [], { t: 0.3 });
    wall2(k, 'x', 15.15, HE, 15.3, H2, null, band2(T.shuLo, T.shuHi, H2, 1.0), [], { t: 0.3 });
    wall2(k, 'z', 15.15, -15.3, BS, 6.0, null, one('concreteWall', T.yard, 6.0), [], { t: 0.3, step: 0.6 });
    wall2(k, 'z', 15.15, BS, CSW, H2, null, band2(T.corLo, T.corHi, H2), [], { t: 0.3 });
    wall2(k, 'z', 15.15, CSW, SN, H2, null, band2(T.visLo, T.visHi, H2), [], { t: 0.3 });
    wall2(k, 'z', 15.15, SN, 15.3, H2, null, band2(T.shuLo, T.shuHi, H2, 1.0), [], { t: 0.3 });
    // the block's east wall (the yard's on the other side) and its south wall (the corridor's)
    const yd1 = wall2(k, 'z', BE, -15, BS, RF, one('concreteWall', T.yard, RF), band2(T.blockLo, T.blockHi, RF), [[-3.85, -2.75, 2.2]], { t: 0.25 });
    const bsw = wall2(k, 'x', BS, -15, BE, RF, band2(T.corLo, T.corHi, LC), band2(T.blockLo, T.blockHi, RF), [[-8.9, -7.95, 2.1], [-3.2, -1.6, 2.4]]);
    const ysw = wall2(k, 'x', BS, BE, 15, H2, band2(T.corLo, T.corHi, H2), one('concreteWall', T.yard, H2), [[7.3, 8.7, 2.3]]);
    k.box(BE - 0.16, RF, -15.3, BE + 0.16, RF + 0.25, BS, 'concreteWall', { faces: 'YXz', tint: 0.5, collide: false });   // parapet over the block's yard wall
    k.box(BE, H2, BS - 0.16, 15.3, H2 + 0.15, BS + 0.1, 'concreteWall', { faces: 'Yz', tint: 0.6, collide: false });
    for (const [x0, z0, x1, z1] of [[BE, -15.35, 15.35, -14.95], [14.95, -15.35, 15.35, BS]]) k.box(x0, 6.0, z0, x1, 6.15, z1, 'concreteWall', { faces: 'Yxz', tint: 0.55, collide: false });
    // corridor | the rooms south of it
    const cs1 = wall2(k, 'x', CSW, -15, HE, H2, band2(T.messLo, T.messHi, H2), band2(T.corLo, T.corHi, H2), [[-10.1, -7.9, 2.3]]);
    const cs2 = wall2(k, 'x', CSW, HE, PX0, H2, band2(T.tileLo, T.tileHi, H2, 1.4, 'tile'), band2(T.corLo, T.corHi, H2), [[-3.1, -2.1, 2.1]]);
    const cs3 = wall2(k, 'x', CSW, PX0, PX1, H2, band2(T.corLo, T.corHi, H2), band2(T.corLo, T.corHi, H2), [[3.52, 4.68, 2.3]]);
    const cs4 = wall2(k, 'x', CSW, PX1, 15, H2, band2(T.visLo, T.visHi, H2), band2(T.corLo, T.corHi, H2), [[7.1, 8.1, 2.1]]);
    // the bubble
    const bn = wall2(k, 'x', BTH.z0, BTH.x0, BTH.x1, 2.8, band2(T.boothLo, T.boothHi, 2.8, 1.0), band2(T.blockLo, T.blockHi, 2.8), [[-10.4, -6.4, 2.4, 1.0]], { t: 0.15, ends: true });
    wall2(k, 'z', BTH.x0, BTH.z0, BS, 2.8, band2(T.boothLo, T.boothHi, 2.8, 1.0), band2(T.blockLo, T.blockHi, 2.8), [], { t: 0.15, ends: true });
    const be = wall2(k, 'z', BTH.x1, BTH.z0, BS, 2.8, band2(T.blockLo, T.blockHi, 2.8), band2(T.boothLo, T.boothHi, 2.8, 1.0), [[-4.4, -2.6, 2.4, 1.0]], { t: 0.15, ends: true });
    // the chow hall's east wall, the kitchen wall
    wall2(k, 'z', HE, CSW, SN, H2, band2(T.tileLo, T.tileHi, H2, 1.4, 'tile'), band2(T.messLo, T.messHi, H2));
    const shd = wall2(k, 'z', HE, SN, SS, H2, band2(T.shuLo, T.shuHi, H2, 1.0), band2(T.messLo, T.messHi, H2), [[9.7, 10.7, 2.1]]);
    wall2(k, 'z', HE, SS, 15, H2, band2(T.shuLo, T.cell, H2, 1.0), band2(T.kitLo, T.kitHi, H2, 1.4, 'tile'));
    const kw = wall2(k, 'x', KZ, -15, HE, H2, band2(T.kitLo, T.kitHi, H2, 1.4, 'tile'), band2(T.messLo, T.messHi, H2), [[-14.4, -6.4, 2.1, 0.92], [-5.7, -4.7, 2.1]]);
    // showers | passage | visitation, and their south walls on the SHU corridor
    wall2(k, 'z', PX0, CSW, SN, H2, band2(T.corLo, T.corHi, H2), band2(T.tileLo, T.tileHi, H2, 1.4, 'tile'));
    wall2(k, 'z', PX1, CSW, SN, H2, band2(T.visLo, T.visHi, H2), band2(T.corLo, T.corHi, H2));
    wall2(k, 'x', SN, HE, PX0, H2, band2(T.shuLo, T.shuHi, H2, 1.0), band2(T.tileLo, T.tileHi, H2, 1.4, 'tile'));
    wall2(k, 'x', SN, PX1, 15, H2, band2(T.shuLo, T.shuHi, H2, 1.0), band2(T.visLo, T.visHi, H2));
    wall2(k, 'x', 3.4, HE, 1.6, 1.5, one('tile', T.tileLo, 1.5), one('tile', T.tileLo, 1.5), [], { t: 0.15, top: true, ends: true });   // the showers' privacy wall
    const vg = wall2(k, 'x', VZ, PX1, 15, H2, band2(T.visLo, T.visHi, H2), band2(T.visLo, T.visHi, H2), [[4.95, 12.75, 2.4, 0.78], [12.95, 13.95, 2.15]]);
    // the SHU: cell fronts and the walls between cells
    const sf = wall2(k, 'x', SS, HE, 11.6, H2, band2(T.shuLo, T.cell, H2, 1.0), band2(T.shuLo, T.shuHi, H2, 1.0), SHUC.map(c => [c - 0.45, c + 0.45, 2.1]));
    for (let i = 1; i <= 4; i++) wall2(k, 'z', -4 + i * SW, SS, 15, H2, band2(T.shuLo, i === 4 ? T.shuHi : T.cell, H2, 1.0), band2(T.shuLo, T.cell, H2, 1.0));
    // door frames
    const steel = 0x4a5258;
    for (const op of yd1) casing(k, op, false, BE, 0.25, 'paint', steel);
    for (const op of bsw) casing(k, op, true, BS, 0.2, 'paint', steel);
    for (const op of ysw) casing(k, op, true, BS, 0.2, 'paint', steel);
    for (const op of [...cs1, ...cs2, ...cs3, ...cs4]) casing(k, op, true, CSW, 0.2, 'paint', steel);
    for (const op of shd) casing(k, op, false, HE, 0.2, 'paint', steel);
    for (const op of sf) casing(k, op, true, SS, 0.2, 'paint', 0x3a4044);
    casing(k, kw[1], true, KZ, 0.2, 'paint', steel); casing(k, vg[1], true, VZ, 0.2, 'paint', steel);
    // a painted stripe at the dado, broken by the doors
    const stripe = (ax, c, s0, s1, y, gaps, col, hh = 0.06) => { const X = ax === 'x'; let s = s0; for (const [a, b] of [...gaps.map(q => [q.a ?? q[0], q.b ?? q[1]]).sort((p, q) => p[0] - q[0]), [s1, s1]]) { if (a - s > 0.02) B0('paint', col, X ? a - s : 0.006, hh, X ? 0.006 : a - s, { x: X ? (s + a) / 2 : c, y, z: X ? c : (s + a) / 2 }); s = Math.max(s, b); } };
    stripe('x', BS + 0.104, -15, 15, 1.2, [...bsw, ...ysw], 0xd8b020); stripe('x', CSW - 0.104, -15, 15, 1.2, [...cs1, ...cs2, ...cs3, ...cs4], 0xd8b020);
    stripe('x', BS - 0.104, -15, BTH.x0, 1.2, [], 0xd8b020); stripe('x', BS - 0.104, BTH.x1, BE, 1.2, [bsw[1]], 0xd8b020);
    stripe('z', -14.996, CZF, BS, 1.2, [], 0xd8b020); stripe('z', BE - 0.129, WK, BS, 1.2, [yd1[0]], 0xd8b020);

    // ================================================= C-BLOCK: the cells
    // walls between the cells, both tiers (the last one closes the row)
    for (let i = 1; i <= NC; i++) { const x = -15 + i * CW; k.box(x - 0.075, 0, CZB, x + 0.075, CT, CZF, 'paintedBlock', { faces: 'xXZ', tint: T.cell, step: 0.5 }); }
    const barTint = 0x8a96a0;
    const rods = (x0, x1, z, y0, y1, step = 0.11) => { for (let x = x0; x <= x1 + 1e-6; x += step) det.cyl('steel', barTint, 0.013, y1 - y0, { x, y: y0, z, seg: 6, open: true }); };
    const flat = (x0, x1, z, y, hh = 0.06) => B0('steel', barTint, x1 - x0, hh, 0.014, { x: (x0 + x1) / 2, y, z });
    const toilet = (x, zw, dir, y) => {   // steel toilet-sink combo against a wall at zw, facing dir (+1 / -1 along z)
      det.box('steel', 0xbcc2c8, 0.62, 0.95, 0.26, { x, y: y + 0.475, z: zw + dir * 0.13, b: 0.01 });
      B0('steel', 0x484e54, 0.36, 0.01, 0.15, { x, y: y + 0.952, z: zw + dir * 0.15 });
      det.cyl('chrome', 0xe0e4e8, 0.012, 0.07, { x, y: y + 0.95, z: zw + dir * 0.05, seg: 6 });
      det.lathe('steel', 0xc4cad0, [[0, 0], [0.1, 0], [0.12, 0.05], [0.2, 0.36], [0.215, 0.42], [0.19, 0.44], [0, 0.44]], { seg: 14, x, y, z: zw + dir * 0.46 });
      det.cyl('plain', 0x24302e, 0.15, 0.004, { x, y: y + 0.437, z: zw + dir * 0.46, seg: 12 });
      B0('chrome', 0xd8dce0, 0.05, 0.05, 0.02, { x: x + 0.2, y: y + 0.75, z: zw + dir * 0.265 });
      det.cyl('plain', 0xf2f0ea, 0.05, 0.1, { x: x - 0.2, y: y + 0.955, z: zw + dir * 0.12, seg: 8 });   // the roll
      k.solid(x - 0.31, y, Math.min(zw, zw + dir * 0.27), x + 0.31, y + 0.97, Math.max(zw, zw + dir * 0.27));
      k.solid(x - 0.21, y, Math.min(zw + dir * 0.25, zw + dir * 0.67), x + 0.21, y + 0.44, Math.max(zw + dir * 0.25, zw + dir * 0.67));
    };
    let cellNo = 0;
    const cell = (i, t) => {
      const y = t ? UP : 0, x0 = -15 + i * CW + (i ? 0.075 : 0), x1 = -15 + (i + 1) * CW - 0.075, xm = (x0 + x1) / 2, zb = CZB, zf = CZF, open = OPEN[t][i], dark = DARK[t][i], kind = KIND[t][i];
      const top = 3.0, dx1 = x1 - 0.08, dx0 = dx1 - 0.92, zr = zf + 0.07, num = cellNo++;
      // the bars
      rods(x0 + 0.06, dx0 - 0.1, zf, y, y + top); flat(x0, dx0 - 0.05, zf, y + 0.12); flat(x0, dx0 - 0.05, zf, y + 1.05); flat(x0, dx0 - 0.05, zf, y + 2.0); flat(x0, x1, zf, y + 2.92, 0.1);
      B0('steel', barTint, 0.06, top, 0.06, { x: dx0 - 0.03, y: y + top / 2, z: zf }); B0('steel', barTint, x1 - dx1, top, 0.07, { x: (x1 + dx1) / 2, y: y + top / 2, z: zf });
      rods(dx0 + 0.06, dx1 - 0.05, zf, y + 2.28, y + top - 0.05); B0('steel', 0x5a646c, x1 - x0, 0.07, 0.09, { x: xm, y: y + 2.25, z: zr });   // over the door, and the door's track
      // the door itself slides along that track: prison_block.js draws it and moves it
      B0('paint', 0x2a2e32, 0.12, 0.24, 0.08, { x: dx1 + 0.04, y: y + 1.15, z: zf + 0.06 });   // the lock box
      // (walk: bars stop bodies, but a bullet, a blade or your arm goes between them)
      k.solid(x0, y, zf - 0.05, dx0, y + top, zr + 0.04, { shadow: false }).walk = true; k.solid(dx0, y + 2.2, zf - 0.05, x1, y + top, zr + 0.06, { shadow: false }).walk = true; k.solid(dx1, y, zf - 0.05, x1, y + top, zf + 0.08, { shadow: false }).walk = true;
      BLK.cell({ name: (t ? 201 : 101) + i, tier: t, x0, x1, dx0, dx1, y, zf, zr, open, num, box: k.solid(dx0, y, zf - 0.03, dx1, y + 2.2, zr + 0.04, { shadow: false }) });
      B0('paint', 0xe8e4d8, 0.36, 0.18, 0.01, { x: (dx0 + dx1) / 2, y: y + 2.62, z: zf + 0.025 }); sign('nums', (dx0 + dx1) / 2, y + 2.62, zf + 0.032, '+z', 0.32, 0.15, 1, { uv: [num / 14, 0, (num + 1) / 14, 1] });
      // the bunks on the west wall
      const bx0 = x0, bx1 = x0 + 0.8, bz0 = zb + 0.02, bz1 = zb + 1.98, bzm = (bz0 + bz1) / 2, bxm = (bx0 + bx1) / 2;
      const mat = [0x3a5a8a, 0x4a6a52, 0x3a5a8a, 0x8a5a3a][kind % 4], blanket = [0x8a8a82, 0x6a5a48, 0x5a6a7a, 0xb0602a][(kind + 1) % 4];
      for (const [hh, low] of [[0.42, true], [1.52, false]]) {
        B0('steel', 0x8a9298, 0.8, 0.05, 1.96, { x: bxm, y: y + hh, z: bzm }); B0('steel', 0x6e767c, 0.04, 0.12, 1.96, { x: bx1 - 0.02, y: y + hh - 0.05, z: bzm });
        const bare = kind === 4 && !low, onFloor = kind === 6 && low;
        if (!bare && !onFloor) {
          det.box('vinyl', mat, 0.74, 0.1, 1.9, { x: bxm, y: y + hh + 0.075, z: bzm, b: 0.03 });
          det.box('fabric', 0xe8e4dc, 0.5, 0.1, 0.3, { x: bxm, y: y + hh + 0.17, z: bz0 + 0.24, b: 0.04, ry: R(-0.1, 0.1) });
          det.box('fabric', blanket, 0.76, 0.04, 1.1, { x: bxm, y: y + hh + 0.14, z: bz1 - 0.6, b: 0.02, ry: R(-0.05, 0.05) });
        }
        if (bare) det.box('vinyl', mat, 0.74, 0.32, 0.36, { x: bxm, y: y + hh + 0.19, z: bz0 + 0.25, b: 0.12 });   // rolled up
        if (onFloor) { det.box('vinyl', mat, 0.74, 0.1, 1.9, { x: xm + 0.1, y: y + 0.05, z: bzm + 0.15, b: 0.03, ry: 0.35 }); det.box('fabric', blanket, 0.9, 0.05, 1.2, { x: xm + 0.2, y: y + 0.12, z: bzm + 0.3, b: 0.02, ry: 0.6 }); }
      }
      det.cyl('steel', 0x7a8288, 0.025, 1.52, { x: bx1 - 0.03, y, z: bz1 - 0.03, seg: 8 });
      for (const yy of [0.8, 1.15]) B0('steel', 0x7a8288, 0.04, 0.03, 0.26, { x: bx1 + 0.02, y: y + yy, z: bz1 - 0.16 });   // the rungs
      B0('fabric', [0xd8d4c8, 0xe0a040, 0x8ab0d0][kind % 3], 0.02, 0.5, 0.36, { x: bx1 + 0.012, y: y + 1.27, z: bz1 - 0.5 });   // a towel over the rail
      for (const s of [0, 1]) B0('plastic', 0xe8e8e4, 0.1, 0.07, 0.27, { x: x0 + 0.28 + s * 0.13, y: y + 0.035, z: bz1 + 0.22 + s * 0.04, ry: R(-0.2, 0.2) });   // sneakers
      k.solid(bx0, y, bz0, bx1, y + 0.55, bz1); k.solid(bx0, y + 1.47, bz0, bx1, y + 1.65, bz1, { shadow: false });
      if (kind !== 4 && kind !== 6) k.scatter(bx0 + 0.08, bz0 + 0.5, bx1 - 0.08, bz1 - 0.2, { book: 1, magazine: 2 }, kind % 2 ? 1 : 0, { y: y + 0.6, pad: 0.02 });
      if (num === 2 || num === 8) {   // a bare bulb in a cage by the head of the bunk: something to work by
        const lx = x0 + 1.02, ly = y + 1.5, lz = zb + 0.05; B0('paint', 0x3a3e40, 0.1, 0.14, 0.05, { x: lx, y: ly + 0.08, z: lz }); B0('plain', 0xffe2b0, 0.05, 0.09, 0.05, { x: lx, y: ly - 0.03, z: lz + 0.05, glow: 2.6 }); for (const s of [-1, 1]) B0('steel', 0x4a4e52, 0.006, 0.15, 0.09, { x: lx + s * 0.042, y: ly - 0.03, z: lz + 0.045 }); B0('steel', 0x4a4e52, 0.09, 0.006, 0.09, { x: lx, y: ly - 0.105, z: lz + 0.045 });
        k.lamp(lx + 0.05, ly - 0.08, lz + 0.32, 0xffd09a, 1.15, 2.5); k.halo(lx, ly - 0.03, lz + 0.1, 0xffd09a, 0.22);
      }
      // toilet-sink at the back on the east side, the desk, stool and shelf on the east wall
      toilet(x1 - 0.36, zb, 1, y);
      B0('chrome', 0xdfe4e8, 0.32, 0.42, 0.012, { x: x1 - 0.36, y: y + 1.48, z: zb + 0.007 });
      const dz = zb + 1.3;
      B0('steel', 0x9aa2a8, 0.46, 0.04, 0.7, { x: x1 - 0.23, y: y + 0.76, z: dz }); B0('steel', 0x7a8288, 0.04, 0.3, 0.5, { x: x1 - 0.06, y: y + 0.6, z: dz });
      k.solid(x1 - 0.46, y + 0.74, dz - 0.35, x1, y + 0.78, dz + 0.35);
      det.cyl('steel', 0x9aa2a8, 0.16, 0.035, { x: x1 - 0.68, y: y + 0.44, z: dz, seg: 12 }); det.cyl('steel', 0x7a8288, 0.03, 0.44, { x: x1 - 0.68, y, z: dz, seg: 6 });
      k.solid(x1 - 0.84, y, dz - 0.16, x1 - 0.52, y + 0.47, dz + 0.16);
      B0('steel', 0x9aa2a8, 0.25, 0.025, 0.9, { x: x1 - 0.125, y: y + 1.6, z: dz }); k.solid(x1 - 0.25, y + 1.587, dz - 0.45, x1, y + 1.612, dz + 0.45, { shadow: false });
      if (kind !== 6) k.fillShelf(surf(y + 1.612, x1 - 0.24, x1 - 0.01, dz - 0.43, dz + 0.43, -HP, 0.45), CELLBITS, 0.55);
      k.scatter(x1 - 0.44, dz - 0.32, x1 - 0.03, dz + 0.32, { book: 1, magazine: 1, mug: 2, radio: 1, soda: 1 }, kind === 6 ? 0 : 2, { y: y + 0.78, pad: 0.01 });
      // what's on the walls
      sign('photos', x0 + 0.004, y + 2.05, bz0 + 1.0, '+x', 0.5, 0.25); if (kind % 2) sign(kind % 4 === 1 ? 'poster1' : 'poster2', x0 + 0.45, y + 2.25, zb + 0.004, '+z', 0.3, 0.45);
      if (kind % 3 === 0) sign('calendar', x1 - 0.004, y + 2.05, dz, '-x', 0.3, 0.3);
      if (kind === 2 || kind === 5) sign('graffiti', xm, y + 2.4, zb + 0.004, '+z', 1.2, 0.3, 0.9, { uv: [kind === 2 ? 0 : 0.5, 0, kind === 2 ? 0.5 : 1, 1] });
      k.decal('tally', x0 + 0.002, y + 0.85, zb + 2.3, '+x', 0.3, 0.3, R(-0.2, 0.2), 0.7);
      k.decal('grime', xm, y, zb + 1.8, 'floor', 2.4, 3.0, R(0, 3), 0.5); k.decal(i % 2 ? 'damp' : 'mould', x1 - 0.5, y + 0.3, zb + 0.004, '+z', 1.0, 0.8, R(-0.3, 0.3), 0.55); k.decal('rustdrip', x0 + 1.5, y + 2.5, zb + 0.004, '+z', 0.5, 1.1, 0, 0.5); k.decal('water', x1 - 0.36, y, zb + 0.8, 'floor', 0.6, 0.5, R(0, 3), 0.4);
      if (kind === 6) { k.decal('oldblood', xm + 0.5, y, zb + 2.6, 'floor', 0.9, 0.7, R(0, 3), 0.6); k.decal('hand', x1 - 0.002, y + 1.1, zb + 2.2, '-x', 0.28, 0.32, 0.2, 0.5); }
      // the light over the door end, behind a cage
      B0('plastic', 0xdedcd2, 0.5, 0.1, 0.12, { x: xm, y: y + 2.62, z: zb + 0.06 }); B0('plain', dark ? 0x7a7e78 : 0xeef4ea, 0.44, 0.06, 0.01, { x: xm, y: y + 2.62, z: zb + 0.125, glow: dark ? 0 : 1.9 });
      if (t) B0('concrete', 0x5c6058, x1 - x0, 0.36, 0.012, { x: xm, y: y + 0.18, z: zb + 0.006 });   // a cove at the foot of the back wall
      if (!dark) k.lamp(xm, y + 2.45, zb + 0.7, 0xe6f0e6, 0.62, 4.4);
    };
    for (let t = 0; t < 2; t++) for (let i = 0; i < NC; i++) cell(i, t);

    // ================================================= C-BLOCK: the tier, the stair, the day room
    // the walkway's railing (three pipes on posts, a kick plate) and the columns under it
    const railT = 0x3e4c50;
    { const y = UP, z = WK - 0.04, x0 = -15, x1 = ST.x0;
      for (const [h, r] of [[1.05, 0.026], [0.7, 0.014], [0.38, 0.014]]) det.rod('steel', railT, r, x1 - x0, { x: (x0 + x1) / 2, y: y + h, z, seg: 8 });
      B0('paint', railT, x1 - x0, 0.12, 0.012, { x: (x0 + x1) / 2, y: y + 0.06, z: z + 0.02 });
      for (let x = x0 + 0.05; x <= x1; x += 1.5) B0('paint', railT, 0.05, 1.05, 0.05, { x, y: y + 0.525, z });
      k.solid(x0, y, z - 0.04, x1, y + 1.06, z + 0.04, { shadow: false }).walk = true;   // (stops feet; you see and shoot between the pipes)
    }
    for (const x of [-12.06, -6.18, -3.24]) { k.box(x - 0.1, 0, WK - 0.2, x + 0.1, SB, WK, 'metal', { faces: 'xXzZ', tint: 0.4, step: 0.6 }); B0('paint', 0xd8b020, 0.21, 0.4, 0.21, { x, y: 0.3, z: WK - 0.1 }); }
    // the stair: open treads on two stringers, a rail on the open side, one on the wall
    { const n = ST.n, rise = UP / n, run = (ST.zb - ST.zt) / n, wx = ST.x1 - ST.x0, xm = (ST.x0 + ST.x1) / 2, Ls = Math.hypot(ST.zb - ST.zt, UP), a = Math.atan2(UP, ST.zb - ST.zt);
      for (let i = 0; i < n; i++) {
        const za = ST.zb - (i + 1) * run, zb = ST.zb - i * run, y = (i + 1) * rise;
        det.box('tread', 0x9aa0a6, wx, 0.04, run + 0.02, { x: xm, y: y - 0.02, z: (za + zb) / 2, b: 0 });
        B0('paint', 0xd8b020, wx, 0.012, 0.035, { x: xm, y: y + 0.001, z: zb - 0.02 });
        k.solid(ST.x0, y - 0.06, za, ST.x1, y, zb);
        k.solid(ST.x0 - 0.05, y, za, ST.x0 + 0.02, y + 1.0, zb, { shadow: false }).walk = true;   // the rail
        if (i % 3 === 0) det.cyl('steel', railT, 0.02, 1.0, { x: ST.x0 - 0.02, y, z: (za + zb) / 2, seg: 6 });
      }
      for (const x of [ST.x0 + 0.03, ST.x1 - 0.03]) B0('steel', 0x4a5258, 0.05, 0.3, Ls, { x, y: UP / 2 - 0.12, z: (ST.zb + ST.zt) / 2, rx: a });
      det.tube('steel', railT, [[ST.x0 - 0.02, rise + 1.0, ST.zb], [ST.x0 - 0.02, UP + 1.0, ST.zt]], 0.025, { seg: 6, n: 2 });
      det.tube('steel', railT, [[ST.x1 + 0.03, rise + 0.9, ST.zb], [ST.x1 + 0.03, UP + 0.9, ST.zt]], 0.02, { seg: 6, n: 2 });
      k.decal('grime', xm, 0, ST.zb + 0.5, 'floor', 1.4, 1.0, 0, 0.5);
    }
    sign('sTier', BE - 0.135, 2.35, -5.5, '-x', 0.8, 0.2);
    // lights: high-bay fluorescents hung from the roof, wall packs over the top tier, fittings under the walkway
    const bay = (x, z, y = 6.5) => {
      B0('paint', 0xd8dcd8, 1.3, 0.1, 0.32, { x, y: y + 0.05, z }); B0('plain', 0xf2f8f0, 1.22, 0.02, 0.24, { x, y, z, glow: 2.4 });
      for (const s of [-0.5, 0.5]) det.tube('steel', 0x6a6a6a, [[x + s, y + 0.1, z], [x + s, RF - 0.3, z]], 0.004, { seg: 3, n: 2 });
      k.lamp(x, y - 0.2, z, 0xe4f0e8, 4.0, 13); k.halo(x, y - 0.03, z, 0xe0f0e4, 0.6, [1.5, 0.6]);
    };
    for (const x of [-12.4, -7.9, -3.4]) for (const z of [-8.2, -5.0]) if (x > -12 || z > -6) bay(x, z);
    // the one over the tables is on its way out: it hangs by one wire, and its tube dips and catches (prison_block.js)
    { const x = -12.4, z = -8.2, y = 6.4; B0('paint', 0xb8bcb4, 1.3, 0.1, 0.32, { x, y: y + 0.05, z, rz: 0.12 }); B0('plain', 0x5a5e58, 1.22, 0.02, 0.24, { x: x + 0.006, y, z, rz: 0.12 });
      det.tube('steel', 0x6a6a6a, [[x + 0.5, y + 0.15, z], [x + 0.5, RF - 0.3, z]], 0.004, { seg: 3, n: 2 }); det.tube('steel', 0x6a6a6a, [[x - 0.5, y + 0.03, z], [x - 0.56, y - 0.2, z + 0.03], [x - 0.52, y - 0.34, z - 0.02]], 0.004, { seg: 3, n: 4 }); det.tube('steel', 0x6a6a6a, [[x - 0.5, RF - 0.3, z], [x - 0.47, RF - 0.6, z + 0.02]], 0.004, { seg: 3, n: 2 });
      k.lamp(x, y - 0.2, z, 0xe0ecd8, 1.5, 11); BLK.tube({ x, y: y - 0.012, z, w: 1.22, d: 0.24, rz: 0.12, floor: 0, pool: [5.5, 5.5], p: 0.5 }); }
    for (const x of [-13.6, -9.4, -5.2, -1.0]) {
      B0('paint', 0x3a4044, 0.4, 0.14, 0.16, { x, y: CT + 0.12, z: CZF + 0.08 }); B0('plain', 0xf0f4ff, 0.34, 0.02, 0.1, { x, y: CT + 0.045, z: CZF + 0.1, glow: 2.2 }); k.lamp(x, CT - 0.15, CZF + 0.5, 0xe8f0ff, 1.0, 6.5);
      const z = (CZF + WK) / 2, bad = x === -9.4;   // (one of the fittings under the tier is failing)
      B0('paint', 0xd8dcd8, 0.9, 0.06, 0.2, { x, y: SB - 0.03, z }); B0('plain', bad ? 0x5a5e58 : 0xf2f8f0, 0.84, 0.01, 0.14, { x, y: SB - 0.065, z, glow: bad ? 0 : 2.2 }); k.lamp(x, SB - 0.2, z, 0xe8f4ea, bad ? 0.4 : 1.0, 6);
      if (bad) BLK.tube({ x, y: SB - 0.072, z, w: 0.84, d: 0.14, floor: 0, pool: [2.8, 2.4], p: 0.34 }); else k.halo(x, SB - 0.08, z, 0xe0f0e4, 0.35, [1.0, 0.4]);
    }
    // high windows: the night through wired glass (and lit from outside, seen from the yard)
    for (const z of [-13.0, -9.0, -5.0]) { glow('winNight', BE - 0.13, 5.6, z, '-x', 1.6, 1.4, 0.55); glow('winLit', BE + 0.13, 5.6, z, '+x', 1.6, 1.4, 0.85); B0('paint', 0x2a2e32, 0.3, 0.08, 1.7, { x: BE, y: 4.86, z }); B0('paint', 0x2a2e32, 0.3, 0.08, 1.7, { x: BE, y: 6.34, z }); }
    for (const x of [-13.0, -9.0, -5.0, -1.0]) { glow('winNight', x, 7.0, -14.995, '+z', 1.3, 0.7, 0.5); B0('paint', 0x2a2e32, 1.4, 0.06, 0.04, { x, y: 6.63, z: -14.99 }); }
    // the bubble: the console under the glass, monitors, the CCTV wall, the key box, chairs
    { const { x0, x1, z0 } = BTH, xm = (x0 + x1) / 2;
      k.box(x0 - 0.08, 2.8, z0 - 0.08, x1 + 0.08, 2.95, BS, 'metal', { faces: 'yYxXz', tint: 0.5, step: 0.6 });
      k.floor(x0 + 0.075, z0 + 0.075, x1 - 0.075, BS - 0.1, 'tile', { y: 0.004, tint: [0.42, 0.44, 0.48], step: 0.5 });
      det.box('paint', 0x3a4048, 4.0, 0.76, 0.6, { x: xm, y: 0.38, z: -4.17, b: 0.01 }); det.box('plastic', 0x1c1e22, 4.04, 0.04, 0.66, { x: xm, y: 0.78, z: -4.17, b: 0.006 });
      k.solid(-10.42, 0, -4.5, -6.38, 0.8, -3.84);
      for (const [x, cell] of [[-9.7, 'roster'], [-8.4, 'doors'], [-7.1, 'quad']]) {
        det.box('plastic', 0x15171b, 0.62, 0.38, 0.05, { x, y: 1.02, z: -4.3, b: 0.008 }); B0('plastic', 0x22252a, 0.06, 0.2, 0.05, { x, y: 0.88, z: -4.32 });
        glow(cell, x, 1.02, -4.272, '+z', 0.56, 0.32, 0.95); k.lamp(x, 1.0, -3.9, 0x7aa8e0, 0.16, 2.0);
        B0('plastic', 0x2a2c30, 0.44, 0.02, 0.15, { x, y: 0.81, z: -3.98 });
      }
      B0('plastic', 0x22262a, 1.0, 0.03, 0.26, { x: xm, y: 0.84, z: -3.95, rx: -0.3 }); glow('doors', xm, 0.858, -3.95, 'up', 0.42, 0.22, 0.8, { rot: 0 });
      det.tube('steel', 0x2a2a2a, [[xm + 0.7, 0.8, -4.3], [xm + 0.72, 1.05, -4.2], [xm + 0.68, 1.15, -4.05]], 0.006, { seg: 4, n: 6 });   // the PA mic
      k.scatter(x0 + 0.3, -4.05, x1 - 0.3, -3.88, { mug: 2, book: 1, magazine: 1 }, 3, { y: 0.8, pad: 0.02 });
      // the CCTV wall
      det.box('plastic', 0x101214, 0.04, 0.84, 1.34, { x: x0 + 0.095, y: 1.72, z: -3.35, b: 0.006 });
      glow('quad', x0 + 0.118, 1.52, -3.04, '+x', 0.56, 0.32, 0.9);
      B0('steel', 0x3a3e44, 0.2, 0.04, 0.5, { x: x0 + 0.17, y: 1.0, z: -3.35 }); B0('plastic', 0x1a1a1a, 0.12, 0.06, 0.2, { x: x0 + 0.2, y: 1.05, z: -3.35 });   // a joystick shelf
      k.place('chair', -9.4, 0, -3.15, R(-0.3, 0.3)); k.place('chair', -7.3, 0, -3.25, R(-0.3, 0.3));
      det.box('paint', 0x4a5a4a, 0.85, 1.8, 0.42, { x: x0 + 0.52, y: 0.9, z: BS - 0.33, b: 0.01 }); B0('steel', 0xc8ccd0, 0.02, 0.24, 0.02, { x: x0 + 0.6, y: 1.05, z: BS - 0.535 }); k.solid(x0 + 0.08, 0, BS - 0.55, x0 + 0.95, 1.8, BS - 0.1);   // the locker
      B0('paint', 0x8a8a82, 0.5, 0.36, 0.06, { x: -7.2, y: 1.6, z: BS - 0.13 }); sign('keys', -7.2, 1.6, BS - 0.162, '-z', 0.46, 0.31);
      k.place('filecab', -6.62, 0, BS - 0.1, PI, { back: true });
      B0('paint', 0xe0e2e0, 0.3, 0.04, 1.2, { x: xm, y: 2.74, z: -3.3 }); B0('plain', 0xf4f8ff, 0.24, 0.01, 1.1, { x: xm, y: 2.715, z: -3.3, glow: 2 }); k.lamp(-9.4, 2.45, -3.3, 0xeef4ff, 0.45, 4.2).lamp(-7.2, 2.45, -3.0, 0xeef4ff, 0.45, 4.2);
      // glass, mullions, a pass tray
      panes.push({ x: xm, y: 1.7, z: z0, face: '+z', w: 4.0, h: 1.4 }); panes.push({ x: x1, y: 1.7, z: -3.5, face: '+x', w: 1.8, h: 1.4 });
      k.solid(-10.4, 1.0, z0 - 0.03, -6.4, 2.4, z0 + 0.03, { shadow: false }).clear = true; k.solid(x1 - 0.03, 1.0, -4.4, x1 + 0.03, 2.4, -2.6, { shadow: false }).clear = true;   // (clear: you see people through it)
      for (const x of [-9.4, -8.4, -7.4]) B0('steel', 0x3a4248, 0.06, 1.4, 0.07, { x, y: 1.7, z: z0 });
      B0('steel', 0x3a4248, 0.07, 1.4, 0.06, { x: x1, y: 1.7, z: -3.5 });
      B0('steel', 0x8a9298, 0.5, 0.03, 0.34, { x: -8.4, y: 1.0, z: z0 - 0.08 });
      // the door in from the corridor, open into the bubble
      B0('paint', 0x5a6670, 0.05, 2.05, 0.92, { x: -7.98, y: 1.03, z: BS - 0.58 }); B0('l_window', 0x6a7888, 0.055, 0.5, 0.22, { x: -7.98, y: 1.5, z: BS - 0.5 }); k.solid(-8.02, 0, BS - 1.05, -7.94, 2.05, BS - 0.1, { shadow: false });
      sign('sStaff', -8.42, 2.33, BS + 0.112, '+z', 0.8, 0.2); sign('sControl', xm, 2.45, z0 - 0.088, '-z', 0.9, 0.22);
      // the out-of-bounds zone round it
      fx.add('lit', 'redzone', xm, 0.004, z0 - 0.42, 'up', 4.8, 0.7, 0.95); fx.add('lit', 'redzone', x1 + 0.4, 0.004, -3.35, 'up', 2.5, 0.7, 0.95, { rot: HP });
      sign('oob', xm, 0.005, z0 - 1.05, 'up', 2.4, 0.6, 0.85);
    }
    // the day room: bolted-down tables, the TV up on the wall, phones, rules
    const roundTable = (x, z) => {
      det.lathe('steel', 0x9aa2a8, [[0, 0], [0.22, 0], [0.2, 0.03], [0.07, 0.06], [0.06, 0.72], [0, 0.72]], { seg: 12, x, y: 0, z });
      det.cyl('steel', 0xb0b8be, 0.55, 0.035, { x, y: 0.72, z, seg: 20 });
      for (let j = 0; j < 4; j++) {
        const a = PI / 4 + j * HP, sx = x + Math.cos(a) * 0.78, sz = z + Math.sin(a) * 0.78;
        det.cyl('steel', 0xa0a8ae, 0.17, 0.035, { x: sx, y: 0.43, z: sz, seg: 12 }); det.cyl('steel', 0x8a9298, 0.03, 0.43, { x: sx, y: 0, z: sz, seg: 6 });
        B0('steel', 0x8a9298, 0.74, 0.04, 0.05, { x: x + Math.cos(a) * 0.4, y: 0.1, z: z + Math.sin(a) * 0.4, ry: -a });
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.solid(x + sx * 0.5515 - 0.15, 0, z + sz * 0.5515 - 0.15, x + sx * 0.5515 + 0.15, 0.465, z + sz * 0.5515 + 0.15);
      k.solid(x - 0.46, 0.7, z - 0.46, x + 0.46, 0.755, z + 0.46); k.solid(x - 0.08, 0, z - 0.08, x + 0.08, 0.7, z + 0.08, { shadow: false });   // (room for knees under it)
      k.scatter(x - 0.36, z - 0.36, x + 0.36, z + 0.36, { game1: 1, magazine: 1, mug: 1, soda: 1, book: 1 }, 2, { y: 0.755, pad: 0.02 });
      k.decal('grime', x, 0, z, 'floor', 2.2, 2.2, R(0, 3), 0.4);
    };
    roundTable(-13.0, -8.5); roundTable(-13.0, -5.6); roundTable(-10.2, -8.0);
    B0('steel', 0x2a2c30, 0.5, 0.04, 0.62, { x: -14.75, y: 2.2, z: -7.1 }); for (const s of [-1, 1]) B0('steel', 0x2a2c30, 0.45, 0.04, 0.04, { x: -14.78, y: 2.0, z: -7.1 + s * 0.27, rz: -0.6 });
    k.solid(-15, 2.18, -7.41, -14.5, 2.22, -6.79, { shadow: false }); k.place('tv', -14.75, 2.22, -7.1, HP);
    for (const x of [-14.2, -13.4, -12.6]) {   // phones on the south wall
      B0('steel', 0x8a9096, 0.2, 0.32, 0.08, { x, y: 1.35, z: BS - 0.14 }); B0('plastic', 0x1a1a1a, 0.1, 0.12, 0.006, { x, y: 1.32, z: BS - 0.183 });
      if (x === -13.4) continue;   // (the middle one's receiver comes off its hook: prison_life.js)
      det.box('plastic', 0x141414, 0.05, 0.22, 0.06, { x: x + 0.13, y: 1.38, z: BS - 0.16, b: 0.015 });
      det.tube('chrome', 0xa8acb0, [[x + 0.07, 1.22, BS - 0.15], [x + 0.11, 1.02, BS - 0.21], [x + 0.14, 1.27, BS - 0.17]], 0.007, { seg: 4, n: 8 });
    }
    sign('phone', -13.4, 1.95, BS - 0.112, '-z', 0.66, 0.33); sign('count', -15 + 0.012, 2.25, -3.5, '+x', 1.2, 0.45); sign('rules', -15 + 0.012, 1.55, -9.4, '+x', 0.84, 0.56);
    sign('unit', -8.4, 4.1, BS - 0.112, '-z', 1.8, 0.675); sign('bigc', BE - 0.135, 5.4, -9.0, '-x', 2.6, 2.6, 0.95);
    fx.add('lit', 'clock', -4.6, 3.55, BS - 0.112, '-z', 0.42, 0.42);
    B0('paint', 0xd8b020, 14.7, 0.003, 0.08, { x: -7.65, y: 0.0015, z: CZF + 0.65 });   // the line in front of the cells
    k.decal('grime', -7.0, 0, -7.0, 'floor', 8.0, 5.0, 0, 0.35); k.decal('water', -3.6, 0, -9.8, 'floor', 1.2, 0.9, 1.2, 0.45); k.decal('oldblood', -2.6, 0, -8.8, 'floor', 1.0, 0.8, 0.5, 0.3); k.decal('crack', -9.0, 0, -6.4, 'floor', 1.4, 1.4, 0.4, 0.6);
    k.place('trashcan', -11.6, 0, -3.0, 0.2); k.place('trashcan', -1.0, 0, -9.6, 1.1);
    // damp coming down the walls, rust under the tier, years of feet
    for (const [x, y, w, h] of [[-4.0, 3.6, 1.8, 2.6], [-11.4, 5.0, 2.2, 2.4], [-0.6, 5.6, 1.2, 2.2]]) k.decal('damp', x, y, BS - 0.103, '-z', w, h, 0, 0.6);
    for (const [z, y, h] of [[-8.0, 5.6, 2.6], [-4.2, 4.6, 2.2], [-10.6, 1.0, 1.6]]) k.decal(h < 2 ? 'mould' : 'damp', -14.998, y, z, '+x', 1.6, h, 0, 0.6);
    for (const x of [-13.5, -10.6, -7.2, -4.4, -1.2]) k.decal('rustdrip', x, SB - 0.3, WK + 0.004, '+z', 0.5, 0.8, 0, 0.6);
    for (const x of [-12.9, -7.1, -1.9]) k.decal('mould', x, SB, (CZF + WK) / 2, 'ceil', 1.3, 1.0, x, 0.6);
    k.decal('water', -10.9, 0, -5.9, 'floor', 1.5, 1.1, 0.4, 0.55); k.decal('oldblood', -6.9, 0, -10.6, 'floor', 0.9, 0.6, 0.9, 0.4); k.decal('web', BE - 0.14, RF - 0.5, BS - 0.5, '-x', 0.9, 0.9, 0, 0.5); k.decal('web', -14.995, RF - 0.5, BS - 0.6, '+x', 0.9, 0.9, 0, 0.5);
    // the group release: a guarded red button on the bubble's console (and another on the SHU desk)
    BLK.button(k, -7.55, 0.8, -3.98, 'c', '+z'); sign('release', -7.55, 0.802, -3.83, 'up', 0.26, 0.065, 1);
    // the janitor's nook under the landing, and the landing up top
    { B0('canvas', 0xc8c0a8, 0.6, 0.55, 0.9, { x: 0.45, y: 0.55, z: -14.2 }); B0('steel', 0x8a9298, 0.64, 0.04, 0.94, { x: 0.45, y: 0.26, z: -14.2 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) det.cyl('rubber', 0x1a1a1a, 0.04, 0.03, { x: 0.45 + sx * 0.28, y: 0.04, z: -14.2 + sz * 0.4, rx: HP, c: true, seg: 8 });
      k.solid(0.13, 0, -14.67, 0.77, 0.83, -13.73);
      k.place('bucket', -0.0, 0, -12.3, 0.3); k.scatter(-0.2, -15.0, 1.0, -12.0, { bleach: 1, detergent: 1, trashcan: 1 }, 2, { pad: 0.08 });
      B0('paint', 0xe8e4d8, 0.4, 0.1, 0.01, { x: -0.2 + 0.2, y: 2.4, z: CZF + 0.004 }); sign('sJan', 0.45, 2.4, CZF + 0.012, '+z', 0.6, 0.15);
      k.bulb(0.45, -13.6, { top: SB, drop: 0.25, power: 0.9, radius: 4 });
      k.place('chair', 0.5, UP, -13.4, PI * 0.9); k.scatter(-0.2, -14.9, 1.0, -12.5, { book: 1, mug: 1 }, 1, { y: UP, pad: 0.1 });
      k.decal('grime', 0.45, 0, -13.6, 'floor', 1.4, 2.4, 0, 0.5);
    }

    // ================================================= THE CORRIDOR
    for (let x = -13.4; x < 15; x += 3.4) {
      // the one at the west end is failing, the one past the crash gate is dead: the corridor runs off into shadow both ways
      const bad = x < -13, dead = x > 12;
      B0('paint', 0xe0e2e0, 1.2, 0.05, 0.3, { x, y: LC - 0.025, z: -0.6 }); B0('plain', bad || dead ? 0x565a5e : 0xf4f8ff, 1.1, 0.01, 0.22, { x, y: LC - 0.055, z: -0.6, glow: bad || dead ? 0 : 2.1 });
      if (!dead) k.lamp(x, LC - 0.3, -0.6, 0xeef4ff, bad ? 0.3 : 0.9, 6.2);
      if (bad) BLK.tube({ x, y: LC - 0.062, z: -0.6, w: 1.1, d: 0.22, floor: 0, pool: [3.6, 2.7], p: 0.34 }); else if (!dead) k.halo(x, LC - 0.07, -0.6, 0xe6f0ff, 0.35, [1.2, 0.45]);
    }
    B0('paint', 0xd8b020, 29.8, 0.003, 0.07, { x: 0, y: 0.0015, z: -0.6 });
    sign('logo', 4.2, 2.35, BS + 0.112, '+z', 2.6, 0.49); sign('notice', -6.2, 1.6, CSW - 0.112, '-z', 0.85, 0.85); fx.add('lit', 'clock', -5.2, 2.55, BS + 0.112, '+z', 0.36, 0.36);
    sign('sBlock', -2.4, 2.66, BS + 0.112, '+z', 0.8, 0.2); sign('sYard', 8.0, 2.55, BS + 0.112, '+z', 0.8, 0.2);
    sign('sMess', -9.0, 2.55, CSW - 0.112, '-z', 0.8, 0.2); sign('sShowers', -2.6, 2.35, CSW - 0.112, '-z', 0.8, 0.2); sign('sShu', 4.1, 2.55, CSW - 0.112, '-z', 0.8, 0.2); sign('sVisit', 7.6, 2.35, CSW - 0.112, '-z', 0.8, 0.2);
    // the crash gate across the corridor (the gate's slid open behind the fixed bars)
    { const x = 11.2, z0 = BS + 0.1, z1 = CSW - 0.1, zo = -0.45;
      for (let z = z0 + 0.06; z < zo - 0.05; z += 0.12) det.cyl('steel', barTint, 0.014, 2.9, { x, y: 0, z, seg: 6, open: true });
      for (const y of [0.15, 1.1, 2.0]) B0('steel', barTint, 0.015, 0.06, zo - z0, { x, y, z: (z0 + zo) / 2 });
      B0('steel', 0x5a646c, 0.16, 0.3, z1 - z0, { x, y: LC - 0.15, z: (z0 + z1) / 2 }); B0('steel', barTint, 0.07, 2.9, 0.07, { x, y: 1.45, z: zo });
      for (let z = z0 + 0.1; z < z0 + 1.1; z += 0.12) det.cyl('steel', barTint, 0.013, 2.2, { x: x + 0.07, y: 0.05, z, seg: 6, open: true });
      for (const y of [0.12, 1.1, 2.2]) B0('steel', barTint, 0.015, 0.05, 1.1, { x: x + 0.07, y, z: z0 + 0.6 });
      k.solid(x - 0.05, 0, z0, x + 0.11, LC, zo + 0.04, { shadow: false }).walk = true; k.solid(x - 0.08, 2.3, zo, x + 0.08, LC, z1, { shadow: false }).walk = true;
    }
    // the sally port: a big steel door, closed; hazard stripes in front, an intercom, EXIT over it
    { const x = 14.98, z = -0.6;
      det.box('paint', 0x4a5248, 0.06, 2.6, 2.2, { x, y: 1.3, z, b: 0.01 }); for (const dz of [-0.55, 0.55]) B0('steel', 0x2a2e30, 0.07, 2.5, 0.04, { x: x - 0.01, y: 1.3, z: z + dz });
      B0('l_window', 0x5a6a7a, 0.065, 0.4, 0.3, { x: x - 0.005, y: 1.7, z: z - 0.5 }); B0('steel', 0x9aa0a6, 0.08, 0.3, 0.2, { x: x - 0.03, y: 1.3, z: z + 1.4 });
      for (let i = 0; i < 6; i++) det.box('l_hazard', 0xffffff, 0.4, 0.003, 2.2, { x: 14.7 - i * 0.0, y: 0.0015, z, b: 0 });
      sign('sSally', 14.988, 2.85, z, '-x', 0.8, 0.2); glow('exit', 14.988, 2.65, z + 1.4, '-x', 0.36, 0.14, 0.9); k.lamp(14.5, 2.5, z + 1.2, 0x40ff80, 0.3, 3.6);
    }
    k.place('extinguisher', 2.9, 0, CSW - 0.22, PI); B0('paint', 0xc8201a, 0.1, 0.14, 0.05, { x: 2.4, y: 1.4, z: CSW - 0.125 });
    // a water fountain and the holding bench (cuff rings on the wall)
    det.box('steel', 0xb8c0c6, 0.4, 0.3, 0.32, { x: -5.2, y: 0.85, z: CSW - 0.26, b: 0.01 }); B0('steel', 0x6a7076, 0.28, 0.01, 0.2, { x: -5.2, y: 1.0, z: CSW - 0.27 }); k.solid(-5.4, 0, CSW - 0.42, -5.0, 1.0, CSW - 0.1);
    { const x0 = 1.8, x1 = 4.6; B0('steel', 0x8a9298, x1 - x0, 0.05, 0.4, { x: (x0 + x1) / 2, y: 0.45, z: BS + 0.32 }); for (const x of [x0 + 0.15, x1 - 0.15]) B0('steel', 0x6a7278, 0.05, 0.45, 0.35, { x, y: 0.225, z: BS + 0.3 });
      for (let x = x0 + 0.4; x < x1; x += 0.7) det.torus('steel', 0xb0b4b8, 0.04, 0.007, { x, y: 0.72, z: BS + 0.13, rs: 4, ts: 10 });
      k.solid(x0, 0, BS + 0.1, x1, 0.47, BS + 0.52); }
    k.decal('grime', 0, 0, -0.6, 'floor', 28, 2.2, 0, 0.4);
    for (const [x, h, w] of [[-12.2, 1.9, 1.2], [-6.9, 1.5, 0.9], [0.2, 2.2, 1.4], [6.0, 1.7, 1.0], [12.6, 2.2, 1.5]]) k.decal('damp', x, LC - h / 2, BS + 0.103, '+z', w, h, 0, 0.6);
    for (const [x, h, w] of [[-13.6, 2.0, 1.4], [-4.3, 1.4, 0.8], [2.9, 1.8, 1.0], [9.4, 2.0, 1.2], [13.7, 2.0, 1.4]]) k.decal('damp', x, LC - h / 2, CSW - 0.103, '-z', w, h, 0, 0.6);
    for (const [x, z] of [[-11.8, -1.2], [-2.0, 0.2], [5.2, -0.9], [12.8, -0.3]]) k.decal('mould', x, LC, z, 'ceil', 1.5, 1.1, x, 0.6);
    k.decal('water', 12.9, 0, -0.1, 'floor', 1.5, 0.9, 0.3, 0.6); k.decal('water', -12.0, 0, -1.1, 'floor', 1.1, 0.7, 1.1, 0.5); k.decal('oldblood', 5.9, 0, -1.2, 'floor', 1.3, 0.5, 0.1, 0.35); k.decal('scorch', 9.6, 0, -1.2, 'floor', 0.8, 0.6, 0.3, 0.3); k.decal('water', -5.2, 0, 0.3, 'floor', 0.9, 0.6, 0, 0.5);
    k.place('trashcan', 10.4, 0, 0.45, 0.4);

    // ================================================= THE CHOW HALL AND KITCHEN
    const messTable = (x, z) => {
      const L = 2.2;
      det.box('steel', 0xb4bcc2, L, 0.04, 0.76, { x, y: 0.74, z, b: 0.006 });
      for (const s of [-1, 1]) { det.box('steel', 0xa4acb2, L, 0.04, 0.28, { x, y: 0.44, z: z + s * 0.62, b: 0.005 }); k.solid(x - L / 2 - 0.05, 0, z + s * 0.62 - 0.14, x + L / 2 + 0.05, 0.465, z + s * 0.62 + 0.14); }   // (a hand longer than it looks, so nobody squeezes along the ends and sticks)
      for (const sx of [-0.8, 0.8]) { B0('steel', 0x6a7278, 0.07, 0.05, 1.5, { x: x + sx, y: 0.025, z }); B0('steel', 0x6a7278, 0.07, 0.7, 0.07, { x: x + sx, y: 0.38, z }); B0('steel', 0x6a7278, 0.05, 0.05, 1.36, { x: x + sx, y: 0.4, z }); }
      k.solid(x - L / 2 - 0.05, 0.69, z - 0.38, x + L / 2 + 0.05, 0.76, z + 0.38); for (const sx of [-0.8, 0.8]) k.solid(x + sx - 0.04, 0, z - 0.1, x + sx + 0.04, 0.7, z + 0.1, { shadow: false });   // (room for knees under it)
      k.scatter(x - 1.0, z - 0.3, x + 1.0, z + 0.3, { plate: 3, mug: 2, soda: 1 }, 1 + Math.floor(R(0, 3)), { y: 0.76, pad: 0.03 });
    };
    for (const x of [-12.6, -9.4, -6.2]) for (const z of [3.2, 5.8, 8.4]) messTable(x, z);
    for (const x of [-12.6, -9.4, -6.2]) for (const z of [3.2, 5.8, 8.4]) {
      B0('paint', 0xe0e2e0, 0.6, 0.04, 1.2, { x, y: LC - 0.02, z }); B0('plain', 0xf4f6f0, 0.52, 0.01, 1.1, { x, y: LC - 0.045, z, glow: 2.0 });
      k.lamp(x, LC - 0.3, z, 0xf2f4ea, 1.05, 6.5); k.halo(x, LC - 0.06, z, 0xeef0e6, 0.32, [0.6, 1.2]);
    }
    // the serving line: steel counter in the kitchen hatch, steam wells, the tray rail, the sneeze guard
    { const x0 = -14.4, x1 = -6.4, xm = (x0 + x1) / 2, L = x1 - x0;
      det.box('steel', 0xc0c6cc, L, 0.05, 0.95, { x: xm, y: 0.945, z: KZ, b: 0.006 }); B0('steel', 0xa8b0b6, L, 0.86, 0.02, { x: xm, y: 0.45, z: KZ - 0.47 });
      k.solid(x0, 0, KZ - 0.5, x1, 0.97, KZ + 0.48);
      const food = [0x8a3a1a, 0xd8b030, 0xe8dcc0, 0x5a7a2a, 0xa86a3a, 0xc8a070];
      for (let i = 0; i < 6; i++) { const x = x0 + 0.7 + i * 1.3; B0('steel', 0x6a7076, 0.92, 0.03, 0.44, { x, y: 0.985, z: KZ + 0.1 }); B0('plain', food[i], 0.86, 0.006, 0.38, { x, y: 1.0, z: KZ + 0.1 }); det.tube('steel', 0xb8bcc0, [[x + 0.25, 1.0, KZ + 0.1], [x + 0.3, 1.12, KZ + 0.22], [x + 0.32, 1.2, KZ + 0.3]], 0.006, { seg: 4, n: 4 }); }
      for (const dz of [-0.6, -0.68]) det.rod('steel', 0xb8c0c6, 0.012, L, { x: xm, y: 0.88, z: KZ + dz, seg: 6 });
      for (let x = x0 + 0.3; x < x1; x += 1.6) B0('steel', 0x8a9298, 0.03, 0.06, 0.2, { x, y: 0.86, z: KZ - 0.58 });
      panes.push({ x: xm, y: 1.45, z: KZ - 0.25, face: '+z', w: L - 0.1, h: 0.4 }); for (let x = x0 + 0.05; x <= x1; x += L / 4) B0('steel', 0xa8b0b6, 0.03, 0.5, 0.03, { x, y: 1.22, z: KZ - 0.25 });
      B0('plain', 0xffa050, L - 0.2, 0.02, 0.08, { x: xm, y: 2.07, z: KZ + 0.1, glow: 1.6 }); k.lamp(-12.4, 1.75, KZ + 0.1, 0xffb070, 0.45, 3.2).lamp(-8.4, 1.75, KZ + 0.1, 0xffb070, 0.45, 3.2);
      // a tray cart at the start of the line
      B0('steel', 0x9aa2a8, 0.5, 0.9, 0.6, { x: -14.6, y: 0.45, z: 11.0 }); for (let i = 0; i < 8; i++) B0('plastic', 0x6a4a32, 0.46, 0.018, 0.34, { x: -14.6, y: 0.91 + i * 0.022, z: 11.0 }); k.solid(-14.85, 0, 10.7, -14.35, 1.08, 11.3);
      sign('menu', xm, 2.66, KZ - 0.112, '-z', 1.5, 1.0);
    }
    sign('mural', -14.988, 1.85, 5.2, '+x', 4.2, 2.1); sign('sMess', -9.0, 2.55, CSW + 0.112, '+z', 0.8, 0.2);
    fx.add('lit', 'clock', -12.6, 2.55, CSW + 0.112, '+z', 0.38, 0.38);
    det.sphere('plastic', 0x1a1c20, 0.08, { x: -4.45, y: LC - 0.02, z: 1.15, ws: 10, hs: 6, t1: HP * 1.2 });
    k.decal('grime', -9.4, 0, 6.0, 'floor', 10, 8, 0, 0.3); k.decal('water', -10.4, 0, 10.9, 'floor', 6.0, 0.9, 0, 0.4); k.decal('oil', -7.6, 0, 10.6, 'floor', 0.8, 0.6, 0.5, 0.35);
    k.place('trashcan', -14.4, 0, 9.6, 0.3); k.place('trashcan', -4.6, 0, 1.4, 1.0); k.place('bucket', -5.0, 0, 11.2, 0.4);
    // kitchen: ranges under a hood, the kettle, the prep table, shelves, a fridge, the pot sink
    { for (const x of [-14.0, -12.9, -11.8]) { det.box('steel', 0xb8bec4, 1.06, 0.86, 0.8, { x, y: 0.43, z: 14.55, b: 0.01 }); B0('iron', 0x1a1a1a, 0.96, 0.03, 0.7, { x, y: 0.875, z: 14.55 }); B0('steel', 0xd0d4d8, 0.9, 0.02, 0.02, { x, y: 0.7, z: 14.14 }); for (let i = 0; i < 4; i++) det.cyl('plastic', 0x1a1a1a, 0.02, 0.025, { x: x - 0.3 + i * 0.2, y: 0.78, z: 14.15, rx: HP, c: true, seg: 8 }); }
      k.solid(-14.55, 0, 14.15, -11.25, 0.9, 15);
      det.box('steel', 0xc4cacf, 3.6, 0.5, 1.0, { x: -12.9, y: 2.7, z: 14.5, b: 0.01 }); k.shade(-14.7, 2.45, 14.0, -11.1, 2.95, 15);
      det.lathe('steel', 0xc0c6cc, [[0, 0.35], [0.3, 0.37], [0.44, 0.55], [0.46, 0.95], [0.48, 0.97], [0, 0.97]], { seg: 16, x: -10.2, y: 0, z: 14.35 }); for (let i = 0; i < 3; i++) det.cyl('steel', 0x8a9298, 0.03, 0.4, { x: -10.2 + Math.cos(i * 2.1) * 0.3, y: 0, z: 14.35 + Math.sin(i * 2.1) * 0.3, seg: 6 });
      k.solid(-10.66, 0, 13.89, -9.74, 0.97, 14.81);
      det.box('steel', 0xc0c6cc, 2.4, 0.04, 0.75, { x: -7.8, y: 0.9, z: 13.3, b: 0.006 }); B0('steel', 0xa0a8ae, 2.3, 0.03, 0.65, { x: -7.8, y: 0.25, z: 13.3 }); for (const sx of [-1.15, 1.15]) for (const sz of [-0.33, 0.33]) det.cyl('steel', 0x9aa2a8, 0.02, 0.9, { x: -7.8 + sx, y: 0, z: 13.3 + sz, seg: 6 });
      k.solid(-9.0, 0.88, 12.92, -6.6, 0.92, 13.68); k.solid(-9.0, 0.23, 12.95, -6.6, 0.265, 13.65, { shadow: false });
      k.scatter(-8.9, 12.98, -6.7, 13.62, { pot: 1, pan: 2, plate: 2 }, 4, { y: 0.92, pad: 0.03 }); k.scatter(-8.9, 13.0, -6.7, 13.6, { bucket: 1, bleach: 1, detergent: 1 }, 2, { y: 0.265, pad: 0.03 });
      for (const z of [13.0, 14.3]) { const s = k.place('metalshelf', -15, 0, z, HP, { back: true }); k.fillShelf(s, { soup: 3, beans: 3, boxS: 1 }, 0.75, { levels: [1, 2, 3] }); k.fillShelf(s, { boxM: 2, boxS: 1 }, 0.8, { levels: [0, 4] }); }
      k.place('fridge', HE - 0.1, 0, 13.8, -HP, { back: true });
      det.box('steel', 0xbcc2c8, 1.8, 0.86, 0.65, { x: -6.7, y: 0.43, z: 14.62, b: 0.01 }); for (const x of [-7.15, -6.25]) { B0('steel', 0x4a5056, 0.7, 0.01, 0.45, { x, y: 0.865, z: 14.6 }); det.tube('chrome', 0xffffff, [[x, 0.87, 14.92], [x, 1.25, 14.92], [x, 1.28, 14.76], [x, 1.15, 14.68]], 0.012, { seg: 6, n: 10 }); }
      k.solid(-7.6, 0, 14.29, -5.8, 0.87, 15);
      for (const x of [-13.0, -9.6, -6.2]) { B0('paint', 0xe0e2e0, 0.6, 0.04, 1.2, { x, y: LC - 0.02, z: 13.5, ry: HP }); B0('plain', 0xf4f6f0, 0.52, 0.01, 1.1, { x, y: LC - 0.045, z: 13.5, ry: HP, glow: 1.9 }); k.lamp(x, LC - 0.3, 13.5, 0xf4f2e6, 0.9, 5.5); }
      k.decal('oil', -12.9, 0, 13.8, 'floor', 1.6, 0.8, 0, 0.5); k.decal('drain', -9.0, 0, 14.4, 'floor', 0.4, 0.4); k.decal('water', -6.8, 0, 13.9, 'floor', 1.4, 0.8, 0, 0.5); k.decal('grime', -10, 0, 13.5, 'floor', 9, 3, 0, 0.4);
      sign('sKitchen', -5.2, 2.35, KZ - 0.112, '-z', 0.8, 0.2);
    }

    // ================================================= THE SHOWERS
    { // the wash-up: steel sinks and steel mirrors along the corridor wall, a bench, towels on hooks
      for (const x of [-1.3, -0.2, 0.9]) { det.box('steel', 0xc0c6cc, 0.5, 0.15, 0.4, { x, y: 0.85, z: CSW + 0.3, b: 0.01 }); B0('steel', 0x4a5056, 0.36, 0.01, 0.26, { x, y: 0.926, z: CSW + 0.32 }); B0('chrome', 0xd8dce0, 0.05, 0.05, 0.05, { x, y: 0.98, z: CSW + 0.14 }); B0('chrome', 0xe8ecf0, 0.42, 0.52, 0.01, { x, y: 1.55, z: CSW + 0.106 }); k.solid(x - 0.25, 0.7, CSW + 0.1, x + 0.25, 0.93, CSW + 0.5); }
      B0('wood2', 0xb08050, 4.4, 0.05, 0.34, { x: -1.3, y: 0.45, z: 3.05 }); for (const x of [-3.3, -1.3, 0.7]) B0('steel', 0x8a9298, 0.05, 0.43, 0.3, { x, y: 0.215, z: 3.05 }); k.solid(-3.5, 0, 2.88, 0.9, 0.475, 3.22);
      for (let x = -3.4; x < 1.4; x += 0.6) { det.cyl('chrome', 0xd0d4d8, 0.012, 0.06, { x, y: 1.3, z: 3.3, rx: HP, c: true, seg: 6 }); if (k.r() < 0.6) B0('fabric', k.pick([0xe8e4dc, 0xd8d0c0, 0xc8a070]), 0.34, 0.5, 0.02, { x, y: 1.06, z: 3.305 }); }
      const head = (x, z, nx, nz) => {
        const ax = Math.abs(nx) > 0.5;
        det.rod('chrome', 0xd8dce0, 0.014, 0.24, { x: x + nx * 0.12, y: 2.05, z: z + nz * 0.12, ry: ax ? 0 : HP });
        det.lathe('chrome', 0xd0d4d8, [[0, 0], [0.065, 0], [0.075, 0.02], [0.03, 0.07], [0, 0.07]], { seg: 10, x: x + nx * 0.25, y: 1.98, z: z + nz * 0.25 });
        B0('chrome', 0xc8ccd0, ax ? 0.025 : 0.09, 0.09, ax ? 0.09 : 0.025, { x: x + nx * 0.012, y: 1.2, z: z + nz * 0.012 });
        B0('steel', 0xb0b6bc, ax ? 0.08 : 0.16, 0.02, ax ? 0.16 : 0.08, { x: x + nx * 0.04, y: 1.05, z: z + nz * 0.04 });
        k.decal('rustdrip', x + nx * 0.003, 1.55, z + nz * 0.003, nx > 0.5 ? '+x' : nx < -0.5 ? '-x' : nz > 0.5 ? '+z' : '-z', 0.35, 0.8, 0, 0.55);
        k.decal('water', x + nx * 0.7, 0, z + nz * 0.7, 'floor', 1.2, 1.0, k.r() * 3, 0.55);
      };
      for (const z of [4.4, 5.6, 6.8, 8.0]) head(HE + 0.1, z, 1, 0);
      for (const z of [4.8, 6.2, 7.6]) head(PX0 - 0.1, z, -1, 0);
      for (const x of [-2.6, -1.2, 0.2, 1.6]) head(x, SN - 0.1, 0, -1);
      for (const x of [-2.4, -0.2, 2.0]) k.decal('drain', x, 0, 6.2, 'floor', 0.4, 0.4);
      for (const [x, y, z, f] of [[HE + 0.1, 0.2, 3.6, '+x'], [HE + 0.1, 0.25, 8.85, '+x'], [PX0 - 0.1, 0.2, 8.8, '-x'], [1.0, 0.3, SN - 0.1, '-z'], [-3.5, 3.1, 8.7, 'ceil']]) k.decal(f === 'ceil' ? 'mould' : 'mould', x, f === 'ceil' ? LC : y, z, f, 0.6, 0.5, k.r() * 3, 0.6);
      k.decal('grime', -0.3, 0, 6.2, 'floor', 7.0, 5.4, 0, 0.45); k.decal('oldblood', -3.0, 0, 7.4, 'floor', 1.2, 0.9, 0.7, 0.55); k.decal('hand', HE + 0.1, 1.1, 7.3, '+x', 0.3, 0.35, 0.3, 0.55);
      sign('graffiti', -1.2, 1.05, 3.48, '+z', 1.6, 0.4, 0.85);
      for (const [x, z, on] of [[-2.2, 6.2, true], [1.6, 6.2, true], [-1.0, 2.0, true], [0.4, 8.2, false]]) {
        det.box('plastic', 0xdedcd0, 0.3, 0.08, 0.6, { x, y: LC - 0.04, z, b: 0.02 }); B0('plain', on ? 0xeef6f0 : 0x6a6e68, 0.24, 0.01, 0.52, { x, y: LC - 0.085, z, glow: on ? 1.7 : 0 });
        if (!on) { k.lamp(x, LC - 0.35, z, 0xe0f0e8, 0.25, 4.5); BLK.tube({ x, y: LC - 0.092, z, w: 0.24, d: 0.52, floor: 0, pool: [2.6, 2.6], p: 0.26 }); }
        if (on) { k.lamp(x, LC - 0.35, z, 0xe8f4ee, 0.85, 5.5); k.halo(x, LC - 0.1, z, 0xe0f0e8, 0.3, [0.4, 0.7]); }
      }
      k.place('bucket', 2.8, 0, 2.0, 0.2); k.place('bleach', 3.0, 0, 1.6, 1.2);
      det.box('plastic', 0xf2c21a, 0.3, 0.6, 0.02, { x: -2.0, y: 0.3, z: 1.6, rx: 0.18, b: 0.005 }); det.box('plastic', 0xf2c21a, 0.3, 0.6, 0.02, { x: -2.0, y: 0.3, z: 1.8, rx: -0.18, b: 0.005 });   // the wet floor sign
      sign('wet', -2.0, 0.34, 1.585, '-z', 0.24, 0.24, 1, { rot: 0 });
    }

    // ================================================= THE PASSAGE TO THE SHU
    { B0('steel', barTint, PX1 - PX0 - 0.2, 0.2, 0.1, { x: (PX0 + PX1) / 2, y: 2.4, z: 8.4 });
      for (let z = 7.35; z < 8.35; z += 0.12) det.cyl('steel', barTint, 0.013, 2.2, { x: PX1 - 0.16, y: 0.05, z, seg: 6, open: true });
      for (const y of [0.12, 1.1, 2.2]) B0('steel', barTint, 0.015, 0.05, 1.05, { x: PX1 - 0.16, y, z: 7.85 });
      k.solid(PX1 - 0.2, 0, 7.3, PX1 - 0.1, 2.3, 8.4, { shadow: false });
      for (const z of [2.8, 6.4]) { det.box('plastic', 0xdedcd0, 0.3, 0.08, 0.6, { x: 4.1, y: LC - 0.04, z, b: 0.02 }); B0('plain', 0xeef6f0, 0.24, 0.01, 0.52, { x: 4.1, y: LC - 0.085, z, glow: 1.6 }); k.lamp(4.1, LC - 0.35, z, 0xe8f0ee, 0.7, 5); }
      sign('shuRules', PX1 - 0.112, 1.7, 5.0, '-x', 0.8, 0.2); k.decal('grime', 4.1, 0, 5.0, 'floor', 1.4, 8.0, 0, 0.45);
    }

    // ================================================= VISITATION
    { const x0 = 4.95, x1 = 12.75, xm = (x0 + x1) / 2, L = x1 - x0, nb = 7, bw = L / nb;
      for (const s of [-1, 1]) det.box('plastic', 0x6a5a4a, L, 0.04, 0.4, { x: xm, y: 0.8, z: VZ + s * 0.3, b: 0.006 });
      k.solid(x0, 0, VZ - 0.52, x1, 0.82, VZ + 0.52);
      panes.push({ x: xm, y: 1.59, z: VZ, face: '+z', w: L, h: 1.62 }); k.solid(x0, 0.78, VZ - 0.03, x1, 2.4, VZ + 0.03, { shadow: false }).clear = true;
      for (let j = 0; j <= nb; j++) {
        const x = x0 + j * bw; B0('paint', 0x7a8aa0, 0.05, 1.12, 1.3, { x, y: 1.34, z: VZ }); k.solid(x - 0.03, 0.78, VZ - 0.65, x + 0.03, 1.9, VZ + 0.65, { shadow: false });
        if (j === nb) continue;
        const c = x + bw / 2;
        for (const s of [-1, 1]) {
          const z = VZ + s * 0.42;
          B0('steel', 0x8a9096, 0.05, 0.24, 0.13, { x: x + 0.05, y: 1.36, z }); det.box('plastic', 0x141414, 0.05, 0.22, 0.06, { x: x + 0.085, y: 1.38, z: z + s * 0.05, b: 0.015 });
          det.tube('chrome', 0xa8acb0, [[x + 0.06, 1.24, z - s * 0.03], [x + 0.12, 1.06, z], [x + 0.09, 1.28, z + s * 0.05]], 0.006, { seg: 4, n: 8 });
          const sz = VZ + s * 1.05; det.cyl('steel', 0xa0a8ae, 0.17, 0.035, { x: c, y: 0.44, z: sz, seg: 12 }); det.cyl('steel', 0x8a9298, 0.03, 0.44, { x: c, y: 0, z: sz, seg: 6 }); k.solid(c - 0.17, 0, sz - 0.17, c + 0.17, 0.475, sz + 0.17);
        }
      }
      sign('recorded', 8.85, 2.78, VZ - 0.112, '-z', 0.8, 0.4); sign('contact', 8.85, 2.78, VZ + 0.112, '+z', 0.8, 0.4); sign('sVisit', 7.6, 2.35, CSW + 0.112, '+z', 0.8, 0.2);
      // the visitors' side: a vending machine, lockers, the way in (locked), chairs
      det.box('paint', 0x2a2e34, 0.85, 1.85, 0.9, { x: 14.53, y: 0.925, z: 7.9, b: 0.01 }); glow('vend', 14.1, 1.0, 7.9, '-x', 0.62, 1.5, 0.85); k.lamp(13.6, 1.1, 7.9, 0xffa0a0, 0.3, 2.5); k.solid(14.1, 0, 7.45, 15, 1.85, 8.35);
      for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) B0('paint', [0x6a7a8a, 0x5a6a7a][(i + j) % 2], 0.28, 0.28, 0.02, { x: 6.2 + i * 0.3, y: 0.5 + j * 0.3, z: SN - 0.32 });
      B0('paint', 0x4a5a6a, 3.65, 1.25, 0.3, { x: 7.85, y: 0.98, z: SN - 0.16 }); k.solid(6.0, 0, SN - 0.33, 9.7, 1.6, SN);
      det.box('paint', 0x5a6670, 0.06, 2.05, 0.95, { x: 14.97, y: 1.03, z: 6.0, b: 0.006 }); B0('steel', 0xc8ccd0, 0.06, 0.05, 0.8, { x: 14.92, y: 1.0, z: 6.0 }); glow('exit', 14.988, 2.35, 6.0, '-x', 0.36, 0.14, 0.9);
      k.scatter(6.0, 6.2, 12.4, 8.4, { chair: 1 }, 4, { pad: 0.2 });
      for (const [x, z] of [[7.0, 2.6], [11.0, 2.6], [7.0, 7.0], [11.0, 7.0]]) { B0('paint', 0xe0e2e0, 0.6, 0.04, 1.2, { x, y: LC - 0.02, z, ry: HP }); B0('plain', 0xf4f6f0, 0.52, 0.01, 1.1, { x, y: LC - 0.045, z, ry: HP, glow: 1.9 }); k.lamp(x, LC - 0.3, z, 0xf2f4ee, 0.95, 6); k.halo(x, LC - 0.06, z, 0xeef0e6, 0.3, [1.2, 0.6]); }
      k.decal('grime', 8.8, 0, 3.0, 'floor', 8.0, 3.4, 0, 0.35); k.decal('grime', 9.0, 0, 7.0, 'floor', 8.0, 3.4, 0, 0.3);
      k.place('trashcan', 13.6, 0, 1.5, 0.6);
    }

    // ================================================= THE SHU (the hole)
    { SHUC.forEach((c, i) => {
        const x0 = -4 + i * SW + 0.1, x1 = -4 + (i + 1) * SW - 0.1, xm = (x0 + x1) / 2, zf = SS + 0.1, zb = 15;
        // the door: solid steel on an outside track, a barred hatch at eye level, the cuff port, a big lock (prison_block.js)
        B0('steel', 0x4a5258, 2.14, 0.08, 0.09, { x: c + 0.53, y: 2.2, z: SS - 0.16 }); B0('steel', 0x3a4044, 2.14, 0.03, 0.05, { x: c + 0.53, y: 0.015, z: SS - 0.15 });
        BLK.hole({ name: 'S-' + (i + 1), c, x0, x1, open: OPEN2[i], lock: [c - 0.62, 1.15, SS - 0.13],
          boxes: [[-0.5, 0, 0.5, 1.4], [-0.5, 1.8, 0.5, 2.14], [-0.5, 1.4, -0.24, 1.8], [0.24, 1.4, 0.5, 1.8], [-0.24, 1.4, 0.24, 1.8]].map(([a0, b0, a1, b1], j) => { const q = k.solid(c + a0, b0, SS - 0.19, c + a1, b1, SS - 0.11, { shadow: false }); q.walk = j === 4; return q; }) });
        B0('paint', 0x2a2e32, 0.14, 0.28, 0.07, { x: c - 0.62, y: 1.15, z: SS - 0.135 });
        B0('paint', 0xd8d4c8, 0.34, 0.17, 0.01, { x: c, y: 2.42, z: SS - 0.104 }); sign('nums', c, 2.42, SS - 0.112, '-z', 0.3, 0.14, 1, { uv: [(10 + i) / 14, 0, (11 + i) / 14, 1] });
        // inside: a concrete bed, the toilet, a slit of a window, marks on the walls
        k.box(x0, 0, 13.0, x0 + 0.8, 0.45, zb, 'concrete', { faces: 'XYz', tint: 0.55, step: 0.5 });
        if (i !== 1) det.box('vinyl', 0x4a5a6a, 0.72, 0.07, 1.9, { x: x0 + 0.4, y: 0.485, z: 14.0, b: 0.02 });
        toilet(x1 - 0.36, zb, -1, 0);
        glow('slit', xm + 0.2, 2.2, zb - 0.006, '-z', 0.14, 0.8, 0.55);
        for (const [dx, y] of [[0.3, 1.3], [0.9, 0.7]]) k.decal('tally', x0 + 0.002, y, 12.4 + dx, '+x', 0.3, 0.3, k.r() - 0.5, 0.75);
        k.decal(k.pick(['damp', 'grime', 'mould']), xm, 0, 13.1, 'floor', 2.6, 3.0, k.r() * 3, 0.5); k.decal('damp', xm + 0.9, 1.0, zb - 0.004, '-z', 1.3, 1.8, 0, 0.6); k.decal('rustdrip', x1 - 0.004, 1.7, 13.6, '-x', 0.5, 1.2, 0, 0.5);
        if (i === 1) { k.decal('oldblood', xm + 0.3, 0, 12.8, 'floor', 1.2, 1.0, 0.4, 0.6); k.decal('hand', x1 - 0.002, 1.2, 12.6, '-x', 0.3, 0.35, 0.2, 0.6); k.decal('hand', x1 - 0.002, 0.9, 12.9, '-x', 0.3, 0.35, -0.3, 0.5); }
        if (i === 3) k.decal('scorch', x0 + 0.002, 1.4, 12.3, '+x', 0.6, 0.8, 0, 0.5);
        k.decal('web', x0 + 0.01, LC - 0.2, zb - 0.2, '+x', 0.5, 0.5, 0, 0.5);
        det.box('plastic', 0x2a2c2e, 0.3, 0.08, 0.3, { x: xm, y: LC - 0.04, z: 13.2, b: 0.02 }); B0('plain', LIT2[i] ? 0xe8f0e8 : 0x6a6e6a, 0.22, 0.01, 0.22, { x: xm, y: LC - 0.085, z: 13.2, glow: LIT2[i] ? 1.6 : 0 });
        for (const s of [-1, 1]) det.torus('steel', 0x3a3e40, 0.13, 0.006, { x: xm + s * 0.07, y: LC - 0.12, z: 13.2, ry: HP, rs: 3, ts: 10, arc: PI });
        k.lamp(xm, LC - 0.35, 13.0, 0xdceade, LIT2[i] ? 0.75 : 0.2, 4.8);   // (the dark ones get a little from the slit of a window)
        if (k.r() < 0.6) k.scatter(x0 + 0.1, 13.2, x0 + 0.7, 14.8, { bible: 1, book: 1 }, 1, { y: 0.52, pad: 0.02 });
      });
      // the corridor's lights (one's gone), the guard's desk at the end, the restraint chair
      for (const [x, on] of [[-2.0, true], [2.5, true], [7.0, false], [11.5, true]]) {
        det.box('plastic', 0x2a2c2e, 0.3, 0.08, 0.6, { x, y: LC - 0.04, z: 10.1, b: 0.02, ry: HP }); B0('plain', on ? 0xe8f0ee : 0x5a5e5a, 0.24, 0.01, 0.52, { x, y: LC - 0.085, z: 10.1, ry: HP, glow: on ? 1.5 : 0 });
        k.lamp(x, LC - 0.35, 10.1, 0xdce8e4, on ? 0.95 : 0.28, 6); if (on) k.halo(x, LC - 0.1, 10.1, 0xd0e0dc, 0.25, [0.7, 0.4]); else BLK.tube({ x, y: LC - 0.092, z: 10.1, w: 0.52, d: 0.24, floor: 0, pool: [3.0, 2.3], p: 0.28 });
      }
      det.box('paint', 0x4a4e52, 2.0, 0.74, 0.75, { x: 13.4, y: 0.37, z: 14.55, b: 0.01 }); det.box('plastic', 0x2a2420, 2.04, 0.04, 0.8, { x: 13.4, y: 0.76, z: 14.55, b: 0.006 }); k.solid(12.38, 0, 14.15, 14.42, 0.78, 15);
      det.box('plastic', 0x15171b, 0.5, 0.34, 0.05, { x: 13.6, y: 1.0, z: 14.8, b: 0.006 }); glow('shumon', 13.6, 1.0, 14.772, '-z', 0.46, 0.28, 0.9); k.lamp(13.6, 1.0, 14.3, 0x9ac0e0, 0.18, 2);
      k.scatter(12.5, 14.2, 13.2, 14.9, { book: 1, mug: 1, radio: 1 }, 2, { y: 0.78, pad: 0.02 }); k.place('chair', 13.4, 0, 13.7, PI + R(-0.2, 0.2));
      det.lathe('plastic', 0x2a2a20, [[0, 0], [0.12, 0], [0.13, 0.03], [0.03, 0.06], [0.025, 0.32], [0.06, 0.34], [0, 0.34]], { seg: 10, x: 12.7, y: 0.78, z: 14.7 }); det.lathe('paint', 0x2a5a3a, [[0, 0.3], [0.13, 0.2], [0.14, 0.18], [0, 0.26]], { seg: 12, x: 12.7, y: 0.78, z: 14.7 }); k.lamp(12.7, 1.0, 14.5, 0xffd8a0, 0.45, 3.5);
      // the restraint chair: a heavy seat, straps across it
      { const x = 12.6, z = 12.3;
        det.box('vinyl', 0x1c1c1e, 0.62, 0.12, 0.6, { x, y: 0.46, z, b: 0.03 }); det.box('vinyl', 0x1c1c1e, 0.62, 0.95, 0.12, { x: x + 0.3, y: 0.98, z, ry: HP, b: 0.03 });
        B0('paint', 0x2a2c2e, 0.7, 0.4, 0.62, { x, y: 0.2, z }); for (const s of [-1, 1]) det.box('vinyl', 0x1c1c1e, 0.5, 0.08, 0.1, { x, y: 0.72, z: z + s * 0.32, b: 0.02 });
        for (const [y, w] of [[0.55, 0.64], [1.05, 0.64], [1.3, 0.64]]) B0('rubber', 0x2a2420, 0.05, 0.06, w, { x: y > 1 ? x + 0.23 : x - 0.05, y, z });
        for (const s of [-1, 1]) B0('rubber', 0x2a2420, 0.1, 0.05, 0.1, { x: x - 0.3, y: 0.15, z: z + s * 0.15 });
        k.solid(x - 0.35, 0, z - 0.36, x + 0.38, 0.55, z + 0.36); k.solid(x + 0.22, 0.5, z - 0.32, x + 0.38, 1.45, z + 0.32);
      }
      const sh = k.place('metalshelf', 15, 0, 12.6, -HP, { back: true });
      for (const L of sh.levels.slice(1, 4)) for (let n = 0; n < 3; n++) for (let m = 0; m < 1 + (n % 2); m++) B0('fabric', 0xd8641a, 0.3, 0.07, 0.34, { x: (L.x0 + L.x1) / 2, y: L.y + 0.035 + m * 0.07, z: L.z0 + 0.2 + n * 0.4 });
      sign('shuRules', 4.15, 2.3, SS - 0.112, '-z', 0.8, 0.2); BLK.button(k, 14.05, 0.78, 14.32, 'shu', '+z'); sign('release', 14.05, 0.784, 14.17, 'up', 0.26, 0.065, 1, { rot: PI }); sign('sShu', PX1 + 0.4, 2.5, SN + 0.112, '+z', 0.8, 0.2);
      k.decal('grime', 5.5, 0, 10.2, 'floor', 19, 2.2, 0, 0.45); k.decal('water', 7.0, 0, 10.0, 'floor', 1.4, 1.0, 0.6, 0.5); for (const [x, w] of [[-0.2, 1.4], [5.0, 1.0], [8.4, 1.6]]) k.decal('damp', x, 2.2, SN + 0.104, '+z', w, 1.9, 0, 0.6); k.decal('mould', 3.6, LC, 10.3, 'ceil', 1.6, 1.1, 1, 0.6); k.decal('hand', 1.1, 1.2, SS - 0.104, '-z', 0.3, 0.34, 0.3, 0.45); k.decal('crack', 1.0, 0, 10.6, 'floor', 1.2, 1.2, 1.2, 0.6);
    }

    // ================================================= THE YARD
    { // the fence: chain-link 1 m inside the walls, posts with arms leaning out, coils of razor wire
      const FH = 3.4;
      const coil = (x0, z0, x1, z1, y, R0 = 0.28, sp = 0.2) => {
        const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / sp)), ux = (x1 - x0) / L, uz = (z1 - z0) / L, yaw = Math.atan2(ux, uz);
        for (let i = 0; i <= n; i++) { const t = i / n; det.torus('galv', 0xb8bcc0, R0 * (0.9 + 0.2 * k.r()), 0.0055, { x: x0 + (x1 - x0) * t, y: y + (k.r() - 0.5) * 0.04, z: z0 + (z1 - z0) * t, ry: yaw + (i % 2 ? 0.32 : -0.32), rs: 3, ts: 10 }); }
      };
      const run = (x0, z0, x1, z1, ox, oz) => {
        wire.add(x0, z0, x1, z1, 0.03, FH);
        const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2.5));
        for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; det.cyl('galv', 0xb8bcc0, 0.035, FH + 0.05, { x, y: 0, z, seg: 7 }); B0('galv', 0xb8bcc0, 0.04, 0.6, 0.04, { x: x + ox * 0.2, y: FH + 0.26, z: z + oz * 0.2, rx: oz * 0.75, rz: -ox * 0.75 }); }
        det.tube('galv', 0xb8bcc0, [[x0, FH, z0], [x1, FH, z1]], 0.02, { seg: 5, n: 2 });
        coil(x0, z0, x1, z1, FH + 0.32, 0.28); coil(x0 + ox * 0.36, z0 + oz * 0.36, x1 + ox * 0.36, z1 + oz * 0.36, FH + 0.12, 0.22, 0.24);
        k.solid(Math.min(x0, x1) - 0.04, 0, Math.min(z0, z1) - 0.04, Math.max(x0, x1) + 0.04, FH + 0.5, Math.max(z0, z1) + 0.04);
      };
      run(BE + 0.15, FZ, FXL, FZ, 0, -1); run(FXL, FZ, FXL, BS - 0.12, 1, 0);
      coil(BE + 0.3, -15.1, 15.1, -15.1, 6.42, 0.3, 0.24); coil(15.1, -15.1, 15.1, BS - 0.1, 6.42, 0.3, 0.24);   // and along the wall tops
      for (const x of [5.2, 11.0]) { B0('paint', 0xf4f2ea, 0.02, 0.01, 0.01, { x, y: 1.7, z: FZ + 0.03 }); }
      sign('warn', 6.5, 1.75, FZ + 0.04, '+z', 1.4, 0.26); sign('razor', FXL - 0.04, 1.75, -6.5, '-x', 0.8, 0.3); sign('razor', 11.6, 1.75, FZ + 0.04, '+z', 0.8, 0.3);
      // the red line, a metre in from the fence, and OUT OF BOUNDS on it
      B0('paint', 0xb02018, FXL - 1.0 - BE - 0.2, 0.003, 0.1, { x: (BE + 0.2 + FXL - 1.0) / 2, y: 0.0015, z: FZ + 1.0 }); B0('paint', 0xb02018, 0.1, 0.003, (BS - 0.2) - (FZ + 1.0), { x: FXL - 1.0, y: 0.0015, z: (FZ + 1.0 + BS - 0.2) / 2 });
      for (const x of [3.6, 10.4]) sign('oob', x, 0.005, FZ + 0.55, 'up', 1.5, 0.38, 0.75, { rot: PI });
      sign('oob', FXL - 0.55, 0.005, -6.0, 'up', 1.5, 0.38, 0.75, { rot: -HP });
      // the court and the hoop
      fx.add('lit', 'court', 5.8, 0.004, -10.4, 'up', 7.6, 6.3, 0.95);
      { const x = 5.8, z = -13.7, col = 0x2a4a7a;
        det.cyl('paint', col, 0.075, 3.05, { x, y: 0, z, seg: 10 }); det.cyl('paint', col, 0.11, 0.25, { x, y: 0, z, seg: 10 });
        B0('paint', col, 0.08, 0.08, 0.5, { x, y: 3.0, z: z + 0.25 }); B0('paint', col, 0.06, 0.4, 0.06, { x, y: 3.2, z: z + 0.48 });
        det.box('paint', 0xe8e8e4, 1.5, 1.0, 0.04, { x, y: 3.3, z: z + 0.52, b: 0.01 }); sign('board', x, 3.3, z + 0.545, '+z', 1.46, 0.96);
        det.torus('paint', 0xe05010, 0.23, 0.01, { x, y: 3.0, z: z + 0.8, rx: HP, rs: 4, ts: 16 }); B0('paint', 0xe05010, 0.12, 0.02, 0.08, { x, y: 3.0, z: z + 0.56 });
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, rx = Math.cos(a), rz = Math.sin(a); det.tube('steel', 0xa8acb0, [[x + rx * 0.22, 3.0, z + 0.8 + rz * 0.22], [x + rx * 0.16, 2.8, z + 0.8 + rz * 0.16], [x + rx * 0.13, 2.62, z + 0.8 + rz * 0.13]], 0.004, { seg: 3, n: 4 }); }
        k.solid(x - 0.08, 0, z - 0.08, x + 0.08, 3.05, z + 0.08); k.solid(x - 0.75, 2.8, z + 0.49, x + 0.75, 3.8, z + 0.56, { shadow: false });
      }
      k.place('ball', 4.6, 0, -9.0, 0); k.place('ball', 8.9, 0, -7.6, 1);
      // bleachers by the court
      { const x0 = 2.2, x1 = 6.2, xm = (x0 + x1) / 2;
        [[0.28, -6.9, -6.55], [0.56, -6.55, -6.2], [0.84, -6.2, -5.85], [1.12, -5.85, -5.5]].forEach(([y, za, zb], i) => {
          det.box(i % 2 ? 'steel' : 'tread', i % 2 ? 0xb8bcc0 : 0x8a9096, x1 - x0, 0.04, zb - za, { x: xm, y: y - 0.02, z: (za + zb) / 2, b: 0.004 });
          k.solid(x0, y - 0.05, za, x1, y, zb); });
        for (const x of [x0 + 0.1, xm, x1 - 0.1]) { B0('steel', 0x6a7278, 0.05, 1.15, 0.05, { x, y: 0.56, z: -5.52 }); B0('steel', 0x6a7278, 0.05, 0.05, 1.5, { x, y: 0.55, z: -6.2, rx: -0.64 }); }
        k.solid(x0, 0, -6.9, x1, 0.25, -6.55);
      }
      // the iron pile: a rubber mat, a bench press, a squat rack, plates and dumbbells
      { B0('rubber', 0x4a4c4e, 3.2, 0.02, 5.4, { x: 12.2, y: 0.01, z: -10.8 });
        const bar = (x, y, z, along = 'x') => { det.rod('chrome', 0xc8ccd0, 0.014, 2.0, { x, y, z, ry: along === 'x' ? 0 : HP, seg: 8 }); for (const s of [-1, 1]) for (const [d, r] of [[0.72, 0.22], [0.78, 0.22], [0.84, 0.16]]) det.cyl('rubber', 0x34363a, r, 0.045, { x: along === 'x' ? x + s * d : x, y, z: along === 'x' ? z : z + s * d, rz: along === 'x' ? HP : 0, rx: along === 'x' ? 0 : HP, c: true, seg: 14 }); };
        { const x = 12.2, z = -12.0; det.box('vinyl', 0x8a3a30, 0.3, 0.08, 1.2, { x, y: 0.46, z, b: 0.02 }); B0('steel', 0x7a8088, 0.06, 0.42, 1.1, { x, y: 0.21, z }); for (const s of [-1, 1]) { B0('steel', 0x7a8088, 0.06, 1.15, 0.06, { x: x + s * 0.55, y: 0.575, z: z - 0.5 }); B0('steel', 0x7a8088, 0.4, 0.06, 0.06, { x: x + s * 0.55, y: 0.03, z: z - 0.5 }); }   /* (its bar: prison_life.js) */ k.solid(x - 0.15, 0, z - 0.6, x + 0.15, 0.5, z + 0.6); for (const s of [-1, 1]) k.solid(x + s * 0.55 - 0.04, 0, z - 0.54, x + s * 0.55 + 0.04, 1.15, z - 0.46); }
        { const x = 12.2, z = -9.2; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B0('steel', 0x7a8088, 0.07, 2.2, 0.07, { x: x + sx * 0.62, y: 1.1, z: z + sz * 0.5 }); k.solid(x + sx * 0.62 - 0.04, 0, z + sz * 0.5 - 0.04, x + sx * 0.62 + 0.04, 2.2, z + sz * 0.5 + 0.04); } for (const sz of [-1, 1]) B0('steel', 0x7a8088, 1.3, 0.07, 0.07, { x, y: 2.2, z: z + sz * 0.5 }); for (const sx of [-1, 1]) B0('steel', 0x7a8088, 0.07, 0.07, 1.05, { x: x + sx * 0.62, y: 2.2, z }); bar(x, 1.4, z - 0.5); }
        for (let i = 0; i < 5; i++) det.cyl('rubber', 0x34363a, 0.22 - (i > 2 ? 0.06 : 0), 0.05, { x: 10.9, y: i * 0.05, z: -12.9, seg: 14 }); k.solid(10.68, 0, -13.12, 11.12, 0.25, -12.68);
        B0('steel', 0x7a8088, 0.4, 0.5, 1.4, { x: 13.4, y: 0.25, z: -10.7 }); for (let i = 0; i < 5; i++) { const z = -11.25 + i * 0.27; det.rod('steel', 0x6a6e72, 0.016, 0.34, { x: 13.4, y: 0.55, z, seg: 6 }); for (const s of [-1, 1]) det.cyl('rubber', 0x34363a, 0.06, 0.06, { x: 13.4 + s * 0.13, y: 0.55, z, rz: HP, c: true, seg: 10 }); } k.solid(13.2, 0, -11.4, 13.6, 0.62, -10.0);
      }
      // the dip and chin-up station
      { const z = -3.8; for (const x of [2.1, 3.3]) { det.cyl('paint', 0x6a747e, 0.04, 2.4, { x, y: 0, z, seg: 8 }); k.solid(x - 0.05, 0, z - 0.05, x + 0.05, 2.4, z + 0.05); } det.rod('steel', 0x9aa0a6, 0.018, 1.2, { x: 2.7, y: 2.35, z, seg: 8 }); for (const s of [-1, 1]) det.rod('steel', 0x9aa0a6, 0.02, 0.6, { x: 3.3 + 0.3, y: 1.15, z: z + s * 0.25, seg: 8 }); for (const s of [-1, 1]) det.cyl('paint', 0x6a747e, 0.03, 1.15, { x: 3.9, y: 0, z: z + s * 0.25, seg: 6 }); }
      // concrete tables
      for (const z of [-5.6, -3.4]) { const x = 11.8; det.box('concrete', 0xa8a49c, 1.8, 0.1, 0.8, { x, y: 0.75, z, b: 0.01 }); det.box('concrete', 0x9a968e, 0.3, 0.7, 0.5, { x, y: 0.35, z, b: 0.01 }); for (const s of [-1, 1]) { det.box('concrete', 0xa8a49c, 1.8, 0.07, 0.3, { x, y: 0.45, z: z + s * 0.62, b: 0.01 }); B0('concrete', 0x9a968e, 0.25, 0.42, 0.25, { x, y: 0.21, z: z + s * 0.62 }); k.solid(x - 0.9, 0, z + s * 0.62 - 0.15, x + 0.9, 0.485, z + s * 0.62 + 0.15); } k.solid(x - 0.9, 0, z - 0.4, x + 0.9, 0.8, z + 0.4); }
      // the floods (sodium) on the walls, the yard camera on its pole, lights over the doors
      const flood = (x, y, z, nx, nz, lx, ly, lz, p = 10, R2 = 17) => { B0('paint', 0x2a2c2e, Math.abs(nx) ? 0.3 : 0.6, 0.4, Math.abs(nx) ? 0.6 : 0.3, { x, y, z, rx: nz * 0.4, rz: -nx * 0.4 }); B0('plain', 0xffd8a0, Math.abs(nx) ? 0.02 : 0.5, 0.3, Math.abs(nx) ? 0.5 : 0.02, { x: x + nx * 0.16, y: y - 0.06, z: z + nz * 0.16, rx: nz * 0.4, rz: -nx * 0.4, glow: 3 }); k.lamp(lx, ly, lz, 0xffb870, p, R2); k.halo(x + nx * 0.3, y - 0.1, z + nz * 0.3, 0xffc080, 0.9); };
      flood(5.8, 5.4, -14.88, 0, 1, 5.8, 5.0, -14.2, 10, 17); flood(14.88, 5.4, -8.5, -1, 0, 14.2, 5.0, -8.5, 10, 17); flood(BE + 0.28, 6.6, -9.0, 1, 0, BE + 0.9, 6.2, -9.0, 8, 16);
      // a smaller one over the weights, so nobody drops one on anybody
      { const x = FXL - 0.06, z = -10.9; B0('paint', 0x2a2c2e, 0.2, 0.16, 0.4, { x: x - 0.12, y: 3.05, z }); B0('plain', 0xffe6c0, 0.12, 0.01, 0.3, { x: x - 0.14, y: 2.965, z, glow: 2.6 }); k.lamp(x - 1.5, 2.7, z, 0xffd2a0, 4.2, 7.5); k.halo(x - 0.2, 2.9, z, 0xffd8a8, 0.6); }
      for (const [x, z, nx, nz] of [[8.0, BS - 0.13, 0, -1], [BE + 0.15, -3.3, 1, 0]]) { B0('paint', 0x2a2c2e, Math.abs(nx) ? 0.14 : 0.3, 0.14, Math.abs(nx) ? 0.3 : 0.14, { x, y: 2.65, z }); B0('plain', 0xffe0b0, Math.abs(nx) ? 0.01 : 0.24, 0.08, Math.abs(nx) ? 0.24 : 0.01, { x: x + nx * 0.075, y: 2.62, z: z + nz * 0.075, glow: 2.4 }); k.lamp(x + nx * 0.4, 2.45, z + nz * 0.4, 0xffc890, 3, 7); }
      det.cyl('paint', 0x4a4e52, 0.06, 5.2, { x: 13.6, y: 0, z: -2.35, seg: 8 }); k.solid(13.54, 0, -2.41, 13.66, 5.2, -2.29);
      B0('plastic', 0xd8d8d0, 0.14, 0.14, 0.32, { x: 13.6, y: 5.3, z: -2.55, rx: 0.4 });
      det.box('plastic', 0xd8d8d0, 0.14, 0.14, 0.32, { x: 0.75, y: 6.9, z: -2.3, rx: 0.4, b: 0.01 });   // (and C-Block's camera, high in its corner)
      k.decal('crack', 9.0, 0, -4.4, 'floor', 2.4, 2.4, 0.5, 0.6); k.decal('oil', 3.6, 0, -3.0, 'floor', 1.2, 0.9, 0.3, 0.45); k.decal('grime', 7.6, 0, -8.6, 'floor', 12, 11, 0, 0.35); k.decal('mud', 13.4, 0, -6.0, 'floor', 0.9, 3.0, 0, 0.5); k.decal('mud', 7.0, 0, FZ + 0.4, 'floor', 10, 0.8, 0, 0.45);
      k.place('trashcan', 9.6, 0, -2.6, 0.3); det.lathe('plastic', 0xe8601a, [[0, 0.02], [0.17, 0.02], [0.17, 0.0], [0.19, 0.0], [0.19, 0.03], [0.13, 0.03], [0.03, 0.7], [0, 0.7]], { seg: 12, x: 2.0, y: 0, z: -6.8 }); k.solid(1.87, 0, -6.93, 2.13, 0.7, -6.67);
    }

    k.finish();
    fx.build();
    glass(k, panes);
    wire.make();
  },
};
