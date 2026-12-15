// What the prison's inmates do with the day. Each visit a different handful of scenes is going on: lunch, the
// iron pile, a card game, somebody working on something they shouldn't have, two or three heads round a map.
// The people are ordinary townsfolk (prison_folk.js dresses them and moves their bodies); this says where they
// are, what they're doing, what's in their hands, and what makes them stop. Frightened, hit or grabbed, they
// drop it and that's the end of the scene: the game's own reactions take over.
//
// A pose is { j: { joint: [x, y, z] }, h: { l, r } }, measured from the body itself (x to their right, y up from
// their feet, z ahead, for somebody of scale 1). h turns a hand: f the way the fingers run, t the way the little
// finger's edge points, g true to close it round something, at [x, y, z] the spot in the world it's closed on.
import * as THREE from '../../vendor/three.module.js';
import { PB, propAtlas } from '../props.js?v=64';

const V3 = THREE.Vector3, PI = Math.PI, HP = PI / 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const R = (a = 0, b = 1) => a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const pick = a => a[Math.floor(Math.random() * a.length)], shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const _a = new V3(), _b = new V3(), _c = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), YV = new V3(0, 1, 0);

export const AWAKE = 8;   // how many may be awake at once (the nearest ones)

// ------------------------------------------------------------------ the rest of the population: all grown men and women
const MEN = [
  { opts: { skin: 0xc68a62, hair: 0x1a1410, hairStyle: 5, beard: 4, scale: 1.03, muscle: 1.28 }, age: 0.35, mood: 0.5 },
  { opts: { skin: 0x5a3a26, hair: 0x0e0b0a, hairStyle: 1, beard: 1, scale: 1.05, muscle: 1.34 }, age: 0.3, mood: 0.5 },
  { opts: { skin: 0xe4bc9e, hair: 0x6a4a2c, hairStyle: 3, beard: 2, scale: 0.99, muscle: 1.04 }, age: 0.5, mood: 0.6, scar: 2 },
  { opts: { skin: 0xd8ac8c, hair: 0x9c968e, hairStyle: 1, beard: 3, scale: 0.98, muscle: 1.06 }, age: 0.95, mood: 0.4 },
  { opts: { skin: 0x8a5c3c, hair: 0x17120f, hairStyle: 4, beard: 0, scale: 1.0, muscle: 1.14 }, age: 0.25, mood: 0.6, scar: 1 },
  { opts: { skin: 0xb67e58, hair: 0x2a2320, hairStyle: 13, beard: 2, scale: 1.02, muscle: 1.1 }, age: 0.6, mood: 0.5 },
  { opts: { skin: 0xecc8ae, hair: 0x8c5a30, hairStyle: 4, beard: 2, scale: 1.04, muscle: 1.2 }, age: 0.4, mood: 0.7 },
  { opts: { skin: 0x6e4a32, hair: 0x6c6864, hairStyle: 1, beard: 2, scale: 0.99, muscle: 1.08 }, age: 0.9, mood: 0.3 },
  { opts: { skin: 0xcfa07a, hair: null, hairStyle: 1, beard: 3, scale: 1.01, muscle: 1.22 }, age: 0.7, mood: 0.6 },
].map(p => ({ ...p, opts: { female: false, speed: 1, ...p.opts } }));
const WOMEN = [
  { opts: { skin: 0xc08a64, hair: 0x1c1512, hairStyle: 2, scale: 0.97, muscle: 0.92 }, age: 0.45, mood: 0.5 },
  { opts: { skin: 0xe8c2a6, hair: 0x8a7a68, hairStyle: 3, scale: 0.96, muscle: 0.9 }, age: 0.8, mood: 0.5 },
  { opts: { skin: 0x5c3c28, hair: 0x0f0c0b, hairStyle: 4, scale: 0.99, muscle: 0.96 }, age: 0.4, mood: 0.6 },
].map(p => ({ ...p, opts: { female: true, speed: 1, ...p.opts } }));

// ------------------------------------------------------------------ bodies
const S2 = [['l', -1], ['r', 1]];
// the trunk, leaning ahead by a (and over to one side), from the hips at p
function trunk(p, a = 0, side = 0, nod = 0, o = {}) {
  const c = Math.cos(a), s = Math.sin(a), at = (x, u, f) => [p[0] + x + side * u, p[1] + u * c - f * s, p[2] + u * s + f * c], J = { pelvis: [...p], chest: at(0, 0.32, 0.1), neck: at(0, 0.52, 0), head: at(0, 0.7, nod) };
  for (const [k, m] of S2) { J[k + 'Sh'] = at(m * 0.19, 0.47, 0); J[k + 'Hip'] = [p[0] + m * 0.1, p[1] - 0.03, p[2] + 0.02]; }
  return Object.assign(J, o);
}
// sat on something h high
function sit(h, a = 0.1, side = 0, nod = 0.02, o = {}) {
  const J = trunk([0, h + 0.1, 0], a, side, nod), ky = Math.min(0.54, h + 0.08);
  for (const [k, m] of S2) { J[k + 'Knee'] = [m * 0.14, ky, 0.42]; J[k + 'Foot'] = [m * 0.15, 0.07, 0.44 + m * 0.02]; J[k + 'Hand'] = [m * 0.15, h + 0.19, 0.3]; J[k + 'Elbow'] = [m * 0.25, h + 0.36, 0.06]; }
  return Object.assign(J, o);
}
// down on their haunches
function squat(a = 0.5, side = 0, o = {}) {
  const J = trunk([0, 0.36, -0.12], a, side, 0.04);
  for (const [k, m] of S2) { J[k + 'Knee'] = [m * 0.2, 0.56, 0.22]; J[k + 'Foot'] = [m * 0.17, 0.07, 0.03 + m * 0.04]; J[k + 'Hand'] = [m * 0.14, 0.58, 0.4]; J[k + 'Elbow'] = [m * 0.26, 0.62, 0.18]; }
  return Object.assign(J, o);
}
// flat on their back on something h high, head towards -z
function lie(h, o = {}) {
  const y = h + 0.1, J = { pelvis: [0, y, 0], chest: [0, y + 0.1, -0.32], neck: [0, y + 0.02, -0.52], head: [0, y + 0.05, -0.7] };
  for (const [k, m] of S2) { J[k + 'Sh'] = [m * 0.19, y, -0.47]; J[k + 'Hip'] = [m * 0.1, y, 0.04]; J[k + 'Knee'] = [m * 0.11, y + 0.01, 0.45]; J[k + 'Foot'] = [m * 0.13, y - 0.01, 0.87]; J[k + 'Hand'] = [m * 0.28, y - 0.02, -0.02]; J[k + 'Elbow'] = [m * 0.3, y - 0.02, -0.24]; }
  return Object.assign(J, o);
}
const FOLDED = { lHand: [0.13, 1.24, 0.2], rHand: [-0.13, 1.27, 0.22], lElbow: [-0.25, 1.2, 0.14], rElbow: [0.25, 1.22, 0.14] };

// ------------------------------------------------------------------ things they use
const GEO = {}; let PMAT = null;
const bars = (b, r, len, plates, col = 0xc8ccd0) => { b.rod('chrome', col, r, len, { seg: 8 }); for (const s of [-1, 1]) for (const [d, q, w] of plates) b.cyl('rubber', 0x34363a, q, w, { x: s * d, rz: HP, c: true, seg: 14 }); };
const MAKE = {
  barbell: b => bars(b, 0.014, 2.0, [[0.72, 0.22, 0.045], [0.78, 0.22, 0.045], [0.84, 0.16, 0.045]]),
  dumbbell: b => bars(b, 0.0135, 0.3, [[0.1, 0.065, 0.05], [0.135, 0.055, 0.03]], 0x8a8e92),
  tray: b => {
    b.box('plastic', 0x7a5638, 0.42, 0.014, 0.3, { y: 0.007, b: 0.004 }); for (const s of [-1, 1]) { b.box('plastic', 0x6a4a32, 0.42, 0.016, 0.012, { y: 0.018, z: s * 0.145, b: 0 }); b.box('plastic', 0x6a4a32, 0.012, 0.016, 0.3, { x: s * 0.205, y: 0.018, b: 0 }); }
    b.sphere('plain', 0xd8c090, 0.05, { x: -0.1, y: 0.012, z: 0.06, sy: 0.5, ws: 9, hs: 5 }); b.sphere('plain', 0x8a4a22, 0.055, { x: 0.05, y: 0.01, z: 0.06, sy: 0.4, ws: 9, hs: 5 }); b.sphere('plain', 0x5a7a2a, 0.035, { x: 0.15, y: 0.012, z: 0.07, sy: 0.5, ws: 8, hs: 5 });
    b.box('plain', 0xc89a5a, 0.1, 0.022, 0.09, { x: -0.1, y: 0.025, z: -0.07, ry: 0.3, b: 0.006 }); b.cyl('plastic', 0xd8dde0, 0.03, 0.08, { x: 0.13, y: 0.014, z: -0.07, seg: 10 });
  },
  spork: b => { b.box('plastic', 0xe8e6de, 0.15, 0.003, 0.009, { x: 0.04, b: 0 }); b.box('plastic', 0xe8e6de, 0.034, 0.004, 0.024, { x: 0.125, b: 0.001 }); },
  ladle: b => { b.rod('steel', 0xc0c6cc, 0.006, 0.36, { x: 0.12, seg: 6 }); b.sphere('steel', 0xb0b6bc, 0.04, { x: 0.3, y: -0.02, ws: 10, hs: 6 }); },
  sliver: b => {   // a strip of bed frame, rubbed to a point, rag wound round the other end
    b.lathe('steel', 0xd4dae0, [[0.0001, -0.01], [0.0125, -0.01], [0.0125, 0.095], [0.0102, 0.122], [0.0058, 0.146], [0.0002, 0.166]], { seg: 4, sz: 0.28, rz: -HP }); b.lathe('steel', 0x8c9298, [[0.0106, 0.072], [0.0108, 0.072], [0.0108, 0.09], [0.0106, 0.09]], { seg: 4, sz: 0.28, rz: -HP });
    for (let i = 0; i < 9; i++) b.cyl('fabric', [0xb8ae98, 0xa89c84][i % 2], 0.0125 + (i % 3) * 0.0008, 0.0165, { x: -0.068 + i * 0.0155, rz: HP + (i % 2 ? 0.16 : -0.12), sx: 1, c: true, seg: 8 });
    b.box('fabric', 0xc4baa4, 0.034, 0.002, 0.011, { x: -0.08, y: -0.012, rz: 0.7, b: 0 });
  },
  fan: b => { for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.2; b.box('plain', 0xece6d6, 0.058, 0.088, 0.0012, { x: Math.sin(a) * 0.07, y: 0.05 + Math.cos(a) * 0.035, z: i * 0.0016, rz: -a, b: 0 }); b.box('plain', 0x9a2a2a, 0.046, 0.076, 0.0004, { x: Math.sin(a) * 0.07, y: 0.05 + Math.cos(a) * 0.035, z: i * 0.0016 + 0.001, rz: -a, b: 0 }); } },
  spread: b => { let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 9; i++) { const x = (r() - 0.5) * 0.24, z = (r() - 0.5) * 0.2, ry = r() * 3; b.box('plain', 0xf0ebdc, 0.058, 0.001, 0.088, { x, y: 0.001 + i * 0.0012, z, ry, b: 0 }); if (i % 2) b.box('plain', [0xb02020, 0x1a1a1a][i % 4 > 1 ? 1 : 0], 0.016, 0.0004, 0.02, { x, y: 0.0021 + i * 0.0012, z, ry, b: 0 }); } b.box('plain', 0x9a2a2a, 0.058, 0.012, 0.088, { x: 0.17, y: 0.006, z: 0.02, ry: 0.2, b: 0.001 }); },
  mop: b => { b.rod('wood2', 0xc8a068, 0.0125, 1.42, { x: -0.69, seg: 7 }); b.box('steel', 0x8a9298, 0.03, 0.05, 0.16, { x: 0.02, b: 0.004 }); for (let i = 0; i < 13; i++) { const z = (i - 6) * 0.018; b.tube('fabric', [0xc8c4b4, 0xb4b0a0, 0xd8d4c8][i % 3], [[0.02, 0, z * 0.8], [0.09, 0.012, z * 1.3], [0.16 + (i * 37 % 5) * 0.012, 0.03 * Math.sin(i * 2.3), z * 2.1]], 0.011, { seg: 5, n: 4 }); } },
  handset: b => { b.box('plastic', 0x141414, 0.034, 0.17, 0.03, { b: 0.01 }); for (const s of [-1, 1]) b.cyl('plastic', 0x141414, 0.028, 0.034, { y: s * 0.085, z: -0.022, rx: HP, c: true, seg: 10 }); },
  cord: b => b.tube('chrome', 0xa8acb0, [[0, 0, 0], [0.04, -0.24, -0.03], [0.12, -0.34, -0.1], [0.17, -0.16, -0.18], [0.11, 0.21, -0.225]], 0.006, { seg: 4, n: 18 }),
  towel: b => { for (const [o, c] of [[0, 0x5f7f96], [0.032, 0x5f7f96], [0.058, 0xc8ccc4]]) { const P = [[-0.1, -0.06, 0.18], [-0.1, 0.07, 0.185], [-0.1, 0.2, 0.165], [-0.092, 0.3, 0.07], [0, 0.325, -0.095], [0.092, 0.3, 0.07], [0.1, 0.2, 0.165], [0.1, 0.07, 0.185], [0.1, -0.02, 0.18]]; b.tube('fabric', c, P.map(([x, y, z]) => [x + Math.sign(x) * o, y - (x ? 0 : o * 0.6) - o * 0.15, z - (x ? o * 0.25 : o * 0.5)]), 0.019, { seg: 6, n: 22 }); } },
  bucket: b => { b.lathe('plastic', 0xd8b020, [[0, 0], [0.13, 0], [0.16, 0.3], [0.165, 0.3], [0.15, 0.29], [0.125, 0.02], [0, 0.02]], { seg: 14 }); b.cyl('plain', 0x4a5048, 0.146, 0.004, { y: 0.2, seg: 14 }); },
  rubble: b => { let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 16; i++) { const q = 0.008 + r() * 0.028; b.box('concrete', 0xa8a298, q * 1.4, q, q * 1.2, { x: (r() - 0.5) * 0.5, y: q * 0.45, z: r() * 0.22, ry: r() * 3, rx: r() * 0.6, b: q * 0.2 }); } },
};
function canvasMat(w, h, draw, o = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, ...o }); }
const MATS = {};
// a plan of the place, drawn from memory in pencil on the back of something
const planMat = () => MATS.plan ??= canvasMat(512, 384, (g, w, h) => {
  g.fillStyle = '#cfc6ac'; g.fillRect(0, 0, w, h); let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(90,70,30,${r() * 0.05})`; g.beginPath(); g.arc(r() * w, r() * h, 6 + r() * 40, 0, 7); g.fill(); }
  for (const x of [w / 3, w * 2 / 3]) { g.strokeStyle = 'rgba(70,55,30,.28)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  const ln = (p, c, l) => { for (let k = 0; k < 2; k++) { g.strokeStyle = c; g.lineWidth = l; g.lineCap = 'round'; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + (r() - 0.5) * 4, y + (r() - 0.5) * 4)); g.stroke(); } }, P = 'rgba(40,40,46,.8)';
  ln([[40, 40], [300, 40], [300, 190], [40, 190], [40, 40]], P, 3); for (let i = 1; i < 5; i++) ln([[40 + i * 52, 40], [40 + i * 52, 92]], P, 2.4); ln([[40, 92], [300, 92]], P, 2.4);
  ln([[40, 235], [470, 235]], P, 3); ln([[40, 190], [470, 190]], P, 3); ln([[320, 40], [480, 40], [480, 180], [320, 180], [320, 40]], P, 2.4); for (let x = 326; x < 478; x += 12) ln([[x, 34], [x + 7, 46]], P, 1.4);
  ln([[60, 260], [180, 260], [180, 350], [60, 350], [60, 260]], P, 2.4); ln([[230, 260], [430, 260], [430, 350], [230, 350], [230, 260]], P, 2.4);
  g.setLineDash([12, 9]); ln([[66, 70], [66, 140], [210, 212], [390, 212], [440, 110], [494, 60]], 'rgba(150,28,20,.85)', 4); g.setLineDash([]); ln([[478, 56], [500, 54], [494, 76]], 'rgba(150,28,20,.85)', 4); ln([[54, 58], [78, 82]], 'rgba(150,28,20,.9)', 5); ln([[78, 58], [54, 82]], 'rgba(150,28,20,.9)', 5);
});
const posterMat = () => MATS.poster ??= canvasMat(256, 360, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#1d4a6a'); q.addColorStop(0.55, '#d8935a'); q.addColorStop(0.56, '#1f5a66'); q.addColorStop(1, '#0f2f3c'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f2d8a0'; g.beginPath(); g.arc(w * 0.62, h * 0.43, 30, 0, 7); g.fill(); g.fillStyle = '#2a2420'; g.beginPath(); g.moveTo(0, h * 0.56); g.lineTo(w * 0.3, h * 0.36); g.lineTo(w * 0.52, h * 0.56); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; for (let i = 0; i < 14; i++) g.fillRect(w * 0.5 + Math.sin(i * 9) * 40, h * 0.58 + i * 9, 50 - i * 2, 2);
  g.strokeStyle = '#e8e0cc'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#e8e0cc'; g.font = 'bold 26px Georgia, serif'; g.textAlign = 'center'; g.fillText('SOMEWHERE ELSE', w / 2, h - 30, w - 40);
});
const holeMat = () => MATS.hole ??= canvasMat(256, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, edge = []; for (let i = 0; i < 26; i++) edge.push(0.8 + r() * 0.2);
  const ring = (k, col) => { g.fillStyle = col; g.beginPath(); edge.forEach((e, i) => { const a = i / 26 * 6.283, q = e * k * 118; g[i ? 'lineTo' : 'moveTo'](w / 2 + Math.cos(a) * q, h / 2 + Math.sin(a) * q * 0.94); }); g.fill(); };
  ring(1, '#b4ada0'); ring(0.92, '#8a8378'); ring(0.8, '#4e4942'); ring(0.7, '#24211e'); ring(0.58, '#0b0a09'); g.strokeStyle = 'rgba(40,36,32,.8)'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { const a = r() * 6.28; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 96, h / 2 + Math.sin(a) * 92); g.lineTo(w / 2 + Math.cos(a + 0.1) * 126, h / 2 + Math.sin(a + 0.1) * 124); g.stroke(); }
}, { transparent: true, alphaTest: 0.4 });

// ------------------------------------------------------------------ the scenes
export class Life {
  constructor(folks) { this.folks = folks; this.far = folks.block.far; this.force = null; this.things = []; this.drops = []; this.rising = []; }
  get io() { return this.folks.io; }
  get G() { return this.folks.block.k.group; }
  // things that stand in the world, or are carried: one draw each, only while somebody could see them
  thing(kind, o = {}) {
    let m;
    if (MAKE[kind]) { if (!GEO[kind]) { const b = new PB(); MAKE[kind](b); GEO[kind] = b.done(); } PMAT ??= new THREE.MeshLambertMaterial({ map: propAtlas().map, vertexColors: true }); m = new THREE.Mesh(GEO[kind], PMAT); }
    else m = new THREE.Mesh(GEO[kind] ??= new THREE.PlaneGeometry(...{ plan: [0.52, 0.39], poster: [0.42, 0.6], hole: [0.6, 0.6] }[kind]), { plan: planMat, poster: posterMat, hole: holeMat }[kind]());
    m.name = 'kit:prison:thing'; m.userData.kind = kind; if (o.at) m.position.set(...o.at); if (o.ry) m.rotation.y = o.ry; this.G.add(m); this.things.push(m); this.cur?.things.push(m); return m;
  }
  clear() { for (const m of this.things) m.removeFromParent(); this.things = []; this.drops = []; this.rising = []; this.scenes = []; this.cur = null; }

  // ---- tonight's mix
  choose() {
    if (this.force) return this.force;
    const want = [], yard = shuffle(['pushups', 'pullups', 'curls', 'jog']).slice(0, 1 + Math.floor(R(0, 2.6)));
    const plot = Math.random() < 0.6 ? (Math.random() < 0.55 ? 'plotcell' : 'plotyard') : null; if (plot) want.push(plot);
    if (Math.random() < 0.62) want.push('bench'); want.push(...yard.slice(0, plot === 'plotyard' ? 1 : 3));
    if (Math.random() < 0.72) want.push('lunch'); if (Math.random() < 0.6) want.push('shiv');
    want.push(...shuffle(['cards', 'mop', 'phone', 'sleep', 'argue', 'shower']).slice(0, 2 + Math.floor(R(0, 2))));
    return want;
  }
  // who turns up: [{ role, at, base, opts, dress }] for main.js, like everyone else here
  list() {
    this.clear(); const men = shuffle(MEN), women = shuffle(WOMEN), out = [], CAP = 11; this.cell = {}; this.scenes = [];
    this.bar = this.thing('barbell', { at: [12.2, 1.07, -12.5] }); this.hook = this.thing('handset', { at: [-13.27, 1.38, -2.16] });
    const person = sex => { const p = (sex === 'f' ? women.shift() ?? men.shift() : men.shift() ?? women.shift()); return p; };
    const S = this;
    // one of the extras: at = [x, z, yaw]; act = what runs them; o: base, exit [x, z], wear, sex
    const add = (scene, act, at, o = {}) => {
      if (out.length >= CAP) return null; const p = person(o.sex); if (!p) return null;
      const wear = o.wear ?? (Math.random() < 0.55 ? 'orange' : 'thermal'), who = { scene, act, place: { x: at[0], z: at[1], yaw: at[2], base: o.base ?? 0, exit: o.exit }, t: R(0, 4), ...o.with };
      scene.who.push(who); out.push({ p: { ...p, wear }, wear, at, base: o.base, who }); return who;
    };
    const DO = {
      bench: () => { const s = S.scene('bench', { z: -12.5 }); add(s, 'press', [12.2, -11.75, 0], { exit: [11.4, -11.4], wear: 'thermal', sex: 'm' }); add(s, 'spot', [12.2, -13.0, 0], { sex: 'm' }); },
      pushups: () => add(S.scene('pushups'), 'pushup', [10.1, -10.6, R(-0.2, 0.2)], { exit: [10.1, -10.2], wear: 'thermal' }),
      pullups: () => add(S.scene('pullups'), 'pullup', [2.7, -3.99, 0], { wear: 'thermal', sex: 'm' }),
      curls: () => add(S.scene('curls'), 'curl', [10.5, -8.5, -2.2], { wear: 'thermal' }),
      jog: () => add(S.scene('jog'), 'jog', [9.35, -8.0, PI], { wear: 'thermal' }),
      lunch: () => {
        const s = S.scene('lunch'), tz = 5.8, tx = -9.4, n = 2 + Math.floor(R(0, 1.9)), seats = [[tx - 0.5, 1], [tx + 0.35, -1], [tx + 0.35, 1]];
        for (const [x, m] of seats.slice(0, n)) { const w = add(s, 'eat', [x, tz + m * 0.62, m > 0 ? PI : 0], { exit: [x, tz + m * 1.08], sex: Math.random() < 0.35 ? 'f' : 'm' }); if (w) w.tray = S.thing('tray', { at: [x, 0.762, tz + m * 0.2], ry: m > 0 ? PI : 0 }); }
        if (Math.random() < 0.8) add(s, 'queue', [-11.3, 10.9, 0]); if (Math.random() < 0.6) add(s, 'serve', [-11.2, 12.92, PI], { wear: 'thermal' });
      },
      plotcell: () => {
        const s = S.scene('plot', { x: -13.42, z: -13.0, yaw: 0.5 }), hx = -13.2; add(s, 'huddle', [-14.02, -12.85, HP + 0.2], { with: { i: 0 } }); add(s, 'huddle', [-12.85, -13.25, -HP + 0.2], { with: { i: 1 }, sex: Math.random() < 0.4 ? 'f' : 'm' }); add(s, 'lookout', [-12.62, -11.75, 0.15], { with: { i: 2 } });
        s.map = S.thing('plan', { at: [s.x, 0.012, s.z] }); s.map.rotation.set(-HP, 0, 0.7);
        const h = S.thing('hole', { at: [hx, 0.62, -14.988] }); const p = S.thing('poster', { at: [hx + 0.17, 0.8, -14.955] }); p.rotation.set(0.1, 0.2, -0.42); S.thing('rubble', { at: [hx, 0, -14.97] }); s.extra = [h, p];
      },
      plotyard: () => {
        const s = S.scene('plot', { x: 4.6, z: -4.35, yaw: 0 }); add(s, 'huddle', [4.02, -4.2, HP + 0.15], { with: { i: 0 } }); add(s, 'huddle', [5.15, -4.55, -HP + 0.25], { with: { i: 1 }, sex: Math.random() < 0.4 ? 'f' : 'm' }); add(s, 'lookout', [6.75, -4.7, HP], { with: { i: 2 } });
        s.map = S.thing('plan', { at: [s.x, 0.014, s.z] }); s.map.rotation.set(-HP, 0, -0.4);
      },
      shiv: () => { const cell = pick([103, 204]), d = S.folks.door(cell); if (!d) return; const s = S.scene('shiv'); S.cell[cell] = { scene: s, act: 'shiv', place: { x: d.x0 + 0.52, z: d.zf - 3.6 + 0.49, yaw: HP, base: d.y, exit: [d.x0 + 1.1, d.zf - 2.6] }, t: 0 }; s.who.push(S.cell[cell]); },
      cards: () => { const x = -10.2, z = -8.0, q = 0.5515, s = S.scene('cards'); s.table = S.thing('spread', { at: [x, 0.76, z], ry: 0.4 }); add(s, 'cards', [x - q, z + q, HP + PI / 4], { exit: [x - 1.0, z + 1.0], with: { i: 0 } }); add(s, 'cards', [x + q, z - q, -PI / 4], { exit: [x + 1.0, z - 1.0], with: { i: 1 }, sex: Math.random() < 0.4 ? 'f' : 'm' }); },
      mop: () => { const s = S.scene('mop'); add(s, 'mop', [-5.6, -0.7, HP]); S.thing('bucket', { at: [-6.5, 0, 0.35] }); },
      phone: () => { const s = S.scene('phone'); if (add(s, 'phone', [-13.4, -2.62, 0], { sex: Math.random() < 0.5 ? 'f' : 'm' })) s.cord = S.thing('cord', { at: [-13.33, 1.22, -2.16] }); },
      sleep: () => { const c = pick(want.includes('plotcell') ? [202, 205] : [101, 202, 205]), d = S.folks.door(c); if (d) add(S.scene('sleep'), 'sleep', [d.x0 + 0.42, d.zf - 3.6 + 0.98, 0], { base: d.y, exit: [d.x0 + 1.15, d.zf - 2.4] }); },
      argue: () => { const d = S.folks.door(102); if (!d) return; const s = S.scene('argue'), x = d.x0 + 0.94; add(s, 'argue', [x + 0.05, d.zf + 0.72, PI], { sex: 'm' }); S.cell[102] = { scene: s, act: 'argued', place: { x, z: d.zf - 0.4, yaw: 0, base: 0 }, t: 0 }; s.who.push(S.cell[102]); },
      shower: () => add(S.scene('shower'), 'towel', [-2.34, 0.86, PI + 0.25], { wear: 'thermal' }),
    };
    const want = this.choose(); const NEED = { bench: 2, lunch: 2, plotcell: 3, plotyard: 3, shiv: 0, cards: 2 }, on = want.filter(w => { if (!DO[w] || out.length + (NEED[w] ?? 1) > CAP) return false; DO[w](); return true; }); this.cur = null; this.tonight = on;   // (only what there are enough people for)
    return out;
  }
  scene(kind, o = {}) { const s = { kind, who: [], things: [], hide: 0, ...o }; this.scenes.push(s); return this.cur = s; }
  // an actor's body has arrived
  join(d, r, who) {
    who.d = d; r.act = who; d.noPickup = true; const p = who.place;
    if (/press|eat|cards|shiv|sleep|pushup/.test(who.act)) d.seated = true;
    if (who.act === 'curl') { this.hold(r, 'l', 'dumbbell'); this.hold(r, 'r', 'dumbbell'); } else if (who.act === 'eat') this.hold(r, 'r', 'spork'); else if (who.act === 'queue') this.hold(r, 'both', 'tray'); else if (who.act === 'serve') this.hold(r, 'r', 'ladle');
    else if (who.act === 'cards') this.hold(r, 'l', 'fan'); else if (who.act === 'mop') this.hold(r, 'both', 'mop'); else if (who.act === 'shiv') this.hold(r, 'r', 'sliver'); else if (who.act === 'phone') { r.hold = { r: this.hook }; this.hook.userData.by = r; }
    else if (who.act === 'towel') { const m = this.thing('towel'); d.torsoMesh.add(m); r.hold = { body: m }; } else if (who.act === 'press') r.hold = { both: this.bar };
    if (who.act === 'sleep') r.shut = true;
  }
  hold(r, side, kind) { const m = (r.hold ??= {})[side] = this.thing(kind); m.userData.held = true; }
  // ---- what each of them is doing, this moment: sets r.fix (a pose), where they look, what moves with them
  calm(d, f, r, me, dist, toYou, dt) {
    const w = r.act, p = w.place, s = w.scene; w.t += dt; d.pose = null;
    if (w.broken) return this.idle(d, f, r, me, dist, toYou, dt);
    const H = this.io.headPos(), same = Math.abs(H.y - 1.6 - p.base) < 1.9; w.see = same && dist < 9 && !this.folks.wall(H, d.p.head.pos);
    r.eye = null; r.aim = null; const P = this[w.act](d, r, w, dist, dt, toYou, H, me); r.fix = P ?? null;
    if (!w.set && P?.j) { w.set = true; this.place(d, P.j, w.yaw ?? p.yaw); }   // (already at it when you arrive)
    if (w.moving) return;
    const q = d.root, k = Math.min(1, dt * 3); q.x += (p.x - q.x) * k; q.z += (p.z - q.z) * k; d.faceYaw = w.yaw ?? p.yaw; f.home.x = me.x; f.home.z = me.z; f.home.yaw = d.faceYaw;
  }
  // straight into a pose, rather than through whatever's in the way of getting there
  place(d, j, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw), w = d.pf.act.place; d.root.x = w.x; d.root.z = w.z; d.yaw = d.faceYaw = yaw;
    for (const n in d.pf.R0) { const q = d.p[n], v = j[n] ?? d.pf.R0[n]; if (!q) continue; const x = v[0] * d.s, z = v[2] * d.s; q.pos.set(w.x + x * c + z * s, (d.base ?? 0) + v[1] * d.s, w.z - x * s + z * c); q.prev.copy(q.pos); d.pf.T[n] = [...v]; d.R[n] = [...v]; }
    d.pf.k = 1; d.pf.set = true;
  }
  idle(d, f, r, me, dist, toYou, dt) {   // whatever it was, it's over: stand about, keep an eye on you
    r.fix = null; const near = dist < 5; r.eye = near ? 'you' : null; d.faceYaw = near ? toYou : f.home.yaw; f.home.x = me.x; f.home.z = me.z; w: { d.pose = (r.act.arms ??= Math.random() < 0.6 ? 'folded' : 'none') === 'folded' ? 'folded' : null; }
    if (dist < 1) { d.goal = { x: me.x - Math.sin(toYou) * 0.8, z: me.z - Math.cos(toYou) * 0.8 }; d.goalSpeed = 0.6; }
  }
  // a fright, no worse: somebody on their feet stops and looks, and may well carry on after
  startled(r) { const w = r.act; return !w.broken && /curl|jog|queue|serve|lookout|huddle|mop|phone|argue|towel/.test(w.act) || w.act === 'pullup' && !(w.hang > 0); }
  // something's happened to them, or near them: that's that
  stop(d, r) {
    const w = r.act; if (w.broken) return; w.broken = true; w.moving = false; d.seated = false; r.shut = false; r.fix = null;
    if (w.place.exit && d.state === 'stand' && !d.heldBy) { const from = {}; for (const n in r.R0) if (d.p[n]) from[n] = d.p[n].pos.toArray(); this.rising.push({ d, from, t: 0, T: /sleep|press|pushup/.test(w.act) ? 0.75 : 0.5, x: w.place.exit[0], z: w.place.exit[1], yaw: d.yaw }); }
    for (const o of w.scene.who) if (o !== w && o.d?.alive && !o.broken && !o.d.pf.door) { const f = o.d.folk, q = d.p.pelvis.pos; if (f && Math.hypot(q.x - o.d.p.pelvis.pos.x, q.z - o.d.p.pelvis.pos.z) < 5) { o.d.pf.age = 9; f.src = { x: q.x, z: q.z }; f.fear = Math.max(f.fear, 0.42); } }   // (whoever they were with sees it)
    const floor = d.base ?? 0, v = () => new V3(R(-0.7, 0.7) + Math.sin(d.yaw) * 0.5, R(0.2, 0.9), R(-0.7, 0.7) + Math.cos(d.yaw) * 0.5);
    for (const k in r.hold ?? {}) { const m = r.hold[k]; if (k === 'body' || !m) continue; const big = m === this.bar; if (big && !w.up) { this.bar.position.set(12.2, 1.07, -12.5); this.bar.rotation.set(0, 0, 0); continue; } if (m === this.hook) { m.position.set(-13.2, 0.95, -2.26); m.rotation.set(0, 0, 0.3); continue; }   // (hanging on its cord)
      m.visible = true; this.drops.push({ m, v: big ? new V3(0, 0.2, 0.7) : v(), w: big ? 0 : R(-9, 9), floor: floor + (big ? 0.22 : 0.02), d }); }
    r.hold = null; if (w.scene.map && w.act === 'huddle') w.scene.left = true;
  }
  // ---------------------------------------------------------------- the acts
  // up and down, n times, then a breather: returns 0 (bottom) .. 1 (top) and whether they're resting
  reps(w, n, sec, rest, dt) { w.ph = (w.ph ?? R(0, 2)) + dt / sec; if (w.ph > (w.n ??= n)) { w.rest = (w.rest ?? 0) + dt; if (w.rest > rest) { w.rest = 0; w.ph = 0; w.n = Math.round(n * R(0.8, 1.2)); } } return 0.5 + 0.5 * Math.cos((w.ph > w.n ? w.n : w.ph) * PI * 2); }
  press(d, r, w, dist, dt) {
    d.seated = true; const k = this.reps(w, 8, 2.7, 9, dt), resting = w.rest > 0, rk = w.rk = clamp((w.rk ?? 1) + (resting ? dt : -dt) / 1.3, 0, 1), e = ease(rk);   // rk: 1 when the bar's on the rack
    w.up = rk < 0.97; const by = mix(mix(0.86, 1.15, k), 1.07, e), bz = mix(mix(-12.1, -12.2, k), -12.5, e), bx = 12.2; w.bar = [bx, by, bz];
    this.bar.position.set(bx, by, bz); const o = {}, idle = resting && rk >= 1 && w.rest < 8, kb = idle ? 0 : k * (1 - e) + e * 0.8;
    const J = lie(0.5, { lKnee: [-0.2, 0.53, 0.42], rKnee: [0.2, 0.53, 0.42], lFoot: [-0.24, 0.07, 0.38], rFoot: [0.24, 0.07, 0.38] });
    if (idle) { J.lHand = [-0.08, 0.83, -0.12]; J.rHand = [0.08, 0.84, -0.16]; J.lElbow = [-0.3, 0.66, -0.26]; J.rElbow = [0.3, 0.66, -0.26]; r.eye = 'none'; return { j: J }; }
    for (const [q, m] of S2) { J[q + 'Elbow'] = [m * mix(0.42, 0.31, kb), mix(0.56, 0.87, kb), mix(-0.4, -0.52, kb)]; o[q] = { f: [0, 1, -0.25], t: [m, 0, 0], g: true, at: [bx + m * 0.3, by, bz] }; }
    r.eye = 'none'; return { j: J, h: o };
  }
  spot(d, r, w, dist) {
    const m = w.scene.who[0], b = m?.bar, on = m && !m.broken && b && m.up, y = on ? clamp(b[1] - 0.09, 0.9, 1.16) : 0; if (!on) { r.eye = w.see && dist < 5 ? 'you' : 'aim'; r.aim = [0, 0.55]; return { j: FOLDED }; }
    r.eye = 'aim'; r.aim = [0, 0.75]; const J = trunk([0, 0.95, -0.06], 0.32, 0, 0.03), h = {}; for (const [q, s] of S2) { J[q + 'Hand'] = [s * 0.15, y, 0.5]; J[q + 'Elbow'] = [s * 0.25, 1.08, 0.24]; h[q] = { f: [-s * 0.25, 0.1, 1], t: [s * 0.2, 0.25, 0] }; } J.lKnee = [-0.12, 0.51, 0.06]; J.rKnee = [0.12, 0.51, 0.06]; return { j: J, h };
  }
  pushup(d, r, w, dist, dt) {
    d.seated = true; const k = this.reps(w, 13, 1.9, 5, dt), sh = mix(0.25, 0.545, k), L = z => mix(0.1, sh, (z + 0.9) / 1.37), J = { pelvis: [0, L(0) + 0.01, 0], chest: [0, sh - 0.1, 0.33], neck: [0, sh + 0.01, 0.52], head: [0, sh + 0.0, 0.7] }, h = {};
    for (const [q, m] of S2) { J[q + 'Sh'] = [m * 0.19, sh, 0.47]; J[q + 'Hip'] = [m * 0.1, L(-0.05), -0.04]; J[q + 'Knee'] = [m * 0.1, L(-0.46), -0.46]; J[q + 'Foot'] = [m * 0.1, 0.09, -0.9]; J[q + 'Elbow'] = [m * mix(0.43, 0.3, k), mix(0.27, 0.31, k), mix(0.3, 0.45, k)]; J[q + 'Hand'] = [m * 0.27, 0.07, 0.42]; h[q] = { f: [-m * 0.12, 0, 1], t: [m, 0, 0.1] }; }
    r.eye = 'none'; return { j: J, h };
  }
  pullup(d, r, w, dist, dt, toYou) {
    const k = 1 - this.reps(w, 6, 2.9, 10, dt), hang = w.hang = clamp((w.hang ?? 0) + (w.rest > 0 ? -dt : dt) * 1.4, 0, 1), L = mix(0, mix(0.36, 0.66, k), ease(hang)), by = 2.35;
    if (hang <= 0) { r.eye = w.see && dist < 6 ? 'you' : null; const q = Math.sin(w.t * 1.6) * 0.012; return { j: { lHand: [-0.25, 1.0, 0.05], rHand: [0.25, 1.0, 0.05], lElbow: [-0.31, 1.18, -0.06], rElbow: [0.31, 1.18, -0.06], chest: [0, 1.3 + q, 0.1], head: [0, 1.66, 0.03] } }; }
    const J = trunk([0, 0.98 + L, 0.02], -0.04 - k * 0.1, 0, 0.0), h = {}, u = L / 0.66, s = d.s; for (const [q, m] of S2) { J[q + 'Knee'] = [m * 0.1, 0.56 + L, 0.06 * u]; J[q + 'Foot'] = [m * 0.09 + 0.03 * m * (1 - u), 0.07 + L * 1.18, -0.24 * u]; J[q + 'Elbow'] = [m * mix(0.27, 0.36, k), mix(1.62, 1.78, k) + (L - mix(0.36, 0.66, k)) + mix(0.32, 0.02, k), mix(0.05, 0.02, k)]; h[q] = { f: [0, 1, 0.1], t: [m, 0, 0], g: hang > 0.5, at: [2.7 + m * 0.27, by, -3.8] }; }
    r.eye = 'aim'; r.aim = [0, -0.3 + 0.3 * k]; return { j: J, h };
  }
  curl(d, r, w, dist, dt) {
    const k = w.t * 0.42, J = {}, h = {}; for (const [q, m] of S2) { const u = Math.max(0, Math.sin((k + (m > 0 ? 0.5 : 0)) * PI * 2)) ** 0.8, a = mix(0.18, 2.15, u); J[q + 'Elbow'] = [m * 0.25, 1.16, 0.0]; J[q + 'Hand'] = [m * (0.26 - 0.03 * u), 1.16 - Math.cos(a) * 0.26, 0.02 + Math.sin(a) * 0.26]; h[q] = { f: [0, -Math.cos(a), Math.sin(a)], t: [-m, 0, 0], g: true }; }
    J.chest = [0, 1.31, 0.1]; r.eye = w.see && dist < 3.5 ? 'you' : 'aim'; r.aim = [Math.sin(k * 0.9) * 0.3, 0.12]; return { j: J, h };
  }
  jog(d, r, w, dist, dt, toYou, H, me) {
    const W = JOG; w.moving = true; w.i ??= 1; const t = W[w.i]; if (Math.hypot(t[0] - me.x, t[1] - me.z) < 0.7) { w.i = (w.i + 1) % W.length; if (w.i === 1 && Math.random() < 0.3) w.puff = R(5, 9); }
    if (w.puff > 0) { w.puff -= dt; d.goal = null; d.faceYaw = d.yaw; r.eye = null; return { j: trunk([0, 0.9, -0.12], 0.75, 0, 0.1, { lHand: [-0.17, 0.62, 0.2], rHand: [0.17, 0.62, 0.2], lElbow: [-0.27, 0.88, 0.24], rElbow: [0.27, 0.88, 0.24], lKnee: [-0.14, 0.5, 0.1], rKnee: [0.14, 0.5, 0.1], lFoot: [-0.16, 0.07, 0], rFoot: [0.16, 0.07, 0] }) }; }   // hands on knees
    d.goal = { x: t[0], z: t[1] }; d.goalSpeed = 2.2; const sw = Math.sin(d.phase) * 0.17, J = { chest: [0, 1.3, 0.15], neck: [0, 1.5, 0.07], head: [0, 1.67, 0.09] }, h = {}; for (const [q, m] of S2) { const z = -m * sw; J[q + 'Elbow'] = [m * 0.28, 1.17, -0.08 + m * sw * 0.6]; J[q + 'Hand'] = [m * 0.17, 1.2 + m * sw * 0.35, 0.2 + m * sw]; } r.eye = null; return { j: J, h, quick: true };
  }
  eat(d, r, w, dist, dt) {
    d.seated = true; const T = (w.t * (w.rate ??= R(0.17, 0.24))) % 1, mate = w.scene.who.find(q => q !== w && q.act === 'eat' && !q.broken && q.d?.alive), talk = mate && Math.sin(w.t * 0.31 + (w.o ??= R(0, 6))) > 0.45, up = talk ? 0 : ease(clamp((T - 0.2) / 0.22, 0, 1)) * (1 - ease(clamp((T - 0.62) / 0.2, 0, 1)));
    const lean = w.ln = mix(w.ln ?? 0.3, talk ? 0.48 : 0.34, Math.min(1, dt * 2)), J = sit(0.465, lean, 0, 0.03), g = talk ? Math.sin(w.t * 2.6) * 0.05 : 0;
    J.lHand = [-0.24, 0.83, 0.34]; J.lElbow = [-0.3, 0.86, 0.1]; J.rHand = [mix(0.12 + Math.sin(T * 40) * 0.012 * (T < 0.2 ? 1 : 0), 0.13, up), mix(0.87 + g, 1.11, up), mix(0.36 + g * 0.5, 0.4, up)]; J.rElbow = [mix(0.29, 0.33, up), mix(0.9, 0.98, up), 0.12];
    const you = w.see && dist < 2.6; r.eye = you ? 'you' : talk ? mate.d : 'aim'; r.aim = [0, mix(0.42, 0.1, up)]; return { j: J, h: { r: { f: [-0.62, mix(0.1, 0.35, up), mix(0.5, -0.25, up)], t: [mix(0.3, 0.75, up), mix(0.9, 0.1, up), mix(-0.5, 0.6, up)], g: true }, l: { f: [0.35, -0.05, 0.9], t: [-0.9, -0.1, 0.35] } } };
  }
  queue(d, r, w, dist, dt) {
    const J = { lHand: [-0.2, 1.03, 0.27], rHand: [0.2, 1.03, 0.27], lElbow: [-0.28, 1.12, 0.03], rElbow: [0.28, 1.12, 0.03], chest: [0, 1.3, 0.1], head: [0, 1.67, 0.03] }; const shift = Math.sin(w.t * 0.5) * 0.03; for (const k of ['chest', 'head']) J[k][0] += shift;
    r.eye = w.see && dist < 3 ? 'you' : 'aim'; r.aim = [Math.sin(w.t * 0.35) * 0.5, 0.2]; return { j: J, h: { l: { f: [0.2, 0, 1], t: [-0.9, 0, 0.2] }, r: { f: [-0.2, 0, 1], t: [0.9, 0, 0.2] } } };
  }
  serve(d, r, w, dist) {
    const a = w.t * 1.7, J = { lHand: [-0.22, 1.05, 0.38], lElbow: [-0.28, 1.14, 0.12], rHand: [0.16 + Math.cos(a) * 0.05, 1.2, 0.36 + Math.sin(a) * 0.05], rElbow: [0.28, 1.18, 0.1], chest: [0, 1.29, 0.13], head: [0, 1.65, 0.07] }; r.eye = w.see && dist < 3.4 ? 'you' : 'aim'; r.aim = [0, 0.42];
    return { j: J, h: { r: { f: [-0.8, 0.1, 0.4], t: [0.15, 0.85, -0.5], g: true }, l: { f: [0.3, -0.2, 1], t: [-0.9, 0, 0.2] } } };
  }
  cards(d, r, w, dist, dt) {
    d.seated = true; const other = w.scene.who.find(q => q !== w), turn = Math.sin(w.t * 0.42 + w.i * PI) > 0.55, T = clamp((Math.sin(w.t * 0.42 + w.i * PI) - 0.55) / 0.45, 0, 1), J = sit(0.465, 0.24, 0, 0.02);
    J.lHand = [-0.12, 0.93, 0.27]; J.lElbow = [-0.28, 0.86, 0.06]; J.rHand = [mix(0.16, 0.06, T), mix(0.86, 0.87, T), mix(0.3, 0.5, T)]; J.rElbow = [0.29, 0.9, mix(0.06, 0.2, T)];
    const you = w.see && dist < 2.4, gl = Math.sin(w.t * 0.6 + w.i) > 0.2; r.eye = you ? 'you' : gl && other?.d?.alive ? other.d : 'aim'; r.aim = [-0.15, 0.4]; return { j: J, h: { l: { f: [0.45, 0.65, 0.6], t: [-0.5, -0.6, 0.55], g: true }, r: { f: [-0.25, -0.2, 1], t: [0.95, -0.1, 0.2] } } };
  }
  shiv(d, r, w, dist, dt) {
    d.seated = true; const s = w.scene, H = this.io.headPos(), guard = this.io.dummies.some(q => q.pf && q.pf.o && !q.pf.act && !q.pf.door && q.alive && Math.abs((q.base ?? 0) - w.place.base) < 1 && Math.hypot(q.p.pelvis.pos.x - w.place.x, q.p.pelvis.pos.z - w.place.z) < 4.6);
    const close = (w.see && dist < 4.4) || guard; w.hide = close ? 1.1 : Math.max(0, (w.hide ?? 0) - dt * 0.3); const hid = close || w.hide > 0.4; w.hk = clamp((w.hk ?? 0) + (hid ? dt * 3.2 : -dt * 0.9), 0, 1); const e = ease(w.hk);
    const st = Math.sin(w.t * 6.2), burst = Math.sin(w.t * 0.5) > -0.55, go = burst && !hid ? 1 : 0; w.go = mix(w.go ?? 0, go, Math.min(1, dt * 5)); if (go && st > 0 && !(w.was > 0) && dist < 8) this.scrape(dist, w.see); w.was = st;
    const J = sit(0.485, mix(0.52, 0.2, e), mix(0.16, 0, e), 0.04), x = (a, b) => a.map((v, i) => mix(v, b[i], e));
    J.rHand = x([0.4, 0.86, 0.24 + st * 0.05 * w.go], [0.2, 0.67, 0.02]); J.rElbow = x([0.36, 1.06, 0.08 + st * 0.03 * w.go], [0.33, 0.9, -0.08]); J.lHand = x([0.12, 0.84, 0.33], [-0.14, 0.75, 0.3]); J.lElbow = x([-0.2, 0.86, 0.2], [-0.26, 0.92, 0.04]);
    const m = r.hold?.r; if (m) m.userData.off = e > 0.75; r.eye = hid ? 'you' : 'aim'; if (hid && !w.see) { r.eye = 'aim'; r.aim = [0.4, 0.0]; } else r.aim = [0.6, 0.5]; return { j: J, h: { r: { f: [0.75, -0.35, 0.3], t: [0.1, 0.8, -0.7], g: e < 0.6 }, l: e > 0.5 ? null : { f: [0.8, -0.3, 0.3], t: [-0.3, -0.3, 0.8] } } };
  }
  // heads together over the map. Somebody coming: the paper goes, and nobody was doing anything
  plot(s, dt) {   // (once a frame for the whole huddle)
    const H = this.io.headPos(), live = s.who.filter(w => w.d?.alive && !w.broken), dst = Math.hypot(H.x - s.x, H.z - s.z), see = live.some(w => w.see), was = s.hide; s.hide = dst < 4.6 && see || s.hide && dst < 6.5 && see ? 1 : 0; s.back = s.hide ? 0 : (s.back ?? 9) + dt; s.cover = clamp((s.cover ?? 0) + (s.hide ? dt * 2.4 : s.back > 3.5 ? -dt * 1.2 : 0), 0, 1);
    if (s.map) { const a = live.find(w => w.act === 'huddle'), k = ease(s.cover); s.map.visible = k < 0.96 && !!a && !s.left || !!s.left; if (!s.left && a) { s.map.position.x = mix(s.x, a.place.x, k * 0.9); s.map.position.z = mix(s.z, a.place.z, k * 0.9); s.map.scale.setScalar(1 - 0.45 * k); } }
  }
  huddle(d, r, w, dist) {
    const s = w.scene, e = ease(s.cover ?? 0), other = s.who.find(q => q !== w && q.act === 'huddle'), pt = Math.sin(w.t * 0.5 + w.i * 2.6) > 0, tr = Math.sin(w.t * 1.3) * 0.07;
    if (s.hide || e > 0.5) { r.eye = w.see ? 'you' : s.who[2]?.d?.alive ? s.who[2].d : null; if (w.i) return { j: FOLDED }; return { j: squat(0.12, 0, { lHand: [-0.2, 0.62, 0.32], rHand: [0.2, 0.62, 0.32], lElbow: [-0.3, 0.72, 0.08], rElbow: [0.3, 0.72, 0.08] }) }; }   // (one stays down: he's sat on it)
    const J = squat(0.62, 0, pt ? { rHand: [0.06 + tr, 0.2, 0.5], rElbow: [0.24, 0.46, 0.34] } : { rHand: [0.12, 0.56, 0.42] }); r.eye = pt || !other?.d?.alive || Math.sin(w.t * 0.23 + w.i) < 0 ? 'aim' : other.d; r.aim = [0, 0.62]; return { j: J, h: pt ? { r: { f: [-0.1, -0.75, 0.6], t: [0.9, 0, 0.2] } } : null };
  }
  lookout(d, r, w, dist) {
    const s = w.scene, q = Math.sin(w.t * 0.33 + 1) + Math.sin(w.t * 0.87) * 0.5; r.eye = w.see && dist < 8 ? 'you' : s.hide ? null : 'aim'; r.aim = [clamp(q, -1.1, 1.1), 0]; w.yaw = w.place.yaw; return { j: s.hide ? { lHand: [-0.2, 1.0, 0.1], rHand: [0.2, 1.0, 0.1] } : FOLDED };
  }
  mop(d, r, w, dist, dt, toYou, H, me) {
    const W = MOP; w.i ??= 0; const t = W[w.i], at = this.folks.go(d, r, t[0], t[1], 0.45, dt); w.moving = !at; d.seated = false; if (at) { w.place.x = t[0]; w.place.z = t[1]; w.yaw = w.place.yaw = t[2]; w.n = (w.n ?? 0) + dt; if (w.n > 9 + w.i) { w.n = 0; w.i = (w.i + 1) % W.length; w.yaw = null; } }
    const sw = at ? Math.sin(w.t * 1.9) : 0.2, J = trunk([0, 0.96, -0.03], 0.16, sw * 0.04, 0.03); delete J.pelvis; delete J.lHip; delete J.rHip; J.rHand = [0.12 + sw * 0.04, 1.3, 0.24]; J.lHand = [-0.02 + sw * 0.13, 1.0, 0.4]; J.rElbow = [0.31, 1.22, 0.04]; J.lElbow = [-0.2, 1.1, 0.14]; w.mop = [sw * 0.42, 0.05, 0.82];
    r.eye = w.see && dist < 2.6 ? 'you' : 'aim'; r.aim = [sw * 0.25, 0.42]; return { j: J, h: { r: { f: [-0.8, 0.1, 0.45], t: [0.1, -0.75, 0.55], g: true }, l: { f: [0.8, 0.1, 0.4], t: [0.1, -0.75, 0.55], g: true } } };
  }
  phone(d, r, w, dist) {
    const g = Math.sin(w.t * 2.1) * Math.max(0, Math.sin(w.t * 0.37)), J = { rHand: [0.165, 1.555, 0.06], rElbow: [0.39, 1.42, 0.17], lHand: [-0.2 + g * 0.05, 1.36 + g * 0.05, 0.36], lElbow: [-0.29, 1.24, 0.12], chest: [0, 1.3, 0.12], head: [0.02, 1.665, 0.05], neck: [0, 1.49, 0.03] };
    r.eye = w.see && dist < 2.2 ? 'you' : 'aim'; r.aim = [-0.1 + g * 0.2, 0.25]; return { j: J, h: { r: { f: [0, 0.45, 0.9], t: [-0.12, -0.9, 0.4], g: true }, l: { f: [0.1, 0.9, 0.35], t: [-0.95, 0.1, 0] } } };
  }
  sleep(d, r, w, dist) {
    d.seated = true; const near = w.see && dist < 1.5, b = Math.sin(w.t * 1.15) * 0.008, o = { rHand: [0.05, 0.79, -0.14], rElbow: [0.28, 0.69, -0.26], lHand: [-0.27, 0.64, 0.02], lKnee: [-0.12, 0.76, 0.43] }, J = lie(0.545, o); for (const q of ['lKnee', 'rKnee', 'lFoot', 'rFoot']) J[q][1] -= 0.03; J.chest[1] += b; J.rHand[1] += b; J.head[1] += 0.05; J.neck[1] += 0.02; r.shut = !near; r.eye = 'none'; return { j: J, h: { r: { f: [-0.95, 0.05, 0.15], t: [0.1, 0, 0.95] } } };
  }
  argue(d, r, w, dist) {
    const a = w.scene.who.find(q => q.act === 'argued'), on = a?.d?.alive && !a.broken && !a.d.pf.out, hot = Math.sin(w.t * 0.47) > -0.35, g = Math.sin(w.t * 5.2) * (hot ? 1 : 0.2), you = w.see && dist < 2.4; if (!on) return null;
    const J = trunk([0, 0.97, -0.02], 0.13, Math.sin(w.t * 0.8) * 0.02, 0.06); J.rHand = hot ? [0.1, 1.33 + g * 0.06, 0.46 + g * 0.03] : [0.26, 1.0, 0.1]; J.rElbow = hot ? [0.28, 1.2, 0.2] : [0.3, 1.17, -0.02]; J.lHand = hot ? [-0.26, 1.08 - g * 0.04, 0.26] : [-0.23, 1.0, 0.1]; J.lElbow = [-0.32, 1.15, 0.0]; delete J.pelvis; r.eye = you && !hot ? 'you' : a.d; return { j: J, h: hot ? { r: { f: [-0.1, 0.1, 1], t: [0.5, -0.8, 0] }, l: { f: [-0.1, 0.1, 1], t: [-0.8, -0.1, 0.2] } } : null };
  }
  argued(d, r, w, dist) { const a = w.scene.who.find(q => q.act === 'argue'); if (!a?.d?.alive || a.broken) { r.act = null; return null; } r.eye = w.see && dist < 1.6 ? 'you' : a.d; r.bar ??= this.folks.bar1(r, w.place.x); w.place.x = r.bar; return 'bars'; }
  towel(d, r, w, dist) { r.eye = w.see && dist < 6 ? 'you' : 'aim'; r.aim = [Math.sin(w.t * 0.3) * 0.7, 0.05]; return { j: { lHand: [-0.215, 1.21, 0.17], rHand: [0.215, 1.19, 0.17], lElbow: [-0.35, 1.21, -0.01], rElbow: [0.35, 1.2, -0.01], pelvis: [0.03, 0.98, 0], chest: [0.01, 1.3, 0.1] }, h: { l: { f: [0.75, 0.25, 0.5], t: [0, -0.9, 0.3], g: true }, r: { f: [-0.75, 0.25, 0.5], t: [0, -0.9, 0.3], g: true } } }; }

  // ---------------------------------------------------------------- every frame, after the bodies are drawn up
  frame(dt, H) {
    // getting up off a bench, a bunk, the floor: clear of it, feet first, before their own legs take over
    if (this.rising.length) this.rising = this.rising.filter(q => {
      const d = q.d; if (!d.alive || d.state !== 'stand' || d.heldBy || d.gone) return false; q.t += dt / q.T; const e = ease(q.t), c = Math.cos(q.yaw), s = Math.sin(q.yaw), R0 = d.pf.R0; d.root.x = q.x; d.root.z = q.z; d.goal = null;
      for (const n in q.from) { const p = d.p[n], a = q.from[n], v = R0[n], leg = /Foot|Knee/.test(n), k = leg ? ease(q.t * 1.25) : e, x = v[0] * d.s, z = v[2] * d.s; p.pos.set(mix(a[0], q.x + x * c + z * s, k), mix(a[1], (d.base ?? 0) + v[1] * d.s, k) + (leg ? Math.sin(k * PI) * 0.3 : 0), mix(a[2], q.z - x * s + z * c, k)); p.prev.copy(p.pos); }
      return q.t < 1;
    });
    for (const s of this.scenes ?? []) if (s.kind === 'plot' && s.who.some(w => w.d)) this.plot(s, dt);
    for (const q of this.drops) { if (q.done) continue; q.v.y -= 9.8 * dt; q.m.position.addScaledVector(q.v, dt); q.m.rotation.x += q.w * dt; q.m.rotation.z += q.w * 0.6 * dt; if (q.m.position.y < q.floor) { q.m.position.y = q.floor; if (q.v.y < -1.2) { q.v.y *= -0.28; q.v.x *= 0.5; q.v.z *= 0.5; q.w *= 0.4; } else { q.done = true; q.m.rotation.x = 0; if (q.m !== this.bar) q.m.rotation.z = 0; } } }
    for (const s of this.scenes ?? []) { const out = s.who.length > 0 && s.who.every(w => w.d?.pf && w.d.pf.hid); for (const m of s.things) if (m !== s.map && !m.userData.held) m.visible = !out; if (out && s.map) s.map.visible = false; }   // (nobody in it can be seen: nor can what's lying about)
    if (this.bar) this.bar.visible = H.x > 1 && H.z < -1 || Math.hypot(H.x - 12.2, H.z + 12.5) < 13; if (this.hook) this.hook.visible = Math.hypot(H.x + 13.3, H.z + 2.2) < 11 && !(this.hook.userData.by?.hid);   // (too small, or too shut away, to be seen from further)
    this.sleepers(dt, H);
  }
  // only the nearest few are awake: the distance they're put to sleep at comes in when it's busy
  sleepers(dt, H) {
    if ((this.st = (this.st ?? 0) - dt) > 0) return; this.st = 0.4; const L = [];
    for (const d of this.io.dummies) if (d.pf && d.alive && d.folk?.state === 'calm') L.push(Math.hypot(d.p.pelvis.pos.x - H.x, d.p.pelvis.pos.z - H.z) + (Math.abs(H.y - 1.6 - (d.base ?? 0)) > 2.5 ? this.far[1] : 0));
    L.sort((a, b) => a - b); const yard = H.x > 1.3 && H.z < -2; this.far[0] = clamp(L.length > AWAKE ? (L[AWAKE - 1] + L[AWAKE]) / 2 + 1.2 : 99, 6.8, yard ? 15 : 10.5);
  }
  // what they're carrying goes with their hands
  carry(d, r, side, M, s) {   // M: the hand's place in the world, s: -1 left, 1 right. (called for each hand once it's turned)
    (r.fc ??= {})[side] = (r.fc[side] ?? new V3()).set(-s * 0.0245, 0.07, 0).applyMatrix4(M); ((r.fq ??= {})[side] ??= new THREE.Quaternion()).setFromRotationMatrix(_m2.extractRotation(M));
  }
  held(d, r) {
    const h = r.hold, w = r.act; if (!h || w.broken) return; const show = !r.hid;
    for (const side in h) {
      const m = h[side], k = m.userData.kind; if (side === 'body') { m.visible = true; continue; } if (m === this.bar) { const l = r.fc?.l, q = r.fc?.r; if (!w.up || !l || !q || !r.act.bar) continue; const e = ease(w.rk ?? 1); m.position.set(mix((l.x + q.x) / 2, 12.2, e), mix((l.y + q.y) / 2, 1.07, e), mix((l.z + q.z) / 2, -12.5, e)); m.rotation.set(0, Math.atan2(l.z - q.z, q.x - l.x) * (1 - e), Math.atan2(q.y - l.y, q.x - l.x) * (1 - e)); continue; }   // (the bar's where their fists are)
      m.visible = show && !m.userData.off; const fc = r.fc?.[side], fq = r.fq?.[side];
      if (k === 'mop') { if (!r.fc?.l || !r.fc?.r) continue; const c = Math.cos(d.yaw), sn = Math.sin(d.yaw), q = w.mop ?? [0, 0.05, 0.8]; _a.set(d.root.x + (q[0] * c + q[2] * sn) * d.s, (d.base ?? 0) + q[1], d.root.z + (-q[0] * sn + q[2] * c) * d.s); _b.copy(_a).sub(_c.copy(r.fc.l).add(r.fc.r).multiplyScalar(0.5)).normalize(); m.position.copy(_a); m.quaternion.setFromUnitVectors(_c.set(1, 0, 0), _b); continue; }
      if (k === 'tray') { if (!r.fc?.l || !r.fc?.r) continue; m.position.copy(r.fc.l).add(r.fc.r).multiplyScalar(0.5); m.position.y += 0.022; _a.set(Math.sin(d.yaw), 0, Math.cos(d.yaw)); m.position.addScaledVector(_a, 0.08); m.quaternion.setFromAxisAngle(YV, d.yaw); continue; }
      if (!fc) continue; m.position.copy(fc); m.quaternion.copy(fq);
      if (k === 'dumbbell' || k === 'spork' || k === 'ladle' || k === 'sliver') m.quaternion.multiply(_q.setFromAxisAngle(YV, HP));   // (along the fist: x towards the thumb)
      else if (k === 'handset') m.quaternion.multiply(_q.setFromRotationMatrix(_m.makeBasis(_a.set(0, 1, 0), _b.set(0, 0, 1), _c.set(1, 0, 0))));   // (upright in the fist, its two ends towards their head)
      else if (k === 'fan') m.quaternion.setFromAxisAngle(YV, d.yaw + 0.2).multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), -0.45));
    }
  }
  // a small dry scrape, once a stroke
  scrape(dist, see) {
    const out = this.io.sfx.bus?.(); if (!out) return; const ac = out.context, now = ac.currentTime;
    if (!this.nb || this.nb.sampleRate !== ac.sampleRate) { const b = this.nb = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate), q = b.getChannelData(0); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (0.5 + 0.5 * Math.sin(i * 0.06)); }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = this.nb; s.playbackRate.value = R(0.85, 1.15); f.type = 'bandpass'; f.frequency.value = R(2100, 3000); f.Q.value = 1.4; const v = 0.05 * clamp(1.15 - dist / 8, 0, 1) * (see ? 1 : 0.55);
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(v, now + 0.04); g.gain.linearRampToValueAtTime(0, now + 0.26); s.connect(f).connect(g).connect(out); s.start(now); s.stop(now + 0.3);
  }
}
const JOG = [[2.5, -12.9], [9.3, -12.9], [9.4, -3.6], [7.1, -3.6], [7.1, -7.5], [2.5, -7.6]];
const MOP = [[-5.6, -0.75, HP], [-3.9, -0.5, HP], [-2.2, -0.8, HP + 0.2], [-3.9, -0.9, -HP]];
