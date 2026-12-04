// The basement TV: a working old set with 24 channels of original late-night programmes,
// drawn live into a 512 x 384 canvas (CRT look: scanlines, glow, vignette, snow between
// channels), plus a TV remote model. Sound: recorded instruments and non-voice effects,
// baked per channel into sfx/tv/<key>.m4a (audio-src/tv/channels.py); everything spoken is
// shown as captions, there are no voices. Each channel is a loop on its own clock, and the
// pictures follow the same clock as its soundtrack.
//
//   const tv = new TV(); screenMesh.material.map = tv.texture;
//   tv.attachAudio(ctx, pannerAtTheTV); tv.power(true); tv.next(); ... tv.update(dt, time)
import * as THREE from '../vendor/three.module.js';

const W = 512, H = 384, FPS = 18, TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
const k01 = (t, a, b) => clamp((t - a) / (b - a));                     // 0..1 as t goes a..b
const eo = x => 1 - (1 - x) ** 3, ei = x => x * x * x, eio = x => x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
const bk = x => { const c = 1.9; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };   // overshoot
const pulse = (t, a, d = 0.25) => t >= a && t < a + d ? 1 - (t - a) / d : 0;
function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = (x) => { const s = Math.sin(x * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function layer(w, h, fn) { const c = cv(w, h), g = c.getContext('2d'); fn(g, w, h); return c; }

// fonts: real families first, then what the Quest browser has (Roboto / Noto)
const F = {
  sans: 'Helvetica, Arial, Roboto, sans-serif', serif: 'Georgia, "Times New Roman", "Noto Serif", serif',
  mono: '"Courier New", Courier, "Droid Sans Mono", monospace', heavy: 'Impact, "Arial Black", "Roboto Condensed", sans-serif',
  script: '"Brush Script MT", "Snell Roundhand", "Dancing Script", cursive', round: '"Arial Rounded MT Bold", "Trebuchet MS", Roboto, sans-serif',
  cond: '"Arial Narrow", "Roboto Condensed", Arial, sans-serif', type: '"American Typewriter", "Courier New", serif',
};
const _mw = new Map();
function font(g, size, o = {}) { g.font = `${o.style ?? ''} ${o.weight ?? 'bold'} ${size}px ${o.font ?? F.sans}`; }
function mw(g, s) { const k = g.font + '|' + s; let v = _mw.get(k); if (v === undefined) { v = g.measureText(s).width; if (_mw.size > 3000) _mw.clear(); _mw.set(k, v); } return v; }
// text: o = { font, weight, style, align, stroke, sw, shadow (offset), sc (shadow colour), max (squeeze to width), base }
function text(g, s, x, y, size, col, o = {}) {
  font(g, size, o); g.textAlign = o.align ?? 'center'; g.textBaseline = o.base ?? 'middle';
  let sx = 1; if (o.max) { const w = mw(g, s); if (w > o.max) sx = o.max / w; }
  if (sx !== 1) { g.save(); g.translate(x, y); g.scale(sx, 1); x = 0; y = 0; }
  if (o.shadow) { g.fillStyle = o.sc ?? 'rgba(0,0,0,.75)'; g.fillText(s, x + o.shadow, y + o.shadow); }
  if (o.stroke) { g.strokeStyle = o.stroke; g.lineWidth = o.sw ?? 3; g.lineJoin = 'round'; g.strokeText(s, x, y); }
  g.fillStyle = col; g.fillText(s, x, y);
  if (sx !== 1) g.restore();
}
function rr(g, x, y, w, h, r, add = false) { if (!add) g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function lin(g, x0, y0, x1, y1, stops) { const q = g.createLinearGradient(x0, y0, x1, y1); for (const [t, c] of stops) q.addColorStop(t, c); return q; }
function rad(g, x, y, r0, r1, stops) { const q = g.createRadialGradient(x, y, r0, x, y, r1); for (const [t, c] of stops) q.addColorStop(t, c); return q; }
function star(g, x, y, r1, r2, n, rot = 0) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + i * PI / n, r = i % 2 ? r2 : r1; g.lineTo(x + Math.sin(a) * r, y - Math.cos(a) * r); } g.closePath(); }
function wrap(g, s, maxW) { const out = []; for (const para of s.split('\n')) { let line = ''; for (const w of para.split(' ')) { const t = line ? line + ' ' + w : w; if (line && mw(g, t) > maxW) { out.push(line); line = w; } else line = t; } out.push(line); } return out; }

// closed captions: white on black boxes, like a decoder box on an old set
function cc(g, s, y = H - 52, size = 19) {
  if (!s) return;
  font(g, size, { font: F.mono }); g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = wrap(g, s.toUpperCase(), W - 70), lh = size + 6;
  let yy = y - (lines.length - 1) * lh;
  for (const l of lines) {
    const w = mw(g, l); g.fillStyle = 'rgba(0,0,0,.86)'; g.fillRect(W / 2 - w / 2 - 8, yy - lh / 2, w + 16, lh);
    g.fillStyle = '#fff'; g.fillText(l, W / 2, yy + 1); yy += lh;
  }
}
// captions list [[t0, t1, text, who?], ...] -> active entry
function capAt(list, t) { for (const c of list) if (t >= c[0] && t < c[1]) return c; return null; }
// mouth movement for whoever's caption is up (0..1), from the caption's text, not from audio
function talk(list, t, who) {
  const c = capAt(list, t); if (!c || (who !== undefined && c[3] !== who)) return 0;
  const u = t - c[0]; if (u > (c[2].length * 0.06 + 0.3)) return 0;
  return clamp(0.5 + 0.5 * Math.sin(u * 23) * Math.sin(u * 7.3 + 1));
}
// a scrolling ticker band. cache = {} kept by the caller
function ticker(g, s, t, y, h, speed, bg, fg, size = 17, o = {}) {
  g.fillStyle = bg; g.fillRect(0, y, W, h);
  font(g, size, o); g.textAlign = 'left'; g.textBaseline = 'middle';
  const w = mw(g, s) + 40, x = W - ((t * speed) % w);
  g.fillStyle = fg; g.fillText(s, x, y + h / 2 + 1); g.fillText(s, x - w, y + h / 2 + 1);
}

// ------------------------------------------------------------------ puppets
// A presenter seen from the chest up. (x, y) = middle of the bottom of the chest, s = scale.
// o: skin, suit, shirt, tie, hair, style ('side'|'bob'|'bald'|'pomp'|'bun'|'curly'|'none'), talk 0..1,
//    look (-1..1), blink (bool), tilt (rad), lapel, glasses, brows (-1 sad .. 1 angry), smile (-1..1)
function bust(g, x, y, s, o = {}) {
  const skin = o.skin ?? '#e0a983', suit = o.suit ?? '#2b3346', hairC = o.hair ?? '#3a2618';
  g.save(); g.translate(x, y); g.scale(s, s);
  // body
  g.fillStyle = lin(g, -70, -80, 70, 0, [[0, suit], [0.5, shade(suit, 1.25)], [1, shade(suit, 0.7)]]);
  g.beginPath(); g.moveTo(-72, 0); g.bezierCurveTo(-72, -40, -66, -66, -40, -72); g.lineTo(-14, -80); g.lineTo(14, -80); g.lineTo(40, -72);
  g.bezierCurveTo(66, -66, 72, -40, 72, 0); g.closePath(); g.fill();
  if (o.shirt !== null) {
    g.fillStyle = o.shirt ?? '#f2f0ea'; g.beginPath(); g.moveTo(-15, -80); g.lineTo(15, -80); g.lineTo(0, -28); g.closePath(); g.fill();
    if (o.tie !== null) { g.fillStyle = o.tie ?? '#8a1a1a'; g.beginPath(); g.moveTo(-5, -76); g.lineTo(5, -76); g.lineTo(7, -44); g.lineTo(0, -34); g.lineTo(-7, -44); g.closePath(); g.fill(); g.fillRect(-6, -80, 12, 6); }
    if (o.lapel !== false) { g.fillStyle = shade(suit, 0.8); g.beginPath(); g.moveTo(-15, -80); g.lineTo(-24, -60); g.lineTo(-10, -50); g.lineTo(0, -28); g.closePath(); g.fill(); g.beginPath(); g.moveTo(15, -80); g.lineTo(24, -60); g.lineTo(10, -50); g.lineTo(0, -28); g.closePath(); g.fill(); }
  }
  if (o.collar) { g.fillStyle = o.collar; g.fillRect(-14, -84, 28, 8); }
  // neck + head
  g.fillStyle = shade(skin, 0.82); g.fillRect(-12, -98, 24, 22);
  g.save(); g.translate(0, -112); g.rotate(o.tilt ?? 0);
  if (o.style === 'bob' || o.style === 'long') { g.fillStyle = hairC; g.beginPath(); g.ellipse(0, 2, 33, o.style === 'long' ? 46 : 36, 0, 0, TAU); g.fill(); }
  g.fillStyle = skin; g.beginPath(); g.ellipse(-25, 2, 5, 8, 0, 0, TAU); g.ellipse(25, 2, 5, 8, 0, 0, TAU); g.fill();
  g.fillStyle = rad(g, -6, -8, 4, 34, [[0, shade(skin, 1.1)], [1, shade(skin, 0.86)]]);
  g.beginPath(); g.ellipse(0, 0, 25, 31, 0, 0, TAU); g.fill();
  const lk = (o.look ?? 0) * 3;
  // eyes
  const bl = o.blink ? 0.15 : 1;
  for (const sx of [-1, 1]) {
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(sx * 9, -3, 5, 3.6 * bl, 0, 0, TAU); g.fill();
    if (bl > 0.5) { g.fillStyle = o.eyes ?? '#2a1d14'; g.beginPath(); g.arc(sx * 9 + lk, -3, 2.4, 0, TAU); g.fill(); }
    const br = o.brows ?? 0; g.strokeStyle = shade(hairC, 0.9); g.lineWidth = 2.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(sx * 4, -10 + (br > 0 ? 2 * br : 0) - (br < 0 ? -2 * br : 0) * 0); g.lineTo(sx * 14, -11 - br * 2.5); g.stroke();
  }
  if (o.glasses) { g.strokeStyle = o.glasses; g.lineWidth = 1.6; g.strokeRect(-16, -8, 13, 10); g.strokeRect(3, -8, 13, 10); g.beginPath(); g.moveTo(-3, -4); g.lineTo(3, -4); g.stroke(); }
  // nose + mouth
  g.strokeStyle = shade(skin, 0.7); g.lineWidth = 1.6; g.beginPath(); g.moveTo(1, -2); g.quadraticCurveTo(4, 6, 0, 8); g.stroke();
  const m = o.talk ?? 0, sm = o.smile ?? 0.3;
  g.fillStyle = '#5a1e1e';
  g.beginPath(); g.moveTo(-9, 15); g.quadraticCurveTo(0, 15 + sm * 6 + m * 9, 9, 15); g.quadraticCurveTo(0, 15 + sm * 3 - 1, -9, 15); g.fill();
  if (o.teeth) { g.fillStyle = '#fff'; g.fillRect(-7, 15, 14, 2 + m * 2); }
  // hair
  g.fillStyle = hairC;
  switch (o.style ?? 'side') {
    case 'side': g.beginPath(); g.moveTo(-26, 0); g.bezierCurveTo(-30, -30, -10, -38, 6, -34); g.bezierCurveTo(24, -32, 30, -18, 26, -2); g.bezierCurveTo(22, -18, 10, -22, -4, -22); g.bezierCurveTo(-14, -20, -20, -12, -26, 0); g.fill(); break;
    case 'pomp': g.beginPath(); g.moveTo(-27, 4); g.bezierCurveTo(-36, -40, -6, -62, 18, -50); g.bezierCurveTo(36, -40, 32, -16, 26, 2); g.bezierCurveTo(20, -20, 2, -26, -10, -22); g.bezierCurveTo(-20, -18, -24, -6, -27, 4); g.fill(); break;
    case 'bob': case 'long': g.beginPath(); g.moveTo(-27, 8); g.bezierCurveTo(-30, -36, 30, -36, 27, 8); g.bezierCurveTo(22, -14, 6, -22, -6, -20); g.bezierCurveTo(-16, -18, -22, -6, -27, 8); g.fill(); break;
    case 'bun': g.beginPath(); g.arc(0, -36, 11, 0, TAU); g.fill(); g.beginPath(); g.moveTo(-26, -2); g.bezierCurveTo(-28, -34, 28, -34, 26, -2); g.bezierCurveTo(18, -22, -18, -22, -26, -2); g.fill(); break;
    case 'curly': for (let i = 0; i < 9; i++) { const a = PI + i * PI / 8; g.beginPath(); g.arc(Math.cos(a) * 24, -6 + Math.sin(a) * 26, 9, 0, TAU); g.fill(); } break;
    case 'bald': g.beginPath(); g.ellipse(-24, -6, 4, 10, 0, 0, TAU); g.ellipse(24, -6, 4, 10, 0, 0, TAU); g.fill(); break;
    case 'toque': g.fillStyle = '#f6f4ee'; g.fillRect(-22, -40, 44, 16); for (const [cx, cy, r] of [[-14, -50, 14], [0, -58, 16], [14, -50, 14]]) { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); } g.strokeStyle = '#d8d4c8'; g.lineWidth = 1; g.strokeRect(-22, -40, 44, 16); break;
  }
  if (o.mustache) { g.fillStyle = hairC; g.beginPath(); g.ellipse(-5, 11, 7, 3, 0.2, 0, TAU); g.ellipse(5, 11, 7, 3, -0.2, 0, TAU); g.fill(); }
  g.restore(); g.restore();
}
// a whole person, stylised (rounded limbs). (x, y) = between the feet. P: angles in radians,
// 0 = hanging straight down, + towards the right of the picture. { la: [shoulder, elbow], ra, ll: [hip, knee], rl, lean, head }
function figure(g, x, y, s, P = {}, o = {}) {
  const lw = (o.lw ?? 9) * s, col = o.col ?? '#222', skin = o.skin ?? '#e0a983';
  const seg = (x0, y0, a, l) => [x0 + Math.sin(a) * l, y0 + Math.cos(a) * l];
  const lean = P.lean ?? 0, hipY = y - 52 * s + (P.drop ?? 0) * s, hip = [x, hipY];
  const neck = [x + Math.sin(PI + lean) * 50 * s * -1 * -1, hipY - Math.cos(lean) * 50 * s];
  neck[0] = x + Math.sin(lean) * 50 * s;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const limb = (from, a, b, c1, c2, w, len = 27) => { const k = seg(from[0], from[1], a, len * s), e = seg(k[0], k[1], a + b, len * s); g.strokeStyle = c1; g.lineWidth = w; g.beginPath(); g.moveTo(from[0], from[1]); g.lineTo(k[0], k[1]); g.stroke(); g.strokeStyle = c2 ?? c1; g.beginPath(); g.moveTo(k[0], k[1]); g.lineTo(e[0], e[1]); g.stroke(); return e; };
  const legC = o.legs ?? col, armC = o.arms ?? col;
  const ll = P.ll ?? [0.15, 0], rl = P.rl ?? [-0.15, 0], la = P.la ?? [0.25, 0], ra = P.ra ?? [-0.25, 0];
  const f1 = limb(hip, ll[0], ll[1], legC, o.legs2, lw * 1.15), f2 = limb(hip, rl[0], rl[1], legC, o.legs2, lw * 1.15);
  if (o.shoes) { g.fillStyle = o.shoes; for (const f of [f1, f2]) { g.beginPath(); g.ellipse(f[0] + 4 * s, f[1] + 2 * s, 8 * s, 4 * s, 0, 0, TAU); g.fill(); } }
  // torso
  g.strokeStyle = o.body ?? col; g.lineWidth = lw * 2.3; g.beginPath(); g.moveTo(hip[0], hip[1] - 4 * s); g.lineTo(neck[0], neck[1] + 6 * s); g.stroke();
  const sh = [neck[0], neck[1] + 6 * s];
  const h1 = limb(sh, la[0], la[1], armC, o.arms2, lw, 23), h2 = limb(sh, ra[0], ra[1], armC, o.arms2, lw, 23);
  g.fillStyle = skin; for (const h of [h1, h2]) { g.beginPath(); g.arc(h[0], h[1], lw * 0.6, 0, TAU); g.fill(); }
  // head
  const hx = neck[0] + Math.sin(lean + (P.head ?? 0)) * 14 * s, hy = neck[1] - 12 * s;
  g.fillStyle = skin; g.beginPath(); g.arc(hx, hy, 11 * s, 0, TAU); g.fill();
  if (o.face !== false) { const fx = Math.sin(lean + (P.head ?? 0)) * 2 * s; g.fillStyle = '#1a1210'; g.beginPath(); g.arc(hx - 3.6 * s + fx, hy - 1 * s, 1.3 * s, 0, TAU); g.arc(hx + 3.6 * s + fx, hy - 1 * s, 1.3 * s, 0, TAU); g.fill(); g.strokeStyle = '#7a2a22'; g.lineWidth = 1.2 * s; g.beginPath(); g.arc(hx + fx, hy + 3 * s, 3 * s, 0.4, PI - 0.4); g.stroke(); }
  if (o.hair) { g.fillStyle = o.hair; g.beginPath(); g.arc(hx, hy - 2 * s, 11.5 * s, PI * 1.05, PI * 1.95); g.fill(); }
  if (o.hat) o.hat(g, hx, hy, s);
  return { hands: [h1, h2], head: [hx, hy], feet: [f1, f2] };
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, gg = n >> 8 & 255, b = n & 255;
  const f = v => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(r)},${f(gg)},${f(b)})`;
}
// TV studio / ad furniture
function burst(g, x, y, r, col, text1, text2, rot = -0.2, n = 14) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.fillStyle = '#000'; star(g, 3, 3, r, r * 0.8, n); g.fill();
  g.fillStyle = col; star(g, 0, 0, r, r * 0.8, n); g.fill();
  text(g, text1, 0, text2 ? -r * 0.18 : 0, r * 0.42, '#111', { font: F.heavy, max: r * 1.4 });
  if (text2) text(g, text2, 0, r * 0.28, r * 0.3, '#111', { font: F.heavy, max: r * 1.4 });
  g.restore();
}
function phoneNo(g, s, x, y, size, col, bg) {
  font(g, size, { font: F.heavy }); const w = mw(g, s);
  g.fillStyle = bg; rr(g, x - w / 2 - 10, y - size * 0.7, w + 20, size * 1.4, 6); g.fill();
  text(g, s, x, y + 1, size, col, { font: F.heavy });
}

// ------------------------------------------------------------------ the channels
// Each: { n, key, name, len (s), audio (file key or null), init() -> state, draw(g, t, st) }.
// t runs 0..len and matches the soundtrack (times marked SYNC in channels.py).
const CHANNELS = [];
const def = c => CHANNELS.push(c);

// shared bits
function noiseTile(seed, w = 128, h = 96, a = 255) {
  return layer(w, h, (g) => { const im = g.createImageData(w, h), r = rng(seed); for (let i = 0; i < im.data.length; i += 4) { const v = r() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = a; } g.putImageData(im, 0, 0); });
}
const SNOW = [];   // a few frames of snow, drawn big with no smoothing
function snow(g, t, alpha = 1) {
  if (!SNOW.length) for (let i = 0; i < 4; i++) SNOW.push(noiseTile(99 + i, 160, 120));
  g.save(); g.globalAlpha = alpha; g.imageSmoothingEnabled = false;
  const f = SNOW[(t * 30 | 0) % 4], ox = (hash(t * 7 | 0) * 40) | 0;
  g.drawImage(f, -ox, 0, W + 60, H);
  g.globalAlpha = alpha * 0.25; g.fillStyle = '#000'; const by = ((t * 140) % (H + 80)) - 40; g.fillRect(0, by, W, 30);
  g.restore();
}
function vignetteIn(g, a = 0.6) { g.fillStyle = rad(g, W / 2, H / 2, H * 0.35, W * 0.7, [[0, 'rgba(0,0,0,0)'], [1, `rgba(0,0,0,${a})`]]); g.fillRect(0, 0, W, H); }
function fadeBlack(g, a) { if (a <= 0) return; g.fillStyle = `rgba(0,0,0,${clamp(a)})`; g.fillRect(0, 0, W, H); }
function flash(g, a, col = '255,255,255') { if (a <= 0) return; g.fillStyle = `rgba(${col},${clamp(a)})`; g.fillRect(0, 0, W, H); }
function bug(g, s, col = 'rgba(255,255,255,.55)') { text(g, s, W - 18, H - 22, 15, col, { align: 'right', font: F.heavy }); }
function splat(g, x, y, r, seed, col = '#8a0d0d') {
  const R = rng(seed); g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  for (let i = 0; i < 7; i++) { const a = R() * TAU, d = r * (0.8 + R() * 1.4), s = r * (0.15 + R() * 0.3); g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, s, 0, TAU); g.fill(); }
}

// ---------------------------------------------------------------- CH 2 news
const NEWS_CC = [
  [6.3, 9.6, 'Good evening. Our top story: a local man has been found.', 0],
  [9.8, 13.8, 'Police say he was found in several locations.', 1],
  [14.0, 15.8, "We'll keep you posted.", 0],
  [16.3, 20.0, 'Experts are warning residents to stay out of basements.', 1],
  [20.2, 25.5, 'The experts were last seen going into a basement.', 0],
  [26.3, 30.0, 'Meat prices fell sharply today...', 0],
  [30.2, 35.5, "...as did three shoppers at Hank's Meat Market.", 1],
  [36.3, 40.0, 'In sports: the Gristleton Rippers won three to one.', 1],
  [40.2, 43.8, 'The one has not been found.', 0],
];
const NEWS_TICK = '  ●  BASEMENT DEATHS UP 400%. EXPERTS: "STOP GOING IN BASEMENTS"  ●  MISSING: ONE LEFT ARM, ANSWERS TO "LEFTY"  ●  WEATHER: OVERCAST, CHANCE OF SCREAMS  ●  POLICE ASK RESIDENTS TO STOP "HELPING"  ●  TONIGHT ON 10: THE THING FROM THE SEPTIC TANK  ●  LOCAL BUTCHER WINS "MOST TRUSTED FACE" (NOT HIS)  ●  CHAINSAW JUGGLING FINALS, LIVE ON 17';
def({
  n: 2, key: 'news', name: 'KGOR 2 NEWS', len: 48,
  init() {
    const studio = layer(W, H, (g) => {
      g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#0b1a3a'], [0.6, '#12305e'], [1, '#081428']]); g.fillRect(0, 0, W, H);
      // night city through the big window
      const R = rng(5);
      g.fillStyle = '#071021'; for (let x = 0; x < W; x += 18 + R() * 20) { const h = 60 + R() * 120, w = 16 + R() * 26; g.fillRect(x, 250 - h, w, h + 20); g.fillStyle = 'rgba(255,214,120,.55)'; for (let yy = 250 - h + 6; yy < 250; yy += 9) for (let xx = x + 3; xx < x + w - 4; xx += 6) if (R() < 0.35) g.fillRect(xx, yy, 3, 4); g.fillStyle = '#071021'; }
      g.strokeStyle = 'rgba(120,170,255,.25)'; g.lineWidth = 1; for (let x = 0; x < W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 260); g.stroke(); }
      g.fillStyle = 'rgba(30,60,120,.35)'; g.fillRect(0, 0, W, 260);
      g.fillStyle = lin(g, 0, 240, 0, 260, [[0, '#2a4a8a'], [1, '#0c1c3c']]); g.fillRect(0, 240, W, 20);
    });
    const desk = layer(W, 140, (g) => {
      g.fillStyle = lin(g, 0, 0, 0, 140, [[0, '#d8dde6'], [0.08, '#5c6f96'], [0.4, '#223358'], [1, '#0d1730']]);
      g.beginPath(); g.moveTo(0, 18); g.quadraticCurveTo(W / 2, -6, W, 18); g.lineTo(W, 140); g.lineTo(0, 140); g.fill();
      g.fillStyle = '#b8222a'; rr(g, W / 2 - 46, 40, 92, 46, 6); g.fill();
      text(g, '2', W / 2 - 18, 63, 40, '#fff', { font: F.heavy }); text(g, 'KGOR', W / 2 + 18, 63, 15, '#fff', { font: F.heavy });
    });
    const logo = layer(220, 220, (g) => {
      g.translate(110, 110);
      g.fillStyle = rad(g, -20, -20, 10, 100, [[0, '#ff5a5a'], [1, '#8a0a12']]); g.beginPath(); g.arc(0, 0, 96, 0, TAU); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 96, 0, TAU); g.stroke();
      text(g, '2', 0, 8, 150, '#fff', { font: F.heavy, stroke: '#5a0008', sw: 6 });
    });
    const boxes = [
      layer(180, 120, (g) => { g.fillStyle = '#6a0f14'; g.fillRect(0, 0, 180, 120); g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath(); const P = [[90, 16], [104, 30], [100, 52], [130, 44], [150, 60], [120, 66], [112, 98], [100, 104], [94, 74], [80, 104], [66, 98], [74, 66], [42, 70], [30, 56], [62, 50], [78, 30]]; P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.stroke(); g.setLineDash([5, 5]); g.strokeStyle = '#f2d040'; g.strokeRect(8, 8, 164, 104); }),
      layer(180, 120, (g) => { g.fillStyle = '#1c2a1c'; g.fillRect(0, 0, 180, 120); g.fillStyle = '#3a3a2e'; for (let i = 0; i < 6; i++) g.fillRect(20 + i * 22, 24 + i * 14, 140 - i * 22, 10); g.fillStyle = '#000'; g.fillRect(118, 70, 50, 50); g.fillStyle = '#e22'; g.beginPath(); g.arc(150, 92, 4, 0, TAU); g.arc(136, 92, 4, 0, TAU); g.fill(); }),
      layer(180, 120, (g) => { g.fillStyle = '#efe9dc'; g.fillRect(0, 0, 180, 120); g.strokeStyle = '#bbb'; for (let y = 20; y < 120; y += 20) { g.beginPath(); g.moveTo(10, y); g.lineTo(170, y); g.stroke(); } g.strokeStyle = '#c4161c'; g.lineWidth = 4; g.beginPath(); g.moveTo(14, 24); g.lineTo(60, 34); g.lineTo(96, 30); g.lineTo(122, 78); g.lineTo(166, 108); g.stroke(); text(g, '$/lb', 30, 104, 14, '#333'); }),
      layer(180, 120, (g) => { g.fillStyle = '#123a1c'; g.fillRect(0, 0, 180, 120); g.fillStyle = '#e0b030'; g.beginPath(); g.moveTo(66, 24); g.lineTo(114, 24); g.quadraticCurveTo(112, 64, 90, 70); g.quadraticCurveTo(68, 64, 66, 24); g.fill(); g.fillRect(84, 70, 12, 18); g.fillRect(70, 88, 40, 8); g.fillStyle = '#e8c0a0'; rr(g, 84, 8, 10, 26, 5); g.fill(); text(g, '3-1', 145, 60, 22, '#fff', { font: F.heavy }); }),
    ];
    return { studio, desk, logo, boxes };
  },
  draw(g, t, st) {
    if (t < 6 || t >= 44) {   // titles / sting
      const u = t >= 44 ? t - 44 : t;
      g.fillStyle = lin(g, 0, 0, W, H, [[0, '#0a1430'], [1, '#26125a']]); g.fillRect(0, 0, W, H);
      g.save(); g.translate(W / 2, H / 2 - 20); g.rotate(t * 0.4);
      for (let i = 0; i < 16; i++) { g.rotate(TAU / 16); g.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(120,160,255,.08)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-40, -400); g.lineTo(40, -400); g.fill(); }
      g.restore();
      const a = t >= 44 ? eo(k01(u, 0, 0.5)) : bk(k01(u, 1.8, 2.3)), s = t >= 44 ? 0.7 : mix(2.2, 1, a);
      if (a > 0) { g.save(); g.globalAlpha = clamp(a); g.translate(W / 2, H / 2 - 30); g.scale(s * 0.9, s * 0.9); g.rotate((1 - a) * -2); g.drawImage(st.logo, -110, -110); g.restore(); }
      if (t < 44) {
        const b = bk(k01(u, 4.9, 5.3));
        if (b > 0) { g.save(); g.translate(W / 2, 300); g.scale(b, 1); g.fillStyle = '#c4161c'; g.fillRect(-200, -26, 400, 52); text(g, 'EYEWITLESS NEWS', 0, 2, 38, '#fff', { font: F.heavy, max: 380 }); g.restore(); }
        flash(g, pulse(u, 2.0, 0.3) * 0.8); flash(g, pulse(u, 5.0, 0.3) * 0.6);
      } else {
        g.fillStyle = '#c4161c'; g.fillRect(0, 280, W, 46); text(g, 'STAY WITH US', W / 2, 304, 30, '#fff', { font: F.heavy });
      }
      return;
    }
    g.drawImage(st.studio, 0, 0);
    const blink = (k) => ((t + k) % 4.7) < 0.12;
    bust(g, 150, 300, 1.05, { suit: '#22283a', tie: '#8a1a24', hair: '#4a3020', style: 'side', talk: talk(NEWS_CC, t, 0), blink: blink(0), look: 0.2, smile: 0.25 });
    bust(g, 368, 300, 1.0, { suit: '#6a1830', shirt: '#f4e8ec', tie: null, hair: '#c89a50', style: 'bob', talk: talk(NEWS_CC, t, 1), blink: blink(2.1), look: -0.2, skin: '#eab896', smile: 0.4 });
    g.drawImage(st.desk, 0, 250);
    // story box over the shoulder
    const si = t < 16 ? 0 : t < 26 ? 1 : t < 36 ? 2 : 3, s0 = [6, 16, 26, 36][si], ap = eo(k01(t, s0, s0 + 0.4));
    g.save(); g.translate(258, 92); g.scale(ap * 0.85, ap * 0.85);
    g.fillStyle = '#000'; g.fillRect(-94, -64, 188, 128); g.drawImage(st.boxes[si], -90, -60);
    g.fillStyle = '#c4161c'; g.fillRect(-94, 46, 188, 22); text(g, ['LOCAL MAN FOUND', 'BASEMENT SAFETY', 'MEAT PRICES', 'SPORTS'][si], 0, 58, 15, '#fff', { font: F.heavy });
    g.restore();
    // lower third for the first story
    const lt = k01(t, 6.5, 7) * (1 - k01(t, 13.5, 14));
    if (lt > 0) { g.fillStyle = `rgba(196,22,28,${lt})`; g.fillRect(0, 262, 250 * lt, 30); text(g, 'CHET BLADEWELL', 14, 277, 16, `rgba(255,255,255,${lt})`, { align: 'left', font: F.heavy }); }
    const c = capAt(NEWS_CC, t); cc(g, c && c[2], H - 62);
    // ticker + clock
    ticker(g, NEWS_TICK, t, H - 34, 34, 70, '#7a0c12', '#ffe14a', 17, { font: F.heavy });
    g.fillStyle = '#c4161c'; g.fillRect(0, H - 34, 70, 34); text(g, 'LIVE', 35, H - 16, 18, '#fff', { font: F.heavy });
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(W - 92, 14, 78, 26); text(g, '11:47', W - 53, 28, 18, '#fff', { font: F.heavy });
    g.fillStyle = (t % 1 < 0.5) ? '#ff2a2a' : '#6a0000'; g.beginPath(); g.arc(W - 104, 27, 5, 0, TAU); g.fill();
  },
});

// ---------------------------------------------------------------- CH 3 weather
const WX_CC = [
  [0.5, 4.0, "Good evening! Let's check the Doppler 9000."],
  [4.2, 8.0, 'A cold front of... something is moving in from the west.'],
  [8.2, 11.3, 'Doppler shows heavy precipitation.'],
  [11.6, 15.5, 'It is red. It is warm. Stay indoors.'],
  [16.5, 21.5, 'Your five-day: mostly cloudy, with a blood moon Tuesday.'],
  [22.0, 27.5, 'Wednesday, a 40% chance of teeth. Bring a strong umbrella.'],
  [28.3, 31.8, 'Right now: 66 degrees and screaming.'],
];
def({
  n: 3, key: 'weather', name: 'STORM PANIC WEATHER', len: 32,
  init() {
    const map = layer(W, H, (g) => {
      g.fillStyle = '#1a3d66'; g.fillRect(0, 0, W, H);
      const R = rng(11);
      g.fillStyle = '#5d7d3c'; g.beginPath(); g.moveTo(60, 40); const pts = [[60, 40], [230, 30], [420, 50], [500, 120], [480, 300], [330, 340], [150, 330], [40, 260], [30, 140]];
      pts.forEach(([x, y]) => g.lineTo(x + (R() - 0.5) * 20, y + (R() - 0.5) * 20)); g.closePath(); g.fill();
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${90 + R() * 60 | 0},${110 + R() * 50 | 0},${50 + R() * 30 | 0},.35)`; g.beginPath(); g.arc(60 + R() * 420, 50 + R() * 270, 4 + R() * 14, 0, TAU); g.fill(); }
      g.fillStyle = '#2a5d96'; g.beginPath(); g.ellipse(330, 190, 46, 26, 0.3, 0, TAU); g.fill(); text(g, 'LAKE MORTEM', 330, 190, 11, '#cfe6ff', { style: 'italic' });
      g.strokeStyle = '#e8d070'; g.lineWidth = 2; g.beginPath(); g.moveTo(40, 200); g.bezierCurveTo(160, 160, 250, 260, 480, 220); g.moveTo(200, 40); g.lineTo(230, 330); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.4)'; g.setLineDash([4, 4]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(250, 30); g.bezierCurveTo(270, 150, 210, 230, 260, 340); g.stroke(); g.setLineDash([]);
      for (const [x, y, nm] of [[120, 110, 'GRISTLETON'], [300, 90, "BUTCHER'S HOLLOW"], [410, 160, 'NEW GORHAM'], [170, 250, 'CARVER FALLS'], [400, 280, 'BONEYARD']]) {
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill(); text(g, nm, x, y - 12, 12, '#fff', { stroke: '#000', sw: 3 });
      }
    });
    const blob = layer(200, 160, (g) => {
      const R = rng(4);
      for (const [col, sc] of [['rgba(40,200,60,.5)', 1], ['rgba(240,220,40,.6)', 0.7], ['rgba(230,40,30,.75)', 0.45], ['rgba(140,0,60,.8)', 0.22]]) {
        g.fillStyle = col; for (let i = 0; i < 18; i++) { const a = R() * TAU, d = R() * 60 * sc; g.beginPath(); g.ellipse(100 + Math.cos(a) * d * 1.3, 80 + Math.sin(a) * d, 26 * sc + R() * 16 * sc, 18 * sc + R() * 12 * sc, R(), 0, TAU); g.fill(); }
      }
    });
    return { map, blob };
  },
  draw(g, t, st) {
    const fc = t >= 16 && t < 28, now = t >= 28;
    if (!fc && !now) {
      g.drawImage(st.map, 0, 0);
      const bx = mix(-120, 300, t / 16);
      g.drawImage(st.blob, bx, 120, 260, 200); g.drawImage(st.blob, bx - 160, 30, 180, 140);
      g.save(); g.translate(300, 190); g.rotate(t * 2); g.fillStyle = lin(g, 0, 0, 260, 0, [[0, 'rgba(120,255,120,.35)'], [1, 'rgba(120,255,120,0)']]); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 300, -0.25, 0); g.fill(); g.restore();
      flash(g, pulse(t, 11.5, 0.12) + pulse(t, 11.75, 0.2) * 0.7);
    } else if (fc) {
      g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#123a78'], [1, '#061a3a']]); g.fillRect(0, 0, W, H);
      text(g, '5-DAY FORECAST', W / 2 + 60, 74, 24, '#fff', { font: F.heavy, shadow: 2 });
      const days = [['MON', 'CLOUDY', '62°'], ['TUE', 'BLOOD MOON', '59°'], ['WED', 'TEETH 40%', '61°'], ['THU', 'FOG. DO NOT ENTER', '55°'], ['FRI', '???', '??°']];
      days.forEach(([d, w, tmp], i) => {
        const x = 168 + i * 70, a = eo(k01(t, 16.3 + i * 0.25, 16.8 + i * 0.25));
        if (a <= 0) return;
        g.save(); g.globalAlpha = a; g.translate(x, 210 + (1 - a) * 40);
        g.fillStyle = 'rgba(255,255,255,.12)'; rr(g, -32, -100, 64, 200, 8); g.fill();
        text(g, d, 0, -82, 16, '#fff', { font: F.heavy });
        if (i === 0) { g.fillStyle = '#ddd'; for (const [cx, cy, r] of [[-10, -34, 14], [8, -38, 16], [0, -28, 14]]) { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); } }
        if (i === 1) { g.fillStyle = rad(g, 0, -34, 4, 24, [[0, '#ff6040'], [1, '#8a0000']]); g.beginPath(); g.arc(0, -34, 20, 0, TAU); g.fill(); }
        if (i === 2) { g.fillStyle = '#999'; g.beginPath(); g.arc(0, -44, 16, PI, 0); g.fill(); g.fillStyle = '#fff'; for (let k = 0; k < 5; k++) { const yy = -30 + ((t * 30 + k * 13) % 40); g.beginPath(); g.moveTo(-14 + k * 7, yy); g.lineTo(-10 + k * 7, yy); g.lineTo(-12 + k * 7, yy + 6); g.fill(); } }
        if (i === 3) { g.fillStyle = 'rgba(220,220,220,.8)'; for (let k = 0; k < 3; k++) g.fillRect(-24, -46 + k * 10 + Math.sin(t * 2 + k) * 2, 48, 5); }
        if (i === 4) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, -34, 20, 11, 0, 0, TAU); g.fill(); g.fillStyle = '#600'; g.beginPath(); g.arc(Math.sin(t) * 6, -34, 7, 0, TAU); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(Math.sin(t) * 6, -34, 3, 0, TAU); g.fill(); }
        text(g, tmp, 0, 22, 26, '#ffd24a', { font: F.heavy });
        font(g, 12); const lines = wrap(g, w, 58); lines.forEach((l, k) => text(g, l, 0, 56 + k * 14, 12, '#fff'));
        g.restore();
      });
    } else {
      g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#4a0a0a'], [1, '#120000']]); g.fillRect(0, 0, W, H);
      text(g, 'CURRENTLY', W / 2 + 60, 110, 22, '#fff', { font: F.heavy });
      text(g, '66°', W / 2 + 60, 180, 86, '#ffd24a', { font: F.heavy, shadow: 4 });
      text(g, 'AND SCREAMING', W / 2 + 60, 250, 30, '#fff', { font: F.heavy, max: 300 });
    }
    // the forecaster, pointing
    const pa = Math.sin(t * 1.3) * 0.12 + (fc || now ? -0.35 : 0), shx = 112, shy = 268, ex = shx + Math.cos(-0.5 + pa) * 70, ey = shy + Math.sin(-0.5 + pa) * 70;
    g.strokeStyle = '#b01828'; g.lineWidth = 22; g.lineCap = 'round'; g.beginPath(); g.moveTo(shx, shy); g.lineTo(ex, ey); g.stroke();
    g.strokeStyle = '#e9b08c'; g.lineWidth = 12; g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + Math.cos(-0.5 + pa) * 16, ey + Math.sin(-0.5 + pa) * 16); g.stroke();
    g.strokeStyle = '#ddd'; g.lineWidth = 3; g.beginPath(); g.moveTo(ex + Math.cos(-0.5 + pa) * 12, ey + Math.sin(-0.5 + pa) * 12); g.lineTo(ex + Math.cos(-0.5 + pa) * 70, ey + Math.sin(-0.5 + pa) * 70); g.stroke();
    bust(g, 70, 384, 1.05, { suit: '#b01828', shirt: '#fff', tie: null, hair: '#e8c060', style: 'bob', skin: '#e9b08c', talk: talk(WX_CC, t), blink: (t % 3.5) < 0.12, smile: 0.7, teeth: true, look: 0.8 });
    // header
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(0, 0, W, 34);
    text(g, 'STORM PANIC WEATHER', 12, 18, 20, '#fff', { align: 'left', font: F.heavy });
    g.fillStyle = '#e0201a'; rr(g, W - 150, 6, 138, 22, 4); g.fill(); text(g, 'DOPPLER 9000', W - 81, 18, 15, '#fff', { font: F.heavy });
    const c = capAt(WX_CC, t); cc(g, c && c[2], H - 36);
  },
});

// ---------------------------------------------------------------- CH 4 cooking
const COOK_CC = [
  [4.3, 7.8, 'Hello friends! Welcome to my kitchen!'],
  [8.0, 11.8, 'Tonight: my famous Mystery Loaf. Start with two pounds of fresh meat.'],
  [12.3, 15.8, 'Chop it nice and fine...'],
  [16.0, 19.8, '...until it stops moving.'],
  [20.3, 23.8, 'Into the pan! Hear that sizzle?'],
  [24.0, 27.8, "That's not screaming. That's just the fat."],
  [28.3, 30.8, 'Plate it up...'],
  [31.2, 35.6, '...and garnish with something that looks back at you.'],
];
def({
  n: 4, key: 'cook', name: "COOKIN' WITH CHEF GRISTLE", len: 40,
  init() {
    const kitchen = layer(W, H, (g) => {
      g.fillStyle = '#e9e4d6'; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#b9b3a2'; g.lineWidth = 1.5; for (let y = 0; y < 300; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } for (let y = 0; y < 300; y += 24) for (let x = (y / 24 % 2) * 12; x < W; x += 24) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 24); g.stroke(); }
      const R = rng(8); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(120,90,40,${R() * 0.12})`; g.beginPath(); g.arc(R() * W, R() * 260, 6 + R() * 30, 0, TAU); g.fill(); }
      g.fillStyle = '#6a4a2a'; g.fillRect(20, 60, 150, 8); g.fillRect(350, 60, 150, 8);
      for (let i = 0; i < 5; i++) { const x = 30 + i * 28; g.fillStyle = ['#a03a20', '#d8c070', '#507a30', '#c0c0b0', '#7a2a4a'][i]; rr(g, x, 30, 20, 30, 3); g.fill(); g.fillStyle = '#ddd'; g.fillRect(x + 2, 26, 16, 6); }
      g.strokeStyle = '#555'; g.lineWidth = 3; for (const [x, kind] of [[370, 0], [405, 1], [440, 2], [475, 0]]) { g.beginPath(); g.moveTo(x, 68); g.lineTo(x, 120); g.stroke(); g.fillStyle = '#888'; if (kind === 0) { g.beginPath(); g.arc(x, 128, 10, 0, PI); g.fill(); } else if (kind === 1) { g.fillRect(x - 12, 114, 24, 34); } else { g.beginPath(); g.ellipse(x, 130, 8, 14, 0, 0, TAU); g.fill(); } }
      g.fillStyle = '#cfe3f0'; g.fillRect(200, 40, 110, 80); g.fillStyle = '#c03030'; for (let i = 0; i < 6; i++) g.fillRect(196 + i * 20, 36, 10, 88); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(200, 40, 110, 80);
      g.fillStyle = lin(g, 0, 300, 0, H, [[0, '#b88350'], [0.1, '#8a5a30'], [1, '#5a3618']]); g.fillRect(0, 300, W, 84);
      g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(0, 300, W, 3);
    });
    const title = layer(W, H, (g) => {
      for (let y = 0; y < H; y += 32) for (let x = 0; x < W; x += 32) { g.fillStyle = ((x + y) / 32) % 2 ? '#c41e1e' : '#f4efe4'; g.fillRect(x, y, 32, 32); }
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#f4efe4'; rr(g, 40, 110, W - 80, 160, 20); g.fill(); g.strokeStyle = '#c41e1e'; g.lineWidth = 6; g.stroke();
      text(g, "Cookin' with", W / 2, 150, 34, '#c41e1e', { font: F.script, weight: 'normal' });
      text(g, 'CHEF GRISTLE', W / 2, 210, 54, '#2a1a10', { font: F.heavy, max: W - 110 });
      text(g, 'brought to you by HANK’S MEAT MARKET', W / 2, 250, 13, '#6a4a2a', { style: 'italic' });
    });
    return { kitchen, title };
  },
  draw(g, t, st) {
    if (t < 4 || t >= 36) {
      const u = t >= 36 ? t - 36 : t;
      g.drawImage(st.title, 0, 0);
      const hat = bk(k01(u, 3.0, 3.35));
      if (hat > 0) { g.save(); g.translate(W / 2, 96); g.scale(hat, hat); g.fillStyle = '#fff'; g.fillRect(-26, -10, 52, 18); for (const [cx, cy, r] of [[-16, -22, 16], [0, -32, 19], [16, -22, 16]]) { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); } g.restore(); }
      if (t >= 36) { g.fillStyle = '#2a1a10'; g.fillRect(0, 300, W, 50); text(g, 'NEXT WEEK: FINGER FOODS', W / 2, 326, 26, '#ffd24a', { font: F.heavy }); }
      flash(g, pulse(u, 3.0, 0.25) * 0.5);
      return;
    }
    g.drawImage(st.kitchen, 0, 0);
    // stains on the wall build up while chopping
    const chops = t < 12 ? 0 : Math.min(16, Math.floor((t - 12) / 0.5) + 1);
    for (let i = 0; i < chops; i++) splat(g, 150 + hash(i) * 220, 120 + hash(i + 9) * 120, 2 + hash(i + 3) * 5, i + 1, 'rgba(130,10,10,.85)');
    const chopping = t >= 11.5 && t < 19.75, ph = chopping ? (((t - 12) % 0.5) + 0.5) % 0.5 / 0.5 : 0;
    // chef
    const tk = talk(COOK_CC, t);
    bust(g, 256, 330, 1.25, { suit: '#f3f1ea', shirt: null, tie: null, lapel: false, hair: '#2a1a10', style: 'toque', mustache: true, talk: tk, blink: (t % 3.9) < 0.12, skin: '#e8a882', smile: 0.5, brows: chopping ? 0.8 : 0 });
    g.fillStyle = '#c8c2b4'; for (const y of [-60, -40, -20]) { g.beginPath(); g.arc(256 - 26, 330 + y * 1.25, 4, 0, TAU); g.arc(256 + 26, 330 + y * 1.25, 4, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(140,12,12,.7)'; for (let i = 0; i < Math.min(chops, 8); i++) splat(g, 220 + hash(i + 40) * 70, 280 + hash(i + 50) * 40, 3 + hash(i) * 4, i + 30, 'rgba(140,12,12,.8)');
    // counter top: board, meat, cleaver
    if (t < 20) {
      g.fillStyle = '#c89a60'; rr(g, 150, 312, 212, 34, 6); g.fill(); g.fillStyle = '#a87a40'; g.fillRect(150, 338, 212, 8);
      const pieces = chops;
      g.fillStyle = '#c86a6a'; g.beginPath(); g.ellipse(250 - pieces * 2, 318, 54 - pieces * 2.5, 16, 0, 0, TAU); g.fill();
      g.fillStyle = '#e8a0a0'; g.beginPath(); g.ellipse(240 - pieces * 2, 312, 30 - pieces, 6, 0, 0, TAU); g.fill();
      if (pieces < 6) { g.strokeStyle = '#2a4a8a'; g.lineWidth = 1.5; text(g, 'MOM', 262, 322, 10, '#2a4a8a', { font: F.script, weight: 'normal' }); }
      for (let i = 0; i < pieces; i++) { g.fillStyle = i % 2 ? '#b85a5a' : '#d07a7a'; g.beginPath(); g.ellipse(300 + (i % 5) * 9, 314 + (i / 5 | 0) * 7, 5, 3.5, 0, 0, TAU); g.fill(); }
      // cleaver arm
      const up = chopping ? (ph < 0.55 ? Math.sin(ph / 0.55 * PI / 2) : Math.cos((ph - 0.55) / 0.45 * PI / 2)) : 0.6;   // strikes on the beat
      const hx = 304, hy = mix(318, 180, up);
      g.strokeStyle = '#f3f1ea'; g.lineWidth = 22; g.lineCap = 'round'; g.beginPath(); g.moveTo(318, 236); g.lineTo(hx + 6, hy); g.stroke();
      g.fillStyle = '#e8a882'; g.beginPath(); g.arc(hx, hy, 11, 0, TAU); g.fill();
      g.fillStyle = '#3a2214'; g.fillRect(hx - 3, hy - 22, 7, 22);
      g.fillStyle = lin(g, hx - 40, 0, hx, 0, [[0, '#d8dde2'], [0.5, '#8a9096'], [1, '#c8ccd0']]); g.fillRect(hx - 48, hy - 6, 44, 30);
      g.fillStyle = 'rgba(140,10,10,.8)'; g.fillRect(hx - 48, hy + 14, 44 * clamp(chops / 6), 10);
      if (chopping && t >= 12 && ph < 0.12) { for (let i = 0; i < 6; i++) { const a = -PI / 2 + (hash(i + t) - 0.5) * 2.4, d = ph / 0.12 * 40; g.fillStyle = '#a01010'; g.beginPath(); g.arc(300 + Math.cos(a) * d, 316 + Math.sin(a) * d, 2.5, 0, TAU); g.fill(); } }
    } else if (t < 28) {
      // stove: pan
      g.fillStyle = '#222'; rr(g, 140, 318, 232, 30, 4); g.fill();
      g.strokeStyle = '#2a2a2a'; g.lineWidth = 10; g.beginPath(); g.moveTo(352, 316); g.lineTo(430, 300); g.stroke();
      g.fillStyle = '#3a3a3e'; g.beginPath(); g.ellipse(256, 316, 100, 22, 0, 0, TAU); g.fill();
      g.fillStyle = '#1a1a1c'; g.beginPath(); g.ellipse(256, 312, 90, 17, 0, 0, TAU); g.fill();
      for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#7a3a1a' : '#9a4a22'; g.beginPath(); g.ellipse(200 + (i % 6) * 22 + Math.sin(t * 9 + i) * 1.5, 308 + (i / 6 | 0) * 8, 9, 5, 0, 0, TAU); g.fill(); }
      for (let i = 0; i < 8; i++) { const u = ((t * 0.7 + i / 8) % 1); g.fillStyle = `rgba(255,255,255,${0.35 * (1 - u)})`; g.beginPath(); g.arc(210 + i * 14 + Math.sin(u * 6 + i) * 10, 300 - u * 140, 8 + u * 26, 0, TAU); g.fill(); }
      for (let i = 0; i < 6; i++) { const u = (t * 3 + i * 0.37) % 1; g.fillStyle = '#ffeaa0'; g.beginPath(); g.arc(256 + (hash(i * 7 + (t * 3 | 0)) - 0.5) * 160, 306 - Math.sin(u * PI) * 40, 1.6, 0, TAU); g.fill(); }
    } else {
      // plating
      const rise = eo(k01(t, 28, 28.8));
      g.fillStyle = '#f4f2ee'; g.beginPath(); g.ellipse(256, 330, 120, 22, 0, 0, TAU); g.fill(); g.strokeStyle = '#2a5aa0'; g.lineWidth = 3; g.beginPath(); g.ellipse(256, 330, 108, 18, 0, 0, TAU); g.stroke();
      g.save(); g.translate(256, 330 - 24 * rise);
      g.fillStyle = lin(g, 0, -40, 0, 10, [[0, '#9a4a2a'], [1, '#5a2410']]); rr(g, -70, -36, 140, 44, 16); g.fill();
      g.fillStyle = 'rgba(255,220,160,.25)'; rr(g, -60, -34, 120, 8, 4); g.fill();
      const eye = bk(k01(t, 31.0, 31.35));
      if (eye > 0) { g.save(); g.translate(0, -44); g.scale(eye, eye); g.fillStyle = '#4a8a2a'; for (const a of [-0.8, 0, 0.8]) { g.beginPath(); g.ellipse(Math.sin(a) * 14, -2, 10, 4, a, 0, TAU); g.fill(); } g.fillStyle = '#fafafa'; g.beginPath(); g.arc(0, -6, 11, 0, TAU); g.fill(); g.fillStyle = '#3a7ac0'; g.beginPath(); g.arc(Math.sin(t * 1.7) * 3, -6, 5, 0, TAU); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(Math.sin(t * 1.7) * 3, -6, 2.3, 0, TAU); g.fill(); g.strokeStyle = '#c03030'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-10, -4); g.lineTo(-5, -6); g.moveTo(9, -9); g.lineTo(4, -7); g.stroke(); g.restore(); }
      g.restore();
      for (let i = 0; i < 6; i++) { const a = k01(t, 28 + i * 0.1, 29.5 + i * 0.1); if (a > 0 && a < 1) { g.fillStyle = `rgba(255,255,200,${1 - a})`; star(g, 160 + i * 38, 290 - a * 40, 6, 2, 4); g.fill(); } }
    }
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0, 150, 26); text(g, 'CHEF GRISTLE', 10, 14, 14, '#fff', { align: 'left', font: F.heavy });
    const c = capAt(COOK_CC, t); cc(g, c && c[2], 40);
  },
});

// ---------------------------------------------------------------- CH 5 home shopping
const SHOP_DINGS = [5.5, 8.0, 11.0, 14.5, 17.0, 25.0, 28.0, 33.0, 36.5];
const SHOP_CC = [
  [0.5, 4.5, 'Welcome back to TeleShop 5! Operators are standing by!'],
  [4.7, 9.5, "Grandpa's Organ Cooler keeps organs fresh for 48 hours!"],
  [10.0, 13.8, 'And tonight only, the price is dropping!'],
  [14.0, 19.5, 'Kidneys, livers, a spare heart. Whatever you happen to have!'],
  [20.5, 24.8, 'Next up: Giggles! The porcelain clown!'],
  [25.0, 29.5, 'Each one hand-painted and individually haunted.'],
  [31.0, 35.5, 'Three easy payments! Forever!'],
  [36.0, 39.5, 'Giggles is already in your house. Please call.'],
];
def({
  n: 5, key: 'shop', name: 'TELESHOP 5', len: 40,
  init() {
    const set = layer(W, H, (g) => {
      g.fillStyle = lin(g, 0, 0, W, H, [[0, '#3a0a5a'], [0.6, '#1a0a3a'], [1, '#0a1a4a']]); g.fillRect(0, 0, W, H);
      g.fillStyle = rad(g, 170, 120, 10, 220, [[0, 'rgba(255,220,255,.35)'], [1, 'rgba(255,220,255,0)']]); g.fillRect(0, 0, W, H);
      for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(255,255,255,.08)'; star(g, rng(i)() * 300, rng(i + 50)() * 200, 6, 2, 4); g.fill(); }
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(326, 46, 176, 260);
      g.fillStyle = lin(g, 0, 270, 0, 300, [[0, '#d0c0e0'], [1, '#5a4a7a']]); g.beginPath(); g.ellipse(170, 288, 110, 22, 0, 0, TAU); g.fill();
    });
    return { set };
  },
  draw(g, t, st) {
    g.drawImage(st.set, 0, 0);
    const B = t >= 20, u = B ? t - 20 : t, wob = Math.sin(t * 1.2);
    g.save(); g.translate(170, 230);
    if (!B) {   // Grandpa's Organ Cooler
      const sx = 0.85 + 0.15 * Math.cos(t * 1.2);
      g.scale(sx, 1);
      g.fillStyle = '#d42a2a'; rr(g, -80, -60, 160, 110, 10); g.fill();
      g.fillStyle = '#f6f2ea'; rr(g, -84, -78, 168, 26, 8); g.fill(); g.fillRect(-80, -12, 160, 8);
      g.fillStyle = '#bbb'; rr(g, -30, -88, 60, 12, 5); g.fill();
      g.fillStyle = '#fff'; rr(g, -56, 4, 112, 36, 4); g.fill();
      text(g, "GRANDPA'S", 0, 14, 12, '#c41e1e', { font: F.heavy }); text(g, 'ORGAN COOLER', 0, 30, 14, '#222', { font: F.heavy });
      g.fillStyle = '#c41e1e'; g.beginPath(); g.moveTo(-70, -30); g.bezierCurveTo(-76, -42, -60, -46, -60, -36); g.bezierCurveTo(-60, -46, -44, -42, -50, -30); g.lineTo(-60, -20); g.fill();
    } else {     // Giggles the clown
      const bob = Math.sin(t * 2) * 3;
      g.fillStyle = '#2a6ad0'; g.beginPath(); g.moveTo(-50, 50); g.lineTo(-36, -20); g.lineTo(36, -20); g.lineTo(50, 50); g.fill();
      g.fillStyle = '#ffd200'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0, -6 + i * 14, 4, 0, TAU); g.fill(); }
      g.fillStyle = '#fff'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(-34 + i * 8.5, -22, 7, 0, TAU); g.fill(); }
      g.save(); g.translate(0, -60 + bob);
      g.fillStyle = '#2ab0e0'; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(s * (34 + i * 3), -10 + i * 8, 10, 0, TAU); g.fill(); }
      g.fillStyle = '#f8f4ec'; g.beginPath(); g.ellipse(0, 0, 34, 38, 0, 0, TAU); g.fill();
      const lookX = Math.sin(t * 0.7) * 1.5, wrong = (u % 5.3) > 5.0;
      for (const s of [-1, 1]) { g.fillStyle = '#2a2a6a'; g.beginPath(); g.moveTo(s * 13, -22); g.lineTo(s * 18, -6); g.lineTo(s * 8, -6); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(s * 13, -8, 7, wrong && s > 0 ? 1 : 6, 0, 0, TAU); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(s * 13 + lookX, -7, 3, 0, TAU); g.fill(); }
      g.fillStyle = '#e01818'; g.beginPath(); g.arc(0, 6, 8, 0, TAU); g.fill();
      g.strokeStyle = '#c01020'; g.lineWidth = 4; g.beginPath(); g.arc(0, 12, 18, 0.3, PI - 0.3); g.stroke();
      g.strokeStyle = 'rgba(60,40,30,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(10, -30); g.lineTo(16, -18); g.lineTo(13, -10); g.stroke();
      g.restore();
    }
    g.restore();
    // price panel
    const lefts = B ? 666 - SHOP_DINGS.filter(d => d >= 20 && d <= t).length * 37 : 12 - SHOP_DINGS.filter(d => d < 20 && d <= t).length * 2;
    const sold = 1204 + SHOP_DINGS.filter(d => d <= t).length * 37 + Math.floor(t * 1.3);
    text(g, B ? "'GIGGLES'" : "GRANDPA'S", 414, 66, 18, '#fff', { font: F.heavy, max: 160 });
    text(g, B ? 'PORCELAIN CLOWN' : 'ORGAN COOLER', 414, 86, 15, '#ffd24a', { font: F.heavy, max: 160 });
    text(g, 'ITEM #' + (B ? '666-013' : '204-551'), 414, 106, 11, '#ccc');
    const drop = B ? 31 : 10, dropped = t >= drop, dp = eo(k01(t, drop, drop + 0.5));
    const old = B ? '$89.99' : '$199.99', nw = B ? '3 x $29.99' : '$49.99';
    if (!dropped) text(g, old, 414, 150, 38, '#ffd24a', { font: F.heavy, shadow: 2, max: 160 });
    else {
      text(g, old, 414, 134, 20, '#bbb', { font: F.heavy }); g.strokeStyle = '#e02020'; g.lineWidth = 3; g.beginPath(); g.moveTo(370, 136); g.lineTo(458, 130); g.stroke();
      g.save(); g.translate(414, 170); g.scale(mix(2, 1, dp), mix(2, 1, dp)); text(g, nw, 0, 0, B ? 28 : 38, '#ffd24a', { font: F.heavy, shadow: 2, max: 168 }); g.restore();
      if (B) text(g, 'FOREVER', 414, 196, 13, '#ff8080', { font: F.heavy });
    }
    text(g, 'SOLD: ' + sold.toLocaleString('en-US'), 414, 226, 16, '#fff', { font: F.heavy });
    const din = SHOP_DINGS.some(d => t >= d && t < d + 0.35);
    if (din) { g.fillStyle = 'rgba(255,255,140,.25)'; g.fillRect(330, 212, 168, 28); }
    if ((t % 0.8) < 0.55) text(g, `ONLY ${lefts} LEFT!`, 414, 256, 17, '#ff4040', { font: F.heavy });
    phoneNo(g, '1-800-555-0105', 414, 288, 15, '#111', '#ffd24a');
    // host
    bust(g, 62, 384, 0.75, { suit: '#c02a7a', tie: null, shirt: '#ffe8f2', hair: '#f0c060', style: 'pomp', talk: talk(SHOP_CC, t), blink: (t % 3.3) < 0.12, skin: '#f0b898', smile: 0.8, teeth: true });
    g.fillStyle = '#e0201a'; rr(g, 12, 12, 140, 26, 4); g.fill(); text(g, 'TELESHOP 5', 82, 25, 17, '#fff', { font: F.heavy });
    if ((t % 1) < 0.6) { g.fillStyle = '#e0201a'; g.beginPath(); g.arc(168, 25, 6, 0, TAU); g.fill(); } text(g, 'LIVE', 196, 25, 13, '#fff', { font: F.heavy });
    const c = capAt(SHOP_CC, t); cc(g, c && c[2], H - 34, 17);
  },
});

// ---------------------------------------------------------------- CH 6 infomercial
def({
  n: 6, key: 'infomercial', name: 'CARVE-O-MATIC 9000', len: 36,
  init() {
    const grey = layer(W, H, (g) => { g.fillStyle = '#7a7a76'; g.fillRect(0, 0, W, H); g.fillStyle = '#5a5a56'; g.fillRect(0, 270, W, H); g.fillStyle = '#8a8a84'; g.fillRect(60, 60, 140, 110); g.strokeStyle = '#4a4a48'; g.lineWidth = 6; g.strokeRect(60, 60, 140, 110); g.fillStyle = '#9a9a94'; g.beginPath(); g.ellipse(300, 286, 150, 26, 0, 0, TAU); g.fill(); });
    const burstBg = layer(W, H, (g) => { g.fillStyle = '#e8c010'; g.fillRect(0, 0, W, H); g.translate(W / 2, H / 2); for (let i = 0; i < 24; i++) { g.rotate(TAU / 24); g.fillStyle = i % 2 ? '#f8d830' : '#e09808'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-60, -420); g.lineTo(60, -420); g.fill(); } });
    const studio = layer(W, H, (g) => { g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#0a3a6a'], [1, '#021428']]); g.fillRect(0, 0, W, H); g.fillStyle = lin(g, 0, 260, 0, H, [[0, '#e8e8f0'], [1, '#9a9aa8']]); g.fillRect(0, 266, W, H); g.fillStyle = 'rgba(255,255,255,.1)'; for (let x = 0; x < W; x += 40) g.fillRect(x, 0, 2, 266); });
    return { grey, burstBg, studio };
  },
  draw(g, t, st) {
    const knife = (x, y, s, rot, gleam = -1) => {
      g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
      g.fillStyle = '#1a1a1a'; rr(g, -14, 0, 28, 70, 8); g.fill(); g.fillStyle = '#c0a060'; for (const yy of [16, 34, 52]) { g.beginPath(); g.arc(0, yy, 3, 0, TAU); g.fill(); }
      g.fillStyle = lin(g, -20, 0, 20, 0, [[0, '#f8fafc'], [0.5, '#9aa2aa'], [1, '#e8ecf0']]);
      g.beginPath(); g.moveTo(-14, 0); g.lineTo(-16, -150); g.quadraticCurveTo(-8, -176, 18, -184); g.lineTo(14, 0); g.closePath(); g.fill();
      g.strokeStyle = '#6a7078'; g.lineWidth = 1.5; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(14, -6 - i * 13); g.lineTo(20, -12 - i * 13); g.stroke(); }
      if (gleam >= 0 && gleam <= 1) { g.fillStyle = 'rgba(255,255,255,.9)'; const yy = -180 * gleam; g.beginPath(); g.moveTo(-16, yy + 10); g.lineTo(16, yy); g.lineTo(16, yy - 8); g.lineTo(-16, yy + 2); g.fill(); }
      g.restore();
    };
    if (t < 8) {   // black and white misery
      g.drawImage(st.grey, 0, 0);
      const bent = t > 2.5, snapped = t > 6.0;
      bust(g, 170, 300, 1.25, { suit: '#4a4a48', shirt: '#cfcfca', tie: '#2a2a2a', hair: '#2a2a2a', style: 'side', skin: '#b4b4ae', brows: t > 2.5 ? -1 : -0.4, smile: t > 2.5 ? -0.8 : -0.3, look: 0.8, blink: (t % 2.6) < 0.12 });
      const saw = Math.sin(t * 12) * 6 * (t < 6 ? 1 : 0);
      g.strokeStyle = '#4a4a48'; g.lineWidth = 22; g.lineCap = 'round'; g.beginPath(); g.moveTo(222, 230); g.lineTo(236 + saw, 246); g.stroke();
      g.fillStyle = '#b4b4ae'; g.beginPath(); g.arc(238 + saw, 240, 10, 0, TAU); g.fill();
      g.fillStyle = '#5a4a44'; g.beginPath(); g.ellipse(300, 276, 46, 18, 0, 0, TAU); g.fill(); g.fillStyle = '#ddd'; g.beginPath(); g.ellipse(300, 282, 70, 14, 0, 0, TAU); g.fill(); g.fillStyle = '#4a3a34'; g.beginPath(); g.ellipse(300, 276, 40, 13, 0, 0, TAU); g.fill();
      g.strokeStyle = '#ccc'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(240 + saw, 236);
      if (!bent) g.lineTo(300, 272); else if (!snapped) g.quadraticCurveTo(290, 236, 304, 262); else { g.lineTo(262, 250); }
      g.stroke();
      if (snapped) { const u = t - 6; g.save(); g.translate(300 + u * 120, 240 - u * 200 + u * u * 300); g.rotate(u * 12); g.fillStyle = '#ccc'; g.fillRect(-14, -2, 28, 5); g.restore(); }
      g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 3; i++) g.fillRect((hash(i + (t * 8 | 0)) * W) | 0, 0, 1, H);
      if (t > 0.5) text(g, 'ARE YOU TIRED OF...', W / 2, 54, 34, '#fff', { font: F.heavy, stroke: '#000', sw: 5 });
      if (t > 3.5) text(g, '...KNIVES THAT ONLY CUT FOOD?', W / 2, 340, 28, '#fff', { font: F.heavy, stroke: '#000', sw: 5, max: W - 30 });
      if (snapped) { g.strokeStyle = '#e01010'; g.lineWidth = 10; g.beginPath(); g.moveTo(240, 150); g.lineTo(360, 270); g.moveTo(360, 150); g.lineTo(240, 270); g.stroke(); }
      return;
    }
    if (t < 9.5) {   // INTRODUCING
      g.drawImage(st.burstBg, 0, 0);
      text(g, 'INTRODUCING', W / 2, 60, 28, '#c41e1e', { font: F.heavy });
      const a = bk(k01(t, 8.0, 8.4));
      g.save(); g.translate(W / 2, 200); g.scale(a, a); g.rotate(-0.06);
      text(g, 'CARVE-O-MATIC', 0, -16, 50, '#fff', { font: F.heavy, stroke: '#7a0000', sw: 8, max: 470 }); text(g, '9000', 0, 40, 60, '#c41e1e', { font: F.heavy, stroke: '#fff', sw: 6 });
      g.restore();
      knife(W / 2 + 180, 360, 0.7, 0.5, k01(t, 9.0, 9.6));
      flash(g, pulse(t, 8.0, 0.35));
      return;
    }
    g.drawImage(st.studio, 0, 0);
    if (t < 22) {   // demos
      const i = Math.min(3, Math.floor((t - 9.5) / 3)), t0 = 10 + i * 3, u = t - t0;   // each object shows up half a second before the knife lands
      const label = ['IT CUTS A TOMATO!', 'A SHOE!', 'A TIN CAN!', 'A CINDER BLOCK!'][i];
      text(g, label, W / 2, 50, 36, '#ffd24a', { font: F.heavy, stroke: '#000', sw: 6 });
      const split = u > 0 ? eo(k01(u, 0, 0.6)) * 26 : 0;
      for (const sd of [-1, 1]) {
        g.save(); g.translate(256 + sd * split, 250); if (u > 0) g.rotate(sd * 0.12 * eo(k01(u, 0, 0.6)));
        g.beginPath(); g.rect(sd < 0 ? -100 : 0, -120, 100, 200); g.clip();
        if (i === 0) { g.fillStyle = '#d41a14'; g.beginPath(); g.arc(0, -10, 46, 0, TAU); g.fill(); g.fillStyle = '#2a8a2a'; star(g, 0, -54, 12, 5, 5); g.fill(); if (u > 0) { g.fillStyle = '#f04a30'; g.fillRect(-3, -54, 6, 90); } }
        if (i === 1) { g.fillStyle = '#4a2a14'; g.beginPath(); g.moveTo(-80, 10); g.lineTo(-70, -30); g.lineTo(-10, -34); g.lineTo(30, -10); g.lineTo(80, -6); g.lineTo(84, 10); g.closePath(); g.fill(); g.fillStyle = '#e8e0d0'; g.fillRect(-84, 10, 170, 9); g.strokeStyle = '#ddd'; g.lineWidth = 2; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(-40 + k * 10, -28); g.lineTo(-30 + k * 10, -18); g.stroke(); } }
        if (i === 2) { g.fillStyle = lin(g, -40, 0, 40, 0, [[0, '#8a9096'], [0.4, '#e8ecf0'], [1, '#6a7076']]); g.fillRect(-36, -56, 72, 96); g.fillStyle = '#2a7a3a'; g.fillRect(-36, -36, 72, 52); text(g, 'BEANS', 0, -10, 15, '#fff', { font: F.heavy }); }
        if (i === 3) { g.fillStyle = '#9a9a94'; g.fillRect(-80, -50, 160, 80); g.fillStyle = '#6a6a66'; g.fillRect(-60, -34, 40, 48); g.fillRect(20, -34, 40, 48); }
        g.restore();
      }
      if (u > 0 && u < 0.8) { const R = rng(i * 50 + 1); for (let k = 0; k < 14; k++) { const a = R() * TAU, d = u * (80 + R() * 120); g.fillStyle = i === 0 ? '#c01010' : i === 2 ? '#ffd860' : '#aaa'; g.beginPath(); g.arc(256 + Math.cos(a) * d, 240 + Math.sin(a) * d + u * u * 200, i === 0 ? 4 : 2.5, 0, TAU); g.fill(); } }
      const ka = u < 0 ? k01(u, -0.35, 0) : 1 - k01(u, 1.3, 1.9);
      knife(256 + 30, mix(30, 330, eo(ka)), 0.9, 0.1);
      flash(g, pulse(u, 0, 0.15) * 0.6);
    } else if (t < 28) {
      g.drawImage(st.burstBg, 0, 0);
      const sh = t < 23 ? (hash(t * 40) - 0.5) * 12 : 0;
      g.save(); g.translate(W / 2 + sh, 110 + sh); g.rotate(-0.08);
      g.fillStyle = '#c41e1e'; g.fillRect(-230, -50, 460, 100); text(g, 'BUT WAIT!', 0, -14, 44, '#fff', { font: F.heavy }); text(g, "THERE'S MORE!", 0, 28, 32, '#ffd24a', { font: F.heavy });
      g.restore();
      if (t > 23.5) { text(g, 'ORDER NOW AND GET A SECOND ONE', W / 2, 205, 22, '#111', { font: F.heavy, max: W - 30 }); knife(W / 2 - 60, 370, 0.6, -0.45); knife(W / 2 + 60, 370, 0.6, 0.45); }
      if (t > 25.5) text(g, 'FOR YOUR OTHER HAND!', W / 2, 238, 26, '#c41e1e', { font: F.heavy });
      flash(g, pulse(t, 22.0, 0.3) * 0.9);
    } else {
      g.fillStyle = '#0a2a5a'; g.fillRect(0, 0, W, H);
      text(g, 'ONLY 3 PAYMENTS OF', W / 2, 70, 26, '#fff', { font: F.heavy });
      g.save(); g.translate(W / 2, 140); const p = 1 + 0.06 * Math.sin(t * 8); g.scale(p, p); text(g, '$29.95', 0, 0, 74, '#ffd24a', { font: F.heavy, stroke: '#7a4a00', sw: 5 }); g.restore();
      phoneNo(g, '1-800-555-0199', W / 2, 220, 30, '#fff', '#c41e1e');
      text(g, 'NOT AVAILABLE IN STORES. OR MOST STATES.', W / 2, 266, 15, '#fff', { font: F.heavy });
      knife(80, 360, 0.55, -0.3, k01(t, 29, 29.6)); knife(W - 80, 360, 0.55, 0.3, k01(t, 30, 30.6));
      flash(g, pulse(t, 34.0, 0.3) * 0.7);
    }
    ticker(g, 'CARVE-O-MATIC IS NOT RESPONSIBLE FOR LOST FINGERS, HANDS, FRIENDSHIPS OR NEIGHBOURS. DO NOT POINT AT FACE. KEEP AWAY FROM CHILDREN, PETS AND EX-WIVES.', t, H - 22, 22, 90, 'rgba(0,0,0,.75)', '#ddd', 13);
  },
});

// ---------------------------------------------------------------- CH 7 nature documentary
const NAT_CC = [
  [6.0, 10.0, 'The spotted grass-goat grazes peacefully at dusk.'],
  [10.5, 15.0, 'She has one job: to keep being alive.'],
  [15.5, 19.5, 'So far, she is doing very well.'],
  [20.5, 24.5, 'But she is not alone.'],
  [25.0, 29.5, 'Something in the grass is also hungry.'],
  [33.5, 37.5, 'Nature is beautiful.'],
  [38.0, 41.8, 'Nature is also, mostly, teeth.'],
];
def({
  n: 7, key: 'nature', name: "NATURE'S BUTCHERS", len: 48,
  init() {
    const sky = layer(W, H, (g) => { g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#3a2a5a'], [0.35, '#d0603a'], [0.6, '#f0a050'], [1, '#f8c870']]); g.fillRect(0, 0, W, H); g.fillStyle = rad(g, 330, 220, 10, 90, [[0, 'rgba(255,250,210,1)'], [0.35, 'rgba(255,200,120,.9)'], [1, 'rgba(255,160,80,0)']]); g.fillRect(0, 0, W, H); });
    const hills = layer(W * 2, 140, (g) => { g.fillStyle = '#7a4a3a'; g.beginPath(); g.moveTo(0, 140); for (let x = 0; x <= W * 2; x += 16) g.lineTo(x, 70 + Math.sin(x * 0.006 * PI) * 20 + Math.sin(x * 0.021) * 8); g.lineTo(W * 2, 140); g.fill(); for (const x of [120, 460, 700, 900]) { g.fillStyle = '#2a1a1a'; g.fillRect(x, 40, 5, 50); g.beginPath(); g.ellipse(x + 2, 40, 46, 12, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(x - 16, 46, 26, 8, 0, 0, TAU); g.ellipse(x + 22, 44, 24, 8, 0, 0, TAU); g.fill(); } });
    const grass = layer(W * 2, 150, (g) => { const R = rng(3); g.fillStyle = '#6a4a1a'; g.fillRect(0, 60, W * 2, 90); for (let i = 0; i < 1400; i++) { const x = R() * W * 2, h = 20 + R() * 60, y = 150; g.strokeStyle = `rgb(${120 + R() * 80 | 0},${90 + R() * 50 | 0},${30 + R() * 20 | 0})`; g.lineWidth = 1 + R() * 1.5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (R() - 0.5) * 10, y - h / 2, x + (R() - 0.5) * 18, 150 - h - 30 * R()); g.stroke(); } });
    return { sky, hills, grass };
  },
  draw(g, t, st) {
    const shake = t > 30 && t < 31.6 ? (1.6 - (t - 30)) * 5 : 0, sx = (hash(t * 50) - 0.5) * shake, sy = (hash(t * 50 + 3) - 0.5) * shake;
    g.save(); g.translate(sx, sy);
    g.drawImage(st.sky, 0, 0);
    const pan = t * 3;
    g.drawImage(st.hills, -(pan * 0.3 % W), 190); g.drawImage(st.hills, -(pan * 0.3 % W) + W * 2, 190);
    // vultures after
    if (t > 33) for (let i = 0; i < 4; i++) { const a = t * 0.6 + i * 1.6, x = 260 + Math.cos(a) * (70 + i * 10), y = 80 + Math.sin(a) * 20; g.strokeStyle = '#1a1010'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x - 12, y - 4 + Math.sin(t * 6 + i) * 3); g.quadraticCurveTo(x - 4, y - 6, x, y); g.quadraticCurveTo(x + 4, y - 6, x + 12, y - 4 + Math.sin(t * 6 + i) * 3); g.stroke(); }
    const gx = 300 - pan * 0.2, gy = 282;
    g.save(); g.translate(gx, gy); g.scale(1.45, 1.45); g.translate(-gx, -gy);
    // the grass-goat
    if (t < 30.3) {
      const graze = (Math.sin(t * 0.9) + 1) / 2, alert = t > 27 ? 1 : 0, hd = alert ? 0 : graze;
      g.save(); g.translate(gx, gy);
      g.strokeStyle = '#8a5a2a'; g.lineWidth = 4; g.lineCap = 'round';
      for (const [lx, ph] of [[-26, 0], [-18, 1], [20, 2], [28, 3]]) { g.beginPath(); g.moveTo(lx, -6); g.lineTo(lx + Math.sin(t * 0.5 + ph) * 1, 30); g.stroke(); }
      g.fillStyle = '#b87a3a'; g.beginPath(); g.ellipse(0, -14, 40, 17, 0, 0, TAU); g.fill();
      g.fillStyle = '#f4e8d4'; g.beginPath(); g.ellipse(0, -4, 30, 7, 0, 0, TAU); g.fill();
      g.fillStyle = '#5a3416'; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(-24 + k * 9, -20 + (k % 2) * 5, 3, 0, TAU); g.fill(); }
      g.save(); g.translate(34, -24); g.rotate(-0.6 + hd * 1.6);
      g.fillStyle = '#b87a3a'; g.fillRect(0, -5, 26, 11);
      g.translate(26, 0); g.beginPath(); g.ellipse(6, 2, 13, 8, 0.3, 0, TAU); g.fill();
      g.strokeStyle = '#2a1a0a'; g.lineWidth = 3; g.beginPath(); g.moveTo(2, -4); g.bezierCurveTo(-4, -26, 10, -30, 14, -36); g.moveTo(-3, -3); g.bezierCurveTo(-10, -22, 0, -28, 2, -34); g.stroke();
      g.fillStyle = '#111'; g.beginPath(); g.arc(8, -1, 2, 0, TAU); g.fill();
      g.restore();
      g.strokeStyle = '#3a2a1a'; g.lineWidth = 3; g.beginPath(); g.moveTo(-40, -18); g.lineTo(-48, -10 + Math.sin(t * 9) * 4); g.stroke();
      g.restore();
    }
    // the lion, creeping, then the pounce, then lying fat
    if (false) {
      const u = k01(t, 20, 30), lx = mix(-80, gx - 150, u), ly = 330;
      g.save(); g.translate(lx, ly);
      g.fillStyle = '#c08838'; g.beginPath(); g.ellipse(0, 0, 46, 14, 0, 0, TAU); g.fill();
      g.fillStyle = '#6a3a14'; g.beginPath(); g.arc(46, -8, 20, 0, TAU); g.fill(); g.fillStyle = '#d09848'; g.beginPath(); g.arc(50, -6, 13, 0, TAU); g.fill();
      g.fillStyle = (t % 2 < 1.7) ? '#fff6a0' : '#5a3a14'; g.beginPath(); g.arc(56, -9, 2.2, 0, TAU); g.fill();
      g.restore();
    }
    if (t >= 30 && t < 33) {
      const u = k01(t, 30, 30.35), x = mix(gx - 150, gx, u), y = 320 - Math.sin(u * PI) * 70;
      if (u < 1) { g.fillStyle = '#c08838'; g.save(); g.translate(x, y); g.rotate(-0.4); g.beginPath(); g.ellipse(0, 0, 50, 15, 0, 0, TAU); g.fill(); g.fillStyle = '#6a3a14'; g.beginPath(); g.arc(48, -6, 22, 0, TAU); g.fill(); g.restore(); }
      const d = k01(t, 30.3, 33);
      g.fillStyle = `rgba(200,160,100,${0.9 * (1 - d)})`; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = 20 + d * 90; g.beginPath(); g.arc(gx + Math.cos(a) * r, gy - 10 + Math.sin(a) * r * 0.5, 22 + d * 20, 0, TAU); g.fill(); }
      g.fillStyle = `rgba(150,10,10,${0.7 * (1 - d)})`; for (let i = 0; i < 16; i++) { const a = hash(i) * TAU, r = d * (60 + hash(i + 4) * 80); g.beginPath(); g.arc(gx + Math.cos(a) * r, gy - 20 + Math.sin(a) * r * 0.6, 3 + hash(i + 2) * 5, 0, TAU); g.fill(); }
    }
    if (t >= 32.2 && t < 42.5) {
      g.save(); g.translate(gx - 10, 318);
      g.fillStyle = '#c08838'; g.beginPath(); g.ellipse(0, 0, 54, 22, 0, 0, TAU); g.fill();
      g.fillStyle = '#6a3a14'; g.beginPath(); g.arc(52, -14, 22, 0, TAU); g.fill(); g.fillStyle = '#d09848'; g.beginPath(); g.arc(56, -12, 14, 0, TAU); g.fill();
      g.strokeStyle = '#2a1a0a'; g.lineWidth = 2; g.beginPath(); g.arc(60, -14, 3, PI, 0); g.stroke();
      g.fillStyle = '#a02020'; g.beginPath(); g.ellipse(64, -2, 5, 2 + Math.sin(t * 5) * 1.5, 0, 0, TAU); g.fill();
      g.strokeStyle = '#2a1a0a'; g.lineWidth = 3; g.beginPath(); g.moveTo(-70, 2); g.bezierCurveTo(-62, -30, -50, -40, -40, -44); g.stroke();
      g.restore();
    }
    g.restore();
    g.drawImage(st.grass, -(pan % W), 250); g.drawImage(st.grass, -(pan % W) + W * 2, 250);
    if (t >= 20 && t < 30) {   // ears and eyes over the grass
      const u = k01(t, 20, 30), lx = mix(-40, gx - 120, u), ly = 286 + Math.sin(t * 0.7) * 3, peek = 0.6 + 0.4 * Math.sin(t * 0.9);
      g.fillStyle = '#6a3a14'; g.beginPath(); g.arc(lx, ly + 10 - peek * 10, 30, PI, 0); g.fill();
      g.fillStyle = '#c08838'; g.beginPath(); g.arc(lx, ly + 12 - peek * 10, 20, PI, 0); g.fill(); g.beginPath(); g.arc(lx - 16, ly - 8 - peek * 10, 7, 0, TAU); g.arc(lx + 16, ly - 8 - peek * 10, 7, 0, TAU); g.fill();
      g.fillStyle = (t % 2.3) < 2.1 ? '#fff6a0' : '#6a3a14'; g.beginPath(); g.ellipse(lx - 8, ly + 4 - peek * 10, 3.4, 2.2, 0, 0, TAU); g.ellipse(lx + 8, ly + 4 - peek * 10, 3.4, 2.2, 0, 0, TAU); g.fill();
      g.fillStyle = '#000'; g.fillRect(lx - 8.6, ly + 2 - peek * 10, 1.4, 4); g.fillRect(lx + 7.4, ly + 2 - peek * 10, 1.4, 4);
      g.lineCap = 'round'; for (let k = 0; k < 16; k++) { const bx = lx - 40 + k * 5.3, h = 30 + hash(k) * 26; g.strokeStyle = k % 3 ? '#a8803a' : '#8a6a2a'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(bx, 316); g.quadraticCurveTo(bx + Math.sin(t + k) * 3, 316 - h / 2, bx + (hash(k + 3) - 0.5) * 12, 316 - h); g.stroke(); }
    }
    if (t > 30 && t < 32) { g.fillStyle = 'rgba(100,70,30,.5)'; for (let i = 0; i < 10; i++) g.fillRect(gx - 80 + i * 16 + Math.sin(t * 40 + i) * 6, 270, 4, 60); }
    g.restore();
    // titles
    const ta = k01(t, 0.5, 1.5) * (1 - k01(t, 4.5, 5.5));
    if (ta > 0) { g.globalAlpha = ta; text(g, "NATURE'S BUTCHERS", W / 2, 120, 44, '#fff8e8', { font: F.serif, shadow: 3, max: W - 40 }); text(g, 'Episode 4: The Grass-Goat', W / 2, 166, 20, '#fff8e8', { font: F.serif, style: 'italic', weight: 'normal', shadow: 2 }); g.globalAlpha = 1; }
    if (t >= 42) {
      fadeBlack(g, 0.85 * k01(t, 42, 42.8));
      const a = k01(t, 42.5, 43.2) * (1 - k01(t, 47.2, 48));
      g.globalAlpha = a; text(g, 'NEXT WEEK', W / 2, 140, 22, '#d0a060', { font: F.serif }); text(g, 'THE OTTER', W / 2, 186, 46, '#fff', { font: F.serif }); text(g, 'Adorable. Also a monster.', W / 2, 232, 20, '#fff', { font: F.serif, style: 'italic', weight: 'normal' }); g.globalAlpha = 1;
    }
    const c = capAt(NAT_CC, t); cc(g, c && c[2], H - 40);
    vignetteIn(g, 0.45);
  },
});

// ---------------------------------------------------------------- CH 8 cartoon
function bunny(g, x, y, s, o = {}) {
  const sq = o.squash ?? 1, burnt = o.burnt, body = burnt ? '#1a1a1a' : '#f2f0f4', shadeC = burnt ? '#0a0a0a' : '#c8c4d2', inner = burnt ? '#2a2a2a' : '#f4a8c0';
  g.save(); g.translate(x, y); g.scale(s * (1 + (1 - sq) * 0.6), s * sq);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 2, 34, 6, 0, 0, TAU); g.fill();
  // feet, body, arms
  g.fillStyle = body; g.beginPath(); g.ellipse(-16, -2, 16, 7, 0, 0, TAU); g.ellipse(18, -2, 16, 7, 0, 0, TAU); g.fill();
  g.fillStyle = lin(g, -20, -70, 20, 0, [[0, body], [1, shadeC]]); g.beginPath(); g.ellipse(0, -34, 24, 32, 0, 0, TAU); g.fill();
  if (!burnt) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(2, -28, 14, 20, 0, 0, TAU); g.fill(); }
  g.strokeStyle = body; g.lineWidth = 8; g.lineCap = 'round';
  const arm = o.arm ?? 0; g.beginPath(); g.moveTo(-18, -46); g.lineTo(-30, -26 - arm * 30); g.moveTo(18, -46); g.lineTo(32, -26 - arm * 30); g.stroke();
  if (!burnt) { g.fillStyle = '#d4202a'; g.beginPath(); g.moveTo(0, -62); g.lineTo(-12, -68); g.lineTo(-12, -56); g.closePath(); g.moveTo(0, -62); g.lineTo(12, -68); g.lineTo(12, -56); g.closePath(); g.fill(); }
  // head + ears
  g.save(); g.translate(0, -84);
  for (const sd of [-1, 1]) { g.save(); g.rotate(sd * (0.18 + (o.ears ?? 0))); g.fillStyle = body; g.beginPath(); g.ellipse(sd * 10, -38, 9, 30, 0, 0, TAU); g.fill(); g.fillStyle = inner; g.beginPath(); g.ellipse(sd * 10, -36, 4.5, 22, 0, 0, TAU); g.fill(); g.restore(); }
  g.fillStyle = body; g.beginPath(); g.ellipse(0, 0, 24, 21, 0, 0, TAU); g.fill();
  const ey = o.eyesUp ? -4 : 0, bl = o.blink;
  for (const sd of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(sd * 8, -5, 6, bl ? 1 : 8, 0, 0, TAU); g.fill(); if (!bl) { g.fillStyle = '#111'; g.beginPath(); g.arc(sd * 8 + (o.look ?? 0) * 2, -4 + ey, o.wide ? 2 : 3.2, 0, TAU); g.fill(); } }
  if (!burnt) { g.fillStyle = '#f07090'; g.beginPath(); g.ellipse(0, 5, 4, 3, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.fillRect(-4, 11, 8, 6); g.strokeStyle = '#555'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 11); g.lineTo(0, 17); g.stroke(); for (const sd of [-1, 1]) for (const k of [-1, 1]) { g.beginPath(); g.moveTo(sd * 6, 6); g.lineTo(sd * 22, 4 + k * 4); g.stroke(); } }
  g.restore(); g.restore();
}
def({
  n: 8, key: 'toon', name: 'BONKERS BUNNY', len: 32,
  init() {
    const bg = layer(W, H, (g) => {
      g.fillStyle = lin(g, 0, 0, 0, 260, [[0, '#5ab0f0'], [1, '#b8e4ff']]); g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff'; for (const [x, y, s] of [[80, 60, 1], [300, 40, 1.3], [440, 90, 0.8]]) for (const [dx, dy, r] of [[0, 0, 22], [24, -8, 26], [50, 0, 20], [24, 8, 20]]) { g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, TAU); g.fill(); }
      g.fillStyle = '#7ac850'; g.beginPath(); g.moveTo(0, 240); g.bezierCurveTo(150, 200, 300, 260, W, 220); g.lineTo(W, H); g.lineTo(0, H); g.fill();
      g.fillStyle = '#5aa838'; g.beginPath(); g.moveTo(0, 290); g.bezierCurveTo(200, 270, 360, 300, W, 280); g.lineTo(W, H); g.lineTo(0, H); g.fill();
      g.fillStyle = '#e8c890'; g.beginPath(); g.moveTo(0, 330); g.bezierCurveTo(200, 316, 330, 340, W, 326); g.lineTo(W, 352); g.bezierCurveTo(330, 364, 200, 344, 0, 360); g.fill();
      g.fillStyle = '#3a8a2a'; for (let i = 0; i < 6; i++) { const x = 30 + i * 90; g.beginPath(); g.arc(x, 262, 14, PI, 0); g.fill(); }
    });
    return { bg };
  },
  draw(g, t, st) {
    if (t < 3.2) {
      for (let i = 9; i >= 0; i--) { g.fillStyle = i % 2 ? '#e8501a' : '#f8c020'; g.beginPath(); g.arc(W / 2, H / 2, 40 + i * 36 + (t * 60 % 72) - 36, 0, TAU); g.fill(); }
      const a = bk(k01(t, 0.2, 0.7));
      g.save(); g.translate(W / 2, 150); g.scale(a, a); g.rotate(-0.05);
      text(g, 'BONKERS', 0, -26, 66, '#fff', { font: F.heavy, stroke: '#3a1a6a', sw: 10 }); text(g, 'BUNNY', 0, 40, 60, '#ff5aa0', { font: F.heavy, stroke: '#3a1a6a', sw: 10 });
      g.restore();
      if (t > 1.5) text(g, "in “SOME BUNNY'S GONNA GET HURT”", W / 2, 290, 20, '#3a1a6a', { font: F.round, max: W - 30 });
      bunny(g, 430, 370, 0.8, { arm: 1, blink: (t % 1.3) < 0.1 });
      return;
    }
    g.drawImage(st.bg, 0, 0);
    let bx = 300, by = 340, o = {};
    if (t < 9.6) {   // stroll
      const k = Math.min(7, Math.floor((t - 3.2) / 0.8)), u = ((t - 3.2) % 0.8) / 0.8;
      bx = 70 + k * 30 + u * 30; by = 340 - Math.sin(u * PI) * 26; o = { look: 1, eyesUp: t > 8.8, wide: t > 8.8 };
      if (t > 8.0) { const s = k01(t, 8.0, 9.6); g.fillStyle = `rgba(0,0,0,${0.15 + s * 0.3})`; g.beginPath(); g.ellipse(300, 342, 20 + s * 50, 6 + s * 6, 0, 0, TAU); g.fill(); bx = Math.min(bx, 300); }
      bunny(g, bx, by, 1, o);
      if (t > 8.0) { const s = k01(t, 8.0, 9.6), py = mix(-200, 230, s * s); drawPiano(g, 300, py); }
    } else if (t < 14.4) {
      drawPiano(g, 300, 230, t < 9.9 ? (hash(t * 99) - 0.5) * 8 : 0);
      if (t < 12.8) {   // flat accordion walk out from under it
        const k = Math.max(0, Math.floor((t - 10.4) / 0.8) + 1), u = t < 10.4 ? 0 : ((t - 10.4) % 0.8) / 0.8;
        bunny(g, 340 + k * 34 + u * 12, 340, 1, { squash: 0.14 + Math.sin(u * PI) * 0.05 });
      } else { const u = k01(t, 12.8, 14.0), sq = mix(0.14, 1, eo(u)) + (u >= 1 ? 0 : Math.sin(u * 20) * 0.08 * u); bunny(g, 442, 340, 1, { squash: sq }); }
      if (t < 10.4) { const d = k01(t, 9.6, 10.4); g.fillStyle = `rgba(220,200,160,${1 - d})`; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(300 + Math.cos(i / 9 * TAU) * (40 + d * 60), 330 + Math.sin(i / 9 * TAU) * 14, 18 + d * 10, 0, TAU); g.fill(); } }
      if (t >= 14.0 && t < 14.4) { g.fillStyle = '#ffd200'; star(g, 442, 250, 30, 12, 8); g.fill(); text(g, 'POP!', 442, 250, 16, '#c00', { font: F.heavy }); }
    } else if (t < 19.2) {
      drawPiano(g, 120, 230);
      const flat = t >= 16;
      if (!flat) { bunny(g, 360, 340, 1, { smile: true, eyesUp: t > 15.4 }); const s = k01(t, 15.2, 16), ay = mix(-80, 255, s * s); drawAnvil(g, 360, ay); }
      else {
        bunny(g, 360, 340, 1, { squash: 0.12 }); drawAnvil(g, 360, 320);
        for (let i = 0; i < 5; i++) { const a = t * 4 + i / 5 * TAU; g.fillStyle = '#ffd200'; star(g, 360 + Math.cos(a) * 50, 280 + Math.sin(a) * 10, 9, 4, 5); g.fill(); }
        if (t > 17) { g.save(); g.translate(430, 300); g.rotate(0.1); g.fillStyle = '#8a5a2a'; g.fillRect(-2, 0, 4, 40); g.fillStyle = '#f4e8c8'; g.fillRect(-30, -24, 60, 30); text(g, 'HELP', 0, -9, 16, '#c00', { font: F.heavy }); g.restore(); }
      }
    } else if (t < 25.6) {
      drawPiano(g, 120, 230);
      if (t < 22.4) {
        bunny(g, 300, 340, 1, { arm: 0.8, wide: true, look: 0.5 });
        const fuse = 1 - k01(t, 19.2, 22.4);
        g.save(); g.translate(334, 292); g.rotate(0.3); g.fillStyle = '#c41e1e'; g.fillRect(-7, -30, 14, 40); g.fillStyle = '#fff'; g.fillRect(-7, -12, 14, 4); g.strokeStyle = '#333'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -30); g.lineTo(0, -30 - fuse * 30); g.stroke();
        g.fillStyle = (t * 20 % 2) < 1 ? '#ffe040' : '#ff8020'; star(g, 0, -30 - fuse * 30, 8, 3, 6, t * 10); g.fill(); g.restore();
      } else {
        const u = t - 22.4;
        if (u < 0.6) { flash(g, 1 - u / 0.6); g.fillStyle = '#ff9a20'; star(g, 300, 290, 120 * eo(u / 0.6) + 20, 60, 12, u); g.fill(); g.fillStyle = '#ffe060'; star(g, 300, 290, 70 * eo(u / 0.6) + 10, 30, 10, -u); g.fill(); }
        else if (t < 25.0) bunny(g, 300, 340, 1, { burnt: true, blink: (t >= 23.6 && t < 23.75) || (t >= 24.0 && t < 24.15), ears: 0.4 });
        else { const d = k01(t, 25.0, 25.5); g.fillStyle = '#222'; g.beginPath(); g.ellipse(300, 340, 30 + d * 20, 12 * (1 - d) + 10, 0, PI, 0); g.fill(); g.fillStyle = '#1a1a1a'; g.beginPath(); g.ellipse(292, 318, 5, 16, -0.3, 0, TAU); g.ellipse(306, 318, 5, 16, 0.3, 0, TAU); g.fill(); }
        if (u > 0.4 && u < 2) { for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(80,80,80,${0.6 * (1 - (u - 0.4) / 1.6)})`; g.beginPath(); g.arc(300 + Math.sin(i * 2 + u * 2) * 30, 260 - (u - 0.4) * 60 - i * 14, 14 + i * 3, 0, TAU); g.fill(); } }
      }
    } else {
      g.fillStyle = '#222'; g.beginPath(); g.ellipse(300, 340, 50, 10, 0, PI, 0); g.fill(); g.fillStyle = '#1a1a1a'; g.beginPath(); g.ellipse(292, 318, 5, 16, -0.3, 0, TAU); g.ellipse(306, 318, 5, 16, 0.3, 0, TAU); g.fill();
      const r = mix(500, 0, eio(k01(t, 25.6, 27.2)));
      g.save(); g.beginPath(); g.rect(0, 0, W, H); g.arc(300, 320, Math.max(0.1, r), 0, TAU, true); g.fillStyle = '#000'; g.fill('evenodd'); g.restore();
      if (t >= 27.2) { const a = bk(k01(t, 27.4, 27.9)); g.save(); g.translate(W / 2, 170); g.scale(a, a); text(g, 'THE END?', 0, 0, 64, '#fff', { font: F.script, weight: 'normal' }); g.restore(); if (t > 28.5) text(g, 'Bonkers will return after his funeral.', W / 2, 260, 17, '#bbb', { font: F.round }); }
    }
  },
});
function drawPiano(g, x, y, sh = 0) {
  g.save(); g.translate(x + sh, y);
  g.fillStyle = '#3a1a0e'; g.fillRect(-70, -50, 140, 110); g.fillStyle = '#5a2a16'; g.fillRect(-64, -44, 128, 40);
  g.fillStyle = '#fff'; g.fillRect(-66, 6, 132, 16); g.fillStyle = '#111'; for (let i = 0; i < 12; i++) if (i % 7 !== 2 && i % 7 !== 6) g.fillRect(-62 + i * 11, 6, 6, 9);
  g.fillStyle = '#2a120a'; g.fillRect(-70, 56, 12, 50); g.fillRect(58, 56, 12, 50);
  g.restore();
}
function drawAnvil(g, x, y) {
  g.save(); g.translate(x, y);
  g.fillStyle = '#3a3e44'; g.beginPath(); g.moveTo(-50, -20); g.lineTo(40, -20); g.quadraticCurveTo(70, -18, 76, -30); g.lineTo(76, -16); g.quadraticCurveTo(60, 0, 30, 0); g.lineTo(20, 10); g.lineTo(30, 30); g.lineTo(-40, 30); g.lineTo(-30, 10); g.lineTo(-40, 0); g.lineTo(-50, 0); g.closePath(); g.fill();
  g.fillStyle = '#6a7078'; g.fillRect(-50, -20, 90, 4);
  text(g, '100 LBS', -4, 20, 11, '#ddd', { font: F.heavy });
  g.restore();
}

// ---------------------------------------------------------------- CH 9 soap opera
const SOAP_CC = [
  [6.0, 9.6, "Vanessa... there's something I have to tell you.", 0],
  [10.0, 13.6, "Brock... you're bleeding.", 1],
  [14.0, 15.9, "It's not my blood.", 0],
  [20.0, 23.6, 'Then whose blood is it, Brock?!', 1],
  [24.0, 28.6, "Your husband's. He's fine. Mostly.", 0],
  [29.0, 31.8, "I don't have a husband.", 1],
  [32.0, 35.6, '...Then who have I been stabbing?', 0],
];
def({
  n: 9, key: 'soap', name: 'DAYS OF OUR KNIVES', len: 40,
  init() {
    const room = layer(W, H, (g) => {
      g.fillStyle = '#5a3a3a'; g.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 20) { g.fillStyle = x % 40 ? '#644242' : '#583838'; g.fillRect(x, 0, 20, 260); }
      g.fillStyle = '#c8a050'; g.fillRect(200, 50, 110, 80); g.fillStyle = '#3a5a4a'; g.fillRect(208, 58, 94, 64); g.fillStyle = '#8a7a4a'; g.beginPath(); g.moveTo(208, 122); g.lineTo(240, 80); g.lineTo(270, 110); g.lineTo(302, 70); g.lineTo(302, 122); g.fill();
      for (const sx of [0, W - 90]) { g.fillStyle = lin(g, sx, 0, sx + 90, 0, [[0, '#5a0a14'], [0.3, '#8a1a24'], [0.6, '#5a0a14'], [1, '#7a1420']]); g.fillRect(sx, 0, 90, 300); }
      g.fillStyle = rad(g, 440, 150, 5, 120, [[0, 'rgba(255,220,150,.45)'], [1, 'rgba(255,220,150,0)']]); g.fillRect(0, 0, W, H);
      g.fillStyle = '#e8d8a8'; g.beginPath(); g.moveTo(420, 110); g.lineTo(460, 110); g.lineTo(470, 150); g.lineTo(410, 150); g.fill();
      g.fillStyle = '#2a1a10'; g.fillRect(0, 300, W, 84);
    });
    const title = layer(W, H, (g) => { g.fillStyle = rad(g, W / 2, H / 2, 20, 340, [[0, '#f8d8c8'], [0.6, '#c87a8a'], [1, '#4a1a2a']]); g.fillRect(0, 0, W, H); });
    return { room, title };
  },
  draw(g, t, st) {
    if (t < 5) {
      g.drawImage(st.title, 0, 0);
      for (let i = 0; i < 20; i++) { const a = (t * 0.3 + hash(i)) % 1; g.fillStyle = `rgba(255,255,255,${0.6 * Math.sin(a * PI)})`; star(g, hash(i + 3) * W, hash(i + 7) * H, 5, 1.5, 4); g.fill(); }
      const a = k01(t, 0.5, 2.0);
      g.globalAlpha = a; text(g, 'Days of', W / 2, 140, 38, '#fff', { font: F.script, weight: 'normal', shadow: 2, sc: 'rgba(80,0,20,.6)' }); text(g, 'OUR KNIVES', W / 2, 200, 52, '#fff', { font: F.serif, shadow: 3, sc: 'rgba(80,0,20,.6)' });
      g.save(); g.translate(W / 2, 260); g.rotate(-PI / 2); g.fillStyle = '#ddd'; g.beginPath(); g.moveTo(-4, -60); g.lineTo(4, -60); g.lineTo(2, 40); g.lineTo(-30 + 30, 50); g.fill(); g.restore();
      g.globalAlpha = 1; fadeBlack(g, 1 - k01(t, 0, 0.6)); fadeBlack(g, k01(t, 4.4, 5));
      return;
    }
    const sepia = t >= 36;
    // camera: zooms on the DUN DUN DUN (Vanessa) and on Brock at 34
    let zx = W / 2, zy = H / 2, z = 1;
    if (t >= 16 && t < 19.8) { z = t < 16.6 ? 1.4 : t < 17.2 ? 1.9 : 2.6; zx = 360; zy = 170; }
    if (t >= 34) { z = 2.2; zx = 150; zy = 180; }
    g.save(); g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-zx, -zy);
    g.drawImage(st.room, 0, 0);
    const blood = clamp((t - 5) / 20);
    bust(g, 150, 330, 1.25, { suit: '#e8e0d0', shirt: '#f8f4ee', tie: null, lapel: true, hair: '#2a1a10', style: 'side', talk: talk(SOAP_CC, t, 0), blink: (t % 4.1) < 0.12, look: 0.6, smile: t > 32 ? -0.4 : 0.1, brows: t > 14 && t < 16 ? 0.8 : 0 });
    g.fillStyle = 'rgba(150,0,10,.85)'; g.beginPath(); g.ellipse(150 + 18, 260, 8 + blood * 26, 10 + blood * 30, 0.2, 0, TAU); g.fill();
    bust(g, 372, 330, 1.2, { suit: '#7a1a3a', shirt: null, tie: null, lapel: false, hair: '#e8b860', style: 'long', talk: talk(SOAP_CC, t, 1), blink: (t % 3.7) < 0.12, look: -0.6, skin: '#f0c0a0', smile: t >= 16 && t < 20 ? -0.6 : 0.2, brows: t >= 16 && t < 24 ? -0.8 : 0 });
    g.fillStyle = '#f8f4f0'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(372 - 22 + i * 5.5, 330 - 98 * 1.2 + 24 + Math.sin(i / 8 * PI) * 8, 2.6, 0, TAU); g.fill(); }
    g.restore();
    if (sepia) { g.fillStyle = 'rgba(112,66,20,.45)'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'saturation'; g.fillStyle = '#888'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; text(g, 'To be continued...', W / 2, 320, 40, '#fff', { font: F.script, weight: 'normal', shadow: 3 }); }
    else { const c = capAt(SOAP_CC, t); cc(g, c && c[2], H - 40); }
  },
});

// ---------------------------------------------------------------- CH 10 horror movie (old film)
const HOR_CC = [
  [12.0, 15.2, 'MARTHA: Harold? Is that you in the septic tank?'],
  [15.5, 17.6, '[WET GURGLING]'],
  [28.2, 30.5, '[SCREAMS]'],
  [31.0, 34.5, '[MORE WET GURGLING]'],
];
def({
  n: 10, key: 'horror', name: 'CREATURE FEATURE THEATRE', len: 48,
  init() {
    const night = layer(W, H, (g) => {
      g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#1a1a1a'], [0.6, '#3a3a3a'], [1, '#121212']]); g.fillRect(0, 0, W, H);
      g.fillStyle = rad(g, 400, 70, 2, 70, [[0, '#f0f0e8'], [0.3, 'rgba(220,220,210,.5)'], [1, 'rgba(200,200,200,0)']]); g.fillRect(300, 0, 200, 160);
      g.fillStyle = '#e8e8e0'; g.beginPath(); g.arc(400, 70, 18, 0, TAU); g.fill();
      g.fillStyle = '#0a0a0a'; g.beginPath(); g.moveTo(40, 250); g.lineTo(40, 150); g.lineTo(110, 100); g.lineTo(180, 150); g.lineTo(180, 250); g.fill(); g.fillRect(140, 90, 14, 40);
      g.fillStyle = '#c8c8a0'; g.fillRect(70, 170, 22, 26); g.fillStyle = '#0a0a0a'; g.fillRect(80, 170, 2, 26); g.fillRect(70, 182, 22, 2);
      g.fillStyle = '#222'; g.fillRect(0, 250, W, H);
      g.strokeStyle = '#111'; g.lineWidth = 4; for (let x = 200; x < W; x += 30) { g.beginPath(); g.moveTo(x, 250); g.lineTo(x, 222); g.stroke(); } g.beginPath(); g.moveTo(200, 230); g.lineTo(W, 230); g.stroke();
      g.fillStyle = '#5a5a56'; g.beginPath(); g.ellipse(400, 300, 54, 16, 0, 0, TAU); g.fill(); g.fillStyle = '#3a3a38'; g.beginPath(); g.ellipse(400, 304, 54, 14, 0, 0, PI); g.fill();
    });
    const grain = [0, 1, 2].map(i => noiseTile(500 + i, 128, 96, 60));
    const card = layer(W, H, (g) => { g.fillStyle = '#0c0c0c'; g.fillRect(0, 0, W, H); g.strokeStyle = '#ddd'; g.lineWidth = 3; g.strokeRect(30, 30, W - 60, H - 60); g.lineWidth = 1; g.strokeRect(38, 38, W - 76, H - 76); });
    return { night, grain, card };
  },
  draw(g, t, st) {
    const weave = (hash((t * 24) | 0) - 0.5) * 2;
    g.save(); g.translate(0, weave);
    if (t < 6 || t >= 38) {
      g.drawImage(st.card, 0, 0);
      if (t < 3) { text(g, 'KGOR 10 PRESENTS', W / 2, 130, 20, '#ccc', { font: F.serif }); text(g, 'CREATURE FEATURE', W / 2, 190, 42, '#eee', { font: F.serif, max: W - 100 }); text(g, 'THEATRE', W / 2, 238, 32, '#eee', { font: F.serif }); }
      else if (t < 6) {
        const a = k01(t, 3.0, 3.6);
        g.globalAlpha = a; text(g, 'THE THING', W / 2, 120, 52, '#f0f0f0', { font: F.heavy }); text(g, 'FROM THE', W / 2, 172, 26, '#f0f0f0', { font: F.serif }); text(g, 'SEPTIC TANK', W / 2, 228, 56, '#f0f0f0', { font: F.heavy, max: W - 90 });
        g.fillStyle = '#f0f0f0'; for (let i = 0; i < 8; i++) { const x = 110 + i * 40, l = (t - 3) * 12 * (0.5 + hash(i)); g.fillRect(x, 252, 4, l); g.beginPath(); g.arc(x + 2, 252 + l, 4, 0, TAU); g.fill(); }
        text(g, '(1958)', W / 2, 310, 18, '#bbb', { font: F.serif }); g.globalAlpha = 1;
      } else if (t < 43) { const w = Math.sin(t * 3) * 0.08; g.save(); g.translate(W / 2, H / 2 - 10); g.rotate(w); text(g, 'THE END?', 0, 0, 64, '#eee', { font: F.serif }); g.restore(); }
      else { text(g, 'STAY TUNED FOR', W / 2, 110, 20, '#ccc', { font: F.serif }); text(g, 'THE THING FROM', W / 2, 160, 34, '#eee', { font: F.heavy }); text(g, 'THE SEPTIC TANK II', W / 2, 204, 38, '#eee', { font: F.heavy, max: W - 90 }); text(g, 'BACKED UP', W / 2, 260, 40, '#eee', { font: F.serif }); }
    } else {
      g.drawImage(st.night, 0, 0);
      // Martha with her lantern
      const mx = t < 18 ? mix(60, 280, k01(t, 6, 18)) : 280, walking = t < 18 && t > 6;
      const st2 = walking ? Math.sin(t * 5) : 0, shake = t > 18 && t < 28 ? Math.sin(t * 30) * 0.15 : 0;
      if (t < 30) {
        g.fillStyle = rad(g, mx + 22, 280, 4, 90, [[0, 'rgba(255,250,220,.5)'], [1, 'rgba(255,250,220,0)']]); g.fillRect(mx - 80, 180, 200, 200);
        const P = figure(g, mx, 345, 2.0, { ll: [0.2 * st2, 0], rl: [-0.2 * st2, 0], la: [0.2, 0.2], ra: [-0.9 + shake, -0.4], head: t > 18 ? 0.2 : 0 }, { col: '#9a9a96', legs: '#d8d8d0', skin: '#d0d0c8', hair: '#3a3a3a', lw: 7 });
        g.fillStyle = '#8a8a86'; g.beginPath(); g.moveTo(mx - 16, 300); g.lineTo(mx + 16, 300); g.lineTo(mx + 24, 338); g.lineTo(mx - 24, 338); g.fill();
        const L = P.hands[1]; g.fillStyle = '#fffbe0'; g.fillRect(L[0] - 5, L[1] + 2, 10, 12); g.strokeStyle = '#444'; g.lineWidth = 1.5; g.strokeRect(L[0] - 5, L[1] + 2, 10, 12);
      } else { g.save(); g.translate(330, 335); g.rotate((t - 30) * 2); g.fillStyle = '#fffbe0'; g.fillRect(-5, -6, 10, 12); g.restore(); }
      // the tank
      const rattle = [18.5, 19.5, 20.2].some(x => t >= x && t < x + 0.25), lift = k01(t, 22, 22.8);
      if (t < 22) { g.fillStyle = '#6a6a66'; g.beginPath(); g.ellipse(400, 294 - (rattle ? 6 : 0), 50, 12, rattle ? 0.1 : 0, 0, TAU); g.fill(); }
      else if (lift < 1) { g.save(); g.translate(400 + lift * 150, 294 - Math.sin(lift * PI) * 120); g.rotate(lift * 6); g.fillStyle = '#6a6a66'; g.beginPath(); g.ellipse(0, 0, 50, 12, 0, 0, TAU); g.fill(); g.restore(); }
      if (t >= 22) {   // the Thing
        const grow = eo(k01(t, 22, 28)), lunge = k01(t, 28, 29.5), cover = k01(t, 30, 37);
        const cx = mix(400, 300, lunge), cy = mix(300, 260, lunge), r = 20 + grow * 70 + lunge * 60 + cover * 400;
        g.fillStyle = '#0a0a0a'; g.beginPath(); for (let i = 0; i <= 24; i++) { const a = PI + i / 24 * PI, w = r * (1 + 0.12 * Math.sin(i * 3 + t * 4)); g.lineTo(cx + Math.cos(a) * w * 1.1, cy + Math.sin(a) * w); } g.closePath(); g.fill();
        g.strokeStyle = '#0a0a0a'; g.lineCap = 'round'; for (let i = 0; i < 5; i++) { g.lineWidth = 9 - i; const a = PI + 0.4 + i * 0.55, len = r * 0.8; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9); g.quadraticCurveTo(cx + Math.cos(a) * (r + len * 0.5) + Math.sin(t * 3 + i) * 20, cy + Math.sin(a) * (r + len * 0.5), cx + Math.cos(a + Math.sin(t * 2 + i) * 0.3) * (r + len), cy + Math.sin(a) * (r + len)); g.stroke(); }
        g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.ellipse(cx - r * 0.3, cy - r * 0.6, r * 0.25, r * 0.08, -0.4, 0, TAU); g.fill();
        for (let i = 0; i < 9; i++) { const a = PI + 0.3 + hash(i) * (PI - 0.6), d = r * (0.3 + hash(i + 5) * 0.5), ex = cx + Math.cos(a) * d, ey = cy + Math.sin(a) * d * 0.9, s = 4 + hash(i + 9) * 6 + grow * 3; const open = ((t + hash(i) * 5) % 3.7) > 0.15 && t > 22.5 + i * 0.4;
          if (open && ey < H) { g.fillStyle = '#f0f0e8'; g.beginPath(); g.ellipse(ex, ey, s, s * 0.7, 0, 0, TAU); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(ex + Math.sin(t + i) * s * 0.3, ey, s * 0.35, 0, TAU); g.fill(); } }
      }
      // fog
      g.fillStyle = 'rgba(200,200,200,.12)'; for (let i = 0; i < 4; i++) { const x = ((t * 8 + i * 160) % (W + 300)) - 150; g.beginPath(); g.ellipse(x, 300 + i * 12, 160, 22, 0, 0, TAU); g.fill(); }
      const c = capAt(HOR_CC, t); cc(g, c && c[2], H - 40);
    }
    g.restore();
    // the film: flicker, grain, scratches, dust
    const fl = 0.08 + 0.08 * hash((t * 24) | 0);
    g.fillStyle = `rgba(0,0,0,${fl})`; g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.5; g.drawImage(st.grain[(t * 24 | 0) % 3], 0, 0, W, H); g.globalAlpha = 1;
    const sc = (t * 24) | 0;
    g.fillStyle = 'rgba(255,255,255,.35)'; if (hash(sc) < 0.5) g.fillRect(hash(sc + 1) * W, 0, 1.5, H); if (hash(sc + 7) < 0.3) g.fillRect(hash(sc + 2) * W, 0, 1, H);
    g.fillStyle = 'rgba(0,0,0,.6)'; for (let i = 0; i < 3; i++) if (hash(sc * 3 + i) < 0.4) { g.beginPath(); g.arc(hash(sc + i * 9) * W, hash(sc + i * 13) * H, 1 + hash(sc + i) * 2.5, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(110,80,40,.12)'; g.fillRect(0, 0, W, H);
    vignetteIn(g, 0.75);
  },
});

// ---------------------------------------------------------------- CH 11 workout
const GYM_CC = [
  [0.3, 3.8, 'And UP! And DOWN! Feel that burn!'], [4.2, 7.8, "If you feel a pop, that's normal!"],
  [8.2, 11.8, 'If you feel TWO pops, keep going!'], [12.2, 15.8, "Hydrate! Or don't! I'm not your mother!"],
  [16.2, 19.8, 'Squeeze those glutes till they cry!'], [20.2, 23.8, 'Five more! Five more! Five HUNDRED more!'],
  [24.2, 27.8, "Don't stop! Your heart will stop for you!"], [28.2, 31.8, 'Great job! See you in the hospital!'],
];
def({
  n: 11, key: 'workout', name: 'SWEAT YOUR GUTS OUT', len: 32,
  init() {
    const set = layer(W, H, (g) => {
      g.fillStyle = lin(g, 0, 0, 0, 230, [[0, '#1a0638'], [1, '#7a1a8a']]); g.fillRect(0, 0, W, 230);
      g.fillStyle = rad(g, W / 2, 230, 10, 200, [[0, 'rgba(255,120,200,.7)'], [1, 'rgba(255,120,200,0)']]); g.fillRect(0, 0, W, 230);
      g.fillStyle = '#ff9a3a'; g.beginPath(); g.arc(W / 2, 230, 80, PI, 0); g.fill(); g.fillStyle = '#7a1a8a'; for (let i = 0; i < 6; i++) g.fillRect(W / 2 - 80, 160 + i * 12, 160, 3 + i);
      g.fillStyle = '#12021e'; g.fillRect(0, 230, W, H);
      g.strokeStyle = '#ff3ab0'; g.lineWidth = 2; for (let i = -12; i <= 12; i++) { g.beginPath(); g.moveTo(W / 2 + i * 12, 230); g.lineTo(W / 2 + i * 90, H); g.stroke(); }
    });
    return { set };
  },
  draw(g, t, st) {
    g.drawImage(st.set, 0, 0);
    g.strokeStyle = '#ff3ab0'; g.lineWidth = 2; for (let i = 0; i < 8; i++) { const y = 230 + ((i + (t * 2) % 1) / 8) ** 2 * 160; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    const beat = t / 0.5, b = Math.floor(beat), u = beat - b, set = Math.floor(b / 16) % 4;
    const pose = (k) => {
      const on = (k % 2 === 0) ? eo(Math.min(1, u * 2)) : 1 - eo(Math.min(1, u * 2));
      if (set === 0) return { la: [mix(0.3, 2.8, on), 0], ra: [mix(-0.3, -2.8, on), 0], ll: [mix(0.1, 0.45, on), 0], rl: [mix(-0.1, -0.45, on), 0], drop: -on * 6 };
      if (set === 1) return { la: [1.4, 0.2], ra: [-1.4, -0.2], ll: [mix(0.2, 0.9, on), -mix(0, 1.5, on)], rl: [-mix(0.2, 0.9, on), mix(0, 1.5, on)], drop: on * 24 };
      if (set === 2) { const a = t * 6; return { la: [1.6 + Math.sin(a) * 0.6, 0], ra: [-1.6 - Math.sin(a) * 0.6, 0], ll: [0.25, 0], rl: [-0.25, 0], lean: Math.sin(a) * 0.1 }; }
      return { la: [0.8, 1.2], ra: [-0.8, -1.2], ll: [k % 2 ? 0.15 : -1.4 * on, 0], rl: [k % 2 ? 1.4 * on : -0.15, 0] };
    };
    figure(g, 140, 300, 1.4, pose(b + 1), { col: '#2ab0e0', legs: '#2ab0e0', skin: '#c88a60', hair: '#2a1a10', lw: 7 });
    figure(g, 372, 300, 1.4, pose(b + 1), { col: '#f0d020', legs: '#f0d020', skin: '#f0c0a0', hair: '#c04020', lw: 7 });
    const P = figure(g, W / 2, 352, 2.2, pose(b), { col: '#ff3aa0', legs: '#ff3aa0', legs2: '#40e0d0', skin: '#f2b890', hair: '#f8d060', lw: 7, shoes: '#fff' });
    g.fillStyle = '#40e0d0'; g.fillRect(P.head[0] - 22, P.head[1] - 10, 44, 6);
    // sweat
    for (let i = 0; i < 4; i++) { const v = ((t * 1.5 + i * 0.25) % 1); g.fillStyle = 'rgba(180,230,255,.8)'; g.beginPath(); g.arc(P.head[0] + (i - 1.5) * 12, P.head[1] + v * 40, 2.2, 0, TAU); g.fill(); }
    // HUD
    g.save(); g.translate(W / 2, 32); g.rotate(-0.03);
    text(g, 'SWEAT YOUR GUTS OUT!', 0, 0, 34, '#fff', { font: F.heavy, stroke: '#ff3aa0', sw: 6, max: W - 40 }); g.restore();
    text(g, 'with BRENDA BURNS', W / 2, 62, 15, '#40e0d0', { font: F.heavy });
    g.fillStyle = 'rgba(0,0,0,.55)'; rr(g, 10, 84, 118, 70, 6); g.fill(); rr(g, W - 128, 84, 118, 70, 6); g.fill();
    text(g, 'REPS', 69, 100, 13, '#ff9ad0', { font: F.heavy }); text(g, `${b + 1} / 900`, 69, 128, 22, '#fff', { font: F.heavy, max: 108 });
    const hr = 178 + (b % 7);
    text(g, 'PULSE', W - 69, 100, 13, '#ff9ad0', { font: F.heavy }); text(g, `${hr} ♥`, W - 69, 128, 22, u < 0.2 ? '#ff4060' : '#fff', { font: F.heavy });
    const c = capAt(GYM_CC, t); cc(g, c && c[2], H - 30);
  },
});

// ---------------------------------------------------------------- CH 12 kids' show
const KID_CC = [
  [1.0, 4.5, 'Hi boys and girls!'], [5.0, 8.5, "It's me, Mr. Buttons!"], [9.0, 11.8, "Today's word is..."], [12.0, 15.5, 'FOREVER!'],
  [16.0, 18.3, "Let's count our friends!"], [18.5, 21.8, 'One... two... three...'], [22.0, 24.3, '...four?'], [24.5, 26.6, 'We only have three friends.'],
  [28.0, 32.5, 'Remember, kids: never go in the basement.'], [33.0, 36.5, 'Mr. Buttons lives in the basement.'], [37.0, 39.8, 'See you soon! Very soon!'],
];
def({
  n: 12, key: 'kids', name: "MR. BUTTONS' HAPPY ROOM", len: 40,
  init() {
    const room = layer(W, H, (g) => {
      g.fillStyle = '#9ad8f0'; g.fillRect(0, 0, W, H);
      const R = rng(12); for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(255,255,255,${R() * 0.08})`; g.fillRect(R() * W, R() * H, 2, 2); }
      const L = 'ABCDEFGHIJK'; for (let i = 0; i < L.length; i++) { g.fillStyle = ['#f05050', '#f0a030', '#f0e040', '#50c050', '#4080f0', '#a050d0'][i % 6]; rr(g, 10 + i * 46, 8, 38, 34, 6); g.fill(); text(g, L[i], 29 + i * 46, 26, 24, '#fff', { font: F.round }); }
      g.fillStyle = '#fff'; g.fillRect(330, 80, 120, 100); g.fillStyle = '#26285a'; g.fillRect(338, 88, 104, 84);
      g.fillStyle = '#e04a4a'; g.beginPath(); g.moveTo(320, 80); g.lineTo(390, 60); g.lineTo(460, 80); g.fill();
      for (let i = 0; i < 6; i++) { g.strokeStyle = ['#f05050', '#f0a030', '#f0e040', '#50c050', '#4080f0', '#a050d0'][i]; g.lineWidth = 8; g.beginPath(); g.arc(80, 300, 140 - i * 8, PI, PI * 1.5); g.stroke(); }
      g.fillStyle = '#5ac05a'; g.fillRect(0, 300, W, H);
      g.fillStyle = '#48a848'; for (let x = 0; x < W; x += 16) { g.beginPath(); g.moveTo(x, 300); g.lineTo(x + 8, 290); g.lineTo(x + 16, 300); g.fill(); }
    });
    return { room };
  },
  draw(g, t, st) {
    g.drawImage(st.room, 0, 0);
    const wrong = t >= 22 && t < 26.7;
    // felt sun
    g.save(); g.translate(250, 90); g.rotate(t * 0.2);
    g.fillStyle = '#f8c820'; for (let i = 0; i < 12; i++) { g.rotate(TAU / 12); g.beginPath(); g.moveTo(-8, -40); g.lineTo(0, -58); g.lineTo(8, -40); g.fill(); }
    g.restore();
    g.fillStyle = '#f8d830'; g.beginPath(); g.arc(250, 90, 40, 0, TAU); g.fill();
    g.fillStyle = '#3a2a10'; g.beginPath(); g.arc(236, 82, 4, 0, TAU); g.arc(264, 82, 4, 0, TAU); g.fill();
    if (!wrong) { g.strokeStyle = '#3a2a10'; g.lineWidth = 3; g.beginPath(); g.arc(250, 94, 16, 0.3, PI - 0.3); g.stroke(); }
    else { g.fillStyle = '#3a0a0a'; g.beginPath(); g.ellipse(250, 104, 22, 10, 0, 0, PI); g.fill(); g.fillStyle = '#fff'; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(230 + i * 6, 104); g.lineTo(233 + i * 6, 112); g.lineTo(236 + i * 6, 104); g.fill(); } }
    // the window: someone is there at four
    if (wrong) { const a = k01(t, 22, 22.6); g.fillStyle = `rgba(0,0,0,${a})`; g.beginPath(); g.ellipse(390, 140, 22, 30, 0, 0, TAU); g.fill(); g.fillRect(366, 150, 48, 30); g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.arc(382, 136, 3, 0, TAU); g.arc(398, 136, 3, 0, TAU); g.fill(); text(g, '4', 390, 110, 30, `rgba(220,30,30,${a})`, { font: F.round }); }
    // friends
    const friends = [[18.5, '#f0a030', 'duck'], [19.5, '#a050d0', 'cat'], [20.5, '#f0f0f0', 'tooth']];
    friends.forEach(([t0, col, kind], i) => {
      const a = bk(k01(t, t0, t0 + 0.4)) * (t < 27 ? 1 : 1 - k01(t, 27, 27.5)); if (a <= 0) return;
      const x = 330 + i * 60, y = 300 - a * 70;
      g.fillStyle = '#8a5a2a'; g.fillRect(x - 2, y, 4, 80);
      g.fillStyle = col; g.beginPath(); g.arc(x, y - 4, 20, 0, TAU); g.fill();
      if (kind === 'duck') { g.fillStyle = '#f07020'; g.beginPath(); g.moveTo(x + 14, y - 6); g.lineTo(x + 30, y - 2); g.lineTo(x + 14, y + 2); g.fill(); }
      if (kind === 'cat') { g.beginPath(); g.moveTo(x - 16, y - 16); g.lineTo(x - 10, y - 34); g.lineTo(x - 2, y - 22); g.moveTo(x + 16, y - 16); g.lineTo(x + 10, y - 34); g.lineTo(x + 2, y - 22); g.fill(); }
      if (kind === 'tooth') { g.fillStyle = '#ddd'; g.fillRect(x - 10, y + 10, 7, 12); g.fillRect(x + 3, y + 10, 7, 12); }
      g.fillStyle = '#111'; g.beginPath(); g.arc(x - 6, y - 8, 2.5, 0, TAU); g.arc(x + 6, y - 8, 2.5, 0, TAU); g.fill();
      text(g, String(i + 1), x, y - 46, 24, '#fff', { font: F.round, stroke: '#333', sw: 4 });
    });
    // FOREVER
    if (t >= 12 && t < 16) { 'FOREVER'.split('').forEach((ch, i) => { const a = bk(k01(t, 12 + i * 0.2, 12.35 + i * 0.2)); if (a <= 0) return; g.save(); g.translate(214 + i * 44, 232 + Math.sin(t * 6 + i) * 6); g.scale(a * 0.8, a * 0.8); g.fillStyle = ['#f05050', '#f0a030', '#e0c020', '#50c050', '#4080f0', '#a050d0', '#f05090'][i]; rr(g, -26, -30, 52, 60, 10); g.fill(); text(g, ch, 0, 2, 40, '#fff', { font: F.round }); g.restore(); }); }
    // Mr. Buttons: a sock puppet
    const lean = t >= 33 && t < 37 ? eo(k01(t, 33, 34)) : 0, tk = talk(KID_CC, t), wave = t >= 37 ? Math.sin(t * 8) * 0.2 : 0;
    g.save(); g.translate(150, 384); g.scale(1 + lean * 0.5, 1 + lean * 0.5); g.rotate(wave + Math.sin(t * 1.5) * 0.04);
    g.fillStyle = '#7a4ab0'; g.beginPath(); g.moveTo(-56, 0); g.bezierCurveTo(-60, -120, -50, -200, 0, -210); g.bezierCurveTo(50, -200, 60, -120, 56, 0); g.fill();
    g.fillStyle = 'rgba(255,255,255,.12)'; for (let y = -10; y > -180; y -= 14) g.fillRect(-56, y, 112, 4);
    g.fillStyle = '#f08a20'; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(-24 + i * 8, -206 + Math.abs(i - 3) * 2, 8, 0, TAU); g.fill(); }
    for (const s of [-1, 1]) {
      g.fillStyle = s < 0 ? '#e0e0e0' : '#e04040'; g.beginPath(); g.arc(s * 22, -160, 16, 0, TAU); g.fill();
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(s * 22, -160, 12, 0, TAU); g.fill(); g.fillStyle = s < 0 ? '#e0e0e0' : '#e04040'; g.beginPath(); g.arc(s * 22, -160, 11, 0, TAU); g.fill();
      g.fillStyle = '#222'; for (const [dx, dy] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) { g.beginPath(); g.arc(s * 22 + dx, -160 + dy, 2, 0, TAU); g.fill(); }
      g.strokeStyle = '#222'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(s * 22 - 4, -164); g.lineTo(s * 22 + 4, -156); g.moveTo(s * 22 + 4, -164); g.lineTo(s * 22 - 4, -156); g.stroke();
    }
    const mo = 6 + tk * 22 + (wrong ? 8 : 0);
    g.fillStyle = '#a01020'; g.beginPath(); g.ellipse(0, -112, 36, mo, 0, 0, TAU); g.fill();
    g.fillStyle = '#e04050'; g.beginPath(); g.ellipse(0, -112 + mo * 0.4, 18, mo * 0.4, 0, 0, TAU); g.fill();
    g.fillStyle = '#7a4ab0'; g.fillRect(-40, -112 - mo - 4, 80, 6);
    g.fillStyle = '#e0303a'; g.beginPath(); g.moveTo(0, -70); g.lineTo(-22, -82); g.lineTo(-22, -58); g.closePath(); g.moveTo(0, -70); g.lineTo(22, -82); g.lineTo(22, -58); g.closePath(); g.fill();
    g.restore();
    if (wrong) { g.fillStyle = `rgba(0,0,40,${0.45 * k01(t, 22, 23)})`; g.fillRect(0, 0, W, H); }
    const c = capAt(KID_CC, t); cc(g, c && c[2], H - 30, 20);
    text(g, 'KGOR KIDS', 18, H - 70, 12, 'rgba(255,255,255,.7)', { align: 'left', font: F.round });
  },
});

// ---------------------------------------------------------------- CH 13 midnight preacher
const PREACH_CC = [
  [1.0, 5.0, 'Friends... can you feel the vibrations?'], [6.0, 10.0, 'Place your hand on your television.'],
  [11.0, 14.5, 'Now, with your other hand...'], [15.0, 18.5, '...reach for your wallet.'],
  [20.0, 24.5, 'A gift of $99.95 returns to you tenfold.*'], [25.0, 28.0, '*In good vibes.'],
  [29.0, 34.5, 'Operators are standing by. They feel the vibrations too.'],
];
const GIFTS = [9.0, 15.0, 21.0, 27.0, 33.0];
def({
  n: 13, key: 'preacher', name: 'MIDNIGHT PROSPERITY HOUR', len: 36,
  init() {
    const stage = layer(W, H, (g) => {
      for (let x = 0; x < W; x += 24) { g.fillStyle = lin(g, x, 0, x + 24, 0, [[0, '#4a0610'], [0.5, '#9a1a2a'], [1, '#4a0610']]); g.fillRect(x, 0, 24, H); }
      g.fillStyle = lin(g, 0, 0, 0, 40, [[0, '#c8a040'], [1, '#6a4a10']]); for (let x = 0; x < W; x += 48) { g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 24, 50, x + 48, 0); g.fill(); }
      for (const sx of [40, W - 40]) { g.fillStyle = '#6a4a2a'; g.fillRect(sx - 18, 270, 36, 114); g.fillStyle = '#f0f0f0'; for (let i = 0; i < 10; i++) { g.beginPath(); g.arc(sx + Math.cos(i) * 20, 250 + Math.sin(i * 2.3) * 18, 10, 0, TAU); g.fill(); } g.fillStyle = '#e06080'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(sx + Math.cos(i * 1.7) * 16, 248 + Math.sin(i * 2.9) * 14, 7, 0, TAU); g.fill(); } }
    });
    return { stage };
  },
  draw(g, t, st) {
    g.drawImage(st.stage, 0, 0);
    g.fillStyle = rad(g, W / 2, 170, 10, 170, [[0, `rgba(255,230,140,${0.45 + 0.15 * Math.sin(t * 2)})`], [1, 'rgba(255,230,140,0)']]); g.fillRect(0, 0, W, H);
    bust(g, W / 2, 300, 1.2, { suit: '#f6f2e4', shirt: '#fff6d8', tie: '#d8a820', hair: '#3a2a1a', style: 'pomp', talk: talk(PREACH_CC, t), blink: (t % 4.4) < 0.12, smile: 0.7, teeth: true, brows: -0.3, tilt: Math.sin(t * 0.8) * 0.06 });
    for (let i = 0; i < 3; i++) { const v = (t * 0.6 + i * 0.33) % 1; g.fillStyle = `rgba(200,230,255,${0.8 * (1 - v)})`; g.beginPath(); g.arc(W / 2 - 18 + i * 18, 166 + v * 30, 2.2, 0, TAU); g.fill(); }
    const handUp = t >= 6 && t < 10.5;
    if (handUp) { g.save(); g.translate(W / 2 + 90, 190); g.rotate(-0.2); g.fillStyle = '#f6f2e4'; g.fillRect(-12, 0, 24, 90); g.fillStyle = '#e0a983'; rr(g, -16, -40, 32, 44, 10); g.fill(); for (let i = 0; i < 4; i++) { rr(g, -16 + i * 8.5, -62, 7, 26, 3.5); g.fill(); } rr(g, -26, -30, 10, 22, 5); g.fill(); g.restore(); }
    g.fillStyle = lin(g, 0, 260, 0, H, [[0, '#8a5a2a'], [1, '#4a2a10']]); g.beginPath(); g.moveTo(W / 2 - 110, 270); g.lineTo(W / 2 + 110, 270); g.lineTo(W / 2 + 90, H); g.lineTo(W / 2 - 90, H); g.fill();
    g.fillStyle = '#d8b040'; star(g, W / 2, 314, 26, 11, 8, t * 0.3); g.fill();
    // hand outline: put your hand here
    if (t >= 6.5 && t < 10.5) { g.save(); g.globalAlpha = 0.5 + 0.3 * Math.sin(t * 6); g.translate(W / 2 - 150, 150); g.strokeStyle = '#fff'; g.lineWidth = 3; rr(g, -26, -10, 52, 60, 14); g.stroke(); for (let i = 0; i < 4; i++) { rr(g, -26 + i * 13.5, -52, 12, 44, 6); g.stroke(); } rr(g, -48, 0, 16, 36, 8); g.stroke(); g.restore(); }
    // love gift total
    const n = GIFTS.filter(x => x <= t).length, tot = 1204331 + n * 7319 + Math.floor(t * 41);
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(0, 0, W, 30);
    text(g, "BROTHER LYLE'S MIDNIGHT PROSPERITY HOUR", W / 2, 16, 15, '#f0d070', { font: F.serif, max: W - 20 });
    g.fillStyle = 'rgba(40,10,10,.8)'; rr(g, W - 180, 40, 168, 50, 6); g.fill();
    text(g, 'LOVE GIFTS TONIGHT', W - 96, 54, 11, '#f0d070', { font: F.heavy });
    text(g, '$' + tot.toLocaleString('en-US'), W - 96, 76, 20, GIFTS.some(x => t >= x && t < x + 0.4) ? '#fff' : '#ffe080', { font: F.heavy });
    phoneNo(g, '1-800-555-0123', 120, 64, 16, '#3a0a0a', '#f0d070');
    const c = capAt(PREACH_CC, t); cc(g, c && c[2], H - 30);
  },
});

// ---------------------------------------------------------------- CH 14 public access
const GARY_CC = [
  [5.5, 9.0, "Welcome back to Gary's Basement Hour."], [9.5, 12.5, 'Tonight: more spoons.'], [13.0, 16.0, 'This one I found.'],
  [16.5, 18.0, 'This one found me.'], [19.0, 22.5, "...I'll get that later."], [24.5, 27.0, 'We have a caller!'],
  [27.5, 30.5, "Hello? You're on Gary's Basement Hour!"], [31.0, 33.0, '...They hung up.'], [33.5, 35.0, 'It was Mom.'], [35.5, 37.8, 'Next week: MORE spoons.'],
];
def({
  n: 14, key: 'access', name: 'PUBLIC ACCESS 14', len: 40,
  init() {
    const den = layer(W + 40, H + 40, (g, w, h) => {
      for (let x = 0; x < w; x += 22) { g.fillStyle = lin(g, x, 0, x + 22, 0, [[0, '#6a4424'], [0.5, '#7e5430'], [1, '#5a381c']]); g.fillRect(x, 0, 22, h); g.fillStyle = '#3a2210'; g.fillRect(x, 0, 2, h); }
      g.fillStyle = '#d8d0b8'; g.fillRect(300, 60, 90, 60); g.fillStyle = '#3a6a3a'; g.fillRect(306, 66, 78, 48); text(g, 'GO TEAM', 345, 90, 12, '#fff');
      g.fillStyle = '#8a8a80'; g.fillRect(0, 280, w, h);
      g.fillStyle = '#c0b8a0'; g.fillRect(60, 270, 380, 16); g.fillStyle = '#5a5a5a'; g.fillRect(80, 286, 6, 120); g.fillRect(414, 286, 6, 120);
    });
    const title = layer(W, H, (g) => {
      g.fillStyle = '#10106a'; g.fillRect(0, 0, W, H);
      const q = lin(g, 0, 120, 0, 240, [[0, '#ff2020'], [0.25, '#ffd000'], [0.5, '#20e020'], [0.75, '#20a0ff'], [1, '#c020ff']]);
      text(g, "GARY'S", W / 2 + 5, 145, 64, '#000', { font: F.heavy }); text(g, 'BASEMENT HOUR', W / 2 + 5, 215, 56, '#000', { font: F.heavy, max: W - 40 });
      text(g, "GARY'S", W / 2, 140, 64, q, { font: F.heavy, stroke: '#fff', sw: 2 }); text(g, 'BASEMENT HOUR', W / 2, 210, 56, q, { font: F.heavy, stroke: '#fff', sw: 2, max: W - 40 });
      text(g, 'PUBLIC ACCESS CHANNEL 14', W / 2, 290, 18, '#ffff60', { font: F.mono });
    });
    return { den, title };
  },
  draw(g, t, st) {
    if (t < 5) { g.drawImage(st.title, 0, 0); if (t > 4.5) snow(g, t, (t - 4.5) * 2); return; }
    const fall = k01(t, 38, 38.5);
    g.save();
    const sx = Math.sin(t * 1.3) * 6 + Math.sin(t * 7) * 1.5, sy = Math.sin(t * 0.9) * 4 + Math.sin(t * 8.3) * 1.2;
    if (fall > 0) { g.translate(W / 2, H); g.rotate(fall * 1.45); g.translate(-W / 2, -H + fall * 80); }
    g.translate(-20 + sx, -20 + sy);
    g.drawImage(st.den, 0, 0);
    bust(g, 250, 290, 1.2, { suit: '#8a6a3a', shirt: '#e8d8b0', tie: '#4a6a2a', hair: '#5a4a3a', style: 'bald', glasses: '#222', mustache: true, talk: talk(GARY_CC, t), blink: (t % 3.1) < 0.15, look: Math.sin(t * 0.4) * 0.5, smile: t > 31 && t < 35 ? -0.5 : 0.1 });
    g.strokeStyle = '#5a4a3a'; g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(222, 140 - i * 3); g.quadraticCurveTo(250, 128 - i * 4, 278, 142 - i * 3); g.stroke(); }
    // the spoons
    for (let i = 0; i < 6; i++) { if (i === 2 && t > 18) continue; const x = 110 + i * 46; g.fillStyle = '#c8c8cc'; g.fillRect(x, 268, 26, 3); g.beginPath(); g.ellipse(x + 30, 269, 7, 4, 0, 0, TAU); g.fill(); }
    if (t >= 10 && t < 18.2) { const sp = t < 13 ? 0 : 1, y = 186 + Math.sin(t * 3) * 6; g.save(); g.translate(330, y); g.rotate(-0.8 + sp * 0.3); g.fillStyle = sp ? '#a8a090' : '#d8d8dc'; g.fillRect(-2, 0, 4, 50); g.beginPath(); g.ellipse(0, -8, 9, 13, 0, 0, TAU); g.fill(); g.restore(); g.fillStyle = '#e0a983'; g.beginPath(); g.arc(330, 236, 12, 0, TAU); g.fill(); }
    if (t >= 18 && t < 18.6) { const u = (t - 18) / 0.6; g.fillStyle = '#d8d8dc'; g.save(); g.translate(330, 236 + u * u * 180); g.rotate(u * 9); g.fillRect(-2, -20, 4, 40); g.restore(); }
    // the phone
    const ring = t >= 24 && t < 27.2, jig = ring ? Math.sin(t * 60) * 2 : 0;
    g.fillStyle = '#d8ccaa'; rr(g, 380 + jig, 244, 50, 26, 5); g.fill(); g.fillStyle = '#c0b490'; rr(g, 376 + jig, 236 - (ring ? Math.abs(jig) : 0), 58, 12, 6); g.fill();
    g.restore();
    if (ring && (t % 0.5) < 0.3) { g.fillStyle = '#ff2020'; g.fillRect(0, 30, W, 34); text(g, 'CALLER ON LINE 1!', W / 2, 47, 22, '#fff', { font: F.mono }); }
    text(g, "GARY'S BASEMENT HOUR", 14, 18, 14, '#ffff60', { align: 'left', font: F.mono, stroke: '#000', sw: 3 });
    // tracking trouble
    const tr = ((t * 0.37) % 1);
    if (tr < 0.08) { g.globalAlpha = 0.6; g.drawImage(g.canvas, 0, H * (tr / 0.08) * 0.6, W, 30, 14, H * (tr / 0.08) * 0.6 + 2, W, 30); g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(0, H * (tr / 0.08) * 0.6 + 24, W, 4); }
    if (fall >= 1) { g.fillStyle = '#10106a'; g.fillRect(0, 0, W, H); text(g, 'PLEASE STAND BY', W / 2, H / 2, 28, '#fff', { font: F.mono }); }
    else { const c = capAt(GARY_CC, t); cc(g, c && c[2], H - 30); }
  },
});

// ---------------------------------------------------------------- CH 15 local adverts
def({
  n: 15, key: 'ads', name: 'KCLV LOCAL SPOTS', len: 60,
  init() {
    const barn = layer(W, H, (g) => { g.fillStyle = '#8a1a14'; g.fillRect(0, 0, W, H); g.strokeStyle = '#6a120e'; g.lineWidth = 3; for (let x = 0; x < W; x += 28) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } g.strokeStyle = '#f4efe4'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10); g.beginPath(); g.moveTo(5, 5); g.lineTo(W - 5, H - 5); g.moveTo(W - 5, 5); g.lineTo(5, H - 5); g.globalAlpha = 0.25; g.stroke(); });
    const law = layer(W, H, (g) => { g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#0a1a3a'], [1, '#02060e']]); g.fillRect(0, 0, W, H); const R = rng(77); for (let y = 30; y < 300; y += 64) { g.fillStyle = '#3a2210'; g.fillRect(0, y + 50, W, 8); for (let x = 4; x < W; x += 12 + R() * 6) { const h = 36 + R() * 14; g.fillStyle = ['#5a1a1a', '#1a3a2a', '#2a2a4a', '#4a3a1a'][R() * 4 | 0]; g.fillRect(x, y + 50 - h, 10 + R() * 4, h); g.fillStyle = '#c8a040'; g.fillRect(x + 2, y + 50 - h + 8, 7, 2); } } g.fillStyle = 'rgba(2,6,20,.55)'; g.fillRect(0, 0, W, H); });
    const lot = layer(W, H, (g) => { g.fillStyle = lin(g, 0, 0, 0, 200, [[0, '#3a8ae0'], [1, '#a8d8ff']]); g.fillRect(0, 0, W, 200); g.fillStyle = '#5a5a5a'; g.fillRect(0, 200, W, H); g.strokeStyle = '#fff'; g.lineWidth = 3; for (let x = 0; x < W; x += 110) { g.beginPath(); g.moveTo(x, 210); g.lineTo(x - 40, H); g.stroke(); } g.strokeStyle = '#333'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 30); g.quadraticCurveTo(W / 2, 70, W, 30); g.stroke(); for (let i = 0; i < 18; i++) { const x = i * 30 + 10, y = 30 + Math.sin(i / 17 * PI) * 30; g.fillStyle = ['#e02020', '#f0d020', '#2060e0', '#20b020'][i % 4]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 18, y); g.lineTo(x + 9, y + 20); g.fill(); } });
    const shop = layer(W, H, (g) => { g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, W, H); g.strokeStyle = '#d0ccc0'; for (let y = 0; y < H; y += 20) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } for (let x = 0; x < W; x += 20) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } g.fillStyle = '#888'; g.fillRect(0, 40, W, 6); for (let i = 0; i < 6; i++) { const x = 40 + i * 86; g.strokeStyle = '#666'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 46); g.lineTo(x, 70); g.stroke(); g.fillStyle = i % 2 ? '#b04a3a' : '#c8665a'; g.beginPath(); g.ellipse(x, 100, 22, 34, 0, 0, TAU); g.fill(); g.fillStyle = '#f0d0c0'; g.beginPath(); g.ellipse(x, 84, 12, 8, 0, 0, TAU); g.fill(); } g.fillStyle = '#1a2a1a'; g.fillRect(286, 150, 210, 160); g.strokeStyle = '#8a6a3a'; g.lineWidth = 8; g.strokeRect(286, 150, 210, 160); });
    return { barn, law, lot, shop };
  },
  draw(g, t, st) {
    const slam = (s, x, y, size, col, t0, o = {}) => { if (t < t0) return; const a = bk(k01(t, t0, t0 + 0.3)); g.save(); g.translate(x, y); g.scale(a, a); g.rotate(o.rot ?? 0); text(g, s, 0, 0, size, col, { font: F.heavy, stroke: o.stroke ?? '#000', sw: o.sw ?? 5, max: o.max ?? W - 40 }); g.restore(); };
    if (t < 15) {   // BIG DAVE'S MATTRESS BARN
      g.drawImage(st.barn, 0, 0);
      const bounce = Math.abs(Math.sin(t * 4)) * 20;
      g.save(); g.translate(330, 250 - bounce); g.rotate(-0.08);
      g.fillStyle = '#f4f2ee'; rr(g, -110, -30, 220, 60, 14); g.fill(); g.strokeStyle = '#c8d0e0'; g.lineWidth = 2; for (let i = -3; i <= 3; i++) for (let j = -1; j <= 1; j++) { g.beginPath(); g.arc(i * 30, j * 18, 3, 0, TAU); g.stroke(); }
      g.fillStyle = '#4a70c0'; g.fillRect(-110, 20, 220, 10); g.restore();
      bust(g, 100, 384, 1.1, { suit: '#a03020', shirt: '#f0e0c0', tie: null, hair: '#3a2a1a', style: 'curly', talk: Math.sin(t * 12) * 0.5 + 0.5, smile: 0.8, teeth: true, blink: (t % 3) < 0.12 });
      g.fillStyle = '#3a2a1a'; g.beginPath(); g.ellipse(100, 384 - 118, 26, 22, 0, 0, PI); g.fill();
      slam("BIG DAVE'S", W / 2, 50, 48, '#ffd24a', 0.5, { rot: -0.05 }); slam('MATTRESS BARN', W / 2, 100, 40, '#fff', 0.8);
      if (t >= 3 && t < 12) slam('PRICES SO LOW...', 330, 160, 30, '#fff', 3);
      if (t >= 6 && t < 12) slam("YOU'LL SLEEP FOREVER!*", 330, 340, 28, '#ffd24a', 6, { max: 340 });
      if (t >= 9.5 && t < 12) text(g, '*Not legally binding. You will probably wake up.', W / 2, H - 14, 12, '#fff');
      if (t >= 12) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 140, W, 70); text(g, 'ROUTE 9, NEXT TO THE CEMETERY', W / 2, 176, 24, '#fff', { font: F.heavy, max: W - 30 }); }
    } else if (t < 30) {   // MORTIMER BLAKE
      g.drawImage(st.law, 0, 0);
      const u = t - 15;
      bust(g, 380, 384, 1.25, { suit: '#5a5e66', shirt: '#fff', tie: '#7a0a14', hair: '#1a1a1a', style: 'side', glasses: '#c8a040', talk: u > 5 && u < 12 ? Math.sin(t * 11) * 0.5 + 0.5 : 0, brows: 0.5, smile: 0, blink: (t % 3.4) < 0.12 });
      for (const [s, t0, y] of [['INJURED?', 15.5, 80], ['DISMEMBERED?', 17.0, 150], ['PARTIALLY?', 18.5, 220]]) if (t >= t0 && t < 27) { const sh = t < t0 + 0.3 ? (hash(t * 50) - 0.5) * 10 : 0; slam(s, 170 + sh, y, s.length > 9 ? 40 : 46, '#e01818', t0, { stroke: '#fff', sw: 3, max: 320 }); }
      if (t >= 20 && t < 27) { cc(g, t < 23.5 ? "We'll get you what you deserve." : 'And maybe your arm back.', H - 30); }
      if (t >= 27) { g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(0, 60, W, 220); text(g, 'MORTIMER BLAKE', W / 2, 110, 44, '#f0d070', { font: F.serif, max: W - 40 }); text(g, 'ATTORNEY AT LAW', W / 2, 150, 20, '#fff', { font: F.serif }); phoneNo(g, '1-800-555-LIMB', W / 2, 200, 28, '#fff', '#7a0a14'); text(g, 'NO WIN, NO FEE. NO ARM, NO PROBLEM.', W / 2, 254, 16, '#ddd', { font: F.heavy }); }
    } else if (t < 45) {   // CRAZY CARL'S
      g.drawImage(st.lot, 0, 0);
      const cars = ['#c8a070', '#6a8ac0', '#a03030'];
      cars.forEach((c, i) => { const x = 90 + i * 170, y = 280; g.fillStyle = c; rr(g, x - 70, y - 26, 140, 34, 6); g.fill(); g.beginPath(); g.moveTo(x - 44, y - 26); g.lineTo(x - 30, y - 50); g.lineTo(x + 34, y - 50); g.lineTo(x + 50, y - 26); g.fill(); g.fillStyle = '#9ac0e0'; g.fillRect(x - 30, y - 46, 30, 18); g.fillRect(x + 4, y - 46, 30, 18); g.fillStyle = '#111'; g.beginPath(); g.arc(x - 42, y + 8, 14, 0, TAU); g.arc(x + 42, y + 8, 14, 0, TAU); g.fill(); g.fillStyle = '#999'; g.beginPath(); g.arc(x - 42, y + 8, 6, 0, TAU); g.arc(x + 42, y + 8, 6, 0, TAU); g.fill(); text(g, ['$900', '$1,200', '$666'][i], x, y - 70, 20, '#ffd24a', { font: F.heavy, stroke: '#000', sw: 4 }); });
      g.fillStyle = 'rgba(120,60,20,.6)'; g.beginPath(); g.ellipse(90 + 50, 272, 14, 6, 0, 0, TAU); g.fill();
      const deals = [[31, "'87 WAGON", 'TRUNK NEVER OPENED'], [33, 'LOW MILES!', 'HIGH STAINS!'], [35, 'NO CREDIT? NO PROBLEM!', 'NO PULSE? NO PROBLEM!'], [37, 'FREE AIR FRESHENER', "(YOU'LL NEED IT)"], [39, "CARL'S PRICES", 'ARE INSANE!'], [41, '(CARL HAS BEEN', 'EVALUATED)']];
      const d = deals.filter(x => t >= x[0]).pop();
      if (d && t < 43) { const a = bk(k01(t, d[0], d[0] + 0.3)); g.save(); g.translate(256, 130); g.scale(a, a); g.rotate(Math.sin(d[0]) * 0.1); burst(g, 0, 0, 120, '#ffe020', '', '', 0, 18); text(g, d[1], 0, -14, 26, '#c41e1e', { font: F.heavy, max: 200 }); text(g, d[2], 0, 18, 18, '#111', { font: F.heavy, max: 200 }); g.restore(); }
      bust(g, 450, 384, 0.9, { suit: '#f0c020', shirt: '#fff', tie: '#e02020', hair: '#ff6020', style: 'curly', talk: Math.sin(t * 14) * 0.5 + 0.5, smile: 1, teeth: true, brows: -0.8, look: -1 });
      if (t >= 43) { g.fillStyle = '#e02020'; g.fillRect(0, 100, W, 110); text(g, "CRAZY CARL'S", W / 2, 140, 48, '#ffd24a', { font: F.heavy, stroke: '#000', sw: 5 }); text(g, 'PRE-OWNED AUTOS', W / 2, 186, 24, '#fff', { font: F.heavy }); }
    } else {   // HANK'S MEAT MARKET
      g.drawImage(st.shop, 0, 0);
      bust(g, 150, 384, 1.25, { suit: '#f4f2ee', shirt: null, tie: null, lapel: false, hair: '#5a3a2a', style: 'bald', mustache: true, smile: 0.6, talk: t > 46 && t < 56 ? Math.sin(t * 10) * 0.5 + 0.5 : 0, blink: (t % 2.9) < 0.12 });
      g.fillStyle = 'rgba(150,10,10,.6)'; for (let i = 0; i < 9; i++) splat(g, 120 + hash(i) * 70, 300 + hash(i + 4) * 60, 3 + hash(i + 2) * 4, i + 70, 'rgba(150,10,10,.7)');
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(118, 210); g.lineTo(182, 210); g.lineTo(174, 186); g.lineTo(126, 186); g.fill(); g.fillStyle = '#c41e1e'; g.fillRect(120, 203, 60, 4);
      const items = [['GROUND MYSTERY', '$1.99/lb'], ["SAUSAGE (DON'T ASK)", '$3.49'], ['RIBS', 'FRESH TODAY'], ['', 'FRESHER YESTERDAY']];
      items.forEach(([a, b], i) => { if (t < 46 + i * 1.2) return; text(g, a, 296, 176 + i * 34, 14, '#f0f0e0', { align: 'left', font: F.mono, max: 130 }); text(g, b, 486, 176 + i * 34, 14, '#ffe080', { align: 'right', font: F.mono }); });
      text(g, "HANK'S", W / 2 + 120, 112, 46, '#c41e1e', { font: F.serif, stroke: '#fff', sw: 4 }); text(g, 'MEAT MARKET', W / 2 + 120, 140, 20, '#333', { font: F.heavy });
      if (t >= 50 && t < 58) { g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(0, H - 46, W, 36); text(g, "IF IT HAD A FACE, WE'VE GOT IT.", W / 2, H - 28, 20, '#fff', { font: F.heavy, max: W - 20 }); }
      if (t >= 58) { const a = bk(k01(t, 58, 58.3)); g.fillStyle = '#c41e1e'; g.fillRect(0, H - 70, W, 60); g.save(); g.translate(W / 2, H - 40); g.scale(a, a); text(g, 'KNOW YOUR BUTCHER. HE KNOWS YOU.', 0, 0, 20, '#fff', { font: F.heavy, max: W - 20 }); g.restore(); }
    }
    // spot changes: a frame of black
    for (const x of [15, 30, 45]) if (t >= x && t < x + 0.12) fadeBlack(g, 1);
    if (t >= 12 && t < 14.5) cc(g, "♪ BIG DAVE'S! ♪", H - 30);
  },
});

// ---------------------------------------------------------------- CH 16 test card
def({
  n: 16, key: 'test', name: 'KGOR-TV TEST CARD', len: 16,
  init() {
    const card = layer(W, H, (g) => {
      g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#d8d8d8'; g.lineWidth = 1.5; for (let x = 16; x < W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 12; y < H; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.save(); g.beginPath(); g.arc(W / 2, H / 2, 150, 0, TAU); g.clip();
      g.fillStyle = '#111'; g.fillRect(0, 0, W, H);
      const bars = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
      bars.forEach((c, i) => { g.fillStyle = c; g.fillRect(W / 2 - 150 + i * 300 / 7, H / 2 - 150, 300 / 7 + 1, 130); });
      for (let i = 0; i < 6; i++) { const k = i * 51; g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect(W / 2 - 150 + i * 50, H / 2 - 20, 50, 40); }
      for (let i = 0; i < 4; i++) { const f = 2 + i * 2, x0 = W / 2 - 150 + i * 75; for (let x = 0; x < 75; x += f) { g.fillStyle = (x / f) % 2 < 1 ? '#fff' : '#000'; g.fillRect(x0 + x, H / 2 + 20, f / 2, 50); } }
      g.fillStyle = '#000'; g.fillRect(W / 2 - 150, H / 2 + 70, 300, 80);
      g.restore();
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(W / 2, H / 2, 150, 0, TAU); g.stroke();
      g.beginPath(); g.moveTo(W / 2, H / 2 - 150); g.lineTo(W / 2, H / 2 + 150); g.moveTo(W / 2 - 150, H / 2); g.lineTo(W / 2 + 150, H / 2); g.lineWidth = 1; g.stroke();
      g.fillStyle = '#000'; g.fillRect(W / 2 - 90, H / 2 + 80, 180, 30); text(g, 'KGOR-TV  CH 16', W / 2, H / 2 + 96, 20, '#fff', { font: F.mono });
      text(g, 'PLEASE STAND BY', W / 2, H / 2 + 130, 16, '#fff', { font: F.mono });
      for (const [x, y] of [[40, 40], [W - 40, 40], [40, H - 40], [W - 40, H - 40]]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 22, 0, TAU); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(x, y, 16, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fill(); }
    });
    return { card };
  },
  draw(g, t, st) {
    g.drawImage(st.card, 0, 0);
    if (t >= 11.0 && t < 11.16) {   // something in the circle
      g.save(); g.beginPath(); g.arc(W / 2, H / 2, 148, 0, TAU); g.clip();
      g.fillStyle = '#d8d0c0'; g.beginPath(); g.ellipse(W / 2, H / 2, 70, 96, 0, 0, TAU); g.fill();
      g.fillStyle = '#000'; g.beginPath(); g.ellipse(W / 2 - 26, H / 2 - 16, 14, 20, 0, 0, TAU); g.ellipse(W / 2 + 26, H / 2 - 16, 14, 20, 0, 0, TAU); g.ellipse(W / 2, H / 2 + 46, 20, 9, 0, 0, TAU); g.fill();
      g.restore(); snow(g, t, 0.4);
    }
    const s = (t * 60) % 60; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(W - 40, 40); g.lineTo(W - 40 + Math.sin(s / 60 * TAU) * 14, 40 - Math.cos(s / 60 * TAU) * 14); g.stroke();
  },
});

// ---------------------------------------------------------------- CH 17 sports: chainsaw juggling
def({
  n: 17, key: 'sports', name: 'CHAINSAW JUGGLING FINALS', len: 32,
  init() {
    const arena = layer(W, H, (g) => {
      g.fillStyle = '#05060a'; g.fillRect(0, 0, W, H);
      const R = rng(17); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${150 + R() * 100 | 0},${150 + R() * 100 | 0},${150 + R() * 100 | 0},${0.2 + R() * 0.3})`; g.beginPath(); g.arc(R() * W, 60 + R() * 150, 3 + R() * 3, 0, TAU); g.fill(); }
      g.fillStyle = lin(g, 0, 220, 0, H, [[0, '#a8783a'], [1, '#5a3a14']]); g.fillRect(0, 220, W, H);
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 3; g.beginPath(); g.ellipse(W / 2, 320, 200, 40, 0, 0, TAU); g.stroke();
      for (const x of [80, W - 80]) { g.fillStyle = rad(g, x, 0, 4, 300, [[0, 'rgba(255,255,230,.25)'], [1, 'rgba(255,255,230,0)']]); g.beginPath(); g.moveTo(x - 10, 0); g.lineTo(W / 2 - 60, H); g.lineTo(W / 2 + 60, H); g.lineTo(x + 10, 0); g.fill(); }
    });
    return { arena };
  },
  draw(g, t, st) {
    const saw = (x, y, rot, s = 1) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s); g.fillStyle = '#e86a10'; rr(g, -14, -10, 28, 20, 4); g.fill(); g.fillStyle = '#222'; rr(g, -10, -14, 20, 6, 3); g.fill(); g.fillStyle = '#b8bcc0'; rr(g, 12, -5, 34, 10, 5); g.fill(); g.strokeStyle = '#333'; g.setLineDash([2, 2]); g.lineDashOffset = -t * 60; g.lineWidth = 1.5; rr(g, 12, -6, 35, 12, 6); g.stroke(); g.setLineDash([]); g.restore(); };
    if (t < 4) {
      g.drawImage(st.arena, 0, 0); fadeBlack(g, 0.5);
      for (let i = 0; i < 8; i++) { g.fillStyle = '#ffd24a'; star(g, W / 2 + Math.cos(i / 8 * TAU + t) * 200, 190 + Math.sin(i / 8 * TAU + t) * 120, 10, 4, 5); g.fill(); }
      const a = bk(k01(t, 1.0, 1.4));
      g.save(); g.translate(W / 2, 170); g.scale(a, a);
      text(g, 'WORLD', 0, -60, 28, '#fff', { font: F.heavy }); text(g, 'CHAINSAW JUGGLING', 0, -14, 42, '#e86a10', { font: F.heavy, stroke: '#fff', sw: 3, max: W - 40 }); text(g, 'CHAMPIONSHIP', 0, 34, 36, '#fff', { font: F.heavy }); text(g, 'FINAL ROUND • LIVE', 0, 76, 18, '#ffd24a', { font: F.heavy });
      g.restore(); flash(g, pulse(t, 1.0, 0.3) * 0.6 + pulse(t, 3.5, 0.3) * 0.5);
      return;
    }
    const replay = t >= 21 && t < 26, rt = replay ? 15.6 + (t - 21) * 0.4 : t;
    g.drawImage(st.arena, 0, 0);
    const dropped = rt >= 17.5, hurt = rt >= 17.6;
    const P = figure(g, W / 2, 330, 2.3, hurt ? { la: [0.4, 0.3], ra: [-1.0, -1.6], lean: -0.1, head: -0.2 } : { la: [0.9 + Math.sin(rt * 6) * 0.3, 1.0], ra: [-0.9 - Math.sin(rt * 6 + PI) * 0.3, -1.0] }, { col: '#1a3a8a', legs: '#ddd', skin: '#e0a983', hair: '#3a2a1a', lw: 8, shoes: '#111' });
    if (!dropped) {
      for (let i = 0; i < 3; i++) { const ph = ((rt / 1.2) + i / 3) % 1, side = ph < 0.5 ? 1 : -1, u = (ph % 0.5) / 0.5; const x = W / 2 + side * mix(-46, 46, u), y = 230 - Math.sin(u * PI) * 110; saw(x, y, rt * 9 + i, 1); }
    } else {
      const u = k01(rt, 17.5, 17.9); saw(mix(W / 2 + 40, W / 2 + 30, u), mix(160, 300, u * u), 2 + u * 3, 1); saw(W / 2 - 60, 316, 0.2, 1); saw(W / 2 + 90, 318, 3.0, 1);
      if (hurt) { const H2 = P.hands[1]; for (let i = 0; i < 8; i++) { const v = ((rt - 17.6) * 2 + i / 8) % 1; g.fillStyle = '#c01010'; g.beginPath(); g.arc(H2[0] + Math.sin(i * 2.1) * v * 30, H2[1] - v * 30 + v * v * 60, 2.6, 0, TAU); g.fill(); } }
    }
    if (t >= 17.6 && t < 20.5 && !replay) { const a = bk(k01(t, 17.6, 17.9)); g.save(); g.translate(W / 2, 110); g.scale(a, a); text(g, 'OOOOH!', 0, 0, 64, '#ffd24a', { font: F.heavy, stroke: '#7a0000', sw: 8 }); g.restore(); }
    if (replay) { g.fillStyle = 'rgba(0,0,40,.25)'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffd24a'; g.fillRect(0, 46, 220, 30); text(g, 'INSTANT REPLAY', 110, 61, 20, '#111', { font: F.heavy }); if (rt > 17.3) { g.strokeStyle = '#ffe020'; g.lineWidth = 4; g.beginPath(); g.arc(W / 2 + 40, 250, 46, 0, TAU * k01(rt, 17.3, 17.6)); g.stroke(); } }
    // scoreboard
    const fingers = t >= 17.6 && t < 21 ? 7 : t >= 26 || (t >= 17.6) ? 7 : 10;
    g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(0, H - 58, W, 58); g.fillStyle = '#e86a10'; g.fillRect(0, H - 58, 8, 58);
    text(g, "DALE “NUBS” McGEE", 20, H - 42, 18, '#fff', { align: 'left', font: F.heavy });
    text(g, t >= 26 ? 'JUDGES: 9.9 (FOR COMMITMENT)' : 'ROUND 3 OF 3', 20, H - 18, 14, '#ffd24a', { align: 'left', font: F.heavy });
    const blinkF = t >= 26 && t < 27.5 && (t % 0.3) < 0.15;
    text(g, 'FINGERS', W - 110, H - 42, 14, '#bbb', { font: F.heavy }); text(g, blinkF ? '' : String(fingers), W - 110, H - 18, 26, fingers < 10 ? '#ff4040' : '#fff', { font: F.heavy });
    text(g, 'SCORE', W - 40, H - 42, 14, '#bbb', { font: F.heavy }); text(g, t >= 26 ? '9.9' : '9.4', W - 40, H - 18, 22, '#fff', { font: F.heavy });
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(W - 120, 12, 108, 24); text(g, 'ESPGORE', W - 66, 24, 15, '#e86a10', { font: F.heavy });
    if (t >= 29) { fadeBlack(g, 0.7); text(g, 'BACK AFTER THESE MESSAGES', W / 2, H / 2 - 20, 24, '#fff', { font: F.heavy, max: W - 30 }); }
  },
});

// ---------------------------------------------------------------- CH 18 late-night concert
def({
  n: 18, key: 'concert', name: 'LATE NIGHT PHILHARMONIC', len: 48,
  init() {
    const hall = layer(W, H, (g) => {
      g.fillStyle = '#0a0604'; g.fillRect(0, 0, W, H);
      g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#2a1408'], [1, '#0a0604']]); g.beginPath(); g.moveTo(40, 0); g.lineTo(W - 40, 0); g.lineTo(W, H); g.lineTo(0, H); g.fill();
      for (let i = 0; i < 9; i++) { g.fillStyle = '#4a2a10'; g.fillRect(30 + i * 56, 20, 6, 150); g.fillStyle = '#c89040'; g.fillRect(28 + i * 56, 16, 10, 6); }
      g.fillStyle = '#3a2210'; g.fillRect(0, 180, W, 8); g.fillRect(0, 240, W, 8); g.fillRect(0, 300, W, 8);
    });
    return { hall };
  },
  draw(g, t, st) {
    g.drawImage(st.hall, 0, 0);
    const beat = t / (60 / 135), b = Math.floor(beat), u = beat - b, bar = Math.floor(b / 3), climax = bar >= 28;
    g.fillStyle = rad(g, W / 2, 120, 20, 300, [[0, `rgba(255,220,160,${climax ? 0.35 : 0.22})`], [1, 'rgba(255,220,160,0)']]); g.fillRect(0, 0, W, H);
    // three rows of players: brass at the back, cellos, violins at the front
    for (let row = 2; row >= 0; row--) {
      const y = 196 + row * 54, n = 7 - (row === 2 ? 1 : 0), s = 0.95 + row * 0.22;
      for (let i = 0; i < n; i++) {
        const x = 46 + (i + (row % 2) * 0.5) * (W - 92) / (n - 0.5), slump = row === 1 && i === 4 && t > 20 && t < 27.5;
        const bow = Math.sin((beat + i * 0.13) * PI) * 9 * s;
        g.fillStyle = '#e8d090'; g.fillRect(x - 10 * s, y - 6 * s, 20 * s, 3 * s);   // music stand lamp
        g.fillStyle = 'rgba(255,220,140,.12)'; g.beginPath(); g.ellipse(x, y - 2 * s, 22 * s, 8 * s, 0, 0, TAU); g.fill();
        g.fillStyle = '#080403'; g.beginPath(); g.ellipse(x, y + 10 * s, 15 * s, 20 * s, 0, 0, TAU); g.fill();
        g.save(); g.translate(x, y - 16 * s); if (slump) g.rotate(1.2); g.beginPath(); g.arc(0, slump ? 8 * s : 0, 8.5 * s, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,220,160,.18)'; g.beginPath(); g.arc(-2 * s, -2 * s + (slump ? 8 * s : 0), 6 * s, PI * 1.1, PI * 1.7); g.fill(); g.restore();
        if (row === 0) {   // violin under the chin, bow across
          g.fillStyle = '#7a3a14'; g.save(); g.translate(x + 7 * s, y - 6 * s); g.rotate(-0.5); g.beginPath(); g.ellipse(0, 0, 4 * s, 9 * s, 0, 0, TAU); g.fill(); g.restore();
          if (!slump) { g.strokeStyle = '#e8dcc0'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - 6 * s + bow, y - 2 * s); g.lineTo(x + 22 * s + bow, y - 12 * s); g.stroke(); }
        } else if (row === 1) {   // cello between the knees
          g.fillStyle = '#6a3010'; g.beginPath(); g.ellipse(x + 2 * s, y + 18 * s, 7 * s, 13 * s, 0, 0, TAU); g.fill();
          if (!slump) { g.strokeStyle = '#e8dcc0'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - 14 * s + bow, y + 16 * s); g.lineTo(x + 16 * s + bow, y + 18 * s); g.stroke(); }
        } else {   // horns: a gold bell
          g.fillStyle = (beat % 6) < 3 ? '#c8a040' : '#a8862c'; g.beginPath(); g.arc(x + 9 * s, y + 2 * s, 6 * s, 0, TAU); g.fill(); g.fillStyle = '#5a4010'; g.beginPath(); g.arc(x + 9 * s, y + 2 * s, 3 * s, 0, TAU); g.fill();
        }
      }
    }
    if (t > 26.6 && t < 27.6) { g.fillStyle = '#080403'; g.strokeStyle = '#080403'; g.lineWidth = 7; g.lineCap = 'round'; const hx2 = 46 + (4.5) * (W - 92) / 6.5; g.beginPath(); g.moveTo(hx2 + 60, 250); g.lineTo(hx2 + 14, 236 - k01(t, 26.6, 27.2) * 8); g.stroke(); }   // a neighbour props him back up
    // the conductor: a waltz in three
    const pts = [[0, 34], [34, 8], [0, -26]], p0 = pts[b % 3], p1 = pts[(b + 1) % 3], e = eio(u);
    const hx = W / 2 + 40 + mix(p0[0], p1[0], e), hy = 286 + mix(p0[1], p1[1], e);
    g.fillStyle = '#000'; g.beginPath(); g.moveTo(W / 2 - 40, H); g.lineTo(W / 2 - 34, 300); g.quadraticCurveTo(W / 2, 280, W / 2 + 34, 300); g.lineTo(W / 2 + 40, H); g.fill();
    g.beginPath(); g.moveTo(W / 2 - 30, H); g.lineTo(W / 2 - 34, 330); g.lineTo(W / 2 - 50, 320); g.lineTo(W / 2 - 46, H); g.fill();
    g.beginPath(); g.arc(W / 2, 262, 20, 0, TAU); g.fill(); g.fillStyle = '#e8e8e8'; g.beginPath(); g.arc(W / 2 - 2, 268, 21, 0.2, 2.6); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(W / 2, 262, 20, 0, TAU); g.fill();
    g.strokeStyle = '#000'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(W / 2 + 26, 304); g.lineTo(hx, hy); g.stroke();
    g.strokeStyle = '#f0f0f0'; g.lineWidth = 2; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + 22, hy - 30); g.stroke();
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(0, H - 64, W, 50);
    text(g, 'LATE NIGHT AT THE PHILHARMONIC', 16, H - 48, 15, '#f0d080', { align: 'left', font: F.serif });
    text(g, '“Waltz of the Unwell”, Op. 13  •  L. Gristmann (1812–1813)', 16, H - 26, 13, '#fff', { align: 'left', font: F.serif, style: 'italic', weight: 'normal', max: W - 30 });
  },
});

// ---------------------------------------------------------------- CH 19 game show
const WHEEL = ['$500', 'LOSE A TURN', 'LOSE A KIDNEY', '$1000', 'BANKRUPT', 'AN ARM', '$50', 'FREE SPIN', 'MYSTERY BOX', '$5', 'ETERNAL DAMNATION', '$2500'];
const SPINS = [[8.0, 8.0, 2, 3], [24.0, 7.0, 5, 2]];   // same as channels.py: start, duration, segment, extra turns
function wheelAngle(t) {
  const tgt = i => ((-(i * 30 + 15)) % 360 + 360) % 360;
  let a = tgt(SPINS[SPINS.length - 1][2]);
  for (const [t0, dur, seg, turns] of SPINS) {
    const start = a, end = start + turns * 360 + (((tgt(seg) - start) % 360) + 360) % 360;
    if (t < t0) return start;
    if (t < t0 + dur) { const u = (t - t0) / dur; return start + (end - start) * (1 - (1 - u) ** 3); }
    a = end;
  }
  return a;
}
const SHOW_CC = [[5.5, 7.8, 'Doug, spin that wheel!'], [16.3, 19.0, 'Lose a kidney! Doug, you have a spare!'], [19.5, 23.0, "Ha ha! Let's spin again!"], [32.2, 35.5, 'Doug, take your arm and go home!']];
def({
  n: 19, key: 'gameshow', name: 'WHEEL OF MISFORTUNE', len: 40,
  init() {
    const set = layer(W, H, (g) => { g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#2a0a4a'], [1, '#0a0220']]); g.fillRect(0, 0, W, H); g.translate(W / 2, 400); for (let i = 0; i < 20; i++) { g.rotate(TAU / 20); g.fillStyle = i % 2 ? 'rgba(255,200,80,.08)' : 'rgba(120,80,255,.08)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-50, -600); g.lineTo(50, -600); g.fill(); } });
    const wheel = layer(320, 320, (g) => {
      g.translate(160, 160); const cols = ['#e03030', '#f0a020', '#30a0e0', '#40c040', '#111', '#c040c0', '#e0e020', '#20c0a0', '#f06090', '#a0a0a0', '#5a0000', '#2060e0'];
      for (let i = 0; i < 12; i++) { const a0 = -PI / 2 + i * PI / 6; g.fillStyle = cols[i]; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 150, a0, a0 + PI / 6); g.closePath(); g.fill(); g.strokeStyle = '#ffe080'; g.lineWidth = 2; g.stroke();
        g.save(); g.rotate(a0 + PI / 12); text(g, WHEEL[i], 92, 0, WHEEL[i].length > 9 ? 10 : 13, i === 4 || i === 10 ? '#fff' : '#111', { font: F.heavy, max: 104 }); g.restore(); }
      g.strokeStyle = '#ffd040'; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 152, 0, TAU); g.stroke();
      for (let i = 0; i < 12; i++) { const a = -PI / 2 + i * PI / 6; g.fillStyle = '#fff8d0'; g.beginPath(); g.arc(Math.cos(a) * 152, Math.sin(a) * 152, 4, 0, TAU); g.fill(); }
      g.fillStyle = '#ffd040'; g.beginPath(); g.arc(0, 0, 22, 0, TAU); g.fill(); text(g, '?', 0, 2, 26, '#7a0a0a', { font: F.heavy });
    });
    return { set, wheel };
  },
  draw(g, t, st) {
    g.drawImage(st.set, 0, 0);
    const a = wheelAngle(t) * PI / 180;
    g.save(); g.translate(W / 2, 200); g.rotate(a); g.drawImage(st.wheel, -160, -160, 320, 320); g.restore();
    g.fillStyle = '#ffd040'; g.beginPath(); g.moveTo(W / 2 - 14, 30); g.lineTo(W / 2 + 14, 30); g.lineTo(W / 2, 58); g.fill();
    // bulbs
    for (let i = 0; i < 30; i++) { const on = ((i + Math.floor(t * 8)) % 3) === 0; const x = i < 15 ? 12 + i * 35 : 12 + (i - 15) * 35, y = i < 15 ? 8 : H - 8; g.fillStyle = on ? '#fff6a0' : '#6a5a20'; g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill(); }
    bust(g, 64, 384, 0.85, { suit: '#111', shirt: '#fff', tie: '#c00', hair: '#2a2a2a', style: 'pomp', talk: talk(SHOW_CC, t), smile: 1, teeth: true, blink: (t % 3.6) < 0.12 });
    bust(g, 448, 384, 0.85, { suit: '#4a6a3a', shirt: '#e8e0c0', tie: '#6a4a2a', hair: '#8a6a3a', style: 'side', glasses: '#333', smile: t > 16 && t < 24 ? -0.6 : t > 31 ? -0.8 : 0.2, blink: (t % 2.7) < 0.12, look: -0.8 });
    g.fillStyle = '#2a1a4a'; g.fillRect(400, 330, 96, 54); g.strokeStyle = '#ffd040'; g.lineWidth = 2; g.strokeRect(400, 330, 96, 54);
    text(g, 'DOUG', 448, 344, 14, '#ffd040', { font: F.heavy }); text(g, t >= 31 ? 'ARMS: 1' : t >= 16 ? 'KIDNEYS: 1' : '$0', 448, 366, 15, '#fff', { font: F.heavy });
    for (const [t0, s] of [[16.0, 'LOSE A KIDNEY!'], [31.0, 'AN ARM!']]) if (t >= t0 && t < t0 + 3) { const k = bk(k01(t, t0, t0 + 0.3)); g.save(); g.translate(W / 2, 330); g.scale(k, k); g.fillStyle = (t % 0.3) < 0.15 ? '#e01818' : '#ffd040'; rr(g, -150, -26, 300, 52, 10); g.fill(); text(g, s, 0, 2, 32, '#fff', { font: F.heavy, stroke: '#000', sw: 4, max: 280 }); g.restore(); }
    if (t < 5 || t >= 36) { const u = t >= 36 ? t - 36 : t, k = bk(k01(u, 0.2, 0.6)); g.save(); g.translate(W / 2, 200); g.scale(k, k); g.rotate(-0.06); g.fillStyle = 'rgba(40,0,60,.85)'; rr(g, -230, -70, 460, 140, 20); g.fill(); g.strokeStyle = '#ffd040'; g.lineWidth = 5; g.stroke(); text(g, 'WHEEL OF', 0, -26, 40, '#fff', { font: F.heavy }); text(g, 'MISFORTUNE!', 0, 30, 54, '#ffd040', { font: F.heavy, stroke: '#7a0a0a', sw: 6, max: 430 }); g.restore(); }
    const c = capAt(SHOW_CC, t); cc(g, c && c[2], 296);
  },
});

// ---------------------------------------------------------------- CH 20 true crime
const CRIME_CC = [
  [1.0, 4.3, 'On the night of October 13th,'], [4.5, 8.3, 'Dale Purvis went down to his basement'], [8.5, 12.3, 'to check on a strange noise.'],
  [12.5, 15.3, 'His wife waited upstairs.'], [15.5, 17.8, 'And waited.'], [18.2, 21.8, 'Dale was never seen again.'],
  [22.0, 24.8, 'His basement, however,'], [25.0, 28.8, 'has been seen many times.'], [29.0, 31.8, 'If you have any information,'],
  [32.0, 35.3, 'call 1-800-555-0142.'], [35.5, 39.5, 'Or just come down to the basement.'],
];
def({
  n: 20, key: 'crime', name: 'UNSOLVED BASEMENTS', len: 40,
  init() {
    const cellar = layer(W, H, (g) => {
      g.fillStyle = '#3a3a3e'; g.fillRect(0, 0, W, H);
      for (let y = 0; y < 300; y += 22) for (let x = (y / 22 % 2) * 22; x < W; x += 44) { g.fillStyle = `rgb(${70 + hash(x + y) * 30 | 0},${68 + hash(x * y) * 26 | 0},${66 + hash(x - y) * 26 | 0})`; g.fillRect(x + 1, y + 1, 42, 20); }
      g.fillStyle = '#2a2a2a'; g.fillRect(0, 300, W, H);
      g.fillStyle = '#4a3a28'; for (let i = 0; i < 7; i++) { g.fillRect(20 + i * 22, 40 + i * 36, 70, 10); } g.fillRect(14, 30, 8, 300);
      g.fillStyle = '#5a5a5e'; rr(g, 360, 120, 90, 180, 10); g.fill(); g.fillStyle = '#7a2a10'; g.fillRect(392, 230, 26, 16); g.strokeStyle = '#5a5a5e'; g.lineWidth = 10; g.beginPath(); g.moveTo(405, 120); g.lineTo(405, 0); g.stroke();
      g.fillStyle = '#4a3a28'; g.fillRect(200, 140, 120, 8); g.fillRect(200, 210, 120, 8); for (let i = 0; i < 5; i++) { g.fillStyle = ['#8a7a5a', '#5a6a4a', '#9a9a8a'][i % 3]; g.fillRect(208 + i * 22, 112, 14, 28); g.fillRect(210 + i * 22, 186, 16, 24); }
    });
    return { cellar };
  },
  draw(g, t, st) {
    if (t < 3.5) {
      g.fillStyle = '#05070c'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(160,170,200,${0.05})`; g.beginPath(); g.ellipse(((t * 20 + i * 100) % (W + 200)) - 100, 200 + i * 10, 140, 30, 0, 0, TAU); g.fill(); }
      const a = k01(t, 0.3, 1.2) * (1 - k01(t, 3.0, 3.5));
      g.globalAlpha = a; text(g, 'UNSOLVED', W / 2, 160, 50, '#e8eef8', { font: F.serif }); text(g, 'BASEMENTS', W / 2, 214, 50, '#a01818', { font: F.serif }); g.globalAlpha = 1;
      const c = capAt(CRIME_CC, t); cc(g, c && c[2], H - 30);
      return;
    }
    g.drawImage(st.cellar, 0, 0);
    let lx = 0, ly = 0, on = true, lr = 90;
    if (t < 18) {   // Dale comes down the stairs with a torch
      const u = k01(t, 3.5, 14), x = mix(50, 250, u), y = mix(80, 300, Math.min(1, u * 1.4));
      const P = figure(g, x, y, 1.7, { ll: [Math.sin(t * 4) * 0.3, 0], rl: [-Math.sin(t * 4) * 0.3, 0], ra: [-1.3, -0.2], la: [0.3, 0] }, { col: '#3a4a6a', legs: '#2a2a2a', skin: '#c8a080', hair: '#5a4a3a', lw: 7 });
      const sweep = Math.sin(t * 0.8) * 0.6; lx = P.hands[1][0] + 120 + sweep * 120; ly = P.hands[1][1] + 30 + Math.cos(t * 0.6) * 40;
      on = !(t > 17.2 && (t * 14 % 2) < 1);
      if (on) { g.fillStyle = 'rgba(255,250,210,.12)'; g.beginPath(); g.moveTo(P.hands[1][0], P.hands[1][1]); g.lineTo(lx - 50, ly - 50); g.lineTo(lx + 50, ly + 50); g.fill(); }
    } else if (t < 22) { lx = 280; ly = 320; lr = 40; }
    else if (t < 29) { lx = 300 + Math.sin(t * 0.3) * 50; ly = 310; lr = 70; g.fillStyle = '#333'; g.save(); g.translate(270, 312); g.rotate(0.3); g.fillRect(-14, -5, 28, 10); g.restore(); }
    else if (t < 36) { lx = W / 2; ly = H / 2; lr = 400; }
    else { lx = 120; ly = 240; on = (t * 10 % 3) > 1 && t < 38.5; lr = 110; if (on) { g.fillStyle = '#000'; g.beginPath(); g.ellipse(120, 230, 18, 26, 0, 0, TAU); g.fill(); g.fillRect(100, 250, 40, 60); g.fillStyle = '#fff'; g.beginPath(); g.arc(113, 226, 3, 0, TAU); g.arc(127, 226, 3, 0, TAU); g.fill(); } }
    // darkness except the torch
    g.fillStyle = on ? rad(g, lx, ly, lr * 0.3, lr * 2.2, [[0, 'rgba(0,0,10,0)'], [0.5, 'rgba(0,0,10,.4)'], [1, 'rgba(0,0,10,.82)']]) : 'rgba(0,0,10,.93)'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(20,40,90,.25)'; g.fillRect(0, 0, W, H);
    if (t >= 18.2 && t < 29) { // missing poster
      const a = eo(k01(t, 18.4, 19)); g.save(); g.translate(W / 2 + 120, 150); g.rotate(0.06); g.scale(a, a);
      g.fillStyle = '#efe8d8'; g.fillRect(-80, -100, 160, 200); g.fillStyle = '#222'; g.fillRect(-60, -72, 120, 100);
      bust(g, 0, 28, 0.55, { suit: '#3a4a6a', shirt: '#ddd', tie: '#333', hair: '#5a4a3a', style: 'side', smile: 0.1, skin: '#c8a080' });
      text(g, 'MISSING', 0, -86, 18, '#a01818', { font: F.heavy }); text(g, 'DALE PURVIS', 0, 46, 15, '#111', { font: F.heavy }); text(g, 'LAST SEEN: GOING', 0, 68, 11, '#333', { font: F.heavy }); text(g, 'DOWNSTAIRS', 0, 82, 11, '#333', { font: F.heavy });
      g.restore();
    }
    if (t >= 29 && t < 36) phoneNo(g, '1-800-555-0142', W / 2, 150, 34, '#fff', '#7a0a14');
    if (t < 18) { g.fillStyle = '#ffe020'; g.fillRect(14, 14, 130, 22); text(g, 'REENACTMENT', 79, 25, 15, '#111', { font: F.heavy }); }
    for (let i = 0; i < 2; i++) { const y = (t * 90 + i * 190) % H; g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(0, y, W, 3); }
    const c = capAt(CRIME_CC, t); cc(g, c && c[2], H - 30);
  },
});

// ---------------------------------------------------------------- CH 21 psychic hotline
const PSY_CC = [
  [1.5, 4.7, 'Madame Zorbina sees all...'], [5.0, 8.7, 'I see... you are in a basement.'], [9.0, 12.7, 'I see... a television.'],
  [13.0, 16.7, 'I see... something behind you.'], [17.0, 21.5, "Don't turn around. That costs extra."],
  [22.0, 26.5, 'Call now! The spirits are waiting!'], [27.0, 31.5, '$4.99 a minute. Your future depends on it.'],
];
def({
  n: 21, key: 'psychic', name: 'PSYCHIC HOTLINE', len: 32,
  init() {
    const bg = layer(W, H, (g) => { g.fillStyle = lin(g, 0, 0, W, H, [[0, '#1a0630'], [1, '#3a0a4a']]); g.fillRect(0, 0, W, H); const R = rng(21); for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(255,230,160,${R() * 0.6})`; star(g, R() * W, R() * H, 2 + R() * 4, 1, 4); g.fill(); } g.fillStyle = '#5a1a2a'; g.fillRect(0, 300, W, H); g.fillStyle = '#c8a040'; for (let x = 0; x < W; x += 16) { g.beginPath(); g.moveTo(x, 300); g.lineTo(x + 8, 314); g.lineTo(x + 16, 300); g.fill(); } });
    return { bg };
  },
  draw(g, t, st) {
    g.drawImage(st.bg, 0, 0);
    bust(g, W / 2, 300, 1.15, { suit: '#5a0a5a', shirt: null, tie: null, lapel: false, hair: '#1a0a1a', style: 'long', talk: talk(PSY_CC, t), blink: (t % 4) < 0.12, skin: '#d8a882', smile: 0.3, look: Math.sin(t * 0.5) });
    g.fillStyle = '#c81a5a'; g.beginPath(); g.ellipse(W / 2, 300 - 112 * 1.15 - 24, 34, 14, 0, PI, 0); g.fill(); g.fillRect(W / 2 - 34, 300 - 112 * 1.15 - 26, 68, 8);
    g.fillStyle = '#ffd040'; for (const s of [-1, 1]) { g.beginPath(); g.arc(W / 2 + s * 30, 300 - 112 * 1.15 + 18, 6, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(30,0,50,.9)'; g.fillRect(W / 2 - 28, 300 - 112 * 1.15 - 10, 20, 4); g.fillRect(W / 2 + 8, 300 - 112 * 1.15 - 10, 20, 4);
    // the ball
    const bx = W / 2, by = 300;
    g.fillStyle = '#3a2a10'; g.beginPath(); g.moveTo(bx - 50, by + 50); g.lineTo(bx + 50, by + 50); g.lineTo(bx + 34, by + 26); g.lineTo(bx - 34, by + 26); g.fill();
    g.fillStyle = rad(g, bx - 15, by - 20, 4, 70, [[0, 'rgba(230,220,255,.95)'], [0.5, 'rgba(150,120,230,.7)'], [1, 'rgba(60,20,120,.85)']]); g.beginPath(); g.arc(bx, by - 18, 54, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.arc(bx, by - 18, 52, 0, TAU); g.clip();
    for (let i = 0; i < 5; i++) { const a = t * (0.6 + i * 0.2) + i; g.fillStyle = `rgba(255,255,255,${0.12 + 0.05 * i})`; g.beginPath(); g.ellipse(bx + Math.cos(a) * 20, by - 18 + Math.sin(a * 1.3) * 14, 30, 10, a, 0, TAU); g.fill(); }
    if (t >= 9 && t < 17) { const a = k01(t, 9, 10) * (1 - k01(t, 16, 17)); g.globalAlpha = a; g.fillStyle = '#222'; rr(g, bx - 20, by - 36, 40, 30, 4); g.fill(); g.fillStyle = '#8af'; g.fillRect(bx - 15, by - 31, 24, 20); if (t >= 13) { g.fillStyle = '#000'; g.beginPath(); g.arc(bx + 2, by - 22, 5, 0, TAU); g.fill(); g.fillStyle = '#f00'; g.fillRect(bx, by - 24, 1.5, 1.5); g.fillRect(bx + 3, by - 24, 1.5, 1.5); } g.globalAlpha = 1; }
    g.restore();
    g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(bx - 22, by - 44, 12, 6, -0.6, 0, TAU); g.fill();
    // tarot cards
    const cards = [[8, 'THE BUTCHER', 0], [16, 'THE BASEMENT', 1], [24, 'DEATH (AGAIN)', 2]];
    cards.forEach(([t0, nm, k], i) => {
      if (t < t0) return; const f = k01(t, t0, t0 + 0.5), x = i % 2 ? W - 76 : 76, y = 150 + (i === 2 ? 40 : 0);
      if (i === 0 && t >= 24) return;
      g.save(); g.translate(x, y); g.scale(Math.abs(Math.cos((1 - f) * PI / 2)) * (f < 0.5 ? -1 : 1) * 1, 1);
      g.fillStyle = f < 0.5 ? '#4a1a6a' : '#f0e6c8'; rr(g, -44, -70, 88, 140, 8); g.fill(); g.strokeStyle = '#c8a040'; g.lineWidth = 3; g.stroke();
      if (f >= 0.5) {
        if (k === 0) { g.fillStyle = '#888'; g.fillRect(-24, -40, 40, 26); g.fillStyle = '#4a2a10'; g.fillRect(14, -34, 22, 8); }
        if (k === 1) { g.fillStyle = '#333'; for (let s = 0; s < 5; s++) g.fillRect(-30 + s * 10, -40 + s * 10, 50 - s * 10, 8); g.fillStyle = '#000'; g.fillRect(-36, 4, 72, 20); }
        if (k === 2) { g.fillStyle = '#ddd'; g.beginPath(); g.arc(0, -24, 22, 0, TAU); g.fill(); g.fillRect(-12, -10, 24, 14); g.fillStyle = '#111'; g.beginPath(); g.arc(-8, -26, 6, 0, TAU); g.arc(8, -26, 6, 0, TAU); g.fill(); }
        text(g, nm, 0, 50, 11, '#3a0a3a', { font: F.serif, max: 80 });
      }
      g.restore();
    });
    g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(0, 0, W, 34);
    text(g, "MADAME ZORBINA'S PSYCHIC LINE", W / 2, 17, 18, '#ffd040', { font: F.serif, max: W - 20 });
    if ((t % 1.2) < 0.9) phoneNo(g, '1-900-555-0177  •  $4.99/MIN', W / 2, 54, 15, '#3a0a3a', '#ffd040');
    const c = capAt(PSY_CC, t); cc(g, c && c[2], H - 28);
  },
});

// ---------------------------------------------------------------- CH 22 fishing
const FISH_CC = [
  [1.0, 5.0, 'Shhh. Gotta be real quiet out here.'], [6.0, 10.0, 'Fish can hear ya thinkin\'.'], [11.0, 15.0, "Patience. That's the secret."],
  [16.2, 19.0, 'Got one!'], [22.5, 24.8, "...It's a boot."], [25.0, 27.5, 'Hold on, another bite!'],
  [32.0, 35.5, "Well. That's the third one this week."], [36.0, 39.8, 'Catch of the day: 1 boot. 1 hand. 0 fish.'],
];
def({
  n: 22, key: 'fishing', name: "REEL QUIET FISHIN'", len: 40,
  init() {
    const lake = layer(W, H, (g) => {
      g.fillStyle = lin(g, 0, 0, 0, 200, [[0, '#5a7aa8'], [0.6, '#e8a8a0'], [1, '#f8d8b0']]); g.fillRect(0, 0, W, 200);
      g.fillStyle = '#2a3a3a'; g.beginPath(); g.moveTo(0, 200); for (let x = 0; x <= W; x += 8) g.lineTo(x, 170 - Math.abs(Math.sin(x * 0.11)) * 22 - Math.abs(Math.sin(x * 0.037)) * 14); g.lineTo(W, 200); g.fill();
      g.fillStyle = lin(g, 0, 200, 0, H, [[0, '#8aa0b8'], [1, '#2a4058']]); g.fillRect(0, 200, W, H);
      g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; for (let y = 206; y < H; y += 7) { g.beginPath(); for (let x = 0; x < W; x += 30) { g.moveTo(x + hash(y + x) * 10, y); g.lineTo(x + 14 + hash(x - y) * 10, y); } g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 190, W, 30);
    });
    return { lake };
  },
  draw(g, t, st) {
    g.drawImage(st.lake, 0, 0);
    // the boat and Earl
    const rock = Math.sin(t * 0.9) * 0.03;
    g.save(); g.translate(150, 290); g.rotate(rock);
    bust(g, 0, -10, 0.85, { suit: '#8a2a1a', shirt: '#3a2a1a', tie: null, lapel: false, hair: '#7a7a72', style: 'bald', mustache: true, skin: '#d09878', blink: (t % 3.3) < 0.15, look: 1, smile: t > 22 && t < 25 ? -0.4 : t >= 30 && t < 32 ? -0.8 : 0.1 });
    g.fillStyle = '#5a6a3a'; g.beginPath(); g.ellipse(0, -120 * 0.85 - 18, 30, 8, 0, 0, TAU); g.fill(); g.fillRect(-20, -120 * 0.85 - 36, 40, 20);
    g.fillStyle = '#6a3a1a'; g.beginPath(); g.moveTo(-110, -12); g.lineTo(110, -12); g.quadraticCurveTo(90, 26, -90, 26); g.closePath(); g.fill(); g.fillStyle = '#8a5a2a'; g.fillRect(-110, -16, 220, 6);
    g.restore();
    // rod, line, bobber / catch
    const bite1 = t >= 16 && t < 22, bite2 = t >= 25 && t < 30, reel = bite1 || bite2, bend = reel ? 0.4 + Math.sin(t * 9) * 0.1 : 0;
    const rx0 = 200, ry0 = 220, tipx = 330, tipy = 120 + bend * 60;
    g.strokeStyle = '#2a1a0a'; g.lineWidth = 3; g.beginPath(); g.moveTo(rx0, ry0); g.quadraticCurveTo(280, 150 + bend * 50, tipx, tipy); g.stroke();
    let ex = 410, ey = 300 + Math.sin(t * 1.7) * 2;
    if (bite1 || bite2) { const t0 = bite1 ? 16 : 25; ey = 304 + 8 * Math.min(1, (t - t0) * 3); ex = 410 - (t - t0) * 12; }
    const caught = (t >= 22 && t < 25) ? 'boot' : (t >= 30 && t < 40) ? 'hand' : null;
    if (caught) { const t0 = caught === 'boot' ? 22 : 30, sw = Math.sin((t - t0) * 3) * 10 * Math.exp(-(t - t0) * 0.5); ex = tipx + sw; ey = tipy + 70; }
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(tipx, tipy); g.lineTo(ex, ey - (caught ? 14 : 0)); g.stroke();
    if (!caught) {
      for (let i = 0; i < 3; i++) { const r = ((t * 0.7 + i / 3) % 1); g.strokeStyle = `rgba(255,255,255,${0.4 * (1 - r)})`; g.beginPath(); g.ellipse(ex, ey + 4, 6 + r * 30, 2 + r * 8, 0, 0, TAU); g.stroke(); }
      if (!(bite1 || bite2) || (t % 0.3) < 0.2) { g.fillStyle = '#e02020'; g.beginPath(); g.arc(ex, ey, 6, PI, 0); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(ex, ey, 6, 0, PI); g.fill(); }
    } else if (caught === 'boot') {
      g.save(); g.translate(ex, ey); g.rotate(Math.sin(t * 3) * 0.2); g.fillStyle = '#3a2a1a'; g.beginPath(); g.moveTo(-8, -14); g.lineTo(8, -14); g.lineTo(8, 12); g.lineTo(26, 16); g.lineTo(26, 26); g.lineTo(-8, 26); g.closePath(); g.fill(); g.restore();
      for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(180,220,255,.8)'; g.beginPath(); g.arc(ex + 10 + i * 3, ey + 28 + ((t * 2 + i * 0.25) % 1) * 40, 2, 0, TAU); g.fill(); }
    } else {
      g.save(); g.translate(ex, ey); g.rotate(Math.sin(t * 2.5) * 0.15);
      g.fillStyle = '#d8d0c8'; g.fillRect(-8, -14, 16, 18); rr(g, -12, 2, 24, 24, 6); g.fill(); for (let i = 0; i < 4; i++) { rr(g, -12 + i * 6.2, 22, 5.4, 16 - Math.abs(i - 1.5) * 2, 2.7); g.fill(); } rr(g, 10, 4, 7, 14, 3.5); g.fill();
      g.fillStyle = '#e0c040'; g.fillRect(-12 + 6.2, 28, 5.4, 3);
      g.fillStyle = 'rgba(80,90,60,.7)'; g.fillRect(-8, -14, 16, 4); g.restore();
    }
    if (t < 3) { const a = 1 - k01(t, 2.2, 3); g.fillStyle = `rgba(20,40,30,${0.8 * a})`; g.fillRect(0, 110, W, 90); text(g, "REEL QUIET FISHIN'", W / 2, 142, 38, `rgba(255,245,220,${a})`, { font: F.serif }); text(g, 'with EARL', W / 2, 180, 20, `rgba(255,245,220,${a})`, { font: F.serif, style: 'italic', weight: 'normal' }); }
    g.fillStyle = 'rgba(255,240,220,.08)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(((t * 6 + i * 200) % (W + 200)) - 100, 210 + i * 8, 140, 12, 0, 0, TAU); g.fill(); }
    const c = capAt(FISH_CC, t); cc(g, c && c[2], H - 28);
    text(g, 'OUTDOORS 22', W - 14, 20, 12, 'rgba(255,255,255,.6)', { align: 'right', font: F.heavy });
  },
});

// ---------------------------------------------------------------- CH 23 emergency alert
const ALERT_LINES = ['THE GORE COUNTY OFFICE OF CIVIL DEFENSE', 'HAS ISSUED A BASEMENT WARNING', 'FOR YOUR AREA.', '', 'RESIDENTS IN BASEMENTS ARE ADVISED', 'TO REMAIN CALM.', '', 'DO NOT LOOK BEHIND YOU.', '', 'THIS IS NOT A TEST.'];
def({
  n: 23, key: 'alert', name: 'EMERGENCY ALERT', len: 24,
  init() { return {}; },
  draw(g, t) {
    if (t < 4) {
      const on = (t % 1) < 0.5; g.fillStyle = on ? '#c00000' : '#000'; g.fillRect(0, 0, W, H);
      text(g, 'EMERGENCY', W / 2, 150, 60, on ? '#fff' : '#c00000', { font: F.heavy }); text(g, 'ALERT', W / 2, 220, 60, on ? '#fff' : '#c00000', { font: F.heavy });
      return;
    }
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#c00000'; g.fillRect(0, 0, W, 50); text(g, 'EMERGENCY ALERT SYSTEM', W / 2, 26, 26, '#fff', { font: F.heavy });
    const chars = Math.floor((t - 4.3) * 22); let used = 0;
    font(g, 17, { font: F.mono }); g.textAlign = 'center'; g.textBaseline = 'middle';
    ALERT_LINES.forEach((l, i) => { const n = clamp(chars - used, 0, l.length); used += l.length + 4; if (n > 0) { g.fillStyle = i === 7 ? '#ff4040' : '#fff'; g.fillText(l.slice(0, n), W / 2, 86 + i * 24); } });
    if ((t % 1) < 0.5 && chars > 40) { g.fillStyle = '#fff'; g.fillRect(W / 2 - 4, 86 + 10 * 24, 8, 3); }
    ticker(g, 'THIS IS NOT A TEST  ■  STAY TUNED TO THIS STATION FOR FURTHER INSTRUCTIONS  ■  DO NOT GO UPSTAIRS  ■  DO NOT GO DOWNSTAIRS  ■  REMAIN WHERE YOU ARE  ■  ', t, H - 36, 36, 80, '#c00000', '#fff', 17, { font: F.heavy });
  },
});

// ---------------------------------------------------------------- CH 24 yule log
def({
  n: 24, key: 'fire', name: 'THE YULE LOG CHANNEL', len: 32,
  init() {
    const hearth = layer(W, H, (g) => {
      g.fillStyle = '#5a2a1a'; g.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 18) for (let x = ((y / 18) % 2) * 20; x < W + 40; x += 40) { g.fillStyle = `rgb(${130 + hash(x * 3 + y) * 50 | 0},${50 + hash(x + y * 7) * 24 | 0},${36 + hash(x * y) * 16 | 0})`; g.fillRect(x - 20 + 1, y + 1, 38, 16); }
      g.fillStyle = '#0a0503'; g.beginPath(); g.moveTo(90, H); g.lineTo(90, 150); g.quadraticCurveTo(W / 2, 100, W - 90, 150); g.lineTo(W - 90, H); g.fill();
      g.fillStyle = '#3a1a0a'; g.fillRect(40, 96, W - 80, 24); g.fillStyle = '#5a2a14'; g.fillRect(30, 90, W - 60, 10);
      g.strokeStyle = '#1a5a2a'; g.lineWidth = 10; g.beginPath(); for (let x = 30; x <= W - 30; x += 10) g.lineTo(x, 104 + Math.sin(x * 0.07) * 6); g.stroke();
      for (const [x, c] of [[120, '#c41e1e'], [W / 2, '#1a7a2a'], [W - 120, '#c41e1e']]) { g.fillStyle = c; g.beginPath(); g.moveTo(x - 14, 110); g.lineTo(x + 14, 110); g.lineTo(x + 14, 160); g.quadraticCurveTo(x + 30, 160, x + 30, 176); g.lineTo(x - 6, 176); g.quadraticCurveTo(x - 14, 176, x - 14, 160); g.fill(); g.fillStyle = '#fff'; g.fillRect(x - 16, 106, 32, 10); }
      text(g, 'MOM', 120, 140, 9, '#fff', { font: F.heavy }); text(g, 'DAD', W - 120, 140, 9, '#fff', { font: F.heavy }); text(g, '???', W / 2, 140, 9, '#fff', { font: F.heavy });
      g.fillStyle = '#2a1408'; g.beginPath(); g.moveTo(110, H); g.lineTo(130, 330); g.lineTo(W - 130, 330); g.lineTo(W - 110, H); g.fill();
    });
    return { hearth };
  },
  draw(g, t, st) {
    g.drawImage(st.hearth, 0, 0);
    const twitch = (t % 11) > 10.6 ? Math.sin(t * 40) * 4 : 0;
    // logs (one of them is somebody's leg)
    g.fillStyle = '#4a2a14'; g.save(); g.translate(W / 2 - 40, 320); g.rotate(-0.12); rr(g, -90, -14, 180, 28, 14); g.fill(); g.fillStyle = '#c89a60'; g.beginPath(); g.ellipse(90, 0, 8, 14, 0, 0, TAU); g.fill(); g.restore();
    g.save(); g.translate(W / 2 + 50, 312 + twitch * 0.3); g.rotate(0.18);
    g.fillStyle = '#3a2a1a'; rr(g, -90, -12, 150, 24, 12); g.fill();
    for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#c41e1e' : '#f0f0f0'; g.fillRect(52 + i * 6, -12, 6, 24); }
    g.fillStyle = '#1a1a1a'; g.save(); g.translate(86, 0); g.rotate(twitch * 0.05); rr(g, -4, -16, 26, 30, 6); g.fill(); g.restore(); g.restore();
    // flames
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 11; i++) {
      const x = 150 + i * 21, h = 70 + 40 * Math.sin(t * 3.1 + i * 1.7) * Math.sin(t * 1.3 + i) + 30 * hash(i), w = 18 + (i % 3) * 6, sway = Math.sin(t * 4 + i) * 10;
      g.fillStyle = lin(g, 0, 310, 0, 310 - h, [[0, 'rgba(255,240,160,.9)'], [0.35, 'rgba(255,150,40,.7)'], [1, 'rgba(200,40,10,0)']]);
      g.beginPath(); g.moveTo(x - w, 316); g.quadraticCurveTo(x - w * 0.6 + sway * 0.3, 316 - h * 0.5, x + sway, 316 - h); g.quadraticCurveTo(x + w * 0.6 + sway * 0.3, 316 - h * 0.5, x + w, 316); g.fill();
    }
    g.fillStyle = rad(g, W / 2, 300, 10, 200, [[0, 'rgba(255,140,40,.25)'], [1, 'rgba(255,140,40,0)']]); g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 10; i++) { const u = (t * 0.4 + hash(i)) % 1; g.fillStyle = `rgba(255,${180 - u * 120 | 0},60,${1 - u})`; g.fillRect(170 + hash(i + 3) * 170 + Math.sin(t * 2 + i) * 14, 300 - u * 170, 2, 2); }
    if ((t % 16) < 5) text(g, '♪ SEASON’S GREETINGS FROM KGOR ♪', W / 2, 28, 15, 'rgba(255,230,200,.8)', { font: F.serif });
  },
});

// ---------------------------------------------------------------- CH 25 nothing (or is it)
def({
  n: 25, key: 'dead', name: '', len: 20, audio: null,
  init() { return {}; },
  draw(g, t) {
    snow(g, t);
    const a = Math.max(0, Math.sin((t - 12) / 4 * PI)) * (t > 12 && t < 16 ? 0.22 : 0);
    if (a > 0) { g.fillStyle = `rgba(0,0,0,${a})`; g.beginPath(); g.ellipse(W / 2, H / 2, 60, 80, 0, 0, TAU); g.fill(); g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.ellipse(W / 2 - 22, H / 2 - 12, 8, 4, 0, 0, TAU); g.ellipse(W / 2 + 22, H / 2 - 12, 8, 4, 0, 0, TAU); g.fill(); }
  },
});

// ------------------------------------------------------------------ the set
const PAD = 0.5;                 // the audio files carry PAD s of the loop's end before it and its start after it
const SNOW_T = 0.32, OSD_T = 2.6;
const sfxURL = key => new URL(`../sfx/tv/${key}.m4a`, import.meta.url).href;
const SYS = ['static', 'on', 'off', 'click'];

// where the picture goes on the 'tv' prop (props.js), in propParts('tv') space (centred on its bounding box):
// the middle of the face of the glass, its size (4:3, inside the glass), and the way it faces.
export const TV_SCREEN = { x: -0.04, y: -0.199, z: 0.1962, w: 0.312, h: 0.234, normal: [0, 0, 1] };

export class TV {
  constructor() {
    this.canvas = cv(W, H);
    this.g = this.canvas.getContext('2d', { alpha: false });
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.channels = CHANNELS.map(c => ({ number: c.n, name: c.name || '—', key: c.key }));
    this.on = false; this.channel = 0; this.volume = 0.7; this.muted = false;
    this.clock = 1000 + Math.random() * 600;       // the stations are already broadcasting
    this._off = CHANNELS.map((c, i) => hash(i * 3.7 + 1) * c.len);
    this._st = new Map();
    this._acc = 1; this._snowT = 0; this._osdT = 0; this._volT = 0; this._pw = 99; this._powering = 0; this._entry = ''; this._entryT = 0;
    // overlays drawn on every frame (made once)
    this._glow = cv(128, 96); this._gg = this._glow.getContext('2d');
    this._lines = layer(W, H, (g) => { for (let y = 0; y < H; y += 3) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, y, W, 1); } });
    this._mask = layer(W, H, (g) => {
      g.fillStyle = rad(g, W / 2, H / 2, H * 0.42, W * 0.66, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.55)']]); g.fillRect(0, 0, W, H);
      g.fillStyle = rad(g, W * 0.3, H * 0.2, 10, W * 0.5, [[0, 'rgba(255,255,255,.07)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, W, H);
      g.fillStyle = '#000'; g.beginPath(); g.rect(0, 0, W, H); rr(g, 3, 3, W - 6, H - 6, 34, true); g.fill('evenodd');
    });
    this._offPic = layer(W, H, (g) => {   // a dead tube: dark grey-green glass with the room in it
      g.fillStyle = lin(g, 0, 0, W, H, [[0, '#2a322e'], [0.5, '#141a18'], [1, '#0a0c0c']]); g.fillRect(0, 0, W, H);
      g.fillStyle = rad(g, W * 0.3, H * 0.28, 4, W * 0.42, [[0, 'rgba(255,255,255,.08)'], [0.5, 'rgba(255,255,255,.025)'], [1, 'rgba(255,255,255,0)']]);
      g.beginPath(); g.ellipse(W * 0.32, H * 0.28, W * 0.3, H * 0.14, -0.5, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,.02)'; g.beginPath(); g.ellipse(W * 0.72, H * 0.8, W * 0.2, H * 0.05, -0.4, 0, TAU); g.fill();
      g.drawImage(this._mask, 0, 0);
    });
    this.g.drawImage(this._offPic, 0, 0); this.texture.needsUpdate = true; this._offShown = true;
    // audio
    this.ac = null; this._enc = {}; this._dec = new Map(); this._sys = {}; this._tok = 0; this._src = null; this._srcFor = -1; this._staticSrc = null;
  }

  // ---------------------------------------------------------------- controls
  power(on = !this.on) {
    on = !!on; if (on === this.on) return;
    this.on = on; this._pw = 0;
    if (on) { this._osdT = OSD_T; this._snowT = 0.15; this._acc = 1; }
    this._oneShot(on ? 'on' : 'off', on ? 0.9 : 0.8);
    this._tune();
  }
  next(dir = 1) { const n = CHANNELS.length; this.setChannel(((this.channel + (dir < 0 ? -1 : 1)) % n + n) % n); }
  setChannel(i) {
    const n = CHANNELS.length; i = ((Math.round(i) % n) + n) % n;
    this.channel = i; this._entry = '';
    if (!this.on) return;
    this._snowT = SNOW_T; this._osdT = OSD_T; this._acc = 1;
    this._oneShot('click', 0.5);
    this._tune();
  }
  // type a channel number on the keypad: two digits, or one and a pause
  digit(d) {
    if (!this.on) return;
    this._entry = (this._entry + String(d | 0)).slice(-2); this._entryT = 1.6; this._osdT = OSD_T; this._acc = 1;
    if (this._entry.length === 2) this._commitEntry();
  }
  _commitEntry() {
    const num = parseInt(this._entry, 10); this._entry = '';
    let i = CHANNELS.findIndex(c => c.n === num); if (i < 0) i = CHANNELS.findIndex(c => c.key === 'dead');
    this.setChannel(i);
  }
  setVolume(v) { this.volume = clamp(v); this.muted = false; this._volT = OSD_T; this._acc = 1; this._applyVol(); }
  volumeStep(dir = 1) { this.setVolume(Math.round((this.volume + (dir < 0 ? -0.1 : 0.1)) * 10) / 10); }
  mute(m = !this.muted) { this.muted = !!m; this._volT = OSD_T; this._acc = 1; this._applyVol(); }
  // draw any channel's picture at time t into some other canvas (thumbnails, tests)
  renderChannelTo(i, t, canvas) { const g = canvas.getContext('2d'); g.save(); g.scale(canvas.width / W, canvas.height / H); this._drawChannel(g, i, t); g.restore(); }
  phase(i = this.channel) { const c = CHANNELS[i]; return ((this.clock + this._off[i]) % c.len + c.len) % c.len; }

  // ---------------------------------------------------------------- per frame
  update(dt, time) {
    dt = Math.min(Math.max(dt || 0, 0), 0.25);
    if (!this.on && this._pw > 0.6) {   // off and settled: nothing to do (after showing the dead glass once)
      if (!this._offShown) { this._offShown = true; this.g.drawImage(this._offPic, 0, 0); this.texture.needsUpdate = true; }
      return;
    }
    this._offShown = false;
    this._pw += dt; this.clock += dt;
    this._snowT -= dt; this._osdT -= dt; this._volT -= dt;
    if (this._entryT > 0 && (this._entryT -= dt) <= 0 && this._entry) this._commitEntry();
    // while its soundtrack plays, the channel's picture follows the sound
    const ac = this.ac;
    if (this.on && this._src && this._srcFor === this.channel && ac && ac.state === 'running') {
      const L = CHANNELS[this.channel].len, want = ac.currentTime - this._srcT0;
      if (want > 0) { let d = ((want - this.phase()) % L + L) % L; if (d > L / 2) d -= L; this.clock += Math.abs(d) < 0.3 ? d * 0.3 : d; }
    }
    this._acc += dt;
    if (this._acc < 1 / FPS) return;
    this._acc = 0;
    this._frame();
  }
  _drawChannel(g, i, t) {
    const c = CHANNELS[i];
    let st = this._st.get(c.key); if (!st) { st = c.init() || {}; this._st.set(c.key, st); }
    g.save(); c.draw(g, t, st); g.restore();
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = true;
  }
  _frame() {
    const g = this.g;
    if (!this.on) {   // switching off: the picture folds into a line, then a dot
      const u = this._pw;
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      if (u < 0.12) { const h = H * (1 - u / 0.12) + 2; g.fillStyle = '#e8f0ff'; g.fillRect(0, H / 2 - h / 2, W, h); }
      else if (u < 0.3) { const w = W * (1 - (u - 0.12) / 0.18) + 4; g.fillStyle = '#fff'; g.fillRect(W / 2 - w / 2, H / 2 - 1.5, w, 3); }
      else if (u < 0.6) { const a = 1 - (u - 0.3) / 0.3; g.fillStyle = rad(g, W / 2, H / 2, 0, 14, [[0, `rgba(255,255,255,${a})`], [1, 'rgba(255,255,255,0)']]); g.fillRect(W / 2 - 20, H / 2 - 20, 40, 40); }
      if (u >= 0.6) g.drawImage(this._offPic, 0, 0); else g.drawImage(this._mask, 0, 0);
      this.texture.needsUpdate = true;
      return;
    }
    const i = this.channel, c = CHANNELS[i];
    if (this._snowT > 0 || (c.key === 'dead')) { if (c.key === 'dead' && this._snowT <= 0) this._drawChannel(g, i, this.phase(i)); else snow(g, this.clock); }
    else this._drawChannel(g, i, this.phase(i));
    // on-screen display
    if (this._osdT > 0 || this._entry) {
      const label = this._entry ? `CH ${this._entry}-` : `CH ${String(c.n).padStart(2, '0')}`;
      text(g, label, W - 26, 40, 40, '#46ff6a', { align: 'right', font: F.mono, stroke: '#000', sw: 6 });
      if (!this._entry && c.name) text(g, c.name, W - 26, 74, 15, '#46ff6a', { align: 'right', font: F.mono, stroke: '#000', sw: 4, max: W - 60 });
    }
    if (this._volT > 0) {
      text(g, this.muted ? 'MUTE' : 'VOLUME', 40, H - 64, 18, '#46ff6a', { align: 'left', font: F.mono, stroke: '#000', sw: 4 });
      for (let k = 0; k < 10; k++) { g.fillStyle = '#000'; g.fillRect(38 + k * 22, H - 50, 18, 22); g.fillStyle = !this.muted && k < Math.round(this.volume * 10) ? '#46ff6a' : '#153a1c'; g.fillRect(40 + k * 22, H - 48, 14, 18); }
    }
    // the tube: glow, scanlines, mask
    const gg = this._gg; gg.drawImage(this.canvas, 0, 0, 128, 96);
    g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.3; g.drawImage(this._glow, 0, 0, W, H);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.drawImage(this._lines, 0, 0);
    // switching on: a bright line opening up
    if (this._pw < 0.45) { const u = this._pw / 0.45, h = H * eo(u); g.fillStyle = '#000'; g.fillRect(0, 0, W, H / 2 - h / 2); g.fillRect(0, H / 2 + h / 2, W, H / 2 - h / 2 + 1); g.fillStyle = `rgba(230,240,255,${0.7 * (1 - u)})`; g.fillRect(0, H / 2 - h / 2, W, h); }
    g.drawImage(this._mask, 0, 0);
    this.texture.needsUpdate = true;
  }

  // ---------------------------------------------------------------- sound
  attachAudio(audioContext, destinationNode) {
    this._stopAudio();
    const ac = this.ac = audioContext;
    this._out = ac.createGain(); this._out.connect(destinationNode);
    this._prog = ac.createGain(); this._prog.gain.value = 0; this._prog.connect(this._out);
    this._stat = ac.createGain(); this._stat.gain.value = 0; this._stat.connect(this._out);
    this._fx = ac.createGain(); this._fx.gain.value = 0.8; this._fx.connect(destinationNode);
    this._applyVol();
    for (const k of SYS) this._decode(k, true);
    if (this.on) this._tune();
  }
  _applyVol() { if (this._out) this._out.gain.setTargetAtTime(this.muted ? 0 : this.volume * this.volume * 1.4, this.ac.currentTime, 0.02); }
  _fetch(key) {
    if (!this._enc[key]) this._enc[key] = fetch(sfxURL(key)).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
    return this._enc[key];
  }
  async _decode(key, sys = false) {
    if (sys && this._sys[key]) return this._sys[key];
    if (!sys && this._dec.has(key)) { const b = this._dec.get(key); this._dec.delete(key); this._dec.set(key, b); return b; }
    const enc = await this._fetch(key); if (!enc || !this.ac) return null;
    let buf; try { buf = await this.ac.decodeAudioData(enc.slice(0)); } catch (e) { return null; }
    if (sys) return this._sys[key] = buf;
    this._dec.set(key, buf); while (this._dec.size > 4) this._dec.delete(this._dec.keys().next().value);
    return buf;
  }
  async _oneShot(key, gain = 1) {
    if (!this.ac) return; const buf = await this._decode(key, true); if (!buf || !this.ac) return;
    const s = this.ac.createBufferSource(), gn = this.ac.createGain(); gn.gain.value = gain; s.buffer = buf; s.connect(gn); gn.connect(this._fx); s.start();
  }
  async _startStatic() {
    if (this._staticSrc || !this.ac) return; const buf = await this._decode('static', true); if (!buf || this._staticSrc || !this.ac) return;
    const s = this.ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = PAD; s.loopEnd = buf.duration - PAD; s.connect(this._stat); s.start(0, PAD); this._staticSrc = s;
  }
  _stopProg(at) {
    const s = this._src; if (!s) return; this._src = null; this._srcFor = -1;
    const now = this.ac.currentTime; this._prog.gain.cancelScheduledValues(now); this._prog.gain.setTargetAtTime(0, now, 0.015);
    try { s.stop(now + 0.08); } catch (e) { }
  }
  _tune() {
    if (!this.ac) return;
    const tok = ++this._tok, ac = this.ac, now = ac.currentTime;
    this._stopProg();
    if (!this.on) {
      this._stat.gain.cancelScheduledValues(now); this._stat.gain.setTargetAtTime(0, now, 0.01);
      if (this._staticSrc) { try { this._staticSrc.stop(now + 0.1); } catch (e) { } this._staticSrc = null; }
      return;
    }
    this._startStatic();
    const c = CHANNELS[this.channel], dead = c.audio === null;
    this._stat.gain.cancelScheduledValues(now); this._stat.gain.setTargetAtTime(dead ? 0.45 : 0.6, now, 0.01);
    if (dead) return;
    const i = this.channel;
    this._decode(c.key).then(buf => {
      if (!buf || tok !== this._tok || !this.on) return;
      const t0 = ac.currentTime, when = t0 + Math.max(0.02, this._snowT), lat = (ac.outputLatency || 0) + (ac.baseLatency || 0);
      const ph = this.phase(i), phase = ((ph + (when - t0) + lat) % c.len + c.len) % c.len;
      const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + c.len; s.connect(this._prog);
      s.start(when, PAD + phase);
      this._prog.gain.cancelScheduledValues(t0); this._prog.gain.setValueAtTime(0, t0); this._prog.gain.setTargetAtTime(1, when, 0.01);
      this._stat.gain.cancelScheduledValues(t0); this._stat.gain.setTargetAtTime(0, when, 0.02);
      this._src = s; this._srcFor = i;
      // what is heard at ac time x is loop position x - _srcT0; update() keeps the picture on it
      this._srcT0 = when + lat - phase;
    });
  }
  _stopAudio() {
    if (!this.ac) return;
    try { this._src?.stop(); } catch (e) { } try { this._staticSrc?.stop(); } catch (e) { }
    for (const n of [this._out, this._prog, this._stat, this._fx]) try { n?.disconnect(); } catch (e) { }
    this._src = this._staticSrc = null; this._srcFor = -1;
  }
  dispose() {
    this._tok++; this._stopAudio(); this.ac = null; this._dec.clear(); this._enc = {}; this._sys = {}; this._st.clear();
    this.texture.dispose();
  }
}

// ------------------------------------------------------------------ the remote
// A 90s TV remote, 19 cm long, lying along -Z (tip and IR window at -Z), buttons up (+Y), origin
// where the hand holds it, a third of the way from the back end. group.userData.buttons gives
// each button's centre on its top { x, y, z, r } in the remote's own space, for pressing.
const RL = 0.19, RW = 0.05, RT = 0.021;
function roundRectShape(w, h, r, cx = 0, cy = 0, Kind = THREE.Shape) {
  const s = new Kind(), x = cx - w / 2, y = cy - h / 2; r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
function mergeGeos(list) {
  const pos = [], nrm = [];
  for (let g of list) { if (g.index) g = g.toNonIndexed(); pos.push(...g.attributes.position.array); nrm.push(...g.attributes.normal.array); g.dispose(); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return out;
}
export function buildRemote() {
  const grp = new THREE.Group(); grp.name = 'tvRemote';
  const zTip = -RL * 2 / 3, zBack = RL / 3, top = RT / 2;
  // body: a tapered slab with soft edges (wider at the tip end)
  const sh = new THREE.Shape(), wb = 0.0215, wt = 0.025, y0 = zTip, y1 = zBack, rc = 0.011;
  // shape space: x across, y = -z (so the tip is +y)
  sh.moveTo(-wb + rc, -y1); sh.lineTo(wb - rc, -y1); sh.quadraticCurveTo(wb, -y1, wb, -y1 + rc);
  sh.bezierCurveTo(wb + 0.001, -0.02, wt, -y0 - 0.04, wt, -y0 - rc); sh.quadraticCurveTo(wt, -y0, wt - rc, -y0);
  sh.lineTo(-wt + rc, -y0); sh.quadraticCurveTo(-wt, -y0, -wt, -y0 - rc); sh.bezierCurveTo(-wt, -y0 - 0.04, -wb - 0.001, -0.02, -wb, -y1 + rc); sh.quadraticCurveTo(-wb, -y1, -wb + rc, -y1);
  const bev = 0.0045;
  const body = new THREE.ExtrudeGeometry(sh, { depth: RT - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.9, bevelSegments: 4, curveSegments: 10 });
  body.rotateX(-PI / 2); body.translate(0, -(RT / 2 - bev), 0);
  // a slightly fatter back under the batteries
  const bat = new THREE.ExtrudeGeometry(roundRectShape(0.036, 0.075, 0.01, 0, 0.025), { depth: 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 3, curveSegments: 6 });
  bat.rotateX(PI / 2); bat.translate(0, -RT / 2 + 0.001, 0);
  const bodyMat = new THREE.MeshPhongMaterial({ color: 0x1c1d20, specular: 0x2c2c30, shininess: 34 });
  const bodyMesh = new THREE.Mesh(mergeGeos([body, bat]), bodyMat); bodyMesh.name = 'remoteBody'; grp.add(bodyMesh);
  // the printed panel on top (and the buttons take their colours and labels from the same picture)
  const PW = 0.04, PL = 0.168, pz0 = zTip + 0.008;          // panel spans z pz0 .. pz0 + PL
  const TW = 256, TH = Math.round(256 * PL / PW);
  const tex = layer(TW, TH, (g) => {
    const sx = TW / PW, X = x => (x + PW / 2) * sx, Y = d => d * sx;   // d = distance from the panel's tip end
    g.fillStyle = '#18191c'; rr(g, 0, 0, TW, TH, 40); g.fill();
    g.fillStyle = lin(g, 0, 0, TW, 0, [[0, '#202226'], [0.5, '#2a2c31'], [1, '#1e2024']]); rr(g, 6, 6, TW - 12, TH - 12, 36); g.fill();
    const lab = (s, x, d, size, col = '#d8d8d0') => text(g, s, X(x), Y(d), size, col, { font: F.sans });
    for (const b of REMOTE_KEYS) {
      const cx = X(b.x), cy = Y(b.d), w = b.w * sx, h = b.h * sx;
      g.fillStyle = b.col; if (b.round) { g.beginPath(); g.arc(cx, cy, w / 2, 0, TAU); g.fill(); } else { rr(g, cx - w / 2, cy - h / 2, w, h, Math.min(w, h) * 0.35); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.08)'; if (b.round) { g.beginPath(); g.arc(cx - w * 0.1, cy - h * 0.15, w * 0.3, 0, TAU); g.fill(); } else { rr(g, cx - w / 2 + 3, cy - h / 2 + 2, w - 6, h * 0.35, 4); g.fill(); }
      if (b.label) text(g, b.label, cx, cy + 1, b.ls ?? h * 0.55, b.lc ?? '#1a1a1a', { font: F.sans, max: w * 0.9 });
      if (b.labels) { for (const [s2, dd] of b.labels) text(g, s2, cx, Y(b.d + dd) + 1, b.ls, b.lc, { font: F.sans }); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(cx - w / 2 + 3, cy - 1, w - 6, 2); }
      if (b.under) lab(b.under, b.x, b.d - b.h / 2 - 0.0028, 13);
    }
    lab('CH', 0.0145, 0.0925, 14); lab('VOL', -0.0145, 0.0925, 14);
    g.strokeStyle = '#d8d8d0'; g.lineWidth = 2; g.strokeRect(X(-0.0195), Y(0.0335), X(0.0195) - X(-0.0195), Y(0.088) - Y(0.0335));
    text(g, 'VISIONEX', TW / 2, Y(0.152), 26, '#c8c8c0', { font: F.heavy });
    text(g, 'REMOTE CONTROL  RC-13', TW / 2, Y(0.161), 11, '#8a8a84', { font: F.sans });
    g.fillStyle = '#c41e1e'; g.beginPath(); g.arc(X(0.0135), Y(0.012), 5, 0, TAU); g.fill();
  });
  const map = new THREE.CanvasTexture(tex); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const uvTop = (geo) => {   // project the picture straight down onto the panel and the keys
    const P = geo.attributes.position, uv = new Float32Array(P.count * 2);
    for (let i = 0; i < P.count; i++) { uv[i * 2] = (P.getX(i) + PW / 2) / PW; uv[i * 2 + 1] = 1 - (P.getZ(i) - pz0) / PL; }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
  };
  const panelGeo = new THREE.ShapeGeometry(roundRectShape(PW, PL, 0.006), 6); panelGeo.rotateX(-PI / 2); panelGeo.translate(0, top + 0.0003, pz0 + PL / 2);
  const panel = new THREE.Mesh(uvTop(panelGeo), new THREE.MeshPhongMaterial({ map, specular: 0x4a4a4a, shininess: 70 })); panel.name = 'remotePanel'; grp.add(panel);
  // keys: soft rubber
  const keys = [], buttons = {};
  for (const b of REMOTE_KEYS) {
    const z = pz0 + b.d, hgt = b.tall ?? 0.0026, bv = Math.min(0.0012, hgt * 0.45);
    const shp = b.round ? (() => { const s = new THREE.Shape(); s.absarc(0, 0, b.w / 2 - bv, 0, TAU); return s; })() : roundRectShape(b.w - bv * 2, b.h - bv * 2, Math.min(b.w, b.h) * 0.3);
    const kg = new THREE.ExtrudeGeometry(shp, { depth: hgt - bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 2, curveSegments: b.round ? 14 : 5 });
    kg.rotateX(-PI / 2); kg.translate(b.x, top + bv * 0.2, z);
    keys.push(kg);
    const yTop = top + hgt + bv * 0.2;
    for (const [name, dz] of b.press) buttons[name] = { x: b.x, y: yTop, z: z + dz, r: Math.min(b.w, b.press.length > 1 ? b.h / 2 : b.h) / 2 + 0.002 };
  }
  const keyMesh = new THREE.Mesh(uvTop(mergeGeos(keys)), new THREE.MeshPhongMaterial({ map, specular: 0x161616, shininess: 7 })); keyMesh.name = 'remoteKeys'; grp.add(keyMesh);
  // IR window at the tip, and the little LED that lights while a key is pressed
  const ir = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.0075, 0.003), new THREE.MeshPhongMaterial({ color: 0x2a0406, specular: 0x9a6a6a, shininess: 110 }));
  ir.position.set(0, 0.0005, zTip - 0.0002); ir.name = 'remoteIR'; grp.add(ir);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.0013, 8, 6), new THREE.MeshBasicMaterial({ color: 0x3a0808 }));
  led.position.set(0.0135, top + 0.0004, pz0 + 0.012); led.scale.y = 0.5; led.name = 'remoteLED'; grp.add(led);
  grp.userData.buttons = buttons;
  grp.userData.led = led;
  grp.userData.size = { length: RL, width: RW, thickness: RT };
  // light the LED briefly: remote.userData.blink()
  grp.userData.blink = () => { led.material.color.setHex(0xff2a1a); clearTimeout(grp.userData._lt); grp.userData._lt = setTimeout(() => led.material.color.setHex(0x3a0808), 160); };
  return grp;
}
// key layout: x across (m), d = distance from the panel's tip end (m), w/h size, colours and labels
const GREY = '#a7a9ad', DARK = '#45474c';
const REMOTE_KEYS = [
  { x: -0.0125, d: 0.013, w: 0.011, h: 0.011, round: true, col: '#c0281e', label: '⏻', lc: '#fff', ls: 20, press: [['power', 0]], under: null, tall: 0.003 },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n, i) => ({ x: (i % 3 - 1) * 0.0128, d: 0.041 + (i / 3 | 0) * 0.0135, w: 0.0105, h: 0.0085, col: GREY, label: String(n), ls: 26, press: [[String(n), 0]] })),
  { x: -0.0128, d: 0.0815, w: 0.0105, h: 0.0085, col: GREY, label: '-/--', ls: 15, press: [['dash', 0]] },
  { x: 0, d: 0.0815, w: 0.0105, h: 0.0085, col: GREY, label: '0', ls: 26, press: [['0', 0]] },
  { x: 0.0128, d: 0.0815, w: 0.0105, h: 0.0085, col: GREY, label: '↵', ls: 22, press: [['enter', 0]] },
  { x: -0.0145, d: 0.112, w: 0.0095, h: 0.03, col: DARK, labels: [['+', -0.0075], ['−', 0.0075]], lc: '#e8e8e0', ls: 28, press: [['volUp', -0.0075], ['volDown', 0.0075]], tall: 0.0032 },
  { x: 0.0145, d: 0.112, w: 0.0095, h: 0.03, col: DARK, labels: [['▲', -0.0075], ['▼', 0.0075]], lc: '#e8e8e0', ls: 20, press: [['chUp', -0.0075], ['chDown', 0.0075]], tall: 0.0032 },
  { x: 0, d: 0.106, w: 0.009, h: 0.009, round: true, col: '#d8a020', label: 'M', ls: 18, press: [['mute', 0]] },
  { x: 0, d: 0.121, w: 0.009, h: 0.0055, col: GREY, label: 'MENU', ls: 13, press: [['menu', 0]] },
  { x: -0.0125, d: 0.136, w: 0.012, h: 0.0055, col: '#3a6ac0', label: 'TV/AV', lc: '#fff', ls: 13, press: [['input', 0]] },
  { x: 0.0125, d: 0.136, w: 0.012, h: 0.0055, col: '#3a9a4a', label: 'SLEEP', lc: '#fff', ls: 13, press: [['sleep', 0]] },
];
// what each button does on a TV: tv[remoteAction(name)] style helper. Returns true if it did something.
export function pressRemote(tv, name) {
  switch (name) {
    case 'power': tv.power(); return true;
    case 'chUp': tv.next(1); return true;
    case 'chDown': tv.next(-1); return true;
    case 'volUp': tv.volumeStep(1); return true;
    case 'volDown': tv.volumeStep(-1); return true;
    case 'mute': tv.mute(); return true;
    default: if (/^[0-9]$/.test(name)) { tv.digit(+name); return true; } return false;
  }
}
// a ready-made screen for the 'tv' prop: add it as a child of the prop's mesh (same centred frame).
// Slightly bulged like a picture tube. The picture is emissive (it glows in a dark room); the glass
// itself is dark and glossy, so the room's lights reflect in it, on or off.
export function screenMesh(tv) {
  const s = TV_SCREEN, geo = new THREE.PlaneGeometry(s.w, s.h, 12, 9), P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) { const u = P.getX(i) / (s.w / 2), v = P.getY(i) / (s.h / 2); P.setZ(i, 0.0035 * (1 - u * u * 0.6) * (1 - v * v * 0.6)); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color: 0x080a09, emissive: 0xffffff, emissiveMap: tv.texture, specular: 0x404040, shininess: 90, toneMapped: false }));
  m.position.set(s.x, s.y, s.z); m.name = 'tvScreen';
  return m;
}
