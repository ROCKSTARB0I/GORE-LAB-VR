// The prison's people: guards at their posts with their hands on their hips, and prisoners shut in their
// cells. They're ordinary townsfolk (main.js: hurt, frightened, killed like anyone), with their own clothes,
// faces and poses, and their own way of passing the time while nothing's happening.
// Poses: each person gets their own copy of the body's rest frame (d.R) and it's moved, so the muscles
// do the rest; hands are then turned to lie flat on a hip or to close round a bar.
import * as THREE from '../../vendor/three.module.js';
import { faceTex } from '../ragdoll.js?v=66';
import { PB, propAtlas } from '../props.js?v=66';
import { Life } from './prison_life.js?v=66';

const V3 = THREE.Vector3, PI = Math.PI, HP = PI / 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const R = (a = 0, b = 1) => a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const UPV = new V3(0, 1, 0), XV = new V3(1, 0, 0);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _a = new V3(), _b = new V3(), _c = new V3();

// ------------------------------------------------------------------ who's here (every one of them a grown adult)
const ORANGE = 0xa9552a, GREY = 0x8793a4, NAVY = 0x1c2536;
const GUARDS = [
  // the day room: the old hand, broad, cap on, a heavy moustache
  { at: [-4.7, -6.4, PI - 0.25], opts: { skin: 0xdcb292, hair: 0x2e2118, hairStyle: 1, beard: 0, scale: 1.04, muscle: 1.24, female: false, speed: 1 }, cap: true, tache: 'walrus', age: 0.6, mood: 0.8, fights: true },
  // the top of the stair: clean-shaven, cap on
  { at: [0.72, -11.1, -HP], base: 3.2, opts: { skin: 0x8a5a3a, hair: 0x14100e, hairStyle: 1, beard: 0, scale: 1.01, muscle: 1.1, female: false, speed: 1 }, cap: true, age: 0.2, mood: 0.5, fights: true },
  // the crash gate: lean, grey, bareheaded, a grey moustache
  { at: [10.2, -1.25, -HP], opts: { skin: 0xe6c2a6, hair: 0x8c8880, hairStyle: 5, beard: 0, scale: 1.02, muscle: 1.0, female: false, speed: 0.95 }, tache: 'horseshoe', age: 1, mood: 0.6 },
  // the SHU: the sergeant, hair pinned up
  { at: [11.9, 10.15, -HP], opts: { skin: 0xc99672, hair: 0x2a1a12, hairStyle: 3, scale: 0.98, muscle: 0.95, female: true, speed: 1 }, age: 0.4, mood: 1, fights: true },
  // the chow hall: shaved head, black moustache
  { at: [-4.5, 5.9, -HP], opts: { skin: 0x5e3e28, hair: 0x100c0a, hairStyle: 1, beard: 0, scale: 1.0, muscle: 1.16, female: false, speed: 0.95 }, tache: 'chevron', age: 0.5, mood: 0.4 },
];
const PRISONERS = [
  // 102: big, shaved head, full beard. At the bars
  { cell: 102, way: 'grip', opts: { skin: 0xd8a684, hair: 0x3a2616, hairStyle: 1, beard: 2, scale: 1.05, muscle: 1.32, female: false, speed: 0.95 }, age: 0.6, mood: 1, scar: 1, fights: true },
  // 103: wiry, hair tied back. Up and down, up and down
  { cell: 103, way: 'pace', opts: { skin: 0x7a4e32, hair: 0x120e0c, hairStyle: 2, scale: 0.97, muscle: 0.9, female: true, speed: 1.05 }, age: 0.3, mood: 0.9 },
  // 105: an old lifer, long grey hair, a thermal under nothing. Stands and stares
  { cell: 105, way: 'stare', opts: { skin: 0xe2bfa4, hair: 0x9a958c, hairStyle: 13, beard: 3, scale: 1.0, muscle: 0.98, female: false, speed: 0.85 }, wear: 'thermal', age: 1, mood: 0.9 },
  // 201: short red hair, at the bars
  { cell: 201, way: 'grip', opts: { skin: 0xf0cdb6, hair: 0x7a3218, hairStyle: 4, scale: 0.96, muscle: 0.88, female: true, speed: 1 }, age: 0.5, mood: 1 },
  // 204: stocky, crew cut, goatee. Paces
  { cell: 204, way: 'pace', opts: { skin: 0xb87a50, hair: 0x15100d, hairStyle: 4, beard: 1, scale: 0.96, muscle: 1.18, female: false, speed: 1.05 }, age: 0.2, mood: 1, wear: 'thermal' },
  // S-1: the biggest man in the building, in SHU stripes, face at the hatch
  { cell: 'S-1', way: 'grip', opts: { skin: 0x4e3422, hair: null, hairStyle: 1, beard: 0, scale: 1.06, muscle: 1.36, female: false, speed: 0.9 }, wear: 'stripes', age: 0.6, mood: 1, scar: 2, fights: true },
  // S-3: tangled dark hair, stripes, can't keep still
  { cell: 'S-3', way: 'pace', opts: { skin: 0xd4a27e, hair: 0x2c211b, hairStyle: 5, scale: 0.98, muscle: 0.9, female: true, speed: 1 }, wear: 'stripes', age: 0.4, mood: 1 },
];

// ------------------------------------------------------------------ clothes
// The shirt's picture wraps the trunk: the middle of the chest at u 0.25, of the back at 0.75, y -0.3 to 0.3.
const TEX = {};
function shirtPic(kind) {
  if (TEX[kind]) return TEX[kind];
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), X = u => u * W, Y = y => (1 - (y + 0.3) / 0.6) * H, F = 0.25, B = 0.75, M = W;   // (about a metre round)
  let seed = kind.length * 91 + 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const hex = v => '#' + v.toString(16).padStart(6, '0'), base = { guard: GREY, orange: ORANGE, thermal: 0xbdb7a6, stripes: 0xd2cdc0 }[kind];
  g.fillStyle = hex(base); g.fillRect(0, 0, W, H);
  if (kind === 'stripes') { g.fillStyle = '#23242a'; for (let i = 0; i < 6; i++) g.fillRect(0, Y(0.27 - i * 0.1), W, H * 0.05 / 0.6); }
  const line = (pts, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
  const word = (t, x, y, w) => { g.save(); g.translate(x, y); g.scale(-1, 1); g.fillText(t, 0, 0, w); g.restore(); };   // (seen from outside, the picture runs right to left)
  const seam = pts => { line(pts, 'rgba(0,0,0,.34)', 2.4); line(pts.map(([x, y]) => [x + 2.5, y + 2.5]), 'rgba(255,255,255,.13)', 1.6); };
  const box = (x, y, w, h) => seam([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]);
  if (kind === 'thermal') for (let x = 0; x < W; x += 7) { g.fillStyle = 'rgba(60,50,30,.10)'; g.fillRect(x, 0, 2, H); }
  if (kind === 'guard') {
    // an open collar over a dark tee, the button band, two pockets with flaps, creases ironed down them
    g.fillStyle = '#14171d'; g.beginPath(); g.moveTo(X(F) - 34, Y(0.3)); g.lineTo(X(F), Y(0.225)); g.lineTo(X(F) + 34, Y(0.3)); g.fill();
    for (const m of [-1, 1]) { g.fillStyle = '#95a1b2'; g.beginPath(); g.moveTo(X(F) + m * 30, Y(0.3)); g.lineTo(X(F) + m * 3, Y(0.222)); g.lineTo(X(F) + m * 52, Y(0.216)); g.lineTo(X(F) + m * 88, Y(0.3)); g.fill(); line([[X(F) + m * 3, Y(0.222)], [X(F) + m * 52, Y(0.216)], [X(F) + m * 88, Y(0.3)]], 'rgba(0,0,0,.4)', 2.5); }
    for (const m of [-1, 1]) line([[X(F) + m * 13, Y(0.22)], [X(F) + m * 13, Y(-0.3)]], 'rgba(0,0,0,.26)', 2);
    for (let y = 0.19; y > -0.28; y -= 0.075) { g.fillStyle = '#d9dde2'; g.beginPath(); g.arc(X(F), Y(y), 4, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(X(F) - 1.4, Y(y) - 1, 1, 2); g.fillRect(X(F) + 0.8, Y(y) - 1, 1, 2); }
    for (const m of [-1, 1]) { const x = X(F) + m * 84; box(x - 40, Y(0.1), 80, 96); g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(x - 40, Y(0.1), 80, 24); seam([[x - 42, Y(0.1)], [x - 42, Y(0.1) + 20], [x, Y(0.1) + 30], [x + 42, Y(0.1) + 20], [x + 42, Y(0.1)], [x - 42, Y(0.1)]]); g.fillStyle = '#d9dde2'; g.beginPath(); g.arc(x, Y(0.1) + 19, 4, 0, 7); g.fill(); line([[x, Y(0.06)], [x, Y(-0.29)]], 'rgba(255,255,255,.10)', 3); }
    // name tape over one pocket, and across the back
    g.fillStyle = '#10151f'; g.fillRect(X(F) + 84 - 39, Y(0.1) - 24, 78, 18); g.fillStyle = '#e8d48a'; g.font = 'bold 13px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; word('OFFICER', X(F) + 84, Y(0.1) - 14.5);
    g.fillStyle = '#131926'; g.font = 'bold 42px "Arial Black", Arial, sans-serif'; word('CORRECTIONS', X(B), Y(0.1), 300); g.font = 'bold 24px Arial, sans-serif'; word('GRAYMOOR STATE', X(B), Y(0.04), 250);
    seam([[X(B - 0.17), Y(0.19)], [X(B), Y(0.175)], [X(B + 0.17), Y(0.19)]]);
  } else {
    // a scrub top: a V at the neck with a wide band, one pocket, the stencil
    const v = kind === 'thermal' ? 0.035 : 0.11;
    if (kind !== 'thermal') { g.fillStyle = '#d8d2c4'; g.beginPath(); g.moveTo(X(F) - 62, Y(0.3)); g.lineTo(X(F), Y(0.3 - v + 0.01)); g.lineTo(X(F) + 62, Y(0.3)); g.fill(); }
    for (const o of [0, 11]) for (const m of [-1, 1]) line([[X(F) + m * (64 + o), Y(0.3)], [X(F), Y(0.3 - v) + o * 1.3]], 'rgba(0,0,0,.34)', 2.6);
    if (kind !== 'thermal') box(X(F) - 122, Y(0.08), 78, 88);
    const ink = kind === 'stripes' ? '#b32018' : kind === 'thermal' ? 'rgba(40,40,44,.75)' : 'rgba(18,16,16,.82)';
    g.save(); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 58px "Arial Narrow", Impact, sans-serif';
    if (kind === 'stripes') { g.fillStyle = '#d2cdc0'; g.fillRect(X(B) - 128, Y(0.135), 256, 118); g.fillStyle = ink; }
    word('GRAYMOOR', X(B), Y(0.1), 236); g.font = 'bold 44px "Arial Narrow", Impact, sans-serif'; word(kind === 'stripes' ? 'S.H.U.' : 'D.O.C.', X(B), Y(0.04), 200);
    g.font = 'bold 21px "Arial Narrow", Impact, sans-serif'; if (kind !== 'stripes') word('D.O.C.', X(F) - 82, Y(0.115), 90);
    // stencils wear: flecks of the cloth show through
    g.fillStyle = hex(base); for (let i = 0; i < 260; i++) { g.globalAlpha = r() * 0.7; g.fillRect(X(B) - 130 + r() * 260, Y(0.14) + r() * 120, 1 + r() * 3, 1 + r() * 2); } g.restore();
  }
  // folds, side seams, shadow under the arms; the sweat and dirt of a place with one laundry day a week
  g.save(); g.filter = 'blur(9px)';
  for (const m of [-1, 1]) for (const cc of [F, B]) { line([[X(cc + m * 0.2), Y(0.16)], [X(cc + m * 0.14), Y(0)], [X(cc + m * 0.1), Y(-0.18)]], 'rgba(0,0,0,.16)', 20); line([[X(cc + m * 0.16), Y(0.17)], [X(cc + m * 0.1), Y(0.02)], [X(cc + m * 0.07), Y(-0.16)]], 'rgba(255,255,255,.09)', 13); }
  for (let i = 0; i < 4; i++) { const p = []; for (let u = 0; u <= 1.001; u += 0.02) p.push([X(u), Y(-0.19 - i * 0.02 + 0.007 * Math.sin(u * 50 + i * 2))]); line(p, 'rgba(0,0,0,.13)', 6); }
  for (const cc of [0, 0.5, 1]) { g.fillStyle = kind === 'guard' ? 'rgba(0,0,0,.2)' : 'rgba(30,18,6,.26)'; g.beginPath(); g.ellipse(X(cc), Y(0.2), 44, 62, 0, 0, 7); g.fill(); }
  if (kind !== 'guard') for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(40,28,14,${0.05 + r() * 0.1})`; g.beginPath(); g.ellipse(r() * W, r() * H, 12 + r() * 50, 8 + r() * 30, r() * 3, 0, 7); g.fill(); }
  g.restore();
  for (const u of [0, 0.5, 1]) seam([[X(u), Y(0.24)], [X(u), Y(-0.3)]]);
  for (let i = 0; i < 26000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.045)'; g.fillRect(r() * W, r() * H, 1, 2); }   // the weave
  g.fillStyle = hex(base); g.fillRect(0, 0, W, 4); g.fillRect(0, H - 4, W, 4);   // (the trunk's caps sample these rows)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 3, 0.5); t.anisotropy = 4; return TEX[kind] = t;
}
// striped sleeves and trousers: hoops round the limb
function hoops() {
  if (TEX.hoops) return TEX.hoops;
  const c = document.createElement('canvas'); c.width = 32; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#d2cdc0'; g.fillRect(0, 0, 32, 128); g.fillStyle = '#23242a'; for (let i = 0; i < 3; i++) g.fillRect(0, 10 + i * 43, 32, 21);
  for (let i = 0; i < 500; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.07)'; g.fillRect(Math.random() * 32, Math.random() * 128, 1, 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return TEX.hoops = t;
}
// Faces: the game's own, hardened. mood 0..1: how much of a scowl (the angry brow and narrowed eyes over a
// shut, turned-down mouth); age 0..1: lines; scar: 1 through an eyebrow, 2 down a cheek.
// Nobody's handing out make-up in here: the game's women come with lipstick, liner and lashes, so theirs is
// a bare mouth a shade off their skin, and plain eyes (the men's, without the paint) laid over the made-up ones.
const bareLips = c => { const f = (s, t) => Math.round(((c >> s & 255) * 0.64 + t * 0.36) * 0.88); return f(16, 158) << 16 | f(8, 84) << 8 | f(0, 82); };
const PLAIN = new WeakMap();   // [mem] (lives as long as the made-up face it was painted from)
function plainFace(d, expr, bruise = 0) {
  const T = faceTex(d.skin, d.hair, expr, bruise, d.fem, d.scalp, d.edge); if (!d.fem || expr === 'dead' || expr === 'skeleton' || expr === 'scorched' || !T.image?.getContext) return T;
  if (PLAIN.has(T)) return PLAIN.get(T);
  const M = faceTex(d.skin, d.hair, expr, bruise, 0, d.scalp, d.edge).image, c = document.createElement('canvas'), e = document.createElement('canvas'), fs = T.image.width / 256; c.width = e.width = M.width; c.height = e.height = M.height;
  const q = e.getContext('2d'); q.drawImage(M, 0, 0); q.globalCompositeOperation = 'destination-in'; q.scale(fs, fs); q.filter = `blur(${0.9 * fs}px)`; q.beginPath(); for (const m of [-1, 1]) { q.moveTo(64 + m * 14 + 12, 56.6); q.ellipse(64 + m * 14, 56.6, 12, 7, 0, 0, 7); } q.fill();
  const g = c.getContext('2d'); g.drawImage(T.image, 0, 0); g.globalAlpha = 0.9; g.drawImage(e, 0, 0);
  const t = T.clone(); t.image = c; t.source = new THREE.Source(c); t.needsUpdate = true; PLAIN.set(T, t); T.addEventListener('dispose', () => t.dispose()); return t;   // [mem] and leaves the card with it
}
function hardFace(d, o) {
  const N = plainFace(d, 'neutral'), G = plainFace(d, 'angry');
  const n = N.image, fs = n.width / 256, c = document.createElement('canvas'); c.width = n.width; c.height = n.height;
  const g = c.getContext('2d'), cx = 64; g.drawImage(G.image, 0, 0); 
  // the calm face's mouth (feathered in), and its skin and everything round the back
  const p = document.createElement('canvas'); p.width = c.width; p.height = c.height; const q = p.getContext('2d'); q.drawImage(n, 0, 0); q.globalCompositeOperation = 'destination-in'; q.scale(fs, fs); q.filter = `blur(${1.6 * fs}px)`; q.fillStyle = '#000'; q.beginPath(); q.ellipse(cx, 88, 20, 11, 0, 0, 7); q.fill(); g.drawImage(p, 0, 0);
  g.scale(fs, fs); g.lineCap = 'round';
  const ln = (pts, a, w, col = '50,20,12', blur = 0.5) => { g.save(); g.filter = `blur(${blur * fs}px)`; g.strokeStyle = `rgba(${col},${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(...pts[0]); if (pts.length === 3) g.quadraticCurveTo(...pts[1], ...pts[2]); else g.lineTo(...pts[1]); g.stroke(); g.restore(); };
  const k = o.mood ?? 1, age = o.age ?? 0;
  for (const m of [-1, 1]) {
    ln([[cx + m * 2.6, 46], [cx + m * 2.2, 50], [cx + m * 3.4, 54]], 0.5 * k, 1.1);                             // furrows between the brows
    ln([[cx + m * 9.5, 85.9], [cx + m * 12.4, 87], [cx + m * 13.6, 90.5]], 0.55 * k, 1.2);                          // mouth turned down at the corners
    ln([[cx + m * 8.5, 74], [cx + m * 14.5, 80], [cx + m * 14.5, 89]], 0.13 + 0.16 * k + 0.2 * age, 1.6, '60,26,16', 0.9);   // nose to mouth
    ln([[cx + m * 21, 63.5], [cx + m * 14, 66.5], [cx + m * 8, 64]], 0.16 + 0.3 * age, 1.6, '70,30,30', 0.9);        // bags under the eyes
    g.save(); g.filter = `blur(${2.2 * fs}px)`; g.fillStyle = `rgba(40,16,12,${0.22 * k})`; g.beginPath(); g.ellipse(cx + m * 13, 53, 9, 3.6, m * 0.25, 0, 7); g.fill(); g.fillStyle = `rgba(50,24,16,${0.1 + 0.12 * age})`; g.beginPath(); g.ellipse(cx + m * 25, 80, 5, 12, m * 0.35, 0, 7); g.fill(); g.restore();   // brow shadow, hollow cheeks
    if (age > 0.35) for (let i = 0; i < 3; i++) ln([[cx + m * 24.5, 56.5 + i * 1.6], [cx + m * (30), 54 + i * 4]], 0.28 * age, 0.6, '60,26,16', 0.3);
  }
  ln([[cx - 5, 93.4], [cx, 92.2], [cx + 5, 93.4]], 0.3 * k, 1.4);   // the lower lip pushed up
  if (age > 0.3) for (let i = 0; i < 3; i++) ln([[cx - 17 + i * 2, 38 - i * 4.2], [cx, 35.6 - i * 4.2], [cx + 17 - i * 2, 38 - i * 4.2]], 0.3 * age, 0.8, '60,26,16', 0.35);
  if (o.scar === 1) { ln([[cx + 18, 38], [cx + 14.5, 47], [cx + 13.5, 52]], 0.75, 1.5, '214,150,136', 0.25); ln([[cx + 17.2, 38], [cx + 13.8, 47], [cx + 12.8, 52]], 0.4, 0.5, '90,30,24', 0.2); }
  if (o.scar === 2) { ln([[cx - 25, 66], [cx - 19, 76], [cx - 17.5, 86]], 0.6, 1.6, '150,96,80', 0.25); ln([[cx - 25.8, 66], [cx - 19.8, 76], [cx - 18.3, 86]], 0.5, 0.5, '40,14,10', 0.2); }
  const t = N.clone(); t.image = c; t.source = new THREE.Source(c); t.needsUpdate = true; return t;
}
// The guards' kit, as one shape for the trunk (duty belt and what hangs off it, badge, radio mic, epaulettes) and
// one for the head (a peaked cap), in the prop pictures, so a guard costs two more draws than anyone else.
const KITS = {}; let KMAT = null;
const _ray = new THREE.Raycaster();
function fitRound(T, ys, n = 40) {
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), list = [new THREE.Mesh(T.geometry, mat)];
  for (const c of T.children) if (c.isMesh && !c.material.transparent && c.geometry.attributes.position?.count) { const m = new THREE.Mesh(c.geometry, mat); m.position.copy(c.position); m.quaternion.copy(c.quaternion); m.scale.copy(c.scale); m.updateMatrixWorld(true); list.push(m); }
  const out = [];
  for (let i = 0; i < n; i++) { const a = i / n * PI * 2; let r = 0; for (const y of ys) { _ray.set(_a.set(Math.sin(a), y, Math.cos(a)), _b.set(-Math.sin(a), 0, -Math.cos(a))); const h = _ray.intersectObjects(list, false)[0]; if (h && h.distance < 1) r = Math.max(r, 1 - h.distance); } out.push(r || 0.15); }
  mat.dispose(); return out;
}
function chestAt(T) {
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), m = new THREE.Mesh(T.geometry, mat);
  return (x, y) => { _ray.set(_a.set(x, y, 1), _b.set(0, 0, -1)); const h = _ray.intersectObject(m, false)[0]; return h ? 1 - h.distance : 0.1; };
}
function kit(T, sex) {
  if (KITS[sex]) return KITS[sex];
  const b = new PB(), BL = 0x121317, by = -0.262;
  // a wide belt, cut to fit: how far out the trunk and the seat of the trousers come at belt height, all the way round
  const rad = fitRound(T, [by - 0.027, by - 0.012, by + 0.005, by + 0.027]), NR = rad.length, rAt = a => { const f = ((a / (PI * 2)) % 1 + 1) % 1 * NR, i = Math.floor(f), k = f - i; return rad[i % NR] * (1 - k) + rad[(i + 1) % NR] * k; };
  const pt = (a, o) => { const r = rAt(a) + o; return [Math.sin(a) * r, Math.cos(a) * r]; }, face = a => { const p = pt(a - 0.04, 0), q = pt(a + 0.04, 0); return Math.atan2(-(q[1] - p[1]), q[0] - p[0]); };
  { const P = [], N = [], U = []; const at = (i, y, o) => { const a = i / NR * PI * 2, [x, z] = pt(a, o), f = face(a); return [x, y, z, Math.sin(f), Math.cos(f)]; };
    for (let i = 0; i < NR; i++) for (const [y0, o0, y1, o1, up] of [[by - 0.027, 0.006, by + 0.027, 0.006, 0], [by + 0.027, 0.006, by + 0.027, -0.004, 1], [by - 0.027, -0.004, by - 0.027, 0.006, -1]]) for (const [j, y, o] of [[i, y0, o0], [i + 1, y0, o0], [i + 1, y1, o1], [i, y0, o0], [i + 1, y1, o1], [i, y1, o1]]) { const v = at(j, y, o); P.push(v[0], v[1], v[2]); if (up) N.push(0, up, 0); else N.push(v[3], 0, v[4]); U.push(j / NR, y === by - 0.027 ? 0 : 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); b.add(g, 'vinyl', BL); }
  const on = (a, f) => { const [x, z] = pt(a, 0.014); f(x, z, face(a)); }, bz = rAt(0) + 0.006;   // a place on the belt, a = 0 in front
  b.box('steel', 0xc8ccd0, 0.05, 0.05, 0.012, { y: by, z: bz + 0.005, b: 0.003 }); b.box('vinyl', BL, 0.03, 0.03, 0.014, { y: by, z: bz + 0.006, b: 0.002 });   // the buckle
  for (const a of [0.74, -0.74]) on(a, (x, z, ry) => { b.box('vinyl', BL, 0.052, 0.075, 0.026, { x, y: by - 0.012, z, ry, b: 0.005 }); b.box('steel', 0xb8bcc0, 0.008, 0.008, 0.004, { x: x + Math.sin(ry) * 0.014, y: by - 0.02, z: z + Math.cos(ry) * 0.014, ry, b: 0 }); });
  on(2.72, (x, z, ry) => b.box('vinyl', BL, 0.065, 0.085, 0.034, { x, y: by - 0.012, z, ry, b: 0.008 }));   // cuffs
  on(-2.68, (x, z, ry) => { b.box('plastic', 0x1a1c20, 0.052, 0.11, 0.032, { x, y: by + 0.012, z, ry, b: 0.006 }); b.cyl('rubber', 0x101010, 0.007, 0.07, { x: x + 0.012, y: by + 0.06, z, seg: 6 }); });   // the radio
  on(-2.2, (x, z) => { b.cyl('plastic', 0x0e0e10, 0.0145, 0.42, { x: x * 1.04, y: by - 0.36, z: z * 1.1, seg: 8 }); b.torus('steel', 0x9aa0a4, 0.02, 0.004, { x: x * 1.04, y: by - 0.01, z: z * 1.1, rx: HP, rs: 4, ts: 10 }); });   // the baton, hung in its ring
  on(2.2, (x, z) => { b.torus('steel', 0xc0b070, 0.022, 0.0025, { x: x * 1.03, y: by - 0.06, z, ry: HP, rs: 4, ts: 12 }); for (let i = 0; i < 4; i++) b.box('steel', [0xc8b060, 0xb8bcc0][i % 2], 0.004, 0.05, 0.011, { x: x * 1.03 + (i - 1.5) * 0.005, y: by - 0.1, z: z + (i - 1.5) * 0.009, rx: (i - 1.5) * 0.2, b: 0 }); });   // a ring of keys
  // the badge over the left pocket: a seven-pointed star on a shield, and the mic clipped to the right shoulder
  const chest = chestAt(T), zb = chest(0.083, 0.135) + 0.002, zm = chest(-0.115, 0.215) + 0.008, tb = Math.atan2(chest(0.083, 0.118) - chest(0.083, 0.152), 0.034), yb = Math.atan2(chest(0.068, 0.135) - chest(0.098, 0.135), 0.03);   // (how far out the chest is there, and which way it slopes)
  const star = []; for (let i = 0; i < 14; i++) { const a = i * PI / 7, q = i % 2 ? 0.013 : 0.023; star.push([Math.sin(a) * q, Math.cos(a) * q]); }
  b.ext('steel', 0xe8c050, star, 0.005, { x: 0.083, y: 0.135, z: zb, rx: -tb, ry: yb }); b.cyl('steel', 0xf4dc8a, 0.0085, 0.004, { x: 0.083, y: 0.135, z: zb + 0.004, rx: HP - tb, c: true, seg: 12 });
  b.box('plastic', 0x1a1c20, 0.036, 0.052, 0.022, { x: -0.115, y: 0.215, z: zm, rx: -0.15, rz: -0.15, b: 0.005 });
  b.tube('rubber', 0x141414, [[-0.115, 0.19, zm + 0.004], [-0.128, 0.11, chest(-0.128, 0.11) + 0.006], [-0.135, 0.03, chest(-0.135, 0.03) + 0.007], [-0.14, -0.08, chest(-0.14, -0.08) + 0.008], [-0.172, -0.2, 0.055], [-0.17, -0.25, -0.05]], 0.0035, { seg: 4, n: 14 });
  for (const s of [-1, 1]) { b.box('fabric', NAVY, 0.1, 0.008, 0.044, { x: s * 0.135, y: 0.287, z: 0, rz: -s * 0.3, b: 0.002 }); b.cyl('steel', 0xe8c050, 0.005, 0.004, { x: s * 0.1, y: 0.301, z: 0, seg: 8 }); }
  // the cap
  const h = new PB(), CN = 0x1c2536, tilt = { rx: -0.13 };
  h.lathe('fabric', CN, [[0.1, 0.05], [0.123, 0.05], [0.126, 0.082], [0.148, 0.116], [0.15, 0.124], [0.138, 0.134], [0.06, 0.143], [0, 0.144]], { seg: 26, ...tilt, sz: 1.06 });
  h.lathe('vinyl', 0x0c0d10, [[0.1242, 0.052], [0.1268, 0.052], [0.1282, 0.074], [0.124, 0.074]], { seg: 26, ...tilt, sz: 1.06 });
  const peak = [], n = 12; for (let i = 0; i <= n; i++) { const a = -1.08 + 2.16 * i / n; peak.push([Math.sin(a) * 0.118, Math.cos(a) * 0.126]); } for (let i = n; i >= 0; i--) { const a = -1.08 + 2.16 * i / n, e = Math.cos(a * 1.36); peak.push([Math.sin(a) * (0.122 + 0.02 * e), Math.cos(a) * (0.13) + 0.056 * Math.max(0, e)]); }
  h.ext('vinyl', 0x0c0d10, peak, 0.004, { rx: HP + 0.2, y: 0.079, z: 0.012 });
  h.ext('steel', 0xe8c050, star.map(([x, y]) => [x * 0.85, y * 0.85]), 0.004, { y: 0.083, z: 0.152, rx: 0.1 });
  h.rod('steel', 0xd8b048, 0.003, 0.17, { y: 0.058, z: 0.134, seg: 5 });
  KMAT ??= new THREE.MeshLambertMaterial({ map: propAtlas().map, vertexColors: true });
  return KITS[sex] = { belt: b.done(), cap: h.done() };
}
// Moustaches: a bank of hair on the lip, thick in the middle of each side, parted under the nose, its lower
// edge a little ragged. Made in the head's own frame and joined to the haircut, so it's no extra draw.
const TACHES = { walrus: { w: 0.043, top: -0.0365, bot: -0.0575, droop: 0.012, t: 0.0115 }, chevron: { w: 0.034, top: -0.0385, bot: -0.0535, droop: 0.0075, t: 0.0065 }, horseshoe: { w: 0.037, top: -0.038, bot: -0.054, droop: 0.011, t: 0.0075, tails: true } };
const TCACHE = new Map();
function withTache(geo, kind) { const k = kind + geo.uuid; if (!TCACHE.has(k)) TCACHE.set(k, makeTache(geo, kind)); return TCACHE.get(k); }
function makeTache(geo, kind) {
  const o = TACHES[kind], P = [], N = [], U = [], C = [], I = [], on = (x, y) => 0.003 + 0.112 * Math.sqrt(Math.max(0.05, 1 - (x * x + y * y) / 0.01323));
  const h = i => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
  const sheet = (nu, nv, f) => { const b = P.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const [x, y, out, u, v, k] = f(i, j); P.push(x, y, on(x, y) + out); U.push(u, v); C.push(k, k, k); N.push(0, 0, 1); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = b + i * (nv + 1) + j, c = a + nv + 1; I.push(a, a + 1, c, c, a + 1, c + 1); } };
  const nu = 64, nv = 8;
  sheet(nu, nv, (i, j) => {
    const t = i / nu * 2 - 1, a = Math.abs(t), s = j / nv, x0 = t * o.w, end = Math.sqrt(Math.max(0, 1 - a ** 4)), q = h(i), q2 = h(i + 91);
    const mid = a ** 1.7 * -o.droop, part = 0.0022 * Math.exp(-((a / 0.09) ** 2));
    const top = o.top + mid - part - (1 - end) * 0.004 - 0.0006 * q, bot = Math.min(top - 0.001, o.bot + mid + part * 1.4 + (1 - end) * 0.006 - (0.0018 * q + 0.001 * q2) * end);
    const prof = Math.sin(Math.PI * Math.min(1, 0.06 + s * 0.97)) ** 0.62, fan = t * 0.004 * s;
    return [x0 + fan, top + (bot - top) * s, -0.0025 + (o.t * prof * (0.35 + 0.65 * end) * (1 - 0.35 * Math.exp(-((a / 0.12) ** 2))) + 0.0013 * (q - 0.5)) , t * 1.4, 0.1 + s * 0.3, (0.62 + 0.38 * prof) * (0.8 + 0.3 * q)];
  });
  if (o.tails) for (const m of [-1, 1]) sheet(8, 12, (i, j) => {   // and down either side of the mouth
    const t = i / 8 * 2 - 1, s = j / 12, q = h(i + 7 + m * 13), y = o.top - o.droop * 0.75 - s * (0.036 - 0.004 * q), x = m * (o.w * 0.94 + 0.004 * Math.sin(s * 2.4)) + t * 0.0068 * (1 - 0.35 * s);
    return [x, y, -0.0025 + o.t * 0.8 * Math.sqrt(Math.max(0, 1 - t * t)) * Math.sin(Math.PI * Math.min(1, 0.12 + s * 0.86)) ** 0.5 + 0.001 * (q - 0.5), t * 0.2, s, 0.72 + 0.3 * q];
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); g.computeVertexNormals(); const N2 = g.attributes.normal.array;
  const A = geo.attributes, n = A.position.count, out = new THREE.BufferGeometry(), cs = A.color?.itemSize ?? 3;
  const join = (a, b, k) => { const r = new Float32Array(n * k + b.length); for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) r[i * k + c] = a ? a.getComponent(i, c) : 1; r.set(b, n * k); return new THREE.BufferAttribute(r, k); };
  out.setAttribute('position', join(A.position, P, 3)); out.setAttribute('normal', join(A.normal, N2, 3)); out.setAttribute('uv', join(A.uv, U, 2));
  const C2 = []; for (let i = 0; i < C.length; i += 3) { C2.push(C[i], C[i], C[i]); if (cs === 4) C2.push(1); } out.setAttribute('color', join(A.color, C2, cs));
  const idx = geo.index ? Array.from(geo.index.array) : Array.from({ length: n }, (_, i) => i); for (const i of I) idx.push(i + n); out.setIndex(idx); out.userData = geo.userData; out.computeBoundingSphere(); return out;
}
// ------------------------------------------------------------------ a hand closed round a bar
// The open hand's fingers rolled round an upright bar in the palm.
const FISTS = {};
function fist(side, geo) {
  if (FISTS[side]) return FISTS[side];
  const g = noThumb(geo), P = g.attributes.position, m = side === 'l' ? 1 : -1, xc = 0.0245, y0 = 0.07;
  const mid = y => y < 0.09 ? 0 : y < 0.135 ? (y - 0.09) / 0.045 * 0.0185 : 0.0185 + (y - 0.135) * 0.2;   // (they're a little curled already)
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) * m, y = P.getY(i), z = P.getZ(i);
    if (y < y0) continue;
    const r = xc - (x - mid(y)), a = (y - y0) / 0.0245;
    P.setXYZ(i, m * (xc - r * Math.cos(a)), y0 + r * Math.sin(a), z);
  }
  g.computeVertexNormals(); return FISTS[side] = withThumb(g, m);
}
// The hand's thumb is the last piece of its shape: off it comes, and a bent one goes on, from the heel of the
// hand, round the near side of the bar and down over the first two fingertips.
function noThumb(geo) {
  const c = new THREE.CapsuleGeometry(0.0105, 0.035, 3, 6), n = geo.attributes.position.count - c.attributes.position.count, q = geo.index.count - c.index.count, g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) { const a = geo.attributes[k]; g.setAttribute(k, new THREE.Float32BufferAttribute(a.array.slice(0, n * a.itemSize), a.itemSize)); }
  g.setIndex(Array.from(geo.index.array.slice(0, q))); return g;
}
const THUMB = [[-0.002, 0.016, -0.022, 0.0135], [0.008, 0.026, -0.03, 0.0128], [0.024, 0.04, -0.031, 0.0115], [0.044, 0.046, -0.026, 0.0108], [0.0595, 0.058, -0.019, 0.0103], [0.063, 0.074, -0.012, 0.0094]];
function withThumb(g, m) {
  const C = new THREE.CatmullRomCurve3(THUMB.map(t => new THREE.Vector3(t[0] * m, t[1], t[2]))), NS = 12, NR = 8, F = C.computeFrenetFrames(NS, false);
  const pos = [...g.attributes.position.array], nor = [...g.attributes.normal.array], uv = [...g.attributes.uv.array], idx = [...g.index.array], b0 = pos.length / 3, c = new THREE.Vector3(), v = new THREE.Vector3();
  const ring = (u, rad, tilt, out = 0) => { C.getPoint(u, c); const i = Math.round(u * NS), N = F.normals[i], B = F.binormals[i], T = F.tangents[i]; c.addScaledVector(T, out);
    for (let j = 0; j < NR; j++) { const a = j / NR * PI * 2; v.set(0, 0, 0).addScaledVector(N, Math.cos(a)).addScaledVector(B, Math.sin(a)); pos.push(c.x + v.x * rad, c.y + v.y * rad, c.z + v.z * rad); v.multiplyScalar(1 - tilt).addScaledVector(T, tilt).normalize(); nor.push(v.x, v.y, v.z); uv.push(0.5, 0.5); } };
  const rad = u => { const q = u * (THUMB.length - 1), i = Math.min(THUMB.length - 2, Math.floor(q)), k = q - i; return THUMB[i][3] * (1 - k) + THUMB[i + 1][3] * k; };
  for (let i = 0; i <= NS; i++) ring(i / NS, rad(i / NS), 0);
  const R1 = rad(1); for (const a of [0.45, 0.9, 1.3, 1.56]) ring(1, R1 * Math.cos(a), Math.sin(a), R1 * Math.sin(a));   // the rounded end
  const rows = NS + 5; for (let i = 0; i < rows - 1; i++) for (let j = 0; j < NR; j++) { const a = b0 + i * NR + j, b = b0 + i * NR + (j + 1) % NR, e = a + NR, f = b + NR; idx.push(a, b, e, b, f, e); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); o.setIndex(idx); return o;
}

// ------------------------------------------------------------------ short sleeves
// The arm above the elbow is one piece. Here its top two thirds are sleeve, a little fuller than the arm and ending
// in a hem, and the rest is bare. One small picture carries both colours.
const SLEEVES = {}, SLEEVE_PICS = {};
function shortSleeve([r0, r1, bulge, at, L]) {
  const key = [r0, r1, bulge, at, L].map(v => v.toFixed(3)).join('_'); if (SLEEVES[key]) return SLEEVES[key];
  const rad = t => r0 + (r1 - r0) * t + bulge * Math.exp(-(((t - at) / 0.22) ** 2)), pts = [], V = [], E = 0.66, put = (r, y, v) => { pts.push(new THREE.Vector2(Math.max(1e-4, r), y)); V.push(v); };
  const full = t => rad(t) * 1.03 + 0.002 + 0.004 * (t / E) ** 2;
  for (let i = 0; i <= 5; i++) { const a = -HP + i / 5 * HP; put(Math.cos(a) * full(0), -L / 2 + Math.sin(a) * full(0), 0.25 * i / 5); }
  for (let i = 1; i <= 6; i++) put(full(E * i / 6), -L / 2 + E * L * i / 6, 0.25 + 0.45 * i / 6);
  const e = full(E), y = -L / 2 + E * L; put(e + 0.0012, y + 0.002, 0.71); put(e - 0.001, y + 0.0045, 0.715); put(rad(E) - 0.002, y + 0.001, 0.718);   // the hem, and back in under it
  put(rad(E) - 0.0015, y + 0.0015, 0.8); for (let i = 1; i <= 4; i++) { const t = E + (1 - E) * i / 4; put(rad(t), -L / 2 + t * L, 0.8 + 0.05 * i / 4); }
  for (let i = 1; i <= 5; i++) { const a = i / 5 * HP; put(Math.cos(a) * r1, L / 2 + Math.sin(a) * r1, 0.85 + 0.1 * i / 5); }
  const g = new THREE.LatheGeometry(pts, 14), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, V[i % pts.length]); return SLEEVES[key] = g;
}
function sleevePic(map, cloth, skin) {
  const key = map.uuid + cloth + '_' + skin; if (SLEEVE_PICS[key]) return SLEEVE_PICS[key];
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'), hex = h => '#' + h.toString(16).padStart(6, '0');
  g.drawImage(map.image, 0, 0, 64, 128); g.globalCompositeOperation = 'multiply'; g.fillStyle = hex(cloth); g.fillRect(0, 0, 64, 128); g.globalCompositeOperation = 'source-over';
  const at = v => map.flipY ? 128 * (1 - v) : 128 * v, y0 = at(0.76), y1 = at(1.02); g.fillStyle = hex(skin); g.fillRect(0, Math.min(y0, y1), 64, Math.abs(y1 - y0));
  const t = new THREE.CanvasTexture(c); t.colorSpace = map.colorSpace; t.flipY = map.flipY; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return SLEEVE_PICS[key] = t;
}
// ------------------------------------------------------------------ hair that hangs
// A ponytail, a plait, or hair worn long: it hangs from where it's tied (or from below the ears) whichever way the
// head's tipped, swings a little, and lies against the neck and back rather than going through them.
const HANG = { f0: 'fall', f1: 'fall', f2: [0, 0.05, -0.12, 15], f5: 'fall', f6: [0, 0.02, -0.12, 29], f8: 'fall', f9: [0, 0.105, -0.075, 15], m13: 'fall' };
const OWNED = [];   // (made for one person: let go of when the place is next filled)
const DOWN = new THREE.Vector3(0, -1, 0), _g = new THREE.Vector3(), _hq = new THREE.Quaternion(), _hr = new THREE.Quaternion(), _p = new THREE.Vector3(), _n = new THREE.Vector3(), _o = new THREE.Vector3(), _h1 = new THREE.Vector3(), _h2 = new THREE.Vector3(), _s1 = new THREE.Vector3();
function offBody(v, r) {   // out of the head (a ball), the neck and the back (two sausages): head space
  const L = v.length(), R0 = 0.121 + r; if (L < R0) v.multiplyScalar(R0 / (L || 1));
  for (const [a, b, rad] of [[null, _h1, 0.05], [_h1, _h2, 0.115]]) {
    _s1.copy(b); if (a) _s1.sub(a); const t = clamp(a ? _o.copy(v).sub(a).dot(_s1) / _s1.lengthSq() : v.dot(_s1) / _s1.lengthSq(), 0, 1); _s1.multiplyScalar(t); if (a) _s1.add(a);
    _o.copy(v).sub(_s1); const l = _o.length(), k = rad * (a ? Math.min(1, 0.55 + t * 1.5) : 1) + r; if (l < k) v.addScaledVector(_o, (k - l) / (l || 1));
  }
}
function swing(d, r, dt) {
  const m = d.hairMesh, kind = HANG[(d.female ? 'f' : 'm') + d.cut]; if (!m || !kind || !m.visible || !d.alive) return;
  let H = r.hang; if (!H) { const g = m.geometry.clone(); H = r.hang = { g, P: Float32Array.from(g.attributes.position.array), N: Float32Array.from(g.attributes.normal.array), dir: new THREE.Vector3(0, -1, 0), last: new THREE.Vector3(0, 9, 0) }; g.userData = m.geometry.userData; g.computeBoundingSphere(); g.boundingSphere.radius *= 1.6; m.geometry = g; OWNED.push(g); }
  if (m.geometry !== H.g) return;   // (something's happened to it)
  const hp = d.p.head, k = dt > 0 ? Math.min(1, dt * 7) : 1; _g.copy(DOWN); if (dt > 0) _g.addScaledVector(_p.copy(hp.pos).sub(hp.prev), -clamp(6, 0, 6)); H.dir.lerp(_g, k).normalize();
  _hq.copy(d.headMesh.quaternion).invert(); _g.copy(H.dir).applyQuaternion(_hq);
  const s = d.s, to = (p, o) => o.copy(p.pos).sub(d.headMesh.position).divideScalar(s).applyQuaternion(_hq); to(d.p.neck, _h1); to(d.p.pelvis, _h2);
  if (H.last.distanceToSquared(_g) < 4e-5) return; H.last.copy(_g);
  if (_g.y > 0.2) _g.y = 0.2; _hr.setFromUnitVectors(DOWN, _g.normalize());
  const P = H.g.attributes.position, N = H.g.attributes.normal, n = P.count;
  const bend = (i, px, py, pz, w) => { _p.set(H.P[i * 3] - px, H.P[i * 3 + 1] - py, H.P[i * 3 + 2] - pz); const L = _p.length(); _o.copy(_p).applyQuaternion(_hr); _p.lerp(_o, w).setLength(L); _p.x += px; _p.y += py; _p.z += pz; _n.set(H.N[i * 3], H.N[i * 3 + 1], H.N[i * 3 + 2]); _o.copy(_n).applyQuaternion(_hr); _n.lerp(_o, w).normalize(); };
  if (kind === 'fall') for (let i = 0; i < n; i++) {
    const y = H.P[i * 3 + 1], z = H.P[i * 3 + 2]; if (y > -0.03 || z > 0.07) continue; const w = Math.min(1, (-0.03 - y) / 0.11); bend(i, H.P[i * 3] * 0.9, -0.03, z * 0.9, w * 0.92); offBody(_p, 0.006 * w); P.setXYZ(i, _p.x, _p.y, _p.z); N.setXYZ(i, _n.x, _n.y, _n.z);
  } else {
    const [px, py, pz, rows] = kind, b0 = n - rows * 11; const c = new THREE.Vector3(), c2 = new THREE.Vector3();
    for (let j = 0; j < rows; j++) {
      c.set(0, 0, 0); for (let i = 0; i < 10; i++) { const q = (b0 + j * 11 + i) * 3; c.x += H.P[q] / 10; c.y += H.P[q + 1] / 10; c.z += H.P[q + 2] / 10; }
      const w = Math.min(1, Math.hypot(c.x - px, c.y - py, c.z - pz) / 0.055); _p.set(c.x - px, c.y - py, c.z - pz); const L = _p.length(); _o.copy(_p).applyQuaternion(_hr); if (L > 1e-5) _p.lerp(_o, w).setLength(L); _p.x += px; _p.y += py; _p.z += pz; c2.copy(_p); if (w > 0.5) offBody(c2, 0.016);
      for (let i = 0; i < 11; i++) { const v = b0 + j * 11 + i; _p.set(H.P[v * 3] - c.x, H.P[v * 3 + 1] - c.y, H.P[v * 3 + 2] - c.z); _o.copy(_p).applyQuaternion(_hr); _p.lerp(_o, w).setLength(_o.length()); _n.set(H.N[v * 3], H.N[v * 3 + 1], H.N[v * 3 + 2]); _o.copy(_n).applyQuaternion(_hr); _n.lerp(_o, w).normalize(); P.setXYZ(v, c2.x + _p.x, c2.y + _p.y, c2.z + _p.z); N.setXYZ(v, _n.x, _n.y, _n.z); }
    }
  }
  P.needsUpdate = N.needsUpdate = true;
}

// ------------------------------------------------------------------ the people
export class PrisonFolk {
  constructor(block) { this.block = block; this.frames = 0; this.life = new Life(this); }
  attach(io) { this.io = io; this.big = null; this.stills?.clear(); for (const g of OWNED) g.dispose(); OWNED.length = 0; }
  door(name) { return this.block.doors.find(d => d.name === name); }
  list() {
    const out = [], extra = this.life.list();   // (what's going on today: prison_life.js)
    for (const g of GUARDS) out.push({ role: 'guard', at: g.at, base: g.base, female: g.opts.female, opts: { shoe: 4, ...g.opts, shirt: GREY, pants: NAVY }, dress: (d, f) => this.dress(d, f, g, 'guard') });
    for (const p of PRISONERS) {
      const dr = this.door(p.cell); if (!dr) continue;
      const sh = dr.kind === 'shu', x = sh ? dr.x : dr.x0 + 1.1, z = sh ? dr.zf + 0.45 : dr.zf - 0.55, wear = p.wear ?? 'orange', w = this.life.cell[p.cell]?.place;
      out.push({ role: 'prisoner', at: w ? [w.x, w.z, w.yaw] : [x, z, sh ? PI : 0], base: dr.y || undefined, female: p.opts.female,
        opts: { shoe: 2, ...p.opts, shirt: wear === 'orange' ? ORANGE : wear === 'thermal' ? 0xbdb7a6 : 0xffffff, pants: wear === 'stripes' ? 0xffffff : ORANGE }, dress: (d, f) => { this.dress(d, f, p, wear, dr); const a = this.life.cell[p.cell]; if (a) this.life.join(d, d.pf, a); } });
    }
    for (const e of extra) out.push({ role: 'inmate', at: e.at, base: e.base || undefined, female: e.p.opts.female, opts: { shoe: 2, ...e.p.opts, shirt: e.wear === 'orange' ? ORANGE : 0xbdb7a6, pants: ORANGE },
      dress: (d, f) => { this.dress(d, f, e.p, e.wear); this.life.join(d, d.pf, e.who); f.calm = (d2, f2, me, dist, toYou, dt) => this.life.calm(d2, f2, d2.pf, me, dist, toYou, dt); } });
    return out;
  }
  dress(d, f, o, wear, door = null) {
    const T = d.torsoMesh, r = d.pf = { o, door, k: 0, T: {}, R0: d.R, gz: 0, gp: 0, look: 0, lookT: 0, t: R(0, 3), mode: null, hk: 0, calm: null, fix: null };
    d.R0 = d.R; d.R = { ...d.R };   // (R0: how they're really built, whatever they're up to)
    T.material.color.setHex(0xffffff); T.material.map = shirtPic(wear);   // (its picture carries its own colour)
    for (const c of T.children) if (c.isMesh && Math.abs(c.position.y + 0.262) < 0.01 && Math.abs(c.scale.x - 0.18) < 0.02) c.visible = false;   // their everyday belt: prison clothes haven't one, and the guards wear their own
    if (wear === 'stripes') for (const n of ['lUpperArm', 'rUpperArm', 'lThigh', 'rThigh', 'lShin', 'rShin']) { const m = d.bone[n]?.mesh?.material; if (m) m.map = hoops(); }
    if (d.female) d.fem = bareLips(d.skin);
    r.face = o.face ??= hardFace(d, o);   // (painted once: it's the same person every visit)
     d.headMesh.material.map = r.face;
    if (wear === 'guard') {
      const K = kit(T, d.female ? 'f' : 'm'), belt = new THREE.Mesh(K.belt, KMAT); belt.name = 'guardkit'; T.add(belt);
      if (o.cap) { r.cap = new THREE.Mesh(K.cap, KMAT); d.headMesh.add(r.cap); }
      if (o.tache && d.hairMesh) d.hairMesh.geometry = withTache(d.hairMesh.geometry, o.tache);
      d.bouncer = !!o.fights; d.brave = o.fights ? 1 : 0;
    }
    for (const n of ['lUpperArm', 'rUpperArm']) { const b = d.bone[n], m = b?.mesh; if (!m || !b.shape || !m.material.map?.image) continue; m.geometry = shortSleeve(b.shape); m.userData.two = [new THREE.Color(wear === 'stripes' ? 0x8c887f : m.material.color.getHex()), new THREE.Color(d.skin)]; m.material.map = sleevePic(m.material.map, m.material.color.getHex(), d.skin); m.material.color.setHex(0xffffff); }
    // how wide they are at the waist (for hands on hips)
    const P = T.geometry.attributes.position; let w = 0, dp = 0; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > -0.27 && y < -0.2) { w = Math.max(w, Math.abs(P.getX(i))); dp = Math.max(dp, P.getZ(i)); } }
    r.hip = [w * T.scale.x / d.s, dp * T.scale.z / d.s];
    f.calm = (d2, f2, me, dist, toYou, dt) => door ? this.prisoner(d2, f2, me, dist, toYou, dt) : this.guard(d2, f2, me, dist, toYou, dt);
    // Nerves. A gun only counts as pointed at them if they can see it (not through a wall), nor while the place is still
    // settling as you arrive. Behind bars they've seen it all: a shot makes them stop and stare, not cower, unless it's them it hits.
    let aim = 0, v = 0, skip = false;
    Object.defineProperty(f, 'aimT', { configurable: true, enumerable: true, get: () => aim, set: x => { if (x > 1 && ((r.age ?? 0) < 3 || this.io && this.wall(this.io.headPos(), d.p.head.pos))) { aim = 0; skip = true; } else aim = x > 1 ? x : Math.min(aim, x); } });
    Object.defineProperty(f, 'fear', { configurable: true, enumerable: true, get: () => v, set: x => { if (skip) { skip = false; if (!f.struck) return; } v = !door || r.out || f.struck || aim > 0 || !d.alive ? x : Math.min(x, 0.5); } });
    if (door) { r.home = { x: d.root.x, z: d.root.z }; r.way = o.way; r.mode = o.way === 'grip' ? 'bars' : o.way === 'pace' ? 'pace' : 'back'; r.until = R(3, 9); r.wait = R(1.2, 3.5); r.bar = null; }
  }
  // ---------------------------------------------------------------- getting about
  // stand exactly there (folk stop a third of a metre short of where they're going: close the rest)
  settle(d, x, z, dt) { const q = d.root, dx = x - q.x, dz = z - q.z, L = Math.hypot(dx, dz); if (L < 0.004) return true; const s = Math.min(L, dt * 0.45); q.x += dx / L * s; q.z += dz / L * s; return L < 0.06; }
  // walk to (x, z); true once there. Downstairs it finds its way round things
  go(d, r, x, z, speed, dt) {
    const me = d.p.pelvis.pos, L = Math.hypot(x - me.x, z - me.z);
    if (L < 0.42) { r.path = null; d.goal = null; return this.settle(d, x, z, dt); }
    if (!r.path || r.px !== x || r.pz !== z) { r.px = x; r.pz = z; r.pi = 0; r.stuck = 0; r.path = (d.base ?? 0) > 1.5 || L < 1.2 ? [{ x, z }] : this.io.navPath(me.x, me.z, x, z) ?? [{ x, z }]; }
    const wp = r.path[r.pi], dd = Math.hypot(wp.x - me.x, wp.z - me.z);
    if (dd < 0.45 && r.pi < r.path.length - 1) { r.pi++; return false; }
    d.goal = wp; d.goalSpeed = speed; r.stuck += dt; if (r.stuck > 14) { r.path = null; r.stuck = 0; return true; }   // (gave up)
    return false;
  }
  // ---------------------------------------------------------------- guards
  guard(d, f, me, dist, toYou, dt) {
    const r = d.pf, h = f.home; r.t -= dt; d.pose = null;
    if (!this.go(d, r, h.x, h.z, 0.75, dt)) { r.fix = null; r.look = 0; return; }
    const same = Math.abs(this.io.headPos().y - 1.6 - (d.base ?? 0)) < 1.6;
    // the feet stay pointed where the post faces, turning part of the way for someone close; the head does the looking
    const off = wrap(toYou - h.yaw), near = same && dist < 3.2;
    d.faceYaw = near ? h.yaw + clamp(off, -1.5, 1.5) : h.yaw + clamp(r.look, -0.25, 0.25);
    if (r.t <= 0) {
      const out = this.io.dummies.find(q => q.pf?.out && q.alive && Math.hypot(q.p.pelvis.pos.x - me.x, q.p.pelvis.pos.z - me.z) < 9);
      r.eye = same && dist < 9 && Math.random() < 0.55 ? 'you' : out && Math.random() < 0.8 ? out : null;
      if (!r.eye) r.look = R(-0.95, 0.95) * (Math.random() < 0.25 ? 0.1 : 1);
      r.t = r.eye === 'you' ? R(2, 5) : R(1.4, 4.2);
    }
    if (near) r.eye = 'you';
    r.fix = 'hips';
  }
  // ---------------------------------------------------------------- prisoners
  // Which bars to hold: the pair two either side of one near where you are
  bar(r, x) {
    const D = r.door, [a, b] = D.bars, n = Math.floor((b - a) / 0.11), want = clamp(Math.floor((x - a) / 0.11), 4, n - 4); return a + (want + 0.5) * 0.11;   // (between two bars, so there's a gap to glare through)
  }
  prisoner(d, f, me, dist, toYou, dt) {
    const r = d.pf, D = r.door, H = this.io.headPos(), same = Math.abs(H.y - 1.6 - (d.base ?? 0)) < 1.8, near = same && dist < 6.5, shu = D.kind === 'shu';
    d.pose = null; r.eye = near ? 'you' : null; r.fix = null; r.t -= dt; r.until -= dt;
    if (r.act) { if (D.locked && !r.out) return this.life.calm(d, f, r, me, dist, toYou, dt); this.life.stop(d, r); r.act = null; }   // (busy with something)
    if (r.out) return this.loose(d, f, r, me, dist, toYou, near, dt);
    // the door's open (or off its lock): they don't believe it for a moment, then they come out
    const free = !D.locked;
    if (free && f.fear < 0.2) {
      r.openT = (r.openT ?? 0) + dt; d.faceYaw = shu ? PI : 0;
      if (r.openT > r.wait) { if (D.k < 0.8) { if (!D.held) D.to = 1; } else { r.out = true; r.leg = 0; r.path = null; r.spot = null; } }
      return;
    }
    r.openT = 0;
    if (near && !r.was) { r.until = Math.min(r.until, R(0.3, 1.4)); if (this.io.now() > (this.yell ?? 0)) { this.yell = this.io.now() + R(25, 50); if (Math.random() < 0.5) this.io.say(d, 'attack'); } }   // someone's coming
    r.was = near;
    if (r.until <= 0) {
      const k = Math.random(), way = r.way;
      r.mode = near ? (k < (way === 'grip' ? 0.85 : way === 'pace' ? 0.5 : 0.55) ? 'bars' : k < 0.8 || way === 'stare' ? 'back' : 'pace') : way === 'stare' ? (k < 0.6 ? 'back' : 'bars') : k < (way === 'pace' ? 0.7 : 0.35) ? 'pace' : 'bars';
      if (dist > 9) r.mode = way === 'stare' ? 'back' : 'bars';   // (a long way off they stand still, and can be put to sleep)
      r.until = R(6, 15); r.bar = null;
    }
    const out = shu ? PI : 0, off = clamp(wrap(toYou - out), -0.5, 0.5), zs = D.zf + (shu ? 0.17 : -0.4) , back = D.zf + (shu ? 1.1 : -1.15), mx = shu ? D.x : D.x0 + 1.75;
    if (r.mode === 'bars') {
      if (r.bar == null || (near && Math.abs(this.bar1(r, H.x) - r.bar) > 0.6 && r.t <= 0)) { r.bar = this.bar1(r, H.x); r.t = R(1.5, 3.5); }
      if (!this.go(d, r, r.bar, zs, 0.5, dt)) { d.faceYaw = out; return; }
      d.faceYaw = out + (near && !shu ? off * 0.7 : 0); r.fix = 'bars'; this.stay(f, r.bar, zs, out);
    } else if (r.mode === 'pace') {
      const a = shu ? D.x0 + 0.7 : D.x0 + 0.65, b = D.x1 - (shu ? 0.7 : 0.6); r.to ??= b;
      if (r.turn > 0) { r.turn -= dt; d.faceYaw = near ? toYou : out; return; }
      if (this.go(d, r, r.to, back, 0.52, dt)) { r.to = r.to === a ? b : a; r.path = null; r.turn = near ? R(0.4, 1.8) : R(0.1, 0.6); }
      this.stay(f, me.x, me.z, out);
    } else {
      if (!this.go(d, r, mx, back, 0.5, dt)) return;
      d.faceYaw = near ? toYou : out; this.stay(f, mx, back, out);
      d.pose = r.way === 'stare' || r.o.fights ? 'folded' : null;
    }
  }
  bar1(r, x) { return r.door.kind === 'shu' ? r.door.x + 0.055 : this.bar(r, x); }
  stay(f, x, z, yaw) { f.home.x = x; f.home.z = z; f.home.yaw = yaw; }
  // out of the cell: they drift into the day room (or along the tier, or the SHU corridor) and stand about, watching
  loose(d, f, r, me, dist, toYou, near, dt) {
    const D = r.door, P = this.block.plan;
    if (r.leg < 2) {   // through the door first
      const s = D.kind === 'shu' ? -1 : 1, z = D.zf + (r.leg ? 0.75 : -0.5) * s;
      if (D.k < 0.75) { if (r.leg === 0) { if (!D.locked) D.to = 1; else { r.out = false; r.openT = 0; } return; } }
      if (this.go(d, r, D.x, z, 0.62, dt)) { r.leg++; r.path = null; r.hang = 0; } return;
    }
    if (!r.spot || ((r.hang -= dt) <= 0 && !r.walking)) {
      const S = D.kind === 'shu' ? [[-3.2, 10.0], [-0.3, 9.6], [4.0, 10.4], [8.0, 9.7]] : D.tier ? [[-13.6, -10.6], [-10.6, -10.55], [-7.6, -10.6], [-4.4, -10.55], [-2.0, -10.6]] : [[-6.2, -9.0], [-2.6, -7.2], [-7.6, -6.2], [-11.6, -6.9], [-3.0, -9.3], [-5.6, -5.4], [-1.6, -5.8]];
      const taken = p => this.io.dummies.some(q => q !== d && q.alive && (q.pf?.spot === p || Math.hypot(q.p.pelvis.pos.x - p[0], q.p.pelvis.pos.z - p[1]) < 0.9));
      const ok = S.filter(p => p !== r.spot && !taken(p) && !this.blockedBy(p)); const n = ok[Math.floor(Math.random() * ok.length)] ?? r.spot ?? [me.x, me.z];
      r.spotKey = r.spot = n; r.walking = true; r.path = null; r.hang = R(9, 24); r.arms = Math.random() < 0.5 ? 'folded' : null;
    }
    if (r.walking) { r.eye = near && Math.random() < 0.9 ? 'you' : null; if (this.go(d, r, r.spot[0], r.spot[1], 0.6, dt)) { r.walking = false; this.stay(f, r.spot[0], r.spot[1], d.yaw); } return; }
    d.faceYaw = near ? toYou : f.home.yaw; d.pose = r.arms;
    if (near && dist < 1.1) { d.goal = { x: me.x - Math.sin(toYou) * 0.8, z: me.z - Math.cos(toYou) * 0.8 }; d.goalSpeed = 0.5; }
  }
  blockedBy(p) { const h = this.io.headPos(); return Math.hypot(h.x - p[0], h.z - p[1]) < 1.2; }
  // ---------------------------------------------------------------- every frame, after the bodies are drawn up
  frame(dt) {
    const io = this.io; if (!io) return; this.frames++;
    const H = io.headPos();
    for (const d of io.dummies) {
      const r = d.pf; if (!r) continue;
      const f = d.folk;
      // a door coming open wakes whoever's behind it, and they stay awake till they've got where they're going
      if (r.door) f.waveT = d.alive && !r.door.locked && (!r.out || r.leg < 2 || r.walking) ? 1 : 0;
      // the ones who hit back do it on their own floor (nobody climbs over the rail at you), and not through bars
      if (r.o.fights) { const on = d.alive && (!r.door || !!r.out) && Math.abs(H.y - 1.6 - (d.base ?? 0)) < 2; d.bouncer = on; d.brave = on ? 1 : 0; }
      this.still(d, r);
      if (d.asleep) continue;
      const up = d.alive && d.state === 'stand' && !d.heldBy && !d.ga && !(d.fireT > 0);
      const calm = up && f.state === 'calm' && !f.fighting;
      // the state machine would walk them home in a straight line: they know the way round
      if (up && f.state === 'return') { f.state = 'calm'; f.st = 0; r.path = null; if (r.out) r.walking = true; }
      if ((r.age = (r.age ?? 0) + Math.max(0, dt)) < 3 && up && !f.struck && !f.fighting) { f.fear = 0; if (f.state !== 'calm') { f.state = 'calm'; f.st = 0; } }   // (everyone settling in as you arrive doesn't count)
      else if (r.act && !calm && !(up && f.state === 'alarm' && this.life.startled(r))) { this.life.stop(d, r); if (r.door) r.act = null; }
      if (!(calm)) { r.fix = null; r.eye = f.state === 'alarm' ? 'you' : null; }
      // their own face whenever nothing worse is on it
      if (d.expr === 'neutral0') { const t = r.shut ? plainFace(d, 'out') : r.face; if (d.headMesh.material.map !== t) d.headMesh.material.map = t; }
      else if (d.fem && d.expr !== r.ex) { const q = /^([a-z]+)(\d+)$/.exec(d.expr ?? ''); if (q) { const t = plainFace(d, q[1], +q[2]); if (t.image && d.headMesh.material.map) d.headMesh.material.map = t; } }
      r.ex = d.expr;
      if (r.cap) r.cap.visible = d.faceMesh.visible;
      this.shape(d, r, calm ? r.fix : null, dt);
      if (up || r.hk > 0) this.hands(d, r, up ? r.fix : null, dt);
      if (up && !d.headGone && !d.bone.head.severed && !d.neckSnapped && !d.throatCut && !d.split && r.eye !== 'none') this.gaze(d, r, H, dt);
      swing(d, r, dt); if (r.act) this.life.held(d, r);
    }
    this.occlude(H); this.life.frame(dt, H);
  }
  // Where the hands, elbows, feet and head should be (body space: x to their right, y up, z ahead; metres for a person of scale 1)
  shape(d, r, fix, dt) {
    const s = d.s, W = r.want ??= {};
    let on = 0;
    if (fix === 'hips') {
      // hands on the waist: the wrist just behind the hip bone, the elbow out to the side and a touch back
      const hx = r.hip[0] + 0.042; on = 1;
      for (const m of [-1, 1]) { const k = m < 0 ? 'l' : 'r'; W[k + 'Hand'] = [m * hx, 1.0, -0.045]; W[k + 'Elbow'] = [m * (hx + 0.165), 1.2, -0.09]; W[k + 'Foot'] = [m * 0.17, 0.07, m * 0.02]; W[k + 'Knee'] = [m * 0.145, 0.52, 0.02]; }
      W.chest = [0, 1.31, 0.1]; W.head = [0, 1.685, -0.005]; W.neck = [0, 1.505, -0.01];
    } else if (fix === 'bars') {
      const D = r.door, c = Math.cos(d.yaw), sn = Math.sin(d.yaw), shu = D.kind === 'shu', side = shu ? -1 : 1;
      on = 1;
      for (const m of [-1, 1]) {
        const k = m < 0 ? 'l' : 'r', gap = shu ? (m < 0 ? 0.055 : 0.165) : 0.275;
        // the bar this hand has (its x, in the world); the wrist sits outside it and behind
        const E = (r.err ??= { l: [0, 0, 0], r: [0, 0, 0] })[k], bx = r.bar + side * m * gap, bz = shu ? D.z : D.zf, wx = bx + side * m * 0.0245 * s + E[0], wz = bz - side * 0.1 * s + E[1], fy = (d.base ?? 0) + (shu ? 1.57 : m < 0 ? 1.3 : 1.36), wy = fy + E[2];
        (r.rod ??= {})[k] = [bx, bz, fy];
        const dx = wx - d.root.x, dz = wz - d.root.z;
        W[k + 'Hand'] = [(dx * c - dz * sn) / s, (wy - (d.base ?? 0)) / s, (dx * sn + dz * c) / s];
        W[k + 'Elbow'] = shu ? [m * 0.27, 1.24, 0.1] : [m * 0.31, 1.13, 0.07];
        W[k + 'Foot'] = [m * 0.15, 0.07, m < 0 ? 0.04 : -0.07]; W[k + 'Knee'] = [m * 0.13, 0.52, m < 0 ? 0.05 : 0];
      }
      W.chest = [0, 1.29, 0.13]; W.neck = [0, 1.49, 0.05]; W.head = [0, 1.655, shu ? 0.09 : 0.1];
    } else if (fix) {   // whatever prison_life.js has them doing
      on = 1; for (const n in W) if (!(n in fix.j)) delete W[n]; Object.assign(W, fix.j);
      for (const m of [-1, 1]) {
        const k = m < 0 ? 'l' : 'r', h = fix.h?.[k]; if (!h?.at) continue;   // holding on to something: the wrist goes where that puts it
        const E = (r.err ??= { l: [0, 0, 0], r: [0, 0, 0] })[k], c = Math.cos(d.yaw), sn = Math.sin(d.yaw), y0 = d.base ?? 0; (r.rod ??= {})[k] = [h.at[0], h.at[2], h.at[1]];
        _b.set(...h.f).normalize(); _c.set(...h.t); _c.addScaledVector(_b, -_b.dot(_c)).normalize(); _a.crossVectors(_b, _c).multiplyScalar(-m * 0.0245).addScaledVector(_b, 0.07);
        const dx = h.at[0] + E[0] - d.root.x, dy = h.at[1] + E[1 + 1] - y0, dz = h.at[2] + E[1] - d.root.z; W[k + 'Hand'] = [(dx * c - dz * sn) / s - _a.x, dy / s - _a.y, (dx * sn + dz * c) / s - _a.z];
      }
    }
    r.k += (on - r.k) * Math.min(1, dt * (on ? 4 : 7)); if (r.k < 0.004 && !on) { if (r.set) { for (const n in r.T) d.R[n] = r.R0[n]; r.T = {}; r.set = false; } return; }
    r.set = true; const e = Math.min(1, dt * (typeof fix === 'object' ? 12 : 7)), e2 = Math.min(1, dt * 6);
    if (on) for (const n in W) { const a = r.T[n] ??= [...(r.k > 0.5 ? r.R0[n] : W[n])]; for (let i = 0; i < 3; i++) a[i] += (W[n][i] - a[i]) * e; }
    if (on) for (const n in r.T) if (!(n in W)) for (let i = 0; i < 3; i++) r.T[n][i] += (r.R0[n][i] - r.T[n][i]) * e2;
    for (const n in r.T) { const a = r.R0[n], b = r.T[n]; d.R[n] = [a[0] + (b[0] - a[0]) * r.k, a[1] + (b[1] - a[1]) * r.k, a[2] + (b[2] - a[2]) * r.k]; }
  }
  // the hands themselves: flat on the hip with the fingers forward, or closed on a bar
  hands(d, r, fix, dt) {
    if (fix) r.hf = fix;
    r.hk = clamp(r.hk + (fix && r.k > 0.55 ? dt * 4 : -dt * 6), 0, 1);
    const yaw = _q.setFromAxisAngle(UPV, r.hf === 'bars' && r.door ? (r.door.kind === 'shu' ? PI : 0) : d.yaw);
    for (const m of [-1, 1]) {
      const b = d.bone[m < 0 ? 'lForearm' : 'rForearm'], h = b.extra; if (!h) continue;
      const side = m < 0 ? 'l' : 'r', own = typeof r.hf === 'object' ? r.hf?.h?.[side] ?? null : undefined, k = b.severed || b.broken || own === null ? 0 : r.hk, grip = k > 0.45 && (r.hf === 'bars' || !!own?.g);
      r['g' + side] ??= h.geometry; const want = grip ? fist(side, r['g' + side]) : r['g' + side];
      if (h.geometry !== want && (h.geometry === r['g' + side] || h.geometry === FISTS[side])) h.geometry = want;
      if (k <= 0) { h.quaternion.identity(); if (r['p' + side]) h.position.copy(r['p' + side]); if (r.fc) r.fc[side] = null; continue; }
      // fingers (y), the back edge away from the thumb (z), the palm facing in
      if (own) { _b.set(...own.f); _c.set(...own.t); } else if (r.hf === 'bars') { _b.set(-m * 0.08, 0.05, 1); _c.set(0, -1, 0); } else { _b.set(-m * 0.17, -0.4, 0.9); _c.set(-m * 0.16, -0.9, -0.42); }
      _b.normalize(); _c.addScaledVector(_b, -_b.dot(_c)).normalize(); _a.crossVectors(_b, _c);
      _q2.setFromRotationMatrix(_m.makeBasis(_a, _b, _c)).premultiply(yaw);
      _q3.copy(b.mesh.quaternion).invert().multiply(_q2);
      h.quaternion.identity().slerp(_q3, k);
      // An arm never quite gets where it's told. See how far the middle of the fist is from the bar: reach that
      // much further next time, and slide the hand the last little way along the wrist so it's closed on the steel.
      const hp = r['p' + side] ??= h.position.clone(); h.position.copy(hp);
      if (grip && r.rod?.[side] && d.alive && (!own || own.at)) {
        b.mesh.updateWorldMatrix(true, false); h.updateMatrix(); _m.multiplyMatrices(b.mesh.matrixWorld, h.matrix);
        _a.set(-m * 0.0245, 0.07, 0).applyMatrix4(_m); const [bx, bz, fy] = r.rod[side], ex = bx - _a.x, ez = bz - _a.z, L = Math.hypot(ex, ez), E = r.err[side];
        if (fix && L < 0.3) { E[0] = clamp(E[0] + ex * Math.min(1, dt * 2.5), -0.16, 0.16); E[1] = clamp(E[1] + ez * Math.min(1, dt * 2.5), -0.16, 0.16); E[2] = clamp(E[2] + (fy - _a.y) * Math.min(1, dt * 2), -0.12, 0.12); }
        r.miss = Math.max(m < 0 ? 0 : r.miss ?? 0, L);
        const f = k * Math.min(1, (own ? 0.05 : 0.03) / (L + 1e-6)) * clamp((0.16 - L) / 0.06, 0, 1); _b.set(ex * f, own ? clamp(fy - _a.y, -0.03, 0.03) * k : 0, ez * f); _q2.copy(b.mesh.getWorldQuaternion(_q3)).invert(); h.position.add(_b.applyQuaternion(_q2).divideScalar(b.mesh.matrixWorld.getMaxScaleOnAxis()));
      }
      if (r.act) { b.mesh.updateWorldMatrix(true, false); h.updateMatrix(); this.life.carry(d, r, side, _m.multiplyMatrices(b.mesh.matrixWorld, h.matrix), m); }
    }
  }
  // the head turns on its own (the body's frame has it facing with the shoulders): at you, at someone, or wherever they've glanced
  gaze(d, r, H, dt) {
    const p = d.p.head.pos; let y = r.look, pit = 0.05;
    const at = r.eye === 'you' ? H : r.eye?.alive ? r.eye.p.head.pos : null;
    if (at) { y = wrap(Math.atan2(at.x - p.x, at.z - p.z) - d.yaw); pit = clamp(-Math.atan2(at.y - p.y, Math.hypot(at.x - p.x, at.z - p.z)), -0.4, 0.4); if (Math.abs(y) > 1.9) { y = r.eye === 'you' && r.door ? Math.sign(y) * 1.1 : 0; pit = 0; } }
    else if (r.eye === 'aim' && r.aim) { y = r.aim[0]; pit = r.aim[1]; }
    else if (r.door) y = 0;
    y = clamp(y, -1.15, 1.15); const v = r.eye === 'you' ? 6 : 3.2;
    r.gz += clamp((y - r.gz) * Math.min(1, dt * v), -dt * 3.4, dt * 3.4); r.gp += (pit - r.gp) * Math.min(1, dt * 4);
    d.headMesh.quaternion.multiply(_q.setFromAxisAngle(UPV, r.gz)).multiply(_q2.setFromAxisAngle(XV, r.gp));
  }
  // ---------------------------------------------------------------- saving the headset
  // Someone asleep (calm, well off) is drawn as a still: head, trunk, and everything else in one piece. Three draws, not twenty-odd.
  still(d, r) {
    if (!d.asleep || !d.alive || d.syncOnce) { if (r.st) { r.st.removeFromParent(); r.st.children[0]?.geometry.dispose(); r.st = null; d.group.visible = true; } return; }
    if (r.st) { d.group.visible = false; return; }
    if (this.frames - (this.baked ?? -99) < 12) return;   // (one at a time: it costs a couple of milliseconds)
    this.baked = this.frames; swing(d, r, 0); d.group.visible = true;   // (they may have been out of sight when they dropped off)
    const G = new THREE.Group(), parts = []; d.group.updateMatrixWorld(true); const nm = new THREE.Matrix3(), col = new THREE.Color(); let nv = 0, ni = 0;
    for (const root of [d.torsoMesh, d.headMesh]) if (root.visible) { const m = new THREE.Mesh(root.geometry, root.material); m.name = 'kit:prison:still'; m.matrixAutoUpdate = false; m.matrix.copy(root.matrixWorld); m.matrixWorld.copy(root.matrixWorld); G.add(m); }
    d.group.traverseVisible(o => { if (!o.isMesh || o === d.torsoMesh || o === d.headMesh || !o.geometry.attributes.position?.count || o.material.transparent) return; parts.push(o); nv += o.geometry.attributes.position.count; ni += o.geometry.index?.count ?? o.geometry.attributes.position.count; });
    const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), C = new Uint16Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), u8 = v => v > 1 ? 65535 : v * 65535; let b = 0, q = 0;
    for (const o of parts) {
      const g = o.geometry, p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color, cn = c?.itemSize, ca = c?.array, cs = c?.normalized ? 1 / (ca.BYTES_PER_ELEMENT === 1 ? 255 : 65535) : 1, k = g.attributes.position.count, e = o.matrixWorld.elements, w = nm.getNormalMatrix(o.matrixWorld).elements, two = o.userData.two, uv = two && g.attributes.uv, dim = o.material.map && o.material !== KMAT ? 0.82 : 1; col.copy(o.material.color ?? _white);
      for (let i = 0; i < k; i++) {
        const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], nx = n[i * 3], ny = n[i * 3 + 1], nz = n[i * 3 + 2], a = (b + i) * 3, a4 = (b + i) * 4;
        P[a] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[a + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[a + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        const X = w[0] * nx + w[3] * ny + w[6] * nz, Y = w[1] * nx + w[4] * ny + w[7] * nz, Z = w[2] * nx + w[5] * ny + w[8] * nz, L = 127 / (Math.sqrt(X * X + Y * Y + Z * Z) || 1); N[a4] = X * L; N[a4 + 1] = Y * L; N[a4 + 2] = Z * L;
        let f = dim; if (two) { const bare = uv.getY(i) > 0.74; col.copy(two[bare ? 1 : 0]); if (bare) f = 1; }
        C[a4] = u8(col.r * f * (ca ? ca[i * cn] * cs : 1)); C[a4 + 1] = u8(col.g * f * (ca ? ca[i * cn + 1] * cs : 1)); C[a4 + 2] = u8(col.b * f * (ca ? ca[i * cn + 2] * cs : 1)); C[a4 + 3] = 65535;
      }
      const ix = g.index?.array; if (ix) for (let i = 0; i < ix.length; i++) I[q++] = b + ix[i]; else for (let i = 0; i < k; i++) I[q++] = b + i; b += k;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, SMAT); m.name = 'kit:prison:still'; m.matrixAutoUpdate = false; G.children.unshift(m); m.parent = G;
    this.block.k.group.add(G); r.st = G; d.group.visible = false; this.stills ??= new Set(); this.stills.add(d);
  }
  // and anyone with walls between you and them isn't drawn at all (two people checked a frame)
  occlude(H) {
    const W = this.io.world, D = this.io.dummies;
    if (this.stills) for (const d of this.stills) if (d.gone || !D.includes(d)) { d.pf.st?.removeFromParent(); d.pf.st?.children[0]?.geometry.dispose(); d.pf.st = null; this.stills.delete(d); }   // (cleared away while they slept)
    if (this.src !== W.boxes || this.srcN !== W.boxes.length) { this.src = W.boxes; this.srcN = W.boxes.length; this.big = W.boxes.filter(b => { if (b.walk || b.clear) return false; const e = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].sort((p, q) => q - p); return e[1] >= 1 && e[2] >= 0.05; }); }
    if (!D.length) return;
    for (let n = 0; n < 2; n++) {
      const d = D[this.oi = ((this.oi ?? 0) + 1) % D.length], r = d.pf; if (!r) continue;
      r.hid = d.alive && d.state === 'stand' && !d.heldBy && Math.hypot(d.p.pelvis.pos.x - H.x, d.p.pelvis.pos.z - H.z) > 1.5 && [d.p.head, d.p.lHand, d.p.rHand, d.p.lFoot, d.p.rFoot, d.p.lElbow, d.p.rElbow].every(p => this.wall(H, p.pos));
    }
    for (const d of D) { const r = d.pf; if (!r) continue; const o = r.st ?? d.group; o.visible = !r.hid; if (r.st) d.group.visible = false; if (d.asleep && r.hold) for (const k in r.hold) { const m = r.hold[k]; if (m?.userData.held) m.visible = !r.hid && !m.userData.off; } }
  }
  wall(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    if (!this.big) return false;   // (the map's only just gone up)
    for (const bx of this.big) {
      let t0 = 0.02, t1 = 0.985, ok = true;
      for (let i = 0; i < 3; i++) {
        const o = i ? i > 1 ? a.z : a.y : a.x, u = i ? i > 1 ? dz : dy : dx, lo = i ? i > 1 ? bx.min.z : bx.min.y : bx.min.x, hi = i ? i > 1 ? bx.max.z : bx.max.y : bx.max.x;
        if (Math.abs(u) < 1e-6) { if (o < lo || o > hi) { ok = false; break; } continue; }
        let ta = (lo - o) / u, tb = (hi - o) / u; if (ta > tb) { const q = ta; ta = tb; tb = q; }
        if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 >= t1) { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  }
}
const _q3 = new THREE.Quaternion(), _white = new THREE.Color(1, 1, 1);
const SMAT = new THREE.MeshLambertMaterial({ vertexColors: true });
