// The Aldermere's public floors: the basement (the garage, the boilers, the laundry, the loading dock), the lobby
// (the front desk, the lounge, the Copper Fox bar, the street outside), the second floor (the Linden restaurant
// and its kitchen, the business centre), the third (the ballroom, the meeting rooms), the fourth (the pool, the
// gym, the spa and its sauna), the Presidential Suite that is the whole of the twentieth, and the roof.
import * as THREE from '../../vendor/three.module.js';
import * as F from './hotel_furn.js?v=66';
import * as TX from './hotel_tex.js?v=66';
import { Fr, guestRoom } from './hotel_rooms.js?v=66';
import { XI, ZI, extWall, winsAlong, core, folk, who } from './hotel_floors.js?v=66';
const PI = Math.PI, HP = PI / 2, TAU = PI * 2;
TX.tiles('h_pooltile', 0x5ab8d0, 0xe0f0f0, 8, 0.5); TX.tiles('h_deck', 0xd8d0c0, 0xa8a090, 3, 0.9); TX.tiles('h_kitchen', 0x8a3a2a, 0x5a5048, 4, 0.8); TX.tiles('h_white', 0xf4f4f0, 0xd0d0cc, 6, 0.5);
TX.paint('h_facade', 0x8a8478); TX.walnut('h_cedar', 0xb8784a); TX.marble('h_lobbyfloor', 0xf0ece4, 0x9a8a70, 2.4); TX.stripes('h_ballroom', 0xe8dcc0, 0xf2e8d0, 0xc8a050, 6);
const into = F.into;
// a room-sized patch: floor + ceiling
const patch = (ctx, x0, z0, x1, z1, fl, ce, y, fy) => {
  ctx.k.floor(x0, z0, x1, z1, fl, fy ? { y: fy } : undefined);
  if (!ce) return; ctx.k.ceiling(x0, z0, x1, z1, ce, { y: y ?? ctx.ceil });
  if (y != null && y < ctx.ceil - 0.05) ctx.k.ceiling(x0, z0, x1, z1, ce, { y: ctx.ceil });   // a dropped ceiling: the slab over it too, or you'd see the sky past its edge
};
// a straight interior wall with one or more doorways
const wall = (ctx, x0, z0, x1, z1, mA, mB, doors = [], o = {}) => ctx.k.wall(x0, z0, x1, z1, ctx.ceil, mA, { t: o.t ?? 0.18, matB: mB, doors, base: o.base ?? 'AB', trimTint: o.trim ?? 0xd8c8a8, ...o });
const sign = (ctx, lines, x, y, z, face, w, h, o = {}) => ctx.S.quad(TX.textSign(ctx.S, lines, { w: o.pw ?? 256, h: o.ph ?? 64, bg: o.bg ?? 0x1a1612, ink: o.ink ?? 0xd8c088, serif: o.serif ?? true, key: o.key ?? lines.join('|'), arrow: o.arrow }), x, y, z, face, w, h, o.glow ?? 0);
const pendant = (ctx, x, z, col = 0xffd8a8, pw = 1.2, drop = 0.6) => { into(ctx.k, x, ctx.ceil, z, 0, b => F.globe(b, { drop, r: 0.14, col: 0xfff0d8 })); ctx.k.lamp(x, ctx.ceil - drop - 0.2, z, col, pw, 5); };
const downlight = (ctx, x, z, col = 0xffe0b8, pw = 1.0, R = 4.5) => { ctx.k.det.cyl('chrome', 0xd8d8d8, 0.08, 0.01, { x, y: ctx.ceil - 0.01, z }); ctx.k.det.cyl('plain', 0xfff6e0, 0.06, 0.004, { x, y: ctx.ceil - 0.014, z, glow: 2.6 }); ctx.k.lamp(x, ctx.ceil - 0.25, z, col, pw, R); };
const chandelier = (ctx, x, z, s = 1, pw = 2.4) => { into(ctx.k, x, ctx.ceil, z, 0, b => F.chandelier(b, s)); ctx.k.lamp(x, ctx.ceil - 0.9 * s, z, 0xffd8a0, pw, 7.5); ctx.k.halo(x, ctx.ceil - 0.75 * s, z, 0xffd8a0, 0.9 * s); };
const solidAt = (ctx, x, z, hw, hd, h = 0.8, shadow = true) => ctx.k.solid(x - hw, 0, z - hd, x + hw, h, z + hd, { shadow });

// ================================================================== B: the basement
// a car in a colour: the kit's sedan or van, its body paint swapped after it's placed (as city.js does)
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, hexLin = h => [lin(h >> 16 & 255), lin(h >> 8 & 255), lin(h & 255)];
const PAINT = {
  sedan: c => { const r = c[0]; if (r < 0.02 || r > 0.16) return 0; const g = c[1] / r, b = c[2] / r; return g > 0.08 && g < 0.18 && b > 0.06 && b < 0.15 ? r / 0.1441 : 0; },
  van: c => { const r = c[0]; if (r < 0.2) return 0; const g = c[1] / r, b = c[2] / r; return Math.abs(g - 0.98) < 0.012 && Math.abs(b - 0.923) < 0.015 ? r / 0.807 : 0; },
};
function car(k, kind, x, z, rot, col) {
  const B = k.bucket('props'), n0 = B.n; k.place(kind, x, 0, z, rot, { fixed: true }); const C2 = hexLin(col), test = PAINT[kind];
  for (let i = n0; i < B.n; i++) { const s = test([B.C[i * 3], B.C[i * 3 + 1], B.C[i * 3 + 2]]); if (s) for (let e = 0; e < 3; e++) B.C[i * 3 + e] = C2[e] * s; }
}

export function basement(ctx) {
  const { k, S, r } = ctx, D = k.det; ctx.ceil = 3.2; k.amb = [0x7a8088, 0.17];
  const T = { corrWall: 'paintedBlock', hallFloor: 'concrete', hallCeil: 'concrete', roomWall: 'paintedBlock', signBg: 0x2a2a2a, signInk: 0xf0d020, plateSans: true, liftFrame: 0x6a6e72, liftDoor: 0x7a7e82, iceWall: 'paintedBlock' };
  core(ctx, T, { dirs: false, ice: false });
  sign(ctx, ['P  GARAGE · LAUNDRY · DOCK'], -2.69, 2.0, -5.0, '+x', 0.9, 0.12, { pw: 512, ph: 64, bg: 0x2a2a2a, ink: 0xf0d020, serif: false });
  // ---- the garage (the whole south half): columns, painted bays, cars, the ramp up to the street
  patch(ctx, -XI, -1.1, XI, ZI, 'h_epoxy', 'concrete');
  extWall(ctx, 's', -XI, XI, 'concreteWall', { wins: [] }); extWall(ctx, 'w', -1.1, ZI, 'concreteWall', { wins: [] }); extWall(ctx, 'e', -1.1, ZI, 'concreteWall', { wins: [] });
  wall(ctx, -XI, -1.2, -2.8, -1.2, 'concreteWall', 'paintedBlock', [{ at: 4.0, w: 0.95, h: 2.1 }, { at: 9.6, w: 0.95, h: 2.1 }], { base: '' });
  wall(ctx, 6.0, -1.2, XI, -1.2, 'concreteWall', 'paintedBlock', [{ at: 2.0, w: 0.95, h: 2.1 }, { at: 6.0, w: 1.8, h: 2.2, trim: false }], { base: '' });
  for (const x of [-9.9, -4.95, 4.95, 9.9]) for (const z of [3.2, 7.4]) { k.box(x - 0.25, 0, z - 0.25, x + 0.25, ctx.ceil, z + 0.25, 'concrete'); D.box('paint', 0xe0c020, 0.52, 0.5, 0.52, { x, y: 0.25, z, glow: 0 }); D.box('paint', 0x1a1a1a, 0.53, 0.1, 0.53, { x, y: 0.35, z }); }
  for (let i = 0; i < 12; i++) { const x = -13.2 + i * 2.5; D.box('paint', 0xf0f0e8, 0.08, 0.004, 4.6, { x, y: 0.003, z: 7.4 }); }
  for (let i = 0; i < 11; i++) { const x = -12 + i * 2.5; if (i === 4 || i === 6) continue; const kind = r() < 0.75 ? 'sedan' : 'van'; if (r() < 0.75) car(k, kind, x, 7.6, PI + (r() - 0.5) * 0.06, [0xc8c8c8, 0x2a3a5a, 0x8a1a1a, 0x1a1a1a, 0xe8e8e0, 0x3a5a3a][i % 6]); D.box('concrete', 0xb8b4a8, 1.6, 0.12, 0.15, { x, y: 0.06, z: 9.55 }); }
  // the ramp up and the roll door at the top
  for (let i = 0; i < 8; i++) D.box('concrete', 0x7a7a76, 3.0, 0.08 + i * 0.25, 0.6, { x: 13.3, y: (0.08 + i * 0.25) / 2, z: 1.0 + i * 0.6 });
  k.solid(11.8, 0, 0.7, 14.85, 2.0, 5.8, { shadow: true });
  // ---- the loading dock (south-west): the roll door, the plate, pallets, the dumpster, the cage
  D.box('galv', 0x9a9a92, 3.2, 3.0, 0.08, { x: -11.5, y: 1.5, z: ZI - 0.05 }); for (let i = 0; i < 20; i++) D.box('galv', 0x7a7a72, 3.2, 0.02, 0.1, { x: -11.5, y: 0.1 + i * 0.15, z: ZI - 0.08 });
  D.box('paint', 0xe0c020, 3.2, 0.02, 0.6, { x: -11.5, y: 0.01, z: ZI - 0.4 }); sign(ctx, ['LOADING DOCK', 'NO PARKING'], -8.8, 2.2, ZI - 0.01, '-z', 0.7, 0.26, { pw: 256, ph: 96, bg: 0xf0d020, ink: 0x1a1a1a, serif: false });
  for (const [x, z] of [[-13.8, 8.6], [-13.8, 6.8]]) { k.place('pallet', x, 0, z, 0); k.pile('boxL', x, z, 2, r()); }
  k.place('dumpster', -9.0, 0, 6.0, HP);
  // ---- the boiler room (north-west)
  patch(ctx, -XI, -ZI, -6.85, -1.3, 'concrete', 'concrete'); extWall(ctx, 'n', -XI, -6.85, 'concreteWall', { wins: [] }); extWall(ctx, 'w', -ZI, -1.1, 'concreteWall', { wins: [] });
  wall(ctx, -6.85, -ZI, -6.85, -1.3, 'paintedBlock', 'concreteWall', [], { base: '' });
  k.place('boiler', -12.5, 0, -7.6, 0); k.place('boiler', -9.5, 0, -7.6, 0); k.place('waterheater', -14.2, 0, -3.0, HP); k.place('waterheater', -14.2, 0, -4.2, HP); k.place('furnace', -8.0, 0, -3.0, 0);
  for (let i = 0; i < 4; i++) k.place('breaker', -7.0, 0.9, -8.6 + i * 0.7, -HP, { back: true });
  for (let i = 0; i < 5; i++) { const z = -9.3 + i * 0.22; k.pipe([[-14.6, 2.8 - i * 0.05, z], [-7.2, 2.8 - i * 0.05, z]], 0.035 + (i % 2) * 0.02, ['iron', 'copper', 'red', 'galv', 'iron'][i]); }
  k.pipe([[-12.5, 1.8, -7.6], [-12.5, 2.8, -7.6], [-12.5, 2.8, -9.3]], 0.06, 'iron'); k.pipe([[-9.5, 1.8, -7.6], [-9.5, 2.8, -7.6], [-9.5, 2.8, -9.3]], 0.06, 'iron');
  for (const x of [-12, -9]) k.shoplight(x, -5.0, { y: 2.9 }); k.lamp(-12.5, 0.8, -6.8, 0xff7020, 0.5, 2.2);   // (the burner's glow)
  k.decal('oil', -11, 0.01, -5.5, 'floor', 1.5, 1.2); k.decal('rustdrip', -14.83, 1.6, -6, '+x', 1, 1.5); k.decal('water', -8.5, 0.01, -4.0, 'floor', 1.2, 1.0);
  sign(ctx, ['BOILER ROOM', 'AUTHORIZED PERSONNEL ONLY'], -10.6, 1.8, -1.32, '+z', 0.6, 0.15, { pw: 512, ph: 128, bg: 0xb01a10, ink: 0xffffff, serif: false });
  // ---- the laundry (north, west of the lifts)
  patch(ctx, -6.75, -ZI, -2.9, -1.3, 'h_epoxy', 'h_acoustic', 2.9);
  extWall(ctx, 'n', -6.85, -2.8, 'paintedBlock', { wins: [] });
  for (let i = 0; i < 3; i++) { k.place('washer', -6.3 + i * 0.8, 0, -9.45, 0, { back: true }); k.place('dryer', -6.3 + i * 0.8, 0, -8.2, PI, { back: false }); }
  into(k, -4.6, 0, -4.5, HP, b => { b.box('steel', 0xc8ccd0, 2.2, 0.05, 0.9, { y: 0.9 }); for (const s of [-1, 1]) b.box('steel', 0xa0a4a8, 0.05, 0.9, 0.85, { x: s * 1.05, y: 0.45 }); for (let i = 0; i < 9; i++) b.box('fabric', 0xf8f8f4, 0.4, 0.05 + (i % 3) * 0.05, 0.35, { x: -0.8 + (i % 4) * 0.5, y: 0.95 + Math.floor(i / 4) * 0.06, z: (i % 2) * 0.2 - 0.1, b: 0.02 }); });
  solidAt(ctx, -4.6, -4.5, 0.45, 1.1, 0.95);
  for (const [x, z] of [[-3.5, -2.2], [-6.0, -2.4]]) { into(k, x, 0, z, r(), b => F.maidCart(b, { bag: 0x6a6a6a })); solidAt(ctx, x, z, 0.6, 0.6, 1.1, false); }
  for (const x of [-5.6, -3.6]) k.shoplight(x, -6.4, { y: 2.6 });
  sign(ctx, ['LAUNDRY'], -4.8, 2.1, -1.32, '+z', 0.4, 0.1, { bg: 0x2a2a2a, ink: 0xffffff, serif: false });
  // ---- maintenance shop and the storage cage (north-east)
  patch(ctx, 6.1, -ZI, XI, -1.3, 'concrete', 'concrete'); extWall(ctx, 'n', 6.0, XI, 'paintedBlock', { wins: [] }); extWall(ctx, 'e', -ZI, -1.1, 'paintedBlock', { wins: [] });
  const wb = k.place('workbench', 9.0, 0, -9.4, 0, { back: true }); if (wb.levels?.length) k.fillShelf(wb, ['hammer', 'wrench', 'ducttape', 'drill', 'paintcan', 'toolbox'], 0.6, { levels: [0] });
  for (let i = 0; i < 4; i++) { const sh = k.place('metalshelf', 11.0 + i * 1.0, 0, -9.5, 0, { back: true }); if (sh.levels) k.fillShelf(sh, ['boxS', 'boxM', 'paintcan', 'bleach', 'detergent', 'filebox'], 0.7); }
  for (let i = 0; i < 3; i++) { const sh = k.place('metalshelf', 14.3, 0, -7.5 + i * 1.6, -HP, { back: true }); if (sh.levels) k.fillShelf(sh, ['boxM', 'boxL', 'cereal', 'soup', 'beans'], 0.7); }
  k.place('mower', 7.4, 0, -4.0, 0.4); k.place('gascan', 8.0, 0, -3.4, 0); k.place('toolbox', 9.6, 0, -2.4, 0);
  into(k, 7.0, 0, -6.6, 0.5, b => F.ladder(b, 2.0)); solidAt(ctx, 7.0, -6.6, 0.3, 0.4, 2.0, false);
  for (const x of [8.5, 12.5]) k.shoplight(x, -5.5, { y: 2.9 });
  // lights and pipes over the garage
  for (const x of [-12, -7, -2, 3, 8, 12.5]) for (const z of [2.0, 6.0]) k.shoplight(x, z, { y: 2.95, power: 2.4, radius: 7, flicker: x === 8 && z === 6 });
  k.pipe([[-XI, 2.95, 0.3], [XI, 2.95, 0.3]], 0.1, 'galv'); k.pipe([[-XI, 2.9, 0.6], [XI, 2.9, 0.6]], 0.05, 'red');
  k.duct(-XI, 2.7, -0.6, XI, 3.1, 0.0);
  for (let i = 0; i < 8; i++) k.decal(['oil', 'grime', 'water'][i % 3], -13 + r() * 26, 0.01, 1 + r() * 8, 'floor', 1 + r(), 1 + r(), r() * 3, 0.6);
  // people: a maintenance man, someone in the laundry, a guard walking the garage
  folk(ctx, 'walker', 0, 0, 0, { opts: who(r, { female: false, shirt: 0x4a5a6a, pants: 0x2a3040 }), extra: { route: [[-12, 1.0], [-1, 1.0], [10, 1.0]] } });
  folk(ctx, 'staffer', -4.6, -3.2, PI, { opts: who(r, { female: true, shirt: 0x5a6e7a }) });
  folk(ctx, 'clerk', 9.0, -8.7, PI, { opts: who(r, { female: false, shirt: 0x6a5a3a, pants: 0x2a2a2a }) });
}

// ================================================================== 1: the lobby
export function lobby(ctx) {
  const { k, S, r } = ctx, D = k.det; ctx.ceil = 4.4; k.amb = [0x9a8470, 0.22];
  const T = { corrWall: 'h_walnut', hallWall: 'h_walnut', hallFloor: 'h_lobbyfloor', hallCeil: 'h_ceilWarm', roomWall: 'p_cream', signBg: 0x14100c, signInk: 0xd8b860, liftFrame: 0xc8a050, liftDoor: 0xb8924a, iceWall: 'p_cream' };
  ctx.cw = 1.1; core(ctx, T, { dirs: false, ice: false });
  sign(ctx, ['ELEVATORS · STAIRS'], 0, 3.1, -1.12, '+z', 0.9, 0.16, { pw: 384, ph: 64 });
  // ---- the great hall: marble, columns, a coffered ceiling, two chandeliers
  patch(ctx, -8.0, -1.1, 8.0, ZI, 'h_lobbyfloor', 'h_ceilWarm');
  for (let x = -7.5; x <= 7.5; x += 2.5) D.box('wood', 0xe8dcc0, 0.25, 0.3, ZI + 1.1, { x, y: ctx.ceil - 0.15, z: (ZI - 1.1) / 2 });
  for (let z = 0.2; z < ZI; z += 2.4) D.box('wood', 0xe8dcc0, 16, 0.3, 0.25, { x: 0, y: ctx.ceil - 0.15, z });
  for (const [x, z] of [[-4, 2.4], [4, 2.4], [-4, 7.0], [4, 7.0]]) { k.box(x - 0.35, 0, z - 0.35, x + 0.35, ctx.ceil, z + 0.35, 'h_marbleDark'); D.box('chrome', 0xc8a050, 0.78, 0.12, 0.78, { x, y: 0.06, z }); D.box('chrome', 0xc8a050, 0.78, 0.16, 0.78, { x, y: ctx.ceil - 0.08, z }); }
  chandelier(ctx, 0, 2.4, 1.6, 3.2); chandelier(ctx, 0, 7.0, 1.6, 3.2);
  // the rug and the lounge in the middle
  D.box('fabric', 0x5a1a20, 5.2, 0.01, 3.4, { x: 0, y: 0.005, z: 4.7 }); D.box('fabric', 0xc8a050, 5.0, 0.012, 3.2, { x: 0, y: 0.004, z: 4.7 }); D.box('fabric', 0x5a1a20, 4.6, 0.014, 2.8, { x: 0, y: 0.005, z: 4.7 });
  for (const [x, z, a] of [[0, 3.3, 0], [0, 6.1, PI]]) { into(k, x, 0, z, a, b => F.sofa(b, 2.2, { col: 0x2a3a2a, cushion: 0xc8a050 })); solidAt(ctx, x, z + (a ? 0.33 : -0.33), 1.1, 0.12, 0.85); folk(ctx, 'sitter', x + (r() - 0.5) * 0.9, z + (a ? -0.12 : 0.12), a, { extra: { sit: 'sitchat' } }); }   // (only a sofa's back is solid, so whoever sits isn't pushed out of it)
  for (const x of [-2.0, 2.0]) { into(k, x, 0, 4.7, x < 0 ? HP : -HP, b => F.armchair(b, { col: 0x6a1a1a, wing: true })); solidAt(ctx, x, 4.7, 0.4, 0.4, 0.5); }
  into(k, 0, 0, 4.7, 0, b => { F.coffeeTable(b, 1.2, 0.7, { glass: true }); b.lathe('glass', 0xc8d8d0, [[0, 0], [0.07, 0], [0.1, 0.2], [0.06, 0.35], [0, 0.35]], { y: 0.43, seg: 12 }); for (let i = 0; i < 9; i++) b.sphere('fabric', [0xe8c8d0, 0xf8f8f0, 0xd84860][i % 3], 0.06, { x: (r() - 0.5) * 0.3, y: 0.85 + r() * 0.2, z: (r() - 0.5) * 0.25 }); });
  solidAt(ctx, 0, 4.7, 0.6, 0.35, 0.45, false);
  for (const [x, z] of [[-7.2, 9.2], [7.2, 9.2], [-3.0, -0.4], [3.0, -0.4]]) into(k, x, 0, z, r() * 3, b => F.plant(b, { h: 1.8, r, pot: 'brass', potCol: 0xc8a050 }));
  // ---- the front desk (west): a long marble counter, key boxes behind, the crest
  const DX = -6.2;
  into(k, DX, 0, 4.5, HP, b => { b.box('stone', 0x2a2826, 5.2, 1.08, 0.7, { y: 0.54, b: 0.01 }); b.box('stone', 0xeae6de, 5.4, 0.05, 0.85, { y: 1.1, z: 0.05 }); for (let i = 0; i < 9; i++) b.box('chrome', 0xc8a050, 0.04, 0.9, 0.02, { x: -2.4 + i * 0.6, y: 0.52, z: 0.36 }); b.box('stone', 0xe8e2d6, 5.0, 0.04, 0.45, { y: 0.78, z: -0.5 }); });
  k.solid(DX - 0.4, 0, 1.8, DX + 0.4, 1.12, 7.2);
  into(k, DX + 0.15, 1.125, 3.0, HP, b => F.bell(b)); into(k, DX + 0.2, 1.125, 5.6, HP, b => b.box('wood', 0x3a2a1a, 0.3, 0.02, 0.22));
  for (const z of [2.6, 4.5, 6.4]) into(k, DX - 0.45, 0.8, z, HP, b => { b.box('plastic', 0x1a1a1a, 0.5, 0.32, 0.04, { y: 0.3 }); b.box('glass', 0x4a7ab8, 0.46, 0.28, 0.005, { y: 0.3, z: 0.022, glow: 1.0 }); b.box('plastic', 0x1a1a1a, 0.08, 0.14, 0.08, { y: 0.07 }); });
  k.box(-8.0, 0, -1.1, -7.9, ctx.ceil, ZI, 'h_walnut', { faces: 'X' });
  into(k, -7.88, 1.3, 4.5, HP, b => { for (let i = 0; i < 10; i++) for (let j = 0; j < 6; j++) { b.box('wood', 0x3a2414, 0.16, 0.16, 0.1, { x: -1.5 + i * 0.33, y: j * 0.2, z: 0.05 }); if (r() < 0.6) b.box('chrome', 0xc8a050, 0.03, 0.06, 0.02, { x: -1.5 + i * 0.33, y: j * 0.2 - 0.02, z: 0.1 }); } });
  S.quad(TX.crest(S, 512, 128), -7.89, 3.1, 4.5, '+x', 2.4, 0.6); k.lamp(-7.0, 3.6, 4.5, 0xffd8a0, 1.2, 3.5);
  sign(ctx, ['RECEPTION'], -5.75, 1.35, 4.5, '+x', 0.55, 0.11, { pw: 256, ph: 48, bg: 0x2a2826, ink: 0xd8b860 });
  for (const z of [3.0, 6.0]) folk(ctx, 'clerk', -7.15, z, HP, { opts: who(r, { shirt: 0x1a1a2a, pants: 0x1a1a1a }) });
  k.wall(-8.0, -1.2, -8.0, ZI, ctx.ceil, 'h_walnut', { t: 0.2, matB: 'p_cream', doors: [{ at: 1.5, w: 0.95, h: 2.1 }], base: 'B' });
  // ---- the back office behind the desk (south-west): the manager's desk, the safe, files
  patch(ctx, -XI, -1.1, -8.1, ZI, 'c_navy', 'h_acoustic', 2.8);
  extWall(ctx, 's', -XI, -8.0, 'h_walnut', { wins: winsAlong(-XI, -8.0, 3.3), facade: true }); extWall(ctx, 'w', -1.1, ZI, 'p_cream', { wins: [4.5], facade: true });
  into(k, -11.5, 0, 6.5, PI, b => F.desk(b, 1.6, { laptop: true, on: true })); solidAt(ctx, -11.5, 6.5, 0.8, 0.3, 0.77); k.place('chair', -11.5, 0, 7.3, PI);
  for (let i = 0; i < 3; i++) k.place('filecab', -14.4, 0, 1.5 + i * 0.6, HP, { back: true });
  into(k, -8.6, 0, 9.3, PI, b => { b.box('steel', 0x2a2c30, 0.7, 1.0, 0.6, { y: 0.5, b: 0.01 }); b.cyl('chrome', 0xc8c8c8, 0.08, 0.03, { y: 0.6, z: 0.3, rx: HP }); b.rod('chrome', 0xc8c8c8, 0.012, 0.2, { x: 0.22, y: 0.55, z: 0.32 }); }); solidAt(ctx, -8.6, 9.3, 0.36, 0.3, 1.0);
  for (const x of [-12.5, -10]) downlight(ctx, x, 3.5, 0xf8f4ec, 1.1, 5); downlight(ctx, -11.4, 7.5, 0xf8f4ec, 1.1, 5);
  sign(ctx, ['STAFF ONLY'], -8.0 + 0.11, 2.4, 0.4, '+x', 0.4, 0.1, { bg: 0x2a2826, ink: 0xd8b860 });
  // ---- north-west: the security office (a wall of cameras) and the luggage room
  patch(ctx, -XI, -ZI, -2.9, -1.3, 'c_grey', 'h_acoustic', 2.8);
  extWall(ctx, 'n', -XI, -2.8, 'p_grey', { wins: [-12, -5] }); extWall(ctx, 'w', -ZI, -1.1, 'p_grey', { wins: [] });
  wall(ctx, -XI, -1.2, -8.0, -1.2, 'h_walnut', 'p_grey', [{ at: 3.2, w: 0.95, h: 2.1 }]);
  wall(ctx, -8.0, -1.2, -2.8, -1.2, 'h_walnut', 'p_grey', [{ at: 2.6, w: 1.4, h: 2.3 }]);
  wall(ctx, -6.85, -ZI, -6.85, -1.3, 'p_grey', 'p_grey', [], { base: 'AB' });
  // the monitors: a wall of glowing screens over a long desk, two chairs, a guard
  into(k, -10.8, 0, -9.45, 0, b => { b.box('wood', 0x3a3a3a, 5.0, 0.05, 0.8, { y: 0.76 }); b.box('wood', 0x2a2a2a, 5.0, 0.72, 0.05, { y: 0.38, z: -0.35 }); for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { b.box('plastic', 0x101010, 0.62, 0.42, 0.06, { x: -1.8 + i * 0.72, y: 1.25 + j * 0.5, z: -0.33 }); b.box('glass', [0x4a6a5a, 0x5a6a7a, 0x3a4a5a, 0x6a6a5a][(i + j) % 4], 0.58, 0.38, 0.005, { x: -1.8 + i * 0.72, y: 1.25 + j * 0.5, z: -0.299, glow: 1.15 }); } b.box('plastic', 0x1a1a1a, 0.5, 0.03, 0.18, { x: 0.3, y: 0.79, z: 0.1 }); b.box('plastic', 0x1a1a1a, 0.4, 0.06, 0.3, { x: -1.2, y: 0.8, z: 0.0 }); });
  k.solid(-13.3, 0, -9.85, -8.3, 0.8, -9.05); k.lamp(-10.8, 1.6, -8.6, 0x8ab0d0, 1.2, 4.5); k.place('chair', -11.5, 0, -8.5, PI); k.place('chair', -9.8, 0, -8.6, PI + 0.3);
  k.place('mug', -10.4, 0.79, -9.2, 0); k.place('radio', -12.6, 0.79, -9.3, 0.4);
  for (let i = 0; i < 2; i++) k.place('filecab', -14.4, 0, -3.5 - i * 0.6, HP, { back: true });
  downlight(ctx, -11.0, -5.5, 0xe8f0ff, 0.9, 5); downlight(ctx, -11.0, -3.0, 0xe8f0ff, 0.9, 5);
  sign(ctx, ['SECURITY'], -11.65, 2.35, -1.09, '+z', 0.5, 0.12, { bg: 0x2a2826, ink: 0xd8b860 });
  folk(ctx, 'bouncer', -10.6, -8.0, 0, {});
  for (let i = 0; i < 3; i++) { const sh = k.place('metalshelf', -6.2 + i * 1.1, 0, -9.5, 0, { back: true }); if (sh.levels) k.fillShelf(sh, ['boxM', 'boxL', 'cooler', 'sleepingbag'], 0.5); }
  for (const [x, z] of [[-4.0, -6.5], [-5.6, -4.2], [-3.4, -3.0]]) into(k, x, 0, z, r() * 3, b => F.suitcase(b, { col: [0x2a2a30, 0x5a2a1a, 0x1a3a5a][Math.floor(r() * 3)] }));
  into(k, -4.6, 0, -7.6, 0.2, b => F.bellCart(b)); solidAt(ctx, -4.6, -7.6, 0.6, 0.35, 2.0, false);
  downlight(ctx, -4.8, -5.5, 0xfff0d8, 1.0, 4.5);
  sign(ctx, ['LUGGAGE'], -4.8, 2.4, -1.09, '+z', 0.45, 0.11, { bg: 0x2a2826, ink: 0xd8b860 });
  // ---- the Copper Fox: the lobby bar (east)
  patch(ctx, 8.1, -1.1, XI, ZI, 'h_parquet', 'h_ceilDark', 3.4);
  k.wall(8.0, -1.2, 8.0, ZI, ctx.ceil, 'h_walnut', { t: 0.25, matB: 'h_walnut', doors: [{ at: 3.0, w: 2.6, h: 2.8, trim: false }, { at: 8.2, w: 1.8, h: 2.6, trim: false }], base: 'AB' });
  extWall(ctx, 'e', -1.1, ZI, 'h_walnut', { wins: [2.4, 6.6], ww: 1.8, facade: true });
  into(k, 13.4, 0, 4.4, -HP, b => { b.box('wood', 0x3a2010, 6.4, 1.05, 0.6, { y: 0.525, b: 0.01 }); b.box('chrome', 0xb87333, 6.6, 0.05, 0.72, { y: 1.08, z: 0.05 }); b.rod('chrome', 0xb87333, 0.025, 6.4, { y: 0.15, z: 0.38 }); });
  k.solid(13.05, 0, 1.15, 13.75, 1.1, 7.65);
  into(k, 14.7, 0, 4.4, -HP, b => { b.box('wood', 0x2a1608, 6.0, 0.9, 0.45, { y: 0.45 }); for (let s = 0; s < 3; s++) { b.box('glass', 0xa8b8c0, 6.0, 0.02, 0.3, { y: 1.35 + s * 0.45, z: 0.0, glow: 0.2 }); for (let i = 0; i < 26; i++) { const c = [0x6a3a1a, 0x2a5a2a, 0xc8a050, 0x8a1a1a, 0xe8e0d0, 0x3a2a1a][(i + s) % 6]; b.lathe('glass', c, [[0, 0], [0.035, 0], [0.036, 0.18], [0.012, 0.24], [0.012, 0.3], [0, 0.3]], { x: -2.8 + i * 0.22, y: 1.37 + s * 0.45, z: 0.0, seg: 8, glow: 0.6 }); } } b.box('glass', 0x9ab0b8, 5.8, 1.4, 0.01, { y: 1.9, z: -0.2, glow: 0.5 }); });
  k.solid(14.4, 0, 1.4, 14.85, 2.8, 7.4); k.lamp(14.0, 1.6, 4.4, 0xffb060, 1.4, 4.5);
  for (let i = 0; i < 6; i++) { const z = 1.8 + i * 1.0; into(k, 12.6, 0, z, 0, b => { b.cyl('chrome', 0xb87333, 0.02, 0.7); b.cyl('vinyl', 0x5a1a10, 0.18, 0.08, { y: 0.7 }); b.cyl('chrome', 0xb87333, 0.18, 0.02, { y: 0.05, open: true }); }); }
  for (const [x, z] of [[9.5, 2.0], [9.5, 5.5], [10.8, 8.6]]) { into(k, x, 0, z, 0, b => F.roundTable(b, 0.4)); solidAt(ctx, x, z, 0.4, 0.4, 0.75, false); for (const a of [0, PI]) into(k, x + Math.sin(a) * 0.7, 0, z + Math.cos(a) * 0.7, a + PI, b => F.armchair(b, { col: 0x5a3a1a, leather: true, club: true })); }
  for (const z of [1.8, 4.4, 7.0]) pendant(ctx, 13.4, z, 0xffb870, 1.0, 1.2);
  downlight(ctx, 10, 3.5, 0xffc890, 0.8, 4); downlight(ctx, 10, 7.5, 0xffc890, 0.8, 4);
  sign(ctx, ['THE COPPER FOX'], 8.0 - 0.14, 3.2, 3.0, '-x', 1.4, 0.22, { pw: 512, ph: 80, bg: 0x1a0e08, ink: 0xd88a40 });
  folk(ctx, 'bartender', 13.9, 4.0, -HP, { opts: who(r, { shirt: 0xe8e4dc, pants: 0x1a1a1a }) });
  folk(ctx, 'patron', 12.2, 3.0, HP, {}); folk(ctx, 'sitter', 9.5, 2.7, PI, { extra: { sit: 'sitdrink' } }); folk(ctx, 'sitter', 9.5, 4.8, 0, { extra: { sit: 'sitchat' } });
  // ---- north-east: the reading lounge (a fire, books, the lounge TV)
  patch(ctx, 6.1, -ZI, XI, -1.3, 'h_parquet', 'h_ceilWarm', 3.4);
  extWall(ctx, 'n', 6.0, XI, 'h_damaskRed', { wins: [8.5, 12.5] }); extWall(ctx, 'e', -ZI, -1.1, 'h_damaskRed', { wins: [] });
  wall(ctx, 6.0, -1.2, 8.0, -1.2, 'h_walnut', 'h_damaskRed', []); wall(ctx, 8.0, -1.2, XI, -1.2, 'h_walnut', 'h_damaskRed', [{ at: 2.2, w: 1.8, h: 2.6, trim: false }]);
  into(k, 14.6, 0, -5.5, -HP, b => { b.box('stone', 0xd8d0c0, 1.8, 1.2, 0.4, { y: 0.6 }); b.box('stone', 0x1a1410, 1.0, 0.7, 0.42, { y: 0.4 }); b.box('stone', 0xe8e0d0, 2.0, 0.08, 0.5, { y: 1.24 }); for (let i = 0; i < 3; i++) b.cyl('bark', 0x5a3a1a, 0.05, 0.6, { x: -0.2 + i * 0.2, y: 0.18, z: 0.05, rz: HP, c: true }); b.sphere('plain', 0xff8020, 0.15, { y: 0.28, z: 0.05, sx: 2, sy: 0.6, glow: 3 }); });
  k.solid(14.3, 0, -6.5, 14.85, 1.3, -4.5); k.lamp(14.0, 0.5, -5.5, 0xff7a30, 1.6, 4.5);
  for (const [x, z, a] of [[12.4, -6.8, HP * 0.6], [12.4, -4.2, HP * 1.4]]) { into(k, x, 0, z, a, b => F.armchair(b, { col: 0x3a1a0e, leather: true, club: true })); solidAt(ctx, x, z, 0.4, 0.4, 0.5); }
  folk(ctx, 'sitter', 12.4, -6.8, HP * 0.6, { extra: { sit: 'sit' } });
  for (let i = 0; i < 3; i++) { const sh = k.place('woodshelf', 6.6 + i * 1.0, 0, -9.6, 0, { back: true }); if (sh.levels) k.fillShelf(sh, ['book', 'book2', 'book', 'bible', 'clock', 'frame'], 0.85); }
  k.place('tv', 9.5, 0, -2.0, PI); into(k, 9.5, 0, -6.0, 0, b => F.sofa(b, 2.0, { col: 0x3a2a1a, leather: true })); solidAt(ctx, 9.5, -6.0, 1.0, 0.42, 0.5);
  pendant(ctx, 9.5, -5.0, 0xffd090, 1.2); downlight(ctx, 12.5, -2.5, 0xffd090, 0.8);
  // ---- the south wall: tall windows, the doors to the street, and the street
  extWall(ctx, 's', -8.0, -2.0, 'h_walnut', { wins: [-6.5, -3.8], ww: 2.0, sill: 0.45, head: 3.6, facade: true, light: false });
  extWall(ctx, 's', 2.0, 8.0, 'h_walnut', { wins: [3.8, 6.5], ww: 2.0, sill: 0.45, head: 3.6, facade: true, light: false });
  extWall(ctx, 's', 8.0, XI, 'h_walnut', { wins: [11.4], ww: 2.4, sill: 0.8, head: 3.2, facade: true });
  k.box(-2.0, 2.6, 9.85, 2.0, ctx.ceil, 10.15, 'h_walnut', { faces: 'zZy' });
  for (const s of [-1, 1]) k.box(s * 2.0 - (s > 0 ? 0 : 0.0) - (s > 0 ? 0.0 : 0), 0, 9.85, s * 2.0 + s * 0.001, 2.6, 10.15, 'h_marbleDark', { faces: s > 0 ? 'x' : 'X' });
  k.door({ x: -1.95, z: 10.0, w: 1.0, h: 2.55, base: 0, style: 'glass', tint: 0xffffff, side: 1 }); k.door({ x: 1.95, z: 10.0, w: 1.0, h: 2.55, base: PI, style: 'glass', tint: 0xffffff, side: -1 });
  // the canopy, the doorman, the pavement, the road, a cab waiting
  into(k, 0, 3.2, 12.0, 0, b => { b.box('fabric', 0x5a1a20, 4.6, 0.25, 4.0, { y: 0 }); b.box('chrome', 0xc8a050, 4.7, 0.06, 4.1, { y: -0.14 }); for (const s of [-1, 1]) b.cyl('chrome', 0xc8a050, 0.04, 3.2, { x: s * 2.2, y: -3.2, z: 1.9 }); });
  S.quad(TX.crest(S, 512, 128, 'HOTEL'), 0, 3.05, 14.02, '+z', 2.0, 0.5, 1.4);
  k.floor(-16, 10.15, 16, 13.4, 'sidewalk'); k.floor(-16, 13.4, 16, 16.5, 'asphalt');
  D.box('concrete', 0xb8b4a8, 32, 0.15, 0.2, { x: 0, y: 0.075, z: 13.4 }); for (let x = -15; x < 16; x += 3) D.box('paint', 0xe8d030, 1.5, 0.004, 0.12, { x, y: 0.003, z: 15.4 });
  car(k, 'sedan', 6.5, 14.6, HP, 0xe8c020); k.place('streetlamp', -9, 0, 13.0, 0); k.place('streetlamp', 9, 0, 13.0, 0); k.place('hydrant', -4.0, 0, 13.0, 0); k.place('newsbox', 4.0, 0, 12.9, PI);
  for (const x of [-12, 12]) into(k, x, 0, 11.0, 0, b => { b.box('stone', 0x8a8478, 1.2, 0.6, 1.2, { y: 0.3 }); F.plant(b, { h: 1.2, r }); });
  for (const x of [-9, 9]) k.lamp(x, 4.5, 12.6, 0xffb870, 2.2, 9); k.lamp(0, 2.9, 12.0, 0xffd8a0, 1.5, 6);
  folk(ctx, 'staffer', 2.6, 11.0, PI, { opts: who(r, { female: false, shirt: 0x5a1a20, pants: 0x1a1a1a }) });
  // guests in the lobby
  folk(ctx, 'walker', 0, 0, 0, { extra: { route: [[0, 9.0], [0, 1.0], [-3.2, -1.0]] } });
  folk(ctx, 'phoner', 5.5, 3.6, -HP, {}); folk(ctx, 'chatter', -2.4, 8.4, PI, {}); folk(ctx, 'chatter', -2.4, 7.6, 0, {});
  folk(ctx, 'staffer', -1.0, 1.2, PI * 0.9, { opts: who(r, { female: false, shirt: 0x5a1a20, pants: 0x1a1a1a }) });
  tower(ctx);
}

// the nineteen floors over the lobby, seen from the street: the tower's south, east and west faces (unlit:
// the stone in the dark and the windows, some with their lights on), and a cornice over the lobby
function tower(ctx) {
  const k = ctx.k, D = k.det, r = ctx.r, Y0 = 4.4, Y1 = 71.2, FH = 3.2, BAY = 4.243;
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const g = c.getContext('2d');
  const cols = 8, rows = 16, cw = c.width / cols, ch = c.height / rows;
  g.fillStyle = '#3c3a36'; g.fillRect(0, 0, c.width, c.height);
  for (let j = 0; j < rows; j++) {
    g.fillStyle = '#2e2c29'; g.fillRect(0, j * ch + ch - 7, c.width, 7);   // the slab edge, floor by floor
    for (let i = 0; i < cols; i++) {
      const x = i * cw + cw * 0.18, y = j * ch + ch * 0.2, w = cw * 0.64, h = ch * 0.58, on = r() < 0.3;
      g.fillStyle = '#1e1c1a'; g.fillRect(x - 3, y - 3, w + 6, h + 6);
      if (on) { const warm = r() < 0.8, gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, warm ? '#e8b878' : '#a8c0e0'); gr.addColorStop(1, warm ? '#b07840' : '#6880a8'); g.fillStyle = gr; }
      else g.fillStyle = r() < 0.5 ? '#14181e' : '#1a1e26';
      g.fillRect(x, y, w, h);
      if (on && r() < 0.6) { g.fillStyle = 'rgba(70,40,30,0.55)'; const cv = w * (0.15 + r() * 0.25); g.fillRect(x, y, cv, h); g.fillRect(x + w - cv, y, cv, h); }   // curtains half drawn
      g.fillStyle = '#26241f'; g.fillRect(x + w / 2 - 1, y, 2, h);
    }
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, fog: false });
  const P = [], U = [], I = [];
  const quad = (a, b) => {   // a face from corner a to corner b (x, z), Y0 up to Y1, facing out (to the right of a->b); uv by bay and floor
    const i0 = P.length / 3, L = Math.hypot(b[0] - a[0], b[1] - a[1]), u1 = L / BAY / cols, v1 = (Y1 - Y0) / FH / rows;
    P.push(a[0], Y0, a[1], b[0], Y0, b[1], b[0], Y1, b[1], a[0], Y1, a[1]); U.push(0, 0, u1, 0, u1, v1, 0, v1);
    I.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  };
  quad([-15.2, 10.2], [15.2, 10.2]); quad([15.2, 10.2], [15.2, -10.2]); quad([-15.2, -10.2], [-15.2, 10.2]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
  const m = new THREE.Mesh(geo, mat); m.name = 'hotel:tower'; ctx.dyn.add(m);
  // the cornice over the lobby
  D.box('stone', 0x8a8478, 30.8, 0.4, 0.5, { x: 0, y: Y0 + 0.2, z: 10.3 }); D.box('stone', 0x6a665e, 30.8, 0.12, 0.6, { x: 0, y: Y0 + 0.46, z: 10.32 });
  for (const s of [-1, 1]) D.box('stone', 0x8a8478, 0.5, 0.4, 20.8, { x: s * 15.3, y: Y0 + 0.2, z: 0 });
}


// ================================================================== 2: the Linden (restaurant), kitchen, business centre
export function restaurant(ctx) {
  const { k, S, r } = ctx, D = k.det; ctx.ceil = 3.2; ctx.cw = 1.1; k.amb = [0x9a8470, 0.2];
  const T = { corrWall: 'h_stripeCream', hallFloor: 'h_terrazzo', roomWall: 'p_cream', signBg: 0x2a2a24, signInk: 0xe8dcb8, liftFrame: 0xb0a080, iceWall: 'p_cream' };
  core(ctx, T, { dirs: false });
  // the dining room (south, west of the kitchen): tables, booths, the wine wall, pendants
  patch(ctx, -XI, -1.1, 8.0, ZI, 'h_parquet', 'h_ceilWarm');
  extWall(ctx, 's', -XI, 8.0, 'h_stripeCream', { wins: winsAlong(-XI, 8.0, 3.8), ww: 2.0, sill: 0.5, head: 2.8 }); extWall(ctx, 'w', -1.1, ZI, 'h_walnut', { wins: [] });
  for (let i = 0; i < 5; i++) { const z = 0.8 + i * 1.8; into(k, -14.2, 0, z, HP, b => { b.box('vinyl', 0x4a1a14, 1.4, 0.45, 0.6, { y: 0.225, z: 0.3 }); b.box('vinyl', 0x4a1a14, 1.4, 0.7, 0.15, { y: 0.8, z: -0.05 }); b.box('wood', 0x2a1a10, 0.8, 0.04, 1.2, { x: 0, y: 0.74, z: 0.95 }); }); solidAt(ctx, -13.6, z, 0.7, 0.7, 0.76); }
  const tables = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = -10.5 + i * 3.6 + (j % 2) * 0.8, z = 1.8 + j * 2.8; tables.push([x, z]); into(k, x, 0, z, 0, b => { F.roundTable(b, 0.55, { cloth: true }); b.lathe('glass', 0xe0e8f0, [[0, 0], [0.03, 0], [0.004, 0.01], [0.004, 0.1], [0.04, 0.15], [0.04, 0.2], [0, 0.2]], { x: 0.2, y: 0.76, seg: 8 }); F.candles(b, 1, r); }); solidAt(ctx, x, z, 0.55, 0.55, 0.76, false); for (let c = 0; c < 4; c++) { const a = c * HP + 0.4; into(k, x + Math.sin(a) * 0.85, 0, z + Math.cos(a) * 0.85, a + PI, b => F.chair(b, { col: 0x2a4a3a })); } pendant(ctx, x, z, 0xffc890, 0.9, 1.0); }
  for (const [x, z] of [tables[1], tables[6], tables[9]]) { folk(ctx, 'sitter', x + 0.85, z, -HP, { extra: { sit: 'sitchat' } }); folk(ctx, 'sitter', x - 0.85, z, HP, { extra: { sit: 'sitdrink' } }); }
  // the host stand at the door from the lifts; the wine wall
  into(k, -1.8, 0, 0.0, 0, b => { b.box('wood', 0x3a2414, 0.7, 1.1, 0.45, { y: 0.55 }); b.box('paper', 0xf4f0e4, 0.25, 0.01, 0.35, { y: 1.11, rx: -0.3 }); F.lamp(b, { x: 0.2, y: 1.1, on: true }); }); solidAt(ctx, -1.8, 0, 0.35, 0.25, 1.1);
  folk(ctx, 'clerk', -1.8, -0.5, 0, { opts: who(r, { shirt: 0x1a1a1a, pants: 0x1a1a1a }) });
  sign(ctx, ['LINDEN', 'RESTAURANT'], -1.8, 2.6, -1.09, '+z', 0.9, 0.3, { pw: 384, ph: 128, bg: 0x1a2a20, ink: 0xe8dcb8 });
  into(k, 7.85, 0, 4.4, -HP, b => { b.box('wood', 0x2a1608, 5.0, 2.6, 0.4, { y: 1.3, z: -0.1 }); for (let i = 0; i < 18; i++) for (let j = 0; j < 8; j++) b.cyl('glass', [0x3a1010, 0x2a3a1a, 0xd8d0a0][(i + j) % 3], 0.035, 0.3, { x: -2.2 + i * 0.26, y: 0.3 + j * 0.28, z: 0.05, rx: HP, c: true }); });
  k.solid(7.5, 0, 1.9, 8.0, 2.6, 6.9); k.lamp(7.2, 1.6, 4.4, 0xffb870, 1.0, 3.5);
  for (const w of [[-8, 3.5], [-2, 3.5], [3.5, 3.5]]) downlight(ctx, w[0], 9.0, 0xffd8a0, 0.6, 3);
  for (let j = 0; j < 3; j++) folk(ctx, 'walker', 0, 0, 0, { opts: who(r, { shirt: 0xe8e4dc, pants: 0x1a1a1a }), extra: { route: [[8.6, 3.0], [-4, 0.4 + j * 3], [-12, 1 + j * 2.4]] } });
  // ---- the kitchen (east): steel, ranges under a hood, the pass, the walk-in, the dish pit
  patch(ctx, 8.1, -1.1, XI, ZI, 'h_kitchen', 'h_acoustic', 3.0);
  k.wall(8.0, -1.2, 8.0, ZI, ctx.ceil, 'h_white', { t: 0.2, matB: 'h_stripeCream', doors: [{ at: 4.2, w: 1.2, h: 2.2 }], base: 'B' });
  extWall(ctx, 'e', -1.1, ZI, 'h_white', { wins: [] }); extWall(ctx, 's', 8.0, XI, 'h_white', { wins: [11.4], ww: 1.2, sill: 1.4 });
  into(k, 14.45, 0, 4.4, -HP, b => { for (let i = 0; i < 4; i++) { b.box('steel', 0x9a9ea2, 1.0, 0.9, 0.8, { x: -1.5 + i * 1.0, y: 0.45 }); for (let q = 0; q < 4; q++) b.cyl('iron', 0x1a1a1a, 0.11, 0.02, { x: -1.5 + i * 1.0 + (q % 2 - 0.5) * 0.45, y: 0.91, z: (q >> 1) * 0.38 - 0.19 }); b.box('iron', 0x1a1a1a, 0.9, 0.12, 0.05, { x: -1.5 + i * 1.0, y: 0.7, z: 0.41 }); } b.box('steel', 0xb8bcc0, 4.4, 0.6, 1.1, { y: 2.5, z: -0.1 }); b.box('plain', 0xfff4d8, 4.0, 0.02, 0.8, { y: 2.19, z: -0.1, glow: 2 }); });
  k.solid(14.05, 0, 2.3, 14.85, 0.92, 6.5); k.lamp(14.0, 1.9, 4.4, 0xfff0d8, 1.6, 4.5);
  for (const z of [3.0, 5.8]) { into(k, 11.5, 0, z, 0, b => { b.box('steel', 0xc8ccd0, 2.4, 0.04, 0.8, { y: 0.9 }); b.box('steel', 0xa8acb0, 2.4, 0.02, 0.8, { y: 0.25 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('steel', 0xa8acb0, 0.02, 0.9, { x: sx * 1.15, y: 0, z: sz * 0.37 }); }); solidAt(ctx, 11.5, z, 1.2, 0.4, 0.92); for (const [kk, dx] of [['pot', -0.7], ['pan', 0.1], ['plate', 0.7], ['kettle', 0.3]]) k.place(kk, 11.5 + dx, 0.92, z + (r() - 0.5) * 0.4, r() * 3); }
  into(k, 9.0, 0, 9.4, PI, b => { b.box('steel', 0xc8ccd0, 2.0, 0.9, 0.7, { y: 0.45 }); b.box('steel', 0x9a9ea2, 0.7, 0.3, 0.5, { x: -0.5, y: 0.75 }); b.box('steel', 0xd8dcd8, 0.6, 0.7, 0.6, { x: 0.6, y: 1.25 }); }); solidAt(ctx, 9.0, 9.4, 1.0, 0.35, 0.9);
  into(k, 13.2, 0, -0.9, 0, b => { b.box('steel', 0xb8bcc0, 2.6, 2.5, 0.1, { y: 1.25 }); b.box('steel', 0x9a9ea2, 1.0, 2.1, 0.06, { y: 1.05, z: 0.08 }); b.box('chrome', 0xd8d8d8, 0.05, 0.4, 0.08, { x: 0.35, y: 1.1, z: 0.14 }); }); sign(ctx, ['WALK-IN'], 13.2, 2.3, -0.75, '+z', 0.3, 0.08, { bg: 0x1a3a8a, ink: 0xffffff, serif: false });
  for (const x of [10, 12.5]) for (const z of [2.5, 7]) k.shoplight(x, z, { y: 2.8, col: 0xf4f8ff });
  folk(ctx, 'cook', 13.6, 3.6, HP, { opts: who(r, { shirt: 0xf4f4f0, pants: 0x2a2a2a }) }); folk(ctx, 'cook', 12.3, 5.0, -HP, { opts: who(r, { shirt: 0xf4f4f0, pants: 0x2a2a2a }) }); folk(ctx, 'sinker', 9.0, 8.8, PI, { opts: who(r, { shirt: 0xe8e8e0 }) });
  k.decal('grime', 12, 0.01, 4.4, 'floor', 3, 2, 0, 0.5); k.decal('water', 9, 0.01, 8.6, 'floor', 1.2, 1, 0, 0.6);
  // ---- north-west: the private dining room and the business centre
  patch(ctx, -XI, -ZI, -2.9, -1.3, 'c_green', 'h_ceilWarm', 3.0);
  extWall(ctx, 'n', -XI, -2.8, 'h_damaskGold', { wins: [-12.5, -8.8, -4.8] }); extWall(ctx, 'w', -ZI, -1.1, 'h_damaskGold', { wins: [-5.5] });
  wall(ctx, -XI, -1.2, -2.8, -1.2, 'h_stripeCream', 'h_damaskGold', [{ at: 3.4, w: 1.6, h: 2.4 }, { at: 9.8, w: 0.95, h: 2.1 }]);
  wall(ctx, -6.85, -ZI, -6.85, -1.3, 'p_grey', 'h_damaskGold', [], { base: 'AB' });
  into(k, -10.8, 0, -5.5, 0, b => { b.box('wood', 0x3a2010, 1.2, 0.05, 4.2, { y: 0.76 }); for (const s of [-1, 1]) for (const z of [-1.8, 1.8]) b.box('wood', 0x3a2010, 0.08, 0.74, 0.08, { x: s * 0.5, y: 0.37, z }); b.box('fabric', 0xf4f0e4, 0.5, 0.005, 3.8, { y: 0.786 }); for (let i = 0; i < 5; i++) F.candles(b, 2, r); });
  solidAt(ctx, -10.8, -5.5, 0.6, 2.1, 0.78, false); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) into(k, -10.8 + s * 0.85, 0, -7.2 + i * 0.85, -s * HP, b => F.chair(b, { col: 0x6a1a1a, back: 'plush' }));
  chandelier(ctx, -10.8, -5.5, 0.9, 1.8);
  // the business centre: desks of computers, a printer, the glass wall
  patch(ctx, -6.75, -ZI, -2.9, -1.3, 'c_grey', 'h_acoustic', 2.8);
  for (let i = 0; i < 3; i++) { const z = -9.0 + i * 2.0; into(k, -4.8, 0, z, 0, b => { F.desk(b, 2.8, { lamp: false }); for (const x of [-0.8, 0.6]) { b.box('plastic', 0xd8d8d8, 0.5, 0.34, 0.04, { x, y: 1.0, z: -0.12 }); b.box('glass', 0x3a6ab0, 0.46, 0.3, 0.005, { x, y: 1.0, z: -0.098, glow: 1.2 }); b.box('plastic', 0xd8d8d8, 0.06, 0.2, 0.06, { x, y: 0.86, z: -0.15 }); b.box('plastic', 0xe8e8e8, 0.4, 0.015, 0.14, { x, y: 0.775, z: 0.1 }); } }); solidAt(ctx, -4.8, z, 1.4, 0.3, 0.77); k.place('chair', -5.4, 0, z + 0.6, PI); }
  into(k, -3.3, 0, -2.0, -HP, b => { b.box('plastic', 0xe0e0dc, 0.6, 0.9, 0.55, { y: 0.45 }); b.box('plastic', 0x3a3a3a, 0.5, 0.06, 0.4, { y: 0.93 }); }); solidAt(ctx, -3.3, -2.0, 0.3, 0.3, 0.95);
  downlight(ctx, -4.8, -7.5, 0xf0f4ff, 1.0, 4.5); downlight(ctx, -4.8, -3.8, 0xf0f4ff, 1.0, 4.5);
  sign(ctx, ['BUSINESS CENTRE'], -4.8, 2.35, -1.09, '+z', 0.6, 0.12, { bg: 0x2a2a24, ink: 0xe8dcb8, serif: false });
  folk(ctx, 'phoner', -4.2, -4.0, PI * 0.5, {});
  // ---- north-east: the pantry
  patch(ctx, 6.1, -ZI, XI, -1.3, 'h_kitchen', 'h_acoustic', 2.8);
  extWall(ctx, 'n', 6.0, XI, 'h_white', { wins: [] }); extWall(ctx, 'e', -ZI, -1.1, 'h_white', { wins: [] });
  wall(ctx, 6.0, -1.2, XI, -1.2, 'h_stripeCream', 'h_white', [{ at: 6.2, w: 1.1, h: 2.2 }]);
  for (let i = 0; i < 5; i++) { const sh = k.place('metalshelf', 6.8 + i * 1.1, 0, -9.5, 0, { back: true }); if (sh.levels) k.fillShelf(sh, ['soup', 'beans', 'cereal', 'jar', 'boxS', 'bottle', 'soda'], 0.85); }
  k.place('freezer', 14.2, 0, -5.0, -HP, { back: true }); k.place('fridge', 14.2, 0, -3.4, -HP, { back: true });
  k.shoplight(10, -5.5, { y: 2.6 });
}

// ================================================================== 3: the ballroom and meeting rooms
export function ballroom(ctx) {
  const { k, S, r } = ctx, D = k.det; ctx.ceil = 4.2; ctx.cw = 1.1; k.amb = [0x9a8470, 0.21];
  const T = { corrWall: 'h_ballroom', hallFloor: 'c_runner', roomWall: 'p_beige', signBg: 0x1a1008, signInk: 0xd8b860, liftFrame: 0xc8a050, iceWall: 'p_beige' };
  core(ctx, T, { dirs: false });
  // pre-function foyer along the front of the ballroom
  patch(ctx, -XI, -1.1, XI, 1.9, 'c_runner', 'h_ceilWarm');
  extWall(ctx, 'w', -1.1, 1.9, 'h_ballroom', { wins: [0.4], ww: 1.4 }); extWall(ctx, 'e', -1.1, 1.9, 'h_ballroom', { wins: [0.4], ww: 1.4 });
  for (let x = -12; x <= 12; x += 4) chandelier(ctx, x, 0.4, 0.6, 1.0);
  into(k, -6.0, 0, 1.2, PI, b => { b.box('fabric', 0x1a2a4a, 2.4, 0.76, 0.7, { y: 0.38 }); b.box('fabric', 0xf4f0e4, 2.5, 0.02, 0.75, { y: 0.77 }); for (let i = 0; i < 12; i++) b.box('paper', 0xf8f8f4, 0.09, 0.01, 0.06, { x: -1.0 + (i % 6) * 0.2, y: 0.785, z: -0.15 + Math.floor(i / 6) * 0.18 }); }); solidAt(ctx, -6.0, 1.2, 1.2, 0.35, 0.77);
  sign(ctx, ['WELCOME', 'THE HARBOUR TRUST WINTER GALA'], 4.0, 1.4, 1.75, '-z', 1.2, 0.5, { pw: 384, ph: 160, bg: 0x1a2a4a, ink: 0xe8dcb8 });
  into(k, 4.0, 0, 1.8, PI, b => { b.box('wood', 0x2a1a10, 0.04, 1.6, 0.04, { y: 0.8, z: 0.1 }); for (const s of [-1, 1]) b.box('wood', 0x2a1a10, 0.04, 1.6, 0.04, { x: s * 0.5, y: 0.8, rx: s * 0.1 }); });
  folk(ctx, 'clerk', -6.0, 1.8, PI, { opts: who(r, { shirt: 0x1a1a2a }) });
  // the ballroom
  patch(ctx, -XI, 2.1, XI, ZI, 'c_burgundy', 'h_ceilWarm');
  k.wall(-XI, 2.0, XI, 2.0, ctx.ceil, 'h_ballroom', { t: 0.2, matB: 'h_ballroom', doors: [{ at: 8.85, w: 1.8, h: 2.6 }, { at: 20.85, w: 1.8, h: 2.6 }], base: 'AB' });
  extWall(ctx, 's', -XI, XI, 'h_ballroom', { wins: winsAlong(-XI, XI, 5.0), ww: 2.0, sill: 0.6, head: 3.6 }); extWall(ctx, 'w', 2.0, ZI, 'h_ballroom', { wins: [] }); extWall(ctx, 'e', 2.0, ZI, 'h_ballroom', { wins: [] });
  for (let x = -12; x <= 6; x += 3.6) for (const z of [4.0, 7.6]) { into(k, x, 0, z, 0, b => { F.roundTable(b, 0.8, { cloth: true }); b.lathe('glass', 0xd8e0e8, [[0, 0], [0.06, 0], [0.08, 0.3], [0, 0.3]], { y: 0.76, seg: 10 }); for (let i = 0; i < 7; i++) b.sphere('fabric', [0xf8f8f0, 0xd8c060, 0xc82840][i % 3], 0.05, { x: (r() - 0.5) * 0.15, y: 1.1 + r() * 0.1, z: (r() - 0.5) * 0.15 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.cyl('enamel', 0xf8f8f4, 0.12, 0.01, { x: Math.sin(a) * 0.62, y: 0.765, z: Math.cos(a) * 0.62 }); } }); solidAt(ctx, x, z, 0.8, 0.8, 0.77, false); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; into(k, x + Math.sin(a) * 1.15, 0, z + Math.cos(a) * 1.15, a + PI, b => F.chair(b, { col: 0xf0e8d8, wood: 0xc8a050, back: 'plush' })); } }
  // the dance floor and the stage at the east end
  D.box('wood', 0x9a6a3a, 4.8, 0.012, 6.0, { x: 9.0, y: 0.006, z: 6.0 }); for (let i = 0; i < 8; i++) D.box('wood', 0x7a4a2a, 0.01, 0.014, 6.0, { x: 6.9 + i * 0.6, y: 0.007, z: 6.0 });
  k.box(12.0, 0, 2.5, XI, 0.6, ZI, 'h_walnut'); D.box('fabric', 0x5a1a20, 0.1, ctx.ceil - 0.6, 7.4, { x: XI - 0.1, y: ctx.ceil / 2 + 0.3, z: 6.2 });
  for (const z of [3.6, 8.8]) D.box('fabric', 0x5a1a20, 0.3, ctx.ceil - 0.6, 1.4, { x: 12.3, y: ctx.ceil / 2 + 0.3, z });
  into(k, 13.2, 0.6, 6.2, -HP, b => { b.box('wood', 0x3a2414, 0.6, 1.15, 0.45, { y: 0.575 }); b.cyl('steel', 0x1a1a1a, 0.006, 0.35, { y: 1.15, z: 0.1, rx: -0.4 }); b.sphere('plastic', 0x1a1a1a, 0.02, { y: 1.47, z: 0.24 }); }); k.solid(12.95, 0.6, 5.85, 13.45, 1.75, 6.55, { shadow: false });
  for (let i = 0; i < 3; i++) { k.box(12.0 - 0.3 - i * 0.0, 0, 5.4 + i * 0.0, 12.0, 0.2 * (i + 1), 7.0, 'h_walnut'); }
  for (const z of [3.5, 6.2, 9.0]) { k.lamp(11.0, 3.6, z, 0xffe8c8, 1.6, 6); D.box('iron', 0x1a1a1a, 0.15, 0.2, 0.25, { x: 11.0, y: 3.9, z, rx: 0.5 }); }
  for (const x of [-10, -3, 4]) chandelier(ctx, x, 5.8, 1.8, 3.4);
  sign(ctx, ['GRAND BALLROOM'], -6.0, 2.85, 1.89, '-z', 1.2, 0.2, { pw: 512, ph: 80 });
  for (let i = 0; i < 4; i++) { const [x, z] = [[-12, 4.0], [-4.8, 7.6], [1.6, 4.0], [-8.4, 4.0]][i]; folk(ctx, 'sitter', x + 1.15, z, -HP, { extra: { sit: i % 2 ? 'sitdrink' : 'sitchat' } }); }
  folk(ctx, 'chatter', 8.5, 5.4, HP, {}); folk(ctx, 'chatter', 9.4, 5.4, -HP, {}); folk(ctx, 'walker', 0, 0, 0, { opts: who(r, { shirt: 0xf0ece4, pants: 0x1a1a1a }), extra: { route: [[-12, 5.8], [5, 5.8], [8, 3]] } });
  // meeting rooms (north): A, B and C
  const meet = (x0, x1, name, wallM) => {
    patch(ctx, x0 + 0.1, -ZI, x1 - 0.1, -1.3, 'c_navy', 'h_acoustic', 3.0);
    const cx = (x0 + x1) / 2, L = Math.min(x1 - x0 - 1.8, 5.2);
    into(k, cx, 0, -5.4, 0, b => { b.box('wood', 0x3a2414, L, 0.05, 1.3, { y: 0.75 }); for (const s of [-1, 1]) b.box('wood', 0x3a2414, 0.08, 0.73, 1.0, { x: s * (L / 2 - 0.3), y: 0.37 }); for (let i = 0; i < Math.floor(L / 0.8); i++) { b.box('paper', 0xf4f0e4, 0.21, 0.005, 0.3, { x: -L / 2 + 0.5 + i * 0.8, y: 0.778, z: 0.35 }); b.box('paper', 0xf4f0e4, 0.21, 0.005, 0.3, { x: -L / 2 + 0.5 + i * 0.8, y: 0.778, z: -0.35 }); } });
    solidAt(ctx, cx, -5.4, L / 2, 0.65, 0.78, false); for (let i = 0; i < Math.floor(L / 0.8); i++) for (const s of [-1, 1]) k.place('chair', cx - L / 2 + 0.5 + i * 0.8, 0, -5.4 + s * 0.95, s > 0 ? PI : 0);
    D.box('plastic', 0xf4f4f0, Math.min(2.4, x1 - x0 - 1), 1.4, 0.02, { x: cx, y: 1.7, z: -ZI + 0.03 }); downlight(ctx, cx - 1.2, -5.4, 0xf4f8ff, 0.9); downlight(ctx, cx + 1.2, -5.4, 0xf4f8ff, 0.9);
    sign(ctx, [name], cx, 2.4, -1.09, '+z', 0.6, 0.15);
  };
  extWall(ctx, 'n', -XI, -2.8, 'p_beige', { wins: [-12.8, -8.8, -4.8] }); extWall(ctx, 'w', -ZI, -1.1, 'p_beige', { wins: [] }); extWall(ctx, 'n', 6.0, XI, 'p_beige', { wins: [8.2, 12.6] }); extWall(ctx, 'e', -ZI, -1.1, 'p_beige', { wins: [] });
  wall(ctx, -XI, -1.2, -2.8, -1.2, 'h_ballroom', 'p_beige', [{ at: 2.0, w: 0.95, h: 2.1 }, { at: 9.8, w: 0.95, h: 2.1 }]); wall(ctx, 6.0, -1.2, XI, -1.2, 'h_ballroom', 'p_beige', [{ at: 1.5, w: 0.95, h: 2.1 }]);
  wall(ctx, -6.85, -ZI, -6.85, -1.3, 'p_beige', 'p_beige', []);
  meet(-XI, -6.85, 'SALON A', 'p_beige'); meet(-6.85, -2.8, 'SALON B', 'p_beige'); meet(6.0, XI, 'SALON C', 'p_beige');
  folk(ctx, 'phoner', -4.6, -3.2, 0, {});
}

// ================================================================== 4: pool, gym, spa
export function pool(ctx) {
  const { k, S, r } = ctx, D = k.det; ctx.ceil = 4.0; ctx.cw = 1.1; k.amb = [0x8aa0b0, 0.22];
  const T = { corrWall: 'h_white', hallFloor: 'h_deck', roomWall: 'p_mint', signBg: 0x1a3a4a, signInk: 0xe8f4f8, liftFrame: 0xb0b8c0, iceWall: 'p_mint', plateSans: true };
  core(ctx, T, { dirs: false });
  // ---- the pool hall (south-west): the pool is a tank with a wide stone coping you step up onto; the water stands
  // knee-deep in it (you wade), the hall's floor stays level with the lifts so every door is a doorway
  const DY = 0.5, P0 = [-12.4, 1.8], P1 = [-0.4, 6.6], RIM = 0.9;
  k.floor(-XI, -1.1, 4.0, ZI, 'h_deck', { skip: [[P0[0], P0[1], P1[0], P1[1]]] }); k.floor(P0[0], P0[1], P1[0], P1[1], 'h_pooltile'); k.ceiling(-XI, -1.1, 4.0, ZI, 'h_ceil', { y: ctx.ceil });
  extWall(ctx, 's', -XI, 4.0, 'h_white', { wins: winsAlong(-XI, 4.0, 3.8), ww: 2.4, sill: 0.9, head: 3.5 }); extWall(ctx, 'w', -1.1, ZI, 'h_white', { wins: [4.4], ww: 3.0, sill: 0.9, head: 3.5 });
  const rim = (x0, z0, x1, z1) => k.box(x0, 0, z0, x1, DY, z1, 'h_deck', { faces: 'Yxz' + 'XZ', step: 0.5 });
  rim(P0[0] - RIM, P0[1] - RIM, P1[0] + RIM, P0[1]); rim(P0[0] - RIM, P1[1], P1[0] + RIM, P1[1] + RIM); rim(P0[0] - RIM, P0[1], P0[0], P1[1]); rim(P1[0], P0[1], P1[0] + RIM, P1[1]);
  // the tank's inside faces: tile
  for (const [x0, z0, x1, z1, f] of [[P0[0], P0[1] - 0.001, P1[0], P0[1], 'Z'], [P0[0], P1[1], P1[0], P1[1] + 0.001, 'z'], [P0[0] - 0.001, P0[1], P0[0], P1[1], 'X'], [P1[0], P0[1], P1[0] + 0.001, P1[1], 'x']]) k.box(x0, 0, z0, x1, DY - 0.001, z1, 'h_pooltile', { faces: f, collide: false });
  for (const [x0, z0, x1, z1] of [[P0[0] - RIM, P0[1] - RIM, P1[0] + RIM, P0[1] - RIM + 0.12], [P0[0] - RIM, P1[1] + RIM - 0.12, P1[0] + RIM, P1[1] + RIM], [P0[0] - RIM, P0[1] - RIM, P0[0] - RIM + 0.12, P1[1] + RIM], [P1[0] + RIM - 0.12, P0[1] - RIM, P1[0] + RIM, P1[1] + RIM]]) D.box('stone', 0xe8e4dc, x1 - x0, 0.05, z1 - z0, { x: (x0 + x1) / 2, y: DY + 0.025, z: (z0 + z1) / 2 });
  // steps up onto the coping (both ends) and down into the water at the shallow end; a ladder at the deep end
  for (const [x0, x1] of [[P1[0] + RIM, P1[0] + RIM + 0.35], [P0[0] - RIM - 0.35, P0[0] - RIM]]) k.box(x0, 0, (P0[1] + P1[1]) / 2 - 0.7, x1, DY / 2, (P0[1] + P1[1]) / 2 + 0.7, 'h_deck', { step: 0.5 });
  k.box(P1[0] - 0.4, 0, P0[1] + 0.6, P1[0], DY / 2, P1[1] - 0.6, 'h_pooltile', { step: 0.4 });
  for (const s of [-1, 1]) D.tube('chrome', 0xd8d8d8, [[P0[0] + 1.0 + s * 0.25, DY + 0.9, P0[1] - 0.25], [P0[0] + 1.0 + s * 0.25, DY + 0.9, P0[1] + 0.05], [P0[0] + 1.0 + s * 0.25, 0.1, P0[1] + 0.12]], 0.02, { seg: 6 });
  // the water: its own see-through surface, moving
  const wtex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#2a8aa8'; g.fillRect(0, 0, 256, 256); g.strokeStyle = 'rgba(220,250,255,.35)'; g.lineWidth = 2; for (let i = 0; i < 60; i++) { g.beginPath(); const x = r() * 256, y = r() * 256; g.moveTo(x, y); g.bezierCurveTo(x + 20, y - 10, x + 30, y + 14, x + 50, y + 2); g.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const water = new THREE.Mesh(new THREE.PlaneGeometry(P1[0] - P0[0], P1[1] - P0[1]).rotateX(-HP), new THREE.MeshBasicMaterial({ map: wtex, color: 0x9ad8e8, transparent: true, opacity: 0.6, depthWrite: false }));
  water.position.set((P0[0] + P1[0]) / 2, DY - 0.08, (P0[1] + P1[1]) / 2); water.renderOrder = 5; water.name = 'hotel:water'; ctx.dyn.add(water);
  ctx.anim.push((t) => { wtex.offset.set(t * 0.03, Math.sin(t * 0.4) * 0.05); });
  for (let x = P0[0] + 1.5; x < P1[0]; x += 3) k.lamp(x, 0.2, (P0[1] + P1[1]) / 2, 0x6ad8f0, 0.7, 3.2);
  for (let x = -11; x <= 2; x += 4.5) for (const z of [2.0, 8.4]) { k.lamp(x, 3.6, z, 0xf0f8ff, 1.4, 7); D.box('plastic', 0xe8ecf0, 0.5, 0.06, 0.5, { x, y: ctx.ceil - 0.03, z }); D.box('plain', 0xf8fcff, 0.42, 0.01, 0.42, { x, y: ctx.ceil - 0.065, z, glow: 2.4 }); }
  for (const [x, z, d] of [[-11, P0[1] - 0.45, '1.2 M'], [-1.6, P0[1] - 0.45, '0.9 M'], [-6, P1[1] + 0.45, 'NO DIVING']]) sign(ctx, [d], x, DY + 0.052, z, 'up', 0.5, 0.12, { bg: 0xe8e4dc, ink: 0x1a3a6a, serif: false });
  for (let i = 0; i < 5; i++) { const x = -12.6 + i * 2.4; into(k, x, 0, 8.75, HP, b => { b.box('plastic', 0xf4f4f0, 0.7, 0.06, 1.9, { y: 0.32 }); b.box('plastic', 0xf4f4f0, 0.7, 0.06, 0.7, { y: 0.6, z: -0.8, rx: -0.9 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('plastic', 0xe8e8e4, 0.04, 0.3, 0.04, { x: sx * 0.3, y: 0.15, z: sz * 0.85 }); b.box('fabric', [0x3a8ac8, 0xf8f8f4, 0xe8a030][i % 3], 0.6, 0.02, 1.2, { y: 0.36, z: 0.2 }); }); k.solid(x - 0.95, 0, 8.4, x + 0.95, 0.38, 9.1, { shadow: false }); }
  into(k, -14.2, 0, 4.2, HP, b => { for (const s of [-1, 1]) { b.box('paint', 0xf0f0f0, 0.06, 2.0, 0.06, { x: s * 0.35, y: 1.0, z: 0.2, rx: -0.15 }); b.box('paint', 0xf0f0f0, 0.06, 2.0, 0.06, { x: s * 0.35, y: 1.0, z: -0.2, rx: 0.15 }); } b.box('paint', 0xf0f0f0, 0.8, 0.06, 0.5, { y: 1.9 }); b.box('paint', 0xf0f0f0, 0.8, 0.5, 0.06, { y: 2.2, z: -0.25 }); }); k.solid(-14.6, 0, 3.8, -13.8, 2.2, 4.6, { shadow: false });
  sign(ctx, ['POOL HOURS 6 AM – 10 PM', 'NO LIFEGUARD ON DUTY'], -XI + 0.02, 2.0, 1.0, '+x', 0.8, 0.25, { pw: 384, ph: 128, bg: 0xf4f4f0, ink: 0x1a3a6a, serif: false });
  folk(ctx, 'chatter', -1.0, 0.2, PI, {}); folk(ctx, 'sitter', -10.2, 8.75, HP, { extra: { sit: 'sit' } }); folk(ctx, 'sitter', -5.4, 8.75, HP, { extra: { sit: 'sitdrink' } }); folk(ctx, 'chatter', -8.0, 7.55, PI * 0.9, {});
  // ---- the gym (south-east)
  patch(ctx, 4.1, -1.1, XI, ZI, 'h_rubber', 'h_acoustic', 3.2);
  k.wall(4.0, -1.2, 4.0, ZI, ctx.ceil, 'p_grey', { t: 0.2, matB: 'h_white', doors: [{ at: 0.9, w: 1.0, h: 2.2 }], base: 'AB' });
  extWall(ctx, 's', 4.0, XI, 'p_grey', { wins: [6.5, 9.5, 12.5], ww: 2.2, sill: 0.5, head: 2.9 }); extWall(ctx, 'e', -1.1, ZI, 'p_grey', { wins: [] });
  for (let i = 0; i < 4; i++) { const x = 5.6 + i * 1.3; into(k, x, 0, 8.6, PI, b => { b.box('plastic', 0x1a1a1a, 0.8, 0.2, 1.9, { y: 0.12 }); b.box('rubber', 0x2a2a2a, 0.55, 0.01, 1.5, { y: 0.225 }); for (const s of [-1, 1]) b.box('steel', 0x8a8a8a, 0.04, 1.2, 0.04, { x: s * 0.36, y: 0.75, z: -0.75, rx: 0.15 }); b.box('plastic', 0x1a1a1a, 0.8, 0.3, 0.1, { y: 1.35, z: -0.85, rx: 0.5 }); b.box('glass', 0x40ff80, 0.3, 0.15, 0.005, { y: 1.38, z: -0.79, rx: 0.5, glow: 1.2 }); }); solidAt(ctx, x, 8.6, 0.4, 0.95, 1.3, false); }
  into(k, 14.5, 0, 4.4, -HP, b => { b.box('steel', 0x2a2a2a, 3.0, 0.05, 0.5, { y: 0.6 }); b.box('steel', 0x2a2a2a, 3.0, 0.05, 0.5, { y: 0.25 }); for (let i = 0; i < 10; i++) { const w = 0.03 + i * 0.006; b.rod('iron', 0x1a1a1a, 0.015, 0.25, { x: -1.35 + i * 0.3, y: 0.68 + w, z: 0 }); for (const s of [-1, 1]) b.cyl('iron', 0x2a2a2a, w + 0.02, 0.05, { x: -1.35 + i * 0.3 + s * 0.1, y: 0.68 + w, rz: HP, c: true }); } b.box('glass', 0x9ab0b8, 3.6, 1.8, 0.01, { y: 1.8, z: -0.24, glow: 0.4 }); });
  k.solid(14.25, 0, 2.9, 14.85, 0.75, 5.9);
  into(k, 9.0, 0, 3.0, 0.3, b => { b.box('vinyl', 0x1a1a1a, 0.3, 0.08, 1.2, { y: 0.45 }); b.box('steel', 0x6a6a6a, 0.08, 0.42, 0.08, { y: 0.21 }); for (const s of [-1, 1]) b.box('steel', 0x6a6a6a, 0.05, 1.2, 0.05, { x: s * 0.6, y: 0.6, z: -0.5 }); b.rod('steel', 0xa0a0a0, 0.014, 1.6, { y: 1.1, z: -0.5 }); for (const s of [-1, 1]) b.cyl('iron', 0x1a1a1a, 0.2, 0.05, { x: s * 0.7, y: 1.1, z: -0.5, rz: HP, c: true }); }); solidAt(ctx, 9.0, 3.0, 0.7, 0.7, 1.3, false);
  for (const z of [2.2, 6.0]) for (const x of [6.5, 11.0]) downlight(ctx, x, z, 0xf4f8ff, 1.1, 5);
  k.place('fan', 5.0, 0, 1.0, 0.5); folk(ctx, 'walker', 0, 0, 0, { extra: { route: [[5.6, 7.6], [12, 7.6], [12, 1.0]] } });
  sign(ctx, ['FITNESS CENTRE'], 4.0 - 0.11, 2.6, 0.9, '-x', 0.6, 0.12, { bg: 0x1a3a4a, ink: 0xe8f4f8, serif: false });
  // ---- the spa (north-west): reception, a treatment room, the sauna
  patch(ctx, -XI, -ZI, -2.9, -1.3, 'h_parquetLight', 'h_ceilWarm', 2.8);
  extWall(ctx, 'n', -XI, -2.8, 'h_grass', { wins: [-12.8, -4.8] }); extWall(ctx, 'w', -ZI, -1.1, 'h_grass', { wins: [] });
  wall(ctx, -XI, -1.2, -2.8, -1.2, 'h_white', 'h_grass', [{ at: 9.0, w: 1.4, h: 2.3 }]);
  wall(ctx, -8.6, -ZI, -8.6, -1.3, 'h_grass', 'h_cedar', [{ at: 6.5, w: 0.8, h: 2.0 }]);
  wall(ctx, -XI, -5.2, -8.6, -5.2, 'h_cedar', 'h_grass', [], { base: '' });
  into(k, -5.0, 0, -3.0, 0, b => { b.box('stone', 0xd8d0c0, 1.8, 1.05, 0.6, { y: 0.525 }); b.box('wood', 0xc89a62, 1.9, 0.04, 0.7, { y: 1.07 }); F.candles(b, 3, r); }); solidAt(ctx, -5.0, -3.0, 0.9, 0.3, 1.07);
  folk(ctx, 'clerk', -5.0, -3.8, 0, { opts: who(r, { female: true, shirt: 0xf0ece4 }) });
  into(k, -5.0, 0, -8.2, 0, b => { b.box('fabric', 0xf4f0e8, 0.7, 0.12, 1.9, { y: 0.72 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood', 0xc89a62, 0.05, 0.66, 0.05, { x: sx * 0.3, y: 0.33, z: sz * 0.85 }); }); solidAt(ctx, -5.0, -8.2, 0.35, 0.95, 0.78, false);
  F.into(k, -3.3, 0, -9.3, 0, b => F.plant(b, { h: 1.4, r })); for (const z of [-7.5, -3.5]) { k.lamp(-5.5, 2.3, z, 0xffd8b0, 0.9, 4); }
  sign(ctx, ['THE SPA'], -5.0, 2.3, -1.09, '+z', 0.5, 0.12, { bg: 0x2a2a24, ink: 0xe8e0d0 });
  // the sauna: cedar, slatted benches, the stove's glow
  patch(ctx, -XI, -ZI, -8.7, -5.3, 'h_cedar', 'h_cedar', 2.4, 0.015);
  for (let i = 0; i < 2; i++) k.box(-XI, 0, -ZI, -XI + 0.6 + i * 0.0, 0.45 + i * 0.45, -ZI + 4.4 - i * 0.0, 'h_cedar');
  into(k, -9.4, 0, -9.3, 0, b => { b.box('steel', 0x2a2a2a, 0.6, 0.8, 0.5, { y: 0.4 }); for (let i = 0; i < 14; i++) b.sphere('stone', 0x5a5a5a, 0.06, { x: (Math.random() - 0.5) * 0.45, y: 0.85, z: (Math.random() - 0.5) * 0.35 }); b.box('plain', 0xff5010, 0.4, 0.06, 0.01, { y: 0.3, z: 0.255, glow: 2.4 }); });
  solidAt(ctx, -9.4, -9.3, 0.3, 0.25, 0.9); k.lamp(-9.4, 0.8, -8.6, 0xff7030, 0.9, 3.5); k.lamp(-12, 2.0, -7.5, 0xffb070, 0.5, 3.5);
  folk(ctx, 'sitter', -14.4, -7.4, HP, { opts: who(r, { shirt: 0xf8f8f4 }), extra: { sit: 'sit', base: 0.45 } });
  // ---- the locker rooms (north-east)
  patch(ctx, 6.1, -ZI, XI, -1.3, 'h_white', 'h_acoustic', 2.8);
  extWall(ctx, 'n', 6.0, XI, 'h_white', { wins: [] }); extWall(ctx, 'e', -ZI, -1.1, 'h_white', { wins: [] });
  wall(ctx, 6.0, -1.2, 10.4, -1.2, 'h_white', 'h_white', [{ at: 2.2, w: 0.95, h: 2.1 }]); wall(ctx, 10.4, -1.2, XI, -1.2, 'h_white', 'h_white', [{ at: 2.2, w: 0.95, h: 2.1 }]); wall(ctx, 10.4, -ZI, 10.4, -1.3, 'h_white', 'h_white', []);
  for (const [x0, x1] of [[6.2, 10.2], [10.6, 14.7]]) { into(k, (x0 + x1) / 2, 0, -9.5, 0, b => { const n = Math.floor((x1 - x0) / 0.4); for (let i = 0; i < n; i++) { b.box('paint', [0x3a5a7a, 0x7a3a3a][x0 > 10 ? 1 : 0], 0.38, 1.9, 0.5, { x: -(x1 - x0) / 2 + 0.2 + i * 0.4, y: 0.95 }); b.box('chrome', 0xc8c8c8, 0.02, 0.1, 0.02, { x: -(x1 - x0) / 2 + 0.33 + i * 0.4, y: 1.1, z: 0.26 }); for (let s = 0; s < 4; s++) b.box('steel', 0x1a1a1a, 0.2, 0.01, 0.005, { x: -(x1 - x0) / 2 + 0.2 + i * 0.4, y: 1.7 + s * 0.03, z: 0.252 }); } }); k.solid(x0, 0, -ZI, x1, 1.9, -9.25); into(k, (x0 + x1) / 2, 0, -6.5, 0, b => { b.box('wood', 0xc89a62, 3.0, 0.05, 0.4, { y: 0.45 }); for (const s of [-1, 1]) b.box('steel', 0x8a8a8a, 0.05, 0.43, 0.3, { x: s * 1.3, y: 0.22 }); }); solidAt(ctx, (x0 + x1) / 2, -6.5, 1.5, 0.2, 0.47, false); downlight(ctx, (x0 + x1) / 2, -5.0, 0xf4f8ff, 1.0); }
  sign(ctx, ['MEN'], 8.2, 2.3, -1.09, '+z', 0.25, 0.1, { bg: 0x1a3a4a, ink: 0xffffff, serif: false }); sign(ctx, ['WOMEN'], 12.6, 2.3, -1.09, '+z', 0.3, 0.1, { bg: 0x1a3a4a, ink: 0xffffff, serif: false });
  k.place('bin', 8.0, 0, -3.0, 0); k.place('trashcan', 12.0, 0, -3.0, 0);
}

// ================================================================== 20: the Presidential Suite
export function penthouse(ctx) {
  const { k, S, r } = ctx, D = k.det; ctx.ceil = 3.3; ctx.cw = 1.1; k.amb = [0x9a8470, 0.2];
  const T = { corrWall: 'h_marble', hallWall: 'h_marble', hallFloor: 'h_marbleDark', hallCeil: 'h_ceilWarm', roomWall: 'h_damaskGold', signBg: 0x14100c, signInk: 0xd8b860, liftFrame: 0xc8a050, liftDoor: 0xc8a050, iceWall: 'p_gold' };
  core(ctx, T, { dirs: false, ice: false });
  sign(ctx, ['THE PRESIDENTIAL SUITE'], 0, 2.7, -1.12, '+z', 1.5, 0.2, { pw: 512, ph: 72 });
  // the foyer, the living room (south middle), the terrace outside
  patch(ctx, -6.0, -1.1, 6.0, ZI, 'h_parquet', 'h_ceilWarm');
  D.box('fabric', 0x1a2440, 5.6, 0.01, 4.2, { x: 0, y: 0.005, z: 5.6 }); D.box('fabric', 0xc8a050, 5.4, 0.012, 4.0, { x: 0, y: 0.004, z: 5.6 }); D.box('fabric', 0x1a2440, 5.0, 0.014, 3.6, { x: 0, y: 0.005, z: 5.6 });
  into(k, 0, 0, 0.6, 0, b => { b.cyl('wood', 0x2a1a10, 0.7, 0.05, { y: 0.78, seg: 24 }); b.lathe('wood', 0x2a1a10, [[0, 0], [0.4, 0], [0.12, 0.2], [0.08, 0.78], [0, 0.78]], { seg: 14 }); b.lathe('glass', 0xc8d8d0, [[0, 0], [0.1, 0], [0.14, 0.3], [0.08, 0.5], [0, 0.5]], { y: 0.83, seg: 12 }); for (let i = 0; i < 14; i++) b.sphere('fabric', [0xf8f8f0, 0xe8c8d0, 0xd84860][i % 3], 0.07, { x: (r() - 0.5) * 0.4, y: 1.4 + r() * 0.3, z: (r() - 0.5) * 0.4 }); });
  solidAt(ctx, 0, 0.6, 0.7, 0.7, 0.8, false); chandelier(ctx, 0, 0.6, 1.2, 2.4);
  for (const [x, z, a] of [[0, 3.6, 0], [0, 7.6, PI]]) { into(k, x, 0, z, a, b => F.sofa(b, 2.6, { col: 0xe8e0d0, cushion: 0x1a2440 })); solidAt(ctx, x, z, 1.3, 0.42, 0.5); }
  for (const x of [-2.4, 2.4]) { into(k, x, 0, 5.6, x < 0 ? HP : -HP, b => F.armchair(b, { col: 0x1a2440, wing: true })); solidAt(ctx, x, 5.6, 0.4, 0.4, 0.5); }
  into(k, 0, 0, 5.6, 0, b => F.coffeeTable(b, 1.4, 0.8, { glass: true })); solidAt(ctx, 0, 5.6, 0.7, 0.4, 0.45, false);
  // the grand piano by the window
  into(k, -4.2, 0, 8.0, 0.5, b => { b.ext('enamel', 0x0a0a0a, [[-0.75, -0.8], [0.75, -0.8], [0.75, 0.2], [0.4, 0.9], [-0.2, 1.0], [-0.75, 0.5]], 0.32, { y: 0.68 }); for (const [x, z] of [[-0.6, -0.65], [0.6, -0.65], [0, 0.8]]) b.cyl('enamel', 0x0a0a0a, 0.05, 0.68, { x, z }); b.box('plain', 0xf8f8f0, 1.3, 0.03, 0.15, { y: 0.74, z: -0.88 }); for (let i = 0; i < 20; i++) b.box('plain', 0x0a0a0a, 0.02, 0.02, 0.09, { x: -0.6 + i * 0.065, y: 0.765, z: -0.9 }); b.box('enamel', 0x0a0a0a, 1.4, 0.03, 1.6, { y: 1.3, z: 0.1, rx: -0.6 }); });
  solidAt(ctx, -4.2, 8.0, 0.9, 0.9, 1.0);
  // the fireplace and the TV on the west wall of the living room
  k.wall(-6.0, -1.2, -6.0, ZI, ctx.ceil, 'h_walnut', { t: 0.25, matB: 'h_damaskGold', doors: [{ at: 3.0, w: 1.4, h: 2.4 }], base: 'AB' });
  into(k, -5.85, 0, 5.6, HP, b => { b.box('stone', 0xe8e0d0, 2.2, 1.3, 0.35, { y: 0.65 }); b.box('stone', 0x1a1410, 1.1, 0.75, 0.37, { y: 0.42 }); b.box('stone', 0xf0ece4, 2.4, 0.08, 0.45, { y: 1.34 }); b.sphere('plain', 0xff8020, 0.16, { y: 0.3, z: 0.06, sx: 2.2, sy: 0.6, glow: 3 }); F.tv(b, { y: 2.0, wall: true, size: 1.4, on: false }); });
  k.solid(-6.0, 0, 4.4, -5.6, 1.4, 6.8); k.lamp(-5.3, 0.5, 5.6, 0xff7a30, 1.2, 4);
  for (const [x, z] of [[-3, 3.0], [3, 3.0], [-3, 8.2], [3, 8.2]]) downlight(ctx, x, z, 0xffd8a8, 0.9, 4.5);
  // ---- the terrace: glass doors out, a hot tub, loungers, the rail and the drop
  extWall(ctx, 's', -6.0, -1.6, 'h_walnut', { wins: [-3.8], ww: 2.6, sill: 0.3, head: 2.9, facade: true });
  extWall(ctx, 's', 1.6, 6.0, 'h_walnut', { wins: [3.8], ww: 2.6, sill: 0.3, head: 2.9, facade: true });
  k.box(-1.6, 2.6, 9.85, 1.6, ctx.ceil, 10.15, 'h_walnut', { faces: 'zZy' }); for (const s of [-1, 1]) k.box(s * 1.6, 0, 9.85, s * 1.6 + s * 0.001, 2.6, 10.15, 'h_walnut', { faces: s > 0 ? 'x' : 'X' });
  k.door({ x: -1.55, z: 10.0, w: 1.5, h: 2.55, base: 0, style: 'glass', tint: 0xffffff, side: 1 }); k.door({ x: 1.55, z: 10.0, w: 1.5, h: 2.55, base: PI, style: 'glass', tint: 0xffffff, side: -1 });
  k.floor(-9, 10.15, 9, 14.4, 'h_deck'); for (const [x0, z0, x1, z1] of [[-9, 14.4, 9, 14.5], [-9.1, 10.15, -9, 14.5], [9, 10.15, 9.1, 14.5]]) { k.solid(x0, 0, z0, x1, 1.1, z1, { shadow: false }); D.box('glass', 0xb8d0d8, x1 - x0 + 0.01, 1.0, z1 - z0 + 0.01, { x: (x0 + x1) / 2, y: 0.55, z: (z0 + z1) / 2, glow: 0.25 }); D.box('chrome', 0xc8c8c8, x1 - x0 + 0.04, 0.05, z1 - z0 + 0.06, { x: (x0 + x1) / 2, y: 1.08, z: (z0 + z1) / 2 }); }
  k.box(-15, 0, 10.15, -9.1, 1.1, 14.5, 'h_facade'); k.box(9.1, 0, 10.15, 15, 1.1, 14.5, 'h_facade');
  into(k, 5.5, 0, 12.4, 0, b => { b.box('wood', 0x6a4a2a, 2.4, 0.8, 2.4, { y: 0.4 }); b.box('plastic', 0x2a8aa8, 2.1, 0.02, 2.1, { y: 0.78, glow: 0.9 }); }); solidAt(ctx, 5.5, 12.4, 1.2, 1.2, 0.8); k.lamp(5.5, 1.0, 12.4, 0x4ac8f0, 0.9, 3.5);
  for (const x of [-6.5, -4.6]) into(k, x, 0, 12.4, PI, b => { b.box('wood', 0x8a6a4a, 0.7, 0.3, 1.9, { y: 0.2 }); b.box('fabric', 0xf4f0e4, 0.66, 0.08, 1.2, { y: 0.4, z: 0.3 }); b.box('fabric', 0xf4f0e4, 0.66, 0.08, 0.7, { y: 0.6, z: -0.6, rx: -0.9 }); });
  for (const x of [-8.5, 8.5]) into(k, x, 0, 10.8, 0, b => F.plant(b, { h: 1.6, r })); for (const x of [-7, 0, 7]) k.lamp(x, 2.0, 13.8, 0xffc890, 0.7, 4);
  // ---- the dining room and bar (east)
  patch(ctx, 6.1, -1.1, XI, ZI, 'h_parquet', 'h_ceilWarm');
  k.wall(6.0, -1.2, 6.0, ZI, ctx.ceil, 'h_damaskGold', { t: 0.25, matB: 'h_walnut', doors: [{ at: 5.6, w: 2.4, h: 2.6, trim: false }], base: 'AB' });
  extWall(ctx, 's', 6.0, XI, 'h_damaskGold', { wins: [8.6, 12.2], ww: 2.2, facade: true }); extWall(ctx, 'e', -1.1, ZI, 'h_damaskGold', { wins: [4.4], ww: 2.2 });
  into(k, 10.4, 0, 4.4, HP, b => { b.box('wood', 0x2a1408, 4.2, 0.06, 1.2, { y: 0.76 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.lathe('wood', 0x2a1408, [[0, 0], [0.05, 0], [0.03, 0.3], [0.05, 0.5], [0.03, 0.73], [0, 0.73]], { x: sx * 1.9, z: sz * 0.5, seg: 8 }); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { b.cyl('enamel', 0xf8f8f4, 0.14, 0.01, { x: -1.5 + i * 1.0, y: 0.795, z: s * 0.35 }); b.lathe('glass', 0xe0e8f0, [[0, 0], [0.03, 0], [0.004, 0.01], [0.004, 0.1], [0.04, 0.15], [0.04, 0.2], [0, 0.2]], { x: -1.3 + i * 1.0, y: 0.79, z: s * 0.28, seg: 8 }); } F.candles(b, 5, r); });
  solidAt(ctx, 10.4, 4.4, 0.6, 2.1, 0.8, false); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) into(k, 10.4 + s * 0.85, 0, 2.9 + i * 1.0, -s * HP, b => F.chair(b, { col: 0x1a2440, back: 'plush', wood: 0x2a1408 })); chandelier(ctx, 10.4, 4.4, 1.4, 2.6);
  into(k, 14.6, 0, 8.8, -HP, b => { b.box('wood', 0x2a1608, 2.4, 1.0, 0.5, { y: 0.5 }); b.box('stone', 0xeae6de, 2.5, 0.04, 0.55, { y: 1.02 }); for (let i = 0; i < 12; i++) b.lathe('glass', [0x6a3a1a, 0x2a5a2a, 0xc8a050, 0xe8e0d0][i % 4], [[0, 0], [0.035, 0], [0.036, 0.18], [0.012, 0.24], [0.012, 0.3], [0, 0.3]], { x: -1.1 + i * 0.2, y: 1.04, z: -0.1, seg: 8, glow: 0.4 }); });
  k.solid(14.3, 0, 7.6, 14.85, 1.05, 9.85);
  folk(ctx, 'staffer', 13.6, 8.8, -HP, { opts: who(r, { female: false, shirt: 0x1a1a1a, pants: 0x1a1a1a }) });
  // ---- the master bedroom (south-west), its bath (north-west), the study (north, by the lifts)
  patch(ctx, -XI, -1.1, -6.1, ZI, 'c_cream', 'h_ceilWarm');
  extWall(ctx, 's', -XI, -6.0, 'h_damaskGold', { wins: [-12.2, -8.6], ww: 2.2, facade: true }); extWall(ctx, 'w', -1.1, ZI, 'h_damaskGold', { wins: [4.4], ww: 2.0 });
  into(k, -XI + 0.06, 0, 4.4, HP, b => F.bed(b, 2.1, 2.2, { quilt: 0xf4f0e4, runner: 0x1a2440, style: 'wing', head: 0x1a2440, frame: 0x2a1408, cushion: 0xc8a050 })); k.solid(-XI, 0, 3.3, -XI + 2.3, 0.62, 5.5);
  for (const z of [2.9, 5.9]) { into(k, -XI + 0.3, 0, z, HP, b => F.nightstand(b, { wood: 0x2a1408, on: true })); k.lamp(-XI + 0.35, 1.0, z, 0xffd8a0, 0.6, 3.2); }
  into(k, -6.5, 0, 4.4, -HP, b => F.dresser(b, 2.0, { wood: 0x2a1408, size: 1.3 })); k.solid(-6.75, 0, 3.4, -6.25, 0.78, 5.4);
  into(k, -9.0, 0, 8.6, PI, b => F.coffeeTable(b, 0.7, 0.7)); for (const x of [-10.0, -8.0]) into(k, x, 0, 8.6, x < -9 ? HP * 0.6 : -HP * 0.6, b => F.armchair(b, { col: 0xc8a050 }));
  into(k, -XI + 0.6, 0, 0.2, HP, b => F.wardrobe(b, 2.0, { wood: 0x2a1408, doors: true }));
  for (const [x, z] of [[-11, 2.0], [-11, 7.0], [-8, 4.4]]) downlight(ctx, x, z, 0xffd8a8, 0.8, 4.2);
  folk(ctx, 'sitter', -10.0, 8.6, HP * 0.6, { extra: { sit: 'sitdrink' } });
  // the master bath
  patch(ctx, -XI, -ZI, -6.95, -1.3, 'h_marble', 'h_ceil', 3.0);
  extWall(ctx, 'n', -XI, -6.85, 'h_marble', { wins: [-11], ww: 2.0, sill: 1.1 }); extWall(ctx, 'w', -ZI, -1.1, 'h_marble', { wins: [] });
  wall(ctx, -XI, -1.2, -6.0, -1.2, 'h_damaskGold', 'h_marble', [{ at: 6.0, w: 0.95, h: 2.15 }]); wall(ctx, -6.85, -ZI, -6.85, -1.3, 'h_walnut', 'h_marble', [{ at: 2.0, w: 0.95, h: 2.1 }]);
  into(k, -11, 0, -8.4, 0, b => { b.lathe('enamel', 0xf8f8f4, [[0, 0], [0.5, 0], [0.62, 0.55], [0.6, 0.6], [0.55, 0.6], [0.45, 0.15], [0, 0.15]], { seg: 24, sx: 1.6 }); for (let i = 0; i < 8; i++) b.box('fabric', 0xb01020, 0.03, 0.003, 0.02, { x: (r() - 0.5) * 1.2, y: 0.52, z: (r() - 0.5) * 0.6 }); }); solidAt(ctx, -11, -8.4, 0.95, 0.6, 0.6, false);
  into(k, -9.0, 0, -1.6, PI, b => F.vanity(b, 1.8, { stone: 'stone', top: 0xeae6de, wood: 0x2a1408 })); k.solid(-9.9, 0, -1.9, -8.1, 0.86, -1.3);
  into(k, -14.0, 0, -4.5, HP, b => F.walkInShower(b, 1.6, 1.1)); into(k, -7.5, 0, -8.5, -HP, b => F.toilet(b));
  downlight(ctx, -11, -6.0, 0xfff4e8, 1.2, 4.5); downlight(ctx, -9, -3.0, 0xfff4e8, 1.0, 4);
  // the study: books, a desk, a globe
  patch(ctx, -6.75, -ZI, -2.9, -1.3, 'h_parquet', 'h_ceilWarm', 3.0);
  extWall(ctx, 'n', -6.85, -2.8, 'h_walnut', { wins: [-4.8], ww: 1.6 }); wall(ctx, -6.0, -1.2, -2.8, -1.2, 'h_marble', 'h_walnut', [{ at: 1.6, w: 0.95, h: 2.1 }]);
  for (let i = 0; i < 3; i++) { const sh = k.place('woodshelf', -6.6, 0, -8.6 + i * 1.0, HP, { back: true }); if (sh.levels) k.fillShelf(sh, ['book', 'book2', 'bible', 'book', 'clock', 'frame'], 0.9); }
  into(k, -4.4, 0, -6.4, PI, b => F.desk(b, 1.6, { wood: 0x2a1408, laptop: true, on: true })); k.place('chair', -4.4, 0, -5.6, PI);
  into(k, -3.4, 0, -3.0, 0, b => { b.lathe('wood', 0x3a2414, [[0, 0], [0.2, 0], [0.05, 0.1], [0.04, 0.7], [0, 0.7]], { seg: 10 }); b.sphere('paper', 0xc8b888, 0.25, { y: 0.95 }); b.torus('chrome', 0xc8a050, 0.28, 0.01, { y: 0.95, rx: 0.4 }); });
  downlight(ctx, -4.8, -6.0, 0xffd8a0, 0.8, 4);
  // the second bedroom (north-east)
  patch(ctx, 6.1, -ZI, XI, -1.3, 'c_cream', 'h_ceilWarm');
  extWall(ctx, 'n', 6.0, XI, 'p_gold', { wins: [10.4], ww: 2.4 }); extWall(ctx, 'e', -ZI, -1.1, 'p_gold', { wins: [] });
  wall(ctx, 6.0, -1.2, XI, -1.2, 'h_damaskGold', 'p_gold', [{ at: 1.5, w: 0.95, h: 2.1 }]);
  guestRoom(ctx, new Fr(10.4, -1.3, PI), 8.6, 8.5, { num: 2002, seed: 2002, kind: 'king', bath: -1, T: { ceil: ctx.ceil, roomWall: 'p_gold', roomCarpet: 'c_cream', wood: 0x2a1408, accent: 0x1a2440, chair: 0xc8a050, curtain: 0x1a2440, head: 0xc8a050, art: 'land', bedStyle: 'wing', gilt: true }, state: 'made' });
  // a butler on his rounds, a guest in the living room
  folk(ctx, 'walker', 0, 0, 0, { opts: who(r, { female: false, shirt: 0x1a1a1a, pants: 0x1a1a1a }), extra: { route: [[0, -0.6], [0, 3.0], [8.8, 1.4], [8.8, 7.6]] } });
  folk(ctx, 'sitter', 0.6, 3.7, 0, { extra: { sit: 'sitchat' } }); folk(ctx, 'phoner', 3.4, 9.0, PI, {});
  ctx.facade = true;
}

// ================================================================== R: the roof
export function roof(ctx) {
  const { k, S, r } = ctx, D = k.det; ctx.ceil = 2.9; ctx.cw = 1.1; k.amb = [0x6a7898, 0.24]; ctx.roof = true;
  const T = { corrWall: 'paintedBlock', hallWall: 'paintedBlock', hallFloor: 'concrete', hallCeil: 'concrete', roomWall: 'paintedBlock', signBg: 0x2a2a2a, signInk: 0xf0d020, plateSans: true, liftFrame: 0x6a6e72, iceWall: 'paintedBlock' };
  core(ctx, T, { dirs: false, ice: false, west: true });
  ctx.stairDone = true;
  // the lift's machine-room box: walls round the hall and the stairs, a roof on it, a door out
  k.wall(-2.8, -1.2, 6.0, -1.2, ctx.ceil, 'brick', { t: 0.25, matB: 'paintedBlock', doors: [{ at: 1.8, w: 0.95, h: 2.1, leaf: false }, { at: 7.2, w: 1.2, h: 2.2, trim: false }], ends: true });
  k.door({ x: -1.0 - 0.47, z: -1.2, w: 0.93, h: 2.1, base: 0, style: 'steel', tint: 0x8a8e92 });
  k.box(-3.0, ctx.ceil, -10.2, 6.2, ctx.ceil + 0.25, -1.0, 'concrete'); k.box(-2.95, 0, -10.2, -2.65, ctx.ceil, -1.2, 'brick', { faces: 'x' }); k.box(5.85, 0, -10.2, 6.15, ctx.ceil, -1.2, 'brick', { faces: 'X' });
  // the roof deck: gravel, a parapet all round, the drop beyond
  k.floor(-XI, -ZI, XI, ZI, 'gravel', { skip: [[-2.8, -ZI, 6.0, -1.2]] });
  for (const [x0, z0, x1, z1] of [[-15.15, -10.15, 15.15, -9.85], [-15.15, 9.85, 15.15, 10.15], [-15.15, -10.15, -14.85, 10.15], [14.85, -10.15, 15.15, 10.15]]) { if (x0 > -3 && x1 < 6.2) continue; k.box(x0, 0, z0, x1, 1.05, z1, 'h_facade'); D.box('stone', 0xb8b4a8, x1 - x0 + 0.1, 0.06, z1 - z0 + 0.1, { x: (x0 + x1) / 2, y: 1.08, z: (z0 + z1) / 2 }); }
  // the helipad: a big painted H in a circle
  D.cyl('paint', 0x3a3e44, 4.0, 0.02, { x: -8.5, y: 0, z: 4.5, seg: 40 }); D.torus('paint', 0xf0d020, 3.6, 0.12, { x: -8.5, y: 0.025, z: 4.5, rx: HP, ts: 48 });
  for (const [w, h, x, z] of [[0.5, 3.0, -9.5, 4.5], [0.5, 3.0, -7.5, 4.5], [1.5, 0.5, -8.5, 4.5]]) D.box('paint', 0xf4f4f0, w, 0.006, h, { x, y: 0.024, z });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = -8.5 + Math.cos(a) * 4.2, z = 4.5 + Math.sin(a) * 4.2; D.cyl('plastic', 0x1a1a1a, 0.06, 0.08, { x, z }); D.sphere('plain', i % 2 ? 0x30ff60 : 0xf0f0f0, 0.04, { x, y: 0.1, z, glow: 3 }); }
  // air handlers, the water tank, the mast
  for (const [x, z] of [[9.0, -6.0], [12.5, -6.0], [9.0, -2.8]]) { k.box(x - 1.2, 0, z - 1.0, x + 1.2, 1.6, z + 1.0, 'galv'); D.cyl('steel', 0x2a2a2a, 0.5, 0.05, { x, y: 1.6, z: z }); for (let i = 0; i < 4; i++) D.box('steel', 0x4a4a4a, 0.9, 0.02, 0.08, { x, y: 1.66, z, ry: i * PI / 4 }); k.pipe([[x - 1.2, 1.2, z], [x - 2.0, 1.2, z], [x - 2.0, 0.2, z]], 0.12, 'galv'); }
  into(k, 10.5, 0, 5.5, 0, b => { for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box('iron', 0x3a3430, 0.1, 2.6, 0.1, { x: sx * 1.0, y: 1.3, z: sz * 1.0 }); b.cyl('oldwood', 0x7a5a3a, 1.5, 2.6, { y: 2.6, seg: 24 }); b.lathe('oldwood', 0x5a4a3a, [[1.55, 0], [0, 0.8]], { y: 5.2, seg: 24 }); for (let i = 0; i < 4; i++) b.torus('iron', 0x2a2a2a, 1.52, 0.025, { y: 2.9 + i * 0.6, rx: HP, ts: 32 }); });
  k.solid(9.0, 0, 4.0, 12.0, 5.2, 7.0);
  into(k, 13.5, 0, 8.5, 0, b => { for (let i = 0; i < 4; i++) b.box('iron', 0xc8c8c8, 0.04, 9.0, 0.04, { x: (i % 2 - 0.5) * 0.4, y: 4.5, z: (i >> 1) - 0.5 * 0.4 }); for (let y = 0.5; y < 9; y += 0.7) b.box('iron', 0xc8c8c8, 0.45, 0.02, 0.02, { y }); b.sphere('plain', 0xff2010, 0.09, { y: 9.1, glow: 4 }); });
  k.lamp(13.5, 9.0, 8.5, 0xff2010, 0.8, 4);
  for (const [x, z] of [[-13.5, -8.5], [-13.5, 8.5], [13.5, -8.5], [-4, 8.5]]) { D.box('iron', 0x2a2a2a, 0.3, 0.2, 0.2, { x, y: 1.2, z }); k.lamp(x * 0.92, 1.4, z * 0.92, 0xffd8a8, 1.6, 9); }
  for (let i = 0; i < 6; i++) k.decal(['water', 'grime', 'oil'][i % 3], -12 + r() * 24, 0.01, -8 + r() * 16, 'floor', 1.5 + r(), 1.5 + r(), r() * 3, 0.5);
  k.lamp(0.0, 2.4, -0.4, 0xfff0d0, 1.0, 5); D.box('plastic', 0x1a1a1a, 0.3, 0.2, 0.15, { x: 0, y: 2.55, z: -1.0 }); D.box('plain', 0xfff4d8, 0.24, 0.1, 0.02, { x: 0, y: 2.52, z: -0.92, glow: 2.6 });
  folk(ctx, 'walker', 0, 0, 0, { opts: who(r, { female: false, shirt: 0x4a5a6a, pants: 0x2a3040 }), extra: { route: [[-4, 1.0], [-12, -6], [7, -8.6], [12, 2]] } });
}

// ================================================================== special rooms on the guest floors
// FLOOR 14: the honeymoon suite (a king turned down with petals, champagne, candles everywhere)
export function honeymoon(ctx, fr, W, D, q) {
  const { k } = ctx, r = rnd2(q.num);
  const sp = guestRoom(ctx, fr, W, D, { num: q.num, seed: q.seed, kind: 'honey', bath: q.bath, T: { ...ctx.T, bedStyle: 'wing', head: 0xd8a8b0, accent: 0xb01020 }, wall: q.wall, state: 'made', quilt: 0xf8f4f0 });
  const m = q.bath;
  fr.det(k, m * (-W / 2 + 1.0), 0.62, 4.95, 0, b => F.petals(b, 1.2, 1.6, 40, r));
  fr.det(k, 0, 0.002, 3.2, 0, b => F.petals(b, 1.6, 3.0, 40, r));
  fr.det(k, m * 0.6, 0, 7.2, 0, b => F.champagne(b));
  for (const [x, z] of [[-W / 2 + 0.3, 3.6], [-W / 2 + 0.3, 6.3], [W / 2 - 0.3, 4.4], [W / 2 - 0.3, 5.6], [0, D - 0.35]]) { fr.det(k, m * x, x === 0 ? 0.62 : 0.78, z, 0, b => F.candles(b, 3, r)); fr.lamp(k, m * x, 0.95, z, 0xffa850, 0.35, 2.2); }
  fr.det(k, m * (W / 2 - 0.9), 0.56, 0.45, 0, b => F.petals(b, 1.0, 0.4, 25, r));
  return sp;
}
const rnd2 = s => { let x = s * 9301 + 49297; return () => (x = (x * 9301 + 49297) % 233280) / 233280; };
// FLOOR 11: a guest room let as an office (two desks with screens, files, a whiteboard)
export function office(ctx, fr, W, D, q) {
  const { k, S } = ctx, r = rnd2(q.num);
  fr.floor(k, -W / 2, 0, W / 2, D, 'c_grey'); fr.ceiling(k, -W / 2, 0, W / 2, D, 'h_acoustic', { y: ctx.ceil });
  for (const z of [3.0, 5.8]) { fr.det(k, 0, 0, z, 0, b => { F.desk(b, 1.6, { lamp: false }); b.box('plastic', 0x1a1a1a, 0.55, 0.36, 0.04, { y: 1.0, z: -0.12 }); b.box('glass', 0x2a5a9a, 0.5, 0.32, 0.005, { y: 1.0, z: -0.098, glow: 1.2 }); }); fr.solid(k, -0.8, 0, z - 0.3, 0.8, 0.77, z + 0.3); fr.place(k, 'chair', 0, 0, z + 0.65, PI); fr.lamp(k, 0, 2.5, z, 0xf0f4ff, 1.0, 4); }
  for (let i = 0; i < 3; i++) fr.place(k, 'filecab', W / 2 - 0.3, 0, 1.5 + i * 0.6, -HP, { back: true });
  fr.det(k, -W / 2 + 0.02, 1.5, 4.4, HP, b => { b.box('plastic', 0xf4f4f0, 1.8, 1.1, 0.02); for (let i = 0; i < 6; i++) b.box('plastic', [0x1a3a8a, 0xb01a10, 0x1a1a1a][i % 3], 0.3 + r() * 0.5, 0.012, 0.004, { x: -0.6 + r() * 0.8, y: 0.3 - i * 0.1, z: 0.012 }); });
  for (let i = 0; i < 4; i++) fr.place(k, ['filebox', 'mug', 'book', 'boxS'][i], (r() - 0.5) * 1.0, 0.78, 3.0 + (i % 2) * 2.8, r() * 3);
  fr.lamp(k, 0, 1.6, D - 0.5, 0x7088c0, 0.45, 4.2);
  ctx.folk.push({ role: 'phoner', at: [...fr.p(0.9, 4.4), fr.rot] });
}
