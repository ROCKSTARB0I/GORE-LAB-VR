// The manor's stonework, cut with real depth: a moulded cornice on brackets (modillions) under the eaves,
// string courses between the floors, rusticated quoins up the corners, every window in a moulded
// architrave that turns into its reveal, a projecting sill, a cornice hood on scroll brackets over the
// ground floor's windows and a keystone over the first floor's; pilasters, a moulded entablature and
// raking cornices on the portico; corbelled caps on the chimneys; hips on the roof and rainwater pipes.
// All of it is profile geometry in its own smooth dressed-stone material ('m_dress'), so the light and
// the wet catch every edge (manor_rain.js makes it shine in the lamps and run with water).
//
//   facade(k, C)                       the whole outside, once
//   windowDress(k, C, X, c, t, q, out) round one window (from manor.js's windowIn)
// C: { F0, F1, F2, EAVE, RISE, KIT_TOP, E, T1, tquad, chimneys }
import * as THREE from '../../vendor/three.module.js';

const MAT = 'm_dress', STEP = 1.1;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const uvFor = n => Math.abs(n[1]) > 0.7 ? (x, y, z) => [x, z] : Math.abs(n[0]) > Math.abs(n[2]) ? (x, y, z) => [z, y] : (x, y, z) => [x, y];

// one face (a quad, cut along its length so the baked light varies along it)
function face(k, C, P, n, tint = 1) { C.tquad(k, MAT, P, n, uvFor(n), STEP, tint); }
// a flat polygon (the end of a moulding), triangulated
function poly(k, pts, n, tint = 1) {
  const B = k.bucket(MAT), base = B.n, ax = Math.abs(n[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0], u = norm(cross(n, ax)), v = cross(n, u), uv = uvFor(n);
  const flat = pts.map(p => new THREE.Vector2(dot(p, u), dot(p, v))), tris = THREE.ShapeUtils.triangulateShape(flat, []);
  for (const p of pts) { const [a, b] = uv(p[0], p[1], p[2]); B.v(p[0], p[1], p[2], n[0], n[1], n[2], a / 1.6, b / 1.6, tint); }
  for (const [a, b, c] of tris) { const cr = cross(sub(pts[b], pts[a]), sub(pts[c], pts[a])); if (dot(cr, n) >= 0) B.I.push(base + a, base + b, base + c); else B.I.push(base + a, base + c, base + b); }
}

// A moulding swept along a path. profile: [[a, b]...] (a: out from the path, sideways (O); b: along U);
// the solid is on the side of the profile's middle. Corners are mitred; open ends can be capped.
// o: { closed, O (a fixed outward), caps, tint }
function run(k, C, path, U, profile, o = {}) {
  const n = path.length, segs = o.closed ? n : n - 1, cen = path.reduce((s, p) => add(s, p, 1 / n), [0, 0, 0]);
  const T = [], O = [];
  for (let i = 0; i < segs; i++) {
    const a = path[i], b = path[(i + 1) % n], t = norm(sub(b, a)); T.push(t);
    let oo = o.O ?? norm(cross(t, U));
    if (!o.O && dot(oo, sub(add(a, b, 1), add(cen, cen, 1))) < 0) oo = oo.map(v => -v);
    O.push(oo);
  }
  // where a profile point (a, b) sits at path vertex i, for segment s
  const at = (i, s, a, b) => {
    const V = path[i % n]; let off;
    const prev = o.closed ? (s - 1 + segs) % segs : s - 1, next = o.closed ? (s + 1) % segs : s + 1;
    if (i === s && (o.closed || s > 0)) { const Oa = O[prev], Ob = O[s]; off = add(Oa, Ob).map(v => v * a / (1 + dot(Oa, Ob))); }
    else if (i !== s && (o.closed || next < segs)) { const Oa = O[s], Ob = O[next]; off = add(Oa, Ob).map(v => v * a / (1 + dot(Oa, Ob))); }
    else off = O[s].map(v => v * a);
    return add(add(V, off), U, b);
  };
  const pc = profile.reduce((s, p) => [s[0] + p[0] / profile.length, s[1] + p[1] / profile.length], [0, 0]);
  for (let s = 0; s < segs; s++) {
    for (let j = 0; j + 1 < profile.length; j++) {
      const [a0, b0] = profile[j], [a1, b1] = profile[j + 1];
      let na = b1 - b0, nb = -(a1 - a0); const l = Math.hypot(na, nb) || 1; na /= l; nb /= l;
      if (na * ((a0 + a1) / 2 - pc[0]) + nb * ((b0 + b1) / 2 - pc[1]) < 0) { na = -na; nb = -nb; }
      const N = norm(add(O[s].map(v => v * na), U, nb));
      face(k, C, [at(s, s, a0, b0), at(s + 1, s, a0, b0), at(s + 1, s, a1, b1), at(s, s, a1, b1)], N, o.tint ?? 1);
    }
  }
  if (o.caps && !o.closed) {
    poly(k, profile.map(([a, b]) => at(0, 0, a, b)), T[0].map(v => -v), o.tint ?? 1);
    poly(k, profile.map(([a, b]) => at(n - 1, segs - 1, a, b)), T[segs - 1], o.tint ?? 1);
  }
}
// a block standing proud of a wall face: rect s0..s1 (along t), y0..y1, d out along n; ch: chamfered front edges
function block(k, C, base, t, n, s0, s1, y0, y1, d, ch = 0, tint = 1, sides = 'lrtb') {
  const up = [0, 1, 0], P = (s, y, dd) => add(add(add(base, t, s), up, y), n, dd);
  const c = Math.min(ch, (s1 - s0) / 3, (y1 - y0) / 3);
  face(k, C, [P(s0 + c, y0 + c, d), P(s1 - c, y0 + c, d), P(s1 - c, y1 - c, d), P(s0 + c, y1 - c, d)], n, tint);
  const dd = d - c;
  if (c > 0) {
    face(k, C, [P(s0 + c, y1 - c, d), P(s1 - c, y1 - c, d), P(s1, y1, dd), P(s0, y1, dd)], norm(add(n, up)), tint);
    face(k, C, [P(s0, y0, dd), P(s1, y0, dd), P(s1 - c, y0 + c, d), P(s0 + c, y0 + c, d)], norm(add(n, up, -1)), tint);
    face(k, C, [P(s0, y0, dd), P(s0 + c, y0 + c, d), P(s0 + c, y1 - c, d), P(s0, y1, dd)], norm(add(n, t, -1)), tint);
    face(k, C, [P(s1 - c, y0 + c, d), P(s1, y0, dd), P(s1, y1, dd), P(s1 - c, y1 - c, d)], norm(add(n, t)), tint);
  }
  if (sides.includes('t')) face(k, C, [P(s0, y1, 0), P(s1, y1, 0), P(s1, y1, dd), P(s0, y1, dd)], up, tint);
  if (sides.includes('b')) face(k, C, [P(s0, y0, 0), P(s1, y0, 0), P(s1, y0, dd), P(s0, y0, dd)], [0, -1, 0], tint);
  if (sides.includes('l')) face(k, C, [P(s0, y0, 0), P(s0, y1, 0), P(s0, y1, dd), P(s0, y0, dd)], t.map(v => -v), tint);
  if (sides.includes('r')) face(k, C, [P(s1, y0, 0), P(s1, y1, 0), P(s1, y1, dd), P(s1, y0, dd)], t, tint);
}

// ------------------------------------------------------------------ profiles (a: out, b: up), metres
const CORNICE = [[0, 0], [0.05, 0.02], [0.07, 0.06], [0.07, 0.14], [0.11, 0.17], [0.11, 0.2], [0.42, 0.22], [0.44, 0.25], [0.44, 0.38], [0.47, 0.41], [0.52, 0.49], [0.56, 0.55], [0.56, 0.6], [0, 0.62]];
const STRING = [[0, 0], [0.03, 0.01], [0.05, 0.04], [0.05, 0.13], [0.08, 0.15], [0.08, 0.2], [0, 0.22]];
const ARCHI = [[-0.004, -0.15], [-0.004, 0.02], [0.02, 0.05], [0.1, 0.05], [0.12, 0.075], [0.15, 0.075], [0.17, 0.0]];   // (a: away from the opening; b: out of the wall)
const SILL = [[-0.17, 0.0], [0.12, -0.02], [0.15, -0.04], [0.15, -0.1], [0.11, -0.12], [0.11, -0.17], [0, -0.17]];
const HOOD = [[0, 0], [0.04, 0.02], [0.06, 0.05], [0.12, 0.08], [0.14, 0.12], [0.2, 0.15], [0.2, 0.19], [0, 0.2]];
const CONSOLE = [[0, 0], [0.05, 0.02], [0.07, 0.09], [0.08, 0.22], [0.13, 0.36], [0.14, 0.42], [0, 0.42]];
const CAP = [[0, 0], [0.05, 0.03], [0.05, 0.08], [0.12, 0.12], [0.12, 0.22], [0.08, 0.26], [0, 0.27]];
const BAND = [[0, 0], [0.04, 0.02], [0.04, 0.1], [0, 0.12]];
const PLINTH = [[0, 0], [0.11, 0], [0.11, 0.04], [0.0, 0.13]];
const scaleP = (P, s) => P.map(([a, b]) => [a * s, b * s]);

// ------------------------------------------------------------------ a window
export function windowDress(k, C, X, c, t, q, out) {
  const face0 = c + out * t / 2, n = X ? [0, 0, out] : [out, 0, 0], tt = X ? [1, 0, 0] : [0, 0, 1];
  const W = (s, y, d = 0) => X ? [s, y, face0 + out * d] : [face0 + out * d, y, s];
  const w = q.b - q.a, m = (q.a + q.b) / 2, floor = q.y0 < C.F1 ? 0 : q.y0 < C.F2 ? 1 : 2;
  // the architrave: up one side, across, down the other (the sill closes it)
  run(k, C, [W(q.a, q.y0), W(q.a, q.y1), W(q.b, q.y1), W(q.b, q.y0)], n, ARCHI);
  // the sill, out over the wall below
  run(k, C, [W(q.a - 0.24, q.y0), W(q.b + 0.24, q.y0)], [0, 1, 0], SILL, { O: n, caps: true });
  const base = W(0, 0), top = q.y1 + 0.17;
  if (floor === 0) {
    // a frieze over the architrave, a cornice hood on it, a scroll bracket under each end
    block(k, C, base, tt, n, q.a - 0.17, q.b + 0.17, top, top + 0.3, 0.06, 0, 1, 'lr');
    run(k, C, [W(q.a - 0.3, top + 0.3), W(q.b + 0.3, top + 0.3)], [0, 1, 0], HOOD, { O: n, caps: true });
    for (const e of [-1, 1]) { const s = e < 0 ? q.a - 0.24 : q.b + 0.24; run(k, C, [W(s - 0.06, top - 0.12), W(s + 0.06, top - 0.12)], [0, 1, 0], CONSOLE, { O: n, caps: true }); }
  } else if (floor === 1) {
    // a keystone, wider at the top, standing out of the head of the architrave
    const kb = 0.09, kt = 0.13, y0 = q.y1 - 0.06, y1 = q.y1 + 0.3, d = 0.11;
    const P = [W(m - kb, y0, d), W(m + kb, y0, d), W(m + kt, y1, d), W(m - kt, y1, d)];
    poly(k, P, n);
    face(k, C, [W(m - kb, y0, 0), W(m + kb, y0, 0), W(m + kb, y0, d), W(m - kb, y0, d)], [0, -1, 0]);
    face(k, C, [W(m - kt, y1, 0), W(m + kt, y1, 0), W(m + kt, y1, d), W(m - kt, y1, d)], [0, 1, 0]);
    for (const e of [-1, 1]) { const a = m + e * kb, b2 = m + e * kt; face(k, C, [W(a, y0, 0), W(b2, y1, 0), W(b2, y1, d), W(a, y0, d)], tt.map(v => v * e)); }
  }
}

// ------------------------------------------------------------------ a portico column
// turned in the dressed stone, smooth all round (each ring's normal points straight out, so it bakes
// and shines as a round shaft), crisp where the profile turns; the shaft cut in rings every 0.4 m so the
// lanterns' light is baked along it. (It stands on the square plinth and under the abacus from facade().)
const COLUMN = [[0.4, 0.17], [0.34, 0.26], [0.3, 0.4], [0.27, 4.0], [0.3, 4.1], [0.4, 4.28], [0.4, 4.34]];
export function column(k, x, y, z, seg = 32) {
  const B = k.bucket(MAT);
  for (let j = 0; j + 1 < COLUMN.length; j++) {
    const [r0, h0] = COLUMN[j], [r1, h1] = COLUMN[j + 1], L = Math.hypot(r1 - r0, h1 - h0), nr = (h1 - h0) / L, ny = -(r1 - r0) / L, cuts = Math.max(1, Math.ceil((h1 - h0) / 0.4)), base = B.n;
    for (let c = 0; c <= cuts; c++) {
      const f = c / cuts, r = r0 + (r1 - r0) * f, h = h0 + (h1 - h0) * f;
      for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); B.v(x + ca * r, y + h, z + sa * r, ca * nr, ny, sa * nr, i / seg * 1.1, (y + h) / 1.6, 1); }
    }
    for (let c = 0; c < cuts; c++) for (let i = 0; i < seg; i++) { const p = base + c * (seg + 1) + i, q = p + seg + 1; B.I.push(p, q, p + 1, p + 1, q, q + 1); }
  }
}

// ------------------------------------------------------------------ the whole outside
export function facade(k, C) {
  const { F0, F1, F2, EAVE, RISE, KIT_TOP, E } = C, up = [0, 1, 0];
  const MX = 18.18, FZ = -7.82, BZ = -26.18, KX = -26.18, KZ = -13.82;
  const loop = y => [[-MX, y, FZ], [MX, y, FZ], [MX, y, BZ], [-MX, y, BZ]];
  // the main cornice under the eaves, on modillions; string courses at the floors
  run(k, C, loop(EAVE - 0.62), up, CORNICE, { closed: true });
  for (const [x0, z0, x1, z1, nx, nz] of [[-MX, FZ, MX, FZ, 0, 1], [-MX, BZ, MX, BZ, 0, -1], [-MX, BZ, -MX, FZ, -1, 0], [MX, BZ, MX, FZ, 1, 0]]) {
    const L = Math.hypot(x1 - x0, z1 - z0), t = [(x1 - x0) / L, 0, (z1 - z0) / L], n = [nx, 0, nz];
    for (let s = 0.4; s < L - 0.3; s += 0.55) block(k, C, [x0, 0, z0], t, n, s - 0.06, s + 0.06, EAVE - 0.62 + 0.08, EAVE - 0.62 + 0.21, 0.4, 0, 0.92, 'lrb');
  }
  run(k, C, loop(F1 - 0.26), up, STRING, { closed: true });
  run(k, C, loop(F2 - 0.22), up, scaleP(STRING, 0.85), { closed: true });
  // the kitchen wing: a smaller cornice round its three outer sides
  run(k, C, [[-MX, KIT_TOP - 0.38, KZ], [KX, KIT_TOP - 0.38, KZ], [KX, KIT_TOP - 0.38, BZ], [-MX, KIT_TOP - 0.38, BZ]], up, scaleP(CORNICE, 0.62));
  // a weathered top to the plinth, broken at the doors
  for (const [a, b] of [[-MX, -1.25], [1.25, MX]]) run(k, C, [[a, F0 + 0.1, FZ], [b, F0 + 0.1, FZ]], up, PLINTH, { O: [0, 0, 1], caps: true });
  for (const [a, b] of [[-MX, -1.15], [1.15, MX]]) run(k, C, [[a, F0 + 0.1, BZ], [b, F0 + 0.1, BZ]], up, PLINTH, { O: [0, 0, -1], caps: true });
  run(k, C, [[MX, F0 + 0.1, FZ], [MX, F0 + 0.1, BZ]], up, PLINTH, { O: [1, 0, 0], caps: true });
  run(k, C, [[-MX, F0 + 0.1, FZ], [-MX, F0 + 0.1, KZ]], up, PLINTH, { O: [-1, 0, 0], caps: true });

  // rusticated quoins: each course one block round the corner, long and short in turn, V-jointed
  const quoins = (cx, cz, nA, nB, y0, y1) => {
    const tA = nB.map(v => -v), tB = nA.map(v => -v), d = 0.07, ch = 0.03;
    for (let y = y0, i = 0; y + 0.3 < y1; y += 0.4, i++) {
      const LA = i & 1 ? 0.5 : 0.85, LB = i & 1 ? 0.85 : 0.5, ya = y + 0.01, yb = y + 0.39, corner = [cx, 0, cz];
      const pA = (s, yy, dd) => add(add(add(corner, tA, s), up, yy), nA, dd), pB = (s, yy, dd) => add(add(add(corner, tB, s), up, yy), nB, dd);
      // fronts (out to the corner, mitred), chamfers top and bottom, the ends
      face(k, C, [pA(-d + ch, ya + ch, d), pA(LA - ch, ya + ch, d), pA(LA - ch, yb - ch, d), pA(-d + ch, yb - ch, d)], nA);
      face(k, C, [pB(-d + ch, ya + ch, d), pB(LB - ch, ya + ch, d), pB(LB - ch, yb - ch, d), pB(-d + ch, yb - ch, d)], nB);
      for (const [p, L, nn] of [[pA, LA, nA], [pB, LB, nB]]) {
        face(k, C, [p(-d + ch, yb - ch, d), p(L - ch, yb - ch, d), p(L, yb, d - ch), p(-d, yb, d - ch)], norm(add(nn, up)));
        face(k, C, [p(-d, ya, d - ch), p(L, ya, d - ch), p(L - ch, ya + ch, d), p(-d + ch, ya + ch, d)], norm(add(nn, up, -1)));
        face(k, C, [p(L - ch, ya + ch, d), p(L, ya, d - ch), p(L, yb, d - ch), p(L - ch, yb - ch, d)], norm(add(nn, nn === nA ? tA : tB)));
        face(k, C, [p(L, ya, 0), p(L, yb, 0), p(L, yb, d - ch), p(L, ya, d - ch)], nn === nA ? tA : tB);
      }
      // the flat top and bottom behind the chamfers (seen in the joints)
      for (const [p, L, nn] of [[pA, LA, nA], [pB, LB, nB]]) { void nn; face(k, C, [p(-d, yb, 0), p(L, yb, 0), p(L, yb, d - ch), p(-d, yb, d - ch)], up); face(k, C, [p(-d, ya, 0), p(L, ya, 0), p(L, ya, d - ch), p(-d, ya, d - ch)], [0, -1, 0]); }
      // the corner's own edge: a narrow chamfer between the two fronts
      face(k, C, [pA(-d + ch, ya + ch, d), pA(-d + ch, yb - ch, d), pB(-d + ch, yb - ch, d), pB(-d + ch, ya + ch, d)], norm(add(nA, nB)));
    }
  };
  quoins(-MX, FZ, [0, 0, 1], [-1, 0, 0], F0 + 0.14, EAVE - 0.62);
  quoins(MX, FZ, [0, 0, 1], [1, 0, 0], F0 + 0.14, EAVE - 0.62);
  quoins(MX, BZ, [0, 0, -1], [1, 0, 0], F0 + 0.14, EAVE - 0.62);
  quoins(-MX, BZ, [0, 0, -1], [-1, 0, 0], KIT_TOP + 0.3, EAVE - 0.62);
  quoins(KX, KZ, [0, 0, 1], [-1, 0, 0], F0 + 0.14, KIT_TOP - 0.38);
  quoins(KX, BZ, [0, 0, -1], [-1, 0, 0], F0 + 0.14, KIT_TOP - 0.38);

  // the portico: pilasters on the wall behind the outer columns, square plinths and abacus to the
  // columns, a moulded entablature, raking cornices up the pediment
  const PT = F0 + 4.45;
  for (const x of [-4.4, 4.4]) {
    block(k, C, [0, 0, FZ], [1, 0, 0], [0, 0, 1], x - 0.3, x + 0.3, F0 + 0.32, PT - 0.3, 0.1, 0.015, 1, 'lr');
    run(k, C, [[x - 0.3, F0, FZ], [x - 0.3, F0, FZ + 0.1], [x + 0.3, F0, FZ + 0.1], [x + 0.3, F0, FZ]], up, [[0, 0], [0.08, 0], [0.08, 0.14], [0.04, 0.2], [0.02, 0.26], [0, 0.32]]);
    run(k, C, [[x - 0.3, PT - 0.3, FZ], [x - 0.3, PT - 0.3, FZ + 0.1], [x + 0.3, PT - 0.3, FZ + 0.1], [x + 0.3, PT - 0.3, FZ]], up, [[0, 0], [0.03, 0.04], [0.03, 0.1], [0.08, 0.16], [0.08, 0.3], [0, 0.3]]);
  }
  for (const x of [-4.4, -1.6, 1.6, 4.4]) {
    run(k, C, [[x - 0.45, F0, -5.75], [x + 0.45, F0, -5.75], [x + 0.45, F0, -4.85], [x - 0.45, F0, -4.85]], up, [[0, 0], [0.01, 0], [0.01, 0.16], [0, 0.18]], { closed: true });
    face(k, C, [[x - 0.45, F0 + 0.18, -5.75], [x + 0.45, F0 + 0.18, -5.75], [x + 0.45, F0 + 0.18, -4.85], [x - 0.45, F0 + 0.18, -4.85]], up);
    run(k, C, [[x - 0.43, PT - 0.12, -5.73], [x + 0.43, PT - 0.12, -5.73], [x + 0.43, PT - 0.12, -4.87], [x - 0.43, PT - 0.12, -4.87]], up, [[0, 0], [0.01, 0], [0.01, 0.12], [0, 0.12]], { closed: true });
    face(k, C, [[x - 0.43, PT - 0.12, -5.73], [x + 0.43, PT - 0.12, -5.73], [x + 0.43, PT - 0.12, -4.87], [x - 0.43, PT - 0.12, -4.87]], [0, -1, 0]);
  }
  const ent = y => [[-5.3, y, FZ], [-5.3, y, -4.7], [5.3, y, -4.7], [5.3, y, FZ]];
  run(k, C, ent(PT), up, [[0, 0], [0.02, 0], [0.02, 0.14], [0.045, 0.16], [0.045, 0.28], [0.07, 0.31], [0, 0.33]]);
  run(k, C, ent(F0 + 4.82), up, scaleP(CORNICE, 0.55));
  const PY = F0 + 5.1, ZP = -4.56;
  run(k, C, [[-5.55, PY + 0.02, ZP], [0, PY + 1.58, ZP], [5.55, PY + 0.02, ZP]], [0, 0, 1], [[0, -0.3], [0.2, -0.3], [0.2, 0.0], [0.22, 0.06], [0.16, 0.12], [0.1, 0.13], [0.06, 0.1], [0, 0.1], [0, -0.3]], { caps: true });

  // the chimneys: a band and a corbelled cap
  for (const [x, z] of C.chimneys) {
    const yt = EAVE + RISE + 1.6, r = y => [[x - 0.55, y, z - 0.4], [x + 0.55, y, z - 0.4], [x + 0.55, y, z + 0.4], [x - 0.55, y, z + 0.4]];
    run(k, C, r(yt - 0.27), up, CAP, { closed: true });
    run(k, C, r(yt - 1.05), up, BAND, { closed: true });
  }
  // hips: rolled caps up the roof's hips
  for (const sx of [-1, 1]) for (const [z0] of [[-7.6], [-26.4]]) k.det.tube('stone', 0x3a3a40, [[sx * 18.4, EAVE + 0.06, z0], [sx * 9, EAVE + RISE + 0.06, -17]], 0.07, { seg: 6, n: 2 });
  // rainwater pipes: a hopper under the cornice, the pipe on its brackets, a shoe at the bottom
  for (const [x, z, nx, nz] of [[-16.9, FZ, 0, 1], [16.9, FZ, 0, 1], [-6.9, FZ, 0, 1], [6.9, FZ, 0, 1], [16.9, BZ, 0, -1], [6.9, BZ, 0, -1], [-6.9, BZ, 0, -1], [MX, -17, 1, 0], [KX, -24.6, -1, 0]]) {
    const px = x + nx * 0.12, pz = z + nz * 0.12, top = (x === KX ? KIT_TOP - 0.38 : EAVE - 0.62) - 0.05, bot = E + 0.12;
    k.det.box('iron', 0x22242a, 0.26, 0.24, 0.26, { x: px, y: top - 0.12, z: pz, b: 0.01 });
    k.det.tube('iron', 0x22242a, [[px, top - 0.24, pz], [px, bot + 0.2, pz], [px + nx * 0.18, bot, pz + nz * 0.18]], 0.045, { seg: 6, n: 3 });
    for (let y = bot + 1.0; y < top - 0.6; y += 1.8) k.det.box('iron', 0x22242a, nx ? 0.08 : 0.14, 0.05, nx ? 0.14 : 0.08, { x: px - nx * 0.05, y, z: pz - nz * 0.05, b: 0 });
  }
}
