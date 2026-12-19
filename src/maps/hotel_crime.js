// Floor 13 is the one nobody books: the lights half out, a corridor that stops short at a door with no number
// lit, and behind it the suite two men have been living in for a week. Guns on the bed, guns on the table, cash
// in stacks and in bags, a safe they've cut open, bricks of something with wires and a clock on them, pipes
// capped at both ends, bags of powder and the scales, burner phones, a city map pinned with photos and string.
// (All of it props: nothing here says how anything is made.) Two of them, adults, armed; let them see you and
// they come for you. A round into one of the bombs and it goes up.
import * as THREE from '../../vendor/three.module.js';
import * as F from './hotel_furn.js?v=66';
import * as TX from './hotel_tex.js?v=66';
import { roomDoor } from './hotel_rooms.js?v=66';
import { extWall, ZI } from './hotel_floors.js?v=66';
const PI = Math.PI, HP = PI / 2, TAU = Math.PI * 2;
export const SUITE = { x0: 10.608, x1: 14.85, z0: -ZI, z1: ZI, num: 1313 };
export const inSuite = p => p.x > SUITE.x0 + 0.1 && p.x < SUITE.x1 && p.z > SUITE.z0 && p.z < SUITE.z1;

// ---- props, each built local (front +z) into the kit's detail
const cash = (b, x, y, z, n = 1, ry = 0) => { for (let i = 0; i < n; i++) { b.box('paper', 0x6a8a5a, 0.156, 0.012, 0.067, { x, y: y + 0.006 + i * 0.0125, z, ry }); b.box('paper', 0xe8e0c8, 0.03, 0.0125, 0.068, { x, y: y + 0.006 + i * 0.0125, z, ry }); } };
const brickStack = (b, x, y, z, nx, nz, nh, ry = 0) => { const c = Math.cos(ry), s = Math.sin(ry); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const lx = (i - (nx - 1) / 2) * 0.16, lz = (j - (nz - 1) / 2) * 0.07; cash(b, x + lx * c + lz * s, y, z - lx * s + lz * c, nh, ry); } };
// a bag of powder: a taped, flattened brick
const powder = (b, x, y, z, ry = 0) => { b.box('plastic', 0xf2f0ea, 0.22, 0.06, 0.13, { x, y: y + 0.03, z, ry, b: 0.02 }); b.box('plastic', 0xc8a838, 0.225, 0.062, 0.03, { x, y: y + 0.03, z, ry, b: 0.004 }); };
const baggie = (b, x, y, z, r) => b.box('plastic', 0xf8f8f4, 0.05, 0.012, 0.07, { x, y: y + 0.006, z, ry: r() * 3, b: 0.004 });
const scales = (b, x, y, z, ry = 0) => { b.box('plastic', 0x1a1a1a, 0.13, 0.025, 0.16, { x, y: y + 0.0125, z, ry }); b.box('chrome', 0xc8c8c8, 0.11, 0.004, 0.11, { x, y: y + 0.027, z: z - 0.01, ry }); b.box('glass', 0x40ff70, 0.05, 0.004, 0.018, { x, y: y + 0.026, z: z + 0.06, ry, glow: 1.6 }); };
const phone = (b, x, y, z, ry, lit = false) => { b.box('plastic', 0x1a1a1c, 0.05, 0.012, 0.11, { x, y: y + 0.006, z, ry }); if (lit) b.box('glass', 0x6ab0ff, 0.042, 0.002, 0.07, { x, y: y + 0.013, z, ry, glow: 1.4 }); };
const ammoBox = (b, x, y, z, ry, col = 0x3a4a2a) => { b.box('paint', col, 0.28, 0.17, 0.14, { x, y: y + 0.085, z, ry, b: 0.01 }); b.box('steel', 0x6a6a6a, 0.06, 0.02, 0.02, { x, y: y + 0.18, z, ry }); b.box('paint', 0xe0c020, 0.18, 0.05, 0.002, { x, y: y + 0.1, z: z + 0.071, ry }); };
const shellBox = (b, x, y, z, ry) => { b.box('cardboard', 0x8a2a1a, 0.12, 0.06, 0.07, { x, y: y + 0.03, z, ry }); for (let i = 0; i < 3; i++) b.cyl('chrome', 0xc8a040, 0.005, 0.03, { x: x + 0.07 + i * 0.012, y, z, ry }); };
// a pipe, capped both ends, a hole for a wire (a prop: nothing inside)
const pipeBomb = (b, x, y, z, ry) => { b.rod('galv', 0x9a9ea2, 0.028, 0.26, { x, y: y + 0.03, z, ry }); for (const s of [-1, 1]) b.rod('iron', 0x5a5a5a, 0.034, 0.04, { x: x + Math.cos(ry) * s * 0.14, y: y + 0.03, z: z - Math.sin(ry) * s * 0.14, ry }); b.tube('rubber', 0xb01a10, [[x, y + 0.06, z], [x + 0.04, y + 0.1, z + 0.03], [x + 0.08, y + 0.08, z + 0.05]], 0.003, { seg: 3 }); };
// the bricks: grey putty-looking blocks in film, taped together, wires to a box with a clock (the dyn part glows)
const charge = (b, x, y, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  for (let i = 0; i < 4; i++) { const [px, pz] = at((i % 2 - 0.5) * 0.26, (Math.floor(i / 2) - 0.5) * 0.12); b.box('plastic', 0xd8d4c4, 0.25, 0.06, 0.11, { x: px, y: y + 0.03 + (i > 1 ? 0 : 0), z: pz, ry, b: 0.008 }); }
  for (const lx of [-0.1, 0.1]) { const [px, pz] = at(lx, 0); b.box('plastic', 0x2a2a2a, 0.03, 0.065, 0.26, { x: px, y: y + 0.032, z: pz, ry }); }
  const [bx, bz] = at(0, 0.0); b.box('plastic', 0x1a1a1a, 0.14, 0.04, 0.08, { x: bx, y: y + 0.085, z: bz, ry, b: 0.006 });
  for (const [col, o] of [[0xb01a10, -0.03], [0x1a3a9a, 0], [0xe0c020, 0.03]]) { const [p0x, p0z] = at(o, 0.04), [p1x, p1z] = at(o * 3, 0.1); b.tube('rubber', col, [[p0x, y + 0.09, p0z], [(p0x + p1x) / 2, y + 0.11, (p0z + p1z) / 2], [p1x, y + 0.062, p1z]], 0.0028, { seg: 3 }); }
};
const duffel = (b, x, y, z, ry, col, open = false) => { b.loft('canvas', col, [[-0.32, 0.0, 0, 0.001, 0.001], [-0.3, 0.14, 0, 0.15, 0.13], [0.3, 0.14, 0, 0.15, 0.13], [0.32, 0.0, 0, 0.001, 0.001]].map(q => [q[0], q[1] + y, q[2], q[3], q[4], 10]), { axis: 'x', x, z, ry }); if (open) for (let i = 0; i < 6; i++) cash(b, x + (i % 3 - 1) * 0.15 * Math.cos(ry), y + 0.25, z - (i % 3 - 1) * 0.15 * Math.sin(ry) + (i > 2 ? 0.05 : -0.05), 2, ry + (i % 2) * 0.2); b.box('rubber', 0x1a1a1a, 0.5, 0.01, 0.02, { x, y: y + 0.28, z, ry }); };
const mask = (b, x, y, z, ry, col) => { b.sphere('fabric', col, 0.11, { x, y: y + 0.02, z, ry, sy: 0.25, sz: 0.85 }); for (const s of [-1, 1]) b.box('plain', 0x0a0a0a, 0.04, 0.003, 0.022, { x: x + s * 0.04, y: y + 0.05, z: z + 0.04, ry }); };

// ---- the suite (the room is x SUITE.x0..x1, the whole depth of the floor)
export function crimeSuite(ctx) {
  const { k, S } = ctx, D = k.det, ceil = ctx.ceil, r = ctx.r, x0 = SUITE.x0, x1 = SUITE.x1, cw = ctx.cw, wallIn = 'p_dim';
  // its wall to the corridor, the door (unlocked: they're expecting someone), and its number with the plate hanging off one screw
  k.wall(x0, -ZI, x0, ZI, ceil, wallIn, { t: 0.2, matB: ctx.T.corrWall, doors: [{ at: ZI, w: 0.94, h: 2.12, leaf: false }], base: 'AB', trimTint: ctx.T.trim });
  roomDoor(ctx, x0, 0, false, -1, null, {});
  const plate = TX.roomPlate(S, SUITE.num, ctx.T); S.quad(plate, x0 - 0.105, 1.48, 0.75, '-x', 0.18, 0.09);
  S.quad(TX.textSign(S, ['DO NOT DISTURB'], { w: 192, h: 48, bg: 0xb01a10, ink: 0xffffff, key: 'dnd', px: 26 }), x0 - 0.12, 1.15, -0.15, '-x', 0.1, 0.03);
  for (const [z0, z1] of [[-ZI, -cw - 0.2], [cw + 0.2, ZI]]) k.box(x0 - 0.12, 0, z0, x0 - 0.1, ceil, z1, ctx.T.roomWall, { faces: 'x', collide: false });   // (the back of the neighbours' rooms)
  extWall(ctx, 'e', -ZI, ZI, wallIn, { wins: [-6.0, 5.6], ww: 1.6, light: false });
  extWall(ctx, 'n', x0, 15.0, wallIn, { wins: [] }); extWall(ctx, 's', x0, 15.0, wallIn, { wins: [] });
  k.floor(x0 + 0.1, -ZI, x1, ZI, 'c_stained', { skip: [[x0 + 0.1, -ZI, 12.9, -7.2]] }); k.floor(x0 + 0.1, -ZI, 12.9, -7.2, 'h_bathtile');
  k.ceiling(x0 + 0.1, -ZI, x1, ZI, 'h_ceil', { y: ceil });
  // the windows: newspaper and foil taped over them, a crack of the city at the edges
  for (const z of [-6.0, 5.6]) { D.box('foil', 0xc8c8c8, 0.01, 1.7, 1.5, { x: x1 - 0.06, y: 1.55, z, glow: 0 }); for (let i = 0; i < 6; i++) D.box('paper', 0xe8e4d8, 0.012, 0.42, 0.32, { x: x1 - 0.07, y: 1.0 + (i % 3) * 0.48 + r() * 0.05, z: z - 0.4 + Math.floor(i / 3) * 0.78 + r() * 0.05, rx: (r() - 0.5) * 0.15 }); }
  // the partition: bedroom (north) / living room (south); the bathroom in the north-west corner
  k.wall(x0, -3.0, x1, -3.0, ceil, wallIn, { t: 0.15, matB: wallIn, doors: [{ at: 1.6, w: 0.9, h: 2.05 }], base: 'AB' });
  k.wall(12.9, -ZI, 12.9, -7.2, ceil, 'h_bathtile', { t: 0.12, matB: wallIn, base: 'B' }); k.wall(x0, -7.2, 12.9, -7.2, ceil, 'h_bathtile', { t: 0.12, matB: wallIn, doors: [{ at: 1.1, w: 0.76, h: 2.05 }], base: 'B' });
  F.into(k, 11.6, 0, -ZI + 0.02, 0, b => F.tub(b, 1.6, { drawn: true })); F.into(k, 12.5, 0, -7.6, PI, b => F.toilet(b)); F.into(k, 11.2, 0, -7.4, PI, b => F.vanity(b, 0.9));
  // (in the tub: bags of powder drying on towels; on the vanity a scale and a razor and baggies)
  D.box('fabric', 0xf0f0ea, 1.3, 0.02, 0.5, { x: 11.6, y: 0.42, z: -9.5 }); for (let i = 0; i < 6; i++) D.box('plastic', 0xf2f0ea, 0.22, 0.06, 0.13, { x: 11.05 + (i % 3) * 0.4, y: 0.46, z: -9.6 + Math.floor(i / 3) * 0.2, ry: r() * 0.3 });
  F.into(k, 11.2, 0.86, -7.55, 0, b => { scales(b, -0.2, 0, 0); for (let i = 0; i < 8; i++) baggie(b, 0.1 + (i % 4) * 0.06, 0, (Math.floor(i / 4) - 0.5) * 0.09, r); });
  k.lamp(11.8, 2.3, -8.5, 0xfff0d8, 0.8, 3.5);
  // ---- the bedroom: a bed laid out with long guns, vests and masks; duffels on the floor; the safe
  F.into(k, x1 - 0.06, 0, -6.6, -HP, b => F.bed(b, 1.9, 2.0, { quilt: 0x4a4a4a, sheet: 0xd8d4c8, made: false, frame: 0x2a1a10, head: 0x3a3a3a }));
  k.solid(x1 - 2.1, 0, -7.6, x1, 0.6, -5.6);
  F.into(k, 13.8, 0.6, -6.6, 0, b => {
    for (const [z, col] of [[-0.6, 0x1a1a1a], [0.6, 0x3a3a2a]]) { b.box('fabric', col, 0.36, 0.06, 0.42, { x: -0.2, y: 0.04, z, b: 0.03 }); b.box('fabric', col, 0.3, 0.04, 0.12, { x: -0.2, y: 0.08, z: z - 0.15 }); }   // two plate carriers
    mask(b, 0.35, 0.02, -0.55, 0.4, 0x1a1a1a); mask(b, 0.45, 0.02, 0.2, -0.3, 0x2a2a3a); mask(b, 0.3, 0.02, 0.7, 0.2, 0x1a1a1a);
    for (let i = 0; i < 3; i++) ammoBox(b, -0.55, 0.02, -0.5 + i * 0.4, 0.1 * i);
    for (let i = 0; i < 4; i++) shellBox(b, 0.1, 0.02, -0.2 + i * 0.12, r());
  });
  for (const [x, z, a, c, o] of [[11.4, -5.9, 0.3, 0x1a1a1a, true], [11.2, -4.2, -0.4, 0x2a3a2a, false], [12.3, -3.6, 1.2, 0x3a1a1a, true]]) F.into(k, x, 0, z, a, b => duffel(b, 0, 0, 0, 0, c, o));
  // the safe they took out of somewhere: on its back, the door cut off, cash and jewellery boxes spilling out
  F.into(k, 14.3, 0, -3.8, -HP * 0.8, b => { b.box('steel', 0x3a3e40, 0.6, 0.55, 0.6, { y: 0.275, b: 0.02 }); b.box('steel', 0x1a1a1a, 0.5, 0.45, 0.02, { y: 0.29, z: 0.3 }); b.box('steel', 0x4a4e50, 0.5, 0.5, 0.06, { x: 0.6, y: 0.03, z: 0.2, rx: -HP, ry: 0.4 }); b.tube('steel', 0x8a6a40, [[0.26, 0.5, 0.31], [0.0, 0.5, 0.31], [-0.25, 0.4, 0.31]], 0.006, { seg: 3 }); brickStack(b, 0, 0.05, 0.1, 2, 4, 2); for (let i = 0; i < 3; i++) b.box('fabric', 0x5a1a20, 0.08, 0.05, 0.08, { x: -0.1 + i * 0.1, y: 0.58, z: 0.1, ry: i }); });
  k.solid(13.95, 0, -4.15, 14.65, 0.56, -3.45);
  F.into(k, x0 + 0.35, 0, -5.0, HP, b => F.nightstand(b, { on: true, wood: 0x2a1a10 })); k.lamp(x0 + 0.4, 0.95, -5.0, 0xffc890, 0.55, 3.4);
  F.into(k, x0 + 0.55, 0, -4.0, HP, b => F.dresser(b, 1.2, { wood: 0x3a2414, tv: true, on: true, size: 0.8 }));
  k.lamp(12.7, ceil - 0.3, -5.2, 0xffd8a8, 0.6, 4);
  // ---- the living room: the long table, the map, the sofa with the masks, the pipes on the coffee table
  const TX0 = 12.7, TZ = 3.6;
  F.into(k, TX0, 0, TZ, 0, b => {
    b.box('wood', 0x3a2414, 1.1, 0.05, 2.4, { y: 0.76 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood', 0x3a2414, 0.06, 0.74, 0.06, { x: sx * 0.48, y: 0.37, z: sz * 1.12 });
    const y = 0.785;
    brickStack(b, -0.25, y, -0.8, 3, 3, 4, 0.05); brickStack(b, 0.22, y, -0.75, 2, 3, 6, -0.1);
    for (let i = 0; i < 12; i++) cash(b, -0.3 + r() * 0.6, y, -0.3 + r() * 0.3, 1, r() * 3);
    for (let i = 0; i < 5; i++) powder(b, -0.35 + (i % 3) * 0.26, y, 0.25 + Math.floor(i / 3) * 0.18, r() * 0.4);
    scales(b, 0.32, y, 0.35, 0.3); for (let i = 0; i < 10; i++) baggie(b, 0.05 + r() * 0.35, y, 0.55 + r() * 0.2, r);
    for (let i = 0; i < 4; i++) phone(b, -0.4 + i * 0.12, y, 0.85 + r() * 0.1, r() * 0.6 - 0.3, i === 1);
    ammoBox(b, 0.35, y, 0.95, 0.3, 0x2a2a2a); for (let i = 0; i < 2; i++) shellBox(b, 0.3, y, 1.1 + i * 0.08, r());
    b.box('paper', 0xe8e4d8, 0.3, 0.004, 0.21, { x: -0.2, y: y + 0.002, z: 1.05, ry: 0.3 });   // a floor plan, scribbled on
    b.box('paper', 0xe8e4d8, 0.3, 0.004, 0.21, { x: -0.05, y: y + 0.004, z: 1.1, ry: -0.2 });
  });
  k.solid(TX0 - 0.55, 0, TZ - 1.2, TX0 + 0.55, 0.8, TZ + 1.2, { shadow: false });
  for (const [x, z, a] of [[TX0 - 0.85, TZ - 0.6, HP], [TX0 - 0.85, TZ + 0.5, HP], [TX0 + 0.85, TZ, -HP]]) k.place('chair', x, 0, z, a + (r() - 0.5) * 0.4);
  k.lamp(TX0, ceil - 0.25, TZ, 0xfff0d0, 1.4, 4.5); k.bulb(TX0, TZ, { drop: 0.6, power: 1.2 });
  // the coffee table: the pipes, in a row; the charge in an open bag beside it
  F.into(k, 12.4, 0, 7.6, 0, b => { F.coffeeTable(b, 1.0, 0.55); for (let i = 0; i < 4; i++) pipeBomb(b, -0.3 + i * 0.2, 0.42, (i % 2) * 0.08 - 0.04, HP + (r() - 0.5) * 0.2); b.tube('rubber', 0x1a1a1a, [[-0.4, 0.43, 0.2], [0.0, 0.43, 0.25], [0.4, 0.43, 0.15]], 0.003, { seg: 3 }); b.box('rubber', 0x2a2a2a, 0.12, 0.05, 0.12, { x: 0.38, y: 0.445, z: -0.15 }); });
  k.solid(11.9, 0, 7.3, 12.9, 0.42, 7.9, { shadow: false });
  F.into(k, 13.7, 0, 7.9, -0.3, b => { duffel(b, 0, 0, 0, 0, 0x1a1a1a, false); charge(b, 0, 0.25, 0, 0); });
  F.into(k, x0 + 0.5, 0, 7.6, HP, b => F.sofa(b, 2.0, { col: 0x4a3a2a })); k.solid(x0 + 0.1, 0, 6.6, x0 + 0.9, 0.5, 8.6);
  F.into(k, x0 + 0.55, 0.45, 7.6, HP, b => { mask(b, 0, 0, -0.5, 0, 0x1a1a1a); mask(b, 0.05, 0, 0.3, 0.5, 0x5a1a1a); b.box('rubber', 0x1a1a1a, 0.12, 0.02, 0.25, { x: 0.1, y: 0.02, z: 0.75 }); });
  // the wall plan: a street map, photos of a building's doors and a van, red string between pins
  const map = S.cell(256, 192, (g, w, h) => {
    g.fillStyle = '#e8e2cc'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c8b890'; g.lineWidth = 6;
    let s = 77; const rr = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(rr() * w, 0); g.lineTo(rr() * w, h); g.stroke(); g.beginPath(); g.moveTo(0, rr() * h); g.lineTo(w, rr() * h); g.stroke(); }
    g.fillStyle = '#9ac0d8'; g.beginPath(); g.moveTo(0, h * 0.8); g.quadraticCurveTo(w * 0.5, h * 0.65, w, h * 0.9); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.fillStyle = '#a8c890'; g.fillRect(w * 0.6, h * 0.15, w * 0.18, h * 0.2);
    g.strokeStyle = '#c01a10'; g.lineWidth = 3; g.beginPath(); g.arc(w * 0.42, h * 0.4, 16, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(w * 0.42, h * 0.4); g.lineTo(w * 0.2, h * 0.7); g.lineTo(w * 0.85, h * 0.6); g.stroke();
    g.fillStyle = '#1a1a1a'; g.font = 'bold 12px Arial'; g.fillText('X', w * 0.2 - 4, h * 0.7 + 4); g.fillText('8:40?', w * 0.45, h * 0.32);
  }, 'crimemap');
  S.quad(map, x0 + 0.105, 1.55, 3.4, '+x', 1.3, 0.97);
  for (let i = 0; i < 6; i++) { const ph = S.cell(64, 48, (g, w, h) => { g.fillStyle = ['#3a4048', '#5a5048', '#2a3038', '#6a6a60'][i % 4]; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(6 + i * 3, 10, 22, 30); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(30, 18 + i, 26, 16); g.strokeStyle = '#f0f0ec'; g.lineWidth = 4; g.strokeRect(0, 0, w, h); }, 'ph' + i); S.quad(ph, x0 + 0.106, 2.2 - (i % 2) * 1.35, 2.6 + Math.floor(i / 2) * 0.6, '+x', 0.22, 0.165); }
  D.tube('rubber', 0xc01a10, [[x0 + 0.13, 2.2, 2.6], [x0 + 0.13, 1.7, 3.2], [x0 + 0.13, 0.85, 3.2], [x0 + 0.13, 1.4, 4.0], [x0 + 0.13, 2.2, 3.8]], 0.003, { seg: 3 });
  // sofa lamp, the TV left on (static), takeaway boxes, an ashtray full
  F.into(k, 13.9, 0, 9.4, PI, b => F.tv(b, { on: true, size: 1.0 })); k.lamp(13.9, 0.8, 9.0, 0x8ab0e0, 0.6, 3.4);
  for (let i = 0; i < 5; i++) k.place(['boxS', 'soda', 'bottle', 'trashbag', 'mug'][i], 11.3 + r() * 3, 0, 1.0 + r() * 5, r() * 3);
  for (let i = 0; i < 6; i++) k.decal(['grime', 'oil', 'water'][i % 3], 11.2 + r() * 3, 0.01, -2 + r() * 11, 'floor', 0.5 + r() * 0.6, 0.5 + r() * 0.6, r() * 3, 0.5);
  k.lamp(11.5, 2.2, 1.0, 0xffd0a0, 0.6, 4);
}

// ---- the bombs that go off: where they are (world), and a little light on each that blinks
export class Bombs {
  constructor() { this.list = []; this.group = null; }
  build(dyn) {
    this.group = new THREE.Group(); this.group.name = 'hotel:bombs'; dyn.add(this.group);
    const spots = [[12.1, 0.47, 7.6, 1.4], [12.3, 0.47, 7.6, 1.4], [12.5, 0.47, 7.6, 1.4], [12.7, 0.47, 7.6, 1.4], [13.7, 0.34, 7.9, 3.2]];
    const led = new THREE.SphereGeometry(0.008, 6, 4), on = new THREE.MeshBasicMaterial({ color: 0xff2010 });
    this.mats = [on]; this.geos = [led];
    // the clock face on the charge: its own canvas, counting down from 88:00 and starting over (a prop)
    const c = document.createElement('canvas'); c.width = 64; c.height = 24; this.clk = { c, g: c.getContext('2d'), t: new THREE.CanvasTexture(c), last: '' };
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.036), new THREE.MeshBasicMaterial({ map: this.clk.t })); face.rotation.x = -HP; face.position.set(13.7, 0.357, 7.9); face.rotation.z = 0.3; this.group.add(face);
    this.mats.push(face.material); this.geos.push(face.geometry);
    for (const [x, y, z, R] of spots) { const m = new THREE.Mesh(led, on); m.position.set(x + 0.04, y + 0.06, z); this.group.add(m); this.list.push({ p: new THREE.Vector3(x, y, z), R, led: m, gone: false }); }
    this.list[4].led.position.set(13.65, 0.36, 7.88); this.list[4].face = face;
  }
  reset() { for (const b of this.list) { b.gone = false; b.led.visible = true; if (b.face) b.face.visible = true; b.fuse = 0; } }
  frame(t, dt, blast) {
    for (const b of this.list) {
      if (b.gone) continue;
      b.led.visible = (t * 1.6 + b.p.x) % 1 < 0.25;
      if (b.fuse > 0 && (b.fuse -= dt) <= 0) this.go(b, blast);
    }
    if (this.clk && !this.list[4]?.gone) { const s = Math.max(0, 5280 - Math.floor(t) % 5280), txt = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); if (txt !== this.clk.last) { this.clk.last = txt; const g = this.clk.g; g.fillStyle = '#0a0404'; g.fillRect(0, 0, 64, 24); g.fillStyle = '#ff3020'; g.font = 'bold 18px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 32, 13); this.clk.t.needsUpdate = true; } }
  }
  go(b, blast) {
    if (b.gone) return; b.gone = true; b.led.visible = false; if (b.face) b.face.visible = false;
    blast?.(b.p.clone().setY(b.p.y + 0.1), b.R);
    for (const o of this.list) if (!o.gone && o.p.distanceTo(b.p) < 2.5 && !(o.fuse > 0)) o.fuse = 0.12 + Math.random() * 0.25;   // the rest in reach go too
  }
  // a round from o along d that stops at t: did it hit one?
  shot(o, d, t, blast) {
    for (const b of this.list) {
      if (b.gone) continue;
      const ox = b.p.x - o.x, oy = b.p.y + 0.04 - o.y, oz = b.p.z - o.z, s = ox * d.x + oy * d.y + oz * d.z; if (s < 0 || s > t + 0.3) continue;
      const qx = ox - d.x * s, qy = oy - d.y * s, qz = oz - d.z * s; if (qx * qx + qy * qy + qz * qz < (b.R > 2 ? 0.2 : 0.12) ** 2) { b.fuse = 0.05; return true; }
    }
    return false;
  }
  near(p, R) { for (const b of this.list) if (!b.gone && b.p.distanceTo(p) < R && !(b.fuse > 0)) b.fuse = 0.15 + Math.random() * 0.2; }
  dispose() { for (const m of this.mats ?? []) m.dispose(); for (const g of this.geos ?? []) g.dispose(); this.clk?.t.dispose(); }
}

// ---- the two men (and the guns lying about that you can pick up)
export function crimeFolk(ctx, io, hotel) {
  const r = ctx.r, look = (shirt, skin, hair) => ({ skin, hair, shirt, pants: 0x1a1a1e, female: false, scale: 1.02 + r() * 0.05, speed: 1.0, muscle: 1.15 });
  const arm = (kind, holster) => (d, f) => {
    if (!io?.makeTool) return;
    d.bouncer = true; d.brave = 1; d.noPickup = true; f.crime = true; hotel.crims.add(d);
    const t = io.makeTool(kind, d.root.x, 1, d.root.z); io.armWith(d, t);
    if (holster) d.wantHol = true;
    // calm: one counts the money at the table, the other watches the street through the gap in the paper
    f.calm = (d2, f2, me, dist, toYou, dt) => { d2.hold = true; d2.faceYaw = f2.home.yaw; d2.pose = f2.role === 'chatter' && Math.sin(f2.t * 0.9) > 0 ? 'pay' : null; };
  };
  ctx.folk.push({ role: 'chatter', at: [TX0f, 3.0, -HP], opts: look(0x2a2a2a, 0xd6a07a, 0x141210), dress: arm('shotgun') });
  ctx.folk.push({ role: 'phoner', at: [14.2, 5.0, HP * 0.9], opts: look(0x3a3428, 0x8a5a3a, null), dress: arm('smg', true) });
}
const TX0f = 11.9;
// the guns and the knife lying about the suite (real ones: you can take them)
export function crimeTools(io) {
  if (!io?.makeTool) return [];
  return [['rifle', 13.75, 0.75, -6.9], ['smg', 13.6, 0.75, -6.2], ['pistol', 12.55, 0.86, 3.9], ['revolver', 12.95, 0.86, 2.7], ['knife', 12.45, 0.86, 4.5], ['shotgun', 13.4, 0.75, -7.4]].map(([k, x, y, z]) => io.makeTool(k, x, y, z));
}
