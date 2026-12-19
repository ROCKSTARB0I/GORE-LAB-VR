// The Aldermere's floors: the shell every floor shares (the outside walls and their windows, the lift hall,
// the ice machines, the stairs) and the guest floors, 5 to 19, each its own: its carpet and its wallpaper, its
// lights and their colour, its doors, how wide the corridor is and where it ends, its rooms, and what's
// happened to it (a floor being redone, one with a burst pipe, the morning after a party, one tented for bugs).
// The public floors (the basement, the lobby, the restaurant, the ballroom, the pool, the penthouse and the
// roof) are in hotel_public.js; the room with the two men in it is in hotel_crime.js.
import * as F from './hotel_furn.js?v=66';
import * as TX from './hotel_tex.js?v=66';
import { Fr, guestRoom, roomDoor, rnd } from './hotel_rooms.js?v=66';
import { CX, DW, LEVELS } from './hotel_lift.js?v=66';
const PI = Math.PI, HP = PI / 2, TAU = PI * 2;
export const XI = 14.85, ZI = 9.85;

// ------------------------------------------------------------------ the pictures (drawn the first time they're used)
TX.tiles('h_bathtile', 0xf2f0ea, 0xc8c4ba, 8, 0.6); TX.tiles('h_bathtile2', 0x2a3a40, 0x8a9090, 6, 0.6); TX.tiles('h_bathtile3', 0xe8dcc8, 0xb0a490, 4, 0.6);
TX.marble('h_marble', 0xeae6de, 0x7a746c, 1.6); TX.marble('h_marbleDark', 0x2a2826, 0xc8b890, 1.6); TX.marble('h_marbleGreen', 0x3a5a4a, 0xd8e0d0, 1.4);
TX.terrazzo('h_terrazzo'); TX.acoustic('h_acoustic'); TX.plaster('h_ceil'); TX.plaster('h_ceilWarm', 0xe8dcc4); TX.plaster('h_ceilDark', 0x3a3430);
TX.parquet('h_parquet'); TX.parquet('h_parquetLight', 0xc89a62); TX.rubber('h_rubber'); TX.epoxy('h_epoxy');
TX.walnut('h_walnut'); TX.walnut('h_oak', 0xa07a4a);
TX.damask('h_damaskGold', 0xd8c8a0, 0xa88848); TX.damask('h_damaskRed', 0x6a1a1e, 0x3a0a0e); TX.damask('h_damaskFaded', 0xb8ac90, 0x8a7a5a);
TX.stripes('h_stripeRose', 0xe8c8c4, 0xf0dcd8, 0xc8a8a0); TX.stripes('h_stripeNavy', 0x2a3048, 0x343a58, 0xb8a070, 6); TX.stripes('h_stripeCream', 0xe8e0c8, 0xf0ead8, null, 8);
TX.botanic('h_botanic'); TX.deco('h_deco'); TX.geo('h_geo'); TX.seventies('h_70s'); TX.grasscloth('h_grass', 0xc8b890); TX.grasscloth('h_grassGrey', 0xa8a8a0);
for (const [n, c] of [['p_cream', 0xe8e2d2], ['p_sage', 0xb8c4a8], ['p_blush', 0xe8cfc8], ['p_white', 0xf0f0ec], ['p_grey', 0xb8bcbc], ['p_lodge', 0x3a4a34], ['p_teal', 0x3a5a5c], ['p_beige', 0xd8c8a8], ['p_mint', 0xc8dcd0], ['p_tan', 0xc8a878], ['p_navy', 0x2a3448], ['p_dim', 0x9a9080], ['p_orange', 0xd89a58], ['p_gold', 0xd8c088], ['p_stain', 0xb8b098], ['p_block', 0xd8d4c8]]) TX.paint(n, c);
TX.carpet('c_burgundy', 'diamond', 0x5a1a20, 0xc8a050, 0x8a2a30); TX.carpet('c_swirl', 'swirl', 0x2a1a30, 0xc8902a, 0x6a2a5a); TX.carpet('c_runner', 'border', 0x6a1a1a, 0xd8b060, 0x2a1010);
TX.carpet('c_grey', 'loop', 0x6a6c6e, 0x6a6c6e); TX.carpet('c_shag', 'shag', 0xb8641e, 0xe09030, 0x7a3a10, 0.8); TX.carpet('c_plaid', 'plaid', 0x2a3a2a, 0x8a1a1a, 0xd8c070);
TX.carpet('c_floral', 'floral', 0x2a3a2a, 0xc8a8a0, 0xd8c890); TX.carpet('c_deco', 'deco', 0x1a2a2c, 0xc8a050, 0xe8d8a0); TX.carpet('c_blue', 'dots', 0x1a2440, 0x3a4a7a, 0xc8a050);
TX.carpet('c_rose', 'floral', 0x8a5058, 0xe8c0b8, 0xf0dcc8); TX.carpet('c_sand', 'loop', 0xb8a888, 0xb8a888); TX.carpet('c_brown', 'diamond', 0x4a3424, 0x6a4a30, 0x8a6a48); TX.carpet('c_green', 'border', 0x1e3a2a, 0xc8a050, 0x0a1a10);
TX.carpet('c_cream', 'loop', 0xd8ccb0, 0xd8ccb0); TX.carpet('c_red', 'loop', 0x7a1a1e, 0x7a1a1e); TX.carpet('c_navy', 'diamond', 0x1a2034, 0x3a4060, 0xa89060); TX.carpet('c_stained', 'diamond', 0x5a4a40, 0x7a6a50, 0x4a3a30);

// ------------------------------------------------------------------ people (adults: staff and guests)
const SKIN = [0xf2cfb0, 0xe8b894, 0xd6a07a, 0xb27a52, 0x8a5a3a, 0x5e3e2a, 0x40281a], HAIR = [0x141210, 0x2a1c12, 0x4a3020, 0x7a5a30, 0xa8884e, 0x8a8a8a, 0x3a1810];
export function who(r, o = {}) {
  const female = o.female ?? r() < 0.48, p = a => a[Math.floor(r() * a.length)];
  return { skin: p(SKIN), hair: o.hair !== undefined ? o.hair : r() < 0.08 && !female ? null : p(HAIR), shirt: o.shirt ?? p([0x2a3a5a, 0x8a2a2a, 0xe8e4dc, 0x3a3a3a, 0x5a6a4a, 0xc89a5a, 0x6a4a7a, 0x1a1a1a, 0x4a7aa0]), pants: o.pants, female, scale: female ? 0.93 + r() * 0.04 : 0.98 + r() * 0.06, speed: 0.85 + r() * 0.2 };
}
// a person for spawnFolk: role, where, their look
export function folk(ctx, role, x, z, yaw, o = {}) { const r = ctx.r; ctx.folk.push({ role, at: [x, z, yaw], opts: o.opts ?? who(r, o), ...o.extra }); }

// ------------------------------------------------------------------ the shell
// an outside wall from a to b on side n/s/e/w; wins: window centres along it; mat: the inside face
export function extWall(ctx, side, a, b, mat, o = {}) {
  const { k } = ctx, ceil = ctx.ceil, alongX = side === 'n' || side === 's', sg = side === 'n' || side === 'w' ? -1 : 1, c = alongX ? 10 * sg : 15 * sg, t0 = c - 0.15, t1 = c + 0.15;
  const inner = { n: 'Z', s: 'z', w: 'X', e: 'x' }[side], ends = alongX ? 'xX' : 'zZ', outer = { n: 'z', s: 'Z', w: 'x', e: 'X' }[side];
  const ww = o.ww ?? 1.6, sill = o.sill ?? 0.62, head = o.head ?? Math.min(ceil - 0.28, 2.55), fr = o.frame ?? 0x3a3430;
  const B = (s0, y0, s1, y1, f) => { if (s1 - s0 < 0.01 || y1 - y0 < 0.01) return; if (alongX) k.box(s0, y0, t0, s1, y1, t1, mat, { faces: f + (o.facade ? outer : ''), step: 0.5 }); else k.box(t0, y0, s0, t1, y1, s1, mat, { faces: f + (o.facade ? outer : ''), step: 0.5 }); };
  let s = a; const wins = [...(o.wins ?? [])].sort((p, q) => p - q);
  for (const m of wins) {
    const w0 = m - ww / 2, w1 = m + ww / 2;
    B(s, 0, w0, ceil, inner + ends); B(w0, 0, w1, sill, inner + 'Y'); B(w0, head, w1, ceil, inner + 'y');
    // glass (and something to stop you walking out of it), the frame, the sill board
    const P = (u, y, t) => alongX ? [u, y, t] : [t, y, u];
    ctx.glass.push({ alongX, c, a: w0, b: w1, y0: sill, y1: head });
    const g0 = P(w0, sill, c - 0.02), g1 = P(w1, head, c + 0.02); k.solid(Math.min(g0[0], g1[0]), sill, Math.min(g0[2], g1[2]), Math.max(g0[0], g1[0]), head, Math.max(g0[2], g1[2]), { shadow: false });
    const D = k.det, bx = (u, y, wu, h, d = 0.08) => { const p = P(u, y, c - sg * 0.02); D.box('steel', fr, alongX ? wu : d, h, alongX ? d : wu, { x: p[0], y, z: p[2] }); };
    bx(m, sill + 0.025, ww, 0.05); bx(m, head - 0.025, ww, 0.05); bx(w0 + 0.025, (sill + head) / 2, 0.05, head - sill); bx(w1 - 0.025, (sill + head) / 2, 0.05, head - sill); if (ww > 1.3) bx(m, (sill + head) / 2, 0.04, head - sill);
    const sp = P(m, sill + 0.02, c - sg * 0.2); D.box(o.sillSkin ?? 'stone', o.sillCol ?? 0xe8e2d6, alongX ? ww + 0.1 : 0.14, 0.04, alongX ? 0.14 : ww + 0.1, { x: sp[0], y: sill + 0.02, z: sp[2] });
    if (o.light !== false) { const lp = P(m, (sill + head) / 2, c - sg * 0.5); k.lamp(lp[0], lp[1], lp[2], 0x6c84b8, o.cityLight ?? 0.32, 3.8); }
    s = w1;
  }
  B(s, 0, b, ceil, inner + ends);
}
// windows evenly along a span (n of them, or one per pitch metres)
export const winsAlong = (a, b, pitch = 4.2, n = null) => { const N = n ?? Math.max(1, Math.round((b - a) / pitch)); return Array.from({ length: N }, (_, i) => a + (b - a) * (i + 0.5) / N); };

// ------------------------------------------------------------------ the core: lift hall, ice and vending, the stairs
// T: the floor's theme. The hall is x -2.8..2.8 from the north wall to the corridor; the stairs and the ice
// machines east of it (2.8..6.0); the lifts in the north wall (the working one at CX, its dead twin at -CX).
export function core(ctx, T, o = {}) {
  const { k, S } = ctx, ceil = ctx.ceil, D = k.det, zc = o.zc ?? -(ctx.cw ?? 1.1), label = LEVELS[ctx.lv];
  const hallW = T.hallWall ?? T.corrWall, hallF = T.hallFloor ?? T.corrCarpet;
  if (o.hallFloor !== false) k.floor(-2.8, -9.85, 2.8, zc, hallF);
  if (o.hallCeil !== false) k.ceiling(-2.8, -9.85, 2.8, zc, T.hallCeil ?? T.corrCeil ?? 'h_ceil', { y: ceil });
  // the north wall: the two landing doors, their steel frames
  const B = (x0, x1, y0, y1, f) => k.box(x0, y0, -10.15, x1, y1, -9.85, hallW, { faces: f, step: 0.5 });
  B(-2.8, -CX - DW, 0, ceil, 'Z'); B(-CX - DW, -CX + DW, 0, ceil, 'Z'); B(-CX + DW, CX - DW, 0, ceil, 'Z'); B(CX - DW, CX + DW, 2.1, ceil, 'Zy'); B(CX + DW, 2.8, 0, ceil, 'Z');
  k.box(CX - DW - 0.001, 0, -10.15, CX - DW, 2.1, -9.85, 'h_brushed', { faces: 'X', collide: false }); k.box(CX + DW, 0, -10.15, CX + DW + 0.001, 2.1, -9.85, 'h_brushed', { faces: 'x', collide: false });
  for (const x of [CX, -CX]) {
    const fc = T.liftFrame ?? 0xa8acb0;
    for (const s of [-1, 1]) D.box('steel', fc, 0.1, 2.2, 0.05, { x: x + s * (DW + 0.05), y: 1.1, z: -9.82 }); D.box('steel', fc, 2 * DW + 0.2, 0.12, 0.05, { x, y: 2.16, z: -9.82 });
    D.box('steel', 0x8a8e92, 2 * DW, 0.01, 0.1, { x, y: 0.005, z: -9.8 });
  }
  // the hall's own lights (in the floor's style) and a glow from the brass over each lift
  if (o.hallLights !== false) for (const z of [-7.9, -4.3]) { D.cyl('chrome', T.metal ?? 0xc8b080, 0.18, 0.03, { x: 0, y: ceil - 0.03, z }); D.lathe('glass', 0xfff4e0, [[0.16, 0], [0.1, -0.07], [0, -0.09]], { x: 0, y: ceil - 0.03, z, seg: 16, glow: 2.2 }); k.lamp(0, ceil - 0.3, z, T.lightCol ?? 0xffe0b8, (T.lightPow || 1.0) * 1.3, 5.5); }
  for (const x of [CX, -CX]) k.lamp(x, 2.5, -9.4, 0xffd8a8, 0.35, 2.4);
  // the dead one: shut doors, a sign taped across
  D.box('steel', T.liftDoor ?? 0x9a9ea4, 2 * DW, 2.1, 0.02, { x: -CX, y: 1.05, z: -9.84 }); D.box('steel', 0x2a2a2a, 0.006, 2.1, 0.022, { x: -CX, y: 1.05, z: -9.84 });
  S.quad(TX.textSign(S, ['OUT OF SERVICE', 'SORRY FOR ANY INCONVENIENCE'], { w: 256, h: 96, bg: 0xf2f0e8, ink: 0x1a1a1a, key: 'oos', px: 30 }), -CX, 1.45, -9.825, '+z', 0.5, 0.19);
  for (const s of [-1, 1]) D.box('plastic', 0xe8e0c0, 0.08, 0.04, 0.004, { x: -CX + s * 0.24, y: 1.56, z: -9.826, rz: s * 0.5 });
  // the floor's number, big, beside the lifts; which way the rooms are
  const big = S.cell(160, 160, (g, w, h) => { g.fillStyle = TX.css(T.signBg ?? 0x1a1612); g.fillRect(0, 0, w, h); g.fillStyle = TX.css(T.signInk ?? 0xd8c088); g.font = (T.plateSans ? TX.SANS : TX.FONT)(label.length > 1 ? 96 : 120); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, w / 2, h / 2 + 6); g.strokeStyle = TX.css(T.signInk ?? 0xd8c088, 0.6); g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12); }, 'big' + label);
  S.quad(big, -2.69, 1.65, -8.2, '+x', 0.5, 0.5);
  if (o.dirs !== false) {
    const lo = ctx.lv * 100 + 1, hi = ctx.lv * 100 + (o.rooms ?? 12), dirs = TX.textSign(S, [`${lo} – ${lo + 6}`], { w: 256, h: 56, bg: T.signBg ?? 0x1a1612, ink: T.signInk ?? 0xd8c088, arrow: '<', key: 'dirL' + lo, serif: !T.plateSans }), dirs2 = TX.textSign(S, [`${lo + 7} – ${hi}`], { w: 256, h: 56, bg: T.signBg ?? 0x1a1612, ink: T.signInk ?? 0xd8c088, arrow: '>', key: 'dirR' + lo, serif: !T.plateSans });
    S.quad(dirs, -2.69, 1.55, -5.0, '+x', 0.56, 0.12); S.quad(dirs2, -2.69, 1.4, -5.0, '+x', 0.56, 0.12);
  }
  // the hall's east wall (to the stairs and the ice machines) and its west wall (to the room next door)
  const iceM = T.iceWall ?? 'p_block';
  k.wall(2.8, -9.85, 2.8, -5.4, ceil, 'paintedBlock', { t: 0.2, matB: hallW, base: 'B' });
  k.wall(2.8, -5.4, 2.8, zc - 0.1, ceil, iceM, { t: 0.2, matB: hallW, base: 'B' });
  if (o.west !== false) k.wall(-2.8, -9.85, -2.8, zc - 0.1, ceil, hallW, { t: 0.2, matB: o.westRoom ?? T.roomWall, base: 'A' });
  k.wall(6.0, -9.85, 6.0, zc - 0.1, ceil, o.eastRoom ?? T.roomWall, { t: 0.2, matB: 'paintedBlock', base: 'A' });
  // ---- the ice machine, the vending machine, the stair door (and EXIT over it)
  k.floor(2.9, -5.3, 5.9, zc, 'h_bathtile3'); k.ceiling(2.9, -5.3, 5.9, zc, 'h_acoustic', { y: Math.min(ceil, 2.7) });
  k.wall(2.8, -5.4, 6.0, -5.4, ceil, iceM, { t: 0.2, matB: 'paintedBlock', doors: [{ at: 1.6, w: 0.95, h: 2.1, leaf: false }], base: 'AB' });
  k.door({ x: 4.4 - 0.47, z: -5.4, w: 0.93, h: 2.1, base: 0, style: 'steel', tint: 0xb8b0a0 });
  if (o.ice !== false) {
    F.into(k, 3.32, 0, -3.4, HP, b => F.vending(b, { ice: true })); k.solid(2.9, 0, -3.8, 3.72, 1.8, -3.0);
    F.into(k, 5.47, 0, -3.3, -HP, b => F.vending(b, { col: [0xb01a1a, 0x1a3a8a, 0x1a6a3a][ctx.lv % 3] })); k.solid(5.05, 0, -3.8, 5.9, 1.85, -2.85);
    k.lamp(5.0, 1.2, -3.3, 0xd8e8ff, 0.6, 3); k.lamp(4.4, 2.5, -3.0, 0xf0f4ff, 1.0, 4);
    D.box('plain', 0xf4f8ff, 0.6, 0.03, 0.3, { x: 4.4, y: Math.min(ceil, 2.7) - 0.02, z: -3.0, glow: 2.2 });
    const ice = TX.textSign(S, ['ICE', 'VENDING'], { w: 128, h: 64, bg: 0x203040, ink: 0xe8f0f8, key: 'ice' });
    S.quad(ice, 4.4, 2.2, -5.29, '+z', 0.36, 0.18);
  }
  S.quad(TX.exitSign(S), 4.4, 2.32, -5.285, '+z', 0.3, 0.11, 2.4); k.lamp(4.4, 2.2, -5.0, 0xff3020, 0.25, 1.6);
  S.quad(TX.textSign(S, ['STAIR B'], { w: 128, h: 48, bg: 0x2a2a2a, ink: 0xffffff, key: 'stairB' }), 3.75, 1.55, -5.29, '+z', 0.2, 0.075);
  k.place('extinguisher', 3.1, 0, -5.15, 0.3);
  stairs(ctx, T);
}
// the fire stairs: a flight up to the half landing (the rest of the way is chained off), the well going down
function stairs(ctx, T) {
  const { k, S } = ctx, D = k.det, ceil = ctx.ceil, roof = !!ctx.roof, top = roof ? ceil : ceil + 2.6;
  k.floor(2.9, -9.85, 5.9, -5.5, 'concrete', { skip: [[2.9, -9.0, 4.35, -6.2]] });
  // the shaft goes on up past this floor's ceiling (headroom over the flight); the walls carry on with it
  k.ceiling(2.9, -9.85, 5.9, -5.5, 'concrete', { y: top });
  extWall(ctx, 'n', 2.8, 6.0, 'paintedBlock', { wins: [4.4], ww: 0.9, sill: 1.9, head: Math.min(ceil - 0.2, 2.6), light: false });
  if (!roof) { k.box(2.7, ceil, -9.85, 2.9, top, -5.4, 'paintedBlock', { faces: 'X', collide: false }); k.box(5.9, ceil, -9.85, 6.1, top, -5.4, 'paintedBlock', { faces: 'x', collide: false }); k.box(2.8, ceil, -5.5, 6.0, top, -5.3, 'paintedBlock', { faces: 'z', collide: false }); k.box(2.8, ceil, -10.15, 6.0, top, -9.85, 'paintedBlock', { faces: 'Z', collide: false }); }
  const rise = 0.165, run = 0.28, LY = 10 * rise;
  if (!roof) {
    // up: ten steps along the east side to the half landing
    for (let i = 0; i < 10; i++) { const z1 = -6.25 - i * run, y = (i + 1) * rise; k.box(4.45, 0, z1 - run, 5.85, y, z1, 'concrete', { step: 0.5 }); D.box('rubber', 0x2a2a2a, 1.4, 0.006, 0.05, { x: 5.15, y: y + 0.003, z: z1 - 0.03 }); D.box('paint', 0xe0c020, 1.4, 0.004, 0.025, { x: 5.15, y: y + 0.004, z: z1 - 0.015 }); }
    k.box(2.95, 0, -9.85, 5.85, LY, -9.05, 'concrete', { step: 0.5 });
    // the flight on up from the landing, over the well, to the floor above's landing (seen, not walked: chained off)
    for (let i = 0; i < 9; i++) { const z = -9.05 + i * run, y = LY + (i + 1) * rise; D.box('concrete', 0x8a8a86, 1.4, 0.05, run, { x: 3.65, y, z: z + run / 2 }); D.box('concrete', 0x7a7a76, 1.4, 0.2, run, { x: 3.65, y: y - 0.12, z: z + run / 2 }); D.box('paint', 0xe0c020, 1.4, 0.004, 0.025, { x: 3.65, y: y + 0.027, z: z + 0.015 }); }
    D.box('concrete', 0x8a8a86, 1.45, 0.25, 1.05, { x: 3.65, y: LY + 9 * rise - 0.1, z: -6.0 });
    D.tube('steel', 0x9a9a9a, [[2.95, LY + 0.9, -9.05], [3.65, LY + 0.75, -9.05], [4.4, LY + 0.9, -9.05]], 0.008, { seg: 4 });
    k.solid(2.95, LY, -9.1, 4.4, LY + 2.2, -9.0, { shadow: false });
    S.quad(TX.textSign(S, ['NO ACCESS', 'ALARM WILL SOUND'], { w: 256, h: 96, bg: 0xb01a10, ink: 0xffffff, key: 'noacc' }), 3.65, LY + 0.65, -9.0, '+z', 0.36, 0.14);
    D.tube('paint', 0x1a3a6a, [[5.88, 0.9, -6.1], [5.88, 0.9 + LY, -9.1]], 0.022, { seg: 6 });
  }
  // the well down (you can look; there's a rail)
  for (let i = 0; i < 9; i++) { const z0 = -6.2 - i * 0.31, y = -(i + 1) * rise; D.box('concrete', 0x8a8a86, 1.4, 0.05, 0.31, { x: 3.65, y, z: z0 - 0.155 }); D.box('paint', 0xe0c020, 1.4, 0.004, 0.025, { x: 3.65, y: y + 0.027, z: z0 - 0.015 }); }
  D.box('concrete', 0x7a7a76, 1.45, 3.0, 0.05, { x: 3.65, y: -1.6, z: -9.02 }); D.box('concrete', 0x6a6a66, 0.05, 3.0, 2.8, { x: 2.93, y: -1.6, z: -7.6 }); D.box('concrete', 0x6a6a66, 0.05, 3.0, 2.8, { x: 4.38, y: -1.5, z: -7.6 });
  if (roof) k.solid(2.9, 0, -9.85, 4.4, 1.05, -9.0);
  const rail = (pts) => D.tube('paint', 0x1a3a6a, pts, 0.022, { seg: 6 });
  rail([[4.4, 1.0, -6.2], [4.4, 1.0, -9.0]]); rail([[2.95, 1.0, -6.2], [4.4, 1.0, -6.2]]);
  for (let z = -6.2; z >= -9.0; z -= 0.5) D.box('paint', 0x1a3a6a, 0.02, 1.0, 0.02, { x: 4.4, y: 0.5, z }); for (let x = 3.0; x < 4.4; x += 0.5) D.box('paint', 0x1a3a6a, 0.02, 1.0, 0.02, { x, y: 0.5, z: -6.2 });
  k.solid(4.38, 0, -9.0, 4.42, 1.05, -6.2); k.solid(2.9, 0, -6.22, 4.4, 1.05, -6.18);
  S.quad(TX.textSign(S, [`FLOOR ${LEVELS[ctx.lv]}`], { w: 192, h: 64, bg: 0x2a3a5a, ink: 0xffffff, key: 'stfl' + ctx.lv }), 5.89, 1.6, -7.0, '-x', 0.42, 0.14);
  k.lamp(4.4, top - 0.3, -7.6, 0xf2f6ff, 1.6, 7); D.box('plastic', 0xe8ecf0, 0.3, 0.08, 0.12, { x: 4.4, y: top - 0.04, z: -7.6 }); D.box('plain', 0xf8fcff, 0.26, 0.02, 0.1, { x: 4.4, y: top - 0.08, z: -7.6, glow: 2.6 });
  k.lamp(5.6, 2.0, -6.0, 0xe8eeff, 0.6, 3.5);
  k.lamp(3.65, -1.0, -7.6, 0x8a9ab0, 0.4, 3);
  k.decal('grime', 4.4, 0.01, -5.9, 'floor', 1.2, 0.8, 0, 0.5); k.decal('damp', 2.95, 1.0, -7.5, '+x', 1.0, 1.2, 0, 0.4);
}

// ------------------------------------------------------------------ corridor lights in a theme's style
export function corridorLight(ctx, T, x, z, wallSide = 0) {
  const { k } = ctx, D = k.det, ceil = ctx.ceil, col = T.lightCol ?? 0xffd8a8, pw = T.lightPow ?? 1.2;
  switch (T.light) {
    case 'sconce': for (const s of [-1, 1]) { const zz = s * (ctx.cw - 0.01); F.into(k, x, 1.75, zz, s > 0 ? PI : 0, b => F.sconce(b, { metal: T.metal, shade: T.shade })); k.lamp(x, 1.9, zz - s * 0.25, col, pw * 0.55, 3.6); } break;
    case 'globe': F.into(k, x, ceil, z, 0, b => F.globe(b, { drop: 0.45, r: 0.13, col: 0xfff0d0, metal: T.metal ?? 0xc8a050 })); k.lamp(x, ceil - 0.65, z, col, pw, 4.5); break;
    case 'cove': D.box('plain', col, 2.6, 0.02, 0.06, { x, y: ceil - 0.06, z: ctx.cw - 0.06, glow: 2.2 }); D.box('plain', col, 2.6, 0.02, 0.06, { x, y: ceil - 0.06, z: -ctx.cw + 0.06, glow: 2.2 }); k.lamp(x, ceil - 0.25, z, col, pw, 4.5); break;
    case 'troffer': D.box('plastic', 0xe8ecec, 1.2, 0.04, 0.6, { x, y: ceil - 0.01, z }); D.box('plain', 0xf2f6ff, 1.1, 0.01, 0.5, { x, y: ceil - 0.035, z, glow: ctx.flicker?.has(x) ? 0.6 : 2.4 }); k.lamp(x, ceil - 0.15, z, col, ctx.flicker?.has(x) ? pw * 0.25 : pw, 5); break;
    case 'lantern': D.rod('steel', 0x1a1a1a, 0.004, 0.35, { x, y: ceil - 0.17, z, rz: HP }); D.lathe('paper', 0xf8f0e0, [[0, -0.3], [0.14, -0.24], [0.17, -0.12], [0.14, 0], [0, 0.04]], { x, y: ceil - 0.36, z, seg: 14, glow: 2.0 }); k.lamp(x, ceil - 0.6, z, col, pw, 4.5); break;
    case 'antler': D.rod('iron', 0x2a2420, 0.008, 0.4, { x, y: ceil - 0.2, z, rz: HP }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; D.tube('bark', 0xd8c8a8, [[x, ceil - 0.45, z], [x + Math.cos(a) * 0.25, ceil - 0.38, z + Math.sin(a) * 0.25], [x + Math.cos(a) * 0.4, ceil - 0.25, z + Math.sin(a) * 0.4]], 0.015, { seg: 5 }); D.cyl('plain', 0xffd890, 0.015, 0.06, { x: x + Math.cos(a) * 0.4, y: ceil - 0.25, z: z + Math.sin(a) * 0.4, glow: 3 }); } k.lamp(x, ceil - 0.5, z, col, pw, 4.5); break;
    case 'bare': if (!ctx.dark?.has(x)) { k.bulb(x, z, { drop: 0.1, col, power: pw }); } break;
    default: D.cyl('chrome', T.metal ?? 0xc8b080, 0.2, 0.03, { x, y: ceil - 0.03, z }); D.lathe('glass', 0xfff4e0, [[0.18, 0], [0.12, -0.08], [0, -0.1]], { x, y: ceil - 0.03, z, seg: 16, glow: ctx.dark?.has(x) ? 0.2 : 2.2 }); if (!ctx.dark?.has(x)) k.lamp(x, ceil - 0.2, z, col, pw, 4.6);
  }
}

// ------------------------------------------------------------------ a guest floor
// bays: where the rooms are (north west of the core, north east, and the whole south side)
export const BAYS = {
  n: [[-14.85, -10.85], [-10.85, -6.85], [-6.85, -2.8], [6.0, 10.425], [10.425, 14.85]],
  s: Array.from({ length: 7 }, (_, i) => [-14.85 + i * 4.243, -14.85 + (i + 1) * 4.243]),
};
export function guestFloor(ctx, T) {
  const { k, S } = ctx, r = ctx.r, ceil = ctx.ceil = T.ceil ?? 2.75, cw = ctx.cw = T.cw ?? 1.1, D = k.det, lv = ctx.lv;
  k.amb = T.amb ?? [0x8a8070, 0.2];
  // ---- the rooms: number them (odd south, even north), decide which you can get into, and what they are
  const rooms = [], east = T.deadEnd ?? 99;
  let nS = 1, nN = 2;
  BAYS.s.forEach(([a, b], i) => { if (b > east + 0.01) return; rooms.push({ side: 's', a, b, num: lv * 100 + (nS), i }); nS += 2; });
  BAYS.n.forEach(([a, b], i) => { if (b > east + 0.01) return; rooms.push({ side: 'n', a, b, num: lv * 100 + (nN), i }); nN += 2; });
  const special = T.special ?? {};
  const want = T.open ?? 5, order = rooms.map((q, i) => i).sort(() => r() - 0.5);
  const openSet = new Set(order.slice(0, want));
  for (const [i, q] of rooms.entries()) { q.open = openSet.has(i) || !!special[q.num]; q.kind = special[q.num]?.kind ?? (T.kinds ? T.kinds[Math.floor(r() * T.kinds.length)] : r() < 0.55 ? 'king' : 'twin'); q.seed = q.num * 13 + 5; q.bath = r() < 0.5 ? 1 : -1; q.wall = special[q.num]?.wall ?? T.roomWall; }
  // ---- corridor: floor, ceiling, trim, lights
  const x0 = -XI, x1 = east < 99 ? east - 0.1 : XI;
  k.floor(x0, -cw, x1, cw, T.corrCarpet);
  k.ceiling(x0, -cw, x1, cw, T.corrCeil ?? 'h_ceil', { y: ceil });
  for (const s of [-1, 1]) { D.box('wood', T.trim ?? 0xe8e2d6, x1 - x0, 0.1, 0.05, { x: (x0 + x1) / 2, y: ceil - 0.05, z: s * (cw - 0.025) }); if (T.chairRail) D.box('wood', T.trim ?? 0xe8e2d6, x1 - x0, 0.05, 0.03, { x: (x0 + x1) / 2, y: 0.9, z: s * (cw - 0.015) }); }
  const lx = []; for (let x = x0 + 1.6; x < x1 - 0.8; x += T.lightGap ?? 3.0) lx.push(x);
  // ---- each bay: its walls (to the corridor, to the next room, the outside) and, if it's open, its room
  for (const q of rooms) {
    const n = q.side === 'n', sg = n ? -1 : 1, W = q.b - q.a - 0.15, cx = (q.a + q.b) / 2, fr = new Fr(cx, sg * (cw + 0.2), n ? PI : 0), Dd = ZI - cw - 0.2;
    const BW = Math.min(1.95, W * 0.46), dlx = q.bath * (W / 2 - BW - 0.52), dx = fr.p(dlx, 0)[0];
    // corridor wall (door at dx)
    k.wall(q.a, sg * cw + sg * 0.1, q.b, sg * cw + sg * 0.1, ceil, n ? T.corrWall : q.wall, { t: 0.2, matB: n ? q.wall : T.corrWall, doors: [{ at: dx - q.a, w: 0.94, h: 2.12, leaf: false }], base: q.open ? 'AB' : n ? 'A' : 'B', baseTint: T.trim, trimTint: T.trim ?? 0xd8c8a8 });
    roomDoor(ctx, dx, sg * (cw + 0.1), true, -sg, q.num, { locked: !q.open || special[q.num]?.locked, plateSide: q.bath > 0 === n ? 1 : -1 });
    // the wall to the next bay east (shared: the next room's paint on its side)
    const nb = rooms.find(o => o.side === q.side && Math.abs(o.a - q.b) < 0.05);
    if (nb) k.wall(q.b, sg * (cw + 0.2), q.b, sg * ZI, ceil, nb.wall, { t: 0.15, matB: q.wall, base: (nb.open ? 'A' : '') + (q.open ? 'B' : '') || undefined, baseTint: T.trim });
    else if (q.b < XI - 0.05 && !(q.side === 'n' && Math.abs(q.b + 2.8) < 0.05)) k.wall(q.b, sg * (cw + 0.2), q.b, sg * ZI, ceil, q.wall, { t: 0.15, matB: q.wall, base: q.open ? 'B' : undefined, baseTint: T.trim });
    // the outside wall: one wide window
    extWall(ctx, q.side, q.a, q.b, q.wall, { wins: [cx], ww: Math.min(2.6, W - 1.0), frame: T.winFrame, light: q.open });
    if (q.open && !special[q.num]?.build) q.spots = guestRoom(ctx, fr, W, Dd, { num: q.num, seed: q.seed, kind: q.kind, bath: q.bath, T, wall: q.wall, state: special[q.num]?.state ?? T.state?.(r), dark: T.darkRooms, shut: T.shut });
    else if (special[q.num]?.build) special[q.num].build(ctx, fr, W, Dd, q);
    else { k.floor(q.a + 0.08, sg > 0 ? cw + 0.2 : -ZI, q.b - 0.08, sg > 0 ? ZI : -cw - 0.2, 'concrete'); }   // (never seen: behind a locked door)
    q.fr = fr; q.W = W; q.D = Dd; q.door = [dx, sg * (cw + 0.1)];
    // between doors on the corridor: a print, now and then a console
    if (T.corrArt !== false && r() < 0.75) { const ax = dx + (q.bath > 0 === n ? -1 : 1) * 1.35; if (ax > q.a + 0.6 && ax < q.b - 0.6) { const c = TX.art(S, q.num * 3 + 1, T.art ?? 'abstract', 192, 144); S.quad(c, ax, 1.55, sg * (cw - 0.005), n ? '+z' : '-z', 0.6, 0.45); F.into(k, ax, 1.55, sg * (cw - 0.02), n ? 0 : PI, b => F.frame(b, 0.6, 0.45, { col: T.frame ?? 0x2a1e14, gilt: T.gilt })); } }
  }
  // the outside walls at the corridor's ends (windows at the end of the hall), the west end wall
  extWall(ctx, 'w', -cw - 0.2, cw + 0.2, T.corrWall, { wins: [0], ww: 1.3, frame: T.winFrame, cityLight: 0.5 });
  if (east >= 99) extWall(ctx, 'e', -cw - 0.2, cw + 0.2, T.corrWall, { wins: [0], ww: 1.3, frame: T.winFrame, cityLight: 0.5 });
  for (const q of rooms) {   // the corner rooms: an outside wall at the end too (and a second window)
    const za = q.side === 'n' ? -ZI : cw + 0.2, zb = q.side === 'n' ? -cw - 0.2 : ZI;
    if (Math.abs(q.a + XI) < 0.05) extWall(ctx, 'w', za, zb, q.wall, { wins: q.open ? [(za + zb) / 2 + (q.side === 'n' ? -1.5 : 1.5)] : [], ww: 1.3, frame: T.winFrame, light: q.open });
    if (east >= 99 && Math.abs(q.b - XI) < 0.05) extWall(ctx, 'e', za, zb, q.wall, { wins: q.open ? [(za + zb) / 2 + (q.side === 'n' ? -1.5 : 1.5)] : [], ww: 1.3, frame: T.winFrame, light: q.open });
  }
  // corridor lights: sconces between the doors, or fittings down the ceiling
  if (T.light === 'sconce') for (const side of ['n', 's']) {
    const xs = rooms.filter(q => q.side === side).map(q => q.door[0]).concat(side === 'n' ? [-2.8, 6.0] : []).sort((a, b) => a - b), pts = [];
    for (let i = 0; i + 1 < xs.length; i++) if (xs[i + 1] - xs[i] > 1.8 && !(side === 'n' && xs[i] === -2.8)) pts.push((xs[i] + xs[i + 1]) / 2);
    pts.push(x0 + 0.9);
    const zz = side === 'n' ? -cw + 0.01 : cw - 0.01, ry = side === 'n' ? 0 : PI;
    for (const x of pts) { F.into(k, x, 1.75, zz, ry, b => F.sconce(b, { metal: T.metal, shade: T.shade })); k.lamp(x, 1.9, zz + (side === 'n' ? 0.3 : -0.3), T.lightCol ?? 0xffd8a8, (T.lightPow ?? 1.2) * 0.8, 3.8); }
  } else for (const x of lx) corridorLight(ctx, T, x, 0);
  // the core (the lift hall's west wall is the next room's: give it that room's paint)
  const nw = rooms.find(o => o.side === 'n' && o.i === 2), ne = rooms.find(o => o.side === 'n' && o.i === 3);
  core(ctx, T, { westRoom: nw?.wall, eastRoom: ne?.wall });
  // ---- the hall: a seat, a mirror, a plant; what the floor does with its nook
  hallNook(ctx, T);
  // EXIT signs at the corridor's ends
  S.quad(TX.exitSign(S), x0 + 0.5, ceil - 0.2, 0, '+x', 0.3, 0.11, 2.4);
  ctx.rooms = rooms;
  // ---- people: a housekeeper on her rounds, guests in the corridor and in the rooms that are open
  if (T.people !== false) {
    if (r() < 0.8) { folk(ctx, 'walker', 0, 0, 0, { opts: who(r, { female: r() < 0.8, shirt: 0x5a6e7a, pants: 0x2a2a2a }), extra: { route: [[x0 + 2, 0], [-4, 0], [4, 0], [x1 - 2, 0]] } }); const mx = -8.5 + r() * 5; F.into(k, mx, 0, -cw + 0.3, 0, b => F.maidCart(b)); k.solid(mx - 0.6, 0, -cw, mx + 0.6, 1.1, -cw + 0.56); }
    const nG = T.guests ?? 3;
    for (let i = 0; i < nG; i++) {
      const q = rooms.filter(o => o.open && !special[o.num])[i]; if (!q) break;
      const sp = q.spots; if (!sp) continue;
      if (r() < 0.55 && sp.sit.length) { const [x, z, y] = sp.sit[Math.floor(r() * sp.sit.length)]; folk(ctx, 'sitter', x, z, y, { extra: { sit: r() < 0.5 ? 'sit' : 'sitchat' } }); }
      else { const [x, z, y] = sp.stand[0]; folk(ctx, 'phoner', x, z, y); }
    }
    if (r() < 0.7) folk(ctx, 'walker', 0, 0, 0, { extra: { route: [[-1.5, -3.5], [-8, 0], [8, 0], [x1 - 1.5, 0]] } });
  }
  T.dress?.(ctx, T, rooms);
}
// the end of the lift hall that opens on the corridor: a seat, a console and mirror, a plant (or the floor's own)
function hallNook(ctx, T) {
  const { k, S } = ctx, r = ctx.r, D = k.det;
  const kind = T.nook ?? ['sofa', 'chairs', 'console'][ctx.lv % 3];
  if (kind === 'none') return;
  F.into(k, -2.3, 0, -8.6, PI / 2, b => F.plant(b, { h: 1.3, r }));
  F.into(k, 2.45, 0, -8.8, -PI / 2, b => F.plant(b, { h: 1.0, r, pot: 'brass', potCol: 0xc8a050 }));
  if (kind === 'sofa') { F.into(k, -2.25, 0, -4.2, HP, b => F.sofa(b, 2.0, { col: T.chair ?? 0x6a5a48, cushion: T.accent })); k.solid(-2.7, 0, -5.2, -1.85, 0.5, -3.2); F.into(k, -0.9, 0, -4.2, 0, b => F.coffeeTable(b, 0.9, 0.5, { glass: !!T.gilt })); k.solid(-1.35, 0, -4.45, -0.45, 0.45, -3.95, { shadow: false }); folk(ctx, 'sitter', -2.2, -4.4, HP, { extra: { sit: 'sitchat' } }); }
  else if (kind === 'chairs') { for (const z of [-4.9, -3.5]) { F.into(k, -2.1, 0, z, HP, b => F.armchair(b, { col: T.chair ?? 0x7a6a50, wing: !!T.gilt })); k.solid(-2.6, 0, z - 0.4, -1.7, 0.5, z + 0.4); } F.into(k, -2.2, 0, -4.2, 0, b => { b.cyl('wood', T.wood ?? 0x4a2e1a, 0.25, 0.55); F.lamp(b, { y: 0.55, on: true, shade: T.shade }); }); k.lamp(-2.2, 1.1, -4.2, 0xffd8a0, 0.7, 3); }
  else if (kind === 'console') { F.into(k, -2.5, 0, -4.2, HP, b => { b.box('wood', T.wood ?? 0x4a2e1a, 1.4, 0.05, 0.4, { y: 0.85 }); for (const s of [-1, 1]) b.box('wood', T.wood ?? 0x4a2e1a, 0.05, 0.85, 0.36, { x: s * 0.66, y: 0.425 }); b.box('glass', 0xa8b8c0, 1.0, 1.0, 0.01, { y: 1.55, z: -0.19, glow: 0.3 }); F.frame(b, 1.0, 1.0, { gilt: true, col: 0xc8a050 }); b.lathe('glass', 0xc8d8d0, [[0, 0], [0.06, 0], [0.09, 0.15], [0.05, 0.3], [0, 0.3]], { y: 0.875, seg: 12 }); for (let i = 0; i < 7; i++) b.sphere('fabric', [0xe8c8d0, 0xf0f0e8, 0xd84860][i % 3], 0.05, { x: (r() - 0.5) * 0.2, y: 1.2 + r() * 0.15, z: (r() - 0.5) * 0.15 }); }); k.solid(-2.75, 0, -4.9, -2.3, 0.9, -3.5); }
  else if (kind === 'reno') { F.into(k, -1.5, 0, -4.5, 0.4, b => F.sawhorse(b)); F.into(k, -0.5, 0, -3.5, 0, b => F.worklight(b)); k.lamp(-0.5, 1.6, -3.2, 0xfff0d0, 1.8, 6); }
}

// ------------------------------------------------------------------ the guest floors' looks
// (every one differs: wall, carpet, doors, lights and their colour, how many rooms are open, what's in the nook,
// and what happened up here)
const reno = (ctx, T, rooms) => {   // FLOOR 6: being redone. Plastic, ladders, a gutted room, paint and tools everywhere
  const { k, S } = ctx, r = ctx.r;
  for (const x of [-9, 7.5]) { F.into(k, x, 0, 0, 0, b => F.sheeting(b, 0.1, ctx.ceil, { col: 0xd8dcd8 })); F.into(k, x, 0, 0, HP, b => F.sheeting(b, 2.2, ctx.ceil - 0.02)); }
  for (const [x, z, a] of [[-12, 0.4, 0.3], [-5.5, -0.5, 1.2], [10.5, 0.3, -0.4]]) { F.into(k, x, 0, z, a, b => F.ladder(b, 1.7)); k.solid(x - 0.3, 0, z - 0.35, x + 0.3, 1.7, z + 0.35, { shadow: false }); }
  for (const [x, z] of [[-11, -0.6], [-4, 0.6], [9, -0.6]]) { F.into(k, x, 0, z, r() * 3, b => F.worklight(b)); k.lamp(x, 1.7, z, 0xfff4d8, 2.2, 6); }
  for (let i = 0; i < 10; i++) k.place(['paintcan', 'bucket', 'toolbox', 'ducttape', 'boxM', 'drill', 'hammer'][i % 7], -13 + r() * 25, 0, (r() - 0.5) * 1.6, r() * 3);
  for (let i = 0; i < 8; i++) k.decal('paintdrip', -13 + r() * 26, 0.01, (r() - 0.5) * 1.6, 'floor', 0.6, 0.6, r() * 3, 0.6);
  for (const x of [-13.5, -8.0, -1.0, 6.0, 11.5]) k.decal('grime', x, 0.01, 0, 'floor', 2.2, 1.6, 0, 0.6);
  S.quad(TX.textSign(S, ['FLOOR CLOSED FOR', 'RENOVATION', 'PARDON OUR DUST'], { w: 256, h: 128, bg: 0xe8c020, ink: 0x1a1a1a, key: 'reno' }), -1.0, 1.3, -1.2, '+z', 0.6, 0.3);
  F.into(k, -1.0, 0, -1.6, 0, b => { for (const s of [-1, 1]) b.box('plastic', 0xe8c020, 0.05, 1.0, 0.05, { x: s * 0.4, y: 0.5 }); });
};
const flood = (ctx, T, rooms) => {   // FLOOR 9: a pipe burst upstairs. Stains, mould, buckets under drips, fans, wet floor signs
  const { k, S } = ctx, r = ctx.r;
  for (let i = 0; i < 22; i++) { const x = -14 + r() * 28; k.decal(['water', 'damp', 'mould'][i % 3], x, ctx.ceil - 0.01, (r() - 0.5) * 1.8, 'ceil', 0.8 + r() * 1.4, 0.8 + r() * 1.2, r() * 3, 0.85); }
  for (let i = 0; i < 16; i++) { const x = -14 + r() * 28, s = r() < 0.5 ? 1 : -1; k.decal(['damp', 'mould', 'water', 'rustdrip'][i % 4], x, 1.2 + r() * 1.2, s * (ctx.cw - 0.005), s > 0 ? '-z' : '+z', 1 + r(), 1.4 + r(), 0, 0.8); }
  for (let i = 0; i < 9; i++) k.decal('water', -14 + r() * 28, 0.01, (r() - 0.5) * 1.4, 'floor', 1.0 + r(), 0.8 + r(), r() * 3, 0.7);
  for (const x of [-10.2, -3.6, 4.8, 11.0]) { k.place('bucket', x, 0, (r() - 0.5) * 0.6, 0); k.decal('water', x, ctx.ceil - 0.01, 0, 'ceil', 0.6, 0.6, 0, 1); }
  for (const x of [-7, 8]) { k.place('fan', x, 0, 0.6, r() * 3); }
  for (const x of [-12.5, 1, 12]) F.into(k, x, 0, -0.6, r(), b => { b.box('plastic', 0xf0d020, 0.3, 0.62, 0.02, { y: 0.31, rx: 0.25, z: 0.08 }); b.box('plastic', 0xf0d020, 0.3, 0.62, 0.02, { y: 0.31, rx: -0.25, z: -0.08 }); });
  // a few ceiling tiles down
  for (const x of [-6, 5.5]) { F.into(k, x + 0.3, 0.02, 0.3, r() * 2, b => b.box('stone', 0xc8c4b8, 0.6, 0.02, 0.6, { rz: 0.1 })); k.decal('crack', x, ctx.ceil - 0.01, 0, 'ceil', 0.8, 0.8, 0, 1); }
  S.quad(TX.textSign(S, ['WATER DAMAGE', 'ROOMS 905–911 CLOSED', 'WE APOLOGISE'], { w: 256, h: 128, bg: 0xf2f0e8, ink: 0x1a1a1a, key: 'flood' }), -1.6, 1.25, -1.6, '+z', 0.5, 0.25);
};
const party = (ctx, T, rooms) => {   // FLOOR 10: the morning after. Bottles and cans down the hall, a door propped open, coloured lights in the suite
  const { k, S } = ctx, r = ctx.r;
  for (const x of [-12, -6.5, -1, 4.5, 10]) F.into(k, x, 0, (r() - 0.5) * 1.0, r() * 3, b => F.mess(b, 9, 0.9, r));
  for (let i = 0; i < 6; i++) k.place(['trashbag', 'bottle', 'soda', 'boxS', 'cooler'][i % 5], -13 + r() * 26, 0, (r() - 0.5) * 1.4, r() * 3);
  for (let i = 0; i < 10; i++) k.decal(['oil', 'grime', 'water'][i % 3], -14 + r() * 28, 0.01, (r() - 0.5) * 1.6, 'floor', 0.5 + r() * 0.8, 0.4 + r() * 0.6, r() * 3, 0.55);
  // party lights strung along the corridor
  const pts = []; for (let x = -14; x <= 14; x += 0.5) pts.push([x, ctx.ceil - 0.15 - Math.abs(Math.sin(x * 0.9)) * 0.18, -ctx.cw + 0.08]);
  k.det.tube('rubber', 0x1a1a1a, pts, 0.004, { seg: 3 });
  for (let i = 0; i < pts.length; i += 2) { const c = [0xff3060, 0x30a0ff, 0xffd030, 0x60ff60, 0xc040ff][i / 2 % 5 | 0]; k.det.sphere('plain', c, 0.025, { x: pts[i][0], y: pts[i][1] - 0.03, z: pts[i][2], glow: 3, ws: 6, hs: 4 }); if (i % 8 === 0) k.lamp(pts[i][0], pts[i][1] - 0.1, pts[i][2] + 0.2, c, 0.4, 2.2); }
  S.quad(TX.textSign(S, ['QUIET PLEASE', 'GUESTS ARE SLEEPING'], { w: 256, h: 96, bg: 0xf2f0e8, ink: 0x6a1a1a, key: 'quiet' }), -1.6, 1.4, -1.6, '+z', 0.4, 0.15);
};
const fumigate = (ctx, T, rooms) => {   // FLOOR 18: tented for bedbugs. Dust sheets, tape across the doors, emergency lights only
  const { k, S } = ctx, r = ctx.r, D = k.det;
  for (const q of rooms) { const [x, z] = q.door; D.box('plastic', 0xf0d020, 1.1, 0.06, 0.005, { x, y: 1.4, z: z + (q.side === 'n' ? 0.11 : -0.11), rz: 0.4 }); D.box('plastic', 0xf0d020, 1.1, 0.06, 0.005, { x, y: 1.1, z: z + (q.side === 'n' ? 0.11 : -0.11), rz: -0.35 }); }
  for (const x of [-11, -4, 9]) { F.into(k, x, 0, (r() - 0.5) * 0.6, r() * 3, b => F.shroud(b, 1.2, 0.8, 0.6)); k.solid(x - 0.6, 0, -0.4, x + 0.6, 0.8, 0.4, { shadow: false }); }
  for (let i = 0; i < 8; i++) k.decal('web', -14 + r() * 28, ctx.ceil - 0.15, (r() < 0.5 ? 1 : -1) * (ctx.cw - 0.005), r() < 0.5 ? '+z' : '-z', 0.5, 0.5, r() * 3, 0.6);
  S.quad(TX.textSign(S, ['DANGER', 'FUMIGATION IN PROGRESS', 'DO NOT ENTER'], { w: 256, h: 128, bg: 0xc01a10, ink: 0xffffff, key: 'fumi' }), -1.6, 1.4, -1.6, '+z', 0.5, 0.25);
  for (let x = -13; x < 14; x += 6) { D.box('plastic', 0x101010, 0.2, 0.08, 0.06, { x, y: ctx.ceil - 0.2, z: ctx.cw - 0.04 }); D.box('plain', 0xfff8e0, 0.06, 0.04, 0.02, { x: x - 0.05, y: ctx.ceil - 0.2, z: ctx.cw - 0.07, glow: 3 }); D.box('plain', 0xfff8e0, 0.06, 0.04, 0.02, { x: x + 0.05, y: ctx.ceil - 0.2, z: ctx.cw - 0.07, glow: 3 }); k.lamp(x, ctx.ceil - 0.35, ctx.cw - 0.4, 0xfff0d0, 0.9, 5); }
};
const officeFloor = (ctx, T, rooms) => {   // FLOOR 11: let to a firm by the month: rooms made into offices
  const { k, S } = ctx;
  S.quad(TX.textSign(S, ['HALVERSON & PRYCE', 'CONSULTING  ·  SUITES 1102–1110'], { w: 512, h: 96, bg: 0x1a2a3a, ink: 0xe8e8e8, key: 'office' }), -2.69, 1.2, -6.8, '+x', 0.9, 0.17);
};
const sixties = () => {};

// T for each guest floor (keys are level numbers)
export const THEMES = {
  5: { name: 'garden', corrWall: 'h_botanic', corrCarpet: 'c_floral', roomWall: 'p_sage', roomCarpet: 'c_sand', light: 'sconce', lightCol: 0xffd8a0, metal: 0xb08850, chairRail: true, trim: 0xf2eee2, art: 'botanic', accent: 0x4a6a3a, chair: 0x7a8a5a, curtain: 0x6a7a4a, door: 'panel', doorTint: 0xf0ece0, doorStyle: 'panel', plate: 0xb08a4a, nook: 'chairs', open: 6, signBg: 0x2a3a2a, signInk: 0xe8dcb8, kinds: ['king', 'twin'], wood: 0x6a4a2a },
  6: { name: 'renovation', corrWall: 'drywall', corrCarpet: 'subfloor', corrCeil: 'h_acoustic', roomWall: 'drywall', roomCarpet: 'c_sand', light: 'bare', lightCol: 0xffe0b0, lightPow: 1.0, trim: 0xd8d2c4, corrArt: false, doorStyle: 'flush', doorTint: 0xc8c0b0, plate: 0xa8a8a8, plateSans: true, nook: 'reno', open: 3, people: false, dress: reno, state: () => 'made', darkRooms: true, signBg: 0x2a2a2a, signInk: 0xe8e8e8, amb: [0x909090, 0.2] },
  7: { name: 'deco', ceil: 3.0, corrWall: 'h_deco', corrCarpet: 'c_deco', hallFloor: 'h_parquet', roomWall: 'p_teal', roomCarpet: 'c_deco', light: 'globe', lightCol: 0xffd090, metal: 0xc8a050, gilt: true, trim: 0x1a1a1a, art: 'city', accent: 0xc8a050, chair: 0x1e3b3e, curtain: 0x1e3b3e, head: 0x1e3b3e, doorStyle: 'grand', doorTint: 0x3a2a1a, plate: 0xc8a050, nook: 'console', open: 5, signBg: 0x101818, signInk: 0xd8b860, bedStyle: 'wing', wood: 0x2a1a10, frame: 0x1a1a1a },
  8: { name: 'modern', corrWall: 'h_geo', corrCarpet: 'c_grey', corrCeil: 'h_ceil', roomWall: 'p_white', roomCarpet: 'c_grey', light: 'cove', lightCol: 0xe8f0ff, lightPow: 1.1, lightGap: 2.8, trim: 0xf4f4f4, art: 'abstract', accent: 0x2a6a8a, chair: 0x3a3a3a, curtain: 0x4a4a4a, head: 0xd8d8d8, doorStyle: 'flush', doorTint: 0x4a4a4a, plate: 0x2a2a2a, plateInk: 0xe8e8e8, plateSans: true, nook: 'sofa', open: 5, signBg: 0xf0f0f0, signInk: 0x2a2a2a, bedStyle: 'low', wood: 0x3a3a3a, bathTile: 'h_bathtile2', bathWall: 'h_bathtile2', winFrame: 0x1a1a1a },
  9: { name: 'flooded', corrWall: 'h_damaskFaded', corrCarpet: 'c_stained', corrCeil: 'h_acoustic', roomWall: 'p_stain', roomCarpet: 'c_stained', light: 'troffer', lightCol: 0xe8f0e0, lightPow: 0.9, lightGap: 3.6, trim: 0xb8b098, art: 'sea', doorStyle: 'panel', doorTint: 0xd8d0c0, plate: 0xa8a090, nook: 'chairs', open: 4, guests: 1, dress: flood, state: r => r() < 0.5 ? 'made' : 'messy', signBg: 0x3a3a3a, signInk: 0xd8d8d8, amb: [0x708078, 0.15] },
  10: { name: 'party', corrWall: 'h_stripeNavy', corrCarpet: 'c_swirl', roomWall: 'p_navy', roomCarpet: 'c_swirl', light: 'flush', lightCol: 0xffc8a0, lightPow: 0.8, trim: 0x2a2a3a, art: 'abstract', accent: 0x8a2a6a, chair: 0x5a2a5a, curtain: 0x3a2a4a, doorStyle: 'flush', doorTint: 0x5a5a7a, plate: 0xd8d8d8, plateSans: true, nook: 'sofa', open: 6, guests: 4, dress: party, state: r => r() < 0.3 ? 'lived' : 'messy', signBg: 0x1a1a2a, signInk: 0xe8c8f0 },
  11: { name: 'offices', corrWall: 'h_grassGrey', corrCarpet: 'c_navy', corrCeil: 'h_acoustic', roomWall: 'p_grey', roomCarpet: 'c_grey', light: 'troffer', lightCol: 0xf0f4ff, lightPow: 1.3, trim: 0xe8e8e8, art: 'city', accent: 0x2a3a5a, chair: 0x2a2a2a, doorStyle: 'flush', doorTint: 0x8a6a4a, plate: 0x3a3a3a, plateInk: 0xffffff, plateSans: true, nook: 'console', open: 4, dress: officeFloor, signBg: 0x1a2a3a, signInk: 0xe8e8e8, cw: 1.3 },
  12: { name: 'seventies', ceil: 2.6, corrWall: 'h_70s', corrCarpet: 'c_shag', roomWall: 'p_orange', roomCarpet: 'c_shag', light: 'globe', lightCol: 0xffb870, metal: 0x3a2a1a, trim: 0x5a3a1a, art: 'abstract', accent: 0xc4621e, chair: 0x8a5a2a, curtain: 0xc4621e, head: 0x7a3e1a, doorStyle: 'panel', doorTint: 0x8a5a2a, plate: 0x3a2a1a, plateInk: 0xe89a32, plateSans: true, nook: 'sofa', open: 5, signBg: 0x3a2010, signInk: 0xe89a32, bedStyle: 'slats', wood: 0x5a3a1a },
  14: { name: 'honeymoon', corrWall: 'h_stripeRose', corrCarpet: 'c_rose', roomWall: 'p_blush', roomCarpet: 'c_cream', light: 'sconce', lightCol: 0xffc8b0, metal: 0xd8b880, chairRail: true, trim: 0xf8f0ec, art: 'botanic', accent: 0xb04860, chair: 0xc89098, curtain: 0xd8a8a8, head: 0xe8d8d0, doorStyle: 'panel', doorTint: 0xf8f0ec, plate: 0xd8b880, nook: 'console', open: 4, kinds: ['king'], signBg: 0x4a2028, signInk: 0xf0d8c8, bedStyle: 'padded', wood: 0xe8e0d8, gilt: true },
  15: { name: 'suites', corrWall: 'h_stripeCream', corrCarpet: 'c_blue', roomWall: 'p_beige', roomCarpet: 'c_cream', light: 'flush', lightCol: 0xffe0b8, trim: 0xf2eee2, art: 'sea', accent: 0x2a4a7a, chair: 0x2a3a5a, curtain: 0x2a3a5a, head: 0x2a3a5a, doorStyle: 'panel', doorTint: 0x2a3a5a, plate: 0xc8c8c8, nook: 'chairs', open: 5, signBg: 0x1a2440, signInk: 0xe8dcb8, kinds: ['king'], wood: 0x6a4a2a },
  16: { name: 'zen', corrWall: 'h_grass', corrCarpet: 'c_sand', hallFloor: 'h_parquetLight', roomWall: 'p_beige', roomCarpet: 'c_sand', light: 'lantern', lightCol: 0xffe4c0, trim: 0xc89a62, art: 'land', accent: 0x6a7a5a, chair: 0xb8a888, curtain: 0xe8e0d0, head: 0xc89a62, doorStyle: 'flush', doorTint: 0xc89a62, plate: 0x2a2a2a, plateInk: 0xe8e0d0, plateSans: true, nook: 'console', open: 5, signBg: 0x2a2a24, signInk: 0xe8e0d0, bedStyle: 'low', wood: 0xc89a62, bathTile: 'h_bathtile3', bathWall: 'h_bathtile3' },
  17: { name: 'lodge', corrWall: 'p_lodge', corrCarpet: 'c_plaid', hallFloor: 'h_oak', roomWall: 'h_oak', roomCarpet: 'c_plaid', light: 'antler', lightCol: 0xffc890, chairRail: true, trim: 0x3a2414, art: 'land', accent: 0x8a1a1a, chair: 0x5a3a1a, curtain: 0x3a4a2a, head: 0x5a3a1a, doorStyle: 'plank', doorTint: 0x6a4a2a, plate: 0x3a2a1a, plateInk: 0xd8c088, nook: 'chairs', open: 5, signBg: 0x1a2414, signInk: 0xd8c088, bedStyle: 'slats', wood: 0x4a2e1a, frame: 0x3a2414 },
  18: { name: 'fumigation', corrWall: 'h_damaskFaded', corrCarpet: 'c_brown', roomWall: 'p_dim', roomCarpet: 'c_brown', light: 'flush', lightCol: 0xffe0c0, lightPow: 0.0, trim: 0xb8b0a0, art: 'land', doorStyle: 'panel', doorTint: 0xb8b0a0, plate: 0x8a8070, nook: 'none', open: 0, people: false, dress: fumigate, signBg: 0x2a2a2a, signInk: 0xd8d8d8, amb: [0x6a7080, 0.1] },
  19: { name: 'club', ceil: 2.9, corrWall: 'h_damaskGold', corrCarpet: 'c_runner', hallFloor: 'h_marble', roomWall: 'p_gold', roomCarpet: 'c_cream', light: 'sconce', lightCol: 0xffd090, metal: 0xc8a050, gilt: true, chairRail: true, trim: 0xf2e8d0, art: 'land', accent: 0x6a1a1a, chair: 0x6a1a1a, curtain: 0x6a1a1a, head: 0xd8c088, doorStyle: 'grand', doorTint: 0x4a2a1a, plate: 0xc8a050, nook: 'console', open: 5, signBg: 0x1a1008, signInk: 0xd8b860, bedStyle: 'wing', wood: 0x3a2010 },
};
export { reno, flood, party, fumigate, sixties };
