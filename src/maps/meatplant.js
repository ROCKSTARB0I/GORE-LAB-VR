// [v70] KESSLER PACKING CO.: a beef packing plant on the night shift. The plant floor sits at dock height (1.2 m) over
// the yard, where a refrigerated box truck is backed up to dock 1 with its doors open. Inside: the dock with its pallets,
// the processing floor (overhead rails with sides of beef on hooks, steel cutting tables, the band saw, the grinder, a
// conveyor), the cold store behind its insulated walls (frost, mist, rows of carcasses), and the night manager's office
// up on the mezzanine looking down over it all. Animal carcasses only. Built with the map kit and raised.js.
import * as THREE from '../../vendor/three.module.js';
import { addWorldTexture } from '../mapkit.js?v=66';
import { noise2, fbm, pixels, specks, scratches, blotches } from '../props.js?v=66';
import { Atlas, FX, glass, txt, grime, stripes, HEAVY, COND, MONO, SANS, PI, TAU, HP } from './og_a.js?v=66';
import { Ground, wallAt, at, looseKind, look, hat, packer } from './raised.js?v=66';

const FL = 1.2, MZ = FL + 3.0, CEIL = 7.5, OC = MZ + 2.7, R = FL + 3.2, E = 19.6, DZ = 8;   // floor, mezzanine, roof, office ceiling, rail height, outer walls, dock edge
const G = new Ground(), GH = G.hooks();

// ------------------------------------------------------------------ world pictures
addWorldTexture('mp_floor', 1.2, 512, (g, w, h, r) => {   // red quarry tile, 150 mm, in a grey cement grout: each tile its own shade, the glaze worn dull in the paths, wet patches
  const n = noise2(371), T = w / 8, sh = [];
  for (let i = 0; i < 64; i++) sh.push(0.84 + r() * 0.24);
  pixels(g, w, h, (u, v, x, y) => {
    const tx = x % T, ty = y % T, gr = tx < 3 || ty < 3;
    const f = fbm(u, v, 3, 4, n), wear = Math.max(0, n(x * 0.5, y * 0.5, 256) - 0.5) * 1.5;
    if (gr) { const k = 84 + 18 * f; return [k * 1.02, k, k * 0.96]; }
    const k = sh[Math.floor(x / T) + 8 * Math.floor(y / T)] * (0.86 + 0.22 * f), e = (tx < 6 || ty < 6) ? 0.9 : 1;
    return [(128 - 22 * wear) * k * e, (62 + 14 * wear) * k * e, (48 + 14 * wear) * k * e];
  });
  specks(g, w, h, r, 900, ['#3a1e16', '#a88070', '#4a2a20'], 0.5, 1.4, 0.2, 0.45); scratches(g, w, h, r, 40, '#4a2e28', 24, 0.18); blotches(g, w, h, r, 6, 'rgba(50,20,14,A)', 16, 50, 0.16);
});
addWorldTexture('mp_frp', 1.22, 256, (g, w, h, r) => {   // white fibreglass wall panel: pebbled, a seam and rivets at the edge, stains
  const n = noise2(372);
  pixels(g, w, h, (u, v, x, y) => { const k = 222 + 10 * fbm(u, v, 4, 3, n) + 12 * (n(x * 4, y * 4, 256) - 0.5); return [k * 0.99, k * 0.99, k * 0.96]; });
  g.fillStyle = 'rgba(80,84,80,.6)'; g.fillRect(0, 0, 2, h); g.fillStyle = '#d0d4d0'; g.fillRect(2, 0, 4, h); g.fillStyle = 'rgba(90,90,86,.7)'; for (let y = 10; y < h; y += 32) { g.beginPath(); g.arc(4, y, 1.5, 0, TAU); g.fill(); }
  blotches(g, w, h, r, 6, 'rgba(110,90,60,A)', 10, 40, 0.1); scratches(g, w, h, r, 16, '#8a8a84', 20, 0.2);
});
addWorldTexture('mp_panel', 1.2, 256, (g, w, h, r) => {   // insulated cold-store panel: white, shallow ribs, a joint, frost creeping up from the floor
  const n = noise2(373);
  pixels(g, w, h, (u, v, x, y) => { const rib = (x % 32) < 3 ? 0.88 : (x % 32) < 5 ? 1.04 : 1, k = (214 + 12 * fbm(u, v, 4, 3, n)) * rib; return [k * 0.97, k * 0.99, k]; });
  g.fillStyle = 'rgba(70,74,78,.7)'; g.fillRect(0, 0, w, 2); specks(g, w, h, r, 500, ['#f4f8ff', '#ffffff'], 0.6, 1.8, 0.3, 0.7); blotches(g, w, h, r, 4, 'rgba(120,110,90,A)', 10, 30, 0.1);
});
addWorldTexture('mp_frost', 1.0, 256, (g, w, h, r) => {   // the cold store's floor: grey concrete under rime and old ice
  const n = noise2(374);
  pixels(g, w, h, (u, v, x, y) => { const f = fbm(u, v, 4, 4, n), ice = Math.max(0, n(x * 0.8, y * 0.8, 256) - 0.4) * 1.4, k = 120 + 30 * f + 90 * ice; return [k * 0.94, k * 0.98, k * 1.02]; });
  specks(g, w, h, r, 2000, ['#ffffff', '#d8e8f4'], 0.5, 1.5, 0.3, 0.8);
});

// ------------------------------------------------------------------ the sign atlas
const A = new Atlas(2048, 2048, 72), PK = packer(A), cell = PK.cell;
const RED = '#b8141a', NAVY = '#1a2a4a';
const steer = (g, x, y, s, col) => {   // a steer's head, front on (the company mark)
  g.fillStyle = col; g.beginPath(); g.moveTo(x - s * 0.34, y - s * 0.22); g.quadraticCurveTo(x - s * 0.8, y - s * 0.5, x - s * 0.95, y - s * 0.15); g.quadraticCurveTo(x - s * 0.7, y - s * 0.3, x - s * 0.36, y - s * 0.08);
  g.quadraticCurveTo(x - s * 0.3, y + s * 0.4, x - s * 0.16, y + s * 0.62); g.quadraticCurveTo(x, y + s * 0.74, x + s * 0.16, y + s * 0.62); g.quadraticCurveTo(x + s * 0.3, y + s * 0.4, x + s * 0.36, y - s * 0.08);
  g.quadraticCurveTo(x + s * 0.7, y - s * 0.3, x + s * 0.95, y - s * 0.15); g.quadraticCurveTo(x + s * 0.8, y - s * 0.5, x + s * 0.34, y - s * 0.22); g.quadraticCurveTo(x, y - s * 0.34, x - s * 0.34, y - s * 0.22); g.fill();
};
cell('logo', 1024, 256, (g, w, h, r) => { g.fillStyle = RED; g.fillRect(0, 0, w, h); g.fillStyle = '#f2e8d0'; g.fillRect(10, 10, w - 20, h - 20); g.fillStyle = RED; g.fillRect(18, 18, w - 36, h - 36); steer(g, 140, h / 2 - 10, 120, '#f2e8d0'); txt(g, "KESSLER", 270, h * 0.4, 120, '#f2e8d0', { font: HEAVY, align: 'left', maxW: w - 300 }); txt(g, 'PACKING CO.  ·  EST. 1952', 276, h * 0.76, 46, '#f2c86a', { font: HEAVY, align: 'left', maxW: w - 300 }); grime(g, w, h, r, 1.0); });
const notice = (name, w, h, head, headCol, lines, o = {}) => cell(name, w, h, (g, W, Hh, r) => { g.fillStyle = o.bg ?? '#f4f2ea'; g.fillRect(0, 0, W, Hh); g.fillStyle = headCol; g.fillRect(0, 0, W, Hh * 0.3); txt(g, head, W / 2, Hh * 0.15, Hh * 0.17, o.headInk ?? '#fff', { font: HEAVY, maxW: W - 24 }); lines.forEach((s, i) => txt(g, s, W / 2, Hh * (0.43 + i * 0.16), Hh * 0.1, o.ink ?? '#111', { font: HEAVY, maxW: W - 30 })); if (o.stripe) stripes(g, 0, Hh - 22, W, 22, '#e8b818', '#151515', 16); g.strokeStyle = '#222'; g.lineWidth = 6; g.strokeRect(0, 0, W, Hh); grime(g, W, Hh, r, o.dirt ?? 0.9); });
notice('hairnet', 384, 320, 'NOTICE', '#1a5ab8', ['HAIRNETS & BEARD', 'NETS REQUIRED', 'BEYOND THIS POINT']);
notice('hooks', 384, 320, 'DANGER', RED, ['OVERHEAD RAIL', 'MOVING HOOKS', 'KEEP CLEAR'], { stripe: true });
notice('wash', 384, 320, 'EMPLOYEES', '#2a7a3a', ['MUST WASH HANDS', 'BEFORE RETURNING', 'TO WORK']);
notice('knife', 384, 320, 'CAUTION', '#e8b818', ['CUT-RESISTANT GLOVES', 'AND MESH APRONS', 'AT ALL TIMES'], { headInk: '#111', stripe: true });
notice('cold', 512, 320, 'COLD STORE', '#1d4f8a', ['−18 °C  ·  PPE REQUIRED', 'NEVER WORK ALONE', 'CHECK DOOR RELEASE']);
notice('ammonia', 384, 320, 'WARNING', '#e8b818', ['AMMONIA (NH3)', 'REFRIGERATION', 'AUTHORIZED ONLY'], { headInk: '#111', stripe: true });
notice('nosmoke', 320, 256, 'NO SMOKING', RED, ['ON PREMISES', 'FINE $500']);
notice('deliver', 768, 320, 'DELIVERIES', NAVY, ['RECEIVING  5 AM – 2 PM', 'ALL DRIVERS REPORT TO OFFICE', 'NO UNAUTHORIZED PARKING'], { dirt: 1.4 });
cell('accident', 512, 384, (g, w, h, r) => { g.fillStyle = '#1a6a3a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f2f2ee'; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24); txt(g, 'THIS PLANT HAS WORKED', w / 2, 60, 34, '#fff', { font: HEAVY, maxW: w - 50 }); g.fillStyle = '#f4f2ea'; g.fillRect(w / 2 - 90, 100, 180, 150); txt(g, '0', w / 2, 178, 140, RED, { font: HEAVY }); txt(g, 'DAYS WITHOUT A', w / 2, 290, 34, '#fff', { font: HEAVY }); txt(g, 'LOST-TIME ACCIDENT', w / 2, 334, 34, '#fff', { font: HEAVY }); grime(g, w, h, r, 0.8); });
cell('dock', 384, 192, (g, w, h) => { for (let i = 0; i < 3; i++) { const x = i * 128; g.fillStyle = '#e8b818'; g.fillRect(x + 4, 4, 120, h - 8); g.fillStyle = '#111'; g.fillRect(x + 12, 12, 104, h - 24); txt(g, String(i + 1), x + 64, h / 2, 120, '#e8b818', { font: HEAVY }); } });
cell('office', 384, 128, (g, w, h, r) => { g.fillStyle = '#2a2420'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8a86a'; g.fillRect(8, 8, w - 16, h - 16); txt(g, 'OFFICE', w / 2, h * 0.42, 50, '#2a2420', { font: SANS }); txt(g, 'NIGHT SUPERVISOR', w / 2, h * 0.76, 22, '#2a2420', { font: SANS }); });
cell('compressor', 384, 256, (g, w, h, r) => { g.fillStyle = '#f2f0e8'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a2a4a'; g.fillRect(0, 0, w, 76); txt(g, 'ENGINE ROOM', w / 2, 40, 44, '#fff', { font: HEAVY }); txt(g, 'COMPRESSORS · NH3', w / 2, 120, 30, '#111', { font: HEAVY }); txt(g, 'KEEP DOOR CLOSED', w / 2, 170, 28, RED, { font: HEAVY }); txt(g, 'EMERGENCY: EXT. 400', w / 2, 216, 22, '#333', { font: HEAVY }); grime(g, w, h, r, 1.1); });
cell('board', 768, 448, (g, w, h, r) => {   // the production whiteboard in the office
  g.fillStyle = '#f6f7f4'; g.fillRect(0, 0, w, h); g.strokeStyle = '#9aa2a6'; g.lineWidth = 12; g.strokeRect(0, 0, w, h);
  txt(g, 'NIGHTS — WK 47', w / 2, 38, 34, '#1a3aa8', { font: COND });
  const rows = [['LINE', 'HEAD', 'TARGET', 'DONE'], ['KILL', '—', '—', 'DAYS ONLY'], ['BREAK', '6', '220', '187'], ['FAB 1', '5', '9,000 lb', '7,450'], ['FAB 2', '4', '6,500 lb', '6,820 ✓'], ['GRIND', '2', '4,000 lb', '2,100'], ['COOLER', '—', 'TEMP LOG', '−17.6']];
  rows.forEach((rw, i) => rw.forEach((s, j) => txt(g, s, 40 + j * 180, 100 + i * 46, 28, i === 0 ? '#c8202a' : '#1a1e24', { font: COND, align: 'left', maxW: 170 })));
  g.strokeStyle = '#c8202a'; g.lineWidth = 3; g.beginPath(); g.ellipse(560, 284, 90, 22, 0, 0, TAU); g.stroke(); txt(g, 'TRUCK 2 LATE — CALL RAY', 40, h - 34, 26, '#c8202a', { font: COND, align: 'left' });
  g.fillStyle = 'rgba(60,80,120,.08)'; for (let i = 0; i < 10; i++) { g.beginPath(); g.ellipse(r() * w, r() * h, 30 + r() * 60, 8 + r() * 14, r(), 0, TAU); g.fill(); }
});
cell('calendar', 256, 384, (g, w, h, r) => { g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, 0, 0, 170); q.addColorStop(0, '#6a9ac8'); q.addColorStop(1, '#a8c890'); g.fillStyle = q; g.fillRect(10, 10, w - 20, 160); g.fillStyle = '#4a7a3a'; g.fillRect(10, 130, w - 20, 40); g.fillStyle = '#3a2a1a'; g.beginPath(); g.ellipse(120, 125, 50, 22, 0, 0, TAU); g.fill(); g.fillRect(80, 130, 8, 24); g.fillRect(150, 130, 8, 24); g.fillStyle = '#f2f2ee'; g.beginPath(); g.ellipse(80, 108, 14, 12, 0, 0, TAU); g.fill(); txt(g, 'NOVEMBER', w / 2, 190, 24, '#111', { font: HEAVY }); txt(g, 'HARBOR FEED & SUPPLY', w / 2, 212, 12, '#555', { font: SANS }); g.strokeStyle = '#888'; g.lineWidth = 1; for (let i = 0; i <= 5; i++) { g.beginPath(); g.moveTo(14, 226 + i * 30); g.lineTo(w - 14, 226 + i * 30); g.stroke(); } for (let j = 0; j <= 7; j++) { g.beginPath(); g.moveTo(14 + j * 32.6, 226); g.lineTo(14 + j * 32.6, 376); g.stroke(); } for (let d = 1; d <= 30; d++) { const c = (d + 2) % 7, rr = Math.floor((d + 2) / 7); txt(g, String(d), 22 + c * 32.6, 236 + rr * 30, 10, '#333', { font: SANS, align: 'left' }); if (d < 19) { g.strokeStyle = '#c8202a'; g.beginPath(); g.moveTo(16 + c * 32.6, 228 + rr * 30); g.lineTo(44 + c * 32.6, 254 + rr * 30); g.stroke(); g.strokeStyle = '#888'; } } });
cell('mist', 256, 128, (g, w, h, r) => { g.clearRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const x = 30 + r() * (w - 60), y = h * (0.45 + r() * 0.3), rr = 20 + r() * 40, q = g.createRadialGradient(x, y, 0, x, y, rr); q.addColorStop(0, 'rgba(255,255,255,.22)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } });
cell('screen', 256, 192, (g, w, h) => { g.fillStyle = '#0a1a0a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 11; i++) txt(g, ['KESSLER INV SYS v2.1', '-------------------', 'LOT  4471  BEEF SIDE', 'LOT  4472  BEEF SIDE', 'LOT  4473  CHUCK  x40', 'COOLER 1  -17.6 C', 'COOLER 2  -18.1 C', 'DOCK 1  TRUCK 2 OPEN', 'GRIND  2100 LB', '', '> _'][i], 10, 12 + i * 16, 12, '#4aff6a', { font: MONO, align: 'left', weight: 'normal' }); });
cell('yard', 512, 512, (g, w, h, r) => {   // the street beyond the yard wall at night (seen over the gate)
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#06080e'); q.addColorStop(0.6, '#10141c'); q.addColorStop(1, '#1a1a1a'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 7; i++) { const x = i * 80 - 10 + r() * 20, bw = 50 + r() * 40, top = h * (0.2 + r() * 0.3); g.fillStyle = '#07090d'; g.fillRect(x, top, bw, h); for (let y = top + 8; y < h * 0.8; y += 12) for (let xx = x + 4; xx < x + bw - 6; xx += 10) if (r() < 0.12) { g.fillStyle = 'rgba(255,200,120,.8)'; g.fillRect(xx, y, 4, 5); } }
  const lq = g.createRadialGradient(w * 0.3, h * 0.35, 3, w * 0.3, h * 0.35, 200); lq.addColorStop(0, 'rgba(255,180,100,.9)'); lq.addColorStop(0.07, 'rgba(255,160,80,.4)'); lq.addColorStop(1, 'rgba(255,150,70,0)'); g.fillStyle = lq; g.fillRect(0, 0, w, h);
});
cell('label', 256, 128, (g, w, h, r) => { g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a2020'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12); txt(g, 'KESSLER', w / 2, 30, 28, '#8a2020', { font: HEAVY }); txt(g, 'BEEF · CHUCK ROLL', w / 2, 64, 20, '#111', { font: HEAVY }); txt(g, 'KEEP FROZEN  ·  60 LB', w / 2, 96, 16, '#333', { font: SANS }); });
PK.pack();

// ------------------------------------------------------------------ loose things of its own
const KINDS = () => {
  looseKind('mp_cleaver', { name: 'Cleaver', mass: 0.9, hit: 'sharp' }, b => { b.box('chrome', 0xd8dce0, 0.2, 0.004, 0.1, { x: 0.06, b: 0.001 }); b.box('wood', 0x3a2418, 0.13, 0.024, 0.03, { x: -0.11, z: -0.03, b: 0.006 }); for (const x of [-0.14, -0.1, -0.06]) b.cyl('chrome', 0xc8c8c8, 0.004, 0.026, { x, z: -0.03, c: true, rx: HP, seg: 6 }); });
  looseKind('mp_knife', { name: 'Boning knife', mass: 0.15, hit: 'sharp' }, b => { b.ext('chrome', 0xe0e4e8, [[0, -0.012], [0.15, -0.006], [0.17, 0.004], [0, 0.012]], 0.002, { rx: HP, x: 0.02 }); b.box('plastic', 0xf2f2ee, 0.12, 0.022, 0.026, { x: -0.07, b: 0.008 }); });
  looseKind('mp_hook', { name: 'Meat hook', mass: 0.8, hit: 'sharp' }, b => { b.tube('steel', 0xa8acb0, [[0, 0.16, 0], [0.04, 0.2, 0], [0.07, 0.16, 0], [0.04, 0.12, 0], [0, 0.08, 0], [0, -0.04, 0], [0.03, -0.12, 0], [0.08, -0.12, 0], [0.09, -0.06, 0]], 0.007, { seg: 6, n: 30 }); });
  looseKind('mp_cut', { name: 'Chuck roll', mass: 6 }, b => { b.loft('plain', 0x9a2a24, [[-0.2, 0, 0, 0.02, 0.02], [-0.17, 0, 0, 0.09, 0.07], [0, 0, 0, 0.12, 0.09], [0.17, 0, 0, 0.1, 0.075], [0.2, 0, 0, 0.03, 0.03]], { axis: 'x', seg: 12 }); b.loft('plain', 0xe8d8b8, [[-0.16, 0.02, 0.02, 0.06, 0.06], [0, 0.03, 0.03, 0.09, 0.07], [0.16, 0.02, 0.02, 0.06, 0.05]], { axis: 'x', seg: 10 }); });
  looseKind('mp_box', { name: 'Box of beef', mass: 27 }, b => { b.box({ all: 'cardboard', top: 'cardboard' }, 0xe8dcc0, 0.6, 0.18, 0.4, { b: 0.004 }); });
  looseKind('mp_tote', { name: 'Meat tote', mass: 4 }, b => { b.lathe('plastic', 0x2a5ab8, [[0, 0], [0.26, 0], [0.3, 0.32], [0.29, 0.33], [0.25, 0.02], [0, 0.02]], { seg: 4, sz: 0.75, ry: PI / 4 }); });
  looseKind('mp_glove', { name: 'Mesh glove', mass: 0.3 }, b => { b.box('grille', 0xc8ccd0, 0.1, 0.03, 0.2, { b: 0.012 }); for (let i = 0; i < 4; i++) b.box('grille', 0xc8ccd0, 0.02, 0.022, 0.08, { x: -0.035 + i * 0.023, z: 0.13 }); });
};

// ------------------------------------------------------------------ the people (adult workers; whites, hard hats)
const WHITE = 0xe8e8e2, hardhat = (d, col) => hat(d, 'hh' + col, b => { b.lathe('plastic', col, [[0, 0.17], [0.07, 0.165], [0.115, 0.13], [0.13, 0.07], [0.135, 0.05], [0.13, 0.045], [0.0, 0.045]], { seg: 18 }); b.box('plastic', col, 0.16, 0.012, 0.08, { y: 0.05, z: 0.15 }); b.box('plastic', col, 0.02, 0.03, 0.26, { y: 0.17, rx: 0 }); });
function people(r) {
  const out = [], add = (role, x, z, yaw, o = {}, extra = {}) => out.push({ role, at: [x, z, yaw], opts: look(r, o), ...extra });
  const hand = (role, x, z, yaw, extra = {}, col = 0xf2f2ee) => add(role, x, z, yaw, { shirt: WHITE, pants: WHITE }, { ...extra, dress: d => hardhat(d, col) });
  hand('clerk', -6.0, -13.8, PI); hand('clerk', 2.0, -13.8, PI); hand('clerk', 6.0, -15.45, 0, {}, 0xe8b818);   // at the cutting tables
  hand('clerk', -6.0, -17.3, PI);   // at the band saw
  hand('walker', 0, 0, 0, { route: [[-15, -2.6], [5.6, -2.6], [5.6, -11.5], [-11.2, -11.2], [-11.4, -2.6]] });
  hand('cook', 12.0, -4.0, -HP, {}, 0x1a5ab8);   // in the cold store, stamping their feet
  hand('chatter', -2.0, 4.6, PI - 0.4, {}, 0xe8b818); add('chatter', -1.2, 3.8, -0.6, { shirt: 0x3a4a6a, pants: 0x2a2a3a });   // a driver signing for his load
  add('sitter', -14.6, -17.6, -HP, { shirt: 0x6a7a8a, pants: 0x3a3a3a, tall: 1.04 }, { sit: 'sit' });   // the night supervisor
  add('phoner', -6.6, 15.6, PI - 0.6, { shirt: 0x5a3a2a, pants: 0x2a3a5a });   // another driver outside by his cab
  return out;
}

// ------------------------------------------------------------------ the def
const START = [4.0, 5.6, 0.25];
const def = {
  key: 'meatplant', kit: true, name: 'Kessler Packing Co.', short: 'Meat Plant',
  blurb: 'a beef packing plant on the night shift: the loading dock, the processing floor under its hanging sides of beef, the cold store, and the supervisor\'s office up above it all',
  half: 20, ceil: CEIL, seed: 1952,
  bg: 0x05070b, fog: [0x07090d, 18, 52],
  hemi: [0xe0e4e8, 0x3a3430, 1.0], sun: [0xb8c4d8, 0.35],
  verb: { secs: 1.8, wet: 0.32, damp: 0.45 }, amb: 'warehouse',
  playerStart: START, startY: FL, dummySpots: [], peaceful: true,
  survivalSpots: [[-14, 5], [10, 5], [16, -14], [-15, -6], [-3, -7.2], [6, -10.5], [0, -17], [14, -1], [17, -7.0], [-14, -9.5], [3, 13], [-15, 16], [15.5, 14.5], [-6, 11]],
  shot: { pos: [-10.6, MZ + 1.7, -11.4], look: [2, FL + 1.0, -6] },
  doorStyle: { style: 'steel', tint: 0x8a9a9a },
  folkN: 12, folkFar: [16, 5],
  ...GH,
  folk() { return people(Math.random); },
  build(k) { build(k); },
};
export default def;

// ------------------------------------------------------------------ building
function build(k) {
  window.lab?.BARE?.add('meatplant');
  G.R.length = 0;
  KINDS();
  k.step = 0.5; k.amb = [0x707a88, 0.1]; k.itemRef = 0.62; k.lightCell = 0.8; k.lightYs = [0.3, 1.0, 2.0, FL + 0.3, FL + 1.0, FL + 1.8, FL + 3.0, MZ + 0.3, MZ + 1.2, MZ + 2.2];
  const fx = new FX(k, A), panes = [], Rr = (a, b) => k.rand(a, b), D = k.det;
  const sign = (c, x, y, z, face, w, h, t = 1, o) => fx.add('lit', c, x, y, z, face, w, h, t, o), glow = (c, x, y, z, face, w, h, t = 1, o) => fx.add('glow', c, x, y, z, face, w, h, t, o);
  for (const [x, z] of [...def.survivalSpots, START]) k.reserve(x, z, 0.5);

  // ------------------------------------------------ floors and roof
  G.slab(k, -E, -E, E, DZ, FL, 'mp_floor', { sides: 's', sideMat: 'concrete', sideTint: 0.7 });
  k.floor(-E, DZ, E, E, 'asphalt', { tint: [0.7, 0.7, 0.72] });
  k.ceiling(-E, -E, E, DZ, 'metal', { y: CEIL, tint: [0.42, 0.44, 0.46] });
  // the cold store's floor over the plant's, and its ceiling
  k.floor(8.1, -9.9, E, 1.9, 'mp_frost', { y: FL + 0.004, tint: [0.9, 0.95, 1.0] });
  k.box(8, FL + 4.2, -10, E, CEIL, 2, 'mp_panel', { faces: 'y', tint: 0.92 });

  // ------------------------------------------------ the plant's outer walls
  const PW = (x0, z0, x1, z1, o = {}) => wallAt(k, x0, z0, x1, z1, FL, CEIL - FL, 'mp_frp', { t: 0.25, base: o.base ?? '', ...o });
  PW(-E, -E, E, -E, { noB: true }); PW(-E, -E, -E, DZ, { noB: true }); PW(E, -E, E, DZ, { noA: true, matB: 'mp_frp' });
  PW(-E, DZ, E, DZ, { mat: undefined, matB: 'mp_frp', doors: [{ at: E - 10, w: 3.0, h: 3.0, leaf: false, trim: false }, { at: E + 12.6, w: 0.95, h: 2.1, style: 'steel', tint: 0x7a8a8a }] });
  // (its yard face: corrugated cladding over block)
  { const cg = (x0, y0, x1, y1) => k.box(x0, y0, DZ + 0.125, x1, y1, DZ + 0.13, 'corrugated', { faces: 'Z', collide: false, tint: [0.62, 0.6, 0.56] });
    cg(-E, FL, -11.5, CEIL + 0.6); cg(-11.5, FL + 3.0, -8.5, CEIL + 0.6); cg(-8.5, FL, 12.125, CEIL + 0.6); cg(12.125, FL + 2.1, 13.075, CEIL + 0.6); cg(13.075, FL, E, CEIL + 0.6); }
  k.box(-E, CEIL, DZ - 0.13, E, CEIL + 0.6, DZ + 0.15, 'concrete', { faces: 'Y', tint: 0.5 });
  // the yard's walls: the neighbours' brick on three sides, a rolling gate on the street
  k.wall(-E, DZ + 0.2, -E, E, 4.2, 'brick', { noB: true, tint: 0.7 }); k.wall(E, DZ + 0.2, E, E, 4.2, 'brick', { noA: true, tint: 0.7 });
  k.wall(-E, E, -4, E, 4.2, 'brick', { noA: true, tint: 0.7 }); k.wall(4, E, E, E, 4.2, 'brick', { noA: true, tint: 0.7 });
  { for (let x = -3.9; x < 4; x += 0.12) D.box('steel', 0x5a5e60, 0.025, 2.6, 0.025, { x, y: 1.3, z: E - 0.05 }); for (const y of [0.1, 1.3, 2.55]) D.box('steel', 0x4a4e50, 8, 0.06, 0.05, { x: 0, y, z: E - 0.05 }); k.solid(-4, 0, E - 0.12, 4, 2.7, E + 0.05);
    glow('yard', 0, 2.9, E + 0.25, '-z', 8, 5.6, 0.55); sign('deliver', -6.2, 2.6, E - 0.02, '-z', 2.2, 0.9); }

  // ------------------------------------------------ the cold store's walls
  wallAt(k, 8, -10, 8, 2, FL, CEIL - FL, 'mp_panel', { t: 0.2, doors: [{ at: 4.5, w: 2.6, h: 3.1, leaf: false, trim: false }] });
  wallAt(k, 8, -10, E, -10, FL, CEIL - FL, 'mp_panel', { t: 0.2 }); wallAt(k, 8, 2, E, 2, FL, CEIL - FL, 'mp_panel', { t: 0.2 });
  // its door: a heavy sliding panel pushed back along the wall, the track, a strip curtain in the opening, the release
  D.box('paint', 0xe8ecec, 0.18, 3.2, 2.8, { x: 7.8, y: FL + 1.6, z: -2.9, b: 0.03 }); D.box('steel', 0x9aa0a4, 0.1, 0.12, 6.6, { x: 7.86, y: FL + 3.26, z: -4.4 }); D.box('plastic', 0x1a1a1a, 0.05, 2.0, 0.08, { x: 7.69, y: FL + 1.2, z: -1.7 });
  for (let i = 0; i < 12; i++) { const z = -6.75 + i * 0.22; D.box('plastic', 0xd8e8e8, 0.006, 2.95 - (i % 3) * 0.02, 0.2, { x: 8.0, y: FL + 1.58, z, ry: (Rr(-1, 1)) * 0.06 }); }
  sign('cold', 7.87, FL + 3.7, -5.5, '-x', 1.0, 0.62);
  // the evaporators on the back wall, rime round them
  for (const z of [-6.5, -1.5]) { D.box('paint', 0xd8dcdc, 0.7, 0.9, 3.0, { x: E - 0.5, y: FL + 3.5, z, b: 0.02 }); for (let i = 0; i < 3; i++) { D.cyl('grille', 0x8a9094, 0.34, 0.02, { x: E - 0.86, y: FL + 3.5, z: z - 1.0 + i, rz: HP, c: true, seg: 16 }); D.cyl('plastic', 0x2a2c2e, 0.06, 0.08, { x: E - 0.88, y: FL + 3.5, z: z - 1.0 + i, rz: HP, c: true, seg: 10 }); }
    for (let i = 0; i < 7; i++) D.cyl('glass', 0xe8f4ff, 0.012, 0.12 + Rr(0, 0.2), { x: E - 0.6 + Rr(-0.2, 0.2), y: FL + 2.92, z: z + Rr(-1.3, 1.3), rx: PI, seg: 5, r2: 0.002 }); k.decal('salt', E - 0.02, FL + 3.0, z, '-x', 3.4, 1.6, 0, 0.7); }
  for (const [x0, x1, zz, f] of [[8.2, E - 0.2, -9.88, '+z'], [8.2, E - 0.2, 1.88, '-z']]) for (let x = x0 + 1.3; x < x1; x += 2.8) k.decal('salt', x, FL + 0.5, zz, f, 2.4, 0.9, 0, 0.6);

  // ------------------------------------------------ the mezzanine office over the engine room
  { G.slab(k, -E, -E, -10, -12, MZ, 'linoleum', { sides: 'es', sideMat: 'paintedBlock', sideTint: [0.78, 0.8, 0.76], sideFrom: FL, tint: [0.8, 0.78, 0.72] });
    G.slab(k, -10, -E, -8.8, -17, MZ, 'metal', { sides: 'e', sideMat: 'galv', sideFrom: MZ - 0.25, tint: 0.7 });
    G.stairs(k, -10, -17, -8.8, -12, '-z', FL, MZ, 'metal', { tint: 0.75, nose: 0xe8b818 });
    for (const x of [-9.98, -8.82]) D.box('galv', 0x9aa0a4, 0.04, 0.22, Math.hypot(5, MZ - FL), { x, y: (FL + MZ) / 2 - 0.12, z: -14.5, rx: -Math.atan2(MZ - FL, 5) });
    D.tube('steel', 0xe8b818, [[-8.82, FL + 0.95, -11.9], [-8.82, MZ + 0.95, -17.05], [-8.82, MZ + 0.95, -19.5]], 0.022, { seg: 6, n: 10, tension: 0 });
    for (let z = -12; z >= -19.5; z -= 1.25) { const y = z > -17 ? FL + (MZ - FL) * (-12 - z) / 5 : MZ; D.box('steel', 0xe8b818, 0.04, 0.95, 0.04, { x: -8.82, y: y + 0.47, z }); }
    D.box('steel', 0xe8b818, 0.04, 0.04, 2.6, { x: -8.82, y: MZ + 0.5, z: -18.3 }); k.solid(-8.86, MZ, -19.6, -8.76, MZ + 1.0, -17); k.solid(-8.86, FL, -17, -8.76, MZ + 1.0, -12, { shadow: false });
    // the office walls, panelled inside, windows onto the floor
    const OW = (x0, z0, x1, z1, o) => wallAt(k, x0, z0, x1, z1, MZ, OC - MZ, o.mat, { t: 0.14, trim: 0x5a4028, ...o });
    OW(-10, -E, -10, -12, { mat: 'mp_frp', matB: 'paneling', doors: [{ at: 1.3, w: 0.95, h: 2.1, style: 'panel', tint: 0xc8a878 }], windows: [{ at: 3.6, w: 1.8, y0: 1.0, y1: 2.1 }, { at: 6.0, w: 1.8, y0: 1.0, y1: 2.1 }] });
    OW(-E, -12, -10, -12, { mat: 'mp_frp', matB: 'paneling', windows: [{ at: 2.2, w: 2.2, y0: 1.0, y1: 2.1 }, { at: 5.0, w: 2.2, y0: 1.0, y1: 2.1 }, { at: 7.8, w: 1.6, y0: 1.0, y1: 2.1 }] });
    for (const [z] of [[-16.0], [-13.6]]) panes.push({ x: -10, y: MZ + 1.55, z, face: '+x', w: 1.8, h: 1.1 });
    for (const [x, w] of [[-17.4, 2.2], [-14.6, 2.2], [-11.8, 1.6]]) panes.push({ x, y: MZ + 1.55, z: -12, face: '+z', w, h: 1.1 });
    k.box(-E + 0.125, MZ, -E + 0.125, -E + 0.13, OC, -12, 'paneling', { faces: 'X', collide: false }); k.box(-E + 0.125, MZ, -E + 0.125, -10, OC, -E + 0.13, 'paneling', { faces: 'Z', collide: false });
    k.box(-E, OC, -E, -10, CEIL, -12, 'drywall', { faces: 'yXZ', tint: 0.85 });
    k.floor(-E + 0.13, -E + 0.13, -10.07, -12.07, 'carpet', { y: MZ + 0.004, tint: [0.5, 0.45, 0.4] });
    sign('office', -9.9, MZ + 2.35, -18.3, '+x', 0.6, 0.2);
    // the desk, the supervisor's chair, files, the whiteboard and the calendar, a coffee maker, the inventory terminal
    { const b = at(k, -15.6, MZ, -17.6, -HP); b.box('wood2', 0x7a5a3a, 1.6, 0.05, 0.8, 0, 0.74, 0, { b: 0.008 }); b.box('paint', 0x5a5048, 0.45, 0.72, 0.74, -0.55, 0.36, 0); b.box('paint', 0x5a5048, 0.04, 0.72, 0.74, 0.76, 0.36, 0); b.box('paint', 0x4a4038, 1.5, 0.5, 0.02, 0, 0.45, 0.36); b.solid(-0.8, 0, -0.4, 0.8, 0.77, 0.4);
      b.box('plastic', 0xd8d0b8, 0.38, 0.32, 0.38, 0.35, 0.93, 0.1, { b: 0.03 }); glow('screen', ...b.pt(0.35, 0.95, -0.092), '+x', 0.3, 0.23, 0.85); b.lamp(0.35, 1.0, -0.6, 0x4aff6a, 0.25, 2.2); b.box('plastic', 0xd8d0b8, 0.42, 0.03, 0.15, 0.3, 0.765, -0.25);
      b.box('paint', 0x2a4a2a, 0.12, 0.3, 0.12, -0.6, 0.91, 0.25, { b: 0.01 }); b.box('paint', 0x2a4a2a, 0.24, 0.1, 0.16, -0.6, 1.08, 0.16, { rx: -0.5, b: 0.01 }); b.box('plain', 0xffe0b0, 0.2, 0.005, 0.12, -0.6, 1.03, 0.13, { glow: 2.6, rx: -0.5 }); b.lamp(-0.6, 0.95, -0.15, 0xffd8a0, 1.2, 4.5); }
    { const b = at(k, -14.6, MZ, -17.6, -HP); b.box('vinyl', 0x1e1e20, 0.5, 0.08, 0.48, 0, 0.46, 0.02, { b: 0.03 }); b.box('vinyl', 0x1e1e20, 0.46, 0.5, 0.07, 0, 0.82, -0.27, { rx: -0.08, b: 0.03 }); b.box('steel', 0x2a2a2a, 0.05, 0.3, 0.05, 0, 0.62, -0.25);
    b.cyl('chrome', 0x8a8e92, 0.025, 0.36, 0, 0.06, 0, { seg: 10 }); for (let i = 0; i < 5; i++) { const q = i / 5 * TAU; b.box('plastic', 0x1a1a1a, 0.3, 0.03, 0.04, Math.cos(q) * 0.14, 0.06, Math.sin(q) * 0.14, { ry: -q }); b.sphere('plastic', 0x1a1a1a, 0.025, Math.cos(q) * 0.28, 0.025, Math.sin(q) * 0.28, { ws: 6, hs: 4 }); }
    b.solid(-0.25, 0, -0.34, 0.25, 1.05, -0.22); } k.scatter(-15.9, -18.2, -15.3, -17.3, { mug: 1, book: 1, magazine: 1 }, 2, { y: MZ + 0.77, pad: 0.03 });
    for (const x of [-18.9, -18.3]) k.place('filecab', x, MZ, -E + 0.45, 0);
    sign('board', -E + 0.14, MZ + 1.6, -15.0, '+x', 1.8, 1.05); sign('calendar', -12.8, MZ + 1.55, -E + 0.14, '+z', 0.4, 0.6); sign('accident', -E + 0.14, MZ + 1.7, -13.1, '+x', 0.6, 0.45);
    { const b = at(k, -12.6, MZ, -E + 0.4, 0); b.box('wood2', 0x6a4a30, 1.2, 0.04, 0.55, 0, 0.9, 0); b.box('paint', 0x6a5a4a, 1.2, 0.88, 0.55, 0, 0.44, 0); b.solid(-0.6, 0, -0.28, 0.6, 0.92, 0.28); b.box('plastic', 0x1a1a1a, 0.22, 0.32, 0.26, 0.3, 1.08, 0, { b: 0.02 }); b.lathe('glass', 0x3a2a1a, [[0, 0], [0.07, 0], [0.08, 0.12], [0.06, 0.15], [0, 0.15]], 0.3, 0.94, 0.06, { seg: 12 }); k.scatter(-13.1, -19.4, -12.7, -19.0, { mug: 1 }, 2, { y: MZ + 0.92, pad: 0.02 }); }
    for (const [x, z] of [[-17, -14.6], [-12.4, -16.0]]) { D.box('paint', 0xe8e4d8, 1.3, 0.06, 0.3, { x, y: OC - 0.04, z, b: 0.01 }); D.box('plain', 0xfff4e0, 1.2, 0.02, 0.2, { x, y: OC - 0.08, z, glow: 2.0 }); k.lamp(x, OC - 0.4, z, 0xfff0d8, 1.1, 5.5); }
    k.place('trashcan', -11.0, MZ, -12.6, 0); k.place('fan', -18.7, MZ, -12.7, 0.6);
    k.decal('grime', -15, MZ + 0.006, -15.5, 'floor', 8, 6, 0, 0.35);
    // the engine room's face below it: a steel door, louvres, the ammonia lines
    D.box('steel', 0x6a7a7a, 1.0, 2.1, 0.05, { x: -13.0, y: FL + 1.05, z: -11.98, b: 0.006 }); D.box('chrome', 0xc8ccd0, 0.14, 0.03, 0.06, { x: -12.65, y: FL + 1.0, z: -11.94 }); sign('compressor', -13.0, FL + 1.55, -11.945, '+z', 0.66, 0.44); sign('ammonia', -15.5, FL + 1.8, -11.99, '+z', 0.5, 0.42);
    for (const x of [-17.5, -15.5]) { D.box('steel', 0x8a9094, 1.0, 0.7, 0.04, { x, y: FL + 2.4, z: -11.98 }); for (let i = 0; i < 7; i++) D.box('steel', 0x5a5e62, 0.94, 0.025, 0.06, { x, y: FL + 2.12 + i * 0.09, z: -11.95, rx: 0.5 }); }
    for (const [x, r] of [[-11.2, 0.06], [-11.6, 0.045]]) { k.pipe([[x, FL + 0.3, -12.05], [x, MZ - 0.25, -12.05], [x, MZ - 0.25, -11.6], [x, CEIL - 0.6, -11.6], [16, CEIL - 0.6, -11.6], [16, CEIL - 0.6, -9.9]], r, 'galv'); }
    for (const x of [-6, 0, 6, 12]) D.box('paint', 0xe8b818, 0.22, 0.06, 0.006, { x, y: CEIL - 0.6, z: -11.6 + 0.065 });
  }

  // ------------------------------------------------ the overhead rails and the beef on them
  const beef = (x, z, ry, s = 1, frozen = false, top = R - 0.32, solid = true) => {   // a side of beef hung by the hind shank: the fat-covered outside rounded, the split side flat and red with the backbone down one edge and the ribs across it
    const b = at(k, x, top, z, ry);
    if (solid) k.solid(x - 0.3, top - 2.0 * s, z - 0.3, x + 0.3, top - 0.2, z + 0.3, { shadow: false });
    const v = Rr(0.94, 1.06), sh = c => { const r = (c >> 16 & 255) * v, g = (c >> 8 & 255) * v, bb = (c & 255) * v; return Math.min(255, r) << 16 | Math.min(255, g) << 8 | Math.min(255, bb); };
    const fat = sh(frozen ? 0xeadcc4 : 0xe2c89a), pink = sh(frozen ? 0xb07068 : 0xa8483a), lean = sh(frozen ? 0x8a3432 : 0x7a1a18), bone = frozen ? 0xeee6dc : 0xeadfca;
    // (y down from the hook, half-width a, half-depth c)
    const P = [[0, 0.035, 0.035], [-0.14, 0.06, 0.06], [-0.3, 0.15, 0.12], [-0.52, 0.27, 0.19], [-0.76, 0.27, 0.19], [-0.98, 0.22, 0.13], [-1.16, 0.2, 0.12], [-1.4, 0.26, 0.15], [-1.66, 0.3, 0.17], [-1.86, 0.27, 0.15], [-2.02, 0.17, 0.1], [-2.12, 0.08, 0.05]].map(([y, a, c]) => [y * s, a * s, c * s]);
    const lerp = (y, j) => { for (let i = 1; i < P.length; i++) if (y >= P[i][0]) { const t = (y - P[i - 1][0]) / (P[i][0] - P[i - 1][0]); return P[i - 1][j] + (P[i][j] - P[i - 1][j]) * t; } return P[P.length - 1][j]; };
    const aAt = y => lerp(y, 1), cx = a => (0.3 * s - a) * 0.75, cxAt = y => cx(aAt(y));   // (the backbone edge, +x, runs nearly straight; the belly side sags and bulges)
    const ring = ([y, a, c], k = 1) => [cx(a), y, c, a * k, c * k, 3.0];
    const mid = sh(frozen ? 0xdcc0b0 : 0xd8a888);
    // the outside: the shank and round in thin fat, showing red; then a creamy cover down the loin, ribs and shoulder
    b.loft('stone', pink, P.slice(0, 4).map(p => ring(p)), { axis: 'y', seg: 14 });
    b.loft('stone', mid, P.slice(3, 6).map(p => ring(p, 1.006)), { axis: 'y', seg: 14 });
    b.loft('concrete', fat, P.slice(5).map(p => ring(p, 1.012)), { axis: 'y', seg: 14 });
    // the split side
    b.ext('stone', lean, [...P.map(([y, a]) => [cx(a) + a * 0.98, y]), ...P.slice().reverse().map(([y, a]) => [cx(a) - a * 0.98, y])], 0.014, 0, 0, -0.004);
    const o = { b: 0 };
    for (let y = -0.56 * s; y > -2.0 * s; y -= 0.105 * s) { const a = aAt(y), x0 = cxAt(y); b.box('plain', bone, 0.07 * s, 0.085 * s, 0.014, x0 + a * 0.82, y, -0.013, o); b.box('plain', 0x5a1010, 0.03 * s, 0.03 * s, 0.014, x0 + a * 0.82 - 0.05 * s, y, -0.014, o); }   // the backbone, the cord channel beside it
    for (let i = 0; i < 9; i++) { const y = (-1.2 - i * 0.085) * s, a = aAt(y); b.box('plain', bone, a * 1.45, 0.024 * s, 0.012, cxAt(y) + a * 0.05, y - 0.06 * s, -0.012, { b: 0, rz: 0.22 }); }   // the ribs
    b.box('plain', bone, 0.12 * s, 0.1 * s, 0.014, cxAt(-0.5 * s) + aAt(-0.5 * s) * 0.3, -0.5 * s, -0.013, o);   // the aitch bone
    b.box('concrete', sh(0xf0e2c0), aAt(-1.0 * s) * 0.9, 0.16 * s, 0.014, cxAt(-1.0 * s) + aAt(-1.0 * s) * 0.2, -1.0 * s, -0.012, o);   // kidney fat
    b.box('concrete', sh(0xf0e2c0), 0.07 * s, 0.4 * s, 0.014, cxAt(-1.8 * s) - aAt(-1.8 * s) * 0.82, -1.8 * s, -0.012, o);   // the brisket's fat edge
    b.box('stone', sh(frozen ? 0xc89890 : 0xb84a40), 0.18 * s, 0.14 * s, 0.03, cxAt(-2.1 * s), -2.1 * s, 0.03, o);   // the neck, cut
    // the gambrel hook through the hock, and its trolley on the rail
    b.tube('steel', 0xa8acb0, [[0, 0.0, 0.03], [0, 0.12, 0.05], [0.04, 0.2, 0.03], [0, 0.26, 0], [0, 0.32, 0]], 0.009, { seg: 6, n: 10 }); b.box('steel', 0x6a6e70, 0.1, 0.06, 0.04, 0, 0.36, 0);
  };
  const rail = (x0, x1, z) => { D.box('steel', 0x8a8e92, x1 - x0, 0.12, 0.04, { x: (x0 + x1) / 2, y: R + 0.06, z }); D.box('steel', 0x8a8e92, x1 - x0, 0.02, 0.1, { x: (x0 + x1) / 2, y: R, z }); for (let x = x0 + 0.3; x < x1; x += 2.5) D.box('steel', 0x5a5e62, 0.06, CEIL - R - 0.1, 0.06, { x, y: (R + CEIL) / 2, z }); };
  rail(-9, 8, -5.5); rail(8, E - 1, -5.5); rail(-9, 7, -9.0); rail(8.6, E - 1, -8.4); rail(8.6, E - 1, -2.6); rail(8.6, E - 1, 0.4);
  D.tube('steel', 0x8a8e92, [[-9, R + 0.03, -5.5], [-10.4, R + 0.03, -6.0], [-10.6, R + 0.03, -7.2], [-10.4, R + 0.03, -8.5], [-9, R + 0.03, -9.0]], 0.03, { seg: 6, n: 16 });
  for (const [x, f] of [[-7.6, 1], [-6.4, 0.97], [-5.2, 1.02], [-1.2, 1], [0.0, 0.96], [3.6, 1.02]]) beef(x, -5.5, PI + Rr(-0.3, 0.3), f);
  for (const x of [-7.0, -5.8, -4.6, 1.0, 2.2]) beef(x, -9.0, Rr(-0.3, 0.3), Rr(0.94, 1.03));
  for (const z of [-8.4, -5.5, -2.6, 0.4]) for (let x = 9.6; x < E - 1.4; x += z === -5.5 ? 1.25 : 0.95) { if (z === -5.5 && x < 11.5) continue; beef(x, z, Rr(-0.4, 0.4) + (z > -4 ? PI : 0), Rr(0.93, 1.04), true); }
  for (const [x, z] of [[-2.4, -5.5], [-4.6, -9.0], [4.4, -5.5], [10.6, -0.2]]) { k.decal('oldblood', x, FL + 0.006, z, 'floor', 0.9, 0.7, Rr(0, 3), 0.8); }
  sign('hooks', -8.0, R + 0.5, -5.44, '+z', 0.5, 0.42); sign('hooks', -8.0, R + 0.5, -9.06, '-z', 0.5, 0.42);
  // the mist and frost in the cold store
  for (let i = 0; i < 16; i++) { const x = 9 + Rr(0, E - 10), z = -9.4 + Rr(0, 10.8), face = ['+x', '+z', '-x', '-z'][i % 4]; fx.add('add', 'mist', x, FL + 0.56 + Rr(0, 0.3), z, face, 2.6 + Rr(0, 1.6), 1.0, [0.05, 0.06, 0.075]); }
  for (let i = 0; i < 4; i++) fx.add('add', 'mist', 7.0 + Rr(-0.3, 0.3), FL + 0.45, -5.5 + Rr(-0.9, 0.9), '+x', 2.2, 0.8, [0.05, 0.06, 0.07]);
  k.decal('water', 6.6, FL + 0.006, -5.5, 'floor', 2.4, 2.8, 0.4, 0.8);

  // ------------------------------------------------ the processing floor
  const table = (x, z, ry) => { const b = at(k, x, FL, z, ry);
    b.box('chrome', 0xd8dce0, 2.4, 0.04, 0.9, 0, 0.9, 0, { b: 0.008 }); b.box('plastic', 0xf2f2ee, 2.2, 0.03, 0.7, 0, 0.935, 0, { b: 0.006 }); b.box('chrome', 0xc8ccd0, 2.3, 0.03, 0.8, 0, 0.25, 0);
    for (const sx of [-1.1, 1.1]) for (const sz of [-0.38, 0.38]) b.box('chrome', 0xc8ccd0, 0.04, 0.9, 0.04, sx, 0.45, sz); b.solid(-1.2, 0, -0.45, 1.2, 0.95, 0.45);
    k.decal('oldblood', ...b.pt(Rr(-0.6, 0.6), 0.952, 0), 'floor', 0.8, 0.5, Rr(0, 3), 0.85); k.decal('oldblood', ...b.pt(Rr(-0.8, 0.8), 0.006, Rr(0.5, 0.9)), 'floor', 1.0, 0.8, Rr(0, 3), 0.7); };
  for (const [x, z] of [[-6, -14.6], [-2, -14.6], [2, -14.6], [6, -14.6]]) { table(x, z, 0); k.scatter(x - 1.0, z - 0.3, x + 1.0, z + 0.3, { mp_cut: 2, mp_knife: 1, mp_cleaver: 1, mp_glove: 1 }, 3, { y: FL + 0.95, pad: 0.02 }); }
  for (const x of [-8, -4, 0, 4]) { k.place('mp_tote', x, FL, -12.6, Rr(0, 1)); }
  // the band saw, the grinder, the scale
  { const b = at(k, -6, FL, -18.6, 0); b.box('enamel', 0xe8eaea, 0.9, 1.9, 0.8, 0, 0.95, 0, { b: 0.04 }); b.box('chrome', 0xd8dce0, 0.9, 0.04, 0.8, 0, 0.98, 0.5); b.box('enamel', 0xe8eaea, 0.6, 0.06, 0.1, 0, 0.94, 0.85); b.box('chrome', 0xc8ccd0, 0.012, 0.9, 0.02, 0.1, 1.35, 0.55); b.box('plastic', 0xd82020, 0.06, 0.06, 0.03, 0.38, 1.4, 0.41); b.solid(-0.45, 0, -0.4, 0.45, 1.9, 0.4); b.solid(-0.45, 0, 0.4, 0.45, 1.0, 0.9);
    k.decal('oldblood', -6, FL + 0.006, -17.6, 'floor', 1.2, 1.0, 0.3, 0.8); k.decal('oldblood', -6, FL + 1.0, -18.15, 'floor', 0.7, 0.6, 0.6, 0.9); }
  { const b = at(k, -2, FL, -18.8, 0); b.box('chrome', 0xd8dce0, 0.7, 0.9, 0.6, 0, 0.45, 0, { b: 0.02 }); b.lathe('chrome', 0xd8dce0, [[0.1, 0], [0.12, 0.2], [0.35, 0.5], [0.33, 0.52], [0.1, 0.24], [0, 0.24]], 0, 0.9, 0, { seg: 16, sz: 0.8 }); b.cyl('chrome', 0xc8ccd0, 0.09, 0.35, 0, 0.6, 0.45, { rx: HP, c: true, seg: 12 }); b.box('plastic', 0x1a1a1a, 0.2, 0.2, 0.1, 0.3, 0.7, 0.31); b.solid(-0.35, 0, -0.3, 0.35, 1.4, 0.3); k.place('mp_tote', -2, FL, -17.7, 0.1); }
  { const b = at(k, 2, FL, -18.9, 0); b.box('chrome', 0xd8dce0, 1.0, 0.08, 1.0, 0, 0.05, 0.2); b.box('paint', 0x2a2c30, 0.4, 0.3, 0.1, 0, 1.35, -0.35, { b: 0.02 }); glow('screen', ...b.pt(0, 1.35, -0.298), '+z', 0.3, 0.16, 0.6, { uv: [0, 0.6, 1, 0.75] }); b.box('steel', 0x8a8e92, 0.05, 1.2, 0.05, 0, 0.7, -0.35); b.solid(-0.5, 0, -0.3, 0.5, 0.1, 0.7); }
  // the hand-wash trough on the north wall, the hose reel, the boot wash
  { D.box('chrome', 0xd8dce0, 3.2, 0.3, 0.5, { x: 5.6, y: FL + 0.85, z: -E + 0.38, b: 0.02 }); k.solid(4.0, FL, -E + 0.12, 7.2, FL + 1.0, -E + 0.63); for (const x of [4.4, 5.2, 6.0, 6.8]) { D.tube('chrome', 0xe8ecf0, [[x, FL + 1.25, -E + 0.13], [x, FL + 1.32, -E + 0.3], [x, FL + 1.18, -E + 0.42]], 0.012, { seg: 6, n: 6 }); }
    sign('wash', 5.6, FL + 1.8, -E + 0.13, '+z', 0.5, 0.42); sign('knife', 1.6, FL + 1.8, -E + 0.13, '+z', 0.5, 0.42); sign('hairnet', -17.0, FL + 1.8, 7.86, '-z', 0.5, 0.42);
    D.cyl('paint', 0xc8202a, 0.32, 0.18, { x: E - 0.2, y: FL + 1.4, z: 4.0, rz: HP, c: true, seg: 18 }); D.torus('rubber', 0x1a1a1a, 0.26, 0.03, { x: E - 0.25, y: FL + 1.4, z: 4.0, ry: HP, ts: 18 }); D.tube('rubber', 0x1a1a1a, [[E - 0.3, FL + 1.14, 4.0], [E - 0.5, FL + 0.3, 3.8], [E - 1.4, FL + 0.03, 3.0], [E - 2.6, FL + 0.03, 3.6], [E - 3.2, FL + 0.03, 2.6]], 0.02, { seg: 6, n: 20 });
    D.box('plastic', 0xe8b818, 1.2, 0.12, 0.8, { x: -1.0, y: FL + 0.06, z: -10.6, b: 0.02 }); }
  // the conveyor to the dock: a belt on a steel frame, rollers, a stop button; boxes riding it
  { const x0 = -16, x1 = 5, z = -1.2, y = FL + 0.85, L = x1 - x0, xm = (x0 + x1) / 2;
    D.box('rubber', 0x1c1c1c, L, 0.02, 0.62, { x: xm, y: y + 0.01, z }); for (const s of [-1, 1]) { D.box('steel', 0xa8acb0, L, 0.16, 0.04, { x: xm, y: y - 0.02, z: z + s * 0.34 }); D.box('steel', 0xc8ccd0, L, 0.08, 0.02, { x: xm, y: y + 0.08, z: z + s * 0.37 }); }
    for (let x = x0 + 0.5; x < x1; x += 2.0) for (const s of [-1, 1]) D.box('steel', 0x8a8e92, 0.05, y - FL, 0.05, { x, y: FL + (y - FL) / 2, z: z + s * 0.3 });
    for (const x of [x0, x1]) D.cyl('chrome', 0xc8ccd0, 0.06, 0.66, { x, y, z, rx: HP, c: true, seg: 12 });
    k.solid(x0 - 0.06, FL, z - 0.38, x1 + 0.06, y + 0.12, z + 0.38);
    D.box('paint', 0xe8b818, 0.2, 0.3, 0.12, { x: -6.5, y: y + 0.25, z: z + 0.45, b: 0.02 }); D.cyl('plastic', 0xd82020, 0.035, 0.03, { x: -6.5, y: y + 0.3, z: z + 0.51, rx: HP, seg: 10 });
    for (let x = x0 + 1; x < x1 - 0.5; x += Rr(1.4, 2.6)) k.place('mp_box', x, y + 0.02, z, Rr(-0.1, 0.1)); }
  // a PPE station by the door: aprons and hard hats on hooks
  { const x = -E + 0.15; for (let i = 0; i < 6; i++) { const z = -6.5 + i * 0.55; D.box('steel', 0x8a8e92, 0.06, 0.02, 0.02, { x: x + 0.03, y: FL + 1.75, z }); D.box('vinyl', i % 2 ? 0xe8e8e2 : 0xc8d8e8, 0.02, 0.9, 0.5, { x: x + 0.05, y: FL + 1.25, z, b: 0.02 }); if (i % 2 === 0) k.decal('oldblood', x + 0.065, FL + 1.1, z, '+x', 0.35, 0.4, Rr(0, 3), 0.7); } }
  k.place('metalshelf', -E + 0.3, FL, -2.4, HP, { back: true }); k.place('metalshelf', -E + 0.3, FL, -0.8, HP, { back: true });
  for (let i = 0; i < 5; i++) k.place('mp_tote', -17.6 + (i % 2) * 0.1, FL + Math.floor(i / 2) * 0.33, -9.8 + (i % 2) * 0.7, 0.1);
  // the drains and the floor's own mess
  for (const [x, z] of [[-4, -7.2], [2, -7.2], [-2, -12.2], [4, -16.8], [-12, -4]]) { k.decal('drain', x, FL + 0.005, z, 'floor', 0.5, 0.5, 0, 0.95); k.decal('water', x + 0.3, FL + 0.005, z + 0.2, 'floor', 2.2, 1.8, Rr(0, 3), 0.7); }
  k.decal('grime', -4, FL + 0.004, -9, 'floor', 26, 20, 0, 0.35); k.decal('oldblood', -3.5, FL + 0.006, -11.4, 'floor', 2.2, 0.6, 0.2, 0.5);
  sign('accident', -4.0, FL + 2.6, -E + 0.13, '+z', 1.2, 0.9); sign('logo', 10.0, FL + 4.6, -E + 0.13, '+z', 4.0, 1.0);
  // high bays over the floor, and the dock
  const highbay = (x, z, y = CEIL - 0.9, col = 0xf0e8d8, p = 2.4, on = true) => {
    D.rod('steel', 0x3a3c3e, 0.008, CEIL - y - 0.2, { x, y: (CEIL + y + 0.25) / 2, z, rz: HP }); D.lathe('paint', 0x6a7078, [[0.06, 0.3], [0.1, 0.25], [0.34, 0.04], [0.36, 0], [0.33, 0], [0.09, 0.22], [0.06, 0.24]], { x, y, z, seg: 18 });
    D.sphere('plain', on ? 0xfff6e4 : 0x6a6a68, 0.08, { x, y: y + 0.05, z, glow: on ? 3.2 : 0, ws: 10, hs: 6 }); if (on) { k.lamp(x, y - 0.4, z, col, p, 11); k.halo(x, y - 0.02, z, col, 0.55); }
  };
  for (const x of [-15, -9, -3, 3]) for (const z of [-16, -10.5, -4.5]) if (!(x < -10 && z < -12)) highbay(x, z, CEIL - 0.9, 0xf0ece0, 2.2, !(x === -15 && z === -4.5));
  for (const x of [-15, -8, -1, 6, 13]) highbay(x, 4.8, CEIL - 0.9, 0xffe8c8, 1.8, x !== 6);
  for (let x = 9.8; x < E - 1; x += 3.2) for (const z of [-7, -1.4]) { D.box('plastic', 0xe8f0f4, 1.2, 0.08, 0.16, { x, y: FL + 4.15, z, b: 0.02 }); D.box('plain', 0xd8f0ff, 1.1, 0.02, 0.1, { x, y: FL + 4.1, z, glow: 2.2 }); k.lamp(x, FL + 3.7, z, 0xc8e0ff, 1.2, 6.5); }
  // trusses under the roof
  const truss = (x, za, zb) => { const L = zb - za, zm = (za + zb) / 2; D.box('steel', 0x4a4c4e, 0.12, 0.2, L, { x, y: CEIL - 0.25, z: zm }); D.box('steel', 0x4a4c4e, 0.1, 0.1, L, { x, y: CEIL - 1.0, z: zm }); for (let z = za + 0.8; z < zb - 0.4; z += 1.2) D.box('steel', 0x4a4c4e, 0.06, 0.82, 0.06, { x, y: CEIL - 0.62, z, rx: (Math.round((z - za) / 1.2) % 2 ? 0.6 : -0.6) }); };
  for (let x = -17; x <= 17; x += 4) { if (x < -10) truss(x, -12, DZ); else if (x > 8) { truss(x, -E, -10); truss(x, 2, DZ); } else truss(x, -E, DZ); }

  // ------------------------------------------------ the dock
  { // the open door with its leveller and strip curtain, the two closed ones, bumpers and dock lights
    const xd = -10;
    G.slab(k, xd - 1.2, DZ, xd + 1.2, DZ + 0.32, FL, 'metal', { tint: 0.6, sides: 'we', sideMat: 'galv' });
    for (let i = 0; i < 14; i++) { const x = xd - 1.45 + i * 0.22; if (i > 3 && i < 10) continue; D.box('plastic', 0xd8e8e0, 0.2, 2.95, 0.006, { x, y: FL + 1.5, z: DZ - 0.02, rz: Rr(-0.03, 0.03) }); }
    for (const [x, n] of [[-3, 2], [4, 3]]) { k.box(x - 1.5, FL, DZ - 0.16, x + 1.5, FL + 3.0, DZ - 0.13, 'galv', { faces: 'z', collide: false, tint: [0.78, 0.8, 0.82], step: 0.25 }); k.box(x - 1.5, FL, DZ + 0.13, x + 1.5, FL + 3.0, DZ + 0.16, 'galv', { faces: 'Z', collide: false, tint: [0.7, 0.72, 0.74], step: 0.25 });
      for (let j = 0; j < 20; j++) for (const zz of [DZ - 0.175, DZ + 0.175]) D.box('steel', 0x9aa0a4, 3.0, 0.016, 0.03, { x, y: FL + 0.08 + j * 0.15, z: zz }); D.box('rubber', 0x1a1a1a, 3.0, 0.05, 0.06, { x, y: FL + 0.025, z: DZ - 0.18 });
      k.box(x - 1.6, FL + 3.05, DZ - 0.62, x + 1.6, FL + 3.55, DZ - 0.13, 'metal', { faces: 'zyxX', collide: false, tint: [0.42, 0.44, 0.46] }); }
    for (const x of [-10, -3, 4]) { for (const s of [-1, 1]) D.box('rubber', 0x141414, 0.25, 0.45, 0.15, { x: x + s * 1.2, y: FL - 0.35, z: DZ + 0.08, b: 0.02 }); D.box('paint', 0xe8b818, 0.1, 3.0, 0.02, { x: x - 1.6, y: FL + 1.5, z: DZ + 0.17 }); D.box('paint', 0xe8b818, 0.1, 3.0, 0.02, { x: x + 1.6, y: FL + 1.5, z: DZ + 0.17 }); }
    sign('dock', -3, FL + 3.5, DZ + 0.18, '+z', 0.6, 0.9, 1, { uv: [1 / 3, 0, 2 / 3, 1] }); sign('dock', -10, FL + 3.5, DZ + 0.18, '+z', 0.6, 0.9, 1, { uv: [0, 0, 1 / 3, 1] }); sign('dock', 4, FL + 3.5, DZ + 0.18, '+z', 0.6, 0.9, 1, { uv: [2 / 3, 0, 1, 1] });
    sign('logo', 8.5, FL + 4.6, DZ + 0.18, '+z', 4.4, 1.1); sign('nosmoke', 12.6, FL + 2.5, DZ + 0.18, '+z', 0.5, 0.4);
    for (const x of [-12, -3, 8, 15]) { D.box('paint', 0x2a2c2e, 0.4, 0.3, 0.3, { x, y: FL + 4.0, z: DZ + 0.3, b: 0.03 }); D.box('plain', 0xffc070, 0.32, 0.02, 0.22, { x, y: FL + 3.85, z: DZ + 0.3, glow: 3 }); k.lamp(x, FL + 3.5, DZ + 1.0, 0xffb060, 2.2, 10); k.halo(x, FL + 3.84, DZ + 0.35, 0xffb060, 0.5); }
    // the man door's steps down to the yard
    G.stairs(k, 12.0, DZ + 0.15, 13.2, DZ + 2.25, '-z', 0, FL, 'concrete', { tint: 0.75, nose: 0xe8b818 });
    D.tube('steel', 0xe8b818, [[13.22, 1.0, DZ + 2.3], [13.22, FL + 1.0, DZ + 0.2]], 0.022, { seg: 6, n: 4 }); k.solid(13.2, 0, DZ + 0.15, 13.28, FL + 1.0, DZ + 2.3, { shadow: false });
    // pallets, boxed beef shrink-wrapped, a pallet jack, a stacker
    for (const [x, z, h] of [[-15.5, 5.6, 4], [-15.5, 3.6, 3], [-6.5, 6.2, 5], [9.5, 5.8, 2], [12.5, 3.4, 4], [16.8, 6.0, 0], [16.8, 4.6, 0], [16.8, 3.2, 0]]) {
      const b = at(k, x, FL, z, Rr(-0.05, 0.05)); for (const sz of [-0.5, 0, 0.5]) b.box('wood', 0xb89a6a, 1.2, 0.12, 0.1, 0, 0.06, sz); b.box('wood', 0xb89a6a, 1.2, 0.025, 1.0, 0, 0.135, 0); b.solid(-0.6, 0, -0.5, 0.6, 0.15 + h * 0.18, 0.5);
      if (h) { b.box('cardboard', 0xe0d4b8, 1.16, h * 0.18, 0.96, 0, 0.15 + h * 0.09, 0, { b: 0.01 }); b.box('glass', 0xe8f0f4, 1.18, h * 0.18 + 0.02, 0.98, 0, 0.15 + h * 0.09, 0); for (let i = 0; i < h; i++) sign('label', ...b.pt(0, 0.24 + i * 0.18, 0.495), '+z', 0.24, 0.12, 0.85); }
    }
    { const b = at(k, -2.6, FL, 3.2, 0.4); b.box('paint', 0xd82020, 0.2, 1.1, 0.3, 0, 0.6, -0.55, { b: 0.03 }); for (const s of [-1, 1]) b.box('steel', 0x3a3c3e, 0.16, 0.08, 1.15, s * 0.2, 0.06, 0.15); b.rod('steel', 0x2a2c2e, 0.02, 0.5, 0, 1.15, -0.62, { rz: HP, rx: 0.3 }); b.solid(-0.3, 0, -0.7, 0.3, 1.1, 0.7); }
    { const b = at(k, 1.2, FL, 6.9, 0.05); for (let i = 0; i < 7; i++) { for (const sz of [-0.5, 0, 0.5]) b.box('wood', 0xa88a5a, 1.2, 0.1, 0.1, Rr(-0.02, 0.02), 0.05 + i * 0.145, sz); b.box('wood', 0xa88a5a, 1.2, 0.022, 1.0, 0, 0.115 + i * 0.145, 0); } b.solid(-0.6, 0, -0.5, 0.6, 1.03, 0.5); }   // empty pallets, stacked
    { const b = at(k, -7.6, FL, 5.2, 0.3); b.box('paint', 0x3a4a5a, 0.5, 1.05, 0.4, 0, 0.525, 0, { b: 0.02 }); b.box('paint', 0x3a4a5a, 0.6, 0.03, 0.46, 0, 1.08, 0.02, { rx: -0.25 }); b.solid(-0.25, 0, -0.2, 0.25, 1.1, 0.2); k.place('book', -7.6, FL + 1.1, 5.2, 0.3); }   // the receiving desk
    { const b = at(k, 14.8, FL, 6.8, -0.4); b.box('plain', 0x8a8e92, 1.4, 0.08, 1.4, 0, 0.04, 0, { b: 0.01 }); b.box('paint', 0xe8b818, 1.42, 0.01, 1.42, 0, 0.085, 0); b.box('plain', 0x8a8e92, 1.3, 0.06, 1.3, 0, 0.11, 0); b.box('paint', 0x2a2c30, 0.36, 0.28, 0.1, 0.9, 1.25, -0.6, { b: 0.02 }); b.box('steel', 0x6a6e70, 0.05, 1.12, 0.05, 0.9, 0.56, -0.6); b.solid(-0.7, 0, -0.7, 0.7, 0.14, 0.7); glow('screen', ...b.pt(0.9, 1.25, -0.548), '+z', 0.26, 0.12, 0.6, { uv: [0, 0.6, 1, 0.75] }); }   // the pallet scale (its readout turned to the dock)
    k.scatter(-17, 2.4, 16, 7.2, { mp_box: 5, mp_tote: 3, mp_hook: 2, trashbag: 1 }, 11, { y: FL, pad: 0.3 });
    k.decal('grime', 0, FL + 0.004, 5, 'floor', 38, 6, 0, 0.45); k.decal('water', -10, FL + 0.005, 6.8, 'floor', 2.6, 2.2, 0, 0.8);
    for (const [x0, x1, z] of [[-E + 0.3, 7.6, 2.2]]) D.box('paint', 0xe8c020, x1 - x0, 0.006, 0.1, { x: (x0 + x1) / 2, y: FL + 0.004, z });
  }

  // ------------------------------------------------ the yard: the reefer truck at dock 1, a dumpster, the driver's smoke
  { const x0 = -11.3, x1 = -8.7, z0 = DZ + 0.32, z1 = DZ + 6.3, H2 = FL + 2.5, cx = (x0 + x1) / 2;
    G.slab(k, x0, z0, x1, z1, FL, 'metal', { tint: 0.55 });
    wallAt(k, x0, z0, x0, z1, FL, H2 - FL, 'mp_panel', { matB: 'mp_frp', t: 0.08 }); wallAt(k, x1, z0, x1, z1, FL, H2 - FL, 'mp_frp', { matB: 'mp_panel', t: 0.08 });
    wallAt(k, x0, z1, x1, z1, FL, H2 - FL, 'mp_frp', { matB: 'mp_panel', t: 0.1 });
    k.box(x0 - 0.04, H2, z0, x1 + 0.04, H2 + 0.15, z1 + 0.05, 'mp_frp', { faces: 'YxXz', tint: 0.85 }); k.box(x0, H2 - 0.01, z0, x1, H2, z1, 'mp_panel', { faces: 'y', collide: false, tint: 0.8 });
    sign('logo', x0 - 0.045, FL + 1.4, (z0 + z1) / 2 + 0.3, '-x', 3.4, 0.85); sign('logo', x1 + 0.045, FL + 1.4, (z0 + z1) / 2 + 0.3, '+x', 3.4, 0.85);
    for (const s of [-1, 1]) { D.box('paint', 0xe8ecec, 0.05, 2.4, 1.28, { x: cx + s * 1.37, y: FL + 1.25, z: z0 + 0.66 }); for (const y of [FL + 0.4, FL + 2.1]) D.box('chrome', 0xc8ccd0, 0.03, 0.05, 0.2, { x: cx + s * 1.4, y, z: z0 + 0.12 }); D.rod('steel', 0xa8acb0, 0.014, 2.2, { x: cx + s * 1.41, y: FL + 1.25, z: z0 + 0.9, rz: HP }); }   // the rear doors, swung back against the sides
    D.box('paint', 0x2a2c2e, x1 - x0 - 0.2, 0.5, z1 - z0 - 0.4, { x: cx, y: FL - 0.3, z: (z0 + z1) / 2 }); for (const z of [z0 + 1.0, z0 + 2.3, z1 - 0.6]) for (const s of [-1, 1]) D.cyl('rubber', 0x141414, 0.5, 0.32, { x: cx + s * 0.95, y: 0.5, z, rz: HP, c: true, seg: 16 });
    D.box('steel', 0x8a8e92, 0.05, 0.1, z1 - z0 - 0.4, { x: cx, y: H2 - 0.06, z: (z0 + z1) / 2 });
    for (const z of [z0 + 1.7, z0 + 2.8, z0 + 3.9]) beef(cx, z, Rr(-0.3, 0.3) + HP, 0.85, true, H2 - 0.42);
    k.scatter(x0 + 0.3, z1 - 1.4, x1 - 0.3, z1 - 0.2, { mp_box: 4 }, 4, { y: FL, pad: 0.03 });
    k.lamp(cx, FL + 2.2, (z0 + z1) / 2, 0xd8e8ff, 0.9, 4.5); D.box('plain', 0xe8f0ff, 0.6, 0.02, 0.1, { x: cx, y: H2 - 0.02, z: z0 + 3, glow: 2 });
    // the reefer unit and the cab
    D.box('paint', 0xd8dcdc, x1 - x0 - 0.1, 0.9, 0.4, { x: cx, y: H2 - 0.6, z: z1 + 0.25, b: 0.04 }); D.box('grille', 0x6a6e72, 1.8, 0.6, 0.02, { x: cx, y: H2 - 0.6, z: z1 + 0.46 });
    const cz0 = z1 + 0.5, cz1 = cz0 + 2.3; k.box(x0 + 0.1, 0.6, cz0, x1 - 0.1, 2.9, cz1, 'metal', { faces: 'xXYZ', tint: [0.75, 0.12, 0.1] });
    D.box('glass', 0x1a2a3a, 2.3, 0.8, 0.02, { x: cx, y: 2.35, z: cz1 + 0.01 }); for (const s of [-1, 1]) { D.box('glass', 0x1a2a3a, 0.02, 0.7, 1.0, { x: cx + s * 1.21, y: 2.3, z: cz0 + 1.4 }); D.cyl('rubber', 0x141414, 0.5, 0.3, { x: cx + s * 1.0, y: 0.5, z: cz1 - 0.6, rz: HP, c: true, seg: 16 }); D.sphere('plain', 0xfff0d0, 0.09, { x: cx + s * 0.9, y: 1.0, z: cz1 + 0.04, glow: 1.6 }); }
    D.box('paint', 0x1a1a1a, 2.4, 0.4, 0.2, { x: cx, y: 0.65, z: cz1 + 0.06 }); D.box('grille', 0x8a8e92, 1.2, 0.7, 0.02, { x: cx, y: 1.3, z: cz1 + 0.02 });
    k.solid(x0 + 0.1, 0, cz0, x1 - 0.1, 2.9, cz1);
    k.place('dumpster', 13.5, 0, 17.6, PI, { back: false }); k.place('pallet', 16.6, 0, 12.0, 0.3); k.place('pallet', 16.7, 0.15, 12.1, 0.5); k.place('trashbag', 15.4, 0, 18.4, 0); k.place('trashbag', 12.0, 0, 18.6, 1); k.place('cone', -4.6, 0, 12.0, 0);
    k.place('streetlamp', 6.2, 0, 18.6, PI); k.lamp(6.2, 4.6, 17.6, 0xffb870, 2.0, 12);
    for (const [x, z, f] of [[-E + 0.15, 13, '+x'], [E - 0.15, 12, '-x']]) { const dx = f === '+x' ? 1 : -1; D.box('paint', 0x2a2c2e, 0.26, 0.3, 0.36, { x: x + dx * 0.13, y: 3.7, z, b: 0.03 }); D.box('plain', 0xffd8a0, 0.02, 0.2, 0.26, { x: x + dx * 0.265, y: 3.66, z, glow: 2.4 }); k.lamp(x + dx * 0.8, 3.4, z, 0xffc080, 1.6, 10); k.halo(x + dx * 0.3, 3.66, z, 0xffc080, 0.45); }
    for (const [x, z] of [[-4, 14], [2, 11], [8, 16], [-15, 12]]) k.decal('water', x, 0.004, z, 'floor', 3.2, 2.2, Rr(0, 3), 0.85);
    k.decal('oil', cx, 0.005, cz1 - 1, 'floor', 1.6, 2.4, 0, 0.8); k.decal('oldblood', -10, 0.005, DZ + 0.6, 'floor', 1.4, 0.6, 0, 0.5);
    k.scatter(-17, 10, 17, 18, { trashbag: 2, mp_box: 1, cone: 1 }, 4, { pad: 0.4 });
  }
  k.finish();
  fx.build();
  glass(k, panes, [0.6, 0.66, 0.68]);

}
