// [v70] Maps with more than one floor height (the hospital's basement, the subway's track bed under the platform,
// the packing plant's office up on its stilts). The physics floor is always y = 0, so a higher floor is a solid
// block from 0 up to it, marked `ground` (main.js's nav doesn't count it as a wall and reads its height from
// groundAt). Ground keeps the list of raised rectangles: at(x, z) is the floor height there (0 elsewhere), and
// guest() lifts anyone spawned onto the floor under them (spawn gun, survival, the people who live there).
// Also: walls standing on a raised floor (kit.wall only starts at 0), stairs, and loose props of a map's own.
import * as THREE from '../../vendor/three.module.js';
import { PB, propMaterial, addPropKind, PROP_KINDS } from '../props.js?v=66';

const V3 = THREE.Vector3, PI = Math.PI, HP = PI / 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;

export class Ground {
  constructor() { this.R = []; }
  add(x0, z0, x1, z1, y) { this.R.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), y]); }
  at(x, z) { let y = 0; for (const r of this.R) if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3] && r[4] > y) y = r[4]; return y; }
  // the def's groundAt and placeGuest
  hooks() {
    const at = (x, z) => this.at(x, z);
    return {
      groundAt: at, ledges: true,   // [v71] (people won't walk off an edge: see walkable and buildNav)
      placeGuest: (d, x, z) => { const y = at(x, z); if (!(y > 0.01)) return; for (const p of d.all) { p.pos.y += y; p.prev.y += y; } d.base = y; },
    };
  }
  // a block of floor at height y: solid from 0 up, its top drawn in mat. sides: which edges show ('n' -z, 's' +z,
  // 'w' -x, 'e' +x) in sideMat (a platform edge, a step). o.nav: false = leave it out of groundAt.
  slab(k, x0, z0, x1, z1, y, mat, o = {}) {
    [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)]; [z0, z1] = [Math.min(z0, z1), Math.max(z0, z1)];
    const b = k.solid(x0, 0, z0, x1, y, z1, { shadow: o.shadow ?? true }); b.ground = true;
    if (o.nav !== false) this.add(x0, z0, x1, z1, y);
    if (o.top !== false) k.floor(x0, z0, x1, z1, mat, { y, tint: o.tint, step: o.step ?? 0.6, skip: o.skip });
    const f = { n: 'z', s: 'Z', w: 'x', e: 'X' }, faces = (o.sides ?? '').split('').map(c => f[c]).join('');
    if (faces) k.box(x0, o.sideFrom ?? 0, z0, x1, y, z1, o.sideMat ?? mat, { collide: false, shadow: false, faces, tint: o.sideTint ?? o.tint, step: 0.5 });
    return b;
  }
  // a straight flight from y0 to y1 inside the rectangle, climbing towards dir ('+x', '-x', '+z', '-z'). Returns the steps.
  stairs(k, x0, z0, x1, z1, dir, y0, y1, mat = 'concrete', o = {}) {
    [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)]; [z0, z1] = [Math.min(z0, z1), Math.max(z0, z1)];
    const n = o.n ?? Math.max(1, Math.round((y1 - y0) / 0.18)), rise = (y1 - y0) / n, ax = dir[1] === 'x', sg = dir[0] === '+' ? 1 : -1;
    const a0 = ax ? x0 : z0, a1 = ax ? x1 : z1, run = (a1 - a0) / n, out = [];
    for (let i = 0; i < n; i++) {
      const top = y0 + rise * (i + 1), s0 = sg > 0 ? a0 + run * i : a1 - run * (i + 1), s1 = s0 + run;
      const [bx0, bz0, bx1, bz1] = ax ? [s0, z0, s1, z1] : [x0, s0, x1, s1];
      const b = k.solid(bx0, 0, bz0, bx1, top, bz1, { shadow: o.shadow ?? false }); b.ground = true; this.add(bx0, bz0, bx1, bz1, top);
      // the tread and its riser (the face looking down the stairs)
      const riser = ax ? (sg > 0 ? 'x' : 'X') : (sg > 0 ? 'z' : 'Z');
      k.box(bx0, top - rise, bz0, bx1, top, bz1, mat, { collide: false, shadow: false, faces: 'Y' + riser, tint: o.tint, step: 0.5 });
      if (o.nosing !== false) { const nz = sg > 0 ? s0 : s1; k.det.box('steel', o.nose ?? 0x9a9c98, ax ? 0.03 : x1 - x0, 0.012, ax ? z1 - z0 : 0.03, { x: ax ? nz + sg * 0.015 : (x0 + x1) / 2, y: top - 0.006, z: ax ? (z0 + z1) / 2 : nz + sg * 0.015, b: 0.002 }); }
      out.push({ top, x0: bx0, z0: bz0, x1: bx1, z1: bz1 });
    }
    return out;
  }
}

// A wall standing on a floor at y0 (kit.wall only starts at 0), h tall, from (x0, z0) to (x1, z1) along x or z.
// mat faces +z (+x), matB the other side. doors: [{ at (middle, from the start), w, h, style, tint, open, leaf }] get a
// real hinged door (doors.js) unless leaf is false; windows: [{ at, w, y0, y1 }] (heights above the floor) are left open
// (glass is the map's). Returns the openings in world terms.
export function wallAt(k, x0, z0, x1, z1, y0, h, mat, o = {}) {
  const alongX = Math.abs(z1 - z0) < 1e-6, t = o.t ?? 0.16, c = alongX ? z0 : x0, s0 = alongX ? Math.min(x0, x1) : Math.min(z0, z1), s1 = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
  const start = alongX ? x0 : z0, dir = (alongX ? x1 - x0 : z1 - z0) >= 0 ? 1 : -1, matB = o.matB ?? mat, top = y0 + h;
  const ops = [...(o.doors ?? []).map(d => ({ ...d, door: true })), ...(o.windows ?? []).map(d => ({ ...d, win: true }))]
    .map(d => { const m = start + dir * d.at, w = d.w ?? 0.9; return { ...d, a: m - w / 2, b: m + w / 2 }; }).sort((p, q) => p.a - q.a);
  const piece = (sa, sb, ya, yb, cutA, cutB) => {
    if (sb - sa < 1e-3 || yb - ya < 1e-3) return;
    const caps = (yb < top - 1e-3 ? 'Y' : '') + (ya > y0 + 1e-3 ? 'y' : '') + (o.capTop && yb >= top - 1e-3 ? 'Y' : '');
    const ends = (cutA || o.ends ? (alongX ? 'x' : 'z') : '') + (cutB || o.ends ? (alongX ? 'X' : 'Z') : '');
    const box = (m, f) => { if (!f) return; if (alongX) k.box(sa, ya, c - t / 2, sb, yb, c + t / 2, m, { collide: false, shadow: false, faces: f, tint: o.tint, step: o.step ?? 0.5 }); else k.box(c - t / 2, ya, sa, c + t / 2, yb, sb, m, { collide: false, shadow: false, faces: f, tint: o.tint, step: o.step ?? 0.5 }); };
    if (!o.noA) box(mat, alongX ? 'Z' : 'X'); if (!o.noB) box(matB, alongX ? 'z' : 'x'); box(mat, caps + ends);
    if (alongX) k.solid(sa, ya, c - t / 2, sb, yb, c + t / 2); else k.solid(c - t / 2, ya, sa, c + t / 2, yb, sb);
  };
  let s = s0, cut = false; const out = [];
  for (const d of ops) {
    piece(s, d.a, y0, top, cut, true);
    if (d.door) {
      const dh = d.h ?? 2.1; piece(d.a, d.b, y0 + dh, top, false, false);
      if (d.trim !== false) casingAt(k, d.a, d.b, alongX, c, t, y0, dh, o.trim ?? 0xd8d4cc);
      if (d.leaf !== false) {
        const W = d.b - d.a, base = alongX ? 0 : -HP, P = q => alongX ? [q, c] : [c, q];
        if (W <= 1.25) { const [x, z] = P(d.a + 0.005); k.door({ x, y: y0, z, w: W - 0.012, h: dh - 0.012, base, style: d.style ?? 'flush', tint: d.tint ?? 0xd8d8d0, both: d.both, open: d.open }); }
        else { const [xa, za] = P(d.a + 0.005), [xb, zb] = P(d.b - 0.005), half = W / 2 - 0.008; k.door({ x: xa, y: y0, z: za, w: half, h: dh - 0.012, base, style: d.style ?? 'flush', tint: d.tint ?? 0xd8d8d0, side: 1, both: d.both }); k.door({ x: xb, y: y0, z: zb, w: half, h: dh - 0.012, base: base + PI, style: d.style ?? 'flush', tint: d.tint ?? 0xd8d8d0, side: -1, both: d.both }); }
      }
      out.push({ a: d.a, b: d.b, y0, y1: y0 + dh, door: true });
    } else {
      const wy0 = y0 + (d.y0 ?? 1.0), wy1 = y0 + (d.y1 ?? 2.1);
      piece(d.a, d.b, y0, wy0, false, false); piece(d.a, d.b, wy1, top, false, false);
      out.push({ a: d.a, b: d.b, y0: wy0, y1: wy1, win: true });
    }
    s = d.b; cut = true;
  }
  piece(s, s1, y0, top, cut, false);
  if (o.base) for (const side of o.base) {   // skirting along the bottom (vinyl cove in a hospital)
    const cc = side === 'A' ? c + t / 2 + 0.006 : c - t / 2 - 0.006; let q = s0;
    for (const d of [...ops.filter(p => p.door), { a: s1, b: s1 }]) { if (d.a - q > 0.05) { const m = (q + d.a) / 2, L = d.a - q; k.det.box(o.baseSkin ?? 'plastic', o.baseTint ?? 0x4a4c50, alongX ? L : 0.012, o.baseH ?? 0.1, alongX ? 0.012 : L, { x: alongX ? m : cc, y: y0 + (o.baseH ?? 0.1) / 2, z: alongX ? cc : m, b: 0.002 }); } q = d.b; }
  }
  return out;
}
// a door frame round an opening a..b (both faces)
export function casingAt(k, a, b, alongX, c, t, y0, h, tint, skin = 'paint', w = 0.06) {
  for (const side of [1, -1]) {
    const cc = c + side * (t / 2 + 0.008), at = (s, y, ww, hh) => k.det.box(skin, tint, alongX ? ww : 0.016, hh, alongX ? 0.016 : ww, { x: alongX ? s : cc, y, z: alongX ? cc : s, b: 0.003 });
    at(a - w / 2, y0 + h / 2, w, h); at(b + w / 2, y0 + h / 2, w, h); at((a + b) / 2, y0 + h + w / 2, b - a + w * 2, w);
  }
}

// ------------------------------------------------------------------ building in a thing's own frame
// at(k, x, y, z, ry): detail parts placed in local metres (lx across, ly up, lz forward) of something stood at
// (x, y, z) turned ry; solid() takes local corners and makes the world box round them.
export function at(k, x, y, z, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry), D = k.det, P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const o2 = (lx, ly, lz, o) => { const [px, pz] = P(lx, lz); return { ...o, x: px, y: y + ly, z: pz, ry: (o.ry ?? 0) + ry, ord: 'YXZ' }; };
  return {
    P, k, D,
    box: (sk, t, w, h, d, lx, ly, lz, o = {}) => D.box(sk, t, w, h, d, o2(lx, ly, lz, o)),
    cyl: (sk, t, r, h, lx, ly, lz, o = {}) => D.cyl(sk, t, r, h, o2(lx, ly, lz, o)),
    rod: (sk, t, r, len, lx, ly, lz, o = {}) => D.rod(sk, t, r, len, o2(lx, ly, lz, o)),
    sphere: (sk, t, r, lx, ly, lz, o = {}) => D.sphere(sk, t, r, o2(lx, ly, lz, o)),
    lathe: (sk, t, pts, lx, ly, lz, o = {}) => D.lathe(sk, t, pts, o2(lx, ly, lz, o)),
    torus: (sk, t, R, r, lx, ly, lz, o = {}) => D.torus(sk, t, R, r, o2(lx, ly, lz, o)),
    loft: (sk, t, rings, o = {}) => D.loft(sk, t, rings, o2(0, 0, 0, o)),
    ext: (sk, t, pts, depth, lx, ly, lz, o = {}) => D.ext(sk, t, pts, depth, o2(lx, ly, lz, o)),
    tube: (sk, t, pts, r, o = {}) => D.tube(sk, t, pts.map(([a, b, cc]) => { const [px, pz] = P(a, cc); return [px, y + b, pz]; }), r, o),
    solid: (lx0, ly0, lz0, lx1, ly1, lz1, o) => { const q = [P(lx0, lz0), P(lx1, lz0), P(lx0, lz1), P(lx1, lz1)], xs = q.map(v => v[0]), zs = q.map(v => v[1]); return k.solid(Math.min(...xs), y + ly0, Math.min(...zs), Math.max(...xs), y + ly1, Math.max(...zs), o); },
    lamp: (lx, ly, lz, col, p, R) => { const [px, pz] = P(lx, lz); k.lamp(px, y + ly, pz, col, p, R); },
    halo: (lx, ly, lz, col, size) => { const [px, pz] = P(lx, lz); k.halo(px, y + ly, pz, col, size); },
    pt: (lx, ly, lz) => { const [px, pz] = P(lx, lz); return [px, y + ly, pz]; },
  };
}
// a pleated curtain hanging from a track: from (x0, z0) to (x1, z1) along x or z, top y, bottom y0; folds deep
export function curtain(k, x0, z0, x1, z1, y0, y1, tint = 0x9fb8b4, o = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) return;
  const n = Math.max(2, Math.round(L / (o.pitch ?? 0.16))), dep = o.deep ?? 0.045, th = 0.012, front = [], back = [];
  for (let i = 0; i <= n; i++) { const u = i / n * L, off = (i % 2 ? dep : -dep) * 0.5; front.push([u, off]); back.push([u, off + th]); }
  const pts = [...front, ...back.reverse()].map(([u, v]) => [u, -v]);
  const ang = Math.atan2(-(z1 - z0), x1 - x0);
  k.det.ext('fabric', tint, pts, y1 - y0, { rx: -HP, ry: ang, x: x0, y: (y0 + y1) / 2, z: z0, ord: 'YXZ', bevel: 0.001 });
}

// ------------------------------------------------------------------ loose props of a map's own
// Registered once (the spawn gun's lists are made before any map loads, so these only turn up in their maps).
// build(b, r) models it with a PB like props.js does; it's centred and shaded the same way.
const _m = new THREE.Matrix4(), _e = new THREE.Euler();
export function looseKind(kind, info, build, o = {}) {
  if (PROP_KINDS[kind]) return kind;
  const b = new PB(); build(b);
  const g = b.done();
  if (o.lie) g.applyMatrix4(_m.makeRotationFromEuler(_e.set(...o.lie)));
  g.computeBoundingBox();
  const bb = g.boundingBox.clone(), c = bb.getCenter(new V3()), size = bb.getSize(new V3()), half = size.clone().multiplyScalar(0.5);
  g.translate(-c.x, -c.y, -c.z);
  const P = g.attributes.position, N = g.attributes.normal, Co = g.attributes.color, band = Math.max(0.02, Math.min(0.2, size.y * 0.35));
  for (let i = 0; i < P.count; i++) { const t = clamp((P.getY(i) + half.y) / band); let kk = 0.66 + 0.34 * t * t * (3 - 2 * t); if (N.getY(i) < -0.5) kk *= 0.78; Co.setXYZ(i, Co.getX(i) * kk, Co.getY(i) * kk, Co.getZ(i) * kk); }
  g.computeBoundingBox(); g.computeBoundingSphere();
  addPropKind(kind, { name: info.name, cat: info.cat ?? 'map', loose: true, mass: info.mass ?? 1, hit: info.hit ?? 'blunt' }, { parts: [{ geo: g, mat: propMaterial() }], half, levels: null, cols: null, light: null, tris: P.count / 3 });
  return kind;
}

// a person's look: skin, hair, clothes (adults only; the folk tables pick from these)
export const SKIN = [0xf2cfb0, 0xe8b894, 0xd6a07a, 0xb27a52, 0x8a5a3a, 0x5e3e2a, 0x40281a], HAIR = [0x141210, 0x2a1c12, 0x4a3020, 0x7a5a30, 0xa8884e, 0x8a8a8a, 0x3a1810];
export function look(r, o = {}) {
  const female = o.female ?? r() < 0.45, p = a => a[Math.floor(r() * a.length)];
  return { skin: o.skin ?? p(SKIN), hair: o.hair !== undefined ? o.hair : r() < 0.1 && !female ? null : p(HAIR), shirt: o.shirt ?? p([0x2a3a5a, 0x6a2a2a, 0x3a3a3a, 0x5a6a4a, 0x8a7a5a, 0x1a1a1a, 0x4a6a8a]), pants: o.pants, female, scale: (female ? 0.93 + r() * 0.04 : 0.98 + r() * 0.06) * (o.tall ?? 1), speed: 0.85 + r() * 0.2, ...(o.beard !== undefined ? { beard: o.beard } : {}) };
}
// a hat or cap on someone's head: geo built in the head's own space (prison_folk's guard cap sits at y 0.05..0.15, r 0.125)
let HATMAT = null;
const HATS = {};
export function hat(d, kind, build) {
  if (!d.headMesh) return null;
  HATMAT ??= new THREE.MeshLambertMaterial({ map: propMaterial().map, vertexColors: true });
  if (!HATS[kind]) { const b = new PB(); build(b); HATS[kind] = b.done(); }
  const m = new THREE.Mesh(HATS[kind], HATMAT); m.name = 'hat:' + kind; d.headMesh.add(m);
  return m;
}

// an Atlas filled shelf by shelf, tallest first (call cell() for every picture, then pack())
export function packer(A) {
  const list = [];
  return {
    cell: (name, w, h, fn) => list.push([name, w, h, fn]),
    pack() {
      list.sort((a, b) => b[2] - a[2]); let x = 0, y = 0, rowH = 0;
      for (const [name, w, h, fn] of list) { if (x + w > A.w) { x = 0; y += rowH; rowH = 0; } A.cell(name, x, y, w, h, fn); x += w; rowH = Math.max(rowH, h); }
      if (y + rowH > A.h) console.warn('[v70] atlas overflow', y + rowH, '>', A.h);
      else A.h = Math.min(A.h, Math.ceil((y + rowH) / 128) * 128);   // (no bigger than it needs to be)
      return y + rowH;
    },
  };
}
