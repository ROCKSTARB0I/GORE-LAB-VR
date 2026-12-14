// Everything written, printed or lit up in the LOW GEAR: the road sign, the neons, the tin signs, posters, number
// plates, the chalkboard, the jukebox's face, the dartboard. One picture, three kinds of sticker: glow (lit from
// inside), lit (painted: takes the room's baked light) and add (neon tubes). Every name in here is made up.
import * as THREE from '../../vendor/three.module.js';
const PI = Math.PI, TAU = PI * 2, AW = 2048, AH = 1536, CELLS = {}, DRAW = [];
const cell = (n, x, y, w, h, fn) => { CELLS[n] = [x, y, w, h]; DRAW.push([n, fn]); };
export function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const SANS = '"Helvetica Neue", Helvetica, Arial, Roboto, sans-serif', HEAVY = '"Arial Black", "Helvetica Neue", Helvetica, Arial, Roboto, sans-serif';
const SLAB = 'Rockwell, "Roboto Slab", Georgia, serif', SERIF = 'Georgia, "Times New Roman", serif', COND = '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif';
const SCRIPT = '"Brush Script MT", "Snell Roundhand", "Dancing Script", cursive', HAND = '"Marker Felt", "Chalkboard SE", "Comic Sans MS", cursive';
function font(g, z, o) { g.font = `${o.style ?? ''} ${o.weight ?? 'bold'} ${z}px ${o.font ?? SANS}`; }
export function txt(g, s, x, y, size, col, o = {}) {
  g.save(); let z = size; font(g, z, o); while (o.maxW && g.measureText(s).width > o.maxW && z > 6) { z--; font(g, z, o); }
  g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle'; if (o.rot) { g.translate(x, y); g.rotate(o.rot); x = y = 0; }
  if (o.shadow) { g.fillStyle = o.shadow; g.fillText(s, x + z * 0.05, y + z * 0.06); }
  if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.lw ?? z * 0.12; g.strokeStyle = o.stroke; g.strokeText(s, x, y); }
  g.fillStyle = col; g.fillText(s, x, y); g.restore(); return z;
}
const whiten = (hex, k = 0.7) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.round(v + (255 - v) * k))})`; };
// a bent glass tube: its glow, the colour, the hot core
function tube(g, col, lw, path) {
  g.save(); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = g.shadowColor = col;
  g.globalAlpha = 0.28; g.shadowBlur = lw * 6; g.lineWidth = lw * 2.6; path(); g.stroke(); g.globalAlpha = 0.95; g.shadowBlur = lw * 2; g.lineWidth = lw * 1.1; path(); g.stroke();
  g.strokeStyle = whiten(col); g.shadowBlur = 0; g.lineWidth = lw * 0.5; path(); g.stroke(); g.restore();
}
function neon(g, s, x, y, size, col, o = {}) {
  g.save(); let z = size; font(g, z, o); while (o.maxW && g.measureText(s).width > o.maxW && z > 6) { z--; font(g, z, o); } const lw = z * (o.lw ?? 0.06);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = g.shadowColor = col;
  g.globalAlpha = 0.3; g.shadowBlur = lw * 6; g.lineWidth = lw * 2.4; g.strokeText(s, x, y); g.globalAlpha = 0.95; g.shadowBlur = lw * 2; g.lineWidth = lw * 1.1; g.strokeText(s, x, y);
  g.globalAlpha = 1; g.shadowBlur = 0; g.strokeStyle = whiten(col); g.lineWidth = lw * 0.5; g.strokeText(s, x, y); g.restore();
}
function age(g, w, h, r, k = 1, rust = 0) {
  g.save(); g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 40 * k; i++) { g.fillStyle = `rgba(50,38,24,${0.04 + r() * 0.1})`; g.beginPath(); g.ellipse(r() * w, r() * h, 3 + r() * 22, 2 + r() * 14, r() * 3, 0, TAU); g.fill(); }
  for (let i = 0; i < 22 * rust; i++) { const e = r() < 0.7, x = e ? (r() < 0.5 ? r() * 14 : w - r() * 14) : r() * w, y = e ? r() * h : (r() < 0.5 ? r() * 10 : h - r() * 10), s = 3 + r() * 12; const q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(110,48,18,.9)'); q.addColorStop(0.6, 'rgba(120,60,24,.55)'); q.addColorStop(1, 'rgba(120,60,24,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2.6); }
  for (let i = 0; i < 260 * k; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.1)'; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1); }
  g.restore();
}
const frame = (g, w, h, o, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.strokeRect(o, o, w - o * 2, h - o * 2); };
// a big cog with a 1 in it: the bar's badge
function cog(g, x, y, R, col, inner) {
  g.save(); g.translate(x, y); g.fillStyle = col; g.beginPath(); const N = 12; for (let i = 0; i < N; i++) { for (const [a, q] of [[-0.3, 0.82], [-0.2, 1], [0.2, 1], [0.3, 0.82]]) { const t = (i + a) / N * TAU; g.lineTo(Math.sin(t) * R * q, -Math.cos(t) * R * q); } } g.closePath(); g.fill();
  g.fillStyle = inner; g.beginPath(); g.arc(0, 0, R * 0.6, 0, TAU); g.fill(); g.restore();
}
// ------------------------------------------------------------------ the road: pole sign and its letter board
cell('road', 0, 0, 768, 320, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#f3e2b4'); q.addColorStop(0.5, '#fff3cf'); q.addColorStop(1, '#ecd59c'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = '#8a1a12'; g.fillRect(0, h * 0.7, w, h * 0.3); frame(g, w, h, 9, '#3a1408', 10);
  cog(g, 110, 112, 84, '#8a1a12', '#fff0c6'); txt(g, '1', 110, 116, 78, '#8a1a12', { font: SLAB });
  txt(g, 'LOW GEAR', 470, 112, 150, '#7c150e', { font: SLAB, maxW: 520, shadow: 'rgba(60,20,4,.35)' });
  txt(g, 'ROADHOUSE  ·  COLD BEER  ·  POOL', w / 2, h * 0.85, 44, '#fff0c6', { font: COND, maxW: w - 70 });
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(60,40,10,.10)'; g.beginPath(); g.arc((i * 97) % w, (i * 53) % h, 2 + i % 5, 0, TAU); g.fill(); }   // moths and muck behind the plastic
});
cell('board', 768, 0, 640, 256, (g, w, h, r) => {
  g.fillStyle = '#efeadb'; g.fillRect(0, 0, w, h); for (let i = 1; i < 4; i++) { g.fillStyle = 'rgba(90,80,60,.4)'; g.fillRect(0, i * h / 4 - 2, w, 4); }
  const L = [['FRI + SAT  LIVE ROCK', '#161616'], ['LUGNUT REVIVAL  9 PM', '#a01810'], ['WED  2.50 PITCHERS', '#161616'], ['WE DO NOT CASH CHECKS', '#161616']];
  L.forEach(([s, c], i) => { let x = 24; const z = 50; font(g, z, { font: COND }); const wd = g.measureText(s).width, k = Math.min(1, (w - 50) / wd); for (const ch of s) { const cw = g.measureText(ch).width * k; g.save(); g.translate(x + cw / 2, (i + 0.5) * h / 4 + (r() - 0.5) * 4); g.rotate((r() - 0.5) * 0.05); g.scale(k, 1); font(g, z, { font: COND }); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(ch, 0, 2); g.restore(); x += cw; } });
  age(g, w, h, r, 0.6);
});
cell('name', 1408, 0, 640, 256, (g, w, h) => {   // over the door, in tubes
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); neon(g, 'Low Gear', w / 2, 100, 150, '#ff4a1c', { font: SCRIPT, maxW: w - 60, lw: 0.05 });
  neon(g, 'ROADHOUSE', w / 2, 200, 46, '#ffc23a', { font: COND, maxW: w * 0.6 }); tube(g, '#ffc23a', 5, () => { g.beginPath(); g.moveTo(50, 200); g.lineTo(118, 200); g.moveTo(w - 118, 200); g.lineTo(w - 50, 200); });
});
// ------------------------------------------------------------------ beer neons
cell('n_tanner', 0, 320, 384, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); neon(g, 'Old Tanner', w / 2, 96, 84, '#ff3020', { font: SCRIPT, maxW: w - 40 }); neon(g, 'LAGER', w / 2, 170, 40, '#ffd060', { font: COND }); tube(g, '#ffd060', 5, () => { g.beginPath(); g.ellipse(w / 2, h / 2, w / 2 - 18, h / 2 - 18, 0, 0, TAU); }); });
cell('n_nail', 384, 320, 384, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); neon(g, 'BENT NAIL', w / 2, 80, 62, '#36b8ff', { font: HEAVY, maxW: w - 50 }); neon(g, 'PALE ALE', w / 2, 140, 30, '#ffffff', { font: COND }); tube(g, '#ffb030', 6, () => { g.beginPath(); g.moveTo(70, 190); g.lineTo(84, 214); g.moveTo(77, 202); g.lineTo(200, 200); g.quadraticCurveTo(250, 200, 280, 224); g.lineTo(312, 236); }); });
cell('n_badger', 768, 320, 384, 256, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); neon(g, 'Tin Badger', w / 2, 190, 64, '#30e070', { font: SCRIPT, maxW: w - 50 }); neon(g, 'STOUT', w / 2, 236, 22, '#ffffff', { font: COND });
  tube(g, '#f4f4ff', 5, () => { g.beginPath(); g.moveTo(120, 120); g.quadraticCurveTo(130, 60, 190, 50); g.quadraticCurveTo(252, 60, 264, 120); g.moveTo(192, 52); g.lineTo(192, 128); g.moveTo(150, 130); g.quadraticCurveTo(192, 156, 234, 130); });
  tube(g, '#30e070', 4, () => { g.beginPath(); g.arc(160, 100, 8, 0, TAU); g.moveTo(232, 100); g.arc(224, 100, 8, 0, TAU); g.moveTo(142, 62); g.arc(134, 62, 10, 0, TAU); g.moveTo(258, 62); g.arc(250, 62, 10, 0, TAU); });
});
cell('n_creek', 1152, 320, 384, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); neon(g, 'SLOW CREEK', w / 2, 84, 54, '#ffae28', { font: SLAB, maxW: w - 50 }); neon(g, 'BOURBON', w / 2, 140, 34, '#ff4a28', { font: COND }); tube(g, '#3a8cff', 6, () => { g.beginPath(); for (let k = 0; k < 2; k++) { g.moveTo(60, 186 + k * 24); for (let i = 0; i < 4; i++) g.quadraticCurveTo(93 + i * 66, (i & 1 ? 204 : 168) + k * 24, 126 + i * 66, 186 + k * 24); } }); });
cell('n_open', 1536, 320, 256, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); neon(g, 'OPEN', w / 2, h / 2, 62, '#ff2838', { font: HEAVY, maxW: w - 60 }); tube(g, '#3a78ff', 6, () => { g.beginPath(); g.roundRect(14, 14, w - 28, h - 28, 30); }); });
cell('n_pool', 1536, 448, 256, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); neon(g, 'POOL', 150, h / 2, 54, '#30d8ff', { font: HEAVY, maxW: 150 }); tube(g, '#ff9a20', 5, () => { g.beginPath(); g.arc(42, 64, 24, 0, TAU); g.moveTo(52, 64); g.arc(42, 64, 10, 0, TAU); }); });
cell('n_live', 1792, 320, 256, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); neon(g, 'LIVE', w / 2, 42, 44, '#ff3048', { font: HEAVY }); neon(g, 'MUSIC', w / 2, 92, 38, '#ffd040', { font: HEAVY }); });
cell('exit', 1792, 448, 256, 128, (g, w, h) => { g.fillStyle = '#e8e2d4'; g.fillRect(0, 0, w, h); txt(g, 'EXIT', w / 2, h / 2 + 2, 88, '#c41810', { font: HEAVY, maxW: w - 30 }); });
// ------------------------------------------------------------------ behind the bar
cell('mirror', 0, 576, 1024, 224, (g, w, h, r) => {   // an old mirror: the room in it, soft and brown, the silver going at the edges
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#1c130d'); q.addColorStop(0.45, '#33221a'); q.addColorStop(1, '#1a100a'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.save(); g.filter = 'blur(7px)';
  for (let i = 0; i < 26; i++) { const x = r() * w, s = 14 + r() * 30; g.fillStyle = `rgba(${20 + r() * 50 | 0},${14 + r() * 24 | 0},${10 + r() * 26 | 0},.8)`; g.beginPath(); g.ellipse(x, h * 0.62, s * 0.5, s * 0.6, 0, 0, TAU); g.fill(); g.fillRect(x - s * 0.8, h * 0.72, s * 1.6, h); }   // heads and shoulders
  for (const [x, y, s, c] of [[90, 60, 26, '255,170,80'], [300, 52, 22, '255,190,110'], [520, 70, 60, '255,206,130'], [720, 50, 24, '255,170,80'], [930, 60, 24, '255,176,90'], [190, 110, 26, '255,60,30'], [640, 104, 22, '60,160,255'], [820, 112, 24, '70,230,120'], [420, 116, 18, '255,60,60']]) { const z = g.createRadialGradient(x, y, 0, x, y, s); z.addColorStop(0, `rgba(${c},.95)`); z.addColorStop(1, `rgba(${c},0)`); g.fillStyle = z; g.fillRect(x - s, y - s, s * 2, s * 2); }
  g.restore(); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(12,8,5,${0.2 + r() * 0.5})`; const e = r(); g.beginPath(); g.arc(e < 0.5 ? r() * w : (r() < 0.5 ? r() * 22 : w - r() * 22), e < 0.5 ? (r() < 0.5 ? r() * 14 : h - r() * 14) : r() * h, 1 + r() * 6, 0, TAU); g.fill(); }
  g.strokeStyle = 'rgba(210,170,90,.75)'; g.lineWidth = 2; g.strokeRect(22, 18, w - 44, h - 36); txt(g, 'LOW GEAR', w / 2, 46, 34, 'rgba(226,186,104,.8)', { font: SLAB }); txt(g, 'EST. 1971', w / 2, 78, 17, 'rgba(226,186,104,.7)', { font: SERIF });
});
cell('menu', 1024, 576, 512, 256, (g, w, h, r) => {
  g.fillStyle = '#17201c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 50; i++) { g.fillStyle = `rgba(220,230,220,${0.01 + r() * 0.03})`; g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 60, 8 + r() * 20, r() * 3, 0, TAU); g.fill(); }
  txt(g, 'ON TAP', 130, 30, 32, '#ffe9a8', { font: HAND }); txt(g, 'FROM THE KITCHEN', 378, 30, 26, '#ffe9a8', { font: HAND, maxW: 220 });
  [['Old Tanner Lager', '4'], ['Shot of the Night', '3'], ['House Vodka', '5'], ['Rum + Cola', '6'], ['Pitcher', '14'], ['Water', '0']].forEach(([a, b], i) => { txt(g, a, 22, 68 + i * 29, 21, '#e8efe8', { font: HAND, align: 'left', weight: '', maxW: 180 }); txt(g, b, 238, 68 + i * 29, 22, '#ffb0a0', { font: HAND, align: 'right' }); });
  [['Burger + fries', '9'], ['Wings (10)', '10'], ['Chili', '6'], ['Fried pickles', '6'], ['Kitchen shuts 11', '']].forEach(([a, b], i) => { txt(g, a, 276, 68 + i * 29, 21, '#e8efe8', { font: HAND, align: 'left', weight: '', maxW: 180 }); txt(g, b, 492, 68 + i * 29, 22, '#ffb0a0', { font: HAND, align: 'right' }); });
  txt(g, 'TIP YOUR BARTENDER. SHE KNOWS WHERE YOU PARKED.', w / 2, 240, 16, '#b8d8ff', { font: HAND, maxW: w - 30 }); frame(g, w, h, 2, '#5a3a1c', 8);
});
cell('juke', 1536, 576, 256, 384, (g, w, h, r) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#ffd27a'); q.addColorStop(0.35, '#ff9a3a'); q.addColorStop(1, '#6a1408'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff5d8'; g.fillRect(18, 22, w - 36, 150); g.strokeStyle = '#b03010'; for (let i = 0; i < 2; i++) for (let j = 0; j < 8; j++) { const x = 24 + i * 106, y = 28 + j * 18; g.fillStyle = j & 1 ? '#fff' : '#ffeecb'; g.fillRect(x, y, 100, 15); g.fillStyle = '#b82a18'; g.fillRect(x, y, 14, 15); g.fillStyle = '#3a3a3a'; g.fillRect(x + 18, y + 3, 30 + r() * 44, 3); g.fillRect(x + 18, y + 9, 24 + r() * 40, 2); }
  for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#fff' : '#ffc23a'; g.beginPath(); g.roundRect(24 + i * 21, 186, 17, 14, 3); g.fill(); }
  for (let y = 216; y < h - 16; y += 9) { g.fillStyle = y % 2 ? 'rgba(40,8,2,.9)' : 'rgba(60,14,4,.9)'; g.fillRect(26, y, w - 52, 5); } txt(g, '3 PLAYS  $1', w / 2, 205, 12, '#3a0c04', {});
});
cell('tv', 1792, 576, 256, 160, (g, w, h) => {   // the game, with the sound down
  g.fillStyle = '#2f7a38'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = i & 1 ? '#37883f' : '#2c7034'; g.fillRect(i * 32, 30, 32, h); } g.fillStyle = '#7a9ab8'; g.fillRect(0, 0, w, 34); for (let i = 0; i < 200; i++) { g.fillStyle = ['#c84', '#a33', '#eee', '#335'][i % 4]; g.fillRect((i * 37) % w, 6 + (i * 13) % 26, 3, 3); }
  g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(i * 34 - 10, h); g.lineTo(i * 30 + 6, 34); g.stroke(); }
  for (let i = 0; i < 14; i++) { const x = 60 + (i * 41) % 140, y = 60 + (i * 29) % 64; g.fillStyle = i & 1 ? '#f4f4f4' : '#9a1c1c'; g.fillRect(x, y, 6, 8); g.fillStyle = '#d8b060'; g.fillRect(x + 1, y + 8, 2, 5); g.fillRect(x + 4, y + 8, 2, 5); g.beginPath(); g.arc(x + 3, y - 2, 2.6, 0, TAU); g.fill(); }
  g.fillStyle = 'rgba(0,0,30,.8)'; g.fillRect(12, h - 26, 128, 18); txt(g, 'HOME 17  AWAY 14   4TH', 76, h - 16, 11, '#fff', {});
});
cell('dart', 1280, 832, 256, 256, (g, w) => {
  const c = w / 2, R = c - 6, N = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]; g.fillStyle = '#0c0c0c'; g.beginPath(); g.arc(c, c, R, 0, TAU); g.fill();
  const ring = (a, b, A, B) => { for (let i = 0; i < 20; i++) { const t = (i - 0.5) / 20 * TAU - PI / 2; g.fillStyle = i & 1 ? B : A; g.beginPath(); g.arc(c, c, b * R, t, t + TAU / 20); g.arc(c, c, a * R, t + TAU / 20, t, true); g.fill(); } };
  ring(0.07, 0.75, '#151515', '#d8c69a'); ring(0.43, 0.475, '#a8201a', '#1a6a38'); ring(0.715, 0.76, '#a8201a', '#1a6a38'); g.strokeStyle = 'rgba(190,190,190,.8)'; g.lineWidth = 1; for (let i = 0; i < 20; i++) { const t = (i - 0.5) / 20 * TAU; g.beginPath(); g.moveTo(c + Math.sin(t) * R * 0.07, c - Math.cos(t) * R * 0.07); g.lineTo(c + Math.sin(t) * R * 0.77, c - Math.cos(t) * R * 0.77); g.stroke(); }
  for (const q of [0.07, 0.43, 0.475, 0.715, 0.76]) { g.beginPath(); g.arc(c, c, q * R, 0, TAU); g.stroke(); } g.fillStyle = '#1a6a38'; g.beginPath(); g.arc(c, c, R * 0.07, 0, TAU); g.fill(); g.fillStyle = '#b8201a'; g.beginPath(); g.arc(c, c, R * 0.032, 0, TAU); g.fill();
  N.forEach((n, i) => { const t = i / 20 * TAU; txt(g, '' + n, c + Math.sin(t) * R * 0.87, c - Math.cos(t) * R * 0.87, 17, '#e8e4d8', {}); });
});
// ------------------------------------------------------------------ tin signs, posters, plates and the rest of the wall
const tin = [
  (g, w, h) => { g.fillStyle = '#c8281c'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4e6c0'; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.42, h * 0.36, 0, 0, TAU); g.fill(); txt(g, 'Old Tanner', w / 2, h * 0.44, 46, '#b0201a', { font: SCRIPT, maxW: w * 0.7 }); txt(g, 'THE LAGER THAT STAYED', w / 2, h * 0.64, 14, '#3a2410', { font: SERIF, maxW: w * 0.6 }); },
  (g, w, h) => { g.fillStyle = '#f0c420'; g.fillRect(0, 0, w, h); frame(g, w, h, 8, '#141414', 6); txt(g, 'MOTORCYCLE', w / 2, 50, 32, '#141414', { font: HEAVY, maxW: w - 40 }); txt(g, 'PARKING ONLY', w / 2, 92, 28, '#141414', { font: HEAVY, maxW: w - 40 }); txt(g, 'ALL OTHERS WILL BE CRUSHED AND MELTED', w / 2, 140, 14, '#141414', { font: COND, maxW: w - 36 }); },
  (g, w, h) => { g.fillStyle = '#123a5a'; g.fillRect(0, 0, w, h); frame(g, w, h, 7, '#e8e0c8', 4); txt(g, 'FERRIS BROS.', w / 2, 44, 30, '#f4ead0', { font: SLAB, maxW: w - 40 }); cog(g, w / 2, 104, 34, '#e8a02a', '#123a5a'); txt(g, 'TRANSMISSION + TOWING', w / 2, 164, 18, '#e8a02a', { font: COND, maxW: w - 30 }); },
  (g, w, h) => { g.fillStyle = '#efe8d2'; g.fillRect(0, 0, w, h); frame(g, w, h, 6, '#1f5a34', 6); txt(g, 'GREEN VALLEY', w / 2, 46, 30, '#1f5a34', { font: SLAB, maxW: w - 36 }); txt(g, 'SEED + FEED', w / 2, 84, 30, '#1f5a34', { font: SLAB }); g.strokeStyle = '#c89a1c'; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, 178); g.lineTo(w / 2, 112); g.stroke(); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { g.fillStyle = '#d8a820'; g.beginPath(); g.ellipse(w / 2 + s * 9, 116 + i * 12, 9, 5, s * -0.8, 0, TAU); g.fill(); } },
];
tin.forEach((fn, i) => cell('tin' + i, i * 256, 832, 256, 192, (g, w, h, r) => { fn(g, w, h, r); age(g, w, h, r, 1, 1); }));
const post = [
  (g, w, h, r) => { g.fillStyle = '#e8d9b0'; g.fillRect(0, 0, w, h); g.fillStyle = '#b02818'; g.fillRect(0, 0, w, 60); txt(g, 'LUGNUT', w / 2, 31, 42, '#f4e6c0', { font: HEAVY, maxW: w - 16 }); txt(g, 'REVIVAL', w / 2, 84, 40, '#1a1410', { font: HEAVY, maxW: w - 16 }); cog(g, w / 2, 148, 42, '#1a1410', '#b02818'); txt(g, 'LOUD GUITARS', w / 2, 208, 18, '#1a1410', { font: COND }); txt(g, 'LOW GEAR · SAT · 9PM · $5', w / 2, 236, 14, '#b02818', { font: COND, maxW: w - 12 }); },
  (g, w, h) => { g.fillStyle = '#f2c230'; g.fillRect(0, 0, w, h); txt(g, 'DEMOLITION', w / 2, 34, 30, '#141414', { font: HEAVY, maxW: w - 14 }); txt(g, 'DERBY', w / 2, 70, 44, '#c01c10', { font: HEAVY, maxW: w - 14 }); g.fillStyle = '#141414'; g.beginPath(); g.moveTo(20, 170); g.lineTo(40, 132); g.lineTo(86, 126); g.lineTo(104, 104); g.lineTo(146, 108); g.lineTo(160, 134); g.lineTo(178, 144); g.lineTo(174, 172); g.closePath(); g.fill(); for (const x of [56, 144]) { g.fillStyle = '#f2c230'; g.beginPath(); g.arc(x, 172, 20, 0, TAU); g.fill(); g.fillStyle = '#141414'; g.beginPath(); g.arc(x, 172, 15, 0, TAU); g.fill(); } txt(g, 'COUNTY FAIRGROUNDS', w / 2, 212, 17, '#141414', { font: COND, maxW: w - 14 }); txt(g, 'GATES 5 PM', w / 2, 236, 16, '#c01c10', { font: COND }); },
  (g, w, h) => { g.fillStyle = '#20302a'; g.fillRect(0, 0, w, h); txt(g, 'NINE BALL', w / 2, 38, 32, '#f0e4c0', { font: SLAB, maxW: w - 14 }); g.fillStyle = '#f0c020'; g.beginPath(); g.arc(w / 2, 122, 50, 0, TAU); g.fill(); g.fillStyle = '#f6f0e0'; g.fillRect(w / 2 - 50, 104, 100, 36); g.beginPath(); g.arc(w / 2, 122, 22, 0, TAU); g.fill(); txt(g, '9', w / 2, 124, 32, '#141414', {}); txt(g, 'TUESDAYS · $10 IN · WINNER EATS', w / 2, 206, 15, '#f0e4c0', { font: COND, maxW: w - 14 }); txt(g, 'NO CRYING', w / 2, 234, 18, '#e84a2a', { font: HEAVY }); },
  (g, w, h) => { g.fillStyle = '#efe9dc'; g.fillRect(0, 0, w, h); txt(g, 'LOST DOG', w / 2, 30, 32, '#141414', { font: HAND }); g.fillStyle = '#8a6a44'; g.beginPath(); g.ellipse(w / 2, 108, 40, 34, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(w / 2 - 36, 96, 12, 26, 0.5, 0, TAU); g.ellipse(w / 2 + 36, 96, 12, 26, -0.5, 0, TAU); g.fillStyle = '#6a4a2c'; g.fill(); g.fillStyle = '#1a120a'; for (const x of [-14, 14]) { g.beginPath(); g.arc(w / 2 + x, 100, 4, 0, TAU); g.fill(); } g.beginPath(); g.ellipse(w / 2, 120, 9, 6, 0, 0, TAU); g.fill(); txt(g, 'answers to GRAVY', w / 2, 172, 20, '#141414', { font: HAND, weight: '' }); txt(g, 'ask at the bar', w / 2, 200, 18, '#141414', { font: HAND, weight: '' }); },
];
post.forEach((fn, i) => cell('post' + i, 1536 + (i % 2) * 192, 960 + (i >> 1) * 256, 192, 256, (g, w, h, r) => { fn(g, w, h, r); age(g, w, h, r, 1.1); }));
const PL = [['#f4f4f0', '#1a3a7a', '4K 7719'], ['#1a4a3a', '#f0f0e8', 'GRV 208'], ['#f0d060', '#3a1a10', 'HAUL-IT'], ['#e8ecf0', '#b01c1c', '81 · 3305'], ['#20304a', '#f0c850', 'JB 4400'], ['#f2efe6', '#2a2a2a', 'NO 2 ATALL']];
PL.forEach(([a, b, s], i) => cell('plate' + i, 1024 + (i % 2) * 128, 1088 + (i >> 1) * 64, 128, 64, (g, w, h, r) => { g.fillStyle = a; g.beginPath(); g.roundRect(1, 1, w - 2, h - 2, 8); g.fill(); frame(g, w, h, 4, b, 2); txt(g, s, w / 2, h / 2 + 5, 34, b, { font: COND, maxW: w - 18 }); txt(g, ['PINE STATE', 'GRANITE', 'PRAIRIE', 'LAKELAND'][i % 4], w / 2, 13, 10, b, {}); age(g, w, h, r, 0.5, 0.7); }));
cell('bills', 0, 1024, 512, 256, (g, w, h, r) => {   // signed dollar bills, stapled up in layers
  g.clearRect(0, 0, w, h); for (let i = 0; i < 120; i++) { g.save(); g.translate(r() * w, r() * h); g.rotate((r() - 0.5) * 1.1); const t = 150 + r() * 50 | 0; g.fillStyle = `rgb(${t * 0.94 | 0},${t},${t * 0.82 | 0})`; g.fillRect(-34, -14, 68, 28); g.strokeStyle = 'rgba(40,70,40,.75)'; g.lineWidth = 1.4; g.strokeRect(-31, -11, 62, 22); g.beginPath(); g.ellipse(0, 0, 8, 9, 0, 0, TAU); g.stroke(); g.fillStyle = 'rgba(40,70,40,.6)'; for (const x of [-27, 22]) g.fillRect(x, -8, 5, 5); if (r() < 0.7) { g.strokeStyle = ['#111', '#b01818', '#1830a0'][i % 3]; g.lineWidth = 2; g.beginPath(); g.moveTo(-26, 4); for (let k = 0; k < 7; k++) g.lineTo(-26 + k * 8, -6 + r() * 12); g.stroke(); } g.restore(); }
});
cell('graf', 512, 1024, 512, 256, (g, w, h, r) => {
  g.clearRect(0, 0, w, h); const C = ['rgba(16,16,20,.85)', 'rgba(150,20,16,.8)', 'rgba(20,50,130,.8)', 'rgba(20,90,40,.75)'];
  ['RICK OWES ME $40', 'for a good time: go home', 'CINDER HOUNDS', 'dale was here 94', 'no he wasnt', 'LUGNUTS RULE', 'the band is better than the plumbing', 'i miss my truck', 'T + R', 'WASH YOUR HANDS DWAYNE', 'stay off hwy 9', 'this wall is load bearing'].forEach((s, i) => txt(g, s, 90 + (i % 3) * 165, 26 + Math.floor(i / 3) * 62 + r() * 22, 17 + r() * 13, C[i % 4], { font: HAND, rot: (r() - 0.5) * 0.4, maxW: 190, weight: r() < 0.5 ? 'bold' : '' }));
  g.strokeStyle = C[0]; g.lineWidth = 3; g.beginPath(); g.moveTo(440, 210); g.lineTo(452, 176); g.lineTo(466, 200); g.lineTo(484, 170); g.lineTo(492, 214); g.stroke();
});
const LBL = [['men', 'GENTS', '#2a1a0c', '#e8c878'], ['women', 'LADIES', '#2a1a0c', '#e8c878'], ['staff', 'STAFF ONLY', '#8a1a12', '#f4e8cc'], ['tips', 'TIPS', '#f4ecd8', '#1a1a1a'], ['noband', 'NO REQUESTS', '#161616', '#f0e0b0'], ['id', 'HAVE YOUR I.D. OUT', '#f4ecd8', '#a01810'], ['tab', 'TABS GET PAID TONIGHT', '#f4ecd8', '#161616'], ['smoke', 'SMOKE OUTSIDE', '#f4ecd8', '#1a1a1a']];
LBL.forEach(([n, s, a, b], i) => cell(n, (i % 4) * 256, 1280 + (i >> 2) * 64, 256, 64, (g, w, h, r) => { g.fillStyle = a; g.fillRect(0, 0, w, h); frame(g, w, h, 5, b, 2); txt(g, s, w / 2, h / 2 + 2, 36, b, { font: i < 3 ? SLAB : i > 3 ? HAND : HEAVY, maxW: w - 26 }); age(g, w, h, r, 0.5); }));
cell('kick', 1280, 1088, 256, 256, (g, w) => { const c = w / 2; g.beginPath(); g.arc(c, c, c - 3, 0, TAU); g.clip(); g.fillStyle = '#e8dfc8'; g.fillRect(0, 0, w, w); const q = g.createRadialGradient(c, c, 20, c, c, c); q.addColorStop(0, 'rgba(255,255,255,.25)'); q.addColorStop(1, 'rgba(70,50,20,.35)'); g.fillStyle = q; g.fillRect(0, 0, w, w); cog(g, c, c - 2, 78, '#8a1a12', '#e8dfc8'); txt(g, 'LUGNUT', c, c - 20, 34, '#161210', { font: SLAB, maxW: 92 }); txt(g, 'REVIVAL', c, c + 14, 28, '#161210', { font: SLAB, maxW: 88 }); });
cell('shine', 1024, 1280, 128, 128, (g, w) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, w); const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, '#fff'); q.addColorStop(0.35, '#777'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
cell('beam', 1152, 1280, 128, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y++) { const t = y / h, hw = 6 + 56 * t, q = g.createLinearGradient(64 - hw, 0, 64 + hw, 0), v = 150 * (1 - t) ** 1.5; q.addColorStop(0, '#000'); q.addColorStop(0.5, `rgb(${v},${v},${v})`); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, y, w, 1); } });

let TEX = null;
export function atlas() {
  if (TEX) return TEX;
  const c = document.createElement('canvas'); c.width = AW; c.height = AH; const g = c.getContext('2d');
  DRAW.forEach(([n, fn], i) => { const [x, y, w, h] = CELLS[n]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(g, w, h, rng(3100 + i * 91)); g.restore(); });
  TEX = new THREE.CanvasTexture(c); TEX.colorSpace = THREE.SRGBColorSpace; TEX.anisotropy = 4; return TEX;
}
export function cellUV(n) { const [x, y, w, h] = CELLS[n]; return [(x + 2) / AW, 1 - (y + h - 2) / AH, (x + w - 2) / AW, 1 - (y + 2) / AH]; }
export const cellSize = n => [CELLS[n][2], CELLS[n][3]];
const FACES = { '+z': [[1, 0, 0], [0, 1, 0], [0, 0, 1]], '-z': [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], '+x': [[0, 0, -1], [0, 1, 0], [1, 0, 0]], '-x': [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], up: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], down: [[1, 0, 0], [0, 0, 1], [0, -1, 0]] };
let MATS = null;
export function mats() {
  if (MATS) return MATS; const map = atlas(), T = { map, vertexColors: true, transparent: true, depthWrite: false };
  return MATS = { glow: new THREE.MeshBasicMaterial({ map, vertexColors: true }), lit: new THREE.MeshBasicMaterial({ ...T, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), add: new THREE.MeshBasicMaterial({ ...T, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }) };
}
// The stickers. add(kind, cell, x, y, z, face, width, height, tint, rot, tilt about x then turn about y)
export class Signs {
  constructor() { this.L = { glow: [], lit: [], add: [] }; }
  put(kind, cell, x, y, z, face, w, h, tint = 1, o = {}) { this.L[kind].push({ cell, x, y, z, face, w, h, tint, ...o }); return this; }
  // after the kit's finish(): painted ones take its baked light
  build(k) {
    const c3 = new THREE.Color(), L = [0, 0, 0], near = []; c3.setHex(k.amb[0]); const amb = [c3.r * k.amb[1], c3.g * k.amb[1], c3.b * k.amb[1]];
    for (const [type, list] of Object.entries(this.L)) {
      if (!list.length) continue; const P = [], U = [], C = [], I = [];
      for (const q of list) {
        let [R0, U0, N] = FACES[q.face]; const c = Math.cos(q.rot ?? 0), s = Math.sin(q.rot ?? 0);
        if (q.ry) { const cy = Math.cos(q.ry), sy = Math.sin(q.ry), Y = v => [v[0] * cy + v[2] * sy, v[1], -v[0] * sy + v[2] * cy]; R0 = Y(R0); U0 = Y(U0); N = Y(N); }
        const ax = R0.map((v, i) => v * c + U0[i] * s), bx = R0.map((v, i) => -v * s + U0[i] * c), [u0, v0, u1, v1] = cellUV(q.cell), t = typeof q.tint === 'number' ? [q.tint, q.tint, q.tint] : q.tint, lit = type === 'lit', nu = lit ? Math.max(1, Math.round(q.w / 0.6)) : 1, nv = lit ? Math.max(1, Math.round(q.h / 0.6)) : 1, b = P.length / 3;
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
          const fu = i / nu - 0.5, fv = j / nv - 0.5, x = q.x + ax[0] * fu * q.w + bx[0] * fv * q.h, y = q.y + ax[1] * fu * q.w + bx[1] * fv * q.h, z = q.z + ax[2] * fu * q.w + bx[2] * fv * q.h; P.push(x, y, z); U.push(u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv);
          if (lit) { const ao = k._ao(k._G, x, y, z, ...N, near); k._direct(x, y, z, ...N, L, ao); for (let e = 0; e < 3; e++) C.push(Math.min(1.6, amb[e] * ao + L[e]) * t[e]); } else C.push(...t);
        }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = b + j * (nu + 1) + i, r = p + nu + 1; I.push(p, p + 1, r, p + 1, r + 1, r); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mats()[type]); m.name = 'kit:bar:' + type; m.matrixAutoUpdate = false; m.renderOrder = type === 'add' ? 3 : type === 'lit' ? 1 : 0; k.group.add(m); this[type] = m;
    }
  }
}
