// Small life: flies on the dead, birds in the streets and the pines, rats in the basement,
// moths round the lights. Everything is made here from code (no models, no pictures) and drawn
// instanced: one draw call per kind of animal, five at most on a map. Wings, heads, tails and
// legs move in the vertex shader from eight numbers per animal that the CPU works out each frame.
//
//   const life = new Life(scene);
//   life.setMap('city', { bounds, boxes, spots, indoor, dark, lights, lightAt });
//   const events = life.update(dt, { head, hands, bodies, blood });
//   life.noise(pos, 0..1); life.buzzLevel(head); life.clear();
//
// setMap opts (all optional):
//   bounds  { minX, maxX, minZ, maxZ }       the play area
//   boxes   [{ min, max }]                   walls and props: kept out of, walked on, perched on
//   spots   { perches: [[x,y,z]], lines: [[ax,ay,az, bx,by,bz, faceYaw?]], ground: [[x,z,r]], lights: [[x,y,z]] }
//   indoor  true: no birds          dark  true: moths round the lights
//   lights  kit.lamps (or [[x,y,z]]): where the moths go (very strong ones, the moon, are skipped)
//   lightAt kit.lightAt.bind(kit): tints the animals by the baked light where they are
//   rats    force rats on (the basement always has them)
// update ctx: head, hands (hands and weapon tips, as Vector3s), bodies [{ pos, deadFor, spots?, top? }],
//   blood [Vector3] (pools). A body's optional `spots` (Vector3s on its surface: wounds, face)
//   are where flies land; without them they land within 10 cm of `pos`, `top` metres above it (default 0.1).
// update returns this frame's events (the same array, emptied each frame):
//   { type: 'takeoff', kind, pos, n }   a flock bursts up (wing claps)
//   { type: 'land', kind, pos, n }
//   { type: 'call', kind, pos }         now and then: kind 'pigeon' coo, 'sparrow'/'junco' chirp, 'crow' caw
//   { type: 'rat', act: 'squeak' | 'scurry', pos }
//   { type: 'flies', act: 'scatter', pos, n }
import * as THREE from '../vendor/three.module.js';

const PI = Math.PI, TAU = PI * 2, HP = PI / 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
const R = (a = 0, b = 1) => a + (b - a) * Math.random();
const pick = a => a[Math.floor(Math.random() * a.length)];
const wrapA = a => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
const ease = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));
const easeA = (v, to, rate, dt) => v + wrapA(to - v) * (1 - Math.exp(-rate * dt));
const nrm3 = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const table = (T, t) => { if (t <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (t <= T[i][0]) { const [a, va] = T[i - 1], [b, vb] = T[i]; return mix(va, vb, (t - a) / (b - a)); } return T[T.length - 1][1]; };
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
// a little per-vertex variation, so feathers and fur aren't one flat colour
const jit = (c, k = 0.08) => { const m = 1 + (Math.random() - 0.5) * 2 * k; return [c[0] * m * (1 + (Math.random() - 0.5) * k * 0.4), c[1] * m, c[2] * m * (1 + (Math.random() - 0.5) * k * 0.4)]; };

// ------------------------------------------------------------------ geometry builder
// Every vertex has a 'part' (which bit of the animal it is, for the shader) and an 'alt'
// position: the folded wing, the tucked leg (or for some parts a pivot or a number).
class GB {
  constructor() { this.P = []; this.A = []; this.C = []; this.K = []; this.I = []; }
  get n() { return this.P.length / 3; }
  v(p, c, k, a = p) { this.P.push(p[0], p[1], p[2]); this.A.push(a[0], a[1], a[2]); this.C.push(c[0], c[1], c[2]); this.K.push(k); return this.n - 1; }
  tri(a, b, c, out) {   // wound so it faces 'out'
    const P = this.P, ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * out[0] + ny * out[1] + nz * out[2] >= 0) this.I.push(a, b, c); else this.I.push(a, c, b);
  }
  quad(a, b, c, d, out) { this.tri(a, b, c, out); this.tri(a, c, d, out); }
  pos(i) { return [this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2]]; }
  // a tube through points; radius per point: r or [r across, r up]. col(s, dir, p), alt(p, s)
  pipe(pts, rad, seg, k, col, o = {}) {
    const n = pts.length, rings = [], Ts = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], t = nrm3(b[0] - a[0], b[1] - a[1], b[2] - a[2]); Ts.push(t);
      let X = Math.abs(t[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1];
      const d = X[0] * t[0] + X[1] * t[1] + X[2] * t[2]; X = nrm3(X[0] - d * t[0], X[1] - d * t[1], X[2] - d * t[2]);
      const U = cross3(t, X), r = rad[i], rx = Array.isArray(r) ? r[0] : r, ry = Array.isArray(r) ? r[1] : r, p = pts[i], ring = [];
      for (let j = 0; j < seg; j++) {
        const an = j / seg * TAU, c = Math.cos(an), s = Math.sin(an), dir = [U[0] * c + X[0] * s, U[1] * c + X[1] * s, U[2] * c + X[2] * s];
        const q = [p[0] + U[0] * c * ry + X[0] * s * rx, p[1] + U[1] * c * ry + X[1] * s * rx, p[2] + U[2] * c * ry + X[2] * s * rx];
        ring.push(this.v(q, col(i / (n - 1), dir, q), k, o.alt ? o.alt(q, i / (n - 1)) : q));
      }
      rings.push(ring);
    }
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j < seg; j++) {
      const a = rings[i][j], b = rings[i][(j + 1) % seg], c = rings[i + 1][(j + 1) % seg], d = rings[i + 1][j];
      const pa = this.pos(a), pc = this.pos(c), m = lerp3(pts[i], pts[i + 1], 0.5);
      this.quad(a, b, c, d, [(pa[0] + pc[0]) / 2 - m[0], (pa[1] + pc[1]) / 2 - m[1], (pa[2] + pc[2]) / 2 - m[2]]);
    }
    if (o.cap !== false) for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
      const t = Ts[i], e = o.capExt ?? 0, p = [pts[i][0] + t[0] * sg * e, pts[i][1] + t[1] * sg * e, pts[i][2] + t[2] * sg * e];
      const c = this.v(p, col(i / (n - 1), [t[0] * sg, t[1] * sg, t[2] * sg], p), k, o.alt ? o.alt(p, i / (n - 1)) : p);
      for (let j = 0; j < seg; j++) this.tri(c, rings[i][j], rings[i][(j + 1) % seg], [t[0] * sg, t[1] * sg, t[2] * sg]);
    }
  }
  // an ellipsoid; col(dir)
  ellip(c, r, ws, hs, k, col, o = {}) {
    const rows = [];
    for (let i = 0; i <= hs; i++) {
      const th = i / hs * PI, y = Math.cos(th), s = Math.sin(th), row = [];
      if (i === 0 || i === hs) { const p = [c[0], c[1] + y * r[1], c[2]], id = this.v(p, col([0, y, 0]), k, o.alt ? o.alt(p) : p); for (let j = 0; j < ws; j++) row.push(id); }
      else for (let j = 0; j < ws; j++) { const ph = j / ws * TAU, d = [s * Math.sin(ph), y, s * Math.cos(ph)], p = [c[0] + d[0] * r[0], c[1] + d[1] * r[1], c[2] + d[2] * r[2]]; row.push(this.v(p, col(d), k, o.alt ? o.alt(p) : p)); }
      rows.push(row);
    }
    for (let i = 0; i < hs; i++) for (let j = 0; j < ws; j++) {
      const a = rows[i][j], b = rows[i][(j + 1) % ws], cc = rows[i + 1][(j + 1) % ws], d = rows[i + 1][j], pa = this.pos(a), pc = this.pos(cc);
      const out = [(pa[0] + pc[0]) / 2 - c[0], (pa[1] + pc[1]) / 2 - c[1], (pa[2] + pc[2]) / 2 - c[2]];
      if (a === b) this.tri(a, cc, d, out); else if (cc === d) this.tri(a, b, cc, out); else this.quad(a, b, cc, d, out);
    }
  }
  // a thin two-sided sheet (wings, tails): pos(u, v, side) with side +1 the top, -1 the underside
  sheet(us, vs, k, pos, col, alt) {
    const nv = vs.length;
    for (const side of [1, -1]) {
      const id = [];
      for (const u of us) for (const v of vs) { const p = pos(u, v, side); id.push(this.v(p, col(u, v, side), k, alt ? alt(u, v, side) : p)); }
      for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < nv; j++) this.quad(id[i * nv + j], id[(i + 1) * nv + j], id[(i + 1) * nv + j + 1], id[i * nv + j + 1], [0, side, 0]);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('part', new THREE.Float32BufferAttribute(this.K, 1));
    g.setAttribute('alt', new THREE.Float32BufferAttribute(this.A, 3));
    g.setIndex(this.I); g.computeVertexNormals();
    const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute(this.A, 3)); t.setIndex(this.I); t.computeVertexNormals();
    g.setAttribute('altN', t.getAttribute('normal')); t.dispose();
    g.computeBoundingSphere();
    return g;
  }
}

// ------------------------------------------------------------------ birds
// Measurements in metres, standing pose, facing +z, feet on y = 0.
const PIGEON = {
  body: [[-0.095, 0.112, 0.012, 0.009], [-0.072, 0.106, 0.03, 0.026], [-0.042, 0.099, 0.046, 0.042], [-0.01, 0.097, 0.054, 0.051], [0.02, 0.101, 0.054, 0.053], [0.044, 0.113, 0.047, 0.05], [0.06, 0.133, 0.034, 0.04], [0.068, 0.153, 0.024, 0.027], [0.073, 0.172, 0.018, 0.019]],
  head: [0, 0.184, 0.084], headR: [0.019, 0.02, 0.024], neck: [0, 0.152, 0.066],
  beak: { y: 0.181, z0: 0.103, len: 0.019, r: 0.0048, drop: 0.004 },
  eye: [0.0155, 0.19, 0.094], eyeR: 0.0043,
  sh: [0.03, 0.127, 0.036], span: 0.3, foldK: 0.64,
  lead: [[0, 0], [0.45, 0.02], [0.55, 0.02], [0.8, -0.07], [1, -0.17]], chord: [[0, 0.37], [0.3, 0.4], [0.5, 0.38], [0.7, 0.29], [0.88, 0.19], [1, 0.07]],
  tail: { y: 0.112, z: -0.086, len: 0.118, w0: 0.03, w1: 0.075, drop: 0.014 },
  hip: [0.017, 0.058, 0.008], legR: 0.0034, toe: 0.02,
};
const SPARROW = {
  body: [[-0.05, 0.06, 0.006, 0.005], [-0.039, 0.057, 0.018, 0.016], [-0.023, 0.053, 0.027, 0.026], [-0.005, 0.052, 0.031, 0.03], [0.012, 0.055, 0.031, 0.031], [0.025, 0.062, 0.027, 0.028], [0.033, 0.073, 0.02, 0.021], [0.037, 0.083, 0.014, 0.015]],
  head: [0, 0.09, 0.041], headR: [0.0138, 0.0136, 0.0158], neck: [0, 0.077, 0.032],
  beak: { y: 0.087, z0: 0.053, len: 0.0105, r: 0.0046, drop: 0.0028 },
  eye: [0.0112, 0.094, 0.048], eyeR: 0.0027,
  sh: [0.016, 0.07, 0.018], span: 0.098, foldK: 0.6,
  lead: [[0, 0], [0.5, 0.03], [0.8, 0], [1, -0.08]], chord: [[0, 0.46], [0.4, 0.48], [0.7, 0.4], [0.9, 0.27], [1, 0.1]],
  tail: { y: 0.06, z: -0.045, len: 0.058, w0: 0.016, w1: 0.04, drop: 0.007 },
  hip: [0.009, 0.034, 0.004], legR: 0.0019, toe: 0.011,
};
// lower a bird on its legs (dy < 0) or raise it
function shiftBird(P, dy) {
  P.body = P.body.map(([z, y, rx, ry]) => [z, y + dy, rx, ry]); P.head[1] += dy; P.neck[1] += dy; P.beak.y += dy; P.eye[1] += dy; P.sh[1] += dy; P.tail.y += dy; P.hip[1] += dy;
  return P;
}
shiftBird(SPARROW, -0.007);
function scaleBird(P, k) {
  const s = v => v * k, Q = JSON.parse(JSON.stringify(P));
  Q.body = P.body.map(r => r.map(s)); Q.head = P.head.map(s); Q.headR = P.headR.map(s); Q.neck = P.neck.map(s);
  for (const f of ['y', 'z0', 'len', 'r', 'drop']) Q.beak[f] = s(P.beak[f]);
  Q.eye = P.eye.map(s); Q.eyeR = s(P.eyeR); Q.sh = P.sh.map(s); Q.span = s(P.span);
  for (const f of ['y', 'z', 'len', 'w0', 'w1', 'drop']) Q.tail[f] = s(P.tail[f]);
  Q.hip = P.hip.map(s); Q.legR = s(P.legR); Q.toe = s(P.toe);
  return Q;
}
// a crow: a big pigeon on longer legs, slimmer, a flatter head, a heavy bill, broad fingered wings
const CROW = (() => {
  const Q = scaleBird(PIGEON, 1.38), up = 0.022;
  Q.body = Q.body.map(([z, y, rx, ry]) => [z, y + up, rx * 0.92, ry * 0.96]);
  Q.head = [0, Q.head[1] + up - 0.004, Q.head[2] + 0.006]; Q.headR = [Q.headR[0] * 1.02, Q.headR[1] * 0.92, Q.headR[2] * 1.12]; Q.neck[1] += up;
  Object.assign(Q.beak, { y: Q.beak.y + up - 0.002, z0: Q.beak.z0 + 0.004, len: Q.beak.len * 2.0, r: Q.beak.r * 1.65, drop: Q.beak.drop * 2.2 });
  Q.eye = [Q.eye[0] * 1.05, Q.eye[1] + up - 0.001, Q.eye[2] + 0.006]; Q.eyeR *= 0.85;
  Q.sh[1] += up; Q.tail.y += up; Q.tail.len *= 1.2; Q.tail.w1 *= 0.95; Q.hip[1] += up; Q.legR *= 1.1; Q.toe *= 1.15;
  Q.chord = [[0, 0.38], [0.5, 0.42], [0.8, 0.36], [0.95, 0.24], [1, 0.16]]; Q.lead = [[0, 0], [0.5, 0.03], [1, -0.05]]; Q.foldK = 0.6;
  return Q;
})();
const JUNCO = (() => { const Q = JSON.parse(JSON.stringify(SPARROW)); Q.tail.len *= 1.15; Q.beak.r *= 0.85; Q.beak.len *= 0.85; return Q; })();

// colours, by region: body {s 0 tail..1 neck, up, side}, head {d}, beak {t}, eye {pupil}, wingTop/wingBot {t, v}, tail {u, v, side}, leg
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const COLS = {
  pigeon(reg, q) {
    switch (reg) {
      case 'body': {
        if (q.s > 0.7) { const ir = 0.5 + 0.5 * Math.sin(q.side * 3 + q.up * 2); return mix3([0.2, 0.36, 0.3], [0.38, 0.25, 0.4], ir); }
        const base = q.up > 0 ? [0.5, 0.53, 0.58] : [0.45, 0.47, 0.52];
        return q.s < 0.16 ? mix3(base, [0.72, 0.74, 0.77], sm(0.16, 0.05, q.s)) : base;
      }
      case 'head': return [0.27, 0.29, 0.34];
      case 'beak': return q.t < 0.3 ? [0.88, 0.87, 0.83] : [0.2, 0.18, 0.18];
      case 'eye': return q.pupil ? [0.02, 0.02, 0.02] : [0.95, 0.48, 0.1];
      case 'wingTop': {
        let c = [0.6, 0.63, 0.67];
        if (q.t < 0.45 && ((q.v > 0.55 && q.v < 0.66) || (q.v > 0.78 && q.v < 0.9))) c = [0.12, 0.12, 0.14];
        if (q.t > 0.5) c = mix3(c, [0.25, 0.26, 0.29], sm(0.5, 0.95, q.t));
        return c;
      }
      case 'wingBot': return mix3([0.84, 0.85, 0.87], [0.4, 0.41, 0.44], sm(0.6, 1, q.t));
      case 'tail': return q.u > 0.8 ? [0.14, 0.14, 0.16] : q.side > 0 ? [0.48, 0.5, 0.55] : [0.6, 0.62, 0.66];
      case 'leg': return [0.72, 0.3, 0.3];
    }
  },
  sparrow(reg, q) {
    const streak = (p) => hash3(Math.round(p[0] * 400), Math.round(p[1] * 400), Math.round(p[2] * 300)) > 0.55;
    switch (reg) {
      case 'body': {
        if (q.s > 0.72 && q.up < -0.2) return [0.07, 0.07, 0.07];                   // black bib
        if (q.up < -0.4) return [0.62, 0.6, 0.55];                                 // pale grey-buff underneath
        if (q.up < 0.05) return [0.55, 0.49, 0.4];                                 // buff flanks
        if (q.s > 0.7) return Math.abs(q.side) > 0.6 ? [0.66, 0.64, 0.6] : [0.42, 0.22, 0.1];   // pale cheek, chestnut nape
        if (q.s < 0.15) return [0.44, 0.39, 0.32];
        return streak(q.p) ? [0.15, 0.1, 0.06] : [0.47, 0.32, 0.18];               // streaked brown back
      }
      case 'head': {
        const d = q.d;
        if (d[2] > 0.45 && d[1] < 0.25) return [0.07, 0.07, 0.07];                  // lores and chin
        if (d[1] < -0.35) return [0.07, 0.07, 0.07];
        if (d[1] > 0.5) return [0.44, 0.44, 0.45];                                  // grey crown
        if (d[2] < 0.1 && d[1] > -0.1) return [0.44, 0.22, 0.1];                     // chestnut behind the eye
        return [0.74, 0.72, 0.68];                                                  // pale cheek
      }
      case 'beak': return [0.13, 0.12, 0.12];
      case 'eye': return [0.04, 0.03, 0.02];
      case 'wingTop': {
        if (q.t < 0.45 && q.v > 0.08 && q.v < 0.22) return [0.86, 0.84, 0.78];      // white bar
        if (q.t > 0.55) return [0.28, 0.2, 0.13];
        return (q.v > 0.5 && ((q.t * 13) | 0) % 2) ? [0.16, 0.1, 0.06] : [0.48, 0.31, 0.16];
      }
      case 'wingBot': return [0.62, 0.6, 0.56];
      case 'tail': return q.side > 0 ? [0.3, 0.22, 0.15] : [0.45, 0.4, 0.34];
      case 'leg': return [0.62, 0.46, 0.38];
    }
  },
  junco(reg, q) {
    const slate = [0.27, 0.29, 0.32];
    switch (reg) {
      case 'body': return (q.up < -0.1 && q.s < 0.62) ? [0.88, 0.88, 0.86] : slate;
      case 'head': return [0.25, 0.27, 0.3];
      case 'beak': return [0.9, 0.72, 0.68];
      case 'eye': return [0.03, 0.03, 0.03];
      case 'wingTop': return q.t > 0.5 ? [0.2, 0.21, 0.23] : [0.3, 0.31, 0.34];
      case 'wingBot': return [0.62, 0.62, 0.64];
      case 'tail': return Math.abs(q.v - 0.5) > 0.36 ? [0.9, 0.9, 0.88] : [0.17, 0.18, 0.2];
      case 'leg': return [0.76, 0.6, 0.56];
    }
  },
  crow(reg, q) {
    switch (reg) {
      case 'body': return q.up > 0.2 ? [0.11, 0.11, 0.125] : [0.09, 0.09, 0.1];
      case 'head': return q.d[1] > 0.3 ? [0.105, 0.105, 0.12] : [0.09, 0.09, 0.1];
      case 'beak': return [0.06, 0.06, 0.065];
      case 'eye': return q.pupil ? [0.0, 0.0, 0.0] : [0.12, 0.08, 0.05];
      case 'wingTop': return q.t > 0.6 ? [0.085, 0.085, 0.095] : [0.105, 0.105, 0.125];
      case 'wingBot': return [0.12, 0.12, 0.13];
      case 'tail': return [0.095, 0.095, 0.105];
      case 'leg': return [0.07, 0.07, 0.07];
    }
  },
};
function mix3(a, b, t) { return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }
const rotX = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0], c * v[1] - s * v[2], s * v[1] + c * v[2]]; };

function birdGeo(P, col) {
  const g = new GB(), S = P.span / 0.3, J = c => jit(c, 0.07);
  const body = P.body;
  // body: the centre line from the tail end to the top of the neck
  g.pipe(body.map(([z, y]) => [0, y, z]), body.map(([, , rx, ry]) => [rx, ry]), 12, 0, (s, d, p) => J(col('body', { s, up: d[1], side: d[0], p })));
  // head, bill, eyes
  g.ellip(P.head, P.headR, 10, 7, 1, d => J(col('head', { d })));
  const bk = P.beak;
  g.pipe([[0, bk.y, bk.z0], [0, bk.y - bk.drop * 0.35, bk.z0 + bk.len * 0.55], [0, bk.y - bk.drop, bk.z0 + bk.len]], [[bk.r, bk.r * 0.9], [bk.r * 0.6, bk.r * 0.55], [0.0004, 0.0004]], 6, 1, s => col('beak', { t: s }));
  for (const sd of [1, -1]) g.ellip([P.eye[0] * sd, P.eye[1], P.eye[2]], [P.eyeR, P.eyeR, P.eyeR], 6, 4, 1, d => col('eye', { pupil: d[0] * sd > 0.55 }));
  // wings: spread is the main pose, folded the alternative
  const sh = P.sh, span = P.span, lead = t => table(P.lead, t) * span, chord = t => table(P.chord, t) * span, C0 = chord(0);
  const zs = body.map(r => r[0]);
  const bodyAt = z => { if (z <= zs[0]) return { y: body[0][1], rx: 0, ry: body[0][3] }; for (let i = 1; i < body.length; i++) if (z <= zs[i]) { const t = (z - zs[i - 1]) / (zs[i] - zs[i - 1]), a = body[i - 1], b = body[i]; return { y: mix(a[1], b[1], t), rx: mix(a[2], b[2], t), ry: mix(a[3], b[3], t) }; } const l = body[body.length - 1]; return { y: l[1], rx: l[2], ry: l[3] }; };
  const us = [0, 0.2, 0.42, 0.55, 0.7, 0.85, 1], vs = [0, 0.15, 0.4, 0.56, 0.65, 0.79, 0.89, 1];
  for (const [sd, k] of [[1, 2], [-1, 3]]) {
    const spread = (t, v, side) => [(sh[0] + t * span) * sd, sh[1] + 0.03 * span * t + 0.02 * span * Math.sin(PI * v) * (1 - t * 0.7) + side * 0.0012 * S, sh[2] + lead(t) - v * chord(t)];
    const folded = (t, v, side) => {
      const u = t * span, top = sh[1] + 0.011 * S - u * 0.02, low = top - C0 * 0.56 * (1 - t) - 0.004 * S;
      const z = sh[2] + 0.004 * S - u * P.foldK, y = mix(low, top, v);
      const b = bodyAt(z), dy = clamp((y - b.y) / b.ry, -1, 1), bx = b.rx * Math.sqrt(1 - dy * dy);
      const x = bx + 0.0026 * S + (side > 0 ? 0.0013 * S : -0.0002 * S) - v * 0.003 * S + (t > 0.85 ? 0.0012 * S * sd : 0);
      return [x * sd, y, z];
    };
    g.sheet(us, vs, k, spread, (t, v, side) => J(col(side > 0 ? 'wingTop' : 'wingBot', { t, v })), folded);
  }
  // tail
  const T = P.tail;
  g.sheet([0, 0.35, 0.7, 0.84, 1], [0, 0.14, 0.5, 0.86, 1], 4, (u, v, side) => [(v * 2 - 1) * mix(T.w0, T.w1, u) / 2, T.y - T.drop * u + side * 0.001 * S + 0.004 * S * (1 - (2 * v - 1) ** 2) * (1 - u * 0.6), T.z - T.len * u], (u, v, side) => J(col('tail', { u, v, side })));
  // legs and toes; tucked back under the tail in flight
  for (const sd of [1, -1]) {
    const hip = [P.hip[0] * sd, P.hip[1], P.hip[2]], foot = [P.hip[0] * 1.1 * sd, P.legR * 0.7, P.hip[2] + 0.006 * S], r = P.legR;
    const tuck = p => { const q = rotX([p[0] - hip[0], p[1] - hip[1], p[2] - hip[2]], 1.35); return [hip[0] + q[0], hip[1] + q[1] + 0.01 * S, hip[2] + q[2]]; };
    g.pipe([hip, lerp3(hip, foot, 0.45), foot], [r * 1.9, r, r * 0.85], 5, 5, () => col('leg'), { alt: tuck });
    for (const [dx, dz] of [[-0.4, 1], [0, 1.1], [0.4, 1], [0, -0.55]]) g.pipe([foot, [foot[0] + dx * P.toe * sd * 0.6, foot[1] - r * 0.3, foot[2] + dz * P.toe]], [r * 0.6, r * 0.32], 3, 5, () => col('leg'), { alt: tuck });
  }
  const geo = g.build();
  geo.userData = { neck: P.neck, sh, span, tail: [0, T.y, T.z] };
  return geo;
}

// ------------------------------------------------------------------ rat
function ratGeo() {
  const g = new GB();
  const fur = (s, d) => { const up = d[1]; let c = up > 0.35 ? [0.3, 0.25, 0.19] : up > -0.3 ? [0.37, 0.31, 0.24] : [0.55, 0.5, 0.44]; return jit(c, 0.14); };
  const B = [[-0.104, 0.043, 0.012, 0.012], [-0.092, 0.05, 0.03, 0.03], [-0.066, 0.057, 0.043, 0.041], [-0.03, 0.057, 0.045, 0.041], [0.005, 0.054, 0.041, 0.037], [0.034, 0.05, 0.034, 0.032], [0.056, 0.048, 0.027, 0.027]];
  g.pipe(B.map(([z, y]) => [0, y, z]), B.map(([, , rx, ry]) => [rx, ry]), 12, 0, fur);
  const H = [[0.044, 0.049, 0.024, 0.024], [0.066, 0.05, 0.025, 0.024], [0.086, 0.046, 0.02, 0.019], [0.103, 0.04, 0.012, 0.0115], [0.114, 0.035, 0.0062, 0.0058], [0.119, 0.033, 0.0022, 0.0022]];
  g.pipe(H.map(([z, y]) => [0, y, z]), H.map(([, , rx, ry]) => [rx, ry]), 10, 1, (s, d) => s > 0.78 ? [0.62, 0.44, 0.42] : fur(s, d));
  for (const sd of [1, -1]) {
    g.ellip([0.0175 * sd, 0.0695, 0.068], [0.0092, 0.0102, 0.0032], 8, 5, 1, d => jit(d[2] > 0.3 ? [0.62, 0.45, 0.42] : [0.4, 0.33, 0.28], 0.05));   // ears
    g.ellip([0.0148 * sd, 0.0565, 0.088], [0.0037, 0.0037, 0.0037], 6, 4, 1, () => [0.015, 0.012, 0.012]);   // eyes
    // front legs, swinging from the shoulder (alt = the pivot)
    const fp = [0.02 * sd, 0.036, 0.04];
    g.pipe([fp, [0.021 * sd, 0.014, 0.048], [0.02 * sd, 0.004, 0.056]], [0.006, 0.0038, 0.003], 5, 5, () => jit([0.42, 0.35, 0.28], 0.08), { alt: () => fp });
    g.ellip([0.02 * sd, 0.003, 0.061], [0.0042, 0.0024, 0.0062], 6, 3, 5, () => [0.74, 0.56, 0.52], { alt: () => fp });
    // hind legs (the thigh is in the body), long pink feet
    const hp = [0.03 * sd, 0.04, -0.062];
    g.pipe([hp, [0.031 * sd, 0.014, -0.072], [0.03 * sd, 0.005, -0.062]], [0.008, 0.0042, 0.003], 5, 6, () => jit([0.4, 0.34, 0.27], 0.08), { alt: () => hp });
    g.ellip([0.029 * sd, 0.003, -0.05], [0.005, 0.0025, 0.0135], 6, 3, 6, () => [0.74, 0.56, 0.52], { alt: () => hp });
  }
  // tail: scaly, pinkish grey, darker on top; alt.x = how far along (for the shader's sway)
  const tp = [[0, 0.044, -0.1], [0, 0.036, -0.124], [0, 0.022, -0.15], [0, 0.012, -0.18], [0, 0.008, -0.215], [0, 0.007, -0.255], [0, 0.0062, -0.3]];
  g.pipe(tp, tp.map((_, i) => mix(0.0068, 0.0014, i / (tp.length - 1))), 5, 4, (s, d) => jit(d[1] > 0.3 ? [0.38, 0.32, 0.31] : [0.52, 0.43, 0.41], 0.1), { alt: (p, s) => [s, 0, 0] });
  const geo = g.build();
  geo.userData = { neck: [0, 0.048, 0.05], tail: [0, 0.044, -0.1] };
  return geo;
}

// ------------------------------------------------------------------ fly, moth
function flyGeo() {
  const g = new GB();
  g.ellip([0, 0.0013, 0.0034], [0.00145, 0.0012, 0.0011], 6, 4, 0, d => (Math.abs(d[0]) > 0.4 ? [0.42, 0.1, 0.06] : [0.1, 0.1, 0.1]));
  g.ellip([0, 0.0014, 0.001], [0.0016, 0.0015, 0.002], 6, 4, 0, () => jit([0.13, 0.14, 0.13], 0.1));
  g.ellip([0, 0.0012, -0.0026], [0.0017, 0.0013, 0.0027], 6, 4, 0, d => d[1] > 0 ? [0.1, 0.24, 0.15] : [0.08, 0.14, 0.1]);
  for (const [sd, k] of [[1, 2], [-1, 3]]) {
    const root = [[0.0008, 0.0026, 0.0016], [0.0008, 0.0026, 0.0003]], tipS = [[0.0068, 0.0028, -0.0012], [0.0062, 0.0028, -0.0031]], tipF = [[0.0024, 0.0029, -0.0058], [0.0011, 0.0029, -0.0062]];
    const P = (A, u, v, side) => { const p = lerp3(lerp3(root[0], A[0], u), lerp3(root[1], A[1], u), v); return [p[0] * sd, p[1] + side * 0.00012, p[2]]; };
    g.sheet([0, 1], [0, 1], k, (u, v, s) => P(tipS, u, v, s), () => [0.62, 0.64, 0.68], (u, v, s) => P(tipF, u, v, s));
  }
  const geo = g.build(); geo.userData = { sh: [0.0008, 0.0026, 0.001] }; return geo;
}
function mothGeo() {
  const g = new GB(), fuzz = c => jit(c, 0.12);
  g.ellip([0, 0.002, 0.0072], [0.0017, 0.0016, 0.0016], 6, 4, 0, () => fuzz([0.4, 0.33, 0.26]));
  g.ellip([0, 0.0022, 0.0036], [0.0025, 0.0023, 0.0031], 7, 5, 0, () => fuzz([0.5, 0.42, 0.33]));
  g.ellip([0, 0.0019, -0.003], [0.0019, 0.0017, 0.0058], 7, 5, 0, () => fuzz([0.44, 0.37, 0.29]));
  for (const [sd, k] of [[1, 2], [-1, 3]]) {
    // forewing and hindwing together: a broad, scalloped triangle
    const edge = [[0.0015, 0.0055], [0.016, 0.0015], [0.0172, -0.0035], [0.012, -0.0095], [0.0035, -0.0105], [0.0015, -0.004]];
    const P = (u, v, side, fold) => { const a = edge[Math.min(5, Math.floor(u * 5))], b = edge[Math.min(5, Math.floor(u * 5) + 1)], f = u * 5 - Math.floor(u * 5); const e = [mix(a[0], b[0], f), mix(a[1], b[1], f)]; let x = mix(0.0015, e[0], v), z = mix(0.002, e[1], v), y = 0.0028 + side * 0.0001; if (fold) { const ang = 1.15, c = Math.cos(ang), s = Math.sin(ang), x0 = x - 0.0015, z0 = z - 0.002; x = 0.0015 + x0 * c * 0.62 + z0 * s * 0.2; z = 0.002 - x0 * s + z0 * c * 0.6; y += x0 * 0.12; } return [x * sd, y, z]; };
    g.sheet([0, 0.2, 0.4, 0.6, 0.8, 1], [0, 0.6, 1], k, (u, v, s) => P(u, v, s, false), (u, v) => jit(v > 0.85 ? [0.42, 0.36, 0.28] : v > 0.45 && v < 0.62 ? [0.5, 0.42, 0.32] : [0.72, 0.64, 0.52], 0.06), (u, v, s) => P(u, v, s, true));
  }
  const geo = g.build(); geo.userData = { sh: [0.0015, 0.0028, 0.002] }; return geo;
}

// ------------------------------------------------------------------ shaders
const GLSL_HEAD = `
attribute float part; attribute vec3 alt; attribute vec3 altN; attribute vec4 aA; attribute vec4 aB;
uniform float uTime; uniform vec3 uNeck; uniform vec3 uSh; uniform vec3 uTail; uniform float uSpan; uniform vec2 uFlap;
vec3 rX(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); }
vec3 rY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }
vec3 rZ(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z); }
`;
const POSE = {
  // aA: flap angle, fold (1 folded), head pitch (+ down), head yaw;  aB: tail pitch (+ up), tuck (1 legs up), head forward, wing bend
  bird: `void lifePose(inout vec3 p, inout vec3 n) {
    int k = int(part + 0.5);
    if (k == 1) { vec3 q = rY(rX(p - uNeck, aA.z), aA.w); p = uNeck + q + vec3(0.0, 0.0, aB.z); n = rY(rX(n, aA.z), aA.w); }
    else if (k == 2 || k == 3) {
      float sd = k == 2 ? 1.0 : -1.0; vec3 piv = vec3(uSh.x * sd, uSh.y, uSh.z), q = p - piv;
      float t = clamp(abs(q.x) / uSpan, 0.0, 1.0), a = (aA.x + aB.w * t) * sd;
      vec3 sp = piv + rZ(q, a), sn = rZ(n, a);
      p = mix(sp, alt, aA.y); n = normalize(mix(sn, altN, aA.y));
    }
    else if (k == 4) { p = uTail + rX(p - uTail, -aB.x); n = rX(n, -aB.x); }
    else if (k == 5) { p = mix(p, alt, aB.y); n = normalize(mix(n, altN, aB.y)); }
  }`,
  // aA: gait phase, tail phase, head pitch, head yaw;  aB: tail speed, tail sway, tail curve, stride
  rat: `void lifePose(inout vec3 p, inout vec3 n) {
    int k = int(part + 0.5);
    if (k == 1) { vec3 q = rY(rX(p - uNeck, aA.z), aA.w); p = uNeck + q; n = rY(rX(n, aA.z), aA.w); }
    else if (k == 4) { float t = alt.x, a = sin(t * 7.0 - uTime * aB.x + aA.y) * aB.y * t + aB.z * t; p = uTail + rY(p - uTail, a); n = rY(n, a); }
    else if (k >= 5) {
      float sd = p.x > 0.0 ? 0.0 : 3.14159, ph = aA.x + sd + (k == 6 ? 1.9 : 0.0), a = sin(ph) * aB.w;
      vec3 q = rX(p - alt, a); q.y += max(0.0, -cos(ph)) * aB.w * 0.012; p = alt + q; n = rX(n, a);
    }
  }`,
  // aA: phase, flying, flap speed
  bug: `void lifePose(inout vec3 p, inout vec3 n) {
    int k = int(part + 0.5);
    if (k == 2 || k == 3) {
      float sd = k == 2 ? 1.0 : -1.0; vec3 piv = vec3(uSh.x * sd, uSh.y, uSh.z);
      float a = (sin(uTime * aA.z + aA.x) * uFlap.x + uFlap.y) * sd;
      p = mix(alt, piv + rZ(p - piv, a), aA.y); n = normalize(mix(altN, rZ(n, a), aA.y));
    }
  }`,
};
function lifeMat(kind, pose, u) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + GLSL_HEAD + POSE[pose])
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; vec3 lifeP = position; lifePose(lifeP, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = lifeP;');
  };
  m.customProgramCacheKey = () => 'life-' + pose;
  m.name = 'life:' + kind;
  return m;
}

// one instanced mesh per kind of animal; put() each visible animal every frame
const _white = new THREE.Color(1, 1, 1);
class Herd {
  constructor(group, geo, mat, cap, name) {
    this.cap = cap;
    geo.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < cap; i++) m.setColorAt(i, _white);
    m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.count = 0; m.visible = false; m.name = 'life:' + name;
    group.add(m);
    this.M = m.instanceMatrix.array; this.C = m.instanceColor.array; this.A = geo.attributes.aA.array; this.B = geo.attributes.aB.array; this.n = 0;
    this.tris = geo.index.count / 3;
  }
  begin() { this.n = 0; }
  // position, heading (yaw: atan2(dx, dz)), pitch (+ nose up), roll, scale, 8 shader numbers, colour
  put(x, y, z, yaw, pitch, roll, s, a0, a1, a2, a3, b0, b1, b2, b3, r, g, b) {
    if (this.n >= this.cap) return;
    const i = this.n++, M = this.M, o = i * 16;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), ca = Math.cos(-pitch), sa = Math.sin(-pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    M[o] = (cy * cr + sy * sa * sr) * s; M[o + 1] = ca * sr * s; M[o + 2] = (-sy * cr + cy * sa * sr) * s; M[o + 3] = 0;
    M[o + 4] = (-cy * sr + sy * sa * cr) * s; M[o + 5] = ca * cr * s; M[o + 6] = (sy * sr + cy * sa * cr) * s; M[o + 7] = 0;
    M[o + 8] = sy * ca * s; M[o + 9] = -sa * s; M[o + 10] = cy * ca * s; M[o + 11] = 0;
    M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1;
    const A = this.A, B = this.B, q = i * 4;
    A[q] = a0; A[q + 1] = a1; A[q + 2] = a2; A[q + 3] = a3; B[q] = b0; B[q + 1] = b1; B[q + 2] = b2; B[q + 3] = b3;
    const C = this.C, c = i * 3; C[c] = r; C[c + 1] = g; C[c + 2] = b;
  }
  end() {
    const m = this.mesh; m.count = this.n; m.visible = this.n > 0;
    if (this.n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.geometry.attributes.aA.needsUpdate = true; m.geometry.attributes.aB.needsUpdate = true; }
  }
}

// ------------------------------------------------------------------ the world, as boxes
const EMPTY = [];
class World {
  constructor(boxes = [], bounds = null) {
    this.boxes = boxes; const b = this.b = bounds ?? { minX: -12, maxX: 12, minZ: -12, maxZ: 12 };
    const m = 6; this.x0 = b.minX - m; this.z0 = b.minZ - m; this.nx = Math.ceil(b.maxX - b.minX + m * 2) + 1; this.nz = Math.ceil(b.maxZ - b.minZ + m * 2) + 1;
    this.cells = new Array(this.nx * this.nz);
    boxes.forEach((B, k) => {
      const i0 = Math.max(0, Math.floor(B.min.x - 0.25 - this.x0)), i1 = Math.min(this.nx - 1, Math.floor(B.max.x + 0.25 - this.x0));
      const j0 = Math.max(0, Math.floor(B.min.z - 0.25 - this.z0)), j1 = Math.min(this.nz - 1, Math.floor(B.max.z + 0.25 - this.z0));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) (this.cells[j * this.nx + i] ??= []).push(k);
    });
  }
  near(x, z) { const i = Math.floor(x - this.x0), j = Math.floor(z - this.z0); if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return EMPTY; return this.cells[j * this.nx + i] ?? EMPTY; }
  inside(x, z, pad = 0) { const b = this.b; return x > b.minX + pad && x < b.maxX - pad && z > b.minZ + pad && z < b.maxZ - pad; }
  solid(x, y, z, pad = 0) { for (const k of this.near(x, z)) { const B = this.boxes[k]; if (x > B.min.x - pad && x < B.max.x + pad && z > B.min.z - pad && z < B.max.z + pad && y > B.min.y - pad && y < B.max.y + pad) return true; } return false; }
  // the highest top under (x, z) no higher than y0 (the floor is 0)
  ground(x, z, y0 = 0.4) { let g = 0; for (const k of this.near(x, z)) { const B = this.boxes[k]; if (x > B.min.x && x < B.max.x && z > B.min.z && z < B.max.z && B.max.y <= y0 && B.max.y > g) g = B.max.y; } return g; }
  // anything in a column from y0 to y1 within pad of (x, z)
  blocked(x, z, y0, y1, pad = 0) { for (const k of this.near(x, z)) { const B = this.boxes[k]; if (x + pad > B.min.x && x - pad < B.max.x && z + pad > B.min.z && z - pad < B.max.z && y1 > B.min.y && y0 < B.max.y) return true; } return false; }
}

// ------------------------------------------------------------------ the animals' natures
const SPECIES = {
  pigeon: { geo: () => PIGEON, cap: 40, flush: 2.3, speed: 7.2, flapHz: 6.5, glide: true, gait: 'walk', walk: 0.36, stepHz: 3.4, gap: 0.24, peck: 1.05, call: [14, 40], perch: 0.55, var: [[1, 1, 1], [1, 1, 1], [0.7, 0.68, 0.68], [1.14, 0.98, 0.86], [1.32, 1.3, 1.26], [0.86, 0.86, 0.9]] },
  sparrow: { geo: () => SPARROW, cap: 30, flush: 2.6, speed: 6, flapHz: 15, bound: true, gait: 'hop', gap: 0.13, peck: 0.95, call: [4, 10], perch: 0.35, var: [[1, 1, 1], [0.92, 0.95, 1], [1.06, 1, 0.94]] },
  junco: { geo: () => JUNCO, cap: 30, flush: 3, speed: 6, flapHz: 14, bound: true, gait: 'hop', gap: 0.14, peck: 0.9, call: [5, 12], perch: 0.35, var: [[1, 1, 1], [1.08, 1.06, 1.04], [0.94, 0.94, 0.96]] },
  crow: { geo: () => CROW, cap: 20, flush: 6.5, speed: 6.4, flapHz: 4, glide: true, gait: 'walk', walk: 0.42, stepHz: 2.3, gap: 0.5, peck: 0.85, call: [9, 26], perch: 0.6, scav: true, var: [[1, 1, 1], [0.92, 0.92, 0.95]] },
};

// What we know about the three big maps (worked out from src/maps/*.js); spots passed in setMap are added to these.
const lampPost = (x, z, rot, y0 = 0.15) => { const c = Math.cos(rot), s = Math.sin(rot), at = d => [x + c * d, z - s * d]; const [ax, az] = at(0.25), [bx, bz] = at(1.7), [hx, hz] = at(1.45); return { line: [ax, y0 + 4.66, az, bx, y0 + 4.67, bz, null], top: [x, y0 + 4.73, z], light: [hx, y0 + 4.5, hz] }; };
const CITY_POSTS = [[-19.5, -15.7, -HP], [-7.5, -15.7, -HP], [16.5, -15.7, -HP], [-13.5, -1.3, HP], [-0.5, -1.4, HP], [20.5, -1.3, HP], [-1.8, 6.2, 0], [11.8, 8.4, PI], [11.8, 20.6, PI], [-1.8, -21.0, 0], [11.8, -21.5, PI], [18.4, 16.4, HP, 0]].map(([x, z, r, y]) => lampPost(x, z, r, y));
const CITY_WIRES = [[[-12, 8.2, -16.6], [-11, 8.0, -0.6]], [[-4, 7.4, -16.6], [-6, 7.6, -0.6]], [[14, 9.0, -16.6], [16, 7.0, -0.6]], [[-2.4, 6.8, -20], [12.4, 7.6, -19]], [[-2.4, 7.6, 3.2], [12.4, 6.6, 5.0]], [[-2.4, 8.2, 16], [12.4, 9.4, 20]]];
const ALLEY_WIRES = [[[-22, 5.8, 8.7], [-21, 6.0, 13.3]], [[-12, 6.4, 8.7], [-9.0, 6.6, 13.3]], [[-4, 5.4, 8.7], [-6.0, 5.6, 13.3]], [[-1.4, 5.6, 8.7], [-1.4, 5.6, 13.3]]];
const CAMP_CABINS = [[-17, -7], [-17, 1], [-17, 9], [-8, 6]];
const HINTS = {
  city: {
    dark: true, cruise: 17, birds: [['pigeon', 7], ['pigeon', 6], ['pigeon', 5], ['sparrow', 5], ['sparrow', 4]],
    // [x, z, r, street axis ('x' / 'z' / null)]
    ground: [[5, -8, 2.4, null], [5, 12, 2, 'z'], [5, -20, 2, 'z'], [-6, -2.3, 1.4, 'x'], [-18.5, -2.3, 1.4, 'x'], [17, -2.3, 1.4, 'x'], [-8, -14.8, 1.5, 'x'], [17.5, -14.8, 1.4, 'x'], [-0.9, 3.5, 1.2, 'z'], [10.7, 4.5, 1.2, 'z'], [-11, 11, 1.8, 'x'], [-19, 11, 1.6, 'x'], [18, 13.5, 2.2, null], [16, 20.5, 1.8, null], [-14, -8.5, 2.2, 'x'], [16, -8.5, 2.2, 'x']],
    // [ax, ay, az, bx, by, bz, face (yaw the birds look along: out over the street) or null, sag]
    lines: [
      [-10.75, 3.5, -0.74, -5.65, 3.5, -0.74, PI], [-2.25, 3.45, 1.75, -2.25, 3.45, 5.45, HP], [-21.45, 3.475, -0.74, -16.55, 3.475, -0.74, PI],     // shop signs
      [15.55, 3.5, -0.74, 21.65, 3.5, -0.74, PI], [12.25, 3.4, 0.75, 12.25, 3.4, 4.05, -HP], [-2.2, 3.45, 16.25, -2.2, 3.45, 20.95, HP],
      [-23.1, 2.79, -1.66, -17.1, 2.79, -1.66, PI],                                                                                            // the laundromat awning
      [12.7, 7.6, -0.78, 23.7, 7.6, -0.78, PI], [12.22, 7.6, -0.4, 12.22, 7.6, 8.9, -HP], [-14.9, 7.8, -16.22, -2.6, 7.8, -16.22, 0], [-2.22, 7.8, -23.7, -2.22, 7.8, -16.6, HP],   // roof edges
      [-11.9, 10.6, 13.22, -2.6, 10.6, 13.22, PI], [-2.22, 10.6, 13.6, -2.22, 10.6, 23.7, HP], [-12.9, 14, -0.78, -2.6, 14, -0.78, PI], [-2.22, 14, -0.4, -2.22, 14, 8.4, HP],
      [-23.7, 10.8, -0.78, -13.3, 10.8, -0.78, PI], [12.6, 11, -16.22, 17.8, 11, -16.22, 0], [-23.8, 13.2, -16.22, -15.3, 13.2, -16.22, 0],
      [-11.6, 15.3, -19.45, -3.6, 15.3, -19.45, 0], [-11.6, 10.83, -18.62, -3.6, 10.83, -18.62, 0],                                            // the billboard and its catwalk
      ...[...CITY_WIRES, ...ALLEY_WIRES].flatMap(([a, b]) => [[a[0], a[1] + 0.012, a[2], b[0], b[1] + 0.012, b[2], null, 0.06], ...(CITY_WIRES.some(w => w[0] === a) ? [[a[0], a[1] - 0.39, a[2], b[0], b[1] - 0.39, b[2], null, 0.06]] : [])]),
      ...CITY_POSTS.map(p => p.line),
    ],
    perches: CITY_POSTS.map(p => p.top),
    lights: CITY_POSTS.map(p => p.light),
  },
  camp: {
    dark: true, cruise: 16, birds: [['crow', 4], ['crow', 3], ['junco', 6], ['junco', 5]], pines: true,
    ground: [[3, -9, 2.4, null], [-1.5, 1.5, 1.8, null], [6.5, 4.5, 1.6, null], [0, -13.2, 1.3, 'x'], [15, 0, 2.2, null], [3, 17, 2.3, null], [-10, 18, 1.8, null], [4, -16, 0.6, 'z'], [-12.5, -2.5, 0.9, 'z'], [7.5, -6, 1.6, null]],
    lines: [
      ...CAMP_CABINS.map(([x, z]) => [x, 4.395, z - 3.3, x, 4.395, z + 3.3, null]),
      [9.7, 5.745, -8.5, 21.3, 5.745, -8.5, null], [10.7, 4.92, 6.5, 19.3, 4.92, 6.5, null], [11.8, 3.42, 16.5, 17.2, 3.42, 16.5, null], [-12.3, 3.885, -11.75, -4.7, 3.885, -11.75, null],   // roof ridges
      [-4.15, 2.49, 5.5, -0.85, 2.49, 5.5, null],                                                                                                // the swing set
      [-10.9, 3.95, 2.2, -14.3, 2.45, 2.6, null, 0.06], [-10.9, 3.95, 2.2, -11.2, 3.95, 11.2, null, 0.06], [-11.2, 3.95, 11.2, -14.3, 2.45, 10.6, null, 0.06], [-10.9, 3.95, 2.2, -10.62, 2.5, 4.2, null, 0.06],
      [-10.9, 3.95, 2.2, -6.5, 3.4, -3.5, null, 0.06], [-6.5, 3.4, -3.5, -5.1, 2.5, -9.6, null, 0.06], [10.4, 2.75, -3.6, 11.4, 2.3, 2.6, null, 0.06],   // wires
      [-10.9, 3.745, 2.2, -10.3, 3.745, 2.2, null], [-11.2, 3.745, 11.2, -10.6, 3.745, 11.2, null],                                               // pole crossarms
      [-2.2, 4.77, 13.7, -1.6, 4.79, 13.7, null], [12.6, 0.935, -2.6, 12.6, 0.935, 2.2, -HP],                                                    // the lot's lamp, the archery log
    ],
    perches: [[6.5, 7.74, -8], [-10.9, 4.06, 2.2], [-11.2, 4.06, 11.2], [-1.05, 4.66, 13.7], [20.28, 1.68, -2], [20.28, 1.68, -0.2], [20.28, 1.68, 1.6]],
    snags: [[-7.2, -5.0]],
    lights: [[-10.4, 3.55, 2.2], [-1.1, 4.45, 13.7], [9.72, 2.45, -9.6], [2.0, 0.55, -21.1], [-8.6, 0.8, 19.2]],
  },
  prison: { dark: true, indoor: true },
  manor: { dark: true, indoor: true },   // MANOR (a storm: no birds out; moths round the lamps)
  hunt: {   // the deer hunt: crows on the pine tops, juncos and sparrows on the ground round the camp and the feeders
    cruise: 18, birds: [['crow', 2], ['junco', 4], ['sparrow', 3]], pines: true,
    ground: [[-11, 21, 2, null], [-4, 25, 1.8, null], [5.8, -5.6, 1.2, null], [-9, -11.6, 1, null], [11.3, 6.4, 1, null], [-1.5, -9.5, 1.4, null], [-13, 18.5, 1.4, null]],
    lines: [[-16.5, 3.42, 18.3, -16.5, 3.42, 22.2, null], [18.5, 5.74, -1.6, 18.5, 5.74, 1.6, null], [-13.6, 2.52, 16.2, -10.8, 2.52, 16.2, null]],
    perches: [[5, 3.12, -7], [-9, 2.35, -12.5]],
  },   // (mostly a roofed block: no birds; moths round the lights)
  basement: {
    dark: true, indoor: true, rats: 6,
    lights: [[-7.5, 1.95, -2], [-5.4, 2.0, -6.4], [0.6, 2.0, -8.4], [7.6, 2.0, -9.0], [1.8, 2.0, -4.3], [-1.6, 2.0, -0.4], [-7.6, 2.0, 4.4], [-2.4, 2.0, 4.6], [-2.6, 1.8, 9.6], [1.9, 2.0, 11.3], [7.4, 1.85, 9.0], [-8, 2.3, -10.9]],
  },
};

// ------------------------------------------------------------------ helpers for paths
const _v = new THREE.Vector3();
function makePath(pts) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), L = Math.max(0.05, curve.getLength()), n = Math.max(2, Math.ceil(L / 0.2)), sp = curve.getSpacedPoints(n);
  const a = new Float32Array(sp.length * 3); sp.forEach((p, i) => { a[i * 3] = p.x; a[i * 3 + 1] = p.y; a[i * 3 + 2] = p.z; });
  return { a, n: sp.length, step: L / n, total: L };
}
// position and direction at distance d along a path
function along(path, d, out, dir) {
  const f = clamp(d / path.step, 0, path.n - 1.0001), i = Math.floor(f), t = f - i, a = path.a, o = i * 3;
  out[0] = mix(a[o], a[o + 3], t); out[1] = mix(a[o + 1], a[o + 4], t); out[2] = mix(a[o + 2], a[o + 5], t);
  dir[0] = a[o + 3] - a[o]; dir[1] = a[o + 4] - a[o + 1]; dir[2] = a[o + 5] - a[o + 2];
}
const _P = [0, 0, 0], _D = [0, 0, 0];

// a tiny binary heap for the rats' path search
class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) { const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val); while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
  pop() { const k = this.k, v = this.v, top = v[0], lk = k.pop(), lv = v.pop(); if (k.length) { let i = 0; const n = k.length; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = lk; v[i] = lv; } return top; }
}

// ------------------------------------------------------------------ Life
export class Life {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); this.group.name = 'life'; scene.add(this.group);
    this.uTime = { value: 0 }; this.herds = {}; this.ev = []; this.t = 0;
    this.birds = []; this.flocks = []; this.spots = []; this.flies = []; this.rats = []; this.moths = []; this.corpses = [];
    this.nodes = []; this.hides = []; this.lights = [];
    this.world = new World([], null); this.key = null; this.cruise = 16; this.lightAt = null; this.dark = false;
    this.head = new THREE.Vector3(0, 1.6, 0); this.headV = 0; this._hands = []; this._buzz = 0; this._sync = 0; this._mothT = 0; this._scatT = 0;
    this.stats = { ms: 0, birds: 0, flies: 0, rats: 0, moths: 0, calls: 0, tris: 0 };
  }
  // ---------------------------------------------------------------- meshes, made the first time they're needed
  herd(kind) {
    if (this.herds[kind]) return this.herds[kind];
    const u = k => ({ value: k }), U = { uTime: this.uTime };
    let geo, mat, cap;
    if (SPECIES[kind]) {
      geo = birdGeo(SPECIES[kind].geo(), COLS[kind]); const d = geo.userData;
      mat = lifeMat(kind, 'bird', { ...U, uNeck: u(new THREE.Vector3(...d.neck)), uSh: u(new THREE.Vector3(...d.sh)), uTail: u(new THREE.Vector3(...d.tail)), uSpan: u(d.span), uFlap: u(new THREE.Vector2()) });
      cap = SPECIES[kind].cap;
    } else if (kind === 'rat') {
      geo = ratGeo(); const d = geo.userData;
      mat = lifeMat(kind, 'rat', { ...U, uNeck: u(new THREE.Vector3(...d.neck)), uSh: u(new THREE.Vector3()), uTail: u(new THREE.Vector3(...d.tail)), uSpan: u(1), uFlap: u(new THREE.Vector2()) }); cap = 12;
    } else {
      geo = kind === 'fly' ? flyGeo() : mothGeo(); const d = geo.userData;
      mat = lifeMat(kind, 'bug', { ...U, uNeck: u(new THREE.Vector3()), uSh: u(new THREE.Vector3(...d.sh)), uTail: u(new THREE.Vector3()), uSpan: u(1), uFlap: u(kind === 'fly' ? new THREE.Vector2(1.05, 0.35) : new THREE.Vector2(0.95, 0.25)) });
      cap = kind === 'fly' ? 110 : 32;
    }
    return this.herds[kind] = new Herd(this.group, geo, mat, cap, kind);
  }

  // ---------------------------------------------------------------- the map
  setMap(key, opts = {}) {
    this.clear();
    this.key = key; const H = HINTS[key] ?? {}, sp = opts.spots ?? {};
    const b = opts.bounds ?? { minX: -(opts.half ?? 12), maxX: opts.half ?? 12, minZ: -(opts.half ?? 12), maxZ: opts.half ?? 12 };
    this.world = new World(opts.boxes ?? [], b);
    this.lightAt = opts.lightAt ?? null;
    this.dark = opts.dark ?? H.dark ?? false;
    const indoor = opts.indoor ?? H.indoor ?? false;
    this.cruise = H.cruise ?? 14;
    // lights for the moths
    const L = [];
    const addL = l => { if (!l) return; const p = Array.isArray(l) ? l : [l.x, l.y, l.z]; if (l.p !== undefined && (l.p > 60 || l.p < 0.25)) return; if (p[1] < 0.3 || !this.world.inside(p[0], p[2], -1)) return; if (L.some(q => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 0.8)) return; L.push(p); };
    (opts.lights ?? []).forEach(addL); (sp.lights ?? []).forEach(addL); if (!L.length) (H.lights ?? []).forEach(addL);
    this.lights = L;
    // birds
    if (!indoor) {
      this._buildSpots(key, H, sp, b);
      const list = H.birds ?? [['sparrow', 5], ['pigeon', 5]];
      if (this.spots.length) for (const [kind, n] of list) this._makeFlock(kind, n);
    }
    // rats
    if (opts.rats || H.rats) this._buildRats(H.rats ?? 5);
  }
  clear() {
    this.birds = []; this.flocks = []; this.spots = []; this.flies = []; this.rats = []; this.moths = []; this.corpses = []; this.nodes = []; this.hides = [];
    for (const h of Object.values(this.herds)) { h.begin(); h.end(); }
  }

  // ---------------------------------------------------------------- perches and patches
  _buildSpots(key, H, sp, b) {
    const W = this.world, S = this.spots, inB = (x, z, m = 1) => x > b.minX - m && x < b.maxX + m && z > b.minZ - m && z < b.maxZ + m;
    const line = (l, o = {}) => {
      const [ax, ay, az, bx, by, bz, face = null, sag = 0] = l; if (!inB(ax, az) || !inB(bx, bz)) return;
      const L = Math.hypot(bx - ax, by - ay, bz - az); if (L < 0.2) return;
      const n = Math.max(1, Math.floor(L / 0.12)), slots = [];
      for (let i = 0; i <= n; i++) { const t = (i + 0.5) / (n + 1), y = mix(ay, by, t) - Math.sin(t * PI) * sag; const dx = bx - ax, dz = bz - az; const perp = Math.atan2(dz, -dx); slots.push({ x: mix(ax, bx, t), y, z: mix(az, bz, t), yaw: face ?? perp, flip: face === null, bird: null }); }
      S.push({ type: 'line', slots, face, out: face === null ? null : [[Math.sin(face), Math.cos(face)]], x: (ax + bx) / 2, y: (ay + by) / 2, z: (az + bz) / 2, ...o });
    };
    const point = (p, o = {}) => { if (!inB(p[0], p[2])) return; S.push({ type: 'point', slots: [{ x: p[0], y: p[1], z: p[2], yaw: R(-PI, PI), flip: true, bird: null }], face: null, out: null, x: p[0], y: p[1], z: p[2], ...o }); };
    const ground = ([x, z, r, axis = null], o = {}) => { if (!inB(x, z, 0)) return; const out = axis === 'x' ? [[1, 0], [-1, 0]] : axis === 'z' ? [[0, 1], [0, -1]] : null; S.push({ type: 'ground', x, z, r, y: W.ground(x, z, 0.5), out, ap: out, used: 0, cap: Math.max(2, Math.floor(r * r * 4)), ...o }); };
    (H.lines ?? []).forEach(l => line(l)); (sp.lines ?? []).forEach(l => line(l));
    (H.perches ?? []).forEach(p => point(p)); (sp.perches ?? []).forEach(p => point(Array.isArray(p) ? p : [p.x, p.y, p.z]));
    (H.ground ?? []).forEach(g => ground(g)); (sp.ground ?? []).forEach(g => ground(g));
    // trees, worked out from their trunk boxes: the tips of pines whose height we can read, dead snags
    if (H.pines) {
      const tips = [];
      for (const B of W.boxes) {
        const w = B.max.x - B.min.x, d = B.max.z - B.min.z, h = B.max.y;
        if (B.min.y > 0.05 || w > 0.6 || d > 0.6 || w < 0.15 || h < 5.03 || h > 6.45) continue;   // (trunks cut off at exactly 5 m are other trees)
        const x = (B.min.x + B.max.x) / 2, z = (B.min.z + B.max.z) / 2; if (!inB(x, z, -1)) continue;
        tips.push([x, h / 0.7 + 0.35 - 0.16, z]);
      }
      // the ones nearest the open middle of the map
      const mx = (b.minX + b.maxX) / 2, mz = (b.minZ + b.maxZ) / 2;
      tips.sort((p, q) => Math.hypot(p[0] - mx, p[2] - mz) - Math.hypot(q[0] - mx, q[2] - mz)).slice(0, 14).forEach(p => point(p, { for: ['crow'] }));
    }
    for (const [x, z] of H.snags ?? []) { const B = W.boxes.find(B => Math.hypot((B.min.x + B.max.x) / 2 - x, (B.min.z + B.max.z) / 2 - z) < 0.3 && B.max.x - B.min.x < 0.6); if (B) point([x, B.max.y / 0.6 - 0.03, z], { for: ['crow'] }); }
    // a map we know nothing about: narrow tops of walls, fences and posts with open sky over them, and open floor
    if (!HINTS[key]) {
      for (const B of W.boxes) {
        const w = B.max.x - B.min.x, d = B.max.z - B.min.z, top = B.max.y; if (top < 0.9 || top > 12 || Math.min(w, d) > 0.5 || Math.max(w, d) < 0.25) continue;
        const cx = (B.min.x + B.max.x) / 2, cz = (B.min.z + B.max.z) / 2; if (!inB(cx, cz, 0)) continue;
        if (W.boxes.some(o => o !== B && o.min.y > top - 0.01 && o.min.y < top + 6 && o.min.x < B.max.x && o.max.x > B.min.x && o.min.z < B.max.z && o.max.z > B.min.z)) continue;
        if (w >= d) line([B.min.x + 0.05, top, cz, B.max.x - 0.05, top, cz, null]); else line([cx, top, B.min.z + 0.05, cx, top, B.max.z - 0.05, null]);
      }
      for (let i = 0, n = 0; i < 200 && n < 8; i++) { const x = R(b.minX + 2, b.maxX - 2), z = R(b.minZ + 2, b.maxZ - 2); if (W.blocked(x, z, 0.02, 2.5, 1.0)) continue; ground([x, z, 1.4, null]); n++; }
    }
  }
  _spotOK(s, kind) { return !s.for || s.for.includes(kind); }
  // room for n birds of a kind: returns slot positions or null
  _reserve(s, n, kind) {
    const S = SPECIES[kind], W = this.world;
    if (s.type === 'ground') {
      if (s.used + n > s.cap) return null;
      const out = [];
      for (let i = 0; i < 40 && out.length < n; i++) {
        const a = R(0, TAU), r = Math.sqrt(Math.random()) * s.r, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
        if (!W.inside(x, z, 0.3)) continue;
        const y = W.ground(x, z, s.y + 0.25); if (Math.abs(y - s.y) > 0.2 || W.blocked(x, z, y + 0.02, y + 0.3, 0.08)) continue;
        if (out.some(o => Math.hypot(o.x - x, o.z - z) < S.gap * 0.8)) continue;
        out.push({ spot: s, x, y, z, yaw: R(-PI, PI) });
      }
      if (out.length < n) return null;
      s.used += n; return out;
    }
    const sl = s.slots, k = Math.max(1, Math.round(S.gap / 0.12)), free = i => { for (let j = Math.max(0, i - k + 1); j < Math.min(sl.length, i + k); j++) if (sl[j].bird) return false; return true; };
    if (s.type === 'point') { if (n > 1 || sl[0].bird) return null; sl[0].bird = 'r'; return [{ spot: s, slot: sl[0], x: sl[0].x, y: sl[0].y, z: sl[0].z, yaw: sl[0].yaw }]; }
    for (let tries = 0; tries < 6; tries++) {
      let i = Math.floor(R(0, sl.length)); const got = [];
      while (i < sl.length && got.length < n) { if (free(i)) { got.push(i); sl[i].bird = 'r'; i += k + (Math.random() < 0.4 ? 1 : 0); } else i++; }
      if (got.length === n) return got.map(i => { const q = sl[i], f = q.flip && Math.random() < 0.5 ? PI : 0; return { spot: s, slot: q, x: q.x, y: q.y, z: q.z, yaw: q.yaw + f + R(-0.25, 0.25) }; });
      for (const i of got) sl[i].bird = null;
    }
    return null;
  }
  _release(b) { const r = b.home; if (!r) return; if (r.slot) r.slot.bird = null; else if (r.spot.type === 'ground') r.spot.used = Math.max(0, r.spot.used - 1); b.home = null; }
  // pick a place for a flock to go: away from danger, not on top of you, preferably where you'll see them
  _chooseSpot(fl, from) {
    const S = SPECIES[fl.kind], h = this.head, n = fl.birds.length; let best = null, bs = -1e9;
    for (const s of this.spots) {
      if (!this._spotOK(s, fl.kind) || s.corpse || s === fl.spot) continue;
      const dh = Math.hypot(s.x - h.x, (s.y ?? 0) - h.y, s.z - h.z); if (dh < S.flush * 2) continue;
      const df = from ? Math.hypot(s.x - from.x, s.z - from.z) : 99; if (df < 9) continue;
      let sc = R(0, 3) + (s.type === 'ground' ? (1 - S.perch) * 3 : S.perch * 3) - Math.abs(dh - 14) * 0.12;
      if (s.type === 'ground' && s.used) sc -= 1;
      if (sc > bs) { const slots = this._reserve(s, n, fl.kind); if (!slots) continue; if (best) this._unreserve(best.slots); best = { s, slots }; bs = sc; }
    }
    return best;
  }
  _unreserve(slots) { for (const q of slots) { if (q.slot) q.slot.bird = null; else q.spot.used = Math.max(0, q.spot.used - 1); } }

  // ---------------------------------------------------------------- flocks
  _makeFlock(kind, n) {
    const S = SPECIES[kind], fl = { kind, birds: [], spot: null, st: 'set', idleT: R(20, 70), callT: R(...S.call), backT: 0, landed: false, corpse: null };
    for (let i = 0; i < n; i++) {
      const v = pick(S.var), b = {
        kind, S, fl, st: 'gone', x: 0, y: 0, z: 0, yaw: R(-PI, PI), yawT: 0, pitch: 0, roll: 0, home: null, path: null, pd: 0, pv: 0, go: null, dest: null,
        fold: 1, flap: 0, flapPh: R(0, TAU), amp: 0, bend: 0, tuck: 0, tail: 0, hp: 0, hy: 0, hf: 0, hpT: 0, hyT: 0, bodyP: 0, hop: 0,
        act: 'idle', actT: R(0.5, 3), lookT: 0, pk: 0, wx: 0, wz: 0, step: 0, hopT: 0, hx0: 0, hz0: 0, hx1: 0, hz1: 0, bt: R(0, 1), glideT: 0,
        sc: R(0.92, 1.08), V: v, L: [1, 1, 1], Lt: R(0, 0.5),
      };
      fl.birds.push(b); this.birds.push(b);
    }
    this.flocks.push(fl);
    const pick0 = this._chooseSpot(fl, null);
    if (pick0 && Math.random() < 0.85) { fl.spot = pick0.s; fl.birds.forEach((b, i) => this._settle(b, pick0.slots[i], true)); }
    else { if (pick0) this._unreserve(pick0.slots); fl.st = 'gone'; fl.backT = R(3, 25); }
  }
  _settle(b, q, quiet) {
    b.home = q; b.x = q.x; b.y = q.y; b.z = q.z; b.st = q.spot.type === 'ground' ? 'ground' : 'perch';
    if (quiet) { b.yaw = q.yaw; b.fold = 1; b.amp = 0; b.tuck = 0; } else { b.act = 'settle'; b.actT = R(0.35, 0.6); }
    b.yawT = b.st === 'perch' ? q.yaw : b.yaw; b.path = null; b.dest = null; b.pitch = 0; b.roll = 0;
  }
  // the whole flock goes: from a danger at 'src' ({x, z}), loud 0..1, why: 'near' | 'noise' | 'move'
  _flush(fl, src, loud, why, delay = 0) {
    if (fl.st !== 'set') return;
    const S = SPECIES[fl.kind]; let leave = why === 'noise' ? Math.random() < 0.3 + 0.45 * loud : why === 'near' ? Math.random() < 0.18 : false;
    let dest = leave ? null : this._chooseSpot(fl, src);
    if (!dest) leave = true;
    fl.st = 'fly'; fl.landed = false; fl.spot = dest?.s ?? null;
    if (fl.corpse) { this.spots = this.spots.filter(s => s !== fl.corpse); fl.corpse = null; }
    let cx = 0, cy = 0, cz = 0, n = 0;
    fl.birds.forEach((b, i) => {
      if (b.st === 'gone') return;
      let ax = b.x - src.x, az = b.z - src.z; const l = Math.hypot(ax, az); if (l < 0.01) { const a = R(0, TAU); ax = Math.cos(a); az = Math.sin(a); } else { ax /= l; az /= l; }
      b.go = { d: delay + R(0, why === 'move' ? 0.6 : 0.22) + (i === 0 ? 0 : R(0, 0.12)), ax, az, slot: dest ? dest.slots[i] : null };
      cx += b.x; cy += b.y; cz += b.z; n++;
    });
    if (dest) for (let i = n; i < dest.slots.length; i++) this._unreserve([dest.slots[i]]);
    if (n && why !== 'move') this.ev.push({ type: 'takeoff', kind: fl.kind, pos: new THREE.Vector3(cx / n, cy / n, cz / n), n });
    else if (n) this.ev.push({ type: 'takeoff', kind: fl.kind, pos: new THREE.Vector3(cx / n, cy / n, cz / n), n, calm: true });
  }
  _startFly(b) {
    const g = b.go; b.go = null;
    const from = b.home?.spot; this._release(b);
    let dx = g.ax, dz = g.az;
    if (from?.out) { let best = -9; for (const [ox, oz] of from.out) { const d = ox * g.ax + oz * g.az + R(0, 0.3); if (d > best) { best = d; dx = ox; dz = oz; } } }
    const V = (x, y, z) => new THREE.Vector3(x, y, z), P0 = V(b.x, b.y, b.z);
    const pts = [P0, V(b.x + dx * 0.7, b.y + 0.55, b.z + dz * 0.7), V(b.x + dx * 2.8, b.y + 2.0, b.z + dz * 2.8)];
    const q = g.slot;
    if (q) this._pathTo(pts, q); else { const alt = Math.max(b.y + 6, this.cruise + R(3, 9)); pts.push(V(b.x + dx * 13, mix(b.y, alt, 0.6), b.z + dz * 13), V(b.x + dx * 55, alt, b.z + dz * 55)); }
    b.path = makePath(pts); b.pd = 0; b.pv = 1.2; b.st = 'fly'; b.dest = q; b.yaw = Math.atan2(dx, dz);
    b.amp = 1.1; b.fold = 0.6;
  }
  // from the end of pts to slot q, coming in from the open side
  _pathTo(pts, q) {
    const V = (x, y, z) => new THREE.Vector3(x, y, z), s = q.spot, last = pts[pts.length - 1];
    let ax, az; const tx = last.x - q.x, tz = last.z - q.z, tl = Math.hypot(tx, tz) || 1;
    const opts = s.ap ?? (s.face != null ? [[Math.sin(s.face), Math.cos(s.face)]] : null);
    if (opts) { let best = -9; for (const [ox, oz] of opts) { const d = (ox * tx + oz * tz) / tl; if (d > best) { best = d; ax = ox; az = oz; } } }
    else { ax = tx / tl; az = tz / tl; }
    if (tl < 7 && Math.abs(last.y - q.y) < 5) {
      pts.push(V(q.x + ax * 1.4, q.y + 0.6, q.z + az * 1.4));
    } else {
      const alt = Math.max(q.y + 3, this.cruise), Q = V(q.x + ax * 7, Math.max(q.y + 2.5, alt * 0.8), q.z + az * 7);
      pts.push(V((last.x + Q.x) / 2, alt, (last.z + Q.z) / 2), Q, V(q.x + ax * 2.2, q.y + 0.9, q.z + az * 2.2));
    }
    pts.push(V(q.x + ax * 0.45, q.y + 0.12, q.z + az * 0.45), V(q.x, q.y, q.z));
  }
  // a flock that left comes back, to somewhere new
  _return(fl) {
    const d = this._chooseSpot(fl, null); if (!d) { fl.backT = R(5, 15); return; }
    fl.st = 'fly'; fl.spot = d.s; fl.landed = false;
    const a = R(0, TAU), ex = Math.sin(a), ez = Math.cos(a);
    fl.birds.forEach((b, i) => {
      const q = d.slots[i], E = new THREE.Vector3(q.x + ex * 50 + R(-2, 2), this.cruise + R(6, 12), q.z + ez * 50 + R(-2, 2));
      const pts = [E, new THREE.Vector3(mix(E.x, q.x, 0.5), this.cruise + R(2, 4), mix(E.z, q.z, 0.5))]; this._pathTo(pts, q);
      b.path = makePath(pts); b.pd = -R(0, 1.5) * b.S.speed; b.pv = b.S.speed; b.st = 'fly'; b.dest = q; b.x = E.x; b.y = E.y; b.z = E.z; b.fold = 0; b.tuck = 1; b.amp = 1;
    });
  }

  // ---------------------------------------------------------------- update
  update(dt, ctx = {}) {
    const t0 = performance.now();
    dt = Math.min(Math.max(dt, 0), 0.1); this.t += dt; this.uTime.value = this.t;
    this.ev.length = 0;
    if (ctx.head) { const d = Math.hypot(ctx.head.x - this.head.x, ctx.head.z - this.head.z); this.headV = dt > 0 ? ease(this.headV, Math.min(8, d / dt), 6, dt) : this.headV; this.head.copy(ctx.head); }
    // hands: where they are and how fast they're moving
    const hands = ctx.hands ?? [];
    for (let i = 0; i < hands.length; i++) { const h = hands[i], o = this._hands[i] ??= { x: h.x, y: h.y, z: h.z, v: 0 }; const v = dt > 0 ? Math.hypot(h.x - o.x, h.y - o.y, h.z - o.z) / dt : 0; o.v = Math.min(20, v); o.x = h.x; o.y = h.y; o.z = h.z; }
    this._hands.length = hands.length;
    this._syncCorpses(ctx, dt);
    this._updBirds(dt);
    this._updFlies(dt);
    this._updRats(dt);
    this._updMoths(dt);
    this._draw();
    this.stats.ms = ease(this.stats.ms, performance.now() - t0, 3, 1);
    return this.ev;
  }

  // a gunshot, a bang, a scream at pos
  noise(pos, loud = 1) {
    loud = clamp(loud, 0, 1);
    const rb = 6 + 60 * loud;
    for (const fl of this.flocks) {
      if (fl.st !== 'set') continue;
      let dm = 1e9; for (const b of fl.birds) if (b.st !== 'gone') dm = Math.min(dm, Math.hypot(b.x - pos.x, b.y - pos.y, b.z - pos.z));
      if (dm < rb * (fl.kind === 'crow' ? 1.3 : 1)) this._flush(fl, pos, loud, 'noise', dm / 340 + R(0.03, 0.15));
    }
    const rr = 3 + 22 * loud;
    for (const r of this.rats) { const d = Math.hypot(r.x - pos.x, r.z - pos.z); if (d > rr) continue; if (r.st === 'hidden') r.t = Math.max(r.t, R(8, 20) * loud); else this._ratFlee(r, pos); }
    if (loud > 0.5) { const rf = 1 + 2.5 * loud; let n = 0; for (const f of this.flies) { const d = Math.hypot(f.x - pos.x, f.y - pos.y, f.z - pos.z); if (d < rf) { this._scatter(f, pos.x, pos.y, pos.z, 1.5); n++; } } }
  }

  // 0..1: how loud the flies are at your head
  buzzLevel(head = this.head) {
    let s = 0;
    for (const f of this.flies) { if (f.mode === 'gone') continue; const d2 = (f.x - head.x) ** 2 + (f.y - head.y) ** 2 + (f.z - head.z) ** 2; s += (f.mode === 'land' ? 0.12 : 1) / (1 + d2 / 0.09); }
    return clamp(1 - Math.exp(-s * 0.55), 0, 1);
  }

  // ---------------------------------------------------------------- birds
  _updBirds(dt) {
    const h = this.head, fast = this.headV > 1.6 ? 1.45 : 1;
    for (const fl of this.flocks) {
      if (fl.st === 'gone') { fl.backT -= dt; if (fl.backT <= 0) this._return(fl); continue; }
      if (fl.st === 'fly') {
        if (fl.birds.every(b => b.st === 'gone' && !b.go)) { fl.st = 'gone'; fl.backT = R(15, 60); }
        else if (fl.birds.every(b => b.st === 'gone' || ((b.st === 'ground' || b.st === 'perch') && !b.go && b.act !== 'settle'))) { fl.st = 'set'; fl.idleT = R(25, 80); }
      }
      if (fl.st === 'set') {
        // too close? (you, your hands)
        const S = SPECIES[fl.kind];
        for (const b of fl.birds) {
          if (b.st === 'gone') continue;
          const dy = b.y - h.y, dh = Math.hypot(b.x - h.x, b.z - h.z), d = Math.hypot(dh, dy * (b.st === 'perch' ? 1 : 0.4));
          let close = d < S.flush * fast;
          for (const o of this._hands) if (Math.hypot(b.x - o.x, b.y - o.y, b.z - o.z) < Math.min(1.3, S.flush * 0.6) * (o.v > 1.5 ? 1.5 : 1)) close = true;
          if (close) { this._flush(fl, h, 0, 'near'); break; }
        }
      }
      if (fl.st === 'set') {
        // now and then they move on by themselves; crows go to the dead
        fl.idleT -= dt;
        if (fl.idleT <= 0) {
          fl.idleT = R(25, 80);
          const S = SPECIES[fl.kind], c = S.scav && !fl.corpse ? this.corpses.find(c => c.kind === 'body' && c.deadFor > 18 && Math.hypot(c.x - h.x, c.z - h.z) > S.flush + 3) : null;
          if (c) this._toCorpse(fl, c); else if (Math.random() < 0.5) this._flush(fl, { x: fl.birds[0].x * 2 - h.x, z: fl.birds[0].z * 2 - h.z }, 0, 'move');
        }
        fl.callT -= dt;
        if (fl.callT <= 0) { const S = SPECIES[fl.kind]; fl.callT = R(...S.call); const b = pick(fl.birds); if (b.st !== 'gone' && !b.go) { this.ev.push({ type: 'call', kind: fl.kind, pos: new THREE.Vector3(b.x, b.y, b.z) }); b.act = 'call'; b.actT = fl.kind === 'crow' ? 0.9 : 0.4; } }
      }
    }
    for (const b of this.birds) {
      if (b.st === 'gone') continue;
      if (b.go) { b.go.d -= dt; b.bodyP = ease(b.bodyP, 0.2, 10, dt); b.hp = ease(b.hp, -0.25, 12, dt); if (b.go.d <= 0) this._startFly(b); }
      if (b.st === 'fly') this._fly(b, dt);
      else if (!b.go) b.st === 'ground' ? this._ground(b, dt) : this._perch(b, dt);
      b.Lt -= dt;
      if (b.Lt <= 0 && this.lightAt) { b.Lt = b.st === 'fly' ? 0.25 : R(0.6, 1.2); tint(this.lightAt(b.x, b.y + 0.1, b.z, _col), b.L); }
    }
  }
  // crows coming down beside a body
  _toCorpse(fl, c) {
    const a = R(0, TAU), r = R(1.0, 1.6), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
    if (!this.world.inside(x, z, 0.5) || this.world.blocked(x, z, 0.05, 0.4, 0.15)) return;
    const s = { type: 'ground', x, z, r: 0.7, y: this.world.ground(x, z, 0.5), out: null, ap: null, used: 0, cap: 6, corpse: c, for: [fl.kind] };
    this.spots.push(s);
    const slots = this._reserve(s, fl.birds.length, fl.kind); if (!slots) { this.spots.pop(); return; }
    fl.corpse = s;
    const keep = fl.corpse; this._flushTo(fl, { s, slots }); fl.corpse = keep;
  }
  _flushTo(fl, dest) {
    fl.st = 'fly'; fl.landed = false; fl.spot = dest.s;
    fl.birds.forEach((b, i) => { if (b.st === 'gone') return; const dx = dest.slots[i].x - b.x, dz = dest.slots[i].z - b.z, l = Math.hypot(dx, dz) || 1; b.go = { d: R(0, 0.5), ax: dx / l, az: dz / l, slot: dest.slots[i] }; });
  }
  _fly(b, dt) {
    const S = b.S, P = b.path;
    if (b.pd < 0) { b.pd += b.pv * dt; b.x = P.a[0]; b.y = P.a[1]; b.z = P.a[2]; b.hidden = true; return; }
    b.hidden = false;
    const rem = P.total - b.pd, vmax = S.speed * (b.dest ? 1 : 1.15);
    b.pv = Math.min(b.pv + 6 * dt, vmax, Math.sqrt(0.45 + 2 * 3.2 * Math.max(0, rem)));
    b.pd = Math.min(P.total, b.pd + b.pv * dt);
    along(P, b.pd, _P, _D);
    b.x = _P[0]; b.y = _P[1]; b.z = _P[2];
    const dh = Math.hypot(_D[0], _D[2]), slope = _D[1] / (dh + 1e-4), y0 = b.yaw;
    if (dh > 1e-4) b.yaw = easeA(b.yaw, Math.atan2(_D[0], _D[2]), 9, dt);
    const turn = dt > 0 ? wrapA(b.yaw - y0) / dt : 0;
    b.roll = ease(b.roll, clamp(-turn * 0.22, -0.75, 0.75), 6, dt);
    const landing = b.dest && rem < 1.6, takeoff = b.pd < 1.6;
    let pT = clamp(Math.atan(slope), -0.55, 0.7) * 0.7; if (landing) pT = mix(0.95, pT, rem / 1.6);
    b.pitch = ease(b.pitch, pT, 8, dt);
    // wings: flapping hard taking off, climbing and landing; gliding or bounding along
    let ampT = 1.05, hz = S.flapHz, foldT = 0;
    if (takeoff || landing) { ampT = 1.25; hz *= 1.2; }
    else if (slope > 0.12 || b.pv < vmax * 0.7) ampT = 1.1;
    else if (S.bound) { b.bt += dt; const c = b.bt % 0.5; if (c > 0.3) { ampT = 0; foldT = 0.85; } }
    else if (S.glide) {
      b.glideT -= dt; if (b.glideT < -1.4) b.glideT = R(0.6, 1.6);
      if (slope < -0.08 || b.glideT > 0) ampT = 0.06;
    }
    b.amp = ease(b.amp, ampT, 10, dt); b.fold = ease(b.fold, foldT, 16, dt);
    b.flapPh += TAU * hz * dt * (b.amp > 0.2 ? 1 : 0.3);
    b.flap = b.amp * Math.sin(b.flapPh) + 0.14 * (1 - b.fold); b.bend = -0.5 * b.amp * Math.cos(b.flapPh);
    b.tuck = ease(b.tuck, landing ? 0 : b.pd > 0.5 ? 1 : 0, 6, dt);
    b.tail = ease(b.tail, landing ? -0.35 : 0.05, 6, dt);
    b.hp = ease(b.hp, -b.pitch * 0.6, 8, dt); b.hy = ease(b.hy, 0, 8, dt); b.hf = 0; b.bodyP = 0; b.hop = 0;
    if (b.pd >= P.total - 1e-3) {
      if (b.dest) {
        this._settle(b, b.dest, false);
        if (!b.fl.landed) { b.fl.landed = true; this.ev.push({ type: 'land', kind: b.kind, pos: new THREE.Vector3(b.x, b.y, b.z), n: b.fl.birds.length }); }
      } else { b.st = 'gone'; b.path = null; }
    }
  }
  _settleAnim(b, dt) {
    // after landing: wings folding with a couple of flicks, body levelling
    b.flapPh += TAU * b.S.flapHz * 0.7 * dt; b.amp = ease(b.amp, 0, 6, dt);
    b.flap = b.amp * 0.5 * Math.sin(b.flapPh); b.fold = ease(b.fold, 1, 7, dt); b.tuck = ease(b.tuck, 0, 12, dt);
    b.pitch = ease(b.pitch, 0, 8, dt); b.roll = ease(b.roll, 0, 10, dt); b.tail = ease(b.tail, 0.1, 6, dt);
  }
  _ground(b, dt) {
    const S = b.S, W = this.world, home = b.home, sp = home?.spot;
    b.actT -= dt;
    if (b.act === 'settle') { this._settleAnim(b, dt); if (b.actT <= 0) b.act = 'idle'; return; }
    b.amp = ease(b.amp, 0, 8, dt); b.flap = 0; b.fold = ease(b.fold, 1, 10, dt); b.tuck = 0; b.roll = 0; b.pitch = ease(b.pitch, 0, 8, dt);
    const corpse = sp?.corpse?.corpse;
    if (b.actT <= 0 && b.act !== 'walk' && b.act !== 'hop') {
      const r = Math.random();
      if (r < 0.42) { b.act = 'peck'; b.actT = R(1, 3.5); b.pk = R(0.05, 0.3); }
      else if (r < 0.66) { b.act = 'idle'; b.actT = R(0.6, 2.4); }
      else {
        // somewhere to go, inside the patch (or round the body)
        let x, z;
        if (corpse && Math.random() < 0.8) { const a = Math.atan2(b.x - corpse.x, b.z - corpse.z) + R(-0.6, 0.6), d = R(0.3, 0.55); x = corpse.x + Math.sin(a) * d; z = corpse.z + Math.cos(a) * d; }
        else { const a = R(0, TAU), d = R(0.25, S.gait === 'hop' ? 0.7 : 1.1); x = b.x + Math.sin(a) * d; z = b.z + Math.cos(a) * d; if (sp && Math.hypot(x - sp.x, z - sp.z) > sp.r + 0.4) { x = mix(b.x, sp.x, 0.5); z = mix(b.z, sp.z, 0.5); } }
        const y = W.ground(x, z, b.y + 0.2);
        if (W.inside(x, z, 0.3) && Math.abs(y - b.y) < 0.2 && !W.blocked(x, z, y + 0.02, y + 0.3, 0.06)) { b.wx = x; b.wz = z; b.act = S.gait === 'hop' ? 'hop' : 'walk'; b.actT = 12; b.hopT = 0; b.yawT = Math.atan2(x - b.x, z - b.z); }
        else { b.act = 'idle'; b.actT = R(0.4, 1); }
      }
    }
    if (corpse && b.act === 'peck') b.yawT = Math.atan2(corpse.x - b.x, corpse.z - b.z);
    let hpT = 0, hyT = b.hyT, hf = 0;
    switch (b.act) {
      case 'idle': case 'call':
        b.lookT -= dt; if (b.lookT <= 0) { b.lookT = R(0.3, 1.2); b.hyT = R(-1, 1) * (S.gait === 'hop' ? 1.2 : 0.8); b.hpT = R(-0.3, 0.12); }
        hyT = b.hyT; hpT = b.hpT; b.bodyP = ease(b.bodyP, 0, 6, dt);
        if (b.act === 'call') { hpT = b.kind === 'crow' ? -0.35 + 0.35 * Math.max(0, Math.sin(b.actT * 18)) : -0.4; b.tail = 0.25 * Math.max(0, Math.sin(b.actT * 18)); if (b.actT <= 0) b.act = 'idle'; }
        break;
      case 'peck': {
        b.pk -= dt; hyT = 0;
        if (b.pk <= 0) b.pk = R(0.22, 0.7);
        const down = b.pk < 0.11; hpT = down ? S.peck : 0.15; b.bodyP = ease(b.bodyP, -0.22, 8, dt);
        break;
      }
      case 'walk': {
        const dx = b.wx - b.x, dz = b.wz - b.z, d = Math.hypot(dx, dz);
        if (d < 0.03) { b.act = 'idle'; b.actT = R(0.3, 1.2); break; }
        b.yawT = Math.atan2(dx, dz); const v = Math.min(S.walk, d * 3) * clamp(1 - Math.abs(wrapA(b.yawT - b.yaw)) / 1.2, 0.15, 1);
        b.x += Math.sin(b.yaw) * v * dt; b.z += Math.cos(b.yaw) * v * dt; b.y = ease(b.y, W.ground(b.x, b.z, b.y + 0.2), 20, dt);
        b.step += dt * S.stepHz * (v / S.walk); const ph = b.step % 1;
        hf = (ph < 0.3 ? -0.5 + ph / 0.3 : 0.5 - (ph - 0.3) / 0.7) * 0.03 * b.S.geo().span / 0.3;   // the head bobs: shoots forward, then holds still while the body catches up
        b.hop = Math.abs(Math.sin(ph * TAU)) * 0.004; hyT = 0; hpT = -0.05; b.bodyP = ease(b.bodyP, 0, 6, dt);
        break;
      }
      case 'hop': {
        if (b.hopT > 0) {
          b.hopT -= dt; const t = clamp(1 - b.hopT / 0.11, 0, 1);
          b.x = mix(b.hx0, b.hx1, t); b.z = mix(b.hz0, b.hz1, t); b.hop = Math.sin(t * PI) * 0.03;
          if (b.hopT <= 0) { b.hop = 0; b.pk = R(0.06, 0.35); b.y = W.ground(b.x, b.z, b.y + 0.2); }
        } else {
          b.pk -= dt;
          if (b.pk <= 0) {
            const dx = b.wx - b.x, dz = b.wz - b.z, d = Math.hypot(dx, dz);
            if (d < 0.04) { b.act = 'idle'; b.actT = R(0.3, 1.2); break; }
            const l = Math.min(d, R(0.06, 0.12)); b.hx0 = b.x; b.hz0 = b.z; b.hx1 = b.x + dx / d * l; b.hz1 = b.z + dz / d * l; b.hopT = 0.11; b.yaw = Math.atan2(dx, dz) + R(-0.3, 0.3); b.yawT = b.yaw;
          }
        }
        hyT = 0; hpT = 0;
        break;
      }
    }
    b.yaw = easeA(b.yaw, b.yawT, b.act === 'walk' ? 6 : 10, dt);
    b.hp = ease(b.hp, hpT, b.act === 'peck' ? 30 : 16, dt); b.hy = ease(b.hy, hyT, 18, dt); b.hf = ease(b.hf, hf, 30, dt);
    if (b.act !== 'call') b.tail = ease(b.tail, 0.08, 5, dt);
  }
  _perch(b, dt) {
    b.actT -= dt;
    if (b.act === 'settle') { this._settleAnim(b, dt); b.yaw = easeA(b.yaw, b.yawT, 6, dt); if (b.actT <= 0) b.act = 'idle'; return; }
    b.amp = 0; b.flap = 0; b.fold = ease(b.fold, 1, 10, dt); b.tuck = 0; b.roll = 0; b.pitch = ease(b.pitch, 0, 8, dt); b.hf = 0; b.hop = 0; b.bodyP = ease(b.bodyP, 0, 5, dt);
    if (b.actT <= 0 && b.act !== 'call') {
      const r = Math.random();
      if (r < 0.55) { b.act = 'idle'; b.actT = R(1, 4); }
      else if (r < 0.75) { b.act = 'preen'; b.actT = R(1.2, 3.5); b.hyT = (Math.random() < 0.5 ? -1 : 1) * R(2.0, 2.6); b.hpT = R(0.3, 0.7); }
      else if (r < 0.85 && b.home?.slot?.flip) { b.act = 'idle'; b.actT = R(1, 2); b.yawT = wrapA(b.yawT + PI); }
      else if (r < 0.92) { b.act = 'stretch'; b.actT = R(0.5, 0.9); }
      else { b.act = 'idle'; b.actT = R(2, 5); b.hpT = 0.9; b.hyT = 0; }   // dozing, head tucked down
    }
    let hpT = 0, hyT = 0;
    switch (b.act) {
      case 'idle': b.lookT -= dt; if (b.lookT <= 0 && b.hpT < 0.8) { b.lookT = R(0.4, 1.6); b.hyT = R(-1.1, 1.1); b.hpT = R(-0.3, 0.25); } hpT = b.hpT; hyT = b.hyT; break;
      case 'preen': hyT = b.hyT + Math.sin(this.t * 9) * 0.15; hpT = b.hpT + Math.sin(this.t * 13) * 0.12; break;
      case 'stretch': b.fold = ease(b.fold, 0.45, 8, dt); b.flap = 0.3 * Math.sin(b.actT * 6); hpT = -0.2; if (b.actT <= 0) b.act = 'idle'; break;
      case 'call': hpT = b.kind === 'crow' ? -0.35 + 0.35 * Math.max(0, Math.sin(b.actT * 18)) : -0.4; b.tail = 0.3 * Math.max(0, Math.sin(b.actT * 18)); if (b.actT <= 0) { b.act = 'idle'; b.actT = R(1, 3); } break;
    }
    b.yaw = easeA(b.yaw, b.yawT, 4, dt);
    b.hp = ease(b.hp, hpT, 14, dt); b.hy = ease(b.hy, hyT, 16, dt); if (b.act !== 'call') b.tail = ease(b.tail, 0.05, 5, dt);
  }

  // ---------------------------------------------------------------- bodies and blood (what the flies and the scavengers come to)
  _syncCorpses(ctx, dt) {
    const bodies = ctx.bodies ?? [], blood = ctx.blood ?? [], C = this.corpses;
    for (const c of C) c.seen = false;
    for (const bd of bodies) {
      const p = bd.pos; let best = null, bdist = 0.9;
      for (const c of C) if (c.kind === 'body' && !c.seen) { const d = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z); if (d < bdist) { bdist = d; best = c; } }
      if (!best) { best = { kind: 'body', x: p.x, y: p.y, z: p.z, deadFor: 0, src: bd, n: 0, floor: 0 }; C.push(best); }
      best.seen = true; best.x = p.x; best.y = p.y; best.z = p.z; best.deadFor = bd.deadFor ?? 0; best.src = bd;
    }
    this._sync -= dt;
    const full = this._sync <= 0; if (full) this._sync = 0.2;
    for (const c of C) if (c.kind === 'blood') { c.age += dt; if (!full) c.seen = true; }
    if (full) for (const p of blood) {
      let best = null; for (const c of C) if (c.kind === 'blood' && Math.hypot(c.x - p.x, c.z - p.z) < 0.45) { best = c; break; }
      if (!best) { best = { kind: 'blood', x: p.x, y: p.y, z: p.z, age: 0, n: 0 }; C.push(best); }
      best.seen = true;
    }
    for (let i = C.length - 1; i >= 0; i--) if (!C[i].seen) { const c = C[i]; for (const f of this.flies) if (f.a === c) { f.a = null; f.mode = 'out'; f.t = 4; } C.splice(i, 1); }
    for (const c of C) if (c.floor === undefined || full) c.floor = this.world.ground(c.x, c.z, c.y + 0.05);
  }

  // ---------------------------------------------------------------- flies
  _updFlies(dt) {
    const F = this.flies;
    // how many each body or pool should have: more the longer it's been dead
    let total = 0;
    for (const c of this.corpses) { c.want = c.kind === 'body' ? (c.deadFor < 4 ? 0 : Math.min(16, 1 + Math.floor((c.deadFor - 4) / 4))) : (c.age < 6 ? 0 : Math.min(4, 1 + Math.floor((c.age - 6) / 12))); c.n = 0; total += c.want; }
    const k = total > 100 ? 100 / total : 1;
    for (const f of F) if (f.a) f.a.n++;
    for (const c of this.corpses) {
      const want = Math.floor(c.want * k);
      if (c.n < want && Math.random() < dt * 2.5) {
        const a = R(0, TAU), d = R(3, 5);
        F.push({ a: c, x: c.x + Math.cos(a) * d, y: c.y + R(0.5, 2), z: c.z + Math.sin(a) * d, vx: 0, vy: 0, vz: 0, mode: 'in', t: 0, ph: R(0, TAU), w: R(2, 5) * (Math.random() < 0.5 ? -1 : 1), r: R(0.12, 0.5), hh: R(0.04, 0.45), jt: 0, jx: 0, jy: 0, jz: 0, s: R(0.85, 1.25), wph: R(0, TAU), calm: 0, lx: 0, ly: 0, lz: 0, ls: -1, yaw: 0, landP: R(0.06, 0.22) });
        c.n++;
      } else if (c.n > want) { const f = F.find(f => f.a === c && f.mode !== 'out'); if (f) { f.mode = 'out'; f.a = null; f.t = 4; c.n--; } }
    }
    // swatting: a fast hand through them scatters them; a hand right on a landed one lifts it
    this._scatT -= dt;
    for (const o of this._hands) {
      let n = 0;
      for (const f of F) {
        if (f.mode === 'out' || f.mode === 'scat') continue;
        const d = Math.hypot(f.x - o.x, f.y - o.y, f.z - o.z);
        if ((o.v > 0.9 && d < 0.45) || d < 0.12) { this._scatter(f, o.x, o.y, o.z, o.v > 0.9 ? 1 : 0.5); n++; }
      }
      if (n >= 2 && this._scatT <= 0) { this._scatT = 0.4; this.ev.push({ type: 'flies', act: 'scatter', pos: new THREE.Vector3(o.x, o.y, o.z), n }); }
    }
    for (let i = F.length - 1; i >= 0; i--) {
      const f = F[i], c = f.a;
      if (f.mode === 'out') {
        f.t -= dt; f.vx += (f.jx * 2 - f.vx) * dt * 2; f.vy += (1.2 - f.vy) * dt * 2; f.vz += (f.jz * 2 - f.vz) * dt * 2;
        if (f.jx === 0 && f.jz === 0) { const a = R(0, TAU); f.jx = Math.cos(a); f.jz = Math.sin(a); }
        f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; if (f.t <= 0) F.splice(i, 1); continue;
      }
      if (!c) { f.mode = 'out'; f.t = 3; continue; }
      if (f.mode === 'land') {
        f.t -= dt;
        const sp = c.src?.spots; if (f.ls >= 0 && sp?.[f.ls]) { const p = sp[f.ls]; f.x = p.x + f.lx; f.y = p.y + f.ly; f.z = p.z + f.lz; } else { f.x = c.x + f.lx; f.y = (c.kind === 'blood' ? c.y : c.y) + f.ly; f.z = c.z + f.lz; }
        if (Math.random() < dt * 0.8) f.yaw += R(-1, 1);   // shuffling round
        if (f.t <= 0) { f.mode = 'buzz'; f.vy = 0.8; f.vx = R(-0.5, 0.5); f.vz = R(-0.5, 0.5); }
        continue;
      }
      // flying: a loose orbit round the body, with sudden darts
      f.ph += f.w * dt; f.calm = Math.max(0, f.calm - dt);
      const spread = 1 + f.calm * 0.7, rr = f.r * spread;
      let tx = c.x + Math.cos(f.ph) * rr, ty = Math.max(c.floor + 0.03, c.y + f.hh * spread + 0.06 * Math.sin(f.ph * 2.3)), tz = c.z + Math.sin(f.ph) * rr * 0.8;
      let kp = 10, kd = 3.2, vmax = 2.6;
      if (f.mode === 'in') { kp = 4; kd = 2; vmax = 3.2; if (Math.hypot(f.x - c.x, f.z - c.z) < 0.8) f.mode = 'buzz'; }
      else if (f.mode === 'scat') { f.t -= dt; kp = 0; kd = 1.2; if (f.t <= 0) f.mode = 'buzz'; }
      else if (f.mode === 'toLand') {
        const sp = c.src?.spots; if (f.ls >= 0 && sp?.[f.ls]) { const p = sp[f.ls]; tx = p.x + f.lx; ty = p.y + f.ly; tz = p.z + f.lz; } else { tx = c.x + f.lx; ty = c.y + f.ly; tz = c.z + f.lz; }
        kp = 18; kd = 7; vmax = 1.0;
        if (Math.hypot(f.x - tx, f.y - ty, f.z - tz) < 0.02) { f.mode = 'land'; f.t = R(1.5, 8); f.vx = f.vy = f.vz = 0; continue; }
      }
      else if (f.mode === 'buzz' && f.calm <= 0 && Math.random() < dt * f.landP) {
        // somewhere to land: a body's spots, the top of the body, or the pool
        f.mode = 'toLand'; const sp = c.src?.spots;
        if (sp?.length) { f.ls = Math.floor(Math.random() * sp.length); f.lx = R(-0.03, 0.03); f.ly = 0.012; f.lz = R(-0.03, 0.03); }
        else if (c.kind === 'blood') { f.ls = -1; const a = R(0, TAU), d = R(0, 0.14); f.lx = Math.cos(a) * d; f.ly = 0.003; f.lz = Math.sin(a) * d; }
        else { f.ls = -1; const a = R(0, TAU), d = R(0, 0.1); f.lx = Math.cos(a) * d; f.ly = (c.src?.top ?? 0.1) + R(-0.01, 0.01); f.lz = Math.sin(a) * d; }
      }
      f.jt -= dt;
      if (f.jt <= 0 && f.mode !== 'toLand') { f.jt = R(0.06, 0.45); const a = R(0, TAU), e = R(-0.6, 0.6), s = R(0.6, 2.6); f.jx = Math.cos(a) * s; f.jy = e * s * 0.6; f.jz = Math.sin(a) * s; }
      else if (f.mode === 'toLand') { f.jx *= 0.8; f.jy *= 0.8; f.jz *= 0.8; }
      f.vx += ((tx - f.x) * kp - f.vx * kd + f.jx * 5) * dt; f.vy += ((ty - f.y) * kp - f.vy * kd + f.jy * 5) * dt; f.vz += ((tz - f.z) * kp - f.vz * kd + f.jz * 5) * dt;
      const v = Math.hypot(f.vx, f.vy, f.vz); if (v > vmax) { f.vx *= vmax / v; f.vy *= vmax / v; f.vz *= vmax / v; }
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      if (f.y < c.floor + 0.008) { f.y = c.floor + 0.008; f.vy = Math.abs(f.vy) * 0.5; }
      if (v > 0.05) f.yaw = Math.atan2(f.vx, f.vz);
    }
  }
  _scatter(f, x, y, z, k) {
    let dx = f.x - x, dy = f.y - y + 0.15, dz = f.z - z; const l = Math.hypot(dx, dy, dz) || 1, s = R(2, 3.5) * k;
    f.vx = dx / l * s; f.vy = dy / l * s + 0.6; f.vz = dz / l * s; f.mode = 'scat'; f.t = R(0.3, 0.7); f.calm = R(2.5, 5);
  }

  // ---------------------------------------------------------------- rats
  _buildRats(n) {
    const W = this.world, b = W.b, nodes = [], G = new Map(), gk = (x, z) => Math.floor(x / 0.3) + ',' + Math.floor(z / 0.3);
    const ok = (x, z) => W.inside(x, z, 0.12) && !W.solid(x, 0.04, z, 0.05) && W.ground(x, z, 0.1) < 0.05;
    const add = (x, z) => { if (!ok(x, z)) return; const k = gk(x, z); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const m of G.get((Math.floor(x / 0.3) + i) + ',' + (Math.floor(z / 0.3) + j)) ?? EMPTY) if (Math.hypot(nodes[m].x - x, nodes[m].z - z) < 0.28) return; const id = nodes.length; nodes.push({ x, z, nb: [], cover: 0, id }); (G.get(k) ?? G.set(k, []).get(k)).push(id); };
    // along the foot of every wall and big thing
    for (const B of W.boxes) {
      if (B.min.y > 0.08 || B.max.y < 0.12) continue;
      const o = 0.075, faces = [[B.min.x - o, B.min.z, B.min.x - o, B.max.z], [B.max.x + o, B.min.z, B.max.x + o, B.max.z], [B.min.x, B.min.z - o, B.max.x, B.min.z - o], [B.min.x, B.max.z + o, B.max.x, B.max.z + o]];
      for (const [x0, z0, x1, z1] of faces) { const L = Math.hypot(x1 - x0, z1 - z0), m = Math.max(1, Math.ceil(L / 0.5)); for (let i = 0; i <= m; i++) add(mix(x0, x1, i / m), mix(z0, z1, i / m)); }
    }
    // and the edges of the map
    for (let x = b.minX + 0.2; x < b.maxX - 0.2; x += 0.5) { add(x, b.minZ + 0.15); add(x, b.maxZ - 0.15); }
    for (let z = b.minZ + 0.2; z < b.maxZ - 0.2; z += 0.5) { add(b.minX + 0.15, z); add(b.maxX - 0.15, z); }
    // links between nodes a rat can run straight between
    const free = (a, c) => { const L = Math.hypot(c.x - a.x, c.z - a.z), m = Math.ceil(L / 0.07); for (let i = 1; i < m; i++) { const t = i / m; if (W.solid(mix(a.x, c.x, t), 0.04, mix(a.z, c.z, t), 0.035)) return false; } return true; };
    for (const a of nodes) {
      const cand = [];
      for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) for (const m of G.get((Math.floor(a.x / 0.3) + i) + ',' + (Math.floor(a.z / 0.3) + j)) ?? EMPTY) { if (m <= a.id) continue; const c = nodes[m], d = Math.hypot(c.x - a.x, c.z - a.z); if (d < 1.4) cand.push([d, c]); }
      cand.sort((p, q) => p[0] - q[0]);
      for (const [d, c] of cand.slice(0, 8)) if (free(a, c)) { a.nb.push([c.id, d]); c.nb.push([a.id, d]); }
    }
    // cover: corners, and under low things (shelves, beds)
    for (const a of nodes) {
      let cv = 0; for (const k of W.near(a.x, a.z)) { const B = W.boxes[k]; const dx = Math.max(B.min.x - a.x, 0, a.x - B.max.x), dz = Math.max(B.min.z - a.z, 0, a.z - B.max.z); if (Math.hypot(dx, dz) < 0.16 && B.max.y > 0.12) cv++; if (B.min.y > 0.06 && B.min.y < 0.5 && a.x > B.min.x && a.x < B.max.x && a.z > B.min.z && a.z < B.max.z) cv += 2; }
      a.cover = cv;
    }
    // keep the biggest connected parts
    const comp = new Array(nodes.length).fill(-1), sizes = [];
    for (const a of nodes) { if (comp[a.id] >= 0) continue; const c = sizes.length, st = [a.id]; comp[a.id] = c; let s = 0; while (st.length) { const i = st.pop(); s++; for (const [j] of nodes[i].nb) if (comp[j] < 0) { comp[j] = c; st.push(j); } } sizes.push(s); }
    for (const a of nodes) a.ok = sizes[comp[a.id]] >= 25;
    this.nodes = nodes; this.hides = nodes.filter(a => a.ok && a.cover >= 2 && a.nb.length);
    if (this.hides.length < 4) this.hides = nodes.filter(a => a.ok && a.nb.length).sort((p, q) => q.cover - p.cover).slice(0, 20);
    if (!this.hides.length) return;
    for (let i = 0; i < n; i++) {
      const h = pick(this.hides);
      this.rats.push({ st: 'hidden', t: R(1, 14), node: h.id, x: h.x, z: h.z, y: 0, yaw: R(-PI, PI), path: [], seg: 0, segT: 0, v: 0, gait: R(0, TAU), tph: R(0, TAU), hp: 0, hy: 0, hpT: 0, hyT: 0, tailC: 0, sniffT: 0, steps: 0, feed: null, s: R(0.85, 1.12), L: [1, 1, 1], Lt: 0, run: 0, fx: 0, fz: 0, sq: 0 });
    }
  }
  // cheapest route from node a to any node passing test, costs weighted by fear of point (px, pz)
  _route(a, goal, px, pz, fear, maxCost = 14) {
    const N = this.nodes, cost = new Map([[a, 0]]), prev = new Map(), H = new Heap(); H.push(0, a);
    let found = null;
    while (H.size) {
      const i = H.pop(), ci = cost.get(i);
      if (i !== a && goal(N[i])) { found = i; break; }
      if (ci > maxCost) break;
      for (const [j, d] of N[i].nb) {
        const n = N[j]; let c = ci + d; if (fear) c += d * 6 * Math.exp(-Math.hypot(n.x - px, n.z - pz) / 1.3);
        if (c < (cost.get(j) ?? 1e9)) { cost.set(j, c); prev.set(j, i); H.push(c, j); }
      }
    }
    if (found === null) return null;
    const path = [found]; let i = found; while (prev.has(i) && prev.get(i) !== a) { i = prev.get(i); path.push(i); } path.reverse(); return path;
  }
  _ratGo(r, path, speed) { r.path = path; r.seg = 0; r.v = speed; r.st = 'run'; r.feed = null; }
  _ratFlee(r, from) {
    if (r.st === 'hidden') return;
    const N = this.nodes, here = r.node, hx = from.x, hz = from.z;
    const path = this._route(here, n => n.cover >= 2 && Math.hypot(n.x - hx, n.z - hz) > 3.5, hx, hz, true, 20);
    r.feed = null; r.feedTarget = null; r.feedGoal = false;
    if (path) { const n = N[here]; if (Math.hypot(n.x - r.x, n.z - r.z) > 0.05) path.unshift(here); this._ratGo(r, path, R(1.8, 2.3)); r.hideAfter = true; r.run = 1; }
    else { r.st = 'hidden'; r.t = R(8, 20); }
    if (r.sq <= 0) { r.sq = 1.5; this.ev.push({ type: 'rat', act: Math.random() < 0.55 ? 'squeak' : 'scurry', pos: new THREE.Vector3(r.x, 0.05, r.z) }); }
  }
  _updRats(dt) {
    const N = this.nodes, h = this.head; if (!this.rats.length) return;
    for (const r of this.rats) {
      r.sq -= dt;
      if (r.st === 'hidden') {
        r.t -= dt;
        if (r.t <= 0) {
          // come out somewhere you aren't
          const cand = this.hides.filter(n => Math.hypot(n.x - h.x, n.z - h.z) > 4); const n = cand.length ? pick(cand) : null;
          if (!n) { r.t = R(3, 8); continue; }
          r.node = n.id; r.x = n.x; r.z = n.z; r.st = 'pause'; r.t = R(0.6, 2); r.steps = Math.floor(R(4, 14)); r.hideAfter = false;
        }
        continue;
      }
      const dh = Math.hypot(r.x - h.x, r.z - h.z);
      let close = dh < 1.7 && h.y < 2.6;
      for (const o of this._hands) if (Math.hypot(r.x - o.x, r.z - o.z) < 0.6 && o.y < 0.6) close = true;
      if (close && !(r.st === 'run' && r.hideAfter)) { this._ratFlee(r, h); }
      else if (dh < 3 && r.st !== 'freeze' && !(r.st === 'run' && r.hideAfter) && Math.random() < dt * 3) { r.st = 'freeze'; r.t = R(0.6, 1.8); }
      switch (r.st) {
        case 'freeze': case 'pause': {
          r.t -= dt; r.v = 0;
          // sniffing: quick little head movements, up toward you when it's watching you
          r.sniffT -= dt; if (r.sniffT <= 0) { r.sniffT = R(0.08, 0.3); r.hpT = r.st === 'freeze' ? R(-0.35, -0.1) : R(-0.2, 0.35); r.hyT = r.st === 'freeze' ? wrapA(Math.atan2(h.x - r.x, h.z - r.z) - r.yaw) * 0.5 + R(-0.15, 0.15) : R(-0.5, 0.5); }
          if (r.t <= 0) {
            if (r.st === 'freeze' && dh < 2.2) { this._ratFlee(r, h); break; }
            if (r.hideAfter) { r.st = 'hidden'; r.t = R(4, 20); break; }
            this._ratNext(r);
          }
          break;
        }
        case 'run': {
          r.segT += dt;
          const tgt = N[r.path[r.seg]]; if (!tgt) { r.st = 'pause'; r.t = 0.3; break; }
          const dx = tgt.x - r.x, dz = tgt.z - r.z, d = Math.hypot(dx, dz);
          const want = Math.atan2(dx, dz); r.yaw = easeA(r.yaw, want, 14, dt);
          const step = r.v * dt * clamp(1.2 - Math.abs(wrapA(want - r.yaw)) / 1.5, 0.2, 1);
          if (d <= step) {
            r.x = tgt.x; r.z = tgt.z; r.node = tgt.id; r.seg++;
            if (r.seg >= r.path.length) {
              if (r.feedGoal) { this._ratFeed(r); break; }
              if (r.hideAfter) { r.st = 'hidden'; r.t = R(6, 22); break; }
              r.st = 'pause'; r.t = R(0.3, 2.5); r.steps--;
            } else if (!r.hideAfter && Math.random() < 0.12) { r.st = 'pause'; r.t = R(0.3, 1.4); }
          } else { r.x += dx / d * step; r.z += dz / d * step; }
          r.gait += r.v * dt * 34; r.hpT = 0.1; r.hyT = 0;
          break;
        }
        case 'walkTo': {
          // creeping the last bit to the body
          const dx = r.wx - r.x, dz = r.wz - r.z, d = Math.hypot(dx, dz), want = Math.atan2(dx, dz);
          r.yaw = easeA(r.yaw, want, 10, dt); const step = r.v * dt;
          if (d <= step) { r.x = r.wx; r.z = r.wz; r.st = 'feed'; r.t = R(8, 25); r.v = 0; } else { r.x += dx / d * step; r.z += dz / d * step; }
          r.gait += r.v * dt * 34; r.hpT = 0.2; r.hyT = 0;
          break;
        }
        case 'feed': {
          // at a body: nose down, nibbling, now and then looking up
          r.t -= dt; const f = r.feed;
          r.sniffT -= dt; if (r.sniffT <= 0) { r.sniffT = R(0.1, 0.5); r.hpT = Math.random() < 0.15 ? -0.3 : R(0.25, 0.55); r.hyT = R(-0.3, 0.3); }
          r.yaw = easeA(r.yaw, Math.atan2(f.x - r.x, f.z - r.z), 5, dt);
          if (r.t <= 0 || !this.corpses.includes(f)) { r.feed = null; r.feedTarget = null; r.path = [r.node]; r.seg = 0; r.v = 0.8; r.st = 'run'; r.feedGoal = false; r.hideAfter = Math.random() < 0.5; r.steps = 3; }
          break;
        }
      }
      r.hp = ease(r.hp, r.hpT + (r.st === 'feed' ? Math.sin(this.t * 22) * 0.05 : 0), 22, dt); r.hy = ease(r.hy, r.hyT, 20, dt);
      r.tailC = ease(r.tailC, r.st === 'run' ? 0 : r.tailC, 2, dt);
      r.Lt -= dt; if (r.Lt <= 0 && this.lightAt) { r.Lt = R(0.3, 0.6); tint(this.lightAt(r.x, 0.15, r.z, _col), r.L); }
    }
  }
  // what next: wander along the walls, go and hide, or (later) go and sniff the dead
  _ratNext(r) {
    const N = this.nodes, here = N[r.node];
    const body = this.corpses.find(c => c.kind === 'body' && c.deadFor > 30 && Math.hypot(c.x - this.head.x, c.z - this.head.z) > 3 && this.rats.filter(q => q.feed === c || q.feedTarget === c).length < 2);
    if (body && Math.random() < 0.6) {
      const path = this._route(r.node, n => Math.hypot(n.x - body.x, n.z - body.z) < 1.6, 0, 0, false, 18);
      if (path) { this._ratGo(r, path, R(0.9, 1.3)); r.feedGoal = true; r.feedTarget = body; r.hideAfter = false; return; }
    }
    if (r.steps <= 0) {
      const path = this._route(r.node, n => n.cover >= 2, 0, 0, false, 10);
      if (path) { this._ratGo(r, path, R(0.9, 1.4)); r.hideAfter = true; r.feedGoal = false; return; }
    }
    // a few hops along, preferring to keep going the way it was facing
    const path = []; let cur = here, prevId = -1, fx = Math.sin(r.yaw), fz = Math.cos(r.yaw);
    for (let k = 0, m = Math.floor(R(2, 6)); k < m; k++) {
      let best = null, bs = -1e9; for (const [j] of cur.nb) { if (j === prevId) continue; const n = N[j], dx = n.x - cur.x, dz = n.z - cur.z, l = Math.hypot(dx, dz) || 1; const s = (dx * fx + dz * fz) / l + R(0, 0.9) + n.cover * 0.05; if (s > bs) { bs = s; best = n; } }
      if (!best) break; path.push(best.id); fx = best.x - cur.x; fz = best.z - cur.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; prevId = cur.id; cur = best;
    }
    if (path.length) { this._ratGo(r, path, R(0.7, 1.3)); r.feedGoal = false; r.hideAfter = false; r.steps--; } else { r.st = 'pause'; r.t = R(0.5, 1.5); r.steps--; }
  }
  _ratFeed(r) {
    const c = r.feedTarget; r.feedGoal = false;
    if (!c || !this.corpses.includes(c)) { r.st = 'pause'; r.t = 0.5; return; }
    let a = Math.atan2(r.x - c.x, r.z - c.z) + R(-0.4, 0.4); const d = R(0.28, 0.4);
    // not on top of another rat already at it
    for (const q of this.rats) if (q !== r && q.feed === c) { const qa = Math.atan2(q.wx - c.x, q.wz - c.z); if (Math.abs(wrapA(a - qa)) < 0.9) a = qa + (wrapA(a - qa) >= 0 ? 1 : -1) * R(0.9, 1.4); }
    const x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
    // the last bit straight to the body, if nothing is in the way
    const W = this.world, L = Math.hypot(x - r.x, z - r.z), m = Math.ceil(L / 0.07);
    for (let i = 1; i <= m; i++) if (W.solid(mix(r.x, x, i / m), 0.04, mix(r.z, z, i / m), 0.03)) { r.st = 'pause'; r.t = 0.5; return; }
    r.feed = c; r.wx = x; r.wz = z; r.st = 'walkTo'; r.v = R(0.5, 0.7);
  }

  // ---------------------------------------------------------------- moths
  _updMoths(dt) {
    const M = this.moths;
    if (!this.dark || !this.lights.length) { M.length = 0; return; }
    this._mothT -= dt;
    if (this._mothT <= 0) {
      this._mothT = 1.5;
      // the lights near you get the moths
      const h = this.head, near = this.lights.map(p => [Math.hypot(p[0] - h.x, p[1] - h.y, p[2] - h.z), p]).filter(q => q[0] < 16).sort((a, b) => a[0] - b[0]).slice(0, 7).map(q => q[1]);
      for (const m of M) if (!near.includes(m.l)) m.out = true;
      for (const l of near) { const have = M.filter(m => m.l === l && !m.out).length, want = 2 + (Math.abs(l[0] * 7.3 + l[2] * 3.1) | 0) % 3; for (let i = have; i < want && M.length < 30; i++) M.push({ l, x: l[0] + R(-1, 1), y: l[1] + R(-0.6, 0.4), z: l[2] + R(-1, 1), vx: 0, vy: 0, vz: 0, ph: R(0, TAU), r: R(0.1, 0.4), w: R(1.5, 4) * (Math.random() < 0.5 ? -1 : 1), jt: 0, jx: 0, jy: 0, jz: 0, out: false, t: 0, s: R(0.8, 1.2), yaw: 0, fp: R(0, TAU), hz: R(70, 95) }); }
    }
    for (let i = M.length - 1; i >= 0; i--) {
      const m = M[i], l = m.l;
      if (m.out) { m.t += dt; m.vy += dt * 0.5; m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt; if (m.t > 3) M.splice(i, 1); continue; }
      m.ph += m.w * dt;
      const tx = l[0] + Math.cos(m.ph) * m.r, ty = l[1] - 0.05 + Math.sin(m.ph * 1.7) * m.r * 0.6, tz = l[2] + Math.sin(m.ph) * m.r;
      m.jt -= dt; if (m.jt <= 0) { m.jt = R(0.05, 0.3); const a = R(0, TAU), s = R(0.3, 1.6); m.jx = Math.cos(a) * s; m.jy = R(-0.8, 0.8) * s; m.jz = Math.sin(a) * s; }
      m.vx += ((tx - m.x) * 6 - m.vx * 2 + m.jx * 6) * dt; m.vy += ((ty - m.y) * 6 - m.vy * 2 + m.jy * 6) * dt; m.vz += ((tz - m.z) * 6 - m.vz * 2 + m.jz * 6) * dt;
      const v = Math.hypot(m.vx, m.vy, m.vz); if (v > 1.4) { m.vx *= 1.4 / v; m.vy *= 1.4 / v; m.vz *= 1.4 / v; }
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      // bump off the bulb
      const dx = m.x - l[0], dy = m.y - l[1], dz = m.z - l[2], d = Math.hypot(dx, dy, dz);
      if (d < 0.06) { m.x = l[0] + dx / d * 0.06; m.y = l[1] + dy / d * 0.06; m.z = l[2] + dz / d * 0.06; m.vx += dx / d * 1.2; m.vy += dy / d * 1.2; m.vz += dz / d * 1.2; }
      if (v > 0.05) m.yaw = Math.atan2(m.vx, m.vz);
      m.d = d;
    }
  }

  // ---------------------------------------------------------------- drawing
  _draw() {
    const S = this.stats; let calls = 0, tris = 0;
    // birds, one mesh per kind
    const used = {};
    for (const b of this.birds) {
      if (b.st === 'gone' || b.hidden) continue;
      const H = used[b.kind] ??= (this.herd(b.kind).begin(), this.herd(b.kind));
      const c = b.V, L = b.L;
      H.put(b.x, b.y + b.hop, b.z, b.yaw, b.pitch - b.bodyP, b.roll, b.sc, b.flap, b.fold, b.hp, b.hy, b.tail, b.tuck, b.hf, b.bend, c[0] * L[0], c[1] * L[1], c[2] * L[2]);
    }
    for (const kind of Object.keys(SPECIES)) { const h = this.herds[kind]; if (!h) continue; if (!used[kind]) h.begin(); h.end(); if (h.n) { calls++; tris += h.n * h.tris; } }
    S.birds = this.birds.filter(b => b.st !== 'gone' && !b.hidden).length;
    // flies
    if (this.flies.length || this.herds.fly) {
      const H = this.herd('fly'); H.begin();
      for (const f of this.flies) { const fl = f.mode === 'land' ? 0 : 1; H.put(f.x, f.y, f.z, f.yaw, fl ? 0.15 : 0, 0, f.s, f.wph, fl, 190 + f.s * 40, 0, 0, 0, 0, 0, 0.75, 0.75, 0.75); }
      H.end(); if (H.n) { calls++; tris += H.n * H.tris; }
    }
    S.flies = this.flies.length;
    // rats
    if (this.rats.length) {
      const H = this.herd('rat'); H.begin();
      for (const r of this.rats) {
        if (r.st === 'hidden') continue;
        const run = r.st === 'run' || r.st === 'walkTo' ? 1 : 0, bob = run ? Math.abs(Math.sin(r.gait * 0.5)) * 0.008 : 0;
        const stride = run ? clamp(r.v * 0.45, 0.25, 0.75) : 0, tailSway = run ? 0.18 : 0.08, tailSpd = run ? 14 : 3;
        H.put(r.x, r.y + bob, r.z, r.yaw, run ? Math.sin(r.gait) * 0.05 : (r.st === 'freeze' ? 0.08 : 0), 0, r.s, r.gait, r.tph, r.hp, r.hy, tailSpd, tailSway, run ? -wrapA(r.yaw - (r.lastYaw ?? r.yaw)) * 20 : 0.25, stride, r.L[0], r.L[1], r.L[2]);
        r.lastYaw = r.yaw;
      }
      H.end(); if (H.n) { calls++; tris += H.n * H.tris; }
    } else if (this.herds.rat) { this.herds.rat.begin(); this.herds.rat.end(); }
    S.rats = this.rats.filter(r => r.st !== 'hidden').length;
    // moths: brighter close to the bulb
    if (this.moths.length || this.herds.moth) {
      const H = this.herd('moth'); H.begin();
      for (const m of this.moths) { const g = 1 + 2.2 * Math.exp(-(m.d ?? 1) / 0.18); H.put(m.x, m.y, m.z, m.yaw, 0.2, 0, m.s, m.fp, 1, m.hz, 0, 0, 0, 0, 0, g, g * 0.97, g * 0.9); }
      H.end(); if (H.n) { calls++; tris += H.n * H.tris; }
    }
    S.moths = this.moths.length; S.calls = calls; S.tris = tris | 0;
  }
}
const _col = new THREE.Color();
// the baked light where an animal is, a little less coloured (moonlight made the small birds too blue)
function tint(c, out) { const g = (c.r + c.g + c.b) / 3; out[0] = mix(g, c.r, 0.6); out[1] = mix(g, c.g, 0.6); out[2] = mix(g, c.b, 0.6); }
