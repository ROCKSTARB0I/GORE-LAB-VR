// The household at Ravenscourt: four butlers and the old man who owns the place. They're ordinary
// townsfolk to the game (main.js: hurt, frightened, killed like anyone); here are their clothes, their
// faces, how they hold themselves, how they find their way about a house with three floors, and what
// they do all evening:
//   the doorman   waits inside the front door, bows you in, shows you the way
//   the footman   carries a tray of champagne round the ballroom and offers it to you
//   the waiter    sees to the dining room: the sideboard, the table, the fire
//   the steward   walks the whole house, up the stairs and along the passages, and stands aside for you
//   his lordship  sits by the ballroom fire with a brandy, stands at the gramophone, strolls his rooms,
//                 and is not impressed by you
// Poses: each has their own copy of the body's rest frame (d.R) and it's moved, so the muscles do the rest.
// Nobody speaks: there are no recorded lines for them yet (see the list in LINES, nothing plays them).
import * as THREE from '../../vendor/three.module.js';
import { faceTex } from '../ragdoll.js?v=64';
import { PB, propAtlas } from '../props.js?v=64';

const V3 = THREE.Vector3, PI = Math.PI, TAU = PI * 2, HP = PI / 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const UPV = new V3(0, 1, 0), XV = new V3(1, 0, 0), ZV = new V3(0, 0, 1);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _a = new V3(), _b = new V3(), _c = new V3(), _v = new V3();
const F = [3.45, 7.85, 11.85];   // the floors

// Lines they could say one day, for someone to record: [id, who, when, words]. Nothing plays these.
export const LINES = [
  ['manor_door_1', 'doorman', 'you come in at the front door', 'Good evening. We were not expecting anyone in this weather.'],
  ['manor_door_2', 'doorman', 'you come in again', 'Welcome back. Do wipe your feet.'],
  ['manor_tray_1', 'footman', 'holding out the tray', 'Champagne?'],
  ['manor_tray_2', 'footman', 'you walk off without one', 'Very good.'],
  ['manor_dine_1', 'waiter', 'you come into the dining room', 'Dinner is at nine. Please do not touch the silver.'],
  ['manor_hall_1', 'steward', 'standing aside for you in a passage', 'After you.'],
  ['manor_hall_2', 'steward', 'you are on the top floor', 'This part of the house is private.'],
  ['manor_lord_1', 'his lordship', 'he first notices you', 'And who, precisely, let you in?'],
  ['manor_lord_2', 'his lordship', 'you stand too close', 'You are dripping on my floor.'],
  ['manor_lord_3', 'his lordship', 'checking his watch', 'Is there something you want, or do you simply intend to stand there?'],
  ['manor_lord_4', 'his lordship', 'you play the piano badly', 'That instrument is older than your country. Kindly stop.'],
  ['manor_lord_5', 'his lordship', 'turning away', 'Harrow. Show this person out.'],
];

// ------------------------------------------------------------------ cloth
// Half the width and depth of the body's trunk at a height (as ragdoll.js shapes it)
const hw = y => { const u = clamp((y + 0.3) / 0.6, 0, 1); let w = u < 0.3 ? 0.183 - 0.07 * Math.sin(u / 0.3 * HP) * 0.33 : u < 0.72 ? 0.16 + 0.04 * ((u - 0.3) / 0.42) ** 1.3 : 0.2 + 0.006 * Math.sin(Math.min(1, (u - 0.72) / 0.16) * HP); if (u > 0.86) w *= 0.62 + 0.38 * Math.sqrt(Math.max(0, 1 - ((u - 0.86) / 0.14) ** 2)); return w; };
const hd = y => { const u = clamp((y + 0.3) / 0.6, 0, 1); let d = 0.105; if (u > 0.82) d *= 0.6 + 0.4 * Math.sqrt(Math.max(0, 1 - ((u - 0.82) / 0.18) ** 2)); if (u < 0.3) d *= 1 + 0.12 * (1 - u / 0.3); return d; };
const zf = (x, y, o = 0) => hd(y) * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(x) / hw(y)), 3.2)), 1 / 3.2) + o;   // the front of it at x
const css = c => `rgb(${c >> 16},${c >> 8 & 255},${c & 255})`;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const toTex = (c, rep) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; };
const TEX = {}, COAT = 0x2b2b33, SATIN = 0x3d3d48, GREY = 0x77746e, VELVET = 0x6b1626, SILK = 0x2a2327, SHIRT = 0xe9e6dc, GOLD = 0xd8ac48;
function grain(g, W, H, k, n, vert = true) { for (let i = 0; i < n; i++) { g.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${k})` : `rgba(255,255,255,${k * 0.7})`; g.fillRect(Math.random() * W, Math.random() * H, vert ? 1 : 3, vert ? 3 : 1); } }
// two flat drawings (front, back) wrapped onto the trunk's own map
function wrapTrunk(front, back) {
  const W = front.width, H = front.height;
  const out = canvas(2048, H), g = out.getContext('2d'), s36 = i => { const c = Math.cos(i / 36 * TAU); return Math.sign(c) * Math.pow(Math.abs(c), 0.625); };
  g.imageSmoothingQuality = 'high'; for (let x = 0; x < 2048; x++) { const at = q => { const a = q / 2048 * 36, i = Math.min(35, Math.floor(a)); return ((s36(i) + (s36(i + 1) - s36(i)) * (a - i)) * 0.5 + 0.5) * W; }, p0 = at(x), p1 = at(x + 1), w = Math.max(1, Math.abs(p1 - p0)), px = clamp((p0 + p1) / 2, w / 2, W - w / 2); g.drawImage(x < 1024 ? front : back, px - w / 2, 0, w, H, x, 0, 1, H); }
  return toTex(out, [1 / 3, 1 / 2]);
}
// The trunk: drawn flat (across: -1..1 of its width at that height; y in metres), then wrapped on column by column,
// because the body's own map runs evenly round its corners, not straight across its front.
function trunk(kind) {
  if (TEX[kind]) return TEX[kind];
  const W = 1024, H = 768, lord = kind === 'lord', base = lord ? VELVET : COAT, lap = lord ? SILK : SATIN;
  const Y = y => (0.3 - y) / 0.6 * H, X = (x, y) => W / 2 + x / hw(y) * W / 2;
  const front = canvas(W, H), back = canvas(W, H);
  for (const [cv, isF] of [[front, 1], [back, 0]]) {
    const g = cv.getContext('2d'); g.lineJoin = g.lineCap = 'round';
    const path = pts => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(X(x, y), Y(y)) : g.moveTo(X(x, y), Y(y))); };
    const poly = (pts, col) => { path(pts); g.closePath(); g.fillStyle = col; g.fill(); };
    const line = (pts, col, w) => { path(pts); g.strokeStyle = col; g.lineWidth = w; g.stroke(); };
    const dot = (x, y, r, col) => { g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(X(x, y) + 1.5, Y(y) + 2, r * 1.15, r * 1.1, 0, 0, TAU); g.fill(); const q = g.createRadialGradient(X(x, y) - r * 0.35, Y(y) - r * 0.35, r * 0.1, X(x, y), Y(y), r); q.addColorStop(0, '#fff'); q.addColorStop(0.35, col); q.addColorStop(1, col); g.fillStyle = q; g.beginPath(); g.arc(X(x, y), Y(y), r, 0, TAU); g.fill(); };
    g.fillStyle = css(base); g.fillRect(0, 0, W, H);
    const soft = (pts, col, w, b = 14) => { g.save(); g.filter = `blur(${b}px)`; line(pts, col, w); g.restore(); };
    if (isF) {
      // shirt, waistcoat, then the coat's two fronts over them
      const open = lord ? y => 0.062 + 0.02 * clamp((0.2 - y) / 0.4, 0, 1) : y => y > 0.05 ? 0.078 : 0.078 + 0.035 * (0.05 - y) / 0.17, hem = lord ? -0.3 : -0.125;
      const col = []; for (let y = 0.3; y >= hem - 0.001; y -= 0.025) col.push(y);
      poly([...col.map(y => [-open(y), y]), ...col.slice().reverse().map(y => [open(y), y])], lord ? '#4a3a1c' : css(GREY));
      if (!lord) poly([[-0.112, -0.1], [-0.03, -0.185], [0, -0.165], [0.03, -0.185], [0.112, -0.1]], css(GREY));   // the waistcoat's points, below the coat
      const vt = lord ? 0.1 : 0.06;
      if (lord) for (let i = 0; i < 90; i++) { const y = 0.14 - (i / 90) * 0.42, x = ((i * 37) % 17 / 17 - 0.5) * 0.15; g.strokeStyle = i & 1 ? 'rgba(232,192,104,.5)' : 'rgba(20,10,4,.5)'; g.lineWidth = 1.6; g.beginPath(); g.arc(X(x, y), Y(y), 5 + i % 4, i, i + 4); g.stroke(); }   // brocade
      else for (let x = -0.11; x < 0.111; x += 0.0065) line([[x, 0.2], [x, -0.18]], 'rgba(30,28,26,.16)', 1.4);   // a fine stripe
      poly([[-0.075, 0.3], [0, vt], [0.075, 0.3]], css(SHIRT)); for (const x of [-0.034, -0.024, -0.014, 0.014, 0.024, 0.034]) line([[x, 0.3], [x * 0.9, vt + Math.abs(x) * 3.4]], 'rgba(90,84,70,.28)', 1.3);   // pleats
      for (const m of [-1, 1]) { line([[m * 0.078, 0.3], [m * 0.002, vt - 0.002]], 'rgba(0,0,0,.6)', 4); line([[m * 0.083, 0.297], [m * 0.02, vt + 0.024], [m * 0.012, vt - 0.012]], lord ? 'rgba(230,190,110,.5)' : 'rgba(255,255,255,.16)', 3); }
      for (let i = 0; i < 2 && !lord; i++) dot(0, 0.2 - i * 0.06, 3.6, '#d8d2c0');
      line([[0.002, vt - 0.004], [0.002, hem - (lord ? 0 : 0.04)]], 'rgba(0,0,0,.5)', 2.6);
      for (let i = 0; i < 5; i++) dot(-0.006, vt - 0.03 - i * (lord ? 0.05 : 0.04), 5, lord ? '#d8ac48' : '#2a2a2c');
      for (const m of [-1, 1]) line([[m * 0.035, -0.05], [m * 0.082, -0.038]], 'rgba(0,0,0,.45)', 3);   // its pockets
      // the coat's edges, its shadow on the waistcoat, the lapels (there's a raised pair over these)
      for (const m of [-1, 1]) {
        soft(col.map(y => [m * (open(y) - 0.006), y]), 'rgba(0,0,0,.55)', 12, 5); line(col.map(y => [m * open(y), y]), 'rgba(0,0,0,.85)', 3);
        poly(lord ? [[m * 0.06, 0.3], [m * 0.1, 0.28], [m * 0.122, 0.16], [m * 0.11, 0], [m * 0.074, -0.12], [m * 0.07, -0.1], [m * 0.064, 0.1]] : [[m * 0.07, 0.3], [m * 0.09, 0.29], [m * 0.14, 0.175], [m * 0.1, 0.04], [m * 0.08, 0], [m * 0.078, 0.1]], css(lap));
        if (!lord) { dot(m * 0.118, -0.02, 6, '#15151a'); dot(m * 0.122, -0.07, 6, '#15151a'); poly([[m * 0.113, -0.125], [m * 0.2, -0.2], [m * 0.2, -0.31], [m * 0.02, -0.31], [m * 0.02, -0.18], [m * 0.1, -0.12]], '#222229'); line([[m * 0.113, -0.125], [m * 0.15, -0.14], [m * 0.2, -0.2]], 'rgba(0,0,0,.7)', 4); }
        line([[m * 0.1, 0.1], [m * 0.15, 0.108]], 'rgba(0,0,0,.4)', 2.6);
        if (lord) { line([[m * 0.1, -0.13], [m * 0.165, -0.122]], 'rgba(10,0,4,.75)', 9); }
      }
      if (!lord) poly([[-0.05, -0.18], [0, -0.165], [0.05, -0.18], [0.12, -0.31], [-0.12, -0.31]], '#222229');
      // the light on the cloth: a fold from each armpit, shade down the sides
      for (const m of [-1, 1]) { soft([[m * 0.185, 0.2], [m * 0.14, 0.08], [m * 0.125, -0.05]], 'rgba(0,0,0,.32)', 22); soft([[m * 0.165, 0.2], [m * 0.15, 0.1]], 'rgba(255,255,255,.07)', 14); }
    } else {
      line([[0, 0.3], [0, lord ? -0.3 : -0.12]], 'rgba(0,0,0,.5)', 3); line([[0.004, 0.3], [0.004, lord ? -0.3 : -0.12]], 'rgba(255,255,255,.07)', 2);
      for (const m of [-1, 1]) { line([[m * 0.17, 0.2], [m * 0.1, 0.08], [m * 0.07, -0.1], [m * 0.08, -0.3]], 'rgba(0,0,0,.4)', 3); soft([[m * 0.17, 0.22], [m * 0.11, 0.1], [m * 0.1, -0.06]], 'rgba(0,0,0,.28)', 22); if (!lord) dot(m * 0.035, -0.1, 7, '#15151a'); }
      soft([[-0.13, 0.235], [0, 0.215], [0.13, 0.235]], 'rgba(0,0,0,.2)', 12); if (!lord) line([[-0.16, -0.105], [0.16, -0.105]], 'rgba(0,0,0,.5)', 3);
    }
    if (lord) { g.save(); g.globalAlpha = 0.5; for (let i = 0; i < 60; i++) { g.filter = 'blur(7px)'; g.fillStyle = i & 1 ? 'rgba(255,120,130,.06)' : 'rgba(0,0,0,.12)'; g.beginPath(); g.ellipse(Math.random() * W, Math.random() * H, 14 + Math.random() * 40, 30 + Math.random() * 70, Math.random(), 0, TAU); g.fill(); } g.restore(); }   // the nap of the velvet
    grain(g, W, H, 0.05, 16000);
  }
  return TEX[kind] = wrapTrunk(front, back);
}
// the forearm: the coat's sleeve with its buttons and turned cuff, half an inch of white shirt below it
function sleeve(kind) {
  const key = 'sl' + kind; if (TEX[key]) return TEX[key];
  const lord = kind === 'lord', W = 256, H = 512, c = canvas(W, H), g = c.getContext('2d'), base = lord ? VELVET : COAT, V = v => H - v * H;
  g.fillStyle = css(base); g.fillRect(0, 0, W, H);
  for (let i = 0; i < 7; i++) { g.save(); g.filter = 'blur(5px)'; g.strokeStyle = i & 1 ? 'rgba(0,0,0,.3)' : 'rgba(255,255,255,.07)'; g.lineWidth = 8; g.beginPath(); const y = V(0.22 + i * 0.06); g.moveTo(0, y + 8); g.bezierCurveTo(W * 0.3, y - 16, W * 0.6, y + 18, W, y - 6); g.stroke(); g.restore(); }
  if (lord) { g.fillStyle = css(SILK); g.fillRect(0, V(0.705), W, H * 0.12); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, V(0.585) - 2, W, 4); for (let i = -1; i < 14; i++) for (const e of [-1, 1]) { g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(i * 22, V(0.585)); g.lineTo(i * 22 + e * 60, V(0.705)); g.stroke(); } }
  else for (let i = 0; i < 4; i++) { g.fillStyle = '#101014'; g.beginPath(); g.arc(W * 0.08, V(0.68 - i * 0.026), 5, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.arc(W * 0.08 - 1.5, V(0.68 - i * 0.026) - 1.5, 1.6, 0, TAU); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(0, V(0.712), W, 5); g.fillStyle = css(SHIRT); g.fillRect(0, 0, W, V(0.714)); g.fillStyle = 'rgba(70,64,50,.35)'; g.fillRect(0, V(0.724), W, 2);
  if (lord) { g.fillStyle = '#e8c050'; for (const u of [0.02, 0.98]) { g.beginPath(); g.arc(W * u, V(0.73), 6, 0, TAU); g.fill(); } }
  grain(g, W, H, 0.05, 5000); return TEX[key] = toTex(c);
}
// trousers: a crease down the front, a satin stripe down the outside (dark grey with a stripe for his lordship)
function trouser(kind) {
  const key = 'tr' + kind; if (TEX[key]) return TEX[key];
  const W = 256, H = 256, c = canvas(W, H), g = c.getContext('2d'); g.fillStyle = kind === 'lord' ? '#34343a' : '#222229'; g.fillRect(0, 0, W, H);
  if (kind === 'lord') for (let x = 0; x < W; x += 13) { g.fillStyle = 'rgba(200,200,210,.14)'; g.fillRect(x, 0, 2, H); }
  for (const u of [0.25, 0.75]) { g.fillStyle = kind === 'lord' ? 'rgba(10,10,12,.5)' : 'rgba(96,96,112,.55)'; g.fillRect(W * u - 6, 0, 12, H); }
  g.fillStyle = 'rgba(255,255,255,.13)'; g.fillRect(W * 0.5 - 1, 0, 2, H); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(W * 0.5 + 1, 0, 3, H);
  g.filter = 'blur(6px)'; for (let i = 0; i < 4; i++) { g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 9; g.beginPath(); g.moveTo(0, 60 + i * 44); g.quadraticCurveTo(W / 2, 40 + i * 50, W, 66 + i * 40); g.stroke(); } g.filter = 'none';
  grain(g, W, H, 0.05, 3500); return TEX[key] = toTex(c);
}
// a face with the years on it: lines across the brow, crow's feet, bags, the folds round the mouth, thinner lips
const FACES = new Map();
function agedFace(d, age) {
  const key = [d.skin, d.hair, d.cut, d.beard, age].join(); if (FACES.has(key)) return FACES.get(key);
  const N = faceTex(d.skin, d.hair, 'neutral', 0, d.fem, d.scalp, d.edge), n = N.image, fs = n.width / 256, c = canvas(n.width, n.height), g = c.getContext('2d'), cx = 64; g.drawImage(n, 0, 0); g.scale(fs, fs); g.lineCap = 'round';
  const dark = (d.skin >> 8 & 255) < 100, INK = dark ? '22,8,4' : '70,34,22', LIT = dark ? '196,140,100' : '255,236,220';
  const ln = (p, a, w, b = 0.4, col = INK) => { g.save(); g.filter = `blur(${b * fs}px)`; g.strokeStyle = `rgba(${col},${a * age})`; g.lineWidth = w; g.beginPath(); g.moveTo(...p[0]); p.length > 2 ? g.quadraticCurveTo(...p[1], ...p[2]) : g.lineTo(...p[1]); g.stroke(); g.restore(); };
  const lit = (p, a, w) => ln(p, a, w, 0.6, LIT);
  const shade = (x, y, rx, ry, a, r = 0, col = dark ? '20,8,4' : '60,28,20') => { g.save(); g.filter = `blur(${2.4 * fs}px)`; g.fillStyle = `rgba(${col},${a * age})`; g.beginPath(); g.ellipse(x, y, rx, ry, r, 0, TAU); g.fill(); g.restore(); };
  for (let i = 0; i < 4; i++) { const y = 41 - i * 3.6, w = 19 - i * 1.5; ln([[cx - w, y + 1.6], [cx - 3, y - 2.2 + (i & 1)], [cx + w, y + 1.4]], 0.42, 0.75); lit([[cx - w, y + 2.7], [cx - 3, y - 1.1 + (i & 1)], [cx + w, y + 2.5]], 0.16, 0.8); }
  for (const m of [-1, 1]) {
    ln([[cx + m * 2.4, 47], [cx + m * 1.7, 50], [cx + m * 2.6, 53.5]], 0.45, 0.8);
    for (let i = 0; i < 4; i++) ln([[cx + m * 23.2, 57 + i * 0.9], [cx + m * 27, 55.5 + i * 2.4], [cx + m * 30.5, 53 + i * 4.2]], 0.36, 0.55, 0.25);
    ln([[cx + m * 21.5, 64.4], [cx + m * 14.5, 67.6], [cx + m * 8.2, 64.6]], 0.5, 1.2, 0.7); ln([[cx + m * 20, 61.8], [cx + m * 15, 63.8], [cx + m * 9.4, 62]], 0.3, 0.6); lit([[cx + m * 20, 66.4], [cx + m * 14.5, 69.4], [cx + m * 9, 66.6]], 0.22, 1.2);
    ln([[cx + m * 8.6, 74], [cx + m * 14.6, 79.5], [cx + m * 14.4, 89.5]], 0.6, 1.25, 0.7); lit([[cx + m * 10.6, 73.6], [cx + m * 16.6, 79.5], [cx + m * 16.2, 89.5]], 0.2, 1.6);
    ln([[cx + m * 11.4, 88], [cx + m * 13, 92], [cx + m * 12, 97]], 0.4, 1.0, 0.6);
    ln([[cx + m * 22, 78], [cx + m * 23.5, 86], [cx + m * 21, 95]], 0.18, 1.6, 1.0); shade(cx + m * 25, 81, 4.5, 11, 0.16, m * 0.3); shade(cx + m * 15, 52.5, 9, 3, 0.2); shade(cx + m * 24, 103, 9, 5, 0.2);
    ln([[cx + m * 6, 112], [cx + m * 8, 118], [cx + m * 7, 126]], 0.28, 1.2, 0.8);
  }
  for (let i = 0; i < 9; i++) ln([[cx - 8 + i * 2, 81.2 + Math.abs(i - 4) * 0.25], [cx - 8 + i * 2.02, 83.4 + Math.abs(i - 4) * 0.2]], 0.3, 0.4, 0.15);
  if (dark) { for (const m of [-1, 1]) { shade(cx + m * 16, 51.5, 11, 3.6, 0.55); shade(cx + m * 26, 88, 4, 13, 0.4, m * 0.25); ln([[cx + m * 8.6, 74], [cx + m * 14.6, 79.5], [cx + m * 15, 90]], 0.75, 1.5, 0.8); } shade(cx, 69, 4, 2, 0.2); }   // a heavier brow, hollower cheeks
  for (let i = 0; i < 26 * age * (dark ? 0.3 : 1); i++) { const a = Math.sin(i * 91.7) * 43758.5, q = a - Math.floor(a), b = Math.sin(i * 37.3) * 9631.1, p = b - Math.floor(b); shade(cx - 34 + q * 68, 22 + p * 80, 0.5 + p * 0.8, 0.5 + q * 0.6, 0.35, 0, '120,66,40'); }   // the odd liver spot
  const t = N.clone(); t.image = c; t.source = new THREE.Source(c); t.needsUpdate = true; FACES.set(key, t); return t;
}

// ------------------------------------------------------------------ what stands proud of the cloth: lapels, collar, tie, tails
class Sew {
  constructor() { this.P = []; this.C = []; this.I = []; this.c = new THREE.Color(); }
  sheet(rows, col, k = 1) {   // rows of points, the same number in each; k: a number or (i, j) => light
    const b = this.P.length / 3, n = rows[0].length; this.c.setHex(col);
    rows.forEach((r, i) => r.forEach((p, j) => { this.P.push(...p); const q = typeof k === 'function' ? k(i, j) : k; this.C.push(this.c.r * q, this.c.g * q, this.c.b * q); }));
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < n; j++) { const a = b + i * n + j; this.I.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    return this;
  }
  blob(x, y, z, rx, ry, rz, col, n = 8, m = 5) { const R = []; for (let i = 0; i <= m; i++) { const a = i / m * PI, r = []; for (let j = 0; j <= n; j++) { const t = j / n * TAU; r.push([x + Math.sin(a) * Math.cos(t) * rx, y + Math.cos(a) * ry, z + Math.sin(a) * Math.sin(t) * rz]); } R.push(r); } return this.sheet(R, col); }
  tube(pts, r, col, n = 5) { const R = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); _b.set(0, 0, 1).cross(_a).normalize(); _c.crossVectors(_a, _b); const o = []; for (let j = 0; j <= n; j++) { const t = j / n * TAU, c = Math.cos(t) * r, s = Math.sin(t) * r; o.push([p[0] + _b.x * c + _c.x * s, p[1] + _b.y * c + _c.y * s, p[2] + _b.z * c + _c.z * s]); } return o; }); return this.sheet(R, col); }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(this.P.length / 3 * 2), 2)); g.setIndex(this.I); g.computeVertexNormals(); return g; }
}
const GEO = {};
function trimmings(kind) {
  if (GEO[kind]) return GEO[kind];
  const s = new Sew(), lord = kind === 'lord', N = 14, lerp = (T, y) => { for (let i = 0; i + 1 < T.length; i++) if (y <= T[i][0] && y >= T[i + 1][0]) { const k = (T[i][0] - y) / (T[i][0] - T[i + 1][0]); return T[i][1] + (T[i + 1][1] - T[i][1]) * k; } return T[T.length - 1][1]; };
  // the lapels: [height, inner edge], [height, outer edge]; a roll at the inner edge, a thick outer edge
  const inn = lord ? [[0.3, 0.052], [0.2, 0.062], [0.1, 0.064], [-0.04, 0.066], [-0.15, 0.072]] : [[0.3, 0.058], [0.2, 0.074], [0.1, 0.077], [0, 0.079]];
  const out = lord ? [[0.3, 0.086], [0.25, 0.112], [0.16, 0.128], [0.04, 0.122], [-0.06, 0.102], [-0.15, 0.074]] : [[0.3, 0.084], [0.235, 0.112], [0.205, 0.12], [0.172, 0.146], [0.168, 0.142], [0.1, 0.118], [0, 0.08]];
  const y0 = 0.298, y1 = lord ? -0.15 : 0;
  for (const m of [-1, 1]) {
    const ys = []; for (let i = 0; i <= N; i++) ys.push(y0 + (y1 - y0) * i / N); if (!lord) ys.push(0.172, 0.168, 0.205); ys.sort((a, b) => b - a);
    s.sheet(ys.map(y => { const a = lerp(inn, y), b = lerp(out, y), w = b - a, f = (q, o) => { const x = a + w * q; return [m * x, y, zf(x, y, o)]; }; return [f(0, 0.001), f(0.03, 0.009), f(0.2, 0.0115), f(0.6, 0.009), f(0.97, 0.0085), f(1, 0.001)]; }), lord ? SILK : SATIN, (i, j) => [0.7, 1.25, 1.1, 1, 1.15, 0.6][j]);
    if (lord) for (let i = 0; i < 9; i++) { const y = 0.24 - i * 0.042, a = lerp(inn, y), b = lerp(out, y); if (b - a < 0.02) continue; s.sheet([0, 0.5, 1].map(q => { const x = a + (b - a) * (0.12 + 0.76 * q), yy = y - q * 0.014; return [[m * x, yy + 0.0012, zf(x, yy, 0.0118)], [m * x, yy - 0.0012, zf(x, yy, 0.0118)]]; }), 0x0c0809); }   // quilted
  }
  // the coat's collar round the back of the neck, the shirt's collar inside it
  const ring = (a0, a1, n, rows, col, k) => s.sheet(rows.map(([y, rx, rz, dy = 0, cz = -0.012]) => { const r = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, f = Math.cos(a); r.push([Math.sin(a) * rx, y + dy * f, cz + Math.cos(a) * rz]); } return r; }), col, k);
  ring(0.82, TAU - 0.82, 16, [[0.262, 0.101, 0.083, 0.02], [0.3, 0.09, 0.074, 0.005], [0.322, 0.079, 0.07, 0], [0.324, 0.074, 0.065, 0], [0.295, 0.072, 0.062, 0]], lord ? SILK : SATIN, i => [0.75, 1.05, 1.25, 0.9, 0.6][i]);
  ring(0.12, TAU - 0.12, 20, [[0.275, 0.069, 0.066, 0, 0.002], [0.315, 0.064, 0.062, -0.004, 0.002], [0.338, 0.062, 0.06, -0.006, 0.002], [0.338, 0.059, 0.057, -0.006, 0.002], [0.31, 0.058, 0.056, 0, 0.002]], SHIRT, i => [0.85, 1, 1.05, 0.9, 0.7][i]);
  for (const m of [-1, 1]) s.sheet([[[m * 0.008, 0.334, 0.061], [m * 0.036, 0.336, 0.054]], [[m * 0.012, 0.318, 0.07], [m * 0.04, 0.322, 0.058]], [[m * 0.027, 0.306, 0.071], [m * 0.029, 0.305, 0.07]]], SHIRT, i => [0.95, 1.08, 1][i]);   // its wings
  if (lord) {   // a cravat, tied loosely and tucked in, a pin in it; the watch chain across the waistcoat; a silk square
    const W = [[0.318, 0.018, 0.07, 0.006], [0.3, 0.03, 0.074, 0.016], [0.276, 0.038, 0.072, 0.024], [0.24, 0.044, 0.086, 0.02], [0.2, 0.04, 0.1, 0.013], [0.165, 0.03, 0.104, 0.007], [0.13, 0.012, 0.104, 0.003]];
    s.sheet(W.map(([y, w, z, b]) => { const r = []; for (let i = 0; i <= 10; i++) { const t = i / 10 * 2 - 1; r.push([t * w, y + 0.004 * Math.abs(t), z + b * Math.sqrt(Math.max(0, 1 - t * t)) + 0.0022 * Math.sin(t * 9 + y * 40)]); } return r; }), 0x2e4a5c, (i, j) => 0.75 + 0.45 * ((i + j) % 2) + (j === 5 ? 0.2 : 0));
    s.blob(0, 0.286, 0.093, 0.017, 0.012, 0.011, 0x37586c); s.blob(0, 0.232, 0.109, 0.0052, 0.0052, 0.004, 0xfff0e0, 6, 4); s.blob(0, 0.232, 0.107, 0.008, 0.008, 0.003, GOLD, 8, 4);
    for (const m of [-1, 1]) { const p = []; for (let i = 0; i <= 12; i++) { const t = i / 12, x = m * 0.066 * t, y = 0.012 - 0.052 * t - 0.036 * Math.sin(t * PI); p.push([x, y, zf(x, y, 0.006)]); } s.tube(p, 0.0026, GOLD, 4); }
    s.blob(0, 0.008, zf(0, 0.008, 0.007), 0.005, 0.009, 0.004, GOLD, 6, 4);
    s.sheet([[[0.094, 0.1, zf(0.094, 0.1, 0.007)], [0.146, 0.107, zf(0.146, 0.107, 0.007)]], [[0.1, 0.124, zf(0.1, 0.124, 0.013)], [0.142, 0.128, zf(0.142, 0.128, 0.012)]], [[0.112, 0.146, zf(0.112, 0.146, 0.011)], [0.128, 0.14, zf(0.128, 0.14, 0.012)]]], 0x86a4b4, (i, j) => 0.85 + 0.2 * ((i + j) & 1));
    // the skirts of the jacket, over the hips, open at the front
    const R = []; for (const [y, o] of [[-0.2, 0.004], [-0.25, 0.009], [-0.3, 0.016], [-0.35, 0.024], [-0.39, 0.03], [-0.391, 0.026]]) { const r = []; for (let i = 0; i <= 30; i++) { const a = 0.44 + (TAU - 0.88) * i / 30, c = Math.cos(a), q = Math.sin(a), yy = Math.max(y, -0.3), e = 0.625; r.push([Math.sign(q) * Math.abs(q) ** e * (hw(yy) + o), y, Math.sign(c) * Math.abs(c) ** e * (hd(yy) + o)]); } R.push(r); } s.sheet(R, VELVET, (i, j) => (i > 3 ? 0.7 : 0.95) + 0.12 * Math.sin(j * 1.9));
  } else {   // a bow tie: two wings with a pinch to them, and the knot
    for (const m of [-1, 1]) s.sheet([0, 0.3, 0.65, 1].map((t, i) => { const x = m * (0.006 + t * 0.048), h = [0.0065, 0.012, 0.0165, 0.018][i], z = 0.079 - t * t * 0.014; return [[x, 0.302 + h, z - 0.002], [x, 0.302 + h * 0.5, z + 0.006], [x, 0.302, z + 0.002], [x, 0.302 - h * 0.5, z + 0.006], [x, 0.302 - h, z - 0.002]]; }), 0x23232a, (i, j) => [1.5, 1.1, 0.7, 1.1, 0.9][j]);
    s.blob(0, 0.302, 0.081, 0.0085, 0.0095, 0.007, 0x2c2c34);
    s.sheet([[[0.096, 0.104, zf(0.096, 0.104, 0.005)], [0.142, 0.11, zf(0.142, 0.11, 0.005)]], [[0.1, 0.121, zf(0.1, 0.121, 0.007)], [0.14, 0.126, zf(0.14, 0.126, 0.007)]]], 0xf0eee6);   // a folded handkerchief
    for (const m of [-1, 1]) s.sheet([[0.079, 0], [0.083, -0.04], [0.1, -0.09], [0.116, -0.126]].map(([x, y]) => [[m * x, y, zf(x, y, 0.001)], [m * x, y, zf(x, y, 0.0075)], [m * (x + 0.02), y, zf(x + 0.02, y, 0.005)], [m * (x + 0.035), y, zf(x + 0.035, y, 0.0005)]]), COAT, (i, j) => [0.6, 1.3, 1, 1][j]);   // the front edge of the coat, cut away
  }
  return GEO[kind] = s.done();
}
// the tails: hung from the waist at the back, two long panels with a slit between (local: y down from the hinge)
function tails() {
  if (GEO.tails) return GEO.tails;
  const s = new Sew();
  for (const m of [-1, 1]) { const R = []; for (let i = 0; i <= 8; i++) { const t = i / 8, y = 0.02 - t * 0.6, w = 0.135 - 0.062 * t ** 0.8, o = m > 0 ? 0.003 : 0, r = []; for (let j = 0; j <= 5; j++) { const q = j / 5, x = m * (-0.006 + (w + 0.006) * q); r.push([x, y, -0.004 - o - 0.012 * Math.sin(t * PI) * (1 - q) + 0.05 * (q ** 2.4) * (1 - t * 0.55) - 0.03 * t]); } R.push(r); } s.sheet(R, COAT, (i, j) => (j === 0 ? 0.7 : 1) * (0.95 + 0.12 * Math.sin(j * 2 + i * 0.4))); }
  return GEO.tails = s.done();
}
// ------------------------------------------------------------------ things they hold (opaque: the prop pictures; glass: one clear material)
const MAT = {}, P3 = {};
const pmat = () => MAT.p ??= new THREE.MeshLambertMaterial({ map: propAtlas().map, vertexColors: true });
const glassM = () => MAT.g ??= new THREE.MeshPhongMaterial({ color: 0xdfe8ee, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, shininess: 90, specular: 0xffffff });
const wineM = c => MAT[c] ??= new THREE.MeshLambertMaterial({ color: c, transparent: true, opacity: 0.88, emissive: c, emissiveIntensity: 0.12 });
const lathe = (pts, n) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
const merge = (gs) => { const P = [], N = [], I = []; for (const [g, x = 0, y = 0, z = 0] of gs) { const b = P.length / 3, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z); N.push(n.getX(i), n.getY(i), n.getZ(i)); } for (let i = 0; i < g.index.count; i++) I.push(b + g.index.getX(i)); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setIndex(I); return o; };
const FLUTES = [[0, 0.085], [0.09, 0.02], [-0.09, 0.025], [0.052, -0.08], [-0.055, -0.08], [0.002, -0.005]];
function makeProp(kind) {
  const G = new THREE.Group(); G.name = 'prop:' + kind;
  if (kind === 'tray') {
    P3.tray ??= (() => { const b = new PB(); b.lathe('chrome', 0xe4e6ea, [[0, 0], [0.165, 0], [0.19, 0.012], [0.196, 0.02], [0.192, 0.0225], [0.186, 0.016], [0.163, 0.006], [0, 0.006]], { seg: 28 }); b.torus('chrome', 0xb8bac0, 0.13, 0.0015, { y: 0.0065, rx: HP, rs: 4, ts: 28 }); return b.done(); })();
    const fl = lathe([[0.001, 0], [0.027, 0.001], [0.004, 0.006], [0.0032, 0.07], [0.012, 0.085], [0.021, 0.12], [0.0225, 0.16], [0.02, 0.19]], 10), wi = lathe([[0.001, 0.078], [0.0105, 0.087], [0.0195, 0.12], [0.0212, 0.158], [0.001, 0.158]], 8);
    P3.fl ??= merge(FLUTES.map(([x, z]) => [fl, x, 0.0065, z])); P3.wi ??= merge(FLUTES.map(([x, z]) => [wi, x, 0.0065, z]));
    G.add(new THREE.Mesh(P3.tray, pmat()), new THREE.Mesh(P3.wi, wineM(0xe8c468)), new THREE.Mesh(P3.fl, glassM()));
  } else if (kind === 'brandy') {
    P3.sn ??= lathe([[0.001, 0], [0.032, 0.001], [0.005, 0.006], [0.0045, 0.028], [0.02, 0.036], [0.038, 0.058], [0.0395, 0.076], [0.03, 0.106], [0.0275, 0.112]], 16); P3.br ??= lathe([[0.001, 0.034], [0.018, 0.0365], [0.0355, 0.057], [0.036, 0.064], [0.001, 0.064]], 14);
    G.add(new THREE.Mesh(P3.br, wineM(0xa8540c)), new THREE.Mesh(P3.sn, glassM()));
  } else if (kind === 'watch') {
    P3.watch ??= (() => { const b = new PB(); b.cyl('chrome', GOLD, 0.023, 0.008, { c: true, rx: HP, seg: 20 }); b.cyl('plain', 0xf4f0e4, 0.02, 0.002, { z: 0.0045, c: true, rx: HP, seg: 18 }); b.box('plain', 0x101010, 0.0016, 0.012, 0.001, { y: 0.005, z: 0.006, b: 0 }); b.box('plain', 0x101010, 0.009, 0.0016, 0.001, { x: 0.004, z: 0.006, b: 0 }); b.torus('chrome', GOLD, 0.006, 0.0015, { y: 0.029, rs: 4, ts: 10 }); return b.done(); })();
    G.add(new THREE.Mesh(P3.watch, pmat()));
  } else if (kind === 'cloth') {
    P3.cloth ??= (() => { const s = new Sew(), R = []; for (let i = 0; i <= 10; i++) { const t = i / 10, r = []; for (let j = 0; j <= 4; j++) { const q = j / 4 - 0.5, a = (t - 0.5) * 2; r.push([q * 0.15 + 0.006 * Math.sin(t * 9), Math.abs(a) < 0.24 ? 0.046 - a * a * 0.2 : 0.036 - (Math.abs(a) - 0.24) * 0.24, Math.sign(a) * Math.min(0.05, Math.abs(a) * 0.2) + 0.006 * Math.sin(q * 12 + t * 5)]); } R.push(r); } return s.sheet(R, 0xece9e0, (i, j) => 0.9 + 0.12 * Math.sin(j * 2.2)).done(); })();
    G.add(new THREE.Mesh(P3.cloth, MAT.cloth ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  } else if (kind === 'poker') {
    P3.poker ??= (() => { const b = new PB(); b.rod('iron', 0x3a3a3e, 0.006, 0.62, { z: 0.26, ry: HP, seg: 6 }); b.box('iron', 0x3a3a3e, 0.03, 0.008, 0.012, { x: 0.012, z: 0.53, b: 0 }); b.cyl('chrome', GOLD, 0.011, 0.11, { z: -0.02, rx: HP, c: true, seg: 8 }); return b.done(); })();
    G.add(new THREE.Mesh(P3.poker, pmat()));
  }
  return G;
}
// a hand closed round something r thick: the open hand's fingers rolled up
const FIST = {};
function fist(side, geo, r0 = 0.03) {
  const key = side + r0; if (FIST[key]) return FIST[key];
  const g = geo.clone(), P = g.attributes.position, m = side === 'l' ? 1 : -1, xc = r0, y0 = 0.07;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i) * m, y = P.getY(i), z = P.getZ(i); if (z < -0.034 && y < 0.082) { const t = clamp((-z - 0.03) / 0.032, 0, 1); P.setXYZ(i, m * (x + 0.026 * t), y + 0.008 * t, z + 0.012 * t * t); continue; } if (y < y0) continue; const bow = y < 0.09 ? 0 : y < 0.135 ? (y - 0.09) / 0.045 * 0.0185 : 0.0185 + (y - 0.135) * 0.2, r = xc - (x - bow), a = (y - y0) / r0; P.setXYZ(i, m * (xc - r * Math.cos(a)), y0 + r * Math.sin(a), z); }
  g.computeVertexNormals(); return FIST[key] = g;
}

// ------------------------------------------------------------------ how they hold themselves (body space: x their right, y up, z ahead)
const POSE = {
  stand: { lHand: [-0.225, 0.9, 0.04], rHand: [0.225, 0.9, 0.04], head: [0, 1.685, -0.005], lFoot: [-0.085, 0.07, 0.01], rFoot: [0.085, 0.07, 0.01] },
  behind: { lHand: [-0.055, 1.02, -0.175], rHand: [0.055, 1.0, -0.185], lElbow: [-0.27, 1.19, -0.08], rElbow: [0.27, 1.19, -0.08], chest: [0, 1.31, 0.105], head: [0, 1.688, -0.01] },
  cloth: { lHand: [-0.01, 1.17, 0.205], lElbow: [-0.25, 1.19, 0.06], rHand: [0.08, 1.0, -0.175], rElbow: [0.27, 1.19, -0.08], head: [0, 1.685, 0] },
  tray: { lHand: [-0.23, 1.21, 0.27], lElbow: [-0.255, 1.175, 0.0], rHand: [0.07, 1.02, -0.175], rElbow: [0.27, 1.19, -0.08], head: [0, 1.685, 0] },
  offer: { lHand: [-0.12, 1.13, 0.39], lElbow: [-0.235, 1.185, 0.13], rHand: [0.07, 1.03, -0.175], rElbow: [0.27, 1.19, -0.07], chest: [0, 1.285, 0.135], neck: [0, 1.48, 0.06], head: [0, 1.65, 0.1] },
  bow: { lHand: [-0.2, 0.93, 0.15], rHand: [0.02, 1.1, 0.29], rElbow: [0.25, 1.14, 0.13], chest: [0, 1.25, 0.2], neck: [0, 1.4, 0.2], lSh: [-0.19, 1.36, 0.17], rSh: [0.19, 1.36, 0.17], lElbow: [-0.24, 1.1, 0.12], head: [0, 1.545, 0.29], pelvis: [0, 0.97, -0.05] },
  usher: { rHand: [0.5, 1.16, 0.24], rElbow: [0.36, 1.22, 0.1], lHand: [-0.02, 1.17, 0.205], lElbow: [-0.25, 1.19, 0.06], chest: [0.015, 1.295, 0.11], head: [0.02, 1.675, 0.03] },
  lean: { lHand: [-0.2, 0.98, 0.42], rHand: [0.12, 0.99, 0.46], lElbow: [-0.27, 1.12, 0.22], rElbow: [0.25, 1.12, 0.24], chest: [0, 1.24, 0.21], neck: [0, 1.41, 0.2], lSh: [-0.19, 1.36, 0.16], rSh: [0.19, 1.36, 0.16], head: [0, 1.56, 0.3], pelvis: [0, 0.97, -0.04] },
  kneel: { pelvis: [0, 0.6, -0.08], lHip: [-0.1, 0.58, -0.07], rHip: [0.1, 0.58, -0.07], lKnee: [-0.15, 0.48, 0.3], rKnee: [0.15, 0.2, 0.1], lFoot: [-0.15, 0.07, 0.22], rFoot: [0.14, 0.09, -0.32], chest: [0, 0.93, 0.07], neck: [0, 1.12, 0.07], head: [0, 1.29, 0.12], lSh: [-0.19, 1.07, 0.05], rSh: [0.19, 1.07, 0.05], lElbow: [-0.25, 0.8, 0.14], lHand: [-0.15, 0.62, 0.34], rElbow: [0.27, 0.83, 0.2], rHand: [0.18, 0.72, 0.44] },
  watch: { rHand: [0.06, 1.2, 0.27], rElbow: [0.245, 1.185, 0.06], lHand: [-0.06, 1.02, -0.175], lElbow: [-0.27, 1.19, -0.08], head: [0.01, 1.655, 0.07] },
  // his lordship: a glass in his right hand, always
  glass: { rHand: [0.135, 1.185, 0.25], rElbow: [0.255, 1.185, 0.02], lHand: [-0.055, 1.03, -0.175], lElbow: [-0.27, 1.19, -0.08], chest: [0, 1.315, 0.1], head: [0, 1.69, -0.015], lFoot: [-0.1, 0.07, 0.05], rFoot: [0.12, 0.07, -0.02] },
  sip: { rHand: [0.055, 1.475, 0.215], rElbow: [0.27, 1.3, 0.1], lHand: [-0.055, 1.03, -0.175], lElbow: [-0.27, 1.19, -0.08], head: [0, 1.69, -0.035], chest: [0, 1.315, 0.095] },
  lordwatch: { rHand: [0.17, 1.15, 0.22], rElbow: [0.26, 1.175, 0.0], lHand: [-0.06, 1.2, 0.27], lElbow: [-0.245, 1.185, 0.06], head: [-0.01, 1.665, 0.05], chest: [0, 1.31, 0.1] },
  dismiss: { rHand: [0.16, 1.17, 0.22], rElbow: [0.26, 1.18, 0.0], lHand: [-0.2, 1.32, 0.3], lElbow: [-0.28, 1.2, 0.08], head: [0.015, 1.69, -0.03], chest: [0, 1.315, 0.095] },
  crossed: { rHand: [0.16, 1.2, 0.235], rElbow: [0.255, 1.18, 0.01], lHand: [0.1, 1.16, 0.2], lElbow: [-0.235, 1.19, 0.09], chest: [0, 1.315, 0.095], head: [0, 1.692, -0.03] },
};
{ const S = { pelvis: [0, 0.6, -0.05], lHip: [-0.1, 0.57, 0], rHip: [0.1, 0.57, 0], lKnee: [-0.12, 0.54, 0.42], lFoot: [-0.11, 0.07, 0.47], rKnee: [0.02, 0.66, 0.4], rFoot: [-0.17, 0.33, 0.6], chest: [0, 0.93, -0.06], neck: [0, 1.12, -0.15], lSh: [-0.19, 1.07, -0.14], rSh: [0.19, 1.07, -0.14], head: [0, 1.305, -0.12] };   // sat back, one leg over the other
  POSE.sit = { ...S, lHand: [-0.3, 0.8, 0.2], lElbow: [-0.3, 0.83, -0.06], rHand: [0.3, 0.86, 0.16], rElbow: [0.33, 0.83, -0.08] };
  POSE.sitsip = { ...S, lHand: [-0.3, 0.8, 0.2], lElbow: [-0.3, 0.83, -0.06], rHand: [0.06, 1.1, 0.06], rElbow: [0.29, 0.92, 0.02], head: [0, 1.305, -0.14] };
  POSE.sitwatch = { ...S, lHand: [-0.07, 0.86, 0.17], lElbow: [-0.27, 0.83, -0.02], rHand: [0.3, 0.86, 0.16], rElbow: [0.33, 0.83, -0.08], head: [-0.01, 1.28, -0.07] };
  POSE.sitdismiss = { ...S, lHand: [-0.24, 1.0, 0.24], lElbow: [-0.31, 0.85, 0.02], rHand: [0.3, 0.86, 0.16], rElbow: [0.33, 0.83, -0.08] }; }
// which way a hand lies (fingers, then the edge away from the thumb), for the ones that show
const LIE = { tray: { l: [[0.15, 0.04, 1], [1, 0, -0.1]] }, offer: { l: [[0.15, 0.04, 1], [1, 0, -0.1]] }, usher: { r: [[0.75, 0.1, 0.6], [-0.2, -0.75, 0.3]] }, dismiss: { l: [[-0.35, 0.3, 0.9], [-0.9, -0.2, -0.3]] }, sitdismiss: { l: [[-0.35, 0.3, 0.9], [-0.9, -0.2, -0.3]] } };
const HOLD = { glass: 'r', sip: 'r', lordwatch: 'r', dismiss: 'r', crossed: 'r', sit: 'r', sitsip: 'r', sitwatch: 'r', sitdismiss: 'r' };

// ------------------------------------------------------------------ the way about the house: places, and which lead to which
const N = {
  door: [0, -9.6, 0], hall: [0, -13, 0], hall2: [0, -17.2, 0], back: [0, -19, 0], hw: [-4.9, -17.2, 0], hw1: [-4.9, -12.6, 0], lib0: [-7.5, -12.6, 0], din0: [-7.5, -18.5, 0], hwd: [-4.9, -18.5, 0], he: [4.9, -17.2, 0], he1: [4.9, -14, 0], bal0: [7.5, -14, 0],
  gar: [0, -21.0, 0], gar1: [4.5, -21.2, 0], gar2: [4.6, -23, 0], bal1: [7.5, -23, 0],
  b1: [12, -15.5, 0], b2: [12, -20, 0], b3: [15.2, -14, 0], b4: [15.2, -19.5, 0], b5: [8.8, -18.8, 0], b6: [12, -23.4, 0], b7: [14.6, -22.4, 0], b8: [11.2, -14.2, 0],
  l1: [-9.6, -13.6, 0], l2: [-11.4, -15.0, 0], l3: [-10.6, -9.8, 0], d1: [-12, -18.7, 0], d2: [-7.4, -20.6, 0], d3: [-7.4, -22.9, 0], d4: [-12, -24.5, 0], d5: [-17, -21.5, 0], d6: [-16.8, -18.7, 0], d7: [-16.8, -24.5, 0],
  sw0: [-3.15, -8.85, 0], sw1: [-3.15, -16.8, 1], se0: [3.15, -8.85, 0], se1: [3.15, -16.8, 1], gal: [0, -17.6, 1], cw: [-7.4, -17.2, 1], cw1: [-12, -17.2, 1], cw2: [-16.4, -17.2, 1], ce: [7.4, -17.2, 1], ce1: [12, -17.2, 1], ce2: [16.4, -17.2, 1],
};
const E = 'door-hall hall-hall2 hall2-back hall2-hw hw-hw1 hw1-lib0 hw-hwd hwd-din0 hall2-he he-he1 he1-bal0 back-gar gar-gar1 gar1-gar2 gar2-bal1 bal0-b8 b8-b1 bal0-b5 b1-b2 b1-b3 b3-b4 b2-b4 b2-b5 b5-bal1 b2-b6 b2-b7 b4-b7 b6-b7 b6-bal1 bal1-b2 lib0-l1 l1-l2 lib0-l3 din0-d1 din0-d2 d2-d3 d3-d4 d4-d7 d7-d5 d5-d6 d6-d1 sw0-door se0-door sw0-sw1 se0-se1 sw1-gal se1-gal sw1-cw cw-cw1 cw1-cw2 se1-ce ce-ce1 ce1-ce2'.split(' ').map(e => e.split('-'));
for (const k in N) { const [x, z, f] = N[k]; N[k] = { k, x, z, f, y: F[f], to: [] }; }
for (const [a, b] of E) { const A = N[a], B = N[b], L = Math.hypot(A.x - B.x, A.z - B.z, A.y - B.y); A.to.push([B, L]); B.to.push([A, L]); }
const NODES = Object.values(N);
function route(from, to, shy = null) {   // Dijkstra; shy: somewhere to keep well clear of
  const D = new Map([[from, 0]]), prev = new Map(), open = new Set([from]);
  while (open.size) { let n = null; for (const q of open) if (!n || D.get(q) < D.get(n)) n = q; open.delete(n); if (n === to) break; for (const [q, L] of n.to) { const near = shy && Math.abs(q.y - shy.y) < 2.5 ? Math.max(0, 4 - Math.hypot(q.x - shy.x, q.z - shy.z)) * 8 : 0, c = D.get(n) + L + near; if (c < (D.get(q) ?? 1e9)) { D.set(q, c); prev.set(q, n); open.add(q); } } }
  if (from !== to && !prev.has(to)) return null; const out = [to]; while (out[0] !== from) out.unshift(prev.get(out[0])); out.cost = D.get(to); return out;
}

// ------------------------------------------------------------------ who they are, and what they do of an evening
// Each thing they do: { at: [x, z, floor], yaw, pose, t: [least, most], and maybe say, sit, prop, look }
const CHAIR = { x: 14.25, z: -24.0, yaw: -0.93 };
export const LORD_CHAIR = CHAIR;
const STAFF = [
  { id: 'doorman', kind: 'butler', age: 1, opts: { skin: 0xe2c3ad, hair: 0x9a968e, hairStyle: 0, beard: 0, scale: 1.03, muscle: 1 }, pace: 0.62, rest: 'behind', head: [0.96, 1.03],
    day: [{ at: [-1.75, -9.4, 0], yaw: 0.9, pose: 'behind', t: [40, 90] }, { at: [-1.75, -9.4, 0], yaw: 0.9, pose: 'watch', prop: 'watch', t: [3, 4] }, { at: [-1.75, -9.4, 0], yaw: 0.9, pose: 'stand', t: [12, 25] }], greet: 'door', range: 6.5 },
  { id: 'footman', kind: 'butler', age: 0.62, opts: { skin: 0x6e4932, hair: 0x15110f, hairStyle: 4, beard: 3, scale: 1.02, muscle: 1.12 }, pace: 0.58, rest: 'tray', carry: 'tray', head: [0.97, 1.05],
    day: [{ at: [12, -15.8, 0], yaw: PI * 0.9, t: [5, 9] }, { at: [15.2, -19, 0], yaw: -HP, t: [4, 8] }, { at: [12.6, -22.2, 0], yaw: 0.4, t: [5, 9] }, { at: [9.2, -19.2, 0], yaw: HP, t: [5, 9] }, { at: [11.4, -14.2, 0], yaw: PI, t: [4, 8] }, { at: [15.2, -14.4, 0], yaw: -2.2, t: [4, 8] }], greet: 'tray', range: 3.2 },
  { id: 'waiter', kind: 'butler', age: 0.45, opts: { skin: 0xc9a07c, hair: 0x221b18, hairStyle: 5, beard: 4, scale: 0.97, muscle: 1.06 }, pace: 0.6, rest: 'cloth', carry: 'cloth', head: [1.04, 0.98],
    day: [{ at: [-12, -18.05, 0], yaw: -0.001, pose: 'lean', t: [7, 12], fidget: 1 }, { at: [-12.6, -18.7, 0], yaw: PI, t: [6, 12] }, { at: [-7.5, -23.0, 0], yaw: HP, pose: 'kneel', prop: 'poker', t: [10, 16], fidget: 2 }, { at: [-7.7, -22.4, 0], yaw: -1.9, t: [8, 14] }, { at: [-14.2, -24.4, 0], yaw: 0, t: [8, 14] }, { at: [-17, -21.5, 0], yaw: HP, pose: 'cloth', t: [10, 18] }], greet: 'nod', range: 4 },
  { id: 'steward', kind: 'butler', age: 0.75, opts: { skin: 0xdaa88c, hair: 0x5c4e42, hairStyle: 12, beard: 0, scale: 1.01, muscle: 1.12 }, pace: 0.66, rest: 'behind', head: [1.05, 1.02],
    day: [{ at: [-4.4, -18.6, 0], yaw: 2.4, pose: 'watch', prop: 'watch', t: [4, 6] }, { at: [0, -17.9, 1], yaw: 0, t: [8, 14] }, { at: [-16.4, -17.2, 1], yaw: -HP, t: [5, 9] }, { at: [-12, -17.2, 1], yaw: PI, t: [3, 5] }, { at: [0, -17.9, 1], yaw: 0, t: [4, 8] }, { at: [16.4, -17.2, 1], yaw: HP, t: [5, 9] }, { at: [7.6, -17.2, 1], yaw: 0, t: [3, 5] }, { at: [4.4, -12, 0], yaw: -HP, t: [4, 8] }, { at: [0, -21.1, 0], yaw: PI, t: [6, 10] }], greet: 'aside', range: 2.6 },
  { id: 'lord', kind: 'lord', age: 1, opts: { skin: 0xe9cab8, hair: 0xc9cbcc, hairStyle: 5, beard: 4, scale: 1.0, muscle: 1.08 }, pace: 0.5, rest: 'glass', carry: 'brandy', head: [1.02, 1.04],
    day: [{ at: [CHAIR.x, CHAIR.z, 0], yaw: CHAIR.yaw, sit: true, t: [45, 80] }, { at: [11.2, -24.5, 0], yaw: PI, t: [14, 26] }, { at: [15.5, -23.7, 0], yaw: 2.3, t: [12, 22] }, { at: [15.4, -17, 0], yaw: HP, t: [10, 18] }, { at: [4.4, -15.2, 0], yaw: -HP, t: [8, 14] }, { at: [-10.4, -14.6, 0], yaw: 0.6, t: [14, 24] }, { at: [0, -14.5, 0], yaw: 0, t: [6, 10] }], greet: 'lord', range: 5.5 },
];

// ------------------------------------------------------------------ the household
export class Household {
  constructor(o = {}) { this.walls = o.walls; this.insideOf = o.inside; this.all = []; this.o = 0; }
  attach(io) { this.io = io; }
  list() {
    this.all = [];
    return STAFF.map(w => { const s = w.day[0], lord = w.kind === 'lord'; return { role: 'staff', at: [s.at[0], s.at[1], s.yaw], base: F[s.at[2]], female: false,
      opts: { shoe: 4, speed: 1, female: false, ...w.opts, shirt: lord ? VELVET : COAT, pants: 0xffffff }, dress: (d, f) => this.dress(d, f, w) }; });
  }
  dress(d, f, w) {
    const r = d.mf = { w, kind: w.kind, R0: d.R, T: {}, pose: w.rest, gz: 0, gp: 0, look: 0, lookT: 0, tail: 0, hold: {}, hk: { l: 0, r: 0 }, hg: {}, i: w.id === 'lord' ? 0 : Math.floor(Math.random() * w.day.length), t: 0, path: null, met: -99, act: null, near: 0, met0: 0 };
    d.R = Object.fromEntries(Object.entries(d.R).map(([k, v]) => [k, [...v]]));
    clothe(d, w.kind, r); r.face = w.age ? agedFace(d, w.age) : null; if (r.face) d.headMesh.material.map = r.face;
    d.headMesh.scale.x *= w.head[0]; d.headMesh.scale.y *= w.head[1];
    if (w.carry) this.give(d, r, w.carry);
    f.home.yaw = w.day[r.i].yaw;
    f.calm = (d2, f2, me, dist, toYou, dt) => this.calm(d2, f2, r, me, dist, toYou, dt);
    if (w.day[r.i].sit) { r.sitting = 1; d.seated = true; }
    else if (r.i) { const s = w.day[r.i]; this.put(d, s.at[0], s.at[1], s.at[2], s.yaw); }
    this.all.push(d);
  }
  put(d, x, z, fl, yaw) { const dx = x - d.root.x, dz = z - d.root.z, dy = F[fl] - (d.base ?? 0); for (const p of d.all) { p.pos.x += dx; p.pos.z += dz; p.pos.y += dy; p.prev.copy(p.pos); } d.root.x = x; d.root.z = z; d.base = F[fl]; if (d.folk) { d.folk.baseY = d.base; d.folk.home.x = x; d.folk.home.z = z; } if (yaw != null) d.yaw = d.faceYaw = yaw; }
  give(d, r, kind) { const hand = kind === 'tray' || kind === 'cloth' ? 'l' : kind === 'watch' && r.kind === 'lord' ? 'l' : 'r'; if (r.hold[hand]) return; const m = makeProp(kind); d.group.add(m); r.hold[hand] = { kind, m }; }
  take(r, kind) { for (const h in r.hold) if (r.hold[h]?.kind === kind) { r.hold[h].m.removeFromParent(); r.hold[h] = null; } }
  // everything in their hands goes on the floor
  spill(d, r) { for (const h of ['l', 'r']) { const q = r.hold[h]; if (!q) continue; r.hold[h] = null; q.v = new V3(rnd(-0.6, 0.6) + Math.sin(d.yaw) * 0.6, rnd(0.3, 1), rnd(-0.6, 0.6) + Math.cos(d.yaw) * 0.6); q.w = new V3(rnd(-7, 7), rnd(-2, 2), rnd(-7, 7)); q.y = (d.base ?? 0) + 0.006; (r.fall ??= []).push(q); } }
  // ---------------------------------------------------------------- getting about
  nearest(me, y, sure = true) { let b = null, bs = 1e9; const flat = F.some(v => Math.abs(v - y) < 0.12); for (const n of NODES) { const dy = Math.abs(n.y - y); if (dy > 4.5 || flat && dy > 1) continue;   // (stood on a floor: start from that floor, not from the landing over your head)
   const L = Math.hypot(n.x - me.x, n.z - me.z) + dy * 3 + (sure && dy < 1 && !this.clear(me.x, me.z, n.x, n.z, n.y) ? 25 : 0); if (L < bs) { bs = L; b = n; } } return b; }
  clear(ax, az, bx, bz, y, r = 0.2) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1e-6, ux = dx / len, uz = dz / len;
    for (const b of this.io.world.boxes) { if (b.max.y < y + 0.45 || b.min.y > y + 1.6) continue; let t0 = 0, t1 = len; for (const [o, u, lo, hi] of [[ax, ux, b.min.x - r, b.max.x + r], [az, uz, b.min.z - r, b.max.z + r]]) { if (Math.abs(u) < 1e-6) { if (o < lo || o > hi) { t0 = 1; t1 = 0; } continue; } let ta = (lo - o) / u, tb = (hi - o) / u; if (ta > tb) [ta, tb] = [tb, ta]; t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); } if (t0 < t1) return false; }
    return true;
  }
  way(d, x, z, fl, shy = null) {
    const me = d.p.pelvis.pos, y = d.base ?? 0; if (!shy && Math.abs(F[fl] - y) < 0.5 && this.clear(me.x, me.z, x, z, F[fl])) return [{ x, z }];
    const a = this.nearest(me, y), b = this.nearest({ x, z }, F[fl]), p = a && b && route(a, b, shy); if (!p) return null;
    while (p.length > 1 && Math.abs(p[1].y - y) < 0.5 && p[0].y === p[1].y && this.clear(me.x, me.z, p[1].x, p[1].z, p[1].y)) p.shift();
    while (p.length > 1 && p[p.length - 2].y === F[fl] && this.clear(p[p.length - 2].x, p[p.length - 2].z, x, z, F[fl])) p.pop();
    return [...p, { x, z }];
  }
  // walk there; true once they're standing on the spot
  go(d, r, x, z, fl, speed, dt) {
    const me = d.p.pelvis.pos, L = Math.hypot(x - me.x, z - me.z);
    if (L < 0.42 && Math.abs(F[fl] - (d.base ?? 0)) < 0.5) { r.path = null; const q = d.root, dx = x - q.x, dz = z - q.z, l = Math.hypot(dx, dz); if (l > 0.004) { const s = Math.min(l, dt * 0.4); d.goal = null; q.x += dx / l * s; q.z += dz / l * s; } return l < 0.08; }
    const key = x + ',' + z + ',' + fl; if (!r.path || r.pk !== key) { r.path = this.way(d, x, z, fl) ?? [{ x, z }]; r.pk = key; r.pi = 0; r.best = 1e9; r.stuck = 0; r.tries ??= 0; }
    const wp = r.path[r.pi], dd = Math.hypot(wp.x - me.x, wp.z - me.z);
    if (dd < 0.48 && r.pi < r.path.length - 1) { r.pi++; r.best = 1e9; r.stuck = 0; return false; }
    if (dd < r.best - 0.15) { r.best = dd; r.stuck = 0; r.tries = 0; } else if ((r.stuck += dt) > 3) { r.stuck = 0; r.best = 1e9; r.tries++; if (r.tries > 3) { r.tries = 0; r.path = null; return 'lost'; } r.side = (r.side ?? 1) * -1; r.sideT = 0.8; }
    if ((r.sideT = (r.sideT ?? 0) - dt) > 0) { const a = Math.atan2(wp.x - me.x, wp.z - me.z) + r.side * 1.2; d.goal = { x: me.x + Math.sin(a), z: me.z + Math.cos(a) }; } else d.goal = wp;
    d.goalSpeed = speed; return false;
  }
  // ---------------------------------------------------------------- an ordinary evening
  sees(d, H) { return Math.abs(H.y - 1.6 - (d.base ?? 0)) < 1.9 && this.walls(d.p.head.pos, H) < 0.5; }
  calm(d, f, r, me, dist, toYou, dt) {
    const w = r.w, s = w.day[r.i], H = this.io.headPos(), now = this.io.now(); d.pose = null; r.walk = false;
    const sees = dist < w.range + 2 && this.sees(d, H); r.eye = sees && dist < w.range + 1.5 ? 'you' : null;
    if (w.carry && !Object.values(r.hold).some(q => q?.kind === w.carry) && !r.lost) r.lost = true;
    // you're here: what each of them does about it
    if (!r.act && sees && dist < w.range && now - r.met > (w.greet === 'lord' ? 34 : w.greet === 'tray' ? 11 : w.greet === 'aside' ? 14 : 45) && (w.greet !== 'door' || dist > 1)) { r.act = w.greet; r.at = 0; r.met = now; r.met0++; }
    if (r.act) { r.at += dt; if (this[r.act](d, f, r, me, dist, toYou, dt, sees)) { this.keep(d, f, r, me); return; } r.act = null; r.met = now; r.path = null; }
    // sitting down and getting up
    const x = s.at[0], z = s.at[1];
    if (s.sit) {
      const sx = x + Math.sin(s.yaw) * 0.02, sz = z + Math.cos(s.yaw) * 0.02, fx = x + Math.sin(s.yaw) * 0.72, fz = z + Math.cos(s.yaw) * 0.72;
      if (!r.sitting) { const g = this.go(d, r, fx, fz, 0, w.pace, dt); if (g !== true) { r.walk = true; r.pose = w.rest; if (g === 'lost') this.next(r); return; } d.faceYaw = s.yaw; r.turnT = Math.abs(wrap(d.yaw - s.yaw)) < 0.12 ? (r.turnT ?? 0) + dt : 0; if (r.turnT > 0.4) { r.sitting = 0.01; r.turnT = 0; } return; }
      r.sitting = Math.min(1, r.sitting + dt * 0.9); d.seated = true; const k = Math.min(1, dt * 5); d.root.x += (sx - d.root.x) * k; d.root.z += (sz - d.root.z) * k; d.faceYaw = s.yaw;
      r.sipT = (r.sipT ?? 6) - dt; if (r.sipT < -2.2) r.sipT = rnd(9, 18); r.pose = r.sipT < 0 && !r.lost ? 'sitsip' : 'sit';
      r.t += dt; if (r.t > (r.until ??= rnd(...s.t)) && !(dist < 2.5)) { r.up = 1; } if (r.up) { r.up = 0; this.next(r); } this.keep(d, f, r, me); return;
    }
    if (r.sitting) { if (!this.rise(d, r, dt)) return; }
    for (const k of ['poker', 'watch']) if (s.prop !== k) this.take(r, k);   // (put back whatever the last job needed)
    const g = this.go(d, r, x, z, s.at[2], w.pace, dt);
    if (g !== true) { r.walk = true; r.pose = r.lost ? (r.kind === 'lord' ? 'crossed' : 'behind') : w.rest; if (s.prop) this.take(r, s.prop); if (g === 'lost') this.next(r); r.t = 0; return; }
    d.faceYaw = s.yaw; r.t += dt; if (s.prop) this.give(d, r, s.prop);
    r.pose = s.pose ?? (r.lost ? (r.kind === 'lord' ? 'crossed' : 'behind') : w.rest);
    if (r.kind === 'lord') { r.sipT = (r.sipT ?? 5) - dt; if (r.sipT < -2.0) r.sipT = rnd(8, 15); if (r.sipT < 0 && !r.lost) r.pose = 'sip'; }
    if (s.fidget) r.fid = s.fidget; else r.fid = 0;
    if (r.t > (r.until ??= rnd(...s.t))) { if (s.prop) this.take(r, s.prop); this.next(r); }
    this.keep(d, f, r, me);
  }
  rise(d, r, dt) { r.sitting -= dt * 1.1; const s = CHAIR; r.pose = r.w.rest; d.faceYaw = s.yaw; if (r.sitting > 0) { d.seated = true; const k = Math.min(1, dt * 3.2); d.root.x += (s.x + Math.sin(s.yaw) * 0.72 - d.root.x) * k; d.root.z += (s.z + Math.cos(s.yaw) * 0.72 - d.root.z) * k; return false; } r.sitting = 0; r.path = null; return true; }
  next(r) { r.i = (r.i + 1) % r.w.day.length; r.t = 0; r.until = null; r.path = null; r.fid = 0; }
  keep(d, f, r, me) { f.home.x = me.x; f.home.z = me.z; f.home.yaw = d.faceYaw ?? d.yaw; }   // (home is wherever they've stopped: it's what lets them be put to sleep when you're far off)
  // the front door: a bow, then 'this way, please'
  door(d, f, r, me, dist, toYou, dt, sees) { if (!sees && r.at > 1.5 || r.at > 8.5) return false; d.faceYaw = toYou; this.take(r, 'watch'); r.pose = r.at < 0.7 ? 'stand' : r.at < 2.1 ? 'bow' : r.at < 2.9 ? 'stand' : r.at < 6.5 ? 'usher' : 'behind'; if (r.pose === 'usher') d.faceYaw = wrap(toYou + 0.35); return true; }
  // champagne: turn to you, hold the tray out, wait, a small nod, and on
  tray(d, f, r, me, dist, toYou, dt, sees) { if (r.lost) return false; if (r.at > 9 || (r.at > 1.6 && dist > 3.4)) { r.nod = 0.8; return false; } d.faceYaw = toYou; r.pose = r.at > 0.5 && dist < 2.8 ? 'offer' : 'tray'; if (dist > 1.9 && r.at < 4) { d.goal = { x: this.io.headPos().x, z: this.io.headPos().z }; d.goalSpeed = 0.5; r.walk = true; r.pose = 'tray'; } return true; }
  nod(d, f, r, me, dist, toYou, dt) { if (r.at > 2.6) return false; if (r.at > 0.5 && !r.nodded) { r.nod = 1; r.nodded = true; } d.faceYaw = toYou; r.pose = r.lost ? 'behind' : r.w.rest; this.take(r, 'poker'); if (r.at > 2.4) r.nodded = false; return true; }
  // in a passage: out of your way, back to the wall, a nod
  aside(d, f, r, me, dist, toYou, dt) {
    if (r.at > 5 || (r.at > 1.5 && dist > 3.2)) { r.nodded = false; return false; } d.faceYaw = toYou; r.pose = 'behind'; this.take(r, 'watch');
    if (dist < 1.3 && r.at < 3.5) { const a = toYou + PI + 0.9 * (r.side ?? 1); d.goal = { x: me.x + Math.sin(a) * 0.8, z: me.z + Math.cos(a) * 0.8 }; d.goalSpeed = 0.5; r.walk = true; }
    if (r.at > 0.7 && !r.nodded) { r.nod = 1; r.nodded = true; } return true;
  }
  // his lordship: looks you up and down, shakes his head, looks at his watch, waves you away
  lord(d, f, r, me, dist, toYou, dt, sees) {
    const sat = r.sitting > 0.5, t = r.at, L = r.met0 & 1; if (r.sitting && !sat) return false; if (sat) d.seated = true; if (t > 9.6 || (t > 3 && !sees)) { this.take(r, 'watch'); return false; }
    d.faceYaw = sat ? CHAIR.yaw : toYou; const P = sat ? { a: 'sit', w: 'sitwatch', d: 'sitdismiss' } : { a: r.lost || L ? 'crossed' : 'glass', w: 'lordwatch', d: 'dismiss' };
    r.pose = t < 4.4 ? P.a : t < 7 ? (L ? P.w : P.a) : t < 8.6 ? P.d : P.a; r.scan = t > 0.6 && t < 2.8 ? 1 : 0; r.shake = t > 3 && t < 4.6 || t > 7 && t < 8.4 ? 1 : 0;
    if (r.pose === P.w) { this.give(d, r, 'watch'); r.eye = 'down'; } else this.take(r, 'watch');
    if (!sat && dist < 1.15) { d.goal = { x: me.x - Math.sin(toYou) * 0.7, z: me.z - Math.cos(toYou) * 0.7 }; d.goalSpeed = 0.45; r.walk = true; }
    return true;
  }
  // ---------------------------------------------------------------- running for it: through the rooms, away from whatever it is
  flee(d, f, r, dt, H) {
    const from = f.src && Math.hypot(f.src.x - H.x, f.src.z - H.z) > 4 ? { x: f.src.x, z: f.src.z, y: d.base } : { x: H.x, z: H.z, y: H.y - 1.6 }, me = d.p.pelvis.pos, dist = Math.hypot(me.x - H.x, me.z - H.z);
    if (r.run && r.run.done) { if (dist < 5 && this.sees(d, H)) r.run = null; else return false; }
    if (!r.run) { const a = this.nearest(me, d.base ?? 0); let best = null, bs = -1e9; for (const n of NODES) { if (n === a) continue; const p = route(a, n, from); if (!p) continue; const away = Math.hypot(n.x - from.x, n.z - from.z) + Math.abs(n.y - from.y) * 2, sc = Math.min(away, 18) * 1.6 - p.cost * 0.55 + rnd(0, 2); if (sc > bs) { bs = sc; best = n; } } if (!best) return false; r.run = { n: best }; r.path = null; r.pk = null; }
    const g = this.go(d, r, r.run.n.x, r.run.n.z, r.run.n.f, 2.0, dt); d.pose = null; if (g) { r.run.done = true; d.goal = null; return false; } return true;
  }
  // ---------------------------------------------------------------- every frame, after the bodies are drawn up
  frame(dt) {
    const io = this.io; if (!io || !this.all.length) return; dt = Math.max(0, dt); const H = io.headPos(); this.all = this.all.filter(d => !d.gone && io.dummies.includes(d));
    for (const d of this.all) {
      const r = d.mf, f = d.folk; this.falling(d, r, dt); if ((r.age = (r.age ?? 0) + dt) < 3 && f) f.fear = 0;   // (the house settling as you arrive doesn't count)
      if (d.asleep) { this.elsewhere(d, f, r, dt, H); continue; }
      const up = d.alive && d.state === 'stand' && !d.heldBy && !d.ga && !(d.fireT > 0), calm = up && f.state === 'calm' && !f.fighting;
      if (up && f.state === 'return') { f.state = 'calm'; f.st = 0; r.path = null; r.run = null; r.act = null; }
      if (!up || /flee|hide|handsup|dead/.test(f.state)) { this.spill(d, r); r.act = null; if (r.sitting) { r.sitting = 0; d.seated = false; } r.path = r.run ? r.path : null; }
      if (up && (f.state === 'flee' || f.state === 'hide') && f.fear > 0.3) { if (this.flee(d, f, r, dt, H)) d.hold = true; } else if (!/flee|hide/.test(f.state)) r.run = null;
      if (!calm) { r.eye = f.state === 'alarm' || f.state === 'annoyed' ? 'you' : null; r.scan = r.shake = 0; if (r.sitting && f.state !== 'calm') d.seated = true; }
      if (r.face && d.expr === 'neutral0' && d.headMesh.material.map !== r.face) d.headMesh.material.map = r.face;
      this.shape(d, r, calm ? r.pose : f.state === 'alarm' || f.state === 'annoyed' ? (r.sitting ? 'sit' : r.lost ? 'stand' : r.w.rest) : null, dt);
      this.hands(d, r, up, dt); this.carry(d, r, dt);
      if (up && !d.headGone && !d.bone.head.severed && !d.neckSnapped && !d.throatCut && !d.split) this.gaze(d, r, H, dt);
      if (r.tails) swing(d, r, dt);
    }
    // anyone with walls between you and them isn't drawn (one checked a frame)
    const d = this.all[this.o = (this.o + 1) % Math.max(1, this.all.length)]; if (d) d.mf.hid = d.alive && d.state === 'stand' && !d.heldBy && !this.seen(d, H);
    for (const q of this.all) q.group.visible = !q.mf.hid;
  }
  seen(d, H) { const p = d.p.pelvis.pos, L = Math.hypot(p.x - H.x, p.z - H.z), dy = Math.abs(H.y - 1.6 - (d.base ?? 0)); if (L < 2.5) return true; const inr = this.insideOf(H); if (inr < 0.5) return L < 24 && Math.min(this.walls(H, d.p.head.pos), this.walls(H, d.p.pelvis.pos)) < 1; if (dy > 1.9) return Math.abs(H.x) < 6.2 && Math.abs(p.x) < 6.2 && L < 14; return this.walls(H, p) < 1 || this.walls(H, d.p.lHand.pos) < 1 || this.walls(H, d.p.rHand.pos) < 1; }
  // asleep (well away from you): the evening goes on without being acted out. They're simply somewhere else next time you look
  elsewhere(d, f, r, dt, H) { const s = r.w.day[r.i]; r.t += dt; if (r.t < (r.until ??= rnd(...s.t)) || !r.hid && !(Math.hypot(H.x - d.root.x, H.z - d.root.z) > 24)) return; const n = r.w.day[(r.i + 1) % r.w.day.length], there = { x: n.at[0], y: F[n.at[2]] + 1.6, z: n.at[1] }; const far = Math.hypot(H.x - there.x, H.z - there.z); if (far < 14 && Math.abs(H.y - there.y) < 3 && this.walls(there, H) < 1 || n.sit || s.sit) { f.home.x += 1; d.hold = true; r.until = 0; wake(d); f.home.x -= 1; return; } if (s.prop) this.take(r, s.prop); this.next(r); r.t = -rnd(6, 14); this.put(d, n.at[0], n.at[1], n.at[2], n.yaw); d.syncOnce = true; }
  shape(d, r, name, dt) {
    const want = name ? POSE[name] ?? POSE.stand : null, e = Math.min(1, dt * (want ? r.sitting && r.sitting < 1 ? 3 : 4.2 : 9)), sw = Math.sin(d.phase) * 0.14 * (d.moveAmt ?? 0), t = d.time;
    for (const n in r.R0) { const b = r.R0[n], a = r.T[n] ??= [...b], w = want?.[n] ?? b; for (let i = 0; i < 3; i++) a[i] += (w[i] - a[i]) * e; let [x, y, z] = a;
      if (want) { if (want.lHand && n === 'lHand' && name !== 'stand') z += sw; if (want.rHand && n === 'rHand' && name !== 'stand') z -= sw;
        if (r.fid === 1 && n === 'rHand') { x += Math.sin(t * 2.6) * 0.09; z += Math.cos(t * 2.6) * 0.03; } if (r.fid === 2 && n === 'rHand') { z += Math.sin(t * 3.1) * 0.05; y += Math.sin(t * 1.3) * 0.02; }
        if (/dismiss/.test(name) && n === 'lHand') { z += Math.sin(t * 9) * 0.05; y += Math.cos(t * 9) * 0.03; } }
      d.R[n][0] = x; d.R[n][1] = y; d.R[n][2] = z; }
    r.now = name;
  }
  hands(d, r, up, dt) {
    for (const side of ['l', 'r']) {
      const b = d.bone[side === 'l' ? 'lForearm' : 'rForearm'], h = b.extra; if (!h) continue; const held = r.hold[side], gl = held && /brandy|watch|poker/.test(held.kind), lie = up && !b.severed && !b.broken ? LIE[r.now]?.[side] ?? (gl ? held.kind === 'poker' ? [[0.1, -0.1, 1], [0.1, -1, 0]] : [[side === 'l' ? 0.35 : -0.35, 0.12, 0.9], [0, -1, 0.1]] : null) : null;
      r.hk[side] = clamp(r.hk[side] + (lie ? dt * 4 : -dt * 5), 0, 1); r.hg[side] ??= h.geometry; const want = gl && up ? fist(side, r.hg[side], held.kind === 'brandy' ? 0.034 : 0.022) : r.hg[side]; if (h.geometry !== want && (h.geometry === r.hg[side] || Object.values(FIST).includes(h.geometry))) h.geometry = want;
      const k = r.hk[side]; if (k <= 0) { h.quaternion.identity(); continue; } if (lie) (r.lie ??= {})[side] = lie; if (!r.lie?.[side]) { r.hk[side] = 0; continue; } const [y, z] = r.lie[side]; _b.set(...y).normalize(); _c.set(...z); _c.addScaledVector(_b, -_b.dot(_c)).normalize(); _a.crossVectors(_b, _c);
      _q2.setFromRotationMatrix(_m.makeBasis(_a, _b, _c)).premultiply(_q.setFromAxisAngle(UPV, d.yaw)); _q3.copy(b.mesh.quaternion).invert().multiply(_q2); h.quaternion.identity().slerp(_q3, k);
    }
  }
  carry(d, r, dt) {
    for (const side of ['l', 'r']) { const q = r.hold[side]; if (!q) continue; const b = d.bone[side === 'l' ? 'lForearm' : 'rForearm'], h = b.extra; if (!h) { this.spill(d, r); return; }
      b.mesh.updateMatrixWorld(true); const m = q.m, yaw = _q.setFromAxisAngle(UPV, d.yaw);
      if (q.kind === 'tray') { _v.set(side === 'l' ? 0.012 : -0.012, 0.075, 0); h.localToWorld(_v); m.position.set(_v.x, _v.y + 0.022, _v.z); q.s = (q.s ?? 0) + (((d.moveAmt ?? 0) * Math.sin(d.phase * 2) * 0.018) - (q.s ?? 0)) * Math.min(1, dt * 6); m.quaternion.copy(yaw).multiply(_q2.setFromAxisAngle(ZV, q.s)); }
      else if (q.kind === 'cloth') { _v.set(0, 0.02, 0); b.mesh.localToWorld(_v); m.position.copy(_v); m.quaternion.copy(yaw).multiply(_q2.setFromAxisAngle(UPV, HP * 0.35)); m.visible = r.now === 'cloth'; }
      else { const R = q.kind === 'brandy' ? 0.034 : 0.022; _v.set((side === 'l' ? 1 : -1) * R, 0.07, q.kind === 'watch' ? -0.03 : 0); h.localToWorld(_v); m.position.copy(_v);
        if (q.kind === 'brandy') { const tip = r.now === 'sip' || r.now === 'sitsip' ? 0.75 : 0; q.tip = (q.tip ?? 0) + (tip - (q.tip ?? 0)) * Math.min(1, dt * 2.4); m.quaternion.copy(yaw).multiply(_q2.setFromAxisAngle(XV, -q.tip)); m.position.addScaledVector(_a.set(0, 1, 0).applyQuaternion(m.quaternion), -0.066); }
        else if (q.kind === 'watch') m.quaternion.copy(yaw).multiply(_q2.setFromAxisAngle(UPV, PI)).multiply(_q3.setFromAxisAngle(XV, -0.7)), m.position.y += 0.03;
        else m.quaternion.copy(yaw).multiply(_q2.setFromAxisAngle(XV, 0.5)); } }
  }
  falling(d, r, dt) { if (!r.fall) return; for (const q of r.fall) { if (q.done) continue; q.v.y -= 9.8 * dt; q.m.position.addScaledVector(q.v, dt); q.m.rotation.x += q.w.x * dt; q.m.rotation.z += q.w.z * dt; q.m.visible = true; const flat = q.kind === 'tray' || q.kind === 'cloth', lift = flat ? 0.002 : q.kind === 'brandy' ? 0.036 : 0.008; if (q.m.position.y < q.y + lift) { q.m.position.y = q.y + lift; if (!q.hit) { q.hit = 1; const p = q.m.position, sfx = this.io.sfx; if (q.kind === 'tray') { sfx?.clink?.(p, 1); sfx?.clink?.(p, 1.4); } else if (q.kind !== 'cloth') sfx?.clink?.(p, 0.6); if (q.kind === 'tray') { q.m.children[1].visible = false; q.m.children[2].position.y = 0.004; q.m.children[2].rotation.set(HP, 0, 0); q.m.children[2].scale.set(1.6, 0.8, 0.12); } q.v.y = 0.9; q.v.x *= 0.5; q.v.z *= 0.5; q.w.multiplyScalar(0.4); } else { q.done = 1; q.m.rotation.set(flat ? 0 : HP, q.m.rotation.y, 0); } } } }
  gaze(d, r, H, dt) {
    const p = d.p.head.pos; let y = 0, pit = 0; r.lookT -= dt; if (r.lookT < 0) { r.lookT = rnd(1.6, 5); r.look = r.walk ? rnd(-0.25, 0.25) : Math.random() < 0.3 ? 0 : rnd(-0.75, 0.75); }
    if (r.eye === 'you') { y = wrap(Math.atan2(H.x - p.x, H.z - p.z) - d.yaw); pit = clamp(-Math.atan2(H.y - p.y, Math.hypot(H.x - p.x, H.z - p.z)), -0.4, 0.45); if (Math.abs(y) > 1.9) y = pit = 0; if (r.kind === 'lord') pit -= 0.09; if (r.scan) pit += 0.3 * Math.max(0, Math.sin((r.at - 0.6) / 2.2 * PI)); }
    else if (r.eye === 'down' || r.now === 'watch' || r.now === 'lean' || r.now === 'kneel') pit = 0.5; else y = r.look;
    if (r.shake) y += Math.sin(r.at * 8.5) * 0.17; if (r.nod > 0) { r.nod -= dt; pit += 0.36 * Math.sin(clamp(1 - r.nod, 0, 1) * PI); } if (r.now === 'bow') { y = 0; pit = -0.12; }
    y = clamp(y, -1.15, 1.15); r.gz += clamp((y - r.gz) * Math.min(1, dt * (r.shake ? 14 : 5)), -dt * 3.6, dt * 3.6); r.gp += (pit - r.gp) * Math.min(1, dt * 5);
    d.headMesh.quaternion.multiply(_q.setFromAxisAngle(UPV, r.gz)).multiply(_q2.setFromAxisAngle(XV, r.gp));
  }
}
function wake(d) { d.asleep = false; d.group.visible = true; for (const p of d.all) if (p.zz) { p.pinned = false; p.zz = false; p.prev.copy(p.pos); } }
// the tails hang straight down whatever the body's doing, swinging a little as it walks
function swing(d, r, dt) { _q.copy(d.torsoMesh.quaternion).invert(); _v.set(0, -1, 0).applyQuaternion(_q); const a = clamp(Math.atan2(-_v.z, -_v.y), -0.05, r.sitting ? 1.5 : 1.35) + Math.sin(d.phase * 2) * 0.05 * (d.moveAmt ?? 0); r.tail += (a - r.tail) * Math.min(1, dt * 9); r.tails.rotation.x = r.tail; r.tails.rotation.z = Math.sin(d.phase) * 0.05 * (d.moveAmt ?? 0); }

// put the clothes on: pictures for the trunk and limbs, one sewn shape for what stands proud, the tails, gloves
export function clothe(d, kind, r = {}, guest = false) {
  const lord = kind === 'lord', T = d.torsoMesh, soak = m => d.soaks.get(m);
  T.material.color.setHex(0xffffff); T.material.map = trunk(kind);
  const trim = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); soak(T)?.attach(trim, 0); (d.ownMats ??= []).push(trim);
  const over = new THREE.Mesh(trimmings(kind), trim); over.name = 'livery'; T.add(over);
  for (const c of T.children) if (c.isMesh && Math.abs(c.position.y + 0.262) < 0.01 && Math.abs(c.scale.x - 0.18) < 0.02) c.visible = false;   // braces under a waistcoat, not an everyday belt
  if (!lord && T.children[0]?.material === d.bone.lThigh?.mesh?.material) { const sm = new THREE.MeshLambertMaterial({ color: 0x222229 }); soak(T)?.attach(sm, 0); d.ownMats.push(sm); T.children[0].material = sm; T.children[0].scale.set(0.97, 1, 0.95); }   // the seat of the trousers, cut closer
  if (!lord && !guest) { r.tails = new THREE.Mesh(tails(), trim); r.tails.position.set(0, -0.1, -0.112); T.add(r.tails); }
  for (const s of ['l', 'r']) {
    const fa = d.bone[s + 'Forearm']; if (!fa?.mesh) continue; const m = fa.mesh.material, skin = d.skins.get(m) ?? m.color.clone(); m.color.setHex(0xffffff); m.map = sleeve(kind); m.needsUpdate = true; d.skins.delete(m);
    const gm = new THREE.MeshLambertMaterial({ color: lord || guest ? skin : 0xeeebe2 }); soak(fa.mesh)?.attach(gm, lord || guest ? 1 : 0); d.ownMats.push(gm); if (fa.extra) fa.extra.material = gm; if (lord || guest) d.skins.set(gm, skin.clone());
    for (const n of ['Thigh', 'Shin']) { const q = d.bone[s + n]?.mesh?.material; if (q) { q.color.setHex(0xffffff); q.map = trouser(kind); } }
  }
  if (lord) { const h = d.bone.lForearm.extra; if (h) { const b = P3.ring ??= new THREE.TorusGeometry(0.0098, 0.0026, 5, 12), g = new THREE.Mesh(b, MAT.gold ??= new THREE.MeshLambertMaterial({ color: GOLD, emissive: 0x4a3408 })); g.position.set(0.004, 0.1, 0.034); g.rotation.x = HP; h.add(g); } }
}
// the people you spawn here yourself come dressed for the evening too: dinner jackets, long dark colours
const GOWN = [0x5a1228, 0x16324a, 0x1e4034, 0x3a1c4a, 0x24242c, 0x6a5228];
export function guest(o) { return o.female ? { ...o, shirt: GOWN[Math.floor(Math.random() * GOWN.length)], pants: 0x26262e, shoe: 4 } : { ...o, shirt: COAT, pants: 0xffffff, shoe: 4 }; }
export function dressGuest(d) {
  if (!d.female) return clothe(d, 'butler', {}, true);
  // ladies: sleeves to the wrist in the colour of the gown, a sash instead of a belt, a string of pearls
  const T = d.torsoMesh, gown = d.bone.lUpperArm?.mesh?.material; d.ownMats ??= [];
  for (const c of T.children) if (c.isMesh && Math.abs(c.position.y + 0.262) < 0.01 && Math.abs(c.scale.x - 0.18) < 0.03) c.visible = false;
  for (const s of ['l', 'r']) { const fa = d.bone[s + 'Forearm']; if (!fa?.mesh || !gown) continue; const m = fa.mesh.material, skin = d.skins.get(m) ?? m.color.clone(), gm = new THREE.MeshLambertMaterial({ color: skin });
    d.soaks.get(fa.mesh)?.attach(gm, 1); d.ownMats.push(gm); if (fa.extra) fa.extra.material = gm; d.skins.set(gm, skin.clone()); d.skins.delete(m); m.color.copy(gown.color); m.map = gown.map; m.needsUpdate = true; }
  const b = P3.pearls ??= merge(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU, c = Math.cos(a); return [P3.bead ??= new THREE.SphereGeometry(0.0062, 5, 4), Math.sin(a) * 0.062, -0.014 * c, c * 0.062 + 0.004]; }));
  const n = new THREE.Mesh(b, MAT.pearl ??= new THREE.MeshLambertMaterial({ color: 0xe8e2d4 })); n.position.set(0, -0.008 * (d.s ?? 1), 0.006); n.scale.setScalar(d.s ?? 1); n.name = 'pearls'; d.neckMesh.add(n);
}
// for the guards (manor_guards.js)
export { Sew, hw, hd, zf, css, canvas, toTex, grain, wrapTrunk, agedFace, fist, pmat };
