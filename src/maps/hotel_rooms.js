// The Aldermere's guest rooms. Every room is laid out in its own frame (Fr): its door wall on z = 0, the window
// wall at z = D, x across; the frame turns and places it on the floor. What's in a room comes from its number
// (seeded): one king or two queens, which side the bathroom is, the headboard, the bedding, whether someone's
// staying (a suitcase open on the rack, the bed slept in, a tray outside) or it's just been made up.
import * as F from './hotel_furn.js?v=66';
import { art, roomPlate } from './hotel_tex.js?v=66';
const PI = Math.PI, HP = PI / 2;
export const rnd = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ------------------------------------------------------------------ a room's frame
// origin (ox, oz), turned rot (a quarter turn's multiple): local (x, z) -> world
export class Fr {
  constructor(ox, oz, rot = 0) { this.ox = ox; this.oz = oz; this.rot = rot; this.c = Math.round(Math.cos(rot)); this.s = Math.round(Math.sin(rot)); }
  p(x, z) { return [this.ox + x * this.c + z * this.s, this.oz - x * this.s + z * this.c]; }
  face(f) {   // a local face ('+x', '-x', '+z', '-z') -> the world's
    const v = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] }[f]; if (!v) return f;
    const wx = v[0] * this.c + v[1] * this.s, wz = -v[0] * this.s + v[1] * this.c;
    return wx > 0.5 ? '+x' : wx < -0.5 ? '-x' : wz > 0.5 ? '+z' : '-z';
  }
  faces(str) { return [...str].map(ch => { if (ch === 'y' || ch === 'Y') return ch; const w = this.face((ch === ch.toUpperCase() ? '+' : '-') + ch.toLowerCase()); return w[0] === '+' ? w[1].toUpperCase() : w[1]; }).join(''); }
  box(k, x0, y0, z0, x1, y1, z1, mat, o = {}) { const a = this.p(x0, z0), b = this.p(x1, z1); k.box(a[0], y0, a[1], b[0], y1, b[1], mat, o.faces ? { ...o, faces: this.faces(o.faces) } : o); }
  solid(k, x0, y0, z0, x1, y1, z1, o = {}) { const a = this.p(x0, z0), b = this.p(x1, z1); return k.solid(a[0], y0, a[1], b[0], y1, b[1], o); }
  floor(k, x0, z0, x1, z1, mat, o = {}) { const a = this.p(x0, z0), b = this.p(x1, z1), sk = (o.skip ?? []).map(r => { const p = this.p(r[0], r[1]), q = this.p(r[2], r[3]); return [p[0], p[1], q[0], q[1]]; }); k.floor(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), mat, { ...o, skip: sk }); }
  ceiling(k, x0, z0, x1, z1, mat, o = {}) { const a = this.p(x0, z0), b = this.p(x1, z1); k.ceiling(a[0], a[1], b[0], b[1], mat, o); }
  // a wall; matIn faces the side the point inP (local) is on
  wall(k, x0, z0, x1, z1, h, matIn, matOut, inP, o = {}) {
    const a = this.p(x0, z0), b = this.p(x1, z1), ip = this.p(inP[0], inP[1]), alongX = Math.abs(a[1] - b[1]) < 1e-6;
    const sideA = alongX ? ip[1] > a[1] : ip[0] > a[0];
    k.wall(a[0], a[1], b[0], b[1], h, sideA ? matIn : matOut, { ...o, matB: sideA ? matOut : matIn, base: o.base === 'in' ? (sideA ? 'A' : 'B') : o.base === 'out' ? (sideA ? 'B' : 'A') : o.base });
  }
  det(k, x, y, z, ry, fn) { const p = this.p(x, z); F.into(k, p[0], y, p[1], this.rot + ry, fn); }
  place(k, kind, x, y, z, ry = 0, o = {}) { const p = this.p(x, z); return k.place(kind, p[0], y, p[1], this.rot + ry, o); }
  lamp(k, x, y, z, col, pw, R) { const p = this.p(x, z); k.lamp(p[0], y, p[1], col, pw, R); }
  halo(k, x, y, z, col, s) { const p = this.p(x, z); k.halo(p[0], y, p[1], col, s); }
  sign(S, cell, x, y, z, face, w, h, glow = 0, tint) { const p = this.p(x, z); S.quad(cell, p[0], y, p[1], this.face(face), w, h, glow, tint); }
  decal(k, kind, x, y, z, face, w, h, rot = 0, a = 1) { const p = this.p(x, z); k.decal(kind, p[0], y, p[1], face === 'floor' || face === 'ceil' ? face : this.face(face), w, h, rot, a); }
  sub(x, z, rot = 0) { const p = this.p(x, z); return new Fr(p[0], p[1], this.rot + rot); }
}

// ------------------------------------------------------------------ one guest room
// fr: frame (door wall at z = 0, window at z = D), W x D; spec: { num, seed, kind ('king'|'twin'|'suite'|'honey'), state,
// T (the floor's theme), door: { x } (where the entry door is, local x), bath: +1 / -1 (which side), ... }
// Returns spots: { sit: [[x, z, yaw]...] (world), stand: ..., bedTop } for the people.
export function guestRoom(ctx, fr, W, D, spec) {
  const { k, S } = ctx, T = spec.T, r = rnd(spec.seed ?? spec.num * 31 + 7), m = spec.bath ?? (r() < 0.5 ? 1 : -1), X = x => x * m, RY = a => a * m;
  const ceil = T.ceil ?? ctx.ceil ?? 2.75, BW = Math.min(1.95, W * 0.46), BD = 2.45, xb = W / 2 - BW, out = { sit: [], stand: [], lie: [] };
  const wallM = spec.wall ?? T.roomWall, carpetM = spec.carpet ?? T.roomCarpet, tileM = T.bathTile ?? 'h_bathtile', ceilM = T.roomCeil ?? 'h_ceil';
  const wd = T.wood ?? 0x5a3a24, quilt = spec.quilt ?? (r() < 0.6 ? 0xf0ece2 : T.quilt ?? 0xe8e0d0), runner = T.accent ?? 0x6a2430, state = spec.state ?? (r() < 0.45 ? 'made' : r() < 0.7 ? 'lived' : 'messy');
  // floor, ceiling, the bathroom's tile
  const bx0 = Math.min(X(xb), X(W / 2)), bx1 = Math.max(X(xb), X(W / 2));
  fr.floor(k, -W / 2, 0, W / 2, D, carpetM, { skip: [[bx0, 0, bx1, BD]] });
  fr.floor(k, bx0, 0, bx1, BD, tileM);
  fr.ceiling(k, -W / 2 - 0.09, -0.05, W / 2 + 0.09, D + 0.08, ceilM, { y: ceil });   // (tucked into the walls: no crack to the sky at the edges)
  // the bathroom's walls (its door gets a real door: doors.js)
  fr.wall(k, X(xb), 0, X(xb), BD, ceil, T.bathWall ?? 'h_bathtile', wallM, [X(xb + 0.5), 1], { t: 0.12, doors: [{ at: BD - 0.62, w: 0.76, h: 2.05 }], base: 'out' });
  fr.wall(k, X(xb), BD, X(W / 2), BD, ceil, T.bathWall ?? 'h_bathtile', wallM, [X(xb + 0.5), 1], { t: 0.12, base: 'out' });
  // ---- the bathroom
  const bcx = X((xb + W / 2) / 2);
  fr.det(k, bcx, 0, 0.08, 0, b => F.tub(b, BW - 0.08, { drawn: state !== 'made' && r() < 0.5 }));
  fr.solid(k, bcx - (BW - 0.1) / 2, 0, 0.08, bcx + (BW - 0.1) / 2, 0.55, 0.85, { shadow: false });
  fr.det(k, X(W / 2 - 0.32), 0, 1.4, RY(-HP), b => F.toilet(b));
  fr.det(k, X(xb + 0.62), 0, BD - 0.34, PI, b => F.vanity(b, 0.95, { wood: wd }));
  fr.solid(k, X(xb + 0.12), 0, BD - 0.62, X(xb + 1.12), 0.86, BD - 0.06, { shadow: false });
  fr.det(k, X(W / 2 - 0.02), 0, 1.0, RY(-HP), b => F.towelRail(b));
  fr.lamp(k, X(xb + BW / 2), ceil - 0.15, BD / 2 + 0.2, 0xfff0dc, 1.1, 3.0);
  fr.det(k, X(xb + BW / 2), ceil, BD / 2 + 0.2, 0, b => b.cyl('plain', 0xfff6e8, 0.1, 0.02, { y: -0.02, glow: 2.6 }));
  // ---- the entry: closet, the light switch, the fire-escape plan on the back of the door
  const wx = -W / 2 + 0.31;
  fr.det(k, X(wx), 0, 0.95, RY(HP), b => F.wardrobe(b, 1.2, { wood: wd }));
  fr.solid(k, X(wx - 0.3), 0, 0.35, X(wx + 0.3), 2.2, 1.55, { shadow: true });
  fr.lamp(k, X(-0.4), ceil - 0.12, 1.3, 0xffe8c8, 0.9, 3.4);
  fr.det(k, X(-0.4), ceil, 1.3, 0, b => b.cyl('chrome', 0xe8e8e8, 0.07, 0.015, { y: -0.015 }) && b.cyl('plain', 0xfff4e0, 0.05, 0.005, { y: -0.018, glow: 2.4 }));
  // ---- the bedroom
  const bedX = -W / 2 + 0.06, twin = spec.kind === 'twin', style = spec.style ?? T.bedStyle ?? (r() < 0.5 ? 'padded' : 'slats'), made = state === 'made';
  const beds = twin ? [3.55 + 0.35, 6.0 + 0.35] : [4.95];
  const bw = twin ? 1.45 : spec.kind === 'honey' ? 2.0 : 1.9, bl = 2.05;
  for (const bz of beds) {
    fr.det(k, X(bedX), 0, bz, RY(HP), b => F.bed(b, bw, bl, { quilt, runner, style, made: made || r() < 0.4, head: T.head ?? 0x6a5a4a, frame: wd, cushion: T.accent ?? 0x8a3a3a, r }));
    fr.solid(k, X(bedX), 0, bz - bw / 2, X(bedX + bl), 0.62, bz + bw / 2, { shadow: true });
    out.sit.push([...fr.p(X(bedX + bl - 0.25), bz), fr.rot + RY(HP)]); out.lie.push([...fr.p(X(bedX + 1.0), bz), fr.rot + RY(HP)]);
  }
  const nsZ = twin ? [(beds[0] + beds[1]) / 2, beds[1] + bw / 2 + 0.35] : [beds[0] - bw / 2 - 0.32, beds[0] + bw / 2 + 0.32];
  nsZ.forEach((z, i) => { fr.det(k, X(-W / 2 + 0.28), 0, z, RY(HP), b => F.nightstand(b, { wood: wd, phone: i === 0, clock: i === 1, on: !spec.dark, shade: T.shade })); fr.lamp(k, X(-W / 2 + 0.3), 1.0, z, 0xffd8a0, spec.dark ? 0 : 0.55, 3.2); });
  // art over the bed
  const ak = T.art ?? 'land', ac = art(S, spec.num * 7 + 3, ak, 192, 128);
  fr.sign(S, ac, X(-W / 2 + 0.035), 1.55, twin ? (beds[0] + beds[1]) / 2 : beds[0], m > 0 ? '+x' : '-x', 0.9, 0.6);
  fr.det(k, X(-W / 2 + 0.02), 1.55, twin ? (beds[0] + beds[1]) / 2 : beds[0], RY(HP), b => F.frame(b, 0.9, 0.6, { col: T.frame ?? 0x2a1e14, gilt: T.gilt }));
  // dresser + TV opposite the bed, the minibar in it
  const dz = twin ? 5.0 : 4.95, tvOn = spec.tv ?? (state !== 'made' && r() < 0.35);
  fr.det(k, X(W / 2 - 0.27), 0, dz, RY(-HP), b => F.dresser(b, 1.6, { wood: wd, on: tvOn, kettle: true }));
  fr.solid(k, X(W / 2 - 0.52), 0, dz - 0.8, X(W / 2 - 0.02), 0.78, dz + 0.8, { shadow: true });
  if (tvOn) fr.lamp(k, X(W / 2 - 0.6), 1.2, dz, 0x6a8ac8, 0.35, 3);
  // desk at the window, its chair a real one you can pick up
  const deskZ = D - 1.05;
  fr.det(k, X(W / 2 - 0.3), 0, deskZ, RY(-HP), b => F.desk(b, 1.15, { wood: wd, on: !spec.dark, laptop: state !== 'made' && r() < 0.4 }));
  fr.solid(k, X(W / 2 - 0.58), 0, deskZ - 0.58, X(W / 2 - 0.02), 0.77, deskZ + 0.58, { shadow: true });
  fr.lamp(k, X(W / 2 - 0.35), 1.15, deskZ - 0.4, 0xffd8a0, spec.dark ? 0 : 0.45, 2.6);
  fr.place(k, 'chair', X(W / 2 - 0.95), 0, deskZ - 0.1, RY(HP) + (r() - 0.5) * 0.5);
  // the armchair in the corner by the window, a floor lamp
  if (W > 3.6) { fr.det(k, X(-W / 2 + 0.6), 0, D - 0.75, RY(PI * 0.75), b => F.armchair(b, { col: T.chair ?? 0x7a6a50 })); fr.solid(k, X(-W / 2 + 0.2), 0, D - 1.15, X(-W / 2 + 1.0), 0.6, D - 0.35, { shadow: false }); out.sit.push([...fr.p(X(-W / 2 + 0.62), D - 0.78), fr.rot + RY(PI * 0.75)]); }
  // the window's curtains (the window itself is the floor's: the outside wall)
  fr.det(k, 0, 0, D - 0.12, PI, b => F.curtains(b, Math.min(W - 1.0, 2.6), 2.5, { col: T.curtain ?? 0x8a6a4a, shut: spec.shut }));
  // ---- someone's staying: luggage, clothes, a tray, the bed slept in
  if (state !== 'made') {
    fr.det(k, X(W / 2 - 0.4), 0, 3.0, RY(-HP), b => F.luggage(b, { open: r() < 0.6, col: [0x1a2a3a, 0x5a2a1a, 0x2a2a2a, 0x3a4a2a][Math.floor(r() * 4)] }));
    if (r() < 0.6) fr.det(k, X(-0.2), 0, 1.6, r() * 3, b => F.suitcase(b, { col: [0x6a1a1a, 0x1a1a1a, 0x2a3a5a][Math.floor(r() * 3)] }));
    if (r() < 0.5) fr.det(k, X(bedX + 1.6), 0.62, beds[0] + 0.3, r() * 3, b => F.serviceTray(b));
    for (let i = 0; i < 3; i++) if (r() < 0.6) fr.place(k, ['book', 'magazine', 'bottle', 'soda', 'mug'][Math.floor(r() * 5)], X(W / 2 - 0.35), 0.78, deskZ + (r() - 0.5) * 0.8, r() * 3);
    if (state === 'messy') { fr.det(k, X(0.6), 0, 5.4, 0, b => F.mess(b, 8, 1.2, r)); fr.place(k, 'trashbag', X(-0.6), 0, 2.0, r() * 3); }
  }
  fr.place(k, 'trashcan', X(W / 2 - 0.3), 0, deskZ + 0.75, 0);
  // ---- lights in the room: a ceiling light by the door, the lamps above, and the city through the window
  fr.lamp(k, 0, 1.6, D - 0.5, 0x7088c0, 0.45, 4.2);
  out.stand.push([...fr.p(X(0.8), twin ? 5.2 : 6.6), fr.rot + RY(-HP)]);
  return out;
}
// the door into a room, its number on the wall beside it (and its peephole and lock)
export function roomDoor(ctx, x, z, alongX, side, num, o = {}) {
  const { S, T } = ctx, w = 0.92, h = 2.1;
  // the hinge at one end of the opening; locked doors can't be swung (max ~ 0)
  const spec = alongX ? { x: x - w / 2 + 0.005, z, w: w - 0.012, h, base: 0, style: T.doorStyle ?? 'panel', tint: T.doorTint ?? 0xffffff } : { x, z: z - w / 2 + 0.005, w: w - 0.012, h, base: -HP, style: T.doorStyle ?? 'panel', tint: T.doorTint ?? 0xffffff };
  if (o.locked) spec.max = 0.0005;
  ctx.k.door(spec);
  if (num != null) {
    const c = roomPlate(S, num, T), px = alongX ? x + (w / 2 + 0.22) * (o.plateSide ?? 1) : x, pz = alongX ? z : z + (w / 2 + 0.22) * (o.plateSide ?? 1);
    const f = alongX ? (side > 0 ? '+z' : '-z') : (side > 0 ? '+x' : '-x'), off = 0.105 * side;
    S.quad(c, px + (alongX ? 0 : off), 1.5, pz + (alongX ? off : 0), f, 0.18, 0.09);
  }
}
