// Downtown: a city block at night. Main St crosses 5th Ave under sodium street lamps.
// On the corners: a 24/7 mart, Rosie's diner, a hardware store and a pawn shop you can
// walk into and loot, a laundromat, and a back alley with dumpsters and fire escapes that
// runs behind them. A loading lot sits behind the hardware store. The streets are closed off
// with barriers at the edges of the play area but carry on past them, lined with tall
// buildings, into the haze. 48 x 48 m. All built with the map kit; the signs, lit windows,
// posters and graffiti are painted here on one canvas and drawn in three extra draw calls.
const PI = Math.PI, TAU = PI * 2, HP = PI / 2;
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const hexLin = h => [lin(h >> 16 & 255), lin(h >> 8 & 255), lin(h & 255)];
function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ------------------------------------------------------------------ the sign atlas
// One 2048 x 1024 canvas: backlit signs, neon, lit and dark windows, posters, graffiti.
const AW = 2048, AH = 1024, CELLS = {}, DRAW = [];
const cell = (name, x, y, w, h, fn) => { CELLS[name] = [x, y, w, h]; DRAW.push([name, fn]); };
const SANS = '"Helvetica Neue", Helvetica, Arial, Roboto, sans-serif';
const HEAVY = '"Arial Black", "Helvetica Neue", Helvetica, Arial, Roboto, sans-serif';
const SERIF = 'Georgia, "Times New Roman", "Noto Serif", serif';
const COND = '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif';

function font(g, size, o = {}) { g.font = `${o.style ?? ''} ${o.weight ?? 'bold'} ${size}px ${o.font ?? SANS}`; }
function fitFont(g, s, size, maxW, o) { let z = size; font(g, z, o); while (maxW && g.measureText(s).width > maxW && z > 6) { z -= 1; font(g, z, o); } return z; }
function txt(g, s, x, y, size, col, o = {}) {
  g.save(); const z = fitFont(g, s, size, o.maxW, o); g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle';
  if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = o.blur ?? z * 0.3; }
  if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.lw ?? z * 0.12; g.strokeStyle = o.stroke; g.strokeText(s, x, y); }
  g.fillStyle = col; g.fillText(s, x, y); g.restore(); return z;
}
const whiten = (hex, k = 0.65) => { const n = parseInt(hex.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.round(v + (255 - v) * k)); return `rgb(${c})`; };
// neon tube lettering: a wide soft halo, the coloured tube, a hot white core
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
// a backlit plastic sign face: bright in the middle where the tubes are, a dark metal frame
function boxSign(g, w, h, r, bg, draw) {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, bg[0]); q.addColorStop(1, bg[1]); g.fillStyle = q; g.fillRect(0, 0, w, h);
  draw(g, w, h);
  const rq = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.62); rq.addColorStop(0, 'rgba(255,255,255,.10)'); rq.addColorStop(1, 'rgba(0,0,0,.42)'); g.fillStyle = rq; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(0, h * (0.2 + i * 0.2), w, 2); }
  grime(g, w, h, r, 0.6);
  g.strokeStyle = '#151515'; g.lineWidth = 10; g.strokeRect(0, 0, w, h); g.strokeStyle = '#3a3a3a'; g.lineWidth = 2; g.strokeRect(6, 6, w - 12, h - 12);
}
// torn, weathered paper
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

// ---- row A: the big shop signs
cell('mart', 0, 0, 512, 128, (g, w, h, r) => boxSign(g, w, h, r, ['#d8161c', '#7e0a0e'], () => {
  g.fillStyle = '#f6c21a'; g.fillRect(0, h * 0.72, w, h * 0.28);
  txt(g, '24/7 MART', w / 2, h * 0.38, 70, '#fff', { font: HEAVY, maxW: w - 50, stroke: '#5a0608', lw: 6 });
  txt(g, 'GROCERY  ·  COLD BEER  ·  LOTTO  ·  ATM', w / 2, h * 0.86, 22, '#3a0a0a', { maxW: w - 40 });
}));
cell('hardware', 512, 0, 512, 128, (g, w, h, r) => boxSign(g, w, h, r, ['#24603a', '#0f3018'], () => {
  txt(g, 'MILLER', 80, h * 0.4, 30, '#f2d27a', { font: SERIF, style: 'italic', maxW: 120 });
  txt(g, 'HARDWARE', w / 2 + 50, h * 0.4, 66, '#f4ecd6', { font: HEAVY, maxW: w - 190, stroke: '#0a200e', lw: 5 });
  g.fillStyle = '#f2b705'; g.fillRect(20, h * 0.72, w - 40, 4);
  txt(g, 'TOOLS · PAINT · KEYS CUT · RENTALS', w / 2, h * 0.86, 22, '#f2b705', { maxW: w - 50 });
}));
cell('pawn', 1024, 0, 512, 128, (g, w, h) => {
  neon(g, 'PAWN', w * 0.36, h * 0.48, 92, '#ffb21a', { font: HEAVY, maxW: w * 0.6 });
  neon(g, 'LOANS', w * 0.82, h * 0.3, 30, '#28d8ff', { maxW: w * 0.3 });
  neon(g, 'GOLD', w * 0.82, h * 0.7, 30, '#28d8ff', { maxW: w * 0.3 });
});
cell('diner', 1536, 0, 512, 128, (g, w, h) => {
  neon(g, "Rosie's", w * 0.32, h * 0.5, 74, '#ff3c9a', { font: SERIF, style: 'italic', maxW: w * 0.56, lw: 0.06 });
  neonDead(g, 'DINER', 2, w * 0.78, h * 0.52, 62, '#ff3a26', { font: HEAVY, maxW: w * 0.36 });
});

// ---- row B
cell('laundro', 0, 128, 512, 128, (g, w, h, r) => boxSign(g, w, h, r, ['#f2f6f8', '#b8c8d2'], () => {
  g.fillStyle = '#1c4ea0'; g.fillRect(0, 0, w, h * 0.16); g.fillRect(0, h * 0.84, w, h * 0.16);
  txt(g, 'SUDS CITY LAUNDROMAT', w / 2, h * 0.46, 56, '#1c4ea0', { font: HEAVY, maxW: w - 40 });
  txt(g, 'COIN-OP  ·  WASH & FOLD  ·  OPEN 6AM - MIDNIGHT', w / 2, h * 0.7, 20, '#c41e1e', { maxW: w - 40 });
}));
// neon with one tube burnt out (drawn letter by letter; the dead one is a dull glass tube)
function neonDead(g, s, dead, x, y, size, col, o = {}) {
  const z = fitFont(g, s, size, o.maxW, o), tw = g.measureText(s).width; let cx = x - tw / 2;
  for (let i = 0; i < s.length; i++) { const cw = g.measureText(s[i]).width; font(g, z, o);
    if (i === dead) { g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(120,70,60,.55)'; g.lineWidth = z * 0.05; g.strokeText(s[i], cx + cw / 2, y); g.restore(); }
    else neon(g, s[i], cx + cw / 2, y, z, col, { ...o, maxW: 0 });
    cx += cw; font(g, z, o); }
}
cell('liquor', 512, 128, 384, 128, (g, w, h) => { neonDead(g, 'LIQUOR', 3, w / 2, h * 0.5, 90, '#ff4a1a', { font: HEAVY, maxW: w - 50 }); });
cell('anchor', 896, 128, 384, 128, (g, w, h) => {
  neon(g, 'THE ANCHOR', w / 2, h * 0.38, 52, '#3aa8ff', { font: SERIF, maxW: w - 40, lw: 0.07 });
  neon(g, 'COCKTAILS', w / 2, h * 0.78, 30, '#ff4aa8', { maxW: w * 0.6 });
});
cell('open', 1280, 128, 256, 128, (g, w, h) => { neonRect(g, 14, 16, w - 28, h - 32, 26, '#2a7aff', 4); neon(g, 'OPEN', w / 2, h / 2 + 2, 64, '#ff2a2a', { font: HEAVY, maxW: w - 70 }); });
cell('atm', 1536, 128, 256, 128, (g, w, h, r) => boxSign(g, w, h, r, ['#1a5ab8', '#0c2a6a'], () => { txt(g, 'ATM', w / 2, h * 0.42, 70, '#fff', { font: HEAVY }); txt(g, 'INSIDE', w / 2, h * 0.8, 24, '#f2c21a'); }));
cell('wegold', 1792, 128, 256, 128, (g, w, h) => { neon(g, 'WE BUY', w / 2, h * 0.3, 36, '#ffd21a', { font: HEAVY, maxW: w - 40 }); neon(g, 'GOLD', w / 2, h * 0.7, 56, '#ffd21a', { font: HEAVY, maxW: w - 40 }); });

// ---- row C: windows (8 lit, 8 dark), the diner menu, a beer neon
function windowCell(g, w, h, r, v) {
  g.fillStyle = '#16130f'; g.fillRect(0, 0, w, h);
  const x0 = 5, y0 = 5, iw = w - 10, ih = h - 12;
  g.save(); g.beginPath(); g.rect(x0, y0, iw, ih); g.clip();
  if (v < 8) {
    const pal = [['#ffe0a0', '#b06a2a'], ['#ffd08a', '#80461e'], ['#3a5a9a', '#0a0e1e'], ['#eef8ff', '#8898a8'], ['#ffa860', '#6a2810'], ['#f6dc9a', '#9a7a40'], ['#e2f2c6', '#6a7a4a'], ['#ffc8a0', '#5a3020']][v];
    const q = g.createLinearGradient(0, y0, 0, y0 + ih); q.addColorStop(0, pal[0]); q.addColorStop(1, pal[1]); g.fillStyle = q; g.fillRect(x0, y0, iw, ih);
    const lq = g.createRadialGradient(w * (0.3 + r() * 0.4), y0 + 6, 2, w / 2, y0 + 10, ih * 0.8); lq.addColorStop(0, 'rgba(255,255,240,.7)'); lq.addColorStop(1, 'rgba(255,255,240,0)'); g.fillStyle = lq; g.fillRect(x0, y0, iw, ih);
    g.fillStyle = 'rgba(40,24,12,.55)';
    if (v !== 3) { g.fillRect(x0 + iw * 0.1, y0 + ih * 0.25, iw * 0.25, ih * 0.2); g.fillRect(x0 + iw * 0.55 + r() * 10, y0 + ih * 0.62, iw * 0.4, ih * 0.4); }
    if (v === 0 || v === 5) { const n = v === 5 ? 22 : 11; for (let i = 0; i < n; i++) { g.fillStyle = v === 5 ? 'rgba(120,90,40,.55)' : 'rgba(250,240,210,.85)'; g.fillRect(x0, y0 + i * 4.2, iw, 2.6); } }
    if (v === 1 || v === 4) { for (const s of [0, 1]) { const cq = g.createLinearGradient(x0 + s * iw * 0.7, 0, x0 + s * iw * 0.7 + iw * 0.3, 0); const c = v === 4 ? ['#c84a20', '#7a2410'] : ['#8a2a2a', '#4a1414']; cq.addColorStop(0, c[0]); cq.addColorStop(0.5, c[1]); cq.addColorStop(1, c[0]); g.fillStyle = cq; g.fillRect(x0 + s * iw * (v === 4 ? 0.5 : 0.72), y0, iw * (v === 4 ? 0.5 : 0.28), ih); } }
    if (v === 2) { const tq = g.createRadialGradient(w * 0.6, h * 0.65, 2, w * 0.6, h * 0.65, 40); tq.addColorStop(0, 'rgba(180,210,255,.9)'); tq.addColorStop(1, 'rgba(60,90,180,0)'); g.fillStyle = tq; g.fillRect(x0, y0, iw, ih); g.fillStyle = 'rgba(5,8,16,.8)'; g.fillRect(x0 + 6, y0 + ih * 0.72, iw * 0.55, ih * 0.3); }
    if (v === 3) { g.fillStyle = 'rgba(255,255,255,.9)'; for (const y of [8, 26]) g.fillRect(x0 + 4, y0 + y, iw - 8, 3); g.fillStyle = 'rgba(70,80,90,.6)'; g.fillRect(x0, y0 + ih * 0.66, iw, ih * 0.34); g.fillStyle = 'rgba(40,50,60,.7)'; g.fillRect(x0 + iw * 0.3, y0 + ih * 0.5, iw * 0.2, ih * 0.18); }
    if (v === 6) { g.fillStyle = 'rgba(240,240,230,.8)'; g.fillRect(x0, y0 + 4, iw, ih * 0.22); g.fillStyle = 'rgba(60,70,50,.5)'; for (let i = 0; i < 4; i++) g.fillRect(x0 + 3 + i * iw / 4, y0 + 6, iw / 4 - 6, ih * 0.18); }
    if (v === 7 || v === 2) { g.fillStyle = 'rgba(15,10,8,.85)'; const px = x0 + iw * (0.3 + r() * 0.3); g.beginPath(); g.arc(px, y0 + ih * 0.42, 7, 0, TAU); g.fill(); g.beginPath(); g.moveTo(px - 15, y0 + ih); g.quadraticCurveTo(px - 16, y0 + ih * 0.52, px, y0 + ih * 0.5); g.quadraticCurveTo(px + 16, y0 + ih * 0.52, px + 15, y0 + ih); g.fill(); }
    if (v % 3 === 0) { g.fillStyle = 'rgba(40,70,30,.7)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(x0 + 10 + r() * 10, y0 + ih - 10 - r() * 18, 5, 2.5, r() * 3, 0, TAU); g.fill(); } }
  } else {
    const q = g.createLinearGradient(0, y0, 0, y0 + ih); q.addColorStop(0, '#1a2236'); q.addColorStop(1, '#070a12'); g.fillStyle = q; g.fillRect(x0, y0, iw, ih);
    if (v === 12 || v === 13) {   // boarded up
      for (let i = 0; i < 4; i++) { g.fillStyle = ['#8a7050', '#7a6244', '#94785a', '#6e583e'][(i + v) % 4]; g.save(); g.translate(w / 2, y0 + 14 + i * ih / 4); g.rotate((r() - 0.5) * 0.2); g.fillRect(-w, -10, w * 2, 20); g.restore(); }
      g.fillStyle = '#2a2a2a'; for (let i = 0; i < 8; i++) g.fillRect(x0 + 4 + (i & 1) * (iw - 10), y0 + 10 + (i >> 1) * ih / 4, 2, 2);
    } else {
      if (v % 2) { g.fillStyle = 'rgba(70,60,50,.35)'; g.fillRect(x0, y0, iw * 0.3, ih); g.fillRect(x0 + iw * 0.7, y0, iw * 0.3, ih); }
      if (v === 10) for (let i = 0; i < 20; i++) { g.fillStyle = 'rgba(160,160,150,.25)'; g.fillRect(x0, y0 + i * 5, iw, 2); }
      g.save(); g.globalCompositeOperation = 'lighter'; const rq = g.createLinearGradient(0, 0, w, h); rq.addColorStop(0.2, 'rgba(90,110,150,0)'); rq.addColorStop(0.45, 'rgba(110,130,170,.22)'); rq.addColorStop(0.55, 'rgba(110,130,170,.05)'); rq.addColorStop(0.7, 'rgba(90,110,150,0)'); g.fillStyle = rq; g.fillRect(0, 0, w, h); g.restore();
      if (v === 15) { g.fillStyle = 'rgba(255,160,60,.35)'; g.fillRect(x0 + iw * 0.4, y0 + ih * 0.7, 3, 3); }
    }
  }
  g.restore();
  g.fillStyle = '#2a2622'; g.fillRect(w / 2 - 2, y0, 4, ih); g.fillRect(x0, y0 + ih * 0.48, iw, 4);
  g.fillStyle = '#4a443c'; g.fillRect(0, h - 7, w, 7);
}
for (let v = 0; v < 16; v++) cell('w' + v, v * 80, 256, 80, 112, (g, w, h, r) => windowCell(g, w, h, r, v));
cell('menu', 1280, 256, 384, 112, (g, w, h) => {
  g.fillStyle = '#121212'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b8b8b8'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
  txt(g, "ROSIE'S  ·  ALL DAY BREAKFAST", w / 2, 13, 13, '#ffd24a', { maxW: w - 20 });
  const L = [['2 EGGS ANY STYLE', '4.25'], ['PANCAKES (3)', '5.50'], ['CHEESEBURGER', '6.95'], ['PATTY MELT', '7.25'], ['BLT', '5.75'], ['MEATLOAF PLATE', '9.50'], ['CHILI BOWL', '4.95'], ['PIE  SLICE', '3.25'], ['COFFEE', '1.25'], ['MILKSHAKE', '3.95']];
  L.forEach(([a, b], i) => { const cx = i < 5 ? 12 : w / 2 + 8, y = 32 + (i % 5) * 16; txt(g, a, cx, y, 12, '#f0f0f0', { align: 'left', weight: '', maxW: w / 2 - 60 }); txt(g, b, cx + w / 2 - 28, y, 12, '#f0f0f0', { align: 'right', weight: '' }); });
});
cell('icecold', 1664, 256, 384, 112, (g, w, h) => { neon(g, 'ICE COLD', w / 2, h * 0.3, 40, '#2ad0ff', { font: HEAVY, maxW: w - 60 }); neon(g, 'BEER', w / 2, h * 0.72, 46, '#ffe24a', { font: HEAVY, maxW: w - 60 }); });

// ---- row D: the billboard, the hotel blade, glass, glow, posters, small signs
cell('billboard', 0, 368, 768, 384, (g, w, h, r) => {
  const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#0e2a5a'); q.addColorStop(1, '#06142e'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f2c21a'; g.fillRect(0, h * 0.8, w, h * 0.2);
  // the lawyer: a head and shoulders in a suit
  const cx = w * 0.79; g.fillStyle = '#1a1c22'; g.beginPath(); g.moveTo(cx - 150, h * 0.8); g.quadraticCurveTo(cx - 140, h * 0.47, cx, h * 0.45); g.quadraticCurveTo(cx + 140, h * 0.47, cx + 150, h * 0.8); g.fill();
  g.fillStyle = '#f2f2f2'; g.beginPath(); g.moveTo(cx - 30, h * 0.47); g.lineTo(cx, h * 0.66); g.lineTo(cx + 30, h * 0.47); g.fill();
  g.fillStyle = '#b81c1c'; g.beginPath(); g.moveTo(cx - 9, h * 0.49); g.lineTo(cx + 9, h * 0.49); g.lineTo(cx + 12, h * 0.68); g.lineTo(cx, h * 0.74); g.lineTo(cx - 12, h * 0.68); g.fill();
  const sq = g.createRadialGradient(cx - 15, h * 0.27, 5, cx, h * 0.3, 70); sq.addColorStop(0, '#f0c8a0'); sq.addColorStop(1, '#a87050'); g.fillStyle = sq; g.beginPath(); g.ellipse(cx, h * 0.3, 52, 66, 0, 0, TAU); g.fill();
  g.fillStyle = '#3a2a1e'; g.beginPath(); g.ellipse(cx, h * 0.19, 54, 30, 0, PI, TAU); g.fill();
  g.fillStyle = '#2a1a12'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * 19, h * 0.29, 6, 4, 0, 0, TAU); g.fill(); }
  g.strokeStyle = '#6a3a2a'; g.lineWidth = 4; g.beginPath(); g.arc(cx, h * 0.33, 22, 0.3, PI - 0.3); g.stroke();
  txt(g, 'HURT IN A WRECK?', 36, h * 0.16, 64, '#f2c21a', { font: HEAVY, align: 'left', maxW: w * 0.6 });
  txt(g, 'DON\'T GET PUSHED AROUND.', 38, h * 0.34, 34, '#ffffff', { align: 'left', maxW: w * 0.58 });
  txt(g, 'BRUNO & BRUNO', 36, h * 0.53, 72, '#ffffff', { font: HEAVY, align: 'left', maxW: w * 0.6 });
  txt(g, 'INJURY LAWYERS · NO FEE UNLESS WE WIN', 38, h * 0.68, 22, '#9ab8e8', { align: 'left', maxW: w * 0.6 });
  txt(g, 'CALL 555-0199', w * 0.36, h * 0.9, 64, '#0e2a5a', { font: HEAVY, maxW: w * 0.68 });
  // weather: streaks, a peeling strip, a corner gone
  for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(20,16,10,${0.05 + r() * 0.1})`; g.fillRect(r() * w, 0, 2 + r() * 5, h * (0.2 + r() * 0.8)); }
  g.fillStyle = '#c8c0b0'; g.beginPath(); g.moveTo(w * 0.42, 0); g.lineTo(w * 0.5, 0); g.lineTo(w * 0.46, h * 0.12); g.lineTo(w * 0.43, h * 0.08); g.fill();
  g.fillStyle = '#8a8278'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.86); g.lineTo(w * 0.05, h); g.fill();
  g.strokeStyle = '#0a0a0a'; g.lineWidth = 6; g.strokeRect(0, 0, w, h);
});
cell('hotel', 768, 368, 96, 384, (g, w, h, r) => {
  const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, '#5a0a0e'); q.addColorStop(0.5, '#a8141c'); q.addColorStop(1, '#5a0a0e'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  'HOTEL'.split('').forEach((c, i) => txt(g, c, w / 2, 50 + i * 68, 64, '#fff6e0', { font: HEAVY, glow: '#ffe0a0', blur: 10 }));
  for (let i = 0; i < 26; i++) for (const x of [8, w - 8]) { g.fillStyle = (i * 7 + x) % 5 === 0 ? '#5a4a20' : '#ffe48a'; g.beginPath(); g.arc(x, 8 + i * (h - 16) / 25, 3.5, 0, TAU); g.fill(); }
  grime(g, w, h, r, 0.5);
});
cell('glass', 864, 368, 256, 256, (g, w, h, r) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 6; i++) { const x = r() * w * 1.4 - w * 0.2, q = g.createLinearGradient(x, 0, x + 60, 0); q.addColorStop(0, 'rgba(160,180,210,0)'); q.addColorStop(0.5, `rgba(160,180,210,${0.1 + r() * 0.15})`); q.addColorStop(1, 'rgba(160,180,210,0)'); g.save(); g.translate(x, 0); g.transform(1, 0, -0.5, 1, 0, 0); g.fillStyle = q; g.fillRect(-x, 0, w, h); g.restore(); }
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(200,200,190,${r() * 0.12})`; g.beginPath(); g.arc(r() * w, h * (0.5 + r() * 0.5), 1 + r() * 3, 0, TAU); g.fill(); }
  g.fillStyle = 'rgba(180,170,150,.12)'; g.fillRect(0, h * 0.85, w, h * 0.15);
});
cell('glow', 864, 624, 128, 128, (g, w, h) => { const q = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.25, 'rgba(255,255,255,.4)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
cell('shopdark', 992, 624, 128, 128, (g, w, h, r) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#141a24'); q.addColorStop(1, '#05070a'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(70,80,90,.35)'; for (let i = 0; i < 4; i++) { g.fillRect(8 + i * 30, 40, 20, 80); for (let j = 0; j < 4; j++) g.fillRect(6 + i * 30, 44 + j * 20, 24, 2); }
  g.fillStyle = 'rgba(40,220,80,.7)'; g.fillRect(w - 30, 12, 18, 7);
  g.save(); g.globalCompositeOperation = 'lighter'; const rq = g.createLinearGradient(0, 0, w, h); rq.addColorStop(0.3, 'rgba(90,110,150,0)'); rq.addColorStop(0.5, 'rgba(110,130,170,.2)'); rq.addColorStop(0.62, 'rgba(90,110,150,0)'); g.fillStyle = rq; g.fillRect(0, 0, w, h); g.restore();
});
cell('p0', 1120, 368, 160, 240, (g, w, h, r) => { paper(g, w, h, r, '#ee6a1a'); txt(g, 'THE', w / 2, 34, 26, '#111', { font: HEAVY }); txt(g, 'STATIC', w / 2, 72, 44, '#111', { font: HEAVY, maxW: w - 16 }); g.fillStyle = '#111'; g.beginPath(); g.arc(w / 2, 136, 34, 0, TAU); g.fill(); g.fillStyle = '#ee6a1a'; g.beginPath(); g.arc(w / 2, 136, 12, 0, TAU); g.fill(); txt(g, 'LIVE · FRI 13TH', w / 2, 190, 16, '#111', { maxW: w - 16 }); txt(g, 'THE CELLAR CLUB · $5', w / 2, 212, 12, '#111', { maxW: w - 16 }); age(g, w, h, r); });
cell('p1', 1280, 368, 160, 240, (g, w, h, r) => { paper(g, w, h, r, '#efe4c8'); g.fillStyle = '#b8141a'; g.fillRect(8, 8, w - 16, 60); txt(g, 'FIGHT', w / 2, 38, 40, '#efe4c8', { font: HEAVY }); txt(g, 'NIGHT', w / 2, 96, 40, '#111', { font: HEAVY }); txt(g, 'DIAZ', w / 2, 140, 26, '#b8141a', { font: HEAVY }); txt(g, 'vs', w / 2, 162, 14, '#111'); txt(g, 'KOWALSKI', w / 2, 184, 22, '#b8141a', { font: HEAVY, maxW: w - 20 }); txt(g, 'SAT · ST. JUDE GYM', w / 2, 214, 12, '#111'); age(g, w, h, r); });
cell('p2', 1440, 368, 160, 240, (g, w, h, r) => { paper(g, w, h, r, '#f2f2ea'); txt(g, 'LOST DOG', w / 2, 30, 30, '#111', { font: HEAVY, maxW: w - 16 }); g.fillStyle = '#6a6460'; g.fillRect(20, 52, w - 40, 90); g.fillStyle = '#2a2622'; g.beginPath(); g.ellipse(w / 2, 104, 34, 28, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(w / 2 - 26, 82, 10, 18, -0.5, 0, TAU); g.fill(); g.beginPath(); g.ellipse(w / 2 + 26, 82, 10, 18, 0.5, 0, TAU); g.fill(); txt(g, '"BRUNO"  REWARD', w / 2, 160, 15, '#111', { maxW: w - 16 }); for (let i = 0; i < 3; i++) g.fillRect(16, 178 + i * 10, w - 32, 3); for (let i = 0; i < 7; i++) { g.fillStyle = '#111'; g.save(); g.translate(14 + i * 20, h - 30); g.rotate(HP); txt(g, '555-0144', 0, 0, 8, '#111'); g.restore(); } age(g, w, h, r); });
cell('p3', 1600, 368, 160, 240, (g, w, h, r) => { paper(g, w, h, r, '#1a1a1a'); txt(g, 'REPENT', w / 2, 44, 40, '#e8e0c8', { font: SERIF, maxW: w - 16 }); txt(g, 'THE END', w / 2, 100, 24, '#c81e1e', { font: HEAVY }); txt(g, 'IS NEAR', w / 2, 128, 24, '#c81e1e', { font: HEAVY }); g.strokeStyle = '#e8e0c8'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 150); g.lineTo(w / 2, 210); g.moveTo(w / 2 - 18, 166); g.lineTo(w / 2 + 18, 166); g.stroke(); age(g, w, h, r, 0.6); });
cell('missing', 1760, 368, 160, 240, (g, w, h, r) => { paper(g, w, h, r, '#f4f4ee'); txt(g, 'MISSING', w / 2, 28, 34, '#c81e1e', { font: HEAVY, maxW: w - 16 }); const q = g.createLinearGradient(0, 50, 0, 150); q.addColorStop(0, '#9a9690'); q.addColorStop(1, '#4a4642'); g.fillStyle = q; g.fillRect(28, 48, w - 56, 104); g.fillStyle = '#2a2622'; g.beginPath(); g.ellipse(w / 2, 92, 22, 28, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(w / 2, 152, 40, 30, 0, PI, TAU); g.fill(); txt(g, 'KAYLA MORALES, 16', w / 2, 168, 13, '#111', { maxW: w - 16 }); txt(g, 'LAST SEEN 5TH & MAIN', w / 2, 186, 11, '#111', { weight: '', maxW: w - 16 }); txt(g, 'CALL 555-0117', w / 2, 210, 16, '#c81e1e', { maxW: w - 16 }); age(g, w, h, r, 0.8); });
cell('exit', 1920, 368, 128, 64, (g, w, h) => { g.fillStyle = '#1a0606'; g.fillRect(0, 0, w, h); txt(g, 'EXIT', w / 2, h / 2 + 2, 40, '#ff3a2a', { font: HEAVY, glow: '#ff2010', blur: 8 }); });
cell('oneway', 1920, 432, 128, 64, (g, w, h) => { g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f4f0'; g.fillRect(6, 14, w - 30, h - 28); g.beginPath(); g.moveTo(w - 24, 6); g.lineTo(w - 4, h / 2); g.lineTo(w - 24, h - 6); g.fill(); txt(g, 'ONE WAY', (w - 24) / 2 + 3, h / 2 + 1, 16, '#111', { font: HEAVY, maxW: w - 40 }); });
const AISLES = [['1', 'SNACKS · CANDY'], ['2', 'CANNED · DRY GOODS'], ['3', 'HOUSEHOLD'], ['4', 'AUTO · HARDWARE'], ['A', 'HAND TOOLS'], ['B', 'POWER TOOLS'], ['C', 'PAINT · SUNDRIES'], ['D', 'ELECTRICAL']];
AISLES.forEach(([n, s], i) => cell('a' + i, 1120 + (i % 4) * 224, 608 + (i >> 2) * 72, 224, 72, (g, w, h) => {
  g.fillStyle = i < 4 ? '#c81e24' : '#24603a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(6, 6, 54, h - 12);
  txt(g, n, 33, h / 2 + 2, 44, i < 4 ? '#c81e24' : '#24603a', { font: HEAVY }); txt(g, s, 66 + (w - 72) / 2, h / 2 + 1, 22, '#fff', { maxW: w - 80 });
}));

// ---- row E: graffiti, street signs, notices
function tag(g, w, h, r, s, fill, outline, o = {}) {
  g.save(); g.translate(w / 2, h / 2 + 6); g.rotate(o.rot ?? -0.06);
  const z = fitFont(g, s, o.size ?? 120, w * 0.92, { font: HEAVY }); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = z * 0.32; g.strokeStyle = '#0c0c0c'; g.strokeText(s, 6, 8);
  g.lineWidth = z * 0.2; g.strokeStyle = outline; g.strokeText(s, 0, 0);
  const q = g.createLinearGradient(0, -z / 2, 0, z / 2); q.addColorStop(0, fill[0]); q.addColorStop(1, fill[1]); g.fillStyle = q; g.fillText(s, 0, 0);
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.75)'; g.beginPath(); for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * w * 0.8, y = -z * 0.25; g.moveTo(x, y); g.lineTo(x + 8 + r() * 10, y - 4); } g.stroke();
  g.restore();
  g.strokeStyle = outline; for (let i = 0; i < 9; i++) { const x = w * (0.12 + r() * 0.76), y = h * (0.62 + r() * 0.12); g.lineWidth = 2 + r() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 2, y + 12 + r() * 40); g.stroke(); }
  if (o.crown) { g.strokeStyle = '#f2f2f2'; g.lineWidth = 4; g.beginPath(); g.moveTo(w * 0.7, h * 0.18); g.lineTo(w * 0.74, h * 0.06); g.lineTo(w * 0.78, h * 0.14); g.lineTo(w * 0.82, h * 0.04); g.lineTo(w * 0.86, h * 0.17); g.closePath(); g.stroke(); }
}
cell('g1', 0, 752, 384, 192, (g, w, h, r) => tag(g, w, h, r, 'RAZE', ['#ffe24a', '#ff6a1a'], '#2a50d8', { crown: true }));
cell('g2', 384, 752, 384, 192, (g, w, h, r) => tag(g, w, h, r, 'KR0ME', ['#e8e8f0', '#8a90a8'], '#c81e8a', { rot: 0.05 }));
cell('g3', 768, 752, 384, 192, (g, w, h, r) => {
  g.save(); g.strokeStyle = '#101010'; g.lineCap = 'round'; g.lineJoin = 'round';
  g.translate(20, 40); for (let pass = 0; pass < 2; pass++) { g.lineWidth = pass ? 4 : 9; g.strokeStyle = pass ? '#e8302a' : '#101010'; g.save(); font(g, 70, { font: SANS, style: 'italic' }); g.textBaseline = 'top'; g.strokeText('NO GODS', 0, 0); g.strokeText('NO MASTERS', 10, 72); g.restore(); }
  g.restore(); g.strokeStyle = '#101010'; for (let i = 0; i < 12; i++) { const x = 30 + r() * (w - 60), y = 80 + r() * 90; g.lineWidth = 2 + r() * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 10 + r() * 25); g.stroke(); }
});
cell('lease', 1152, 752, 192, 128, (g, w, h) => { g.fillStyle = '#f4f4ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#c81e1e'; g.fillRect(0, 0, w, 46); txt(g, 'FOR LEASE', w / 2, 24, 30, '#fff', { font: HEAVY, maxW: w - 16 }); txt(g, 'RETAIL · 1,800 SQ FT', w / 2, 66, 14, '#111', { maxW: w - 20 }); txt(g, '555-0160', w / 2, 98, 30, '#c81e1e', { font: HEAVY }); });
cell('noparking', 1344, 752, 96, 128, (g, w, h) => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c81e1e'; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8); g.lineWidth = 6; g.beginPath(); g.arc(w / 2, 40, 24, 0, TAU); g.stroke(); txt(g, 'P', w / 2, 41, 30, '#111', { font: HEAVY }); g.beginPath(); g.moveTo(w / 2 - 17, 23); g.lineTo(w / 2 + 17, 57); g.stroke(); txt(g, 'NO PARKING', w / 2, 82, 12, '#c81e1e', { maxW: w - 12 }); txt(g, 'ANY TIME', w / 2, 100, 12, '#c81e1e', { maxW: w - 12 }); });
cell('roadclosed', 1440, 752, 256, 128, (g, w, h) => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); for (let i = -4; i < 12; i++) { g.fillStyle = '#e8641c'; g.beginPath(); g.moveTo(i * 32, h); g.lineTo(i * 32 + 16, h); g.lineTo(i * 32 + 16 + 40, h - 34); g.lineTo(i * 32 + 40, h - 34); g.fill(); } g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h - 34); g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(3, 3, w - 6, h - 6); txt(g, 'ROAD CLOSED', w / 2, 46, 40, '#111', { font: HEAVY, maxW: w - 24 }); });
cell('mainst', 1696, 752, 352, 64, (g, w, h) => { g.fillStyle = '#1a6a3a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f0f0ea'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8); txt(g, 'MAIN ST', w / 2, h / 2 + 2, 40, '#f0f0ea', { maxW: w - 30 }); });
cell('fifth', 1696, 816, 352, 64, (g, w, h) => { g.fillStyle = '#1a6a3a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f0f0ea'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8); txt(g, '5TH AVE', w / 2, h / 2 + 2, 40, '#f0f0ea', { maxW: w - 30 }); });
cell('washprice', 1152, 880, 192, 144, (g, w, h) => { g.fillStyle = '#f2f2ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#1c4ea0'; g.fillRect(0, 0, w, 32); txt(g, 'PRICES', w / 2, 17, 22, '#fff', { font: HEAVY }); [['WASH (TOP LOAD)', '$3.50'], ['WASH (BIG LOAD)', '$5.75'], ['DRY  8 MIN', '25¢'], ['SOAP', '$1.00']].forEach(([a, b], i) => { txt(g, a, 10, 50 + i * 22, 13, '#111', { align: 'left', maxW: 120 }); txt(g, b, w - 10, 50 + i * 22, 14, '#c81e1e', { align: 'right' }); }); txt(g, 'NOT RESPONSIBLE FOR LOST ITEMS', w / 2, 134, 9, '#555', { maxW: w - 10 }); });
cell('loading', 1344, 880, 352, 96, (g, w, h) => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c81e1e'; g.lineWidth = 5; g.strokeRect(5, 5, w - 10, h - 10); txt(g, 'LOADING ZONE', w / 2, 34, 38, '#c81e1e', { font: HEAVY, maxW: w - 30 }); txt(g, 'NO PARKING · VIOLATORS TOWED', w / 2, 70, 18, '#111', { maxW: w - 30 }); });
cell('parking', 1696, 880, 160, 144, (g, w, h) => { g.fillStyle = '#1a4aa0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10); txt(g, 'P', 44, 62, 90, '#fff', { font: HEAVY }); txt(g, 'CUSTOMER', 110, 44, 14, '#fff', { maxW: 80 }); txt(g, 'PARKING', 110, 64, 14, '#fff', { maxW: 80 }); txt(g, 'ONLY', 110, 84, 14, '#fff'); txt(g, 'ALL OTHERS TOWED', w / 2, 124, 13, '#f2c21a', { maxW: w - 16 }); });
cell('norefunds', 1856, 880, 192, 144, (g, w, h, r) => { paper(g, w, h, r, '#f2eacc'); txt(g, 'NO REFUNDS', w / 2, 34, 28, '#111', { font: SANS, maxW: w - 20 }); txt(g, 'NO EXCEPTIONS', w / 2, 66, 22, '#c81e1e', { maxW: w - 20 }); txt(g, 'NO GUNS SOLD TO', w / 2, 100, 14, '#111', { weight: '', maxW: w - 20 }); txt(g, 'ANYBODY. DONT ASK.', w / 2, 118, 14, '#111', { weight: '', maxW: w - 20 }); age(g, w, h, r, 0.7); });
cell('hours', 0, 944, 256, 80, (g, w, h) => { neon(g, 'OPEN 24 HRS', w / 2, h / 2, 40, '#40ff70', { font: HEAVY, maxW: w - 30 }); });
cell('smokes', 256, 944, 256, 80, (g, w, h, r) => boxSign(g, w, h, r, ['#f2f2ea', '#c8c8be'], () => { txt(g, 'LOTTO', 70, h / 2, 34, '#1a7a2a', { font: HEAVY }); txt(g, 'SMOKES', 180, h / 2, 30, '#c81e1e', { font: HEAVY, maxW: 120 }); }));
cell('keys', 512, 944, 256, 80, (g, w, h) => { g.fillStyle = '#f2b705'; g.fillRect(0, 0, w, h); g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(3, 3, w - 6, h - 6); txt(g, 'KEYS CUT HERE', w / 2, h / 2 + 1, 30, '#111', { font: HEAVY, maxW: w - 24 }); });
cell('cash', 768, 944, 256, 80, (g, w, h, r) => { paper(g, w, h, r, '#f6e84a'); txt(g, '$ CASH FOR GOLD $', w / 2, h / 2, 26, '#111', { font: HEAVY, maxW: w - 24 }); age(g, w, h, r, 0.5); });
cell('sky', 1920, 496, 128, 256, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.45, 'rgba(40,34,48,.5)'); q.addColorStop(0.8, 'rgba(120,80,60,.9)'); q.addColorStop(1, 'rgba(150,100,70,1)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
cell('nodump', 1344, 976, 352, 48, (g, w, h) => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6); txt(g, 'NO DUMPING · $500 FINE', w / 2, h / 2 + 1, 22, '#111', { font: HEAVY, maxW: w - 24 }); });

let ATLAS_CANVAS = null;
function atlasCanvas() {
  if (ATLAS_CANVAS) return ATLAS_CANVAS;
  const c = document.createElement('canvas'); c.width = AW; c.height = AH; const g = c.getContext('2d');
  DRAW.forEach(([name, fn], i) => { const [x, y, w, h] = CELLS[name]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(g, w, h, rng(1000 + i * 77)); g.restore(); });
  return ATLAS_CANVAS = c;
}
// uv rectangle of a cell, pulled in a little so mipmaps don't bleed
function cellUV(name) { const [x, y, w, h] = CELLS[name]; return [(x + 2) / AW, 1 - (y + h - 2) / AH, (x + w - 2) / AW, 1 - (y + 2) / AH]; }

// which way a sign faces: right and up across it, and its normal
const FACES = { '+z': [[1, 0, 0], [0, 1, 0], [0, 0, 1]], '-z': [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], '+x': [[0, 0, -1], [0, 1, 0], [1, 0, 0]], '-x': [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], up: [[1, 0, 0], [0, 0, -1], [0, 1, 0]] };

// Build the three sign meshes once the kit has finished (so the baked light can be read).
// The kit's own meshes give us the three.js constructors, so this file imports nothing.
function buildFX(k, FX) {
  const m0 = k.group.children.find(o => o.isMesh && o.geometry?.attributes?.position);
  if (!m0) return;
  const Mesh = m0.constructor, Geo = m0.geometry.constructor, Attr = m0.geometry.attributes.position.constructor;
  const Mat = k.mat('decal').constructor, Tex = k.mat('decal').map.constructor;
  const tex = new Tex(atlasCanvas()); tex.colorSpace = 'srgb'; tex.anisotropy = 4;
  const mats = {
    glow: new Mat({ map: tex, vertexColors: true }),
    lit: new Mat({ map: tex, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    add: new Mat({ map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: 2, side: 2, fog: false }),
  };
  const amb = hexLin(k.amb[0]).map(v => v * k.amb[1]), L = [0, 0, 0], near = [];
  const stats = {};
  for (const [type, list] of Object.entries(FX)) {
    if (!list.length) continue;
    const P = [], U = [], C = [], I = [];
    for (const q of list) {
      let [R0, U0, N] = FACES[q.face]; const c = Math.cos(q.rot), s = Math.sin(q.rot);
      if (q.yaw !== undefined) { N = [-Math.sin(q.yaw), 0, -Math.cos(q.yaw)]; R0 = [Math.cos(q.yaw), 0, -Math.sin(q.yaw)]; U0 = [0, 1, 0]; }
      const ax = R0.map((v, i) => v * c + U0[i] * s), bx = R0.map((v, i) => -v * s + U0[i] * c);
      const [u0, v0, u1, v1] = cellUV(q.cell), tint = typeof q.tint === 'number' ? [q.tint, q.tint, q.tint] : q.tint;
      const nu = q.sub?.[0] ?? (type === 'lit' ? Math.max(1, Math.round(q.w / 0.8)) : 1), nv = q.sub?.[1] ?? (type === 'lit' ? Math.max(1, Math.round(q.h / 0.8)) : 1), base = P.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const fu = i / nu - 0.5, fv = j / nv - 0.5, x = q.x + ax[0] * fu * q.w + bx[0] * fv * q.h, y = q.y + ax[1] * fu * q.w + bx[1] * fv * q.h, z = q.z + ax[2] * fu * q.w + bx[2] * fv * q.h;
        P.push(x, y, z); U.push(q.flip ? u1 + (u0 - u1) * (i / nu) : u0 + (u1 - u0) * (i / nu), v0 + (v1 - v0) * (j / nv));
        if (type === 'lit') {
          const ao = k._ao(k._G, x, y, z, N[0], N[1], N[2], near); k._direct(x, y, z, N[0], N[1], N[2], L, ao);
          for (let e = 0; e < 3; e++) C.push(Math.min(1.8, amb[e] * ao + L[e]) * tint[e]);
        } else C.push(...tint);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * (nu + 1) + i, r = p + nu + 1; I.push(p, p + 1, r, p + 1, r + 1, r); }
    }
    const g = new Geo(); g.setAttribute('position', new Attr(P, 3)); g.setAttribute('uv', new Attr(U, 2)); g.setAttribute('color', new Attr(C, 3)); g.setIndex(I); g.computeBoundingSphere();
    const m = new Mesh(g, mats[type]); m.name = 'city:' + type; m.matrixAutoUpdate = false; m.renderOrder = type === 'add' ? 3 : type === 'lit' ? 1 : 0;
    k.group.add(m); stats[type] = I.length / 3;
  }
  if (k.stats) { k.stats.calls += Object.keys(stats).length; k.stats.worldTris += Object.values(stats).reduce((a, b) => a + b, 0); k.stats.fx = stats; }
}

// ------------------------------------------------------------------ what goes on the shelves
const MART_FOOD = { soup: 2, beans: 2, cereal: 6, flakes: 6, jar: 1, boxS: 1 };
const MART_HOUSE = { bleach: 1, motoroil: 1, spraycan: 1, magazine: 2, boxS: 2, cereal: 3, flakes: 3 };
const COOLER = { soda: 5, bottle: 5, jar: 1 };
const HAND = ['hammer', 'wrench', 'adjwrench', 'screwdriver', 'phillips', 'pliers', 'crowbar', 'tapemeasure', 'handsaw', 'mallet', 'socketset', 'utilityknife', 'file', 'clamp', 'level', 'paintbrush', 'sledge'];
const POWER = ['drill', 'impact', 'grinder', 'circsaw', 'jigsaw', 'recipsaw', 'nailgun', 'battery', 'charger'];
const PAINT = { paintcan: 1, paintquart: 5, spraycan: 4, paintbrush: 2, ducttape: 1, boxS: 1 };
const BIG = { boxM: 4, boxL: 2, cordreel: 1, worklight: 1, gascan: 1, bucket: 1 };
const PAWN = { tv: 2, radio: 3, clock: 2, frame: 3, lamp: 1, game1: 2, game2: 2, game3: 2, kettle: 1, fan: 1, lantern: 1, robot: 1, teddy: 1, bible: 1, book: 3, socketset: 1 };
const TOYS = { teddy: 2, bunny: 2, ragdoll: 1, toycar: 3, toytruck: 2, robot: 2, duck: 2, ball: 1, train: 1, drum: 1, jackbox: 2, game1: 1, game2: 1, game3: 1 };
const DINER = { plate: 2, mug: 2, soda: 1, bottle: 1, magazine: 1 };
const KITCHEN = { pot: 1, pan: 1, kettle: 1, plate: 1, jar: 3, soup: 2, beans: 2, boxS: 3, cereal: 2 };
const LAUNDRY = { detergent: 4, bleach: 3, magazine: 2, boxS: 1, mug: 1 };
const TRASH = { trashbag: 4, bottle: 2, boxS: 3, boxM: 2, magazine: 2, pipe: 1 };

export default {
  key: 'city', name: 'Downtown',
  blurb: 'Fifth and Main after midnight. A 24/7 mart, a diner, a pawn shop, a hardware store and the alley behind them.',
  half: 24, ceil: 10,
  bg: 0x0a0d16, fog: [0x0e1220, 20, 92],
  hemi: [0x8a96b8, 0x3a3028, 1.35], sun: [0xffc890, 0.7],
  verb: { secs: 1.6, wet: 0.22, damp: 0.45 }, amb: 'city',
  playerStart: [5, 4.2, 0],
  dummySpots: [[3.2, -2.0], [5.4, -2.6], [7.6, -1.6], [4.2, -5.4], [6.6, -6.2], [2.6, -8.0], [8.0, -8.6], [5.2, -10.4]],
  survivalSpots: [[-7.2, 3.4], [-18.6, 1.6], [-15.5, 11.0], [-5.6, 11.2], [-5.2, 18.4], [17.0, 4.4], [17.6, 13.6], [16.6, 18.4], [-9.6, -18.8], [5.0, -19.5], [-19.5, -8.6], [19.0, -8.4], [5.0, 18.0], [-6.0, -8.4]],
  shot: { pos: [10.4, 3.3, 7.4], look: [-4.5, 3.4, -11.0] },
  build(k) {
    const H = this.half, R = (a, b) => k.rand(a, b), FAR = 56, CEIL = this.ceil, IN = 3.2, WALLH = 3.45;
    k.amb = [0x56648a, 0.21]; k.itemRef = 0.5;
    const FX = { glow: [], lit: [], add: [] };
    { const box0 = k.det.box.bind(k.det); k.det.box = (s, t, w, h, d, o = {}) => box0(s, t, w, h, d, { b: 0, ...o }); }
    const fx = (type, cell, x, y, z, face, w, h, tint = 1, o = {}) => FX[type].push({ cell, x, y, z, face, w, h, tint, rot: o.rot ?? 0, sub: o.sub, flip: o.flip });
    for (const [x, z] of [...this.dummySpots, ...this.survivalSpots, this.playerStart]) k.reserve(x, z, 0.55);
    k.taken.push({ x0: 2.5, x1: 4.3, z0: -1.0, z1: 4.4, y0: 0, y1: 3, it: null });   // where the weapons table goes
    const inPlay = (x, z) => Math.abs(x) < H + 0.01 && Math.abs(z) < H + 0.01;

    // ------------------------------------------------ ground: roads, sidewalks (raised 15 cm), the alley, the lot
    // split anything that runs off the map: fine inside, coarse outside
    const split = (x0, z0, x1, z1, fn) => {
      const ix0 = Math.max(x0, -H), ix1 = Math.min(x1, H), iz0 = Math.max(z0, -H), iz1 = Math.min(z1, H);
      if (ix1 <= ix0 || iz1 <= iz0) { fn(x0, z0, x1, z1, false); return; }
      fn(ix0, iz0, ix1, iz1, true);
      if (x0 < ix0) fn(x0, z0, ix0, z1, false); if (x1 > ix1) fn(ix1, z0, x1, z1, false);
      if (z0 < iz0) fn(ix0, z0, ix1, iz0, false); if (z1 > iz1) fn(ix0, iz1, ix1, z1, false);
    };
    const ground = (x0, z0, x1, z1, mat, st = 0.5) => split(x0, z0, x1, z1, (a, b, c, d, inside) => k.floor(a, b, c, d, mat, { step: inside ? st : 2.2 }));
    const walk = (x0, z0, x1, z1) => split(x0, z0, x1, z1, (a, b, c, d, inside) => k.box(a, 0, b, c, 0.15, d, 'sidewalk', { faces: 'xXYzZ', step: inside ? 0.62 : 2.2, collide: inside, shadow: inside }));
    ground(-FAR, -13, FAR, -4, 'asphalt', 0.66);
    ground(1, -FAR, 9, -13, 'asphalt', 0.66); ground(1, -4, 9, FAR, 'asphalt', 0.66);
    walk(-FAR, -16.5, 1, -13); walk(-2.5, -FAR, 1, -16.5); walk(9, -16.5, FAR, -13); walk(9, -FAR, 12.5, -16.5);
    walk(-FAR, -4, 1, -0.5); walk(-2.5, -0.5, 1, 8.5); walk(-2.5, 13.5, 1, FAR);
    walk(9, -4, FAR, -0.5); walk(9, -0.5, 12.5, 10); walk(9, 16, 12.5, FAR);
    k.floor(-H, 8.5, 1, 13.5, 'concrete', { step: 0.5 });              // the alley
    k.floor(12.5, 9, H, H, 'asphalt', { step: 0.55 }); k.floor(9, 10, 12.5, 16, 'asphalt', { step: 0.55 });   // the lot and its driveway
    // painted lines (worn paint, in the prop atlas)
    const line = (x0, z0, x1, z1, col = WHITE) => { const a = Math.min(x0, x1), b = Math.min(z0, z1), w = Math.abs(x1 - x0), d = Math.abs(z1 - z0); k.rect('concrete', [a, 0.008, b], [w, 0, 0], [0, 0, d], [0, 1, 0], (x, y, z) => [x, -z], { step: Math.max(w, d) > 8 ? 2.5 : 4, tint: col }); };
    const WHITE = [1.12, 1.12, 1.06], YEL = [1.3, 0.92, 0.26];
    for (const [a, b] of [[-36, 0.6], [9.4, 36]]) for (const o of [-0.09, 0.09]) line(a, -8.5 + o - 0.05, b, -8.5 + o + 0.05, YEL);
    for (const [a, b] of [[-36, -16.9], [-4.1, 36]]) for (const o of [-0.09, 0.09]) line(5 + o - 0.05, a, 5 + o + 0.05, b, YEL);
    for (let x = -34; x < 34; x += 6) if (x < -3.5 || x > 12) { line(x, -6.27, x + 3, -6.17); line(x, -10.83, x + 3, -10.73); }
    // crosswalks: ladder stripes across each arm, stop bars behind them
    for (let z = -12.6; z < -4.3; z += 0.9) { line(-2.3, z, 0.7, z + 0.45); line(9.3, z, 12.3, z + 0.45); }
    for (let x = 1.4; x < 8.7; x += 0.9) { line(x, -16.2, x + 0.45, -13.3); line(x, -3.7, x + 0.45, -0.8); }
    line(-3.4, -8.4, -3.0, -4.2); line(13.0, -12.8, 13.4, -8.6); line(5.1, -17.4, 8.8, -17.0); line(1.2, 0.0, 4.9, 0.4);
    // the lot: stalls along the south wall, hatched loading bay at the roll-up door
    for (let x = 13.0; x <= 23.6; x += 2.8) line(x - 0.05, 18.2, x + 0.05, 23.6);
    for (let i = 0; i < 6; i++) line(19.8 + i * 0.55, 9.6, 20.0 + i * 0.55, 13.4, YEL);
    line(19.6, 13.4, 23.2, 13.5, YEL); line(19.6, 9.3, 19.7, 13.5, YEL); line(23.1, 9.3, 23.2, 13.5, YEL);
    // gutters, oil and stains
    for (const [x, z, w, h, r] of [[-12, -4.3, 14, 0.7, 0], [-12, -12.7, 14, 0.7, 0], [18, -4.3, 10, 0.7, 0], [18, -12.7, 10, 0.7, 0], [1.3, 6, 0.7, 12, 0], [8.7, 6, 0.7, 12, 0], [1.3, -20, 0.7, 7, 0], [8.7, -20, 0.7, 7, 0]]) k.decal('grime', x, 0, z, 'floor', w, h, r, 0.8);
    for (const [x, z, s, r] of [[-17, -11.8, 1.6, 0.3], [-11.6, -5.3, 1.3, 1.2], [3.0, 14.5, 1.4, 0.2], [7.8, 11, 1.2, 2.0], [14.6, 21, 1.6, 0.4], [20.2, 21.2, 1.5, 1.1], [17.4, 21.4, 1.4, 2.4], [16.5, -12, 1.2, 0.8], [5.5, -8.0, 1.8, 0.6]]) k.decal('oil', x, 0, z, 'floor', s, s * 0.7, r);
    for (const [x, z] of [[5.0, -8.6], [-9.5, -8.6], [5.0, 12.0], [17.5, 16.0], [-12, 11]]) k.decal('drain', x, 0, z, 'floor', 0.7, 0.7);
    for (const [x, z] of [[1.25, -5.0], [8.75, -3.2], [1.25, -14.8], [-16, -12.75], [16, -4.25]]) k.decal('drain', x, 0.0, z, 'floor', 0.45, 0.45);
    for (const [x, z, s] of [[-14, 11.2, 2.4], [-6.5, 10.4, 1.8], [-20, 12.4, 1.6], [3.4, -11.6, 2.2], [6.5, 6.5, 1.8], [-6, -6, 2.0], [16.5, 14.5, 2.5]]) k.decal('water', x, 0, z, 'floor', s, s * 0.7, R(0, 3), 0.8);
    k.decal('crack', -8, 0, -9.6, 'floor', 3.2, 1.0, 0.3); k.decal('crack', 15, 0, -7, 'floor', 2.6, 0.9, 2.2); k.decal('crack', 4, 0, 16, 'floor', 2.4, 0.9, 1.4); k.decal('crack', -16, 0, 10.4, 'floor', 2.8, 1, 0.1);
    k.decal('oldblood', -9.8, 0, 12.4, 'floor', 1.0, 0.8, 0.4); k.decal('mud', 11.0, 0, 13.0, 'floor', 1, 1, 1.2);

    // ------------------------------------------------ buildings: faces with windows, cornices; shadow boxes
    // tower: footprint, from y0 to y1, faces 'nsew' drawn; o.blank: faces without windows; o.from: { face: y0 }
    const tower = (x0, z0, x1, z1, y0, y1, faces, o = {}) => {
      const mat = o.mat ?? 'brick', fh = o.fh ?? 3.2;
      for (const f of faces) {
        const fy0 = o.from?.[f] ?? y0, dy = y1 - fy0; if (dy <= 0.05) continue;
        const along = f === 'n' || f === 's', L = along ? x1 - x0 : z1 - z0, c = { n: z0, s: z1, w: x0, e: x1 }[f], face = { n: '-z', s: '+z', w: '-x', e: '+x' }[f];
        const sgn = f === 'n' || f === 'w' ? -1 : 1, near = along ? inPlay((x0 + x1) / 2, c) || inPlay(x0 + 1, c) || inPlay(x1 - 1, c) : inPlay(c, (z0 + z1) / 2) || inPlay(c, z0 + 1) || inPlay(c, z1 - 1);
        const st = near ? 1.6 : 3.4;
        if (along) k.rect(mat, [x0, fy0, c], [L, 0, 0], [0, dy, 0], [0, 0, sgn], f === 's' ? (x, y) => [x, y] : (x, y) => [-x, y], { step: st });
        else k.rect(mat, [c, fy0, z0], [0, 0, L], [0, dy, 0], [sgn, 0, 0], f === 'e' ? (x, y, z) => [-z, y] : (x, y, z) => [z, y], { step: st });
        const P = (t, y, out = 0) => along ? [x0 + t, y, c + sgn * out] : [c + sgn * out, y, z0 + t];
        // cornice, and a band at the first floor line
        if (!o.noCornice) {
          const corn = (out, y0c, y1c, ext) => { const [ax, , az] = P(-ext, 0, 0), [bx, , bz] = P(L + ext, 0, out); k.box(Math.min(ax, bx), y0c, Math.min(az, bz), Math.max(ax, bx), y1c, Math.max(az, bz), 'concrete', { collide: false, shadow: false, step: near ? 2 : 4, tint: o.trimK ?? 0.62, faces: 'yY' + (along ? (sgn > 0 ? 'Z' : 'z') + 'xX' : (sgn > 0 ? 'X' : 'x') + 'zZ') }); };
          corn(0.32, y1 - 0.5, y1, 0.15); corn(0.14, y1 - 0.7, y1 - 0.56, 0.05);
        }
        if (o.blank?.includes(f)) continue;
        const sp = o.sp ?? 2.3, ww = o.ww ?? 1.05, wh = o.wh ?? 1.6, n = Math.max(1, Math.floor((L - 1.2) / sp)), t0 = (L - (n - 1) * sp) / 2, nf = Math.floor((y1 - fy0 - 0.8) / fh);
        for (let fl = 0; fl < nf; fl++) for (let i = 0; i < n; i++) {
          if (k.r() < (o.skip ?? 0.04)) continue;
          const yb = fy0 + fl * fh + 0.95, lit = k.r() < (o.lit ?? 0.3), [wx, wy, wz] = P(t0 + i * sp, yb + wh / 2, 0.02);
          const v = lit ? Math.floor(k.r() * 8) : 8 + Math.floor(k.r() * 8);
          fx('glow', 'w' + v, wx, wy, wz, face, ww, wh, lit ? R(0.75, 1.15) : (v === 12 || v === 13 ? 0.22 : R(0.5, 0.8)));
          if (near) {
            if (fl === 0) { const [sx, , sz] = P(t0 + i * sp, 0, 0.07); k.det.box('concrete', 0x9a9284, along ? ww + 0.18 : 0.14, 0.07, along ? 0.14 : ww + 0.18, { x: sx, y: yb - 0.04, z: sz }); }
            if (k.r() < (o.ac ?? 0.08)) { const [ax, , az] = P(t0 + i * sp + (k.r() - 0.5) * 0.3, 0, 0.22); k.det.box({ all: 'paint', pz: 'grille', nz: 'grille', px: 'grille', nx: 'grille' }, 0xc8c4b8, along ? 0.62 : 0.44, 0.4, along ? 0.44 : 0.62, { x: ax, y: yb + 0.2, z: az, b: 0.02 }); if (lit) k.decal('rustdrip', ...P(t0 + i * sp, yb - 0.5, 0.005), face, 0.4, 0.8); }
          }
        }
      }
      if (o.solid) { k.solid(x0, 0, z0, x1, Math.min(y1, 6), z1); if (y1 > 6) k.shade(x0, 6, z0, x1, y1, z1); }
      else k.shade(x0, y0, z0, x1, y1, z1);
    };
    // a closed ground-floor shop on a solid building: dark window, or a roll-down shutter, a door, a sign band
    const deadFront = (f, c, a, b, o = {}) => {
      const along = f === 'n' || f === 's', sgn = f === 'n' || f === 'w' ? -1 : 1, face = { n: '-z', s: '+z', w: '-x', e: '+x' }[f], m = (a + b) / 2, L = b - a;
      const P = (t, y, out) => along ? [t, y, c + sgn * out] : [c + sgn * out, y, t];
      if (o.shutter) {
        const [x, , z] = P(m, 0, 0.03); k.rect('corrugated', along ? [a + 0.2, 0.15, z] : [x, 0.15, a + 0.2], along ? [L - 0.4, 0, 0] : [0, 0, L - 0.4], [0, 2.75, 0], along ? [0, 0, sgn] : [sgn, 0, 0], along ? (xx, y) => [xx * sgn, -y] : (xx, y, zz) => [-zz * sgn, -y], { step: 0.7, tint: o.tint ?? 1 });
        const [hx, , hz] = P(m, 0, 0.12); k.det.box('paint', 0x5a5a58, along ? L - 0.3 : 0.22, 0.32, along ? 0.22 : L - 0.3, { x: hx, y: 3.05, z: hz, b: 0.02 });
      } else {
        const [x, , z] = P(m, 0, 0.03); fx('glow', 'shopdark', x, 1.6, z, face, L - 0.5, 2.3, R(0.5, 0.8));
        for (const t of [a + 0.2, b - 0.2]) { const [px, , pz] = P(t, 0, 0.06); k.det.box('steel', 0x2a2c30, along ? 0.08 : 0.1, 2.5, along ? 0.1 : 0.08, { x: px, y: 1.45, z: pz }); }
        const [kx, , kz] = P(m, 0, 0.08); k.det.box('brick', 0xffffff, along ? L - 0.3 : 0.14, 0.4, along ? 0.14 : L - 0.3, { x: kx, y: 0.35, z: kz }); k.det.box('steel', 0x2a2c30, along ? L - 0.3 : 0.12, 0.08, along ? 0.12 : L - 0.3, { x: kx, y: 2.75, z: kz });
      }
      if (o.sign) { const [sx, , sz] = P(m + (o.signOff ?? 0), 0, o.add ? 0.06 : 0.16); if (!o.add) k.det.box('paint', 0x1a1a1a, along ? o.sw + 0.1 : 0.2, o.sh + 0.1, along ? 0.2 : o.sw + 0.1, { x: sx - (along ? 0 : sgn * 0.08), y: o.sy ?? 3.2, z: sz - (along ? sgn * 0.08 : 0) }); fx(o.add ? 'add' : 'glow', o.sign, sx + (along ? 0 : sgn * 0.03), o.sy ?? 3.2, sz + (along ? sgn * 0.03 : 0), face, o.sw, o.sh, o.st ?? 1.2); }
    };

    // ------------------------------------------------ interiors: shop walls with real openings
    const win = (a, b, h = 2.75) => ({ a, b, h, win: true }), door = (a, b, h = 2.3) => ({ a, b, h });
    // a wall along x (z = c) or z (x = c), s0..s1, openings in world coords; inSide +1: the room is on the + side
    const shopWall = (alongX, c, s0, s1, ops, inMat, outMat, inSide, o = {}) => {
      const t = 0.25, doors = ops.map(d => ({ at: (d.a + d.b) / 2 - s0, w: d.b - d.a, h: d.h, trim: false }));
      const [mA, mB] = inSide > 0 ? [inMat, outMat] : [outMat, inMat];
      if (alongX) k.wall(s0, c, s1, c, WALLH, mA, { matB: mB, t, doors }); else k.wall(c, s0, c, s1, WALLH, mA, { matB: mB, t, doors });
      const out = -inSide;
      for (const d of ops) {
        const m = (d.a + d.b) / 2, L = d.b - d.a, at = (s, y, off = 0) => alongX ? [s, y, c + out * off] : [c + out * off, y, s];
        const bx = (skin, tint, l, h, th, s, y, off = 0) => { const [x, yy, z] = at(s, y, off); k.det.box(skin, tint, alongX ? l : th, h, alongX ? th : l, { x, y: yy, z }); };
        if (d.win) {
          // knee wall, glass, aluminium frame, mullions
          if (alongX) k.box(d.a, 0, c - t / 2, d.b, 0.5, c + t / 2, outMat, { faces: 'YzZ', step: 0.4 }); else k.box(c - t / 2, 0, d.a, c + t / 2, 0.5, d.b, outMat, { faces: 'YxX', step: 0.4 });
          if (alongX) k.solid(d.a, 0.5, c - 0.04, d.b, d.h, c + 0.04, { shadow: false }); else k.solid(c - 0.04, 0.5, d.a, c + 0.04, d.h, d.b, { shadow: false });
          const [gx, gy, gz] = at(m, (0.5 + d.h) / 2, 0); fx('add', 'glass', gx, gy, gz, alongX ? '+z' : '+x', L, d.h - 0.5, o.glass ?? 0.32);
          bx('steel', 0x34363a, L, 0.06, 0.1, m, 0.53); bx('steel', 0x34363a, L, 0.08, 0.1, m, d.h - 0.04);
          const nm = Math.max(1, Math.round(L / 1.4)); for (let i = 0; i <= nm; i++) bx('steel', 0x34363a, 0.06, d.h - 0.5, 0.1, d.a + 0.03 + i * (L - 0.06) / nm, (0.5 + d.h) / 2);
          if (o.bars) for (let s = d.a + 0.1; s < d.b; s += 0.13) bx('iron', 0x2a2a2a, 0.018, d.h - 0.6, 0.018, s, (0.5 + d.h) / 2, 0.16);
          if (o.bars) for (const y of [0.7, d.h - 0.2]) bx('iron', 0x2a2a2a, L, 0.03, 0.03, m, y, 0.16);
        } else {
          for (const s of [d.a + 0.03, d.b - 0.03]) bx('steel', 0x34363a, 0.06, d.h, 0.12, s, d.h / 2);
          bx('steel', 0x34363a, L, 0.08, 0.12, m, d.h - 0.04);
          // a real door (doors.js), shut: glass in an aluminium frame on a shop front, plain steel at the back (a pair if it's wide)
          if (L <= 2.1 && d.h <= 2.6) {
            const st = o.leaf === false ? 'steel' : 'glass', tn = o.leaf === false ? 0x5a5e64 : 0x8a8e94, base = alongX ? 0 : -HP, hh = d.h - 0.08;
            const [x0, , z0] = at(d.a + 0.065, 0), [x1, , z1] = at(d.b - 0.065, 0);
            if (L > 1.3) { const lw = (L - 0.13) / 2 - 0.006; k.door({ x: x0, z: z0, w: lw, h: hh, base, style: st, tint: tn, both: true }); k.door({ x: x1, z: z1, w: lw, h: hh, base: base + PI, style: st, tint: tn, both: true }); }
            else k.door({ x: x0, z: z0, w: L - 0.14, h: hh, base, style: st, tint: tn, both: true });
          }
        }
      }
    };
    const ceiling = (x0, z0, x1, z1, mat = 'drywall') => k.box(x0, IN, z0, x1, WALLH, z1, mat, { faces: 'y', collide: false, shadow: true, step: 0.7 });
    // a flush fluorescent troffer and its light
    const troffer = (x, z, o = {}) => {
      const ax = o.along === 'z'; k.det.box('paint', 0xd8d8d0, ax ? 0.66 : 1.26, 0.03, ax ? 1.26 : 0.66, { x, y: IN - 0.015, z, b: 0 });
      if (o.on !== false) { k.det.box('plain', o.col ?? 0xf2f6ff, ax ? 0.56 : 1.16, 0.01, ax ? 1.16 : 0.56, { x, y: IN - 0.032, z, b: 0, glow: o.flicker ? 1.1 : 2.4 }); k.lamp(x, IN - 0.25, z, o.col ?? 0xeef4ff, o.power ?? 2.6, o.radius ?? 7.5); }
      else k.det.box('plain', 0x7a7c80, ax ? 0.56 : 1.16, 0.01, ax ? 1.16 : 0.56, { x, y: IN - 0.032, z, b: 0 });
    };
    // a level to stock that isn't a prop (a counter top, a cooler shelf)
    const level = (x0, x1, z0, z1, y, rot = 0, clear = 0.5) => ({ levels: [{ y, x0, x1, z0, z1, clear, rot }] });
    // recolour the last thing placed: every vertex whose colour passes test gets col (keeping its shading)
    const recolor = (fn, test, col) => { const B = k.bucket('props'), n0 = B.n, r = fn(); const C2 = hexLin(col); for (let i = n0; i < B.n; i++) { const c = [B.C[i * 3], B.C[i * 3 + 1], B.C[i * 3 + 2]], s = test(c); if (s) for (let e = 0; e < 3; e++) B.C[i * 3 + e] = C2[e] * s; } return r; };
    const SEDAN = c => { const r = c[0]; if (r < 0.02 || r > 0.16) return 0; const g = c[1] / r, b = c[2] / r; return g > 0.08 && g < 0.18 && b > 0.06 && b < 0.15 ? r / 0.1441 : 0; };
    const VAN = c => { const r = c[0]; if (r < 0.2) return 0; const g = c[1] / r, b = c[2] / r; return Math.abs(g - 0.98) < 0.012 && Math.abs(b - 0.923) < 0.015 ? r / 0.807 : 0; };
    const SHELF = c => { const r = c[0]; if (r < 0.05 || r > 0.3) return 0; const g = c[1] / r, b = c[2] / r; return g > 1.05 && g < 1.18 && b > 1.2 && b < 1.36 ? r / 0.195 : 0; };
    const pallet = (x, y, z, rot = 0) => {
      const c = Math.cos(rot), s = Math.sin(rot), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
      for (let i = 0; i < 7; i++) { const [px, pz] = at(0, -0.45 + i * 0.15); k.det.box('oldwood', 0xd8ccb8, 1.2, 0.02, 0.1, { x: px, y: y + 0.134, z: pz, ry: rot }); }
      for (const lz of [-0.45, 0, 0.45]) { const [px, pz] = at(0, lz); k.det.box('oldwood', 0xb8ac98, 1.2, 0.11, 0.1, { x: px, y: y + 0.068, z: pz, ry: rot }); }
      const hx = 0.6 * Math.abs(c) + 0.5 * Math.abs(s), hz = 0.6 * Math.abs(s) + 0.5 * Math.abs(c); k.solid(x - hx, y, z - hz, x + hx, y + 0.144, z + hz);
      return { levels: [{ y: y + 0.144, x0: x - hx + 0.06, x1: x + hx - 0.06, z0: z - hz + 0.06, z1: z + hz - 0.06, clear: 1.1, rot }] };
    };
    const car = (x, z, rot, col, o = {}) => recolor(() => k.place('sedan', x, 0, z, rot), SEDAN, col);
    const van = (x, z, rot, col) => recolor(() => k.place('van', x, 0, z, rot), VAN, col);
    const shelf = (x, z, rot, col = 0xd8d6cc) => recolor(() => k.place('metalshelf', x, 0, z, rot, { back: true }), SHELF, col);

    // ================================================= THE 24/7 MART (south-west corner)
    k.ceil = IN;
    k.floor(-13, -0.5, -2.5, 8.5, 'tile', { step: 0.45 });
    shopWall(true, -0.5, -13.125, -2.375, [win(-12.4, -8.8), win(-8.3, -5.5), door(-4.9, -3.4)], 'paintedBlock', 'brick', 1);
    shopWall(false, -2.5, -0.375, 8.375, [win(0.2, 3.6), win(4.2, 5.8)], 'paintedBlock', 'brick', -1);
    shopWall(true, 8.5, -13.125, -2.375, [door(-11.7, -10.75)], 'paintedBlock', 'brick', -1, { leaf: false });
    k.wall(-13, -0.375, -13, 8.375, WALLH, 'paintedBlock', { matB: 'paintedBlock', t: 0.25 });
    k.wall(-12.875, 5.8, -8.4, 5.8, WALLH, 'drywall', { matB: 'paintedBlock', t: 0.15, doors: [{ at: 2.675, w: 1.0 }] });
    k.wall(-8.4, 5.725, -8.4, 8.375, WALLH, 'paintedBlock', { matB: 'drywall', t: 0.15 });
    ceiling(-12.875, -0.375, -2.625, 8.375);
    for (const x of [-11.2, -7.4, -4.4]) for (const z of [1.0, 3.6]) troffer(x, z, { power: 2.4 });
    troffer(-5.6, 6.6, { power: 2.4 }); troffer(-10.6, 7.1, { power: 1.6, flicker: true, col: 0xe0f0e8 });
    // gondolas: shelving back to back in two runs, end caps facing the front
    const gond = (cx, z0, n, mid) => { for (let i = 0; i < n; i++) { const z = z0 + 0.61 + i * 1.22; for (const s of [1, -1]) { const sh = shelf(cx, z, s > 0 ? HP : -HP); k.fillShelf(sh, { boxM: 3, boxS: 1 }, 0.85, { levels: [0] }); k.fillShelf(sh, mid, 0.8, { levels: [1, 2] }); k.fillShelf(sh, { cereal: 3, flakes: 3, magazine: 1 }, 0.75, { levels: [3] }); k.fillShelf(sh, { boxM: 2, boxL: 1 }, 0.5, { levels: [4] }); } } };
    gond(-9.0, 1.9, 3, MART_FOOD); gond(-6.0, 1.9, 3, { ...MART_FOOD, ...MART_HOUSE });
    for (const [x, z] of [[-9.0, 1.65], [-6.0, 1.65]]) { const e = shelf(x, z - 0.23, PI, 0xc81e24); k.fillShelf(e, { soda: 2, cereal: 3, flakes: 3, boxM: 1 }, 0.5); }
    // wall shelves on the west wall, pantry and motor stuff
    for (const z of [2.5, 3.72, 4.94]) { const s = shelf(-12.875, z, HP); k.fillShelf(s, { motoroil: 1, bleach: 1, detergent: 1, boxS: 3, magazine: 2, spraycan: 1, ducttape: 1, jar: 1, cereal: 3, flakes: 2 }, 0.5); }
    // hanging aisle signs
    for (const [x, i] of [[-10.5, 0], [-7.5, 1], [-4.6, 2]]) { k.det.box('paint', 0x2a2a2a, 0.01, 0.9, 0.01, { x, y: 2.75, z: 3.6 }); fx('lit', 'a' + i, x, 2.2, 3.6 - 0.005, '-z', 1.3, 0.42, 1.1); fx('lit', 'a' + i, x, 2.2, 3.6 + 0.005, '+z', 1.3, 0.42, 1.1); }
    // open coolers along the back: lit back panels, shelves stocked with drinks
    for (let i = 0; i < 3; i++) {
      const x0 = -8.2 + i * 1.38, x1 = x0 + 1.34, cx = (x0 + x1) / 2;
      k.det.box('plain', 0xf0f6ff, 1.26, 1.9, 0.02, { x: cx, y: 1.2, z: 8.3, glow: 1.3 });
      for (const sx of [x0 + 0.02, x1 - 0.02]) k.det.box('enamel', 0x2a2c30, 0.04, 2.3, 1.36, { x: sx, y: 1.15, z: 7.69, b: 0.01 });
      k.det.box('enamel', 0x2a2c30, 1.36, 0.26, 1.36, { x: cx, y: 2.17, z: 7.69, b: 0.01 }); k.det.box('enamel', 0x2a2c30, 1.36, 0.3, 1.36, { x: cx, y: 0.15, z: 7.69, b: 0.01 });
      k.det.box('plain', 0xffffff, 1.28, 0.06, 0.04, { x: cx, y: 2.02, z: 7.04, glow: 2 });
      k.solid(x0, 0, 8.22, x1, 2.3, 8.375); k.solid(x0, 2.04, 7.0, x1, 2.3, 8.375); k.solid(x0, 0, 7.0, x1, 0.3, 8.375); for (const sx of [x0, x1 - 0.04]) k.solid(sx, 0, 7.0, sx + 0.04, 2.3, 8.375);
      for (const [j, y] of [0.72, 1.16, 1.6].entries()) { k.det.box('steel', 0xb8bcc0, 1.26, 0.02, 1.1, { x: cx, y, z: 7.65 }); k.solid(x0 + 0.04, y - 0.01, 7.1, x1 - 0.04, y + 0.01, 8.2, { shadow: false }); k.fillShelf(level(x0 + 0.06, x1 - 0.06, 7.12, 8.18, y + 0.01, PI, 0.4), j === 2 ? { boxS: 2, cereal: 1 } : COOLER, j === 2 ? 0.6 : 0.4); }
      k.fillShelf(level(x0 + 0.06, x1 - 0.06, 7.12, 8.18, 0.31, PI, 0.38), { boxS: 3 }, 0.8);
      k.lamp(cx, 1.4, 7.5, 0xe8f4ff, 0.8, 3);
    }
    fx('add', 'icecold', -6.13, 2.62, 6.98, '-z', 1.7, 0.5, 1.0);
    // the counter: register, lotto, smokes behind it
    k.det.box('wood2', 0x8a6a4a, 0.65, 1.0, 2.4, { x: -10.9, y: 0.5, z: 0.95, b: 0.01 }); k.det.box('plastic', 0x2a2a2a, 0.75, 0.04, 2.5, { x: -10.9, y: 1.02, z: 0.95, b: 0.01 }); k.solid(-11.25, 0, -0.3, -10.55, 1.04, 2.2);
    k.det.box('plastic', 0x1a1a1a, 0.36, 0.14, 0.32, { x: -11.0, y: 1.11, z: 0.2, b: 0.02 }); k.det.box('plastic', 0x1a1a1a, 0.34, 0.24, 0.06, { x: -11.05, y: 1.3, z: 0.3, rx: -0.3, b: 0.01 }); k.det.box('plain', 0x6ad08a, 0.28, 0.18, 0.01, { x: -11.02, y: 1.31, z: 0.33, rx: -0.3, glow: 1.4 });
    k.fillShelf(level(-11.15, -10.65, 0.6, 2.1, 1.04, -HP, 0.5), { magazine: 2, soda: 1, mug: 1, battery: 1, ducttape: 1, bottle: 1 }, 0.8);
    { const s = k.place('woodshelf', -12.875, 0, 0.9, HP, { back: true }); k.fillShelf(s, { bottle: 4, jar: 2, soda: 2, battery: 2, ducttape: 1, spraycan: 1 }, 0.9); }
    fx('glow', 'smokes', -12.84, 2.45, 0.9, '+x', 1.4, 0.44, 0.9); fx('add', 'atm', -3.0, 1.75, 8.1, '-z', 0.9, 0.45, 0.6);
    k.place('stool', -11.9, 0, 1.7, 0.4);
    // ATM machine and an ice chest by the front, a freezer by the east window
    k.det.box('paint', 0x3a4250, 0.75, 1.55, 0.6, { x: -3.15, y: 0.78, z: 7.8, b: 0.02 }); k.det.box('plain', 0x6ab0ff, 0.34, 0.26, 0.01, { x: -3.15, y: 1.25, z: 7.49, glow: 1.6 }); k.solid(-3.55, 0, 7.48, -2.75, 1.55, 8.375);
    k.place('freezer', -3.4, 0, 4.6, -HP, { back: false });
    k.fillShelf(k.place('cardtable', -3.5, 0, 1.4, 0), { magazine: 3, cereal: 1, soda: 2 }, 0.9);
    // the stock room behind
    for (const z of [6.55, 7.77]) { const s = shelf(-12.875, z, HP, 0x8a9098); k.fillShelf(s, { boxS: 1, boxM: 4, boxL: 1, beans: 1 }, 0.6); }
    k.pile('boxM', -8.95, 7.85, 3, 0.1); k.pile('boxS', -8.9, 6.3, 3, -0.2); k.place('bucket', -10.0, 0, 8.0, 0); k.scatter(-12.3, 6.0, -9.4, 7.4, { boxS: 2, mug: 1, magazine: 1, extinguisher: 1 }, 4, { pad: 0.2 });
    troffer(-12.0, 0.0 + 6.6, { on: false });
    k.decal('grime', -7.5, 0, 0.6, 'floor', 3, 1.5); k.decal('mud', -4.2, 0, 0.4, 'floor', 0.9, 0.9, 0.1); k.decal('water', -6.4, 0, 5.8, 'floor', 1.6, 1.1, 0.3);
    k.decal('oldblood', -10.2, 0, 1.4, 'floor', 0.9, 0.7, 1.0);

    // ================================================= THE LAUNDROMAT (west of the mart)
    k.floor(-23.8, -0.5, -13, 8.5, 'linoleum', { step: 0.45 });
    shopWall(true, -0.5, -23.925, -13.125, [win(-23.3, -20.4), win(-20.0, -17.1), door(-16.5, -14.9)], 'paintedBlock', 'brick', 1);
    k.wall(-23.8, -0.375, -23.8, 8.375, WALLH, 'paintedBlock', { matB: 'brick', t: 0.25 });
    shopWall(true, 8.5, -23.925, -13.125, [door(-15.4, -14.45)], 'paintedBlock', 'brick', -1, { leaf: false });
    ceiling(-23.675, -0.375, -13.125, 8.375);
    for (const x of [-21.6, -17.8, -14.6]) for (const z of [1.6, 5.2]) troffer(x, z, { power: 2.2, on: !(x === -21.6 && z === 5.2), col: 0xf0fff6 });
    for (let i = 0; i < 8; i++) k.place('dryer', -23.675, 0, 1.2 + i * 0.74, HP, { back: true });
    for (let i = 0; i < 6; i++) { const x = -21.2 + i * 0.74; k.place('washer', x, 0, 4.3, PI, { back: true }); k.place('washer', x, 0, 4.3, 0, { back: true }); }
    k.det.box('enamel', 0xc8ccd0, 5.3, 0.26, 0.12, { x: -19.4, y: 1.2, z: 4.3 }); k.det.box('steel', 0xb8bcc0, 5.3, 0.02, 0.3, { x: -19.4, y: 1.34, z: 4.3 });   // the soap shelf along the washers
    for (const z of [1.4, 7.2]) { const t = k.place('table', -14.0, 0, z, HP); k.fillShelf(t, LAUNDRY, 0.45); }
    k.fillShelf(k.place('woodshelf', -16.6, 0, 8.375, PI, { back: true }), { detergent: 2, bleach: 2, boxS: 3, bin: 1, magazine: 1 }, 0.6);
    for (const x of [-22.0, -21.2, -18.3]) k.place('chair', x, 0, -0.05, PI + R(-0.2, 0.2));
    k.det.box('paint', 0x8a2a2a, 0.8, 1.8, 0.7, { x: -13.65, y: 0.9, z: 3.6, b: 0.02 }); k.det.box('plain', 0xfff0c0, 0.5, 0.9, 0.01, { x: -14.06, y: 1.2, z: 3.6, ry: HP, glow: 1.3 }); k.solid(-14.05, 0, 3.25, -13.125, 1.8, 3.95);   // change / soap machine
    fx('lit', 'washprice', -13.14, 1.9, 5.6, '-x', 0.6, 0.45, 1.1); fx('lit', 'p1', -23.66, 1.6, 7.9, '+x', 0.4, 0.6, 1.0);
    k.scatter(-21.2, 5.4, -15.0, 7.9, { bin: 2, detergent: 1, magazine: 2, boxS: 1, sleepingbag: 1 }, 5, { pad: 0.05 });
    k.scatter(-21.2, 0.2, -15.0, 3.2, { bin: 1, magazine: 2, mug: 1 }, 3, { pad: 0.1 });
    k.decal('water', -19.5, 0, 3.0, 'floor', 2.0, 1.4, 0.2); k.decal('grime', -19, 0, 0.5, 'floor', 4, 1.2); k.decal('drain', -18.2, 0, 6.2, 'floor', 0.4, 0.4);

    // ================================================= THE HARDWARE STORE (south-east corner)
    k.floor(12.5, -0.5, 23.8, 9, 'concrete', { step: 0.45 });
    shopWall(true, -0.5, 12.375, 23.925, [door(13.3, 15.0), win(15.6, 19.6), win(20.2, 23.3)], 'paintedBlock', 'brick', 1);
    shopWall(false, 12.5, -0.375, 8.875, [win(0.3, 4.4)], 'paintedBlock', 'brick', 1);
    shopWall(true, 9, 12.375, 23.925, [door(13.4, 14.35), door(19.8, 22.8, 2.9)], 'paintedBlock', 'brick', -1, { leaf: false });
    k.wall(23.8, -0.375, 23.8, 8.875, WALLH, 'brick', { matB: 'paintedBlock', t: 0.25 });
    ceiling(12.625, -0.375, 23.675, 8.875);
    for (const x of [14.2, 17.3, 20.4]) for (const z of [1.8, 4.6, 7.4]) troffer(x, z, { along: 'z', power: 2.2, on: !(x === 20.4 && z === 7.4) });
    // gondolas of hand tools and power tools
    const hwGond = (cx, z0, n, top, mid, hi) => { for (let i = 0; i < n; i++) { const z = z0 + 0.61 + i * 1.22; for (const s of [1, -1]) { const sh = shelf(cx, z, s > 0 ? HP : -HP, 0xe0621e); k.fillShelf(sh, BIG, 0.6, { levels: [0] }); k.fillShelf(sh, mid, 0.5, { levels: [2] }); k.fillShelf(sh, hi, 0.45, { levels: [1] }); k.fillShelf(sh, { boxM: 2, boxS: 1 }, 0.5, { levels: [3] }); k.fillShelf(sh, top, 0.4, { levels: [4] }); } } };
    hwGond(15.6, 2.6, 3, { boxM: 3, boxL: 1 }, HAND, { boxS: 3, tapemeasure: 1, utilityknife: 1, paintbrush: 1, file: 1 }); hwGond(18.6, 2.6, 3, { boxM: 3, cordreel: 1 }, POWER, { battery: 2, charger: 1, boxS: 3, ducttape: 1 });
    for (const [x, i] of [[15.6, 4], [18.6, 5], [22.0, 6]]) { k.det.box('paint', 0x2a2a2a, 0.01, 0.9, 0.01, { x, y: 2.75, z: 4.7 }); fx('lit', 'a' + i, x, 2.2, 4.7 - 0.005, '-z', 1.3, 0.42, 1.1); fx('lit', 'a' + i, x, 2.2, 4.7 + 0.005, '+z', 1.3, 0.42, 1.1); }
    // paint wall on the east side
    for (const z of [2.4, 3.62, 4.84]) { const s = shelf(23.675, z, -HP, 0xe0621e); k.fillShelf(s, { paintcan: 2, bucket: 1, boxM: 3 }, 0.55, { levels: [0] }); k.fillShelf(s, PAINT, 0.55, { levels: [1, 2] }); k.fillShelf(s, { boxS: 3, paintquart: 1 }, 0.45, { levels: [3] }); }
    // workbench displays with pegboard on the west wall: power tools out to try
    for (const z of [5.3, 7.5]) { const b = k.place('workbench', 12.625, 0, z, HP, { back: true }); k.fillShelf(b, [...POWER, 'worklight', 'tapemeasure'], 0.5, { levels: [0] }); k.fillShelf(b, { toolbox: 1, socketset: 1, boxM: 2 }, 0.6, { levels: [1] }); }
    // the counter with the key machine
    k.det.box('wood', 0xc8a070, 2.8, 1.0, 0.65, { x: 21.6, y: 0.5, z: 1.4, b: 0.01 }); k.det.box('plastic', 0x3a3a3a, 2.9, 0.04, 0.75, { x: 21.6, y: 1.02, z: 1.4, b: 0.01 }); k.solid(20.2, 0, 1.05, 23.0, 1.04, 1.75);
    k.det.box('steel', 0x6a7078, 0.4, 0.3, 0.3, { x: 22.6, y: 1.19, z: 1.4, b: 0.02 }); k.det.box('plastic', 0x1a1a1a, 0.36, 0.14, 0.32, { x: 21.0, y: 1.11, z: 1.45, b: 0.02 });
    k.fillShelf(level(20.3, 22.3, 1.1, 1.7, 1.04, PI, 0.5), { tapemeasure: 2, utilityknife: 2, ducttape: 1, battery: 2, mug: 1, screwdriver: 1, paintbrush: 1 }, 0.6);
    fx('lit', 'keys', 21.6, 0.6, 1.76, '+z', 1.3, 0.4, 1.0);
    k.place('stool', 21.2, 0, 0.5, 0.3);
    // centre display: stacked paint, buckets, shop vacs, a pallet of bags
    { const p = pallet(21.3, 0, 4.2, 0.05); k.pile('boxM', 21.0, 4.0, 3, 0.05); k.pile('boxM', 21.6, 4.4, 2, -0.1); }
    { const p = pallet(21.3, 0, 6.4, -0.04); k.fillShelf(p, { shopvac: 1, cordreel: 2, gascan: 1, propane: 1, toolbox: 1 }, 1.0); }
    // ladders against the back wall (static), the back stock area
    for (const x of [16.6, 17.2]) { for (const s of [-0.22, 0.22]) k.det.box('paint', 0xc8c4b8, 0.05, 2.6, 0.03, { x: x + s, y: 1.25, z: 8.7, rx: -0.12 }); for (let i = 0; i < 7; i++) k.det.box('paint', 0xc8c4b8, 0.44, 0.03, 0.06, { x, y: 0.3 + i * 0.32, z: 8.75 - (0.3 + i * 0.32) * 0.12 + 0.13, b: 0 }); }
    k.solid(16.2, 0, 8.4, 17.6, 2.5, 8.875);
    k.pile('boxL', 13.2, 8.4, 2, 0.05); k.pile('boxM', 14.0 + 1.1, 8.4, 3, -0.1); k.pile('boxM', 18.8, 8.4, 2, 0.1);
    k.scatter(13.0, 0.0, 15.2, 4.0, { bucket: 1, gascan: 1, sledge: 1, crowbar: 1, pipe: 2 }, 4, { pad: 0.08 });
    fx('glow', 'exit', 21.3, 3.0, 8.86, '-z', 0.5, 0.25, 1.4); k.decal('oil', 21.3, 0, 8.0, 'floor', 1.2, 0.8, 0.5); k.decal('grime', 18, 0, 0.3, 'floor', 6, 1.4); k.decal('mud', 21.4, 0, 8.6, 'floor', 1.4, 1, 0.2);

    // ================================================= THE PAWN SHOP (south of the alley, front on Main St)
    k.floor(-12, 13.5, -2.5, 23.8, 'woodFloor', { step: 0.45 });
    shopWall(true, 13.5, -12.125, -2.375, [door(-11.2, -10.25)], 'paneling', 'brick', 1, { leaf: false });
    shopWall(false, -2.5, 13.625, 23.675, [win(14.1, 16.1), door(16.6, 18.1), win(18.6, 22.9)], 'paneling', 'brick', -1, { bars: true });
    k.wall(-12.125, 23.8, -2.375, 23.8, WALLH, 'brick', { matB: 'paneling', t: 0.25 });
    k.wall(-12, 13.625, -12, 23.675, WALLH, 'paneling', { matB: 'brick', t: 0.25 });
    ceiling(-11.875, 13.625, -2.625, 23.675);
    for (const [x, z] of [[-9.6, 15.6], [-5.6, 15.6], [-9.6, 19.6], [-5.6, 19.6], [-7.6, 22.4]]) troffer(x, z, { power: 2.3, col: 0xfff2d8, flicker: x === -5.6 && z === 15.6 });
    // glass display cases in an L, lit inside, stuff on top
    const showcase = (x0, z0, x1, z1) => {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
      k.det.box('wood2', 0xa07850, w, 0.55, d, { x: cx, y: 0.275, z: cz, b: 0.01 });
      k.det.box('fabric', 0x3a1418, w - 0.06, 0.02, d - 0.06, { x: cx, y: 0.56, z: cz });
      k.det.box('plain', 0xfff0d0, w - 0.06, 0.015, 0.03, { x: cx, y: 0.96, z: z0 + 0.05, glow: 2.2 });
      // what's under the glass: rings, watches, a revolver, chains
      const L2 = Math.max(w, d), ax = w > d;
      for (let t = 0.15; t < L2 - 0.1; t += 0.22) { const px = ax ? x0 + t : cx + (k.r() - 0.5) * 0.25, pz = ax ? cz + (k.r() - 0.5) * 0.25 : z0 + t, gold = k.r() < 0.6, pick = k.r();
        if (pick < 0.4) k.det.torus('chrome', gold ? 0xe8c060 : 0xe0e4e8, 0.016, 0.004, { rx: HP, x: px, y: 0.575, z: pz, ts: 8, rs: 3 });
        else if (pick < 0.75) { k.det.cyl('chrome', gold ? 0xe8c060 : 0xd0d4d8, 0.02, 0.008, { x: px, y: 0.57, z: pz, seg: 8 }); k.det.box('rubber', 0x1a1a1a, 0.018, 0.004, 0.12, { x: px, y: 0.572, z: pz, ry: k.r() * 3 }); }
        else if (pick < 0.85) { k.det.box('iron', 0x2a2a2c, 0.2, 0.025, 0.03, { x: px, y: 0.585, z: pz, ry: k.r() * 3 }); k.det.box('wood2', 0x6a4028, 0.05, 0.025, 0.1, { x: px + 0.08, y: 0.585, z: pz + 0.03, ry: 0.4 }); }
        else k.det.tube('chrome', 0xe8c060, [[px - 0.06, 0.572, pz], [px, 0.572, pz + 0.05], [px + 0.06, 0.572, pz], [px, 0.572, pz - 0.04]], 0.003, { seg: 3, n: 8 }); }
      for (const [f, ox, oz, ww] of ax ? [['+z', 0, d / 2, w], ['-z', 0, -d / 2, w]] : [['+x', w / 2, 0, d], ['-x', -w / 2, 0, d]]) fx('add', 'glass', cx + ox, 0.78, cz + oz, f, ww, 0.42, 0.35);
      fx('add', 'glass', cx, 0.995, cz, 'up', w, d, 0.25);
      for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) k.det.box('steel', 0xb8bcc0, 0.02, 0.44, 0.02, { x: px, y: 0.78, z: pz });
      k.det.box('steel', 0xb8bcc0, w + 0.02, 0.02, 0.02, { x: cx, y: 1.0, z: z0 }); k.det.box('steel', 0xb8bcc0, w + 0.02, 0.02, 0.02, { x: cx, y: 1.0, z: z1 }); k.det.box('steel', 0xb8bcc0, 0.02, 0.02, d, { x: x0, y: 1.0, z: cz }); k.det.box('steel', 0xb8bcc0, 0.02, 0.02, d, { x: x1, y: 1.0, z: cz });
      k.solid(x0, 0, z0, x1, 1.0, z1); k.lamp(cx, 0.7, cz, 0xfff0d0, 0.35, 2);
      return level(x0 + 0.05, x1 - 0.05, z0 + 0.05, z1 - 0.05, 1.0, w > d ? 0 : HP, 0.6);
    };
    k.fillShelf(showcase(-7.6, 14.6, -7.0, 20.0), { clock: 1, radio: 1, lamp: 1, frame: 1, game1: 1, drill: 1, mug: 1 }, 0.7);
    k.fillShelf(showcase(-11.6, 20.0, -7.0, 20.6), { clock: 1, frame: 1, radio: 1, jackbox: 1, robot: 1, lantern: 1 }, 0.7);
    // behind the cases: wall shelves full of other people's things
    for (const z of [14.6, 16.2, 17.8]) k.fillShelf(k.place('woodshelf', -11.875, 0, z, HP, { back: true }), PAWN, 0.4);
    { const b = k.place('workbench', -9.0, 0, 23.675, PI, { back: true }); k.fillShelf(b, [...POWER, ...HAND, 'toolbox'], 0.5, { levels: [0] }); k.fillShelf(b, { toolbox: 1, boxM: 2, gascan: 1 }, 0.6, { levels: [1] }); }
    k.fillShelf(k.place('metalshelf', -6.2, 0, 23.675, PI, { back: true }), { tv: 1, radio: 2, fan: 1, clock: 1, boxM: 2 }, 0.6);
    k.fillShelf(k.place('metalshelf', -4.95, 0, 23.675, PI, { back: true }), { toolbox: 1, socketset: 1, circsaw: 1, grinder: 1, nailgun: 1, recipsaw: 1, drill: 1, boxM: 2 }, 0.45);
    const guitar = (x, y, z, col, rot) => {
      const body = [[0, -0.24], [0.15, -0.22], [0.19, -0.1], [0.13, 0.0], [0.15, 0.12], [0.1, 0.2], [0, 0.22], [-0.1, 0.2], [-0.15, 0.12], [-0.13, 0.0], [-0.19, -0.1], [-0.15, -0.22]];
      k.det.ext('wood2', col, body.map(([a, b]) => [a, b, 0.06]), 0.08, { x, y, z: z + 0.05, rz: rot, bevel: 0.01 });
      k.det.box('wood2', 0x3a2414, 0.05, 0.48, 0.025, { x: x - Math.sin(rot) * 0.44, y: y + Math.cos(rot) * 0.44, z: z + 0.08, rz: rot });
      k.det.box('wood2', 0x1a1a1a, 0.08, 0.16, 0.02, { x: x - Math.sin(rot) * 0.74, y: y + Math.cos(rot) * 0.74, z: z + 0.08, rz: rot });
      k.det.cyl('plastic', 0x0a0a0a, 0.045, 0.004, { rx: HP, x, y: y + 0.05, z: z + 0.092, seg: 10 });
      k.det.box('steel', 0x8a8a8a, 0.08, 0.02, 0.01, { x, y: y - 0.12, z: z + 0.095, rz: rot });
    };
    guitar(-9.6, 1.8, 13.625, 0xc87a3a, 0.05); guitar(-8.7, 1.85, 13.625, 0xa01818, -0.04); guitar(-7.8, 1.8, 13.625, 0x2a2a2a, 0.02); guitar(-6.9, 1.82, 13.625, 0xe8d8b0, -0.06);
    for (const x of [-9.6, -8.7, -7.8, -6.9]) k.det.box('steel', 0x3a3a3a, 0.08, 0.04, 0.12, { x, y: 2.62, z: 13.69 });
    fx('add', 'wegold', -5.2, 2.5, 13.64, '+z', 1.0, 0.5, 0.8);
    // customer side: bikes, a toy bin, guitars-that-aren't: amps and TVs on the floor
    k.place('bike', -3.5, 0, 21.6, HP + 0.08);
    k.fillShelf(k.place('cardtable', -5.0, 0, 15.0, 0.05), TOYS, 0.8);
    k.scatter(-6.6, 20.9, -3.0, 23.4, { tv: 1, fan: 1, boxS: 1, tyre: 1, toolbox: 1 }, 4, { pad: 0.08 });
    k.det.box('iron', 0x2a2c2e, 0.8, 1.2, 0.7, { x: -11.3, y: 0.6, z: 22.9, b: 0.03 }); k.det.box('chrome', 0xd8c890, 0.12, 0.12, 0.02, { x: -11.3, y: 0.75, z: 22.54, b: 0.01 }); k.solid(-11.7, 0, 22.55, -10.9, 1.2, 23.675);   // the safe
    fx('lit', 'norefunds', -11.86, 2.3, 20.4, '+x', 0.62, 0.46, 1.0); fx('lit', 'cash', -2.66, 2.95, 17.35, '-x', 1.0, 0.31, 1.0);
    fx('add', 'wegold', -2.7, 2.2, 20.75, '+x', 1.0, 0.5, 0.9);
    k.decal('grime', -5, 0, 17.4, 'floor', 2.5, 2.5); k.decal('mud', -3.6, 0, 17.4, 'floor', 0.9, 0.9, 1.6);

    // ================================================= ROSIE'S DINER (north side of 5th Ave)
    k.floor(-15, -23.8, -2.5, -16.5, 'tile', { step: 0.45 });
    shopWall(true, -16.5, -15.125, -2.375, [win(-14.6, -12.1), win(-11.7, -9.2), win(-8.8, -7.1), door(-6.7, -5.1), win(-4.7, -2.9)], 'tile', 'brick', -1);
    shopWall(false, -2.5, -23.675, -16.625, [win(-21.0, -17.2)], 'tile', 'brick', -1);
    k.wall(-15.125, -23.8, -2.375, -23.8, WALLH, 'tile', { matB: 'brick', t: 0.25 });
    k.wall(-15, -23.675, -15, -16.625, WALLH, 'tile', { matB: 'brick', t: 0.25 });
    ceiling(-14.875, -23.675, -2.625, -16.625);
    // booths along the front windows: red vinyl benches, a table each
    for (const x of [-13.35, -10.45, -7.95]) {
      for (const s of [-1, 1]) { const bx = x + s * 0.78; k.det.box('vinyl', 0xa8161a, 0.5, 0.45, 1.3, { x: bx, y: 0.225, z: -17.45, b: 0.04 }); k.det.box('vinyl', 0xa8161a, 0.16, 0.7, 1.3, { x: bx + s * 0.25, y: 0.75, z: -17.45, b: 0.05 }); k.det.box('chrome', 0xffffff, 0.52, 0.04, 1.32, { x: bx, y: 0.06, z: -17.45, b: 0.01 }); k.solid(bx - 0.25 - (s > 0 ? 0 : 0.08), 0, -18.1, bx + 0.25 + (s > 0 ? 0.08 : 0), 0.45, -16.8); k.solid(bx + s * 0.25 - 0.08, 0, -18.1, bx + s * 0.25 + 0.08, 1.1, -16.8); }
      const t = k.place('table', x, 0, -17.5, HP); k.fillShelf(t, DINER, 0.5);
      k.det.box('chrome', 0xffffff, 0.04, 0.5, 0.04, { x, y: 2.9, z: -17.5 }); k.det.lathe('plain', 0xfff0d0, [[0, -0.12], [0.18, -0.12], [0.16, -0.06], [0.05, 0], [0, 0]], { seg: 12, x, y: 2.72, z: -17.5, glow: 2.2 });
      k.lamp(x, 2.4, -17.5, 0xffd8a8, 1.6, 5); k.halo(x, 2.6, -17.5, 0xffd0a0, 0.35);
    }
    // the counter and stools, the kitchen behind
    k.det.box('enamel', 0xd8d4c8, 9.2, 1.0, 0.6, { x: -10.2, y: 0.5, z: -20.6, b: 0.02 }); k.det.box('chrome', 0xffffff, 9.3, 0.06, 0.06, { x: -10.2, y: 0.12, z: -20.3, b: 0.01 });
    k.det.box('plastic', 0xd83a3a, 9.3, 0.05, 0.72, { x: -10.2, y: 1.03, z: -20.6, b: 0.015 }); k.solid(-14.85, 0, -20.95, -5.55, 1.05, -20.25);
    for (let i = 0; i < 9; i++) { const x = -14.2 + i * 1.0; k.det.cyl('chrome', 0xffffff, 0.03, 0.62, { x, z: -19.85, seg: 6 }); k.det.cyl('vinyl', 0xa8161a, 0.19, 0.09, { x, y: 0.62, z: -19.85, seg: 12 }); k.solid(x - 0.18, 0, -20.03, x + 0.18, 0.7, -19.67); }
    k.fillShelf(level(-14.7, -5.7, -20.85, -20.35, 1.055, PI, 0.5), { ...DINER, magazine: 1, jar: 1 }, 0.4);
    // the TV at the end of the counter, angled at the booths
    k.place('tv', -14.25, 1.055, -20.6, 0.35);
    // pie case, coffee machine
    k.det.box('glass', 0xa8b8c0, 0.8, 0.45, 0.45, { x: -6.3, y: 1.28, z: -20.6, b: 0.01 }); k.det.box('plain', 0xffe0b0, 0.7, 0.02, 0.35, { x: -6.3, y: 1.12, z: -20.6, glow: 1.0 });
    k.det.box('steel', 0xc0c4c8, 2.4, 0.9, 0.7, { x: -12.0, y: 0.45, z: -23.3, b: 0.02 });   // flat-top
    k.det.box('iron', 0x2a2a2a, 2.3, 0.03, 0.6, { x: -12.0, y: 0.915, z: -23.3 }); k.det.box('plain', 0xff7a30, 2.0, 0.01, 0.4, { x: -12.0, y: 0.92, z: -23.3, glow: 0.5 });
    k.det.box('galv', 0xd0d4d8, 2.8, 0.6, 1.0, { x: -12.0, y: 2.6, z: -23.2, b: 0.02 }); k.solid(-13.2, 0, -23.675, -10.8, 0.93, -22.95);
    k.det.box('steel', 0xc0c4c8, 2.6, 0.9, 0.7, { x: -8.6, y: 0.45, z: -23.3, b: 0.02 }); k.solid(-9.9, 0, -23.675, -7.3, 0.9, -22.95);
    k.fillShelf(level(-9.8, -7.4, -23.6, -23.0, 0.9, 0, 0.8), KITCHEN, 0.55);
    k.place('fridge', -6.3, 0, -23.675, 0, { back: true }); k.place('freezer', -4.4, 0, -23.675, 0, { back: true });
    k.fillShelf(k.place('metalshelf', -14.875, 0, -22.6, HP, { back: true }), KITCHEN, 0.45);
    fx('glow', 'menu', -10.6, 2.6, -23.66, '+z', 3.2, 0.94, 1.0);
    for (const x of [-12.5, -8.5]) troffer(x, -22.4, { power: 2.0, col: 0xfff4e0 }); troffer(-4.0, -19.2, { power: 1.8, col: 0xfff4e0 });
    for (const x of [-13.5, -10.5, -7.5]) { k.det.cyl('chrome', 0xffffff, 0.006, 0.6, { x, y: 2.6, z: -20.6, seg: 4 }); k.det.lathe('plain', 0xfff0d0, [[0, -0.1], [0.12, -0.1], [0.1, 0], [0, 0.02]], { seg: 10, x, y: 2.5, z: -20.6, glow: 2.4 }); k.lamp(x, 2.3, -20.6, 0xffe0b0, 1.3, 4.5); }
    k.scatter(-14.6, -19.9, -6.0, -18.2, { chair: 0, magazine: 1, mug: 1, bottle: 1 }, 2, { pad: 0.2 });
    k.decal('grime', -9, 0, -22.5, 'floor', 6, 1.6); k.decal('oil', -12.0, 0, -22.7, 'floor', 1.2, 0.6, 0.1); k.decal('grime', -6.0, 0, -18.5, 'floor', 1.2, 0.9, 1.2);
    k.ceil = CEIL;

    // ------------------------------------------------ shop facades: upper floors and signs
    // mart: four storeys, a water tower on the roof
    tower(-13.125, -0.625, -2.375, 8.625, WALLH, 14.0, 'nesw', { lit: 0.35, from: { w: 10.8 }, blank: 'w' });
    k.det.box('paint', 0x1a1a1a, 5.4, 1.0, 0.24, { x: -8.2, y: 3.0, z: -0.74, b: 0.02 }); fx('glow', 'mart', -8.2, 3.0, -0.87, '-z', 5.2, 1.3 * 0.62, 1.15);
    k.det.box('paint', 0x1a1a1a, 0.24, 0.9, 4.0, { x: -2.25, y: 3.0, z: 3.6, b: 0.02 }); fx('glow', 'mart', -2.12, 3.0, 3.6, '+x', 3.8, 0.74, 1.1);
    fx('add', 'hours', -4.15, 2.55, -0.66, '-z', 1.3, 0.4, 1.0); fx('add', 'open', -6.9, 2.3, -0.65, '-z', 0.8, 0.4, 1.0);
    fx('lit', 'p0', -2.36, 1.3, 7.6, '+x', 0.55, 0.82, 1.0); fx('lit', 'missing', -2.36, 1.4, 6.85, '+x', 0.5, 0.75, 1.0); fx('lit', 'p2', -2.36, 1.25, 6.2, '+x', 0.48, 0.72, 1.0);
    k.lamp(-8.2, 3.2, -1.6, 0xff6a6a, 1.2, 5); k.lamp(-1.6, 3.2, 3.6, 0xff6a6a, 0.8, 4);
    // water tower
    { const x = -6.4, z = 4.6, y = 14.0; for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.det.box('iron', 0x3a3a3a, 0.12, 2.2, 0.12, { x: x + sx * 1.0, y: y + 1.1, z: z + sz * 1.0 }); k.det.box('iron', 0x3a3a3a, 2.4, 0.12, 2.4, { x, y: y + 2.2, z }); k.det.lathe('oldwood', 0x8a7a68, [[0, 0], [1.4, 0], [1.42, 2.6], [1.5, 2.65], [0.2, 3.5], [0, 3.55]], { seg: 16, x, y: y + 2.26, z }); for (const h of [0.5, 1.3, 2.1]) k.det.torus('iron', 0x2a2a2a, 1.43, 0.025, { rx: HP, x, y: y + 2.26 + h, z, ts: 20, rs: 4 }); }
    // laundromat: three storeys, fire escape at the back
    tower(-23.925, -0.625, -13.125, 8.625, WALLH, 10.8, 'ns', { lit: 0.3 });
    k.det.box('paint', 0x1a1a1a, 5.2, 0.95, 0.24, { x: -19.0, y: 3.0, z: -0.74, b: 0.02 }); fx('glow', 'laundro', -19.0, 3.0, -0.87, '-z', 5.0, 1.25 * 0.62, 1.1);
    fx('add', 'open', -15.7, 2.45, -0.66, '-z', 0.8, 0.4, 1.0); k.lamp(-19, 3.1, -1.6, 0xd8e8ff, 1.0, 5);
    // awning over the laundromat windows
    awning(-23.3, -16.9, -0.625, 0x1c4ea0);
    function awning(a, b, z, col) { const L = b - a; k.det.box('canvas', col, L, 0.05, 1.1, { x: (a + b) / 2, y: 2.95, z: z - 0.5, rx: -0.35, b: 0.01 }); k.det.box('canvas', col, L, 0.25, 0.03, { x: (a + b) / 2, y: 2.66, z: z - 1.03, b: 0.005 }); for (const x of [a + 0.1, b - 0.1]) k.det.box('iron', 0x2a2a2a, 0.03, 0.03, 1.1, { x, y: 2.8, z: z - 0.52, rx: -0.35 }); k.shade(a, 2.6, z - 1.05, b, 3.2, z - 0.05); }
    // hardware: two storeys, brick, a painted sign
    tower(12.375, -0.625, 23.925, 9.125, WALLH, 7.6, 'nws', { lit: 0.2, trim: 0x7a6a58 });
    k.det.box('paint', 0x1a1a1a, 6.4, 1.0, 0.24, { x: 18.6, y: 3.0, z: -0.74, b: 0.02 }); fx('glow', 'hardware', 18.6, 3.0, -0.87, '-z', 6.2, 1.5 * 0.62, 1.1);
    k.det.box('paint', 0x1a1a1a, 0.24, 0.8, 3.6, { x: 12.25, y: 3.0, z: 2.4, b: 0.02 }); fx('glow', 'hardware', 12.12, 3.0, 2.4, '-x', 3.4, 0.66, 1.0);
    fx('add', 'open', 14.2, 2.55, -0.66, '-z', 0.7, 0.35, 1.0); k.lamp(18.6, 3.2, -1.6, 0xd0ffd8, 0.9, 5);
    fx('lit', 'p1', 12.36, 1.4, 6.0, '-x', 0.5, 0.75, 1.0); fx('lit', 'lease', 12.36, 1.6, 7.5, '-x', 0.6, 0.4, 1.0);
    // pawn: three storeys
    tower(-12.125, 13.375, -2.375, 23.925, WALLH, 10.6, 'ne', { lit: 0.25, from: {} });
    k.det.box('paint', 0x1a1a1a, 0.2, 0.9, 5.0, { x: -2.2, y: 3.0, z: 18.6, b: 0.02 }); fx('add', 'pawn', -2.06, 3.05, 18.6, '+x', 4.6, 1.15, 1.2);
    k.lamp(-1.2, 3.0, 18.6, 0xffb040, 1.6, 6);
    // diner: two storeys under a billboard
    tower(-15.125, -23.925, -2.375, -16.375, WALLH, 7.8, 'se', { lit: 0.3, trim: 0x6a6258 });
    fx('add', 'diner', -9.4, 3.1, -16.33, '+z', 5.0, 1.25, 1.25); fx('add', 'open', -5.9, 2.5, -16.34, '+z', 0.8, 0.4, 1.0);
    k.lamp(-9.4, 3.0, -15.4, 0xff4a8a, 1.6, 6);
    // a chrome band along the diner front
    k.det.box('chrome', 0xffffff, 12.8, 0.12, 0.06, { x: -8.75, y: 2.95, z: -16.33 }); k.det.box('chrome', 0xffffff, 0.06, 0.12, 7.3, { x: -2.33, y: 2.95, z: -20.15 });
    // the billboard on the diner roof, facing the intersection
    { const x = -7.6, z = -19.4, y = 7.8; for (const sx of [-2.6, 2.6]) { k.det.box('iron', 0x2a2c2e, 0.2, 5.6, 0.2, { x: x + sx, y: y + 2.8, z }); k.det.box('iron', 0x2a2c2e, 0.12, 4.2, 0.12, { x: x + sx, y: y + 2.1, z: z - 1.2, rx: 0.3 }); }
      k.det.box('iron', 0x22262a, 8.4, 4.4, 0.25, { x, y: y + 5.3, z: z - 0.05, b: 0.02 }); fx('glow', 'billboard', x, y + 5.3, z + 0.09, '+z', 8.0, 4.0, 0.95);
      k.det.box('tread', 0x5a5a5a, 8.4, 0.05, 0.8, { x, y: y + 3.0, z: z + 0.45 });
      for (const sx of [-3, 0, 3]) { k.det.box('iron', 0x2a2c2e, 0.05, 0.05, 1.0, { x: x + sx, y: y + 7.7, z: z + 0.5 }); k.det.box('paint', 0x3a3a3a, 0.3, 0.16, 0.2, { x: x + sx, y: y + 7.62, z: z + 1.0, rx: 0.6 }); k.det.box('plain', 0xfff0d0, 0.24, 0.02, 0.14, { x: x + sx, y: y + 7.52, z: z + 1.04, rx: 0.6, glow: 3 }); k.halo(x + sx, y + 7.5, z + 1.05, 0xffe8c0, 0.4); } }

    // ------------------------------------------------ solid buildings round the edges, and the city beyond
    // north side of 5th Ave, west: a liquor store with its shutter down, still lit up
    tower(-30, -30, -15.125, -16.375, 0, 13.2, 'se', { solid: true, lit: 0.3, from: { s: WALLH, e: 7.8 }, blank: 'e' });
    k.rect('brick', [-30, 0, -16.375], [14.875, 0, 0], [0, WALLH, 0], [0, 0, 1], (x, y) => [x, y], { step: 0.6 });
    deadFront('s', -16.375, -23.8, -17.6, { shutter: true, sign: 'liquor', sw: 3.6, sh: 1.2, add: true, sy: 3.1 });
    deadFront('s', -16.375, -17.2, -15.6, {});
    k.lamp(-20.7, 3.0, -15.6, 0xff5a20, 1.4, 6);
    fx('lit', 'g1', -21.0, 1.4, -16.33, '+z', 2.8, 1.4, 1.0); fx('lit', 'p3', -16.8, 1.4, -16.34, '+z', 0.55, 0.82, 1.0); fx('lit', 'p0', -16.2, 1.5, -16.345, '+z', 0.55, 0.82, 1.0);
    // north side, east of Main: The Anchor bar and the old hotel
    tower(12.375, -30, 18, -16.375, 0, 11.0, 'sw', { solid: true, lit: 0.3, from: { s: WALLH, w: WALLH } });
    k.rect('brick', [12.375, 0, -16.375], [5.625, 0, 0], [0, WALLH, 0], [0, 0, 1], (x, y) => [x, y], { step: 0.6 });
    k.rect('brick', [12.375, 0, -30], [0, 0, 13.625], [0, WALLH, 0], [-1, 0, 0], (x, y, z) => [z, y], { step: 0.6 });
    deadFront('s', -16.375, 12.8, 16.2, { sign: 'anchor', sw: 3.3, sh: 1.1, add: true, sy: 3.05 });
    fx('add', 'open', 16.9, 2.2, -16.33, '+z', 0.7, 0.35, 1.0); fx('glow', 'w2', 14.5, 1.6, -16.35, '+z', 2.8, 2.0, 0.55);
    k.det.box('wood2', 0x5a3a24, 0.95, 2.2, 0.06, { x: 17.3, y: 1.1, z: -16.34 }); k.lamp(15, 2.6, -15.5, 0x3a8aff, 1.3, 6); k.lamp(17.3, 2.6, -15.6, 0xffa050, 0.8, 4);
    k.det.box('paint', 0x2a2a2a, 0.2, 0.14, 0.3, { x: 17.3, y: 2.55, z: -16.2 }); k.det.box('plain', 0xffd0a0, 0.14, 0.02, 0.2, { x: 17.3, y: 2.47, z: -16.15, glow: 3 }); k.halo(17.3, 2.45, -16.1, 0xffc080, 0.35);
    fx('lit', 'g2', 12.3, 1.3, -20.5, '-x', 2.8, 1.4, 1.0); fx('lit', 'noparking', 12.3, 2.0, -22.8, '-x', 0.4, 0.55, 1.0);
    tower(18, -30, 34, -16.375, 0, 21.4, 'sw', { solid: true, lit: 0.28, from: { s: WALLH, w: 11.0 }, blank: 'w', trim: 0x9a8a78 });
    k.rect('concrete', [18, 0, -16.375], [16, 0, 0], [0, WALLH, 0], [0, 0, 1], (x, y) => [x, y], { step: 0.6, tint: 0.8 });
    deadFront('s', -16.375, 18.3, 20.2, {}); fx('glow', 'w0', 21.4, 1.4, -16.35, '+z', 2.0, 2.2, 0.9); deadFront('s', -16.375, 22.6, 26, {});
    k.det.box('enamel', 0x5a1014, 2.6, 0.18, 2.0, { x: 21.4, y: 2.75, z: -15.4, b: 0.03 }); for (const s of [-1.2, 1.2]) k.det.cyl('chrome', 0xffffff, 0.025, 2.7, { x: 21.4 + s, z: -14.5, seg: 8 }); k.shade(20.1, 2.66, -16.4, 22.7, 2.84, -14.4);
    k.lamp(21.4, 2.4, -15.4, 0xffd8a0, 2.2, 6); k.det.box('plain', 0xffe8c0, 2.0, 0.02, 1.4, { x: 21.4, y: 2.65, z: -15.4, glow: 1.6 });
    k.det.box('paint', 0x2a2a2a, 0.3, 4.0, 1.0, { x: 19.6, y: 7.0, z: -15.8, b: 0.03 }); fx('glow', 'hotel', 19.44, 7.0, -15.8, '-x', 0.9, 3.6, 1.2); fx('glow', 'hotel', 19.76, 7.0, -15.8, '+x', 0.9, 3.6, 1.2); k.lamp(19.6, 6.5, -14.8, 0xff6a50, 1.4, 6);
    // south side, beyond the laundromat and beyond the hardware
    tower(-40, -0.625, -23.925, 8.625, 0, 15.5, 'n', { lit: 0.3, from: { n: WALLH } }); k.rect('brick', [-40, 0, -0.625], [16.075, 0, 0], [0, WALLH, 0], [0, 0, -1], (x, y) => [-x, y], { step: 1.2 });
    deadFront('n', -0.625, -30, -25, { sign: 'liquor', sw: 2.6, sh: 0.9, add: true, sy: 3.0 }); deadFront('n', -0.625, -36, -31, { shutter: true });
    tower(-56, -0.625, -40, 8.625, 0, 22, 'n', { lit: 0.25 });
    tower(23.925, -0.625, 40, 30, 0, 18.5, 'nw', { lit: 0.28, from: { n: WALLH } }); k.rect('brick', [23.925, 0, -0.625], [16.075, 0, 0], [0, WALLH, 0], [0, 0, -1], (x, y) => [-x, y], { step: 1.2 });
    deadFront('n', -0.625, 26, 31, { sign: 'atm', sw: 1.2, sh: 0.6, sy: 3.0 }); deadFront('n', -0.625, 32, 38, { shutter: true });
    tower(40, -0.625, 56, 20, 0, 11, 'n', { lit: 0.3 });
    // north side, further out
    tower(-56, -30, -30, -16.375, 0, 17, 'se', { lit: 0.3, blank: 'e' }); tower(34, -30, 56, -16.375, 0, 14, 'sw', { lit: 0.3, blank: 'w' });
    // up Main St (north), past the barrier
    tower(-15.125, -40, -2.375, -23.925, 0, 16, 'es', { lit: 0.3, from: { s: 7.8 }, blank: 's' }); tower(-20, -56, -2.375, -40, 0, 24, 'e', { lit: 0.3 });
    tower(12.375, -56, 30, -30, 0, 19, 'w', { lit: 0.3 });
    deadFront('e', -2.375, -38, -26, { shutter: true }); deadFront('w', 12.375, -44, -32, {});
    // down Main St (south)
    tower(-30, 23.925, -2.375, 56, 0, 14, 'e', { lit: 0.3 }); tower(12.375, 23.925, 30, 56, 0, 12, 'nw', { lit: 0.25, from: { n: 0 }, blank: 'n' });
    deadFront('e', -2.375, 27, 33, {}); deadFront('w', 12.375, 28, 35, { shutter: true });
    tower(-12, -74, 22, -56, 0, 30, 's', { lit: 0.35 }); tower(-12, 56, 22, 74, 0, 24, 'n', { lit: 0.35 });
    tower(-74, -30, -56, 8, 0, 26, 'e', { lit: 0.35 }); tower(56, -30, 74, 8, 0, 28, 'w', { lit: 0.35 });
    // the alley: the dead end, and the five-storey block on its south side
    tower(-40, 8.625, -23.925, 13.375, 0, 12, 'e', { lit: 0.1, blank: 'e' });
    tower(-30, 13.375, -12.125, 30, 0, 16.5, 'ne', { solid: true, lit: 0.3, from: { e: 10.6 }, blank: 'e', ac: 0.2 });
    // the lot's walls: a warehouse to the south, a tall block to the east
    k.rect('corrugated', [12.375, 0, 23.925], [11.6, 0, 0], [0, 6.5, 0], [0, 0, -1], (x, y) => [-x, y], { step: 0.6, tint: 0.85 });
    tower(12.375, 23.925, 30, 56, 6.5, 12, 'n', { lit: 0.1, blank: 'n', noCornice: false });
    k.solid(12.375, 0, 23.925, 24, 6, 24.5);
    // hardware's shared wall up to the tall block east of the lot (the face over the lot is its own)

    // ------------------------------------------------ the alley
    // fire escapes: platforms at each floor, stairs between, a drop ladder held up off the ground
    const fireEscape = (x, z, dir, floors, y0 = WALLH + 0.5) => {
      const out = dir, zc = z + out * 0.62;
      for (let i = 0; i < floors; i++) {
        const y = y0 + i * 3.2;
        k.det.box('tread', 0x4a4a48, 2.8, 0.04, 1.2, { x, y, z: zc, b: 0 });
        for (const s of [-1, 1]) k.det.box('iron', 0x2a2a2a, 0.04, 0.05, 1.2, { x: x + s * 1.4, y: y + 0.9, z: zc });
        k.det.box('iron', 0x2a2a2a, 2.84, 0.05, 0.04, { x, y: y + 0.95, z: z + out * 1.22 });
        for (let j = 0; j <= 5; j++) k.det.box('iron', 0x2a2a2a, 0.025, 0.95, 0.025, { x: x - 1.4 + j * 0.56, y: y + 0.47, z: z + out * 1.22 });
                k.det.box('iron', 0x2a2a2a, 0.05, 0.05, 0.62, { x: x - 1.3, y: y - 0.3, z: z + out * 0.31, rx: out * 0.5 }); k.det.box('iron', 0x2a2a2a, 0.05, 0.05, 0.62, { x: x + 1.3, y: y - 0.3, z: z + out * 0.31, rx: out * 0.5 });
        if (i + 1 < floors) { const run = 2.4, rise = 3.2, ang = Math.atan2(rise, run); for (const s of [-0.3, 0.3]) k.det.box('iron', 0x2a2a2a, Math.hypot(run, rise), 0.12, 0.04, { x: x - 0.1, y: y + rise / 2, z: zc + s, rz: ang }); for (let j = 1; j < 11; j++) k.det.box('tread', 0x4a4a48, 0.22, 0.03, 0.6, { x: x - 1.3 + j * run / 11, y: y + j * rise / 11, z: zc }); }
        k.shade(x - 1.4, y - 0.02, Math.min(z, z + out * 1.22), x + 1.4, y + 0.02, Math.max(z, z + out * 1.22));
      }
      for (const s of [-0.2, 0.2]) k.det.box('iron', 0x2a2a2a, 0.04, 2.0, 0.04, { x: x + 1.0 + s, y: y0 - 0.9, z: z + out * 1.1 });
      for (let j = 0; j < 7; j++) k.det.box('iron', 0x2a2a2a, 0.4, 0.025, 0.025, { x: x + 1.0, y: y0 - 1.8 + j * 0.3, z: z + out * 1.1 });
    };
    fireEscape(-18.6, 8.625, 1, 3); fireEscape(-7.0, 8.625, 1, 4); fireEscape(-19.5, 13.375, -1, 4);
    // caged lights over the back doors, the doors themselves (some open into the shops)
    const wallLamp = (x, y, z, dir, col = 0xffc070, p = 2.6) => { k.det.box('paint', 0x2a2a2a, 0.16, 0.22, 0.12, { x, y, z: z + dir * 0.06, b: 0.01 }); k.det.sphere('plain', 0xfff0c8, 0.05, { x, y: y - 0.07, z: z + dir * 0.16, ws: 8, hs: 6, glow: 3 }); k.det.torus('iron', 0x2a2a2a, 0.07, 0.006, { x, y: y - 0.07, z: z + dir * 0.16, ts: 8, rs: 3 }); k.lamp(x, y - 0.15, z + dir * 0.4, col, p, 9); k.halo(x, y - 0.08, z + dir * 0.2, col, 0.3); };
    const backDoor = (x, z, dir, col = 0x5a5e62) => { k.det.box('paint', col, 0.95, 2.1, 0.05, { x, y: 1.05, z: z + dir * 0.03, b: 0.01 }); k.det.box('steel', 0xb8bcc0, 0.16, 0.04, 0.06, { x: x + 0.3, y: 1.0, z: z + dir * 0.08 }); for (const s of [-0.52, 0.52]) k.det.box('steel', 0x3a3a3a, 0.06, 2.2, 0.08, { x: x + s, y: 1.1, z: z + dir * 0.04 }); };
    wallLamp(-11.2, 2.9, 8.625, 1); wallLamp(-14.9, 2.9, 8.625, 1, 0xd8e8ff, 2.2); wallLamp(-10.7, 2.9, 13.375, -1); wallLamp(-21.5, 3.0, 13.375, -1, 0xffb060, 1.8);
    backDoor(-21.5, 13.375, -1); backDoor(-16.0, 13.375, -1, 0x4a5a4a); backDoor(-5.0, 8.625, 1, 0x6a3a2a);
    fx('glow', 'exit', -11.2, 2.55, 8.64, '+z', 0.4, 0.2, 1.3); fx('lit', 'nodump', -13.5, 1.7, 13.36, '-z', 1.6, 0.22, 1.0); fx('lit', 'nodump', -20, 1.8, 8.64, '+z', 1.6, 0.22, 1.0);
    // graffiti and posters down the alley
    fx('lit', 'g2', -17.0, 1.25, 8.64, '+z', 3.0, 1.5, 1.0); fx('lit', 'g3', -8.6, 1.4, 13.36, '-z', 2.6, 1.3, 1.0); fx('lit', 'g1', -23.9, 1.6, 11.0, '+x', 3.4, 1.7, 1.0);
    fx('lit', 'p2', -13.0, 1.4, 8.64, '+z', 0.5, 0.75, 1.0); fx('lit', 'p0', -4.0, 1.5, 13.36, '-z', 0.55, 0.82, 1.0); fx('lit', 'missing', -3.2, 1.45, 13.36, '-z', 0.5, 0.75, 1.0);
    // dumpsters, bins, bags, pallets, crates, a mattress
    k.place('dumpster', -13.2, 0, 9.4, 0); k.place('dumpster', -2.0 - 3.4, 0, 12.75, PI + 0.06); k.place('dumpster', -22.6, 0, 12.6, PI);
    pallet(-20.4, 0, 9.4, 0.2); pallet(-20.6, 0.144, 9.45, 0.1); pallet(-9.2, 0, 12.8, 0.6);
    k.place('mattress', -23.2, 0, 9.6, 0.2);
    for (const [x, z] of [[-10.6, 9.0], [-3.6, 13.0]]) k.place('trashcan', x, 0, z, R(0, TAU));
    k.scatter(-23.4, 9.0, -14.8, 13.0, TRASH, 8, { pad: 0.05 }); k.scatter(-12.0, 9.0, -3.0, 13.0, TRASH, 6, { pad: 0.05 });
    for (const [x, z] of [[-12.4, 10.6], [-14.2, 10.5], [-4.6, 11.8], [-6.4, 12.9]]) k.pile('trashbag', x, z, 1 + (k.r() < 0.5 ? 1 : 0));
    k.pile('crate', -19.4, 12.9, 2, 0.2); k.pile('boxL', -8.2, 9.15, 2, -0.1); k.pile('boxM', -18.1, 12.95, 2, 0.4);
    // AC condensers, pipes, wires overhead
    for (const [x, z, d] of [[-15.8, 8.625, 1], [-3.8, 8.625, 1], [-13.8, 13.375, -1]]) { k.det.box({ all: 'paint', pz: 'grille', nz: 'grille' }, 0xa8a49a, 0.9, 0.8, 0.5, { x, y: 0.4, z: z + d * 0.28, b: 0.02 }); k.solid(x - 0.45, 0, Math.min(z, z + d * 0.53), x + 0.45, 0.8, Math.max(z, z + d * 0.53)); }
    k.pipe([[-23.6, 3.6, 8.75], [-12, 3.6, 8.75], [-12, 0.2, 8.75]], 0.05, 'iron'); k.pipe([[-8.8, 0, 8.72], [-8.8, 7, 8.72]], 0.06, 'iron');
    k.pipe([[-2.6, 2.8, 13.3], [-11.8, 2.8, 13.3]], 0.03, 'black');
    k.wire([[-22, 5.8, 8.7], [-21, 6.0, 13.3]]); k.wire([[-12, 6.4, 8.7], [-9.0, 6.6, 13.3]]); k.wire([[-4, 5.4, 8.7], [-6.0, 5.6, 13.3]]); k.wire([[-1.4, 5.6, 8.7], [-1.4, 5.6, 13.3]]);
    k.decal('oil', -13.5, 0, 11.2, 'floor', 1.8, 1.4, 0.4); k.decal('grime', -16, 0, 9.2, 'floor', 12, 1.0); k.decal('grime', -9, 0, 12.8, 'floor', 12, 1.0);
    k.decal('rustdrip', -13.2, 1.0, 9.0, '+z', 1.0, 1.0); k.decal('mould', -23.85, 0.4, 12.6, '+x', 1.6, 0.8); k.decal('salt', -8.0, 0.4, 8.64, '+z', 3, 0.7); k.decal('paintdrip', -10.2, 1.8, 13.36, '-z', 0.7, 1.0);
    k.decal('hand', -6.2, 1.2, 13.36, '-z', 0.35, 0.4, 0.3); k.decal('oldblood', -5.6, 0, 11.4, 'floor', 0.8, 0.7, 2.0);

    // ------------------------------------------------ the loading lot behind the hardware store
    k.place('fence', 12.5, 0, 17.25, HP);
    k.box(12.25, 0, 9.0, 12.75, 2.2, 10.0, 'brick', { step: 0.4 });   // gate pier
    k.box(12.25, 0, 16.0, 12.75, 2.2, 16.15, 'brick', { step: 0.4 });
    van(21.4, 11.8, -HP, 0xe8e6e0);
    car(14.6, 21.1, -HP, 0x2a3a5a);
    k.place('dumpster', 23.0, 0, 16.6, HP);
    { const p = pallet(15.6, 0, 12.0, 0.1); k.fillShelf(p, { boxM: 3, boxS: 2 }, 1.0); }
    { const p = pallet(17.0, 0, 12.6, -0.2); k.fillShelf(p, { paintcan: 6, bucket: 2 }, 1.0); }
    { const p = pallet(15.4, 0, 14.0, 0.5); k.fillShelf(p, { boxL: 2 }, 1.0); }
    pallet(23.2, 0, 19.6, HP + 0.1); pallet(23.2, 0.144, 19.6, HP - 0.05); pallet(23.2, 0.288, 19.65, HP);
    k.scatter(13.2, 10.2, 18.6, 17.4, { cone: 3, barrier: 1, bucket: 1, gascan: 1, propane: 1, pipe: 2, sledge: 1, tyre: 1, carbattery: 1 }, 9, { pad: 0.1 });
    k.pile('tyre', 13.4, 22.9, 4, 0);
    fx('lit', 'parking', 12.32, 1.9, 16.6, '-x', 0.7, 0.62, 1.0); fx('lit', 'loading', 21.3, 3.3, 9.14, '+z', 2.0, 0.55, 1.0);
    fx('lit', 'g1', 23.88, 2.2, 13.0, '-x', 4.2, 2.1, 1.0); fx('lit', 'g3', 23.88, 1.5, 20.5, '-x', 3.0, 1.5, 1.0);
    wallLamp(14.0, 2.9, 9.125, 1, 0xffc070, 2.2); wallLamp(21.3, 3.15, 9.125, 1, 0xfff0d8, 2.8);
    // warehouse: two closed roll-up doors and a dock bumper
    for (const x of [16.0, 20.4]) { k.det.box('paint', 0x6a6a64, 3.2, 3.0, 0.08, { x, y: 1.5, z: 23.88 }); k.det.box('rubber', 0x1a1a1a, 0.3, 0.4, 0.15, { x: x - 1.2, y: 0.6, z: 23.8 }); k.det.box('rubber', 0x1a1a1a, 0.3, 0.4, 0.15, { x: x + 1.2, y: 0.6, z: 23.8 }); }
    k.decal('oil', 21.3, 0, 12.2, 'floor', 1.8, 1.2, 0.2); k.decal('grime', 18, 0, 23.3, 'floor', 11, 1); k.decal('rustdrip', 23.88, 3.0, 11.0, '-x', 1, 2);

    // ------------------------------------------------ the streets: lamps, lights, cars, furniture
    // a cobra-head street lamp: tapered pole, straight arm, a flat lens under the head
    const lampPost = (x, z, rot, o = {}) => {
      const y0 = o.y ?? 0.15, c = Math.cos(rot), s = Math.sin(rot), at = d => [x + c * d, z - s * d], col = o.pole ?? 0x2a3430;
      k.det.lathe('paint', col, [[0, 0], [0.15, 0], [0.15, 0.08], [0.1, 0.14], [0.085, 0.6], [0.065, 0.66], [0.055, 4.72], [0, 4.72]], { seg: 8, x, y: y0, z });
      const [ax, az] = at(0.7); k.det.box('paint', col, 1.45, 0.07, 0.07, { x: ax, y: y0 + 4.62, z: az, ry: rot });
      const [bx, bz] = at(0.32); k.det.box('paint', col, 0.7, 0.04, 0.04, { x: bx, y: y0 + 4.38, z: bz, ry: rot, rz: 0.62 });
      const [hx, hz] = at(1.45); k.det.box('paint', 0x3a4440, 0.62, 0.13, 0.3, { x: hx, y: y0 + 4.6, z: hz, ry: rot, b: 0.04 });
      k.det.box('plain', o.off ? 0x8a8a80 : 0xfff0d0, 0.48, 0.02, 0.22, { x: hx, y: y0 + 4.53, z: hz, ry: rot, glow: o.off ? 0 : 3 });
      k.solid(x - 0.12, 0, z - 0.12, x + 0.12, y0 + 4.7, z + 0.12);
      if (o.off) return;
      k.lamp(hx, y0 + 4.3, hz, o.col ?? 0xffb468, o.p ?? 24, o.R ?? 16); k.halo(hx, y0 + 4.45, hz, o.col ?? 0xffc080, o.halo ?? 0.75);
    };
    lampPost(-19.5, -15.7, -HP); lampPost(-7.5, -15.7, -HP); lampPost(16.5, -15.7, -HP); lampPost(-13.5, -1.3, HP); lampPost(-0.5, -1.4, HP, { p: 22 }); lampPost(20.5, -1.3, HP);
    lampPost(-1.8, 6.2, 0);  lampPost(11.8, 8.4, PI); lampPost(11.8, 20.6, PI, { p: 14, col: 0xffc890 });
    lampPost(-1.8, -21.0, 0); lampPost(11.8, -21.5, PI, { p: 16 });
    lampPost(18.4, 16.4, HP, { y: 0, p: 14, col: 0xffd8a0, R: 13 });   // the lot
    // out past the barriers: a few lamps so the streets carry on
    for (const [x, z, r] of [[-36, -15.7, -HP], [11.8, -36, PI], [36, -1.3, HP]]) lampPost(x, z, r, { p: 26, R: 20 });
    // traffic lights on the four corners
    k.place('trafficlight', 0.3, 0.15, -1.2, 0); k.place('trafficlight', 9.7, 0.15, -15.0, PI);
    for (const [x, z] of [[2.9, -1.35], [7.1, -14.85]]) { k.lamp(x, 5.2, z, 0xff2010, 0.5, 3.5); k.halo(x, 5.2, z, 0xff3020, 0.3); }
    // street name signs on the corner poles
    for (const [x, z, f1, f2] of [[0.3, -1.2, '+z', '-z'], [9.7, -15.0, '+z', '-z']]) { k.det.box('paint', 0x1a6a3a, 1.2, 0.26, 0.03, { x: x + (x < 5 ? 0.5 : -0.5), y: 3.4, z }); fx('lit', 'mainst', x + (x < 5 ? 0.5 : -0.5), 3.4, z + 0.02, f1, 1.16, 0.22, 1.2); fx('lit', 'mainst', x + (x < 5 ? 0.5 : -0.5), 3.4, z - 0.02, f2, 1.16, 0.22, 1.2); k.det.box('paint', 0x1a6a3a, 0.03, 0.26, 1.2, { x, y: 3.7, z: z + (x < 5 ? -0.5 : 0.5) }); fx('lit', 'fifth', x + 0.02, 3.7, z + (x < 5 ? -0.5 : 0.5), '+x', 1.16, 0.22, 1.2); fx('lit', 'fifth', x - 0.02, 3.7, z + (x < 5 ? -0.5 : 0.5), '-x', 1.16, 0.22, 1.2); }
    // a one-way sign, no parking signs
    for (const [x, z, f, c] of [[-1.9, 2.5, '+x', 'oneway'], [11.9, 14.2, '-x', 'noparking'], [-10.6, -15.9, '+z', 'noparking'], [-1.9, 12.2, '+x', 'noparking']]) { k.det.box('galv', 0xc0c4c8, 0.05, 2.5, 0.05, { x, y: 0.15 + 1.25, z }); const off = f === '+x' ? 0.04 : f === '-x' ? -0.04 : 0; fx('lit', c, x + off, 2.3, z + (f === '+z' ? 0.04 : 0), f, c === 'oneway' ? 0.75 : 0.35, c === 'oneway' ? 0.38 : 0.47, 1.1); }
    // parked cars and vans
    car(-19.6, -11.9, PI, 0x6a2420); van(-12.6, -11.95, PI, 0x2a3a4a); car(17.4, -11.9, PI, 0x1a1c20);
    car(2.1, 16.6, -HP, 0x3a3a3c); car(7.9, 11.4, HP, 0x8a1a1a); van(7.9, 18.2, HP, 0xd8d0b8);
    
    // the barriers: concrete jersey barriers across each street where the map ends, fencing on the sidewalks
    const jersey = (x, z, rot) => { k.det.ext('concrete', 0xb8b4aa, [[-0.3, 0], [0.3, 0], [0.3, 0.08], [0.12, 0.3], [0.08, 0.82], [-0.08, 0.82], [-0.12, 0.3], [-0.3, 0.08]], 3.0, { ry: rot, x, z, bevel: 0 }); const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot)); k.solid(x - 0.3 * c - 1.5 * s, 0, z - 0.3 * s - 1.5 * c, x + 0.3 * c + 1.5 * s, 0.82, z + 0.3 * s + 1.5 * c); k.decal('grime', x, 0, z, 'floor', s > 0.5 ? 3.2 : 0.9, s > 0.5 ? 0.9 : 3.2); };
    for (const z of [-11.5, -8.5, -5.5]) { jersey(-23.4, z, 0); jersey(23.4, z, 0); }
    for (const x of [2.5, 5.5]) { jersey(x, -23.4, HP); jersey(x, 23.4, HP); } jersey(7.9, -23.4, HP); jersey(7.9, 23.4, HP);
    const hoarding = (x0, z0, x1, z1) => { const ax = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = ax ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      k.box(ax ? x0 : cx - 0.02, 0, ax ? cz - 0.02 : z0, ax ? x1 : cx + 0.02, 2.4, ax ? cz + 0.02 : z1, 'plywood', { step: 1.2, tint: 0.85 });
      for (let t = 0.1; t < L; t += 1.22) k.det.box('wood', 0xc8b090, ax ? 0.09 : 0.09, 2.3, 0.09, { x: ax ? x0 + t : cx + (cx < 0 ? 0.06 : -0.06) * (ax ? 0 : 1), y: 1.3, z: ax ? cz + (cz < 0 ? 0.06 : -0.06) : z0 + t }); };
    hoarding(-23.6, -16.5, -23.6, -13); hoarding(-23.6, -4, -23.6, -0.6); hoarding(23.6, -16.5, 23.6, -13); hoarding(23.6, -4, 23.6, -0.6);
    hoarding(12.5, 18.55, 12.5, 23.8); fx('lit', 'p0', 12.46, 1.4, 20.0, '-x', 0.55, 0.82, 1.0); fx('lit', 'lease', 12.46, 1.5, 21.4, '-x', 0.75, 0.5, 1.0); fx('lit', 'g3', 12.54, 1.2, 21.6, '+x', 2.4, 1.2, 1.0);
    hoarding(-2.4, -23.6, 1, -23.6); hoarding(9, -23.6, 12.4, -23.6); hoarding(-2.4, 23.6, 1, 23.6); hoarding(9, 23.6, 12.4, 23.6);
    fx('lit', 'p1', -23.56, 1.4, -15.2, '+x', 0.5, 0.75, 1.0); fx('lit', 'p0', -23.56, 1.45, -14.3, '+x', 0.5, 0.75, 1.0); fx('lit', 'g2', 23.56, 1.3, -14.8, '-x', 2.6, 1.3, 1.0); fx('lit', 'p3', 23.56, 1.4, -2.4, '-x', 0.5, 0.75, 1.0);
    fx('lit', 'missing', -0.6, 1.45, -23.56, '+z', 0.5, 0.75, 1.0); fx('lit', 'g1', 10.7, 1.3, 23.56, '-z', 2.6, 1.3, 1.0); fx('lit', 'p2', -1.4, 1.4, 23.56, '-z', 0.5, 0.75, 1.0);
    for (const [x, z, f] of [[-23.1, -8.5, '+x'], [23.1, -8.5, '-x'], [5.5, -23.1, '+z'], [5.5, 23.1, '-z']]) { const ax = f === '+x' || f === '-x'; k.det.box('paint', 0xf0f0ec, ax ? 0.04 : 1.3, 0.66, ax ? 1.3 : 0.04, { x, y: 1.25, z }); for (const s of [-0.5, 0.5]) k.det.box('paint', 0x3a3a3a, 0.04, 1.0, 0.04, { x: ax ? x : x + s, y: 0.82 + 0.0, z: ax ? z + s : z }); fx('lit', 'roadclosed', x + (f === '+x' ? 0.03 : f === '-x' ? -0.03 : 0), 1.25, z + (f === '+z' ? 0.03 : f === '-z' ? -0.03 : 0), f, 1.24, 0.62, 1.1); }
    for (const [x, z] of [[-22.4, -12.4], [-22.6, -10.1], [-22.2, -6.6], [22.4, -11.0], [22.3, -4.9], [1.6, -22.4], [4.0, -22.6], [8.2, -22.3], [3.0, 22.5], [6.6, 22.4]]) k.place('cone', x, 0, z, R(0, TAU));
    k.place('barrier', -21.8, 0, -8.2, HP + 0.2); k.place('barrier', 21.9, 0, -9.6, HP - 0.1); k.place('barrier', 5.0, 0, -22.0, 0.1);
    // flashing-light amber lamp on the barriers
    for (const [x, z] of [[-23.4, -8.5], [23.4, -8.5], [5.5, -23.4], [5.5, 23.4]]) { k.det.cyl('plastic', 0xffa020, 0.07, 0.1, { x, y: 0.82, z, seg: 10, glow: 2.2 }); k.lamp(x, 1.0, z, 0xffa030, 0.5, 3); k.halo(x, 0.9, z, 0xffa040, 0.3); }
    // sidewalk furniture
    k.place('busstop', 17.2, 0.15, -1.6, PI);
    k.place('payphone', -1.9, 0.15, -2.6, HP); k.place('bench', -10.4, 0.15, -15.6, 0); k.place('bench', 17.2, 0.15, -1.45, PI);   // (not in front of the hardware door)
    k.place('mailbox', 11.9, 0.15, -2.8, -HP); k.place('newsbox', -7.6, 0.15, -1.0, PI); k.place('newsbox', -8.15, 0.15, -0.98, PI + 0.06);
    k.place('hydrant', 11.9, 0.15, 5.4, 0); k.place('hydrant', -17.2, 0.15, -3.4, 0.4);
    for (const [x, z] of [[-6.2, -1.15], [-14.2, -15.9]]) k.place('trashcan', x, 0.15, z, R(0, TAU));
    k.scatter(-22, -3.7, -5, -1.0, { trashbag: 2, bottle: 2, soda: 2, magazine: 1, boxS: 1 }, 6, { y: 0.15, pad: 0.2 });
    k.scatter(13, -3.7, 22, -1.0, { trashbag: 1, bottle: 1, soda: 2, magazine: 1 }, 4, { y: 0.15, pad: 0.2 });
    k.scatter(-22, -16.2, -3, -13.4, { trashbag: 1, bottle: 2, soda: 1, boxM: 1, magazine: 2 }, 5, { y: 0.15, pad: 0.2 });
    k.scatter(-2.3, 14, 0.8, 22.5, { trashbag: 2, boxS: 2, bottle: 1 }, 4, { y: 0.15, pad: 0.15 });
    k.scatter(9.3, -22.5, 12.3, -17, { trashbag: 2, boxM: 1, bottle: 1 }, 4, { y: 0.15, pad: 0.15 });
    for (const [x, z] of [[-3.7, -13.6], [-2.9, -13.55], [-1.9, 9.8]]) k.pile('trashbag', x, z, 1);
    k.pile('boxM', 12.0, -16.0, 2, 0.3);
    // posters and graffiti along the street walls, a lease sign in the dead shop window
    fx('lit', 'lease', -27.5, 1.6, -0.6, '-z', 0.9, 0.6, 1.0);
    fx('lit', 'p2', -12.7, 1.3, -0.66, '-z', 0.45, 0.68, 1.0); fx('lit', 'p0', -13.3, 1.32, -0.66, '-z', 0.45, 0.68, 1.0);
    k.decal('mud', 6, 0, 3, 'floor', 1.2, 1.2, 0.3); k.decal('grime', 5, 0, -8.5, 'floor', 8, 8, 0.0, 0.5);
    // manholes with a little steam light
    k.decal('drain', 3.2, 0, -10.2, 'floor', 0.9, 0.9); k.decal('drain', 6.8, 0, 8.0, 'floor', 0.9, 0.9);

    const wet = (x, z, col, w, h, k2 = 0.22, y = 0.012) => fx('add', 'glow', x, y, z, 'up', w, h, hexLin(col).map(v => v * k2));
    wet(-9.4, -15.2, 0xff3c9a, 3.2, 1.6, 0.3, 0.165); wet(-9.4, -12.2, 0xff3c9a, 2.4, 2.6, 0.12); wet(-8.2, -1.6, 0xff2a2a, 3.0, 1.4, 0.25, 0.165); wet(-8.2, -4.6, 0xff4a4a, 2.6, 2.0, 0.1);
    wet(-1.2, 18.6, 0xffb21a, 1.6, 3.4, 0.28, 0.165); wet(2.2, 18.6, 0xffb21a, 2.4, 3.0, 0.1); wet(14.5, -15.4, 0x3aa8ff, 2.6, 1.4, 0.25, 0.165); wet(20.7, -1.4, 0x40ff70, 1.8, 1.0, 0.0, 0.165);
    wet(19.6, -15.0, 0xff4a40, 1.4, 1.4, 0.25, 0.165); wet(-20.7, -15.4, 0xff4a1a, 3.0, 1.2, 0.22, 0.165); wet(-19.0, -1.5, 0xd8e8ff, 3.0, 1.2, 0.12, 0.165); wet(18.6, -1.5, 0xd0ffd8, 3.6, 1.2, 0.1, 0.165);
    for (const [x, z] of [[-6.2, -10.4], [5.5, -8.2], [3.2, -11.0], [-17.5, -11.2], [6.6, 6.4], [16.5, 14.5], [-14, 11.2]]) wet(x, z, 0xffb468, R(1.2, 2.2), R(1.2, 2.2), 0.12);
    for (const [a, b] of [[[-12, 8.2, -16.6], [-11, 8.0, -0.6]], [[-4, 7.4, -16.6], [-6, 7.6, -0.6]], [[14, 9.0, -16.6], [16, 7.0, -0.6]], [[-2.4, 6.8, -20], [12.4, 7.6, -19]], [[-2.4, 7.6, 3.2], [12.4, 6.6, 5.0]], [[-2.4, 8.2, 16], [12.4, 9.4, 20]]]) { k.wire([a, b], 0.012); k.wire([[a[0], a[1] - 0.4, a[2]], [b[0], b[1] - 0.4, b[2]]], 0.01); }
    // the sky over a city: orange haze low down, going dark overhead
    for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * TAU, r = 120, x = 5 + Math.sin(a) * r, z = Math.cos(a) * r, f = Math.abs(Math.sin(a)) > Math.abs(Math.cos(a)) ? (Math.sin(a) > 0 ? '-x' : '+x') : (Math.cos(a) > 0 ? '-z' : '+z');
      FX.add.push({ cell: 'sky', x, y: 26, z, face: f, w: 2 * r * Math.tan(PI / 16) * 1.7, h: 70, tint: [0.55, 0.5, 0.55], rot: 0, sub: [1, 1], yaw: a }); }
    k.finish();
    buildFX(k, FX);
  },
};
