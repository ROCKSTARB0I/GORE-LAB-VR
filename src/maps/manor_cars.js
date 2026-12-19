// The cars in Ravenscourt's coach house: five of them, 1930s to 1960s in spirit, all invented here (no
// real make, badge or model). Each is drawn with smooth curved surfaces; wheel arches, windows and the
// cockpit are cut out of them in the shader by distance, so the edges are true curves and the chrome
// round them comes for free. The light on them is baked with the rest of the map; the polish is a
// reflection of the garage itself (its lamps, walls and open doors where they really are).
import * as THREE from '../../vendor/three.module.js';
import { addWorldTexture } from '../mapkit.js?v=65';

const PI = Math.PI, TAU = PI * 2, HP = PI / 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ss = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, pw = (v, e) => Math.pow(Math.max(0, v), e);
addWorldTexture('m_car', 1, 4, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }); addWorldTexture('m_carglass', 1, 4, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); });
const _c = new THREE.Color(), lin = h => { _c.setHex(h); return [_c.r, _c.g, _c.b]; };
// a smooth curve through [x, y] points (x rising)
const crv = P => { const n = P.length, m = P.map((p, i) => { if (!i || i === n - 1) { const [a, b] = i ? [P[n - 2], p] : [p, P[1]]; return (b[1] - a[1]) / (b[0] - a[0]); } const d0 = (p[1] - P[i - 1][1]) / (p[0] - P[i - 1][0]), d1 = (P[i + 1][1] - p[1]) / (P[i + 1][0] - p[0]); return d0 * d1 <= 0 ? 0 : 2 * d0 * d1 / (d0 + d1); });
  return x => { if (x <= P[0][0]) return P[0][1]; if (x >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (x > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], t = (x - P[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * P[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * P[i + 1][1] + (t3 - t2) * h * m[i + 1]; }; };
// a smooth path through points in space: f(0..1)
const path = P => { const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(...P[i].map((v, k) => v - P[i - 1][k]))); const C = P[0].map((_, k) => { const n = P.length, q = P.map(p => p[k]); return u => { const s = u * L[n - 1]; let i = 0; while (i < n - 2 && s > L[i + 1]) i++; const a = q[i - 1] ?? 2 * q[i] - q[i + 1], b = q[i], c = q[i + 1], d = q[i + 2] ?? 2 * c - b, t = (s - L[i]) / (L[i + 1] - L[i] || 1); return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); }; }); return u => C.map(f => f(u)); };
const rr = (x, y, cx, cy, hx, hy, r) => { const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };   // distance to a rounded rectangle

const rim = (cx, cz, hx, hz, r) => { const P = []; for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, HP], [-1, -1, PI], [1, -1, PI * 1.5]]) for (let i = 0; i <= 8; i++) { const a = a0 + HP * i / 8; P.push([cx + sx * (hx - r) + Math.cos(a) * r, cz + sz * (hz - r) + Math.sin(a) * r]); } P.push(P[0]); return P.flatMap((p, i) => { const q = P[i + 1]; if (!q) return [p]; const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.05)); return Array.from({ length: n }, (_, j) => [p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n]); }); };   // ...and the same shape as points, all the way round

const CHROME = { m: 1, g: 1, tint: 0xd8dce0 }, TYRE = { m: 0, g: 0.06, tint: 0x18181a }, BLACK = { m: 0, g: 0.05, tint: 0x0c0c0d }, STEEL = { m: 0.6, g: 0.6, tint: 0x808488 };
export class CarShop {
  constructor(k) { this.k = k; this.B = k.bucket('m_car'); this.A = []; this.G = k.bucket('m_carglass'); this.GA = []; }
  // (one car ends here: each is its own piece, so the ones behind you aren't drawn. Its triangles go plain rounds | body | fine rounds, so close to or far off is only a matter of where to start and stop)
  mark() { const I = this.B.I, a = this.from ?? 0, body = I.splice(a), lo = this.lo ?? [], hi = this.hi ?? []; for (const L of [lo, body, hi]) for (const i of L) I.push(i); (this.cuts ??= []).push([a, a + lo.length, a + lo.length + body.length, I.length]); this.from = I.length; this.lo = []; this.hi = []; }
  two(f) { this.L = this.lo ??= []; f(0); this.L = this.hi ??= []; f(1); this.L = null; }
  at(x, y, z, ry) { this.M = [x, y, z, Math.cos(ry), Math.sin(ry)]; }
  // a surface P(u, v) -> [x, y, z] in the car's own frame (x left, y up, z forward)
  surf(P, nu, nv, o = {}) {
    const [X, Y, Z, C, S] = this.M, B = o.glass ? this.G : this.B, A = o.glass ? this.GA : this.A, us = o.us ?? (i => i / nu), b = B.n, e = 1e-3, pts = [], nor = []; let vote = 0; const mid = [0, 0, 0];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = P(us(i), j / nv); pts.push(p); for (const c of [0, 1, 2]) mid[c] += p[c]; } for (const c of [0, 1, 2]) mid[c] /= pts.length;
    for (let j = 0, q = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, q++) {
      const u = clamp(us(i), e * 2, 1 - e * 2), v = clamp(j / nv, e * 2, 1 - e * 2), a = P(u - e, v), c = P(u + e, v), d = P(u, v - e), f = P(u, v + e), U = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], V = [f[0] - d[0], f[1] - d[1], f[2] - d[2]];
      let n = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]]; const l = Math.hypot(...n); n = l > 1e-13 ? n.map(t => t / l) : [0, 1, 0]; nor.push(n); const p = pts[q], r = o.c ? o.c(p) : mid; vote += n[0] * (p[0] - r[0]) + n[1] * (p[1] - r[1]) + n[2] * (p[2] - r[2]);
    }
    const sg = (vote < 0 ? -1 : 1) * (o.flip ? -1 : 1), M = o.mat ?? BLACK, cuts = [];
    pts.forEach((p, q) => { const n = nor[q], wx = X + p[0] * C + p[2] * S, wz = Z - p[0] * S + p[2] * C, cut = o.cut ? o.cut(p) : 1, mt = typeof M === 'function' ? M(p) : M, t = lin(mt.tint), sh = mt.sh ?? 1; cuts.push(cut);
      B.v(wx, Y + p[1], wz, sg * (n[0] * C + n[2] * S), sg * n[1], sg * (-n[0] * S + n[2] * C), 0.5, 0.5, t.map(v => v * sh)); A.push(cut, o.line ? o.line(p) : 1, mt.m ?? 0, (mt.g ?? 0.1) + (o.trim ? 2 : 0)); });
    const w = nu + 1, out = !o.glass && this.L || B.I; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, q = a + w; if (cuts[a] < 0 && cuts[a + 1] < 0 && cuts[q] < 0 && cuts[q + 1] < 0) continue; if (sg > 0) out.push(b + a, b + a + 1, b + q, b + a + 1, b + q + 1, b + q); else out.push(b + a, b + q, b + a + 1, b + a + 1, b + q, b + q + 1); }
  }
  // turned about an axis ('x' or 'z') through c: prof = [[radius, along], ...]
  rev(c, ax, prof, seg, mat, o = {}) { if (!this.L && o.lod !== false) return this.two(k => this.rev(c, ax, prof, k ? Math.round(seg * 1.55) : Math.max(8, Math.round(seg * 0.6)), mat, k ? o : { ...o, n: Math.max(prof.length - 1, Math.round((o.n ?? (prof.length - 1) * 1.6) * 0.6)) })); const f = path(prof); this.surf((u, v) => { const [r, a] = f(u), t = v * TAU; return ax === 'x' ? [c[0] + a, c[1] + Math.sin(t) * r * (o.sy ?? 1), c[2] + Math.cos(t) * r] : [c[0] + Math.cos(t) * r * (o.sx ?? 1), c[1] + Math.sin(t) * r * (o.sy ?? 1), c[2] + a]; }, o.n ?? Math.ceil((prof.length - 1) * 1.6), seg, { mat, ...o }); }
  tube(pts, r, mat, o = {}) { const f = path(pts), ry = o.ry ?? r, n0 = o.n ?? Math.max(2, (pts.length - 1) * 3), rd = o.cap !== false; let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(...pts[i].map((q, k) => q - pts[i - 1][k])); const ce = Math.min(0.4, Math.max(r, Math.min(ry, r * 2)) / len), E = [0.02, 0.3, 1], us = []; if (rd) us.push(...E.map(q => ce * q)); for (let i = rd ? 1 : 0; i <= (rd ? n0 - 1 : n0); i++) { const q = i / n0; if (!rd || q > ce * 1.2 && q < 1 - ce * 1.2) us.push(q); } if (rd) us.push(...[...E].reverse().map(q => 1 - ce * q)); const n = us.length - 1; this.surf((u, v) => { const p = f(u), q = f(Math.min(1, u + 0.01)), s = f(Math.max(0, u - 0.01)), T = [q[0] - s[0], q[1] - s[1], q[2] - s[2]], l = Math.hypot(...T) || 1, t = T.map(a => a / l); let R = o.wide ?? [t[2], 0, -t[0]]; let m = Math.hypot(...R); if (m < 0.1) { R = [1, 0, 0]; m = 1; } R = R.map(a => a / m); const Q = [R[1] * t[2] - R[2] * t[1], R[2] * t[0] - R[0] * t[2], R[0] * t[1] - R[1] * t[0]], a = v * TAU, e = !rd ? 1 : Math.sqrt(Math.max(0.0004, 1 - (1 - Math.min(1, Math.min(u, 1 - u) / ce)) ** 2)), c = Math.cos(a) * r * e, s2 = Math.sin(a) * ry * e; return [p[0] + R[0] * c + Q[0] * s2, p[1] + R[1] * c + Q[1] * s2, p[2] + R[2] * c + Q[2] * s2]; }, n, o.seg ?? 6, { mat, us: i => us[i], c: p => { let b = null, bd = 1e9; for (let i = 0; i <= 12; i++) { const q = f(i / 12), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d < bd) { bd = d; b = q; } } return b; }, ...o }); }
  bar(a, b, r, mat) { const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...t) || 1, d = t.map(v => v / l), h = Math.abs(d[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]; let R = [d[1] * h[2] - d[2] * h[1], d[2] * h[0] - d[0] * h[2], d[0] * h[1] - d[1] * h[0]]; const m = Math.hypot(...R); R = R.map(v => v / m); const Q = [d[1] * R[2] - d[2] * R[1], d[2] * R[0] - d[0] * R[2], d[0] * R[1] - d[1] * R[0]]; this.surf((u, v) => { const g = v * TAU, c = Math.cos(g) * r, s = Math.sin(g) * r; return [0, 1, 2].map(i => a[i] + t[i] * u + R[i] * c + Q[i] * s); }, 1, 3, { mat }); }
  // a soft box
  blob(c, h, mat, o = {}) { const n = 2 / (o.e ?? 4), f = (v, q) => Math.sign(v) * Math.pow(Math.abs(v), q), t = o.rx ?? 0, ct = Math.cos(t), st = Math.sin(t); this.surf((u, v) => { const a = (u - 0.5) * PI, b = v * TAU, ca = f(Math.cos(a), n), x = h[0] * ca * f(Math.cos(b), n), z = h[2] * ca * f(Math.sin(b), n), y = h[1] * f(Math.sin(a), n); return [c[0] + x, c[1] + y * ct - z * st, c[2] + y * st + z * ct]; }, o.nu ?? 8, o.nv ?? 12, { mat, ...o }); }

  // ------------------------------------------------------------ parts every car has
  wheel(x, z, R, w, o = {}) {
    const e = Math.sign(x), rr0 = o.rim ?? R * 0.66, c = [x, o.y ?? R, z], WW = o.white, f = path([[rr0, -w * 0.36], [rr0 + 0.02, -w * 0.46], [(rr0 + R) / 2, -w * 0.54], [R - 0.022, -w * 0.45], [R, -w * 0.2], [R, w * 0.2], [R - 0.022, w * 0.45], [(rr0 + R) / 2, w * 0.54], [rr0 + 0.02, w * 0.46], [rr0, w * 0.36]]);
    this.two(k => this.surf((u, v) => { const [r, a] = f(u), t = v * TAU; return [c[0] + a, c[1] + Math.sin(t) * r, c[2] + Math.cos(t) * r]; }, k ? 11 : 8, k ? 44 : 26, { c: () => c, mat: p => { const r = Math.hypot(p[1] - c[1], p[2] - c[2]); return WW && (p[0] - c[0]) * e > w * 0.3 && r > rr0 + 0.028 && r < R - 0.028 ? { m: 0, g: 0.08, tint: 0xd8d2c4 } : TYRE; } }));
    this.rev(c, 'x', [[rr0 + 0.012, -w * 0.4], [rr0 - 0.008, -w * 0.33], [rr0 - 0.034, -w * 0.12], [rr0 - 0.034, w * 0.12], [rr0 - 0.008, w * 0.33], [rr0 + 0.012, w * 0.4]], 20, o.solid ? o.solid : CHROME, { flip: true, n: 6, c: () => c });
    this.rev([c[0] - e * w * 0.16, c[1], c[2]], 'x', [[0.02, 0], [rr0 * 0.72, 0.001], [rr0 * 0.74, -e * 0.05]], 16, { m: 0.2, g: 0.2, tint: 0x24221f }, { n: 3, lod: false, c: () => [0, c[1], c[2]] });   // the brake drum
    if (o.disc) { this.rev([c[0] + e * w * 0.2, c[1], c[2]], 'x', [[rr0, 0], [rr0 * 0.8, e * 0.012], [rr0 * 0.55, -e * 0.004], [rr0 * 0.45, e * 0.018], [0.08, e * 0.03]], 24, o.disc, { n: 12, c: () => [0, c[1], c[2]] }); this.rev([c[0] + e * (w * 0.2 + 0.015), c[1], c[2]], 'x', [[0.1, 0], [0.095, e * 0.02], [0.05, e * 0.034], [0.002, e * 0.036]], 18, CHROME, { c: () => [0, c[1], c[2]] }); return; }
    const N = o.spokes ?? 32; for (let i = 0; i < N; i++) { const a = i / N * TAU, k = i & 1 ? 0.28 : -0.28, out = (i >> 1) & 1, hx = c[0] + e * (out ? w * 0.36 : -w * 0.06), r0 = out ? 0.03 : 0.05; this.bar([hx, c[1] + Math.sin(a + k) * r0, c[2] + Math.cos(a + k) * r0], [c[0] + e * w * (out ? 0.02 : 0.1), c[1] + Math.sin(a) * (rr0 - 0.03), c[2] + Math.cos(a) * (rr0 - 0.03)], 0.0028, CHROME); }
    this.rev(c, 'x', [[0.055, -e * w * 0.12], [0.05, 0], [0.032, e * w * 0.2], [0.032, e * w * 0.4], [0.042, e * w * 0.44], [0.034, e * w * 0.54], [0.002, e * w * 0.57]], 12, CHROME, { c: () => c }); for (const s of [0, 1, 2]) { const a = s / 3 * TAU + x * 3 + z; this.blob([c[0] + e * w * 0.5, c[1] + Math.sin(a) * 0.05, c[2] + Math.cos(a) * 0.05], [0.009, 0.02, 0.02], CHROME, { nu: 4, nv: 6, e: 2.4 }); }   // the hub and its knock-off
  }
  lamp(c, r, o = {}) {   // a headlamp looking forward
    const D = o.depth ?? r * 1.1; if (D > 0) this.rev(c, 'z', [[0.003, -D], [r * 0.5, -D * 0.86], [r * 0.9, -D * 0.4], [r, 0]], 18, o.body ?? CHROME, { c: () => c });
    this.rev(c, 'z', [[r * 0.99, -0.012], [r * 1.06, 0], [r * 1.03, 0.014], [r * 0.93, 0.012]], 20, CHROME, { c: () => [c[0], c[1], c[2] - 0.2] }); this.rev(c, 'z', [[r * 0.95, 0.006], [r * 0.7, 0.028], [r * 0.35, 0.04], [0.0004, 0.044]], 18, { m: 0.55, g: 1, tint: o.tint ?? 0xd8dccc }, { c: () => [c[0], c[1], c[2] - 0.4] });
  }
  tail(c, r, o = {}) { if (o.on !== false) c = [c[0], c[1], this.back(Math.abs(c[0]) + r, c[1]) - 0.004]; this.rev(c, 'z', [[r * 1.12, 0.05], [r * 1.14, 0]], 14, CHROME, { c: () => [c[0], c[1], c[2] + 0.02] }); this.rev(c, 'z', [[r * 1.15, 0.012], [r * 1.12, -0.012], [r * 0.96, -0.014]], 14, CHROME, { c: () => [c[0], c[1], c[2] + 0.2] }); this.rev(c, 'z', [[r, -0.004], [r * 0.7, -0.03], [0.002, -0.04]], 14, { m: 0.15, g: 1, tint: o.tint ?? 0x8a0a08 }, { c: () => [c[0], c[1], c[2] + 0.3] }); }
  seat(x, z, y, mat, w = 0.23, h = 0.46) {   // pleated leather
    this.cushion([x, y, z], w, 0.25, 0.075, HP, mat); this.cushion([x, y + h * 0.56, z - 0.27 - h * 0.1], w, h * 0.54, 0.068, -0.2, mat);
  }
  // one padded piece: rounded all round, its face in soft rolls with a stitched groove between, a plain roll along the top. rx tips it: 0 upright, HP lying down (its face up)
  cushion(c, w, h, th, rx, mat) {
    const N = Math.max(3, Math.round(w * 2 / 0.068)), nf = N * 4, nb = 4, nv = nf + nb, r = Math.min(0.055, th * 0.8), ct = Math.cos(rx), st = Math.sin(rx), R = [];
    R.push([0, -h], [0.75, -h + r * 0.34], [1, -h + r], [1, 0.2 * h], [1, 0.52 * h], [1, 0.62 * h], [1, 0.72 * h]); for (const a of [1, 0.72, 0.38]) R.push([Math.sin(a * HP), h - r * (1 - Math.cos(a * HP))]); R.push([0, h]);
    const D = path(R.map(([k, y2]) => [k, y2])), us = []; { const L = [0]; for (let i = 1; i < R.length; i++) L.push(L[i - 1] + Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1])); for (const l of L) us.push(l / L[L.length - 1]); }
    this.surf((u, v) => { const [k0, yy] = D(u), k = clamp(k0, 0, 1), wi = w - r * (1 - k), front = v <= nf / nv, q = front ? v * nv / nf : 1 - (v * nv - nf) / nb, t = q * 2 - 1, xx = t * wi, ed = pw(1 - pw(Math.abs(t), 7), 0.5), top = 1 - ss((yy / h - 0.5) / 0.24), roll = front ? Math.sqrt(Math.abs(Math.sin(PI * N * q))) * 0.02 * top + 0.02 * (1 - top) : 0, zz = (front ? 1 : -1) * th * ed * (0.02 + 0.98 * k) * (front ? 0.78 : 0.7) + roll * k * ed; return [c[0] + xx, c[1] + yy * ct + zz * st, c[2] - yy * st + zz * ct].map((e, i) => i === 2 && rx === HP ? c[2] + yy : e); }, us.length - 1, nv, { us: i => us[i], mat, c: () => c });
  }
  helm(x, y, z, o = {}) { const t = o.tilt ?? 0.42, R = 0.185, ct = Math.cos(t), st = Math.sin(t), P = (a, r, q = 0) => [x + Math.cos(a) * r, y + Math.sin(a) * r * ct + q * st, z + Math.sin(a) * r * st * -1 * -1 - q * ct]; const rim = []; for (let i = 0; i <= 20; i++) rim.push(P(i / 20 * TAU, R)); this.tube(rim, 0.012, o.wood ?? { m: 0, g: 0.7, tint: 0x6a3a1c }, { n: 24, seg: 6, cap: false }); for (const a of [HP + PI, 0.25, PI - 0.25]) this.bar(P(a, 0.02), P(a, R), 0.006, CHROME); this.blob(P(0, 0), [0.03, 0.03, 0.03], BLACK, { nu: 5, nv: 8, e: 2 }); this.bar(P(0, 0), [x, y - 0.18, z + 0.5], 0.016, BLACK); }
  dash(y0, z, w, mat, z1, roofed) { const top = x => roofed ? y0 : Math.min(y0, this.topY(z, x) - 0.012); this.surf((u, v) => { const t = u * 2 - 1, x = t * w * (roofed ? 0.92 : 1.06), ya = top(x) - 0.004, q = z - 0.026 + (z1 + 0.06 - z + 0.026) * v; return [x, Math.min(ya, ya + (Math.min(ya, this.topY(q, x) - 0.014) - ya) * Math.min(1, v * 1.6)), q]; }, 12, 5, { mat: { m: 0, g: 0.12, tint: 0x17120f }, c: () => [0, -9, z] }); this.surf((u, v) => { const a = v * PI * 0.8, x = (u - 0.5) * 2 * w; return [x, top(x) - 0.2 + 0.2 * Math.sin(Math.min(HP, a)), z + 0.04 - 0.07 * Math.sin(a)]; }, 12, 6, { mat, c: () => [0, y0 - 0.2, z + 1] }); for (const [i, r] of [[-0.26, 0.032], [-0.36, 0.05], [-0.47, 0.05], [0, 0.03], [0.09, 0.03]]) if (Math.abs(i) + r * 1.2 < w) this.rev([-i, top(-i) - 0.1, z - 0.028], 'z', [[r * 1.12, 0.006], [r * 1.1, -0.008], [r * 0.96, -0.006], [0.002, -0.005]], 12, { m: 0.3, g: 0.9, tint: 0x2a2c2c }, { c: () => [-i, top(-i) - 0.1, z + 0.3] }); }

  // ------------------------------------------------------------ a body all in one (the fifties and sixties)
  // S: zf, zr (ends), w, ym (widest), yb (sill), yt (the top line) as curves of z; cf/cr: the wings' crests
  body(S) {
    const L = S.zf - S.zr, df = S.df ?? 0.5, dr = S.dr ?? 0.5, nt = S.nt ?? 2.6, ef = z => { const d = S.zf - z, g = z - S.zr, a = d < df ? pw(1 - pw(1 - d / df, 2.2), 1 / 2.2) : 1, b = g < dr ? pw(1 - pw(1 - g / dr, 2.2), 1 / 2.2) : 1; return [a * (S.sq ?? 0) + a * (1 - (S.sq ?? 0)), b]; };
    const yc = S.yc ?? (() => 0.5), crest = S.crest ?? (() => 0);
    const at = (z, s) => { const [a, b] = ef(z), e = Math.min(a, b), W = Math.max(0.004, S.w(z) * (0.25 * e + 0.75 * e * e ** 0)), c = yc(z), sh = v => c + (v - c) * e, ym = sh(S.ym(z)), yt = sh(S.yt(z)), yb = sh(S.yb(z)); if (s < 0.26) { const q = s / 0.26; const U = S.under ?? 0.94; return [W * (U + (1 - U) * Math.sin(q * HP)), yb + (ym - yb) * q]; } const q = (s - 0.26) / 0.74, A = q * HP, x = W * pw(Math.cos(A), 2 / nt), y = ym + (yt - ym) * pw(Math.sin(A), 2 / nt), r = x / W; return [x, y + crest(z) * e * Math.exp(-(((r - (S.cx ?? 0.76)) / (S.cs ?? 0.2)) ** 2)) * Math.min(1, q * 3)]; };
    this.sec = at; this.S = S; const bis = (f, lo, hi) => { for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (f(m)) lo = m; else hi = m; } return lo; };
    this.side = (z, y) => at(z, bis(s => at(z, s)[1] < y, 0, 0.97))[0]; this.topY = (z, x) => at(z, bis(s => at(z, s)[0] > Math.abs(x), 0.26, 1))[1];   // where the bodywork is: how far out at this height, how high this far out
    this.nose = (x, y) => bis(z => at(z, 0)[1] < y && at(z, 0.999)[1] > y && this.side(z, y) > Math.abs(x), S.zf - 0.8, S.zf); this.back = (x, y) => -bis(z => at(-z, 0)[1] < y && at(-z, 0.999)[1] > y && this.side(-z, y) > Math.abs(x), -S.zr - 0.8, -S.zr);
    this.strip = (e, za, zb, yy, r, mat = CHROME, o = {}) => { const P2 = [], n = o.k ?? 14; for (let i = 0; i <= n; i++) { const z = za + (zb - za) * i / n, y = typeof yy === 'function' ? yy(z) : yy; P2.push([e * (this.side(z, y) + (o.up ?? 0.002)), y, z]); } this.tube(P2, r, mat, { seg: 6, n: Math.ceil(n * 1.3), ...o }); }; const us = u => S.zr + L * (0.5 - 0.5 * Math.cos(u * PI) * 0.75 + (u - 0.5) * 0.25), rows = (S.nv ?? 32) / 2, seen = new Map(), low = z => { let s = seen.get(z); if (s === undefined) seen.set(z, s = bis(q => at(z, q)[1] < S.two[2](z) - 0.019, 0, 1)); return s; }, kr = S.two ? Math.round(low(S.axles[0][0]) * rows) / rows : 0, snap = (z, s) => { if (!S.two) return s; const m = clamp(low(z), kr - 0.9 / rows, kr + 0.9 / rows); return s < kr ? s / kr * m : m + (s - kr) / (1 - kr) * (1 - m); }, P = (u, v) => { const z = us(u), t = v * 2 - 1, [x, y] = at(z, snap(z, 1 - Math.abs(t))); return [Math.sign(t) * -x, y, z]; };
    const ax = S.axles, R = S.arch, holes = S.holes ?? (() => 1), cut = p => { let d = holes(p); if (Math.abs(p[0]) > 0.3) for (const [z, yc2] of ax) if (!S.skirt || z > 0) d = Math.min(d, Math.hypot(p[2] - z, p[1] - yc2) - R); if (S.mouth && p[2] > S.zf - 0.6) d = Math.min(d, (Math.hypot(p[0] / S.mouth[1], (p[1] - S.mouth[0]) / S.mouth[2]) - 1) * S.mouth[2]); return d; };
    const skin = (mat, k) => this.surf(P, S.nu ?? 58, S.nv ?? 32, { mat, cut: k ? p => Math.min(cut(p), k(p)) : cut, line: S.line, c: p => [0, yc(p[2]), p[2]] });
    if (S.two) { skin(S.two[0], p => p[1] - S.two[2](p[2])); skin(S.two[1], p => S.two[2](p[2]) - p[1]); } else skin(S.paint);   // (two colours: the same skin twice, each cut off at the line, so the edge is exact)
    for (const [z, y0] of ax) if (!S.skirt || z > 0) for (const e of [-1, 1]) {   // the arches: a rolled lip, and the dark inside
      const X = a => { const y = y0 + Math.sin(a) * R, zz = z + Math.cos(a) * R; let lo = 0, hi = 0.9; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (at(zz, m)[1] < y) lo = m; else hi = m; } return [e * (at(zz, lo)[0] + 0.002), y, zz]; };
      const a0 = Math.asin(clamp((S.yb(z) - y0) / R, -1, 1)) + 0.02, end = d => { let a = HP; while (Math.abs(a - HP) < 2.1 && y0 + Math.sin(a) * R > at(z + Math.cos(a) * R, 0)[1] + 0.016) a += d * 0.02; return a; }, aa = end(-1), ab = end(1), pts = []; for (let i = 0; i <= 26; i++) pts.push(X(aa + (ab - aa) * i / 26)); this.tube(pts, S.lip ?? 0.011, S.lipMat ?? S.paint, { n: 34, seg: 6 });
      this.surf((u, v) => { const a = a0 + 0.06 + (PI - 2 * a0 - 0.12) * u, w = at(z, 0.3)[0], xo = Math.abs(X(a)[0]) - 0.02; const zz = z + Math.cos(a) * (R + 0.012), x = w * 0.45 + (xo - w * 0.45) * v; return [e * x, Math.min(y0 + Math.sin(a) * (R + 0.012), this.topY(zz, x) - 0.015), zz]; }, 16, 4, { mat: BLACK, flip: true, c: () => [0, y0, z] }); this.surf((u, v) => { const zz = z - R + v * 2 * R, yb = S.yb(zz) + 0.025, x = S.w(z) * 0.46; return [e * x, yb + u * (Math.min(y0 + R, this.topY(zz, x) - 0.015) - yb), zz]; }, 1, 8, { mat: BLACK, c: () => [0, 0.3, z] });
    }
    if (ax.length) for (const [za, zb] of [[S.zr, S.zr + 0.7], [S.zf - 0.55, S.zf]]) this.surf((u, v) => { const z = za + (zb - za) * v, [x, y] = at(z, 0); return [(u * 2 - 1) * x, y - 0.02 * (1 - (u * 2 - 1) ** 2) * ef(z)[za < 0 ? 1 : 0], z]; }, 6, 8, { mat: S.paint, cut, c: p => [0, 9, p[2]] });   // the underside of the nose and tail, painted
    this.surf((u, v) => { const z = S.zr + 0.25 + (L - 0.5) * v; return [(u - 0.5) * 1.5 * at(z, 0)[0], at(z, 0)[1] + 0.012, z]; }, 1, 12, { mat: BLACK, c: p => [p[0], 9, p[2]] });   // its floor
    return P;
  }
  // the top: roof, pillars and glass in one skin. C: z0 (tail) .. z1 (screen's foot), y(z), y0(z) the waist, w(z)
  cabin(C) {
    this.S.cab = true; const n = C.n ?? 3.4, tum = C.tum ?? 0.2, N = 200, st = [0]; const Y = C.y; let pz = C.z0, py = Y(C.z0); const T = [0]; for (let i = 1; i <= N; i++) { const z = C.z0 + (C.z1 - C.z0) * i / N, y = Y(z); T.push(T[i - 1] + Math.hypot(z - pz, y - py)); pz = z; py = y; }
    const zu = u => { const s = u * T[N]; let i = 0; while (i < N - 1 && T[i + 1] < s) i++; return C.z0 + (C.z1 - C.z0) * (i + (s - T[i]) / (T[i + 1] - T[i] || 1)) / N; };
    const P = k => (u, v) => { const z = zu(u), t = v * 2 - 1, A = Math.pow(1 - Math.abs(t), 1.6) * HP, y0 = C.y0(z) - 0.06, H = Math.max(0.002, Y(z) - y0), r = pw(Math.sin(A), 2 / n), x = C.w(z) * pw(Math.cos(A), 2 / n) * (1 - tum * r * H / C.H), b = (C.bow ?? 0.1) * (x / C.w(z)) ** 2 * ss((z - C.mid) / (C.z1 - C.mid)); return [Math.sign(t) * -x * k, y0 + H * r * k + 0, z - b]; };
    const mx = (...A) => { let m = A[0]; for (let i = 1; i < A.length; i++) { const b = A[i], h = Math.max(0, 0.05 - Math.abs(m - b)) / 0.05; m = Math.max(m, b) + h * h * 0.0125; } return m; };   // (a soft corner where two edges meet)
    const win = p => { const z = p[2], y0 = C.y0(z), top = Y(z), x = Math.abs(p[0]), w = C.w(z) * (1 - tum * 0.6 * (p[1] - y0) / C.H), xm = w * (C.xm ?? 0.8), g = C.gap ?? 0.045; let d = 9;
      for (const [a, b, lo] of C.side) d = Math.min(d, mx(y0 + (lo ?? g) - p[1], a - z, z - b, xm + 0.028 - x, p[1] - (C.roof - (C.rail ?? 0.05)), z > C.mid ? p[1] - (top - 0.055) : -1));
      d = Math.min(d, mx(x - xm, y0 + g - p[1], p[1] - (C.roof - 0.055), C.zs - z, C.split ? 0.012 - x : -1)); if (C.back) d = Math.min(d, mx(x - xm * (C.bx ?? 0.9), C.back[0] - p[1], p[1] - C.back[1], z - C.back[2], C.split ? 0.012 - x : -1)); return d; };
    for (const v of [0, 1]) this.surf((u, q) => { const a = P(1)(0.02 + u * 0.975, v), y = Math.min(a[1], this.topY(a[2], a[0]) - 0.012), k = 1 + 0.05 * q * q; return [a[0] * k, a[1] + 0.012 + (Math.min(y, this.topY(a[2], a[0] * k) - 0.012) - a[1] - 0.012) * q, a[2]]; }, 30, 3, { mat: C.paint, c: p => [0, p[1], p[2]] });   // down to the bodywork, wherever that is
    this.two(k => this.surf(P(1), k ? 84 : 34, k ? 56 : 24, { mat: C.paint, cut: win, trim: C.trim !== false, c: p => [0, C.y0(p[2]), p[2]], line: C.line }));
    this.surf(P(0.992), 36, 28, { glass: true, mat: { m: 0, g: 1, tint: 0xffffff }, cut: p => 0.012 - win(p), c: p => [0, C.y0(p[2]), p[2]] });
    this.surf((u, v) => { const p = P(0.975)(0.02 + u * 0.96, v); return p; }, 28, 22, { mat: C.lining ?? { m: 0, g: 0.02, tint: 0xa89878 }, cut: p => win([p[0] / 0.975, p[1], p[2]]) - 0.01, flip: true, c: p => [0, C.y0(p[2]), p[2]] });
  }
  cockpit(S) {   // what shows through the glass or over the side: tub, seats, dash, wheel
    const { z0, z1, w, fl, leather, wood } = S, under = (x, y, z) => Math.min(y, Math.max(fl, this.topY(z, x) - 0.014)); this.surf((u, v) => { const t = u * 2 - 1, x = Math.sign(t) * w * Math.min(1, Math.abs(t) * 1.8), y = fl + Math.max(0, Math.abs(t) - 0.555) / 0.445 * (S.top - fl), z = z0 + (z1 - z0) * v; return [x, S.roofed ? y : under(x, y, z), z]; }, 18, 10, { mat: { m: 0, g: 0.08, tint: S.carpet ?? 0x2a1c16 }, flip: true, c: p => [0, S.top, p[2]] });
    for (const z of [z0, z1]) this.surf((u, v) => { const x = (u * 2 - 1) * w; return [x, fl + ((S.roofed ? S.top : under(x, S.top, z)) - fl) * v, z]; }, 12, 1, { mat: BLACK, c: () => [0, fl, z > (z0 + z1) / 2 ? 99 : -99], flip: false });
    for (const r of S.rows) for (const x of [-S.sx, S.sx]) this.seat(x, r, fl + 0.2, leather, S.sw ?? 0.22, S.sh ?? 0.46); if (S.bench != null) for (const x of [-0.34, 0, 0.34]) this.seat(x, S.bench, fl + 0.22, leather, 0.17, S.sh ?? 0.46);
    this.dash(S.dy, S.dz, w * (S.dw ?? 0.98), wood, z1, this.S.cab); this.helm(S.hx ?? 0.33, S.dy - 0.02, S.dz - 0.2); this.bar([0, fl, S.dz - 0.3], [0.02, fl + 0.26, S.dz - 0.36], 0.008, CHROME); this.blob([0.02, fl + 0.28, S.dz - 0.365], [0.022, 0.022, 0.022], { m: 0, g: 0.8, tint: 0x1a1a1a }, { nu: 5, nv: 8, e: 2 }); this.blob([0, fl + 0.06, (z0 + z1) / 2], [0.1, 0.09, (z1 - z0) * 0.46], { m: 0, g: 0.05, tint: S.carpet ?? 0x2a1c16 }, { nu: 5, nv: 8 });
  }
  mouth(o = {}) {   // a mouth cut in the nose (S.mouth: its height, half width, half height): a chrome ring lying on the paint, a dark throat, bars set back in it
    const [y, a, b] = this.S.mouth, M = 48, Z = []; for (let i = 0; i <= M; i++) { const t = i / M * TAU; Z.push(this.nose(Math.cos(t) * a, y + Math.sin(t) * b)); } for (let k = 0; k < 4; k++) { const Q = Z.slice(0, M); for (let i = 0; i < M; i++) Z[i] = (Q[(i + M - 1) % M] + 2 * Q[i] + Q[(i + 1) % M]) / 4; Z[M] = Z[0]; } const zt = t => { const q = ((t / TAU) % 1 + 1) % 1 * M, i = Math.floor(q), f = q - i; return Z[i] * (1 - f) + Z[(i + 1) % M] * f; };
    const pts = []; for (let i = 0; i <= M; i++) { const t = i / M * TAU; pts.push([Math.cos(t) * a, y + Math.sin(t) * b, Z[i] + 0.001]); } this.tube(pts, 0.013, CHROME, { n: 60, seg: 8, cap: false });
    this.surf((u, v) => { const t = v * TAU, k = u < 0.5 ? 1 - u * 0.1 : (1 - u) * 1.9, d = Math.min(1, u * 2) * 0.16; return [Math.cos(t) * a * k, y + Math.sin(t) * b * k, zt(t) - d]; }, 6, 36, { mat: BLACK, c: () => [0, y, 9] });
    const at = (x, s) => zt(Math.atan2(s * Math.sqrt(Math.max(0, 1 - (x / a) ** 2)), x / a)); for (let x = -a + (o.gap ?? 0.04); x < a - 0.01; x += o.gap ?? 0.04) { const h = b * Math.sqrt(1 - (x / a) ** 2) * 0.99; this.bar([x, y - h, at(x, -1) - 0.02], [x, y + h, at(x, 1) - 0.02], 0.004, CHROME); }
    if (o.cross) for (let q = -b + 0.035; q < b - 0.01; q += 0.035) { const h = a * Math.sqrt(1 - (q / b) ** 2) * 0.98, f = (q + b) / (2 * b), P = []; for (let i = 0; i <= 10; i++) { const x = (i / 5 - 1) * h; P.push([x, y + q, at(x, -1) * (1 - f) + at(x, 1) * f - 0.024]); } this.tube(P, 0.0035, CHROME, { seg: 4, n: 12, cap: false }); }
  }
  bumper(z, y, w, o = {}) { const e = Math.sign(z), P = []; for (let i = 0; i <= 10; i++) { const t = i / 10 * 2 - 1; P.push([t * w, y + (o.sag ?? 0), z - e * ((o.curve ?? 0.12) * t * t + pw((Math.abs(t) - 0.82) / 0.18, 1.6) * (o.wrap ?? 0.16))]); } if (o.split) { for (const s of [-1, 1]) { const q = P.filter(p => p[0] * s > o.split).sort((a, b) => Math.abs(a[0]) - Math.abs(b[0])); this.tube(q, 0.018, CHROME, { ry: o.h ?? 0.036, seg: 8, n: 10 }); } } else this.tube(P, 0.02, CHROME, { ry: o.h ?? 0.045, seg: 8, n: 22 });
    for (const s of o.riders ? [-1, 1] : []) this.blob([s * o.riders, y + 0.02, z + e * 0.012], [0.026, 0.085, 0.034], CHROME, { nu: 8, nv: 10, e: 2.6 }); }
  // a thirties wing: a strip swept along a side-view line, crowned, its outer edge rolled under
  wing(e, pts, x0, x1, mat, o = {}) {
    const f = path(pts), w = x1 - x0, hw = w / 2; let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); const rt = Math.min(0.3, hw * 1.15 / len), nose = o.nose !== false, sg = 1;
    const plan = u => { const g = d => Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, d / rt)) ** 2)); return Math.max(0.03, Math.min(nose ? g(u) : 1, o.tail ? g(1 - u) : 1)); };   // a round end, as seen from above
    const P = lift => (u, v) => { const p = f(u), a = f(Math.max(0, u - 0.01)), b = f(Math.min(1, u + 0.01)); let tz = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tz, ty) || 1; tz /= l; ty /= l; const nz = ty, ny = -tz, q = plan(u), t = (v * 2 - 1), tt = t * q, rl = (o.roll ?? 0.07) * (nose ? 1 : ss(u / 0.25)) * (o.tail ? 1 : ss((1 - u) / 0.25)), x = x0 + hw + t * hw * q, h = (o.crown ?? 0.06) * (1 - tt * tt) - rl * pw(tt, 5) - (o.in ?? 0) * pw(-tt, 5) - lift; return [e * x, p[1] + sg * ny * h, p[0] + sg * nz * h]; };
    const us = [], n = o.n ?? 24; if (nose) for (const q of [0, 0.025, 0.09, 0.2, 0.36, 0.56, 0.78]) us.push(q * rt); for (let i = 0; i <= n; i++) { const q = i / n; if ((!nose || q >= rt) && (!o.tail || q <= 1 - rt)) us.push(q); } if (o.tail) for (const q of [0.78, 0.56, 0.36, 0.2, 0.09, 0.025, 0]) us.push(1 - q * rt);
    const s = { us: i => us[i], c: p => [p[0], o.cy ?? 0.1, o.cz ?? p[2]], ...o.s }; this.surf(P(0), us.length - 1, 8, { mat, ...s }); if (o.th === 0) return;
    this.surf(P(o.th ?? 0.016), us.length - 1, 4, { mat: { m: 0, g: 0.1, tint: 0x0a0c0b }, ...s, flip: true });   // its underside
    const E = [], md = P((o.th ?? 0.016) / 2); for (const v of nose ? [0, 1] : [1]) { const L = us.map(u => md(u, v)); if (nose && !v) L.reverse(); E.push(...(nose && v ? L.slice(1) : L)); } if (o.tail) { const L = us.map(u => md(u, 0)).reverse(); if (!nose) E.push(...L.slice(1)); }
    this.tube(E, (o.th ?? 0.016) * 0.62, mat, { seg: 5, n: E.length, cap: false });   // a wired edge, all the way round
  }
  // an upright radiator: a plated shell with a pointed or rounded shoulder, a dark core and slats
  grille(z, y0, y1, w, o = {}) {
    const h = y1 - y0, O = (t, k) => { const a = t * PI, n = 2 / (o.e ?? 4), c = Math.cos(a), x = -Math.sign(c) * Math.pow(Math.abs(c), n) * w * k; return [x * (0.86 + 0.14 * Math.min(1, Math.sin(a) * 1.4)), y0 + h * Math.pow(Math.sin(a), n) * (1 - (1 - k) * w / h) + (o.peak ?? 0) * Math.max(0, 1 - Math.abs(x) / (w * 0.9)) * Math.min(1, Math.sin(a) * 2)]; }, D = path([[1.0, -0.11], [1.0, -0.03], [0.985, 0], [0.94, 0.012], [0.885, 0.002], [0.87, -0.03]]);
    this.surf((u, v) => { const [k, d] = D(v), [x, y] = O(u, k); return [x, y, z + d]; }, 36, 10, { mat: CHROME, c: () => [0, (y0 + y1) / 2, z - 0.12] }); this.surf((u, v) => { const [x, y] = O(u, 0.88 * v); return [x, y, z - 0.03]; }, 24, 4, { mat: BLACK, c: () => [0, y0, z - 9] });
    for (let i = -(o.slats ?? 7); i <= (o.slats ?? 7); i++) { const x = i / ((o.slats ?? 7) + 1) * w * 0.87; let a = 0.5; for (let q = 0; q < 40; q++) { const t = q / 80; if (O(t, 0.87)[0] >= -Math.abs(x)) { a = t; break; } } this.bar([x, y0 + 0.005, z - 0.012], [x, O(a, 0.87)[1] - 0.005, z - 0.012], 0.0055, CHROME); }
    this.bar([-w * 0.86, y0, z - 0.02], [w * 0.86, y0, z - 0.02], 0.014, CHROME); this.rev([0, y1 + (o.peak ?? 0) - 0.005, z - 0.06], 'z', [[0.02, -0.02], [0.02, 0.02]], 10, CHROME); this.blob([0, y1 + (o.peak ?? 0) + 0.035, z - 0.075], [0.008, 0.03, 0.05], CHROME, { e: 2, rx: 0.5, nu: 6, nv: 8 });
  }
}

// ------------------------------------------------------------------ the five
const LEATHER = t => ({ m: 0, g: 0.22, tint: t }), WALNUT = { m: 0, g: 0.8, tint: 0x6a3c1e }, PAINT = (t, m = 0) => ({ m, g: 1, tint: t });
// a sixties fastback, deep red: long nose, oval mouth, a roof that runs out into the tail
export function gt(s) {
  const p = PAINT(0x5c060c), w = crv([[-2.2, 0.6], [-1.75, 0.78], [-1.1, 0.83], [-0.2, 0.8], [0.6, 0.79], [1.3, 0.8], [1.9, 0.68], [2.25, 0.5]]), yt = crv([[-2.2, 0.76], [-1.6, 0.84], [-0.9, 0.88], [0.3, 0.88], [0.8, 0.85], [1.5, 0.75], [2.0, 0.64], [2.25, 0.56]]);
  s.body({ zf: 2.25, zr: -2.2, df: 0.42, dr: 0.22, w, yt, ym: crv([[-2.2, 0.6], [-1, 0.57], [1, 0.53], [2.25, 0.48]]), yb: crv([[-2.2, 0.36], [-1.7, 0.24], [0, 0.18], [1.6, 0.22], [2.25, 0.34]]), yc: crv([[-2.2, 0.58], [2.25, 0.47]]), nt: 2.5, crest: crv([[-2.1, 0.02], [-1.2, 0.085], [-0.4, 0.02], [0.3, 0.005], [1.25, 0.075], [1.9, 0.07], [2.2, 0.02]]), axles: [[1.32, 0.325], [-1.12, 0.325]], arch: 0.372, paint: p, lip: 0.01,
    mouth: [0.475, 0.31, 0.098], holes: q => Math.max(rr(q[0], q[2], 0, -0.4, 0.5, 0.68, 0.2), 0.7 - q[1]), line: q => Math.min(Math.max(rr(q[2], q[1], -0.12, 0.56, 0.47, 0.3, 0.09), 0.45 - Math.abs(q[0])), Math.max(rr(q[0], q[2], 0, 1.24, 0.5, 0.56, 0.12), 0.6 - q[1])) });
  const y0 = crv([[-1.95, 0.775], [-1.2, 0.83], [0.3, 0.86], [0.75, 0.84]]);
  s.cabin({ z0: -1.95, z1: 0.72, zs: 0.02, mid: -0.2, H: 0.4, roof: 1.235, y0, y: crv([[-1.95, 0.79], [-1.5, 0.965], [-1.0, 1.12], [-0.45, 1.225], [-0.15, 1.235], [0.08, 1.2], [0.4, 1.03], [0.72, 0.85]]), w: crv([[-1.95, 0.44], [-1.3, 0.62], [-0.5, 0.685], [0.2, 0.68], [0.72, 0.62]]), bow: 0.2, tum: 0.26, side: [[-0.62, 0.5], [-1.02, -0.68, 0.07]], back: [0.93, 1.1, -0.95], bx: 0.92, paint: p, n: 3 });
  s.cockpit({ z0: -1.12, z1: 0.42, w: 0.62, fl: 0.24, top: 0.84, rows: [-0.4], sx: 0.31, leather: LEATHER(0x8a6438), wood: WALNUT, dy: 0.88, dz: 0.32, sh: 0.42 });
  s.mouth({ gap: 0.035, cross: true }); for (const e of [-1, 1]) { s.lamp([e * 0.565, 0.645, 2.0], 0.082, { depth: 0.16, body: p }); s.lamp([e * 0.5, 0.43, 2.1], 0.04, { depth: 0.06, tint: 0xe0c8a0 }); s.tail([e * 0.52, 0.66, -2.16], 0.042); s.tail([e * 0.42, 0.66, -2.175], 0.03, { tint: 0xa05a10 }); s.tube([[e * 0.3, 0.25, -1.2], [e * 0.3, 0.26, -1.9], [e * 0.3, 0.25, -2.13]], 0.026, CHROME, { seg: 8, cap: false });
    for (let i = 0; i < 4; i++) s.strip(e, 0.74 - i * 0.012, 0.88 - i * 0.012, 0.5 + i * 0.036, 0.0055, CHROME, { k: 4 }); s.strip(e, -0.5, -0.37, 0.72, 0.007, CHROME, { k: 4, up: 0.007 }); }
  s.bumper(2.3, 0.4, 0.66, { split: 0.26, curve: 0.22, wrap: 0.2, h: 0.028 }); s.bumper(-2.26, 0.5, 0.64, { split: 0.22, curve: 0.1, wrap: 0.24, h: 0.03 });
  for (const e of [-1, 1]) for (const [z, x] of [[1.32, 0.7], [-1.12, 0.72]]) s.wheel(e * x, z, 0.325, 0.165, { rim: 0.2 });
  return [4.5, 1.7, 1.24];
}
// a fifties open sports car, silver, red leather: low, round-hipped, a headrest behind the driver
export function roadster(s) {
  const p = PAINT(0x6c747a, 0.42), w = crv([[-2.05, 0.5], [-1.6, 0.72], [-1.08, 0.79], [-0.3, 0.72], [0.4, 0.71], [1.2, 0.77], [1.75, 0.68], [2.1, 0.46]]);
  s.body({ zf: 2.1, zr: -2.05, df: 0.5, dr: 0.55, w, yt: crv([[-2.05, 0.62], [-1.5, 0.76], [-0.9, 0.83], [0.2, 0.83], [0.7, 0.82], [1.3, 0.73], [1.8, 0.62], [2.1, 0.54]]), ym: crv([[-2.05, 0.54], [0, 0.5], [2.1, 0.46]]), yb: crv([[-2.05, 0.4], [-1.5, 0.24], [0, 0.18], [1.5, 0.21], [2.1, 0.34]]), yc: crv([[-2.05, 0.53], [2.1, 0.46]]), nt: 2.3, crest: crv([[-2.0, 0.02], [-1.1, 0.13], [-0.5, 0.05], [0.1, 0.01], [0.7, 0.04], [1.25, 0.11], [1.8, 0.08], [2.1, 0.02]]), cx: 0.74, cs: 0.19, axles: [[1.25, 0.335], [-1.08, 0.335]], arch: 0.38, paint: p, lip: 0.011,
    mouth: [0.46, 0.27, 0.11], holes: q => Math.max(rr(q[0], q[2], 0, -0.26, 0.54, 0.6, 0.24), 0.66 - q[1]), line: q => Math.min(Math.max(rr(q[2], q[1], -0.06, 0.58, 0.36, 0.24, 0.08), 0.4 - Math.abs(q[0])), Math.max(rr(q[0], q[2], 0, 1.18, 0.42, 0.6, 0.14), 0.58 - q[1]), Math.max(rr(q[0], q[2], 0, -1.5, 0.3, 0.26, 0.1), 0.6 - q[1])) });
  s.tube(rim(0, -0.26, 0.54, 0.6, 0.24).map(([x, z]) => [x, s.topY(z, x) + 0.002, z]), 0.019, LEATHER(0x7a1a16), { n: 64, seg: 7, cap: false });   // padded round the cockpit
  s.cockpit({ z0: -0.86, z1: 0.36, w: 0.56, fl: 0.24, top: 0.78, rows: [-0.36], sx: 0.28, leather: LEATHER(0x8a1c18), wood: { m: 0.5, g: 0.7, tint: 0x9aa0a4 }, dy: 0.825, dz: 0.25, hx: 0.28, sh: 0.36, sw: 0.2, dw: 0.8, carpet: 0x3a1410 });
  s.blob([0.28, 0.87, -1.06], [0.13, 0.11, 0.42], p, { e: 2.2, nu: 12, nv: 18 }); s.blob([0.28, 0.9, -0.665], [0.1, 0.065, 0.045], LEATHER(0x8a1c18), { e: 3, nu: 8, nv: 10 });
  // the aero screen: one low curve of glass
  const sc = (u, v) => { const t = u * 2 - 1, h = 0.2 * (1 - 0.35 * t * t), z = 0.46 - 0.34 * t * t - v * h * 0.55; return [t * 0.56, 0.815 + v * h - 0.015 * t * t, z]; }; s.surf(sc, 16, 4, { glass: true, mat: { m: 0, g: 1, tint: 0xffffff }, c: () => [0, 0.8, -1] }); s.tube(Array.from({ length: 9 }, (_, i) => sc(i / 8, 1)), 0.007, CHROME, { n: 18, seg: 5 }); s.tube(Array.from({ length: 9 }, (_, i) => sc(i / 8, 0)), 0.01, CHROME, { n: 18, seg: 5 }); for (const e of [0.02, 0.98]) s.tube([sc(e, 0), sc(e, 0.5), sc(e, 1)], 0.008, CHROME, { seg: 5 });
  s.mouth({ gap: 0.045 }); for (const e of [-1, 1]) { s.lamp([e * 0.52, 0.63, 1.86], 0.078, { depth: 0.16, body: p }); s.tail([e * 0.4, 0.58, -2.0], 0.036); for (let i = 0; i < 9; i++) s.blob([e * (0.2 + 0.0), 0.0 + s.sec(1.6 - i * 0.07, 0.72)[1] + 0.004, 1.6 - i * 0.07], [0.07, 0.008, 0.014], p, { nu: 4, nv: 8, e: 2.4 }); s.tube([[e * 0.7, 0.24, 0.7], [e * 0.735, 0.235, 0.2], [e * 0.735, 0.235, -0.6]], 0.034, CHROME, { seg: 8, n: 8 }); const my = s.topY(0.62, 0.6); s.bar([e * 0.6, my - 0.01, 0.62], [e * 0.6, my + 0.07, 0.6], 0.006, CHROME); s.blob([e * 0.6, my + 0.09, 0.6], [0.042, 0.03, 0.03], CHROME, { e: 2, nu: 8, nv: 12 }); }
 
  for (const e of [-1, 1]) for (const [z, x] of [[1.25, 0.665], [-1.08, 0.685]]) s.wheel(e * x, z, 0.335, 0.16, { rim: 0.215 });
  return [4.2, 1.62, 1.05];
}
// a big fifties saloon, black over ivory: upright plated front, wings that sweep back along the doors
export function saloon(s, o = {}) {
  const top = PAINT(0x08090b), low = PAINT(0xb8ab8c), edge = crv([[-2.5, 0.65], [-1.95, 0.79], [-1.4, 0.868], [0, 0.862], [1.45, 0.838], [2.4, 0.8]]), w = crv([[-2.5, 0.62], [-1.9, 0.82], [-1.3, 0.89], [0, 0.89], [1.2, 0.88], [2.0, 0.8], [2.4, 0.66]]);
  s.body({ zf: 2.4, zr: -2.5, df: 0.34, dr: 0.5, w, yt: crv([[-2.5, 0.74], [-1.9, 0.94], [-1.3, 1.02], [0.6, 1.04], [1.1, 1.02], [1.9, 0.97], [2.4, 0.88]]), ym: crv([[-2.5, 0.6], [0, 0.66], [2.4, 0.66]]), yb: crv([[-2.5, 0.42], [-1.9, 0.3], [0, 0.25], [1.8, 0.28], [2.4, 0.4]]), yc: crv([[-2.5, 0.6], [2.4, 0.64]]), nt: 2.7, cx: 0.82, cs: 0.16, crest: crv([[-2.4, 0], [-1.45, 0.06], [-0.8, 0.0], [0.4, 0], [1.45, 0.012], [2.1, 0.015], [2.4, 0]]), axles: [[1.45, 0.37], [-1.4, 0.37]], arch: 0.425, paint: low, two: [top, low, edge], lip: 0.014, nu: 62,
    holes: q => Math.max(rr(q[0], q[2], 0, -0.55, 0.6, 0.95, 0.2), 0.86 - q[1]), line: q => Math.min(Math.max(rr(q[2], q[1], 0.18, 0.7, 0.44, 0.38, 0.08), 0.55 - Math.abs(q[0])), Math.max(rr(q[2], q[1], -0.72, 0.7, 0.43, 0.38, 0.08), 0.55 - Math.abs(q[0])), Math.max(rr(q[0], q[2], 0, 1.5, 0.5, 0.64, 0.12), 0.8 - q[1])) });
  s.cabin({ z0: -2.0, z1: 0.88, zs: 0.3, mid: -0.1, H: 0.62, roof: 1.6, y0: crv([[-2.0, 0.9], [-1.2, 1.0], [0.88, 1.02]]), y: crv([[-2.0, 0.92], [-1.75, 1.15], [-1.35, 1.42], [-0.8, 1.57], [-0.2, 1.6], [0.25, 1.56], [0.5, 1.42], [0.88, 1.03]]), w: crv([[-2.0, 0.55], [-1.4, 0.74], [-0.6, 0.79], [0.3, 0.78], [0.88, 0.7]]), bow: 0.14, tum: 0.2, n: 3.8, xm: 0.82, side: [[-0.2, 0.62], [-1.1, -0.28], [-1.4, -1.17, 0.1]], back: [1.16, 1.42, -1.3], bx: 0.82, paint: top });
  s.cockpit({ z0: -1.5, z1: 0.62, w: 0.72, fl: 0.36, top: 1.0, rows: [-0.12], bench: -1.0, sx: 0.36, leather: LEATHER(0x6a1c18), wood: WALNUT, dy: 1.06, dz: 0.52, hx: 0.38, sh: 0.5 });
  s.grille(2.45, 0.42, 0.97, 0.27, { e: 3.2, slats: 8, peak: 0.02 }); for (const e of [-1, 1]) { s.lamp([e * 0.6, 0.78, 2.26], 0.098, { depth: 0.2, body: low }); s.lamp([e * 0.45, 0.53, 2.37], 0.056, { depth: 0.07, tint: 0xe0d0a0 }); s.tail([e * 0.62, 0.66, -2.42], 0.045); s.strip(e, 2.3, -2.3, edge, 0.007, CHROME, { ry: 0.012, k: 40 }); for (const z of [-0.2, -1.08]) s.strip(e, z, z + 0.13, 0.79, 0.008, CHROME, { k: 4, up: 0.008 });
    s.strip(e, 0.98, -0.93, z => s.S.yb(z) + 0.035, 0.008, CHROME, { ry: 0.02, k: 16 }); }
  s.bumper(2.56, 0.48, 0.86, { riders: 0.34, h: 0.05, wrap: 0.3 }); s.bumper(-2.6, 0.5, 0.82, { riders: 0.34, h: 0.05, wrap: 0.3 }); s.tube([[0.4, 0.3, -1.2], [0.4, 0.31, -1.9], [0.4, 0.3, -2.5]], 0.024, CHROME, { seg: 8 });
  for (const e of [-1, 1]) for (const [z, x] of [[1.45, 0.75], [-1.4, 0.76]]) { if (o.off && e > 0 && z > 0) { s.rev([e * 0.66, 0.37, z], 'x', [[0.002, 0.07], [0.04, 0.07], [0.045, 0.05], [0.12, 0.045], [0.13, 0.0], [0.13, -0.08]], 20, { m: 0.3, g: 0.2, tint: 0x3a3430 }, { c: () => [0, 0.37, z] }); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; s.bar([0.7, 0.37 + Math.sin(a) * 0.07, z + Math.cos(a) * 0.07], [0.735, 0.37 + Math.sin(a) * 0.07, z + Math.cos(a) * 0.07], 0.007, STEEL); } continue; } s.wheel(e * x, z, 0.37, 0.175, { rim: 0.215, white: true, disc: low }); }
  return [5.1, 1.8, 1.6];
}
// the thirties part of a car: a slim squared body behind an upright radiator
function slim(s, S) {
  s.body({ df: 0.02, dr: S.dr ?? 0.3, nt: 4.5, yc: () => 0.7, crest: () => 0, arch: 0.01, axles: [], cx: 0.7, ...S });
  for (const e of [-1, 1]) { const n = S.louvres ?? 16; for (let i = 0; i < n; i++) { const z = S.lz + i * 0.052, x = s.sec(z, 0.4)[0]; s.tube([[e * (x + 0.002), S.ly, z], [e * (x + 0.006), S.ly + 0.11, z + 0.004], [e * (x + 0.002), S.ly + 0.22, z + 0.008]], 0.007, S.lm ?? S.paint, { ry: 0.013, seg: 5, n: 4 }); } }
  for (const e of [-1, 1]) s.tube([[e * 0.36, 0.42, S.zf + 0.25], [e * 0.38, 0.42, 0.9], [e * 0.42, 0.42, -1.2], [e * 0.42, 0.5, -1.9]], 0.03, BLACK, { ry: 0.06, seg: 6, n: 10 });   // the chassis
}
// a thirties open tourer in racing green: long strapped bonnet, flowing wings, a spare on the side
export function tourer(s) {
  const p = PAINT(0x06281a), brown = LEATHER(0x5c3018), R = 0.4;
  slim(s, { zf: 1.5, zr: -1.95, w: crv([[-1.95, 0.44], [-1.2, 0.6], [-0.4, 0.63], [0.35, 0.56], [0.8, 0.42], [1.5, 0.3]]), yt: crv([[-1.95, 0.92], [-1.4, 1.05], [-0.9, 1.08], [0.3, 1.07], [0.9, 1.06], [1.5, 1.04]]), ym: () => 0.78, yb: () => 0.46, paint: p, dr: 0.5, lz: 0.62, ly: 0.64, nu: 46, nv: 30, holes: q => Math.max(rr(q[0], q[2], 0, -0.5, 0.5, 0.74, 0.18), 0.9 - q[1]), line: q => Math.min(Math.max(rr(q[2], q[1], -0.28, 0.78, 0.33, 0.27, 0.06), 0.4 - Math.abs(q[0])), Math.max(0.0 + Math.abs(q[2] - 0.5) - 0.0, 0)) });
  s.tube(rim(0, -0.5, 0.5, 0.74, 0.18).map(([x, z]) => [x, s.topY(z, x) + 0.004, z]), 0.024, brown, { n: 64, seg: 7, cap: false });
  s.cockpit({ z0: -1.22, z1: 0.24, w: 0.49, fl: 0.5, top: 1.04, rows: [-0.42], sx: 0.27, leather: brown, wood: WALNUT, dy: 1.06, dz: 0.16, hx: 0.27, sh: 0.46, sw: 0.22, dw: 0.98 });
  s.grille(1.62, 0.5, 1.09, 0.27, { e: 6, slats: 9 }); for (const e of [-1, 1]) {
    s.wing(e, [[1.95, 0.5], [1.86, 0.72], [1.62, 0.86], [1.32, 0.86], [1.02, 0.76], [0.66, 0.58], [0.34, 0.46], [0.1, 0.43]], 0.44, 0.84, p, { crown: 0.045, roll: 0.1, cz: 1.4, cy: 0.35 }); s.wing(e, [[0.12, 0.43], [-0.3, 0.43], [-0.72, 0.43]], 0.5, 0.82, { m: 0, g: 0.1, tint: 0x1a1a1a }, { crown: 0.004, roll: 0.02, nose: false, n: 4, cy: 0, th: 0 }); s.tube([[e * 0.83, 0.43, 0.12], [e * 0.83, 0.43, -0.72]], 0.01, CHROME, { seg: 5, n: 3 });
    s.wing(e, [[-0.7, 0.43], [-0.86, 0.56], [-1.04, 0.76], [-1.3, 0.87], [-1.6, 0.83], [-1.84, 0.66], [-2.0, 0.42], [-2.04, 0.32]], 0.5, 0.84, p, { crown: 0.045, roll: 0.1, nose: false, tail: true, cz: -1.42, cy: 0.35 });
    s.lamp([e * 0.4, 0.86, 1.74], 0.118, { depth: 0.19 }); s.bar([e * 0.4, 0.75, 1.68], [e * 0.4, 0.5, 1.62], 0.014, CHROME); s.tail([e * 0.36, 0.62, -1.98], 0.034);
    for (const z of [1.42, -1.42]) s.wheel(e * 0.64, z, R, 0.125, { rim: 0.28, spokes: 36 }); }
  s.bar([-0.42, 0.78, 1.72], [0.42, 0.78, 1.72], 0.012, CHROME); s.lamp([0, 0.66, 1.78], 0.075, { depth: 0.11 });
  // the screen, its frame and stays; two leather straps over the bonnet; the spare; plated pipes out of the side
  const sc = (u, v) => [(u * 2 - 1) * 0.5, 1.09 + v * 0.32, 0.3 - v * 0.05]; s.surf(sc, 2, 1, { glass: true, mat: { m: 0, g: 1, tint: 0xffffff }, c: () => [0, 1.2, -2] }); s.tube([sc(0, 0), sc(0, 0.94), sc(0.03, 1), sc(0.5, 1), sc(0.97, 1), sc(1, 0.94), sc(1, 0)], 0.011, CHROME, { n: 24, seg: 6 }); s.bar(sc(0, 0.02), sc(1, 0.02), 0.01, CHROME); s.bar([0, 1.36, 0.25], [0, 1.4, 0.25], 0.005, CHROME);
  for (const z of [0.66, 1.3]) { const b = []; for (let i = -10; i <= 10; i++) { const t = Math.abs(i) / 10, [x, y] = s.sec(z, 1 - t * 0.7); b.push([Math.sign(i) * x * 1.008, y + 0.005, z]); } s.tube(b, 0.021, brown, { wide: [0, 0, 1], ry: 0.005, seg: 6, n: 30 }); }
  s.wheel(-0.6, 0.42, R, 0.12, { rim: 0.28, y: 0.8 }); s.bar([-0.4, 0.8, 0.42], [-0.62, 0.8, 0.42], 0.02, CHROME); for (let i = 0; i < 4; i++) { const z = 1.2 - i * 0.14; s.tube([[0.34, 0.8, z], [0.42, 0.78, z - 0.02], [0.47, 0.66, z - 0.07], [0.47, 0.56, z - 0.16]], 0.022, CHROME, { seg: 7, n: 10, cap: false }); } s.tube([[0.47, 0.56, 1.1], [0.5, 0.47, 0.5], [0.56, 0.36, 0], [0.6, 0.33, -1.0], [0.58, 0.33, -2.1]], 0.03, CHROME, { seg: 8, n: 20 });
  s.tube([[0.47, 0.7, 0.2], [0.6, 0.98, 0.0], [0.6, 1.12, -0.06]], 0.008, CHROME, { seg: 5 });
  return [4.05, 1.7, 1.4];
}
// a thirties coupé de ville of nobody's make: teardrop wings, midnight blue and cream, long and low
export function teardrop(s) {
  const p = PAINT(0x08112c), cream = PAINT(0xb8a880), tan = LEATHER(0x8a5a2c), two = q => Math.abs(q[0]) > 0.2 && q[1] < 0.98 && q[1] > 0.5 && q[2] < 1.5 && q[2] > -1.2 + (0.98 - q[1]) * 1.4 && q[1] > 0.62 + 0.05 * Math.sin((q[2] + 1) * 1.1) ? cream : p;
  s.body({ zf: 1.85, zr: -2.35, df: 0.04, dr: 0.8, nt: 3.4, w: crv([[-2.35, 0.3], [-1.5, 0.6], [-0.6, 0.71], [0.3, 0.64], [1.0, 0.44], [1.85, 0.27]]), yt: crv([[-2.35, 0.5], [-1.8, 0.82], [-1.2, 0.98], [0.2, 1.06], [1.0, 1.05], [1.85, 1.0]]), ym: () => 0.76, yb: crv([[-2.35, 0.42], [0, 0.34], [1.85, 0.4]]), yc: crv([[-2.35, 0.45], [1.85, 0.7]]), crest: () => 0, axles: [], arch: 0.01, paint: p, nu: 56, holes: q => Math.max(rr(q[0], q[2], 0, -0.42, 0.47, 0.72, 0.2), 0.9 - q[1]), line: q => Math.max(rr(q[2], q[1], -0.2, 0.74, 0.5, 0.36, 0.1), 0.42 - Math.abs(q[0])) });
  s.cabin({ z0: -2.1, z1: 0.62, zs: 0.16, mid: -0.15, H: 0.44, roof: 1.45, y0: crv([[-2.1, 0.66], [-1.6, 0.86], [-1.1, 0.98], [0.62, 1.03]]), y: crv([[-2.1, 0.7], [-1.7, 0.98], [-1.2, 1.25], [-0.6, 1.42], [-0.15, 1.45], [0.16, 1.4], [0.36, 1.25], [0.62, 1.04]]), w: crv([[-2.1, 0.28], [-1.5, 0.5], [-0.7, 0.63], [0.1, 0.61], [0.62, 0.54]]), bow: 0.26, tum: 0.24, n: 3, split: true, side: [[-0.46, 0.4], [-0.98, -0.54, 0.06]], back: [1.08, 1.27, -1.0], bx: 0.8, paint: p });
  s.cockpit({ z0: -1.2, z1: 0.3, w: 0.56, fl: 0.4, top: 0.99, rows: [-0.4], sx: 0.28, leather: tan, wood: WALNUT, dy: 1.05, dz: 0.24, hx: 0.28, sh: 0.42, sw: 0.2, dw: 0.9 });
  for (const e of [-1, 1]) {   // the wings: long drops, the front ones opened for the wheel, the back ones closed in
    const drop = (z1, z0, xc, yc, rx, ry, hole) => {
      const f = u => pw(1 - pw(1 - Math.min(1, u / 0.3), 2.1), 0.5) * pw(1 - pw(Math.max(0, (u - 0.3) / 0.7), 1.9), 0.85), q = v2 => Math.sign(v2) * Math.pow(Math.abs(v2), 0.86), D = (u, t, k = 0) => { const r = f(u); return [e * (xc - 0.05 * u + q(Math.cos(t)) * (rx * r + k)), yc - 0.14 * u * u + q(Math.sin(t)) * (ry * r + k), z1 + (z0 - z1) * u]; };
      const out = (z, y) => { const u = (z - z1) / (z0 - z1), r = Math.max(0.02, f(u)), sn = clamp(Math.abs(y - yc + 0.14 * u * u) / (ry * r), 0, 1) ** (1 / 0.86); return xc - 0.05 * u + Math.pow(Math.sqrt(1 - sn * sn), 0.86) * rx * r; };   // how far out its side is, there
      s.surf((u, v) => D(u, v * TAU), 40, 26, { us: i => 0.5 - 0.5 * Math.cos(i / 40 * PI), mat: p, cut: c => Math.min(c[1] - 0.22, hole ? Math.max(Math.hypot(c[2] - hole, c[1] - 0.36) - 0.405, xc - 0.06 - Math.abs(c[0])) : 9), c: c => [e * xc, yc, c[2]] });
      const line = (a, b) => { const L = []; for (let i = 0; i <= 14; i++) L.push(D(a + (b - a) * i / 14, 0.16, 0.002)); s.tube(L, 0.006, CHROME, { ry: 0.01, seg: 6, n: 18 }); };
      if (!hole) { line(0.6, 0.91); s.two(k => s.surf((u, v) => { const r = 0.2 * (1 - u) + 0.001, t = v * TAU, z = -1.4 + Math.cos(t) * r, y = 0.4 + Math.sin(t) * r * 0.85; return [e * (out(z, y) - 0.012 + 0.045 * Math.sqrt(Math.max(0, 1 - (1 - u) ** 2))), y, z]; }, 7, k ? 36 : 14, { mat: CHROME, c: () => [0, 0.4, -1.4] })); return; }
      line(0.515, 0.92); const a0 = Math.asin((0.222 - 0.36) / 0.405), X = (a, R) => [out(hole + Math.cos(a) * R, 0.36 + Math.sin(a) * R), 0.36 + Math.sin(a) * R, hole + Math.cos(a) * R], lip = []; for (let i = 0; i <= 28; i++) { const c = X(a0 + (PI - 2 * a0) * i / 28, 0.405); lip.push([e * (c[0] + 0.001), c[1], c[2]]); } s.tube(lip, 0.01, p, { seg: 6, n: 30 });   // a rolled lip round the wheel
      s.surf((u, v) => { const c = X(a0 + 0.04 + (PI - 2 * a0 - 0.08) * u, 0.412); return [e * (0.48 + (c[0] - 0.012 - 0.48) * v), c[1], c[2]]; }, 20, 2, { mat: BLACK, flip: true, c: () => [0, 0.36, hole] });
    };
    drop(2.12, -0.15, 0.66, 0.52, 0.2, 0.36, 1.45); drop(-0.6, -2.42, 0.68, 0.5, 0.2, 0.37, 0);
    s.lamp([e * 0.4, 0.74, 1.9], 0.108, { depth: 0.24 }); s.bar([e * 0.4, 0.66, 1.84], [e * 0.36, 0.5, 1.78], 0.016, CHROME); s.tail([e * 0.62, 0.44, -2.33], 0.034, { on: false }); s.wing(e, [[0.5, 0.36], [0, 0.35], [-0.75, 0.36]], 0.6, 0.82, { m: 0, g: 0.12, tint: 0x141416 }, { crown: 0.01, roll: 0.03, nose: false, n: 4, cy: 0, th: 0 }); s.wheel(e * 0.72, 1.45, 0.36, 0.15, { rim: 0.235, white: true, spokes: 44 }); s.wheel(e * 0.66, -1.4, 0.36, 0.15, { rim: 0.235, disc: cream });
    for (let i = 0; i < 4; i++) s.strip(e, 1.58 - i * 0.03, 0.9, 0.67 + i * 0.05, 0.0045, CHROME, { k: 12 }); s.strip(e, -0.56, -0.43, 0.86, 0.008, CHROME, { k: 4, up: 0.008 }); }
  s.grille(1.98, 0.42, 1.03, 0.25, { e: 2.6, slats: 8, peak: 0.03 }); s.bumper(2.3, 0.36, 0.78, { curve: 0.2, wrap: 0.1, h: 0.028 }); s.bumper(-2.52, 0.36, 0.74, { curve: 0.14, wrap: 0.16, h: 0.028 }); { const L = []; for (let i = 0; i <= 16; i++) { const z = 1.8 - i / 16 * 1.14; L.push([0, s.topY(z, 0) + 0.002, z]); } s.tube(L, 0.007, CHROME, { ry: 0.005, seg: 6, n: 32 }); }
  return [4.7, 1.78, 1.45];
}

// ------------------------------------------------------------------ the polish
const VS = `attribute vec4 aA; attribute vec3 color; varying vec4 vA; varying vec3 vC, vN, vP;
#include <fog_pars_vertex>
void main(){ vA = aA; vC = color; vN = normal; vP = (modelMatrix * vec4(position, 1.0)).xyz; vec4 mvPosition = viewMatrix * vec4(vP, 1.0); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const ENV = `uniform sampler2D uEnv; uniform vec3 uLo, uHi; varying vec4 vA; varying vec3 vC, vN, vP;
#include <common>
#include <fog_pars_fragment>
vec3 room(vec3 p, vec3 R){ vec3 a = (uHi - p) / R, b = (uLo - p) / R, m = max(a, b); float t = min(m.x, min(m.y, m.z)); vec3 d = normalize(p + R * max(t, 0.0) - (uLo + uHi) * 0.5); vec3 c = texture2D(uEnv, vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5)).rgb; return c * c * 1.5 + c * 0.35 + c * c * c * 3.0; }`;
const FS = ENV + `
void main(){
  if (vA.x < 0.0) discard;
  vec3 V = normalize(vP - cameraPosition), N = normalize(vN); float back = gl_FrontFacing ? 0.0 : 1.0; if (dot(N, V) > 0.0) N = normalize(N - V * dot(N, V) * 1.02);
  float gloss = vA.w, trim = step(1.5, gloss); gloss -= trim * 2.0; float metal = vA.z; vec3 base = vC;
  float tr = trim * (1.0 - smoothstep(0.010, 0.0125, vA.x)); float lum = dot(vC, vec3(0.3, 0.5, 0.2));
  base = mix(base, vec3(0.5), tr); metal = mix(metal, 1.0, tr);
  float w = fwidth(vA.y), ln = 1.0 - smoothstep(0.0018, 0.0018 + max(0.002, w * 1.2), abs(vA.y));
  vec3 R = reflect(V, N), e = room(vP, R); float c = clamp(-dot(N, V), 0.0, 1.0), f = 0.045 + 0.955 * pow(1.0 - c, 5.0);
  vec3 col = base * (1.0 - metal * 0.95) + e * mix(vec3(f * gloss * 1.25), clamp(base * 2.2, 0.06, 0.95) * (0.8 + 0.2 * f), metal);
  col *= 1.0 - ln * 0.82; col *= 1.0 - back * 0.8;
  gl_FragColor = vec4(col, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`;
const GFS = ENV + `
void main(){ if (vA.x < 0.0) discard; vec3 V = normalize(vP - cameraPosition), N = normalize(vN); if (dot(N, V) > 0.0) N = -N; float c = clamp(-dot(N, V), 0.0, 1.0), f = 0.05 + 0.95 * pow(1.0 - c, 5.0); vec3 e = room(vP, reflect(V, N)) * f * 1.3; float a = clamp(0.1 + f, 0.0, 0.9); gl_FragColor = vec4((e + vec3(0.012, 0.018, 0.016) * a) / a, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`;
// the room as the paint sees it: painted by asking, for every direction, what wall it lands on
function roomPicture(lo, hi, lamps, doors, open) {
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H), D = im.data, mid = lo.map((v, i) => (v + hi[i]) / 2), h = lo.map((v, i) => (hi[i] - v) / 2);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const el = (0.5 - (j + 0.5) / H) * PI, az = ((i + 0.5) / W - 0.5) * TAU, d = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)], t = Math.min(h[0] / Math.abs(d[0] || 1e-6), h[1] / Math.abs(d[1] || 1e-6), h[2] / Math.abs(d[2] || 1e-6)), x = mid[0] + d[0] * t, y = mid[1] + d[1] * t, z = mid[2] + d[2] * t; let r;
    if (y > hi[1] - 0.01) { let k = 0; for (const [lx, lz] of lamps) { const q = Math.hypot(x - lx, z - lz); k = Math.max(k, q < 0.17 ? 1.2 : q < 0.24 ? 0.5 : 0.16 / (1 + q * q * 2)); } const bm = Math.abs(((x - 23.2) % 3.4) - 1.7) < 0.12 ? 0.6 : 1; r = [58 * bm + k * 240, 42 * bm + k * 220, 28 * bm + k * 180]; }
    else if (y < lo[1] + 0.01) { let k = 0; for (const [lx, lz] of lamps) k += 0.5 / (1 + ((x - lx) ** 2 + (z - lz) ** 2) * 0.6); r = [34 + k * 60, 31 + k * 54, 28 + k * 44]; }
    else { const v = (y - lo[1]) / (hi[1] - lo[1]); let k = 0; for (const [lx, lz] of lamps) k += 0.6 / (1 + ((x - lx) ** 2 + (z - lz) ** 2) * 0.35); k = 0.35 + k * 0.9; r = v < 0.32 ? [52 * k, 62 * k, 50 * k] : [168 * k, 154 * k, 126 * k]; if (z > hi[2] - 0.01) for (const [a, b, o] of doors) if (x > a && x < b && y < lo[1] + 2.7) r = o ? [12, 16, 26] : [40 * k, 52 * k, 42 * k]; }
    const q = (j * W + i) * 4; for (let n = 0; n < 3; n++) D[q + n] = clamp(r[n], 0, 255); D[q + 3] = 255;
  }
  g.putImageData(im, 0, 0); const o = document.createElement('canvas'); o.width = W; o.height = H; const og = o.getContext('2d'); og.filter = 'blur(1px)'; og.drawImage(c, 0, 0); const T = new THREE.CanvasTexture(o); T.colorSpace = THREE.SRGBColorSpace; T.wrapS = THREE.RepeatWrapping; T.minFilter = THREE.LinearFilter; T.generateMipmaps = false; return T;
}
let MATS = null; const B0 = g => g.attributes.position.array;
export function polish(k, group, shop, room) {
  const find = n => group.children.find(o => o.name === n), car = find('kit:m_car'), glass = find('kit:m_carglass'); if (!car || !shop) return [];
  if (!MATS) {
    const U = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uEnv: { value: roomPicture(room.lo, room.hi, room.lamps, room.doors) }, uLo: { value: new THREE.Vector3(...room.lo) }, uHi: { value: new THREE.Vector3(...room.hi) } };
    MATS = [new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, fog: true }), new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: GFS, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true })]; MATS[0].name = 'kit:m_car'; MATS[1].name = 'kit:m_carglass';
  }
  [[car, shop.B, shop.A], [glass, shop.G, shop.GA]].forEach(([m, B, A], i) => { m.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(B.N, 3)); m.geometry.setAttribute('aA', new THREE.Float32BufferAttribute(A, 4)); m.geometry.deleteAttribute('uv'); m.material = MATS[i]; if (i) m.renderOrder = 4; });
  const out = [glass], g = car.geometry, I = g.index.array, P = B0(g);
  for (const [a, b0, b1, b] of shop.cuts) { const q = new THREE.BufferGeometry(); for (const n of Object.keys(g.attributes)) q.setAttribute(n, g.attributes[n]); q.setIndex(new THREE.BufferAttribute(I.slice(a, b), 1)); const bb = new THREE.Box3(), v = new THREE.Vector3(); for (const i of q.index.array) bb.expandByPoint(v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); q.boundingBox = bb; q.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(q, MATS[0]); m.name = 'kit:m_car:' + out.length; m.matrixAutoUpdate = false; m.userData.near = on => on ? q.setDrawRange(b0 - a, b - b0) : q.setDrawRange(0, b1 - a); m.userData.near(true); group.add(m); out.push(m); }
  group.remove(car); g.setIndex(null); return out;
}
