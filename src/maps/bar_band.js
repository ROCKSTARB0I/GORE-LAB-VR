// LUGNUT REVIVAL: two guitars, a bass and a kit, up on a knee-high stage at the back of the LOW GEAR.
// The songs are in music/bar (set.json, and for each song the recording and a list of every note in it). Everything the
// four of them do comes off those lists and the place the recording has got to: which fret, which string, up or down,
// which drum and which hand. No notes, no moving fingers.
import * as THREE from '../../vendor/three.module.js';
import * as AV from '../avatar.js?v=66';
import { sfx, music } from '../audio.js?v=66';
import { score } from '../score.js?v=66';
import { PB, propMaterial } from '../props.js?v=66';
import { P as PL } from './bar_plan.js?v=66';
import { CROWD, clamp, lerp, ease, wrapPi, LIMB, poseOf, handQuat, dye, plaid, vestGeo, vestCloth, capGeo } from './bar_crowd.js?v=66';
const V3 = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4, PI = Math.PI, HP = PI / 2, TAU = PI * 2, RIG = AV.RIG, X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
const R = Math.random, SY = PL.stage.y, t1 = new V3(), t2 = new V3(), t3 = new V3(), t4 = new V3(), q1 = new Q(), q2 = new Q(), q3 = new Q(), m1 = new M4();

// ================================================================ the gear that stays put
// the kit, in the drummer's own space (he sits at the middle and looks along +z; +x is his left)
export const KIT = {
  seat: 0.5, snare: [0.17, 0.645, 0.5, 0.178], tomh: [0.165, 0.87, 0.78, 0.15], tomm: [-0.185, 0.86, 0.78, 0.165], toml: [-0.53, 0.64, 0.46, 0.203],
  hat: [0.52, 0.84, 0.56, 0.178], ride: [-0.60, 0.98, 0.90, 0.255], crash: [0.60, 1.16, 0.96, 0.215], crash2: [-0.28, 1.27, 1.06, 0.205], kick: [-0.01, 0.285, 1.0, 0.28],
};
const TILT = { snare: [0.06, 0], tomh: [0.38, -0.1], tomm: [0.38, 0.12], toml: [0.1, 0.12], hat: [0, 0], ride: [0.32, 0.3], crash: [0.3, -0.34], crash2: [0.34, 0.1] };   // lean back toward him, and across
const tiltQ = n => new Q().setFromEuler(new THREE.Euler(-TILT[n][0], 0, TILT[n][1]));
function drum(b, n, depth, col) {
  const [x, y, z, r] = KIT[n], [rx, rz] = TILT[n], b2 = new PB();
  b2.lathe('enamel', col, [[r - 0.006, -depth + 0.004], [r - 0.004, -depth + 0.004], [r - 0.004, -0.006], [r - 0.006, -0.006]], { seg: 22 }); b2.cyl('plain', 0xe8e2d4, r - 0.005, 0.002, { y: -0.002, seg: 22 }); b2.cyl('plain', 0xb8b0a0, r * 0.45, 0.0006, { y: 0.0004, seg: 18 });
  for (const y2 of [0, -depth]) b2.torus('chrome', 0xffffff, r, 0.006, { y: y2, rx: HP, rs: 5, ts: 22 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; b2.cyl('chrome', 0xffffff, 0.005, depth, { x: Math.sin(a) * (r + 0.005), z: Math.cos(a) * (r + 0.005), y: -depth, seg: 5 }); b2.box('chrome', 0xe0e0e0, 0.013, depth * 0.3, 0.012, { x: Math.sin(a) * (r + 0.004), z: Math.cos(a) * (r + 0.004), y: -depth / 2, ry: a }); }
  add(b, b2, [x, y, z], new Q().setFromEuler(new THREE.Euler(-rx, 0, rz)));
}
// one builder's shapes into another, turned and moved
function add(b, s, at, q) { const v = new V3(); for (let i = 0; i < s.P.length; i += 3) { v.set(s.P[i], s.P[i + 1], s.P[i + 2]).applyQuaternion(q); b.P.push(v.x + at[0], v.y + at[1], v.z + at[2]); v.set(s.N[i], s.N[i + 1], s.N[i + 2]).applyQuaternion(q); b.N.push(v.x, v.y, v.z); } for (const K of ['U', 'C', 'G']) for (const x of s[K]) b[K].push(x); }
const tripod = (b, x, z, h, o = {}) => { b.cyl('chrome', 0xffffff, 0.011, h - 0.08, { x, z, y: 0.08, seg: 7 }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + (o.a ?? 0), q = o.r ?? 0.24; b.tube('chrome', 0xe8e8e8, [[x, 0.24, z], [x + Math.sin(a) * q, 0.012, z + Math.cos(a) * q]], 0.007, { seg: 5, n: 1 }); b.cyl('rubber', 0x141414, 0.013, 0.025, { x: x + Math.sin(a) * q, z: z + Math.cos(a) * q, seg: 6 }); } };
export function fit(k, S, into) {
  const D = k.det, RED = 0x7c1812, BK = 0x141416, st = PL.stage;
  into(k, PL.drums[0], SY, PL.drums[1], 0, b => {
    // a worn rug to stop it walking
    b.box('carpet', 0x6a2a20, 2.1, 0.008, 1.75, { y: 0.004, z: 0.62 }); b.box('carpet', 0x2c3a44, 1.9, 0.009, 1.55, { y: 0.0045, z: 0.62 });
    const [kx, ky, kz, kr] = KIT.kick; b.lathe('enamel', RED, [[kr - 0.012, -0.2], [kr, -0.2], [kr, 0.2], [kr - 0.012, 0.2]], { rx: HP, x: kx, y: ky + 0.02, z: kz, seg: 30 }); for (const q of [-0.21, 0.21]) b.torus('wood2', 0x2a1410, kr + 0.004, 0.014, { x: kx, y: ky + 0.02, z: kz + q, rs: 6, ts: 30 }); b.cyl('plain', 0xd8d0c0, kr - 0.005, 0.002, { rx: HP, x: kx, y: ky + 0.02, z: kz - 0.205, seg: 28 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; b.rod('chrome', 0xffffff, 0.005, 0.4, { ry: HP, x: kx + Math.sin(a) * (kr + 0.012), y: ky + 0.02 + Math.cos(a) * (kr + 0.012), z: kz, seg: 5 }); } for (const s of [-1, 1]) b.tube('chrome', 0xffffff, [[kx + s * kr * 0.8, 0.2, kz + 0.1], [kx + s * (kr + 0.1), 0.01, kz + 0.2]], 0.008, { seg: 5, n: 1 });
    drum(b, 'tomh', 0.2, RED); drum(b, 'tomm', 0.22, RED); drum(b, 'snare', 0.14, 0xb8bcc0); drum(b, 'toml', 0.38, RED);
    for (const s of ['tomh', 'tomm']) { const [x, y, z] = KIT[s]; b.tube('chrome', 0xffffff, [[kx + (x - kx) * 0.12, 0.56, kz], [kx + (x - kx) * 0.15, y - 0.12, z + 0.16], [x, y - 0.14, z + 0.1]], 0.012, { seg: 6, n: 8 }); }
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5, [x, , z, r] = KIT.toml; b.cyl('chrome', 0xffffff, 0.007, 0.56, { x: x + Math.sin(a) * (r + 0.015), z: z + Math.cos(a) * (r + 0.015), y: 0.01, seg: 6 }); }
    tripod(b, KIT.snare[0], KIT.snare[2], 0.5, { r: 0.2, a: 0.6 }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; b.tube('chrome', 0xffffff, [[KIT.snare[0], 0.42, KIT.snare[2]], [KIT.snare[0] + Math.sin(a) * 0.17, 0.5, KIT.snare[2] + Math.cos(a) * 0.17]], 0.007, { seg: 5, n: 1 }); }
    tripod(b, KIT.hat[0], KIT.hat[2], 1.0, { a: 0.3 }); b.box('steel', 0x9a9ea2, 0.07, 0.012, 0.26, { x: KIT.hat[0], y: 0.06, z: KIT.hat[2] - 0.17, rx: -0.2 });
    for (const [n, gx, gz, a] of [['ride', -0.82, 1.1, 0], ['crash', 0.8, 1.2, 1], ['crash2', -0.36, 1.36, 0.4]]) { const [x, y, z] = KIT[n]; tripod(b, gx, gz, y - 0.12, { a }); b.tube('chrome', 0xffffff, [[gx, y - 0.14, gz], [x, y + 0.03, z]], 0.008, { seg: 5, n: 1 }); b.cyl('rubber', 0x1a1a1a, 0.011, 0.02, { x, y: y + 0.016, z, seg: 7 }); }
    // the pedal, the throne, a water bottle, spare sticks in a bag
    b.box('steel', 0x9a9ea2, 0.085, 0.012, 0.28, { x: -0.1, y: 0.055, z: 0.62, rx: -0.22 }); b.box('steel', 0x3a3a3c, 0.11, 0.012, 0.3, { x: -0.1, y: 0.018, z: 0.64 }); for (const s of [-1, 1]) b.cyl('chrome', 0xffffff, 0.006, 0.2, { x: -0.1 + s * 0.05, z: 0.76, y: 0.02, seg: 5 }); b.tube('chrome', 0xffffff, [[-0.1, 0.2, 0.76], [-0.08, 0.31, 0.79]], 0.005, { seg: 5, n: 1 }); b.sphere('fabric', 0xd8d0c0, 0.026, { x: -0.08, y: 0.32, z: 0.765, ws: 8, hs: 6 });
    b.lathe('rubber', 0x1c1a1a, [[0.02, 0], [0.16, 0.005], [0.17, 0.04], [0.15, 0.075], [0, 0.078]], { y: KIT.seat - 0.078, z: -0.02, seg: 18 }); tripod(b, 0, -0.02, KIT.seat - 0.07, { r: 0.22 });
    b.box('fabric', 0x22201e, 0.1, 0.3, 0.05, { x: -0.72, y: 0.4, z: 0.42, rz: 0.06 }); for (let i = 0; i < 5; i++) b.cyl('wood', 0xe0c090, 0.0065, 0.2, { x: -0.755 + i * 0.016, y: 0.5, z: 0.42, rz: 0.06, seg: 5 });
    b.lathe('plastic', 0x7aa0b8, [[0, 0], [0.031, 0], [0.033, 0.15], [0.014, 0.19], [0.014, 0.21], [0, 0.21]], { x: 0.42, z: -0.12, seg: 10 });
  });
  S.put('lit', 'kick', PL.drums[0] + KIT.kick[0], SY + KIT.kick[1] + 0.02, PL.drums[1] + KIT.kick[2] + 0.212, '+z', 0.535, 0.535, 1.35);
  // amps: a half stack each for the guitars, a fridge for the bass
  const grille = (b, w, h, y, z) => { b.box('fabric', 0x2a2620, w, h, 0.01, { y, z }); for (const s of [-1, 1]) for (const q of [-1, 1]) if (h > 0.4) b.torus('fabric', 0x1c1a16, h * 0.2, 0.006, { x: s * w * 0.23, y: y + q * h * 0.23, z: z + 0.004, rs: 4, ts: 18 }); };
  const head = (b, y, w, c) => { b.box('fabric', BK, w, 0.25, 0.25, { y: y + 0.125, b: 0.012 }); b.box('steel', c, w - 0.06, 0.075, 0.006, { y: y + 0.07, z: 0.127 }); for (let i = 0; i < 7; i++) b.cyl('plastic', 0xe8dcc0, 0.011, 0.014, { rx: HP, x: -w * 0.35 + i * w * 0.095, y: y + 0.07, z: 0.13, seg: 8 }); b.sphere('plain', 0xff3010, 0.006, { x: w * 0.38, y: y + 0.07, z: 0.134, ws: 6, hs: 5, glow: 3 }); b.box('fabric', 0x4a4238, w - 0.06, 0.1, 0.004, { y: y + 0.17, z: 0.126 }); b.box('rubber', 0x1a1a1a, 0.18, 0.015, 0.03, { y: y + 0.262 }); };
  const stack = (x, z, ry, c) => { into(k, x, SY, z, ry, b => { b.box('fabric', BK, 0.74, 0.74, 0.35, { y: 0.4, b: 0.014 }); grille(b, 0.68, 0.66, 0.4, 0.176); head(b, 0.775, 0.7, c); for (const s of [-1, 1]) for (const q of [-1, 1]) b.cyl('rubber', 0x101010, 0.025, 0.035, { x: s * 0.3, z: q * 0.13, seg: 8 }); }); k.solid(x - 0.36, SY, z - 0.2, x + 0.36, SY + 1.02, z + 0.2); };
  stack(-7.45, -8.2, 0.45, 0xb89a50); stack(-3.55, -8.62, 0, 0xc0c4c8);
  into(k, -2.5, SY, -8.6, -0.12, b => { b.box('fabric', BK, 0.62, 1.1, 0.4, { y: 0.58, b: 0.014 }); grille(b, 0.56, 1.0, 0.58, 0.201); head(b, 1.14, 0.58, 0x2a2c30); }); k.solid(-2.82, SY, -8.82, -2.18, SY + 1.4, -8.38);
  // the PA: a box on a pole each side, wedges along the front, the desk's multicore
  for (const [x, ry] of [[-7.72, 0.28], [-2.22, -0.28]]) { into(k, x, SY, -6.22, ry, b => { tripod(b, 0, 0, 1.4, { r: 0.26 }); b.box('plastic', BK, 0.38, 0.62, 0.34, { y: 1.72, b: 0.02 }); b.box('steel', 0x26282a, 0.34, 0.57, 0.006, { y: 1.72, z: 0.172 }); b.torus('plastic', 0x0c0c0c, 0.125, 0.008, { y: 1.6, z: 0.174, rs: 4, ts: 20 }); b.box('plastic', 0x0c0c0c, 0.22, 0.09, 0.008, { y: 1.92, z: 0.173 }); }); k.solid(x - 0.17, 1.6, -6.4, x + 0.17, 2.4, -6.04); }
  for (const [x, ry] of [[-6.75, 0.1], [-4.95, 0], [-3.1, -0.1]]) into(k, x, SY, -6.14, ry + PI, b => { b.ext('fabric', BK, [[-0.14, 0], [0.14, 0], [0.14, 0.1], [-0.02, 0.3], [-0.14, 0.3]], 0.46, { ry: -HP, bevel: 0.008 }); b.box('steel', 0x202224, 0.42, 0.24, 0.006, { y: 0.21, z: 0.07, rx: -0.67 }); });
  // the mic nobody's singing at, two more for the amps
  const mic = (b, x, y, z, ry, tilt) => { b.lathe('steel', 0x8a8c90, [[0, 0], [0.012, 0], [0.0175, 0.14], [0.021, 0.145], [0.025, 0.165], [0.023, 0.185], [0.012, 0.2], [0, 0.202]], { seg: 10, rx: tilt, ry, x, y, z }); };
  into(k, PL.mic[0], SY, PL.mic[1], 0, b => { b.lathe('iron', 0x1a1a1c, [[0, 0], [0.13, 0], [0.135, 0.012], [0.03, 0.03], [0.012, 0.035]], { seg: 20 }); b.cyl('chrome', 0xffffff, 0.011, 1.0, { y: 0.03, seg: 8 }); b.cyl('chrome', 0xffffff, 0.008, 0.42, { y: 1.02, seg: 8 }); b.cyl('plastic', BK, 0.018, 0.06, { y: 1.0, seg: 8 }); b.tube('plastic', BK, [[0, 1.44, 0], [0, 1.46, -0.03]], 0.014, { seg: 6, n: 1 }); mic(b, 0, 1.43, 0.06, 0, -1.2); b.tube('rubber', 0x0e0e0e, [[0, 1.42, 0.08], [0.05, 1.25, 0.06], [-0.02, 0.9, 0.03], [0.03, 0.4, 0.02], [0.05, 0.012, 0.1], [0.4, 0.008, 0.06], [1.1, 0.008, -0.15]], 0.004, { seg: 5, n: 34 }); });
  for (const [x, z, a] of [[-7.2, -7.82, 0.45], [-3.55, -8.22, 0]]) into(k, x, SY, z, a, b => { b.cyl('iron', 0x1a1a1c, 0.08, 0.015, { seg: 14 }); b.cyl('chrome', 0xffffff, 0.008, 0.42, { y: 0.015, seg: 6 }); mic(b, 0, 0.44, 0.05, 0, -HP - 0.2); });
  // pedals in front of the guitars, the leads to them, and the mess of it
  const pedals = (x, z, ry) => into(k, x, SY, z, ry, b => { b.box('plywood', 0x2a2422, 0.5, 0.025, 0.24, { y: 0.02 }); [[0xc8641c, -0.18], [0x2a6a3c, -0.09], [0xd0b030, 0], [0x2a4a9a, 0.09], [0xb8bcc0, 0.18]].forEach(([c, u], i) => { b.box('paint', c, 0.07, 0.04, 0.115, { x: u, y: 0.052, z: (i & 1) * 0.02, b: 0.005 }); b.cyl('chrome', 0xffffff, 0.009, 0.012, { x: u, y: 0.072, z: (i & 1) * 0.02 + 0.035, seg: 8 }); for (const q of [-0.018, 0.018]) b.cyl('plastic', 0x141414, 0.009, 0.012, { x: u + q, y: 0.072, z: (i & 1) * 0.02 - 0.035, seg: 7 }); b.sphere('plain', i === 1 ? 0x40ff50 : 0xff3018, 0.003, { x: u, y: 0.074, z: (i & 1) * 0.02 - 0.012, ws: 5, hs: 4, glow: i < 3 ? 3 : 0.3 }); }); });
  pedals(-6.3, -6.42, 0.1); pedals(-3.6, -6.36, -0.05);
  const cable = pts => D.tube('rubber', 0x101010, pts.map(([x, z, y = 0.007]) => [x, SY + y, z]), 0.0045, { seg: 5, n: pts.length * 7 });
  cable([[-6.75, -6.95], [-7.0, -6.7], [-6.7, -6.55], [-6.52, -6.42, 0.05]]); cable([[-6.06, -6.4, 0.05], [-5.9, -6.7], [-6.3, -7.3], [-7.0, -7.7], [-7.3, -8.0, 0.3]]); cable([[-3.8, -6.95], [-4.1, -6.8], [-4.0, -6.5], [-3.84, -6.36, 0.05]]); cable([[-3.36, -6.36, 0.05], [-3.2, -6.8], [-3.9, -7.5], [-3.7, -8.2], [-3.5, -8.4, 0.4]]); cable([[-2.95, -7.85], [-2.6, -7.9], [-2.9, -8.2], [-2.5, -8.38, 0.5]]);
  D.box('paper', 0xe8e0c8, 0.21, 0.002, 0.297, { x: -4.6, y: SY + 0.003, z: -6.3, ry: 0.3 }); S.put('lit', 'tab', -4.6, SY + 0.0055, -6.3, 'up', 0.2, 0.28, 0.9, { ry: 0.3 });
}

// ================================================================ three instruments
// Their own space: the strings lie in z = 0, the bridge is at x = 0 and the neck runs along +x (to the player's left);
// +y is up, where the thick string is; the room is at +z.
export const GTR = { L: 0.648, n: 6, open: [40, 45, 50, 55, 59, 64], half: [0.0255, 0.0175], body: 0.044, frets: 22 };
export const BAS = { L: 0.864, n: 4, open: [28, 33, 38, 43], half: [0.0285, 0.0195], body: 0.042, frets: 20 };
const fretX = (I, f) => I.L * Math.pow(2, -f / 12);
const stringY = (I, s, x) => { const h = lerp(I.half[0], I.half[1], x / I.L); return h - 2 * h * s / (I.n - 1); };
const OUT = {
  // two horns and a waist; one fat cutaway; a long-horned bass
  s: [[-0.2, 0.0, 0.1], [-0.19, 0.13, 0.11], [-0.05, 0.165, 0.09], [0.08, 0.125, 0.08], [0.2, 0.165, 0.05], [0.265, 0.12, 0.035], [0.2, 0.075, 0.05], [0.19, 0.03], [0.19, -0.03], [0.205, -0.07, 0.04], [0.245, -0.115, 0.03], [0.17, -0.155, 0.05], [0.06, -0.12, 0.08], [-0.06, -0.16, 0.09], [-0.185, -0.13, 0.11]],
  l: [[-0.19, 0, 0.12], [-0.17, 0.15, 0.13], [-0.02, 0.17, 0.11], [0.09, 0.115, 0.09], [0.2, 0.14, 0.08], [0.235, 0.05, 0.04], [0.21, 0.03], [0.17, -0.032], [0.2, -0.06, 0.03], [0.235, -0.1, 0.03], [0.17, -0.135, 0.06], [0.06, -0.11, 0.09], [-0.04, -0.17, 0.11], [-0.175, -0.15, 0.13]],
  p: [[-0.19, 0.01, 0.1], [-0.17, 0.14, 0.11], [-0.02, 0.15, 0.1], [0.12, 0.115, 0.1], [0.3, 0.16, 0.05], [0.365, 0.115, 0.03], [0.27, 0.07, 0.06], [0.25, 0.03], [0.25, -0.03], [0.265, -0.075, 0.04], [0.3, -0.115, 0.03], [0.2, -0.145, 0.06], [0.07, -0.105, 0.09], [-0.05, -0.16, 0.1], [-0.185, -0.13, 0.11]],
};
function instrument(I, o) {
  const b = new PB(), T = I.body, face = -0.011, L = I.L, w0 = I.half[0] + 0.004, w1 = I.half[1] + 0.0035, heel = o.out === 'p' ? 0.24 : 0.17;
  b.ext('enamel', o.col, OUT[o.out], T, { z: face - T / 2, bevel: 0.006, curve: 6 }); if (o.edge) b.ext('enamel', o.edge, OUT[o.out].map(([x, y, r]) => [x * 0.965, y * 0.955, r]), 0.002, { z: face + 0.0006, bevel: 0, curve: 6 });
  if (o.guard) b.ext('plastic', o.guard, [[-0.06, -0.075, 0.03], [-0.02, -0.042], [0.19, -0.036], [0.19, -0.075, 0.03], [0.14, -0.115, 0.03], [0.04, -0.092, 0.05]], 0.002, { z: face + 0.0016, bevel: 0.0004, curve: 5 });
  // neck: maple or mahogany, a darker board, frets, dots
  const rings = []; for (const x of [heel - 0.05, heel + 0.02, L * 0.6, L * 0.8, L]) { const h = lerp(w0, w1, x / L); rings.push([x, 0, -0.0175 - (x < heel + 0.03 ? 0.004 : 0), 0.0105 + (x < heel + 0.03 ? 0.004 : 0), h, 2.5]); } b.loft('wood', o.neck ?? 0xd8b078, rings, { axis: 'x', seg: 12 });
  b.ext('wood2', o.board ?? 0x2c1a12, [[heel, -lerp(w0, w1, heel / L)], [L, -w1], [L, w1], [heel, lerp(w0, w1, heel / L)]], 0.006, { z: -0.0063, bevel: 0.0008 });
  for (let f = 1; f <= I.frets; f++) { const x = fretX(I, f); if (x < heel + 0.002) break; const h = lerp(w0, w1, x / L) - 0.0015; b.box('chrome', 0xffffff, 0.0019, h * 2, 0.0012, { x, z: -0.0028, b: 0 }); }
  for (const f of [3, 5, 7, 9, 12, 12.01, 15, 17]) { const a = fretX(I, Math.ceil(f) - (f % 1 ? 1 : 0)), x = (fretX(I, Math.floor(f)) + fretX(I, Math.floor(f) - 1)) / 2; if (x < heel) continue; b.cyl('plain', 0xe8e0cc, 0.0032, 0.0006, { rx: HP, x, y: Math.floor(f) === 12 ? (f % 1 ? 0.011 : -0.011) : 0, z: -0.0034, seg: 8 }); }
  b.box('plastic', 0xf0e8d4, 0.004, w1 * 2, 0.008, { x: L + 0.002, z: -0.004, b: 0.0006 });
  // the headstock and its pegs
  const H = o.head === '3' ? [[0, -w1], [0.04, -0.036, 0.01], [0.16, -0.041, 0.01], [0.17, 0, 0.01], [0.16, 0.041, 0.01], [0.04, 0.036, 0.01], [0, w1]] : [[0, -w1], [0.03, -0.028, 0.01], [0.17, -0.035, 0.02], [0.195, 0.0, 0.02], [0.17, 0.035, 0.01], [0.04, 0.045, 0.012], [0, w1]];
  b.ext('wood', o.hcol ?? o.neck ?? 0xd8b078, H.map(([x, y, r]) => [x * (I.n === 4 ? 1.12 : 1), y, r]), 0.014, { x: L + 0.004, z: -0.016, bevel: 0.0015 });
  const pegs = []; for (let i = 0; i < I.n; i++) { let x, y, s = 1; if (o.head === '3') { const top = i < 3; x = L + 0.05 + (top ? i : 5 - i) * 0.042; s = top ? 1 : -1; y = s * 0.026; } else { x = L + 0.035 + i * (I.n === 4 ? 0.046 : 0.026); y = 0.026 - i * 0.002; } pegs.push([x, y]); b.cyl('chrome', 0xffffff, 0.0035, 0.018, { rx: HP, x, y, z: -0.01, seg: 6 }); b.cyl('chrome', 0xe8e8e8, 0.0032, 0.02, { x, y: s > 0 ? 0.036 : -0.056, z: -0.02, seg: 5 }); b.box('chrome', 0xffffff, 0.012, 0.014, 0.006, { x, y: s * 0.062, z: -0.02, b: 0.002 }); }
  // strings, bridge, pickups, knobs, the lead out of it
  for (let s = 0; s < I.n; s++) { const r = (I.n === 4 ? 0.0011 : 0.00075) * (1 - s / I.n * 0.6), y0 = stringY(I, s, 0), y1 = stringY(I, s, L); b.tube('steel', s < I.n / 2 ? 0xc8b890 : 0xe8ecf0, [[-0.012, y0, -0.004], [0, y0, 0], [L, y1, 0]], r, { seg: 4, n: 3 }); b.tube('steel', 0xe0e0e0, [[L, y1, 0], [pegs[s][0], pegs[s][1], -0.006]], r, { seg: 3, n: 1 }); b.box('chrome', 0xffffff, 0.016, 0.008, 0.008, { x: -0.004, y: y0, z: -0.0045, b: 0.001 }); }
  b.box('chrome', 0xf0f0f0, 0.032, I.half[0] * 2 + 0.02, 0.004, { x: -0.008, z: face + 0.002, b: 0.001 });
  for (const x of o.pu) { b.box('plastic', o.puc ?? 0x161616, o.hum ? 0.034 : 0.017, I.half[0] * 2 + 0.016, 0.008, { x, z: face + 0.0035, b: 0.002 }); for (let s = 0; s < I.n; s++) b.cyl('steel', 0xe0e0e0, 0.0022, 0.0012, { rx: HP, x, y: stringY(I, s, x), z: face + 0.0072, seg: 6 }); }
  for (const [x, y] of o.knobs) b.cyl(o.kc ? 'plastic' : 'chrome', o.kc ?? 0xffffff, 0.0115, 0.014, { rx: HP, x, y, z: face, seg: 12 });
  b.tube('rubber', 0x101010, [[-0.15, -0.11, face - 0.01], [-0.19, -0.17, face - 0.03], [-0.2, -0.4, -0.06], [-0.15, -0.75, -0.1], [-0.1, -1.02, -0.16]], 0.0042, { seg: 5, n: 18 });
  return b.done();
}

// ================================================================ the songs
const N = { tri: [], clock: 0 };
export const SET = { list: null, i: -1, song: null, t: 0, state: 'wait', gap: 2.5, want: false, dead: false, beat: 0, phase: 0, sec: '', secT: 0, secLen: 1, next: null, free: false, loud: 1 };
const files = new Map();
const json = f => fetch('music/bar/' + f).then(r => r.ok ? r.json() : null).catch(() => null);
const raw = f => fetch('music/bar/' + f).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
async function list() { if (SET.list) return SET.list; const j = await json('set.json'); return SET.list = (j?.songs ?? []).filter(s => s?.id); }
// one song's notes, worked out for four pairs of hands
async function load(i) {
  const L = await list(); if (!L.length) return null; const s = L[i % L.length]; if (files.has(s.id)) return files.get(s.id);
  const p = (async () => { const j = await json(s.id + '.json'); if (!j) return null; return arrange({ ...j, id: s.id, title: s.title ?? j.title, len: j.len ?? s.len }); })(); files.set(s.id, p); return p;
}
const asc = a => (a ?? []).slice().sort((p, q) => (p[0] ?? p) - (q[0] ?? q));
export function arrange(j) {
  const S = { id: j.id, title: j.title, len: j.len ?? 0, bpm: j.bpm ?? 120, drums: {}, sec: asc(j.sections) }; for (const k in j.drums ?? {}) S.drums[k] = asc(j.drums[k]);
  S.len ||= Math.max(0, ...['bass', 'rhythm', 'lead'].flatMap(k => (j[k] ?? []).slice(-1).map(e => e[0] + e[1]))) + 3;
  // double stops: two lead notes that start together are one go at the strings
  const group = a => { const o = []; for (const [t, d, n] of asc(a)) { const q = o[o.length - 1], ns = Array.isArray(n) ? n : [n]; if (q && t - q.t < 0.028 && !Array.isArray(n)) { q.n.push(...ns); q.d = Math.max(q.d, d); } else o.push({ t, d, n: ns.slice() }); } return o; };
  const twin = t => { let w = ''; for (const [a, n] of S.sec) { if (a > t + 0.05) break; w = n; } return /twin/.test(w); };
  S.lead = fingering(group(j.lead), GTR, () => 5); S.rhythm = fingering(group(j.rhythm), GTR, e => e.n.length === 1 && twin(e.t) ? 5 : 0); S.bass = fingering(group(j.bass), BAS, () => 0);
  S.sticks = sticking(S.drums); S.kick = S.drums.kick ?? []; S.first = Math.min(...['lead', 'rhythm', 'bass'].map(k => S[k][0]?.t ?? 99), S.kick[0] ?? 99);
  // the beat: a whole number of them between one section and the next
  S.grid = []; const b = 60 / S.bpm, A = S.sec.length ? S.sec : [[0, '']]; let n = 0; for (let i = 0; i < A.length; i++) { const a = A[i][0], e = A[i + 1]?.[0] ?? S.len, c = i + 1 < A.length ? Math.max(1, Math.round((e - a) / b)) : (e - a) / b; S.grid.push([a, e, n, c]); n += c; }
  return S;
}
// where each note goes on the neck: the smallest reach, the least moving about. e.h = [[string, fret, finger]], e.p = the first finger's fret
function fingering(E, I, floor) {
  let p0 = 3; const O = I.open, out = [];
  E.forEach((e, k) => {
    const up = e.n.length > 1 && e.n[0] > e.n[e.n.length - 1], ns = [...new Set(e.n)].sort((a, b) => a - b), lo = floor(e); let best = null, bc = 1e9;
    const nxt = E[k + 1]?.n[0];
    const go = (i, s0, got) => {
      if (i === ns.length) { const f = got.filter(g => g[1] > 0).map(g => g[1]), a = f.length ? Math.min(...f) : 0, z = f.length ? Math.max(...f) : 0, span = z - a; if (span > (I.n === 4 ? 4 : 4)) return; const open = got.length - f.length; let gaps = 0; for (let q = 1; q < got.length; q++) gaps += got[q][0] - got[q - 1][0] - 1;
        let p = a || p0; if (f.length && a >= p0 && z <= p0 + 3) p = p0; const c = Math.abs(p - p0) * 0.55 + span * 0.9 + gaps * 3 + (a > 12 ? (a - 12) * 0.4 : 0) + (a < lo && f.length ? (lo - a) * 1.2 : 0) + (open && (a > 4 || lo > 0) ? open * 4 : open * -0.3) + (nxt != null && got.length === 1 ? 0.12 * Math.min(6, Math.min(...O.map(o => nxt - o < 0 ? 9 : Math.abs(nxt - o - p - 1)))) : 0); if (c < bc) { bc = c; best = { got: got.slice(), p }; } return; }
      for (let s = s0; s < I.n; s++) { const f = ns[i] - O[s]; if (f < 0 || f > I.frets - 1) continue; got.push([s, f, 0]); go(i + 1, s + 1, got); got.pop(); }
    };
    go(0, 0, []); if (!best) { let s = 0; for (let q = 0; q < I.n; q++) if (ns[0] >= O[q]) s = q; best = { got: [[s, clamp(ns[0] - O[s], 0, I.frets - 1), 0]], p: clamp(ns[0] - O[s], 1, 17) }; }
    const { got, p } = best; if (got.some(g => g[1] > 0)) p0 = p; const F = got.filter(g => g[1] > 0).sort((a, b) => a[1] - b[1] || a[0] - b[0]); let used = -1, uf = -1;
    for (const g of F) { let w = Math.min(3, Math.max(0, g[1] - p)); if (I.n === 4 && w === 2) w = 3; if (g[1] === uf && (g[1] === p || F.length > 4)) w = used; else if (w <= used) w = Math.min(3, used + 1); g[2] = w; used = w; uf = g[1]; }
    const ss = got.map(g => g[0]); out.push({ t: e.t, d: e.d, p: p0, h: F, s0: Math.min(...ss), s1: Math.max(...ss), up, one: ns.length === 1 });
  });
  // alternate picking where it's single notes
  let d = 1; for (let i = 0; i < out.length; i++) { const e = out[i], q = out[i - 1]; if (e.s0 !== e.s1) { e.dir = e.up ? -1 : 1; d = 1; } else { if (!q || e.t - q.t > 0.42) d = 1; else d = -d; e.dir = d; } } return out;
}
// which hand hits what
function sticking(D) {
  const ev = []; for (const k in D) if (k !== 'kick') for (const t of D[k]) ev.push({ t, k }); ev.sort((a, b) => a.t - b.t); const G = []; for (const e of ev) { const g = G[G.length - 1]; if (g && e.t - g.t < 0.02) g.k.push(e.k); else G.push({ t: e.t, k: [e.k] }); }
  const L = [], Rr = []; let lt = -9, rt = -9; const first = Math.min(...['kick', 'hat', 'ride', 'crash', 'snare'].map(k => D[k]?.[0] ?? 99)), put = (h, t, k) => { (h === 'L' ? L : Rr).push({ t, k }); h === 'L' ? lt = t : rt = t; };
  const CY = ['hat', 'hatopen', 'ride', 'crash', 'crash2'];
  for (const { t, k } of G) {
    if (k.includes('sticks') && t < first - 0.05) { put('L', t, 'click'); put('R', t, 'click'); continue; }
    const c = k.find(x => /crash/.test(x)) ?? k.find(x => CY.includes(x)), o = k.filter(x => !CY.includes(x)).map(x => x === 'sticks' ? 'side' : x);
    if (c) { put(c === 'crash' && !o.length && rt > t - 0.12 ? 'L' : 'R', t, c); if (o.length) put('L', t, o[0]); else if (k.filter(x => /crash/.test(x)).length > 1) put('L', t, 'crash'); continue; }
    if (o.length > 1) { const tom = o.find(x => x[0] === 't'); put('L', t, o.find(x => x !== tom)); put('R', t, tom); continue; }
    const x = o[0]; if (x === 'side') { put('L', t, x); continue; } const pref = x === 'toml' ? 'R' : 'L'; put(t - Math.max(lt, rt) < 0.2 ? (lt > rt ? 'R' : 'L') : pref, t, x);
  }
  return { L, R: Rr };
}
const at = (a, t, i = 0) => { i = clamp(i, 0, Math.max(0, a.length - 1)); while (i > 0 && a[i].t > t) i--; while (i + 1 < a.length && a[i + 1].t <= t) i++; return i; };

// ================================================================ the sound of it: out of the PA, both sides
const AU = { em: [], g: null, src: null, buf: null, bufOf: null, t0: 0, occl: 0, T: 0, offs: 0, misc: null, bufs: new Map() };
const PA = [new V3(-7.72, 2.0, -6.2), new V3(-2.22, 2.0, -6.2)];
const ac = () => sfx.context();
function chain() {
  const A = ac(); if (!A || AU.g) return !!AU.g; AU.g = A.createGain(); AU.g.gain.value = 1; const sp = A.createChannelSplitter(2); AU.up = A.createGain(); AU.up.channelCount = 2; AU.up.channelCountMode = 'explicit'; AU.up.connect(sp); AU.g.connect(AU.up);
  AU.em = [0, 1].map(() => sfx.emitter({ ref: 3.4, far: 44 })); [0, 1].forEach(i => { if (AU.em[i]) sp.connect(AU.em[i].node, i); }); AU.misc = A.createGain(); AU.misc.connect(AU.up); return true;
}
async function sound(i) {
  const L = await list(), s = L[i % Math.max(1, L.length)]; if (!s || !ac()) return null; if (AU.bufOf === s.id) return AU.buf; const b = await raw(s.id + '.m4a'); if (!b) return null;
  // (decoded at 32 kHz: three quarters of the memory, and nobody hears the difference over a bar's PA)
  let d = null; try { d = await new OfflineAudioContext(2, 1, 32000).decodeAudioData(b.slice(0)); } catch { try { d = await ac().decodeAudioData(b); } catch { d = null; } } AU.buf = d; AU.bufOf = s.id; return d;
}
function play(buf, from = 0) { hush(0.02); const A = ac(); if (!A || !buf || !chain()) return; const s = A.createBufferSource(), g = A.createGain(); s.buffer = buf; s.connect(g).connect(AU.g); const t = A.currentTime + 0.06; s.start(t, from); AU.src = s; AU.sg = g; AU.t0 = t - from; }
function hush(f = 0.05) { if (!AU.src || !ac()) return; const t = ac().currentTime; try { AU.sg.gain.setTargetAtTime(0, t, f / 3); AU.src.stop(t + f + 0.05); } catch { /* done */ } AU.src = null; }
// somebody stops them: the drums just stop, the amps hang on to the last chord and howl, a guitar goes down
function wreck() {
  const A = ac(), b = AU.buf; if (!A || !AU.src || !b) { hush(0.02); return; } const t = A.currentTime, at0 = clamp(t - AU.t0, 0, b.duration - 0.4); hush(0.03);
  const vol = A.createGain(); vol.gain.value = 1; vol.connect(AU.g); const s = A.createBufferSource(), n = Math.floor(b.sampleRate * 0.36), q = A.createBuffer(1, n, b.sampleRate), d = q.getChannelData(0), a = b.getChannelData(0), i0 = Math.max(0, Math.floor((at0 - 0.1) * b.sampleRate)), f = Math.floor(n * 0.4);
  for (let i = 0; i < n; i++) { const w = i < f ? i / f : 1; d[i] = (a[i0 + i] ?? 0) * w + (i < f ? (a[i0 + n + i] ?? 0) * (1 - w) : 0); } s.buffer = q; s.loop = true; const lp = A.createBiquadFilter(), g = A.createGain(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(500, t + 2.2); g.gain.setValueAtTime(0.55, t); g.gain.setTargetAtTime(0.0001, t + 0.25, 0.65); s.playbackRate.setValueAtTime(1, t); s.playbackRate.linearRampToValueAtTime(0.985, t + 2.5); s.connect(lp).connect(g).connect(vol); s.start(t); s.stop(t + 4.5);
  const ws = A.createWaveShaper(), c = new Float32Array(256); for (let i = 0; i < 256; i++) c[i] = Math.tanh((i / 127.5 - 1) * 3) * 0.6; ws.curve = c; const o = A.createOscillator(), og = A.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(690, t); o.frequency.linearRampToValueAtTime(706, t + 2); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.16, t + 1.3); og.gain.setValueAtTime(0.16, t + 2.1); og.gain.exponentialRampToValueAtTime(0.0001, t + 2.25); o.connect(ws).connect(og).connect(vol); o.start(t); o.stop(t + 2.4);
  thud(t + 0.42, 78, 0.9); thud(t + 0.95, 120, 0.4); buzz(t + 2.25, 1.4);
}
function thud(t, f, v) { const A = ac(), o = A.createOscillator(), g = A.createGain(); o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.14); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 0.6, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g).connect(AU.g); o.start(t); o.stop(t + 0.35); noise(t, 0.09, 1800, v * 0.35); for (const k of [1, 1.5, 2.02, 2.99]) pluck(t + 0.01, 82.4 * k, 0.12 * v, 0.9); }
function buzz(t, len) { const A = ac(), o = A.createOscillator(), g = A.createGain(); o.type = 'sawtooth'; o.frequency.value = 60; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.02); g.gain.setValueAtTime(0.05, t + len); g.gain.linearRampToValueAtTime(0, t + len + 0.02); o.connect(g).connect(AU.g); o.start(t); o.stop(t + len + 0.05); }
function noise(t, len, f, v, out = AU.g) { const A = ac(), n = Math.floor(A.sampleRate * len), b = A.createBuffer(1, n, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (R() * 2 - 1) * Math.exp(-i / n * 5); const s = A.createBufferSource(), q = A.createBiquadFilter(), g = A.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 0.8; g.gain.value = v; s.connect(q).connect(g).connect(out); s.start(t); }
// a string, plucked (for tuning up)
function pluck(t, f, v, len = 1.8, bend = 0) {
  const A = ac(), sr = A.sampleRate, n = Math.floor(sr * len), key = Math.round(f * 4) + '_' + len + '_' + bend.toFixed(3); let b = AU.bufs.get(key);
  if (!b) { b = A.createBuffer(1, n, sr); const d = b.getChannelData(0), M = 1200, D = new Float32Array(M); for (let i = 0; i < M; i++) D[i] = R() * 2 - 1; let w = 0, lp = 0; for (let i = 0; i < n; i++) { const p = sr / (f * (1 - bend * Math.exp(-i / sr * 2.2))), r = w - p, r0 = Math.floor(r), fr = r - r0, a = i < p ? R() * 2 - 1 : D[(r0 % M + M) % M] * (1 - fr) + D[((r0 + 1) % M + M) % M] * fr; lp += (a - lp) * 0.62; D[w % M] = lp * 0.9965; d[i] = Math.tanh(lp * 1.8) * Math.min(1, (n - i) / 2000); w++; } if (AU.bufs.size < 40) AU.bufs.set(key, b); }
  const s = A.createBufferSource(), g = A.createGain(); s.buffer = b; g.gain.value = v; s.connect(g).connect(AU.g); s.start(t);
}
// a small room clapping: two dozen pairs of hands, nobody together
let CLAP = null;
function clap(v = 1) {
  const A = ac(); if (!A || !chain()) return; if (!CLAP) { const len = 5.2, sr = A.sampleRate, n = Math.floor(sr * len); CLAP = A.createBuffer(2, n, sr); const L = CLAP.getChannelData(0), Rr = CLAP.getChannelData(1); for (let h = 0; h < 18; h++) { const rate = 3.4 + R() * 1.6, f = 900 + R() * 1300, pan = R(), end = 2.6 + R() * 2.3, a = 0.10 + R() * 0.13; for (let t = R() * 0.6; t < end; t += (1 + (R() - 0.5) * 0.22) / rate) { const i0 = Math.floor(t * sr), m = Math.floor(sr * 0.028), fade = Math.min(1, (end - t) * 1.2); let y = 0, z = 0; for (let i = 0; i < m && i0 + i < n; i++) { const x = (R() * 2 - 1) * Math.exp(-i / m * 6); const k = TAU * f / sr; z += (x - z - y * 0.5) * k; y += z * k; const s = (z * 0.9 + x * 0.1) * a * fade; L[i0 + i] += s * (1 - pan); Rr[i0 + i] += s * pan; } } } }
  if (!AU.room) AU.room = sfx.emitter({ ref: 3.2, far: 26 }); const s = A.createBufferSource(), g = A.createGain(); s.buffer = CLAP; g.gain.value = v * 1.5; s.connect(g); if (AU.room) g.connect(AU.room.node); s.start(A.currentTime + 0.05);
}
function audioTick(dt) {
  if (!AU.g) { if (ac()) chain(); if (!AU.g) return; } const A = ac(), h = CROWD.head;
  if ((AU.T -= dt) <= 0) { AU.T = 0.22; AU.oc = PA.map(p => Math.min(2, CROWD.between(h, p, 2.2))); } const oc = AU.oc ?? [0, 0]; AU.em.forEach((e, i) => e?.update(PA[i], oc[i])); AU.room?.update(ROOM, Math.min(...oc)); AU.g.gain.setTargetAtTime(music.volume * 1.7, A.currentTime, 0.1);
}
const ROOM = new V3(-1.5, 1.4, -1.5);

// ================================================================ running the set
export const crowdClap = { t: 0 };   // how much longer the room's clapping
export function begin(on) {
  SET.want = on; if (!on) { hush(0.3); SET.state = 'off'; SET.song = null; if (AU.g && ac()) AU.g.gain.setTargetAtTime(0, ac().currentTime, 0.1); return; } hush(0.1); SET.state = 'gap'; SET.gap = 2.2; SET.i = -1; SET.dead = false; SET.t = 0; SET.clock = 0; prep(0);
}
function prep(i) { SET.next = null; const want = SET.run = (SET.run ?? 0) + 1; Promise.all([load(i), SET.free ? null : sound(i)]).then(([s, b]) => { if (want === SET.run) SET.next = { s, b, i }; }).catch(() => 0); }
export function stopMess() { if (SET.dead) return; SET.dead = true; SET.run = (SET.run ?? 0) + 1; if (SET.state === 'play' && !SET.free) { try { wreck(); } catch { hush(0.05); } } else hush(0.05); SET.state = 'dead'; crowdClap.t = 0; }
function setTick(dt) {
  crowdClap.t = Math.max(0, crowdClap.t - dt); SET.clock = (SET.clock ?? 0) + dt;
  if (SET.state === 'gap') {
    SET.t += dt; if (SET.t > SET.gap && SET.next) { const { s, b, i } = SET.next; if (!s) { SET.i = i; SET.t = 0; SET.gap = 20; if (SET.list?.length) prep(i + 1); return; } SET.song = s; SET.i = i; SET.t = 0; SET.state = 'play'; crowdClap.t = 0; if (!SET.free) play(b); for (const m of BAND) m.reset?.(); }
    // tuning up
    if (SET.i >= 0 && !SET.free && ac() && AU.g && (SET.tune = (SET.tune ?? 3) - dt) <= 0 && SET.t < SET.gap - 2.2) { const O = [82.4, 110, 146.8, 196, 246.9, 329.6], f = O[Math.floor(R() * 6)]; SET.tune = 0.9 + R() * 1.5; pluck(ac().currentTime, f * (R() < 0.3 ? 2 : 1), 0.10, 1.6, R() < 0.55 ? 0.012 + R() * 0.02 : 0); if (R() < 0.18) thud(ac().currentTime + 0.4, 55, 0.12); }
  } else if (SET.state === 'play') {
    const A = ac(); SET.t += dt; if (!SET.free && AU.src && A && A.state === 'running') { const a = A.currentTime - AU.t0 - (A.outputLatency || 0) * 0.6, e = a - SET.t; if (Math.abs(e) > 0.09) SET.t = a; else SET.t += e * Math.min(1, dt * 4); }
    const S = SET.song; if (SET.t >= S.len - 0.4 && !SET.clapped) { SET.clapped = true; crowdClap.t = 4.6 + R(); if (!SET.free) clap(); } if (SET.t >= S.len) { const last = (SET.i + 1) % (SET.list?.length || 1) === 0; SET.state = 'gap'; SET.t = 0; SET.gap = last ? 24 : 9.5; SET.tune = 2.8; SET.clapped = false; hush(0.02); AU.buf = null; AU.bufOf = null; prep(SET.i + 1); }
    const G = S.grid; let g = G[0]; for (const q of G) if (q[0] <= SET.t) g = q; const b = g[2] + (SET.t - g[0]) / Math.max(0.01, g[1] - g[0]) * g[3]; SET.beat = Math.max(0, Math.floor(b)); SET.phase = b - Math.floor(b); let sc = ['', 0], ne = S.len; for (const q of S.sec) { if (q[0] <= SET.t) { sc = [q[1], q[0]]; } else { ne = q[0]; break; } } SET.sec = sc[0]; SET.secT = SET.t - sc[1]; SET.secLen = ne - sc[1];
  }
}
export const playing = () => SET.state === 'play';

// ================================================================ the players
const pickTip = {}, WRv = side => side === 'left' ? new V3(-0.012, -0.03, 0.125) : new V3(0.012, -0.03, 0.125);
// how a guitar hangs off them: in the trunk's own frame
const HANG = { lead: { at: [-0.125, 0.035, 0.185], up: 0.36, out: 0.2 }, rhythm: { at: [-0.125, 0.015, 0.19], up: 0.31, out: 0.2 }, bass: { at: [-0.2, 0.02, 0.185], up: 0.4, out: 0.24 } };
// the left hand on the neck: which way the hand points and faces, in the instrument's space
const NF = new V3(-0.14, 0.74, 0.66).normalize(), NN = new V3(0.02, 0.66, -0.75), NQ = new Q(); handQuat('L', NF, NN, NQ);
const SOLVES = new Map(); let KN = null, THB = null;
// Every fingertip to its place on the board, by feel: a few rounds of small changes to three joints a finger.
// W: where the wrist is in the instrument's space; T: four targets (or null: hover)
function solveFingers(key, W, T) {
  let J = SOLVES.get(key); if (J) return J; const base = poseOf('fret'); J = { f: base.f.map(a => a.slice()), tq: base.tq, t1: base.t1, t2: base.t2, cup: 0.12, swell: 0.5 }; const iq = NQ.clone().invert(), w = WRv('left'), G = T.map(t => t && t.clone().sub(W).applyQuaternion(iq).add(w)), tip = [0, 1, 2, 3].map(() => new V3()), e = new V3(), lim = [[-0.25, 1.55], [0.05, 1.8], [0.03, 1.2], [-0.3, 0.3]];
  const run = () => { RIG.fk(J); for (let i = 0; i < 4; i++) RIG.toRoot(RIG.FK[i][3], 'left', tip[i]); };
  for (let it = 0; it < 16; it++) {
    run(); const p0 = tip.map(v => v.clone()), E = p0.map((p, i) => G[i] && G[i].clone().sub(p)); if (E.every(x => !x || x.length() < 0.0012)) break; const g = [[], [], []], h = 0.02;
    for (let k = 0; k < 3; k++) { const sv = J.f.map(a => a.slice()); for (const a of J.f) { if (k === 0) a[0] += h; else if (k === 1) { a[1] += h; a[2] += h * 0.62; } else a[3] += h; } run(); for (let i = 0; i < 4; i++) g[k].push(tip[i].clone().sub(p0[i]).divideScalar(h)); J.f = sv; }
    for (let i = 0; i < 4; i++) { if (!E[i]) continue; const A = [0, 1, 2].map(a => [0, 1, 2].map(b => g[a][i].dot(g[b][i]) + (a === b ? 4e-5 : 0))), y = [0, 1, 2].map(a => g[a][i].dot(E[i])), x = solve3(A, y), f = J.f[i]; f[0] = clamp(f[0] + clamp(x[0], -0.35, 0.35), ...lim[0]); f[1] = clamp(f[1] + clamp(x[1], -0.35, 0.35), ...lim[1]); f[2] = clamp(f[2] + clamp(x[1], -0.35, 0.35) * 0.62, ...lim[2]); f[3] = clamp(f[3] + clamp(x[2], -0.15, 0.15), ...lim[3]); }
  }
  // fingers with nothing to do hang just over the strings, following their neighbours
  for (let i = 0; i < 4; i++) if (!T[i]) { const n = [i - 1, i + 1].filter(q => T[q]); if (n.length) { const a = J.f[n[0]]; J.f[i] = [a[0] - 0.16, a[1] * 0.9, a[2] * 0.9, base.f[i][3]]; } }
  if (SOLVES.size > 900) SOLVES.clear(); SOLVES.set(key, J); return J;
}
function solve3(A, y) { const [a, b, c] = A, d = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]) || 1e-12, D = (p, q, r) => (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / d, s = k => [a, b, c].map((r, i) => r.map((v, j) => j === k ? y[i] : v)); return [0, 1, 2].map(k => D(...s(k))); }
const kn = () => { if (!KN) { RIG.fk(poseOf('fret')); KN = [1, 2].reduce((v, i) => v.add(RIG.toRoot(RIG.FK[i][0], 'left', new V3())), new V3()).multiplyScalar(0.5).sub(WRv('left')); } return KN; };
const fretAt = (I, p) => { const f = Math.floor(p), k = p - f, x = q => q <= 0 ? I.L + 0.03 : lerp(fretX(I, q), fretX(I, q - 1), 0.3); return lerp(x(f), x(f + 1), k); };
// the wrist for a hand whose first finger is at fret p, reaching for strings about y
function neckWrist(I, p, y, out) { const x = lerp(fretAt(I, p), fretAt(I, p + 3), 0.45); return out.copy(kn()).applyQuaternion(NQ).negate().add(t4.set(x, -lerp(I.half[0], I.half[1], x / I.L) - 0.026 + (y + 0.02) * 0.42, 0.017)); }

// the jointed hand without the bare forearm it comes with: theirs is on their own arm, sleeve and all
let CUT = null;
function noForearm(h) {
  const m = h.userData.skinMesh; h.updateMatrixWorld(true);
  if (!CUT) { const G = m.geometry, I = G.index, W = h.userData.wristPoint, v = new V3(), z = new Float32Array(G.attributes.position.count), idx = []; for (let i = 0; i < z.length; i++) { m.getVertexPosition(i, v); z[i] = v.applyMatrix4(m.matrixWorld).z - W.z; } for (let k = 0; k < I.count; k += 3) { const a = I.getX(k), b = I.getX(k + 1), c = I.getX(k + 2); if (Math.max(z[a], z[b], z[c]) < 0.022) idx.push(a, b, c); } CUT = { G, idx }; }
  const g = new THREE.BufferGeometry(); for (const n in CUT.G.attributes) g.setAttribute(n, CUT.G.attributes[n]); g.setIndex(CUT.idx); g.boundingSphere = CUT.G.boundingSphere; m.geometry = g;
}
class Picker {   // a guitarist or a bass player
  constructor(part) { this.once = true; this.part = part; this.I = part === 'bass' ? BAS : GTR; this.G = new M4(); this.Gq = new Q(); this.Gp = new V3(); this.i = 0; this.W = new V3(); this.J = null; this.pp = 3; this.yy = 0; this.wob = 0; this.step = 0; this.mood = 0; this.py = 0; }
  reset() { this.i = 0; }
  build(C) {
    const o = { lead: { out: 'l', col: 0x8a2a10, edge: 0xc8701c, neck: 0x6a3420, hcol: 0x141210, board: 0x24140e, head: '3', pu: [0.035, 0.145], puc: 0xc8ccd0, hum: true, knobs: [[-0.08, -0.095], [-0.12, -0.07], [-0.035, -0.115], [-0.075, -0.135]], kc: 0xc89040 }, rhythm: { out: 's', col: 0x1c4a4a, guard: 0xe8e0cc, neck: 0xe0b880, board: 0xc89a5c, head: '6', pu: [0.03, 0.085, 0.145], puc: 0xf0ead8, knobs: [[-0.02, -0.085], [-0.055, -0.105], [-0.09, -0.12]], kc: 0xf0ead8 }, bass: { out: 'p', col: 0x18181a, guard: 0x7a2418, neck: 0xd8b078, board: 0x2c1a12, head: '4', pu: [0.11, 0.2], knobs: [[-0.03, -0.09], [-0.07, -0.11], [-0.11, -0.12]] } }[this.part], g = instrument(this.I, o), c = C.lightAt(this.p.pup.x, SY + 1.1, this.p.pup.z, new THREE.Color()), a = g.attributes.color; for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * c.r * 1.15, a.getY(i) * c.g * 1.15, a.getZ(i) * c.b * 1.15);
    this.mesh = new THREE.Mesh(g, propMaterial()); this.mesh.name = 'kit:bar:' + this.part; this.mesh.matrixAutoUpdate = false; C.group.add(this.mesh);
    const h = this.hand = AV.buildHand('left', { forearm: false, skinMat: new THREE.MeshLambertMaterial({ color: 0xffffff }) }); h.userData.cuff.visible = false; noForearm(h); h.name = 'kit:bar:fret'; h.visible = false; C.group.add(h);
  }
  hang(u) { const H = HANG[this.part], s = this.p.d.s; u.q.t.setFromAxisAngle(Y, u.yaw + u.P.twist).multiply(q1.setFromAxisAngle(X, u.P.lean)).multiply(q1.setFromAxisAngle(Z, u.P.side)); u.at(u.P.pel, this.Gp).add(t1.set(H.at[0] * s, H.at[1] * s, H.at[2] * s + (this.p.d.female ? -0.01 : 0)).applyQuaternion(u.q.t)); this.Gq.copy(u.q.t).multiply(q1.setFromAxisAngle(Y, -H.out)).multiply(q1.setFromAxisAngle(Z, H.up + this.mood * 0.12)); this.G.compose(this.Gp, this.Gq, t2.set(1, 1, 1)); }
  pose(p, dt, C) {
    this.p = p; if (!this.mesh) this.build(C); const u = p.pup, P = u.P, I = this.I, live = playing(), t = SET.t, S = SET.song, E = live ? S[this.part] : null, sec = SET.sec, ph = SET.phase * TAU, big = live ? (/chorus|solo|last|head|riff/.test(sec) ? 1 : /stops/.test(sec) && this.part !== 'lead' ? 0.12 : 0.6) * (t < S.first ? 0.25 : 1) : 0;
    this.mood += ((live && this.part === 'lead' && /solo|stops/.test(sec) ? 1 : 0) - this.mood) * Math.min(1, dt * 1.4); const nod = Math.cos(ph), slow = live && S.bpm < 70;
    // weight on the beat, a knee going, the head with it
    const A = big * (slow ? 0.55 : 1); this.amp = lerp(this.amp ?? 0, A, Math.min(1, dt * 3)); const a = this.amp; P.pel = [Math.sin((SET.beat + SET.phase) * PI) * 0.016 * a, 0.955 - 0.012 * a - nod * 0.011 * a, 0]; P.foot.L = [0.17, 0.07, 0.07]; P.foot.R = [-0.15, 0.07, -0.05]; P.knee = 0.22; P.lean = 0.03 + 0.03 * a * nod + (this.part === 'lead' ? -0.12 * this.mood : 0.05 * a); P.twist = Math.sin((SET.beat + SET.phase) * PI / 2) * 0.05 * a + (this.part === 'bass' ? -0.16 : this.part === 'rhythm' ? 0.12 : 0); P.side = Math.sin((SET.beat + SET.phase) * PI) * 0.025 * a;
    if (live) { P.foot.R[1] += 0; P.foot.L[1] = 0.07 + Math.max(0, -nod) * 0.02 * a; } P.hp += 0.12 * a * (0.5 + 0.5 * nod);
    if (this.part === 'lead') { const k = this.step = lerp(this.step, this.mood > 0.5 ? 1 : 0, Math.min(1, dt * 1.6)); const x0 = PL.gtrR[0], z0 = PL.gtrR[1]; u.x = lerp(x0, x0 - 0.5, k); u.z = lerp(z0, z0 + 0.42, k); if (k > 0.02 && k < 0.98) { P.foot.L[2] += Math.sin(k * PI * 3) * 0.12; P.foot.R[2] -= Math.sin(k * PI * 3) * 0.12; P.foot.L[1] += Math.max(0, Math.sin(k * PI * 2)) * 0.05; } }
    // who they look at: the neck when it's hard, each other, the room
    const r = Math.sin(p.t * 0.29 + p.seed) + Math.sin(p.t * 0.17 + p.seed * 3) * 0.7; this.hang(u); const nk = t1.set(I.L * 0.8, 0, 0).applyMatrix4(this.G); this.eye ??= new V3(); const dr = BAND.find(m => m.p?.id === 'drummer')?.p; if (!live && SET.state === 'gap' && SET.i >= 0) this.eye.set(I.L + 0.08, 0, 0).applyMatrix4(this.G); else if (live && t < S.first && dr) this.eye.copy(dr.d.p.head.pos); else if (r < -0.35 || this.mood > 0.6 && r < 0.6) this.eye.copy(nk); else if (r < 0.1 && dr) this.eye.copy(dr.d.p.head.pos); else this.eye.set(u.x + Math.sin(p.t * 0.21 + p.seed) * 2.5, 1.35, u.z + 4.5); p.watch(this.eye);
    this.fret(p, u, P, I, E, t, dt); this.pick(p, u, P, I, E, t, dt);
  }
  fret(p, u, P, I, E, t, dt) {
    const K = this.kL ??= { p: new V3(), q: new Q() }; let pf = 3, y = 0, J = null, hold = false, e = null;
    if (E?.length) {
      const i = this.i = at(E, t + 0.004, this.i); e = E[i]; const n = E[i + 1], on = t >= E[0].t - 0.4; if (t < E[0].t) { pf = E[0].p; y = stringY(I, E[0].h[0]?.[0] ?? 2, I.L * 0.7); if (on) J = e; } else {
        pf = e.p; y = stringY(I, e.h[0]?.[0] ?? e.s0, I.L * 0.7); J = e; hold = t < e.t + e.d + 0.03;
        if (n) { const ny = stringY(I, n.h[0]?.[0] ?? n.s0, I.L * 0.7), w = Math.min(0.15, (n.t - e.t) * 0.6), k = ease((t - (n.t - w)) / (w * 0.85)); if (n.h.length) { pf = lerp(pf, n.p, k); y = lerp(y, ny, k); } if (k > 0.45) { J = n; hold = true; } } }
      // a long note gets some wrist on it
      const lng = e.one && e.d > 0.34 && t > e.t + 0.14 && t < e.t + e.d; this.wob = lerp(this.wob, lng ? 1 : 0, Math.min(1, dt * 9));
    } else if (SET.state === 'gap' && SET.i >= 0 && SET.t > 1.5 && SET.t < SET.gap - 2.5) {   // up at the pegs
      const k = Math.sin(p.t * 0.6 + p.seed) * 0.03; t1.set(I.L + 0.075 + k, 0.03, -0.1).applyMatrix4(this.G); t2.set(0.05, 0.75, 0.55).applyQuaternion(this.Gq); t3.set(-0.2, 0.3, -0.9).applyQuaternion(this.Gq); p.lay('L', t1, t2, t3, 'dart', { el: 0.5 }); this.hand.visible = false; this.liveL = false; return;
    }
    this.pp = pf; this.yy = y; const s = p.d.s;
    neckWrist(I, pf, y, this.W); const W0 = t3.copy(this.W); this.W.x += Math.sin(p.t * TAU * 5.6) * 0.0028 * this.wob; K.p.copy(this.W).applyMatrix4(this.G); K.q.copy(this.Gq).multiply(NQ); P.hand.L = { p: K.p, q: K.q, n: 'fret', el: 0.28, eb: -0.1 };
    // the fingers themselves
    const near = !p.low && p.vis; this.liveL = near; this.hand.visible = near; if (!near) return; p.skip = 'L';
    let j; if (J && J.h.length && Math.abs(pf - J.p) < 0.4) { const key = this.part[0] + J.p + '|' + J.h.map(h => h.join('.')).join(',') + (hold ? '' : 'u'); j = SOLVES.get(key); if (!j) { const yj = stringY(I, J.h[0][0], I.L * 0.7), w = neckWrist(I, J.p, yj, new V3()), T = [null, null, null, null]; for (const [st, f, fi] of J.h) { const x = fretAt(I, f), q = new V3(x, stringY(I, st, x), hold ? 0.0062 : 0.014); if (T[fi]) T[fi].lerp(q, 0.5); else T[fi] = q; } j = solveFingers(key, w, T); } } else { const key = this.part[0] + 'rest' + Math.round(pf); j = SOLVES.get(key); if (!j) { const p1 = Math.max(1, Math.round(pf)), w = neckWrist(I, p1, 0, new V3()), T = [0, 1, 2, 3].map(i => { const x = fretAt(I, p1 + i * 0.8); return new V3(x, 0.004 - i * 0.004, 0.016); }); j = solveFingers(key, w, T); } }
    this.hand.userData.poseJoints(j, 1 - Math.exp(-dt * 42));
  }
  // once the arms have gone where they can: the instrument, and the jointed hand on the end of the wrist
  post(p, dt, C) {
    if (!this.mesh) return; if (p.on) { this.mesh.matrix.copy(this.G); this.mesh.matrixWorldNeedsUpdate = true; } else if (!this.down) this.dropIt(dt); else this.lie(dt); const h = this.hand; if (!p.on) h.visible = false; this.mesh.visible = p.vis || !p.on;
    if (h.visible) { const H = p.pup.hands.L; h.scale.setScalar(p.d.s); h.quaternion.copy(H.q); h.position.copy(H.pos).sub(t1.copy(h.userData.wristPoint).multiplyScalar(p.d.s).applyQuaternion(H.q)); h.userData.skin.color.copy(p.skin).multiply(p.look.light); }
  }
  // let go of: it swings down off the strap and hits the boards
  dropIt(dt) { this.down = { v: new V3(0, 0.2, 0.5), p: this.Gp.clone(), q: this.Gq.clone(), t: 0 }; if (this.p.d.base > 0.1 || true) this.lie(dt); }
  lie(dt) { const D = this.down; if (D.t > 2) return; D.t += dt; D.v.y -= 9.8 * dt; D.p.addScaledVector(D.v, dt); const fl = D.p.x > PL.stage.x0 && D.p.x < PL.stage.x1 && D.p.z < PL.stage.z1 ? SY : 0, f = q2.setFromAxisAngle(Y, this.p.pup.yaw + 0.5).multiply(q3.setFromAxisAngle(X, -HP)); D.q.slerp(f, Math.min(1, dt * (D.p.y < fl + 0.4 ? 14 : 4))); if (D.p.y < fl + 0.06) { D.p.y = fl + 0.06; D.v.set(D.v.x * 0.4, Math.abs(D.v.y) > 1 ? -D.v.y * 0.2 : 0, D.v.z * 0.4); } this.mesh.matrix.compose(D.p, D.q, t2.set(1, 1, 1)); this.mesh.matrixWorldNeedsUpdate = true; }
  pick(p, u, P, I, E, t, dt) {
    const K = this.kR ??= { p: new V3(), q: new Q() }, bs = this.part === 'bass', x = bs ? 0.17 : 0.085; let y = 0.006, z = 0.004, roll = 0, fi = 0, dip = 0;
    if (E?.length) {
      const i = this.i, e = E[i], n = E[i + 1], yo = (e, w) => { const d = e.dir, a = stringY(I, d > 0 ? e.s0 : e.s1, x), b = stringY(I, d > 0 ? e.s1 : e.s0, x), o = e.s0 === e.s1 ? 0.0065 : 0.014; return w ? b - d * o : a + d * o; }, sw = e.s0 === e.s1 ? 0.035 : 0.06;
      if (t < e.t) { const k = ease((t - (e.t - 0.25)) / 0.22); y = lerp(0.02, yo(e, 0), k); } else { const k = (t - e.t) / sw; if (k < 1) { y = lerp(yo(e, 0), yo(e, 1), k); roll = -e.dir * 0.12 * Math.sin(k * PI); } else { y = yo(e, 1); if (n) { const g = n.t - e.t - sw, q = ease((t - e.t - sw) / Math.max(0.03, Math.min(g * 0.9, 0.3))); y = lerp(y, yo(n, 0), q); if (n.t - e.t > 0.6 && q > 0.2) z += 0.008; } } }
      fi = i & 1; dip = t >= e.t ? Math.max(0, 1 - (t - e.t) / 0.09) : 0; if (n && n.t - t < 0.06) dip = Math.max(dip, 0); if (bs) y = stringY(I, e.s0, x);
    } else if (SET.state === 'gap' && SET.i >= 0) { const k = p.t * 0.9 % 1; y = 0.02 - k * 0.04; }
    this.py = y;
    if (bs) {   // two fingers walking, the thumb on the pickup
      t2.set(0.42, -0.72, -0.55).normalize(); t3.set(-0.1, -0.1, -1); if (!pickTip.b) { RIG.fk(poseOf('relax')); pickTip.b = RIG.toRoot(RIG.FK[1][3], 'right', new V3()).sub(WRv('right')); } handQuat('R', t2, t3, q1); q1.multiply(q2.setFromAxisAngle(X, 0.1 + (fi ? -1 : 1) * 0.1 * dip)); t1.set(x + (fi ? 0.008 : -0.008), y + 0.004 + 0.012 * dip, 0.007); K.p.copy(pickTip.b).applyQuaternion(q1).negate().add(t1).applyMatrix4(this.G); K.q.copy(this.Gq).multiply(q1); P.hand.R = { p: K.p, q: K.q, n: 'relax', el: 0.75, eb: 0.5, eu: 0.25 };
    } else {
      t2.set(0.8, -0.56, -0.2).normalize(); t3.set(-0.05, 0.12, -1); if (!pickTip.g) { RIG.fk(poseOf('pick')); const a = RIG.toRoot(RIG.FK[4][3], 'right', new V3()), b = RIG.toRoot(RIG.FK[0][3], 'right', new V3()); pickTip.g = a.lerp(b, 0.5).sub(WRv('right')); } handQuat('R', t2, t3, q1); q1.multiply(q2.setFromAxisAngle(Z, roll)); t1.set(x, y, z + 0.014); K.p.copy(pickTip.g).applyQuaternion(q1).negate().add(t1).applyMatrix4(this.G); K.q.copy(this.Gq).multiply(q1); P.hand.R = { p: K.p, q: K.q, n: 'pick', el: 0.8, eb: 0.55, eu: 0.2 };
    }
  }
  gone(p, C) { }
}

// ---------------------------------------------------------------- the drummer
const STICK = 0.405, GRIP = 0.285;   // a stick, and how much of it is past the hand
class Drummer {
  constructor() { this.once = true; this.iL = this.iR = this.iK = 0; this.tip = { L: new V3(), R: new V3() }; this.dir = { L: new V3(0, 0, 1), R: new V3(0, 0, 1) }; this.sw = {}; this.hit = {}; this.o = new V3(); }
  reset() { this.iL = this.iR = this.iK = 0; }
  build(C) {
    const b = new PB(); b.lathe('wood', 0xe0c08c, [[0, 0], [0.0062, 0.002], [0.0072, 0.02], [0.0072, 0.3], [0.004, 0.378], [0.0032, 0.386], [0.0052, 0.394], [0.0046, 0.402], [0, 0.405]], { seg: 7 }); const c = C.lightAt(PL.drums[0], SY + 1, PL.drums[1], new THREE.Color()); this.st = new THREE.InstancedMesh(b.done(), propMaterial(), 2); this.st.frustumCulled = false; this.st.name = 'kit:bar:sticks'; for (let i = 0; i < 2; i++) this.st.setColorAt(i, c);
    const y = new PB(); y.lathe('brass', 0xf0d080, [[1, 0], [1, 0.004], [0.5, 0.05], [0.24, 0.085], [0.2, 0.15], [0.1, 0.2], [0.03, 0.21], [0.03, 0.2]], { seg: 28, edge: 0 }); y.lathe('brass', 0xb89850, [[0.03, 0.19], [0.2, 0.13], [0.5, 0.035], [1, -0.004]], { seg: 28, edge: 0 }); this.cy = new THREE.InstancedMesh(y.done(), propMaterial(), 5); this.cy.frustumCulled = false; this.cy.name = 'kit:bar:cymbals'; for (let i = 0; i < 5; i++) this.cy.setColorAt(i, C.lightAt(PL.drums[0], SY + 1.1, PL.drums[1] + 0.7, c)); C.group.add(this.st, this.cy); this.ring = { hat: 0, ride: 0, crash: 0, crash2: 0 };
  }
  w(v, out) { return out.set(PL.drums[0] + v[0], SY + v[1], PL.drums[1] + v[2]); }
  // where the tip lands for each drum, and how it comes in
  spot(k, S) {
    const j = S === 'L' ? 1 : -1; switch (k) { case 'click': return [j * 0.012, 1.18, 0.5, j * -0.75, 0.35]; case 'side': return [0.17, 0.665, 0.60, 0, 0]; case 'snare': return [0.17 + j * 0.025, 0.652, 0.5]; case 'hatopen': case 'hat': return [0.44, 0.868, 0.5]; case 'ride': return [-0.5, 1.005, 0.83]; case 'crash': return [0.46, 1.15, 0.84]; case 'crash2': return [-0.27, 1.275, 0.9]; case 'tomh': return [0.165 + j * 0.03, 0.872, 0.75]; case 'tomm': return [-0.185 + j * 0.03, 0.862, 0.75]; case 'toml': return [-0.5 + j * 0.03, 0.645, 0.45]; default: return [j * 0.15, 0.7, 0.5]; }
  }
  arm(S, p, E, t, dt) {
    const K = 'i' + S; let k0 = 'rest', k1 = null, a = 1, h = 0.05, e, n; const T = t1, j = S === 'L' ? 1 : -1;
    if (E?.length && t > E[0].t - 1.2) {
      if (t < E[0].t) { n = E[0]; k0 = n.k === 'click' ? 'click' : 'rest'; k1 = n.k; a = ease((t - (n.t - 0.6)) / 0.5); const q = clamp((n.t - t) / 0.3); h = 0.14 * Math.sin(clamp(q) * PI) + 0.03 * clamp(q * 4); }
      else { const i = this[K] = at(E, t, this[K]); e = E[i]; n = E[i + 1]; const g = n ? n.t - e.t : 9; k0 = e.k; if (g < 1.6) { k1 = n.k; const u = clamp((t - e.t) / g); a = ease((u - 0.12) / 0.66); const A = Math.min(/crash/.test(n.k) ? 0.3 : n.k === 'snare' ? 0.22 : 0.14, 0.03 + g * g * 2.6 + g * 0.12), A2 = n.k === 'side' ? 0.03 : A; h = A2 * Math.pow(Math.sin(Math.pow(u, 0.8) * PI), 0.9); } else { k1 = t > e.t + 0.5 ? 'rest' : e.k; if (k1 === 'rest') a = ease((t - e.t - 0.5) / 0.7); h = Math.min(0.09, (t - e.t) * 0.5); } if (t - e.t < 0.05 && this.hit[S] !== i) { this.hit[S] = i; this.struck(e.k); } }
    } else h = 0;
    const A = this.spot(k0, S), B = this.spot(k1 ?? k0, S); T.set(lerp(A[0], B[0], a), lerp(A[1], B[1], a) + h, lerp(A[2], B[2], a)); const side = (k1 ?? k0) === 'side' && a > 0.5 || k0 === 'side' && a < 0.5, clk = (k1 ?? k0) === 'click' || k0 === 'click' && a < 0.5;
    // the stick: from a hand out to the side and a bit above, pitched more the higher it's lifted
    const d = this.dir[S], sx = clk ? -j * 0.9 : side ? -0.75 : clamp((T.x - j * 0.2) * 1.1, -0.75, 0.75) + -j * 0.4, px = clk ? 0.5 : side ? 0.02 : -0.16 - h * 1.1 + 0.0; t2.set(sx, clk ? 0.35 : side ? -0.04 : px + h * 2.6, 1).normalize(); d.lerp(t2, 1 - Math.exp(-dt * 30)).normalize();
    const W = t3.copy(T).addScaledVector(d, -(side ? 0.2 : GRIP)); this.w([T.x, T.y, T.z], this.tip[S]); const y = p.pup.yaw; t4.set(W.x, W.y, W.z); const H = this['k' + S] ??= { p: new V3(), q: new Q(), g: new V3() }; this.w([W.x, W.y, W.z], H.g);
    // the hand on it: palm down and in, the stick across the fingers; the wrist a little behind
    const ra = j * 0.7, rc = Math.cos(ra), rs = Math.sin(ra); t1.set(d.x * rc + d.z * rs, d.y * 0.7 - 0.06, -d.x * rs + d.z * rc).normalize(); t2.set(-j * 0.35, -0.95, 0).addScaledVector(t1, -t2.set(-j * 0.35, -0.95, 0).dot(t1)).normalize(); handQuat(S, t1, t2, H.q); H.p.copy(H.g).addScaledVector(t1, -0.075).addScaledVector(t2, -0.028); p.pup.P.hand[S] = { p: H.p, q: H.q, n: 'stick', el: S === 'R' ? 1.15 : 0.8, eb: S === 'R' ? 0.1 : 0.35, eu: S === 'R' ? 0.28 : 0.12 };
  }
  struck(k) { if (k in this.ring) this.ring[k] = 1; else if (k === 'hatopen') this.ring.hat = 1; }
  pose(p, dt, C) {
    this.p = p; if (!this.st) this.build(C); const u = p.pup, P = u.P, live = playing(), t = SET.t, S = SET.song, ph = SET.phase * TAU, a = live && t > S.first - 0.1 ? 1 : 0; this.amp = lerp(this.amp ?? 0, a, Math.min(1, dt * 3)); u.x = PL.drums[0]; u.z = PL.drums[1] + 0.02; u.yaw = 0;
    p.sit(KIT.seat, { knee: 0.6, lean: 0.12 }); p.seat = KIT.seat; P.side = Math.sin((SET.beat + SET.phase) * PI) * 0.03 * this.amp; P.lean = 0.13 + 0.03 * Math.cos(ph) * this.amp; P.hp += 0.1 * (0.5 + 0.5 * Math.cos(ph)) * this.amp; const s = p.d.s;
    // feet: the kick, and the hat's pedal
    let kd = 0; if (live) { const E = S.kick, i = this.iK = atN(E, t + 0.02, this.iK); const l = t - (E[i] ?? -9), nx = (E[i + 1] ?? 99) - t; kd = l >= -0.02 && l < 0.07 ? 1 : clamp(1 - (l - 0.07) / 0.1); if (nx < 0.09) kd = Math.max(kd > 0.5 ? kd : 0, ease(1 - nx / 0.05)); } this.kd = kd; P.foot.R = [-0.1 / s, (0.115 - 0.022 * kd) / s, 0.5 / s]; const ho = live && S.drums.hatopen?.some(q => t > q - 0.05 && t < q + 0.22); this.open = lerp(this.open ?? 0, ho ? 1 : 0, Math.min(1, dt * 25)); P.foot.L = [(KIT.hat[0] - 0.03) / s, (0.105 + 0.03 * this.open + (live ? Math.max(0, Math.cos(ph)) * 0.012 : 0)) / s, 0.32 / s];
    this.arm('L', p, live ? S.sticks.L : null, t, dt); this.arm('R', p, live ? S.sticks.R : null, t, dt); if (live) P.twist = clamp((this.tip.R.x - PL.drums[0] + 0.1) * 0.12 + (PL.drums[0] - this.tip.L.x) * -0.05, -0.2, 0.2);
    this.o.set(PL.drums[0] + Math.sin(p.t * 0.4) * 1.5, 1.2 + (Math.sin(p.t * 0.23) > 0.2 ? -0.35 : 0.2), PL.drums[1] + 3); p.watch(this.o);
  }
  post(p, dt, C) {
    if (!this.st) return; const on = p.on; this.st.visible = p.vis || !on;
    if (on) ['L', 'R'].forEach((S, i) => { const H = this['k' + S], h = p.pup.hands[S]; t2.copy(h.pos).sub(H.p).add(H.g); const d = this.dir[S]; m1.compose(t2.addScaledVector(d, GRIP - STICK), q1.setFromUnitVectors(Y, d), t3.set(1, 1, 1)); this.st.setMatrixAt(i, m1); (this.lay ??= [])[i] = [t2.clone(), q1.clone()]; });
    else if ((this.fall = (this.fall ?? 0) + dt) < 1) this.lay?.forEach(([v, q], i) => { const k = this.fall; m1.compose(t2.set(v.x + (i ? -0.5 : 0.4) * k, Math.max(SY + 0.012, v.y + 1.2 * k - 4.9 * k * k), v.z + 0.4 * k), q1.copy(q).slerp(q2.setFromEuler(new THREE.Euler(HP, 0, i + 0.4)), Math.min(1, k * 2)), t3.set(1, 1, 1)); this.st.setMatrixAt(i, m1); }); this.st.instanceMatrix.needsUpdate = true;
    // cymbals ring down
    const T = SET.clock * 1; ['hat', 'hatB', 'ride', 'crash', 'crash2'].forEach((n, i) => { const k = n === 'hatB' ? 'hat' : n, [x, y, z, r] = KIT[k], g = this.ring[k], f = k === 'hat' ? 0.02 : 0.11; q1.copy(this['t' + k] ??= tiltQ(k)).multiply(q2.setFromEuler(E0.set(Math.sin(T * (k === 'ride' ? 13 : 17) + i) * f * g, 0, Math.cos(T * 11 + i) * f * 0.6 * g))); if (n === 'hatB') q1.multiply(q2.setFromAxisAngle(X, PI)); this.w([x, y + (n === 'hat' ? 0.004 + 0.016 * (this.open ?? 0) : n === 'hatB' ? 0.001 : 0), z], t1); m1.compose(t1, q1, t2.set(r, r * 0.82, r)); this.cy.setMatrixAt(i, m1); }); for (const k in this.ring) this.ring[k] *= Math.exp(-dt * 1.7); this.cy.instanceMatrix.needsUpdate = true; this.cy.visible = p.vis || !on;
  }
}
const E0 = new THREE.Euler(), atN = (a, t, i) => { i = clamp(i, 0, Math.max(0, a.length - 1)); while (i > 0 && a[i] > t) i--; while (i + 1 < a.length && a[i + 1] <= t) i++; return i; };

// ================================================================ who they are
export const BAND = [];
const strap = (PB2, col) => { const b = new PB2(), pts = [[0.12, -0.1, 0.16], [0.15, 0.06, 0.142], [0.14, 0.22, 0.1], [0.125, 0.284, 0.0], [0.11, 0.2, -0.112], [0.0, 0.0, -0.135], [-0.14, -0.14, -0.12], [-0.215, -0.22, 0.0], [-0.21, -0.25, 0.1]]; const c = new THREE.CatmullRomCurve3(pts.map(p => new V3(...p))), n = 26, P = [], U = [], I = [], N = []; for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), t = c.getTangentAt(i / n), o = new V3(p.x * 0.5, 0.25 * Math.max(0, p.y - 0.15) * 6, p.z).normalize(), s = new V3().crossVectors(t, o).normalize(); for (const k of [-1, 1]) { P.push(p.x + s.x * 0.026 * k + o.x * 0.005, p.y + s.y * 0.026 * k + o.y * 0.005, p.z + s.z * 0.026 * k + o.z * 0.005); N.push(o.x, o.y, o.z); U.push(i / n, k * 0.5 + 0.5); } if (i) { const a = i * 2; I.push(a - 2, a - 1, a, a - 1, a + 1, a); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; };
const leather = col => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 128, 64); for (let i = 0; i < 300; i++) { g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.2)' : 'rgba(255,255,255,.06)'; g.fillRect(R() * 128, R() * 64, 1 + R() * 5, 1); } g.strokeStyle = 'rgba(230,210,170,.4)'; g.setLineDash([3, 2]); for (const y of [5, 59]) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); } return c; };
const sleeves = (d, paint, col) => ({ upper: dye(d.bone.lUpperArm.mesh, 128, 256, paint, col), fore: dye(d.bone.lForearm.mesh, 128, 256, paint, col) });
const tee = (txt, c2) => (g, w, h) => { g.fillStyle = c2; g.textAlign = 'center'; g.font = 'bold 17px Impact, sans-serif'; g.save(); g.translate(w * 0.25, 0); g.scale(-1, 1); txt.forEach((s, i) => g.fillText(s, 0, h * 0.36 + i * 18)); g.restore(); };
export function cast() {
  const go = (id, part, at, opts, wear, exit) => ({ role: 'band', at: [at[0], at[1], part === 'bass' ? -0.18 : part === 'rhythm' ? 0.2 : 0], base: SY, female: !!opts.female, opts: { speed: 1, hp: 100, ...opts }, dress(d, f) { const b = part === 'drums' ? new Drummer() : new Picker(part); BAND.push(b); const p = CROWD.add(d, f, { id, wear, brain: b, exit }); b.p = p; } });
  fresh(); BAND.length = 0; if (SET.want) begin(true);
  return [
    go('lead', 'lead', PL.gtrR, { skin: 0xd8a888, hair: 0x3a2a1e, hairStyle: 4, beard: 3, shirt: 0x2a2a2c, pants: 0x27344a, scale: 1.0, muscle: 1.0, shoe: 1 }, d => ({ shirt: dye(d.torsoMesh, 512, 256, tee(['DEAD', 'RECKONING'], 'rgba(220,200,170,.7)')), wrap: vestCloth('#33465e', g => { g.fillStyle = '#d8c8a0'; g.font = 'bold 30px Impact'; g.textAlign = 'center'; g.fillText('LUGNUT', 256, 110); g.fillText('REVIVAL', 256, 142); }, { stitch: 'rgba(230,190,110,.5)' }), leather: leather('#3a2416'), kit: [{ on: 'torso', geo: vestGeo(d, { open: 0.42 }), cell: 'wrap' }, { on: 'torso', geo: strap(PB), cell: 'leather' }] }), [-3.75, -5.55]),
    go('rhythm', 'rhythm', PL.gtrL, { skin: 0x8a5a3c, hair: 0x141012, hairStyle: 1, beard: 2, shirt: 0xb8ac98, pants: 0x1c1e22, scale: 1.03, muscle: 1.15, shoe: 1 }, d => { const pl = plaid('#7a2018', '#241418', '#d8b060'); return { ...sleeves(d, pl, 0xffffff), wrap: (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; pl(c.getContext('2d'), 512, 256); return c; })(), leather: leather('#15130f'), kit: [{ on: 'torso', geo: vestGeo(d, { open: 0.5, from: 1, to: 25 }), cell: 'wrap' }, { on: 'torso', geo: strap(PB), cell: 'leather' }, { on: 'head', geo: capGeo(PB, 'plain', 0x2a2c24, 0x1c1e18), cell: 'white' }] }; }, [-6.6, -5.5]),
    go('bassist', 'bass', PL.bass, { skin: 0xe8c0a4, hair: 0x6a2418, hairStyle: 0, female: true, shirt: 0x161618, pants: 0x1a1c24, scale: 0.97, shoe: 1 }, d => ({ leather: leather('#6a1c14'), kit: [{ on: 'torso', geo: strap(PB), cell: 'leather' }] }), [-1.15, -7.2]),
    go('drummer', 'drums', PL.drums, { skin: 0xe0b090, hair: 0x2a1c12, hairStyle: 1, beard: 2, shirt: 0x4a4e48, pants: 0x3a4a5e, scale: 0.99, muscle: 1.2, shoe: 3 }, d => ({ kit: [{ on: 'head', geo: capGeo(PB, 'band', 0x8a1c14), cell: 'white' }] }), [-4.7, -5.5]),
  ];
}
// The band has the room to itself: the score and the playlist wait outside, and come back when you leave. If the game
// stops calling (the menu, a headset taken off), the music stops too and picks up from the same beat.
const ON = { last: 0, held: false, score: false, io: null, timer: 0 };
export function attach(io) {
  ON.io = io; begin(true); ON.last = performance.now();
  ON.timer ||= setInterval(() => {
    const S = ON.io?.S; if (S && S.map !== 'bar') { if (SET.want) begin(false); if (ON.score) { ON.score = false; if (S.follow && !score.on) score.enable(true); } return; }
    if (SET.want && !ON.held && performance.now() - ON.last > 700) { ON.held = true; hush(0.15); if (AU.g && ac()) { AU.g.gain.cancelScheduledValues(0); AU.g.gain.setTargetAtTime(0, ac().currentTime, 0.1); } }
  }, 350);
}
export function frame(t, dt) {
  ON.last = performance.now(); if (!SET.want) return; if (score.on) { ON.score = true; score.enable(false); }
  if (ON.held) { ON.held = false; if (SET.state === 'play' && !SET.free && AU.buf) play(AU.buf, SET.t); }
  dt = Math.min(dt, 0.1); setTick(dt); audioTick(dt);
  // anyone in the band hit, scared or running: it all stops
  if (!SET.dead && BAND.length && BAND.some(m => m.p && !m.p.on && (m.p.f.fear > 0.05 || !m.p.d.alive || m.p.d.state !== 'stand' || m.p.f.state !== 'calm'))) stopMess();
}
// a fresh night
function fresh() { for (const m of BAND) { m.mesh?.removeFromParent(); m.mesh?.geometry.dispose(); m.hand?.removeFromParent(); m.hand?.userData.skinMesh.geometry.dispose(); m.hand?.userData.dispose?.(); for (const o of [m.st, m.cy]) if (o) { o.removeFromParent(); o.geometry.dispose(); o.dispose(); } } }   // [mem] (the sticks, the cymbals and the hand's shape too)
