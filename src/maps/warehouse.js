// The Warehouse, remastered: the dim teal-panelled warehouse, now a real freight depot at night.
// Pallet racking aisles along the north wall (orange beams, loads up to the trusses), a loading
// dock on the east wall with three roller doors (one stuck half open on the yard), a forklift,
// the site office in a portable cabin, a maintenance corner with drums and a workbench, a van
// parked by the charging bay, hanging high-bay lamps, puddles and oil, and wooden crates to climb.
// 24 x 24 m, 7 m to the roof. Built with the map kit; signs painted in code (og_a.js).
import { Atlas, FX, glass, slabWall, casing, txt, stripes, grime, safetySign, triangleSign, HEAVY, COND, MONO, SANS, PI, TAU, HP } from './og_a.js?v=60';

// ------------------------------------------------------------------ the sign atlas (2048 x 1024)
const A = new Atlas(2048, 1024, 21);
A.cell('logo', 0, 0, 1024, 192, (g, w, h, r) => {
  g.fillStyle = '#16324a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e8a020'; g.beginPath(); g.moveTo(40, h - 40); g.lineTo(120, 40); g.lineTo(170, 40); g.lineTo(90, h - 40); g.fill(); g.beginPath(); g.moveTo(110, h - 40); g.lineTo(190, 40); g.lineTo(240, 40); g.lineTo(160, h - 40); g.fill();
  txt(g, 'HARLOW FREIGHT', 270, h * 0.42, 96, '#f4f4f0', { font: HEAVY, align: 'left', maxW: w - 300 });
  txt(g, 'DEPOT 4  ·  RECEIVING & DISPATCH', 274, h * 0.8, 30, '#e8a020', { align: 'left', maxW: w - 320 });
  grime(g, w, h, r, 1.2);
});
A.cell('days', 1024, 0, 512, 192, (g, w, h, r) => {
  g.fillStyle = '#1a7a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f4f0'; g.fillRect(8, 48, w - 16, h - 56);
  txt(g, 'SAFETY FIRST', w / 2, 26, 32, '#fff', { font: HEAVY });
  g.fillStyle = '#111'; g.fillRect(30, 70, 110, 96); txt(g, '0', 85, 120, 80, '#ff3a2a', { font: MONO });
  txt(g, 'DAYS SINCE OUR', 320, 92, 30, '#1a1e24', { font: HEAVY, maxW: 330 }); txt(g, 'LAST INCIDENT', 320, 136, 30, '#1a1e24', { font: HEAVY, maxW: 330 });
  grime(g, w, h, r, 0.8);
});
const bigNum = (name, x, s, col = '#f2c21a') => A.cell(name, x, 0, 128, 192, (g, w, h, r) => { g.fillStyle = '#151515'; g.fillRect(0, 0, w, h); g.strokeStyle = col; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); txt(g, s, w / 2, h / 2 + 6, 130, col, { font: HEAVY, maxW: w - 24 }); grime(g, w, h, r, 0.8); });
bigNum('d1', 1536, '1'); bigNum('d2', 1664, '2'); bigNum('d3', 1792, '3'); bigNum('aA', 1920, 'A', '#f4f4f0');
A.cell('aB', 0, 192, 128, 192, (g, w, h, r) => { g.fillStyle = '#151515'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f4f4f0'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); txt(g, 'B', w / 2, h / 2 + 6, 130, '#f4f4f0', { font: HEAVY }); grime(g, w, h, r, 0.8); });
A.cell('forklift', 128, 192, 256, 256, (g, w, h, r) => {
  g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, w, h);
  triangleSign(g, w / 2, h * 0.4, 190, (gg, x, y, s) => { gg.fillStyle = '#111'; gg.fillRect(x - s * 0.7, y - s * 0.1, s * 0.9, s * 0.45); gg.fillRect(x - s * 0.5, y - s * 0.55, s * 0.08, s * 0.5); gg.fillRect(x - s * 0.5, y - s * 0.55, s * 0.5, s * 0.06); gg.fillRect(x + s * 0.25, y - s * 0.8, s * 0.08, s * 1.1); gg.fillRect(x + s * 0.25, y + s * 0.26, s * 0.5, s * 0.07); gg.beginPath(); gg.arc(x - s * 0.5, y + s * 0.4, s * 0.16, 0, TAU); gg.arc(x + s * 0.05, y + s * 0.4, s * 0.16, 0, TAU); gg.fill(); });
  txt(g, 'FORKLIFTS', w / 2, h * 0.8, 34, '#111', { font: HEAVY, maxW: w - 20 }); txt(g, 'OPERATING', w / 2, h * 0.92, 26, '#111', { font: HEAVY, maxW: w - 20 }); grime(g, w, h, r, 0.8);
});
A.cell('nosmoke', 384, 192, 256, 256, (g, w, h, r) => {
  g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, w, h); const cx = w / 2, cy = h * 0.4;
  g.fillStyle = '#222'; g.fillRect(cx - 70, cy - 8, 110, 22); g.fillStyle = '#c8a070'; g.fillRect(cx + 40, cy - 8, 30, 22); g.strokeStyle = '#777'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - 70, cy - 16); g.bezierCurveTo(cx - 80, cy - 40, cx - 60, cy - 50, cx - 70, cy - 70); g.stroke();
  g.strokeStyle = '#c8202a'; g.lineWidth = 16; g.beginPath(); g.arc(cx, cy, 82, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(cx - 58, cy - 58); g.lineTo(cx + 58, cy + 58); g.stroke();
  txt(g, 'NO SMOKING', w / 2, h * 0.86, 34, '#c8202a', { font: HEAVY, maxW: w - 20 }); grime(g, w, h, r, 0.8);
});
A.cell('hivis', 640, 192, 256, 256, (g, w, h, r) => {
  g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d5fb0'; g.beginPath(); g.arc(w / 2, h * 0.38, 84, 0, TAU); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(w / 2 - 40, h * 0.38 - 50); g.lineTo(w / 2 - 14, h * 0.38 - 50); g.lineTo(w / 2, h * 0.38 - 30); g.lineTo(w / 2 + 14, h * 0.38 - 50); g.lineTo(w / 2 + 40, h * 0.38 - 50); g.lineTo(w / 2 + 44, h * 0.38 + 50); g.lineTo(w / 2 - 44, h * 0.38 + 50); g.closePath(); g.fill();
  g.fillStyle = '#1d5fb0'; g.fillRect(w / 2 - 44, h * 0.38 + 10, 88, 10); g.fillRect(w / 2 - 44, h * 0.38 + 30, 88, 8);
  txt(g, 'HI-VIS VESTS', w / 2, h * 0.8, 30, '#1d5fb0', { font: HEAVY, maxW: w - 20 }); txt(g, 'BEYOND THIS POINT', w / 2, h * 0.92, 20, '#222', { maxW: w - 20 }); grime(g, w, h, r, 0.7);
});
A.cell('speed', 896, 192, 256, 256, (g, w, h, r) => {
  g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c8202a'; g.lineWidth = 22; g.beginPath(); g.arc(w / 2, h * 0.42, 92, 0, TAU); g.stroke();
  txt(g, '5', w / 2, h * 0.4, 110, '#111', { font: HEAVY }); txt(g, 'MPH', w / 2, h * 0.58, 24, '#111', { font: HEAVY }); txt(g, 'SITE SPEED LIMIT', w / 2, h * 0.9, 24, '#111', { font: HEAVY, maxW: w - 20 }); grime(g, w, h, r, 0.7);
});
A.cell('office', 1152, 192, 256, 64, (g, w, h) => { g.fillStyle = '#e8ecf0'; g.fillRect(0, 0, w, h); g.fillStyle = '#16324a'; g.fillRect(0, 0, 10, h); txt(g, 'SITE OFFICE', w / 2 + 5, h / 2 + 1, 32, '#16324a', { font: HEAVY, maxW: w - 30 }); });
A.cell('knock', 1152, 256, 256, 64, (g, w, h) => { g.fillStyle = '#f2c21a'; g.fillRect(0, 0, w, h); txt(g, 'KNOCK & WAIT', w / 2, h / 2 + 1, 30, '#111', { font: HEAVY, maxW: w - 20 }); });
A.cell('exit', 1408, 192, 256, 128, (g, w, h) => {
  g.fillStyle = '#0a8a3a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineCap = 'round'; const x = 52, y = h / 2;
  g.beginPath(); g.arc(x, y - 30, 8, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(x - 2, y - 18); g.lineTo(x - 8, y + 10); g.lineTo(x - 22, y + 32); g.moveTo(x - 8, y + 10); g.lineTo(x + 10, y + 26); g.lineTo(x + 8, y + 40); g.moveTo(x - 4, y - 10); g.lineTo(x - 22, y); g.moveTo(x - 4, y - 10); g.lineTo(x + 16, y - 2); g.stroke();
  txt(g, 'EXIT', 160, y + 2, 56, '#fff', { font: HEAVY });
});
A.cell('fire', 1664, 192, 256, 128, (g, w, h) => { g.fillStyle = '#c8202a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(30, 30, 26, 66); g.fillRect(36, 18, 14, 14); g.fillRect(50, 22, 22, 6); txt(g, 'FIRE', 160, 46, 44, '#fff', { font: HEAVY }); txt(g, 'POINT', 160, 90, 40, '#fff', { font: HEAVY }); });
A.cell('fragile', 1408, 320, 256, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(20,16,12,.85)';
  for (const x of [40, 90]) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x + 22, 52); g.lineTo(x + 8, 52); g.lineTo(x + 8, 100); g.lineTo(x - 8, 100); g.lineTo(x - 8, 52); g.lineTo(x - 22, 52); g.closePath(); g.fill(); }
  txt(g, 'FRAGILE', 186, 50, 36, 'rgba(160,20,16,.85)', { font: HEAVY, maxW: 130 }); txt(g, 'THIS WAY UP', 186, 90, 22, 'rgba(20,16,12,.85)', { font: HEAVY, maxW: 130 });
});
A.cell('outside', 0, 448, 512, 512, (g, w, h, r) => {   // the yard through the half-open door, at night
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#05070c'); q.addColorStop(0.55, '#0c1018'); q.addColorStop(0.62, '#1a1a1c'); q.addColorStop(1, '#2a2622'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  const lq = g.createRadialGradient(w * 0.7, h * 0.3, 4, w * 0.7, h * 0.3, 200); lq.addColorStop(0, 'rgba(255,190,110,.9)'); lq.addColorStop(0.1, 'rgba(255,160,80,.35)'); lq.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = lq; g.fillRect(0, 0, w, h);
  g.fillStyle = '#0a0a0c'; g.fillRect(w * 0.7 - 3, h * 0.3, 6, h * 0.35);
  g.fillStyle = '#3a3e44'; g.fillRect(30, h * 0.36, 300, 160); g.fillStyle = '#2a2e34'; for (let x = 40; x < 320; x += 24) g.fillRect(x, h * 0.36 + 8, 3, 144); g.fillStyle = '#c8202a'; g.fillRect(40, h * 0.36 + 150, 20, 10); g.fillRect(300, h * 0.36 + 150, 20, 10);
  g.fillStyle = '#0c0c0c'; for (const x of [90, 160, 250]) { g.beginPath(); g.arc(x, h * 0.36 + 176, 22, 0, TAU); g.fill(); }
  for (let i = 0; i < 160; i++) { g.strokeStyle = `rgba(180,190,210,${0.05 + r() * 0.12})`; g.lineWidth = 1; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y + 14); g.stroke(); }
  g.fillStyle = 'rgba(255,170,90,.18)'; g.beginPath(); g.ellipse(w * 0.6, h * 0.85, 160, 30, 0, 0, TAU); g.fill();
});
A.cell('board', 512, 448, 768, 384, (g, w, h, r) => {
  g.fillStyle = '#f6f7f8'; g.fillRect(0, 0, w, h);
  txt(g, 'INBOUND', 30, 34, 34, '#1a3aa8', { align: 'left', font: COND }); txt(g, 'OUTBOUND', w / 2 + 20, 34, 34, '#c8202a', { align: 'left', font: COND });
  g.strokeStyle = '#333'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, 10); g.lineTo(w / 2, h - 20); g.stroke();
  const rows = [['06:00', 'TRAILER 14', 'DOCK 1'], ['08:30', 'PALLETS x22', 'DOCK 2'], ['11:00', 'COLD CHAIN??', 'DOCK 3'], ['14:15', 'RETURNS', 'DOCK 1'], ['16:40', 'SPECIAL', 'NO SIGN']];
  rows.forEach((rw, i) => { txt(g, rw.join('   '), 30, 84 + i * 50, 24, '#1a1e24', { align: 'left', font: COND, maxW: w / 2 - 50 }); });
  const out = [['CRATE 7731', 'LOADED'], ['CRATE 7732', 'LOADED'], ['CRATE 7733', 'DO NOT OPEN'], ['VAN', 'KEYS IN OFFICE'], ['FORKLIFT 2', 'BRAKES!!']];
  out.forEach((rw, i) => { txt(g, rw[0], w / 2 + 20, 84 + i * 50, 24, '#1a1e24', { align: 'left', font: COND }); txt(g, rw[1], w - 30, 84 + i * 50, 24, i === 2 ? '#c8202a' : '#1a7a3a', { align: 'right', font: COND }); });
  g.strokeStyle = '#9aa2aa'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
});
A.cell('calendar', 1280, 448, 256, 384, (g, w, h, r) => {
  g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, w, h);
  const q = g.createLinearGradient(0, 0, 0, 170); q.addColorStop(0, '#6a9ad8'); q.addColorStop(1, '#d8c8a0'); g.fillStyle = q; g.fillRect(10, 10, w - 20, 160);
  g.fillStyle = '#c8202a'; g.fillRect(40, 90, 120, 50); g.fillStyle = '#e8e8e8'; g.fillRect(150, 100, 60, 40); g.fillStyle = '#222'; for (const x of [70, 130, 190]) { g.beginPath(); g.arc(x, 146, 13, 0, TAU); g.fill(); } g.fillStyle = '#5a5a5a'; g.fillRect(10, 156, w - 20, 14);
  txt(g, 'NOVEMBER', w / 2, 190, 26, '#1a1e24', { font: HEAVY });
  for (let i = 0; i < 35; i++) { const x = 16 + (i % 7) * 32, y = 210 + Math.floor(i / 7) * 32; g.strokeStyle = '#bbb'; g.lineWidth = 1; g.strokeRect(x, y, 30, 30); if (i < 30) txt(g, String(i + 1), x + 9, y + 9, 10, '#444', { weight: 'normal' }); if (i < 18) { g.strokeStyle = '#c8202a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 4, y + 4); g.lineTo(x + 26, y + 26); g.stroke(); } }
});
A.cell('screen', 1536, 448, 256, 160, (g, w, h, r) => {
  g.fillStyle = '#e8ecf0'; g.fillRect(0, 0, w, h); g.fillStyle = '#16324a'; g.fillRect(0, 0, w, 18); txt(g, 'DISPATCH  v2.1', 8, 9, 11, '#fff', { align: 'left', font: MONO });
  for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#fff' : '#dfe6ee'; g.fillRect(4, 24 + i * 14, w - 8, 14); txt(g, `77${30 + i}  ${['LOADED', 'LOADED', 'HOLD', 'LOADED', 'PENDING', 'LOADED', 'HOLD', 'MISSING', 'LOADED'][i]}`, 10, 31 + i * 14, 10, i === 7 ? '#c8202a' : '#222', { align: 'left', font: MONO, weight: 'normal' }); }
  for (let y = 0; y < h; y += 3) { g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(0, y, w, 1); }
});
A.cell('racklabel', 1536, 608, 512, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { const x = i * 64; g.fillStyle = '#f4f4f0'; g.fillRect(x + 2, 4, 60, h - 8); g.fillStyle = '#111'; for (let k = 0; k < 18; k++) g.fillRect(x + 6 + k * 3, 8, (k * 7) % 3 + 1, 22); txt(g, `${i < 4 ? 'A' : 'B'}-0${i % 4 + 1}`, x + 32, 46, 14, '#111', { font: HEAVY }); } });
A.cell('pallettag', 1536, 672, 256, 128, (g, w, h) => { g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, w, h); txt(g, 'HARLOW FREIGHT', w / 2, 20, 18, '#16324a', { font: HEAVY }); g.fillStyle = '#111'; for (let k = 0; k < 60; k++) g.fillRect(20 + k * 3.6, 38, (k * 5) % 3 + 1, 46); txt(g, 'PLT 004-117', w / 2, 104, 20, '#111', { font: MONO }); });
A.cell('chargebay', 1792, 672, 256, 128, (g, w, h) => { g.fillStyle = '#f2c21a'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.beginPath(); g.moveTo(54, 16); g.lineTo(28, 70); g.lineTo(50, 70); g.lineTo(38, 112); g.lineTo(76, 52); g.lineTo(54, 52); g.lineTo(66, 16); g.fill(); txt(g, 'CHARGING', 164, 46, 30, '#111', { font: HEAVY, maxW: 160 }); txt(g, 'BAY', 164, 88, 34, '#111', { font: HEAVY }); });
A.cell('tread', 1280, 832, 256, 128, (g, w, h) => stripes(g, 0, 0, w, h, '#f2c21a', '#151515', 20));
A.cell('rust', 1536, 800, 128, 128, (g, w, h, r) => { g.fillStyle = '#5a4a3a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(${120 + r() * 60 | 0},${50 + r() * 30 | 0},20,.5)`; g.fillRect(r() * w, r() * h, 3, 3); } });

// ------------------------------------------------------------------ what goes where
const LOAD = { boxL: 3, boxM: 4, boxS: 2, crate: 2, filebox: 1 };
const MAINT = { wrench: 1, adjwrench: 1, hammer: 1, screwdriver: 1, pliers: 1, crowbar: 1, socketset: 1, drill: 1, grinder: 1, impact: 1, ducttape: 1, battery: 1, spraycan: 1, motoroil: 1, tapemeasure: 1, utilityknife: 1 };
const SHELF = { motoroil: 3, paintcan: 2, spraycan: 3, boxS: 3, toolbox: 1, ducttape: 1, bucket: 1, carbattery: 1, gascan: 1, cordreel: 1, worklight: 1 };
const OFFICE = { mug: 3, magazine: 2, book: 1, radio: 1, clock: 1, filebox: 1, kettle: 1, fan: 1, frame: 1, lamp: 1 };
const TBL = [-2.6, 3.5];   // where main.js puts the weapons table (left of the start, along z)

export default {
  key: 'warehouse', name: 'Warehouse',
  blurb: 'Depot 4 after hours. Racking aisles, the loading dock, the forklift, the site office and crates to climb.',
  half: 12, ceil: 7,
  bg: 0x0c0d10, fog: [0x0c0d10, 14, 46],
  hemi: [0xffe6c4, 0x3a3a36, 1.45], sun: [0xffd9a0, 0.8],
  verb: { secs: 2.8, wet: 0.45, damp: 0.45 }, amb: 'warehouse',
  playerStart: [-1.0, 6.0, 0],
  dummySpots: [[-2.5, -0.5], [0.0, -1.2], [2.4, -0.4], [4.0, -2.0], [-4.6, -2.2], [1.2, 1.6], [5.4, 0.8]],
  survivalSpots: [[-9.4, -9.4], [0.4, -9.4], [3.6, -9.5], [7.6, -10.6], [9.4, -2.4], [7.0, 2.4], [-9.4, -3.6], [-9.4, 3.0], [-8.6, 9.6], [-4.4, 10.4], [2.6, 10.6], [6.2, 10.6], [10.4, 4.6], [-5.0, -4.8], [2.2, -4.6]],
  shot: { pos: [3.6, 2.2, 8.6], look: [-3.6, 1.8, -6.0] },
  build(k) {
    const C = this.ceil, R = (a, b) => k.rand(a, b), fx = new FX(k, A), panes = [];
    k.amb = [0x6a7890, 0.1]; k.itemRef = 0.5;
    for (const [x, z] of [...this.dummySpots, ...this.survivalSpots, this.playerStart]) k.reserve(x, z, 0.55);
    k.taken.push({ x0: TBL[0] - 0.9, x1: TBL[0] + 0.9, z0: TBL[1] - 2.7, z1: TBL[1] + 2.7, y0: 0, y1: 3, it: null });
    const sign = (cell, x, y, z, face, w, h, t = 1, o) => fx.add('lit', cell, x, y, z, face, w, h, t, o);

    // ------------------------------------------------ floor, roof, trusses
    k.floor(-12, -12, 12, 12, 'concrete', { tint: [0.86, 0.87, 0.85] });
    k.ceiling(-12, -12, 12, 12, 'corrugated', { tint: [0.34, 0.36, 0.38] });
    const TR = 0x3e454e;
    for (const z of [-10, -6, -2, 2, 6, 10]) {
      k.det.box('paint', TR, 24, 0.12, 0.14, { x: 0, y: C - 0.08, z, b: 0 }); k.det.box('paint', TR, 24, 0.12, 0.14, { x: 0, y: C - 0.86, z, b: 0 });
      for (let x = -12; x < 12 - 0.01; x += 2) { const L = Math.hypot(2, 0.7), a = Math.atan2(0.7, 2) * ((x / 2) % 2 ? 1 : -1); k.det.box('paint', TR, L, 0.06, 0.06, { x: x + 1, y: C - 0.47, z, rz: a, b: 0 }); k.det.box('paint', TR, 0.06, 0.78, 0.06, { x, y: C - 0.47, z, b: 0 }); }
      k.shade(-12, C - 0.92, z - 0.07, 12, C - 0.02, z + 0.07);
    }
    for (let x = -11; x < 12; x += 2) k.det.box('paint', 0x4a525c, 0.1, 0.14, 24, { x, y: C - 0.08, z: 0, b: 0 });
    // skylights: dim moonlit strips in the roof
    for (const x of [-7, 0, 7]) for (const z of [-8, 0, 8]) { k.det.box('plain', 0x7a8aa8, 1.2, 0.02, 3.4, { x, y: C - 0.01, z, glow: 0.9 }); k.det.box('paint', 0x5a626c, 1.3, 0.05, 3.5, { x, y: C - 0.005, z, b: 0 }); }

    // ------------------------------------------------ walls: block below, teal cladding above
    const BANDS = [[0, 0.15, 'concrete', [0.5, 0.5, 0.5]], [0.15, 1.45, 'block', [0.78, 0.8, 0.8]], [1.45, C, 'corrugated', [0.36, 0.62, 0.64]]];
    slabWall(k, -12.2, -12.1, 12.2, -12.1, { bands: BANDS }); slabWall(k, -12.2, 12.1, 12.2, 12.1, { bands: BANDS }); slabWall(k, -12.1, -12.2, -12.1, 12.2, { bands: BANDS });
    const docks = slabWall(k, 12.1, -12.2, 12.1, 12.2, { bands: BANDS, ops: [{ at: 3.2, w: 3.0, y1: 3.4 }, { at: 7.7, w: 3.0, y1: 3.4 }, { at: 12.2, w: 3.0, y1: 3.4 }] });
    // a rust-stained band and capping where the block meets the cladding
    for (const [x0, z0, x1, z1, f] of [[-12, -11.99, 12, -11.99, '+z'], [-12, 11.99, 12, 11.99, '-z'], [-11.99, -12, -11.99, 12, '+x']]) {
      const ax = f === '+z' || f === '-z'; k.det.box('galv', 0x8a9098, ax ? 24 : 0.05, 0.06, ax ? 0.05 : 24, { x: ax ? 0 : x0, y: 1.47, z: ax ? z0 : 0, b: 0.004 });
    }
    // portal frame columns along the walls
    for (let z = -10; z <= 10; z += 4) for (const x of [-11.85, 11.85]) { if (x > 0 && [-9, -4.5, 0].some(d => Math.abs(z - d) < 1.9)) continue; k.det.box('paint', 0x2a5a78, 0.3, C, 0.25, { x, y: C / 2, z, b: 0.01 }); k.solid(x - 0.15, 0, z - 0.125, x + 0.15, C, z + 0.125); }
    for (let x = -8; x <= 8; x += 4) for (const z of [-11.85, 11.85]) { k.det.box('paint', 0x2a5a78, 0.25, C, 0.3, { x, y: C / 2, z, b: 0.01 }); k.solid(x - 0.125, 0, z - 0.15, x + 0.125, C, z + 0.15); }
    sign('logo', 0, 5.2, 11.98, '-z', 6.4, 1.2); sign('days', -6.0, 2.4, 11.98, '-z', 1.6, 0.6);
    sign('nosmoke', 6.0, 2.3, 11.98, '-z', 0.6, 0.6); sign('hivis', 9.4, 2.3, 11.98, '-z', 0.6, 0.6);
    // a personnel door in the west wall (closed) with its exit sign
    k.det.box('paint', 0x2a5a78, 0.05, 2.1, 1.0, { x: -11.975, y: 1.05, z: -5.0, b: 0.006 }); k.det.box('steel', 0xd8dcd0, 0.05, 0.05, 0.8, { x: -11.92, y: 1.0, z: -5.0, b: 0.01 });
    sign('exit', -11.98, 2.42, -5.0, '+x', 0.5, 0.25); fx.add('glow', 'exit', -11.979, 2.42, -5.0, '+x', 0.5, 0.25, 0.9); k.lamp(-11.6, 2.4, -5.0, 0x40ff80, 0.25, 2.4);
    k.det.box('paint', 0xc8202a, 0.05, 0.5, 0.8, { x: -11.98, y: 1.2, z: -6.4 }); sign('fire', -11.95, 1.75, -6.4, '+x', 0.5, 0.25); k.place('extinguisher', -11.6, 0, -6.4, 0.2);

    // ------------------------------------------------ the loading dock: roller doors, levellers, bumpers, bollards
    const dockZ = [-9, -4.5, 0], DK = ['d1', 'd2', 'd3'];
    dockZ.forEach((zc, i) => {
      const z0 = zc - 1.5, z1 = zc + 1.5, open = i === 1 ? 1.25 : 0;
      for (let y = open + 0.045; y < 3.4; y += 0.09) k.det.box('galv', (Math.round(y / 0.09) % 2) ? 0xb4bcc4 : 0x98a0a8, 0.05, 0.088, 3.0, { x: 12.08, y, z: zc, b: 0 });
      k.det.box('paint', 0x2a2c30, 0.08, 0.06, 3.0, { x: 12.04, y: open + 0.03, z: zc, b: 0.006 });
      if (open) { k.solid(11.95, open, z0, 12.2, 3.4, z1); fx.add('glow', 'outside', 12.24, open / 2, zc, '-x', 3.0, open, 0.85, { uv: [0, 0, 1, open / 3.4] }); k.lamp(11.6, 0.6, zc, 0xffb070, 0.6, 4); k.decal('water', 11.0, 0, zc, 'floor', 2.0, 2.6, 0.3, 0.8); }
      else k.solid(11.95, 0, z0, 12.2, 3.4, z1);
      k.det.box('galv', 0x8a9098, 0.5, 0.45, 3.3, { x: 11.75, y: 3.65, z: zc, b: 0.02 });
      for (const s of [-1, 1]) { k.det.box('steel', 0x6a7078, 0.12, 3.4, 0.1, { x: 11.94, y: 1.7, z: zc + s * 1.55 }); k.det.box('rubber', 0x1a1a1a, 0.14, 0.32, 0.26, { x: 11.93, y: 0.55, z: zc + s * 1.25, b: 0.02 }); }
      k.det.box('paint', 0xe8c020, 0.08, 0.3, 0.2, { x: 11.94, y: 1.3, z: zc + 1.95, b: 0.01 }); k.det.sphere('plain', 0x30ff50, 0.025, { x: 11.89, y: 1.38, z: zc + 1.95, glow: 2 }); k.det.sphere('plain', 0xff3020, 0.025, { x: 11.89, y: 1.24, z: zc + 1.95, glow: 2 });
      k.det.box('tread', 0xa0a4a8, 2.2, 0.012, 2.6, { x: 10.85, y: 0.006, z: zc, b: 0 });
      for (let t = -1.3; t < 1.3; t += 0.5) k.det.box('l_hazard', 0xffffff, 0.08, 0.004, 0.5, { x: 9.72, y: 0.003, z: zc + t + 0.25, b: 0 });
      for (const s of [-1, 1]) { k.det.cyl('paint', 0xe8c020, 0.085, 1.1, { x: 10.6, y: 0, z: zc + s * 1.95, seg: 12 }); k.det.cyl('paint', 0x151515, 0.087, 0.1, { x: 10.6, y: 0.7, z: zc + s * 1.95, seg: 12 }); k.solid(10.5, 0, zc + s * 1.95 - 0.09, 10.7, 1.1, zc + s * 1.95 + 0.09); }
      sign(DK[i], 11.98, 4.6, zc, '-x', 0.75, 1.1); fx.add('lit', DK[i], 10.4, 0.004, zc, 'up', 0.9, 1.3, 0.8, { rot: HP });
      // the dock light on its swing arm
      k.det.box('steel', 0x4a5058, 0.05, 0.05, 1.2, { x: 11.85, y: 2.6, z: zc - 2.0 - 0.6 * 0, ry: 0.6, b: 0 }); k.det.lathe('paint', 0x2a2c30, [[0, 0], [0.12, 0], [0.08, 0.14], [0, 0.15]], { seg: 10, x: 11.5, y: 2.5, z: zc - 2.4 });
    });
    k.lamp(11.0, 2.4, -9.0, 0xffe0b0, 1.4, 5);
    // floor lines: the racking line, the dock lane, walkways
    const line = (x0, z0, x1, z1, col = 0xe8c020, w = 0.1) => { const ax = Math.abs(z1 - z0) < 1e-6; k.det.box('paint', col, ax ? Math.abs(x1 - x0) : w, 0.003, ax ? w : Math.abs(z1 - z0), { x: (x0 + x1) / 2, y: 0.0015, z: (z0 + z1) / 2, b: 0 }); };
    line(-11.6, -5.5, 3.6, -5.5); line(3.9, -11.8, 3.9, 2.8); line(4.15, -11.8, 4.15, 2.8);
    line(-6.5, 5.6, -6.5, 11.8, 0x30a050); line(-6.5, 5.6, 3.0, 5.6, 0x30a050); line(-6.5, 11.6, 3.0, 11.6, 0x30a050);
    for (const z of [-11.2, -6.6, -2.4]) line(4.4, z, 9.6, z, 0xf4f4f0, 0.08);

    // ------------------------------------------------ pallet racking (north): a single row on the wall, a double row in front
    const BAY = 2.8, UP = 0.1, X0 = -11.6, NB = 5, LV = [1.7, 3.4, 5.1];
    const pallet = (x, y, z, loose, loadH) => {   // a pallet 1.2 x 1.0 (x by z) at (x, z) with its bottom at y, and what's on it
      for (const dz of [-0.45, 0, 0.45]) k.det.box('oldwood', 0xc8a878, 1.2, 0.1, 0.1, { x, y: y + 0.05, z: z + dz, b: 0 });
      for (let dx = -0.55; dx < 0.6; dx += 0.22) k.det.box('wood', 0xd8b888, 0.14, 0.025, 1.0, { x: x + dx, y: y + 0.1125, z, b: 0 });
      if (loose) { k.solid(x - 0.6, y, z - 0.5, x + 0.6, y + 0.125, z + 0.5, { shadow: false }); k.scatter(x - 0.58, z - 0.48, x + 0.58, z + 0.48, LOAD, 4, { y: y + 0.125, pad: 0.01 }); return; }
      if (!loadH) return;
      // a wrapped load of cartons (static)
      const nx = 3, nz = 2, nyy = Math.max(1, Math.round(loadH / 0.38)), bw = 1.14 / nx, bd = 0.96 / nz, bh = loadH / nyy;
      for (let j = 0; j < nyy; j++) for (let i = 0; i < nx; i++) for (let m = 0; m < nz; m++) {
        if (j === nyy - 1 && k.r() < 0.25) continue;
        k.det.box({ all: 'cardboard', pz: m === nz - 1 && k.r() < 0.5 ? 'l_box' : 'cardboard' }, k.r() < 0.2 ? 0xd8c8a8 : 0xffffff, bw - 0.01, bh - 0.01, bd - 0.01, { x: x - 0.57 + bw * (i + 0.5), y: y + 0.125 + bh * (j + 0.5), z: z - 0.48 + bd * (m + 0.5), b: 0 });
      }
      k.det.box('foil', 0xe8eef4, 1.16, 0.004, 0.98, { x, y: y + 0.125 + loadH + 0.002, z, b: 0 });
      k.solid(x - 0.58, y, z - 0.49, x + 0.58, y + 0.125 + loadH, z + 0.49);
    };
    const rack = (zc, labelFace, labelX, row) => {   // a single-depth run along x, 1.1 deep, centred on zc
      const D = 1.1, z0 = zc - D / 2, z1 = zc + D / 2;
      for (let b = 0; b <= NB; b++) {
        const x = X0 + b * (BAY + UP) + UP / 2;
        for (const z of [z0 + 0.05, z1 - 0.05]) { k.det.box('paint', 0x2a5aa8, 0.09, 6.0, 0.07, { x, y: 3.0, z, b: 0.006 }); k.det.box('steel', 0x8a9098, 0.18, 0.012, 0.14, { x, y: 0.006, z }); }
        for (let y = 0.4; y < 6; y += 0.6) k.det.box('paint', 0x2a5aa8, 0.04, 0.03, D - 0.1, { x, y, z: zc, rx: (y * 10 % 2) > 1 ? 0.45 : -0.45, b: 0 });
        k.solid(x - 0.05, 0, z0, x + 0.05, 6.0, z1);
        k.det.box('paint', 0xe8c020, 0.12, 0.4, 0.1, { x, y: 0.2, z: labelFace > 0 ? z1 + 0.02 : z0 - 0.02 });
      }
      for (let b = 0; b < NB; b++) {
        const xa = X0 + b * (BAY + UP) + UP, xb = xa + BAY, xm = (xa + xb) / 2;
        for (const y of LV) {
          for (const z of [z0 + 0.05, z1 - 0.05]) k.det.box('paint', 0xe8661a, BAY, 0.12, 0.05, { x: xm, y: y - 0.06, z, b: 0.004 });
          k.solid(xa, y - 0.03, z0 + 0.04, xb, y, z1 - 0.04, { shadow: false });
          fx.add('lit', 'racklabel', xm, y - 0.06, labelFace > 0 ? z1 - 0.02 : z0 + 0.02, labelFace > 0 ? '+z' : '-z', 0.28, 0.06, 1, { uv: [((row * 5 + b) % 8) / 8, 0, ((row * 5 + b) % 8 + 1) / 8, 1] });
        }
        for (const [p, dxp] of [[0, -0.68], [1, 0.68]]) {
          for (const [li, y] of [0, ...LV].entries()) {
            const seed = (row * 31 + b * 7 + p * 3 + li * 13) % 17;
            if (seed === 3 || seed === 11) continue;   // an empty slot here and there
            const loose = li <= 1 && (seed % 3 === 0), h = li === 3 ? 0.95 : 0.8 + (seed % 4) * 0.2;
            pallet(xm + dxp, y, zc, loose, loose ? 0 : h);
          }
        }
      }
    };
    rack(-11.4, 1, 0, 0); rack(-7.65, -1, 0, 1); rack(-6.55, 1, 0, 2);
    k.lightYs = [0.15, 0.6, 1.1, 1.8, 2.5, 3.5, 5.2];
    sign('aA', -11.9 + 0.01 + 4, 6.35, -9.5, '+z', 0.5, 0.75);   // (hanging aisle sign, both sides)
    sign('aA', -11.9 + 4, 6.35, -9.52, '-z', 0.5, 0.75); k.det.rod('steel', 0x6a7078, 0.006, 0.4, { x: -7.9, y: 6.75, z: -9.51, rz: HP });
    sign('aB', -3.9, 6.35, -5.95, '+z', 0.5, 0.75); k.det.rod('steel', 0x6a7078, 0.006, 0.38, { x: -3.9, y: 6.76, z: -5.96, rz: HP });
    sign('forklift', 3.75, 2.3, -6.0, '+x', 0.6, 0.6); k.det.box('steel', 0x6a7078, 0.06, 2.6, 0.06, { x: 3.7, y: 1.3, z: -6.0 }); k.solid(3.66, 0, -6.04, 3.74, 2.6, -5.96);
    k.decal('oil', -6.0, 0, -9.4, 'floor', 1.2, 0.9, 0.5); k.decal('grime', -4.0, 0, -9.5, 'floor', 12, 2.2, 0, 0.6); k.decal('water', 1.6, 0, -9.0, 'floor', 2.4, 1.6, 0.4, 0.8);

    // ------------------------------------------------ the forklift (static), parked in the marshalling area
    const forklift = (x, z, ry, forkY = 0.12) => {
      const c = Math.cos(ry), s = Math.sin(ry), P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
      const bx = (skin, tint, w, h, d, lx, y, lz, o = {}) => { const [px, pz] = P(lx, lz); k.det.box(skin, tint, w, h, d, { x: px, y, z: pz, ry, b: o.b ?? 0.02, ...o }); };
      const Y = 0xe8b820, DK2 = 0x2a2c30;
      bx('paint', Y, 1.05, 0.55, 1.9, 0, 0.5, 0);               // chassis
      bx('paint', DK2, 1.1, 0.75, 0.55, 0, 0.75, -0.85);        // counterweight
      bx('paint', Y, 1.0, 0.25, 0.5, 0, 1.2, -0.82);
      bx('vinyl', 0x1a1a1a, 0.5, 0.1, 0.5, 0, 0.95, -0.25); bx('vinyl', 0x1a1a1a, 0.5, 0.55, 0.1, 0, 1.2, -0.5);   // seat
      for (const sx of [-0.48, 0.48]) for (const lz of [0.6, -0.55]) bx('steel', DK2, 0.06, 1.45, 0.06, sx, 1.45 + 0.05, lz, { b: 0.006 });   // overhead guard posts
      bx('steel', DK2, 1.02, 0.05, 1.25, 0, 2.2, 0.03, { b: 0.006 }); for (let lz = -0.45; lz < 0.6; lz += 0.2) bx('steel', DK2, 1.0, 0.04, 0.03, 0, 2.17, lz);
      const [wx, wz] = P(0, 0.35); k.det.torus('rubber', 0x1a1a1a, 0.15, 0.018, { x: wx, y: 1.2, z: wz, rx: -0.9, ry, ts: 14 });
      for (const sx of [-0.52, 0.52]) for (const [lz, rr] of [[0.6, 0.28], [-0.7, 0.24]]) { const [px, pz] = P(sx, lz); k.det.cyl('rubber', 0x1a1a1a, rr, 0.22, { x: px, y: rr, z: pz, rz: HP, ry, c: true, seg: 14 }); k.det.cyl('paint', Y, rr * 0.55, 0.23, { x: px, y: rr, z: pz, rz: HP, ry, c: true, seg: 10 }); }
      for (const sx of [-0.35, 0.35]) bx('steel', 0x3a3e44, 0.1, 2.4, 0.1, sx, 1.2, 1.0);   // mast
      bx('steel', 0x3a3e44, 0.82, 0.08, 0.1, 0, 2.38, 1.0);
      bx('steel', 0x4a4e54, 0.86, 0.5, 0.05, 0, forkY + 0.3, 1.08);   // carriage
      for (const sx of [-0.28, 0.28]) { bx('steel', 0x2a2c30, 0.1, 0.05, 1.1, sx, forkY + 0.025, 1.65, { b: 0.004 }); bx('steel', 0x2a2c30, 0.1, 0.5, 0.05, sx, forkY + 0.25, 1.12, { b: 0.004 }); }
      const [lx1, lz1] = P(0.4, 1.0); k.det.sphere('plain', 0xfff0c0, 0.05, { x: lx1, y: 2.0, z: lz1, glow: 2.5 }); const [lx2, lz2] = P(0, -1.1); k.det.sphere('plain', 0xffa020, 0.05, { x: lx2, y: 2.3, z: lz2, glow: 3 });
      const cs = [P(-0.6, -1.15), P(0.6, -1.15), P(0.6, 1.1), P(-0.6, 1.1)], xs = cs.map(q => q[0]), zs = cs.map(q => q[1]);
      k.solid(Math.min(...xs), 0, Math.min(...zs), Math.max(...xs), 2.25, Math.max(...zs));
      const fs = [P(-0.35, 1.1), P(0.35, 2.2)]; k.solid(Math.min(fs[0][0], fs[1][0]), forkY, Math.min(fs[0][1], fs[1][1]), Math.max(fs[0][0], fs[1][0]), forkY + 0.05, Math.max(fs[0][1], fs[1][1]), { shadow: false });
    };
    forklift(7.2, -7.0, HP, 0.12);          // facing +x, forks towards dock 1
    pallet(9.0, 0, -7.0, false, 1.1); pallet(9.0, 0, -4.4, true); pallet(9.0, 0, -3.2, true); pallet(7.6, 0, -3.8, false, 0.8);
    pallet(7.6, 0, 0.2, false, 1.3); pallet(9.0, 0, 0.8, true);
    k.pile('pallet', 5.4, -10.6, 5, 0.05); k.pile('pallet', 6.8, -10.8, 3, -0.08);
    k.decal('oil', 7.3, 0, -7.4, 'floor', 1.0, 0.8, 0.2); k.decal('oil', 8.6, 0, -2.6, 'floor', 0.8, 0.6, 1.2); k.decal('grime', 8.0, 0, -4.5, 'floor', 6, 12, 0, 0.5);
    k.decal('water', 6.0, 0, -1.4, 'floor', 2.6, 1.6, 1.0, 0.8); k.decal('water', 10.0, 0, -6.6, 'floor', 1.6, 1.2, 0.2, 0.7);

    // ------------------------------------------------ crates you can climb (static), in the arena's corners
    const crate = (x0, y0, z0, s, h = s) => {
      k.box(x0, y0, z0, x0 + s, y0 + h, z0 + s, 'plywood', { tint: [0.95, 0.85, 0.7] });
      const m = s / 2;
      for (const [fx2, fz2, face] of [[x0 + m, z0 - 0.012, 'z'], [x0 + m, z0 + s + 0.012, 'Z'], [x0 - 0.012, z0 + m, 'x'], [x0 + s + 0.012, z0 + m, 'X']]) {
        const ax = face === 'z' || face === 'Z';
        for (const yy of [y0 + 0.05, y0 + h - 0.05]) k.det.box('wood2', 0xc89a68, ax ? s + 0.02 : 0.024, 0.1, ax ? 0.024 : s + 0.02, { x: fx2, y: yy, z: fz2, b: 0.004 });
        for (const t of [-1, 1]) k.det.box('wood2', 0xc89a68, ax ? 0.1 : 0.024, h - 0.2, ax ? 0.024 : 0.1, { x: ax ? fx2 + t * (m - 0.05) : fx2, y: y0 + h / 2, z: ax ? fz2 : fz2 + t * (m - 0.05), b: 0.004 });
        const d = Math.hypot(s - 0.2, h - 0.2); k.det.box('wood2', 0xb88a58, ax ? d : 0.022, 0.09, ax ? 0.022 : d, { x: fx2, y: y0 + h / 2, z: fz2, rz: ax ? Math.atan2(h - 0.2, s - 0.2) : 0, rx: ax ? 0 : Math.atan2(h - 0.2, s - 0.2), b: 0 });
      }
      fx.add('lit', 'fragile', x0 + m, y0 + h * 0.55, z0 + s + 0.03, '+z', s * 0.6, s * 0.3, 0.9);
    };
    crate(-7.6, 0, -1.4, 1.2); crate(-7.6, 0, -0.2, 1.2, 0.6); crate(-7.5, 1.2, -1.3, 1.0); crate(-8.8, 0, -1.4, 1.2, 1.2);
    crate(5.8, 0, 3.6, 1.2); crate(7.0, 0, 3.6, 1.2, 0.6); crate(5.9, 1.2, 3.7, 1.0); crate(5.8, 0, 4.8, 1.2, 1.2); crate(5.9, 1.2, 4.9, 1.0, 1.0); crate(5.95, 2.2, 5.0, 0.8, 0.8);
    k.scatter(-6.4, 7.0, 3.0, 11.0, { crate: 3, boxL: 2, boxM: 2, tyre: 1, trashcan: 1, cone: 2, barrier: 1, bucket: 1 }, 11, { pad: 0.2 });
    k.scatter(-6.5, -4.8, 3.4, -3.2, { crate: 2, cone: 2, boxM: 1 }, 4, { pad: 0.3 });

    // ------------------------------------------------ the site office (a portable cabin in the south-west corner)
    const OB = [[0, 2.8, 'metal', [1.0, 0.98, 0.9]]], OX = -6.5, OZ = 6.0, OH = 2.8;
    const on = slabWall(k, -12, OZ, OX + 0.06, OZ, { t: 0.12, h: OH, bands: OB, ops: [{ at: 2.0, w: 2.2, y0: 1.0, y1: 2.0 }] });
    const oe = slabWall(k, OX, OZ - 0.06, OX, 12, { t: 0.12, h: OH, bands: OB, ops: [{ at: 1.15, w: 1.05, y1: 2.1 }, { at: 3.8, w: 2.4, y0: 1.0, y1: 2.0 }] });
    for (const op of on) casing(k, op, true, OZ, 0.12, 'paint', 0x6a7078, 0.05); for (const op of oe) casing(k, op, false, OX, 0.12, 'paint', 0x6a7078, 0.05);
    k.box(-12, OH, OZ - 0.1, OX + 0.1, OH + 0.18, 12, 'metal', { tint: [0.55, 0.57, 0.6] });
    k.box(-11.99, 0.01, OZ + 0.06, -11.97, OH, 11.99, 'paneling', { collide: false, shadow: false, faces: 'X' }); k.box(-11.99, 0.01, 11.97, OX - 0.06, OH, 11.99, 'paneling', { collide: false, shadow: false, faces: 'z' });
    k.floor(-12, OZ, OX, 12, 'linoleum', { y: 0.005, tint: [0.75, 0.75, 0.72] });
    for (const op of [on[0]]) panes.push({ x: (op.a + op.b) / 2, y: 1.5, z: OZ, face: '+z', w: op.b - op.a, h: 1.0 });
    panes.push({ x: OX, y: 1.5, z: (oe[1].a + oe[1].b) / 2, face: '+x', w: oe[1].b - oe[1].a, h: 1.0 });
    k.solid(on[0].a, 1.0, OZ - 0.04, on[0].b, 2.0, OZ + 0.04, { shadow: false }); k.solid(OX - 0.04, 1.0, oe[1].a, OX + 0.04, 2.0, oe[1].b, { shadow: false });
    k.door({ x: OX, z: oe[0].b - 0.01, w: oe[0].b - oe[0].a - 0.03, h: 2.05, base: HP, style: 'flush', tint: 0x8a9aa8, both: true });   // the office door: a real one (doors.js), shut
    sign('office', OX - 0.07, 2.35, oe[0].a + 0.45, '-x', 0.7, 0.18); sign('knock', OX - 0.07, 1.55, oe[0].b + 0.35, '-x', 0.42, 0.11);
    // inside: desk with a computer, filing, the kettle corner, calendar and board
    k.det.box('wood2', 0x9a7050, 1.6, 0.04, 0.75, { x: -10.6, y: 0.74, z: 11.5, b: 0.006 }); k.det.box('paint', 0x6a7078, 0.4, 0.72, 0.7, { x: -11.2, y: 0.36, z: 11.5 }); k.det.box('paint', 0x6a7078, 0.04, 0.72, 0.7, { x: -9.82, y: 0.36, z: 11.5 });
    k.solid(-11.4, 0, 11.12, -9.8, 0.76, 11.88);
    k.det.box('plastic', 0x2a2c30, 0.5, 0.34, 0.04, { x: -10.7, y: 1.0, z: 11.72, b: 0.008 }); k.det.box('plastic', 0x2a2c30, 0.05, 0.16, 0.05, { x: -10.7, y: 0.84, z: 11.74 });
    fx.add('glow', 'screen', -10.7, 1.0, 11.698, '-z', 0.46, 0.29, 0.95); k.lamp(-10.7, 1.0, 11.3, 0xa8c8ff, 0.3, 2.2);
    k.scatter(-11.35, 11.15, -9.85, 11.6, { mug: 1, magazine: 1, radio: 1, clock: 1 }, 3, { y: 0.76, pad: 0.02 });
    k.place('chair', -10.6, 0, 10.8, PI + 0.3);
    k.place('filecab', -12, 0, 9.4, HP, { back: true }); k.place('filecab', -12, 0, 8.85, HP, { back: true });
    const ot = k.place('table', -8.2, 0, 11.4, 0); k.fillShelf(ot, OFFICE, 0.85);
    k.place('chair', -8.7, 0, 10.6, 0.4); k.place('chair', -7.6, 0, 10.7, -0.3);
    const osh = k.place('woodshelf', -12, 0, 7.2, HP, { back: true }); k.fillShelf(osh, { filebox: 3, book: 3, magazine: 2, boxS: 2, frame: 1, mug: 1 }, 0.8);
    sign('calendar', -11.96, 1.6, 10.4, '+x', 0.4, 0.6); sign('board', -9.0, 1.65, 11.96, '-z', 1.6, 0.8);
    // its strip light and the glow it throws out of the windows
    k.det.box('paint', 0xe8e8e2, 1.24, 0.06, 0.18, { x: -9.3, y: OH - 0.05, z: 9.0, b: 0.008 }); k.det.box('plain', 0xf4f8ff, 1.18, 0.03, 0.1, { x: -9.3, y: OH - 0.09, z: 9.0, glow: 2.6 });
    k.lamp(-9.3, OH - 0.3, 9.0, 0xf0f4ff, 1.4, 6); k.lamp(-9.3, 1.5, 7.0, 0xe8f0ff, 0.5, 4);
    k.decal('mud', OX + 0.6, 0, 7.1, 'floor', 0.9, 0.9, 1.4); k.decal('mud', OX - 0.5, 0.006, 7.2, 'floor', 0.8, 0.8, 1.5);
    // things stored on the cabin roof
    k.scatter(-11.6, 6.3, -7.0, 11.6, { boxL: 2, boxM: 2, tyre: 1, bin: 1 }, 5, { y: OH + 0.18, pad: 0.05 });

    // ------------------------------------------------ the maintenance corner (west)
    const wb = k.place('workbench', -12, 0, -2.2, HP, { back: true });
    k.fillShelf(wb, MAINT, 0.85, { levels: [0] }); k.fillShelf(wb, { toolbox: 1, paintcan: 2, motoroil: 2, gascan: 1, bucket: 1 }, 0.9, { levels: [1] });
    for (const z of [0.6, 2.0]) { const s = k.place('metalshelf', -12, 0, z, HP, { back: true }); k.fillShelf(s, SHELF, 0.8); }
    sign('board', -11.98, 1.8, -2.2, '+x', 1.0, 0.5, 0.8);
    // oil drums
    const drum = (x, z, col, y = 0) => { k.det.lathe('paint', col, [[0, 0], [0.29, 0], [0.3, 0.02], [0.3, 0.28], [0.31, 0.3], [0.3, 0.32], [0.3, 0.58], [0.31, 0.6], [0.3, 0.62], [0.3, 0.86], [0.29, 0.88], [0, 0.88]], { seg: 16, x, y, z }); k.det.cyl('steel', 0x8a8a8a, 0.03, 0.01, { x: x + 0.15, y: y + 0.88, z, seg: 8 }); k.solid(x - 0.3, y, z - 0.3, x + 0.3, y + 0.88, z + 0.3); };
    drum(-11.4, 3.4, 0x1d4fa0); drum(-10.8, 3.6, 0x1d4fa0); drum(-11.3, 4.05, 0xc8202a); drum(-10.7, 4.25, 0x2a6a3a); drum(-11.4, 3.4 + 0.0, 0x1d4fa0, 0.88);
    k.det.cyl('paint', 0x1d4fa0, 0.3, 0.88, { x: -9.9, y: 0.3, z: 4.6, rz: HP, ry: 0.4, c: true, seg: 16 }); k.solid(-10.35, 0, 4.3, -9.45, 0.6, 4.9);   // one on its side
    k.decal('oil', -10.6, 0, 3.8, 'floor', 1.8, 1.4, 0.3); k.decal('oil', -9.6, 0, 4.8, 'floor', 1.4, 0.8, 1.0);
    // the air compressor
    k.det.cyl('paint', 0xc8202a, 0.28, 1.1, { x: -11.2, y: 0.4, z: -4.3, rz: HP, c: true, seg: 14 }); k.det.box('paint', 0x2a2c30, 0.5, 0.35, 0.5, { x: -11.2, y: 0.85, z: -4.3, b: 0.02 });
    for (const sx of [-0.4, 0.4]) k.det.cyl('rubber', 0x1a1a1a, 0.1, 0.06, { x: -11.2 + sx, y: 0.1, z: -3.98, rx: HP, c: true, seg: 10 });
    k.det.tube('rubber', 0xc8202a, [[-11.0, 0.9, -4.2], [-10.6, 0.3, -3.6], [-10.2, 0.02, -3.0], [-10.6, 0.02, -2.6], [-11.0, 0.02, -2.9]], 0.012, { seg: 6, n: 24 });
    k.solid(-11.5, 0, -4.9, -10.9, 1.05, -3.7);
    k.pile('tyre', -9.2, -4.6, 4); k.pile('tyre', -8.6, -4.0, 3);
    k.scatter(-11.2, -1.2, -8.6, 2.8, { gascan: 1, carbattery: 1, bucket: 1, pipe: 2, crowbar: 1, sledge: 1, cordreel: 1, shopvac: 1 }, 7, { pad: 0.08 });
    k.decal('grime', -10.4, 0, -0.4, 'floor', 3.4, 8.0, 0, 0.55);

    // ------------------------------------------------ the south-east: a van by the charging bay
    k.place('van', 9.4, 0, 8.4, 0);
    k.det.box('paint', 0x3a3e44, 0.5, 1.5, 0.3, { x: 11.75, y: 0.75, z: 4.6, b: 0.02 }); fx.add('glow', 'chargebay', 11.59, 1.85, 4.6, '-x', 0.6, 0.3, 0.7);
    k.det.sphere('plain', 0x30ff50, 0.03, { x: 11.49, y: 1.2, z: 4.5, glow: 2.4 }); k.det.tube('rubber', 0x1a1a1a, [[11.5, 0.8, 4.7], [11.2, 0.3, 4.9], [10.8, 0.02, 4.6], [10.5, 0.02, 4.2]], 0.015, { seg: 6, n: 16 });
    k.solid(11.5, 0, 4.45, 12, 1.5, 4.75);
    for (let t = 0; t < 3.0; t += 0.5) k.det.box('l_hazard', 0xffffff, 0.08, 0.004, 0.5, { x: 9.8, y: 0.003, z: 3.4 + t + 0.25, b: 0 });
    k.place('dumpster', 11.0, 0, 11.4, PI, { back: false });
    k.pile('tyre', 11.3, 6.8, 3); k.scatter(7.5, 3.2, 11.4, 6.2, { carbattery: 1, gascan: 1, cone: 1, trashbag: 2, boxM: 1 }, 5, { pad: 0.1 });
    k.decal('oil', 9.4, 0, 7.6, 'floor', 1.6, 1.2, 0.4); k.decal('oil', 9.2, 0, 9.6, 'floor', 1.0, 0.8, 2.0); k.decal('water', 4.8, 0, 9.0, 'floor', 3.0, 2.0, 0.6, 0.8);

    // ------------------------------------------------ hanging high-bay lamps (a couple dead), the arena's puddles
    const highbay = (x, z, on = true, p = 7) => {
      k.det.rod('steel', 0x2a2c30, 0.008, C - 0.9 - 5.55, { x, y: (C - 0.9 + 5.55) / 2, z, rz: HP });
      k.det.lathe('paint', 0x3a4048, [[0.05, 0.38], [0.12, 0.36], [0.34, 0.04], [0.36, 0], [0.33, 0], [0.1, 0.33], [0.05, 0.34]], { seg: 16, x, y: 5.2, z });
      k.det.cyl('paint', 0x2a2c30, 0.07, 0.12, { x, y: 5.55, z, seg: 10 });
      k.det.sphere('plain', on ? 0xfff0d0 : 0x8a8a80, 0.09, { x, y: 5.32, z, ws: 10, hs: 6, glow: on ? 3.4 : 0 });
      if (on) { k.lamp(x, 5.1, z, 0xffcf90, p, 13); k.halo(x, 5.22, z, 0xffd8a0, 0.7); }
    };
    for (const x of [-8.5, -3, 2.5, 8]) for (const z of [-9.4, -3.4, 2.6, 8.6]) highbay(x, z, !((x === 2.5 && z === 8.6) || (x === -8.5 && z === 2.6)), z === -9.4 ? 5 : 7);
    k.decal('water', -1.6, 0, 1.6, 'floor', 3.2, 2.2, 0.4, 0.9); k.decal('water', 2.8, 0, -2.8, 'floor', 2.0, 1.4, 1.8, 0.8); k.decal('oil', 0.6, 0, -0.4, 'floor', 1.2, 0.9, 0.9);
    k.decal('crack', -3.0, 0, 3.6, 'floor', 3.0, 1.0, 0.3); k.decal('crack', 3.6, 0, 7.6, 'floor', 2.6, 0.9, 2.1); k.decal('grime', 0, 0, 2.0, 'floor', 12, 10, 0, 0.35);
    k.decal('water', 0.5, C - 0.01, 1.5, 'ceil', 2.0, 1.6, 0.4, 0.7); k.decal('rustdrip', -11.99, 3.6, 7.0 - 4, '+x', 0.6, 1.4); k.decal('rustdrip', 6.6, 3.8, 11.99, '-z', 0.6, 1.4);
    k.decal('salt', -11.99, 0.5, -8.6, '+x', 3.0, 0.8); k.decal('mould', 11.99, 0.5, 8.0, '-x', 2.0, 0.8);

    k.finish();
    fx.build();
    glass(k, panes, [0.5, 0.62, 0.66]);
  },
};
