// The Lab, remastered: the original white test lab, grown into a real research floor.
// The tiled test floor is still the heart of it (the wall mirror on the west wall, cold light
// panels overhead, the test dummies standing in front of the observation window), now with a
// control room behind the glass (live CCTV of the floor on the consoles), a wet lab with island
// benches, fume hoods and specimen fridges, a decon room with the emergency shower and lockers
// running into a cold store, and the mortuary prep room off the back. 20 x 20 m, 3.2 m ceilings.
// Built with the map kit; signs, screens and posters are painted here in code (og_a.js).
import { Atlas, FX, glass, slabWall, casing, txt, stripes, grime, safetySign, trefoil, triangleSign, bolt, HEAVY, COND, MONO, SANS, PI, TAU, HP } from './og_a.js?v=61';

// ------------------------------------------------------------------ the sign atlas (2048 x 1024)
const A = new Atlas(2048, 1024, 11);
A.cell('logo', 0, 0, 1024, 192, (g, w, h, r) => {
  g.fillStyle = '#eef1f4'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c8202a'; g.fillRect(0, 0, 18, h); g.fillRect(36, 0, 6, h);
  txt(g, 'GORE LAB', 70, h * 0.4, 112, '#1a1e24', { font: HEAVY, align: 'left', maxW: 640 });
  txt(g, 'IMPACT & TRAUMA RESEARCH  ·  TEST FLOOR 1', 74, h * 0.8, 30, '#5a6470', { align: 'left', maxW: w - 120 });
  g.strokeStyle = '#c8202a'; g.lineWidth = 6; g.beginPath(); g.arc(w - 110, h / 2, 62, 0, TAU); g.stroke();
  g.fillStyle = '#c8202a'; g.beginPath(); g.moveTo(w - 110, h / 2 - 44); g.bezierCurveTo(w - 70, h / 2 + 4, w - 84, h / 2 + 40, w - 110, h / 2 + 40); g.bezierCurveTo(w - 136, h / 2 + 40, w - 150, h / 2 + 4, w - 110, h / 2 - 44); g.fill();
  grime(g, w, h, r, 0.4);
});
A.cell('days', 1024, 0, 512, 192, (g, w, h, r) => {
  g.fillStyle = '#123a6a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f4f0'; g.fillRect(8, 8, w - 16, h - 16);
  txt(g, 'THIS FLOOR HAS GONE', w / 2, 34, 30, '#123a6a', { font: HEAVY, maxW: w - 40 });
  g.fillStyle = '#111'; g.fillRect(w / 2 - 54, 58, 108, 78); txt(g, '0', w / 2, 99, 70, '#ff3a2a', { font: MONO });
  txt(g, 'DAYS WITHOUT AN INCIDENT', w / 2, 160, 28, '#123a6a', { font: HEAVY, maxW: w - 40 });
  grime(g, w, h, r, 0.5);
});
A.cell('bio', 1536, 0, 256, 256, (g, w, h, r) => {
  g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, w, h);
  triangleSign(g, w / 2, h * 0.42, 190, (gg, x, y, s) => trefoil(gg, x, y + 4, s * 0.9));
  txt(g, 'BIOHAZARD', w / 2, h * 0.86, 40, '#111', { font: HEAVY, maxW: w - 20 }); grime(g, w, h, r, 0.4);
});
A.cell('ppe', 1792, 0, 256, 256, (g, w, h, r) => {
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h);
  for (const [cx, cy, d] of [[70, 80, 'g'], [186, 80, 'h']]) {
    g.fillStyle = '#1d5fb0'; g.beginPath(); g.arc(cx, cy, 52, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 7;
    if (d === 'g') { g.beginPath(); g.ellipse(cx - 18, cy, 15, 12, 0, 0, TAU); g.stroke(); g.beginPath(); g.ellipse(cx + 18, cy, 15, 12, 0, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(cx - 34, cy - 4); g.lineTo(cx - 44, cy - 8); g.moveTo(cx + 34, cy - 4); g.lineTo(cx + 44, cy - 8); g.stroke(); }
    else { g.beginPath(); g.roundRect ? g.roundRect(cx - 20, cy - 22, 40, 50, 10) : g.rect(cx - 20, cy - 22, 40, 50); g.fill(); for (let i = 0; i < 4; i++) g.fillRect(cx - 20 + i * 11, cy - 38, 8, 22); g.fillRect(cx + 16, cy - 10, 14, 8); }
  }
  txt(g, 'PPE MUST BE WORN', w / 2, 170, 28, '#1d5fb0', { font: HEAVY, maxW: w - 20 }); txt(g, 'GOGGLES · GLOVES · APRON', w / 2, 210, 20, '#222', { maxW: w - 24 });
  grime(g, w, h, r, 0.4);
});
const doorSign = (name, x, y, s, col = '#1a1e24') => A.cell(name, x, y, 256, 64, (g, w, h) => { g.fillStyle = '#e8ecf0'; g.fillRect(0, 0, w, h); g.fillStyle = col; g.fillRect(0, 0, 10, h); txt(g, s, w / 2 + 5, h / 2 + 1, 30, '#1a1e24', { font: HEAVY, maxW: w - 30 }); g.strokeStyle = '#9aa2aa'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2); });
doorSign('control', 0, 192, 'CONTROL ROOM', '#1d5fb0'); doorSign('prep', 256, 192, 'PREP / MORTUARY', '#7a1a1a'); doorSign('wetlab', 512, 192, 'WET LAB  B', '#2a8a4a'); doorSign('decon', 768, 192, 'DECON', '#f2a01a');
doorSign('cold', 0, 256, 'COLD STORE  -20°C', '#3aa0d8'); doorSign('auth', 256, 256, 'STAFF ONLY', '#c8202a'); doorSign('obs', 512, 256, 'OBSERVATION', '#5a6470'); doorSign('mocap', 768, 256, 'MOTION CAPTURE', '#7a3ab0');
const greenSign = (name, x, y, s1, s2, icon) => A.cell(name, x, y, 256, 128, (g, w, h) => {
  g.fillStyle = '#0a8a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; icon(g, 52, h / 2);
  txt(g, s1, 160, s2 ? h * 0.36 : h / 2 + 2, 30, '#fff', { font: HEAVY, maxW: 170 }); if (s2) txt(g, s2, 160, h * 0.68, 30, '#fff', { font: HEAVY, maxW: 170 });
});
greenSign('exit', 1024, 192, 'EXIT', '', (g, x, y) => { g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(x, y - 30, 8, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(x - 2, y - 18); g.lineTo(x - 8, y + 10); g.lineTo(x - 22, y + 32); g.moveTo(x - 8, y + 10); g.lineTo(x + 10, y + 26); g.lineTo(x + 8, y + 40); g.moveTo(x - 4, y - 10); g.lineTo(x - 22, y); g.moveTo(x - 4, y - 10); g.lineTo(x + 16, y - 2); g.stroke(); });
greenSign('shower', 1280, 192, 'SAFETY', 'SHOWER', (g, x, y) => { g.lineWidth = 6; g.beginPath(); g.moveTo(x - 26, y - 34); g.lineTo(x + 20, y - 34); g.stroke(); g.beginPath(); g.arc(x + 20, y - 26, 12, PI, 0); g.fill(); for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(x + 20 + i * 5, y - 12); g.lineTo(x + 20 + i * 9, y + 6); g.stroke(); } g.beginPath(); g.arc(x - 6, y + 4, 7, 0, TAU); g.fill(); g.fillRect(x - 12, y + 12, 12, 26); });
greenSign('eyewash', 1024, 320, 'EYE WASH', 'STATION', (g, x, y) => { g.lineWidth = 6; g.beginPath(); g.ellipse(x, y, 30, 18, 0, 0, TAU); g.stroke(); g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + s * 14, y + 24); g.lineTo(x + s * 18, y + 38); g.stroke(); } });
greenSign('firstaid', 1280, 320, 'FIRST', 'AID', (g, x, y) => { g.fillRect(x - 10, y - 32, 20, 64); g.fillRect(x - 32, y - 10, 64, 20); });
A.cell('whiteboard', 0, 384, 768, 384, (g, w, h, r) => {
  g.fillStyle = '#f6f7f8'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(120,130,140,${0.04 + r() * 0.05})`; g.beginPath(); g.ellipse(r() * w, r() * h, 60 + r() * 90, 20 + r() * 30, r() * 3, 0, TAU); g.fill(); }
  const pen = (c, lw = 3) => { g.strokeStyle = c; g.fillStyle = c; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; };
  pen('#1a3aa8'); txt(g, 'TRIAL 47 — BLUNT FORCE', 30, 38, 34, '#1a3aa8', { align: 'left', font: COND, weight: 'bold' });
  // a stick figure with impact arrows
  const fx = 150, fy = 210; pen('#222', 4); g.beginPath(); g.arc(fx, fy - 90, 18, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(fx, fy - 72); g.lineTo(fx, fy + 10); g.moveTo(fx, fy - 50); g.lineTo(fx - 40, fy - 10); g.moveTo(fx, fy - 50); g.lineTo(fx + 40, fy - 20); g.moveTo(fx, fy + 10); g.lineTo(fx - 26, fy + 80); g.moveTo(fx, fy + 10); g.lineTo(fx + 28, fy + 80); g.stroke();
  pen('#c8202a', 4); for (const [x, y, a] of [[fx + 70, fy - 95, PI], [fx - 75, fy - 30, 0], [fx + 60, fy + 40, PI * 0.9]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 40, y + Math.sin(a) * 40); g.stroke(); g.beginPath(); g.arc(x + Math.cos(a) * 48, y + Math.sin(a) * 48, 6, 0, TAU); g.fill(); }
  txt(g, 'F = m·a', fx + 140, 130, 30, '#c8202a', { font: COND });
  pen('#1a7a3a'); txt(g, 'HEAD  ~ 4.5 kg', 330, 110, 26, '#1a7a3a', { align: 'left', font: COND }); txt(g, 'FEMUR FAILS @ ~4 kN', 330, 150, 26, '#1a7a3a', { align: 'left', font: COND }); txt(g, 'NECK — CHECK HIC', 330, 190, 26, '#1a7a3a', { align: 'left', font: COND });
  pen('#222', 2); g.beginPath(); g.moveTo(330, 330); g.lineTo(330, 230); g.moveTo(330, 330); g.lineTo(720, 330); g.stroke();
  pen('#1a3aa8', 3); g.beginPath(); for (let i = 0; i <= 60; i++) { const x = 330 + i * 6.4, y = 325 - 90 * Math.exp(-((i - 22) ** 2) / 40) - 4 * Math.sin(i); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  txt(g, 'g', 316, 236, 22, '#222', { font: COND }); txt(g, 'ms', 712, 348, 20, '#222', { font: COND });
  pen('#c8202a', 3); g.strokeRect(520, 60, 220, 60); txt(g, 'MORE DUMMIES!!', 630, 90, 28, '#c8202a', { font: COND, maxW: 200 });
  g.fillStyle = '#f2e24a'; g.save(); g.translate(660, 190); g.rotate(0.06); g.fillRect(-46, -40, 92, 80); txt(g, 'mop', 0, -10, 22, '#333', { font: COND }); txt(g, 'floor B!', 0, 16, 20, '#333', { font: COND }); g.restore();
  g.strokeStyle = '#9aa2aa'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
});
A.cell('anatomy', 768, 384, 256, 384, (g, w, h, r) => {
  g.fillStyle = '#f0ece2'; g.fillRect(0, 0, w, h); txt(g, 'THE HUMAN BODY', w / 2, 24, 24, '#7a1a1a', { font: HEAVY, maxW: w - 20 }); txt(g, 'MAJOR MUSCLE GROUPS', w / 2, 48, 14, '#444', { maxW: w - 30 });
  const cx = w / 2; g.fillStyle = '#c86a5a'; g.strokeStyle = '#7a2a22'; g.lineWidth = 1.5;
  const part = (x, y, rx, ry, a = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, TAU); g.fill(); g.stroke(); };
  part(cx, 84, 17, 21); part(cx, 112, 9, 9); part(cx - 22, 140, 20, 18, 0.3); part(cx + 22, 140, 20, 18, -0.3); part(cx, 180, 26, 34); part(cx - 48, 160, 10, 30, 0.25); part(cx + 48, 160, 10, 30, -0.25); part(cx - 58, 216, 8, 28, 0.15); part(cx + 58, 216, 8, 28, -0.15);
  part(cx - 16, 262, 14, 44, 0.06); part(cx + 16, 262, 14, 44, -0.06); part(cx - 18, 334, 10, 34); part(cx + 18, 334, 10, 34);
  g.strokeStyle = 'rgba(90,20,15,.5)'; g.lineWidth = 1; for (let i = 0; i < 40; i++) { const y = 130 + r() * 230, x = cx + (r() - 0.5) * 90; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 8, y + 10); g.stroke(); }
  grime(g, w, h, r, 0.7);
});
A.cell('chart2', 0, 768, 512, 256, (g, w, h, r) => {
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1e24'; g.fillRect(0, 0, w, 46); txt(g, 'INJURY SEVERITY SCALE', w / 2, 24, 28, '#fff', { font: HEAVY, maxW: w - 30 });
  const L = [['1', 'MINOR', '#7ac04a'], ['2', 'MODERATE', '#c8d04a'], ['3', 'SERIOUS', '#f2c21a'], ['4', 'SEVERE', '#f28a1a'], ['5', 'CRITICAL', '#e8402a'], ['6', 'UNSURVIVABLE', '#7a1a1a']];
  L.forEach(([n, s, c], i) => { const y = 54 + i * 33; g.fillStyle = c; g.fillRect(16, y, 60, 28); txt(g, n, 46, y + 15, 22, '#111', { font: HEAVY }); txt(g, s, 92, y + 15, 22, '#1a1e24', { align: 'left', font: COND, maxW: 220 }); g.fillStyle = '#ccc'; g.fillRect(330, y + 12, 160 * (i + 1) / 6, 6); });
  grime(g, w, h, r, 0.4);
});
A.cell('notice', 512, 768, 256, 256, (g, w, h, r) => {   // a cork board with memos
  g.fillStyle = '#b8895a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '90,60,30' : '220,180,130'},.35)`; g.fillRect(r() * w, r() * h, 2, 2); }
  const memo = (x, y, ww, hh, a, col, lines) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.fillRect(-ww / 2, -hh / 2, ww, hh); g.fillStyle = '#c8202a'; g.beginPath(); g.arc(0, -hh / 2 + 7, 5, 0, TAU); g.fill(); lines.forEach((s, i) => txt(g, s, 0, -hh / 2 + 24 + i * 16, 12, '#222', { maxW: ww - 10, weight: 'normal' })); g.restore(); };
  memo(70, 70, 110, 100, -0.05, '#fafafa', ['SAFETY BRIEF', 'Thurs 9am', 'ATTENDANCE', 'MANDATORY']); memo(186, 80, 100, 110, 0.07, '#f2e24a', ['WHO TOOK', 'THE BONE', 'SAW??']);
  memo(80, 188, 120, 100, 0.04, '#dfefff', ['COLD STORE', 'keep door', 'SHUT', '-mgmt']); memo(190, 196, 90, 90, -0.08, '#fafafa', ['DUMMY', 'ORDER', '#2231']);
  g.strokeStyle = '#6a4a2a'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
});
A.cell('clock', 768, 768, 256, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h); const c = w / 2; g.fillStyle = '#2a2e34'; g.beginPath(); g.arc(c, c, 124, 0, TAU); g.fill(); g.fillStyle = '#f8f8f6'; g.beginPath(); g.arc(c, c, 112, 0, TAU); g.fill();
  g.fillStyle = '#222'; for (let i = 0; i < 60; i++) { const a = i / 60 * TAU, L = i % 5 ? 6 : 16; g.save(); g.translate(c, c); g.rotate(a); g.fillRect(-1.5, -104, 3, L); g.restore(); }
  for (const [a, L, wd, col] of [[-1.1, 60, 7, '#222'], [0.9, 88, 5, '#222'], [2.6, 96, 2, '#c8202a']]) { g.save(); g.translate(c, c); g.rotate(a); g.fillStyle = col; g.fillRect(-wd / 2, -L, wd, L + 14); g.restore(); }
  g.fillStyle = '#c8202a'; g.beginPath(); g.arc(c, c, 6, 0, TAU); g.fill();
});
// screens
const scr = (name, x, y, fn) => A.cell(name, x, y, 256, 160, (g, w, h, r) => { g.fillStyle = '#05080c'; g.fillRect(0, 0, w, h); fn(g, w, h, r); for (let yy = 0; yy < h; yy += 3) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, yy, w, 1); } g.strokeStyle = '#1a1e22'; g.lineWidth = 6; g.strokeRect(0, 0, w, h); });
scr('ecg', 1024, 448, (g, w, h, r) => {
  txt(g, 'SUBJECT 03', 12, 14, 14, '#7affc0', { align: 'left', font: MONO }); txt(g, 'HR 0', w - 12, 14, 16, '#ff4a3a', { align: 'right', font: MONO });
  g.strokeStyle = '#3aff8a'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x < w; x += 2) { const p = (x % 80) / 80, y = 70 - (p > 0.4 && p < 0.45 ? 40 : p > 0.45 && p < 0.5 ? -20 : 0) + Math.sin(x * 0.2) * 1.5; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  g.strokeStyle = '#ff4a3a'; g.beginPath(); g.moveTo(0, 128); g.lineTo(w, 128); g.stroke(); txt(g, 'ASYSTOLE', w / 2, 146, 14, '#ff4a3a', { font: MONO });
});
scr('graph', 1280, 448, (g, w, h, r) => {
  txt(g, 'IMPACT LOAD  kN', 12, 14, 14, '#ffd04a', { align: 'left', font: MONO });
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1; for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(0, 26 + i * 22); g.lineTo(w, 26 + i * 22); g.stroke(); }
  for (let i = 0; i < 22; i++) { const v = Math.max(4, 100 * Math.exp(-((i - 9) ** 2) / 12) + r() * 10); g.fillStyle = i === 9 ? '#ff6a3a' : '#ffd04a'; g.fillRect(10 + i * 11, 150 - v, 8, v); }
});
scr('code', 1536, 448, (g, w, h, r) => { for (let i = 0; i < 10; i++) { const s = ['> run trial --id 47', 'load dummy_v9 ... ok', 'calib accel x3 ... ok', 'arm ram  [ARMED]', 'WARN joint 7 limit', 'impact @ 11.2 m/s', 'peak 7.81 kN', 'export /data/t47', 'checksum ok', '> _'][i]; txt(g, s, 10, 14 + i * 14.5, 12, i === 4 ? '#ffb03a' : '#8ad8ff', { align: 'left', font: MONO, weight: 'normal' }); } });
scr('scan', 1792, 448, (g, w, h, r) => {
  txt(g, 'CT  SLICE 112', 12, 14, 14, '#c8e0ff', { align: 'left', font: MONO });
  const q = g.createRadialGradient(w / 2, h / 2 + 8, 10, w / 2, h / 2 + 8, 60); q.addColorStop(0, '#9aa0a8'); q.addColorStop(0.7, '#4a5058'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(w / 2, h / 2 + 8, 70, 56, 0, 0, TAU); g.fill();
  g.strokeStyle = '#e8eef4'; g.lineWidth = 6; g.beginPath(); g.ellipse(w / 2, h / 2 + 8, 66, 52, 0, 0, TAU); g.stroke(); g.strokeStyle = '#ff4a3a'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2 + 30, h / 2 - 30); g.lineTo(w / 2 + 50, h / 2 + 10); g.lineTo(w / 2 + 38, h / 2 + 30); g.stroke();
});
A.cell('rack', 1024, 608, 128, 256, (g, w, h, r) => {
  g.fillStyle = '#121418'; g.fillRect(0, 0, w, h);
  for (let y = 6; y < h - 6; y += 16) { g.fillStyle = '#1e2228'; g.fillRect(6, y, w - 12, 13); g.fillStyle = '#0a0c0e'; for (let x = 40; x < w - 14; x += 4) g.fillRect(x, y + 3, 2, 7); for (let i = 0; i < 3; i++) { g.fillStyle = r() < 0.75 ? ['#3aff6a', '#3ab0ff', '#ffb03a'][i] : '#202020'; g.fillRect(10 + i * 8, y + 5, 4, 3); } }
});
A.cell('fridgein', 1152, 608, 192, 320, (g, w, h, r) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#dff0ff'); q.addColorStop(1, '#9ab8d0'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (let s = 0; s < 5; s++) {
    const y = 14 + s * 62; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(4, y + 54, w - 8, 4);
    for (let x = 10; x < w - 20; x += 20 + r() * 10) { const jh = 22 + r() * 26, jw = 14 + r() * 6, liq = ['rgba(200,180,120,.75)', 'rgba(160,40,30,.8)', 'rgba(220,200,160,.7)', 'rgba(120,150,90,.7)'][r() * 4 | 0];
      g.fillStyle = 'rgba(230,240,250,.6)'; g.fillRect(x, y + 54 - jh, jw, jh); g.fillStyle = liq; g.fillRect(x + 1, y + 54 - jh * 0.8, jw - 2, jh * 0.8); g.fillStyle = '#e8e8e8'; g.fillRect(x - 1, y + 54 - jh - 4, jw + 2, 5);
      if (r() < 0.5) { g.fillStyle = 'rgba(150,60,50,.85)'; g.beginPath(); g.ellipse(x + jw / 2, y + 54 - jh * 0.4, jw * 0.3, jh * 0.18, 0, 0, TAU); g.fill(); } }
  }
  g.fillStyle = 'rgba(255,255,255,.2)'; g.save(); g.rotate(-0.4); g.fillRect(-40, 60, 400, 16); g.restore();
});
A.cell('height', 1344, 608, 64, 416, (g, w, h) => {
  g.fillStyle = '#f8f8f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1e24';
  for (let i = 0; i <= 44; i++) { const y = h - 4 - i * (h - 8) / 44, L = i % 10 === 0 ? 34 : i % 2 === 0 ? 20 : 12; g.fillRect(0, y - 1, L, 2); if (i % 10 === 0 && i) txt(g, (i / 20).toFixed(1), 50, y, 13, '#1a1e24', { font: COND }); }
  g.fillStyle = '#7a3ab0'; g.fillRect(w - 6, 0, 6, h);
});
A.cell('testzone', 1408, 608, 512, 128, (g, w, h) => { g.clearRect(0, 0, w, h); txt(g, 'TEST ZONE', w / 2, h / 2 + 4, 104, 'rgba(242,194,26,.92)', { font: HEAVY, maxW: w - 20 }); });
A.cell('keepclear', 1408, 736, 512, 96, (g, w, h) => { g.clearRect(0, 0, w, h); txt(g, 'KEEP CLEAR', w / 2, h / 2 + 4, 76, 'rgba(242,194,26,.9)', { font: HEAVY, maxW: w - 20 }); });
A.cell('flam', 1408, 832, 256, 96, (g, w, h) => { g.fillStyle = '#f2c21a'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8202a'; g.beginPath(); g.moveTo(40, 78); g.bezierCurveTo(14, 60, 30, 30, 44, 14); g.bezierCurveTo(48, 34, 66, 40, 60, 78); g.fill(); txt(g, 'FLAMMABLE', 150, h / 2, 34, '#c8202a', { font: HEAVY, maxW: 170 }); });
A.cell('gas', 1664, 832, 256, 96, (g, w, h) => { safetySign(g, w, h, 'CAUTION', '#f2c21a', ['COMPRESSED GAS'], { headText: '#111', head: 0.48 }); });
A.cell('tags', 1408, 928, 512, 96, (g, w, h) => { for (let i = 0; i < 6; i++) { const x = i * w / 6; g.fillStyle = '#f4f2ea'; g.fillRect(x + 3, 6, w / 6 - 6, h - 12); g.strokeStyle = '#5a5a5a'; g.lineWidth = 2; g.strokeRect(x + 3, 6, w / 6 - 6, h - 12); txt(g, 'SUBJ', x + w / 12, 32, 18, '#444', { font: COND }); txt(g, '0' + (i + 1), x + w / 12, 62, 30, '#7a1a1a', { font: HEAVY }); } });
A.cell('minus80', 1920, 608, 128, 128, (g, w, h) => { g.fillStyle = '#1a3a6a'; g.fillRect(0, 0, w, h); txt(g, '-80°C', w / 2, 46, 40, '#fff', { font: HEAVY, maxW: w - 12 }); txt(g, 'SAMPLES', w / 2, 92, 22, '#9ac8ff', { font: COND }); });
A.cell('hazard', 1920, 736, 128, 96, (g, w, h) => stripes(g, 0, 0, w, h, '#f2c21a', '#151515', 16));
A.cell('screenoff', 1664, 928, 128, 96, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#1a1e24'); q.addColorStop(1, '#07090c'); g.fillStyle = q; g.fillRect(0, 0, w, h); });

// ------------------------------------------------------------------ what goes where
const BENCH = { jar: 7, bottle: 4, bleach: 1, spraycan: 1, boxS: 2, book: 1, magazine: 1, mug: 1, clamp: 1, pliers: 1, screwdriver: 1, utilityknife: 1, ducttape: 1, battery: 1 };
const REAGENT = { jar: 5, bottle: 5, bleach: 2, detergent: 1, spraycan: 1, boxS: 2 };
const STORE = { boxS: 4, boxM: 3, filebox: 2, jar: 3, bottle: 2, bleach: 1, detergent: 1 };
const TOOLS = { utilityknife: 2, pliers: 1, screwdriver: 1, clamp: 2, hammer: 1, recipsaw: 1, drill: 1, file: 1, mallet: 1 };
const TBL = [-5.1, 0.9];   // where main.js puts the weapons table (left of the start, along z)

export default {
  key: 'lab', name: 'Lab',
  blurb: 'Test Floor 1 of Gore Lab. The mirror, the dummies, the observation window, and the rooms behind the glass.',
  half: 10, ceil: 3.2,
  bg: 0x20242b,
  hemi: [0xf0f4ff, 0x8a8f99, 2.05], sun: [0xffffff, 1.15],
  verb: { secs: 1.3, wet: 0.32, damp: 0.6 }, amb: 'lab',
  playerStart: [-3.5, 3.4, 0],   // (just over 10 m from the CCTV monitors, so the feeds don't render at the start)
  dummySpots: [[-5.6, -4.4], [-3.4, -4.9], [-1.3, -4.3], [1.0, -5.3], [-6.8, -3.0], [0.4, -2.6], [-2.4, -2.4]],
  survivalSpots: [[-8.5, -8.4], [-2.0, -8.3], [1.6, -8.4], [5.0, -8.6], [8.6, -4.6], [5.4, -0.6], [8.6, -0.4], [5.6, 3.2], [8.2, 8.4], [5.4, 8.8], [-8.4, 8.4], [-3.2, 8.8], [1.8, 8.4], [-8.6, 3.6], [2.6, 2.6]],
  mirror: [-9.97, 1.5, -1.0, 3.0, 2.2],   // (x, y, z, width, height) on the west wall, facing +x: main.js adds it like the old lab's
  shot: { pos: [1.6, 1.85, 4.4], look: [-4.6, 1.1, -5.6] },
  cctv: {
    cams: [
      { name: 'CAM 1  TEST FLOOR', pos: [3.2, 2.95, 4.7], look: [-4.2, 0.6, -4.5], fov: 74 },
      { name: 'CAM 2  WET LAB', pos: [9.7, 2.95, 0.6], look: [5.4, 0.7, -6.0], fov: 72 },
      { name: 'CAM 3  MORTUARY', pos: [3.2, 2.95, 9.7], look: [-5.4, 0.7, 6.4], fov: 74 },
    ],
    screens: [
      { cam: 0, pos: [-4.95, 1.03, -6.885], w: 0.56, h: 0.32, yaw: PI },
      { cam: 1, pos: [-4.3, 1.03, -6.885], w: 0.56, h: 0.32, yaw: PI },
      { cam: 2, pos: [-3.65, 1.03, -6.885], w: 0.56, h: 0.32, yaw: PI },
    ],
  },
  build(k) {
    const C = this.ceil, R = (a, b) => k.rand(a, b), fx = new FX(k, A), panes = [];
    k.amb = [0x8c98b0, 0.15]; k.itemRef = 0.62;
    for (const [x, z] of [...this.dummySpots, ...this.survivalSpots, this.playerStart]) k.reserve(x, z, 0.55);
    k.taken.push({ x0: TBL[0] - 0.9, x1: TBL[0] + 0.9, z0: TBL[1] - 2.7, z1: TBL[1] + 2.7, y0: 0, y1: 3, it: null });   // the weapons table
    k.taken.push({ x0: -10, x1: -8.4, z0: -2.7, z1: 0.7, y0: 0, y1: 3, it: null });                                   // in front of the mirror
    const sign = (cell, x, y, z, face, w, h, t = 1) => fx.add('lit', cell, x, y, z, face, w, h, t);
    const T = t => [t, t, t];

    // ------------------------------------------------ floors, ceiling
    k.floor(-10, -6.5, 3.5, 5, 'tile', { tint: [0.9, 0.93, 0.96] });                // test floor
    k.floor(-10, -10, 3.5, -6.5, 'concrete', { tint: [0.6, 0.66, 0.76] });           // control room
    k.floor(3.5, -10, 10, 1, 'tile', { tint: [0.93, 0.95, 0.97] });                  // wet lab
    k.floor(3.5, 1, 10, 10, 'concrete', { tint: [1.08, 1.11, 1.15] });               // decon, cold store
    k.floor(-10, 5, 3.5, 10, 'tile', { tint: [0.84, 0.88, 0.88] });                  // mortuary
    k.ceiling(-10, -10, 10, 10, 'drywall', { tint: [0.9, 0.93, 0.98] });
    // suspended ceiling grid
    for (let z = -9.4; z < 10; z += 0.6) k.det.box('paint', 0xd0d6dc, 20, 0.022, 0.024, { x: 0, y: C - 0.011, z, b: 0 });
    for (let x = -8.8; x < 10; x += 1.2) k.det.box('paint', 0xd0d6dc, 0.024, 0.022, 20, { x, y: C - 0.011, z: 0, b: 0 });
    // light panels sit in the grid's cells (cells: x = -9.4 + 1.2i, z = -9.7 + 0.6j)
    const panel = (x, z, p = 1.25, on = true, R2 = 7) => {
      k.det.box('paint', 0xe0e4e8, 0.6, 0.03, 1.2, { x, y: C - 0.015, z, b: 0, ry: HP });
      k.det.box('plain', on ? 0xf4f8ff : 0x9aa0a8, 0.52, 0.02, 1.1, { x, y: C - 0.03, z, b: 0, ry: HP, glow: on ? 2.2 : 0 });
      if (on) { k.lamp(x, C - 0.3, z, 0xeaf2ff, p, R2); k.halo(x, C - 0.07, z, 0xdde8ff, 0.35, [1.3, 0.75]); }
    };
    for (const x of [-7.0, -3.4, 0.2]) for (const z of [-4.9, -1.9, 1.1, 3.5]) panel(x, z, 1.3);
    panel(-7.0, -8.5, 0.6); panel(-3.4, -8.5, 0.55); panel(0.2, -8.5, 0.7);
    for (const x of [5.0, 8.6]) for (const z of [-7.9, -4.3, -0.7]) panel(x, z, 1.15);
    panel(5.0, 3.5, 1.0); panel(8.6, 3.5, 0.9); panel(5.0, 7.1, 0.8); panel(8.6, 7.1, 0, false);
    panel(-7.0, 7.7, 0.9); panel(1.4, 7.7, 0.9);

    // ------------------------------------------------ walls: tiled up to the dado, painted block above
    const BANDS = [[0, 0.12, 'concrete', [0.42, 0.45, 0.5]], [0.12, 1.32, 'tile', [0.97, 0.99, 1.02]], [1.32, C, 'paintedBlock', [0.88, 0.92, 0.97]]];
    const wall = (x0, z0, x1, z1, ops = []) => slabWall(k, x0, z0, x1, z1, { bands: BANDS, ops });
    wall(-10.2, -10.1, 10.2, -10.1); wall(-10.2, 10.1, 10.2, 10.1); wall(-10.1, -10.2, -10.1, 10.2); wall(10.1, -10.2, 10.1, 10.2);
    const ac = wall(-10, -6.5, 3.5, -6.5, [{ at: 5.6, w: 7.6, y0: 0.95, y1: 2.25 }, { at: 12.3, w: 1.0 }]);
    const ex = wall(3.5, -10, 3.5, 10, [{ at: 1.6, w: 1.0 }, { at: 7.4, w: 2.0, y1: 2.3 }, { at: 17.6, w: 1.0 }]);
    const wd = wall(3.6, 1, 10, 1, [{ at: 3.0, w: 1.2 }]);
    const ap = wall(-10, 5, 3.4, 5, [{ at: 4.0, w: 2.4, y0: 1.0, y1: 2.1 }, { at: 11.0, w: 2.2, y1: 2.3 }]);
    for (const op of ac) casing(k, op, true, -6.5, 0.2); for (const op of ap) casing(k, op, true, 5, 0.2);
    for (const op of ex) casing(k, op, false, 3.5, 0.2); for (const op of wd) casing(k, op, true, 1, 0.2);
    // a steel dado rail where the tiles stop, and the coved skirting
    const rail = (x0, z0, x1, z1, side) => { const ax = Math.abs(z1 - z0) < 1e-6, L = ax ? Math.abs(x1 - x0) : Math.abs(z1 - z0), m = ax ? (x0 + x1) / 2 : (z0 + z1) / 2; k.det.box('steel', 0xb8c0c8, ax ? L : 0.02, 0.03, ax ? 0.02 : L, { x: ax ? m : x0 + side * 0.01, y: 1.33, z: ax ? z0 + side * 0.01 : m, b: 0.004 }); };
    rail(-10, -9.99, 10, -9.99, 1); rail(-10, 9.99, 10, 9.99, -1); rail(-9.99, -10, -9.99, -2.7, 1); rail(-9.99, 0.7, -9.99, 10, 1); rail(9.99, -10, 9.99, 10, -1);

    // glass: the observation window and the mortuary window, with mullions
    const winA = ac[0], winP = ap[0];
    panes.push({ x: (winA.a + winA.b) / 2, y: 1.6, z: -6.5, face: '+z', w: winA.b - winA.a, h: 1.3 });
    panes.push({ x: (winP.a + winP.b) / 2, y: 1.55, z: 5, face: '+z', w: winP.b - winP.a, h: 1.1 });
    k.solid(winA.a, 0.95, -6.53, winA.b, 2.25, -6.47, { shadow: false }); k.solid(winP.a, 1.0, 4.97, winP.b, 2.1, 5.03, { shadow: false });
    for (const x of [-6.3, -4.4, -2.5]) k.det.box('steel', 0x8a929c, 0.05, 1.3, 0.06, { x, y: 1.6, z: -6.5 });
    k.det.box('steel', 0x8a929c, 0.05, 1.1, 0.06, { x: -6.0, y: 1.55, z: 5 });
    sign('obs', -4.4, 2.42, -6.39, '+z', 0.9, 0.22);
    sign('logo', -4.4, 2.78, -6.39, '+z', 2.6, 0.49);

    // doors: leaves swung open against the wall, and a closed fire exit
    const leaf = (x, z, ry, w = 0.9, h = 2.05, tint = 0x7e8c9c) => {
      k.det.box('paint', tint, w, h, 0.045, { x, y: h / 2, z, ry, b: 0.006 });
      const c = Math.cos(ry), s = Math.sin(ry);
      k.det.box('l_window', 0x6a7888, w * 0.3, h * 0.28, 0.05, { x: x - c * w * 0.1, y: 1.45, z: z + s * w * 0.1, ry, b: 0 });
      k.det.box('steel', 0xc8ccd0, 0.14, 0.03, 0.06, { x: x + c * w * 0.38, y: 1.0, z: z - s * w * 0.38, ry, b: 0.004 });
    };
    // (they're real doors now (doors.js), shut, hinged at one side of each opening; leaf() is kept for reference)
    const door = (x, z, w, base, h = 2.05) => k.door({ x, z, w, h, base, style: 'flush', tint: 0x7e8c9c, both: true });
    door(1.81, -6.5, 0.97, 0);              // the control room (wall at z -6.5, opening x 1.8..2.8)
    door(3.5, -7.91, 0.97, HP);             // the prep room (wall at x 3.5, opening z -8.9..-7.9)
    door(3.5, -3.59, 0.98, -HP, 2.25); door(3.5, -1.61, 0.98, HP, 2.25);   // the double doors to the wet lab (z -3.6..-1.6)
    door(3.5, 8.09, 0.97, HP);              // the cold store side (z 7.1..8.1)
    door(7.19, 1.0, 1.17, PI);              // the office (wall at z 1, opening x 6.0..7.2)
    k.det.box('paint', 0x5a6a5a, 0.96, 2.1, 0.05, { x: -9.97, y: 1.05, z: 3.6, ry: HP, b: 0.006 });          // fire exit (closed)
    k.det.box('steel', 0xd8dcd0, 0.06, 0.05, 0.8, { x: -9.9, y: 1.0, z: 3.6, b: 0.01 });
    for (const dz of [-0.53, 0.53]) k.det.box('paint', 0x8a929c, 0.03, 2.16, 0.06, { x: -9.98, y: 1.08, z: 3.6 + dz }); k.det.box('paint', 0x8a929c, 0.03, 0.06, 1.12, { x: -9.98, y: 2.16, z: 3.6 });
    sign('exit', -9.985, 2.42, 3.6, '+x', 0.5, 0.25);
    k.lamp(-9.6, 2.42, 3.6, 0x40ff80, 0.18, 2.2);
    fx.add('glow', 'exit', -9.984, 2.42, 3.6, '+x', 0.5, 0.25, 0.95);

    // ================================================= THE TEST FLOOR
    // the mirror bay (the mirror itself is added by the game; this is its setting)
    const tape = (x0, z0, x1, z1, col = 0xe8c020) => { const ax = Math.abs(z1 - z0) < 1e-6; k.det.box('paint', col, ax ? Math.abs(x1 - x0) : 0.06, 0.003, ax ? 0.06 : Math.abs(z1 - z0), { x: (x0 + x1) / 2, y: 0.0015, z: (z0 + z1) / 2, b: 0 }); };
    tape(-9.95, -2.55, -7.1, -2.55, 0x9a5ad8); tape(-9.95, 0.55, -7.1, 0.55, 0x9a5ad8); tape(-7.1, -2.55, -7.1, 0.55, 0x9a5ad8);
    for (let i = 1; i < 4; i++) { tape(-9.95 + i * 0.7, -2.4, -9.95 + i * 0.7, 0.4, 0xb8c0c8); }
    sign('height', -9.985, 1.12, 0.95, '+x', 0.18, 2.2);
    sign('mocap', -9.985, 2.86, -1.0, '+x', 1.1, 0.27);
    for (const [x, z] of [[-7.15, -2.6], [-7.15, 0.6], [-9.7, -3.0], [-9.7, 1.4]]) {   // motion capture cameras on drop poles
      k.det.rod('steel', 0x2a2e34, 0.015, 0.35, { x, y: C - 0.175, z, rz: HP });
      k.det.box('plastic', 0x1a1c20, 0.12, 0.1, 0.16, { x, y: C - 0.4, z, b: 0.01 });
      k.det.sphere('plain', 0xff3020, 0.03, { x: x + (x < -8 ? 0.06 : 0.06), y: C - 0.4, z, ws: 8, hs: 6, glow: 2.5 });
    }
    // the test zone in front of the window: hazard tape, stencil, drains
    for (let x = -7.4; x < 0.8 - 0.01; x += 0.55) for (const z of [-3.4, -6.3]) k.det.box('l_hazard', 0xffffff, Math.min(0.55, 0.8 - x), 0.003, 0.08, { x: x + Math.min(0.55, 0.8 - x) / 2, y: 0.0015, z, b: 0 });
    for (let z = -6.3; z < -3.4 - 0.01; z += 0.55) for (const x of [-7.4, 0.8]) k.det.box('l_hazard', 0xffffff, 0.08, 0.003, Math.min(0.55, -3.4 - z), { x, y: 0.0015, z: z + Math.min(0.55, -3.4 - z) / 2, b: 0 });
    fx.add('lit', 'testzone', -3.3, 0.004, -2.95, 'up', 2.4, 0.6, 0.95);
    k.decal('drain', -3.4, 0, -2.0, 'floor', 0.45, 0.45); k.decal('drain', -6.4, 0, 3.0, 'floor', 0.4, 0.4); k.decal('drain', 1.6, 0, 0.6, 'floor', 0.4, 0.4);
    k.decal('water', -3.4, 0, -2.2, 'floor', 2.2, 1.6, 0.4, 0.6); k.decal('oldblood', -3.0, 0, -4.8, 'floor', 1.6, 1.2, 0.5, 0.35); k.decal('oldblood', -5.2, 0, -3.8, 'floor', 0.9, 0.7, 1.9, 0.3);
    k.decal('grime', -3.6, 0, -1.0, 'floor', 6.0, 3.0, 0, 0.35); k.decal('water', 1.4, 0, 0.9, 'floor', 1.4, 1.0, 2.0, 0.5);
    // the hoist rail over the test zone
    k.det.box('steel', 0x5a6068, 11.4, 0.2, 0.12, { x: -3.3, y: C - 0.32, z: -4.75, b: 0.01 });
    k.det.box('steel', 0x5a6068, 11.4, 0.02, 0.2, { x: -3.3, y: C - 0.42, z: -4.75, b: 0 });
    for (const x of [-8.6, -5.0, -1.4, 2.0]) k.det.box('steel', 0x4a5058, 0.06, 0.24, 0.06, { x, y: C - 0.11, z: -4.75 });
    k.det.box('paint', 0xe8b020, 0.22, 0.26, 0.2, { x: -3.4, y: C - 0.62, z: -4.75, b: 0.02 });
    k.det.rod('iron', 0x3a3a3a, 0.008, 0.9, { x: -3.4, y: C - 1.2, z: -4.75, rz: HP });
    k.det.torus('steel', 0x8a8a8a, 0.05, 0.012, { x: -3.4, y: C - 1.7, z: -4.75, ry: HP });
    k.shade(-9, C - 0.42, -4.85, 2.4, C - 0.22, -4.65);
    // the east wall: clock, the safety record, a hose reel, a cart of power tools, the first-aid box
    fx.add('lit', 'clock', 3.39, 2.45, 1.4, '-x', 0.42, 0.42);
    sign('days', 3.39, 1.7, 3.3, '-x', 1.1, 0.41);
    sign('control', 2.3, 2.38, -6.39, '+z', 0.8, 0.2); sign('bio', 3.1, 1.55, -6.39, '+z', 0.4, 0.4);
    sign('wetlab', 3.39, 2.52, -2.6, '-x', 0.8, 0.2); sign('ppe', 3.39, 1.55, -0.6, '-x', 0.42, 0.42);
    k.det.cyl('paint', 0xc8202a, 0.22, 0.12, { x: 3.33, y: 1.2, z: 0.4, rz: HP, seg: 14 });
    k.det.torus('rubber', 0x2a2a2a, 0.15, 0.03, { x: 3.27, y: 1.2, z: 0.4, ry: HP });
    k.pipe([[3.38, 1.2, 0.4], [3.38, C, 0.4]], 0.014, 'red');
    k.decal('water', 2.9, 0, 0.5, 'floor', 1.0, 0.8, 0.2, 0.5);
    // the tool cart
    const cart = (x, z, ry = 0) => {
      const L = 0.95, D = 0.55;
      for (const y of [0.33, 0.86]) k.det.box('steel', 0xb8bec4, L, 0.03, D, { x, y, z, ry, b: 0.006 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.det.box('steel', 0x9aa0a6, 0.025, 0.86, 0.025, { x: x + sx * (L / 2 - 0.02), y: 0.45, z: z + sz * (D / 2 - 0.02) }); k.det.cyl('rubber', 0x1a1a1a, 0.035, 0.03, { x: x + sx * (L / 2 - 0.02), y: 0.035, z: z + sz * (D / 2 - 0.02), rx: HP, c: true, seg: 8 }); }
      k.solid(x - L / 2, 0.30, z - D / 2, x + L / 2, 0.345, z + D / 2, { shadow: false }); k.solid(x - L / 2, 0.83, z - D / 2, x + L / 2, 0.875, z + D / 2);
      return [x - L / 2 + 0.04, z - D / 2 + 0.04, x + L / 2 - 0.04, z + D / 2 - 0.04];
    };
    const c1 = cart(1.7, 3.9);
    k.scatter(c1[0], c1[1], c1[2], c1[3], { drill: 1, grinder: 1, circsaw: 1, battery: 2, ducttape: 1, clamp: 1 }, 5, { y: 0.875, pad: 0.01 });
    k.scatter(c1[0], c1[1], c1[2], c1[3], { charger: 1, worklight: 1, boxS: 1 }, 2, { y: 0.345, pad: 0.01 });
    k.det.box('paint', 0xf4f4f0, 0.36, 0.3, 0.12, { x: -3.2, y: 1.5, z: 4.84, b: 0.01 }); fx.add('lit', 'firstaid', -3.2, 1.5, 4.775, '-z', 0.32, 0.16);
    // lockers along the back wall, a supply shelf, an extinguisher
    const lockers = (x0, z, n, face, tint = 0x6a7a90) => {   // a row along x against a wall, opening towards face (+1 = +z)
      const w = 0.4, d = 0.45, h = 1.85, zc = z + face * d / 2;
      for (let i = 0; i < n; i++) {
        const x = x0 + w / 2 + i * w;
        k.det.box('paint', tint, w - 0.01, h, d, { x, y: h / 2 + 0.1, z: zc, b: 0.004 });
        k.det.box('slots', tint, w * 0.6, 0.14, 0.01, { x, y: h - 0.05, z: zc + face * d / 2, b: 0 });
        k.det.box('chrome', 0xd8dce0, 0.02, 0.12, 0.03, { x: x + w * 0.3, y: 1.05, z: zc + face * (d / 2 + 0.01) });
        k.det.box('paper', 0xffffff, 0.08, 0.05, 0.005, { x, y: h - 0.25, z: zc + face * d / 2 });
      }
      k.det.box('paint', 0x2a2e34, n * w, 0.1, d - 0.04, { x: x0 + n * w / 2, y: 0.05, z: zc });
      k.solid(x0, 0, Math.min(z, z + face * d), x0 + n * w, h + 0.1, Math.max(z, z + face * d));
    };
    lockers(-9.95, 4.9, 4, -1);
    const sup = k.place('metalshelf', -1.6, 0, 4.9, PI, { back: true });
    k.fillShelf(sup, { boxM: 2, filebox: 2, boxS: 2 }, 0.9, { levels: [0] }); k.fillShelf(sup, { ...REAGENT, book: 2, mug: 1 }, 0.6, { levels: [1, 2, 3] }); k.fillShelf(sup, { boxS: 3, boxM: 1 }, 0.7, { levels: [4] });
    k.place('extinguisher', -9.65, 0, -5.9, 0.4); k.place('bucket', 2.9, 0, 1.2, 0.3);
    sign('chart2', -9.985, 1.65, -4.7, '+x', 1.3, 0.65);
    k.decal('hand', -9.99, 1.0, -3.6, '+x', 0.3, 0.35, 0.3, 0.5);

    // ================================================= THE CONTROL ROOM (behind the glass)
    // the console along the window: operators sit north of it, looking out over the test floor
    const DX0 = -8.0, DX1 = -0.8, DZ0 = -7.45, DZ1 = -6.6, DTOP = 0.76, dm = (DX0 + DX1) / 2;
    k.det.box('paint', 0x3a3e46, DX1 - DX0, DTOP - 0.04, DZ1 - DZ0 - 0.1, { x: dm, y: (DTOP - 0.04) / 2, z: (DZ0 + DZ1) / 2 + 0.05, b: 0.01 });
    k.det.box('plastic', 0x1c1e22, DX1 - DX0 + 0.04, 0.04, DZ1 - DZ0 + 0.02, { x: dm, y: DTOP - 0.02, z: (DZ0 + DZ1) / 2, b: 0.008 });
    k.solid(DX0, 0, DZ0, DX1, DTOP, DZ1);
    const monitor = (x, cell, cctv = false) => {
      k.det.box('plastic', 0x15171b, 0.62, 0.38, 0.04, { x, y: 1.03, z: -6.84, b: 0.008 });
      k.det.box('plastic', 0x22252a, 0.05, 0.12, 0.04, { x, y: 0.82, z: -6.82 }); k.det.box('plastic', 0x22252a, 0.22, 0.012, 0.16, { x, y: DTOP + 0.006, z: -6.86 });
      if (!cctv) fx.add('glow', cell, x, 1.03, -6.865, '-z', 0.56, 0.32, cell === 'screenoff' ? 1 : 0.95);
      k.det.box('plastic', 0x2a2c30, 0.44, 0.02, 0.15, { x, y: DTOP + 0.01, z: -7.15, b: 0.004 });   // keyboard
      k.lamp(x, 1.0, -7.2, 0x6a9ad8, 0.22, 2.2);
    };
    monitor(-7.5, 'ecg'); monitor(-6.85, 'graph'); monitor(-4.95, null, true); monitor(-4.3, null, true); monitor(-3.65, null, true); monitor(-1.95, 'code'); monitor(-1.3, 'scan');
    k.det.box('plastic', 0x101214, 2.0, 0.36, 0.03, { x: -4.3, y: 1.03, z: -6.83 });   // (the cctv screens' bezel)
    k.scatter(DX0 + 0.1, -7.42, DX1 - 0.1, -7.3, { mug: 3, magazine: 1, book: 1, radio: 1, clock: 1 }, 4, { y: DTOP, pad: 0.02 });
    for (const x of [-7.2, -4.3, -1.6]) k.place('chair', x + R(-0.2, 0.2), 0, -8.05, PI + R(-0.4, 0.4));
    // server racks on the north wall
    for (const x of [-3.4, -2.75, -2.1, -1.45]) { k.det.box('paint', 0x1a1c20, 0.6, 2.0, 1.0, { x, y: 1.0, z: -9.5, b: 0.01 }); fx.add('glow', 'rack', x, 1.0, -8.995, '+z', 0.5, 1.86, 0.85); }
    k.solid(-3.7, 0, -10, -1.15, 2.0, -9.0); k.lamp(-2.4, 1.0, -8.6, 0x4a8aff, 0.35, 3.2);
    k.duct(-3.7, 2.62, -9.9, -1.15, 2.98, -9.4);
    // the whiteboard, filing, kitchenette
    k.det.box('steel', 0xa8b0b8, 0.03, 1.12, 2.24, { x: -9.98, y: 1.55, z: -8.3, b: 0.004 }); sign('whiteboard', -9.96, 1.55, -8.3, '+x', 2.16, 1.08);
    k.det.box('steel', 0xa8b0b8, 0.08, 0.025, 1.6, { x: -9.93, y: 0.99, z: -8.3, b: 0.004 });
    k.place('filecab', -9.5, 0, -6.6, PI, { back: true }); k.place('filecab', -8.95, 0, -6.6, PI, { back: true });
    k.det.box('paint', 0xd8dce0, 1.8, 0.86, 0.6, { x: 1.3, y: 0.43, z: -9.7, b: 0.01 }); k.det.box('plastic', 0x6a6460, 1.84, 0.04, 0.64, { x: 1.3, y: 0.88, z: -9.68, b: 0.006 });
    k.solid(0.4, 0, -10, 2.2, 0.9, -9.38);
    k.scatter(0.5, -9.95, 2.1, -9.45, { kettle: 1, mug: 3, jar: 1, radio: 1, bottle: 1 }, 6, { y: 0.9, pad: 0.02 });
    k.place('fridge', 2.75, 0, -10, 0, { back: true });
    sign('notice', -0.3, 1.6, -9.99, '+z', 0.9, 0.9); sign('auth', 3.39, 2.4, -8.4, '-x', 0.8, 0.2);
    k.decal('grime', -4.3, 0, -8.0, 'floor', 6.0, 1.4, 0, 0.5);

    // ================================================= THE WET LAB
    const island = (x0, x1, zc) => {
      const D = 1.4, z0 = zc - D / 2, z1 = zc + D / 2, xm = (x0 + x1) / 2, L = x1 - x0;
      k.det.box('paint', 0xc4ccd6, L - 0.04, 0.78, D - 0.1, { x: xm, y: 0.47, z: zc, b: 0.01 });
      k.det.box('paint', 0x2a2e34, L - 0.1, 0.08, D - 0.2, { x: xm, y: 0.04, z: zc });
      for (let x = x0 + 0.5; x < x1 - 0.2; x += 0.5) for (const s of [-1, 1]) k.det.box('steel', 0x9aa0a8, 0.012, 0.6, 0.01, { x, y: 0.5, z: zc + s * (D / 2 - 0.05) });
      k.det.box('plastic', 0x23262a, L, 0.035, D, { x: xm, y: 0.8975, z: zc, b: 0.006 });
      // the reagent shelf down the spine
      for (const x of [x0 + 0.05, xm, x1 - 0.05]) k.det.box('steel', 0xb0b6bc, 0.04, 0.85, 0.04, { x, y: 1.34, z: zc });
      for (const y of [1.25, 1.62]) { k.det.box('steel', 0xc8ccd0, L, 0.025, 0.34, { x: xm, y, z: zc, b: 0.004 }); k.solid(x0, y - 0.0125, zc - 0.17, x1, y + 0.0125, zc + 0.17, { shadow: false }); }
      k.solid(x0, 0, z0, x1, 0.915, z1);
      k.scatter(x0 + 0.1, z0 + 0.06, x1 - 0.1, zc - 0.22, BENCH, 7, { y: 0.915, pad: 0.02 });
      k.scatter(x0 + 0.1, zc + 0.22, x1 - 0.1, z1 - 0.06, BENCH, 7, { y: 0.915, pad: 0.02 });
      for (const y of [1.2625, 1.6325]) k.scatter(x0 + 0.06, zc - 0.15, x1 - 0.06, zc + 0.15, REAGENT, 6, { y, pad: 0.01 });
      k.lamp(xm, 1.2, zc, 0xf0f4ff, 0.25, 2.5);
    };
    island(4.8, 7.9, -7.0); island(4.8, 7.9, -4.4);
    // microscopes and a centrifuge, bolted down
    const scope = (x, z, ry) => {
      k.det.box('paint', 0xe8eaec, 0.2, 0.04, 0.28, { x, y: 0.935, z, ry, b: 0.01 });
      k.det.box('paint', 0xe8eaec, 0.05, 0.3, 0.08, { x: x - Math.sin(ry) * 0.1, y: 1.08, z: z - Math.cos(ry) * 0.1, ry });
      k.det.cyl('steel', 0x2a2c30, 0.025, 0.2, { x, y: 1.0, z, rx: 0.5, seg: 10 }); k.det.cyl('plastic', 0x1a1a1a, 0.018, 0.12, { x, y: 1.16, z: z - 0.02, rx: -0.5, seg: 8 });
      k.solid(x - 0.12, 0.9, z - 0.15, x + 0.12, 1.25, z + 0.15, { shadow: false });
    };
    scope(5.4, -7.45, 0); scope(7.0, -4.0, PI);
    k.det.cyl('paint', 0xdce0e4, 0.2, 0.28, { x: 7.3, y: 0.915, z: -6.55, seg: 16 }); k.det.cyl('plastic', 0x3a6ab0, 0.17, 0.02, { x: 7.3, y: 1.195, z: -6.55, seg: 16 });
    k.solid(7.1, 0.9, -6.75, 7.5, 1.22, -6.35, { shadow: false });
    // fume hoods on the east wall
    const hood = (zc) => {
      const z0 = zc - 0.9, z1 = zc + 0.9, x0 = 9.1;
      k.det.box('paint', 0xe8c040, 0.88, 0.84, 1.76, { x: 9.55, y: 0.42, z: zc, b: 0.01 }); fx.add('lit', 'flam', x0 - 0.005, 0.55, zc, '-x', 0.6, 0.22);
      k.det.box('plastic', 0x2a2c30, 0.9, 0.05, 1.8, { x: 9.55, y: 0.875, z: zc, b: 0.006 });
      for (const s of [-1, 1]) k.det.box('paint', 0xe4e6e8, 0.9, 1.5, 0.06, { x: 9.55, y: 1.65, z: zc + s * 0.87 });
      k.det.box('paint', 0xd8dade, 0.04, 1.5, 1.8, { x: 9.98, y: 1.65, z: zc });
      k.det.box('paint', 0xe4e6e8, 0.9, 0.5, 1.8, { x: 9.55, y: 2.65, z: zc, b: 0.01 });
      k.det.box('plain', 0xf4f8ff, 0.4, 0.02, 1.5, { x: 9.6, y: 2.385, z: zc, glow: 2.4 }); k.lamp(9.55, 2.1, zc, 0xf0f6ff, 0.6, 3);
      k.det.box('steel', 0xa8b0b8, 0.04, 0.05, 1.74, { x: x0, y: 1.38, z: zc }); k.det.box('steel', 0xa8b0b8, 0.03, 0.03, 1.5, { x: x0 - 0.04, y: 1.32, z: zc });
      panes.push({ x: x0 + 0.01, y: 1.86, z: zc, face: '-x', w: 1.74, h: 0.92 });
      k.solid(x0, 0, z0, 10, 0.9, z1); k.solid(x0, 1.36, z0, 10, 2.9, z1, { shadow: false });
      k.duct(9.3, 2.9, zc - 0.2, 9.7, C, zc + 0.2);
      k.scatter(9.2, z0 + 0.15, 9.85, z1 - 0.15, { bottle: 2, jar: 2, bleach: 1 }, 3, { y: 0.9, pad: 0.02 });
    };
    hood(-8.4); hood(-6.4);
    // specimen fridges, the -80 freezer
    for (const x of [4.45, 5.3, 6.15]) {
      k.det.box('enamel', 0xeef0f2, 0.82, 1.95, 0.72, { x, y: 0.975, z: -9.64, b: 0.012 });
      k.det.box('steel', 0xb0b8c0, 0.7, 1.66, 0.02, { x, y: 1.0, z: -9.27, b: 0.004 });
      fx.add('glow', 'fridgein', x, 1.0, -9.255, '+z', 0.64, 1.6, 0.9);
      k.det.box('chrome', 0xd8dce0, 0.025, 0.5, 0.03, { x: x + 0.3, y: 1.15, z: -9.24 });
      k.det.box('plastic', 0x2a2c30, 0.3, 0.08, 0.01, { x, y: 1.88, z: -9.275, glow: 0 }); fx.add('glow', 'minus80', x - 0.05, 1.88, -9.268, '+z', 0.12, 0.06, 0.8);
    }
    k.solid(4.04, 0, -10, 6.56, 1.95, -9.27); k.lamp(5.3, 1.0, -8.9, 0xc8e4ff, 0.35, 2.4);
    k.place('freezer', 7.4, 0, -10, 0, { back: true }); sign('minus80', 7.4, 1.25, -9.99, '+z', 0.3, 0.3);
    // gas cylinders chained in the corner
    for (const [i, z] of [-0.4, -0.05, 0.3].entries()) {
      const col = [0x2a6a3a, 0x8a9098, 0x3a3a3a][i];
      k.det.lathe('paint', col, [[0, 0], [0.11, 0], [0.115, 0.04], [0.115, 1.32], [0.08, 1.42], [0.03, 1.46], [0, 1.46]], { seg: 14, x: 3.85, y: 0, z });
      k.det.cyl('steel', 0xb8a060, 0.025, 0.12, { x: 3.85, y: 1.46, z, seg: 8 });
    }
    for (const y of [0.6, 1.1]) k.det.box('iron', 0x5a5a5a, 0.24, 0.02, 1.0, { x: 3.85, y, z: -0.05 });
    k.solid(3.6, 0, -0.55, 4.0, 1.5, 0.45); sign('gas', 3.61, 1.85, -0.05, '+x', 0.62, 0.23);
    // a sink and the eye wash on the south wall
    k.det.box('steel', 0xc0c6cc, 1.7, 0.06, 0.6, { x: 9.05, y: 0.88, z: 0.6, b: 0.01 }); k.det.box('paint', 0xc4ccd6, 1.66, 0.82, 0.56, { x: 9.05, y: 0.43, z: 0.62, b: 0.01 });
    k.det.box('steel', 0x6a7078, 0.6, 0.02, 0.4, { x: 9.3, y: 0.905, z: 0.6 }); k.det.tube('chrome', 0xffffff, [[9.3, 0.91, 0.86], [9.3, 1.22, 0.86], [9.3, 1.25, 0.7], [9.3, 1.12, 0.62]], 0.012, { seg: 6, n: 12 });
    k.solid(8.2, 0, 0.3, 9.9, 0.91, 0.9);
    k.scatter(8.25, 0.35, 8.9, 0.85, { bleach: 1, detergent: 1, spraycan: 1, bottle: 1 }, 3, { y: 0.91, pad: 0.02 });
    k.pipe([[7.7, 0.95, 0.88], [7.7, 1.15, 0.88], [7.7, 1.15, 0.72]], 0.018, 'galv'); k.det.lathe('paint', 0x1a9a4a, [[0, 0], [0.12, 0.0], [0.14, 0.06], [0.13, 0.07], [0, 0.03]], { seg: 14, x: 7.7, y: 1.12, z: 0.66 });
    sign('eyewash', 7.7, 1.85, 0.89, '-z', 0.5, 0.25); fx.add('glow', 'eyewash', 7.7, 1.85, 0.888, '-z', 0.5, 0.25, 0.25);
    const ws = k.place('metalshelf', 3.6, 0, -5.75, HP, { back: true });
    k.fillShelf(ws, { boxM: 2, filebox: 1, boxS: 2 }, 0.9, { levels: [0] }); k.fillShelf(ws, REAGENT, 0.65, { levels: [1, 2, 3] }); k.fillShelf(ws, { boxS: 3 }, 0.7, { levels: [4] });
    sign('bio', 3.61, 1.6, -1.15, '+x', 0.36, 0.36); sign('anatomy', 3.61, 1.55, -7.1, '+x', 0.6, 0.9);
    k.decal('water', 6.2, 0, -5.7, 'floor', 1.4, 1.0, 0.8, 0.4); k.decal('drain', 6.3, 0, -2.0, 'floor', 0.4, 0.4); k.decal('grime', 8.6, 0, -7.4, 'floor', 1.6, 3.2, 0, 0.5);
    k.decal('oldblood', 5.6, 0, -2.4, 'floor', 0.7, 0.5, 2.2, 0.4);
    k.scatter(4.2, -3.3, 9.0, -0.2, { bucket: 1, boxM: 1, stool: 2, filebox: 1 }, 4, { pad: 0.2 });

    // ================================================= DECON AND THE COLD STORE
    sign('decon', 6.6, 2.42, 0.89, '-z', 0.8, 0.2); sign('decon', 6.6, 2.42, 1.11, '+z', 0.8, 0.2);
    // the safety shower
    const SX = 5.0, SZ = 2.4;
    k.pipe([[SX, C, SZ - 1.25], [SX, 2.45, SZ - 1.25], [SX, 2.45, SZ]], 0.022, 'galv');
    k.det.lathe('paint', 0x1a9a4a, [[0, 0], [0.16, 0], [0.18, 0.05], [0.03, 0.12], [0, 0.12]], { seg: 16, x: SX, y: 2.3, z: SZ });
    k.det.rod('steel', 0x9aa0a8, 0.006, 0.6, { x: SX + 0.25, y: 2.1, z: SZ, rz: HP }); k.det.torus('paint', 0x1a9a4a, 0.07, 0.01, { x: SX + 0.25, y: 1.75, z: SZ, ry: HP });
    for (const [x, z, w, d] of [[SX, SZ - 0.6, 1.3, 0.08], [SX, SZ + 0.6, 1.3, 0.08], [SX - 0.6, SZ, 0.08, 1.3], [SX + 0.6, SZ, 0.08, 1.3]]) k.det.box('paint', 0x1a9a4a, w, 0.003, d, { x, y: 0.0015, z, b: 0 });
    k.decal('drain', SX, 0, SZ, 'floor', 0.4, 0.4); k.decal('water', SX, 0, SZ, 'floor', 1.6, 1.4, 0.3, 0.6);
    sign('shower', 3.61, 2.3, SZ, '+x', 0.56, 0.28); fx.add('glow', 'shower', 3.609, 2.3, SZ, '+x', 0.56, 0.28, 0.22);
    // lockers along the east wall, a bench
    for (let i = 0; i < 8; i++) {
      const z = 2.0 + 0.2 + i * 0.4, x = 9.775, w = 0.4, h = 1.85;
      k.det.box('paint', 0x5a6e88, 0.45, h, w - 0.01, { x, y: h / 2 + 0.1, z, b: 0.004 });
      k.det.box('slots', 0x5a6e88, 0.01, 0.14, w * 0.6, { x: x - 0.225, y: h - 0.05, z, b: 0 });
      k.det.box('chrome', 0xd8dce0, 0.03, 0.12, 0.02, { x: x - 0.235, y: 1.05, z: z + w * 0.3 });
    }
    k.det.box('paint', 0x2a2e34, 0.41, 0.1, 3.2, { x: 9.775, y: 0.05, z: 3.8 }); k.solid(9.55, 0, 2.0, 10, 1.95, 5.2);
    k.det.box('wood2', 0xc8a070, 0.36, 0.04, 2.6, { x: 8.85, y: 0.45, z: 3.6, b: 0.006 });
    for (const z of [2.45, 4.75]) k.det.box('steel', 0x8a9098, 0.3, 0.43, 0.04, { x: 8.85, y: 0.215, z });
    k.solid(8.67, 0, 2.3, 9.03, 0.47, 4.9);
    k.scatter(8.7, 2.4, 9.0, 4.8, { magazine: 1, mug: 1, ducttape: 1 }, 2, { y: 0.47, pad: 0.02 });
    // biohazard bins, cleaning gear
    for (const [i, z] of [3.0, 3.65, 4.3].entries()) { k.det.lathe('plastic', i === 1 ? 0xe8c020 : 0xc8202a, [[0, 0], [0.2, 0], [0.23, 0.62], [0.245, 0.64], [0.245, 0.7], [0, 0.72]], { seg: 14, x: 3.95, y: 0, z }); fx.add('lit', 'bio', 3.95 + 0.215, 0.4, z, '+x', 0.18, 0.18); }
    k.solid(3.7, 0, 2.75, 4.2, 0.72, 4.55);
    k.scatter(5.6, 4.4, 8.3, 5.4, { bucket: 1, shopvac: 1, bleach: 2, detergent: 1, spraycan: 1, extinguisher: 1, boxM: 1 }, 6, { pad: 0.08 });
    // the cold store: shelving and chest freezers
    const cs = x => { const s = k.place('metalshelf', x, 0, 10, PI, { back: true }); k.fillShelf(s, { boxM: 2, boxL: 1, filebox: 1 }, 0.9, { levels: [0] }); k.fillShelf(s, STORE, 0.7, { levels: [1, 2, 3] }); k.fillShelf(s, { boxS: 3, boxM: 1 }, 0.7, { levels: [4] }); };
    cs(4.7); cs(6.1); cs(7.5);
    k.place('freezer', 10, 0, 6.6, -HP, { back: true }); k.place('freezer', 10, 0, 8.3, -HP, { back: true });
    k.det.box('steel', 0x8a929c, 0.86, 0.26, 0.02, { x: 6.6, y: 2.8, z: 5.6 }); sign('cold', 6.6, 2.8, 5.585, '-z', 0.8, 0.2);
    for (const x of [6.25, 6.95]) k.det.rod('steel', 0x8a929c, 0.006, C - 2.93, { x, y: (C + 2.93) / 2, z: 5.6, rz: HP });
    // a strip curtain hung across the cold store (a rail and the strips)
    k.det.box('steel', 0x9aa0a8, 6.4, 0.05, 0.05, { x: 6.8, y: 2.6, z: 5.6 });
    for (let x = 3.8; x < 9.9; x += 0.22) if (Math.abs(x - 6.6) > 0.75) k.det.box('plastic', 0xc8dce8, 0.2, 2.0, 0.006, { x, y: 1.6, z: 5.6 + (Math.round(x * 5) % 2) * 0.008, b: 0 });
    k.shade(3.7, 0.6, 5.58, 5.85, 2.6, 5.62); k.shade(7.35, 0.6, 5.58, 9.9, 2.6, 5.62);
    k.decal('grime', 6.6, 0, 7.6, 'floor', 4.0, 2.6, 0, 0.5); k.decal('salt', 6.6, 0, 9.4, 'floor', 3.0, 1.0, 0, 0.4); k.decal('water', 8.6, 0, 7.4, 'floor', 1.2, 1.0, 1.2, 0.5);
    k.scatter(4.0, 6.0, 9.2, 9.2, { boxM: 2, boxL: 1, filebox: 1, cooler: 1, bin: 1 }, 5, { pad: 0.1 });

    // ================================================= THE MORTUARY PREP ROOM
    sign('prep', 1.0, 2.52, 4.89, '-z', 0.8, 0.2);
    // cold chambers on the west wall: 2 x 2 doors in a stainless block
    k.det.box('steel', 0xb8c0c8, 1.0, 2.2, 3.4, { x: -9.5, y: 1.1, z: 7.8, b: 0.01 });
    for (const [i, [y, z]] of [[0.62, 6.95], [0.62, 8.65], [1.55, 6.95], [1.55, 8.65]].entries()) {
      k.det.box('steel', 0xd0d6dc, 0.03, 0.8, 1.5, { x: -8.99, y, z, b: 0.006 });
      k.det.box('chrome', 0xe8ecf0, 0.06, 0.05, 0.4, { x: -8.95, y: y + 0.2, z });
      fx.add('lit', 'tags', -8.97, y - 0.22, z - 0.45, '+x', 0.22, 0.12, 1, { uv: [i / 6, 0, (i + 1) / 6, 1] });
    }
    k.solid(-10, 0, 6.1, -9.0, 2.2, 9.5); k.decal('water', -8.6, 0, 7.8, 'floor', 1.2, 2.2, 0, 0.5);
    // the autopsy table: a steel slab with a lip on a pedestal, and the light over it
    const TX = -5.2, TZ = 7.5;
    k.det.lathe('steel', 0xa8b0b8, [[0, 0], [0.3, 0], [0.3, 0.04], [0.12, 0.08], [0.1, 0.84], [0, 0.84]], { seg: 16, x: TX, y: 0, z: TZ });
    k.det.box('steel', 0xc8d0d8, 2.2, 0.05, 0.78, { x: TX, y: 0.875, z: TZ, b: 0.008 });
    for (const s of [-1, 1]) k.det.box('steel', 0xd0d8e0, 2.2, 0.06, 0.03, { x: TX, y: 0.93, z: TZ + s * 0.375 });
    for (const s of [-1, 1]) k.det.box('steel', 0xd0d8e0, 0.03, 0.06, 0.78, { x: TX + s * 1.085, y: 0.93, z: TZ });
    k.det.cyl('iron', 0x2a2a2a, 0.04, 0.01, { x: TX + 0.95, y: 0.9, z: TZ, seg: 10 });
    k.solid(TX - 1.1, 0, TZ - 0.39, TX + 1.1, 0.9, TZ + 0.39);
    k.decal('drain', TX + 1.1, 0, TZ, 'floor', 0.5, 0.5); k.decal('oldblood', TX + 0.6, 0, TZ + 0.2, 'floor', 1.6, 1.2, 0.4, 0.55); k.decal('water', TX, 0, TZ, 'floor', 2.8, 1.8, 0, 0.5);
    k.det.rod('steel', 0x9aa0a8, 0.02, C - 2.55, { x: TX, y: (C + 2.55) / 2, z: TZ, rz: HP });
    k.det.lathe('paint', 0xe8ecf0, [[0, 0.12], [0.3, 0.02], [0.34, 0], [0.32, -0.02], [0, -0.02]], { seg: 20, x: TX, y: 2.45, z: TZ });
    k.det.cyl('plain', 0xffffff, 0.26, 0.01, { x: TX, y: 2.42, z: TZ, seg: 20, glow: 3 }); k.lamp(TX, 2.2, TZ, 0xf4f8ff, 2.2, 6); k.halo(TX, 2.36, TZ, 0xe8f0ff, 0.5);
    // a gurney with a bag on it, the instrument trolley, sinks, a body scale
    const GX = -1.4, GZ = 8.6;
    k.det.box('steel', 0xb8c0c8, 1.9, 0.04, 0.62, { x: GX, y: 0.78, z: GZ, b: 0.008 }); k.det.box('vinyl', 0x2a3a5a, 1.86, 0.08, 0.58, { x: GX, y: 0.84, z: GZ, b: 0.03 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.det.box('steel', 0x9aa0a8, 0.03, 0.74, 0.03, { x: GX + sx * 0.9, y: 0.4, z: GZ + sz * 0.28 }); k.det.cyl('rubber', 0x1a1a1a, 0.05, 0.04, { x: GX + sx * 0.9, y: 0.05, z: GZ + sz * 0.28, rx: HP, c: true, seg: 10 }); }
    k.solid(GX - 0.95, 0, GZ - 0.31, GX + 0.95, 0.88, GZ + 0.31);
    k.place('sleepingbag', GX, 0.88, GZ, HP + 0.05);
    const c2 = cart(-3.3, 6.0, 0);
    k.scatter(c2[0], c2[1], c2[2], c2[3], TOOLS, 6, { y: 0.875, pad: 0.01 });
    k.scatter(c2[0], c2[1], c2[2], c2[3], { bucket: 1, bleach: 1, boxS: 1 }, 2, { y: 0.345, pad: 0.01 });
    k.det.box('steel', 0xc0c6cc, 3.8, 0.06, 0.64, { x: -1.5, y: 0.88, z: 9.68, b: 0.01 }); k.det.box('steel', 0xa8b0b8, 3.76, 0.84, 0.6, { x: -1.5, y: 0.43, z: 9.7, b: 0.01 });
    for (const x of [-2.6, -0.4]) { k.det.box('iron', 0x4a5058, 0.7, 0.02, 0.44, { x, y: 0.905, z: 9.66 }); k.det.tube('chrome', 0xffffff, [[x, 0.91, 9.96], [x, 1.3, 9.96], [x, 1.33, 9.78], [x, 1.18, 9.7]], 0.012, { seg: 6, n: 12 }); }
    k.solid(-3.4, 0, 9.36, 0.4, 0.91, 10);
    k.scatter(-1.6, 9.4, -1.2, 9.95, { bleach: 1, spraycan: 1 }, 2, { y: 0.91, pad: 0.02 });
    sign('anatomy', 1.9, 1.6, 9.99, '-z', 0.8, 1.2); sign('notice', -6.6, 1.6, 9.99, '-z', 0.8, 0.8);
    k.det.box('paint', 0xd8dce0, 0.7, 0.06, 0.7, { x: -8.2, y: 0.03, z: 9.4, b: 0.01 }); k.det.box('plastic', 0x1a1c20, 0.3, 0.12, 0.04, { x: -8.2, y: 0.2, z: 9.73 });   // floor scale
    const ps = k.place('metalshelf', 3.4, 0, 6.2, -HP, { back: true });
    k.fillShelf(ps, { boxM: 2, filebox: 1 }, 0.9, { levels: [0] }); k.fillShelf(ps, { jar: 4, bottle: 3, bleach: 2, boxS: 3, detergent: 1, spraycan: 1 }, 0.7, { levels: [1, 2, 3] }); k.fillShelf(ps, { boxS: 3 }, 0.7, { levels: [4] });
    k.pipe([[-9.9, 2.9, 5.2], [3.3, 2.9, 5.2]], 0.03, 'pvc'); k.pipe([[-9.9, 2.8, 5.25], [3.3, 2.8, 5.25]], 0.014, 'copper');
    k.decal('grime', -4.0, 0, 7.4, 'floor', 6.0, 3.6, 0, 0.4); k.decal('oldblood', -2.0, 0, 7.0, 'floor', 0.6, 0.5, 1.0, 0.35); k.decal('hand', -9.99 + 0.99, 1.0, 9.65, '+x', 0.3, 0.3, 0.4, 0.4);
    k.scatter(-8.4, 5.4, 1.8, 6.6, { bucket: 1, boxS: 1, stool: 1 }, 2, { pad: 0.3 });

    // the pipes and ducts above the corridor of rooms
    k.duct(4.0, 2.75, -9.7, 4.6, 3.1, 9.7);
    k.pipe([[4.8, 3.0, -9.9], [4.8, 3.0, 9.9]], 0.02, 'copper'); k.pipe([[9.85, 3.0, -9.9], [9.85, 3.0, 9.9]], 0.04, 'pvc');

    k.finish();
    fx.build();
    glass(k, panes);
  },
};
