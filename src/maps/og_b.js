// Shared pieces for the remastered OG outdoor maps (backyard, backyard at night, town, yard).
// Ground, trees, walls with real openings, roofs, decks, a painted sky that follows your head,
// chain-link fencing, painted signs and fireflies. All drawn in code here: no outside assets.
// Everything static goes into the map kit's baked buckets; the few extra meshes (sky, chain-link,
// signs, fireflies) are one draw call each and are lit from the kit's bake after k.finish().
import * as THREE from '../../vendor/three.module.js';
import { noise2, fbm, rng } from '../props.js?v=66';
import { leafSpec } from '../doors.js?v=66';

export const PI = Math.PI, TAU = PI * 2, HP = PI / 2;
export const arr = (k, n, a, b) => Array.from({ length: n }, () => k.rand(a, b));
export const tintMul = (t, f) => [t[0] * f, t[1] * f, t[2] * f];
export const inR = (r, x, z, p = 0) => x > r[0] - p && x < r[2] + p && z > r[1] - p && z < r[3] + p;
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const hexLin = h => [lin(h >> 16 & 255), lin(h >> 8 & 255), lin(h & 255)];

// ------------------------------------------------------------------ geometry straight into the kit's buckets
// a surface of revolution in a world-texture bucket; prof: [[r, y, droop?], ...]
export function revolve(k, mat, cx, cy, cz, prof, seg, tint, o = {}) {
  const B = k.bucket(mat), rot = o.rot ?? 0, jit = o.jit, dro = o.dro, sx = o.sx ?? 1, sz = o.sz ?? 1, m = o.m ?? 1.5, lx = o.lean?.[0] ?? 0, lz = o.lean?.[1] ?? 0;
  let vacc = 0;
  for (let i = 0; i + 1 < prof.length; i++) {
    const [ra, ya, da = 0] = prof[i], [rb, yb, db = 0] = prof[i + 1], dr = rb - ra, dy = yb - ya, l = Math.hypot(dr, dy);
    if (l < 1e-6) continue;
    const nr = dy / l, ny = -dr / l, base = B.n;
    for (const [r, y, d, v] of [[ra, ya, da, vacc], [rb, yb, db, vacc + l]])
      for (let j = 0; j <= seg; j++) {
        const a = rot + j / seg * TAU, ca = Math.cos(a), sa = Math.sin(a), rr = r * (jit ? jit[j % seg] : 1), yy = y - d * (dro ? dro[j % seg] : 1);
        B.v(cx + ca * rr * sx + lx * yy, cy + yy, cz + sa * rr * sz + lz * yy, ca * nr, ny, sa * nr, (j / seg) * Math.max(0.6, r) * 6.28 / m, v / m, tint);
      }
    vacc += l;
    for (let j = 0; j < seg; j++) {
      const a0 = base + j, a1 = a0 + 1, b0 = base + seg + 1 + j, b1 = b0 + 1;
      if (ra > 1e-6) B.I.push(a0, b0, a1);
      if (rb > 1e-6) B.I.push(a1, b0, b1);
    }
  }
}
// a flat quad in a world-texture bucket, corners in order, facing n
export function quad(k, mat, p, n, tint, m = 1.5) {
  const B = k.bucket(mat), base = B.n;
  for (const q of p) B.v(q[0], q[1], q[2], n[0], n[1], n[2], (Math.abs(n[0]) > 0.7 ? q[2] : q[0]) / m, (Math.abs(n[1]) > 0.7 ? q[2] : q[1]) / m, tint);
  const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
  const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0) B.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  else B.I.push(base, base + 2, base + 1, base, base + 3, base + 2);
}
// a ribbon of ground along a polyline with ragged edges
export function ribbon(k, mat, pts, w, tint, y, o = {}) {
  const P = [];
  for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (o.step ?? 0.5))); for (let j = 0; j < n; j++) P.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); }
  P.push(pts[pts.length - 1]);
  const jl = P.map(() => k.rand(o.j0 ?? 0.82, o.j1 ?? 1.12)), jr = P.map(() => k.rand(o.j0 ?? 0.82, o.j1 ?? 1.12)), sm = a => a.map((v, i) => (v * 2 + (a[i - 1] ?? v) + (a[i + 1] ?? v)) / 4);
  const L = sm(jl), Rr = sm(jr), B = k.bucket(mat), m = o.m ?? 1.5, base = B.n;
  P.forEach(([x, z], i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
    for (const [f, ww] of [[1, w / 2 * L[i]], [0, 0], [-1, w / 2 * Rr[i]]]) { const px = x + nx * ww * f, pz = z + nz * ww * f; B.v(px, y, pz, 0, 1, 0, px / m, -pz / m, tint); }
  });
  for (let i = 0; i + 1 < P.length; i++) for (let c = 0; c < 2; c++) {
    const a = base + i * 3 + c, b = a + 1, d = a + 3, e = a + 4;
    const ax = B.P[a * 3], az = B.P[a * 3 + 2], bx = B.P[b * 3], bz = B.P[b * 3 + 2], dxx = B.P[d * 3], dzz = B.P[d * 3 + 2];
    const up = (bz - az) * (dxx - ax) - (bx - ax) * (dzz - az) > 0;
    if (up) B.I.push(a, b, d, b, e, d); else B.I.push(a, d, b, b, d, e);
  }
}
// a soft-edged patch of ground (a worn spot, a puddle of dirt): a disc with a ragged rim
export function patch(k, mat, cx, cz, r, tint, y = 0.004, o = {}) {
  // a smooth wobbly outline (a few low waves, not per-vertex noise, which reads as a star)
  const n = o.seg ?? 24, j0 = o.j0 ?? 0.78, j1 = o.j1 ?? 1.18, ph = [k.rand(0, TAU), k.rand(0, TAU), k.rand(0, TAU)];
  const jit = Array.from({ length: n }, (_, i) => { const a = i / n * TAU, w = Math.sin(a * 2 + ph[0]) * 0.5 + Math.sin(a * 3 + ph[1]) * 0.3 + Math.sin(a * 5 + ph[2]) * 0.2; return j0 + (j1 - j0) * (w * 0.5 + 0.5); });
  revolve(k, mat, cx, y, cz, [[r, 0], [r * 0.66, 0], [r * 0.33, 0], [0, 0]], n, tint, { jit, sx: o.sx ?? 1, sz: o.sz ?? 1, rot: k.rand(0, TAU) });
}
// ground: rows of runs over a rectangle; fn(x, z) -> [mat, tint] or null (left open)
export function ground(k, x0, z0, x1, z1, cs, fn) {
  for (let z = z0; z < z1 - 1e-6; z += cs) {
    let run = null;
    const flush = xe => { if (run) { k.rect(run.m, [run.x, 0, z], [xe - run.x, 0, 0], [0, 0, cs], [0, 1, 0], (x, y, zz) => [x, -zz], { step: cs, tint: run.t }); run = null; } };
    for (let x = x0; x < x1 - 1e-6; x += cs) {
      const g = fn(x + cs / 2, z + cs / 2), key = g ? g[0] + g[1].join() : null;
      if (run && run.key === key) continue;
      flush(x); if (g) run = { key, m: g[0], t: g[1], x };
    }
    flush(x1);
  }
}

// ------------------------------------------------------------------ growing things
export const LEAF = [0.62, 0.74, 0.42], LEAF2 = [0.52, 0.66, 0.36], CONIFER = [0.42, 0.56, 0.42], SHRUB = [0.5, 0.62, 0.38], DRY = [0.72, 0.66, 0.42];
export function trunk(k, x, z, rb, Ht, o = {}) {
  const t = tintMul(o.bark ?? [0.66, 0.62, 0.58], 0.85 + k.rand() * 0.25);
  revolve(k, 'paneling', x, 0, z, [[rb * 1.45, -0.06], [rb * 1.05, 0.5], [rb, 1.6], [rb * 0.68, Ht * 0.5], [0.025, Ht]], o.seg ?? 6, t, { rot: k.rand() * TAU, lean: o.lean, m: 1.22 });
}
// a garden tree: trunk, a few limbs, a crown of lumpy blobs. s scales it.
export function broadleaf(k, x, z, s, o = {}) {
  const r = () => k.rand(), Ht = (o.h ?? 6.5 + r() * 3) * s, rb = (0.2 + r() * 0.08) * (0.7 + 0.3 * s);
  const lean = [(r() - 0.5) * 0.06, (r() - 0.5) * 0.06], bark = 0x7a6c60, lo = !!o.lo;
  trunk(k, x, z, rb, Ht * 0.85, { lean: [lean[0] * -2, lean[1] * 2], seg: lo ? 5 : 6 });
  const blobs = lo ? 4 : 6 + (r() * 3 | 0), cy = Ht * 0.68, tint = tintMul(o.leaf ?? LEAF, 0.8 + r() * 0.3), CR = 2.0 * s * (o.wide ?? 1), seg = lo ? 5 : 7;
  for (let i = 0; i < blobs; i++) {
    const a = r() * TAU, d = i === 0 ? 0 : CR * (0.45 + r() * 0.5), rr = 1.05 * s * (0.75 + r() * 0.45) * (o.wide ?? 1);
    const bx = x + Math.cos(a) * d + lean[0] * cy * -2, by = cy + (i === 0 ? 0.8 : (r() * 2 - 0.7) * 1.1) * s, bz = z + Math.sin(a) * d + lean[1] * cy * 2;
    revolve(k, 'grass', bx, by, bz, [[0.05, -rr * 0.6], [rr * 0.85, -rr * 0.4, 0.2], [rr, 0.05], [rr * 0.7, rr * 0.55], [0, rr * 0.75]], seg, tintMul(tint, 0.8 + r() * 0.3), { jit: arr(k, seg, 0.65, 1.3), dro: arr(k, seg, -1, 1.5), rot: r() * TAU });
    if (!lo && i > 0 && i < 3) k.det.tube('bark', bark, [[x + lean[0] * -2 * Ht * 0.42, Ht * 0.42, z + lean[1] * 2 * Ht * 0.42], [(x + bx) / 2, (Ht * 0.42 + by) / 2 + 0.2, (z + bz) / 2], [bx, by - rr * 0.3, bz]], rb * 0.35, { seg: 4, n: 3 });
  }
  if (o.solid !== false) { k.solid(x - rb, 0, z - rb, x + rb, Math.min(Ht * 0.6, 5), z + rb); k.shade(x - 1.6 * s, cy - 0.8 * s, z - 1.6 * s, x + 1.6 * s, cy + 1.3 * s, z + 1.6 * s); }
  else if (o.shade) k.shade(x - 1.6 * s, cy - 0.8 * s, z - 1.6 * s, x + 1.6 * s, cy + 1.3 * s, z + 1.6 * s);
  return { cy, Ht };
}
export function conifer(k, x, z, s, o = {}) {
  const r = () => k.rand(), Ht = (7 + r() * 4) * s, rb = 0.17 * (0.65 + 0.45 * s), n = o.lo ? 3 : 5, seg = o.lo ? 5 : 6;
  if (!o.lo) trunk(k, x, z, rb, Ht, { seg: 5 });
  const base = Math.max(1.2, Ht * 0.15), top = Ht + 0.35, R0 = (1.5 + r() * 0.6) * (0.7 + 0.3 * s), tint = tintMul(o.leaf ?? CONIFER, 0.82 + r() * 0.3);
  for (let t = 0; t < n; t++) {
    const f = t / (n - 1), y0 = base + (top - base) * f * 0.82, R = R0 * (1 - f * 0.78) * (0.9 + r() * 0.2), th = Math.min(top - y0, (top - base) / n * 2.3);
    revolve(k, 'grass', x, 0, z, [[0.08, y0 + 0.45], [R, y0, 0.45], [0, y0 + th]], seg, tintMul(tint, 0.9 + f * 0.2), { jit: arr(k, seg, 0.72, 1.22), dro: arr(k, seg, 0, 1), rot: r() * TAU });
  }
  if (o.solid !== false) { k.solid(x - rb, 0, z - rb, x + rb, Math.min(Ht * 0.7, 6), z + rb); k.shade(x - R0 * 0.5, base + 0.2, z - R0 * 0.5, x + R0 * 0.5, Ht * 0.6, z + R0 * 0.5); }
  else if (o.shade) k.shade(x - R0 * 0.5, base + 0.2, z - R0 * 0.5, x + R0 * 0.5, Ht * 0.6, z + R0 * 0.5);
}
export function shrub(k, x, z, s, tint = SHRUB, o = {}) {
  const r = () => k.rand(), rr = (0.32 + r() * 0.35) * s, n = r() < 0.45 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const ox = i ? (r() - 0.5) * rr * 1.6 : 0, oz = i ? (r() - 0.5) * rr * 1.6 : 0, q = i ? 0.7 : 1;
    revolve(k, 'grass', x + ox, o.y ?? 0, z + oz, [[rr * q, -0.04], [rr * q * 0.85, rr * q * 0.42, 0.12], [0, rr * q * 0.72]], 7, tintMul(tint, 0.7 + r() * 0.4), { jit: arr(k, 7, 0.6, 1.3), dro: arr(k, 7, -1, 1), rot: r() * TAU, sx: 0.8 + r() * 0.5, sz: 0.8 + r() * 0.5 });
  }
  if (o.solid) k.solid(x - rr * 0.7, 0, z - rr * 0.7, x + rr * 0.7, rr * 0.7, z + rr * 0.7, { shadow: false });
}
// a clipped hedge along a line (boxy, lumpy top), solid
export function hedge(k, x0, z0, x1, z1, h, w, tint = SHRUB) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 0.9)), dx = (x1 - x0) / n, dz = (z1 - z0) / n;
  for (let i = 0; i < n; i++) {
    const cx = x0 + dx * (i + 0.5), cz = z0 + dz * (i + 0.5), rr = Math.max(w, Math.hypot(dx, dz)) * 0.62;
    revolve(k, 'grass', cx, 0, cz, [[rr * 0.9, -0.03], [rr, h * 0.45], [rr * 0.92, h * 0.85, 0.05], [rr * 0.5, h], [0, h * 1.02]], 7, tintMul(tint, 0.78 + k.rand() * 0.3), { jit: arr(k, 7, 0.85, 1.12), dro: arr(k, 7, -0.6, 1), rot: k.rand() * TAU, sx: Math.abs(dx) > Math.abs(dz) ? 1 : w / (rr * 1.6), sz: Math.abs(dz) > Math.abs(dx) ? 1 : w / (rr * 1.6) });
  }
  k.solid(Math.min(x0, x1) - (Math.abs(dz) > Math.abs(dx) ? w / 2 : 0), 0, Math.min(z0, z1) - (Math.abs(dx) >= Math.abs(dz) ? w / 2 : 0), Math.max(x0, x1) + (Math.abs(dz) > Math.abs(dx) ? w / 2 : 0), h, Math.max(z0, z1) + (Math.abs(dx) >= Math.abs(dz) ? w / 2 : 0));
}
// grass tufts and weeds (thin cones), no collision
export function tuft(k, x, z, s = 1, tint = [0.62, 0.72, 0.4], y = 0) {
  const n = 3 + (k.rand() * 3 | 0);
  for (let i = 0; i < n; i++) {
    const a = k.rand(0, TAU), d = k.rand(0, 0.06) * s, hh = k.rand(0.12, 0.32) * s, l = k.rand(0.05, 0.25);
    revolve(k, 'grass', x + Math.cos(a) * d, y, z + Math.sin(a) * d, [[0.025 * s, 0], [0, hh]], 3, tintMul(tint, k.rand(0.75, 1.15)), { lean: [Math.cos(a) * l, Math.sin(a) * l], rot: a });
  }
}
export function rock(k, x, z, s, solid = false, tint) {
  const r = () => k.rand(), rr = s * (0.6 + r() * 0.5);
  k.det.sphere('stone', tint ?? [0x8a8882, 0x7a7670, 0x9a968c][r() * 3 | 0], rr, { x, y: rr * 0.15, z, sx: 1 + r() * 0.5, sy: 0.55 + r() * 0.3, sz: 0.9 + r() * 0.4, ry: r() * TAU, ws: 7, hs: 5 });
  if (solid && rr > 0.3) k.solid(x - rr * 0.8, 0, z - rr * 0.8, x + rr * 0.8, rr * 0.7, z + rr * 0.8);
}

// ------------------------------------------------------------------ walls with real openings
// A wall from (x0, z0) to (x1, z1) along x or z, thickness t. Side A faces +z (or +x), side B the
// other way. opens: [{ p (world position of the middle along the wall), w, y0, y1 }] (y0 = 0: a door).
// h: a number, or a function of the position along the wall for broken tops (cut into columns).
// o.swapA / o.swapB turn the texture a quarter (wood paneling becomes lap siding).
export function owall(k, x0, z0, x1, z1, h, matA, matB = matA, o = {}) {
  const alongX = Math.abs(z1 - z0) < 1e-6, t = o.t ?? 0.2, c = alongX ? z0 : x0, s0 = alongX ? Math.min(x0, x1) : Math.min(z0, z1), s1 = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
  const P = (s, y, cc) => alongX ? [s, y, cc] : [cc, y, s];
  const ca = c + t / 2, cb = c - t / 2, tA = o.tintA ?? 1, tB = o.tintB ?? 1, capM = o.cap ?? matA;
  const uvA = alongX ? (o.swapA ? (x, y) => [y, x] : (x, y) => [x, y]) : (o.swapA ? (x, y, z) => [y, -z] : (x, y, z) => [-z, y]);
  const uvB = alongX ? (o.swapB ? (x, y) => [y, -x] : (x, y) => [-x, y]) : (o.swapB ? (x, y, z) => [y, z] : (x, y, z) => [z, y]);
  const nA = alongX ? [0, 0, 1] : [1, 0, 0], nB = alongX ? [0, 0, -1] : [-1, 0, 0], T = alongX ? [0, 0, -t] : [-t, 0, 0];
  const capU = alongX ? (x, y, z) => [x, z] : (x, y, z) => [z, x], sideU = (x, y, z) => [alongX ? z : x, y];
  const piece = (sa, sb, ya, yb, capTop, capBot, endA, endB, solid = true) => {
    if (sb - sa < 1e-4 || yb - ya < 1e-4) return;
    const S = alongX ? [sb - sa, 0, 0] : [0, 0, sb - sa], Y = [0, yb - ya, 0];
    if (!o.noA) k.rect(matA, P(sa, ya, ca), S, Y, nA, uvA, { tint: tA });
    if (!o.noB) k.rect(matB, P(sa, ya, cb), S, Y, nB, uvB, { tint: tB });
    if (capTop) k.rect(capM, P(sa, yb, ca), S, T, [0, 1, 0], capU, { step: 0.4, tint: o.capTint ?? tA });
    if (capBot) k.rect(capM, P(sa, ya, ca), S, T, [0, -1, 0], capU, { step: 0.4, tint: o.capTint ?? tA });
    if (endA) k.rect(capM, P(sa, ya, ca), T, Y, alongX ? [-1, 0, 0] : [0, 0, -1], sideU, { step: 0.4, tint: o.capTint ?? tA });
    if (endB) k.rect(capM, P(sb, ya, ca), T, Y, alongX ? [1, 0, 0] : [0, 0, 1], sideU, { step: 0.4, tint: o.capTint ?? tA });
    if (solid) { const lo = P(sa, ya, cb), hi = P(sb, yb, ca); k.solid(lo[0], lo[1], lo[2], hi[0], hi[1], hi[2], { shadow: o.shadow !== false }); }
  };
  const H = typeof h === 'function' ? h : () => h, broken = typeof h === 'function', top = o.roofed ? 1e9 : 0;
  const ops = (o.opens ?? []).map(q => ({ ...q, a: q.p - (q.w ?? 0.9) / 2, b: q.p + (q.w ?? 0.9) / 2, y0: q.y0 ?? 0, y1: q.y1 ?? 2.05 })).sort((p, q) => p.a - q.a);
  // full-height spans between the openings (cut into columns where the top is broken)
  const span = (sa, sb, firstEnd, lastEnd) => {
    if (sb - sa < 1e-4) return;
    if (!broken) { const hh = H((sa + sb) / 2); piece(sa, sb, 0, hh, hh < top, false, firstEnd, lastEnd); return; }
    const n = Math.max(1, Math.round((sb - sa) / (o.col ?? 0.7)));
    let prev = null;
    for (let i = 0; i < n; i++) {
      const a = sa + (sb - sa) * i / n, b = sa + (sb - sa) * (i + 1) / n, hh = H((a + b) / 2);
      piece(a, b, 0, hh, true, false, i === 0 && firstEnd, i === n - 1 && lastEnd);
      // the step between this column and the last
      if (prev !== null && Math.abs(prev - hh) > 0.01) { const lo2 = Math.min(prev, hh), hi2 = Math.max(prev, hh); k.rect(capM, P(a, lo2, ca), T, [0, hi2 - lo2, 0], prev > hh ? (alongX ? [1, 0, 0] : [0, 0, 1]) : (alongX ? [-1, 0, 0] : [0, 0, -1]), sideU, { step: 0.4, tint: o.capTint ?? tA }); }
      prev = hh;
    }
  };
  let s = s0, first = !!o.ends;
  for (const d of ops) {
    span(s, d.a, first, true);
    const hh = H(d.p);
    piece(d.a, d.b, 0, d.y0, true, false, false, false);
    piece(d.a, d.b, d.y1, Math.max(d.y1, hh), hh < top, true, false, false);
    s = d.b; first = true;
  }
  span(s, s1, first, !!o.ends);
  return { alongX, c, t, P };
}
// a window or door frame laid round an opening in an owall (trim on both faces)
export function frame(k, W, d, tint = 0xe8e4dc, skin = 'paint', th = 0.07) {
  const m = d.p, a = d.p - d.w / 2, b = d.p + d.w / 2, y0 = d.y0 ?? 0, y1 = d.y1 ?? 2.05, A = W.alongX;
  for (const side of [1, -1]) {
    const cc = W.c + side * (W.t / 2 + 0.012), at = (s, y, w, hh) => k.det.box(skin, tint, A ? w : 0.025, hh, A ? 0.025 : w, { x: A ? s : cc, y, z: A ? cc : s, b: 0.004 });
    at(a - th / 2, (y0 + y1) / 2 + th / 4, th, y1 - y0 + th / 2); at(b + th / 2, (y0 + y1) / 2 + th / 4, th, y1 - y0 + th / 2); at(m, y1 + th / 2, d.w + th * 2, th);
    if (y0 > 0) at(m, y0 - th / 3, d.w + th * 2.4, th * 0.7);
  }
}
// glass in an opening: whole (a pane), or broken (jagged shards round the frame)
export function glass(k, W, d, tint = 0x8a9aa8, o = {}) {
  const y0 = d.y0 ?? 0, y1 = d.y1 ?? 2.05, A = W.alongX, cc = W.c + (o.off ?? 0);
  if (!o.broken) { k.det.box('glass', tint, A ? d.w - 0.02 : 0.012, y1 - y0 - 0.02, A ? 0.012 : d.w - 0.02, { x: A ? d.p : cc, y: (y0 + y1) / 2, z: A ? cc : d.p, b: 0, glow: o.glow ?? 0 }); return; }
  const w = d.w, hh = y1 - y0, n = 5 + (k.rand() * 4 | 0);
  for (let i = 0; i < n; i++) {
    // a shard hanging from one edge of the frame
    const edge = k.rand() < 0.45 ? 'top' : k.rand() < 0.5 ? 'bot' : k.rand() < 0.5 ? 'l' : 'r', L = k.rand(0.12, 0.45), wd = k.rand(0.1, 0.32);
    const u = k.rand(-0.5, 0.5) * (edge === 'top' || edge === 'bot' ? w - wd : hh - wd);
    let pts, cx = d.p, cy = (y0 + y1) / 2;
    if (edge === 'top') { pts = [[-wd / 2, 0], [wd / 2, 0], [k.rand(-0.05, 0.05), -L]]; cx += u; cy = y1 - 0.01; }
    else if (edge === 'bot') { pts = [[-wd / 2, 0], [k.rand(-0.05, 0.05), L * 0.7], [wd / 2, 0]]; cx += u; cy = y0 + 0.01; }
    else if (edge === 'l') { pts = [[0, -wd / 2], [0, wd / 2], [L, k.rand(-0.05, 0.05)]]; cx = d.p - w / 2 + 0.01; cy += u; }
    else { pts = [[0, -wd / 2], [-L, k.rand(-0.05, 0.05)], [0, wd / 2]]; cx = d.p + w / 2 - 0.01; cy += u; }
    k.det.ext('glass', tint, pts, 0.006, { x: A ? cx : cc, y: cy, z: A ? cc : cx, ry: A ? 0 : HP, bevel: 0 });
  }
}
// planks nailed across an opening, with gaps (o.n boards)
export function boards(k, W, d, o = {}) {
  const y0 = d.y0 ?? 0, y1 = d.y1 ?? 2.05, A = W.alongX, side = o.side ?? 1, cc = W.c + side * (W.t / 2 + 0.03), n = o.n ?? 3;
  for (let i = 0; i < n; i++) {
    const y = y0 + (y1 - y0) * (i + 0.5 + k.rand(-0.25, 0.25)) / n, rz = k.rand(-0.18, 0.18), L = d.w + k.rand(0.15, 0.3);
    if (o.skip && k.rand() < o.skip) continue;
    k.det.box('oldwood', [0xb0a088, 0x9a8a74, 0xc0b098][i % 3], A ? L : 0.022, k.rand(0.12, 0.2), A ? 0.022 : L, { x: A ? d.p + k.rand(-0.06, 0.06) : cc, y, z: A ? cc : d.p + k.rand(-0.06, 0.06), rz: A ? rz : 0, rx: A ? 0 : rz, b: 0.004 });
  }
}

// ------------------------------------------------------------------ roofs and decks
// gable roof over [x0, z0, x1, z1] on walls h high; ridge along x or z
export function roof(k, x0, z0, x1, z1, h, o = {}) {
  const along = o.along ?? ((x1 - x0) >= (z1 - z0) ? 'x' : 'z'), ov = o.over ?? 0.45, pitch = o.pitch ?? 0.7, mat = o.mat ?? 'woodFloor', tint = o.tint ?? [0.5, 0.48, 0.46];
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L = along === 'x' ? x1 - x0 : z1 - z0, half = (along === 'x' ? z1 - z0 : x1 - x0) / 2;
  const s = half + ov, eave = h - ov * pitch, ridge = h + half * pitch, ang = Math.atan(pitch), th = 0.07, cs = Math.cos(ang), sn = Math.sin(ang);
  const P = (a, c, y) => along === 'x' ? [a, y, cz + c] : [cx + c, y, a], a0 = (along === 'x' ? x0 : z0) - ov, a1 = (along === 'x' ? x1 : z1) + ov;
  const N = (c, y) => along === 'x' ? [0, y, c] : [c, y, 0];
  for (const side of [-1, 1]) {
    const sub = (y0, n, m2, t) => { const o0 = P(a0, side * s, y0), A = P(a1, side * s, y0).map((v, i) => v - o0[i]), Bv = P(a0, 0, y0 + (ridge - eave)).map((v, i) => v - o0[i]); k.rect(m2, o0, A, Bv, n, along === 'x' ? (x, y, z) => [x, z * 1.4] : (x, y, z) => [z, x * 1.4], { step: o.step ?? 0.9, tint: t }); };
    sub(eave + th, N(side * sn, cs), mat, tint);
    if (o.under !== false) sub(eave, N(-side * sn, -cs), o.under ?? 'plywood', o.underTint ?? [0.62, 0.58, 0.54]);
    quad(k, 'paneling', [P(a0, side * s, eave), P(a1, side * s, eave), P(a1, side * s, eave + th), P(a0, side * s, eave + th)], N(side, 0), [0.85, 0.83, 0.8]);
    if (along === 'x') k.det.box('paint', o.fascia ?? 0xe8e4dc, L + ov * 2 + 0.04, 0.18, 0.035, { x: cx, y: eave - 0.02, z: cz + side * (s + 0.01), b: 0 });
    else k.det.box('paint', o.fascia ?? 0xe8e4dc, 0.035, 0.18, L + ov * 2 + 0.04, { x: cx + side * (s + 0.01), y: eave - 0.02, z: cz, b: 0 });
    if (o.gutter) { if (along === 'x') k.det.rod('paint', o.gutter, 0.05, L + ov * 2, { x: cx, y: eave - 0.06, z: cz + side * (s + 0.06), seg: 6 }); else k.det.rod('paint', o.gutter, 0.05, L + ov * 2, { x: cx + side * (s + 0.06), y: eave - 0.06, z: cz, ry: HP, seg: 6 }); }
  }
  if (along === 'x') k.det.box('stone', o.ridgeTint ?? 0x6a625a, L + ov * 2, 0.1, 0.24, { x: cx, y: ridge + 0.1, z: cz, b: 0.01 });
  else k.det.box('stone', o.ridgeTint ?? 0x6a625a, 0.24, 0.1, L + ov * 2, { x: cx, y: ridge + 0.1, z: cz, b: 0.01 });
  const hw = half + 0.1, tp = ridge + 0.04;
  for (const end of [-1, 1]) {
    const a = along === 'x' ? (end < 0 ? x0 : x1) : (end < 0 ? z0 : z1), out = 0.1 * end, NO = along === 'x' ? [end, 0, 0] : [0, 0, end];
    quad(k, o.gable ?? 'paneling', [P(a + out, -hw, h), P(a + out, hw, h), P(a + out, 0, tp), P(a + out, 0, tp)], NO, o.gableTint ?? 1, 1.22);
    if (o.inside) quad(k, 'plywood', [P(a - out, -hw, h), P(a - out, hw, h), P(a - out, 0, tp), P(a - out, 0, tp)], NO.map(v => -v), 1, 1.22);
  }
  k.shade(x0 + 0.05, h, z0 + 0.05, x1 - 0.05, h + 0.14, z1 - 0.05);
  if (along === 'x') k.shade(x0 + 0.16, h, z0 + 0.1, x1 - 0.16, ridge + 0.12, z1 - 0.1); else k.shade(x0 + 0.1, h, z0 + 0.16, x1 - 0.1, ridge + 0.12, z1 - 0.16);
  return { ridge, eave };
}
// a flat roof slab with a parapet (shops, cabins)
export function flatRoof(k, x0, z0, x1, z1, h, o = {}) {
  k.box(x0 - (o.over ?? 0), h, z0 - (o.over ?? 0), x1 + (o.over ?? 0), h + (o.th ?? 0.18), z1 + (o.over ?? 0), o.mat ?? 'concrete', { collide: o.collide ?? true, tint: o.tint, step: 0.9 });
}
// a plank deck at height y with a solid under it; planks along x or z
export function deck(k, x0, z0, x1, z1, y = 0.17, along = 'x', tint = 0xb8a898, skin = 'oldwood') {
  const W = along === 'x' ? z1 - z0 : x1 - x0, n = Math.round(W / 0.14);
  for (let i = 0; i < n; i++) {
    const c = (along === 'x' ? z0 : x0) + (i + 0.5) * W / n, tt = tint - ((i * 7919) % 3) * 0x060606;
    if (along === 'x') k.det.box(skin, tt, x1 - x0, 0.035, W / n - 0.01, { x: (x0 + x1) / 2, y: y - 0.0175, z: c, b: 0 });
    else k.det.box(skin, tt, W / n - 0.01, 0.035, z1 - z0, { x: c, y: y - 0.0175, z: (z0 + z1) / 2, b: 0 });
  }
  if (along === 'x') for (const z of [z0 + 0.04, z1 - 0.04]) k.det.box('wood2', 0x8a7a6a, x1 - x0, y - 0.035, 0.08, { x: (x0 + x1) / 2, y: (y - 0.035) / 2, z, b: 0 });
  else for (const x of [x0 + 0.04, x1 - 0.04]) k.det.box('wood2', 0x8a7a6a, 0.08, y - 0.035, z1 - z0, { x, y: (y - 0.035) / 2, z: (z0 + z1) / 2, b: 0 });
  k.solid(x0, 0, z0, x1, y, z1, { shadow: false });
}
// an open door leaf hinged at (x, z), swung to angle a (0 = along +x)
export function doorLeaf(k, x, z, a, w = 0.86, h = 2.0, tint = 0x8a6a50, skin = 'wood2', o = {}) {
  if (k.door) { k.door(leafSpec(x, z, a, w, h, tint, skin, o)); return; }   // a real door now (doors.js): it starts shut, and swings
  k.det.box(skin, tint, w, h, 0.045, { x: x + Math.cos(a) * w / 2, y: h / 2 + 0.02, z: z - Math.sin(a) * w / 2, ry: a, b: 0.006 });
  k.det.sphere('chrome', 0xb8a070, 0.028, { x: x + Math.cos(a) * (w - 0.08) + Math.sin(a) * 0.04, y: 1.0, z: z - Math.sin(a) * (w - 0.08) + Math.cos(a) * 0.04, ws: 6, hs: 4 });
}
// a light on a wall or post: a bulb under a little enamel shade
export function wallLight(k, x, y, z, power = 1.1, col = 0xffc890, radius = 7, on = true, shade = 0x2a3a3a) {
  k.det.lathe('enamel', shade, [[0, 0.1], [0.05, 0.1], [0.06, 0.06], [0.16, -0.02], [0.155, -0.03], [0.05, 0.05], [0, 0.05]], { seg: 10, x, y, z });
  k.det.lathe('plain', on ? 0xfff4d8 : 0xb8b4a8, [[0, -0.07], [0.028, -0.055], [0.03, -0.03], [0.016, 0.0], [0, 0.0]], { seg: 8, x, y: y + 0.03, z, glow: on ? 3.2 : 0 });
  if (on) { k.lamp(x, y - 0.1, z, col, power, radius); k.halo(x, y - 0.06, z, col, 0.45); }
}
// a double-tube shop light hanging from top
export function tubeLight(k, x, z, y, top, along = 'x', power = 2, on = true) {
  const L = 1.22, dims = along === 'x' ? [L, 0.05, 0.16] : [0.16, 0.05, L];
  k.det.box('paint', 0xe8e8e2, ...dims, { x, y: y + 0.03, z, b: 0.008 });
  for (const s of [-1, 1]) k.det.rod('plain', on ? 0xf4f8ff : 0xa8acb0, 0.013, L - 0.06, { x: along === 'x' ? x : x + s * 0.04, y, z: along === 'x' ? z + s * 0.04 : z, ry: along === 'x' ? 0 : HP, glow: on ? 3 : 0 });
  for (const s of [-1, 1]) { const px = along === 'x' ? x + s * L * 0.4 : x, pz = along === 'x' ? z : z + s * L * 0.4; k.det.tube('steel', 0x8a8a8a, [[px, y + 0.05, pz], [px, top, pz]], 0.003, { seg: 3, n: 2 }); }
  if (on) { for (const s of [-0.3, 0.3]) k.lamp(along === 'x' ? x + s * L : x, y - 0.05, along === 'x' ? z : z + s * L, 0xe8f0ff, power / 2, 8); k.halo(x, y - 0.03, z, 0xe8f0ff, 0.5, along === 'x' ? [L * 1.2, 0.5] : [0.5, L * 1.2]); }
}
export const surf = (y, x0, x1, z0, z1, rot = 0, clear = 0.7) => ({ levels: [{ y, x0, x1, z0, z1, clear, rot }] });
// a power / phone pole with a crossarm, insulators and a lean; returns where the wires hang from
export function pole(k, x, z, o = {}) {
  const h = o.h ?? 7.5, lx = o.lean?.[0] ?? 0, lz = o.lean?.[1] ?? 0, ry = o.ry ?? 0;
  k.det.lathe('bark', 0x6a5a4a, [[0.15, -0.05], [0.14, 1], [0.11, h], [0, h + 0.03]], { seg: 7, x, z, rx: lz, rz: -lx });
  const tx = x + lx * h, tz = z + lz * h, ty = h - 0.4, c = Math.cos(ry), s = Math.sin(ry);
  k.det.box('wood2', 0x6a5848, 2.0, 0.1, 0.1, { x: tx, y: ty, z: tz, ry, b: 0.01 });
  const ends = [];
  for (const d of [-0.85, -0.3, 0.3, 0.85]) { const ix = tx + c * d, iz = tz - s * d; k.det.lathe('glass', 0x6a8a70, [[0.04, 0], [0.045, 0.05], [0.03, 0.1], [0, 0.11]], { seg: 6, x: ix, y: ty + 0.05, z: iz }); ends.push([ix, ty + 0.16, iz]); }
  if (o.transformer) { k.det.cyl('paint', 0x7a807a, 0.24, 0.8, { x: tx + s * 0.3, y: ty - 1.6, z: tz + c * 0.3, seg: 10 }); }
  if (o.solid !== false) k.solid(x - 0.15, 0, z - 0.15, x + 0.15, 3, z + 0.15);
  return ends;
}

// ------------------------------------------------------------------ the sun (or moon) for the bake
// a far lamp in direction (az from +x towards +z, el up) that lights flat ground at about `level`
export function skyLamp(k, az, el, col, level) {
  const D = 400, R = 2000, d = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
  const p = level * (1 + 1.1 * D * D) / (1 - (D * D) / (R * R)) ** 2;
  k.lamp(d[0] * D, d[1] * D, d[2] * D, col, p, R);
  return d;
}

// ------------------------------------------------------------------ the sky: one painted dome that follows your head
// mode: 'day' | 'night' | 'dust'. sun: direction [x, y, z] (the sun or the moon).
export function sky(k, mode, sun, o = {}) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }), n = noise2(o.seed ?? 77), r = rng(o.seed ?? 77);
  const im = g.getImageData(0, 0, W, H), D = im.data;
  const sl = Math.hypot(...sun), sd = sun.map(v => v / sl);
  const P = {
    day: { zen: [58, 110, 196], hor: [196, 220, 238], low: o.fog ?? [176, 196, 212], cloud: [255, 255, 255], cshade: [168, 178, 196], cov: o.cover ?? 0.5, sunc: [255, 250, 230] },
    night: { zen: [4, 6, 14], hor: [18, 26, 46], low: o.fog ?? [12, 16, 28], cloud: [40, 48, 70], cshade: [14, 18, 30], cov: o.cover ?? 0.45, sunc: [230, 236, 255] },
    dust: { zen: [120, 118, 116], hor: [206, 180, 140], low: o.fog ?? [150, 128, 104], cloud: [214, 196, 166], cshade: [130, 112, 92], cov: o.cover ?? 0.55, sunc: [255, 236, 196] },
  }[mode];
  for (let y = 0; y < H; y++) {
    const th = y / H * PI, ey = Math.cos(th), st = Math.sin(th);
    for (let x = 0; x < W; x++) {
      const ph = x / W * TAU, dx = -Math.cos(ph) * st, dz = Math.sin(ph) * st, i = (y * W + x) * 4;
      let col;
      if (ey < 0) { const f = Math.min(1, -ey * 6); col = P.hor.map((v, q) => v + (P.low[q] - v) * f); }
      else {
        const f = Math.pow(ey, 0.55); col = P.hor.map((v, q) => v + (P.zen[q] - v) * f);
        // clouds: stretched noise on a flat ceiling, thinning to the horizon
        const k2 = 1 / Math.max(0.06, ey), u = dx * k2 * 0.09 + 3.1, v = dz * k2 * 0.09 + 1.7;
        const cl = fbm(((u % 1) + 1) % 1, ((v % 1) + 1) % 1, 4, 5, n), streak = mode === 'dust' ? fbm(((u * 0.3) % 1 + 1) % 1, ((v * 2.2) % 1 + 1) % 1, 3, 4, n) : 0;
        let a = Math.max(0, Math.min(1, (cl + streak * 0.3 - (1 - P.cov) * 0.62 - 0.2) * 3.2)) * Math.min(1, ey * 5);
        if (a > 0) { const sh = Math.max(0, Math.min(1, (cl - 0.55) * 3)); const cc = P.cloud.map((v2, q) => v2 + (P.cshade[q] - v2) * sh * 0.8); col = col.map((v2, q) => v2 + (cc[q] - v2) * a); }
        if (mode === 'dust') { const haze = Math.pow(1 - ey, 3); col = col.map((v2, q) => v2 + (P.hor[q] - v2) * haze * 0.6); }
      }
      // the glow round the sun or moon
      const cosA = dx * sd[0] + ey * sd[1] + dz * sd[2];
      if (cosA > 0.5) { const gl = mode === 'night' ? 0.25 : mode === 'dust' ? 0.7 : 0.45, e = Math.pow((cosA - 0.5) / 0.5, mode === 'dust' ? 6 : 10) * gl; col = col.map((v2, q) => v2 + (P.sunc[q] - v2) * Math.min(1, e)); }
      D[i] = col[0]; D[i + 1] = col[1]; D[i + 2] = col[2]; D[i + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  const SP = [], SC = [];   // stars: crisp points rather than texels on the dome
  if (mode === 'night') for (let i = 0; i < 1500; i++) {
    const ey = 1 - r() * 0.95, st = Math.sqrt(1 - ey * ey), ph = r() * TAU, x = ph / TAU * W, y = Math.acos(ey) / PI * H;
    if (im.data[((y | 0) * W + (x | 0)) * 4] > 36) continue;   // not over clouds
    const b = (0.15 + r() ** 2.5 * 0.85) * Math.min(1, ey * 4);
    SP.push(-Math.cos(ph) * st * 45, ey * 45, Math.sin(ph) * st * 45); SC.push(b, b * (0.94 + r() * 0.06), b * (0.86 + r() * 0.14));
  }
  {   // the sun or moon itself: a round disc (stretched across the map so it comes out round on the dome)
    const th = Math.acos(sd[1]), ph = ((Math.atan2(sd[2], -sd[0]) % TAU) + TAU) % TAU, cx = ph / TAU * W, cy = th / PI * H, rr = (mode === 'night' ? 0.85 : 1.5) / 180 * H, sx = 1 / Math.max(0.2, Math.sin(th));
    for (const ox of [-W, 0, W]) {
      g.save(); g.translate(cx + ox, cy); g.scale(sx, 1);
      const q = g.createRadialGradient(0, 0, 0, 0, 0, rr * 1.6);
      if (mode === 'night') { q.addColorStop(0, 'rgba(236,240,250,1)'); q.addColorStop(0.55, 'rgba(226,230,242,1)'); q.addColorStop(0.62, 'rgba(200,210,236,.35)'); q.addColorStop(1, 'rgba(180,190,220,0)'); }
      else { q.addColorStop(0, 'rgba(255,255,248,1)'); q.addColorStop(0.6, 'rgba(255,252,236,1)'); q.addColorStop(1, 'rgba(255,246,220,0)'); }
      g.fillStyle = q; g.beginPath(); g.arc(0, 0, rr * 1.6, 0, TAU); g.fill();
      if (mode === 'night') { g.fillStyle = 'rgba(150,156,176,.35)'; for (const [a, b2, s] of [[-0.3, -0.2, 0.28], [0.25, 0.15, 0.22], [0.05, 0.4, 0.16], [-0.15, 0.35, 0.12]]) { g.beginPath(); g.arc(a * rr, b2 * rr, s * rr, 0, TAU); g.fill(); } }
      g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false }));
  mesh.name = 'og:sky'; mesh.renderOrder = -10; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  const v = new THREE.Vector3();
  mesh.onBeforeRender = (rr, s, cam) => { v.setFromMatrixPosition(cam.matrixWorld); mesh.matrixWorld.makeTranslation(v.x, v.y, v.z); mesh.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, mesh.matrixWorld); mesh.normalMatrix.getNormalMatrix(mesh.modelViewMatrix); };
  k.group.add(mesh);
  if (SP.length) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(SP, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(SC, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, depthWrite: false, depthTest: false, fog: false }));
    pts.name = 'og:stars'; pts.renderOrder = -9; pts.frustumCulled = false; pts.matrixAutoUpdate = false;
    pts.onBeforeRender = (rr, s, cam) => { v.setFromMatrixPosition(cam.matrixWorld); pts.matrixWorld.makeTranslation(v.x, v.y, v.z); pts.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, pts.matrixWorld); };
    k.group.add(pts);
  }
  return mesh;
}

// ------------------------------------------------------------------ light from the bake, for meshes made after k.finish()
function bakeAt(k, x, y, z, N, amb, L, near, useAO = true) {
  if (!N) { k._direct(x, y, z, 0, 0, 0, L, 1); return [amb[0] + L[0], amb[1] + L[1], amb[2] + L[2]].map(v => Math.min(1.8, v)); }
  const ao = useAO ? k._ao(k._G, x, y, z, N[0], N[1], N[2], near) : 1; k._direct(x, y, z, N[0], N[1], N[2], L, ao);
  return [0, 1, 2].map(e => Math.min(1.8, amb[e] * ao + L[e]));
}
const ambOf = k => hexLin(k.amb[0]).map(v => v * k.amb[1]);

// chain-link fence: collect runs, then make() after k.finish(). Posts and rails go into the bake.
export function chainLink(k, o = {}) {
  const runs = [], H = o.h ?? 2.1, post = o.post ?? 2.5;
  return {
    run(x0, z0, x1, z1, h = H, o2 = {}) {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / post)), ux = (x1 - x0) / L, uz = (z1 - z0) / L;
      for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; if (o2.noPost?.includes(i)) continue; k.det.cyl('galv', 0xc8ccd0, 0.03, h + 0.05, { x, z, seg: 7 }); k.det.sphere('galv', 0xc8ccd0, 0.035, { x, y: h + 0.05, z, ws: 6, hs: 4 }); if (o.feet) k.det.box('concrete', 0x9a968e, 0.55, 0.14, 0.22, { x, y: 0.07, z, ry: Math.atan2(-uz, ux) + HP, b: 0.02 }); }
      k.det.tube('galv', 0xc0c4c8, [[x0, h - 0.02, z0], [x1, h - 0.02, z1]], 0.018, { seg: 5, n: 2 });
      if (o2.sag) { /* a torn bottom: nothing */ }
      runs.push({ x0, z0, x1, z1, h, y0: o2.y0 ?? 0.04, scrim: o2.scrim, tear: o2.tear });
      if (o2.collide !== false) k.solid(Math.min(x0, x1) - (Math.abs(uz) > 0.5 ? 0.05 : 0), 0, Math.min(z0, z1) - (Math.abs(ux) > 0.5 ? 0.05 : 0), Math.max(x0, x1) + (Math.abs(uz) > 0.5 ? 0.05 : 0), h, Math.max(z0, z1) + (Math.abs(ux) > 0.5 ? 0.05 : 0), { shadow: false });
    },
    make() {
      if (!runs.length) return;
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      g.lineCap = 'round';
      for (const [col, lw, off] of [['rgba(60,62,66,.9)', 3.2, 0.8], ['rgba(196,200,204,1)', 2.0, 0]]) {
        g.strokeStyle = col; g.lineWidth = lw;
        for (let i = -1; i <= 2; i++) { g.beginPath(); g.moveTo(i * 32 + off, 0); g.lineTo(i * 32 + 32 + off, 64); g.stroke(); g.beginPath(); g.moveTo(i * 32 + 32 + off, 0); g.lineTo(i * 32 + off, 64); g.stroke(); }
      }
      const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const amb = ambOf(k), L = [0, 0, 0], P = [], U = [], C = [], I = [], M = 0.11;
      for (const q of runs) {
        const len = Math.hypot(q.x1 - q.x0, q.z1 - q.z0), nu = Math.max(1, Math.ceil(len / 1.2)), nv = 2, base = P.length / 3;
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
          const t = i / nu, x = q.x0 + (q.x1 - q.x0) * t, z = q.z0 + (q.z1 - q.z0) * t, y = q.y0 + (q.h - q.y0) * j / nv;
          P.push(x, y + (q.tear && j === 0 ? Math.max(0, Math.sin(t * PI * 2) * 0.4) : 0), z); U.push(t * len / M, y / M);
          C.push(...bakeAt(k, x, Math.max(0.15, y), z, null, amb, L));
        }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * (nu + 1) + i, r2 = p + nu + 1; I.push(p, p + 1, r2, p + 1, r2 + 1, r2); }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I); geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: false, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide }));
      mesh.name = 'og:chainlink'; mesh.matrixAutoUpdate = false; k.group.add(mesh);
    },
  };
}

// a building out past the edge of the map: one box, rows of windows on the faces that look in
export function farBlock(k, x0, z0, x1, z1, h, mat, tint, o = {}) {
  k.box(x0, 0, z0, x1, h, z1, mat, { collide: false, shadow: false, faces: 'xXzZY', tint, step: 2.4 });
  const fl = o.floor ?? 3, ww = o.ww ?? 1.2, wh = o.wh ?? 1.5, gap = o.gap ?? 3, col = o.glass ?? 0x34404a, sill = o.sill ?? 0x9a948a;
  const faces = [[x0, z0, x0, z1, -1, 0], [x1, z0, x1, z1, 1, 0], [x0, z0, x1, z0, 0, -1], [x0, z1, x1, z1, 0, 1]];
  for (const [ax, az, bx, bz, nx, nz] of faces) {
    const cx = (ax + bx) / 2, cz = (az + bz) / 2; if (cx * nx + cz * nz > 0) continue;   // only the faces turned towards the middle
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.floor((L - 1) / gap));
    for (let y = fl * 0.5 + 0.3; y + wh / 2 < h - 0.4; y += fl) for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = ax + (bx - ax) * t + nx * 0.03, z = az + (bz - az) * t + nz * 0.03, lit = o.lit && k.rand() < o.lit;
      k.det.box('glass', lit ? 0xffd8a0 : col, nx ? 0.02 : ww, wh, nx ? ww : 0.02, { x, y, z, b: 0, glow: lit ? 1.2 : 0 });
      k.det.box('stone', sill, nx ? 0.08 : ww + 0.16, 0.08, nx ? ww + 0.16 : 0.08, { x, y: y - wh / 2 - 0.04, z, b: 0 });
    }
  }
}

// see-through glass (windows you can look into): one transparent mesh, made after k.finish()
export function panes(k, o = {}) {
  const list = [];
  return {
    add(x, y, z, n, w, h) { list.push({ x, y, z, n, w, h }); },
    make() {
      if (!list.length) return;
      const P = [], C = [], I = [], base = new THREE.Color(o.col ?? 0xb8d0e0);
      for (const q of list) {
        const R = [q.n[1], 0, -q.n[0]], b = P.length / 3;
        for (const [u, v] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
          P.push(q.x + R[0] * u * q.w, q.y + v * q.h, q.z + R[2] * u * q.w);
          const f = 0.75 + (v + 0.5) * 0.5 + (u + 0.5) * 0.1; C.push(base.r * f, base.g * f, base.b * f);
        }
        I.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I); geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: o.opacity ?? 0.3, depthWrite: false, side: THREE.DoubleSide }));
      mesh.name = 'og:glass'; mesh.renderOrder = 2; mesh.matrixAutoUpdate = false; k.group.add(mesh);
    },
  };
}

// painted signs and posters: cells drawn on one canvas, laid on walls as quads lit by the bake
export function signs(k, size = 1024) {
  const cells = {}, list = [], c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  let cx = 0, cy = 0, rowH = 0;
  return {
    g,
    cell(name, w, h, draw) {
      if (cx + w > size) { cx = 0; cy += rowH + 2; rowH = 0; }
      g.save(); g.translate(cx, cy); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(g, w, h); g.restore();
      cells[name] = [cx / size, 1 - (cy + h) / size, (cx + w) / size, 1 - cy / size]; cx += w + 2; rowH = Math.max(rowH, h);
    },
    // a quad facing n ([nx, nz]) centred at (x, y, z), w x h metres; o.glow: self-lit (no bake)
    put(name, x, y, z, n, w, h, o = {}) { list.push({ name, x, y, z, n, w, h, ...o }); },
    make() {
      if (!list.length) return;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const amb = ambOf(k), L = [0, 0, 0], near = [], P = [], U = [], C = [], I = [];
      for (const q of list) {
        const [u0, v0, u1, v1] = cells[q.name], N = [q.n[0], 0, q.n[1]], R = [q.n[1], 0, -q.n[0]], nu = Math.max(1, Math.round(q.w / 0.8)), nv = Math.max(1, Math.round(q.h / 0.8)), base = P.length / 3, rot = q.rot ?? 0;
        const cr = Math.cos(rot), sr = Math.sin(rot), ax = [R[0] * cr, sr, R[2] * cr], bx = [-R[0] * sr, cr, -R[2] * sr];
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
          const fu = i / nu - 0.5, fv = j / nv - 0.5, x = q.x + N[0] * 0.012 + ax[0] * fu * q.w + bx[0] * fv * q.h, y = q.y + ax[1] * fu * q.w + bx[1] * fv * q.h, z = q.z + N[2] * 0.012 + ax[2] * fu * q.w + bx[2] * fv * q.h;
          P.push(x, y, z); U.push(u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv);
          const t = q.tint ?? 1; if (q.glow) C.push(q.glow, q.glow, q.glow); else C.push(...bakeAt(k, x, y, z, N, amb, L, near).map(v => v * t));
        }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * (nu + 1) + i, r2 = p + nu + 1; I.push(p, p + 1, r2, p + 1, r2 + 1, r2); }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I); geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      mesh.name = 'og:signs'; mesh.renderOrder = 1; mesh.matrixAutoUpdate = false; k.group.add(mesh);
    },
  };
}

// fireflies (or dust motes): a few blinking points that drift about; returns tick(t)
export function motes(k, spots, o = {}) {
  const n = spots.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), base = o.col ?? [0.85, 1, 0.35];
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), q = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.25, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 32, 32);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200);
  const mat = new THREE.PointsMaterial({ size: o.size ?? 0.09, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
  const pts = new THREE.Points(geo, mat); pts.name = 'og:motes'; pts.frustumCulled = false; pts.renderOrder = 3; k.group.add(pts);
  const ph = spots.map(() => [k.rand(0, TAU), k.rand(0.3, 0.8), k.rand(0, TAU), k.rand(2, 6)]);
  const tick = t => {
    for (let i = 0; i < n; i++) {
      const [a, sp, b, per] = ph[i], s = spots[i];
      pos[i * 3] = s[0] + Math.sin(t * sp + a) * 0.9 + Math.sin(t * sp * 2.3 + b) * 0.3;
      pos[i * 3 + 1] = s[1] + Math.sin(t * sp * 1.7 + b) * 0.35;
      pos[i * 3 + 2] = s[2] + Math.cos(t * sp * 0.8 + a) * 0.9;
      const blink = o.steady ? 0.7 : Math.max(0, Math.sin((t + a) * TAU / per)) ** 6;
      for (let e = 0; e < 3; e++) col[i * 3 + e] = base[e] * blink;
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
  };
  tick(0);
  return tick;
}
