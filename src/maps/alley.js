// The Backstreets: a night run of alleys and streets, fought through in order.
//   1 Dead End     a walled-off alley: dumpsters, a fire escape, a light on the blink
//   2 The Cut      a long narrow alley between brick walls, the rail bridge overhead
//   3 Canal St     a small street crossing: parked cars, a bus stop, a shuttered corner store
//   4 Under the El a back lot under the elevated rail: burning barrels, pallets, a container
//   5 The Cage     a fenced basketball court under one big floodlight
// Between them: chain-link gates and a roll-down shutter (their own meshes, so they can open).
// 48 x 48 m, built with the map kit; signs, neon, posters and graffiti are painted here on one
// canvas. The gates, fire, steam and the flickering lamp move in frame(t, dt).
const PI = Math.PI, TAU = PI * 2, HP = PI / 2;
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const hexLin = h => [lin(h >> 16 & 255), lin(h >> 8 & 255), lin(h & 255)];
function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ------------------------------------------------------------------ the sign atlas (2048 x 1024)
const AW = 2048, AH = 1024, CELLS = {}, DRAW = [];
const cell = (name, x, y, w, h, fn) => { CELLS[name] = [x, y, w, h]; DRAW.push([name, fn]); };
const SANS = '"Helvetica Neue", Helvetica, Arial, Roboto, sans-serif';
const HEAVY = '"Arial Black", "Helvetica Neue", Helvetica, Arial, Roboto, sans-serif';
const SERIF = 'Georgia, "Times New Roman", "Noto Serif", serif';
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
function neonRect(g, x, y, w, h, r, col, lw = 4) {
  g.save(); g.strokeStyle = col; g.shadowColor = col; g.lineJoin = 'round';
  const path = () => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
  g.globalAlpha = 0.5; g.shadowBlur = 18; g.lineWidth = lw * 3; path(); g.stroke();
  g.globalAlpha = 1; g.shadowBlur = 6; g.lineWidth = lw; path(); g.stroke();
  g.strokeStyle = whiten(col); g.shadowBlur = 2; g.lineWidth = lw * 0.4; path(); g.stroke(); g.restore();
}
function grime(g, w, h, r, k = 1) {
  const q = g.createLinearGradient(0, h * 0.55, 0, h); q.addColorStop(0, 'rgba(40,30,20,0)'); q.addColorStop(1, `rgba(40,30,20,${0.45 * k})`); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40 * k; i++) { g.fillStyle = `rgba(30,24,18,${0.05 + r() * 0.15})`; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 4, 0, TAU); g.fill(); }
  for (let i = 0; i < 6 * k; i++) { const x = r() * w; g.fillStyle = 'rgba(30,22,14,.18)'; g.fillRect(x, h * (0.5 + r() * 0.3), 1 + r() * 2, h); }
}
function boxSign(g, w, h, r, bg, draw) {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, bg[0]); q.addColorStop(1, bg[1]); g.fillStyle = q; g.fillRect(0, 0, w, h);
  draw(g, w, h);
  const rq = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.62); rq.addColorStop(0, 'rgba(255,255,255,.10)'); rq.addColorStop(1, 'rgba(0,0,0,.42)'); g.fillStyle = rq; g.fillRect(0, 0, w, h);
  grime(g, w, h, r, 0.8);
  g.strokeStyle = '#151515'; g.lineWidth = 10; g.strokeRect(0, 0, w, h); g.strokeStyle = '#3a3a3a'; g.lineWidth = 2; g.strokeRect(6, 6, w - 12, h - 12);
}
function paper(g, w, h, r, col) {
  g.fillStyle = col; g.beginPath(); const pts = [];
  for (let i = 0; i <= 12; i++) pts.push([4 + i * (w - 8) / 12, 3 + r() * 6]);
  for (let i = 0; i <= 16; i++) pts.push([w - 3 - r() * 6, 4 + i * (h - 8) / 16]);
  for (let i = 12; i >= 0; i--) pts.push([4 + i * (w - 8) / 12, h - 3 - r() * (i > 8 ? 30 : 6)]);
  for (let i = 16; i >= 0; i--) pts.push([3 + r() * 6, 4 + i * (h - 8) / 16]);
  pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill();
}
function age(g, w, h, r, k = 1) {
  g.save(); g.globalCompositeOperation = 'source-atop';
  const q = g.createLinearGradient(0, 0, w * 0.3, h); q.addColorStop(0, 'rgba(120,100,60,.05)'); q.addColorStop(1, `rgba(90,70,40,${0.35 * k})`); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 30 * k; i++) { g.fillStyle = `rgba(70,55,35,${0.06 + r() * 0.12})`; g.beginPath(); g.ellipse(r() * w, r() * h, 3 + r() * 14, 2 + r() * 9, r() * 3, 0, TAU); g.fill(); }
  for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1; g.beginPath(); const y = r() * h; g.moveTo(0, y); g.lineTo(w, y + (r() - 0.5) * 20); g.stroke(); }
  g.restore();
}
// a spray-painted piece: dark outline, coloured outline, gradient fill, highlights, drips
function tag(g, w, h, r, s, fill, outline, o = {}) {
  g.save(); g.translate(w / 2 + (o.dx ?? 0), h / 2 + 6 + (o.dy ?? 0)); g.rotate(o.rot ?? -0.06);
  if (o.skew) g.transform(1, 0, o.skew, 1, 0, 0);
  const z = fitFont(g, s, o.size ?? 120, w * (o.fill ?? 0.9), { font: HEAVY }); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = z * 0.32; g.strokeStyle = '#0c0c0c'; g.strokeText(s, 6, 8);
  g.lineWidth = z * 0.2; g.strokeStyle = outline; g.strokeText(s, 0, 0);
  const q = g.createLinearGradient(0, -z / 2, 0, z / 2); fill.forEach((c, i) => q.addColorStop(i / (fill.length - 1), c)); g.fillStyle = q; g.fillText(s, 0, 0);
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.75)'; g.beginPath(); for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * w * 0.8, y = -z * 0.25; g.moveTo(x, y); g.lineTo(x + 8 + r() * 10, y - 4); } g.stroke();
  g.restore();
  g.strokeStyle = outline; for (let i = 0; i < (o.drips ?? 9); i++) { const x = w * (0.12 + r() * 0.76), y = h * (0.62 + r() * 0.12); g.lineWidth = 2 + r() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 2, y + 12 + r() * 40); g.stroke(); }
  if (o.crown) { g.strokeStyle = '#f2f2f2'; g.lineWidth = 4; g.beginPath(); g.moveTo(w * 0.72, h * 0.2); g.lineTo(w * 0.75, h * 0.07); g.lineTo(w * 0.79, h * 0.15); g.lineTo(w * 0.83, h * 0.05); g.lineTo(w * 0.87, h * 0.18); g.closePath(); g.stroke(); }
  if (o.stars) for (let i = 0; i < o.stars; i++) { const x = w * (0.05 + r() * 0.9), y = h * (0.08 + r() * 0.2), s2 = 6 + r() * 8; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - s2, y); g.lineTo(x + s2, y); g.moveTo(x, y - s2); g.lineTo(x, y + s2); g.stroke(); }
}

// ---- row A: shop signs and neon
cell('store', 0, 0, 512, 128, (g, w, h, r) => boxSign(g, w, h, r, ['#f0e8d0', '#c8bc98'], () => {
  g.fillStyle = '#1e5a2a'; g.fillRect(0, h * 0.74, w, h * 0.26);
  txt(g, 'NITE OWL', w * 0.4, h * 0.4, 74, '#c81e1e', { font: HEAVY, maxW: w * 0.66, stroke: '#3a0606', lw: 4 });
  g.fillStyle = '#c81e1e'; g.beginPath(); g.arc(w * 0.86, h * 0.38, 30, 0, TAU); g.fill(); g.fillStyle = '#f0e8d0'; for (const s of [-1, 1]) { g.beginPath(); g.arc(w * 0.86 + s * 11, h * 0.34, 9, 0, TAU); g.fill(); } g.fillStyle = '#111'; for (const s of [-1, 1]) { g.beginPath(); g.arc(w * 0.86 + s * 11, h * 0.34, 4, 0, TAU); g.fill(); }
  txt(g, 'GROCERY  ·  DELI  ·  CHECKS CASHED', w / 2, h * 0.87, 22, '#f0e8d0', { maxW: w - 40 });
}));
cell('lastcall', 512, 0, 512, 128, (g, w, h) => { neon(g, 'Last Call', w * 0.4, h * 0.46, 80, '#ff3c9a', { font: SERIF, style: 'italic', maxW: w * 0.7, lw: 0.06 }); neon(g, 'BAR', w * 0.86, h * 0.5, 50, '#28d8ff', { font: HEAVY, maxW: w * 0.22 }); });
cell('rooms', 1024, 0, 384, 128, (g, w, h) => { neon(g, 'ROOMS', w / 2, h * 0.38, 66, '#ff3a26', { font: HEAVY, maxW: w - 50 }); neon(g, 'BY THE WEEK', w / 2, h * 0.8, 26, '#ffb21a', { maxW: w - 80 }); });
cell('beer', 1408, 0, 384, 128, (g, w, h) => { neon(g, 'COLD', w * 0.3, h * 0.5, 54, '#2ad0ff', { font: HEAVY, maxW: w * 0.42 }); neon(g, 'BEER', w * 0.72, h * 0.5, 62, '#ffe24a', { font: HEAVY, maxW: w * 0.44 }); });
cell('open', 1792, 0, 256, 128, (g, w, h) => { neonRect(g, 14, 16, w - 28, h - 32, 26, '#2a7aff', 4); neon(g, 'OPEN', w / 2, h / 2 + 2, 64, '#ff2a2a', { font: HEAVY, maxW: w - 70 }); });

// ---- row B: windows (8 lit, 8 dark), street signs, notices
function windowCell(g, w, h, r, v) {
  g.fillStyle = '#16130f'; g.fillRect(0, 0, w, h);
  const x0 = 5, y0 = 5, iw = w - 10, ih = h - 12;
  g.save(); g.beginPath(); g.rect(x0, y0, iw, ih); g.clip();
  if (v < 8) {
    const pal = [['#ffe0a0', '#b06a2a'], ['#ffd08a', '#80461e'], ['#3a5a9a', '#0a0e1e'], ['#eef8ff', '#8898a8'], ['#ffa860', '#6a2810'], ['#f6dc9a', '#9a7a40'], ['#e2f2c6', '#6a7a4a'], ['#ffc8a0', '#5a3020']][v];
    const q = g.createLinearGradient(0, y0, 0, y0 + ih); q.addColorStop(0, pal[0]); q.addColorStop(1, pal[1]); g.fillStyle = q; g.fillRect(x0, y0, iw, ih);
    g.fillStyle = 'rgba(40,24,12,.55)';
    if (v !== 3) { g.fillRect(x0 + iw * 0.1, y0 + ih * 0.25, iw * 0.25, ih * 0.2); g.fillRect(x0 + iw * 0.55 + r() * 10, y0 + ih * 0.62, iw * 0.4, ih * 0.4); }
    if (v === 0 || v === 5) { const n = v === 5 ? 22 : 11; for (let i = 0; i < n; i++) { g.fillStyle = v === 5 ? 'rgba(120,90,40,.55)' : 'rgba(250,240,210,.85)'; g.fillRect(x0, y0 + i * 4.2, iw, 2.6); } }
    if (v === 1 || v === 4) { for (const s of [0, 1]) { g.fillStyle = v === 4 ? '#a83a18' : '#6a2222'; g.fillRect(x0 + s * iw * 0.72, y0, iw * 0.28, ih); } }
    if (v === 2) { const tq = g.createRadialGradient(w * 0.6, h * 0.65, 2, w * 0.6, h * 0.65, 40); tq.addColorStop(0, 'rgba(180,210,255,.9)'); tq.addColorStop(1, 'rgba(60,90,180,0)'); g.fillStyle = tq; g.fillRect(x0, y0, iw, ih); }
    if (v === 7 || v === 2) { g.fillStyle = 'rgba(15,10,8,.85)'; const px = x0 + iw * (0.3 + r() * 0.3); g.beginPath(); g.arc(px, y0 + ih * 0.42, 7, 0, TAU); g.fill(); g.beginPath(); g.moveTo(px - 15, y0 + ih); g.quadraticCurveTo(px - 16, y0 + ih * 0.52, px, y0 + ih * 0.5); g.quadraticCurveTo(px + 16, y0 + ih * 0.52, px + 15, y0 + ih); g.fill(); }
  } else {
    const q = g.createLinearGradient(0, y0, 0, y0 + ih); q.addColorStop(0, '#1a2236'); q.addColorStop(1, '#070a12'); g.fillStyle = q; g.fillRect(x0, y0, iw, ih);
    if (v === 12 || v === 13 || v === 14) {   // boarded up
      for (let i = 0; i < 4; i++) { g.fillStyle = ['#8a7050', '#7a6244', '#94785a', '#6e583e'][(i + v) % 4]; g.save(); g.translate(w / 2, y0 + 14 + i * ih / 4); g.rotate((r() - 0.5) * 0.2); g.fillRect(-w, -10, w * 2, 20); g.restore(); }
    } else {
      if (v % 2) { g.fillStyle = 'rgba(70,60,50,.35)'; g.fillRect(x0, y0, iw * 0.3, ih); g.fillRect(x0 + iw * 0.7, y0, iw * 0.3, ih); }
      if (v === 10) { g.strokeStyle = 'rgba(200,200,200,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 + 10, y0); g.lineTo(x0 + 30, y0 + 40); g.lineTo(x0 + 22, y0 + 70); g.moveTo(x0 + 30, y0 + 40); g.lineTo(x0 + iw, y0 + 50); g.stroke(); }
      g.save(); g.globalCompositeOperation = 'lighter'; const rq = g.createLinearGradient(0, 0, w, h); rq.addColorStop(0.2, 'rgba(90,110,150,0)'); rq.addColorStop(0.45, 'rgba(110,130,170,.22)'); rq.addColorStop(0.55, 'rgba(110,130,170,.05)'); rq.addColorStop(0.7, 'rgba(90,110,150,0)'); g.fillStyle = rq; g.fillRect(0, 0, w, h); g.restore();
    }
  }
  g.restore();
  g.fillStyle = '#2a2622'; g.fillRect(w / 2 - 2, y0, 4, ih); g.fillRect(x0, y0 + ih * 0.48, iw, 4);
  g.fillStyle = '#4a443c'; g.fillRect(0, h - 7, w, 7);
}
for (let v = 0; v < 16; v++) cell('w' + v, v * 80, 128, 80, 112, (g, w, h, r) => windowCell(g, w, h, r, v));
const streetSign = s => (g, w, h) => { g.fillStyle = '#1a6a3a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f0f0ea'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8); txt(g, s, w / 2, h / 2 + 2, 40, '#f0f0ea', { maxW: w - 30 }); };
cell('canal', 1280, 128, 352, 64, streetSign('CANAL ST'));
cell('ninth', 1280, 192, 352, 64, streetSign('9TH AVE'));
cell('keepout', 1632, 128, 256, 128, (g, w, h) => { g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#c81e1e'; g.fillRect(0, 0, w, 44); txt(g, 'DANGER', w / 2, 23, 32, '#fff', { font: HEAVY }); txt(g, 'PRIVATE PROPERTY', w / 2, 66, 20, '#111', { maxW: w - 20 }); txt(g, 'KEEP OUT', w / 2, 96, 30, '#c81e1e', { font: HEAVY }); g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4); });
cell('exit', 1888, 128, 128, 64, (g, w, h) => { g.fillStyle = '#1a0606'; g.fillRect(0, 0, w, h); txt(g, 'EXIT', w / 2, h / 2 + 2, 40, '#ff3a2a', { font: HEAVY, glow: '#ff2010', blur: 8 }); });
cell('grey', 2016, 128, 32, 32, g => { g.fillStyle = '#c4c8cc'; g.fillRect(0, 0, 32, 32); });
cell('court', 1888, 192, 160, 64, (g, w, h) => { g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f4f9a'; g.fillRect(0, 0, w, 22); txt(g, 'PARKS DEPT', w / 2, 12, 14, '#fff'); txt(g, 'COURT CLOSES 10 PM', w / 2, 42, 15, '#111', { maxW: w - 12 }); });

// ---- the roll-down shutters (graffiti all over them)
function shutterCell(g, w, h, r, tags) {
  for (let y = 0; y < h; y += 8) { const q = g.createLinearGradient(0, y, 0, y + 8); q.addColorStop(0, '#9a9c9a'); q.addColorStop(0.45, '#c8cac6'); q.addColorStop(0.55, '#8a8c88'); q.addColorStop(1, '#5a5c5a'); g.fillStyle = q; g.fillRect(0, y, w, 8); }
  for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(110,60,25,${0.08 + r() * 0.2})`; g.beginPath(); g.ellipse(r() * w, h * (0.6 + r() * 0.4), 6 + r() * 30, 3 + r() * 10, 0, 0, TAU); g.fill(); }
  tags(g, w, h);
  for (let y = 0; y < h; y += 8) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, y + 6, w, 2); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, y + 2, w, 1); }
  grime(g, w, h, r, 1.2);
  g.fillStyle = '#3a3a38'; g.fillRect(0, h - 14, w, 14); g.fillStyle = '#2a2a28'; g.fillRect(w / 2 - 14, h - 26, 28, 18); g.fillStyle = '#b8a060'; g.fillRect(w / 2 - 6, h - 24, 12, 14);
}
cell('shutter', 0, 256, 512, 384, (g, w, h, r) => shutterCell(g, w, h, r, () => {
  g.save(); g.translate(0, -30); tag(g, w, h, r, 'VEX', ['#ff5aa8', '#8a1a5a'], '#1ad8c8', { size: 170, rot: -0.1, fill: 0.7, stars: 4 }); g.restore();
  g.save(); g.strokeStyle = '#111'; g.lineWidth = 5; g.lineCap = 'round'; font(g, 38, { font: SANS, style: 'italic' }); g.fillStyle = '#111'; g.textAlign = 'left'; g.fillText('no loitering', 30, h - 60); g.restore();
  g.strokeStyle = '#f2f2f2'; g.lineWidth = 6; g.beginPath(); g.arc(w * 0.82, h * 0.72, 26, 0, TAU); g.moveTo(w * 0.82 - 26, h * 0.72); g.lineTo(w * 0.82 + 26, h * 0.72); g.stroke();
}));
cell('storeshutter', 512, 256, 512, 384, (g, w, h, r) => shutterCell(g, w, h, r, () => {
  g.fillStyle = '#c81e1e'; g.fillRect(0, 20, w, 60); txt(g, 'NITE OWL GROCERY', w / 2, 52, 40, '#f0e8d0', { font: HEAVY, maxW: w - 40 });
  g.save(); g.translate(0, 40); tag(g, w, h, r, 'GRIM', ['#ffe24a', '#ff6a1a'], '#2a50d8', { size: 150, rot: 0.05, fill: 0.75, crown: true }); g.restore();
}));
cell('g1', 1024, 256, 512, 256, (g, w, h, r) => tag(g, w, h, r, 'GRIM', ['#ffe24a', '#ff6a1a'], '#2a50d8', { crown: true, stars: 3 }));
cell('g2', 1536, 256, 512, 256, (g, w, h, r) => tag(g, w, h, r, 'HEX1', ['#f0f0f8', '#8a90a8'], '#c81e8a', { rot: 0.05 }));
cell('g3', 1024, 512, 512, 256, (g, w, h, r) => tag(g, w, h, r, 'ZER0', ['#9aff4a', '#1a8a3a'], '#111', { rot: -0.12, skew: -0.25, drips: 14 }));
cell('g4', 1536, 512, 512, 256, (g, w, h, r) => {
  g.fillStyle = '#e8e4dc'; font(g, 62, { font: HEAVY }); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('NOBODY', w / 2, h * 0.32); g.fillText('IS COMING', w / 2, h * 0.64);
  g.fillStyle = '#000'; for (let i = 0; i < 10; i++) g.fillRect(40 + i * 46, h * 0.2, 4, h * 0.6);   // stencil bridges
  g.strokeStyle = '#e8e4dc'; for (let i = 0; i < 10; i++) { const x = w * (0.1 + r() * 0.8); g.lineWidth = 2 + r() * 2; g.beginPath(); g.moveTo(x, h * 0.74); g.lineTo(x, h * (0.8 + r() * 0.18)); g.stroke(); }
  g.fillStyle = '#c81e1e'; g.beginPath(); g.arc(w * 0.9, h * 0.18, 18, 0, TAU); g.fill();
});
// the dead-end mural: a grinning skull over the wall's name, stars and drips
cell('mural', 0, 640, 768, 384, (g, w, h, r) => {
  const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#2a1048'); q.addColorStop(0.5, '#0c3a5a'); q.addColorStop(1, '#3a0c1e'); g.fillStyle = q;
  g.beginPath(); g.moveTo(20, 40); for (let i = 0; i <= 12; i++) g.lineTo(20 + i * (w - 40) / 12, 30 + r() * 26); g.lineTo(w - 10, h - 40); for (let i = 12; i >= 0; i--) g.lineTo(20 + i * (w - 40) / 12, h - 20 - r() * 30); g.closePath(); g.fill();
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`; g.beginPath(); g.arc(30 + r() * (w - 60), 40 + r() * (h - 90), 1 + r() * 2.5, 0, TAU); g.fill(); }
  // skull
  const cx = w * 0.78, cy = h * 0.42; g.fillStyle = '#efe8d8'; g.strokeStyle = '#111'; g.lineWidth = 8;
  g.beginPath(); g.ellipse(cx, cy, 92, 100, 0, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.roundRect ? g.roundRect(cx - 58, cy + 60, 116, 64, 14) : g.rect(cx - 58, cy + 60, 116, 64); g.fill(); g.stroke();
  g.fillStyle = '#111'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * 38, cy + 4, 28, 32, s * 0.2, 0, TAU); g.fill(); }
  g.fillStyle = '#ff3a26'; for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * 38, cy + 8, 8, 0, TAU); g.fill(); }
  g.fillStyle = '#111'; g.beginPath(); g.moveTo(cx, cy + 34); g.lineTo(cx - 12, cy + 60); g.lineTo(cx + 12, cy + 60); g.fill();
  for (let i = -2; i <= 2; i++) g.fillRect(cx + i * 22 - 2, cy + 76, 4, 44);
  g.save(); g.translate(-w * 0.16, 30); tag(g, w, h, r, 'BACKSTREETS', ['#fff36a', '#ff8a1a', '#ff2a5a'], '#1ad8ff', { size: 130, rot: -0.08, fill: 0.62, drips: 0 }); g.restore();
  g.strokeStyle = '#1ad8ff'; for (let i = 0; i < 16; i++) { const x = w * (0.06 + r() * 0.6), y = h * (0.7 + r() * 0.08); g.lineWidth = 2 + r() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 10 + r() * 50); g.stroke(); }
  txt(g, 'R.I.P. LITTLE MO  ·  STAY TRUE', w * 0.34, h * 0.88, 26, '#efe8d8', { maxW: w * 0.6 });
});
cell('busad', 768, 640, 256, 384, (g, w, h, r) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#d81e2a'); q.addColorStop(1, '#6a0a12'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(w * 0.5, h * 0.5, 30 + i * 26, -0.4, 0.4); g.lineTo(w * 0.5, h * 0.5); g.fill(); }
  g.fillStyle = '#2a1a10'; g.beginPath(); g.roundRect ? g.roundRect(w * 0.36, h * 0.3, w * 0.28, h * 0.5, 20) : g.rect(w * 0.36, h * 0.3, w * 0.28, h * 0.5); g.fill();
  g.fillStyle = '#f2f2ee'; g.fillRect(w * 0.36, h * 0.46, w * 0.28, h * 0.12); txt(g, 'FIZZ', w / 2, h * 0.52, 26, '#d81e2a', { font: HEAVY });
  g.fillStyle = 'rgba(255,255,255,.6)'; for (let i = 0; i < 20; i++) { g.beginPath(); g.arc(w * (0.38 + r() * 0.24), h * (0.32 + r() * 0.12), 2 + r() * 3, 0, TAU); g.fill(); }
  txt(g, 'COLD FIZZ', w / 2, h * 0.12, 46, '#fff', { font: HEAVY, maxW: w - 24, stroke: '#5a0a10', lw: 4 });
  txt(g, 'TASTE THE NIGHT', w / 2, h * 0.9, 22, '#fff2a0', { maxW: w - 24 });
});
// posters
cell('fight', 1024, 768, 160, 240, (g, w, h, r) => { paper(g, w, h, r, '#efe4c8'); g.fillStyle = '#111'; g.fillRect(8, 8, w - 16, 70); txt(g, 'BARE', w / 2, 28, 30, '#efe4c8', { font: HEAVY }); txt(g, 'KNUCKLE', w / 2, 60, 28, '#c81e1e', { font: HEAVY, maxW: w - 24 }); g.fillStyle = '#c81e1e'; g.beginPath(); g.arc(w / 2, 122, 30, 0, TAU); g.fill(); txt(g, '$', w / 2, 124, 40, '#efe4c8', { font: HEAVY }); txt(g, 'FRIDAY · PIER 9', w / 2, 172, 15, '#111', { maxW: w - 20 }); txt(g, 'NO RULES', w / 2, 196, 22, '#c81e1e', { font: HEAVY }); txt(g, 'WINNER TAKES ALL', w / 2, 218, 11, '#111'); age(g, w, h, r); });
cell('rent', 1184, 768, 160, 240, (g, w, h, r) => { paper(g, w, h, r, '#f2f2ea'); txt(g, 'ROOM', w / 2, 30, 30, '#111', { font: HEAVY }); txt(g, 'FOR RENT', w / 2, 62, 24, '#111', { font: HEAVY }); for (let i = 0; i < 4; i++) { g.fillStyle = '#555'; g.fillRect(16, 90 + i * 14, w - 32, 4); } txt(g, 'CASH ONLY', w / 2, 158, 16, '#c81e1e'); for (let i = 0; i < 7; i++) { g.save(); g.translate(14 + i * 20, h - 32); g.rotate(HP); txt(g, '555-0183', 0, 0, 8, '#111'); g.restore(); g.fillStyle = '#999'; g.fillRect(4 + i * 20, h - 56, 1, 50); } age(g, w, h, r); });
cell('cat', 1344, 768, 160, 240, (g, w, h, r) => { paper(g, w, h, r, '#f6f0a8'); txt(g, 'LOST CAT', w / 2, 30, 28, '#111', { font: HEAVY, maxW: w - 16 }); g.fillStyle = '#7a7670'; g.fillRect(20, 52, w - 40, 90); g.fillStyle = '#e8a050'; g.beginPath(); g.ellipse(w / 2, 104, 30, 26, 0, 0, TAU); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w / 2 + s * 26, 92); g.lineTo(w / 2 + s * 18, 66); g.lineTo(w / 2 + s * 8, 84); g.fill(); } txt(g, '"PEACHES"', w / 2, 160, 16, '#111'); txt(g, 'ORANGE · SHY · OLD', w / 2, 182, 11, '#111', { weight: '' }); txt(g, '555-0126', w / 2, 210, 18, '#c81e1e'); age(g, w, h, r, 0.8); });
cell('gig', 1504, 768, 160, 240, (g, w, h, r) => { paper(g, w, h, r, '#1a1a1a'); g.fillStyle = '#e8ff2a'; g.beginPath(); g.moveTo(w / 2, 30); g.lineTo(w - 20, 130); g.lineTo(20, 130); g.fill(); txt(g, 'RUST', w / 2, 152, 34, '#e8ff2a', { font: HEAVY }); txt(g, 'ANGELS', w / 2, 184, 28, '#e8ff2a', { font: HEAVY, maxW: w - 16 }); txt(g, 'THE BOILER ROOM · SAT', w / 2, 214, 10, '#ddd', { maxW: w - 12 }); age(g, w, h, r, 0.6); });
// fire, steam, glow, sky, a light beam
for (let f = 0; f < 4; f++) cell('f' + f, 1664 + f * 64, 768, 64, 128, (g, w, h, r) => {
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 18; i++) {
    const t = i / 18, x = w / 2 + (r() - 0.5) * w * 0.5 * (1 - t * 0.5) + Math.sin(f * 1.7 + t * 6) * 4, y = h * (0.92 - t * 0.75 * (0.7 + r() * 0.4)), rx = w * (0.32 - t * 0.22) * (0.8 + r() * 0.4), ry = rx * (1.6 + r());
    const q = g.createRadialGradient(x, y, 0, x, y, ry); const hot = 1 - t;
    q.addColorStop(0, `rgba(255,${180 + hot * 60 | 0},${60 + hot * 120 | 0},${0.35 * hot + 0.1})`); q.addColorStop(0.5, `rgba(255,${90 + hot * 60 | 0},20,${0.22 * hot + 0.05})`); q.addColorStop(1, 'rgba(255,60,10,0)');
    g.fillStyle = q; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill();
  }
  const c = g.createRadialGradient(w / 2, h * 0.88, 0, w / 2, h * 0.88, w * 0.4); c.addColorStop(0, 'rgba(255,250,220,.9)'); c.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = c; g.fillRect(0, 0, w, h);
});
cell('steam', 1664, 896, 128, 128, (g, w, h, r) => { for (let i = 0; i < 14; i++) { const x = w / 2 + (r() - 0.5) * w * 0.45, y = h / 2 + (r() - 0.5) * h * 0.45, s = w * (0.18 + r() * 0.2), q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(255,255,255,.22)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } });
cell('glow', 1792, 896, 128, 128, (g, w, h) => { const q = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.25, 'rgba(255,255,255,.4)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
cell('sky', 1920, 768, 64, 256, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.45, 'rgba(40,34,48,.5)'); q.addColorStop(0.8, 'rgba(120,80,60,.9)'); q.addColorStop(1, 'rgba(150,100,70,1)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
cell('beam', 1984, 768, 64, 256, (g, w, h) => { for (let y = 0; y < h; y++) { const t = y / h, a = 0.55 * (1 - t) ** 1.5 + 0.03; const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.5, `rgba(255,255,255,${a})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, y, w, 1); } });

let ATLAS_CANVAS = null;
function atlasCanvas() {
  if (ATLAS_CANVAS) return ATLAS_CANVAS;
  const c = document.createElement('canvas'); c.width = AW; c.height = AH; const g = c.getContext('2d');
  DRAW.forEach(([name, fn], i) => { const [x, y, w, h] = CELLS[name]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(g, w, h, rng(3000 + i * 77)); g.restore(); });
  return ATLAS_CANVAS = c;
}
function cellUV(name) { const [x, y, w, h] = CELLS[name]; return [(x + 2) / AW, 1 - (y + h - 2) / AH, (x + w - 2) / AW, 1 - (y + 2) / AH]; }
// chain link: its own small tiling picture (wire, and holes the alpha test cuts out)
let WIRE_CANVAS = null;
function wireCanvas() {
  if (WIRE_CANVAS) return WIRE_CANVAS;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.clearRect(0, 0, S, S); g.lineCap = 'round';
  for (const pass of [0, 1]) {
    g.strokeStyle = pass ? 'rgba(214,220,224,1)' : 'rgba(70,74,78,1)'; g.lineWidth = pass ? 2.2 : 3.4;
    for (let i = -8; i <= 16; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16 + S, S); g.stroke(); g.beginPath(); g.moveTo(i * 16, S); g.lineTo(i * 16 + S, 0); g.stroke(); }
  }
  return WIRE_CANVAS = c;
}

const FACES = { '+z': [[1, 0, 0], [0, 1, 0], [0, 0, 1]], '-z': [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], '+x': [[0, 0, -1], [0, 1, 0], [1, 0, 0]], '-x': [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], up: [[1, 0, 0], [0, 0, -1], [0, 1, 0]] };

// ------------------------------------------------------------------ state shared with frame() and the gate calls
// (kept here, not on the definition: the game copies the definition before calling it)
const ST = { gates: [], leaves: [], gm: [], live: null, t: 0, ready: false };
const ease = p => p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
function poseGates() {
  for (const M of ST.gm) {
    const pos = M.geo.attributes.position, a = pos.array, B = M.base, L = M.leafOf;
    for (let v = 0; v < L.length; v++) {
      const lf = ST.leaves[L[v]], e = ease(ST.gates[lf.gate].p), x = B[v * 3], y = B[v * 3 + 1], z = B[v * 3 + 2];
      if (lf.type === 'swing') { const ang = lf.ang * e, c = Math.cos(ang), s = Math.sin(ang), dx = x - lf.hx, dz = z - lf.hz; a[v * 3] = lf.hx + dx * c + dz * s; a[v * 3 + 1] = y; a[v * 3 + 2] = lf.hz - dx * s + dz * c; }
      else { a[v * 3] = x; a[v * 3 + 1] = lf.top - (lf.top - y) * (1 - e * 0.93); a[v * 3 + 2] = z + (lf.top - y) * e * 0.02 * Math.sign(lf.out); }
    }
    pos.needsUpdate = true;
  }
}
function setGate(i, open, instant) {
  const G = ST.gates[i]; if (!G) return false;
  G.target = open ? 1 : 0; if (instant) G.p = G.target;
  // a gate's solid box: dropped far below the ground when it opens, put back when it shuts
  G.box.min.y = open ? -101 : G.y0; G.box.max.y = open ? -100 : G.y1;
  if (instant) poseGates();
  return true;
}

// ------------------------------------------------------------------ what lies around
const TRASH = { trashbag: 4, bottle: 4, boxS: 2, boxM: 2, magazine: 2, soda: 3, pipe: 1 };
const WEAPONS = { pipe: 4, bottle: 5, crowbar: 1, sledge: 1, firewood: 3, hammer: 1, wrench: 1, brick: 4, plank: 3, lid: 2, bat: 1, chain: 1 };   // (kinds that don't exist yet are skipped)

export default {
  key: 'alley', name: 'The Backstreets',
  blurb: 'Five fights from a dead-end alley to a caged court: the Cut, Canal St, the lot under the El, and the Cage.',
  half: 24, ceil: 10,
  bg: 0x080a12, fog: [0x0c1020, 14, 74],
  hemi: [0x8a96b8, 0x3a3028, 1.3], sun: [0xffc890, 0.6],
  verb: { secs: 1.5, wet: 0.24, damp: 0.42 }, amb: 'city',
  playerStart: [-18.4, 21.6, 0],
  dummySpots: [[-16.6, 17.4], [-18.0, 15.0], [-16.0, 14.0], [-21.6, 15.2]],
  survivalSpots: [[-22.6, 18.2], [-15.2, 16.6], [-18.6, 8.0], [-18.4, -3.2], [-17.0, -8.6], [-15.6, -16.6], [-11.0, -12.0], [-6.0, -22.4], [1.0, -16.8], [7.6, -12.0], [3.8, 3.8], [11.6, -5.2], [21.6, 1.8], [8.0, 15.6], [18.4, 16.6], [13.0, 21.6]],
  shot: { pos: [-18.6, 1.75, -12.2], look: [-10.5, 2.15, -18.0] },
  // The brawl: five stages in order. region [x0, z0, x1, z1], spawns: where fighters come in, center: the middle.
  // gates[i] stands between stage i and stage i + 1.
  brawl: {
    stages: [
      { name: 'Dead End', region: [-23.8, 12.5, -14, 23.8], spawns: [[-14.9, 18.6], [-23.0, 20.6], [-15.4, 21.6], [-22.2, 13.0], [-14.8, 13.9]], center: [-18.9, 17.6] },
      { name: 'The Cut', region: [-21, -10.5, -16, 12.5], spawns: [[-16.7, 9.0], [-20.3, 3.0], [-16.7, -6.4], [-19.8, -8.8], [-17.2, -2.0]], center: [-18.5, 1.0] },
      { name: 'Canal St', region: [-23.8, -23.8, 9, -10.5], spawns: [[-6.0, -23.0], [-15.2, -22.6], [-23.0, -16.6], [8.2, -16.4], [2.4, -22.8], [-1.0, -11.4]], center: [-6.5, -16.4] },
      { name: 'Under the El', region: [1, -6.5, 23.8, 7], spawns: [[1.8, 3.0], [15.0, -5.8], [22.8, -2.6], [19.8, 6.1], [12.4, 6.0], [7.2, 6.2]], center: [12.0, 0.2] },
      { name: 'The Cage', region: [1, 7, 23.8, 23.8], spawns: [[2.4, 22.6], [22.6, 22.6], [22.6, 9.6], [2.4, 9.4], [1.8, 16.4]], center: [13.0, 16.4] },
    ],
    gates: [
      { between: [0, 1], kind: 'chain-link', line: [-21, 12.3, -16, 12.3] },
      { between: [1, 2], kind: 'chain-link', line: [-21, -10.1, -16, -10.1] },
      { between: [2, 3], kind: 'shutter', line: [3, -10.45, 7, -10.45] },
      { between: [3, 4], kind: 'chain-link', line: [11.5, 7.0, 14.5, 7.0] },
    ],
  },
  // Gate controls (the gates start OPEN so the map plays as an ordinary sandbox).
  //   openGate(i [, instant])  swing / roll gate i open; its box drops to y = -100 at once
  //   closeGate(i)             shut one again (instantly)
  //   closeGates()             shut them all (instantly): the start of a brawl, or a replay
  //   openGates()              open them all (instantly)
  // After any of these the game should rebuild its walking grid (buildNav()) so fighters path through.
  openGate(i, instant = false) { return setGate(i, true, instant); },
  closeGate(i) { return setGate(i, false, true); },
  closeGates() { ST.gates.forEach((g, i) => setGate(i, false, true)); return ST.gates.length; },
  openGates() { ST.gates.forEach((g, i) => setGate(i, true, true)); return ST.gates.length; },
  gateOpen(i) { return (ST.gates[i]?.target ?? 1) > 0.5; },
  // cheap animation, every frame: gates moving, fire, steam, a lamp on the blink, a buzzing sign
  frame(t, dt) {
    if (!ST.ready) return;
    dt = Math.min(dt ?? 0.016, 0.1); ST.t = t;
    let moving = false;
    for (const G of ST.gates) if (G.p !== G.target) { G.p = G.target > G.p ? Math.min(G.target, G.p + dt / 1.4) : Math.max(G.target, G.p - dt / 1.4); moving = true; }
    if (moving) poseGates();
    const L = ST.live; if (!L) return;
    const P = L.geo.attributes.position.array, C = L.geo.attributes.color.array, U = L.geo.attributes.uv.array;
    for (const q of L.quads) {
      const s = q.upd(q, t, dt); if (!s) continue;
      const cx = s.c?.[0] ?? q.c[0], cy = s.c?.[1] ?? q.c[1], cz = s.c?.[2] ?? q.c[2], sa = s.sa ?? 1, sb = s.sb ?? 1, k = s.k ?? 1;
      for (let j = 0; j < 4; j++) {
        const fu = j === 0 || j === 3 ? -1 : 1, fv = j < 2 ? -1 : 1, v = q.v + j;
        P[v * 3] = cx + q.a[0] * fu * sa + q.b[0] * fv * sb; P[v * 3 + 1] = cy + q.a[1] * fu * sa + q.b[1] * fv * sb; P[v * 3 + 2] = cz + q.a[2] * fu * sa + q.b[2] * fv * sb;
        C[v * 3] = q.col[0] * k; C[v * 3 + 1] = q.col[1] * k; C[v * 3 + 2] = q.col[2] * k;
        if (s.cell) { const [u0, v0, u1, v1] = cellUV(s.cell); U[v * 2] = fu < 0 ? u0 : u1; U[v * 2 + 1] = fv < 0 ? v0 : v1; }
      }
    }
    L.geo.attributes.position.needsUpdate = true; L.geo.attributes.color.needsUpdate = true; L.geo.attributes.uv.needsUpdate = true;
  },

  build(k) {
    const H = this.half, R = (a, b) => k.rand(a, b), FAR = 44;
    ST.gates = []; ST.leaves = []; ST.gm = []; ST.live = null; ST.ready = false;
    k.amb = [0x56648a, 0.16]; k.itemRef = 0.5;
    const FX = { glow: [], lit: [], add: [] }, WIRE = [], LIVE = [], GATE = { wire: [], solid: [] };
    { const box0 = k.det.box.bind(k.det); k.det.box = (s, t, w, h, d, o = {}) => box0(s, t, w, h, d, { b: 0, ...o }); }
    const fx = (type, cell, x, y, z, face, w, h, tint = 1, o = {}) => FX[type].push({ cell, x, y, z, face, w, h, tint, rot: o.rot ?? 0, sub: o.sub, flip: o.flip, yaw: o.yaw });
    for (const [x, z] of [...this.dummySpots, ...this.survivalSpots, this.playerStart]) k.reserve(x, z, 0.55);
    for (const s of this.brawl.stages) for (const [x, z] of s.spawns) k.reserve(x, z, 0.5);
    k.taken.push({ x0: -20.9, x1: -18.9, z0: 16.4, z1: 21.6, y0: 0, y1: 3, it: null });   // where the weapons table goes
    const inPlay = (x, z) => Math.abs(x) < H + 0.01 && Math.abs(z) < H + 0.01;
    // loose things: a kind that isn't in the prop library yet is skipped
    const put = (kind, x, y, z, rot) => { if ((k._miss ??= new Set()).has(kind)) return null; try { return k.place(kind, x, y, z, rot); } catch (e) { if (/no prop kind/.test(e.message)) { k._miss.add(kind); return null; } throw e; } };
    const exists = kd => { if (k._ok?.has(kd)) return true; if (k._miss?.has(kd)) return false; const dry = Object.create(k); dry.items = []; dry.taken = []; try { dry.place(kd, 0, -50, 0, 0); (k._ok ??= new Set()).add(kd); return true; } catch { (k._miss ??= new Set()).add(kd); return false; } };
    const spread = (x0, z0, x1, z1, kinds, n, o = {}) => { const ok = Object.fromEntries(Object.entries(kinds).filter(([kd]) => exists(kd))); return Object.keys(ok).length ? k.scatter(x0, z0, x1, z1, ok, n, o) : []; };

    // ------------------------------------------------ ground
    const split = (x0, z0, x1, z1, fn) => {
      const ix0 = Math.max(x0, -H), ix1 = Math.min(x1, H), iz0 = Math.max(z0, -H), iz1 = Math.min(z1, H);
      if (ix1 <= ix0 || iz1 <= iz0) { fn(x0, z0, x1, z1, false); return; }
      fn(ix0, iz0, ix1, iz1, true);
      if (x0 < ix0) fn(x0, z0, ix0, z1, false); if (x1 > ix1) fn(ix1, z0, x1, z1, false);
      if (z0 < iz0) fn(ix0, z0, ix1, iz0, false); if (z1 > iz1) fn(ix0, iz1, ix1, z1, false);
    };
    const ground = (x0, z0, x1, z1, mat, st = 0.5, o = {}) => split(x0, z0, x1, z1, (a, b, c, d, inside) => k.floor(a, b, c, d, mat, { step: inside ? st : 2.4, ...o }));
    const walk = (x0, z0, x1, z1) => split(x0, z0, x1, z1, (a, b, c, d, inside) => k.box(a, 0, b, c, 0.15, d, 'sidewalk', { faces: 'xXYzZ', step: inside ? 0.62 : 2.4, collide: inside, shadow: inside }));
    ground(-FAR, -20, FAR, -13, 'asphalt', 0.6);                  // Canal St
    ground(-9, -FAR, -3, -20, 'asphalt', 0.6);                    // 9th Ave, heading north
    walk(-FAR, -13, FAR, -10.5);                                   // south sidewalk
    walk(-FAR, -23.8, -9, -20); walk(-3, -23.8, FAR, -20);        // north sidewalks
    k.floor(-23.8, 12.5, -14, 23.5, 'concrete', { step: 0.5 });   // the dead end
    k.floor(-21, -10.5, -16, 12.5, 'concrete', { step: 0.5 });    // the cut
    k.floor(3, -10.5, 7, -6.5, 'concrete', { step: 0.5 });        // the passage
    k.floor(1, -6.5, 23.8, 23.8, 'asphalt', { step: 0.55, skip: [[3.5, 9.5, 22.5, 23.2]] });   // the lot, round the court
    k.floor(3.5, 9.5, 22.5, 23.2, 'concrete', { step: 0.5, tint: [0.34, 0.5, 0.62] });          // the court: painted
    k.floor(23.8, -6.5, 36, 36, 'gravel', { step: 3 }); k.floor(1, 23.8, 23.8, 36, 'gravel', { step: 3 });
    // painted lines
    const line = (x0, z0, x1, z1, col = WHITE, y = 0.008) => { const a = Math.min(x0, x1), b = Math.min(z0, z1), w = Math.abs(x1 - x0), d = Math.abs(z1 - z0); k.rect('concrete', [a, y, b], [w, 0, 0], [0, 0, d], [0, 1, 0], (x, yy, z) => [x, -z], { step: Math.max(w, d) > 8 ? 2.5 : 4, tint: col }); };
    const WHITE = [1.05, 1.05, 1.0], YEL = [1.25, 0.9, 0.26], CW = [1.25, 1.25, 1.18];
    for (const [a, b] of [[-36, -9.4], [-2.6, 36]]) for (const o of [-0.09, 0.09]) line(a, -16.5 + o - 0.05, b, -16.5 + o + 0.05, YEL);
    for (const o of [-0.09, 0.09]) line(-6 + o - 0.05, -36, -6 + o + 0.05, -20.6, YEL);
    for (let x = -8.6; x < -3.3; x += 0.9) line(x, -23.5, x + 0.45, -20.6);                  // crosswalk over 9th
    for (let z = -19.6; z < -13.4; z += 0.9) { line(-11.6, z, -9.6, z + 0.45); line(-2.4, z, -0.4, z + 0.45); }
    line(-9.0, -20.4, -6.1, -20.0);
    // the court: boundary, centre line and circle, keys, three-point arcs
    { const x0 = 4.0, x1 = 22.0, z0 = 10.0, z1 = 22.8, zc = 16.4, lw = 0.06, w = (a, b, c, d) => line(a, b, c, d, CW, 0.006);
      w(x0, z0, x1, z0 + lw); w(x0, z1 - lw, x1, z1); w(x0, z0, x0 + lw, z1); w(x1 - lw, z0, x1, z1); w(13 - lw / 2, z0, 13 + lw / 2, z1);
      const arc = (cx, cz, r, a0, a1, n) => { for (let i = 0; i < n; i++) { const p0 = a0 + (a1 - a0) * i / n, p1 = a0 + (a1 - a0) * (i + 1) / n, x0 = cx + Math.cos(p0) * r, z0 = cz + Math.sin(p0) * r, x1 = cx + Math.cos(p1) * r, z1 = cz + Math.sin(p1) * r, dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, e = 0.012;
        k.rect('concrete', [x0 - ux * e - uz * lw / 2, 0.006, z0 - uz * e + ux * lw / 2], [dx + ux * 2 * e, 0, dz + uz * 2 * e], [uz * lw, 0, -ux * lw], [0, 1, 0], (x, yy, z) => [x, -z], { step: 4, tint: CW }); } };
      arc(13, zc, 1.8, 0, TAU, 28);
      for (const [bx, sg] of [[x0, 1], [x1, -1]]) {
        const kx = bx + sg * 5.8; w(Math.min(bx, kx), zc - 2.45, Math.max(bx, kx), zc - 2.45 + lw); w(Math.min(bx, kx), zc + 2.45 - lw, Math.max(bx, kx), zc + 2.45); w(kx - lw / 2, zc - 2.45, kx + lw / 2, zc + 2.45);
        arc(kx, zc, 1.8, sg > 0 ? -HP : HP, sg > 0 ? HP : PI + HP, 14);
        const hx = bx + sg * 1.6; arc(hx, zc, 6.0, sg > 0 ? -1.25 : PI - 1.25 + 0, sg > 0 ? 1.25 : PI + 1.25, 30);
        for (const s of [-1, 1]) w(Math.min(bx, hx + sg * 1.9), zc + s * 5.7 - lw / 2, Math.max(bx, hx + sg * 1.9), zc + s * 5.7 + lw / 2);
      }
    }
    // stains, drains, cracks
    for (const [x, z, w, h] of [[-18.9, 12.9, 9.6, 0.8], [-18.5, 0, 1.0, 22], [-12, -13.3, 22, 0.7], [-12, -19.7, 22, 0.7], [12.4, -6.1, 22, 0.8], [12.4, 6.6, 22, 0.8]]) k.decal('grime', x, 0, z, 'floor', w, h, 0, 0.8);
    for (const [x, z, s, r] of [[-17.4, 19.6, 1.6, 0.3], [-21.0, 22.2, 1.2, 1.2], [-18.0, 4.4, 1.4, 0.2], [-19.2, -7.0, 1.2, 2.0], [-12.6, -14.4, 1.8, 0.4], [-0.4, -14.6, 1.6, 1.1], [9.6, 3.6, 2.0, 0.4], [5.2, -2.0, 1.4, 2.4], [18.6, 1.0, 1.6, 0.8]]) k.decal('oil', x, 0, z, 'floor', s, s * 0.7, r);
    for (const [x, z] of [[-18.6, 16.6], [-18.4, -5.2], [-6.0, -16.4], [12.0, -0.8], [13.0, 23.4]]) k.decal('drain', x, 0, z, 'floor', 0.7, 0.7);
    for (const [x, z, s] of [[-17.0, 20.4, 2.6], [-20.6, 15.6, 1.8], [-18.2, 9.0, 2.0], [-19.4, 1.4, 2.4], [-17.4, -6.0, 1.8], [-14.6, -17.8, 2.6], [-4.8, -15.2, 2.2], [3.2, -18.4, 2.6], [-19.0, -16.2, 2.0], [6.6, 1.0, 2.6], [15.4, -3.8, 2.2], [19.8, 3.4, 1.8], [8.6, 12.4, 1.8], [17.2, 20.8, 2.2]]) k.decal('water', x, 0, z, 'floor', s, s * 0.7, R(0, 3), 0.85);
    k.decal('crack', -18.0, 0, 18.2, 'floor', 3.0, 1.0, 1.4); k.decal('crack', -18.6, 0, -1.0, 'floor', 2.6, 0.9, 1.7); k.decal('crack', -14, 0, -16.6, 'floor', 3.2, 1.0, 0.2); k.decal('crack', 14, 0, 2.6, 'floor', 3.4, 1.0, 2.4); k.decal('crack', 10.6, 0, 19.0, 'floor', 2.6, 0.9, 0.6); k.decal('crack', 17.6, 0, 12.4, 'floor', 2.4, 0.9, 2.1);
    k.decal('oldblood', -19.6, 0, 19.0, 'floor', 1.1, 0.9, 0.4); k.decal('oldblood', 15.6, 0, 17.0, 'floor', 1.4, 1.0, 1.6); k.decal('oldblood', 10.4, 0, -1.6, 'floor', 0.9, 0.8, 2.6); k.decal('mud', 12.0, 0, 4.0, 'floor', 1.6, 1.6, 0.3);
    k.decal('scorch', 6.0, 0, -1.6, 'floor', 2.2, 2.2); k.decal('scorch', 13.6, 0, 2.8, 'floor', 2.0, 2.0, 1.0); k.decal('scorch', 9.6, 0, -4.2, 'floor', 2.0, 2.0, 2.0);

    // ------------------------------------------------ buildings: brick faces with windows, cornices
    const tower = (x0, z0, x1, z1, y0, y1, faces, o = {}) => {
      const mat = o.mat ?? 'brick', fh = 3.2;
      for (const f of faces) {
        const fy0 = o.from?.[f] ?? y0, dy = y1 - fy0; if (dy <= 0.05) continue;
        const along = f === 'n' || f === 's', L = along ? x1 - x0 : z1 - z0, c = { n: z0, s: z1, w: x0, e: x1 }[f], face = { n: '-z', s: '+z', w: '-x', e: '+x' }[f];
        const sgn = f === 'n' || f === 'w' ? -1 : 1, near = along ? inPlay((x0 + x1) / 2, c) || inPlay(x0 + 1, c) || inPlay(x1 - 1, c) : inPlay(c, (z0 + z1) / 2) || inPlay(c, z0 + 1) || inPlay(c, z1 - 1);
        const st = near ? 1.4 : 3.4;
        if (along) k.rect(mat, [x0, fy0, c], [L, 0, 0], [0, dy, 0], [0, 0, sgn], f === 's' ? (x, y) => [x, y] : (x, y) => [-x, y], { step: st, tint: o.tint });
        else k.rect(mat, [c, fy0, z0], [0, 0, L], [0, dy, 0], [sgn, 0, 0], f === 'e' ? (x, y, z) => [-z, y] : (x, y, z) => [z, y], { step: st, tint: o.tint });
        const P = (t, y, out = 0) => along ? [x0 + t, y, c + sgn * out] : [c + sgn * out, y, z0 + t];
        if (!o.noCornice) {
          const corn = (out, y0c, y1c, ext) => { const [ax, , az] = P(-ext, 0, 0), [bx, , bz] = P(L + ext, 0, out); k.box(Math.min(ax, bx), y0c, Math.min(az, bz), Math.max(ax, bx), y1c, Math.max(az, bz), 'concrete', { collide: false, shadow: false, step: near ? 2 : 4, tint: o.trimK ?? 0.55, faces: 'yY' + (along ? (sgn > 0 ? 'Z' : 'z') + 'xX' : (sgn > 0 ? 'X' : 'x') + 'zZ') }); };
          corn(0.32, y1 - 0.5, y1, 0.15); corn(0.14, y1 - 0.7, y1 - 0.56, 0.05);
        }
        if (o.blank?.includes(f)) continue;
        const sp = o.sp ?? 2.3, ww = o.ww ?? 1.05, wh = o.wh ?? 1.6, n = Math.max(1, Math.floor((L - 1.2) / sp)), t0 = (L - (n - 1) * sp) / 2, gb = Math.max(fy0, o.ground ?? 3.4);
        for (let yb = gb + 0.9, fl = 0; yb + wh <= y1 - 0.55; yb += fh, fl++) for (let i = 0; i < n; i++) {
          const tt = t0 + i * sp; if (o.holes?.[f]?.some(([a, b]) => tt > a && tt < b)) continue;
          if (k.r() < (o.skip ?? 0.05)) continue;
          const lit = k.r() < (o.lit ?? 0.25), [wx, wy, wz] = P(tt, yb + wh / 2, 0.02), v = lit ? Math.floor(k.r() * 8) : 8 + Math.floor(k.r() * 8);
          fx('glow', 'w' + v, wx, wy, wz, face, ww, wh, lit ? R(0.7, 1.1) : (v >= 12 && v <= 14 ? 0.2 : R(0.45, 0.75)));
          if (near) {
            const [sx, , sz] = P(tt, 0, 0.07); k.det.box('concrete', 0x8a8478, along ? ww + 0.18 : 0.14, 0.07, along ? 0.14 : ww + 0.18, { x: sx, y: yb - 0.04, z: sz });
            if (k.r() < (o.ac ?? 0.06)) { const [ax, , az] = P(tt, 0, 0.22); k.det.box({ all: 'paint', pz: 'grille', nz: 'grille', px: 'grille', nx: 'grille' }, 0xc8c4b8, along ? 0.62 : 0.44, 0.4, along ? 0.44 : 0.62, { x: ax, y: yb + 0.2, z: az }); if (lit) k.decal('rustdrip', ...P(tt, yb - 0.5, 0.005), face, 0.4, 0.8); }
          }
        }
      }
      if (o.solid) { k.solid(x0, 0, z0, x1, Math.min(y1, 7), z1); if (y1 > 7) k.shade(x0, 7, z0, x1, y1, z1); }
      else if (o.shade !== false) k.shade(x0, y0, z0, x1, y1, z1);
    };
    // a wall frame: P(along, y, out) -> world for a wall facing f ('+x', '-x', '+z', '-z') at c
    const onWall = (f, c) => { const s = f[0] === '+' ? 1 : -1, ox = f[1] === 'x'; return { ox, s, P: (a, y, o = 0) => ox ? [c + s * o, y, a] : [a, y, c + s * o], dims: (wa, h, wo) => ox ? [wo, h, wa] : [wa, h, wo] }; };
    const wbox = (Wl, skin, tint, wa, h, wo, a, y, o, opt = {}) => { const [x, yy, z] = Wl.P(a, y, o); const [dx, dy, dz] = Wl.dims(wa, h, wo); k.det.box(skin, tint, dx, dy, dz, { x, y: yy, z, ...opt }); };

    // west: the long block the cut runs along (split where the rail bridge goes through)
    tower(-34, -10.5, -21, -4.6, 0, 13, 'nes', { solid: true, blank: 's', lit: 0.25, ground: 3.4 });
    tower(-34, 0.6, -21, 12.5, 0, 12, 'nes', { solid: true, blank: 'n', lit: 0.2, ac: 0.15 });
    tower(-34, 12.5, -23.8, 34, 0, 11, 'e', { solid: true, lit: 0.2, ac: 0.12 });
    k.box(-21.5, 0, -4.6, -21, 3.6, 0.6, 'brick', { step: 0.5 });   // a wall across the gap under the bridge
    k.det.box('concrete', 0x8a8478, 0.6, 0.12, 5.3, { x: -21.25, y: 3.66, z: -2.0 });
    // south: the wall at the dead end, a building behind it
    k.box(-23.8, 0, 23.5, -14, 4.6, 23.9, 'brick', { step: 0.5, faces: 'zY' });
    k.det.box('concrete', 0x8a8478, 9.9, 0.14, 0.6, { x: -18.9, y: 4.67, z: 23.7 });
    tower(-23.8, 26, -14, 34, 0, 10, 'n', { lit: 0.3, ground: 4.6 });
    // the middle block: a low warehouse (the bridge passes over it), a tenement behind
    tower(-16, -10.5, 1, 6, 0, 5.2, 'wne', { solid: true, ground: 1.9, wh: 1.0, ww: 1.4, sp: 2.6, lit: 0.08, skip: 0.15, trimK: 0.45 });
    tower(-16, 6, 1, 12.5, 0, 13, 'wnes', { solid: true, from: { n: 5.2 }, blank: 'n', lit: 0.25 });
    tower(-14, 12.5, 1, 34, 0, 13, 'we', { solid: true, lit: 0.25, ac: 0.12 });
    // the strip of shops between Canal St and the lot (the passage under it), more across the street
    tower(1, -10.5, 40, -6.5, 3.2, 7.6, 'ns', { lit: 0.3, ground: 3.2, trimK: 0.5 });
    k.box(1, 0, -10.5, 3, 3.2, -6.5, 'brick', { faces: 'zZX', step: 0.5 }); k.box(7, 0, -10.5, 40, 3.2, -6.5, 'brick', { faces: 'zZx', step: 0.6 });
    k.box(3, 3.2, -10.5, 7, 3.4, -6.5, 'concrete', { faces: 'y', collide: false, shadow: true, step: 0.6, tint: 0.7 });
    tower(-40, -34, -9, -23.8, 0, 12, 'se', { solid: true, lit: 0.3, ground: 3.8 });
    tower(-3, -34, 40, -23.8, 0, 15, 'sw', { solid: true, lit: 0.3, ground: 3.8, trimK: 0.6 });
    // beyond the fences: east and south
    tower(28, 0.6, 46, 40, 0, 11, 'wn', { lit: 0.25 }); tower(28, -30, 46, -10.5, 0, 14, 'w', { lit: 0.2 });
    tower(1, 30, 28, 46, 0, 10, 'n', { lit: 0.25 }); tower(-14, 34, 1, 46, 0, 9, 'n', { lit: 0.2 });
    // ground floors on the street: the corner store's shutter and sign, the bar, the shops in the strip
    const fr = (f, c) => onWall(f, c);
    { const Wn = fr('+z', -23.8);
      fx('lit', 'storeshutter', -16.6, 1.45, -23.77, '+z', 5.2, 2.9, 1.0);
      wbox(Wn, 'paint', 0x4a4a48, 5.5, 0.34, 0.24, -16.6, 3.07, 0.12);
      wbox(Wn, 'paint', 0x1a1a1a, 5.4, 1.1, 0.22, -16.6, 3.9, 0.11); fx('glow', 'store', -16.6, 3.9, -23.57, '+z', 5.2, 1.3, 1.1);
      k.lamp(-16.6, 3.6, -22.6, 0xffe8c8, 2.2, 6);
      fx('glow', 'shopdark' in CELLS ? 'shopdark' : 'w9', -11.0, 1.5, -23.77, '+z', 2.4, 2.2, 0.6); fx('add', 'beer', -11.0, 2.05, -23.74, '+z', 1.4, 0.48, 1.0); k.lamp(-11.0, 2.0, -22.8, 0x60c8ff, 0.8, 4);
      wbox(Wn, 'paint', 0x3a2a22, 0.95, 2.15, 0.06, -12.9, 1.08, 0.03);
      wbox(Wn, 'steel', 0x3a3c40, 1.32, 1.94, 0.1, 6.6, 1.7, 0.05); fx('glow', 'busad', 6.6, 1.7, -23.69, '+z', 1.2, 1.8, 0.95); k.lamp(6.6, 1.7, -23.0, 0xff6a5a, 0.5, 3);
      fx('glow', 'w2', 0.0, 1.55, -23.77, '+z', 3.0, 2.1, 0.75); fx('add', 'lastcall', 0.0, 3.25, -23.7, '+z', 3.6, 0.9, 1.25); fx('add', 'open', 2.0, 1.9, -23.74, '+z', 0.7, 0.35, 1.0);
      wbox(Wn, 'wood2', 0x5a3a24, 0.95, 2.2, 0.06, -2.2, 1.1, 0.03); k.lamp(0, 2.8, -22.4, 0xff4aa8, 1.8, 6); k.lamp(-2.2, 2.6, -22.8, 0xffa860, 0.9, 4);
      fx('lit', 'fight', -7.8 - 1.6, 1.5, -23.76, '+z', 0.5, 0.75, 1.0); fx('lit', 'gig', -14.0 + 7, 1.45, -23.76, '+z', 0.5, 0.75, 1.0);
      fx('lit', 'g2', 10.6, 1.4, -23.76, '+z', 2.6, 1.3, 1.0); }
    { const Ws = fr('-z', -10.5);   // the strip's street face
      fx('glow', 'w11', 13.0, 1.5, -10.53, '-z', 3.2, 2.1, 0.55); wbox(Ws, 'paint', 0x1a1a1a, 3.4, 0.7, 0.2, 13.0, 2.95, 0.1);
      fx('lit', 'shutter', 18.6, 1.4, -10.53, '-z', 3.4, 2.6, 0.9); fx('lit', 'rent', 1.9, 1.5, -10.53, '-z', 0.5, 0.75, 1.0); fx('lit', 'cat', 8.0, 1.4, -10.53, '-z', 0.5, 0.75, 1.0); fx('lit', 'fight', 8.7, 1.5, -10.53, '-z', 0.5, 0.75, 1.0);
      fx('lit', 'g4', -9.0, 2.0, -10.53, '-z', 3.2, 1.6, 1.0); fx('lit', 'gig', -4.6, 1.45, -10.53, '-z', 0.5, 0.75, 1.0); fx('lit', 'fight', -13.6, 1.5, -10.53, '-z', 0.5, 0.75, 1.0);
      // the passage mouth: steel frame and the shutter's housing
      for (const x of [2.92, 7.08]) k.det.box('steel', 0x3a3c40, 0.16, 3.3, 0.18, { x, y: 1.65, z: -10.55 });
      k.det.box('paint', 0x4a4c4a, 4.4, 0.42, 0.42, { x: 5.0, y: 3.42, z: -10.62 });
      fx('lit', 'keepout', 5.0, 4.0, -10.53, '-z', 0.9, 0.45, 1.0); }
    // the buzzing ROOMS sign on the corner of the west block, over the mouth of the cut
    k.det.box('paint', 0x1a1a1a, 0.2, 1.0, 2.4, { x: -21.6, y: 5.2, z: -11.75 }); k.det.box('iron', 0x2a2a2a, 0.06, 0.06, 2.6, { x: -21.6, y: 5.75, z: -11.75 });
    // street signs on a pole at the corner
    { const x = -9.6, z = -20.4; k.det.cyl('galv', 0xc0c4c8, 0.04, 3.6, { x, y: 0.15, z, seg: 8 }); k.det.box('paint', 0x1a6a3a, 1.2, 0.26, 0.03, { x: x + 0.5, y: 3.4, z }); fx('lit', 'canal', x + 0.5, 3.4, z + 0.02, '+z', 1.16, 0.22, 1.2); fx('lit', 'canal', x + 0.5, 3.4, z - 0.02, '-z', 1.16, 0.22, 1.2); k.det.box('paint', 0x1a6a3a, 0.03, 0.26, 1.2, { x, y: 3.7, z: z - 0.5 }); fx('lit', 'ninth', x + 0.02, 3.7, z - 0.5, '+x', 1.16, 0.22, 1.2); fx('lit', 'ninth', x - 0.02, 3.7, z - 0.5, '-x', 1.16, 0.22, 1.2); k.solid(x - 0.06, 0, z - 0.06, x + 0.06, 3.6, z + 0.06); }

    // ------------------------------------------------ the elevated rail: a steel bridge on columns, right across
    k.box(-45, 6.0, -4, 45, 6.9, 0, 'metal', { collide: false, shadow: true, step: 1.5, tint: [0.42, 0.48, 0.46] });
    for (let x = -30; x <= 36; x += 2) k.det.box('iron', 0x3a3e3c, 0.18, 0.34, 4.0, { x, y: 5.83, z: -2 });
    for (let x = -30; x <= 36; x += 1.5) for (const z of [-4.04, 0.04]) k.det.box('iron', 0x4a524e, 0.09, 0.9, 0.06, { x, y: 6.45, z });
    for (const z of [-3.9, -0.1]) { k.det.box('iron', 0x2a2e2c, 90, 0.05, 0.05, { x: 0, y: 7.75, z }); for (let x = -40; x <= 40; x += 2.5) k.det.box('iron', 0x2a2e2c, 0.05, 0.85, 0.05, { x, y: 7.32, z }); }
    for (const x of [5.5, 13, 20.5]) {
      for (const z of [-3.6, -0.4]) { k.box(x - 0.2, 0, z - 0.2, x + 0.2, 6.0, z + 0.2, 'metal', { step: 0.7, tint: [0.4, 0.46, 0.44] }); k.det.box('concrete', 0x9a948a, 0.7, 0.3, 0.7, { x, y: 0.15, z }); k.solid(x - 0.35, 0, z - 0.35, x + 0.35, 0.3, z + 0.35); k.decal('rustdrip', x, 3.4, z + 0.21, '+z', 0.4, 1.6); }
      k.box(x - 0.2, 5.5, -4, x + 0.2, 6.0, 0, 'metal', { collide: false, shadow: true, tint: [0.4, 0.46, 0.44] });
      for (const s of [-1, 1]) k.det.tube('iron', 0x3a3e3c, [[x, 0.5, -2 + s * 1.6], [x, 5.4, -2 - s * 1.6]], 0.05, { seg: 5, n: 2 });
    }
    for (const x of [-10.5, -3]) for (const z of [-3.6, -0.4]) k.box(x - 0.2, 5.2, z - 0.2, x + 0.2, 6.0, z + 0.2, 'metal', { collide: false, tint: [0.4, 0.46, 0.44] });
    // a sodium lamp hung under the bridge in the lot, a dim one over the cut
    const hang = (x, z, col, p, R2) => { k.det.cyl('iron', 0x2a2a2a, 0.01, 0.4, { x, y: 5.45, z, seg: 4 }); k.det.lathe('paint', 0x3a3a38, [[0, 0], [0.22, 0], [0.12, 0.14], [0, 0.16]], { seg: 10, x, y: 5.28, z }); k.det.sphere('plain', 0xffe0b0, 0.07, { x, y: 5.26, z, ws: 8, hs: 6, glow: 3 }); k.lamp(x, 5.0, z, col, p, R2); k.halo(x, 5.2, z, col, 0.4); };
    hang(12.0, -2.0, 0xffb060, 3.0, 10); hang(-18.5, -2.0, 0xffc080, 1.4, 7);

    // ------------------------------------------------ alley kit: fire escapes, doors, lamps, AC units, pipes
    const fireEscape = (f, c, a, floors, y0 = 3.9) => {
      const Wl = onWall(f, c), B = (skin, tint, wa, h, wo, al, y, o) => wbox(Wl, skin, tint, wa, h, wo, al, y, o);
      for (let i = 0; i < floors; i++) {
        const y = y0 + i * 3.2;
        B('tread', 0x4a4a48, 2.8, 0.04, 1.2, a, y, 0.62);
        B('iron', 0x2a2a2a, 2.84, 0.05, 0.04, a, y + 0.95, 1.22); for (let j = 0; j <= 5; j++) B('iron', 0x2a2a2a, 0.025, 0.95, 0.025, a - 1.4 + j * 0.56, y + 0.47, 1.22);
        for (const s of [-1, 1]) { B('iron', 0x2a2a2a, 0.04, 0.05, 1.2, a + s * 1.4, y + 0.9, 0.62); k.det.tube('iron', 0x2a2a2a, [Wl.P(a + s * 1.3, y - 0.7, 0.03), Wl.P(a + s * 1.3, y - 0.02, 1.15)], 0.025, { seg: 4, n: 2 }); }
        if (i + 1 < floors) { for (const s of [-0.3, 0.3]) k.det.tube('iron', 0x2a2a2a, [Wl.P(a - 1.15, y, 0.62 + s), Wl.P(a + 1.15, y + 3.2, 0.62 + s)], 0.03, { seg: 4, n: 2 }); for (let j = 1; j < 11; j++) B('tread', 0x4a4a48, 0.22, 0.03, 0.6, a - 1.15 + j * 2.3 / 11, y + j * 3.2 / 11, 0.62); }
        const p0 = Wl.P(a - 1.4, y - 0.02, 0), p1 = Wl.P(a + 1.4, y + 0.02, 1.22); k.shade(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
      }
      for (const s of [-0.2, 0.2]) k.det.tube('iron', 0x2a2a2a, [Wl.P(a + 1.0 + s, y0 - 1.9, 1.1), Wl.P(a + 1.0 + s, y0 + 0.1, 1.1)], 0.02, { seg: 4, n: 2 });
      for (let j = 0; j < 7; j++) B('iron', 0x2a2a2a, 0.4, 0.025, 0.025, a + 1.0, y0 - 1.8 + j * 0.3, 1.1);
    };
    const wallLamp = (f, c, a, y, col = 0xffc070, p = 2.4, R2 = 8, o = {}) => {
      const Wl = onWall(f, c); wbox(Wl, 'paint', 0x2a2a2a, 0.16, 0.22, 0.12, a, y, 0.06);
      const [bx, by, bz] = Wl.P(a, y - 0.07, 0.16); k.det.sphere('plain', o.off ? 0x8a8478 : 0xfff0c8, 0.05, { x: bx, y: by, z: bz, ws: 8, hs: 6, glow: o.off || o.live ? 0 : 3 });
      const [lx, ly, lz] = Wl.P(a, y - 0.15, 0.45); if (p > 0) k.lamp(lx, ly, lz, col, p, R2);
      if (!o.live && !o.off) { const [hx, hy, hz] = Wl.P(a, y - 0.08, 0.2); k.halo(hx, hy, hz, col, 0.3); }
      return Wl.P(a, y - 0.07, 0.17);
    };
    const backDoor = (f, c, a, col = 0x5a5e62, o = {}) => { const Wl = onWall(f, c); wbox(Wl, 'paint', col, 0.95, 2.1, 0.05, a, 1.05, 0.03); wbox(Wl, 'steel', 0xb8bcc0, 0.16, 0.04, 0.06, a + 0.3, 1.0, 0.08); for (const s of [-0.52, 0.52]) wbox(Wl, 'steel', 0x3a3a3a, 0.06, 2.2, 0.08, a + s, 1.1, 0.04); wbox(Wl, 'steel', 0x3a3a3a, 1.1, 0.08, 0.08, a, 2.16, 0.04); if (o.step) wbox(Wl, 'concrete', 0x9a948a, 1.3, 0.12, 0.5, a, 0.06, 0.25); };
    const acUnit = (f, c, a, y = 0) => { const Wl = onWall(f, c), [x, , z] = Wl.P(a, 0, 0.28); const [dx, , dz] = Wl.dims(0.9, 0, 0.52); k.det.box({ all: 'paint', pz: 'grille', nz: 'grille', px: 'grille', nx: 'grille' }, 0xa8a49a, dx, 0.8, dz, { x, y: y + 0.4, z }); if (y < 0.1) k.solid(x - dx / 2, 0, z - dz / 2, x + dx / 2, 0.8, z + dz / 2); };
    const pallet = (x, y, z, rot = 0) => {
      const c = Math.cos(rot), s = Math.sin(rot), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
      for (let i = 0; i < 7; i++) { const [px, pz] = at(0, -0.45 + i * 0.15); k.det.box('oldwood', 0xd8ccb8, 1.2, 0.02, 0.1, { x: px, y: y + 0.134, z: pz, ry: rot }); }
      for (const lz of [-0.45, 0, 0.45]) { const [px, pz] = at(0, lz); k.det.box('oldwood', 0xb8ac98, 1.2, 0.11, 0.1, { x: px, y: y + 0.068, z: pz, ry: rot }); }
      const hx = 0.6 * Math.abs(c) + 0.5 * Math.abs(s), hz = 0.6 * Math.abs(s) + 0.5 * Math.abs(c); k.solid(x - hx, y, z - hz, x + hx, y + 0.144, z + hz);
      return { levels: [{ y: y + 0.144, x0: x - hx + 0.06, x1: x + hx - 0.06, z0: z - hz + 0.06, z1: z + hz - 0.06, clear: 1.1, rot }] };
    };
    const palletStack = (x, z, n, rot) => { for (let i = 0; i < n; i++) pallet(x + (k.r() - 0.5) * 0.06, i * 0.144, z + (k.r() - 0.5) * 0.06, rot + (k.r() - 0.5) * 0.08); return { levels: [{ y: n * 0.144, x0: x - 0.5, x1: x + 0.5, z0: z - 0.4, z1: z + 0.4, clear: 1.2, rot }] }; };
    const recolor = (fn, test, col) => { const B = k.bucket('props'), n0 = B.n, r = fn(); const C2 = hexLin(col); for (let i = n0; i < B.n; i++) { const c = [B.C[i * 3], B.C[i * 3 + 1], B.C[i * 3 + 2]], s = test(c); if (s) for (let e = 0; e < 3; e++) B.C[i * 3 + e] = C2[e] * s; } return r; };
    const SEDAN = c => { const r = c[0]; if (r < 0.02 || r > 0.16) return 0; const g = c[1] / r, b = c[2] / r; return g > 0.08 && g < 0.18 && b > 0.06 && b < 0.15 ? r / 0.1441 : 0; };
    const VAN = c => { const r = c[0]; if (r < 0.2) return 0; const g = c[1] / r, b = c[2] / r; return Math.abs(g - 0.98) < 0.012 && Math.abs(b - 0.923) < 0.015 ? r / 0.807 : 0; };
    const car = (x, z, rot, col) => recolor(() => k.place('sedan', x, 0, z, rot), SEDAN, col);
    const van = (x, z, rot, col) => recolor(() => k.place('van', x, 0, z, rot), VAN, col);
    const lampPost = (x, z, rot, o = {}) => {
      const y0 = o.y ?? 0.15, c = Math.cos(rot), s = Math.sin(rot), at = d => [x + c * d, z - s * d], col = o.pole ?? 0x2a3430;
      k.det.lathe('paint', col, [[0, 0], [0.15, 0], [0.15, 0.08], [0.1, 0.14], [0.085, 0.6], [0.065, 0.66], [0.055, 4.72], [0, 4.72]], { seg: 8, x, y: y0, z });
      const [ax, az] = at(0.7); k.det.box('paint', col, 1.45, 0.07, 0.07, { x: ax, y: y0 + 4.62, z: az, ry: rot });
      const [hx, hz] = at(1.45); k.det.box('paint', 0x3a4440, 0.62, 0.13, 0.3, { x: hx, y: y0 + 4.6, z: hz, ry: rot });
      k.det.box('plain', o.off ? 0x8a8a80 : 0xfff0d0, 0.48, 0.02, 0.22, { x: hx, y: y0 + 4.53, z: hz, ry: rot, glow: o.off ? 0 : 3 });
      k.solid(x - 0.12, 0, z - 0.12, x + 0.12, y0 + 4.7, z + 0.12);
      if (o.off) return;
      k.lamp(hx, y0 + 4.3, hz, o.col ?? 0xffb468, o.p ?? 20, o.R ?? 15); k.halo(hx, y0 + 4.45, hz, o.col ?? 0xffc080, o.halo ?? 0.7);
    };
    const wet = (x, z, col, w, h, k2 = 0.22, y = 0.012) => fx('add', 'glow', x, y, z, 'up', w, h, hexLin(col).map(v => v * k2));
    // a burning oil drum: the drum, coals, its light; the flames are live (see frame)
    const fires = [];
    const barrel = (x, z) => {
      k.det.lathe('rust', 0x9a6a4a, [[0, 0.02], [0.29, 0.02], [0.3, 0.04], [0.3, 0.86], [0.285, 0.89], [0.265, 0.89], [0.265, 0.62], [0, 0.62]], { seg: 14, x, y: 0, z });
      for (const y of [0.3, 0.6]) k.det.torus('rust', 0x7a5038, 0.302, 0.012, { rx: HP, x, y, z, ts: 14, rs: 3 });
      k.det.cyl('plain', 0xff6a1a, 0.25, 0.02, { x, y: 0.62, z, seg: 10, glow: 2.4 });
      k.solid(x - 0.3, 0, z - 0.3, x + 0.3, 0.9, z + 0.3);
      k.lamp(x, 1.3, z, 0xff8a30, 2.6, 7.5); k.decal('scorch', x, 0, z, 'floor', 1.4, 1.4, k.r() * 3);
      fires.push([x, z]);
    };
    const vents = [];
    const steamVent = (x, z, o = {}) => { if (!o.noGrate) k.decal('drain', x, 0, z, 'floor', 0.8, 0.8); vents.push([x, o.y ?? 0.02, z, o.rate ?? 1]); };
    // static chain-link: the mesh (tiling picture), galvanized posts and rails, a solid box
    const fence = (x0, z0, x1, z1, h = 2.4, o = {}) => {
      const ax = Math.abs(z1 - z0) < 1e-6, L = ax ? Math.abs(x1 - x0) : Math.abs(z1 - z0), y0 = o.y0 ?? 0.04;
      WIRE.push({ x0, z0, x1, z1, y0, y1: h });
      const n = Math.max(1, Math.round(L / 2.5));
      for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; k.det.cyl('galv', 0xb8bcc0, 0.03, h + 0.05, { x, y: 0, z, seg: 6 }); }
      for (const y of [h, o.mid ?? -1]) if (y > 0) k.det.tube('galv', 0xb8bcc0, [[x0, y, z0], [x1, y, z1]], 0.02, { seg: 5, n: 2 });
      if (o.barbs) for (const dy of [0.12, 0.24, 0.36]) k.det.tube('steel', 0x8a8e92, [[x0, h + dy, z0], [x1, h + dy, z1]], 0.0035, { seg: 3, n: 2 });
      if (o.collide !== false) { const t = 0.06; k.solid(Math.min(x0, x1) - (ax ? 0 : t), 0, Math.min(z0, z1) - (ax ? t : 0), Math.max(x0, x1) + (ax ? 0 : t), h, Math.max(z0, z1) + (ax ? t : 0), { shadow: false }); }
    };
    // a gate: chain-link double leaves (swing toward side 'dir' = +1 / -1 along the normal), or a roll-down shutter
    const makeGate = (spec, i) => {
      const [x0, z0, x1, z1] = spec.line, ax = Math.abs(z1 - z0) < 1e-6, L = ax ? x1 - x0 : z1 - z0;
      const G = { i, box: null, y0: 0, y1: 0, p: 0, target: 0, kind: spec.kind }; ST.gates.push(G);
      if (spec.kind === 'shutter') {
        const top = spec.h ?? 3.2, lf = ST.leaves.push({ gate: i, type: 'roll', top, out: spec.out ?? -1 }) - 1;
        GATE.solid.push({ leaf: lf, cell: 'shutter', quad: [[x1, 0.02, z1], [x0, 0.02, z0], [x0, top, z0], [x1, top, z1]], n: ax ? [0, 0, spec.out ?? -1] : [spec.out ?? -1, 0, 0], tint: 1.7 });
        GATE.solid.push({ leaf: lf, cell: 'grey', quad: [[x0, 0.02, z0 + 0.03], [x1, 0.02, z1 + 0.03], [x1, top, z1 + 0.03], [x0, top, z0 + 0.03]], n: [0, 0, 1], tint: 0.5 });
        G.y0 = 0; G.y1 = top; G.box = k.solid(Math.min(x0, x1), 0, z0 - 0.12, Math.max(x0, x1), top, z0 + 0.14, { shadow: false });
        return;
      }
      const h = spec.h ?? 2.3, yb = spec.yb ?? 0.06, dir = spec.dir ?? -1, half = L / 2 - 0.12, inset = 0.1;
      const u = ax ? [Math.sign(L), 0] : [0, Math.sign(L)], nrm = ax ? [0, dir] : [dir, 0];
      for (const side of [0, 1]) {
        const hx = side ? x1 - u[0] * inset : x0 + u[0] * inset, hz = side ? z1 - u[1] * inset : z0 + u[1] * inset, d = side ? [-u[0], -u[1]] : u;
        // which way to turn so the leaf ends up along the normal: +90 deg turns (dx, dz) into (dz, -dx)
        const ang = (d[1] * nrm[0] - d[0] * nrm[1]) > 0 ? HP - 0.04 : -(HP - 0.04);
        const lf = ST.leaves.push({ gate: i, type: 'swing', hx, hz, ang }) - 1;
        const at = (s, y) => [hx + d[0] * s, y, hz + d[1] * s];
        GATE.wire.push({ leaf: lf, quad: [at(0.03, yb + 0.03), at(half - 0.03, yb + 0.03), at(half - 0.03, yb + h - 0.03), at(0.03, yb + h - 0.03)] });
        const bar = (s0, y0, s1, y1, r = 0.024) => GATE.solid.push({ leaf: lf, bar: [at(s0, y0), at(s1, y1), r] });
        bar(0, yb, 0, yb + h, 0.03); bar(half, yb, half, yb + h); bar(0, yb + h, half, yb + h); bar(0, yb, half, yb); bar(0, yb + h * 0.5, half, yb + h * 0.5, 0.018); bar(0.02, yb + 0.05, half - 0.02, yb + h * 0.5 - 0.03, 0.014);
        if (!side) GATE.solid.push({ leaf: lf, bar: [at(half - 0.02, yb + h * 0.5 - 0.12), at(half - 0.02, yb + h * 0.5 + 0.12), 0.035], tint: 0.7 });   // chain and padlock
        // the post it hangs on (static)
        k.det.cyl('galv', 0xb8bcc0, 0.045, h + yb + 0.15, { x: hx - d[0] * 0.05, y: 0, z: hz - d[1] * 0.05, seg: 8 });
        k.det.sphere('galv', 0xb8bcc0, 0.055, { x: hx - d[0] * 0.05, y: h + yb + 0.15, z: hz - d[1] * 0.05, ws: 6, hs: 4 });
      }
      G.y0 = 0; G.y1 = h + yb + 0.2;
      G.box = ax ? k.solid(Math.min(x0, x1), 0, z0 - 0.12, Math.max(x0, x1), G.y1, z0 + 0.12, { shadow: false }) : k.solid(x0 - 0.12, 0, Math.min(z0, z1), x0 + 0.12, G.y1, Math.max(z0, z1), { shadow: false });
    };
    // live quads (fire, steam, glows): centre c, half-axes a, b, colour; upd(q, t, dt) -> { c, sa, sb, k, cell } or null
    const live = (cell, c, a, b, col, upd) => { LIVE.push({ cell, c, a, b, col, upd }); };
    const cross = (cell, c, w, h, col, upd, n = 2, rot0 = 0) => { for (let i = 0; i < n; i++) { const a = rot0 + i * PI / n; live(cell, c, [Math.cos(a) * w / 2, 0, Math.sin(a) * w / 2], [0, h / 2, 0], col, upd); } };
    const flick = (t, seed) => { const a = Math.sin(t * 13.1 + seed) * 0.5 + Math.sin(t * 7.3 + seed * 2.1) * 0.3 + Math.sin(t * 23.7 + seed * 0.7) * 0.2; return 0.82 + a * 0.18; };

    // ================================================= 1. THE DEAD END
    fireEscape('+x', -23.8, 17.2, 3);
    backDoor('-x', -14, 18.6, 0x4a3a2a, { step: true }); backDoor('+x', -23.8, 20.6, 0x5a5e62); backDoor('-x', -14, 13.9, 0x3a4a5a);
    const blink = wallLamp('-x', -14, 18.6, 2.75, 0xffd08a, 0.9, 7, { live: true });
    wallLamp('+x', -23.8, 13.8, 3.2, 0xd8e8ff, 1.5, 7); wallLamp('-z', 23.5, -18.9, 4.0, 0xffb468, 2.6, 9);
    fx('glow', 'exit', -14.04, 2.45, 13.9, '-x', 0.4, 0.2, 1.3);
    fx('lit', 'mural', -18.9, 2.15, 23.46, '-z', 7.6, 3.8, 1.0);
    fx('lit', 'g2', -14.04, 1.5, 21.2, '-x', 2.6, 1.3, 1.0); fx('lit', 'rent', -23.76, 1.5, 22.6, '+x', 0.5, 0.75, 1.0); fx('lit', 'cat', -23.76, 1.45, 23.1, '+x', 0.45, 0.68, 1.0); fx('lit', 'fight', -14.04, 1.5, 16.2, '-x', 0.5, 0.75, 1.0);
    k.place('dumpster', -15.2, 0, 22.75, 0.04); k.place('dumpster', -23.1, 0, 14.2 + 0.4, HP + 0.03);
    k.place('mattress', -23.3, 0, 22.4, HP + 0.2);
    pallet(-22.8, 0, 18.2, HP + 0.1); pallet(-22.8, 0.144, 18.25, HP - 0.05);
    acUnit('-x', -14, 16.4); acUnit('+x', -23.8, 16.3, 1.6);
    k.pipe([[-14.08, 0.1, 22.9], [-14.08, 9.0, 22.9]], 0.06, 'iron'); k.pipe([[-23.72, 3.0, 12.8], [-23.72, 3.0, 23.4]], 0.04, 'black');
    k.wire([[-23.7, 6.2, 15.0], [-14.1, 6.6, 20.0]]); k.wire([[-23.7, 7.4, 21.6], [-14.1, 7.0, 15.4]]);
    steamVent(-18.6, 16.6);
    for (const [x, z] of [[-22.9, 23.0], [-14.6, 21.4], [-22.6, 21.6], [-16.4, 23.1]]) k.pile('trashbag', x, z, 1 + (k.r() < 0.5 ? 1 : 0));
    k.pile('crate', -21.6, 23.1, 2, 0.3); k.pile('boxM', -14.6, 15.2, 2, 0.2);
    put('trashcan', -14.6, 0, 20.6, 0.4); put('trashcan', -23.2, 0, 16.9, 1.2);
    spread(-23.4, 12.8, -14.4, 23.2, { ...TRASH, ...WEAPONS }, 22, { pad: 0.08 });
    wet(-15.2, 18.6, 0xffd08a, 2.2, 2.6, 0.14); wet(-17.4, 20.6, 0xffb468, 2.0, 1.4, 0.12); wet(-20.6, 15.6, 0xd8e8ff, 1.6, 1.2, 0.1);
    // the light on the blink: bulb glow, a pool on the ground and a wash on the wall that come and go
    { const st = { on: 1, next: 0 }, onOff = (t) => { if (t > st.next) { st.on = st.on ? (k.r() < 0.7 ? 0 : 1) : 1; st.next = t + (st.on ? 0.3 + Math.random() * 2.4 : 0.04 + Math.random() * 0.25); } return st.on * (0.85 + Math.random() * 0.15); };
      let cur = 1, last = -1; const lv = (q, t) => { if (t !== last) { last = t; cur = onOff(t); } return { k: cur }; };
      cross('glow', blink, 0.5, 0.5, [1.2, 0.95, 0.6], lv, 2);
      live('glow', [-15.0, 0.02, 18.6], [1.5, 0, 0], [0, 0, 1.9], hexLin(0xffd08a).map(v => v * 0.28), lv);
      live('glow', [-14.03, 1.6, 18.6], [0, 0, 1.6], [0, 1.6, 0], hexLin(0xffd08a).map(v => v * 0.2), lv); }

    // ================================================= 2. THE CUT
    fireEscape('+x', -21, 6.6, 3);
    backDoor('-x', -16, 9.0, 0x6a3a2a); backDoor('+x', -21, 3.0, 0x4a5a4a, { step: true }); backDoor('-x', -16, -6.4, 0x5a5e62);
    wallLamp('+x', -21, 3.0, 2.75, 0xffc070, 1.8, 8); wallLamp('-x', -16, -6.4, 2.75, 0xc8f0d8, 1.6, 8); wallLamp('-x', -16, 9.0, 2.75, 0xffb060, 1.2, 6);
    fx('glow', 'exit', -16.04, 2.45, 9.0, '-x', 0.4, 0.2, 1.3);
    fx('lit', 'g1', -16.04, 1.6, 2.0, '-x', 3.2, 1.6, 1.0); fx('lit', 'g3', -20.96, 1.4, -7.4, '+x', 3.0, 1.5, 1.0); fx('lit', 'g4', -21.46, 1.9, -2.0, '+x', 2.8, 1.4, 1.0);
    fx('lit', 'gig', -20.96, 1.5, 9.6, '+x', 0.5, 0.75, 1.0); fx('lit', 'rent', -16.04, 1.45, -8.8, '-x', 0.5, 0.75, 1.0); fx('lit', 'fight', -16.04, 1.5, 6.0, '-x', 0.5, 0.75, 1.0);
    k.place('dumpster', -20.3, 0, -1.4, HP + 0.04); k.place('dumpster', -16.68, 0, 4.4, -HP + 0.03);
    acUnit('-x', -16, -3.2); acUnit('+x', -21, -8.0); acUnit('+x', -21, 10.6);
    k.pipe([[-16.08, 0.1, -9.8], [-16.08, 4.6, -9.8]], 0.05, 'iron'); k.pipe([[-20.92, 2.6, -10.4], [-20.92, 2.6, 12.4]], 0.035, 'black'); k.pipe([[-20.9, 0.1, 0.0], [-20.9, 2.6, 0.0]], 0.05, 'iron');
    for (const [z0, z1, y] of [[8, 10, 6.8], [-8, -6.5, 7.4], [11.6, 10.2, 8.2]]) k.wire([[-20.9, y, z0], [-16.1, y + 0.3, z1]]);
    palletStack(-20.2, 7.8, 3, 0.1); k.pile('crate', -16.6, -7.6, 2, 0.4); k.pile('boxL', -20.4, -6.0, 2, 0.2);
    for (const [x, z] of [[-20.4, 11.6], [-16.6, 1.6], [-20.5, -3.4], [-16.6, -9.6]]) k.pile('trashbag', x, z, 1 + (k.r() < 0.5 ? 1 : 0));
    put('trashcan', -20.5, 0, 5.2, 0.3); put('trashcan', -16.6, 0, -4.9, 2.1);
    steamVent(-18.0, 4.6); steamVent(-17.2, -8.0, { rate: 0.7 });
    spread(-20.8, -10.2, -16.2, 12.2, { ...TRASH, ...WEAPONS }, 24, { pad: 0.08 });
    wet(-20.2, 3.0, 0xffc070, 1.6, 2.4, 0.14); wet(-16.8, -6.4, 0xc8f0d8, 1.4, 2.2, 0.12); wet(-16.6, 9.0, 0xff3a2a, 1.0, 1.4, 0.1);

    // ================================================= 3. CANAL ST
    car(-12.6, -14.25, 0, 0x5a1a18); van(13.6, -14.3, 0, 0x2a3a4a); car(4.6, -18.75, PI, 0x1a2a20);
    car(-17.6, -18.7, PI + 0.02, 0x8a8278);
    k.place('busstop', 5.6, 0.15, -22.95, 0);
    k.place('payphone', -19.6, 0.15, -23.5, 0); k.place('newsbox', -8.0 - 1.0, 0.15, -11.0, PI); k.place('newsbox', -9.5, 0.15, -11.05, PI + 0.05);
    k.place('hydrant', -6.2, 0.15, -11.2, 0); k.place('mailbox', -13.6, 0.15, -21.3, 0);
    lampPost(-14.0, -10.9, HP, { p: 18 }); lampPost(3.0, -10.9, HP, { p: 16 }); lampPost(-11.2, -21.4, -HP, { p: 18 }); lampPost(-21.6, -21.4, -HP, { off: true });
    for (const [x, z] of [[-1.4, 0], [1.9, -0.3]]) put('trashcan', x, 0.15, -11.0 + z, 0.6);
    // barriers where the map ends: jersey barriers across the road, chain-link and hoarding
    const jersey = (x, z, rot) => { k.det.ext('concrete', 0xb8b4aa, [[-0.3, 0], [0.3, 0], [0.3, 0.08], [0.12, 0.3], [0.08, 0.82], [-0.08, 0.82], [-0.12, 0.3], [-0.3, 0.08]], 3.0, { ry: rot, x, z, bevel: 0 }); const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot)); k.solid(x - 0.3 * c - 1.5 * s, 0, z - 0.3 * s - 1.5 * c, x + 0.3 * c + 1.5 * s, 0.82, z + 0.3 * s + 1.5 * c); k.decal('grime', x, 0, z, 'floor', s > 0.5 ? 3.2 : 0.9, s > 0.5 ? 0.9 : 3.2); };
    for (const z of [-18.5, -15.0]) { jersey(-23.3, z, 0); jersey(9.6, z, 0); } jersey(-7.4, -23.4, HP); jersey(-4.6, -23.4, HP);
    fence(9.2, -23.8, 9.2, -10.5, 2.6, { barbs: true, y0: 0.04 });
    fx('lit', 'keepout', 9.15, 1.5, -12.0, '-x', 0.9, 0.45, 1.0); fx('lit', 'keepout', 9.15, 1.5, -21.6, '-x', 0.9, 0.45, 1.0);
    k.place('barrier', 8.0, 0, -16.6, HP + 0.1); k.place('barrier', -22.4, 0, -13.8, HP - 0.15);
    for (const [x, z] of [[8.3, -19.6], [8.4, -13.6], [-22.6, -19.4], [-22.2, -16.6], [-6.6, -22.6], [-5.0, -22.4]]) put('cone', x, 0, z, R(0, TAU));
    for (const [x, z] of [[9.5, -16.7], [-23.4, -16.7]]) { k.det.cyl('plastic', 0xffa020, 0.07, 0.1, { x, y: 0.82, z, seg: 10, glow: 2.2 }); k.lamp(x, 1.0, z, 0xffa030, 0.5, 3); k.halo(x, 0.9, z, 0xffa040, 0.3); }
    steamVent(-6.0, -16.4); steamVent(1.6, -18.0, { rate: 0.6 });
    spread(-23.0, -12.9, 8.6, -10.7, { bottle: 3, soda: 2, trashbag: 2, pipe: 2, magazine: 1, brick: 3, plank: 1 }, 10, { y: 0.15, pad: 0.2 });
    spread(-23.0, -23.6, -9.2, -20.2, { bottle: 2, trashbag: 2, boxM: 1, soda: 1, brick: 2 }, 6, { y: 0.15, pad: 0.2 });
    spread(-2.8, -23.6, 8.6, -20.2, { bottle: 3, soda: 1, trashbag: 1, magazine: 1 }, 5, { y: 0.15, pad: 0.2 });
    spread(-22.0, -19.8, 8.4, -13.2, { bottle: 3, pipe: 2, soda: 2, lid: 1, brick: 2, crowbar: 1 }, 9, { pad: 0.3 });
    wet(0.0, -22.2, 0xff4aa8, 3.0, 1.4, 0.3, 0.165); wet(0.0, -18.6, 0xff4aa8, 2.4, 3.2, 0.12); wet(-16.6, -22.4, 0xffe8c8, 4.0, 1.2, 0.16, 0.165); wet(-16.6, -18.0, 0xfff0d8, 3.4, 2.4, 0.08);
    wet(-11.0, -22.6, 0x60c8ff, 1.6, 1.0, 0.25, 0.165); wet(6.6, -22.4, 0xff4a4a, 1.4, 1.0, 0.2, 0.165); wet(-20.9, -12.0, 0xff3a26, 1.8, 1.4, 0.18, 0.165); wet(-20.2, -15.4, 0xff3a26, 2.0, 3.0, 0.08);
    for (const [x, z] of [[-14.2, -15.6], [-11.0, -18.0], [2.8, -15.2], [-4.4, -14.6]]) wet(x, z, 0xffb468, R(1.4, 2.4), R(1.4, 2.4), 0.12);
    // the ROOMS sign buzzes: mostly on, now and then it stutters
    { const st = { k: 1, next: 0 }; const upd = (q, t) => { if (t > st.next) { const stut = Math.random() < 0.18; st.k = stut ? 0.15 : 1; st.next = t + (stut ? 0.05 + Math.random() * 0.12 : 0.6 + Math.random() * 3); } return { k: st.k }; };
      live('rooms', [-21.6 - 0.11, 5.2, -11.75], [0, 0, 1.15], [0, 0.42, 0], [1.25, 1.25, 1.25], upd); live('rooms', [-21.6 + 0.11, 5.2, -11.75], [0, 0, -1.15], [0, 0.42, 0], [1.25, 1.25, 1.25], upd);
      live('glow', [-20.8, 0.17, -12.0], [1.6, 0, 0], [0, 0, 1.2], hexLin(0xff3a26).map(v => v * 0.25), upd);
      k.lamp(-21.0, 4.6, -12.2, 0xff4a2a, 0.9, 5); }

    // ================================================= 4. UNDER THE EL
    barrel(6.2, -1.8); barrel(14.0, 3.0); barrel(9.4, -4.6);
    // a rusty shipping container, an old car on its rims, pallets, tyres
    k.box(16.4, 0, 3.0, 22.6, 2.6, 5.4, 'corrugated', { step: 0.6, tint: [0.62, 0.3, 0.22] });
    for (const x of [16.5, 22.5]) for (const z of [3.1, 5.3]) k.det.box('iron', 0x3a2a22, 0.14, 2.6, 0.14, { x, y: 1.3, z });
    for (const s of [-0.3, 0.3]) k.det.box('iron', 0x2a2420, 0.04, 2.3, 0.05, { x: 16.36, y: 1.3, z: 4.2 + s });
    fx('lit', 'g3', 19.5, 1.35, 2.97, '-z', 3.4, 1.7, 1.0);
    car(9.4, 3.4, 0.35, 0x3a2a22); k.decal('oil', 9.4, 0, 3.4, 'floor', 2.6, 1.6, 0.35);
    palletStack(3.0, 5.6, 4, 0.08); palletStack(4.4, 5.9, 2, -0.3); palletStack(22.4, -4.8, 3, HP + 0.1); palletStack(2.2, -4.8, 2, 0.2);
    { const p = palletStack(17.0, -5.2, 1, 0.05); k.fillShelf(p, { crate: 2, boxM: 2 }, 1.0); }
    k.pile('tyre', 22.6, 1.6, 3, 0); k.pile('tyre', 2.2, -1.0, 2, 0.4); k.pile('crate', 21.4, 6.2, 2, 0.1);
    fence(23.6, -6.5, 23.6, 7.0, 2.4, { barbs: true });
    fence(1.0, 7.0, 11.5, 7.0, 3.6, { barbs: true }); fence(14.5, 7.0, 23.6, 7.0, 3.6, { barbs: true });
    fx('lit', 'keepout', 23.55, 1.5, 0.6, '-x', 0.9, 0.45, 1.0);
    backDoor('+x', 1, 3.0, 0x4a4a4a, { step: true }); backDoor('+z', -6.5, 15.0, 0x6a3a2a);
    wallLamp('+x', 1, 3.0, 2.75, 0xffc070, 1.6, 7); wallLamp('+z', -6.5, 15.0, 2.75, 0xd8e8ff, 1.4, 7);
    fx('lit', 'g1', 1.04, 1.8, -2.6, '+x', 3.6, 1.8, 1.0); fx('lit', 'g2', 8.0, 1.6, -6.46, '+z', 3.0, 1.5, 1.0); fx('lit', 'gig', 12.0, 1.5, -6.46, '+z', 0.5, 0.75, 1.0); fx('lit', 'fight', 12.6, 1.5, -6.46, '+z', 0.5, 0.75, 1.0);
    // the passage under the strip: a caged bulb, tags
    k.lamp(5.0, 2.8, -8.5, 0xffd8a0, 1.2, 5); k.det.sphere('plain', 0xfff0c8, 0.05, { x: 5.0, y: 3.12, z: -8.5, ws: 8, hs: 6, glow: 3 }); k.halo(5.0, 3.1, -8.5, 0xffd8a0, 0.3);
    fx('lit', 'g4', 3.04, 1.5, -8.5, '+x', 2.6, 1.3, 1.0); fx('lit', 'rent', 6.96, 1.5, -8.0, '-x', 0.5, 0.75, 1.0);
    steamVent(12.0, -0.8, { rate: 0.8 });
    spread(1.6, -6.2, 23.2, 6.6, { ...WEAPONS, crate: 2, tyre: 1, propane: 1, gascan: 1, bucket: 1, boxM: 2, trashbag: 2, carbattery: 1, chair: 1 }, 34, { pad: 0.12 });
    wet(5.2, -0.2, 0xff8a30, 2.6, 2.0, 0.12); wet(15.6, 3.8, 0xff8a30, 2.2, 2.4, 0.1); wet(12.0, -2.0, 0xffb060, 3.0, 2.0, 0.08);
    for (const [x, z] of fires) {
      const seed = x * 3.1 + z, fl = (q, t) => { const f = flick(t, seed + q.ph); return { k: f, sb: 0.85 + 0.3 * f, c: [q.c[0], 0.7 + q.b[1] * (0.85 + 0.3 * f), q.c[2]], cell: 'f' + ((Math.floor(t * 12 + q.ph * 3) % 4 + 4) % 4) }; };
      for (let i = 0; i < 3; i++) { const a = i * PI / 3; LIVE.push({ cell: 'f' + i, c: [x, 1.1, z], a: [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], b: [0, 0.42, 0], col: [1.1, 0.9, 0.7], upd: fl, ph: i * 1.7 }); }
      cross('glow', [x, 1.15, z], 1.6, 1.6, [0.5, 0.26, 0.08], (q, t) => ({ k: flick(t, seed + 9) }), 2);
      live('glow', [x, 0.02, z], [2.4, 0, 0], [0, 0, 2.4], [0.36, 0.16, 0.04], (q, t) => ({ k: 0.8 + 0.4 * (flick(t * 0.8, seed + 4) - 0.82) / 0.18 * 0.3 }));
    }

    // ================================================= 5. THE CAGE
    fence(23.6, 7.0, 23.6, 23.6, 3.6, { barbs: true }); fence(1.0, 23.6, 23.6, 23.6, 3.6, { barbs: true });
    fx('lit', 'court', 13.0 + 3.2, 2.1, 7.06, '-z', 0.8, 0.32, 1.0); fx('lit', 'court', 23.55, 1.9, 12.0, '-x', 0.8, 0.32, 1.0);
    // the hoops: a post behind each baseline, an arm, the backboard, rim and net
    for (const [bx, sg] of [[4.0, 1], [22.0, -1]]) {
      const px = bx - sg * 0.5, zc = 16.4, bb = bx + sg * 1.2;
      k.box(px - 0.08, 0, zc - 0.08, px + 0.08, 3.5, zc + 0.08, 'metal', { tint: [0.25, 0.3, 0.45] });
      k.det.box('paint', 0x2a3a6a, 1.7, 0.12, 0.12, { x: (px + bb) / 2, y: 3.4, z: zc });
      k.det.box('paint', 0xe8e8e2, 0.05, 1.05, 1.8, { x: bb, y: 3.45, z: zc }); k.det.box('paint', 0xc81e1e, 0.055, 0.45, 0.6, { x: bb + sg * 0.004, y: 3.25, z: zc });
      const rx = bx + sg * 1.575; k.det.box('paint', 0xe8641c, 0.16, 0.03, 0.08, { x: bb + sg * 0.09, y: 3.05, z: zc }); k.det.torus('paint', 0xe8641c, 0.23, 0.012, { rx: HP, x: rx, y: 3.05, z: zc, ts: 16, rs: 4 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b2 = a + 0.6; k.det.tube('fabric', 0xe8e8e0, [[rx + Math.cos(a) * 0.22, 3.04, zc + Math.sin(a) * 0.22], [rx + Math.cos(b2) * 0.14, 2.62, zc + Math.sin(b2) * 0.14]], 0.004, { seg: 3, n: 2 }); }
      k.det.box('rubber', 0x1a1a1a, 0.3, 1.9, 0.3, { x: px, y: 0.95, z: zc });
    }
    // the floodlight: a tall pole on the south fence, a bank of lamps aimed at the court
    { const x = 13.0, z = 23.95, top = 10.2;
      k.det.lathe('paint', 0x4a4e50, [[0, 0], [0.22, 0], [0.2, 0.3], [0.13, 0.5], [0.1, top], [0, top]], { seg: 10, x, y: 0, z });
      k.det.box('paint', 0x3a3e40, 2.4, 0.12, 0.12, { x, y: top - 0.2, z: z - 0.1 });
      for (let i = 0; i < 4; i++) { const hx = x - 0.9 + i * 0.6; k.det.box('paint', 0x2a2e30, 0.5, 0.42, 0.24, { x: hx, y: top - 0.55, z: z - 0.3, rx: 0.55 }); k.det.box('plain', 0xffffff, 0.42, 0.34, 0.02, { x: hx, y: top - 0.66, z: z - 0.43, rx: 0.55, glow: 4 }); }
      k.solid(x - 0.2, 0, z - 0.3, x + 0.2, top, z + 0.2);
      k.lamp(x, top - 1.0, z - 1.2, 0xf4f6ff, 80, 26); k.lamp(x, 7.6, 16.4, 0xe8eeff, 22, 14); k.lamp(7.0, 6.0, 17.0, 0xe8eeff, 2.6, 10); k.lamp(19.0, 6.0, 17.0, 0xe8eeff, 2.6, 10);
      k.halo(x, top - 0.7, z - 0.5, 0xf8f8ff, 1.3, [3.0, 1.2]);
      for (let i = 0; i < 3; i++) { const d = (i - 1) * 0.35, th = 0.62, L2 = 4.7; FX.add.push({ cell: 'beam', x: x - L2 * Math.sin(th) * Math.sin(d), y: top - 0.7 - L2 * Math.cos(th), z: z - 0.6 - L2 * Math.sin(th) * Math.cos(d), face: '+z', w: 3.6, h: 9.4, tint: [0.2, 0.21, 0.24], rot: -th, yaw: 3 * HP + d, sub: [1, 1] }); }
      wet(13.0, 19.0, 0xf4f6ff, 8.0, 6.0, 0.09); }
    k.place('bench', 7.0, 0, 23.0, PI); k.place('bench', 19.0, 0, 23.0, PI);
    put('trashcan', 10.2, 0, 23.1, 0.2); put('trashcan', 2.0, 0, 8.0, 0.9); put('trashcan', 23.0, 0, 8.1, 2.0);
    k.pile('crate', 22.9, 20.4, 2, 0.2); k.pile('crate', 4.6, 23.1, 1, 0.5); palletStack(2.0, 12.4, 2, HP);
    for (const [x, z] of [[1.6, 19.0], [22.9, 13.0], [16.0, 23.1]]) k.pile('trashbag', x, z, 1);
    backDoor('+x', 1, 16.4, 0x3a3a3a, { step: true }); wallLamp('+x', 1, 16.4, 2.9, 0xffc070, 1.0, 6);
    fx('lit', 'g4', 1.04, 1.7, 12.6, '+x', 3.0, 1.5, 1.0); fx('lit', 'g2', 1.04, 1.6, 20.4, '+x', 3.0, 1.5, 1.0); fx('lit', 'gig', 1.04, 1.5, 18.4, '+x', 0.5, 0.75, 1.0);
    spread(1.6, 7.6, 23.0, 23.0, { ...WEAPONS, chair: 2, stool: 1, ball: 1, bottle: 3, soda: 2, crate: 1, boxM: 1 }, 26, { pad: 0.15 });

    // ------------------------------------------------ the gates
    const gs = [{ ...this.brawl.gates[0], dir: -1 }, { ...this.brawl.gates[1], dir: 1, yb: 0.06 }, { ...this.brawl.gates[2], out: -1 }, { ...this.brawl.gates[3], dir: 1, h: 2.5 }];
    gs.forEach((g, i) => makeGate(g, i));
    k.det.box('steel', 0x3a3c40, 4.2, 0.1, 0.12, { x: 5.0, y: 0.05, z: -10.42 });   // the shutter's bottom guide
    // over the court gate and the alley gates: a little lamp each so they read as the way on

    // the sky over the city: orange haze low down
    for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * TAU, r = 110, x = Math.sin(a) * r, z = Math.cos(a) * r;
      FX.add.push({ cell: 'sky', x, y: 26, z, face: '+z', w: 2 * r * Math.tan(PI / 16) * 1.7, h: 70, tint: [0.5, 0.45, 0.5], rot: 0, sub: [1, 1], yaw: a }); }
    for (const [a, b] of [[[-23.8, 8.4, -6], [-14, 8.0, -12]], [[-2, 8.6, -23.8], [-2, 8.0, -10.5]], [[20, 9.6, -23.8], [20, 8.0, -10.5]]]) { k.wire([a, b], 0.01); k.wire([[a[0], a[1] - 0.4, a[2]], [b[0], b[1] - 0.4, b[2]]], 0.008); }

    k.finish();
    buildFX(k, FX, WIRE, GATE, LIVE, vents);
    ST.ready = true;
    poseGates();
    this.openGates?.() ?? ST.gates.forEach((g, i) => setGate(i, true, true));
  },
};

// Build the extra meshes once the kit has finished (so the baked light can be read). The kit's
// own meshes give us the three.js constructors, so this file imports nothing.
function buildFX(k, FX, WIRE, GATE, LIVE, vents) {
  const m0 = k.group.children.find(o => o.isMesh && o.geometry?.attributes?.position);
  if (!m0) return;
  const Mesh = m0.constructor, Geo = m0.geometry.constructor, Attr = m0.geometry.attributes.position.constructor;
  const Mat = k.mat('decal').constructor, Tex = k.mat('decal').map.constructor;
  const tex = new Tex(atlasCanvas()); tex.colorSpace = 'srgb'; tex.anisotropy = 4;
  const wtex = new Tex(wireCanvas()); wtex.colorSpace = 'srgb'; wtex.wrapS = wtex.wrapT = 1000; wtex.anisotropy = 4;
  const mats = {
    glow: new Mat({ map: tex, vertexColors: true }),
    lit: new Mat({ map: tex, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    add: new Mat({ map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: 2, side: 2, fog: false }),
    wire: new Mat({ map: wtex, vertexColors: true, alphaTest: 0.5, side: 2 }),
  };
  const amb = hexLin(k.amb[0]).map(v => v * k.amb[1]), L = [0, 0, 0], near = [];
  const light = (x, y, z, n, tint = 1, out = []) => { const nn = n ?? [0, 0, 0], ao = n ? k._ao(k._G, x, y, z, nn[0], nn[1], nn[2], near) : 1; k._direct(x, y, z, nn[0], nn[1], nn[2], L, ao); for (let e = 0; e < 3; e++) out[e] = Math.min(1.8, amb[e] * ao + L[e]) * (Array.isArray(tint) ? tint[e] : tint); return out; };
  const stats = {};
  const add = (name, mat, P, U, C, I, o = {}) => { const g = new Geo(); g.setAttribute('position', new Attr(P, 3)); g.setAttribute('uv', new Attr(U, 2)); g.setAttribute('color', new Attr(C, 3)); g.setIndex(I); g.computeBoundingSphere(); const m = new Mesh(g, mat); m.name = 'alley:' + name; m.matrixAutoUpdate = false; m.renderOrder = o.order ?? 0; if (o.dynamic) { m.frustumCulled = false; for (const a of ['position', 'color', 'uv']) g.attributes[a].setUsage?.(35048); } k.group.add(m); stats[name] = I.length / 3; return m; };
  // the signs, windows, posters, glows
  for (const [type, list] of Object.entries(FX)) {
    if (!list.length) continue;
    const P = [], U = [], C = [], I = [];
    for (const q of list) {
      let [R0, U0, N] = FACES[q.face]; const c = Math.cos(q.rot), s = Math.sin(q.rot);
      if (q.yaw !== undefined) { N = [-Math.sin(q.yaw), 0, -Math.cos(q.yaw)]; R0 = [Math.cos(q.yaw), 0, -Math.sin(q.yaw)]; U0 = [0, 1, 0]; if (q.tilt) { const ct = Math.cos(q.tilt), st = Math.sin(q.tilt); U0 = [N[0] * st, ct, N[2] * st]; } }
      const ax = R0.map((v, i) => v * c + U0[i] * s), bx = R0.map((v, i) => -v * s + U0[i] * c);
      const [u0, v0, u1, v1] = cellUV(q.cell), tint = typeof q.tint === 'number' ? [q.tint, q.tint, q.tint] : q.tint;
      const nu = q.sub?.[0] ?? (type === 'lit' ? Math.max(1, Math.round(q.w / 0.8)) : 1), nv = q.sub?.[1] ?? (type === 'lit' ? Math.max(1, Math.round(q.h / 0.8)) : 1), base = P.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const fu = i / nu - 0.5, fv = j / nv - 0.5, x = q.x + ax[0] * fu * q.w + bx[0] * fv * q.h, y = q.y + ax[1] * fu * q.w + bx[1] * fv * q.h, z = q.z + ax[2] * fu * q.w + bx[2] * fv * q.h;
        P.push(x, y, z); U.push(q.flip ? u1 + (u0 - u1) * (i / nu) : u0 + (u1 - u0) * (i / nu), v0 + (v1 - v0) * (j / nv));
        if (type === 'lit') C.push(...light(x, y, z, N, tint)); else C.push(...tint);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * (nu + 1) + i, r = p + nu + 1; I.push(p, p + 1, r, p + 1, r + 1, r); }
    }
    add(type, mats[type], P, U, C, I, { order: type === 'add' ? 3 : type === 'lit' ? 1 : 0 });
  }
  // static chain-link
  if (WIRE.length) {
    const P = [], U = [], C = [], I = [];
    for (const f of WIRE) {
      const ax = Math.abs(f.z1 - f.z0) < 1e-6, Lh = ax ? f.x1 - f.x0 : f.z1 - f.z0, nu = Math.max(1, Math.ceil(Math.abs(Lh) / 1.2)), nv = Math.max(1, Math.ceil((f.y1 - f.y0) / 1.2)), base = P.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const s = i / nu, y = f.y0 + (f.y1 - f.y0) * j / nv, x = f.x0 + (f.x1 - f.x0) * s, z = f.z0 + (f.z1 - f.z0) * s; P.push(x, y, z); U.push(s * Math.abs(Lh) / 0.5, y / 0.5); C.push(...light(x, y, z, null, 1.0)); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * (nu + 1) + i, r = p + nu + 1; I.push(p, p + 1, r, p + 1, r + 1, r); }
    }
    add('wire', mats.wire, P, U, C, I);
  }
  // the gates: chain-link leaves (wire picture) and their frames + the shutter (atlas); every vertex knows its leaf
  for (const [name, list, mat] of [['gateWire', GATE.wire, mats.wire], ['gateSolid', GATE.solid, mats.glow]]) {
    if (!list.length) continue;
    const P = [], U = [], C = [], I = [], leafOf = [];
    const [gu0, gv0, gu1, gv1] = cellUV('grey'), gu = (gu0 + gu1) / 2, gv = (gv0 + gv1) / 2;
    for (const q of list) {
      if (q.quad) {
        const [a, b, c2, d] = q.quad, base = P.length / 3, isWire = mat === mats.wire;
        const nu = isWire ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.2)) : 2, nv = 2;
        const [u0, v0, u1, v1] = isWire ? [0, 0, 0, 0] : cellUV(q.cell);
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
          const s = i / nu, t = j / nv, lo = a.map((v, e) => v + (b[e] - v) * s), hi = d.map((v, e) => v + (c2[e] - v) * s), p = lo.map((v, e) => v + (hi[e] - v) * t);
          P.push(...p); leafOf.push(q.leaf);
          if (isWire) U.push(s * Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.5, p[1] / 0.5); else U.push(q.back ? u1 + (u0 - u1) * s : u0 + (u1 - u0) * s, v0 + (v1 - v0) * t);
          C.push(...light(p[0], p[1], p[2], isWire ? null : q.n, q.tint ?? 1));
        }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * (nu + 1) + i, r = p + nu + 1; I.push(p, p + 1, r, p + 1, r + 1, r); }
      } else {   // a bar: a square tube between two points
        const [a, b, r] = q.bar, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], Ld = Math.hypot(...d), dn = d.map(v => v / Ld);
        const s1 = Math.abs(dn[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], e1 = [dn[1] * s1[2] - dn[2] * s1[1], dn[2] * s1[0] - dn[0] * s1[2], dn[0] * s1[1] - dn[1] * s1[0]], l1 = Math.hypot(...e1); for (let e = 0; e < 3; e++) e1[e] /= l1;
        const e2 = [dn[1] * e1[2] - dn[2] * e1[1], dn[2] * e1[0] - dn[0] * e1[2], dn[0] * e1[1] - dn[1] * e1[0]];
        const ring = [[1, 1], [-1, 1], [-1, -1], [1, -1]], base = P.length / 3, mid = a.map((v, e) => (v + b[e]) / 2), col = light(mid[0], mid[1], mid[2], null, (q.tint ?? 1) * 0.85);
        for (const end of [a, b]) for (const [p1, p2] of ring) { P.push(end[0] + (e1[0] * p1 + e2[0] * p2) * r, end[1] + (e1[1] * p1 + e2[1] * p2) * r, end[2] + (e1[2] * p1 + e2[2] * p2) * r); U.push(gu, gv); C.push(...col); leafOf.push(q.leaf); }
        for (let i = 0; i < 4; i++) { const p = base + i, pn = base + (i + 1) % 4; I.push(p, pn, p + 4, pn, pn + 4, p + 4); }
      }
    }
    const m = add(name, mat, P, U, C, I, { dynamic: true });
    ST.gm.push({ geo: m.geometry, base: Float32Array.from(P), leafOf: Int16Array.from(leafOf) });
  }
  // the live layer: fire, steam, a lamp on the blink, a buzzing sign
  for (const [x, y, z, rate] of vents) {
    const N = 6, seed = x * 7.7 + z * 3.3;
    for (let i = 0; i < N; i++) {
      const ph = i / N, upd = (q, t) => { const life = 3.6 / rate, u = ((t / life + ph) % 1 + 1) % 1, rise = u * 1.7, drift = Math.sin(t * 0.7 + seed + ph * 5) * 0.45 * u, grow = 0.45 + u * 1.1, fade = Math.sin(u * PI) ** 1.5; return { c: [x + drift, y + 0.25 + rise, z + drift * 0.6], sa: grow, sb: grow, k: fade }; };
      for (let c = 0; c < 2; c++) { const a = c * HP + ph * 2; LIVE.push({ cell: 'steam', c: [x, y + 0.5, z], a: [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5], b: [0, 0.5, 0], col: [0.12, 0.125, 0.14], upd }); }
    }
  }
  if (LIVE.length) {
    const P = [], U = [], C = [], I = [];
    for (const q of LIVE) {
      q.v = P.length / 3; const [u0, v0, u1, v1] = cellUV(q.cell);
      for (let j = 0; j < 4; j++) { const fu = j === 0 || j === 3 ? -1 : 1, fv = j < 2 ? -1 : 1; P.push(q.c[0] + q.a[0] * fu + q.b[0] * fv, q.c[1] + q.a[1] * fu + q.b[1] * fv, q.c[2] + q.a[2] * fu + q.b[2] * fv); U.push(fu < 0 ? u0 : u1, fv < 0 ? v0 : v1); C.push(...q.col); }
      I.push(q.v, q.v + 1, q.v + 2, q.v, q.v + 2, q.v + 3);
    }
    const m = add('live', mats.add, P, U, C, I, { dynamic: true, order: 4 });
    ST.live = { geo: m.geometry, quads: LIVE };
  }
  if (k.stats) { k.stats.calls += Object.keys(stats).length; k.stats.worldTris += Object.values(stats).reduce((a, b) => a + b, 0); k.stats.fx = stats; }
}
