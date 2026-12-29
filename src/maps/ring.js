// [v71] THE PIT: a fight ring in the basement of an old boiler house. Brick walls, steam pipes, a raised ring with
// three ropes a side under one big hanging lamp, a crowd of adults who shouldn't be here, a chalkboard with tonight's
// odds, a bar made of pallets. The Brick fights here (bosses.js): gate(true) shuts the ropes behind you, gate(false)
// lets you out again. Built with the map kit; signs painted in code; raised floors from raised.js.
import * as THREE from '../../vendor/three.module.js';
import { addWorldTexture } from '../mapkit.js?v=66';
import { noise2, fbm, pixels, specks, scratches, blotches } from '../props.js?v=66';
import { Atlas, FX, txt, grime, HEAVY, COND, MONO, SANS, PI, TAU, HP } from './og_a.js?v=66';
import { Ground, at, looseKind, look, packer } from './raised.js?v=66';

const RY = 0.9, RP = 3.75, RR = 3.2, CEIL = 5.4, HW = 10.5, OP = 0.62;   // canvas height, platform half, ropes half, ceiling, room half, half the opening
const ROPES = [0.42, 0.82, 1.22];
const G = new Ground(), GH = G.hooks();

// ------------------------------------------------------------------ world pictures
addWorldTexture('rg_canvas', 7.5, 1024, (g, w, h, r) => {   // the canvas: one sheet, laced and stained, the club's mark in the middle
  const n = noise2(711);
  pixels(g, w, h, (u, v, x, y) => { const wv = ((x >> 1) + (y >> 1)) & 1 ? 4 : -4, k = 176 + 26 * fbm(u, v, 5, 4, n) + wv; return [k, k * 0.97, k * 0.88]; });
  blotches(g, w, h, r, 40, 'rgba(70,58,40,A)', 20, 110, 0.13); scratches(g, w, h, r, 90, '#5a5040', 50, 0.2); specks(g, w, h, r, 700, ['#4a1410', '#6a2018', '#3a3428'], 0.8, 3, 0.3, 0.7);
  for (let i = 0; i < 22; i++) { const x = w * (0.2 + r() * 0.6), y = h * (0.2 + r() * 0.6), s = 10 + r() * 34, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, `rgba(92,22,14,${0.25 + r() * 0.35})`); q.addColorStop(0.7, 'rgba(80,24,16,.2)'); q.addColorStop(1, 'rgba(80,24,16,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2); }
});
addWorldTexture('rg_skirt', 1.6, 512, (g, w, h, r) => {   // the skirt round the ring: black cloth in folds
  const n = noise2(712); pixels(g, w, h, (u, v, x, y) => { const f = 0.5 + 0.5 * Math.sin(u * TAU * 7 + 1.4 * n(x * 0.6, y * 0.2, 256)), k = 16 + 30 * f * f + 8 * fbm(u, v, 5, 3, n); return [k * 1.5, k * 0.55, k * 0.5]; });
  blotches(g, w, h, r, 10, 'rgba(120,110,90,A)', 10, 50, 0.1);
});

// ------------------------------------------------------------------ the signs
const A = new Atlas(2048, 1024, 77), PK = packer(A), cell = PK.cell;
cell('mark', 512, 512, (g, w, h, r) => {   // stencilled on the canvas
  g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(28,24,22,.8)'; g.lineWidth = 20; g.beginPath(); g.arc(w / 2, h / 2, w * 0.44, 0, TAU); g.stroke(); g.lineWidth = 5; g.beginPath(); g.arc(w / 2, h / 2, w * 0.385, 0, TAU); g.stroke();
  txt(g, 'THE', w / 2, h * 0.3, 74, 'rgba(28,24,22,.85)', { font: HEAVY }); txt(g, 'PIT', w / 2, h * 0.55, 200, 'rgba(120,20,14,.85)', { font: HEAVY });
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${0.2 + r() * 0.6})`; g.fillRect(r() * w, r() * h, 1 + r() * 7, 1 + r() * 3); } g.globalCompositeOperation = 'source-over';
});
cell('banner', 1024, 256, (g, w, h, r) => {
  g.fillStyle = '#14100e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,240,220,${r() * 0.03})`; g.fillRect(r() * w, 0, 4 + r() * 20, h); }
  g.strokeStyle = '#a8261c'; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28); txt(g, 'THE PIT', w / 2, h * 0.42, 150, '#e8dcc4', { font: HEAVY }); txt(g, 'NO GLOVES  ·  NO ROUNDS  ·  NO REFUNDS', w / 2, h * 0.8, 38, '#d8382a', { font: HEAVY, maxW: w - 90 }); grime(g, w, h, r, 1.4);
});
cell('odds', 640, 480, (g, w, h, r) => {   // the chalkboard
  g.fillStyle = '#1c2622'; g.fillRect(0, 0, w, h); for (let i = 0; i < 50; i++) { g.fillStyle = `rgba(220,230,220,${r() * 0.05})`; g.beginPath(); g.ellipse(r() * w, r() * h, 30 + r() * 90, 8 + r() * 24, r() * 3, 0, TAU); g.fill(); }
  const c = 'rgba(236,238,228,.88)', F = { font: '"Chalkboard SE", "Comic Sans MS", "Marker Felt", sans-serif' };
  txt(g, "TONIGHT", w / 2, 50, 50, c, F); g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.moveTo(60, 84); g.lineTo(w - 60, 88); g.stroke();
  const rows = [['THE BRICK', '1 - 9'], ['THE NEW GUY', '40 - 1'], ['new guy walks out', '65 - 1'], ['new guy gets carried', 'EVEN']]; rows.forEach(([a, b], i) => { const y = 136 + i * 66; txt(g, a, 50, y, i < 2 ? 44 : 34, i === 0 ? 'rgba(240,120,100,.92)' : c, { ...F, align: 'left' }); txt(g, b, w - 50, y, 42, c, { ...F, align: 'right' }); });
  txt(g, 'BRICK: 31 won, 0 lost', w / 2, 414, 34, 'rgba(240,210,120,.9)', F); g.strokeStyle = '#5a3a20'; g.lineWidth = 18; g.strokeRect(0, 0, w, h);
});
const bill = (name, top, a, b, col, foot) => cell(name, 288, 416, (g, w, h, r) => {
  g.fillStyle = '#e4d6b4'; g.fillRect(0, 0, w, h); g.fillStyle = col; g.fillRect(0, 0, w, 62); txt(g, top, w / 2, 32, 34, '#f4ead0', { font: HEAVY, maxW: w - 24 });
  // two fists meeting
  for (const s of [-1, 1]) { g.save(); g.translate(w / 2 + s * 42, h * 0.38); g.scale(s, 1); g.fillStyle = '#1a1614'; g.beginPath(); g.roundRect(-34, -34, 62, 66, 14); g.fill(); g.fillRect(24, -20, 80, 40); g.strokeStyle = '#e4d6b4'; g.lineWidth = 4; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-34, -16 + i * 17); g.lineTo(4, -16 + i * 17); g.stroke(); } g.restore(); }
  txt(g, a, w / 2, h * 0.6, 48, col, { font: HEAVY, maxW: w - 20 }); txt(g, 'v.', w / 2, h * 0.69, 24, '#1a1614', { font: HEAVY }); txt(g, b, w / 2, h * 0.78, 40, '#1a1614', { font: HEAVY, maxW: w - 20 }); txt(g, foot, w / 2, h * 0.91, 19, '#1a1614', { font: COND, maxW: w - 24 }); grime(g, w, h, r, 1.6);
});
bill('bill1', 'SATURDAY', 'THE BRICK', 'DOCKSIDE DAN', '#a8261c', 'Boiler house, back stairs. Cash only.');
bill('bill2', 'LAST MONTH', 'THE BRICK', '"TIN" MALLOY', '#24466a', 'Malloy is out of the hospital now.');
bill('bill3', 'OPEN CALL', 'THE BRICK', 'YOU?', '#2a5a3a', 'Last two minutes, win your bar tab.');
cell('rules', 384, 288, (g, w, h, r) => { g.fillStyle = '#e8e2d0'; g.fillRect(0, 0, w, h); txt(g, 'HOUSE RULES', w / 2, 40, 42, '#a8261c', { font: HEAVY }); ['1. You climb in, you fight.', '2. Nobody stops it.', '3. No guns in the ring.', '4. Adults only. No phones.', '5. Pay Lou before you bleed.'].forEach((s, i) => txt(g, s, 26, 92 + i * 40, 26, '#1a1614', { font: SANS, align: 'left', maxW: w - 40 })); grime(g, w, h, r, 1.3); });
cell('exit', 256, 96, (g, w, h) => { g.fillStyle = '#200604'; g.fillRect(0, 0, w, h); txt(g, 'EXIT', w / 2, h / 2 + 2, 70, '#ff3a24', { font: HEAVY, glow: '#ff2010', blur: 14 }); });
cell('beer', 512, 192, (g, w, h) => { g.fillStyle = '#06080c'; g.fillRect(0, 0, w, h); txt(g, 'COLD BEER', w / 2, h * 0.42, 78, '#ffd890', { font: HEAVY, glow: '#ff9020', blur: 22, maxW: w - 40 }); txt(g, 'warm, actually', w / 2, h * 0.78, 30, '#8ad0ff', { font: SANS, glow: '#2a80ff', blur: 10 }); });
cell('graff', 512, 224, (g, w, h) => { g.clearRect(0, 0, w, h); g.lineJoin = 'round'; for (const [s, x, y, c, z] of [['BRICK', 16, 116, '#c8302a', 108], ['31-0', 300, 196, '#e8e0d0', 70]]) { g.font = `bold ${z}px ${HEAVY}`; g.lineWidth = z * 0.12; g.strokeStyle = 'rgba(16,14,14,.9)'; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); } });
PK.pack();

const KINDS = () => {
  looseKind('rg_can', { name: 'Beer can', mass: 0.4 }, b => { b.cyl('chrome', 0xd0d4d8, 0.033, 0.12, { seg: 14 }); b.cyl('paint', 0x8a1c16, 0.0335, 0.07, { y: 0.025, seg: 14 }); });
  looseKind('rg_cup', { name: 'Plastic cup', mass: 0.1 }, b => { b.lathe('plastic', 0xb8201a, [[0, 0], [0.03, 0], [0.043, 0.115], [0.046, 0.12], [0.041, 0.118], [0.029, 0.006], [0, 0.006]], { seg: 14 }); });
  looseKind('rg_spit', { name: 'Spit bucket', mass: 1.4 }, b => { b.lathe('galv', 0xb8bcc0, [[0, 0], [0.11, 0], [0.14, 0.24], [0.15, 0.25], [0.135, 0.245], [0.106, 0.01], [0, 0.01]], { seg: 20 }); b.cyl('plain', 0x4a1814, 0.12, 0.01, { y: 0.09, seg: 18 }); });
};

// ------------------------------------------------------------------ the crowd (adults, all of them)
let CROWD = [], FIGHT = false, GATE = null;
function people(r) {
  const out = []; CROWD = [];
  const face = (x, z) => Math.atan2(-x, -z), add = (role, x, z, o = {}, extra = {}) => out.push({ role, at: [x, z, extra.yaw ?? face(x, z)], opts: look(r, o), ...extra });
  const fan = (x, z, style, o) => add('dancer', x, z, o, { style: 'sway', dress: (d, f) => { f.cheer = style; CROWD.push(d); } });
  fan(-5.6, -1.7, 'pump', { shirt: 0x2a3a2a }); fan(-5.5, 0.2, 'up', { shirt: 0x6a2a2a }); fan(-5.8, 2.0, 'pump', { shirt: 0x2a2a30 });
  fan(5.6, -1.9, 'up', { shirt: 0x3a4a6a }); fan(5.5, 0.0, 'pump', { shirt: 0x1a1a1a }); fan(5.9, 1.9, 'pump', { shirt: 0x7a6a4a });
  fan(-2.1, -5.6, 'pump', { shirt: 0x4a4a50 }); fan(-0.2, -5.4, 'up', { shirt: 0x5a2430 }); fan(1.9, -5.7, 'pump', { shirt: 0x2a4a4a });
  fan(-3.0, 5.7, 'pump', { shirt: 0x3a2a20 });
  add('clerk', 8.9, -7.2, { female: false, shirt: 0x1a1a1a }, { yaw: -HP });   // Lou, behind the bar
  return out;
}

// ------------------------------------------------------------------ the def
const START = [2.6, 8.6, 0.18];
let SWING = null;
const def = {
  key: 'ring', kit: true, name: 'The Pit', short: 'The Pit',
  blurb: 'a fight ring in the basement of an old boiler house: one lamp, three ropes, a loud crowd, and a man called the Brick who has never lost',
  half: 11, ceil: CEIL, seed: 3110,
  bg: 0x030202, fog: [0x060403, 9, 30],
  hemi: [0xffe8d0, 0x2a1c14, 0.85], sun: [0xffe0b8, 0.35],
  verb: { secs: 1.5, wet: 0.3, damp: 0.45 }, amb: 'basement',
  playerStart: START, startY: 0, dummySpots: [], peaceful: true,
  survivalSpots: [[-8, 0], [8, 1], [0, -8], [-7, 7], [7, 7], [-7, -7]],
  shot: { pos: [6.6, 3.1, 6.9], look: [-0.6, 1.2, -0.6] },
  folkN: 11, folkFar: [13, 5],
  ...GH,
  folk() { return people(Math.random); },
  build(k) { build(k); },
  // the ropes across the steps: shut while there's a fight on
  gate(on) { FIGHT = !!on; if (!GATE) return; GATE.shut.visible = FIGHT; GATE.open.visible = !FIGHT; GATE.boxes.forEach((b, i) => { const y = RY + ROPES[i] + (FIGHT ? 0 : 60); b.min.y = y - 0.03; b.max.y = y + 0.03; }); },
  frame(t) {
    if (SWING) { SWING.rotation.z = Math.sin(t * 0.9) * 0.02; SWING.rotation.x = Math.sin(t * 0.73 + 1) * 0.016; }
    for (const d of CROWD) { const f = d.folk; if (!f || !d.alive) continue; f.style = FIGHT ? f.cheer : 'sway'; if (FIGHT && d.hp > d.maxHp * 0.97 && !f.struck && f.state !== 'dead') { f.fear = 0; f.aimT = 0; } }   // (they came to see this)
  },
  clean() { GATE = null; SWING = null; FIGHT = false; CROWD = []; },
};
export default def;

// ------------------------------------------------------------------ building
function build(k) {
  window.lab?.BARE?.add('ring');
  G.R.length = 0; KINDS();
  k.step = 0.45; k.amb = [0x8a6a52, 0.17]; k.itemRef = 0.6; k.lightCell = 0.7; k.lightYs = [0.3, 1.0, 1.8, RY + 0.4, RY + 1.2, RY + 1.9, 3.6];
  const fx = new FX(k, A), D = k.det, Rr = (a, b) => k.rand(a, b);
  const sign = (c, x, y, z, face, w, h, t = 1, o) => fx.add('lit', c, x, y, z, face, w, h, t, o), glow = (c, x, y, z, face, w, h, t = 1, o) => fx.add('glow', c, x, y, z, face, w, h, t, o);
  for (const [x, z] of [...def.survivalSpots, START]) k.reserve(x, z, 0.5);

  // ------------------------------------------------ the room
  k.floor(-HW, -HW, HW, HW, 'concrete', { tint: [0.62, 0.58, 0.54] }); k.ceiling(-HW, -HW, HW, HW, 'concreteWall', { tint: [0.4, 0.37, 0.34] });
  k.wall(-HW, -HW, HW, -HW, CEIL, 'brick', { noB: true, tint: 0.8 }); k.wall(-HW, HW, HW, HW, CEIL, 'brick', { noA: true, tint: 0.8 }); k.wall(-HW, -HW, -HW, HW, CEIL, 'brick', { noB: true, tint: 0.8 }); k.wall(HW, -HW, HW, HW, CEIL, 'brick', { noA: true, tint: 0.8 });
  const W = HW - 0.1;
  for (const z of [-6.9, 6.9]) k.box(-HW, CEIL - 0.42, z - 0.13, HW, CEIL, z + 0.13, 'rust', { collide: false, faces: 'yzZ', tint: 0.5 });   // the girders
  for (const x of [-6.9, 6.9]) for (const z of [-6.9, 6.9]) {   // and the columns under them
    D.box('paint', 0x3a2420, 0.26, CEIL - 0.42, 0.03, { x, y: (CEIL - 0.42) / 2, z: z - 0.12 }); D.box('paint', 0x3a2420, 0.26, CEIL - 0.42, 0.03, { x, y: (CEIL - 0.42) / 2, z: z + 0.12 }); D.box('paint', 0x3a2420, 0.03, CEIL - 0.42, 0.22, { x, y: (CEIL - 0.42) / 2, z });
    D.box('concrete', 0x7a7470, 0.42, 0.16, 0.42, { x, y: 0.08, z, b: 0.01 }); D.box('paint', 0xc8a020, 0.27, 0.5, 0.275, { x, y: 1.1, z }); k.solid(x - 0.15, 0, z - 0.15, x + 0.15, CEIL, z + 0.15);
  }
  // steam pipes along the walls and overhead
  for (const [y, r, c, o] of [[4.5, 0.11, 0x8a7a66, 0.3], [4.15, 0.06, 0x7a3a24, 0.22], [3.95, 0.045, 0x5a5c5c, 0.2]]) { D.rod(r > 0.1 ? 'fabric' : 'rust', c, r, HW * 2, { x: 0, y, z: -W + o }); D.rod(r > 0.1 ? 'fabric' : 'rust', c, r, HW * 2, { x: -W + o, y: y + 0.02, z: 0, ry: HP, ord: 'YXZ' }); }
  for (let x = -9; x <= 9; x += 3) D.box('steel', 0x3a3632, 0.04, 0.9, 0.05, { x, y: 4.4, z: -W + 0.05 });
  for (const [x, z] of [[-8.6, -10.05], [3.4, -10.05]]) { D.rod('rust', 0x7a3a24, 0.05, 4.0, { x, y: 2.0, z, rz: HP }); D.torus?.('paint', 0xa8261c, 0.12, 0.018, { x, y: 1.4, z: z + 0.14 }); }
  // windows up at street level, blacked out
  for (const x of [-6.2, 6.2]) { D.box('paint', 0x2a2420, 1.7, 0.6, 0.06, { x, y: 4.75, z: W - 0.02, b: 0.01 }); D.box('plain', 0x0c1018, 1.5, 0.42, 0.02, { x, y: 4.75, z: W - 0.06 }); for (let i = -3; i <= 3; i++) D.rod('steel', 0x2a2826, 0.01, 0.44, { x: x + i * 0.22, y: 4.75, z: W - 0.08, rz: HP }); }

  // ------------------------------------------------ the ring
  k.reserve(0, 0, RP); G.slab(k, -RP, -RP, RP, RP, RY, 'rg_canvas', { sides: 'nswe', sideMat: 'rg_skirt', step: 0.35 });
  G.stairs(k, -OP - 0.1, RP, OP + 0.1, RP + 1.25, '-z', 0, RY, 'plywood', { n: 5, tint: 0.7, nosing: false });
  for (const s of [-1, 1]) k.box(s * (OP + 0.1), 0, RP, s * (OP + 0.14), 0.5, RP + 1.2, 'plywood', { collide: false, tint: 0.5 });
  k.reserve(0, RP + 1.2, 0.9);
  for (const [x, z, w, d] of [[0, RP + 0.015, RP * 2 + 0.06, 0.05], [0, -RP - 0.015, RP * 2 + 0.06, 0.05], [RP + 0.015, 0, 0.05, RP * 2], [-RP - 0.015, 0, 0.05, RP * 2]]) D.box('wood', 0x3a2618, w, 0.09, d, { x, y: RY - 0.05, z, b: 0.008 });
  fx.add('lit', 'mark', 0, RY + 0.006, 0, 'up', 2.6, 2.6, 0.95, { sub: [6, 6] });
  for (const [x, z, w, a] of [[1.4, -1.1, 0.9, 0.7], [-1.6, 0.9, 1.2, 0.75], [-0.5, -2.2, 0.7, 0.6], [2.3, 1.9, 0.6, 0.55], [-2.5, -2.4, 0.8, 0.7]]) k.decal('oldblood', x, RY + 0.009, z, 'floor', w, w * 0.8, Rr(0, 6), a);
  // corner posts: steel, a pad on the inside (one red, one blue, two black)
  [[-1, -1, 0xa8261c], [1, 1, 0x24466a], [1, -1, 0x1c1a1a], [-1, 1, 0x1c1a1a]].forEach(([sx, sz, c]) => {
    const x = sx * RR, z = sz * RR; D.cyl('steel', 0x6a6c6e, 0.05, 1.5, { x, y: RY, z, seg: 14 }); D.sphere('chrome', 0xb8bcc0, 0.055, { x, y: RY + 1.51, z });
    D.box('leather', c, 0.2, 1.0, 0.14, { x: x - sx * 0.09, y: RY + 0.84, z: z - sz * 0.09, ry: sx * sz > 0 ? PI / 4 : -PI / 4, b: 0.045, ord: 'YXZ' }); k.solid(x - 0.09, RY, z - 0.09, x + 0.09, RY + 1.5, z + 0.09);
    for (const y of ROPES) for (const [ax, az] of [[1, 0], [0, 1]]) D.rod('steel', 0x8a8e90, 0.012, 0.16, { x: x - sx * 0.1 * ax, y: RY + y, z: z - sz * 0.1 * az, ry: az ? HP : 0, ord: 'YXZ' });
  });
  // the ropes: three a side, taped, with a little sag. Thin solids, so a shot or a thrown bottle goes between them
  const RC = [0xb8261c, 0xd8d0c0, 0x24466a];
  const rope = (x0, z0, x1, z1, i) => { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.8)), y = RY + ROPES[i], pts = []; for (let j = 0; j <= n; j++) { const u = j / n; pts.push([x0 + (x1 - x0) * u, y - 0.03 * 4 * u * (1 - u), z0 + (z1 - z0) * u]); } D.tube('fabric', RC[i], pts.length > 2 ? pts : [pts[0], [(x0 + x1) / 2, y - 0.02, (z0 + z1) / 2], pts[1]], 0.021, { seg: 8, n: 16 }); k.solid(Math.min(x0, x1) - 0.03, y - 0.03, Math.min(z0, z1) - 0.03, Math.max(x0, x1) + 0.03, y + 0.03, Math.max(z0, z1) + 0.03, { shadow: false }); };
  for (let i = 0; i < 3; i++) { rope(-RR, -RR, RR, -RR, i); rope(-RR, -RR, -RR, RR, i); rope(RR, -RR, RR, RR, i); rope(-RR, RR, -OP, RR, i); rope(OP, RR, RR, RR, i); }
  for (const s of [-1, 1]) { D.rod('steel', 0x6a6c6e, 0.022, 1.34, { x: s * OP, y: RY + 0.67, z: RR, rz: HP }); k.solid(s * OP - 0.03, RY, RR - 0.03, s * OP + 0.03, RY + 1.34, RR + 0.03, { shadow: false }); }
  // the way in: three ropes that clip across (gate)
  { const mk = f => { const g = new THREE.Group(); ROPES.forEach((y, i) => { const pts = f(y).map(p => new THREE.Vector3(...p)); const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.021, 8), new THREE.MeshLambertMaterial({ color: RC[i] })); g.add(m); }); k.group.add(g); return g; };
    const shut = mk(y => [[-OP, RY + y, RR], [0, RY + y - 0.02, RR], [OP, RY + y, RR]]), open = mk(y => [[-OP, RY + y, RR], [-OP - 0.03, RY + y - 0.32, RR + 0.06], [-OP - 0.05, RY + Math.max(0.05, y - 0.85), RR + 0.08]]);
    const boxes = ROPES.map(y => k.solid(-OP, RY + y + 60 - 0.03, RR - 0.03, OP, RY + y + 60 + 0.03, RR + 0.03, { shadow: false })); shut.name = 'ring:shut'; open.name = 'ring:open'; GATE = { shut, open, boxes }; def.gate(false); }
  // stools and buckets in the corners, outside the ropes
  k.place('stool', -4.4, 0, -4.4, 0.4); k.place('stool', 4.4, 0, 4.4, 0.2); k.place('rg_spit', -4.9, 0, -4.1, 0); k.place('rg_spit', 4.9, 0, 4.0, 0);

  // ------------------------------------------------ the lamp over it: a big enamel shade on a chain, four bulbs
  { const y = 4.15, g = new THREE.Group(); g.position.set(0, CEIL, 0); k.group.add(g); g.name = 'ring:lamp'; SWING = g;
    const pro = [[0.06, 0.5], [0.12, 0.46], [0.3, 0.3], [0.78, 0.04], [0.82, 0]].map(([r, h]) => new THREE.Vector2(r, h));
    const out = new THREE.Mesh(new THREE.LatheGeometry(pro, 36), new THREE.MeshLambertMaterial({ color: 0x1e3a2c, side: THREE.BackSide })), inn = new THREE.Mesh(out.geometry, new THREE.MeshBasicMaterial({ color: 0xfff0cc, side: THREE.FrontSide }));
    for (const m of [out, inn]) { m.position.y = y - CEIL; g.add(m); }
    const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, CEIL - y - 0.5, 6), new THREE.MeshLambertMaterial({ color: 0x2a2826 })); ch.position.y = (y + 0.5 - CEIL) / 2; g.add(ch);
    const bm = new THREE.MeshBasicMaterial({ color: 0xfffbe8 }), bg = new THREE.SphereGeometry(0.07, 14, 10); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(bg, bm); b.position.set(Math.cos(i * HP + 0.7) * 0.32, y - CEIL + 0.09, Math.sin(i * HP + 0.7) * 0.32); g.add(b); }
    k.lamp(0, y - 0.12, 0, 0xffe2b0, 8.5, 14); k.shade(-0.75, y + 0.12, -0.75, 0.75, y + 0.2, 0.75); k.halo(0, y - 0.05, 0, 0xffe0a8, 1.7, [1.5, 0.7]); }
  // bare bulbs round the walls
  for (const [x, z, p] of [[-8.2, -7.8, 1.0], [-8.4, 0.5, 0.9], [-7.6, 8.2, 0.9], [2.4, 9.0, 1.2], [8.6, 7.2, 0.9], [0.2, -9.2, 1.1]]) { D.rod('rubber', 0x141210, 0.006, CEIL - 3.2, { x, y: (CEIL + 3.2) / 2, z, rz: HP }); D.cyl('plastic', 0x1a1816, 0.025, 0.07, { x, y: 3.15, z }); D.sphere('plain', 0xffe0a8, 0.04, { x, y: 3.11, z, glow: 2.8 }); k.lamp(x, 3.0, z, 0xffbc78, p * 2.3, 8.5); k.halo(x, 3.11, z, 0xffb060, 0.5); }

  // ------------------------------------------------ the walls
  sign('banner', 0, 3.1, -W + 0.02 + 0.42, '+z', 4.4, 1.1); D.rod('wood', 0x5a4028, 0.02, 4.6, { x: 0, y: 3.67, z: -W + 0.43 }); D.box('fabric', 0x14100e, 4.4, 1.1, 0.012, { x: 0, y: 3.1, z: -W + 0.43 });
  D.box('wood', 0x4a3220, 1.86, 1.4, 0.05, { x: -W + 0.04, y: 1.85, z: -3.4, ry: HP, ord: 'YXZ' }); sign('odds', -W + 0.075, 1.85, -3.4, '+x', 1.8, 1.35); k.lamp(-W + 0.9, 2.9, -3.4, 0xffe0b0, 0.7, 3);
  sign('bill1', -W + 0.01, 1.75, 2.4, '+x', 0.62, 0.9); sign('bill2', -W + 0.01, 1.7, 3.2, '+x', 0.62, 0.9, 1, { rot: 0.04 }); sign('bill3', W - 0.01, 1.75, 2.8, '-x', 0.62, 0.9, 1, { rot: -0.03 }); sign('bill1', W - 0.01, 1.7, 3.6, '-x', 0.62, 0.9); sign('bill3', -5.6, 1.7, W - 0.01, '-z', 0.62, 0.9);
  sign('rules', 4.6, 1.75, W - 0.01, '-z', 1.0, 0.75); sign('graff', -W + 0.01, 1.4, 6.4, '+x', 2.4, 1.05); sign('graff', 6.2, 1.5, -W + 0.02, '+z', 2.2, 0.96, 0.8);
  // the door you came in by: steel, bolted till it's over
  { const b = at(k, 2.4, 0, W, PI); b.box('steel', 0x3a4238, 1.05, 2.15, 0.06, 0, 1.08, 0.03, { b: 0.008 }); b.box('steel', 0x24282a, 1.25, 2.28, 0.04, 0, 1.14, 0.01); for (const y of [0.5, 1.1, 1.75]) b.box('steel', 0x6a6c6e, 0.9, 0.05, 0.03, 0, y, 0.075); b.box('steel', 0x8a8c8e, 0.3, 0.1, 0.03, 0, 1.6, 0.075); glow('exit', 2.4, 2.5, W - 0.07, '-z', 0.5, 0.19); k.lamp(2.4, 2.4, W - 0.6, 0xff4a30, 0.5, 2.6); }

  // ------------------------------------------------ Lou's bar: pallets and planks along the east wall, kegs, a cash tin
  { const b = at(k, 8.0, 0, -7.2, -HP);   // (local +z looks out at the ring)
    for (let i = -1; i <= 1; i++) { for (let j = 0; j < 6; j++) b.box('wood', j & 1 ? 0x8a6a44 : 0x9a7a52, 0.98, 0.13, 0.025, i * 1.0, 0.1 + j * 0.165, 0.28); for (const s of [-0.45, 0, 0.45]) b.box('wood', 0x6a4e30, 0.05, 1.0, 0.08, i * 1.0 + s, 0.5, 0.23); }
    b.box('wood2', 0x6a4428, 3.2, 0.05, 0.62, 0, 1.03, 0.05, { b: 0.008 }); b.solid(-1.6, 0, -0.25, 1.6, 1.055, 0.35);
    b.box('paint', 0x3a4a3a, 0.26, 0.12, 0.18, 1.2, 1.115, 0.0, { b: 0.01 }); k.scatter(7.75, -8.6, 8.2, -6.0, { rg_cup: 4, rg_can: 4, bottle: 3 }, 9, { y: 1.055, pad: 0.03 });
    for (const [x, z] of [[9.8, -9.4], [9.8, -8.7], [9.1, -9.7]]) { D.lathe('steel', 0x9aa0a4, [[0, 0], [0.17, 0], [0.2, 0.05], [0.2, 0.52], [0.17, 0.57], [0, 0.57]], { x, y: 0, z, seg: 20 }); for (const y of [0.18, 0.4]) D.torus?.('steel', 0x7a8084, 0.2, 0.012, { x, y, z, rx: HP }); k.solid(x - 0.2, 0, z - 0.2, x + 0.2, 0.58, z + 0.2); }
    glow('beer', W - 0.02, 2.35, -7.2, '-x', 1.7, 0.64); k.lamp(W - 0.8, 2.2, -7.2, 0xffb050, 2.2, 6); k.halo(W - 0.1, 2.35, -7.2, 0xff9030, 0.8, [1.6, 0.6]); }
  // the old boiler
  { const b = at(k, -8.7, 0, -8.6, 0.0); b.cyl('rust', 0x5a3a2a, 0.75, 2.2, 0, 0.25, 0, { seg: 26 }); b.sphere('rust', 0x6a4430, 0.75, 0, 2.45, 0, { ws: 24, hs: 12 }); for (const y of [0.5, 1.35, 2.2]) b.torus('steel', 0x3a302a, 0.76, 0.025, 0, y, 0, { rx: HP }); b.box('iron', 0x24201e, 0.5, 0.42, 0.1, 0, 0.85, 0.74, { b: 0.02 }); b.box('plain', 0xff7a2a, 0.34, 0.05, 0.02, 0, 0.8, 0.795, { glow: 1.8 }); b.cyl('steel', 0x8a8c8e, 0.09, 0.04, 0.3, 1.65, 0.72, { rx: HP, c: true, seg: 18 }); b.rod('rust', 0x6a4430, 0.13, 2.0, 0, 3.9, 0, { rz: HP }); b.solid(-0.72, 0, -0.72, 0.72, 3.0, 0.78); k.lamp(-8.7, 0.8, -7.4, 0xff7a30, 0.9, 3); }
  // the timekeeper's table and the bell
  { const b = at(k, -1.7, 0, 5.25, PI); for (const s of [-1, 1]) for (const q of [-1, 1]) b.box('wood', 0x5a4028, 0.05, 0.72, 0.05, s * 0.48, 0.36, q * 0.22); b.box('wood2', 0x7a5636, 1.1, 0.04, 0.55, 0, 0.74, 0, { b: 0.006 }); b.solid(-0.55, 0, -0.27, 0.55, 0.76, 0.27); b.box('wood', 0x4a3220, 0.24, 0.03, 0.2, 0.25, 0.775, 0); b.lathe('brass', 0xd0a040, [[0, 0], [0.1, 0], [0.095, 0.03], [0.05, 0.06], [0, 0.065]], 0.25, 0.85, 0.0, { seg: 22 }); b.rod('steel', 0x6a6c6e, 0.008, 0.08, 0.25, 0.82, 0, { rz: HP }); k.place('rg_cup', -1.95, 0.76, 5.3, 0); k.place('book', -1.45, 0.76, 5.25, 0.2); }
  // seats and junk round the edge
  for (const [x, z, y] of [[-8.6, 3.2, HP], [-8.6, 5.0, HP], [8.7, -1.0, -HP], [8.7, 0.9, -HP]]) { const b = at(k, x, 0, z, y); b.box('wood', 0x7a5a38, 1.6, 0.05, 0.32, 0, 0.45, 0, { b: 0.006 }); for (const s of [-0.65, 0.65]) b.box('wood', 0x5a4028, 0.06, 0.43, 0.3, s, 0.215, 0); b.solid(-0.8, 0, -0.16, 0.8, 0.475, 0.16); }
  k.place('crate', -9.6, 0, -5.6, 0.2); k.place('crate', -9.5, 0, 9.4, 0.1); k.place('boxL', -8.7, 0, 9.6, 0.3); k.place('trashcan', 6.4, 0, 9.7, 0); k.place('mattress', 9.3, 0, 9.0, 0); k.place('barrier', -4.6, 0, 9.4, 0);
  k.scatter(-9.5, -9.5, 9.5, 9.5, { rg_cup: 6, rg_can: 6, bottle: 3, trashbag: 1 }, 16, { pad: 0.2 });
  k.decal('grime', 0, 0.004, 0, 'floor', 20, 20, 0, 0.5); k.decal('water', -6.4, 0.006, -8.2, 'floor', 2.8, 2.0, 0.4, 0.8); k.decal('oil', 7.6, 0.006, 4.8, 'floor', 1.8, 1.4, 1, 0.7); k.decal('oldblood', 0.7, 0.007, 5.6, 'floor', 0.8, 1.2, 0.4, 0.6); k.decal('drain', -5.2, 0.006, 6.6, 'floor', 0.5, 0.5, 0, 1);
  for (const [x, f, z] of [[-W + 0.01, '+x', -6.6], [W - 0.01, '-x', 6.0]]) k.decal('damp', x, 1.2, z, f, 2.2, 2.4, 0, 0.8);
  k.finish(); fx.build();
}
